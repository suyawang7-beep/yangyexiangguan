import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createLiveGacha } from '../server/winter/live-gacha.mjs'

const LEGACY = [
  ['p01-jiu-coins-3', '3 枚啾币', 800, 6, 'physical'],
  ['p02-snack-box', '新年精选零食礼包', 300, 1, 'physical'],
  ['p03-limited-card', '限定实体卡面', 700, 2, 'physical'],
  ['p04-rerun-merch', '任意一个返场周边', 400, 1, 'physical'],
  ['p05-avatar-frame', '专属头像框', 800, 4, 'physical'],
  ['p06-custom-title', '专属头衔', 600, 3, 'physical'],
  ['p07-space-decor', '个人空间专属装扮', 400, 2, 'physical'],
  ['p08-metal-medal', '实体勋章一枚', 100, 1, 'physical'],
  ['p09-match-heart', '一根火柴点亮你的心', 700, 4, 'physical'],
  ['p10-island-air', '不吱岛原产空气', 400, 3, 'physical'],
  ['p11-royal-potato', '御用土豆头衔', 300, 2, 'physical'],
  ['p12-slacker-permit', '岛主敷衍许可证', 300, 2, 'physical'],
  ['p13-nailong-video', '奶龙新年视频', 300, 2, 'voluntary_task'],
  ['p14-host-avatar', '岛主指定头像', 500, 2, 'voluntary_task'],
  ['p15-host-id', '岛主指定 ID', 500, 2, 'voluntary_task'],
  ['p16-group-roar', '群内怒吼三声', 600, 3, 'voluntary_task'],
  ['p17-monkey-call', '学猴子叫', 600, 3, 'voluntary_task'],
  ['p18-sing-hug', '唱《要抱抱》', 500, 2, 'voluntary_task'],
  ['p19-sing-cat', '唱《小野猫》', 500, 2, 'voluntary_task'],
  ['p20-immunity-card', '免死金牌', 300, 2, 'physical'],
  ['p21-rebound-card', '岛主反弹卡', 200, 1, 'physical'],
  ['p22-one-more-egg', '再来一蛋', 200, 1, 'physical'],
]
const CATEGORIES = [
  ['虚拟奖励及特殊权益', 20, 3650], ['实体及福利奖励', 10, 690], ['无厘头及整蛊奖励', 20, 2820],
  ['整活任务及惩罚', 19, 2590], ['命运特殊道具', 2, 250],
]
function split(total, n) {
  const base = Math.floor(total / n), rem = total - base * n
  return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0))
}
function buildSeventyOne(legacyNames) {
  const prizes = []
  let legacyIndex = 0
  for (const [category, count, weight] of CATEGORIES) {
    const weights = category === '虚拟奖励及特殊权益' ? [800, 500, ...split(2350, 18)] : split(weight, count)
    for (let i = 0; i < count; i++) {
      if (legacyIndex < legacyNames.length) {
        const p = legacyNames[legacyIndex++]
        prizes.push({ p, category, weight: weights[i] })
      } else {
        const n = prizes.length - legacyNames.length + 1
        prizes.push({ p: null, n, category, weight: weights[i] })
      }
    }
  }
  return prizes.map((entry, index) => {
    if (entry.p) {
      return { id: entry.p.id, name: entry.p.name, category: entry.category, rarity: 'SR', weight: entry.weight, stock: entry.p.stock + 2, kind: entry.p.kind, baseReward: entry.p.id === 'p01-jiu-coins-3' || entry.p.id === 'p02-snack-box', unlimited: entry.p.id === 'p01-jiu-coins-3' || entry.p.id === 'p02-snack-box' }
    }
    return { id: 'test-' + String(entry.n).padStart(2, '0'), name: '测试新增奖品 ' + String(entry.n).padStart(2, '0'), category: entry.category, rarity: 'SR', weight: entry.weight, stock: 2, kind: 'physical' }
  })
}
function legacyPool() {
  return LEGACY.map(([id, name, weight, stock, kind]) => ({ id, name, weight, stock, kind, asset: '' }))
}
function addLegacySession(db, { drawIds = [] } = {}) {
  const pool = legacyPool()
  db.prepare('INSERT INTO live_gacha_sessions VALUES(?,?,?)').run('legacy-session', JSON.stringify({ enabled: false, start: '2026-12-27T12:00:00.000Z', end: '2026-12-28T15:59:00.000Z', pool, revision: 1 }), 4)
  drawIds.forEach((id, index) => {
    db.prepare('INSERT INTO live_gacha_draws VALUES(?,?,?,?,?,?,?,?)').run(id, 'host', 'request-' + id, 'signature-' + index, 'legacy-session', 'resident', JSON.stringify({ id, sessionId: 'legacy-session', revision: 1, prize: pool[index % pool.length], time: '2026-12-28T00:00:00.000Z' }), 'pending')
  })
}
function makeDb({ users = false } = {}) {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys=ON')
  if (users) db.exec("CREATE TABLE users(id TEXT PRIMARY KEY); INSERT INTO users VALUES('host'),('resident');")
  db.exec(`
    CREATE TABLE IF NOT EXISTS live_gacha_operators(id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS live_gacha_sessions(id TEXT PRIMARY KEY, config TEXT NOT NULL, remaining INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS live_gacha_draws(id TEXT PRIMARY KEY, operator TEXT NOT NULL, request TEXT NOT NULL, signature TEXT NOT NULL, session TEXT NOT NULL, recipient TEXT NOT NULL, result TEXT NOT NULL, state TEXT NOT NULL, UNIQUE(operator,request));
  `)
  return db
}
function makeGacha(db, grant = { validate: () => true, snapshot: () => null, deliver() {} }) {
  const tx = (f) => { db.exec('BEGIN IMMEDIATE'); try { const r = f(); db.exec('COMMIT'); return r } catch (e) { db.exec('ROLLBACK'); throw e } }
  return createLiveGacha({
    db, tx, now: () => '2026-12-28T00:00:00.000Z',
    verify: (id) => { if (db.prepare("SELECT 1 FROM users WHERE id=?").get(id) === undefined) throw Object.assign(new Error('岛民不存在'), { status: 404 }) },
    audit() {}, grant,
  })
}
const payloadFor = (prizes, extra = {}) => ({
  version: 2, confirmed: true,
  expected: { activeCount: prizes.length, categories: Object.fromEntries(CATEGORIES.map(([name, count, weight]) => [name, { count, weight }])) },
  prizes, soldOutRedistribution: { ids: ['p01-jiu-coins-3', 'p02-snack-box'], ratio: [8, 5] },
  ...extra,
})

