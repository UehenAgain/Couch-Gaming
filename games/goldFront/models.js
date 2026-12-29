// games/goldFront/models.js — Everything that gets built, driven or shot at, modelled in voxels and baked on demand.

import { Vox, bake, makeCanvas } from './voxel.js';
import { BLDS } from './data.js';
import { hash } from './map.js';

// ============================================================================
// VEHICLES — half-pixel voxels, facing +x
// ============================================================================
const tracks = (m, x0, x1, y0, y1, h) => { // rounded ends
  for (const [a, b] of [[y0, y0 + 8], [y1 - 8, y1]]) { m.box(x0 + 3, a, 0, x1 - 3, b, h, 'track'); m.box(x0, a, 3, x1, b, h - 1, 'track'); m.box(x0 + 5, a, h, x1 - 5, b, h + 1, 'dark'); }
};
const VEH = {
  light() {
    const m = new Vox(52, 34, 14);
    tracks(m, 1, 51, 1, 33, 8);
    m.box(4, 8, 3, 46, 26, 10, 't1').box(46, 9, 3, 49, 25, 7, 't2');
    for (let i = 0; i < 6; i++) m.box(40 + i, 8, 10 - i, 46, 26, 10, null);
    m.box(4, 10, 10, 15, 24, 11, 'iron'); for (let x = 5; x < 15; x += 3) m.box(x, 11, 10, x + 1, 23, 11, 'black');
    m.box(2, 12, 6, 4, 22, 9, 'brown').box(47, 11, 6, 49, 13, 8, 'lamp').box(47, 21, 6, 49, 23, 8, 'lamp');
    return m;
  },
  lightT() {
    const m = new Vox(74, 34, 22, 26, 17);
    m.cyl(25, 17, 9.5, 11, 13, 'iron').box(16, 9, 12, 34, 25, 18, 't1').box(34, 12, 12, 37, 22, 17, 't2').box(13, 11, 13, 16, 23, 17, 't2');
    m.pipe(17, 15, 1.7, 37, 56, 'steel').pipe(17, 15, 2.3, 53, 58, 'iron');
    m.cyl(22, 21, 3, 18, 20, 'iron').box(18, 10, 18, 30, 12, 19, 't2');
    return m;
  },
  heavy() {
    const m = new Vox(60, 42, 16);
    tracks(m, 1, 59, 1, 41, 10);
    m.box(4, 9, 3, 54, 33, 12, 't1').box(6, 1, 10, 54, 9, 12, 't2').box(6, 33, 10, 54, 41, 12, 't2').box(54, 11, 3, 57, 31, 9, 'iron');
    for (let i = 0; i < 6; i++) m.box(48 + i, 9, 12 - i, 54, 33, 12, null);
    m.box(4, 12, 12, 18, 30, 13, 'iron'); for (let x = 5; x < 18; x += 3) m.box(x, 13, 12, x + 1, 29, 13, 'black');
    m.cyl(5, 9, 2, 12, 17, 'rust').cyl(5, 33, 2, 12, 17, 'rust');
    return m;
  },
  heavyT() {
    const m = new Vox(84, 42, 26, 30, 21);
    m.cyl(29, 21, 12, 13, 15, 'iron').box(17, 10, 14, 40, 32, 22, 't1').box(40, 13, 14, 44, 29, 21, 't2').box(12, 12, 15, 17, 30, 21, 't2');
    for (const y of [17, 25]) m.pipe(y, 18, 1.9, 44, 66, 'steel').pipe(y, 18, 2.6, 62, 68, 'iron');
    m.cyl(26, 26, 3.6, 22, 24, 'iron').cyl(33, 15, 2, 22, 25, 'steel').box(18, 11, 22, 24, 17, 23, 't2').box(13, 14, 21, 17, 28, 22, 'bag');
    return m;
  },
  scout() {
    const m = new Vox(42, 28, 18);
    for (const x of [8, 33]) for (const [a, b] of [[0, 6], [22, 28]]) m.wheel(x, 5.5, 5.5, a, b, 'tyre', 'hub');
    m.box(3, 7, 4, 39, 21, 8, 't1').box(28, 8, 8, 38, 20, 10, 't1').box(12, 8, 8, 27, 20, 9, 'dark').box(26, 8, 8, 28, 20, 14, 'glass');
    m.box(3, 8, 8, 9, 20, 12, 'khaki').box(10, 7, 8, 11, 8, 15, 'iron').box(10, 20, 8, 11, 21, 15, 'iron').box(10, 7, 14, 12, 21, 16, 'iron');
    m.box(39, 8, 5, 40, 11, 7, 'lamp').box(39, 17, 5, 40, 20, 7, 'lamp').box(4, 4, 9, 38, 7, 10, 't2').box(4, 21, 9, 38, 24, 10, 't2');
    return m;
  },
  scoutT() {
    const m = new Vox(52, 28, 26, 21, 14);
    m.cyl(16, 14, 2.5, 9, 17, 'iron').box(12, 12, 17, 24, 16, 20, 'iron').pipe(14, 18.5, 1.2, 24, 36, 'steel').box(18, 10, 15, 20, 18, 22, 't2').box(13, 9, 16, 17, 12, 19, 'olive');
    return m;
  },
  arty() {
    const m = new Vox(76, 34, 36, 28, 17);
    tracks(m, 2, 54, 1, 33, 8);
    m.box(5, 8, 3, 50, 26, 10, 't1').box(42, 9, 10, 51, 25, 15, 't2').box(49, 11, 11, 52, 23, 14, 'glass');
    m.box(10, 9, 10, 26, 25, 14, 'iron').box(12, 7, 10, 24, 9, 20, 't1').box(12, 25, 10, 24, 27, 20, 't1');
    for (let i = 0; i < 52; i++) { const z = 14 + i * 0.36; m.box(12 + i, 15 - (i > 46 ? 1 : 0), Math.floor(z), 14 + i, 19 + (i > 46 ? 1 : 0), Math.floor(z) + 4, i > 46 ? 'iron' : i < 14 ? 'iron' : 'steel'); }
    m.box(0, 8, 2, 5, 26, 5, 'iron');
    return m;
  },
  truck(load) {
    const m = new Vox(58, 32, 26);
    for (const x of [9, 21, 47]) for (const [a, b] of [[0, 6], [26, 32]]) m.wheel(x, 5.5, 5.5, a, b, 'tyre', 'hub');
    m.box(3, 7, 5, 54, 25, 8, 'iron').box(40, 5, 8, 54, 27, 19, 't1').box(50, 7, 14, 55, 25, 18, 'glass').box(54, 6, 8, 56, 26, 12, 'steel').box(38, 4, 19, 52, 28, 21, 't2');
    m.box(55, 7, 9, 57, 10, 11, 'lamp').box(55, 22, 9, 57, 25, 11, 'lamp').cyl(37, 6, 1.6, 8, 25, 'rust');
    m.box(1, 3, 8, 36, 29, 19, 't1').box(4, 6, 10, 34, 26, 19, null).box(1, 3, 17, 36, 5, 19, 't2').box(1, 27, 17, 36, 29, 19, 't2');
    for (let x = 6; x < 36; x += 8) m.box(x, 2, 8, x + 2, 3, 18, 'iron').box(x, 29, 8, x + 2, 30, 18, 'iron');
    if (load) for (let x = 4; x < 34; x++) for (let y = 6; y < 26; y++) { const h = load * 5 + Math.round(3 * (1 - ((x - 19) / 15) ** 2 - ((y - 16) / 10) ** 2) + hash(x >> 1, y >> 1, 3) * 3); m.box(x, y, 10, x + 1, y + 1, 10 + Math.max(1, h), 'gold'); }
    return m;
  },
  gunT() { // the gun turret's rotating head, full-size voxels at half scale
    const m = new Vox(76, 36, 38, 28, 18);
    m.cyl(28, 18, 12, 14, 17, 'iron').box(17, 7, 17, 40, 29, 29, 't1').box(40, 11, 18, 44, 25, 27, 't2').box(12, 10, 18, 17, 26, 27, 'iron');
    m.pipe(18, 22.5, 2.6, 44, 66, 'steel').pipe(18, 22.5, 3.6, 62, 70, 'iron').box(20, 8, 29, 34, 28, 31, 't2').cyl(24, 22, 3, 31, 33, 'iron');
    return m;
  },
};

