// Main island (island_01_main) building-to-feature mapping for Buzhi Island 3D guide.
// Every href points to an existing real page on buzhi.click (no fabricated routes).

export const CORE_LANDMARKS = [
  {
    building: 'harbor_arcade',
    shortLabel: '岛民事务所',
    title: '港口拱廊 · 岛民事务所',
    badge: '海风委托簿',
    description: '海滨广场正前方的双层石拱廊，办理每日默契试炼、每周观察日记与岛主特别委托。',
    href: '/office.html',
    ctaLabel: '进入岛民事务所',
  },
  {
    building: 'plaza_fountain',
    shortLabel: '登岛处',
    title: '海风喷泉广场 · 登岛处',
    badge: '通行证与认证',
    description: '踏上不吱岛的第一站，领取专属实体风格通行证、办理岛民认证或登录切换账号。',
    href: '/passport.html',
    ctaLabel: '前往登岛处',
  },
  {
    building: 'harbor_pavilion',
    shortLabel: '祈愿抽卡',
    title: '星愿圆顶亭 · 祈愿抽卡',
    badge: '卡池与扭蛋',
    description: '伴着海风许愿抽卡的圆顶亭台，抽取不吱岛限定角色与纪念卡面。',
    href: '/draw.html',
    ctaLabel: '前往祈愿抽卡',
    winterHref: '/winter-gacha.html',
    winterLabel: '冬日扭蛋屋',
  },
  {
    building: 'stall_west',
    shortLabel: '周边商店',
    title: '海滨集市摊棚 · 周边商店',
    badge: '常驻周边池',
    description: '海风集市的彩色摊棚，陈列不吱岛常驻周边池、徽章与限定数字/定制收藏。',
    href: '/winter-shop.html',
    fallbackHref: '/collection.html',
    ctaLabel: '逛逛周边商店',
  },
  {
    building: 'beach_pavilion',
    shortLabel: '每日签到',
    title: '白沙海亭 · 每日签到',
    badge: '登岛印章',
    description: '听着潮声在海滨圆亭盖下今日登岛印章，领取日常及庆典签到奖励。',
    href: '/checkin.html',
    ctaLabel: '前往每日签到',
    winterHref: '/winter-checkin.html',
    winterLabel: '冬日七日签到',
  },
  {
    building: 'harbor_warehouse_w',
    shortLabel: '藏品图鉴',
    title: '海港藏品馆 · 藏品图鉴',
    badge: '全岛卡册',
    description: '收纳全岛卡面与纪念品的石木库房，随时翻阅你的收藏进度与故事。',
    href: '/collection.html',
    ctaLabel: '查看藏品图鉴',
  },
  {
    building: 'glasshouse',
    shortLabel: '周边工坊',
    title: '半山玻璃温室 · 周边创作工坊',
    badge: '岛屿探索',
    description: '阳光洒落的半山透明温室，用岛民形象亲手创作独一无二的小岛周边。',
    href: '/studio/',
    ctaLabel: '进入周边创作工坊',
  },
  {
    building: 'lighthouse',
    shortLabel: '苦情气象局',
    title: '西岬望海灯塔 · 苦情气象局',
    badge: '海岛天色',
    description: '屹立在西侧礁岩上的红白灯塔，眺望整片不吱海域，看看此刻心里正下什么天气。',
    href: '/weather/',
    ctaLabel: '前往苦情气象局',
  },
  {
    building: 'harbor_house',
    shortLabel: '岛主信箱',
    title: '港口邮驿 · 岛主信箱',
    badge: '来信与留言',
    description: '紧邻港湾拱廊的小邮驿，查收岛主来信、领取奖励或寄出想说的话。',
    href: '/mailbox.html',
    ctaLabel: '打开岛主信箱',
  },
  {
    building: 'west_gazebo',
    shortLabel: '岛民回廊',
    title: '西坡海风凉亭 · 岛民人物回廊',
    badge: '岛民档案',
    description: '面向海湾的观景凉亭，认识生活在不吱岛的各位岛民与他们的日常片段。',
    href: '/islanders.html',
    ctaLabel: '逛逛岛民回廊',
  },
  {
    building: 'upper_cottage_a',
    shortLabel: '个人中心',
    title: '山坡小屋 · 岛民个人空间',
    badge: '档案与背包',
    description: '属于你的海岛小屋，查看岛民档案、物品背包、称号与周边兑换记录。',
    href: '/resident.html',
    ctaLabel: '回到个人中心',
  },
];

const EXACT_MAP = new Map(CORE_LANDMARKS.map((item) => [item.building, item]));

