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
    const o=data.style || {};
    const inkColor = ({sea:'#325a86',berry:'#945679',night:'#273957',iris:'#675593'})[o.ink] || (winter ? '#5c4b7d' : '#2d5370');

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
      const scale = (o.zoom||1)* Math.max((r * 2) / iw, (r * 2) / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(avatarImg, cx - dw / 2 + (o.x||0)*(dw-2*r)/200, cy - dh / 2 + (o.y||0)*(dh-2*r)/200, dw, dh);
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
    if (frameImg && o.frame!==false) {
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
    drawFittedText(ctx, o.hideId ? '••••••••' : data.id || '未设置', xStart, 385, maxW, 30, 20, inkColor);
    drawFittedText(ctx, data.occupation || '未设置', xStart, 461, maxW, 34, 22, inkColor);
    drawFittedText(ctx, o.hideBirth ? '•• / ••' : data.birthday || '未设置', xStart, 538, maxW, 34, 22, inkColor);
    drawFittedText(ctx, data.joinedAt || '未设置', xStart, 613, maxW, 34, 22, inkColor);
  }

  function paintCard(img, texture, maskCanvas, winter, isInfo, data, avatarImg, frameImg, c = createCanvas()) {
    c.getContext("2d").clearRect(0,0,W,H);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fcf9ef';
    ctx.fillRect(MARGIN, MARGIN, W - 2 * MARGIN, H - 2 * MARGIN);
    ctx.drawImage(img, MARGIN, MARGIN, W - 2 * MARGIN, H - 2 * MARGIN);

    if (isInfo && data) {
      drawRealInfoOverlay(ctx, data, avatarImg, frameImg, winter);
    }

    if(isInfo && data.style){
      const o=data.style;
      if(o.note)drawFittedText(ctx,o.note,685,691,672,32,20,({sea:'#325a86',berry:'#945679',night:'#273957',iris:'#675593'})[o.ink]||'#555a81');
      if(o.seal!=='off'){
        ctx.save();ctx.translate(o.side==='left'?440:1340,122);ctx.rotate(-.18);
        ctx.strokeStyle=ctx.fillStyle=({star:'#675593',sea:'#325a86',heart:'#945679'})[o.seal]||'#675593';
        ctx.globalAlpha=.82;ctx.lineWidth=3;
        for(const radius of [53,61]){ctx.beginPath();ctx.arc(0,0,radius,0,TAU);ctx.stroke()}
        ctx.textAlign='center';ctx.font='bold 47px sans-serif';ctx.fillText(({star:'✧',heart:'♡',sea:'≈'})[o.seal],0,7);
        ctx.font='bold 15px sans-serif';ctx.fillText('B U Z H I',0,32);ctx.restore()
      }
      if(o.medals) (data.medalImages||[]).forEach((m,i)=>{if(m)ctx.drawImage(m,340+i*83,652,74,74)});
    }
    // Apply cold-pressed cotton paper texture over art + printed ink
    ctx.save();ctx.globalAlpha=.32;ctx.drawImage(texture, 0, 0);ctx.restore();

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
      if (!r.ok) return false;
      const f = await r.json();
      return Boolean(f.active || f.pearl);
    } catch {
      return false;
    }
  }

  function mount(container, data = {}) {
    if (!container) return null;

    container.innerHTML = `
      <section class="bzi-paper-pass glass" aria-label="不吱岛正式 3D 纸质通行证">
        <div class="bzi-pp-top">
          <span class="bzi-pp-brand">轻点翻面 · 横滑换卡</span>
          <button type="button" class="bzi-pp-motion" data-pp="sense" aria-pressed="false" hidden>重力感应</button>
          <button type="button" class="bzi-pp-motion" data-pp="play" aria-pressed="false">把玩</button>
          <button type="button" class="bzi-pp-motion" data-pp="motion" aria-pressed="true">动效 · 开</button>
        </div>
        <div class="bzi-pp-stage" data-pp="stage" tabindex="0" aria-label="通行证，轻点或回车翻面，左右滑动或方向键切换">
          <div class="bzi-pp-ring" data-pp="ring"></div>
          <div class="bzi-pp-loading" data-pp="loading">正在印制纸质通行证…</div>
        </div>
        <div class="bzi-pp-controls">
          <div class="pd-clue" data-pp="clue" role="status">试着向两侧倾斜，找找藏在卡上的小岛和肥啾</div>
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

        </div>
      </section>
      <div class="pd-editor glass">
       <div class="pd-row"><h2>装扮卡面</h2><button data-pp="reset">还原</button></div>
       <div class="pd-tabs"><button data-tab="ink">纸上落款</button><button data-tab="photo">头像</button><button data-tab="share">分享</button></div>
       <div data-pane="ink">
        <label>一句签名<input data-field="note" maxlength="20" placeholder="写一句留在岛上的话" autocomplete="off"></label>
        <p>字迹颜色</p><div class="pd-swatches">${[['auto','原色','#7c8298'],['sea','海蓝','#325a86'],['berry','莓红','#945679'],['iris','鸢紫','#675593'],['night','夜蓝','#273957']].map(([v,n,c])=>`<button data-ink="${v}" style="--ink-chip:${c}">${n}</button>`).join('')}</div>
        <div class="pd-row"><label>纪念印记<select data-field="seal"><option value="off">不加印记</option><option value="star">✧ 星愿</option><option value="heart">♡ 心意</option><option value="sea">≈ 海风</option></select></label>
        <label>印记位置<select data-field="side"><option value="right">右上</option><option value="left">左上</option></select></label></div>
        <label><input type="checkbox" data-field="medals"> 展示已佩戴勋章</label>
       </div>
       <div data-pane="photo" hidden>
        <label>卡面头像<select data-field="source"><option value="account">跟随账号</option><option value="letter">昵称首字</option><option value="oc">绑定的 OC</option><option value="bird">冬日肥啾</option></select></label>
        <label>大小<input type="range" min="1" max="3" step=".05" data-field="zoom"></label>
        <label>左右<input type="range" min="-100" max="100" data-field="x"></label>
        <label>上下<input type="range" min="-100" max="100" data-field="y"></label>
        <label><input type="checkbox" data-field="frame"> 展示已佩戴头像框</label>
        <small>账号昵称和装扮在岛民空间的衣架里修改。</small>
       </div>
       <div data-pane="share" hidden>
        <p>资料面与下载图片同步</p>
        <label><input type="checkbox" data-field="hideId"> 隐藏岛民编号</label>
        <label><input type="checkbox" data-field="hideBirth"> 隐藏生日</label>
        <p>封面不含个人资料。导出前请检查签名和头像。</p>
       </div>
       <div class="pd-end"><small data-pp="tip" role="status">装扮自动保存在本机，账号信息不变。</small>
       <button id="save-pass" disabled>保存当前卡面 ↓</button></div>
      </div>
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

    const key='buzhi:paper:v1:'+data.id;
    const defaults={note:'',ink:'auto',source:'account',frame:true,medals:true,hideId:true,hideBirth:true,zoom:1,x:0,y:0,seal:'off',side:'right',theme:'auto'};
    let settings={...defaults};
    try{const saved=JSON.parse(localStorage.getItem(key)||'{}');for(const k of Object.keys(defaults))if(typeof saved[k]===typeof defaults[k])settings[k]=saved[k]}catch{}
    const editor=container.querySelector('.pd-editor');
    const fields=[...editor.querySelectorAll('[data-field]')];
    let repaint=null;
    function persist(){
      try{localStorage.setItem(key,JSON.stringify(settings))}
      catch{editor.querySelector('[data-pp=tip]').textContent='本机无法存储，请在离开前下载卡面。'}
    }
    function refresh(){
      fields.forEach(f=>{if(f.type==='checkbox')f.checked=settings[f.dataset.field];else f.value=settings[f.dataset.field]});
      editor.querySelectorAll('[data-ink]').forEach(b=>b.setAttribute('aria-pressed',String(settings.ink===b.dataset.ink)))
    }
    function apply(){
      if(!(active%2))select(active+1);
      persist();repaint?.()
    }
    editor.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
      editor.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
      editor.querySelectorAll('[data-pane]').forEach(x=>x.hidden=x.dataset.pane!==b.dataset.tab)
    });
    editor.querySelector('[data-tab]').click();
    fields.forEach(f=>f.oninput=()=>{
      settings[f.dataset.field]=f.type==='checkbox'?f.checked:f.type==='range'?f.valueAsNumber:f.value;apply()
    });
    editor.querySelectorAll('[data-ink]').forEach(b=>b.onclick=()=>{settings.ink=b.dataset.ink;refresh();apply()});
    editor.querySelector('[data-pp=reset]').onclick=()=>{settings={...defaults};refresh();apply()};
    refresh();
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
        card.style.opacity = String((playing || root.classList.contains('handling')) && i !== active ? 0 : op);
        card.classList.toggle('in-hand', i === active && root.classList.contains('handling'));
        const sh = card.querySelector('.bzi-pp-shadow');
        if (sh) sh.style.opacity = String(focus > 0.5 ? 1 : 0);
      });
    }

    function select(n) {
      if (!cards.length) return;
      finishInteraction();
      const len = cards.length;
      active = ((n % len) + len) % len;
      const offset = wrapped(active - position);
      position += offset;
      tiltX = 0;
      tiltY = 0;
      renderRing();
      const def = cardDefs[active];
      captionEl.textContent = def.name;
      if(root.dataset.ready==='true' && settings.theme!==def.theme){settings.theme=def.theme;persist()}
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
      motion = v && !matchMedia('(prefers-reduced-motion: reduce)').matches && !container.closest('.world[data-motion="off"]');
      finishInteraction();
      if (!motion) {setPlay(false);stopSense()}
      senseBtn.hidden=!motion||!canSense;
      clue.hidden=!motion;
      playBtn.hidden=!motion;
      updateHint();
      v=motion;
      root.classList.toggle('no-motion', !v);
      motionBtn.textContent = '动效 · ' + (v ? '开' : '关');
      motionBtn.setAttribute('aria-pressed', String(v));
      tiltX = 0;
      tiltY = 0;
      renderRing();
    }

    const senseBtn=q('sense'),clue=q('clue');
    const defaultClue=clue.textContent;
    const canSense=navigator.maxTouchPoints>0 && !!window.DeviceOrientationEvent;
    let sensing=false,origin=null,watchdog=0,epoch=0;
    function stopSense(message=defaultClue){
      epoch++;
      window.removeEventListener('deviceorientation',orient);
      clearTimeout(watchdog);
      origin=null;
      sensing=false;
      senseBtn.disabled=false;
      senseBtn.textContent='重力感应';
      senseBtn.setAttribute('aria-pressed','false');
      clue.textContent=message;
      if(!disposed&&cards.length&&!drag)select(active);
    }
    function orient(e){
      if(!sensing||drag||!motion||!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;
      const rotation=screen.orientation?.angle??window.orientation??0;
      if(!origin||rotation!==origin.rotation){
        clearTimeout(watchdog);
        origin={b:e.beta,g:e.gamma,rotation};
        clue.textContent='向左倾找小岛，向右倾找肥啾';
      }
      if(flips.some(a=>a.playState==='running'))return;
      const rad=rotation*Math.PI/180;
      const a=e.gamma-origin.g,b=e.beta-origin.b;
      const clamp=n=>Math.min(1,Math.max(-1,n/24));
      applyTilt(clamp(a*Math.cos(rad)+b*Math.sin(rad)),clamp(b*Math.cos(rad)-a*Math.sin(rad)));
    }
    senseBtn.onclick=async()=>{
      if(sensing){stopSense();return}
      const token=++epoch;
      senseBtn.disabled=true;
      const fallback='感应不可用，点「把玩」后用手指拖动即可';
      try{
        if(!window.isSecureContext){stopSense(fallback);return}
        const granted=typeof DeviceOrientationEvent.requestPermission!=='function'||
          await DeviceOrientationEvent.requestPermission()==='granted';
        if(disposed||token!==epoch)return;
        if(!granted){stopSense(fallback);return}
        setPlay(false);
        sensing=true;
        senseBtn.disabled=false;
        senseBtn.textContent='关闭感应';
        senseBtn.setAttribute('aria-pressed','true');
        clue.textContent='握稳手机，正在记录起始角度…';
        window.addEventListener('deviceorientation',orient);
        watchdog=setTimeout(()=>stopSense(fallback),3000);
      }catch{if(token===epoch)stopSense(fallback)}
    };
    function pauseSense(){if(document.hidden)stopSense()}
    document.addEventListener('visibilitychange',pauseSense);
    const playBtn=q('play');
    const hint=root.querySelector('.bzi-pp-brand');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion=()=>setMotion(!reduced.matches);
    reduced.addEventListener('change',syncMotion);
    let playing=false;
    let flips=[];
    function updateHint(){
      hint.textContent=playing?'拖动看流光 · 松手回正':motion?
        (matchMedia('(hover:hover)').matches?'悬停看流光 · 点击翻面':'按住看流光 · 轻点翻面'):'轻点翻面 · 横滑换卡';
    }
    function setPlay(value){
      playing=value;
      renderRing();
      stage.classList.toggle('free-tilt',playing);
      playBtn.setAttribute('aria-pressed',String(playing));
      playBtn.textContent=playing?'退出把玩':'把玩';
      updateHint();
    }
    playBtn.onclick=()=>{stopSense();select(active);setPlay(!playing)};
    function finishInteraction(){
      if(drag)clearTimeout(drag.timer);
      drag=null;
      flips.forEach(a=>a.cancel());
      flips=[];
      root.classList.remove('handling');
      stage.classList.remove('dragging');
      tiltX=tiltY=0;
    }
    function flip(){
      const prev=cards[active];
      if(!prev)return;
      const from=prev.style.transform;
      select(active^1);
      if(!motion||!prev.animate)return;
      const next=cards[active],to=next.style.transform;
      const mid='translate(-50%,-50%) translateZ(38px) rotateY(';
      const opts={duration:440,easing:'ease-in-out'};
      flips=[
        prev.animate([{transform:from,opacity:1},{transform:mid+'90deg)',opacity:1,offset:.5},{opacity:0,offset:.501},{opacity:0}],opts),
        next.animate([{opacity:0},{opacity:0,offset:.499},{transform:mid+'-90deg)',opacity:1,offset:.5},{transform:to,opacity:1}],opts)
      ];
    }
    function tilt(x,y){
      if(!motion)return;
      const r=stage.getBoundingClientRect();
      const unit=v=>Math.max(-1,Math.min(1,v*2-1));
      const u=unit((x-r.left)/r.width),v=unit((y-r.top)/r.height);
      applyTilt(u,v);
    }
    function applyTilt(u,v){
      const side=Math.max(0,Math.min(1,(Math.abs(u)-.42)*3.4));
      stage.style.setProperty('--isle',u<0?side:0);
      stage.style.setProperty('--bird',u>0?side:0);
      tiltY=u*(playing?26:16);
      tiltX=-v*(playing?19:11);
      stage.style.setProperty('--light-x',(50+u*54)+'%');
      stage.style.setProperty('--light-y',(50+v*54)+'%');
      root.classList.add('handling');
      renderRing();
    }
    stage.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||!cards.length||drag)return;
      finishInteraction();
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,base:position,mode:playing?'tilt':'pending',moved:false};
      stage.setPointerCapture(e.pointerId);
      if(motion){
        tilt(e.clientX,e.clientY);
        drag.timer=setTimeout(()=>{
          if(drag&&drag.mode!=='swipe'){
            drag.mode='tilt';drag.held=true;
            hint.textContent=playing?'自由转动 · 松手回正':'左右慢移 · 松手回正';
          }
        },280);
      }
    });
    stage.addEventListener('pointermove',e=>{
      if(!cards.length||!e.isPrimary)return;
      if(!drag){
        if(e.pointerType==='mouse'&&!flips.some(a=>a.playState==='running'))tilt(e.clientX,e.clientY);
        return;
      }
      if(e.pointerId!==drag.id)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.hypot(dx,dy)>9)drag.moved=true;
      if(drag.mode==='pending'&&Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)){
        drag.mode='swipe';
        root.classList.remove('handling');
        tiltX=tiltY=0;
      }
      if(drag.mode==='swipe'){
        if(!motion)return;
        stage.classList.add('dragging');
        position=drag.base-Math.max(-.94,Math.min(.94,dx/Math.max(150,stage.clientWidth*.40)));
        renderRing();
      }else tilt(e.clientX,e.clientY);
    });
    function release(e){
      if(!drag||drag.id!==e.pointerId)return;
      const dx=e.clientX-drag.x;
      const valid=e.type==='pointerup';
      const tap=valid&&!drag.held&&!drag.moved&&Math.hypot(dx,e.clientY-drag.y)<10;
      const step=valid&&drag.mode==='swipe'&&Math.abs(dx)>40?(dx<0?1:-1):0;
      if(tap)flip();else select(active+step);
      updateHint();
    }
    for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,release);
    stage.addEventListener('pointerleave',()=>{
      if(!drag){root.classList.remove('handling');tiltX=tiltY=0;renderRing()}
    });
    stage.addEventListener('keydown', (e) => {
      if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)flip()}
      if(e.key==='Escape'){stopSense();select(active);setPlay(false)}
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
    flipBtn.onclick = flip;
    motionBtn.onclick = () => setMotion(!motion);

    const onResize = () => { if (!disposed) renderRing(); };
    window.addEventListener('resize', onResize);

    const world=container.closest('.world');
    const motionObserver=new MutationObserver(()=>setMotion(world.dataset.motion!=='off'));
    if(world)motionObserver.observe(world,{attributes:true,attributeFilter:['data-motion']});
    editor.inert=true;
    const readyPromise = (async () => {
      const [sources, winterAllowed, avatarImg, frameImg, bound, bird, medalImages] = await Promise.all([
        resolveSources(),
        resolveWinterAccess(data.winterUnlocked),
        loadImgOptional(data.avatarUrl),
        loadImgOptional(data.avatarFrameUrl),
        loadImgOptional(data.boundAvatar),
        loadImgOptional('/assets/winter-tree/feijiu-a.png'),
        Promise.all((data.medals||[]).slice(0,3).map(m=>loadImgOptional(m.image))),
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

      editor.querySelector('[value=oc]').disabled=!bound;
      editor.querySelector('[value=bird]').disabled=!bird;
      if(!bird&&settings.source==='bird')settings.source='account';
      if(!bound&&settings.source==='oc')settings.source='account';
      editor.querySelector('[data-field=frame]').disabled=!frameImg;
      editor.querySelector('[data-field=medals]').disabled=!medalImages.some(Boolean);
      const syncCrop=()=>{
        const photo=settings.source==='letter'?null:settings.source==='bird'?bird:settings.source==='oc'?bound:avatarImg;
        fields.filter(f=>f.type==='range').forEach(f=>f.disabled=!photo);
        return photo
      };
      const texture = getTexture();
      const { canvas: maskCanvas, url: maskURL } = getMask();
      const images = await Promise.all(cardDefs.map((d) => loadImg(d.src)));
      if (disposed) return;

      ring.replaceChildren();
      dotsEl.replaceChildren();
      canvases = [];

      const draw=i=>paintCard(images[i],texture,maskCanvas,cardDefs[i].theme==='winter',cardDefs[i].isInfo,{...data,style:settings,medalImages},syncCrop(),frameImg,canvases[i]);
      repaint=()=>{
        for(let i=1;i<canvases.length;i+=2){
          draw(i);
        }
      };
      refresh();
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
        const canvas = draw(i);
        canvas.setAttribute('aria-label', def.name);
        canvases.push(canvas);
        paper.append(canvas);
        const foil=document.createElement('div');
        foil.className='pd-foil';
        paper.append(foil);
        const mark=document.createElement('span');
        mark.className='pd-latent';
        mark.setAttribute('aria-hidden','true');
        mark.innerHTML='<img alt="" src="/assets/island-mark.svg"><img alt="" src="/assets/winter-tree/feijiu-a.png">';
        paper.append(mark);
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
      const startIdx = winterAllowed && settings.theme!=='daily' ? 3 : 1;
      editor.inert=false;
      editor.querySelector('#save-pass').disabled=false;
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
        disposed = true;motionObserver.disconnect();
        document.removeEventListener('visibilitychange',pauseSense);
        stopSense();
        reduced.removeEventListener('change',syncMotion);
        finishInteraction();
        window.removeEventListener('resize', onResize);
      },
    };
    return api;
  }

  window.BuzhiPaperPassport = { mount };
})();
