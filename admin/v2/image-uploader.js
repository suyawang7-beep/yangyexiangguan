// Shared admin image uploader: PNG / WebP / JPG -> high-quality WebP (<= 4 MiB),
// preserving true alpha transparency and original aspect ratio, with before/after preview,
// file size comparison, drag-and-drop, multi-file batch queue, and per-item retry.

export const MAX_WEBP_BYTES = 4 * 1024 * 1024; // 4 MiB
export const MAX_SOURCE_BYTES = 24 * 1024 * 1024; // 24 MiB source guard
export const ACCEPT_ATTR = 'image/png,image/webp,image/jpeg,.png,.webp,.jpg,.jpeg';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function formatBytes(bytes) {
 const n = Number(bytes || 0);
 if (n < 1024) return `${n} B`;
 if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
 return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function isSupportedImageFile(file) {
 if (!file) return false;
 const t = String(file.type || '').toLowerCase();
 if (['image/png', 'image/webp', 'image/jpeg', 'image/jpg'].includes(t)) return true;
 return /\.(png|webp|jpe?g)$/i.test(String(file.name || ''));
}

export function fileStem(name) {
 return String(name || '').replace(/\.[^.]+$/, '').trim() || '未命名素材';
}

function blobToBase64(blob) {
 return new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => {
   const res = String(reader.result || '');
   const idx = res.indexOf(',');
   if (idx < 0) return reject(new Error('文件编码失败'));
   resolve(res.slice(idx + 1));
  };
  reader.onerror = () => reject(new Error('文件读取失败'));
  reader.readAsDataURL(blob);
 });
}

function canvasToBlob(canvas, type, quality) {
 return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

async function decodeImage(file) {
 if (typeof createImageBitmap === 'function') {
  try {
   const bmp = await createImageBitmap(file);
   return { width: bmp.width, height: bmp.height, source: bmp, close: () => bmp.close?.() };
  } catch { /* fall through to Image */ }
 }
 const url = URL.createObjectURL(file);
 try {
  const img = await new Promise((resolve, reject) => {
   const el = new Image();
   el.onload = () => resolve(el);
   el.onerror = () => reject(new Error('图片解码失败，请确认文件未损坏'));
   el.src = url;
  });
  return { width: img.naturalWidth, height: img.naturalHeight, source: img, close: () => {} };
 } finally {
  URL.revokeObjectURL(url);
 }
}

/**
 * Convert PNG / WebP / JPG into high-quality WebP <= 4 MiB, preserving PNG alpha & aspect ratio.
 */
export async function convertImageToWebp(file, opts = {}) {
 const maxBytes = opts.maxBytes || MAX_WEBP_BYTES;
 const maxSide = opts.maxSide || 4096;
 if (!file) throw new Error('请选择图片文件');
 if (!isSupportedImageFile(file)) {
  throw new Error('仅支持 PNG、WebP 或 JPG/JPEG 图片');
 }
 if (file.size > MAX_SOURCE_BYTES) {
  throw new Error(`源文件过大（${formatBytes(file.size)}），请控制在 24 MB 以内`);
 }

 const origUrl = URL.createObjectURL(file);
 const decoded = await decodeImage(file);
 let width = decoded.width;
 let height = decoded.height;
 if (!width || !height || width > 8192 || height > 8192) {
  decoded.close();
  URL.revokeObjectURL(origUrl);
  throw new Error('图片尺寸无效或分辨率超过 8192px');
 }

 const isAlreadyWebp = String(file.type || '').toLowerCase() === 'image/webp' || /\.webp$/i.test(file.name || '');
 let webpBlob = null;
 let outWidth = width;
 let outHeight = height;
 let converted = true;

 try {
  if (isAlreadyWebp && file.size <= maxBytes && !opts.forceReencode) {
   webpBlob = file;
   converted = false;
  } else {
   const initialScale = Math.min(1, maxSide / Math.max(width, height));
   let curScale = initialScale;
   const qualities = [0.94, 0.88, 0.82, 0.76];
   const canvas = document.createElement('canvas');

   outer: for (let pass = 0; pass < 3; pass++) {
    outWidth = Math.max(1, Math.round(width * curScale));
    outHeight = Math.max(1, Math.round(height * curScale));
    canvas.width = outWidth;
    canvas.height = outHeight;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, outWidth, outHeight);
    ctx.drawImage(decoded.source, 0, 0, outWidth, outHeight);

    for (const q of qualities) {
     const blob = await canvasToBlob(canvas, 'image/webp', q);
     if (!blob || blob.type !== 'image/webp') {
      // Fallback for browsers that cannot encode WebP: allow original PNG/JPG if <= maxBytes
      if (file.size <= maxBytes) {
       webpBlob = file;
       converted = false;
       outWidth = width;
       outHeight = height;
       break outer;
      }
      throw new Error('当前浏览器不支持自动转换 WebP，请直接上传 4 MiB 以内的 WebP/PNG 图片');
     }
     if (blob.size <= maxBytes) {
      webpBlob = blob;
      break outer;
     }
    }
    curScale *= 0.8;
   }
  }
 } finally {
  decoded.close();
 }

 if (!webpBlob || webpBlob.size > maxBytes) {
  URL.revokeObjectURL(origUrl);
  throw new Error(`转换后仍超过 ${formatBytes(maxBytes)}，请适当缩小原图尺寸后重试`);
 }

 const base64 = await blobToBase64(webpBlob);
 const webpUrl = URL.createObjectURL(webpBlob);
 const origExt = (String(file.name || '').split('.').pop() || '').toUpperCase() || String(file.type || 'IMG').replace('image/', '').toUpperCase();

 return {
  file,
  fileName: file.name || 'image',
  baseName: fileStem(file.name),
  origUrl,
  origSize: file.size,
  origType: origExt,
  origWidth: width,
  origHeight: height,
  webpBlob,
  webpUrl,
  webpSize: webpBlob.size,
  width: outWidth,
  height: outHeight,
  converted,
  base64,
  cleanup() {
   try { URL.revokeObjectURL(origUrl); } catch {}
   try { URL.revokeObjectURL(webpUrl); } catch {}
  }
 };
}

