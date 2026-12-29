// games/goldFront/render.js — One commander's view of the battlefield, drawn small and blown up into chunky pixels.

import { T, UNITS, BLDS, TEAMS, TRUCK_LOAD } from './data.js';
import { MW, MH, WORLD_W, WORLD_H, PROPS, GOLD, hash } from './map.js';
import { makeCanvas } from './voxel.js';
import { vehicle, man, building, hasHead } from './models.js';
import { goldSprite } from './terrain.js';

const N = MW * MH;
export const TINTS = ['#ffe27a', '#8ff7ff', '#b6ff8a', '#ffb0f0']; // cursor colour per controller
const R = Math.round;

// ============================================================================
// FOG — unpacked from the compact string the Host sends
// ============================================================================
class Fog {
  constructor() { this.src = null; this.v = new Uint8Array(N); this.c = makeCanvas(MW + 2, MH + 2); this.g = this.c.getContext('2d'); this.img = this.g.createImageData(MW + 2, MH + 2); this.soft = new Float32Array(N); }
  set(str) {
    const fresh = this.src !== str;
    this.src = str;
    if (fresh) for (let i = 0, k = 0; k < str.length; k++) { const c = str.charCodeAt(k) - 48; this.v[i++] = c & 3; if (i < N) this.v[i++] = (c >> 2) & 3; if (i < N) this.v[i++] = (c >> 4) & 3; }
  }
  paint(dt) { // ease each tile so the shroud rolls back instead of popping
    const d = this.img.data, k = Math.min(1, dt * 7);
    for (let y = -1; y <= MH; y++) for (let x = -1; x <= MW; x++) {
      const i = Math.max(0, Math.min(MH - 1, y)) * MW + Math.max(0, Math.min(MW - 1, x)), want = this.v[i] === 2 ? 0 : this.v[i] === 1 ? 0.44 : 1;
      if (x >= 0 && y >= 0 && x < MW && y < MH) this.soft[i] += (want - this.soft[i]) * k;
      const o = ((y + 1) * (MW + 2) + x + 1) * 4;
      d[o] = 14; d[o + 1] = 8; d[o + 2] = 14; d[o + 3] = this.soft[i] * 255;
    }
    this.g.putImageData(this.img, 0, 0);
  }
  at(x, y) { return this.v[Math.max(0, Math.min(MH - 1, Math.floor(y / T))) * MW + Math.max(0, Math.min(MW - 1, Math.floor(x / T)))]; }
}

