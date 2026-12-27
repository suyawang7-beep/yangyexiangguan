// Real asset library catalog & canvas preset definitions for Buzhi Island Studio.
// Prioritizes existing site HD transparent assets and supports admin-replaceable slots via /api/assets-manifest.

export const STUDIO_CATEGORIES = [
  { id: 'oc', label: '岛民OC', hint: '来自岛民画廊，遵守创作授权' },
  { id: 'owned', label: '我的背包', hint: '已解锁的头像框、勋章与纪念品，点击直接入画' },
  { id: 'characters', label: '吱菜角色', hint: '高清透明角色与冬日限定' },
  { id: 'island', label: '肥啾与岛屿', hint: '肥啾、灯塔、小屋与岛标' },
  { id: 'stickers', label: '装饰贴纸', hint: '手绘透明贴纸与可调色印章' },
  { id: 'shapes', label: '图形元素', hint: '可调色/渐变几何底板、对话气泡与胶带' },
  { id: 'frames', label: '边框', hint: '透明相框、纪念卡与花边' },
  { id: 'backgrounds', label: '背景', hint: '渐变底色、纹理、实景海岛与透明底' },
  { id: 'text', label: '文字', hint: '横排、竖排、弧形徽章字与多种字体' },
  { id: 'upload', label: '个人上传', hint: '仅保存在本机浏览器，不上传服务器' },
];

export const STUDIO_FONTS = {
  rounded: { name: '小岛圆体', family: '"Buzhi Rounded", sans-serif', url: '/assets/fonts/buzhi-rounded.woff2', format: 'woff2', mime: 'font/woff2' },
  zcool: { name: '站酷快乐体', family: '"ZCOOL KuaiLe", "Buzhi Playful", sans-serif', url: '/assets/winter-pool/fonts/title.ttf', format: 'truetype', mime: 'font/ttf' },
  mark: { name: '霞鹜漫黑', family: '"LXGW Marker Gothic", sans-serif', url: '/assets/winter-pool/fonts/mark.ttf', format: 'truetype', mime: 'font/ttf' },
  wenkai: { name: '霞鹜文楷', family: '"Buzhi Signature", "KaiTi", serif', url: null },
  hand: { name: '岛屿手写', family: '"Buzhi Hand", "KaiTi", serif', url: '/assets/fonts/buzhi-hand.woff2', format: 'woff2', mime: 'font/woff2' },
  system: { name: '清晰黑体', family: '"Microsoft YaHei", "PingFang SC", sans-serif', url: null },
  song: { name: '典雅宋体', family: '"SimSun", "Songti SC", serif', url: null },
  kai: { name: '手写楷体', family: '"KaiTi", "STKaiti", serif', url: null },
  mono: { name: '等宽字体', family: '"Consolas", "Microsoft YaHei", monospace', url: null },
};

// Preserves legacy p: 0..4 indices for 100% draft/project backward compatibility + p: 5 freeform custom canvas.
export const CANVAS_PRESETS = [
  { id: 0, name: '圆形徽章', short: '圆徽章', mm: [58, 58], vb: [600, 600], rotatable: false, defaultClear: false },
  { id: 1, name: '透明扇', short: '透扇', mm: [170, 235], vb: [600, 830], rotatable: false, defaultClear: true },
  { id: 2, name: '收藏小卡', short: '小卡', mm: [55, 85], vb: [600, 928], rotatable: true, defaultClear: false },
  { id: 3, name: '拍立得', short: '拍立得', mm: [54, 86], vb: [600, 956], rotatable: true, defaultClear: false },
  { id: 4, name: '心形徽章', short: '心形章', mm: [60, 56], vb: [600, 560], rotatable: false, defaultClear: false },
  { id: 5, name: '自由画布', short: '自定义', mm: null, vb: [600, 600], rotatable: true, defaultClear: false },
];

export const FREEFORM_SIZES = [
  { label: '1:1 方形', w: 1200, h: 1200 },
  { label: '3:4 竖卡', w: 900, h: 1200 },
  { label: '4:3 横卡', w: 1200, h: 900 },
  { label: '16:9 横幅', w: 1600, h: 900 },
  { label: '9:16 手机壁纸', w: 1080, h: 1920 },
  { label: '头像方图', w: 1000, h: 1000 },
];

