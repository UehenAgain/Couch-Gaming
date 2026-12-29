// games/goldFront/commands.js — Turning a controller (or half a keyboard) into a general (Host only).
//   Left stick   cursor          Right stick  camera          A  select / hold to paint
//   X  order (twice to charge)   RT  charge    B  clear        Y  build wheel
//   D-pad  squads (hold to save) LB  home      RB all fighters LT quick menu (everything the keyboard lacks)

import { T, UNITS, BLDS, TABS } from './data.js';
import { WORLD_W, WORLD_H, GOLD, HQ_SPOTS, goldAt } from './map.js';
import * as sim from './sim.js';
import { cellOf } from './path.js';
import { sfx } from './audio.js';

export const DIRS = ['up', 'right', 'down', 'left'];

export function makeCommander(slot, team, mate, vw, vh) {
  const h = HQ_SPOTS[team], x = (h.cx + 1.5) * T, y = (h.cy + 1.5) * T;
  return {
    slot, team, mate, x, y: y + 60, camx: x, camy: y, vw, vh, sel: [], bld: 0, hover: 0, snap: 0,
    aDown: 0, aMoved: 0, paint: 0, tapId: 0, tapT: -9, xT: -9, xx: 0, xy: 0, rtWas: false,
    wheel: null, site: null, squads: [[], [], [], []], dHold: 0, dDir: -1, dT: -9, dLast: -1, quick: false, idle: 0, mark: null, tint: slot,
  };
}

const alive = (p) => p.sel.map(sim.get).filter((u) => u && !sim.isBld(u) && u.t === p.team);
const inView = (p, x, y) => Math.abs(x - p.camx) < p.vw && Math.abs(y - p.camy) < p.vh;
const fighter = (u) => !!UNITS[u.k].gun;

function look(p, x, y) {
  p.camx = Math.max(p.vw, Math.min(WORLD_W - p.vw, x));
  p.camy = Math.max(p.vh, Math.min(WORLD_H - p.vh, y));
}
function jump(p, x, y) { look(p, x, y); p.x = x; p.y = y; p.snap = 0; p.hover = 0; }

function pickUnder(state, p) {
  let best = 0, bd = 20;
  for (const u of state.units) {
    if (u.t !== p.team && !sim.sees(p.team, u.x, u.y)) continue;
    const d = Math.hypot(u.x - p.x, u.y - 5 - p.y) - (UNITS[u.k].r - 5) * 0.6;
    if (d < bd) { bd = d; best = u.id; }
  }
  if (best) return best;
  for (const b of state.blds) {
    if (b.t !== p.team && !b.seen[p.team]) continue;
    const d = BLDS[b.k];
    if (p.x >= b.cx * T - 2 && p.x <= (b.cx + d.w) * T + 2 && p.y >= b.cy * T - (d.w > 1 ? 14 : 6) && p.y <= (b.cy + d.h) * T + 2) return b.id;
  }
  return 0;
}

function select(p, units, quiet) {
  p.sel = units.map((u) => u.id);
  p.bld = 0;
  if (units.length && !quiet) sfx.pick(UNITS[units[0].k].armor === 'inf' ? 'inf' : 'veh');
}
function army(state, p, everywhere) {
  const l = state.units.filter((u) => u.t === p.team && fighter(u) && (everywhere || inView(p, u.x, u.y)));
  select(p, l);
  return l.length;
}
function nextTruck(state, p) {
  const l = state.units.filter((u) => u.t === p.team && u.k === 'truck');
  if (!l.length) { sfx.no(); return; }
  // trucks standing about come first
  l.sort((a, b) => (sim.brain(a.id).o === 'mine') - (sim.brain(b.id).o === 'mine') || a.id - b.id);
  const u = l[p.idle++ % l.length];
  select(p, [u]);
  jump(p, u.x, u.y);
}

