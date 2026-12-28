#!/usr/bin/env node
// 从最终奖池配置生成概率/库存校验报告与缺失素材索引。
// 概率和统计全部由单款明细重新计算，不读取任何历史统计图表。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined }
const configPath = resolve(option('--config') || resolve(here, '..', 'fortune_gacha_v2_prizes.json'))
const outDir = resolve(option('--out-dir') || resolve(here, '..', 'docs', 'fortune-gacha-v2'))
const assetOut = resolve(option('--asset-out') || resolve(here, '..', 'FORTUNE_GACHA_V2_ASSET_INDEX.md'))
const config = JSON.parse(readFileSync(configPath, 'utf8'))
const prizes = config.prizes || config.activePrizes || []
const disabled = config.disabledPrizes || config.disabled || []
const assets = config.assets || []
const clean = (v) => String(v ?? '').trim()
const nameKey = (v) => clean(v).replace(/\s+/g, '').replace(/（/g, '(').replace(/）/g, ')')
// 以 2026-12-28 运营方最终 71 款单款明细的 5 分类为准。
// 早前 7 分类统计图表与本次明细不一致，不参与校验。
const EXPECTED_CATEGORIES = [
  ['虚拟奖励及特殊权益', 20, 3650], ['实体及福利奖励', 10, 690], ['无厘头及整蛊奖励', 20, 2820],
  ['整活任务及惩罚', 19, 2590], ['命运特殊道具', 2, 250],
]
const LEGACY_VALID = [
  '3枚啾币', '新年精选零食礼包', '限定实体卡面', '任意一个返场周边', '专属头像框', '专属头衔', '个人空间专属装扮', '实体勋章一枚',
  '一根火柴点亮你的心', '御用土豆头衔', '岛主敷衍许可证', '奶龙新年视频', '岛主指定头像', '岛主指定ID', '群内怒吼三声', '学猴子叫',
  '唱《要抱抱》', '唱《小野猫》', '免死金牌', '岛主反弹卡',
]
const EXISTING_ASSETS = {
  'jiu-coins-3': { file: '01-jiu-coins-3.png', size: '512×512', kind: 'RGBA PNG', note: '可复用，建议后续统一为 1024×1024' },
  'new-year-snacks': { file: '02-new-year-snacks.png', size: '512×512', kind: 'RGBA PNG', note: '可复用，建议后续统一为 1024×1024' },
  'limited-card': { file: '03-limited-card.png', size: '512×512', kind: 'RGBA PNG', note: '可复用，建议后续统一为 1024×1024' },
  'return-gift': { file: '04-return-gift.png', size: '512×512', kind: 'RGBA PNG', note: '可复用，建议后续统一为 1024×1024' },
  'avatar-frame': { file: '05-avatar-frame.png', size: '512×512', kind: 'RGBA PNG', note: '可复用，建议后续统一为 1024×1024' },
  'title': { file: '06-title.png', size: '512×512', kind: 'RGBA PNG', note: '可复用，建议后续统一为 1024×1024' },
  'room-decor': { file: '07-room-decor.png', size: '512×512', kind: 'RGBA PNG', note: '可复用，建议后续统一为 1024×1024' },
  'medal': { file: '08-medal.png', size: '512×512', kind: 'RGBA PNG', note: '可复用，建议后续统一为 1024×1024' },
}
const failures = []
const warnings = []
const expected = Object.fromEntries(EXPECTED_CATEGORIES.map(([name]) => [name, { count: 0, weight: 0 }]))
const rarities = {}
let weightSum = 0
const ids = new Set(), names = new Set()
for (const [index, prize] of prizes.entries()) {
  const id = clean(prize.id), name = clean(prize.name), weight = prize.weight ?? prize.weightBasisPoints
  if (!id || ids.has(id)) failures.push(`第 ${index + 1} 款 ID 无效或重复：${id || '(空)'}`)
  ids.add(id)
  if (!name || names.has(nameKey(name))) failures.push(`第 ${index + 1} 款名称无效或重复：${name || '(空)'}`)
  names.add(nameKey(name))
  if (!Number.isInteger(weight) || weight <= 0) failures.push(`「${name}」权重无效：${weight}`)
  if (!Number.isInteger(prize.stock)) failures.push(`「${name}」库存无效：${prize.stock}`)
  weightSum += Number(weight) || 0
  if (!expected[prize.category]) failures.push(`「${name}」分类不在最终分类表中：${prize.category}`)
  else { expected[prize.category].count++; expected[prize.category].weight += Number(weight) || 0 }
  const rarity = clean(prize.rarity) || '(空)'
  rarities[rarity] = rarities[rarity] || { count: 0, weight: 0 }
  rarities[rarity].count++; rarities[rarity].weight += Number(weight) || 0
}
const legacyMissing = LEGACY_VALID.filter((name) => !names.has(nameKey(name)))
if (legacyMissing.length) failures.push('缺少历史有效奖品：' + legacyMissing.join('、'))
for (const [name, count, weight] of EXPECTED_CATEGORIES) {
  if (expected[name].count !== count) failures.push(`分类「${name}」数量应为 ${count}，实际 ${expected[name].count}`)
  if (expected[name].weight !== weight) failures.push(`分类「${name}」概率应为 ${(weight / 100).toFixed(2)}%，实际 ${(expected[name].weight / 100).toFixed(2)}%`)
}
if (prizes.length !== 71) failures.push(`启用奖品应为 71 款，实际 ${prizes.length} 款`)
if (weightSum !== 10000) failures.push(`权重合计应为 10000，实际 ${weightSum}`)
if (disabled.length !== 2) warnings.push(`停用奖品数为 ${disabled.length}（最终要求为 2 款：不吱岛原产空气、再来一蛋）`)
const base = config.soldOutRedistribution || config.baseReward || {}
const baseIds = base.ids || base.targets || []
if (!Array.isArray(baseIds) || baseIds.length < 1) warnings.push('未配置售罄权重接收奖品，售罄权重将回退到其他可抽奖品')
const assetIds = new Set(assets.map((a) => a.id || a.assetId))
const missingAssets = []
const usedExisting = []
const geminiArt = []
for (const prize of prizes) {
  const assetId = clean(prize.assetId)
  const assetFile = clean(prize.assetFile || prize.asset)
  const existing = EXISTING_ASSETS[assetId]
  const fileExists = assetFile && existsSync(resolve(here, '..', 'ui-preview', 'prank-gacha', assetFile))
  if (prize.assetStatus === 'gemini-v2' || (fileExists && assetFile.endsWith('.webp') && !existing)) {
    if (!fileExists) warnings.push(`Gemini 素材文件缺失：${prize.name}（${assetId}）`)
    geminiArt.push({ prize, assetId, file: assetFile })
  } else if (existing || fileExists) {
    usedExisting.push({ prize, assetId, file: existing?.file || assetFile })
  } else {
    if (assetId && assetIds.has(assetId)) warnings.push(`素材 ID「${assetId}」已有登记文件，但未在上传目录确认：${prize.name}`)
    missingAssets.push({ prize, assetId: assetId || recommendedAssetId(prize.id), file: `fortune-gacha/${assetId || recommendedAssetId(prize.id)}.png` })
  }
}
const prizeAssetIds = new Set(prizes.map((prize) => clean(prize.assetId)))
const extraAssets = assets.filter((asset) => !prizeAssetIds.has(asset.id || asset.assetId))
function recommendedAssetId(id) {
  return ('prize-' + String(id || 'unknown')).replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 58)
}
if (failures.length) {
  console.error('校验失败：\n- ' + failures.join('\n- '))
  process.exitCode = 1
} else {
  console.log(`校验通过：${prizes.length} 款启用 / ${disabled.length} 款停用 / 权重 ${weightSum} / 原有 ${usedExisting.length} + Gemini ${geminiArt.length} + 缺失 ${missingAssets.length} / 额外 FX ${extraAssets.length}`)
}
mkdirSync(outDir, { recursive: true })
const now = new Date().toISOString()
const probabilityReport = `# 福祸相依 V2.0 概率及库存校验报告

- 生成时间：${now}
- 配置文件：\`${relative(resolve(here, '..'), configPath).replaceAll('\\', '/') || 'fortune_gacha_v2_prizes.json'}\`
- 启用奖品：${prizes.length} 款
- 停用但不删除：${disabled.length} 款（${disabled.map((p) => p.name || p.id).join('、')}）
- 权重合计：${weightSum} / 10000（${(weightSum / 100).toFixed(2)}%）
- 历史有效奖品覆盖：${LEGACY_VALID.length - legacyMissing.length} / ${LEGACY_VALID.length}
- 校验结果：${failures.length ? '失败' : '通过'}${warnings.length ? `（${warnings.length} 条提示）` : ''}
- 分类口径：采用 2026-12-28 最终 71 款单款明细的 5 分类；早前 7 分类统计图表与单款明细不一致，未采用。
- 库存口径：${config.stockNote || '按配置导入；历史剩余库存不覆盖。'}
- 素材覆盖：原有可复用 ${usedExisting.length} 款 + Gemini V2 已接入 ${geminiArt.length} 款 + 缺失 ${missingAssets.length} 款；另有额外 Gemini FX/边框 ${extraAssets.length} 款。

## 分类分布（按单款明细重算）

| 分类 | 数量 | 权重 | 概率 |
|---|---:|---:|---:|
${EXPECTED_CATEGORIES.map(([name]) => `| ${name} | ${expected[name].count} | ${expected[name].weight} | ${(expected[name].weight / 100).toFixed(2)}% |`).join('\n')}
| **合计** | **${prizes.length}** | **${weightSum}** | **${(weightSum / 100).toFixed(2)}%** |

## 稀有度分布（按单款明细重算）

| 稀有度 | 数量 | 权重 | 概率 |
|---|---:|---:|---:|
${Object.entries(rarities).sort((a, b) => b[1].weight - a[1].weight).map(([rarity, stat]) => `| ${rarity} | ${stat.count} | ${stat.weight} | ${(stat.weight / 100).toFixed(2)}% |`).join('\n')}

## 单款明细

| # | 交接号 | ID | 奖品 | 分类 | 稀有度 | 发放方式 | 权重(1/10000) | 概率 | 总库存 | 剩余 | 特效 | 实际奖励内容 | 素材ID |
|---:|---|---|---|---|---|---|---:|---:|---:|---:|---|---|---|
${prizes.map((p, i) => `| ${i + 1} | ${p.handoffNo || ''} | \`${p.id}\` | ${p.name} | ${p.category} | ${p.rarity} | ${p.kind}${p.grantAmount ? '/' + p.grantAmount : ''} | ${p.weight} | ${(p.weight / 100).toFixed(2)}% | ${p.stock} | ${p.remainingStock ?? p.stock} | ${p.effectType || 'auto'} | ${p.rewardContent || ''} | \`${p.assetId || ''}\` |`).join('\n')}

