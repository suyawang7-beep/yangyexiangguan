import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const PORT = 14338;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = 'shop-fulfillment-test-admin-token-32-chars-ok';
const dir = mkdtempSync(join(tmpdir(), 'buzhi-shop2-test-'));
const dbFile = join(dir, 'island.sqlite');

const proc = spawn(process.execPath, ['server/index.mjs'], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    NODE_ENV: 'development',
    HOST: '127.0.0.1',
    PORT: String(PORT),
    DB_PATH: dbFile,
    ASSET_DIR: join(dir, 'assets'),
    ENABLE_WINTER_COMMERCE: '1',
    LONG_TERM_OPERATIONS: '1',
    ADMIN_TOKEN: ADMIN,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

async function waitHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error('Server failed to start');
}

async function api(path, { method = 'GET', body, token, admin } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (admin) headers.Authorization = 'Bearer ' + ADMIN;
  else if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(`${BASE}/api/${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, data };
}

try {
  await waitHealth();

  // 1. Open winter_shop module via admin/site-modules
  const curMods = await api('admin/site-modules', { admin: true });
  assert.equal(curMods.status, 200);
  const shopMod = (curMods.data.items || []).find(m => m.id === 'winter_shop');
  const mRes = await api('admin/site-modules', {
    method: 'POST',
    admin: true,
    body: { id: 'winter_shop', state: 'open', openAt: null, expectedRevision: shopMod?.revision || 0, confirmed: true },
  });
  assert.equal(mRes.status, 200, 'open winter_shop: ' + JSON.stringify(mRes.data));

  // 2. Register & verify a resident with 200 coins in isolated SQLite
  const reg = await api('register', {
    method: 'POST',
    body: { nickname: '商店测试岛民', password: 'ShopTestPassword2026!' },
  });
  assert.equal(reg.status, 200);
  const uid = reg.data.id;
  const tok = reg.data.token;

  const tdb = new DatabaseSync(dbFile);
  const nowIso = new Date().toISOString();
  tdb.prepare("INSERT OR REPLACE INTO memberships(user_id,douyin_id,normalized_id,status,verification_code,note,review_note,submitted_at,reviewed_at,updated_at) VALUES(?,'dy_shop_1','dy_shop_1','verified','CODE-OK','test','ok',?,?,?)").run(uid, nowIso, nowIso, nowIso);
  tdb.prepare("INSERT INTO ledger(user_id,amount,reason,created_at) VALUES(?,2000,'shop test coins',?)").run(uid, nowIso);
  tdb.close();

  // 3. Create & publish 3 shop items: virtual avatar_frame, physical souvenir, makeup_checkin (grantAmount=2)
  async function createAndPublishShopItem(prod, offer) {
    const d1 = await api('admin/winter/products/draft', { method: 'POST', admin: true, body: { ...prod, expectedRevision: 0, confirmed: true } });
    assert.equal(d1.status, 200, 'prod draft: ' + JSON.stringify(d1.data));
    const pRev = d1.data.products.find(x => x.id === prod.id).revision;
    const p1 = await api('admin/winter/products/publish', { method: 'POST', admin: true, body: { id: prod.id, expectedRevision: pRev, confirmed: true } });
    assert.equal(p1.status, 200, 'prod publish: ' + JSON.stringify(p1.data));

    const od1 = await api('admin/winter/offers/draft', { method: 'POST', admin: true, body: { ...offer, productId: prod.id, expectedRevision: 0, confirmed: true } });
    assert.equal(od1.status, 200, 'offer draft: ' + JSON.stringify(od1.data));
    const oRev = od1.data.offers.find(x => x.id === offer.id).revision;
    const op1 = await api('admin/winter/offers/publish', { method: 'POST', admin: true, body: { id: offer.id, expectedRevision: oRev, confirmed: true } });
    assert.equal(op1.status, 200, 'offer publish: ' + JSON.stringify(op1.data));
  }

  await createAndPublishShopItem(
    { id: 'shop-frame-1', name: '雪花测试头像框', description: '虚拟头像框', series: '2026冬日', rarity: 'SSR', kind: 'avatar_frame', fulfillment: 'virtual', channels: ['shop'], assets: {} },
    { id: 'offer-frame-1', priceTenths: 300, stock: 10, perUserLimit: 5, enabled: true, startsAt: null, endsAt: null }
  );
  await createAndPublishShopItem(
    { id: 'shop-phy-badge-1', name: '实体双闪吧唧', description: '凭核销码发货', series: '2026冬日', rarity: 'UR', kind: 'souvenir', fulfillment: 'physical', channels: ['shop'], assets: {} },
    { id: 'offer-phy-1', priceTenths: 500, stock: 5, perUserLimit: 2, enabled: true, startsAt: null, endsAt: null }
  );
  await createAndPublishShopItem(
    { id: 'shop-makeup-2pack', name: '双倍补签卡礼盒', description: '含2张补签卡', series: '2026冬日', rarity: 'SR', kind: 'makeup_checkin', fulfillment: 'virtual', grantAmount: 2, channels: ['shop'], assets: {} },
    { id: 'offer-makeup-1', priceTenths: 200, stock: 20, perUserLimit: 3, enabled: true, startsAt: null, endsAt: null }
  );

  // 4. Buy avatar_frame -> succeeds & unlocks cosmetic; buying again -> blocked with 409!
  const q1 = await api('winter/shop/quote', { method: 'POST', token: tok, body: { offerId: 'offer-frame-1', quantity: 1 } });
  assert.equal(q1.status, 200);
  const b1 = await api('winter/shop/buy', { method: 'POST', token: tok, body: { offerId: 'offer-frame-1', quantity: 1, quoteId: q1.data.quoteId, requestId: 'req-frame-1' } });
  assert.equal(b1.status, 200);
  assert.equal(b1.data.voucher, null);

  const q1Dup = await api('winter/shop/quote', { method: 'POST', token: tok, body: { offerId: 'offer-frame-1', quantity: 1 } });
  assert.equal(q1Dup.status, 409, 'duplicate cosmetic purchase must be blocked');
  assert.match(q1Dup.data.error, /已拥有/);

  // 5. Buy physical souvenir -> generates voucher code; idempotent retry returns exact same voucher code
  const q2 = await api('winter/shop/quote', { method: 'POST', token: tok, body: { offerId: 'offer-phy-1', quantity: 1 } });
  assert.equal(q2.status, 200);
  const b2 = await api('winter/shop/buy', { method: 'POST', token: tok, body: { offerId: 'offer-phy-1', quantity: 1, quoteId: q2.data.quoteId, requestId: 'req-phy-1' } });
  assert.equal(b2.status, 200);
  assert.match(b2.data.voucher?.code || '', /^BZM-[A-F0-9]{4}-[A-F0-9]{4}$/);
  assert.equal(b2.data.voucher.status, 'pending');
  const b2Retry = await api('winter/shop/buy', { method: 'POST', token: tok, body: { offerId: 'offer-phy-1', quantity: 1, quoteId: q2.data.quoteId, requestId: 'req-phy-1' } });
  assert.equal(b2Retry.status, 200);
  assert.equal(b2Retry.data.voucher.code, b2.data.voucher.code);
  assert.equal(b2Retry.data.coins, b2.data.coins, 'idempotent retry must not double charge');

  // 6. Admin lists physical orders & updates fulfillment status to shipped + tracking note
  const ao1 = await api('admin/winter/orders?fulfillment=physical&status=pending', { admin: true });
  assert.equal(ao1.status, 200);
  assert.equal(ao1.data.items.length, 1);
  assert.equal(ao1.data.items[0].voucher.code, b2.data.voucher.code);

  const ful = await api('admin/winter/orders/fulfill', {
    method: 'POST',
    admin: true,
    body: { userId: uid, requestId: 'req-phy-1', status: 'shipped', note: '顺丰 SF1234567890' },
  });
  assert.equal(ful.status, 200);
  assert.equal(ful.data.voucher.status, 'shipped');
  assert.equal(ful.data.voucher.note, '顺丰 SF1234567890');

  const uOrders = await api('winter/orders', { token: tok });
  const phyOrd = uOrders.data.items.find(x => x.requestId === 'req-phy-1');
  assert.equal(phyOrd.voucher.status, 'shipped');
  assert.equal(phyOrd.voucher.note, '顺丰 SF1234567890');

  // 7. Buy makeup_checkin 2-pack -> adds 2 makeup cards to inventory
  const q3 = await api('winter/shop/quote', { method: 'POST', token: tok, body: { offerId: 'offer-makeup-1', quantity: 1 } });
  assert.equal(q3.status, 200);
  const b3 = await api('winter/shop/buy', { method: 'POST', token: tok, body: { offerId: 'offer-makeup-1', quantity: 1, quoteId: q3.data.quoteId, requestId: 'req-makeup-1' } });
  assert.equal(b3.status, 200);
  const mkItem = b3.data.inventory.find(x => x.productId === 'shop-makeup-2pack');
  assert.equal(mkItem.quantity, 2);

  // Newer virtual orders must not hide an older shipped order from a short filtered list.
  const filtered = await api('admin/winter/orders?fulfillment=physical&status=shipped&limit=1', { admin: true });
  assert.equal(filtered.status, 200);
  assert.deepEqual(filtered.data.items.map(item => item.requestId), ['req-phy-1']);

  console.log('ALL WINTER SHOP 2.0 & PHYSICAL VOUCHER TESTS PASSED (7/7 groups)');
} finally {
  await new Promise(resolve => {
    if (proc.exitCode !== null) return resolve();
    proc.once('exit', resolve);
    proc.kill('SIGTERM');
  });
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
