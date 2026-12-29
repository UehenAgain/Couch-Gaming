// games/neonDerelict/sim.js — Movement, weapons, damage, pickups and scoring (Host only).

import {
  solids, glass, colliders, items as ITEM_SPOTS, spawns as SPAWNS, pads as JUMP_PADS,
  overlaps, raycast, rayBox, clearLine, KILL_Y,
} from './map.js';
import { sfx } from './audio.js';

export const EYE = 1.6;
export const HEIGHT = 1.8;
export const RADIUS = 0.4;

const GRAVITY = 23;
const RUN = 8.6;
const JUMP = 8.4;
const STEP = 0.46;

export const PLAYER_COLORS = ['#38bdf8', '#ff4d9d', '#facc15', '#4ade80'];
export const TEAM_COLORS = ['#38bdf8', '#ff5a3c'];
export const TEAM_NAMES = ['BLUE', 'RED'];

export const WEAPONS = [
  { id: 'pulse', name: 'PULSE RIFLE', ammo: 80, max: 160, cool: 0.1, dmg: 9, spread: 0.014, color: '#7de8ff', mag: 0.03 },
  { id: 'shred', name: 'SHREDDER', ammo: 10, max: 30, cool: 0.85, dmg: 9, pellets: 11, spread: 0.075, color: '#ffb347', mag: 0.02 },
  { id: 'rail', name: 'RAIL LANCE', ammo: 6, max: 15, cool: 1.35, dmg: 80, spread: 0, color: '#c98bff', mag: 0.016 },
  { id: 'rocket', name: 'NOVA LAUNCHER', ammo: 6, max: 18, cool: 0.85, dmg: 100, splash: 82, radius: 4.2, speed: 27, color: '#ff7a3c', mag: 0 },
];
const WEAPON_INDEX = { pulse: 0, shred: 1, rail: 2, rocket: 3 };
const ITEM_TIME = { rocket: 24, mega: 35, rail: 18, shred: 12, health: 14, ammo: 12 };
const PICKUP_LABEL = {
  rocket: 'NOVA LAUNCHER', rail: 'RAIL LANCE', shred: 'SHREDDER', mega: 'OVERCHARGE  +100', health: 'HEALTH  +25', ammo: 'AMMO',
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => {
  a = (a + Math.PI) % (Math.PI * 2);
  return (a < 0 ? a + Math.PI * 2 : a) - Math.PI;
};
const approach = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

export function colorOf(state, p) {
  return state.mode === '2v2' ? TEAM_COLORS[p.team] : PLAYER_COLORS[p.slot];
}
export function lookDir(yaw, pitch) {
  const c = Math.cos(pitch);
  return [Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c];
}
export function emit(state, ev) {
  ev.id = ++state.evId;
  ev.t = state.time;
  state.ev.push(ev);
}
const enemies = (state, a, b) => a !== b && (state.mode !== '2v2' || a.team !== b.team);

// ============================================================================
// SETUP
// ============================================================================
export function makePlayer(slot, team, sens, inv) {
  return {
    slot, team, sens, inv,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0,
    hp: 100, alive: false, wait: 0,
    weapon: 0, last: 0, has: [true, false, false, false], ammo: [80, 0, 0, 0],
    cool: 0, sw: 0, recoil: 0, zoom: 0, trig: false,
    ground: true, coyote: 0, buf: 0, air: 0, lift: 0, land: 0, walk: 0, speed: 0,
    turn: 0, prot: 0, shake: 0,
    kills: 0, deaths: 0, streak: 0, multi: 0, multiT: 0,
    hitT: 0, hitKill: 0, hurtT: 0, hurt: [], hitBy: -1, hitByT: 0,
    killer: -1, how: '', msg: '', sub: '', msgT: 0, pick: '', pickT: 0,
    board: false, kb: false, dry: 0, dealt: 0,
  };
}
export function makeItems() {
  return ITEM_SPOTS.map(() => 0); // seconds until it is back; 0 = available
}

export function spawnPlayer(state, idx, quiet) {
  const p = state.players[idx];
  let best = null, bestScore = -Infinity;
  for (const s of SPAWNS) {
    let score = Math.random() * 9;
    let near = 99;
    for (const q of state.players) {
      if (q === p || !q.alive) continue;
      const d = Math.hypot(q.x - s.x, (q.y - s.y) * 1.5, q.z - s.z);
      if (d < 1.5) score -= 1000;
      if (!enemies(state, p, q)) continue;
      near = Math.min(near, d);
      if (d < 30 && clearLine(s.x, s.y + EYE, s.z, q.x, q.y + 1.2, q.z, solids)) score -= 14;
    }
    score += Math.min(near, 24);
    if (score > bestScore) { bestScore = score; best = s; }
  }
  Object.assign(p, {
    x: best.x, y: best.y, z: best.z, vx: 0, vy: 0, vz: 0, yaw: wrap(best.yaw), pitch: 0,
    hp: 100, alive: true, wait: 0, weapon: 0, last: 0, has: [true, false, false, false], ammo: [80, 0, 0, 0],
    cool: 0, sw: 0.3, recoil: 0, zoom: 0, ground: true, coyote: 0, buf: 0, air: 0, lift: 0, land: 0,
    prot: 1.6, hurt: [], hurtT: 0, hitBy: -1, hitByT: 0, killer: -1, streak: 0, shake: 0,
  });
  emit(state, { k: 'spawn', p: idx, x: p.x, y: p.y, z: p.z });
  if (!quiet) sfx.spawn();
}

// ============================================================================
// DAMAGE & SCORING
// ============================================================================
function announce(p, msg, sub, t = 1.7) { p.msg = msg; p.sub = sub || ''; p.msgT = t; }

function killPlayer(state, vIdx, aIdx, how, api) {
  const v = state.players[vIdx];
  if (!v.alive) return;
  v.alive = false;
  v.hp = 0;
  v.deaths++;
  v.wait = 0;
  v.zoom = 0;
  v.killer = aIdx;
  v.how = how;
  v.streak = 0;
  const a = aIdx >= 0 ? state.players[aIdx] : null;
  emit(state, { k: 'death', p: vIdx, x: v.x, y: v.y, z: v.z, vx: v.vx, vy: v.vy, vz: v.vz });
  state.feed.push({ a: aIdx, v: vIdx, how, t: state.time });
  if (state.feed.length > 5) state.feed.shift();
  sfx.death();
  api.rumble(v.slot, 480, 0.8, 1);
  if (a && a !== v) {
    a.kills++;
    a.streak++;
    a.hitKill = 0.45;
    a.multi = a.multiT > 0 ? a.multi + 1 : 1;
    a.multiT = 3.6;
    api.rumble(a.slot, 160, 0.6, 0.35);
    const name = `P${v.slot + 1}`;
    if (!state.firstBlood) { state.firstBlood = true; announce(a, 'FIRST BLOOD', `You fragged ${name}`); sfx.streak(1); }
    else if (a.multi >= 2) {
      announce(a, ['DOUBLE KILL', 'TRIPLE KILL', 'QUAD KILL', 'UNSTOPPABLE'][Math.min(3, a.multi - 2)], `You fragged ${name}`, 2);
      sfx.streak(a.multi);
    } else if (a.streak >= 3) { announce(a, `${a.streak} KILL STREAK`, `You fragged ${name}`); sfx.streak(1); }
    else { announce(a, '', `You fragged ${name}`, 1.4); sfx.kill(); }
  } else {
    v.kills--; // falling in or blowing yourself up costs a point
  }
}

function hurtPlayer(state, vIdx, aIdx, dmg, fromX, fromZ, how, api) {
  const v = state.players[vIdx];
  if (!v.alive || state.phase !== 'play') return;
  if (v.prot > 0 && aIdx !== vIdx) return;
  const a = aIdx >= 0 ? state.players[aIdx] : null;
  if (a && a !== v && !enemies(state, a, v)) return;
  v.hp -= dmg;
  v.hurtT = Math.min(1, v.hurtT + 0.25 + dmg / 90);
  v.shake = Math.min(1, v.shake + dmg / 110);
  if (Math.hypot(fromX - v.x, fromZ - v.z) > 0.3) {
    v.hurt.push({ a: Math.atan2(fromX - v.x, -(fromZ - v.z)), t: 1 });
    if (v.hurt.length > 4) v.hurt.shift();
  }
  if (a && a !== v) {
    v.hitBy = aIdx;
    v.hitByT = 4;
    a.hitT = 0.16;
    a.dealt += dmg;
  }
  api.rumble(v.slot, 90 + dmg, 0.35 + dmg / 160, 0.3 + dmg / 130);
  if (v.hp <= 0) killPlayer(state, vIdx, aIdx, how, api);
  else sfx.hurt(dmg);
}

export function scores(state) {
  if (state.mode === '2v2') {
    const t = [0, 0];
    for (const p of state.players) t[p.team] += p.kills;
    return t;
  }
  return state.players.map((p) => p.kills);
}

// ============================================================================
// AIMING HELP — sticks need a little; keyboard (no look stick) needs a lot
// ============================================================================
function findTarget(state, p, cone) {
  const ex = p.x, ey = p.y + EYE, ez = p.z;
  let best = null, bestAng = cone;
  for (const q of state.players) {
    if (!q.alive || !enemies(state, p, q)) continue;
    const dx = q.x - ex, dz = q.z - ez, flat = Math.hypot(dx, dz);
    if (flat > 60 || flat < 0.5) continue;
    const yawTo = Math.atan2(dx, -dz);
    // aim at whichever body height is closest to where the player already points
    const wantY = clamp(ey + Math.tan(p.pitch) * flat, q.y + 0.35, q.y + 1.65);
    const dYaw = wrap(yawTo - p.yaw), dPitch = Math.atan2(wantY - ey, flat) - p.pitch;
    const ang = Math.hypot(dYaw, p.kb ? dPitch * 0.25 : dPitch);
    if (ang >= bestAng) continue;
    if (!clearLine(ex, ey, ez, q.x, q.y + 1.1, q.z, solids) && !clearLine(ex, ey, ez, q.x, q.y + 1.6, q.z, solids)) continue;
    best = { q, dYaw, dPitch, ang, flat, y: wantY };
    bestAng = ang;
  }
  return best;
}

// ============================================================================
// WEAPON FIRE
// ============================================================================
function hitscan(state, sIdx, dir, api) {
  const p = state.players[sIdx], w = WEAPONS[p.weapon];
  const ox = p.x, oy = p.y + EYE, oz = p.z;
  const world = raycast(ox, oy, oz, dir[0], dir[1], dir[2], 120);
  let t = world.t, victim = -1;
  for (let i = 0; i < state.players.length; i++) {
    const q = state.players[i];
    if (i === sIdx || !q.alive || !enemies(state, p, q)) continue;
    const r = RADIUS + 0.06;
    const h = rayBox(ox, oy, oz, dir[0], dir[1], dir[2], q.x - r, q.y, q.z - r, q.x + r, q.y + HEIGHT, q.z + r);
    if (h < t) { t = h; victim = i; }
  }
  const hx = ox + dir[0] * t, hy = oy + dir[1] * t, hz = oz + dir[2] * t;
  if (victim >= 0) {
    const q = state.players[victim];
    let dmg = w.dmg, how = w.id;
    if (w.id === 'shred') dmg *= clamp(1.25 - t / 26, 0.35, 1);
    else if (hy > q.y + 1.46) { dmg *= 1.5; how += '+'; }
    hurtPlayer(state, victim, sIdx, dmg, p.x, p.z, how, api);
    const push = w.id === 'rail' ? 5 : w.id === 'shred' ? 0.9 : 0.35;
    q.vx += dir[0] * push;
    q.vz += dir[2] * push;
  }
  return [hx, hy, hz, victim >= 0 ? 1 : world.hit ? 2 : 0, world.n[0], world.n[1], world.n[2]];
}

function fire(state, idx, api) {
  const p = state.players[idx], w = WEAPONS[p.weapon];
  p.ammo[p.weapon]--;
  p.cool = w.cool;
  p.recoil = 1;
  p.prot = 0;
  let yaw = p.yaw, pitch = p.pitch;
  if (w.mag || p.kb) {
    const cone = p.kb ? 0.1 : w.mag;
    const t = findTarget(state, p, cone);
    if (t) { yaw += t.dYaw; pitch += t.dPitch; }
  }
  if (w.id === 'rocket') {
    const d = lookDir(yaw, pitch);
    state.rockets.push({
      id: ++state.evId, o: idx,
      x: p.x + d[0] * 0.5 + Math.cos(yaw) * 0.15, y: p.y + EYE - 0.12 + d[1] * 0.5, z: p.z + d[2] * 0.5 + Math.sin(yaw) * 0.15,
      dx: d[0], dy: d[1], dz: d[2], t: 0,
    });
    emit(state, { k: 'shot', w: 3, p: idx, to: [] });
    p.shake = Math.min(1, p.shake + 0.25);
    api.rumble(p.slot, 170, 0.5, 0.8);
  } else {
    const to = [];
    const n = w.pellets || 1;
    const spread = w.spread * (p.zoom > 0.5 ? 0.6 : 1);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread;
      to.push(hitscan(state, idx, lookDir(yaw + Math.cos(a) * r, pitch + Math.sin(a) * r), api));
    }
    emit(state, { k: 'shot', w: p.weapon, p: idx, to });
    if (w.id === 'pulse') api.rumble(p.slot, 50, 0.22, 0.08);
    else { p.shake = Math.min(1, p.shake + 0.3); api.rumble(p.slot, 150, 0.6, 0.7); }
  }
  sfx.fire(w.id);
}

