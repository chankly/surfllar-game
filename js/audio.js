(function (global) {
  'use strict';

  const Surfllar = global.Surfllar || (global.Surfllar = {});
  const MUTE_KEY = 'surfllar.muted.v1';

  let ctx = null;
  let master = null;
  let muted = false;

  try {
    muted = global.localStorage.getItem(MUTE_KEY) === '1';
  } catch (err) {
    muted = false;
  }

  function saveMuted() {
    try {
      global.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch (err) {
      /* sin almacenamiento: el silencio dura lo que dure la sesion */
    }
  }

  // El AudioContext solo se crea tras un gesto del usuario (politica de autoplay).
  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {});
      return;
    }
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch (err) {
      ctx = null;
      master = null;
    }
  }

  function tone(freq, start, dur, type, vol, freqEnd) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const t0 = ctx.currentTime + start;
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.04);
  }

  function noise(start, dur, vol, freq, q) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = freq || 800;
    filt.Q.value = q || 0.7;
    const g = ctx.createGain();
    const t0 = ctx.currentTime + start;
    g.gain.setValueAtTime(vol || 0.15, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(master);
    src.start(t0);
  }

  function play(name) {
    if (muted || !ctx) return;
    try {
      switch (name) {
        case 'click':
          tone(620, 0, 0.07, 'triangle', 0.18, 880);
          break;
        case 'step':
          noise(0, 0.05, 0.045, 520, 0.6);
          break;
        case 'pickup':
          tone(784, 0, 0.12, 'triangle', 0.22);
          tone(1174.66, 0.07, 0.16, 'triangle', 0.2);
          break;
        case 'hit':
          tone(170, 0, 0.3, 'sawtooth', 0.22, 60);
          noise(0, 0.18, 0.2, 420, 0.8);
          break;
        case 'zone':
          tone(523.25, 0, 0.14, 'triangle', 0.15);
          tone(783.99, 0.1, 0.2, 'triangle', 0.14);
          break;
        case 'bark':
          tone(300, 0, 0.09, 'square', 0.13, 190);
          tone(260, 0.12, 0.11, 'square', 0.11, 170);
          break;
        case 'shout':
          tone(196, 0, 0.18, 'sawtooth', 0.17, 130);
          tone(165, 0.17, 0.24, 'sawtooth', 0.15, 105);
          noise(0, 0.14, 0.08, 900, 0.8);
          break;
        case 'win':
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
            tone(f, i * 0.11, 0.28, 'triangle', 0.2);
          });
          break;
        case 'lose':
          [392, 329.63, 261.63].forEach((f, i) => {
            tone(f, i * 0.14, 0.3, 'sawtooth', 0.13);
          });
          break;
        default:
          break;
      }
    } catch (err) {
      /* audio no disponible */
    }
  }

  function isMuted() {
    return muted;
  }

  function setMuted(v) {
    muted = !!v;
    saveMuted();
  }

  function toggle() {
    muted = !muted;
    saveMuted();
    return muted;
  }

  Surfllar.audio = { unlock, play, isMuted, setMuted, toggle };
})(typeof window !== 'undefined' ? window : globalThis);
