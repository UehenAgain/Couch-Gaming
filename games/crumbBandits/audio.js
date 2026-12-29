// games/crumbBandits/audio.js — Sneaky Pizzicato Heist Soundtrack & Cartoon Foley SFX

import { audio } from '../../core/audio.js';

// Playful sneaking cartoon heist bassline (Pink Panther / Luigi's Mansion pizzicato vibe!)
const SNEAK_BASS = [
  45, 0, 0, 48,  50, 0, 51, 0,   52, 0, 0, 0,   48, 0, 45, 0,
  45, 0, 0, 48,  50, 0, 55, 0,   52, 0, 0, 48,  45, 0, 0,  0,
];
const SNEAK_PLUCK = [
  0, 0, 69, 0,   0, 72, 0, 75,   76, 0, 0, 72,  0, 0, 69, 0,
  0, 0, 72, 0,   74, 0, 79, 0,   76, 0, 72, 0,  69, 0, 0, 0,
];

const CHASE_LEAD = [
  69, 72, 76, 72,  79, 0, 76, 72,  74, 77, 81, 77,  76, 0, 72, 69,
];

function midiHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

class HeistMusic {
  constructor() {
    this.timer = null;
    this.mode = 'off'; // 'off' | 'sneak' | 'chase'
    this.paused = false;
    this.step = 0;
  }

  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.step = 0;
    this.restart();
  }

  setPaused(p) { this.paused = !!p; }

  stop() {
    this.mode = 'off';
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  restart() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.mode === 'off') return;
    const ms = this.mode === 'chase' ? 115 : 190;
    this.timer = setInterval(() => this.tick(), ms);
  }

  tick() {
    if (this.paused || audio.muted || this.mode === 'off') return;
    audio.unlock();
    if (!audio.ctx || !audio.masterGain || audio.ctx.state !== 'running') return;

    const isChase = this.mode === 'chase';
    if (isChase) {
      const n = CHASE_LEAD[this.step % CHASE_LEAD.length];
      if (n > 0) audio.tone(midiHz(n), 0.08, 'triangle', 0.09, midiHz(n));
      if (this.step % 2 === 0) {
        audio.tone(midiHz(45 + ((this.step >> 1) % 4) * 3), 0.09, 'sine', 0.11);
      }
      if (this.step % 2 === 1) audio.noise(0.03, 0.03, 4500);
    } else {
      const b = SNEAK_BASS[this.step % SNEAK_BASS.length];
      const p = SNEAK_PLUCK[this.step % SNEAK_PLUCK.length];
      if (b > 0) audio.tone(midiHz(b), 0.12, 'triangle', 0.1, midiHz(b) * 0.99);
      if (p > 0) audio.tone(midiHz(p), 0.09, 'sine', 0.065);
      if (this.step % 4 === 2) audio.noise(0.025, 0.018, 5200);
    }
    this.step++;
  }
}

export const heistMusic = new HeistMusic();

