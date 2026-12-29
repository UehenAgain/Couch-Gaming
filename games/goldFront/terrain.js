// games/goldFront/terrain.js — Paints the whole desert once per window: dithered sand, stepped mesas, the gulch.

import { T } from './data.js';
import { MW, MH, WORLD_W, WORLD_H, terrain, MESA, GULCH, BRIDGE, SAND, PROPS, GOLD, HQ_SPOTS, goldAt, hash } from './map.js';
import { makeCanvas } from './voxel.js';
import { building } from './models.js';

const hex = (l) => l.map((h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]);
const SANDS = hex(['5c3a22', '784d2b', '936236', 'aa7741', 'bd8a4d', 'cc9b5b', 'd9ac6b', 'e5bf80', 'f0d39a']);
const ROCKS = hex(['2f1518', '4a211d', '672f24', '843f2b', 'a05234', 'b96841', 'cd8153', 'de9d6c', 'ecb98a']);
const RIVER = hex(['123038', '17424a', '1f5a5e', '2c7672', '46948a', '7fbcaa']);
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);

function noise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const isA = (cx, cy, k) => { const v = terrain[Math.max(0, Math.min(MH - 1, cy)) * MW + Math.max(0, Math.min(MW - 1, cx))]; return v === k || (k === GULCH && v === BRIDGE) ? 1 : 0; };
// Rounded version of the tile mask: above 0.5 is inside
function mask(x, y, k) {
  const wob = (noise(x / 9, y / 9, 7) - 0.5) * 9, wob2 = (noise(x / 9 + 40, y / 9, 8) - 0.5) * 9;
  const gx = (x + wob) / T - 0.5, gy = (y + wob2) / T - 0.5, xi = Math.floor(gx), yi = Math.floor(gy), fx = gx - xi, fy = gy - yi;
  const a = isA(xi, yi, k), b = isA(xi + 1, yi, k), c = isA(xi, yi + 1, k), d = isA(xi + 1, yi + 1, k);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const RISE = 22, SHIFT = 9, PIT = 20;
function height(x, y) {
  const m = mask(x, y - SHIFT, MESA);
  if (m <= 0.5) return 0;
  const k = Math.min(1, (m - 0.5) * 3.4);
  return Math.round((k < 0.34 ? 0.45 : k < 0.6 ? 0.75 : 1) * RISE + (noise(x / 5, y / 5, 21) - 0.5) * 3); // stepped ledges
}

// Which tiles need the slow maths
const near = new Uint8Array(MW * MH);
for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) for (let j = -2; j <= 1; j++) for (let i = -2; i <= 1; i++) {
  const v = terrain[Math.max(0, Math.min(MH - 1, y + j)) * MW + Math.max(0, Math.min(MW - 1, x + i))];
  if (v === MESA) near[y * MW + x] |= 1;
  if (v === GULCH || v === BRIDGE) near[y * MW + x] |= 2;
}
for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) for (const [i, j] of [[1, 0], [0, 1], [1, 1]]) {
  const v = terrain[Math.min(MH - 1, y + j) * MW + Math.min(MW - 1, x + i)];
  if (v === MESA) near[y * MW + x] |= 1;
  if (v === GULCH || v === BRIDGE) near[y * MW + x] |= 2;
}

const ROWS = 4; // tile rows painted per step
export class Ground {
  constructor() { this.canvas = makeCanvas(WORLD_W, WORLD_H); this.g = this.canvas.getContext('2d'); this.row = 0; this.mini = null; }
  get progress() { return this.row / MH; }
  // Paint a few rows; true once everything is done
  warm() {
    if (this.mini) return true;
    const end = performance.now() + 26;
    while (this.row < MH && performance.now() < end) { this.strip(this.row, Math.min(MH, this.row + ROWS)); this.row += ROWS; }
    if (this.row < MH) return false;
    this.details();
    this.mini = makeCanvas(MW, MH);
    const m = this.mini.getContext('2d');
    m.imageSmoothingEnabled = true; m.imageSmoothingQuality = 'high';
    m.drawImage(this.canvas, 0, 0, MW, MH);
    return true;
  }

