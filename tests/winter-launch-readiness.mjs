import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createCommerce } from '../server/winter/commerce.mjs';
import { createTickets } from '../server/winter/tickets.mjs';
import { createFestival } from '../server/winter/festival.mjs';

const ROOT = resolve(import.meta.dirname, '..');

function makeDb(filePath) {
  const db = new DatabaseSync(filePath);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE users(id TEXT PRIMARY KEY, nickname TEXT NOT NULL);
    CREATE TABLE ledger(id INTEGER PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), amount INTEGER NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE checkins(user_id TEXT NOT NULL REFERENCES users(id), day TEXT NOT NULL, PRIMARY KEY(user_id, day));
    CREATE TABLE admin_audit(id INTEGER PRIMARY KEY, action TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL);
  `);
  return db;
}

function makeTx(db) {
  return fn => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      db.exec('COMMIT');
      return r;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };
}

function runGuard(dbPath, assetsDir, extra = []) {
  try {
    const stdout = execFileSync(
      process.execPath,
      ['tools/verify-winter-launch-config.mjs', '--db', dbPath, '--assets', assetsDir, ...extra],
      { cwd: ROOT, encoding: 'utf8' }
    );
    return { code: 0, report: JSON.parse(stdout) };
  } catch (err) {
    return { code: err.status, report: JSON.parse(err.stdout.toString()) };
  }
}

test('7-day Beijing check-in 2026-12-25..2026-12-31 yields exactly 500 coins + 3 tickets (including mixed normal checkins)', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'buzhi-7day-'));
  try {
    const db = makeDb(join(scratch, 'island.sqlite'));
    db.prepare("INSERT INTO users VALUES('u1', '冬日验算岛民')").run();
    const tx = makeTx(db);
    let clock = '2026-12-24T15:59:59.000Z';
    const now = () => clock;
    const audit = (action, detail) =>
      db.prepare('INSERT INTO admin_audit(action,detail,created_at) VALUES(?,?,?)').run(action, JSON.stringify(detail), now());
    const verify = uid => {
      if (!db.prepare('SELECT 1 FROM users WHERE id=?').get(uid)) throw Object.assign(Error('no user'), { status: 403 });
    };
    const balanceTenths = uid => db.prepare('SELECT coalesce(sum(amount),0) AS n FROM ledger WHERE user_id=?').get(uid).n * 10;
    const earn = (uid, coins, reason) =>
      db.prepare('INSERT INTO ledger(user_id,amount,reason,created_at) VALUES(?,?,?,?)').run(uid, coins, reason, now());
    const debit = (uid, tenths, reason) => earn(uid, -Math.round(tenths / 10), reason);

    const commerce = createCommerce({ db, tx, now, verify, balanceTenths, debit, audit, assetExists: () => true });
    const tickets = createTickets({ db, tx, now, verify, audit });
    const festival = createFestival({ db, now, tx, audit, verify, tickets, commerce, earn });

    // Enable festival with default 2026-12-25..2026-12-31 rewards
    const initial = festival.adminDetail().config;
    festival.save({ ...initial, enabled: true, confirmed: true, revision: 0 });

    // Before Beijing 2026-12-25 00:00:00 -> rejected 409
    assert.throws(() => festival.stamp('u1'), err => err.status === 409);

    const schedule = [
      { utc: '2026-12-24T16:00:00.000Z', bjDay: '2026-12-25', normalCheckinFirst: false, expCoins: 100, expTickets: 0 },
      { utc: '2026-12-25T16:00:00.000Z', bjDay: '2026-12-26', normalCheckinFirst: true, expCoins: 0, expTickets: 1 },
      { utc: '2026-12-26T20:00:00.000Z', bjDay: '2026-12-27', normalCheckinFirst: false, expCoins: 50, expTickets: 0 },
      { utc: '2026-12-27T18:00:00.000Z', bjDay: '2026-12-28', normalCheckinFirst: false, expCoins: 50, expTickets: 1 },
      { utc: '2026-12-28T17:00:00.000Z', bjDay: '2026-12-29', normalCheckinFirst: false, expCoins: 50, expTickets: 0 },
      { utc: '2026-12-29T16:00:00.000Z', bjDay: '2026-12-30', normalCheckinFirst: false, expCoins: 50, expTickets: 1 },
      { utc: '2026-12-31T15:59:59.000Z', bjDay: '2026-12-31', normalCheckinFirst: true, expCoins: 100, expTickets: 0 },
    ];

    for (const day of schedule) {
      clock = day.utc;
      if (day.normalCheckinFirst) {
        db.prepare('INSERT INTO checkins(user_id,day) VALUES(?,?)').run('u1', day.bjDay);
        earn('u1', 50, '签到 ' + day.bjDay);
      }
      const res = festival.stamp('u1');
      assert.equal(res.coins, day.expCoins, `${day.bjDay} stamp coins delta`);
      assert.equal(res.tickets, day.expTickets, `${day.bjDay} stamp tickets`);
      assert.equal(res.already, undefined);

      // Duplicate stamp same day must be idempotent
      const dup = festival.stamp('u1');
      assert.equal(dup.already, true);
      assert.equal(dup.coins, day.expCoins);
      assert.equal(dup.tickets, day.expTickets);
    }

    // After Beijing 2027-01-01 00:00:00 -> rejected 409
    clock = '2026-12-31T16:00:00.000Z';
    assert.throws(() => festival.stamp('u1'), err => err.status === 409);

    const totalCoins = db.prepare('SELECT coalesce(sum(amount),0) AS n FROM ledger WHERE user_id=?').get('u1').n;
    const totalTickets = tickets.balance('u1');
    const stampsCount = db.prepare('SELECT count(*) AS n FROM winter_stamps WHERE user_id=?').get('u1').n;
    db.close();

    assert.equal(stampsCount, 7);
    assert.equal(totalCoins, 500, '7-day cumulative coins (normal + winter delta) must equal 500');
    assert.equal(totalTickets, 3, '7-day cumulative tickets must equal 3');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('verify-winter-launch-config.mjs blocks test items, empty/zero-stock pools, and passes clean official config', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'buzhi-launch-guard-'));
  try {
    const dbPath = join(scratch, 'island.sqlite');
    const assetsDir = join(scratch, 'assets');
    mkdirSync(join(assetsDir, 'souvenirs'), { recursive: true });
    const fakeWebp = Buffer.from('RIFF\x18\x00\x00\x00WEBPVP8L\x0c\x00\x00\x00\x2f\x00\x00\x00\x00\x00\x00\x00');
    const hash = createHash('sha256').update(fakeWebp).digest('hex');
    const assetUrl = `/assets/souvenirs/${hash}.webp`;
    writeFileSync(join(assetsDir, 'souvenirs', `${hash}.webp`), fakeWebp);

    const db = makeDb(dbPath);
    const tx = makeTx(db);
    const now = () => '2026-12-25T04:00:00.000Z';
    const audit = (action, detail) =>
      db.prepare('INSERT INTO admin_audit(action,detail,created_at) VALUES(?,?,?)').run(action, JSON.stringify(detail), now());
    const verify = () => {};
    const commerce = createCommerce({
      db, tx, now, verify, balanceTenths: () => 0, debit: () => {}, audit,
      assetExists: u => u === assetUrl,
    });
    const tickets = createTickets({ db, tx, now, verify, audit });
    const festival = createFestival({ db, now, tx, audit, verify, tickets, commerce, earn: () => {} });

    // Case 1: Fresh DB with empty catalog & empty pool -> NO-GO
    const r1 = runGuard(dbPath, assetsDir);
    assert.equal(r1.code, 2);
    assert.equal(r1.report.verdict, 'NO-GO');
    assert.ok(r1.report.blockers.some(b => b.includes('扭蛋奖池为空')));
    assert.ok(r1.report.blockers.some(b => b.includes('周边商店')));

    // Case 2: Publish a synthetic/test product -> NO-GO
    commerce.saveProduct({
      id: 'winter-test-01', expectedRevision: 0, name: '测试贝母挂件', description: '联调测试商品',
      series: 'winter-2026', rarity: 'SR', channels: ['shop', 'gacha'], assets: { front: assetUrl }, confirmed: true,
    });
    commerce.publishProduct({ id: 'winter-test-01', expectedRevision: 1, confirmed: true });
    const r2 = runGuard(dbPath, assetsDir);
    assert.equal(r2.code, 2);
    assert.ok(r2.report.blockers.some(b => b.includes('禁止测试/占位商品上线')));

    // Remove test product and seed clean official-format products/offer/pool
    db.prepare('DELETE FROM winter_products').run();
    commerce.saveProduct({
      id: 'winter-badge-01', expectedRevision: 0, name: '冬日贝母徽章', description: '2026冬日庆典限定马口铁徽章',
      series: 'winter-2026', rarity: 'SR', channels: ['shop', 'gacha'], assets: { front: assetUrl }, confirmed: true,
    });
    commerce.publishProduct({ id: 'winter-badge-01', expectedRevision: 1, confirmed: true });
    commerce.saveOffer({
      id: 'offer-badge-01', expectedRevision: 0, productId: 'winter-badge-01',
      priceTenths: 1200, stock: 50, perUserLimit: 2, enabled: true, startsAt: null, endsAt: null, confirmed: true,
    });
    commerce.publishOffer({ id: 'offer-badge-01', expectedRevision: 1, confirmed: true });

    const baseCfg = festival.adminDetail().config;
    festival.save({
      ...baseCfg,
      enabled: true,
      pool: [{ id: 'winter-badge-01', weight: 10000, toy: 'bird', stock: 10 }],
      confirmed: true,
      revision: baseCfg.revision,
    });

    // Case 3: Clean official-format config -> GO
    const r3 = runGuard(dbPath, assetsDir, ['--require-enabled']);
    assert.equal(r3.code, 0, JSON.stringify(r3.report));
    assert.equal(r3.report.verdict, 'GO');
    assert.equal(r3.report.summary.checkinTotalCoins, 500);
    assert.equal(r3.report.summary.checkinTotalTickets, 3);

    // Case 4: Pool stock exhausted -> NO-GO
    const cfg3 = festival.adminDetail().config;
    festival.save({
      ...cfg3,
      pool: [{ id: 'winter-badge-01', weight: 10000, toy: 'bird', stock: 1 }],
      confirmed: true,
      revision: cfg3.revision,
    });
    db.prepare("INSERT INTO users VALUES('u1','岛民')").run();
    db.prepare("INSERT INTO winter_rolls VALUES('u1','req-00000001','winter-badge-01',?)").run(now());
    const r4 = runGuard(dbPath, assetsDir, ['--require-enabled']);
    assert.equal(r4.code, 2);
    assert.ok(r4.report.blockers.some(b => b.includes('剩余库存为 0')));
    db.close();
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('decor/winter-tree-tag.webp hot-swap updates /api/assets-manifest and serves WebP; winter-tree.js reads it & auto-refreshes', async () => {
  const treeJs = readFileSync(join(ROOT, 'ui-preview', 'winter-tree.js'), 'utf8');
  execFileSync(process.execPath, ['--check', join(ROOT, 'ui-preview', 'winter-tree.js')]);
  assert.ok(treeJs.includes("decor/winter-tree-tag.webp"), 'winter-tree.js must read decor/winter-tree-tag.webp');
  assert.ok(treeJs.includes('setInterval'), 'winter-tree.js must periodically refresh day/night mode');
  assert.ok(treeJs.includes('serverClockOffsetMs'), 'winter-tree.js must anchor auto day/night clock to server time');

  const scratch = mkdtempSync(join(tmpdir(), 'buzhi-tree-tag-'));
  const port = 15810 + Math.floor(Math.random() * 300);
  const base = `http://127.0.0.1:${port}`;
  const adminToken = 'tree-tag-admin-token-0123456789abcdef0123456789';
  const proc = spawn(process.execPath, ['server/index.mjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      DB_PATH: join(scratch, 'island.sqlite'),
      ASSET_DIR: join(scratch, 'assets'),
      ADMIN_TOKEN: adminToken,
      ENABLE_WINTER_COMMERCE: '1',
      LONG_TERM_OPERATIONS: '1',
    },
    stdio: 'ignore',
  });
  try {
    for (let i = 0; i < 80; i++) {
      try { if ((await fetch(`${base}/health`)).ok) break; } catch {}
      await new Promise(r => setTimeout(r, 80));
    }

    const mBefore = await (await fetch(`${base}/api/assets-manifest`)).json();
    assert.equal(mBefore.assets['decor/winter-tree-tag.webp'], false);

    // Valid minimal >=24-byte RIFF WEBP VP8L payload
    const webp = Buffer.from('RIFF\x1c\x00\x00\x00WEBPVP8L\x10\x00\x00\x00\x2f\x00\x00\x00\x00\x07\x10\xfe\x8f\xfe\x07\x00\x00\x00\x00\x00');
    const up = await fetch(`${base}/api/admin/assets/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'decor/winter-tree-tag.webp', base64: webp.toString('base64') }),
    });
    assert.equal(up.status, 200, `upload failed: ${await up.clone().text()}`);

    const mAfter = await (await fetch(`${base}/api/assets-manifest`)).json();
    assert.equal(mAfter.assets['decor/winter-tree-tag.webp'], true);
    assert.ok(mAfter.versions['decor/winter-tree-tag.webp'] > 0);

    const imgRes = await fetch(`${base}/assets/decor/winter-tree-tag.webp?v=${mAfter.versions['decor/winter-tree-tag.webp']}`);
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('content-type'), 'image/webp');
    assert.deepEqual(Buffer.from(await imgRes.arrayBuffer()), webp);
  } finally {
    proc.kill('SIGTERM');
    await new Promise(r => { proc.once('exit', r); setTimeout(r, 2000); });
    rmSync(scratch, { recursive: true, force: true });
  }
});
