/* 不吱岛 · 星愿之树梦幻音效引擎（Web Audio API 零外链实时合成）
 * 音色：冬夜海风呼吸底噪 + 冰晶风铃/八音盒泛音 + 开场/许愿/愿签/肥啾/触星微音效
 * 严格遵守浏览器手势激活策略：仅在用户点击「拆开冬日礼物」或主动开启音效后解锁播放；切后台自动静音。
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'buzhi-tree-audio-v1';
  // Cmaj9 / 五声音阶高频清透音符（Hz），保证任意组合都和谐梦幻
  const PENTA_HIGH = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5, 1174.66, 1318.51, 1567.98];
  const INTRO_ARPEGGIO = [261.63, 329.63, 392.0, 493.88, 523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];

  function createWinterTreeAudio() {
    let ctx = null;
    let master = null;
    let reverb = null;
    let windNode = null;
    let windGain = null;
    let ambientTimer = null;
    let enabled = false;
    let unlocked = false;
    let theme = 'night';

    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'on') enabled = true;
    } catch {}

    function ensureContext() {
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        return true;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.0001;
        master.connect(ctx.destination);

        // 柔和卷积混响（2.4 秒冬夜空灵尾音）
        reverb = ctx.createConvolver();
        const len = Math.floor(ctx.sampleRate * 2.4);
        const buf = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const d = buf.getChannelData(ch);
          for (let i = 0; i < len; i++) {
            const decay = Math.pow(1 - i / len, 2.8);
            d[i] = (Math.random() * 2 - 1) * decay * 0.42;
          }
        }
        reverb.buffer = buf;
        const wet = ctx.createGain();
        wet.gain.value = 0.36;
        reverb.connect(wet);
        wet.connect(master);

        // 极轻柔的冬夜海风/微雪呼吸底噪
        const nLen = ctx.sampleRate * 4;
        const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
        const nd = nBuf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < nLen; i++) {
          const w = Math.random() * 2 - 1;
          last = (last + 0.025 * w) / 1.025;
          nd[i] = last * 2.2;
        }
        windNode = ctx.createBufferSource();
        windNode.buffer = nBuf;
        windNode.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 380;
        filter.Q.value = 0.7;
        windGain = ctx.createGain();
        windGain.gain.value = 0.0;
        windNode.connect(filter);
        filter.connect(windGain);
        windGain.connect(master);
        windNode.start();

        unlocked = true;
        return true;
      } catch {
        return false;
      }
    }

    function playBell(freq, { delay = 0, dur = 2.1, vol = 0.08, shimmer = true } = {}) {
      if (!enabled || !ctx || document.hidden) return;
      const t0 = ctx.currentTime + delay;
      // 基音（水晶正弦）
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(master);
      if (reverb) g.connect(reverb);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);

      // 高八度冰晶泛音
      if (shimmer) {
        const o2 = ctx.createOscillator();
        const g2 = ctx.createGain();
        o2.type = 'triangle';
        o2.frequency.setValueAtTime(freq * 2, t0);
        g2.gain.setValueAtTime(0.0001, t0);
        g2.gain.linearRampToValueAtTime(vol * 0.22, t0 + 0.012);
        g2.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.55);
        o2.connect(g2);
        g2.connect(master);
        if (reverb) g2.connect(reverb);
        o2.start(t0);
        o2.stop(t0 + dur * 0.6);
      }
    }

    function scheduleAmbient() {
      clearTimeout(ambientTimer);
      if (!enabled || document.hidden) return;
      const waitMs = theme === 'day' ? (5500 + Math.random() * 5500) : (3600 + Math.random() * 4400);
      ambientTimer = setTimeout(() => {
        if (enabled && ctx && !document.hidden) {
          const f = PENTA_HIGH[(Math.random() * PENTA_HIGH.length) | 0];
          playBell(f, { dur: 2.8, vol: theme === 'day' ? 0.032 : 0.048, shimmer: true });
          if (Math.random() < 0.35) {
            const f2 = PENTA_HIGH[(Math.random() * PENTA_HIGH.length) | 0];
            playBell(f2, { delay: 0.42, dur: 2.4, vol: 0.028, shimmer: false });
          }
        }
        scheduleAmbient();
      }, waitMs);
    }

    function syncMasterGain() {
      if (!ctx || !master) return;
      const now = ctx.currentTime;
      const on = enabled && !document.hidden;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(on ? 0.85 : 0.0001, now, 0.25);
      if (windGain) {
        windGain.gain.cancelScheduledValues(now);
        windGain.gain.setTargetAtTime(on ? (theme === 'day' ? 0.022 : 0.036) : 0.0, now, 0.5);
      }
    }

    document.addEventListener('visibilitychange', () => {
      syncMasterGain();
      if (!document.hidden && enabled) scheduleAmbient();
      else clearTimeout(ambientTimer);
    });

    return {
      isEnabled() { return enabled; },
      unlock() {
        if (!ensureContext()) return false;
        syncMasterGain();
        if (enabled) scheduleAmbient();
        return true;
      },
      setEnabled(on, { persist = true } = {}) {
        enabled = !!on;
        if (persist) {
          try { localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off'); } catch {}
        }
        if (enabled) {
          ensureContext();
          syncMasterGain();
          scheduleAmbient();
          // 轻奏一声确认风铃
          playBell(1046.5, { dur: 1.4, vol: 0.055 });
        } else {
          clearTimeout(ambientTimer);
          syncMasterGain();
        }
        return enabled;
      },
      setTheme(t) {
        theme = t === 'day' ? 'day' : 'night';
        syncMasterGain();
      },
      // 10 秒开场演出同步配乐
      playIntro() {
        if (!enabled) return;
        if (!ensureContext()) return;
        syncMasterGain();
        // 0–1.5s 冰晶碎裂清脆散音
        [1567.98, 1318.51, 1046.5, 1174.66, 1567.98].forEach((f, i) => {
          playBell(f, { delay: i * 0.14, dur: 1.5, vol: 0.045 });
        });
        // 2.2–4.0s 双星追逐交错双音
        [523.25, 659.25, 783.99, 659.25, 880.0, 987.77].forEach((f, i) => {
          playBell(f, { delay: 2.1 + i * 0.28, dur: 1.9, vol: 0.05 });
        });
        // 4.2–8.2s 树干攀升到树冠点亮：大七和弦上行八音盒琶音
        INTRO_ARPEGGIO.forEach((f, i) => {
          playBell(f, { delay: 4.2 + i * 0.36, dur: 2.7, vol: 0.055 + i * 0.003 });
        });
        // 8.6s 愿签亮起温暖收尾和弦
        [523.25, 659.25, 783.99, 987.77, 1318.51].forEach((f, i) => {
          playBell(f, { delay: 8.5 + i * 0.09, dur: 3.4, vol: 0.052 });
        });
      },
      // 许愿星飞向树冠
      playWish() {
        if (!enabled || !ensureContext()) return;
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
          playBell(f, { delay: i * 0.12, dur: 1.8, vol: 0.058 });
        });
        // 抵达树冠绽放星尘（3.5s）
        [1046.5, 1318.51, 1567.98].forEach((f, i) => {
          playBell(f, { delay: 3.45 + i * 0.08, dur: 2.4, vol: 0.055 });
        });
      },
      // 点击愿签
      playTag() {
        if (!enabled || !ensureContext()) return;
        const f = PENTA_HIGH[2 + ((Math.random() * 5) | 0)];
        playBell(f, { dur: 1.6, vol: 0.055 });
        playBell(f * 1.5, { delay: 0.06, dur: 1.2, vol: 0.025, shimmer: false });
      },
      // 轻点画面生星
      playSparkle() {
        if (!enabled || !ensureContext()) return;
        const f = PENTA_HIGH[(Math.random() * PENTA_HIGH.length) | 0];
        playBell(f, { dur: 1.25, vol: 0.042 });
      },
      // 肥啾「啾啾」双音
      playChirp() {
        if (!enabled || !ensureContext() || document.hidden) return;
        const t0 = ctx.currentTime;
        [0, 0.14].forEach((off, idx) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sine';
          const base = idx === 0 ? 1550 : 1780;
          o.frequency.setValueAtTime(base, t0 + off);
          o.frequency.exponentialRampToValueAtTime(base * 1.38, t0 + off + 0.065);
          o.frequency.exponentialRampToValueAtTime(base * 1.12, t0 + off + 0.11);
          g.gain.setValueAtTime(0.0001, t0 + off);
          g.gain.linearRampToValueAtTime(0.055, t0 + off + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.12);
          o.connect(g);
          g.connect(master);
          if (reverb) g.connect(reverb);
          o.start(t0 + off);
          o.stop(t0 + off + 0.14);
        });
      },
      // 跨年零点高潮
      playNewYear() {
        if (!enabled || !ensureContext()) return;
        INTRO_ARPEGGIO.forEach((f, i) => {
          playBell(f, { delay: i * 0.16, dur: 3.0, vol: 0.065 });
        });
      },
    };
  }

  window.BuzhiTreeAudio = { create: createWinterTreeAudio };
})();
