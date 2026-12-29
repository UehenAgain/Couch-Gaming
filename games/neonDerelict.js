// games/neonDerelict.js — NEON DERELICT: 2-4 player first-person arena shooter (WebGL2, offline).
//   neonDerelict/map.js       station layout, items, spawns, collision queries
//   neonDerelict/sim.js       movement, weapons, damage, scoring (Host only)
//   neonDerelict/renderer.js  3D views      neonDerelict/bake.js      baked lighting
//   neonDerelict/fx.js        particles     neonDerelict/models.js    marines and guns
//   neonDerelict/textures.js  surfaces      neonDerelict/hud.js       HUD, lobby, results
//   neonDerelict/audio.js     SFX + music

import { makePlayer, makeItems, spawnPlayer, stepWorld, scores, EYE } from './neonDerelict/sim.js';
import { Renderer } from './neonDerelict/renderer.js';
import { Fx } from './neonDerelict/fx.js';
import { drawHud, drawLobby, drawLoading, drawResults, LIMITS } from './neonDerelict/hud.js';
import { sfx, music } from './neonDerelict/audio.js';

// ============================================================================
// SCREEN LAYOUT — which players appear on which monitor, and where
// ============================================================================
const FULL = [{ x: 0, y: 0, w: 1, h: 1 }];
const HALVES = [{ x: 0, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0, w: 0.5, h: 1 }];
const QUADS = [{ x: 0, y: 0, w: 0.5, h: 0.5 }, { x: 0.5, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0.5, w: 0.5, h: 0.5 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }];
const THREE = [QUADS[0], QUADS[1], { x: 0, y: 0.5, w: 1, h: 0.5 }];

// `order` is a list of player keys. Two monitors: 1|1, then halves|full, then halves|halves.
function layout(order, viewPlayer) {
  const n = order.length;
  if (viewPlayer === 'single') {
    const r = n <= 1 ? FULL : n === 2 ? HALVES : n === 3 ? THREE : QUADS;
    return order.map((id, i) => ({ id, ...r[i] }));
  }
  const first = n > 2 ? 2 : 1;
  const mine = viewPlayer === 0 ? order.slice(0, first) : order.slice(first);
  const r = mine.length > 1 ? HALVES : FULL;
  return mine.map((id, i) => ({ id, ...r[i] }));
}
// Team-mates share a monitor so nobody can peek at the other side
const byScreen = (mode) => (a, b) => (mode === '2v2' ? a.team - b.team : 0) || a.slot - b.slot;
function playerOrder(state) {
  return state.players.map((p, i) => ({ i, team: p.team, slot: p.slot })).sort(byScreen(state.mode)).map((q) => q.i);
}

// ============================================================================
// MATCH FLOW (Host)
// ============================================================================
let remembered = null; // seat settings survive between matches
let rematch = null;    // set when A is pressed on the results screen
let matchCount = 0;

function newState() {
  return {
    phase: 'lobby', time: 0, clock: 0, timer: 0, fight: 0, over: 0,
    match: `${Date.now()}-${++matchCount}`,
    mode: 'ffa', limit: 15, practice: false,
    players: [], rockets: [], items: [], ev: [], evId: 0, feed: [], firstBlood: false,
    lobby: null, matchOver: false, winner: null,
  };
}
function newLobby() {
  const r = remembered;
  return {
    mode: r?.mode || 'ffa', limit: r?.limit ?? 2, note: '', go: false,
    seats: [0, 1, 2, 3].map((i) => ({ on: false, ready: false, row: 1, team: r?.seats[i].team ?? (i < 2 ? 0 : 1), sens: r?.seats[i].sens ?? 5, inv: r?.seats[i].inv ?? false, held: 0 })),
  };
}
function startMatch(state, setup) {
  state.mode = setup.mode;
  state.limit = LIMITS[setup.limit];
  state.players = [];
  setup.seats.forEach((q, i) => { if (q.on) state.players.push(makePlayer(i, q.team, q.sens, q.inv)); });
  state.practice = state.players.length < 2;
  state.items = makeItems();
  state.lobby = null;
  state.phase = 'countdown';
  state.timer = 3.6;
  state.players.forEach((_, i) => spawnPlayer(state, i, true));
}

