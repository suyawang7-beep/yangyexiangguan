/* 不吱岛 · 星愿之树动效引擎（BuzhiTreeFX）
 *
 * 设计依据：「星尘汇聚成树，星光赋予树生命」。原画始终是主体（约 90%），粒子只做唤醒与点缀（约 10%）。
 * 图层（自下而上）：
 *   art   原画（CSS 背景，cover 居中，与正式首页一致）
 *   veil  开场遮罩：沿真实树干 / 树枝路径与树冠采样点逐段“擦亮”原画（仅开场使用）
 *   glow  树干流光 + 枝梢粒子 + 海面倒影 + 许愿轨迹 + 跨年演出（细碎钻石星尘，无大光球）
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
  const TAG_ART = ['a', 'b', 'c', 'd'].map(k => `/assets/winter-tree/tag-${k}.png`);
  // 银白 / 冰蓝 / 极淡蓝紫 —— 不使用暖金大光球
  const COLORS = ['rgb(238,243,255)', 'rgb(182,216,255)', 'rgb(208,200,255)'];
  const STAR_ZHI = [176, 222, 255], STAR_CAI = [218, 210, 255];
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

  /* ---------- 粒子精灵（钻石碎屑） ---------- */
  function makeSoftSprite(size) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'), r = size / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.55, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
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
      frameCost: [], autoLow: false, artUrls: null, customTagUrl: "",
    };
    root.classList.add('fx-root');
    root.innerHTML = '';
    const art = el('div', 'fx-art'), veil = el('canvas', 'fx-veil'), glow = el('canvas', 'fx-glow'),
      tags = el('div', 'fx-tags'), snow = el('canvas', 'fx-snow');
    [art, veil, glow, tags, snow].forEach(n => root.appendChild(n));
    tags.setAttribute('aria-label', '公开愿签');
    const vx = veil.getContext('2d'), gx = glow.getContext('2d'), sx = snow.getContext('2d');
    function el(tag, cls) { const n = document.createElement(tag); n.className = cls; if (tag === 'canvas') n.setAttribute('aria-hidden', 'true'); return n; }

    /* ---------- 布局：原画 cover 映射 ---------- */
    function layout() {
      const W = root.clientWidth || innerWidth, H = root.clientHeight || innerHeight;
      st.W = W; st.H = H;
      st.layout = W < 760 ? 'mobile' : 'desktop';
      const A = ART[st.layout], P = PATHS[st.layout];
      const s = Math.max(W / A.iw, H / A.ih), dw = A.iw * s, dh = A.ih * s, ox = (W - dw) / 2, oy = (H - dh) / 2;
      const M = q => [ox + q[0] / 100 * dw, oy + q[1] / 100 * dh];
      const mobile = st.layout === 'mobile';
      st.dpr = Math.min(devicePixelRatio || 1, st.lowPerf ? 1 : mobile ? 1.5 : 2);
      for (const c of [glow, snow]) { c.width = Math.round(W * st.dpr); c.height = Math.round(H * st.dpr); }
      veil.width = Math.round(W / 2); veil.height = Math.round(H / 2);
      gx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0); sx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
      const trunk = poly(P.trunk.map(M));
      const trunkW = P.trunkW.map(w => w / 100 * dw);
      const branches = P.branches.map(b => ({ parent: b.parent, own: poly(b.pts.map(M)) }));
      // 路径：树根 → 父枝 → 本枝；开场流光前沿时间表（4–6s 树干，6–8s 树枝）
      const T_TRUNK0 = 4, T_TRUNK1 = 6, BR_DUR = 1.4;
      const trunkSeg = { d0: 0, d1: trunk.len, t0: T_TRUNK0, t1: T_TRUNK1 };
      branches.forEach((b, i) => {
        const par = b.parent < 0 ? null : branches[b.parent];
        const parPl = par ? par.route : trunk;
        const j = nearest(parPl, b.own.p[0][0], b.own.p[0][1]);
        const prefix = sub(parPl, j.d);
        b.route = poly(prefix.concat(b.own.p.slice(1)));
        b.jd = j.d;
        if (!par) {
          const tj = lerp(T_TRUNK0, T_TRUNK1, j.d / trunk.len);
          b.t0 = 6 + .5 * (j.d / trunk.len) + i * .04;
          b.segs = [{ d0: 0, d1: j.d, t0: T_TRUNK0, t1: tj }, { d0: j.d, d1: b.route.len, t0: b.t0, t1: b.t0 + BR_DUR }];
        } else {
          const ps = [];
          for (const sg of par.segs) {
            if (sg.d0 >= j.d) break;
            if (sg.d1 <= j.d) ps.push(sg);
            else ps.push({ d0: sg.d0, d1: j.d, t0: sg.t0, t1: lerp(sg.t0, sg.t1, (j.d - sg.d0) / (sg.d1 - sg.d0)) });
          }
          b.t0 = ps[ps.length - 1].t1 + .1;
          b.segs = ps.concat([{ d0: j.d, d1: b.route.len, t0: b.t0, t1: b.t0 + BR_DUR * .9 }]);
        }
      });
      // 树冠顶端（主干末梢）作为伪枝
      const crown = { parent: -1, own: trunk, route: trunk, jd: 0, t0: T_TRUNK0, segs: [trunkSeg] };
      const routes = branches.concat([crown]);
      // 树冠采样点 → 最近枝条
      const canopy = CANOPY[st.layout].map(([x, y, petal]) => {
        const [px, py] = M([x, y]);
        let bi = 0, bd = Infinity, dd = 0;
        routes.forEach((r, i) => {
          const n = nearest(r.own, px, py);
          if (n.dist < bd) { bd = n.dist; bi = i; dd = (r === crown ? 0 : r.jd) + n.d; }
        });
        if (routes[bi] === crown) dd = nearest(trunk, px, py).d;
        return { x: px, y: py, petal, bi, d: Math.min(dd, routes[bi].route.len) };
      });
      const sea = P.sea, seaY = M([50, sea.y])[1];
      st.lay = {
        M, dw, dh, ox, oy, mobile, trunk, trunkW, branches, routes, crown, canopy,
        seaY, seaX0: M([sea.x0, 0])[0], seaX1: M([sea.x1, 0])[0], lamp: M(P.lamp),
        root: trunk.p[0], top: trunk.p[trunk.p.length - 1],
        wishes: P.wishes.map(M), unit: dw / 100,
        flake: M([50, mobile ? 44 : 34]), flakeR: Math.min(W, H) * (mobile ? .1 : .075),
        vortex: [trunk.p[0][0], lerp(trunk.p[0][1], H, mobile ? .32 : .28)],
      };
      const bgUrl = (st.artUrls && st.artUrls[st.layout] && st.artUrls[st.layout][st.theme]) || ART[st.layout][st.theme];
      art.style.backgroundImage = bgUrl ? `url("${bgUrl}")` : "";
      buildIdle();
      renderTags(st.mode === 'await' || (st.mode === 'intro' && !st.tagsShown));
      if (st.mode === 'await') veilFrame(0);
    }
    function front(segs, T) {
      for (const s of segs) {
        if (T < s.t0) return s.d0;
        if (T <= s.t1) return lerp(s.d0, s.d1, (T - s.t0) / (s.t1 - s.t0 || 1));
      }
      return segs[segs.length - 1].d1;
    }
    const scale = () => (st.lowPerf || st.autoLow ? .45 : 1) * (st.lay.mobile ? .55 : 1);

    /* ---------- 日常待机：树冠冰晶闪烁 ---------- */
    let glints = [], comets = [], motes = [], ripples = [], flakes = [];
    function buildIdle() {
      const L = st.lay, k = scale();
      const n = Math.round(300 * k);
      const pool = L.canopy.slice().sort(() => Math.random() - .5);
      glints = pool.slice(0, n).map(c => ({
        x: c.x + rnd(-1.5, 1.5), y: c.y + rnd(-1.5, 1.5), ph: Math.random() * TAU, per: rnd(2.6, 7),
        s: rnd(.6, 1.5) * (L.mobile ? .9 : 1), c: Math.random() < .55 ? 0 : Math.random() < .6 ? 1 : 2, cross: Math.random() < .12,
      }));
      ripples = Array.from({ length: Math.round(70 * (st.lowPerf ? .5 : 1)) }, () => newRipple(true));
      flakes = Array.from({ length: Math.round((L.mobile ? 22 : 40) * (st.lowPerf ? .6 : 1)) }, () => newFlake(true));
      comets = []; motes = [];
    }
    function newRipple(init) {
      const L = st.lay;
      // 倒影集中在树冠正下方，向远处衰减
      const c = L.canopy[(Math.random() * L.canopy.length) | 0];
      const lampSide = Math.random() < .14;
      const x = lampSide ? L.lamp[0] + rnd(-6, 6) : clamp(c.x + rnd(-10, 10), L.seaX0, L.seaX1);
      return { x, y: L.seaY + Math.pow(Math.random(), 1.6) * (st.H - L.seaY) * .85, w: rnd(6, 26) * (L.mobile ? .7 : 1), ph: Math.random() * TAU, sp: rnd(.6, 1.6), lamp: lampSide, life: init ? Math.random() * 6 : 0, max: rnd(4, 9) };
    }
    function newFlake(init) {
      return { x: Math.random() * st.W, y: init ? Math.random() * st.H : -6, r: rnd(.8, 2.4), v: rnd(10, 26), sw: rnd(6, 18), ph: Math.random() * TAU, a: rnd(.45, .85) };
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

    /* ---------- 开场演出 ---------- */
    let dust = [], stars = [], flakeShards = [];
    function setupIntro() {
      const L = st.lay, k = scale();
      const n = Math.round(1000 * k);
      const pts = flakePoints(L.flake, L.flakeR);
      const homes = L.canopy.slice().sort(() => Math.random() - .5);
      dust = Array.from({ length: n }, (_, i) => {
        const h = homes[i % homes.length], r = L.routes[h.bi];
        const p = pts[(Math.random() * pts.length) | 0];
        const a = Math.atan2(p[1] - L.flake[1], p[0] - L.flake[0]) + rnd(-.4, .4), v = rnd(40, 170);
        // 约 22% 的星尘留在枝干上形成“霜线”，其余散入树冠
        const onWood = Math.random() < .22;
        const endD = onWood ? Math.random() * r.route.len : h.d;
        return {
          x: p[0], y: p[1], px: p[0], py: p[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          th: Math.random() * TAU, w: rnd(.6, 1.3) * (Math.random() < .5 ? 1 : -1), R: rnd(.05, .27) * L.dw * (L.mobile ? 1.3 : 1),
          hgt: rnd(-14, 10), z: Math.random(), r, endD, lag: Math.pow(Math.random(), 1.4) * Math.min(r.route.len * .45, L.unit * 22),
          hx: onWood ? null : h.x + rnd(-2, 2), hy: onWood ? null : h.y + rnd(-2, 2),
          arr: -1, c: Math.random() < .5 ? 0 : Math.random() < .6 ? 1 : 2, s: rnd(.55, 1.45), cross: Math.random() < .07, revealR: rnd(1.6, 2.6) * L.unit,
        };
      });
      const left = L.branches.reduce((a, b, i) => b.own.p[b.own.p.length - 1][0] < L.branches[a].own.p[L.branches[a].own.p.length - 1][0] ? i : a, 0);
      const right = L.branches.reduce((a, b, i) => b.own.p[b.own.p.length - 1][0] > L.branches[a].own.p[L.branches[a].own.p.length - 1][0] ? i : a, 0);
      stars = [
        { col: STAR_ZHI, from: [-.08 * st.W, st.H * .55], dir: 1, ph: 0, ri: left, trail: [] },
        { col: STAR_CAI, from: [st.W * 1.08, st.H * .2], dir: -1, ph: Math.PI, ri: right, trail: [] },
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
    function drawFlake(ctx, c, R, rot, alpha, crack) {
      ctx.save(); ctx.translate(c[0], c[1]); ctx.rotate(rot);
      ctx.globalAlpha = alpha; ctx.strokeStyle = 'rgba(226,238,255,.85)'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let a = 0; a < 6; a++) {
        const ang = a / 6 * TAU - Math.PI / 2, ca = Math.cos(ang), sa = Math.sin(ang), g = crack * R * .25;
        ctx.moveTo(ca * g, sa * g); ctx.lineTo(ca * R * (1 - crack * .2), sa * R * (1 - crack * .2));
        for (const bt of [.42, .68]) for (const s of [-1, 1]) {
          const bx = ca * R * bt, by = sa * R * bt, ba = ang + s * Math.PI / 3, l = R * .28 * (1 - bt * .4);
          ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(ba) * l, by + Math.sin(ba) * l);
        }
      }
      ctx.stroke();
      ctx.globalAlpha = alpha * .18; ctx.fillStyle = 'rgba(200,225,255,1)';
      ctx.beginPath(); for (let a = 0; a < 6; a++) { const ang = a / 6 * TAU; ctx.lineTo(Math.cos(ang) * R * .2, Math.sin(ang) * R * .2); } ctx.fill();
      ctx.restore(); ctx.globalAlpha = 1;
    }

    function veilFrame(T) {
      const L = st.lay, w = veil.width, h = veil.height, k = .5;
      vx.setTransform(1, 0, 0, 1, 0, 0);
      vx.globalCompositeOperation = 'source-over';
      vx.clearRect(0, 0, w, h);
      const fade = clamp((T - 8) / 2.2);           // 8–10s 整体揭开
      const day = st.theme === 'day';
      const g = vx.createLinearGradient(0, 0, 0, h);
      const sy = clamp(L.seaY / st.H);
      const top = day ? 'rgba(150,170,205,' : 'rgba(8,14,38,';
      g.addColorStop(0, top + (.93 * (1 - fade)) + ')');
      g.addColorStop(Math.max(0, sy - .02), top + (.9 * (1 - fade)) + ')');
      g.addColorStop(Math.min(1, sy + .06), top + (.6 * (1 - fade)) + ')');
      g.addColorStop(1, top + (.5 * (1 - fade)) + ')');
      vx.fillStyle = g; vx.fillRect(0, 0, w, h);
      if (T < 4 || fade >= 1) return;
      vx.setTransform(k, 0, 0, k, 0, 0);
      vx.globalCompositeOperation = 'destination-out';
      vx.lineCap = 'round'; vx.lineJoin = 'round';
      // 树干：沿真实曲线以柔边径向印章由下向上逐段擦亮（无阶梯硬边）
      const stampPath = (pl, maxD, radiusAt, alpha) => {
        if (maxD <= 0) return;
        vx.globalAlpha = alpha;
        let d = 0;
        while (d <= maxD) {
          const pt = at(pl, d);
          const r = radiusAt(pt[2], d / (pl.len || 1));
          vx.drawImage(SOFT, pt[0] - r, pt[1] - r, r * 2, r * 2);
          d += Math.max(8, r * .36);
        }
      };
      const tf = clamp((T - 4) / 2) * L.trunk.len;
      stampPath(L.trunk, tf, idx => L.trunkW[Math.min(Math.floor(idx), L.trunkW.length - 1)] * 1.05, .88);
      // 树枝：从主干分流至枝梢
      for (const b of L.branches) {
        const p = clamp((T - b.t0) / 1.4);
        if (p <= 0) continue;
        stampPath(b.own, p * b.own.len, (_, u) => L.unit * lerp(1.9, 1.3, u), .82);
      }
      // 树冠：星尘抵达处逐层点亮（保留空隙）
      for (const d of dust) {
        if (d.arr < 0 || d.hx == null) continue;
        const u = clamp((T - d.arr) / 1.1);
        const r = d.revealR * easeOut(u);
        vx.globalAlpha = .8; vx.drawImage(SOFT, d.hx - r, d.hy - r, r * 2, r * 2);
      }
      vx.globalAlpha = 1; vx.globalCompositeOperation = 'source-over';
    }

    function introFrame(T, dt) {
      const L = st.lay, ctx = gx;
      const day = st.theme === 'day';
      // 等待点击：漂浮冰晶雪花
      if (st.mode === 'await') {
        const bob = Math.sin(st.now / 900) * 5;
        drawFlake(ctx, [L.flake[0], L.flake[1] + bob], L.flakeR, st.now / 9000, .95, 0);
        // 雪花臂上细碎闪光
        ctx.globalCompositeOperation = 'lighter';
        const pts = flakePoints([L.flake[0], L.flake[1] + bob], L.flakeR);
        for (let i = 0; i < pts.length; i += 7) {
          const a = Math.pow(Math.max(0, Math.sin(st.now / 600 + i * 1.7)), 8);
          if (a < .05) continue;
          ctx.globalAlpha = a * .9; ctx.fillStyle = COLORS[i % 3]; ctx.fillRect(pts[i][0] - .7, pts[i][1] - .7, 1.4, 1.4);
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        return;
      }
      // 0–1.2s 雪花碎裂
      if (T < 1.4) drawFlake(ctx, L.flake, L.flakeR * (1 + T * .15), st.now / 9000, clamp(1 - T / 1.2), clamp(T / .8));
      const vShrink = T < 2 ? 1 : T < 4.4 ? 1 - .82 * easeInOut((T - 2) / 2.4) : .18;
      const pull = clamp((T - .8) / 1.6) * 2.4;
      ctx.globalCompositeOperation = day ? 'source-over' : 'lighter';
      const alphaMul = day ? .75 : 1;
      for (let ci = 0; ci < 3; ci++) {
        ctx.fillStyle = COLORS[ci];
        for (const d of dust) {
          if (d.c !== ci) continue;
          d.px = d.x; d.py = d.y;
          const fr = front(d.r.segs, T) - d.lag;
          let a = 1, sz = d.s;
          if (fr <= 0 || T < 4) {
            // 0–4s 星尘漩涡：横向低矮旋转
            d.vx *= Math.pow(.25, dt); d.vy *= Math.pow(.25, dt);
            d.th += d.w * dt * (T < 2 ? .8 : 1.6);
            const R = d.R * vShrink;
            const tx = L.vortex[0] + Math.cos(d.th) * R, ty = L.vortex[1] + Math.sin(d.th) * R * .2 + d.hgt * vShrink - (T > 3.4 ? (T - 3.4) * 40 : 0);
            const yLim = T > 3.4 ? Math.max(L.root[1], ty) : ty;
            d.x += d.vx * dt + (tx - d.x) * Math.min(1, pull * dt);
            d.y += d.vy * dt + (yLim - d.y) * Math.min(1, pull * dt);
            const z = (Math.sin(d.th) + 1) / 2;        // 前后层次
            a = .35 + .65 * z; sz = d.s * (.7 + .5 * z);
          } else if (fr < d.endD) {
            // 沿真实树干 / 树枝流动
            const p = at(d.r.route, fr);
            const sway = Math.sin(st.now / 300 + d.th) * (L.unit * .35);
            d.x = lerp(d.x, p[0] + sway, Math.min(1, dt * 14)); d.y = lerp(d.y, p[1], Math.min(1, dt * 14));
            a = .9;
          } else {
            if (d.arr < 0) d.arr = T;
            const p = at(d.r.route, d.endD);
            if (d.hx == null) { d.x = p[0]; d.y = p[1]; a = clamp(1 - (T - d.arr) / 2.5) * .8 + .1; }
            else {
              // 枝梢向外散开、放慢、聚合到霜花树冠
              const u = easeOut(clamp((T - d.arr) / 1.2));
              d.x = lerp(p[0], d.hx, u); d.y = lerp(p[1], d.hy, u);
              a = (.5 + .5 * Math.sin(st.now / 380 + d.th)) * (1 - clamp((T - 9) / 1.6) * .7);
            }
          }
          ctx.globalAlpha = clamp(a * alphaMul);
          const tail = Math.hypot(d.x - d.px, d.y - d.py);
          if (tail > 2.2 && tail < 60) {
            ctx.strokeStyle = COLORS[ci]; ctx.lineWidth = sz * .7; ctx.globalAlpha = clamp(a * .45 * alphaMul);
            ctx.beginPath(); ctx.moveTo(d.px, d.py); ctx.lineTo(d.x, d.y); ctx.stroke();
            ctx.globalAlpha = clamp(a * alphaMul);
          }
          ctx.fillRect(d.x - sz / 2, d.y - sz / 2, sz, sz);
          if (d.cross) { ctx.fillRect(d.x - sz * 2, d.y - .3, sz * 4, .6); ctx.fillRect(d.x - .3, d.y - sz * 2, .6, sz * 4); }
        }
      }
      // 吱吱星 / 菜菜星：1.6–8s
      for (const s of stars) {
        if (T < 1.6 || T > 8.6) { s.trail.length = 0; continue; }
        let x, y;
        const R = (s.dir > 0 ? .2 : .16) * L.dw * (L.mobile ? 1.3 : 1);
        if (T < 4) {
          const th = s.ph + s.dir * (T - 1.6) * 2.6;
          const ox = L.vortex[0] + Math.cos(th) * R * vShrink, oy = L.vortex[1] + Math.sin(th) * R * .28 * vShrink - 10;
          const u = easeOut(clamp((T - 1.6) / 1.1));
          x = lerp(s.from[0], ox, u); y = lerp(s.from[1], oy, u);
          if (T > 3.5) { const v = easeInOut((T - 3.5) / .5); x = lerp(x, L.root[0], v); y = lerp(y, L.root[1], v); }
        } else if (T < 6) {
          const p = at(L.trunk, easeInOut((T - 4) / 2) * L.trunk.len);
          const tw = L.trunkW[Math.min(L.trunkW.length - 1, Math.floor(p[2]))] * .55;
          x = p[0] + Math.sin(T * 7 + s.ph) * tw; y = p[1];
        } else {
          const r = L.routes[s.ri].route;
          const p0 = nearest(r, at(L.trunk, L.trunk.len)[0], at(L.trunk, L.trunk.len)[1]).d;
          const p = at(r, lerp(Math.min(p0, r.len * .5), r.len, easeInOut(clamp((T - 6) / 1.8))));
          x = p[0]; y = p[1];
        }
        s.trail.push([x, y]); if (s.trail.length > 34) s.trail.shift();
        const fade = T > 7.8 ? clamp(1 - (T - 7.8) / .8) : clamp((T - 1.6) / .4);
        drawStar(ctx, s, x, y, fade);
        if (T > 7.8 && !s.burst) { s.burst = true; scatter(x, y, 26, 30); }
      }
      if (T < 1) stars.forEach(s => { s.burst = false; });
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    function drawStar(ctx, s, x, y, fade) {
      const [r, g, b] = s.col, tr = s.trail;
      ctx.globalCompositeOperation = st.theme === 'day' ? 'source-over' : 'lighter';
      ctx.lineCap = 'round';
      for (let i = 1; i < tr.length; i++) {
        const u = i / tr.length;
        ctx.strokeStyle = `rgba(${r},${g},${b},${(u * u * .55 * fade).toFixed(3)})`;
        ctx.lineWidth = .6 + u * 1.6;
        ctx.beginPath(); ctx.moveTo(tr[i - 1][0], tr[i - 1][1]); ctx.lineTo(tr[i][0], tr[i][1]); ctx.stroke();
      }
      ctx.globalAlpha = .35 * fade; ctx.drawImage(SOFT, x - 9, y - 9, 18, 18);
      ctx.globalAlpha = fade; ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x - 6, y - .5, 12, 1); ctx.fillRect(x - .5, y - 6, 1, 12);
      ctx.fillStyle = '#fff'; ctx.fillRect(x - 1.2, y - 1.2, 2.4, 2.4);
      ctx.globalAlpha = 1;
    }

    /* ---------- 日常待机帧 ---------- */
    function idleFrame(dt, boost = 1) {
      const L = st.lay, ctx = gx, now = st.now / 1000, day = st.theme === 'day';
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
          if (g.cross && !day) { ctx.globalAlpha = a * .7; ctx.fillRect(g.x - sz * 2.2, g.y - .25, sz * 4.4, .5); ctx.fillRect(g.x - .25, g.y - sz * 2.2, .5, sz * 4.4); }
        }
      }
      // 树枝：偶发细流光，从树根流向枝梢
      for (let i = comets.length - 1; i >= 0; i--) {
        const c = comets[i]; c.t += dt / c.dur;
        if (c.t >= 1.15) { const e = at(c.r, c.r.len); scatter(e[0], e[1], 9, 18); comets.splice(i, 1); continue; }
        ctx.fillStyle = COLORS[1];
        for (let j = 0; j < c.n; j++) {
          const u = easeInOut(clamp(c.t - j * .012));
          if (u <= 0) continue;
          const p = at(c.r, u * c.r.len);
          const jx = Math.sin(st.now / 140 + j * 1.3 + c.jit) * L.unit * .25;
          const a = (1 - j / c.n) * (day ? .5 : .85) * c.bright * clamp((1.15 - c.t) / .2);
          ctx.globalAlpha = clamp(a); const sz = (1.5 - j / c.n) * (L.mobile ? .9 : 1.1);
          ctx.fillRect(p[0] + jx - sz / 2, p[1] - sz / 2, sz, sz);
        }
      }
      // 海面倒影：随波纹轻微变化
      const ri = day ? .35 : 1;
      for (const r of ripples) {
        r.life += dt; if (r.life > r.max) Object.assign(r, newRipple(false));
        const env = Math.sin(clamp(r.life / r.max) * Math.PI);
        const a = env * (.06 + .14 * (.5 + .5 * Math.sin(now * r.sp + r.ph + r.y * .05))) * ri * (st.mode === 'intro' ? clamp((st.T - 8) / 2) : 1);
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
        if (!w.burst) { w.burst = true; scatter(w.trail[w.trail.length - 1][0], w.trail[w.trail.length - 1][1], 46, 46); }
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
      // 0–3s 全树由下至上点亮
      if (!ny.lit) { ny.lit = true; L.routes.forEach((_, i) => { launchComet(i, { dur: 2.6, n: 22, bright: 1.4 }); setTimeout(() => ny && launchComet(i, { dur: 2.4, n: 18, bright: 1.2 }), 900); }); }
      // 2–11s 星尘升空
      if (t > 1.8 && t < 11) {
        ny.acc += dt * 90 * k;
        while (ny.acc > 1) {
          ny.acc--; const c = L.canopy[(Math.random() * L.canopy.length) | 0];
          motes.push({ kind: 'rise', x: c.x, y: c.y, vx: rnd(-6, 6), vy: rnd(-55, -20), t: 0, dur: rnd(2.2, 3.6), c: (Math.random() * 3) | 0, s: rnd(.6, 1.4) });
        }
      }
      // 2–13s 极光（丝绸状曲面光带，无竖条接缝）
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
      // 3–13s 烟花（银白 / 冰蓝 / 淡紫 / 淡粉）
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

    /* ---------- 雪（独立图层） ---------- */
    function snowFrame(dt) {
      sx.clearRect(0, 0, st.W, st.H);
      const day = st.theme === 'day';
      sx.fillStyle = day ? 'rgba(255,255,255,1)' : 'rgba(236,242,255,1)';
      for (const f of flakes) {
        f.y += f.v * dt; f.ph += dt * .8;
        if (f.y > st.H + 6) Object.assign(f, newFlake(false));
        sx.globalAlpha = f.a * (day ? .9 : .8);
        sx.beginPath(); sx.arc(f.x + Math.sin(f.ph) * f.sw, f.y, f.r, 0, TAU); sx.fill();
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
          st.T += dt;
          veilFrame(st.T);
          if (st.T > 8 && !st.tagsShown) { st.tagsShown = true; revealTags(); }
          if (st.T > 9.2 && !st.uiShown) { st.uiShown = true; opts.onUi && opts.onUi(); }
          if (st.T > 8.6) idleFrame(dt, clamp((st.T - 8.6) / 1.8));
          if (st.T > 10.6) finishIntro();
        }
        if (st.mode !== 'idle') introFrame(st.T, dt);
      } else {
        idleFrame(dt, ny ? 1 + clamp(ny.t / 2) * .8 : 1);
        nextComet -= dt;
        if (nextComet <= 0 && !ny) { nextComet = st.theme === 'day' ? rnd(7, 12) : rnd(3.5, 7); launchComet((Math.random() * st.lay.routes.length) | 0); }
        if (ny) newYearFrame(dt);
      }
      motesFrame(dt);
      wishFrame(dt);
      snowFrame(dt);
      // 自动降级：持续掉帧时减半粒子
      const cost = performance.now() - t0;
      st.frameCost.push(cost); if (st.frameCost.length > 90) st.frameCost.shift();
      if (!st.autoLow && !st.lowPerf && st.frameCost.length === 90 && st.frameCost.reduce((a, b) => a + b, 0) / 90 > 14) {
        st.autoLow = true; buildIdle(); opts.onPerf && opts.onPerf('auto-low');
      }
      st.raf = requestAnimationFrame(frame);
    }
    function start() { if (st.motion && !st.raf && !document.hidden) { st.last = 0; st.raf = requestAnimationFrame(frame); } }
    function stop() { if (st.raf) cancelAnimationFrame(st.raf); st.raf = 0; gx.clearRect(0, 0, st.W, st.H); sx.clearRect(0, 0, st.W, st.H); }
    function finishIntro() {
      st.mode = 'idle'; dust = []; stars = [];
      veil.classList.remove('on'); revealTags();
      if (!st.uiShown) { st.uiShown = true; opts.onUi && opts.onUi(); }
      opts.onState && opts.onState('idle');
      opts.onIntroDone && opts.onIntroDone();
    }

    const api = {
      /** 显示开场等待画面（冰晶雪花 + 「拆开冬日礼物」） */
      prepareIntro() {
        if (!st.motion) { finishIntro(); return false; }
        ny = null; wishStar = null; motes = []; comets = [];
        st.mode = 'await'; st.T = 0; st.tagsShown = false; st.uiShown = false;
        renderTags(true); veil.classList.add('on'); veilFrame(0);
        opts.onState && opts.onState('await'); start(); return true;
      },
      /** 点击「拆开冬日礼物」后开始 10 秒演出 */
      playIntro() {
        if (st.mode !== 'await' && !api.prepareIntro()) return;
        setupIntro(); st.mode = 'intro'; st.T = 0; opts.onState && opts.onState('intro'); start();
      },
      skipIntro() { if (st.mode === 'await' || st.mode === 'intro') finishIntro(); },
      setTheme(t) { st.theme = t; const bgUrl = (st.artUrls && st.artUrls[st.layout] && st.artUrls[st.layout][t]) || ART[st.layout][t]; art.style.backgroundImage = bgUrl ? `url("${bgUrl}")` : ""; root.dataset.theme = t; if (st.mode === 'await') veilFrame(0); },
      setArtUrls(urls) { st.artUrls = urls || null; api.setTheme(st.theme); },
      setTagArt(url) { const next = url || ""; if (next !== st.customTagUrl) { st.customTagUrl = next; renderTags(st.mode === 'await' || (st.mode === 'intro' && !st.tagsShown)); } },
      setMotion(on) {
        st.motion = !!on && !reduce; root.dataset.motion = st.motion ? 'on' : 'off';
        if (!st.motion) { if (st.mode !== 'idle') finishIntro(); ny = null; wishStar = null; motes = []; stop(); } else start();
      },
      setLowPerf(on) { st.lowPerf = !!on; st.autoLow = false; layout(); },
      setWishes(list) { st.wishes = (list || []).filter(w => w && w.message).slice(0, 11); renderTags(false); },
      /** 许愿成功：星光从按钮附近飞出 → 绕树冠 → 散成微粒（不生成公开愿签） */
      sendWish(fromEl, done) {
        const r = fromEl.getBoundingClientRect(), rr = root.getBoundingClientRect();
        if (!st.motion) { done && done(); return; }
        wishStar = { col: STAR_ZHI, x0: r.left - rr.left + r.width / 2, y0: r.top - rr.top, t: 0, trail: [], done };
        start();
      },
      /** 审核通过：在对应树枝上由星光凝聚为公开愿签 */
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
      /** 跨年零点：全树点亮、星尘升空、极光与烟花（约 15 秒，结束回到日常） */
      newYear() {
        if (!st.motion) return;
        if (st.mode !== 'idle') finishIntro();
        ny = { t: 0, acc: 0, fw: .2, lit: false }; st.mode = 'newyear'; opts.onState && opts.onState('newyear'); start();
      },
      get state() { return { mode: st.mode, layout: st.layout, theme: st.theme, motion: st.motion, lowPerf: st.lowPerf || st.autoLow, wishes: st.wishes.length, T: st.T }; },
      relayout: layout,
      destroy() { stop(); removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onVis); root.innerHTML = ''; },
    };
    // 'newyear' 模式下也要跑日常帧
    const _idle = idleFrame;
    let rz = 0;
    function onResize() { clearTimeout(rz); rz = setTimeout(() => { const was = st.layout; layout(); if (was !== st.layout) renderTags(false); }, 120); }
    function onVis() { if (document.hidden) { if (st.raf) cancelAnimationFrame(st.raf); st.raf = 0; } else start(); }
    addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVis);
    root.dataset.theme = st.theme; root.dataset.motion = st.motion ? 'on' : 'off';
    layout();
    api.setWishes(opts.wishes || []);
    if (st.motion) start();
    void _idle;
    return api;
  }
  window.BuzhiTreeFX = { create };
})();
