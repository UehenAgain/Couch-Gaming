// games/goldFront/voxel.js — A tiny pre-render studio, the way 1995 did it: solid models, one lamp, baked to sprites.

import { TEAMS } from './data.js';
import { hash } from './map.js';

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w); c.height = Math.max(1, h);
  return c;
}

// Materials: colour plus an optional texture that nudges brightness per voxel. t1/t2 take the team colour.
const stripe = (n, lo) => (v) => (v % n === 0 ? lo : 1);
const MATS = {
  t1: { team: 0 }, t2: { team: 1 },
  steel: { c: [148, 150, 152] }, iron: { c: [92, 94, 100] }, dark: { c: [44, 42, 46] }, black: { c: [22, 20, 24] },
  track: { c: [66, 60, 56], f: (x) => (x % 5 < 2 ? 0.6 : 1.1) },
  tyre: { c: [46, 43, 42] }, hub: { c: [168, 150, 110] },
  olive: { c: [122, 112, 72] }, khaki: { c: [168, 142, 92] },
  sand: { c: [214, 180, 122], n: 0.1 }, adobe: { c: [206, 158, 104], n: 0.09 }, adobe2: { c: [176, 124, 78], n: 0.09 },
  concrete: { c: [158, 150, 134], n: 0.08 }, pad: { c: [138, 122, 98], n: 0.14 },
  brick: { c: [158, 78, 52], f: (x, y, z) => (z % 4 === 0 || (x + y + (((z / 4) | 0) % 2) * 4) % 8 === 0 ? 0.74 : 1), n: 0.08 },
  plank: { c: [152, 104, 60], f: (x, y, z) => stripe(5, 0.7)(x + y), n: 0.14 },
  plankH: { c: [138, 92, 54], f: (x, y, z) => stripe(4, 0.68)(z), n: 0.14 },
  floor: { c: [130, 92, 56], f: (x) => stripe(6, 0.72)(x), n: 0.12 },
  tin: { c: [166, 160, 146], f: (x) => [1.12, 1, 0.8][x % 3], n: 0.05 },
  rust: { c: [164, 98, 58], f: (x) => [1.1, 1, 0.8][x % 3], n: 0.18 },
  roof: { team: 1, f: (x, y) => (y % 4 === 0 ? 0.78 : 1), n: 0.07 },
  bag: { c: [190, 160, 106], f: (x, y, z) => ((x + y + (((z / 3) | 0) % 2) * 4) % 8 === 0 || z % 3 === 0 ? 0.72 : 1), n: 0.08 },
  gold: { c: [250, 196, 48], n: 0.4, glow: 0.25 }, glass: { c: [110, 190, 200], glow: 0.2 }, lamp: { c: [255, 226, 130], glow: 0.9 },
  hazard: { c: [236, 186, 44], f: (x, y, z) => ((x + z) % 8 < 4 ? 1 : 0.18) }, white: { c: [232, 226, 210] },
  skin: { c: [222, 166, 118] }, denim: { c: [84, 92, 122] }, brown: { c: [104, 70, 44] }, yellow: { c: [240, 192, 54] },
};
const NAMES = Object.keys(MATS);
const ID = Object.fromEntries(NAMES.map((n, i) => [n, i + 1]));

