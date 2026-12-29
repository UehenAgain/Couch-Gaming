// games/goldFront/sim.js — The war itself: economy, building, production, movement, combat, fog (Host only).
// `state` carries only what the two windows need to draw. Orders, routes and timers live in `brains`.

import { T, UNITS, BLDS, UNIT_CAP, BUILD_REACH, TRUCK_LOAD, RICH_LOAD, HQ_TRICKLE } from './data.js';
import { MW, MH, WORLD_W, WORLD_H, GOLD, FIELDS, HQ_SPOTS, goldAt, terrain, SAND } from './map.js';
import * as path from './path.js';
import { sfx, music } from './audio.js';

const { block, reserved } = path;
const N = MW * MH;
const TAU = Math.PI * 2;
let brains = new Map();   // unit id -> private AI state
let guts = new Map();     // building id -> private timers
let index = new Map();    // id -> unit or building
let sight = [new Uint8Array(N), new Uint8Array(N)]; // 0 unknown, 1 explored, 2 visible now
let sightT = 0;
let shotInfo = new Map(); // shot id -> { target, from }
let cams = [];            // where the players are looking, for sound volume

export const get = (id) => index.get(id);
export const brain = (id) => brains.get(id);
export const defOf = (e) => UNITS[e.k] || BLDS[e.k];
export const isBld = (e) => e.cx !== undefined;
export const sees = (team, x, y) => sight[team][path.cellOf(x, y)] === 2;
export const explored = (team, i) => sight[team][i] > 0;
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };
const midX = (e) => (isBld(e) ? (e.cx + BLDS[e.k].w / 2) * T : e.x);
const midY = (e) => (isBld(e) ? (e.cy + BLDS[e.k].h / 2) * T : e.y);
export const centre = (e) => ({ x: midX(e), y: midY(e) });

// Distance from a point to the edge of a unit or building
export function gap(x, y, e) {
  if (!isBld(e)) return Math.max(0, Math.hypot(e.x - x, e.y - y) - UNITS[e.k].r);
  const d = BLDS[e.k], x0 = e.cx * T, y0 = e.cy * T;
  const dx = Math.max(x0 - x, 0, x - x0 - d.w * T), dy = Math.max(y0 - y, 0, y - y0 - d.h * T);
  return Math.hypot(dx, dy);
}

// ============================================================================
// SETUP
// ============================================================================
export function startWorld(state, cash) {
  brains = new Map(); guts = new Map(); index = new Map(); shotInfo = new Map();
  sight = [new Uint8Array(N), new Uint8Array(N)];
  sightT = 0;
  path.resetGrid();
  path.beginTick();
  Object.assign(state, {
    units: [], blds: [], shots: [], gold: GOLD.map((g) => g.max), nextId: 1,
    teams: [0, 1].map(() => ({
      cash, made: 0, used: 0, low: false, count: 0, trucks: 0, q: [[], []], msg: [], fog: '', has: {},
      alert: null, alertT: 0, stat: { mined: 0, built: 0, lost: 0, killed: 0, razed: 0 },
    })),
  });
  HQ_SPOTS.forEach((h, t) => {
    addBuilding(state, 'hq', t, h.cx, h.cy, true);
    const s = t === 0 ? 1 : -1;
    addUnit(state, 'truck', t, (h.cx + 1.5 + s * 3) * T, (h.cy + 1.5) * T, t ? Math.PI : 0);
    for (const k of [-1, 1]) addUnit(state, 'rifle', t, (h.cx + 1.5 + s * 3.4) * T, (h.cy + 1.5 + k * 1.6) * T, t ? Math.PI : 0);
  });
  // Each side starts with a survey map of the gold in its own half
  FIELDS.forEach((f, i) => {
    if (f.rich) return;
    const d = HQ_SPOTS.map((h) => Math.hypot(h.cx * T - f.x, h.cy * T - f.y)), t = d[0] < d[1] ? 0 : 1;
    for (const g of GOLD) if (g.f === i) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) sight[t][(g.y + y) * MW + g.x + x] = 1;
  });
  tally(state);
  updateSight(state);
  for (const u of state.units) if (u.k === 'truck') giveTruckField(state, u);
}

export function addUnit(state, k, t, x, y, a = Math.PI / 2) {
  const u = { id: state.nextId++, k, t, x, y, a, ta: a, hp: UNITS[k].hp, mv: 0, fire: 0, act: '' };
  if (k === 'truck') { u.load = 0; u.rich = 0; }
  state.units.push(u);
  index.set(u.id, u);
  brains.set(u.id, { o: 'idle', x, y, hx: x, hy: y, tgt: 0, cd: Math.random() * 0.5, think: Math.random() * 0.3, wpT: 0, wx: x, wy: y, stuck: 0, px: x, py: y, chk: 0, vx: 0, vy: 0, h: k === 'truck' ? 'seek' : '', field: -1, tile: -1, dock: 0, vol: 0, side: 0 });
  return u;
}
export function addBuilding(state, k, t, cx, cy, done) {
  const d = BLDS[k];
  const b = { id: state.nextId++, k, t, cx, cy, hp: done ? d.hp : Math.ceil(d.hp * 0.1), p: done ? 1 : 0, ta: Math.PI / 2, seen: [t === 0, t === 1], cap: 0, capT: -1, busy: 0, fire: 0, rx: 0, ry: 0 };
  state.blds.push(b);
  index.set(b.id, b);
  guts.set(b.id, { cd: 0, think: Math.random() * 0.3, tgt: 0, dock: 0 });
  path.stamp(b, d, true);
  return b;
}

