// games/neonDerelict/audio.js — Weapon/feedback synth + a driving synthwave battle loop (Host only).

import { audio } from '../../core/audio.js';

const t = (...a) => audio.tone(...a);
const n = (...a) => audio.noise(...a);

export const sfx = {
  fire(id) {
    if (id === 'pulse') { t(1150, 0.07, 'square', 0.1, 260); n(0.045, 0.14, 5200); }
    else if (id === 'shred') { n(0.24, 0.5, 3200); t(190, 0.18, 'sawtooth', 0.32, 42); n(0.05, 0.16, 6000, 0.3); n(0.05, 0.18, 4200, 0.42); }
    else if (id === 'rail') { t(2300, 0.42, 'sawtooth', 0.17, 120); t(95, 0.32, 'square', 0.28, 34); n(0.2, 0.3, 7000); t(420, 0.6, 'sine', 0.08, 880, 0.25); }
    else { t(210, 0.26, 'sawtooth', 0.26, 55); n(0.34, 0.34, 1500); }
  },
  boom() { t(120, 0.5, 'sawtooth', 0.4, 26); t(62, 0.6, 'sine', 0.5, 24); n(0.55, 0.55, 1300); },
  hurt(d) { t(260 - Math.min(120, d), 0.09, 'square', 0.13, 90); },
  kill() { t(880, 0.06, 'square', 0.16, 880); t(1320, 0.16, 'triangle', 0.24, 1320, 0.06); },
  streak(k) {
    const r = 1 + Math.min(4, k) * 0.12;
    [523, 659, 784, 1046].forEach((f, i) => t(f * r, 0.14, 'sawtooth', 0.15, f * r, i * 0.07));
  },
  death() { t(420, 0.45, 'sawtooth', 0.24, 45); n(0.4, 0.36, 2400); },
  spawn() { t(240, 0.3, 'sine', 0.2, 960); t(480, 0.3, 'triangle', 0.1, 1920, 0.05); },
  jump() { t(210, 0.09, 'triangle', 0.1, 330); },
  land() { n(0.09, 0.16, 520); },
  step() { n(0.03, 0.035, 900); },
  pad() { t(180, 0.36, 'sawtooth', 0.2, 980); t(360, 0.36, 'sine', 0.2, 1500); },
  swap() { n(0.03, 0.12, 3800); t(520, 0.05, 'square', 0.07, 700, 0.05); },
  dry() { t(140, 0.05, 'square', 0.1, 110); },
  pickup(k) {
    if (k === 'mega') [392, 523, 659, 988].forEach((f, i) => t(f, 0.24, 'triangle', 0.24, f * 1.01, i * 0.075));
    else if (k === 'health') { t(660, 0.08, 'sine', 0.24, 660); t(990, 0.16, 'sine', 0.24, 990, 0.07); }
    else if (k === 'ammo') { n(0.04, 0.16, 3000); t(440, 0.08, 'square', 0.09, 660, 0.04); }
    else { n(0.06, 0.2, 2600); t(330, 0.1, 'square', 0.13, 495); t(660, 0.18, 'sawtooth', 0.12, 990, 0.09); }
  },
  count(i) { t(i ? 440 : 880, i ? 0.14 : 0.45, 'square', 0.2, i ? 440 : 890); },
  move() { audio.play('menuMove'); },
  ok() { audio.play('menuSelect'); },
  back() { audio.play('menuBack'); },
  win() { audio.play('win'); },
};

// ============================================================================
// MUSIC — E minor, 124bpm; `level` 0 lobby, 1 battle, 2 match point
// ============================================================================
const STEP = 60 / 124 / 4;
const ROOTS = [40, 40, 36, 38, 40, 40, 43, 35]; // one per bar
const ARP = [0, 12, 7, 12, 15, 12, 7, 19, 0, 12, 7, 12, 15, 14, 12, 7];
const LEAD = [
  76, 0, 0, 79, 0, 0, 78, 0, 74, 0, 0, 71, 0, 0, 0, 0,
  76, 0, 0, 79, 0, 0, 83, 0, 81, 0, 79, 0, 78, 0, 74, 0,
];
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

class Music {
  constructor() { this.timer = null; this.level = 0; this.step = 0; this.next = 0; this.bus = null; }

  start() {
    if (this.timer || !audio.ctx || !audio.masterGain) return;
    this.bus = audio.ctx.createGain();
    this.bus.gain.value = 0.5;
    this.bus.connect(audio.masterGain);
    this.next = audio.ctx.currentTime + 0.08;
    this.timer = setInterval(() => this.pump(), 50);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.bus) { try { this.bus.disconnect(); } catch { /* already gone */ } }
    this.bus = null;
  }

  pump() {
    const now = audio.ctx.currentTime;
    if (this.next < now - 0.3) this.next = now + 0.05; // tab was asleep; do not machine-gun the backlog
    while (this.next < now + 0.18) {
      if (!audio.muted) this.play(this.step, this.next);
      this.step = (this.step + 1) % 256;
      this.next += STEP;
    }
  }

  voice(freq, at, dur, type, vol, cutoff, sweep) {
    const c = audio.ctx, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = type;
    o.frequency.value = freq;
    f.type = 'lowpass';
    f.Q.value = 6;
    f.frequency.setValueAtTime(cutoff, at);
    f.frequency.exponentialRampToValueAtTime(Math.max(90, cutoff * sweep), at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(f); f.connect(g); g.connect(this.bus);
    o.start(at);
    o.stop(at + dur + 0.03);
  }

  kick(at) {
    const c = audio.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(150, at);
    o.frequency.exponentialRampToValueAtTime(38, at + 0.12);
    g.gain.setValueAtTime(0.62, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
    o.connect(g); g.connect(this.bus);
    o.start(at);
    o.stop(at + 0.26);
  }

  hiss(at, dur, vol, freq) {
    const c = audio.ctx;
    if (!this.noise || this.noise.sampleRate !== c.sampleRate) {
      this.noise = c.createBuffer(1, c.sampleRate * 0.3, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    f.type = 'highpass';
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f); f.connect(g); g.connect(this.bus);
    s.start(at);
    s.stop(at + dur + 0.02);
  }

  play(step, at) {
    const s = step % 16, bar = (step >> 4) % 8, root = ROOTS[bar];
    const open = 420 + 380 * Math.sin((step / 256) * Math.PI * 2) ** 2;
    if (s % 2 === 0 || this.level) this.voice(hz(root + (s % 4 === 2 ? 12 : 0)), at, 0.15, 'sawtooth', this.level ? 0.24 : 0.15, open, 0.35);
    if (s === 0) {
      for (const k of [12, 19, 27]) this.voice(hz(root + k), at, STEP * 15, 'sawtooth', 0.045, 900, 0.5);
    }
    this.voice(hz(root + 24 + ARP[s]), at, 0.12, 'square', this.level ? 0.036 : 0.05, 1900, 0.4);
    if (this.level) {
      if (s % 4 === 0) this.kick(at);
      if (s % 8 === 4) this.hiss(at, 0.17, 0.26, 1500);
      this.hiss(at, 0.035, s % 4 === 2 ? 0.13 : 0.05, 8000);
    } else if (s === 0) this.kick(at);
    if (this.level === 2 || (this.level === 1 && step >= 128)) {
      const m = LEAD[step % 32];
      if (m) this.voice(hz(m), at, 0.3, 'sawtooth', 0.085, 2600, 0.4);
    }
  }
}
export const music = new Music();
