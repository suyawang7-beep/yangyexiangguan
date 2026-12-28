# 岛民 OC 周边商店 · 三套目录隔离交付（DSH · 2026-12-28）

- **独立分支**：`dsh/oc-shop-catalog-20261228`
- **开发基线 / 生产版本**：`69517dbd6be55e35b309b0bc1ad588e8f4bd8e3d`（生产 `x-buzhi-revision` 与 `/health` 网关头同时确认）
- **工作区**：`C:/Users/A/Documents/deepseek-harness/default-workspace/dsh-oc-shop`（独立 git worktree，不改动其他助手的未提交文件）
- **状态**：已完成代码、迁移兼容、测试、截图与交接文档；**未合并 `main`、未连接生产、未修改生产数据库、未部署**。等待 GPT 审查合并，并由运营者授权后再上线。
- **说明**：反重力正在维护的福祸相依代抽、发奖、场次逻辑未改写；本次只在其发布/发放边界加入必要的目录隔离快照与兼容兜底。

## 一、一句话结论

沿用现有 `winter_products` 作为**物品/美术主档**，把商店上架信息（名称、简介、OC、分类、限定标记、售价、库存、限购、上架时间、兑换须知、发布状态）明确收口到商店自己的 `winter_offers` 快照中；常规扭蛋仍使用 `winter_settings.pool`；福祸相依仍使用 `live_gacha_sessions.config.pool`。三套目录必须由运营者分别显式加入，互不自动上架，库存、概率、发布状态互不影响。

## 二、目录与数据关系

| 系统 | 目录/上架载体 | 独立字段 | 与旧数据的关系 |
|---|---|---|---|
| 岛民 OC 周边商店 | `winter_offers.draft/published` 的 `item` 快照 | 名称、简介、OC、周边类型、限定/常驻、展示图、实物/虚拟、金币售价、库存、限购、上下架时间、兑换须知、发布状态 | 保留全部旧 offer、`sold`、订单、流水；服务启动时将旧 offer 的 `item` 一次性从主档回填 |
| 雪啾冬日常规扭蛋屋 | `winter_products`（已发布的奖品主档）+ `winter_settings.pool` | 奖池权重、每项库存上限、展示摆件、奖池草稿/发布版本、稀有度与奖品主档 | 旧主档、已抽数量、永久扭蛋券与每日免费抽规则均不变 |
| 福祸相依扭蛋机 | `live_gacha_sessions.config.pool` | 场次额度、奖品类型/名称/库存/权重、发放快照、整蛊/实体/虚拟处理 | 保留其原有代抽、场次、发奖代码；新发布场次增加 `grant` 快照，旧场次保持原样并按主档兼容兜底 |

- 三套系统可以引用同一张 `/assets/souvenirs/*` 受管美术素材；**不共享**上架状态、售价、商店库存、扭蛋概率或直播场次额度。
- 商店不开放扭蛋券、直播啾币或其他货币兑换；后台新建商店商品也不会把货币类型（`coins`/`jiubi`）放入商店目录。
- `winter_shop_categories` 是本次唯一新增表，用于后台配置周边类型（默认预置徽章/透扇/小卡/钥匙扣/明信片/壁纸/其他周边）。

## 三、主要改动文件

### 服务端
- `server/winter/commerce.mjs`：独立商店目录快照、周边类型管理、OC 校验、旧 offer 回填、商店公共目录读取、原子兑换与订单查询。
- `server/index.mjs`：新增 `/api/winter/shop/catalog`、`/api/admin/winter/shop/categories[/save]`、`/api/admin/winter/catalog/audit`；商店页面服务端首屏注入当前主题类；直播虚拟奖励发放快照接入。
- `server/winter/live-gacha.mjs`：仅在场次发布时记录虚拟奖励发放快照、发放时透传快照；不改代抽、额度、幂等或处理状态逻辑。
- `server/winter/assets.mjs`：注册 5 个 OC 商店可替换美术槽位（见 `ART_SLOTS_FOR_GEMINI.md`）。
- `server/winter/modules.mjs`、`ui-preview/buzhi-nav.js`、`ui-preview/winter-tree.html`、`ui-preview/winter-space.js`、`ui-preview/winter-theme.js`：商店名称统一为「岛民 OC 周边商店」。
- `server/operations.mjs`：运维导出新增 `winterShopCategories`。

