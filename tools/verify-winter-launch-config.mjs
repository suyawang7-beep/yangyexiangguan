#!/usr/bin/env node
/**
 * Read-only pre-launch configuration guard for Buzhi Island 2026 Winter Celebration.
 * Refuses go-live (exit code 2, verdict "NO-GO") if:
 *  - Any published winter product or offer contains test/synthetic/placeholder markers
 *  - winter_shop module is open/scheduled while published shop offers are missing or sold out
 *    (when winter_shop is closed for Day-1 phased launch, 0 shop offers does NOT block GO)
 *  - Gacha pool is empty, weights != 10000, misses toy binding, references unpublished product, or has 0 remaining stock
 *  - Referenced souvenir asset files do not exist in ASSET_DIR (when --assets is provided)
 *  - Festival window is not Beijing 2026-12-25 00:00:00 .. 2027-01-01 00:00:00 (free gacha cutoff)
 *  - 7-day check-in day-by-day rewards do not strictly match [20+3, 30, 20+2, 30, 30, 30, 40+3] (200 coins + 8 tickets)
 *  - homeMode === 'tree' while clean Wishing Tree day/night assets are missing from ASSET_DIR
 *
 * Strictly read-only: opens SQLite with { readOnly: true } and never modifies any file or table.
 */
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_BUNDLED_ASSETS = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const TEST_MARKER_RE = /(测试|合成|占位|示例|演练|demo|fixture|smoke|synthetic|placeholder|dummy|(^|[-_])test([-_]|$))/i;
const TOY_KEYS = new Set(['bird', 'cat', 'lighthouse', 'tree', 'house', 'star', 'zhizhi', 'caicai', 'prince']);
const EXPECTED_START_ISO = '2026-12-24T16:00:00.000Z'; // 2026-12-25 00:00:00 Asia/Shanghai
const EXPECTED_END_ISO = '2026-12-31T16:00:00.000Z';   // 2027-01-01 00:00:00 Asia/Shanghai (exclusive; free gacha cutoff)
const DEFAULT_REWARDS = [
  { coins: 20, tickets: 3 },
  { coins: 30, tickets: 0 },
  { coins: 20, tickets: 2 },
  { coins: 30, tickets: 0 },
  { coins: 30, tickets: 0 },
  { coins: 30, tickets: 0 },
  { coins: 40, tickets: 3 },
];
const EXPECTED_COINS = 200;
const EXPECTED_TICKETS = 8;

const DEFAULT_MODULE_STATES = {
  winter_tree: 'open',
  winter_gacha: 'open',
  office: 'open',
  resident: 'open',
  winter_checkin: 'open',
  winter_shop: 'closed',
  studio: 'closed',
};

function parseArgs(argv) {
  const opts = { db: '', assets: '', bundledAssets: DEFAULT_BUNDLED_ASSETS, requireEnabled: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--db') opts.db = argv[++i] || '';
    else if (a === '--assets') opts.assets = argv[++i] || '';
    else if (a === '--bundled-assets') opts.bundledAssets = argv[++i] || '';
    else if (a === '--require-enabled') opts.requireEnabled = true;
  }
  if (!opts.db) {
    console.error('Usage: node tools/verify-winter-launch-config.mjs --db <island.sqlite> [--assets <asset_dir>] [--bundled-assets <dir>] [--require-enabled]');
    process.exit(1);
  }
  return opts;
}

function bjDate(iso) {
  return new Date(Date.parse(iso) + 28800000).toISOString().slice(0, 10);
}

const opts = parseArgs(process.argv.slice(2));
const blockers = [];
const warnings = [];

