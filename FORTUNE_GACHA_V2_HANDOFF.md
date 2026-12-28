# 不吱岛·福祸相依扭蛋机 V2.0 最终交接说明

- 日期：2026-12-28（北京时间）
- 分支：`codex/fortune-gacha-v2-20261228`（基于 `677fa48`，并已合并生产 `codex/three-pools-pearl-live` `88baa716`）
- 独立 worktree：`C:/Users/A/Documents/deepseek-harness/default-workspace/work/fortune-gacha-v2`
- 状态：**2026-12-28 晚已获运营方明确确认并正式上线**（本分支上线 revision `2e1de8663e31eeec13d3d1b7043842235c76e1a3`）；生产库已导入最终 71 款奖池并发布/开放跨年场次。上线后生产又于 19:51 由 OC 商店 V1.1 发布（`84ff13f3739c7396e9f89725196a4619904061fe`，合并包含本 V2 的 `2e1de86`）叠加，当前生产 revision 为 `84ff13f…`，V2 接口/资源/场次已在该版本复验正常。尚未合并 `main`。
- 上线详情见本文件第 9 节。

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
- 素材索引：`FORTUNE_GACHA_V2_ASSET_INDEX.md`（原有可复用 7 款 + Gemini V2 已接入 48 款 + 缺失 16 款，另 11 款 FX/边框）
- Gemini V2 交付包 59/59 张均为 1024×1024 RGBA、四角透明；实际无需去白底（README 的“白底需去底”说明与文件不符）。仓库内转为 WebP q92：源 PNG 107,277,129 bytes → 9,655,060 bytes，映射清单 `docs/fortune-gacha-v2/GEMINI_ART_MAP.json`。
- 素材覆盖：原 022/023/024/004/005/006/007 继续用既有 PNG；021 改用 Gemini `art-021.webp`（旧 `02-new-year-snacks.png` 保留但解除绑定）；其余 47 款 Gemini 奖品图按奖品 ID 绑定 `art-<编号>.webp`；缺失 16 款：001/002/003/027/034/037/049/051/052/053/057/059/060/061/063/065。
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
| `server/winter/live-gacha.mjs` | 从正式奖池发布场次；全局库存原子扣减；十连/单抽幂等；权限；单用户限制；售罄权重 8:5 转移；全部耗尽拒绝；只读 preview；自动发放入口；按场次独立调整权重快照；publish/preview/get 与开奖结果携带 `revealText`、`description`、`effectType`、`rewardContent` |
| `server/index.mjs` | 新增管理端奖池导入/库存/权重/逐款编辑/素材/权益路由；直播操作台 preview；PNG/WebP 素材上传与 `/prank-gacha/fortune-gacha/` 读取；静态路由允许 `fate-show.html`、`fate-stage.js`；金币奖励同步入现有金币账本 |
| `server/operations.mjs` | 运维导出加入 5 张 V2 表 |
| `server/maintenance.mjs` | 游客清理加入 `fortune_gacha_ledger`、`fortune_gacha_entitlements` |
| `deploy/tencent/winter-deploy.py` | 部署新增表白名单加入 5 张 `fortune_gacha_*` 表 |
| `admin/v2/live-gacha.js` | 正式奖池导入/下载/库存、逐款编辑（稀有度/发放方式/特效/实际奖励内容/描述/限制/开关）、全部权重批量保存、逐款素材上传替换、从奖池新建场次、历史场次管理、按场次独立权重调整、中奖记录/兑现、独立记账与权益管理 |
| `ui-preview/prank-gacha/index.html`、`screen.html`、`app.js`、`style.css` | 当前实际概率展示、只读排练 preview、占位图、移动端概率列表压缩；新增 `#skip`“跳过动画”按钮；屏幕页改为加载 `fate-stage.js` 与 `app.js?v=reveal1` |
| `ui-preview/prank-gacha/fate-show.html`、`fate-stage.js` | **接入定稿开奖演出**（独立文件名，未覆盖旧 `stage.js`）：固定舞台展示、四种 fx（fortune 上浮星光 / absurd 弹落后揭底 / trick 摇摆音符 / destiny 翻卡）、按稀有度粒子 N=10/R=16/SR=26/SSR=36/UR=46、3.16 秒开壳、揭晓文案、真实奖品图、脱敏昵称、demo 标记、`skip()`/`reset()`/`destroy()` |
| `ui-preview/prank-gacha/app.js`（演出接入） | 按分类自动匹配 fx：虚拟奖励及特殊权益/实体及福利奖励→fortune，无厘头及整蛊→absurd，整活任务及惩罚→trick，命运特殊道具→destiny；后台 `effectType` 非 auto 时覆盖；十连由操作台排队播放（单抽 sec=8、十连 sec=4）；揭晓音效计时 3050→3160ms，保留静音/音量；切场/重置/跳过清理队列、计时器与声音 |
| `admin/v2/live-gacha.js`（演出接入） | 特效类型下拉改为 `auto/fortune/absurd/trick/destiny`，逐款可配置稀有度、发放方式、实际奖励内容、描述、揭晓文案、限制、启停 |
| `tests/fortune-gacha-v2.mjs` | 71 款导入/历史保护/概率/库存/幂等/权限/自动发放/特殊权益/预览隔离/后台逐款编辑/按场次独立权重测试 |
| `tests/fortune-gacha-v2-http.mjs` | 管理端导入、建场次、权限、预览、扣库存、人工兑现、素材上传 HTTP 测试 |
| `tests/fortune-gacha-v2-config.mjs` | 最终配置 71 款、权重、分类、稀有度、历史 ID、新增任务；66 条素材（48/7/16 分布）、021/068 Gemini 映射、4 条揭晓文案测试 |
| `tools/import-fortune-gacha-v2.mjs` | 默认演练、`--apply --approved` 才写入；写入前一致性备份；历史表行数与库存比对 |
| `tools/fortune-gacha-v2-report.mjs` | 由单款明细生成概率/库存报告和缺失素材索引 |
| `docs/fortune-gacha-v2/MIGRATION_AND_ROLLBACK.md` | 增量迁移、回滚、灾难恢复方案（本次演出/素材接入无新增表或迁移） |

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

