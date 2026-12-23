# HANDOFF.md — 跨代理开发交接记录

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