// ============================================================================
// EVENTS AND MESSAGES
// ============================================================================
export function emit(state, k, x, y, extra) {
  state.ev.push({ id: ++state.evId, t: state.time, k, x: Math.round(x), y: Math.round(y), ...extra });
}
function loud(x, y) {
  let v = 0;
  for (const c of cams) {
    const d = Math.max(Math.abs(x - c.camx) / (c.vw + 60), Math.abs(y - c.camy) / (c.vh + 60));
    v = Math.max(v, d < 1 ? 1 - d * 0.35 : Math.max(0, 0.45 - (d - 1) * 0.6));
  }
  return v;
}
export function say(state, team, text, c = 0) {
  const m = state.teams[team].msg;
  const last = m[m.length - 1];
  if (last && last.s === text && state.time - last.t < 2) return;
  m.push({ s: text, t: state.time, c });
  if (m.length > 3) m.shift();
}
function alarm(state, team, e) {
  if (!isBld(e) && e.k !== 'truck' && brains.get(e.id)?.o !== 'idle') return; // an attack you ordered is not news
  const tm = state.teams[team];
  tm.alert = { x: Math.round(midX(e)), y: Math.round(midY(e)), t: state.time };
  if (state.time - tm.alertT < 14 && tm.alertT) return;
  tm.alertT = state.time;
  say(state, team, isBld(e) ? 'OUR BASE IS UNDER ATTACK!' : e.k === 'truck' ? 'GOLD TRUCK UNDER ATTACK!' : 'OUR TROOPS ARE UNDER FIRE', 2);
  if (isBld(e) || e.k === 'truck') sfx.alarm(team);
}

// ============================================================================
// TEAM TOTALS, BUILDING AND PRODUCTION
// ============================================================================
function tally(state) {
  state.teams.forEach((tm, t) => {
    tm.made = 0; tm.used = 0; tm.has = {}; tm.count = 0; tm.trucks = 0;
    for (const b of state.blds) {
      if (b.t !== t || b.p < 1) continue;
      const p = BLDS[b.k].power;
      if (p > 0) tm.made += p; else tm.used -= p;
      tm.has[b.k] = (tm.has[b.k] || 0) + 1;
    }
    for (const u of state.units) if (u.t === t) { tm.count++; if (u.k === 'truck') tm.trucks++; }
    const low = tm.used > tm.made;
    if (low && !tm.low) { say(state, t, 'LOW POWER. BUILD A POWER PLANT', 2); sfx.lowPower(); }
    tm.low = low;
  });
}
export function lockedBy(state, team, k) {
  const needs = (UNITS[k] || BLDS[k]).needs || [];
  return needs.find((n) => !state.teams[team].has[n]) || null;
}
export const queued = (tm) => tm.q[0].length + tm.q[1].length;

export function buyUnit(state, team, k) {
  const tm = state.teams[team], d = UNITS[k], miss = lockedBy(state, team, k);
  if (miss) { say(state, team, `NEEDS A ${BLDS[miss].name}`, 1); return false; }
  if (tm.count + queued(tm) >= UNIT_CAP) { say(state, team, `ARMY IS FULL (${UNIT_CAP})`, 1); return false; }
  if (tm.cash < d.cost) { say(state, team, 'NOT ENOUGH GOLD', 1); return false; }
  const q = tm.q[d.tab - 1];
  if (q.length >= 8) { say(state, team, 'QUEUE IS FULL', 1); return false; }
  tm.cash -= d.cost;
  q.push({ k, p: 0 });
  return true;
}
export function cancelUnit(state, team, k) {
  const tm = state.teams[team], q = tm.q[UNITS[k].tab - 1];
  for (let i = q.length - 1; i >= 0; i--) {
    if (q[i].k === k) { q.splice(i, 1); tm.cash += UNITS[k].cost; return true; }
  }
  return false;
}

// One character per footprint tile: 1 fine, 0 blocked. Then whether the whole thing may be built.
export function checkSite(state, team, k, cx, cy) {
  const d = BLDS[k];
  let cells = '', ok = true;
  const mine = state.blds.filter((b) => b.t === team && b.k !== 'wall' && b.p >= 1);
  const near = mine.some((b) => {
    const o = BLDS[b.k];
    return cx < b.cx + o.w + BUILD_REACH && cx + d.w > b.cx - BUILD_REACH && cy < b.cy + o.h + BUILD_REACH && cy + d.h > b.cy - BUILD_REACH;
  });
  // Buildings keep a one-tile lane between them, so a busy base can never seal its own army in
  const tight = k !== 'wall' && state.blds.some((b) => {
    const o = BLDS[b.k];
    return b.k !== 'wall' && cx <= b.cx + o.w && cx + d.w >= b.cx && cy <= b.cy + o.h && cy + d.h >= b.cy;
  });
  if (tight) ok = false;
  for (let y = 0; y < d.h + (d.exit ? 1 : 0); y++) {
    for (let x = 0; x < d.w; x++) {
      const px = cx + x, py = cy + y, i = py * MW + px;
      let good = near && !tight && px > 0 && py > 0 && px < MW - 1 && py < MH - 1 && !block[i] && terrain[i] === SAND && sight[team][i] > 0;
      if (good && y < d.h) good = !reserved[i] && !(goldAt[i] >= 0 && state.gold[goldAt[i]] > 0) && !state.units.some((u) => u.t !== team && path.cellOf(u.x, u.y) === i);
      if (!good) ok = false;
      if (y < d.h) cells += good ? '1' : '0';
    }
  }
  return { cells, ok, near, tight };
}
export function placeBuilding(state, team, k, cx, cy) {
  const d = BLDS[k], tm = state.teams[team], miss = lockedBy(state, team, k);
  if (miss) { say(state, team, `NEEDS A ${BLDS[miss].name}`, 1); return false; }
  if (tm.cash < d.cost) { say(state, team, 'NOT ENOUGH GOLD', 1); return false; }
  const c = checkSite(state, team, k, cx, cy);
  if (!c.ok) { say(state, team, c.tight ? 'LEAVE A LANE BETWEEN BUILDINGS' : c.near ? 'CANNOT BUILD THERE' : 'TOO FAR FROM YOUR BASE', 1); return false; }
  tm.cash -= d.cost;
  tm.stat.built++;
  addBuilding(state, k, team, cx, cy, false);
  emit(state, 'dust', (cx + d.w / 2) * T, (cy + d.h / 2) * T, { r: d.w * 10 });
  return true;
}
export function sellBuilding(state, b) {
  if (b.k === 'hq') { say(state, b.t, 'THE HEADQUARTERS IS NOT FOR SALE', 1); return false; }
  const d = BLDS[b.k], back = Math.round(d.cost * 0.5 * (b.p < 1 ? 1.6 : b.hp / d.hp));
  state.teams[b.t].cash += back;
  emit(state, 'coin', midX(b), midY(b), { n: back, team: b.t });
  emit(state, 'dust', midX(b), midY(b), { r: d.w * 12 });
  removeBuilding(state, b);
  return true;
}
function removeBuilding(state, b) {
  path.stamp(b, BLDS[b.k], false);
  index.delete(b.id); guts.delete(b.id);
  state.blds.splice(state.blds.indexOf(b), 1);
}

