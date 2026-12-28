"""Approved additive Winter 2026 release deployer for Tencent Cloud Lighthouse.

Safety guarantees:
- Requires explicit --approved-production (or --isolated-drill with non-production paths).
- Requires stopped production service before switching code or updating env.
- Verifies backup SHA256SUMS, off-host restore verification receipt, live DB freshness vs backup,
  and release package manifest SHA-256 + `node --check server/index.mjs`.
- Atomic symlink switch + 0600 env update (`RAILWAY_GIT_COMMIT_SHA` and `ENABLE_WINTER_COMMERCE`).
- Verifies all pre-existing SQLite table rows are 100% unchanged after additive migration, and ONLY
  explicitly allowlisted new tables (`ALLOWED_ADDED_TABLES`) may be added.
- On ANY error: stops failed service, restores previous code symlink & env config (0600),
  NEVER replaces live DB, and restarts the previous service & verifies it recovers healthy.
"""
import argparse, hashlib, json, os, pathlib, shlex, shutil, sqlite3, subprocess, sys, tarfile, time, urllib.request


# Exact additive tables introduced by the Dec 25 Winter 2026 consolidation release.
# Any table outside this allowlist causes immediate deployment failure and rollback.
ALLOWED_ADDED_TABLES = frozenset({
    # Winter 2026 festival & commerce tables (11)
    'winter_settings',
    'winter_wishes',
    'winter_stamps',
    'winter_rolls',
    'winter_free_rolls',
    'winter_products',
    'winter_offers',
    'winter_inventory',
    'winter_orders',
    'winter_movements',
    'winter_ticket_ledger',
    'winter_resident_cosmetics',
    # OC shop category configuration (1)
    'winter_shop_categories',
    # Unified module open/close management (1)
    'site_modules',
    # Breeze Commission Book tables (7)
    'commission_diaries',
    'commission_greetings',
    'commission_explorations',
    'commission_claims',
    'commission_task_configs',
    'special_commissions',
    'special_commission_submissions',
    # Resident OC binding, title & nickname history tables
    'resident_oc_bindings',
    'resident_nickname_history',
    'resident_title_catalog',
    'resident_titles',
    'resident_equipped_title',
    'resident_title_operations',
    # Fortune gacha V2.0 independent prize catalog (additive, no historical table changes)
    'fortune_gacha_prizes',
    'fortune_gacha_assets',
    'fortune_gacha_settings',
    'fortune_gacha_ledger',
    'fortune_gacha_entitlements',
    # SQLite internal sequence table (created automatically on first AUTOINCREMENT table)
    'sqlite_sequence',
})

# Pre-existing tables that may receive strictly additive ALTER TABLE ADD COLUMN
# (existing rows & original column values must remain 100% identical).
ALLOWED_ADDITIVE_COLUMN_TABLES = frozenset({
    'commission_claims',
    'special_commissions',
    'winter_resident_cosmetics',
})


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
            cols = [c[1] for c in conn.execute(f'PRAGMA table_info({quoted})').fetchall()]
            rows = conn.execute('SELECT * FROM ' + quoted).fetchall()
            result[name] = {
                'fullHash': hashlib.sha256(repr((sql, rows)).encode('utf-8')).hexdigest(),
                'columns': cols,
                'rowCount': len(rows),
                'rows': rows if name in ALLOWED_ADDITIVE_COLUMN_TABLES else None,
            }
        return result
    finally:
        conn.close()


def assert_existing_tables_preserved(baseline: dict, upgraded: dict):
    for name, base_info in baseline.items():
        assert name in upgraded, f'Existing table disappeared after migration: {name}'
        up_info = upgraded[name]
        if up_info['fullHash'] == base_info['fullHash']:
            continue
        if name in ALLOWED_ADDITIVE_COLUMN_TABLES:
            base_cols = base_info['columns']
            up_cols = up_info['columns']
            assert up_cols[:len(base_cols)] == base_cols, f'Non-additive schema change on {name}'
            assert up_info['rowCount'] == base_info['rowCount'], f'Row count changed on {name}'
            base_rows = base_info['rows'] or []
            up_rows = up_info['rows'] or []
            for idx, b_row in enumerate(base_rows):
                assert up_rows[idx][:len(b_row)] == b_row, f'Existing row mutated on {name} row {idx}'
            continue
        raise AssertionError(
            f'Existing DB table changed on startup: {name}; manual review required (live DB NOT overwritten)'
        )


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
    assert archive_tgz.exists(), f'Missing backup archive: {archive_tgz}'
    assert 'archiveSha256' in proof and sha256_file(archive_tgz) == proof['archiveSha256'], \
        'Off-host proof archiveSha256 mismatch'

    baseline = fingerprint_db(live_db)
    backup_fp = fingerprint_db(backup_dir / 'island.sqlite')
    assert {k: v['fullHash'] for k, v in baseline.items()} == {k: v['fullHash'] for k, v in backup_fp.items()}, \
        'Live database differs from backup snapshot; take a fresh stopped backup first'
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


