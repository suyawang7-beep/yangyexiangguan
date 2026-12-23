import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { createDynamics } from './dynamics.js';

const ASSET_BASE = (window.__GUIDE3D_BASE__ || '/guide3d').replace(/\/$/, '');
const params = new URLSearchParams(location.search);
const CLAY_MODE = params.get('clay') === '1';
const MAIN_ONLY = window.__MAIN_ONLY__ === true || params.get('main') === '1';
const MERGE03 = !MAIN_ONLY && params.get('merge03') !== '0';
const LITE_MODE = params.get('lite') === '1';
const isMobile = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function emit(name, detail) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

// Fast fallback gate: ?fallback=1 skips WebGL completely
if (params.get('fallback') === '1') {
  emit('guide3d:fallback', { reason: 'user-requested' });
} else {
  const host = document.getElementById('guide3d-stage') || document.body;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', '不吱岛 3D 主岛互动地图');
  host.appendChild(canvas);

  let renderer;
  try {
    const lowPower = LITE_MODE || isMobile;
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !lowPower,
      powerPreference: LITE_MODE ? 'low-power' : 'high-performance',
    });
  } catch (err) {
    console.error('GUIDE3D_WEBGL_INIT_FAIL', err);
    canvas.remove();
    emit('guide3d:error', { message: '当前设备浏览器暂不支持 WebGL 3D 渲染，已为你切换至轻量备用导览。' });
  }

  if (renderer) {
    let isSoftwareGpu = false;
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : String(gl.getParameter(gl.RENDERER) || '');
      isSoftwareGpu = /swiftshader|llvmpipe|software|basic render/i.test(rName);
    } catch {}
    const startLowQuality = LITE_MODE || isSoftwareGpu;
    renderer.setPixelRatio(startLowQuality ? 1.0 : Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = CLAY_MODE ? 0.95 : (MERGE03 ? 0.86 : 0.76);
    renderer.shadowMap.enabled = !isMobile && !startLowQuality;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#bfe6f2');
    scene.fog = new THREE.FogExp2('#bfe6f2', 0.00035);

    // 程序化环境反射，给金属/玻璃一点环境
    const envCanvas = document.createElement('canvas');
    envCanvas.width = 512;
    envCanvas.height = 256;
    const ectx = envCanvas.getContext('2d');
    const grad = ectx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#8ecde4');
    grad.addColorStop(0.45, '#dff3f6');
    grad.addColorStop(0.55, '#f7fbf2');
    grad.addColorStop(1, '#7e9b8b');
    ectx.fillStyle = grad;
    ectx.fillRect(0, 0, 512, 256);
    ectx.fillStyle = 'rgba(255,245,215,0.95)';
    ectx.beginPath();
    ectx.arc(130, 80, 26, 0, Math.PI * 2);
    ectx.fill();
    const envTex = new THREE.CanvasTexture(envCanvas);
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    envTex.colorSpace = THREE.SRGBColorSpace;
    scene.environment = envTex;

    // 主岛陡坡岩石细节：三平面岩石纹理（只影响陡坡，平地仍为草色）
    const rockTexture = new THREE.TextureLoader().load(`${ASSET_BASE}/assets/textures/rock_diffuse.jpg`);
    rockTexture.wrapS = rockTexture.wrapT = THREE.RepeatWrapping;
    rockTexture.colorSpace = THREE.SRGBColorSpace;

    function applyRockDetail(material) {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uRockMap = { value: rockTexture };
        shader.uniforms.uRockScale = { value: 0.045 };
        shader.uniforms.uRockTint = { value: new THREE.Color('#c6c0b4') };
        shader.vertexShader = 'varying vec3 vRockWPos;\nvarying vec3 vRockWNormal;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <project_vertex>',
          `vec4 rockWorld = modelMatrix * vec4(transformed, 1.0);
           vRockWPos = rockWorld.xyz;
           vRockWNormal = normalize(mat3(modelMatrix) * objectNormal);
           #include <project_vertex>`
        );
        shader.fragmentShader = 'uniform sampler2D uRockMap;\nuniform float uRockScale;\nuniform vec3 uRockTint;\nvarying vec3 vRockWPos;\nvarying vec3 vRockWNormal;\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           vec3 rn = normalize(vRockWNormal);
           vec3 rw = pow(abs(rn), vec3(4.0));
           rw /= max(dot(rw, vec3(1.0)), 0.0001);
           vec3 rx = texture2D(uRockMap, vRockWPos.zy * uRockScale).rgb;
           vec3 ry = texture2D(uRockMap, vRockWPos.xz * uRockScale).rgb;
           vec3 rz = texture2D(uRockMap, vRockWPos.xy * uRockScale).rgb;
           float rockSlope = 1.0 - clamp(rn.y, 0.0, 1.0);
           float rockMask = smoothstep(0.30, 0.62, rockSlope);
           vec3 rockColor = (rx * rw.x + ry * rw.y + rz * rw.z) * uRockTint;
           diffuseColor.rgb = mix(diffuseColor.rgb, rockColor, rockMask * 0.30);`
        );
      };
      material.needsUpdate = true;
    }

    const camera = new THREE.PerspectiveCamera(31.4, 1, 5, 3000);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.screenSpacePanning = true;
    controls.minDistance = 18;
    controls.maxDistance = 1100;
    controls.minPolarAngle = THREE.MathUtils.degToRad(12);
    controls.maxPolarAngle = THREE.MathUtils.degToRad(78);
    controls.rotateSpeed = 0.62;
    controls.zoomSpeed = 0.9;
    controls.panSpeed = 0.7;

    // 天空：垂直渐变穹顶
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(2400, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          top: { value: new THREE.Color('#8fcfe6') },
          mid: { value: new THREE.Color('#dff3f6') },
          bottom: { value: new THREE.Color('#f7fbf2') },
        },
        vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vPos;
          void main(){ float h = normalize(vPos).y; vec3 c = mix(bottom, mid, smoothstep(-0.1, 0.25, h)); c = mix(c, top, smoothstep(0.25, 0.9, h)); gl_FragColor = vec4(c,1.0); }`,
      }),
    );
    scene.add(sky);

    // 灯光
    const hemi = new THREE.HemisphereLight('#e9f8ff', '#6d7f6a', CLAY_MODE ? 1.2 : (MERGE03 ? 0.6 : 0.42));
    scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff4dd', CLAY_MODE ? 2.2 : (MERGE03 ? 1.8 : 1.55));
    sun.position.set(-160, 320, 200);
    sun.target.position.set(0, 0, -80);
    scene.add(sun.target);
    sun.castShadow = !isMobile && !startLowQuality;
    sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
    sun.shadow.camera.left = -600;
    sun.shadow.camera.right = 600;
    sun.shadow.camera.top = 600;
    sun.shadow.camera.bottom = -600;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 900;
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.14;
    sun.shadow.radius = 2;
    scene.add(sun);
    scene.add(new THREE.AmbientLight('#d8eef2', CLAY_MODE ? 0.28 : 0.08));

    // 海面：白模用纯色；彩色模式用岸线距离贴图做浅滩/深水/浪线
    let sea;
    let waterUniforms = null;
    if (CLAY_MODE) {
      sea = new THREE.Mesh(
        new THREE.PlaneGeometry(4200, 4200, 1, 1),
        new THREE.MeshStandardMaterial({ color: '#3bb7c8', roughness: 0.22, metalness: 0.05 }),
      );
      sea.rotation.x = -Math.PI / 2;
      sea.position.y = 0;
      sea.receiveShadow = true;
      scene.add(sea);
    } else {
      const shoreTex = new THREE.TextureLoader().load(`${ASSET_BASE}/assets/textures/shore.png`);
      shoreTex.colorSpace = THREE.NoColorSpace;
      shoreTex.wrapS = shoreTex.wrapT = THREE.ClampToEdgeWrapping;
      waterUniforms = {
        uTime: { value: 0 },
        uShore: { value: shoreTex },
        uDeep: { value: new THREE.Color('#2a86a4') },
        uMid: { value: new THREE.Color('#4fb8c6') },
        uShallow: { value: new THREE.Color('#3aa6bf') },
        uFoam: { value: new THREE.Color('#e8fffb') },
      };
      const waterMat = new THREE.ShaderMaterial({
        uniforms: waterUniforms,
        vertexShader: `varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uTime;
          uniform sampler2D uShore;
          uniform vec3 uDeep, uMid, uShallow, uFoam;
          varying vec3 vWorld;

          float hash21(vec2 p){
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
          }
          float vnoise(vec2 p){
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = hash21(i);
            float b = hash21(i + vec2(1.0, 0.0));
            float c = hash21(i + vec2(0.0, 1.0));
            float d = hash21(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }
          float fbm(vec2 p){
            float v = 0.0, a = 0.5;
            for (int i = 0; i < 3; i++) {
              v += a * vnoise(p);
              p = p * 2.03 + 17.1;
              a *= 0.5;
            }
            return v;
          }
          void main(){
            vec2 p = vWorld.xz;
            float t = uTime;
            float radial = smoothstep(40.0, 300.0, length(p));
            vec3 col = mix(uMid, uDeep, radial);

            vec2 suv = vec2((p.x + 220.0) / 440.0, (p.y + 220.0) / 380.0);
            float shoreD = texture2D(uShore, clamp(suv, 0.0, 1.0)).r;
            float shallow = 1.0 - smoothstep(0.008, 0.14, shoreD);
            col = mix(col, uShallow, shallow * 0.55);
            col += uShallow * (1.0 - smoothstep(0.0, 0.03, shoreD)) * 0.06;

            vec2 drift = vec2(t * 0.45, t * 0.34);
            vec2 q = p * 0.030;
            float h = fbm(q + drift);
            float h2 = fbm(q * 1.7 - drift * 1.6 + 5.0);
            float wave = h * 0.65 + h2 * 0.35;
            float hx = fbm(q + drift + vec2(0.045, 0.0));
            float hz = fbm(q + drift + vec2(0.0, 0.045));
            vec3 n = normalize(vec3(-(hx - h) * 5.5, 1.0, -(hz - h) * 5.5));
            vec3 sunDir = normalize(vec3(-0.35, 0.78, 0.40));
            float spec = pow(max(dot(n, sunDir), 0.0), 32.0);
            col *= 0.90 + 0.15 * wave;
            col += uFoam * spec * 0.20;

            float foam = smoothstep(0.58, 0.80, wave) * smoothstep(18.0, 55.0, length(p));
            col = mix(col, uFoam, foam * 0.06);
            float sparkle = pow(max(0.0, sin(p.x * 1.4 + t * 2.1) * sin(p.y * 1.2 - t * 1.7)), 20.0);
            col += uFoam * sparkle * 0.03;

            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      waterMat.toneMapped = false;
      sea = new THREE.Mesh(new THREE.PlaneGeometry(10000, 10000), waterMat);
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(0, 0, -30);
      scene.add(sea);
    }

    const seabed = new THREE.Mesh(
      new THREE.PlaneGeometry(4200, 4200),
      new THREE.MeshBasicMaterial({ color: '#0d5570' }),
    );
    seabed.rotation.x = -Math.PI / 2;
    seabed.position.y = -7.5;
    scene.add(seabed);

    const CLAY = {
      terrain: new THREE.MeshStandardMaterial({ color: '#d9d2c1', roughness: 0.95, metalness: 0, side: THREE.DoubleSide }),
      rock: new THREE.MeshStandardMaterial({ color: '#b9b4a7', roughness: 0.97, metalness: 0, side: THREE.DoubleSide }),
      building: new THREE.MeshStandardMaterial({ color: '#f2ede1', roughness: 0.88, metalness: 0, side: THREE.DoubleSide }),
      wood: new THREE.MeshStandardMaterial({ color: '#b98a5a', roughness: 0.9, metalness: 0, side: THREE.DoubleSide }),
      water: new THREE.MeshStandardMaterial({ color: '#7fd8df', roughness: 0.15, metalness: 0.05, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    };

    let model = null;
    let dynamics = null;
    let layoutData = null;
    let merged03 = null;
    let islands = [];
    let rafId = 0;
    let timerId = 0;
    const buildingProxies = [];
    const proxyMaterial = new THREE.MeshBasicMaterial({ visible: false });
    const state = {
      ready: false,
      target: new THREE.Vector3(),
      tween: null,
      hover: false,
      selectedBuilding: null,
    };
    const perf = {
      frames: 0,
      last: performance.now(),
      degraded: startLowQuality,
      lastRender: 0,
      lastInteraction: performance.now(),
    };

    function stopLoop() {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (timerId) { clearTimeout(timerId); timerId = 0; }
    }

    function markInteraction() {
      perf.lastInteraction = performance.now();
      if (state.ready && !document.hidden && !rafId && timerId) {
        clearTimeout(timerId);
        timerId = 0;
        animate();
      }
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDown = null;

    function targetPixelRatio(w, h) {
      if (isSoftwareGpu) {
        return Math.max(0.45, Math.min(1.0, Math.sqrt(340000 / Math.max(1, w * h))));
      }
      if (perf.degraded) return 1.0;
      return Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    }

    function setSize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setPixelRatio(targetPixelRatio(w, h));
      renderer.setSize(w, h, false);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', setSize);
    setSize();

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      stopLoop();
      emit('guide3d:error', { message: '3D 显卡上下文中断，可刷新重试或直接切换到轻量平面导览。' });
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (state.ready && !rafId && !timerId && !document.hidden) animate();
    });

    function materialFor(name) {
      if (name.includes('terrain')) return CLAY.terrain;
      if (name.includes('rocks')) return CLAY.rock;
      if (name.includes('foam')) return CLAY.rock;
      if (name.startsWith('stream') || name.startsWith('waterfall') || name.startsWith('pool')) return CLAY.water;
      if (name.includes('dock') || name === 'double_arch_bridge') return CLAY.wood;
      return CLAY.building;
    }

    function fitCamera(points, target, dir, margin = 0.045) {
      const forward = dir.clone().negate().normalize();
      const upWorld = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(forward, upWorld).normalize();
      const up = new THREE.Vector3().crossVectors(right, forward).normalize();
      const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5) * camera.aspect;
      const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5);
      const fits = (dist) => {
        const loc = target.clone().add(dir.clone().multiplyScalar(dist));
        for (const p of points) {
          const v = p.clone().sub(loc);
          const depth = v.dot(forward);
          if (depth <= 0.5) return false;
          const nx = v.dot(right) / (depth * tanH);
          const ny = v.dot(up) / (depth * tanV);
          if (Math.abs(nx) > 1 - margin || Math.abs(ny) > 1 - margin) return false;
        }
        return true;
      };
      let lo = 120, hi = 1600;
      for (let i = 0; i < 34; i++) {
        const mid = (lo + hi) * 0.5;
        if (fits(mid)) hi = mid; else lo = mid;
      }
      return { distance: hi, target: target.clone() };
    }

    function defaultMainPose() {
      const target = new THREE.Vector3(0, 10, -10);
      const basePos = new THREE.Vector3(175, 150, 250);
      // On narrow portrait mobile viewports, pull back slightly so the whole main island stays framed
      if (camera.aspect < 0.8) {
        const offset = basePos.clone().sub(target).multiplyScalar(1.38);
        return { target, position: target.clone().add(offset) };
      }
      return { target, position: basePos };
    }

    function buildIslandIndex() {
      const byRoot = new Map();
      model.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = !o.name.includes('_terrain');
          o.receiveShadow = true;
          if (CLAY_MODE) {
            const mat = materialFor(o.name);
            o.material = mat;
            if (mat === CLAY.water) { o.castShadow = false; }
          } else if (o.material) {
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            if (Array.isArray(o.material)) {
              for (const m of mats) {
                if ((m.name || '').includes('terrain')) applyRockDetail(m);
              }
              return;
            }
            o.material.envMapIntensity = 0.45;
            const mn = o.material.name || '';
            const isTerrain = mn.includes('terrain');
            if (isTerrain) {
              applyRockDetail(o.material);
            }
            if (!isTerrain && mn !== 'leaf' && mn !== 'bark' && mn !== 'flower') {
              o.material.polygonOffset = true;
              o.material.polygonOffsetFactor = (mn.includes('window') || mn.includes('glass') || mn.includes('foam')) ? -2 : -1;
              o.material.polygonOffsetUnits = (mn.includes('window') || mn.includes('glass') || mn.includes('foam')) ? -2 : -1;
            }
            if (o.material.transparent) {
              const glassish = (mn.includes('window') || mn.includes('glass')) && !mn.includes('glass_dome');
              if (glassish) {
                o.material.transparent = false;
                o.material.opacity = 1.0;
                o.material.depthWrite = true;
                o.material.side = THREE.FrontSide;
              } else {
                o.material.depthWrite = false;
                o.material.side = THREE.DoubleSide;
              }
            }
          }
        }
      });
      for (const item of layoutData.islands) {
        const root = model.getObjectByName(item.id);
        if (!root) continue;
        byRoot.set(item.id, { item, root });
        islands.push({ id: item.id, root, item });
      }
    }

    function focusIsland(id) {
      if (MAIN_ONLY && id !== 'island_01_main') return;
      const rec = islands.find((x) => x.id === id);
      if (!rec) return;
      state.selectedBuilding = null;
      emit('guide3d:select', null);
      const f = rec.item.focus;
      const target = new THREE.Vector3(f.target[0], f.target[1], f.target[2]);
      const cur = camera.position.clone().sub(controls.target);
      const horiz = Math.max(0.001, Math.hypot(cur.x, cur.z));
      const dir = new THREE.Vector3(cur.x, horiz * Math.tan(THREE.MathUtils.degToRad(36)), cur.z).normalize();
      const bmin = new THREE.Vector3(...rec.item.bbox_min);
      const bmax = new THREE.Vector3(...rec.item.bbox_max);
      const size = Math.max(bmax.x - bmin.x, bmax.z - bmin.z, bmax.y - bmin.y);
      const dist = Math.max(48, f.distance * 1.7, size * 2.0);
      startTween(target, target.clone().add(dir.multiplyScalar(dist)));
    }

    function focusBuilding(islandId, name) {
      if (MAIN_ONLY && islandId !== 'island_01_main') return false;
      const rec = islands.find((x) => x.id === islandId);
      if (!rec) return false;
      const b = (rec.item.buildings || []).find((x) => x.name === name);
      if (!b) return false;
      const target = new THREE.Vector3(b.position[0], b.position[1] + b.size[1] * 0.5, b.position[2]);
      const cur = camera.position.clone().sub(controls.target);
      const horiz = Math.max(0.001, Math.hypot(cur.x, cur.z));
      const dir = new THREE.Vector3(cur.x, horiz * Math.tan(THREE.MathUtils.degToRad(32)), cur.z).normalize();
      const size = Math.max(b.size[0], b.size[1], b.size[2]);
      const dist = Math.max(24, size * 2.6);
      startTween(target, target.clone().add(dir.multiplyScalar(dist)));
      state.selectedBuilding = { islandId, name: b.name, type: b.type || '' };
      emit('guide3d:select', state.selectedBuilding);
      return true;
    }

    function buildBuildingProxies() {
      for (const item of layoutData.islands) {
        if (MAIN_ONLY && item.id !== 'island_01_main') continue;
        if (MERGE03 && item.id === 'island_03_twin_houses') continue;
        for (const b of item.buildings || []) {
          if (b.type === 'water_steps' || b.type === 'stair_run') continue;
          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(Math.max(1.8, b.size[0]), Math.max(1.8, b.size[1]), Math.max(1.8, b.size[2])),
            proxyMaterial,
          );
          mesh.position.set(b.position[0], b.position[1] + b.size[1] * 0.5, b.position[2]);
          mesh.rotation.y = -(b.rotation || 0) * Math.PI / 180;
          mesh.userData.islandId = item.id;
          mesh.userData.buildingName = b.name;
          mesh.userData.buildingType = b.type || '';
          scene.add(mesh);
          buildingProxies.push(mesh);
        }
      }
    }

    function resetView() {
      if (!layoutData) return;
      state.selectedBuilding = null;
      emit('guide3d:select', null);
      if (MAIN_ONLY) {
        const pose = defaultMainPose();
        startTween(pose.target, pose.position);
        return;
      }
      const center = new THREE.Vector3(...layoutData.center);
      const dir = new THREE.Vector3(...layoutData.camera.dir).normalize();
      const fit = fitCamera(layoutData.points.map((p) => new THREE.Vector3(...p)), center, dir, 0.075);
      startTween(center, center.clone().add(dir.multiplyScalar(fit.distance * 1.04)));
    }

    function startTween(target, position, dur = 850) {
      if (reducedMotion) {
        state.tween = null;
        controls.target.copy(target);
        camera.position.copy(position);
        controls.update();
        markInteraction();
        return;
      }
      state.tween = {
        t0: performance.now(),
        dur,
        fromT: controls.target.clone(),
        toT: target.clone(),
        fromP: camera.position.clone(),
        toP: position.clone(),
      };
      markInteraction();
    }

    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

    function updateTween(now) {
      if (!state.tween) return;
      const tw = state.tween;
      const t = Math.min(1, (now - tw.t0) / tw.dur);
      const e = ease(t);
      controls.target.lerpVectors(tw.fromT, tw.toT, e);
      camera.position.lerpVectors(tw.fromP, tw.toP, e);
      if (t >= 1) state.tween = null;
    }

    function pickTarget(clientX, clientY) {
      if (!model) return null;
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const bhits = raycaster.intersectObjects(buildingProxies, false);
      if (bhits.length) {
        return {
          type: 'building',
          islandId: bhits[0].object.userData.islandId,
          name: bhits[0].object.userData.buildingName,
        };
      }

      const hits = raycaster.intersectObject(model, true);
      const ids = new Set(islands.map((i) => i.id));
      for (const hit of hits) {
        let o = hit.object;
        while (o) {
          if (o.name && ids.has(o.name)) {
            if (MAIN_ONLY && o.name !== 'island_01_main') return null;
            return { type: 'island', id: o.name };
          }
          o = o.parent;
        }
      }
      return null;
    }

    controls.addEventListener('start', markInteraction);
    canvas.addEventListener('pointerdown', (e) => {
      pointerDown = { x: e.clientX, y: e.clientY, t: performance.now() };
      state.tween = null;
      markInteraction();
    });
    canvas.addEventListener('wheel', () => {
      state.tween = null;
      markInteraction();
    }, { passive: true });
    canvas.addEventListener('pointermove', (e) => {
      if (pointerDown) {
        markInteraction();
        return;
      }
      if (isMobile || !state.ready || isSoftwareGpu) return;
      const hit = pickTarget(e.clientX, e.clientY);
      canvas.style.cursor = hit?.type === 'building' ? 'pointer' : 'grab';
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!pointerDown) return;
      const dx = e.clientX - pointerDown.x;
      const dy = e.clientY - pointerDown.y;
      const moved = Math.hypot(dx, dy);
      const dt = performance.now() - pointerDown.t;
      pointerDown = null;
      markInteraction();
      if (moved > 7 || dt > 650) return;
      const target = pickTarget(e.clientX, e.clientY);
      if (!target) { resetView(); return; }
      if (target.type === 'building') focusBuilding(target.islandId, target.name);
      else focusIsland(target.id);
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') resetView();
    });

    const clock = new THREE.Clock();
    let simTime = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopLoop();
      } else if (state.ready && !rafId && !timerId) {
        clock.getDelta();
        animate();
      }
    });

    function scheduleNextFrame(now) {
      if (document.hidden) return;
      if (perf.degraded) {
        const active = Boolean(state.tween || pointerDown || (now - perf.lastInteraction < 1100));
        if (isSoftwareGpu) {
          timerId = window.setTimeout(() => {
            timerId = 0;
            animate();
          }, active ? 70 : 1000);
          return;
        }
        if (!active) {
          timerId = window.setTimeout(() => {
            timerId = 0;
            animate();
          }, 120);
          return;
        }
      }
      rafId = requestAnimationFrame(animate);
    }

    function animate() {
      rafId = 0;
      if (document.hidden) return;
      const now = performance.now();
      updateTween(now);
      const dt = Math.min(clock.getDelta(), 0.08);
      if (!reducedMotion) simTime += dt;
      if (waterUniforms) waterUniforms.uTime.value = simTime;
      else sea.position.y = Math.sin(simTime * 0.35) * 0.03;
      if (dynamics) dynamics.update(simTime, reducedMotion ? 0 : dt);
      if (merged03?.userData?.nature?.update) merged03.userData.nature.update(simTime);
      controls.update();
      renderer.render(scene, camera);
      perf.lastRender = now;

      // 低端设备自动降级：桌面端持续低于 26fps 或移动端持续低于 35fps 时自动切省电画质
      if (!perf.degraded) {
        perf.frames++;
        const elapsed = now - perf.last;
        if (elapsed > 2600) {
          const fps = perf.frames / (elapsed / 1000);
          const threshold = isMobile ? 35 : 26;
          if (fps < threshold) {
            perf.degraded = true;
            renderer.setPixelRatio(1.0);
            renderer.shadowMap.enabled = false;
            sun.castShadow = false;
            setSize();
            if (dynamics && dynamics.setLowQuality) dynamics.setLowQuality(true);
            emit('guide3d:quality', { low: true, auto: true });
          }
          perf.frames = 0;
          perf.last = now;
        }
      }

      scheduleNextFrame(now);
    }

    async function boot() {
      emit('guide3d:progress', { percent: 5, loaded: 0, total: 6528364, stage: '正在读取主岛布局元数据…' });
      const layoutRes = await fetch(`${ASSET_BASE}/data/islands.json`);
      if (!layoutRes.ok) throw new Error(`布局数据加载失败 (${layoutRes.status})`);
      layoutData = await layoutRes.json();

      const points = [];
      const lo = new THREE.Vector3(Infinity, Infinity, Infinity);
      const hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
      const activeIslands = MAIN_ONLY
        ? layoutData.islands.filter((i) => i.id === 'island_01_main')
        : layoutData.islands;
      for (const item of activeIslands) {
        for (const x of [item.bbox_min[0], item.bbox_max[0]]) {
          for (const y of [item.bbox_min[1], item.bbox_max[1]]) {
            for (const z of [item.bbox_min[2], item.bbox_max[2]]) {
              points.push([x, y, z]);
              lo.set(Math.min(lo.x, x), Math.min(lo.y, y), Math.min(lo.z, z));
              hi.set(Math.max(hi.x, x), Math.max(hi.y, y), Math.max(hi.z, z));
            }
          }
        }
      }
      const center = lo.clone().add(hi).multiplyScalar(0.5);
      center.y = Math.max(4, center.y * 0.55);
      const dir = MAIN_ONLY
        ? new THREE.Vector3(0.5, 0.58, 0.8).normalize()
        : new THREE.Vector3(30 - 6, 230 - 5, 240 + 18).normalize();
      layoutData.center = center.toArray();
      layoutData.camera = { dir: dir.toArray() };
      layoutData.points = points;

      emit('guide3d:progress', { percent: 10, loaded: 0, total: 6528364, stage: '正在下载 3D 主岛地图（约 6.5 MB）…' });
      const loader = new GLTFLoader();
      const draco = new DRACOLoader();
      draco.setDecoderPath(`${ASSET_BASE}/vendor/three/examples/jsm/libs/draco/`);
      loader.setDRACOLoader(draco);

      const gltf = await loader.loadAsync(`${ASSET_BASE}/assets/archipelago_v2.glb`, (xhr) => {
        const total = xhr.total || 6528364;
        const pct = Math.min(88, Math.round(10 + (xhr.loaded / total) * 78));
        emit('guide3d:progress', {
          percent: pct,
          loaded: xhr.loaded,
          total,
          stage: xhr.loaded >= total ? '正在解压 3D 地形与建筑…' : '正在下载 3D 主岛地图…',
        });
      });

      emit('guide3d:progress', { percent: 94, loaded: 6528364, total: 6528364, stage: '正在构建主岛场景与建筑交互…' });
      model = gltf.scene;
      scene.add(model);
      buildIslandIndex();
      if (MAIN_ONLY) {
        for (const rec of islands) {
          if (rec.id !== 'island_01_main') rec.root.visible = false;
        }
      }
      buildBuildingProxies();
      if (MERGE03 && !MAIN_ONLY) {
        try {
          const { buildMerged03 } = await import('./merge03.js');
          merged03 = await buildMerged03(scene, model);
        } catch (err) {
          console.error('MERGE03_FAIL', err);
        }
      }
      if (!CLAY_MODE && !MAIN_ONLY) {
        dynamics = createDynamics({ scene, camera, model, layoutData });
      }
      if (merged03) {
        const mb = new THREE.Box3().setFromObject(merged03);
        for (const x of [mb.min.x, mb.max.x]) {
          for (const y of [mb.min.y, mb.max.y]) {
            for (const z of [mb.min.z, mb.max.z]) points.push([x, y, z]);
          }
        }
      }

      const fit = fitCamera(points.map((p) => new THREE.Vector3(...p)), center, dir, 0.075);
      controls.target.copy(center);
      camera.position.copy(center).add(dir.clone().multiplyScalar(fit.distance * 1.04));
      if (MAIN_ONLY) {
        const pose = defaultMainPose();
        controls.target.copy(pose.target);
        camera.position.copy(pose.position);
      }
      controls.update();
      state.target.copy(center);
      state.ready = true;
      window.__ARCH__ = {
        get ready() { return state.ready; },
        focusIsland,
        focusBuilding,
        reset: resetView,
        setMergeMode: (mode) => {
          if (!merged03 || !layoutData) return false;
          const all = mode === 'all';
          for (const item of layoutData.islands) {
            if (item.id === 'island_01_main' || item.id === 'island_03_twin_houses') continue;
            const root = model.getObjectByName(item.id);
            if (root) root.visible = all;
          }
          return true;
        },
        setIslandVisible: (id, visible) => {
          const root = model?.getObjectByName(id);
          if (!root) return false;
          root.visible = !!visible;
          return true;
        },
        setCamera: (pos, tgt) => {
          state.tween = null;
          camera.position.set(...pos);
          controls.target.set(...tgt);
          controls.update();
          markInteraction();
        },
        getState: () => ({
          ready: state.ready,
          target: controls.target.toArray(),
          camera: camera.position.toArray(),
          selectedBuilding: state.selectedBuilding,
        }),
        getDynamics: () => ({
          reducedMotion,
          simTime,
          ...(dynamics ? dynamics.getState() : {}),
        }),
        getMetrics: () => ({
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
          pixelRatio: renderer.getPixelRatio(),
          isMobile,
          isSoftwareGpu,
          shadows: renderer.shadowMap.enabled,
          degraded: perf.degraded,
        }),
        setQuality: (low) => {
          perf.degraded = !!low;
          renderer.shadowMap.enabled = !low && !isMobile;
          sun.castShadow = !low && !isMobile;
          setSize();
          if (dynamics && dynamics.setLowQuality) dynamics.setLowQuality(!!low);
          emit('guide3d:quality', { low: !!low, auto: false });
          markInteraction();
        },
        setFoamVisible: (v) => {
          model.traverse((o) => {
            if (o.isMesh && o.material && o.material.name === 'foam') o.visible = !!v;
          });
        },
        setSeaVisible: (v) => {
          if (sea) sea.visible = !!v;
        },
        setShadows: (v) => {
          renderer.shadowMap.enabled = !!v;
          sun.castShadow = !!v;
        },
        project: (x, y, z) => {
          const v = new THREE.Vector3(x, y, z).project(camera);
          return [(v.x + 1) * 0.5 * window.innerWidth, (1 - v.y) * 0.5 * window.innerHeight];
        },
        debugPick: (nx, ny) => {
          const ray = new THREE.Raycaster();
          ray.setFromCamera({ x: nx, y: ny }, camera);
          return ray.intersectObjects(scene.children, true).slice(0, 6).map((h) => ({
            name: h.object.name,
            mat: h.object.material && (Array.isArray(h.object.material) ? h.object.material.map((m) => m.name).join(',') : h.object.material.name),
            point: h.point.toArray().map((v) => Math.round(v * 10) / 10),
          }));
        },
        getIslands: () => islands.map((i) => ({ id: i.id, name: i.item.name, bbox: [i.item.bbox_min, i.item.bbox_max] })),
        getBuildings: () => layoutData.islands.flatMap((item) => (item.buildings || [])
          .map((b) => ({
            islandId: item.id,
            name: b.name,
            type: b.type || '',
            position: b.position,
            size: b.size,
          }))),
      };
      emit('guide3d:progress', { percent: 100, loaded: 6528364, total: 6528364, stage: '登岛完成' });
      emit('guide3d:ready', { isMobile, degraded: perf.degraded });
      animate();
    }

    boot().catch((err) => {
      console.error('GUIDE3D_BOOT_FAIL', err);
      document.body.style.background = '#d8eef6';
      emit('guide3d:error', { message: '3D 主岛地图加载失败或网络中断，已为你准备轻量备用导览。' });
    });
  }
}