function explode(state, r, x, y, z, directIdx, api) {
  const w = WEAPONS[3];
  emit(state, { k: 'boom', x, y, z });
  sfx.boom();
  for (let i = 0; i < state.players.length; i++) {
    const q = state.players[i];
    if (!q.alive) continue;
    const own = i === r.o;
    if (!own && !enemies(state, state.players[r.o], q)) continue;
    const cy = clamp(y, q.y + 0.2, q.y + 1.6);
    const d = Math.hypot(q.x - x, cy - y, q.z - z);
    if (d > w.radius && i !== directIdx) continue;
    if (i !== directIdx && !clearLine(x, y, z, q.x, q.y + 0.9, q.z, solids) && !clearLine(x, y, z, q.x, q.y + 1.6, q.z, solids)) continue;
    const f = 1 - Math.min(1, d / w.radius) * 0.75;
    // knockback happens even while protected so rocket jumps always work
    let kx = q.x - x, ky = q.y + 0.9 - y, kz = q.z - z;
    const l = Math.hypot(kx, ky, kz) || 1;
    const k = 13 * f;
    q.vx += (kx / l) * k;
    q.vz += (kz / l) * k;
    q.vy = Math.max(q.vy, 0) + Math.max(0.25, ky / l) * k * 0.95;
    q.ground = false;
    q.coyote = 0;
    q.shake = Math.min(1, q.shake + f * 0.6);
    hurtPlayer(state, i, r.o, i === directIdx ? w.dmg : w.splash * f * (own ? 0.45 : 1), x, z, 'rocket', api);
  }
}

