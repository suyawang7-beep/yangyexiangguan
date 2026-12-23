# PROJECT_STATUS.md — 2026 冬日庆典真实开发进度

- **最后核验时间**：2026-12-23
- **活动目标开放日**：2026-12-25（活动周期 2026-12-25 至 2026-12-31，北京时间）
- **当前冲刺分支**：`antigravity/winter-sprint-20261223`（基于 `origin/codex/winter-pearl-20261222` `0e5de0f`，未合并 `main`、未触碰生产）

## P0 模块完成状态（12/25 上线必保）

| 模块 | 状态 | 已完成与实测详情 | 剩余上线前置项 |
|---|---|---|---|
| **超时/丢响应幂等重放加固** | **实测通过** | `winter-gacha.js`、`winter-shop.js`、`winter-theme.js` 在发起扣券/扣币请求前持久化原 `requestId` 与完整请求参数至 `sessionStorage`；网络超时/断连后锁定新交易并转为「核实上次结果」，使用原参数幂等核实后方解锁。`tests/winter-dropped-response.mjs` 使用真实 TCP 故障注入代理验证“提交成功但响应丢失”场景 100% 幂等恢复、零二次扣款/扣券。 | 无代码遗留 |
| **腾讯云发布、备份与隔离恢复演练** | **实测通过** | 从 `origin/main` 补齐并适配 `deploy/tencent/{backup-production.sh,restore-backup.py,inspect-production.sh,winter-deploy.py,winter-verify.py,README.md}`、`tools/prepare-release.mjs` 与 `tests/backup-restore.py`。`tests/winter-deploy-backup-drill.mjs` 在完全隔离临时目录走通“打包 → 停机一致性备份 → 离线校验恢复 → 原子切换与增量 10 表迁移 → 只读验收 → 关闭模块回滚”，原有业务表行与金币总额 100% 零变动。 | 等待用户明确授权后执行生产停机备份与发布 |
| **正式商品/奖池上架卫士与七日 500 金币 + 3 券核验** | **代码门禁就绪（待运营录入正式数据）** | 新增只读上线门禁 `tools/verify-winter-launch-config.mjs`（自动拦截测试/占位商品、空商店、空奖池、未绑定摆件、零库存、缺失实图与签到数值偏差）；`tests/winter-launch-readiness.mjs` 逐日模拟北京时间 `2026-12-25`..`2026-12-31`（含与常驻 `/api/checkin` 混签及跨零点边界），实证七日累计精确等于 **500 金币 + 3 券**。 | **上线阻塞项**：需运营在生产后台上传正式纪念品实图、配置并发布正式商品/库存/价格与正式扭蛋奖池概率，并运行门禁脚本取得 `GO` |
| **首页星愿之树 + 愿签热替换 + 日夜定时刷新** | **工程就绪（待补无字底图）** | `winter-tree.js`/`winter-tree.css` 已支持读取 `/api/assets-manifest` 的 `decor/winter-tree-tag.webp` 热替换透明愿签（后台上传即刻生效，并经自动化测试验证）；新增服务端时钟锚定的 60 秒定时刷新与 `visibilitychange` 同步，跨北京时间 `06:00`/`18:00` 自动切换日夜且自动感知热替换素材；后台 `homeMode='pearl'` 可零停服切回冬日贝母首页。 | 等待美术补充无字日/夜主背景与愿签透明图（未补齐前可用 `homeMode='pearl'` 应急上线） |
| **冬日扭蛋屋 + 周边商店 + 七日签到 + 8 标签后台** | **开发、并发与双端截图实测完成** | 桌面（1440×900）与手机（390×844）全页面真机渲染验收通过；已修复实测发现的 `/winter-shop.html` 手机端横向溢出（`minmax(0,1fr)`）、「查看详情 >」按钮文字对比度与手机端票根预览图高度问题。 | 待运营配置正式商品与奖池 |

## P1 模块完成状态

| 模块 | 状态 | 说明 |
|---|---|---|
| **岛民事务所（`/office.html`）与个人空间（`/resident.html`）** | **已完成冬日视觉升级并双端验收通过** | 保留原 URL、业务逻辑、委托规则与常驻资产，`html.winter-on` 下自动切换冬日贝母玻璃风格，切回 `日常青绿` 即秒级回滚。 |
| **自动化回归总览** | **全部通过** | 9 个 Node 测试套件共 **16/16 PASS** + `tests/backup-restore.py` PASS + 全部 JS/MJS/Python/Bash 语法校验通过。 |
