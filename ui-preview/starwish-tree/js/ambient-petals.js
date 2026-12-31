/**
 * 不吱岛 · 星愿之树 — 冬日花瓣飘落与微风花影动效 (BuzhiPetals)
 *
 * 功能：
 * - 粉白色/霜白色樱花花瓣从树冠自然飘落，带柔和风向摆动与 3D 翻转感
 * - 轻盈微小的冬日霜尘微光点缀（低透明度、不遮挡主体）
 * - 支持在挂愿签或烟花绽放时触发一阵柔和的「花瓣雨」微风波动
 * - 尊重页面可见性（后台自动暂停 RAF），手机端自动控制数量不卡顿
 */
(function (global) {
  'use strict';

  const PETAL_COLORS = [
    [255, 226, 237], // 浅樱粉
    [255, 244, 248], // 霜粉白
    [252, 210, 226], // 柔樱粉
    [238, 247, 255], // 冰川白
  ];

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function createStarwishPetals(canvas, userOptions = {}) {
    if (!canvas) throw new Error('createStarwishPetals: canvas is required');
    const ctx = canvas.getContext('2d');

    const opts = Object.assign(
      {
        enabled: true,
        isNight: true,
        petalCountMobile: 26,
        petalCountDesktop: 40,
        moteCount: 16,
      },
      userOptions
    );

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = null;
    let lastTs = 0;
    let destroyed = false;
    let windPhase = 0;
    let gust = 0;

    const petals = [];
    const motes = [];

    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      dpr = Math.min(global.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function spawnPetal(fromCanopy = true) {
      // 花瓣主要从星愿之树树冠区域（x: 8%-92%, y: 27%-52%）自然飘出
      const x = fromCanopy ? rand(0.08, 0.92) * width : rand(0, 1) * width;
      const y = fromCanopy ? rand(0.27, 0.52) * height : rand(0.18, 0.95) * height;
      const rgb = pick(PETAL_COLORS);
      return {
        x,
        y,
        vx: rand(-12, 16),
        vy: rand(16, 36),
        size: rand(3.2, 6.4),
        rot: rand(0, Math.PI * 2),
        rotSpeed: rand(-1.6, 1.6),
        flipPhase: rand(0, Math.PI * 2),
        flipSpeed: rand(1.4, 3.0),
        swayAmp: rand(10, 24),
        swayFreq: rand(0.7, 1.5),
        swayPhase: rand(0, Math.PI * 2),
        alpha: rand(0.55, 0.92),
        rgb,
        age: fromCanopy ? 0 : rand(0, 3),
        fadeIn: 0.6,
      };
    }

    function spawnMote() {
      return {
        x: rand(0.05, 0.95) * width,
        y: rand(0.22, 0.72) * height,
        vx: rand(-4, 6),
        vy: rand(4, 11),
        r: rand(0.8, 1.8),
        phase: rand(0, Math.PI * 2),
        alpha: rand(0.25, 0.6),
      };
    }

    function initPool() {
      petals.length = 0;
      motes.length = 0;
      const count = width <= 640 ? opts.petalCountMobile : opts.petalCountDesktop;
      for (let i = 0; i < count; i++) {
        petals.push(spawnPetal(false));
      }
      for (let i = 0; i < opts.moteCount; i++) {
        motes.push(spawnMote());
      }
    }

    function drawPetal(p) {
      const fadeInAlpha = Math.min(1, p.age / p.fadeIn);
      // 飘落到海面下方时渐隐
      const bottomFade = p.y > height * 0.84 ? Math.max(0, 1 - (p.y - height * 0.84) / (height * 0.14)) : 1;
      const a = p.alpha * fadeInAlpha * bottomFade * (opts.isNight ? 0.92 : 0.85);
      if (a <= 0.01) return;

      const flip = 0.35 + 0.65 * Math.abs(Math.cos(p.flipPhase));
      const [r, g, b] = p.rgb;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(1, flip);

      // 绘制轻柔的樱花单瓣水滴/心形缺口轮廓
      const s = p.size;
      ctx.fillStyle = `rgba(${r},${g},${b},${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.9);
      ctx.bezierCurveTo(s * 0.85, -s * 0.55, s * 0.82, s * 0.55, 0, s * 0.95);
      ctx.bezierCurveTo(-s * 0.82, s * 0.55, -s * 0.85, -s * 0.55, 0, -s * 0.9);
      ctx.closePath();
      ctx.fill();

      // 花瓣中心极淡的高光质感
      ctx.fillStyle = `rgba(255,255,255,${(a * 0.35).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.1, s * 0.25, s * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function burstPetals(extra = 10) {
      if (!opts.enabled || destroyed) return;
      gust = Math.min(36, gust + 18);
      for (let i = 0; i < extra; i++) {
        if (petals.length < 75) {
          const p = spawnPetal(true);
          p.vx += rand(12, 32);
          p.vy += rand(6, 18);
          petals.push(p);
        }
      }
    }

    function step(ts) {
      if (destroyed) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      ctx.clearRect(0, 0, width, height);

      if (opts.enabled) {
        windPhase += dt * 0.7;
        gust *= Math.exp(-1.6 * dt);
        const breeze = Math.sin(windPhase) * 14 + gust;

        // 1. 飘落花瓣
        const baseTarget = width <= 640 ? opts.petalCountMobile : opts.petalCountDesktop;
        for (let i = petals.length - 1; i >= 0; i--) {
          const p = petals[i];
          p.age += dt;
          p.rot += p.rotSpeed * dt;
          p.flipPhase += p.flipSpeed * dt;
          const sway = Math.sin(p.age * p.swayFreq + p.swayPhase) * p.swayAmp;
          p.x += (p.vx + breeze + sway * 0.45) * dt;
          p.y += p.vy * dt;

          drawPetal(p);

          if (p.y > height * 0.98 || p.x < -20 || p.x > width + 20) {
            if (petals.length > baseTarget) {
              petals.splice(i, 1);
            } else {
              petals[i] = spawnPetal(true);
            }
          }
        }

        // 2. 极轻的冬日霜尘微光
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          m.phase += dt * 1.6;
          m.x += (m.vx + breeze * 0.25) * dt;
          m.y += m.vy * dt;
          if (m.y > height * 0.76 || m.x < 0 || m.x > width) {
            motes[i] = spawnMote();
            motes[i].y = rand(0.20, 0.36) * height;
          }
          const tw = 0.45 + 0.55 * Math.sin(m.phase);
          const ma = m.alpha * tw * (opts.isNight ? 0.85 : 0.45);
          ctx.fillStyle = `rgba(236, 246, 255, ${ma.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = global.requestAnimationFrame(step);
    }

    function start() {
      if (destroyed || rafId !== null) return;
      resize();
      if (petals.length === 0) initPool();
      lastTs = 0;
      rafId = global.requestAnimationFrame(step);
    }

    function stop() {
      if (rafId !== null) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function onVisibilityChange() {
      if (document.hidden) stop();
      else if (opts.enabled && !destroyed) start();
    }

    global.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (opts.enabled) start();

    return {
      burstPetals,
      resize,
      setEnabled(flag) {
        opts.enabled = Boolean(flag);
        if (!opts.enabled) {
          ctx.clearRect(0, 0, width, height);
          stop();
        } else {
          start();
        }
      },
      setNightMode(flag) {
        opts.isNight = Boolean(flag);
      },
      destroy() {
        destroyed = true;
        stop();
        global.removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', onVisibilityChange);
      },
    };
  }

  global.BuzhiPetals = { createStarwishPetals };
})(typeof window !== 'undefined' ? window : globalThis);
