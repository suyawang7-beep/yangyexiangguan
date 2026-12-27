const FIRST_SHOW_PRESET = [
  { id: 'p01-jiu-coins-3', name: '3 枚啾币', weight: 800, stock: 6, kind: 'physical', asset: '01-jiu-coins-3.png', note: '可切「虚拟入库」绑定啾币商品' },
  { id: 'p02-snack-box', name: '新年精选零食礼包', weight: 300, stock: 1, kind: 'physical', asset: '', note: '实体待发放' },
  { id: 'p03-limited-card', name: '限定实体卡面', weight: 700, stock: 2, kind: 'physical', asset: '', note: '实体待发放' },
  { id: 'p04-rerun-merch', name: '任意一个返场周边', weight: 400, stock: 1, kind: 'physical', asset: '', note: '实体待发放' },
  { id: 'p05-avatar-frame', name: '专属头像框', weight: 800, stock: 4, kind: 'physical', asset: '', note: '可切「虚拟入库」绑定头像框' },
  { id: 'p06-custom-title', name: '专属头衔', weight: 600, stock: 3, kind: 'physical', asset: '', note: '可切「虚拟入库」绑定头衔' },
  { id: 'p07-space-decor', name: '个人空间专属装扮', weight: 400, stock: 2, kind: 'physical', asset: '', note: '可切「虚拟入库」绑定装扮' },
  { id: 'p08-metal-medal', name: '实体勋章一枚', weight: 100, stock: 1, kind: 'physical', asset: '', note: '实体待发放' },
  { id: 'p09-match-heart', name: '一根火柴点亮你的心', weight: 700, stock: 4, kind: 'physical', asset: '', note: '可切「虚拟入库」绑定藏品' },
  { id: 'p10-island-air', name: '不吱岛原产空气', weight: 400, stock: 3, kind: 'physical', asset: '', note: '可切「虚拟入库」绑定藏品' },
  { id: 'p11-royal-potato', name: '御用土豆头衔', weight: 300, stock: 2, kind: 'physical', asset: '', note: '可切「虚拟入库」绑定同名头衔' },
  { id: 'p12-slacker-permit', name: '岛主敷衍许可证', weight: 300, stock: 2, kind: 'physical', asset: '', note: '可切「虚拟入库」绑定藏品' },
  { id: 'p13-nailong-video', name: '奶龙新年视频', weight: 300, stock: 2, kind: 'voluntary_task', asset: '', note: '自愿整活待办' },
  { id: 'p14-host-avatar', name: '岛主指定头像', weight: 500, stock: 2, kind: 'voluntary_task', asset: '', note: '自愿整活待办' },
  { id: 'p15-host-id', name: '岛主指定 ID', weight: 500, stock: 2, kind: 'voluntary_task', asset: '', note: '自愿整活待办' },
  { id: 'p16-group-roar', name: '群内怒吼三声', weight: 600, stock: 3, kind: 'voluntary_task', asset: '', note: '自愿整活待办' },
  { id: 'p17-monkey-call', name: '学猴子叫', weight: 600, stock: 3, kind: 'voluntary_task', asset: '', note: '自愿整活待办' },
  { id: 'p18-sing-hug', name: '唱《要抱抱》', weight: 500, stock: 2, kind: 'voluntary_task', asset: '', note: '自愿整活待办' },
  { id: 'p19-sing-cat', name: '唱《小野猫》', weight: 500, stock: 2, kind: 'voluntary_task', asset: '', note: '自愿整活待办' },
  { id: 'p20-immunity-card', name: '免死金牌', weight: 300, stock: 2, kind: 'physical', asset: '', note: '待规则确认，先按待发放记录' },
  { id: 'p21-rebound-card', name: '岛主反弹卡', weight: 200, stock: 1, kind: 'physical', asset: '', note: '待规则确认，先按待发放记录' },
  { id: 'p22-one-more-egg', name: '再来一蛋', weight: 200, stock: 1, kind: 'physical', asset: '', note: '待规则确认，先按待发放记录' },
];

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
    .lg-del{padding:4px 8px;border-radius:6px;border:1px solid #e7bcc2;background:#fff5f6;color:#a82433;cursor:pointer}
    .lg-weight-bar{display:inline-flex;align-items:center;gap:8px;padding:6px 10px;border-radius:8px;font-size:13px;font-weight:600;background:#eef4fc;color:#234478}
    .lg-weight-bar.ok{background:#e8f8ee;color:#146c43}
    .lg-weight-bar.bad{background:#fff0f2;color:#b42318}
  </style>
  <h2>福祸相依扭蛋机</h2>
  <p><a href="/prank-gacha/index.html" target="_blank" rel="noopener">打开直播操作台 ↗</a></p>

  <fieldset>
    <legend>岛主直播权限</legend>
    <div class="lg-bar">
      <input id="operator" aria-label="岛民编号" placeholder="BZI-…" style="min-width:220px">
      <button type="button" id="grant">授权</button>
      <button type="button" id="revoke">撤销</button>
    </div>
  </fieldset>

  <fieldset>
    <legend>新建场次与独立奖池</legend>
    <div class="lg-bar">
      <label>开始时间（北京时间） <input id="start" type="datetime-local" value="${today}T20:00"></label>
      <label>结束时间（北京时间） <input id="end" type="datetime-local" value="${today}T23:59"></label>
      <label>直播额度（次） <input id="limit" type="number" min="1" max="500" value="20" style="width:88px"></label>
    </div>
    <div class="lg-bar">
      <button type="button" id="load-preset" style="background:#2b6cb0;color:#fff;border-color:#2b6cb0">一键载入 22 款首场奖池（100% / 20 抽）</button>
      <button type="button" id="add">＋ 添加一行奖品</button>
      <button type="button" id="clear-rows">清空列表</button>
      <span id="weight-summary" class="lg-weight-bar">合计：0 / 10000 基点（0.00%）</span>
    </div>
    <div style="overflow:auto;max-height:520px">
      <table class="lg-table">
        <thead>
          <tr>
            <th style="width:128px">奖品 ID</th>
            <th style="min-width:140px">名称</th>
            <th style="width:92px">权重（基点）</th>
            <th style="width:68px">库存</th>
            <th style="width:112px">发放方式</th>
            <th style="min-width:150px">正式商品 ID（仅虚拟入库）</th>
            <th style="min-width:130px">素材文件名</th>
            <th style="width:52px">操作</th>
          </tr>
        </thead>
        <tbody id="pool"></tbody>
      </table>
    </div>
    <div class="lg-bar" style="margin-top:10px">
      <button type="button" id="publish" class="primary">发布场次（默认关闭，发布后在下方开启）</button>
    </div>
    <p id="notice" class="lg-status" role="status">提示：点击「一键载入 22 款首场奖池」可自动填好全部 22 款奖品与 100% 权重，核对后直接点「发布场次」。</p>
  </fieldset>

  <h3>管理库存与开关</h3>
  <div class="lg-bar">
    <select id="sessions" aria-label="场次" style="min-width:280px"></select>
    <button type="button" id="refresh">刷新场次</button>
  </div>
  <div id="stocks"></div>

  <h3>中奖记录与履行</h3>
  <div id="records"></div>
  <button type="button" id="more">下一页</button>`;

  const $ = (id) => root.querySelector('#' + id);
  const notice = (s, type = '') => {
    const el = $('notice');
    el.textContent = s;
    el.className = 'lg-status' + (type ? ' ' + type : '');
  };
  const bind = (id, fn) => {
    $(id).onclick = async () => {
      try { await fn(); } catch (e) { notice('操作失败：' + (e.message || e), 'err'); }
    };
  };

  let sessions = [];
  let cursor = 0;
  let publishedProducts = [];
  let rowSeq = 1;

  function updateWeightSummary() {
    let sum = 0;
    let count = 0;
    for (const row of $('pool').rows) {
      const w = Number(row.querySelector('[data-f="weight"]')?.value || 0);
      if (Number.isFinite(w)) sum += w;
      count++;
    }
    const pct = (sum / 100).toFixed(2);
    const diff = 10000 - sum;
    const el = $('weight-summary');
    if (count > 0 && sum === 10000) {
      el.className = 'lg-weight-bar ok';
      el.textContent = `共 ${count} 款 · 合计 ${sum} / 10000（100.00%）✓ 可发布`;
    } else {
      el.className = 'lg-weight-bar bad';
      el.textContent = `共 ${count} 款 · 合计 ${sum} / 10000（${pct}%）· ${diff > 0 ? `还差 ${diff}` : `超出 ${-diff}`} 基点`;
    }
  }

  function buildProductSelect(currentVal = '') {
    const sel = document.createElement('select');
    sel.dataset.f = 'productId';
    sel.setAttribute('aria-label', '正式商品 ID');
    sel.add(new Option('（不绑定 / 留空）', ''));
    for (const p of publishedProducts) {
      const name = p.published?.name || p.draft?.name || p.id;
      sel.add(new Option(`${name} (${p.id})`, p.id));
    }
    if (currentVal && !publishedProducts.some((p) => p.id === currentVal)) {
      sel.add(new Option(currentVal, currentVal));
    }
    sel.value = currentVal || '';
    return sel;
  }

  function addRow(preset = null) {
    const row = $('pool').insertRow();
    let defaultWeight = 0;
    if (!preset) {
      let curSum = 0;
      for (const r of $('pool').rows) {
        if (r === row) continue;
        curSum += Number(r.querySelector('[data-f="weight"]')?.value || 0);
      }
      defaultWeight = Math.max(0, 10000 - curSum);
    }
    const idVal = preset?.id || `prize-${String(rowSeq++).padStart(2, '0')}`;
    const nameVal = preset?.name || '';
    const weightVal = preset ? preset.weight : defaultWeight;
    const stockVal = preset ? preset.stock : 1;
    const kindVal = preset?.kind || 'physical';
    const prodVal = preset?.productId || '';
    const assetVal = preset?.asset || '';

    const idIn = Object.assign(document.createElement('input'), { value: idVal, placeholder: '唯一英文ID' });
    idIn.dataset.f = 'id';
    const nameIn = Object.assign(document.createElement('input'), { value: nameVal, placeholder: '奖品名称' });
    nameIn.dataset.f = 'name';
    const weightIn = Object.assign(document.createElement('input'), { type: 'number', min: '1', max: '10000', value: String(weightVal) });
    weightIn.dataset.f = 'weight';
    weightIn.oninput = updateWeightSummary;
    const stockIn = Object.assign(document.createElement('input'), { type: 'number', min: '0', max: '9999', value: String(stockVal) });
    stockIn.dataset.f = 'stock';

    const kindSel = document.createElement('select');
    kindSel.dataset.f = 'kind';
    for (const [value, title] of [['physical', '实体待发放'], ['voluntary_task', '自愿整活'], ['virtual', '虚拟入库']]) {
      kindSel.add(new Option(title, value));
    }
    kindSel.value = kindVal;

    const prodSel = buildProductSelect(prodVal);
    prodSel.disabled = kindVal !== 'virtual';
    kindSel.onchange = () => {
      prodSel.disabled = kindSel.value !== 'virtual';
      if (kindSel.value !== 'virtual') prodSel.value = '';
    };

    const assetIn = Object.assign(document.createElement('input'), { value: assetVal, placeholder: '选填 如 01-jiu-coins-3.png' });
    assetIn.dataset.f = 'asset';

    const delBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'lg-del', textContent: '删' });
    delBtn.onclick = () => { row.remove(); updateWeightSummary(); };

    [idIn, nameIn, weightIn, stockIn, kindSel, prodSel, assetIn, delBtn].forEach((node) => {
      row.insertCell().append(node);
    });
    updateWeightSummary();
  }

  function loadFirstShowPreset() {
    $('pool').replaceChildren();
    $('limit').value = '20';
    for (const item of FIRST_SHOW_PRESET) {
      addRow(item);
    }
    rowSeq = FIRST_SHOW_PRESET.length + 1;
    notice('已载入 22 款首场奖池（总权重 10000 / 100.00%，额度 20 抽）。如需某款自动虚拟入库，将其发放方式改为「虚拟入库」并选择对应已发布商品即可。', 'ok');
  }

  async function render(reset = true) {
    if (reset) cursor = 0;
    const s = sessions.find((item) => item.id === $('sessions').value);
    if (!s) {
      $('stocks').textContent = '暂无已发布场次，请在上方创建并发布。';
      $('records').textContent = '';
      $('more').disabled = true;
      return;
    }
    const box = $('stocks');
    box.replaceChildren();
    const enabled = document.createElement('input');
    enabled.type = 'checkbox';
    enabled.checked = s.enabled;
    const label = document.createElement('label');
    label.style.cssText = 'display:inline-flex;align-items:center;gap:6px;font-weight:700;margin-bottom:8px';
    label.append(enabled, ' 开放场次 · 剩余 ' + s.remaining + ' 次');
    box.append(label);

    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px;margin:8px 0';
    const stock = {};
    for (const p of s.pool) {
      const row = document.createElement('label');
      row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border:1px solid #e1ebf6;border-radius:8px;font-size:12.5px';
      const field = document.createElement('input');
      field.type = 'number';
      field.min = 0;
      field.value = p.stock;
      field.style.width = '68px';
      stock[p.id] = field;
      row.append(`${p.name} (${(p.weight / 100).toFixed(1)}%)`, field);
      grid.append(row);
    }
    box.append(grid);

    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'primary';
    save.textContent = '保存库存和开关';
    box.append(save);
    save.onclick = async () => {
      try {
        if (!await confirmAction('确认保存场次库存和开关？')) return;
        await api('manage', {
          id: s.id,
          revision: s.revision,
          enabled: enabled.checked,
          stock: Object.fromEntries(Object.entries(stock).map(([k, v]) => [k, Number(v.value)])),
          confirmed: true,
        });
        await refresh();
        notice('场次库存与开关已保存', 'ok');
      } catch (e) {
        notice('保存失败：' + (e.message || e), 'err');
      }
    };

    const records = await api('records?id=' + encodeURIComponent(s.id) + '&cursor=' + cursor);
    const list = $('records');
    list.replaceChildren();
    if (!records.length) list.textContent = '本页暂无记录';
    for (const r of records) {
      const row = document.createElement('p');
      const states = { pending: '待处理', delivered: '已发放', completed: '已完成', deferred: '已延期', waived: '已豁免' };
      row.textContent = [r.result.prize.name, r.recipient, r.operator, new Date(r.result.time).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }), states[r.state]].join(' · ');
      const actions = r.result.prize.kind === 'physical' ? ['delivered'] : r.result.prize.kind === 'voluntary_task' ? ['completed', 'deferred', 'waived'] : [];
      if (['pending', 'deferred'].includes(r.state)) {
        for (const state of actions.filter((st) => st !== r.state)) {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = states[state];
          b.style.marginLeft = '6px';
          row.append(b);
          b.onclick = async () => {
            try {
              if (await confirmAction('确认标记为' + states[state] + '？')) {
                await api('handle', { id: r.id, previous: r.state, state, confirmed: true });
                await render();
                notice('已更新履行状态为：' + states[state], 'ok');
              }
            } catch (e) {
              notice('更新状态失败：' + (e.message || e), 'err');
            }
          };
        }
      }
      list.append(row);
    }
    $('more').disabled = records.length < 100;
    $('more').onclick = () => { cursor = records.at(-1).cursor; render(false).catch((e) => notice(e.message, 'err')); };
  }

  async function refresh(id = $('sessions').value) {
    sessions = await api('sessions');
    $('sessions').replaceChildren(...sessions.map((s) => new Option(`${new Date(s.start).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })} · ${s.enabled ? '已开放' : '已关闭'} · 余 ${s.remaining} 次`, s.id)));
    if (sessions.some((s) => s.id === id)) $('sessions').value = id;
    await render();
  }

  $('sessions').onchange = () => render().catch((e) => notice(e.message, 'err'));
  bind('refresh', () => refresh());
  bind('add', () => addRow(null));
  bind('load-preset', () => loadFirstShowPreset());
  bind('clear-rows', () => { $('pool').replaceChildren(); rowSeq = 1; updateWeightSummary(); });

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
    if (!Number.isInteger(limit) || limit < 1) throw new Error('直播额度必须是大于 0 的整数');

    const seenIds = new Set();
    const pool = [...$('pool').rows].map((row, idx) => {
      const id = row.querySelector('[data-f="id"]').value.trim();
      const name = row.querySelector('[data-f="name"]').value.trim();
      const weight = Number(row.querySelector('[data-f="weight"]').value);
      const stock = Number(row.querySelector('[data-f="stock"]').value);
      const kind = row.querySelector('[data-f="kind"]').value;
      const productId = kind === 'virtual' ? row.querySelector('[data-f="productId"]').value.trim() : '';
      const asset = row.querySelector('[data-f="asset"]').value.trim();
      if (!id) throw new Error(`第 ${idx + 1} 行缺少奖品 ID`);
      if (seenIds.has(id)) throw new Error(`奖品 ID「${id}」重复，请修改为唯一 ID`);
      seenIds.add(id);
      if (!name) throw new Error(`第 ${idx + 1} 行缺少奖品名称`);
      if (!Number.isInteger(weight) || weight < 1) throw new Error(`第 ${idx + 1} 行「${name}」权重须为正整数基点`);
      if (!Number.isInteger(stock) || stock < 0) throw new Error(`第 ${idx + 1} 行「${name}」库存须为非负整数`);
      if (kind === 'virtual' && !productId) throw new Error(`第 ${idx + 1} 行「${name}」选了虚拟入库，请选择正式商品 ID，或先改回「实体待发放」`);
      return { id, name, weight, stock, kind, productId, asset };
    });

    if (!pool.length) throw new Error('请至少添加 1 款奖品（或点击上方「一键载入 22 款首场奖池」）');
    const sum = pool.reduce((a, p) => a + p.weight, 0);
    if (sum !== 10000) throw new Error(`当前权重合计为 ${sum}，必须严格等于 10000（100.00%）`);

    if (!await confirmAction(`确认发布该直播场次（共 ${pool.length} 款奖品，总概率 100%，额度 ${limit} 抽）？场次初始为关闭状态，发布后可在下方勾选「开放场次」。`)) return;
    notice('正在发布场次…');
    const s = await api('publish', { start, end, limit, pool, enabled: false, confirmed: true });
    await refresh(s.id);
    notice(`✓ 场次已发布成功（ID：${s.id}，共 ${pool.length} 款奖品，额度 ${limit} 抽）！请在下方勾选「开放场次」并点「保存库存和开关」即可开播。`, 'ok');
  });

  // 预加载已发布正式商品用于「虚拟入库」下拉选择，并默认载入 22 款首场模板
  request('winter/catalog')
    .then((cat) => {
      publishedProducts = (cat?.products || []).filter((p) => p.published);
      loadFirstShowPreset();
    })
    .catch(() => {
      loadFirstShowPreset();
    });

  refresh().catch((e) => notice('读取场次列表失败：' + (e.message || e), 'err'));
}