综合回归（上述 13 个测试文件，按串行避免多实例端口冲突；本轮改动后最终结果 26/26 pass）：

```bash
node --test --test-concurrency=1 tests/fortune-gacha-v2-config.mjs tests/fortune-gacha-v2.mjs tests/fortune-gacha-v2-http.mjs tests/live-gacha-ten.mjs tests/festival.mjs tests/winter-tickets.mjs tests/winter-commerce.mjs tests/winter-commerce-http.mjs tests/winter-safety-and-http.mjs tests/oc-shop-catalog.mjs tests/oc-shop-legacy-compat.mjs tests/winter-gacha-admin-and-concurrency.mjs tests/winter-gacha-pool-admin.mjs
# 26/26 pass
```

补充演练：

- 最终配置在**生产备份临时副本**上最终演练：71 启用 + 2 停用，权重 10000；**66 条素材**、1 条设置；历史 5 个场次 / 56 条中奖记录 / 47 个用户 / 1020 条金币流水保持不变（`ledgerUnchanged=true`）。
- 22 个历史名称库存比对：22/22 一致。
- 332 抽模拟：71 款全部耗尽后第 333 次以 409 拒绝；场次剩余额度保持 168，未扣额度、未产生空奖。
- 浏览器验收（隔离服务 + Chrome）：8/8 检查通过，含正式抽奖、后台逐款编辑入口、排练不新增正式记录。
- 开奖演出全流程实测（`work/reveal-flow-test.mjs`，真实隔离服务 + Chrome，操作台 UI 实际抽奖 + 独立播报窗口）：**57/57 检查通过**。覆盖四种 fx 徽标（雪啾送礼/恭喜发财/雪啾点名/命运逆转）、五档稀有度粒子数（10/16/26/36/46）、脱敏昵称、揭晓文案、真实图片加载、3160ms 音效计时、跳过动画（实测约 1.6s 快速揭晓）、十连 10 条 show 排队（sec=4、间隔约 7.3s、额度余 3）、手机端 `screen.html` 390 宽显示与图片加载。输出 `work/reveal-flow-test-output.txt`。