function ensureStyles() {
 if (document.getElementById('buzhi-img-uploader-style')) return;
 const style = document.createElement('style');
 style.id = 'buzhi-img-uploader-style';
 style.textContent = `
  .biu-wrap{display:flex;flex-direction:column;gap:8px}
  .biu-drop{border:2px dashed #8eb0dc;border-radius:14px;padding:14px;text-align:center;cursor:pointer;transition:.18s;background:repeating-conic-gradient(#eef3fa 0% 25%,#ffffff 0% 50%) 50%/16px 16px}
  .biu-drop.over{border-color:#3d68bd;background:#e8f2ff}
  .biu-drop:focus-visible{outline:2px solid #3d68bd;outline-offset:2px}
  .biu-compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:10px;border-radius:12px;border:1px solid #d4e1f3;background:#f8fbff}
  @media(max-width:560px){.biu-compare{grid-template-columns:1fr}}
  .biu-pane{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0}
  .biu-checker{width:100%;height:112px;border-radius:10px;border:1px solid #d4e1f3;display:grid;place-items:center;overflow:hidden;background:repeating-conic-gradient(#eef3fa 0% 25%,#ffffff 0% 50%) 50%/14px 14px}
  .biu-checker img{max-width:100%;max-height:100%;object-fit:contain}
  .biu-meta{font-size:11px;color:#4a6388;text-align:center;word-break:break-word}
  .biu-actions{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  .biu-err{color:#b42318;font-size:12px;font-weight:600;margin:0}
  .biu-ok{color:#157347;font-size:12px;font-weight:600;margin:0}
  .biu-batch-list{display:flex;flex-direction:column;gap:8px;margin-top:6px}
  .biu-batch-item{display:grid;grid-template-columns:56px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 10px;border-radius:10px;border:1px solid #d4e1f3;background:#fff}
  .biu-batch-thumb{width:56px;height:56px;border-radius:8px;border:1px solid #d4e1f3;display:grid;place-items:center;overflow:hidden;background:repeating-conic-gradient(#eef3fa 0% 25%,#ffffff 0% 50%) 50%/12px 12px}
  .biu-batch-thumb img{max-width:100%;max-height:100%;object-fit:contain}
 `;
 document.head.appendChild(style);
}

