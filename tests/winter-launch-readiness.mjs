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

test('7-day Beijing check-in 2026-12-25..2026-12-31 yields exactly 200 coins + 8 tickets (including mixed legacy checkins) and daily free gacha lifecycle', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'buzhi-7day-'));
  try {
    const db = makeDb(join(scratch, 'island.sqlite'));
    db.prepare("INSERT INTO users VALUES('u1', '冬日验算岛民')").run();
    db.prepare("INSERT INTO users VALUES('u2', '零券免费抽岛民')").run();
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

    // Publish 1 gacha item so we can also test daily free roll across all 7 days + post-event cancellation
    commerce.saveProduct({
      id: 'winter-2026-gacha-bird', expectedRevision: 0, name: '围巾肥啾冬日徽章', description: '正式形态',
      series: '收藏', rarity: 'N', channels: ['gacha'], assets: {}, confirmed: true,
    });
    commerce.publishProduct({ id: 'winter-2026-gacha-bird', expectedRevision: 1, confirmed: true });

    // Enable festival with default 2026-12-25..2026-12-31 rewards (200 coins + 8 tickets)
    const initial = festival.adminDetail().config;
    festival.save({
      ...initial,
      enabled: true,
      pool: [{ id: 'winter-2026-gacha-bird', weight: 10000, toy: 'bird', stock: null }],
      confirmed: true,
      revision: 0,
    });

    // Before Beijing 2026-12-25 00:00:00 -> stamp & roll both rejected 409
    assert.throws(() => festival.stamp('u1'), err => err.status === 409);
    assert.throws(() => festival.roll('u2', { requestId: 'pre-open-001', revision: 1 }), err => err.status === 409);

    const schedule = [
      { utc: '2026-12-24T16:00:00.000Z', bjDay: '2026-12-25', normalCheckinFirst: false, expCoins: 20, expTickets: 3 },
      { utc: '2026-12-25T16:00:00.000Z', bjDay: '2026-12-26', normalCheckinFirst: true, expCoins: 20, expTickets: 0 }, // 10 normal + 20 delta = 30
      { utc: '2026-12-26T20:00:00.000Z', bjDay: '2026-12-27', normalCheckinFirst: false, expCoins: 20, expTickets: 2 },
      { utc: '2026-12-27T18:00:00.000Z', bjDay: '2026-12-28', normalCheckinFirst: false, expCoins: 30, expTickets: 0 },
      { utc: '2026-12-28T17:00:00.000Z', bjDay: '2026-12-29', normalCheckinFirst: false, expCoins: 30, expTickets: 0 },
      { utc: '2026-12-29T16:00:00.000Z', bjDay: '2026-12-30', normalCheckinFirst: false, expCoins: 30, expTickets: 0 },
      { utc: '2026-12-31T15:59:59.000Z', bjDay: '2026-12-31', normalCheckinFirst: true, expCoins: 30, expTickets: 3 }, // 10 normal + 30 delta = 40
    ];

    for (const day of schedule) {
      clock = day.utc;
      if (day.normalCheckinFirst) {
        db.prepare('INSERT INTO checkins(user_id,day) VALUES(?,?)').run('u1', day.bjDay);
        earn('u1', 10, '签到 ' + day.bjDay);
      }
      const res = festival.stamp('u1');
      assert.equal(res.coins, day.expCoins, `${day.bjDay} stamp coins delta`);
      assert.equal(res.tickets, day.expTickets, `${day.bjDay} stamp tickets`);
      assert.equal(res.already, undefined);

      // Duplicate stamp same day must be idempotent
      const dup = festival.stamp('u1');
      assert.equal(dup.already, true);

      // u2 (0 tickets) gets EXACTLY 1 daily free gacha roll per Beijing day; 2nd same-day roll fails 409
      assert.equal(festival.passport('u2').freeRollAvailable, true);
      const freeRes = festival.roll('u2', { requestId: `free-${day.bjDay}`, revision: 1 });
      assert.equal(freeRes.free, true);
      assert.equal(festival.passport('u2').freeRollAvailable, false);
      assert.throws(() => festival.roll('u2', { requestId: `extra-${day.bjDay}`, revision: 1 }), err => err.status === 409);
    }

    // After Beijing 2027-01-01 00:00:00 -> stamps rejected 409, daily free roll cancelled, permanent ticket roll stays open!
    clock = '2026-12-31T16:00:00.000Z';
    assert.throws(() => festival.stamp('u1'), err => err.status === 409);
    assert.equal(festival.view().active, false);
    assert.equal(festival.view().freeRollActive, false);
    assert.equal(festival.view().gachaOpen, true);
    assert.equal(festival.passport('u2').freeRollAvailable, false);
    assert.throws(() => festival.roll('u2', { requestId: 'post-event-free-blocked', revision: 1 }), err => err.status === 409);

    // u1 still holds 8 permanent tickets from 7-day checkin -> CAN still roll permanently after festival ends!
    const postRoll = festival.roll('u1', { requestId: 'post-event-ticket-ok', revision: 1 });
    assert.equal(postRoll.free, false);
    assert.equal(tickets.balance('u1'), 7);

    const totalCoins = db.prepare('SELECT coalesce(sum(amount),0) AS n FROM ledger WHERE user_id=?').get('u1').n;
    const stampsCount = db.prepare('SELECT count(*) AS n FROM winter_stamps WHERE user_id=?').get('u1').n;
    const u2FreeCount = db.prepare('SELECT count(*) AS n FROM winter_free_rolls WHERE user_id=?').get('u2').n;
    db.close();

    assert.equal(stampsCount, 7);
    assert.equal(totalCoins, 200, '7-day cumulative coins (legacy + winter delta) must equal 200');
    assert.equal(u2FreeCount, 7, 'u2 received exactly 7 daily free rolls across 12.25..12.31');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('verify-winter-launch-config.mjs blocks test items, empty/zero-stock pools, missing tree art, and passes clean official config & template', () => {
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

    // Case 1: Fresh DB with empty catalog & empty pool (winter_shop closed by default) -> NO-GO due to empty pool, shop is warning only
    const r1 = runGuard(dbPath, assetsDir);
    assert.equal(r1.code, 2);
    assert.equal(r1.report.verdict, 'NO-GO');
    assert.ok(r1.report.blockers.some(b => b.includes('扭蛋奖池为空')));
    assert.ok(!r1.report.blockers.some(b => b.includes('周边商店')), 'Closed winter_shop must not block launch');
    assert.ok(r1.report.warnings.some(w => w.includes('周边商店')));

    // Case 2: Publish a synthetic/test product -> NO-GO
    commerce.saveProduct({
      id: 'winter-test-01', expectedRevision: 0, name: '测试贝母挂件', description: '联调测试商品',
      series: 'winter-2026', rarity: 'SR', channels: ['shop', 'gacha'], assets: { front: assetUrl }, confirmed: true,
    });
    commerce.publishProduct({ id: 'winter-test-01', expectedRevision: 1, confirmed: true });
    const r2 = runGuard(dbPath, assetsDir);
    assert.equal(r2.code, 2);
    assert.ok(r2.report.blockers.some(b => b.includes('禁止测试/占位商品上线')));

    // Remove test product and seed clean official-format gacha product (0 shop offers while winter_shop is closed)
    db.prepare('DELETE FROM winter_products').run();
    commerce.saveProduct({
      id: 'winter-badge-01', expectedRevision: 0, name: '冬日贝母徽章', description: '2026冬日庆典限定马口铁徽章',
      series: 'winter-2026', rarity: 'SR', channels: ['shop', 'gacha'], assets: { front: assetUrl }, confirmed: true,
    });
    commerce.publishProduct({ id: 'winter-badge-01', expectedRevision: 1, confirmed: true });

    const baseCfg = festival.adminDetail().config;
    festival.save({
      ...baseCfg,
      enabled: true,
      homeMode: 'pearl',
      pool: [{ id: 'winter-badge-01', weight: 10000, toy: 'bird', stock: 10 }],
      confirmed: true,
      revision: baseCfg.revision,
    });

    // Case 3A: Day-1 phased launch: winter_shop closed + 0 shop offers + valid gacha pool -> GO!
    const r3Day1 = runGuard(dbPath, assetsDir, ['--require-enabled']);
    assert.equal(r3Day1.code, 0, JSON.stringify(r3Day1.report));
    assert.equal(r3Day1.report.verdict, 'GO');
    assert.equal(r3Day1.report.summary.shopOffersRequired, false);
    assert.equal(r3Day1.report.summary.activeShopOffers, 0);

    // Case 3B: Open winter_shop with 0 offers -> NO-GO!
    db.exec("CREATE TABLE IF NOT EXISTS site_modules(id TEXT PRIMARY KEY, state TEXT NOT NULL, open_at TEXT, revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL)");
    db.prepare("INSERT OR REPLACE INTO site_modules(id, state, open_at, revision, updated_at) VALUES('winter_shop','open',NULL,1,?)").run(now());
    const r3ShopEmpty = runGuard(dbPath, assetsDir, ['--require-enabled']);
    assert.equal(r3ShopEmpty.code, 2);
    assert.ok(r3ShopEmpty.report.blockers.some(b => b.includes('周边商店模块已开放')));

    // Publish official shop offer -> now GO with shop open too!
    commerce.saveOffer({
      id: 'offer-badge-01', expectedRevision: 0, productId: 'winter-badge-01',
      priceTenths: 1200, stock: 50, perUserLimit: 2, enabled: true, startsAt: null, endsAt: null, confirmed: true,
    });
    commerce.publishOffer({ id: 'offer-badge-01', expectedRevision: 1, confirmed: true });

    const r3 = runGuard(dbPath, assetsDir, ['--require-enabled']);
    assert.equal(r3.code, 0, JSON.stringify(r3.report));
    assert.equal(r3.report.verdict, 'GO');
    assert.equal(r3.report.summary.homeMode, 'pearl');
    assert.equal(r3.report.summary.checkinTotalCoins, 200);
    assert.equal(r3.report.summary.checkinTotalTickets, 8);

    // Case 3C: Altered day-by-day distribution (still summing to 200+8) -> NO-GO!
    const cfgBadDay = festival.adminDetail().config;
    const badRewards = cfgBadDay.rewards.map(r => ({ ...r }));
    badRewards[0].coins = 30; badRewards[1].coins = 20;
    festival.save({ ...cfgBadDay, rewards: badRewards, confirmed: true, revision: cfgBadDay.revision });
    const rBadDay = runGuard(dbPath, assetsDir);
    assert.equal(rBadDay.code, 2);
    assert.ok(rBadDay.report.blockers.some(b => b.includes('第 1 天签到奖励')));
    const cfgRestore = festival.adminDetail().config;
    festival.save({ ...cfgRestore, rewards: baseCfg.rewards, confirmed: true, revision: cfgRestore.revision });

    // Case 4A: Switching homeMode to 'tree' without clean day/night art (neither uploaded nor bundled) -> NO-GO
    const cfgTree = festival.adminDetail().config;
    festival.save({ ...cfgTree, homeMode: 'tree', confirmed: true, revision: cfgTree.revision });
    const rTreeMissing = runGuard(dbPath, assetsDir, ['--require-enabled', '--bundled-assets', join(scratch, 'no-bundled')]);
    assert.equal(rTreeMissing.code, 2);
    assert.ok(rTreeMissing.report.blockers.some(b => b.includes('首页模式为 tree')));

    // Case 4B: With bundled clean desktop day/night art present in repo assets/ -> homeMode='tree' achieves GO
    const rTreeOk = runGuard(dbPath, assetsDir, ['--require-enabled']);
    assert.equal(rTreeOk.code, 0, JSON.stringify(rTreeOk.report));
    assert.equal(rTreeOk.report.verdict, 'GO');
    assert.equal(rTreeOk.report.summary.homeMode, 'tree');

    // Case 5: Pool stock exhausted -> NO-GO
    const cfgStock = festival.adminDetail().config;
    festival.save({
      ...cfgStock,
      homeMode: 'pearl',
      pool: [{ id: 'winter-badge-01', weight: 10000, toy: 'bird', stock: 1 }],
      confirmed: true,
      revision: cfgStock.revision,
    });
    db.prepare("INSERT INTO users VALUES('u1','岛民')").run();
    db.prepare("INSERT INTO winter_rolls VALUES('u1','req-00000001','winter-badge-01',?)").run(now());
    const r4 = runGuard(dbPath, assetsDir, ['--require-enabled']);
    assert.equal(r4.code, 2);
    assert.ok(r4.report.blockers.some(b => b.includes('剩余库存为 0')));
    db.close();

    // Case 6: Official template passes sandbox end-to-end GO acceptance
    const tplOut = JSON.parse(execFileSync(
      process.execPath,
      ['tools/validate-winter-template.mjs', '--template', 'docs/winter-2026/official-catalog-template.json', '--verify-in-sandbox'],
      { cwd: ROOT, encoding: 'utf8' }
    ));
    assert.equal(tplOut.ok, true);
    assert.equal(tplOut.guardReport.verdict, 'GO');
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