test('71 款增量导入保留 20 款历史库存与全部历史记录，并拒绝重复导入', () => {
  const db = makeDb()
  addLegacySession(db, { drawIds: ['legacy-draw-1', 'legacy-draw-2'] })
  const g = makeGacha(db)
  const valid = LEGACY.filter(([, name]) => !['不吱岛原产空气', '再来一蛋'].includes(name)).map(([id, name, weight, stock, kind]) => ({ id, name, weight, stock, kind }))
  const prizes = buildSeventyOne(valid)
  const result = g.importCatalog(payloadFor(prizes, {
    disabledPrizes: [{ id: 'p10-island-air' }, { id: 'p22-one-more-egg' }],
    requireBaseRewards: true,
  }))
  assert.equal(result.activeCount, 71)
  assert.equal(result.disabledCount, 2)
  assert.equal(result.weightSum, 10000)
  assert.equal(result.inserted, 73)
  assert.equal(result.legacyRemainingApplied, 20)
  const view = g.catalogView()
  assert.equal(view.activeCount, 71)
  assert.equal(view.disabledCount, 2)
  assert.equal(view.weightSum, 10000)
  assert.deepEqual(view.categories, Object.fromEntries(CATEGORIES.map(([name, count, weight]) => [name, { count, weight }])))
  const p01 = view.items.find((item) => item.id === 'p01-jiu-coins-3')
  assert.equal(p01.stock_remaining, 5, '最近历史场次剩余 5 份必须保留')
  const air = view.items.find((item) => item.id === 'p10-island-air')
  assert.equal(air.enabled, false)
  assert.equal(air.stock_remaining, 3)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM live_gacha_sessions').get().n, 1)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM live_gacha_draws').get().n, 2)
  assert.equal(db.prepare("SELECT COUNT(*) n FROM live_gacha_draws WHERE state='pending'").get().n, 2)

  const stockBefore = g.catalogView().items.find((item) => item.id === 'p03-limited-card').stock_remaining
  g.importCatalog(payloadFor(prizes, { disabledPrizes: [{ id: 'p10-island-air' }, { id: 'p22-one-more-egg' }] }))
  const after = g.catalogView()
  assert.equal(after.items.find((item) => item.id === 'p03-limited-card').stock_remaining, stockBefore)
  assert.equal(after.activeCount, 71)
  db.close()
})

