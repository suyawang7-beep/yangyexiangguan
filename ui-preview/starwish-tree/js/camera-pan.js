/**
 * 不吱岛 · 星愿之树 — 丝滑云台视角控制器 (BuzhiCamera v2)
 *
 * 相比僵硬的线性平移，改用真实云台物理手感：
 * - 速度/加速度/惯性滑行：按下柔和起步，松手自然缓停，转向丝滑不生硬
 * - 弹性边缘缓冲：靠近画布边界自动柔减速，绝不“撞墙”也不露黑边
 * - 轻微 3D 透视倾角 + 增强前景视差（愿签/肥啾），巡游更有立体纵深感
 * - 更大巡游余量（默认 1.38× 缩放）+ 支持 Q/E 或滚轮平滑变焦（1.12×–1.65×）+ 鼠标拖拽平移
 * - 自动在 input / textarea / contentEditable 聚焦时让出按键，不干扰写心愿输入
 */
(function (global) {
  'use strict';

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function isEditableTarget(el) {
    if (!el) return false;
    const tag = el.tagName;
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      el.isContentEditable
    );
  }

  function createStarwishCamera(options = {}) {
    const {
      cameraEl,           // 主场景容器（包裹背景 + 烟花画布）
      parallaxEl = null,  // 前景轻视差容器（包裹愿签 + 肥啾）
      stageEl = null,     // 可选外层舞台（用于滚轮缩放与拖拽平移）
      zoom = 1.18,        // 默认缩放倍率（1.0 为全景，最高 2.5× 保持 1080×1920 清晰度）
      minZoom = 1.0,
      maxZoom = 2.5,
      accel = 4.6,        // 键盘起步加速度
      maxSpeed = 1.45,    // 最大巡游速度
      friction = 5.0,     // 松手后的惯性阻尼
      parallaxFactor = 0.14, // 前景视差强度
      enabled = true,
      onChange = null,
    } = options;

    if (!cameraEl) throw new Error('createStarwishCamera: cameraEl is required');

    let isEnabled = Boolean(enabled);
    let destroyed = false;
    let rafId = null;
    let lastTs = 0;

    // 归一化位置 [-1, 1] 与实时速度
    let x = 0;
    let y = 0;
    let vx = 0;
    let vy = 0;
    let curZoom = clamp(zoom, minZoom, maxZoom);
    let targetZoom = curZoom;

    // 飞向目标点状态（用于一键拉近肥啾/城堡/灯塔/长椅/回正）
    let flyTarget = null;

    const pressed = { w: false, a: false, s: false, d: false, q: false, e: false };

    const KEY_MAP = {
      KeyW: 'w', ArrowUp: 'w',
      KeyS: 's', ArrowDown: 's',
      KeyA: 'a', ArrowLeft: 'a',
      KeyD: 'd', ArrowRight: 'd',
      KeyQ: 'q', Minus: 'q',
      KeyE: 'e', Equal: 'e',
    };

    function notify() {
      if (typeof onChange === 'function') {
        try {
          onChange({ x, y, zoom: curZoom, keys: { ...pressed } });
        } catch (_) {}
      }
    }

    function applyTransform() {
      // 安全最大平移百分比，确保任何缩放下四边绝不露黑边
      const maxShiftPct = curZoom <= 1.0001 ? 0 : ((curZoom - 1) / (2 * curZoom)) * 100;
      const txPct = -x * maxShiftPct;
      const tyPct = -y * maxShiftPct;

      // 使用纯 2D transform（不加 perspective/will-change 强制缓存位图），让浏览器按高分原图实时重采样保持锐利
      cameraEl.style.transform =
        `scale(${curZoom.toFixed(4)}) translate(${txPct.toFixed(3)}%, ${tyPct.toFixed(3)}%)`;

      if (parallaxEl) {
        const pFade = clamp(1 / Math.sqrt(curZoom), 0.35, 1);
        const pxPct = -x * maxShiftPct * parallaxFactor * pFade;
        const pyPct = -y * maxShiftPct * parallaxFactor * pFade;
        parallaxEl.style.transform = `translate(${pxPct.toFixed(3)}%, ${pyPct.toFixed(3)}%)`;
      }
    }

    function step(ts) {
      if (destroyed) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      if (isEnabled) {
        // 1. 缩放（Q/- 缩小，E/+ 拉近，按当前倍率等比平滑缩放）
        const dz = (pressed.e ? 1 : 0) - (pressed.q ? 1 : 0);
        if (dz !== 0) {
          flyTarget = null;
          targetZoom = clamp(targetZoom * Math.exp(dz * 1.15 * dt), minZoom, maxZoom);
        }

        // 2. WASD 输入方向
        let ix = (pressed.d ? 1 : 0) - (pressed.a ? 1 : 0);
        let iy = (pressed.s ? 1 : 0) - (pressed.w ? 1 : 0);
        if (ix !== 0 || iy !== 0) {
          flyTarget = null;
          // 如果当前在 1.0× 全景按 WASD，自动微微拉近到 1.45× 以便自由巡游
          if (targetZoom < 1.35) targetZoom = 1.45;
          if (ix !== 0 && iy !== 0) {
            const inv = 1 / Math.SQRT2;
            ix *= inv;
            iy *= inv;
          }
          // 根据缩放倍率自适应速度：拉得很近时细腻慢移，全景时轻快移动
          const zoomNorm = 1 / Math.max(0.45, Math.pow(curZoom - 0.7, 0.7));
          const edgeSlowX = (ix > 0 && x > 0.78) ? Math.max(0.15, (1 - x) / 0.22)
            : (ix < 0 && x < -0.78) ? Math.max(0.15, (1 + x) / 0.22) : 1;
          const edgeSlowY = (iy > 0 && y > 0.78) ? Math.max(0.15, (1 - y) / 0.22)
            : (iy < 0 && y < -0.78) ? Math.max(0.15, (1 + y) / 0.22) : 1;

          vx += ix * accel * zoomNorm * edgeSlowX * dt;
          vy += iy * accel * zoomNorm * edgeSlowY * dt;
        }

        // 3. 弹簧飞向目标（回正或拉近至指定地标）
        if (flyTarget) {
          const spring = 1 - Math.exp(-6.2 * dt);
          x += (flyTarget.x - x) * spring;
          y += (flyTarget.y - y) * spring;
          vx *= Math.exp(-10 * dt);
          vy *= Math.exp(-10 * dt);
          if (
            Math.abs(flyTarget.x - x) < 0.001 &&
            Math.abs(flyTarget.y - y) < 0.001 &&
            Math.abs(targetZoom - curZoom) < 0.002
          ) {
            x = flyTarget.x;
            y = flyTarget.y;
            vx = 0;
            vy = 0;
            flyTarget = null;
          }
        } else {
          const zoomSpdCap = maxSpeed / Math.max(0.5, Math.pow(curZoom - 0.7, 0.65));
          const spd = Math.hypot(vx, vy);
          if (spd > zoomSpdCap) {
            vx = (vx / spd) * zoomSpdCap;
            vy = (vy / spd) * zoomSpdCap;
          }
          const damp = Math.exp(-friction * dt);
          if (ix === 0) vx *= damp;
          if (iy === 0) vy *= damp;

          x += vx * dt;
          y += vy * dt;

          if (x > 1) { x = 1; vx = Math.min(0, vx * 0.2); }
          if (x < -1) { x = -1; vx = Math.max(0, vx * 0.2); }
          if (y > 1) { y = 1; vy = Math.min(0, vy * 0.2); }
          if (y < -1) { y = -1; vy = Math.max(0, vy * 0.2); }
        }

        // 4. 缩放阻尼插值
        curZoom += (targetZoom - curZoom) * (1 - Math.exp(-8.5 * dt));
      }

      applyTransform();
      notify();

      const hasInput = pressed.w || pressed.a || pressed.s || pressed.d || pressed.q || pressed.e;
      const stillMoving =
        hasInput ||
        Boolean(flyTarget) ||
        Math.hypot(vx, vy) > 0.002 ||
        Math.abs(targetZoom - curZoom) > 0.001;

      if (stillMoving) {
        rafId = global.requestAnimationFrame(step);
      } else {
        rafId = null;
        lastTs = 0;
      }
    }

    function ensureLoop() {
      if (destroyed || rafId !== null) return;
      lastTs = 0;
      rafId = global.requestAnimationFrame(step);
    }

    function setKey(dir, isDown) {
      if (!(dir in pressed)) return;
      if (pressed[dir] === isDown) return;
      pressed[dir] = isDown;
      notify();
      if (isDown && isEnabled) ensureLoop();
    }

    function clearKeys() {
      for (const k of Object.keys(pressed)) pressed[k] = false;
      notify();
    }

    function reset() {
      targetZoom = clamp(zoom, minZoom, maxZoom);
      flyTarget = { x: 0, y: 0 };
      ensureLoop();
    }

    // 飞向场景某一点并拉近特写：nx, ny ∈ [0, 1] 为原图坐标比例，z 为目标缩放倍率（如 3.2）
    function focusOn(nx, ny, z = 2.8) {
      if (!isEnabled) return;
      const clampedZ = clamp(z, minZoom, maxZoom);
      targetZoom = clampedZ;
      if (clampedZ <= 1.001) {
        flyTarget = { x: 0, y: 0 };
      } else {
        // 将原图坐标比例 (nx, ny) 换算到归一化平移 [-1, 1]
        const maxShift = (clampedZ - 1) / (2 * clampedZ);
        const targetNormX = clamp((nx - 0.5) / maxShift, -1, 1);
        const targetNormY = clamp((ny - 0.5) / maxShift, -1, 1);
        flyTarget = { x: targetNormX, y: targetNormY };
      }
      ensureLoop();
    }

    function setZoom(z) {
      if (!isEnabled) return;
      flyTarget = null;
      targetZoom = clamp(z, minZoom, maxZoom);
      ensureLoop();
    }

    function zoomBy(delta) {
      if (!isEnabled) return;
      flyTarget = null;
      targetZoom = clamp(targetZoom + delta, minZoom, maxZoom);
      ensureLoop();
    }

    function onKeyDown(e) {
      if (!isEnabled || isEditableTarget(e.target)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === 'KeyR') {
        reset();
        return;
      }
      const dir = KEY_MAP[e.code];
      if (!dir) return;
      if (e.code.startsWith('Arrow')) e.preventDefault();
      setKey(dir, true);
    }

    function onKeyUp(e) {
      const dir = KEY_MAP[e.code];
      if (!dir) return;
      setKey(dir, false);
    }

    function onBlur() {
      clearKeys();
    }

    function onVisibilityChange() {
      if (document.hidden) clearKeys();
    }

    // 滚轮等比变焦（1.0× ~ 4.0×）+ 拖拽平移（拖动 > 6px 才算拖视角，轻点放烟花）
    let dragging = false;
    let dragMoved = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let lastPtrX = 0;
    let lastPtrY = 0;

    function onWheel(e) {
      if (!isEnabled) return;
      e.preventDefault();
      flyTarget = null;
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      targetZoom = clamp(targetZoom * factor, minZoom, maxZoom);
      ensureLoop();
    }

    function onPointerDown(e) {
      if (!isEnabled || e.button !== 0) return;
      if (e.target.closest('button, a, input, textarea, [data-no-pan]')) return;
      dragging = true;
      dragMoved = false;
      dragStartX = lastPtrX = e.clientX;
      dragStartY = lastPtrY = e.clientY;
    }

    function onPointerMove(e) {
      if (!dragging || !isEnabled) return;
      const dx = e.clientX - lastPtrX;
      const dy = e.clientY - lastPtrY;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 6) {
        dragMoved = true;
      }
      if (!dragMoved) return;
      flyTarget = null;
      if (targetZoom < 1.25) targetZoom = 1.35;
      const rect = stageEl.getBoundingClientRect();
      const sens = 2.2 / Math.max(0.18, curZoom - 1);
      x = clamp(x - (dx / rect.width) * sens, -1, 1);
      y = clamp(y - (dy / rect.height) * sens, -1, 1);
      vx = clamp(-(dx / rect.width) * 12, -maxSpeed, maxSpeed);
      vy = clamp(-(dy / rect.height) * 12, -maxSpeed, maxSpeed);
      ensureLoop();
    }

    function onPointerUp() {
      dragging = false;
    }

    applyTransform();

    global.addEventListener('keydown', onKeyDown);
    global.addEventListener('keyup', onKeyUp);
    global.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (stageEl) {
      stageEl.addEventListener('wheel', onWheel, { passive: false });
      stageEl.addEventListener('pointerdown', onPointerDown);
      global.addEventListener('pointermove', onPointerMove);
      global.addEventListener('pointerup', onPointerUp);
    }

    return {
      setKey,
      clearKeys,
      reset,
      focusOn,
      setZoom,
      zoomBy,
      wasDragging() {
        return dragMoved;
      },
      setEnabled(flag) {
        isEnabled = Boolean(flag);
        if (!isEnabled) {
          clearKeys();
          reset();
        }
      },
      getState() {
        return { x, y, zoom: curZoom, keys: { ...pressed } };
      },
      destroy() {
        destroyed = true;
        if (rafId !== null) {
          global.cancelAnimationFrame(rafId);
          rafId = null;
        }
        global.removeEventListener('keydown', onKeyDown);
        global.removeEventListener('keyup', onKeyUp);
        global.removeEventListener('blur', onBlur);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        if (stageEl) {
          stageEl.removeEventListener('wheel', onWheel);
          stageEl.removeEventListener('pointerdown', onPointerDown);
          global.removeEventListener('pointermove', onPointerMove);
          global.removeEventListener('pointerup', onPointerUp);
        }
      },
    };
  }

  global.BuzhiCamera = { createStarwishCamera };
})(typeof window !== 'undefined' ? window : globalThis);
