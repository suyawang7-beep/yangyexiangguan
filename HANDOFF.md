## 2026-12-28 福祸相依 V2.0 最终 71 款奖池（DSH 独立分支 · 待正式部署确认）

### 1. 基线、边界与状态

- 分支：`codex/fortune-gacha-v2-20261228`；独立 worktree：`C:/Users/A/Documents/deepseek-harness/default-workspace/work/fortune-gacha-v2`，基于 `677fa48`。
- **未合并 `main`、未部署正式服务器、未修改生产数据库。** 生产库只读在线备份与临时副本演练已完成。
- 运营方 2026-12-28 最终 71 款单款明细已作为唯一奖池来源；早前 7 分类统计图表与本次明细不一致，未采用，详见 [docs/fortune-gacha-v2/PROBABILITY_AND_STOCK_REPORT.md](docs/fortune-gacha-v2/PROBABILITY_AND_STOCK_REPORT.md)。

### 2. 最终奖池

- 71 款启用，权重合计 10000（100%）；2 款历史停用但不删除：不吱岛原产空气、再来一蛋。
- 分类（按单款明细重算）：虚拟奖励及特殊权益 20 款 36.5%、实体及福利奖励 10 款 6.9%、无厘头及整蛊奖励 20 款 28.2%、整活任务及惩罚 19 款 25.9%、命运特殊道具 2 款 2.5%。
- 稀有度（按单款明细重算）：N 13 款 41.3%、R 16 款 27.5%、SR 20 款 19.1%、SSR 15 款 9.2%、UR 7 款 2.9%。
- 20 款历史有效奖品保留历史 ID、中奖记录、未兑现奖励与已发放权益；51 款为新增。历史 11 款首场 ID 已在导入时按名称合并，不生成重复主档。
- 库存口径：历史 20 款保留最近一次真实场次 `3357ed0c` 的剩余库存（22 个历史名称全部与配置比对通过）；068/069 按指令库存 2；其余新增款因最终表未附库存按保守默认 2；基础金币奖励 001/002 各 100，用于承接售罄权重；后台可逐款修改。

### 3. 核心实现

- 新增纯增量表：`fortune_gacha_prizes`、`fortune_gacha_assets`、`fortune_gacha_settings`、`fortune_gacha_ledger`、`fortune_gacha_entitlements`。未改写 `live_gacha_*`、`winter_*` 历史表。
- 服务端从 V2 主档发布场次；全局库存原子扣减；权重 10000 校验；售罄权重按 8:5 转入基础金币奖励，接收方售罄时回退到其他可抽奖品；全部耗尽时拒绝抽取且不扣场次额度。
- 十连/单抽与幂等重放沿用同一事务；权限校验、单用户中奖限制、真实有效概率展示、金币/啾币独立记账、特殊道具权益独立登记、预览试抽只读隔离。
- 后台：正式奖池导入/校验/库存/权重管理/下载、逐款编辑（稀有度/发放方式/特效类型/实际奖励内容/描述/限制/启停）、逐款素材上传替换、从奖池新建场次、按场次独立调整权重快照、历史场次管理、中奖记录与人工兑现、独立记账与特殊道具权益。
- 直播操作台/独立播报窗口：已接入定稿开奖演出 `fate-show.html` + `fate-stage.js`（独立文件名，旧 `stage.js` 保留作回滚）；四种 fx 按分类自动匹配（fortune/absurd/trick/destiny，后台 `effectType` 可覆盖）；稀有度粒子 N/R/SR/SSR/UR = 10/16/26/36/46；3.16 秒开壳；揭晓文案、真实奖品图、脱敏昵称、demo；十连由操作台排队（单抽 sec=8、十连 sec=4）；保留静音/音量；新增“跳过动画”；手机端 `screen.html` 适配已验证。排练仍为服务端只读 preview，不扣额度、不扣库存、不写正式记录。
- 素材：Gemini V2 交付 59/59 张核对（1024×1024 RGBA、四角透明），仓库内转 WebP q92（107.3MB → 9.7MB）；**48 款奖品图 + 11 款 FX/边框已接入**，原有 7 款继续复用，剩余 16 款缺失（001/002/003/027/034/037/049/051/052/053/057/059/060/061/063/065）。映射清单 `docs/fortune-gacha-v2/GEMINI_ART_MAP.json`；后台可逐款配置图片、揭晓文案、特效类型。