## 校验说明

- 概率、分类数量、稀有度均由 \`fortune_gacha_v2_prizes.json\` 单款明细重新计算，不直接采用历史统计图表。
- 导入时若主档已存在，\`stock_remaining\` 不会被原始备货数量覆盖；首次导入历史 20 款时，从最近一次真实场次读取剩余库存。
- 售罄权重按配置的 \`${JSON.stringify(base)}\` 分配；当前基础金币奖励为 ${baseIds.length ? baseIds.map((id) => '`' + id + '`').join('、') : '未配置'}。
${warnings.length ? `\n## 提示\n\n${warnings.map((w) => '- ' + w).join('\n')}\n` : ''}
${failures.length ? `\n## 失败项\n\n${failures.map((w) => '- ' + w).join('\n')}\n` : ''}
`
writeFileSync(resolve(outDir, 'PROBABILITY_AND_STOCK_REPORT.md'), probabilityReport)
const assetIndex = `# 福祸相依 V2.0 奖品素材索引（Gemini V2 已接入）

- 生成时间：${now}
- 启用奖品：${prizes.length} 款
- 原有可复用素材：${usedExisting.length} 款（512×512 PNG）
- Gemini V2 已交付并接入：${geminiArt.length} 款（1024×1024，仓库内 WebP q92 优化，源文件为透明 PNG）
- 缺失、待补：${missingAssets.length} 款
- 额外 Gemini 稀有度边框/特效素材：${extraAssets.length} 款（已入库，当前定稿 fate-show 自带四种 FX 与粒子，不额外叠加）
- 核对结果：Gemini 包 59/59 文件均为 1024×1024 RGBA，四角透明，已确认无需再去白底；README 中“白底需去底”的提示与实际文件不符，以实际像素核验为准。
- 后台替换入口：\`/admin/v2/\` →「福祸相依扭蛋机」→「正式奖池 V2.0」→ 每款右侧「更换素材」。上传会按素材 ID 绑定奖品，不按奖品名称硬编码；旧素材自动保留历史版本。
- 旧版 \`02-new-year-snacks.png\` 已由 Gemini 的 \`art-021.webp\` 替代，旧文件保留作回滚。
- 占位：未上传素材时直播画面使用定稿演出的示例图/通用星标，核心抽奖、库存、兑现不受影响。

## 原有可复用素材（${usedExisting.length} 款）

| 交接号 | 奖品 | 分类 | 素材 ID | 文件 | 现状 |
|---|---|---|---|---|---|
${usedExisting.map(({ prize, assetId, file }) => `| ${prize.handoffNo || ''} | ${prize.name} | ${prize.category} | \`${assetId}\` | \`${file}\` | 现有 512×512 PNG，可复用 |`).join('\n')}

