import {
  STUDIO_CATEGORIES,
  STUDIO_FONTS,
  CANVAS_PRESETS,
  FREEFORM_SIZES,
  BG_PALETTE,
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
let siteManifest = { assets: {}, versions: {} };
let assetLibrary = buildAssetLibrary(siteManifest);
let meInfo = null;
let tipTimer = null;
const imageCache = new Map();
const embeddedFonts = new Map();

const sameIsland = location.pathname.startsWith('/studio/') &&
  ['https://buzhi.click', 'https://www.buzhi.click', `http://127.0.0.1:${location.port}`, `http://localhost:${location.port}`].includes(location.origin);

const current = () => doc.ls[sel];
const isRoleLayer = (l) => l && ['a', 'b', 'pic'].includes(l.k) && !l.bgLayer && !l.frameLayer;

function toast(msg) {
  by('tip').textContent = msg;
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => { by('tip').textContent = ''; }, 2800);
}

function snapshot() {
  return { ...doc, ls: doc.ls.map((l) => ({ ...l })) };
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
  sel = Math.min(sel, doc.ls.length - 1);
  mode = 0;
  render();
  saveDraft();
}

// --- Rendering SVG artwork & interactive selection gizmo ---
function renderLayerArt(l) {
  if (l.k === 'scarf') return scarfSvg();
  if (l.k === 'love') return loveSvg();
  if (l.k === 'pic') {
    const r = Number.isFinite(l.r) && l.r > 0 ? l.r : 1;
    return `<image x="-50" y="${(-r * 50).toFixed(3)}" width="100" height="${(r * 100).toFixed(3)}" preserveAspectRatio="none" href="${l.src}"/>`;
  }
  if (l.k === 'a' || l.k === 'b') return headSvg(l.k === 'b');
  if (l.k === 'text') {
    const fontDef = STUDIO_FONTS[l.font || 'system'] || STUDIO_FONTS.system;
    return `<text y="0" text-anchor="middle" dominant-baseline="central" font-family="${esc(fontDef.family)}" font-size="${textSize(l)}" font-weight="${l.fontWeight ?? 700}" font-style="${l.italic ? 'italic' : 'normal'}" letter-spacing="${l.tracking ?? 0}" stroke="${l.outline || '#ffffff'}" stroke-width="${l.outlineWidth ?? 1.6}" stroke-linejoin="round" paint-order="stroke" fill="${l.color}">${esc(l.n)}</text>`;
  }
  return '<g transform="translate(-50 -50)">' + assetMark(l.k, l.color, false) + '</g>';
}

function layerBoxSize(l, heartScale) {
  const s = (l.w / 100) * (heartScale ? (l.k === 'text' ? 0.64 : 0.87) : 1);
  if (l.k === 'text') {
    const fs = textSize(l);
    const chars = Array.from(l.n || '文字').reduce((sum, ch) => sum + (ch.charCodeAt(0) > 255 ? 1.05 : 0.62), 0);
    const tracking = Number(l.tracking ?? 0);
    const unscaledW = Math.max(46, chars * fs + Math.max(0, (l.n || '').length - 1) * tracking + 18);
    const unscaledH = Math.max(26, fs * 1.42);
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
    return `<g data-i="${i}" transform="translate(${l.x} ${l.y}) rotate(${l.a}) scale(${l.w / 100})" opacity="${l.alpha}"><g transform="scale(${l.flip ? -1 : 1} 1)">${renderLayerArt(l)}</g></g>`;
  }).join('');

  let gizmoSvg = '';
  if (!raw && !mode && sel >= 0 && design.ls[sel] && !design.ls[sel].hide) {
    const orig = design.ls[sel];
    const lx = g.heartScale ? orig.x * 0.86 : orig.x;
    const ly = g.heartScale ? orig.y * 0.78 : orig.y;
    const { hw, hh } = layerBoxSize(orig, g.heartScale);
    const hr = Math.max(7, Math.min(11, Math.min(g.vbW, g.vbH) * 0.015));
    const stem = Math.max(26, hr * 3.1);
    const locked = !!orig.lock;
    const strokeCol = locked ? '#b08b63' : '#4a75ba';
    gizmoSvg = `<g class="selection-gizmo" transform="translate(${lx} ${ly}) rotate(${orig.a})">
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

  const exportW = raw ? g.pxW : totalW;
  const exportH = raw ? g.pxH : totalH;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${exportW}" height="${exportH}" viewBox="${minX} ${minY} ${totalW} ${totalH}">
<defs>
  <clipPath id="die">${g.shapeSvg}</clipPath>
  <pattern id="grid" width="43" height="43" patternUnits="userSpaceOnUse"><path d="M0 0V43M0 0H43" stroke="white" opacity=".36" stroke-width="16"/></pattern>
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
</defs>
<g clip-path="url(#die)">
  ${design.clear ? (raw ? '' : `<g fill="url(#checker)">${g.shapeSvg}</g>`) : `<g fill="${design.bg}">${g.shapeSvg}</g>${design.grid ? `<g fill="url(#grid)">${g.shapeSvg}</g>` : ''}`}
  ${g.polaroidOverlay}
  ${layersSvg}
  ${!raw && mode === 2 ? `<g fill="url(#shine)" stroke="white" stroke-width="10">${g.shapeSvg}</g>` : ''}
</g>
${raw ? '' : `<g fill="none" stroke="${design.clear ? '#8fa8cc' : 'rgba(255,255,255,0.95)'}" stroke-width="2.5" pointer-events="none">${g.shapeSvg}</g>`}
${gizmoSvg}
</svg>`;
}

