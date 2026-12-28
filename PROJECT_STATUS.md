# PROJECT_STATUS.md — 2026 冬日庆典真实开发进度

- **最后核验时间**：2026-12-23
- **活动目标开放日**：2026-12-25（活动周期 2026-12-25 至 2026-12-31，北京时间）
- **当前冲刺分支**：`antigravity/winter-sprint-20261223`（基于 `origin/codex/winter-pearl-20261222` `0e5de0f`，未合并 `main`、未触碰生产）
- **2026-12-28 DSH 独立分支**：`dsh/oc-shop-catalog-20261228`（基于生产 revision `69517db`，未合并 `main`、未部署）
- **2026-12-28 DSH 交付**：岛民 OC 周边商店升级 + 常规扭蛋 / 福祸相依 / OC 商店三套目录隔离；详见 [docs/oc-shop-20261228/README.md](docs/oc-shop-20261228/README.md)
- **2026-12-28 DSH 福祸相依 V2.0**：独立分支 `codex/fortune-gacha-v2-20261228`；71 款最终奖池、增量导入、全局库存/事务/幂等、售罄 8:5 权重、后台与直播操作台、Gemini V2 素材（48 奖品 + 11 FX，原有 7 款，缺失 16 款）、定稿 fate-show 开奖演出（四类 fx、五档粒子、3160ms 音效、十连排队、手机端）、测试与 10 张截图；详见 [HANDOFF.md](HANDOFF.md) 与 [docs/fortune-gacha-v2/PROBABILITY_AND_STOCK_REPORT.md](docs/fortune-gacha-v2/PROBABILITY_AND_STOCK_REPORT.md)。**未合并、未部署、未改生产库。**

## 2026-12-28 福祸相依 V2.0（独立分支 `codex/fortune-gacha-v2-20261228`）

- 最终奖池：71 款启用、2 款历史停用；权重 10000 / 100%；5 分类与稀有度均由单款明细重算。
- 20 款历史有效奖品保留历史 ID/中奖/兑现/剩余库存，51 款新增；新增 5 张纯增量 `fortune_gacha_*` 表。
- 服务端：V2 场次发布、全局库存原子扣减、幂等重放、权限、单用户限制、售罄 8:5 权重转入基础金币奖励、全部耗尽拒绝且不扣额度、预览只读隔离、特殊道具权益与金币/啾币独立记账、按场次独立权重快照。
- 后台/操作台：正式奖池导入/库存/素材替换、逐款编辑（稀有度/发放方式/特效类型/实际奖励内容/描述/限制/启停）、权重批量保存、从 71 款奖池新建场次、按场次独立调整权重、中奖记录与人工兑现、实际概率展示、排练只读预览、揭晓卡稀有度徽标/分类/实际奖励内容。
- 素材/演出：Gemini V2 59/59 核对（1024×1024 RGBA、四角透明），48 奖品图 + 11 FX 转 WebP 接入，原有 7 款复用，缺失 16 款；接定稿 `fate-show.html` + `fate-stage.js`，四类 fx 自动匹配、稀有度粒子 10/16/26/36/46、3.16s 开壳、揭晓文案/真实图/脱敏昵称、单抽/十连排队（sec=8/4）、跳过动画、保留音效开关、手机端 390 宽。
- 测试：配置 2/2、V2 模块 8/8、V2 HTTP 1/1、历史直播十连 1/1、冬日/OC 商店/常规扭蛋相关回归全量 26/26；浏览器验收 8/8 + 开奖演出全流程实测 57/57，截图 10 张。
- 生产库只读备份与临时副本最终演练完成（66 素材、权重 10000、历史表 0 变化）；生产历史表未改动；正式部署等待确认。库存默认假设见 HANDOFF。
- 测试详情：[docs/fortune-gacha-v2/TEST_RESULTS_AND_SCREENSHOTS.md](docs/fortune-gacha-v2/TEST_RESULTS_AND_SCREENSHOTS.md)。

## 2026-12-28 DSH 交付（独立分支 `dsh/oc-shop-catalog-20261228`）