test('权重、分类、数量校验失败时不写入任何主档数据', () => {
  const db = makeDb()
  const g = makeGacha(db)
  const valid = LEGACY.filter(([, name]) => !['不吱岛原产空气', '再来一蛋'].includes(name)).map(([id, name, weight, stock, kind]) => ({ id, name, weight, stock, kind }))
  const prizes = buildSeventyOne(valid)
  prizes[0].weight -= 1
  assert.throws(() => g.importCatalog(payloadFor(prizes)), (e) => e.status === 400)
  assert.equal(g.catalogView().activeCount, 0)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM fortune_gacha_prizes').get().n, 0)
  db.close()
})

test('后台可逐款修改稀有度、特效、实际奖励内容与权重，并保持权重合计', () => {
  const db = makeDb()
  const g = makeGacha(db)
  g.importCatalog({
    version: 2, confirmed: true,
    prizes: [
      { id: 'base-a', name: '基础金币 A', category: '测试', rarity: 'N', weight: 8000, stock: 10, kind: 'physical' },
      { id: 'base-b', name: '基础金币 B', category: '测试', rarity: 'N', weight: 1000, stock: 10, kind: 'physical' },
      { id: 'rare', name: '稀有', category: '测试', rarity: 'SR', weight: 1000, stock: 5, kind: 'physical' },
    ],
    soldOutRedistribution: { ids: ['base-a', 'base-b'], ratio: [8, 5] },
  })
  const before = g.catalogView().items.find((item) => item.id === 'rare')
  const updated = g.updateCatalogItem({
    id: 'rare', revision: before.revision, rarity: 'UR', effectType: 'trick', rewardContent: '实际奖励：稀有纪念品', description: '后台编辑测试', confirmed: true,
  })
  assert.equal(updated.rarity, 'UR')
  assert.equal(updated.effect_type, 'trick')
  assert.equal(updated.reward_content, '实际奖励：稀有纪念品')
  assert.equal(updated.description, '后台编辑测试')
  assert.equal(updated.revision, before.revision + 1)
  const afterWeights = g.updateCatalogWeights({ weights: { 'base-a': 7000, 'base-b': 1500, rare: 1500 }, confirmed: true })
  assert.equal(afterWeights.items.find((item) => item.id === 'base-a').weight, 7000)
  assert.equal(afterWeights.items.find((item) => item.id === 'base-b').weight, 1500)
  assert.equal(afterWeights.items.find((item) => item.id === 'rare').weight, 1500)
  assert.equal(afterWeights.weightSum, 10000)
  assert.throws(() => g.updateCatalogWeights({ weights: { 'base-a': 7000, 'base-b': 1500, rare: 1000 }, confirmed: true }), (e) => e.status === 400)
  const current = g.catalogView().items.find((item) => item.id === 'base-a')
  assert.throws(() => g.updateCatalogItem({ id: 'base-a', revision: current.revision, enabled: false, confirmed: true }), (e) => e.status === 400)
  assert.equal(g.catalogView().weightSum, 10000)
  db.close()
})

