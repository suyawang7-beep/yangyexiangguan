(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const PAGE_SIZE = 8;
  const KIND_LABELS = { avatar_frame: '头像框', medal: '勋章', title: '头衔', makeup_checkin: '七日补签卡', souvenir: '纪念品', badge: '徽章', jiubi: '啾币', coins: '金币' };
  const UNIQUE_COSMETICS = new Set(['avatar_frame', 'medal', 'title']);
  const PRICE_BANDS = {
    all: () => true,
    '0-500': price => price <= 500,
    '500-1000': price => price > 500 && price <= 1000,
    '1000-2000': price => price > 1000 && price <= 2000,
    '2000+': price => price > 2000
  };
  const token = () => sessionStorage.getItem('buzhi-online-token') || '';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  function reqId() {
    if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
    if (globalThis.crypto?.getRandomValues) {
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      return 'ws-' + [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    }
    return 'ws-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  let items = [], ocs = [], categories = [], inventoryMap = new Map(), residentIdentity = null;
  let activeCat = 'all', activeOc = 'all', priceBand = 'all', activeEdition = 'all', search = '';
  let currentPage = 1, selectedKey = null, busy = false, serverTime = '';

  async function api(path, body, needAuth = false) {
    const headers = {};
    if (body || needAuth) {
      const t = token();
      if (!t) throw Object.assign(Error('请先登录已认证岛民账号'), { status: 401 });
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

  function ocName(id) { return ocs.find(o => o.id === id)?.name || ''; }
  function ocNames(list) { return (list || []).map(ocName).filter(Boolean); }
  function priceOf(item) { return (item.priceTenths || 0) / 10; }
  function editionText(item) { return item.edition === 'limited' ? (item.editionLabel || '限定') : '常驻'; }

  function filteredItems() {
    const q = search.trim().toLowerCase();
    return items.filter(item => {
      if (activeCat !== 'all' && item.categoryId !== activeCat) return false;
      if (activeOc !== 'all' && !(item.ocIds || []).includes(activeOc)) return false;
      if (activeEdition !== 'all' && (item.edition || 'regular') !== activeEdition) return false;
      if (!(PRICE_BANDS[priceBand] || PRICE_BANDS.all)(priceOf(item))) return false;
      if (q) {
        const hay = [item.name, item.description, item.notes, item.series, item.categoryName, item.editionLabel, ...ocNames(item.ocIds)].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function offerStatus(item) {
    if (!item.offerId) return { buyable: false, text: '仅展示' };
    if (item.remaining <= 0) return { buyable: false, text: '已售罄' };
    return { buyable: true, text: priceOf(item) + ' 金币 · 剩 ' + item.remaining + ' 件' };
  }

  function renderCats() {
    const box = $('cats');
    box.replaceChildren();
    const list = [{ id: 'all', name: '全部', icon: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>' },
      ...categories.map(c => ({ id: c.id, name: c.name, icon: '<path d="M4 7.5l8-4 8 4-8 4z"/><path d="M4 7.5v9l8 4 8-4v-9"/>' }))];
    for (const c of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cat-btn';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(c.id === activeCat));
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + c.icon + '</svg><span>' + esc(c.name) + '</span>';
      b.onclick = () => { activeCat = c.id; currentPage = 1; selectedKey = null; renderAll(); };
      box.append(b);
    }
  }

  function renderOcFilter() {
    const sel = $('oc-filter');
    const current = activeOc;
    sel.replaceChildren(new Option('全部岛民 OC', 'all'));
    for (const oc of ocs) sel.append(new Option(oc.name, oc.id));
    sel.value = ocs.some(o => o.id === current) ? current : 'all';
  }

  function renderEditionFilter() {
    const box = $('edition-filter');
    box.replaceChildren();
    for (const [id, label] of [['all', '全部'], ['regular', '常驻'], ['limited', '限定']]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'edition-btn';
      b.setAttribute('aria-pressed', String(activeEdition === id));
      b.textContent = label;
      b.onclick = () => { activeEdition = id; currentPage = 1; selectedKey = null; renderAll(); };
      box.append(b);
    }
  }

  function emptyState() {
    return '<div class="pool-empty"><div class="pool-empty-art" aria-hidden="true"></div><h3>还没有符合条件的 OC 周边</h3><p>换个筛选条件，或等待岛主上架新的岛民原创周边。</p></div>';
  }

  function renderGrid() {
    const list = filteredItems();
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    const start = (currentPage - 1) * PAGE_SIZE;
    const pageItems = list.slice(start, start + PAGE_SIZE);
    if (!pageItems.some(x => x.id === selectedKey)) selectedKey = pageItems[0]?.id || null;
    const grid = $('grid');
    grid.replaceChildren();
    if (!pageItems.length) grid.innerHTML = emptyState();
    for (const item of pageItems) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'item-card';
      card.setAttribute('aria-pressed', String(item.id === selectedKey));
      card.setAttribute('aria-label', item.name);
      const owned = inventoryMap.get(item.productId) || 0;
      const st = offerStatus(item);
      const tags = [item.remaining <= 0 ? '已售罄' : priceOf(item) + ' 金币', ...(item.ocIds || []).slice(0, 2).map(ocName).filter(Boolean)];
      card.innerHTML =
        '<span class="item-number">' + esc(item.categoryName || '周边') + '</span>' +
        '<span class="item-check" aria-hidden="true">✓</span>' +
        '<div class="item-art"><img alt="' + esc(item.name) + '" src="' + esc(item.art) + '" loading="lazy"></div>' +
        '<span class="item-name">' + esc(item.name) + '</span>' +
        '<span class="item-tags">' +
          '<span class="item-tag edition-' + esc(item.edition || 'regular') + '">' + esc(editionText(item)) + '</span>' +
          (owned ? '<span class="item-tag owned">已拥有 × ' + owned + '</span>' : '') +
          '<span class="item-tag">' + esc(tags[0]) + '</span>' +
        '</span>' +
        (tags.length > 1 ? '<span class="item-oc">' + esc(tags.slice(1).join(' · ')) + '</span>' : '');
      const img = card.querySelector('img');
      img.onerror = () => { img.onerror = null; img.src = item.fallbackArt; };
      card.onclick = () => {
        if (matchMedia('(max-width: 860px)').matches) { openDetail(item); return; }
        selectedKey = item.id;
        grid.querySelectorAll('.item-card').forEach(el => el.setAttribute('aria-pressed', String(el === card)));
        renderTicket();
      };
      grid.append(card);
    }
    const pager = $('pager');
    pager.replaceChildren();
    if (totalPages <= 1) return;
    const prev = document.createElement('button');
    prev.type = 'button'; prev.textContent = '<'; prev.setAttribute('aria-label', '上一页');
    prev.disabled = currentPage <= 1;
    prev.onclick = () => { currentPage--; selectedKey = null; renderGrid(); renderTicket(); };
    pager.append(prev);
    for (let p = 1; p <= totalPages; p++) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = String(p);
      if (p === currentPage) b.setAttribute('aria-current', 'page');
      b.onclick = () => { currentPage = p; selectedKey = null; renderGrid(); renderTicket(); };
      pager.append(b);
    }
    const next = document.createElement('button');
    next.type = 'button'; next.textContent = '>'; next.setAttribute('aria-label', '下一页');
    next.disabled = currentPage >= totalPages;
    next.onclick = () => { currentPage++; selectedKey = null; renderGrid(); renderTicket(); };
    pager.append(next);
  }

  function renderTicket() {
    const item = filteredItems().find(x => x.id === selectedKey);
    const img = $('t-img');
    if (!item) {
      img.removeAttribute('src'); img.hidden=true;
      $('t-name').textContent = '暂无周边';
      $('t-sub').textContent = '';
      $('t-detail').disabled = true;
      $('t-detail').onclick = null;
      return;
    }
    img.hidden=false; img.src = item.art; img.alt = item.name;
    img.onerror = () => { img.onerror = null; img.src = item.fallbackArt; };
    $('t-name').textContent = item.name;
    const owned = inventoryMap.get(item.productId) || 0;
    const names = ocNames(item.ocIds);
    $('t-sub').textContent = offerStatus(item).text + ' · ' + editionText(item) + (names.length ? ' · ' + names.join('、') : '') + (owned ? ' · 已拥有 × ' + owned : '');
    $('t-detail').disabled = false;
    $('t-detail').onclick = () => openDetail(item);
  }

  const PENDING_ORDER_KEY = 'buzhi-winter-pending-order';
  function readPendingOrder() {
    try {
      const raw = JSON.parse(sessionStorage.getItem(PENDING_ORDER_KEY) || 'null');
      const curTok = token().slice(0, 12);
      if (raw && raw.requestId && raw.offerId && raw.quoteId && Number.isSafeInteger(raw.quantity) && raw.tokenPrefix === curTok) return raw;
    } catch {}
    return null;
  }
  function savePendingOrder(rec) {
    try {
      if (rec) sessionStorage.setItem(PENDING_ORDER_KEY, JSON.stringify(rec));
      else sessionStorage.removeItem(PENDING_ORDER_KEY);
    } catch {}
  }
  function isUncertainError(e) { return !e || !e.status || e.name === 'TimeoutError' || e.name === 'TypeError' || e.name === 'AbortError'; }

  function renderPendingBanner() {
    const pending = readPendingOrder();
    const banner = $('pending-banner');
    if (!pending) { banner.replaceChildren(); banner.hidden = true; return; }
    banner.hidden = false;
    banner.replaceChildren();
    banner.append(document.createTextNode('检测到未确认兑换：「' + pending.itemName + '」× ' + pending.quantity + '（' + (pending.totalTenths / 10) + ' 金币），请先核实结果再发起新兑换。 '));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '核实上次兑换结果';
    btn.onclick = () => verifyPendingOrder(null);
    banner.append(btn);
  }

  function renderTryOnPreview(item) {
    if (!UNIQUE_COSMETICS.has(item.kind)) return '';
    const nick = residentIdentity?.nickname || '不吱岛民';
    const avUrl = residentIdentity?.avatarUrl || null;
    const curFrame = item.kind === 'avatar_frame' ? item.art : (residentIdentity?.avatarFrame?.image || null);
    const avInner = avUrl ? '<img class="try-av-img" src="' + esc(avUrl) + '" alt="">' : '<span class="try-av-char">' + esc(Array.from(nick)[0] || '岛') + '</span>';
    const frameHtml = curFrame ? '<img class="try-av-frame" src="' + esc(curFrame) + '" alt="">' : '';
    const titleHtml = item.kind === 'title'
      ? '<span class="try-title-pill">✦ ' + esc(item.name) + '</span>'
      : (residentIdentity?.title?.name ? '<span class="try-title-pill">✦ ' + esc(residentIdentity.title.name) + '</span>' : '');
    const medalHtml = item.kind === 'medal'
      ? '<div class="try-medal-row"><span class="try-medal-chip"><img src="' + esc(item.art) + '" alt=""><span>' + esc(item.name) + '</span></span></div>' : '';
    return '<div class="d-tryon" aria-label="装扮试穿预览"><div class="try-kicker">✨ 实时试穿预览（购买后自动入收藏/衣架）</div><div class="try-body"><div class="try-av">' + avInner + frameHtml + '</div><div class="try-info"><strong>' + esc(nick) + '</strong>' + titleHtml + medalHtml + '</div></div></div>';
  }

  function openDetail(item) {
    const dlg = $('detail-dialog'), body = $('d-body');
    const owned = inventoryMap.get(item.productId) || 0;
    const st = offerStatus(item);
    const pending = readPendingOrder();
    const isUniqueCos = UNIQUE_COSMETICS.has(item.kind);
    const isPhysical = item.fulfillment === 'physical';
    const names = ocNames(item.ocIds);
    const pills = [
      item.categoryName || '周边',
      editionText(item),
      KIND_LABELS[item.kind] || '周边',
      isPhysical ? '📦 实物周边 · 核销码' : '✦ 虚拟发放',
      ...(item.rarity ? ['稀有度 ' + item.rarity] : []),
      ...(item.series ? [item.series] : []),
      ...(owned ? ['已拥有 × ' + owned] : [])
    ];
    body.innerHTML =
      '<div class="d-art"><img id="d-main-img" alt="' + esc(item.name) + '" src="' + esc(item.art) + '">' +
      (item.backArt ? '<button type="button" class="d-flip-btn" id="d-flip-btn">翻看背面</button>' : '') + '</div>' +
      '<h2 class="item-name" style="text-align:center;margin:0">' + esc(item.name) + '</h2>' +
      '<div class="d-meta">' + pills.map(p => '<span class="d-pill">' + esc(p) + '</span>').join('') + '</div>' +
      (names.length ? '<div class="d-oc-row">' + names.map(n => '<span class="d-oc">✦ ' + esc(n) + '</span>').join('') + '</div>' : '') +
      renderTryOnPreview(item) +
      (isPhysical ? '<p class="d-phy-note">📦 实物周边：下单扣费后自动生成唯一核销凭证码（保存在个人空间订单），凭码联系岛主发货/核销。</p>' : '') +
      '<div class="d-desc">' + esc(item.description || '该周边暂无附加说明。') + '</div>' +
      (item.notes ? '<div class="d-notes"><strong>兑换须知</strong><br>' + esc(item.notes).replace(/\n/g, '<br>') + '</div>' : '') +
      '<div class="d-buy" id="d-buy"></div>' +
      '<p class="d-status" id="d-status" role="status"></p>';
    const img = $('d-main-img');
    img.onerror = () => { img.onerror = null; img.src = item.fallbackArt; };
    if (item.backArt && $('d-flip-btn')) {
      let showingBack = false;
      $('d-flip-btn').onclick = () => { showingBack = !showingBack; img.src = showingBack ? item.backArt : item.art; $('d-flip-btn').textContent = showingBack ? '翻回正面' : '翻看背面'; };
    }
    const buyBox = $('d-buy');
    if (pending) {
      buyBox.innerHTML = '<p class="d-status">存在未确认订单：「' + esc(pending.itemName) + '」× ' + pending.quantity + '（' + (pending.totalTenths / 10) + ' 金币），已锁定新交易，请先用原请求编号核实结果。</p><button class="detail-button" type="button" id="verify-pending-btn">核实上次兑换结果</button>';
      $('verify-pending-btn').onclick = () => verifyPendingOrder($('d-status'));
    } else if (isUniqueCos && owned > 0) {
      buyBox.innerHTML = '<p class="d-status" style="color:#2b6a4f;font-weight:700">✓ 你已拥有此装扮，无需重复购买。</p><a class="detail-button" href="/resident.html#wardrobe" style="text-decoration:none;text-align:center">前往个人空间衣架佩戴 ↗</a>';
    } else if (item.offerId && st.buyable) {
      const maxQty = isUniqueCos ? 1 : Math.max(1, Math.min(item.perUserLimit || 1, item.remaining || 1, 100));
      buyBox.innerHTML = '<div class="d-qty"><span>' + esc(st.text) + ' · 每人限购 ' + (isUniqueCos ? 1 : item.perUserLimit) + ' 件</span>' + (isUniqueCos ? '' : '<label>数量 <input id="buy-qty" type="number" min="1" max="' + maxQty + '" value="1"></label>') + '</div><button class="detail-button" type="button" id="buy-btn">' + (isPhysical ? '报价并兑换核销码' : '报价并兑换') + '</button>';
      $('buy-btn').onclick = () => runCheckout(item);
    } else if (item.offerId) {
      buyBox.innerHTML = '<p class="d-status" style="color:#8a5218;font-weight:700">该周边当前已售罄，等待岛主补货。</p>';
    } else {
      buyBox.innerHTML = '<p class="d-status">该周边暂未开放商店直购。</p>';
    }
    dlg.showModal();
  }

  async function verifyPendingOrder(outEl) {
    if (busy) return;
    const pending = readPendingOrder();
    if (!pending) return;
    const out = outEl || $('pending-banner') || $('banner');
    busy = true;
    const vBtn = $('verify-pending-btn');
    if (vBtn) vBtn.disabled = true;
    out.textContent = '正在用原请求编号与原报价核实上次兑换结果…';
    try {
      const r = await api('winter/shop/buy', { offerId: pending.offerId, quantity: pending.quantity, quoteId: pending.quoteId, requestId: pending.requestId }, true);
      savePendingOrder(null);
      await loadData(); renderAll();
      out.textContent = '已核实兑换成功：「' + (r.product?.name || pending.itemName) + '」× ' + r.quantity + '，当前余额 ' + r.coins + ' 金币（未重复扣费）。';
    } catch (e) {
      if (isUncertainError(e)) {
        out.textContent = '网络仍不稳定，已继续锁定原请求编号，请稍后再次点击核实，切勿重复下单。';
      } else {
        try {
          const ordRes = await api('winter/orders', null, true);
          const matched = (ordRes.items || []).find(o => o.requestId === pending.requestId);
          savePendingOrder(null);
          await loadData(); renderAll();
          out.textContent = matched ? '已从订单记录核实成功：「' + (matched.product?.name || pending.itemName) + '」× ' + matched.quantity + '（未重复扣费）。' : '已核实上次请求未成单（' + e.message + '），现在可以重新报价兑换。';
        } catch {
          out.textContent = '暂无法核实历史订单，已保持锁定原请求，请稍后重试。';
        }
      }
    } finally {
      busy = false;
      if (vBtn) vBtn.disabled = false;
      renderPendingBanner();
    }
  }

  async function runCheckout(item) {
    if (busy) return;
    const out = $('d-status');
    if (readPendingOrder()) { await verifyPendingOrder(out); return; }
    const qty = Math.max(1, Number($('buy-qty')?.value || 1));
    if (!token()) { out.textContent = '请先前往登岛处登录已认证岛民账号。'; return; }
    busy = true;
    const btn = $('buy-btn');
    if (btn) btn.disabled = true;
    out.textContent = '正在向服务器获取实时报价…';
    let pendingRec = null;
    try {
      const q = await api('winter/shop/quote', { offerId: item.offerId, quantity: qty }, true);
      if (!confirm('确认消耗 ' + (q.totalTenths / 10) + ' 金币兑换「' + item.name + '」× ' + q.quantity + '？')) { out.textContent = '已取消兑换。'; return; }
      pendingRec = { requestId: reqId(), offerId: q.offerId, quantity: q.quantity, quoteId: q.quoteId, totalTenths: q.totalTenths, itemName: item.name, tokenPrefix: token().slice(0, 12), createdAt: Date.now() };
      savePendingOrder(pendingRec);
      out.textContent = '正在原子结算并入库…';
      const r = await api('winter/shop/buy', { offerId: pendingRec.offerId, quantity: pendingRec.quantity, quoteId: pendingRec.quoteId, requestId: pendingRec.requestId }, true);
      savePendingOrder(null);
      await loadData(); renderAll();
      const buyBox = $('d-buy');
      if (r.voucher?.code && buyBox) {
        buyBox.innerHTML = '<div class="d-voucher"><div><strong>📦 实物周边核销凭证码</strong></div><div class="d-voucher-code">' + esc(r.voucher.code) + '</div><div style="font-size:12px;color:#576c8a">已自动保存至「个人空间 · 订单」，凭此码联系岛主核销发货。</div><div style="display:flex;gap:8px;justify-content:center;margin-top:8px"><button type="button" class="detail-button" id="copy-voucher-btn">复制核销码</button><a class="detail-button" href="/resident.html" style="text-decoration:none">查看我的订单 ↗</a></div></div>';
        $('copy-voucher-btn').onclick = () => { navigator.clipboard?.writeText(r.voucher.code).then(() => { $('copy-voucher-btn').textContent = '已复制 ✓'; }).catch(() => {}); };
      } else if (UNIQUE_COSMETICS.has(item.kind) && buyBox) {
        buyBox.innerHTML = '<a class="detail-button" href="/resident.html#wardrobe" style="text-decoration:none;text-align:center">立即前往衣架佩戴 ↗</a>';
      } else if (item.kind === 'makeup_checkin' && buyBox) {
        buyBox.innerHTML = '<a class="detail-button" href="/winter-checkin.html" style="text-decoration:none;text-align:center">前往七日签到补签 ↗</a>';
      }
      out.textContent = '兑换成功！已获得「' + item.name + '」× ' + r.quantity + '，当前余额 ' + r.coins + ' 金币。';
    } catch (e) {
      if (pendingRec && isUncertainError(e)) {
        out.textContent = '网络超时或响应丢失，已保留原请求编号并锁定新交易；请点击「核实上次兑换结果」确认，不会重复扣费。';
        renderPendingBanner();
        openDetail(item);
        $('d-status').textContent = '网络超时或响应丢失，已保留原请求编号并锁定新交易；请点击「核实上次兑换结果」确认。';
      } else {
        if (pendingRec) savePendingOrder(null);
        out.textContent = e.message;
      }
    } finally {
      busy = false;
      if (btn) btn.disabled = false;
    }
  }

  $('d-close').onclick = () => $('detail-dialog').close();
  $('detail-dialog').onclick = e => { if (e.target === $('detail-dialog')) $('detail-dialog').close(); };

  function renderAll() {
    renderCats(); renderOcFilter(); renderEditionFilter(); renderGrid(); renderTicket(); renderPendingBanner();
    const active = [activeCat !== 'all', activeOc !== 'all', priceBand !== 'all', activeEdition !== 'all', !!search.trim()].filter(Boolean).length;
    const total = items.length, visible = filteredItems().length;
    $('banner').textContent = '岛民原创 OC 长期收藏商店 · 共 ' + total + ' 款周边' + (active ? ' · 当前筛选 ' + visible + ' 款（' + active + ' 项条件）' : '');
  }

  async function loadAssetOverrides() {
    try {
      const r = await fetch('/api/assets-manifest', { cache: 'no-store' });
      if (!r.ok) return;
      const m = await r.json();
      const set = (key, cssVar) => {
        if (m.assets?.[key]) {
          const url = '/assets/' + key + '?v=' + (m.versions?.[key] || 1);
          document.documentElement.style.setProperty(cssVar, 'url("' + url + '")');
        }
      };
      set('decor/winter-office-sea.webp', '--shop-sea');
      set('decor/oc-shop-background.webp', '--shop-bg-art');
      set('decor/oc-shop-background-mobile.webp', '--shop-bg-art-mobile');
      set('decor/oc-shop-hero.webp', '--shop-hero-art');
      set('decor/oc-shop-shelf.webp', '--shop-shelf-art');
      set('decor/oc-shop-empty.webp', '--shop-empty-art');
    } catch {}
  }

  async function syncWinterTheme() {
    try {
      const fest = await api('winter/festival');
      const isPearl = !!fest?.pearl;
      document.body.classList.toggle('winter-pearl', isPearl);
      document.documentElement.classList.toggle('winter-on', isPearl);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', isPearl ? '#edf3fc' : '#d5efed');
    } catch {}
  }

  async function loadData() {
    const [catalog, ocList] = await Promise.all([
      api('winter/shop/catalog'),
      api('oc').catch(() => [])
    ]);
    serverTime = catalog.serverTime || '';
    categories = catalog.categories || [];
    items = (catalog.items || []).map((p, idx) => {
      const fallbackIdx = String((idx % 24) + 1).padStart(2, '0');
      const fallbackArt = p.kind === 'makeup_checkin' ? '/assets/decor/makeup-card-full.webp' : '/assets/winter-pool/icons/' + fallbackIdx + '.png';
      return {
        ...p,
        key: p.id,
        art: p.assets?.thumb || p.assets?.front || fallbackArt,
        backArt: p.assets?.back || null,
        isFallback: !p.assets?.thumb && !p.assets?.front,
        fallbackArt
      };
    });
    ocs = Array.isArray(ocList) ? ocList.filter(o => !o.hidden) : [];
    inventoryMap = new Map();
    residentIdentity = null;
    if (token()) {
      const [inv, cos] = await Promise.all([
        api('winter/inventory', null, true).catch(() => null),
        api('winter/cosmetics', null, true).catch(() => null)
      ]);
      for (const row of (inv?.items || [])) inventoryMap.set(row.productId, row.quantity);
      if (cos?.identity) residentIdentity = cos.identity;
    }
  }

  $('shop-search').addEventListener('input', e => { search = e.target.value || ''; currentPage = 1; selectedKey = null; renderAll(); });
  $('oc-filter').addEventListener('change', e => { activeOc = e.target.value; currentPage = 1; selectedKey = null; renderAll(); });
  $('price-filter').addEventListener('change', e => { priceBand = e.target.value; currentPage = 1; selectedKey = null; renderAll(); });
  $('filter-reset').addEventListener('click', () => {
    activeCat = 'all'; activeOc = 'all'; priceBand = 'all'; activeEdition = 'all'; search = '';
    $('shop-search').value = ''; $('price-filter').value = 'all'; currentPage = 1; selectedKey = null; renderAll();
  });

  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncWinterTheme(); });

  (async () => {
    await Promise.all([loadAssetOverrides(), syncWinterTheme()]);
    try {
      await loadData();
      renderAll();
    } catch (e) {
      $('banner').textContent = e.message || '加载岛民 OC 周边商店失败，请刷新重试。';
    }
  })();
})();