### 4. 数据保护与迁移

- 迁移/回滚方案：[docs/fortune-gacha-v2/MIGRATION_AND_ROLLBACK.md](docs/fortune-gacha-v2/MIGRATION_AND_ROLLBACK.md)。
- 配置：`fortune_gacha_v2_prizes.json`；报告：`docs/fortune-gacha-v2/PROBABILITY_AND_STOCK_REPORT.md`；素材索引：`FORTUNE_GACHA_V2_ASSET_INDEX.md`。
- 正式导入工具默认只演练，只有 `--apply --approved` 才写入目标库；写入前自动生成一致性备份并比对历史表行数。
- 生产备份（本地、未提交 Git）：`work/backups/fortune-v2/island-20261228-182500.sqlite`，SHA-256 `EB43D8B3D7E687A1BDB1A95F9CB40D1401007EE0D93C9B1E094EA09D2E83DC0D`。

### 5. 测试与证据

- 最终配置：2/2 PASS；V2 模块：8/8 PASS；V2 HTTP：1/1 PASS；历史直播十连：1/1 PASS；冬日/OC 商店/常规扭蛋相关回归全量 26/26 PASS（含串行运行）。
- 浏览器验收（真实隔离服务 + Chrome）：后台/操作台截图流程 8/8 检查通过；**定稿开奖演出全流程实测 57/57 检查通过**（操作台 UI 实际抽奖 + 独立播报窗口；四种 fx、五档粒子、脱敏昵称、揭晓文案、真实图加载、3160ms 音效、跳过、十连排队、手机端 390 宽）。共 10 张截图位于 `deliverables/fortune-gacha-v2/`。
- 生产备份临时副本最终演练：73 行主档、**66 条素材**、1 条设置；权重 10000、库存 345/332；历史 5 个场次 / 56 条中奖记录 / 47 个用户 / 1020 条金币流水均未变化；22 个历史库存检查全部一致；模拟 332 抽耗尽后第 333 次以 409 停止、场次剩余 168 不变。
- 最终奖池中 001/002 的初始有效概率为 10.346%/5.654%，反映 4 款历史售罄奖品权重已按 8:5 转入。

### 6. 待正式部署确认

- 本分支尚未部署，等待运营方确认。
- 正式导入前请复核库存默认假设（尤其 001/002 各 100、其余新增款各 2）；如需改用原 70 表库存列，可重导配置，已有剩余库存不会被覆盖。
- 完成正式备份与审批后，再执行 `--apply --approved` 或后台导入、发布跨年场次。

---

## 2026-12-28 岛民 OC 周边商店与三套目录隔离（DSH 独立分支 · 交 GPT 审查合并）

### 1. 基线、边界与状态

- 分支：`dsh/oc-shop-catalog-20261228`；基于生产 revision `69517dbd6be55e35b309b0bc1ad588e8f4bd8e3d`（已核对 `/health` 与 `x-buzhi-revision`）。
- 独立 worktree：`C:/Users/A/Documents/deepseek-harness/default-workspace/dsh-oc-shop`。**未合并 `main`、未触碰生产服务器/数据库、未发布正式奖池。**
- 反重力维护的福祸相依代抽、场次、发奖和状态流转逻辑未改写；仅新增必要的目录隔离快照/兼容兜底。新增 `winter_shop_categories` 表并已同步到运维导出和腾讯云部署 allowlist。

### 2. 核心实现

