// games/neonDerelict/map.js — Station geometry, item/spawn placement, collision & ray queries.
// Everything here is static data built once per window, so none of it travels in `state`.
// The arena is symmetric under a 180° turn: add() places a box and its rotated twin.

export const MAT = {
  FLOOR: 0, WALL: 1, CEIL: 2, TRIM: 3, CRATE: 4, HAZARD: 5, NEON: 6, GRATE: 7,
  TECH: 8, PAD: 9, DECK: 10, SIGN_E: 11, SIGN_W: 12, SIGN_CORE: 13, SIGN_NAME: 14,
};
export const MAT_COUNT = 15;

const CYAN = [0.15, 0.85, 1.0];
const MAGENTA = [1.0, 0.18, 0.62];
const AMBER = [1.0, 0.3, 0.04];
const LAMP = [1.0, 0.55, 0.18]; // what the amber strips cast on the walls
const GREEN = [0.25, 1.0, 0.62];
const WHITE = [0.75, 0.88, 1.0];

export const HALF_X = 25;
export const HALF_Z = 18;
export const UPPER = 4;
export const KILL_Y = -7;

export const solids = []; // collide + render
export const glass = [];  // collide + transparent render
export const deco = [];   // render only
export const lights = [];
export const items = [];
export const spawns = [];
export const pads = [];

function box(list, x0, y0, z0, x1, y1, z1, mat, opt = {}) {
  const b = {
    x0: Math.min(x0, x1), y0: Math.min(y0, y1), z0: Math.min(z0, z1),
    x1: Math.max(x0, x1), y1: Math.max(y0, y1), z1: Math.max(z0, z1),
    mat, top: opt.top ?? mat, bottom: opt.bottom ?? mat, fit: !!opt.fit, tint: opt.tint || WHITE,
    only: opt.only || null,
  };
  list.push(b);
  return b;
}
const FLIP = { px: 'nx', nx: 'px', pz: 'nz', nz: 'pz', py: 'py', ny: 'ny' };
// Side-specific recolour: things on the east half glow cyan, the rotated twin glows magenta.
function add(list, x0, y0, z0, x1, y1, z1, mat, opt = {}) {
  box(list, x0, y0, z0, x1, y1, z1, mat, opt);
  const twin = { ...opt, tint: opt.tint === CYAN ? MAGENTA : opt.tint };
  if (opt.only) twin.only = FLIP[opt.only];
  if (mat === MAT.SIGN_E) mat = MAT.SIGN_W;
  box(list, -x0, y0, -z0, -x1, y1, -z1, mat, twin);
}
function light(x, y, z, color, power, radius) {
  lights.push({ x, y, z, r: color[0] * power, g: color[1] * power, b: color[2] * power, radius });
}
function light2(x, y, z, color, power, radius) {
  light(x, y, z, color, power, radius);
  light(-x, y, -z, color === CYAN ? MAGENTA : color, power, radius);
}

// Split a rectangle into the fewest row-merged pieces that avoid the holes.
function carve(a0, b0, a1, b1, holes) {
  const cuts = [b0, b1];
  for (const h of holes) cuts.push(h[1], h[3]);
  const bs = [...new Set(cuts.filter((v) => v >= b0 && v <= b1))].sort((p, q) => p - q);
  const out = [];
  for (let i = 0; i < bs.length - 1; i++) {
    const lo = bs[i], hi = bs[i + 1], mid = (lo + hi) / 2;
    const row = holes.filter((h) => mid > h[1] && mid < h[3]).sort((p, q) => p[0] - q[0]);
    let a = a0;
    for (const h of row) {
      if (h[0] > a) out.push([a, lo, h[0], hi]);
      a = Math.max(a, h[2]);
    }
    if (a < a1) out.push([a, lo, a1, hi]);
  }
  return out;
}
function slab(y0, y1, holes, mat, opt, r = [-HALF_X, -HALF_Z, HALF_X, HALF_Z]) {
  for (const p of carve(r[0], r[1], r[2], r[3], holes)) box(solids, p[0], y0, p[1], p[2], y1, p[3], mat, opt);
}
function wallX(x0, x1, z0, z1, y0, y1, holes, mat, opt) {
  for (const p of carve(z0, y0, z1, y1, holes)) add(solids, x0, p[1], p[0], x1, p[3], p[2], mat, opt);
}
function wallZ(z0, z1, x0, x1, y0, y1, holes, mat, opt) {
  for (const p of carve(x0, y0, x1, y1, holes)) add(solids, p[0], p[1], z0, p[2], p[3], z1, mat, opt);
}