function updateLobby(state, pads, dt, api) {
  const L = state.lobby;
  L.seats.forEach((q, i) => {
    const pad = pads[i], just = (b) => api.justPressed(i, b);
    // held-stick navigation with repeat
    const sx = pad.left ? -1 : pad.right ? 1 : Math.abs(pad.lx) > 0.55 ? Math.sign(pad.lx) : 0;
    const sy = pad.up ? -1 : pad.down ? 1 : Math.abs(pad.ly) > 0.55 ? Math.sign(pad.ly) : 0;
    let nx = 0, ny = 0;
    if (!sx && !sy) q.held = 0;
    else { if (q.held <= 0) { nx = sy ? 0 : sx; ny = sy; q.held = q.held === 0 ? 0.36 : 0.15; } q.held -= dt; if (q.held === 0) q.held = -0.001; }

    if (just('a')) {
      if (!q.on) { q.on = true; q.ready = false; q.row = 1; } else q.ready = !q.ready;
      sfx.ok();
      api.rumble(i, 90, 0.3, 0.3);
    } else if (just('b')) {
      if (q.ready) q.ready = false;
      else if (q.on) q.on = false;
      else if (!L.seats.some((o) => o.on)) { setTimeout(api.returnToHub, 0); return; } // after the Hub finishes this frame
      sfx.back();
    }
    if (!q.on) return;
    if (just('x')) { L.mode = L.mode === 'ffa' ? '2v2' : 'ffa'; L.seats.forEach((o) => { o.ready = false; }); sfx.ok(); }
    if (just('y')) { L.limit = (L.limit + 1) % LIMITS.length; sfx.ok(); }
    if (q.ready) return;
    if (ny) { q.row = (q.row + ny + 3) % 3; if (q.row === 0 && L.mode !== '2v2') q.row = ny > 0 ? 1 : 2; sfx.move(); }
    if (q.row === 0 && L.mode !== '2v2') q.row = 1;
    if (nx) {
      if (q.row === 0) q.team = 1 - q.team;
      else if (q.row === 1) q.sens = Math.max(1, Math.min(10, q.sens + nx));
      else q.inv = !q.inv;
      sfx.move();
    }
  });

  const on = L.seats.filter((q) => q.on), ready = on.length > 0 && on.every((q) => q.ready);
  const even = on.length === 4 && on.filter((q) => q.team === 0).length === 2;
  L.go = false;
  if (!on.length) L.note = 'Grab a controller and press A';
  else if (L.mode === '2v2' && on.length < 4) L.note = `2 v 2 needs four players (${on.length} joined). Press X for free for all.`;
  else if (L.mode === '2v2' && !even) L.note = 'Two players on each team, please';
  else if (!ready) L.note = on.length === 1 ? 'One player can ready up to practise alone' : 'Everyone press A when ready';
  else { L.go = true; L.note = on.length === 1 ? 'Starting practice...' : 'Starting...'; }
  if (L.go) {
    state.timer += dt;
    if (state.timer > 0.8) {
      remembered = { mode: L.mode, limit: L.limit, seats: L.seats.map((q) => ({ ...q })) };
      startMatch(state, remembered);
    }
  } else state.timer = 0;
}

function checkWin(state) {
  if (state.practice) return;
  const sc = scores(state), top = Math.max(...sc);
  music.level = top >= state.limit - 2 ? 2 : 1;
  if (top < state.limit) return;
  state.winner = sc.indexOf(top);
  state.phase = 'victory';
  state.over = 0;
  sfx.win();
}

// ============================================================================
// RENDERING (each window keeps its own renderer and particles)
// ============================================================================
let gfx = null;
const fx = new Fx();
const ease = (k) => k * k * (3 - 2 * k);

