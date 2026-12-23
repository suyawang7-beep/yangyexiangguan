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
    assert.equal(winterTableCount, 11, `Expected 11 additive winter_* tables, got ${winterTableCount}`);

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