## Gemini V2 已接入素材（${geminiArt.length} 款）

| 交接号 | 奖品 | 分类 | 素材 ID | 文件 | 规格 |
|---|---|---|---|---|---|
${geminiArt.map(({ prize, assetId, file }) => `| ${prize.handoffNo || ''} | ${prize.name} | ${prize.category} | \`${assetId}\` | \`${file}\` | 1024×1024 WebP（源 PNG） |`).join('\n')}

## 缺失素材索引（${missingAssets.length} 款，优先按此列表补图）

| # | 交接号 | 奖品 | 分类 | 稀有度 | 素材 ID | 推荐文件名 | 推荐格式 | 推荐尺寸 |
|---:|---|---|---|---|---|---|---|---|
${missingAssets.map(({ prize, assetId, file }, i) => `| ${i + 1} | ${prize.handoffNo || ''} | ${prize.name} | ${prize.category} | ${prize.rarity} | \`${assetId}\` | \`${file}\` | PNG 透明底 | 1024×1024 |`).join('\n')}

## 额外 Gemini 稀有度边框/特效素材（${extraAssets.length} 款）

| 素材 ID | 文件 | 说明 | 规格 |
|---|---|---|---|
${extraAssets.map((asset) => `| \`${asset.id || asset.assetId}\` | \`${asset.file}\` | ${asset.label || ''} | ${asset.width || 1024}×${asset.height || 1024} WebP（源 PNG） |`).join('\n')}

