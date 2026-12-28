(() => {
  'use strict';
  if (customElements.get('bzi-site-nav')) return;

  const TOKEN_KEY = 'buzhi-online-token';
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const TICKET_SVG = '<svg class="bzi-tk-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5V10a2 2 0 0 0 0 4v3.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5V14a2 2 0 0 0 0-4V6.5Z"/><path d="M15 5v2.2M15 10.4v3.2M15 16.8V19"/></svg>';
  const COIN_SVG = '<svg class="bzi-coin-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M9.5 10.2c0-1.1 1.1-1.7 2.5-1.7s2.5.6 2.5 1.7-1.1 1.6-2.5 1.8-2.5.7-2.5 1.8 1.1 1.7 2.5 1.7 2.5-.6 2.5-1.7"/></svg>';
  const CHEVRON_SVG = '<svg class="bzi-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>';
  const MENU_SVG = '<svg class="bzi-menu-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';

  const shared = {
    loaded: false,
    loading: null,
    modules: null,
    festival: null,
    ticketIconUrl: '',
    user: null, // { id, nickname, coins, verified, tickets, identity }
  };

  const instances = new Set();

  function normPath(p) {
    const clean = String(p || '/').replace(/^\/ui-preview(?=\/)/, '').replace(/\/index\.html$/, '/');
    if (clean === '/index.html' || clean === '/winter-tree.html' || clean === '') return '/';
    if (clean === '/commissions.html') return '/office.html';
    return clean;
  }

  function isCurrent(href) {
    const cur = normPath(location.pathname);
    const target = normPath(href);
    if (target === '/') return cur === '/';
    if (target.endsWith('/')) return cur.startsWith(target);
    return cur === target;
  }

  async function fetchJson(url, opts = {}) {
    const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000), ...opts });
    if (!r.ok) throw Object.assign(Error('HTTP ' + r.status), { status: r.status });
    return r.json();
  }

  async function loadShared(force = false) {
    if (shared.loading && !force) return shared.loading;
    const task = (async () => {
      const token = sessionStorage.getItem(TOKEN_KEY) || '';
      const [modRes, festRes, manRes, meRes, tkRes] = await Promise.allSettled([
        fetchJson('/api/site-modules'),
        fetchJson('/api/winter/festival'),
        fetchJson('/api/assets-manifest'),
        token ? fetchJson('/api/me', { headers: { Authorization: 'Bearer ' + token } }) : Promise.resolve(null),
        token ? fetchJson('/api/winter/tickets', { headers: { Authorization: 'Bearer ' + token } }) : Promise.resolve(null),
      ]);

      if (modRes.status === 'fulfilled' && modRes.value?.modules) {
        shared.modules = modRes.value.modules;
        window.__BUZHI_MODULES__ = shared.modules;
      }
      if (festRes.status === 'fulfilled' && festRes.value) {
        shared.festival = festRes.value;
      }
      if (manRes.status === 'fulfilled' && manRes.value) {
        const m = manRes.value.data || manRes.value;
        const a = m.assets || {}, v = m.versions || {};
        shared.ticketIconUrl = a['decor/gacha-ticket-icon.webp']
          ? `/assets/decor/gacha-ticket-icon.webp?v=${v['decor/gacha-ticket-icon.webp'] || 1}`
          : '';
      }

      if (token && meRes.status === 'fulfilled' && meRes.value && meRes.value.id) {
        const me = meRes.value;
        const verified = me.membership?.status === 'verified' || me.status === 'islander';
        const tk = (tkRes.status === 'fulfilled' && typeof tkRes.value?.balance === 'number')
          ? tkRes.value.balance
          : null;
        shared.user = {
          id: me.id,
          nickname: me.identity?.nickname || me.nickname || '岛民',
          coins: typeof me.coins === 'number' ? me.coins : 0,
          verified,
          tickets: tk,
          identity: me.identity || {
            nickname: me.nickname || '岛民',
            avatarSource: 'default',
            avatarUrl: null,
            avatarFrame: null,
          },
        };
      } else if (!token || (meRes.status === 'rejected' && meRes.reason?.status === 401)) {
        shared.user = null;
      }

      shared.loaded = true;
      for (const inst of instances) inst.render();
    })();
    shared.loading = task.finally(() => { shared.loading = null; });
    return shared.loading;
  }

  function modOpen(id, fallback = true) {
    if (!shared.modules || !shared.modules[id]) return fallback;
    return shared.modules[id].isOpen === true;
  }

  function getNavModel() {
    // Festival active? Default true until server explicitly reports active: false
    const festActive = shared.festival ? shared.festival.active !== false : true;
    const shopOpen = modOpen('winter_shop', false);
    const studioOpen = modOpen('studio', false);
    const gachaOpen = modOpen('winter_gacha', true);
    const checkinOpen = modOpen('winter_checkin', true);
    const officeOpen = modOpen('office', true);
    const residentOpen = modOpen('resident', true);

    const festivalItems = [];
    if (festActive) {
      if (checkinOpen) {
        festivalItems.push({ label: '七日签到', desc: '12.25 — 12.31 每日集章领金币与扭蛋券', href: '/winter-checkin.html', icon: '❄' });
      }
      if (gachaOpen) {
        festivalItems.push({ label: '雪啾扭蛋屋', desc: '抽取冬日限定纪念品、头像框与勋章', href: '/winter-gacha.html', icon: '✦' });
      }
      if (shopOpen) {
        festivalItems.push({ label: '岛民 OC 周边商店', desc: '使用岛屿金币兑换岛民原创 OC 周边', href: '/winter-shop.html', icon: '✧' });
      }
    } else if (shopOpen) {
      festivalItems.push({ label: '岛民 OC 周边商店', desc: '使用岛屿金币兑换岛民原创 OC 周边', href: '/winter-shop.html', icon: '✧' });
    }

    const exploreItems = [
      { label: '3D 登岛导览', desc: '旋转缩放主岛全景，点击建筑直达', href: '/guide.html', icon: '⛵' },
      { label: '岛民回廊', desc: '逛逛岛民与 OC 们的专属档案画廊', href: '/islanders.html', icon: '◈' },
      { label: '回忆收藏室', desc: '翻阅已收集的星海回忆与岛屿纪念', href: '/collection.html', icon: '✶' },
      { label: '岛主信箱', desc: '读一封来自菜菜与吱吱的海风来信', href: '/mailbox.html', icon: '✉' },
      { label: '苦情气象局', desc: '看看此刻心里正在下什么天气', href: '/weather/', icon: '☁' },
    ];
    // After festival ends, permanent Gacha House moves automatically into Island Exploration
    if (!festActive && gachaOpen) {
      exploreItems.push({ label: '雪啾扭蛋屋', desc: '常驻扭蛋机 · 使用永久扭蛋券抽取装扮', href: '/winter-gacha.html', icon: '✦' });
    }
    if (studioOpen) {
      exploreItems.push({ label: '岛民工坊', desc: '自由拼贴 OC 与贴纸，设计专属周边', href: '/studio/', icon: '✎' });
    }

    return {
      festActive,
      officeOpen,
      residentOpen,
      festivalItems,
      exploreItems,
    };
  }

  function avatarMarkup(user, size = 30) {
    const id = user.identity || {};
    const ch = Array.from(user.nickname || '岛')[0] || '岛';
    const hasOc = id.avatarSource === 'oc' && id.avatarUrl;
    const inner = hasOc
      ? `<img class="bzi-av-img" src="${esc(id.avatarUrl)}" alt="" draggable="false">`
      : `<span class="bzi-av-char">${esc(ch)}</span>`;
    const frame = id.avatarFrame?.image
      ? `<img class="bzi-av-frame" src="${esc(id.avatarFrame.image)}" alt="" draggable="false">`
      : '';
    return `<span class="bzi-av" style="--av:${size}px">${inner}${frame}</span>`;
  }

  function ticketIconMarkup() {
    if (shared.ticketIconUrl) {
      return `<img class="bzi-tk-img" src="${esc(shared.ticketIconUrl)}" alt="" onerror="this.style.display='none'">`;
    }
    return TICKET_SVG;
  }

  const STYLES = `
    :host {
      --bzi-ink: #1e375a;
      --bzi-ink-soft: #4e698d;
      --bzi-glass: var(--bzi-home-glass, linear-gradient(135deg, rgba(255, 253, 250, 0.86), rgba(235, 245, 255, 0.80)));
      --bzi-glass-panel: linear-gradient(155deg, rgba(255, 254, 252, 0.96), rgba(236, 246, 255, 0.94));
      --bzi-border: rgba(255, 255, 255, 0.92);
      --bzi-line: rgba(164, 196, 228, 0.34);
      --bzi-hover: rgba(212, 232, 252, 0.56);
      --bzi-active: rgba(196, 222, 248, 0.68);
      --bzi-accent: #3d639c;
      --bzi-shadow: 0 8px 26px rgba(34, 66, 112, 0.10);
      --bzi-panel-shadow: 0 18px 46px rgba(26, 54, 96, 0.16);
      display: block;
      color: var(--bzi-ink);
      font-family: 'Buzhi Rounded', 'PingFang SC', 'Microsoft YaHei', system-ui, -apple-system, sans-serif;
      font-size: 14px;
      line-height: 1.4;
      -webkit-font-smoothing: antialiased;
    }
    * { box-sizing: border-box; }
    a, button {
      font: inherit;
      color: inherit;
      -webkit-tap-highlight-color: transparent;
    }
    button { cursor: pointer; background: none; border: 0; padding: 0; }
    a { text-decoration: none; }
    [hidden] { display: none !important; }

    /* Full bar */
    .bzi-bar {
      width: 100%;
      background: var(--bzi-glass);
      border-bottom: 1px solid var(--bzi-border);
      box-shadow: var(--bzi-shadow);
      backdrop-filter: blur(18px) saturate(1.25);
      -webkit-backdrop-filter: blur(18px) saturate(1.25);
    }
    :host([mode="float"]) .bzi-bar {
      border: 1px solid var(--bzi-border);
      border-radius: 28px;
      box-shadow: 0 10px 30px rgba(28, 56, 98, 0.12);
    }
    .bzi-inner {
      max-width: 1280px;
      height: 56px;
      margin: 0 auto;
      padding: 0 20px;
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 12px;
    }

    /* Compact mode (for immersive gacha / 3D guide) */
    .bzi-compact {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 42px;
      padding: 4px 6px 4px 10px;
      border-radius: 999px;
      background: var(--bzi-glass);
      border: 1px solid var(--bzi-border);
      box-shadow: var(--bzi-shadow);
      backdrop-filter: blur(16px) saturate(1.2);
      -webkit-backdrop-filter: blur(16px) saturate(1.2);
    }
    .bzi-compact .bzi-brand small { display: none; }
    .bzi-compact .bzi-brand strong { font-size: 14px; }
    .bzi-compact .bzi-brand img { width: 22px; height: 22px; }
    .bzi-compact-sep {
      width: 1px;
      height: 18px;
      background: var(--bzi-line);
      margin: 0 4px;
    }
    .bzi-compact-menu {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 32px;
      padding: 0 10px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 600;
      color: var(--bzi-ink);
      transition: background .16s ease;
    }
    .bzi-compact-menu:hover { background: var(--bzi-hover); }

    /* Brand */
    .bzi-brand {
      justify-self: start;
      display: inline-flex;
      align-items: center;
      gap: 9px;
      white-space: nowrap;
      border-radius: 14px;
      padding: 4px 6px 4px 2px;
      transition: opacity .16s ease;
    }
    .bzi-brand:hover { opacity: 0.86; }
    .bzi-brand img {
      width: 28px;
      height: 28px;
      display: block;
      flex-shrink: 0;
    }
    .bzi-brand strong {
      display: block;
      font-size: 16px;
      font-weight: 700;
      letter-spacing: .04em;
      line-height: 1.1;
      color: var(--bzi-ink);
    }
    .bzi-brand small {
      display: block;
      font-size: 9.5px;
      letter-spacing: .16em;
      color: var(--bzi-ink-soft);
      line-height: 1.2;
      margin-top: 1px;
    }

    /* Center nav */
    .bzi-center {
      justify-self: center;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .bzi-link, .bzi-drop-btn {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 36px;
      padding: 0 14px;
      border-radius: 999px;
      font-size: 14.5px;
      font-weight: 500;
      color: var(--bzi-ink);
      white-space: nowrap;
      transition: background .16s ease, color .16s ease;
    }
    .bzi-link:hover, .bzi-drop-btn:hover,
    .bzi-drop-btn[aria-expanded="true"] {
      background: var(--bzi-hover);
    }
    .bzi-link[aria-current="page"],
    .bzi-drop-btn[data-active="true"] {
      background: var(--bzi-active);
      color: #163058;
      font-weight: 700;
    }
    .bzi-link[aria-disabled="true"] {
      opacity: 0.52;
      cursor: not-allowed;
      pointer-events: none;
    }
    .bzi-sep {
      width: 1px;
      height: 14px;
      background: var(--bzi-line);
      margin: 0 2px;
      flex-shrink: 0;
    }
    .bzi-chev {
      width: 14px;
      height: 14px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.9;
      stroke-linecap: round;
      stroke-linejoin: round;
      opacity: .72;
      transition: transform .18s ease;
    }
    .bzi-drop-btn[aria-expanded="true"] .bzi-chev,
    .bzi-user-btn[aria-expanded="true"] .bzi-chev {
      transform: rotate(180deg);
    }

    /* Dropdown container */
    .bzi-drop {
      position: relative;
    }
    .bzi-panel {
      position: absolute;
      top: calc(100% + 10px);
      left: 50%;
      transform: translateX(-50%);
      min-width: 248px;
      padding: 8px;
      border-radius: 18px;
      background: var(--bzi-glass-panel);
      border: 1px solid var(--bzi-border);
      box-shadow: var(--bzi-panel-shadow);
      backdrop-filter: blur(22px) saturate(1.25);
      -webkit-backdrop-filter: blur(22px) saturate(1.25);
      display: grid;
      gap: 3px;
      z-index: 1000;
    }
    .bzi-panel.bzi-panel-right {
      left: auto;
      right: 0;
      transform: none;
      min-width: 240px;
    }
    .bzi-item {
      display: flex;
      align-items: center;
      gap: 11px;
      padding: 9px 11px;
      border-radius: 12px;
      color: var(--bzi-ink);
      transition: background .14s ease;
      text-align: left;
      width: 100%;
    }
    .bzi-item:hover { background: var(--bzi-hover); }
    .bzi-item[aria-current="page"] {
      background: var(--bzi-active);
      font-weight: 700;
    }
    .bzi-item-ico {
      width: 30px;
      height: 30px;
      border-radius: 10px;
      background: rgba(215, 233, 252, 0.72);
      display: grid;
      place-items: center;
      font-size: 14px;
      color: var(--bzi-accent);
      flex-shrink: 0;
    }
    .bzi-item-text {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .bzi-item-title {
      font-size: 13.5px;
      font-weight: 600;
      color: var(--bzi-ink);
      line-height: 1.25;
    }
    .bzi-item-desc {
      font-size: 11px;
      color: var(--bzi-ink-soft);
      line-height: 1.35;
      margin-top: 2px;
    }

    /* Right side: User / Login */
    .bzi-right {
      justify-self: end;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .bzi-login-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 34px;
      padding: 0 18px;
      border-radius: 999px;
      background: linear-gradient(120deg, #4b72b5, #736cb6);
      color: #fff;
      font-size: 13.5px;
      font-weight: 600;
      letter-spacing: .04em;
      box-shadow: 0 4px 14px rgba(64, 96, 158, 0.24);
      white-space: nowrap;
      transition: filter .16s ease, transform .16s ease;
    }
    .bzi-login-btn:hover { filter: brightness(1.06); transform: translateY(-1px); }

    .bzi-user-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      height: 38px;
      padding: 3px 10px 3px 5px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.62);
      border: 1px solid rgba(255, 255, 255, 0.9);
      transition: background .16s ease;
    }
    .bzi-user-btn:hover,
    .bzi-user-btn[aria-expanded="true"] {
      background: rgba(255, 255, 255, 0.92);
    }
    .bzi-user-name {
      max-width: 110px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 13.5px;
      font-weight: 600;
      color: var(--bzi-ink);
    }

    /* Avatar with equipped frame */
    .bzi-av {
      position: relative;
      width: var(--av, 30px);
      height: var(--av, 30px);
      border-radius: 50%;
      background: linear-gradient(145deg, #c6def8, #e6daf8);
      display: inline-grid;
      place-items: center;
      flex-shrink: 0;
      overflow: visible;
    }
    .bzi-av-img {
      width: 100%;
      height: 100%;
      border-radius: 50%;
      object-fit: cover;
      display: block;
    }
    .bzi-av-char {
      font-size: calc(var(--av, 30px) * 0.46);
      font-weight: 700;
      color: #2c4a7a;
      line-height: 1;
    }
    .bzi-av-frame {
      position: absolute;
      inset: -16%;
      width: 132%;
      height: 132%;
      object-fit: contain;
      pointer-events: none;
    }

    /* User dropdown internals */
    .bzi-uhead {
      display: flex;
      align-items: center;
      gap: 11px;
      padding: 8px 10px 10px;
      border-bottom: 1px solid var(--bzi-line);
      margin-bottom: 6px;
    }
    .bzi-uinfo { min-width: 0; flex: 1; }
    .bzi-uinfo strong {
      display: block;
      font-size: 14px;
      color: var(--bzi-ink);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bzi-uinfo small {
      display: block;
      font-size: 11px;
      color: var(--bzi-ink-soft);
      margin-top: 2px;
    }
    .bzi-ubal {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      padding: 2px 4px 8px;
      border-bottom: 1px solid var(--bzi-line);
      margin-bottom: 6px;
    }
    .bzi-bal-chip {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      padding: 6px 8px;
      border-radius: 10px;
      background: rgba(226, 240, 255, 0.56);
      font-size: 12.5px;
      font-weight: 600;
      color: var(--bzi-ink);
    }
    .bzi-coin-svg, .bzi-tk-svg {
      width: 16px;
      height: 16px;
      fill: none;
      stroke: #4970a8;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
      flex-shrink: 0;
    }
    .bzi-coin-svg { stroke: #c58b2b; }
    .bzi-tk-img {
      width: 18px;
      height: 18px;
      object-fit: contain;
      display: block;
      flex-shrink: 0;
    }
    .bzi-divider {
      height: 1px;
      background: var(--bzi-line);
      margin: 4px 6px;
    }
    .bzi-logout {
      color: #a1445a;
    }
    .bzi-logout:hover {
      background: rgba(246, 212, 222, 0.45);
    }

    /* Mobile menu button */
    .bzi-mob-btn {
      display: none;
      width: 38px;
      height: 38px;
      border-radius: 12px;
      align-items: center;
      justify-content: center;
      background: rgba(255, 255, 255, 0.68);
      border: 1px solid rgba(255, 255, 255, 0.9);
      color: var(--bzi-ink);
    }
    .bzi-mob-btn:hover { background: rgba(255, 255, 255, 0.95); }
    .bzi-menu-ico {
      width: 20px;
      height: 20px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
    }

    /* Mobile / Compact drawer dialog */
    dialog.bzi-drawer {
      position: fixed;
      inset: 0 0 auto 0;
      margin: 0 auto;
      width: min(460px, 100vw);
      max-width: 100vw;
      max-height: min(86dvh, 720px);
      overflow-y: auto;
      border: 0;
      border-bottom: 1px solid var(--bzi-border);
      border-radius: 0 0 24px 24px;
      padding: calc(12px + env(safe-area-inset-top)) 16px 20px;
      background: var(--bzi-glass-panel);
      color: var(--bzi-ink);
      box-shadow: 0 22px 54px rgba(22, 46, 84, 0.22);
      backdrop-filter: blur(22px) saturate(1.25);
      -webkit-backdrop-filter: blur(22px) saturate(1.25);
    }
    dialog.bzi-drawer::backdrop {
      background: rgba(20, 42, 74, 0.34);
      backdrop-filter: blur(4px);
    }
    .bzi-dr-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--bzi-line);
      margin-bottom: 12px;
    }
    .bzi-dr-close {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: rgba(220, 236, 252, 0.72);
      font-size: 20px;
      line-height: 1;
      color: var(--bzi-ink);
      display: grid;
      place-items: center;
    }
    .bzi-dr-sec {
      margin-bottom: 14px;
    }
    .bzi-dr-sec:last-child { margin-bottom: 0; }
    .bzi-dr-label {
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: .12em;
      color: var(--bzi-ink-soft);
      padding: 0 8px 6px;
    }
    .bzi-dr-grid {
      display: grid;
      gap: 4px;
    }
    .bzi-dr-primary {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-bottom: 14px;
    }
    .bzi-dr-pill {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 42px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.8);
      border: 1px solid var(--bzi-border);
      font-size: 14px;
      font-weight: 600;
      color: var(--bzi-ink);
    }
    .bzi-dr-pill[aria-current="page"] {
      background: var(--bzi-active);
      border-color: rgba(124, 166, 220, 0.55);
    }

    /* Focus visibility */
    a:focus-visible, button:focus-visible {
      outline: 2.5px solid #6b88c9;
      outline-offset: 2px;
    }

    @media (max-width: 860px) {
      .bzi-inner {
        height: 52px;
        padding: 0 12px;
        grid-template-columns: auto 1fr auto;
      }
      .bzi-center { display: none; }
      .bzi-mob-btn { display: inline-flex; }
      .bzi-brand small { display: none; }
      .bzi-brand strong { font-size: 15px; }
      .bzi-user-name, .bzi-user-btn .bzi-chev { display: none; }
      .bzi-user-btn {
        padding: 3px;
        width: 38px;
        height: 38px;
        justify-content: center;
      }
      .bzi-login-btn {
        height: 34px;
        padding: 0 14px;
        font-size: 13px;
      }
      :host([mode="float"]) .bzi-bar {
        border-radius: 20px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        transition: none !important;
        animation: none !important;
      }
    }
  `;

  class BuzhiSiteNav extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._openMenu = null; // 'festival' | 'explore' | 'user' | null
    }

    connectedCallback() {
      instances.add(this);
      document.body.classList.add('has-bzi-nav');
      this.render();
      loadShared(false);
    }

    disconnectedCallback() {
      instances.delete(this);
      const dlg = this.shadowRoot.querySelector('dialog.bzi-drawer');
      if (dlg?.open) dlg.close();
    }

    get mode() {
      return this.getAttribute('mode') || 'full';
    }

    closeMenus(restoreFocus = false) {
      const prev = this._openMenu;
      this._openMenu = null;
      this.shadowRoot.querySelectorAll('.bzi-panel').forEach((p) => { p.hidden = true; });
      this.shadowRoot.querySelectorAll('[data-drop]').forEach((b) => { b.setAttribute('aria-expanded', 'false'); });
      const dlg = this.shadowRoot.querySelector('dialog.bzi-drawer');
      if (dlg?.open) dlg.close();
      const mobBtn = this.shadowRoot.querySelector('[data-open-drawer]');
      if (mobBtn) mobBtn.setAttribute('aria-expanded', 'false');
      if (restoreFocus && prev) {
        const trigger = this.shadowRoot.querySelector(`[data-drop="${prev}"]`) || mobBtn;
        trigger?.focus();
      }
    }

    toggleDrop(name) {
      const wasOpen = this._openMenu === name;
      for (const other of instances) if (other !== this) other.closeMenus(false);
      this.closeMenus(false);
      if (wasOpen) return;
      const panel = this.shadowRoot.querySelector(`.bzi-panel[data-panel="${name}"]`);
      const btn = this.shadowRoot.querySelector(`[data-drop="${name}"]`);
      if (!panel || !btn) return;
      this._openMenu = name;
      panel.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      const first = panel.querySelector('a, button');
      first?.focus();
    }

    openDrawer() {
      for (const other of instances) if (other !== this) other.closeMenus(false);
      this.closeMenus(false);
      const dlg = this.shadowRoot.querySelector('dialog.bzi-drawer');
      const mobBtn = this.shadowRoot.querySelector('[data-open-drawer]');
      if (!dlg) return;
      if (!dlg.open) dlg.showModal();
      mobBtn?.setAttribute('aria-expanded', 'true');
      dlg.querySelector('a, button.bzi-dr-close')?.focus();
    }

    logout() {
      sessionStorage.removeItem(TOKEN_KEY);
      shared.user = null;
      this.closeMenus(false);
      document.dispatchEvent(new CustomEvent('buzhi:auth-changed', { detail: { loggedIn: false } }));
      for (const inst of instances) inst.render();
      location.reload();
    }

    renderDropdownItems(items) {
      return items.map((it) => `
        <a class="bzi-item" role="menuitem" href="${esc(it.href)}" ${isCurrent(it.href) ? 'aria-current="page"' : ''}>
          <span class="bzi-item-ico" aria-hidden="true">${esc(it.icon)}</span>
          <span class="bzi-item-text">
            <span class="bzi-item-title">${esc(it.label)}</span>
            <span class="bzi-item-desc">${esc(it.desc)}</span>
          </span>
        </a>
      `).join('');
    }

    renderUserSection(compact = false) {
      const u = shared.user;
      if (!u) {
        return `<a class="bzi-login-btn" href="/passport.html">登岛</a>`;
      }
      const tkText = u.verified && typeof u.tickets === 'number' ? `${u.tickets} 券` : (u.verified ? '0 券' : '待认证');
      const resHref = modOpen('resident', true) ? '/resident.html' : '';
      return `
        <div class="bzi-drop">
          <button type="button" class="bzi-user-btn" data-drop="user" aria-haspopup="menu" aria-expanded="false" aria-label="岛民账号菜单（${esc(u.nickname)}）">
            ${avatarMarkup(u, compact ? 26 : 30)}
            ${compact ? '' : `<span class="bzi-user-name">${esc(u.nickname)}</span>${CHEVRON_SVG}`}
          </button>
          <div class="bzi-panel bzi-panel-right" data-panel="user" role="menu" aria-label="岛民账号菜单" hidden>
            <div class="bzi-uhead">
              ${avatarMarkup(u, 38)}
              <div class="bzi-uinfo">
                <strong>${esc(u.nickname)}</strong>
                <small>${esc(u.id)} · ${u.verified ? '正式岛民' : '未认证'}</small>
              </div>
            </div>
            <div class="bzi-ubal" aria-label="我的资产余额">
              <span class="bzi-bal-chip">${COIN_SVG}<span>${esc(u.coins)} 金币</span></span>
              <span class="bzi-bal-chip">${ticketIconMarkup()}<span>${esc(tkText)}</span></span>
            </div>
            ${resHref ? `<a class="bzi-item" role="menuitem" href="${resHref}" ${isCurrent('/resident.html') ? 'aria-current="page"' : ''}><span class="bzi-item-ico" aria-hidden="true">⌂</span><span class="bzi-item-text"><span class="bzi-item-title">个人空间</span><span class="bzi-item-desc">临窗收藏桌、装扮与档案</span></span></a>` : ''}
            <a class="bzi-item" role="menuitem" href="/passport.html" ${isCurrent('/passport.html') ? 'aria-current="page"' : ''}><span class="bzi-item-ico" aria-hidden="true">❖</span><span class="bzi-item-text"><span class="bzi-item-title">通行证</span><span class="bzi-item-desc">3D 岛民通行证与身份核验</span></span></a>
            <div class="bzi-divider" role="separator"></div>
            <button type="button" class="bzi-item bzi-logout" role="menuitem" data-logout>
              <span class="bzi-item-ico" aria-hidden="true">↪</span>
              <span class="bzi-item-text"><span class="bzi-item-title">退出登录</span></span>
            </button>
          </div>
        </div>
      `;
    }

    renderDrawer(model) {
      const u = shared.user;
      const festBlock = model.festivalItems.length ? `
        <div class="bzi-dr-sec">
          <div class="bzi-dr-label">冬日庆典</div>
          <div class="bzi-dr-grid">${this.renderDropdownItems(model.festivalItems)}</div>
        </div>
      ` : '';
      const exploreBlock = `
        <div class="bzi-dr-sec">
          <div class="bzi-dr-label">岛屿探索</div>
          <div class="bzi-dr-grid">${this.renderDropdownItems(model.exploreItems)}</div>
        </div>
      `;
      const userBlock = u ? `
        <div class="bzi-dr-sec">
          <div class="bzi-dr-label">我的岛民账号</div>
          <div class="bzi-ubal" style="border-bottom:0;margin-bottom:4px;padding:0">
            <span class="bzi-bal-chip">${COIN_SVG}<span>${esc(u.coins)} 金币</span></span>
            <span class="bzi-bal-chip">${ticketIconMarkup()}<span>${u.verified && typeof u.tickets === 'number' ? u.tickets + ' 券' : (u.verified ? '0 券' : '待认证')}</span></span>
          </div>
          <div class="bzi-dr-primary" style="margin-bottom:0">
            <a class="bzi-dr-pill" href="/resident.html" ${isCurrent('/resident.html') ? 'aria-current="page"' : ''}>个人空间</a>
            <a class="bzi-dr-pill" href="/passport.html" ${isCurrent('/passport.html') ? 'aria-current="page"' : ''}>通行证</a>
          </div>
        </div>
      ` : '';
      return `
        <dialog class="bzi-drawer" aria-label="不吱岛全站导航菜单">
          <div class="bzi-dr-head">
            <a class="bzi-brand" href="/">
              <img src="/assets/island-mark.svg" alt="" width="26" height="26">
              <span><strong>不吱岛</strong></span>
            </a>
            <button type="button" class="bzi-dr-close" data-close-drawer aria-label="关闭导航菜单">×</button>
          </div>
          <div class="bzi-dr-primary">
            <a class="bzi-dr-pill" href="/" ${isCurrent('/') ? 'aria-current="page"' : ''}>首页</a>
            ${model.officeOpen
              ? `<a class="bzi-dr-pill" href="/office.html" ${isCurrent('/office.html') ? 'aria-current="page"' : ''}>岛民事务所</a>`
              : `<span class="bzi-dr-pill" aria-disabled="true" style="opacity:.55">岛民事务所（即将开放）</span>`}
          </div>
          ${festBlock}
          ${exploreBlock}
          ${userBlock}
        </dialog>
      `;
    }

    render() {
      const model = getNavModel();
      const festActivePage = model.festivalItems.some((it) => isCurrent(it.href));
      const exploreActivePage = model.exploreItems.some((it) => isCurrent(it.href));
      const isCompact = this.mode === 'compact';

      const bodyHtml = isCompact ? `
        <nav class="bzi-compact" aria-label="不吱岛全站导航">
          <a class="bzi-brand" href="/" aria-label="不吱岛，返回首页">
            <img src="/assets/island-mark.svg" alt="" width="22" height="22">
            <span><strong>不吱岛</strong></span>
          </a>
          <span class="bzi-compact-sep" aria-hidden="true"></span>
          <button type="button" class="bzi-compact-menu" data-open-drawer aria-haspopup="dialog" aria-expanded="false">
            ${MENU_SVG}<span>导航</span>
          </button>
          <span class="bzi-compact-sep" aria-hidden="true"></span>
          ${this.renderUserSection(true)}
        </nav>
        ${this.renderDrawer(model)}
      ` : `
        <header class="bzi-bar">
          <div class="bzi-inner">
            <a class="bzi-brand" href="/" aria-label="不吱岛，返回首页">
              <img src="/assets/island-mark.svg" alt="" width="28" height="28">
              <span><strong>不吱岛</strong><small>BUZHI ISLAND</small></span>
            </a>

            <nav class="bzi-center" aria-label="全站主导航">
              <a class="bzi-link" href="/" ${isCurrent('/') ? 'aria-current="page"' : ''}>首页</a>
              <span class="bzi-sep" aria-hidden="true"></span>
              ${model.officeOpen
                ? `<a class="bzi-link" href="/office.html" ${isCurrent('/office.html') ? 'aria-current="page"' : ''}>岛民事务所</a>`
                : `<span class="bzi-link" aria-disabled="true" title="即将开放">岛民事务所</span>`}
              ${model.festivalItems.length ? `
                <span class="bzi-sep" aria-hidden="true"></span>
                <div class="bzi-drop">
                  <button type="button" class="bzi-drop-btn" data-drop="festival" data-active="${festActivePage}" aria-haspopup="menu" aria-expanded="false">
                    <span>冬日庆典</span>${CHEVRON_SVG}
                  </button>
                  <div class="bzi-panel" data-panel="festival" role="menu" aria-label="冬日庆典菜单" hidden>
                    ${this.renderDropdownItems(model.festivalItems)}
                  </div>
                </div>
              ` : ''}
              <span class="bzi-sep" aria-hidden="true"></span>
              <div class="bzi-drop">
                <button type="button" class="bzi-drop-btn" data-drop="explore" data-active="${exploreActivePage}" aria-haspopup="menu" aria-expanded="false">
                  <span>岛屿探索</span>${CHEVRON_SVG}
                </button>
                <div class="bzi-panel" data-panel="explore" role="menu" aria-label="岛屿探索菜单" hidden>
                  ${this.renderDropdownItems(model.exploreItems)}
                </div>
              </div>
            </nav>

            <div class="bzi-right">
              ${this.renderUserSection(false)}
              <button type="button" class="bzi-mob-btn" data-open-drawer aria-label="展开全站导航菜单" aria-haspopup="dialog" aria-expanded="false">
                ${MENU_SVG}
              </button>
            </div>
          </div>
        </header>
        ${this.renderDrawer(model)}
      `;

      this.shadowRoot.innerHTML = `<style>${STYLES}</style>${bodyHtml}`;
      this.bindEvents();
    }

    bindEvents() {
      const sr = this.shadowRoot;
      sr.querySelectorAll('[data-drop]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.toggleDrop(btn.dataset.drop);
        });
        btn.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              this.toggleDrop(btn.dataset.drop);
            }
          }
        });
      });

      const openBtn = sr.querySelector('[data-open-drawer]');
      openBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openDrawer();
      });

      const dlg = sr.querySelector('dialog.bzi-drawer');
      sr.querySelector('[data-close-drawer]')?.addEventListener('click', () => this.closeMenus(true));
      dlg?.addEventListener('click', (e) => {
        if (e.target === dlg) this.closeMenus(true);
      });
      dlg?.addEventListener('cancel', (e) => {
        e.preventDefault();
        this.closeMenus(true);
      });

      sr.querySelector('[data-logout]')?.addEventListener('click', () => this.logout());

      // Keyboard navigation inside shadow root
      sr.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (this._openMenu || dlg?.open) {
            e.preventDefault();
            this.closeMenus(true);
          }
          return;
        }
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
          const activePanel = this._openMenu ? sr.querySelector(`.bzi-panel[data-panel="${this._openMenu}"]`) : null;
          const container = dlg?.open ? dlg : activePanel;
          if (!container) return;
          const focusables = [...container.querySelectorAll('a[href], button:not([disabled])')];
          if (!focusables.length) return;
          const idx = focusables.indexOf(sr.activeElement);
          if (idx === -1 && e.target.hasAttribute('data-drop')) return;
          e.preventDefault();
          let next = 0;
          if (e.key === 'Home') next = 0;
          else if (e.key === 'End') next = focusables.length - 1;
          else next = (idx + (e.key === 'ArrowUp' ? -1 : 1) + focusables.length) % focusables.length;
          focusables[next].focus();
        }
      });
    }
  }

  customElements.define('bzi-site-nav', BuzhiSiteNav);

  // Global outside click & resize & Tab close
  document.addEventListener('pointerdown', (e) => {
    for (const inst of instances) {
      if (inst._openMenu && !e.composedPath().includes(inst)) {
        inst.closeMenus(false);
      }
    }
  });
  window.addEventListener('resize', () => {
    for (const inst of instances) {
      if (inst._openMenu) inst.closeMenus(false);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      setTimeout(() => {
        for (const inst of instances) {
          if (inst._openMenu && document.activeElement !== inst) {
            inst.closeMenus(false);
          }
        }
      }, 0);
    }
  });

  // Live sync when identity / cosmetics / balance / auth changes on page
  document.addEventListener('buzhi:identity-updated', (e) => {
    if (shared.user && e.detail) {
      shared.user.identity = e.detail;
      if (e.detail.nickname) shared.user.nickname = e.detail.nickname;
      for (const inst of instances) inst.render();
    } else {
      loadShared(true);
    }
  });
  document.addEventListener('buzhi:balance-updated', () => loadShared(true));
  document.addEventListener('buzhi:auth-changed', () => loadShared(true));

  window.BuzhiSiteNav = {
    refresh: () => loadShared(true),
  };
})();
