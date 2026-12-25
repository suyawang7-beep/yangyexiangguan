/* 不吱岛 · 永久扭蛋券统一素材展示助手（仅负责视觉展示，不改动任何余额/账本/抽取逻辑）
 * - decor/gacha-ticket-icon.webp：顶部余额、扭蛋机票券数量、每日签到及个人中心资产栏
 * - decor/gacha-ticket-full.webp：签到领奖反馈、扭蛋机投券动效、资产详情及奖励弹窗
 * - 保持原始配色与宽高比（object-fit:contain，不拉伸、不加整页滤镜），加载失败或未配置时自动回退原 SVG
 */
(() => {
  'use strict';
  const ICON_KEY = 'decor/gacha-ticket-icon.webp';
  const FULL_KEY = 'decor/gacha-ticket-full.webp';
  const SVG_PATH = '<path d="M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM16 6v2m0 3v2m0 3v2"/>';
  let state = { iconUrl: '', fullUrl: '', loaded: false, inflight: null };

  function injectStyle() {
    if (document.getElementById('buzhi-ticket-ui-css')) return;
    const st = document.createElement('style');
    st.id = 'buzhi-ticket-ui-css';
    st.textContent =
      '.btk-icon{display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;flex-shrink:0;line-height:0}' +
      '.btk-icon [hidden],.btk-full-wrap [hidden]{display:none!important}' +
      '.btk-icon img{display:block;width:100%;height:100%;object-fit:contain;filter:none!important;mix-blend-mode:normal!important}' +
      '.btk-icon svg{display:block;width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}' +
      '.btk-full-wrap{display:flex;align-items:center;justify-content:center;margin:10px auto;max-width:100%}' +
      '.btk-full-wrap img{display:block;max-width:100%;height:auto;object-fit:contain;filter:none!important;mix-blend-mode:normal!important;border-radius:6px}' +
      '.btk-full-wrap svg{width:72px;height:72px;fill:none;stroke:#6d8ab8;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}';
    document.head.appendChild(st);
  }

  function applyManifest(m) {
    const data = m && (m.data || m) || {};
    const assets = data.assets || {};
    const versions = data.versions || {};
    state.iconUrl = assets[ICON_KEY] ? '/assets/' + ICON_KEY + '?v=' + (versions[ICON_KEY] || 1) : '';
    state.fullUrl = assets[FULL_KEY] ? '/assets/' + FULL_KEY + '?v=' + (versions[FULL_KEY] || 1) : '';
    state.loaded = true;
    // 热更新页面内已挂载的扭蛋券图片（后台替换后刷新清单即时生效）
    document.querySelectorAll('img[data-btk-kind]').forEach(img => {
      const url = img.dataset.btkKind === 'full' ? state.fullUrl : state.iconUrl;
      const svg = img.nextElementSibling;
      if (url) {
        if (img.getAttribute('src') !== url) {
          img.hidden = false;
          if (svg && svg.tagName === 'svg') svg.hidden = true;
          img.src = url;
        }
      } else {
        img.hidden = true;
        if (svg && svg.tagName === 'svg') svg.hidden = false;
      }
    });
    return state;
  }

  async function load(force = false) {
    injectStyle();
    if (!force && state.loaded) return state;
    if (state.inflight) return state.inflight;
    state.inflight = fetch('/api/assets-manifest', { cache: 'no-store', signal: AbortSignal.timeout(10000) })
      .then(r => (r.ok ? r.json() : {}))
      .then(applyManifest)
      .catch(() => { state.loaded = true; return state; })
      .finally(() => { state.inflight = null; });
    return state.inflight;
  }

  function createIcon(size = 24) {
    injectStyle();
    const wrap = document.createElement('span');
    wrap.className = 'btk-icon';
    wrap.style.width = size + 'px';
    wrap.style.height = size + 'px';
    const img = document.createElement('img');
    img.dataset.btkKind = 'icon';
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = SVG_PATH;
    img.onerror = () => { img.hidden = true; svg.hidden = false; };
    if (state.iconUrl) {
      img.src = state.iconUrl;
      svg.hidden = true;
    } else {
      img.hidden = true;
      svg.hidden = false;
    }
    wrap.append(img, svg);
    return wrap;
  }

  function createFull(maxWidth = 320, alt = '不吱岛永久扭蛋券') {
    injectStyle();
    const wrap = document.createElement('div');
    wrap.className = 'btk-full-wrap';
    const img = document.createElement('img');
    img.dataset.btkKind = 'full';
    img.alt = alt;
    img.decoding = 'async';
    img.draggable = false;
    img.style.width = 'min(' + maxWidth + 'px, 100%)';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = SVG_PATH;
    img.onerror = () => { img.hidden = true; svg.hidden = false; };
    if (state.fullUrl) {
      img.src = state.fullUrl;
      svg.hidden = true;
    } else {
      img.hidden = true;
      svg.hidden = false;
    }
    wrap.append(img, svg);
    return wrap;
  }

  function iconHtml(size = 22) {
    injectStyle();
    const has = !!state.iconUrl;
    const srcAttr = has ? ' src="' + state.iconUrl + '"' : '';
    return '<span class="btk-icon" style="width:' + size + 'px;height:' + size + 'px">' +
      '<img data-btk-kind="icon" alt="" decoding="async" draggable="false"' + srcAttr + (has ? '' : ' hidden') + ' onerror="this.hidden=true;if(this.nextElementSibling)this.nextElementSibling.hidden=false">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"' + (has ? ' hidden' : '') + '>' + SVG_PATH + '</svg></span>';
  }

  function fullHtml(maxWidth = 320, alt = '不吱岛永久扭蛋券') {
    injectStyle();
    const has = !!state.fullUrl;
    const srcAttr = has ? ' src="' + state.fullUrl + '"' : '';
    return '<div class="btk-full-wrap">' +
      '<img data-btk-kind="full" alt="' + alt + '" decoding="async" draggable="false" style="width:min(' + maxWidth + 'px,100%)"' + srcAttr + (has ? '' : ' hidden') + ' onerror="this.hidden=true;if(this.nextElementSibling)this.nextElementSibling.hidden=false">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"' + (has ? ' hidden' : '') + '>' + SVG_PATH + '</svg></div>';
  }

  function applySiteModules() {
    fetch('/api/site-modules', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const mods = data && data.modules;
        if (!mods) return;
        window.__BUZHI_MODULES__ = mods;
        const map = {
          '/winter-shop.html': 'winter_shop',
          '/studio/': 'studio',
          '/studio': 'studio',
          '/winter-gacha.html': 'winter_gacha',
          '/winter-checkin.html': 'winter_checkin',
          '/office.html': 'office',
          '/resident.html': 'resident',
        };
        const mark = () => {
          document.querySelectorAll('a[href]').forEach((a) => {
            let p;
            try { p = new URL(a.href, location.origin).pathname; } catch { return; }
            if (p === '/fusion.html') { a.remove(); return; }
            const id = map[p];
            if (!id || !mods[id] || mods[id].isOpen) return;
            if (a.dataset.modLocked === '1') return;
            a.dataset.modLocked = '1';
            a.setAttribute('aria-disabled', 'true');
            a.style.opacity = '0.62';
            a.style.cursor = 'not-allowed';
            const hint = mods[id].openAtBeijing ? '即将开放 · ' + mods[id].openAtBeijing : '即将开放';
            a.title = mods[id].name + ' ' + hint;
            if (!a.textContent.includes('即将开放')) {
              const span = a.querySelector('span:last-child');
              if (span) span.textContent = span.textContent.trim() + '（即将开放）';
              else a.textContent = a.textContent.replace(/\s*↗$/, '').trim() + '（即将开放）';
            }
            a.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
            });
          });
        };
        mark();
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mark, { once: true });
      })
      .catch(() => {});
  }
  applySiteModules();

  window.BuzhiTicketUI = {
    ICON_KEY,
    FULL_KEY,
    load,
    applyManifest,
    createIcon,
    createFull,
    iconHtml,
    fullHtml,
    applySiteModules,
    get iconUrl() { return state.iconUrl; },
    get fullUrl() { return state.fullUrl; },
  };
})();