1. **商店独立目录**：`winter_offers.draft/published.item` 保存完整商店快照（名称、简介、周边类型、OC 数组、实物/虚拟、限定/常驻、展示图、兑换须知等）；`quote/buy` 以及前台、后台只依赖该快照，不再跟随 `winter_products` 的 publish/disabled/channels。商店库存/售价/限购/上下架/时间全部独立。旧 offer 启动时事务内回填 `item`，不改 ID/sold/订单。
2. **常规扭蛋**：仍使用已发布奖品主档 + `winter_settings.pool`；新增/编辑商店商品不会写入奖池，新增扭蛋奖品不会生成商店 offer。
3. **福祸相依**：仍使用 `live_gacha_sessions.config.pool`；新发布场次的虚拟奖励写入 `grant` 快照，`roll` 原逻辑未改，仅在发放时透传快照；旧场次按主档兜底。
4. **OC 商店功能**：真实 OC 多选（可留空）、周边类型后台配置、搜索/OC/类型/价格区间/限定筛选、金币兑换、成单幂等、库存/限购防超卖、实物核销与订单查询、草稿/上下架、素材上传/替换/实时预览。
5. **视觉**：冬日贝母主题整体适配（奶油白/冰川蓝/雾霾蓝/淡香芋紫），使用现有 `winter-space-desk.webp` + 渐变兜底，商品图无滤镜；登记 5 个 Gemini 可替换槽位；保留主题切换。

### 3. 测试与证据

- `tests/oc-shop-catalog.mjs`：1/1 PASS；`tests/oc-shop-legacy-compat.mjs`：1/1 PASS。
- 相关既有回归（commerce/commerce-http/safety/dropped-response/gacha-admin/pool-admin/cosmetics/live-gacha-ten）：12/12 PASS。
- 浏览器 E2E（真实隔离服务器 + Chrome）：23/23 检查通过，0 控制台/页面错误；桌面、手机、后台共 6 张截图。
- 全量 Node：32 项中 30 通过；仅 `winter-deploy-backup-drill.mjs` 2 项因当前 Windows 主机没有 symlink 权限（且无 Python）未通过，与本改动无关，需 GPT 在 Linux 环境复核。
- 详细结果与验收项对照：[docs/oc-shop-20261228/TEST_RESULTS_AND_SCREENSHOTS.md](docs/oc-shop-20261228/TEST_RESULTS_AND_SCREENSHOTS.md)

### 4. 生产旧目录体检（公开只读接口，不读真实账户）

- 16 个物品主档全部仅标记 `gacha`；商店上架记录 0 条；无归属歧义商品。
- 3 个物品需运营人工确认（未自动修改）：`gacha-avatar-frame-0g5avfww`（吱菜双生，已停用仍在常规奖池）；`gacha-coins-0888v2z5`（金币，已发布不在池）；`gacha-coins-ztc9i629`（10，已发布不在池）。
- 详见 [docs/oc-shop-20261228/LEGACY_CATALOG_AUDIT.md](docs/oc-shop-20261228/LEGACY_CATALOG_AUDIT.md)；JSON 见 `deliverables/oc-shop-20261228/legacy-catalog-audit.public.json`。

### 5. 交接给 GPT / 运营

- 迁移与回滚：[docs/oc-shop-20261228/MIGRATION_AND_ROLLBACK.md](docs/oc-shop-20261228/MIGRATION_AND_ROLLBACK.md)；本次无破坏性迁移，旧数据保留。
- 美术槽位：[docs/oc-shop-20261228/ART_SLOTS_FOR_GEMINI.md](docs/oc-shop-20261228/ART_SLOTS_FOR_GEMINI.md)。
- 总览与变更文件：[docs/oc-shop-20261228/README.md](docs/oc-shop-20261228/README.md)。
- 上线前由 GPT 复核门禁（已适配独立商店快照，要求 `winter_shop_categories` 表）与 Linux 部署演练；由运营者确认后自行决定是否开放 `winter_shop` 模块；**本分支不自动切换正式服、不发布正式奖池。**

---