## 5. 截图

位于 `deliverables/fortune-gacha-v2/`：

1. `01-admin-catalog-1440.png` — 后台正式奖池、71 款汇总、权重/库存维护、逐款编辑入口、场次与中奖记录、独立记账、特殊道具权益
2. `02-operator-1440.png` — 直播操作台与当前实际概率
3. `03-operator-mobile-390.png` — 手机端操作台
4. `04-operator-reveal-rehearsal.png` — 排练揭晓卡（稀有度徽标、分类、占位图说明）
5. `05-reveal-fortune-sr.png` — 正式抽奖 fortune/雪啾送礼 SR 揭晓（26 粒子）
6. `06-reveal-absurd-ssr.png` — absurd/恭喜发财 SSR 揭晓（36 粒子）
7. `07-reveal-trick-sr.png` — trick/雪啾点名 SR 揭晓（26 粒子）
8. `08-reveal-destiny-ur.png` — destiny/命运逆转 UR 揭晓（46 粒子）
9. `09-ten-draw-queue.png` — 十连排队播报中的操作台
10. `10-screen-mobile-390.png` — 手机端直播画面（390 宽）

## 6. Git 提交记录

- `c78de40` — `feat(fortune-gacha): add V2 independent prize catalog and stock ledger`
- `cf13222` — `feat(fortune-gacha): finalize 71-prize V2 config, reports, screenshots and tests`
- `a13fe87` — `docs(fortune-gacha): add final V2 handoff and test/screenshot report`
- `fac81f6` — `feat(fortune-gacha): per-item editing, per-session weights and reveal effects`
- `3d734a4` — `docs(fortune-gacha): update final handoff with editing and per-session weight evidence`
- `11520f5` — `feat(fortune-gacha): integrate Gemini V2 art and finalized reveal stage`（Gemini 48 款插画 + 11 FX、fate-show 定稿演出、3160ms 音效、十连排队、后台特效类型与揭晓文案、文档与截图）
- `2e1de86` — `Merge production three-pools pearl release into fortune gacha V2`（合入生产 `88baa716`，避免上线回退 OC 商店/珍珠商店更新）
- 本交接文件及上线记录随后续文档提交进入同一分支；最终提交以 `git log -4` 为准。

## 7. 运营后续事项

1. 当前库存口径已随本次上线生效：001/002 各 100；068/069 各 2；其余新增款默认 2；20 款历史保留剩余库存。后台可逐款调整；重导配置不会覆盖已有 `stock_remaining`。
2. 5 分类口径已按最终 71 款单款明细上线。
3. 跨年场次已发布并开启：2026-12-28 20:00 至 2027-01-01 00:00（北京时间），额度 345。
4. 已接入 Gemini V2 的 48 款奖品图和 11 款 FX；剩余 16 款缺失素材（001/002/003/027/034/037/049/051/052/053/057/059/060/061/063/065）暂用占位图，可通过后台逐款上传替换，不需要改代码或奖品名称。

## 8. 未改变说明

