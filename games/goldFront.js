// games/goldFront.js — GOLD FRONT: 1v1 / 2v2 desert gold-rush strategy, one monitor per army.
//   goldFront/data.js    units, buildings, tech      goldFront/map.js      the battlefield
//   goldFront/path.js    routes                      goldFront/sim.js      economy, combat, fog (Host only)
//   goldFront/commands.js controller and keyboard    goldFront/audio.js    SFX + music
//   goldFront/voxel.js   sprite pre-renderer         goldFront/models.js   buildings, vehicles, soldiers
//   goldFront/terrain.js desert painter              goldFront/render.js   battlefield view
//   goldFront/hud.js     panels, build wheel, lobby, results

import { T, START_CASH } from './goldFront/data.js';
import { startWorld, stepWorld } from './goldFront/sim.js';
import { makeCommander, steer } from './goldFront/commands.js';
import { Ground } from './goldFront/terrain.js';
import { drawWorld, frame } from './goldFront/render.js';
import { drawHud, drawHints, drawLobby, drawLoading, drawResults, drawCentre, drawBoard } from './goldFront/hud.js';
import { sfx, music } from './goldFront/audio.js';

const BAR = 34; // hint bar height

// ============================================================================
// SCREEN LAYOUT — armies never share a monitor unless there is only one
// ============================================================================
// Returns [{ p, x, y, w, h }] as fractions of the window
function layout(players, view) {
  const sides = [0, 1].map((t) => players.filter((p) => p.team === t));
  if (view !== 'single') return sides[view].map((p, i, l) => ({ p, x: i / l.length, y: 0, w: 1 / l.length, h: 1 }));
  if (!sides[0].length || !sides[1].length) return players.map((p, i) => ({ p, x: i / players.length, y: 0, w: 1 / players.length, h: 1 }));
  return sides.flatMap((l, t) => l.map((p, i) => ({ p, x: t / 2, y: i / l.length, w: 0.5, h: 1 / l.length })));
}
// How much battlefield each commander is guaranteed to see, in tiles either side of centre
function fitViews(state, dual) {
  for (const v of dual ? [0, 1] : ['single']) for (const c of layout(state.players, v)) { c.p.vw = (c.w < 1 ? 10 : 19) * T; c.p.vh = (c.h < 1 ? 5.2 : 9) * T; }
}

// ============================================================================
// MATCH FLOW (Host)
// ============================================================================
let remembered = null; // seats survive between matches
let rematch = false;
let matchCount = 0;

function newState() {
  return {
    phase: 'lobby', time: 0, clock: 0, timer: 0, over: 0, match: `${Date.now()}-${++matchCount}`,
    players: [], units: [], blds: [], shots: [], gold: [], teams: [], ev: [], evId: 0, lobby: null, practice: false, matchOver: false, winner: null,
  };
}
function begin(state, setup) {
  state.lobby = null;
  setup.seats.forEach((q, slot) => {
    if (!q.on) return;
    state.players.push(makeCommander(slot, q.team, state.players.filter((p) => p.team === q.team).length, 19 * T, 9 * T));
  });
  state.practice = new Set(state.players.map((p) => p.team)).size < 2;
  startWorld(state, START_CASH[setup.cash]);
  state.phase = 'countdown';
  state.timer = 3.4;
  music.lobby = false;
}
function updateLobby(state, pads, dt, api) {
  const L = state.lobby;
  for (let i = 0; i < 4; i++) {
    const q = L.seats[i], pad = pads[i], just = (b) => api.justPressed(i, b);
    const sx = pad.left ? -1 : pad.right ? 1 : Math.abs(pad.lx) > 0.55 ? Math.sign(pad.lx) : 0;
    if (just('a')) {
      if (!q.on) q.on = true; else q.ready = !q.ready;
      sfx.ok(); api.rumble(i, 90, 0.3, 0.3);
    } else if (just('b')) {
      if (q.ready) q.ready = false; else if (q.on) q.on = false;
      else if (!L.seats.some((o) => o.on)) { setTimeout(api.returnToHub, 0); return; } // once the Hub finishes this frame
      sfx.back();
    }
    if (q.on && !q.ready && sx && sx !== q.held) { const t = sx > 0 ? 1 : 0; if (t !== q.team) { q.team = t; sfx.move(); } }
    q.held = sx;
    if (q.on && just('y')) { L.cash = (L.cash + 1) % START_CASH.length; sfx.move(); }
  }
  const on = L.seats.filter((q) => q.on), n = [0, 1].map((t) => on.filter((q) => q.team === t).length), ready = on.length > 0 && on.every((q) => q.ready);
  L.go = false;
  if (!on.length) L.note = 'GRAB A CONTROLLER AND PRESS A';
  else if (n[0] > 2 || n[1] > 2) L.note = 'TWO PLAYERS PER SIDE AT MOST';
  else if (on.length > 1 && (!n[0] || !n[1])) L.note = 'SOMEBODY HAS TO BE THE ENEMY';
  else if (!ready) L.note = on.length === 1 ? 'READY UP ALONE TO PRACTISE, OR WAIT FOR A FRIEND' : `${n[0]} VS ${n[1]}. EVERYONE PRESS A WHEN READY`;
  else { L.go = true; L.note = on.length === 1 ? 'STARTING PRACTICE' : `${n[0]} VS ${n[1]}. TO WAR!`; }
  state.timer = L.go ? state.timer + dt : 0;
  if (state.timer > 0.8) { remembered = { cash: L.cash, seats: L.seats.map((q) => ({ on: q.on, team: q.team })) }; begin(state, remembered); }
}

