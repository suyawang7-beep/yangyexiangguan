(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const PREF_KEY = 'buzhi.winter.tree.daynight';
  const ANCHORS = [[21,36],[30,22],[40,14],[48,26],[57,10],[66,22],[76,30],[71,44],[36,38],[54,34],[62,40]];
  const MOBILE_ANCHORS = [[16,24],[28,16],[40,8],[53,13],[66,6],[78,18],[84,30],[69,34],[24,36],[48,26],[59,24]];
  const DEFAULT_TAG_ARTS = [
    '/assets/winter-tree/tag-a.png',
    '/assets/winter-tree/tag-b.png',
    '/assets/winter-tree/tag-c.png',
    '/assets/winter-tree/tag-d.png',
  ];
  const FEIJIU_FRAMES = [
    '/assets/winter-tree/feijiu-a.png',
    '/assets/winter-tree/feijiu-b.png',
    '/assets/winter-tree/feijiu-c.png',
    '/assets/winter-tree/feijiu-d.png',
  ];
  const FEIJIU_SCRIPT = [[0, 2600], [1, 220], [0, 1750], [2, 950], [0, 2100], [1, 200], [3, 460]];
  const FEIJIU_GREETINGS = ['啾～冬日庆典快乐！', '愿你的心愿早日挂满星光 ❄', '点击树枝愿签可以偷看岛民心愿啾～'];
  const LIVE_SCHEDULE = {
    '2026-12-25': '冬日庆典开幕',
    '2026-12-26': '盲盒配音回',
    '2026-12-27': '今夜放歌',
    '2026-12-28': '生活博览会',
    '2026-12-29': '脑洞大开',
    '2026-12-30': '名流拍卖大会',
    '2026-12-31': '金棕叶之夜'
  };
  const STAGES = ['幼苗', '展枝', '挂愿', '繁星'];
  const token = () => sessionStorage.getItem('buzhi-online-token') || '';

  let festival = null, manifest = { assets: {}, versions: {} };
  let serverClockOffsetMs = 0, lastSyncAt = 0;
  let theme = 'day', motion = !matchMedia('(prefers-reduced-motion: reduce)').matches, raf = 0, accentUntil = 0, dots = [];
  let feijiuTimer = 0, feijiuStep = 0, feijiuBubbleTimer = 0, feijiuGreetIdx = 0;

  function nowServerIso() {
    return new Date(Date.now() + serverClockOffsetMs).toISOString();
  }

  async function api(path, body, needAuth = false) {
    const headers = {};
    if (body || needAuth) {
      const t = token();
      if (!t) throw Object.assign(Error('请先登录已认证岛民通行证'), { status: 401 });
      headers.Authorization = 'Bearer ' + t;
      if (body) headers['Content-Type'] = 'application/json';
    }
    const r = await fetch('/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await r.json();
    if (!r.ok) throw Object.assign(Error(data.error || '请求未完成'), { status: r.status });
    return data;
  }

  function bjHour(iso) {
    return new Date(Date.parse(iso || nowServerIso()) + 28800000).getUTCHours();
  }
  function bjDay(iso) {
    return new Date(Date.parse(iso || nowServerIso()) + 28800000).toISOString().slice(0, 10);
  }

  function resolveDayNight() {
    let pref = null;
    try { pref = localStorage.getItem(PREF_KEY); } catch {}
    if (pref === 'day' || pref === 'night') return pref;
    const mode = festival?.dayMode || 'auto';
    if (mode === 'day' || mode === 'night') return mode;
    const h = bjHour(nowServerIso());
    return (h >= 6 && h < 18) ? 'day' : 'night';
  }

  function applyTheme() {
    document.body.dataset.theme = theme;
    $('wt-daynight').textContent = theme === 'day' ? '☀' : '☾';
    const isMobile = innerWidth < 760;
    const mobileKey = theme === 'day' ? 'decor/winter-tree-mobile-day.webp' : 'decor/winter-tree-mobile-night.webp';
    const deskKey = theme === 'day' ? 'decor/winter-tree-day.webp' : 'decor/winter-tree-night.webp';
    const chosen = (isMobile && manifest.assets?.[mobileKey]) ? mobileKey : (manifest.assets?.[deskKey] ? deskKey : null);
    const bg = $('tree-backdrop');
    if (chosen) {
      bg.style.backgroundImage = 'url("/assets/' + chosen + '?v=' + (manifest.versions?.[chosen] || 1) + '")';
      $('tree-world').classList.add('has-clean-bg');
    } else {
      bg.style.backgroundImage = '';
      $('tree-world').classList.remove('has-clean-bg');
    }
  }

  function renderFallbackTree(stage = 1) {
    const snow = ['#b6cef0', '#dcebff', '#f8f2ff', '#ffffff'];
    let svg = '<svg viewBox="0 0 480 280" role="img" aria-label="星愿之树"><ellipse cx="240" cy="246" rx="190" ry="26" fill="#dcebffcc"/>';
    svg += '<g transform="translate(240 236) scale(' + (0.68 + stage * 0.1) + ')"><path fill="#6d7aa6" d="M-28 2Q-4 -8 -7 -74L-64 -112L-10 -86L2 -152L9 -84L76 -116L11 -68Q3 -6 30 2Z"/>';
    for (let i = 0; i < stage * 4 + 5; i++) {
      const a = i * 2.35, x = Math.round(Math.sin(a) * Math.sqrt(i) * 28), y = Math.round(-118 + Math.cos(a) * Math.sqrt(i) * 12);
      svg += '<ellipse cx="' + x + '" cy="' + y + '" rx="40" ry="25" fill="#9fb9e5"/><ellipse cx="' + x + '" cy="' + (y - 6) + '" rx="39" ry="22" fill="' + snow[(i + stage) % 4] + '"/>';
    }
    svg += '</g></svg>';
    $('tree-fallback-art').innerHTML = svg;
  }

  function renderWishes() {
    const box = $('wt-tags');
    box.replaceChildren();
    const anchors = innerWidth < 760 ? MOBILE_ANCHORS : ANCHORS;
    const list = (festival?.wishes || []).slice(0, anchors.length);
    const tagKey = 'decor/winter-tree-tag.webp';
    const hasCustomTag = Boolean(manifest.assets?.[tagKey]);
    const customUrl = hasCustomTag ? '/assets/' + tagKey + '?v=' + (manifest.versions?.[tagKey] || 1) : '';
    list.forEach((w, i) => {
      const [x, y] = anchors[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wish-tag has-art';
      btn.style.left = x + '%';
      btn.style.top = y + '%';
      btn.style.animationDelay = ((i * 0.55) % 4).toFixed(2) + 's';
      const img = document.createElement('img');
      img.src = hasCustomTag ? customUrl : DEFAULT_TAG_ARTS[i % DEFAULT_TAG_ARTS.length];
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      img.onerror = () => {
        btn.className = 'wish-tag';
        btn.textContent = '✦';
      };
      btn.append(img);
      btn.setAttribute('aria-label', '查看岛民匿名心愿 ' + (i + 1));
      btn.onclick = () => openModal('岛民的冬日心愿', w.message, false);
      box.append(btn);
    });
  }

  function openModal(title, message, showForm) {
    $('wt-modal-title').textContent = title;
    $('wt-modal-msg').textContent = message;
    $('wt-wish-form').hidden = !showForm;
    if (showForm) {
      $('wt-wish-input').value = '';
      $('wt-counter').textContent = '0 / 100';
    }
    $('wt-modal').showModal();
    if (showForm) $('wt-wish-input').focus();
  }

  $('wt-modal-close').onclick = () => $('wt-modal').close();
  $('wt-modal').onclick = e => { if (e.target === $('wt-modal')) $('wt-modal').close(); };
  $('wt-wish-input').addEventListener('input', () => { $('wt-counter').textContent = $('wt-wish-input').value.length + ' / 100'; });

  $('wt-write').onclick = () => {
    if (!festival?.active) { openModal('写下心愿', '冬日庆典尚未开放或已结束。', false); return; }
    if (!token()) { openModal('写下心愿', '请先前往登岛处登录已认证岛民账号，即可挂上你的冬日心愿。', false); return; }
    openModal('写下冬日心愿', '审核通过后将匿名挂上星愿之树（每位岛民限挂 1 签，若被驳回可重写）。', true);
  };

  $('wt-mine').onclick = async () => {
    if (!token()) { openModal('我的心愿', '请先登录已认证岛民账号查看自己的心愿。', false); return; }
    try {
      const { wish } = await api('winter/my-wish', null, true);
      if (!wish) {
        openModal('我的心愿', '你还没有挂上冬日心愿，现在写一份吧。', !!festival?.active);
        return;
      }
      const stateLabel = { pending: '待审核', approved: '已通过并匿名展示', rejected: '未通过（可重新提交）' }[wish.state] || wish.state;
      openModal('我的心愿（' + stateLabel + '）', wish.message, wish.state === 'rejected' && !!festival?.active);
    } catch (e) {
      openModal('我的心愿', e.message, false);
    }
  };

  $('wt-wish-form').onsubmit = async e => {
    e.preventDefault();
    const message = $('wt-wish-input').value.trim();
    if (!message) { $('wt-modal-msg').textContent = '请先输入心愿内容（1–100 字）。'; return; }
    $('wt-submit').disabled = true;
    try {
      await api('winter/wish', { message }, true);
      $('wt-modal-msg').textContent = '心愿已提交，等待岛主审核后匿名挂上树。';
      $('wt-wish-form').hidden = true;
      burst();
      window.WTSpark?.burst();
      await loadFestival();
    } catch (err) {
      $('wt-modal-msg').textContent = err.message;
    } finally {
      $('wt-submit').disabled = false;
    }
  };

  $('wt-daynight').onclick = () => {
    theme = theme === 'day' ? 'night' : 'day';
    try { localStorage.setItem(PREF_KEY, theme); } catch {}
    applyTheme();
  };
  $('wt-auto-day').onclick = () => {
    try { localStorage.removeItem(PREF_KEY); } catch {}
    theme = resolveDayNight();
    applyTheme();
  };
  function setFeijiuFrame(idx) {
    const img = $('wt-feijiu-img');
    if (img) img.src = FEIJIU_FRAMES[idx] || FEIJIU_FRAMES[0];
  }
  function stopFeijiu() {
    if (feijiuTimer) { clearTimeout(feijiuTimer); feijiuTimer = 0; }
    setFeijiuFrame(0);
  }
  function stepFeijiu() {
    if (!motion || document.hidden) { feijiuTimer = 0; setFeijiuFrame(0); return; }
    const [frameIdx, dur] = FEIJIU_SCRIPT[feijiuStep % FEIJIU_SCRIPT.length];
    feijiuStep = (feijiuStep + 1) % FEIJIU_SCRIPT.length;
    setFeijiuFrame(frameIdx);
    feijiuTimer = setTimeout(stepFeijiu, dur);
  }
  function startFeijiu() {
    if (!motion || document.hidden || feijiuTimer) return;
    stepFeijiu();
  }
  if ($('wt-feijiu')) {
    FEIJIU_FRAMES.forEach(src => { const pre = new Image(); pre.src = src; });
    $('wt-feijiu').onclick = () => {
      if (feijiuTimer) { clearTimeout(feijiuTimer); feijiuTimer = 0; }
      setFeijiuFrame(3);
      const bubble = $('wt-feijiu-bubble');
      if (bubble) {
        bubble.textContent = FEIJIU_GREETINGS[feijiuGreetIdx % FEIJIU_GREETINGS.length];
        feijiuGreetIdx++;
        bubble.hidden = false;
        clearTimeout(feijiuBubbleTimer);
        feijiuBubbleTimer = setTimeout(() => { bubble.hidden = true; }, 2600);
      }
      if (motion) {
        feijiuTimer = setTimeout(() => { feijiuTimer = 0; startFeijiu(); }, 650);
      }
    };
  }

  $('wt-motion').onclick = () => {
    motion = !motion;
    document.body.dataset.motion = motion ? 'on' : 'off';
    $('wt-motion').setAttribute('aria-pressed', String(motion));
    $('wt-motion').textContent = motion ? '动效 · 开' : '动效 · 关';
    if (motion) { startParticles(); startFeijiu(); } else { stopParticles(); stopFeijiu(); }
  };
  $('wt-replay').onclick = () => { if (motion) burst(); };
  $('wt-fullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {}
  };

  const canvas = $('tree-particles'), ctx = canvas.getContext('2d');
  let lastMobileState = innerWidth < 760;
  function resizeCanvas() {
    const d = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * d);
    canvas.height = Math.round(innerHeight * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const count = innerWidth < 760 ? 22 : 42;
    dots = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), s: .4 + Math.random() * .8, v: .012 + Math.random() * .022, p: Math.random() * 6.28 }));
    applyTheme();
    const nowMobile = innerWidth < 760;
    if (nowMobile !== lastMobileState) {
      lastMobileState = nowMobile;
      if (festival) renderWishes();
    }
  }
  function drawFrame(t) {
    if (!motion || document.hidden) { raf = 0; return; }
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of dots) {
      p.y = (p.y + p.v / 60) % 1;
      ctx.globalAlpha = (.16 + .20 * (1 + Math.sin(t / 1400 + p.p)) / 2) + (t < accentUntil ? .18 : 0);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(p.x * innerWidth + Math.sin(t / 5000 + p.p) * 3, p.y * innerHeight, p.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(drawFrame);
  }
  function stopParticles() { if (raf) cancelAnimationFrame(raf); raf = 0; ctx.clearRect(0, 0, innerWidth, innerHeight); }
  function startParticles() { if (motion && !raf && !document.hidden) raf = requestAnimationFrame(drawFrame); }
  function burst() { if (motion) { accentUntil = performance.now() + 1400; startParticles(); } }

  async function loadManifest() {
    try {
      const mRes = await fetch('/api/assets-manifest', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (mRes.ok) manifest = await mRes.json();
    } catch {}
  }

  function syncThemeIfChanged() {
    const next = resolveDayNight();
    if (next !== theme) {
      theme = next;
      applyTheme();
    }
  }

  async function loadFestival() {
    festival = await api('winter/festival');
    if (festival?.serverTime && Number.isFinite(Date.parse(festival.serverTime))) {
      serverClockOffsetMs = Date.parse(festival.serverTime) - Date.now();
    }
    lastSyncAt = Date.now();
    theme = resolveDayNight();
    applyTheme();
    const stage = festival.stage || 1;
    renderFallbackTree(stage);
    renderWishes();
    window.WTSpark?.setWishes((festival.wishes || []).map(w => w.message));
    const dayKey = bjDay(festival.serverTime);
    const scheduleText = festival.liveLabel || LIVE_SCHEDULE[dayKey] || '冬日庆典进行中';
    $('wt-live').textContent = '今日直播 · ' + scheduleText;
    $('wt-growth').textContent = festival.active
      ? '阶段：' + (STAGES[stage - 1] || '幼苗') + ' · 已挂上 ' + (festival.count || 0) + ' 份心愿'
      : '冬日庆典未开放或已结束（当前预览模式）';
  }

  async function refreshAll() {
    syncThemeIfChanged();
    if (document.hidden) return;
    await loadManifest();
    await loadFestival().catch(() => {});
  }

  async function loadWallet() {
    if (!token()) return;
    try {
      const me = await api('me', null, true);
      $('wt-wallet').textContent = '🪙 ' + me.coins + ' 金币';
      $('wt-wallet').href = '/resident.html';
    } catch {}
  }

  addEventListener('resize', resizeCanvas);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopParticles();
      stopFeijiu();
    } else {
      startParticles();
      startFeijiu();
      syncThemeIfChanged();
      if (Date.now() - lastSyncAt > 30000) refreshAll();
    }
  });

  // Periodic auto day/night & hot-swapped asset sync (every 60s)
  setInterval(() => {
    syncThemeIfChanged();
    if (!document.hidden) refreshAll();
  }, 60000);

  (async () => {
    await loadManifest();
    await Promise.all([loadFestival().catch(() => {}), loadWallet()]);
    resizeCanvas();
    if (motion) { startParticles(); startFeijiu(); }
  })();
})();
