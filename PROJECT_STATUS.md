# PROJECT_STATUS.md — 2026 冬日庆典真实开发进度

- **最后核验时间**：2026-12-23
- **活动目标开放日**：2026-12-25（活动周期 2026-12-25 至 2026-12-31，北京时间）
- **当前冲刺分支**：`antigravity/winter-sprint-20261223`（基于 `origin/codex/winter-pearl-20261222` `0e5de0f`，未合并 `main`、未触碰生产）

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
| **全站桌面 & 手机实测** | **双端通过** | 全站冬日页 + 周边商店贝母换色 + 3D 主岛导览 + 岛民工坊自由编辑器桌面（1440×900）与手机（390×844）实测通过；全部 20 项 Node 回归测试与 `backup-restore.py` 全绿。 |
