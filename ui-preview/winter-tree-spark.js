/* 粒子星愿：可选的光点圣诞树模式。叠加在已确认的彩绘星愿之树之上，随时可关闭回到原画面。
   - 仅展示已审核通过的匿名心愿文字（来自 winter-tree.js 传入）
   - 减少动态效果 / 动效关 / 页面隐藏时停止；手机降低粒子数 */
(() => {
  'use strict';
  const body = document.body;
  const btn = document.getElementById('wt-spark');
  if (!btn) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas');
  canvas.id = 'tree-spark';
  canvas.setAttribute('aria-hidden', 'true');
  document.getElementById('tree-world').insertBefore(canvas, document.querySelector('.tree-nav'));
  const ctx = canvas.getContext('2d');
  const KEY = 'buzhi-tree-spark';
  const PAL = [[170, 215, 255], [255, 255, 245], [214, 190, 255], [255, 205, 225]];
  let on = false, raf = 0, W = 0, H = 0, dpr = 1, parts = [], snow = [], wishes = [];
  let rot = 0, last = 0, wishIdx = 0, phase = 'tree', phaseAt = 0, burstAt = -9999, tgt = null;

  const mobile = () => innerWidth < 760;
  function build() {
    const n = mobile() ? 520 : 1100;
    parts = [];
    for (let i = 0; i < n; i++) {
      const u = i / n;                       // 0 顶 → 1 底
      const y = -1 + u * 2;                  // -1..1 (上到下)
      const r = (0.06 + 0.94 * u) * (0.9 + Math.random() * 0.2);
      const a = u * 38 + Math.random() * 0.4; // 螺旋
      parts.push({ y, r, a, c: PAL[(Math.random() * PAL.length) | 0], s: 0.6 + Math.random() * 1.3, tw: Math.random() * 6.28, hx: 0, hy: 0, to: -1 });
    }
    snow = Array.from({ length: mobile() ? 30 : 60 }, () => ({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() * 1.6, v: 0.02 + Math.random() * 0.05 }));
  }
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
  }
  function geom() {
    const th = Math.min(H * (mobile() ? 0.5 : 0.64), 640);
    return { cx: W / 2, cy: H * (mobile() ? 0.58 : 0.53), th, rad: Math.min(th * 0.36, W * 0.4) };
  }
  // 把心愿文字采样成屏幕坐标点
  function sampleText(text) {
    const g = geom();
    const size = Math.min(W * (mobile() ? 0.09 : 0.045), 54);
    const maxW = W * (mobile() ? 0.84 : 0.56);
    const chars = Array.from(text);
    const per = Math.max(4, Math.floor(maxW / size));
    const lines = [];
    for (let i = 0; i < chars.length; i += per) lines.push(chars.slice(i, i + per).join(''));
    const lh = size * 1.25, cw = Math.ceil(maxW + size), ch = Math.ceil(lh * lines.length + size);
    const o = document.createElement('canvas'); o.width = cw; o.height = ch;
    const c = o.getContext('2d');
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `700 ${size}px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif`;
    lines.forEach((l, i) => c.fillText(l, cw / 2, size / 2 + lh * i + lh / 2 - size / 2 + size * 0.1));
    const d = c.getImageData(0, 0, cw, ch).data, pts = [], step = Math.max(2, Math.round(size / 14));
    for (let y = 0; y < ch; y += step) for (let x = 0; x < cw; x += step) if (d[(y * cw + x) * 4 + 3] > 120) pts.push([x - cw / 2, y - ch / 2]);
    const ox = g.cx, oy = g.cy - g.th * 0.04;
    return pts.map(p => [ox + p[0], oy + p[1]]);
  }
  function project(p, g) {
    const t = (p.y + 1) / 2;
    const ang = p.a + rot;
    const x3 = Math.cos(ang) * p.r * g.rad, z3 = Math.sin(ang) * p.r * g.rad;
    const persp = 1 / (1 - z3 / (g.rad * 5));
    return { x: g.cx + x3 * persp, y: g.cy + p.y * g.th * 0.5 * persp + 0, z: z3, k: persp, t };
  }
  function frame(now) {
    raf = 0;
    if (!on || document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    rot += dt * 0.35;
    ctx.clearRect(0, 0, W, H);
    const g = geom();
    // 阶段机：树 → 文字 → 树
    const wl = wishes.length;
    if (phase === 'tree' && wl && now - phaseAt > 5200) {
      const pts = sampleText(wishes[wishIdx++ % wl]);
      if (pts.length) {
        const idx = parts.map((_, i) => i).sort(() => Math.random() - 0.5);
        tgt = pts.length;
        parts.forEach(p => { p.to = -1; });
        const use = Math.min(pts.length, parts.length);
        for (let i = 0; i < use; i++) { const p = parts[idx[i]]; const q = pts[(i * (pts.length / use)) | 0]; p.to = 1; p.tx = q[0]; p.ty = q[1]; }
        phase = 'text'; phaseAt = now;
      } else phaseAt = now;
    } else if (phase === 'text' && now - phaseAt > 3800) {
      phase = 'tree'; phaseAt = now;
      parts.forEach(p => { p.to = -1; });
    }
    const bur = Math.max(0, 1 - (now - burstAt) / 1600);
    ctx.globalCompositeOperation = 'lighter';
    // 底座光晕
    const gr = ctx.createRadialGradient(g.cx, g.cy + g.th * 0.5, 4, g.cx, g.cy + g.th * 0.5, g.rad * 1.3);
    gr.addColorStop(0, 'rgba(170,215,255,.28)'); gr.addColorStop(1, 'rgba(170,215,255,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, g.cy + g.th * 0.2, W, g.th);
    const sorted = parts.map(p => [p, project(p, g)]).sort((a, b) => a[1].z - b[1].z);
    for (const [p, q] of sorted) {
      let x = q.x, y = q.y;
      // 文字目标 / 回树的缓动
      if (p.to === 1) { p.hx += (p.tx - p.hx) * Math.min(1, dt * 5); p.hy += (p.ty - p.hy) * Math.min(1, dt * 5); x = p.hx || p.tx; y = p.hy || p.ty; if (!p.hx) { p.hx = q.x; p.hy = q.y; } }
      else if (p.hx) { p.hx += (q.x - p.hx) * Math.min(1, dt * 4); p.hy += (q.y - p.hy) * Math.min(1, dt * 4); x = p.hx; y = p.hy; if (Math.abs(p.hx - q.x) + Math.abs(p.hy - q.y) < 1.5) p.hx = 0; }
      const tw = 0.55 + 0.45 * Math.sin(now / 420 + p.tw);
      const depth = 0.55 + 0.45 * ((q.z / g.rad + 1) / 2);
      const al = Math.min(1, (0.35 + 0.65 * tw) * depth + bur * 0.4);
      const sz = p.s * q.k * (1 + bur * 0.8) * (p.to === 1 ? 1.1 : 1);
      ctx.fillStyle = `rgba(${p.c[0]},${p.c[1]},${p.c[2]},${al})`;
      ctx.beginPath(); ctx.arc(x, y, sz * 1.6, 0, 6.283); ctx.fill();
      if (sz > 1.6) { ctx.fillStyle = `rgba(255,255,255,${al * 0.9})`; ctx.beginPath(); ctx.arc(x, y, sz * 0.6, 0, 6.283); ctx.fill(); }
    }
    // 树顶星
    const sx = g.cx, sy = g.cy - g.th * 0.5 - 8, pul = 1 + 0.15 * Math.sin(now / 300) + bur * 0.6;
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 34 * pul);
    sg.addColorStop(0, 'rgba(255,250,225,.95)'); sg.addColorStop(0.3, 'rgba(255,230,180,.4)'); sg.addColorStop(1, 'rgba(255,230,180,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 34 * pul, 0, 6.283); ctx.fill();
    // 雪
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (const s of snow) {
      s.y = (s.y + s.v * dt) % 1;
      ctx.beginPath(); ctx.arc(s.x * W + Math.sin(now / 2200 + s.y * 9) * 6, s.y * H, s.s, 0, 6.283); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    raf = requestAnimationFrame(frame);
  }
  function start() { if (on && !raf && !document.hidden && body.dataset.motion !== 'off') { last = performance.now(); phaseAt = last; raf = requestAnimationFrame(frame); } }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; ctx.clearRect(0, 0, W, H); }
  function set(v) {
    on = v;
    body.classList.toggle('spark-on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = mobile() ? '✦' : (on ? '✦ 返回彩绘' : '✦ 粒子星愿');
    btn.setAttribute('aria-label', on ? '返回彩绘星愿树' : '切换粒子星愿模式');
    btn.classList.toggle('is-on', on);
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {}
    if (on) { resize(); start(); } else stop();
  }
  btn.onclick = () => set(!on);
  addEventListener('resize', () => { btn.textContent = mobile() ? '✦' : (on ? '✦ 返回彩绘' : '✦ 粒子星愿'); if (on) { resize(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  new MutationObserver(() => { if (body.dataset.motion === 'off') stop(); else start(); }).observe(body, { attributes: true, attributeFilter: ['data-motion'] });

  window.WTSpark = {
    setWishes(list) { wishes = (list || []).map(s => String(s || '').trim().slice(0, 40)).filter(Boolean); },
    burst() { burstAt = performance.now(); start(); },
    get on() { return on; },
    set
  };
  btn.textContent = mobile() ? '✦' : '✦ 粒子星愿';
  if (reduce) { btn.hidden = true; return; }
  try { if (localStorage.getItem(KEY) === '1') set(true); } catch {}
  if (/[?&]spark=1\b/.test(location.search)) set(true);
})();
