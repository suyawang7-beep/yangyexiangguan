import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createTickets } from '../server/winter/tickets.mjs';
import { createCommerce } from '../server/winter/commerce.mjs';
import { createFestival } from '../server/winter/festival.mjs';

const db = new DatabaseSync(':memory:');
db.exec(`
  CREATE TABLE users(id TEXT PRIMARY KEY, nickname TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE memberships(user_id TEXT PRIMARY KEY, status TEXT NOT NULL);
  CREATE TABLE checkins(user_id TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY(user_id, day));
  CREATE TABLE ledger(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, amount REAL NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL);
`);

let fakeNow = '2026-12-27T04:00:00.000Z'; // 2026-12-27 12:00 Beijing time (Day 3)
const now = () => fakeNow;
const tx = (fn) => {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }
};
const earn = (uid, amount, reason) => {
  db.prepare('INSERT INTO ledger(user_id,amount,reason,created_at) VALUES(?,?,?,?)').run(uid, amount, reason, now());
};
const coinBalance = (uid) => db.prepare('SELECT coalesce(sum(amount),0) n FROM ledger WHERE user_id=?').get(uid).n;
const verify = (uid) => {
  const row = db.prepare("SELECT status FROM memberships WHERE user_id=? AND status='verified'").get(uid);
  if (!row) throw Object.assign(Error('未认证'), { status: 403 });
};
const audits = [];
const audit = (action, detail) => audits.push({ action, detail });

const tickets = createTickets({ db, now, tx, audit, verify });
const commerce = createCommerce({
  db, now, tx, audit, verify,
  balanceTenths: (uid) => Math.round(coinBalance(uid) * 10),
  debit: (uid, tenths, reason) => earn(uid, -tenths / 10, reason),
  assetExists: () => true,
});
const festival = createFestival({ db, now, tx, audit, verify, tickets, commerce, earn });

// Seed 2 verified residents
for (const [id, name] of [['BZI-TEST-A', '岛民甲'], ['BZI-TEST-B', '岛民乙']]) {
  db.prepare('INSERT INTO users VALUES(?,?,?)').run(id, name, '2026-12-24T10:00:00.000Z');
  db.prepare('INSERT INTO memberships VALUES(?,?)').run(id, 'verified');
}

// Enable winter festival (12.25 - 12.31 Beijing time) with default freeMakeupDay = 2026-12-25
const cur = festival.config();
festival.save({
  ...cur,
  enabled: true,
  fx: true,
  homeMode: 'tree',
  confirmed: true,
  revision: cur.revision,
});

// 1. Normal check-in on today (2026-12-27, Day 3: 20 coins + 2 tickets)
const s1 = festival.stamp('BZI-TEST-A');
assert.equal(s1.coins, 20);
assert.equal(s1.tickets, 2);
assert.equal(coinBalance('BZI-TEST-A'), 20);
assert.equal(tickets.balance('BZI-TEST-A'), 2);
// Repeat normal check-in is idempotent
const s1Dup = festival.stamp('BZI-TEST-A');
assert.equal(s1Dup.already, true);
assert.equal(coinBalance('BZI-TEST-A'), 20);
assert.equal(tickets.balance('BZI-TEST-A'), 2);

// 2. Passport shows missed 12.25 (free available) & 12.26, 0 cards
const p0 = festival.passport('BZI-TEST-A');
assert.deepEqual(p0.missedDays, ['2026-12-25', '2026-12-26']);
assert.equal(p0.freeMakeup.available, true);
assert.equal(p0.freeMakeup.day, '2026-12-25');
assert.equal(p0.makeupCards, 0);

// 3. Trying to makeup 2026-12-26 without a card must fail (409)
assert.throws(() => festival.makeup('BZI-TEST-A', { day: '2026-12-26' }), (e) => e.status === 409);
assert.equal(coinBalance('BZI-TEST-A'), 20);

// 4. Admin batch grants 2 makeup cards to residents who missed 2026-12-26
const g1 = festival.grantMakeupCards({
  confirmed: true,
  scope: 'missed_day',
  targetDay: '2026-12-26',
  amount: 2,
  reason: '测试批量发卡',
  requestId: 'test-mk-grant-0001',
});
assert.equal(g1.grantedCount, 2);
assert.equal(g1.skippedCount, 0);
assert.equal(festival.passport('BZI-TEST-A').makeupCards, 2);

// Idempotent replay with same requestId must skip all
const g1Dup = festival.grantMakeupCards({
  confirmed: true,
  scope: 'missed_day',
  targetDay: '2026-12-26',
  amount: 2,
  reason: '测试批量发卡',
  requestId: 'test-mk-grant-0001',
});
assert.equal(g1Dup.grantedCount, 0);
assert.equal(g1Dup.skippedCount, 2);
assert.equal(festival.passport('BZI-TEST-A').makeupCards, 2);