// ============================================================================
// EFFECTS — each window invents its own particles from the shared event list
// ============================================================================
class Fx {
  constructor() { this.reset(''); }
  reset(m) { this.match = m; this.last = 0; this.p = []; this.scars = []; this.text = []; this.t = 0; this.puff = 0; }
  add(x, y, vx, vy, life, size, col, o) { if (this.p.length < 900) this.p.push({ x, y, z: 0, vx, vy, vz: 0, life, max: life, size, col, ...o }); }
  burst(x, y, n, sp, cols, life, size, o) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = sp * (0.25 + Math.random()); this.add(x, y, Math.cos(a) * v, Math.sin(a) * v * 0.7, life * (0.5 + Math.random() * 0.7), size * (0.6 + Math.random() * 0.7), cols[(Math.random() * cols.length) | 0], o); } }
  smoke(x, y, n, size, dark) { for (let i = 0; i < n; i++) this.add(x + (Math.random() - 0.5) * size * 2, y + (Math.random() - 0.5) * size, 5 + Math.random() * 6, -8 - Math.random() * 12, 0.8 + Math.random() * 0.9, size * (0.6 + Math.random() * 0.6), dark ? ['#2b2426', '#3b3233', '#4d4240'][i % 3] : ['#a89a86', '#c0b19a', '#8d8070'][i % 3], { grow: 1.5, soft: 1 }); }
  scar(x, y, r) { this.scars.push({ x, y, r, s: Math.random() * 99 }); if (this.scars.length > 90) this.scars.shift(); }
  boom(x, y, s) {
    this.add(x, y - 4, 0, 0, 0.1, 9 + s * 8, '#fffbe0', { flash: 1 });
    this.burst(x, y - 4, 10 + s * 9, 34 + s * 16, ['#fff0a0', '#ffc03a', '#ff7a1e', '#d8401a'], 0.5, 3 + s * 1.3, { hot: 1 });
    this.burst(x, y, 6 + s * 5, 60 + s * 16, ['#3a2a26', '#6b4a34', '#1e1618'], 0.8, 2, { vz: 80 + s * 20, grav: 1 });
    this.smoke(x, y - 6, 5 + s * 4, 5 + s * 2, true);
    this.scar(x, y, 8 + s * 5);
  }
  event(e) {
    const c = Math.cos(e.a || 0), s = Math.sin(e.a || 0);
    if (e.k === 'mg') { this.add(e.x, e.y, 0, 0, 0.06, 4, '#fff2a8', { flash: 1 }); this.add(e.x, e.y, 0, 0, 0.07, 1, '#ffe89a', { line: [e.x2, e.y2] }); this.burst(e.x2, e.y2, 2, 24, ['#ffe08a', '#d8b27a'], 0.18, 1.4); }
    else if (e.k === 'muzzle') { this.add(e.x + c * 3, e.y + s * 3, 0, 0, 0.08, e.s === 'arc' ? 12 : 8, '#fff0b0', { flash: 1 }); for (let i = 0; i < 5; i++) this.add(e.x, e.y, c * (20 + i * 9), s * (20 + i * 9), 0.35, 3, '#cbbba4', { grow: 1.3, soft: 1 }); if (e.s === 'rocket') this.smoke(e.x - c * 10, e.y - s * 10, 3, 3); }
    else if (e.k === 'hit') { this.add(e.x, e.y, 0, 0, 0.08, 8 * e.s, '#fff4c0', { flash: 1 }); this.burst(e.x, e.y, 7 * e.s, 40, ['#ffd060', '#ff8a2a', '#b89060'], 0.32, 2.6, { hot: 1 }); this.burst(e.x, e.y, 4 * e.s, 44, ['#8a6238', '#5c3a22'], 0.5, 1.8, { vz: 60, grav: 1 }); if (e.s > 1) { this.smoke(e.x, e.y, 5, 6); this.scar(e.x, e.y, 13); } }
    else if (e.k === 'boom') { if (e.w > 1) for (let i = 0; i < e.w * 3; i++) this.boom(e.x + (Math.random() - 0.5) * e.w * 24, e.y + (Math.random() - 0.5) * 34, Math.min(3, e.s)); else this.boom(e.x, e.y, e.s); }
    else if (e.k === 'die') { this.burst(e.x, e.y - 4, 7, 26, ['#a03226', '#7a221c', TEAMS[e.team].color], 0.5, 2, { vz: 40, grav: 1 }); this.scars.push({ x: e.x, y: e.y, body: e.team, s: this.t, r: 0 }); }
    else if (e.k === 'dust') for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28; this.add(e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r * 0.7, Math.cos(a) * 16, Math.sin(a) * 9 - 5, 0.7, 5, '#cda873', { grow: 1.4, soft: 1 }); }
    else if (e.k === 'coin') this.text.push({ x: e.x, y: e.y - 14, s: `+${e.n}`, t: 0, team: e.team });
    else if (e.k === 'capture') for (let i = 0; i < 40; i++) this.add(e.x + (Math.random() - 0.5) * 50, e.y + 14, 0, -20 - Math.random() * 50, 0.9, 2.4, i % 2 ? '#ffffff' : TEAMS[e.team].light);
  }
  update(state) {
    if (this.match !== state.match) this.reset(state.match);
    if (this.t === state.time) return 0; // two commanders sharing a monitor, or paused
    const dt = Math.min(0.1, Math.max(0, state.time - this.t));
    this.t = state.time;
    for (const e of state.ev) if (e.id > this.last) { this.event(e); this.last = e.id; }
    this.puff -= dt;
    if (this.puff <= 0) {
      this.puff = 0.12;
      for (const b of state.blds) {
        const d = BLDS[b.k], x = b.cx * T, y = b.cy * T;
        if (b.p < 1) { if (b.k !== 'wall' && Math.random() < 0.3) this.burst(x + Math.random() * d.w * T, y + d.h * T - 8, 2, 20, ['#ffe08a', '#fff'], 0.3, 1.2); continue; }
        const hurt = b.hp / d.hp;
        if (hurt < 0.6 && b.k !== 'wall') { const q = hash(b.id, 1); this.smoke(x + d.w * T * (0.25 + q * 0.5), y + 8, 1, 5, true); if (hurt < 0.35) this.add(x + d.w * T * (0.2 + hash(b.id, 2) * 0.6) + Math.random() * 6, y + 14, 0, -16, 0.4, 5, Math.random() < 0.5 ? '#ffb43a' : '#ff6a1e', { hot: 1 }); }
        else if (Math.random() < 0.4) {
          if (b.k === 'power') this.add(x + (Math.random() < 0.5 ? 14 : 32), y - 30, 5, -10, 1.3, 4, '#d8cdbd', { grow: 1.8, soft: 1 });
          else if (b.k === 'factory' && b.busy) this.add(x + 62, y - 34, 5, -10, 1.2, 4, '#6b5f58', { grow: 1.8, soft: 1 });
          else if (b.k === 'refinery') this.add(x + 63, y + 1, 4, -9, 1, 3, '#bfae96', { grow: 1.8, soft: 1 });
        }
      }
      for (const u of state.units) {
        const d = UNITS[u.k];
        if (u.mv && d.armor !== 'inf') this.add(u.x - Math.cos(u.a) * 10, u.y - Math.sin(u.a) * 10 + 2, 0, -4, 0.55, u.k === 'scout' ? 5 : 3.6, '#d2ad78', { grow: 1.6, soft: 1 });
        if (d.armor !== 'inf' && u.hp < d.hp * 0.4) this.smoke(u.x, u.y - 8, 1, 3, true);
        if (u.act === 'dig') { this.burst(u.x + Math.cos(u.a) * 6, u.y + 4, 2, 24, ['#ffd64a', '#fff0a0', '#a8743a'], 0.4, 1.6, { vz: 50, grav: 1 }); }
        if (u.act === 'dump') this.burst(u.x, u.y - 12, 2, 16, ['#ffd64a', '#fff0a0'], 0.35, 1.6, { vz: 30, grav: 1 });
        if (u.act === 'fix') this.burst(u.x + Math.cos(u.a) * 8, u.y - 6 + Math.sin(u.a) * 8, 2, 26, ['#fff', '#9fe8ff', '#ffe08a'], 0.2, 1.2);
      }
      for (const s of state.shots) if (s.k === 'rocket') this.add(s.x, s.y, 0, -3, 0.5, 2.6, '#d8d0c4', { grow: 1.5, soft: 1 });
    }
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i];
      q.life -= dt;
      if (q.life <= 0) { this.p[i] = this.p[this.p.length - 1]; this.p.pop(); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.grav) { q.vz -= 260 * dt; q.z += q.vz * dt; if (q.z < 0) { q.z = 0; q.vx *= 0.5; q.vy *= 0.5; q.vz *= -0.3; } } else { q.vx *= 1 - dt * 2.4; q.vy *= 1 - dt * 1.6; }
    }
    this.text = this.text.filter((q) => (q.t += dt) < 1.3);
    return dt;
  }
}