## 2026-12-25 最终上线整合交付
- **模块开放管理**：新增 `server/winter/modules.mjs` 与 `admin/v2/modules-management.js`（`/admin/v2/` →「模块开放管理」），支持立即开放、暂未开放、北京时间定时开放，保存后无需重部署即时生效；12/25 默认开放星愿之树首页、雪啾冬日扭蛋屋、岛民事务所、个人中心、七日签到护照及通行证，默认暂未开放周边商店（`winter_shop`）与岛民工坊（`studio`），全站入口、3D 导览、探索菜单与直达 URL/写接口统一拦截，历史作品/订单/库存保留。
- **取消旧融卡玩法**：关闭 `/fusion.html`（410 归档页）、拦截 `POST /api/fuse`（410）与信箱融卡次数寄送（410），后台「融卡历史归档」保留只读查询，历史卡片与融合记录零删除、零扣回。
- **岛民事务所 · 海风委托簿**：升级 `server/commissions.mjs`、`server/special-commissions.mjs`、`ui-preview/commissions.{html,js}` 与 `admin/v2/commission-management.js`，第一批默认开放「岛民默契试炼」（每日 ≥3 题 → 5 金币）、「岛屿观察日记」（每周 30–2000 字防重 → 1 张永久扭蛋券）、「岛主特别委托」（限时自定义审核 → 1–2 张扭蛋券/金币组合）；第二批预留「海风问候」「岛民创作」「海岛探索」（未完成服务端验证禁止领取）默认关闭，后台可独立启停并配置奖励/周期/审核；所有奖励原子写入原 `ledger` 与 `winter_ticket_ledger`。
- **全站清理过期生日文案**：清理常驻页与后台过期生日措辞，确立菜菜与吱吱共同岛主叙事，保留历史纪念卡与归档记录。
- **回归与门禁**：全部 **21/21** Node 测试（含新增 `tests/launch-consolidation.mjs`）、`tests/backup-restore.py` 与 `validate-winter-template.mjs` 沙箱 `GO` 全部通过。

# HANDOFF.md — 跨代理开发交接记录

## 2026-12-23（第八批）· 星愿之树双端完整原画闭环（桌面 16:9 + 手机 9:16 日夜底图、4 款透明愿签、肥啾待机与 `tree` 门禁 `GO`）

### 1. 本批核心交付（分支 `antigravity/winter-sprint-20261223`）
1. **完整 12 张星愿之树原画压制与接入**：
   - 桌面 16:9 无字日/夜底图：`assets/decor/winter-tree-day.webp`（`1672×941`，201 KB）、`assets/decor/winter-tree-night.webp`（`1672×941`，247 KB），像素级对齐且支持后台独立热替换。
   - 手机 9:16 无字日/夜底图：`assets/decor/winter-tree-mobile-day.webp`（`1080×1920`，160 KB）、`assets/decor/winter-tree-mobile-night.webp`（`1080×1920`，220 KB）。
   - 4 款透明摇曳愿签 `ui-preview/assets/winter-tree/tag-{a,b,c,d}.png`（220×440 RGBA）+ 4 帧围巾肥啾待机动画 `feijiu-{a,b,c,d}.png`（360×360 RGBA）。
2. **双端实测与上线门禁闭环**：
   - 以 `homeMode='tree'` 直出首页 `/` 实测桌面（1440×900）与手机（390×844）日/夜 4 套状态，0 控制台报错、愿签精准挂于花枝、肥啾站位落在雪地脚印旁且点击互动气泡正常。
   - `tools/verify-winter-launch-config.mjs` 升级同时识别后台上传目录与随包内置 `assets/`，在 `tests/winter-launch-readiness.mjs` 同时验证无图时阻断 `NO-GO` 与随包完整时 `homeMode='tree'` 取得 **`GO`**；继续保留后台 `homeMode='pearl'` 一键回滚能力。

---

## 2026-12-23（第七批）· 岛民工坊（`/studio/`）自由创作升级、8 分类真实素材库与双端实测验收

