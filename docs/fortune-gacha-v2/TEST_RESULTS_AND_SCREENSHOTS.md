# 福祸相依 V2.0 功能测试结果与截图

- 日期：2026-12-28
- 分支：`codex/fortune-gacha-v2-20261228`
- 环境：Windows 本机 Node 24、临时 SQLite、独立 `ENABLE_WINTER_COMMERCE=1` 服务、Chrome 无头浏览器。
- 所有自动化测试使用临时目录与合成数据；测试结束清理临时目录。

## 1. 自动化测试

本轮（Gemini 素材 + 定稿开奖演出接入后）最终结果：**26/26 pass**。其中 V2 相关：配置 2/2、V2 模块 8/8、V2 HTTP 1/1，合计 11/11 通过。

```bash
node --test --test-concurrency=1 \
  tests/fortune-gacha-v2-config.mjs \
  tests/fortune-gacha-v2.mjs \
  tests/fortune-gacha-v2-http.mjs \
  tests/live-gacha-ten.mjs \
  tests/festival.mjs \
  tests/winter-tickets.mjs \
  tests/winter-commerce.mjs \
  tests/winter-commerce-http.mjs \
  tests/winter-safety-and-http.mjs \
  tests/oc-shop-catalog.mjs \
  tests/oc-shop-legacy-compat.mjs \
  tests/winter-gacha-admin-and-concurrency.mjs \
  tests/winter-gacha-pool-admin.mjs
# 26 tests / 26 pass / 0 fail
```

说明：一次性并发启动 13 个测试文件时，`winter-safety-and-http.mjs` 曾因固定测试端口争用启动失败；单独重跑 2/2 通过，串行 26/26 通过。该问题属于测试端口并发争用，不是业务逻辑失败。

本轮 `tests/fortune-gacha-v2-config.mjs` 新增/更新的断言：`config.assets.length === 66`；`assetStatus` 分布为 `existing-reusable 7 / gemini-v2 48 / missing 16`；021、068 绑定 Gemini 文件；022/041/068/071 四条揭晓文案。`tests/fortune-gacha-v2.mjs` / `-http.mjs` 中临时特效类型由旧 `glow` 改为 `trick`。

## 2. 覆盖项

| 需求 | 测试/证据 |
|---|---|
| 71 款数量、概率、分类、稀有度 | `fortune-gacha-v2-config.mjs`：71 启用、2 停用、权重 10000；5 分类与稀有度由单款明细重算 |
| 历史 20 款保护 | `fortune-gacha-v2.mjs`：历史 ID、中奖记录、待兑现记录、剩余库存保持；11 款旧 ID 不重复生成 |
| 无原始库存覆盖 | 导入只保留已有 `stock_remaining`；最终配置在生产备份副本上 22/22 历史库存一致 |
| 后台新增场次 | HTTP 测试：从正式奖池发布，默认关闭，`manage` 开启后 `revision` 与额度正确 |
| 库存扣减与售罄概率 | 模块/HTTP 测试：库存原子扣减；售罄权重 8:5 转入基础金币奖励；接收方售罄时回退 |
| 全部耗尽停止 | 生产备份副本模拟 332 抽耗尽 71 款；第 333 次 409，场次额度不扣 |
| 并发/重复抽奖 | 十连事务测试；同 `requestId` 重放不重复扣库存/发奖；改参 409；并发由 `BEGIN IMMEDIATE` 串行 |
| 自动发放/人工兑现 | 虚拟/特殊/金币/啾币自动入账；实体/整活任务经后台人工履行 |
| 权限 | 未授权管理员 403；非操作员 403；操作员绑定；recipient 认证校验 |
| 测试/正式隔离 | `preview` 只读：不扣额度、不扣库存、不写正式记录；排练窗口截图验证 |
| 金币/啾币独立记账 | `fortune_gacha_ledger`；金币同时计入现有金币账本；后台独立记账列表 |
| 特殊道具独立管理 | `fortune_gacha_entitlements`；中奖自动登记，后台可标记使用/过期/作废 |
| 素材替换 | 管理端 PNG/WebP 上传、按素材 ID 绑定、旧文件保留历史；结算画面读取当前素材 |
| Gemini V2 素材接入 | 59/59 张核对（1024×1024 RGBA、四角透明、边框 alpha≤16）；48 张奖品图 WebP + 11 张 FX WebP；源 PNG 107,277,129 bytes → 9,655,060 bytes；映射见 `docs/fortune-gacha-v2/GEMINI_ART_MAP.json` |
| 开奖演出接入 | `fate-show.html` + `fate-stage.js` 定稿组件；四种 fx 按分类自动匹配（可被后台 `effectType` 覆盖）；稀有度粒子 N/R/SR/SSR/UR = 10/16/26/36/46；3.16 秒开壳；揭晓文案/真实图片/脱敏昵称/demo；`skip()`/`reset()`；十连由操作台排队 |
| 音效同步 | 揭晓音效计时 3050→3160ms；保留静音开关与音量；切场/重置/跳过清理旧定时器与声音 |
| 后台逐款编辑 | `catalog/item`：稀有度、发放方式、金币/啾币数量、虚拟商品 ID、特效类型、实际奖励内容、描述、揭晓文案、限制、有效期、人工处理、跳过、启停；乐观锁 revision |
| 后台权重管理 | `catalog/weights`：逐款权重批量保存，启用项合计必须 10000；错误合计 400 且不落库 |
| 按场次独立奖池 | 同一主档可发布多个场次；`manage` 可按场次覆盖权重（0 可排除），不影响其他场次/全局主档 |
| 稀有度仅视觉 | 稀有度只用于揭晓卡徽标/光效，不参与二次概率抽取；概率只看权重与有效库存 |
| 冬日扭蛋/周边商店回归 | `festival`、`winter-commerce*`、`winter-safety`、`oc-shop-catalog`、`winter-gacha-*` 全部通过 |

