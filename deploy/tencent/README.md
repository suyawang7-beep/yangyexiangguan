# 不吱岛 · 2026 冬日庆典腾讯云发布与回滚操作手册

> **严禁在未获得用户明确批准前执行停服、备份写入、配置修改、目录切换或生产数据库迁移。**

## 生产环境基线（Tencent Cloud Lighthouse）

- 服务单元：`buzhi-production.service`（Node v24，`127.0.0.1:14179`）
- 当前代码软链：`/opt/buzhi-production/current` -> `/opt/buzhi-production/releases/<name>`
- 数据库：`/var/lib/buzhi-production/island.sqlite`（SQLite WAL 模式）
- 持久化素材目录：`/var/lib/buzhi-production/assets`
- 机密配置文件：`/etc/buzhi-production.env`（`0600`，含 `ADMIN_TOKEN`、`DB_PATH`、`ASSET_DIR`、`RAILWAY_GIT_COMMIT_SHA`、`ENABLE_WINTER_COMMERCE`）
- 备份目录：`/var/backups/buzhi-production/<UTC时间戳>-<PID>`

## 一、发布前只读巡检与打包

1. 在本地分支打包运行文件（自动拒绝 `.env`、`.sqlite`、`node_modules`、`data`）：
   ```bash
   node tools/prepare-release.mjs /tmp/buzhi-winter-release
   ```
2. 生产只读巡检（不修改任何文件或服务）：
   ```bash
   bash deploy/tencent/inspect-production.sh
   ```

## 二、获得批准后的停机备份与离线校验

1. 运维开启维护公告后停止服务：
   ```bash
   sudo systemctl stop buzhi-production.service
   ```
2. 在**已停服**状态下执行热一致 SQLite 备份与哈希清单生成：
   ```bash
   sudo bash deploy/tencent/backup-production.sh --approved-production
   ```
3. 将生成的 `<backup>.tgz` 复制到离线/独立目录，并使用只读恢复脚本演练校验（输出保存为 `offhost-verified.json`）：
   ```bash
   python3 deploy/tencent/restore-backup.py <backup>.tgz /tmp/buzhi-offhost-verify > /var/backups/buzhi-production/<stamp>/offhost-verified.json
   ```
   确认输出满足 `integrity: "ok"`、`foreignKeyErrors: 0`、`allTablesEqual: true`。

## 三、增量部署与启动验证

1. 部署新代码（建议先用 `--winter-mode=off` 灰度验证或直接 `--winter-mode=on` 启用冬日后端，切记在后台录入正式商品/奖池前可通过后台 `active: false` 或 `winter-mode=off` 控流）：
   ```bash
   sudo python3 deploy/tencent/winter-deploy.py \
     --approved-production \
     --release-dir /tmp/buzhi-winter-release \
     --backup-dir /var/backups/buzhi-production/<stamp> \
     --offhost-proof /var/backups/buzhi-production/<stamp>/offhost-verified.json \
     --winter-mode on
   ```
   脚本会自动校验：
   - 备份 `SHA256SUMS` 与离线校验回执；
   - 实时库与停机备份指纹完全一致；
   - 发布包内全部文件 SHA-256 及 `node --check server/index.mjs`；
   - 原子替换 `current` 软链与 `0600` 权限更新 `buzhi-production.env`；
   - 启动后 `/health` 返回 `200` 且 `x-buzhi-revision` 匹配；
   - 原有业务表每一行 100% 保持不变，仅增量创建 `winter_*` 表且无外键/完整性错误。
2. 只读路由验收（零业务写入）：
   ```bash
   python3 deploy/tencent/winter-verify.py --base-url http://127.0.0.1:14179 --revision <40位SHA> --winter-enabled 1
   ```
3. 正式开活动前运行只读上架卫士脚本，确认**无测试商品、无空奖池、素材齐全、七日累计 200 金币 + 8 扭蛋券且未缺图切 `tree`**：
   ```bash
   node tools/verify-winter-launch-config.mjs --db /var/lib/buzhi-production/island.sqlite --assets /var/lib/buzhi-production/assets
   ```
   （运营配置前可先在本地测试环境使用 `node tools/validate-winter-template.mjs --template docs/winter-2026/official-catalog-template.json --verify-in-sandbox` 预演模板并确认 `GO`。）

## 四、分级回滚方案

### 1. 仅首页降级（秒级，零停机）
若星愿之树素材或首页表现异常，在冬日庆典后台「活动与特效」将 **首页模式** 切回 `pearl`（冬日贝母首页）即可实时生效，无需重启服务。

### 2. 关闭冬日模块（分钟级，保留数据）
将 `/etc/buzhi-production.env` 中 `ENABLE_WINTER_COMMERCE=0` 并重启 `buzhi-production.service`，全站立即恢复为常驻不吱岛（原有业务与 `winter_*` 数据表完好无损）。

### 3. 代码回滚（保留已发生的真实业务数据）
停止服务，将 `/opt/buzhi-production/current` 软链原子切回 `previous-release.txt` 记录的旧目录，恢复 `/etc/buzhi-production.env` 中的 `RAILWAY_GIT_COMMIT_SHA`（移除或置 `0` `ENABLE_WINTER_COMMERCE`），重启服务。**严禁用旧数据库快照覆盖已产生新用户交易的在线库。**

### 4. 数据库灾难恢复（仅在主库损坏且经用户二次明确授权时执行）
1. 保持所有写入端停止；
2. 将当前 `island.sqlite`、`-wal`、`-shm` 整体移动留证，不得直接删除 WAL；
3. 从离线校验通过的备份目录恢复 `island.sqlite` 与 `assets` 并还原原属主/权限；
4. 校验 `PRAGMA integrity_check` 与 `PRAGMA foreign_key_check` 后启动旧代码。