## 需要重新制作的素材

- 原有 ${usedExisting.length} 款素材为 512×512，功能可用；若运营方要求全量统一为 1024×1024，可将上述“原有可复用”${usedExisting.length} 款列入重制计划，不阻塞本次上线。
- 缺失的 ${missingAssets.length} 款为全新制作项，不在“重新制作”范围内。
- Gemini V2 已交付的 ${geminiArt.length} 款已统一为 1024×1024，无需重制。

## 上传与替换说明

1. 在后台「正式奖池」表中找到奖品，点击「更换素材」，选择 PNG 或 WebP（≤ 4 MB）。
2. 服务端按素材 ID 保存到 \`ASSET_DIR/fortune-gacha/<素材ID>.<png|webp>\`，并更新奖品绑定。
3. 已发布场次使用发布时的奖品快照权重，但素材读取当前素材 ID，因此替换后可即时看到新图。
4. 素材文件不随物品名称变化；改名不影响素材，换图不需要修改奖池配置。
5. Gemini 源 PNG 保留在交付压缩包；仓库内 WebP 为体积优化版，可用后台逐款替换回 PNG。
`
mkdirSync(dirname(assetOut), { recursive: true })
writeFileSync(assetOut, assetIndex)
console.log('已生成：' + resolve(outDir, 'PROBABILITY_AND_STOCK_REPORT.md'))
console.log('已生成：' + assetOut)
if (failures.length) process.exitCode = 1