function build() {
  const M = MAT;
  // ---- Lower deck, reactor pit and the island in the middle of it
  slab(-0.6, 0, [[-5, -5, 5, 5]], M.FLOOR, { bottom: M.TRIM });
  box(solids, -2.5, -0.6, -2.5, 2.5, 0, 2.5, M.TRIM, { top: M.GRATE });
  add(solids, 2.5, -0.35, -1.25, 5, 0, 1.25, M.TRIM, { top: M.GRATE });
  add(solids, 5, -15, -5.5, 5.5, -0.6, 5.5, M.WALL);
  add(solids, -5, -15, 5, 5, -0.6, 5.5, M.WALL);
  box(deco, -5, -15.2, -5, 5, -15, 5, M.NEON, { tint: [0.12, 0.75, 0.5] });
  box(deco, -1.1, -15, -1.1, 1.1, -0.6, 1.1, M.TECH);
  for (const y of [-3, -6, -9]) {
    add(deco, 4.94, y, -5, 5, y + 0.12, 5, M.NEON, { tint: GREEN });
    add(deco, -5, y, 4.94, 5, y + 0.12, 5, M.NEON, { tint: GREEN });
  }
  // pit lip
  for (const s of [-1, 1]) {
    add(deco, 5, 0, s * 1.25, 5.18, 0.03, s * 5, M.NEON, { tint: GREEN });
    box(deco, -5.18, 0, s * 5, 5.18, 0.03, s * 5.18, M.NEON, { tint: GREEN });
  }
  // island pylons holding up the upper platform
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(solids, sx * 2.05, 0, sz * 2.05, sx * 2.45, 3.6, sz * 2.45, M.TRIM);
    box(deco, sx * 2.0, 0.3, sz * 2.0, sx * 2.06, 3.3, sz * 2.06, M.NEON, { tint: GREEN });
  }

  // ---- Upper deck
  const stairE = [17, -4, 20, 3.6], stairW = [-20, -3.6, -17, 4];
  slab(3.6, UPPER, [[-9, -9, 9, 9], stairE, stairW], M.DECK, { bottom: M.CEIL });
  box(solids, -2.5, 3.6, -2.5, 2.5, UPPER, 2.5, M.TRIM, { top: M.GRATE });
  add(solids, -1.25, 3.7, 2.5, 1.25, UPPER, 9, M.TRIM, { top: M.GRATE });
  add(deco, 1.25, 3.78, 2.5, 1.3, 3.92, 9, M.NEON, { tint: AMBER });
  add(deco, -1.3, 3.78, 2.5, -1.25, 3.92, 9, M.NEON, { tint: AMBER });
  // glowing lip round the atrium
  add(deco, 8.94, 3.72, -9, 9, 3.88, 9, M.NEON, { tint: CYAN });
  add(deco, -9, 3.72, 8.94, 9, 3.88, 9, M.NEON, { tint: AMBER });
  // rails: jumpable, with gaps where the bridges and jump pads arrive
  add(solids, 9, UPPER, -4.2, 9.14, 4.95, 8.6, M.TRIM);
  add(deco, 8.97, 4.85, -4.2, 9.0, 4.92, 8.6, M.NEON, { tint: CYAN });
  add(solids, 2.6, UPPER, 9, 8.6, 4.95, 9.14, M.TRIM);
  add(solids, -8.6, UPPER, 9, -2.6, 4.95, 9.14, M.TRIM);

  // ---- Stairs (12 steps, low enough to walk straight up)
  const N = 12, run = 7.6 / N;
  for (let i = 0; i < N; i++) {
    const z = -4 + i * run, y = ((i + 1) / N) * UPPER;
    add(solids, 17, 0, z, 20, y, z + run, M.TRIM, { top: M.GRATE });
    add(deco, 17.05, y - 0.07, z - 0.02, 19.95, y - 0.02, z, M.NEON, { tint: CYAN });
  }
  add(solids, 16.85, UPPER, -4, 17, 4.95, 2.4, M.TRIM);
  add(solids, 20, UPPER, -4, 20.15, 4.95, 2.4, M.TRIM);
  add(solids, 16.85, UPPER, -4.15, 20.15, 4.95, -4, M.TRIM);

  // ---- Atrium pillars, lower and upper
  for (const s of [-1, 1]) {
    add(solids, 9.1, 0, s * 9.1, 10.1, 3.6, s * 10.1, M.TECH);
    add(solids, 9.3, UPPER, s * 9.3, 10, 8, s * 10, M.TECH);
    add(deco, 9.04, 0.4, s * 9.5, 9.1, 3.2, s * 9.7, M.NEON, { tint: CYAN });
    add(deco, 9.24, 4.4, s * 9.55, 9.3, 7.6, s * 9.75, M.NEON, { tint: CYAN });
  }

  // ---- Bulkheads between the atrium and the side wings
  wallX(13.75, 14.25, -18, 18, 0, 3.6, [[-10, 0, -6.5, 3], [6.5, 0, 10, 3]], M.WALL);
  wallX(13.75, 14.25, -18, 18, UPPER, 8, [[-12, 4, -8, 7.2], [-2.5, 4, 2.5, 7.2], [8, 4, 12, 7.2]], M.WALL);
  for (const [z0, z1, y0, y1] of [[-10, -6.5, 0, 3], [6.5, 10, 0, 3], [-12, -8, 4, 7.2], [-2.5, 2.5, 4, 7.2], [8, 12, 4, 7.2]]) {
    for (const x of [13.68, 14.25]) {
      add(deco, x, y0, z0 - 0.16, x + 0.07, y1, z0, M.HAZARD);
      add(deco, x, y0, z1, x + 0.07, y1, z1 + 0.16, M.HAZARD);
      add(deco, x, y1, z0 - 0.16, x + 0.07, y1 + 0.12, z1 + 0.16, M.NEON, { tint: CYAN });
    }
  }
  // signs
  add(deco, 13.66, 1.1, -2, 13.75, 2.6, 2, M.SIGN_E, { fit: true, only: 'nx' });
  add(deco, 13.66, 5, 3.4, 13.75, 6.5, 7.4, M.SIGN_NAME, { fit: true, only: 'nx' });
  add(deco, 14.25, 1.2, -1.8, 14.34, 2.55, 1.8, M.SIGN_CORE, { fit: true, only: 'px' });

  // ---- Hull with windows onto space
  const eHoles = [[-15, 1, -10.5, 3], [-7, 1, -0.5, 3], [0.5, 1, 7, 3], [10.5, 1, 15, 3], [-14, 5, -8, 7.2], [-6, 5, 6, 7.2], [8, 5, 14, 7.2]];
  wallX(HALF_X, HALF_X + 0.6, -18.6, 18.6, -0.6, 8.5, eHoles, M.WALL);
  for (const h of eHoles) add(glass, HALF_X + 0.25, h[1], h[0], HALF_X + 0.32, h[3], h[2], 0);
  const nHoles = [[-11, 1, -5.5, 3], [-4.5, 1, 4.5, 3], [5.5, 1, 11, 3], [-12, 5, -2, 7.2], [2, 5, 12, 7.2], [16, 5, 23, 7.2], [-23, 5, -16, 7.2]];
  wallZ(-HALF_Z - 0.6, -HALF_Z, -25, 25, -0.6, 8.5, nHoles, M.WALL);
  for (const h of nHoles) add(glass, h[0], h[1], -HALF_Z - 0.32, h[2], h[3], -HALF_Z - 0.25, 0);
  // skirting glow
  add(deco, 24.94, 0.12, -18, 25, 0.2, 18, M.NEON, { tint: CYAN });
  add(deco, 24.94, 4.12, -18, 25, 4.2, 18, M.NEON, { tint: CYAN });
  add(deco, -13.7, 0.12, -18, 13.7, 0.2, -17.94, M.NEON, { tint: AMBER });
  add(deco, -13.7, 4.12, -18, 13.7, 4.2, -17.94, M.NEON, { tint: AMBER });

  // ---- Roof, skylight shaft and the hanging reactor
  slab(8, 8.5, [[-10, -10, 10, 10]], M.CEIL);
  add(solids, 10, 8.5, -10.5, 10.5, 12.4, 10.5, M.WALL);
  add(solids, -10, 8.5, 10, 10, 12.4, 10.5, M.WALL);
  add(deco, 9.94, 8.1, -10, 10, 8.22, 10, M.NEON, { tint: WHITE });
  add(deco, -10, 8.1, 9.94, 10, 8.22, 10, M.NEON, { tint: WHITE });
  box(glass, -10, 12.1, -10, 10, 12.2, 10, 0);
  for (const v of [-6.6, 0, 6.6]) {
    box(solids, v - 0.2, 11.7, -10, v + 0.2, 12.05, 10, M.TRIM);
    box(solids, -10, 11.7, v - 0.2, 10, 12.05, v + 0.2, M.TRIM);
  }
  box(solids, -1.6, 9.6, -1.6, 1.6, 11.7, 1.6, M.TECH);
  box(solids, -1.0, 8.9, -1.0, 1.0, 9.6, 1.0, M.TRIM);
  box(deco, -0.55, 8.82, -0.55, 0.55, 8.9, 0.55, M.NEON, { tint: GREEN });
  add(deco, 1.6, 10.2, -1.6, 1.66, 10.4, 1.6, M.NEON, { tint: GREEN });
  add(deco, -1.6, 10.2, 1.6, 1.6, 10.4, 1.66, M.NEON, { tint: GREEN });

  // ---- Cover on the lower deck
  const C = { fit: true };
  add(solids, -3, 0, 12, 3, 1.15, 12.4, M.TRIM, { top: M.HAZARD });
  add(solids, 6.2, 0, 12.4, 7.7, 1.5, 13.9, M.CRATE, C);
  add(solids, 6.5, 1.5, 12.7, 7.5, 2.5, 13.7, M.CRATE, C);
  add(solids, -7.6, 0, 14.4, -6.1, 1.5, 15.9, M.CRATE, C);
  add(solids, -6, 0, 15, -4.9, 1.1, 16.1, M.CRATE, C);
  add(solids, 11.5, 0, 0.8, 13, 1.5, 2.3, M.CRATE, C);
  add(solids, 11.7, 0, -0.5, 12.8, 1.1, 0.6, M.CRATE, C);
  add(solids, 20, 0, 9, 25, 3.6, 9.4, M.WALL);
  add(solids, 14.25, 0, -13, 18.5, 1.2, -12.6, M.TRIM, { top: M.HAZARD });
  add(solids, 21.8, 0, -11.5, 23.3, 1.5, -10, M.CRATE, C);
  add(solids, 22, 0, 2.5, 23.4, 1.4, 3.9, M.CRATE, C);
  add(solids, 16, 0, 13.4, 17.4, 1.4, 14.8, M.CRATE, C);
  add(solids, 6.4, 0, 6.4, 7.4, 1.1, 7.4, M.CRATE, C);

  // ---- Cover on the upper deck
  add(solids, 4.6, UPPER, 12.6, 6, 5.4, 14, M.CRATE, C);
  add(solids, -9, UPPER, 13.6, -4, 5.1, 14, M.TRIM, { top: M.HAZARD });
  add(solids, 21.5, UPPER, 6, 23, 5.5, 7.5, M.CRATE, C);
  add(solids, 21.7, 5.5, 6.2, 22.8, 6.6, 7.3, M.CRATE, C);
  add(solids, 16.4, UPPER, -9.4, 21, 5.15, -9, M.TRIM, { top: M.HAZARD });
  add(solids, 17.5, UPPER, 10.8, 18.3, 8, 11.6, M.TECH);
  add(solids, 11.2, UPPER, -5.6, 12.4, 5.2, -4.4, M.CRATE, C);

  // ---- Pipes and light fittings
  add(deco, 14.4, 3.2, -18, 14.75, 3.5, 18, M.TRIM);
  add(deco, 24.2, 3.1, 9.4, 24.6, 3.5, 18, M.TRIM);
  add(deco, -13.7, 3.2, 17.4, 13.7, 3.5, 17.8, M.TRIM);
  add(deco, 24.3, 7.4, -18, 24.8, 7.9, 18, M.TRIM);
  for (const z of [-14.5, 6.5, 14]) add(deco, 21.2, 3.53, z - 1.2, 21.5, 3.6, z + 1.2, M.NEON, { tint: CYAN });
  for (const x of [-9, 0, 9]) add(deco, x - 1.3, 3.53, 14.9, x + 1.3, 3.6, 15.15, M.NEON, { tint: AMBER });
  for (const z of [-14, -6.5, 0, 7, 14.5]) add(deco, 19.4, 7.93, z - 1.1, 19.7, 8, z + 1.1, M.NEON, { tint: CYAN });
  for (const x of [-7, 7]) add(deco, x - 1.3, 7.93, 14.4, x + 1.3, 8, 14.65, M.NEON, { tint: AMBER });

  // ---- Baked lights
  for (const z of [-14.5, 6.5, 14]) light2(21.35, 3.3, z, CYAN, 1.5, 10);
  for (const x of [-9, 0, 9]) light2(x, 3.3, 15, LAMP, 1.25, 9.5);
  for (const z of [-14, -6.5, 0, 7, 14.5]) light2(19.5, 7.6, z, CYAN, 1.35, 10.5);
  for (const x of [-7, 7]) light2(x, 7.6, 14.5, LAMP, 1.35, 11);
  light2(11.6, 3.2, 0, CYAN, 1.0, 8);
  light2(11.5, 7.5, 5.5, CYAN, 0.95, 9);
  light2(11.5, 7.5, -5.5, CYAN, 0.95, 9);
  light2(18.5, 2.8, -8, WHITE, 0.6, 7);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) light(sx * 7, 9.2, sz * 7, WHITE, 1.35, 15);
  light(0, 8.5, 0, GREEN, 1.8, 14);
  light(0, 2.6, 0, GREEN, 1.3, 9);
  for (const s of [-1, 1]) {
    light(s * 3.7, -1.6, 3.7, GREEN, 1.6, 10);
    light(s * 3.7, -1.6, -3.7, GREEN, 1.6, 10);
    light(s * 3.7, -10, 0, GREEN, 1.8, 11);
  }

  // ---- Items
  const item = (kind, x, y, z) => items.push({ kind, x, y, z });
  const item2 = (kind, x, y, z) => { item(kind, x, y, z); item(kind, -x, y, -z); };
  item('rocket', 0, UPPER, 0);
  item('mega', 0, 0, 0);
  item2('rail', 22.5, UPPER, -13.5);
  item2('shred', 0, 0, 15);
  item2('health', 22.5, 0, 12.5);
  item2('health', 11.8, 0, -11.8);
  item2('health', 11.6, UPPER, 13.6);
  item2('ammo', 23, 0, -4);
  item2('ammo', 7.6, 0, 0);
  item2('ammo', 0, UPPER, 15.5);

  // ---- Spawns, facing somewhere useful
  const spawn2 = (x, y, z, tx, tz) => {
    const yaw = Math.atan2(tx - x, -(tz - z));
    spawns.push({ x, y, z, yaw });
    spawns.push({ x: -x, y, z: -z, yaw: yaw + Math.PI });
  };
  spawn2(22.8, 0, 16, 18, 8);
  spawn2(22.5, 0, -16, 16, -8);
  spawn2(12, 0, 16.4, 0, 12);
  spawn2(11.8, 0, -7.5, 0, 0);
  spawn2(23, UPPER, 15.5, 14, 10);
  spawn2(23, UPPER, 0, 14, 0);
  spawn2(-11.5, UPPER, 16, 0, 9);

  // ---- Jump pads: lob you onto the side balcony
  pads.push({ x: 7, z: -7, vx: 3.9, vy: 15.6, vz: 0 }, { x: -7, z: 7, vx: -3.9, vy: 15.6, vz: 0 });
  for (const p of pads) {
    box(deco, p.x - 0.95, 0, p.z - 0.95, p.x + 0.95, 0.09, p.z + 0.95, M.TRIM, { top: M.PAD, fit: true, tint: p.x > 0 ? CYAN : MAGENTA });
  }
}
build();