## 3. 浏览器验收

真实隔离服务 + Chrome，8/8 检查通过：

- 正式奖池导入 71 款 / 10000 权重成功。
- 正式抽奖写入中奖记录，库存/额度变化符合预期。
- 后台正式奖池页面显示 71 款、5 分类、实际概率、售罄状态、权重输入与逐款编辑入口。
- 后台逐款编辑弹窗可正常打开（稀有度/发放方式/特效/实际奖励内容）。
- 直播操作台显示当前实际概率；手机端 390 宽度无横向溢出。
- 排练只读预览不新增正式中奖记录。

截图：

| 文件 | 内容 |
|---|---|
| `deliverables/fortune-gacha-v2/01-admin-catalog-1440.png` | 后台正式奖池、权重/库存维护、逐款编辑入口、从奖池新建场次、历史场次、中奖记录、独立记账、特殊道具权益 |
| `deliverables/fortune-gacha-v2/02-operator-1440.png` | 直播操作台：场次、代抽/十连、残留额度、当前实际概率、历史记录 |
| `deliverables/fortune-gacha-v2/03-operator-mobile-390.png` | 手机端操作台与可滚动概率区 |
| `deliverables/fortune-gacha-v2/04-operator-reveal-rehearsal.png` | 排练揭晓卡：稀有度徽标、分类、实际奖励内容、未上传素材占位图 |

### 3.1 定稿开奖演出全流程实测（本轮新增）

脚本：`work/reveal-flow-test.mjs`（真实隔离服务 + Chrome；通过操作台 UI 实际点击代抽，并在独立播报窗口 `screen.html#screen=...` 播放），结果 **57/57 检查通过**，输出保存于 `work/reveal-flow-test-output.txt`。

覆盖：

- 四类 fx 徽标：`雪啾送礼`（fortune）、`恭喜发财`（absurd）、`雪啾点名`（trick）、`命运逆转`（destiny）。
- 五档稀有度粒子数：N=10、R=16、SR=26、SSR=36、UR=46。
- 脱敏昵称（`揭**`）、来自配置的揭晓文案、真实奖品图片加载、正式中奖记录写入。
- 音效计时记录含 3160ms（单抽 start+3160+8×1000）；点击「跳过动画」后快速揭晓（实测约 1.6s）。
- 十连：发出 10 条 show、每条 sec=4、排队起始间隔约 7.3s、音效 ID 唯一、额度剩余 3；记录为“十连揭晓 10 抽”。
- 手机端 390 宽 `screen.html`：奖品、36 个粒子、图片均正常。

截图（本轮新增）：

| 文件 | 内容 |
|---|---|
| `deliverables/fortune-gacha-v2/05-reveal-fortune-sr.png` | 正式抽奖：fortune/雪啾送礼 SR 揭晓，26 粒子 |
| `deliverables/fortune-gacha-v2/06-reveal-absurd-ssr.png` | absurd/恭喜发财 SSR 揭晓，36 粒子 |
| `deliverables/fortune-gacha-v2/07-reveal-trick-sr.png` | trick/雪啾点名 SR 揭晓，26 粒子 |
| `deliverables/fortune-gacha-v2/08-reveal-destiny-ur.png` | destiny/命运逆转 UR 揭晓，46 粒子 |
| `deliverables/fortune-gacha-v2/09-ten-draw-queue.png` | 十连排队播报中的操作台 |
| `deliverables/fortune-gacha-v2/10-screen-mobile-390.png` | 手机端直播画面（390 宽） |

## 4. 生产备份副本演练

- 输入：`work/backups/fortune-v2/island-20261228-182500.sqlite`（只读来源，演练使用临时副本）
- 备份 SHA-256：`EB43D8B3D7E687A1BDB1A95F9CB40D1401007EE0D93C9B1E094EA09D2E83DC0D`
- 导入结果（本轮最终配置重跑）：71 启用 + 2 停用 / 73 行主档 / **66 素材** / 1 设置 / 权重 10000；库存总量 345 / 剩余 332。
- 历史表：5 个场次、56 条中奖记录、47 个用户、1020 条金币流水，导入前后行数完全一致。
- 历史库存：22 个历史名称（含 2 个停用）与最近一次真实场次剩余库存 22/22 一致。
- 332 抽模拟：71 款全部耗尽；第 333 次拒绝且场次剩余 168 不扣；无空奖。
- 初始有效概率：001 金币＋50 10.346%、002 金币＋100 5.654%（4 款历史售罄奖品权重已转入）。

## 5. 已知限制

- 最终表未附 49 款新增奖品库存；本次采用保守默认库存 2，基础金币奖励 001/002 各 100。可在后台或重导配置调整；重导不覆盖已有剩余库存。
- 当前 5 分类来自最终 71 款单款明细；早前 7 分类图表与明细不一致，未采用。
- Gemini V2 已接入 48 款奖品图 + 11 款 FX；剩余 16 款缺失（001/002/003/027/034/037/049/051/052/053/057/059/060/061/063/065），暂用占位图，不阻塞抽奖、库存与兑现。
- 手机端 `screen.html` 中定稿 stage 为 16:9 iframe，竖屏有上下黑边；如需竖屏满屏需额外改 stage 外壳，当前未改定稿演出。
- 历史未兑现记录不自动改写；仍由后台逐条人工兑现。
- 场次级可独立调整权重/排除奖品；库存按最终要求为全局共享库存，历史场次继续保留各自旧快照库存，不混用冬日扭蛋或 OC 商店库存。
- 正式部署、正式数据库导入与服务重启未执行，等待运营确认。
