// games/goldFront/audio.js — Dusty military synth: guns, alarms and a frontier war march (Host only).

import { audio } from '../../core/audio.js';

// Loudness is 0..1 by how close the sound is to somebody's screen
const t = (f, d, w, v, e, at) => { if (v > 0.012) audio.tone(f, d, w, v, e, at); };
const n = (d, v, c, at) => { if (v > 0.012) audio.noise(d, v, c, at); };
const last = {};
function ready(key, every) { // big battles must not stack fifty copies of one sound
  const now = performance.now();
  if (now - (last[key] || 0) < every) return false;
  last[key] = now;
  return true;
}

export const sfx = {
  mg(v) { if (ready('mg', 45)) { n(0.05, 0.13 * v, 3600); t(240, 0.04, 'square', 0.05 * v, 90); } },
  cannon(v) { if (ready('cannon', 60)) { n(0.2, 0.3 * v, 1300); t(150, 0.2, 'sawtooth', 0.2 * v, 40); } },
  rocket(v) { if (ready('rocket', 70)) { n(0.4, 0.16 * v, 3800); t(260, 0.32, 'sawtooth', 0.06 * v, 700); } },
  howitzer(v) { if (ready('how', 80)) { n(0.32, 0.4 * v, 800); t(95, 0.36, 'sawtooth', 0.3 * v, 28); t(1500, 0.7, 'sine', 0.025 * v, 500, 0.15); } },
  hit(s, v) { if (ready('hit', 60)) { n(0.16, 0.24 * v * (0.6 + s * 0.6), 1600); t(110, 0.14, 'triangle', 0.15 * v * s, 45); } },
  boom(s, v) { if (ready('boom', 70)) { n(0.45 + s * 0.2, 0.42 * v, 1000); t(105, 0.45, 'sawtooth', 0.26 * v, 24); t(52, 0.6, 'sine', 0.34 * v * s, 22); } },
  die(v) { if (ready('die', 90)) { t(360 + Math.random() * 120, 0.16, 'sawtooth', 0.07 * v, 130); n(0.08, 0.07 * v, 900); } },
  coin(v) { const k = Math.max(0.35, v); t(988, 0.06, 'square', 0.07 * k, 988); t(1319, 0.18, 'square', 0.08 * k, 1319, 0.06); t(1760, 0.2, 'sine', 0.05 * k, 1760, 0.12); },
  built() { n(0.05, 0.16, 2600); t(196, 0.1, 'square', 0.12, 196, 0.03); t(294, 0.1, 'square', 0.12, 294, 0.12); t(392, 0.22, 'square', 0.13, 392, 0.21); },
  ready(veh) { if (veh) { t(110, 0.16, 'sawtooth', 0.15, 160); t(330, 0.1, 'square', 0.1, 330, 0.14); } else { t(520, 0.06, 'square', 0.1, 520); t(780, 0.1, 'square', 0.1, 780, 0.07); } },
  capture() { [392, 523, 659, 784].forEach((f, i) => t(f, 0.13, 'square', 0.13, f, i * 0.08)); },
  alarm(team) { const f = team ? 620 : 540; for (let i = 0; i < 3; i++) t(f, 0.15, 'sawtooth', 0.11, f * 1.35, i * 0.2); },
  lowPower() { t(220, 0.4, 'sawtooth', 0.12, 70); t(110, 0.5, 'square', 0.09, 50, 0.1); },
  place() { n(0.09, 0.26, 700); t(90, 0.12, 'square', 0.2, 55); n(0.03, 0.1, 4200, 0.09); },
  sell() { t(784, 0.06, 'square', 0.1, 784); t(1175, 0.16, 'square', 0.1, 1175, 0.06); n(0.2, 0.12, 900); },
  pick(kind) {
    if (kind === 'bld') { t(170, 0.06, 'square', 0.1, 210); return; }
    if (kind === 'inf') { t(620, 0.035, 'square', 0.07, 660); t(820, 0.05, 'square', 0.07, 820, 0.045); return; }
    t(140, 0.09, 'sawtooth', 0.11, 210); t(420, 0.04, 'square', 0.05, 420, 0.06);
  },
  paint(i) { t(420 + Math.min(20, i) * 26, 0.03, 'square', 0.05, 440 + i * 26); },
  go() { t(330, 0.05, 'square', 0.08, 390); t(440, 0.07, 'square', 0.08, 440, 0.055); },
  charge() { t(392, 0.06, 'sawtooth', 0.1, 392); t(523, 0.06, 'sawtooth', 0.1, 523, 0.06); t(659, 0.12, 'sawtooth', 0.12, 659, 0.12); },
  strike() { t(520, 0.05, 'sawtooth', 0.1, 260); t(520, 0.07, 'sawtooth', 0.1, 220, 0.07); },
  no() { t(150, 0.09, 'square', 0.1, 130); t(120, 0.12, 'square', 0.1, 100, 0.09); },
  wheel(open) { n(0.03, 0.12, open ? 3400 : 1800); t(open ? 300 : 420, 0.06, 'square', 0.06, open ? 460 : 260); },
  tick() { t(700, 0.022, 'square', 0.05, 640); },
  buy() { n(0.03, 0.12, 5000); t(880, 0.04, 'square', 0.08, 880); t(1175, 0.07, 'square', 0.08, 1175, 0.04); },
  save() { t(660, 0.05, 'square', 0.09, 660); t(660, 0.05, 'square', 0.09, 660, 0.08); t(990, 0.1, 'square', 0.1, 990, 0.16); },
  count(i) { t(i ? 330 : 660, i ? 0.14 : 0.5, 'sawtooth', 0.14, i ? 330 : 664); n(0.05, 0.2, 1200); },
  move() { audio.play('menuMove'); },
  ok() { audio.play('menuSelect'); },
  back() { audio.play('menuBack'); },
  win() { audio.play('win'); },
};