function paintStage() {
  const stage = by('stage');
  stage.innerHTML = drawSvg(false, doc);
  stage.className = mode ? 'preview' : '';
  const svg = stage.querySelector('svg');
  if (svg) {
    svg.style.transform = `scale(${zoom})`;
  }
  if (!doc.ls.length && !mode) {
    const hint = document.createElement('div');
    hint.className = 'empty-hint';
    hint.innerHTML = '<strong>空白自由画布</strong>从左侧（手机端底部「素材」）添加 OC、角色、贴纸、背景或文字';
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
  change(() => {
    const pos = extra.x !== undefined || extra.y !== undefined ? {} : nextOffset();
    const defaultW = k === 'text' ? 120 : ['a', 'b', 'pic'].includes(k) ? 260 : 120;
    const item = { ...layer(k, n, pos.x ?? 0, pos.y ?? 0, defaultW, 0), ...extra };
    if (insertBottom) {
      if (item.bgLayer && doc.ls[0]?.bgLayer && !doc.ls[0].lock) {
        doc.ls[0] = item;
        sel = 0;
      } else {
        doc.ls.unshift(item);
        sel = 0;
      }
    } else {
      doc.ls.push(item);
      sel = doc.ls.length - 1;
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
    const gridBtn = document.createElement('button');
    gridBtn.type = 'button';
    gridBtn.className = doc.grid && !doc.clear ? 'on' : '';
    gridBtn.textContent = '白格纹';
    gridBtn.onclick = () => { change(() => { doc.grid = doc.clear || !doc.grid; doc.clear = false; }); renderLibraryBody(); };
    quick.append(clearBtn, gridBtn);
    body.append(quick);

    const sw = document.createElement('div');
    sw.className = 'swatches';
    for (const c of BG_PALETTE) {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.background = c;
      b.className = !doc.clear && doc.bg.toLowerCase() === c.toLowerCase() ? 'on' : '';
      b.setAttribute('aria-label', `底色 ${c}`);
      b.onclick = () => { change(() => { doc.bg = c; doc.clear = false; }); renderLibraryBody(); };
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
      <h3>画布底色 <small>仅作用于作品底色</small></h3>
      <div class="swatches" id="canvasSwatches"></div>
      <div class="row">
        <input type="color" id="bgColorPicker" aria-label="自定义作品底色" value="${doc.bg}">
        <button type="button" id="gridToggleBtn" class="${doc.grid && !doc.clear ? 'on' : ''}">经典白格纹</button>
      </div>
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
  pane.querySelector('#gridToggleBtn').onclick = () => change(() => { doc.grid = doc.clear || !doc.grid; doc.clear = false; });
  pane.querySelector('#bgColorPicker').onchange = (e) => change(() => { doc.bg = e.target.value; doc.clear = false; });

  const sw = pane.querySelector('#canvasSwatches');
  for (const c of BG_PALETTE) {
    const b = document.createElement('button');
    b.type = 'button';
    b.style.background = c;
    b.className = !doc.clear && doc.bg.toLowerCase() === c.toLowerCase() ? 'on' : '';
    b.setAttribute('aria-label', `作品底色 ${c}`);
    b.onclick = () => change(() => { doc.bg = c; doc.clear = false; });
    sw.append(b);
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
          点击画布中的任意素材即可选中，直接拖拽移动、拉动四角控制柄缩放、拖动顶部圆柄旋转。<br><br>
          也可以切换到「画布」设置尺寸、刀模或透明底色，或在「图层」中调整先后顺序。
        </div>
        <div class="row">
          <button type="button" id="jumpCanvasBtn">画布规格与底色</button>
          <button type="button" id="jumpLayersBtn">管理图层 (${doc.ls.length})</button>
        </div>
      </div>
    `;
    pane.querySelector('#jumpCanvasBtn').onclick = () => switchRightTab('canvas');
    pane.querySelector('#jumpLayersBtn').onclick = () => switchRightTab('layers');
    return;
  }

  let html = `
    <div class="card-section">
      <h3>${l.k === 'text' ? '文字属性' : '对象属性'} <small>${esc((l.n || '图层').slice(0, 14))}</small></h3>
      <div class="row">
        <button type="button" data-act="lock" class="${l.lock ? 'on' : ''}">${l.lock ? '🔓 解锁' : '🔒 锁定'}</button>
        <button type="button" data-act="hide" class="${l.hide ? 'on' : ''}">${l.hide ? '👁 显示' : '🙈 隐藏'}</button>
      </div>
    </div>
  `;

  if (!l.lock) {
    if (l.k === 'text') {
      html += `
        <div class="card-section">
          <label class="field">文字内容<input type="text" id="wordInput" maxlength="100" value="${esc(l.n)}"></label>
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
        </div>
      `;
    } else if (['a', 'b', 'pic'].includes(l.k)) {
      html += `<div class="card-section"><button type="button" data-act="replace" style="width:100%">替换当前图片（本机上传）</button></div>`;
    } else if (!['love', 'scarf'].includes(l.k)) {
      html += `<div class="card-section"><div class="color-row"><span>印章颜色</span><input data-key="color" type="color" value="${l.color}"></div></div>`;
    }

    html += `
      <hr class="divider">
      <div class="card-section">
        <h3>变换与透明度 <small>画布可直接拖拽控制柄</small></h3>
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
          <button type="button" data-act="delete" class="danger">删除当前图层</button>
        </div>
      </div>
    `;
  }

  pane.innerHTML = html;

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
      else if (act === 'delete') removeCurrent();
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
          out.value = k === 'a' ? `${Math.round(l[k])}°` : k === 'alpha' ? `${Math.round(l[k] * 100)}%` : Number(Number(l[k]).toFixed(1));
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
  head.innerHTML = `<h3>图层顺序（上方优先显示）<small>${doc.ls.length} 层</small></h3>`;
  pane.append(head);

  if (!doc.ls.length) {
    const empty = document.createElement('div');
    empty.className = 'lib-notice';
    empty.textContent = '画布暂无图层，请先从素材库添加角色、背景、边框、贴纸或文字。';
    pane.append(empty);
    return;
  }

  const list = document.createElement('div');
  list.className = 'layer-list';
  for (let i = doc.ls.length - 1; i >= 0; i--) {
    const l = doc.ls[i];
    const row = document.createElement('div');
    row.className = 'layer-item' + (i === sel ? ' on' : '') + (l.hide ? ' is-hidden' : '');
    row.onclick = () => {
      sel = i;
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
    } else {
      thumb.innerHTML = `<svg viewBox="-56 -56 112 112" width="28" height="28">${renderLayerArt(l)}</svg>`;
    }

    const info = document.createElement('div');
    info.className = 'layer-info';
    const typeLabel = l.bgLayer ? '背景层' : l.frameLayer ? '边框层' : l.k === 'text' ? '文字' : l.k === 'pic' ? '图像' : '矢量';
    info.innerHTML = `<div class="layer-title">${esc(l.n || '未命名图层')}</div><div class="layer-sub">${typeLabel} · ${Math.round(l.alpha * 100)}%</div>`;

    const actions = document.createElement('div');
    actions.className = 'layer-actions';

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'layer-icon-btn';
    upBtn.title = '上移一层';
    upBtn.textContent = '↑';
    upBtn.disabled = i === doc.ls.length - 1;
    upBtn.onclick = (e) => { e.stopPropagation(); sel = i; moveLayer(1); };

    const downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.className = 'layer-icon-btn';
    downBtn.title = '下移一层';
    downBtn.textContent = '↓';
    downBtn.disabled = i === 0;
    downBtn.onclick = (e) => { e.stopPropagation(); sel = i; moveLayer(-1); };

    const lockBtn = document.createElement('button');
    lockBtn.type = 'button';
    lockBtn.className = 'layer-icon-btn' + (l.lock ? ' active' : '');
    lockBtn.title = l.lock ? '解锁' : '锁定';
    lockBtn.textContent = l.lock ? '🔒' : '🔓';
    lockBtn.onclick = (e) => { e.stopPropagation(); sel = i; editField('lock', !l.lock); };

    const hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.className = 'layer-icon-btn' + (l.hide ? ' active' : '');
    hideBtn.title = l.hide ? '显示' : '隐藏';
    hideBtn.textContent = l.hide ? '🙈' : '👁';
    hideBtn.onclick = (e) => { e.stopPropagation(); sel = i; editField('hide', !l.hide); };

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
    sel = target;
  });
}

function moveLayerTo(targetIndex) {
  if (sel < 0 || sel === targetIndex || targetIndex < 0 || targetIndex >= doc.ls.length) return;
  change(() => {
    const [item] = doc.ls.splice(sel, 1);
    doc.ls.splice(targetIndex, 0, item);
    sel = targetIndex;
  });
}

function centerCurrent() {
  if (!current()) return;
  change(() => Object.assign(current(), { x: 0, y: doc.p === 1 ? -80 : 0 }));
}

function duplicateCurrent() {
  if (!current()) return;
  change(() => {
    const copy = { ...current(), x: current().x + 22, y: current().y + 22, lock: false };
    doc.ls.push(copy);
    sel = doc.ls.length - 1;
  });
}

function removeCurrent() {
  if (!current()) return;
  change(() => {
    doc.ls.splice(sel, 1);
    sel = Math.min(sel, doc.ls.length - 1);
  });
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

// --- Direct On-Canvas Pointer Manipulation (Move, Corner Scale, Top Rotate) ---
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

function initStagePointer() {
  const stage = by('stage');
  stage.addEventListener('pointerdown', (e) => {
    if (mode) return;
    const svg = stage.querySelector('svg');
    if (!svg) return;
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
      if (sel !== -1) {
        sel = -1;
        render();
      }
      return;
    }
    e.preventDefault();
    const idx = Number(layerEl.dataset.i);
    sel = idx;
    const l = current();
    if (!l || l.lock) {
      render();
      return;
    }
    const p0 = clientToSvg(svg, e.clientX, e.clientY);
    dragState = {
      kind: 'move',
      id: e.pointerId,
      l,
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
    if (d.kind === 'move') {
      const dx = p1.x - d.p0.x;
      const dy = p1.y - d.p0.y;
      if (!d.changed && Math.hypot(dx, dy) < 2) return;
      if (!d.changed) { before(); d.changed = true; }
      d.l.x = Math.round(d.u + dx / (d.heartScale ? 0.86 : 1));
      d.l.y = Math.round(d.v + dy / (d.heartScale ? 0.78 : 1));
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
    if (dragState?.changed) {
      saveDraft();
      render();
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

// --- Network Hydration (OC Gallery, Site Asset Manifest, User Draft Bucket) ---
async function islandFetch(path, headers = {}) {
  const res = await fetch(path, { mode: 'same-origin', redirect: 'error', cache: 'no-store', headers, signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(String(res.status));
  return res;
}

async function hydrateSiteData() {
  if (!sameIsland) {
    ocLoaded = true;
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
        }
      }
    } catch {}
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
            sel = -1;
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
            change(() => { doc = blankDoc(doc.p); sel = -1; });
            toast('已新建空白画布');
          },
        },
        {
          label: '载入双人示例',
          onClick: () => {
            change(() => { doc = demoDoc(); sel = -1; });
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
      change(() => { doc = parsed; sel = -1; });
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
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && current() && !current().lock) {
      if (editingInput) return;
      e.preventDefault();
      duplicateCurrent();
      return;
    }
    if (editingInput) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && current() && !current().lock) {
      e.preventDefault();
      removeCurrent();
    } else if (e.key === 'Escape' && sel !== -1) {
      sel = -1;
      render();
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && current() && !current().lock) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      change(() => {
        if (e.key === 'ArrowUp') current().y -= step;
        if (e.key === 'ArrowDown') current().y += step;
        if (e.key === 'ArrowLeft') current().x -= step;
        if (e.key === 'ArrowRight') current().x += step;
      });
    }
  });
}

// Expose safe diagnostics & test API (used by automated regression tests)
window.__BUZHI_STUDIO__ = {
  getDoc: () => snapshot(),
  getGeometry: () => canvasGeometry(doc),
  getSelected: () => sel,
  validateProject,
  buildExportPayload: (type) => buildExportPayload(type),
  setDocForTest: (nextDoc) => {
    doc = validateProject(nextDoc);
    sel = -1;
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
