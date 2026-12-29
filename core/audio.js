// core/audio.js — Procedural Web Audio API sound engine with distinct palettes per game

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterGain = null;
    this.volume = 0.35;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  tone(freq, dur = 0.1, type = 'sine', vol = 0.3, freqEnd = null, delay = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + Math.min(0.012, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noise(dur = 0.12, vol = 0.25, cutoff = 1800, delay = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + delay;
    const sr = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * dur));
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.25), now + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  play(name) {
    if (this.muted) return;
    switch (name) {
      case 'menuMove':
        this.tone(420, 0.05, 'triangle', 0.18, 520);
        break;
      case 'menuSelect':
        this.tone(440, 0.07, 'square', 0.16, 660, 0);
        this.tone(660, 0.12, 'triangle', 0.22, 880, 0.05);
        break;
      case 'menuBack':
        this.tone(440, 0.08, 'triangle', 0.18, 280);
        break;
      case 'countdown':
        this.tone(520, 0.11, 'square', 0.2, 500);
        break;
      case 'go':
        this.tone(780, 0.12, 'sawtooth', 0.22, 1040, 0);
        this.tone(1040, 0.22, 'triangle', 0.24, 1320, 0.06);
        break;
      case 'boost':
        this.tone(240, 0.22, 'sawtooth', 0.22, 740);
        this.noise(0.18, 0.14, 2400);
        break;
      case 'drift':
        this.noise(0.08, 0.07, 1100);
        break;
      case 'lap':
        this.tone(587, 0.09, 'triangle', 0.24, 587, 0);
        this.tone(880, 0.16, 'triangle', 0.26, 1174, 0.08);
        break;
      case 'shoot':
        this.tone(680, 0.07, 'square', 0.16, 190);
        break;
      case 'silenced':
        this.noise(0.06, 0.22, 2200);
        this.tone(260, 0.05, 'triangle', 0.15, 90);
        break;
      case 'tankFire':
        this.tone(170, 0.16, 'sawtooth', 0.3, 48);
        this.noise(0.18, 0.32, 950);
        break;
      case 'ricochet':
        this.tone(1100, 0.09, 'sine', 0.2, 480);
        break;
      case 'laser':
        this.tone(920, 0.08, 'sawtooth', 0.14, 340);
        break;
      case 'hit':
        this.tone(220, 0.09, 'square', 0.22, 85);
        this.noise(0.08, 0.18, 1200);
        break;
      case 'explode':
        this.tone(130, 0.32, 'sawtooth', 0.32, 32);
        this.noise(0.36, 0.38, 700);
        break;
      case 'pickup':
        this.tone(523, 0.07, 'sine', 0.2, 784, 0);
        this.tone(784, 0.11, 'sine', 0.22, 1046, 0.06);
        break;
      case 'ping':
        this.tone(980, 0.22, 'sine', 0.18, 620);
        break;
      case 'dash':
        this.tone(320, 0.09, 'triangle', 0.18, 640);
        this.noise(0.08, 0.12, 2000);
        break;
      case 'puckHit':
        this.tone(420, 0.05, 'triangle', 0.26, 210);
        break;
      case 'wallBounce':
        this.tone(310, 0.04, 'sine', 0.18, 180);
        break;
      case 'goal':
        this.tone(261, 0.16, 'sawtooth', 0.26, 261, 0);
        this.tone(329, 0.16, 'sawtooth', 0.26, 329, 0.11);
        this.tone(392, 0.18, 'sawtooth', 0.28, 392, 0.22);
        this.tone(523, 0.34, 'triangle', 0.3, 523, 0.34);
        break;
      case 'revive':
        this.tone(440, 0.1, 'sine', 0.2, 554, 0);
        this.tone(554, 0.1, 'sine', 0.2, 659, 0.09);
        this.tone(659, 0.18, 'sine', 0.24, 880, 0.18);
        break;
      case 'win':
        this.tone(523, 0.11, 'triangle', 0.25, 523, 0);
        this.tone(659, 0.11, 'triangle', 0.25, 659, 0.11);
        this.tone(784, 0.11, 'triangle', 0.25, 784, 0.22);
        this.tone(1046, 0.35, 'triangle', 0.28, 1046, 0.33);
        break;
      case 'lose':
        this.tone(392, 0.15, 'sawtooth', 0.2, 349, 0);
        this.tone(349, 0.15, 'sawtooth', 0.2, 293, 0.16);
        this.tone(261, 0.32, 'sawtooth', 0.22, 185, 0.32);
        break;
      case 'nesJump':
        this.tone(240, 0.12, 'square', 0.17, 620);
        break;
      case 'nesBump':
        this.tone(160, 0.08, 'square', 0.24, 75);
        this.noise(0.06, 0.14, 900);
        break;
      case 'nesCoin':
        this.tone(988, 0.07, 'square', 0.18, 988, 0);
        this.tone(1319, 0.24, 'square', 0.2, 1319, 0.065);
        break;
      case 'nesPow':
        this.tone(180, 0.28, 'square', 0.28, 45);
        this.noise(0.32, 0.35, 850);
        break;
      case 'nesKick':
        this.tone(520, 0.06, 'square', 0.22, 220, 0);
        this.tone(720, 0.08, 'square', 0.18, 960, 0.04);
        break;
      case 'nesStomp':
        this.tone(620, 0.06, 'square', 0.22, 320, 0);
        this.tone(420, 0.09, 'square', 0.22, 880, 0.05);
        break;
      case 'nesHurt':
        this.tone(480, 0.08, 'square', 0.22, 240, 0);
        this.tone(240, 0.14, 'square', 0.22, 110, 0.08);
        break;
      case 'nesPipe':
        this.tone(440, 0.05, 'square', 0.14, 220, 0);
        this.tone(330, 0.05, 'square', 0.14, 165, 0.06);
        this.tone(220, 0.07, 'square', 0.14, 110, 0.12);
        break;
    }
  }
}

export const audio = new SoundEngine();
