# DESIGN_SYSTEM.md — 不吱岛美术与冬日贝母 UI 规范

> 说明：本规范汇总自仓库现有样式/字体文档（`ui-preview/winter-theme.css`、`ui-preview/assets/fonts/README.md`）与用户指定的 2026 冬日庆典美术方向。**待接入 `"D:\不吱岛 · 2026 冬日庆典正式交付"` 中的定稿效果图后，需以交接包最新确认版本二次校验并补充细节。**

## 1. 品牌与视觉方向

- **风格定位**：日系二次元、冬日童话、轻手账风格；低饱和、透明感、呼吸感。
- **材质语言**：液态玻璃（Liquid Glass）+ 冬日贝母（Winter Pearl）珠光柔雾渐变。
- **IP 保留**：必须保留吱吱、菜菜、肥啾及岛民 OC 形象，严禁以通用模板替代原创立绘与手绘元素，严禁对卡面、画作、Canvas 导出图施加破坏色彩的滤镜（`winter-theme.css` 明确注释：`No filters on artwork, canvases, card faces or printed exports`）。

## 2. 冬日贝母色彩变量（现行代码 `ui-preview/winter-theme.css`）

| CSS 变量 | 色值 | 用途 |
|---|---|---|
| `--ink` | `#23385f` | 主文字（深雾霾蓝） |
| `--blue` | `#456498` | 强调蓝 |
| `--accent` | `#4c6197` | 交互强调色 |
| `--muted` | `#465e83` | 次级说明文字 |
| `--line` | `#ccd7ef` | 细描边/分隔线 |
| `--ice` | `#f5faff` | 冰川白底 |
| `--ocean` | `#afc9e8` | 冰川蓝 |
| `--iris` | `#c8b9e7` | 贝母淡紫光晕 |
| `--pearl` | `#f2dce9` | 贝母淡粉高光 |
| `--surface` | `#f8f5eeba` | 奶油白轻磨砂卡片面 |
| `--island-glass` | `linear-gradient(135deg,#ffffffac,#eaf6ff66 48%,#f6ebfc69 79%,#ffffffa3)` | 液态玻璃底面 |

## 3. 字体体系现状与目标对齐

所有字体必须**站内自托管**（禁止外部字体 CDN），并配置 `font-display: swap`：

| 用途（目标规范） | 指定字体 | 仓库现状 | 待处理事项 |
|---|---|---|---|
| **标题字体** | 站酷快乐体（ZCOOL KuaiLe） | 已有 `ui-preview/assets/fonts/buzhi-playful.woff2`（`Buzhi Playful`，SIL OFL 1.1），但当前仅为 **78 字子集**（仅覆盖首页主标题） | 接入冬日新标题前需按 `tools/build-heading-font.py` 扩展子集或使用交接包字体 |
| **商品名称** | 霞鹜漫黑（LXGW Marker Gothic） | **尚未入库** | 待核对交接包是否提供 WOFF2/TTF 及许可证，再以自托管方式接入 |
| **正文 / 手写** | 霞鹜文楷（LXGW WenKai） | 已自托管：`buzhi-hand.woff2`（标题子集）+ `signature/*.woff2`（149 分片全字库，`Buzhi Signature`）；当前全站正文仍默认 `Buzhi Rounded`（ChillRoundF v3.0） | 确认冬日新页面正文是否切换至霞鹜文楷分片或维持圆体 + 局部文楷 |

## 4. 换肤机制与性能红线

- **主题状态机**：`html.winter-on` 由 `/api/winter/festival` 返回的 `pearl` 字段驱动，支持后台三态切换：`auto`（跟随庆典时间窗）、`pearl`（常开预览）、`daily`（强制日常青绿）。
- **动效降级**：飘雪层 `#pearl-snow` 与跨年冰晶 `#winter-crystals` 均在 `body:has(.world[data-motion="off"])` 与 `@media (prefers-reduced-motion: reduce)` 下自动隐藏。
- **已知视觉风险**：
  1. `ui-preview/assets/winter-duo.png` 体积 2.15 MB，须在保留画质前提下转为 WebP 以优化移动端首屏加载。
  2. 首页 `.hero-art > img` 通过 CSS `content: url('/assets/winter-duo.png')` 替换时，若后台对 `decor/home-poster.webp` 设置过行内布局样式，需确保冬日图不被错误裁切或缩放。
