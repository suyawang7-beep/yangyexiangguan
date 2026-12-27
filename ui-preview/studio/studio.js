import {
  STUDIO_CATEGORIES,
  STUDIO_FONTS,
  CANVAS_PRESETS,
  FREEFORM_SIZES,
  BG_PALETTE,
  BG_GRADIENTS,
  BG_PATTERNS,
  SHAPE_PRESETS,
  IMAGE_MASKS,
  IMAGE_FILTER_PRESETS,
  TEXT_PRESETS,
  buildAssetLibrary,
} from './catalog.js';

const by = (id) => document.getElementById(id);
const esc = (v) => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const FONT_LICENSE = `© 2023 ChillType, with Reserved Font Name 'ChillRoundF' 'ChillRoundM'.\nLicensed under the SIL Open Font License, Version 1.1 (http://scripts.sil.org/OFL).`;

const LEGACY_SHAPES = [
  '<circle r="300"/>',
  '<path d="M-42 262A300 300 0 1 1 42 262Q18 265 19 310L27 478Q0 512 -27 478L-19 310Q-18 275 -42 276Z" transform="translate(0 -79)"/>',
  '<rect x="-300" y="-464" width="600" height="928" rx="30"/>',
  '<rect x="-300" y="-478" width="600" height="956" rx="9"/>',
  '<path d="M0 280C-90 208 -300 67 -300 -100C-300 -283 -106 -352 0 -192C106 -352 300 -283 300 -100C300 67 90 208 0 280Z"/>',
];

const VALID_KINDS = new Set([
  'love', 'scarf', 'pic', 'text', 'a', 'b',
  'bird', 'snow', 'star', 'lighthouse', 'cloud', 'shell', 'tape',
  'shape', 'brush',
]);

// --- Vector helpers preserved verbatim for 100% legacy project rendering compatibility ---
function assetMark(type, color, flat) {
  const thick = 5, thin = 2.5, cap = ' stroke-linecap="round" stroke-linejoin="round"';
  if (type === 'lighthouse') {
    let s = `<path d="M37 86 L44 34 H56 L63 86 Z" fill="${color}" fill-opacity="0.9"/>`;
    s += `<rect x="41" y="24" width="18" height="9" rx="2" fill="${color}"/>`;
    s += `<path d="M36 24 L43 12 H57 L64 24 Z" fill="${color}"/>`;
    s += `<path d="M34 24 h32" stroke="${color}" stroke-width="2.4"${cap}/>`;
    s += `<rect x="47" y="14" width="6" height="6" fill="#F2C14E" stroke="${color}" stroke-width="1.2"/>`;
    s += '<path d="M40 52 h20 M38 68 h24" stroke="#FFFDF8" stroke-width="4" opacity="0.85"/>';
    s += `<path d="M28 86 q11 -7 22 0 t22 0" fill="none" stroke="${color}" stroke-width="${thick}"${cap}/>`;
    if (!flat) {
      s += `<path d="M47 14 L28 8 M53 14 L72 8" stroke="#F2C14E" stroke-width="${thin}"${cap}/>`;
      s += `<path d="M47 18 L34 13.5 M53 18 L66 13.5" stroke="#F2C14E" stroke-width="1.6" opacity="0.75"${cap}/>`;
      s += `<path d="M44 78 h12" stroke="${color}" stroke-width="${thin}"/>`;
    }
    return s;
  }
  if (type === 'bird') {
    let b = `<path d="M12 58 Q32 30 50 52 Q68 30 88 58" fill="none" stroke="${color}" stroke-width="${thick}"${cap}/>`;
    b += `<path d="M44 53 q6 -4 12 0" fill="none" stroke="${color}" stroke-width="${thin}"${cap}/>`;
    if (!flat) {
      b += `<path d="M16 58 q-8 -3 -10 -10 q7 2 10 6 M84 58 q8 -3 10 -10 q-7 2 -10 6" fill="${color}" stroke="${color}" stroke-width="1.2"${cap}/>`;
      b += `<path d="M50 52 q0 8 0 12" stroke="${color}" stroke-width="1.8"${cap}/>`;
    }
    return b;
  }
  if (type === 'shell') {
    let sh = `<path d="M50 84 L28 46 A24 24 0 0 1 72 46 Z" fill="${color}" fill-opacity="0.9"/>`;
    sh += `<path d="M50 80 L36 44 M50 80 L44 38 M50 80 L50 36 M50 80 L56 38 M50 80 L64 44" stroke="#FFFDF8" stroke-width="${flat ? 3 : 2}" opacity="0.85"${cap}/>`;
    sh += '<circle cx="50" cy="79" r="3.2" fill="#FFFDF8" opacity="0.9"/>';
    if (!flat) sh += `<path d="M32 48 Q50 62 68 48" fill="none" stroke="${color}" stroke-width="${thin}" opacity="0.8"${cap}/>`;
    return sh;
  }
  if (type === 'snow') {
    let sn = '';
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      const x2 = 50 + Math.cos(a) * 34, y2 = 50 + Math.sin(a) * 34;
      sn += `<line x1="50" y1="50" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${thick}"${cap}/>`;
      if (!flat) {
        const bx = 50 + Math.cos(a) * 22, by = 50 + Math.sin(a) * 22;
        const pa = a + Math.PI / 3, pb = a - Math.PI / 3;
        sn += `<line x1="${bx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${(bx + Math.cos(pa) * 8).toFixed(1)}" y2="${(by + Math.sin(pa) * 8).toFixed(1)}" stroke="${color}" stroke-width="${thin}"${cap}/>`;
        sn += `<line x1="${bx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${(bx + Math.cos(pb) * 8).toFixed(1)}" y2="${(by + Math.sin(pb) * 8).toFixed(1)}" stroke="${color}" stroke-width="${thin}"${cap}/>`;
      }
    }
    return sn;
  }
  if (type === 'cloud') {
    let cl = `<path d="M18 66 q-10 -20 10 -23 q2 -19 22 -15 q11 -17 28 -4 q19 -3 19 19 q13 7 2 23 Z" fill="${flat ? color : '#EAF6FB'}"`;
    if (!flat) cl += ` stroke="#7FB9DC" stroke-width="4"${cap}`;
    cl += '/>';
    return cl;
  }
  if (type === 'tape') {
    return `<rect x="8" y="38" width="84" height="24" rx="2" fill="${color}" fill-opacity="0.6"/>` +
      `<path d="M14 44 h72 M14 56 h72" stroke="#FFFDF8" stroke-width="2" opacity="0.45"${cap}/>`;
  }
  return `<path d="M50 10 Q56 42 90 50 Q56 58 50 90 Q44 58 10 50 Q44 42 50 10 Z" fill="${color}"/>`;
}

function headSvg(isCaicai) {
  const hair = isCaicai ? '#faf9ff' : '#68779e';
  const shadow = isCaicai ? '#d7dfef' : '#49587e';
  return `<g transform="scale(.97)" stroke="#374462" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round">
<path fill="${shadow}" d="M-40 5Q-45 -41 0 -40Q45 -41 41 5Q40 24 48 28Q40 35 30 30L33 37H-34L-31 30Q-42 35 -48 28Q-40 26 -40 5"/>
<path fill="${isCaicai ? '#f3e3fb' : '#b6f3ed'}" d="M-29 46Q-26 24 0 25Q26 24 29 46L17 50H-17Z"/>
<rect x="-29" y="29" width="58" height="12" rx="6" fill="#fffdf6"/>
<path fill="#ffefe4" d="M-36 0Q-42 35 0 35Q42 35 36 0L20 -23H-20Z"/>
<path fill="${hair}" d="M-35 23Q-49 6 -40 -18Q-33 -40 -5 -41Q-8 -51 -20 -48Q-9 -56 1 -42Q34 -44 41 -18Q49 6 35 23L33 6Q19 4 12 -13L15 3Q0 2 -5 -14L-7 3L-12 0L-19 -11Q-20 2 -31 5Z"/>
${isCaicai ? '<path fill="#e2e1ee" d="M-6 -19Q-5 -39 0 -41Q5 -39 6 -19Q0 -15 -6 -19Z"/><path d="M-4 -27L4 -29M-3 -34L3 -35"/>' : '<path fill="#a7eadc" d="M-21 -32Q-26 -11 -14 2L-8 5Q-18 -9 -12 -35"/><path stroke="white" stroke-width="2.2" d="M24 -17l9 8m0 -8l-9 8"/>'}
<path d="M-33 -16l4 -5m2 4l2 -3M14 -29l4 2" stroke="white" opacity=".8" stroke-width="2.6"/>
${[-1, 1].map((d) => `<g transform="scale(${d} 1)"><ellipse cx="24" cy="20" rx="6" ry="3" fill="#ffa6ad" stroke="none"/><ellipse cx="15" cy="12" rx="4.7" ry="7" fill="${isCaicai ? '#3767b8' : '#7db0d7'}"/><path d="M10 8Q13 3 22 6" fill="none" stroke-width="2"/><circle cx="14" cy="10" r="1.8" fill="white" stroke="none"/><path d="M13 16h3" stroke="${isCaicai ? '#a4ddff' : '#ffd6e8'}"/></g>`).join('')}
<path d="M-4 20Q0 25 4 20" fill="none"/></g>`;
}

function scarfSvg() {
  return '<g stroke="#4a4563" stroke-width="1.2" fill="#ce5365"><path d="M21 2l3 20 6 -2 5 1 -4 -20Z"/><rect x="-47" y="-9" width="94" height="16" rx="8"/><path d="M-40 -6v10m3 -11v12m18 -12v12m3 -12v12M3 -7v12m3 -12v12m18 -12v12m3 -12v12m9 -11v10M25 15l7 -1" fill="none" stroke="#ffe3ce" stroke-width="1.7"/></g>';
}

function loveSvg() {
  return '<g stroke="#474b68" stroke-width="2.1"><path fill="#ff8499" d="M0 26Q-42 -1 -20 -18Q-10 -25 0 -13Q12 -25 20 -18Q42 -1 0 26Z"/>' +
    [1, -1].map((d) => `<g transform="scale(${d} 1)"><path fill="#fef9eb" d="M35 22Q2 21 8 5Q9 1 17 2Q13 -9 24 -6L41 11Z"/><rect x="32" y="-15" width="10" height="22" rx="2" fill="#99b5e7" transform="rotate(38)"/></g>`).join('') +
    '</g>';
}

function miniSvg(art) {
  return `<svg viewBox="-56 -56 112 112" width="54" height="54" aria-hidden="true">${art}</svg>`;
}

function textSize(l) {
  return l.fontSize ?? Math.min(34, 98 / Math.max(1, Array.from(l.n).reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 1 : 0.61), 0)));
}

function layer(k, n, x = 0, y = 0, w = 150, a = 0) {
  return {
    k, n, x, y, w, a,
    alpha: 1,
    color: '#285777',
    hide: false,
    lock: false,
    flip: false,
    ...(k === 'text' ? {
      font: 'rounded',
      fontSize: 24,
      fontWeight: 400,
      italic: false,
      tracking: 0.4,
      outline: '#ffffff',
      outlineWidth: 2,
    } : {}),
  };
}

// Default new project = clean blank freeform canvas (no forced preset characters)
function blankDoc(presetId = 5) {
  const p = CANVAS_PRESETS[presetId] ? presetId : 5;
  return {
    p,
    customW: 1200,
    customH: 1200,
    customRadius: 0,
    orient: 'portrait',
    bg: '#ffffff',
    bgMode: 'solid',
    bg2: '#efe6fb',
    bgAngle: 135,
    pattern: 'none',
    grid: false,
    clear: p === 1,
    ls: [],
  };
}

// Optional demo template (user can load on demand, never forced on blank startup)
function demoDoc() {
  return {
    p: 0,
    customW: 1200,
    customH: 1200,
    customRadius: 0,
    orient: 'portrait',
    bg: '#e7f2fc',
    bgMode: 'gradient',
    bg2: '#efe6fb',
    bgAngle: 135,
    pattern: 'grid',
    grid: true,
    clear: false,
    ls: [
      layer('a', '吱吱', -109, 0, 280, -10),
      layer('b', '菜菜', 109, 0, 280, 10),
      { ...layer('text', '冬 日 来 信', 0, 188, 270), font: 'zcool', fontSize: 26, color: '#2b4771' },
      { ...layer('text', 'BUZHI ISLAND', 0, -185, 265), font: 'mark', fontSize: 20, color: '#476695' },
      layer('snow', '雪花', -187, -166, 67),
      layer('star', '星星', 182, -136, 61),
      layer('bird', '肥啾', 0, 105, 95),
    ],
  };
}

// Exact canvas coordinate + pixel dimension calculation (zero stretching, zero extra margins on export)
function canvasGeometry(design) {
  const p = design.p;
  if (p === 5) {
    const pxW = Math.round(clamp(Number(design.customW) || 1200, 200, 4096));
    const pxH = Math.round(clamp(Number(design.customH) || 1200, 200, 4096));
    const scale = Math.min(600 / Math.min(pxW, pxH), 1080 / Math.max(pxW, pxH));
    const vbW = +(pxW * scale).toFixed(4);
    const vbH = +(pxH * scale).toFixed(4);
    const rx = Math.round(clamp(Number(design.customRadius) || 0, 0, Math.min(vbW, vbH) / 2));
    return {
      vbW,
      vbH,
      pxW,
      pxH,
      label: `自由画布 · ${pxW}×${pxH} px`,
      shortLabel: `自由 ${pxW}×${pxH}`,
      shapeSvg: `<rect x="${(-vbW / 2).toFixed(3)}" y="${(-vbH / 2).toFixed(3)}" width="${vbW}" height="${vbH}" rx="${rx}"/>`,
      polaroidOverlay: '',
      heartScale: false,
      rotatable: true,
    };
  }
  const preset = CANVAS_PRESETS[p] || CANVAS_PRESETS[0];
  const landscape = preset.rotatable && design.orient === 'landscape';
  const vbW = landscape ? preset.vb[1] : preset.vb[0];
  const vbH = landscape ? preset.vb[0] : preset.vb[1];
  const mmW = landscape ? preset.mm[1] : preset.mm[0];
  const mmH = landscape ? preset.mm[0] : preset.mm[1];
  const pxW = Math.round(mmW * 600 / 25.4);
  const pxH = Math.round(mmH * 600 / 25.4);

  let shapeSvg = LEGACY_SHAPES[p];
  let polaroidOverlay = '';
  if (p === 2 && landscape) {
    shapeSvg = `<rect x="${-vbW / 2}" y="${-vbH / 2}" width="${vbW}" height="${vbH}" rx="30"/>`;
  } else if (p === 3) {
    if (landscape) {
      shapeSvg = `<rect x="${-vbW / 2}" y="${-vbH / 2}" width="${vbW}" height="${vbH}" rx="9"/>`;
      polaroidOverlay = `<rect x="${-vbW / 2}" y="${-vbH / 2}" width="${vbW}" height="${vbH}" fill="none" stroke="white" stroke-width="58"/><rect x="${vbW / 2 - 172}" y="${-vbH / 2}" width="172" height="${vbH}" fill="white"/>`;
    } else {
      polaroidOverlay = '<rect x="-300" y="-478" width="600" height="956" fill="none" stroke="white" stroke-width="64"/><rect x="-300" y="300" width="600" height="178" fill="white"/>';
    }
  }
  return {
    vbW,
    vbH,
    pxW,
    pxH,
    label: `${preset.name} · ${mmW}×${mmH} mm${landscape ? ' 横版' : ''}`,
    shortLabel: `${preset.short} ${mmW}×${mmH}mm`,
    shapeSvg,
    polaroidOverlay,
    heartScale: p === 4,
    rotatable: preset.rotatable,
  };
}

// --- Application State ---
let doc = blankDoc(5);
let sel = -1;
let multiSel = new Set();
let activeGuides = [];
let clipboardLayers = [];
let mode = 0; // 0: edit, 1: clean preview, 2: holo preview
let zoom = 1;
let activeCategory = 'oc';
let rightTab = 'props';
let stack = [];
let next = [];
let draftDb = null;
let uploadsDb = null;
let localUploads = [];
let ocList = [];
let ocLoaded = false;
let ocError = '';
let ownedAssets = [];
let ownedLoaded = false;
let siteManifest = { assets: {}, versions: {} };
let assetLibrary = buildAssetLibrary(siteManifest);
let meInfo = null;
let tipTimer = null;
let brushMode = false;
let brushConfig = { style: 'solid', color: '#5a86d6', size: 8 };
let liveStroke = null;
const imageCache = new Map();
const embeddedFonts = new Map();

