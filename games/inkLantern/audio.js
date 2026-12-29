// games/inkLantern/audio.js — Real Horror Audio File Mixer + Procedural Foley & Directional Scares

import { audio } from '../../core/audio.js';

const SFX_BASE = './games/inkLantern/sfx/';

class HorrorAudioEngine {
  constructor() {
    this.active = false;
    this.paused = false;
    this.tracks = {};
    this.targets = { wind: 0, suspense: 0, darkness: 0, thunder: 0, heartbeat: 0 };
    this.bellEl = null;
    this.initialized = false;
  }

  initTracks() {
    if (this.initialized) return;
    this.initialized = true;
    const defs = [
      ['wind', 'wind.ogg', true],
      ['suspense', 'suspense.mp3', true],
      ['darkness', 'darkness.ogg', true],
      ['thunder', 'thunder.ogg', true],
      ['heartbeat', 'heartbeat.ogg', true],
    ];
    for (const [key, file, loop] of defs) {
      const el = new Audio(SFX_BASE + file);
      el.loop = loop;
      el.volume = 0;
      el.preload = 'auto';
      this.tracks[key] = el;
    }
    this.bellEl = new Audio(SFX_BASE + 'bell.ogg');
    this.bellEl.preload = 'auto';
  }

  start() {
    this.initTracks();
    this.active = true;
    this.paused = false;
    for (const el of Object.values(this.tracks)) {
      el.play().catch(() => {});
    }
  }

  setPaused(p) {
    this.paused = !!p;
    for (const el of Object.values(this.tracks)) {
      if (this.paused) el.pause();
      else if (this.active) el.play().catch(() => {});
    }
  }

  stop() {
    this.active = false;
    for (const el of Object.values(this.tracks)) {
      el.pause();
      el.volume = 0;
    }
    if (this.bellEl) {
      this.bellEl.pause();
      this.bellEl.currentTime = 0;
    }
  }

  // Smoothly cross-fade real horror soundscapes per region + dread/wound heartbeat!
  updateMix(regionIdx, maxDread, maxWoundRatio, dt) {
    if (!this.active || this.paused) return;
    const muted = audio.muted;

    // Region-specific authentic horror ambience!
    // 0: Weeping Woods (howling wind + faint suspense)
    // 1: Hollow Manor (creepy suspense + faint wind)
    // 2: Sunken Catacombs (deep darkness drone + subtle thunder rumble)
    // 3: Ashen Courtyard (stormy thunder + darkness + howling wind)
    this.targets.wind = regionIdx === 0 ? 0.34 : regionIdx === 1 ? 0.12 : regionIdx === 3 ? 0.28 : 0.04;
    this.targets.suspense = regionIdx === 0 ? 0.16 : regionIdx === 1 ? 0.36 : regionIdx === 2 ? 0.18 : 0.22;
    this.targets.darkness = regionIdx === 2 ? 0.38 : regionIdx === 3 ? 0.30 : 0.08;
    this.targets.thunder = regionIdx === 3 ? 0.36 : regionIdx === 0 ? 0.08 : 0.04;

    // Real foley heartbeat rises sharply when wounded OR stepping out into the dark!
    const stress = Math.max(maxDread, maxWoundRatio);
    this.targets.heartbeat = stress > 0.12 ? Math.min(0.85, (stress - 0.08) * 0.95) : 0;

    for (const [k, el] of Object.entries(this.tracks)) {
      const target = muted ? 0 : (this.targets[k] || 0);
      const cur = el.volume;
      el.volume = Math.max(0, Math.min(1, cur + (target - cur) * Math.min(1, dt * 2.4)));
      if (el.volume > 0.01 && el.paused && !this.paused) {
        el.play().catch(() => {});
      }
      if (k === 'heartbeat') {
        el.playbackRate = 0.85 + stress * 0.65;
      }
    }
  }

  // Real funeral church bell toll (Waystone Save / Moral Reveal / Region Crossing)
  tollBell(vol = 0.42) {
    if (audio.muted) return;
    this.initTracks();
    if (this.bellEl) {
      try {
        this.bellEl.currentTime = 0.2;
        this.bellEl.volume = Math.min(1, vol);
        this.bellEl.play().catch(() => {});
        setTimeout(() => {
          if (this.bellEl) this.bellEl.pause();
        }, 4200);
      } catch {
        // Fallback chime
      }
    }
    audio.tone(164.8, 1.8, 'sine', 0.2, 162);
    audio.tone(329.6, 1.4, 'triangle', 0.12, 326);
  }

