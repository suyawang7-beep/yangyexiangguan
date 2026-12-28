# 待 Gemini 补充的美术槽位 · 岛民 OC 周边商店

- 日期：2026-12-28
- 页面：`/winter-shop.html`（岛民 OC 周边商店）
- 后台入口：`/admin/v2/` →「素材管理」/「专题素材」中的受管素材上传区；槽位已在 `server/winter/assets.mjs` 注册，上传 `decor/oc-shop-*.webp` 后 `/api/assets-manifest` 自动带版本号，页面自动热替换。
- **不要重新生成整套旧站美术**；只需要补充以下可选槽位。未上传时全部有现有素材或 CSS 兜底，页面不会破图。

| 优先级 | 槽位 / 文件名 | 页面位置 | 建议尺寸 | 透明底 | 说明 / 兜底 |
|---|---|---|---|---|---|
| P0 | `decor/oc-shop-background.webp` | 桌面全屏背景 | 1672×941 无字 WebP（≤4 MB） | 否 | 冬日贝母色系：奶油白/冰川蓝/雾霾蓝/淡香芋紫；中央留出货架区域。未上传时用既有 `assets/decor/winter-space-desk.webp` + CSS 贝母渐变。 |
| P0 | `decor/oc-shop-background-mobile.webp` | 手机竖屏全屏背景 | 1080×1920 无字 WebP（≤4 MB） | 否 | 主体靠上，底部留白给双列商品卡片；避免横向小字。未上传时回退桌面背景/既有临窗桌面图。 |
| P1 | `decor/oc-shop-hero.webp` | 标题右侧/店头装饰 | 1200×420 透明底 WebP（≤4 MB） | 是 | 可放贝母、雪花、丝带、OC 侧颜剪影等装饰，**不要带价格/标题文字**；未上传时纯渐变。 |
| P1 | `decor/oc-shop-shelf.webp` | 商品网格背后的货架/展示台纹理 | 1600×900 低对比半透明 WebP（≤4 MB） | 是/半透明 | 只做轻纹理，不能遮挡商品插画原色；未上传时 CSS 玻璃层。 |
| P2 | `decor/oc-shop-empty.webp` | 筛选无结果/暂无商品空状态 | 800×600 透明底 WebP（≤4 MB） | 是 | 可爱的贝母空盒/雪地摊位即可；未上传时贝母渐变占位。 |

## 统一美术约束

1. 主色：奶油白、冰川蓝、雾霾蓝、淡香芋紫；少量香槟金点缀。降低大面积薄荷绿与厚重阴影。
2. 材质：通透贝母玻璃、轻薄白色描边、细腻虹彩、少量香槟金。
3. 不透明白色玻璃层不要压住商品卡原图；前端会对商品图保持原色，不套全页滤镜。
4. 文字、价格、按钮由代码渲染，美术图不要烘焙 UI 文案。
5. 上传后如需回滚，后台素材管理保留历史版本；本次素材槽位不改变商店商品/奖池/库存逻辑。

## 已复用的现有素材

- `assets/decor/winter-space-desk.webp`：桌面背景兜底。
- `assets/decor/winter-office-sea.webp`：可用于店头/背景的现有雪海素材（当前主要作事务所背景）。
- `ui-preview/assets/winter-gacha/toys/*.png`：验收时临时作为测试商品图，不会作为正式商品素材提交。
- `ui-preview/assets/winter-duo.png`：验收多 OC 商品时临时使用；正式商品需由运营上传受管素材。

## 相关代码位置

- 槽位注册：`server/winter/assets.mjs` 中的 `decor/oc-shop-*`。
- 前端读取：`ui-preview/winter-shop.js` 的 `loadAssetOverrides()`（仅读取 manifest 中已存在的槽位）。
- 前端样式：`ui-preview/winter-shop.css` 中的 `--shop-bg-art`、`--shop-bg-art-mobile`、`--shop-hero-art`、`--shop-shelf-art`、`--shop-empty-art`。
- 站点素材清单：`ASSET_INDEX.md` 新增章节。
