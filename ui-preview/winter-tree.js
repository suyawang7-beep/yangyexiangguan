(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const PREF_KEY = 'buzhi.winter.tree.daynight';
  const INTRO_KEY = 'buzhi.winter.tree.intro.v2';
  const NY_KEY = 'buzhi.winter.tree.ny2027';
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
  const params = new URLSearchParams(location.search);

  let festival = null, manifest = { assets: {}, versions: {} };
  let serverClockOffsetMs = 0, lastSyncAt = 0;
  let theme = 'day', motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let feijiuTimer = 0, feijiuStep = 0, feijiuBubbleTimer = 0, feijiuGreetIdx = 0;
  let fx = null, introInitialized = false, newYearPlayed = false;
  const audio = window.BuzhiTreeAudio?.create();
  audio?.setEnabled(false, { persist: false });

  // User gesture only: no autoplay on entry. Audio preferences belong to this page.
  const clips = Object.fromEntries(['bloom','shore','bird','wish'].map(k => {
    const a = new Audio('/assets/winter-tree/'+k+'.mp3?v=20261227');
    a.preload = 'none'; a.volume = {bloom:.58,shore:.19,bird:.38,wish:.42}[k];
    return [k,a];
  }));
  clips.shore.loop = true;
  let soundOn = false, shoreOn = false, lastBird = 0;
  function playClip(k, reset = true) {
    const a=clips[k];
    if (document.hidden) return;
    if(reset) { a.pause(); a.currentTime=0; }
    a.play().catch(()=>{});
  }
  function stopClip(k) { clips[k].pause(); clips[k].currentTime=0; }
  function soundUi() {
    for (const [id,on,label] of [['wt-sound',soundOn,'音效'],['wt-shore',shoreOn,'水声']]) {
      $(id).textContent=label+' · '+(on?'开':'关');
      $(id).setAttribute('aria-pressed',String(on));
    }
    $('wt-intro-audio').textContent='音效 · '+(soundOn?'开':'关');
    $('wt-intro-audio').setAttribute('aria-pressed',String(soundOn));
  }
  function setSound(on) {
    soundOn=on;
    audio?.setEnabled(on, { persist: false });
    if (!on) { ['bloom','bird','wish'].forEach(stopClip); }
    soundUi();
  }
  $('wt-sound').onclick=()=>setSound(!soundOn);
  $('wt-intro-audio').onclick=()=>{setSound(!soundOn);if(soundOn && fx?.state.mode==='intro'){clips.bloom.currentTime=Math.min(6.7,fx.state.T*6.8/10.6);playClip('bloom',false);}};
  $('wt-shore').onclick=()=>{
    shoreOn=!shoreOn; if(shoreOn) playClip('shore',false); else stopClip('shore'); soundUi();
  };
  function beginIntro(audible) {
    if (!motion || !fx || !hasCleanArt()) return;
    setSound(audible);
    if (fx.state.mode !== 'await') fx.prepareIntro();
    if (soundOn) playClip('bloom'); else stopClip('bloom');
    fx.playIntro();
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) Object.values(clips).forEach(a=>a.pause());
    else {
      if(shoreOn) playClip('shore',false);
      if(soundOn && fx?.state.mode==='intro') playClip('bloom',false);
    }
  });
  window.addEventListener('pagehide',()=>Object.values(clips).forEach(a=>a.pause()));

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

  function bjDate(iso) {
    return new Date(Date.parse(iso || nowServerIso()) + 28800000);
  }
  function bjHour(iso) {
    return bjDate(iso).getUTCHours();
  }
  function bjDay(iso) {
    return bjDate(iso).toISOString().slice(0, 10);
  }

  function resolveDayNight() {
    const qTheme = params.get('theme');
    if (qTheme === 'day' || qTheme === 'night') return qTheme;
    let pref = null;
    try { pref = localStorage.getItem(PREF_KEY); } catch {}
    if (pref === 'day' || pref === 'night') return pref;
    const mode = festival?.dayMode || 'auto';
    if (mode === 'day' || mode === 'night') return mode;
    const h = bjHour(nowServerIso());
    return (h >= 6 && h < 18) ? 'day' : 'night';
  }

  function assetUrl(key) {
    return manifest.assets?.[key] ? '/assets/' + key + '?v=' + (manifest.versions?.[key] || 1) : '';
  }

  function hasCleanArt() {
    const isMobile = innerWidth < 760;
    const mobileKey = theme === 'day' ? 'decor/winter-tree-mobile-day.webp' : 'decor/winter-tree-mobile-night.webp';
    const deskKey = theme === 'day' ? 'decor/winter-tree-day.webp' : 'decor/winter-tree-night.webp';
    return Boolean((isMobile && manifest.assets?.[mobileKey]) || manifest.assets?.[deskKey]);
  }

  function syncFxAssets() {
    if (!fx) return;
    const deskDay = assetUrl('decor/winter-tree-day.webp');
    const deskNight = assetUrl('decor/winter-tree-night.webp');
    const mobDay = assetUrl('decor/winter-tree-mobile-day.webp') || deskDay;
    const mobNight = assetUrl('decor/winter-tree-mobile-night.webp') || deskNight;
    fx.setArtUrls({
      desktop: { day: deskDay, night: deskNight },
      mobile: { day: mobDay, night: mobNight },
    });
    const tagKey = 'decor/winter-tree-tag.webp';
    fx.setTagArt(manifest.assets?.[tagKey] ? assetUrl(tagKey) : '');
  }

  function applyTheme() {
    document.body.dataset.theme = theme;
    if ($('wt-daynight')) $('wt-daynight').textContent = theme === 'day' ? '☀ 白天' : '☾ 夜晚';
    const clean = hasCleanArt();
    $('tree-world').classList.toggle('has-clean-bg', clean);
    if (fx) {
      syncFxAssets();
      fx.setTheme(theme);
    }
    if (audio) audio.setTheme(theme);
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
    const list = (festival?.wishes || []).slice(0, ANCHORS.length);
    if (fx) {
      fx.setWishes(list);
      return;
    }
    const box = $('wt-tags');
    box.replaceChildren();
    const anchors = innerWidth < 760 ? MOBILE_ANCHORS : ANCHORS;
    const tagKey = 'decor/winter-tree-tag.webp';
    const hasCustomTag = Boolean(manifest.assets?.[tagKey]);
    const customUrl = hasCustomTag ? assetUrl(tagKey) : '';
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
      if(soundOn) playClip('wish');
      $('wt-modal-msg').textContent = '心愿已提交，等待岛主审核后匿名挂上树。';
      $('wt-wish-form').hidden = true;
      if (fx && motion) {
        $('wt-modal').close();
        fx.sendWish($('wt-write'), () => {
          openModal('心愿已送出 ✦', '你的心愿星光已飞向星愿之树，等待岛主审核后匿名挂上枝头。', false);
        });
      }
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
      if(soundOn && Date.now()-lastBird>1500){lastBird=Date.now();playClip('bird');}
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

  function updateMotionUi() {
    document.body.dataset.motion = motion ? 'on' : 'off';
    $('wt-motion').setAttribute('aria-pressed', String(motion));
    $('wt-motion').textContent = motion ? '动效 · 开' : '动效 · 关';
  }

  $('wt-motion').onclick = () => {
    motion = !motion;
    updateMotionUi();
    if (fx) fx.setMotion(motion);
    if (motion) { startFeijiu(); } else { stopFeijiu(); document.body.classList.remove('wt-intro-active'); }
  };
  $('wt-replay').onclick = () => {
    if (!motion || !fx || !hasCleanArt()) return;
    if(soundOn) beginIntro(true); else fx.prepareIntro();
    $('wt-scene-panel').hidden=true; $('wt-scene-toggle').setAttribute('aria-expanded','false');
  };
  $('wt-fullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {}
  };
  if ($('wt-scene-toggle') && $('wt-scene-panel')) {
    const btn = $('wt-scene-toggle'), panel = $('wt-scene-panel'), wrap = $('wt-scene-wrap');
    const setOpen = (open) => {
      panel.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    };
    btn.onclick = (e) => { e.stopPropagation(); setOpen(panel.hidden); };
    document.addEventListener('pointerdown', (e) => {
      if (!panel.hidden && wrap && !wrap.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !panel.hidden) { setOpen(false); btn.focus(); }
    });
  }
  $('wt-intro-open').onclick = () => beginIntro(true);
  $('wt-intro-muted').onclick = () => beginIntro(false);
  if ($('wt-intro-skip')) $('wt-intro-skip').onclick = () => fx && fx.skipIntro();

  // 轻点星空或海面空白处绽开钻石星尘涟漪＋五声音阶冰晶风铃
  if ($('tree-world')) {
    let lastTapAt = 0;
    $('tree-world').addEventListener('pointerdown', (e) => {
      if (!motion || !fx || fx.state.mode !== 'idle') return;
      if (e.target.closest('button, a, dialog, nav, bzi-site-nav, .scene-panel, .tree-actions, .tree-dock')) return;
      const now = performance.now();
      if (now - lastTapAt < 120) return;
      lastTapAt = now;
      fx.burstAt(e.clientX, e.clientY);
      if (audio) audio.playSparkle();
    });
  }

  function initFx() {
    if (fx || !window.BuzhiTreeFX || !$('tree-fx-stage')) return;
    $('tree-world').classList.add('has-fx');
    fx = window.BuzhiTreeFX.create({
      root: $('tree-fx-stage'),
      theme,
      motion,
      lowPerf: params.get('low') === '1',
      wishes: (festival?.wishes || []).slice(0, ANCHORS.length),
      onUi: () => {
        if ($('wt-intro-skip-wrap')) $('wt-intro-skip-wrap').hidden = true;
        document.body.classList.remove('wt-intro-active');
      },
      onState: m => {
        const isIntro = m === 'await' || m === 'intro';
        if (!isIntro || m === 'await') stopClip('bloom');
        $('wt-intro-audio').hidden=m!=='intro';
        if ($('wt-intro-wrap')) $('wt-intro-wrap').hidden = m !== 'await';
        if ($('wt-intro-skip-wrap')) $('wt-intro-skip-wrap').hidden = !isIntro;
        if (isIntro) document.body.classList.add('wt-intro-active');
        else document.body.classList.remove('wt-intro-active');
      },
      onIntroDone: () => {
        try { localStorage.setItem(INTRO_KEY, '1'); } catch {}
      },
      onTag: w => {
        if (audio) audio.playTag();
        openModal('岛民的冬日心愿', w.message, false);
      },
    });
    syncFxAssets();
  }

  function maybeStartIntro() {
    if (introInitialized || !fx) return;
    introInitialized = true;
    if (!motion || !hasCleanArt()) return;
    if (params.get('newyear') === '1') {
      newYearPlayed = true;
      setTimeout(() => fx.newYear(), 350);
      return;
    }
    let seen = false;
    try { seen = localStorage.getItem(INTRO_KEY) === '1'; } catch {}
    if (params.get('intro') === '1' || (!seen && params.get('intro') !== '0')) {
      fx.prepareIntro();
    }
  }

  function checkNewYearClimax() {
    if (newYearPlayed || !fx || !motion || !hasCleanArt()) return;
    if (fx.state.mode !== 'idle') return;
    const d = bjDate();
    const isMidnightWindow = d.getUTCFullYear() === 2027 && d.getUTCMonth() === 0 && d.getUTCDate() === 1 && d.getUTCHours() === 0 && d.getUTCMinutes() < 5;
    if (!isMidnightWindow) return;
    try { if (localStorage.getItem(NY_KEY) === '1') { newYearPlayed = true; return; } } catch {}
    newYearPlayed = true;
    try { localStorage.setItem(NY_KEY, '1'); } catch {}
    fx.newYear();
  }

  async function loadManifest() {
    try {
      const mRes = await fetch('/api/assets-manifest', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (mRes.ok) {
        manifest = await mRes.json();
        window.BuzhiTicketUI?.applyManifest(manifest);
      }
    } catch {}
  }

  function syncThemeIfChanged() {
    const next = resolveDayNight();
    if (next !== theme) {
      theme = next;
      applyTheme();
    }
    checkNewYearClimax();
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
    const dayKey = bjDay(festival.serverTime);
    const scheduleText = festival.liveLabel || LIVE_SCHEDULE[dayKey] || '冬日庆典进行中';
    $('wt-live').textContent = '今日直播 · ' + scheduleText;
    $('wt-growth').textContent = festival.active
      ? '阶段：' + (STAGES[stage - 1] || '幼苗') + ' · 已挂上 ' + (festival.count || 0) + ' 份心愿'
      : '冬日庆典未开放或已结束（当前预览模式）';
    checkNewYearClimax();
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
      const [me, tk] = await Promise.all([
        api('me', null, true),
        api('winter/tickets', null, true).catch(() => null),
      ]);
      if ($('wt-wallet')) {
        $('wt-wallet').textContent = '🪙 ' + me.coins + ' 金币';
        $('wt-wallet').href = '/resident.html';
      }
      const pill = $('wt-ticket-pill');
      if (pill && tk && typeof tk.balance === 'number') {
        const iconHtml = window.BuzhiTicketUI ? window.BuzhiTicketUI.iconHtml(18) : '';
        pill.innerHTML = iconHtml + '<span style="margin-left:5px">' + tk.balance + ' 券</span>';
        pill.hidden = false;
      }
    } catch {}
  }

  let lastMobileState = innerWidth < 760;
  addEventListener('resize', () => {
    applyTheme();
    const nowMobile = innerWidth < 760;
    if (nowMobile !== lastMobileState) {
      lastMobileState = nowMobile;
      if (festival) renderWishes();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopFeijiu();
    } else {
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
    updateMotionUi();
    await loadManifest();
    await Promise.all([loadFestival().catch(() => {}), loadWallet()]);
    initFx();
    applyTheme();
    renderWishes();
    maybeStartIntro();
    if (motion) startFeijiu();
  })();
})();