function playerCam(state, i, aspect) {
  const p = state.players[i];
  // narrow half-screens get a tighter horizontal view so height does not turn fish-eyed
  const base = 1.32 + Math.max(0, Math.min(1, (aspect - 0.85) / 0.9)) * 0.42;
  if (!p.alive) {
    // drift up and back, looking at whoever did it
    const k = ease(Math.min(1, p.wait / 0.9)), q = p.killer >= 0 && p.killer !== i ? state.players[p.killer] : null;
    const y = Math.max(p.y, -3) + 1 + k * 0.9;
    let yaw = p.yaw, pitch = p.pitch * (1 - k) - 0.25 * k;
    if (q && q.alive) {
      const want = Math.atan2(q.x - p.x, -(q.z - p.z));
      let d = want - p.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw += d * k;
      pitch = p.pitch * (1 - k) + Math.atan2(q.y + 1.2 - y, Math.hypot(q.x - p.x, q.z - p.z)) * k;
    }
    return { x: p.x, y, z: p.z, yaw, pitch, roll: 0.12 * k, fov: base, self: -1, dead: k };
  }
  const t = state.time, sh = p.shake * p.shake;
  const run = p.ground ? Math.min(1, p.speed / 8) : 0;
  const side = p.vx * Math.cos(p.yaw) + p.vz * Math.sin(p.yaw);
  const zoom = [0.8, 0.86, 0.42, 0.78][p.weapon];
  return {
    x: p.x, y: p.y + EYE + p.lift - p.land * 0.16 + Math.sin(p.walk * 2) * 0.018 * run, z: p.z,
    yaw: p.yaw + Math.sin(t * 61) * sh * 0.022,
    pitch: p.pitch + Math.sin(t * 73) * sh * 0.026 + p.recoil * p.recoil * [0.004, 0.03, 0.035, 0.03][p.weapon],
    roll: -side * 0.0022 + Math.sin(t * 47) * sh * 0.02,
    fov: base * (1 - p.zoom * (1 - zoom)), self: i,
    hurt: Math.min(1, p.hurtT * 0.9 + (p.hp <= 30 ? 0.22 + 0.1 * Math.sin(t * 6) : 0)),
  };
}
function flyCam(t) {
  const a = t * 0.11 + 0.6, r = 7.7;
  const x = Math.sin(a) * r, z = Math.cos(a) * r, y = 6 + Math.sin(t * 0.17) * 0.9;
  return { x, y, z, yaw: Math.atan2(-x, z) + 0.25 * Math.sin(t * 0.13), pitch: -0.12 + 0.12 * Math.sin(t * 0.21), roll: 0, fov: 1.6, self: -1 };
}

