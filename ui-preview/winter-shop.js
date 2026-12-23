(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const PAGE_SIZE = 8;
  const CATS = [
    { id: '全部', icon: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>' },
    { id: '收藏', icon: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>' },
    { id: '数字', icon: '<rect x="4" y="5" width="16" height="11" rx="2"/><path d="M2 19h20"/>' },
    { id: '定制', icon: '<path d="M16 4l4 4L9 19H5v-4z"/>' }
  ];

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

  let items = [], offersByProduct = new Map(), inventoryMap = new Map(), serverTime = '';
  let activeCat = '全部', currentPage = 1, selectedKey = null, liveMode = false, busy = false;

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

  function mapCategory(product) {
    const s = String(product.series || '') + ' ' + String(product.name || '');
    if (/定制|专属/.test(s)) return '定制';
    if (/数字|头像|壁纸|表情|音效|BGM|背景|边框|称号/.test(s) || product.channels?.includes('gacha') && !product.channels?.includes('shop')) return '数字';
    return '收藏';
  }

  function filteredItems() {
    return activeCat === '全部' ? items : items.filter(x => x.category === activeCat);
  }

  function offerStatus(offer) {
    if (!offer) return { buyable: false, text: '仅展示 / 非商店直购' };
    if (!offer.enabled) return { buyable: false, text: '暂未开放销售' };
    if (offer.startsAt && serverTime && serverTime < offer.startsAt) return { buyable: false, text: '即将上架' };
    if (offer.endsAt && serverTime && serverTime >= offer.endsAt) return { buyable: false, text: '已下架' };
    if (offer.remaining <= 0) return { buyable: false, text: '已售罄' };
    return { buyable: true, text: (offer.priceTenths / 10) + ' 金币 · 剩 ' + offer.remaining + ' 件' };
  }

  function renderCats() {
    const box = $('cats');
    box.replaceChildren();
    for (const c of CATS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cat-btn';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(c.id === activeCat));
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + c.icon + '</svg><span>' + c.id + '</span>';
      b.onclick = () => {
        activeCat = c.id;
        currentPage = 1;
        const list = filteredItems();
        selectedKey = list[0]?.key || null;
        renderAll();
      };
      box.append(b);
    }
  }

  function renderGrid() {
    const list = filteredItems();
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    const start = (currentPage - 1) * PAGE_SIZE;
    const pageItems = list.slice(start, start + PAGE_SIZE);

    if (!pageItems.some(x => x.key === selectedKey)) {
      selectedKey = pageItems[0]?.key || null;
    }

    const grid = $('grid');
    grid.replaceChildren();
    if (!pageItems.length) {
      const empty = document.createElement('p');
      empty.textContent = '该分类暂无已上架周边。';
      grid.append(empty);
    }
    for (const item of pageItems) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'item-card';
      card.setAttribute('aria-pressed', String(item.key === selectedKey));
      const owned = inventoryMap.get(item.productId) || 0;
      const st = item.offer ? offerStatus(item.offer) : null;
      const tagText = owned ? '已拥有 × ' + owned : st ? st.text : item.category;
      card.innerHTML =
        '<span class="item-number">' + esc(item.number) + '</span>' +
        '<span class="item-check" aria-hidden="true">✓</span>' +
        '<div class="item-art"><img alt="' + esc(item.name) + '" src="' + esc(item.art) + '"></div>' +
        '<span class="item-name">' + esc(item.name) + '</span>' +
        (liveMode ? '<span class="item-tag">' + esc(tagText) + '</span>' : '');
      const img = card.querySelector('img');
      img.onerror = () => { img.onerror = null; img.src = item.fallbackArt; };
      card.onclick = () => { selectedKey = item.key; renderGrid(); renderTicket(); };
      grid.append(card);
    }

    const pager = $('pager');
    pager.replaceChildren();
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
    const item = filteredItems().find(x => x.key === selectedKey);
    const img = $('t-img');
    if (!item) {
      img.removeAttribute('src');
      $('t-name').textContent = '暂无周边';
      $('t-sub').textContent = '';
      $('t-detail').disabled = true;
      return;
    }
    img.src = item.art;
    img.alt = item.name;
    img.onerror = () => { img.onerror = null; img.src = item.fallbackArt; };
    $('t-name').textContent = item.name;
    const owned = inventoryMap.get(item.productId) || 0;
    if (liveMode) {
      const st = offerStatus(item.offer);
      $('t-sub').textContent = st.text + (owned ? ' · 已拥有 × ' + owned : '');
    } else {
      $('t-sub').textContent = '编号 ' + item.number + ' · ' + item.category + '（图鉴预览）';
    }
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
  function isUncertainError(e) {
    return !e || !e.status || e.name === 'TimeoutError' || e.name === 'TypeError' || e.name === 'AbortError';
  }

  function renderPendingBanner() {
    const pending = readPendingOrder();
    const banner = $('banner');
    if (!pending) return;
    banner.replaceChildren();
    const text = document.createTextNode('检测到未确认兑换：「' + pending.itemName + '」× ' + pending.quantity + '（' + (pending.totalTenths / 10) + ' 金币），请先核实结果再发起新兑换。 ');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '核实上次兑换结果';
    btn.style.cssText = 'margin-left:8px;padding:4px 12px;border-radius:16px;border:0;background:#558e83;color:#fff;cursor:pointer;font-size:13px';
    btn.onclick = () => verifyPendingOrder(null);
    banner.append(text, btn);
  }

  function openDetail(item) {
    const dlg = $('detail-dialog');
    const body = $('d-body');
    const owned = inventoryMap.get(item.productId) || 0;
    const st = item.offer ? offerStatus(item.offer) : null;
    const pending = readPendingOrder();
    const pills = [
      '编号 ' + item.number,
      item.category,
      ...(item.rarity ? ['稀有度 ' + item.rarity] : []),
      ...(item.series ? [item.series] : []),
      ...(owned ? ['已拥有 × ' + owned] : [])
    ];
    body.innerHTML =
      '<div class="d-art"><img alt="' + esc(item.name) + '" src="' + esc(item.art) + '"></div>' +
      '<h2 class="item-name" style="text-align:center;margin:0">' + esc(item.name) + '</h2>' +
      '<div class="d-meta">' + pills.map(p => '<span class="d-pill">' + esc(p) + '</span>').join('') + '</div>' +
      '<div class="d-desc">' + esc(item.description || (liveMode ? '该周边暂无附加说明。' : '周边池占位图鉴，正式上架与兑换条件由后台发布后自动生效。')) + '</div>' +
      '<div class="d-buy" id="d-buy"></div>' +
      '<p class="d-status" id="d-status" role="status"></p>';
    const img = body.querySelector('img');
    img.onerror = () => { img.onerror = null; img.src = item.fallbackArt; };

    const buyBox = $('d-buy');
    if (pending) {
      buyBox.innerHTML =
        '<p class="d-status">存在未确认订单：「' + esc(pending.itemName) + '」× ' + pending.quantity + '（' + (pending.totalTenths / 10) + ' 金币），已锁定新交易，请先用原请求编号核实结果。</p>' +
        '<button class="detail-button" type="button" id="verify-pending-btn">核实上次兑换结果</button>';
      $('verify-pending-btn').onclick = () => verifyPendingOrder($('d-status'));
    } else if (liveMode && item.offer) {
      const maxQty = Math.max(1, Math.min(item.offer.perUserLimit || 1, item.offer.remaining || 1, 100));
      buyBox.innerHTML =
        '<div class="d-qty"><span>' + esc(st.text) + ' · 每人限购 ' + item.offer.perUserLimit + ' 件</span>' +
        (st.buyable ? '<label>数量 <input id="buy-qty" type="number" min="1" max="' + maxQty + '" value="1"></label>' : '') +
        '</div>' +
        '<button class="detail-button" type="button" id="buy-btn" ' + (st.buyable ? '' : 'disabled') + '>' +
        (st.buyable ? '报价并兑换' : esc(st.text)) + '</button>';
      const btn = $('buy-btn');
      if (st.buyable) {
        btn.onclick = () => runCheckout(item);
      }
    } else if (liveMode) {
      buyBox.innerHTML = '<p class="d-status">该周边当前通过扭蛋、签到或特别活动获取，暂不开放商店直购。</p>';
    }
    dlg.showModal();
  }

  async function verifyPendingOrder(outEl) {
    if (busy) return;
    const pending = readPendingOrder();
    if (!pending) return;
    const out = outEl || $('banner');
    busy = true;
    const vBtn = $('verify-pending-btn');
    if (vBtn) vBtn.disabled = true;
    out.textContent = '正在用原请求编号与原报价核实上次兑换结果…';
    try {
      const r = await api('winter/shop/buy', {
        offerId: pending.offerId,
        quantity: pending.quantity,
        quoteId: pending.quoteId,
        requestId: pending.requestId
      }, true);
      savePendingOrder(null);
      await loadData();
      renderAll();
      out.textContent = '已核实兑换成功：「' + (r.product?.name || pending.itemName) + '」× ' + r.quantity + '，当前余额 ' + r.coins + ' 金币（未重复扣费）。';
    } catch (e) {
      if (isUncertainError(e)) {
        out.textContent = '网络仍不稳定，已继续锁定原请求编号，请稍后再次点击核实，切勿重复下单。';
      } else {
        // Explicit server rejection (e.g. quote expired because original request never arrived).
        // Double-check orders list before releasing lock.
        try {
          const ordRes = await api('winter/orders', null, true);
          const matched = (ordRes.items || []).find(o => o.requestId === pending.requestId);
          savePendingOrder(null);
          await loadData();
          renderAll();
          if (matched) {
            out.textContent = '已从订单记录核实成功：「' + (matched.product?.name || pending.itemName) + '」× ' + matched.quantity + '（未重复扣费）。';
          } else {
            out.textContent = '已核实上次请求未成单（' + e.message + '），现在可以重新报价兑换。';
          }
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
    if (readPendingOrder()) {
      await verifyPendingOrder(out);
      return;
    }
    const qty = Math.max(1, Number($('buy-qty')?.value || 1));
    if (!token()) {
      out.textContent = '请先前往登岛处登录已认证岛民账号。';
      return;
    }
    busy = true;
    const btn = $('buy-btn');
    if (btn) btn.disabled = true;
    out.textContent = '正在向服务器获取实时报价…';
    let pendingRec = null;
    try {
      const q = await api('winter/shop/quote', { offerId: item.offer.id, quantity: qty }, true);
      if (!confirm('确认消耗 ' + (q.totalTenths / 10) + ' 金币兑换「' + item.name + '」× ' + q.quantity + '？')) {
        out.textContent = '已取消兑换。';
        return;
      }
      pendingRec = {
        requestId: reqId(),
        offerId: q.offerId,
        quantity: q.quantity,
        quoteId: q.quoteId,
        totalTenths: q.totalTenths,
        itemName: item.name,
        tokenPrefix: token().slice(0, 12),
        createdAt: Date.now()
      };
      savePendingOrder(pendingRec);
      out.textContent = '正在原子结算并入库…';
      const r = await api('winter/shop/buy', {
        offerId: pendingRec.offerId,
        quantity: pendingRec.quantity,
        quoteId: pendingRec.quoteId,
        requestId: pendingRec.requestId
      }, true);
      savePendingOrder(null);
      out.textContent = '兑换成功！已获得「' + item.name + '」× ' + r.quantity + '，当前余额 ' + r.coins + ' 金币。';
      await loadData();
      renderAll();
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
    renderCats();
    renderGrid();
    renderTicket();
    renderPendingBanner();
  }

  async function loadCoastOverride() {
    try {
      const r = await fetch('/api/assets-manifest', { cache: 'no-store' });
      if (!r.ok) return;
      const m = await r.json();
      if (m.assets?.['decor/winter-pool-coast.webp']) {
        const url = '/assets/decor/winter-pool-coast.webp?v=' + (m.versions?.['decor/winter-pool-coast.webp'] || 1);
        document.documentElement.style.setProperty('--pool-coast', 'url("' + url + '")');
      } else {
        document.documentElement.style.removeProperty('--pool-coast');
      }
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
    const [poolRes, catRes, offerRes] = await Promise.all([
      fetch('/assets/winter-pool/catalog.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : []),
      api('winter/catalog').catch(() => ({ items: [] })),
      api('winter/shop/offers').catch(() => ({ items: [], serverTime: '' }))
    ]);
    serverTime = offerRes.serverTime || '';
    offersByProduct = new Map();
    for (const o of (offerRes.items || [])) {
      if (!offersByProduct.has(o.productId) || o.enabled) offersByProduct.set(o.productId, o);
    }

    inventoryMap = new Map();
    if (token()) {
      try {
        const inv = await api('winter/inventory', null, true);
        for (const row of (inv.items || [])) inventoryMap.set(row.productId, row.quantity);
      } catch {}
    }

    const published = catRes.items || [];
    if (published.length > 0) {
      liveMode = true;
      $('banner').textContent = '常驻周边商店已接入实时库存与金币账本 · 共 ' + published.length + ' 款已发布周边';
      items = published.map((p, idx) => {
        const fallbackIdx = String((idx % 24) + 1).padStart(2, '0');
        const fallbackArt = '/assets/winter-pool/icons/' + fallbackIdx + '.png';
        return {
          key: p.id,
          productId: p.id,
          number: String(idx + 1).padStart(2, '0'),
          name: p.name,
          description: p.description || '',
          series: p.series || '',
          rarity: p.rarity || '',
          category: mapCategory(p),
          art: p.assets?.thumb || p.assets?.front || fallbackArt,
          fallbackArt,
          offer: offersByProduct.get(p.id) || null
        };
      });
    } else {
      liveMode = false;
      $('banner').textContent = '周边池图鉴预览 · 正式商品上架筹备中（上架后自动切换实时兑换）';
      items = (Array.isArray(poolRes) ? poolRes : []).map(entry => {
        const art = '/assets/winter-pool/' + String(entry.icon || '').replace(/^assets\//, '');
        return {
          key: 'pool-' + entry.id,
          productId: null,
          number: entry.id,
          name: entry.name,
          description: '',
          series: '',
          rarity: '',
          category: entry.category,
          art,
          fallbackArt: art,
          offer: null
        };
      });
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) syncWinterTheme();
  });

  (async () => {
    await Promise.all([loadCoastOverride(), syncWinterTheme()]);
    try {
      await loadData();
      renderAll();
    } catch (e) {
      $('banner').textContent = e.message || '加载周边池失败，请刷新重试。';
    }
  })();
})();