export class Vox {
  // cx, cy: the pivot, which lands on the unit's position
  constructor(w, d, h, cx = w / 2, cy = d / 2) { this.w = w; this.d = d; this.h = h; this.cx = cx; this.cy = cy; this.v = new Uint8Array(w * d * h); }
  set(x, y, z, m) {
    x |= 0; y |= 0; z |= 0;
    if (x < 0 || y < 0 || z < 0 || x >= this.w || y >= this.d || z >= this.h) return;
    this.v[(z * this.d + y) * this.w + x] = m ? ID[m] : 0;
  }
  at(x, y, z) { return x < 0 || y < 0 || z < 0 || x >= this.w || y >= this.d || z >= this.h ? 0 : this.v[(z * this.d + y) * this.w + x]; }
  // half-open boxes: x0 <= x < x1
  box(x0, y0, z0, x1, y1, z1, m) { for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) this.set(x, y, z, m); return this; }
  cyl(cx, cy, r, z0, z1, m, r2 = r) {
    for (let z = z0; z < z1; z++) { const q = r + (r2 - r) * ((z - z0) / Math.max(1, z1 - z0 - 1)); for (let y = Math.floor(cy - q); y <= cy + q; y++) for (let x = Math.floor(cx - q); x <= cx + q; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= q * q) this.set(x, y, z, m); }
    return this;
  }
  wheel(cx, cz, r, y0, y1, m, hub) {
    for (let y = y0; y < y1; y++) for (let z = Math.floor(cz - r); z <= cz + r; z++) for (let x = Math.floor(cx - r); x <= cx + r; x++) { const q = (x + 0.5 - cx) ** 2 + (z + 0.5 - cz) ** 2; if (q <= r * r) this.set(x, y, z, hub && q < r * r * 0.22 && (y === y0 || y === y1 - 1) ? hub : m); }
    return this;
  }
  pipe(cy, cz, r, x0, x1, m) { for (let x = x0; x < x1; x++) for (let z = Math.floor(cz - r); z <= cz + r; z++) for (let y = Math.floor(cy - r); y <= cy + r; y++) if ((y + 0.5 - cy) ** 2 + (z + 0.5 - cz) ** 2 <= r * r) this.set(x, y, z, m); return this; }
  dome(cx, cy, r, z0, m, sq = 1) { for (let z = 0; z <= r * sq; z++) { const q = Math.sqrt(Math.max(0, r * r - (z / sq) ** 2)); this.cyl(cx, cy, q, z0 + z, z0 + z + 1, m); } return this; }
  // pitched roof with the ridge running left to right
  gable(x0, y0, x1, y1, z0, rise, m, end) {
    const mid = (y0 + y1) / 2;
    for (let y = y0; y < y1; y++) { const t = Math.round(rise * (1 - Math.abs(y + 0.5 - mid) / (mid - y0))); for (let z = 0; z <= t; z++) for (let x = x0; x < x1; x++) this.set(x, y, z0 + z, z >= t - 1 ? m : end); }
    return this;
  }
}

// ============================================================================
// THE LAMP
// ============================================================================
const LIGHT = [-0.52, -0.38, 0.76];
// Surface list for a model: position, material, smoothed normal
function surface(m) {
  if (m.surf) return m.surf;
  const out = [];
  for (let z = 0; z < m.h; z++) for (let y = 0; y < m.d; y++) for (let x = 0; x < m.w; x++) {
    const id = m.v[(z * m.d + y) * m.w + x];
    if (!id) continue;
    if (m.at(x - 1, y, z) && m.at(x + 1, y, z) && m.at(x, y - 1, z) && m.at(x, y + 1, z) && m.at(x, y, z + 1)) continue;
    let nx = 0, ny = 0, nz = 0;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      if ((i || j || k) && !m.at(x + i, y + j, z + k)) { const w = Math.abs(i) + Math.abs(j) + Math.abs(k) === 1 ? 2.4 : 0.7; nx += i * w; ny += j * w; nz += k * w; }
    }
    if (z === 0) nz = Math.max(0, nz);
    const l = Math.hypot(nx, ny, nz) || 1;
    out.push(x, y, z, id, nx / l, ny / l, nz / l);
  }
  return (m.surf = out);
}

