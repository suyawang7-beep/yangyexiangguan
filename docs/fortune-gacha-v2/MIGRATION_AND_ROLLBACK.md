# 福祸相依 V2.0 数据库迁移与回滚方案

> 本方案只做**增量建表与增量导入**，不改写任何历史业务表。正式部署前仍须取得运营方明确确认；本次本地开发没有修改生产数据库。

## 1. 新增表（纯增量）

| 表 | 用途 | 是否引用 `users` |
|---|---|---|
| `fortune_gacha_prizes` | V2.0 正式奖池 71 款主档、权重、库存、分类、稀有度、发放方式 | 否 |
| `fortune_gacha_assets` | 素材 ID → 文件的独立映射，支持后台替换素材 | 否 |
| `fortune_gacha_settings` | 售罄权重接收方与 8:5 比例等设置 | 否 |
| `fortune_gacha_ledger` | 金币、啾币独立记账 | 是（仅记录用户编号，不建外键） |
| `fortune_gacha_entitlements` | 特殊道具与游戏权益独立管理 | 是（仅记录用户编号，不建外键） |

历史表 `live_gacha_sessions`、`live_gacha_draws`、`live_gacha_operators` 不动。冬日扭蛋机、岛民 OC 周边商店的 `winter_*` 表也不动。

## 2. 迁移前备份

1. 停服或在低峰期使用 SQLite 在线复制，生成一致性备份。
2. 对备份执行 `PRAGMA integrity_check` 并记录 SHA-256。
3. 备份文件不得提交 Git 或上传公开存储。

本次本地开发已对生产库做只读在线备份并本地校验：

- 文件：`work/backups/fortune-v2/island-20261228-182500.sqlite`（未提交 Git）
- 完整性：`ok`
- SHA-256：`EB43D8B3D7E687A1BDB1A95F9CB40D1401007EE0D93C9B1E094EA09D2E83DC0D`
- 备份时生产历史：5 个直播场次、56 条中奖记录、56 条待处理、47 个用户、1020 条金币流水。

正式迁移前必须重新备份，不能复用旧备份覆盖新产生的数据。

## 3. 迁移方式

### 3.1 管理员后台导入（推荐）

1. 备份后启动新版本服务。
2. 登录 `/admin/v2/` →「福祸相依扭蛋机」。
3. 选择 `fortune_gacha_v2_prizes.json`，点击「导入并校验配置」。
4. 确认摘要：启用 71 款、停用 2 款、权重合计 10000、分类与数量符合最终奖池。
5. 在「新建正式活动场次」选择时间与额度，点击「从正式奖池发布新场次」。
6. 发布后勾选「开放场次」并保存。

后台导入是事务操作：校验失败不会写入任何主档数据。已存在主档的 `stock_remaining` 不会被原始备货数量覆盖。

### 3.2 运维工具（需正式批准）

工具默认只演练，不写目标库：

```bash
node tools/import-fortune-gacha-v2.mjs \
  --db /var/lib/buzhi-production/island.sqlite \
  --config /path/to/fortune_gacha_v2_prizes.json \
  --report /tmp/fortune-v2-dryrun.json
```

确认演练报告无误且已取得批准后：

```bash
node tools/import-fortune-gacha-v2.mjs \
  --db /var/lib/buzhi-production/island.sqlite \
  --config /path/to/fortune_gacha_v2_prizes.json \
  --apply --approved \
  --backup /root/buzhi-offhost-backups/island-before-fortune-v2.sqlite \
  --report /root/buzhi-offhost-backups/fortune-v2-apply.json
```

工具会先用 `VACUUM INTO` 生成一致性备份，再导入并比对 `live_gacha_sessions`、`live_gacha_draws`、`users`、`ledger` 行数。

## 4. 迁移校验

```sql
SELECT COUNT(*) FROM fortune_gacha_prizes WHERE enabled = 1;          -- 71
SELECT COUNT(*) FROM fortune_gacha_prizes WHERE enabled = 0;          -- 2
SELECT SUM(weight) FROM fortune_gacha_prizes WHERE enabled = 1;       -- 10000
SELECT COUNT(*) FROM live_gacha_sessions;                             -- 与迁移前一致
SELECT COUNT(*) FROM live_gacha_draws;                                -- 与迁移前一致
SELECT COUNT(*) FROM live_gacha_draws WHERE state = 'pending';        -- 未兑现权益不减少
```