  strip(r0, r1) {
    const y0 = r0 * T, y1 = r1 * T, H = y1 - y0, img = this.g.createImageData(WORLD_W, H), px = img.data;
    const put = (x, y, ramp, v) => {
      if (y < y0 || y >= y1) return;
      const c = ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(v + BAYER[(y & 3) * 4 + (x & 3)] * 0.95)))], o = ((y - y0) * WORLD_W + x) * 4;
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
    };
    for (let x = 0; x < WORLD_W; x++) {
      const cx = (x / T) | 0;
      const from = Math.max(0, y0 - PIT - 4);
      let pit = mask(x, from, GULCH) > 0.5 ? PIT + 30 : 0; // already over open water when the strip starts
      // look a little above and below the strip: cliffs lean over its edges
      for (let y = from; y < y1 + RISE + 4; y++) {
        const n = near[Math.min(MH - 1, (y / T) | 0) * MW + cx];
        if (n & 2) {
          const m = mask(x, y, GULCH);
          if (m > 0.5) {
            pit++;
            if (pit <= PIT) put(x, y, ROCKS, 5.6 - pit * 0.22 + (((pit + Math.floor(noise(x / 14, 3, 5) * 5)) % 6) < 2 ? -1.2 : 0.4) + (noise(x / 3, y / 5, 9) - 0.5) * 1.6);
            else {
              const w = noise(x / 16 + y / 30, y / 6, 12) * 3.4 + noise(x / 5, y / 3, 13) * 1.2 + (m < 0.62 ? 1.4 : 0) - (pit < PIT + 7 ? 1.4 : 0);
              put(x, y, RIVER, w);
            }
            continue;
          }
          pit = 0;
        }
        if (y >= y0 - 1 || (n & 1)) {
          const h = n & 1 ? height(x, y) : 0;
          if (h > 0) {
            const hl = height(x - 2, y), hr = height(x + 2, y), hb = n & 2 && mask(x, y + 1, GULCH) > 0.5 ? 0 : height(x, y + 1);
            put(x, y - h, ROCKS, 5.9 + (hr - hl) * -0.02 + (h - hl) * 0.22 - (h - hr) * 0.12 + (noise(x / 13, y / 13, 2) - 0.5) * 2.2 + (noise(x / 2.5, y / 2.5, 3) - 0.5) * 1.1);
            // cliff face down to whatever is in front
            for (let q = y - h + 1; q <= y - Math.max(0, hb); q++) {
              const z = y - q;
              put(x, q, ROCKS, 2.7 + (((z + Math.floor(noise(x / 18, y / 40, 4) * 5)) % 7) < 2 ? -1 : 0.5) + (hr < h ? -0.7 : 0) + (hl < h ? 0.7 : 0) + (noise(x / 3, q / 7, 6) - 0.5) * 1.8 + z * 0.04);
            }
            continue;
          }
          if (y < y0 || y >= y1) continue;
          const big = noise(x / 90, y / 90, 1), mid = noise(x / 26, y / 26, 2);
          let v = 4.7 + (big - 0.5) * 2.8 + (mid - 0.5) * 1.6 + Math.sin((x * 0.35 + y) * 0.34 + big * 26 + mid * 5) * 0.42 * (0.4 + big) + (hash(x, y, 1) - 0.5) * 0.7;
          if (n & 1) { // shade from the mesas
            for (let k = 2; k < 22; k += 3) if (height(x - k, Math.round(y - k * 0.55)) > k * 0.95) { v -= 2; break; }
          }
          if (n & 2) { const m = mask(x, y, GULCH); if (m > 0.32) v += m > 0.44 ? 1.4 : -0.5; }
          put(x, y, SANDS, v);
        }
      }
    }
    this.g.putImageData(img, 0, y0);
  }

  details() {
    const g = this.g;
    // wheel ruts from each base to its gold and toward the bridge
    g.lineCap = 'round';
    g.save();
    g.beginPath();
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (!(near[y * MW + x] & 1)) g.rect(x * T, y * T, T, T);
    g.clip(); // no tracks up the cliffs
    const rut = (pts) => {
      for (const off of [-4, 4]) for (const [w, a] of [[3, 0.13], [1.4, 0.2]]) {
        g.strokeStyle = `rgba(70,38,20,${a})`; g.lineWidth = w;
        for (const flip of [0, 1]) {
          g.beginPath();
          pts.forEach(([x, y], i) => { const X = (flip ? MW - x : x) * T, Y = (flip ? MH - y : y) * T + off; if (!i) g.moveTo(X, Y); else { const [px, py] = pts[i - 1], PX = (flip ? MW - px : px) * T, PY = (flip ? MH - py : py) * T + off; g.quadraticCurveTo(PX + (X - PX) * 0.2, Y, X, Y); } });
          g.stroke();
        }
      }
    };
    rut([[12, 54], [19, 52], [28, 53], [33, 57]]);
    rut([[12, 54], [21, 38], [18, 26], [23, 11.6], [38, 11.6], [54, 12]]);
    rut([[21, 38], [35, 36], [48, 32]]);
    g.restore();
    // plank bridges
    for (let y = 0; y < MH; y++) {
      for (let x = 0; x < MW; x++) {
        if (terrain[y * MW + x] !== BRIDGE) continue;
        const X = x * T, Y = y * T, top = terrain[(y - 1) * MW + x] !== BRIDGE && terrain[(y - 1) * MW + x] !== SAND, bot = terrain[(y + 1) * MW + x] !== BRIDGE;
        for (let i = 0; i < T; i += 6) {
          const v = hash(X + i, Y, 2);
          g.fillStyle = ['#8f623a', '#a5744a', '#9a6b40', '#7f5531'][(v * 4) | 0]; g.fillRect(X + i, Y, 5, T);
          g.fillStyle = 'rgba(255,220,160,0.22)'; g.fillRect(X + i, Y, 1, T);
          g.fillStyle = '#3d2417'; g.fillRect(X + i + 5, Y, 1, T);
          if (v > 0.7) { g.fillStyle = '#5a3a22'; g.fillRect(X + i + 2, Y + ((v * 90) % 18), 1, 4); }
        }
        const rail = (ry) => { g.fillStyle = '#2f1a12'; g.fillRect(X, ry + 3, T, 3); g.fillStyle = '#c08a56'; g.fillRect(X, ry, T, 2); g.fillStyle = '#7f5531'; g.fillRect(X, ry + 2, T, 1); g.fillStyle = '#d6a26b'; g.fillRect(X + 2, ry - 4, 3, 7); g.fillStyle = '#5a3a22'; g.fillRect(X + 5, ry - 4, 1, 7); };
        if (top) rail(Y + 1);
        if (bot) rail(Y + T - 5);
      }
    }
    // scattered desert life
    const P = { k: '#2a1712', g: '#4c7a3a', G: '#6fa04a', d: '#33552c', w: '#efe3c4', W: '#c9b48a', r: '#8a4a30', R: '#b56a45', s: '#5c3420', y: '#b49a4a', Y: '#d8c06a', f: '#e8607a' };
    const ART = [
      ['..gG....', '..gGd...', 'g.gGd...', 'gdgGd.Gd', 'gdgGd.Gd', '.ggGdGGd', '..gGddd.', '..gGd...', '..gGd...', '..gGdss.', '..dddsss'],
      ['.fG...', 'gGGd..', 'gGGGd.', 'gGGGd.', '.ggdss', '..ssss'],
      ['..RR....', '.RRRRr..', 'RRRRrrr.', 'rrRrrrrs', '.ssssss.'],
      ['.Rr.', 'Rrrs', '.ss.'],
      ['y..Y..y.', '.y.Y.y..', '.yYyYy.Y', '..yyyyy.', '...ss...'],
      ['w......w', 'Ww.ww.wW', '.wwwwww.', '..wkkw..', '..wwww..', '...WW...', '...ww...'],
      ['...wW...', 'w.w.w.w.', '.wwwwwWW', 'w.w.w.w.'],
    ];
    for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
      const i = y * MW + x, v = hash(x, y, 77);
      if (terrain[i] !== SAND || goldAt[i] >= 0 || v > 0.13) continue;
      if (HQ_SPOTS.some((h) => Math.abs(h.cx + 1.5 - x) < 6 && Math.abs(h.cy + 1.5 - y) < 6)) continue;
      const a = ART[v < 0.02 ? 0 : v < 0.035 ? 1 : v < 0.055 ? 2 : v < 0.085 ? 3 : v < 0.122 ? 4 : v < 0.126 ? 5 : 6];
      const ox = Math.round(x * T + 4 + hash(x, y, 5) * 10), oy = Math.round(y * T + 2 + hash(x, y, 6) * 10);
      g.fillStyle = 'rgba(40,16,26,0.32)';
      g.fillRect(ox + 2, oy + a.length - 2, a[0].length + 2, 2);
      a.forEach((row, j) => [...row].forEach((c, k) => { if (P[c]) { g.fillStyle = P[c]; g.fillRect(ox + k, oy + j, 1, 1); } }));
    }
    // stained ground under the gold
    for (const q of GOLD) { g.fillStyle = q.rich ? 'rgba(120,48,20,0.3)' : 'rgba(110,62,24,0.22)'; g.beginPath(); g.ellipse(q.x * T + 12, q.y * T + 12, 16, 14, 0, 0, 7); g.fill(); }
    for (const p of PROPS) { const s = building('shack' + p.k, 0); g.drawImage(s.sh, p.x * T - s.ox, p.y * T - s.sy); }
  }
}

