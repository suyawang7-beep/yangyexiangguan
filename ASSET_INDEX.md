# ASSET_INDEX.md — 不吱岛素材索引与页面对应关系

> 当前索引基于 `codex/winter-pearl-20261222` 仓库实况整理。**Windows 美术交接包（`"D:\不吱岛 · 2026 冬日庆典正式交付"`）尚未上传至云端工作区，收到后将把全部新增分层素材、周边图与印章图补充至本表。**

## 1. 冬日庆典新增静态素材（仓库已存在）

| 路径 | 大小 | 服务 URL | 使用位置 | 备注 / 风险 |
|---|---:|---|---|---|
| `ui-preview/assets/winter-duo.png` | 2,147,281 B (~2.05 MB) | `/assets/winter-duo.png` | 首页 `.hero-art > img`（`html.winter-on` 时通过 CSS `content: url(...)` 替换） | **体积偏大**，建议上线前压制为透明 WebP |
| `ui-preview/assets/pearl-flake.svg` | 1,189 B | `/assets/pearl-flake.svg` | 全站 `pointer:fine` 设备冬日贝母雪花光标（`winter-theme.css`） | 已通过 HTTP 200 验证 |

## 2. 既有全站受管素材点位（`server/index.mjs` `ASSET_NAMES`）

后台「素材上传及恢复」可热更新以下受管 WebP 点位（存储在 `ASSET_DIR`，不随冬日主题切换被覆盖）：

| 点位名称 | 访问路径 | 对应页面 / 位置 |
|---|---|---|
| `characters/zhizhi.webp` | `/assets/characters/zhizhi.webp` | 岛民回廊 / 角色展示（吱吱） |
| `characters/caicai.webp` | `/assets/characters/caicai.webp` | 岛民回廊 / 角色展示（菜菜） |
| `decor/home-background.webp` | `/assets/decor/home-background.webp` | 首页背景 |
| `decor/home-poster.webp` | `/assets/decor/home-poster.webp` | 首页主视觉图（冬日开启时由 `winter-duo.png` 视觉覆盖，原文件保留） |
| `decor/island-map.webp` | `/assets/decor/island-map.webp` | 登岛导览地图（`guide.html`） |
| `decor/office-background.webp` | `/assets/decor/office-background.webp` | 岛民事务所背景 |
| `decor/checkin-background.webp` | `/assets/decor/checkin-background.webp` | 每日签到页背景 |
| `decor/checkin-memorial.webp` | `/assets/decor/checkin-memorial.webp` | 每日签到纪念图 |
| `decor/post-office-background.webp` | `/assets/decor/post-office-background.webp` | 肥啾邮局背景 |
| `decor/collection-background.webp` | `/assets/decor/collection-background.webp` | 回忆收藏室背景 |
| `decor/mailbox-background.webp` | `/assets/decor/mailbox-background.webp` | 岛主信箱背景 |
| `cards/<cardId>.webp` | `/assets/cards/<cardId>.webp` | 60 张卡池卡面 |
| `oc/<ocId>.webp` | `/assets/oc/<ocId>.webp` | 岛民 OC 角色图 |

## 3. 冬日商品与纪念品受管素材库（`server/souvenir-assets.mjs` + `server/winter/commerce.mjs`）

- **上传入口**：`/admin/v2/` →「纪念品素材」（API：`POST /api/admin/souvenir-assets/save`），仅允许合法 WebP（≤ 4 MB），按内容 SHA-256 哈希落盘至 `ASSET_DIR/souvenirs/<64位hex>.webp`。
- **访问路径**：`/assets/souvenirs/<sha256>.webp`（`immutable` 长缓存）。
- **商品绑定点位**（`winter_products.assets` JSON）：
  - `front`：主图（建议 1200×1200 透明 WebP；留空则 `placeholder: true`）
  - `back`：背面图（建议 1200×1200 透明 WebP；后端已校验，后台表单当前尚未暴露输入框）
  - `thumb`：缩略图（建议 480×480 透明 WebP；后端已校验，后台表单当前尚未暴露输入框）
- **发布校验**：`publishProduct` 会逐一检查 `assets` 中引用的哈希文件在磁盘真实存在，缺文件直接拒绝发布（HTTP 409）。

## 4. 字体资产索引（`ui-preview/assets/fonts/`）

- `buzhi-rounded.woff2`（ChillRoundF v3.0，全局圆体）
- `buzhi-playful.woff2`（站酷快乐体 78 字子集）
- `buzhi-notice.woff2`（Noto Sans CJK SC Black 标题子集）
- `buzhi-hand.woff2`（霞鹜文楷标题子集）
- `signature.css` + `signature/*.woff2`（霞鹜文楷 149 分片全字库，用于实体通行证昵称）
- `霞鹜漫黑`：**待补充**

## 5. 待接收交接包素材清单（空缺待补）

以下类别需在收到 `"D:\不吱岛 · 2026 冬日庆典正式交付"` 后逐项盘点入表：
- [ ] 许愿树场景与日夜切换分层素材
- [ ] 雪啾冬日扭蛋机机身、旋钮、扭蛋球分层素材
- [ ] 不吱岛杂货铺货架/橱窗/肥啾收银员素材
- [ ] 七日登岛护照封面与 7 枚专属日期印章素材
- [ ] 首期虚拟周边商品图（`front` / `back` / `thumb`）与对应商品编号映射表