### 1. 本批核心交付（分支 `antigravity/winter-sprint-20261223`）
1. **冬日贝母双端布局（不干扰作品本身配色）**：
   - `ui-preview/studio/{index.html,studio.css}`：桌面端三栏（左侧 8 分类素材库、中间大画布、右侧属性/图层/画布，顶栏撤销/重做/作品/导出）；手机端画布优先，底部 5 项工具栏切换 `素材 / 图层 / 文字 / 属性 / 画布` 抽屉，展开时画布自动留空居中不遮挡。
2. **8 大分类真实素材库与后台可替换槽位**：
   - `ui-preview/studio/catalog.js`：接入 `岛民OC`（保留 `/api/oc` 创作授权确认并过滤未上传头像）、`吱菜角色`、`肥啾与岛屿`、`装饰贴纸`、`边框`、`背景`、`文字`（含站酷快乐体/霞鹜文楷/霞鹜漫黑等自托管字体）、`个人上传`（仅存本机 IndexedDB `buzhi.studio.uploads.v1`）。
   - `server/winter/assets.mjs` 新增 8 项工坊专属后台可替换槽位（`decor/studio-*.webp`）；`server/index.mjs` 新增 `/studio/{studio.css,studio.js,catalog.js}` 静态路由并隔离全局雪花叠层。
3. **自由画布、直接控制柄与兼容导出**：
   - `ui-preview/studio/studio.js`：默认空白画布，保留 `p: 0..4` 刀模预设并新增 `p: 5` 自定义像素尺寸/横竖切换/透明背景；选中对象后直接在画布拖拽位移、拉四角缩放、拖顶部旋转；完整保留原 IndexedDB 草稿桶 `buzhi.studio.goods.v1[.userId]` 与旧工程 JSON 兼容；模板与合影排版改为可选弹窗，不限制人物数量与组合。
4. **测试与双端验收**：
   - 新增 `tests/studio-freeform.mjs`（2/2 PASS），全量 `node --test tests/*.mjs` **20/20 PASS**、`python3 tests/backup-restore.py` PASS。
   - 桌面（1440×900）与手机（390×844）完成多 OC、实景背景、贴纸/边框/标题、直接控制柄、图层排序/锁定/撤销、1600×900 & 1200×1200 RGBA PNG/SVG 导出实测，0 控制台报错、0 破图。

---

## 2026-12-23（第六批）· 3D 主岛登岛导览接入、/guide3d/ 独立托管、加载与降级优化、双端实测与全量回归

### 1. 本批核心交付（分支 `antigravity/winter-sprint-20261223`）
1. **3D 主岛资源独立接入 `/guide3d/`（未改模型、未覆写首页、未另起服务）**：
   - 将 Windows 打包的 `buzhi-main-island-part1-model.zip` 与 `buzhi-main-island-part2-project.zip` 反斜杠路径规范为 Linux POSIX 路径，仅拷贝 15 个纯运行文件至 `ui-preview/guide3d/`（剥离未使用的 4.19 MB 高度图缓存与独立开发服务脚本）。
   - `server/index.mjs` 新增 `/guide3d/*` `GET`/`HEAD` 静态路由、路径穿越防护、精确 MIME（`.glb` / `.wasm` / `.jpg` / `.png` / `.js` / `.css` / `.json`）与分层 `Cache-Control`；`tools/prepare-release.mjs` 精确白名单放行 `ui-preview/guide3d/data/islands.json`。
   - 原版 `/guide.html` 完整保留为 `ui-preview/guide-legacy.html`，并支持环境变量 `GUIDE_MODE=legacy` 瞬时回滚。
