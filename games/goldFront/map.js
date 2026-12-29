// games/goldFront/map.js — "Deadwater Gulch": the desert battlefield. Static, so each window builds its own copy.

import { T } from './data.js';

export const MW = 96, MH = 64;
export const WORLD_W = MW * T, WORLD_H = MH * T;

export const SAND = 0, MESA = 1, GULCH = 2, BRIDGE = 3, PROP = 4;
export const terrain = new Uint8Array(MW * MH);

export const HQ_SPOTS = [{ cx: 10, cy: 50 }, { cx: MW - 13, cy: MH - 53 }]; // top-left tile of each HQ

// The map is symmetric when turned half way round, so both sides get the same deal
function put(x, y, v) {
  if (x < 0 || y < 0 || x >= MW || y >= MH) return;
  terrain[y * MW + x] = v;
  terrain[(MH - 1 - y) * MW + (MW - 1 - x)] = v;
}
function blob(cx, cy, rx, ry, v) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) put(x, y, v);
    }
  }
}

// Border cliffs
for (let x = 0; x < MW; x++) put(x, 0, MESA);
for (let y = 0; y < MH; y++) put(0, y, MESA);

// The gulch splits the map corner to corner, open in the middle, with a bridge on each arm
for (let i = 0; i <= 22; i++) {
  const x = Math.round(24 + i * 0.62 + Math.sin(i * 0.55) * 1.4);
  for (let k = -2; k <= 2; k++) put(x + k, i, GULCH);
}
for (let y = 10; y <= 12; y++) for (let x = 24; x <= 38; x++) if (terrain[y * MW + x] === GULCH) put(x, y, BRIDGE);

// Mesas: a broken ridge in front of each base, then cover through the middle
blob(5, 40, 4, 2.2, MESA); blob(16, 41, 4.2, 2, MESA);
blob(25, 46, 2.2, 4, MESA); blob(24, 58, 2, 3.4, MESA);
blob(29, 34, 4, 2.6, MESA); blob(14, 21, 5, 2.4, MESA);
blob(40, 45, 3.2, 3.4, MESA); blob(44, 57, 4, 2, MESA);
blob(40, 27, 2.4, 2, MESA); blob(48, 22, 3, 1.8, MESA);
blob(4, 17, 3, 2, MESA); blob(22, 27, 2, 1.6, MESA);
blob(57, 50, 2, 3, MESA);

// Ghost-town shacks, 2x2, block movement
export const PROPS = [];
for (const [x, y, k] of [[34, 38, 0], [37, 40, 1], [19, 14, 1], [33, 50, 0], [52, 43, 2]]) {
  PROPS.push({ x, y, k }, { x: MW - 2 - x, y: MH - 2 - y, k });
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) put(x + i, y + j, PROP);
}

// Gold: fields of tiles. `rich` gold in the middle fills a truck with nearly twice the value.
export const FIELDS = [];
export const GOLD = []; // { x, y, f, max }
function field(cx, cy, rx, ry, amt, rich) {
  const f = FIELDS.length;
  FIELDS.push({ x: (cx + 0.5) * T, y: (cy + 0.5) * T, rich: !!rich });
  for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d <= 1 && terrain[y * MW + x] === SAND) GOLD.push({ x, y, f, max: Math.round(1.25 * amt * (1.25 - d * 0.6)), rich: !!rich });
    }
  }
}
function pair(cx, cy, rx, ry, amt) { field(cx, cy, rx, ry, amt); field(MW - 1 - cx, MH - 1 - cy, rx, ry, amt); }
pair(19, 53, 2.6, 3.2, 420);  // home
pair(9, 30, 3.6, 2.8, 420);   // second field
pair(33, 58, 3.4, 2.4, 420);  // forward field
pair(9, 7, 4, 3, 480);        // far corner, over the bridge from the enemy
field(47.5, 31.5, 4.4, 3.4, 900, true); // the motherlode

export const goldAt = new Int16Array(MW * MH).fill(-1);
GOLD.forEach((g, i) => { goldAt[g.y * MW + g.x] = i; });

export const solidTerrain = (i) => terrain[i] === MESA || terrain[i] === GULCH || terrain[i] === PROP;

// Small deterministic hash so both windows scatter the same details
export function hash(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