test('售罄权重按 8:5 转入基础金币奖励，并实时显示实际概率', () => {
  const db = makeDb()
  const g = makeGacha(db)
  g.importCatalog({
    version: 2, confirmed: true,
    prizes: [
      { id: 'base-a', name: '基础金币 A', category: '货币与生活福利', rarity: 'SR', weight: 8000, stock: 10, kind: 'physical' },
      { id: 'base-b', name: '基础金币 B', category: '货币与生活福利', rarity: 'SR', weight: 1000, stock: 10, kind: 'physical' },
      { id: 'rare', name: '稀有', category: '特殊命运道具', rarity: 'SSR', weight: 1000, stock: 0, kind: 'physical' },
    ],
    soldOutRedistribution: { ids: ['base-a', 'base-b'], ratio: [8, 5] },
  })
  const view = g.catalogView()
  const a = view.items.find((item) => item.id === 'base-a')
  const b = view.items.find((item) => item.id === 'base-b')
  const rare = view.items.find((item) => item.id === 'rare')
  assert.equal(rare.probabilityPct, 0)
  assert.ok(Math.abs(a.probabilityPct - (8000 + 1000 * 8 / 13) / 100) < 1e-9)
  assert.ok(Math.abs(b.probabilityPct - (1000 + 1000 * 5 / 13) / 100) < 1e-9)
  assert.ok(Math.abs(a.probabilityPct + b.probabilityPct - 100) < 1e-9)
  // 停用接收方后，售罄权重仍会回到剩余可抽奖品，不能凭空丢失。
  g.setCatalogStock({ id: 'base-b', stockTotal: 0, stockRemaining: 0, confirmed: true })
  const view2 = g.catalogView()
  assert.ok(Math.abs(view2.items.find((item) => item.id === 'base-a').probabilityPct - 100) < 1e-9)
  db.close()
})

test('正式场次从主档发布并原子扣库存、幂等重放、校验权限', () => {
  const db = makeDb({ users: true })
  const g = makeGacha(db)
  g.importCatalog({
    version: 2, confirmed: true,
    prizes: [{ id: 'only', name: '唯一奖品', category: '测试', rarity: 'SR', weight: 10000, stock: 20, kind: 'physical' }],
    soldOutRedistribution: { ids: [], ratio: [] },
  })
  const s = g.publish({ catalog: true, confirmed: true, enabled: true, start: '2026-12-27T00:00:00.000Z', end: '2026-12-29T00:00:00.000Z', limit: 20 })
  assert.equal(s.catalog, true)
  assert.equal(s.revision, 1)
  assert.equal(s.pool[0].stock, 20)
  assert.throws(() => g.roll('resident', { themeId: 'prank_live', sessionId: s.id, recipientId: 'resident', requestId: 'not-operator-001', revision: 1 }), (e) => e.status === 403)
  g.bind({ id: 'host', enabled: true, confirmed: true })
  const request = { themeId: 'prank_live', sessionId: s.id, recipientId: 'resident', requestId: 'catalog-ten-01', revision: 1, quantity: 10 }
  const first = g.roll('host', request)
  assert.equal(first.items.length, 10)
  assert.equal(g.catalogView().items.find((item) => item.id === 'only').stock_remaining, 10)
  assert.equal(g.get(s.id).remaining, 10)
  assert.deepEqual(g.roll('host', request), first)
  assert.equal(g.catalogView().items.find((item) => item.id === 'only').stock_remaining, 10, '重放不能重复扣库存')
  assert.throws(() => g.roll('host', { ...request, quantity: 1 }), (e) => e.status === 409)
  // 测试抽奖不扣额度、不扣库存、不写正式记录、不发奖。
  const before = { stock: g.catalogView().stockRemaining, remaining: g.get(s.id).remaining, records: g.recordsPage(s.id, 1).total }
  const preview = g.preview('host', { sessionId: s.id, revision: 1 })
  assert.equal(preview.test, true)
  assert.equal(g.catalogView().stockRemaining, before.stock)
  assert.equal(g.get(s.id).remaining, before.remaining)
  assert.equal(g.recordsPage(s.id, 1).total, before.records)
  db.close()
})