const db = new DatabaseSync(resolve(opts.db), { readOnly: true });
try {
  const qc = db.prepare('PRAGMA quick_check').all();
  if (qc.length !== 1 || qc[0].quick_check !== 'ok') blockers.push('SQLite quick_check 异常');
  const fk = db.prepare('PRAGMA foreign_key_check').all();
  if (fk.length) blockers.push(`SQLite 存在 ${fk.length} 条外键异常`);

  const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name));
  const requiredTables = [
    'winter_settings', 'winter_wishes', 'winter_stamps', 'winter_rolls', 'winter_free_rolls',
    'winter_products', 'winter_offers', 'winter_inventory', 'winter_orders',
    'winter_movements', 'winter_ticket_ledger', 'winter_shop_categories',
  ];
  for (const t of requiredTables) {
    if (!tables.has(t)) blockers.push(`缺少冬日庆典数据表: ${t}`);
  }
  if (blockers.length) {
    console.log(JSON.stringify({ ok: false, verdict: 'NO-GO', blockers, warnings }, null, 2));
    process.exit(2);
  }

  // Read module states (defaults match server/winter/modules.mjs if table/row not yet saved)
  const moduleStates = { ...DEFAULT_MODULE_STATES };
  if (tables.has('site_modules')) {
    for (const r of db.prepare('SELECT id, state FROM site_modules').all()) {
      if (Object.hasOwn(moduleStates, r.id)) moduleStates[r.id] = r.state;
    }
  }
  const shopRequired = moduleStates.winter_shop !== 'closed';

  const rawSetting = db.prepare('SELECT config FROM winter_settings WHERE id=1').get()?.config;
  const cfg = rawSetting
    ? JSON.parse(rawSetting)
    : {
        enabled: false,
        start: EXPECTED_START_ISO,
        end: EXPECTED_END_ISO,
        rewards: DEFAULT_REWARDS,
        pool: [],
        homeMode: 'pearl',
      };
  if (!rawSetting) warnings.push('winter_settings 尚未在后台保存，当前仅使用默认配置（活动默认关闭）');
  if (opts.requireEnabled && !cfg.enabled) blockers.push('冬日庆典总开关 enabled 尚未开启');

  // 0. Check homeMode safety: do not switch to 'tree' without clean day/night art (uploaded or bundled)
  const homeMode = cfg.homeMode || 'pearl';
  if (homeMode === 'tree' && opts.assets) {
    const missingTree = ['decor/winter-tree-day.webp', 'decor/winter-tree-night.webp']
      .filter(rel => !existsSync(join(opts.assets, rel)) && !(opts.bundledAssets && existsSync(join(opts.bundledAssets, rel))));
    if (missingTree.length) {
      blockers.push(`首页模式为 tree，但缺少无字底图素材：${missingTree.join(', ')}（请先保持 homeMode='pearl' 回滚方案）`);
    }
  }

  // 1. Strict Beijing 2026-12-25..2026-12-31 window, free gacha cutoff (2027-01-01 00:00:00 BJ), and day-by-day check-in rewards
  const startMs = Date.parse(cfg.start);
  const endMs = Date.parse(cfg.end);
  const startBj = bjDate(cfg.start);
  const endInclusiveBj = bjDate(new Date(endMs - 1).toISOString());
  const days = 1 + (Date.parse(endInclusiveBj) - Date.parse(startBj)) / 86400000;
  if (startMs !== Date.parse(EXPECTED_START_ISO) || endMs !== Date.parse(EXPECTED_END_ISO)) {
    blockers.push(
      `活动与每日免费扭蛋周期须严格为北京时间 2026-12-25 00:00:00 至 2027-01-01 00:00:00（当前 ${cfg.start} .. ${cfg.end}）`
    );
  }
  const rewards = Array.isArray(cfg.rewards) ? cfg.rewards : [];
  const totalCoins = rewards.reduce((s, r) => s + (r?.coins || 0), 0);
  const totalTickets = rewards.reduce((s, r) => s + (r?.tickets || 0), 0);
  if (rewards.length !== days) blockers.push(`签到天数 (${rewards.length}) 与活动日期天数 (${days}) 不一致`);
  if (totalCoins !== EXPECTED_COINS || totalTickets !== EXPECTED_TICKETS) {
    blockers.push(`七日签到累计奖励为 ${totalCoins} 金币 + ${totalTickets} 券，与最新核准规则 ${EXPECTED_COINS} 金币 + ${EXPECTED_TICKETS} 券不符`);
  }
  if (rewards.length === DEFAULT_REWARDS.length) {
    for (let i = 0; i < DEFAULT_REWARDS.length; i++) {
      const got = rewards[i] || {};
      const exp = DEFAULT_REWARDS[i];
      if (got.coins !== exp.coins || got.tickets !== exp.tickets) {
        blockers.push(`第 ${i + 1} 天签到奖励为 ${got.coins ?? 0} 金币 + ${got.tickets ?? 0} 券，须为 ${exp.coins} 金币 + ${exp.tickets} 券`);
      }
    }
  }

  // 2. Inspect products & prohibit test/synthetic items in production
  const productRows = db.prepare('SELECT id, draft, published FROM winter_products ORDER BY id').all();
  const publishedProducts = new Map();
  for (const row of productRows) {
    const draft = JSON.parse(row.draft);
    if (!row.published) {
      if (TEST_MARKER_RE.test(`${row.id} ${draft.name} ${draft.description} ${draft.series}`)) {
        warnings.push(`存在未发布测试草稿商品 ${row.id}（建议上线前清理）`);
      }
      continue;
    }
    const pub = JSON.parse(row.published);
    publishedProducts.set(row.id, pub);
    const haystack = `${pub.id} ${pub.name} ${pub.description || ''} ${pub.series || ''}`;
    if (TEST_MARKER_RE.test(haystack)) {
      blockers.push(`禁止测试/占位商品上线：${pub.id}（${pub.name}）`);
    }
    const virtualNoArt = ['coins', 'jiubi', 'makeup_checkin', 'title'].includes(pub.kind);
    if (!pub.disabled && !pub.assets?.front && !virtualNoArt) {
      blockers.push(`已发布商品缺少正面实图 assets.front：${pub.id}（${pub.name}）`);
    }
    if (opts.assets && pub.assets) {
      for (const [slot, url] of Object.entries(pub.assets)) {
        const m = /^\/assets\/(souvenirs\/[a-f0-9]{64}\.(?:webp|png|jpg))$/.exec(url);
        if (!m) {
          blockers.push(`商品 ${pub.id} 的 ${slot} 素材路径非法: ${url}`);
        } else if (!existsSync(join(opts.assets, m[1]))) {
          blockers.push(`商品 ${pub.id} 的 ${slot} 素材文件缺失: ${m[1]}`);
        }
      }
    }
  }

  // 3. Inspect published offers (strictly required ONLY when winter_shop module is open or scheduled)
  const offerRows = db.prepare('SELECT id, product_id, published, sold FROM winter_offers ORDER BY id').all();
  const shopCategories = tables.has('winter_shop_categories')
    ? new Map(db.prepare('SELECT id,name,enabled FROM winter_shop_categories').all().map(r => [r.id, r]))
    : new Map();
  let activeOffers = 0;
  for (const row of offerRows) {
    if (!row.published) continue;
    const off = JSON.parse(row.published);
    if (TEST_MARKER_RE.test(`${off.id} ${off.productId}`)) {
      blockers.push(`禁止测试商品上架记录进入生产：offer=${off.id} product=${off.productId}`);
    }
    const item = off.item || null;
    if (item) {
      // OC shop listings own an independent snapshot; they no longer require the shared master product
      // to be published or to carry the legacy shop channel.
      if (TEST_MARKER_RE.test(`${item.name || ''} ${item.description || ''} ${item.series || ''} ${item.editionLabel || ''} ${item.notes || ''}`)) {
        blockers.push(`禁止测试/占位商店商品上线：offer=${off.id}（${item.name || off.productId}）`);
      }
      if (['coins', 'jiubi'].includes(item.kind)) {
        blockers.push(`商店商品不允许使用金币/啾币等货币兑换类型：offer=${off.id}`);
      }
      const virtualNoArt = ['coins', 'jiubi', 'makeup_checkin', 'title'].includes(item.kind);
      if (!virtualNoArt && !item.assets?.front) {
        blockers.push(`商店商品缺少正面展示图 assets.front：offer=${off.id}（${item.name || off.productId}）`);
      }
      if (opts.assets && item.assets) {
        for (const [slot, url] of Object.entries(item.assets)) {
          const m = /^\/assets\/(souvenirs\/[a-f0-9]{64}\.(?:webp|png|jpg))$/.exec(url);
          if (!m) blockers.push(`商店商品 ${off.id} 的 ${slot} 素材路径非法: ${url}`);
          else if (!existsSync(join(opts.assets, m[1]))) blockers.push(`商店商品 ${off.id} 的 ${slot} 素材文件缺失: ${m[1]}`);
        }
      }
      if (item.categoryId && shopCategories.size && !shopCategories.has(item.categoryId)) {
        blockers.push(`商店商品引用了不存在的周边类型：offer=${off.id} category=${item.categoryId}`);
      } else if (!item.categoryId) {
        warnings.push(`商店商品尚未选择周边类型：offer=${off.id}`);
      }
    } else {
      const prod = publishedProducts.get(off.productId);
      if (!prod || !prod.channels.includes('shop')) {
        blockers.push(`上架记录 ${off.id} 指向未发布或未开放商店渠道的商品 ${off.productId}`);
        continue;
      }
    }
    const remaining = off.stock - row.sold;
    if (off.enabled && remaining > 0) activeOffers++;
    else if (off.enabled && remaining <= 0) warnings.push(`上架记录 ${off.id} 剩余库存为 0`);
  }
  if (activeOffers === 0) {
    if (shopRequired) {
      blockers.push('周边商店模块已开放/定时开放，但当前没有可用且库存大于 0 的已发布正式商品');
    } else {
      warnings.push('周边商店当前为暂未开放状态，首日不要求上架商店商品；后续开启周边商店前请先上架正式商品');
    }
  }

  // 4. Inspect gacha pool (always required when winter_gacha is open/scheduled)
  const pool = Array.isArray(cfg.pool) ? cfg.pool : [];
  const drawnMap = new Map(
    db.prepare('SELECT product_id, COUNT(*) AS n FROM winter_rolls GROUP BY product_id').all().map(r => [r.product_id, r.n])
  );
  if (pool.length === 0) {
    blockers.push('扭蛋奖池为空，尚未配置正式奖品与概率');
  } else {
    const weightSum = pool.reduce((s, p) => s + (p?.weight || 0), 0);
    if (weightSum !== 10000) blockers.push(`扭蛋奖池权重总和为 ${weightSum}，必须等于 10000（100%）`);
    let availablePrizes = 0;
    for (const p of pool) {
      const prod = publishedProducts.get(p.id);
      if (!prod || !prod.channels.includes('gacha')) {
        blockers.push(`扭蛋奖池项 ${p.id} 指向未发布或未开放扭蛋渠道的商品`);
      } else if (prod.disabled) {
        blockers.push(`扭蛋奖池项 ${p.id}（${prod.name}）已停用，请移出奖池或重新启用`);
      }
      // Display toy is independent of real prize image: null/empty means auto-match display toy (valid!)
      if (p.toy !== null && p.toy !== undefined && p.toy !== '' && !TOY_KEYS.has(p.toy)) {
        blockers.push(`扭蛋奖池项 ${p.id} 绑定的扭蛋展示摆件 (toy=${p.toy}) 无效`);
      }
      const drawn = drawnMap.get(p.id) || 0;
      if (p.stock !== null && p.stock !== undefined && p.stock - drawn <= 0) {
        blockers.push(`扭蛋奖池项 ${p.id} 剩余库存为 0（stock=${p.stock}, drawn=${drawn}）`);
      } else {
        availablePrizes++;
      }
    }
    if (availablePrizes === 0) blockers.push('扭蛋奖池无可用库存');
  }

  const ok = blockers.length === 0;
  const report = {
    ok,
    verdict: ok ? 'GO' : 'NO-GO',
    blockers,
    warnings,
    summary: {
      enabled: !!cfg.enabled,
      homeMode,
      modules: moduleStates,
      shopOffersRequired: shopRequired,
      windowBeijing: `${startBj} .. ${endInclusiveBj}`,
      days,
      checkinTotalCoins: totalCoins,
      checkinTotalTickets: totalTickets,
      dailyFreeRollRule: '12.25-12.31 每日免费 1 次，2027-01-01 00:00（北京时间）起自动取消免费抽并保持常驻用券抽',
      publishedProducts: publishedProducts.size,
      activeShopOffers: activeOffers,
      gachaPoolEntries: pool.length,
    },
  };
  console.log(JSON.stringify(report, null, 2));
  process.exit(ok ? 0 : 2);
} finally {
  db.close();
}
