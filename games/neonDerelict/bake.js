// games/neonDerelict/bake.js — Turns the box map into a mesh with a baked, shadowed lightmap.
// Written as a generator so each window can spread the work over a few dozen frames.

import { solids, glass, deco, lights, MAT, clearLine, rayBox } from './map.js';

const DENSITY = 2.4; // lightmap texels per metre
export const ATLAS = 512;

const FACES = [
  { n: [1, 0, 0], k: 'px' }, { n: [-1, 0, 0], k: 'nx' },
  { n: [0, 1, 0], k: 'py' }, { n: [0, -1, 0], k: 'ny' },
  { n: [0, 0, 1], k: 'pz' }, { n: [0, 0, -1], k: 'nz' },
];

// Corner origin plus right (u) and down (v) edges, as seen by someone facing the surface
function faceQuad(b, k) {
  const X = b.x1 - b.x0, Y = b.y1 - b.y0, Z = b.z1 - b.z0;
  switch (k) {
    case 'px': return { o: [b.x1, b.y1, b.z1], u: [0, 0, -Z], v: [0, -Y, 0] };
    case 'nx': return { o: [b.x0, b.y1, b.z0], u: [0, 0, Z], v: [0, -Y, 0] };
    case 'pz': return { o: [b.x0, b.y1, b.z1], u: [X, 0, 0], v: [0, -Y, 0] };
    case 'nz': return { o: [b.x1, b.y1, b.z0], u: [-X, 0, 0], v: [0, -Y, 0] };
    case 'py': return { o: [b.x0, b.y1, b.z0], u: [X, 0, 0], v: [0, 0, Z] };
    default: return { o: [b.x0, b.y0, b.z1], u: [X, 0, 0], v: [0, 0, -Z] };
  }
}

const inside = (list, x, y, z) => {
  for (const b of list) if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && z > b.z0 && z < b.z1) return true;
  return false;
};
const near = (list, x0, y0, z0, x1, y1, z1) =>
  list.filter((b) => b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1 && b.z1 > z0 && b.z0 < z1);

const AMBIENT = [0.115, 0.12, 0.185];

// Light reaching a free-standing point: used for characters, guns and pickups
export function probe(x, y, z) {
  const out = { r: AMBIENT[0] * 1.5, g: AMBIENT[1] * 1.5, b: AMBIENT[2] * 1.5, dx: 0, dy: 0.3, dz: 0 };
  for (const l of lights) {
    const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > l.radius * l.radius || !clearLine(x, y, z, l.x, l.y, l.z, solids)) continue;
    const d = Math.sqrt(d2), f = (1 - d2 / (l.radius * l.radius)) ** 2 / (1 + d2 * 0.045);
    out.r += l.r * f; out.g += l.g * f; out.b += l.b * f;
    const w = (l.r + l.g + l.b) * f / (d + 0.01);
    out.dx += dx * w; out.dy += dy * w; out.dz += dz * w;
  }
  const m = Math.hypot(out.dx, out.dy, out.dz) || 1;
  out.dx /= m; out.dy /= m; out.dz /= m;
  return out;
}