export const BG_PALETTE = [
  '#ffffff',
  '#f8f5ef',
  '#e7f2fc',
  '#dceaf9',
  '#efe9fb',
  '#fbeaf2',
  '#a9dae5',
  '#c1c7ed',
  '#f7ccd9',
  '#ffdeac',
  '#b8e4d0',
  '#233554',
];

export const BG_GRADIENTS = [
  { label: '冬日贝母', c1: '#e6f3ff', c2: '#efe6fb', angle: 135 },
  { label: '星夜极光', c1: '#1a2b4c', c2: '#46588c', angle: 160 },
  { label: '樱霜雾粉', c1: '#fbe8f2', c2: '#dce9fb', angle: 135 },
  { label: '暖冬奶油', c1: '#fff7e8', c2: '#f6d8e3', angle: 145 },
  { label: '海湾晴空', c1: '#b8e4f6', c2: '#e9f6ff', angle: 180 },
  { label: '薄荷冰川', c1: '#d3f3ea', c2: '#d5e6fb', angle: 120 },
];

export const BG_PATTERNS = [
  { id: 'none', label: '无纹理' },
  { id: 'grid', label: '白格纹' },
  { id: 'dots', label: '波点' },
  { id: 'stars', label: '微星点' },
  { id: 'stripes', label: '斜条纹' },
];

export const SHAPE_PRESETS = [
  { id: 'rect', name: '圆角卡片', tag: '可调圆角', fill: '#e6f2ff', fill2: '#f1e8fc', useGrad: true, stroke: '#ffffff', strokeW: 4, rx: 18, r: 0.72, w: 240 },
  { id: 'circle', name: '正圆底板', tag: '徽章底', fill: '#dcebfa', fill2: '#efe7fb', useGrad: true, stroke: '#ffffff', strokeW: 4, rx: 0, r: 1, w: 200 },
  { id: 'star', name: '五角星', tag: '可调色', fill: '#ffe5a3', fill2: '#ffd080', useGrad: true, stroke: '#ffffff', strokeW: 3, rx: 0, r: 1, w: 140 },
  { id: 'heart', name: '甜心形状', tag: '可调色', fill: '#ffc2d4', fill2: '#ff9ebb', useGrad: true, stroke: '#ffffff', strokeW: 3, rx: 0, r: 0.94, w: 150 },
  { id: 'bubble', name: '对话气泡', tag: '配文字', fill: '#ffffff', fill2: '#eef5fe', useGrad: false, stroke: '#88a8d8', strokeW: 3.5, rx: 14, r: 0.72, w: 230 },
  { id: 'tape', name: '和纸胶带', tag: '半透明', fill: '#b8d7f7', fill2: '#d9ccf7', useGrad: true, stroke: '#ffffff', strokeW: 0, rx: 3, r: 0.3, w: 200, alpha: 0.78 },
  { id: 'ribbon', name: '标题丝带', tag: '装饰条', fill: '#799dd4', fill2: '#9a8fd6', useGrad: true, stroke: '#ffffff', strokeW: 2.5, rx: 0, r: 0.34, w: 250 },
  { id: 'diamond', name: '星芒菱形', tag: '点缀', fill: '#ffffff', fill2: '#d5e7ff', useGrad: true, stroke: '#87a8d8', strokeW: 2.5, rx: 0, r: 1, w: 110 },
];

export const IMAGE_MASKS = [
  { id: 'none', label: '原图' },
  { id: 'rounded', label: '圆角卡' },
  { id: 'circle', label: '正圆' },
  { id: 'heart', label: '心形' },
  { id: 'arch', label: '拱门窗' },
];

export const IMAGE_FILTER_PRESETS = [
  { id: 'none', label: '原色', brightness: 100, contrast: 100, saturate: 100 },
  { id: 'winter', label: '冬日冷蓝', brightness: 104, contrast: 106, saturate: 88 },
  { id: 'cream', label: '奶油柔光', brightness: 108, contrast: 92, saturate: 92 },
  { id: 'vivid', label: '鲜明印制', brightness: 103, contrast: 112, saturate: 122 },
  { id: 'retro', label: '复古拍立得', brightness: 104, contrast: 96, saturate: 72 },
];