// 5. Free first-day makeup on 2026-12-25 takes PRIORITY over backpack card (must NOT deduct card!)
const mFree = festival.makeup('BZI-TEST-A', { day: '2026-12-25' });
assert.equal(mFree.free, true);
assert.equal(mFree.usedCard, false);
assert.equal(mFree.coins, 20);
assert.equal(mFree.tickets, 3);
assert.equal(mFree.makeupCards, 2); // Card untouched!
assert.equal(coinBalance('BZI-TEST-A'), 40);
assert.equal(tickets.balance('BZI-TEST-A'), 5);

// Repeat click on 2026-12-25 is idempotent (no extra reward, no card deducted)
const mFreeDup = festival.makeup('BZI-TEST-A', { day: '2026-12-25' });
assert.equal(mFreeDup.already, true);
assert.equal(mFreeDup.makeupCards, 2);
assert.equal(coinBalance('BZI-TEST-A'), 40);
assert.equal(tickets.balance('BZI-TEST-A'), 5);

// 6. Backpack card makeup on 2026-12-26 (Day 2: 30 coins + 0 tickets)
const mCard = festival.makeup('BZI-TEST-A', { day: '2026-12-26' });
assert.equal(mCard.free, false);
assert.equal(mCard.usedCard, true);
assert.equal(mCard.coins, 30);
assert.equal(mCard.tickets, 0);
assert.equal(mCard.makeupCards, 1);
assert.equal(coinBalance('BZI-TEST-A'), 70);
assert.equal(tickets.balance('BZI-TEST-A'), 5);

// Repeat click on 2026-12-26 must NOT deduct another card or give extra coins!
const mCardDup = festival.makeup('BZI-TEST-A', { day: '2026-12-26' });
assert.equal(mCardDup.already, true);
assert.equal(mCardDup.makeupCards, 1);
assert.equal(coinBalance('BZI-TEST-A'), 70);

// 7. Forbidden dates: future date & today & out-of-range must reject without deducting card
assert.throws(() => festival.makeup('BZI-TEST-A', { day: '2026-12-28' }), (e) => e.status === 400);
assert.throws(() => festival.makeup('BZI-TEST-A', { day: '2026-12-24' }), (e) => e.status === 400);
assert.throws(() => festival.makeup('BZI-TEST-B', { day: '2026-12-27' }), (e) => e.status === 409);
assert.equal(festival.passport('BZI-TEST-A').makeupCards, 1);
assert.equal(festival.passport('BZI-TEST-B').makeupCards, 2);

// 8. Coin-difference rule for legacy checkin on 2026-12-26 (10 coins already paid -> pays 20 coin diff)
db.prepare('INSERT INTO checkins VALUES(?,?)').run('BZI-TEST-B', '2026-12-26');
earn('BZI-TEST-B', 10, '签到 2026-12-26');
const mDiff = festival.makeup('BZI-TEST-B', { day: '2026-12-26' });
assert.equal(mDiff.coins, 20); // 30 - 10 = 20
assert.equal(mDiff.usedCard, true);
assert.equal(coinBalance('BZI-TEST-B'), 30);

// 9. Republish the prize with a new quantity without changing the pool or previous awards.
const prize = {
  id: 'test-makeup-gacha', name: '打卡补签', description: '', series: 'winter',
  rarity: 'R', kind: 'makeup_checkin', grantAmount: 20, channels: ['gacha'], assets: {},
  expectedRevision: 0, confirmed: true,
};
commerce.saveProduct(prize);
commerce.publishProduct({ ...prize, expectedRevision: 1 });
const poolConfig = festival.save({
  ...festival.config(), pool: [{ id: prize.id, weight: 10000 }], confirmed: true,
});
const originalRoll = { requestId: 'original-makeup-award', revision: poolConfig.revision };
assert.equal(festival.roll('BZI-TEST-B', originalRoll).grantAmount, 20);
commerce.saveProduct({ ...prize, grantAmount: 1, expectedRevision: 2 });
commerce.publishProduct({ ...prize, expectedRevision: 3 });
assert.equal(festival.config().revision, poolConfig.revision);
assert.deepEqual(festival.config().pool, poolConfig.pool);

const originalQuantity = festival.passport('BZI-TEST-B').makeupCards;
const replay = festival.roll('BZI-TEST-B', originalRoll);
assert.equal(replay.already, true);
assert.equal(replay.kind, 'makeup_checkin');
assert.equal(replay.grantAmount, 20);
assert.equal(festival.passport('BZI-TEST-B').makeupCards, originalQuantity);

const newRoll = festival.roll('BZI-TEST-A', { ...originalRoll, requestId: 'updated-makeup-award' });
assert.equal(newRoll.grantAmount, 1);
assert.equal(festival.passport('BZI-TEST-A').makeupCards, 2);

console.log('ALL WINTER MAKEUP CHECK-IN TESTS PASSED (9/9 groups)');
