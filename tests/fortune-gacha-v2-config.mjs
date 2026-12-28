import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const config = JSON.parse(readFileSync(resolve('fortune_gacha_v2_prizes.json'), 'utf8'))
const nameKey = (value) => String(value || '').replace(/\s+/g, '').replace(/（/g, '(').replace(/）/g, ')')
const LEGACY = ['3枚啾币', '新年精选零食礼包', '限定实体卡面', '任意一个返场周边', '专属头像框', '专属头衔', '个人空间专属装扮', '实体勋章一枚', '一根火柴点亮你的心', '御用土豆头衔', '岛主敷衍许可证', '奶龙新年视频', '岛主指定头像', '岛主指定ID', '群内怒吼三声', '学猴子叫', '唱《要抱抱》', '唱《小野猫》', '免死金牌', '岛主反弹卡']

test('最终 fortune_gacha_v2_prizes.json 为 71 款、权重 10000、分类与稀有度一致', () => {
  assert.equal(config.version, 2)
  assert.equal(config.prizes.length, 71)
  assert.equal(config.disabledPrizes.length, 2)
  assert.equal(config.prizes.reduce((sum, prize) => sum + prize.weight, 0), 10000)
  const expected = {
    '虚拟奖励及特殊权益': { count: 20, weight: 3650 },
    '实体及福利奖励': { count: 10, weight: 690 },
    '无厘头及整蛊奖励': { count: 20, weight: 2820 },
    '整活任务及惩罚': { count: 19, weight: 2590 },
    '命运特殊道具': { count: 2, weight: 250 },
  }
  const categories = {}
  const rarities = {}
  const ids = new Set(), names = new Set()
  for (const prize of config.prizes) {
    assert.ok(prize.id && !ids.has(prize.id), 'duplicate id ' + prize.id)
    assert.ok(prize.name && !names.has(nameKey(prize.name)), 'duplicate name ' + prize.name)
    ids.add(prize.id); names.add(nameKey(prize.name))
    const c = categories[prize.category] || { count: 0, weight: 0 }
    c.count++; c.weight += prize.weight; categories[prize.category] = c
    const r = rarities[prize.rarity] || { count: 0, weight: 0 }
    r.count++; r.weight += prize.weight; rarities[prize.rarity] = r
  }
  assert.deepEqual(categories, expected)
  assert.deepEqual(rarities, config.expected.rarities)
  for (const name of LEGACY) assert.ok(names.has(nameKey(name)), 'missing legacy ' + name)
  assert.equal(categories['虚拟奖励及特殊权益'].weight, 3650)
  assert.equal(categories['命运特殊道具'].weight, 250)
})

test('最终配置保留历史 ID、两个新任务、基础金币奖励和现有素材映射', () => {
  const byId = new Map(config.prizes.map((prize) => [prize.id, prize]))
  const byNo = new Map(config.prizes.map((prize) => [prize.handoffNo, prize]))
  const threeCoins = byId.get('p01-jiu-coins-3')
  assert.ok(threeCoins)
  assert.equal(threeCoins.name, '3枚啾币')
  assert.equal(threeCoins.weight, 100)
  assert.equal(threeCoins.stock, 6)
  assert.equal(threeCoins.remainingStock, 5)
  assert.equal(threeCoins.kind, 'jiubi')
  assert.equal(byNo.get('001').weight, 850)
  assert.equal(byNo.get('002').weight, 450)
  assert.equal(byNo.get('001').effectType, 'auto')
  assert.equal(byNo.get('001').rewardContent, '金币 +50')
  assert.equal(byNo.get('005').kind, 'special')
  assert.equal(byNo.get('005').rewardContent, '权益：专属头像框')
  assert.equal(byNo.get('001').baseReward, true)
  assert.equal(byNo.get('002').baseReward, true)
  assert.deepEqual(config.soldOutRedistribution, { ids: ['fg-001', 'fg-002'], ratio: [8, 5] })
  assert.equal(byNo.get('068').name, '立刻去群里噗呲打次')
  assert.equal(byNo.get('068').rarity, 'SR')
  assert.equal(byNo.get('068').weight, 80)
  assert.equal(byNo.get('068').stock, 2)
  assert.equal(byNo.get('069').name, '立刻去群里唱《Superman》')
  assert.equal(byNo.get('069').weight, 70)
  assert.equal(byNo.get('069').stock, 2)
  assert.equal(config.prizes.some((prize) => prize.name === '再来一蛋'), false)
  assert.equal(config.disabledPrizes.some((prize) => prize.name === '再来一蛋'), true)
  assert.equal(config.disabledPrizes.some((prize) => prize.name === '不吱岛原产空气'), true)
  assert.equal(config.assets.length, 66)
  for (const asset of config.assets) {
    assert.ok(existsSync(resolve('ui-preview/prank-gacha', asset.file)), 'asset missing ' + asset.file)
  }
  const assetStatus = config.prizes.reduce((acc, prize) => { acc[prize.assetStatus] = (acc[prize.assetStatus] || 0) + 1; return acc }, {})
  assert.deepEqual(assetStatus, { 'existing-reusable': 7, 'gemini-v2': 48, missing: 16 })
  assert.equal(byNo.get('021').assetId, 'art-021')
  assert.equal(byNo.get('021').assetFile, 'art-021.webp')
  assert.equal(byNo.get('068').assetId, 'art-068')
  assert.equal(byNo.get('068').assetFile, 'art-068.webp')
  assert.equal(byNo.get('001').assetStatus, 'missing')
  assert.equal(byNo.get('022').revealText, '这份冬日限定，归你啦。')
  assert.equal(byNo.get('041').revealText, '一颗白菜抱枕。今晚，抱着财睡。')
  assert.equal(byNo.get('068').revealText, '节奏交给你了，岛民等着接拍。')
  assert.equal(byNo.get('071').revealText, '这次，轮到岛主了。')
})