function updateRockets(state, dt, api) {
  for (let i = state.rockets.length - 1; i >= 0; i--) {
    const r = state.rockets[i];
    const step = WEAPONS[3].speed * dt;
    const world = raycast(r.x, r.y, r.z, r.dx, r.dy, r.dz, step + 0.12);
    let t = world.hit ? Math.max(0, world.t - 0.08) : Infinity, direct = -1;
    for (let j = 0; j < state.players.length; j++) {
      const q = state.players[j];
      if (j === r.o || !q.alive || !enemies(state, state.players[r.o], q)) continue;
      const e = RADIUS + 0.18;
      const h = rayBox(r.x, r.y, r.z, r.dx, r.dy, r.dz, q.x - e, q.y - 0.05, q.z - e, q.x + e, q.y + HEIGHT + 0.1, q.z + e);
      if (h <= step && h < t) { t = h; direct = j; }
    }
    if (t !== Infinity) {
      state.rockets.splice(i, 1);
      explode(state, r, r.x + r.dx * t, r.y + r.dy * t, r.z + r.dz * t, direct, api);
      continue;
    }
    r.x += r.dx * step;
    r.y += r.dy * step;
    r.z += r.dz * step;
    r.t += dt;
    if (r.t > 5) state.rockets.splice(i, 1);
  }
}