export function playBanditSfx(name) {
  if (audio.muted) return;
  switch (name) {
    case 'munch':
      audio.noise(0.055, 0.18, 2800);
      audio.tone(360 + Math.random() * 140, 0.045, 'triangle', 0.14, 240);
      break;
    case 'cookieDone':
      audio.tone(523, 0.06, 'triangle', 0.2, 523, 0);
      audio.tone(659, 0.06, 'triangle', 0.2, 659, 0.05);
      audio.tone(784, 0.14, 'triangle', 0.22, 1046, 0.1);
      break;
    case 'sugarRush':
      audio.tone(587, 0.07, 'square', 0.16, 880, 0);
      audio.tone(880, 0.07, 'square', 0.16, 1174, 0.06);
      audio.tone(1174, 0.18, 'triangle', 0.2, 1568, 0.12);
      break;
    case 'netSwipe':
      audio.noise(0.11, 0.24, 2100);
      audio.tone(320, 0.09, 'triangle', 0.16, 140);
      break;
    case 'caught':
      audio.tone(580, 0.08, 'sawtooth', 0.22, 260, 0);
      audio.tone(260, 0.18, 'sawtooth', 0.24, 150, 0.07);
      break;
    case 'caged':
      audio.tone(180, 0.16, 'square', 0.26, 95);
      audio.noise(0.14, 0.28, 1200);
      break;
    case 'rescue':
      audio.tone(440, 0.07, 'triangle', 0.2, 554, 0);
      audio.tone(554, 0.07, 'triangle', 0.2, 659, 0.06);
      audio.tone(659, 0.18, 'triangle', 0.24, 880, 0.12);
      break;
    case 'ventEnter':
      audio.tone(260, 0.07, 'square', 0.14, 180);
      audio.noise(0.06, 0.15, 1600);
      break;
    case 'ventClank':
      audio.tone(310, 0.06, 'square', 0.16, 190);
      audio.noise(0.05, 0.14, 1900);
      break;
    case 'clampBolt':
      audio.tone(220, 0.08, 'square', 0.24, 110);
      audio.tone(150, 0.12, 'sawtooth', 0.22, 85, 0.06);
      audio.noise(0.1, 0.24, 1300);
      break;
    case 'unscrewTick':
      // Metallic ratcheting wrench/claw unscrewing click!
      audio.tone(720 + Math.random() * 180, 0.04, 'square', 0.16, 480);
      audio.noise(0.035, 0.15, 3400);
      break;
    case 'clampOff':
      audio.tone(520, 0.08, 'triangle', 0.22, 260, 0);
      audio.noise(0.12, 0.24, 1500, 0.04);
      break;
    case 'hide':
      audio.noise(0.08, 0.14, 1200);
      audio.tone(300, 0.06, 'sine', 0.12, 210);
      break;
    case 'sneeze':
      audio.noise(0.16, 0.28, 3600);
      audio.tone(680, 0.11, 'triangle', 0.18, 220);
      break;
    case 'flourBomb':
      audio.noise(0.28, 0.32, 1600);
      audio.tone(220, 0.14, 'sine', 0.2, 80);
      break;
    case 'pieTin':
      audio.tone(920, 0.14, 'square', 0.2, 640, 0);
      audio.tone(1140, 0.18, 'triangle', 0.18, 780, 0.07);
      audio.noise(0.14, 0.22, 3200);
      break;
    case 'strobe':
      audio.tone(1280, 0.07, 'sine', 0.16, 620);
      break;
    case 'trapSet':
      audio.tone(420, 0.07, 'square', 0.18, 280);
      break;
    case 'trapSnap':
      audio.tone(190, 0.1, 'sawtooth', 0.28, 80);
      audio.noise(0.1, 0.26, 2200);
      break;
    case 'switch':
      audio.tone(520, 0.05, 'triangle', 0.16, 740);
      break;
    case 'broomJam':
      audio.tone(240, 0.08, 'triangle', 0.24, 150);
      audio.noise(0.08, 0.2, 1400);
      break;
    case 'doorShake':
      audio.tone(130 + Math.random() * 35, 0.1, 'square', 0.26, 65);
      audio.noise(0.11, 0.26, 950);
      break;
    case 'broomFall':
      audio.tone(360, 0.06, 'triangle', 0.2, 180, 0);
      audio.tone(240, 0.08, 'triangle', 0.2, 120, 0.07);
      audio.noise(0.14, 0.24, 1700, 0.02);
      break;
    case 'win':
      audio.tone(523, 0.1, 'triangle', 0.22, 523, 0);
      audio.tone(659, 0.1, 'triangle', 0.22, 659, 0.1);
      audio.tone(784, 0.1, 'triangle', 0.22, 784, 0.2);
      audio.tone(1046, 0.32, 'triangle', 0.26, 1046, 0.3);
      break;
  }
}