const sameIsland = location.pathname.startsWith('/studio/') &&
  ['https://buzhi.click', 'https://www.buzhi.click', `http://127.0.0.1:${location.port}`, `http://localhost:${location.port}`].includes(location.origin);

const current = () => doc.ls[sel];
const isRoleLayer = (l) => l && ['a', 'b', 'pic'].includes(l.k) && !l.bgLayer && !l.frameLayer;

function setSingleSel(idx) {
  sel = idx;
  multiSel.clear();
  if (idx >= 0) multiSel.add(idx);
}

function getSelectedIndices() {
  const list = [...multiSel].filter((i) => i >= 0 && i < doc.ls.length).sort((a, b) => a - b);
  if (!list.length && sel >= 0 && sel < doc.ls.length) return [sel];
  return list;
}

function toast(msg) {
  by('tip').textContent = msg;
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => { by('tip').textContent = ''; }, 2800);
}

function snapshot() {
  return { ...doc, ls: doc.ls.map((l) => ({ ...l, ...(l.dots ? { dots: l.dots.map((d) => ({ ...d })) } : {}) })) };
}

function before() {
  stack.push(snapshot());
  if (stack.length > 40) stack.shift();
  next = [];
}

function saveDraft() {
  if (!draftDb) {
    by('status').textContent = '请手动下载工程';
    return;
  }
  try {
    const tx = draftDb.transaction('draft', 'readwrite');
    tx.objectStore('draft').put(doc, 'latest');
    tx.oncomplete = () => { by('status').textContent = meInfo ? `${meInfo.nickname} · 已保存` : '已保存本机草稿'; };
    tx.onabort = () => toast('本机草稿保存失败，请及时下载工程');
  } catch {
    by('status').textContent = '请手动下载工程';
  }
}

function change(fn) {
  before();
  fn();
  mode = 0;
  render();
  saveDraft();
}

function historyStep(from, to) {
  if (!from.length) return;
  to.push(snapshot());
  doc = from.pop();
  setSingleSel(Math.min(sel, doc.ls.length - 1));
  mode = 0;
  render();
  saveDraft();
}

// --- Studio 2.0 SVG Helpers: Shapes, Brush, Masks, Filters, Rich Text ---
function angleToGradCoords(deg = 135) {
  const rad = ((Number(deg) || 0) * Math.PI) / 180;
  const x1 = +(50 - Math.cos(rad) * 50).toFixed(1);
  const y1 = +(50 - Math.sin(rad) * 50).toFixed(1);
  const x2 = +(50 + Math.cos(rad) * 50).toFixed(1);
  const y2 = +(50 + Math.sin(rad) * 50).toFixed(1);
  return { x1, y1, x2, y2 };
}

function shapeGeometrySvg(l) {
  const r = Number.isFinite(l.r) && l.r > 0 ? l.r : 1;
  const h = +(100 * r).toFixed(2);
  const hh = +(50 * r).toFixed(2);
  const st = l.shapeType || 'rect';
  if (st === 'circle') {
    return `<ellipse cx="0" cy="0" rx="48" ry="${(48 * r).toFixed(2)}"/>`;
  }
  if (st === 'star') {
    const pts = [];
    for (let k = 0; k < 10; k++) {
      const ang = -Math.PI / 2 + (k * Math.PI) / 5;
      const rad = k % 2 === 0 ? 48 : 21;
      pts.push(`${(Math.cos(ang) * rad).toFixed(2)},${(Math.sin(ang) * rad * r).toFixed(2)}`);
    }
    return `<polygon points="${pts.join(' ')}" stroke-linejoin="round"/>`;
  }
  if (st === 'heart') {
    return `<path d="M0 ${(44 * r).toFixed(2)} C-18 ${(31 * r).toFixed(2)} -48 ${(8 * r).toFixed(2)} -48 ${(-16 * r).toFixed(2)} C-48 ${(-42 * r).toFixed(2)} -16 ${(-49 * r).toFixed(2)} 0 ${(-27 * r).toFixed(2)} C16 ${(-49 * r).toFixed(2)} 48 ${(-42 * r).toFixed(2)} 48 ${(-16 * r).toFixed(2)} C48 ${(8 * r).toFixed(2)} 18 ${(31 * r).toFixed(2)} 0 ${(44 * r).toFixed(2)} Z"/>`;
  }
  if (st === 'bubble') {
    const rx = clamp(Number(l.rx ?? 14), 4, 24);
    const byBot = +(hh - 14).toFixed(2);
    return `<path d="M${-48 + rx} ${-hh} H${48 - rx} Q48 ${-hh} 48 ${-hh + rx} V${byBot - rx} Q48 ${byBot} ${48 - rx} ${byBot} H-8 L-24 ${hh} L-22 ${byBot} H${-48 + rx} Q-48 ${byBot} -48 ${byBot - rx} V${-hh + rx} Q-48 ${-hh} ${-48 + rx} ${-hh} Z" stroke-linejoin="round"/>`;
  }
  if (st === 'tape') {
    return `<path d="M-49 ${-hh} L49 ${-hh} L45 ${-hh * 0.5} L50 0 L45 ${hh * 0.5} L49 ${hh} L-49 ${hh} L-45 ${hh * 0.5} L-50 0 L-45 ${-hh * 0.5} Z"/>`;
  }
  if (st === 'ribbon') {
    return `<path d="M-50 ${-hh} H50 L40 0 L50 ${hh} H-50 L-40 0 Z" stroke-linejoin="round"/>`;
  }
  if (st === 'diamond') {
    return `<path d="M0 ${-hh} Q8 -8 48 0 Q8 8 0 ${hh} Q-8 8 -48 0 Q-8 -8 0 ${-hh} Z" stroke-linejoin="round"/>`;
  }
  const rx = clamp(Number(l.rx ?? 16), 0, Math.min(48, hh));
  return `<rect x="-48" y="${-hh}" width="96" height="${h}" rx="${rx}"/>`;
}

function maskShapeSvg(mask, r) {
  const h = +(100 * r).toFixed(2);
  const hh = +(50 * r).toFixed(2);
  if (mask === 'circle') {
    const rad = +Math.min(50, hh).toFixed(2);
    return `<circle cx="0" cy="0" r="${rad}"/>`;
  }
  if (mask === 'rounded') {
    const rx = +Math.min(18, hh * 0.35).toFixed(2);
    return `<rect x="-50" y="${-hh}" width="100" height="${h}" rx="${rx}"/>`;
  }
  if (mask === 'heart') {
    const sc = Math.min(1, r);
    return `<path d="M0 ${(46 * sc).toFixed(2)} C-20 ${(32 * sc).toFixed(2)} -50 ${(8 * sc).toFixed(2)} -50 ${(-17 * sc).toFixed(2)} C-50 ${(-44 * sc).toFixed(2)} -17 ${(-50 * sc).toFixed(2)} 0 ${(-28 * sc).toFixed(2)} C17 ${(-50 * sc).toFixed(2)} 50 ${(-44 * sc).toFixed(2)} 50 ${(-17 * sc).toFixed(2)} C50 ${(8 * sc).toFixed(2)} 20 ${(32 * sc).toFixed(2)} 0 ${(46 * sc).toFixed(2)} Z"/>`;
  }
  if (mask === 'arch') {
    const topY = -hh;
    const archH = Math.min(50, hh);
    return `<path d="M-50 ${hh} V${topY + archH} A50 ${archH} 0 0 1 50 ${topY + archH} V${hh} Z"/>`;
  }
  return '';
}

function buildLayerDefs(design) {
  const defs = [];
  design.ls.forEach((l, i) => {
    if (l.hide) return;
    if (l.k === 'shape' && l.useGrad && l.fill2) {
      const c = angleToGradCoords(l.gradAngle ?? 135);
      defs.push(`<linearGradient id="sgrad-${i}" x1="${c.x1}%" y1="${c.y1}%" x2="${c.x2}%" y2="${c.y2}%"><stop offset="0%" stop-color="${l.color}"/><stop offset="100%" stop-color="${l.fill2}"/></linearGradient>`);
    }
    if (l.k === 'pic') {
      const r = Number.isFinite(l.r) && l.r > 0 ? l.r : 1;
      if (l.mask && l.mask !== 'none') {
        const ms = maskShapeSvg(l.mask, r);
        if (ms) defs.push(`<clipPath id="lclip-${i}">${ms}</clipPath>`);
      }
      const border = Number(l.stickerBorder || 0);
      const hasShadow = !!l.shadow;
      const br = Number(l.brightness ?? 100);
      const ct = Number(l.contrast ?? 100);
      const sat = Number(l.saturate ?? 100);
      const hasColorFx = br !== 100 || ct !== 100 || sat !== 100;
      if (border > 0 || hasShadow || hasColorFx) {
        const parts = [];
        let cur = 'SourceGraphic';
        if (sat !== 100) {
          parts.push(`<feColorMatrix in="${cur}" type="saturate" values="${(sat / 100).toFixed(2)}" result="sat"/>`);
          cur = 'sat';
        }
        if (br !== 100 || ct !== 100) {
          const slope = ((br / 100) * (ct / 100)).toFixed(3);
          const intercept = (0.5 * (1 - ct / 100)).toFixed(3);
          parts.push(`<feComponentTransfer in="${cur}" result="bc"><feFuncR type="linear" slope="${slope}" intercept="${intercept}"/><feFuncG type="linear" slope="${slope}" intercept="${intercept}"/><feFuncB type="linear" slope="${slope}" intercept="${intercept}"/></feComponentTransfer>`);
          cur = 'bc';
        }
        if (border > 0) {
          const rad = (border * 0.42).toFixed(2);
          parts.push(`<feMorphology in="SourceAlpha" operator="dilate" radius="${rad}" result="dil"/>`);
          parts.push(`<feFlood flood-color="${l.stickerColor || '#ffffff'}" result="fl"/>`);
          parts.push(`<feComposite in="fl" in2="dil" operator="in" result="outl"/>`);
          parts.push(`<feMerge result="stkd"><feMergeNode in="outl"/><feMergeNode in="${cur}"/></feMerge>`);
          cur = 'stkd';
        }
        if (hasShadow) {
          parts.push(`<feDropShadow in="${cur}" dx="0" dy="2.5" stdDeviation="2.6" flood-color="#1e355a" flood-opacity="0.28"/>`);
        }
        defs.push(`<filter id="lfx-${i}" x="-28%" y="-28%" width="156%" height="156%">${parts.join('')}</filter>`);
      }
    }
    if (l.k === 'text' && (l.textMode === 'arc-up' || l.textMode === 'arc-down')) {
      const rad = clamp(Number(l.arcRadius ?? 135), 45, 260);
      if (l.textMode === 'arc-up') {
        defs.push(`<path id="tarc-${i}" d="M ${-rad} 0 A ${rad} ${rad} 0 0 1 ${rad} 0"/>`);
      } else {
        defs.push(`<path id="tarc-${i}" d="M ${-rad} 0 A ${rad} ${rad} 0 0 0 ${rad} 0"/>`);
      }
    }
  });
  return defs.join('');
}

