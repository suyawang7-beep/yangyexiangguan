import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const ADMIN_TOKEN = 'test-admin-token-permanent-registration-0001';

async function startServer(folder, port) {
  const dbPath = join(folder, 'island.sqlite');
  const assetDir = join(folder, 'assets');
  const child = spawn(process.execPath, ['server/index.mjs'], {
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      DB_PATH: dbPath,
      ASSET_DIR: assetDir,
      ADMIN_TOKEN,
      ENABLE_WINTER_COMMERCE: '1',
      LONG_TERM_OPERATIONS: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${base}/health`);
      if (r.ok) return { child, base };
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  child.kill('SIGKILL');
  throw new Error('Server failed to start');
}

async function api(base, path, { body, token, admin } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (admin) headers.authorization = `Bearer ${ADMIN_TOKEN}`;
  else if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${path}`, {
    method: body !== undefined ? 'POST' : 'GET',
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

test('Permanent registration works when legacy activity phase is ended, with login, membership review, and requestId dedup', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'buzhi-reg-perm-'));
  const port = 16910 + Math.floor(Math.random() * 100);
  const { child, base } = await startServer(folder, port);
  try {
    // 1. Force legacy birthday activity into phase: 'ended'
    const endAct = await api(base, '/api/admin/activity', {
      admin: true,
      body: { startsAt: '2026-01-01T00:00:00.000Z', endsAt: '2026-01-02T00:00:00.000Z' },
    });
    assert.equal(endAct.status, 200);
    const act = await api(base, '/api/activity');
    assert.equal(act.status, 200);
    assert.equal(act.json.phase, 'ended');

    // 2. Validation still enforced (bad password / empty nickname)
    const badPw = await api(base, '/api/register', { body: { nickname: '新岛民', password: 'short' } });
    assert.equal(badPw.status, 400);
    const badNick = await api(base, '/api/register', { body: { nickname: '   ', password: 'ValidPassword123!' } });
    assert.equal(badNick.status, 400);

    // 3. New resident registers cleanly even while legacy activity is ended
    const reqId = 'reg-perm-dedup-001';
    const reg = await api(base, '/api/register', {
      body: { nickname: '冬日新岛民', password: 'ValidPassword123!', requestId: reqId },
    });
    assert.equal(reg.status, 200, JSON.stringify(reg.json));
    assert.match(reg.json.id, /^BZI-/);
    assert.ok(reg.json.recoveryKey && reg.json.recoveryKey.length >= 20);
    assert.equal(reg.json.profile.coins, 50);

    // 4. Duplicate requestId replay returns exact same account without creating duplicate or double-crediting
    const replay = await api(base, '/api/register', {
      body: { nickname: '冬日新岛民', password: 'ValidPassword123!', requestId: reqId },
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.json.already, true);
    assert.equal(replay.json.id, reg.json.id);
    assert.equal(replay.json.profile.coins, 50);

    // Reusing same requestId with different payload is rejected with 409
    const conflict = await api(base, '/api/register', {
      body: { nickname: '另一个岛民', password: 'ValidPassword123!', requestId: reqId },
    });
    assert.equal(conflict.status, 409);

    // 5. Login with password and with recoveryKey both work
    const loginPw = await api(base, '/api/login', {
      body: { id: reg.json.id, password: 'ValidPassword123!', method: 'password' },
    });
    assert.equal(loginPw.status, 200);
    assert.ok(loginPw.json.token);

    const loginRec = await api(base, '/api/login', {
      body: { id: reg.json.id, recoveryKey: reg.json.recoveryKey, method: 'recovery' },
    });
    assert.equal(loginRec.status, 200);
    assert.ok(loginRec.json.token);

    // 6. Membership verification apply & admin approve still work while legacy activity is ended
    const apply = await api(base, '/api/membership/apply', {
      token: loginPw.json.token,
      body: { douyinId: 'dy_new_winter_01', note: '冬日新登岛' },
    });
    assert.equal(apply.status, 200);
    const approve = await api(base, '/api/admin/memberships/review', {
      admin: true,
      body: {
        userId: reg.json.id,
        action: 'approve',
        verificationCode: apply.json.verificationCode,
        note: '核实通过',
        confirmed: true,
      },
    });
    assert.equal(approve.status, 200);

    // 6b. Office daily quiz GET + POST /api/quiz/submit work even while legacy activity is ended
    const qToday = await api(base, '/api/quiz', { token: loginPw.json.token });
    assert.equal(qToday.status, 200);
    assert.equal(qToday.json.questions.length, 5);
    const qSub = await api(base, '/api/quiz/submit', {
      token: loginPw.json.token,
      body: {
        date: qToday.json.date,
        answers: qToday.json.questions.map((q) => ({ questionId: q.id, optionId: q.options[0].id })),
      },
    });
    assert.equal(qSub.status, 200, JSON.stringify(qSub.json));
    assert.ok(Number.isInteger(qSub.json.score));

    // 7. Legacy activity stays ended & legacy fusion stays closed
    const actAfter = await api(base, '/api/activity');
    assert.equal(actAfter.json.phase, 'ended');
    const fuseRes = await api(base, '/api/fuse', { token: loginPw.json.token, body: { cards: [] } });
    assert.ok(fuseRes.status >= 400);
  } finally {
    child.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 200));
    rmSync(folder, { recursive: true, force: true });
  }
});
