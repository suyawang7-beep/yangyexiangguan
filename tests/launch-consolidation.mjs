import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { verifyAccount } from './helpers/membership.cjs';
import { QUIZ_BANK } from '../server/quiz.mjs';

const ADMIN_TOKEN = 'launch-consolidation-admin-token-0123456789';

function startServer(envExtra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'buzhi-launch-consol-'));
  const port = 16100 + Math.floor(Math.random() * 600);
  const child = spawn(process.execPath, ['server/index.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      DB_PATH: join(dir, 'island.sqlite'),
      ASSET_DIR: join(dir, 'assets'),
      ADMIN_TOKEN,
      ENABLE_WINTER_COMMERCE: '1',
      ...envExtra,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const base = `http://127.0.0.1:${port}`;
  const ready = new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server start timeout')), 12000);
    child.stdout.on('data', (chunk) => {
      if (String(chunk).includes('listening')) { clearTimeout(t); resolve(); }
    });
    child.on('exit', (code) => { clearTimeout(t); reject(new Error(`server exited ${code}`)); });
  });
  return {
    base,
    ready,
    cleanup: async () => {
      if (child.exitCode === null) {
        child.kill('SIGTERM');
        await new Promise((r) => child.once('exit', r));
      }
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

async function api(base, path, body, token = ADMIN_TOKEN, expectedStatus = 200) {
  const r = await fetch(`${base}/api/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await r.json();
  assert.equal(r.status, expectedStatus, `${path} expected ${expectedStatus}, got ${r.status}: ${JSON.stringify(data)}`);
  return data;
}

test('Dec 25 launch consolidation: module gates, fusion retirement, Breeze Commission Book, and birthday copy cleanup', async () => {
  const srv = startServer();
  try {
    await srv.ready;

    // 1. Default Dec 25 module states
    const mods = await api(srv.base, 'site-modules', null, null);
    assert.equal(mods.modules.winter_tree.isOpen, true);
    assert.equal(mods.modules.winter_gacha.isOpen, true);
    assert.equal(mods.modules.office.isOpen, true);
    assert.equal(mods.modules.resident.isOpen, true);
    assert.equal(mods.modules.winter_checkin.isOpen, true);
    assert.equal(mods.modules.winter_shop.isOpen, false);
    assert.equal(mods.modules.studio.isOpen, false);

    // Direct URL blocking for closed modules
    const shopPage = await fetch(`${srv.base}/winter-shop.html`);
    assert.equal(shopPage.status, 403);
    assert.match(await shopPage.text(), /即将开放/);

    const studioPage = await fetch(`${srv.base}/studio/`, { redirect: 'manual' });
    assert.equal(studioPage.status, 403);
    assert.match(await studioPage.text(), /即将开放/);

    const studioRoot = await fetch(`${srv.base}/studio`, { redirect: 'manual' });
    assert.equal(studioRoot.status, 403);

    // Register & verify resident
    const user = await api(srv.base, 'register', { nickname: '冬日验收岛民', password: 'winter-password-20261225' }, null);
    await verifyAccount(srv.base, ADMIN_TOKEN, user);

    // Closed module API blocked, historical reads preserved
    await api(srv.base, 'winter/shop/quote', { offerId: 'offer-x', quantity: 1 }, user.token, 403);
    await api(srv.base, 'winter/shop/buy', { offerId: 'offer-x', quantity: 1, quoteId: 'q', requestId: 'req-1' }, user.token, 403);
    const orders = await api(srv.base, 'winter/orders', null, user.token, 200);
    assert.deepEqual(orders.items, []);
    const inv = await api(srv.base, 'winter/inventory', null, user.token, 200);
    assert.deepEqual(inv.items, []);

    // Unauthorized module switch blocked
    await api(srv.base, 'admin/site-modules', { id: 'studio', state: 'open', openAt: null, expectedRevision: 0, confirmed: true }, user.token, 403);

    // Scheduled future stays closed; scheduled past opens immediately; immediate open works without restart
    const future = new Date(Date.now() + 3600_000).toISOString();
    const past = new Date(Date.now() - 60_000).toISOString();
    const afterFuture = await api(srv.base, 'admin/site-modules', { id: 'studio', state: 'scheduled', openAt: future, expectedRevision: 0, confirmed: true });
    assert.equal(afterFuture.modules.studio.isOpen, false);
    assert.equal((await fetch(`${srv.base}/studio/`)).status, 403);

    // Revision conflict rejected
    await api(srv.base, 'admin/site-modules', { id: 'studio', state: 'open', openAt: null, expectedRevision: 0, confirmed: true }, ADMIN_TOKEN, 409);

    const afterPast = await api(srv.base, 'admin/site-modules', { id: 'studio', state: 'scheduled', openAt: past, expectedRevision: 1, confirmed: true });
    assert.equal(afterPast.modules.studio.isOpen, true);
    assert.equal((await fetch(`${srv.base}/studio/`)).status, 200);

    // Close studio back
    await api(srv.base, 'admin/site-modules', { id: 'studio', state: 'closed', openAt: null, expectedRevision: 2, confirmed: true });
    assert.equal((await fetch(`${srv.base}/studio/`)).status, 403);

    // 2. Legacy card fusion retirement (history preserved)
    const fusionPage = await fetch(`${srv.base}/fusion.html`);
    assert.equal(fusionPage.status, 410);
    assert.match(await fusionPage.text(), /旧融卡工坊已关闭/);
    await api(srv.base, 'fuse', { first: 'N-1', second: 'N-2', requestId: 'a'.repeat(24) }, user.token, 410);
    await api(srv.base, 'admin/island-mail/send', {
      userId: user.id,
      title: '测试融卡邮件',
      message: '不应允许',
      kind: 'fusion',
      amount: 1,
      reason: '测试拦截',
      requestId: '11111111-1111-4111-8111-111111111111',
    }, ADMIN_TOKEN, 410);
    const fusionArchive = await api(srv.base, 'admin/v2/fusion', null, ADMIN_TOKEN, 200);
    assert.equal(fusionArchive.records, 0);

    // 3. Breeze Commission Book (Batch 1 + Batch 2 + atomic coins & permanent tickets)
    const officeHtml = await (await fetch(`${srv.base}/office.html`)).text();
    assert.match(officeHtml, /海风委托簿/);
    assert.doesNotMatch(officeHtml, /fusion\.html/);

    const initialComm = await api(srv.base, 'commissions', null, user.token);
    const ids = initialComm.items.map((x) => x.id);
    assert.deepEqual(ids, ['quiz', 'diary']);
    const coinsBefore = initialComm.balances.coins;
    const ticketsBefore = initialComm.balances.tickets;

    // 3a. Daily quiz (>=3 correct -> 5 coins, idempotent)
    const todayQuiz = await api(srv.base, 'quiz', null, user.token);
    const answerMap = new Map(QUIZ_BANK.map((q) => [q.id, q.correct]));
    const quizRes = await api(srv.base, 'quiz/submit', {
      date: todayQuiz.date,
      answers: todayQuiz.questions.map((q) => ({ questionId: q.id, optionId: answerMap.get(q.id) })),
    }, user.token);
    assert.equal(quizRes.passed, true);
    assert.equal(quizRes.rewardGranted, 0, 'quiz submit must not double-grant old 25 birthday coins');

    const afterQuizClaim = await api(srv.base, 'commissions/claim', { taskId: 'quiz' }, user.token);
    assert.equal(afterQuizClaim.balances.coins, coinsBefore + 5);
    const dupQuizClaim = await api(srv.base, 'commissions/claim', { taskId: 'quiz' }, user.token);
    assert.equal(dupQuizClaim.alreadyClaimed, true);
    assert.equal(dupQuizClaim.balances.coins, coinsBefore + 5);

    // 3b. Weekly observation diary (30-2000 chars -> 1 permanent ticket, anti-duplicate)
    await api(srv.base, 'commissions/diary', { content: '字数太短' }, user.token, 400);
    const diaryBody = '今天在不吱岛的海边散步，看到雪啾在星愿之树下轻轻拍打翅膀，海风很温柔，决定把这份冬日心情认真记在岛屿观察日记里。';
    await api(srv.base, 'commissions/diary', { content: diaryBody }, user.token);
    await api(srv.base, 'commissions/diary', { content: diaryBody }, user.token, 409);

    const afterDiaryClaim = await api(srv.base, 'commissions/claim', { taskId: 'diary' }, user.token);
    assert.equal(afterDiaryClaim.balances.tickets, ticketsBefore + 1);
    const dupDiaryClaim = await api(srv.base, 'commissions/claim', { taskId: 'diary' }, user.token);
    assert.equal(dupDiaryClaim.alreadyClaimed, true);
    assert.equal(dupDiaryClaim.balances.tickets, ticketsBefore + 1);

    // 3c. Admin special commission (2 tickets after review)
    await api(srv.base, 'admin/commissions/configure', {
      id: 'winter-special-01',
      name: '冬日初雪特别委托',
      description: '写下你在冬日庆典中最喜欢的一个瞬间。',
      threshold: '已认证岛民',
      startsAt: new Date(Date.now() - 3600_000).toISOString(),
      endsAt: new Date(Date.now() + 86400_000).toISOString(),
      rewardType: 'tickets',
      rewardCoins: 0,
      rewardTickets: 2,
      limit: 'once',
      requiresReview: true,
      status: 'active',
      expectedRevision: 0,
      confirmed: true,
    });
    const sub = await api(srv.base, 'commissions/special', {
      id: 'winter-special-01',
      content: '在星愿之树下看到双星汇聚成树的那一刻非常温柔，希望新的一年大家都在不吱岛平安快乐。',
    }, user.token);
    await api(srv.base, 'commissions/claim', { taskId: 'special:winter-special-01' }, user.token, 409);
    await api(srv.base, 'admin/commissions/review', { id: sub.id, decision: 'approved', expectedRevision: 1, confirmed: true });
    const afterSpecial = await api(srv.base, 'commissions/claim', { taskId: 'special:winter-special-01' }, user.token);
    assert.equal(afterSpecial.balances.tickets, ticketsBefore + 3);

    // 3d. Batch 2 exploration strictly blocked before server verification even when enabled
    await api(srv.base, 'admin/commissions/task', {
      id: 'exploration',
      name: '海岛探索',
      description: '完成指定地标真实互动',
      period: 'week',
      enabled: true,
      rewardType: 'tickets',
      rewardCoins: 0,
      rewardTickets: 1,
      maxClaims: 1,
      startsAt: null,
      endsAt: null,
      expectedRevision: 0,
      confirmed: true,
    });
    await api(srv.base, 'commissions/claim', { taskId: 'exploration' }, user.token, 409);

    // 4. Birthday copy cleanup check on served pages
    const collHtml = await (await fetch(`${srv.base}/collection.html`)).text();
    assert.match(collHtml, /正在整理岛屿回忆/);
    assert.doesNotMatch(collHtml, /正在整理生日回忆/);

    const passHtml = await (await fetch(`${srv.base}/passport.html`)).text();
    assert.match(passHtml, /登岛处|岛民通行证/);
    assert.doesNotMatch(passHtml, /生日通行证/);
    assert.equal((await fetch(`${srv.base}/landing.css`)).status, 200);
    assert.equal((await fetch(`${srv.base}/assets/landing-pass.png`)).status, 200);
  } finally {
    await srv.cleanup();
  }
});
