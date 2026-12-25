# DEPLOYMENT.md — 不吱岛 2026 冬日庆典部署、备份与回滚流程

> **强约束**：任何生产巡检、停服、备份写入、目录切换、数据库迁移与环境变量变更均必须取得用户明确授权后执行。本分支不含任何生产密钥或数据库文件。

## 1. 生产环境实况（来自既有部署记录 `deploy/tencent/README.md`）

- **主机**：腾讯云 Lighthouse Ubuntu（`VM-0-15-ubuntu`，`buzhi.click`）
- **服务单元**：`buzhi-production.service`（运行用户 `buzhi-production`，Node.js v24）
- **监听与反代**：本机 `127.0.0.1:14179`，Nginx HTTPS 反向代理至 `buzhi.click`
- **关键路径**：
  - 当前代码符号链接：`/opt/buzhi-production/current`
  - 历史发布目录：`/opt/buzhi-production/releases/<release-name>/`
  - 生产数据库：`/var/lib/buzhi-production/island.sqlite`（SQLite WAL 模式，权限 `0600`）
  - 受管素材目录：`/var/lib/buzhi-production/assets`（含 `souvenirs/`）
  - 环境配置：`/etc/buzhi-production.env`（`root:root 0600`，严禁入库或打印明文）
  - 备份目录：`/var/backups/buzhi-production/`

## 2. 冬日庆典上线前置检查（Go / No-Go）

1. **基线核对**：授权只读巡检生产当前 `readlink -f /opt/buzhi-production/current` 与 `/health` 响应头 `x-buzhi-revision`，确认与发布分支起点（`98532d7` / 生产 `361aa95`）之间无未同步热修。
2. **代码与测试校验**：
   - `node --check server/index.mjs` 及所有 `server/**/*.mjs`、`admin/v2/*.js`、`ui-preview/winter-theme.js` 通过。
   - `node --test tests/festival.mjs tests/winter-tickets.mjs tests/winter-commerce.mjs tests/winter-commerce-http.mjs tests/winter-safety-and-http.mjs` 全部通过。
   - 桌面端与移动端浏览器验收（开启/关闭动效、换肤三态、登录、许愿、签到、扭蛋、商店）通过。
3. **运营配置门禁**：
   - 切勿把测试商品、测试奖池或模拟时间带入生产。
   - 首次部署建议保持后台 `winter_settings.enabled = false`、`theme = 'auto'`，仅开启环境变量 `ENABLE_WINTER_COMMERCE=1` 完成无感建表与预验证；确认后再通过后台切换 `theme = 'pearl'` 验收换肤，最后在正式时间窗启用庆典。

## 3. 标准安全发布流程（仅在批准后执行）

1. **打包校验**：在本地生成纯净运行时发布包（排除 `.git`、`tests/`、临时文件、私密配置），记录逐文件 SHA-256 `manifest.json` 及总归档哈希。
2. **维护页与停服**：开启维护模式或停机窗口，停止 `buzhi-production.service`，确认无活跃进程写入 SQLite。
3. **一致性备份与异机留存**：
   - 停服后使用 Python SQLite Backup API（参考 `main` 分支 `deploy/tencent/backup-production.sh`）生成一致性快照，执行 `PRAGMA integrity_check` 与 `PRAGMA foreign_key_check`。
   - 备份 SQLite、`/var/lib/buzhi-production/assets`、当前发布目录与环境配置哈希；将加密备份转存异机并校验 SHA-256。
4. **隔离恢复演练**：在独立临时目录用备份副本启动新版本，验证新增 10 张 `winter_*` 表自动创建，且原有 `users`/`ledger`/`draws`/`checkins`/`island_mail`/`island_items` 计数与金币总额零变化。
5. **原子切换与启动**：
   - 解压发布包至 `/opt/buzhi-production/releases/winter-<commit>/`，校验全部文件 SHA-256。
   - 在 `/etc/buzhi-production.env` 确认/追加 `ENABLE_WINTER_COMMERCE=1`（如需启用冬日模块）并更新 `RAILWAY_GIT_COMMIT_SHA=<full-40-sha>`。
   - 原子替换 `/opt/buzhi-production/current` 符号链接并启动 `buzhi-production.service`。