const buffers = new Map();
const fogs = [new Fog(), new Fog()];
const fx = new Fx();
let glyphs = null; // the HUD lends us its pixel lettering
export const useText = (fn) => { glyphs = fn; };
export function frame(state) { // once per window per frame
  const dt = fx.update(state);
  state.teams.forEach((tm, t) => { fogs[t].set(tm.fog); if (dt) fogs[t].paint(dt); });
}
export const fogOf = (t) => fogs[t];

const DISC = new Map();
function disc(size) { // chunky filled circles
  size = Math.max(1, Math.min(60, R(size)));
  let d = DISC.get(size);
  if (!d) { d = []; const r = size / 2; for (let y = 0; y < size; y++) { const w = Math.sqrt(Math.max(0, r * r - (y + 0.5 - r) ** 2)); const x0 = R(r - w), x1 = R(r + w); if (x1 > x0) d.push(x0, y, x1 - x0); } DISC.set(size, d); }
  return d;
}
function blot(g, x, y, size) { const d = disc(size), o = R(x - size / 2), p = R(y - size / 2); for (let i = 0; i < d.length; i += 3) g.fillRect(o + d[i], p + d[i + 1], d[i + 2], 1); }

function bracket(g, x0, y0, x1, y1, col, l = 5) {
  for (const [c, o] of [['rgba(20,8,12,0.8)', 1], [col, 0]]) {
    g.fillStyle = c;
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { g.fillRect(sx > 0 ? x + o : x - l + 1 + o, y + o, l, 1); g.fillRect(x + o, sy > 0 ? y + o : y - l + 1 + o, 1, l); }
  }
}
function bar(g, x, y, w, k, col) {
  g.fillStyle = 'rgba(20,8,12,0.85)'; g.fillRect(x - 1, y - 1, w + 2, 4);
  g.fillStyle = col || (k > 0.6 ? '#6ee04a' : k > 0.3 ? '#f6c93a' : '#f04a2e'); g.fillRect(x, y, Math.max(1, R(w * k)), 2);
}