function updateBases(state, dt) {
  const working = [0, 0];
  for (const b of state.blds) {
    const d = BLDS[b.k], tm = state.teams[b.t], g = guts.get(b.id);
    if (b.capT >= 0) { b.capHold = (b.capHold || 0) - dt; if (b.capHold <= 0) { b.cap = Math.max(0, b.cap - dt * 0.5); if (b.cap === 0) b.capT = -1; } }
    b.fire = Math.max(0, b.fire - dt);
    if (g.dock) { const u = index.get(g.dock); if (!u || brains.get(u.id).dock !== b.id) g.dock = 0; }
    if (b.p < 1) {
      // Walls go up side by side; anything bigger waits for the crew to finish the one before
      if (b.k !== 'wall' && working[b.t]++) continue;
      const add = (dt / d.time) * (tm.low && b.k !== 'power' ? 0.5 : 1);
      b.p = Math.min(1, b.p + add);
      b.hp = Math.min(d.hp, b.hp + add * d.hp * 0.9);
      if (b.p >= 1) {
        tally(state);
        if (b.k !== 'wall') { say(state, b.t, `${d.name} READY`); sfx.built(); }
        if (b.k === 'refinery') { const u = spawnAt(state, b, 'truck'); if (u) giveTruckField(state, u); }
      }
      continue;
    }
    if (d.gun) turret(state, b, d, g, dt);
  }
  state.teams.forEach((tm, t) => {
    tm.cash += HQ_TRICKLE * dt;
    [['barracks', 0], ['factory', 1]].forEach(([home, qi]) => {
      const q = tm.q[qi];
      const n = tm.has[home] || 0;
      for (const b of state.blds) if (b.k === home && b.t === t) b.busy = q.length && n ? 1 : 0;
      if (!q.length || !n) return;
      const it = q[0];
      it.p = Math.min(1, it.p + (dt / UNITS[it.k].time) * (tm.low ? 0.4 : 1) * (1 + 0.5 * (n - 1)));
      if (it.p < 1) return;
      const homes = state.blds.filter((b) => b.t === t && b.k === home && b.p >= 1);
      const b = homes.find((h) => h.id === tm.main?.[qi]) || homes[0];
      const u = spawnAt(state, b, it.k);
      if (!u) return;
      q.shift();
      sfx.ready(qi);
      if (it.k === 'truck') giveTruckField(state, u);
    });
  });
}
function spawnAt(state, b, k) {
  const d = BLDS[b.k], i = path.nearestFree((b.cx + d.w / 2) * T, (b.cy + d.h + 0.5) * T);
  if (i < 0) return null;
  const u = addUnit(state, k, b.t, (i % MW) * T + T / 2, ((i / MW) | 0) * T + T / 2);
  if (b.rx && k !== 'truck') order(state, [u], b.rx, b.ry, 'move');
  else if (k !== 'truck') order(state, [u], u.x + (Math.random() - 0.5) * 50, u.y + 34, 'move');
  return u;
}

