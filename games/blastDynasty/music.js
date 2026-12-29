// games/blastDynasty/music.js — Procedural 16-Bit SNES/Saturn Battle Soundtrack & Layered SFX

import { audio } from '../../core/audio.js';

// Catchy upbeat 16-bit Bomberman-inspired battle loop (16th-note grid, 64 steps)
// MIDI note numbers (0 = rest)
const LEAD_NORMAL = [
  72, 0, 76, 0, 79, 0, 76, 79,  84, 0, 81, 0, 79, 0, 76, 0,
  74, 0, 77, 0, 81, 0, 79, 77,  76, 0, 72, 0, 74, 0, 0,  0,
  72, 0, 76, 0, 79, 0, 84, 0,   86, 0, 84, 81, 79, 0, 76, 0,
  77, 0, 79, 0, 81, 0, 83, 0,   84, 0, 79, 0, 72, 0, 0,  0,
];

const LEAD_HURRY = [
  76, 79, 83, 79, 84, 0, 83, 79,  81, 0, 79, 76, 74, 0, 76, 0,
  76, 79, 83, 86, 88, 0, 86, 84,  83, 0, 81, 79, 76, 0, 0,  0,
];

const BASS_NORMAL = [
  48, 0, 48, 0, 55, 0, 48, 0,   53, 0, 53, 0, 48, 0, 55, 0,
  50, 0, 50, 0, 55, 0, 50, 0,   48, 0, 52, 0, 55, 0, 55, 0,
  48, 0, 48, 0, 55, 0, 52, 0,   53, 0, 53, 0, 48, 0, 52, 0,
  50, 0, 53, 0, 55, 0, 55, 0,   48, 0, 55, 0, 48, 0, 0,  0,
];

const BASS_HURRY = [
  52, 52, 59, 52, 60, 52, 59, 52,  57, 57, 55, 52, 50, 50, 52, 55,
  52, 52, 59, 62, 64, 59, 62, 60,  59, 57, 55, 52, 52, 0,  59, 0,
];

const ARP_CHORDS = [
  [60, 64, 67], [65, 69, 72], [62, 65, 69], [60, 64, 67],
  [60, 64, 67], [65, 69, 72], [62, 67, 71], [60, 64, 67],
];

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

class BlastMusicEngine {
  constructor() {
    this.timer = null;
    this.step = 0;
    this.mode = 'off'; // 'off' | 'select' | 'battle' | 'hurry'
    this.paused = false;
  }

  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.step = 0;
    this.restartLoop();
  }

  setPaused(p) {
    this.paused = !!p;
  }

  stop() {
    this.mode = 'off';
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  restartLoop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.mode === 'off') return;

    const stepMs = this.mode === 'hurry' ? 102 : this.mode === 'select' ? 155 : 132;
    this.timer = setInterval(() => this.tick(), stepMs);
  }

  tick() {
    if (this.paused || audio.muted || this.mode === 'off') return;
    audio.unlock();
    if (!audio.ctx || !audio.masterGain || audio.ctx.state !== 'running') return;

    const ctx = audio.ctx;
    const now = ctx.currentTime + 0.01;
    const isHurry = this.mode === 'hurry';
    const isSelect = this.mode === 'select';

    const leadSeq = isHurry ? LEAD_HURRY : LEAD_NORMAL;
    const bassSeq = isHurry ? BASS_HURRY : BASS_NORMAL;
    const idx = this.step % leadSeq.length;
    const leadNote = leadSeq[idx];
    const bassNote = bassSeq[idx];

    // Lead synth (bright 16-bit square/pulse with gentle envelope)
    if (leadNote > 0 && !isSelect) {
      this.synthNote(midiToHz(leadNote), now, isHurry ? 0.085 : 0.11, 'square', 0.062);
    }

    // Driving triangle/saw bass
    if (bassNote > 0) {
      this.synthNote(midiToHz(bassNote), now, isHurry ? 0.09 : 0.12, 'triangle', isSelect ? 0.075 : 0.11);
    }

    // Sparkling 16-bit arpeggio accompaniment
    const bar = Math.floor((this.step % 64) / 8);
    const chord = ARP_CHORDS[bar % ARP_CHORDS.length];
    if (this.step % 2 === 0) {
      const arpNote = chord[(this.step >> 1) % chord.length] + (isHurry ? 12 : 0);
      this.synthNote(midiToHz(arpNote), now, 0.07, 'sine', isSelect ? 0.055 : 0.042);
    }

    // Punchy chiptune drums (kick on 0, 4; snare on 2, 6; hi-hat on odd)
    const beat = this.step % 8;
    if (!isSelect) {
      if (beat === 0 || beat === 4 || (isHurry && beat === 6)) {
        this.drumKick(now, 0.12);
      }
      if (beat === 2 || beat === 6) {
        this.drumNoise(now, 0.055, 0.045, 2200);
      } else if (beat % 2 === 1) {
        this.drumNoise(now, 0.025, 0.02, 5500);
      }
    }

    this.step++;
  }

  synthNote(freq, startTime, dur, type, vol) {
    const ctx = audio.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    osc.connect(g);
    g.connect(audio.masterGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.015);
  }

  drumKick(startTime, vol) {
    const ctx = audio.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.08);
    g.gain.setValueAtTime(vol, startTime);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.09);
    osc.connect(g);
    g.connect(audio.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.1);
  }

  drumNoise(startTime, dur, vol, hpFreq) {
    const ctx = audio.ctx;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.setValueAtTime(hpFreq, startTime);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, startTime);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    src.connect(f);
    f.connect(g);
    g.connect(audio.masterGain);
    src.start(startTime);
    src.stop(startTime + dur + 0.01);
  }
}

