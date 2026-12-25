import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { CORE_LANDMARKS, describeBuilding } from '../ui-preview/guide3d/src/landmarks.js';

const ROOT = resolve(import.meta.dirname, '..');

async function startServer(folder, port, extraEnv = {}) {
  const base = `http://127.0.0.1:${port}`;
  const proc = spawn(process.execPath, ['server/index.mjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      DB_PATH: join(folder, 'island.sqlite'),
      ASSET_DIR: join(folder, 'assets'),
      ADMIN_TOKEN: 'guide3d-test-admin-token-0123456789abcdef',
      ENABLE_WINTER_COMMERCE: '1',
      LONG_TERM_OPERATIONS: '1',
      ...extraEnv,
    },
    stdio: 'ignore',
  });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`${base}/health`)).ok) return { proc, base }; } catch {}
    await new Promise(r => setTimeout(r, 70));
  }
  proc.kill('SIGTERM');
  throw new Error('Server failed to start');
}

async function stopServer(proc) {
  if (proc.exitCode !== null) return;
  proc.kill('SIGTERM');
  await new Promise(r => { proc.once('exit', r); setTimeout(r, 2000); });
}

test('/guide.html, /guide3d/ MIME types, path traversal guard, homepage preservation, and all main island building links', async () => {
  // Syntax checks on our JS modules
  for (const rel of ['ui-preview/guide3d/src/main.js', 'ui-preview/guide3d/src/guide-ui.js', 'ui-preview/guide3d/src/landmarks.js']) {
    execFileSync(process.execPath, ['--check', join(ROOT, rel)]);
  }

  const scratch = mkdtempSync(join(tmpdir(), 'buzhi-guide3d-'));
  const port = 16610 + Math.floor(Math.random() * 300);
  const { proc, base } = await startServer(scratch, port);
  try {
    // 1. Homepage / must NOT be overwritten
    const home = await fetch(`${base}/`);
    assert.equal(home.status, 200);
    const homeHtml = await home.text();
    assert.ok(!homeHtml.includes('/guide3d/src/main.js'), 'Homepage must remain intact and not be replaced by 3D guide');

    // 2. /guide.html serves 3D guide; /guide-legacy.html serves preserved rollback guide
    const g3d = await fetch(`${base}/guide.html`);
    assert.equal(g3d.status, 200);
    const g3dHtml = await g3d.text();
    assert.ok(g3dHtml.includes('/guide3d/src/main.js'));
    assert.ok(g3dHtml.includes('/guide-legacy.html'));
    assert.ok(!g3dHtml.includes('/winter-theme.css'), '3D guide must stay clean without global winter-theme overlay');

    const legacy = await fetch(`${base}/guide-legacy.html`);
    assert.equal(legacy.status, 200);
    const legacyHtml = await legacy.text();
    assert.ok(legacyHtml.includes('guide.css'), 'Legacy guide rollback page must stay intact');

    // 3. Static MIME types for GLB, WASM, JPG, PNG, JS module, CSS, JSON
    const mimeChecks = [
      ['/guide3d/assets/archipelago_v2.glb', 'model/gltf-binary', 6528364],
      ['/guide3d/vendor/three/examples/jsm/libs/draco/draco_decoder.wasm', 'application/wasm', 285747],
      ['/guide3d/assets/textures/rock_diffuse.jpg', 'image/jpeg', 853749],
      ['/guide3d/assets/textures/shore.png', 'image/png', 180784],
      ['/guide3d/vendor/three/build/three.module.js', 'text/javascript; charset=utf-8', null],
      ['/guide3d/src/main.js', 'text/javascript; charset=utf-8', null],
      ['/guide3d/src/guide-ui.js', 'text/javascript; charset=utf-8', null],
      ['/guide3d/src/landmarks.js', 'text/javascript; charset=utf-8', null],
      ['/guide3d/src/guide-ui.css', 'text/css; charset=utf-8', null],
      ['/guide3d/data/islands.json', 'application/json; charset=utf-8', null],
    ];
    for (const [path, expectedMime, expectedBytes] of mimeChecks) {
      const r = await fetch(`${base}${path}`);
      assert.equal(r.status, 200, path);
      assert.equal(r.headers.get('content-type'), expectedMime, `MIME mismatch for ${path}`);
      assert.equal(r.headers.get('x-content-type-options'), 'nosniff', path);
      const buf = Buffer.from(await r.arrayBuffer());
      if (expectedBytes !== null) assert.equal(buf.length, expectedBytes, `Byte size mismatch for ${path}`);
    }

    // HEAD support on GLB
    const headGlb = await fetch(`${base}/guide3d/assets/archipelago_v2.glb`, { method: 'HEAD' });
    assert.equal(headGlb.status, 200);
    assert.equal(headGlb.headers.get('content-type'), 'model/gltf-binary');
    assert.equal(Number(headGlb.headers.get('content-length')), 6528364);

    // 4. Path traversal & missing files must be rejected
    for (const bad of ['/guide3d/..%2f..%2fserver/index.mjs', '/guide3d/src/%2e%2e/%2e%2e/server/index.mjs', '/guide3d/assets/missing.glb', '/guide3d/assets/secret.env']) {
      const r = await fetch(`${base}${bad}`);
      assert.equal(r.status, 404, `Unsafe or missing path should return 404: ${bad}`);
    }

    // 5. Verify EVERY clickable building on island_01_main maps to a real HTTP 200 route
    const islandsData = JSON.parse(readFileSync(join(ROOT, 'ui-preview/guide3d/data/islands.json'), 'utf8'));
    const mainIsland = islandsData.islands.find(i => i.id === 'island_01_main');
    assert.ok(mainIsland && mainIsland.buildings.length > 50);

    const uniqueRoutes = new Set();
    for (const b of mainIsland.buildings) {
      if (b.type === 'water_steps' || b.type === 'stair_run') continue;
      const infoOn = describeBuilding(b.name, b.type, { enabled: true, active: true });
      assert.ok(infoOn.title && infoOn.description && infoOn.href.startsWith('/'), `Invalid mapping for ${b.name}`);
      uniqueRoutes.add(infoOn.href);
      if (infoOn.secondaryHref) uniqueRoutes.add(infoOn.secondaryHref);

      const infoOff = describeBuilding(b.name, b.type, { enabled: false, active: false });
      assert.ok(!infoOff.href.startsWith('/winter-'), `When winter off, ${b.name} must fall back to core route`);
    }
    for (const item of CORE_LANDMARKS) {
      assert.ok(mainIsland.buildings.some(b => b.name === item.building), `Core landmark missing in islands.json: ${item.building}`);
    }
    const closedByDefault = new Set(['/winter-shop.html', '/studio/']);
    for (const route of uniqueRoutes) {
      const r = await fetch(`${base}${route}`);
      const expected = closedByDefault.has(route) ? 403 : 200;
      assert.equal(r.status, expected, `Mapped destination route unexpected status: ${route}`);
    }
  } finally {
    await stopServer(proc);
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('GUIDE_MODE=legacy rolls /guide.html back to preserved guide-legacy.html immediately', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'buzhi-guide-rb-'));
  const port = 16920 + Math.floor(Math.random() * 200);
  const { proc, base } = await startServer(scratch, port, { GUIDE_MODE: 'legacy' });
  try {
    const r = await fetch(`${base}/guide.html`);
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.ok(html.includes('guide.css'), 'GUIDE_MODE=legacy must serve preserved legacy guide');
    assert.ok(!html.includes('/guide3d/src/main.js'));
  } finally {
    await stopServer(proc);
    rmSync(scratch, { recursive: true, force: true });
  }
});