// ============================================================================
// MOVEMENT
// ============================================================================
const at = (x, y, z) => overlaps(x - RADIUS, y, z - RADIUS, x + RADIUS, y + HEIGHT, z + RADIUS);

function slide(p, axis, amount) {
  if (!amount) return;
  p[axis] += amount;
  for (let guard = 0; guard < 4; guard++) {
    const b = at(p.x, p.y, p.z);
    if (!b) return;
    const up = b.y1 - p.y;
    if (up > 0 && up <= STEP && p.vy <= 0.5 && (p.ground || up < 0.2) && !at(p.x, b.y1 + 0.001, p.z)) {
      p.lift = Math.max(-0.6, p.lift - up);
      p.y = b.y1 + 0.001;
      return;
    }
    if (axis === 'x') { p.x = amount > 0 ? b.x0 - RADIUS - 0.001 : b.x1 + RADIUS + 0.001; p.vx = 0; }
    else { p.z = amount > 0 ? b.z0 - RADIUS - 0.001 : b.z1 + RADIUS + 0.001; p.vz = 0; }
  }
}

function moveBody(p, dt) {
  const n = Math.max(1, Math.ceil((Math.hypot(p.vx, p.vy, p.vz) * dt) / 0.16));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    const was = p.ground;
    slide(p, 'x', p.vx * h);
    slide(p, 'z', p.vz * h);
    p.vy -= GRAVITY * h;
    p.y += p.vy * h;
    p.ground = false;
    let b = at(p.x, p.y, p.z);
    if (b) {
      if (p.vy <= 0) {
        // stand on the tallest thing underfoot
        for (let g = 0; g < 4 && b; g++) { p.y = b.y1 + 0.001; b = at(p.x, p.y, p.z); }
        if (p.vy < -7) p.land = Math.min(1, -p.vy / 18);
        p.ground = true;
      } else p.y = b.y0 - HEIGHT - 0.001;
      p.vy = 0;
    } else if (was && p.vy <= 0) {
      // walking down stairs: stay glued to the next step
      const low = overlaps(p.x - RADIUS, p.y - STEP, p.z - RADIUS, p.x + RADIUS, p.y, p.z + RADIUS);
      if (low) {
        let top = -Infinity;
        for (const c of colliders) {
          if (p.x + RADIUS > c.x0 && p.x - RADIUS < c.x1 && p.z + RADIUS > c.z0 && p.z - RADIUS < c.z1 && c.y1 <= p.y + 0.01 && c.y1 > top) top = c.y1;
        }
        if (top > p.y - STEP) {
          p.lift = Math.min(0.6, p.lift + (p.y - top));
          p.y = top + 0.001;
          p.vy = 0;
          p.ground = true;
        }
      }
    }
  }
}