// ============================================================================
// MUSIC — D minor march, 104 bpm. `heat` 0..1 follows the fighting and brings in the heavy parts.
// ============================================================================
const STEP = 60 / 104 / 4;
const ROOTS = [38, 38, 41, 36, 38, 38, 34, 36]; // one per bar
const RIFF = [0, 0, 12, 0, 0, 10, 12, 0, 0, 0, 12, 0, 15, 12, 10, 7];
const TWANG = [ // lonesome guitar line, two bars per row
  74, 0, 0, 77, 0, 0, 76, 0, 74, 0, 72, 0, 69, 0, 0, 0, 0, 0, 0, 0, 69, 0, 72, 0, 74, 0, 0, 0, 0, 0, 0, 0,
  77, 0, 0, 79, 0, 0, 81, 0, 79, 0, 77, 0, 72, 0, 0, 0, 0, 0, 0, 0, 67, 0, 69, 0, 72, 0, 0, 0, 0, 0, 0, 0,
  74, 0, 0, 77, 0, 0, 81, 0, 84, 0, 81, 0, 79, 0, 77, 0, 79, 0, 0, 0, 77, 0, 76, 0, 74, 0, 0, 0, 0, 0, 0, 0,
  70, 0, 0, 74, 0, 0, 77, 0, 76, 0, 74, 0, 72, 0, 0, 0, 67, 0, 69, 0, 72, 0, 76, 0, 74, 0, 0, 0, 0, 0, 0, 0,
];
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

