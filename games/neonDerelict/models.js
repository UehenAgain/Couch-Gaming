// games/neonDerelict/models.js — Low-poly marines, guns and pickups, built from tapered blocks.
// Vertex: pos3, normal3, rgb3, glow, paint (how much of the player's colour to mix in).

export const MODEL_STRIDE = 11;

const data = [];
const meshes = {};

const STEEL = [0.36, 0.39, 0.48], DARK = [0.13, 0.14, 0.2], MID = [0.23, 0.25, 0.34], SUIT = [0.16, 0.17, 0.24], LIGHT = [0.66, 0.7, 0.8];
const GOLD = [0.8, 0.55, 0.2];

function tri(a, b, c, col, glow, paint) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n) || 1;
  n = n.map((q) => q / l);
  for (const p of [a, b, c]) data.push(...p, ...n, ...col, glow, paint);
}
const quad = (a, b, c, d, ...r) => { tri(a, b, c, ...r); tri(a, c, d, ...r); };

// Block centred on (x,y,z). o.t = [sx,sz] scale of the top face, o.f = [sx,sy] scale of the front (-z) face.
function block(x, y, z, w, h, d, col, o = {}) {
  const { t = [1, 1], f = [1, 1], glow = 0, paint = 0, rx = 0, rz = 0, shift = 0 } = o;
  const P = (sx, sy, sz) => {
    let px = (sx * w) / 2, py = (sy * h) / 2, pz = (sz * d) / 2;
    if (sy > 0) { px *= t[0]; pz = pz * t[1] + shift; }
    if (sz < 0) { px *= f[0]; py *= f[1]; }
    if (rx) { const c = Math.cos(rx), s = Math.sin(rx), q = py * c - pz * s; pz = py * s + pz * c; py = q; }
    if (rz) { const c = Math.cos(rz), s = Math.sin(rz), q = px * c - py * s; py = px * s + py * c; px = q; }
    return [px + x, py + y, pz + z];
  };
  const a = P(-1, -1, 1), b = P(1, -1, 1), c = P(1, 1, 1), e = P(-1, 1, 1);
  const A = P(-1, -1, -1), B = P(1, -1, -1), C = P(1, 1, -1), E = P(-1, 1, -1);
  const r = [col, glow, paint];
  quad(a, b, c, e, ...r); quad(B, A, E, C, ...r);
  quad(b, B, C, c, ...r); quad(A, a, e, E, ...r);
  quad(e, c, C, E, ...r); quad(A, B, b, a, ...r);
}
// Tube along z
function tube(x, y, z, r0, r1, len, col, o = {}) {
  const { glow = 0, paint = 0, n = 8 } = o;
  const at = (i, r, zz) => { const a = ((i + 0.5) / n) * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r, zz]; };
  const z0 = z + len / 2, z1 = z - len / 2;
  for (let i = 0; i < n; i++) {
    quad(at(i, r0, z0), at(i, r1, z1), at(i + 1, r1, z1), at(i + 1, r0, z0), col, glow, paint);
    tri([x, y, z0], at(i, r0, z0), at(i + 1, r0, z0), col, glow, paint);
    tri([x, y, z1], at(i + 1, r1, z1), at(i, r1, z1), col, glow, paint);
  }
}
function mesh(name, fn) {
  const start = data.length / MODEL_STRIDE;
  fn();
  meshes[name] = { start, count: data.length / MODEL_STRIDE - start };
}

const W = [1, 1, 1];
const G = { glow: 1, paint: 1 }; // lit strips in the wearer's colour
const PAINTED = { paint: 0.8 };