// ============================================================================
// SOLDIERS — frames: 0 stand, 1-4 walk, 5 fire, 6 kneel and work
// ============================================================================
function soldier(kind, f) {
  const m = new Vox(36, 20, 36, 12, 10), k = f === 6 ? 5 : 0;
  const swing = f >= 1 && f <= 4 ? [0, 4, 0, -4][f - 1] : f === 5 ? 3 : 0, up = f === 2 || f === 4 ? 1 : 0;
  m.box(10 + swing, 6, 0, 15 + swing, 10, 5 - k * 0.6, 'brown').box(10 - swing, 11, 0, 15 - swing, 15, 5 - k * 0.6, 'brown');
  m.box(10 + (swing >> 1), 6, 3, 14 + (swing >> 1), 10, 12 - k, 'denim').box(10 - (swing >> 1), 11, 3, 14 - (swing >> 1), 15, 12 - k, 'denim');
  const z = 11 - k + up;
  m.box(8, 5, z, 15, 16, z + 10, 't1').box(8, 5, z, 15, 16, z + 2, 'brown').box(9, 2, z + 3, 14, 5, z + 9, 't2').box(9, 16, z + 3, 14, 19, z + 9, 't2');
  m.box(9, 7, z + 10, 15, 14, z + 16, 'skin');
  if (kind === 'rifle') { // stetson
    m.box(5, 4, z + 15, 19, 17, z + 16, 'khaki').box(8, 7, z + 16, 15, 14, z + 20, 'khaki').box(8, 7, z + 16, 15, 14, z + 17, 't2');
    m.box(12, 14, z + 5, f === 5 ? 34 : 29, 16, z + 7, 'dark').box(10, 14, z + 4, 17, 16, z + 7, 'brown').box(14, 13, z + 5, 18, 16, z + 7, 'skin');
  } else if (kind === 'rocket') {
    m.box(8, 6, z + 14, 16, 15, z + 19, 't2').box(7, 5, z + 14, 17, 16, z + 15, 't2');
    m.pipe(17, z + 11, 2.4, 1, 27, 'olive').pipe(17, z + 11, 3, 24, 28, 'iron').pipe(17, z + 11, 3, 0, 4, 'iron').box(12, 15, z + 5, 15, 18, z + 9, 'skin');
  } else {
    m.box(8, 6, z + 14, 16, 15, z + 19, 'yellow').box(8, 6, z + 14, 19, 15, z + 15, 'yellow');
    m.box(4, 6, z + 1, 8, 15, z + 9, 'brown').box(13, 15, z + 2 + (f === 6 ? 5 : 0), 16, 18, z + 5 + (f === 6 ? 5 : 0), 'skin').box(15, 15, z + 1 + (f === 6 ? 5 : 0), 22, 18, z + 6 + (f === 6 ? 5 : 0), 'steel');
  }
  return m;
}