test('虚拟奖品自动发放与实体奖品人工兑现都经过同一事务', () => {
  const db = makeDb({ users: true })
  db.exec('CREATE TABLE delivery(id TEXT PRIMARY KEY)')
  const g = makeGacha(db, {
    validate: () => true, snapshot: () => ({ kind: 'medal', grantAmount: 1, name: '测试勋章' }),
    deliver(uid, productId, drawId) { db.prepare('INSERT INTO delivery VALUES(?)').run(drawId) },
  })
  g.importCatalog({
    version: 2, confirmed: true,
    prizes: [{ id: 'virtual-one', name: '虚拟奖品', category: '测试', rarity: 'SR', weight: 10000, stock: 5, kind: 'virtual', productId: 'test-product' }],
  })
  g.bind({ id: 'host', enabled: true, confirmed: true })
  const session = g.publish({ catalog: true, confirmed: true, enabled: true, start: '2026-12-27T00:00:00.000Z', end: '2026-12-29T00:00:00.000Z', limit: 10 })
  const auto = g.roll('host', { themeId: 'prank_live', sessionId: session.id, recipientId: 'resident', requestId: 'virtual-req-01', revision: 1 })
  assert.equal(auto.prize.kind, 'virtual')
  assert.equal(g.recordsPage(session.id, 1).items[0].state, 'delivered')
  assert.equal(db.prepare('SELECT COUNT(*) n FROM delivery').get().n, 1)

  const db2 = makeDb({ users: true })
  const g2 = makeGacha(db2)
  g2.importCatalog({
    version: 2, confirmed: true,
    prizes: [{ id: 'manual-one', name: '实体奖品', category: '测试', rarity: 'SR', weight: 10000, stock: 5, kind: 'physical' }],
  })
  g2.bind({ id: 'host', enabled: true, confirmed: true })
  const session2 = g2.publish({ catalog: true, confirmed: true, enabled: true, start: '2026-12-27T00:00:00.000Z', end: '2026-12-29T00:00:00.000Z', limit: 10 })
  const manual = g2.roll('host', { themeId: 'prank_live', sessionId: session2.id, recipientId: 'resident', requestId: 'manual-req-01', revision: 1 })
  const record = g2.recordsPage(session2.id, 1).items[0]
  assert.equal(record.state, 'pending')
  g2.handle({ id: manual.id, previous: 'pending', state: 'delivered', confirmed: true })
  assert.equal(g2.recordsPage(session2.id, 1).items[0].state, 'delivered')
  assert.throws(() => g2.handle({ id: manual.id, previous: 'pending', state: 'delivered', confirmed: true }), (e) => e.status === 409)
  db.close(); db2.close()
})

