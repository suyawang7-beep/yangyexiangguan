# ASSET_INDEX.md — 不吱岛 2026 冬日庆典统一素材索引与缺口清单

> 已完成全部 5 份交接压缩包（`suyawang7-beep/buzhi-winter-handoff-2026`）的 SHA-256 校验与核对，并在服务端注册 **24 项后台可独立替换的冬日受管素材槽位**（[`server/winter/assets.mjs`](file:///home/antigravity/suyawang7-beep/yangyexiangguan-winter/server/winter/assets.mjs)）。

## 1. 首页星愿之树确切缺失素材清单（需美术补充）

已逐一复核全部 5 份交接包与仓库现有文件，确认 `不吱岛-星愿之树-最终部署交接包` 仅提供带 UI 文字的整图效果图（`art/final/home-day.png` 1672×941、`home-night.png` 1670×941），**以下素材确切缺失**。对应后台点位已提前在系统注册，美术补充后管理员上传即可即时生效、无需改代码：

| 序号 | 建议文件名 / 后台点位 | 用途与页面位置 | 建议尺寸 | 是否需要透明背景 | 分层与交付要求 | 优先级 |
|---|---|---|---|---|---|---|
| 1 | `winter-tree-day.webp`（后台点位 `decor/winter-tree-day.webp`） | 首页星愿之树 · 桌面白天无字主背景 | `1672 × 941`（16:9 横版，≤ 4 MB WebP） | 否（完整画面，不含顶部导航、文字、按钮、余额与愿签） | 必须为**无 UI 字样**的干净白天场景原画（保留树、雪岛、灯塔、水面与太阳位置，太阳居中约 x=86.3%, y=15.2%） | **P0 必补** |
| 2 | `winter-tree-night.webp`（后台点位 `decor/winter-tree-night.webp`） | 首页星愿之树 · 桌面夜晚无字主背景 | `1672 × 941`（与白天**严格同尺寸同构图**，≤ 4 MB WebP） | 否（完整画面，不含文字与 UI 按钮） | 与白天底图像素级对齐（仅光影、月亮、灯塔光束与水面反光变化），避免日夜切换抖动 | **P0 必补** |
| 3 | `winter-tree-mobile-day.webp`（后台点位 `decor/winter-tree-mobile-day.webp`） | 首页星愿之树 · 手机竖版白天背景（`<760px`） | `780 × 1400`（9:16 竖版，≤ 4 MB WebP） | 否（无文字无按钮） | 优先居中保留树冠、雪岛与水面，顶部留白给导航、底部留白给双按钮和三入口 | **P1 建议补**（缺失时自动居中裁切桌面版） |
| 4 | `winter-tree-mobile-night.webp`（后台点位 `decor/winter-tree-mobile-night.webp`） | 首页星愿之树 · 手机竖版夜晚背景（`<760px`） | `780 × 1400`（与手机白天同构图，≤ 4 MB WebP） | 否（无文字无按钮） | 与手机白天构图严格对齐 | **P1 建议补** |
| 5 | `winter-tree-tag.webp`（后台点位 `decor/winter-tree-tag.webp`） | 树枝挂点独立愿签图 | `120 × 220`（竖长挂签，≤ 500 KB WebP） | **是（透明底 PNG/WebP）** | 单枚带红绳挂孔的独立愿签，不含文字（文字由前端按已审核内容弹出） | **P1 建议补**（缺失时自动用液态玻璃愿签样式） |
| 6 | `winter-tree-stage-1..4.webp`（可选） | 树干枝叶 4 阶段成长分层（幼苗/展枝/挂愿/繁星） | `1200 × 900`（同锚点对齐） | **是（透明底）** | 若需真实阶段生长动效需与无树背景拆分；若 12/25 首日维持完整树静态显示，本项可放 P2 | **P2 可选** |
| 7 | 入口图标（3 枚 SVG）+ 环境音（1 份 MP3/OGG） | 底部「七日签到 / 冬日扭蛋机 / 不吱岛杂货铺」精细图标与右上音乐按钮 | SVG 矢量（24×24 viewBox）；音频 ≤ 2 MB | 图标需透明矢量 | 目前已用内置简洁线性 SVG 图标上线可用，音频暂不自动播放 | **P2 可选** |

> 另注：**运营正式商品与扭蛋奖品图**（1200×1200 透明 WebP `front`/`back`、480×480 `thumb`）需在 `/admin/v2/` →「纪念品素材」上传后绑定到商品与扭蛋奖池。

## 2. 已接入并验证通过的 32 项后台受管素材槽位（`server/winter/assets.mjs`）

- **星愿之树（5 项，等待美术上传）**：`decor/winter-tree-{day,night,mobile-day,mobile-night,tag}.webp`
- **七日签到（6 项，3 项默认 WebP 已落盘）**：`decor/winter-checkin-{scene,zhizhi,caicai,window,photo,prompt}.webp`
- **冬日扭蛋屋（10 项，默认 PNG 已落盘）**：`decor/winter-gacha-scene.webp` + `decor/winter-gacha-toy-{bird,cat,lighthouse,tree,house,star,zhizhi,caicai,prince}.webp`
- **周边商店（1 项，默认海岸图已落盘）**：`decor/winter-pool-coast.webp`
- **岛民事务所 & 个人中心（2 项，默认冬日 WebP 已落盘）**：`decor/winter-office-sea.webp`（261 KB）、`decor/winter-space-desk.webp`（171 KB）
- **岛民工坊自由编辑器（8 项，可独立热替换）**：`decor/studio-char-duo.webp`、`decor/studio-bg-{pearl,snow}.webp`、`decor/studio-frame-{pearl,polaroid}.webp`、`decor/studio-sticker-{ribbon,sparkle,badge}.webp`（未上传时自动使用内置高清透明图/矢量框或隐藏待补槽位）

## 3. 已接入的静态美术与自托管字体

- **扭蛋屋**：`ui-preview/assets/winter-gacha/{scene.png, title.svg, toys/*.png}`
- **周边池**：`ui-preview/assets/winter-pool/{coast.png, catalog.json, icons/01.png..24.png, fonts/title.ttf, fonts/mark.ttf, fonts/*-OFL.txt}`（正文复用站内分片霞鹜文楷 `signature.css`）
- **岛民空间辅助素材**：`ui-preview/assets/winter-space/{photo.png, bird.png, blue.webp, pink.webp, back.webp}`
- **冬日贝母主题**：`ui-preview/assets/winter-duo.png`（2.05 MB，建议上线前压制 WebP）、`ui-preview/assets/pearl-flake.svg`
- **3D 登岛导览（`/guide3d/`，静态托管，未改动原模型）**：
  - `ui-preview/guide3d/assets/archipelago_v2.glb`（6.53 MB，`model/gltf-binary`，`Cache-Control: public, max-age=86400`）
  - `ui-preview/guide3d/assets/textures/{rock_diffuse.jpg, rock_normal.jpg, shore.png}`
  - `ui-preview/guide3d/data/islands.json`（主岛 59 栋建筑坐标与聚焦元数据）
  - `ui-preview/guide3d/vendor/three/...`（自托管 Three.js 模块与 `draco_decoder.wasm`，无外链 CDN）
  - `ui-preview/guide3d/src/{main.js, dynamics.js, landmarks.js, guide-ui.js, guide-ui.css}`
  - 原版平面导览回滚文件：`ui-preview/guide-legacy.html`（已从原 `ui-preview/guide.html` 完整保留）