// Bake one view. Returns { c, ox, oy } where (ox, oy) is the ground point under the pivot.
// The shadow is its own canvas so it can sit under everything.
export function bake(m, { team = 0, angle = 0, scale = 1, outline = true, shadow = true } = {}) {
  const s = surface(m), ca = Math.cos(angle), sa = Math.sin(angle);
  const R = angle || scale !== 1 ? Math.ceil(Math.hypot(Math.max(m.cx, m.w - m.cx), Math.max(m.cy, m.d - m.cy)) * scale) + 2 : 0;
  const left = R || Math.ceil(m.cx) + 2, right = R || Math.ceil(m.w - m.cx) + 2;
  const up = (R || Math.ceil(m.cy) + 1) + Math.ceil(m.h * scale) + 1, down = R || Math.ceil(m.d - m.cy) + 2;
  const W = left + right, H = up + down;
  const px = new Uint8ClampedArray(W * H * 4), dep = new Float32Array(W * H).fill(-1e9);
  // the lamp turned into model space, for self shadowing
  const lx = LIGHT[0] * ca + LIGHT[1] * sa, ly = -LIGHT[0] * sa + LIGHT[1] * ca, lz = LIGHT[2];
  const reach = Math.min(26, m.h * 1.2);
  for (let i = 0; i < s.length; i += 7) {
    const x = s[i], y = s[i + 1], z = s[i + 2], mt = MATS[NAMES[s[i + 3] - 1]];
    const dx = x + 0.5 - m.cx, dy = y + 0.5 - m.cy;
    const rx = (dx * ca - dy * sa) * scale, ry = (dx * sa + dy * ca) * scale;
    const X = Math.floor(rx + left), Y = Math.floor(ry - z * scale + up);
    const j = Y * W + X, q = ry + z * scale;
    if (q <= dep[j]) continue;
    dep[j] = q;
    let lit = Math.max(0, s[i + 4] * lx + s[i + 5] * ly + s[i + 6] * lz);
    if (lit > 0.05) for (let k = 2; k < reach; k += 1.5) if (m.at(Math.floor(x + 0.5 + lx * k), Math.floor(y + 0.5 + ly * k), Math.floor(z + 0.5 + lz * k))) { lit *= 0.25; break; }
    let b = 0.5 + 0.72 * lit + Math.min(0.08, z * 0.004);
    if (scale === 1 && s[i + 6] > 0.3 && !m.at(x, y + 1, z) && !m.at(x, y, z + 1)) b *= 1.16; // catch the light on edges
    if (mt.f) b *= mt.f(x, y, z);
    if (mt.n) b *= 1 + (hash(x + z * 31, y + z * 17, 5) - 0.5) * 2 * mt.n;
    if (mt.glow) b = Math.max(b, 0.75 + mt.glow * 0.5);
    const c = mt.c || TEAMS[team].ramp[mt.team];
    // cool shadows, warm light, and a coarse palette
    const o = j * 4, cool = b < 0.75 ? 6 : 0;
    px[o] = Math.round((c[0] * b) / 9) * 9; px[o + 1] = Math.round((c[1] * b) / 9) * 9; px[o + 2] = Math.round((c[2] * b + cool) / 9) * 9; px[o + 3] = 255;
  }
  if (outline) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const j = y * W + x;
      if (px[j * 4 + 3]) continue;
      if ((x > 0 && dep[j - 1] > -1e8) || (x < W - 1 && dep[j + 1] > -1e8) || (y > 0 && dep[j - W] > -1e8) || (y < H - 1 && dep[j + W] > -1e8)) { px[j * 4] = 26; px[j * 4 + 1] = 14; px[j * 4 + 2] = 16; px[j * 4 + 3] = 190; }
    }
  }
  const c = makeCanvas(W, H);
  c.getContext('2d').putImageData(new ImageData(px, W, H), 0, 0);
  const out = { c, ox: left, oy: up, sh: null };
  if (shadow) {
    const ext = Math.ceil(m.h * scale * 0.7) + 2, SW = W + ext, SH = left + right + down + ext;
    const sp = new Uint8ClampedArray(SW * SH * 4), sy0 = R || Math.ceil(m.cy) + 2;
    for (let i = 0; i < s.length; i += 7) {
      const dx = s[i] + 0.5 - m.cx, dy = s[i + 1] + 0.5 - m.cy, z = s[i + 2] * scale;
      const X = Math.floor((dx * ca - dy * sa) * scale + left + z * 0.66), Y = Math.floor((dx * sa + dy * ca) * scale + sy0 + z * 0.42);
      if (X < 0 || Y < 0 || X >= SW || Y >= SH) continue;
      const o = (Y * SW + X) * 4;
      sp[o] = 34; sp[o + 1] = 14; sp[o + 2] = 30; sp[o + 3] = 96;
    }
    // close pinholes left by the slant
    for (let y = 1; y < SH - 1; y++) for (let x = 1; x < SW - 1; x++) { const o = (y * SW + x) * 4 + 3; if (!sp[o] && sp[o - 4] && sp[o + 4]) { sp[o] = 96; sp[o - 3] = 34; sp[o - 2] = 14; sp[o - 1] = 30; } }
    const sc = makeCanvas(SW, SH);
    sc.getContext('2d').putImageData(new ImageData(sp, SW, SH), 0, 0);
    out.sh = sc; out.sy = sy0;
  }
  return out;
}
