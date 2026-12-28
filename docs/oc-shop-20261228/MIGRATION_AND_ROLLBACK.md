# 数据迁移与回滚说明（2026-12-28）

## 1. 变更概览

本次**没有删除或重建**任何既有表、商品、订单、库存、收藏、账本或历史记录，也没有更改用户/余额数据。

### 1.1 新增表

```sql
CREATE TABLE IF NOT EXISTS winter_shop_categories(
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);
```

- 周边类型由后台配置，默认插入：徽章、透扇、小卡、钥匙扣、明信片、壁纸、其他周边。
- 该表仅在 `ENABLE_WINTER_COMMERCE=1` 时由 `createCommerce()` 创建，不引用 `users(id)`，不涉及用户级数据清理。
- 已同步登记到运维导出（`server/operations.mjs`）和腾讯云增量部署表 allowlist（`deploy/tencent/winter-deploy.py`）。

### 1.2 既有表内 JSON 的兼容扩展

- `winter_offers.draft` / `winter_offers.published`：新增可选字段 `item`。
  - 内容：名称、简介、周边类型、OC 数组、商品类型、实物/虚拟、补签数量、稀有度、系列、限定/常驻、限定说明、兑换须知、排序、展示图等。
  - 旧 offer 没有 `item` 时，发布仍可从物品主档推导；服务启动时的 `backfillOfferItems()` 会在一个事务内为旧 offer 补一次快照，写入 `admin_audit` 的 `winter.offer.backfill`，**不改变商品 ID、offer ID、sold 计数、订单或库存**。
  - `item` 缺失的 legacy 商品在商店目录中显示为「待分类」，不会捏造 OC。
- `live_gacha_sessions.config.pool[]`：新发布场次的虚拟奖励新增可选 `grant` 快照（类型、发放数量、名称）。
  - 这是为了避免商店/主档停用后影响已发布直播场次；旧场次没有 `grant` 时继续按主档兼容兜底。
  - 未改动 `live_gacha_draws`、场次额度、代抽、幂等与处理状态。

### 1.3 新商店商品的主档行为

创建新商店商品时，若不存在对应物品主档，会自动新建一条 **未发布** 的 `winter_products` 主档（`published = NULL`，`channels = ['shop']`），只用于素材/ID 关联和后续兼容。它：

- 不会进入常规扭蛋目录（`catalog()` 只返回已发布主档）；
- 不会自动进入常规扭蛋奖池；
- 不会自动进入直播场次；
- 不会改变已有主档的 `published`、`channels` 或 `disabled`。

商店商品的公开显示只读取 `winter_offers.published.item`，不再依赖主档的发布/停用/渠道状态。

## 2. 迁移步骤（由 GPT/运维执行）

1. 按现有流程备份生产数据库并完成离线恢复验证。
2. 部署本次代码版本；确保 `ENABLE_WINTER_COMMERCE=1`。
3. 服务首次启动时自动执行：
   - 创建 `winter_shop_categories`；
   - 为缺少 `item` 的旧 offer 执行一次性回填。
4. 运行只读门禁：
   ```bash
   node tools/verify-winter-launch-config.mjs --db <生产库副本> --assets <素材目录> --require-enabled
   ```
   本次门禁已适配独立商店快照；`winter_shop_categories` 为必需表。
5. 在 `/admin/v2/` →「冬日庆典管理」→「OC 周边商店」核对商品、分类、OC 与订单；上线初期若继续关闭 `winter_shop` 模块，空商店不会阻断门禁。
6. 由运营者确认后再开放 `winter_shop` 模块。本次分支不自动开启商店。

### 2.1 回滚代码

- 回退到 `69517db` 或部署前 revision 即可。
- 旧代码会忽略 `winter_offers.*.item` 字段和 `winter_shop_categories` 表；旧商店/订单/库存/流水保持原样。
- **注意**：新流程创建的商店商品，其主档是未发布的；回滚到旧代码后，旧商店逻辑不会显示这些商品，直到手动在旧后台/物品主档发布。这是旧代码的兼容限制，不会损坏数据。
- 旧代码不会识别新发布的直播场次 `grant` 快照，但旧代码对虚拟奖励按主档兜底，且场次/抽奖记录未被修改。

### 2.2 回滚数据库结构（可选）

- 保留 `winter_shop_categories` 表没有运行时副作用，推荐回滚代码时保留该表。
- 仅在确认已回滚代码且不再使用后，才可按备份流程删除该表；本次不提供自动删表。
- **不要**通过删除商品、订单、库存或重写 `winter_products` 来回滚本次改动。
- 回滚不会删除已产生的订单；若测试数据进入生产，应由运维按既有备份/清理流程处理，不在本次自动迁移中处理。

## 3. 不变式核对

| 数据 | 本次处理 | 结论 |
|---|---|---|
| `winter_products` 旧主档 | 不删除、不改写；商店新商品按需新增未发布主档 | 保留 |
| `winter_offers` 旧 ID / `sold` | 只补 `item` 快照，不改 ID/库存/已售 | 保留 |
| `winter_orders` | 不迁移、不重写；旧查询与后台履约继续可用 | 保留 |
| `winter_inventory` / `winter_movements` | 不迁移；新兑换沿用同一事务写入 | 保留 |
| `ledger` 金币账本 | 不迁移；商店仍走现有 `debit` 账单 | 保留 |
| `winter_rolls` / 每日免费抽 / 扭蛋券 | 不改规则；仅复核目录隔离 | 保留 |
| `live_gacha_draws` / 场次 | 不删除、不改写；仅新场次增加发放快照 | 保留 |
| 收藏品、OC、称号、头像框 | 不迁移；新商店虚拟发放沿用既有库存/权益机制 | 保留 |

## 4. 回滚验证建议

回滚前在生产库副本上核对以下行数/总额与备份一致：

- `users`、`ledger` 总额、`winter_orders`、`winter_inventory`、`winter_rolls`、`live_gacha_draws`；
- `winter_products` 与 `winter_offers` 的所有旧 ID；
- `admin_audit` 中是否存在 `winter.offer.backfill` 记录（用于确认迁移已执行）。
