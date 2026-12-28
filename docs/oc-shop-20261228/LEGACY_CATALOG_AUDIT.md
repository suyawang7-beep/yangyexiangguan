# 冬日三套目录 · 只读体检报告

> 审计时间：2026-12-28（北京时间）。生产版本：`69517dbd6be55e35b309b0bc1ad588e8f4bd8e3d`（`x-buzhi-revision` 响应头，与 `/health` 同时核验）。
> 本报告使用公开只读接口（不读取真实岛民账户、余额、订单或数据库）：`/api/winter/catalog`、`/api/winter/festival`、`/api/winter/shop/offers`。
> 复现命令：`node tools/audit-oc-shop-catalog.mjs --public https://buzhi.click`；完整 JSON 快照见 `deliverables/oc-shop-20261228/legacy-catalog-audit.public.json`。
>
> **结论**：当前生产 16 个物品主档全部只标记 `gacha` 渠道，商店上架记录为 0，没有发现「同时标记商店+扭蛋」或「无渠道」的归属歧义商品。因此**没有需要从旧商店迁入 OC 商店的商品**，新商店将以空目录启动。
> 以下 3 项虽归属清晰（均为扭蛋主档），但需要运营者人工确认：`gacha-avatar-frame-0g5avfww`（吱菜双生，已停用但仍在常规扭蛋奖池）以及 `gacha-coins-0888v2z5`、`gacha-coins-ztc9i629`（已发布为扭蛋奖品但不在当前常规奖池）。本次代码与迁移**没有自动修改**这 3 项的渠道、奖池、停用状态或名称。

- 数据源：https://buzhi.click
- 物品主档：16 个
- 常规扭蛋奖池：14 项
- 商店上架记录：0 条
- 直播场次虚拟奖励映射：0 个
- 待人工确认：3 项

> 公开接口只暴露已发布商品与已发布商店上架记录；草稿与直播场次内虚拟奖励映射无法从公开接口读取。

## 待人工确认清单

### 吱菜双生（`gacha-avatar-frame-0g5avfww`）

- 类型 / 稀有度：avatar_frame / SSR
- 渠道：gacha
- 主档：已发布 · 已停用
- 常规扭蛋奖池：在池中 · 商店上架：无
- 原因：主档已停用但仍在常规扭蛋奖池

### 金币（`gacha-coins-0888v2z5`）

- 类型 / 稀有度：coins / N
- 渠道：gacha
- 主档：已发布
- 常规扭蛋奖池：不在池中 · 商店上架：无
- 原因：已发布为扭蛋奖品但不在当前常规扭蛋奖池

### 10（`gacha-coins-ztc9i629`）

- 类型 / 稀有度：coins / R
- 渠道：gacha
- 主档：已发布
- 常规扭蛋奖池：不在池中 · 商店上架：无
- 原因：已发布为扭蛋奖品但不在当前常规扭蛋奖池

## 全部物品主档

| 编号 | 名称 | 类型 | 稀有度 | 渠道 | 状态 | 扭蛋池 | 商店 | 备注 |
|---|---|---|---|---|---|---|---|---|
| `gacha-avatar-frame-0dt4fk8n` | 初雪登岛 | avatar_frame | SR | gacha | 已发布 | 在池 | — | — |
| `gacha-avatar-frame-0f5pokdg` | 星愿之树 | avatar_frame | UR | gacha | 已发布 | 在池 | — | — |
| `gacha-avatar-frame-0frxo5ia` | 极光之夜 | avatar_frame | UR | gacha | 已发布 | 在池 | — | — |
| `gacha-avatar-frame-0g5avfww` | 吱菜双生 | avatar_frame | SSR | gacha | 已发布/停用 | 在池 | — | 主档已停用但仍在常规扭蛋奖池 |
| `gacha-avatar-frame-0giek2pu` | 海风来信 | avatar_frame | SSR | gacha | 已发布 | 在池 | — | — |
| `gacha-avatar-frame-0h7qpsdi` | 雪绒奶芙 | avatar_frame | R | gacha | 已发布 | 在池 | — | — |
| `gacha-avatar-frame-0qpri8t2` | 吱菜双生 | avatar_frame | SSR | gacha | 已发布 | 在池 | — | — |
| `gacha-coins-0888v2z5` | 金币 | coins | N | gacha | 已发布 | — | — | 已发布为扭蛋奖品但不在当前常规扭蛋奖池 |
| `gacha-coins-0992gx8d` | 金币 | coins | N | gacha | 已发布 | 在池 | — | — |
| `gacha-coins-0ia6fcz4` | 金币 | coins | N | gacha | 已发布 | 在池 | — | — |
| `gacha-coins-0ip4jtxz` | 打卡补签 | makeup_checkin | R | gacha | 已发布 | 在池 | — | — |
| `gacha-coins-ztc9i629` | 10 | coins | R | gacha | 已发布 | — | — | 已发布为扭蛋奖品但不在当前常规扭蛋奖池 |
| `gacha-medal-0odundub` | 雪夜守望 | medal | SR | gacha | 已发布 | 在池 | — | — |
| `gacha-medal-0oyqtnsq` | 雪啾来信 | medal | R | gacha | 已发布 | 在池 | — | — |
| `gacha-medal-0q0bta00` | 冬日邮差 | medal | SR | gacha | 已发布 | 在池 | — | — |
| `gacha-souvenir-0ygmunxl` | 扭蛋券 | souvenir | N | gacha | 已发布 | 在池 | — | — |
