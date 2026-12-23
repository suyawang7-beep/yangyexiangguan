# AGENTS.md — 不吱岛（Buzhi Island）跨 AI 协同开发规范

本文档供 Antigravity、ChatGPT/Codex 及后续开发代理共享，所有规则基于当前工程实况（基准分支：`codex/winter-pearl-20261222` `0e5de0f`，独立冲刺分支：`antigravity/winter-sprint-20261223`）。

## 1. 仓库与分支红线

1. **禁止以 `main` 作为最新线上代码基准**：`origin/main`（`59be3ef`，2026-10-25）落后于线上两个月。当前冬日庆典开发主线基于生产运行快照孤立根提交 `98532d7` 演进，最新远端冬日基线为 `origin/codex/winter-pearl-20261222`（`0e5de0f`）。
2. **独立工作目录与分支**：所有新改动必须在独立分支与独立 git worktree 中进行，禁止直接覆盖 Codex 分支或强推 `main`。
3. **禁止未经授权的高风险操作**：
   - 未经用户明确批准，不得合并正式分支、操作生产 SSH、修改生产 SQLite 数据库或执行正式部署。
   - 不得向 GitHub 提交任何 `.sqlite`、备份包、密钥、`ADMIN_TOKEN`、`.env` 或真实岛民隐私数据。

## 2. 技术栈与架构约束

- **运行时**：Node.js 24+（生产环境；本地 Node 22.23+ 可运行 `node:sqlite` 验证），零第三方 npm 运行时依赖，全部原生 `node:http` + `node:sqlite`（`DatabaseSync`，`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;`）。
- **前端**：原生 HTML / CSS / ES Module JS（`ui-preview/` 与 `admin/v2/`），禁止擅自迁移框架或引入外部 CDN 字体/脚本。
- **后台**：统一单会话 `/admin/v2/`，任何新后台功能均以原生模块接入并遵守 `confirmed: true` 二次确认、乐观锁 `revision` 与 `admin_audit` 审计日志。

## 3. 业务与数据安全约束

1. **禁止篡改存量资产**：保留全部现有用户、金币（`ledger` 按 `0.1` 金币整数 `coinTenths` 结算）、卡片、融卡、OC、称号、信箱与历史 `island_items`。
2. **禁止擅自修改经济规则**：奖励金额、抽取概率、保底阈值、商品价格与活动时间必须由后台草稿→校验→发布控制，禁止硬编码覆盖或未经批准改动规则。
3. **禁止 Mock 冒充真实接入**：前台仅展示服务端权威返回状态；扣币、扣券、减库存、发周边与抽奖结算必须在同一 SQLite 事务内完成，并强制 `requestId` 幂等与改参冲突拦截。
4. **外键与导出一致性**：任何新增引用 `users(id)` 的表，必须同步登记至 `server/maintenance.mjs`（游客删除预览与级联清理）、`server/operations.mjs`（运维 JSON 导出）及 `server/index.mjs`（`cleanupCandidates` 保护）。
5. **功能开关隔离**：冬日模块受 `ENABLE_WINTER_COMMERCE=1` 门控；关闭时不得建 `winter_*` 表、不得注入前端冬日脚本、不得影响旧站运行。

## 4. 视觉与交接规范

- 视觉以用户提供的最新定稿交接包为准（见 `DESIGN_SYSTEM.md` 与 `ASSET_INDEX.md`），未收到交接包前不得擅自重绘页面或用通用模板替代原创美术。
- 严禁用静态演示页直接覆盖正式业务页面（保留登录态、权限检查、API 接入与防重复提交逻辑）。
- 所有动效必须尊重 `.world[data-motion="off"]` 与 `@media (prefers-reduced-motion: reduce)`，并兼顾移动端性能。

## 5. 测试与提交规范

- 每完成一项改动须执行：
  1. `node --check` 语法检查（覆盖改动涉及的 `.mjs`/`.js`）
  2. `node --test tests/festival.mjs tests/winter-tickets.mjs tests/winter-commerce.mjs tests/winter-commerce-http.mjs tests/winter-safety-and-http.mjs`
- 所有测试只能在临时目录与合成数据下运行，测试结束后清理临时文件。
- 所有进度更新须如实记录至 `PROJECT_STATUS.md` 与 `HANDOFF.md`，不得虚构未完成项。
