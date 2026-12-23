# ASSET_INDEX.md — 不吱岛 2026 冬日庆典统一素材索引

> 已完成对全部 5 份正式交付压缩包（`suyawang7-beep/buzhi-winter-handoff-2026`，全部 `SHA256SUMS` 100% 校验通过）的解压盘点，并将可独立部署的 3 个模块素材接入冲刺分支 `antigravity/winter-sprint-20261223`。

## 1. 五份交接包完整性与接入状态总表

| 交接包 | SHA256 校验 | 关键资产 | 接入状态 |
|---|---|---|---|
| `不吱岛-七日签到-最终部署交接包.zip` | 18/18 OK | 3 张默认 WebP（底图/吱吱金章/菜菜金章）+ 3 个可选覆盖槽位 + 日历页 | **已接入**（`/winter-checkin.html` + 6 个后台可替换槽位） |
| `不吱岛-冬日扭蛋屋-最终部署交接包.zip` | 29/29 OK | `scene.png` + `title.svg` + 9 款独立摆件 PNG + 物理引擎页 | **已接入**（`/winter-gacha.html` + 10 个后台 WebP 覆盖槽位） |
| `Buzhi-Pool.zip` | 完整可读 | `coast.png` + 24 张剪影 PNG + `catalog.json` + 站酷快乐体/霞鹜漫黑/霞鹜文楷 OFL 字体 | **已接入**（`/winter-shop.html` + 1 个后台海岸覆盖槽位，复用意有分片文楷避开 25 MB 原始 TTF） |
| `不吱岛-岛民事务所与岛民空间-1225部署交接包.zip` | 34/34 OK | `sea.webp`、`desk.webp`、`blue/pink/back.webp`、`photo/bird/house/lighthouse/tree/star/cat.png` | **已盘点，待规则确认后接入**（含新增 16 项冬日委托与 2 款卡面规则，不擅自覆盖线上 `/office.html` 与 `/resident.html`） |
| `不吱岛-星愿之树-最终部署交接包.zip` | 12/12 OK | 仅含带字整图定稿 `home-day.png`、`home-night.png`；无字日夜背景/竖版原画/树分层/独立愿签/图标/音频均标注「缺失（不生成、不冒充）」 | **已盘点，保留首页现状并等待无字分层素材或确认方案** |

## 2. 后台可独立替换的 17 项新增冬日受管素材点位（`server/winter/assets.mjs`）

全部通过 `/admin` → 素材上传及恢复 管理（仅接受 WebP ≤ 4 MB，自带历史版本备份与一键回退，通过 `/api/assets-manifest` 下发缓存版本）：

| 后台点位名 | 默认文件（未上传时回退） | 对应页面与位置 |
|---|---|---|
| `decor/winter-checkin-scene.webp` | `assets/decor/winter-checkin-scene.webp` (292 KB) | `/winter-checkin.html` 全屏日历底图（1672×941） |
| `decor/winter-checkin-zhizhi.webp` | `assets/decor/winter-checkin-zhizhi.webp` (524 KB) | `/winter-checkin.html` 25/27/29/31 日吱吱金章 |
| `decor/winter-checkin-caicai.webp` | `assets/decor/winter-checkin-caicai.webp` (540 KB) | `/winter-checkin.html` 26/28/30 日菜菜金章 |
| `decor/winter-checkin-window.webp` | （可选覆盖，默认沿用底图） | `/winter-checkin.html` 顶部窗外雪景（29:1） |
| `decor/winter-checkin-photo.webp` | （可选覆盖，默认沿用底图） | `/winter-checkin.html` 右侧拍立得合影（1.1:1） |
| `decor/winter-checkin-prompt.webp` | （可选覆盖，默认内置红章） | `/winter-checkin.html` 今日可签到日期格 |
| `decor/winter-gacha-scene.webp` | `ui-preview/assets/winter-gacha/scene.png` (1.9 MB) | `/winter-gacha.html` 主场景（1672×941） |
| `decor/winter-gacha-toy-bird.webp` | `ui-preview/assets/winter-gacha/toys/bird.png` | `/winter-gacha.html` 摆件 01 围巾肥啾 |
| `decor/winter-gacha-toy-cat.webp` | `ui-preview/assets/winter-gacha/toys/cat.png` | `/winter-gacha.html` 摆件 02 毛帽屁宝 |
| `decor/winter-gacha-toy-lighthouse.webp` | `ui-preview/assets/winter-gacha/toys/lighthouse.png` | `/winter-gacha.html` 摆件 03 初雪灯塔 |
| `decor/winter-gacha-toy-tree.webp` | `ui-preview/assets/winter-gacha/toys/tree.png` | `/winter-gacha.html` 摆件 04 圣诞许愿树 |
| `decor/winter-gacha-toy-house.webp` | `ui-preview/assets/winter-gacha/toys/house.png` | `/winter-gacha.html` 摆件 05 岛主小屋 |
| `decor/winter-gacha-toy-star.webp` | `ui-preview/assets/winter-gacha/toys/star.png` | `/winter-gacha.html` 摆件 06 暖冬星星 |
| `decor/winter-gacha-toy-zhizhi.webp` | `ui-preview/assets/winter-gacha/toys/zhizhi.png` | `/winter-gacha.html` 摆件 07 雪日吱吱 |
| `decor/winter-gacha-toy-caicai.webp` | `ui-preview/assets/winter-gacha/toys/caicai.png` | `/winter-gacha.html` 摆件 08 雪日菜菜 |
| `decor/winter-gacha-toy-prince.webp` | `ui-preview/assets/winter-gacha/toys/prince.png` | `/winter-gacha.html` 摆件 09 雪啾小王子 |
| `decor/winter-pool-coast.webp` | `ui-preview/assets/winter-pool/coast.png` | `/winter-shop.html` 底部冬日海岸场景 |

## 3. 新增静态资产与自托管字体

- **扭蛋屋静态资源**：`ui-preview/assets/winter-gacha/{scene.png, title.svg, toys/*.png}`
- **周边池静态资源**：`ui-preview/assets/winter-pool/{coast.png, catalog.json, icons/01.png..24.png}`
- **冬日贝母主题资源**：`ui-preview/assets/winter-duo.png`（2.05 MB，建议上线前压制 WebP）、`ui-preview/assets/pearl-flake.svg`
- **自托管字体与许可**：
  - 站酷快乐体：`ui-preview/assets/winter-pool/fonts/title.ttf`（1.5 MB，`ZCOOL-OFL.txt`）+ 原有首页子集 `ui-preview/assets/fonts/buzhi-playful.woff2`
  - 霞鹜漫黑：`ui-preview/assets/winter-pool/fonts/mark.ttf`（3.5 MB，`Marker-OFL.txt`）
  - 霞鹜文楷：复用站内已分片的 `ui-preview/assets/fonts/signature.css`（149 个 WOFF2 分片按需加载）与 `buzhi-hand.woff2`，未引入 25 MB 整包 `body.ttf`

## 4. 明确缺失素材（来自交接包自检清单，严禁伪造）

- **星愿之树**：无字日夜背景、竖版手机原画、树干枝叶阶段分层、独立愿签素材、底栏入口矢量图标、音频与水面动画。
- **运营正式奖品素材**：首期扭蛋奖品图与周边商店正式商品图尚未由运营上传至 `/admin/v2/` →「纪念品素材」（`/assets/souvenirs/<sha256>.webp`）。