export const blastMusic = new BlastMusicEngine();

// Layered signature Bomberman SFX
export function playBlastSfx(name, chain = 0) {
  if (audio.muted) return;
  switch (name) {
    case 'plant':
      audio.tone(180, 0.08, 'triangle', 0.25, 110);
      audio.tone(260, 0.05, 'sine', 0.16, 190, 0.02);
      break;
    case 'boom': {
      const pitch = Math.min(1.5, 1 + chain * 0.11);
      audio.tone(135 * pitch, 0.34, 'sawtooth', 0.32, 30);
      audio.tone(92 * pitch, 0.28, 'triangle', 0.28, 28, 0.02);
      audio.noise(0.38, 0.42, 1150);
      break;
    }
    case 'kick':
      audio.tone(240, 0.08, 'square', 0.2, 540);
      audio.noise(0.05, 0.14, 1800);
      break;
    case 'pickupBomb':
      audio.tone(320, 0.07, 'triangle', 0.22, 520);
      break;
    case 'throw':
      audio.tone(360, 0.12, 'triangle', 0.22, 760);
      break;
    case 'bounce':
      audio.tone(290, 0.09, 'sine', 0.24, 520);
      break;
    case 'stun':
      audio.tone(580, 0.08, 'square', 0.2, 440, 0);
      audio.tone(440, 0.08, 'square', 0.2, 660, 0.07);
      audio.tone(660, 0.12, 'square', 0.2, 520, 0.14);
      break;
    case 'powerup':
      audio.tone(523, 0.06, 'square', 0.17, 523, 0);
      audio.tone(659, 0.06, 'square', 0.17, 659, 0.05);
      audio.tone(784, 0.06, 'square', 0.18, 784, 0.10);
      audio.tone(1047, 0.16, 'square', 0.2, 1047, 0.15);
      break;
    case 'curse':
      audio.tone(310, 0.1, 'sawtooth', 0.22, 230, 0);
      audio.tone(230, 0.14, 'sawtooth', 0.22, 150, 0.09);
      break;
    case 'warp':
      audio.tone(320, 0.16, 'sine', 0.2, 1280);
      audio.tone(640, 0.16, 'triangle', 0.14, 160, 0.04);
      break;
    case 'blockSlam':
      audio.tone(110, 0.16, 'square', 0.28, 42);
      audio.noise(0.14, 0.28, 650);
      break;
    case 'hurry':
      audio.tone(660, 0.11, 'square', 0.24, 660, 0);
      audio.tone(880, 0.11, 'square', 0.24, 880, 0.12);
      audio.tone(660, 0.11, 'square', 0.24, 660, 0.24);
      audio.tone(1047, 0.26, 'square', 0.26, 1047, 0.36);
      break;
    case 'ko':
      audio.tone(520, 0.08, 'sawtooth', 0.25, 220, 0);
      audio.tone(280, 0.18, 'sawtooth', 0.26, 95, 0.08);
      audio.noise(0.2, 0.25, 1100, 0.04);
      break;
    case 'shieldBreak':
      audio.tone(980, 0.14, 'triangle', 0.25, 320);
      audio.noise(0.12, 0.2, 3200);
      break;
    case 'roundWin':
      audio.tone(523, 0.09, 'square', 0.2, 523, 0);
      audio.tone(659, 0.09, 'square', 0.2, 659, 0.09);
      audio.tone(784, 0.09, 'square', 0.2, 784, 0.18);
      audio.tone(1047, 0.28, 'square', 0.24, 1047, 0.27);
      break;
  }
}