// ============================================================================
// ORDERS
// ============================================================================
function setOrder(u, o, x, y, tgt = 0) {
  const b = brains.get(u.id);
  if (!b) return;
  b.o = o; b.x = x; b.y = y; b.tgt = tgt; b.goal = tgt; b.wpT = 0; b.stuck = 0; b.chk = 0; b.px = u.x; b.py = u.y; b.gx = x; b.gy = y; b.group = 1;
  if (o !== 'mine') releaseDock(b);
}
function releaseDock(b) {
  if (b.dock) { const g = guts.get(b.dock); if (g) g.dock = 0; b.dock = 0; }
}
// Move or attack-move a group: everyone shares the same route, then peels off to their own spot
export function order(state, units, x, y, kind = 'move') {
  if (!units.length) return;
  const gi = path.nearestFree(x, y);
  if (gi < 0) return;
  const gx = (gi % MW) * T + T / 2, gy = ((gi / MW) | 0) * T + T / 2;
  const feet = units.filter((u) => UNITS[u.k].armor === 'inf'), wheels = units.filter((u) => UNITS[u.k].armor !== 'inf');
  const spots = [];
  const cx = gi % MW, cy = (gi / MW) | 0;
  const need = wheels.length + Math.ceil(feet.length / 4);
  for (let r = 0; r < 9 && spots.length < need; r++) {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const px = cx + i, py = cy + j;
      if (px < 1 || py < 1 || px >= MW - 1 || py >= MH - 1 || block[py * MW + px]) continue;
      const sx = px * T + T / 2, sy = py * T + T / 2;
      if (r > 1 && !path.clearLine(gx, gy, sx, sy, 3)) continue;
      spots.push({ x: sx, y: sy });
    }
  }
  if (!spots.length) spots.push({ x: gx, y: gy });
  const give = (list, s) => {
    let best = 0, bd = Infinity;
    list.forEach((u, i) => { const d = (u.x - s.x) ** 2 + (u.y - s.y) ** 2; if (d < bd) { bd = d; best = i; } });
    return list.splice(best, 1)[0];
  };
  const send = (u, sx, sy) => { setOrder(u, kind, sx, sy); const b = brains.get(u.id); b.gx = gx; b.gy = gy; b.group = units.length; };
  let si = 0;
  const n = units.length;
  while (wheels.length) { const s = spots[Math.min(si++, spots.length - 1)]; send(give(wheels, s), s.x, s.y); }
  while (feet.length) {
    const s = spots[Math.min(si++, spots.length - 1)];
    for (const [ox, oy] of n === 1 ? [[0, 0]] : [[-6, -6], [6, 6], [6, -6], [-6, 6]]) if (feet.length) { const u = give(feet, s); send(u, s.x + ox, s.y + oy); }
  }
}
export function attack(state, units, e) {
  for (const u of units) {
    const c = centre(e);
    if (UNITS[u.k].gun) setOrder(u, 'attack', c.x, c.y, e.id);
    else if (u.k === 'engineer' && isBld(e) && e.k !== 'wall') setOrder(u, 'enter', c.x, c.y, e.id);
  }
}
export function enter(state, units, b) { for (const u of units) { const c = centre(b); setOrder(u, 'enter', c.x, c.y, b.id); } }
export function stop(units) { for (const u of units) { setOrder(u, 'idle', u.x, u.y); const b = brains.get(u.id); b.hx = u.x; b.hy = u.y; } }
export function mine(state, trucks, field) {
  for (const u of trucks) { setOrder(u, 'mine', u.x, u.y); const b = brains.get(u.id); releaseDock(b); b.field = field; b.tile = -1; b.h = b.vol >= 0.98 ? 'home' : 'seek'; }
}
export function goHome(state, trucks, bld = 0) {
  for (const u of trucks) { setOrder(u, 'mine', u.x, u.y); const b = brains.get(u.id); releaseDock(b); b.h = 'home'; b.pick = bld; }
}
export function fieldLeft(state, f) { let n = 0; GOLD.forEach((g, i) => { if (g.f === f) n += state.gold[i]; }); return n; }
function nearestField(state, u) {
  let best = -1, bd = Infinity;
  FIELDS.forEach((f, i) => {
    if (!sight[u.t][path.cellOf(f.x, f.y)] || fieldLeft(state, i) < 1) return;
    const d = Math.hypot(f.x - u.x, f.y - u.y);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}
function giveTruckField(state, u) { const f = nearestField(state, u); if (f >= 0) mine(state, [u], f); }

// ============================================================================
// COMBAT
// ============================================================================
function worth(gun, e) {
  if (isBld(e)) return e.k === 'turret' ? gun.vs.bld * 1.6 : e.k === 'wall' ? 0.02 : gun.vs.bld * 0.35;
  return gun.vs[UNITS[e.k].armor] * (UNITS[e.k].gun ? 1.3 : e.k === 'truck' ? 0.7 : 0.8);
}
function findTarget(state, x, y, team, gun, reach, buildings) {
  let best = 0, bs = -Infinity;
  const look = (e) => {
    if (e.t === team) return;
    const ex = midX(e), ey = midY(e);
    if (Math.abs(ex - x) > reach + 60 || Math.abs(ey - y) > reach + 60) return;
    const d = gap(x, y, e);
    if (d > reach || (gun.min && d < gun.min * T)) return;
    if (!sees(team, ex, ey) && !(isBld(e) && e.seen[team] && d < reach)) return;
    const s = worth(gun, e) * 200 - d;
    if (s > bs) { bs = s; best = e.id; }
  };
  for (const e of state.units) look(e);
  if (buildings) for (const e of state.blds) if (e.k !== 'wall' && (buildings === 2 || e.k === 'turret')) look(e);
  return best;
}
function hurt(state, e, dmg, team, from) {
  if (e.hp <= 0) return;
  e.hp -= dmg;
  alarm(state, e.t, e);
  if (!isBld(e)) {
    const b = brains.get(e.id), a = index.get(from);
    if (a && b && UNITS[e.k].gun && b.o === 'idle' && !b.tgt && sees(e.t, midX(a), midY(a))) { b.tgt = a.id; b.mad = 5; }
  }
  if (isBld(e) && e.hp > 0) rallyRound(state, e, from);
  if (e.hp > 0) return;
  const foe = state.teams[team].stat, own = state.teams[e.t].stat;
  if (isBld(e)) {
    const d = BLDS[e.k], x = midX(e), y = midY(e);
    if (e.k !== 'wall') { foe.razed++; say(state, e.t, `${d.name} LOST`, 2); }
    emit(state, 'boom', x, y, { s: e.k === 'wall' ? 1 : e.k === 'hq' ? 5 : 3, w: d.w });
    sfx.boom(e.k === 'wall' ? 0.5 : 1.5, loud(x, y));
    removeBuilding(state, e);
    if (e.k === 'hq') { state.fallen = e.t; state.fallX = Math.round(x); state.fallY = Math.round(y); }
    tally(state);
  } else {
    foe.killed++; own.lost++;
    const inf = UNITS[e.k].armor === 'inf';
    emit(state, inf ? 'die' : 'boom', e.x, e.y, { s: 2, team: e.t, a: Math.round(e.a * 100) / 100 });
    if (inf) sfx.die(loud(e.x, e.y)); else sfx.boom(1, loud(e.x, e.y));
    releaseDock(brains.get(e.id));
    index.delete(e.id); brains.delete(e.id);
    state.units.splice(state.units.indexOf(e), 1);
  }
}
// Fighters standing idle nearby come running when a building is hit, then walk back to their posts
function rallyRound(state, e, from) {
  const g = guts.get(e.id), a = index.get(from);
  if (!a || state.time - (g.called ?? -9) < 1.5) return;
  g.called = state.time;
  for (const u of state.units) {
    const b = brains.get(u.id);
    if (u.t !== e.t || !UNITS[u.k].gun || b.o !== 'idle' || b.tgt || Math.hypot(u.x - midX(e), u.y - midY(e)) > 13 * T) continue;
    b.tgt = a.id; b.mad = 6;
  }
}
const mult = (gun, e) => gun.vs[isBld(e) ? 'bld' : UNITS[e.k].armor];

function shoot(state, src, x, y, ang, gun, e, id, team) {
  const tx = midX(e), ty = midY(e) - (isBld(e) ? 4 : 0), v = loud(x, y);
  src.fire = 0.14;
  if (gun.kind === 'mg') {
    emit(state, 'mg', x, y, { x2: Math.round(tx + (Math.random() - 0.5) * 8), y2: Math.round(ty + (Math.random() - 0.5) * 8), a: Math.round(ang * 100) / 100 });
    sfx.mg(v);
    hurt(state, e, gun.dmg * mult(gun, e), team, id);
    return;
  }
  const d = Math.hypot(tx - x, ty - y), speed = gun.kind === 'rocket' ? 210 : gun.kind === 'arc' ? 190 : 420;
  const s = { id: state.nextId++, k: gun.kind, x, y, sx: x, sy: y, tx, ty, p: 0, d: Math.max(0.05, d / speed), t: team };
  if (gun.kind === 'arc') { const m = 6 + d * 0.03; s.tx += (Math.random() - 0.5) * m; s.ty += (Math.random() - 0.5) * m; }
  state.shots.push(s);
  shotInfo.set(s.id, { target: e.id, from: id, gun });
  emit(state, 'muzzle', x, y, { a: Math.round(ang * 100) / 100, s: gun.kind });
  if (gun.kind === 'rocket') sfx.rocket(v); else if (gun.kind === 'arc') sfx.howitzer(v); else sfx.cannon(v);
}
function updateShots(state, dt) {
  for (let i = state.shots.length - 1; i >= 0; i--) {
    const s = state.shots[i], inf = shotInfo.get(s.id), e = index.get(inf.target);
    if (e && s.k !== 'arc') { s.tx = midX(e); s.ty = midY(e) - (isBld(e) ? 4 : 0); }
    s.p += dt / s.d;
    const p = Math.min(1, s.p);
    s.x = s.sx + (s.tx - s.sx) * p; s.y = s.sy + (s.ty - s.sy) * p;
    if (s.p < 1) continue;
    state.shots.splice(i, 1);
    shotInfo.delete(s.id);
    emit(state, 'hit', s.tx, s.ty, { s: s.k === 'arc' ? 2 : 1 });
    sfx.hit(s.k === 'arc' ? 1 : 0.5, loud(s.tx, s.ty));
    if (s.k === 'arc') {
      const R = inf.gun.splash * T;
      for (const o of [...state.units, ...state.blds]) {
        if (o.t === s.t) continue;
        const d = gap(s.tx, s.ty, o);
        if (d < R) hurt(state, o, inf.gun.dmg * mult(inf.gun, o) * (1 - (d / R) * 0.6), s.t, inf.from);
      }
    } else if (e) hurt(state, e, inf.gun.dmg * mult(inf.gun, e), s.t, inf.from);
  }
}
function turret(state, b, d, g, dt) {
  const x = midX(b), y = midY(b), low = state.teams[b.t].low;
  g.cd -= dt * (low ? 0.45 : 1);
  g.think -= dt;
  let e = index.get(g.tgt);
  if (e && (gap(x, y, e) > d.gun.range * T || !sees(b.t, midX(e), midY(e)))) e = null;
  if (!e && g.think <= 0) { g.think = 0.25; g.tgt = findTarget(state, x, y, b.t, d.gun, d.gun.range * T, 0); e = index.get(g.tgt); }
  if (!e) return;
  const want = Math.atan2(midY(e) - y, midX(e) - x), da = angDiff(b.ta, want);
  b.ta += Math.max(-dt * 5, Math.min(dt * 5, da));
  if (Math.abs(da) < 0.2 && g.cd <= 0) {
    g.cd = d.gun.cd;
    shoot(state, b, x + Math.cos(b.ta) * 14, y - 10 + Math.sin(b.ta) * 14, b.ta, d.gun, e, b.id, b.t);
  }
}

// ============================================================================
// UNITS
// ============================================================================
// Drive toward a goal. Returns true when no route exists.
function drive(state, u, b, d, goal, gdef, ex, ey, dt, close) {
  b.wpT -= dt;
  if (b.wpT <= 0) {
    b.wpT = 0.12 + (u.id % 5) * 0.012;
    const near = Math.hypot(ex - u.x, ey - u.y) < close && path.clearLine(u.x, u.y, ex, ey, 5);
    if (near) { b.wx = ex; b.wy = ey; b.wall = 0; } else {
      const f = path.fieldTo(goal, u.t, gdef);
      if (!f) { b.wpT = 0; b.vx = b.vy = 0; return false; }
      const w = path.waypoint(f, u.x, u.y, Math.min(9, d.r));
      if (!w) return true;
      b.wx = w.x; b.wy = w.y; b.wall = w.wall;
    }
  }
  if (b.wall && d.gun) { // blast through an enemy wall that has no way round
    const w = index.get(b.wall);
    if (w) { if (aimAndFire(state, u, b, d, w, dt)) return false; } else b.wall = 0;
  }
  let dx = b.wx - u.x, dy = b.wy - u.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return false;
  dx /= dist; dy /= dist;
  if (b.side > 0) { b.side -= dt; const s = u.id & 1 ? 1 : -1; const t = dx; dx = dx * 0.4 - dy * s; dy = dy * 0.4 + t * s; }
  const want = Math.atan2(dy, dx), da = angDiff(u.a, want);
  let sp = d.spd;
  if (u.k === 'truck' && b.vol > 0.5) sp *= 0.88;
  if (d.turn) {
    u.a += Math.max(-d.turn * dt, Math.min(d.turn * dt, da));
    sp *= Math.max(0, Math.cos(da)) ** 1.5;
    dx = Math.cos(u.a); dy = Math.sin(u.a);
    if (Math.abs(da) > 1.2) sp = 0;
  } else u.a = want;
  if (dist < 14) sp *= Math.max(0.35, dist / 14);
  b.vx = dx * sp; b.vy = dy * sp;
  return false;
}
function aimAndFire(state, u, b, d, e, dt) {
  const ex = midX(e), ey = midY(e), g = gap(u.x, u.y, e), gun = d.gun;
  if (g > gun.range * T || (gun.min && g < gun.min * T)) return false;
  const want = Math.atan2(ey - u.y, ex - u.x);
  let da;
  if (d.turret) { da = angDiff(u.ta, want); u.ta += Math.max(-dt * 4.5, Math.min(dt * 4.5, da)); } else {
    da = angDiff(u.a, want);
    const tr = (d.turn || 12) * dt;
    u.a += Math.max(-tr, Math.min(tr, da)); u.ta = u.a;
  }
  if (Math.abs(da) < 0.2 && b.cd <= 0) {
    b.cd = gun.cd * (0.94 + Math.random() * 0.12);
    const m = u.k === 'arty' ? 16 : d.turret ? 12 : 6, h = d.turret ? 6 : u.k === 'arty' ? 10 : 7;
    shoot(state, u, u.x + Math.cos(want) * m, u.y - h + Math.sin(want) * m, want, gun, e, u.id, u.t);
  }
  return true;
}
const visibleTo = (team, e) => sees(team, midX(e), midY(e)) || (isBld(e) && e.seen[team]);

function arrive(u, b) { b.o = 'idle'; b.hx = u.x; b.hy = u.y; b.tgt = 0; }

function updateUnit(state, u, dt) {
  const d = UNITS[u.k], b = brains.get(u.id);
  b.vx = b.vy = 0;
  b.cd -= dt; b.think -= dt;
  u.fire = Math.max(0, u.fire - dt);
  if (b.mad > 0) b.mad -= dt;
  if (u.k === 'truck' && b.o === 'mine') { truck(state, u, b, d, dt); return; }
  u.act = '';

  let e = b.tgt ? index.get(b.tgt) : null;
  if (e && (e.t === u.t && b.o !== 'enter')) e = null;
  if (b.tgt && !e) b.tgt = 0;

  if (b.o === 'enter') { engineer(state, u, b, d, dt, e); return; }

  if (d.gun) {
    const R = d.gun.range * T;
    if (b.o === 'attack') {
      if (!e) {
        // target gone: hold here and look around
        arrive(u, b);
      } else {
        if (!visibleTo(u.t, e)) { setOrder(u, 'amove', b.x, b.y); return; }
        b.x = midX(e); b.y = midY(e);
        if (aimAndFire(state, u, b, d, e, dt)) return;
        if (d.gun.min && gap(u.x, u.y, e) < d.gun.min * T) return; // too close for the howitzer
        if (isBld(e)) drive(state, u, b, d, e, BLDS[e.k], b.x, b.y, dt, 0);
        else drive(state, u, b, d, path.cellOf(e.x, e.y), null, e.x, e.y, dt, 90);
        return;
      }
    }
    // Everyone else picks their own fights
    const hunt = b.o === 'amove' ? R + 2.5 * T : b.o === 'idle' ? R + 2 * T : R;
    if (e && ((gap(u.x, u.y, e) > hunt + 2 * T && !(b.mad > 0)) || !visibleTo(u.t, e))) { e = null; b.tgt = 0; }
    if (b.think <= 0 && (!e || (isBld(e) && e.k !== 'turret'))) {
      b.think = 0.3;
      const f = findTarget(state, u.x, u.y, u.t, d.gun, hunt, b.o === 'amove' ? 2 : 1);
      if (f) { b.tgt = f; e = index.get(f); }
    }
    if (b.o === 'move') {
      if (d.turret && e) aimAndFire(state, u, b, d, e, dt);
    } else if (e) {
      if (aimAndFire(state, u, b, d, e, dt)) { b.stuck = 0; return; }
      const leash = b.o === 'amove' ? 1e9 : b.mad > 0 ? 18 * T : 4 * T;
      if (Math.hypot(midX(e) - b.hx, midY(e) - b.hy) < leash + R && !(d.gun.min && gap(u.x, u.y, e) < d.gun.min * T)) {
        if (isBld(e)) drive(state, u, b, d, e, BLDS[e.k], midX(e), midY(e), dt, 0);
        else drive(state, u, b, d, path.cellOf(e.x, e.y), null, e.x, e.y, dt, 90);
        return;
      }
      b.tgt = 0;
    }
  }
  if (d.turret && !e) { const da = angDiff(u.ta, u.a); u.ta += Math.max(-dt * 3, Math.min(dt * 3, da)); } else if (!d.turret) u.ta = u.a;

  if (b.o === 'move' || b.o === 'amove') {
    const left = Math.hypot(b.x - u.x, b.y - u.y);
    if (left < 5) { arrive(u, b); return; }
    if (drive(state, u, b, d, path.cellOf(b.gx, b.gy), null, b.x, b.y, dt, 150)) { say(state, u.t, 'NO WAY THROUGH', 1); arrive(u, b); return; }
    // give up gracefully when friends already fill the spot
    b.chk += dt;
    if (b.chk > 0.6) {
      const moved = Math.hypot(u.x - b.px, u.y - b.py);
      b.px = u.x; b.py = u.y; b.chk = 0;
      if (moved < d.spd * 0.12) {
        b.stuck++;
        if (left < 40 + Math.sqrt(b.group) * 14 && b.stuck > 1) { arrive(u, b); return; }
        if (b.stuck > 2) { b.side = 0.5; b.stuck = 1; }
      } else b.stuck = 0;
    }
  } else if (b.o === 'idle' && d.gun && !e && Math.hypot(u.x - b.hx, u.y - b.hy) > 2.2 * T) {
    setOrder(u, 'move', b.hx, b.hy);
  }
}

function engineer(state, u, b, d, dt, e) {
  if (!e || !isBld(e) || e.k === 'wall') { arrive(u, b); return; }
  const def = BLDS[e.k], friend = e.t === u.t;
  if (friend && e.hp >= def.hp) { arrive(u, b); return; }
  if (gap(u.x, u.y, e) > 15) { if (drive(state, u, b, d, e, def, midX(e), midY(e), dt, 0)) arrive(u, b); return; }
  u.a = Math.atan2(midY(e) - u.y, midX(e) - u.x);
  u.act = 'fix';
  if (friend) {
    if (e.p >= 1) e.hp = Math.min(def.hp, e.hp + def.hp * 0.07 * dt);
    return;
  }
  if (e.k === 'hq') { say(state, u.t, 'A HEADQUARTERS CANNOT BE CAPTURED', 1); arrive(u, b); return; }
  if (e.p < 1) return;
  if (e.capT !== u.t) { e.capT = u.t; e.cap = 0; say(state, e.t, `ENGINEER INSIDE OUR ${def.name}!`, 2); sfx.alarm(e.t); }
  e.capHold = 0.3;
  e.cap += dt / 4;
  if (e.cap < 1) return;
  say(state, e.t, `${def.name} CAPTURED BY THE ENEMY`, 2);
  say(state, u.t, `${def.name} CAPTURED`);
  sfx.capture();
  emit(state, 'capture', midX(e), midY(e), { team: u.t });
  path.stamp(e, def, false);
  e.t = u.t; e.cap = 0; e.capT = -1; e.seen = [true, true]; e.rx = e.ry = 0;
  path.stamp(e, def, true);
  guts.get(e.id).dock = 0; guts.get(e.id).tgt = 0;
  index.delete(u.id); brains.delete(u.id);
  state.units.splice(state.units.indexOf(u), 1); // the engineer stays inside to run it
  tally(state);
}

function truck(state, u, b, d, dt) {
  u.act = '';
  if (b.h === 'seek') {
    if (b.vol >= 0.98) { b.h = 'home'; return; }
    if (b.field < 0 || fieldLeft(state, b.field) < 1) {
      const f = nearestField(state, u);
      if (f < 0) { if (b.vol > 0) b.h = 'home'; else { arrive(u, b); say(state, u.t, 'A TRUCK HAS NO GOLD LEFT TO DIG', 1); } return; }
      b.field = f; b.tile = -1;
    }
    if (b.tile < 0 || state.gold[b.tile] <= 0) {
      const taken = new Set();
      for (const o of state.units) if (o.k === 'truck' && o !== u) { const ob = brains.get(o.id); if (ob.h === 'seek' || ob.h === 'fill') taken.add(ob.tile); }
      let bd = Infinity;
      b.tile = -1;
      GOLD.forEach((g, i) => {
        if (g.f !== b.field || state.gold[i] <= 0) return;
        const s = Math.hypot(g.x * T + 12 - u.x, g.y * T + 12 - u.y) + (taken.has(i) ? 160 : 0);
        if (s < bd) { bd = s; b.tile = i; }
      });
      b.wpT = 0;
      if (b.tile < 0) return;
    }
    const g = GOLD[b.tile], gx = g.x * T + 12, gy = g.y * T + 12;
    if (Math.hypot(gx - u.x, gy - u.y) < 8) { b.h = 'fill'; return; }
    if (drive(state, u, b, d, g.y * MW + g.x, null, gx, gy, dt, 100)) { b.field = -1; arrive(u, b); say(state, u.t, 'A TRUCK CANNOT REACH THE GOLD', 1); }
  } else if (b.h === 'fill') {
    const g = GOLD[b.tile], full = g.rich ? RICH_LOAD : TRUCK_LOAD;
    u.act = 'dig';
    const take = Math.min(state.gold[b.tile], (full / 7) * dt, (1 - b.vol) * full + 0.01);
    state.gold[b.tile] -= take;
    if (state.gold[b.tile] < 1) state.gold[b.tile] = 0;
    b.vol += take / full; u.load += take; u.rich = g.rich ? 1 : u.rich;
    if (b.vol >= 0.995) { b.h = 'home'; b.pick = 0; b.wpT = 0; } else if (state.gold[b.tile] <= 0) { b.h = 'seek'; b.tile = -1; }
  } else if (b.h === 'home') {
    if (!b.dockAt || !index.get(b.dockAt) || index.get(b.dockAt).t !== u.t || b.think <= 0) {
      b.think = 1;
      let bs = Infinity;
      b.dockAt = 0;
      for (const o of state.blds) {
        if (o.t !== u.t || o.p < 1 || (o.k !== 'refinery' && o.k !== 'hq')) continue;
        const wait = state.units.filter((q) => q.k === 'truck' && q !== u && brains.get(q.id).h === 'home' && brains.get(q.id).dockAt === o.id).length;
        const s = Math.hypot(midX(o) - u.x, midY(o) - u.y) + wait * 90 + (o.k === 'hq' ? 170 : 0) - (o.id === b.pick ? 5000 : 0);
        if (s < bs) { bs = s; b.dockAt = o.id; }
      }
    }
    const o = index.get(b.dockAt);
    if (!o) return;
    const def = BLDS[o.k], dx = (o.cx + def.w / 2) * T, dy = (o.cy + def.h) * T + 12, g = guts.get(o.id);
    const away = Math.hypot(dx - u.x, dy - u.y);
    if (away < 60 && g.dock && g.dock !== u.id) return; // wait our turn
    if (away < 60) { g.dock = u.id; b.dock = o.id; }
    if (away < 6) {
      u.act = 'dump';
      const da = angDiff(u.a, -Math.PI / 2);
      u.a += Math.max(-dt * 5, Math.min(dt * 5, da));
      const give = Math.min(u.load, (o.k === 'hq' ? 110 : 260) * dt);
      u.load -= give;
      b.gave = (b.gave || 0) + give;
      state.teams[u.t].cash += give;
      state.teams[u.t].stat.mined += give;
      if (u.load <= 0.01) {
        emit(state, 'coin', dx, dy - 20, { n: Math.round(b.gave), team: u.t });
        sfx.coin(loud(dx, dy));
        u.load = 0; b.vol = 0; b.gave = 0; u.rich = 0; b.h = 'seek'; b.tile = -1; b.pick = 0;
        releaseDock(b);
        if (b.field < 0) b.field = nearestField(state, u);
      }
      return;
    }
    const cell = path.nearestFree(dx, dy);
    if (drive(state, u, b, d, cell, null, dx, dy, dt, 60)) { say(state, u.t, 'A TRUCK CANNOT GET HOME', 1); }
  }
  b.chk += dt;
  if (b.chk > 0.8 && b.h !== 'fill') {
    const moved = Math.hypot(u.x - b.px, u.y - b.py);
    b.px = u.x; b.py = u.y; b.chk = 0;
    if (moved < 3 && u.act === '') b.side = 0.5;
  }
}

// ============================================================================
// MOVEMENT AND CROWDING
// ============================================================================
const cells = new Map();
function moveAll(state, dt) {
  for (const u of state.units) {
    const b = brains.get(u.id);
    u.mv = Math.hypot(b.vx, b.vy) > 4 ? 1 : 0;
    slide(u, b.vx * dt, b.vy * dt);
  }
  // push apart anything that overlaps
  cells.clear();
  for (const u of state.units) {
    const c = path.cellOf(u.x, u.y);
    let l = cells.get(c);
    if (!l) cells.set(c, l = []);
    l.push(u);
  }
  const crushed = [];
  for (const u of state.units) {
    const c = path.cellOf(u.x, u.y), ru = UNITS[u.k].r;
    for (const o of [-MW - 1, -MW, -MW + 1, -1, 0, 1, MW - 1, MW, MW + 1]) {
      const l = cells.get(c + o);
      if (!l) continue;
      for (const v of l) {
        if (v.id <= u.id) continue;
        if (u.t === v.t && (u.k === 'truck' || v.k === 'truck')) continue; // trucks pass through friends
        const dx = v.x - u.x, dy = v.y - u.y, min = ru + UNITS[v.k].r, d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        const cu = UNITS[u.k].crush && u.mv && UNITS[v.k].armor === 'inf', cv = UNITS[v.k].crush && v.mv && UNITS[u.k].armor === 'inf';
        if (u.t !== v.t && (cu || cv)) { crushed.push(cu ? [v, u] : [u, v]); continue; }
        const d = Math.sqrt(d2) || 0.01, nx = d2 ? dx / d : 1, ny = d2 ? dy / d : 0;
        const push = Math.min(min - d, 70 * dt);
        const wu = u.mv === v.mv ? 0.5 : u.mv ? 0.3 : 0.7;
        slide(u, -nx * push * wu, -ny * push * wu);
        slide(v, nx * push * (1 - wu), ny * push * (1 - wu));
      }
    }
  }
  for (const [v, by] of crushed) if (index.get(v.id)) hurt(state, v, 999, by.t, by.id);
}
const isBlocked = (x, y) => block[path.cellOf(x, y)] !== 0;
function slide(u, dx, dy) {
  const r = UNITS[u.k].armor === 'inf' ? 3 : 7;
  if (isBlocked(u.x, u.y)) { // something was built on top of us
    const i = path.nearestFree(u.x, u.y);
    if (i < 0) return;
    const ax = (i % MW) * T + 12 - u.x, ay = ((i / MW) | 0) * T + 12 - u.y, l = Math.hypot(ax, ay) || 1;
    u.x += (ax / l) * Math.min(l, 2.4); u.y += (ay / l) * Math.min(l, 2.4);
    return;
  }
  if (dx) {
    const x = u.x + dx, e = x + Math.sign(dx) * r;
    if (!isBlocked(e, u.y - r * 0.7) && !isBlocked(e, u.y + r * 0.7)) u.x = x;
    else if (!isBlocked(e, u.y)) { u.x = x; u.y += isBlocked(e, u.y - r * 0.7) ? 0.6 : -0.6; }
  }
  if (dy) {
    const y = u.y + dy, e = y + Math.sign(dy) * r;
    if (!isBlocked(u.x - r * 0.7, e) && !isBlocked(u.x + r * 0.7, e)) u.y = y;
    else if (!isBlocked(u.x, e)) { u.y = y; u.x += isBlocked(u.x - r * 0.7, e) ? 0.6 : -0.6; }
  }
  u.x = Math.max(T + r, Math.min(WORLD_W - T - r, u.x));
  u.y = Math.max(T + r, Math.min(WORLD_H - T - r, u.y));
}

// ============================================================================
// FOG
// ============================================================================
function updateSight(state) {
  for (const s of sight) for (let i = 0; i < N; i++) if (s[i] === 2) s[i] = 1;
  const reveal = (s, x, y, r) => {
    const cx = Math.floor(x / T), cy = Math.floor(y / T), r2 = (r + 0.4) * (r + 0.4);
    for (let j = Math.max(0, cy - r); j <= Math.min(MH - 1, cy + r); j++) {
      for (let i = Math.max(0, cx - r); i <= Math.min(MW - 1, cx + r); i++) if ((i - cx) ** 2 + (j - cy) ** 2 <= r2) s[j * MW + i] = 2;
    }
  };
  for (const u of state.units) reveal(sight[u.t], u.x, u.y, UNITS[u.k].sight);
  for (const b of state.blds) reveal(sight[b.t], midX(b), midY(b), b.p < 1 ? 3 : BLDS[b.k].sight);
  for (const b of state.blds) {
    const o = 1 - b.t, d = BLDS[b.k];
    if (b.seen[o]) continue;
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (sight[o][(b.cy + y) * MW + b.cx + x] === 2) b.seen[o] = true;
  }
  // three tiles per character keeps the whole map at 2 KB
  state.teams.forEach((tm, t) => {
    const s = sight[t];
    let out = '';
    for (let i = 0; i < N; i += 3) out += String.fromCharCode(48 + s[i] + s[i + 1] * 4 + s[i + 2] * 16);
    tm.fog = out;
  });
}

// ============================================================================
// ONE FRAME
// ============================================================================
export function stepWorld(state, dt) {
  cams = state.players;
  path.beginTick();
  updateBases(state, dt);
  for (const u of [...state.units]) if (index.has(u.id)) updateUnit(state, u, dt);
  updateShots(state, dt);
  moveAll(state, dt);
  sightT -= dt;
  if (sightT <= 0) { sightT = 0.2; tally(state); updateSight(state); }
  let heat = 0;
  for (const u of state.units) if (u.fire > 0) heat++;
  for (const b of state.blds) if (b.fire > 0) heat++;
  music.heat = Math.max(music.heat * (1 - dt * 0.12), Math.min(1, heat / 5));
}