// ============================================================================
// BUILDINGS — one voxel per pixel, seen from the front
// ============================================================================
const base = (w, d, h) => { const m = new Vox(w * 24, d * 24, h, 0, 0); m.box(1, 2, 0, w * 24 - 1, d * 24 - 1, 2, 'pad'); return m; };
const windows = (m, y, z, xs, w = 5, h = 6) => { for (const x of xs) m.box(x - 1, y - 1, z - 1, x + w + 1, y, z + h + 1, 'brown').box(x, y - 1, z, x + w, y, z + h, 'lamp'); };
const BLD = {
  hq() {
    const m = base(3, 3, 66);
    m.box(4, 12, 2, 68, 62, 24, 'adobe').box(3, 11, 22, 69, 63, 26, 't1').box(6, 14, 24, 66, 60, 26, 'adobe2');
    for (let x = 4; x < 68; x += 8) m.box(x, 59, 26, x + 5, 63, 29, 't1');
    m.box(16, 18, 26, 56, 46, 40, 'adobe').box(15, 17, 39, 57, 47, 42, 't1').box(18, 20, 40, 54, 44, 42, 'tin');
    windows(m, 63, 10, [9, 17, 50, 58]); windows(m, 47, 30, [21, 30, 39, 48], 4, 5);
    m.box(29, 62, 2, 43, 66, 20, 'brown').box(31, 65, 2, 41, 67, 17, 'dark').box(27, 60, 19, 45, 69, 21, 't2').box(28, 67, 2, 30, 69, 19, 'plank').box(42, 67, 2, 44, 69, 19, 'plank');
    m.cyl(46, 28, 6, 42, 46, 'iron').cyl(46, 28, 2, 46, 52, 'steel');
    m.cyl(26, 32, 7, 42, 56, 'plank').cyl(26, 32, 9, 56, 62, 't1', 1); // lookout
    for (const [x, y] of [[4, 64], [14, 65], [52, 65], [61, 64]]) m.box(x, y, 2, x + 8, y + 5, 8, 'bag');
    return m;
  },
  power() {
    const m = base(2, 2, 60);
    m.box(4, 14, 2, 44, 42, 20, 'brick').box(3, 13, 20, 45, 43, 23, 'concrete').box(6, 16, 21, 42, 40, 23, 'tin');
    for (const x of [14, 32]) m.cyl(x, 22, 6, 23, 52, 'brick', 4.4).cyl(x, 22, 5.2, 44, 49, 't1').cyl(x, 22, 5, 52, 54, 'iron').cyl(x, 22, 3, 53, 54, 'black');
    windows(m, 43, 8, [8, 34], 6, 7);
    m.box(19, 42, 2, 29, 44, 15, 'iron').box(20, 43, 3, 28, 45, 13, 'hazard');
    m.cyl(8, 43, 3, 2, 12, 'steel').cyl(8, 43, 3.4, 8, 10, 't1').box(34, 30, 23, 42, 38, 30, 'iron').box(35, 37, 24, 41, 39, 28, 'glass');
    return m;
  },
  refinery() {
    const m = base(3, 2, 58);
    m.box(4, 8, 2, 44, 40, 22, 'plankH').gable(2, 6, 46, 42, 22, 12, 'roof', 'plank');
    m.box(14, 38, 2, 40, 42, 18, 'dark').box(12, 40, 2, 14, 43, 20, 'plank').box(40, 40, 2, 42, 43, 20, 'plank').box(12, 40, 18, 42, 43, 21, 'hazard');
    for (let x = 16; x < 38; x++) for (let y = 34; y < 42; y++) m.box(x, y, 2, x + 1, y + 1, 4 + Math.round(6 * Math.max(0, 1 - Math.abs(x - 27) / 10) + hash(x, y) * 2), 'gold');
    m.cyl(58, 20, 11, 2, 38, 'tin').cyl(58, 20, 11.4, 28, 33, 't1').cyl(58, 20, 11, 38, 46, 'steel', 3).cyl(58, 20, 11.3, 14, 15, 'iron');
    for (let i = 0; i < 26; i++) m.box(24 + i, 18, 30 + Math.round(i * 0.55), 26 + i, 24, 34 + Math.round(i * 0.55), i % 4 < 2 ? 'iron' : 'rust');
    m.box(52, 32, 2, 66, 42, 12, 'brick').box(51, 31, 12, 67, 43, 14, 't2').cyl(63, 35, 2.4, 14, 34, 'rust').box(55, 41, 3, 61, 43, 10, 'lamp');
    return m;
  },
  barracks() {
    const m = base(2, 2, 46);
    m.box(4, 10, 2, 44, 38, 18, 'plank').gable(2, 8, 46, 36, 18, 11, 'roof', 'plank');
    m.box(3, 36, 2, 45, 39, 26, 'plankH').box(8, 36, 26, 40, 39, 32, 'plankH').box(7, 35, 31, 41, 40, 33, 't1').box(12, 39, 23, 36, 40, 29, 't1').box(14, 39, 25, 34, 40, 27, 'white');
    m.box(2, 39, 14, 46, 46, 16, 't2').box(3, 44, 2, 5, 46, 14, 'plank').box(43, 44, 2, 45, 46, 14, 'plank').box(3, 39, 2, 45, 46, 3, 'floor');
    m.box(20, 38, 3, 28, 40, 13, 'dark'); windows(m, 40, 6, [8, 34], 6, 6);
    m.cyl(38, 18, 2.6, 22, 36, 'brick').cyl(6, 43, 2.6, 3, 9, 'brown');
    return m;
  },
  factory() {
    const m = base(3, 2, 56);
    m.box(3, 8, 2, 69, 42, 24, 'tin');
    for (let k = 0; k < 3; k++) for (let i = 0; i < 22; i++) { const h = Math.round(11 * (1 - i / 22)); m.box(3 + k * 22 + i, 8, 24, 4 + k * 22 + i, 42, 25 + h, i === 0 ? 'glass' : 't2'); }
    m.box(3, 40, 22, 69, 43, 26, 't1').box(14, 40, 2, 50, 44, 23, 'iron').box(17, 42, 2, 47, 45, 19, 'dark').box(17, 44, 17, 47, 45, 19, 'hazard').box(14, 43, 2, 17, 45, 21, 'hazard').box(47, 43, 2, 50, 45, 21, 'hazard');
    for (let z = 6; z < 17; z += 3) m.box(17, 44, z, 47, 45, z + 1, 'iron');
    windows(m, 43, 9, [55, 62], 5, 7);
    m.cyl(62, 16, 4, 24, 50, 'brick', 3.4).cyl(62, 16, 3.8, 43, 47, 't1').cyl(62, 16, 2.2, 50, 51, 'black');
    m.box(5, 42, 2, 12, 46, 9, 'plankH').box(6, 42, 9, 11, 46, 14, 'olive');
    return m;
  },
  lab() {
    const m = base(2, 2, 58);
    m.box(4, 10, 2, 44, 42, 16, 'concrete').box(3, 9, 15, 45, 43, 18, 't1').box(6, 12, 17, 42, 40, 18, 'tin');
    m.cyl(20, 24, 13, 18, 21, 'iron').dome(20, 24, 12, 21, 'glass', 0.95);
    for (let a = 0; a < 6; a++) for (let t = 0; t <= 20; t++) { const p = (t / 20) * 1.57, r = 12.4 * Math.cos(p), q = (a * Math.PI) / 3; m.box(20 + r * Math.cos(q), 24 + r * Math.sin(q), Math.round(21 + 12 * Math.sin(p)), 21.5 + r * Math.cos(q), 25.5 + r * Math.sin(q), Math.round(22 + 12 * Math.sin(p)), 'steel'); }
    m.cyl(39, 18, 1.6, 18, 52, 'steel'); for (const z of [30, 37, 44]) m.cyl(39, 18, 4 - (z - 30) * 0.12, z, z + 2, 't1');
    m.cyl(39, 18, 2.6, 52, 56, 'lamp'); windows(m, 43, 6, [8, 15, 34], 5, 5);
    m.box(23, 41, 2, 31, 44, 12, 'iron').box(24, 43, 3, 30, 45, 11, 'glass').cyl(38, 36, 3.4, 18, 26, 'steel');
    return m;
  },
  turret() {
    const m = new Vox(24, 24, 12, 0, 0);
    m.cyl(12, 13, 11.6, 0, 3, 'concrete').cyl(12, 13, 11, 3, 6, 'bag').cyl(12, 13, 8, 3, 7, null).cyl(12, 13, 7.4, 3, 8, 'iron');
    return m;
  },
  shack0() { // the saloon that ran dry
    const m = new Vox(48, 48, 44, 0, 0);
    m.box(5, 12, 0, 43, 40, 18, 'plank').gable(3, 10, 45, 38, 18, 9, 'rust', 'plank').box(4, 38, 0, 44, 41, 28, 'plankH').box(12, 41, 20, 36, 42, 26, 'brown');
    m.box(20, 40, 0, 28, 42, 12, 'black').box(9, 41, 5, 15, 42, 11, 'black').box(33, 41, 5, 39, 42, 11, 'black').box(3, 42, 13, 38, 47, 15, 'rust').box(4, 45, 0, 6, 47, 13, 'plank').box(35, 45, 0, 37, 47, 13, 'plank');
    m.box(26, 14, 20, 36, 24, 30, null);
    return m;
  },
  shack1() { // mine head
    const m = new Vox(48, 48, 50, 0, 0);
    for (let i = 0; i < 36; i++) { const k = Math.round(i * 0.3); for (const [x, y] of [[6 + k, 12 + k], [40 - k, 12 + k], [6 + k, 40 - k], [40 - k, 40 - k]]) m.box(x, y, i, x + 3, y + 3, i + 1, 'plank'); }
    m.box(12, 16, 34, 36, 36, 37, 'plankH').wheel(24, 41, 7, 24, 27, 'iron', 'hub').box(8, 38, 10, 40, 40, 12, 'plank').box(12, 14, 0, 36, 34, 9, 'adobe2').box(18, 33, 0, 30, 35, 8, 'black').box(30, 38, 0, 42, 46, 6, 'rust').box(32, 40, 5, 40, 44, 7, 'gold');
    return m;
  },
  shack2() { // water tower
    const m = new Vox(48, 48, 56, 0, 0);
    for (const [x, y] of [[12, 14], [33, 14], [12, 35], [33, 35]]) m.box(x, y, 0, x + 3, y + 3, 24, 'plank');
    m.box(12, 36, 11, 36, 38, 13, 'plank').cyl(24, 26, 15, 23, 25, 'floor').cyl(24, 26, 13, 25, 42, 'plank').cyl(24, 26, 13.4, 29, 30, 'iron').cyl(24, 26, 13.4, 37, 38, 'iron').cyl(24, 26, 15, 42, 50, 'rust', 1);
    return m;
  },
};
function wallModel(mask) { // timber and sandbags; arms reach toward neighbouring walls: 1 up, 2 right, 4 down, 8 left
  const m = new Vox(24, 24, 18, 0, 0);
  const arm = (x0, y0, x1, y1) => m.box(x0, y0, 0, x1, y1, 9, 'bag').box(x0, y0, 9, x1, y1, 11, 't2');
  if (mask & 1) arm(8, 0, 16, 12);
  if (mask & 4) arm(8, 12, 16, 24);
  if (mask & 8) arm(0, 8, 12, 16);
  if (mask & 2) arm(12, 8, 24, 16);
  m.box(6, 6, 0, 18, 18, 12, 'bag').box(8, 8, 12, 16, 16, 16, 't1');
  return m;
}

