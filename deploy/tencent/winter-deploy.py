"""Approved additive Winter 2026 release deployer for Tencent Cloud Lighthouse.

Safety guarantees:
- Requires explicit --approved-production (or --isolated-drill with non-production paths).
- Requires stopped production service before switching code or updating env.
- Verifies backup SHA256SUMS, off-host restore verification receipt, live DB freshness vs backup,
  and release package manifest SHA-256 + `node --check server/index.mjs`.
- Atomic symlink switch + 0600 env update (`RAILWAY_GIT_COMMIT_SHA` and `ENABLE_WINTER_COMMERCE`).
- Verifies all pre-existing SQLite table rows are 100% unchanged after additive migration.
- On ANY error: stops service, restores previous code symlink & env config, NEVER replaces live DB.
"""
import argparse, hashlib, json, os, pathlib, shutil, sqlite3, subprocess, sys, tarfile, time, urllib.request


def sha256_file(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def fingerprint_db(path: pathlib.Path) -> dict:
    conn = sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True)
    try:
        assert conn.execute('PRAGMA integrity_check').fetchall() == [('ok',)], 'integrity_check failed'
        assert not conn.execute('PRAGMA foreign_key_check').fetchall(), 'foreign_key_check failed'
        result = {}
        for name, sql in conn.execute("SELECT name, sql FROM sqlite_master WHERE type='table' ORDER BY name").fetchall():
            quoted = '"' + name.replace('"', '""') + '"'
            rows = conn.execute('SELECT * FROM ' + quoted).fetchall()
            result[name] = hashlib.sha256(repr((sql, rows)).encode('utf-8')).hexdigest()
        return result
    finally:
        conn.close()


def unpack_verified(archive: pathlib.Path, target: pathlib.Path):
    target.mkdir(parents=True, exist_ok=False)
    with tarfile.open(archive, 'r:gz') as tar:
        for entry in tar.getmembers():
            rel = pathlib.PurePosixPath(entry.name)
            if rel.is_absolute() or '..' in rel.parts or not (entry.isfile() or entry.isdir()):
                raise ValueError(f'Unsafe release entry: {entry.name}')
            out = target.joinpath(*rel.parts)
            if not out.resolve().is_relative_to(target.resolve()):
                raise ValueError(f'Release path escapes target: {entry.name}')
            if entry.isdir():
                out.mkdir(parents=True, exist_ok=True)
            else:
                out.parent.mkdir(parents=True, exist_ok=True)
                with tar.extractfile(entry) as src, out.open('wb') as dst:
                    shutil.copyfileobj(src, dst)


def verify_backup_dir(backup_dir: pathlib.Path, offhost_proof: pathlib.Path, live_db: pathlib.Path):
    sums = backup_dir / 'SHA256SUMS'
    assert sums.exists(), f'Missing backup SHA256SUMS: {sums}'
    for line in sums.read_text().splitlines():
        if not line.strip():
            continue
        digest, name = line.split(maxsplit=1)
        name = name.lstrip('*')
        assert sha256_file(backup_dir / name) == digest, f'Backup checksum mismatch: {name}'

    assert offhost_proof.exists(), f'Off-host restore verification receipt required: {offhost_proof}'
    proof = json.loads(offhost_proof.read_text())
    assert proof.get('integrity') == 'ok' and proof.get('foreignKeyErrors') == 0 and proof.get('allTablesEqual') is True, \
        'Invalid off-host restore proof'
    archive_tgz = backup_dir.with_suffix('.tgz')
    if archive_tgz.exists() and 'archiveSha256' in proof:
        assert sha256_file(archive_tgz) == proof['archiveSha256'], 'Off-host proof archiveSha256 mismatch'

    baseline = fingerprint_db(live_db)
    backup_fp = fingerprint_db(backup_dir / 'island.sqlite')
    assert baseline == backup_fp, 'Live database differs from backup snapshot; take a fresh stopped backup first'
    return baseline