- **三套目录隔离**：商店上架/发布状态独立为 `winter_offers` 的 `item` 快照；常规扭蛋继续使用已发布奖品主档 + `winter_settings.pool`；福祸相依继续使用 `live_gacha_sessions.config.pool`。新增商店商品不会自动进入扭蛋/直播，新增扭蛋/直播奖品不会自动上架商店；三套目录的库存、上下架、概率与场次额度互不影响。
- **OC 商店升级**：支持真实 OC 多选关联（可留空）、后台配置周边类型、限定/常驻、价格区间、搜索、筛选、实物/虚拟、金币售价、库存、限购、上架时间、兑换须知、草稿/上架/下架、素材上传与实时预览。前台完成冬日贝母整体视觉升级，手机端双列、无横向溢出。
- **数据兼容**：不删除/重建旧表，不改动旧商品 ID、订单、库存、收藏或历史账本。新增 `winter_shop_categories` 表；旧 offer 的 `item` 快照在服务启动时事务内一次性回填；直播新场次虚拟奖励增加发放快照，旧场次兼容兜底，反重力的代抽/场次/发奖逻辑未改写。
- **测试**：`tests/oc-shop-catalog.mjs` 1/1 PASS、`tests/oc-shop-legacy-compat.mjs` 1/1 PASS；相关既有回归 12/12 PASS；浏览器 E2E 23/23 检查通过、0 控制台错误、0 页面异常。全量 Node 32 项中 30 项通过，2 项 Linux 部署演练在当前 Windows 主机因无 symlink/Python 权限无法执行（与本改动无关）。
- **生产旧目录体检**：生产公开数据 16 个物品主档全部仅标记 `gacha`，商店 offer 为 0；无归属歧义商品。3 个扭蛋主档需运营者人工确认（已停用仍在池中 1 个、已发布但不在池中 2 个），本次未自动修改。详见 [docs/oc-shop-20261228/LEGACY_CATALOG_AUDIT.md](docs/oc-shop-20261228/LEGACY_CATALOG_AUDIT.md)。
- **视觉与美术**：使用既有 `winter-space-desk.webp` 与贝母渐变兜底；登记 5 个可替换新槽位（桌面/手机背景、店头、货架、空状态），清单见 [docs/oc-shop-20261228/ART_SLOTS_FOR_GEMINI.md](docs/oc-shop-20261228/ART_SLOTS_FOR_GEMINI.md)。
- **交付证据**：6 张实际运行截图、E2E 报告与生产公开目录 JSON 位于 `deliverables/oc-shop-20261228/`；测试结果见 [docs/oc-shop-20261228/TEST_RESULTS_AND_SCREENSHOTS.md](docs/oc-shop-20261228/TEST_RESULTS_AND_SCREENSHOTS.md)。

## P0 模块完成状态（12/25 上线必保）