2. **主岛建筑交互映射与加载/降级优化**：
   - `ui-preview/guide3d/src/landmarks.js`：将主岛 11 处核心地标及全部 59 栋可点击建筑映射至真实站点功能入口（支持按冬日活动开关动态展示 `/winter-gacha.html`、`/winter-checkin.html` 与 `/winter-shop.html` 回退）。
   - `ui-preview/guide3d/src/guide-ui.{js,css}` & `ui-preview/guide.html`：提供液态玻璃顶部控制栏（`← 返回首页`、`↺ 复位视角`、`⚡ 省电画质`、`🗺 平面备用导览`）、6.5 MB 模型下载进度条与秒切平面导览入口、底部 11 地标快捷定位栏、建筑简介与直达浮卡，以及 `?fallback=1` / WebGL 异常自动切换的轻量平面导览。
   - `ui-preview/guide3d/src/main.js`：修复原包绝对路径 `/assets/textures/rock_diffuse.jpg` 兼容问题，加入手机竖屏构图自动后退、双端低帧率自动降级、软件 WebGL 像素预算与空闲帧率节流、后台标签页暂停及 `webglcontextlost` 优雅降级。
3. **测试与双端验收**：
   - 新增 `tests/guide3d.mjs`（2/2 PASS），全量 `node --test tests/*.mjs` **18/18 PASS**、`python3 tests/backup-restore.py` PASS、`validate-winter-template.mjs` 沙箱门禁 **`verdict: "GO"`**。
   - 桌面（1440×900）与手机（390×844）完成加载、拖动旋转、缩放、建筑点击/聚焦、信息卡直达跳转（`/office.html`、`/draw.html`、`/passport.html`）及平面备用导览实测。

---

## 2026-12-23（第五批）· 最新经济规则落地、每日免费扭蛋与活动后常驻用券、官方配置模板沙箱 GO 验收

### 1. 本批核心交付（分支 `antigravity/winter-sprint-20261223`）
1. **最新七日签到规则（200 金币 + 8 扭蛋券）**：
   - `server/winter/festival.mjs` 默认 `rewards` 更新为 `[20+3券, 30+0券, 20+2券, 30+0券, 30+0券, 30+0券, 40+3券]`（总计 200 金币 + 8 券），保留后台逐日可调。
2. **每日免费扭蛋 1 次 + 活动结束后常驻用券抽**：
   - `server/winter/festival.mjs` 新增 `winter_free_rolls(user_id, day, request_id, created_at)` 表（主键 `(user_id, day)` 原子防重）；12.25–12.31 期间每位已认证岛民每日首次扭蛋免费（`free: true`，不扣券），额外抽消耗 1 张永久扭蛋券；2027-01-01 00:00 起自动取消每日免费抽，但只要后台 `enabled = true` 且奖池非空/有库存，扭蛋机保持常驻用券开放。
   - 同步更新 `server/operations.mjs`（11 表导出）、`server/maintenance.mjs`（访客级联清理）、`server/index.mjs`（清理保护）、`ui-preview/winter-gacha.js`、`ui-preview/winter-theme.js`、`admin/v2/festival.js`。
3. **上线只读门禁升级与官方商品/奖池模板沙箱 `GO` 验收**：
   - `tools/verify-winter-launch-config.mjs` 升级至校验 11 张表、200 金币 + 8 券规则，并新增「缺少无字日/夜底图时阻断 `homeMode='tree'`」护栏，保障默认 `pearl` 回滚安全。
   - 新增 `docs/winter-2026/official-catalog-template.json`（13 款正式结构商品 + 4 商店品类 + 9 摆件扭蛋池）与 `tools/validate-winter-template.mjs`，沙箱实测全链路上传/发布/配置并取得门禁 **`verdict: "GO"`**。
   - 保持未合并 `main`、未触碰生产服务器与生产数据库。

---

## 2026-12-23（第四批）· 断连幂等加固、腾讯云部署/恢复演练、上架门禁与双端实机验收

