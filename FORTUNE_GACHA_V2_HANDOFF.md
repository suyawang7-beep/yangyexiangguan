# 不吱岛·福祸相依扭蛋机 V2.0 最终交接说明

- 日期：2026-12-28（北京时间）
- 分支：`codex/fortune-gacha-v2-20261228`（基于 `677fa48`）
- 独立 worktree：`C:/Users/A/Documents/deepseek-harness/default-workspace/work/fortune-gacha-v2`
- 状态：**本地开发、迁移演练、测试与截图已完成；尚未合并 `main`、尚未部署正式服务器、尚未写入生产数据库。**
- 正式部署/正式导入需运营方明确确认。

## 1. 最终奖池与配置文件

- 配置文件：`fortune_gacha_v2_prizes.json`
- 启用 71 款，权重合计 10000 / 10000（100%）。
- 停用但不删除 2 款：不吱岛原产空气、再来一蛋。
- 分类（按运营方 2026-12-28 最终 71 款单款明细重算）：

| 分类 | 数量 | 概率 |
|---|---:|---:|
| 虚拟奖励及特殊权益 | 20 | 36.5% |
| 实体及福利奖励 | 10 | 6.9% |
| 无厘头及整蛊奖励 | 20 | 28.2% |
| 整活任务及惩罚 | 19 | 25.9% |
| 命运特殊道具 | 2 | 2.5% |
| **合计** | **71** | **100%** |

- 稀有度（按单款明细重算）：N 13 款 41.3%、R 16 款 27.5%、SR 20 款 19.1%、SSR 15 款 9.2%、UR 7 款 2.9%。
- 历史 20 款有效奖品：保留历史 ID、中奖记录、剩余库存、未兑现奖励与已发放权益；51 款为新奖品。
- 历史首场 11 款旧 ID 按名称合并，不重复生成主档。
- 运营最终 71 款明细使用 5 分类；此前 7 分类统计图表与单款明细不一致，未采用，已在报告中说明。
- 概率复算报告：`docs/fortune-gacha-v2/PROBABILITY_AND_STOCK_REPORT.md`
- 缺失素材索引：`FORTUNE_GACHA_V2_ASSET_INDEX.md`（现有可复用 8 款，缺失 63 款）
- 测试结果与截图：`docs/fortune-gacha-v2/TEST_RESULTS_AND_SCREENSHOTS.md`

### 库存口径（请运营复核）

- 20 款历史有效奖品：保留最近一次真实场次 `3357ed0c` 的剩余库存；22 个历史名称（含 2 个停用）在备份库演练中 22/22 一致。
- 068 立刻去群里噗呲打次、069 立刻去群里唱《Superman》：按最终指令各库存 2。
- 其余新增款：最终表未附库存列，按保守默认库存 2。
- 基础金币奖励 001 金币＋50、002 金币＋100：各库存 100，用于承接售罄权重（后台可逐款修改）。
- 导入时已存在主档的 `stock_remaining` 不会被覆盖；本次导入前请以最新库剩余库存为准。

## 2. 代码修改清单

| 文件 | 变更 |
|---|---|
| `server/winter/fortune-catalog.mjs` | 新增 V2 主档、素材表、设置表、金币/啾币独立记账、特殊道具权益；71 款导入、历史 ID/库存保护、分类/稀有度校验、售罄权重计算；逐款修改稀有度/发放方式/特效/实际奖励内容/权重（乐观锁 revision） |
| `server/winter/live-gacha.mjs` | 从正式奖池发布场次；全局库存原子扣减；十连/单抽幂等；权限；单用户限制；售罄权重 8:5 转移；全部耗尽拒绝；只读 preview；自动发放入口；按场次独立调整权重快照 |
| `server/index.mjs` | 新增管理端奖池导入/库存/权重/逐款编辑/素材/权益路由；直播操作台 preview；PNG/WebP 素材上传与 `/prank-gacha/fortune-gacha/` 读取；金币奖励同步入现有金币账本 |
| `server/operations.mjs` | 运维导出加入 5 张 V2 表 |
| `server/maintenance.mjs` | 游客清理加入 `fortune_gacha_ledger`、`fortune_gacha_entitlements` |
| `deploy/tencent/winter-deploy.py` | 部署新增表白名单加入 5 张 `fortune_gacha_*` 表 |
| `admin/v2/live-gacha.js` | 正式奖池导入/下载/库存、逐款编辑（稀有度/发放方式/特效/实际奖励内容/描述/限制/开关）、全部权重批量保存、逐款素材上传替换、从奖池新建场次、历史场次管理、按场次独立权重调整、中奖记录/兑现、独立记账与权益管理 |
| `ui-preview/prank-gacha/index.html`、`app.js`、`style.css` | 当前实际概率展示、只读排练 preview、稀有度徽标/分类/实际奖励内容、特效类型光效、占位图、移动端概率列表压缩 |
| `tests/fortune-gacha-v2.mjs` | 71 款导入/历史保护/概率/库存/幂等/权限/自动发放/特殊权益/预览隔离/后台逐款编辑/按场次独立权重测试 |
| `tests/fortune-gacha-v2-http.mjs` | 管理端导入、建场次、权限、预览、扣库存、人工兑现、素材上传 HTTP 测试 |
| `tests/fortune-gacha-v2-config.mjs` | 最终配置 71 款、权重、分类、稀有度、历史 ID、新增任务与素材映射测试 |
| `tools/import-fortune-gacha-v2.mjs` | 默认演练、`--apply --approved` 才写入；写入前一致性备份；历史表行数与库存比对 |
| `tools/fortune-gacha-v2-report.mjs` | 由单款明细生成概率/库存报告和缺失素材索引 |
| `docs/fortune-gacha-v2/MIGRATION_AND_ROLLBACK.md` | 增量迁移、回滚、灾难恢复方案 |

