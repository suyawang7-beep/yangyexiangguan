/* Unified navigation bridge for coastal weather / legacy coastal pages */
(() => {
  'use strict';
  const header = document.querySelector('body[data-coastal="fusion"]>header,body.coastal-weather>header');
  if (!header) return;
  if (!document.querySelector('link[href*="/buzhi-nav.css"]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/buzhi-nav.css?v=20261225-nav1';
    document.head.append(css);
  }
  if (!document.querySelector('script[src*="/buzhi-nav.js"]')) {
    const js = document.createElement('script');
    js.src = '/buzhi-nav.js?v=20261225-nav1';
    document.head.append(js);
  }
  header.classList.add('unified-header');
  const brand = header.querySelector('.brand');
  const tools = document.createElement('details');
  tools.className = 'site-page-tools';
  const summary = document.createElement('summary');
  summary.textContent = '本页设置';
  tools.append(summary);
  const box = document.createElement('div');
  box.className = 'site-tools-panel';
  for (const el of [...header.children]) {
    if (el !== brand && el.tagName !== 'BZI-EXPLORE' && el.tagName !== 'BZI-SITE-NAV') box.append(el);
  }
  tools.append(box);
  if (brand) brand.remove();
  const navHost = document.createElement('bzi-site-nav');
  navHost.setAttribute('mode', 'compact');
  header.prepend(navHost);
  header.append(tools);
  document.addEventListener('pointerdown', (e) => {
    if (!tools.contains(e.target)) tools.open = false;
  });
  header.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && tools.open) { tools.open = false; summary.focus(); }
  });
})();
