// games/neonDerelict/fx.js — Eye candy simulated separately in each window from `state.ev`.
// Nothing in here affects play, so Monitor 2 can run its own copy without any extra sync traffic.

import { raycast, floorBelow, solids } from './map.js';
import { EYE, colorOf, lookDir } from './sim.js';

export const rgb = (hex) => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
const rnd = (a, b) => a + Math.random() * (b - a);

const MAX_PARTS = 1100;

export class Fx {
  constructor() { this.reset(-1); }

  reset(match) {
    this.match = match;
    this.seen = 0;
    this.time = null;
    this.parts = [];   // sparks, smoke, embers
    this.chunks = [];  // tumbling armour
    this.tracers = [];
    this.decals = [];
    this.flashes = []; // short-lived point lights
    this.rings = [];
  }

  flash(x, y, z, c, power, radius, life) { this.flashes.push({ x, y, z, c, power, radius, life, max: life }); }
  part(x, y, z, vx, vy, vz, size, life, c, o = {}) {
    if (this.parts.length >= MAX_PARTS) this.parts.shift();
    this.parts.push({ x, y, z, vx, vy, vz, size, life, max: life, c, g: o.g ?? 9, drag: o.drag ?? 1, grow: o.grow ?? 0, smoke: !!o.smoke, bounce: !!o.bounce });
  }
  burst(x, y, z, n, speed, size, life, c, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), u = rnd(-1, 1), s = Math.sqrt(1 - u * u), v = speed * rnd(0.3, 1);
      this.part(x, y, z, Math.cos(a) * s * v + (o.nx || 0) * speed * 0.6, u * v + (o.ny || 0) * speed * 0.6, Math.sin(a) * s * v + (o.nz || 0) * speed * 0.6, size * rnd(0.6, 1.3), life * rnd(0.5, 1.2), c, o);
    }
  }
  decal(x, y, z, n, size, c, glow) {
    this.decals.push({ x: x + n[0] * 0.012, y: y + n[1] * 0.012, z: z + n[2] * 0.012, n, size, c, glow, t: 0 });
    if (this.decals.length > 110) this.decals.shift();
  }

  handle(state, ev) {
    const p = ev.p >= 0 ? state.players[ev.p] : null;
    switch (ev.k) {
      case 'shot': {
        if (!p) break;
        const c = [[0.45, 0.9, 1], [1, 0.65, 0.25], [0.75, 0.45, 1], [1, 0.5, 0.2]][ev.w];
        const d = lookDir(p.yaw, p.pitch);
        this.flash(p.x + d[0] * 0.9, p.y + EYE - 0.1 + d[1] * 0.9, p.z + d[2] * 0.9, c, [1.3, 3, 3.2, 2.6][ev.w], [6, 10, 12, 10][ev.w], [0.06, 0.1, 0.18, 0.12][ev.w]);
        for (const h of ev.to) {
          const n = [h[4], h[5], h[6]];
          this.tracers.push({ o: ev.p, w: ev.w, x: h[0], y: h[1], z: h[2], life: [0.07, 0.09, 0.75, 0][ev.w], max: [0.07, 0.09, 0.75, 1][ev.w], c });
          if (h[3] === 1) this.burst(h[0], h[1], h[2], ev.w === 2 ? 22 : 4, 4.5, 0.05, 0.35, ev.w === 2 ? c : [1, 0.35, 0.3], { g: 12 });
          else if (h[3] === 2) {
            this.burst(h[0], h[1], h[2], ev.w === 2 ? 20 : ev.w === 1 ? 2 : 4, ev.w === 2 ? 6 : 3.6, 0.04, 0.35, c, { nx: n[0], ny: n[1], nz: n[2], g: 12 });
            this.decal(h[0], h[1], h[2], n, ev.w === 2 ? 0.3 : 0.09, c, ev.w === 2 ? 1.6 : 0.4);
            if (ev.w === 2) this.flash(h[0] + n[0] * 0.3, h[1] + n[1] * 0.3, h[2] + n[2] * 0.3, c, 2.4, 7, 0.3);
          }
        }
        break;
      }
      case 'boom': {
        const { x, y, z } = ev;
        this.flash(x, y, z, [1, 0.55, 0.2], 5.5, 13, 0.45);
        this.burst(x, y, z, 26, 7, 0.55, 0.4, [1, 0.5, 0.15], { g: -1, drag: 5, grow: 1.3 });
        this.burst(x, y, z, 10, 3, 0.8, 0.25, [1, 0.85, 0.6], { g: 0, drag: 6 });
        this.burst(x, y, z, 30, 13, 0.06, 0.8, [1, 0.7, 0.3], { g: 14, bounce: true });
        this.burst(x, y, z, 9, 2.6, 0.8, 1.3, [0.13, 0.12, 0.16], { g: -1.4, drag: 2.4, grow: 1.4, smoke: true });
        this.rings.push({ x, y, z, life: 0.35, max: 0.35, size: 4.4, c: [1, 0.6, 0.25] });
        for (const d of [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
          const r = raycast(x, y, z, d[0], d[1], d[2], 1.2, solids);
          if (r.hit) this.decal(x + d[0] * r.t, y + d[1] * r.t, z + d[2] * r.t, r.n, 1.25, [1, 0.4, 0.1], 1.2);
        }
        break;
      }
      case 'death': {
        const c = rgb(colorOf(state, p));
        this.flash(ev.x, ev.y + 1, ev.z, c, 4, 9, 0.5);
        this.burst(ev.x, ev.y + 1, ev.z, 40, 7.5, 0.09, 0.9, c, { g: 13, bounce: true });
        this.burst(ev.x, ev.y + 1, ev.z, 12, 3, 0.7, 0.45, c, { g: 0, drag: 4, grow: 1 });
        this.rings.push({ x: ev.x, y: ev.y + 0.9, z: ev.z, life: 0.5, max: 0.5, size: 3, c });
        for (let i = 0; i < 13; i++) {
          this.chunks.push({
            x: ev.x + rnd(-0.2, 0.2), y: ev.y + rnd(0.3, 1.6), z: ev.z + rnd(-0.2, 0.2),
            vx: ev.vx * 0.5 + rnd(-5, 5), vy: rnd(2, 8), vz: ev.vz * 0.5 + rnd(-5, 5),
            a: rnd(0, 6), b: rnd(0, 6), sa: rnd(-9, 9), sb: rnd(-9, 9), s: [rnd(0.08, 0.26), rnd(0.08, 0.2), rnd(0.08, 0.26)], c, life: rnd(2, 3.4),
          });
        }
        if (this.chunks.length > 70) this.chunks.splice(0, this.chunks.length - 70);
        break;
      }
      case 'spawn': case 'item': {
        const c = ev.k === 'spawn' ? rgb(colorOf(state, p)) : [0.6, 0.9, 1];
        const n = ev.k === 'spawn' ? 34 : 14;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          this.part(ev.x + Math.cos(a) * 0.6, ev.y + 0.1, ev.z + Math.sin(a) * 0.6, 0, rnd(1.5, 5), 0, 0.07, 0.6, c, { g: 0, drag: 2 });
        }
        this.flash(ev.x, ev.y + 1, ev.z, c, ev.k === 'spawn' ? 2.6 : 1.2, 7, 0.4);
        break;
      }
      case 'pick': this.burst(ev.x, ev.y + 0.8, ev.z, 16, 3.5, 0.07, 0.4, [0.7, 1, 0.9], { g: 2 }); break;
      case 'pad':
        this.rings.push({ x: ev.x, y: ev.y + 0.2, z: ev.z, life: 0.4, max: 0.4, size: 2, c: [0.4, 0.9, 1], flat: true });
        this.burst(ev.x, ev.y + 0.2, ev.z, 16, 3, 0.07, 0.6, [0.4, 0.9, 1], { ny: 1.6, g: 4 });
        break;
    }
  }

  update(state) {
    if (this.match !== state.match) this.reset(state.match);
    const now = state.time;
    const dt = this.time === null ? 0 : Math.max(0, Math.min(0.1, now - this.time));
    this.time = now;
    for (const ev of state.ev) if (ev.id > this.seen) { this.handle(state, ev); this.seen = ev.id; }
    if (!dt) return;

    for (const r of state.rockets) {
      if (Math.random() < dt * 80) this.part(r.x - r.dx * 0.25, r.y - r.dy * 0.25, r.z - r.dz * 0.25, rnd(-0.5, 0.5), rnd(-0.2, 0.6), rnd(-0.5, 0.5), 0.2, 0.32, [1, 0.5, 0.2], { g: 0, drag: 2 });
      if (Math.random() < dt * 45) this.part(r.x - r.dx * 0.4, r.y - r.dy * 0.4, r.z - r.dz * 0.4, rnd(-0.3, 0.3), rnd(0, 0.5), rnd(-0.3, 0.3), 0.22, 0.8, [0.2, 0.19, 0.25], { g: -0.5, drag: 1, grow: 0.7, smoke: true });
    }
    // embers drifting out of the reactor pit
    if (Math.random() < dt * 14) this.part(rnd(-4.6, 4.6), -5, rnd(-4.6, 4.6), rnd(-0.2, 0.2), rnd(1.6, 3.2), rnd(-0.2, 0.2), 0.055, 3.4, [0.3, 1, 0.65], { g: -0.2, drag: 0 });

    const age = (list) => { for (let i = list.length - 1; i >= 0; i--) if ((list[i].life -= dt) <= 0) list.splice(i, 1); };
    age(this.flashes); age(this.tracers); age(this.rings); age(this.parts); age(this.chunks);
    for (const d of this.decals) d.t += dt;
    this.decals = this.decals.filter((d) => d.t < 14);
    for (const q of this.parts) {
      const k = Math.exp(-q.drag * dt);
      q.vx *= k; q.vz *= k; q.vy = q.vy * k - q.g * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.size += q.grow * dt;
      if (q.bounce && q.vy < 0) {
        const f = floorBelow(q.x, q.y - q.vy * dt + 0.05, q.z);
        if (q.y < f + 0.03) { q.y = f + 0.03; q.vy *= -0.45; q.vx *= 0.7; q.vz *= 0.7; }
      }
    }
    for (const q of this.chunks) {
      const f = floorBelow(q.x, q.y + 0.2, q.z);
      q.vy -= 20 * dt;
      const l = Math.hypot(q.vx, q.vz);
      if (l > 0.1) {
        const r = raycast(q.x, q.y, q.z, q.vx / l, 0, q.vz / l, l * dt + 0.1, solids);
        if (r.hit) { if (r.n[0]) q.vx *= -0.5; else q.vz *= -0.5; }
      }
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.a += q.sa * dt; q.b += q.sb * dt;
      if (q.y < f + 0.08) { q.y = f + 0.08; q.vy *= -0.4; q.vx *= 0.6; q.vz *= 0.6; q.sa *= 0.5; q.sb *= 0.5; }
    }
  }
}