// ---- Marine. Each part is modelled around its joint.
mesh('torso', () => {
  block(0, 0.08, 0, 0.36, 0.2, 0.24, SUIT, { t: [1.1, 1.1] });
  block(0, 0.33, -0.01, 0.52, 0.34, 0.32, STEEL, { t: [1.08, 0.9], paint: 0.8 });
  block(0, 0.36, -0.17, 0.34, 0.2, 0.07, MID, { t: [1.15, 1], f: [0.85, 0.8] });
  block(0, 0.38, -0.212, 0.16, 0.035, 0.02, W, G);
  block(0, 0.53, 0, 0.3, 0.08, 0.26, DARK);
  block(0, 0.33, 0.22, 0.36, 0.38, 0.16, DARK, { t: [0.85, 0.7] });
  block(-0.11, 0.33, 0.31, 0.045, 0.28, 0.03, W, G);
  block(0.11, 0.33, 0.31, 0.045, 0.28, 0.03, W, G);
  for (const s of [-1, 1]) {
    block(s * 0.36, 0.46, 0, 0.22, 0.17, 0.28, STEEL, { t: [0.72, 0.75], paint: 0.95 });
    block(s * 0.37, 0.385, 0, 0.23, 0.025, 0.29, W, G);
  }
});
mesh('pelvis', () => {
  block(0, 0, 0, 0.36, 0.18, 0.25, MID, { t: [1.05, 1] });
  block(0, 0.05, -0.12, 0.12, 0.09, 0.05, GOLD);
  block(-0.2, 0, 0.02, 0.08, 0.15, 0.16, DARK); block(0.2, 0, 0.02, 0.08, 0.15, 0.16, DARK);
});
mesh('head', () => {
  block(0, 0.14, 0.01, 0.27, 0.27, 0.31, STEEL, { t: [0.76, 0.74], paint: 0.85 });
  block(0, 0.05, -0.12, 0.2, 0.12, 0.12, DARK, { f: [0.7, 0.8] });
  block(0, 0.155, -0.135, 0.245, 0.075, 0.07, W, { glow: 1, paint: 0.75, f: [0.86, 0.9] });
  block(0, 0.29, 0.03, 0.05, 0.06, 0.25, DARK, { t: [0.6, 0.7] });
  for (const s of [-1, 1]) block(s * 0.15, 0.13, 0.03, 0.05, 0.12, 0.12, MID);
});
mesh('thigh', () => {
  block(0, -0.2, 0, 0.15, 0.4, 0.18, SUIT, { t: [1.15, 1.1] });
  block(0, -0.18, -0.07, 0.15, 0.26, 0.09, STEEL, { paint: 0.7 });
});
mesh('shin', () => {
  block(0, -0.2, 0.01, 0.14, 0.38, 0.17, MID, { t: [1.05, 0.9] });
  block(0, -0.02, -0.08, 0.14, 0.13, 0.08, STEEL, PAINTED);
  block(0, -0.23, -0.08, 0.12, 0.24, 0.06, STEEL, { paint: 0.7 });
  block(0, -0.41, -0.05, 0.17, 0.1, 0.32, DARK, { t: [0.9, 0.7], shift: 0.04 });
  block(0, -0.33, 0.1, 0.06, 0.12, 0.03, W, G);
});
mesh('arm', () => { // whole arm pointing forward from the shoulder
  block(0, -0.12, 0, 0.12, 0.28, 0.13, SUIT);
  block(0, -0.25, -0.02, 0.13, 0.12, 0.15, STEEL, { paint: 0.6 });
  block(0, -0.25, -0.19, 0.115, 0.115, 0.28, STEEL, { f: [0.8, 0.8], paint: 0.75 });
  block(0, -0.25, -0.36, 0.09, 0.09, 0.1, DARK);
});

mesh('fore', () => { // first-person forearm; the hand is at the origin and the elbow trails back
  block(0, 0, 0, 0.075, 0.085, 0.1, DARK, { f: [0.85, 0.9] });
  block(0, 0.045, -0.01, 0.06, 0.02, 0.07, STEEL, { paint: 0.8 });
  block(0, 0, 0.09, 0.07, 0.075, 0.08, SUIT);
  block(0, 0.005, 0.26, 0.115, 0.115, 0.27, STEEL, { f: [0.78, 0.78], paint: 0.85 });
  block(0, 0.066, 0.26, 0.03, 0.012, 0.2, W, G);
});

