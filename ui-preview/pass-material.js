(() => {
  'use strict';

  const W = 1672;
  const H = 941;
  const TAU = Math.PI * 2;
  const SEAM = Math.round(H * 0.89);
  const MARGIN = 12;
  const TOOTH = 10;
  const TEETH = 27;

  const DEFAULT_SOURCES = {
    dailyCover: '/assets/passport-3d/daily-cover.webp',
    dailyInfo: '/assets/passport-3d/daily-info.webp',
    winterCover: '/assets/passport-3d/winter-cover.webp',
    winterInfo: '/assets/passport-3d/winter-info.webp',
  };

  let cachedMaskCanvas = null;
  let cachedMaskURL = '';
  let cachedTexture = null;

  function createCanvas() {
    return Object.assign(document.createElement('canvas'), { width: W, height: H });
  }

  function cutShape(ctx) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    // Half-round ticket teeth run vertically on both short sides. Top and bottom remain straight.
    for (let i = 0; i < TEETH; i++) {
      const y = MARGIN + (H - 2 * MARGIN) * (i + 0.5) / TEETH;
      if (Math.abs(y - SEAM) < TOOTH + 16 + 4) continue;
      for (const x of [MARGIN, W - MARGIN]) {
        ctx.beginPath();
        ctx.arc(x, y, TOOTH, 0, TAU);
        ctx.fill();
      }
    }
    for (const x of [MARGIN, W - MARGIN]) {
      ctx.beginPath();
      ctx.arc(x, SEAM, 16, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function getMask() {
    if (!cachedMaskCanvas) {
      cachedMaskCanvas = createCanvas();
      const mctx = cachedMaskCanvas.getContext('2d');
      mctx.fillStyle = '#fff';
      mctx.fillRect(MARGIN, MARGIN, W - 2 * MARGIN, H - 2 * MARGIN);
      cutShape(mctx);
      cachedMaskURL = cachedMaskCanvas.toDataURL();
    }
    return { canvas: cachedMaskCanvas, url: cachedMaskURL };
  }

  function getTexture() {
    if (cachedTexture) return cachedTexture;
    let seed = 201226;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const noiseGrid = (cell) => {
      const cols = Math.ceil(W / cell) + 1;
      const rows = Math.ceil(H / cell) + 1;
      return { cols, cell, data: Float32Array.from({ length: cols * rows }, () => rand() * 2 - 1) };
    };
    const sample = (g, x, y) => {
      const u = Math.max(0, Math.min(W - 1, x)) / g.cell;
      const v = Math.max(0, Math.min(H - 1, y)) / g.cell;
      const i = Math.floor(u), j = Math.floor(v);
      const a = u - i, b = v - j;
      const s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
      const p = j * g.cols + i;
      return (g.data[p] * (1 - s) + g.data[p + 1] * s) * (1 - t) +
        (g.data[p + g.cols] * (1 - s) + g.data[p + g.cols + 1] * s) * t;
    };

    const c = createCanvas();
    const ctx = c.getContext('2d');
    const im = ctx.createImageData(W, H);
    const d = im.data;
    const g1 = noiseGrid(7), g2 = noiseGrid(23), g3 = noiseGrid(3);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        // Cold-pressed cotton: irregular coarse pits + fine directional relief
        const height = sample(g1, x, y) * 0.6 + sample(g2, x, y) * 0.45 + sample(g3, x, y) * 0.26;
        const slope = sample(g1, x + 1, y + 1) - sample(g1, x - 1, y - 1);
        const shade = Math.max(-1, Math.min(1, height * 0.42 + slope * 1.8 + (rand() - 0.5) * 0.22));
        const i = (y * W + x) * 4;
        d[i] = shade > 0 ? 255 : 80;
        d[i + 1] = shade > 0 ? 255 : 83;
        d[i + 2] = shade > 0 ? 255 : 83;
        d[i + 3] = Math.abs(shade) * 36;
      }
    }
    ctx.putImageData(im, 0, 0);
    for (let i = 0; i < 2200; i++) {
      const x = rand() * W, y = rand() * H, dx = rand() * 8 + 2, dy = (rand() - 0.5) * 3;
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = i % 2 ? 'rgba(255,255,255,.18)' : 'rgba(80,83,78,.065)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + dx * 0.5, y + dy + 1, x + dx, y + dy);
      ctx.stroke();
    }
    cachedTexture = c;
    return c;
  }

  function loadImg(src) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = src;
    });
  }

  function loadImgOptional(src) {
    if (!src) return Promise.resolve(null);
    return loadImg(src).catch(() => null);
  }

  function drawFittedText(ctx, text, x, y, maxW, baseSize, minSize, color) {
    const val = String(text || '').trim();
    if (!val) return;
    ctx.save();
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    let size = baseSize;
    while (size > minSize) {
      ctx.font = `700 ${size}px "Buzhi Rounded", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`;
      if (ctx.measureText(val).width <= maxW) break;
      size -= 2;
    }
    ctx.font = `700 ${size}px "Buzhi Rounded", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`;
    ctx.fillText(val, x, y, maxW);
    ctx.restore();
  }

  function drawRealInfoOverlay(ctx, data, avatarImg, frameImg, winter) {
    const inkColor = winter ? '#5c4b7d' : '#2d5370';

    // 1. Avatar / Bound OC inside the heart frame on the left
    const cx = 352;
    const cy = 482;
    const r = 136;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.closePath();
    ctx.clip();

    if (avatarImg) {
      const iw = avatarImg.naturalWidth || avatarImg.width;
      const ih = avatarImg.naturalHeight || avatarImg.height;
      const scale = Math.max((r * 2) / iw, (r * 2) / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(avatarImg, cx - dw / 2, cy - dh / 2, dw, dh);
    } else {
      const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      grad.addColorStop(0, winter ? '#efe3fa' : '#dceeff');
      grad.addColorStop(1, winter ? '#dce4fa' : '#e6f4f8');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      const ch = Array.from(data.nickname || '岛')[0] || '岛';
      ctx.fillStyle = winter ? '#6e5c94' : '#3d6b8e';
      ctx.font = '700 112px "Buzhi Rounded", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch, cx, cy + 4);
    }
    ctx.restore();

    // Subtle rim or equipped avatar frame
    if (frameImg) {
      const fSize = r * 2.58;
      ctx.drawImage(frameImg, cx - fSize / 2, cy - fSize / 2, fSize, fSize);
    } else {
      ctx.save();
      ctx.strokeStyle = winter ? 'rgba(155, 134, 194, 0.45)' : 'rgba(128, 174, 206, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Five real authorized fields aligned directly above the 5 dotted lines
    // Measured dotted-line Y coordinates on 1672x941: [318, 394, 470, 547, 622]
    const xStart = 995;
    const maxW = 485;
    drawFittedText(ctx, data.nickname || '', xStart, 309, maxW, 38, 24, inkColor);
    drawFittedText(ctx, data.id || '', xStart, 385, maxW, 30, 20, inkColor);
    drawFittedText(ctx, data.occupation || '', xStart, 461, maxW, 34, 22, inkColor);
    drawFittedText(ctx, data.birthday || '', xStart, 538, maxW, 34, 22, inkColor);
    drawFittedText(ctx, data.joinedAt || '', xStart, 613, maxW, 34, 22, inkColor);
  }

  function paintCard(img, texture, maskCanvas, winter, isInfo, data, avatarImg, frameImg) {
    const c = createCanvas();
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fcf9ef';
    ctx.fillRect(MARGIN, MARGIN, W - 2 * MARGIN, H - 2 * MARGIN);
    ctx.drawImage(img, MARGIN, MARGIN, W - 2 * MARGIN, H - 2 * MARGIN);

    if (isInfo && data) {
      drawRealInfoOverlay(ctx, data, avatarImg, frameImg, winter);
    }

    // Apply cold-pressed cotton paper texture over art + printed ink
    ctx.drawImage(texture, 0, 0);

    // Perforated horizontal tear line at 89% height aligned to side notches
    ctx.save();
    ctx.strokeStyle = winter ? '#8a779683' : '#648c9988';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([9, 8]);
    ctx.beginPath();
    ctx.moveTo(MARGIN + 16, SEAM + 0.5);
    ctx.lineTo(W - MARGIN - 16, SEAM + 0.5);
    ctx.stroke();
    ctx.strokeStyle = '#ffffffb0';
    ctx.beginPath();
    ctx.moveTo(MARGIN + 16, SEAM + 2.2);
    ctx.lineTo(W - MARGIN - 16, SEAM + 2.2);
    ctx.stroke();
    ctx.restore();

    // Cut scalloped ticket teeth mask
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(maskCanvas, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    return c;
  }

  async function resolveSources() {
    const out = { ...DEFAULT_SOURCES };
    try {
      const r = await fetch('/api/assets-manifest', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!r.ok) return out;
      const obj = await r.json();
      const m = obj.data || obj;
      const a = m.assets || {}, v = m.versions || {};
      const pick = (slot, fb) => (a[slot] ? `/assets/${slot}?v=${v[slot] || 1}` : fb);
      out.dailyCover = pick('decor/passport-daily-cover.webp', out.dailyCover);
      out.dailyInfo = pick('decor/passport-daily-info.webp', out.dailyInfo);
      out.winterCover = pick('decor/passport-winter-cover.webp', out.winterCover);
      out.winterInfo = pick('decor/passport-winter-info.webp', out.winterInfo);
    } catch {}
    return out;
  }

  async function resolveWinterAccess(explicitFlag) {
    if (typeof explicitFlag === 'boolean') return explicitFlag;
    try {
      const r = await fetch('/api/winter/festival', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!r.ok) return true;
      const f = await r.json();
      return Boolean(f.active || f.pearl);
    } catch {
      return true;
    }
  }

  function mount(container, data = {}) {
    if (!container) return null;

    container.innerHTML = `
      <section class="bzi-paper-pass" aria-label="不吱岛正式 3D 纸质通行证">
        <div class="bzi-pp-top">
          <span class="bzi-pp-brand">BUZHI ISLAND · 实体纸卡</span>
          <button type="button" class="bzi-pp-motion" data-pp="motion" aria-pressed="true">动效 · 开</button>
        </div>
        <div class="bzi-pp-stage" data-pp="stage" tabindex="0" aria-label="环形通行证卡组，左右滑动或方向键切换">
          <div class="bzi-pp-ring" data-pp="ring"></div>
          <div class="bzi-pp-loading" data-pp="loading">正在印制纸质通行证…</div>
        </div>
        <div class="bzi-pp-controls">
          <div class="bzi-pp-caption">
            <button type="button" class="bzi-pp-arrow" data-pp="prev" aria-label="上一张">‹</button>
            <h3 data-pp="caption" aria-live="polite">海风常驻 · 资料面</h3>
            <button type="button" class="bzi-pp-arrow" data-pp="next" aria-label="下一张">›</button>
          </div>
          <div class="bzi-pp-dots" data-pp="dots" aria-label="选择卡面"></div>
          <div class="bzi-pp-tabs">
            <button type="button" class="bzi-pp-pill" data-pp="daily">海风常驻</button>
            <button type="button" class="bzi-pp-pill" data-pp="winter">雪莓初冬</button>
            <button type="button" class="bzi-pp-pill" data-pp="flip">翻到封面 ↻</button>
          </div>
          <p class="bzi-pp-tip">左右拨动查看卡面 · 移动鼠标感受纸卡厚度 · 仅展示真实已授权资料</p>
        </div>
      </section>
    `;

    const root = container.querySelector('.bzi-paper-pass');
    const q = (k) => root.querySelector(`[data-pp="${k}"]`);
    const stage = q('stage');
    const ring = q('ring');
    const loading = q('loading');
    const captionEl = q('caption');
    const dotsEl = q('dots');
    const dailyBtn = q('daily');
    const winterBtn = q('winter');
    const flipBtn = q('flip');
    const motionBtn = q('motion');

    let cards = [];
    let canvases = [];
    let cardDefs = [];
    let active = 1; // Start on info face so real resident data is immediately visible
    let position = 1;
    let drag = null;
    let tiltX = 0;
    let tiltY = 0;
    let motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    let disposed = false;

    const count = () => Math.max(1, cards.length);
    const wrapped = (n) => {
      const len = count();
      const half = len / 2;
      return ((n + half) % len + len) % len - half;
    };

    function renderRing(pos = position) {
      if (!cards.length) return;
      const small = stage.clientWidth < 620;
      const spread = stage.clientWidth * (small ? 0.42 : 0.40);
      const stepAngle = TAU / cards.length;
      cards.forEach((card, i) => {
        const offset = wrapped(i - pos);
        const angle = offset * stepAngle;
        const s = Math.sin(angle);
        const c = Math.cos(angle);
        const x = s * spread;
        const z = (c - 1) * (small ? 260 : 420);
        const ry = s * 54;
        const scale = 1 - (1 - c) * 0.12;
        const focus = Math.max(0, 1 - Math.abs(offset));
        card.style.transform = `translate(-50%,-50%) translate3d(${x}px,${(1 - c) * 10}px,${z}px) rotateY(${ry + tiltY * focus}deg) rotateX(${-4 + tiltX * focus}deg) rotateZ(${s * 3.5 - focus * 1.1}deg) scale(${scale})`;
        card.style.zIndex = String(Math.round((c + 1) * 100));
        const op = Math.abs(offset) > 1.45 ? Math.max(0, (2 - Math.abs(offset)) * 1.1) : 1;
        card.style.opacity = String(op);
        const sh = card.querySelector('.bzi-pp-shadow');
        if (sh) sh.style.opacity = String(focus > 0.5 ? 1 : 0);
      });
    }

    function select(n) {
      if (!cards.length) return;
      const len = cards.length;
      active = ((n % len) + len) % len;
      const offset = wrapped(active - position);
      position += offset;
      tiltX = 0;
      tiltY = 0;
      renderRing();
      const def = cardDefs[active];
      captionEl.textContent = def.name;
      const isWinter = def.theme === 'winter';
      dailyBtn.classList.toggle('active', !isWinter);
      winterBtn.classList.toggle('active', isWinter);
      dailyBtn.setAttribute('aria-pressed', String(!isWinter));
      winterBtn.setAttribute('aria-pressed', String(isWinter));
      flipBtn.textContent = def.isInfo ? '翻到封面 ↻' : '翻到资料面 ↻';
      [...dotsEl.children].forEach((d, i) => {
        d.classList.toggle('active', i === active);
        d.setAttribute('aria-current', i === active ? 'true' : 'false');
      });
    }

    function setMotion(v) {
      motion = v;
      root.classList.toggle('no-motion', !v);
      motionBtn.textContent = '动效 · ' + (v ? '开' : '关');
      motionBtn.setAttribute('aria-pressed', String(v));
      tiltX = 0;
      tiltY = 0;
      renderRing();
    }

    function resetPointer(e) {
      if (!drag || drag.id !== e.pointerId) return;
      const delta = e.clientX - drag.x;
      const base = drag.base;
      stage.classList.remove('dragging');
      drag = null;
      select(Math.round(base) + (Math.abs(delta) > 40 ? (delta < 0 ? 1 : -1) : 0));
    }

    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !cards.length) return;
      drag = { id: e.pointerId, x: e.clientX, base: position };
      stage.setPointerCapture?.(e.pointerId);
      stage.classList.add('dragging');
      tiltX = 0;
      tiltY = 0;
    });
    stage.addEventListener('pointermove', (e) => {
      if (!cards.length) return;
      if (drag && drag.id === e.pointerId) {
        position = drag.base - (e.clientX - drag.x) / Math.max(150, stage.clientWidth * 0.40);
        renderRing();
        return;
      }
      if (!motion || e.pointerType !== 'mouse') return;
      const r = stage.getBoundingClientRect();
      tiltY = ((e.clientX - r.left - r.width / 2) / r.width) * 20;
      tiltX = -((e.clientY - r.top - r.height / 2) / r.height) * 12;
      renderRing();
    });
    stage.addEventListener('pointerup', resetPointer);
    stage.addEventListener('pointercancel', () => {
      if (drag) {
        stage.classList.remove('dragging');
        drag = null;
        select(active);
      }
    });
    stage.addEventListener('pointerleave', () => {
      if (!drag) {
        tiltX = 0;
        tiltY = 0;
        renderRing();
      }
    });
    stage.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        select(active + (e.key === 'ArrowLeft' ? -1 : 1));
      }
    });

    q('prev').onclick = () => select(active - 1);
    q('next').onclick = () => select(active + 1);
    dailyBtn.onclick = () => select(active % 2);
    winterBtn.onclick = () => {
      if (cards.length >= 4) select(2 + (active % 2));
    };
    flipBtn.onclick = () => select(active ^ 1);
    motionBtn.onclick = () => setMotion(!motion);

    const onResize = () => { if (!disposed) renderRing(); };
    window.addEventListener('resize', onResize);

    const readyPromise = (async () => {
      const [sources, winterAllowed, avatarImg, frameImg] = await Promise.all([
        resolveSources(),
        resolveWinterAccess(data.winterUnlocked),
        loadImgOptional(data.avatarUrl),
        loadImgOptional(data.avatarFrameUrl),
      ]);
      if (disposed) return;

      cardDefs = [
        { name: '海风常驻 · 封面', src: sources.dailyCover, theme: 'daily', isInfo: false },
        { name: '海风常驻 · 资料面', src: sources.dailyInfo, theme: 'daily', isInfo: true },
      ];
      if (winterAllowed) {
        cardDefs.push(
          { name: '雪莓初冬 · 封面', src: sources.winterCover, theme: 'winter', isInfo: false },
          { name: '雪莓初冬 · 资料面', src: sources.winterInfo, theme: 'winter', isInfo: true },
        );
      } else {
        winterBtn.disabled = true;
        winterBtn.title = '冬日限定卡面暂未解锁';
      }

      const texture = getTexture();
      const { canvas: maskCanvas, url: maskURL } = getMask();
      const images = await Promise.all(cardDefs.map((d) => loadImg(d.src)));
      if (disposed) return;

      ring.replaceChildren();
      dotsEl.replaceChildren();
      canvases = [];

      cards = images.map((img, i) => {
        const def = cardDefs[i];
        const card = document.createElement('div');
        card.className = 'bzi-pp-card';
        card.style.setProperty('--mask', `url(${maskURL})`);

        const shadow = document.createElement('div');
        shadow.className = 'bzi-pp-shadow';
        card.append(shadow);

        const paper = document.createElement('div');
        paper.className = 'bzi-pp-paper';
        for (let j = 0; j < 6; j++) {
          const edge = document.createElement('div');
          edge.className = 'bzi-pp-edge';
          edge.style.setProperty('--edge', j % 2 ? '#e0d9c9' : '#f0e8d9');
          edge.style.transform = `translateZ(${j}px)`;
          paper.append(edge);
        }
        const canvas = paintCard(img, texture, maskCanvas, def.theme === 'winter', def.isInfo, data, avatarImg, frameImg);
        canvas.setAttribute('aria-label', def.name);
        canvases.push(canvas);
        paper.append(canvas);
        card.append(paper);
        ring.append(card);

        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'bzi-pp-dot';
        dot.setAttribute('aria-label', def.name);
        dot.onclick = () => select(i);
        dotsEl.append(dot);
        return card;
      });

      loading?.remove();
      setMotion(motion);
      // Default to Winter Info face when winter theme is active, else Daily Info face
      const startIdx = winterAllowed ? 3 : 1;
      active = startIdx;
      position = startIdx;
      select(startIdx);
      root.dataset.ready = 'true';
      if (typeof data.onReady === 'function') data.onReady(api);
    })().catch((err) => {
      if (loading) loading.textContent = '纸质卡面加载失败，请刷新重试。';
      console.error('BuzhiPaperPassport error:', err);
    });

    const api = {
      ready: readyPromise,
      getActiveCanvas: () => canvases[active] || canvases[0] || null,
      getActiveName: () => cardDefs[active]?.name || '岛民通行证',
      select,
      destroy: () => {
        disposed = true;
        window.removeEventListener('resize', onResize);
      },
    };
    return api;
  }

  window.BuzhiPaperPassport = { mount };
})();