test('同一个正式主档可发布多个场次并按场次独立调整权重，不影响其他场次', () => {
  const db = makeDb()
  const g = makeGacha(db)
  g.importCatalog({
    version: 2, confirmed: true,
    prizes: [
      { id: 'a', name: '奖品 A', category: '测试', rarity: 'SR', weight: 5000, stock: 10, kind: 'physical' },
      { id: 'b', name: '奖品 B', category: '测试', rarity: 'SR', weight: 5000, stock: 10, kind: 'physical' },
    ],
  })
  const session1 = g.publish({ catalog: true, confirmed: true, enabled: false, start: '2026-12-27T00:00:00.000Z', end: '2026-12-29T00:00:00.000Z', limit: 10 })
  const session2 = g.publish({ catalog: true, confirmed: true, enabled: false, start: '2026-12-27T00:00:00.000Z', end: '2026-12-29T00:00:00.000Z', limit: 10 })
  const managed = g.manage({ id: session1.id, revision: session1.revision, enabled: true, weights: { a: 10000, b: 0 }, confirmed: true })
  assert.equal(managed.pool.find((p) => p.id === 'a').weight, 10000)
  assert.equal(managed.pool.find((p) => p.id === 'b').weight, 0)
  assert.equal(managed.pool.find((p) => p.id === 'a').probabilityPct, 100)
  assert.equal(managed.pool.find((p) => p.id === 'b').probabilityPct, 0)
  const other = g.get(session2.id)
  assert.equal(other.pool.find((p) => p.id === 'a').weight, 5000)
  assert.equal(other.pool.find((p) => p.id === 'b').weight, 5000)
  assert.throws(() => g.manage({ id: session2.id, revision: other.revision, enabled: true, weights: { a: 9000, b: 0 }, confirmed: true }), (e) => e.status === 400)
  db.close()
})

test('单品中奖限制与自动发放互相独立，特殊道具进入独立权益表', () => {
  const db = makeDb({ users: true })
  let currencyCalls = 0
  const g = makeGacha(db, {
    validate: () => true, snapshot: () => null, deliver() {},
    currency() { currencyCalls++ },
  })
  g.importCatalog({
    version: 2, confirmed: true,
    prizes: [
      { id: 'limited', name: '限购奖品', category: '测试', rarity: 'SR', weight: 10000, stock: 5, kind: 'coins', grantAmount: 7, userLimit: 1 },
    ],
  })
  g.bind({ id: 'host', enabled: true, confirmed: true })
  const s = g.publish({ catalog: true, confirmed: true, enabled: true, start: '2026-12-27T00:00:00.000Z', end: '2026-12-29T00:00:00.000Z', limit: 10 })
  const won = g.roll('host', { themeId: 'prank_live', sessionId: s.id, recipientId: 'resident', requestId: 'limit-req-0001', revision: 1 })
  assert.equal(won.prize.name, '限购奖品')
  assert.equal(currencyCalls, 1)
  assert.equal(g.ledger().length, 1)
  assert.equal(g.ledger()[0].currency, 'coins')
  assert.equal(g.ledger()[0].amount, 7)
  assert.throws(() => g.roll('host', { themeId: 'prank_live', sessionId: s.id, recipientId: 'resident', requestId: 'limit-req-0002', revision: 1 }), (e) => e.status === 409)

  const db2 = makeDb({ users: true })
  const g2 = makeGacha(db2)
  g2.importCatalog({
    version: 2, confirmed: true,
    prizes: [{ id: 'special-one', name: '特殊道具', category: '特殊命运道具', rarity: 'SSR', weight: 10000, stock: 1, kind: 'special' }],
  })
  g2.bind({ id: 'host', enabled: true, confirmed: true })
  const s2 = g2.publish({ catalog: true, confirmed: true, enabled: true, start: '2026-12-27T00:00:00.000Z', end: '2026-12-29T00:00:00.000Z', limit: 5 })
  const special = g2.roll('host', { themeId: 'prank_live', sessionId: s2.id, recipientId: 'resident', requestId: 'special-req-01', revision: 1 })
  assert.equal(special.state, undefined)
  assert.equal(g2.entitlements().length, 1)
  assert.equal(g2.entitlements()[0].prize_name, '特殊道具')
  const managed = g2.manageEntitlement({ id: g2.entitlements()[0].id, previous: 'active', status: 'used', confirmed: true })
  assert.equal(managed.status, 'used')
  db.close(); db2.close()
})
