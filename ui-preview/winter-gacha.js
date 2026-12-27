(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const TOY_KEYS = ['bird', 'cat', 'lighthouse', 'tree', 'house', 'star', 'zhizhi', 'caicai', 'prince'];
  const TOY_LABELS = ['围巾肥啾', '毛帽屁宝', '初雪灯塔', '圣诞许愿树', '岛主小屋', '暖冬星星', '雪日吱吱', '雪日菜菜', '雪啾小王子'];
  const toyUrls = TOY_KEYS.map(k => '/assets/winter-gacha/toys/' + k + '.png');

  const token = () => sessionStorage.getItem('buzhi-online-token') || '';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  function reqId() {
    if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
    if (globalThis.crypto?.getRandomValues) {
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      return 'wg-' + [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    }
    return 'wg-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  let festival = null, catalog = [], inventory = [], tickets = 0, freeRollAvailable = false, loggedIn = false;
  let pendingReveal = null, busy = false, ac, soundOn = true;

  function tone(f, d = .12) {
    if (!soundOn) return;
    try {
      ac ??= new AudioContext();
      ac.resume();
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = f;
      o.connect(g);
      g.connect(ac.destination);
      g.gain.value = .09;
      g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + d);
      o.start();
      o.stop(ac.currentTime + d);
    } catch {}
  }

  $('sound').onclick = () => {
    soundOn = !soundOn;
    $('waves').setAttribute('d', soundOn ? 'M16 8q4 4 0 8m3-11q6 7 0 14' : 'M16 9l6 6m0-6-6 6');
    tone(860);
  };

  async function api(path, body, needAuth = false) {
    const headers = {};
    if (body || needAuth) {
      const t = token();
      if (!t) throw Object.assign(Error('请先登录岛民通行证'), { status: 401 });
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
    if (!r.ok) throw Object.assign(Error(data.error || '操作未完成'), { status: r.status });
    return data;
  }

  function ballMarkup(toyIndex) {
    const idx = ((toyIndex % toyUrls.length) + toyUrls.length) % toyUrls.length;
    return '<div class="ball"><img class="toy" alt="" src="' + toyUrls[idx] + '"></div>';
  }

  function toyIndexForProduct(productId, explicitToy = null) {
    const bound = explicitToy || festival?.pool?.find(x => x.id === productId)?.toy;
    if (bound) {
      const idx = TOY_KEYS.indexOf(bound);
      if (idx >= 0) return idx;
    }
    let h = 0;
    for (const ch of String(productId || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return h % toyUrls.length;
  }

  function productArt(product) {
    return product?.assets?.front || product?.assets?.thumb || toyUrls[toyIndexForProduct(product?.id)];
  }

  const tank = $('tank'), out = $('exit'), go = $('go'), modal = $('modal'), panel = $('panel'), statusBar = $('status-bar');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let W = 100, H = 53.3, clock = 0, nextWave = .16, turn = -10, previous = 0, buffer = 0;
  let marbles = [];

  function mountMarbles() {
    tank.replaceChildren();
    [[1, 29], [19, 22], [37, 26], [55, 24], [72, 32], [81, 25]].forEach(([x, y], i) => {
      tank.insertAdjacentHTML('beforeend', ballMarkup([5, 1, 0, 2, 4, 7][i]));
      const el = tank.lastChild;
      el.classList.add('back');
      el.style.cssText = 'width:16%;left:' + x + '%;top:' + (y + 6) + '%;animation-delay:-' + i * .68 + 's';
    });
    marbles = [6, 0, 7, 1, 3, 2, 8, 4, 5, 0, 2, 1].map((n, i) => {
      tank.insertAdjacentHTML('beforeend', ballMarkup(n));
      const el = tank.lastChild;
      const r = [8.85, 8.4, 8.8, 8.6, 8, 8.35, 8.8, 8.25, 8.3, 8.75, 8.15, 8.55][i];
      el.style.cssText = 'left:0;top:0;width:' + 2 * r + '%;will-change:transform';
      return { el, r, x: 12 + 19 * (i % 5) + (i >= 5 && i < 10 ? 6 : 0), y: 44 - Math.floor(i / 5) * 17, vx: Math.random() * 12 - 6, vy: 0, a: Math.sin(i * 12.9) * .25, w: 0, i };
    });
    for (let i = 0; i < 15; i++) physics(1 / 120);
  }

  function bounds(m) {
    if (m.x < m.r || m.x > W - m.r) { m.x = Math.max(m.r, Math.min(W - m.r, m.x)); m.vx *= -.72; }
    if (m.y < m.r) { m.y = m.r; m.vy = Math.abs(m.vy) * .64; }
    if (m.y > H - m.r) { m.y = H - m.r; m.vy = -Math.abs(m.vy) * .53; m.vx *= .985; }
  }

  function physics(dt) {
    clock += dt;
    const t = clock - turn, active = t > 0 && t < 1.24;
    if (clock >= nextWave && !active && !busy && !reduced.matches) {
      const center = 16 + Math.random() * 68;
      for (const m of marbles) {
        const f = Math.exp(-(((m.x - center) / 24) ** 2));
        m.vy -= f * (47 + Math.random() * 32);
        m.vx += f * (m.x < center ? -22 : 22);
        m.w += f * (Math.random() - .5) * 4;
      }
      nextWave = clock + 1.7 + Math.random() * .75;
    }
    for (const m of marbles) {
      const wave = Math.sin(clock * 3 + m.i * 1.7);
      if (active) {
        const sign = t < .65 ? 1 : -1;
        m.vx += (27 - m.y) * sign * 24 * dt;
        m.vy += ((m.x - 50) * sign * 10 - 125) * dt;
        if (m.y > H - m.r - .4 && m.vy > -20) { m.vy = -78 - Math.random() * 52; m.vx += wave * 45; }
      } else if (!reduced.matches) {
        m.vx += (32 * wave + 17 * Math.sin(clock * 2.8)) * dt;
      }
      m.vy += 162 * dt;
      m.vx *= active ? .996 : .989;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.w += ((m.vx / m.r * .59 - m.w) * 4.3 - m.a * (active ? 2 : 12) + wave * 1.4) * dt;
      m.a += m.w * dt;
      bounds(m);
    }
    for (let pass = 0; pass < 5; pass++) {
      for (let i = 0; i < marbles.length; i++) {
        const a = marbles[i];
        for (let j = i + 1; j < marbles.length; j++) {
          const b = marbles[j], x = b.x - a.x, y = b.y - a.y, D = a.r + b.r;
          if (x * x + y * y >= D * D) continue;
          const d = Math.hypot(x, y) || .001, nx = x / d, ny = y / d, k = (D - d) * .5;
          a.x -= k * nx; a.y -= k * ny; b.x += k * nx; b.y += k * ny;
          const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (v < 0) {
            const impulse = -v * (v < -4 ? .875 : .51);
            a.vx -= impulse * nx; a.vy -= impulse * ny; b.vx += impulse * nx; b.vy += impulse * ny;
            const spin = ny * impulse * .024;
            a.w += spin; b.w -= spin;
          }
        }
        bounds(a);
      }
    }
  }

  function renderTank(now) {
    buffer += Math.min(.065, (now - previous) / 1000);
    previous = now;
    if (!reduced.matches || busy || clock - turn < 2.2) {
      while (buffer >= 1 / 120) { physics(1 / 120); buffer -= 1 / 120; }
    } else buffer = 0;
    for (const m of marbles) {
      const x = (m.x - m.r) * 50 / m.r, y = (m.y - m.r) * 50 / m.r;
      m.el.style.transform = 'translate3d(' + x.toFixed(2) + '%,' + y.toFixed(2) + '%,0)';
      m.el.firstElementChild.style.transform = 'rotate(' + m.a.toFixed(3) + 'rad)';
    }
    requestAnimationFrame(renderTank);
  }

  const PENDING_ROLL_KEY = 'buzhi-winter-pending-roll';
  function readPendingRoll() {
    try {
      const raw = JSON.parse(sessionStorage.getItem(PENDING_ROLL_KEY) || 'null');
      const curTok = token().slice(0, 12);
      if (raw && raw.requestId && Number.isSafeInteger(raw.revision) && raw.tokenPrefix === curTok) return raw;
    } catch {}
    return null;
  }
  function savePendingRoll(rec) {
    try {
      if (rec) sessionStorage.setItem(PENDING_ROLL_KEY, JSON.stringify(rec));
      else sessionStorage.removeItem(PENDING_ROLL_KEY);
    } catch {}
  }
  function isUncertainError(e) {
    return !e || !e.status || e.name === 'TimeoutError' || e.name === 'TypeError' || e.name === 'AbortError';
  }

  function hasAvailablePool() {
    if (!festival?.gachaOpen || !Array.isArray(festival.pool) || !festival.pool.length) return false;
    return festival.pool.some(p => p.remaining === null || p.remaining === undefined || p.remaining > 0);
  }

  function updateUI(note = '') {
    const pendingReq = readPendingRoll();
    const ready = !!pendingReveal && !busy;
    const poolConfigured = !!(festival?.gachaOpen && Array.isArray(festival.pool) && festival.pool.length > 0);
    const poolStockOk = hasAvailablePool();
    $('count').textContent = loggedIn ? String(tickets) : '—';
    const defaultNote = pendingReq
      ? '上一笔扭蛋响应超时，已保留原请求编号，请点击核实结果（绝不重复扣券或重耗免费次数）。'
      : (loggedIn && freeRollAvailable
        ? '12.25–12.31 每日免费扭蛋 1 次可用！额外抽取消耗 1 张永久扭蛋券。'
        : (!festival?.active && festival?.gachaOpen
          ? '庆典已结束，每日免费抽已取消；扭蛋屋常驻开放，可使用永久扭蛋券抽取。'
          : ''));
    statusBar.textContent = note || defaultNote;

    if (busy) {
      go.disabled = true;
      go.innerHTML = '雪啾正在摇蛋…';
    } else if (ready) {
      go.disabled = false;
      go.innerHTML = '取出扭蛋';
    } else if (pendingReq && token()) {
      go.disabled = false;
      go.innerHTML = '核实上次扭蛋结果';
    } else if (!festival?.gachaOpen) {
      go.disabled = true;
      go.innerHTML = festival?.active ? '奖池筹备中' : '冬日扭蛋屋未开放';
    } else if (!poolConfigured) {
      go.disabled = true;
      go.innerHTML = '奖池筹备中';
    } else if (!poolStockOk) {
      go.disabled = true;
      go.innerHTML = '奖池库存已抽完';
    } else if (!token()) {
      go.disabled = false;
      go.innerHTML = '请先登录岛民账号';
    } else if (!loggedIn) {
      go.disabled = true;
      go.innerHTML = '仅限已认证岛民';
    } else if (freeRollAvailable) {
      go.disabled = false;
      go.innerHTML = '今日免费扭一扭 <small>每日免费 1 次</small>';
    } else if (tickets < 1) {
      go.disabled = true;
      go.innerHTML = festival?.freeRollActive
        ? '扭蛋券不足 <small>明日免费或签到领券</small>'
        : '扭蛋券不足 <small>等待长期任务/活动发券</small>';
    } else {
      go.disabled = false;
      go.innerHTML = '转一转 <small>扭蛋券 × 1</small>';
    }

    out.innerHTML = ready ? ballMarkup(toyIndexForProduct(pendingReveal.id, pendingReveal.toy)) : '';
    out.classList.toggle('lit', ready);
  }

  function showModal(html, prize = false) {
    modal.classList.toggle('iv-prize',prize);
    modal.scrollTop = 0;
    panel.innerHTML = html;
    if (!modal.open) modal.showModal();
  }

  $('close').onclick = () => modal.close();
  modal.onclick = e => { if (e.target === modal) modal.close(); };

  $('book').onclick = () => {
    const gachaItems = catalog.filter(p => p.channels.includes('gacha'));
    const ownedMap = new Map(inventory.map(x => [x.productId, x.quantity]));
    const ownedCount = gachaItems.filter(p => ownedMap.get(p.id) > 0).length;
    if (!gachaItems.length) {
      showModal('<h2>冬日扭蛋图鉴</h2><p>正式奖品正在筹备上架中，开放后将在此展示你的真实收藏进度。</p>');
      return;
    }
    const listHtml = gachaItems.map(p => {
      const qty = ownedMap.get(p.id) || 0;
      return '<button type="button" class="item"><img alt="" src="' + esc(productArt(p)) + '"><span>' + esc(p.name) + '</span><small>' + esc(p.rarity) + ' · ' + (qty ? '已拥有 × ' + qty : '未收集') + '</small></button>';
    }).join('');
    showModal('<h2>冬日扭蛋图鉴</h2><p>已收集 ' + ownedCount + ' / ' + gachaItems.length + ' 款（服务器实时存档）</p><div id="list">' + listHtml + '</div>');
    panel.querySelectorAll('#list .item').forEach((button, index) => {
      const product = gachaItems[index];
      button.onclick = () => {
        const qty = ownedMap.get(product.id) || 0;
        window.IslandCollection.show({
          name:product.name,image:productArt(product),
          meta:[product.rarity, qty ? '已拥有 × ' + qty : '未收集'].filter(Boolean).join(' · '),
          notes:[product.description]
        },button);
      };
    });
  };

  let motionOn = !reduced.matches;
  const isMotionOff = () => reduced.matches || !motionOn;
  function syncMotionUi() {
    document.body.dataset.motion = motionOn && !reduced.matches ? 'on' : 'off';
    const mb = $('motion-toggle');
    if (mb) {
      mb.setAttribute('aria-pressed', String(!isMotionOff()));
      mb.textContent = isMotionOff() ? '动效·关' : '动效·开';
    }
  }
  if ($('motion-toggle')) {
    $('motion-toggle').onclick = () => { motionOn = !motionOn; syncMotionUi(); };
  }
  syncMotionUi();

  function playTicketInsert() {
    const box = $('ticket-insert');
    if (!box || isMotionOff() || !window.BuzhiTicketUI) return;
    box.innerHTML = window.BuzhiTicketUI.fullHtml(220, '投入永久扭蛋券');
    box.classList.remove('play');
    void box.offsetWidth;
    box.classList.add('play');
  }

  $('tickets').onclick = () => {
    const tkFull = window.BuzhiTicketUI ? window.BuzhiTicketUI.fullHtml(340, '不吱岛永久扭蛋券') : '';
    const tkIcon = window.BuzhiTicketUI ? window.BuzhiTicketUI.iconHtml(20) : '';
    const balText = loggedIn ? ('当前持有：' + tickets + ' 张（永久有效）') : '请先登录岛民通行证查看余额';
    const freeText = loggedIn && freeRollAvailable
      ? '今日免费扭蛋可用（12.25–12.31 每日免费 1 次，优先使用免费次数）'
      : (festival?.freeRollActive ? '今日免费扭蛋已用，当前抽取将消耗永久扭蛋券 × 1' : '2027.01.01 起取消每日免费次数，可继续使用永久扭蛋券抽取');
    showModal(
      '<h2>不吱岛 · 永久扭蛋券</h2>' +
      tkFull +
      '<p><span class="ticket-detail-badge">' + tkIcon + ' ' + esc(balText) + '</span></p>' +
      '<article>' +
      '<p><b>永久道具说明</b>　不吱岛扭蛋券为永久资产，活动结束后不会过期或清零，常驻扭蛋屋随时可用。</p>' +
      '<p><b>使用顺序</b>　' + esc(freeText) + '。</p>' +
      '</article>' +
      '<p><a class="nav-pill" href="/winter-checkin.html">去七日签到领金币与券 ↗</a></p>'
    );
  };

  $('help').onclick = () => {
    const poolRows = (festival?.pool || []).map(p => {
      const stockText = p.remaining === null || p.remaining === undefined ? '不限' : '余 ' + p.remaining + ' / ' + p.stock;
      const toyText = p.toy ? ' · ' + (TOY_LABELS[TOY_KEYS.indexOf(p.toy)] || p.toy) : '';
      return '<p><b>' + esc(p.name) + '</b>　' + (p.weight / 100).toFixed(2) + '%　<small>(' + stockText + toyText + ')</small></p>';
    }).join('');
    showModal(
      '<h2>雪啾冬日扭蛋屋</h2><article>' +
      '<p><b>01　抽取规则</b>　12.25–12.31 庆典期间每天可免费扭蛋 1 次，优先使用免费次数；额外抽取每次消耗 1 张永久扭蛋券。2027.01.01 起取消每日免费抽，扭蛋屋常驻开放，继续使用永久扭蛋券抽取。</p>' +
      '<p><b>02　结算防重</b>　结果由服务器原子校验并入库，断连或刷新仅以原请求编号核实结果，绝不重复扣券或重复消耗每日免费次数。</p>' +
      '<p><b>03　当期概率与库存</b></p>' +
      (poolRows || '<p>奖池筹备中，待运营配置并发布后开放。</p>') +
      '</article><p><a class="nav-pill" href="/winter-checkin.html">去七日签到领金币与券 ↗</a></p>'
    );
  };

  function reveal() {
    if (!pendingReveal) return;
    const result = pendingReveal;
    pendingReveal = null;
    const product = catalog.find(p => p.id === result.id) || { id: result.id, name: festival?.pool?.find(x => x.id === result.id)?.name || result.id, rarity: '', kind: result.kind || 'souvenir', grantAmount: result.grantAmount || 1 };
    const kind = result.kind || product.kind || 'souvenir';
    const amt = result.grantAmount || product.grantAmount || 1;
    const kindLabels = { souvenir: '普通纪念品', badge: '徽章', medal: '勋章', avatar_frame: '头像框', coins: '金币', jiubi: '啾币', makeup_checkin: '补签次数' };
    const qty = result.quantity || inventory.find(x => x.productId === result.id)?.quantity || 1;
    const canAgain = freeRollAvailable || tickets > 0;
    const tkIcon = window.BuzhiTicketUI ? window.BuzhiTicketUI.iconHtml(18) + ' ' : '';
    const costLabel = result.free ? '本次使用：今日免费扭蛋' : ('本次消耗：' + tkIcon + '扭蛋券 × 1');
    const isCosmetic = kind === 'medal' || kind === 'avatar_frame';
    let headline = qty === 1 ? '新周边入藏！' : '已收入背包！';
    let extraHint = '';
    if (kind === 'coins') {
      headline = '🪙 获得 ' + amt + ' 金币！';
      extraHint = '<p>已自动记入你的岛民金币余额，可随时查看。</p>';
    } else if (kind === 'jiubi') {
      headline = '✨ 获得 ' + amt + ' 啾币！';
      extraHint = '<p>已计入线下周边池啾币统计（累计持有 ' + qty + ' 啾币），可在个人中心查看。</p>';
    } else if (kind === 'makeup_checkin') {
      headline = '📅 获得补签次数 × ' + amt + '！';
      extraHint = '<p>已记录至个人中心（累计 ' + qty + ' 次），打卡活动补签由岛主按记录发放。</p>';
    } else if (isCosmetic) {
      headline = result.newlyUnlocked ? ('✨ 已解锁新' + kindLabels[kind] + '！') : ('已拥有此' + kindLabels[kind] + ' · 收藏 +1');
      extraHint = result.newlyUnlocked
        ? '<p>已自动解锁对应装扮，可前往 <a href="/resident.html">个人中心</a> 预览与佩戴。</p>'
        : '<p>重复抽中仅增加收藏数量（× ' + qty + '），不重复解锁、不额外兑换金币。</p>';
    }
    updateUI();
    [659, 830, 988, 1318].forEach((f, j) => setTimeout(() => tone(f, .5), j * 95));
    showModal(
      '<strong>' + headline + '</strong>' +
      '<div class="hero"><img alt="' + esc(product.name) + '" src="' + esc(productArt(product)) + '"></div>' +
      '<h2>' + esc(product.name) + '</h2>' +
      '<p>' + (product.rarity ? '<span class="rarity-pill">' + esc(product.rarity) + '</span> ' : '') + '<span class="rarity-pill">' + esc(kindLabels[kind] || '普通纪念品') + '</span></p>' +
      extraHint +
      '<p>' + costLabel + '　·　当前累计 × ' + qty + '　·　剩余 ' + tkIcon + tickets + ' 张</p>' +
      '<button class="red" type="button" id="again">' + (canAgain ? '再扭一次' : '收进背包') + '</button>', true
    );
    $('again').onclick = () => { modal.close(); if (canAgain) draw(); };
  }

  async function draw() {
    if (busy) return;
    if (pendingReveal) { reveal(); return; }
    if (!token()) { location.href = '/passport.html'; return; }

    let pendingReq = readPendingRoll();
    if (!pendingReq) {
      if (!festival?.gachaOpen || !hasAvailablePool()) { updateUI('奖池尚未开放或库存已抽完'); return; }
      if (!freeRollAvailable && tickets < 1) { updateUI(festival?.freeRollActive ? '今日免费次数已用且扭蛋券不足，明日可免费再抽或前往签到领券' : '扭蛋券不足'); return; }
      pendingReq = { requestId: reqId(), revision: festival.revision, tokenPrefix: token().slice(0, 12), createdAt: Date.now() };
      savePendingRoll(pendingReq);
    }

    busy = true;
    updateUI(pendingReq.retrying ? '正在用原请求编号核实上次抽取结果…' : '正在向服务器确认抽取结果…');
    try {
      const res = await api('winter/roll', { requestId: pendingReq.requestId, revision: pendingReq.revision }, true);
      savePendingRoll(null);
      pendingReveal = res;
      tone(940);
      turn = clock + .14;
      nextWave = turn + 3;
      if (!isMotionOff()) {
        if (!res.free) playTicketInsert();
        $('arm').animate([{ transform: 'rotate(0)' }, { transform: 'rotate(373deg)', offset: .86 }, { transform: 'rotate(360deg)' }], { duration: 910, easing: 'ease-in-out' });
        for (let i = 0; i < 7; i++) setTimeout(() => tone(240 + i * 36, .11), 180 + 145 * i);
        for (const m of marbles) {
          m.vy = -40 - Math.random() * 90;
          m.vx += (Math.random() - .5) * 110;
          m.w = (Math.random() - .5) * 13;
        }
      }
      await refreshData();
      const waitMs = isMotionOff() ? 250 : 1800;
      setTimeout(() => {
        busy = false;
        updateUI(res.already
          ? '已核实上次抽取结果（未重复扣券/重耗免费次数），点击取物口揭晓奖品'
          : (res.free ? '今日免费出蛋啦！点击取物口或下方按钮揭晓奖品' : '出蛋啦！点击取物口或下方按钮揭晓奖品'));
        tone(588, .4);
        setTimeout(() => tone(880, .5), 140);
      }, waitMs);
    } catch (e) {
      busy = false;
      if (isUncertainError(e)) {
        savePendingRoll({ ...pendingReq, retrying: true });
        await refreshData().catch(() => {});
        updateUI('网络超时或响应丢失，已锁定原请求编号，请点击「核实上次扭蛋结果」确认，绝不重复扣券。');
      } else {
        // Explicit server 4xx/5xx: winter_rolls primary-key check runs first on server, so no roll was committed for this requestId.
        savePendingRoll(null);
        await refreshData().catch(() => {});
        updateUI(e.message);
      }
    }
  }

  async function loadAssetOverrides() {
    try {
      const r = await fetch('/api/assets-manifest', { cache: 'no-store' });
      if (!r.ok) return;
      const m = (await r.json());
      if (window.BuzhiTicketUI) {
        window.BuzhiTicketUI.applyManifest(m);
        const slot = $('ticket-icon-slot');
        if (slot) slot.replaceWith(Object.assign(window.BuzhiTicketUI.createIcon(24), { id: 'ticket-icon-slot' }));
      }
      if (m.assets?.['decor/winter-gacha-scene.webp']) {
        const url = '/assets/decor/winter-gacha-scene.webp?v=' + (m.versions?.['decor/winter-gacha-scene.webp'] || 1);
        document.documentElement.style.setProperty('--gacha-scene', 'url("' + url + '")');
      }
      TOY_KEYS.forEach((k, i) => {
        const p = 'decor/winter-gacha-toy-' + k + '.webp';
        if (m.assets?.[p]) toyUrls[i] = '/assets/' + p + '?v=' + (m.versions?.[p] || 1);
      });
    } catch {}
  }

  async function refreshData() {
    const [fest, cat] = await Promise.all([api('winter/festival'), api('winter/catalog')]);
    festival = fest;
    catalog = cat.items || [];
    if (token()) {
      try {
        const [tk, inv, pass] = await Promise.all([
          api('winter/tickets', null, true),
          api('winter/inventory', null, true),
          api('winter/passport', null, true).catch(() => ({ freeRollAvailable: false }))
        ]);
        tickets = tk.balance || 0;
        inventory = inv.items || [];
        freeRollAvailable = !!pass.freeRollAvailable;
        loggedIn = true;
      } catch (e) {
        loggedIn = false;
        tickets = 0;
        freeRollAvailable = false;
        inventory = [];
        if (e.status !== 401 && e.status !== 403) throw e;
      }
    } else {
      loggedIn = false;
      tickets = 0;
      freeRollAvailable = false;
      inventory = [];
    }
  }

  go.onclick = $('crank').onclick = $('slot').onclick = draw;
  out.onclick = () => { if (pendingReveal && !busy) reveal(); };

  // Fullscreen snow canvas
  const canvas = $('snow'), ctx = canvas.getContext('2d');
  const flakes = Array.from({ length: 90 }, () => [Math.random(), Math.random(), .6 + Math.random() * 2.4]);
  function resize() { canvas.width = innerWidth; canvas.height = innerHeight; }
  resize();
  addEventListener('resize', resize);
  function drawSnow(t) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!isMotionOff() && !document.hidden) {
      for (const [x, y, r] of flakes) {
        ctx.fillStyle = 'rgba(255,255,255,' + (.28 + r * .16) + ')';
        ctx.beginPath();
        ctx.arc(x * canvas.width + Math.sin(t / 2300 + y * 12) * 20, (y * (canvas.height + 10) + t * r * .018) % (canvas.height + 10) - 5, r, 0, 7);
        ctx.fill();
      }
    }
    if (!reduced.matches) requestAnimationFrame(drawSnow);
  }
  requestAnimationFrame(drawSnow);

  (async () => {
    await loadAssetOverrides();
    mountMarbles();
    requestAnimationFrame(renderTank);
    try {
      await refreshData();
      updateUI();
    } catch (e) {
      updateUI(e.message || '读取扭蛋屋失败，请刷新重试');
    }
  })();
})();