function command(state, p, charge) {
  const units = alive(p), e = sim.get(p.hover);
  const mark = (k) => { p.mark = { x: Math.round(p.x), y: Math.round(p.y), k, t: state.time }; };
  if (!units.length) {
    const b = sim.get(p.bld);
    if (b && b.t === p.team && (b.k === 'barracks' || b.k === 'factory')) {
      b.rx = Math.round(p.x); b.ry = Math.round(p.y);
      (state.teams[p.team].main ||= [0, 0])[b.k === 'factory' ? 1 : 0] = b.id;
      mark('rally'); sfx.go();
    } else sfx.no();
    return;
  }
  const trucks = units.filter((u) => u.k === 'truck'), engs = units.filter((u) => u.k === 'engineer'), guns = units.filter(fighter);
  if (e && e.t !== p.team) {
    if (guns.length || engs.length) {
      sim.attack(state, guns, e);
      if (engs.length) { if (sim.isBld(e) && e.k !== 'wall') sim.enter(state, engs, e); else if (!guns.length) sfx.no(); }
      mark('attack'); sfx.strike();
    } else sfx.no();
    return;
  }
  const g = goldAt[cellOf(p.x, p.y)];
  let rest = units;
  if (e && sim.isBld(e) && e.t === p.team) {
    if (trucks.length && (e.k === 'refinery' || e.k === 'hq')) { sim.goHome(state, trucks, e.id); rest = rest.filter((u) => u.k !== 'truck'); mark('gold'); }
    if (engs.length && e.hp < BLDS[e.k].hp && e.k !== 'wall') { sim.enter(state, engs, e); rest = rest.filter((u) => u.k !== 'engineer'); mark('fix'); }
  } else if (trucks.length) {
    // anywhere on or beside gold counts
    let f = g >= 0 && state.gold[g] > 0 ? GOLD[g].f : -1;
    if (f < 0) {
      let bd = 60;
      GOLD.forEach((q, i) => { if (state.gold[i] <= 0) return; const d = Math.hypot(q.x * T + 12 - p.x, q.y * T + 12 - p.y); if (d < bd) { bd = d; f = q.f; } });
    }
    if (f >= 0) { sim.mine(state, trucks, f); rest = rest.filter((u) => u.k !== 'truck'); mark('gold'); }
  }
  if (rest.length) {
    const go = charge ? rest.filter(fighter) : [];
    if (go.length) sim.order(state, go, p.x, p.y, 'amove');
    const walk = rest.filter((u) => !go.includes(u));
    if (walk.length) sim.order(state, walk, p.x, p.y, 'move');
    mark(go.length ? 'charge' : 'move');
  }
  if (charge) sfx.charge(); else sfx.go();
}

// ============================================================================
// SQUADS AND QUICK MENU
// ============================================================================
function squadInput(state, p, dir, dt) {
  if (dir >= 0) {
    if (p.dDir !== dir) { p.dDir = dir; p.dHold = 0; }
    p.dHold += dt;
    if (p.dHold > 0.45 && p.dHold < 90) {
      p.dHold = 99;
      const u = alive(p);
      if (!u.length) { sfx.no(); return; }
      p.squads[dir] = u.map((q) => q.id);
      sim.say(state, p.team, `SQUAD ${dir + 1} SAVED (${u.length})`);
      sfx.save();
    }
  } else if (p.dDir >= 0) {
    const d = p.dDir;
    if (p.dHold < 0.45) {
      const l = p.squads[d].map(sim.get).filter(Boolean);
      if (l.length) {
        select(p, l);
        if (p.dLast === d && state.time - p.dT < 0.5) jump(p, l.reduce((a, u) => a + u.x, 0) / l.length, l.reduce((a, u) => a + u.y, 0) / l.length);
      } else sfx.no();
      p.dLast = d; p.dT = state.time;
    }
    p.dDir = -1;
  }
}
function goHQ(p) { const h = HQ_SPOTS[p.team]; jump(p, (h.cx + 1.5) * T, (h.cy + 2.5) * T); sfx.tick(); }

