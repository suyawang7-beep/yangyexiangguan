# 不吱岛 · 2026 冬日庆典腾讯云发布与回滚操作手册

> **安全红线**：
> 1. **严禁**在未获得明确批准前执行停服、备份写入、配置修改、目录切换或生产数据库迁移。
> 2. **遇错即停**：所有步骤均须在 `set -euo pipefail` 下执行，任何一步返回非零退出码必须立即停止，不得继续执行后续步骤。
> 3. **备份保密**：备份目录及 `${BACKUP_DIR}.tgz` 含用户数据与机密配置（`production.env`），**严禁上传至 GitHub 或公开存储**。

## 生产环境基线（Tencent Cloud Lighthouse）

- 服务单元：`buzhi-production.service`（Node，`127.0.0.1:14179`）
- 当前代码软链：`/opt/buzhi-production/current` -> `/opt/buzhi-production/releases/<name>`
- 数据库：`/var/lib/buzhi-production/island.sqlite`（SQLite WAL 模式）
- 持久化素材目录：`/var/lib/buzhi-production/assets`
- 机密配置文件：`/etc/buzhi-production.env`（`0600`）
- 备份目录：`/var/backups/buzhi-production/<UTC时间戳>-<PID>`（压缩归档为同级 `${BACKUP_DIR}.tgz`）

---

## 一、下载固定版本 Release 并核验（只读，不停服）

```bash
set -euo pipefail
mkdir -p /tmp/buzhi-winter-release && cd /tmp/buzhi-winter-release
# 将 GitHub Release 附件下载至当前目录（buzhi-winter.tar.gz、manifest.json、SHA256SUMS）
sha256sum -c SHA256SUMS
```

同时拉取同版本 Release Tag 中的部署与门禁脚本到只读目录，并执行生产只读巡检：
```bash
set -euo pipefail
rm -rf /tmp/buzhi-deploy-scripts
git clone --branch <Release Tag> --depth 1 https://github.com/suyawang7-beep/yangyexiangguan.git /tmp/buzhi-deploy-scripts
bash /tmp/buzhi-deploy-scripts/deploy/tencent/inspect-production.sh
```

---

## 二、停服备份与独立位置离线校验

1. 后台开启维护公告（可选）并停止服务，然后执行停服一致性备份：
   ```bash
   set -euo pipefail
   sudo systemctl stop buzhi-production.service
   sudo bash /tmp/buzhi-deploy-scripts/deploy/tencent/backup-production.sh --approved-production
   ```
   > 记下输出中的 `Backup verified: /var/backups/buzhi-production/<stamp>`（即 `BACKUP_DIR`）与 `Off-host archive: ${BACKUP_DIR}.tgz`。

2. 将 `${BACKUP_DIR}.tgz` 及 `${BACKUP_DIR}.tgz.sha256` 安全复制到独立位置（如独立目录 `/root/buzhi-offhost-backups/` 或离线存储，**切勿上传 GitHub**），核验 SHA-256 后在独立目录执行隔离恢复校验并保存真实回执：
   ```bash
   set -euo pipefail
   BACKUP_DIR=/var/backups/buzhi-production/<替换成上一步时间戳目录>
   OFFHOST_DIR=/root/buzhi-offhost-backups
   sudo mkdir -p "$OFFHOST_DIR"
   sudo chmod 700 "$OFFHOST_DIR"
   sudo cp -p "${BACKUP_DIR}.tgz" "${BACKUP_DIR}.tgz.sha256" "$OFFHOST_DIR/"
   (cd "$OFFHOST_DIR" && sudo sha256sum -c "$(basename "${BACKUP_DIR}.tgz.sha256")")
   sudo rm -rf /tmp/buzhi-offhost-verify
   sudo python3 /tmp/buzhi-deploy-scripts/deploy/tencent/restore-backup.py \
     "$OFFHOST_DIR/$(basename "${BACKUP_DIR}.tgz")" \
     /tmp/buzhi-offhost-verify \
     | sudo tee "${BACKUP_DIR}/offhost-verified.json"
   ```
   > 必须确认输出含 `"integrity": "ok"`、`"foreignKeyErrors": 0`、`"allTablesEqual": true`；否则立刻中止并执行 `sudo systemctl start buzhi-production.service` 恢复旧版。

