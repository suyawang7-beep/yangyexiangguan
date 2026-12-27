/* 不吱岛 · 星愿之树动效引擎（BuzhiTreeFX）
 *
 * 设计依据：「星尘从内部唤醒古树」。原画始终是主体（约 90%），粒子只做唤醒与点缀（约 10%）。
 * 图层（自下而上）：
 *   art   原画（CSS 背景，cover 居中，海面/灯塔/远山/月亮全程保持正常亮度）
 *   veil  局部树体微暗层（仅覆盖树干/树枝/树冠轮廓，随流光经过逐级解除，绝不做全屏黑幕与圆形手电筒擦除）
 *   glow  独立叠加流光与粒子层（双星连续路径、银白细流光逐级分流、枝梢霜花汇聚、收尾残余星尘飘落、待机冰晶/海面倒影/许愿轨迹/跨年极光烟花）
 *   tags  愿签（DOM，挂在原画树枝坐标上，可点击）
 *   snow  环境雪花（独立图层，低密度，绝不代替树体特效）
 * 坐标：全部使用原画百分比坐标（winter-tree-fx-geometry.js），桌面 16:9 与手机 9:16 各自校准。
 */
(() => {
  'use strict';
  const PATHS = window.BUZHI_TREE_PATHS, CANOPY = window.BUZHI_TREE_CANOPY;
  const ART = {
    desktop: { iw: 1672, ih: 941, day: '/assets/decor/winter-tree-day.webp', night: '/assets/decor/winter-tree-night.webp' },
    mobile: { iw: 1080, ih: 1920, day: '/assets/decor/winter-tree-mobile-day.webp', night: '/assets/decor/winter-tree-mobile-night.webp' },
  };
  const NOTREE = {
    desktop: { day: '/assets/winter-tree/bg-notree-day.webp', night: '/assets/winter-tree/bg-notree-night.webp' },
    mobile: { day: '/assets/winter-tree/bg-notree-mobile-day.webp', night: '/assets/winter-tree/bg-notree-mobile-night.webp' },
  };
  const TAG_ART = ['a', 'b', 'c', 'd'].map(k => `/assets/winter-tree/tag-${k}.png`);
  // 银白 / 冰蓝 / 极淡蓝紫 —— 透明细碎钻石星尘，无暖金大光球
  const COLORS = ['rgb(238,243,255)', 'rgb(182,216,255)', 'rgb(208,200,255)'];
  const STAR_ZHI = [176, 222, 255], STAR_CAI = [255, 211, 234];
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ---------- 折线工具 ---------- */
  function poly(points) {
    const cum = [0];
    for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    return { p: points, cum, len: cum[cum.length - 1] };
  }
  function at(pl, d) {
    const { p, cum } = pl;
    if (d <= 0) return [p[0][0], p[0][1], 0];
    for (let i = 1; i < p.length; i++) {
      if (d <= cum[i]) {
        const t = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
        return [lerp(p[i - 1][0], p[i][0], t), lerp(p[i - 1][1], p[i][1], t), i - 1 + t];
      }
    }
    const l = p[p.length - 1];
    return [l[0], l[1], p.length - 1];
  }
  function nearest(pl, x, y) {
    let best = Infinity, bd = 0;
    const { p, cum } = pl;
    for (let i = 1; i < p.length; i++) {
      const ax = p[i - 1][0], ay = p[i - 1][1], bx = p[i][0], by = p[i][1];
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / l2);
      const qx = ax + dx * t, qy = ay + dy * t, dd = (x - qx) ** 2 + (y - qy) ** 2;
      if (dd < best) { best = dd; bd = cum[i - 1] + Math.sqrt(l2) * t; }
    }
    return { dist: Math.sqrt(best), d: bd };
  }
  function sub(pl, d) {
    const out = [];
    for (let i = 0; i < pl.p.length && pl.cum[i] < d; i++) out.push(pl.p[i]);
    const e = at(pl, d); out.push([e[0], e[1]]);
    return out;
  }
  function subRange(pl, d0, d1) {
    if (d1 <= d0) return [];
    const out = [], s = at(pl, d0);
    out.push([s[0], s[1]]);
    for (let i = 0; i < pl.p.length; i++) {
      if (pl.cum[i] > d0 && pl.cum[i] < d1) out.push(pl.p[i]);
    }
    const e = at(pl, d1); out.push([e[0], e[1]]);
    return out;
  }

  /* ---------- 柔边粒子精灵 ---------- */
  function makeSoftSprite(size) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'), r = size / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    return c;
  }
  const SOFT = makeSoftSprite(64);

  function create(opts) {
    const root = opts.root;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const st = {
      theme: opts.theme || 'night', motion: opts.motion !== false && !reduce, lowPerf: !!opts.lowPerf,
      wishes: [], mode: 'idle', T: 0, t0: 0, now: 0, raf: 0, last: 0, W: 0, H: 0, dpr: 1, lay: null, layout: '',
      frameCost: [], autoLow: false, artUrls: null, noTreeUrls: null, customTagUrl: '',
    };
    root.classList.add('fx-root');
    root.innerHTML = '';
    const art = el('div', 'fx-art'), lake = el('canvas', 'fx-lake'), veil = el('canvas', 'fx-veil'), glow = el('canvas', 'fx-glow'),
      tags = el('div', 'fx-tags'), snow = el('canvas', 'fx-snow');
    [art, lake, veil, glow, tags, snow].forEach(n => root.appendChild(n));
    tags.setAttribute('aria-label', '公开愿签');
    const lx = lake.getContext('2d'), vx = veil.getContext('2d'), gx = glow.getContext('2d'), sx = snow.getContext('2d');
    const rMask = document.createElement('canvas'), rx = rMask.getContext('2d');
    const imgCache = new Map();
    function getImg(url) {
      if (!url) return null;
      let im = imgCache.get(url);
      if (!im) { im = new Image(); im.decoding = 'async'; im.src = url; imgCache.set(url, im); }
      return im;
    }
    function currentUrls() {
      const l = st.layout || 'desktop', t = st.theme || 'night';
      const full = (st.artUrls && st.artUrls[l] && st.artUrls[l][t]) || ART[l][t];
      const noTree = (st.noTreeUrls && st.noTreeUrls[l] && st.noTreeUrls[l][t]) || NOTREE[l][t];
      return { full, noTree };
    }
    function syncArtLayer() {
      const { full, noTree } = currentUrls();
      const useNoTree = (st.mode === 'await' || st.mode === 'intro') && noTree;
      getImg(full); if (noTree) getImg(noTree);
      art.style.backgroundImage = useNoTree ? `url("${noTree}")` : (full ? `url("${full}")` : '');
    }
    function el(tag, cls) { const n = document.createElement(tag); n.className = cls; if (tag === 'canvas') n.setAttribute('aria-hidden', 'true'); return n; }

    /* ---------- 布局：原画 cover 映射 + 真实分岔时间表 ---------- */
    function layout() {
      const W = root.clientWidth || innerWidth, H = root.clientHeight || innerHeight;
      st.W = W; st.H = H;
      st.layout = W < 760 ? 'mobile' : 'desktop';
      const A = ART[st.layout], P = PATHS[st.layout];
      // Shift the composition down with a small overscan so no empty edge is exposed.
      const drop = H * (st.layout === 'mobile' ? .03 : .042);
      const s = Math.max(W / A.iw, (H + 2 * drop) / A.ih), dw = A.iw * s, dh = A.ih * s, ox = (W - dw) / 2, oy = (H - dh) / 2 + drop;
      art.style.backgroundSize = dw + 'px ' + dh + 'px';
      art.style.backgroundPosition = ox + 'px ' + oy + 'px';
      lake.width = Math.round(W); lake.height = Math.round(H);
      const M = q => [ox + q[0] / 100 * dw, oy + q[1] / 100 * dh];
      const mobile = st.layout === 'mobile';
      st.dpr = Math.min(devicePixelRatio || 1, st.lowPerf ? 1 : mobile ? 1.5 : 2);
      for (const c of [glow, snow]) { c.width = Math.round(W * st.dpr); c.height = Math.round(H * st.dpr); }
      veil.width = Math.round(W * st.dpr); veil.height = Math.round(H * st.dpr); rMask.width = Math.round(W); rMask.height = Math.round(H);
      gx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0); sx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
      const trunk = poly(P.trunk.map(M));
      const trunkW = P.trunkW.map(w => w / 100 * dw);
      const branches = P.branches.map(b => ({ parent: b.parent, own: poly(b.pts.map(M)) }));
      // 严格沿分岔点自然分流：4.0–5.9s 主干攀升，经过枝条交叉处时瞬间自然分流
      const T_TRUNK0 = 4.0, T_TRUNK1 = 5.9, BR_DUR = 1.65;
      const trunkSeg = { d0: 0, d1: trunk.len, t0: T_TRUNK0, t1: T_TRUNK1 };
      branches.forEach(b => {
        const par = b.parent < 0 ? null : branches[b.parent];
        const parPl = par ? par.route : trunk;
        const j = nearest(parPl, b.own.p[0][0], b.own.p[0][1]);
        const prefix = sub(parPl, j.d);
        b.route = poly(prefix.concat(b.own.p.slice(1)));
        b.jd = j.d;
        if (!par) {
          // 精确在主干流光经过交叉点 j.d 的那一刻分流
          const tj = lerp(T_TRUNK0, T_TRUNK1, j.d / (trunk.len || 1));
          b.t0 = tj;
          b.t1 = tj + BR_DUR * lerp(.85, 1.12, b.own.len / (trunk.len || 1));
          b.segs = [{ d0: 0, d1: j.d, t0: T_TRUNK0, t1: tj }, { d0: j.d, d1: b.route.len, t0: b.t0, t1: b.t1 }];
        } else {
          const ps = [];
          for (const sg of par.segs) {
            if (sg.d0 >= j.d) break;
            if (sg.d1 <= j.d) ps.push(sg);
            else ps.push({ d0: sg.d0, d1: j.d, t0: sg.t0, t1: lerp(sg.t0, sg.t1, (j.d - sg.d0) / (sg.d1 - sg.d0 || 1)) });
          }
          const tj = ps[ps.length - 1].t1;
          b.t0 = tj;
          b.t1 = tj + BR_DUR * .82;
          b.segs = ps.concat([{ d0: j.d, d1: b.route.len, t0: b.t0, t1: b.t1 }]);
        }
      });
      const crown = { parent: -1, own: trunk, route: trunk, jd: 0, t0: T_TRUNK0, t1: T_TRUNK1, segs: [trunkSeg] };
      const routes = branches.concat([crown]);
      // 树冠采样点绑定最近枝条与精确唤醒时间
      const canopy = CANOPY[st.layout].map(([x, y, petal]) => {
        const [px, py] = M([x, y]);
        let bi = 0, bd = Infinity, dd = 0;
        routes.forEach((r, i) => {
          const n = nearest(r.own, px, py);
          if (n.dist < bd) { bd = n.dist; bi = i; dd = (r === crown ? 0 : r.jd) + n.d; }
        });
        if (routes[bi] === crown) dd = nearest(trunk, px, py).d;
        const r = routes[bi];
        const clampedD = Math.min(dd, r.route.len);
        // 计算流光经过该枝条位置的时刻
        let tHit = r.t0;
        for (const sg of r.segs) {
          if (clampedD >= sg.d0 && clampedD <= sg.d1) {
            tHit = lerp(sg.t0, sg.t1, (clampedD - sg.d0) / (sg.d1 - sg.d0 || 1));
            break;
          }
          tHit = sg.t1;
        }
        return { x: px, y: py, petal, bi, d: clampedD, dist: bd, tWake: tHit + clamp(bd / (dw * .08), 0, .55) };
      });
      const sea = P.sea, seaY = M([50, sea.y])[1];
      st.lay = {
        M, dw, dh, ox, oy, mobile, trunk, trunkW, branches, routes, crown, canopy,
        seaY, seaX0: M([sea.x0, 0])[0], seaX1: M([sea.x1, 0])[0], lamp: M(P.lamp),
        root: trunk.p[0], top: trunk.p[trunk.p.length - 1],
        wishes: P.wishes.map(M), unit: dw / 100,
        flake: M([50, mobile ? 44 : 34]), flakeR: Math.min(W, H) * (mobile ? .1 : .075),
        vortex: [trunk.p[0][0], lerp(trunk.p[0][1], H, mobile ? .3 : .26)],
      };
      syncArtLayer();
      buildIdle();
      renderTags(st.mode === 'await' || (st.mode === 'intro' && !st.tagsShown));
      if (st.mode === 'await') veilFrame(0);
    }
    function front(segs, T) {
      for (const s of segs) {
        if (T < s.t0) return s.d0;
        if (T <= s.t1) return lerp(s.d0, s.d1, easeInOut((T - s.t0) / (s.t1 - s.t0 || 1)));
      }
      return segs[segs.length - 1].d1;
    }
    const scale = () => (st.lowPerf || st.autoLow ? .45 : 1) * (st.lay.mobile ? .55 : 1);

    /* ---------- 日常待机：树冠冰晶闪烁 + 霜花瓣 + 远空极光/流星 + 触星涟漪 ---------- */
    let glints = [], comets = [], motes = [], ripples = [], flakes = [], petals = [], rings = [];
    let shooting = null, nextShoot = 8, nextFairy = 1.4;
    function buildIdle() {
      const L = st.lay, k = scale();
      const n = Math.round(300 * k);
      const pool = L.canopy.slice().sort(() => Math.random() - .5);
      glints = pool.slice(0, n).map(c => ({
        x: c.x + rnd(-1.5, 1.5), y: c.y + rnd(-1.5, 1.5), ph: Math.random() * TAU, per: rnd(2.6, 7),
        s: rnd(.6, 1.5) * (L.mobile ? .9 : 1), c: Math.random() < .55 ? 0 : Math.random() < .6 ? 1 : 2, cross: Math.random() < .15,
      }));
      ripples = Array.from({ length: Math.round(70 * (st.lowPerf ? .5 : 1)) }, () => newRipple(true));
      flakes = Array.from({ length: Math.round((L.mobile ? 22 : 40) * (st.lowPerf ? .6 : 1)) }, () => newFlake(true));
      petals = Array.from({ length: Math.round((L.mobile ? 7 : 13) * (st.lowPerf ? .5 : 1)) }, () => newPetal(true));
      comets = []; motes = []; rings = []; shooting = null;
    }
    function newPetal(init) {
      const L = st.lay;
      const c = L.canopy.length ? L.canopy[(Math.random() * L.canopy.length) | 0] : { x: st.W * .5, y: st.H * .3 };
      return {
        x: init ? Math.random() * st.W : c.x + rnd(-L.dw * .18, L.dw * .18),
        y: init ? Math.random() * st.H : c.y + rnd(-10, 18),
        vx: rnd(-10, 14), vy: rnd(10, 22),
        rx: rnd(2.2, 4.1) * (L.mobile ? .85 : 1),
        ry: rnd(1.1, 2.2) * (L.mobile ? .85 : 1),
        rot: Math.random() * TAU, vrot: rnd(-1.2, 1.2),
        ph: Math.random() * TAU, sway: rnd(8, 18),
        a: rnd(.28, .58), pink: Math.random() < .62,
      };
    }
    function newRipple(init) {
      const L = st.lay;
      const c = L.canopy[(Math.random() * L.canopy.length) | 0];
      const lampSide = Math.random() < .14;
      const x = lampSide ? L.lamp[0] + rnd(-6, 6) : clamp(c.x + rnd(-10, 10), L.seaX0, L.seaX1);
      return { x, y: L.seaY + Math.pow(Math.random(), 1.6) * (st.H - L.seaY) * .85, w: rnd(6, 26) * (L.mobile ? .7 : 1), ph: Math.random() * TAU, sp: rnd(.6, 1.6), lamp: lampSide, life: init ? Math.random() * 6 : 0, max: rnd(4, 9) };
    }
    function newFlake(init) {
      const p = Math.random();
      // 三层景深雪花：远景(45%) 细小慢飘 / 中景(40%) 清透自然 / 近景(15%) 柔和虚化
      const layer = p < .45 ? 0 : p < .85 ? 1 : 2;
      const r = layer === 0 ? rnd(.6, 1.05) : layer === 1 ? rnd(1.2, 1.9) : rnd(2.8, 4.4);
      const v = layer === 0 ? rnd(6, 11) : layer === 1 ? rnd(13, 21) : rnd(22, 33);
      const a = layer === 0 ? rnd(.20, .36) : layer === 1 ? rnd(.42, .66) : rnd(.26, .44);
      const sw = layer === 0 ? rnd(4, 10) : layer === 1 ? rnd(8, 16) : rnd(14, 24);
      return { layer, x: Math.random() * st.W, y: init ? Math.random() * st.H : -8, r, v, sw, ph: Math.random() * TAU, a };
    }
    function launchComet(ri, opts = {}) {
      const L = st.lay, r = L.routes[ri];
      comets.push({ r: r.route, t: 0, dur: opts.dur || rnd(2.2, 3.2), n: opts.n || (L.mobile ? 9 : 14), bright: opts.bright || 1, jit: Math.random() * TAU });
    }

    /* ---------- 愿签 ---------- */
    let tagEls = [];
    function renderTags(animateIntro) {
      tags.innerHTML = '';
      const L = st.lay;
      const h = L.dh * (L.mobile ? .044 : .07);
      tagEls = st.wishes.slice(0, L.wishes.length).map((w, i) => {
        const [x, y] = L.wishes[i];
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'fx-tag'; b.style.left = x + 'px'; b.style.top = y + 'px';
        b.style.setProperty('--h', h + 'px'); b.style.setProperty('--thread', Math.round(rnd(.18, .5) * h) + 'px');
        b.style.setProperty('--delay', (animateIntro ? i * .16 : 0) + 's');
        b.style.setProperty('--sway', rnd(2.6, 4.2).toFixed(2) + 's');
        b.setAttribute('aria-label', '查看愿签：' + w.message);
        const src = st.customTagUrl || TAG_ART[i % 4];
        b.innerHTML = `<i class="fx-thread"></i><img src="${src}" alt="" decoding="async">`;
        b.onclick = () => openTag(i, b);
        if (animateIntro) b.classList.add('fx-tag-wait');
        tags.appendChild(b);
        return b;
      });
    }
    function revealTags() { tagEls.forEach(b => b.classList.remove('fx-tag-wait')); }
    function openTag(i, b) {
      const r = b.getBoundingClientRect(), rr = root.getBoundingClientRect();
      gather(r.left - rr.left + r.width / 2, r.top - rr.top + r.height * .55, 34);
      setTimeout(() => opts.onTag && opts.onTag(st.wishes[i], i), st.motion ? 650 : 0);
    }

    /* ---------- 局部星光聚拢 / 散开 ---------- */
    function gather(x, y, n, onDone) {
      if (!st.motion) { onDone && onDone(); return; }
      const k = st.lay.mobile ? .6 : 1;
      for (let i = 0; i < n * k; i++) {
        const a = Math.random() * TAU, d = rnd(28, 80);
        motes.push({ kind: 'in', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, tx: x + rnd(-3, 3), ty: y + rnd(-3, 3), t: 0, dur: rnd(.55, .9), c: (Math.random() * 3) | 0, s: rnd(.6, 1.4) });
      }
      if (onDone) setTimeout(onDone, 900);
      start();
    }
    function scatter(x, y, n, spd = 40) {
      const k = st.lay.mobile ? .6 : 1;
      for (let i = 0; i < n * k; i++) {
        const a = Math.random() * TAU, v = rnd(.3, 1) * spd;
        motes.push({ kind: 'out', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, t: 0, dur: rnd(.9, 1.8), c: (Math.random() * 3) | 0, s: rnd(.5, 1.3) });
      }
    }

    /* ---------- 开场演出（0–10.5s：局部树体微暗 + 双星连续攀升分流 + 枝梢霜花层次汇聚 + 收尾星尘飘落） ---------- */
    let dust = [], stars = [], residualDropped = false;
    function setupIntro() {
      const L = st.lay, k = scale();
      const n = Math.round(920 * k);
      const pts = Array.from({length: 180}, (_, i) => {
        const [x,y] = openingStar(0, i % 2 ? 1 : -1);
        return [x + rnd(-8,8), y + rnd(-6,6)];
      });
      const homes = L.canopy.slice().sort(() => Math.random() - .5);
      residualDropped = false;
      dust = Array.from({ length: n }, (_, i) => {
        const h = homes[i % homes.length], r = L.routes[h.bi];
        const p = pts[(Math.random() * pts.length) | 0];
        const a = Math.atan2(p[1] - L.flake[1], p[0] - L.flake[0]) + rnd(-.4, .4), v = rnd(40, 160);
        const onWood = Math.random() < .24;
        const endD = onWood ? Math.random() * r.route.len : h.d;
        return {
          x: p[0], y: p[1], px: p[0], py: p[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          th: Math.random() * TAU, w: rnd(.6, 1.25) * (Math.random() < .5 ? 1 : -1), R: rnd(.05, .26) * L.dw * (L.mobile ? 1.25 : 1),
          hgt: rnd(-12, 10), r, endD, lag: Math.pow(Math.random(), 1.5) * Math.min(r.route.len * .38, L.unit * 18),
          hx: onWood ? null : h.x + rnd(-2, 2), hy: onWood ? null : h.y + rnd(-2, 2),
          tier: Math.random(), // 亮度层次：0=柔暗底光，1=晶莹高光
          arr: -1, c: Math.random() < .5 ? 0 : Math.random() < .6 ? 1 : 2, s: rnd(.55, 1.4), cross: Math.random() < .09,
          wakeR: rnd(1.1, 1.9) * L.unit,
        };
      });
      // 为吱吱星与菜菜星选择两条从树根出发、路径 100% 连续的左/右主枝 route（避免瞬间跳位）
      const leftIdx = L.branches.reduce((a, b, i) => b.own.p[b.own.p.length - 1][0] < L.branches[a].own.p[L.branches[a].own.p.length - 1][0] ? i : a, 0);
      const rightIdx = L.branches.reduce((a, b, i) => b.own.p[b.own.p.length - 1][0] > L.branches[a].own.p[L.branches[a].own.p.length - 1][0] ? i : a, 0);
      stars = [
        { col: STAR_ZHI, from: [-.08 * st.W, st.H * .54], dir: 1, ph: 0, r: L.routes[leftIdx], trail: [], burst: false },
        { col: STAR_CAI, from: [st.W * 1.08, st.H * .22], dir: -1, ph: Math.PI, r: L.routes[rightIdx], trail: [], burst: false },
      ];
    }
    function flakePoints(c, R) {
      const out = [];
      for (let a = 0; a < 6; a++) {
        const ang = a / 6 * TAU - Math.PI / 2;
        for (let t = 0; t <= 1; t += .02) out.push([c[0] + Math.cos(ang) * R * t, c[1] + Math.sin(ang) * R * t]);
        for (const bt of [.42, .68]) for (const s of [-1, 1]) {
          const bx = c[0] + Math.cos(ang) * R * bt, by = c[1] + Math.sin(ang) * R * bt, ba = ang + s * Math.PI / 3;
          for (let t = 0; t <= 1; t += .08) out.push([bx + Math.cos(ba) * R * .28 * t * (1 - bt * .4), by + Math.sin(ba) * R * .28 * t * (1 - bt * .4)]);
        }
      }
      return out;
    }
    function drawFlake(ctx, c, R, rot, alpha, peel, nowMs) {
      // peel: 0 = 完整冰晶，0→1 = 从晶枝末端向中心逐段剥落化为星尘
      const keep = clamp(1 - peel);
      if (keep <= .02 || alpha <= .01) return;
      const pulse = ((nowMs || 0) / 2600) % 1; // 沿晶枝缓慢流动的光芒
      ctx.save();
      ctx.translate(c[0], c[1]);
      ctx.rotate(rot);
      ctx.globalCompositeOperation = st.theme === 'day' ? 'source-over' : 'lighter';

      // 1. 中心柔和冰晶微光（中心稍亮，绝非刺眼大光球）
      const coreA = clamp(keep * 1.4) * alpha;
      ctx.globalAlpha = coreA * .28;
      ctx.drawImage(SOFT, -R * .42, -R * .42, R * .84, R * .84);

      // 2. 六角晶体切面核心（折射明暗层次 + 冰蓝边缘）
      const hexR = R * .24 * clamp(keep * 1.6);
      for (let a = 0; a < 6; a++) {
        const a0 = a / 6 * TAU - Math.PI / 2, a1 = (a + 1) / 6 * TAU - Math.PI / 2;
        const facetBright = .14 + .14 * Math.sin(a * 1.7 + (nowMs || 0) / 1400);
        ctx.fillStyle = a % 2 === 0 ? `rgba(220,238,255,${(facetBright * coreA).toFixed(3)})` : `rgba(165,212,255,${(facetBright * .85 * coreA).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a0) * hexR, Math.sin(a0) * hexR);
        ctx.lineTo(Math.cos(a1) * hexR, Math.sin(a1) * hexR);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = `rgba(170,218,255,${(.68 * coreA).toFixed(3)})`;
      ctx.lineWidth = .9;
      ctx.beginPath();
      for (let a = 0; a < 6; a++) {
        const ang = a / 6 * TAU - Math.PI / 2;
        if (a === 0) ctx.moveTo(Math.cos(ang) * hexR, Math.sin(ang) * hexR);
        else ctx.lineTo(Math.cos(ang) * hexR, Math.sin(ang) * hexR);
      }
      ctx.closePath();
      ctx.stroke();

      // 3. 六条雕塑感冰晶主枝 + 细小分叉 + 沿晶枝流动的银白高光
      for (let a = 0; a < 6; a++) {
        ctx.save();
        ctx.rotate(a / 6 * TAU - Math.PI / 2);
        const armL = R * keep;
        const wBase = Math.max(1.4, R * .042);
        // 冰晶主枝菱形半透明切面（冰蓝外缘 + 银白脊线）
        ctx.fillStyle = `rgba(195,228,255,${(.34 * alpha).toFixed(3)})`;
        ctx.strokeStyle = `rgba(150,208,255,${(.78 * alpha).toFixed(3)})`;
        ctx.lineWidth = .85;
        ctx.beginPath();
        ctx.moveTo(hexR * .6, 0);
        ctx.lineTo(armL * .38, -wBase);
        ctx.lineTo(armL, 0);
        ctx.lineTo(armL * .38, wBase);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 银白中心脊线
        ctx.strokeStyle = `rgba(246,250,255,${(.88 * alpha).toFixed(3)})`;
        ctx.lineWidth = .9;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(armL, 0);
        ctx.stroke();

        // 流动光点沿晶枝滑行
        const px = pulse * armL;
        if (px > 4 && px < armL - 2) {
          ctx.globalAlpha = alpha * .55 * Math.sin(pulse * Math.PI);
          ctx.drawImage(SOFT, px - R * .11, -R * .11, R * .22, R * .22);
          ctx.globalAlpha = 1;
        }

        // 二级与三级精致晶体分叉（从末端开始随 keep 逐段剥落）
        const forks = [[.36, .30, 1], [.58, .26, 1], [.78, .17, .85]];
        for (const [bt, lenK, wK] of forks) {
          if (bt >= keep) continue;
          const localKeep = clamp((keep - bt) / .18);
          const bx = R * bt, bl = R * lenK * localKeep, bw = wBase * .62 * wK;
          for (const s of [-1, 1]) {
            ctx.save();
            ctx.translate(bx, 0);
            ctx.rotate(s * Math.PI / 3);
            ctx.fillStyle = `rgba(205,232,255,${(.30 * alpha * localKeep).toFixed(3)})`;
            ctx.strokeStyle = `rgba(165,216,255,${(.72 * alpha * localKeep).toFixed(3)})`;
            ctx.lineWidth = .75;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(bl * .45, -bw);
            ctx.lineTo(bl, 0);
            ctx.lineTo(bl * .45, bw);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.strokeStyle = `rgba(245,250,255,${(.82 * alpha * localKeep).toFixed(3)})`;
            ctx.lineWidth = .7;
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(bl, 0); ctx.stroke();
            // 三级微晶须
            if (bt < .65 && localKeep > .6) {
              const tx = bl * .55, tl = bl * .34;
              ctx.strokeStyle = `rgba(215,236,255,${(.65 * alpha * localKeep).toFixed(3)})`;
              ctx.lineWidth = .6;
              ctx.beginPath();
              ctx.moveTo(tx, 0); ctx.lineTo(tx + tl * .5, -tl * .86);
              ctx.moveTo(tx, 0); ctx.lineTo(tx + tl * .5, tl * .86);
              ctx.stroke();
            }
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // 4. 中心晶核银白高光
      ctx.fillStyle = `rgba(255,255,255,${(.95 * coreA).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(0, 0, Math.max(1.5, R * .035), 0, TAU); ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    /* ---------- 真正的从无到有成树层：在无树纯背景上沿树干/树枝/花冠路径逐段浮现原画树体 ---------- */
    function veilFrame(T) {
      const L = st.lay, dpr = st.dpr;
      vx.setTransform(1, 0, 0, 1, 0, 0);
      vx.globalCompositeOperation = 'source-over';
      vx.clearRect(0, 0, veil.width, veil.height);
      if (T < 4.0) return; // 0–4s 完全无树，海面、灯塔、远山、城堡、月亮与路灯 100% 正常可见
      const { full } = currentUrls();
      const im = getImg(full);
      if (!im || !im.complete || !im.naturalWidth) return;
      // 1. 在 rMask 上构建柔和生长遮罩（只随流光经过树干、枝条与已抵达花冠点渐进显现）
      rx.setTransform(1, 0, 0, 1, 0, 0);
      rx.globalCompositeOperation = 'source-over';
      rx.clearRect(0, 0, st.W, st.H);
      const revealPath = (pl, maxD, rFn, alpha) => {
        if (maxD <= 0) return;
        for (let d = 0; d <= maxD; d += Math.max(5, L.unit * .32)) {
          const pt = at(pl, d), u = d / (pl.len || 1);
          const edge = clamp((maxD - d) / (L.unit * 2.2));
          const r = rFn(pt[2], u) * (.65 + .35 * edge);
          rx.globalAlpha = alpha * (.35 + .65 * edge);
          rx.drawImage(SOFT, pt[0] - r, pt[1] - r, r * 2, r * 2);
        }
      };
      // 4.0–5.9s 主干由下向上浮现
      const tf = easeInOut(clamp((T - 4.0) / 1.9)) * L.trunk.len;
      revealPath(L.trunk, tf, idx => L.trunkW[Math.min(Math.floor(idx), L.trunkW.length - 1)] * 1.15, .95);
      // 4.5–8.0s 各级分枝在交叉点自然分流并逐段浮现
      for (const b of L.branches) {
        if (T <= b.t0) continue;
        const p = easeInOut(clamp((T - b.t0) / (b.t1 - b.t0 || 1)));
        revealPath(b.own, p * b.own.len, (_, u) => L.unit * lerp(2.1, 1.4, u), .9);
      }
      // 5.5–8.6s 枝梢霜花随星尘汇聚逐层浮现
      for (let di = 0; di < dust.length; di += 2) { const d = dust[di];
        if (d.arr < 0 || d.hx == null) continue;
        const u = easeOut(clamp((T - d.arr) / 1.05));
        const r = d.wakeR * 1.35 * u;
        rx.globalAlpha = .82 * u;
        rx.drawImage(SOFT, d.hx - r, d.hy - r, r * 2, r * 2);
      }
      // 4.4–8.8s 海面树影随成树进度由岸边向下自然浮现
      const refl = easeInOut(clamp((T - 4.4) / 4.4));
      if (refl > 0) {
        const rx0 = L.root[0] - L.dw * .22, rw = L.dw * .44;
        const ry0 = L.seaY - L.unit * 1.5, rh = Math.max(20, (st.H - ry0) * (.35 + .65 * refl));
        const rgr = rx.createLinearGradient(0, ry0, 0, ry0 + rh);
        rgr.addColorStop(0, `rgba(255,255,255,${(.85 * refl).toFixed(3)})`);
        rgr.addColorStop(.75, `rgba(255,255,255,${(.65 * refl).toFixed(3)})`);
        rgr.addColorStop(1, 'rgba(255,255,255,0)');
        rx.globalAlpha = 1;
        rx.fillStyle = rgr;
        rx.fillRect(rx0, ry0, rw, rh);
      }
      // 8.2–9.8s 仅在树体及水面区域柔和补齐最后微隙（绝不整屏突然淡入）
      const settle = easeInOut(clamp((T - 8.2) / 1.6));
      if (settle > 0) {
        const cx = L.root[0], cy = lerp(L.top[1], L.root[1], .48);
        const rad = Math.max(L.dw * .44, L.dh * .46);
        rx.globalAlpha = settle;
        rx.drawImage(SOFT, cx - rad, cy - rad, rad * 2, rad * 2);
      }
      rx.globalAlpha = 1;
      // 2. 用 rMask 裁剪绘制与 CSS cover 完全像素对齐的完整原画
      vx.drawImage(rMask, 0, 0, veil.width, veil.height);
      vx.globalCompositeOperation = 'source-in';
      vx.setTransform(dpr, 0, 0, dpr, 0, 0);
      vx.drawImage(im, L.ox, L.oy, L.dw, L.dh);
      vx.globalCompositeOperation = 'source-over';
    }

    /* ---------- 独立叠加的银白细流光（树干攀升 + 枝条交叉处逐级分流） ---------- */
    function drawBranchStream(ctx, pl, dFront, tailLen, coreW, alpha, day) {
      if (dFront <= 1 || alpha <= .01) return;
      const d0 = Math.max(0, dFront - tailLen);
      const pts = subRange(pl, d0, dFront);
      if (pts.length < 2) return;
      ctx.save();
      ctx.globalCompositeOperation = day ? 'source-over' : 'lighter';
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // 逐小段绘制，让亮度沿轨迹由尾向前端自然渐变，前端最亮、尾段渐隐
      let acc = 0;
      const span = (dFront - d0) || 1;
      for (let i = 1; i < pts.length; i++) {
        const ax = pts[i - 1][0], ay = pts[i - 1][1], bx = pts[i][0], by = pts[i][1];
        const segLen = Math.hypot(bx - ax, by - ay);
        acc += segLen;
        const u = clamp(acc / span); // 0=尾，1=流光前沿
        const fade = Math.pow(u, 1.5) * (1 - Math.max(0, u - .92) * 3);
        // 柔和冰蓝细晕
        ctx.strokeStyle = `rgba(182,216,255,${(alpha * .24 * fade).toFixed(3)})`;
        ctx.lineWidth = coreW * (2.6 - u * .6);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        // 银白细主丝
        ctx.strokeStyle = `rgba(244,248,255,${(alpha * .82 * fade).toFixed(3)})`;
        ctx.lineWidth = coreW * (.6 + .55 * u);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      }
      // 前沿微星点
      const tip = pts[pts.length - 1];
      ctx.globalAlpha = alpha * .5;
      ctx.drawImage(SOFT, tip[0] - coreW * 3, tip[1] - coreW * 3, coreW * 6, coreW * 6);
      ctx.restore();
    }

    function openingStar(T, side) {
      const L=st.lay, meet=1.68, land=2.9;
      const q=clamp(T/meet), r=easeInOut(q), k=easeInOut(clamp((T-meet)/(land-meet)));
      const span=Math.min(st.W*.23, L.dw*.14);
      const x=L.flake[0]+side*((1-r)*span+Math.sin(q*Math.PI)*L.unit*.6);
      const y=L.flake[1]+(1-r)*side*L.unit*2+Math.sin(q*Math.PI)*side*L.unit*2;
      return [lerp(x,L.root[0],k),lerp(y,L.root[1],k)];
    }
    // Refract a conservative central strip of open water, never the island or foreground trees.
    let lastLake=0;
    function lakeFrame() {
      if (st.now-lastLake<48) return;
      lastLake=st.now;
      lx.clearRect(0,0,st.W,st.H);
      if (st.mode !== 'idle' || st.lowPerf || st.autoLow) return;
      const L=st.lay, im=getImg(currentUrls().full);
      if (!im?.complete || !im.naturalWidth) return;
      const x0=Math.max(1,L.seaX0), x1=Math.min(st.W-1,L.seaX1);
      const y0=Math.max(0,L.seaY+L.dh*.025), y1=Math.min(st.H,L.oy+L.dh*.92);
      if (x1-x0<30 || y1-y0<12) return;
      const sx=im.naturalWidth/L.dw, sy=im.naturalHeight/L.dh;
      const seconds=st.now/1000;
      for(let y=y0;y<y1;y+=3) {
        const u=(y-y0)/(y1-y0);
        const dx=(.4+u*1.7)*(Math.sin(y*.19+seconds*1.7)+.35*Math.sin(y*.61-seconds));
        lx.globalAlpha=.48*Math.sin(u*Math.PI);
        lx.drawImage(im,(x0-L.ox-dx)*sx,(y-L.oy)*sy,(x1-x0)*sx,3*sy,x0,y,x1-x0,3);
      }
      lx.globalAlpha=1;
      lx.globalCompositeOperation='destination-in';
      const edge=lx.createLinearGradient(x0,0,x1,0);
      edge.addColorStop(0,'transparent');edge.addColorStop(.14,'#fff');edge.addColorStop(.86,'#fff');edge.addColorStop(1,'transparent');
      lx.fillStyle=edge;lx.fillRect(x0,y0,x1-x0,y1-y0+3);
      lx.globalCompositeOperation='source-over';
    }

    function introFrame(T, dt) {
      const L = st.lay, ctx = gx;
      const day = st.theme === 'day';
      // 双星等待与相遇：不用六角雪花，不做整屏白闪。
      if (st.mode === 'await') {
        for (const side of [-1, 1]) {
          const [x,y] = openingStar(0, side);
          drawStar(ctx, {col: side < 0 ? STAR_ZHI : STAR_CAI, trail: []},
            x, y + Math.sin(st.now / 850 + side) * 2.5, .85);
        }
        return;
      }
      if (T < 4) {
        const meet = 1.68, hit = 2.9;
        for (const [center, peak] of [[meet, 19], [hit, 30]]) {
          const a = Math.exp(-Math.pow((T-center)/.24,2));
          const [x,y] = openingStar(center, -1);
          ctx.globalAlpha = a * .7;
          ctx.drawImage(SOFT,x-peak,y-peak,peak*2,peak*2);
        }
        ctx.globalAlpha = 1;
      }

      // 4–9.4s 独立叠加的树干与逐级分支银白细流光
      const streamFade = clamp(1 - (T - 8.3) / 1.1);
      if (T >= 4.0 && streamFade > 0) {
        const trunkD = easeInOut(clamp((T - 4.0) / 1.9)) * L.trunk.len;
        drawBranchStream(ctx, L.trunk, trunkD, L.trunk.len * .68, L.mobile ? 1.5 : 1.9, (day ? .62 : .95) * streamFade, day);
        for (const b of L.branches) {
          if (T <= b.t0) continue;
          const p = easeInOut(clamp((T - b.t0) / (b.t1 - b.t0 || 1)));
          const brFade = clamp(1 - (T - b.t1 - .55) / 1.5) * streamFade;
          drawBranchStream(ctx, b.own, p * b.own.len, b.own.len * .75, L.mobile ? 1.1 : 1.35, (day ? .52 : .85) * brFade, day);
        }
      }

      // 8.0–8.8s 树冠短暂闪烁高潮，随后收敛，并在 8.6s 释放残余星尘轻缓飘落
      const climax = T > 7.7 && T < 9.6 ? Math.sin(clamp((T - 7.7) / 1.9) * Math.PI) : 0;
      if (T >= 8.55 && !residualDropped) {
        residualDropped = true;
        const dropN = Math.round((L.mobile ? 36 : 64) * (st.lowPerf ? .6 : 1));
        for (let i = 0; i < dropN; i++) {
          const c = L.canopy[(Math.random() * L.canopy.length) | 0];
          motes.push({
            kind: 'drift', x: c.x + rnd(-4, 4), y: c.y + rnd(-2, 4),
            vx: rnd(-7, 7), vy: rnd(14, 34), ph: Math.random() * TAU,
            t: 0, dur: rnd(2.2, 3.8), c: (Math.random() * 3) | 0, s: rnd(.55, 1.3),
          });
        }
      }

      const vShrink = T < 2 ? 1 : T < 4.1 ? 1 - .92 * easeInOut((T - 2) / 2.1) : .08;
      const pull = clamp((T - .65) / 1.5) * 4.8;
      ctx.globalCompositeOperation = day ? 'source-over' : 'lighter';
      const alphaMul = day ? .72 : 1;
      const convergeFade = clamp(1 - (T - 8.7) / 1.5); // 收尾收敛到待机态
      for (let ci = 0; ci < 3; ci++) {
        ctx.fillStyle = COLORS[ci];
        for (const d of dust) {
          if (d.c !== ci) continue;
          d.px = d.x; d.py = d.y;
          const fr = front(d.r.segs, T) - d.lag;
          let a = 1, sz = d.s * .75;
          if (fr <= 0 || T < 4.0) {
            // 0–4s 海面低矮横向旋转星尘漩涡，3.2–4.0s 向树根收拢
            d.vx *= Math.pow(.25, dt); d.vy *= Math.pow(.25, dt);
            d.th += d.w * dt * (T < 2 ? .8 : 1.7);
            const R = d.R * vShrink;
            const gatherRoot = easeInOut(clamp((T - 3.1) / .9));
            const cx = lerp(L.vortex[0], L.root[0], gatherRoot);
            const cy = lerp(L.vortex[1], L.root[1], gatherRoot);
            const tx = cx + Math.cos(d.th) * R, ty = cy + Math.sin(d.th) * R * .22 + d.hgt * vShrink;
            d.x += d.vx * dt + (tx - d.x) * Math.min(1, pull * dt);
            d.y += d.vy * dt + (ty - d.y) * Math.min(1, pull * dt);
            const z = (Math.sin(d.th) + 1) / 2;
            a = (.22 + .65 * z) * clamp(T/.7); sz = d.s * (.55 + .4 * z);
          } else if (fr < d.endD) {
            // 沿真实弯曲树干与分支流光攀升、自然分流
            const p = at(d.r.route, fr);
            const sway = Math.sin(st.now / 260 + d.th) * (L.unit * .28);
            d.x = lerp(d.x, p[0] + sway, Math.min(1, dt * 15));
            d.y = lerp(d.y, p[1], Math.min(1, dt * 15));
            a = .88 * streamFade;
          } else {
            if (d.arr < 0) d.arr = T;
            const age = T - d.arr;
            const p = at(d.r.route, d.endD);
            if (d.hx == null) {
              d.x = p[0]; d.y = p[1];
              a = clamp(1 - age / 2.2) * .72 * convergeFade;
            } else {
              // 枝梢由稀疏粒子渐渐汇聚成晶莹霜花，亮度有层次
              const u = easeOut(clamp(age / 1.1));
              d.x = lerp(p[0], d.hx, u); d.y = lerp(p[1], d.hy, u);
              const tw = .35 + .65 * Math.pow(.5 + .5 * Math.sin(st.now / 360 + d.th), 2);
              const tierGlow = .38 + .62 * d.tier;
              a = clamp((tierGlow * tw + climax * .42 * d.tier) * convergeFade);
              sz = d.s * (.85 + .3 * climax * d.tier);
            }
          }
          if (a <= .02) continue;
          ctx.globalAlpha = clamp(a * alphaMul);
          const tail = Math.hypot(d.x - d.px, d.y - d.py);
          if (tail > 2.2 && tail < 55) {
            ctx.strokeStyle = COLORS[ci]; ctx.lineWidth = sz * .65; ctx.globalAlpha = clamp(a * .42 * alphaMul);
            ctx.beginPath(); ctx.moveTo(d.px, d.py); ctx.lineTo(d.x, d.y); ctx.stroke();
            ctx.globalAlpha = clamp(a * alphaMul);
          }
          ctx.fillRect(d.x - sz / 2, d.y - sz / 2, sz, sz);
          if (d.cross && a > .45) {
            const arm = sz * (1.8 + climax * 1.1);
            ctx.fillRect(d.x - arm, d.y - .3, arm * 2, .6);
            ctx.fillRect(d.x - .3, d.y - arm, .6, arm * 2);
          }
        }
      }

      // 吱吱星 / 菜菜星：1.6–8.6s，全程连续路径（海面交错 → 树根相遇 → 沿主干攀升 → 在真实分岔处自然分流至左右枝梢）
      for (const s of stars) {
        if (T > 8.6) { s.trail.length = 0; continue; }
        let x, y;
        if (T < 4.0) {
          [x,y] = openingStar(T, s.dir);
        } else {
          // 直接沿包含「树根→主干→分岔→本枝梢」的连续折线 s.r.route 前进，绝不跳位
          const dNow = front(s.r.segs, T);
          const p = at(s.r.route, dNow);
          // 仅在主干段轻微交错缠绕，接近分岔点时平滑归零
          const inTrunk = dNow < s.r.jd;
          const env = inTrunk ? Math.sin(clamp(dNow / (s.r.jd || 1)) * Math.PI) : 0;
          const tw = L.unit * 1.1 * env;
          x = p[0] + Math.sin(T * 6.5 + s.ph) * tw;
          y = p[1];
        }
        s.trail.push([x, y]); if (s.trail.length > 36) s.trail.shift();
        const endT = s.r.t1;
        const fade = T > endT ? clamp(1 - (T - endT) / .7) : 1;
        drawStar(ctx, s, x, y, fade);
        if (T >= endT && !s.burst) { s.burst = true; scatter(x, y, 24, 28); }
      }
      if (T < 1) stars.forEach(s => { s.burst = false; });
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    function drawStar(ctx, s, x, y, fade) {
      if (fade <= .01) return;
      const [r, g, b] = s.col, tr = s.trail;
      ctx.globalCompositeOperation = st.theme === 'day' ? 'source-over' : 'lighter';
      ctx.lineCap = 'round';
      for (let i = 1; i < tr.length; i++) {
        const u = i / tr.length;
        ctx.strokeStyle = `rgba(${r},${g},${b},${(u * u * .58 * fade).toFixed(3)})`;
        ctx.lineWidth = .6 + u * 1.5;
        ctx.beginPath(); ctx.moveTo(tr[i - 1][0], tr[i - 1][1]); ctx.lineTo(tr[i][0], tr[i][1]); ctx.stroke();
      }
      ctx.globalAlpha = .48 * fade; ctx.drawImage(SOFT, x - 14, y - 14, 28, 28);
      ctx.globalAlpha = fade; ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath(); ctx.moveTo(x,y-7); ctx.quadraticCurveTo(x+.9,y-.9,x+5,y); ctx.quadraticCurveTo(x+.9,y+.9,x,y+7); ctx.quadraticCurveTo(x-.9,y+.9,x-5,y); ctx.quadraticCurveTo(x-.9,y-.9,x,y-7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(x - 1.2, y - 1.2, 2.4, 2.4);
      ctx.globalAlpha = 1;
    }

    /* ---------- 静谧远空极光薄纱（夜景极淡呼吸感，不刺眼不抢画） ---------- */
    function drawNightAurora(ctx, now, boost) {
      if (st.theme === 'day' || ny) return;
      const L = st.lay;
      const alpha = Math.min(1, boost) * (st.lowPerf ? .55 : 1);
      if (alpha < .05) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const bands = [
        [156, 206, 255, 0.2, 0.04, 0.048],
        [194, 174, 248, 2.1, 0.08, 0.042],
      ];
      const segs = st.lowPerf ? 18 : 30;
      for (const [r, g, b, ph, yBase, maxA] of bands) {
        const topPts = [], botPts = [];
        let yMin = st.H, yMax = 0;
        const breathe = .65 + .35 * Math.sin(now * .28 + ph);
        for (let i = 0; i <= segs; i++) {
          const u = i / segs, x = u * st.W;
          const y = st.H * (L.mobile ? yBase + .03 : yBase)
            + Math.sin(u * 4.4 + now * .16 + ph) * st.H * .026
            + Math.cos(u * 8.2 - now * .11 + ph) * st.H * .011;
          const hgt = st.H * (.095 + .032 * Math.sin(u * 6.0 + now * .22 + ph));
          topPts.push([x, y]); botPts.push([x, y + hgt]);
          if (y < yMin) yMin = y; if (y + hgt > yMax) yMax = y + hgt;
        }
        const gr = ctx.createLinearGradient(0, yMin, 0, yMax);
        gr.addColorStop(0, `rgba(${r},${g},${b},0)`);
        gr.addColorStop(.48, `rgba(${r},${g},${b},${(maxA * breathe * alpha).toFixed(4)})`);
        gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = gr;
        ctx.beginPath();
        topPts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        for (let i = botPts.length - 1; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1]);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    /* ---------- 远空偶发流星 ---------- */
    function shootingFrame(ctx, dt) {
      if (st.theme === 'day') { shooting = null; return; }
      if (!shooting) {
        nextShoot -= dt;
        if (nextShoot <= 0) {
          nextShoot = rnd(9, 17);
          const leftToRight = Math.random() < .6;
          const x0 = rnd(leftToRight ? .08 : .55, leftToRight ? .45 : .92) * st.W;
          const y0 = rnd(.05, .20) * st.H;
          const ang = leftToRight ? rnd(.28, .52) : rnd(Math.PI - .52, Math.PI - .28);
          const spd = rnd(340, 520) * (st.lay.mobile ? .75 : 1);
          shooting = { x: x0, y: y0, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, t: 0, dur: rnd(.75, 1.15) };
        }
        return;
      }
      shooting.t += dt;
      const u = shooting.t / shooting.dur;
      if (u >= 1) { shooting = null; return; }
      shooting.x += shooting.vx * dt;
      shooting.y += shooting.vy * dt;
      const fade = Math.sin(u * Math.PI);
      const tailLen = 0.14;
      const tx = shooting.x - shooting.vx * tailLen;
      const ty = shooting.y - shooting.vy * tailLen;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createLinearGradient(shooting.x, shooting.y, tx, ty);
      gr.addColorStop(0, `rgba(246,250,255,${(.9 * fade).toFixed(3)})`);
      gr.addColorStop(.35, `rgba(180,218,255,${(.45 * fade).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(180,218,255,0)');
      ctx.strokeStyle = gr;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(shooting.x, shooting.y); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.globalAlpha = fade;
      ctx.fillStyle = '#fff';
      ctx.fillRect(shooting.x - 1.2, shooting.y - 1.2, 2.4, 2.4);
      ctx.restore();
    }

    /* ---------- 冰晶光环涟漪（枝梢绽放 / 指尖触星） ---------- */
    function ringsFrame(ctx, dt) {
      if (!rings.length) return;
      ctx.save();
      ctx.globalCompositeOperation = st.theme === 'day' ? 'source-over' : 'lighter';
      for (let i = rings.length - 1; i >= 0; i--) {
        const rg = rings[i];
        rg.t += dt;
        const u = rg.t / rg.dur;
        if (u >= 1) { rings.splice(i, 1); continue; }
        const rad = lerp(rg.r0, rg.r1, easeOut(u));
        const a = (1 - u) * (1 - u) * rg.a;
        ctx.strokeStyle = `rgba(218,236,255,${a.toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(rg.x, rg.y, rad, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }

    /* ---------- 日常待机帧 ---------- */
    function idleFrame(dt, boost = 1) {
      const L = st.lay, ctx = gx, now = st.now / 1000, day = st.theme === 'day';
      drawNightAurora(ctx, now, boost);
      ctx.globalCompositeOperation = day ? 'source-over' : 'lighter';
      const amax = (day ? .5 : .95) * Math.min(1.6, boost);
      // 树冠：细碎冰晶在花瓣间缓慢闪烁，部分亮、部分熄
      for (let ci = 0; ci < 3; ci++) {
        ctx.fillStyle = day ? COLORS[0] : COLORS[ci];
        for (const g of glints) {
          if (g.c !== ci) continue;
          const a = Math.pow(Math.max(0, Math.sin(now / g.per * TAU + g.ph)), boost > 1.2 ? 3 : 7) * amax;
          if (a < .03) continue;
          const sz = g.s * (day ? .8 : 1);
          ctx.globalAlpha = a; ctx.fillRect(g.x - sz / 2, g.y - sz / 2, sz, sz);
          if (g.cross && !day) { ctx.globalAlpha = a * .75; ctx.fillRect(g.x - sz * 2.4, g.y - .25, sz * 4.8, .5); ctx.fillRect(g.x - .25, g.y - sz * 2.4, .5, sz * 4.8); }
        }
      }
      // 树冠上升星露微尘（极克制的梦境漂浮感）
      if (!day && boost >= .6 && L.canopy.length) {
        nextFairy -= dt;
        if (nextFairy <= 0) {
          nextFairy = st.lowPerf ? rnd(1.4, 2.4) : rnd(.55, 1.25);
          const c = L.canopy[(Math.random() * L.canopy.length) | 0];
          motes.push({ kind: 'rise', x: c.x + rnd(-6, 6), y: c.y, vx: rnd(-4, 4), vy: rnd(-24, -10), t: 0, dur: rnd(2.2, 3.8), c: (Math.random() * 3) | 0, s: rnd(.7, 1.4) });
        }
      }
      // 树枝：偶发细流光，从树根流向枝梢，到达枝梢时绽开星尘与微光环
      for (let i = comets.length - 1; i >= 0; i--) {
        const c = comets[i]; c.t += dt / c.dur;
        if (c.t >= 1.15) {
          const e = at(c.r, c.r.len);
          scatter(e[0], e[1], 11, 20);
          rings.push({ x: e[0], y: e[1], r0: 2, r1: L.mobile ? 18 : 26, t: 0, dur: .9, a: day ? .22 : .42 });
          comets.splice(i, 1);
          continue;
        }
        ctx.fillStyle = COLORS[1];
        for (let j = 0; j < c.n; j++) {
          const u = easeInOut(clamp(c.t - j * .012));
          if (u <= 0) continue;
          const p = at(c.r, u * c.r.len);
          const jx = Math.sin(st.now / 140 + j * 1.3 + c.jit) * L.unit * .25;
          const a = (1 - j / c.n) * (day ? .5 : .88) * c.bright * clamp((1.15 - c.t) / .2);
          ctx.globalAlpha = clamp(a); const sz = (1.5 - j / c.n) * (L.mobile ? .9 : 1.1);
          ctx.fillRect(p[0] + jx - sz / 2, p[1] - sz / 2, sz, sz);
        }
      }
      // 海面倒影：随波纹轻微变化（全程保持连贯，不突亮）
      const ri = day ? .35 : 1;
      for (const r of ripples) {
        r.life += dt; if (r.life > r.max) Object.assign(r, newRipple(false));
        const env = Math.sin(clamp(r.life / r.max) * Math.PI);
        const a = env * (.06 + .14 * (.5 + .5 * Math.sin(now * r.sp + r.ph + r.y * .05))) * ri;
        if (a < .01) continue;
        ctx.globalAlpha = a; ctx.fillStyle = r.lamp ? 'rgb(255,236,200)' : COLORS[(r.ph * 10 | 0) % 2];
        const wv = r.w * (.8 + .2 * Math.sin(now * 1.7 + r.ph));
        ctx.fillRect(r.x - wv / 2 + Math.sin(now * .9 + r.y) * 2, r.y, wv, 1);
      }
      ctx.globalAlpha = 1;
    }
    function motesFrame(dt) {
      const ctx = gx; ctx.globalCompositeOperation = st.theme === 'day' ? 'source-over' : 'lighter';
      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i]; m.t += dt;
        const u = clamp(m.t / m.dur);
        if (u >= 1) { motes.splice(i, 1); continue; }
        let x, y, a;
        if (m.kind === 'in') { const e = easeOut(u); x = lerp(m.x, m.tx, e); y = lerp(m.y, m.ty, e); a = Math.sin(u * Math.PI) * .95; }
        else if (m.kind === 'rise') { m.x += m.vx * dt; m.y += m.vy * dt; x = m.x; y = m.y; a = Math.sin(u * Math.PI) * .8; }
        else if (m.kind === 'drift') { m.x += (m.vx + Math.sin(st.now / 600 + m.ph) * 10) * dt; m.y += m.vy * dt; x = m.x; y = m.y; a = Math.sin(u * Math.PI) * .78; }
        else if (m.kind === 'fw') { m.vx *= Math.pow(.35, dt); m.vy = m.vy * Math.pow(.35, dt) + 22 * dt; m.x += m.vx * dt; m.y += m.vy * dt; x = m.x; y = m.y; a = (1 - u) * .95; }
        else { m.vx *= Math.pow(.2, dt); m.vy *= Math.pow(.2, dt); m.x += m.vx * dt; m.y += m.vy * dt; x = m.x; y = m.y; a = (1 - u) * .85; }
        ctx.globalAlpha = a; ctx.fillStyle = m.col || COLORS[m.c];
        ctx.fillRect(x - m.s / 2, y - m.s / 2, m.s, m.s);
      }
      ctx.globalAlpha = 1;
    }

    /* ---------- 许愿轨迹 ---------- */
    let wishStar = null;
    function wishFrame(dt) {
      const w = wishStar; if (!w) return;
      const L = st.lay; w.t += dt;
      const cx = L.top[0], cy = lerp(L.top[1], L.root[1], .22);
      let x, y, fade = 1;
      if (w.t < 2.2) {
        const u = easeInOut(w.t / 2.2);
        const c1 = [lerp(w.x0, cx, .2) - L.dw * .12, Math.min(w.y0, cy) - L.dh * .18];
        x = (1 - u) ** 2 * w.x0 + 2 * (1 - u) * u * c1[0] + u * u * (cx + L.dw * .1);
        y = (1 - u) ** 2 * w.y0 + 2 * (1 - u) * u * c1[1] + u * u * cy;
      } else if (w.t < 3.6) {
        const th = (w.t - 2.2) / 1.4 * TAU * .85;
        x = cx + Math.cos(th) * L.dw * .1; y = cy + Math.sin(th) * L.dh * .045;
      } else {
        if (!w.burst) {
          w.burst = true;
          const bx = w.trail[w.trail.length - 1][0], by = w.trail[w.trail.length - 1][1];
          scatter(bx, by, 52, 50);
          rings.push({ x: bx, y: by, r0: 4, r1: 48, t: 0, dur: 1.1, a: .55 });
        }
        fade = clamp(1 - (w.t - 3.6) / .5); x = w.trail[w.trail.length - 1][0]; y = w.trail[w.trail.length - 1][1];
        if (w.t > 4.2) { wishStar = null; w.done && w.done(); return; }
      }
      w.trail.push([x, y]); if (w.trail.length > 40) w.trail.shift();
      drawStar(gx, w, x, y, fade);
    }

    /* ---------- 跨年零点高潮 ---------- */
    let ny = null;
    function newYearFrame(dt) {
      const L = st.lay, ctx = gx; ny.t += dt; const t = ny.t;
      if (t > 15) { ny = null; st.mode = 'idle'; opts.onState && opts.onState('idle'); return; }
      const k = scale();
      if (!ny.lit) { ny.lit = true; L.routes.forEach((_, i) => { launchComet(i, { dur: 2.6, n: 22, bright: 1.4 }); setTimeout(() => ny && launchComet(i, { dur: 2.4, n: 18, bright: 1.2 }), 900); }); }
      if (t > 1.8 && t < 11) {
        ny.acc += dt * 90 * k;
        while (ny.acc > 1) {
          ny.acc--; const c = L.canopy[(Math.random() * L.canopy.length) | 0];
          motes.push({ kind: 'rise', x: c.x, y: c.y, vx: rnd(-6, 6), vy: rnd(-55, -20), t: 0, dur: rnd(2.2, 3.6), c: (Math.random() * 3) | 0, s: rnd(.6, 1.4) });
        }
      }
      const auA = clamp((t - 2) / 2) * clamp((13.5 - t) / 2) * (st.theme === 'day' ? .35 : 1);
      if (auA > 0) {
        ctx.globalCompositeOperation = 'lighter';
        const bands = [[120, 230, 210, 0, .05], [150, 200, 255, 1.7, .09], [196, 168, 255, 3.1, .13]];
        const segs = st.lowPerf ? 24 : 44;
        for (const [r, g, b, ph, yBase] of bands) {
          const topPts = [], botPts = [];
          let yMin = st.H, yMax = 0;
          for (let i = 0; i <= segs; i++) {
            const u = i / segs, x = u * st.W;
            const y = st.H * (L.mobile ? yBase + .04 : yBase) + Math.sin(u * 5.2 + t * .42 + ph) * st.H * .04 + Math.cos(u * 9.5 - t * .28 + ph) * st.H * .016;
            const hgt = st.H * (.13 + .05 * Math.sin(u * 7.5 + t * .55 + ph));
            topPts.push([x, y]); botPts.push([x, y + hgt]);
            if (y < yMin) yMin = y; if (y + hgt > yMax) yMax = y + hgt;
          }
          const gr = ctx.createLinearGradient(0, yMin, 0, yMax);
          gr.addColorStop(0, `rgba(${r},${g},${b},0)`);
          gr.addColorStop(.45, `rgba(${r},${g},${b},${(.085 * auA).toFixed(3)})`);
          gr.addColorStop(.78, `rgba(${r},${g},${b},${(.05 * auA).toFixed(3)})`);
          gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
          ctx.fillStyle = gr;
          ctx.beginPath();
          topPts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
          for (let i = botPts.length - 1; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1]);
          ctx.closePath();
          ctx.fill();
        }
      }
      if (t > 3 && t < 13) {
        ny.fw -= dt;
        if (ny.fw <= 0) {
          ny.fw = rnd(.55, 1.1);
          const x = rnd(.15, .85) * st.W, y = rnd(.07, .3) * st.H;
          const cols = ['rgb(238,243,255)', 'rgb(182,216,255)', 'rgb(208,200,255)', 'rgb(255,214,232)'];
          const col = cols[(Math.random() * cols.length) | 0], n = Math.round((L.mobile ? 42 : 72) * (st.lowPerf ? .6 : 1));
          for (let i = 0; i < n; i++) {
            const a = i / n * TAU + rnd(-.05, .05), v = rnd(40, 95);
            motes.push({ kind: 'fw', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, dur: rnd(1.4, 2.2), col, s: rnd(.8, 1.6) });
          }
        }
      }
    }

    /* ---------- 雪与霜花瓣（独立图层） ---------- */
    function snowFrame(dt) {
      sx.clearRect(0, 0, st.W, st.H);
      const day = st.theme === 'day';
      sx.fillStyle = day ? 'rgba(255,255,255,1)' : 'rgba(228,238,255,1)';
      for (const f of flakes) {
        f.y += f.v * dt; f.ph += dt * (f.layer === 2 ? .55 : .78);
        if (f.y > st.H + 10) Object.assign(f, newFlake(false));
        const x = f.x + Math.sin(f.ph) * f.sw;
        sx.globalAlpha = f.a * (day ? .88 : .85);
        if (f.layer === 2) {
          sx.drawImage(SOFT, x - f.r, f.y - f.r, f.r * 2, f.r * 2);
        } else {
          sx.beginPath(); sx.arc(x, f.y, f.r, 0, TAU); sx.fill();
        }
      }
      // 轻柔飘浮的粉白霜花瓣（与原画樱雪古树呼应）
      for (const p of petals) {
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vrot * dt; p.ph += dt * .9;
        if (p.y > st.H + 16 || p.x < -24 || p.x > st.W + 24) Object.assign(p, newPetal(false));
        const px = p.x + Math.sin(p.ph) * p.sw;
        const flip = .38 + .62 * Math.abs(Math.cos(p.rot * .8));
        sx.save();
        sx.translate(px, p.y);
        sx.rotate(p.rot);
        sx.globalAlpha = p.a * (day ? .72 : .84);
        sx.fillStyle = p.pink ? (day ? '#ffe2ee' : '#f7d6eb') : '#edf5ff';
        sx.beginPath();
        sx.ellipse(0, 0, p.rx, p.ry * flip, 0, 0, TAU);
        sx.fill();
        sx.restore();
      }
      sx.globalAlpha = 1;
    }

    /* ---------- 主循环 ---------- */
    let nextComet = 2;
    function frame(ts) {
      st.raf = 0;
      if (!st.motion || document.hidden) return;
      const t0 = performance.now();
      const dt = Math.min(.05, (ts - (st.last || ts)) / 1000); st.last = ts; st.now = ts;
      gx.clearRect(0, 0, st.W, st.H);
      if (st.mode === 'await' || st.mode === 'intro') {
        if (st.mode === 'intro') {
          st.T += dt * (10.6 / 6.8);
          veilFrame(st.T);
          if (st.T > 8.6 && !st.tagsShown) { st.tagsShown = true; revealTags(); }
          if (st.T > 9.3 && !st.uiShown) { st.uiShown = true; opts.onUi && opts.onUi(); }
          if (st.T > 8.7) idleFrame(dt, clamp((st.T - 8.7) / 1.6));
          if (st.T > 10.6) finishIntro();
        } else {
          idleFrame(dt, .25);
        }
        if (st.mode !== 'idle') introFrame(st.T, dt);
      } else {
        idleFrame(dt, ny ? 1 + clamp(ny.t / 2) * .8 : 1);
        shootingFrame(gx, dt);
        nextComet -= dt;
        if (nextComet <= 0 && !ny) { nextComet = st.theme === 'day' ? rnd(7, 12) : rnd(3.5, 7); launchComet((Math.random() * st.lay.routes.length) | 0); }
        if (ny) newYearFrame(dt);
      }
      lakeFrame();
      ringsFrame(gx, dt);
      motesFrame(dt);
      wishFrame(dt);
      snowFrame(dt);
      const cost = performance.now() - t0;
      st.frameCost.push(cost); if (st.frameCost.length > 90) st.frameCost.shift();
      if (!st.autoLow && !st.lowPerf && st.frameCost.length === 90 && st.frameCost.reduce((a, b) => a + b, 0) / 90 > 14) {
        st.autoLow = true; buildIdle(); opts.onPerf && opts.onPerf('auto-low');
      }
      st.raf = requestAnimationFrame(frame);
    }
    function start() { if (st.motion && !st.raf && !document.hidden) { st.last = 0; st.raf = requestAnimationFrame(frame); } }
    function stop() { if (st.raf) cancelAnimationFrame(st.raf); st.raf = 0; gx.clearRect(0, 0, st.W, st.H); sx.clearRect(0, 0, st.W, st.H); lx.clearRect(0, 0, st.W, st.H); }
    function finishIntro() {
      st.mode = 'idle'; dust = []; stars = [];
      veil.classList.remove('on'); art.style.filter = ''; syncArtLayer(); revealTags();
      if (!st.uiShown) { st.uiShown = true; opts.onUi && opts.onUi(); }
      opts.onState && opts.onState('idle');
      opts.onIntroDone && opts.onIntroDone();
    }

    const api = {
      prepareIntro() {
        if (!st.motion) { finishIntro(); return false; }
        ny = null; wishStar = null; motes = []; comets = []; rings = [];
        st.mode = 'await'; lx.clearRect(0,0,st.W,st.H); st.T = 0; st.tagsShown = false; st.uiShown = false;
        syncArtLayer(); renderTags(true); veil.classList.add('on'); veilFrame(0);
        opts.onState && opts.onState('await'); start(); return true;
      },
      playIntro() {
        if (st.mode !== 'await' && !api.prepareIntro()) return;
        setupIntro(); st.mode = 'intro'; st.T = 0; opts.onState && opts.onState('intro'); start();
      },
      skipIntro() { if (st.mode === 'await' || st.mode === 'intro') finishIntro(); },
      setTheme(t) { st.theme = t; syncArtLayer(); root.dataset.theme = t; if (st.mode === 'await') veilFrame(0); },
      setNoTreeUrls(urls) { st.noTreeUrls = urls || null; syncArtLayer(); },
      setArtUrls(urls) { st.artUrls = urls || null; api.setTheme(st.theme); },
      setTagArt(url) { const next = url || ''; if (next !== st.customTagUrl) { st.customTagUrl = next; renderTags(st.mode === 'await' || (st.mode === 'intro' && !st.tagsShown)); } },
      setMotion(on) {
        st.motion = !!on && !reduce; root.dataset.motion = st.motion ? 'on' : 'off';
        if (!st.motion) { if (st.mode !== 'idle') finishIntro(); ny = null; wishStar = null; motes = []; rings = []; stop(); } else start();
      },
      setLowPerf(on) { st.lowPerf = !!on; st.autoLow = false; layout(); },
      setWishes(list) { st.wishes = (list || []).filter(w => w && w.message).slice(0, 11); renderTags(st.mode === 'await' || (st.mode === 'intro' && !st.tagsShown)); },
      burstAt(clientX, clientY) {
        if (!st.motion) return;
        const rr = root.getBoundingClientRect();
        const x = clientX - rr.left, y = clientY - rr.top;
        scatter(x, y, st.lay.mobile ? 10 : 16, 36);
        rings.push({ x, y, r0: 3, r1: st.lay.mobile ? 28 : 38, t: 0, dur: .85, a: st.theme === 'day' ? .32 : .55 });
        start();
      },
      sendWish(fromEl, done) {
        const r = fromEl.getBoundingClientRect(), rr = root.getBoundingClientRect();
        if (!st.motion) { done && done(); return; }
        wishStar = { col: STAR_ZHI, x0: r.left - rr.left + r.width / 2, y0: r.top - rr.top, t: 0, trail: [], done };
        start();
      },
      approveWish(wish) {
        if (st.wishes.length >= st.lay.wishes.length) return false;
        const i = st.wishes.length; st.wishes.push(wish);
        const [x, y] = st.lay.wishes[i];
        renderTags(false);
        const b = tagEls[i]; b.classList.add('fx-tag-wait');
        gather(x, y + st.lay.dh * .03, 60, () => b.classList.remove('fx-tag-wait'));
        if (!st.motion) b.classList.remove('fx-tag-wait');
        return true;
      },
      newYear() {
        if (!st.motion) return;
        if (st.mode !== 'idle') finishIntro();
        ny = { t: 0, acc: 0, fw: .2, lit: false }; st.mode = 'newyear'; opts.onState && opts.onState('newyear'); start();
      },
      get state() { return { mode: st.mode, layout: st.layout, theme: st.theme, motion: st.motion, lowPerf: st.lowPerf || st.autoLow, wishes: st.wishes.length, T: st.T }; },
      relayout: layout,
      destroy() { stop(); removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onVis); root.innerHTML = ''; },
    };
    let rz = 0;
    function onResize() { clearTimeout(rz); rz = setTimeout(() => { const was = st.layout; layout(); if (st.mode === 'intro') finishIntro(); }, 120); }
    function onVis() { if (document.hidden) { if (st.raf) cancelAnimationFrame(st.raf); st.raf = 0; } else start(); }
    addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVis);
    root.dataset.theme = st.theme; root.dataset.motion = st.motion ? 'on' : 'off';
    layout();
    api.setWishes(opts.wishes || []);
    if (st.motion) start();
    return api;
  }
  window.BuzhiTreeFX = { create };
})();