### 1. 本批核心交付（分支 `antigravity/winter-sprint-20261223`）
1. **超时/丢响应幂等重放加固（P0）**：
   - `ui-preview/winter-gacha.js`、`ui-preview/winter-shop.js`、`ui-preview/winter-theme.js`：在发送 `POST /api/winter/roll` 与 `POST /api/winter/shop/buy` 前写入 `sessionStorage` 待核实锁（原 `requestId` + 完整原参数）；网络超时或断连后禁止发起新交易，按钮切换为「核实上次扭蛋/兑换结果」，仅用原参数核实完毕后释放。
   - 新增 `tests/winter-dropped-response.mjs`：真实 HTTP 代理在服务端 200 提交后主动切断客户端连接，验证幂等恢复零双扣、篡改参数重放返回 409。
2. **腾讯云发布/备份脚本补齐与隔离演练（P0）**：
   - 补齐并适配 `deploy/tencent/{backup-production.sh,restore-backup.py,inspect-production.sh,winter-deploy.py,winter-verify.py,README.md}`、`tools/prepare-release.mjs`、`tests/backup-restore.py`。
   - 新增 `tests/winter-deploy-backup-drill.mjs`：在独立临时目录演练打包 → 停机备份 → 离线恢复校验 → 原子部署增量建 10 张 `winter_*` 表（原有行与总金币 100% 零变化）→ 只读验收 → 关闭模块回滚。
3. **正式商品/奖池上架门禁与 7 日 500 金币 + 3 券核验（P0）**：
   - 新增只读门禁 `tools/verify-winter-launch-config.mjs`（拦截测试商品、空池、未绑摆件、零库存、缺实图与非 500 金币 + 3 券配置）。
   - 新增 `tests/winter-launch-readiness.mjs`：逐日校验北京时间 `2026-12-25`..`2026-12-31`（含日常混签与零点边界）累计精确为 **500 金币 + 3 券**。
4. **星愿之树愿签热替换与日夜定时刷新（P1）**：
   - `ui-preview/winter-tree.js` & `ui-preview/winter-tree.css`：真实读取 `/api/assets-manifest` 的 `decor/winter-tree-tag.webp` 渲染透明愿签；新增基于服务端时钟偏移的 60 秒定时刷新与 `visibilitychange` 同步。
5. **桌面（1440×900）与手机（390×844）实机浏览器截图验收与修复**：
   - 全页面零破图、冬日页面零控制台报错；发现并当场修复 `ui-preview/winter-shop.css` 手机端横向溢出（`minmax(0,1fr)`）、`.detail-button` 白字优先级冲突与手机端票根预览图高度溢出，复测通过。

### 2. 自动化实测汇总
- `python3 tests/backup-restore.py`：PASS
- 9 个 Node 测试套件共 **16/16 PASS**（含 `winter-dropped-response`、`winter-deploy-backup-drill`、`winter-launch-readiness`、`winter-gacha-admin-and-concurrency`、`winter-safety-and-http` 等）。

---

## 2026-12-23（第三批）· P0 全部闭环、P1 事务所/个人空间冬日升级与分支推送

### 1. 本批核心交付（分支 `antigravity/winter-sprint-20261223`）
1. **扭蛋券后台直发与账本（P0）**：
   - `server/winter/tickets.mjs`：新增 `grantAdmin`（`confirmed: true`、跨用户 `source='admin:'+requestId` 全局幂等与冲突 409 拦截、`admin_audit` 审计）、`searchUsers`、`ledgerPage`。
   - `server/index.mjs`：接入 `GET /api/admin/winter/tickets`、`POST /api/admin/winter/tickets/grant`。
   - `admin/v2/festival.js`：新增第 8 标签页「扭蛋券管理」（余额查询、手动发券表单、完整发放/消耗账本分页）。
2. **扭蛋素材绑定、奖池库存上限与空池防扣券（P0）**：
   - `server/winter/festival.mjs`：奖池支持 `toy`（9 款展示摆件绑定）与 `stock`（整数库存上限或 `null` 不限）；`roll()` 在 `BEGIN IMMEDIATE` 事务中先过滤有效库存再加权抽取，空奖池或库存归零时在扣券前返回 409、绝不扣券；`view()` 与 `adminDetail()` 返回实时 `drawn`/`remaining`。
   - `admin/v2/festival.js` & `admin/v2/winter-management.js`：后台奖池支持选择摆件与库存上限；商品表单补齐 `back`/`thumb` 与纪念品素材库一键下拉快选。
   - `ui-preview/winter-gacha.js`：按奖池绑定渲染对应摆件，库存抽空自动禁用抽取并在说明弹窗展示实时余量。