/**
 * Mount a reusable single-file image uploader with drag-and-drop, auto WebP conversion,
 * and before/after preview + size comparison.
 */
export function mountSingleImageUploader(container, opts = {}) {
 ensureStyles();
 let current = null;
 let remoteUrl = opts.initialUrl || '';
 let statusText = '';
 let statusIsErr = false;
 let busy = false;

 function setRemoteUrl(url) {
  remoteUrl = url || '';
  render();
 }

 function clear() {
  if (current) { current.cleanup(); current = null; }
  remoteUrl = '';
  statusText = '';
  statusIsErr = false;
  render();
  opts.onClear?.();
 }

 function setStatus(msg, isErr = false) {
  statusText = msg || '';
  statusIsErr = !!isErr;
  render();
 }

 async function handleFile(file) {
  if (!file || busy) return;
  busy = true;
  statusText = '正在转换高质量 WebP（保留透明通道与原比例）…';
  statusIsErr = false;
  render();
  try {
   const result = await convertImageToWebp(file, opts);
   if (current) current.cleanup();
   current = result;
   statusText = result.converted
    ? `已转为 WebP：${formatBytes(result.origSize)} → ${formatBytes(result.webpSize)}（${result.width}×${result.height}）`
    : `WebP 原图就绪：${formatBytes(result.webpSize)}（${result.width}×${result.height}）`;
   statusIsErr = false;
   render();
   if (opts.onConverted) {
    await opts.onConverted(result, { setStatus, setRemoteUrl });
   }
  } catch (err) {
   statusText = err.message || '图片处理失败';
   statusIsErr = true;
   render();
   opts.onError?.(err);
  } finally {
   busy = false;
   render();
  }
 }

 function render() {
  const showCompare = !!current;
  const displayUrl = current ? current.webpUrl : remoteUrl;
  container.innerHTML = `
   <div class="biu-wrap">
    <div class="biu-drop" data-biu-drop tabindex="0" role="button" aria-label="${esc(opts.ariaLabel || '拖拽或点击上传 PNG/WebP/JPG 素材')}">
     ${displayUrl && !showCompare
      ? `<img src="${esc(displayUrl)}" alt="已关联素材预览" style="max-width:100%;max-height:130px;object-fit:contain;display:block;margin:0 auto">`
      : `<div style="padding:10px 6px;color:#4a6388"><strong>${esc(opts.promptTitle || '拖拽 PNG / WebP / JPG 到此')}</strong><br><small>${esc(opts.promptSub || '自动转为高质量透明 WebP · ≤ 4 MiB · 保留原比例')}</small></div>`}
     <input type="file" data-biu-input accept="${ACCEPT_ATTR}" hidden>
    </div>
    ${showCompare ? `
     <div class="biu-compare">
      <div class="biu-pane">
       <div class="biu-checker"><img src="${esc(current.origUrl)}" alt="转换前原图"></div>
       <div class="biu-meta"><strong>转换前 (${esc(current.origType)})</strong><br>${formatBytes(current.origSize)} · ${current.origWidth}×${current.origHeight}</div>
      </div>
      <div class="biu-pane">
       <div class="biu-checker"><img src="${esc(current.webpUrl)}" alt="转换后 WebP"></div>
       <div class="biu-meta"><strong>转换后 (WebP)</strong><br>${formatBytes(current.webpSize)} · ${current.width}×${current.height}</div>
      </div>
     </div>` : ''}
    <div class="biu-actions">
     <button type="button" data-biu-pick ${busy ? 'disabled' : ''}>${busy ? '处理中…' : (displayUrl ? '更换图片' : '选择图片（PNG/WebP/JPG）')}</button>
     ${displayUrl ? `<button type="button" data-biu-clear ${busy ? 'disabled' : ''}>清除</button>` : ''}
    </div>
    ${statusText ? `<p class="${statusIsErr ? 'biu-err' : 'biu-ok'}" role="status">${esc(statusText)}</p>` : ''}
   </div>`;

  const drop = container.querySelector('[data-biu-drop]');
  const input = container.querySelector('[data-biu-input]');
  const pick = container.querySelector('[data-biu-pick]');
  const clearBtn = container.querySelector('[data-biu-clear]');
  const openPicker = () => { if (!busy) input.click(); };
  pick.onclick = openPicker;
  drop.onclick = (e) => { if (e.target !== input) openPicker(); };
  drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); } };
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => {
   e.preventDefault();
   drop.classList.remove('over');
   const f = e.dataTransfer?.files?.[0];
   if (f) handleFile(f);
  };
  input.onchange = () => {
   const f = input.files?.[0];
   if (f) handleFile(f);
  };
  if (clearBtn) clearBtn.onclick = clear;
 }

 render();
 return {
  getConverted: () => current,
  getRemoteUrl: () => remoteUrl,
  setRemoteUrl,
  setStatus,
  clear,
  destroy() {
   if (current) { current.cleanup(); current = null; }
  }
 };
}