// Nuggets: four fill levels, three layouts, plain or rich
const nuggets = new Map();
export function goldSprite(level, variant, rich) {
  const key = level * 8 + variant * 2 + (rich ? 1 : 0);
  let c = nuggets.get(key);
  if (c) return c;
  c = makeCanvas(T, T);
  const g = c.getContext('2d'), n = [3, 6, 10, 15][level];
  const pts = [];
  for (let i = 0; i < n; i++) pts.push([2 + hash(i, variant, 31) * 19, 3 + hash(i, variant, 32) * 17, hash(i, variant, 33)]);
  pts.sort((a, b) => a[1] - b[1]);
  const C = rich ? ['#6b2410', '#e8892a', '#ffc64a', '#fff6c8'] : ['#6b3d14', '#c98a22', '#efb93a', '#ffe79a'];
  for (const [x, y, s] of pts) {
    const X = Math.round(x), Y = Math.round(y), r = s > 0.66 ? 3 : s > 0.25 ? 2 : 1;
    g.fillStyle = 'rgba(40,14,20,0.4)'; g.fillRect(X, Y + r, r + 2, 2);
    g.fillStyle = C[0]; g.fillRect(X - 1, Y - 1, r + 2, r + 2);
    g.fillStyle = C[1]; g.fillRect(X - 1, Y - 1, r + 1, r + 1);
    g.fillStyle = C[2]; g.fillRect(X - 1, Y - 1, r, r);
    g.fillStyle = C[3]; g.fillRect(X - 1, Y - 1, 1, 1);
    if (rich && s > 0.5) { g.fillStyle = C[2]; g.fillRect(X, Y - 3, 2, 3); g.fillStyle = C[3]; g.fillRect(X, Y - 4, 1, 3); }
  }
  nuggets.set(key, c);
  return c;
}