后台摘要应显示：启用 71 款、权重 10000 / 10000、停用 2 款、售罄权重接收方为基础金币奖励。

## 5. 回滚

### 5.1 仅代码回滚（保留新数据）

1. 先关闭所有「正式奖池场次」（不要删除）。
2. 回退代码到 V2 之前的版本（本分支基线 `677fa48` / 生产 `69517db`）。
3. 旧代码不会读取 `fortune_gacha_*` 表，历史 `live_gacha_sessions` / `live_gacha_draws` 仍可正常读。
4. **不要用旧数据库快照覆盖线上库**：否则会丢失 V2 上线后产生的中奖、记账与权益记录。

> 注意：旧代码对正式奖池场次只按场次快照库存处理，不会扣减 V2 全局库存。因此回滚代码前必须关闭正式奖池场次，避免旧代码重新开放造成超卖。

### 5.2 数据回滚（仅限未产生任何 V2 正式抽奖）

当且仅当 5 张新表没有正式业务数据、且没有正式场次引用时，可以删除新增表：

```sql
DROP TABLE fortune_gacha_entitlements;
DROP TABLE fortune_gacha_ledger;
DROP TABLE fortune_gacha_settings;
DROP TABLE fortune_gacha_assets;
DROP TABLE fortune_gacha_prizes;
```

历史直播场次、中奖记录、历史剩余库存不受影响。

### 5.3 灾难恢复

只有在数据库损坏或迁移事务中断时才做整库恢复。恢复前必须确认没有必须保留的新中奖/权益数据，按《腾讯云发布与回滚操作手册》的停服备份恢复流程执行。优先使用回滚前的 `VACUUM INTO` 备份或运维备份。

## 6. 部署脚本登记

`deploy/tencent/winter-deploy.py` 的 `ALLOWED_ADDED_TABLES` 已登记全部 5 张新增表：`fortune_gacha_prizes`、`fortune_gacha_assets`、`fortune_gacha_settings`、`fortune_gacha_ledger`、`fortune_gacha_entitlements`。后续若再新增表，部署前必须同步加入该白名单，否则部署脚本会按预期中止。

## 7. 本次正式上线记录（2026-12-28）

- 部署 release：`/opt/buzhi-production/releases/winter-2e1de8663e31-20261228T114018Z`，revision `2e1de8663e31eeec13d3d1b7043842235c76e1a3`，上一版本 `three-pools-88baa716220bffd13d2a1151219c7bbdd0e99eb9`。如需仅代码回退，可恢复此 release 符号链接并重启；回退前必须先关闭所有正式奖池场次，且不要用旧库快照覆盖线上库。
- 上线前停服备份：`/var/backups/buzhi-production/20261228T113948Z-975587/`；离线副本 `/root/buzhi-offhost-backups/20261228T113948Z-975587.tgz`；隔离恢复回执 `offhost-verified.json`（`integrity=ok`、`allTablesEqual=true`、47 用户、1020 金币流水）。
- 导入前备份：`/var/backups/buzhi-production/fortune-v2-before-import-20261228T114103Z.sqlite`；导入报告 `/var/backups/buzhi-production/fortune-v2-apply-20261228T114103Z.json`。
- 版本环境提示：生产 systemd 有多份历史 `EnvironmentFile`，均会覆盖 `RAILWAY_GIT_COMMIT_SHA`；本次新增 `/etc/buzhi-fortune-v2.env` 与最高优先级 drop-in `zzzzzzzzzzzzz-fortune-v2.conf` 对齐健康检查版本。后续发布必须继续处理该覆盖链，否则部署脚本会在健康检查处自动回滚（本次首次尝试即因此回滚，旧版本与数据未受损）。
- 后续并发发布：19:51 `codex/oc-shop-v11-production` 的 `84ff13f`（合并包含本 V2 `2e1de86`）成为当前生产 release `oc-v11-release-84ff13f...`；V2 数据、场次与静态资源已复验正常。