// --- Rendering SVG artwork & interactive selection gizmo ---
function renderLayerArt(l, idx = -1) {
  if (l.k === 'scarf') return scarfSvg();
  if (l.k === 'love') return loveSvg();
  if (l.k === 'shape') {
    const fill = (l.useGrad && l.fill2 && idx >= 0) ? `url(#sgrad-${idx})` : l.color;
    const sw = Number(l.strokeW ?? 0);
    const strokeAttr = sw > 0 ? ` stroke="${l.stroke || '#ffffff'}" stroke-width="${sw}"` : ' stroke="none"';
    const filterAttr = l.shadow ? ' filter="url(#softShadow)"' : '';
    return `<g fill="${fill}"${strokeAttr}${filterAttr}>${shapeGeometrySvg(l)}</g>`;
  }
  if (l.k === 'brush') {
    const sw = Math.max(1.2, Number(l.strokeW ?? 6));
    const dash = l.brushStyle === 'dashed' ? ` stroke-dasharray="${(sw * 1.9).toFixed(1)} ${(sw * 1.5).toFixed(1)}"` : '';
    if (l.brushStyle === 'glow') {
      const dots = Array.isArray(l.dots) ? l.dots.map((d) => `<circle cx="${d.x}" cy="${d.y}" r="${d.r}" fill="#ffffff" opacity="${d.o}"/>`).join('') : '';
      return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` +
        `<path d="${esc(l.d || '')}" stroke="${l.color}" stroke-width="${(sw * 2.5).toFixed(1)}" opacity="0.42" filter="url(#brushGlow)"/>` +
        `<path d="${esc(l.d || '')}" stroke="${l.color}" stroke-width="${(sw * 1.15).toFixed(1)}" opacity="0.92"/>` +
        `<path d="${esc(l.d || '')}" stroke="#ffffff" stroke-width="${(sw * 0.42).toFixed(1)}" opacity="0.88"/>` +
        `${dots}</g>`;
    }
    return `<path d="${esc(l.d || '')}" fill="none" stroke="${l.color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`;
  }
  if (l.k === 'pic') {
    const r = Number.isFinite(l.r) && l.r > 0 ? l.r : 1;
    const hasClip = idx >= 0 && l.mask && l.mask !== 'none';
    const hasFx = idx >= 0 && (Number(l.stickerBorder || 0) > 0 || l.shadow || (l.brightness ?? 100) !== 100 || (l.contrast ?? 100) !== 100 || (l.saturate ?? 100) !== 100);
    const inner = `<image x="-50" y="${(-r * 50).toFixed(3)}" width="100" height="${(r * 100).toFixed(3)}" preserveAspectRatio="none" href="${l.src}"${hasClip ? ` clip-path="url(#lclip-${idx})"` : ''}/>`;
    return hasFx ? `<g filter="url(#lfx-${idx})">${inner}</g>` : inner;
  }
  if (l.k === 'a' || l.k === 'b') return headSvg(l.k === 'b');
  if (l.k === 'text') {
    const fontDef = STUDIO_FONTS[l.font || 'system'] || STUDIO_FONTS.system;
    const fs = textSize(l);
    const shadowAttr = l.textShadow ? ' filter="url(#softShadow)"' : '';
    const modeT = l.textMode || 'horizontal';
    if ((modeT === 'arc-up' || modeT === 'arc-down') && idx >= 0) {
      return `<text font-family="${esc(fontDef.family)}" font-size="${fs}" font-weight="${l.fontWeight ?? 700}" font-style="${l.italic ? 'italic' : 'normal'}" letter-spacing="${l.tracking ?? 0}" stroke="${l.outline || '#ffffff'}" stroke-width="${l.outlineWidth ?? 1.6}" stroke-linejoin="round" paint-order="stroke" fill="${l.color}"${shadowAttr}><textPath href="#tarc-${idx}" startOffset="50%" text-anchor="middle">${esc(l.n)}</textPath></text>`;
    }
    if (modeT === 'vertical') {
      return `<text x="0" y="0" text-anchor="middle" dominant-baseline="central" writing-mode="tb" glyph-orientation-vertical="0" font-family="${esc(fontDef.family)}" font-size="${fs}" font-weight="${l.fontWeight ?? 700}" font-style="${l.italic ? 'italic' : 'normal'}" letter-spacing="${l.tracking ?? 0}" stroke="${l.outline || '#ffffff'}" stroke-width="${l.outlineWidth ?? 1.6}" stroke-linejoin="round" paint-order="stroke" fill="${l.color}"${shadowAttr}>${esc(l.n)}</text>`;
    }
    let bgPill = '';
    if (l.textBg) {
      const chars = Array.from(l.n || '文字').reduce((sum, ch) => sum + (ch.charCodeAt(0) > 255 ? 1.06 : 0.64), 0);
      const pw = Math.max(54, chars * fs + Math.max(0, (l.n || '').length - 1) * Number(l.tracking ?? 0) + 28);
      const ph = Math.max(28, fs * 1.56);
      bgPill = `<rect x="${(-pw / 2).toFixed(1)}" y="${(-ph / 2).toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" rx="${(ph / 2).toFixed(1)}" fill="${l.textBgColor || '#ffffff'}" fill-opacity="${l.textBgOpacity ?? 0.88}"${shadowAttr}/>`;
    }
    return `${bgPill}<text y="0" text-anchor="middle" dominant-baseline="central" font-family="${esc(fontDef.family)}" font-size="${fs}" font-weight="${l.fontWeight ?? 700}" font-style="${l.italic ? 'italic' : 'normal'}" letter-spacing="${l.tracking ?? 0}" stroke="${l.outline || '#ffffff'}" stroke-width="${l.outlineWidth ?? 1.6}" stroke-linejoin="round" paint-order="stroke" fill="${l.color}"${!l.textBg ? shadowAttr : ''}>${esc(l.n)}</text>`;
  }
  return '<g transform="translate(-50 -50)">' + assetMark(l.k, l.color, false) + '</g>';
}

function layerBoxSize(l, heartScale) {
  const s = (l.w / 100) * (heartScale ? (l.k === 'text' ? 0.64 : 0.87) : 1);
  if (l.k === 'text') {
    const fs = textSize(l);
    const modeT = l.textMode || 'horizontal';
    if (modeT === 'arc-up' || modeT === 'arc-down') {
      const rad = clamp(Number(l.arcRadius ?? 135), 45, 260);
      return { hw: rad * s, hh: Math.max(40, (rad * 0.62 + fs) * s) };
    }
    const chars = Array.from(l.n || '文字').reduce((sum, ch) => sum + (ch.charCodeAt(0) > 255 ? 1.05 : 0.62), 0);
    const tracking = Number(l.tracking ?? 0);
    const unscaledW = Math.max(46, chars * fs + Math.max(0, (l.n || '').length - 1) * tracking + 22);
    const unscaledH = Math.max(26, fs * 1.48);
    if (modeT === 'vertical') {
      return { hw: (unscaledH * s) / 2, hh: (unscaledW * s) / 2 };
    }
    return { hw: (unscaledW * s) / 2, hh: (unscaledH * s) / 2 };
  }
  const r = Number.isFinite(l.r) && l.r > 0 ? l.r : 1;
  return { hw: 50 * s, hh: 50 * r * s };
}

function drawSvg(raw = false, design = doc) {
  const g = canvasGeometry(design);
  const pad = raw ? 0 : 34;
  const totalW = +(g.vbW + pad * 2).toFixed(3);
  const totalH = +(g.vbH + pad * 2).toFixed(3);
  const minX = +(-g.vbW / 2 - pad).toFixed(3);
  const minY = +(-g.vbH / 2 - pad).toFixed(3);

  const layersSvg = design.ls.map((orig, i) => {
    if (orig.hide) return '';
    const l = g.heartScale
      ? { ...orig, w: orig.k === 'text' ? orig.w * 0.64 : orig.w * 0.87, y: orig.y * 0.78, x: orig.x * 0.86 }
      : orig;
    return `<g data-i="${i}" transform="translate(${l.x} ${l.y}) rotate(${l.a}) scale(${l.w / 100})" opacity="${l.alpha}"><g transform="scale(${l.flip ? -1 : 1} 1)">${renderLayerArt(l, i)}</g></g>`;
  }).join('');

  let liveBrushSvg = '';
  if (!raw && liveStroke && liveStroke.d) {
    const sw = liveStroke.size;
    const dash = liveStroke.style === 'dashed' ? ` stroke-dasharray="${(sw * 1.9).toFixed(1)} ${(sw * 1.5).toFixed(1)}"` : '';
    if (liveStroke.style === 'glow') {
      liveBrushSvg = `<g pointer-events="none" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${esc(liveStroke.d)}" stroke="${liveStroke.color}" stroke-width="${(sw * 2.4).toFixed(1)}" opacity="0.45" filter="url(#brushGlow)"/><path d="${esc(liveStroke.d)}" stroke="#ffffff" stroke-width="${(sw * 0.45).toFixed(1)}" opacity="0.9"/></g>`;
    } else {
      liveBrushSvg = `<path pointer-events="none" d="${esc(liveStroke.d)}" fill="none" stroke="${liveStroke.color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`;
    }
  }

  let gizmoSvg = '';
  if (!raw && !mode && !brushMode) {
    const selectedList = getSelectedIndices();
    for (const idx of selectedList) {
      if (idx === sel) continue;
      const orig = design.ls[idx];
      if (!orig || orig.hide) continue;
      const lx = g.heartScale ? orig.x * 0.86 : orig.x;
      const ly = g.heartScale ? orig.y * 0.78 : orig.y;
      const { hw, hh } = layerBoxSize(orig, g.heartScale);
      gizmoSvg += `<g transform="translate(${lx} ${ly}) rotate(${orig.a})" pointer-events="none"><rect x="${-hw}" y="${-hh}" width="${hw * 2}" height="${hh * 2}" fill="rgba(122,108,210,0.06)" stroke="#7f6fd6" stroke-width="1.8" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/></g>`;
    }
    if (sel >= 0 && design.ls[sel] && !design.ls[sel].hide) {
      const orig = design.ls[sel];
      const lx = g.heartScale ? orig.x * 0.86 : orig.x;
      const ly = g.heartScale ? orig.y * 0.78 : orig.y;
      const { hw, hh } = layerBoxSize(orig, g.heartScale);
      const hr = Math.max(7, Math.min(11, Math.min(g.vbW, g.vbH) * 0.015));
      const stem = Math.max(26, hr * 3.1);
      const locked = !!orig.lock;
      const strokeCol = locked ? '#b08b63' : '#4a75ba';
      gizmoSvg += `<g class="selection-gizmo" transform="translate(${lx} ${ly}) rotate(${orig.a})">
        <rect x="${-hw}" y="${-hh}" width="${hw * 2}" height="${hh * 2}" fill="rgba(90,132,194,0.04)" stroke="${strokeCol}" stroke-width="2" stroke-dasharray="${locked ? '4 4' : '6 4'}" vector-effect="non-scaling-stroke" pointer-events="none"/>
        ${locked ? '' : `
        <line x1="0" y1="${-hh}" x2="0" y2="${-hh - stem}" stroke="${strokeCol}" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="none"/>
        <circle data-handle="rotate" cx="0" cy="${-hh - stem}" r="${hr * 1.05}" fill="#fffdf9" stroke="${strokeCol}" stroke-width="2.4"/>
        <circle data-handle="nw" cx="${-hw}" cy="${-hh}" r="${hr}" fill="#ffffff" stroke="${strokeCol}" stroke-width="2.4"/>
        <circle data-handle="ne" cx="${hw}" cy="${-hh}" r="${hr}" fill="#ffffff" stroke="${strokeCol}" stroke-width="2.4"/>
        <circle data-handle="sw" cx="${-hw}" cy="${hh}" r="${hr}" fill="#ffffff" stroke="${strokeCol}" stroke-width="2.4"/>
        <circle data-handle="se" cx="${hw}" cy="${hh}" r="${hr}" fill="#ffffff" stroke="${strokeCol}" stroke-width="2.4"/>
        `}
      </g>`;
    }
  }

  let guidesSvg = '';
  if (!raw && activeGuides.length) {
    guidesSvg = activeGuides.map((gd) => gd.axis === 'x'
      ? `<line x1="${gd.pos}" y1="${-g.vbH / 2}" x2="${gd.pos}" y2="${g.vbH / 2}" stroke="#e95d94" stroke-width="1.5" stroke-dasharray="5 4" vector-effect="non-scaling-stroke" pointer-events="none"/>`
      : `<line x1="${-g.vbW / 2}" y1="${gd.pos}" x2="${g.vbW / 2}" y2="${gd.pos}" stroke="#e95d94" stroke-width="1.5" stroke-dasharray="5 4" vector-effect="non-scaling-stroke" pointer-events="none"/>`).join('');
  }

  const bgCoords = angleToGradCoords(design.bgAngle ?? 135);
  const bgFill = design.bgMode === 'gradient' ? 'url(#canvasBgGrad)' : design.bg;
  const activePattern = design.pattern || (design.grid ? 'grid' : 'none');
  const patternUrl = activePattern === 'grid' ? 'url(#grid)'
    : activePattern === 'dots' ? 'url(#patDots)'
      : activePattern === 'stars' ? 'url(#patStars)'
        : activePattern === 'stripes' ? 'url(#patStripes)' : '';

  const exportW = raw ? g.pxW : totalW;
  const exportH = raw ? g.pxH : totalH;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${exportW}" height="${exportH}" viewBox="${minX} ${minY} ${totalW} ${totalH}">
<defs>
  <clipPath id="die">${g.shapeSvg}</clipPath>
  <linearGradient id="canvasBgGrad" x1="${bgCoords.x1}%" y1="${bgCoords.y1}%" x2="${bgCoords.x2}%" y2="${bgCoords.y2}%">
    <stop offset="0%" stop-color="${design.bg}"/>
    <stop offset="100%" stop-color="${design.bg2 || '#efe6fb'}"/>
  </linearGradient>
  <filter id="softShadow" x="-25%" y="-25%" width="150%" height="150%">
    <feDropShadow dx="0" dy="3" stdDeviation="3.2" flood-color="#1e355a" flood-opacity="0.24"/>
  </filter>
  <filter id="brushGlow" x="-40%" y="-40%" width="180%" height="180%">
    <feGaussianBlur stdDeviation="3.4"/>
  </filter>
  <pattern id="grid" width="43" height="43" patternUnits="userSpaceOnUse"><path d="M0 0V43M0 0H43" stroke="white" opacity=".36" stroke-width="16"/></pattern>
  <pattern id="patDots" width="32" height="32" patternUnits="userSpaceOnUse"><circle cx="16" cy="16" r="4.2" fill="white" opacity=".48"/></pattern>
  <pattern id="patStars" width="54" height="54" patternUnits="userSpaceOnUse"><path d="M27 14 Q28.5 25.5 40 27 Q28.5 28.5 27 40 Q25.5 28.5 14 27 Q25.5 25.5 27 14 Z" fill="white" opacity=".52"/><circle cx="10" cy="12" r="1.8" fill="white" opacity=".45"/></pattern>
  <pattern id="patStripes" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="11" height="28" fill="white" opacity=".26"/></pattern>
  <pattern id="checker" width="24" height="24" patternUnits="userSpaceOnUse">
    <rect width="24" height="24" fill="#f7fafd"/>
    <rect width="12" height="12" fill="#e5edf6"/>
    <rect x="12" y="12" width="12" height="12" fill="#e5edf6"/>
  </pattern>
  <linearGradient id="shine" x2=".9" y2=".6">
    <stop stop-color="white" stop-opacity=".55"/>
    <stop offset=".35" stop-color="#b8faff" stop-opacity=".10"/>
    <stop offset=".55" stop-color="#e5c8ff" stop-opacity=".35"/>
    <stop offset=".75" stop-color="#fff8c8" stop-opacity=".10"/>
    <stop offset="1" stop-color="#9cb4fe" stop-opacity=".42"/>
  </linearGradient>
  ${buildLayerDefs(design)}
</defs>
<g clip-path="url(#die)">
  ${design.clear ? (raw ? '' : `<g fill="url(#checker)">${g.shapeSvg}</g>`) : `<g fill="${bgFill}">${g.shapeSvg}</g>${patternUrl ? `<g fill="${patternUrl}">${g.shapeSvg}</g>` : ''}`}
  ${g.polaroidOverlay}
  ${layersSvg}
  ${liveBrushSvg}
  ${!raw && mode === 2 ? `<g fill="url(#shine)" stroke="white" stroke-width="10">${g.shapeSvg}</g>` : ''}
</g>
${raw ? '' : `<g fill="none" stroke="${design.clear ? '#8fa8cc' : 'rgba(255,255,255,0.95)'}" stroke-width="2.5" pointer-events="none">${g.shapeSvg}</g>`}
${guidesSvg}
${gizmoSvg}
</svg>`;
}

function paintStage() {
  const stage = by('stage');
  stage.innerHTML = drawSvg(false, doc);
  stage.className = (mode ? 'preview' : '') + (brushMode && !mode ? ' brush-mode' : '');
  const svg = stage.querySelector('svg');
  if (svg) {
    svg.style.transform = `scale(${zoom})`;
  }
  if (!doc.ls.length && !mode && !brushMode) {
    const hint = document.createElement('div');
    hint.className = 'empty-hint';
    hint.innerHTML = '<strong>空白自由画布</strong>从左侧添加 OC、背包素材、图形、文字，或点上方「✏️ 画笔」直接手绘涂鸦';
    stage.append(hint);
  }
}

// --- Asset Conversion & Insertion ---
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const rd = new FileReader();
    rd.onload = () => resolve(rd.result);
    rd.onerror = reject;
    rd.readAsDataURL(blob);
  });
}

async function svgUrlToPngDataUrl(url, maxDim = 1024) {
  const im = new Image();
  im.crossOrigin = 'anonymous';
  im.src = url;
  await im.decode();
  const nw = im.naturalWidth || 800;
  const nh = im.naturalHeight || 800;
  const scale = Math.min(1, maxDim / Math.max(nw, nh));
  const cw = Math.max(1, Math.round(nw * scale));
  const ch = Math.max(1, Math.round(nh * scale));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  c.getContext('2d').drawImage(im, 0, 0, cw, ch);
  return { src: c.toDataURL('image/png'), r: ch / cw };
}

let wenkaiLoaded = false;
function ensureWenkaiFont() {
  if (wenkaiLoaded) return;
  wenkaiLoaded = true;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = '/assets/fonts/signature.css';
  document.head.append(link);
}

async function loadImageAsset(url, isSvg = false) {
  const cacheKey = `${url}|${isSvg ? 'svg' : 'bin'}`;
  if (imageCache.has(cacheKey)) return imageCache.get(cacheKey);

  let result;
  if (isSvg || url.startsWith('data:image/svg+xml') || /\.svg(\?|$)/i.test(url)) {
    result = await svgUrlToPngDataUrl(url, 1024);
  } else {
    try {
      const res = await fetch(url, { mode: 'same-origin', cache: 'force-cache', signal: AbortSignal.timeout(12000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(blob.type) || blob.size > 16e6) {
        throw new Error('格式不支持');
      }
      const src = await blobToDataUrl(blob);
      const im = new Image();
      im.src = src;
      await im.decode();
      result = { src, r: im.naturalHeight / Math.max(1, im.naturalWidth) };
    } catch {
      // Fallback: decode already-cached Image element into lossless PNG data URL
      result = await svgUrlToPngDataUrl(url, 1600);
    }
  }
  imageCache.set(cacheKey, result);
  return result;
}

function nextOffset() {
  const count = doc.ls.filter((l) => !l.bgLayer && !l.frameLayer).length;
  const step = ((count % 5) - 2) * 24;
  return { x: step, y: (doc.p === 1 ? -80 : 0) + Math.round(step * 0.65) };
}

function addLayer(k, n, extra = {}, insertBottom = false) {
  if (brushMode && k !== 'brush') {
    brushMode = false;
    by('brushToggle')?.classList.remove('on');
    const bar = by('brushBar');
    if (bar) bar.hidden = true;
  }
  change(() => {
    const pos = extra.x !== undefined || extra.y !== undefined ? {} : nextOffset();
    const defaultW = k === 'text' ? 120 : ['a', 'b', 'pic'].includes(k) ? 260 : 120;
    const item = { ...layer(k, n, pos.x ?? 0, pos.y ?? 0, defaultW, 0), ...extra };
    if (insertBottom) {
      if (item.bgLayer && doc.ls[0]?.bgLayer && !doc.ls[0].lock) {
        doc.ls[0] = item;
        setSingleSel(0);
      } else {
        doc.ls.unshift(item);
        setSingleSel(0);
      }
    } else {
      doc.ls.push(item);
      setSingleSel(doc.ls.length - 1);
    }
  });
}

async function addCatalogItem(item) {
  if (item.vectorKind) {
    addLayer(item.vectorKind, item.name, { w: item.defaultWidth || 130 });
    toast(`已添加「${item.name}」`);
    return;
  }
  try {
    toast(`正在载入「${item.name}」…`);
    const { src, r } = await loadImageAsset(item.url, !!item.isSvg);
    const g = canvasGeometry(doc);
    if (item.isBackground) {
      const coverW = Math.round(Math.max(g.vbW, g.vbH / r) * 1.03);
      addLayer('pic', `背景 · ${item.name}`, {
        src, r, x: 0, y: 0, w: coverW, a: 0, bgLayer: true,
      }, true);
      toast(`已应用背景「${item.name}」（可在图层中调整或删除）`);
      return;
    }
    if (item.isFrame) {
      const fitW = Math.round(Math.min(g.vbW, g.vbH / r) * 0.98);
      addLayer('pic', `边框 · ${item.name}`, {
        src, r, x: 0, y: doc.p === 1 ? -80 : 0, w: fitW, a: 0, frameLayer: true,
      });
      toast(`已添加边框「${item.name}」`);
      return;
    }
    const baseW = item.defaultWidth || 240;
    const w = Math.round(clamp(baseW / Math.max(0.75, Math.sqrt(r)), 90, Math.min(g.vbW * 0.82, 480)));
    addLayer('pic', item.name.slice(0, 80), { src, r, w });
    toast(`已添加「${item.name}」`);
  } catch {
    toast(`素材「${item.name}」暂不可读取，请换一张或上传本地图片`);
  }
}

// --- Optional Group Pose & Starter Templates (never forced, never limits character count) ---
function applyPose(j) {
  const candidates = doc.ls.filter((l) => isRoleLayer(l) && !l.hide);
  const [u, v] = candidates.slice(-2);
  if (!v || u.lock || v.lock) {
    toast('画布中至少需要两位未锁定且可见的角色图层');
    return;
  }
  change(() => {
    if (j === 3) {
      for (const key of ['x', 'y', 'a', 'w']) [u[key], v[key]] = [v[key], u[key]];
    } else {
      doc.ls = doc.ls.filter((l) => !['scarf', 'love'].includes(l.k) || l.lock);
      const paired = j >= 4;
      if (paired) {
        doc.ls.push(layer(j === 4 ? 'scarf' : 'love', j === 4 ? '双人围巾' : '捧心手套', 0, (doc.p === 1 ? -80 : 0) + 104, j === 4 ? 398 : 248));
        j = 0;
      }
      const [x, y, z, r, w] = [[109, 0, 0, -10, 280], [132, 0, 0, 0, 245], [70, -86, 84, -14, 245]][j];
      [u, v].forEach((l, idx) => Object.assign(l, {
        x: idx ? x : -x,
        y: (idx ? z : y) - (paired ? 26 : 0) - (doc.p === 1 ? 80 : 0),
        a: idx ? -r : r,
        w: Math.round((paired ? 247 : w) / Math.max(1, l.r || 1)),
        hide: false,
      }));
    }
    sel = -1;
  });
  toast('已应用可选合影排版，你仍可自由增删和微调任意角色');
}

function choosePreset(p) {
  if (p === doc.p) return;
  change(() => {
    const off = (doc.p === 1 ? 80 : 0) - (p === 1 ? 80 : 0);
    for (const l of doc.ls) {
      if (!l.bgLayer) l.y += off;
    }
    doc.p = p;
    if (p === 1) doc.clear = true;
    else if (p !== 5 && doc.clear && !doc.ls.length) doc.clear = false;
    sel = -1;
  });
}

function swapOrientation() {
  const g = canvasGeometry(doc);
  if (!g.rotatable) {
    toast('当前异形刀模不支持切换横竖，可切换至小卡、拍立得或自由画布');
    return;
  }
  change(() => {
    if (doc.p === 5) {
      const oldW = doc.customW || 1200;
      doc.customW = doc.customH || 1200;
      doc.customH = oldW;
    } else {
      doc.orient = doc.orient === 'landscape' ? 'portrait' : 'landscape';
    }
  });
}

// --- Modal Dialog Helper ---
function showDialog(title, desc, buttons = [], extraNode = null) {
  const box = by('box');
  box.innerHTML = `<h3>${esc(title)}</h3><p>${esc(desc)}</p>`;
  if (extraNode) box.append(extraNode);
  const actions = document.createElement('div');
  actions.className = 'dialog-actions';
  for (const item of buttons) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = item.label;
    if (item.primary) b.className = 'primary';
    if (item.danger) b.className = 'danger';
    b.onclick = () => {
      if (!item.keepOpen) box.close();
      item.onClick?.();
    };
    actions.append(b);
  }
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = '关闭';
  closeBtn.onclick = () => box.close();
  actions.append(closeBtn);
  box.append(actions);
  if (!box.open) box.showModal();
}

function openTemplatesDialog() {
  const wrap = document.createElement('div');
  const tTitle = document.createElement('div');
  tTitle.className = 'lib-section-title';
  tTitle.textContent = '可选起手模板（不限制自由编辑）';
  wrap.append(tTitle);

  const tGrid = document.createElement('div');
  tGrid.className = 'template-grid';
  const templates = [
    { name: '空白自由画布', desc: '1200×1200 空白起手', fn: () => change(() => { doc = blankDoc(5); sel = -1; }) },
    { name: '空白圆形徽章', desc: '58×58 mm 徽章刀模', fn: () => change(() => { doc = blankDoc(0); sel = -1; }) },
    { name: '冬日双人徽章示例', desc: '吱吱&菜菜经典示例', fn: () => change(() => { doc = demoDoc(); sel = -1; }) },
    {
      name: '拍立得透明框起手',
      desc: '54×86 mm 拍立得',
      fn: () => change(() => {
        doc = { ...blankDoc(3), bg: '#eef5fc', clear: false };
        sel = -1;
      }),
    },
  ];
  for (const tpl of templates) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'template-card';
    b.innerHTML = `<strong>${esc(tpl.name)}</strong><small>${esc(tpl.desc)}</small>`;
    b.onclick = () => { by('box').close(); tpl.fn(); toast(`已切换至「${tpl.name}」`); };
    tGrid.append(b);
  }
  wrap.append(tGrid);

  const pTitle = document.createElement('div');
  pTitle.className = 'lib-section-title';
  pTitle.textContent = '可选双人合影排版（作用在最上方两位可见角色）';
  wrap.append(pTitle);

  const pGrid = document.createElement('div');
  pGrid.className = 'template-grid';
  ['脸贴脸', '并排站位', '错位探头', '交换位置', '共围一条围巾', '一起捧心'].forEach((label, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.onclick = () => { by('box').close(); applyPose(idx); };
    pGrid.append(b);
  });
  wrap.append(pGrid);

  showDialog('模板与合影动作（可选）', '模板与合影动作仅作为排版起点，不会限制你的角色数量、位置、背景或装饰组合。', [], wrap);
}

// --- Left Asset Library Renderer ---
function renderCategoryTabs() {
  const wrap = by('catTabs');
  wrap.replaceChildren();
  for (const cat of STUDIO_CATEGORIES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cat-tab' + (activeCategory === cat.id ? ' on' : '');
    b.textContent = cat.label;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(activeCategory === cat.id));
    b.onclick = () => {
      activeCategory = cat.id;
      renderCategoryTabs();
      renderLibraryBody();
    };
    wrap.append(b);
  }
}

function makeAssetCard(item, opts = {}) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'asset-card';
  const thumb = document.createElement('div');
  thumb.className = 'asset-thumb' + (item.isBackground ? ' scene' : '');
  if (item.vectorKind) {
    let svgInner;
    if (item.vectorKind === 'a') svgInner = headSvg(false);
    else if (item.vectorKind === 'b') svgInner = headSvg(true);
    else if (item.vectorKind === 'scarf') svgInner = scarfSvg();
    else if (item.vectorKind === 'love') svgInner = loveSvg();
    else svgInner = '<g transform="translate(-50 -50)">' + assetMark(item.vectorKind, '#4b73b2', false) + '</g>';
    thumb.innerHTML = miniSvg(svgInner);
  } else {
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.alt = item.name;
    img.src = item.url || item.src;
    thumb.append(img);
  }
  const meta = document.createElement('div');
  meta.className = 'asset-meta';
  meta.innerHTML = `<span class="asset-name" title="${esc(item.name)}">${esc(item.name)}</span>${item.tag ? `<span class="asset-tag">${esc(item.tag)}</span>` : ''}`;
  card.append(thumb, meta);
  card.onclick = opts.onClick || (() => addCatalogItem(item));
  return card;
}

function renderLibraryBody() {
  const catMeta = STUDIO_CATEGORIES.find((c) => c.id === activeCategory) || STUDIO_CATEGORIES[0];
  by('libTitle').textContent = catMeta.label;
  by('libHint').textContent = catMeta.hint;
  const body = by('libBody');
  body.replaceChildren();

  if (activeCategory === 'oc') {
    const notice = document.createElement('div');
    notice.className = 'lib-notice';
    notice.innerHTML = `遵守岛民形象库创作授权：请选择本人或已获许可的形象。公开展览不等于允许他人商用或自印。<br><a href="/islanders.html">查看岛民画廊 ↗</a>`;
    body.append(notice);

    if (!ocLoaded) {
      const p = document.createElement('div');
      p.className = 'lib-notice';
      p.textContent = '正在读取岛民形象库…';
      body.append(p);
      return;
    }
    if (!ocList.length) {
      const p = document.createElement('div');
      p.className = 'lib-notice';
      p.textContent = ocError || '当前画廊暂无公开透明立绘，可切换到「吱菜角色」或「个人上传」自由创作。';
      body.append(p);
      return;
    }
    const grid = document.createElement('div');
    grid.className = 'asset-grid';
    for (const oc of ocList) {
      grid.append(makeAssetCard({ name: oc.name, url: oc.image, tag: '岛民OC' }, {
        onClick: () => {
          showDialog(
            '岛民形象创作授权确认',
            `我确认拥有「${oc.name}」的创作使用许可。添加后图片仅保存在本机草稿与导出的工程文件中，你可以自由添加多位 OC 并任意摆放。`,
            [{
              label: '确认添加到画布',
              primary: true,
              onClick: () => addCatalogItem({ name: oc.name, url: oc.image, defaultWidth: 280 }),
            }],
          );
        },
      }));
    }
    body.append(grid);
    return;
  }

  if (activeCategory === 'owned') {
    if (!ownedLoaded) {
      const p = document.createElement('div');
      p.className = 'lib-notice';
      p.textContent = '正在读取我的背包与装扮素材…';
      body.append(p);
      return;
    }
    if (!meInfo) {
      const p = document.createElement('div');
      p.className = 'lib-notice';
      p.innerHTML = '登录岛民账号后，你在扭蛋屋和周边商店获得的透明头像框、勋章与纪念品会自动同步到这里，点击即可自由入画。<br><a href="/login.html?next=/studio/">去登岛登录 ↗</a>';
      body.append(p);
      return;
    }
    if (!ownedAssets.length) {
      const p = document.createElement('div');
      p.className = 'lib-notice';
      p.innerHTML = '你的背包里还没有可用的透明素材。去<a href="/winter-gacha.html">雪啾扭蛋屋</a>或<a href="/winter-shop.html">周边商店</a>解锁头像框、勋章和纪念品吧！';
      body.append(p);
      return;
    }
    const notice = document.createElement('div');
    notice.className = 'lib-notice';
    notice.textContent = `已同步 ${ownedAssets.length} 件你拥有的专属透明素材，点击添加到画布。`;
    body.append(notice);
    const grid = document.createElement('div');
    grid.className = 'asset-grid';
    for (const item of ownedAssets) {
      grid.append(makeAssetCard(item));
    }
    body.append(grid);
    return;
  }

  if (activeCategory === 'shapes') {
    const notice = document.createElement('div');
    notice.className = 'lib-notice';
    notice.textContent = '点击添加任意图形到画布，可在右侧「属性」中自由调整填充色、渐变、描边粗细、圆角与阴影。';
    body.append(notice);
    const grid = document.createElement('div');
    grid.className = 'asset-grid';
    for (const sp of SHAPE_PRESETS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'asset-card';
      const thumb = document.createElement('div');
      thumb.className = 'asset-thumb';
      const previewLayer = { k: 'shape', shapeType: sp.id, color: sp.fill, stroke: sp.stroke, strokeW: sp.strokeW, rx: sp.rx, r: sp.r };
      thumb.innerHTML = miniSvg(renderLayerArt(previewLayer, -1));
      const meta = document.createElement('div');
      meta.className = 'asset-meta';
      meta.innerHTML = `<span class="asset-name">${esc(sp.name)}</span><span class="asset-tag">${esc(sp.tag)}</span>`;
      card.append(thumb, meta);
      card.onclick = () => {
        addLayer('shape', sp.name, {
          shapeType: sp.id,
          color: sp.fill,
          fill2: sp.fill2,
          useGrad: !!sp.useGrad,
          gradAngle: 135,
          stroke: sp.stroke,
          strokeW: sp.strokeW,
          rx: sp.rx,
          r: sp.r,
          w: sp.w,
          alpha: sp.alpha ?? 1,
          shadow: sp.id === 'rect' || sp.id === 'bubble',
        });
        switchRightTab('props');
        toast(`已添加「${sp.name}」`);
      };
      grid.append(card);
    }
    body.append(grid);
    return;
  }

  if (activeCategory === 'text') {
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'primary';
    addBtn.style.width = '100%';
    addBtn.style.marginBottom = '10px';
    addBtn.textContent = '＋ 添加自定义文字图层';
    addBtn.onclick = () => {
      addLayer('text', '我的不吱岛', { font: 'zcool', fontSize: 32, color: '#2b4771', outline: '#ffffff', outlineWidth: 2.8, w: 120 });
      switchRightTab('props');
    };
    body.append(addBtn);

    const list = document.createElement('div');
    list.className = 'text-preset-list';
    for (const tp of TEXT_PRESETS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'text-preset-btn';
      const fontDef = STUDIO_FONTS[tp.font] || STUDIO_FONTS.rounded;
      b.innerHTML = `<span style="font-family:${esc(fontDef.family)};color:${tp.color}">${esc(tp.text)}</span><small>${esc(tp.label)} · ${esc(fontDef.name)}</small>`;
      b.onclick = () => {
        if (tp.font === 'wenkai') ensureWenkaiFont();
        addLayer('text', tp.text, {
          font: tp.font,
          fontSize: tp.fontSize,
          fontWeight: tp.fontWeight,
          color: tp.color,
          outline: tp.outline,
          outlineWidth: tp.outlineWidth,
          tracking: tp.tracking,
          w: tp.w,
          ...(tp.textMode ? { textMode: tp.textMode } : {}),
          ...(tp.arcRadius ? { arcRadius: tp.arcRadius } : {}),
          ...(tp.textBg ? { textBg: true, textBgColor: tp.textBgColor || '#ffffff', textBgOpacity: 0.9 } : {}),
        });
        switchRightTab('props');
        toast(`已添加「${tp.label}」`);
      };
      list.append(b);
    }
    body.append(list);
    return;
  }

  if (activeCategory === 'upload') {
    const drop = document.createElement('button');
    drop.type = 'button';
    drop.className = 'upload-drop';
    drop.innerHTML = '<strong>＋ 选择本地 PNG / JPG / WebP</strong><small>支持多选 · 单张 ≤ 16 MB · 仅存本机浏览器，不上传服务器</small>';
    drop.onclick = () => by('upload').click();
    body.append(drop);

    if (!localUploads.length) {
      const empty = document.createElement('div');
      empty.className = 'lib-notice';
      empty.textContent = '还没有本机上传的素材。上传后会自动保留在这里，方便重复添加到不同作品中。';
      body.append(empty);
      return;
    }
    const grid = document.createElement('div');
    grid.className = 'asset-grid';
    for (const item of localUploads) {
      const wrap = document.createElement('div');
      wrap.className = 'upload-item';
      const card = makeAssetCard({ name: item.name, src: item.src, tag: '本机' }, {
        onClick: () => {
          const g = canvasGeometry(doc);
          const w = Math.round(clamp(280 / Math.max(0.75, Math.sqrt(item.r || 1)), 90, g.vbW * 0.8));
          addLayer('pic', item.name.slice(0, 80), { src: item.src, r: item.r || 1, w });
          toast(`已添加「${item.name}」`);
        },
      });
      card.style.width = '100%';
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'upload-del';
      del.title = '从本机素材库移除';
      del.textContent = '×';
      del.onclick = (e) => {
        e.stopPropagation();
        removeLocalUpload(item.id);
      };
      wrap.append(card, del);
      grid.append(wrap);
    }
    body.append(grid);
    return;
  }

  if (activeCategory === 'backgrounds') {
    const quick = document.createElement('div');
    quick.className = 'row';
    quick.style.marginTop = '0';
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = doc.clear ? 'on' : '';
    clearBtn.textContent = '透明底';
    clearBtn.onclick = () => { change(() => { doc.clear = !doc.clear; }); renderLibraryBody(); };
    const gradBtn = document.createElement('button');
    gradBtn.type = 'button';
    gradBtn.className = !doc.clear && doc.bgMode === 'gradient' ? 'on' : '';
    gradBtn.textContent = '渐变底';
    gradBtn.onclick = () => { change(() => { doc.bgMode = doc.bgMode === 'gradient' ? 'solid' : 'gradient'; doc.clear = false; }); renderLibraryBody(); };
    quick.append(clearBtn, gradBtn);
    body.append(quick);

    const gTitle = document.createElement('div');
    gTitle.className = 'lib-section-title';
    gTitle.innerHTML = '<span>冬日渐变预设</span>';
    body.append(gTitle);

    const gradWrap = document.createElement('div');
    gradWrap.className = 'grad-swatches';
    for (const gr of BG_GRADIENTS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'grad-swatch' + (gr.c1 === '#1a2b4c' ? ' is-dark' : '') + (!doc.clear && doc.bgMode === 'gradient' && doc.bg === gr.c1 && doc.bg2 === gr.c2 ? ' on' : '');
      b.style.background = `linear-gradient(${gr.angle}deg, ${gr.c1}, ${gr.c2})`;
      b.textContent = gr.label;
      b.onclick = () => {
        change(() => {
          doc.clear = false;
          doc.bgMode = 'gradient';
          doc.bg = gr.c1;
          doc.bg2 = gr.c2;
          doc.bgAngle = gr.angle;
        });
        renderLibraryBody();
      };
      gradWrap.append(b);
    }
    body.append(gradWrap);

    const pChips = document.createElement('div');
    pChips.className = 'chip-grid';
    const curPat = doc.pattern || (doc.grid ? 'grid' : 'none');
    for (const pt of BG_PATTERNS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = !doc.clear && curPat === pt.id ? 'on' : '';
      b.textContent = pt.label;
      b.onclick = () => {
        change(() => {
          doc.clear = false;
          doc.pattern = pt.id;
          doc.grid = pt.id === 'grid';
        });
        renderLibraryBody();
      };
      pChips.append(b);
    }
    body.append(pChips);

    const sw = document.createElement('div');
    sw.className = 'swatches';
    for (const c of BG_PALETTE) {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.background = c;
      b.className = !doc.clear && doc.bgMode !== 'gradient' && doc.bg.toLowerCase() === c.toLowerCase() ? 'on' : '';
      b.setAttribute('aria-label', `底色 ${c}`);
      b.onclick = () => { change(() => { doc.bg = c; doc.bgMode = 'solid'; doc.clear = false; }); renderLibraryBody(); };
      sw.append(b);
    }
    body.append(sw);

    const lbl = document.createElement('div');
    lbl.className = 'lib-section-title';
    lbl.innerHTML = '<span>实景海岛背景（添加为可调底层）</span>';
    body.append(lbl);
  }

  const items = assetLibrary[activeCategory] || [];
  const grid = document.createElement('div');
  grid.className = 'asset-grid';
  for (const item of items) {
    grid.append(makeAssetCard(item));
  }
  body.append(grid);
}

// --- Right Inspector: Properties / Layers / Canvas ---
function switchRightTab(tab) {
  rightTab = tab;
  for (const [id, key] of [['tabProps', 'props'], ['tabLayers', 'layers'], ['tabCanvas', 'canvas']]) {
    by(id).className = tab === key ? 'on' : '';
  }
  by('paneProps').hidden = tab !== 'props';
  by('paneLayers').hidden = tab !== 'layers';
  by('paneCanvas').hidden = tab !== 'canvas';
}

function renderQuickOps() {
  const wrap = by('quickOps');
  wrap.replaceChildren();
  const l = current();
  if (!l) {
    const addTxt = document.createElement('button');
    addTxt.type = 'button';
    addTxt.textContent = '＋ 加文字';
    addTxt.onclick = () => {
      addLayer('text', '一起上岛', { font: 'zcool', fontSize: 32, color: '#2b4771', outline: '#ffffff', outlineWidth: 2.8, w: 120 });
      switchRightTab('props');
    };
    const addUp = document.createElement('button');
    addUp.type = 'button';
    addUp.textContent = '＋ 传本地图';
    addUp.onclick = () => by('upload').click();
    wrap.append(addTxt, addUp);
    return;
  }
  const ops = [
    { label: '复制', fn: duplicateCurrent, disabled: !!l.lock },
    { label: '镜像', fn: () => editField('flip', !current().flip), disabled: !!l.lock },
    { label: '上移', fn: () => moveLayer(1), disabled: sel >= doc.ls.length - 1 },
    { label: '下移', fn: () => moveLayer(-1), disabled: sel <= 0 },
    { label: l.lock ? '解锁' : '锁定', fn: () => editField('lock', !current().lock) },
    { label: '删除', fn: removeCurrent, danger: true, disabled: !!l.lock },
  ];
  for (const op of ops) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = op.label;
    if (op.danger) b.className = 'danger';
    b.disabled = !!op.disabled;
    b.onclick = op.fn;
    wrap.append(b);
  }
}

function renderCanvasPane() {
  const pane = by('paneCanvas');
  const g = canvasGeometry(doc);
  const curPat = doc.pattern || (doc.grid ? 'grid' : 'none');
  const isGrad = doc.bgMode === 'gradient';
  pane.innerHTML = `
    <div class="card-section">
      <h3>刀模预设与自由画布</h3>
      <div class="preset-grid" id="presetGrid"></div>
    </div>
    <div class="card-section" id="customDimSection" ${doc.p === 5 ? '' : 'hidden'}>
      <h3>自定义像素尺寸 <small>精准导出无拉伸</small></h3>
      <div class="row">
        <label class="field" style="margin:0">宽 (px)<input id="customW" type="number" min="200" max="4096" step="10" value="${doc.customW || 1200}"></label>
        <label class="field" style="margin:0">高 (px)<input id="customH" type="number" min="200" max="4096" step="10" value="${doc.customH || 1200}"></label>
      </div>
      <div class="ratio-chips" id="ratioChips"></div>
      <label class="field">画布圆角 <output>${doc.customRadius || 0}</output><input id="customRadius" type="range" min="0" max="120" step="2" value="${doc.customRadius || 0}"></label>
    </div>
    <div class="card-section">
      <div class="row">
        <button type="button" id="swapOrientBtn" ${g.rotatable ? '' : 'disabled'}>⇄ 切换横竖方向</button>
        <button type="button" id="canvasClearBtn" class="${doc.clear ? 'on' : ''}">透明背景</button>
      </div>
    </div>
    <hr class="divider">
    <div class="card-section">
      <h3>画布底色与渐变 <small>仅作用于作品底色</small></h3>
      <div class="row">
        <button type="button" id="bgModeSolid" class="${!doc.clear && !isGrad ? 'on' : ''}">纯色底</button>
        <button type="button" id="bgModeGrad" class="${!doc.clear && isGrad ? 'on' : ''}">渐变底</button>
      </div>
      <div class="grad-swatches" id="canvasGradSwatches"></div>
      <div class="swatches" id="canvasSwatches"></div>
      <div class="row">
        <label class="color-row" style="margin:0"><span>主色</span><input type="color" id="bgColorPicker" aria-label="自定义作品底色" value="${doc.bg}"></label>
        <label class="color-row" style="margin:0" ${isGrad ? '' : 'hidden'}><span>副色</span><input type="color" id="bgColor2Picker" aria-label="自定义渐变副色" value="${doc.bg2 || '#efe6fb'}"></label>
      </div>
      <label class="field" ${isGrad ? '' : 'hidden'}>渐变角度 <output>${doc.bgAngle ?? 135}°</output><input id="bgAngleRange" type="range" min="0" max="360" step="5" value="${doc.bgAngle ?? 135}"></label>
      <div class="lib-section-title" style="margin-top:8px"><span>底纹装饰</span></div>
      <div class="chip-grid" id="canvasPatternChips"></div>
    </div>
  `;

  const presetGrid = pane.querySelector('#presetGrid');
  for (const pr of CANVAS_PRESETS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'preset-btn' + (doc.p === pr.id ? ' on' : '');
    const iconShape = pr.id === 5
      ? '<rect x="-250" y="-250" width="500" height="500" rx="48" stroke-dasharray="60 35"/>'
      : LEGACY_SHAPES[pr.id];
    b.innerHTML = `<svg viewBox="-340 -490 680 980" aria-hidden="true"><g fill="${doc.p === pr.id ? '#dcebfa' : '#f4f8fe'}" stroke="#5b7fb6" stroke-width="34">${iconShape}</g></svg><span>${esc(pr.short)}</span>`;
    b.onclick = () => choosePreset(pr.id);
    presetGrid.append(b);
  }

  const ratioChips = pane.querySelector('#ratioChips');
  if (ratioChips) {
    for (const sz of FREEFORM_SIZES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = (doc.p === 5 && doc.customW === sz.w && doc.customH === sz.h) ? 'on' : '';
      b.textContent = sz.label;
      b.onclick = () => change(() => { doc.p = 5; doc.customW = sz.w; doc.customH = sz.h; });
      ratioChips.append(b);
    }
  }

  const cwInput = pane.querySelector('#customW');
  const chInput = pane.querySelector('#customH');
  const crInput = pane.querySelector('#customRadius');
  if (cwInput) cwInput.onchange = () => change(() => { doc.customW = Math.round(clamp(Number(cwInput.value) || 1200, 200, 4096)); });
  if (chInput) chInput.onchange = () => change(() => { doc.customH = Math.round(clamp(Number(chInput.value) || 1200, 200, 4096)); });
  if (crInput) {
    let started = false;
    crInput.oninput = () => {
      if (!started) { before(); started = true; }
      doc.customRadius = Number(crInput.value);
      crInput.previousElementSibling.value = doc.customRadius;
      paintStage();
      saveDraft();
    };
    crInput.onchange = () => { started = false; render(); };
  }

  pane.querySelector('#swapOrientBtn').onclick = swapOrientation;
  pane.querySelector('#canvasClearBtn').onclick = () => change(() => { doc.clear = !doc.clear; });
  pane.querySelector('#bgModeSolid').onclick = () => change(() => { doc.bgMode = 'solid'; doc.clear = false; });
  pane.querySelector('#bgModeGrad').onclick = () => change(() => { doc.bgMode = 'gradient'; doc.clear = false; });
  pane.querySelector('#bgColorPicker').onchange = (e) => change(() => { doc.bg = e.target.value; doc.clear = false; });
  const bg2Input = pane.querySelector('#bgColor2Picker');
  if (bg2Input) bg2Input.onchange = (e) => change(() => { doc.bg2 = e.target.value; doc.bgMode = 'gradient'; doc.clear = false; });
  const angRange = pane.querySelector('#bgAngleRange');
  if (angRange) {
    let started = false;
    angRange.oninput = () => {
      if (!started) { before(); started = true; }
      doc.bgAngle = Number(angRange.value);
      angRange.previousElementSibling.value = `${doc.bgAngle}°`;
      paintStage();
      saveDraft();
    };
    angRange.onchange = () => { started = false; render(); };
  }

  const gradWrap = pane.querySelector('#canvasGradSwatches');
  for (const gr of BG_GRADIENTS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'grad-swatch' + (gr.c1 === '#1a2b4c' ? ' is-dark' : '') + (!doc.clear && isGrad && doc.bg === gr.c1 && doc.bg2 === gr.c2 ? ' on' : '');
    b.style.background = `linear-gradient(${gr.angle}deg, ${gr.c1}, ${gr.c2})`;
    b.textContent = gr.label;
    b.onclick = () => change(() => {
      doc.clear = false;
      doc.bgMode = 'gradient';
      doc.bg = gr.c1;
      doc.bg2 = gr.c2;
      doc.bgAngle = gr.angle;
    });
    gradWrap.append(b);
  }

  const sw = pane.querySelector('#canvasSwatches');
  for (const c of BG_PALETTE) {
    const b = document.createElement('button');
    b.type = 'button';
    b.style.background = c;
    b.className = !doc.clear && !isGrad && doc.bg.toLowerCase() === c.toLowerCase() ? 'on' : '';
    b.setAttribute('aria-label', `作品底色 ${c}`);
    b.onclick = () => change(() => { doc.bg = c; doc.bgMode = 'solid'; doc.clear = false; });
    sw.append(b);
  }

  const patWrap = pane.querySelector('#canvasPatternChips');
  for (const pt of BG_PATTERNS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = !doc.clear && curPat === pt.id ? 'on' : '';
    b.textContent = pt.label;
    b.onclick = () => change(() => { doc.clear = false; doc.pattern = pt.id; doc.grid = pt.id === 'grid'; });
    patWrap.append(b);
  }
}

function renderPropsPane() {
  const pane = by('paneProps');
  const l = current();
  if (!l) {
    pane.innerHTML = `
      <div class="card-section">
        <h3>当前未选中对象</h3>
        <div class="lib-notice">
          点击画布中的任意素材即可选中，直接拖拽移动（支持智能吸附对齐）、拉动四角控制柄缩放、拖动顶部圆柄旋转。<br><br>
          按住 <b>Shift</b> 点击可多选图层批量移动；点上方「✏️ 画笔」可直接在画布上自由手绘或画星光笔迹。
        </div>
        <div class="row">
          <button type="button" id="jumpCanvasBtn">画布规格与渐变</button>
          <button type="button" id="jumpLayersBtn">管理图层 (${doc.ls.length})</button>
        </div>
      </div>
    `;
    pane.querySelector('#jumpCanvasBtn').onclick = () => switchRightTab('canvas');
    pane.querySelector('#jumpLayersBtn').onclick = () => switchRightTab('layers');
    return;
  }

  const selCount = getSelectedIndices().length;
  const kindTitle = l.k === 'text' ? '文字属性' : l.k === 'shape' ? '图形属性' : l.k === 'brush' ? '笔迹属性' : l.k === 'pic' ? '图像与周边化' : '对象属性';
  let html = `
    <div class="card-section">
      <h3>${kindTitle} <small>${selCount > 1 ? `已多选 ${selCount} 层` : esc((l.n || '图层').slice(0, 14))}</small></h3>
      <div class="row">
        <button type="button" data-act="lock" class="${l.lock ? 'on' : ''}">${l.lock ? '🔓 解锁' : '🔒 锁定'}</button>
        <button type="button" data-act="hide" class="${l.hide ? 'on' : ''}">${l.hide ? '👁 显示' : '🙈 隐藏'}</button>
      </div>
    </div>
  `;

  if (!l.lock) {
    if (l.k === 'text') {
      const tm = l.textMode || 'horizontal';
      html += `
        <div class="card-section">
          <label class="field">文字内容<input type="text" id="wordInput" maxlength="100" value="${esc(l.n)}"></label>
          <div class="lib-section-title" style="margin-top:6px"><span>排版方式</span></div>
          <div class="chip-grid">
            ${[['horizontal', '横排'], ['vertical', '竖排'], ['arc-up', '上弧徽章'], ['arc-down', '下弧徽章']].map(([id, lb]) => `<button type="button" data-tmode="${id}" class="${tm === id ? 'on' : ''}">${lb}</button>`).join('')}
          </div>
          ${(tm === 'arc-up' || tm === 'arc-down') ? `<label class="field">弧形半径 <output>${Math.round(l.arcRadius ?? 135)}</output><input data-key="arcRadius" type="range" min="55" max="250" step="2" value="${l.arcRadius ?? 135}"></label>` : ''}
          <label class="field">字体<select data-key="font">${Object.entries(STUDIO_FONTS).map(([k, f]) => `<option value="${k}" ${k === (l.font || 'system') ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
          <div class="row">
            <label class="field" style="margin:0">字重<select data-key="fontWeight" data-number><option value="400" ${(l.fontWeight ?? 700) === 400 ? 'selected' : ''}>常规</option><option value="700" ${(l.fontWeight ?? 700) === 700 ? 'selected' : ''}>加粗</option></select></label>
            <label class="check" style="margin-top:18px;justify-content:center"><input type="checkbox" data-key="italic" ${l.italic ? 'checked' : ''}> 斜体</label>
          </div>
          ${[
            ['fontSize', '字号', 6, 96, 1, textSize(l)],
            ['tracking', '字距', -2, 14, 0.2, l.tracking ?? 0],
            ['outlineWidth', '描边粗细', 0, 8, 0.2, l.outlineWidth ?? 1.6],
          ].map(([k, label, min, max, step, val]) => `<label class="field">${label}<output>${Number(val.toFixed(1))}</output><input data-key="${k}" type="range" min="${min}" max="${max}" step="${step}" value="${val}"></label>`).join('')}
          <div class="color-row"><span>文字颜色</span><input data-key="color" type="color" value="${l.color}"></div>
          <div class="color-row"><span>描边颜色</span><input data-key="outline" type="color" value="${l.outline || '#ffffff'}"></div>
          <div class="row">
            <label class="check"><input type="checkbox" data-key="textShadow" ${l.textShadow ? 'checked' : ''}> 立体阴影</label>
            ${tm === 'horizontal' ? `<label class="check"><input type="checkbox" data-key="textBg" ${l.textBg ? 'checked' : ''}> 胶囊底框</label>` : ''}
          </div>
          ${(tm === 'horizontal' && l.textBg) ? `<div class="color-row"><span>底框颜色</span><input data-key="textBgColor" type="color" value="${l.textBgColor || '#ffffff'}"></div>` : ''}
        </div>
      `;
    } else if (l.k === 'shape') {
      html += `
        <div class="card-section">
          <div class="color-row"><span>填充主色</span><input data-key="color" type="color" value="${l.color}"></div>
          <div class="row">
            <label class="check"><input type="checkbox" data-key="useGrad" ${l.useGrad ? 'checked' : ''}> 启用渐变</label>
            <label class="check"><input type="checkbox" data-key="shadow" ${l.shadow ? 'checked' : ''}> 柔和阴影</label>
          </div>
          ${l.useGrad ? `
            <div class="color-row"><span>渐变副色</span><input data-key="fill2" type="color" value="${l.fill2 || '#efe6fb'}"></div>
            <label class="field">渐变角度 <output>${Math.round(l.gradAngle ?? 135)}°</output><input data-key="gradAngle" type="range" min="0" max="360" step="5" value="${l.gradAngle ?? 135}"></label>
          ` : ''}
          <div class="color-row"><span>描边颜色</span><input data-key="stroke" type="color" value="${l.stroke || '#ffffff'}"></div>
          <label class="field">描边粗细 <output>${Number((l.strokeW ?? 0).toFixed(1))}</output><input data-key="strokeW" type="range" min="0" max="12" step="0.5" value="${l.strokeW ?? 0}"></label>
          ${(l.shapeType === 'rect' || l.shapeType === 'bubble') ? `<label class="field">圆角大小 <output>${Math.round(l.rx ?? 16)}</output><input data-key="rx" type="range" min="0" max="42" step="1" value="${l.rx ?? 16}"></label>` : ''}
          <label class="field">高宽比例 <output>${Number((l.r ?? 1).toFixed(2))}</output><input data-key="r" type="range" min="0.22" max="2.2" step="0.02" value="${l.r ?? 1}"></label>
        </div>
      `;
    } else if (l.k === 'brush') {
      html += `
        <div class="card-section">
          <div class="chip-grid">
            ${[['solid', '圆笔'], ['dashed', '虚线'], ['glow', '✨ 星光笔']].map(([id, lb]) => `<button type="button" data-bmode="${id}" class="${(l.brushStyle || 'solid') === id ? 'on' : ''}">${lb}</button>`).join('')}
          </div>
          <div class="color-row"><span>笔迹颜色</span><input data-key="color" type="color" value="${l.color}"></div>
          <label class="field">线条粗细 <output>${Number((l.strokeW ?? 6).toFixed(1))}</output><input data-key="strokeW" type="range" min="1.5" max="24" step="0.5" value="${l.strokeW ?? 6}"></label>
        </div>
      `;
    } else if (l.k === 'pic') {
      const curMask = l.mask || 'none';
      html += `
        <div class="card-section">
          <button type="button" data-act="replace" style="width:100%;margin-bottom:8px">替换当前图片（本机上传）</button>
          <div class="lib-section-title" style="margin-top:2px"><span>裁剪蒙版</span></div>
          <div class="chip-grid">
            ${IMAGE_MASKS.map((m) => `<button type="button" data-mask="${m.id}" class="${curMask === m.id ? 'on' : ''}">${m.label}</button>`).join('')}
          </div>
          <div class="lib-section-title"><span>周边贴纸白边与阴影</span></div>
          <label class="field">贴纸白边 <output>${Math.round(l.stickerBorder || 0)}</output><input data-key="stickerBorder" type="range" min="0" max="14" step="1" value="${l.stickerBorder || 0}"></label>
          <div class="row">
            <label class="color-row" style="margin:0"><span>白边色</span><input data-key="stickerColor" type="color" value="${l.stickerColor || '#ffffff'}"></label>
            <label class="check" style="justify-content:center"><input type="checkbox" data-key="shadow" ${l.shadow ? 'checked' : ''}> 立体投影</label>
          </div>
          <div class="lib-section-title"><span>色调滤镜</span></div>
          <div class="chip-grid">
            ${IMAGE_FILTER_PRESETS.map((fp) => `<button type="button" data-fpreset="${fp.id}">${fp.label}</button>`).join('')}
          </div>
          <label class="field">亮度 <output>${Math.round(l.brightness ?? 100)}%</output><input data-key="brightness" type="range" min="50" max="150" step="1" value="${l.brightness ?? 100}"></label>
          <label class="field">对比度 <output>${Math.round(l.contrast ?? 100)}%</output><input data-key="contrast" type="range" min="50" max="150" step="1" value="${l.contrast ?? 100}"></label>
          <label class="field">饱和度 <output>${Math.round(l.saturate ?? 100)}%</output><input data-key="saturate" type="range" min="0" max="200" step="2" value="${l.saturate ?? 100}"></label>
        </div>
      `;
    } else if (['a', 'b'].includes(l.k)) {
      html += `<div class="card-section"><button type="button" data-act="replace" style="width:100%">替换当前图片（本机上传）</button></div>`;
    } else if (!['love', 'scarf'].includes(l.k)) {
      html += `<div class="card-section"><div class="color-row"><span>印章颜色</span><input data-key="color" type="color" value="${l.color}"></div></div>`;
    }

    html += `
      <hr class="divider">
      <div class="card-section">
        <h3>对齐与变换 <small>支持智能吸附</small></h3>
        <div class="align-grid">
          <button type="button" data-align="left" title="左对齐">左</button>
          <button type="button" data-align="centerH" title="水平居中">水平中</button>
          <button type="button" data-align="right" title="右对齐">右</button>
          <button type="button" data-align="top" title="顶对齐">顶</button>
          <button type="button" data-align="centerV" title="垂直居中">垂直中</button>
          <button type="button" data-align="bottom" title="底对齐">底</button>
        </div>
        <label class="field">大小 <output>${Math.round(l.w)}</output><input data-key="w" type="range" min="16" max="1800" step="1" value="${Math.round(l.w)}"></label>
        <label class="field">旋转角度 <output>${Math.round(l.a)}°</output><input data-key="a" type="range" min="-180" max="180" step="1" value="${Math.round(l.a)}"></label>
        <label class="field">透明度 <output>${Math.round(l.alpha * 100)}%</output><input data-key="alpha" type="range" min="0" max="1" step="0.01" value="${l.alpha}"></label>
        <div class="row">
          <button type="button" data-act="flip" class="${l.flip ? 'on' : ''}">⇄ 镜像</button>
          <button type="button" data-act="center">⌖ 居中</button>
          <button type="button" data-act="copy">⧉ 复制</button>
        </div>
        <div class="row">
          <button type="button" data-act="top">⤒ 置顶</button>
          <button type="button" data-act="up">↑ 上移</button>
          <button type="button" data-act="down">↓ 下移</button>
          <button type="button" data-act="bottom">⤓ 置底</button>
        </div>
        <div class="row">
          <button type="button" data-act="delete" class="danger">${selCount > 1 ? `删除所选 (${selCount} 层)` : '删除当前图层'}</button>
        </div>
      </div>
    `;
  }

  pane.innerHTML = html;

  pane.querySelectorAll('[data-tmode]').forEach((btn) => {
    btn.onclick = () => editField('textMode', btn.dataset.tmode);
  });
  pane.querySelectorAll('[data-bmode]').forEach((btn) => {
    btn.onclick = () => editField('brushStyle', btn.dataset.bmode);
  });
  pane.querySelectorAll('[data-mask]').forEach((btn) => {
    btn.onclick = () => editField('mask', btn.dataset.mask);
  });
  pane.querySelectorAll('[data-fpreset]').forEach((btn) => {
    btn.onclick = () => {
      const fp = IMAGE_FILTER_PRESETS.find((x) => x.id === btn.dataset.fpreset);
      if (!fp) return;
      change(() => Object.assign(current(), { brightness: fp.brightness, contrast: fp.contrast, saturate: fp.saturate }));
    };
  });
  pane.querySelectorAll('[data-align]').forEach((btn) => {
    btn.onclick = () => alignSelected(btn.dataset.align);
  });

  pane.querySelectorAll('[data-act]').forEach((btn) => {
    btn.onclick = () => {
      const act = btn.dataset.act;
      if (act === 'lock') editField('lock', !current().lock);
      else if (act === 'hide') editField('hide', !current().hide);
      else if (act === 'replace') by('replace').click();
      else if (act === 'flip') editField('flip', !current().flip);
      else if (act === 'center') centerCurrent();
      else if (act === 'copy') duplicateCurrent();
      else if (act === 'up') moveLayer(1);
      else if (act === 'down') moveLayer(-1);
      else if (act === 'top') moveLayerTo(doc.ls.length - 1);
      else if (act === 'bottom') moveLayerTo(0);
      else if (act === 'delete') removeSelected();
    };
  });

  pane.querySelectorAll('input,select').forEach((el) => {
    let started = false;
    el.oninput = () => {
      if (!started) { before(); started = true; }
      const k = el.dataset.key || 'n';
      l[k] = el.type === 'checkbox'
        ? el.checked
        : (el.type === 'range' || el.hasAttribute('data-number')) ? Number(el.value) : el.value;
      if (el.type === 'range') {
        const out = el.previousElementSibling;
        if (out) {
          if (k === 'a' || k === 'gradAngle') out.value = `${Math.round(l[k])}°`;
          else if (k === 'alpha') out.value = `${Math.round(l[k] * 100)}%`;
          else if (['brightness', 'contrast', 'saturate'].includes(k)) out.value = `${Math.round(l[k])}%`;
          else out.value = Number(Number(l[k]).toFixed(2));
        }
      }
      mode = 0;
      paintStage();
      saveDraft();
      by('undo').disabled = !stack.length;
      by('redo').disabled = !next.length;
    };
    el.onchange = () => {
      started = false;
      renderLayersPane();
      if (el.type !== 'text') render();
    };
  });
}

function renderLayersPane() {
  const pane = by('paneLayers');
  pane.replaceChildren();
  const head = document.createElement('div');
  head.className = 'card-section';
  head.style.marginBottom = '8px';
  head.innerHTML = `<h3>图层顺序（Shift 点击多选）<small>${doc.ls.length} 层</small></h3>`;
  pane.append(head);

  const selectedIndices = getSelectedIndices();
  if (selectedIndices.length > 1) {
    const mbar = document.createElement('div');
    mbar.className = 'multi-bar';
    mbar.innerHTML = `<span>已选中 <b>${selectedIndices.length}</b> 个图层</span><div><button type="button" id="multiCenterBtn">居中</button> <button type="button" id="multiDelBtn" class="danger">删除</button></div>`;
    mbar.querySelector('#multiCenterBtn').onclick = () => alignSelected('centerH');
    mbar.querySelector('#multiDelBtn').onclick = removeSelected;
    pane.append(mbar);
  }

  if (!doc.ls.length) {
    const empty = document.createElement('div');
    empty.className = 'lib-notice';
    empty.textContent = '画布暂无图层，请先从素材库添加角色、背包素材、图形、背景或使用画笔手绘。';
    pane.append(empty);
    return;
  }

  const list = document.createElement('div');
  list.className = 'layer-list';
  for (let i = doc.ls.length - 1; i >= 0; i--) {
    const l = doc.ls[i];
    const isMulti = multiSel.has(i) && i !== sel;
    const row = document.createElement('div');
    row.className = 'layer-item' + (i === sel ? ' on' : '') + (isMulti ? ' multi' : '') + (l.hide ? ' is-hidden' : '');
    row.onclick = (e) => {
      if (e.shiftKey) {
        if (multiSel.has(i)) {
          multiSel.delete(i);
          if (sel === i) sel = multiSel.size ? [...multiSel][0] : -1;
        } else {
          multiSel.add(i);
          sel = i;
        }
      } else {
        setSingleSel(i);
      }
      mode = 0;
      render();
    };

    const thumb = document.createElement('div');
    thumb.className = 'layer-thumb';
    if (l.k === 'pic') {
      const img = document.createElement('img');
      img.src = l.src;
      img.alt = '';
      thumb.append(img);
    } else if (l.k === 'text') {
      thumb.textContent = 'Aa';
    } else if (l.k === 'brush') {
      thumb.textContent = l.brushStyle === 'glow' ? '✨' : '✏️';
    } else {
      thumb.innerHTML = `<svg viewBox="-56 -56 112 112" width="28" height="28">${renderLayerArt(l, -1)}</svg>`;
    }

    const info = document.createElement('div');
    info.className = 'layer-info';
    const typeLabel = l.bgLayer ? '背景层' : l.frameLayer ? '边框层' : l.k === 'text' ? '文字' : l.k === 'pic' ? '图像' : l.k === 'shape' ? '图形' : l.k === 'brush' ? '画笔' : '矢量';
    info.innerHTML = `<div class="layer-title">${esc(l.n || '未命名图层')}</div><div class="layer-sub">${typeLabel} · ${Math.round(l.alpha * 100)}%</div>`;

    const actions = document.createElement('div');
    actions.className = 'layer-actions';

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'layer-icon-btn';
    upBtn.title = '上移一层';
    upBtn.textContent = '↑';
    upBtn.disabled = i === doc.ls.length - 1;
    upBtn.onclick = (e) => { e.stopPropagation(); setSingleSel(i); moveLayer(1); };

    const downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.className = 'layer-icon-btn';
    downBtn.title = '下移一层';
    downBtn.textContent = '↓';
    downBtn.disabled = i === 0;
    downBtn.onclick = (e) => { e.stopPropagation(); setSingleSel(i); moveLayer(-1); };

    const lockBtn = document.createElement('button');
    lockBtn.type = 'button';
    lockBtn.className = 'layer-icon-btn' + (l.lock ? ' active' : '');
    lockBtn.title = l.lock ? '解锁' : '锁定';
    lockBtn.textContent = l.lock ? '🔒' : '🔓';
    lockBtn.onclick = (e) => { e.stopPropagation(); setSingleSel(i); editField('lock', !l.lock); };

    const hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.className = 'layer-icon-btn' + (l.hide ? ' active' : '');
    hideBtn.title = l.hide ? '显示' : '隐藏';
    hideBtn.textContent = l.hide ? '🙈' : '👁';
    hideBtn.onclick = (e) => { e.stopPropagation(); setSingleSel(i); editField('hide', !l.hide); };

    actions.append(upBtn, downBtn, lockBtn, hideBtn);
    row.append(thumb, info, actions);
    list.append(row);
  }
  pane.append(list);
}

function editField(key, value) {
  if (!current()) return;
  change(() => { current()[key] = value; });
}

function moveLayer(delta) {
  const target = sel + delta;
  if (sel < 0 || !doc.ls[target]) return;
  change(() => {
    const [item] = doc.ls.splice(sel, 1);
    doc.ls.splice(target, 0, item);
    setSingleSel(target);
  });
}

function moveLayerTo(targetIndex) {
  if (sel < 0 || sel === targetIndex || targetIndex < 0 || targetIndex >= doc.ls.length) return;
  change(() => {
    const [item] = doc.ls.splice(sel, 1);
    doc.ls.splice(targetIndex, 0, item);
    setSingleSel(targetIndex);
  });
}

function alignSelected(dir) {
  const indices = getSelectedIndices().filter((i) => doc.ls[i] && !doc.ls[i].lock);
  if (!indices.length) return;
  const g = canvasGeometry(doc);
  const halfW = g.vbW / 2;
  const halfH = g.vbH / 2;
  change(() => {
    if (indices.length === 1) {
      const l = doc.ls[indices[0]];
      const { hw, hh } = layerBoxSize(l, false);
      if (dir === 'left') l.x = Math.round(-halfW + hw);
      else if (dir === 'right') l.x = Math.round(halfW - hw);
      else if (dir === 'centerH') l.x = 0;
      else if (dir === 'top') l.y = Math.round(-halfH + hh);
      else if (dir === 'bottom') l.y = Math.round(halfH - hh);
      else if (dir === 'centerV') l.y = 0;
    } else {
      const boxes = indices.map((i) => {
        const l = doc.ls[i];
        const { hw, hh } = layerBoxSize(l, false);
        return { l, hw, hh };
      });
      const minL = Math.min(...boxes.map((b) => b.l.x - b.hw));
      const maxR = Math.max(...boxes.map((b) => b.l.x + b.hw));
      const minT = Math.min(...boxes.map((b) => b.l.y - b.hh));
      const maxB = Math.max(...boxes.map((b) => b.l.y + b.hh));
      const midX = (minL + maxR) / 2;
      const midY = (minT + maxB) / 2;
      for (const b of boxes) {
        if (dir === 'left') b.l.x = Math.round(minL + b.hw);
        else if (dir === 'right') b.l.x = Math.round(maxR - b.hw);
        else if (dir === 'centerH') b.l.x = Math.round(midX);
        else if (dir === 'top') b.l.y = Math.round(minT + b.hh);
        else if (dir === 'bottom') b.l.y = Math.round(maxB - b.hh);
        else if (dir === 'centerV') b.l.y = Math.round(midY);
      }
    }
  });
}

function centerCurrent() {
  if (!current()) return;
  change(() => Object.assign(current(), { x: 0, y: doc.p === 1 ? -80 : 0 }));
}

function copySelected() {
  const indices = getSelectedIndices();
  if (!indices.length) return;
  clipboardLayers = indices.map((i) => ({ ...doc.ls[i], ...(doc.ls[i].dots ? { dots: doc.ls[i].dots.map((d) => ({ ...d })) } : {}) }));
  toast(`已复制 ${clipboardLayers.length} 个图层`);
}

function pasteSelected() {
  if (!clipboardLayers.length) return;
  change(() => {
    const newIndices = [];
    for (const item of clipboardLayers) {
      const copy = { ...item, x: item.x + 22, y: item.y + 22, lock: false };
      doc.ls.push(copy);
      newIndices.push(doc.ls.length - 1);
    }
    multiSel = new Set(newIndices);
    sel = newIndices[newIndices.length - 1];
  });
  toast(`已粘贴 ${clipboardLayers.length} 个图层`);
}

function duplicateCurrent() {
  if (!current()) return;
  change(() => {
    const copy = { ...current(), x: current().x + 22, y: current().y + 22, lock: false };
    doc.ls.push(copy);
    setSingleSel(doc.ls.length - 1);
  });
}

function removeSelected() {
  const indices = getSelectedIndices().filter((i) => doc.ls[i] && !doc.ls[i].lock);
  if (!indices.length) return;
  change(() => {
    for (let k = indices.length - 1; k >= 0; k--) {
      doc.ls.splice(indices[k], 1);
    }
    setSingleSel(Math.min(sel, doc.ls.length - 1));
  });
}

function removeCurrent() {
  removeSelected();
}

function renderViews() {
  const wrap = by('views');
  wrap.replaceChildren();
  ['编辑', '看成品', '镭射预览'].forEach((label, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = mode === idx ? 'on' : '';
    b.textContent = label;
    b.onclick = () => { mode = idx; render(); };
    wrap.append(b);
  });
}

function render() {
  const g = canvasGeometry(doc);
  by('specPill').textContent = g.label;
  by('zoomReadout').textContent = `${Math.round(zoom * 100)}%`;
  by('undo').disabled = !stack.length;
  by('redo').disabled = !next.length;
  by('note').textContent = `${g.label} · ${doc.clear ? '透明底' : '实色底'} · ${mode ? '预览不含控制框与刀模线' : '拖动移动 · 四角缩放 · 顶部旋转'}`;
  renderViews();
  paintStage();
  renderQuickOps();
  renderPropsPane();
  renderLayersPane();
  renderCanvasPane();
}

// --- Direct On-Canvas Pointer Manipulation (Brush Draw, Move+Snap, Multi-Select, Scale, Rotate) ---
let dragState = null;

function clientToSvg(svg, clientX, clientY) {
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const res = pt.matrixTransform(ctm.inverse());
  return { x: res.x, y: res.y };
}

function pointsToSmoothPath(pts) {
  if (!pts.length) return '';
  if (pts.length === 1) return `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} l0.1 0`;
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    d += ` Q${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

function commitBrushStroke(pts) {
  if (!pts || pts.length < 2) return;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const pad = Math.max(10, brushConfig.size * 1.4);
  const bw = Math.max(24, maxX - minX + pad * 2);
  const bh = Math.max(24, maxY - minY + pad * 2);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const scale = 100 / bw;
  const normPts = pts.map((p) => ({ x: (p.x - cx) * scale, y: (p.y - cy) * scale }));
  const d = pointsToSmoothPath(normPts);
  const r = +(bh / bw).toFixed(4);
  const dots = [];
  if (brushConfig.style === 'glow') {
    const step = Math.max(3, Math.floor(normPts.length / 10));
    for (let i = 1; i < normPts.length; i += step) {
      const p = normPts[i];
      dots.push({
        x: +(p.x + ((i % 2 ? 1 : -1) * 3.8)).toFixed(1),
        y: +(p.y + ((i % 3 ? -1 : 1) * 3.2)).toFixed(1),
        r: +(1.1 + (i % 3) * 0.55).toFixed(1),
        o: +(0.65 + (i % 2) * 0.3).toFixed(2),
      });
    }
  }
  const strokeName = brushConfig.style === 'glow' ? '星光笔迹' : brushConfig.style === 'dashed' ? '虚线笔迹' : '手绘笔迹';
  change(() => {
    const nl = {
      ...layer('brush', strokeName, Math.round(cx), Math.round(cy), Math.round(bw), 0),
      color: brushConfig.color,
      brushStyle: brushConfig.style,
      strokeW: +(Math.max(1.2, brushConfig.size * scale)).toFixed(2),
      d,
      r,
      ...(dots.length ? { dots } : {}),
    };
    doc.ls.push(nl);
    setSingleSel(doc.ls.length - 1);
  });
}

function setBrushMode(on) {
  brushMode = !!on;
  if (brushMode) {
    mode = 0;
    setSingleSel(-1);
  }
  by('brushToggle')?.classList.toggle('on', brushMode);
  const bar = by('brushBar');
  if (bar) bar.hidden = !brushMode;
  render();
}

function initStagePointer() {
  const stage = by('stage');
  stage.addEventListener('pointerdown', (e) => {
    if (mode) return;
    const svg = stage.querySelector('svg');
    if (!svg) return;

    if (brushMode) {
      e.preventDefault();
      const p0 = clientToSvg(svg, e.clientX, e.clientY);
      const pts = [p0];
      liveStroke = { pts, d: pointsToSmoothPath(pts), color: brushConfig.color, size: brushConfig.size, style: brushConfig.style };
      dragState = { kind: 'brush', id: e.pointerId, pts };
      stage.setPointerCapture(e.pointerId);
      paintStage();
      return;
    }

    const handleEl = e.target.closest('[data-handle]');
    if (handleEl && sel >= 0 && current() && !current().lock) {
      e.preventDefault();
      const l = current();
      const g = canvasGeometry(doc);
      const cx = g.heartScale ? l.x * 0.86 : l.x;
      const cy = g.heartScale ? l.y * 0.78 : l.y;
      const p0 = clientToSvg(svg, e.clientX, e.clientY);
      dragState = {
        kind: handleEl.dataset.handle === 'rotate' ? 'rotate' : 'scale',
        id: e.pointerId,
        l,
        cx,
        cy,
        dist0: Math.max(12, Math.hypot(p0.x - cx, p0.y - cy)),
        ang0: Math.atan2(p0.y - cy, p0.x - cx),
        w0: l.w,
        a0: l.a,
        changed: false,
      };
      stage.setPointerCapture(e.pointerId);
      return;
    }

    const layerEl = e.target.closest('[data-i]');
    if (!layerEl) {
      if (sel !== -1 || multiSel.size) {
        setSingleSel(-1);
        render();
      }
      return;
    }
    e.preventDefault();
    const idx = Number(layerEl.dataset.i);
    if (e.shiftKey) {
      if (multiSel.has(idx)) {
        multiSel.delete(idx);
        if (sel === idx) sel = multiSel.size ? [...multiSel][0] : -1;
      } else {
        multiSel.add(idx);
        sel = idx;
      }
      render();
      return;
    }
    if (!multiSel.has(idx)) {
      setSingleSel(idx);
    } else {
      sel = idx;
    }
    const l = current();
    if (!l || l.lock) {
      render();
      return;
    }
    const p0 = clientToSvg(svg, e.clientX, e.clientY);
    const movingIndices = getSelectedIndices().filter((i) => doc.ls[i] && !doc.ls[i].lock);
    const moving = movingIndices.map((i) => ({ idx: i, l: doc.ls[i], u: doc.ls[i].x, v: doc.ls[i].y }));
    const movingSet = new Set(movingIndices);
    const snapX = [0];
    const snapY = [0];
    doc.ls.forEach((other, i) => {
      if (movingSet.has(i) || other.hide) return;
      snapX.push(other.x);
      snapY.push(other.y);
    });
    dragState = {
      kind: 'move',
      id: e.pointerId,
      l,
      moving,
      snapX,
      snapY,
      p0,
      u: l.x,
      v: l.y,
      heartScale: canvasGeometry(doc).heartScale,
      changed: false,
    };
    stage.setPointerCapture(e.pointerId);
    render();
  });

  stage.addEventListener('pointermove', (e) => {
    if (!dragState || dragState.id !== e.pointerId) return;
    const liveSvg = stage.querySelector('svg');
    if (!liveSvg) return;
    const d = dragState;
    const p1 = clientToSvg(liveSvg, e.clientX, e.clientY);
    if (d.kind === 'brush') {
      const prev = d.pts[d.pts.length - 1];
      if (Math.hypot(p1.x - prev.x, p1.y - prev.y) < 3) return;
      d.pts.push(p1);
      liveStroke.d = pointsToSmoothPath(d.pts);
      paintStage();
      return;
    }
    if (d.kind === 'move') {
      const dxRaw = p1.x - d.p0.x;
      const dyRaw = p1.y - d.p0.y;
      if (!d.changed && Math.hypot(dxRaw, dyRaw) < 2) return;
      if (!d.changed) { before(); d.changed = true; }
      let dx = dxRaw / (d.heartScale ? 0.86 : 1);
      let dy = dyRaw / (d.heartScale ? 0.78 : 1);
      const guides = [];
      if (!e.altKey) {
        const targetX = d.u + dx;
        const targetY = d.v + dy;
        for (const sx of d.snapX) {
          if (Math.abs(targetX - sx) <= 6) {
            dx = sx - d.u;
            guides.push({ axis: 'x', pos: d.heartScale ? sx * 0.86 : sx });
            break;
          }
        }
        for (const sy of d.snapY) {
          if (Math.abs(targetY - sy) <= 6) {
            dy = sy - d.v;
            guides.push({ axis: 'y', pos: d.heartScale ? sy * 0.78 : sy });
            break;
          }
        }
      }
      activeGuides = guides;
      for (const m of d.moving) {
        m.l.x = Math.round(m.u + dx);
        m.l.y = Math.round(m.v + dy);
      }
      paintStage();
    } else if (d.kind === 'scale') {
      const dist1 = Math.hypot(p1.x - d.cx, p1.y - d.cy);
      if (!d.changed && Math.abs(dist1 - d.dist0) < 1.5) return;
      if (!d.changed) { before(); d.changed = true; }
      d.l.w = Math.round(clamp(d.w0 * (dist1 / d.dist0), 16, 1800));
      paintStage();
    } else if (d.kind === 'rotate') {
      const ang1 = Math.atan2(p1.y - d.cy, p1.x - d.cx);
      let deg = d.a0 + ((ang1 - d.ang0) * 180) / Math.PI;
      while (deg > 180) deg -= 360;
      while (deg < -180) deg += 360;
      if (!e.shiftKey) {
        for (const snap of [-180, -135, -90, -45, 0, 45, 90, 135, 180]) {
          if (Math.abs(deg - snap) < 3) { deg = snap; break; }
        }
      }
      if (!d.changed && Math.abs(deg - d.a0) < 1) return;
      if (!d.changed) { before(); d.changed = true; }
      d.l.a = Math.round(deg);
      paintStage();
    }
  });

  const endDrag = () => {
    if (dragState?.kind === 'brush') {
      const pts = dragState.pts;
      liveStroke = null;
      dragState = null;
      commitBrushStroke(pts);
      return;
    }
    const hadGuides = activeGuides.length > 0;
    activeGuides = [];
    if (dragState?.changed) {
      saveDraft();
      render();
    } else if (hadGuides) {
      paintStage();
    }
    dragState = null;
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
}

// --- Local Personal Uploads Store (strictly on device, zero server upload) ---
function openUploadsDb() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open('buzhi.studio.uploads.v1', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('items', { keyPath: 'id' });
      req.onsuccess = () => {
        uploadsDb = req.result;
        const tx = uploadsDb.transaction('items', 'readonly');
        const all = tx.objectStore('items').getAll();
        all.onsuccess = () => {
          localUploads = (all.result || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          if (activeCategory === 'upload') renderLibraryBody();
          resolve();
        };
        all.onerror = () => resolve();
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function saveLocalUpload(entry) {
  localUploads.unshift(entry);
  if (localUploads.length > 40) localUploads = localUploads.slice(0, 40);
  if (uploadsDb) {
    try {
      const tx = uploadsDb.transaction('items', 'readwrite');
      tx.objectStore('items').put(entry);
    } catch {}
  }
  if (activeCategory === 'upload') renderLibraryBody();
}

function removeLocalUpload(id) {
  localUploads = localUploads.filter((x) => x.id !== id);
  if (uploadsDb) {
    try {
      const tx = uploadsDb.transaction('items', 'readwrite');
      tx.objectStore('items').delete(id);
    } catch {}
  }
  renderLibraryBody();
  toast('已从本机素材库移除');
}

async function handleFileUpload(e, replaceMode) {
  const target = current();
  for (const f of e.target.files) {
    try {
      if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 16e6) throw new Error('format');
      const src = await blobToDataUrl(f);
      const im = new Image();
      im.src = src;
      await im.decode();
      const r = im.naturalHeight / Math.max(1, im.naturalWidth);
      const n = f.name.slice(0, 80);
      saveLocalUpload({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: n, src, r, createdAt: Date.now() });
      if (replaceMode && target && doc.ls.includes(target)) {
        change(() => Object.assign(target, { k: 'pic', n, src, r }));
        toast(`已替换为「${n}」`);
      } else {
        const g = canvasGeometry(doc);
        const w = Math.round(clamp(280 / Math.max(0.75, Math.sqrt(r)), 90, g.vbW * 0.8));
        addLayer('pic', n, { src, r, w });
        toast(`已添加本机图片「${n}」`);
      }
    } catch {
      toast('请使用 16 MB 以内的 PNG、JPG 或 WebP 图片');
    }
  }
  e.target.value = '';
}

// --- Export (Exact dimensions, zero stretching, transparent PNG & SVG + JSON project) ---
async function fontDefinitions(design) {
  const used = new Set(design.ls.filter((l) => !l.hide && l.k === 'text').map((l) => l.font || 'system'));
  const cssParts = [];
  let hasRounded = false;
  for (const key of used) {
    const f = STUDIO_FONTS[key];
    if (!f?.url) continue;
    if (key === 'rounded') hasRounded = true;
    try {
      if (!embeddedFonts.has(key)) {
        const res = await fetch(f.url, { cache: 'force-cache' });
        if (!res.ok) continue;
        const data = await blobToDataUrl(new Blob([await res.arrayBuffer()], { type: f.mime }));
        embeddedFonts.set(key, data);
      }
      const dataUrl = embeddedFonts.get(key);
      const familyName = f.family.split(',')[0].replaceAll('"', '').trim();
      cssParts.push(`@font-face{font-family:"${familyName}";src:url("${dataUrl}") format("${f.format}");font-weight:400}`);
    } catch {}
  }
  return {
    style: cssParts.length ? `<style>${cssParts.join('')}</style>` : '',
    includeLicense: hasRounded,
  };
}

function triggerDownload(blob, filename) {
  const a = document.createElement('a');
  a.download = filename;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

async function buildExportPayload(type, design = snapshot()) {
  await document.fonts.ready;
  const g = canvasGeometry(design);
  const { style, includeLicense } = await fontDefinitions(design);
  let svg = drawSvg(true, design);
  if (style) svg = svg.replace('<defs>', `<defs>${style}`);
  if (includeLicense) svg = svg.replace('<defs>', `<metadata>${esc(FONT_LICENSE)}</metadata><defs>`);
  const baseName = design.p === 5 ? `不吱岛自由周边-${g.pxW}x${g.pxH}` : (CANVAS_PRESETS[design.p]?.name || '不吱岛周边');
  if (type === 'svg') {
    return { blob: new Blob([svg], { type: 'image/svg+xml' }), filename: `${baseName}.svg`, width: g.pxW, height: g.pxH, svg };
  }
  const im = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    im.src = url;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = g.pxW;
    c.height = g.pxH;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(im, 0, 0, c.width, c.height);
    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('图片渲染失败，请改用 SVG 导出');
    return { blob, filename: `${baseName}.png`, width: c.width, height: c.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function runExport(type) {
  const btn = by('exportBtn');
  btn.disabled = true;
  try {
    const out = await buildExportPayload(type);
    triggerDownload(out.blob, out.filename);
    toast(`已导出 ${out.filename}（${out.width}×${out.height}）`);
  } catch (err) {
    toast(err.message || '导出失败，请重试');
  } finally {
    btn.disabled = false;
  }
}

// --- Backward-Compatible Project Validation (accepts both legacy v1 and new v2 freeform projects) ---
function validateProject(d) {
  const isHex = (c) => typeof c === 'string' && /^#[\da-f]{6}$/i.test(c);
  if (!d || typeof d !== 'object') throw new Error('invalid');
  if (!Number.isInteger(d.p) || !CANVAS_PRESETS[d.p] || !isHex(d.bg) || !Array.isArray(d.ls) || d.ls.length > 500) {
    throw new Error('invalid');
  }
  const out = {
    p: d.p,
    customW: d.customW !== undefined ? Math.round(clamp(Number(d.customW), 200, 4096)) : 1200,
    customH: d.customH !== undefined ? Math.round(clamp(Number(d.customH), 200, 4096)) : 1200,
    customRadius: d.customRadius !== undefined ? Math.round(clamp(Number(d.customRadius), 0, 120)) : 0,
    orient: d.orient === 'landscape' ? 'landscape' : 'portrait',
    bg: d.bg,
    bgMode: d.bgMode === 'gradient' ? 'gradient' : 'solid',
    bg2: isHex(d.bg2) ? d.bg2 : '#efe6fb',
    bgAngle: Number.isFinite(Number(d.bgAngle)) ? clamp(Number(d.bgAngle), 0, 360) : 135,
    pattern: ['none', 'grid', 'dots', 'stars', 'stripes'].includes(d.pattern) ? d.pattern : (d.grid ? 'grid' : 'none'),
    grid: Boolean(d.grid),
    clear: Boolean(d.clear),
    ls: [],
  };
  if (d.p === 5 && (!Number.isFinite(Number(d.customW)) || !Number.isFinite(Number(d.customH)))) {
    throw new Error('invalid custom dimensions');
  }
  for (const l of d.ls) {
    if (
      !l || typeof l !== 'object' ||
      !VALID_KINDS.has(l.k) ||
      !isHex(l.color) ||
      typeof l.n !== 'string' || l.n.length > 120 ||
      ![l.x, l.y, l.w, l.a, l.alpha, l.r ?? 1].every(Number.isFinite)
    ) {
      throw new Error('invalid layer');
    }
    if (l.k === 'pic' && (!Number.isFinite(l.r) || typeof l.src !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(l.src))) {
      throw new Error('invalid pic');
    }
    if (l.k === 'brush' && (typeof l.d !== 'string' || l.d.length > 60000 || !/^[MLQClmqc0-9.,\s-]+$/.test(l.d))) {
      throw new Error('invalid brush path');
    }
    if (l.k === 'text') {
      if (l.font !== undefined && !Object.hasOwn(STUDIO_FONTS, l.font)) throw new Error('invalid font');
      if (l.fontWeight !== undefined && ![400, 700].includes(l.fontWeight)) throw new Error('invalid weight');
      if (l.italic !== undefined && typeof l.italic !== 'boolean') throw new Error('invalid italic');
      if (l.outline !== undefined && !isHex(l.outline)) throw new Error('invalid outline');
      for (const [key, min, max] of [['fontSize', 4, 96], ['tracking', -2, 14], ['outlineWidth', 0, 8]]) {
        if (l[key] !== undefined && (!Number.isFinite(l[key]) || l[key] < min || l[key] > max)) throw new Error('invalid text metric');
      }
    }
    out.ls.push({
      ...l,
      hide: Boolean(l.hide),
      lock: Boolean(l.lock),
      flip: Boolean(l.flip),
      bgLayer: Boolean(l.bgLayer),
      frameLayer: Boolean(l.frameLayer),
    });
  }
  return out;
}

// --- Mobile Bottom Sheet Navigation ---
function setMobileSheet(sheet) {
  const cur = document.body.dataset.sheet;
  const nextSheet = cur === sheet ? 'none' : sheet;
  document.body.dataset.sheet = nextSheet;
  by('mobileDock').querySelectorAll('[data-sheet-btn]').forEach((btn) => {
    btn.classList.toggle('on', btn.dataset.sheetBtn === nextSheet);
  });
  if (nextSheet === 'assets') {
    by('leftSheetTitle').textContent = '素材库';
    if (activeCategory === 'text') {
      activeCategory = 'oc';
      renderCategoryTabs();
      renderLibraryBody();
    }
  } else if (nextSheet === 'text') {
    by('leftSheetTitle').textContent = '添加文字';
    activeCategory = 'text';
    renderCategoryTabs();
    renderLibraryBody();
  } else if (nextSheet === 'layers') {
    by('rightSheetTitle').textContent = '图层管理';
    switchRightTab('layers');
  } else if (nextSheet === 'props') {
    by('rightSheetTitle').textContent = '属性设置';
    switchRightTab('props');
  } else if (nextSheet === 'canvas') {
    by('rightSheetTitle').textContent = '画布规格与底色';
    switchRightTab('canvas');
  }
}

// --- Network Hydration (OC Gallery, Site Asset Manifest, Owned Backpack Assets, User Draft Bucket) ---
async function islandFetch(path, headers = {}) {
  const res = await fetch(path, { mode: 'same-origin', redirect: 'error', cache: 'no-store', headers, signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(String(res.status));
  return res;
}

async function loadOwnedAssets(token) {
  if (!sameIsland || !token) {
    ownedLoaded = true;
    if (activeCategory === 'owned') renderLibraryBody();
    return;
  }
  try {
    const res = await islandFetch('/api/winter/cosmetics', { Authorization: `Bearer ${token}` });
    const data = await res.json();
    const list = [];
    const seen = new Set();
    const pushItem = (raw, tag, defaultWidth = 220) => {
      const url = raw?.image || raw?.imageUrl || raw?.assetUrl;
      if (!url || typeof url !== 'string' || seen.has(url)) return;
      seen.add(url);
      list.push({
        id: `owned-${raw.id || raw.sku || list.length}`,
        name: raw.name || raw.title || '专属素材',
        url,
        tag,
        defaultWidth,
      });
    };
    const buckets = [
      [data?.avatarFrames || data?.frames, '头像框', 260],
      [data?.medals, '勋章', 160],
      [data?.badges, '徽章', 160],
      [data?.souvenirs || data?.items, '纪念品', 210],
    ];
    for (const [arr, tag, dw] of buckets) {
      if (!Array.isArray(arr)) continue;
      for (const item of arr) {
        if (item.owned === false) continue;
        pushItem(item, tag, dw);
      }
    }
    ownedAssets = list;
  } catch {
    ownedAssets = [];
  } finally {
    ownedLoaded = true;
    if (activeCategory === 'owned') renderLibraryBody();
  }
}

async function hydrateSiteData() {
  if (!sameIsland) {
    ocLoaded = true;
    ownedLoaded = true;
    renderLibraryBody();
    return;
  }
  const [manifestRes, ocRes] = await Promise.allSettled([
    islandFetch('/api/assets-manifest').then((r) => r.json()),
    islandFetch('/api/oc').then((r) => r.json()),
  ]);
  if (manifestRes.status === 'fulfilled' && manifestRes.value) {
    siteManifest = manifestRes.value;
    assetLibrary = buildAssetLibrary(siteManifest);
  }
  if (ocRes.status === 'fulfilled') {
    const list = Array.isArray(ocRes.value) ? ocRes.value : [];
    const uploadedMap = siteManifest?.assets || {};
    ocList = list.filter((item) => {
      if (item.hidden || typeof item.name !== 'string') return false;
      if (!/^\/assets\/(characters|oc)\/[a-zA-Z0-9_-]+\.webp$/.test(item.image)) return false;
      const key = item.image.slice('/assets/'.length);
      return uploadedMap[key] !== false;
    });
  } else {
    ocError = '岛民形象库暂时无法连接，请先使用其他分类或上传本地图片。';
  }
  ocLoaded = true;
  renderLibraryBody();
}

async function openDraftDb() {
  let bucket = 'buzhi.studio.goods.v1';
  if (sameIsland) {
    try {
      const token = sessionStorage.getItem('buzhi-online-token');
      if (token) {
        const me = await (await islandFetch('/api/me', { Authorization: `Bearer ${token}` })).json();
        if (typeof me.id === 'string' && me.id) {
          bucket += '.' + me.id;
          meInfo = me;
          by('status').textContent = `${me.nickname} · 本机草稿`;
          loadOwnedAssets(token);
        } else {
          ownedLoaded = true;
        }
      } else {
        ownedLoaded = true;
      }
    } catch {
      ownedLoaded = true;
    }
  } else {
    ownedLoaded = true;
  }
  try {
    const req = indexedDB.open(bucket, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('draft');
    req.onsuccess = () => {
      draftDb = req.result;
      const r = draftDb.transaction('draft').objectStore('draft').get('latest');
      r.onsuccess = () => {
        if (stack.length) { saveDraft(); return; }
        if (r.result) {
          try {
            doc = validateProject(r.result);
            setSingleSel(-1);
            render();
            by('status').textContent = meInfo ? `${meInfo.nickname} · 已恢复草稿` : '已恢复本机草稿';
          } catch {}
        }
      };
    };
    req.onerror = () => { by('status').textContent = '请手动下载工程'; };
  } catch {
    by('status').textContent = '请手动下载工程';
  }
}

// --- Wire UI Events ---
function bindEvents() {
  by('undo').onclick = () => historyStep(stack, next);
  by('redo').onclick = () => historyStep(next, stack);

  by('specPill').onclick = () => {
    switchRightTab('canvas');
    if (window.matchMedia('(max-width: 900px)').matches) setMobileSheet('canvas');
  };

  by('brushToggle').onclick = () => setBrushMode(!brushMode);
  by('brushDone').onclick = () => setBrushMode(false);
  by('brushStyles').querySelectorAll('[data-bstyle]').forEach((btn) => {
    btn.onclick = () => {
      brushConfig.style = btn.dataset.bstyle;
      by('brushStyles').querySelectorAll('[data-bstyle]').forEach((b) => b.classList.toggle('on', b === btn));
    };
  });
  by('brushColor').oninput = (e) => { brushConfig.color = e.target.value; };
  by('brushSize').oninput = (e) => {
    brushConfig.size = Number(e.target.value);
    by('brushSizeOut').value = brushConfig.size;
  };
  const bDots = by('brushDots');
  if (bDots) {
    ['#ffffff', '#5a86d6', '#9a84e8', '#f08db4', '#f4c76b', '#233554'].forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.background = c;
      b.setAttribute('aria-label', `画笔颜色 ${c}`);
      b.onclick = () => {
        brushConfig.color = c;
        by('brushColor').value = c;
        bDots.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      };
      bDots.append(b);
    });
  }

  by('zoomOut').onclick = () => { zoom = clamp(+(zoom - 0.15).toFixed(2), 0.5, 2.2); render(); };
  by('zoomIn').onclick = () => { zoom = clamp(+(zoom + 0.15).toFixed(2), 0.5, 2.2); render(); };
  by('zoomFit').onclick = () => { zoom = 1; render(); };
  by('openTemplates').onclick = openTemplatesDialog;

  by('tabProps').onclick = () => switchRightTab('props');
  by('tabLayers').onclick = () => switchRightTab('layers');
  by('tabCanvas').onclick = () => switchRightTab('canvas');

  by('mobileDock').querySelectorAll('[data-sheet-btn]').forEach((btn) => {
    btn.onclick = () => setMobileSheet(btn.dataset.sheetBtn);
  });
  document.querySelectorAll('[data-close-sheet]').forEach((btn) => {
    btn.onclick = () => {
      document.body.dataset.sheet = 'none';
      by('mobileDock').querySelectorAll('[data-sheet-btn]').forEach((b) => b.classList.remove('on'));
    };
  });

  by('project').onclick = () => {
    showDialog(
      '作品与本机草稿',
      '系统会自动保存最近一份本机草稿，绝不覆盖旧工程。导出 JSON 工程文件可完整保留原图、自定义尺寸与全部图层，换设备也能继续编辑。',
      [
        {
          label: '下载工程 (.json)',
          primary: true,
          onClick: () => {
            triggerDownload(new Blob([JSON.stringify(doc)], { type: 'application/json' }), `不吱岛工坊工程-${Date.now()}.json`);
            toast('工程文件已下载');
          },
        },
        { label: '打开工程 (.json)', onClick: () => by('load').click() },
        {
          label: '新建空白画布',
          onClick: () => {
            change(() => { doc = blankDoc(doc.p); setSingleSel(-1); });
            toast('已新建空白画布');
          },
        },
        {
          label: '载入双人示例',
          onClick: () => {
            change(() => { doc = demoDoc(); setSingleSel(-1); });
            toast('已载入示例作品');
          },
        },
      ],
    );
  };

  by('exportBtn').onclick = () => {
    const g = canvasGeometry(doc);
    showDialog(
      `导出作品 · ${g.label}`,
      `PNG 精确输出 ${g.pxW} × ${g.pxH} 像素${doc.clear ? '（保留透明背景）' : ''}，无多余白边与拉伸；SVG 自动内嵌所用站内字体与图层。`,
      [
        { label: `高清 PNG (${g.pxW}×${g.pxH})`, primary: true, onClick: () => runExport('png') },
        { label: '矢量 SVG', onClick: () => runExport('svg') },
      ],
    );
  };

  by('upload').onchange = (e) => handleFileUpload(e, false);
  by('replace').onchange = (e) => handleFileUpload(e, true);
  by('load').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = validateProject(JSON.parse(await file.text()));
      change(() => { doc = parsed; setSingleSel(-1); });
      toast('工程文件已载入，可继续自由编辑');
    } catch {
      toast('工程文件格式无效，请选择不吱岛工坊导出的 JSON');
    }
    e.target.value = '';
  };

  window.addEventListener('keydown', (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    const editingInput = tag === 'input' || tag === 'textarea' || tag === 'select';
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (editingInput) return;
      e.preventDefault();
      if (e.shiftKey) historyStep(next, stack);
      else historyStep(stack, next);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      if (editingInput) return;
      e.preventDefault();
      historyStep(next, stack);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
      if (editingInput) return;
      if (getSelectedIndices().length) {
        e.preventDefault();
        copySelected();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
      if (editingInput) return;
      if (clipboardLayers.length) {
        e.preventDefault();
        pasteSelected();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && current() && !current().lock) {
      if (editingInput) return;
      e.preventDefault();
      duplicateCurrent();
      return;
    }
    if (editingInput) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && getSelectedIndices().length) {
      e.preventDefault();
      removeSelected();
    } else if (e.key === 'Escape') {
      if (brushMode) {
        setBrushMode(false);
      } else if (sel !== -1 || multiSel.size) {
        setSingleSel(-1);
        render();
      }
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      const movable = getSelectedIndices().filter((i) => doc.ls[i] && !doc.ls[i].lock);
      if (!movable.length) return;
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      change(() => {
        for (const i of movable) {
          if (e.key === 'ArrowUp') doc.ls[i].y -= step;
          if (e.key === 'ArrowDown') doc.ls[i].y += step;
          if (e.key === 'ArrowLeft') doc.ls[i].x -= step;
          if (e.key === 'ArrowRight') doc.ls[i].x += step;
        }
      });
    }
  });
}

// Expose safe diagnostics & test API (used by automated regression tests)
window.__BUZHI_STUDIO__ = {
  getDoc: () => snapshot(),
  getGeometry: () => canvasGeometry(doc),
  getSelected: () => sel,
  getMultiSelected: () => getSelectedIndices(),
  setBrushMode,
  alignSelected,
  validateProject,
  buildExportPayload: (type) => buildExportPayload(type),
  setDocForTest: (nextDoc) => {
    doc = validateProject(nextDoc);
    setSingleSel(-1);
    render();
  },
};

// Boot
renderCategoryTabs();
renderLibraryBody();
initStagePointer();
bindEvents();
render();
openUploadsDb();
openDraftDb();
hydrateSiteData();
