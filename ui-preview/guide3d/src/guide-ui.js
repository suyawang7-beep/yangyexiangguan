import { CORE_LANDMARKS, describeBuilding } from './landmarks.js';

const $ = (id) => document.getElementById(id);

let winterState = { enabled: false, active: false };
let activeBuildingName = null;
let lowQuality = new URLSearchParams(location.search).get('lite') === '1';

async function loadWinterState() {
  try {
    const [r, mr] = await Promise.all([
      fetch('/api/winter/festival', { cache: 'no-store' }).catch(() => null),
      fetch('/api/site-modules', { cache: 'no-store' }).catch(() => null),
    ]);
    let enabled = false, active = false, modules = null;
    if (r && r.ok) {
      const data = await r.json();
      enabled = true;
      active = !!data.active;
    }
    if (mr && mr.ok) {
      const mdata = await mr.json();
      modules = mdata.modules || null;
    }
    winterState = { enabled, active, modules };
  } catch {}
}

function renderDock() {
  const dock = $('g3d-dock');
  if (!dock) return;
  dock.replaceChildren();
  for (const item of CORE_LANDMARKS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'g3d-chip';
    btn.dataset.building = item.building;
    btn.setAttribute('aria-pressed', String(item.building === activeBuildingName));
    btn.textContent = item.shortLabel;
    btn.onclick = () => {
      if (window.__ARCH__?.focusBuilding) {
        window.__ARCH__.focusBuilding('island_01_main', item.building);
      } else {
        showCard({ name: item.building, type: '' });
      }
    };
    dock.append(btn);
  }
}

function syncDockActive() {
  for (const btn of document.querySelectorAll('#g3d-dock .g3d-chip')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.building === activeBuildingName));
  }
}

function showCard(detail) {
  const card = $('g3d-card');
  if (!card) return;
  if (!detail || !detail.name) {
    activeBuildingName = null;
    card.hidden = true;
    syncDockActive();
    return;
  }
  activeBuildingName = detail.name;
  syncDockActive();
  const info = describeBuilding(detail.name, detail.type, winterState);
  $('g3d-badge').textContent = info.badge;
  $('g3d-card-title').textContent = info.title;
  $('g3d-card-desc').textContent = info.description;

  const actions = $('g3d-card-actions');
  actions.replaceChildren();
  if (info.locked || !info.href) {
    const disabled = document.createElement('span');
    disabled.className = 'g3d-cta secondary';
    disabled.setAttribute('aria-disabled', 'true');
    disabled.style.opacity = '0.7';
    disabled.style.cursor = 'not-allowed';
    disabled.textContent = info.ctaLabel;
    actions.append(disabled);
  } else {
    const primary = document.createElement('a');
    primary.className = 'g3d-cta';
    primary.href = info.href;
    primary.textContent = `${info.ctaLabel} ↗`;
    actions.append(primary);
  }

  if (info.secondaryHref && info.secondaryLabel) {
    const sec = document.createElement('a');
    sec.className = 'g3d-cta secondary';
    sec.href = info.secondaryHref;
    sec.textContent = `${info.secondaryLabel} ↗`;
    actions.append(sec);
  }
  card.hidden = false;
}

function openFallback(message) {
  const loading = $('g3d-loading');
  if (loading) loading.hidden = true;
  const panel = $('g3d-fallback');
  if (!panel) return;
  if (message) $('g3d-fb-notice').textContent = message;
  const grid = $('g3d-fb-grid');
  grid.replaceChildren();
  for (const item of CORE_LANDMARKS) {
    const info = describeBuilding(item.building, '', winterState);
    const el = document.createElement(info.locked || !info.href ? 'div' : 'a');
    el.className = 'g3d-fb-card';
    if (!info.locked && info.href) {
      el.href = info.href;
    } else {
      el.setAttribute('aria-disabled', 'true');
      el.style.opacity = '0.68';
    }
    el.innerHTML =
      `<div><span class="g3d-badge">${info.badge}</span><br><strong>${info.title}</strong><p>${info.description}</p></div>` +
      `<span>${info.locked ? info.ctaLabel : `${info.ctaLabel} ↗`}</span>`;
    grid.append(el);
  }
  panel.hidden = false;
}

function updateQualityButton() {
  const btn = $('g3d-quality');
  if (!btn) return;
  btn.setAttribute('aria-pressed', String(lowQuality));
  btn.textContent = lowQuality ? '⚡ 省电画质 · 开' : '⚡ 省电画质';
}

window.addEventListener('guide3d:progress', (e) => {
  const { percent = 0, loaded = 0, total = 6528364, stage = '' } = e.detail || {};
  const fill = $('g3d-bar-fill');
  const stageEl = $('g3d-load-stage');
  const metaEl = $('g3d-bar-meta');
  if (fill) fill.style.width = `${Math.max(5, Math.min(100, percent))}%`;
  if (stageEl && stage) stageEl.textContent = stage;
  if (metaEl) {
    const mbLoaded = (loaded / (1024 * 1024)).toFixed(1);
    const mbTotal = (total / (1024 * 1024)).toFixed(1);
    metaEl.textContent = loaded > 0 ? `${percent}% · ${mbLoaded} / ${mbTotal} MB` : `${percent}%`;
  }
});

window.addEventListener('guide3d:ready', (e) => {
  lowQuality = !!e.detail?.degraded;
  updateQualityButton();
  const loading = $('g3d-loading');
  if (loading) {
    loading.classList.add('done');
    setTimeout(() => { loading.hidden = true; }, 380);
  }
});

window.addEventListener('guide3d:select', (e) => {
  showCard(e.detail);
});

window.addEventListener('guide3d:quality', (e) => {
  lowQuality = !!e.detail?.low;
  updateQualityButton();
});

window.addEventListener('guide3d:error', (e) => {
  openFallback(e.detail?.message || '3D 主岛地图暂不可用，已自动切换至轻量备用导览。');
});

window.addEventListener('guide3d:fallback', () => {
  openFallback('当前为轻量备用导览模式（低性能设备友好），点选任意地标即可直达。');
});

$('g3d-reset')?.addEventListener('click', () => {
  window.__ARCH__?.reset?.();
  showCard(null);
});

$('g3d-card-close')?.addEventListener('click', () => {
  showCard(null);
});

$('g3d-quality')?.addEventListener('click', () => {
  lowQuality = !lowQuality;
  window.__ARCH__?.setQuality?.(lowQuality);
  updateQualityButton();
});

$('g3d-open-fallback')?.addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  // Allow navigating to /guide-legacy.html directly as rollback/low-power fallback
});

for (const sel of ['.g3d-topbar', '#g3d-card', '#g3d-dock']) {
  const el = document.querySelector(sel);
  if (!el) continue;
  for (const evt of ['pointerdown', 'pointerup', 'wheel']) {
    el.addEventListener(evt, (e) => e.stopPropagation());
  }
}

(async () => {
  updateQualityButton();
  renderDock();
  await loadWinterState();
  if (activeBuildingName) showCard({ name: activeBuildingName, type: '' });
  if ($('g3d-fallback') && !$('g3d-fallback').hidden) openFallback($('g3d-fb-notice')?.textContent);
})();