---

## 三、增量部署与自动容错回滚

```bash
set -euo pipefail
sudo python3 /tmp/buzhi-deploy-scripts/deploy/tencent/winter-deploy.py \
  --approved-production \
  --release-dir /tmp/buzhi-winter-release \
  --backup-dir "$BACKUP_DIR" \
  --offhost-proof "${BACKUP_DIR}/offhost-verified.json" \
  --winter-mode on
```

脚本内置安全保证：
- 校验备份 `SHA256SUMS`、`${BACKUP_DIR}.tgz` 与离线回执 `archiveSha256`、实时库与停机备份指纹完全一致；
- 校验发布包内全部运行文件 SHA-256 与 `node --check server/index.mjs`；
- 原子切换 `/opt/buzhi-production/current` 与 `0600` 更新 `/etc/buzhi-production.env`；
- 启动后校验 `/health`（HTTP 200 + `x-buzhi-revision` 匹配）、`PRAGMA integrity_check`、`foreign_key_check`；
- 严格校验原有业务表全部行零改动，且新增数据表**严格限定在本次迁移白名单内**（11 张 `winter_*`、`site_modules`、7 张 `commission_*`/`special_commission*`、`sqlite_sequence`）；
- **任意一步失败**：自动停止失败服务、恢复原代码软链与原 `0600` 环境配置、绝不覆盖生产数据库，并**自动重启旧版服务确认恢复运行**。

> **重要**：启用 `--winter-mode on` 后，冬日庆典总开关默认仍为 **关闭（`enabled: false`）**，首页默认保持 **`pearl`（冬日贝母）**，周边商店与岛民工坊默认处于 **暂未开放（403）**，不会提前对岛民放开未配置好的活动。

---

## 四、只读验收与开服前门禁（`GO` 后再开活动）

1. 零业务写入只读验收：
   ```bash
   set -euo pipefail
   REV=$(python3 -c "import json;print(json.load(open('/tmp/buzhi-winter-release/manifest.json'))['revision'])")
   python3 /tmp/buzhi-deploy-scripts/deploy/tencent/winter-verify.py \
     --base-url http://127.0.0.1:14179 \
     --revision "$REV" \
     --winter-enabled 1
   ```
2. 登录 `/admin/v2/` 完成正式配置（**禁止使用测试商品填充生产**）：
   - 在「纪念品素材」与「冬日庆典管理 → 商品库存 / 扭蛋奖池」录入正式扭蛋奖品、实图、库存与 100% 概率；
   - 在「模块开放管理」确认首日仅开放：星愿之树首页、雪啾冬日扭蛋屋、岛民事务所、个人中心、七日签到护照；周边商店与岛民工坊保持「暂未开放」。
3. 运行只读上线门禁（商店关闭时 0 商店商品不会阻断，仍严格校验奖池、实图、库存、100% 概率及北京时间 12/25–12/31 逐日签到与免费扭蛋截止）：
   ```bash
   set -euo pipefail
   sudo node /tmp/buzhi-deploy-scripts/tools/verify-winter-launch-config.mjs \
     --db /var/lib/buzhi-production/island.sqlite \
     --assets /var/lib/buzhi-production/assets
   ```
4. 确认输出 `"verdict": "GO"` 后，再在 `/admin/v2/` →「冬日庆典管理」开启冬日庆典总开关（并按需将首页模式设为 `tree`，保留一键切回 `pearl` 贝母降级能力）。

---

## 五、分级回滚方案

1. **首页秒级降级（零停机）**：在 `/admin/v2/` →「冬日庆典管理」将首页模式切回 `pearl`（冬日贝母），立即生效。
2. **关闭冬日模块（保留全部数据）**：将 `/etc/buzhi-production.env` 中 `ENABLE_WINTER_COMMERCE=0` 并重启 `buzhi-production.service`。
3. **代码回滚（保留新产生的真实交易数据）**：停服，将 `/opt/buzhi-production/current` 切回 `previous-release.txt` 指向的旧版本目录并恢复旧 `.env`，重启服务。**严禁用旧快照覆盖已产生新数据的在线库。**