// ============================================================================
// BUILD WHEEL AND PLACEMENT
// ============================================================================
function wheel(state, p, sx, sy, just, both) {
  const w = p.wheel, items = TABS[w.tab].items;
  if (Math.hypot(sx, sy) > 0.5) {
    // nearest slot that has something in it
    const a = Math.atan2(sx, -sy);
    let best = w.i, bd = 9;
    items.forEach((it, i) => {
      if (!it) return;
      let d = Math.abs(a - (i * Math.PI) / 4) % (Math.PI * 2);
      if (d > Math.PI) d = Math.PI * 2 - d;
      if (d < bd) { bd = d; best = i; }
    });
    if (best !== w.i) { w.i = best; sfx.tick(); }
  }
  const turn = (d) => { w.tab = (w.tab + d + 3) % 3; w.i = 0; sfx.tick(); };
  // One keyboard key presses Y and RB together, and another presses B and LB
  if (just('rb')) { turn(1); return; }
  if (just('lb') && !both.b) { turn(-1); return; }
  if (just('b') || just('y')) { p.wheel = null; sfx.wheel(false); return; }
  const k = items[w.i];
  if (just('a')) {
    if (k === 'sell') { p.site = { k: 'sell', cx: 0, cy: 0, cells: '', ok: false }; p.wheel = null; sfx.wheel(false); return; }
    if (BLDS[k]) {
      const miss = sim.lockedBy(state, p.team, k);
      if (miss) { sim.say(state, p.team, `NEEDS A ${BLDS[miss].name}`, 1); sfx.no(); return; }
      if (state.teams[p.team].cash < BLDS[k].cost) { sim.say(state, p.team, 'NOT ENOUGH GOLD', 1); sfx.no(); return; }
      p.site = { k, cx: 0, cy: 0, cells: '', ok: false };
      p.wheel = null;
      sfx.wheel(false);
    } else if (sim.buyUnit(state, p.team, k)) sfx.buy(); else sfx.no();
  } else if (just('x') && UNITS[k]) {
    if (sim.cancelUnit(state, p.team, k)) { sim.say(state, p.team, `${UNITS[k].name} CANCELLED`); sfx.back(); } else sfx.no();
  }
}
function siting(state, p, just, pad, api) {
  const s = p.site;
  if (just('b')) { p.site = null; sfx.back(); return; }
  if (s.k === 'sell') {
    const b = sim.get(p.hover);
    s.ok = !!(b && sim.isBld(b) && b.t === p.team && b.k !== 'hq');
    if (just('a')) { if (s.ok && sim.sellBuilding(state, b)) sfx.sell(); else sfx.no(); }
    return;
  }
  const d = BLDS[s.k];
  s.cx = Math.round(p.x / T - d.w / 2); s.cy = Math.round(p.y / T - d.h / 2);
  const c = sim.checkSite(state, p.team, s.k, s.cx, s.cy);
  s.cells = c.cells; s.ok = c.ok;
  if (just('a') || (s.k === 'wall' && pad.a && c.ok && state.teams[p.team].cash >= d.cost)) {
    if (sim.placeBuilding(state, p.team, s.k, s.cx, s.cy)) {
      sfx.place();
      api.rumble(p.slot, 70, 0.2, 0.4);
      if (s.k !== 'wall') p.site = null;
    } else sfx.no();
  }
}