// ---- Guns. Origin is the grip, barrel towards -z.
mesh('pulse', () => {
  const g = { glow: 1 }, c = [0.35, 0.9, 1];
  block(0, 0.02, -0.08, 0.075, 0.12, 0.42, MID, { f: [0.8, 0.8] });
  block(0, 0.09, -0.06, 0.05, 0.035, 0.32, DARK);
  block(0, -0.09, 0.04, 0.05, 0.15, 0.07, DARK, { rx: -0.25 });
  block(0, -0.1, -0.14, 0.05, 0.13, 0.08, STEEL, { rx: 0.18 });
  block(0, 0.0, 0.2, 0.06, 0.1, 0.16, DARK, { rx: 0.08 });
  tube(0, 0.03, -0.4, 0.026, 0.022, 0.26, STEEL);
  tube(0, 0.03, -0.5, 0.034, 0.03, 0.07, DARK);
  block(0.04, 0.03, -0.12, 0.008, 0.03, 0.24, c, g); block(-0.04, 0.03, -0.12, 0.008, 0.03, 0.24, c, g);
  block(0, 0.125, 0.02, 0.03, 0.035, 0.05, LIGHT); block(0, 0.125, -0.006, 0.02, 0.02, 0.006, c, g);
});
mesh('shred', () => {
  const g = { glow: 1 }, c = [1, 0.62, 0.2];
  block(0, 0.02, 0.02, 0.1, 0.13, 0.3, MID, { f: [0.9, 0.9] });
  block(0, -0.09, 0.08, 0.055, 0.15, 0.07, DARK, { rx: -0.28 });
  block(0, 0, 0.24, 0.07, 0.11, 0.2, [0.34, 0.2, 0.12], { rx: 0.12 });
  tube(-0.032, 0.05, -0.32, 0.034, 0.034, 0.46, STEEL); tube(0.032, 0.05, -0.32, 0.034, 0.034, 0.46, STEEL);
  tube(-0.032, 0.05, -0.545, 0.024, 0.024, 0.02, DARK); tube(0.032, 0.05, -0.545, 0.024, 0.024, 0.02, DARK);
  block(0, -0.015, -0.28, 0.12, 0.07, 0.2, [0.34, 0.2, 0.12], { f: [0.9, 0.9] });
  block(0, 0.092, -0.1, 0.03, 0.02, 0.12, c, g);
  block(0.054, 0.02, 0.02, 0.01, 0.04, 0.18, c, g); block(-0.054, 0.02, 0.02, 0.01, 0.04, 0.18, c, g);
});
mesh('rail', () => {
  const g = { glow: 1 }, c = [0.72, 0.42, 1];
  block(0, 0, 0.04, 0.085, 0.14, 0.32, LIGHT, { f: [0.8, 0.85] });
  block(0, -0.1, 0.07, 0.05, 0.15, 0.07, DARK, { rx: -0.25 });
  block(0, -0.01, 0.26, 0.06, 0.12, 0.18, MID, { rx: 0.1 });
  block(0, 0.05, -0.42, 0.032, 0.035, 0.7, STEEL); block(0, -0.035, -0.42, 0.032, 0.035, 0.7, STEEL);
  block(0, 0.008, -0.4, 0.014, 0.035, 0.62, c, g);
  for (const z of [-0.2, -0.38, -0.56]) block(0, 0.008, z, 0.07, 0.14, 0.035, DARK);
  tube(0, 0.13, 0, 0.028, 0.034, 0.2, DARK); tube(0, 0.13, -0.102, 0.026, 0.026, 0.008, c, g);
  block(0.046, 0, 0.04, 0.008, 0.06, 0.2, c, g); block(-0.046, 0, 0.04, 0.008, 0.06, 0.2, c, g);
});
mesh('rocket', () => {
  const g = { glow: 1 }, c = [1, 0.42, 0.16];
  tube(0, 0.06, -0.12, 0.085, 0.085, 0.78, MID, { n: 10 });
  tube(0, 0.06, -0.53, 0.105, 0.115, 0.08, DARK, { n: 10 });
  tube(0, 0.06, -0.572, 0.08, 0.08, 0.01, c, { glow: 0.8, n: 10 });
  tube(0, 0.06, -0.3, 0.092, 0.092, 0.03, c, { glow: 1, n: 10 });
  tube(0, 0.06, 0.05, 0.097, 0.097, 0.16, STEEL, { n: 10 });
  block(0, -0.08, 0.04, 0.055, 0.16, 0.08, DARK, { rx: -0.25 });
  block(0, -0.06, -0.24, 0.05, 0.12, 0.07, DARK);
  block(-0.1, 0.12, -0.1, 0.05, 0.07, 0.16, DARK); block(-0.1, 0.12, -0.184, 0.03, 0.04, 0.008, c, g);
  block(0, 0.155, 0.05, 0.05, 0.02, 0.16, GOLD);
});
mesh('missile', () => {
  tube(0, 0, 0, 0.07, 0.07, 0.3, LIGHT); tube(0, 0, -0.2, 0.07, 0.015, 0.12, [1, 0.35, 0.15], { glow: 0.5 });
  tube(0, 0, 0.17, 0.055, 0.065, 0.04, [1, 0.7, 0.3], { glow: 1 });
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; block(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0.12, i % 2 ? 0.015 : 0.09, i % 2 ? 0.09 : 0.015, 0.1, DARK); }
});

// ---- Pickups
const cross = (s, c) => {
  const g = { glow: 0.85 };
  block(0, 0, 0, 0.44 * s, 0.15 * s, 0.15 * s, c, g); block(0, 0, 0, 0.15 * s, 0.44 * s, 0.15 * s, c, g);
  block(0, 0, 0, 0.18 * s, 0.18 * s, 0.2 * s, W, g);
};
mesh('health', () => cross(1, [0.25, 1, 0.5]));
mesh('mega', () => {
  cross(1.6, [0.3, 0.75, 1]);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; block(Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0, 0.13, 0.05, 0.1, LIGHT, { rz: a + Math.PI / 2 }); }
});
mesh('ammo', () => {
  block(0, 0, 0, 0.44, 0.28, 0.28, [0.3, 0.33, 0.24], { t: [0.94, 0.9] });
  block(0, 0.02, 0, 0.45, 0.06, 0.29, [1, 0.75, 0.25], { glow: 0.9 });
  block(0, 0.17, 0, 0.18, 0.05, 0.05, DARK);
});
mesh('cube', () => block(0, 0, 0, 1, 1, 1, STEEL, { paint: 0.7 }));

export const MESHES = meshes;
export const MODEL_DATA = new Float32Array(data);