function selectWeapon(p, i) {
  if (i === p.weapon || !p.has[i]) return;
  p.last = p.weapon;
  p.weapon = i;
  p.sw = 0.32;
  p.zoom = 0;
  sfx.swap();
}
function cycleWeapon(p, dir) {
  for (let k = 1; k < 4; k++) {
    const i = (p.weapon + dir * k + 8) % 4;
    if (p.has[i] && p.ammo[i] > 0) { selectWeapon(p, i); return; }
  }
}
function bestWeapon(p) {
  for (const i of [3, 1, 2, 0]) if (p.has[i] && p.ammo[i] > 0) return i;
  return 0;
}

function updateLook(state, p, pad, dt) {
  const target = findTarget(state, p, p.kb ? 0.5 : 0.16);
  let turn = 0;
  if (p.kb) {
    // One stick (or keys) only: left/right turns, LT strafes, pitch looks after itself
    const strafe = pad.lt > 0.4;
    const t = strafe ? 0 : pad.lx;
    p.turn = approach(p.turn, t, dt * 7);
    turn = p.turn * 2.7 * (0.6 + p.sens * 0.08);
    if (target && target.ang < 0.1) turn *= 0.55;
    p.yaw += turn * dt;
    const want = target ? target.dPitch : -p.pitch * 0.6;
    p.pitch += want * Math.min(1, dt * 9);
    if (target && !turn) p.yaw += target.dYaw * Math.min(1, dt * 3.2);
  } else {
    const mag = Math.min(1, Math.hypot(pad.rx, pad.ry));
    const curve = mag ? Math.pow(mag, 1.75) / mag : 0;
    // holding the stick hard over builds up to a faster spin
    p.turn = Math.abs(pad.rx) > 0.92 ? Math.min(1, p.turn + dt * 3.2) : Math.max(0, p.turn - dt * 8);
    const sens = 0.45 + p.sens * 0.11;
    let slow = 1 - p.zoom * 0.55;
    if (target && target.ang < 0.11) slow *= 0.58 + 0.42 * (target.ang / 0.11);
    p.yaw += pad.rx * curve * 3.5 * sens * slow * (1 + p.turn * 0.65) * dt;
    p.pitch -= pad.ry * curve * 2.4 * sens * slow * (p.inv ? -1 : 1) * dt;
    // gentle tracking while the player is actively fighting
    if (target && target.ang < 0.12 && (mag > 0.05 || Math.hypot(pad.lx, pad.ly) > 0.2)) {
      const pull = Math.min(1, dt * 2.6);
      p.yaw += target.dYaw * pull;
      p.pitch += target.dPitch * pull * 0.6;
    }
  }
  p.yaw = wrap(p.yaw);
  p.pitch = clamp(p.pitch, -1.45, 1.45);
}

