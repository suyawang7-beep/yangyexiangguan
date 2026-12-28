function bjTodayStr() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}

function toBjIso(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (/[+-]\d{2}:\d{2}$|Z$/i.test(s)) return s;
  const norm = s.replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(norm)) return norm + ':00+08:00';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(norm)) return norm + '+08:00';
  return s;
}

export function mountLiveGacha({ root, request, confirmAction }) {
  const api = (path, body) => request('winter/live-gacha/' + path, body);
  const today = bjTodayStr();
  root.innerHTML = `
  <style>
    .lg-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}
    .lg-status{padding:10px 12px;border-radius:10px;margin:8px 0;font-size:13px;font-weight:600;border:1px solid #c9dbf2;background:#eef5ff;color:#203f70}
    .lg-status.ok{border-color:#9dd6b5;background:#ebf9f0;color:#146c43}
    .lg-status.err{border-color:#f2b5bc;background:#fff0f2;color:#b42318}
    .lg-table{width:100%;border-collapse:collapse;font-size:12.5px}
    .lg-table th,.lg-table td{padding:5px 4px;border-bottom:1px solid #e4ecf6;text-align:left;vertical-align:middle}
    .lg-table input,.lg-table select{width:100%;box-sizing:border-box;min-width:72px;padding:4px 6px;font-size:12.5px}
    .lg-table input[type="number"]{width:78px}
    .lg-table img.lg-thumb{width:34px;height:34px;object-fit:contain;display:block;background:#f5f9ff;border-radius:6px}
    .lg-del{padding:4px 8px;border-radius:6px;border:1px solid #e7bcc2;background:#fff5f6;color:#a82433;cursor:pointer}
    .lg-muted{color:#6a7c91;font-size:12px}
    .lg-badge{display:inline-block;padding:1px 7px;border-radius:999px;background:#eef4fc;color:#234478;font-size:11px;margin-left:4px}
    .lg-badge.off{background:#f4f5f7;color:#7b8796}
    .lg-badge.bad{background:#fff0f2;color:#b42318}
    .lg-scroll{max-height:460px;overflow:auto;border:1px solid #e4ecf6;border-radius:10px}
    .lg-stock{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:6px;margin:8px 0;max-height:360px;overflow:auto;padding:2px}
    .lg-stock label{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border:1px solid #e1ebf6;border-radius:8px;font-size:12.5px}
  </style>
  <h2>福祸相依扭蛋机</h2>
  <p><a href="/prank-gacha/index.html" target="_blank" rel="noopener">打开直播操作台 ↗</a></p>
  <p class="lg-muted">正式奖池与冬日扭蛋机、岛民 OC 周边商店目录相互独立；历史场次保留各自发布时的奖池快照与中奖记录。</p>

  <fieldset>
    <legend>正式奖池 V2.0（71 款）</legend>
    <div id="catalog-summary" class="lg-status" role="status">正在读取正式奖池…</div>
    <div class="lg-bar">
      <label>导入配置 <input id="catalog-file" type="file" accept=".json,application/json"></label>
      <button type="button" id="import-catalog">导入并校验配置</button>
      <button type="button" id="download-catalog">下载当前奖池</button>
    </div>
    <p class="lg-muted">导入会保留已存在奖品的剩余库存、历史中奖记录和未兑现权益；停用奖品只停用，不删除。素材建议 1024×1024 透明底 PNG，后台可逐款上传和替换。</p>
    <div class="lg-scroll"><table class="lg-table">
      <thead><tr>
        <th style="width:34px">#</th><th style="min-width:150px">奖品</th><th style="width:120px">分类</th><th style="width:52px">稀有度</th>
        <th style="width:100px">当前实际概率</th><th style="width:78px">总库存</th><th style="width:78px">剩余</th><th style="width:96px">素材</th><th style="width:92px">操作</th>
      </tr></thead>
      <tbody id="catalog-rows"></tbody>
    </table></div>
    <p id="catalog-notice" class="lg-muted" role="status"></p>
  </fieldset>

  <fieldset>
    <legend>新建正式活动场次</legend>
    <div class="lg-bar">
      <label>开始时间（北京时间） <input id="start" type="datetime-local" value="${today}T20:00"></label>
      <label>结束时间（北京时间） <input id="end" type="datetime-local" value="${today}T23:59"></label>
      <label>直播额度（次） <input id="limit" type="number" min="1" max="500" value="20" style="width:88px"></label>
    </div>
    <div class="lg-bar">
      <button type="button" id="publish" class="primary">从正式奖池发布新场次</button>
      <span id="publish-summary" class="lg-muted"></span>
    </div>
    <p id="notice" class="lg-status" role="status">提示：先导入并校验正式奖池，再点击「从正式奖池发布新场次」。发布后可在下方开启场次。</p>
  </fieldset>

  <fieldset>
    <legend>岛主直播权限</legend>
    <div class="lg-bar">
      <input id="operator" aria-label="岛民编号" placeholder="BZI-…" style="min-width:220px">
      <button type="button" id="grant">授权</button>
      <button type="button" id="revoke">撤销</button>
    </div>
  </fieldset>

  <h3>场次管理、库存与开关</h3>
  <div class="lg-bar">
    <select id="sessions" aria-label="场次" style="min-width:300px"></select>
    <button type="button" id="refresh">刷新场次</button>
    <button type="button" id="prev-sessions" disabled>上一页</button>
    <span id="session-page" class="lg-muted"></span>
    <button type="button" id="next-sessions" disabled>下一页</button>
  </div>
  <div id="stocks"></div>

  <h3>中奖记录与履行</h3>
  <div id="records"></div>
  <button type="button" id="prev-records" disabled>上一页</button><span id="record-page"></span><button type="button" id="more">下一页</button>

  <h3>金币、啾币独立记账</h3>
  <div id="ledger-summary" class="lg-muted"></div>
  <div id="ledger-list" class="lg-scroll"></div>
  <h3>特殊道具与游戏权益</h3>
  <p class="lg-muted">特殊道具中奖后自动登记为独立权益，可在兑现中心标记使用、过期或作废。</p>
  <div id="entitlement-list"></div>`;

  const $ = (id) => root.querySelector('#' + id);
  const notice = (s, type = '') => {
    const el = $('notice');
    el.textContent = s;
    el.className = 'lg-status' + (type ? ' ' + type : '');
  };
  const catalogNotice = (s) => { $('catalog-notice').textContent = s; };
  const bind = (id, fn) => {
    $(id).onclick = async () => {
      try { await fn(); } catch (e) { notice('操作失败：' + (e.message || e), 'err'); }
    };
  };
  const assetUrl = (file) => file ? '/prank-gacha/' + String(file).replace(/^\/+/, '') : '';
  let catalog = null;
  let sessions = [];
  let sessionPage = 1;
  let recordPage = 1;
  let renderRequest = 0;
  const sessionPageSize = 10;

  function catalogName(id) {
    return catalog?.items?.find((item) => item.id === id)?.name || id;
  }

  function renderCatalog(cat) {
    catalog = cat;
    const summary = $('catalog-summary');
    const targets = (cat.settings?.targets || []).map(catalogName).join('、') || '未配置（售罄权重将回退到其他可抽奖品）';
    summary.className = 'lg-status ' + (cat.activeCount && cat.weightSum === 10000 ? 'ok' : 'err');
    summary.textContent = `启用 ${cat.activeCount} 款 · 权重 ${cat.weightSum} / 10000 · 总库存 ${cat.stockTotal} · 剩余 ${cat.stockRemaining} · 停用 ${cat.disabledCount} 款 · 售罄权重接收：${targets}`;
    $('publish-summary').textContent = cat.activeCount ? `当前可发布：${cat.activeCount} 款 / ${cat.weightSum} 基点` : '正式奖池尚未导入';
    $('publish').disabled = !(cat.activeCount && cat.weightSum === 10000 && cat.items.some((item) => item.enabled));
    const rows = $('catalog-rows');
    rows.replaceChildren();
    for (const [index, item] of cat.items.entries()) {
      const row = rows.insertRow();
      row.insertCell().textContent = String(index + 1);
      const nameCell = row.insertCell();
      nameCell.append(document.createTextNode(item.name));
      if (!item.enabled) nameCell.append(Object.assign(document.createElement('span'), { className: 'lg-badge off', textContent: '停用' }));
      if (item.soldOut && item.enabled) nameCell.append(Object.assign(document.createElement('span'), { className: 'lg-badge bad', textContent: '售罄' }));
      if (item.baseReward) nameCell.append(Object.assign(document.createElement('span'), { className: 'lg-badge', textContent: '基础奖励' }));
      const catCell = row.insertCell(); catCell.textContent = item.category;
      const rarityCell = row.insertCell(); rarityCell.textContent = item.rarity;
      const probCell = row.insertCell();
      probCell.textContent = item.enabled ? `${(item.probabilityPct || 0).toFixed(2)}%` : '—';
      if (item.enabled && item.soldOut) probCell.append(Object.assign(document.createElement('span'), { className: 'lg-muted', textContent: ' 已转入基础奖励' }));
      const totalIn = Object.assign(document.createElement('input'), { type: 'number', min: '0', max: '10000000', value: String(item.stock_total), disabled: !item.enabled });
      const remainIn = Object.assign(document.createElement('input'), { type: 'number', min: '0', max: '10000000', value: String(item.stock_remaining), disabled: !item.enabled });
      const totalCell = row.insertCell(); totalCell.append(totalIn);
      const remainCell = row.insertCell(); remainCell.append(remainIn);
      const assetCell = row.insertCell();
      if (item.asset) assetCell.append(Object.assign(document.createElement('img'), { className: 'lg-thumb', src: assetUrl(item.asset), alt: `${item.name} 素材`, loading: 'lazy' }));
      else assetCell.append(Object.assign(document.createElement('span'), { className: 'lg-muted', textContent: '占位图' }));
      const actionCell = row.insertCell();
      if (item.enabled) {
        const save = Object.assign(document.createElement('button'), { type: 'button', textContent: '保存库存' });
        save.onclick = async () => {
          try {
            const total = Number(totalIn.value), remaining = Number(remainIn.value);
            if (!Number.isInteger(total) || !Number.isInteger(remaining) || total < 0 || remaining < 0 || remaining > total) throw Error('库存须为非负整数，且剩余不能大于总库存');
            if (!await confirmAction(`确认保存「${item.name}」库存：总库存 ${total}，剩余 ${remaining}？`)) return;
            await api('catalog/stock', { id: item.id, stockTotal: total, stockRemaining: remaining, confirmed: true });
            await loadCatalog();
            catalogNotice(`已保存「${item.name}」库存`);
          } catch (e) { catalogNotice('保存库存失败：' + (e.message || e)); }
        };
        actionCell.append(save);
        const upload = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/webp' });
        upload.hidden = true;
        const pick = Object.assign(document.createElement('button'), { type: 'button', textContent: '更换素材', style: 'margin-left:4px' });
        pick.onclick = () => upload.click();
        upload.onchange = async () => {
          const file = upload.files?.[0];
          if (!file) return;
          try {
            if (file.size > 4 * 1024 * 1024) throw Error('图片不能超过 4 MB');
            const base64 = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
              reader.onerror = () => reject(reader.error || Error('读取图片失败'));
              reader.readAsDataURL(file);
            });
            if (!await confirmAction(`确认更换「${item.name}」的素材？已有素材会保留历史版本。`)) return;
            const assetId = item.asset_id || ('prize-' + item.id).replace(/[^a-z0-9-]/g, '-').slice(0, 60).replace(/-+$/g, '');
            await api('asset', { id: assetId, itemId: item.id, label: item.name, base64, confirmed: true });
            await loadCatalog();
            catalogNotice(`已上传并绑定「${item.name}」素材：${assetId}`);
          } catch (e) { catalogNotice('素材上传失败：' + (e.message || e)); }
        };
        actionCell.append(upload, pick);
      }
    }
  }

  async function loadCatalog() {
    renderCatalog(await api('catalog'));
  }

  function downloadCatalog() {
    if (!catalog) return;
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      activeCount: catalog.activeCount,
      prizes: catalog.items.filter((item) => item.enabled).map(stripCatalogItem),
      disabledPrizes: catalog.items.filter((item) => !item.enabled).map(stripCatalogItem),
      assets: catalog.assets || [],
      soldOutRedistribution: catalog.settings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'fortune_gacha_v2_current.json' });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function stripCatalogItem(item) {
    return {
      id: item.id, name: item.name, category: item.category, rarity: item.rarity, weight: item.weight,
      stock: item.stock_total, remainingStock: item.stock_remaining, unlimited: !!item.unlimited,
      kind: item.kind, productId: item.product_id || null, assetId: item.asset_id || null, assetFile: item.asset_file || null,
      description: item.description || '', revealText: item.reveal_text || '', userLimit: item.user_limit || 0,
      expiresDays: item.expires_days || 0, requiresManual: !!item.requires_manual, skippable: !!item.skippable,
      baseReward: !!item.base_reward, grantAmount: item.grant_amount || 0, enabled: !!item.enabled, sortOrder: item.sort_order || 0,
    };
  }

  async function importCatalogFile() {
    const file = $('catalog-file').files?.[0];
    if (!file) throw Error('请先选择 fortune_gacha_v2_prizes.json');
    let payload;
    try { payload = JSON.parse(await file.text()); } catch { throw Error('配置文件不是有效的 JSON'); }
    if (payload.version !== 2) throw Error('仅支持 V2.0 奖池配置');
    if (!await confirmAction(`确认导入正式奖池：${(payload.prizes || []).length} 款启用、${(payload.disabledPrizes || payload.disabled || []).length} 款停用？导入不会覆盖已有剩余库存。`)) return;
    notice('正在导入并校验正式奖池…');
    const result = await api('catalog/import', { ...payload, confirmed: true });
    await loadCatalog();
    await refresh();
    notice(`✓ 正式奖池导入完成：启用 ${result.activeCount} 款、停用 ${result.disabledCount} 款，权重 ${result.weightSum} / 10000。已保留 ${result.preservedRemaining || 0} 款奖品的现有剩余库存。`, 'ok');
  }

  async function loadLedger() {
    const rows = await api('ledger');
    const totals = { coins: 0, jiubi: 0 };
    for (const row of rows) if (row.currency in totals) totals[row.currency] += row.amount;
    $('ledger-summary').textContent = `金币 ${totals.coins} · 啾币 ${totals.jiubi} · 最近 ${rows.length} 条独立记账`;
    const box = $('ledger-list');
    box.replaceChildren();
    if (!rows.length) { box.textContent = '暂无金币或啾币中奖记账'; return; }
    for (const row of rows.slice(0, 100)) {
      const line = document.createElement('p');
      line.textContent = `${row.currency === 'coins' ? '金币' : '啾币'} +${row.amount} · ${row.user_id} · ${new Date(row.created_at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })} · 抽取 ${String(row.draw_id || '').slice(0, 8)}`;
      box.append(line);
    }
  }

  async function loadEntitlements() {
    const rows = await api('entitlements');
    const box = $('entitlement-list');
    box.replaceChildren();
    if (!rows.length) { box.textContent = '暂无特殊道具权益'; return; }
    const states = { active: '生效中', used: '已使用', expired: '已过期', void: '已作废' };
    for (const row of rows) {
      const line = document.createElement('p');
      line.textContent = `${row.prize_name} · ${row.user_id} · ${states[row.status] || row.status} · ${new Date(row.created_at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`;
      for (const status of ['active', 'used', 'expired', 'void']) {
        if (status === row.status) continue;
        const button = Object.assign(document.createElement('button'), { type: 'button', textContent: states[status], style: 'margin-left:6px' });
        button.onclick = async () => {
          try {
            if (!await confirmAction(`确认将该权益标记为「${states[status]}」？`)) return;
            await api('entitlements/manage', { id: row.id, previous: row.status, status, confirmed: true });
            await loadEntitlements();
            notice('特殊道具权益状态已更新', 'ok');
          } catch (e) { notice('权益状态更新失败：' + (e.message || e), 'err'); }
        };
        line.append(button);
      }
      box.append(line);
    }
  }

  async function refresh(id = $('sessions').value) {
    sessions = await api('sessions');
    const pages = Math.max(1, Math.ceil(sessions.length / sessionPageSize));
    sessionPage = Math.min(Math.max(1, sessionPage), pages);
    const shown = sessions.slice((sessionPage - 1) * sessionPageSize, sessionPage * sessionPageSize);
    $('sessions').replaceChildren(...shown.map((s) => new Option(`${s.catalog ? '正式' : '历史'} · ${new Date(s.start).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })} · ${s.enabled ? '已开放' : '已关闭'} · 余 ${s.remaining} 次`, s.id)));
    if (shown.some((s) => s.id === id)) $('sessions').value = id;
    $('session-page').textContent = `第 ${sessionPage} / ${pages} 页 · 共 ${sessions.length} 个场次`;
    $('prev-sessions').disabled = sessionPage <= 1;
    $('next-sessions').disabled = sessionPage >= pages;
    await render();
  }

  async function render(reset = true) {
    const requestId = ++renderRequest;
    if (reset) recordPage = 1;
    const s = sessions.find((item) => item.id === $('sessions').value);
    if (!s) {
      $('stocks').textContent = '暂无已发布场次，请在上方从正式奖池发布新场次。';
      $('records').textContent = '';
      $('more').disabled = true;
      $('prev-records').disabled = true;
      return;
    }
    const box = $('stocks');
    box.replaceChildren();
    const title = Object.assign(document.createElement('p'), { className: 'lg-muted' });
    title.textContent = `${s.catalog ? '正式奖池场次' : '历史快照场次'} · 已用 ${s.used} 次 · 剩余 ${s.remaining} 次 · 奖池 ${s.pool.length} 款`;
    const enabled = document.createElement('input');
    enabled.type = 'checkbox';
    enabled.checked = s.enabled;
    const label = document.createElement('label');
    label.style.cssText = 'display:inline-flex;align-items:center;gap:6px;font-weight:700;margin:8px 8px 8px 0';
    label.append(enabled, ' 开放场次');
    const limitField = document.createElement('input');
    limitField.type = 'number'; limitField.min = String(Math.max(1, s.used)); limitField.max = '500'; limitField.value = s.limit;
    const limitLabel = document.createElement('label');
    limitLabel.append('场次总额（最多 500 次） ', limitField);
    box.append(title, label, limitLabel);

    const stock = {};
    if (s.catalog) {
      const grid = document.createElement('div');
      grid.className = 'lg-stock';
      for (const p of s.pool) {
        const row = document.createElement('label');
        const prob = typeof p.probabilityPct === 'number' ? p.probabilityPct.toFixed(2) : ((p.weight || 0) / 100).toFixed(2);
        row.append(document.createTextNode(`${p.name} · ${prob}% · 余 ${p.stockUnlimited ? '不限' : p.stockRemaining ?? p.stock ?? 0}`));
        if (p.soldOut) row.append(Object.assign(document.createElement('span'), { className: 'lg-badge bad', textContent: '售罄' }));
        grid.append(row);
      }
      box.append(grid);
      box.append(Object.assign(document.createElement('p'), { className: 'lg-muted', textContent: '本场次权重使用发布时快照；当前概率已按全局剩余库存实时重算，售罄权重按配置转入基础金币奖励。库存请在正式奖池中统一修改。' }));
    } else {
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px;margin:8px 0';
      for (const p of s.pool) {
        const row = document.createElement('label');
        row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border:1px solid #e1ebf6;border-radius:8px;font-size:12.5px';
        const field = document.createElement('input');
        field.type = 'number'; field.min = 0; field.value = p.stock; field.style.width = '68px';
        stock[p.id] = field;
        row.append(`${p.name} (${(p.weight / 100).toFixed(1)}%)`, field);
        grid.append(row);
      }
      box.append(grid);
    }

    const save = document.createElement('button');
    save.type = 'button'; save.className = 'primary'; save.textContent = '保存场次额度与开关';
    box.append(save);
    save.onclick = async () => {
      try {
        if (!await confirmAction('确认保存场次额度和开关？')) return;
        const body = { id: s.id, revision: s.revision, enabled: enabled.checked, limit: Number(limitField.value), confirmed: true };
        if (!s.catalog) body.stock = Object.fromEntries(Object.entries(stock).map(([k, v]) => [k, Number(v.value)]));
        await api('manage', body);
        await refresh();
        notice('场次额度与开关已保存', 'ok');
      } catch (e) { notice('保存失败：' + (e.message || e), 'err'); }
    };

    const page = await api('records?id=' + encodeURIComponent(s.id) + '&page=' + recordPage);
    if (requestId !== renderRequest) return;
    recordPage = page.page;
    const records = page.items;
    const list = $('records');
    list.replaceChildren();
    if (!records.length) list.textContent = '本页暂无记录';
    const states = { pending: '待处理', delivered: '已发放', completed: '已完成', deferred: '已延期', waived: '已豁免' };
    for (const r of records) {
      const row = document.createElement('p');
      const prob = typeof r.result.probabilityPct === 'number' ? ` · 中奖时概率 ${r.result.probabilityPct.toFixed(2)}%` : '';
      row.textContent = [
        r.result.prize.name,
        r.result.prize.rarity || '',
        r.recipient,
        r.operator,
        new Date(r.result.time).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }),
        states[r.state] || r.state,
      ].filter(Boolean).join(' · ') + prob;
      const actions = r.result.prize.kind === 'physical' || r.result.prize.kind === 'special'
        ? ['delivered']
        : r.result.prize.kind === 'voluntary_task' ? ['completed', 'deferred', 'waived'] : [];
      if (['pending', 'deferred'].includes(r.state)) {
        for (const state of actions.filter((st) => st !== r.state)) {
          const button = Object.assign(document.createElement('button'), { type: 'button', textContent: states[state], style: 'margin-left:6px' });
          row.append(button);
          button.onclick = async () => {
            try {
              if (await confirmAction('确认标记为' + states[state] + '？')) {
                await api('handle', { id: r.id, previous: r.state, state, confirmed: true });
                await render();
                notice('已更新履行状态为：' + states[state], 'ok');
              }
            } catch (e) { notice('更新状态失败：' + (e.message || e), 'err'); }
          };
        }
      }
      list.append(row);
    }
    $('record-page').textContent = '第 ' + page.page + ' / ' + page.pages + ' 页 · ' + page.total + ' 条';
    $('prev-records').disabled = page.page <= 1;
    $('more').disabled = page.page >= page.pages;
    $('prev-records').onclick = () => { recordPage = page.page - 1; render(false).catch((e) => notice(e.message, 'err')); };
    $('more').onclick = () => { recordPage = page.page + 1; render(false).catch((e) => notice(e.message, 'err')); };
  }

  $('sessions').onchange = () => { sessionPage = 1; render().catch((e) => notice(e.message, 'err')); };
  bind('refresh', () => refresh());
  bind('import-catalog', importCatalogFile);
  bind('download-catalog', downloadCatalog);
  $('prev-sessions').onclick = () => { sessionPage--; refresh().catch((e) => notice(e.message, 'err')); };
  $('next-sessions').onclick = () => { sessionPage++; refresh().catch((e) => notice(e.message, 'err')); };

  for (const [id, enabled] of [['grant', true], ['revoke', false]]) {
    bind(id, async () => {
      const op = $('operator').value.trim();
      if (!op) throw new Error('请先输入岛民编号（如 BZI-…）');
      if (await confirmAction('确认变更该岛民的直播操作权限？')) {
        await api('operator', { id: op, enabled, confirmed: true });
        notice(`已${enabled ? '授权' : '撤销'} ${op} 的直播代抽权限`, 'ok');
      }
    });
  }

  bind('publish', async () => {
    const start = toBjIso($('start').value);
    const end = toBjIso($('end').value);
    const limit = Number($('limit').value);
    if (!start || !end) throw new Error('请选择开始时间和结束时间');
    if (Date.parse(end) <= Date.parse(start)) throw new Error('结束时间必须晚于开始时间');
    if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new Error('直播额度须为 1–500 的整数');
    if (!catalog?.activeCount) throw new Error('请先导入并校验正式奖池');
    if (!await confirmAction(`确认从正式奖池发布新场次（当前启用 ${catalog.activeCount} 款，权重 ${catalog.weightSum} 基点，额度 ${limit} 抽）？场次初始关闭，发布后再开启。`)) return;
    notice('正在发布正式场次…');
    const s = await api('publish', { start, end, limit, enabled: false, catalog: true, confirmed: true });
    sessionPage = 1;
    await refresh(s.id);
    notice(`✓ 场次已发布成功（ID：${s.id}，${s.pool.length} 款奖品，额度 ${limit} 抽）。请在下方勾选「开放场次」并保存。`, 'ok');
  });

  loadCatalog().catch((e) => { $('catalog-summary').textContent = '读取正式奖池失败：' + (e.message || e); $('catalog-summary').className = 'lg-status err'; });
  refresh().catch((e) => notice('读取场次列表失败：' + (e.message || e), 'err'));
  loadLedger().catch((e) => { $('ledger-summary').textContent = '读取独立记账失败：' + (e.message || e); });
  loadEntitlements().catch((e) => { $('entitlement-list').textContent = '读取特殊道具失败：' + (e.message || e); });
}