6. **只读验收**：
   - 核对 `systemctl is-active buzhi-production.service`、本机 `127.0.0.1:14179/health`（含 `x-buzhi-revision`）、首页 HTML、`/assets/winter-duo.png`、`/assets/pearl-flake.svg`、`/admin/v2/`、`/resident.html`、`/office.html`。
   - **禁止使用真实生产岛民账号测试签到、发信、扣币或兑换**。

## 4. 回滚策略

- **轻回滚（首选，保数据）**：
  - 若仅需撤销冬日视觉或关闭冬日玩法：优先在 `/admin/v2/` →「冬日庆典管理」将主题切为 `日常青绿 · 常开` 并关闭活动总开关（无需停服）。
  - 若仅需将 `/guide.html` 3D 登岛导览回滚为原版平面导览：在 `/etc/buzhi-production.env` 设置 `GUIDE_MODE=legacy` 并重启 `buzhi-production.service`（即时透明回退至 `ui-preview/guide-legacy.html`，用户亦可随时直接访问 `/guide-legacy.html` 或 `/guide.html?fallback=1`）。
  - 若需代码回滚：停服，将 `/opt/buzhi-production/current` 切回上一版本目录并还原 `RAILWAY_GIT_COMMIT_SHA`（必要时移除 `ENABLE_WINTER_COMMERCE=1`），重启服务。新增 `winter_*` 表可保留，旧代码不读取它们，已产生的订单/库存/签到/券余额不丢失。
- **重回滚（恢复数据库，仅极端故障且需二次明确批准）**：
  - 停服，将当前 `island.sqlite` 及 `-wal`/`-shm` 整体移至隔离目录留证，再从停服前校验通过的备份恢复主库与素材及 `buzhi-production` 属主权限。严禁在服务运行时覆盖数据库或手动删除 WAL 文件。

## 5. 已补齐并演练通过的部署与门禁脚本

本分支已补齐并完成全链路隔离演练（`tests/backup-restore.py` + `tests/winter-deploy-backup-drill.mjs` + `tests/guide3d.mjs` 均已通过，**未触碰生产**）：
- `tools/prepare-release.mjs`：打包运行时 6 大目录/文件（自动包含 `ui-preview/guide3d/` 与 `ui-preview/guide-legacy.html`，白名单放行静态元数据 `ui-preview/guide3d/data/islands.json`，同时严格拒绝 `.env`、`.sqlite`、`node_modules` 与其他 `data/` 运行数据目录），输出 `buzhi-winter.tar.gz`、`manifest.json` 与 `SHA256SUMS`。
- `/guide3d/` 静态托管（无需另起服务）：由现有 `server/index.mjs` 直接提供 `GET`/`HEAD` 访问与精确 MIME（`.glb` -> `model/gltf-binary`、`.wasm` -> `application/wasm`、`.jpg` -> `image/jpeg`、`.png` -> `image/png`、`.js` -> `text/javascript; charset=utf-8`）及强缓存（模型/贴图/WASM `max-age=86400`，脚本/元数据 `max-age=300`）。
- `deploy/tencent/inspect-production.sh`：生产只读巡检（含 `winter_*` 表计数与 `ENABLE_WINTER_COMMERCE` 状态）。
- `deploy/tencent/backup-production.sh`：强制 `--approved-production` 且校验服务已停机后，使用 SQLite Backup API 备份并校验 `PRAGMA integrity_check` / `foreign_key_check` / `SHA256SUMS`。
- `deploy/tencent/restore-backup.py`：隔离目录解压恢复与路径穿越拦截，逐表比对 schema 与全量行数据。
- `deploy/tencent/winter-deploy.py`：校验备份指纹、离线回执与发布包哈希，原子切换软链并更新 `0600` 环境文件，失败自动恢复旧代码/配置且绝不覆盖在线库。
- `deploy/tencent/winter-verify.py`：零业务写入只读验收旧路由、冬日路由、`/api/site-modules` 模块门禁（默认未开放模块返回 403、`/fusion.html` 返回 410）与后台 403 鉴权。
- `tools/verify-winter-launch-config.mjs`：只读开服门禁，阻断测试/占位商品、空商店、空奖池、未绑摆件、零库存、缺实图、非 `200 金币 + 8 券` 配置以及缺少无字底图时提前切换 `homeMode='tree'`。
- `tools/validate-winter-template.mjs` + `docs/winter-2026/official-catalog-template.json`：测试环境官方商品与 9 摆件奖池配置模板及沙箱 `GO` 验收工具。
- 详细命令清单见 `deploy/tencent/README.md`。