class Music {
  constructor() { this.timer = null; this.heat = 0; this.lobby = true; this.step = 0; this.next = 0; this.bus = null; }
  start() {
    if (this.timer || !audio.ctx || !audio.masterGain) return;
    const c = audio.ctx;
    this.bus = c.createGain();
    this.bus.gain.value = 0.5;
    this.bus.connect(audio.masterGain);
    // one overdriven channel for the guitars
    this.amp = c.createWaveShaper();
    const curve = new Float32Array(257);
    for (let i = 0; i < 257; i++) curve[i] = Math.tanh(((i - 128) / 128) * 5);
    this.amp.curve = curve;
    const cab = c.createBiquadFilter(), g = c.createGain();
    cab.type = 'lowpass'; cab.frequency.value = 2100; g.gain.value = 0.16;
    this.amp.connect(cab); cab.connect(g); g.connect(this.bus);
    this.next = c.currentTime + 0.08;
    this.timer = setInterval(() => this.pump(), 50);
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.bus) { try { this.bus.disconnect(); } catch { /* already gone */ } }
    this.bus = null;
  }
  reset() { this.stop(); this.step = 0; this.heat = 0; }
  pump() {
    const now = audio.ctx.currentTime;
    if (this.next < now - 0.3) this.next = now + 0.05; // the tab was asleep, so skip the backlog
    while (this.next < now + 0.18) {
      if (!audio.muted) this.play(this.step, this.next);
      this.step = (this.step + 1) % 512;
      this.next += STEP;
    }
  }
  voice(f, at, dur, type, vol, out, cut, bend) {
    const c = audio.ctx, o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter();
    o.type = type;
    o.frequency.setValueAtTime(f * (bend || 1), at);
    if (bend) o.frequency.exponentialRampToValueAtTime(f, at + 0.05);
    l.type = 'lowpass';
    l.frequency.setValueAtTime(cut, at);
    l.frequency.exponentialRampToValueAtTime(Math.max(120, cut * 0.35), at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(l); l.connect(g); g.connect(out || this.bus);
    o.start(at); o.stop(at + dur + 0.03);
  }
  drum(at, f0, f1, dur, vol) {
    const c = audio.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + dur * 0.6);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(this.bus);
    o.start(at); o.stop(at + dur + 0.02);
  }
  hiss(at, dur, vol, freq, type = 'highpass') {
    const c = audio.ctx;
    if (!this.buf || this.buf.sampleRate !== c.sampleRate) {
      this.buf = c.createBuffer(1, c.sampleRate * 0.4, c.sampleRate);
      const d = this.buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.buf; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f); f.connect(g); g.connect(this.bus);
    s.start(at); s.stop(at + dur + 0.02);
  }
  play(step, at) {
    const s = step % 16, bar = (step >> 4) % 8, root = ROOTS[bar], hot = !this.lobby && this.heat > 0.25, war = this.heat > 0.6 && !this.lobby;
    // boots: the march never stops
    if (s % 8 === 0) this.drum(at, 120, 40, 0.22, 0.5);
    if (s % 8 === 4) { this.hiss(at, 0.13, 0.17, 1400); this.drum(at, 190, 120, 0.09, 0.16); }
    if (!this.lobby && (s === 14 || s === 15 || (s === 7 && bar % 2))) this.hiss(at, 0.05, 0.08, 1800);
    if (hot && s % 2 === 0) this.hiss(at, 0.035, s % 4 ? 0.07 : 0.04, 7500);
    if (war && (s === 6 || s === 11)) this.drum(at, 120, 40, 0.18, 0.42);
    // bass
    if (s % 2 === 0) this.voice(hz(root - 0 + (s === 12 ? 12 : 0)), at, 0.2, 'triangle', 0.24, null, 900);
    // palm-muted riff through the amp
    if (hot) { const r = RIFF[s]; this.voice(hz(root + r), at, s % 4 === 2 ? 0.16 : 0.09, 'sawtooth', 0.4, this.amp, 1500); if (war) this.voice(hz(root + r + 7), at, 0.1, 'sawtooth', 0.3, this.amp, 1500); }
    // twang
    const verse = (step >> 7) % 4;
    if (this.lobby || verse === 1 || verse === 3 || war) {
      const m = TWANG[step % 128];
      if (m) { this.voice(hz(m), at, 0.55, 'sawtooth', 0.06, null, 2600, 0.97); this.voice(hz(m), at + STEP * 3, 0.4, 'triangle', 0.028, null, 1800); }
    }
    if (s === 0 && !war) for (const k of [12, 19, 24]) this.voice(hz(root + k), at, STEP * 15, 'sawtooth', 0.02, null, 700);
  }
}
export const music = new Music();