// ============================================================================
// SPRITE CACHE — baked the first time each view is needed
// ============================================================================
export const DIRS = 32;
const models = new Map(), sprites = new Map();
const model = (key, make) => { let m = models.get(key); if (!m) models.set(key, m = make()); return m; };
const turnOf = (a, n) => ((Math.round((a / (Math.PI * 2)) * n) % n) + n) % n;

export function vehicle(k, team, a, load = 0) {
  const d = turnOf(a, DIRS), key = `${k}${load}|${team}|${d}`;
  let s = sprites.get(key);
  if (!s) sprites.set(key, s = bake(model(k + load, () => VEH[k](load)), { team, angle: (d / DIRS) * Math.PI * 2 + 1e-6, scale: 0.5 }));
  return s;
}
export function man(k, team, a, frame) {
  const d = turnOf(a, 8), key = `${k}${frame}|${team}|${d}`;
  let s = sprites.get(key);
  if (!s) sprites.set(key, s = bake(model(k + frame, () => soldier(k, frame)), { team, angle: (d / 8) * Math.PI * 2 + 1e-6, scale: 0.5 }));
  return s;
}
export function building(k, team, mask = 0) {
  const key = `${k}${mask}|${team}|b`;
  let s = sprites.get(key);
  if (!s) sprites.set(key, s = bake(k === 'wall' ? model('wall' + mask, () => wallModel(mask)) : model(k, BLD[k]), { team }));
  return s;
}
// Square picture for the wheel and the selection panel
export function icon(k, team) {
  const key = `${k}|${team}|icon`;
  let c = sprites.get(key);
  if (c) return c;
  c = makeCanvas(40, 34);
  const g = c.getContext('2d');
  const put = (s, z) => { const w = s.c.width * z, h = s.c.height * z; g.imageSmoothingEnabled = z < 1; g.imageSmoothingQuality = 'high'; g.drawImage(s.c, Math.round(20 - w / 2), Math.round(17 - h / 2), Math.round(w), Math.round(h)); };
  if (k === 'sell') { g.fillStyle = '#ffd34d'; g.font = '900 28px "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 20, 18); }
  else if (BLDS[k]) {
    const s = building(k, team, k === 'wall' ? 10 : 0), z = Math.min(1, 38 / s.c.width, 34 / s.c.height);
    put(s, z);
    if (k === 'turret') { const t = vehicle('gunT', team, 0.5); g.drawImage(t.c, 20 - t.ox, 22 - t.oy); }
  } else if (['rifle', 'rocket', 'engineer'].includes(k)) { const s = man(k, team, 0.78, 0); g.imageSmoothingEnabled = false; g.drawImage(s.c, 20 - s.ox * 1.8, 30 - s.oy * 1.8, s.c.width * 1.8, s.c.height * 1.8); }
  else { const s = vehicle(k, team, 0.6, k === 'truck' ? 1 : 0); g.drawImage(s.c, 20 - s.ox, 21 - s.oy); if (VEH[k + 'T']) { const t = vehicle(k + 'T', team, 0.6); g.drawImage(t.c, 20 - t.ox, 21 - t.oy); } }
  sprites.set(key, c);
  return c;
}
export const hasHead = (k) => !!VEH[k + 'T'];