function updatePlayer(state, idx, pad, dt, api, frozen) {
  const p = state.players[idx];
  const tick = (k) => { p[k] = Math.max(0, p[k] - dt); };
  for (const k of ['cool', 'sw', 'prot', 'hitT', 'hitKill', 'multiT', 'msgT', 'pickT', 'hitByT', 'dry']) tick(k);
  p.recoil = Math.max(0, p.recoil - dt * (p.weapon === 0 ? 11 : 3.4));
  p.hurtT = Math.max(0, p.hurtT - dt * 1.3);
  p.shake = Math.max(0, p.shake - dt * 2.6);
  p.land = Math.max(0, p.land - dt * 5);
  p.lift *= Math.exp(-dt * 13);
  for (const h of p.hurt) h.t -= dt * 1.1;
  p.hurt = p.hurt.filter((h) => h.t > 0);
  p.board = !!pad.view;
  if (pad.connected) p.kb = false;
  else if (Math.hypot(pad.rx, pad.ry) < 0.22) p.kb = true;
  const just = (b) => api.justPressed(p.slot, b);

  if (!p.alive) {
    p.wait += dt;
    p.speed = 0;
    const ask = just('a') || just('x') || pad.rt > 0.5;
    if (state.phase === 'play' && ((p.wait > 1.4 && ask) || p.wait > 4)) spawnPlayer(state, idx);
    return;
  }

  updateLook(state, p, pad, dt);

  // ---- run
  const strafing = p.kb && pad.lt > 0.4;
  let mx = p.kb ? (strafing ? pad.lx : 0) : pad.lx, my = pad.ly;
  if (frozen) { mx = 0; my = 0; }
  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
  const speed = RUN * (1 - p.zoom * 0.35);
  const wx = (c * mx - s * my) * speed, wz = (s * mx + c * my) * speed;
  if (p.ground) {
    const k = Math.min(1, dt * (len > 0.1 ? 11 : 13));
    p.vx += (wx - p.vx) * k;
    p.vz += (wz - p.vz) * k;
  } else if (len > 0.1) {
    // air control steers without scrubbing off rocket-jump speed
    const before = Math.max(speed, Math.hypot(p.vx, p.vz));
    p.vx += wx * dt * 3.4;
    p.vz += wz * dt * 3.4;
    const now = Math.hypot(p.vx, p.vz);
    if (now > before) { p.vx *= before / now; p.vz *= before / now; }
  }

  // ---- jump (with coyote time and a small input buffer)
  if (!frozen && just(p.kb ? 'b' : 'a')) p.buf = 0.13;
  else p.buf = Math.max(0, p.buf - dt);
  p.coyote = p.ground ? 0.1 : Math.max(0, p.coyote - dt);
  if (p.buf > 0 && p.coyote > 0) {
    p.vy = JUMP;
    p.ground = false;
    p.coyote = 0;
    p.buf = 0;
    sfx.jump();
  }
  const airborne = !p.ground;
  moveBody(p, dt);
  if (airborne && p.ground && p.land > 0.45) sfx.land();
  for (const j of JUMP_PADS) {
    if (p.y < 0.3 && p.vy <= 0.5 && Math.hypot(p.x - j.x, p.z - j.z) < 1.05) {
      p.vx = j.vx; p.vy = j.vy; p.vz = j.vz;
      p.ground = false;
      p.coyote = 0;
      emit(state, { k: 'pad', x: j.x, y: 0.1, z: j.z });
      sfx.pad();
      api.rumble(p.slot, 140, 0.6, 0.3);
    }
  }
  p.speed = Math.hypot(p.vx, p.vz);
  if (p.ground) {
    const before = Math.floor(p.walk / Math.PI);
    p.walk += p.speed * dt * 1.55;
    if (Math.floor(p.walk / Math.PI) !== before && p.speed > 3) sfx.step();
  }

  if (p.y < KILL_Y) {
    if (state.phase !== 'play') return; // the match is already decided
    const by = p.hitByT > 0 ? p.hitBy : -1;
    killPlayer(state, idx, by, 'pit', api);
    return;
  }

  // ---- weapons
  if (just('rb') || (!p.kb && just('y'))) cycleWeapon(p, 1);
  if (!p.kb && just('lb')) cycleWeapon(p, -1);
  if (just('x') && p.has[p.last] && p.ammo[p.last] > 0) selectWeapon(p, p.last);
  if (!p.kb) {
    if (just('up')) selectWeapon(p, 0);
    if (just('right')) selectWeapon(p, 1);
    if (just('down')) selectWeapon(p, 2);
    if (just('left')) selectWeapon(p, 3);
  }
  p.zoom = approach(p.zoom, !p.kb && pad.lt > 0.35 && p.sw <= 0 ? 1 : 0, dt * 7);
  const trigger = pad.rt > 0.3;
  if (trigger && !frozen && p.sw <= 0 && p.cool <= 0) {
    if (p.ammo[p.weapon] > 0) fire(state, idx, api);
    else {
      if (p.dry <= 0) { sfx.dry(); p.dry = 0.35; }
      selectWeapon(p, bestWeapon(p));
    }
  }
  // The rifle trickles ammo back so nobody is ever left with nothing
  if (!trigger && p.ammo[0] < 40) p.ammo[0] = Math.min(40, p.ammo[0] + dt * 9);
}

