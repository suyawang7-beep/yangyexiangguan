import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createOcIdentity } from '../server/oc-identity.mjs';
import { createMessageBoard } from '../server/message-board.mjs';

const tmpDir = mkdtempSync(join(tmpdir(), 'buzhi-nick-test-'));
try {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY, nickname TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE memberships(user_id TEXT PRIMARY KEY, status TEXT NOT NULL);
    CREATE TABLE oc_profiles(id TEXT PRIMARY KEY, name TEXT NOT NULL, image TEXT NOT NULL DEFAULT '', hidden INTEGER NOT NULL DEFAULT 0);
  `);

  let fakeNow = '2026-12-25T12:00:00.000Z';
  const now = () => fakeNow;
  const tx = (fn) => {
    db.exec('BEGIN IMMEDIATE');
    try { const out = fn(); db.exec('COMMIT'); return out; }
    catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
  };
  const audits = [];
  const audit = (action, detail) => audits.push({ action, detail });
  const err = (status, message) => Object.assign(Error(message), { status });

  const ocIdentity = createOcIdentity({ db, tx, now, assetDir: tmpDir, audit });
  const board = createMessageBoard(db, audit, tx, { resolveIdentity: (uid) => ocIdentity.publicIdentity(uid) });

  db.prepare('INSERT INTO users VALUES(?,?,?)').run('BZI-NICK-A001', '原名小岛民', fakeNow);
  db.prepare('INSERT INTO users VALUES(?,?,?)').run('BZI-NICK-B002', '另一位岛民', fakeNow);
  db.prepare('INSERT INTO memberships VALUES(?,?)').run('BZI-NICK-A001', 'verified');
  db.prepare('INSERT INTO memberships VALUES(?,?)').run('BZI-NICK-B002', 'verified');
  db.prepare('INSERT INTO oc_profiles VALUES(?,?,?,0)').run('oc-snow-bird', '雪啾本啾', '/assets/oc/oc-snow-bird.webp');
  ocIdentity.bind({ userId: 'BZI-NICK-A001', ocId: 'oc-snow-bird', confirmed: true });

  // Post 1 non-anonymous (A001) and 1 anonymous (B002) message before renaming
  board.submit('BZI-NICK-A001', { body: '实名留言测试', anonymous: false });
  board.submit('BZI-NICK-B002', { body: '匿名留言测试', anonymous: true });

  // 1. Policy before first change
  const p0 = ocIdentity.nicknamePolicy('BZI-NICK-A001');
  assert.equal(p0.canChange, true);
  assert.equal(p0.isFirstChange, true);

  // 2. Invalid lengths & no-op rejected
  assert.throws(() => ocIdentity.changeNickname('BZI-NICK-A001', { nickname: '' }), (e) => e.status === 400);
  assert.throws(() => ocIdentity.changeNickname('BZI-NICK-A001', { nickname: '一二三四五六七八九十一二三四五六七八九十一' }), (e) => e.status === 400);
  assert.throws(() => ocIdentity.changeNickname('BZI-NICK-A001', { nickname: '原名小岛民' }), (e) => e.status === 400);

  // 3. First change succeeds immediately, updates identity & non-anonymous message, preserves OC name & anonymous privacy
  const r1 = ocIdentity.changeNickname('BZI-NICK-A001', { nickname: '初雪雪啾' });
  assert.equal(r1.nickname, '初雪雪啾');
  assert.equal(r1.identity.nickname, '初雪雪啾');
  assert.equal(r1.identity.boundOc.name, '雪啾本啾'); // OC name stays independent!
  assert.equal(r1.nicknamePolicy.canChange, false);

  const msgs = board.publicRows();
  const realMsg = msgs.find((m) => m.body === '实名留言测试');
  const anonMsg = msgs.find((m) => m.body === '匿名留言测试');
  assert.equal(realMsg.author, '初雪雪啾');
  assert.equal(realMsg.identity.nickname, '初雪雪啾');
  assert.equal(anonMsg.author, '匿名岛民');
  assert.equal(anonMsg.identity, null);

  // 4. Duplicate nickname allowed for another resident
  const rDup = ocIdentity.changeNickname('BZI-NICK-B002', { nickname: '初雪雪啾' });
  assert.equal(rDup.nickname, '初雪雪啾');

  // 5. Second change within 7 days rejected (429)
  fakeNow = '2026-12-28T12:00:00.000Z'; // +3 days
  assert.throws(() => ocIdentity.changeNickname('BZI-NICK-A001', { nickname: '三天后改名' }), (e) => e.status === 429);

  // 6. Admin assist rename works anytime and records audit + history
  const rAdm = ocIdentity.adminChangeNickname({
    userId: 'BZI-NICK-A001',
    nickname: '管理员协助新名',
    reason: '岛民错别字申请协助',
    confirmed: true,
  });
  assert.equal(rAdm.nickname, '管理员协助新名');
  assert.equal(ocIdentity.identitySummary('BZI-NICK-A001').boundOc.name, '雪啾本啾');

  // 7. After 7 days from resident's first change, resident can change again
  fakeNow = '2027-01-01T12:00:01.000Z'; // +7 days + 1s
  assert.equal(ocIdentity.nicknamePolicy('BZI-NICK-A001').canChange, true);
  const r2 = ocIdentity.changeNickname('BZI-NICK-A001', { nickname: '新年小雪啾' });
  assert.equal(r2.nickname, '新年小雪啾');

  // 8. History recorded all 4 changes (3 for A001 + 1 for B002)
  const histAll = ocIdentity.nicknameHistory('');
  assert.equal(histAll.items.length, 4);
  const histA = ocIdentity.nicknameHistory('BZI-NICK-A001');
  assert.equal(histA.items.length, 3);
  assert.equal(histA.items[1].actor, 'admin');

  console.log('ALL RESIDENT NICKNAME & HANGER IDENTITY TESTS PASSED (8/8 groups)');
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}