  // Directional spirit attack screech + panic gasp (stereo panned!)
  playScare(pan = 0) {
    if (audio.muted) return;
    audio.unlock();
    if (!audio.ctx || !audio.masterGain) return;
    const ctx = audio.ctx;
    const now = ctx.currentTime;

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
      panner.connect(audio.masterGain);
    }
    const dest = panner || audio.masterGain;

    // Dissonant shrieking metallic violin/spirit cluster
    [680, 735, 1140, 1490].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * (idx % 2 === 0 ? 0.42 : 1.38), now + 0.52);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.6);
    });

    // Sub-bass terror slam
    audio.tone(95, 0.45, 'sine', 0.36, 30);
    audio.noise(0.42, 0.34, 2400);
  }

  playSfx(name) {
    if (audio.muted) return;
    switch (name) {
      case 'lampPickup':
        audio.tone(240, 0.09, 'triangle', 0.2, 320);
        audio.tone(620, 0.07, 'sine', 0.12, 480, 0.03);
        break;
      case 'lampDrop':
        audio.tone(180, 0.12, 'triangle', 0.26, 95);
        audio.noise(0.08, 0.16, 800);
        break;
      case 'swing':
        audio.noise(0.09, 0.22, 2600);
        audio.tone(420, 0.08, 'triangle', 0.14, 150);
        break;
      case 'chargeReady':
        audio.tone(520, 0.1, 'sine', 0.16, 780);
        audio.tone(780, 0.14, 'triangle', 0.14, 1040, 0.05);
        break;
      case 'chargeSlash':
        audio.noise(0.22, 0.36, 1800);
        audio.tone(360, 0.24, 'sawtooth', 0.28, 72);
        audio.tone(740, 0.16, 'triangle', 0.18, 220, 0.02);
        break;
      case 'enemyHit':
        audio.noise(0.1, 0.24, 1400);
        audio.tone(190, 0.1, 'square', 0.2, 70);
        break;
      case 'enemyDie':
        audio.tone(340, 0.28, 'sawtooth', 0.22, 55);
        audio.noise(0.26, 0.25, 1100);
        break;
      case 'playerHurt':
        audio.tone(140, 0.16, 'sawtooth', 0.28, 52);
        audio.noise(0.14, 0.25, 950);
        break;
      case 'knockout':
        audio.tone(210, 0.35, 'sawtooth', 0.3, 42);
        audio.noise(0.3, 0.28, 700);
        break;
      case 'revive':
        audio.tone(330, 0.14, 'sine', 0.18, 440, 0);
        audio.tone(440, 0.22, 'sine', 0.22, 660, 0.1);
        break;
      case 'clue':
        audio.tone(523, 0.16, 'sine', 0.18, 523, 0);
        audio.tone(659, 0.18, 'sine', 0.18, 659, 0.12);
        audio.tone(784, 0.28, 'triangle', 0.2, 784, 0.24);
        audio.tone(1046, 0.45, 'sine', 0.16, 1046, 0.36);
        break;
      case 'moralLock':
        audio.tone(293, 0.1, 'triangle', 0.2, 220);
        break;
      case 'moralReveal':
        audio.tone(146, 0.55, 'sawtooth', 0.24, 138);
        audio.tone(440, 0.35, 'sine', 0.18, 415, 0.06);
        break;
      case 'dawn':
        audio.tone(261, 0.4, 'sine', 0.2, 261, 0);
        audio.tone(329, 0.4, 'sine', 0.2, 329, 0.15);
        audio.tone(392, 0.45, 'sine', 0.22, 392, 0.3);
        audio.tone(523, 0.9, 'triangle', 0.26, 523, 0.45);
        break;
      case 'lampSlide':
        audio.noise(0.24, 0.24, 1700);
        audio.tone(210, 0.22, 'triangle', 0.22, 115);
        break;
      case 'sleeperWake':
        audio.tone(88, 0.55, 'sawtooth', 0.34, 42);
        audio.noise(0.45, 0.32, 750);
        break;
      case 'overrideSeal':
        audio.tone(220, 0.18, 'sawtooth', 0.25, 440, 0);
        audio.tone(660, 0.32, 'square', 0.2, 587, 0.08);
        break;
      case 'whisper':
        audio.noise(0.32, 0.16, 3200);
        audio.tone(820, 0.22, 'sine', 0.06, 540);
        break;
    }
  }
}

export const horrorAudio = new HorrorAudioEngine();
