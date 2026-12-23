import * as THREE from 'three';

// 不吱岛 · 合理动态：水、树、星象仪、船、鸟、旗
// 所有运动按时间推进；主线程负责 clamp dt 与后台恢复。

const WATERFALL_VERT = `varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const WATERFALL_FRAG = `
uniform float uTime;
varying vec3 vWorld;
void main(){
  float n = sin(vWorld.x * 2.1 + vWorld.z * 1.3) * 0.10;
  float f = fract(vWorld.y * 0.62 - uTime * 2.4 + n);
  float f2 = fract(vWorld.y * 1.15 - uTime * 3.8 + n * 1.7 + 0.33);
  float stripe = smoothstep(0.0, 0.20, f) * smoothstep(1.0, 0.62, f);
  float stripe2 = smoothstep(0.0, 0.16, f2) * smoothstep(1.0, 0.58, f2);
  float edge = smoothstep(0.0, 0.26, 0.5 - abs(f - 0.5));
  vec3 col = mix(vec3(0.34, 0.72, 0.84), vec3(0.80, 0.96, 0.98), max(stripe, stripe2));
  float alpha = 0.22 + stripe * 0.34 + stripe2 * 0.18 + edge * 0.08;
  gl_FragColor = vec4(col, alpha);
}`;

const STREAM_FRAG = `
uniform float uTime;
varying vec3 vWorld;
void main(){
  float f = fract((vWorld.x + vWorld.z) * 0.22 - uTime * 0.72 + sin(vWorld.x * 0.8) * 0.12);
  float stripe = smoothstep(0.0, 0.25, f) * smoothstep(1.0, 0.65, f);
  vec3 col = mix(vec3(0.28, 0.62, 0.70), vec3(0.62, 0.88, 0.88), stripe);
  gl_FragColor = vec4(col, 0.24 + stripe * 0.24);
}`;

const COMMON_VERT = `varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

function makeWaterMaterial(fragment, uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: WATERFALL_VERT,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

function makeBoat({ sailing = false } = {}) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#efe7d4', roughness: 0.8 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#7eaaa4', roughness: 0.7 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#9b704a', roughness: 0.9 });
  const sailMat = new THREE.MeshStandardMaterial({ color: '#f8f2e2', roughness: 0.9, side: THREE.DoubleSide });

  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.30, 2.8, 7), hullMat);
  hull.rotation.x = Math.PI / 2;
  hull.position.y = 0.24;
  hull.scale.set(1, 1, 0.72);
  g.add(hull);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.12, 2.25), woodMat);
  deck.position.y = 0.48;
  g.add(deck);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.55, 0.78), hullMat);
  cabin.position.set(0, 0.78, -0.55);
  g.add(cabin);
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.12, 0.9), trimMat);
  cabinRoof.position.set(0, 1.08, -0.55);
  g.add(cabinRoof);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.2, 5), woodMat);
  mast.position.set(0, 1.55, 0.25);
  g.add(mast);

  const sailGeo = new THREE.BufferGeometry();
  sailGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0.15, 0, 0, 2.45, 0, 0, 0.15, 0.95,
  ], 3));
  sailGeo.computeVertexNormals();
  const sail = new THREE.Mesh(sailGeo, sailMat);
  sail.position.set(0.02, 0.55, 0.22);
  g.add(sail);

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function makeBird() {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: '#f2f5ef', side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.55, 5), mat);
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, 0.85, 0, 0.18, 0.15, 0, 0.38,
  ], 3));
  wingGeo.computeVertexNormals();
  const left = new THREE.Mesh(wingGeo, mat);
  const right = new THREE.Mesh(wingGeo, mat);
  right.scale.x = -1;
  left.position.x = -0.03;
  right.position.x = 0.03;
  g.add(left, right);
  g.userData.left = left;
  g.userData.right = right;
  return g;
}

function makeFlag(color = '#e8b4b8') {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 3.2, 5),
    new THREE.MeshStandardMaterial({ color: '#8d6a48', roughness: 0.9 }),
  );
  pole.position.y = 1.6;
  g.add(pole);
  const geo = new THREE.PlaneGeometry(1.5, 0.8, 8, 4);
  geo.translate(0.75, 0, 0);
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 0.9, side: THREE.DoubleSide,
  });
  const cloth = new THREE.Mesh(geo, mat);
  cloth.position.set(0, 2.6, 0);
  g.add(cloth);
  g.userData.cloth = cloth;
  g.userData.base = geo.attributes.position.array.slice();
  g.userData.geo = geo;
  return g;
}

function makeMistTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.45, 'rgba(235,255,255,0.45)');
  g.addColorStop(1, 'rgba(235,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDynamics({ scene, camera, model, layoutData }) {
  model.updateMatrixWorld(true);
  const timeUniforms = [];
  const boats = [];
  const birds = [];
  const flags = [];
  const rings = [];

  // 瀑布 / 溪流：按对象名替换为流动 shader
  model.traverse((o) => {
    if (!o.isMesh) return;
    const isFall = o.name.startsWith('waterfall_');
    const isStream = o.name.startsWith('stream_');
    if (!isFall && !isStream) return;
    if (isStream && o.geometry) {
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      const maxSpan = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
      if (maxSpan > 4.0) return; // 02 潮汐水道保持静态水面
    }
    const uniforms = { uTime: { value: 0 } };
    timeUniforms.push(uniforms);
    o.material = makeWaterMaterial(isFall ? WATERFALL_FRAG : STREAM_FRAG, uniforms);
    o.castShadow = false;
    o.receiveShadow = false;
  });

  // 叶片风摆
  const swayUniforms = [];
  const swayMaterials = new Set();
  model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mat = o.material;
    if (!mat.name || !(mat.name.includes('leaf') || mat.name.includes('flower'))) return;
    if (swayMaterials.has(mat)) return;
    swayMaterials.add(mat);
    const uniforms = { uTime: { value: 0 } };
    swayUniforms.push(uniforms);
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swayAmt = smoothstep(0.0, 7.0, position.y) * 0.115;
        transformed.x += sin(uTime * 1.15 + position.x * 0.33 + position.z * 0.21) * swayAmt;
        transformed.z += cos(uTime * 0.93 + position.z * 0.27) * swayAmt * 0.65;`,
      );
    };
    mat.needsUpdate = true;
  });

  // 星象仪环
  for (const name of ['astro_ring_1', 'astro_ring_2', 'astro_ring_3']) {
    const obj = model.getObjectByName(name);
    if (obj) {
      rings.push({
        obj,
        base: obj.rotation.clone(),
        axis: name.endsWith('1') ? 'x' : (name.endsWith('2') ? 'y' : 'z'),
        speed: name.endsWith('1') ? 0.22 : (name.endsWith('2') ? -0.30 : 0.16),
      });
    }
  }

  // 停泊船 + 航行船
  const dockBoats = [];
  for (const item of layoutData.islands) {
    for (const d of item.docks || []) {
      if (d.boat === false) continue;
      if (dockBoats.length >= 4) break;
      const boat = makeBoat();
      const rot = (d.rotation || 0) * Math.PI / 180;
      const out = d.size[1] * 0.5 + 3.0;
      boat.position.set(
        d.position[0] + Math.sin(rot) * out,
        0.10,
        d.position[2] + Math.cos(rot) * out,
      );
      boat.rotation.y = rot;
      boat.userData.phase = Math.random() * Math.PI * 2;
      boat.userData.baseY = 0.10;
      boat.userData.moored = true;
      scene.add(boat);
      boats.push(boat);
      dockBoats.push(boat);
    }
  }

  // 一艘沿外海航行的船
  const sailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-120, 0.15, 95),
    new THREE.Vector3(-10, 0.15, 135),
    new THREE.Vector3(105, 0.15, 95),
    new THREE.Vector3(155, 0.15, 0),
    new THREE.Vector3(110, 0.15, -110),
    new THREE.Vector3(0, 0.15, -150),
    new THREE.Vector3(-120, 0.15, -95),
    new THREE.Vector3(-165, 0.15, 0),
  ], true, 'catmullrom', 0.5);
  const sailer = makeBoat({ sailing: true });
  sailer.userData.sailing = true;
  sailer.userData.curveT = 0.12;
  scene.add(sailer);
  boats.push(sailer);

  // 海鸟
  const birdOrbits = [
    { cx: -20, cz: -30, rx: 90, rz: 55, h: 48, phase: 0.0, speed: 0.10 },
    { cx: 65, cz: 10, rx: 55, rz: 70, h: 55, phase: 1.4, speed: 0.13 },
    { cx: -70, cz: 30, rx: 50, rz: 60, h: 52, phase: 2.2, speed: 0.11 },
    { cx: 15, cz: -100, rx: 70, rz: 35, h: 58, phase: 3.1, speed: 0.09 },
    { cx: 110, cz: -55, rx: 45, rz: 45, h: 46, phase: 4.2, speed: 0.12 },
    { cx: -110, cz: -30, rx: 38, rz: 42, h: 50, phase: 5.1, speed: 0.14 },
    { cx: 0, cz: 80, rx: 80, rz: 40, h: 51, phase: 5.8, speed: 0.08 },
  ];
  for (const o of birdOrbits) {
    const bird = makeBird();
    bird.userData.orbit = o;
    scene.add(bird);
    birds.push(bird);
  }

  // 旗帜
  const flagSpecs = [
    [2, 3.2, 46, 0.4, '#e8b4b8'],
    [-2, 3.2, 46, 0.4, '#f2e6d0'],
    [-10, 7.0, -44, -0.3, '#e8b4b8'],
    [0, 7.5, 25, 0.2, '#a9d8d3'],
    [86, 4.0, 82, 0.7, '#f2e6d0'],
    [-3, 16.0, -83, -0.4, '#e8b4b8'],
  ];
  for (const [x, y, z, rotY, color] of flagSpecs) {
    const f = makeFlag(color);
    f.position.set(x, y, z);
    f.rotation.y = rotY;
    scene.add(f);
    flags.push(f);
  }

  // 瀑布落水水雾
  const mists = [];
  const mistNames = new Set();
  const foams = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material && o.material.name === 'foam') {
      o.material.transparent = true;
      o.material.opacity = 0.82;
      o.material.depthWrite = false;
      foams.push({
        mat: o.material,
        base: o.material.opacity,
        phase: foams.length * 1.37,
      });
    }
  });
  model.traverse((o) => {
    if (!o.isMesh || !o.name.startsWith('waterfall_')) return;
    const key = o.name.replace(/_\d+$/, '');
    if (mistNames.has(key)) return;
    mistNames.add(key);
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    const center = new THREE.Vector3(
      (bb.min.x + bb.max.x) * 0.5,
      bb.min.y,
      (bb.min.z + bb.max.z) * 0.5,
    );
    o.localToWorld(center);
    const count = 48;
    const pos = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.3;
      pos[i * 3] = center.x + Math.cos(a) * r;
      pos[i * 3 + 1] = center.y + Math.random() * 1.2;
      pos[i * 3 + 2] = center.z + Math.sin(a) * r;
      phases[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: '#e8fbff', size: 1.45, sizeAttenuation: true,
      map: makeMistTexture(), transparent: true, opacity: 0.34,
      depthWrite: false, alphaTest: 0.01,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    mists.push({ pts, base: center.clone(), phases });
  });

  let simTime = 0;
  let lowQuality = false;

  function setLowQuality(v) {
    lowQuality = !!v;
    birds.forEach((b, i) => { b.visible = !lowQuality || i < 3; });
    flags.forEach((f, i) => { f.visible = !lowQuality || i < 3; });
  }

  function update(time, dt) {
    simTime = time;
    for (const u of timeUniforms) u.uTime.value = simTime;
    for (const u of swayUniforms) u.uTime.value = simTime;

    for (const r of rings) {
      const a = simTime * r.speed;
      r.obj.rotation.set(r.base.x, r.base.y, r.base.z);
      if (r.axis === 'x') r.obj.rotation.x += a;
      else if (r.axis === 'y') r.obj.rotation.y += a;
      else r.obj.rotation.z += a;
    }

    for (const boat of boats) {
      if (boat.userData.sailing) {
        boat.userData.curveT = (boat.userData.curveT + dt * 0.0035) % 1;
        const p = sailCurve.getPointAt(boat.userData.curveT);
        const tan = sailCurve.getTangentAt(boat.userData.curveT);
        boat.position.set(p.x, 0.12 + Math.sin(simTime * 0.55) * 0.05, p.z);
        boat.rotation.y = Math.atan2(tan.x, tan.z);
        boat.rotation.z = Math.sin(simTime * 0.6) * 0.035;
      } else {
        boat.position.y = boat.userData.baseY + Math.sin(simTime * 0.9 + boat.userData.phase) * 0.055;
        boat.rotation.z = Math.sin(simTime * 0.7 + boat.userData.phase) * 0.025;
        boat.rotation.x = Math.cos(simTime * 0.5 + boat.userData.phase) * 0.02;
      }
    }

    for (const bird of birds) {
      const o = bird.userData.orbit;
      const a = simTime * o.speed + o.phase;
      const x = o.cx + Math.cos(a) * o.rx;
      const z = o.cz + Math.sin(a) * o.rz;
      const tx = -Math.sin(a) * o.rx;
      const tz = Math.cos(a) * o.rz;
      bird.position.set(x, o.h + Math.sin(simTime * 0.8 + o.phase) * 1.2, z);
      bird.rotation.y = Math.atan2(tx, tz);
      const flap = Math.sin(simTime * 7.5 + o.phase) * 0.55;
      bird.userData.left.rotation.z = flap;
      bird.userData.right.rotation.z = -flap;
    }

    for (const f of flags) {
      const geo = f.userData.geo;
      const arr = geo.attributes.position.array;
      const base = f.userData.base;
      for (let i = 0; i < arr.length; i += 3) {
        const x = base[i];
        const y = base[i + 1];
        arr[i + 2] = Math.sin(x * 2.2 + simTime * 2.0 + y) * 0.10 * (x / 1.5);
      }
      geo.attributes.position.needsUpdate = true;
    }

    for (const f of foams) {
      f.mat.opacity = f.base + Math.sin(simTime * 1.35 + f.phase) * 0.12;
    }

    for (const m of mists) {
      const arr = m.pts.geometry.attributes.position.array;
      for (let i = 0; i < m.phases.length; i++) {
        const t = (m.phases[i] + simTime * 0.34) % 1;
        const a = m.phases[i] * Math.PI * 2;
        arr[i * 3] = m.base.x + Math.cos(a) * (0.3 + t * 2.2);
        arr[i * 3 + 1] = m.base.y + t * 2.8;
        arr[i * 3 + 2] = m.base.z + Math.sin(a) * (0.3 + t * 2.2);
      }
      m.pts.material.opacity = 0.52 + Math.sin(simTime * 1.8) * 0.06;
      m.pts.geometry.attributes.position.needsUpdate = true;
    }
  }

  return {
    update,
    setLowQuality,
    getState: () => ({
      simTime,
      boats: boats.length,
      birds: birds.length,
      flags: flags.length,
      rings: rings.length,
      lowQuality,
    }),
  };
}