// ============================================================================
// ONE VIEW
// ============================================================================
// cell: { key, w, h } in CSS pixels. Returns the world-to-cell mapping for the HUD.
export function drawWorld(ctx, state, p, cell, ground, dpr, all) {
  const { w, h } = cell, dw = w * dpr, dh = h * dpr;
  let z = Math.min(dw / (p.vw * 2), dh / (p.vh * 2));
  z = z >= 2 ? Math.floor(z * 2) / 2 : Math.max(0.5, Math.floor(z * 4) / 4);
  const W = Math.ceil(dw / z), H = Math.ceil(dh / z);
  let b = buffers.get(cell.key);
  if (!b) buffers.set(cell.key, b = makeCanvas(W, H));
  if (b.width !== W || b.height !== H) { b.width = W; b.height = H; }
  const g = b.getContext('2d');
  g.imageSmoothingEnabled = false;

  // keep the picture inside the map even when the window shows more than the commander's nominal view
  const cam = (c, half, size) => (half * 2 >= size ? size / 2 : Math.max(half, Math.min(size - half, c)));
  let ox = R(cam(p.camx, W / 2, WORLD_W) - W / 2), oy = R(cam(p.camy, H / 2, WORLD_H) - H / 2);
  if (state.fallen !== undefined && state.over < 1.6) { const s = 5 * (1.6 - state.over); ox += R((Math.random() - 0.5) * s); oy += R((Math.random() - 0.5) * s); }
  const team = p.team, fog = fogs[team], t = state.time;
  const see = (x, y) => all || fog.at(x, y) === 2;
  const on = (x, y, m = 60) => x > ox - m && y > oy - m && x < ox + W + m && y < oy + H + m;

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#0e080e'; g.fillRect(0, 0, W, H);
  g.drawImage(ground.canvas, Math.max(0, ox), Math.max(0, oy), Math.min(W, WORLD_W), Math.min(H, WORLD_H), Math.max(0, -ox), Math.max(0, -oy), Math.min(W, WORLD_W), Math.min(H, WORLD_H));
  g.setTransform(1, 0, 0, 1, -ox, -oy);

  // scorch marks and the fallen
  for (const s of fx.scars) {
    if (!on(s.x, s.y)) continue;
    if (s.body !== undefined) { const a = 1 - (t - s.s) / 14; if (a <= 0) continue; g.globalAlpha = Math.min(1, a * 2); g.fillStyle = '#6a2018'; g.fillRect(s.x - 5, s.y, 10, 3); g.fillStyle = TEAMS[s.body].dark; g.fillRect(s.x - 4, s.y - 1, 6, 3); g.fillStyle = '#d8a070'; g.fillRect(s.x + 2, s.y - 1, 3, 3); g.globalAlpha = 1; continue; }
    g.fillStyle = 'rgba(38,20,16,0.26)'; blot(g, s.x, s.y, s.r * 1.6); g.fillStyle = 'rgba(22,12,14,0.3)'; blot(g, s.x + 1, s.y, s.r);
  }
  // gold
  for (let i = 0; i < GOLD.length; i++) {
    const amt = state.gold[i], q = GOLD[i], x = q.x * T, y = q.y * T;
    if (amt <= 0 || !on(x, y, 30)) continue;
    g.drawImage(goldSprite(Math.min(3, Math.floor((amt / q.max) * 4)), i % 3, q.rich), x, y);
    const k = (t * 0.7 + hash(i, 3) * 7) % (q.rich ? 2 : 3.6);
    if (k < 0.3) { const sx = x + 4 + R(hash(i, 4) * 16), sy = y + 4 + R(hash(i, 5) * 14), l = k < 0.1 || k > 0.2 ? 1 : 2; g.fillStyle = '#fffbe0'; g.fillRect(sx - l, sy, l * 2 + 1, 1); g.fillRect(sx, sy - l, 1, l * 2 + 1); }
  }

  // collect everything that stands up, back to front
  const list = [], wallAt = new Set();
  for (const q of state.blds) if (q.k === 'wall' && (all || q.t === team || q.seen[team])) wallAt.add(q.cy * MW + q.cx);
  for (const q of PROPS) if (on(q.x * T, q.y * T)) list.push({ y: q.y * T + 44, prop: q });
  for (const q of state.blds) { const d = BLDS[q.k]; if ((all || q.t === team || q.seen[team]) && on((q.cx + 1) * T, (q.cy + 1) * T, 90)) list.push({ y: (q.cy + d.h) * T - (d.w > 1 ? 4 : 6), b: q }); }
  for (const q of state.units) if (on(q.x, q.y) && (q.t === team || see(q.x, q.y))) list.push({ y: q.y, u: q });
  list.sort((a, c) => a.y - c.y);

  const look = (u) => {
    if (UNITS[u.k].armor === 'inf') { const f = u.fire > 0 ? 5 : u.act === 'fix' ? 6 : u.mv ? 1 + (Math.floor(t * 9 + u.id) % 4) : 0; return man(u.k, u.t, u.a, f); }
    return vehicle(u.k, u.t, u.a, u.k === 'truck' ? (u.load > TRUCK_LOAD * 0.66 ? 2 : u.load > 40 ? 1 : 0) : 0);
  };
  const mask = (q) => { const i = q.cy * MW + q.cx; return (wallAt.has(i - MW) ? 1 : 0) | (wallAt.has(i + 1) ? 2 : 0) | (wallAt.has(i + MW) ? 4 : 0) | (wallAt.has(i - 1) ? 8 : 0); };
  // shadows first, so nobody stands on top of somebody else's roof in the dark
  for (const q of list) {
    if (q.b) { if (q.b.p < 0.5) continue; const s = building(q.b.k, q.b.t, q.b.k === 'wall' ? mask(q.b) : 0); g.drawImage(s.sh, q.b.cx * T - s.ox, q.b.cy * T - s.sy); }
    else if (q.u) { const s = look(q.u); g.drawImage(s.sh, R(q.u.x) - s.ox, R(q.u.y) - s.sy); }
  }
  for (const q of list) {
    if (q.prop) { const s = building('shack' + q.prop.k, 0); g.drawImage(s.c, q.prop.x * T - s.ox, q.prop.y * T - s.oy); continue; }
    if (q.b) { drawBuilding(g, state, q.b, mask, t); continue; }
    const u = q.u, x = R(u.x), y = R(u.y), s = look(u);
    g.drawImage(s.c, x - s.ox, y - s.oy);
    if (hasHead(u.k)) { const h2 = vehicle(u.k + 'T', u.t, u.ta), k = u.fire > 0 ? 2 : 0; g.drawImage(h2.c, x - h2.ox - R(Math.cos(u.ta) * k), y - h2.oy - R(Math.sin(u.ta) * k)); }
  }

  // shells in flight
  for (const s of state.shots) {
    if (!on(s.x, s.y) || !see(s.x, s.y)) continue;
    if (s.k === 'arc') {
      const hgt = Math.sin(Math.min(1, s.p) * Math.PI) * Math.min(90, 26 + s.d * 40);
      g.fillStyle = 'rgba(34,14,30,0.4)'; blot(g, s.x, s.y, 4);
      g.fillStyle = '#231c20'; blot(g, s.x, s.y - hgt, 5); g.fillStyle = '#ffb040'; g.fillRect(R(s.x) - 1, R(s.y - hgt) - 1, 2, 2);
    } else {
      const a = Math.atan2(s.ty - s.sy, s.tx - s.sx), c = Math.cos(a), q = Math.sin(a), n = s.k === 'rocket' ? 5 : 3;
      for (let i = 0; i < n; i++) { g.fillStyle = s.k === 'rocket' ? (i ? '#e8e0d0' : '#c8402a') : i ? '#ffb040' : '#fff4c0'; g.fillRect(R(s.x - c * i * 1.6) - 1, R(s.y - q * i * 1.6) - 1, 2, 2); }
      if (s.k === 'rocket') { g.fillStyle = Math.random() < 0.5 ? '#ffd860' : '#ff8a2a'; blot(g, s.x - c * 9, s.y - q * 9, 4); }
    }
  }
  for (const q of fx.p) {
    if (!on(q.x, q.y, 20) || !see(q.x, q.y)) continue;
    const k = q.life / q.max;
    if (q.line) { g.strokeStyle = q.col; g.globalAlpha = 0.75; g.lineWidth = 1; g.beginPath(); g.moveTo(q.x + 0.5, q.y + 0.5); g.lineTo(q.line[0] + 0.5, q.line[1] + 0.5); g.stroke(); g.globalAlpha = 1; continue; }
    g.fillStyle = q.col;
    if (q.soft) { g.globalAlpha = k * 0.55; blot(g, q.x, q.y, q.size * (1 + (1 - k) * q.grow)); g.globalAlpha = 1; } else if (q.flash) blot(g, q.x, q.y, q.size * (0.6 + k * 0.6)); else blot(g, q.x, q.y - q.z, q.size * (q.hot ? Math.sqrt(k) : 1));
  }

  // shroud: soft edges, but still in fat pixels
  if (!all) {
    g.imageSmoothingEnabled = true;
    g.drawImage(fog.c, 0, 0, MW + 2, MH + 2, -T, -T, (MW + 2) * T, (MH + 2) * T);
    g.imageSmoothingEnabled = false;
  }
  for (const q of fx.text) if (q.team === team && on(q.x, q.y)) glyphs(g, q.s, R(q.x), R(q.y - q.t * 16), '#ffd64a', 1, 'center');

  if (state.phase === 'play' || state.phase === 'countdown') overlay(g, state, p, t, team, see);

  const bw = W * z / dpr, bh = H * z / dpr;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(b, 0, 0, bw, bh);
  return { ox, oy, W, H };
}