/**
 * Mount a multi-file batch uploader with auto WebP conversion, before/after sizes,
 * editable target names, batch upload, and per-item retry.
 */
export function mountBatchImageUploader(container, opts = {}) {
 ensureStyles();
 const queue = []; // { uid, name, converted, status: 'ready'|'converting'|'uploading'|'done'|'error', msg, result }
 let busy = false;

 function addFiles(fileList) {
  const files = Array.from(fileList || []);
  for (const file of files) {
   const item = {
    uid: 'q-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    name: fileStem(file.name),
    file,
    converted: null,
    status: 'converting',
    msg: '正在转换为 WebP…',
    result: null
   };
   queue.push(item);
   render();
   convertImageToWebp(file, opts).then((res) => {
    item.converted = res;
    item.status = 'ready';
    item.msg = `${res.origType} ${formatBytes(res.origSize)} → WebP ${formatBytes(res.webpSize)} (${res.width}×${res.height})`;
    render();
   }).catch((err) => {
    item.status = 'error';
    item.msg = err.message || '转换失败';
    render();
   });
  }
 }

 async function uploadOne(item) {
  if (!item.converted) {
   // Retry conversion if initial conversion failed
   item.status = 'converting';
   item.msg = '重新转换中…';
   render();
   try {
    item.converted = await convertImageToWebp(item.file, opts);
   } catch (err) {
    item.status = 'error';
    item.msg = err.message || '转换失败';
    render();
    return false;
   }
  }
  item.status = 'uploading';
  item.msg = '正在上传…';
  render();
  try {
   item.result = await opts.onUploadItem(item);
   item.status = 'done';
   item.msg = `已上传 (${formatBytes(item.converted.webpSize)})`;
   render();
   return true;
  } catch (err) {
   item.status = 'error';
   item.msg = err.message || '上传失败';
   render();
   return false;
  }
 }

 async function uploadBatch(onlyFailed = false) {
  if (busy) return;
  const targets = queue.filter((q) => onlyFailed ? q.status === 'error' : (q.status === 'ready' || q.status === 'error'));
  if (!targets.length) return;
  busy = true;
  render();
  let okCount = 0;
  for (const item of targets) {
   if (await uploadOne(item)) okCount++;
  }
  busy = false;
  render();
  opts.onBatchComplete?.({ total: targets.length, okCount, failCount: targets.length - okCount });
 }

 function clearDone() {
  for (let i = queue.length - 1; i >= 0; i--) {
   if (queue[i].status === 'done') {
    queue[i].converted?.cleanup?.();
    queue.splice(i, 1);
   }
  }
  render();
 }

 function render() {
  const readyCount = queue.filter((q) => q.status === 'ready').length;
  const errCount = queue.filter((q) => q.status === 'error').length;
  const doneCount = queue.filter((q) => q.status === 'done').length;

  container.innerHTML = `
   <div class="biu-wrap">
    <div class="biu-drop" data-biu-bdrop tabindex="0" role="button" aria-label="拖拽或选择多张 PNG/WebP/JPG 批量上传">
     <div style="padding:10px 6px;color:#4a6388">
      <strong>拖拽多张 PNG / WebP / JPG 到此批量上传</strong><br>
      <small>自动转为透明 WebP（≤ 4 MiB），每张显示转换前后大小，失败支持逐项重试</small>
     </div>
     <input type="file" data-biu-binput accept="${ACCEPT_ATTR}" multiple hidden>
    </div>
    ${queue.length ? `
     <div class="biu-actions">
      <button type="button" class="primary" data-biu-run ${busy || (!readyCount && !errCount) ? 'disabled' : ''}>${busy ? '批量上传中…' : `开始批量上传 (${readyCount + errCount})`}</button>
      ${errCount ? `<button type="button" data-biu-retry-all ${busy ? 'disabled' : ''}>仅重试失败项 (${errCount})</button>` : ''}
      ${doneCount ? `<button type="button" data-biu-clear-done ${busy ? 'disabled' : ''}>清除已完成 (${doneCount})</button>` : ''}
     </div>
     <div class="biu-batch-list">
      ${queue.map((item) => `
       <div class="biu-batch-item" data-uid="${esc(item.uid)}">
        <div class="biu-batch-thumb">
         ${item.converted ? `<img src="${esc(item.converted.webpUrl)}" alt="${esc(item.name)}">` : '<small>…</small>'}
        </div>
        <div style="min-width:0">
         <input type="text" value="${esc(item.name)}" data-biu-name="${esc(item.uid)}" maxlength="100" ${item.status === 'done' || busy ? 'disabled' : ''} style="width:100%;box-sizing:border-box;margin-bottom:3px" aria-label="素材名称">
         <div class="${item.status === 'error' ? 'biu-err' : item.status === 'done' ? 'biu-ok' : 'biu-meta'}" style="text-align:left">${esc(item.msg)}</div>
        </div>
        <div style="display:flex;gap:4px">
         ${item.status === 'error' ? `<button type="button" data-biu-retry="${esc(item.uid)}" ${busy ? 'disabled' : ''}>重试</button>` : ''}
         ${item.status !== 'uploading' ? `<button type="button" data-biu-rm="${esc(item.uid)}" ${busy ? 'disabled' : ''}>移除</button>` : ''}
        </div>
       </div>`).join('')}
     </div>` : ''}
   </div>`;

  const drop = container.querySelector('[data-biu-bdrop]');
  const input = container.querySelector('[data-biu-binput]');
  const open = () => { if (!busy) input.click(); };
  drop.onclick = (e) => { if (e.target !== input) open(); };
  drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => {
   e.preventDefault();
   drop.classList.remove('over');
   if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
  };
  input.onchange = () => {
   if (input.files?.length) addFiles(input.files);
   input.value = '';
  };

  container.querySelector('[data-biu-run]')?.addEventListener('click', () => uploadBatch(false));
  container.querySelector('[data-biu-retry-all]')?.addEventListener('click', () => uploadBatch(true));
  container.querySelector('[data-biu-clear-done]')?.addEventListener('click', clearDone);
  container.querySelectorAll('[data-biu-name]').forEach((el) => {
   el.oninput = () => {
    const it = queue.find((q) => q.uid === el.dataset.biuName);
    if (it) it.name = el.value;
   };
  });
  container.querySelectorAll('[data-biu-retry]').forEach((btn) => {
   btn.onclick = () => {
    const it = queue.find((q) => q.uid === btn.dataset.biuRetry);
    if (it && !busy) uploadOne(it);
   };
  });
  container.querySelectorAll('[data-biu-rm]').forEach((btn) => {
   btn.onclick = () => {
    const idx = queue.findIndex((q) => q.uid === btn.dataset.biuRm);
    if (idx >= 0) {
     queue[idx].converted?.cleanup?.();
     queue.splice(idx, 1);
     render();
    }
   };
  });
 }

 render();
 return {
  destroy() {
   for (const q of queue) q.converted?.cleanup?.();
   queue.length = 0;
  }
 };
}