export const colliders = [...solids, ...glass];

// ============================================================================
// QUERIES
// ============================================================================
export function overlaps(x0, y0, z0, x1, y1, z1, list = colliders) {
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (x1 > b.x0 && x0 < b.x1 && y1 > b.y0 && y0 < b.y1 && z1 > b.z0 && z0 < b.z1) return b;
  }
  return null;
}

// Distance along a unit ray to an AABB, or Infinity. hitN receives the entry axis (0,1,2).
const rayAxis = { v: 0 };
export function rayBox(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1) {
  let t0 = 0, t1 = Infinity, ax = -1;
  if (Math.abs(dx) < 1e-9) { if (ox < x0 || ox > x1) return Infinity; } else {
    let a = (x0 - ox) / dx, b = (x1 - ox) / dx;
    if (a > b) { const t = a; a = b; b = t; }
    if (a > t0) { t0 = a; ax = 0; }
    if (b < t1) t1 = b;
    if (t0 > t1) return Infinity;
  }
  if (Math.abs(dy) < 1e-9) { if (oy < y0 || oy > y1) return Infinity; } else {
    let a = (y0 - oy) / dy, b = (y1 - oy) / dy;
    if (a > b) { const t = a; a = b; b = t; }
    if (a > t0) { t0 = a; ax = 1; }
    if (b < t1) t1 = b;
    if (t0 > t1) return Infinity;
  }
  if (Math.abs(dz) < 1e-9) { if (oz < z0 || oz > z1) return Infinity; } else {
    let a = (z0 - oz) / dz, b = (z1 - oz) / dz;
    if (a > b) { const t = a; a = b; b = t; }
    if (a > t0) { t0 = a; ax = 2; }
    if (b < t1) t1 = b;
    if (t0 > t1) return Infinity;
  }
  rayAxis.v = ax;
  return t0;
}

// Nearest world hit: { t, n:[x,y,z] }. t === max when nothing was hit.
export function raycast(ox, oy, oz, dx, dy, dz, max = 200, list = colliders) {
  let best = max, ax = -1;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    const t = rayBox(ox, oy, oz, dx, dy, dz, b.x0, b.y0, b.z0, b.x1, b.y1, b.z1);
    if (t < best) { best = t; ax = rayAxis.v; }
  }
  const n = [0, 0, 0];
  if (ax === 0) n[0] = -Math.sign(dx); else if (ax === 1) n[1] = -Math.sign(dy); else if (ax === 2) n[2] = -Math.sign(dz);
  return { t: best, n, hit: ax >= 0 };
}

export function clearLine(ax, ay, az, bx, by, bz, list = colliders) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const d = Math.hypot(dx, dy, dz);
  if (d < 1e-4) return true;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (rayBox(ax, ay, az, dx / d, dy / d, dz / d, b.x0, b.y0, b.z0, b.x1, b.y1, b.z1) < d) return false;
  }
  return true;
}

export function floorBelow(x, y, z) {
  const r = raycast(x, y, z, 0, -1, 0, 40);
  return r.hit ? y - r.t : -99;
}
