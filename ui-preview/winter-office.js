(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const token = () => sessionStorage.getItem('buzhi-online-token') || '';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ICONS = {
    back: 'M14 5l-7 7 7 7',
    folder: 'M3 6h7l2 2h9v12H3z',
    sparkle: 'M12 3v3m0 12v3M3 12h3m12 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  };
  const ico = (name) => `<svg class="w-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

  const TABS = [
    { key: 'day', label: '每日委托', cardTitle: '限定卡 · 初雪合影', artKey: 'photo', contain: false, note: '每日 00:00（北京时间）刷新 · 真实委托记录' },
    { key: 'week', label: '每周委托', cardTitle: '限定卡 · 灯塔来信', artKey: 'lighthouse', contain: true, note: '每周一 00:00（北京时间）刷新 · 防止重复领取' },
    { key: 'special', label: '限定委托', cardTitle: '限定卡 · 雪夜心愿', artKey: 'tree', contain: true, note: '岛主特别委托 · 审核通过后领取真实奖励' },
    { key: 'more', label: '更多入口', cardTitle: '海风纪念 · 初来海湾', artKey: 'house', contain: true, note: '七日签到独立发放 · 旧融卡玩法已永久取消' },
  ];

  const ART = {
    sea: '/assets/winter-duo/sea.webp',
    photo: '/assets/winter-duo/photo.png',
    house: '/assets/winter-duo/house.png',
    lighthouse: '/assets/winter-duo/lighthouse.png',
    tree: '/assets/winter-duo/tree.png',
    ticketIcon: '',
  };

  let state = {
    loggedIn: false,
    verified: false,
    me: null,
    balances: { coins: 0, tickets: 0 },
    items: [],
    tab: 0,
    busy: false,
    error: '',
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
    document.body.style.setProperty('--sea', `url("${ART.sea}")`);
    document.body.style.setProperty('--photo', `url("${ART.photo}")`);
    document.body.style.setProperty('--house', `url("${ART.house}")`);
    document.body.style.setProperty('--lighthouse', `url("${ART.lighthouse}")`);
    document.body.style.setProperty('--tree', `url("${ART.tree}")`);
  }

  async function loadManifest() {
    try {
      const r = await fetch('/api/assets-manifest', { cache: 'no-store' });
      if (!r.ok) return;
      const obj = await r.json();
      const m = obj.data || obj;
      const a = m.assets || {}, v = m.versions || {};
      const pick = (slot, fallback) => a[slot] ? `/assets/${slot}?v=${v[slot] || 1}` : fallback;
      ART.sea = pick('decor/winter-office-sea.webp', ART.sea);
      ART.photo = pick('decor/winter-office-photo.webp', ART.photo);
      ART.house = pick('decor/winter-office-house.webp', ART.house);
      ART.lighthouse = pick('decor/winter-office-lighthouse.webp', ART.lighthouse);
      ART.tree = pick('decor/winter-office-tree.webp', ART.tree);
      ART.ticketIcon = a['decor/gacha-ticket-icon.webp'] ? `/assets/decor/gacha-ticket-icon.webp?v=${v['decor/gacha-ticket-icon.webp'] || 1}` : '';
      applyArtVars();
    } catch {}
  }

  async function api(path, body) {
    const t = token();
    if (!t) throw Object.assign(Error('请先登录已认证的岛民账号'), { status: 401 });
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

  function coinIcon() {
    return '<i class="coin" aria-hidden="true">✦</i>';
  }
  function ticketIcon() {
    if (ART.ticketIcon) {
      return `<img class="ticket-img" src="${esc(ART.ticketIcon)}" alt="永久扭蛋券" onerror="this.outerHTML='<i class=ticket-fallback>♡</i>'">`;
    }
    return '<i class="ticket-fallback" aria-hidden="true">♡</i>';
  }

  function rewardHtml(t) {
    const parts = [];
    if ((t.rewardType === 'coins' || t.rewardType === 'both') && t.rewardCoins > 0) {
      parts.push(`<span class="reward">${coinIcon()}<span>${t.rewardCoins}</span></span>`);
    }
    if ((t.rewardType === 'tickets' || t.rewardType === 'both') && t.rewardTickets > 0) {
      parts.push(`<span class="reward">${ticketIcon()}<span>${t.rewardTickets}</span></span>`);
    }
    return parts.join(' ') || '<span class="reward">—</span>';
  }

  function groupOf(t) {
    if (t.id.startsWith('special:')) return 'special';
    return t.period === 'week' ? 'week' : 'day';
  }

  function tasksForTab(tabIdx) {
    const key = TABS[tabIdx].key;
    if (key === 'more') return [];
    return state.items
      .filter((t) => groupOf(t) === key)
      .sort((a, b) => Number(!!a.claimed) - Number(!!b.claimed));
  }

  function progressForTab(tabIdx) {
    const list = tasksForTab(tabIdx);
    if (!list.length) return { done: 0, total: 0, pct: 0 };
    const done = list.filter((t) => t.claimed || t.completed).length;
    return { done, total: list.length, pct: Math.round((done / list.length) * 100) };
  }

  function anim(el, frames, duration = 420) {
    if (!el || !el.animate) return { finished: Promise.resolve() };
    return el.animate(frames, {
      duration: reduce ? 1 : duration,
      easing: 'cubic-bezier(.2,.68,.28,1)',
    });
  }

  async function flyReward(sourceEl, isTicket) {
    const balEl = $('#w-balance');
    if (reduce || !sourceEl || !balEl) return;
    const clone = sourceEl.cloneNode(true);
    const a = sourceEl.getBoundingClientRect();
    const z = balEl.getBoundingClientRect();
    clone.classList.add('fly');
    clone.style.left = a.left + 'px';
    clone.style.top = a.top + 'px';
    document.body.append(clone);
    const x = z.left + z.width * (isTicket ? 0.72 : 0.26) - a.left;
    const y = z.top - a.top;
    try {
      await anim(clone, [
        {},
        { translate: `${x * 0.35}px ${y * 0.55 - 42}px`, scale: 1.65, rotate: '-20deg' },
        { translate: `${x}px ${y}px`, scale: 0.72 },
      ], 660).finished;
    } finally {
      clone.remove();
    }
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

  async function refreshData() {
    if (!token()) {
      state.loggedIn = false;
      state.verified = false;
      state.me = null;
      state.items = [];
      render();
      return;
    }
    try {
      const me = await api('me');
      state.loggedIn = true;
      state.me = me;
      state.verified = me.membership?.status === 'verified';
      state.balances.coins = me.coins ?? 0;
      if (state.verified) {
        const comm = await api('commissions');
        state.items = comm.items || [];
        state.balances = comm.balances || state.balances;
        state.error = '';
      } else {
        state.items = [];
      }
    } catch (e) {
      state.error = e.message || '加载失败';
      if (e.status === 401) {
        state.loggedIn = false;
        state.verified = false;
      }
    }
    render();
  }

  async function doClaim(task, btnEl) {
    if (state.busy) return;
    state.busy = true;
    if (btnEl) btnEl.disabled = true;
    try {
      const rewardEl = btnEl?.closest('.row')?.querySelector('.row-reward');
      await api('commissions/claim', { taskId: task.id });
      const isTicket = task.rewardType === 'tickets' || (task.rewardType === 'both' && task.rewardTickets > 0);
      await flyReward(rewardEl, isTicket);
      await refreshData();
      const parts = [];
      if ((task.rewardType === 'coins' || task.rewardType === 'both') && task.rewardCoins > 0) parts.push(`+${task.rewardCoins} 金币`);
      if ((task.rewardType === 'tickets' || task.rewardType === 'both') && task.rewardTickets > 0) parts.push(`+${task.rewardTickets} 永久扭蛋券`);
      toast('奖励已到账：' + (parts.join(' · ') || '已记入账本'));
    } catch (e) {
      toast(e.message || '领取失败，请刷新重试');
      await refreshData();
    } finally {
      state.busy = false;
    }
  }

  async function openQuizModal(task) {
    try {
      const qData = await api('quiz');
      const questions = qData.questions || [];
      if (!questions.length) {
        toast('今日题目尚未就绪，请稍后再试');
        return;
      }
      const qHtml = questions.map((q, idx) => `
        <div class="quiz-q">
          <strong>${idx + 1}. ${esc(q.prompt)}</strong>
          ${(q.options || []).map((o) => `
            <label class="quiz-opt">
              <input type="radio" name="q_${esc(q.id)}" value="${esc(o.id)}" required>
              <span>${esc(o.text)}</span>
            </label>
          `).join('')}
        </div>
      `).join('');
      openModal(task.name || '岛民默契试炼', `
        <p>每日五道默契题，答对至少 3 题即可完成试炼并领取 ${task.rewardCoins || 5} 金币。</p>
        <form id="w-quiz-form">
          ${qHtml}
          <div class="actions">
            <button type="button" class="pill" id="w-quiz-cancel">取消</button>
            <button type="submit" class="cta" id="w-quiz-submit">提交答案</button>
          </div>
        </form>
      `, true);
      $('#w-quiz-cancel').onclick = closeModal;
      $('#w-quiz-form').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const answers = questions.map((q) => ({ questionId: q.id, optionId: String(fd.get('q_' + q.id) || '') }));
        if (answers.some((a) => !a.optionId)) {
          toast('请先完成全部 5 道题再提交');
          return;
        }
        const sub = $('#w-quiz-submit');
        sub.disabled = true;
        try {
          const res = await api('quiz/submit', { date: qData.date, answers });
          closeModal();
          await refreshData();
          const score = Number.isInteger(res.score) ? res.score : 0;
          toast(res.passed ? `答对 ${score} / ${questions.length} 题，已通过试炼，点击「领取」领 ${task.rewardCoins || 5} 金币！` : `本次答对 ${score} / ${questions.length} 题，答对至少 3 题即可通过，可再次作答哦`);
        } catch (err) {
          toast(err.message);
          sub.disabled = false;
        }
      };
    } catch (e) {
      toast(e.message);
    }
  }

  function openDiaryModal(task) {
    openModal(task.name || '岛屿观察日记', `
      <p>记录一件岛上小事或本周心情（30–2000 字，防止重复提交，每周限领 1 次）。</p>
      <form id="w-diary-form">
        <textarea id="w-diary-input" minlength="30" maxlength="2000" required placeholder="写下本周的小岛观察与心情吧（至少 30 字）…"></textarea>
        <div class="actions">
          <button type="button" class="pill" id="w-diary-cancel">取消</button>
          <button type="submit" class="cta" id="w-diary-submit">提交观察日记</button>
        </div>
      </form>
    `, true);
    $('#w-diary-cancel').onclick = closeModal;
    $('#w-diary-form').onsubmit = async (e) => {
      e.preventDefault();
      const content = $('#w-diary-input').value.trim();
      const sub = $('#w-diary-submit');
      sub.disabled = true;
      try {
        await api('commissions/diary', { content });
        closeModal();
        await refreshData();
        toast('观察日记已提交，现在可以领取本周永久扭蛋券啦！');
      } catch (err) {
        toast(err.message);
        sub.disabled = false;
      }
    };
  }

  function openGreetingModal(task) {
    openModal(task.name || '海风问候', `
      <p>写下一句今日海风问候（5–300 字）。</p>
      <form id="w-greet-form">
        <textarea id="w-greet-input" minlength="5" maxlength="300" required placeholder="向小岛和大家打个招呼吧…"></textarea>
        <div class="actions">
          <button type="button" class="pill" id="w-greet-cancel">取消</button>
          <button type="submit" class="cta" id="w-greet-submit">送出问候</button>
        </div>
      </form>
    `, true);
    $('#w-greet-cancel').onclick = closeModal;
    $('#w-greet-form').onsubmit = async (e) => {
      e.preventDefault();
      const content = $('#w-greet-input').value.trim();
      const sub = $('#w-greet-submit');
      sub.disabled = true;
      try {
        await api('commissions/greeting', { content });
        closeModal();
        await refreshData();
        toast('今日海风问候已送出，点击领取奖励！');
      } catch (err) {
        toast(err.message);
        sub.disabled = false;
      }
    };
  }

  function openSpecialModal(task) {
    openModal(task.name || '岛主特别委托', `
      ${task.description ? `<p>${esc(task.description)}</p>` : ''}
      ${task.threshold ? `<p>参与门槛：${esc(task.threshold)}</p>` : ''}
      <p>请填写 15 至 2000 字的真实参与说明，提交岛主审核通过后即可领取奖励。</p>
      <form id="w-sp-form">
        <textarea id="w-sp-input" minlength="15" maxlength="2000" required placeholder="填写本次特别委托的参与说明…"></textarea>
        <div class="actions">
          <button type="button" class="pill" id="w-sp-cancel">取消</button>
          <button type="submit" class="cta" id="w-sp-submit">提交审核</button>
        </div>
      </form>
    `, true);
    $('#w-sp-cancel').onclick = closeModal;
    $('#w-sp-form').onsubmit = async (e) => {
      e.preventDefault();
      const content = $('#w-sp-input').value.trim();
      const sub = $('#w-sp-submit');
      sub.disabled = true;
      try {
        await api('commissions/special', { id: task.id.slice(8), content });
        closeModal();
        await refreshData();
        toast('参与说明已提交，等待岛主审核');
      } catch (err) {
        toast(err.message);
        sub.disabled = false;
      }
    };
  }

  function openCoinCodeModal() {
    openModal('兑换金币码', `
      <p>输入岛主发放的正式金币兑换码，核验后直接入账。</p>
      <form id="w-code-form">
        <input id="w-code-input" maxlength="80" required placeholder="请输入金币兑换码" autocomplete="off">
        <div class="actions">
          <button type="button" class="pill" id="w-code-cancel">取消</button>
          <button type="submit" class="cta" id="w-code-submit">立即兑换</button>
        </div>
      </form>
    `, true);
    $('#w-code-cancel').onclick = closeModal;
    $('#w-code-form').onsubmit = async (e) => {
      e.preventDefault();
      const code = $('#w-code-input').value.trim();
      const sub = $('#w-code-submit');
      sub.disabled = true;
      try {
        const res = await api('redeem-coin-code', { code });
        closeModal();
        await refreshData();
        toast(`兑换成功！已到账 ${res.amount} 金币`);
      } catch (err) {
        toast(err.message);
        sub.disabled = false;
      }
    };
  }

  function renderTaskRow(t) {
    const statusDesc = t.unavailableReason
      || (t.claimed ? '奖励已领取并记入账本'
      : t.completed ? '已完成，点击右侧按钮领取奖励'
      : t.submitted ? ('审核状态：' + ({ pending: '待审核', approved: '已通过', rejected: '已驳回，可重新提交' }[t.decision] || t.decision))
      : (t.description || '完成委托即可领取真实奖励'));

    const progText = t.claimed || t.completed ? '1/1' : '0/1';
    let btnHtml = '';
    if (t.claimed) {
      btnHtml = `<button type="button" disabled>✓ 已领取</button>`;
    } else if (!t.available) {
      btnHtml = `<button type="button" disabled>${esc(t.unavailableReason?.includes('结束') ? '已过期' : '暂未开放')}</button>`;
    } else if (t.completed) {
      btnHtml = `<button type="button" class="cta" data-claim="${esc(t.id)}">领取</button>`;
    } else if (t.submitted && t.decision === 'pending') {
      btnHtml = `<button type="button" disabled>审核中</button>`;
    } else {
      const label = { quiz: '答题', diary: '写日记', greeting: '留言', creative: '去投稿' }[t.id] || '前往';
      btnHtml = `<button type="button" class="pill" data-go="${esc(t.id)}">${label}</button>`;
    }

    return `
      <div class="row ${t.claimed || !t.available ? 'muted' : ''}" data-task="${esc(t.id)}">
        <div class="row-title">
          <strong>${esc(t.name)}</strong>
          <span>${esc(statusDesc)}</span>
        </div>
        <small class="prog">${progText}</small>
        <div class="row-reward">${rewardHtml(t)}</div>
        ${btnHtml}
      </div>
    `;
  }

  function renderMoreRows() {
    return `
      <div class="row">
        <div class="row-title">
          <strong>七日签到手账（12.25 – 12.31）</strong>
          <span>独立开放，累计 200 金币 + 8 张永久扭蛋券（不与事务所重复发奖）</span>
        </div>
        <small class="prog">独立</small>
        <div class="row-reward"><span class="reward">${coinIcon()}200 ${ticketIcon()}8</span></div>
        <a class="cta row-btn" href="/winter-checkin.html">前往签到</a>
      </div>
      <div class="row">
        <div class="row-title">
          <strong>雪啾冬日扭蛋屋</strong>
          <span>12.25 – 12.31 每日免费 1 次，使用永久扭蛋券抽取装扮与纪念品</span>
        </div>
        <small class="prog">开放</small>
        <div class="row-reward"><span class="reward">${ticketIcon()}抽赏</span></div>
        <a class="pill row-btn" href="/winter-gacha.html">进入扭蛋屋</a>
      </div>
      <div class="row">
        <div class="row-title">
          <strong>金币兑换码</strong>
          <span>如有岛主发放的正式金币兑换码，可在此核验入账</span>
        </div>
        <small class="prog">工具</small>
        <div class="row-reward"><span class="reward">${coinIcon()}入账</span></div>
        <button type="button" class="pill" id="w-open-coincode">输入兑换码</button>
      </div>
    `;
  }

  function renderLeftCard() {
    const cur = TABS[state.tab];
    const prog = progressForTab(state.tab);
    const barLabel = cur.key === 'more'
      ? '不吱岛'
      : `${prog.done} / ${prog.total || 0}`;
    const pct = cur.key === 'more' ? 100 : prog.pct;
    return `
      <button type="button" class="paper" id="w-polaroid" aria-label="${esc(cur.cardTitle)}">
        <span class="photo ${cur.contain ? 'contain' : ''}" style="background-image:var(--${cur.artKey})"></span>
        <span class="paper-title">${esc(cur.cardTitle)}</span>
        <span class="bar"><i><u style="width:${pct}%"></u></i><span>${barLabel}</span></span>
      </button>
    `;
  }

  function render() {
    const root = $('#office-root');
    if (!root) return;

    const balHtml = state.loggedIn
      ? `<a class="pill" id="w-balance" href="/resident.html" aria-label="当前金币与扭蛋券"><span class="reward">${coinIcon()}<span>${state.balances.coins}</span></span>　<span class="reward">${ticketIcon()}<span>${state.balances.tickets}</span></span></a>`
      : `<a class="pill" href="/passport.html">登录通行证</a>`;

    const headerHtml = `
      <header class="wduo-header">
        <a class="back-link" href="/">${ico('back')}<span class="sep">|</span><span>岛民事务所</span></a>
        ${balHtml}
        <a class="pill" href="/resident.html">岛民空间</a>
      </header>
    `;

    if (!state.loggedIn) {
      root.innerHTML = headerHtml + `
        <main class="wduo-main" style="justify-content:center">
          <section class="glass auth-card">
            <h2>海风委托簿 · 请先登录</h2>
            <p>登录已认证的岛民账号后，即可查看每日默契试炼、每周观察日记与岛主特别委托，并领取真实金币与永久扭蛋券。</p>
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
            <h2>当前账号尚未完成岛民认证</h2>
            <p>海风委托簿仅对已认证的正式岛民开放。请先在通行证页面提交抖音号认证，通过后即可参与委托并领奖。</p>
            <div class="actions">
              <a class="cta" href="/passport.html#membershipApplication">前往申请岛民认证 ↗</a>
              <a class="pill" href="/resident.html">返回岛民空间</a>
            </div>
          </section>
        </main>
      `;
      return;
    }

    const list = tasksForTab(state.tab);
    const curTab = TABS[state.tab];
    const rowsHtml = curTab.key === 'more'
      ? renderMoreRows()
      : (list.length
        ? list.map(renderTaskRow).join('')
        : `<div class="row muted"><div class="row-title"><strong>本分类暂无开放中的委托</strong><span>后续将由岛主在后台陆续开放，敬请期待。</span></div><small class="prog">—</small><div class="row-reward">—</div><button type="button" disabled>敬请期待</button></div>`);

    root.innerHTML = headerHtml + `
      <main class="wduo-main">
        ${renderLeftCard()}
        <section class="panel glass" aria-label="海风委托列表">
          <div class="tabs" role="tablist">
            <i class="tab-slider active" style="transform:translateX(${state.tab * 100}%)"></i>
            ${TABS.map((t, i) => `<button type="button" role="tab" aria-selected="${state.tab === i}" class="${state.tab === i ? 'on' : ''}" data-tab="${i}">${ico('folder')} ${esc(t.label)}</button>`).join('')}
          </div>
          <div class="list" id="w-task-list">${rowsHtml}</div>
          <div class="note">${esc(curTab.note)}</div>
        </section>
      </main>
    `;

    // Bind tab switching
    root.querySelectorAll('[data-tab]').forEach((b) => {
      b.onclick = () => {
        if (state.busy) return;
        state.tab = Number(b.dataset.tab);
        render();
        anim($('#w-task-list'), [{ opacity: 0, translate: '14px' }, {}], 280);
      };
    });

    // Bind Polaroid tilt & click
    const pol = $('#w-polaroid');
    if (pol) {
      pol.onpointermove = (e) => {
        if (reduce || e.pointerType === 'touch') return;
        const r = pol.getBoundingClientRect();
        pol.style.transform = `perspective(800px) rotate(-4deg) rotateY(${((e.clientX - r.left) / r.width - 0.5) * 16}deg) rotateX(${(0.5 - (e.clientY - r.top) / r.height) * 11}deg)`;
      };
      pol.onpointerleave = () => { pol.style.transform = ''; };
      pol.onclick = () => {
        const cur = TABS[state.tab];
        const prog = progressForTab(state.tab);
        openModal(cur.cardTitle, `
          <div class="view"><div class="paper"><span class="photo ${cur.contain ? 'contain' : ''}" style="background-image:var(--${cur.artKey})"></span><span class="paper-title">${esc(cur.cardTitle)}</span></div></div>
          <p>${cur.key === 'more' ? '不吱岛冬日庆典 · 海风委托簿' : `当前分类已完成 ${prog.done} / ${prog.total} 项委托`}</p>
          <div class="actions"><button type="button" class="cta" id="w-pol-close">收起</button></div>
        `);
        $('#w-pol-close').onclick = closeModal;
      };
    }

    // Bind task actions & claims
    root.querySelectorAll('[data-claim]').forEach((btn) => {
      btn.onclick = () => {
        const task = state.items.find((x) => x.id === btn.dataset.claim);
        if (task) doClaim(task, btn);
      };
    });
    root.querySelectorAll('[data-go]').forEach((btn) => {
      btn.onclick = () => {
        const task = state.items.find((x) => x.id === btn.dataset.go);
        if (!task) return;
        if (task.id === 'quiz') openQuizModal(task);
        else if (task.id === 'diary') openDiaryModal(task);
        else if (task.id === 'greeting') openGreetingModal(task);
        else if (task.id === 'creative') location.href = '/resident.html';
        else if (task.id.startsWith('special:')) openSpecialModal(task);
      };
    });
    const codeBtn = $('#w-open-coincode');
    if (codeBtn) codeBtn.onclick = openCoinCodeModal;
  }

  // Gentle falling snow canvas (disabled on prefers-reduced-motion)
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
  loadManifest().then(() => refreshData());
})();
