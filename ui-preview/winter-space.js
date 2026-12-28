(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const token = () => sessionStorage.getItem('buzhi-online-token') || '';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ICONS = [
    'M20 5H5a2 2 0 0 0-2 2v12h18V8H5M21 12h-6v4h6', // 0 wallet
    'M4 20V10a8 8 0 0 1 16 0v10ZM8 20v-6h8v6M10 8h4', // 1 bag
    'M3 8h16v13H3zM6 4h16v13', // 2 collection
    'M3 7l9-4 9 4v11l-9 4-9-4zM3 7l9 4 9-4M12 11v11M8 5l9 4', // 3 orders
    'M3 4h18v16H3zM3 16l6-6 5 5 3-3 4 4M16 8h1', // 4 memories
    'M14 5l-7 7 7 7', // 5 back
    'M12 3v3m0 12v3M3 12h3m12 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0', // 6 gear
    'M10 5a2 2 0 1 1 2 2v3L2 18h20l-10-8', // 7 hanger
  ];
  const ico = (i) => `<svg class="w-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[i]}"/></svg>`;
  const DOCK_NAMES = ['钱包', '背包', '收藏', '订单', '回忆'];

  const ART = {
    desk: '/assets/winter-duo/desk.webp',
    bird: '/assets/winter-duo/bird.png',
    blue: '/assets/winter-duo/blue.webp',
    pink: '/assets/winter-duo/pink.webp',
    back: '/assets/winter-duo/back.webp',
    backPink: '/assets/winter-duo/pink-back.webp',
    ticketIcon: '',
    ticketFull: '',
  };

  let state = {
    loggedIn: false,
    verified: false,
    me: null,
    center: null,
    cosmetics: null,
    tickets: 0,
    passport: null,
    orders: [],
    mail: [],
    islandItems: [],
    wish: null,
    passFace: 0, // visual preview face (0=blue, 1=pink)
    busy: false,
  };

  let toastTimer = null;
  function toast(msg) {
    const pop = $('#w-pop');
    if (!pop) return;
    pop.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { pop.textContent = ''; }, 2600);
  }

  function applyArtVars() {
    document.body.style.setProperty('--desk', `url("${ART.desk}")`);
    document.body.style.setProperty('--blue', `url("${ART.blue}")`);
    document.body.style.setProperty('--pink', `url("${ART.pink}")`);
    document.body.style.setProperty('--back', `url("${ART.back}")`);
    document.body.style.setProperty('--back-pink', `url("${ART.backPink}")`);
  }

  async function loadManifest() {
    try {
      const r = await fetch('/api/assets-manifest', { cache: 'no-store' });
      if (!r.ok) return;
      const obj = await r.json();
      const m = obj.data || obj;
      const a = m.assets || {}, v = m.versions || {};
      const pick = (slot, fallback) => a[slot] ? `/assets/${slot}?v=${v[slot] || 1}` : fallback;
      ART.desk = pick('decor/winter-space-desk.webp', ART.desk);
      ART.bird = pick('decor/winter-space-bird.webp', ART.bird);
      ART.blue = pick('decor/winter-pass-blue.webp', ART.blue);
      ART.pink = pick('decor/winter-pass-pink.webp', ART.pink);
      ART.back = pick('decor/winter-pass-back.webp', ART.back);
      ART.backPink = pick('decor/winter-pass-back-pink.webp', ART.backPink);
      ART.ticketIcon = a['decor/gacha-ticket-icon.webp'] ? `/assets/decor/gacha-ticket-icon.webp?v=${v['decor/gacha-ticket-icon.webp'] || 1}` : '';
      ART.ticketFull = a['decor/gacha-ticket-full.webp'] ? `/assets/decor/gacha-ticket-full.webp?v=${v['decor/gacha-ticket-full.webp'] || 1}` : '';
      applyArtVars();
    } catch {}
  }

  async function api(path, body) {
    const t = token();
    if (!t) throw Object.assign(Error('请先登录岛民账号'), { status: 401 });
    const r = await fetch('/api/' + path, {
      method: body !== undefined ? 'POST' : 'GET',
      cache: 'no-store',
      headers: {
        Authorization: 'Bearer ' + t,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      signal: AbortSignal.timeout(15000),
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(Error(data.error || '请求失败'), { status: r.status });
    return data;
  }

  function bjDate(iso) {
    if (!iso) return '';
    const d = new Date(Date.parse(iso) + 28800000);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10).replace(/-/g, '.');
  }

  function daysSince(iso) {
    if (!iso) return 1;
    const ms = Date.now() - Date.parse(iso);
    return Math.max(1, Math.floor(ms / 86400000) + 1);
  }

  function coinIcon() {
    return '<i class="coin" aria-hidden="true">✦</i>';
  }
  function ticketIcon() {
    if (ART.ticketIcon) {
      return `<img class="ticket-img" src="${esc(ART.ticketIcon)}" alt="永久扭蛋券" onerror="this.outerHTML='<i class=ticket-fallback>♡</i>'">`;
    }
    return '<i class="ticket-fallback" aria-hidden="true">♡</i>';
  }

  function anim(el, frames, duration = 420) {
    if (!el || !el.animate) return { finished: Promise.resolve() };
    return el.animate(frames, {
      duration: reduce ? 1 : duration,
      easing: 'cubic-bezier(.2,.68,.28,1)',
    });
  }

  const dlg = () => $('#w-dlg');
  function closeModal() {
    const d = dlg();
    if (d && d.open) d.close();
  }
  function openModal(title, bodyHtml, drawer = false) {
    const d = dlg();
    if (!d) return;
    d.className = 'wduo-dlg' + (drawer ? ' drawer' : '');
    d.innerHTML = `<div class="sheet"><button type="button" class="close" aria-label="关闭" id="w-dlg-close">×</button><h2>${esc(title)}</h2>${bodyHtml}</div>`;
    d.querySelector('#w-dlg-close').onclick = closeModal;
    d.onclick = (e) => { if (e.target === d) closeModal(); };
    if (!d.open) d.showModal();
    const h = d.querySelector('h2');
    if (h) {
      h.onpointerdown = (e) => {
        h.setPointerCapture(e.pointerId);
        h.onpointerup = (u) => { if (u.clientY - e.clientY > 55) closeModal(); };
      };
    }
  }

  async function refreshAll() {
    if (!token()) {
      state.loggedIn = false;
      state.verified = false;
      render();
      return;
    }
    try {
      const me = await api('me');
      state.loggedIn = true;
      state.me = me;
      state.verified = me.membership?.status === 'verified';
      const [center, cos, tk, pass, ord, mail, items, wish] = await Promise.all([
        state.verified ? api('resident').catch(() => null) : Promise.resolve(null),
        state.verified ? api('winter/cosmetics').catch(() => null) : Promise.resolve(null),
        state.verified ? api('winter/tickets').catch(() => ({ balance: 0 })) : Promise.resolve({ balance: 0 }),
        state.verified ? api('winter/passport').catch(() => null) : Promise.resolve(null),
        state.verified ? api('winter/orders').catch(() => ({ items: [] })) : Promise.resolve({ items: [] }),
        api('island-mail').catch(() => ({ items: [] })),
        api('island-items').catch(() => ({ items: [] })),
        state.verified ? api('winter/my-wish').catch(() => ({ wish: null })) : Promise.resolve({ wish: null }),
      ]);
      state.center = center;
      state.cosmetics = cos;
      state.tickets = tk?.balance || 0;
      state.passport = pass;
      state.orders = ord?.items || [];
      state.mail = mail?.items || [];
      state.islandItems = items?.items || [];
      state.wish = wish?.wish || null;
      if (cos?.identity) {
        document.dispatchEvent(new CustomEvent('buzhi:identity-updated', { detail: cos.identity }));
      }
    } catch (e) {
      if (e.status === 401) {
        state.loggedIn = false;
        state.verified = false;
      } else {
        toast(e.message || '数据加载失败');
      }
    }
    render();
  }

  function currentIdentity() {
    return state.cosmetics?.identity || state.me?.identity || {
      nickname: state.me?.nickname || '岛民',
      avatarSource: 'default',
      avatarUrl: null,
      avatarFrame: null,
      medals: [],
      title: null,
      boundOc: null,
    };
  }

  function passMarkup(faceIdx, isBack = false) {
    const id = currentIdentity();
    const bgVar = isBack ? (faceIdx ? 'var(--back-pink)' : 'var(--back)') : (faceIdx ? 'var(--pink)' : 'var(--blue)');
    if (isBack) {
      return `<span class="pass" style="background-image:${bgVar}"></span>`;
    }
    const islandId = state.center?.profile?.island;
    const islandName = (state.center?.islands || []).find((x) => x.id === islandId)?.name || '';
    const nickChar = Array.from(id.nickname || '岛')[0] || '岛';
    const avInner = (id.avatarSource === 'oc' && id.avatarUrl)
      ? `<img class="av-img" src="${esc(id.avatarUrl)}" alt="${esc(id.nickname)}" draggable="false">`
      : `<span>${esc(nickChar)}</span>`;
    const frameInner = id.avatarFrame?.image
      ? `<img class="av-frame" src="${esc(id.avatarFrame.image)}" alt="${esc(id.avatarFrame.name || '头像框')}" draggable="false">`
      : '';
    // Real authorized fields only (leave unset occupation/birthday blank, never fake!)
    const fields = [
      id.nickname || '',
      state.me?.id || '',
      islandName,
      '',
      bjDate(state.me?.created_at),
    ];
    return `
      <span class="pass" style="background-image:${bgVar}">
        <span class="pass-avatar-slot">${avInner}${frameInner}</span>
        ${fields.map((v, i) => `<b class="pf" style="top:${26 + i * 10.7}%">${esc(v)}</b>`).join('')}
      </span>
    `;
  }

  function openPassModal() {
    let face = state.passFace;
    let flipDeg = 0;
    let tiltX = 0;
    let tiltY = 0;
    openModal('我的岛民通行证 · 3D 赏卡', `
      <div class="pass-3d-stage" id="w-pass-stage">
        <div class="pass-3d-card" id="w-pass-card">
          <div class="pass-3d-face pass-3d-front" id="w-pass-front"></div>
          <div class="pass-3d-face pass-3d-back" id="w-pass-back"></div>
        </div>
      </div>
      <div id="w-pass-cap" style="font-size:0.88em;font-weight:600;margin-top:8px"></div>
      <p>左右拖动可 3D 拨卡旋转，点击或点「3D 翻面」可 180° 翻转查看正背面 · 仅展示真实已授权资料</p>
      <div class="actions">
        <button type="button" class="pill" id="w-pass-prev">切换冬日卡面（冰川蓝 / 雾粉紫）</button>
        <button type="button" class="pill" id="w-pass-flip">3D 翻面</button>
        <a class="cta" href="/passport.html">前往正式通行证页 ↗</a>
      </div>
    `);
    const stage = $('#w-pass-stage');
    const card = $('#w-pass-card');
    const front = $('#w-pass-front');
    const back = $('#w-pass-back');
    const applyTransform = () => {
      card.style.transform = `rotateX(${tiltX.toFixed(1)}deg) rotateY(${(flipDeg + tiltY).toFixed(1)}deg)`;
    };
    const paint = () => {
      front.innerHTML = passMarkup(face, false);
      back.innerHTML = passMarkup(face, true);
      const isBack = (Math.abs(Math.round(flipDeg / 180)) % 2) === 1;
      $('#w-pass-cap').textContent = (face ? '冬日限定 · 雾粉紫卡面' : '冬日限定 · 冰川蓝卡面') + (isBack ? '（背面）' : '（正面）');
      applyTransform();
    };
    paint();

    let dragging = false, startX = 0, startY = 0, moved = false;
    stage.onpointerdown = (e) => {
      if (reduce) return;
      dragging = true; moved = false;
      startX = e.clientX; startY = e.clientY;
      card.classList.add('dragging');
      stage.setPointerCapture?.(e.pointerId);
    };
    stage.onpointermove = (e) => {
      const rect = stage.getBoundingClientRect();
      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      card.querySelectorAll('.pass').forEach((el) => {
        el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
        el.style.setProperty('--sheen-op', '1');
      });
      if (reduce) return;
      if (dragging) {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
        tiltY = Math.max(-180, Math.min(180, dx * 0.6));
        tiltX = Math.max(-22, Math.min(22, -dy * 0.25));
      } else {
        tiltY = (px - 0.5) * 18;
        tiltX = (0.5 - py) * 14;
      }
      applyTransform();
    };
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      card.classList.remove('dragging');
      if (Math.abs(tiltY) > 65) flipDeg += tiltY > 0 ? 180 : -180;
      tiltX = 0; tiltY = 0;
      paint();
    };
    stage.onpointerup = endDrag;
    stage.onpointercancel = endDrag;
    stage.onpointerleave = () => {
      if (!dragging) {
        tiltX = 0; tiltY = 0; applyTransform();
        card.querySelectorAll('.pass').forEach((el) => el.style.setProperty('--sheen-op', '0'));
      }
    };
    stage.onclick = () => { if (!moved) { flipDeg += 180; paint(); } };
    $('#w-pass-flip').onclick = () => { flipDeg += 180; paint(); };
    $('#w-pass-prev').onclick = () => {
      face = (face + 1) % 2;
      state.passFace = face;
      paint();
      render();
    };
  }

  async function equipCosmetic(payload, okMsg) {
    if (state.busy) return;
    state.busy = true;
    try {
      const prevPolicy = state.cosmetics?.nicknamePolicy || null;
      const nextCos = await api('winter/cosmetics/equip', payload);
      state.cosmetics = { ...nextCos, nicknamePolicy: nextCos.nicknamePolicy || prevPolicy };
      if (state.cosmetics?.identity) {
        document.dispatchEvent(new CustomEvent('buzhi:identity-updated', { detail: state.cosmetics.identity }));
      }
      render();
      openCosmeticsDrawer();
      toast(okMsg);
    } catch (e) {
      toast(e.message);
    } finally {
      state.busy = false;
    }
  }

  function openCosmeticsDrawer() {
    const cos = state.cosmetics;
    if (!cos) {
      toast('认证岛民方可配置身份与装扮');
      return;
    }
    const id = currentIdentity();
    const eq = cos.equipped || {};
    const boundOc = eq.boundOc || id.boundOc || null;
    const eqMedals = Array.isArray(eq.medals) ? eq.medals : [];
    const eqMedalIds = eqMedals.map((m) => m.productId);
    const frames = cos.unlocked?.avatarFrames || [];
    const medals = cos.unlocked?.medals || [];
    const titles = cos.titles?.owned || [];
    const eqTitleId = cos.titles?.equipped || null;
    const policy = cos.nicknamePolicy || { canChange: true, isFirstChange: true, cooldownDays: 7 };

    const curNick = id.nickname || state.me?.nickname || '';
    const usingOc = eq.avatarSource === 'oc' && boundOc?.avatarUrl;
    const previewAvHtml = usingOc
      ? `<img id="w-prev-av-img" src="${esc(boundOc.avatarUrl)}" alt="${esc(curNick)}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;display:block">`
      : `<span id="w-prev-av-char" style="font-size:22px;font-weight:700;color:#2c4a7a">${esc(Array.from(curNick || '岛')[0] || '岛')}</span>`;
    const previewFrameHtml = eq.avatarFrame?.image
      ? `<img src="${esc(eq.avatarFrame.image)}" alt="" style="position:absolute;inset:-16%;width:132%;height:132%;object-fit:contain;pointer-events:none">`
      : '';
    const previewTitleHtml = id.title?.name
      ? (id.title.plateImage
        ? `<span style="position:relative;display:inline-flex;align-items:center;justify-content:center;min-height:24px;padding:2px 12px;border-radius:999px;background:url('${esc(id.title.plateImage)}') center/100% 100% no-repeat;font-size:11.5px;font-weight:700;color:#1d355a">${esc(id.title.name)}</span>`
        : `<span style="padding:2px 9px;border-radius:999px;background:linear-gradient(135deg,#e4efff,#f3ebff);border:1px solid #bfd4f2;font-size:11.5px;font-weight:700;color:#2b4c80">✦ ${esc(id.title.name)}</span>`)
      : '';
    const previewMedalsHtml = eqMedals.length
      ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${eqMedals.map((m) => `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;background:#fff;border:1px solid #cfdff2;font-size:11px;font-weight:600">${m.image ? `<img src="${esc(m.image)}" alt="" style="width:16px;height:16px;object-fit:contain">` : ''}${esc(m.name)}</span>`).join('')}</div>`
      : '';

    const previewHtml = `
      <div id="w-hanger-preview" style="display:flex;align-items:center;gap:14px;padding:12px 14px;margin:0 0 14px;border-radius:16px;background:linear-gradient(135deg,rgba(244,250,255,.94),rgba(248,243,255,.9));border:1px solid #fff;box-shadow:0 8px 22px rgba(34,62,108,.09)">
        <div style="position:relative;width:54px;height:54px;border-radius:50%;background:linear-gradient(145deg,#cbe2fb,#e6dcf9);display:grid;place-items:center;flex-shrink:0">
          ${previewAvHtml}
          ${previewFrameHtml}
        </div>
        <div style="min-width:0;flex:1">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <strong id="w-prev-nick" style="font-size:16px;color:#1b355a">${esc(curNick)}</strong>
            ${previewTitleHtml}
          </div>
          <div style="font-size:11.5px;color:#587296;margin-top:2px">${esc(state.me?.id || '')}${boundOc ? ` · 专属 OC：${esc(boundOc.name)}` : ''}</div>
          ${previewMedalsHtml}
        </div>
      </div>
    `;

    const policyHint = policy.canChange
      ? (policy.isFirstChange ? '免费修改 · 首次不限时间，修改后每 7 天可再次修改（允许同名）' : '免费修改 · 当前已过 7 天冷却，可立即修改（允许同名）')
      : `免费修改冷却中 · 预计 ${policy.nextAvailableBeijing || '7 天后'} 可再次修改`;

    const identityHtml = `
      <h3>岛民身份（修改昵称 · 更换头像）</h3>
      <form id="w-nick-form" style="padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.72);border:1px solid rgba(190,212,238,.6);margin-bottom:10px">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <input id="w-nick-input" type="text" maxlength="20" value="${esc(curNick)}" placeholder="输入新昵称（1–20 字符）" aria-label="岛民昵称" style="flex:1;min-width:160px;margin:0" ${policy.canChange ? '' : 'disabled'}>
          <button type="submit" class="cta" id="w-nick-save" ${policy.canChange ? '' : 'disabled'}>保存昵称</button>
        </div>
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:6px;font-size:12px;color:#4f6a8e">
          <span>${esc(policyHint)}</span>
          <span id="w-nick-count">${Array.from(curNick).length} / 20</span>
        </div>
      </form>
      <div class="actions" style="margin:0.4em 0 0.8em;justify-content:flex-start">
        <button type="button" class="${eq.avatarSource !== 'oc' ? 'cta' : 'pill'}" id="w-av-def">默认头像</button>
        ${boundOc
          ? `<button type="button" class="${eq.avatarSource === 'oc' ? 'cta' : 'pill'}" id="w-av-oc" ${boundOc.avatarUrl ? '' : 'disabled'}>${boundOc.avatarUrl ? `使用 ${esc(boundOc.name)} OC 头像` : `${esc(boundOc.name)}（待岛主上传头像裁剪图）`}</button>`
          : '<span style="font-size:0.84em;opacity:0.75">暂未绑定专属 OC（仅由岛主在后台为已认证岛民绑定）</span>'}
      </div>
    `;

    const frameHtml = `
      <h3>头像框（已拥有 ${frames.length} 款 · 可佩戴 1 款）</h3>
      ${frames.length ? `<div class="cos-grid">
        ${frames.map((f) => {
          const isEq = eq.avatarFrame?.productId === f.productId;
          return `<div class="cos-tile ${isEq ? 'eq' : ''}">
            ${f.image ? `<button type="button" class="iv-thumb" aria-label="预览${esc(f.name)}"><img src="${esc(f.image)}" alt="${esc(f.name)}"></button>` : ''}
            <strong>${esc(f.name)}</strong>
            <small>${esc(f.rarity)} · ×${f.quantity}</small>
            <button type="button" class="${isEq ? 'pill' : 'cta'}" data-eq-frame="${esc(isEq ? '' : f.productId)}">${isEq ? '卸下' : '佩戴'}</button>
          </div>`;
        }).join('')}
      </div>` : '<p>暂未解锁头像框，可在雪啾冬日扭蛋屋抽取获得。</p>'}
    `;

    const medalHtml = `
      <h3>展示勋章（已拥有 ${medals.length} 款 · 已佩戴 ${eqMedalIds.length} / 3 枚）</h3>
      ${medals.length ? `<div class="cos-grid">
        ${medals.map((m) => {
          const idx = eqMedalIds.indexOf(m.productId);
          const isEq = idx !== -1;
          return `<div class="cos-tile ${isEq ? 'eq' : ''}">
            ${m.image ? `<button type="button" class="iv-thumb" aria-label="预览${esc(m.name)}"><img src="${esc(m.image)}" alt="${esc(m.name)}"></button>` : ''}
            <strong>${esc(m.name)}</strong>
            <small>${esc(m.rarity)} · ×${m.quantity}${isEq ? ` · #${idx + 1}` : ''}</small>
            <button type="button" class="${isEq ? 'pill' : 'cta'}" data-eq-medal="${esc(m.productId)}" ${!isEq && eqMedalIds.length >= 3 ? 'disabled' : ''}>${isEq ? '卸下' : (eqMedalIds.length >= 3 ? '已满 3 枚' : '加入展示')}</button>
          </div>`;
        }).join('')}
      </div>` : '<p>暂未解锁勋章，可在雪啾冬日扭蛋屋抽取获得。</p>'}
    `;

    const titleHtml = `
      <h3>岛民头衔（已解锁 ${titles.length} 个 · 可佩戴 1 个）</h3>
      ${titles.length ? `<div class="actions" style="justify-content:flex-start;margin-top:0.4em">
        ${titles.map((t) => {
          const isEq = eqTitleId === t.id;
          return `<button type="button" class="${isEq ? 'cta' : 'pill'}" data-eq-title="${esc(isEq ? '' : t.id)}">${isEq ? '✦ 已佩戴：' : ''}${esc(t.name)}</button>`;
        }).join('')}
      </div>` : '<p>暂未解锁头衔，参与签到与海风委托簿即可陆续解锁。</p>'}
    `;

    openModal('岛民身份与装扮', previewHtml + identityHtml + frameHtml + medalHtml + titleHtml + `<div class="actions"><button type="button" class="pill" id="w-cos-done">完成</button></div>`, true);
    dlg().querySelectorAll('.iv-thumb').forEach(button => {
      const tile = button.closest('.cos-tile');
      const control = tile.querySelector('[data-eq-frame],[data-eq-medal]');
      button.onclick = () => window.IslandCollection.show({
        image: button.querySelector('img').src,
        name: tile.querySelector('strong').textContent,
        meta: tile.querySelector('small').textContent,
        action:control.disabled ? null : {label:control.textContent,run:()=>control.click()}
      },button);
    });

    const nickInput = $('#w-nick-input');
    const nickCount = $('#w-nick-count');
    const prevNick = $('#w-prev-nick');
    const prevChar = $('#w-prev-av-char');
    if (nickInput) {
      nickInput.oninput = () => {
        const val = nickInput.value.trim();
        const chars = Array.from(val);
        if (nickCount) nickCount.textContent = `${chars.length} / 20`;
        if (prevNick) prevNick.textContent = val || curNick;
        if (prevChar) prevChar.textContent = chars[0] || Array.from(curNick || '岛')[0] || '岛';
      };
    }

    const nickForm = $('#w-nick-form');
    if (nickForm) {
      nickForm.onsubmit = async (e) => {
        e.preventDefault();
        if (state.busy || !policy.canChange) return;
        const nextNick = (nickInput?.value || '').trim();
        const len = Array.from(nextNick).length;
        if (len < 1 || len > 20) { toast('昵称请填写 1–20 个字符'); return; }
        if (nextNick === curNick) { toast('新昵称与当前昵称相同'); return; }
        state.busy = true;
        const saveBtn = $('#w-nick-save');
        if (saveBtn) saveBtn.disabled = true;
        try {
          const res = await api('resident/nickname', { nickname: nextNick });
          if (state.me) state.me.nickname = res.nickname;
          if (state.cosmetics) {
            state.cosmetics.identity = res.identity;
            state.cosmetics.nicknamePolicy = res.nicknamePolicy;
          }
          if (res.identity) {
            document.dispatchEvent(new CustomEvent('buzhi:identity-updated', { detail: res.identity }));
          }
          render();
          openCosmeticsDrawer();
          toast('昵称已更新并全站同步生效');
        } catch (err) {
          toast(err.message || '昵称修改失败');
          if (saveBtn && policy.canChange) saveBtn.disabled = false;
        } finally {
          state.busy = false;
        }
      };
    }

    $('#w-cos-done').onclick = closeModal;
    $('#w-av-def').onclick = () => equipCosmetic({ slot: 'avatar_source', source: 'default' }, '已切换为默认头像，全站同步生效');
    const avOc = $('#w-av-oc');
    if (avOc && boundOc?.avatarUrl) {
      avOc.onclick = () => equipCosmetic({ slot: 'avatar_source', source: 'oc' }, `已切换为专属 OC「${boundOc.name}」头像，全站同步生效`);
    }
    dlg().querySelectorAll('[data-eq-frame]').forEach((b) => {
      b.onclick = () => equipCosmetic({ slot: 'avatar_frame', productId: b.dataset.eqFrame || null }, b.dataset.eqFrame ? '头像框已佩戴并全站同步' : '已卸下头像框');
    });
    dlg().querySelectorAll('[data-eq-medal]').forEach((b) => {
      b.onclick = () => {
        const pid = b.dataset.eqMedal;
        const next = eqMedalIds.includes(pid) ? eqMedalIds.filter((x) => x !== pid) : [...eqMedalIds, pid].slice(0, 3);
        equipCosmetic({ slot: 'medals', productIds: next }, '展示勋章已更新并全站同步');
      };
    });
    dlg().querySelectorAll('[data-eq-title]').forEach((b) => {
      b.onclick = () => equipCosmetic({ slot: 'title', titleId: b.dataset.eqTitle || null }, b.dataset.eqTitle ? '头衔已佩戴并全站同步' : '已卸下头衔');
    });
  }

  function openEditProfileModal() {
    const prof = state.center?.profile || {};
    const islands = state.center?.islands || [];
    openModal('编辑岛民资料', `
      <form id="w-prof-form">
        <label class="field-label">居住岛屿
          <select id="w-prof-island" required>
            ${islands.map((x) => `<option value="${esc(x.id)}" ${prof.island === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
          </select>
        </label>
        <label class="field-label">岛民简介（最多 300 字）
          <textarea id="w-prof-bio" maxlength="300" placeholder="写下想对来到你小屋的人说的话…">${esc(prof.bio || '')}</textarea>
        </label>
        <div class="actions">
          <button type="button" class="pill" id="w-prof-cancel">取消</button>
          <button type="submit" class="cta" id="w-prof-save">保存资料</button>
        </div>
      </form>
    `, true);
    $('#w-prof-cancel').onclick = closeModal;
    $('#w-prof-form').onsubmit = async (e) => {
      e.preventDefault();
      const sub = $('#w-prof-save');
      sub.disabled = true;
      try {
        await api('resident/profile', {
          island: $('#w-prof-island').value,
          bio: $('#w-prof-bio').value.trim(),
        });
        closeModal();
        await refreshAll();
        toast('岛民档案已保存');
      } catch (err) {
        toast(err.message);
        sub.disabled = false;
      }
    };
  }

  function openSettingsModal() {
    openModal('账号与密码设置', `
      <p>当前账号：<strong>${esc(state.me?.nickname || '')}</strong>（${esc(state.me?.id || '')}）</p>
      <form id="w-pwd-form">
        <label class="field-label">当前密码（首次设置可留空）
          <input id="w-pwd-old" type="password" autocomplete="current-password">
        </label>
        <label class="field-label">新密码（10–128 字符）
          <input id="w-pwd-new" type="password" minlength="10" maxlength="128" required autocomplete="new-password">
        </label>
        <div class="actions">
          <button type="submit" class="cta" id="w-pwd-save">保存新密码</button>
          <button type="button" class="pill" id="w-logout">退出登录</button>
        </div>
      </form>
    `, true);
    $('#w-pwd-form').onsubmit = async (e) => {
      e.preventDefault();
      const sub = $('#w-pwd-save');
      sub.disabled = true;
      try {
        const res = await api('password', {
          currentPassword: $('#w-pwd-old').value,
          password: $('#w-pwd-new').value,
        });
        sessionStorage.removeItem('buzhi-online-token');
        toast(res.message || '密码已更新，请重新登录');
        setTimeout(() => { location.href = '/passport.html'; }, 1000);
      } catch (err) {
        toast(err.message);
        sub.disabled = false;
      }
    };
    $('#w-logout').onclick = () => {
      sessionStorage.removeItem('buzhi-online-token');
      closeModal();
      refreshAll();
      toast('已退出当前岛民账号');
    };
  }

  function openDrawer(idx) {
    const cos = state.cosmetics;
    const sum = cos?.summary || { jiubiTotal: 0, makeupTotal: 0 };
    if (idx === 0) {
      // 钱包
      const ledger = (state.me?.ledger || []).slice(0, 15);
      const fullTkHtml = ART.ticketFull
        ? `<img src="${esc(ART.ticketFull)}" alt="不吱岛永久扭蛋券" onerror="this.hidden=true" style="display:block;width:min(300px,100%);height:auto;margin:8px auto;object-fit:contain">`
        : '';
      openModal('我的钱包', `
        <div class="line"><span>金币余额</span><span class="reward">${coinIcon()}<strong>${state.me?.coins ?? 0}</strong></span></div>
        <div class="line"><span>永久扭蛋券</span><span class="reward">${ticketIcon()}<strong>${state.tickets} 张</strong></span></div>
        <div class="line"><span>啾币累计（线下周边池）</span><strong>${sum.jiubiTotal || 0}</strong></div>
        <div class="line"><span>活动补签次数</span><strong>${sum.makeupTotal || 0} 次</strong></div>
        ${fullTkHtml}
        <h3>最近账本流水</h3>
        ${ledger.length ? ledger.map((r) => `<div class="line"><span>${esc(r.reason)}</span><strong>${r.amount > 0 ? '+' : ''}${r.amount} 金币</strong></div>`).join('') : '<p>暂无流水记录。</p>'}
        <div class="actions"><a class="cta" href="/winter-gacha.html">前往冬日扭蛋屋 ↗</a><button type="button" class="pill" id="w-dr-close">收起</button></div>
      `, true);
      $('#w-dr-close').onclick = closeModal;
      return;
    }

    if (idx === 1) {
      // 背包 + 岛民收件箱
      const u = cos?.unlocked || {};
      const badges = u.badges || [];
      const souvenirs = u.souvenirs || [];
      const pendingMail = state.mail.filter((m) => !m.claimed);
      openModal('我的背包与收件箱', `
        <div class="line"><span>永久扭蛋券</span><strong>× ${state.tickets}</strong></div>
        <div class="line"><span>已解锁装扮</span><button type="button" class="pill" id="w-bag-cos">头像框 ${(u.avatarFrames || []).length} · 勋章 ${(u.medals || []).length}（去佩戴）</button></div>
        <h3>我的徽章与纪念品</h3>
        ${[...badges,...souvenirs].map((x,i) => `<div class="line">
          ${(x.image || x.thumb) ? `<button type="button" class="iv-bag" data-bag-view="${i}"><img alt="" src="${esc(x.image || x.thumb)}">${esc(x.name)}</button>` : `<span>${esc(x.name)}</span>`}
          <strong>× ${x.quantity}</strong></div>`).join('')}
        ${state.islandItems.map((x) => `<div class="line"><span>✦ ${esc(x.itemName || x.name)}</span><strong>× ${x.quantity || 1}</strong></div>`).join('')}
        ${(!badges.length && !souvenirs.length && !state.islandItems.length) ? '<p>暂未获得纪念品，前往扭蛋屋收集吧。</p>' : ''}
        <h3>💌 岛民收件箱（待领取 ${pendingMail.length} 封）</h3>
        ${state.mail.length ? state.mail.slice(0, 10).map((m) => `
          <div class="line">
            <div><strong>${esc(m.title)}</strong><div style="font-size:0.82em;opacity:0.8">${esc(m.body)}</div></div>
            ${m.claimed ? '<span>已领取</span>' : `<button type="button" class="cta" data-claim-mail="${m.id}">领取</button>`}
          </div>
        `).join('') : '<p>收件箱暂无来信。</p>'}
        <div class="actions"><button type="button" class="pill" id="w-dr-close">收起</button></div>
      `, true);
      $('#w-dr-close').onclick = closeModal;
      $('#w-bag-cos').onclick = openCosmeticsDrawer;
      dlg().querySelectorAll('[data-bag-view]').forEach(button => {
        const item = [...badges,...souvenirs][Number(button.dataset.bagView)];
        button.onclick = () => window.IslandCollection.show({
          name:item.name,image:item.image || item.thumb,meta:'已拥有 × '+item.quantity,notes:[item.description]
        },button);
      });
      dlg().querySelectorAll('[data-claim-mail]').forEach((b) => {
        b.onclick = async () => {
          b.disabled = true;
          try {
            await api('island-mail/claim', { id: Number(b.dataset.claimMail) });
            await refreshAll();
            openDrawer(1);
            toast('信件奖励已领取');
          } catch (err) {
            toast(err.message);
            b.disabled = false;
          }
        };
      });
      return;
    }

    if (idx === 2) {
      // 收藏 + 我的创作工坊
      const inv = state.me?.inventory || [];
      const works = state.center?.works || [];
      openModal('我的收藏与创作', `
        <div class="line"><span>星海回忆卡（种类 / 总数）</span><strong>${inv.length} 种 / ${(state.me?.draws || []).length} 张</strong></div>
        <div class="actions" style="margin:0.6em 0">
          <a class="cta" href="/collection.html">打开回忆收藏室 ↗</a>
          <a class="pill" href="/draw.html">前往肥啾邮局 ↗</a>
        </div>
        <h3>🎨 我的创作草稿与投稿（${works.length} 篇）</h3>
        ${works.length ? works.slice(0, 8).map((w) => `<div class="line"><span>${esc(w.title)}</span><small>${esc(w.status === 'submitted' ? '已投稿待审' : '草稿')}</small></div>`).join('') : '<p>还没有保存创作草稿。</p>'}
        <form id="w-work-form" style="margin-top:0.8em">
          <input id="w-work-title" maxlength="80" required placeholder="新作品标题">
          <textarea id="w-work-body" maxlength="5000" required placeholder="记录故事、世界观或作品说明…"></textarea>
          <div class="actions">
            <button type="submit" class="pill" data-st="draft">保存草稿</button>
            <button type="submit" class="cta" data-st="submitted">提交待审作品</button>
          </div>
        </form>
      `, true);
      let submitStatus = 'draft';
      dlg().querySelectorAll('#w-work-form [data-st]').forEach((b) => {
        b.onclick = () => { submitStatus = b.dataset.st; };
      });
      $('#w-work-form').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await api('resident/work', {
            title: $('#w-work-title').value.trim(),
            kind: 'story',
            body: $('#w-work-body').value.trim(),
            status: submitStatus,
          });
          await refreshAll();
          openDrawer(2);
          toast(submitStatus === 'submitted' ? '作品已提交待审' : '草稿已保存');
        } catch (err) {
          toast(err.message);
        }
      };
      return;
    }

    if (idx === 3) {
      // 订单（含实体周边核销凭证码与发货状态）
      const vLabels = { pending: '待核销', shipped: '已发货', completed: '已完成', cancelled: '已取消' };
      openModal('我的兑换订单', `
        ${state.orders.length ? state.orders.map((o) => {
          const v = o.voucher;
          const vHtml = v
            ? `<div style="margin-top:4px;font-size:0.84em;color:#24487c">📦 核销码：<strong style="font-family:monospace;letter-spacing:.06em">${esc(v.code)}</strong> · ${esc(vLabels[v.status || 'pending'] || v.status)}${v.note ? `（${esc(v.note)}）` : ''}</div>`
            : '';
          return `
          <div class="line">
            <div><strong>${esc(o.product?.name || o.productId)} × ${o.quantity}</strong><div style="font-size:0.8em;opacity:0.75">${esc(bjDate(o.createdAt))}</div>${vHtml}</div>
            <strong>${(o.totalTenths || 0) / 10} 金币</strong>
          </div>`;
        }).join('') : '<p>暂无周边兑换订单。</p>'}
        <div class="actions"><a class="cta" href="/winter-shop.html">前往岛民 OC 周边商店 ↗</a><button type="button" class="pill" id="w-dr-close">收起</button></div>
      `, true);
      $('#w-dr-close').onclick = closeModal;
      return;
    }

    if (idx === 4) {
      // 回忆
      const checkins = (state.me?.checkins || []).slice(0, 10);
      const titles = cos?.titles?.owned || [];
      openModal('我的岛屿回忆', `
        <div class="line"><span>首次登岛</span><strong>${esc(bjDate(state.me?.created_at) || '—')}</strong></div>
        <div class="line"><span>累计签到</span><strong>${(state.me?.checkins || []).length} 天</strong></div>
        ${state.wish ? `<div class="line"><span>冬日星愿（${esc({ pending: '待审核', approved: '已挂树', rejected: '未通过' }[state.wish.state] || state.wish.state)}）</span><span>${esc(state.wish.message)}</span></div>` : ''}
        <h3>已解锁头衔</h3>
        ${titles.length ? titles.map((t) => `<div class="line"><span>✦ ${esc(t.name)}</span><small>${esc(bjDate(t.grantedAt))}</small></div>`).join('') : '<p>暂未解锁头衔。</p>'}
        <h3>近期签到足迹</h3>
        ${checkins.length ? checkins.map((d) => `<div class="line"><span>${esc(d)}</span><strong>✓ 已签到</strong></div>`).join('') : '<p>暂无签到记录。</p>'}
        <div class="actions"><a class="cta" href="/winter-checkin.html">打开七日签到手账 ↗</a><button type="button" class="pill" id="w-dr-close">收起</button></div>
      `, true);
      $('#w-dr-close').onclick = closeModal;
    }
  }

  function render() {
    const root = $('#space-root');
    if (!root) return;

    const headerHtml = `
      <header class="wduo-header">
        <span class="back-link"><span>个人空间</span><span class="sep">·</span><span style="font-weight:500;opacity:.82">临窗收藏桌</span></span>
        ${state.loggedIn && state.verified ? `<button type="button" class="icon-btn" id="w-btn-cos" aria-label="岛民身份与装扮" title="岛民身份与装扮">${ico(7)}</button>` : ''}
        ${state.loggedIn ? `<button type="button" class="icon-btn" id="w-btn-set" aria-label="账号与密码设置" title="账号与密码设置">${ico(6)}</button>` : ''}
      </header>
    `;

    if (!state.loggedIn) {
      root.innerHTML = headerHtml + `
        <main class="wduo-main" style="justify-content:center">
          <section class="glass auth-card">
            <h2>岛民空间 · 临窗收藏桌</h2>
            <p>请先登录你的岛民通行证，即可打开专属通行证卡座、佩戴头像框/勋章/头衔、管理收藏与钱包。</p>
            <div class="actions">
              <a class="cta" href="/passport.html">前往登岛处登录 ↗</a>
              <a class="pill" href="/">返回首页</a>
            </div>
          </section>
        </main>
      `;
      return;
    }

    if (!state.verified) {
      root.innerHTML = headerHtml + `
        <main class="wduo-main" style="justify-content:center">
          <section class="glass auth-card">
            <h2>欢迎回来，${esc(state.me?.nickname || '')}</h2>
            <p>当前账号尚未完成岛民认证，临窗收藏桌与装扮功能仅对已认证的正式岛民开放。</p>
            <div class="actions">
              <a class="cta" href="/passport.html#membershipApplication">前往申请岛民认证 ↗</a>
              <button type="button" class="pill" id="w-unver-set">账号设置 / 退出</button>
            </div>
          </section>
        </main>
      `;
      $('#w-unver-set').onclick = openSettingsModal;
      if ($('#w-btn-set')) $('#w-btn-set').onclick = openSettingsModal;
      return;
    }

    const id = currentIdentity();
    const medals = (id.medals || []).slice(0, 3);
    const medalSlots = [0, 1, 2].map((i) => {
      const m = medals[i];
      if (m) {
        return `<button type="button" class="medal" data-medal-view="${i}" title="${esc(m.name)}" aria-label="已佩戴勋章：${esc(m.name)}">${m.image ? `<img src="${esc(m.image)}" alt="${esc(m.name)}" draggable="false">` : `<span>${esc(m.name.slice(0, 2))}</span>`}</button>`;
      }
      return `<button type="button" class="medal empty" data-open-cos="1" title="点击佩戴勋章" aria-label="空勋章位">+ 勋章</button>`;
    }).join('');

    const titleLabel = id.title?.name || '点击佩戴头衔';
    const titleContent = id.title?.plateImage
      ? `<span style="display:inline-flex;align-items:center;justify-content:center;padding:3px 16px;border-radius:999px;font-weight:700;color:#203c68;background:url('${esc(id.title.plateImage)}') center/100% 100% no-repeat">${esc(titleLabel)}</span>`
      : esc(titleLabel);
    const days = daysSince(state.me?.created_at);
    const checkinDays = (state.me?.checkins || []).length;
    const cardCount = (state.me?.draws || []).length;

    root.innerHTML = headerHtml + `
      <main class="wduo-main">
        <div class="stand">
          <button type="button" class="cardbtn" id="w-open-pass" aria-label="查看我的岛民通行证">${passMarkup(state.passFace, false)}</button>
          <button type="button" class="bird" id="w-chirp" aria-label="与肥啾互动"><img src="${esc(ART.bird)}" alt="红围巾肥啾" draggable="false"></button>
        </div>
        <section class="glass profile" aria-label="岛民档案与装扮">
          <div class="line">
            <strong class="nick">${esc(id.nickname)}</strong>
            <button type="button" class="pill" id="w-edit-prof">编辑资料</button>
          </div>
          <button type="button" class="title-btn" id="w-title-btn">﹏　${titleContent} · 登岛第 ${days} 天　﹏</button>
          <div class="badges" aria-label="展示勋章（最多 3 枚）">${medalSlots}</div>
          <div class="stats">
            <button type="button" data-drawer="4">签到 ${checkinDays} 天</button>
            <button type="button" data-drawer="2">藏卡 ${cardCount} 张</button>
            <button type="button" data-drawer="0">扭蛋券 ${state.tickets} 张</button>
          </div>
        </section>
      </main>
      <nav class="glass wduo-dock" aria-label="岛民空间功能栏">
        ${DOCK_NAMES.map((name, i) => `<button type="button" data-drawer="${i}">${ico(i)} ${name}</button>`).join('')}
      </nav>
    `;

    $('#w-btn-cos').onclick = openCosmeticsDrawer;
    $('#w-btn-set').onclick = openSettingsModal;
    const standBtn = $('#w-open-pass');
    standBtn.onclick = openPassModal;
    if (!reduce && standBtn) {
      standBtn.onpointermove = (e) => {
        const rect = standBtn.getBoundingClientRect();
        const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        const rx = (0.5 - py) * 14;
        const ry = (px - 0.5) * 18;
        standBtn.style.transform = `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg) translateZ(6px)`;
        const pEl = standBtn.querySelector('.pass');
        if (pEl) {
          pEl.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
          pEl.style.setProperty('--my', (py * 100).toFixed(1) + '%');
          pEl.style.setProperty('--sheen-op', '1');
        }
      };
      standBtn.onpointerleave = () => {
        standBtn.style.transform = '';
        const pEl = standBtn.querySelector('.pass');
        if (pEl) pEl.style.setProperty('--sheen-op', '0');
      };
    }
    $('#w-edit-prof').onclick = openCosmeticsDrawer;
    $('#w-title-btn').onclick = openCosmeticsDrawer;
    $('#w-chirp').onclick = () => {
      anim($('#w-chirp'), [{}, { translate: '0 -26%', rotate: '-9deg' }, { translate: '0 0', scale: '1.08 .92' }, {}]);
      toast(`啾！欢迎回家，${id.nickname}`);
    };
    root.querySelectorAll('[data-open-cos]').forEach((b) => { b.onclick = openCosmeticsDrawer; });
    root.querySelectorAll('[data-medal-view]').forEach(button => {
      const medal = medals[Number(button.dataset.medalView)];
      button.onclick = () => medal.image ? window.IslandCollection.show({
        name:medal.name,image:medal.image,meta:'展示勋章 · 已佩戴',
        action:{label:'管理佩戴',run:openCosmeticsDrawer}
      },button) : openCosmeticsDrawer();
    });
    root.querySelectorAll('[data-drawer]').forEach((b) => { b.onclick = () => openDrawer(Number(b.dataset.drawer)); });
  }

  function startSnow() {
    const cv = $('#snow-cv');
    if (!cv || reduce) return;
    const ctx = cv.getContext('2d');
    const flakes = Array.from({ length: 65 }, () => [Math.random(), Math.random(), Math.random() * 2 + 0.6]);
    function tick(t) {
      if (cv.width !== innerWidth || cv.height !== innerHeight) {
        cv.width = innerWidth;
        cv.height = innerHeight;
      }
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = '#ffffffbe';
      for (const [x, y, r] of flakes) {
        ctx.beginPath();
        ctx.arc(x * cv.width + Math.sin(t / 3200 + y * 35) * 16, (y * cv.height + t * r * 0.015) % cv.height, r, 0, 7);
        ctx.fill();
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  applyArtVars();
  startSnow();
  loadManifest().then(() => refreshAll());
})();