// ============================================================================
// PICKUPS
// ============================================================================
function tryPickup(p, kind) {
  if (kind === 'health') {
    if (p.hp >= 100) return false;
    p.hp = Math.min(100, p.hp + 25);
  } else if (kind === 'mega') {
    if (p.hp >= 200) return false;
    p.hp = Math.min(200, p.hp + 100);
  } else if (kind === 'ammo') {
    let got = false;
    for (let i = 0; i < 4; i++) {
      if (!p.has[i] || p.ammo[i] >= WEAPONS[i].max) continue;
      p.ammo[i] = Math.min(WEAPONS[i].max, p.ammo[i] + Math.ceil(WEAPONS[i].ammo * 0.6));
      got = true;
    }
    return got;
  } else {
    const i = WEAPON_INDEX[kind], fresh = !p.has[i];
    if (!fresh && p.ammo[i] >= WEAPONS[i].max) return false;
    p.has[i] = true;
    p.ammo[i] = Math.min(WEAPONS[i].max, p.ammo[i] + WEAPONS[i].ammo);
    if (fresh) selectWeapon(p, i);
  }
  return true;
}

function updateItems(state, dt, api) {
  for (let i = 0; i < ITEM_SPOTS.length; i++) {
    const it = ITEM_SPOTS[i];
    if (state.items[i] > 0) {
      state.items[i] = Math.max(0, state.items[i] - dt);
      if (state.items[i] === 0) emit(state, { k: 'item', x: it.x, y: it.y, z: it.z });
      continue;
    }
    for (let j = 0; j < state.players.length; j++) {
      const p = state.players[j];
      if (!p.alive || Math.abs(p.y - it.y) > 1.3 || Math.hypot(p.x - it.x, p.z - it.z) > 1.15) continue;
      if (!tryPickup(p, it.kind)) continue;
      state.items[i] = ITEM_TIME[it.kind];
      p.pick = PICKUP_LABEL[it.kind];
      p.pickT = 1.5;
      emit(state, { k: 'pick', p: j, x: it.x, y: it.y, z: it.z });
      sfx.pickup(it.kind);
      api.rumble(p.slot, 80, 0.3, 0.15);
      break;
    }
  }
}

function separate(state) {
  const ps = state.players;
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i], b = ps[j];
    if (!a.alive || !b.alive || Math.abs(a.y - b.y) > HEIGHT) continue;
    let dx = b.x - a.x, dz = b.z - a.z;
    const d = Math.hypot(dx, dz), want = RADIUS * 2 + 0.05;
    if (d >= want) continue;
    if (d < 1e-3) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
    const k = (want - d) / 2;
    slide(a, 'x', -dx * k); slide(a, 'z', -dz * k);
    slide(b, 'x', dx * k); slide(b, 'z', dz * k);
  }
}

export function stepWorld(state, pads, dt, api, frozen) {
  for (let i = 0; i < state.players.length; i++) updatePlayer(state, i, pads[state.players[i].slot], dt, api, frozen);
  separate(state);
  updateRockets(state, dt, api);
  if (!frozen) updateItems(state, dt, api);
}