export const TEXT_PRESETS = [
  { label: '冬日主标题', text: '不吱岛 · 冬日来信', font: 'zcool', fontSize: 38, fontWeight: 400, color: '#2b4771', outline: '#ffffff', outlineWidth: 3.4, tracking: 1.5, w: 120 },
  { label: '徽章弧形字', text: 'BUZHI ISLAND · WINTER 2026', font: 'mark', fontSize: 22, fontWeight: 400, color: '#395a8c', outline: '#ffffff', outlineWidth: 2.4, tracking: 2.2, w: 120, textMode: 'arc-up', arcRadius: 145 },
  { label: '竖排手账签', text: '初雪与海风', font: 'wenkai', fontSize: 26, fontWeight: 400, color: '#355078', outline: '#ffffff', outlineWidth: 2.2, tracking: 2.5, w: 115, textMode: 'vertical' },
  { label: '手账正文', text: '把今天的海风和雪花寄给你', font: 'wenkai', fontSize: 24, fontWeight: 400, color: '#39557e', outline: '#ffffff', outlineWidth: 2.2, tracking: 0.8, w: 115 },
  { label: '圆体标签', text: '一起上岛吧', font: 'rounded', fontSize: 30, fontWeight: 700, color: '#2b4771', outline: '#fffdf9', outlineWidth: 0, tracking: 1, w: 115, textBg: true, textBgColor: '#ffffff' },
  { label: '手写落款', text: '2026.12.25 · 不吱岛留念', font: 'hand', fontSize: 22, fontWeight: 400, color: '#5c6f94', outline: '#ffffff', outlineWidth: 2.0, tracking: 0.6, w: 115 },
];

function svgDataUrl(svg) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.trim());
}

// Built-in crisp transparent decorative frames (used directly or as fallback before admin uploads WebP frames)
export const BUILTIN_FRAMES = {
  pearlLace: svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800">
      <defs>
        <linearGradient id="pl" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fffdf9"/>
          <stop offset="45%" stop-color="#d9ebfb"/>
          <stop offset="100%" stop-color="#e9e0fb"/>
        </linearGradient>
      </defs>
      <rect x="24" y="24" width="752" height="752" rx="46" fill="none" stroke="url(#pl)" stroke-width="24"/>
      <rect x="44" y="44" width="712" height="712" rx="34" fill="none" stroke="#ffffff" stroke-width="4" stroke-dasharray="10 8" opacity="0.92"/>
      <g fill="#ffffff" stroke="#8aa8d6" stroke-width="2.5">
        <path d="M72 48 Q78 68 98 74 Q78 80 72 100 Q66 80 46 74 Q66 68 72 48 Z"/>
        <path d="M728 48 Q734 68 754 74 Q734 80 728 100 Q722 80 702 74 Q722 68 728 48 Z"/>
        <path d="M72 700 Q78 720 98 726 Q78 732 72 752 Q66 732 46 726 Q66 720 72 700 Z"/>
        <path d="M728 700 Q734 720 754 726 Q734 732 728 752 Q722 732 702 726 Q722 720 728 700 Z"/>
      </g>
    </svg>
  `),
  polaroid: svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 760">
      <path fill="#fffdf9" fill-rule="evenodd" d="M0 0 H600 V760 H0 Z M38 38 H562 V582 H38 Z"/>
      <rect x="38" y="38" width="524" height="544" fill="none" stroke="#d5e2f1" stroke-width="3"/>
      <rect x="2" y="2" width="596" height="756" fill="none" stroke="#dce7f4" stroke-width="4"/>
      <text x="300" y="688" text-anchor="middle" fill="#6f87ab" font-family="serif" font-size="22" letter-spacing="4">BUZHI ISLAND · WINTER</text>
    </svg>
  `),
  ribbonWindow: svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 900">
      <defs>
        <linearGradient id="rw" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f7fbff" stop-opacity="0.96"/>
          <stop offset="100%" stop-color="#efe8fb" stop-opacity="0.96"/>
        </linearGradient>
      </defs>
      <path fill="url(#rw)" fill-rule="evenodd" d="M0 0 H700 V900 H0 Z M54 110 A296 296 0 0 1 646 110 V820 H54 Z"/>
      <path d="M54 110 A296 296 0 0 1 646 110 V820 H54 Z" fill="none" stroke="#99b3da" stroke-width="5"/>
      <path d="M68 122 A282 282 0 0 1 632 122 V806 H68 Z" fill="none" stroke="#ffffff" stroke-width="3" stroke-dasharray="8 8"/>
      <circle cx="350" cy="48" r="10" fill="#ffffff" stroke="#8ea9d8" stroke-width="3"/>
    </svg>
  `),
  starlightCircle: svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800">
      <circle cx="400" cy="400" r="368" fill="none" stroke="#ffffff" stroke-width="14" opacity="0.95"/>
      <circle cx="400" cy="400" r="348" fill="none" stroke="#9db8e3" stroke-width="4" stroke-dasharray="14 10"/>
      <circle cx="400" cy="400" r="382" fill="none" stroke="#c8bfe9" stroke-width="3" opacity="0.85"/>
      <g fill="#ffffff" stroke="#85a2d1" stroke-width="2">
        <path d="M400 10 Q406 32 428 38 Q406 44 400 66 Q394 44 372 38 Q394 32 400 10 Z"/>
        <path d="M400 734 Q406 756 428 762 Q406 768 400 790 Q394 768 372 762 Q394 756 400 734 Z"/>
      </g>
    </svg>
  `),
};