3. **首页星愿之树与应急回滚（P0）**：
   - 新增 `ui-preview/winter-tree.{html,css,js}`：完整支持北京时间自动日夜切换（06:00–18:00 白天）+ 手动日夜切换 + 恢复自动、细粒子叠层、公开愿签锚点、写心愿与 `GET /api/winter/my-wish` 查询、底部三大正式业务入口。
   - `server/winter/assets.mjs` 注册 5 项星愿之树无字底图/竖版/愿签槽位；`server/index.mjs` 支持通过后台 `homeMode` 在 `tree`（星愿之树）与 `pearl`（冬日贝母应急回滚）之间零停服切换。
4. **岛民事务所与个人中心 P1 视觉升级（零业务改动、可一键回滚）**：
   - 导入 `winter-office-sea.webp`（海湾远景）、`winter-space-desk.webp`（临窗收藏桌）及辅助图；通过 `winter-theme.css` / `winter-theme.js` 在 `html.winter-on` 下升级 `/office.html` 与 `/resident.html` 视觉，保留全部原 URL、业务逻辑与数据接口，切回 `日常青绿` 即秒级回滚。
5. **规则核实与缺失素材清单**：
   - 核实 `500 金币 + 3 券` 为 7 天每日签到累计之和（非额外全勤奖），保持数值未改。
   - 在 `ASSET_INDEX.md` 列出首页星愿之树 7 项确切缺失素材（文件名、用途、尺寸、透明底、分层与优先级）。

### 2. 自动化实测记录（Node `v22.23.5`，隔离临时 SQLite）
- 语法检查：全部 `server/*.mjs`、`server/winter/*.mjs`、`admin/v2/*.js`、`ui-preview/winter-*.js` 通过 `node --check`。
- 6 个测试套件共 **11 项测试全部通过**（含新增 `tests/winter-gacha-admin-and-concurrency.mjs` 并发防超发、空池防扣券、后台发券幂等、星愿之树 `homeMode` 切换与回滚验证）。

### 3. 安全检查与远端同步
- 推送前逐项检查确认：无 `.sqlite`、`.env`、私钥、生产备份或真实用户隐私进入仓库。
- 已推送独立特性分支 `origin/antigravity/winter-sprint-20261223`（未合并 `main`，未操作生产环境）。

## 2026-12-23（前序批次）
- 第一批（`002a643`）：建立独立 worktree/分支、P0 导出/FK 清理加固、建立 7 份共享文档。
- 第二批（`a54caff`）：拉取校验 5 份交接包、接入 `/winter-checkin.html`、`/winter-gacha.html`、`/winter-shop.html`、17 项素材槽与个人中心冬日资产卡片。

### 2026-12-27 首页双星开场部署候选
仅合并本分支首页相关差异；不直接覆盖生产，不以 main 为基线，不改变奖池、签到、商城、许愿审核或数据库。文件：`ui-preview/winter-tree{.html,.css,.js,-fx.css,-fx.js}`、`ui-preview/buzhi-nav.js`（仅首页可定制浮动栏玻璃色）、`ui-preview/assets/winter-tree/{bloom,shore,bird,wish}.mp3`、`server/index.mjs`（仅四个静态音频路径）。沿 DEPLOYMENT.md 验证与发布；当前会话无腾讯云 SSH 凭据，未部署生产。开发端请以实际最新生产 revision 为基线，合并时检查其他会话是否有后续已发布改动，然后按备份/隔离验收/原子切换流程执行。禁止将测试用素材、数据库或 mock 数据带入生产。