function drawBuilding(g, state, b, mask, t) {
  const d = BLDS[b.k], x = b.cx * T, y = b.cy * T, w = d.w * T, h = d.h * T, s = building(b.k, b.t, b.k === 'wall' ? mask(b) : 0);
  if (b.p < 1) {
    // rises out of the dust behind scaffolding
    g.fillStyle = 'rgba(80,52,34,0.75)'; g.fillRect(x + 1, y + 2, w - 2, h - 3);
    const full = s.c.height, part = Math.max(1, R(full * b.p));
    g.drawImage(s.c, 0, full - part, s.c.width, part, x - s.ox, y - s.oy + full - part, s.c.width, part);
    if (b.k !== 'wall') {
      const top = y - s.oy + full - part - 6;
      for (let i = 0; i <= w - 3; i += 12) { g.fillStyle = '#6e4a2c'; g.fillRect(x + i, Math.max(y - s.oy, top), 2, y + h - Math.max(y - s.oy, top) - 1); }
      for (let q = y + h - 8; q > top; q -= 12) { g.fillStyle = '#a5744a'; g.fillRect(x, q, w - 1, 2); g.fillStyle = 'rgba(30,14,12,0.5)'; g.fillRect(x, q + 2, w - 1, 1); }
      bar(g, x + 6, y + h + 2, w - 12, b.p, '#ffd64a');
    }
    return;
  }
  g.drawImage(s.c, x - s.ox, y - s.oy);
  if (b.k === 'turret') { const q = vehicle('gunT', b.t, b.ta), k = b.fire > 0 ? 2 : 0; g.drawImage(q.c, x + 12 - q.ox - R(Math.cos(b.ta) * k), y + 13 - q.oy - R(Math.sin(b.ta) * k)); }
  else if (b.k === 'hq') { // flag
    const fx0 = x + 46, fy = y - 24;
    g.fillStyle = '#d8d0c0'; g.fillRect(fx0, fy, 1, 24);
    for (let i = 0; i < 16; i++) { const v = R(Math.sin(t * 6 - i * 0.55) * 1.6 * (i / 16)); g.fillStyle = Math.cos(t * 6 - i * 0.55) > 0.2 ? TEAMS[b.t].light : TEAMS[b.t].color; g.fillRect(fx0 + 1 + i, fy + v, 1, 9); }
  } else if (b.k === 'factory' && b.busy) { g.fillStyle = Math.floor(t * 6) % 2 ? '#fff4b0' : '#ffb040'; g.fillRect(x + 26 + (Math.floor(t * 3) % 12), y + 34, 3, 2); if (Math.floor(t * 11) % 5 === 0) { g.fillStyle = 'rgba(170,220,255,0.7)'; g.fillRect(x + 18, y + 27, 28, 8); } }
  else if (b.k === 'lab' && Math.floor(t * 2) % 2) { g.fillStyle = '#fff'; blot(g, x + 39, y - 36, 5); }
  if (b.cap > 0) { bar(g, x + 6, y - 6, w - 12, b.cap, TEAMS[1 - b.t].light); if (Math.floor(t * 5) % 2) { g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(x, y, w, h); } }
}