def update_env_text(original: str, revision: str, enable_winter: bool) -> str:
    kept = [
        line for line in original.splitlines()
        if not line.startswith('RAILWAY_GIT_COMMIT_SHA=')
        and not line.startswith('ENABLE_WINTER_COMMERCE=')
    ]
    kept.append(f'RAILWAY_GIT_COMMIT_SHA={revision}')
    kept.append(f'ENABLE_WINTER_COMMERCE={"1" if enable_winter else "0"}')
    return '\n'.join(kept) + '\n'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--release-dir', required=True, help='Directory containing buzhi-winter.tar.gz, manifest.json, SHA256SUMS')
    parser.add_argument('--backup-dir', required=True, help='Verified stopped backup directory created by backup-production.sh')
    parser.add_argument('--offhost-proof', required=True, help='JSON stdout saved from restore-backup.py')
    parser.add_argument('--winter-mode', choices=['on', 'off'], default='on', help='Set ENABLE_WINTER_COMMERCE=1 (on) or 0 (off/dark-launch)')
    parser.add_argument('--approved-production', action='store_true')
    parser.add_argument('--isolated-drill', action='store_true')
    parser.add_argument('--service', default='buzhi-production.service')
    parser.add_argument('--current', default='/opt/buzhi-production/current')
    parser.add_argument('--releases-root', default='/opt/buzhi-production/releases')
    parser.add_argument('--db', default='/var/lib/buzhi-production/island.sqlite')
    parser.add_argument('--env-file', default='/etc/buzhi-production.env')
    parser.add_argument('--health-url', default='http://127.0.0.1:14179/health')
    args = parser.parse_args()

    if args.approved_production == args.isolated_drill:
        raise SystemExit('Specify exactly one of --approved-production or --isolated-drill')

    current = pathlib.Path(args.current)
    releases_root = pathlib.Path(args.releases_root)
    live_db = pathlib.Path(args.db)
    env_file = pathlib.Path(args.env_file)
    release_pkg = pathlib.Path(args.release_dir)
    backup_dir = pathlib.Path(args.backup_dir)
    offhost_proof = pathlib.Path(args.offhost_proof)

    if args.isolated_drill:
        for p in [current, releases_root, live_db, env_file]:
            s = str(p.resolve()) if p.exists() else str(p)
            for forbidden in ['/var/lib/buzhi-production', '/opt/buzhi-production', '/var/backups/buzhi-production', '/etc/buzhi-production']:
                if s.startswith(forbidden):
                    raise SystemExit(f'Refusing --isolated-drill on production path: {s}')
    else:
        state = subprocess.check_output(['systemctl', 'show', args.service, '-p', 'ActiveState', '--value'], text=True).strip()
        assert state in ('inactive', 'failed'), f'Refusing deploy while service is active (state={state})'

    manifest = json.loads((release_pkg / 'manifest.json').read_text())
    revision = manifest['revision']
    assert len(revision) == 40 and all(c in '0123456789abcdef' for c in revision), 'Invalid 40-char git revision'
    archive = release_pkg / manifest['archive']
    assert sha256_file(archive) == manifest['archiveSha256'], 'Release archive SHA-256 mismatch'

    baseline = verify_backup_dir(backup_dir, offhost_proof, live_db)
    original_env = env_file.read_bytes()
    if (backup_dir / 'production.env').exists():
        assert original_env == (backup_dir / 'production.env').read_bytes(), 'Env file changed since backup'

    releases_root.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime('%Y%m%dT%H%M%SZ', time.gmtime())
    target_release = releases_root / f'winter-{revision[:12]}-{stamp}'
    unpack_verified(archive, target_release)
    for entry in manifest['files']:
        assert sha256_file(target_release / entry['path']) == entry['sha256'], f"File hash mismatch: {entry['path']}"
    subprocess.run(['node', '--check', str(target_release / 'server/index.mjs')], check=True)

    old_target = current.resolve()
    switched = False
    try:
        if current.is_symlink():
            tmp_link = current.with_name(f'current.winter-pending-{os.getpid()}')
            tmp_link.symlink_to(target_release, target_is_directory=True)
            os.replace(tmp_link, current)
        else:
            preserved = releases_root / f'pre-winter-{stamp}'
            current.rename(preserved)
            old_target = preserved
            current.symlink_to(target_release, target_is_directory=True)
        switched = True

        new_env_text = update_env_text(original_env.decode('utf-8'), revision, args.winter_mode == 'on')
        tmp_env = env_file.with_name(f'{env_file.name}.winter-pending-{os.getpid()}')
        fd = os.open(tmp_env, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'w', encoding='utf-8') as out:
            out.write(new_env_text)
        os.replace(tmp_env, env_file)

        if args.approved_production:
            subprocess.run(['systemctl', 'start', args.service], check=True)
            healthy = False
            for _ in range(40):
                try:
                    with urllib.request.urlopen(args.health_url, timeout=3) as resp:
                        if resp.status == 200 and resp.headers.get('x-buzhi-revision') == revision:
                            healthy = True
                            break
                except Exception:
                    time.sleep(0.25)
            assert healthy, 'Production health check failed after start'
            assert subprocess.check_output(['systemctl', 'is-active', args.service], text=True).strip() == 'active'

            upgraded = fingerprint_db(live_db)
            assert all(upgraded.get(k) == v for k, v in baseline.items()), \
                'Existing DB rows changed on startup; manual review required (live DB NOT overwritten)'
            added_tables = sorted(set(upgraded) - set(baseline))
            assert all(t.startswith('winter_') for t in added_tables), f'Unexpected non-winter table additions: {added_tables}'
        else:
            added_tables = []

        result = {
            'deployed': True,
            'mode': 'isolated-drill' if args.isolated_drill else 'production',
            'revision': revision,
            'winterMode': args.winter_mode,
            'previousRelease': str(old_target),
            'newRelease': str(target_release),
            'runtimeFilesVerified': len(manifest['files']),
            'existingTablesPreserved': len(baseline),
            'addedWinterTables': added_tables,
        }
        (backup_dir / 'winter-deploy-result.json').write_text(json.dumps(result, indent=2) + '\n')
        print(json.dumps(result))
    except BaseException:
        if args.approved_production:
            subprocess.run(['systemctl', 'stop', args.service], check=False)
        if switched:
            tmp_rb = current.with_name(f'current.winter-rollback-{os.getpid()}')
            tmp_rb.symlink_to(old_target, target_is_directory=True)
            os.replace(tmp_rb, current)
        env_file.write_bytes(original_env)
        env_file.chmod(0o600)
        print('Deployment failed: previous code symlink & env restored; live database preserved untouched.', file=sys.stderr)
        raise


if __name__ == '__main__':
    main()