EXACT_MAP.set('lighthouse_cottage', {
  ...EXACT_MAP.get('lighthouse'),
  title: '灯塔守望小屋 · 苦情气象局',
  description: '灯塔脚下的守望小屋，记录着每日潮汐与海岛心情天气。',
});
EXACT_MAP.set('harbor_house_2', EXACT_MAP.get('harbor_house'));
EXACT_MAP.set('plaza_villa_west', {
  ...EXACT_MAP.get('harbor_house'),
  title: '广场西侧邮舍 · 岛主信箱',
});
EXACT_MAP.set('plaza_villa_east', {
  ...EXACT_MAP.get('harbor_house'),
  title: '广场东侧邮舍 · 岛主信箱',
});
EXACT_MAP.set('harbor_warehouse_e', {
  ...EXACT_MAP.get('harbor_warehouse_w'),
  title: '东港藏品库 · 藏品图鉴',
});

export function describeBuilding(name, type = '', winterState = { enabled: false, active: false }) {
  let base = EXACT_MAP.get(name);
  if (!base) {
    if (type === 'market_stall' || name.includes('stall')) {
      base = {
        ...EXACT_MAP.get('stall_west'),
        title: '海滨集市摊棚 · 周边商店',
      };
    } else if (type === 'warehouse') {
      base = EXACT_MAP.get('harbor_warehouse_w');
    } else if (type === 'quay_wall' || name.startsWith('quay_')) {
      base = {
        ...EXACT_MAP.get('plaza_fountain'),
        title: '不吱主码头 · 登岛处',
        description: '海船靠岸的石砌主码头，从这里办理登岛通行证、正式踏上不吱岛。',
      };
    } else if (type === 'beach_umbrella' || name.startsWith('umbrella_')) {
      base = {
        ...EXACT_MAP.get('beach_pavilion'),
        title: '南岸白沙滩 · 每日签到',
        description: '海风轻拂的南岸沙滩，来盖一枚今日登岛签到印章吧。',
      };
    } else if (type === 'lamp_post' || name.startsWith('lamp_')) {
      base = {
        title: '广场海风灯柱 · 返回不吱岛首页',
        badge: '港湾地标',
        description: '沿着亮着暖光的广场灯柱，随时可以回到不吱岛首页。',
        href: '/',
        ctaLabel: '返回不吱岛首页',
      };
    } else if (name.includes('cottage') || name.includes('meadow') || name.includes('upper')) {
      base = EXACT_MAP.get('upper_cottage_a');
    } else {
      base = {
        ...EXACT_MAP.get('upper_cottage_a'),
        title: '海湾岛民小屋 · 岛民个人空间',
        description: '散落在主岛海岸与山坡上的红蓝屋顶民居，点击前往你的专属个人空间。',
      };
    }
  }

  const winterEnabled = !!winterState?.enabled;
  const winterActive = !!winterState?.active;
  const mods = winterState?.modules || null;
  const modForHref = (href) => ({
    '/winter-shop.html': 'winter_shop',
    '/studio/': 'studio',
    '/winter-gacha.html': 'winter_gacha',
    '/winter-checkin.html': 'winter_checkin',
    '/office.html': 'office',
    '/resident.html': 'resident',
  }[href] || null);

  let resolvedHref = base.href === '/winter-shop.html' && !winterEnabled ? (base.fallbackHref || '/collection.html') : base.href;
  let resolvedCta = base.href === '/winter-shop.html' && !winterEnabled ? '查看藏品图鉴' : base.ctaLabel;
  let resolvedBadge = base.badge || '主岛地标';
  let locked = false;

  const primaryMod = modForHref(resolvedHref);
  if (primaryMod && mods && mods[primaryMod] && !mods[primaryMod].isOpen) {
    locked = true;
    resolvedBadge = mods[primaryMod].label || '即将开放';
    resolvedCta = mods[primaryMod].openAtBeijing ? `即将开放 · ${mods[primaryMod].openAtBeijing}` : '即将开放 · 敬请期待';
    resolvedHref = null;
  }

  const resolved = {
    building: name,
    title: base.title,
    badge: resolvedBadge,
    description: base.description,
    href: resolvedHref,
    ctaLabel: resolvedCta,
    locked,
    secondaryHref: null,
    secondaryLabel: null,
  };

  if (base.winterHref === '/winter-gacha.html' && winterEnabled && (!mods?.winter_gacha || mods.winter_gacha.isOpen)) {
    resolved.secondaryHref = '/winter-gacha.html';
    resolved.secondaryLabel = base.winterLabel;
  } else if (base.winterHref === '/winter-checkin.html' && winterEnabled && (!mods?.winter_checkin || mods.winter_checkin.isOpen)) {
    resolved.href = '/winter-checkin.html';
    resolved.ctaLabel = base.winterLabel;
    resolved.secondaryHref = '/winter-checkin.html';
    resolved.secondaryLabel = base.winterLabel;
  }

  return resolved;
}
