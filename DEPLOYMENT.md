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
  - 若需代码回滚：停服，将 `/opt/buzhi-production/current` 切回上一版本目录并还原 `RAILWAY_GIT_COMMIT_SHA`（必要时移除 `ENABLE_WINTER_COMMERCE=1`），重启服务。新增 `winter_*` 表可保留，旧代码不读取它们，已产生的订单/库存/签到/券余额不丢失。
- **重回滚（恢复数据库，仅极端故障且需二次明确批准）**：
  - 停服，将当前 `island.sqlite` 及 `-wal`/`-shm` 整体移至隔离目录留证，再从停服前校验通过的备份恢复主库与素材及 `buzhi-production` 属主权限。严禁在服务运行时覆盖数据库或手动删除 WAL 文件。

## 5. 待补齐部署资产

- 注意：`codex/winter-pearl-20261222` 孤立快照分支目前不包含 `deploy/tencent/` 脚本目录（原脚本位于 `main` 及 `codex/winter-commerce-backend-20261215`）。上线前需将标准发布/备份脚本迁入本分支或以独立运维脚本清单核验后使用。
