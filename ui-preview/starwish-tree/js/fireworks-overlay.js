/**
 * 不吱岛 · 星愿之树 — 跨年烟花动态叠层模块 (BuzhiFireworks)
 *
 * 设计约束：
 * - 严格贴合不吱岛冬日低饱和童话配色（香槟金、暖樱粉、冰川蓝、珍珠白、少量暖绯红）
 * - 自动轮放避开顶部导航与树冠正中，聚焦于灯塔、蓝顶城堡及树冠两侧夜空
 * - 底部海面同步渲染柔和水平波纹色光倒影
 * - 支持点击夜空互动放烟花、许愿成功庆祝烟花、跨年零点齐放高潮
 * - 尊重 prefers-reduced-motion 与页面可见性（后台自动暂停 RAF），手机端自动限流粒子数
 * - 音效默认关闭，使用 Web Audio API 轻量合成，仅在用户主动开启后播放
 */
(function (global) {
  'use strict';

  const PALETTES = [
    // 香槟金（主色）
    ['#FFF6DC', '#FFE29A', '#F5C46B'],
    // 暖樱粉
    ['#FFF0F5', '#FFC7DC', '#F39AB8'],
    // 冰川蓝
    ['#EEF9FF', '#BBE4FF', '#7BC4F8'],
    // 珍珠金白
    ['#FFFFFF', '#FFF4DA', '#E4ECF8'],
    // 暖绯金（跨年点缀，低饱和不过曝）
    ['#FFEAE6', '#FFB0A3', '#F5D08A'],
  ];

  const STYLES = ['peony', 'willow', 'ring', 'starburst'];

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  class SoundSynth {
    constructor() {
      this.ctx = null;
      this.enabled = false;
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
      if (this.enabled && !this.ctx && (global.AudioContext || global.webkitAudioContext)) {
        const Ctx = global.AudioContext || global.webkitAudioContext;
        this.ctx = new Ctx();
      }
      if (this.enabled && this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    playLaunch(scale = 1) {
      if (!this.enabled || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        // 1. 升空哨音（轻快“咻——”）
        const osc = this.ctx.createOscillator();
        const oscGain = this.ctx.createGain();
        osc.type = 'sine';
        const f0 = 320 + Math.random() * 110;
        const f1 = 920 + Math.random() * 260;
        osc.frequency.setValueAtTime(f0, now);
        osc.frequency.exponentialRampToValueAtTime(f1, now + 0.34);
        oscGain.gain.setValueAtTime(0.001, now);
        oscGain.gain.linearRampToValueAtTime(0.045, now + 0.05);
        oscGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);
        osc.connect(oscGain);
        oscGain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.38);

        // 2. 升空气流嘶嘶声
        const sr = this.ctx.sampleRate;
        const dur = 0.32;
        const buf = this.ctx.createBuffer(1, Math.floor(sr * dur), sr);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < ch.length; i++) {
          ch[i] = (Math.random() * 2 - 1) * Math.sin((i / ch.length) * Math.PI);
        }
        const nSrc = this.ctx.createBufferSource();
        nSrc.buffer = buf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(2200, now);
        hp.Q.setValueAtTime(1.4, now);
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.04 * Math.min(1.3, scale), now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        nSrc.connect(hp);
        hp.connect(nGain);
        nGain.connect(this.ctx.destination);
        nSrc.start(now);
      } catch (_) {}
    }

    playBurst(intensity = 1) {
      if (!this.enabled || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const level = Math.max(0.45, Math.min(1.8, intensity));
        const sr = this.ctx.sampleRate;

        // 1. 低频浑厚“嘭”声（大烟花更沉稳有力）
        const thump = this.ctx.createOscillator();
        const thumpGain = this.ctx.createGain();
        thump.type = 'triangle';
        thump.frequency.setValueAtTime(125 + Math.random() * 25, now);
        thump.frequency.exponentialRampToValueAtTime(34, now + 0.28 + 0.08 * level);
        thumpGain.gain.setValueAtTime(0.001, now);
        thumpGain.gain.linearRampToValueAtTime(0.28 * Math.min(1.35, level), now + 0.012);
        thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34 + 0.1 * level);
        thump.connect(thumpGain);
        thumpGain.connect(this.ctx.destination);
        thump.start(now);
        thump.stop(now + 0.48 + 0.1 * level);

        // 2. 绽放轰鸣与空气扩散声
        const duration = 0.55 + 0.32 * level;
        const len = Math.floor(sr * duration);
        const buffer = this.ctx.createBuffer(1, len, sr);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.pow(1 - i / len, 2.0);
          data[i] = (Math.random() * 2 - 1) * env;
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1800 + 600 * level, now);
        lp.frequency.exponentialRampToValueAtTime(260, now + duration);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.24 * Math.min(1.35, level), now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        src.connect(lp);
        lp.connect(gain);
        gain.connect(this.ctx.destination);
        src.start(now);

        // 3. 尾韵细碎“噼里啪啦”星火声
        const crackles = level > 1.2 ? 6 : level > 0.8 ? 4 : 2;
        for (let c = 0; c < crackles; c++) {
          const t0 = now + 0.14 + Math.random() * (0.45 * level);
          const cLen = Math.floor(sr * 0.045);
          const cBuf = this.ctx.createBuffer(1, cLen, sr);
          const cData = cBuf.getChannelData(0);
          for (let j = 0; j < cLen; j++) {
            cData[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / cLen, 3.2);
          }
          const cSrc = this.ctx.createBufferSource();
          cSrc.buffer = cBuf;
          const cBp = this.ctx.createBiquadFilter();
          cBp.type = 'highpass';
          cBp.frequency.setValueAtTime(2400 + Math.random() * 1800, t0);
          const cGain = this.ctx.createGain();
          cGain.gain.setValueAtTime(0.09 * Math.min(1.2, level), t0);
          cGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.045);
          cSrc.connect(cBp);
          cBp.connect(cGain);
          cGain.connect(this.ctx.destination);
          cSrc.start(t0);
        }
      } catch (_) {}
    }
  }

  function createStarwishFireworks(canvas, userOptions = {}) {
    if (!canvas) throw new Error('createStarwishFireworks: canvas is required');
    const ctx = canvas.getContext('2d');
    const sound = new SoundSynth();

    const reducedMotionQuery =
      typeof global.matchMedia === 'function'
        ? global.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const opts = Object.assign(
      {
        waterLineRatio: 0.68, // 海面起始高度比例（9:16 手机版底部约 30% 为海面）
        autoShow: true,
        enabled: true,
        isNight: true,
        respectReducedMotion: true,
        autoIntervalMs: [700, 1400],
        maxParticlesMobile: 540,
        maxParticlesDesktop: 900,
        onBurst: null,
      },
      userOptions
    );

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = null;
    let lastTs = 0;
    let nextAutoAt = 0;
    let finaleUntil = 0;
    let nextFinaleShotAt = 0;
    let destroyed = false;

    const rockets = [];
    const particles = [];
    const flashes = []; // 夜空绽放时的柔和环境光晕 & 海面色光倒影

    function isReducedMotion() {
      if (!opts.respectReducedMotion) return false;
      return Boolean(reducedMotionQuery && reducedMotionQuery.matches);
    }

    function maxParticles() {
      return width <= 640 ? opts.maxParticlesMobile : opts.maxParticlesDesktop;
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      dpr = Math.min(global.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // 选择适合不吱岛构图的夜空落点（避开顶部 13% 导航和树干正中）
    function pickSkyTarget() {
      const zones = [
        { x: [0.12, 0.34], y: [0.15, 0.34] }, // 左侧灯塔上方夜空
        { x: [0.66, 0.88], y: [0.15, 0.34] }, // 右侧蓝顶城堡上方夜空
        { x: [0.34, 0.66], y: [0.14, 0.25] }, // 树冠正上方留白夜空
      ];
      const z = pick(zones);
      return {
        x: rand(z.x[0], z.x[1]) * width,
        y: rand(z.y[0], z.y[1]) * height,
      };
    }

    // 大/中/小三档烟花尺寸，营造远近错落的热闹层次
    function pickSizeTier(mode = 'normal') {
      const r = Math.random();
      if (mode === 'finale') {
        if (r < 0.34) return { tier: 'small', scale: rand(0.42, 0.64) };
        if (r < 0.66) return { tier: 'medium', scale: rand(0.92, 1.22) };
        return { tier: 'large', scale: rand(1.48, 1.82) };
      }
      if (r < 0.42) return { tier: 'small', scale: rand(0.42, 0.64) };
      if (r < 0.78) return { tier: 'medium', scale: rand(0.88, 1.18) };
      return { tier: 'large', scale: rand(1.42, 1.74) };
    }

    function launchAtPixel(targetX, targetY, custom = {}) {
      if (!opts.enabled || destroyed) return;
      const palette = custom.palette || pick(PALETTES);
      const picked = typeof custom.scale === 'number'
        ? { tier: custom.scale < 0.72 ? 'small' : custom.scale > 1.3 ? 'large' : 'medium', scale: custom.scale }
        : pickSizeTier(custom.mode || 'normal');
      const style = custom.style || (picked.tier === 'large' ? pick(['willow', 'peony', 'ring']) : pick(STYLES));
      const clampedY = Math.min(targetY, height * (opts.waterLineRatio - 0.14));
      const startX = targetX + rand(-width * 0.06, width * 0.06);
      const startY = height * (opts.waterLineRatio - 0.02);
      const travelSec = picked.tier === 'small' ? rand(0.42, 0.62) : picked.tier === 'large' ? rand(0.68, 0.92) : rand(0.55, 0.78);

      rockets.push({
        x: startX,
        y: startY,
        startX,
        startY,
        targetX,
        targetY: clampedY,
        t: 0,
        duration: travelSec,
        palette,
        style,
        tier: picked.tier,
        scale: picked.scale,
        trail: [],
      });
      sound.playLaunch();
    }

    function launch(xRatio, yRatio, custom = {}) {
      const tx =
        typeof xRatio === 'number'
          ? Math.max(0.06, Math.min(0.94, xRatio)) * width
          : pickSkyTarget().x;
      const ty =
        typeof yRatio === 'number'
          ? Math.max(0.11, Math.min(opts.waterLineRatio - 0.14, yRatio)) * height
          : pickSkyTarget().y;
      launchAtPixel(tx, ty, custom);
    }

    function launchWishCelebration() {
      // 挂签成功：一朵大的香槟金星芒 + 两朵轻巧的樱粉/冰蓝小烟花伴飞
      launch(rand(0.24, 0.36), rand(0.18, 0.25), {
        palette: PALETTES[0],
        style: 'starburst',
        scale: 1.38,
      });
      setTimeout(() => {
        if (!destroyed && opts.enabled) {
          launch(rand(0.66, 0.78), rand(0.19, 0.28), {
            palette: PALETTES[1],
            style: 'peony',
            scale: 0.56,
          });
        }
      }, 190);
      setTimeout(() => {
        if (!destroyed && opts.enabled) {
          launch(rand(0.58, 0.70), rand(0.14, 0.21), {
            palette: PALETTES[2],
            style: 'ring',
            scale: 0.52,
          });
        }
      }, 360);
    }

    function explode(rocket) {
      const { targetX: x, targetY: y, palette, style, scale, tier } = rocket;
      const budget = Math.max(22, maxParticles() - particles.length);
      const baseCount = width <= 640 ? 58 : 84;
      const count = Math.min(budget, Math.max(22, Math.round(baseCount * Math.pow(scale, 0.95))));
      // 结合阻尼后的实际展开半径：小烟花约 45-65px、中烟花约 85-115px、大烟花约 135-175px
      const baseSpeed = Math.min(width, height) * (width <= 640 ? 0.58 : 0.46) * scale;
      const visualRadius = baseSpeed / 2.25;
      const lifeScale = tier === 'small' ? 0.78 : tier === 'large' ? 1.32 : 1.04;
      const sizeScale = tier === 'small' ? 0.85 : tier === 'large' ? 1.28 : 1.06;

      flashes.push({
        x,
        y,
        rgb: hexToRgb(palette[1]),
        alpha: (opts.isNight ? 0.42 : 0.22) * (tier === 'small' ? 0.72 : tier === 'large' ? 1.3 : 1.0),
        radius: visualRadius * 1.42,
        age: 0,
        life: 0.92 * lifeScale,
      });

      sound.playBurst(scale);
      if (typeof opts.onBurst === 'function') {
        try {
          opts.onBurst({ x: x / width, y: y / height, style, tier, scale });
        } catch (_) {}
      }

      for (let i = 0; i < count; i++) {
        let angle;
        let speed;
        let gravity = 58;
        let drag = 0.962;
        let life = rand(1.1, 1.7) * lifeScale;
        let size = rand(1.5, 2.75) * sizeScale;
        let twinkle = Math.random() < 0.52;

        if (style === 'ring') {
          angle = (i / count) * Math.PI * 2 + rand(-0.035, 0.035);
          const inner = i % 3 === 0;
          speed = baseSpeed * (inner ? rand(0.54, 0.66) : rand(0.96, 1.08));
          gravity = 42;
          drag = 0.958;
        } else if (style === 'willow') {
          angle = rand(0, Math.PI * 2);
          speed = baseSpeed * rand(0.38, 1.08);
          gravity = 88;
          drag = 0.97;
          life = rand(1.55, 2.3) * lifeScale;
          size = rand(1.35, 2.45) * sizeScale;
          twinkle = true;
        } else if (style === 'starburst') {
          const arms = 6;
          const armIndex = i % arms;
          const baseAngle = (armIndex / arms) * Math.PI * 2 - Math.PI / 2;
          angle = baseAngle + rand(-0.13, 0.13);
          speed = baseSpeed * rand(0.34, 1.15);
          gravity = 48;
          drag = 0.96;
        } else {
          // peony
          angle = rand(0, Math.PI * 2);
          speed = baseSpeed * Math.sqrt(Math.random()) * rand(0.65, 1.16);
        }

        const color = pick(palette);
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          gravity,
          drag,
          age: 0,
          life,
          size,
          rgb: hexToRgb(color),
          twinkle,
          phase: rand(0, Math.PI * 2),
          trail: [],
        });
      }
    }

    function triggerFinale(durationMs = 11000) {
      if (!opts.enabled || destroyed) return;
      const now = performance.now();
      finaleUntil = Math.max(finaleUntil, now + durationMs);
      nextFinaleShotAt = now + 520;
      // 开场大小错落齐放：两朵灵动小烟花铺垫 + 中央与两侧盛大烟花齐绽
      launch(0.18, 0.28, { palette: PALETTES[2], style: 'peony', scale: 0.52 });
      launch(0.82, 0.27, { palette: PALETTES[1], style: 'peony', scale: 0.54 });
      setTimeout(() => launch(0.28, 0.21, { palette: PALETTES[0], style: 'willow', scale: 1.55 }), 160);
      setTimeout(() => launch(0.72, 0.20, { palette: PALETTES[1], style: 'peony', scale: 1.52 }), 280);
      setTimeout(() => launch(0.50, 0.16, { palette: PALETTES[0], style: 'ring', scale: 1.72 }), 420);
    }

    function step(ts) {
      if (destroyed) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      ctx.clearRect(0, 0, width, height);

      if (opts.enabled && !isReducedMotion()) {
        // 跨年齐放高潮调度（大小错落连发）
        if (ts < finaleUntil && ts >= nextFinaleShotAt) {
          const target = pickSkyTarget();
          const picked = pickSizeTier('finale');
          launchAtPixel(target.x, target.y, { scale: picked.scale });
          // 小烟花有概率带一朵伴随小火花，更显热闹
          if (picked.tier === 'small' && Math.random() < 0.6) {
            const twin = pickSkyTarget();
            launchAtPixel(twin.x, twin.y, { scale: rand(0.4, 0.58) });
          }
          nextFinaleShotAt = ts + (picked.tier === 'large' ? rand(460, 720) : rand(260, 480));
        } else if (opts.autoShow) {
          if (nextAutoAt === 0) {
            nextAutoAt = ts + rand(750, 1150);
          } else if (ts >= nextAutoAt) {
            const target = pickSkyTarget();
            const picked = pickSizeTier('normal');
            launchAtPixel(target.x, target.y, { scale: picked.scale });

            // 自然轮放的错落波次：大烟花常配一朵小烟花呼应，小烟花常成双/三连点缀
            if (picked.tier === 'large' && Math.random() < 0.65) {
              setTimeout(() => {
                if (!destroyed && opts.enabled && opts.autoShow) {
                  const companion = pickSkyTarget();
                  launchAtPixel(companion.x, companion.y, { scale: rand(0.42, 0.62) });
                }
              }, rand(220, 420));
            } else if (picked.tier === 'small' && Math.random() < 0.72) {
              const extra = Math.random() < 0.4 ? 2 : 1;
              for (let k = 1; k <= extra; k++) {
                setTimeout(() => {
                  if (!destroyed && opts.enabled && opts.autoShow) {
                    const twin = pickSkyTarget();
                    launchAtPixel(twin.x, twin.y, { scale: rand(0.4, 0.64) });
                  }
                }, k * rand(180, 300));
              }
            }
            nextAutoAt = ts + rand(opts.autoIntervalMs[0], opts.autoIntervalMs[1]);
          }
        }
      }

      const waterY = height * opts.waterLineRatio;
      const nightBoost = opts.isNight ? 1.0 : 0.62;

      // 1. 绘制环境柔光 & 海面倒影
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.age += dt;
        if (f.age >= f.life) {
          flashes.splice(i, 1);
          continue;
        }
        const p = 1 - f.age / f.life;
        const a = f.alpha * p * p * nightBoost;
        const [r, g, b] = f.rgb;

        // 天空柔光晕
        const skyGrad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
        skyGrad.addColorStop(0, `rgba(${r},${g},${b},${(a * 0.85).toFixed(3)})`);
        skyGrad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = skyGrad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fill();

        // 底部海面波纹色光倒影
        const reflY = waterY + (waterY - f.y) * 0.42;
        if (reflY < height) {
          const stripes = 5;
          for (let s = 0; s < stripes; s++) {
            const sy = reflY + (s - 2) * 11 + Math.sin(ts * 0.004 + s) * 2;
            if (sy < waterY + 4 || sy > height) continue;
            const rw = f.radius * (0.55 - Math.abs(s - 2) * 0.08);
            const rh = 3.2;
            const ra = a * (0.52 - Math.abs(s - 2) * 0.09);
            const rg = ctx.createRadialGradient(f.x, sy, 0, f.x, sy, rw);
            rg.addColorStop(0, `rgba(${r},${g},${b},${Math.max(0, ra).toFixed(3)})`);
            rg.addColorStop(1, `rgba(${r},${g},${b},0)`);
            ctx.fillStyle = rg;
            ctx.fillRect(f.x - rw, sy - rh, rw * 2, rh * 2);
          }
        }
      }

      // 2. 更新并绘制升空尾迹
      for (let i = rockets.length - 1; i >= 0; i--) {
        const rk = rockets[i];
        rk.t += dt;
        const progress = Math.min(1, rk.t / rk.duration);
        const eased = 1 - Math.pow(1 - progress, 2.2);
        rk.x = rk.startX + (rk.targetX - rk.startX) * eased;
        rk.y = rk.startY + (rk.targetY - rk.startY) * eased;
        rk.trail.push({ x: rk.x, y: rk.y });
        if (rk.trail.length > 9) rk.trail.shift();

        const [r, g, b] = hexToRgb(rk.palette[0]);
        for (let j = 1; j < rk.trail.length; j++) {
          const prev = rk.trail[j - 1];
          const curr = rk.trail[j];
          const ratio = j / rk.trail.length;
          ctx.strokeStyle = `rgba(${r},${g},${b},${(ratio * 0.65 * nightBoost).toFixed(3)})`;
          ctx.lineWidth = ratio * 2.1;
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(curr.x, curr.y);
          ctx.stroke();
        }

        ctx.fillStyle = `rgba(255,250,235,${(0.9 * nightBoost).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(rk.x, rk.y, 2.0, 0, Math.PI * 2);
        ctx.fill();

        if (progress >= 1) {
          explode(rk);
          rockets.splice(i, 1);
        }
      }

      // 3. 更新并绘制绽放粒子 + 轻量海面倒影星点
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.age += dt;
        if (pt.age >= pt.life) {
          particles.splice(i, 1);
          continue;
        }
        pt.trail.push({ x: pt.x, y: pt.y });
        if (pt.trail.length > 6) pt.trail.shift();

        const dragFactor = Math.pow(pt.drag, dt * 60);
        pt.vx *= dragFactor;
        pt.vy = pt.vy * dragFactor + pt.gravity * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;

        const lifeRatio = 1 - pt.age / pt.life;
        const flicker = pt.twinkle ? 0.65 + 0.35 * Math.sin(pt.age * 18 + pt.phase) : 1;
        const alpha = Math.max(0, lifeRatio * lifeRatio * flicker * nightBoost);
        const [r, g, b] = pt.rgb;

        if (pt.trail.length > 1) {
          ctx.strokeStyle = `rgba(${r},${g},${b},${(alpha * 0.55).toFixed(3)})`;
          ctx.lineWidth = pt.size * 0.85;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pt.trail[0].x, pt.trail[0].y);
          for (let j = 1; j < pt.trail.length; j++) {
            ctx.lineTo(pt.trail[j].x, pt.trail[j].y);
          }
          ctx.stroke();
        }

        ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();

        // 偶尔采样部分粒子在海面绘制柔和倒影亮点
        if (i % 4 === 0 && pt.y < waterY) {
          const ry = waterY + (waterY - pt.y) * 0.42;
          if (ry > waterY + 6 && ry < height - 4) {
            const rx = pt.x + Math.sin(ts * 0.005 + i) * 3;
            ctx.fillStyle = `rgba(${r},${g},${b},${(alpha * 0.24).toFixed(3)})`;
            ctx.fillRect(rx - pt.size * 2.2, ry, pt.size * 4.4, 1.6);
          }
        }
      }

      ctx.restore();
      rafId = global.requestAnimationFrame(step);
    }

    function start() {
      if (destroyed || rafId !== null) return;
      resize();
      lastTs = 0;
      nextAutoAt = 0;
      if (opts.autoShow && !isReducedMotion()) {
        // 打开页面即自然升起一大一小两朵开场烟花，无需干等
        launch(rand(0.20, 0.34), rand(0.18, 0.28), { scale: rand(1.42, 1.68) });
        setTimeout(() => {
          if (!destroyed && opts.enabled && opts.autoShow) {
            launch(rand(0.68, 0.84), rand(0.20, 0.31), { scale: rand(0.46, 0.64) });
          }
        }, 280);
      }
      rafId = global.requestAnimationFrame(step);
    }

    function stop() {
      if (rafId !== null) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function onVisibilityChange() {
      if (document.hidden) {
        stop();
      } else if (opts.enabled && !destroyed) {
        start();
      }
    }

    global.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (opts.enabled) start();

    return {
      launch,
      launchAtPixel,
      launchWishCelebration,
      triggerFinale,
      resize,
      setEnabled(flag) {
        opts.enabled = Boolean(flag);
        if (!opts.enabled) {
          rockets.length = 0;
          particles.length = 0;
          flashes.length = 0;
          ctx.clearRect(0, 0, width, height);
          stop();
        } else {
          start();
        }
      },
      setAutoShow(flag) {
        opts.autoShow = Boolean(flag);
      },
      setNightMode(flag) {
        opts.isNight = Boolean(flag);
      },
      setSoundEnabled(flag) {
        sound.setEnabled(flag);
      },
      destroy() {
        destroyed = true;
        stop();
        global.removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', onVisibilityChange);
      },
    };
  }

  global.BuzhiFireworks = { createStarwishFireworks };
})(typeof window !== 'undefined' ? window : globalThis);
