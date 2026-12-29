// games/goldFront/path.js — Who stands where, and how to get there (Host only).
// Every order shares one distance field per destination, so forty tanks cost the same as one.

import { T } from './data.js';
import { MW, MH, solidTerrain } from './map.js';

const N = MW * MH;
export const FREE = 0, ROCK = 1, BUILDING = 2, WALL = 3;
export const block = new Uint8Array(N);
export const owner = new Int8Array(N);     // team that owns the building or wall on a tile
export const occupant = new Int32Array(N); // its id
export const reserved = new Uint8Array(N); // exit rows: walkable, but nothing may be built there
let version = 1;

export function resetGrid() {
  for (let i = 0; i < N; i++) { block[i] = solidTerrain(i) ? ROCK : FREE; owner[i] = -1; occupant[i] = 0; reserved[i] = 0; }
  fields.clear();
  version++;
}
export function stamp(b, def, on) {
  for (let y = 0; y < def.h; y++) {
    for (let x = 0; x < def.w; x++) {
      const i = (b.cy + y) * MW + b.cx + x;
      block[i] = on ? (b.k === 'wall' ? WALL : BUILDING) : FREE;
      owner[i] = on ? b.t : -1;
      occupant[i] = on ? b.id : 0;
    }
  }
  if (def.exit) for (let x = 0; x < def.w; x++) { const i = (b.cy + def.h) * MW + b.cx + x; reserved[i] = Math.max(0, reserved[i] + (on ? 1 : -1)); }
  version++;
}
export const cellOf = (x, y) => Math.max(0, Math.min(MH - 1, Math.floor(y / T))) * MW + Math.max(0, Math.min(MW - 1, Math.floor(x / T)));

export function nearestFree(x, y) {
  const cx = Math.floor(x / T), cy = Math.floor(y / T);
  for (let r = 0; r < 30; r++) {
    let best = -1, bd = 1e9;
    for (let j = -r; j <= r; j++) {
      for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const px = cx + i, py = cy + j;
        if (px < 0 || py < 0 || px >= MW || py >= MH || block[py * MW + px]) continue;
        const d = (px * T + T / 2 - x) ** 2 + (py * T + T / 2 - y) ** 2;
        if (d < bd) { bd = d; best = py * MW + px; }
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

// ============================================================================
// DISTANCE FIELDS
// ============================================================================
const fields = new Map(); // key -> { ver, d, used }
const BUCKETS = 512;
const buckets = Array.from({ length: BUCKETS }, () => []);
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
const FAR = 65535;
let budget = 0, tick = 0;
export function beginTick() { budget = 5; tick++; }

function compute(d, seeds, team) {
  d.fill(FAR);
  let left = 0;
  for (const s of seeds) { d[s] = 0; buckets[0].push(s); left++; }
  for (let c = 0; left > 0; c++) {
    const b = buckets[c % BUCKETS];
    while (b.length) {
      const i = b.pop();
      left--;
      if (d[i] !== c) continue;
      const x = i % MW, y = (i / MW) | 0;
      for (let k = 0; k < 8; k++) {
        const nx = x + DX[k], ny = y + DY[k];
        if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
        const j = ny * MW + nx, bl = block[j];
        if (bl === ROCK || bl === BUILDING || (bl === WALL && owner[j] === team)) continue;
        if (k > 3 && (block[y * MW + nx] || block[ny * MW + x])) continue; // no corner cutting
        // Enemy walls can be shot through, but only when the way round is long
        const nd = c + (k > 3 ? 14 : 10) + (bl === WALL ? 260 : 0);
        if (nd < d[j]) { d[j] = nd; buckets[nd % BUCKETS].push(j); left++; }
      }
    }
  }
}

// `goal` is a tile index, or a building ({ id, cx, cy } plus its size) to walk up to
export function fieldTo(goal, team, def) {
  const key = (typeof goal === 'number' ? goal : N + goal.id) * 2 + team;
  let f = fields.get(key);
  if (f) f.used = tick;
  if (f && f.ver === version) return f.d;
  if (budget <= 0) return f ? f.d : null;
  budget--;
  if (!f) {
    let d = null;
    if (fields.size >= 90) {
      let old = null, ot = Infinity;
      for (const [k, v] of fields) if (v.used < ot) { ot = v.used; old = k; }
      d = fields.get(old).d;
      fields.delete(old);
    }
    f = { ver: 0, d: d || new Uint16Array(N), used: tick };
    fields.set(key, f);
  }
  const seeds = [];
  if (typeof goal === 'number') seeds.push(goal);
  else for (let y = 0; y < def.h; y++) for (let x = 0; x < def.w; x++) seeds.push((goal.cy + y) * MW + goal.cx + x);
  compute(f.d, seeds, team);
  f.ver = version;
  return f.d;
}

export function clearLine(x0, y0, x1, y1, r) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 7));
  for (let i = 1; i <= n; i++) {
    const x = x0 + (dx * i) / n, y = y0 + (dy * i) / n;
    if (block[cellOf(x - r, y - r)] || block[cellOf(x + r, y - r)] || block[cellOf(x - r, y + r)] || block[cellOf(x + r, y + r)]) return false;
  }
  return true;
}

// Next point to drive at: the furthest tile down the field that is a clear straight run.
// Returns null when there is no route. `wall` is set when an enemy wall is in the way.
const way = { x: 0, y: 0, wall: 0 };
export function waypoint(d, x, y, r) {
  let i = cellOf(x, y);
  if (d[i] === FAR) return null;
  way.wall = 0;
  way.x = (i % MW) * T + T / 2; way.y = ((i / MW) | 0) * T + T / 2;
  for (let s = 0; s < 6 && d[i] > 0; s++) {
    const cx = i % MW, cy = (i / MW) | 0;
    let best = -1, bd = d[i];
    for (let k = 0; k < 8; k++) {
      const nx = cx + DX[k], ny = cy + DY[k];
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
      if (k > 3 && (block[cy * MW + nx] || block[ny * MW + cx])) continue;
      const j = ny * MW + nx;
      if (d[j] < bd && block[j] !== BUILDING) { bd = d[j]; best = j; }
    }
    if (best < 0) break;
    const px = (best % MW) * T + T / 2, py = ((best / MW) | 0) * T + T / 2;
    if (block[best] === WALL) { if (s === 0) { way.wall = occupant[best]; way.x = px; way.y = py; } break; }
    if (block[best]) break;
    if (s > 0 && !clearLine(x, y, px, py, r)) break;
    way.x = px; way.y = py;
    i = best;
  }
  return way;
}
export const reachable = (d, x, y) => d[cellOf(x, y)] !== FAR;