## 3. 数据库迁移与回滚

- 新增表：`fortune_gacha_prizes`、`fortune_gacha_assets`、`fortune_gacha_settings`、`fortune_gacha_ledger`、`fortune_gacha_entitlements`。
- 未修改 `live_gacha_sessions`、`live_gacha_draws`、`live_gacha_operators`、`winter_*` 历史数据。
- 详细方案：`docs/fortune-gacha-v2/MIGRATION_AND_ROLLBACK.md`。
- 正式迁移前：停服或在线一致性备份 → `PRAGMA integrity_check` → 记录 SHA-256 → 导入 → 校验 71/2/10000 与历史表行数。
- 回滚：先关闭正式奖池场次；仅代码回滚时不要用旧数据库快照覆盖新数据；未产生 V2 正式抽奖时才可删除 5 张新表。
- 生产只读备份（本地、未提交 Git）：`work/backups/fortune-v2/island-20261228-182500.sqlite`
  - 完整性：`ok`
  - SHA-256：`EB43D8B3D7E687A1BDB1A95F9CB40D1401007EE0D93C9B1E094EA09D2E83DC0D`

## 4. 测试结果

已执行（全部在临时/合成数据库；最终配置测试读取真实配置文件）：

```bash
node --test tests/fortune-gacha-v2-config.mjs
# 2 pass

node --test tests/fortune-gacha-v2.mjs
# 8 pass

node --test tests/fortune-gacha-v2-http.mjs
# 1 pass

node --test tests/live-gacha-ten.mjs
# 1 pass

node --test tests/festival.mjs tests/winter-tickets.mjs tests/winter-commerce.mjs tests/winter-commerce-http.mjs tests/winter-safety-and-http.mjs
# 10 pass

```

综合回归（上述 13 个测试文件，按串行避免多实例端口冲突）：

```bash
node --test --test-concurrency=1 tests/fortune-gacha-v2-config.mjs tests/fortune-gacha-v2.mjs tests/fortune-gacha-v2-http.mjs tests/live-gacha-ten.mjs tests/festival.mjs tests/winter-tickets.mjs tests/winter-commerce.mjs tests/winter-commerce-http.mjs tests/winter-safety-and-http.mjs tests/oc-shop-catalog.mjs tests/oc-shop-legacy-compat.mjs tests/winter-gacha-admin-and-concurrency.mjs tests/winter-gacha-pool-admin.mjs
# 26/26 pass
```

补充演练：

- 最终配置在**生产备份临时副本**上演练：71 启用 + 2 停用，权重 10000；8 条素材、1 条设置；历史 5 个场次 / 56 条中奖记录 / 47 个用户 / 1020 条金币流水保持不变。
- 22 个历史名称库存比对：22/22 一致。
- 332 抽模拟：71 款全部耗尽后第 333 次以 409 拒绝；场次剩余额度保持 168，未扣额度、未产生空奖。
- 浏览器验收（隔离服务 + Chrome）：8/8 检查通过，含正式抽奖、后台逐款编辑入口、排练不新增正式记录。

## 5. 截图

位于 `deliverables/fortune-gacha-v2/`：

1. `01-admin-catalog-1440.png` — 后台正式奖池、71 款汇总、权重/库存维护、逐款编辑入口、场次与中奖记录、独立记账、特殊道具权益
2. `02-operator-1440.png` — 直播操作台与当前实际概率
3. `03-operator-mobile-390.png` — 手机端操作台
4. `04-operator-reveal-rehearsal.png` — 排练揭晓卡（稀有度徽标、分类、占位图说明）

## 6. Git 提交记录

- `c78de40` — `feat(fortune-gacha): add V2 independent prize catalog and stock ledger`
- `cf13222` — `feat(fortune-gacha): finalize 71-prize V2 config, reports, screenshots and tests`
- `a13fe87` — `docs(fortune-gacha): add final V2 handoff and test/screenshot report`
- `fac81f6` — `feat(fortune-gacha): per-item editing, per-session weights and reveal effects`
- 本交接文件随后续文档提交进入同一分支；最终提交以 `git log -5` 为准。

## 7. 正式部署前待确认

1. 运营复核库存假设：001/002 各 100；068/069 各 2；其余新增款默认 2；20 款历史保留剩余库存。
2. 如需改用原 70 表中的 49 款新增库存值：请提供库存列，我重新生成配置。重导不会覆盖已有剩余库存。
3. 复核 5 分类口径与早前 7 分类图表的差异；当前以本次 71 款单款明细为准。
4. 生产备份与审批完成后，再执行正式导入和发布跨年场次。
5. Gemini 素材到位后，可通过后台逐款上传 1024×1024 透明 PNG；不需要改代码或奖品名称。

## 8. 未改变/未完成说明

- 未合并正式分支，未部署，未修改生产数据库。
- 未改动普通冬日扭蛋机、岛民 OC 周边商店的奖池、库存、概率、抽奖和兑换记录。
- P2 由 Gemini 提供的 63 款新插画尚未到位；素材未到位期间使用占位图。
- 揭晓动画沿用原有主视觉与舞台，补充稀有度徽标/分类/实际奖励内容，并按稀有度和特效类型增加卡片光效；未做非必要整体视觉重设计。
- 场次级支持独立权重与送审后的权重快照；库存按本次要求为全局库存，历史场次保留各自旧快照库存；不混用冬日扭蛋或 OC 商店库存。
- 历史未兑现中奖记录保持原状态，可由后台「中奖记录与履行」逐条人工兑现；新抽中的实体/整活任务仍按原状态流处理。
