# 实际测试结果与截图（2026-12-28）

## 1. 测试环境

- 主机：Windows；Node.js `v24.21.0`；无 Python、无 WSL、非管理员 symlink 权限。
- 所有应用测试使用**临时 SQLite**、**临时素材目录**和**合成岛民账号/余额**；未使用真实岛民账户、真实余额或生产数据库，未提交任何密钥/数据库。
- 浏览器：Google Chrome（Playwright `chromium`，headless）；测试服务器端口仅本机 `127.0.0.1`。
- 生产版本核对：`https://buzhi.click/health` 与响应头 `x-buzhi-revision` 均为 `69517db...`；本次以该 revision 为分支基线。

## 2. Node 自动化测试

### 2.1 本次新增/修改相关测试

```text
node --test tests/oc-shop-catalog.mjs
✔ OC shop catalog is isolated from winter gacha and live prank gacha        PASS

node --test tests/oc-shop-legacy-compat.mjs
✔ a legacy product+offer keeps its history and gains a one-time ...         PASS
```

`tests/oc-shop-catalog.mjs` 覆盖：

- 后台配置周边类型并回显到前台；OC 必须是真实存在；多 OC 关联；商店拒绝 `coins` 货币类商品；
- 商店商品发布不发布主档、主档改名/停用不影响商店快照和可购买性；
- 金币兑换、重复请求幂等、单人限购、库存扣减；
- 6 个并发相同请求对 1 件库存只产生 1 笔订单；
- 库存不足/超限购 409；余额与库存一致；
- 常规扭蛋奖品加入奖池不自动上架商店或进入直播；
- 福祸相依直播奖品发布不影响商店与常规奖池；主档停用后已发布直播场次仍按快照发奖；
- 商店下架不影响常规奖池/直播场次；
- 只读目录体检接口可用。

### 2.2 既有相关回归

```text
node --test tests/winter-commerce.mjs tests/winter-commerce-http.mjs \
  tests/winter-safety-and-http.mjs tests/winter-dropped-response.mjs \
  tests/winter-gacha-admin-and-concurrency.mjs tests/winter-gacha-pool-admin.mjs \
  tests/winter-cosmetics.mjs tests/live-gacha-ten.mjs
→ 12 tests, 12 PASS
```

### 2.3 全量 Node 测试

```text
node --test tests/*.mjs
→ tests 32, pass 30, fail 2
```

未通过的 2 项均为 `tests/winter-deploy-backup-drill.mjs` 的 Linux 部署演练：

```text
EPERM: operation not permitted, symlink .../opt/releases/... -> .../opt/current
```

原因：当前 Windows 主机没有创建符号链接的权限，且本机没有 Python（该演练依赖 Linux 部署脚本语义）。它们与本次 OC 商店/目录隔离改动无关；建议 GPT 在 Linux CI/隔离机复核这两项。

另：`python tests/backup-restore.py` 因本机没有 Python 无法执行（exit 9009），未伪造结果。

## 3. 浏览器端到端（隔离真实前台 + 后台）

测试脚本实际启动 `server/index.mjs`、走真实后台接口创建商品/分类/素材、登记并认证合成账号、插入测试金币，然后在 Chrome 中验证前台筛选、真实 UI 购买与后台管理界面。

**结果：23/23 检查通过，0 浏览器控制台错误，0 页面异常。**

关键实际值（合成测试）：

- 合成账号初始 5000 金币，UI 购买「围巾肥啾钥匙扣」88 金币 → 余额 4962；
- 该订单 1 笔，实体核销码状态 `pending`，核销码显示于前台详情；
- 该商品库存 12 → 已售 1 → 剩余 11；
- 商店公开目录 9 款（另有 1 款草稿仅后台可见）；旧扭蛋主档目录 0 款商店商品；测试环境常规扭蛋池当时为空；
- 桌面 1440 宽无横向溢出，手机 390 宽无横向溢出且商品网格为双列；
- 桌面/手机都带 `winter-pearl` 主题类；筛选（OC + 限定 / OC + 价格区间）实际返回正确商品。

完整报告：`deliverables/oc-shop-20261228/e2e-report.json`。

## 4. 截图清单

所有截图均在隔离测试服务器上实际运行后抓取，包含合成商品/合成账号，不代表生产现状。

| 文件 | 内容 |
|---|---|
| `01-desktop-shop-1440.png` | 桌面端 OC 商店：贝母主题、筛选条、类型栏、双列信息卡、选中商品票据面板 |
| `02-desktop-shop-detail-voucher-1440.png` | 前台详情弹窗：实物核销码、兑换须知、履约说明（真实 UI 购买后） |
| `03-mobile-shop-390.png` | 手机端 390 宽：紧凑双列、横向可滑动类型、筛选条、已拥有标记 |
| `04-mobile-shop-filtered-390.png` | 手机端筛选：OC=吱吱、价格 <=500，显示 2 款结果 |
| `05-admin-oc-shop-1440.png` | 后台「冬日庆典管理 → OC 周边商店」编辑表单、素材上传/预览、OC 多选、实时预览、货架 |
| `06-admin-shelf-audit-1440.png` | 后台货架、草稿/在售状态与「目录体检 · 旧商品待分类清单」 |

![桌面端商店](../../deliverables/oc-shop-20261228/01-desktop-shop-1440.png)

![手机端商店](../../deliverables/oc-shop-20261228/03-mobile-shop-390.png)

![后台管理](../../deliverables/oc-shop-20261228/05-admin-oc-shop-1440.png)

## 5. 验收项对照

| 验收项 | 结果 | 证据 |
|---|---|---|
| 1. 新增 OC 商店商品，不进入任何扭蛋池 | 通过 | 隔离测试、E2E 商店目录与旧主档目录拆分 |
| 2. 新增常规扭蛋奖品，不自动上架商店或进入直播池 | 通过 | 隔离测试 `gacha-prize-round-1` 断言无 offer、无直播场次，商店目录不变 |
| 3. 新增福祸相依奖品，不影响常规扭蛋与商店 | 通过 | 隔离测试 live-special 场次后常规奖池/商店目录不变 |
| 4. 三套目录库存、上下架、奖池互不影响 | 通过 | 主档停用仍可买商店、商店下架不影响奖池/直播 |
| 5. 金币兑换、重复提交、库存不足、限购、订单查询，余额库存一致 | 通过 | 隔离测试 + E2E UI 真实购买；查询 `winter/orders` 与后台库存 |
| 6. 原有资产、奖品、订单、账本、历史记录可用 | 通过 | 既有 12 项回归全绿；旧 offer/主档回填兼容测试 |
| 7. 桌面/手机/后台实际运行截图与视觉统一检查 | 通过 | 6 张截图 + 23 项 E2E 检查 |

> 未对生产执行上述操作；所有测试均在隔离环境完成。