- 未合并 `main`；生产已按本文件第 9 节部署并导入 V2 增量表、发布跨年场次；原有历史中奖记录/用户/金币流水未改写。
- 未改动普通冬日扭蛋机、岛民 OC 周边商店的奖池、库存、概率、抽奖和兑换记录。
- Gemini V2 交付包共 59 张（48 奖品 + 11 FX）已接入；剩余 16 款缺失素材暂用占位图，不阻塞抽奖、库存与兑现。
- 揭晓动画已改用定稿 `fate-show.html` + `fate-stage.js`（独立文件名，旧 `stage.js` 保留作回滚）；未改动机身、后台场次与最终奖池。
- 手机端 `screen.html` 内 16:9 iframe 在竖屏有上下黑边，系定稿 stage 的 `aspect-ratio` 行为；如需更强竖屏全屏适配需额外改 stage 外壳（未改定稿演出内容）。
- `check.html` 仅用于本地排练，不进入仓库/生产。

## 9. 正式上线记录（2026-12-28，北京时间）

- 上线审批：运营方明确确认“按当前配置正式上线”，并确认跨年场次 2026-12-28 20:00 至 2027-01-01 00:00、额度 345 次。
- 合并：生产当时为 `codex/three-pools-pearl-live`（`88baa716`，2026-12-28 19:13 部署，含 OC 商店/珍珠商店更新）；本分支先合并 `88baa716` 得 `2e1de86`，再打包发布，未回退生产已有更新。
- 发布包：`work/release-fortune-20261228/`（119.6MB 左右，619 个运行时文件，manifest `dirty=false`，archive SHA-256 `80da6bc5d42a800a72ba354c99433846a5efb6cd9d4bcf97e3fac8eba224301e`）。
- 正式部署：`winter-deploy.py --approved-production` 于 19:40 成功，新发布目录 `/opt/buzhi-production/releases/winter-2e1de8663e31-20261228T114018Z`；健康检查 `x-buzhi-revision: 2e1de8663e31eeec13d3d1b7043842235c76e1a3`；619 个文件 SHA-256 校验通过，76 张既有表行级指纹全部一致，0 张计划外新增表。
- 首次部署尝试：因生产多份历史 `EnvironmentFile` 覆盖 `RAILWAY_GIT_COMMIT_SHA`，健康检查版本头失配，部署脚本自动回滚且旧服务恢复（旧数据未动）。新增最高优先级 `/etc/buzhi-fortune-v2.env` + `/etc/systemd/system/buzhi-production.service.d/zzzzzzzzzzzzz-fortune-v2.conf` 对齐版本号后重试成功。**后续发布必须同步最新版本环境文件或新增更高优先级文件，否则健康检查会因版本头失配而自动回滚。**
- 部署前停服备份：`/var/backups/buzhi-production/20261228T113948Z-975587/`；离线副本 `/root/buzhi-offhost-backups/20261228T113948Z-975587.tgz`；隔离恢复回执 `integrity=ok`、`foreignKeyErrors=0`、`allTablesEqual=true`、`tableCount=76`、`users=47`、`ledgerRows=1020`、`assetFiles=230`。
- 奖池导入：先演练后 `--apply --approved`；写入前备份 `/var/backups/buzhi-production/fortune-v2-before-import-20261228T114103Z.sqlite`；导入报告 `/var/backups/buzhi-production/fortune-v2-apply-20261228T114103Z.json`。
- 上线后数据库校验：`PRAGMA integrity_check=ok`、外键错误 0；启用 71、停用 2、权重合计 10000；66 条素材、1 条设置；库存 345 / 剩余 332；原有 5 个场次/56 条中奖/47 个用户/1020 条金币流水不变；新表记账与权益 0 行。
- 后台 API 校验：catalog `activeCount=71 / disabledCount=2 / weightSum=10000 / assets=66`；4 条揭晓文案存在；线上静态资源 `art-021/041/068/071.webp`、`fx-rarity-ur.webp`、`fate-stage.js`、`fate-show.html` 均 200。
- 新发布并开启的跨年场次：`1cbc1e6c-f60f-4b2b-a80f-dd8bb0c267d6`；`catalog=true, catalogVersion=2, enabled=true, revision=1`；`start=2026-12-28T12:00:00.000Z`（北京时间 2026-12-28 20:00），`end=2026-12-31T16:00:00.000Z`（北京时间 2027-01-01 00:00）；`limit=345, remaining=345, used=0`；池内 71 款。
- 说明：线上未做真实抽奖测试，避免消耗正式额度/库存/写入真实中奖记录；完整抽奖流程已在隔离环境以 57/57 实测，线上仅做读校验。
- 后续并发发布：19:51 另一发布把 `codex/oc-shop-v11-production`（`84ff13f`，父提交 `2e1de86`）部署为当前 release `oc-v11-release-84ff13f3739c7396e9f89725196a4619904061fe`；该版本合并包含本 V2，不是回退。在该版本上复验：`integrity=ok`、71/2/10000、66 素材、库存 345/332、场次 6 个（新场次 `1cbc1e6c` 仍 `catalog=true, enabled=true, remaining=345`），`art-021/041/068/071.webp`、`fx-rarity-ur.webp`、`fate-stage.js`、`fate-show.html` 均 200。
- 场次级支持独立权重与送审后的权重快照；库存按本次要求为全局库存，历史场次保留各自旧快照库存；不混用冬日扭蛋或 OC 商店库存。
- 历史未兑现中奖记录保持原状态，可由后台「中奖记录与履行」逐条人工兑现；新抽中的实体/整活任务仍按原状态流处理。