function overlay(g, state, p, t, team, see) {
  const col = TINTS[p.tint], byId = new Map();
  for (const u of state.units) byId.set(u.id, u);
  // your partner's picks show faintly, so two generals don't fight over one tank
  for (const o of state.players) {
    if (o.team !== team || o === p) continue;
    g.globalAlpha = 0.5;
    for (const id of o.sel) { const u = byId.get(id); if (u) { g.fillStyle = TINTS[o.tint]; g.fillRect(R(u.x) - 3, R(u.y) + UNITS[u.k].r + 2, 7, 1); } }
    g.globalAlpha = 1;
  }
  const box = (u, c) => { const r = UNITS[u.k].armor === 'inf' ? 6 : UNITS[u.k].r + 2, x = R(u.x), y = R(u.y) - (r === 6 ? 5 : 3), tall = r === 6 ? 9 : r; bracket(g, x - r, y - tall, x + r, y + tall, c, r === 6 ? 3 : 5); bar(g, x - r + 1, y - tall - 5, r * 2 - 1, u.hp / UNITS[u.k].hp); };
  const picked = new Set(p.sel);
  for (const id of p.sel) { const u = byId.get(id); if (u) box(u, col); }
  for (const u of state.units) if (!picked.has(u.id) && u.id !== p.hover && u.hp < UNITS[u.k].hp && (u.t === team || see(u.x, u.y))) { const r = UNITS[u.k].armor === 'inf' ? 5 : 9; bar(g, R(u.x) - r, R(u.y) - (r === 5 ? 17 : 19), r * 2, u.hp / UNITS[u.k].hp); }
  let hot = byId.get(p.hover);
  if (hot && !picked.has(hot.id)) box(hot, hot.t === team ? '#ffffff' : '#ff5a3a');
  for (const b of state.blds) {
    const d = BLDS[b.k], x = b.cx * T, y = b.cy * T, sel = b.id === p.bld, hov = b.id === p.hover;
    if (!sel && !hov) { if (b.k !== 'wall' && b.p >= 1 && b.hp < d.hp * 0.98 && (b.t === team || b.seen[team])) bar(g, x + 4, y + d.h * T + 1, d.w * T - 8, b.hp / d.hp); continue; }
    bracket(g, x - 2, y - (d.w > 1 ? 14 : 6), x + d.w * T + 1, y + d.h * T + 1, sel ? col : b.t === team ? '#fff' : '#ff5a3a', 7);
    if (b.p >= 1) bar(g, x + 4, y - (d.w > 1 ? 19 : 11), d.w * T - 8, b.hp / d.hp);
    if (sel && b.rx) { g.fillStyle = col; const x0 = x + (d.w * T) / 2, y0 = y + d.h * T, n = Math.hypot(b.rx - x0, b.ry - y0) / 9; for (let i = 0; i < n; i++) { const k = (i + ((t * 2) % 1)) / n; g.fillRect(R(x0 + (b.rx - x0) * k), R(y0 + (b.ry - y0) * k), 2, 2); } g.fillRect(b.rx, b.ry - 12, 1, 12); g.fillRect(b.rx + 1, b.ry - 12, 7, 5); }
  }

  // order marker
  if (p.mark && t - p.mark.t < 0.6) {
    const k = (t - p.mark.t) / 0.6, r = R(14 - k * 10), m = p.mark, c = { attack: '#ff5a3a', charge: '#ff9a3a', gold: '#ffd64a', fix: '#9fe8ff', rally: '#b6ff8a', move: '#8cf06a' }[m.k];
    g.fillStyle = c;
    for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 0; i < 4; i++) g.fillRect(m.x + sx * (r + i) - (sy ? 3 - i : 0), m.y + sy * (r + i) - (sx ? 3 - i : 0), sy ? 7 - i * 2 : 1, sx ? 7 - i * 2 : 1);
  }
  // building footprint
  const s = p.site;
  if (s && s.k !== 'sell' && s.cells) {
    const d = BLDS[s.k], sp = building(s.k, team, 0);
    g.globalAlpha = 0.62; g.drawImage(sp.c, s.cx * T - sp.ox, s.cy * T - sp.oy); g.globalAlpha = 1;
    [...s.cells].forEach((c, i) => { const x = (s.cx + (i % d.w)) * T, y = (s.cy + Math.floor(i / d.w)) * T; g.fillStyle = c === '1' ? 'rgba(110,240,90,0.32)' : 'rgba(255,60,40,0.45)'; g.fillRect(x + 1, y + 1, T - 2, T - 2); g.fillStyle = c === '1' ? '#8cf06a' : '#ff5a3a'; g.fillRect(x + 1, y + 1, T - 2, 1); g.fillRect(x + 1, y + 1, 1, T - 2); g.fillRect(x + 1, y + T - 2, T - 2, 1); g.fillRect(x + T - 2, y + 1, 1, T - 2); });
    if (d.exit) { g.fillStyle = 'rgba(255,214,74,0.25)'; g.fillRect(s.cx * T, (s.cy + d.h) * T, d.w * T, T); }
  }
  for (const o of state.players) if (o.team === team && o !== p) cursor(g, state, o, TINTS[o.tint], true, team);
  cursor(g, state, p, col, false, team, hot);
}
function cursor(g, state, p, col, ghost, team, hot) {
  const x = R(p.x), y = R(p.y);
  if (ghost) g.globalAlpha = 0.45;
  if (p.paint) {
    g.strokeStyle = col; g.lineWidth = 1; g.setLineDash([4, 3]); g.lineDashOffset = -state.time * 20;
    g.beginPath(); g.arc(x + 0.5, y + 0.5, p.paint, 0, 7); g.stroke(); g.setLineDash([]);
    g.globalAlpha *= 0.14; g.fillStyle = col; g.beginPath(); g.arc(x, y, p.paint, 0, 7); g.fill(); g.globalAlpha = ghost ? 0.45 : 1;
  }
  if (p.site && p.site.k !== 'sell') { g.globalAlpha = 1; return; }
  if (p.site) { glyphs(g, '$', x, y - 5, p.site.ok ? '#ffd64a' : '#ff5a3a', 2, 'center'); g.globalAlpha = 1; return; }
  const foe = hot && hot.t !== team && p.sel.length;
  const c = foe ? '#ff5a3a' : col, pad = foe ? 3 + R(Math.abs(Math.sin(state.time * 8)) * 2) : 3;
  for (const [k, o] of [['rgba(20,8,12,0.85)', 1], [c, 0]]) {
    g.fillStyle = k;
    g.fillRect(x + o, y - pad - 6 + o, 1, 6); g.fillRect(x + o, y + pad + 1 + o, 1, 6); g.fillRect(x - pad - 6 + o, y + o, 6, 1); g.fillRect(x + pad + 1 + o, y + o, 6, 1); g.fillRect(x + o, y + o, 1, 1);
  }
  g.globalAlpha = 1;
}
