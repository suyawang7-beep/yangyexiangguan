import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyAccount } from './helpers/membership.cjs'

const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z2H0AAAAASUVORK5CYII='

test('福祸相依 V2 HTTP：管理员导入/建场次、权限、预览隔离、扣库存与人工兑现', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'fortune-v2-http-'))
  const port = 62300 + Math.floor(Math.random() * 300)
  const base = 'http://127.0.0.1:' + port
  const adminToken = 'fortune-v2-http-admin-' + 'x'.repeat(32)
  const dbFile = join(folder, 'db.sqlite')
  let server
  const stop = async () => {
    if (server && server.exitCode === null) {
      const done = new Promise((resolve) => server.once('exit', resolve))
      server.kill()
      await done
    }
    server = null
  }
  const api = async (path, body = null, auth = adminToken, status = 200) => {
    const response = await fetch(base + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...(auth ? { authorization: 'Bearer ' + auth } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    const data = await response.json()
    assert.equal(response.status, status, path + ' → ' + response.status + ' ' + JSON.stringify(data))
    return data
  }
  try {
    server = spawn(process.execPath, ['server/index.mjs'], {
      cwd: process.cwd(),
      env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), DB_PATH: dbFile, ASSET_DIR: join(folder, 'assets'), ADMIN_TOKEN: adminToken, ENABLE_WINTER_COMMERCE: '1' },
      stdio: 'ignore',
    })
    for (let i = 0; i < 160; i++) {
      try { if ((await fetch(base + '/health')).ok) break } catch {}
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    const host = await api('register', { nickname: '直播测试岛主', password: 'FortuneHttpHost2026!' }, null)
    const resident = await api('register', { nickname: '直播测试岛民', password: 'FortuneHttpGuest2026!' }, null)
    const other = await api('register', { nickname: '无权限岛民', password: 'FortuneHttpOther2026!' }, null)
    await verifyAccount(base, adminToken, host)
    await verifyAccount(base, adminToken, resident)
    const catalogBefore = await api('admin/winter/catalog')
    const shopBefore = await api('winter/shop/catalog', null, null)

    // 未授权管理员不能导入或新建场次。
    await api('admin/winter/live-gacha/catalog/import', { version: 2, confirmed: true, prizes: [] }, null, 403)
    await api('admin/winter/live-gacha/publish', { catalog: true, confirmed: true, start: '2026-12-27T00:00:00Z', end: '2026-12-29T00:00:00Z', limit: 20 }, null, 403)

    const catalog = await api('admin/winter/live-gacha/catalog/import', {
      version: 2, confirmed: true,
      prizes: [{ id: 'http-item', name: 'HTTP 测试奖品', category: '测试', rarity: 'SR', weight: 10000, stock: 5, kind: 'physical' }],
      soldOutRedistribution: { ids: [], ratio: [] },
    })
    assert.equal(catalog.activeCount, 1)
    assert.equal(catalog.weightSum, 10000)
    await api('admin/winter/live-gacha/catalog/import', {
      version: 2, confirmed: true,
      prizes: [{ id: 'http-item', name: 'HTTP 测试奖品', category: '测试', rarity: 'SR', weight: 9999, stock: 5, kind: 'physical' }],
    }, adminToken, 400)
    assert.equal((await api('admin/winter/live-gacha/catalog')).activeCount, 1)
    let catalogView = await api('admin/winter/live-gacha/catalog')
    const catalogItem = catalogView.items[0]
    const edited = await api('admin/winter/live-gacha/catalog/item', {
      id: catalogItem.id, revision: catalogItem.revision, rarity: 'UR', effectType: 'trick', rewardContent: 'HTTP 实际奖励内容', confirmed: true,
    })
    assert.equal(edited.rarity, 'UR')
    assert.equal(edited.effect_type, 'trick')
    assert.equal(edited.reward_content, 'HTTP 实际奖励内容')
    const weighted = await api('admin/winter/live-gacha/catalog/weights', { weights: { [catalogItem.id]: 10000 }, confirmed: true })
    assert.equal(weighted.weightSum, 10000)
    await api('admin/winter/live-gacha/catalog/weights', { weights: { [catalogItem.id]: 9999 }, confirmed: true }, adminToken, 400)
    assert.deepEqual((await api('admin/winter/catalog')).products.map((product) => product.id), catalogBefore.products.map((product) => product.id))
    const shopAfter = await api('winter/shop/catalog', null, null)
    assert.deepEqual(shopAfter.items, shopBefore.items)
    assert.deepEqual(shopAfter.categories, shopBefore.categories)

    const session = await api('admin/winter/live-gacha/publish', {
      catalog: true, enabled: false, confirmed: true, start: '2026-12-27T00:00:00Z', end: '2026-12-29T00:00:00Z', limit: 20,
    })
    assert.equal(session.catalog, true)
    assert.equal(session.pool.length, 1)
    assert.equal(session.enabled, false)
    await api('admin/winter/live-gacha/operator', { id: host.id, enabled: true, confirmed: true })
    const enabledSession = await api('admin/winter/live-gacha/manage', {
      id: session.id, revision: session.revision, enabled: true, limit: 20, confirmed: true,
    })
    assert.equal(enabledSession.enabled, true)
    assert.equal(enabledSession.revision, 2)

    const rollBody = { themeId: 'prank_live', sessionId: session.id, recipientId: resident.id, requestId: 'http-req-000001', revision: 2 }
    await api('winter/live-gacha/roll', rollBody, other.token, 403)
    await api('winter/live-gacha/roll', { ...rollBody, recipientId: 'BZI-does-not-exist' }, host.token, 403)
    const before = await api('admin/winter/live-gacha/catalog')
    const won = await api('winter/live-gacha/roll', rollBody, host.token)
    assert.equal(won.prize.name, 'HTTP 测试奖品')
    const afterRoll = await api('admin/winter/live-gacha/catalog')
    assert.equal(afterRoll.stockRemaining, before.stockRemaining - 1)
    assert.equal(afterRoll.items[0].stock_remaining, 4)
    const replay = await api('winter/live-gacha/roll', rollBody, host.token)
    assert.deepEqual(replay, won)
    assert.equal((await api('admin/winter/live-gacha/catalog')).items[0].stock_remaining, 4)
    const page = await api('admin/winter/live-gacha/records?id=' + session.id + '&page=1')
    assert.equal(page.total, 1)

    // 测试抽奖只读：预览不扣额度、不扣库存、不写正式记录。
    const preview = await api('winter/live-gacha/preview', { sessionId: session.id, revision: enabledSession.revision }, host.token)
    assert.equal(preview.test, true)
    assert.equal(preview.prize.name, 'HTTP 测试奖品')
    assert.equal((await api('admin/winter/live-gacha/catalog')).items[0].stock_remaining, 4)
    assert.equal((await api('admin/winter/live-gacha/records?id=' + session.id + '&page=1')).total, 1)
    assert.equal((await api('winter/live-gacha/session?id=' + session.id, null, host.token)).remaining, 19)

    // 实体奖品人工兑现中心。
    await api('admin/winter/live-gacha/handle', { id: won.id, previous: 'pending', state: 'delivered', confirmed: true })
    const handled = await api('admin/winter/live-gacha/records?id=' + session.id + '&page=1')
    assert.equal(handled.items[0].state, 'delivered')

    // 后台上传/替换 1024 透明 PNG 素材并即时生效到未发布场次和后续场次。
    const asset = await api('admin/winter/live-gacha/asset', {
      id: 'http-art', itemId: 'http-item', label: 'HTTP 测试素材', base64: PNG_1X1, confirmed: true,
    })
    assert.equal(asset.width, 1)
    assert.equal(asset.height, 1)
    const afterAsset = await api('admin/winter/live-gacha/catalog')
    assert.equal(afterAsset.items[0].asset_id, 'http-art')
    assert.match(afterAsset.items[0].asset, /^fortune-gacha\/http-art\.png$/)
    const image = await fetch(base + '/prank-gacha/fortune-gacha/http-art.png')
    assert.equal(image.status, 200)
    assert.equal(image.headers.get('content-type'), 'image/png')

  } finally {
    await stop()
    rmSync(folder, { recursive: true, force: true })
  }
})
