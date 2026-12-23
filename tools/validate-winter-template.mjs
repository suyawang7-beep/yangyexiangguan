#!/usr/bin/env node
/**
 * Validate and sandbox-accept an official Winter 2026 catalog + gacha pool JSON template.
 * NEVER touches production paths or production databases.
 *
 * Usage:
 *   node tools/validate-winter-template.mjs --template docs/winter-2026/official-catalog-template.json
 *   node tools/validate-winter-template.mjs --template docs/winter-2026/official-catalog-template.json --verify-in-sandbox
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const TEST_MARKER_RE = /(测试|合成|占位|示例|演练|demo|fixture|smoke|synthetic|placeholder|dummy|(^|[-_])test([-_]|$))/i;
const TOY_KEYS = new Set(['bird', 'cat', 'lighthouse', 'tree', 'house', 'star', 'zhizhi', 'caicai', 'prince']);

function parseArgs(argv) {
  const opts = { template: '', sandbox: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--template') opts.template = argv[++i] || '';
    else if (argv[i] === '--verify-in-sandbox') opts.sandbox = true;
  }
  if (!opts.template) {
    console.error('Usage: node tools/validate-winter-template.mjs --template <json> [--verify-in-sandbox]');
    process.exit(1);
  }
  return opts;
}

function validateStatic(tpl) {
  const errors = [];
  if (!tpl.festival || !Array.isArray(tpl.festival.rewards)) errors.push('缺少 festival.rewards');
  else {
    const coins = tpl.festival.rewards.reduce((s, r) => s + (r.coins || 0), 0);
    const tickets = tpl.festival.rewards.reduce((s, r) => s + (r.tickets || 0), 0);
    if (tpl.festival.rewards.length !== 7) errors.push(`签到天数应为 7 天，当前为 ${tpl.festival.rewards.length}`);
    if (coins !== 200 || tickets !== 8) errors.push(`七日签到总计应为 200 金币 + 8 券，当前为 ${coins} 金币 + ${tickets} 券`);
  }

  const productIds = new Set();
  for (const p of tpl.products || []) {
    if (productIds.has(p.id)) errors.push(`重复商品 ID: ${p.id}`);
    productIds.add(p.id);
    if (TEST_MARKER_RE.test(`${p.id} ${p.name} ${p.description || ''} ${p.series || ''}`)) {
      errors.push(`禁止测试/占位标记进入正式模板: ${p.id} (${p.name})`);
    }
    if (!p.souvenirAsset || !existsSync(resolve(ROOT, p.souvenirAsset))) {
      errors.push(`商品 ${p.id} 的本地 WebP 素材不存在: ${p.souvenirAsset}`);
    }
  }

  const offerIds = new Set();
  for (const o of tpl.offers || []) {
    if (offerIds.has(o.id)) errors.push(`重复上架 ID: ${o.id}`);
    offerIds.add(o.id);
    const prod = (tpl.products || []).find(p => p.id === o.productId);
    if (!prod || !prod.channels.includes('shop')) errors.push(`上架 ${o.id} 指向无效商店商品 ${o.productId}`);
    if (!Number.isSafeInteger(o.priceTenths) || o.priceTenths <= 0) errors.push(`上架 ${o.id} 价格无效`);
    if (!Number.isSafeInteger(o.stock) || o.stock <= 0) errors.push(`上架 ${o.id} 库存必须 > 0`);
  }

  const pool = tpl.gachaPool || [];
  const weightSum = pool.reduce((s, x) => s + (x.weight || 0), 0);
  if (!pool.length) errors.push('gachaPool 不能为空');
  if (weightSum !== 10000) errors.push(`gachaPool 权重总和须为 10000，当前为 ${weightSum}`);
  const poolIds = new Set();
  for (const item of pool) {
    if (poolIds.has(item.id)) errors.push(`奖池重复项: ${item.id}`);
    poolIds.add(item.id);
    const prod = (tpl.products || []).find(p => p.id === item.id);
    if (!prod || !prod.channels.includes('gacha')) errors.push(`奖池项 ${item.id} 未开放 gacha 渠道`);
    if (!TOY_KEYS.has(item.toy)) errors.push(`奖池项 ${item.id} toy 绑定无效: ${item.toy}`);
    if (item.stock !== null && (!Number.isSafeInteger(item.stock) || item.stock <= 0)) errors.push(`奖池项 ${item.id} stock 须为正整数或 null`);
  }
  return errors;
}

async function verifyInSandbox(tpl) {
  const scratch = mkdtempSync(join(tmpdir(), 'buzhi-tpl-accept-'));
  const port = 16110 + Math.floor(Math.random() * 400);
  const base = `http://127.0.0.1:${port}`;
  const adminToken = 'template-accept-admin-token-0123456789abcdef';
  const dbPath = join(scratch, 'island.sqlite');
  const assetsDir = join(scratch, 'assets');

  const proc = spawn(process.execPath, ['server/index.mjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      DB_PATH: dbPath,
      ASSET_DIR: assetsDir,
      ADMIN_TOKEN: adminToken,
      ENABLE_WINTER_COMMERCE: '1',
      LONG_TERM_OPERATIONS: '1',
    },
    stdio: 'ignore',
  });

  async function api(path, body, auth = adminToken) {
    const r = await fetch(`${base}/api/${path}`, {
      method: body !== undefined ? 'POST' : 'GET',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(`${path} -> ${r.status}: ${JSON.stringify(j)}`);
    return j;
  }

  try {
    for (let i = 0; i < 80; i++) {
      try { if ((await fetch(`${base}/health`)).ok) break; } catch {}
      await new Promise(r => setTimeout(r, 80));
    }

    // 1. Upload souvenir WebPs (deduplicated by local path)
    const uploadedUrls = new Map();
    let idx = 0;
    for (const p of tpl.products) {
      if (uploadedUrls.has(p.souvenirAsset)) continue;
      idx++;
      const buf = readFileSync(resolve(ROOT, p.souvenirAsset));
      const res = await api('admin/souvenir-assets/save', {
        itemName: `冬日纪念图${idx}`,
        description: '模板验收素材',
        license: '不吱岛官方冬日庆典素材',
        expectedRevision: 0,
        confirmed: true,
        base64: buf.toString('base64'),
      });
      const url = res.imageUrl || res.item?.imageUrl || (await api('admin/souvenir-assets')).items.find(x => x.itemName === `冬日纪念图${idx}`).imageUrl;
      uploadedUrls.set(p.souvenirAsset, url);
    }

    // 2. Draft & publish every product via real admin endpoints
    for (const p of tpl.products) {
      const url = uploadedUrls.get(p.souvenirAsset);
      await api('admin/winter/products/draft', {
        id: p.id, expectedRevision: 0, name: p.name, description: p.description,
        series: p.series, rarity: p.rarity, channels: p.channels,
        assets: { front: url, thumb: url }, confirmed: true,
      });
      await api('admin/winter/products/publish', { id: p.id, expectedRevision: 1, confirmed: true });
    }

    // 3. Draft & publish every shop offer
    for (const o of tpl.offers) {
      await api('admin/winter/offers/draft', {
        id: o.id, expectedRevision: 0, productId: o.productId,
        priceTenths: o.priceTenths, stock: o.stock, perUserLimit: o.perUserLimit,
        enabled: o.enabled, startsAt: o.startsAt, endsAt: o.endsAt, confirmed: true,
      });
      await api('admin/winter/offers/publish', { id: o.id, expectedRevision: 1, confirmed: true });
    }

    // 4. Save festival config & gacha pool
    const current = await api('admin/winter/festival');
    await api('admin/winter/festival', {
      ...tpl.festival,
      rewards: tpl.festival.rewards.map(({ coins, tickets }) => ({ coins, tickets })),
      pool: tpl.gachaPool,
      confirmed: true,
      revision: current.config.revision,
    });

    // 5. Run official read-only pre-launch guard against sandbox DB & assets
    const guardOut = JSON.parse(execFileSync(
      process.execPath,
      ['tools/verify-winter-launch-config.mjs', '--db', dbPath, '--assets', assetsDir, '--require-enabled'],
      { cwd: ROOT, encoding: 'utf8' }
    ));
    if (guardOut.verdict !== 'GO') throw new Error(`Guard returned ${guardOut.verdict}: ${JSON.stringify(guardOut.blockers)}`);
    return guardOut;
  } finally {
    proc.kill('SIGTERM');
    await new Promise(r => { proc.once('exit', r); setTimeout(r, 2000); });
    rmSync(scratch, { recursive: true, force: true });
  }
}

const opts = parseArgs(process.argv.slice(2));
const tpl = JSON.parse(readFileSync(resolve(ROOT, opts.template), 'utf8'));
const staticErrors = validateStatic(tpl);
if (staticErrors.length) {
  console.log(JSON.stringify({ ok: false, stage: 'static', errors: staticErrors }, null, 2));
  process.exit(2);
}

if (!opts.sandbox) {
  console.log(JSON.stringify({
    ok: true,
    stage: 'static',
    products: tpl.products.length,
    offers: tpl.offers.length,
    gachaPool: tpl.gachaPool.length,
    homeMode: tpl.festival.homeMode,
    checkinCoins: tpl.festival.rewards.reduce((s, r) => s + r.coins, 0),
    checkinTickets: tpl.festival.rewards.reduce((s, r) => s + r.tickets, 0),
  }, null, 2));
} else {
  const guardReport = await verifyInSandbox(tpl);
  console.log(JSON.stringify({ ok: true, stage: 'sandbox-go', guardReport }, null, 2));
}
