// Image previews have no account or inventory writes. Actions reuse their original controls.
(() => {
  'use strict';
  function show({ name, image, artwork, meta, notes = [], action, portrait = false }, trigger) {
    const viewer = document.createElement('dialog');
    viewer.className = 'island-view';
    viewer.setAttribute('aria-label', name);
    const add = (tag, cls, text) => {
      const el = document.createElement(tag);
      el.className = cls;
      if (text) el.textContent = text;
      viewer.append(el);
      return el;
    };
    const close = add('button', 'iv-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', '关闭预览');
    close.onclick = () => viewer.close();
    const art = add('div', 'iv-art' + (portrait ? ' iv-portrait' : ''));
    const img = artwork || document.createElement('img');
    if (!artwork) { img.alt = ''; img.src = image; }
    if (img.tagName === 'IMG') img.onerror = () => {
      art.textContent = '图片暂未加载';
      art.classList.add('iv-missing');
    };
    art.append(img);
    add('h2','iv-name', name);
    if (meta) add('p','iv-meta',meta);
    for (const note of notes) if (note) add('p','iv-note',note);
    let acted = false;
    if (action) {
      const btn = add('button','iv-action',action.label);
      btn.type = 'button';
      btn.onclick = () => { acted = true; viewer.close(); action.run(); };
    }
    viewer.onclick = event => {
      if (event.target !== viewer) return;
      const r = viewer.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) viewer.close();
    };
    viewer.onclose = () => {
      viewer.remove();
      if (!acted && trigger?.isConnected) trigger.focus({preventScroll:true});
    };
    document.body.append(viewer);
    viewer.showModal();
  }
  window.IslandCollection = { show };
})();