export function* bakeWorld() {
  const all = [...solids.map((b) => [b, true]), ...deco.map((b) => [b, false])];
  // Collect visible faces first so the atlas can be packed tallest-first
  const faces = [];
  for (const [b] of all) {
    for (const F of FACES) {
      if (b.only && b.only !== F.k) continue;
      const q = faceQuad(b, F.k);
      const lu = Math.hypot(...q.u), lv = Math.hypot(...q.v);
      const mat = F.k === 'py' ? b.top : F.k === 'ny' ? b.bottom : b.mat;
      const w = Math.max(2, Math.min(ATLAS - 2, Math.ceil(lu * DENSITY) + 1));
      const h = Math.max(2, Math.min(ATLAS - 2, Math.ceil(lv * DENSITY) + 1));
      const neon = mat === MAT.NEON;
      const e = 0.04;
      const xs = [q.o[0], q.o[0] + q.u[0] + q.v[0]], ys = [q.o[1], q.o[1] + q.u[1] + q.v[1]], zs = [q.o[2], q.o[2] + q.u[2] + q.v[2]];
      const lo = [Math.min(...xs) - e, Math.min(...ys) - e, Math.min(...zs) - e], hi = [Math.max(...xs) + e, Math.max(...ys) + e, Math.max(...zs) + e];
      const touching = near(solids, lo[0], lo[1], lo[2], hi[0], hi[1], hi[2]);
      // drop faces that are completely buried in other boxes
      let open = false;
      const tu = Math.min(w, 60), tv = Math.min(h, 60);
      for (let j = 0; j < tv && !open; j++) for (let i = 0; i < tu && !open; i++) {
        const a = 0.01 + (i / (tu - 1)) * 0.98, c = 0.01 + (j / (tv - 1)) * 0.98;
        const p = [0, 1, 2].map((d) => q.o[d] + q.u[d] * a + q.v[d] * c + F.n[d] * 0.02);
        if (!inside(touching, p[0], p[1], p[2])) open = true;
      }
      if (open) faces.push({ b, F, q, lu, lv, mat, w: neon ? 1 : w, h: neon ? 1 : h, neon, touching, lo, hi });
    }
  }
  yield 0.05;

  faces.sort((p, r) => r.h - p.h);
  let px = 0, py = 0, row = 0;
  for (const f of faces) {
    if (px + f.w + 1 > ATLAS) { px = 0; py += row + 1; row = 0; }
    f.ax = px; f.ay = py;
    px += f.w + 1;
    row = Math.max(row, f.h);
  }
  const H = Math.max(64, py + row + 1);
  const map = new Float32Array(ATLAS * H * 4);

  const verts = [];
  const lightBoxes = lights.map((l) => near(solids, l.x - l.radius, l.y - l.radius, l.z - l.radius, l.x + l.radius, l.y + l.radius, l.z + l.radius));
  const AO = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39996, z = 0.18 + (i / 9) * 0.8, r = Math.sqrt(1 - z * z);
    AO.push([Math.cos(a) * r, Math.sin(a) * r, z]);
  }

  for (let fi = 0; fi < faces.length; fi++) {
    const f = faces[fi], { q, F } = f;
    if (!f.neon) {
      const N = F.n, w = f.w, h = f.h;
      const ul = f.lu || 1, vl = f.lv || 1;
      const U = q.u.map((v) => v / ul), V = q.v.map((v) => v / vl);
      // lights in front of the face and in range, with only the boxes that could shadow it
      const set = [];
      lights.forEach((l, i) => {
        const side = (l.x - q.o[0]) * N[0] + (l.y - q.o[1]) * N[1] + (l.z - q.o[2]) * N[2];
        if (side <= 0 || side > l.radius) return;
        const cx = Math.max(f.lo[0], Math.min(l.x, f.hi[0])), cy = Math.max(f.lo[1], Math.min(l.y, f.hi[1])), cz = Math.max(f.lo[2], Math.min(l.z, f.hi[2]));
        if (Math.hypot(l.x - cx, l.y - cy, l.z - cz) > l.radius) return;
        set.push({ l, boxes: near(lightBoxes[i], Math.min(f.lo[0], l.x), Math.min(f.lo[1], l.y), Math.min(f.lo[2], l.z), Math.max(f.hi[0], l.x), Math.max(f.hi[1], l.y), Math.max(f.hi[2], l.z)) });
      });
      const R = 1.5;
      const aoBoxes = near(solids, f.lo[0] - R, f.lo[1] - R, f.lo[2] - R, f.hi[0] + R, f.hi[1] + R, f.hi[2] + R);
      const buf = new Float32Array(w * h * 3), ok = new Uint8Array(w * h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const a = Math.min(ul - 0.03, Math.max(0.03, (i / (w - 1)) * ul)), c = Math.min(vl - 0.03, Math.max(0.03, (j / (h - 1)) * vl));
        const x = q.o[0] + U[0] * a + V[0] * c + N[0] * 0.03, y = q.o[1] + U[1] * a + V[1] * c + N[1] * 0.03, z = q.o[2] + U[2] * a + V[2] * c + N[2] * 0.03;
        if (inside(f.touching, x, y, z)) continue;
        let r = 0, g = 0, b = 0;
        for (const { l, boxes } of set) {
          const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > l.radius * l.radius) continue;
          const d = Math.sqrt(d2), nd = (dx * N[0] + dy * N[1] + dz * N[2]) / d;
          if (nd <= 0) continue;
          let blocked = false;
          for (const bx of boxes) if (rayBox(x, y, z, dx / d, dy / d, dz / d, bx.x0, bx.y0, bx.z0, bx.x1, bx.y1, bx.z1) < d) { blocked = true; break; }
          if (blocked) continue;
          const k = ((1 - d2 / (l.radius * l.radius)) ** 2 / (1 + d2 * 0.045)) * (nd * 0.8 + 0.2);
          r += l.r * k; g += l.g * k; b += l.b * k;
        }
        let occ = 0;
        for (const s of AO) {
          const dx = U[0] * s[0] + V[0] * s[1] + N[0] * s[2], dy = U[1] * s[0] + V[1] * s[1] + N[1] * s[2], dz = U[2] * s[0] + V[2] * s[1] + N[2] * s[2];
          let t = R;
          for (const bx of aoBoxes) { const d = rayBox(x, y, z, dx, dy, dz, bx.x0, bx.y0, bx.z0, bx.x1, bx.y1, bx.z1); if (d < t) t = d; }
          occ += 1 - t / R;
        }
        const ao = 1 - (occ / AO.length) * 0.95, k = (j * w + i) * 3;
        const da = 0.45 + 0.55 * ao;
        buf[k] = (AMBIENT[0] * ao + r * da); buf[k + 1] = (AMBIENT[1] * ao + g * da); buf[k + 2] = (AMBIENT[2] * ao + b * da);
        ok[j * w + i] = 1;
      }
      // soften shadow edges; the same pass bleeds light into texels hidden inside other boxes
      let src = buf, valid = ok;
      for (let pass = 0; pass < 3; pass++) {
        const dst = new Float32Array(src.length), v2 = new Uint8Array(valid.length);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const id = j * w + i;
          if (valid[id] && pass > 0) { dst.set(src.subarray(id * 3, id * 3 + 3), id * 3); v2[id] = 1; continue; }
          let r = 0, g = 0, b = 0, sum = 0;
          for (let y = Math.max(0, j - 1); y <= Math.min(h - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(w - 1, i + 1); x++) {
            const s = y * w + x;
            if (!valid[s]) continue;
            const k = x === i && y === j ? 3 : 1;
            r += src[s * 3] * k; g += src[s * 3 + 1] * k; b += src[s * 3 + 2] * k; sum += k;
          }
          if (!sum) continue;
          dst[id * 3] = r / sum; dst[id * 3 + 1] = g / sum; dst[id * 3 + 2] = b / sum; v2[id] = 1;
        }
        src = dst; valid = v2;
      }
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const s = (j * w + i) * 3, d = ((f.ay + j) * ATLAS + f.ax + i) * 4;
        map[d] = src[s]; map[d + 1] = src[s + 1]; map[d + 2] = src[s + 2]; map[d + 3] = 1;
      }
    }

    // two triangles; texture is mapped in world space so neighbouring boxes line up
    const corner = (a, c) => {
      const p = [0, 1, 2].map((d) => q.o[d] + q.u[d] * a + q.v[d] * c);
      let tu, tv;
      if (f.b.fit) { tu = a; tv = c; } else if (F.n[1]) { tu = p[0] / 2; tv = p[2] / 2; } else {
        tu = (F.n[0] ? -p[2] * F.n[0] : p[0] * F.n[2]) / 2; tv = -p[1] / 2;
      }
      const lu = (f.ax + 0.5 + a * (f.w - 1)) / ATLAS, lv = (f.ay + 0.5 + c * (f.h - 1)) / H;
      verts.push(p[0], p[1], p[2], F.n[0], F.n[1], F.n[2], tu, tv, lu, lv, f.mat, ...f.b.tint);
    };
    corner(0, 0); corner(0, 1); corner(1, 1);
    corner(0, 0); corner(1, 1); corner(1, 0);
    yield 0.05 + 0.95 * ((fi + 1) / faces.length);
  }

  // Glass panes: one quad each, drawn blended
  const pane = [];
  for (const b of glass) {
    const thin = b.y1 - b.y0 < 0.2 ? 'ny' : b.x1 - b.x0 < 0.2 ? (b.x0 > 0 ? 'nx' : 'px') : (b.z0 > 0 ? 'nz' : 'pz');
    const q = faceQuad(b, thin), n = FACES.find((f) => f.k === thin).n;
    for (const [a, c] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
      pane.push(...[0, 1, 2].map((d) => q.o[d] + q.u[d] * a + q.v[d] * c), ...n, a * Math.hypot(...q.u), c * Math.hypot(...q.v));
    }
  }
  return { verts: new Float32Array(verts), stride: 14, map, H, glass: new Float32Array(pane) };
}