// ============================================================================
// ONE PLAYER, ONE FRAME
// ============================================================================
export function steer(state, p, pad, dt, api) {
  const just = (b) => api.justPressed(p.slot, b);
  const both = { b: pad.b && pad.lb, y: pad.y && pad.rb }; // the shared keyboard keys
  p.sel = p.sel.filter((id) => sim.get(id));
  for (let i = 0; i < 4; i++) if (p.squads[i].length) p.squads[i] = p.squads[i].filter((id) => sim.get(id));
  if (p.bld && sim.get(p.bld)?.t !== p.team) p.bld = 0;

  // The keyboard reports its direction keys as stick and D-pad at once; a real D-pad leaves the stick alone
  const mag = Math.hypot(pad.lx, pad.ly);
  const dpad = pad.up ? 0 : pad.right ? 1 : pad.down ? 2 : pad.left ? 3 : -1;
  const keys = mag > 0.98 && dpad >= 0;
  const sdir = mag > 0.6 ? (Math.abs(pad.lx) > Math.abs(pad.ly) ? (pad.lx > 0 ? 1 : 3) : pad.ly > 0 ? 2 : 0) : -1;
  let sx = pad.lx, sy = pad.ly;

  if (p.wheel) {
    if (!keys && dpad >= 0) { sx = (pad.right ? 1 : 0) - (pad.left ? 1 : 0); sy = (pad.down ? 1 : 0) - (pad.up ? 1 : 0); }
    wheel(state, p, sx, sy, just, both);
    look(p, p.camx + pad.rx * 620 * dt, p.camy + pad.ry * 620 * dt);
    p.aDown = 0; p.paint = 0; p.quick = false; p.dDir = -1;
    p.x = Math.max(p.camx - p.vw, Math.min(p.camx + p.vw, p.x)); p.y = Math.max(p.camy - p.vh, Math.min(p.camy + p.vh, p.y));
    return;
  }

  // Quick menu on LT: works the same on a controller and on the keyboard
  p.quick = pad.lt > 0.4;
  if (p.quick) {
    squadInput(state, p, keys || dpad < 0 ? sdir : dpad, dt);
    if (just('a')) { if (!army(state, p, true)) sfx.no(); }
    else if (just('b')) goHQ(p);
    else if (just('x')) nextTruck(state, p);
    else if (just('y')) { const a = state.teams[p.team].alert; if (a) { jump(p, a.x, a.y); sfx.tick(); } else sfx.no(); }
    sx = sy = 0;
    p.aDown = 0; p.paint = 0;
  } else squadInput(state, p, keys ? -1 : dpad, dt);

  // Camera first, and the cursor rides along
  const cx0 = p.camx, cy0 = p.camy;
  look(p, p.camx + pad.rx * 620 * dt, p.camy + pad.ry * 620 * dt);
  p.x += p.camx - cx0; p.y += p.camy - cy0;

  // Cursor: quick across open ground, sticky near anything you might want
  const m = Math.hypot(sx, sy);
  const near = p.hover && !p.site && !pad.a; // a held A stays put, ready to paint
  if (m > 0.05) {
    const v = 90 + 430 * m * m;
    const slow = near && m < 0.85 ? 0.55 : 1;
    p.x += (sx / m) * v * m * slow * dt; p.y += (sy / m) * v * m * slow * dt;
    p.snap = 0;
  } else if (near) {
    const e = sim.get(p.hover);
    if (e && !sim.isBld(e)) { // settle onto the unit and follow it
      if (!p.snap) p.snap = e.id;
      if (p.snap === e.id) { const k = Math.min(1, dt * 14); p.x += (e.x - p.x) * k; p.y += (e.y - 5 - p.y) * k; }
    }
  }
  p.x = Math.max(6, Math.min(WORLD_W - 6, p.x)); p.y = Math.max(6, Math.min(WORLD_H - 6, p.y));
  // Pushing the cursor into the edge scrolls the map
  const mx = p.vw - 14, my = p.vh - 14;
  if (m <= 0.05 && p.snap && (Math.abs(p.x - p.camx) > mx || Math.abs(p.y - p.camy) > my)) { p.snap = 0; p.hover = 0; } // let it drive off rather than drag the view along
  else look(p, p.x > p.camx + mx ? p.x - mx : p.x < p.camx - mx ? p.x + mx : p.camx, p.y > p.camy + my ? p.y - my : p.y < p.camy - my ? p.y + my : p.camy);
  p.x = Math.max(p.camx - p.vw + 4, Math.min(p.camx + p.vw - 4, p.x)); p.y = Math.max(p.camy - p.vh + 4, Math.min(p.camy + p.vh - 4, p.y));

  const locked = p.snap && m <= 0.05 && sim.get(p.snap);
  p.hover = locked && (locked.t === p.team || sim.sees(p.team, locked.x, locked.y)) ? p.snap : pickUnder(state, p);
  if (p.quick) return;

  if (just('y') && !p.site) { p.wheel = { tab: 0, i: 0 }; sfx.wheel(true); return; }
  if (p.site) {
    if (just('y')) { p.site = null; p.wheel = { tab: 0, i: 0 }; sfx.wheel(true); return; }
    p.aDown = 0;
    siting(state, p, just, pad, api);
    return;
  }

  // A: tap to select, hold to paint
  if (just('a')) { p.aDown = 0.0001; p.aMoved = 0; p.paint = 0; }
  if (p.aDown && pad.a) {
    p.aDown += dt;
    p.aMoved += m * dt * 400;
    if (!p.paint && (p.aDown > 0.22 || p.aMoved > 16)) { p.paint = 14; p.sel = []; p.bld = 0; }
    if (p.paint) {
      p.paint = Math.min(62, p.paint + dt * 80);
      const had = p.sel.length;
      for (const u of state.units) {
        if (u.t === p.team && u.k !== 'truck' && !p.sel.includes(u.id) && Math.hypot(u.x - p.x, u.y - p.y) < p.paint) p.sel.push(u.id);
      }
      if (p.sel.length !== had) sfx.paint(p.sel.length);
    }
  } else if (p.aDown) {
    if (!p.paint) {
      const e = sim.get(p.hover);
      if (e && e.t === p.team) {
        if (sim.isBld(e)) { p.sel = []; p.bld = e.id; sfx.pick('bld'); } else if (p.tapId === e.id && state.time - p.tapT < 0.38) {
          select(p, state.units.filter((u) => u.t === p.team && u.k === e.k && inView(p, u.x, u.y)));
        } else select(p, [e]);
        p.tapId = e.id; p.tapT = state.time;
      }
    }
    p.aDown = 0; p.paint = 0;
  }

  if (just('b')) { p.sel = []; p.bld = 0; sfx.tick(); }
  if (just('x')) {
    const again = state.time - p.xT < 0.35 && Math.hypot(p.x - p.xx, p.y - p.xy) < 30;
    command(state, p, again);
    p.xT = again ? -9 : state.time; p.xx = p.x; p.xy = p.y;
  }
  const rt = pad.rt > 0.5 && !pad.a; // the keyboard fires RT along with A
  if (rt && !p.rtWas) command(state, p, true);
  p.rtWas = pad.rt > 0.5;
  if (just('rb') && !both.y) { const all = p.lastAll && state.time - p.lastAll < 0.4; if (!army(state, p, all)) sfx.no(); p.lastAll = state.time; }
  if (just('lb') && !both.b) goHQ(p);
}