export const neonDerelict = {
  id: 'neon-derelict',
  title: 'NEON DERELICT',
  mode: 'VERSUS',
  styleLabel: '3D ARENA SHOOTER',
  icon: '🚀',
  accent: '#22d3ee',
  cardBg: 'linear-gradient(135deg, #0b1030 0%, #0e7490 52%, #be185d 100%)',
  tagline: 'Fast 90s-style first-person fragging on a dead station.',
  description: '2 to 4 players hunt each other through a neon-lit abandoned space station. Grab the Shredder, Rail Lance and Nova Launcher, ride the jump pads, and stay out of the reactor pit. First to the kill limit wins, free for all or 2 v 2.',
  dualPerk: 'Two players get a whole monitor each. With three or four, the monitors split left and right, and in 2 v 2 each team gets its own monitor so nobody can screen-peek.',
  controls: [
    { buttons: ['LS'], action: 'Move' },
    { buttons: ['RS'], action: 'Look' },
    { buttons: ['RT'], action: 'Fire' },
    { buttons: ['LT'], action: 'Zoom' },
    { buttons: ['A'], action: 'Jump' },
    { buttons: ['LB', 'RB'], action: 'Switch weapon' },
    { buttons: ['X'], action: 'Last weapon' },
    { buttons: ['VIEW'], action: 'Hold for scores' },
  ],

  init() {
    const state = newState();
    if (rematch) startMatch(state, rematch);
    else state.lobby = newLobby();
    rematch = null;
    return state;
  },

  update(state, pads, dt, api) {
    state.time += dt;
    state.ev = state.ev.filter((e) => state.time - e.t < 0.5);
    music.start();
    if (state.phase === 'lobby') { music.level = 0; updateLobby(state, pads, dt, api); return; }

    if (state.phase === 'countdown') {
      const before = Math.ceil(state.timer);
      state.timer -= dt;
      const now = Math.ceil(state.timer);
      if (now !== before && now >= 0 && now <= 3) sfx.count(now);
      stepWorld(state, pads, dt, api, true);
      if (state.timer <= 0) { state.phase = 'play'; state.fight = 0.9; music.level = 1; state.players.forEach((p) => { p.prot = 1; }); }
    } else if (state.phase === 'play') {
      state.clock += dt;
      state.fight = Math.max(0, state.fight - dt);
      stepWorld(state, pads, dt, api, false);
      checkWin(state);
    } else {
      // slow-motion finish, then results. A and B are ignored for a moment so nobody skips it mid-jump.
      state.over += dt;
      music.level = 0;
      if (state.over < 1.4) stepWorld(state, pads, dt * 0.25, api, true);
      if (state.over > 2.8) state.matchOver = true;
      if (state.matchOver && [0, 1, 2, 3, 4].some((i) => api.justPressed(i, 'a'))) rematch = remembered;
    }
  },

  render(ctx, w, h, state, viewPlayer, isDual) {
    if (!gfx || gfx.lost) gfx = new Renderer();
    if (!gfx.warm()) { drawLoading(ctx, w, h, gfx.progress, gfx.failed); return; }
    const px = ctx.canvas.width, py = ctx.canvas.height;
    fx.update(state);
    gfx.begin(px, py);

    const stamp = () => {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(gfx.canvas, 0, 0, gfx.canvas.width, gfx.canvas.height, 0, 0, w, h);
      ctx.restore();
    };

    if (state.phase === 'lobby') {
      gfx.view(state, fx, FULL[0], flyCam(state.time + (viewPlayer === 1 ? 26 : 0)));
      stamp();
      drawLobby(ctx, state, w, h, (seat) => {
        const L = state.lobby;
        const order = L.seats.map((q, slot) => ({ ...q, slot })).filter((q) => q.on).sort(byScreen(L.mode)).map((q) => q.slot);
        for (const v of isDual ? [0, 1] : ['single']) {
          const cell = layout(order, v).find((c) => c.id === seat);
          if (!cell) continue;
          const side = cell.w === 1 && cell.h === 1 ? 'FULL SCREEN' : `${cell.h < 1 ? (cell.y ? 'BOTTOM' : 'TOP') : ''} ${cell.w < 1 ? (cell.x ? 'RIGHT' : 'LEFT') : ''}`.trim();
          return isDual ? `MONITOR ${v + 1}  ·  ${side}` : side;
        }
        return '';
      });
      return;
    }

    const cells = layout(playerOrder(state), viewPlayer);
    if (!cells.length) { // practising alone: the second monitor becomes a station camera
      gfx.view(state, fx, FULL[0], flyCam(state.time));
      stamp();
      return;
    }
    const huds = [];
    for (const c of cells) {
      gfx.view(state, fx, c, playerCam(state, c.id, (c.w * w) / (c.h * h)));
      const VP = gfx.VP, g = gfx;
      huds.push({ c, project: (x, y, z) => { g.VP = VP; return g.project(x, y, z); } });
    }
    stamp();
    for (const { c, project } of huds) {
      if (state.phase === 'victory' && state.over > 0.9) break; // the results take over
      const cw = c.w * w, ch = c.h * h;
      ctx.save();
      ctx.beginPath(); ctx.rect(c.x * w, c.y * h, cw, ch); ctx.clip();
      ctx.translate(c.x * w, c.y * h);
      drawHud(ctx, state, c.id, cw, ch, project);
      ctx.restore();
    }
    ctx.fillStyle = '#04050c';
    if (cells.some((c) => c.x > 0)) ctx.fillRect(w / 2 - 2, 0, 4, cells.some((c) => c.w === 1) ? h / 2 : h);
    if (cells.some((c) => c.y > 0)) ctx.fillRect(0, h / 2 - 2, w, 4);
    if (state.phase === 'victory') drawResults(ctx, state, w, h);
  },

  onPause(paused) {
    if (paused) music.stop();
    else music.start();
  },
  cleanup() { music.stop(); },
};
