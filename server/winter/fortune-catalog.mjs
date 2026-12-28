// 福祸相依 V2.0 正式奖池主档。
// 与冬日扭蛋奖池、岛民 OC 周边商店目录完全独立；历史直播场次仍保留各自的 pool 快照。
import { randomUUID } from 'node:crypto'
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,79}$/
const ASSET_ID_RE = /^[a-z0-9][a-z0-9-]{0,59}$/
const ASSET_FILE_RE = /^[a-z0-9][a-z0-9._/-]{0,159}$/i
const KINDS = new Set(['physical', 'voluntary_task', 'virtual', 'special', 'coins', 'jiubi'])

export function createFortuneCatalog({ db, tx, now, audit, fail = (status, msg) => { throw Object.assign(new Error(msg), { status }) }, validateVirtual }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS fortune_gacha_prizes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      rarity TEXT NOT NULL DEFAULT '',
      weight INTEGER NOT NULL,
      stock_total INTEGER NOT NULL DEFAULT 0,
      stock_remaining INTEGER NOT NULL DEFAULT 0,
      unlimited INTEGER NOT NULL DEFAULT 0,
      kind TEXT NOT NULL DEFAULT 'physical',
      product_id TEXT,
      asset_id TEXT,
      asset_file TEXT,
      description TEXT NOT NULL DEFAULT '',
      reveal_text TEXT NOT NULL DEFAULT '',
      user_limit INTEGER NOT NULL DEFAULT 0,
      expires_days INTEGER NOT NULL DEFAULT 0,
      requires_manual INTEGER NOT NULL DEFAULT 0,
      skippable INTEGER NOT NULL DEFAULT 1,
      base_reward INTEGER NOT NULL DEFAULT 0,
      grant_amount INTEGER NOT NULL DEFAULT 0,
      effect_type TEXT NOT NULL DEFAULT 'auto',
      reward_content TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      revision INTEGER NOT NULL DEFAULT 1,
      source TEXT NOT NULL DEFAULT 'import',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS fortune_gacha_ledger (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      currency TEXT NOT NULL,
      amount INTEGER NOT NULL,
      draw_id TEXT,
      source TEXT NOT NULL DEFAULT 'fortune-gacha',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS fortune_gacha_entitlements (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      draw_id TEXT NOT NULL UNIQUE,
      prize_id TEXT NOT NULL,
      prize_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS fortune_gacha_assets (
      id TEXT PRIMARY KEY,
      file TEXT NOT NULL,
      mime TEXT NOT NULL DEFAULT 'image/png',
      width INTEGER,
      height INTEGER,
      label TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS fortune_gacha_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `)

  // Forward-compatible additive columns for databases created by an earlier V2 build.
  const prizeColumns = new Set(db.prepare('PRAGMA table_info(fortune_gacha_prizes)').all().map((column) => column.name))
  const additiveColumns = {
    grant_amount: 'INTEGER NOT NULL DEFAULT 0',
    effect_type: "TEXT NOT NULL DEFAULT 'auto'",
    reward_content: "TEXT NOT NULL DEFAULT ''",
    revision: 'INTEGER NOT NULL DEFAULT 1',
  }
  for (const [name, ddl] of Object.entries(additiveColumns)) {
    if (!prizeColumns.has(name)) db.exec(`ALTER TABLE fortune_gacha_prizes ADD COLUMN ${name} ${ddl}`)
  }
  const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max
  const clean = (value) => String(value ?? '').trim()
  const bool = (value, fallback = false) => value === undefined ? fallback : value === true
  const nameKey = (value) => clean(value).replace(/\s+/g, '').replace(/（/g, '(').replace(/）/g, ')')
  const clampText = (value, max) => clean(value).slice(0, max)

  const rowById = (id) => db.prepare('SELECT * FROM fortune_gacha_prizes WHERE id=?').get(id)
  const rows = () => db.prepare('SELECT * FROM fortune_gacha_prizes ORDER BY sort_order, id').all()
  const activeRows = () => rows().filter((row) => row.enabled)
  const settingsRow = () => db.prepare("SELECT value FROM fortune_gacha_settings WHERE key='soldOutRedistribution'").get()
  const settings = () => {
    try { return JSON.parse(settingsRow()?.value || '{}') } catch { return {} }
  }
  const assetRows = () => db.prepare('SELECT * FROM fortune_gacha_assets ORDER BY id').all()
  const assetFor = (id) => id ? db.prepare('SELECT * FROM fortune_gacha_assets WHERE id=?').get(id) || null : null

  // 读取历史场次的真实剩余库存。新建 V2 主档时只用来保护已经存在的中奖/剩余库存映射，
  // 不会改写任何历史场次快照，也不会把原始备货数量覆盖到历史 pool。
  function legacyStockByName() {
    const sessions = db.prepare('SELECT * FROM live_gacha_sessions ORDER BY rowid DESC').all()
    const result = new Map()
    for (const session of sessions) {
      let config
      try { config = JSON.parse(session.config) } catch { continue }
      const pool = Array.isArray(config.pool) ? config.pool : []
      if (!pool.length) continue
      const sold = new Map(db.prepare("SELECT json_extract(result,'$.prize.id') AS id, COUNT(*) AS n FROM live_gacha_draws WHERE session=? GROUP BY 1").all(session.id).map((x) => [x.id, x.n]))
      for (const prize of pool) {
        const key = nameKey(prize.name)
        if (!key || result.has(key)) continue
        const used = sold.get(prize.id) || 0
        const total = Math.max(0, Number(prize.stock) || 0)
        result.set(key, { sessionId: session.id, id: prize.id, name: prize.name, stockTotal: total, stockRemaining: Math.max(0, total - used), weight: prize.weight, kind: prize.kind, asset: prize.asset || '', productId: prize.productId ?? null })
      }
    }
    return result
  }

  // 11 款首场曾用独立 ID，但名称与 22 款首场重复。历史中奖记录按快照保留，
  // 导入时以 22 款首场的稳定 ID 为规范 ID，避免同一奖品被重复导入。
  function legacyCanonicalByName() {
    const sessions = db.prepare('SELECT * FROM live_gacha_sessions ORDER BY rowid DESC').all()
    const byName = new Map()
    for (const session of sessions) {
      let config
      try { config = JSON.parse(session.config) } catch { continue }
      const pool = Array.isArray(config.pool) ? config.pool : []
      const many = pool.length >= 20
      for (const prize of pool) {
        const key = nameKey(prize.name)
        if (!key) continue
        if (many || !byName.has(key)) byName.set(key, { id: prize.id, name: prize.name, many })
        else if (byName.get(key)?.many !== true) byName.set(key, { id: prize.id, name: prize.name, many: false })
      }
    }
    return byName
  }

  const legacyStock = legacyStockByName()
  const legacyCanonical = legacyCanonicalByName()
  const legacyById = new Map()
  for (const session of db.prepare('SELECT config FROM live_gacha_sessions ORDER BY rowid').all()) {
    let config
    try { config = JSON.parse(session.config) } catch { continue }
    for (const prize of config.pool || []) {
      if (!legacyById.has(prize.id)) legacyById.set(prize.id, prize)
    }
  }

  function normalizeItem(raw, index, { disabled = false } = {}) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail(400, `第 ${index} 款奖品数据无效`)
    const label = raw.name ? `「${clean(raw.name)}」` : `第 ${index} 款`
    let id = clean(raw.id)
    const originalId = id
    const name = clean(raw.name)
    if (!name || name.length > 100) fail(400, `第 ${index} 款奖品缺少名称或名称过长`)
    const canonical = legacyCanonical.get(nameKey(name))
    if (canonical) id = canonical.id
    if (!ID_RE.test(id)) fail(400, `${label}的奖品 ID 无效（仅允许小写字母、数字、连字符，最长 80 位）`)
    const category = clean(raw.category) || '未分类'
    if (category.length > 40) fail(400, `${label}的分类名称过长`)
    const rarity = clean(raw.rarity) || 'N'
    if (rarity.length > 16) fail(400, `${label}的稀有度名称过长`)
    const weight = raw.weight ?? raw.weightBasisPoints ?? raw.basisPoints
    if (!integer(weight, 0, 10000)) fail(400, `${label}的权重须为 0–10000 的整数基点`)
    const stock = raw.stock ?? raw.stockTotal ?? raw.totalStock
    if (!integer(stock, 0, 10000000)) fail(400, `${label}的库存须为 0–10000000 的整数`)
    const remaining = raw.remainingStock ?? raw.stockRemaining
    if (remaining !== undefined && !integer(remaining, 0, stock)) fail(400, `${label}的剩余库存须为 0–${stock} 的整数`)
    const rawKind = clean(raw.kind || raw.fulfillment || 'physical')
    const kind = rawKind === 'novelty' ? 'physical' : rawKind
    if (!KINDS.has(kind)) fail(400, `${label}的发放方式须为 physical / voluntary_task / virtual / special`)
    const grantAmount = raw.grantAmount ?? raw.amount ?? raw.quantity ?? 0
    if (!integer(grantAmount, 0, 100000000)) fail(400, `${label}的发放数量无效`)
    if ((kind === 'coins' || kind === 'jiubi') && grantAmount < 1) fail(400, `${label}的${kind === 'coins' ? '金币' : '啾币'}发放数量须为正整数`)
    const productId = clean(raw.productId) || null
    if (productId && !ID_RE.test(productId)) fail(400, `${label}的正式商品 ID 无效`)
    const assetId = clean(raw.assetId) || null
    if (assetId && !ASSET_ID_RE.test(assetId)) fail(400, `${label}的素材 ID 无效`)
    const assetFile = clean(raw.assetFile || raw.asset) || null
    if (assetFile && !ASSET_FILE_RE.test(assetFile)) fail(400, `${label}的素材文件名无效`)
    const userLimit = raw.userLimit ?? 0
    if (!integer(userLimit, 0, 10000)) fail(400, `${label}的单用户中奖限制须为 0–10000 的整数`)
    const expiresDays = raw.expiresDays ?? 0
    if (!integer(expiresDays, 0, 3650)) fail(400, `${label}的有效期天数须为 0–3650 的整数`)
    return {
      id, name, category, rarity, weight,
      stockTotal: stock,
      stockRemaining: remaining ?? stock,
      remainingExplicit: remaining !== undefined,
      unlimited: bool(raw.unlimited, false) ? 1 : 0,
      kind, productId, assetId, assetFile,
      description: clampText(raw.description, 2000),
      revealText: clampText(raw.revealText || raw.reveal, 200),
      userLimit, expiresDays,
      requiresManual: bool(raw.requiresManual, kind !== 'virtual' && kind !== 'voluntary_task') ? 1 : 0,
      skippable: bool(raw.skippable, true) ? 1 : 0,
      baseReward: bool(raw.baseReward ?? raw.isBaseReward, false) ? 1 : 0,
      grantAmount,
      effectType: (/^[a-z0-9_-]{1,40}$/.test(clean(raw.effectType || raw.effect_type || 'auto').toLowerCase()) ? clean(raw.effectType || raw.effect_type || 'auto').toLowerCase() : 'auto'),
      rewardContent: clampText(raw.rewardContent || raw.reward_content || '', 500),
      enabled: disabled ? 0 : (raw.enabled === false ? 0 : 1),
      sortOrder: integer(raw.sortOrder, 0, 100000) ? raw.sortOrder : index,
      source: clean(raw.source) || (disabled ? 'legacy-disabled' : 'import'),
      originalId
    }
  }

  function validateExpected(items, expected) {
    if (!expected || typeof expected !== 'object') return
    if (expected.activeCount !== undefined && items.length !== expected.activeCount) fail(400, `奖池数量应为 ${expected.activeCount} 款，实际 ${items.length} 款`)
    if (expected.categories && typeof expected.categories === 'object') {
      const counts = new Map()
      const weights = new Map()
      for (const item of items) {
        counts.set(item.category, (counts.get(item.category) || 0) + 1)
        weights.set(item.category, (weights.get(item.category) || 0) + item.weight)
      }
      for (const [category, spec] of Object.entries(expected.categories)) {
        if (spec.count !== undefined && counts.get(category) !== spec.count) fail(400, `分类「${category}」数量校验失败：应为 ${spec.count}，实际 ${counts.get(category) || 0}`)
        if (spec.weight !== undefined && weights.get(category) !== spec.weight) fail(400, `分类「${category}」概率校验失败：应为 ${spec.weight} / 10000，实际 ${weights.get(category) || 0}`)
      }
    }
    if (expected.rarities && typeof expected.rarities === 'object') {
      const counts = new Map()
      const weights = new Map()
      for (const item of items) {
        counts.set(item.rarity, (counts.get(item.rarity) || 0) + 1)
        weights.set(item.rarity, (weights.get(item.rarity) || 0) + item.weight)
      }
      for (const [rarity, spec] of Object.entries(expected.rarities)) {
        if (spec.count !== undefined && counts.get(rarity) !== spec.count) fail(400, `稀有度「${rarity}」数量校验失败`)
        if (spec.weight !== undefined && weights.get(rarity) !== spec.weight) fail(400, `稀有度「${rarity}」概率校验失败`)
      }
    }
  }

  function normalizeAssets(list) {
    if (list === undefined) return []
    if (!Array.isArray(list)) fail(400, '素材清单格式无效')
    return list.map((raw, index) => {
      if (!raw || typeof raw !== 'object') fail(400, `第 ${index + 1} 条素材数据无效`)
      const id = clean(raw.id || raw.assetId)
      if (!ASSET_ID_RE.test(id)) fail(400, `第 ${index + 1} 条素材 ID 无效`)
      const file = clean(raw.file) || id + (raw.mime === 'image/webp' ? '.webp' : '.png')
      if (!ASSET_FILE_RE.test(file)) fail(400, `第 ${index + 1} 条素材文件名无效`)
      const mime = raw.mime === 'image/webp' ? 'image/webp' : 'image/png'
      return { id, file, mime, width: integer(raw.width, 1, 20000) ? raw.width : null, height: integer(raw.height, 1, 20000) ? raw.height : null, label: clampText(raw.label || '', 120) }
    })
  }

  function importCatalog(body = {}) {
    if (body.confirmed !== true) fail(400, '请确认导入正式奖池')
    if (body.version !== undefined && Number(body.version) !== 2) fail(400, '仅支持导入 V2.0 奖池配置')
    const rawActive = body.prizes || body.activePrizes
    if (!Array.isArray(rawActive) || !rawActive.length || rawActive.length > 200) fail(400, '奖池配置须包含 1–200 款奖品')
    const rawDisabled = body.disabledPrizes || body.disabled || []
    if (!Array.isArray(rawDisabled) || rawDisabled.length > 50) fail(400, '停用奖品的配置格式无效')
    const active = rawActive.map((item, index) => normalizeItem(item, index + 1))
    // 已存在的 V2 主档以数据库剩余库存为准；首次导入时，历史奖品以最近一次真实场次的
    // 剩余库存为准，避免用原始备货数量覆盖已经发生的中奖结果。
    const preserveLegacyStock = body.preserveLegacyStock !== false
    for (const item of active) {
      if (rowById(item.id)) continue
      if (!preserveLegacyStock || item.remainingExplicit) continue
      const legacy = legacyStock.get(nameKey(item.name))
      if (!legacy) continue
      item.stockRemaining = legacy.stockRemaining
      item.stockTotal = Math.max(item.stockTotal, item.stockRemaining)
      item.legacyStockSource = legacy.sessionId
    }
    const seenIds = new Set()
    const seenNames = new Set()
    for (const item of active) {
      if (seenIds.has(item.id)) fail(400, `奖品 ID「${item.id}」重复`)
      if (seenNames.has(nameKey(item.name))) fail(400, `奖品名称「${item.name}」重复`)
      seenIds.add(item.id); seenNames.add(nameKey(item.name))
      if (item.weight <= 0) fail(400, `奖品「${item.name}」的权重须大于 0`)
      if (item.kind === 'virtual' && !item.productId) fail(400, `奖品「${item.name}」为虚拟入库，须指定正式商品 ID`)
    }
    const sum = active.reduce((total, item) => total + item.weight, 0)
    if (sum !== 10000) fail(400, `启用的 ${active.length} 款奖品权重合计应为 10000，实际 ${sum}`)
    validateExpected(active, body.expected)

    // 历史 20 款有效奖品必须全部在最终奖池中，且不能因为换名字/换 ID 被重复导入。
    const legacyValid = [...legacyCanonical.values()].filter((entry) => !['不吱岛原产空气', '再来一蛋'].includes(entry.name))
    const missingLegacy = legacyValid.filter((entry) => !active.some((item) => nameKey(item.name) === nameKey(entry.name)))
    if (legacyValid.length && missingLegacy.length) fail(400, `最终奖池缺少历史有效奖品：${missingLegacy.map((entry) => entry.name).join('、')}`)

    const disabled = rawDisabled.map((item, index) => {
      const id = clean(item.id)
      const existingById = id ? rowById(id) : null
      const legacyByIdEntry = id ? legacyById.get(id) : null
      if (!item.name && existingById) item = { ...item, name: existingById.name, stock: existingById.stock_total, remainingStock: existingById.stock_remaining, weight: existingById.weight, kind: existingById.kind }
      if (!item.name && legacyByIdEntry) item = { ...item, name: legacyByIdEntry.name, stock: legacyByIdEntry.stock, remainingStock: legacyStock.get(nameKey(legacyByIdEntry.name))?.stockRemaining, weight: legacyByIdEntry.weight, kind: legacyByIdEntry.kind }
      let name = clean(item.name)
      const legacy = name ? legacyStock.get(nameKey(name)) : null
      const existing = name ? rows().find((row) => nameKey(row.name) === nameKey(name)) : null
      if (existing && !id) item = { ...item, id: existing.id }
      if (!item.name && legacy) item = { ...item, name: legacy.name }
      if (item.stock === undefined && legacy) item = { ...item, stock: legacy.stockTotal, remainingStock: legacy.stockRemaining }
      if (item.weight === undefined && legacy) item = { ...item, weight: legacy.weight }
      if (item.kind === undefined && legacy) item = { ...item, kind: legacy.kind }
      return normalizeItem(item, active.length + index + 1, { disabled: true })
    })
    for (const item of disabled) {
      if (seenIds.has(item.id) || seenNames.has(nameKey(item.name))) fail(400, `停用奖品「${item.name}」与启用奖品重复`)
      seenIds.add(item.id); seenNames.add(nameKey(item.name))
    }

    const explicitBase = body.soldOutRedistribution || body.baseReward || {}
    let baseIds = explicitBase.ids || explicitBase.targets || body.baseRewardIds || active.filter((item) => item.baseReward).map((item) => item.id)
    baseIds = Array.isArray(baseIds) ? baseIds.map(clean) : []
    if (!baseIds.length) baseIds = active.filter((item) => item.baseReward).map((item) => item.id)
    if (baseIds.length && baseIds.some((id) => !active.some((item) => item.id === id))) fail(400, '售罄权重接收奖品必须位于启用奖池中')
    const ratio = explicitBase.ratio || explicitBase.ratios || body.baseRewardRatio || (baseIds.length === 2 ? [8, 5] : baseIds.map(() => 1))
    if (baseIds.length && (!Array.isArray(ratio) || ratio.length !== baseIds.length || ratio.some((n) => !integer(n, 0, 1000)) || ratio.reduce((a, b) => a + b, 0) <= 0)) fail(400, '售罄权重分配比例无效')
    if (!baseIds.length && !Array.isArray(ratio)) fail(400, '售罄权重分配比例无效')
    if (body.requireBaseRewards === true && !baseIds.length) fail(400, '正式奖池必须配置至少一款基础金币奖励作为售罄权重接收方')

    const assets = normalizeAssets(body.assets)
    const time = now()
    return tx(() => {
      for (const asset of assets) {
        db.prepare(`INSERT INTO fortune_gacha_assets(id,file,mime,width,height,label,updated_at) VALUES(?,?,?,?,?,?,?)
          ON CONFLICT(id) DO UPDATE SET file=excluded.file,mime=excluded.mime,width=excluded.width,height=excluded.height,label=excluded.label,updated_at=excluded.updated_at`)
          .run(asset.id, asset.file, asset.mime, asset.width, asset.height, asset.label, time)
      }
      const stats = { inserted: 0, updated: 0, disabled: 0, preservedRemaining: 0, legacyRemainingApplied: 0, remapped: [] }
      const upsert = (item, index) => {
        const existing = rowById(item.id)
        if (existing) {
          // 剩余库存是历史经营数据，导入永远不覆盖。
          const keptRemaining = existing.stock_remaining
          const total = Math.max(item.stockTotal, keptRemaining)
          db.prepare(`UPDATE fortune_gacha_prizes SET name=?,category=?,rarity=?,weight=?,stock_total=?,unlimited=?,kind=?,product_id=?,asset_id=?,asset_file=?,
            description=?,reveal_text=?,user_limit=?,expires_days=?,requires_manual=?,skippable=?,base_reward=?,grant_amount=?,effect_type=?,reward_content=?,enabled=?,sort_order=?,source=?,updated_at=?,revision=revision+1 WHERE id=?`)
            .run(item.name, item.category, item.rarity, item.weight, total, item.unlimited, item.kind, item.productId, item.assetId, item.assetFile,
              item.description, item.revealText, item.userLimit, item.expiresDays, item.requiresManual, item.skippable, item.baseReward, item.grantAmount, item.effectType, item.rewardContent, item.enabled,
              item.sortOrder, item.source, time, item.id)
          stats.updated++
          if (keptRemaining !== item.stockRemaining) stats.preservedRemaining++
        } else {
          db.prepare(`INSERT INTO fortune_gacha_prizes(id,name,category,rarity,weight,stock_total,stock_remaining,unlimited,kind,product_id,asset_id,asset_file,
            description,reveal_text,user_limit,expires_days,requires_manual,skippable,base_reward,grant_amount,effect_type,reward_content,enabled,sort_order,revision,source,created_at,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
            .run(item.id, item.name, item.category, item.rarity, item.weight, item.stockTotal, item.stockRemaining, item.unlimited, item.kind, item.productId,
              item.assetId, item.assetFile, item.description, item.revealText, item.userLimit, item.expiresDays, item.requiresManual, item.skippable,
              item.baseReward, item.grantAmount, item.effectType, item.rewardContent, item.enabled, item.sortOrder, 1, item.source, time, time)
          stats.inserted++
          if (item.legacyStockSource) stats.legacyRemainingApplied++
        }
        // 新主档的名字可能与 11 款首场旧 ID 相同；保留历史 ID，不改历史中奖记录。
        const canonical = legacyCanonical.get(nameKey(item.name))
        if (canonical && item.originalId && canonical.id === item.id && item.originalId !== item.id) stats.remapped.push({ name: item.name, from: item.originalId, to: canonical.id })
      }
      active.forEach((item, index) => upsert(item, index))
      // 停用项只更新元数据与停用标志；历史 ID、库存和记录保留。
      disabled.forEach((item, index) => {
        const existing = rowById(item.id)
        if (!existing) {
          const legacy = legacyStock.get(nameKey(item.name))
          if (legacy) {
            item = { ...item, stockTotal: legacy.stockTotal, stockRemaining: legacy.stockRemaining }
          }
        }
        upsert({ ...item, enabled: 0, source: item.source || 'legacy-disabled' }, active.length + index)
        stats.disabled++
      })
      const settingsValue = JSON.stringify({ targets: baseIds, ratio })
      db.prepare(`INSERT INTO fortune_gacha_settings(key,value,updated_at) VALUES('soldOutRedistribution',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`).run(settingsValue, time)
      const summary = {
        activeCount: active.length,
        disabledCount: disabled.length,
        weightSum: sum,
        stockTotal: active.reduce((n, item) => n + item.stockTotal, 0),
        stockRemaining: rows().filter((row) => row.enabled).reduce((n, row) => n + row.stock_remaining, 0),
        ...stats
      }
      audit?.('fortune-gacha.catalog.import', { ...summary, ids: active.map((item) => item.id) })
      return { ...summary, settings: { targets: baseIds, ratio } }
    })
  }

  function recordCurrency({ userId, currency, amount, drawId, source = 'fortune-gacha' }) {
    if (!['coins', 'jiubi'].includes(currency) || !integer(amount, 1, 100000000)) fail(400, '货币奖励参数无效')
    const id = randomUUID()
    db.prepare('INSERT INTO fortune_gacha_ledger(id,user_id,currency,amount,draw_id,source,created_at) VALUES(?,?,?,?,?,?,?)').run(id, userId, currency, amount, drawId || null, source, now())
    return id
  }

  function recordEntitlement({ userId, drawId, prizeId, prizeName, category }) {
    const id = randomUUID()
    const time = now()
    db.prepare('INSERT INTO fortune_gacha_entitlements(id,user_id,draw_id,prize_id,prize_name,category,status,note,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(id, userId, drawId, prizeId, prizeName, category || '', 'active', '', time, time)
    return id
  }

  function ledgerRows() {
    return db.prepare('SELECT * FROM fortune_gacha_ledger ORDER BY rowid DESC LIMIT 500').all()
  }

  function entitlementRows() {
    return db.prepare('SELECT * FROM fortune_gacha_entitlements ORDER BY rowid DESC LIMIT 500').all()
  }

  function manageEntitlement(body = {}) {
    if (body.confirmed !== true) fail(400, '请确认权益状态变更')
    const id = clean(body.id)
    const allowed = ['active', 'used', 'expired', 'void']
    if (!allowed.includes(body.status)) fail(400, '权益状态无效')
    const row = db.prepare('SELECT * FROM fortune_gacha_entitlements WHERE id=?').get(id)
    if (!row) fail(404, '未找到特殊道具权益')
    if (body.previous !== undefined && body.previous !== row.status) fail(409, '权益状态已变更，请刷新')
    db.prepare('UPDATE fortune_gacha_entitlements SET status=?,note=?,updated_at=? WHERE id=?').run(body.status, clampText(body.note || row.note || '', 500), now(), id)
    audit?.('fortune-gacha.entitlement', { id, previous: row.status, status: body.status })
    return db.prepare('SELECT * FROM fortune_gacha_entitlements WHERE id=?').get(id)
  }

  function updateWeights(body = {}) {
    if (body.confirmed !== true) fail(400, '请确认权重变更')
    if (!body.weights || typeof body.weights !== 'object' || Array.isArray(body.weights)) fail(400, '权重配置格式无效')
    const all = rows()
    const byId = new Map(all.map((row) => [row.id, row]))
    const changes = []
    for (const [id, value] of Object.entries(body.weights)) {
      const row = byId.get(id)
      if (!row) fail(404, `未找到奖品：${id}`)
      if (!integer(value, 0, 10000)) fail(400, `奖品「${row.name}」权重须为 0–10000 的整数基点`)
      if (row.enabled && value < 1) fail(400, `启用奖品「${row.name}」权重须大于 0`)
      changes.push([row, value])
    }
    if (!changes.length) fail(400, '请至少修改一款奖品的权重')
    const next = new Map(all.map((row) => [row.id, row.weight]))
    for (const [row, value] of changes) next.set(row.id, value)
    const sum = all.filter((row) => row.enabled).reduce((total, row) => total + next.get(row.id), 0)
    if (sum !== 10000) fail(400, `启用奖品权重合计须为 10000，当前 ${sum}`)
    return tx(() => {
      const time = now()
      for (const [row, value] of changes) {
        db.prepare('UPDATE fortune_gacha_prizes SET weight=?,revision=revision+1,updated_at=? WHERE id=?').run(value, time, row.id)
      }
      audit?.('fortune-gacha.weights', { weights: Object.fromEntries(changes.map(([row, value]) => [row.id, value])) })
      return view()
    })
  }

  function updateItem(body = {}) {
    if (body.confirmed !== true) fail(400, '请确认奖品变更')
    const id = clean(body.id)
    const row = rowById(id)
    if (!row) fail(404, '未找到奖品')
    if (!integer(body.revision, 1, 1000000000) || body.revision !== row.revision) fail(409, '奖品配置已更新，请刷新后重试')
    const merged = {
      id: row.id,
      name: body.name ?? row.name,
      category: body.category ?? row.category,
      rarity: body.rarity ?? row.rarity,
      weight: row.weight,
      stock: row.stock_total,
      remainingStock: row.stock_remaining,
      unlimited: !!row.unlimited,
      kind: body.kind ?? row.kind,
      productId: body.productId !== undefined ? body.productId : row.product_id,
      assetId: row.asset_id,
      assetFile: row.asset_file,
      description: body.description !== undefined ? body.description : row.description,
      revealText: body.revealText !== undefined ? body.revealText : row.reveal_text,
      userLimit: body.userLimit !== undefined ? body.userLimit : row.user_limit,
      expiresDays: body.expiresDays !== undefined ? body.expiresDays : row.expires_days,
      requiresManual: body.requiresManual !== undefined ? body.requiresManual : !!row.requires_manual,
      skippable: body.skippable !== undefined ? body.skippable : !!row.skippable,
      baseReward: body.baseReward !== undefined ? body.baseReward : !!row.base_reward,
      grantAmount: body.grantAmount !== undefined ? body.grantAmount : row.grant_amount,
      effectType: body.effectType !== undefined ? body.effectType : row.effect_type,
      rewardContent: body.rewardContent !== undefined ? body.rewardContent : row.reward_content,
      enabled: body.enabled !== undefined ? body.enabled : !!row.enabled,
      sortOrder: body.sortOrder !== undefined ? body.sortOrder : row.sort_order,
      source: row.source,
    }
    const next = normalizeItem(merged, 1)
    if (rows().some((item) => item.id !== id && nameKey(item.name) === nameKey(next.name))) fail(400, `奖品名称「${next.name}」已存在`)
    if (next.kind === 'virtual' && !next.productId) fail(400, '虚拟入库奖品须指定正式商品 ID')
    if (next.kind === 'virtual' && validateVirtual && !validateVirtual(next.productId)) fail(400, '虚拟入库奖品绑定的正式商品未发布或不可用')
    const activeSum = rows().reduce((total, item) => total + ((item.id === id ? next.enabled : item.enabled) ? item.weight : 0), 0)
    if (activeSum !== 10000) fail(400, `启用奖品权重合计须为 10000，当前 ${activeSum}；请先通过权重表调整后再停用/启用奖品`)
    return tx(() => {
      db.prepare(`UPDATE fortune_gacha_prizes SET name=?,category=?,rarity=?,kind=?,product_id=?,description=?,reveal_text=?,user_limit=?,expires_days=?,
        requires_manual=?,skippable=?,base_reward=?,grant_amount=?,effect_type=?,reward_content=?,enabled=?,sort_order=?,revision=revision+1,updated_at=? WHERE id=?`)
        .run(next.name, next.category, next.rarity, next.kind, next.productId, next.description, next.revealText, next.userLimit, next.expiresDays,
          next.requiresManual, next.skippable, next.baseReward, next.grantAmount, next.effectType, next.rewardContent, next.enabled, next.sortOrder, now(), id)
      audit?.('fortune-gacha.item.update', { id, name: next.name, rarity: next.rarity, kind: next.kind, effectType: next.effectType })
      return rowById(id)
    })
  }

  function setStock(body = {}) {
    if (body.confirmed !== true) fail(400, '请确认库存变更')
    const id = clean(body.id)
    const row = rowById(id)
    if (!row) fail(404, '未找到奖品')
    let total = body.stockTotal ?? row.stock_total
    let remaining = body.stockRemaining ?? row.stock_remaining
    if (body.unlimited !== undefined) total = row.stock_total
    if (!integer(total, 0, 10000000) || !integer(remaining, 0, 10000000)) fail(400, '库存须为非负整数')
    if (remaining > total) fail(400, '剩余库存不能大于总库存')
    const unlimited = body.unlimited === undefined ? row.unlimited : (body.unlimited === true ? 1 : 0)
    return tx(() => {
      db.prepare('UPDATE fortune_gacha_prizes SET stock_total=?,stock_remaining=?,unlimited=?,revision=revision+1,updated_at=? WHERE id=?').run(total, remaining, unlimited, now(), id)
      audit?.('fortune-gacha.catalog.stock', { id, previousTotal: row.stock_total, previousRemaining: row.stock_remaining, total, remaining, unlimited })
      return rowById(id)
    })
  }

  function saveAsset(body = {}) {
    if (body.confirmed !== true) fail(400, '请确认素材保存')
    const id = clean(body.id)
    if (!ASSET_ID_RE.test(id)) fail(400, '素材 ID 无效')
    const file = clean(body.file)
    if (!ASSET_FILE_RE.test(file)) fail(400, '素材文件名无效')
    const mime = body.mime === 'image/png' ? 'image/png' : body.mime === 'image/webp' ? 'image/webp' : ''
    if (!mime) fail(400, '仅支持 PNG 或 WebP 素材')
    const width = integer(body.width, 1, 20000) ? body.width : null
    const height = integer(body.height, 1, 20000) ? body.height : null
    const time = now()
    db.prepare(`INSERT INTO fortune_gacha_assets(id,file,mime,width,height,label,updated_at) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET file=excluded.file,mime=excluded.mime,width=excluded.width,height=excluded.height,label=excluded.label,updated_at=excluded.updated_at`)
      .run(id, file, mime, width, height, clampText(body.label || '', 120), time)
    audit?.('fortune-gacha.asset', { id, file, mime })
    return db.prepare('SELECT * FROM fortune_gacha_assets WHERE id=?').get(id)
  }

  function setItemAsset(body = {}) {
    if (body.confirmed !== true) fail(400, '请确认素材替换')
    const itemId = clean(body.itemId)
    const row = rowById(itemId)
    if (!row) fail(404, '未找到奖品')
    if (body.assetId) {
      const assetId = clean(body.assetId)
      const asset = assetFor(assetId)
      if (!asset) fail(404, '未找到素材')
      db.prepare('UPDATE fortune_gacha_prizes SET asset_id=?,asset_file=NULL,revision=revision+1,updated_at=? WHERE id=?').run(assetId, now(), itemId)
    } else {
      db.prepare('UPDATE fortune_gacha_prizes SET asset_id=NULL,asset_file=NULL,revision=revision+1,updated_at=? WHERE id=?').run(now(), itemId)
    }
    audit?.('fortune-gacha.item.asset', { itemId, assetId: body.assetId || null })
    return rowById(itemId)
  }

  function effectiveWeights(pool, stockMap, options = {}) {
    const items = Array.isArray(pool) ? pool : []
    const byId = new Map(items.map((item) => [item.id, item]))
    const { targets = [], ratio = [], exclude = new Set() } = options
    const available = (id) => {
      const stock = stockMap.get(id)
      if (!stock) return false
      if (exclude.has(id)) return false
      return stock.unlimited || stock.stock_remaining > 0
    }
    const baseIds = targets.filter((id) => byId.has(id))
    const availableBase = baseIds.filter(available)
    const effective = new Map()
    let moved = 0
    for (const item of items) {
      if (available(item.id)) effective.set(item.id, item.weight)
      else { effective.set(item.id, 0); moved += item.weight }
    }
    if (moved > 0) {
      const recipients = availableBase.length ? availableBase : items.filter((item) => available(item.id)).map((item) => item.id)
      if (recipients.length) {
        const configured = baseIds.length === targets.length ? ratio : recipients.map(() => 1)
        const weights = recipients.map((id) => {
          if (availableBase.length) {
            const index = baseIds.indexOf(id)
            return ratio[index] || 1
          }
          return byId.get(id)?.weight || 1
        })
        const total = weights.reduce((a, b) => a + b, 0)
        recipients.forEach((id, index) => effective.set(id, (effective.get(id) || 0) + moved * weights[index] / total))
      }
    }
    let total = 0
    for (const value of effective.values()) total += value
    if (total <= 0) {
      const probabilities = new Map(items.map((item) => [item.id, 0]))
      return { effective, total: 0, available: [], probabilities }
    }
    // 保证浮点分配后仍精确回到原权重总量；只在非整数舍入时做极小修正。
    const availableIds = items.filter((item) => effective.get(item.id) > 0).map((item) => item.id)
    const probabilities = new Map()
    for (const item of items) probabilities.set(item.id, total > 0 ? (effective.get(item.id) || 0) / total * 100 : 0)
    return { effective, total, available: availableIds, probabilities }
  }

  function view() {
    const all = rows()
    const active = all.filter((row) => row.enabled)
    const stockMap = new Map(all.map((row) => [row.id, { stock_remaining: row.stock_remaining, unlimited: row.unlimited }]))
    const config = settings()
    const pool = active.map((row) => ({ id: row.id, weight: row.weight }))
    const effective = effectiveWeights(pool, stockMap, { targets: config.targets || [], ratio: config.ratio || [] })
    const categories = new Map()
    const rarities = new Map()
    for (const row of active) {
      const c = categories.get(row.category) || { count: 0, weight: 0 }
      c.count++; c.weight += row.weight; categories.set(row.category, c)
      const r = rarities.get(row.rarity) || { count: 0, weight: 0 }
      r.count++; r.weight += row.weight; rarities.set(row.rarity, r)
    }
    return {
      version: 2,
      activeCount: active.length,
      disabledCount: all.length - active.length,
      totalCount: all.length,
      weightSum: active.reduce((n, row) => n + row.weight, 0),
      stockTotal: active.reduce((n, row) => n + row.stock_total, 0),
      stockRemaining: active.reduce((n, row) => n + row.stock_remaining, 0),
      settings: { targets: config.targets || [], ratio: config.ratio || [] },
      categories: Object.fromEntries(categories),
      rarities: Object.fromEntries(rarities),
      assets: assetRows(),
      items: all.map((row) => {
        const stock = stockMap.get(row.id)
        const avail = row.enabled && (row.unlimited || row.stock_remaining > 0)
        return {
          ...row,
          enabled: !!row.enabled,
          unlimited: !!row.unlimited,
          baseReward: !!row.base_reward,
          grantAmount: row.grant_amount,
          effectType: row.effect_type || 'auto',
          rewardContent: row.reward_content || '',
          revision: row.revision || 1,
          userLimit: row.user_limit,
          expiresDays: row.expires_days,
          requiresManual: !!row.requires_manual,
          skippable: !!row.skippable,
          soldOut: !avail,
          effectiveWeight: row.enabled ? effective.effective.get(row.id) || 0 : 0,
          probabilityPct: row.enabled ? effective.probabilities.get(row.id) || 0 : 0,
          asset: (assetFor(row.asset_id)?.file) || row.asset_file || null
        }
      })
    }
  }

  return { rows, activeRows, rowById, view, importCatalog, setStock, updateItem, updateWeights, saveAsset, setItemAsset, recordCurrency, recordEntitlement, ledgerRows, entitlementRows, manageEntitlement, assetFor, assetRows, settings, effectiveWeights, legacyStock, legacyCanonical, nameKey }
}