def wait_health(health_url: str, expected_revision: str = '', attempts: int = 40) -> bool:
    for _ in range(attempts):
        try:
            with urllib.request.urlopen(health_url, timeout=3) as resp:
                if resp.status == 200:
                    if not expected_revision or resp.headers.get('x-buzhi-revision') == expected_revision:
                        return True
        except Exception:
            time.sleep(0.25)
    return False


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
    # Optional service hooks for full startup & failure-rollback drills in --isolated-drill mode
    parser.add_argument('--start-cmd', default='', help='Isolated drill only: command to start service')
    parser.add_argument('--stop-cmd', default='', help='Isolated drill only: command to stop service')
    parser.add_argument('--status-cmd', default='', help='Isolated drill only: command returning "active" when running')
    args = parser.parse_args()

    if args.approved_production == args.isolated_drill:
        raise SystemExit('Specify exactly one of --approved-production or --isolated-drill')
    if args.approved_production and (args.start_cmd or args.stop_cmd or args.status_cmd):
        raise SystemExit('Custom service command hooks are only allowed with --isolated-drill')

    current = pathlib.Path(args.current)
    releases_root = pathlib.Path(args.releases_root)
    live_db = pathlib.Path(args.db)
    env_file = pathlib.Path(args.env_file)
    release_pkg = pathlib.Path(args.release_dir)
    backup_dir = pathlib.Path(args.backup_dir)
    offhost_proof = pathlib.Path(args.offhost_proof)

    manage_service = args.approved_production or bool(args.start_cmd and args.stop_cmd)

    def start_service():
        if args.approved_production:
            subprocess.run(['systemctl', 'start', args.service], check=True)
        elif args.start_cmd:
            subprocess.run(shlex.split(args.start_cmd), check=True)

    def stop_service():
        if args.approved_production:
            subprocess.run(['systemctl', 'stop', args.service], check=False)
        elif args.stop_cmd:
            subprocess.run(shlex.split(args.stop_cmd), check=False)

    def service_is_active() -> bool:
        if args.approved_production:
            return subprocess.check_output(['systemctl', 'is-active', args.service], text=True).strip() == 'active'
        if args.status_cmd:
            res = subprocess.run(shlex.split(args.status_cmd), text=True, capture_output=True)
            return res.returncode == 0 and res.stdout.strip() == 'active'
        return True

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

        added_tables = []
        if manage_service:
            start_service()
            assert wait_health(args.health_url, revision, attempts=40), 'Health check failed after start'
            assert service_is_active(), 'Service is not active after start'

            upgraded = fingerprint_db(live_db)
            assert_existing_tables_preserved(baseline, upgraded)
            added_tables = sorted(set(upgraded) - set(baseline))
            disallowed = sorted(set(added_tables) - ALLOWED_ADDED_TABLES)
            assert not disallowed, f'Unexpected non-allowlisted table additions: {disallowed}'

        result = {
            'deployed': True,
            'mode': 'isolated-drill' if args.isolated_drill else 'production',
            'revision': revision,
            'winterMode': args.winter_mode,
            'previousRelease': str(old_target),
            'newRelease': str(target_release),
            'runtimeFilesVerified': len(manifest['files']),
            'existingTablesPreserved': len(baseline),
            'addedTables': added_tables,
            'addedWinterTables': [t for t in added_tables if t.startswith('winter_')],
        }
        (backup_dir / 'winter-deploy-result.json').write_text(json.dumps(result, indent=2) + '\n')
        print(json.dumps(result))
    except BaseException:
        if manage_service:
            stop_service()
        if switched:
            tmp_rb = current.with_name(f'current.winter-rollback-{os.getpid()}')
            tmp_rb.symlink_to(old_target, target_is_directory=True)
            os.replace(tmp_rb, current)
        tmp_env_rb = env_file.with_name(f'{env_file.name}.winter-rollback-{os.getpid()}')
        fd = os.open(tmp_env_rb, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'wb') as out:
            out.write(original_env)
        os.replace(tmp_env_rb, env_file)

        recovered = False
        if manage_service:
            try:
                start_service()
                recovered = wait_health(args.health_url, '', attempts=40) and service_is_active()
            except Exception as rb_err:
                print(f'Rollback service restart error: {rb_err}', file=sys.stderr)
        print(
            f'Deployment failed: previous code symlink & env restored; live database preserved untouched; '
            f'previous service recovered={recovered}.',
            file=sys.stderr,
        )
        raise


if __name__ == '__main__':
    main()