function resolvedUrl(slot, fallback, manifest) {
  const hasSlot = Boolean(slot && manifest?.assets?.[slot]);
  if (hasSlot) {
    const v = manifest?.versions?.[slot];
    return `/assets/${slot}${v ? '?v=' + v : ''}`;
  }
  return fallback || null;
}

export function buildAssetLibrary(manifest = {}) {
  const characters = [];
  if (manifest?.assets?.['characters/zhizhi.webp']) {
    characters.push({
      id: 'char-zhizhi-official',
      name: '吱吱官方立绘',
      url: resolvedUrl('characters/zhizhi.webp', null, manifest),
      tag: '高清透明',
      defaultWidth: 320,
      roleLike: true,
    });
  }
  if (manifest?.assets?.['characters/caicai.webp']) {
    characters.push({
      id: 'char-caicai-official',
      name: '菜菜官方立绘',
      url: resolvedUrl('characters/caicai.webp', null, manifest),
      tag: '高清透明',
      defaultWidth: 320,
      roleLike: true,
    });
  }
  characters.push(
    {
      id: 'char-zhizhi-winter',
      name: '吱吱 · 冬日徽章',
      url: resolvedUrl('decor/winter-checkin-zhizhi.webp', '/assets/decor/winter-checkin-zhizhi.webp', manifest),
      tag: '透明高清',
      defaultWidth: 280,
      roleLike: true,
    },
    {
      id: 'char-caicai-winter',
      name: '菜菜 · 冬日徽章',
      url: resolvedUrl('decor/winter-checkin-caicai.webp', '/assets/decor/winter-checkin-caicai.webp', manifest),
      tag: '透明高清',
      defaultWidth: 280,
      roleLike: true,
    },
    {
      id: 'char-duo-winter',
      name: '吱菜 · 冬日双人',
      url: resolvedUrl('decor/studio-char-duo.webp', '/assets/winter-duo.png', manifest),
      tag: '透明高清',
      defaultWidth: 360,
      roleLike: true,
    },
    {
      id: 'char-zhizhi-toy',
      name: '雪日吱吱摆件',
      url: resolvedUrl('decor/winter-gacha-toy-zhizhi.webp', '/assets/winter-gacha/toys/zhizhi.png', manifest),
      tag: '透明挂件',
      defaultWidth: 230,
      roleLike: true,
    },
    {
      id: 'char-caicai-toy',
      name: '雪日菜菜摆件',
      url: resolvedUrl('decor/winter-gacha-toy-caicai.webp', '/assets/winter-gacha/toys/caicai.png', manifest),
      tag: '透明挂件',
      defaultWidth: 230,
      roleLike: true,
    },
    {
      id: 'char-zhizhi-vec',
      name: '吱吱 · Q版矢量',
      vectorKind: 'a',
      tag: '矢量角色',
      defaultWidth: 250,
      roleLike: true,
    },
    {
      id: 'char-caicai-vec',
      name: '菜菜 · Q版矢量',
      vectorKind: 'b',
      tag: '矢量角色',
      defaultWidth: 250,
      roleLike: true,
    },
  );

  const island = [
    { id: 'isl-bird', name: '围巾肥啾', url: resolvedUrl('decor/winter-gacha-toy-bird.webp', '/assets/winter-gacha/toys/bird.png', manifest), tag: '高清透明', defaultWidth: 200 },
    { id: 'isl-cat', name: '毛帽屁宝', url: resolvedUrl('decor/winter-gacha-toy-cat.webp', '/assets/winter-gacha/toys/cat.png', manifest), tag: '高清透明', defaultWidth: 200 },
    { id: 'isl-prince', name: '雪啾小王子', url: resolvedUrl('decor/winter-gacha-toy-prince.webp', '/assets/winter-gacha/toys/prince.png', manifest), tag: '高清透明', defaultWidth: 200 },
    { id: 'isl-lighthouse', name: '初雪灯塔', url: resolvedUrl('decor/winter-gacha-toy-lighthouse.webp', '/assets/winter-gacha/toys/lighthouse.png', manifest), tag: '高清透明', defaultWidth: 210 },
    { id: 'isl-tree', name: '圣诞许愿树', url: resolvedUrl('decor/winter-gacha-toy-tree.webp', '/assets/winter-gacha/toys/tree.png', manifest), tag: '高清透明', defaultWidth: 220 },
    { id: 'isl-house', name: '岛主小屋', url: resolvedUrl('decor/winter-gacha-toy-house.webp', '/assets/winter-gacha/toys/house.png', manifest), tag: '高清透明', defaultWidth: 210 },
    { id: 'isl-star', name: '暖冬星星', url: resolvedUrl('decor/winter-gacha-toy-star.webp', '/assets/winter-gacha/toys/star.png', manifest), tag: '高清透明', defaultWidth: 165 },
    { id: 'isl-mark', name: '不吱岛岛标', url: '/assets/island-mark.svg', tag: '品牌徽标', defaultWidth: 150, isSvg: true },
    { id: 'isl-mini', name: '海岛剪影', url: '/assets/island.svg', tag: '岛屿图标', defaultWidth: 190, isSvg: true },
  ];

  const stickers = [];
  for (const [slot, id, name] of [
    ['decor/studio-sticker-ribbon.webp', 'st-slot-ribbon', '丝带蝴蝶结'],
    ['decor/studio-sticker-sparkle.webp', 'st-slot-sparkle', '贝母星光'],
    ['decor/studio-sticker-badge.webp', 'st-slot-badge', '冬日邮戳'],
  ]) {
    if (manifest?.assets?.[slot]) {
      stickers.push({ id, name, url: resolvedUrl(slot, null, manifest), tag: '工坊限定', defaultWidth: 165 });
    }
  }
  stickers.push(
    { id: 'st-bottle', name: '漂流瓶', url: '/assets/pencil/bottle.png', tag: '手绘贴纸', defaultWidth: 140 },
    { id: 'st-shell', name: '海边贝壳', url: '/assets/pencil/shell.png', tag: '手绘贴纸', defaultWidth: 140 },
    { id: 'st-stamp', name: '海风邮票', url: '/assets/pencil/stamp.png', tag: '手绘贴纸', defaultWidth: 140 },
    { id: 'st-letter', name: '来信信封', url: '/assets/pencil/letter.png', tag: '手绘贴纸', defaultWidth: 145 },
    { id: 'st-party', name: '庆典彩旗', url: '/assets/pencil/party.png', tag: '手绘贴纸', defaultWidth: 155 },
    { id: 'st-postcard', name: '小岛明信片', url: '/assets/pencil/postcard.png', tag: '手绘贴纸', defaultWidth: 210 },
    { id: 'st-flake', name: '贝母雪花', url: '/assets/pearl-flake.svg', tag: '冬日贴纸', defaultWidth: 110, isSvg: true },
    { id: 'st-vec-star', name: '星芒印章', vectorKind: 'star', tag: '可调色', defaultWidth: 100 },
    { id: 'st-vec-snow', name: '雪花印章', vectorKind: 'snow', tag: '可调色', defaultWidth: 100 },
    { id: 'st-vec-shell', name: '贝壳印章', vectorKind: 'shell', tag: '可调色', defaultWidth: 100 },
    { id: 'st-vec-cloud', name: '云朵印章', vectorKind: 'cloud', tag: '可调色', defaultWidth: 120 },
    { id: 'st-vec-tape', name: '手账胶带', vectorKind: 'tape', tag: '可调色', defaultWidth: 170 },
    { id: 'st-vec-scarf', name: '双人围巾', vectorKind: 'scarf', tag: '配饰', defaultWidth: 300 },
    { id: 'st-vec-love', name: '捧心手套', vectorKind: 'love', tag: '配饰', defaultWidth: 220 },
  );

  const frames = [
    {
      id: 'fr-pearl',
      name: '冬日贝母花边框',
      url: resolvedUrl('decor/studio-frame-pearl.webp', BUILTIN_FRAMES.pearlLace, manifest),
      tag: manifest?.assets?.['decor/studio-frame-pearl.webp'] ? '后台定制' : '透明边框',
      isFrame: true,
      isSvg: !manifest?.assets?.['decor/studio-frame-pearl.webp'],
    },
    {
      id: 'fr-polaroid',
      name: '拍立得相纸框',
      url: resolvedUrl('decor/studio-frame-polaroid.webp', BUILTIN_FRAMES.polaroid, manifest),
      tag: manifest?.assets?.['decor/studio-frame-polaroid.webp'] ? '后台定制' : '透明相纸',
      isFrame: true,
      isSvg: !manifest?.assets?.['decor/studio-frame-polaroid.webp'],
    },
    {
      id: 'fr-card',
      name: '纪念卡典雅框',
      url: '/assets/memory-card-frame.svg',
      tag: '站内原框',
      isFrame: true,
      isSvg: true,
    },
    {
      id: 'fr-celestial',
      name: '星轨魔法边框',
      url: '/assets/memory-card-celestial.svg',
      tag: '站内原框',
      isFrame: true,
      isSvg: true,
    },
    {
      id: 'fr-arch',
      name: '拱窗手账边框',
      url: BUILTIN_FRAMES.ribbonWindow,
      tag: '透明拱窗',
      isFrame: true,
      isSvg: true,
    },
    {
      id: 'fr-circle',
      name: '徽章星光圆框',
      url: BUILTIN_FRAMES.starlightCircle,
      tag: '圆形边框',
      isFrame: true,
      isSvg: true,
    },
  ];

  const backgrounds = [];
  if (manifest?.assets?.['decor/studio-bg-pearl.webp']) {
    backgrounds.push({ id: 'bg-slot-pearl', name: '贝母定制背景', url: resolvedUrl('decor/studio-bg-pearl.webp', null, manifest), tag: '后台定制', isBackground: true });
  }
  if (manifest?.assets?.['decor/studio-bg-snow.webp']) {
    backgrounds.push({ id: 'bg-slot-snow', name: '初雪海岛背景', url: resolvedUrl('decor/studio-bg-snow.webp', null, manifest), tag: '后台定制', isBackground: true });
  }
  backgrounds.push(
    { id: 'bg-office-sea', name: '冬日海湾远景', url: resolvedUrl('decor/winter-office-sea.webp', '/assets/decor/winter-office-sea.webp', manifest), tag: '冬日实景', isBackground: true },
    { id: 'bg-space-desk', name: '冬日临窗书桌', url: resolvedUrl('decor/winter-space-desk.webp', '/assets/decor/winter-space-desk.webp', manifest), tag: '冬日实景', isBackground: true },
    { id: 'bg-winter-coast', name: '冬日海岸集市', url: resolvedUrl('decor/winter-pool-coast.webp', '/assets/winter-pool/coast.png', manifest), tag: '冬日实景', isBackground: true },
    { id: 'bg-fusion-coast', name: '晴空海港风景', url: '/assets/fusion-coastal-scene-20261107.png', tag: '海岛实景', isBackground: true },
    { id: 'bg-weather-coast', name: '望海天色风景', url: '/assets/weather-coastal-scene-20261107.png', tag: '海岛实景', isBackground: true },
  );

  return { characters, island, stickers, frames, backgrounds };
}