let ground = null;

export const goldFront = {
  id: 'gold-front',
  title: 'GOLD FRONT',
  mode: 'VERSUS',
  styleLabel: '90S STRATEGY',
  icon: '🪙',
  accent: '#f5b82e',
  cardBg: 'linear-gradient(135deg, #3b0f14 0%, #a3441c 50%, #f5b82e 100%)',
  tagline: 'Dig gold, build an army, flatten the other base.',
  description: 'A desert gold-rush war for 2 to 4 players. Send trucks out for gold, spend it on buildings, soldiers and tanks, then scout, raid and attack through the dark. Destroy the enemy headquarters to win, 1 v 1 or 2 v 2.',
  dualPerk: 'Each army gets its own monitor, so your base, your plans and the unexplored map stay secret. In 2 v 2, partners split a monitor and share one base and one pile of gold.',
  controls: [
    { buttons: ['LS', 'RS'], action: 'Cursor · Camera' },
    { buttons: ['A'], action: 'Select (hold to paint a group)' },
    { buttons: ['X'], action: 'Move / attack / dig (twice to charge)' },
    { buttons: ['Y'], action: 'Build wheel (LB / RB to change page)' },
    { buttons: ['RT'], action: 'Charge: move and fight on the way' },
    { buttons: ['RB', 'LB'], action: 'Pick your army · Jump to base' },
    { buttons: ['LT'], action: 'Quick menu: squads, trucks, alarms' },
    { buttons: ['B'], action: 'Clear / cancel (D-pad: squads, hold to save)' },
  ],

  init() {
    const state = newState();
    if (rematch && remembered) begin(state, remembered);
    else {
      state.lobby = { cash: remembered?.cash ?? 0, note: '', go: false, seats: [0, 1, 2, 3].map((i) => ({ on: false, ready: false, held: 0, team: remembered?.seats[i].team ?? i % 2 })) };
      music.lobby = true;
    }
    rematch = false;
    return state;
  },

  update(state, pads, dt, api) {
    state.time += dt;
    state.ev = state.ev.filter((e) => state.time - e.t < 0.25);
    music.start();
    if (state.phase === 'lobby') { updateLobby(state, pads, dt, api); return; }
    fitViews(state, api.dualMonitor);
    if (state.phase === 'countdown') {
      const was = Math.ceil(state.timer);
      state.timer -= dt;
      const now = Math.ceil(state.timer);
      if (now !== was && now >= 0 && now <= 3) sfx.count(now);
      if (state.timer <= 0) state.phase = 'play';
    } else if (state.phase === 'play') {
      state.clock += dt;
      for (const p of state.players) steer(state, p, pads[p.slot], dt, api);
      stepWorld(state, dt);
      if (state.fallen !== undefined) {
        state.phase = 'over';
        state.winner = 1 - state.fallen;
        for (const p of state.players) { p.wheel = null; p.site = null; p.quick = false; p.paint = 0; api.rumble(p.slot, 700, 0.8, 1); }
        sfx.win();
      }
    } else {
      // everyone watches the headquarters come down, then the results
      state.over += dt;
      music.heat = 0;
      const k = Math.min(1, dt * 3);
      for (const p of state.players) { p.camx += (state.fallX - p.camx) * k; p.camy += (state.fallY - p.camy) * k; }
      if (state.over < 2.6) stepWorld(state, dt * 0.35);
      if (state.over > 3.4) state.matchOver = true;
      if (state.matchOver && pads.some((_, i) => api.justPressed(i, 'a'))) rematch = true;
    }
  },

  render(ctx, w, h, state, viewPlayer, isDual) {
    const dpr = ctx.canvas.width / w;
    ground ||= new Ground();
    if (!ground.warm()) { drawLoading(ctx, w, h, ground.progress); return; }
    if (state.phase === 'lobby') { drawLobby(ctx, state, w, h, dpr, ground); return; }
    frame(state);
    const cells = layout(state.players, viewPlayer), all = state.phase === 'over';
    if (!cells.length) drawBoard(ctx, state, w, h, dpr, ground); // practising alone with a spare monitor
    for (const c of cells) {
      const cw = Math.floor(c.w * w), ch = Math.floor(c.h * h);
      ctx.save();
      ctx.translate(Math.round(c.x * w), Math.round(c.y * h));
      ctx.beginPath(); ctx.rect(0, 0, cw, ch); ctx.clip();
      const view = drawWorld(ctx, state, c.p, { key: c.p.slot, w: cw, h: ch - BAR }, ground, dpr, all);
      if (state.phase === 'countdown') drawCentre(ctx, cw, ch, dpr, state.timer > 0.4 ? Math.max(1, Math.ceil(state.timer - 0.4)) : 'GO!', 'DESTROY THE ENEMY HEADQUARTERS');
      if (!all) { drawHud(ctx, state, c.p, cw, ch - BAR, dpr, h, ground, view, isDual); drawHints(ctx, state, c.p, cw, ch); }
      ctx.restore();
    }
    ctx.fillStyle = '#170b0d';
    if (cells.some((c) => c.x > 0)) ctx.fillRect(w / 2 - 2, 0, 4, h);
    for (const c of cells) if (c.y > 0) ctx.fillRect(c.x * w, h / 2 - 2, c.w * w, 4);
    if (all && state.over > 2.2) drawResults(ctx, state, w, h, dpr);
  },

  onPause(paused) { if (paused) music.stop(); else music.start(); },
  cleanup() { music.reset(); },
};