## 10. 正式场次权重与库存调整（2026-12-28 20:38，北京时间）

- 运营指令：将「整活任务及惩罚」19 款可重复整活任务权重提高到 **45%**，每款剩余库存补到至少 **10 次**。
- 调整前（约 20:36）：正式场次 `used=50`、`remaining=295`、`revision=1`；任务类权重合计 2590 / 10000（25.9%），其中 8 款售罄，实际有效概率合计约 18.7%；任务剩余库存合计 26。
- 权重处理：任务组 2590 → **4500**；其余四类按原比例从 7410 分摊 5500：虚拟奖励及特殊权益 2707、无厘头及整蛊奖励 2095、实体及福利奖励 513、命运特殊道具 185；合计精确 10000，最大余数法取整，每款均为正整数。
- 补货：19 款全部为 `kind=voluntary_task`、`user_limit=0`、启用、非无限，逐款补到剩余 10，共补 **164** 次；任务剩余合计 26 → **190**（总库存 40 → 204）；奖池整体库存 345/332 → 509/446。
- 执行：通过后台 API 完成 19 次 `catalog/stock`、1 次场次 `manage`（权重快照，`revision 1 → 2`，已用 50 / 剩余 295 不变）、1 次 `catalog/weights`（主档同步）；后台审计自动记录。
- 调整时点备份：`/var/backups/buzhi-production/fortune-adjust-before-20261228T123829Z.sqlite`（`integrity_check=ok`、外键检查通过）；调整报告：`/var/backups/buzhi-production/fortune-adjust-20261228T123849Z.json`。
- 调整后校验：场次 `revision=2`，五类权重为 4500/2707/2095/513/185，任务类有效概率合计 **45.0%**；19 款任务剩余库存均为 10；主档 71 启用 / 2 停用 / 权重 10000 / 任务类 4500；中奖记录未改写（调整时点仍为 50 条 / 剩余 295）。
- 操作台提示：场次 revision 已从 1 变为 2，**需点击一次「读取场次」刷新**，否则旧页面提交会返回 409 且不扣额度。后续抽奖会正常消耗库存（每款 10 是调整时点的数量）。
- 详细表格与审计 JSON：[docs/fortune-gacha-v2/SESSION_ADJUSTMENT_20261228.md](docs/fortune-gacha-v2/SESSION_ADJUSTMENT_20261228.md)、`session-adjustment-20261228.json`、`session-adjustment-20261228-plan.json`。

## 11. 全员等权与全部补库存（2026-12-28 20:45，北京时间）

