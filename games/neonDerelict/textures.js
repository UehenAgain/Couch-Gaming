// games/neonDerelict/textures.js — Chunky 128px procedural station textures.
// RGB is the surface, alpha is how much it glows. Every layer is painted once per window.

import { MAT, MAT_COUNT } from './map.js';

export const TEX = 128;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function surface() {
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = c.height = TEX;
    return c.getContext('2d', { willReadFrequently: true });
  };
  return { c: mk(), g: mk() };
}

// Bevelled plate: light top-left edge, dark bottom-right edge
function plate(c, x, y, w, h, base, hi = 'rgba(255,255,255,0.16)', lo = 'rgba(0,0,0,0.5)') {
  c.fillStyle = base; c.fillRect(x, y, w, h);
  c.fillStyle = hi; c.fillRect(x, y, w, 1); c.fillRect(x, y, 1, h);
  c.fillStyle = lo; c.fillRect(x, y + h - 1, w, 1); c.fillRect(x + w - 1, y, 1, h);
}
function rivet(c, x, y) {
  c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(x, y, 3, 3);
  c.fillStyle = 'rgba(255,255,255,0.32)'; c.fillRect(x, y, 2, 2);
}
function grime(c, r, amount, scratches = 10) {
  for (let i = 0; i < 1500 * amount; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * 0.2})` : `rgba(255,255,255,${r() * 0.07})`;
    c.fillRect((r() * TEX) | 0, (r() * TEX) | 0, 1 + ((r() * 2) | 0), 1);
  }
  for (let i = 0; i < 9 * amount; i++) {
    const x = r() * TEX, y = r() * TEX, s = 8 + r() * 26;
    const g = c.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, `rgba(8,6,14,${0.14 + r() * 0.2})`);
    g.addColorStop(1, 'rgba(8,6,14,0)');
    c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2);
  }
  for (let i = 0; i < scratches; i++) {
    c.fillStyle = `rgba(200,215,235,${0.08 + r() * 0.14})`;
    let x = r() * TEX, y = r() * TEX;
    const dx = r() - 0.5, dy = r() - 0.5;
    for (let k = 0; k < 6 + r() * 18; k++) { c.fillRect(x | 0, y | 0, 1, 1); x += dx; y += dy; }
  }
}
function drips(c, r, n) {
  for (let i = 0; i < n; i++) {
    const x = (r() * TEX) | 0, y = r() * 70, h = 14 + r() * 40;
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(70,34,16,0.34)');
    g.addColorStop(1, 'rgba(70,34,16,0)');
    c.fillStyle = g; c.fillRect(x, y, 1 + r() * 2, h);
  }
}

const PAINT = {
  [MAT.FLOOR](c, g, r) {
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const v = 74 + r() * 14;
      plate(c, x * 64, y * 64, 64, 64, `rgb(${v},${v + 5},${v + 16})`);
      for (const [a, b] of [[4, 4], [57, 4], [4, 57], [57, 57]]) rivet(c, x * 64 + a, y * 64 + b);
    }
    // anti-slip tread on two of the plates
    for (const [ox, oy] of [[0, 0], [64, 64]]) {
      for (let y = 12; y < 54; y += 6) for (let x = 12 + ((y / 6) % 2) * 4; x < 52; x += 8) {
        c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(ox + x, oy + y, 4, 1);
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(ox + x, oy + y + 1, 4, 1);
      }
    }
    grime(c, r, 1.3, 14);
  },
  [MAT.DECK](c, g, r) {
    plate(c, 0, 0, 128, 128, 'rgb(70,68,88)');
    for (let i = 0; i < 4; i++) {
      const v = 72 + r() * 14;
      plate(c, 0, i * 32, i % 2 ? 80 : 48, 32, `rgb(${v},${v - 2},${v + 17})`);
      plate(c, i % 2 ? 80 : 48, i * 32, i % 2 ? 48 : 80, 32, `rgb(${v - 7},${v - 8},${v + 9})`);
      rivet(c, 4, i * 32 + 14); rivet(c, 120, i * 32 + 14);
    }
    grime(c, r, 1.3, 16);
  },
  [MAT.WALL](c, g, r) {
    c.fillStyle = 'rgb(46,48,66)'; c.fillRect(0, 0, 128, 128);
    plate(c, 0, 0, 62, 80, 'rgb(84,88,112)');
    plate(c, 64, 0, 64, 48, 'rgb(76,80,104)');
    plate(c, 64, 50, 64, 30, 'rgb(90,94,120)');
    plate(c, 0, 82, 128, 28, 'rgb(62,65,86)');
    plate(c, 0, 112, 128, 16, 'rgb(48,50,70)');
    for (let x = 6; x < 124; x += 12) { c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(x, 88, 7, 16); c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x, 104, 7, 1); }
    for (const [x, y] of [[4, 4], [55, 4], [4, 72], [55, 72], [68, 4], [120, 4], [68, 40], [120, 40]]) rivet(c, x, y);
    // recessed access hatch
    plate(c, 14, 18, 34, 42, 'rgb(66,69,92)', 'rgba(0,0,0,0.5)', 'rgba(255,255,255,0.16)');
    c.fillStyle = 'rgba(0,0,0,0.5)'; for (let y = 26; y < 52; y += 5) c.fillRect(20, y, 22, 2);
    // small status lamps
    g.fillStyle = '#fff'; g.fillRect(72, 60, 4, 4); g.fillRect(80, 60, 4, 4); g.fillRect(100, 62, 20, 2);
    drips(c, r, 9); grime(c, r, 1.1, 12);
  },
  [MAT.CEIL](c, g, r) {
    c.fillStyle = 'rgb(34,35,50)'; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 4; i++) plate(c, 0, i * 32 + 2, 128, 26, `rgb(${50 + r() * 8},${51 + r() * 8},${70 + r() * 8})`);
    plate(c, 52, 0, 18, 128, 'rgb(42,43,60)');
    grime(c, r, 1.2, 6);
  },
  [MAT.TRIM](c, g, r) {
    plate(c, 0, 0, 128, 128, 'rgb(58,60,80)');
    for (let i = 0; i < 128; i += 32) { plate(c, i, 0, 32, 64, 'rgb(64,67,88)'); plate(c, i, 64, 32, 64, 'rgb(54,57,76)'); rivet(c, i + 14, 6); rivet(c, i + 14, 70); }
    grime(c, r, 0.9, 16);
  },
  [MAT.CRATE](c, g, r) {
    plate(c, 0, 0, 128, 128, 'rgb(106,82,48)');
    plate(c, 10, 10, 108, 108, 'rgb(78,62,42)', 'rgba(0,0,0,0.6)', 'rgba(255,220,160,0.25)');
    for (let i = 0; i < 5; i++) plate(c, 14 + i * 20, 14, 19, 100, `rgb(${92 + r() * 14},${74 + r() * 10},48)`);
    c.save(); c.translate(64, 64); c.rotate(-Math.PI / 4); plate(c, -72, -7, 144, 14, 'rgb(118,92,54)'); c.restore();
    c.fillStyle = 'rgb(106,82,48)'; c.fillRect(0, 0, 128, 10); c.fillRect(0, 118, 128, 10); c.fillRect(0, 0, 10, 128); c.fillRect(118, 0, 10, 128);
    plate(c, 0, 0, 128, 128, 'rgba(0,0,0,0)');
    for (const [x, y] of [[3, 3], [121, 3], [3, 121], [121, 121], [62, 3], [62, 121]]) rivet(c, x, y);
    plate(c, 40, 48, 48, 32, 'rgb(38,38,50)');
    c.font = '900 20px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgb(255,190,70)'; c.fillText('K-7', 64, 65);
    g.font = c.font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillText('K-7', 64, 65);
    grime(c, r, 1.2, 22);
  },
  [MAT.HAZARD](c, g, r) {
    c.fillStyle = 'rgb(206,156,34)'; c.fillRect(0, 0, 128, 128);
    c.fillStyle = 'rgb(26,24,32)';
    for (let i = -128; i < 256; i += 32) { c.beginPath(); c.moveTo(i, 128); c.lineTo(i + 16, 128); c.lineTo(i + 144, 0); c.lineTo(i + 128, 0); c.fill(); }
    grime(c, r, 1.7, 30);
  },
  [MAT.NEON](c, g) {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 128);
    g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
  },
  [MAT.GRATE](c, g, r) {
    c.fillStyle = 'rgb(18,18,28)'; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 8) { plate(c, i, 0, 4, 128, 'rgb(84,90,112)'); }
    for (let i = 0; i < 128; i += 32) plate(c, 0, i, 128, 5, 'rgb(96,102,126)');
    grime(c, r, 0.7, 6);
  },
  [MAT.TECH](c, g, r) {
    plate(c, 0, 0, 128, 128, 'rgb(48,50,70)');
    plate(c, 6, 6, 116, 54, 'rgb(20,22,36)', 'rgba(0,0,0,0.6)', 'rgba(255,255,255,0.18)');
    for (let y = 12; y < 54; y += 5) {
      let x = 12;
      while (x < 112) {
        const w = 2 + r() * 14;
        if (r() < 0.62) { c.fillStyle = 'rgb(150,240,255)'; c.fillRect(x, y, w, 2); g.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.6})`; g.fillRect(x, y, w, 2); }
        x += w + 3;
      }
    }
    for (let i = 0; i < 4; i++) {
      plate(c, 6 + i * 30, 68, 26, 52, 'rgb(62,65,88)');
      c.fillStyle = 'rgba(0,0,0,0.6)'; for (let y = 84; y < 114; y += 5) c.fillRect(10 + i * 30, y, 18, 2);
      const on = r() < 0.6 ? 'rgb(255,120,120)' : 'rgb(120,255,190)';
      c.fillStyle = on; c.fillRect(10 + i * 30, 73, 5, 4); g.fillStyle = '#fff'; g.fillRect(10 + i * 30, 73, 5, 4);
    }
    grime(c, r, 0.8, 8);
  },
  [MAT.PAD](c, g, r) {
    plate(c, 0, 0, 128, 128, 'rgb(40,42,60)');
    grime(c, r, 0.6, 6);
    for (const k of [c, g]) {
      k.strokeStyle = '#fff'; k.lineWidth = 6;
      k.strokeRect(9, 9, 110, 110);
      k.lineWidth = 9; k.lineJoin = 'miter';
      for (const y of [92, 68, 44]) { k.beginPath(); k.moveTo(38, y); k.lineTo(64, y - 22); k.lineTo(90, y); k.stroke(); }
    }
  },
};

