#!/usr/bin/env node
// 福祸相依 V2.0 增量导入工具。
// 默认只做临时副本演练；只有 `--apply --approved` 才会写入目标 SQLite。
import { DatabaseSync } from 'node:sqlite'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createFortuneCatalog } from '../server/winter/fortune-catalog.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const option = (name) => {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : undefined
}
const has = (name) => args.includes(name)
const dbPath = resolve(option('--db') || '')
const configPath = resolve(option('--config') || join(here, '..', 'fortune_gacha_v2_prizes.json'))
const reportPath = option('--report') ? resolve(option('--report')) : null
const apply = has('--apply')
if (!option('--db') || !existsSync(dbPath)) {
  console.error('用法：node tools/import-fortune-gacha-v2.mjs --db <island.sqlite> --config <fortune_gacha_v2_prizes.json> [--apply --approved] [--backup <file>] [--report <file>]')
  process.exit(2)
}
if (!existsSync(configPath)) {
  console.error('配置文件不存在：' + configPath)
  process.exit(2)
}
if (apply && !has('--approved')) {
  console.error('--apply 必须同时提供 --approved，确认已获得正式部署批准。')
  process.exit(2)
}
const config = JSON.parse(readFileSync(configPath, 'utf8'))

function timeStamp() {
  return new Date().toISOString().replace(/[:.]/g, '-')
}
function openDb(file) {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA foreign_keys=ON')
  return db
}
function makeCatalog(db) {
  const tx = (fn) => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  return createFortuneCatalog({ db, tx, now: () => new Date().toISOString(), audit() {}, fail: (status, msg) => { throw Object.assign(new Error(msg), { status }) } })
}
function tableExists(db, name) {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)
}
function snapshot(db) {
  const tables = ['live_gacha_sessions', 'live_gacha_draws', 'fortune_gacha_prizes', 'fortune_gacha_assets', 'fortune_gacha_settings', 'fortune_gacha_ledger', 'fortune_gacha_entitlements', 'ledger', 'users']
  const out = {}
  for (const table of tables) out[table] = tableExists(db, table) ? db.prepare(`SELECT COUNT(*) n FROM "${table}"`).get().n : null
  return out
}
function report(path, data) {
  if (path) {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, JSON.stringify(data, null, 2) + '\n')
  }
}

let target = dbPath
let temp = null
if (!apply) {
  temp = mkdtempSync(join(tmpdir(), 'fortune-gacha-v2-dryrun-'))
  target = join(temp, 'island.sqlite')
  copyFileSync(dbPath, target)
}
const db = openDb(target)
let backupFile = null
let result
let before
try {
  if (!tableExists(db, 'live_gacha_sessions') || !tableExists(db, 'live_gacha_draws')) throw Error('目标库缺少 live_gacha_sessions / live_gacha_draws，无法进行历史保护校验')
  before = snapshot(db)
  if (apply) {
    backupFile = option('--backup') ? resolve(option('--backup')) : dbPath + '.before-fortune-v2-' + timeStamp() + '.sqlite'
    mkdirSync(dirname(backupFile), { recursive: true })
    // VACUUM INTO 生成一致性副本，不修改历史业务表。
    db.exec(`VACUUM INTO '${backupFile.replaceAll("'", "''")}'`)
  }
  const catalog = makeCatalog(db)
  result = catalog.importCatalog({ ...config, confirmed: true })
  const after = snapshot(db)
  const view = catalog.view()
  const legacyStockCheck = view.items
    .filter((item) => catalog.legacyStock.has(catalog.nameKey(item.name)))
    .map((item) => {
      const legacy = catalog.legacyStock.get(catalog.nameKey(item.name))
      return { id: item.id, name: item.name, legacyRemaining: legacy.stockRemaining, catalogRemaining: item.stock_remaining, ok: item.stock_remaining === legacy.stockRemaining }
    })
  const history = {
    before,
    after,
    sessionsUnchanged: before.live_gacha_sessions === after.live_gacha_sessions,
    drawsUnchanged: before.live_gacha_draws === after.live_gacha_draws,
    usersUnchanged: before.users === after.users,
    ledgerUnchanged: before.ledger === after.ledger,
  }
  const output = {
    mode: apply ? 'apply' : 'dry-run',
    applied: apply,
    db: dbPath,
    config: configPath,
    backup: backupFile,
    at: new Date().toISOString(),
    import: result,
    catalog: {
      activeCount: view.activeCount,
      disabledCount: view.disabledCount,
      weightSum: view.weightSum,
      stockTotal: view.stockTotal,
      stockRemaining: view.stockRemaining,
      categories: view.categories,
      rarities: view.rarities,
      baseReward: view.settings,
    },
    legacyStockCheck,
    history,
  }
  report(reportPath, output)
  console.log(JSON.stringify(output, null, 2))
  if (!apply) console.log('演练完成；未写入目标库。使用 --apply --approved 才会正式导入。')
} catch (error) {
  console.error('导入失败：' + (error.message || error))
  process.exitCode = 1
} finally {
  db.close()
  if (temp) rmSync(temp, { recursive: true, force: true })
}