- 运营指令：全部 71 款启用奖品补到每款至少 10 次剩余库存；所有奖品权重等权；售罄后权重处理保持现行 8:5 转基础金币规则。
- 补货：50 款库存低于 10 的奖品补到 10，共补 **427 次**；奖池总库存 509 → **936**，剩余库存 446 → **873**；售罄 0 款；19 款任务维持 10，金币＋50/＋100 剩余 93/90。
- 等权：整数权重 60 款 141、11 款 140（单款概率 1.41% / 1.40%，最大差约 0.01 个百分点）；分类权重：虚拟 2817、实体 1408、无厘头 2817、整活 2676、命运 282，合计 10000；五类实际概率 28.17 / 14.08 / 28.17 / 26.76 / 2.82%。整活任务类由 4500 回到按款数占比的 2676。
- 执行：50 次 `catalog/stock`、1 次场次 `manage`（`revision 2 → 3`，已用 50 / 剩余 295 不变）、1 次 `catalog/weights`（主档同步等权）。调整时点全部 71 款有库存，故名义概率=实际有效概率；每款最大差异 ≤0.01 个百分点。
- 调整前备份：`/var/backups/buzhi-production/fortune-equalize-before-20261228T124525Z.sqlite`；报告：`/var/backups/buzhi-production/fortune-equalize-20261228T124530Z.json`。
- 操作台需再次点击「读取场次」刷新至 `revision=3`。后续被抽中会正常消耗库存；按运营方选择，售罄后仍按现行 8:5 转基础金币，若需售罄后仍保持剩余在售奖品等概率，需另行改代码并上线。
- 详细记录：[docs/fortune-gacha-v2/SESSION_EQUAL_WEIGHT_20261228.md](docs/fortune-gacha-v2/SESSION_EQUAL_WEIGHT_20261228.md)、`session-equalize-20261228.json`、`session-equalize-20261228-plan.json`。

## 12. 整活任务 60% / 其他 40% 权重调整（2026-12-28 20:54，北京时间）

- 运营指令：把「整活任务及惩罚」19 款权重提高到 **60%**，其他奖品合计占 **40%**；不改库存，售罄规则沿用现行 8:5 转基础金币。
- 调整前（应用时点）：场次 `revision=3`、`used=83`、`remaining=262`、`limit=345`；全员等权（140/141）；分类权重 整活 2676 / 虚拟 2817 / 无厘头 2817 / 实体 1408 / 命运 282；71 款全部有库存（总库存 936 / 剩余 840，售罄 0）。
- 调整后：整活任务组 **6000（60.00%）**；其他四类按原比例分摊 4000：虚拟 **1540（15.40%）**、无厘头 **1537（15.37%）**、实体 **769（7.69%）**、命运 **154（1.54%）**；合计 10000。19 款任务单款权重 314–317（约 3.14%–3.17%），其余 52 款 76–77（约 0.76%–0.77%）。
- 执行：1 次场次 `manage`（`revision 3 → 4`，`enabled=true`，已用 83 / 剩余 262 不变）、1 次 `catalog/weights`（主档同步）。全部 71 款应用时有库存，故场次内整活任务实际有效概率合计 **60.0%**。
- 调整前备份：`/var/backups/buzhi-production/fortune-60-40-before-20261228T125418Z.sqlite`；报告：`/var/backups/buzhi-production/fortune-60-40-20261228T125427Z.json`。
- 操作台需点击一次「读取场次」刷新至 `revision=4`。本次未改库存；后续抽奖会消耗库存，若售罄仍按现行 8:5 转基础金币，此时有效概率会随售罄变化。
- 详细记录：[docs/fortune-gacha-v2/SESSION_WEIGHT_60_40_20261228.md](docs/fortune-gacha-v2/SESSION_WEIGHT_60_40_20261228.md)、`session-60-40-20261228.json`、`session-60-40-20261228-plan.json`。