### 后台
- `admin/v2/winter-management.js`：重做为 OC 商店目录后台（商品表单、周边类型配置、OC 多选、实时预览、素材上传/替换、草稿/发布、上下架、货架筛选、只读目录体检、订单履约）。
- `admin/v2/festival.js`：标签页名称改为「OC 周边商店」。
- 常规扭蛋后台、直播场次后台未改写业务逻辑。

### 前台
- `ui-preview/winter-shop.html`、`winter-shop.css`、`winter-shop.js`：改名与全新冬日贝母视觉、搜索/OC/类型/价格/限定筛选、OC 多选展示、兑换须知、实时库存与售罄、详情弹窗、购买幂等锁定、桌面粉丝与手机双列布局。
- 背景/货架/店头/空状态全部使用既有可用素材或独立可替换槽位，不生成替代原画；商品图保持原色，无全页滤镜。

### 测试/工具/部署
- `tests/oc-shop-catalog.mjs`：三套目录隔离 HTTP 集成测试（分类、OC 校验、原子兑换、幂等、库存/限购、直播快照等）。
- `tests/oc-shop-legacy-compat.mjs`：旧商品/旧 offer 保留与启动回填兼容测试。
- `tools/audit-oc-shop-catalog.mjs`：只读目录体检 CLI（支持 `--public` 公开接口与 `--db` SQLite 只读）。
- `tools/verify-winter-launch-config.mjs`：上线门禁适配独立商店快照，并将 `winter_shop_categories` 纳入必需表；旧 offer 无快照时继续走旧兼容校验。
- `deploy/tencent/winter-deploy.py`：增量表 allowlist 加入 `winter_shop_categories`，避免正式部署被误判为新增未知表。
- `tests/winter-shop-fulfillment.mjs`、`tests/winter-gacha-pool-admin.mjs`：Windows 下等待服务退出后再清理临时目录，修复既有清理竞态。

## 四、接口新增/变化

| 接口 | 方法 | 说明 |
|---|---|---|
| `/api/winter/shop/catalog` | GET | 公开商店目录（只返回已发布、开放、当前时间内的商品；含周边类型与 `remaining`）。 |
| `/api/admin/winter/shop/categories` | GET | 后台读取全部周边类型。 |
| `/api/admin/winter/shop/categories/save` | POST | 新建/编辑周边类型，带 `expectedRevision`、`confirmed`。 |
| `/api/admin/winter/catalog/audit` | GET | 只读目录体检 / 旧商品待分类清单，不自动改动数据。 |
| `/api/admin/winter/catalog` | GET | 现在同时返回 `categories`；原有 `products`/`offers` 字段保持。 |
| `/api/winter/shop/offers`、`/api/winter/catalog` | GET | 保留旧接口与旧字段，旧流程仍可兼容。 |

商店购买接口仍为 `/api/winter/shop/quote` 与 `/api/winter/shop/buy`，幂等参数、报价校验与原子事务约定未变。

## 五、非目标与边界

- 未切换生产、未发布正式奖池、未导入模板、未修改真实岛民账户/余额/数据库。
- 未改写反重力维护的福祸相依场次、代抽、发奖与任务状态处理逻辑；只新增虚拟发奖快照的兼容字段。
- 未自动重分类生产旧物品；生产公开体检见 `LEGACY_CATALOG_AUDIT.md`。
- 未生成 Gemini 后续美术；只登记可替换槽位并提供现有素材兜底。

## 六、交付物索引

- `docs/oc-shop-20261228/MIGRATION_AND_ROLLBACK.md`
- `docs/oc-shop-20261228/LEGACY_CATALOG_AUDIT.md`
- `docs/oc-shop-20261228/TEST_RESULTS_AND_SCREENSHOTS.md`
- `docs/oc-shop-20261228/ART_SLOTS_FOR_GEMINI.md`
- `deliverables/oc-shop-20261228/`：实际上线前台/后台截图、E2E 报告、生产公开目录审计 JSON
- 根目录 `PROJECT_STATUS.md`、`HANDOFF.md`、`ASSET_INDEX.md` 已追加本批记录