| 模块 | 状态 | 已完成与实测详情 | 剩余上线前置项 |
|---|---|---|---|
| **最新经济规则（200 金币 + 8 券 & 每日免费扭蛋 + 活动后常驻用券）** | **代码与全量测试通过** | `server/winter/festival.mjs` 更新默认七日签到为 **200 金币 + 8 券**（`20+3 / 30 / 20+2 / 30 / 30 / 30 / 40+3`）；新增 `winter_free_rolls(user_id, day)` 表实现 12.25–12.31 每日免费扭蛋 1 次、额外抽消耗 1 券，活动结束后自动取消免费抽并保持扭蛋机常驻用券开放；同步补齐 `operations.mjs` 11 表导出、`maintenance.mjs` 外键级联、`index.mjs` 活跃账号保护与前后台文案。 | 无代码遗留 |
| **正式商品与奖池配置模板（测试环境验收）** | **模板沙箱 `GO` 验收通过** | 整理 [docs/winter-2026/official-catalog-template.json](file:///home/antigravity/suyawang7-beep/yangyexiangguan-winter/docs/winter-2026/official-catalog-template.json)（13 款正式结构商品：9 款扭蛋摆件 1:1 绑定 + 4 大商店品类，权重总和 10000，默认 `homeMode: 'pearl'`）及验收器 [tools/validate-winter-template.mjs](file:///home/antigravity/suyawang7-beep/yangyexiangguan-winter/tools/validate-winter-template.mjs)，在隔离测试库走通真实上传→发布→配置→门禁 **`verdict: "GO"`**。 | **待运营确认最终定价、库存、概率与实图 WebP** 后录入正式环境 |
| **超时/丢响应幂等重放加固** | **实测通过** | `winter-gacha.js`、`winter-shop.js`、`winter-theme.js` 在扣券/扣币前锁定原 `requestId` 与完整原参数；`tests/winter-dropped-response.mjs` 验证每日免费抽、付费券抽与商店兑换三类“提交成功但响应丢失”场景均 100% 幂等恢复、零双扣。 | 无代码遗留 |
| **腾讯云发布、备份与隔离恢复演练** | **实测通过** | 补齐 `deploy/tencent/` 全部发布/备份/恢复/巡检/验收脚本与 `tools/prepare-release.mjs`；`tests/winter-deploy-backup-drill.mjs` 隔离演练 11 张 `winter_*` 增量建表与回滚，原有业务表行与金币总额 100% 零变化。 | 等待最终验收通过后另行确认生产维护窗口 |
| **上线只读门禁 (`verify-winter-launch-config.mjs`)** | **实测通过** | 自动核验 11 张表、200 金币 + 8 券规则、零测试/占位商品、有效商店/奖池库存与摆件绑定、实图文件存在，并在缺少无字日/夜底图时阻断 `homeMode='tree'`（强制保留 `pearl` 回滚方案）。 | 上线前在生产库运行取得 `GO` |
| **首页星愿之树 + `pearl` 回滚保障** | **双端完整原画接入与门禁 `GO` 验收通过** | 已接入桌面 16:9（`1672×941`）与手机 9:16（`1080×1920`）像素级对齐无字日/夜底图、4 款透明摇曳愿签（支持后台 `decor/winter-tree-tag.webp` 热覆盖）、4 帧围巾肥啾待机与点击气泡互动；桌面与手机日/夜实拍 0 报错通过，上线门禁 `homeMode='tree'` 已验证取得 **`GO`**，同时保留后台一键切回 `pearl` 应急回滚能力。 | 无代码/素材遗留；上线时在后台按需切换 `homeMode='tree'` 即可 |

## P1 模块完成状态

| 模块 | 状态 | 说明 |
|---|---|---|
| **岛民事务所（`/office.html`）与个人空间（`/resident.html`）** | **已完成冬日视觉升级与双端验收** | 保留原 URL、原有委托逻辑与常驻资产；个人中心同步展示扭蛋券余额与「今日免费扭蛋可用」提示；切回 `日常青绿` 可秒级回滚。 |
| **3D 登岛导览（`/guide.html` + `/guide3d/`）** | **已完成接入、双端实测与回归验证** | 保留原 3D 主岛模型（`archipelago_v2.glb` 6.5 MB）与镜头/点击交互，资源独立存放 `/guide3d/`，映射主岛全部 59 栋可点击建筑至真实站点入口，补齐返回首页、复位视角、省电画质/自动降级与轻量平面备用导览；原版导览保留在 `/guide-legacy.html` 并支持 `GUIDE_MODE=legacy` 瞬时回滚；`prepare-release.mjs` 已放行 `ui-preview/guide3d/data/islands.json`。 |
| **岛民工坊自由创作升级（`/studio/`）** | **已完成双端实测与验收** | 升级为冬日贝母三栏桌面 + 手机画布优先底部抽屉编辑器；接入 8 大分类真实透明素材库与 8 项后台可替换槽位（`decor/studio-*.webp`）；默认空白自由画布，保留 5 项刀模预设与自定义宽高/横竖切换/透明背景、画布直接拖拽/四角缩放/旋转控制柄、OC 授权确认与旧草稿/旧工程完全兼容；实测导出 `1600×900` 与 `1200×1200` RGBA PNG 及 SVG 精确无拉伸。 |
| **全站桌面 & 手机实测** | **双端通过** | 全站冬日页 + 周边商店贝母换色 + 3D 主岛导览 + 岛民工坊自由编辑器 + 12/25 整合验收（模块门禁、旧融卡下线、海风委托簿、生日文案清理）桌面与手机实测通过；全部 **21 项** Node 回归测试与 `backup-restore.py` 全绿。 |

## 2026-12-25 最终上线整合交付（分支 `antigravity/winter-sprint-20261223`）

1. **统一「模块开放管理」（`server/winter/modules.mjs` + `/admin/v2/` →「模块开放管理」）**：
   - 支持 **立即开放 / 暂未开放 / 北京时间定时开放**，保存后无需重新部署立即生效。
   - 12 月 25 日默认开放：星愿之树首页（`winter_tree`）、雪啾冬日扭蛋屋（`winter_gacha`）、岛民事务所（`office`）、个人中心（`resident`）、七日签到护照（`winter_checkin`）及登录/注册/通行证。
   - 默认暂未开放：**周边商店（`winter_shop`）**、**岛民工坊（`studio`）**；全站入口、3D 导览、探索菜单与个人中心统一显示「即将开放」，并拦截直达 URL（403）与相关业务写接口，原有作品、订单、库存与历史记录完整保留。
2. **旧融卡玩法正式下线（历史归档只读保留）**：
   - 关闭 `/fusion.html`（410 归档页）、拦截 `POST /api/fuse`（410）与信箱融卡次数寄送（410），清理前后台过期融卡入口与奖励文案；历史 `card_fusions` 记录与卡片库存 100% 保留，后台「融卡历史归档」保持只读可查。
3. **岛民事务所 · 海风委托簿升级（`server/commissions.mjs` + `server/special-commissions.mjs` + `/admin/v2/` →「海风委托簿」）**：
   - 第一批默认开放：**岛民默契试炼**（每日 ≥3 题 → 5 金币）、**岛屿观察日记**（每周 30–2000 字防重 → 1 张永久扭蛋券）、**岛主特别委托**（限时自定义标题/描述/门槛/审核/1–2 张扭蛋券或金币组合）。
   - 第二批预留默认关闭（后台可独立启停）：**海风问候**（每日 5 金币）、**岛民创作**（每周审核 → 2 券）、**海岛探索**（每周 1 券，未接入服务端验证前严格禁止领取）。
   - 全部奖励原子写入原金币账本（`ledger`）与永久扭蛋券账本（`winter_ticket_ledger`），不创建第二套货币体系。
4. **全站清理过期生日庆典文案（保护历史资产）**：
   - 清理 `app.js`、`collection.html`、`passport.html`、`passport-ticket.js`、`effects.js`、`message-board.js`、`pencil-case.js`、`weather/index.html`、`server/index.mjs`、`server/quiz.mjs`、`admin/` 中的常驻生日庆典措辞，确立菜菜与吱吱共同岛主叙事；历史纪念卡、旧通行证与归档记录原样保留。
5. **永久扭蛋券素材与星愿之树最终视觉**：
   - 已接入 `decor/gacha-ticket-full.webp` 与 `decor/gacha-ticket-icon.webp`（后台可热替换、SVG 自动回退），保留最新无树底图星尘成树动画与 `pearl` 应急回滚。


### 2026-12-27 星愿之树双星有声开场候选
- 基于正式站 `/health` 返回版本 `370a2a49106a0d937bda430cc3d66411ae83b56a`，独立分支 `codex/winter-home-dualstar-20261227`。未触碰生产数据库或运营配置。
- 保留独立手机原画、无树背景、原有树枝生长路径与真实 API；替换雪花开场为冰蓝/淡粉双星，约 6.8 秒；有声或静音开启、可跳过、重播、关闭动效；四个 MP3 独立静态路由；原图坐标统一下移，中央水面低幅折射与低性能降级；贝母主页导航和控件减重。
- 五套冬日测试 10/10 通过；稀疏工作区缺失的 7 张公开原画仅用于测试，不提交与覆盖线上素材；本地 Chromium 1440×900、390×844 交互验收通过，MP3 GET 返回 200 audio/mpeg。实际设备听感及腾讯云发布尚未验证。
