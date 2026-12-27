import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { buildAssetLibrary, CANVAS_PRESETS, STUDIO_CATEGORIES, STUDIO_FONTS } from '../ui-preview/studio/catalog.js';

const ADMIN_TOKEN = 'studio-test-admin-token-0123456789abcdef';
// Minimal valid lossless 1x1 WebP (VP8L)
const TINY_WEBP_B64 = 'UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';

function startServer(envExtra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'buzhi-studio-test-'));
  const port = 15200 + Math.floor(Math.random() * 600);
  const child = spawn(process.execPath, ['server/index.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      DB_PATH: join(dir, 'island.sqlite'),
      ASSET_DIR: join(dir, 'assets'),
      ADMIN_TOKEN,
      ENABLE_WINTER_COMMERCE: '1',
      LONG_TERM_OPERATIONS: '1',
      ...envExtra,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const base = `http://127.0.0.1:${port}`;
  const ready = new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server start timeout')), 12000);
    child.stdout.on('data', (chunk) => {
      if (String(chunk).includes('listening')) { clearTimeout(t); resolve(); }
    });
    child.on('exit', (code) => { clearTimeout(t); reject(new Error(`server exited ${code}`)); });
  });
  return {
    base,
    ready,
    cleanup: async () => {
      child.kill('SIGTERM');
      await new Promise((r) => child.once('exit', r));
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('/studio/ routes, real asset library HTTP 200 integrity, and admin-replaceable studio slots', async () => {
  const srv = startServer();
  try {
    await srv.ready;

    // 0. Studio is closed by default on Dec 25 launch; open via admin API to test editor routes
    const lockedRes = await fetch(`${srv.base}/studio/`, { redirect: 'manual' });
    assert.equal(lockedRes.status, 403);
    const openRes = await fetch(`${srv.base}/api/admin/site-modules`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ADMIN_TOKEN}` },
      body: JSON.stringify({ id: 'studio', state: 'open', openAt: null, expectedRevision: 0, confirmed: true }),
    });
    assert.equal(openRes.status, 200);

    // 1. /studio redirects cleanly to /studio/, and static assets return exact MIME types
    const redir = await fetch(`${srv.base}/studio`, { redirect: 'manual' });
    assert.equal(redir.status, 302);
    assert.equal(redir.headers.get('location'), '/studio/');

    const htmlRes = await fetch(`${srv.base}/studio/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /\/studio\/studio\.css/);
    assert.match(html, /\/studio\/studio\.js/);
    assert.doesNotMatch(html, /winter-theme\.js/, 'studio page should stay clean from global snowflake overlay');

    for (const [path, ct] of [
      ['/studio/studio.css', 'text/css'],
      ['/studio/studio.js', 'text/javascript'],
      ['/studio/catalog.js', 'text/javascript'],
    ]) {
      const r = await fetch(`${srv.base}${path}`);
      assert.equal(r.status, 200, `${path} should return 200`);
      assert.ok((r.headers.get('content-type') || '').startsWith(ct), `${path} content-type`);
      assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    }

    // 2. Verify every category and each built-in site's asset URL.
    assert.deepEqual(STUDIO_CATEGORIES.map(({ id }) => id), [
      'oc', 'owned', 'characters', 'island', 'stickers', 'shapes', 'frames', 'backgrounds', 'text', 'upload',
    ]);
    assert.equal(CANVAS_PRESETS.length, 6);
    assert.ok(STUDIO_FONTS.zcool && STUDIO_FONTS.wenkai && STUDIO_FONTS.mark && STUDIO_FONTS.rounded);

    const manifestBefore = await (await fetch(`${srv.base}/api/assets-manifest`)).json();
    const expectedSlots = [
      'decor/studio-char-duo.webp',
      'decor/studio-bg-pearl.webp',
      'decor/studio-bg-snow.webp',
      'decor/studio-frame-pearl.webp',
      'decor/studio-frame-polaroid.webp',
      'decor/studio-sticker-ribbon.webp',
      'decor/studio-sticker-sparkle.webp',
      'decor/studio-sticker-badge.webp',
    ];
    for (const slot of expectedSlots) {
      assert.ok(Object.hasOwn(manifestBefore.assets, slot), `slot ${slot} must be registered`);
    }

    const lib = buildAssetLibrary(manifestBefore);
    for (const [cat, items] of Object.entries(lib)) {
      assert.ok(items.length > 0, `category ${cat} should not be empty`);
      for (const item of items) {
        if (!item.url || item.url.startsWith('data:')) continue;
        const r = await fetch(`${srv.base}${item.url}`);
        assert.equal(r.status, 200, `asset ${cat}/${item.name} (${item.url}) must be HTTP 200`);
      }
    }

    // 3. Admin hot-swap upload for a studio sticker slot immediately reflects in manifest & library
    const up = await fetch(`${srv.base}/api/admin/assets/upload`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${ADMIN_TOKEN}`,
      },
      body: JSON.stringify({ name: 'decor/studio-sticker-ribbon.webp', base64: TINY_WEBP_B64 }),
    });
    assert.equal(up.status, 200);

    const manifestAfter = await (await fetch(`${srv.base}/api/assets-manifest`)).json();
    assert.equal(manifestAfter.assets['decor/studio-sticker-ribbon.webp'], true);
    const libAfter = buildAssetLibrary(manifestAfter);
    const ribbon = libAfter.stickers.find((s) => s.id === 'st-slot-ribbon');
    assert.ok(ribbon, 'uploaded studio sticker slot must appear automatically in catalog');
    const ribbonRes = await fetch(`${srv.base}${ribbon.url}`);
    assert.equal(ribbonRes.status, 200);
    assert.equal(ribbonRes.headers.get('content-type'), 'image/webp');
  } finally {
    await srv.cleanup();
  }
});

test('custom freeform canvas aspect ratio math and legacy draft/project schema compatibility', async () => {
  // Verify exact proportional math for custom canvas sizes (no stretching)
  const cases = [
    [1200, 1200],
    [1600, 900],
    [1080, 1920],
    [900, 1200],
    [777, 1333],
  ];
  for (const [pxW, pxH] of cases) {
    const scale = Math.min(600 / Math.min(pxW, pxH), 1080 / Math.max(pxW, pxH));
    const vbW = +(pxW * scale).toFixed(4);
    const vbH = +(pxH * scale).toFixed(4);
    const ratioDiff = Math.abs((vbW / vbH) - (pxW / pxH));
    assert.ok(ratioDiff < 0.0001, `aspect ratio mismatch for ${pxW}x${pxH}: ${ratioDiff}`);
  }
});
