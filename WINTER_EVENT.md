# WINTER_EVENT.md — 2026 冬日庆典规则与接口核对

> 所有数值均区分**「代码当前默认配置（后台可改）」**与**「`docs/winter-2026/SPEC.md` 规划草案（待确认/待实现）」**，禁止未经用户确认擅自调整经济数值。

## 1. 时间窗口与时区规则

- **活动目标周期**：北京时间 `2026-12-25 00:00:00` 至 `2027-01-01 00:00:00`（左闭右开，即 `12.25`–`12.31` 共 7 个自然日）。
- **代码默认值（`server/winter/festival.mjs`）**：
  - `start`: `2026-12-24T16:00:00.000Z`
  - `end`: `2026-12-31T16:00:00.000Z`
  - `enabled`: `false`（默认关闭，需后台手动启用并确认）
  - `theme`: `'auto'`（`auto` 跟随活动时间窗 / `pearl` 常开 / `daily` 常开日常青绿）
  - `fx`: `false`（跨年透明冰晶星光特效，仅 `active && fx` 时显示）
- **常驻商店独立运行**：商品上架 `startsAt` / `endsAt`（左闭右开）独立于庆典总开关运行（注：当前前端入口随 `active` 隐藏，需补齐独立入口）。

## 2. 已实现核心规则（`server/winter/`）

1. **权限门槛**：所有写入及个人资产查询均要求已登录且已认证岛民（`membership.requireVerified(userId)`）。
2. **许愿树**：
   - 每位已认证岛民限挂 1 条愿望（1–100 字），默认进入 `pending` 待审；审核通过（`approved`）后匿名展示最新 30 条；被驳回（`rejected`）后允许重写并重新提交。
   - 成长阶段 1–4（幼苗 / 展枝 / 挂愿 / 繁星），默认按审核通过数门槛 `[0, 10, 30, 60]` 自动计算，后台可手动锁定阶段 `1–4`。
3. **七日签到（冬日登岛护照）**：
   - 默认 7 日奖励：`[100, 50, 50, 50, 50, 50, 150]` 金币 + `[0, 1, 0, 1, 0, 1, 0]` 扭蛋券（合计 500 金币 + 3 券），后台可按自然日修改（最长 31 天）。
   - 与原有每日签到 `checkins` 共用当日记录；若当日已领取普通签到金币（`'签到 '+day`），冬日签到仅补发差额 `max(0, r.coins - paid)`，不重复发币。
   - 庆典激活期间调用 `POST /api/checkin` 会自动走 `winterFestival.stamp`，同时满足岛民事务所「每日登岛」委托证据。
4. **冬日扭蛋机**：
   - 当前实现为单抽：每次消耗 1 张永久扭蛋券（`winter_ticket_ledger`，`delta = -1`），按后台已发布奖池权重（整数之和必须严格等于 `10000` 即 `100.00%`）由服务端 `crypto.randomInt(10000)` 抽取，同事务写入 `winter_rolls`、`winter_inventory`、`winter_movements`。
   - 强制校验 `requestId` 幂等与配置 `revision` 一致；空奖池自动暂停。
5. **周边商店**：
   - 先调用 `POST /api/winter/shop/quote` 获取带快照哈希的 `quoteId`，前端二次确认后再调用 `POST /api/winter/shop/buy`（携带 `requestId`）。
   - 价格按整数 `0.1` 金币（`priceTenths`）保存并从原 `ledger` 原子扣减；强制校验总库存（`sold + qty <= stock`）、每人限购（`perUserLimit`）、上架时间窗及商品 `shop` 渠道。
   - 同一 `requestId` 重试返回原订单快照；改参复用同一 `requestId` 返回 HTTP 409 冲突。

## 3. `SPEC.md` 规划中尚未实现、待运营裁定的规则

以下规则仅在历史设计稿 `docs/winter-2026/SPEC.md`（位于 `codex/winter-commerce-backend-20261215`）中规划，**尚未在当前代码落地**，需用户明确 12/25 是否必做：
- 扭蛋十连抽、50/500 金币抽与券+金币混付（优先扣券）
- 首抽保 SR、10 抽保 SR、50 抽保 SSR 保底计数
- 重复周边按稀有度回收金币（N=5/R=10/SR=20/SSR=50/UR=100）及最后一件默认锁定
- 七日签到「2 次免费补签」、每日额外物品/礼盒奖励、累计 3/5/7 天里程碑奖励
- 管理员后台或岛民信箱发放扭蛋券

## 4. 现行冬日 API 一览（仅 `ENABLE_WINTER_COMMERCE=1` 启用）

- **公开/岛民接口**：`GET /api/winter/festival`、`POST /api/winter/wish`、`GET /api/winter/passport`、`POST /api/winter/stamp`、`POST /api/winter/roll`、`GET /api/winter/catalog`、`GET /api/winter/shop/offers`、`POST /api/winter/shop/quote`、`POST /api/winter/shop/buy`、`GET /api/winter/inventory`、`GET /api/winter/tickets`、`GET /api/winter/orders`
- **管理员接口**：`GET /api/admin/winter/status`、`GET|POST /api/admin/winter/festival`、`POST /api/admin/winter/review`、`GET /api/admin/winter/wishes`、`GET /api/admin/winter/records`、`GET /api/admin/winter/catalog`、`POST /api/admin/winter/products/{draft,publish}`、`POST /api/admin/winter/offers/{draft,publish}`
