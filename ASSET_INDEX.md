# ASSET_INDEX.md — 不吱岛 2026 冬日庆典统一素材索引与缺口清单

> 已完成全部 5 份交接压缩包（`suyawang7-beep/buzhi-winter-handoff-2026`）的 SHA-256 校验与核对，并在服务端注册 **24 项后台可独立替换的冬日受管素材槽位**（[`server/winter/assets.mjs`](file:///home/antigravity/suyawang7-beep/yangyexiangguan-winter/server/winter/assets.mjs)）。

## 0. 2026-12-28 岛民 OC 周边商店 · 待 Gemini 补充的可替换槽位

已注册到 `server/winter/assets.mjs`，上传后 `/api/assets-manifest` 自动带版本号，页面热更新；未上传时使用现有素材或 CSS 兜底，不生成替代原画。

| 优先级 | 槽位 | 页面位置 | 建议规格 | 透明底 | 兜底 |
|---|---|---|---|---|---|
| P0 | `decor/oc-shop-background.webp` | 桌面全屏背景 | 1672×941 无字 WebP，≤4 MB | 否 | 既有 `assets/decor/winter-space-desk.webp` + 贝母渐变 |
| P0 | `decor/oc-shop-background-mobile.webp` | 手机竖屏背景 | 1080×1920 无字 WebP，≤4 MB | 否 | 桌面背景/现有临窗桌面图 |
| P1 | `decor/oc-shop-hero.webp` | 标题右侧店头装饰 | 1200×420 透明底 WebP | 是 | 纯贝母渐变，不含 UI 文字 |
| P1 | `decor/oc-shop-shelf.webp` | 商品网格背后货架纹理 | 1600×900 低对比半透明 WebP | 是/半透明 | CSS 玻璃层，不遮挡商品原色 |
| P2 | `decor/oc-shop-empty.webp` | 无结果/暂无商品空状态 | 800×600 透明底 WebP | 是 | 贝母渐变占位 |

- 旧 `decor/winter-pool-coast.webp` 槽位**兼容保留但已停用**，不再影响新商店视觉。
- 更详细说明与美术约束：[docs/oc-shop-20261228/ART_SLOTS_FOR_GEMINI.md](docs/oc-shop-20261228/ART_SLOTS_FOR_GEMINI.md)
- 商店验收/截图中临时使用的 `ui-preview/assets/winter-gacha/toys/*.png` 与 `winter-duo.png` 仅为合成测试素材，不作为正式商品素材提交。

## 1. 首页星愿之树确切缺失素材清单（需美术补充）

已逐一复核全部 5 份交接包与仓库现有文件，确认 `不吱岛-星愿之树-最终部署交接包` 仅提供带 UI 文字的整图效果图（`art/final/home-day.png` 1672×941、`home-night.png` 1670×941），**以下素材确切缺失**。对应后台点位已提前在系统注册，美术补充后管理员上传即可即时生效、无需改代码：

| 序号 | 建议文件名 / 后台点位 | 用途与页面位置 | 建议尺寸 | 是否需要透明背景 | 分层与交付要求 | 优先级 |
|---|---|---|---|---|---|---|
| 1 | `winter-tree-day.webp`（后台点位 `decor/winter-tree-day.webp`） | 首页星愿之树 · 桌面白天无字主背景 | `1672 × 941`（16:9 横版，201 KB WebP） | 否 | **✅ 已接入并实测**（像素级无字白天原画，后台上传可热替换） | 已完成 |
| 2 | `winter-tree-night.webp`（后台点位 `decor/winter-tree-night.webp`） | 首页星愿之树 · 桌面夜晚无字主背景 | `1672 × 941`（与白天像素级对齐，247 KB WebP） | 否 | **✅ 已接入并实测**（像素级无字夜晚原画，后台上传可热替换） | 已完成 |
| 3 | `winter-tree-mobile-day.webp`（后台点位 `decor/winter-tree-mobile-day.webp`） | 首页星愿之树 · 手机竖版白天背景（`<760px`） | `1080 × 1920`（9:16 竖版，160 KB WebP） | 否 | **✅ 已接入并实测**（来自 `e9297ad`，后台上传可热替换） | 已完成 |
| 4 | `winter-tree-mobile-night.webp`（后台点位 `decor/winter-tree-mobile-night.webp`） | 首页星愿之树 · 手机竖版夜晚背景（`<760px`） | `1080 × 1920`（与白天像素级对齐，220 KB WebP） | 否 | **✅ 已接入并实测**（来自 `e9297ad`，后台上传可热替换） | 已完成 |
| 5 | `tag-a~d.png` + `decor/winter-tree-tag.webp` | 树枝挂点 4 款透明愿签（雪花/花朵/弯月/四角星） | `220 × 440` 透明 PNG（原图 512×1024） | **是（透明底）** | **✅ 已接入并实测**（默认 4 款轮换摇曳，后台上传 `decor/winter-tree-tag.webp` 可统一热覆盖） | 已完成 |
| 6 | `feijiu-a~d.png` | 树畔雪地肥啾待机动画（待机/眨眼/歪头/抖翅） | `360 × 360` 透明 PNG（原图 1024×1024） | **是（透明底）** | **✅ 已接入并实测**（自然节拍待机 + 点击互动气泡 + 动效关闭自动静止） | 已完成 |
| 7 | `winter-tree-stage-1..4.webp`（可选） | 树干枝叶 4 阶段成长分层（幼苗/展枝/挂愿/繁星） | `1200 × 900`（同锚点对齐） | **是（透明底）** | 若需真实阶段生长动效需与无树背景拆分；12/25 首日可维持完整树静态显示 | **P2 可选** |

> 另注：**运营正式商品与扭蛋奖品图**（1200×1200 透明 WebP `front`/`back`、480×480 `thumb`）需在 `/admin/v2/` →「纪念品素材」上传后绑定到商品与扭蛋奖池。

## 2. 已接入并验证通过的 32 项后台受管素材槽位（`server/winter/assets.mjs`）

- **星愿之树（5 项，双端日/夜无字底图 + 4 款愿签 + 4 帧肥啾已 100% 落盘）**：`decor/winter-tree-{day,night,mobile-day,mobile-night,tag}.webp` + `ui-preview/assets/winter-tree/{tag-a..d,feijiu-a..d}.png`
- **七日签到（6 项，3 项默认 WebP 已落盘）**：`decor/winter-checkin-{scene,zhizhi,caicai,window,photo,prompt}.webp`
- **冬日扭蛋屋（10 项，默认 PNG 已落盘）**：`decor/winter-gacha-scene.webp` + `decor/winter-gacha-toy-{bird,cat,lighthouse,tree,house,star,zhizhi,caicai,prince}.webp`
- **周边商店（1 项，默认海岸图已落盘）**：`decor/winter-pool-coast.webp`
- **岛民事务所 & 个人中心（2 项，默认冬日 WebP 已落盘）**：`decor/winter-office-sea.webp`（261 KB）、`decor/winter-space-desk.webp`（171 KB）
- **岛民工坊自由编辑器（8 项，可独立热替换）**：`decor/studio-char-duo.webp`、`decor/studio-bg-{pearl,snow}.webp`、`decor/studio-frame-{pearl,polaroid}.webp`、`decor/studio-sticker-{ribbon,sparkle,badge}.webp`（未上传时自动使用内置高清透明图/矢量框或隐藏待补槽位）
- **永久扭蛋券素材（2 项，已落盘并支持后台热替换，加载失败自动回退 SVG）**：`decor/gacha-ticket-full.webp`（完整票券，1200×516 透明底，用于签到领奖、投券动效、资产详情弹窗）、`decor/gacha-ticket-icon.webp`（简化透明图标，256×256，用于顶部余额、签到、扭蛋屋、海风委托簿与个人中心资产栏）
- **星愿之树无树底图与动效几何（已落盘）**：`ui-preview/assets/winter-tree/bg-notree-{night,day,mobile-night,mobile-day}.webp`（像素级对齐无树原画，支撑双星聚合与星尘由无到有成树动画）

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

### 2026-12-27 首页声音
| 资源 | 用途 |
| --- | --- |
| `ui-preview/assets/winter-tree/bloom.mp3` | 双星开场、重播（用户主动开启才播放） |
| `ui-preview/assets/winter-tree/shore.mp3` | 可选低音量水声循环 |
| `ui-preview/assets/winter-tree/bird.mp3` | 肥啾互动（冷却） |
| `ui-preview/assets/winter-tree/wish.mp3` | 服务端成功接收心愿后的音效 |
