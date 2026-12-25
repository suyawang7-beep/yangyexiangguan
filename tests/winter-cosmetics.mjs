import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { verifyAccount } from './helpers/membership.cjs';

const ADMIN_TOKEN = 'cosmetics-isolated-admin-token-0123456789';
// Minimal valid lossless 1x1 transparent WebP (VP8L)
const TINY_WEBP_B64 = 'UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';

function startServer() {
  const dir = mkdtempSync(join(tmpdir(), 'buzhi-cosmetics-test-'));
  const port = 16500 + Math.floor(Math.random() * 400);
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

test('gacha prize kinds (souvenir, medal, avatar_frame): transparent upload, auto-unlock, duplicate count without extra coins, equip/switch/unequip', async () => {
  const srv = startServer();
  try {
    await srv.ready;

    // 1. Upload independent transparent WebP assets for souvenir, medal, and 2 avatar frames
    const uploadAsset = async (itemName) => {
      const res = await api(srv.base, 'admin/souvenir-assets/save', {
        itemName,
        description: itemName + '透明素材',
        license: '不吱岛官方原创素材',
        base64: TINY_WEBP_B64,
        expectedRevision: 0,
        confirmed: true,
      });
      return res.items.find((x) => x.itemName === itemName).imageUrl;
    };
    const upSouvenir = { url: await uploadAsset('雪啾摆件') };
    const upMedal = { url: await uploadAsset('星海守望勋章') };
    const upFrame1 = { url: await uploadAsset('冰晶星光头像框') };
    const upFrame2 = { url: await uploadAsset('雪樱贝母头像框') };

    // 2. Create & publish products of all 3 kinds (plus default-kind backward compatibility check)
    await api(srv.base, 'admin/winter/products/draft', {
      id: 'prize-souvenir-1', name: '围巾肥啾挂件', description: '普通纪念品', series: 'winter-2026',
      rarity: 'R', channels: ['gacha'], assets: { front: upSouvenir.url }, expectedRevision: 0, confirmed: true,
    });
    await api(srv.base, 'admin/winter/products/publish', { id: 'prize-souvenir-1', expectedRevision: 1, confirmed: true });

    await api(srv.base, 'admin/winter/products/draft', {
      id: 'prize-medal-1', name: '星海守望勋章', description: '显示在岛民档案的纪念勋章', series: 'winter-2026',
      rarity: 'SR', kind: 'medal', channels: ['gacha'], assets: { front: upMedal.url }, expectedRevision: 0, confirmed: true,
    });
    await api(srv.base, 'admin/winter/products/publish', { id: 'prize-medal-1', expectedRevision: 1, confirmed: true });

    await api(srv.base, 'admin/winter/products/draft', {
      id: 'prize-frame-1', name: '冰晶星光头像框', description: '套在岛民头像外圈的透明头像框', series: 'winter-2026',
      rarity: 'SSR', kind: 'avatar_frame', channels: ['gacha'], assets: { front: upFrame1.url }, expectedRevision: 0, confirmed: true,
    });
    await api(srv.base, 'admin/winter/products/publish', { id: 'prize-frame-1', expectedRevision: 1, confirmed: true });

    await api(srv.base, 'admin/winter/products/draft', {
      id: 'prize-frame-2', name: '雪樱贝母头像框', description: '第二款头像框用于测试更换', series: 'winter-2026',
      rarity: 'UR', kind: 'avatar_frame', channels: ['gacha'], assets: { front: upFrame2.url }, expectedRevision: 0, confirmed: true,
    });
    await api(srv.base, 'admin/winter/products/publish', { id: 'prize-frame-2', expectedRevision: 1, confirmed: true });

    // Verify catalog exposes normalized kind for all 4 items
    const cat = await api(srv.base, 'winter/catalog', null, null);
    assert.equal(cat.items.find((x) => x.id === 'prize-souvenir-1').kind, 'souvenir');
    assert.equal(cat.items.find((x) => x.id === 'prize-medal-1').kind, 'medal');
    assert.equal(cat.items.find((x) => x.id === 'prize-frame-1').kind, 'avatar_frame');

    // Register & verify resident and grant tickets via existing winter_ticket_ledger
    const user = await api(srv.base, 'register', { nickname: '装扮测试岛民', password: 'cosmetics-password-2026' }, null);
    await verifyAccount(srv.base, ADMIN_TOKEN, user);
    await api(srv.base, 'admin/winter/tickets/grant', {
      userId: user.id, amount: 5, reason: '装扮测试发券', requestId: 'cos-test-grant-01', confirmed: true,
    });

    const coinsBefore = (await api(srv.base, 'me', null, user.token)).coins;

    // Cannot equip unowned avatar_frame
    await api(srv.base, 'winter/cosmetics/equip', { slot: 'avatar_frame', productId: 'prize-frame-1' }, user.token, 403);

    // 3. Configure gacha pool with 100% prize-frame-1 and roll TWICE to verify auto-unlock + duplicate rule
    let fest = await api(srv.base, 'admin/winter/festival');
    let saved = await api(srv.base, 'admin/winter/festival', {
      ...fest.config, enabled: true, pool: [{ id: 'prize-frame-1', weight: 10000, toy: 'bird', stock: 10 }], confirmed: true,
    });

    const roll1 = await api(srv.base, 'winter/roll', { requestId: 'cos-roll-frame-1a', revision: saved.revision }, user.token);
    assert.equal(roll1.id, 'prize-frame-1');
    assert.equal(roll1.kind, 'avatar_frame');
    assert.equal(roll1.quantity, 1);
    assert.equal(roll1.newlyUnlocked, true);

    const roll2 = await api(srv.base, 'winter/roll', { requestId: 'cos-roll-frame-1b', revision: saved.revision }, user.token);
    assert.equal(roll2.id, 'prize-frame-1');
    assert.equal(roll2.quantity, 2);
    assert.equal(roll2.newlyUnlocked, false, 'duplicate roll must not re-unlock');

    // Duplicate roll must NOT grant extra coins
    const coinsAfterDup = (await api(srv.base, 'me', null, user.token)).coins;
    assert.equal(coinsAfterDup, coinsBefore, 'duplicate cosmetic must not convert to extra coins');

    // 4. Roll medal & second avatar frame
    fest = await api(srv.base, 'admin/winter/festival');
    saved = await api(srv.base, 'admin/winter/festival', {
      ...fest.config, pool: [{ id: 'prize-medal-1', weight: 10000, toy: 'star', stock: 10 }], confirmed: true,
    });
    const rollMedal = await api(srv.base, 'winter/roll', { requestId: 'cos-roll-medal-1', revision: saved.revision }, user.token);
    assert.equal(rollMedal.kind, 'medal');
    assert.equal(rollMedal.newlyUnlocked, true);

    fest = await api(srv.base, 'admin/winter/festival');
    saved = await api(srv.base, 'admin/winter/festival', {
      ...fest.config, pool: [{ id: 'prize-frame-2', weight: 10000, toy: 'prince', stock: 10 }], confirmed: true,
    });
    await api(srv.base, 'winter/roll', { requestId: 'cos-roll-frame-2', revision: saved.revision }, user.token);

    // 5. Slot mismatch rejected (cannot equip medal into avatar_frame slot)
    await api(srv.base, 'winter/cosmetics/equip', { slot: 'avatar_frame', productId: 'prize-medal-1' }, user.token, 400);

    // 6. Equip avatar_frame & medal -> reflected in /api/winter/cosmetics and /api/me
    const eq1 = await api(srv.base, 'winter/cosmetics/equip', { slot: 'avatar_frame', productId: 'prize-frame-1' }, user.token);
    assert.equal(eq1.equipped.avatarFrame.productId, 'prize-frame-1');
    assert.equal(eq1.unlocked.avatarFrames.find((x) => x.productId === 'prize-frame-1').quantity, 2);

    const eq2 = await api(srv.base, 'winter/cosmetics/equip', { slot: 'medal', productId: 'prize-medal-1' }, user.token);
    assert.equal(eq2.equipped.medal.productId, 'prize-medal-1');

    const me = await api(srv.base, 'me', null, user.token);
    assert.equal(me.cosmetics.avatarFrame.productId, 'prize-frame-1');
    assert.equal(me.cosmetics.medal.productId, 'prize-medal-1');

    // 7. Switch avatar frame to prize-frame-2, then unequip medal
    const sw = await api(srv.base, 'winter/cosmetics/equip', { slot: 'avatar_frame', productId: 'prize-frame-2' }, user.token);
    assert.equal(sw.equipped.avatarFrame.productId, 'prize-frame-2');

    const un = await api(srv.base, 'winter/cosmetics/equip', { slot: 'medal', productId: null }, user.token);
    assert.equal(un.equipped.medal, null);
    assert.equal(un.unlocked.medals.length, 1, 'unequipping must preserve unlocked inventory');

    // 8. Verify coins (main ledger), jiubi (offline tally), makeup_checkin (pass count), and badge prizes
    await api(srv.base, 'admin/winter/tickets/grant', {
      userId: user.id, amount: 4, reason: '扩展奖品类型测试', requestId: 'cos-test-grant-02', confirmed: true,
    });
    for (const p of [
      { id: 'prize-coins-50', name: '50 金币礼包', kind: 'coins', grantAmount: 50, assets: {} },
      { id: 'prize-jiubi-10', name: '10 啾币', kind: 'jiubi', grantAmount: 10, assets: {} },
      { id: 'prize-makeup-2', name: '打卡补签次数 × 2', kind: 'makeup_checkin', grantAmount: 2, assets: {} },
      { id: 'prize-badge-1', name: '雪啾纪念徽章', kind: 'badge', grantAmount: 1, assets: { front: upSouvenir.url } },
    ]) {
      await api(srv.base, 'admin/winter/products/draft', {
        ...p, description: p.name, series: 'winter-2026', rarity: 'SR', channels: ['gacha'], expectedRevision: 0, confirmed: true,
      });
      await api(srv.base, 'admin/winter/products/publish', { id: p.id, expectedRevision: 1, confirmed: true });
    }
    const coinsPre = (await api(srv.base, 'me', null, user.token)).coins;

    for (const [pid, reqId] of [
      ['prize-coins-50', 'cos-roll-coins-50'],
      ['prize-jiubi-10', 'cos-roll-jiubi-10'],
      ['prize-makeup-2', 'cos-roll-makeup-2'],
      ['prize-badge-1', 'cos-roll-badge-1'],
    ]) {
      fest = await api(srv.base, 'admin/winter/festival');
      saved = await api(srv.base, 'admin/winter/festival', {
        ...fest.config, pool: [{ id: pid, weight: 10000, toy: 'bird', stock: 10 }], confirmed: true,
      });
      await api(srv.base, 'winter/roll', { requestId: reqId, revision: saved.revision }, user.token);
    }

    const coinsPost = (await api(srv.base, 'me', null, user.token)).coins;
    assert.equal(coinsPost, coinsPre + 50, 'coins prize must credit existing ledger by grantAmount (50) and jiubi must not touch coins');
    const cosFinal = await api(srv.base, 'winter/cosmetics', null, user.token);
    assert.equal(cosFinal.summary.jiubiTotal, 10);
    assert.equal(cosFinal.summary.makeupTotal, 2);
    assert.equal(cosFinal.unlocked.badges.length, 1);
  } finally {
    await srv.cleanup();
  }
});
