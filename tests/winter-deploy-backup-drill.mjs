import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync, readlinkSync, statSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ROOT = resolve(import.meta.dirname, '..');
const ADMIN_TOKEN = 'drill-admin-token-0123456789abcdef0123456789';

async function waitHealth(baseUrl, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${baseUrl}/health`);
      if (r.ok) return r;
    } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error(`Server did not become healthy at ${baseUrl}`);
}

function startServer(cwd, env) {
  const proc = spawn(process.execPath, ['server/index.mjs'], {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  proc.stdout.on('data', d => { logs += d.toString(); });
  proc.stderr.on('data', d => { logs += d.toString(); });
  return { proc, getLogs: () => logs };
}

async function stopServer(proc) {
  if (proc.exitCode !== null) return;
  proc.kill('SIGTERM');
  await new Promise(resolveStop => {
    const t = setTimeout(() => { try { proc.kill('SIGKILL'); } catch {} resolveStop(); }, 4000);
    proc.once('exit', () => { clearTimeout(t); resolveStop(); });
  });
}

test('Isolated Tencent backup, restore, release package, additive winter migration, and rollback drill', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'buzhi-winter-drill-'));
  try {
    // 0. Guardrail checks: backup script must refuse missing approval and refuse production paths in drill mode
    assert.throws(() => {
      execFileSync('bash', ['deploy/tencent/backup-production.sh'], { cwd: ROOT, stdio: 'pipe' });
    });
    assert.throws(() => {
      execFileSync('bash', ['deploy/tencent/backup-production.sh', '--isolated-drill'], {
        cwd: ROOT,
        env: { ...process.env, BUZHI_DB_PATH: '/var/lib/buzhi-production/island.sqlite' },
        stdio: 'pipe',
      });
    });

    // 1. Set up isolated pseudo-production filesystem
    const dbPath = join(scratch, 'data', 'island.sqlite');
    const assetsDir = join(scratch, 'data', 'assets');
    const releasesRoot = join(scratch, 'opt', 'releases');
    const oldRelease = join(releasesRoot, 'pre-winter-baseline');
    const currentLink = join(scratch, 'opt', 'current');
    const backupRoot = join(scratch, 'backups');
    const envFile = join(scratch, 'etc', 'buzhi-sandbox.env');
    const releaseOut = join(scratch, 'release-pkg');

    mkdirSync(join(scratch, 'data'), { recursive: true });
    mkdirSync(join(assetsDir, 'cards'), { recursive: true });
    mkdirSync(oldRelease, { recursive: true });
    mkdirSync(backupRoot, { recursive: true });
    mkdirSync(join(scratch, 'etc'), { recursive: true });
    writeFileSync(join(assetsDir, 'cards', 'drill-sample.webp'), Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8L'));
    writeFileSync(join(oldRelease, 'MARKER.txt'), 'pre-winter-release\n');
    symlinkSync(oldRelease, currentLink);

    const port1 = 15210 + Math.floor(Math.random() * 400);
    const base1 = `http://127.0.0.1:${port1}`;
    writeFileSync(envFile, [
      'NODE_ENV=production',
      'HOST=127.0.0.1',
      `PORT=${port1}`,
      `DB_PATH=${dbPath}`,
      `ASSET_DIR=${assetsDir}`,
      `ADMIN_TOKEN=${ADMIN_TOKEN}`,
      'RAILWAY_GIT_COMMIT_SHA=0000000000000000000000000000000000000000',
      'ENABLE_WINTER_COMMERCE=0',
    ].join('\n') + '\n', { mode: 0o600 });

    // 2. Seed pre-winter SQLite database via real server (ENABLE_WINTER_COMMERCE=0)
    const srv1 = startServer(ROOT, {
      HOST: '127.0.0.1',
      PORT: String(port1),
      DB_PATH: dbPath,
      ASSET_DIR: assetsDir,
      ADMIN_TOKEN,
      ENABLE_WINTER_COMMERCE: '0',
      LONG_TERM_OPERATIONS: '1',
    });
    try {
      await waitHealth(base1);
      const reg = await fetch(`${base1}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: '演练岛民', password: 'drill-password-123' }),
      });
      assert.equal(reg.status, 200, `register failed: ${await reg.clone().text()}`);
      const regData = await reg.json();
      const { token } = regData;
      const { verifyAccount } = await import('./helpers/membership.cjs');
      await verifyAccount(base1, ADMIN_TOKEN, regData);
      const chk = await fetch(`${base1}/api/checkin`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}',
      });
      assert.equal(chk.status, 200, `checkin failed: ${await chk.clone().text()}`);
      const draw = await fetch(`${base1}/api/draw`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}',
      });
      assert.equal(draw.status, 200, `draw failed: ${await draw.clone().text()}`);
    } finally {
      await stopServer(srv1.proc);
    }

    // Snapshot pre-winter row counts and total coins
    const preDb = new DatabaseSync(dbPath, { readOnly: true });
    const preStats = {
      users: preDb.prepare('SELECT count(*) AS n FROM users').get().n,
      ledger: preDb.prepare('SELECT count(*) AS n FROM ledger').get().n,
      coins: preDb.prepare('SELECT coalesce(sum(amount),0) AS n FROM ledger').get().n,
      draws: preDb.prepare('SELECT count(*) AS n FROM draws').get().n,
      checkins: preDb.prepare('SELECT count(*) AS n FROM checkins').get().n,
      winterTables: preDb.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name LIKE 'winter_%'").get().n,
    };
    preDb.close();
    assert.equal(preStats.users, 1);
    assert.equal(preStats.draws, 1);
    assert.equal(preStats.checkins, 1);
    assert.equal(preStats.winterTables, 0, 'Pre-winter DB must not have winter_* tables yet');

    // 3. Build release package via tools/prepare-release.mjs
    const pkgOut = JSON.parse(execFileSync(process.execPath, ['tools/prepare-release.mjs', releaseOut], { cwd: ROOT, encoding: 'utf8' }));
    assert.ok(pkgOut.files > 50, `Expected >50 runtime files, got ${pkgOut.files}`);
    assert.ok(existsSync(join(releaseOut, 'buzhi-winter.tar.gz')));
    assert.ok(existsSync(join(releaseOut, 'SHA256SUMS')));

    // 4. Execute backup-production.sh in --isolated-drill mode
    execFileSync('bash', ['deploy/tencent/backup-production.sh', '--isolated-drill'], {
      cwd: ROOT,
      env: {
        ...process.env,
        BUZHI_DB_PATH: dbPath,
        BUZHI_ASSETS_DIR: assetsDir,
        BUZHI_CURRENT_DIR: currentLink,
        BUZHI_BACKUP_ROOT: backupRoot,
        BUZHI_ENV_FILE: envFile,
      },
      encoding: 'utf8',
    });
    const backupEntries = readdirSync(backupRoot);
    const backupArchiveName = backupEntries.find(n => n.endsWith('.tgz'));
    assert.ok(backupArchiveName, 'Backup .tgz archive must be created');
    const backupDirName = backupArchiveName.slice(0, -4);
    const backupDir = join(backupRoot, backupDirName);
    const backupArchive = join(backupRoot, backupArchiveName);

    // 5. Execute restore-backup.py in a separate isolated restore directory
    const restoredDir = join(scratch, 'restored-offhost');
    const restoreStdout = execFileSync('python3', ['deploy/tencent/restore-backup.py', backupArchive, restoredDir], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    const restoreReport = JSON.parse(restoreStdout);
    assert.equal(restoreReport.integrity, 'ok');
    assert.equal(restoreReport.foreignKeyErrors, 0);
    assert.equal(restoreReport.allTablesEqual, true);
    assert.equal(restoreReport.users, preStats.users);
    assert.equal(restoreReport.ledgerRows, preStats.ledger);
    assert.equal(restoreReport.coinsTotal, preStats.coins);
    assert.equal(restoreReport.assetFiles, 1);
    const offhostProof = join(backupDir, 'offhost-verified.json');
    writeFileSync(offhostProof, restoreStdout);

    // 6. Run winter-deploy.py in --isolated-drill mode
    const deployStdout = execFileSync('python3', [
      'deploy/tencent/winter-deploy.py',
      '--isolated-drill',
      '--release-dir', releaseOut,
      '--backup-dir', backupDir,
      '--offhost-proof', offhostProof,
      '--winter-mode', 'on',
      '--current', currentLink,
      '--releases-root', releasesRoot,
      '--db', dbPath,
      '--env-file', envFile,
    ], { cwd: ROOT, encoding: 'utf8' });
    const deployReport = JSON.parse(deployStdout);
    assert.equal(deployReport.deployed, true);
    assert.equal(deployReport.revision, pkgOut.revision);
    assert.equal(readlinkSync(currentLink), deployReport.newRelease);
    assert.equal(statSync(envFile).mode & 0o777, 0o600, 'Env file must stay 0600');
    const updatedEnv = readFileSync(envFile, 'utf8');
    assert.match(updatedEnv, /ENABLE_WINTER_COMMERCE=1/);
    assert.ok(updatedEnv.includes(`RAILWAY_GIT_COMMIT_SHA=${pkgOut.revision}`));

    // 7. Boot deployed release from switched symlink with ENABLE_WINTER_COMMERCE=1 and run winter-verify.py
    const port2 = port1 + 1;
    const base2 = `http://127.0.0.1:${port2}`;
    const srv2 = startServer(currentLink, {
      HOST: '127.0.0.1',
      PORT: String(port2),
      DB_PATH: dbPath,
      ASSET_DIR: assetsDir,
      ADMIN_TOKEN,
      RAILWAY_GIT_COMMIT_SHA: pkgOut.revision,
      ENABLE_WINTER_COMMERCE: '1',
      LONG_TERM_OPERATIONS: '1',
    });
    try {
      await waitHealth(base2);
      const verifyOn = JSON.parse(execFileSync('python3', [
        'deploy/tencent/winter-verify.py',
        '--base-url', base2,
        '--revision', pkgOut.revision,
        '--admin-token', ADMIN_TOKEN,
        '--winter-enabled', '1',
      ], { cwd: ROOT, encoding: 'utf8' }));
      assert.equal(verifyOn.readOnlyVerification, 'PASS');
      assert.equal(verifyOn.winterEnabled, true);
    } finally {
      await stopServer(srv2.proc);
    }

    // Verify additive migration preserved 100% of pre-existing business data & created 10 winter_* tables
    const postDb = new DatabaseSync(dbPath, { readOnly: true });
    assert.deepEqual(postDb.prepare('PRAGMA integrity_check').all().map(r => r.integrity_check), ['ok']);
    assert.equal(postDb.prepare('PRAGMA foreign_key_check').all().length, 0);
    assert.equal(postDb.prepare('SELECT count(*) AS n FROM users').get().n, preStats.users);
    assert.equal(postDb.prepare('SELECT count(*) AS n FROM ledger').get().n, preStats.ledger);
    assert.equal(postDb.prepare('SELECT coalesce(sum(amount),0) AS n FROM ledger').get().n, preStats.coins);
    assert.equal(postDb.prepare('SELECT count(*) AS n FROM draws').get().n, preStats.draws);
    assert.equal(postDb.prepare('SELECT count(*) AS n FROM checkins').get().n, preStats.checkins);
    const winterTableCount = postDb.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name LIKE 'winter_%'").get().n;
    postDb.close();
    assert.equal(winterTableCount, 12, `Expected 12 additive winter_* tables, got ${winterTableCount}`);

    // 8. Rollback drill: flip ENABLE_WINTER_COMMERCE=0 (no DB overwrite), verify legacy routes pass & winter tables preserved
    const port3 = port2 + 1;
    const base3 = `http://127.0.0.1:${port3}`;
    const srv3 = startServer(currentLink, {
      HOST: '127.0.0.1',
      PORT: String(port3),
      DB_PATH: dbPath,
      ASSET_DIR: assetsDir,
      ADMIN_TOKEN,
      RAILWAY_GIT_COMMIT_SHA: pkgOut.revision,
      ENABLE_WINTER_COMMERCE: '0',
      LONG_TERM_OPERATIONS: '1',
    });
    try {
      await waitHealth(base3);
      const verifyOff = JSON.parse(execFileSync('python3', [
        'deploy/tencent/winter-verify.py',
        '--base-url', base3,
        '--revision', pkgOut.revision,
        '--winter-enabled', '0',
      ], { cwd: ROOT, encoding: 'utf8' }));
      assert.equal(verifyOff.readOnlyVerification, 'PASS');
      assert.equal(verifyOff.winterEnabled, false);
    } finally {
      await stopServer(srv3.proc);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('winter-deploy.py exact allowlist on legacy DB (site_modules + commission_* + winter_*) and failure rollback restarts old service', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'buzhi-legacy-rb-'));
  const pidFile = join(scratch, 'svc.pid');
  const stopHook = join(scratch, 'stop.sh');
  const startHook = join(scratch, 'start.sh');
  const statusHook = join(scratch, 'status.sh');

  try {
    const dbPath = join(scratch, 'data', 'island.sqlite');
    const assetsDir = join(scratch, 'data', 'assets');
    const releasesRoot = join(scratch, 'opt', 'releases');
    const oldRelease = join(releasesRoot, 'legacy-baseline');
    const currentLink = join(scratch, 'opt', 'current');
    const backupRoot = join(scratch, 'backups');
    const envFile = join(scratch, 'etc', 'buzhi-sandbox.env');
    const releaseOut = join(scratch, 'release-pkg');
    const port = 15810 + Math.floor(Math.random() * 200);
    const base = `http://127.0.0.1:${port}`;

    mkdirSync(join(scratch, 'data'), { recursive: true });
    mkdirSync(assetsDir, { recursive: true });
    mkdirSync(join(oldRelease, 'server'), { recursive: true });
    mkdirSync(backupRoot, { recursive: true });
    mkdirSync(join(scratch, 'etc'), { recursive: true });

    // Create a minimal runnable legacy baseline server in oldRelease
    writeFileSync(join(oldRelease, 'server', 'index.mjs'), `
import http from 'node:http';
const port = Number(process.env.PORT || ${port});
const rev = process.env.RAILWAY_GIT_COMMIT_SHA || 'legacy';
const srv = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'application/json', 'x-buzhi-revision': rev });
  res.end(JSON.stringify({ ok: true, legacy: true }));
});
srv.listen(port, '127.0.0.1', () => console.log('legacy listening'));
`);
    symlinkSync(oldRelease, currentLink);

    // Seed a TRUE legacy DB (users + ledger only; NO winter_*, NO site_modules, NO commission_*, NO special_commissions*)
    const seedDb = new DatabaseSync(dbPath);
    seedDb.exec(`
      CREATE TABLE users(id TEXT PRIMARY KEY, nickname TEXT NOT NULL, secret_hash TEXT NOT NULL, created_at TEXT NOT NULL, password_hash TEXT);
      CREATE TABLE ledger(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id), amount REAL NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL);
    `);
    seedDb.prepare("INSERT INTO users VALUES('BZI-LEGACY0001','旧岛民','hash','2026-10-20T00:00:00.000Z',NULL)").run();
    seedDb.prepare("INSERT INTO ledger(user_id,amount,reason,created_at) VALUES('BZI-LEGACY0001',100,'历史金币','2026-10-20T00:00:00.000Z')").run();
    seedDb.close();

    writeFileSync(envFile, [
      'NODE_ENV=production',
      'HOST=127.0.0.1',
      `PORT=${port}`,
      `DB_PATH=${dbPath}`,
      `ASSET_DIR=${assetsDir}`,
      `ADMIN_TOKEN=${ADMIN_TOKEN}`,
      'RAILWAY_GIT_COMMIT_SHA=1111111111111111111111111111111111111111',
      'ENABLE_WINTER_COMMERCE=0',
    ].join('\n') + '\n', { mode: 0o600 });

    // Service lifecycle hook scripts mimicking systemd start/stop/is-active
    writeFileSync(startHook, `#!/usr/bin/env bash
set -euo pipefail
set -a; source "${envFile}"; set +a
nohup "${process.execPath}" "${currentLink}/server/index.mjs" >"${scratch}/svc.log" 2>&1 &
echo $! > "${pidFile}"
`, { mode: 0o755 });
    writeFileSync(stopHook, `#!/usr/bin/env bash
if [ -f "${pidFile}" ]; then
  pid=$(cat "${pidFile}")
  kill "$pid" 2>/dev/null || true
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    kill -0 "$pid" 2>/dev/null || break
    sleep 0.1
  done
  kill -9 "$pid" 2>/dev/null || true
  rm -f "${pidFile}"
fi
`, { mode: 0o755 });
    writeFileSync(statusHook, `#!/usr/bin/env bash
if [ -f "${pidFile}" ] && kill -0 "$(cat "${pidFile}")" 2>/dev/null; then
  echo active
  exit 0
fi
echo inactive
exit 3
`, { mode: 0o755 });

    // Package release & take verified stopped backup
    const pkgOut = JSON.parse(execFileSync(process.execPath, ['tools/prepare-release.mjs', releaseOut], { cwd: ROOT, encoding: 'utf8' }));
    execFileSync('bash', ['deploy/tencent/backup-production.sh', '--isolated-drill'], {
      cwd: ROOT,
      env: { ...process.env, BUZHI_DB_PATH: dbPath, BUZHI_ASSETS_DIR: assetsDir, BUZHI_CURRENT_DIR: currentLink, BUZHI_BACKUP_ROOT: backupRoot, BUZHI_ENV_FILE: envFile },
    });
    const backupArchiveName = readdirSync(backupRoot).find(n => n.endsWith('.tgz'));
    const backupDir = join(backupRoot, backupArchiveName.slice(0, -4));
    const backupArchive = join(backupRoot, backupArchiveName);
    const restoreOut = execFileSync('python3', ['deploy/tencent/restore-backup.py', backupArchive, join(scratch, 'offhost-check')], { cwd: ROOT, encoding: 'utf8' });
    const offhostProof = join(backupDir, 'offhost-verified.json');
    writeFileSync(offhostProof, restoreOut);

    // 1. Failure rollback drill FIRST (using a bad health port so startup fails -> must restore old release & restart old server!)
    assert.throws(() => {
      execFileSync('python3', [
        'deploy/tencent/winter-deploy.py',
        '--isolated-drill',
        '--release-dir', releaseOut,
        '--backup-dir', backupDir,
        '--offhost-proof', offhostProof,
        '--winter-mode', 'on',
        '--current', currentLink,
        '--releases-root', releasesRoot,
        '--db', dbPath,
        '--env-file', envFile,
        '--health-url', `http://127.0.0.1:${port + 55}/health`,
        '--start-cmd', `bash ${startHook}`,
        '--stop-cmd', `bash ${stopHook}`,
        '--status-cmd', `bash ${statusHook}`,
      ], { cwd: ROOT, stdio: 'pipe' });
    });

    // Confirm rollback restored old symlink, restored 0600 env, AND old legacy service is running!
    assert.equal(readlinkSync(currentLink), oldRelease, 'Rollback must restore previous symlink');
    assert.match(readFileSync(envFile, 'utf8'), /ENABLE_WINTER_COMMERCE=0/);
    assert.equal(statSync(envFile).mode & 0o777, 0o600);
    const oldHealth = await waitHealth(base);
    assert.equal(oldHealth.headers.get('x-buzhi-revision'), '1111111111111111111111111111111111111111');
    execFileSync('bash', [stopHook]);

    // 2. Seed a TRUE pre-winter production schema copy (all legacy tables present; ZERO winter_*, site_modules, commission_*, special_commissions* tables)
    const dbPath2 = join(scratch, 'data', 'island-clean.sqlite');
    const seedSrv = startServer(ROOT, {
      HOST: '127.0.0.1',
      PORT: String(port + 11),
      DB_PATH: dbPath2,
      ASSET_DIR: assetsDir,
      ADMIN_TOKEN,
      ENABLE_WINTER_COMMERCE: '0',
    });
    try {
      await waitHealth(`http://127.0.0.1:${port + 11}`);
      const reg = await fetch(`http://127.0.0.1:${port + 11}/api/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nickname: '旧版生产岛民', password: 'legacy-password-2026' }),
      });
      assert.equal(reg.status, 200);
    } finally {
      await stopServer(seedSrv.proc);
    }
    const stripDb = new DatabaseSync(dbPath2);
    for (const t of [
      'site_modules',
      'commission_diaries', 'commission_greetings', 'commission_explorations', 'commission_claims', 'commission_task_configs',
      'special_commission_submissions', 'special_commissions',
    ]) {
      stripDb.exec(`DROP TABLE IF EXISTS ${t}`);
    }
    stripDb.close();

    writeFileSync(envFile, [
      'NODE_ENV=production',
      'HOST=127.0.0.1',
      `PORT=${port}`,
      `DB_PATH=${dbPath2}`,
      `ASSET_DIR=${assetsDir}`,
      `ADMIN_TOKEN=${ADMIN_TOKEN}`,
      'RAILWAY_GIT_COMMIT_SHA=1111111111111111111111111111111111111111',
      'ENABLE_WINTER_COMMERCE=0',
    ].join('\n') + '\n', { mode: 0o600 });

    const backupRoot2 = join(scratch, 'backups2');
    mkdirSync(backupRoot2, { recursive: true });
    execFileSync('bash', ['deploy/tencent/backup-production.sh', '--isolated-drill'], {
      cwd: ROOT,
      env: { ...process.env, BUZHI_DB_PATH: dbPath2, BUZHI_ASSETS_DIR: assetsDir, BUZHI_CURRENT_DIR: currentLink, BUZHI_BACKUP_ROOT: backupRoot2, BUZHI_ENV_FILE: envFile },
    });
    const b2Name = readdirSync(backupRoot2).find(n => n.endsWith('.tgz'));
    const b2Dir = join(backupRoot2, b2Name.slice(0, -4));
    const b2Proof = join(b2Dir, 'offhost-verified.json');
    writeFileSync(b2Proof, execFileSync('python3', ['deploy/tencent/restore-backup.py', join(backupRoot2, b2Name), join(scratch, 'offhost-check-2')], { cwd: ROOT, encoding: 'utf8' }));

    // 3. Full live-startup deploy against true legacy DB (adds site_modules + commission_* + winter_*)
    const deployOut = JSON.parse(execFileSync('python3', [
      'deploy/tencent/winter-deploy.py',
      '--isolated-drill',
      '--release-dir', releaseOut,
      '--backup-dir', b2Dir,
      '--offhost-proof', b2Proof,
      '--winter-mode', 'on',
      '--current', currentLink,
      '--releases-root', releasesRoot,
      '--db', dbPath2,
      '--env-file', envFile,
      '--health-url', `${base}/health`,
      '--start-cmd', `bash ${startHook}`,
      '--stop-cmd', `bash ${stopHook}`,
      '--status-cmd', `bash ${statusHook}`,
    ], { cwd: ROOT, encoding: 'utf8' }));

    assert.equal(deployOut.deployed, true);
    assert.ok(deployOut.addedTables.includes('site_modules'), 'site_modules must be in addedTables');
    assert.ok(deployOut.addedTables.includes('commission_claims'), 'commission_claims must be in addedTables');
    assert.ok(deployOut.addedTables.includes('winter_settings'), 'winter_settings must be in addedTables');

    // 4. Confirm winter backend is live, BUT festival remains CLOSED (active: false) by default until GO!
    const fest = await (await fetch(`${base}/api/winter/festival`)).json();
    assert.equal(fest.active, false, 'Festival must remain closed by default on first winter deploy');
    assert.equal(fest.homeMode, 'pearl', 'Default homeMode must stay pearl rollback until switched');
  } finally {
    try { execFileSync('bash', [stopHook], { stdio: 'ignore' }); } catch {}
    rmSync(scratch, { recursive: true, force: true });
  }
});