function sign(top, bottom, small) {
  return (c, g, r) => {
    plate(c, 0, 0, 128, 128, 'rgb(22,23,36)');
    grime(c, r, 0.7, 10);
    for (const k of [c, g]) {
      k.fillStyle = '#fff'; k.strokeStyle = '#fff'; k.lineWidth = 3;
      k.strokeRect(5, 8, 118, 112);
      k.textAlign = 'center'; k.textBaseline = 'middle';
      k.font = `900 ${small ? 30 : 36}px "Arial Black", Arial, sans-serif`;
      k.fillText(top, 64, 46, 108);
      k.fillRect(16, 72, 96, 3);
      k.font = '700 24px Arial, sans-serif';
      k.fillText(bottom, 64, 95, 104);
    }
  };
}
PAINT[MAT.SIGN_E] = sign('EAST', 'CRYO BAY');
PAINT[MAT.SIGN_W] = sign('WEST', 'HABITAT');
PAINT[MAT.SIGN_CORE] = sign('CORE', 'NO ENTRY');
PAINT[MAT.SIGN_NAME] = sign('DERELICT', 'STATION 9', true);

export function paintLayers() {
  const out = new Uint8Array(TEX * TEX * 4 * MAT_COUNT);
  for (let i = 0; i < MAT_COUNT; i++) {
    const { c, g } = surface();
    PAINT[i](c, g, rng(991 + i * 77));
    const a = c.getImageData(0, 0, TEX, TEX).data, b = g.getImageData(0, 0, TEX, TEX).data;
    const base = i * TEX * TEX * 4;
    for (let k = 0; k < a.length; k += 4) {
      out[base + k] = a[k]; out[base + k + 1] = a[k + 1]; out[base + k + 2] = a[k + 2];
      out[base + k + 3] = b[k + 3];
    }
  }
  return out;
}
