// games/goldFront/hud.js — Pixel lettering, command panels, the build wheel, lobby and results.

import { T, UNITS, BLDS, TABS, TEAMS, UNIT_CAP, START_CASH } from './data.js';
import { MW, MH, GOLD } from './map.js';
import { makeCanvas } from './voxel.js';
import { icon } from './models.js';
import { fogOf, TINTS, useText } from './render.js';
import { drawXboxHintBar, drawScreenBadge } from '../../core/ui.js';

const R = Math.round;

// ============================================================================
// 5x7 LETTERS — one byte per column, lowest bit at the top, from space to Z
// ============================================================================
const FONT = ('0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649562050 0000070000 001C224100 0041221C00 2A1C7F1C2A 08083E0808 0050300000 0808080808 0060600000 2010080402 '
  + '3E5149453E 00427F4000 4261514946 2141454B31 1814127F10 2745454539 3C4A494930 0171090503 3649494936 064949291E 0036360000 0056360000 0814224100 1414141414 0041221408 0201510906 324979413E '
  + '7E1111117E 7F49494936 3E41414122 7F4141221C 7F49494941 7F09090901 3E4149497A 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F020C027F 7F0408107F 3E4141413E 7F09090906 3E4151215E 7F09192946 4649494931 01017F0101 3F4040403F 1F2040201F 3F4038403F 6314081463 0708700807 6151494543').split(' ');
const GLYPHS = FONT.map((s) => {
  let c = [0, 2, 4, 6, 8].map((i) => parseInt(s.slice(i, i + 2), 16));
  if (c.some(Boolean)) { while (!c[0]) c.shift(); while (!c[c.length - 1]) c.pop(); } else c = [0, 0, 0];
  return c;
});
const sheets = new Map();
function sheet(col) {
  let s = sheets.get(col);
  if (s) return s;
  s = makeCanvas(GLYPHS.length * 6, 7);
  const g = s.getContext('2d');
  g.fillStyle = col;
  GLYPHS.forEach((c, i) => c.forEach((bits, x) => { for (let y = 0; y < 7; y++) if (bits & (1 << y)) g.fillRect(i * 6 + x, y, 1, 1); }));
  sheets.set(col, s);
  return s;
}
const code = (ch) => { const i = ch.charCodeAt(0) - 32; return i >= 0 && i < GLYPHS.length ? i : 31; };
export function textWidth(s, z = 1) { let w = 0; for (const ch of String(s)) w += GLYPHS[code(ch)].length + 1; return (w - 1) * z; }
export function text(g, s, x, y, col = '#fff', z = 1, align = 'left', shade = true) {
  s = String(s).toUpperCase();
  const w = textWidth(s, z);
  let x0 = align === 'center' ? R(x - w / 2) : align === 'right' ? x - w : x;
  const a = sheet(col), b = shade ? sheet('#1a0b10') : null;
  for (const ch of s) {
    const i = code(ch), n = GLYPHS[i].length;
    if (i) { if (b) g.drawImage(b, i * 6, 0, n, 7, x0 + z, y + z, n * z, 7 * z); g.drawImage(a, i * 6, 0, n, 7, x0, y, n * z, 7 * z); }
    x0 += (n + 1) * z;
  }
  return w;
}
useText(text);

function panel(g, x, y, w, h, hot) { // riveted iron on old timber
  g.fillStyle = '#170b0d'; g.fillRect(x, y, w, h);
  g.fillStyle = hot || '#a8733f'; g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = hot ? '#fff3c0' : '#dba868'; g.fillRect(x + 1, y + 1, w - 2, 1); g.fillRect(x + 1, y + 1, 1, h - 2);
  g.fillStyle = '#5e3820'; g.fillRect(x + 2, y + h - 2, w - 3, 1); g.fillRect(x + w - 2, y + 2, 1, h - 3);
  g.fillStyle = '#2b1a18'; g.fillRect(x + 3, y + 3, w - 6, h - 6);
  g.fillStyle = '#20120f'; for (let i = y + 4; i < y + h - 4; i += 3) g.fillRect(x + 3, i, w - 6, 1);
}
function meter(g, x, y, w, h, k, col) {
  g.fillStyle = '#120709'; g.fillRect(x, y, w, h);
  g.fillStyle = col; g.fillRect(x + 1, y + 1, Math.max(0, R((w - 2) * Math.min(1, k))), h - 2);
  g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(x + 1, y + 1, Math.max(0, R((w - 2) * Math.min(1, k))), 1);
}
const BTN = { A: '#4bd05a', B: '#f0503c', X: '#4a94f4', Y: '#f2c230' };
function button(g, b, x, y) { g.fillStyle = '#170b0d'; g.fillRect(x, y + 1, 11, 9); g.fillRect(x + 1, y, 9, 11); g.fillStyle = BTN[b]; g.fillRect(x + 1, y + 1, 9, 9); text(g, b, x + 5.5, y + 2, '#170b0d', 1, 'center', false); }

// Pixel scale for panels: big on a full monitor, still readable in a quarter
export function hudScale(w, h, dpr, winH) { return Math.max(1, R(Math.min((w * dpr) / 480, (h * dpr) / 300, (winH * dpr) / 360))) / dpr; }

// ============================================================================
// MAP PICTURE — minimap, and the big board on a spare monitor
// ============================================================================
export function drawMap(g, state, team, x, y, z, ground, all) {
  g.save();
  g.imageSmoothingEnabled = false;
  g.beginPath(); g.rect(x, y, MW * z, MH * z); g.clip();
  g.drawImage(z > 2 ? ground.canvas : ground.mini, x, y, MW * z, MH * z);
  GOLD.forEach((q, i) => { if (state.gold[i] > 0) { g.fillStyle = q.rich ? '#ff9a2a' : '#ffd23a'; g.fillRect(x + q.x * z, y + q.y * z, z, z); } });
  const fog = fogOf(team);
  if (!all) g.drawImage(fog.c, 1, 1, MW, MH, x, y, MW * z, MH * z);
  for (const b of state.blds) {
    if (!all && b.t !== team && !b.seen[team]) continue;
    const d = BLDS[b.k];
    g.fillStyle = b.k === 'hq' && Math.floor(state.time * 2) % 2 ? TEAMS[b.t].light : TEAMS[b.t].color;
    g.fillRect(x + b.cx * z, y + b.cy * z, d.w * z, d.h * z);
  }
  for (const u of state.units) {
    if (!all && u.t !== team && fog.at(u.x, u.y) !== 2) continue;
    g.fillStyle = u.k === 'truck' && u.t === team ? '#fff0a0' : TEAMS[u.t].light;
    g.fillRect(x + R((u.x / T) * z - z / 2), y + R((u.y / T) * z - z / 2), Math.max(1.5, z), Math.max(1.5, z));
  }
  const a = state.teams[team].alert;
  if (a && state.time - a.t < 5) { const k = (state.time * 1.6) % 1, r = (12 * (1 - k) + 2) * z; g.strokeStyle = '#ff4a30'; g.lineWidth = Math.max(1, z * 0.7); g.strokeRect(x + (a.x / T) * z - r, y + (a.y / T) * z - r, r * 2, r * 2); }
  g.restore();
}

// ============================================================================
// IN-GAME PANELS
// ============================================================================
let shown = [0, 0]; // rolling gold counters
export function drawHud(ctx, state, p, w, h, dpr, winH, ground, view, isDual) {
  const s = hudScale(w, h, dpr, winH), uw = Math.floor(w / s), uh = Math.floor(h / s), tm = state.teams[p.team], g = ctx, t = state.time;
  g.save();
  g.scale(s, s);
  g.imageSmoothingEnabled = false;

  // gold, power, army
  const d = tm.cash - shown[p.team];
  shown[p.team] = Math.abs(d) < 2 || Math.abs(d) > 4000 ? tm.cash : shown[p.team] + d * 0.16;
  panel(g, 4, 4, 122, 48);
  g.fillStyle = '#7a4a10'; g.fillRect(10, 10, 12, 12); g.fillStyle = '#ffd23a'; g.fillRect(10, 9, 11, 12); g.fillStyle = '#fff2b0'; g.fillRect(11, 10, 9, 1); g.fillRect(11, 10, 1, 9); text(g, '$', 15.5, 12, '#8a5410', 1, 'center', false);
  text(g, Math.floor(shown[p.team]), 27, 9, '#ffe27a', 2);
  const low = tm.low && Math.floor(t * 3) % 2, pk = tm.made ? tm.used / tm.made : 0;
  g.fillStyle = low ? '#ff5a3a' : '#9fe8ff'; g.fillRect(13, 28, 3, 5); g.fillRect(11, 32, 6, 2); g.fillRect(12, 34, 3, 5);
  meter(g, 21, 30, 50, 7, pk, tm.low ? '#f04a2e' : pk > 0.85 ? '#f6c93a' : '#6ee04a');
  text(g, `${tm.used}/${tm.made}`, 21, 38 - 0, tm.low ? '#ff8a6a' : '#cbb696', 1);
  text(g, `${tm.count}/${UNIT_CAP}`, 120, 30, tm.count >= UNIT_CAP ? '#ff8a6a' : '#e8d8b8', 1, 'right');
  text(g, 'UNITS', 120, 38, '#a08a6c', 1, 'right');

  // messages
  let my = 7;
  for (const m of tm.msg) {
    const age = t - m.t;
    if (age > 4.5) continue;
    g.globalAlpha = Math.min(1, (4.5 - age) * 2);
    const mw = textWidth(m.s) + 12, mx = Math.max(132, R(uw / 2 - mw / 2));
    g.fillStyle = m.c === 2 ? 'rgba(130,20,14,0.86)' : 'rgba(26,11,16,0.82)'; g.fillRect(mx, my, mw, 13);
    text(g, m.s, mx + 6, my + 3, m.c === 2 ? '#ffe0a0' : m.c === 1 ? '#ffb090' : '#fff', 1);
    g.globalAlpha = 1;
    my += 15;
  }

  // minimap
  const mmx = 4, mmy = uh - MH - 12;
  panel(g, mmx, mmy, MW + 8, MH + 8);
  drawMap(g, state, p.team, mmx + 4, mmy + 4, 1, ground, false);
  g.strokeStyle = '#fff'; g.lineWidth = 1;
  g.strokeRect(mmx + 4.5 + Math.max(0, R(view.ox / T)), mmy + 4.5 + Math.max(0, R(view.oy / T)), Math.min(MW - 1, R(view.W / T)), Math.min(MH - 1, R(view.H / T)));

  // production lines
  let qx = mmx + MW + 13;
  const line = (k, n, prog, stalled) => {
    panel(g, qx, uh - 34, 34, 30);
    g.drawImage(icon(k, p.team), 2, 0, 36, 30, qx + 4, uh - 32, 26, 22);
    meter(g, qx + 4, uh - 10, 26, 4, prog, stalled ? '#f04a2e' : '#ffd23a');
    if (n > 1) text(g, `X${n}`, qx + 30, uh - 31, '#fff', 1, 'right');
    qx += 36;
  };
  const site = state.blds.find((b) => b.t === p.team && b.p < 1 && b.k !== 'wall');
  if (site) line(site.k, state.blds.filter((b) => b.t === p.team && b.p < 1 && b.k !== 'wall').length, site.p, tm.low);
  tm.q.forEach((q, i) => { if (q.length) line(q[0].k, q.length, q[0].p, tm.low || !tm.has[i ? 'factory' : 'barracks']); });

  // selection card
  const units = state.units.filter((u) => p.sel.includes(u.id)), bld = state.blds.find((b) => b.id === p.bld);
  const cx = uw - 128, cy = uh - 48;
  if (units.length || bld) {
    panel(g, cx, cy, 124, 44, TINTS[p.tint]);
    if (units.length === 1 || bld) {
      const e = bld || units[0], def = UNITS[e.k] || BLDS[e.k];
      g.drawImage(icon(e.k, e.t), cx + 5, cy + 6);
      text(g, def.name, cx + 118, cy + 7, '#fff', 1, 'right');
      meter(g, cx + 50, cy + 17, 68, 6, e.hp / def.hp, e.hp > def.hp * 0.6 ? '#6ee04a' : e.hp > def.hp * 0.3 ? '#f6c93a' : '#f04a2e');
      const line2 = e.k === 'truck' ? `GOLD ${R(e.load)}` : bld ? (bld.p < 1 ? 'UNDER WAY' : bld.k === 'barracks' || bld.k === 'factory' ? 'X SETS RALLY' : bld.k === 'power' ? '+100 POWER' : '') : def.gun ? { inf: 'BEATS SOLDIERS', lit: 'BEATS VEHICLES' }[def.gun.vs.inf >= 1 && def.gun.kind !== 'arc' ? 'inf' : 'lit'] : 'CAPTURE / REPAIR';
      text(g, e.k === 'arty' ? 'BEATS BUILDINGS' : line2, cx + 118, cy + 28, '#cbb696', 1, 'right');
    } else {
      const n = {};
      for (const u of units) n[u.k] = (n[u.k] || 0) + 1;
      Object.entries(n).slice(0, 4).forEach(([k, v], i) => { g.drawImage(icon(k, p.team), cx + 3 + i * 29, cy + 4, 32, 27); text(g, `X${v}`, cx + 20 + i * 29, cy + 31, '#fff', 1, 'center'); });
    }
  }
  // squads, laid out like the D-pad
  const sx = uw - 38, sy = cy - 36;
  [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy], i) => {
    const n = p.squads[i].length, on = p.dDir === i, x = sx + dx * 15, y = sy + dy * 13;
    g.fillStyle = '#170b0d'; g.fillRect(x - 1, y - 1, 16, 14);
    g.fillStyle = on ? TINTS[p.tint] : n ? '#7a5230' : '#3a2620'; g.fillRect(x, y, 14, 12);
    if (n) text(g, n, x + 7, y + 3, on ? '#170b0d' : '#fff', 1, 'center', !on);
    if (on && p.dHold < 1) meter(g, x, y + 10, 14, 3, p.dHold / 0.45, '#fff');
  });

  if (p.quick) quickMenu(g, p, uw, uh);
  if (p.wheel) wheel(g, state, p, tm, uw, uh, t);
  if (p.site) {
    const k = p.site.k, str = k === 'sell' ? 'SELL WHICH BUILDING? HALF THE GOLD BACK' : `${BLDS[k].name}  $${BLDS[k].cost}`;
    const tw = textWidth(str) + 14;
    g.fillStyle = 'rgba(26,11,16,0.85)'; g.fillRect(R(uw / 2 - tw / 2), 52, tw, 14); text(g, str, R(uw / 2), 55, '#ffe27a', 1, 'center');
  }
  g.restore();
  if (isDual) drawScreenBadge(ctx, w, `P${p.slot + 1} ${TEAMS[p.team].name}`, TEAMS[p.team].color);
  else { ctx.save(); ctx.scale(s, s); ctx.imageSmoothingEnabled = false; const b = `P${p.slot + 1}`; g.fillStyle = TEAMS[p.team].dark; g.fillRect(uw - 26, 5, 21, 13); text(g, b, uw - 15.5, 8, '#fff', 1, 'center'); ctx.restore(); }
}

function quickMenu(g, p, uw, uh) {
  const x = R(uw / 2 - 74), y = R(uh / 2 - 62);
  panel(g, x, y, 148, 88, TINTS[p.tint]);
  [['A', 'EVERY FIGHTER'], ['B', 'BACK TO BASE'], ['X', 'NEXT TRUCK'], ['Y', 'LAST ALARM']].forEach(([b, s], i) => { button(g, b, x + 9, y + 8 + i * 14); text(g, s, x + 26, y + 10 + i * 14, '#fff'); });
  text(g, 'STICK: PICK A SQUAD', x + 9, y + 65, '#cbb696'); text(g, 'HOLD: SAVE A SQUAD', x + 9, y + 75, '#cbb696');
}

function wheel(g, state, p, tm, uw, uh, t) {
  const cx = R(uw / 2), cy = R(uh / 2) - 12, tab = TABS[p.wheel.tab], team = p.team;
  g.fillStyle = 'rgba(16,6,10,0.46)'; g.fillRect(0, 0, uw, uh);
  // tabs
  TABS.forEach((q, i) => { const on = i === p.wheel.tab, x = cx + (i - 1) * 66; g.fillStyle = on ? TINTS[p.tint] : 'rgba(43,26,24,0.95)'; g.fillRect(x - 31, cy - 104, 62, 13); text(g, q.name, x, cy - 101, on ? '#170b0d' : '#cbb696', 1, 'center', !on); });
  const missing = (k) => ((UNITS[k] || BLDS[k])?.needs || []).find((n) => !tm.has[n]);
  tab.items.forEach((k, i) => {
    const a = (i * Math.PI) / 4, x = cx + R(Math.sin(a) * 88), y = cy - R(Math.cos(a) * 62), on = i === p.wheel.i;
    if (!k) { g.fillStyle = 'rgba(23,11,13,0.6)'; g.fillRect(x - 3, y - 3, 6, 6); return; }
    const def = UNITS[k] || BLDS[k], lock = missing(k), poor = def && tm.cash < def.cost, pop = on ? 2 : 0;
    panel(g, x - 25 - pop, y - 22 - pop, 50 + pop * 2, 47 + pop * 2, on ? TINTS[p.tint] : null);
    g.globalAlpha = lock ? 0.42 : poor ? 0.62 : 1;
    g.drawImage(icon(k, team), x - 20, y - 20);
    g.globalAlpha = 1;
    text(g, lock ? 'LOCKED' : def ? `$${def.cost}` : 'SELL', x, y + 15, lock ? '#a08a6c' : poor ? '#ff8a6a' : '#ffe27a', 1, 'center');
    if (UNITS[k]) {
      const q = tm.q[UNITS[k].tab - 1], n = q.filter((o) => o.k === k).length;
      if (n) { g.fillStyle = '#e8402c'; g.fillRect(x + 11, y - 18, 11, 10); text(g, n, x + 16.5, y - 16, '#fff', 1, 'center', false); }
      if (q[0]?.k === k) meter(g, x - 20, y + 11, 40, 4, q[0].p, tm.low ? '#f04a2e' : '#6ee04a');
    } else { const n = state.blds.filter((b) => b.t === team && b.k === k).length; if (n && k !== 'wall') text(g, n, x + 19, y - 16, '#fff', 1, 'right'); }
  });
  const k = tab.items[p.wheel.i], def = UNITS[k] || BLDS[k], lock = missing(k);
  text(g, def ? def.name : 'SELL', cx, cy - 12, '#fff', 1, 'center');
  text(g, `$${Math.floor(tm.cash)}`, cx, cy + 2, '#ffe27a', 1, 'center');
  const tip = lock ? `BUILD A ${BLDS[lock].name} FIRST` : def ? def.tip : 'KNOCK DOWN A BUILDING FOR HALF ITS GOLD.';
  const tw = textWidth(tip) + 14;
  g.fillStyle = 'rgba(26,11,16,0.92)'; g.fillRect(R(cx - tw / 2), cy + 92, tw, 14);
  text(g, tip, cx, cy + 95, lock ? '#ff9a7a' : '#fff', 1, 'center');
}

export function drawHints(ctx, state, p, w, h, dt) {
  const dark = 'rgba(26, 12, 12, 0.94)';
  let l;
  if (p.wheel) l = [['A', p.wheel.tab ? 'Train' : 'Build'], ...(p.wheel.tab ? [['X', 'Cancel one']] : []), ['LB', 'Page'], ['RB', 'Page'], ['B', 'Close']];
  else if (p.site) l = [['A', p.site.k === 'sell' ? 'Sell' : p.site.k === 'wall' ? 'Place (hold for a line)' : 'Place'], ['B', 'Cancel']];
  else if (p.quick) l = [['A', 'All fighters'], ['B', 'Base'], ['X', 'Truck'], ['Y', 'Alarm']];
  else if (p.sel.length) l = [['X', 'Order'], ['RT', 'Charge'], ['A', 'Select'], ['B', 'Clear'], ['Y', 'Build'], ['LT', 'Quick menu']];
  else l = [['A', 'Select (hold to paint)'], ['Y', 'Build'], ['RB', 'Army'], ['LB', 'Base'], ['LT', 'Quick menu']];
  while (l.length > 2 && l.reduce((a, [, s]) => a + 50 + s.length * 7.5, 0) > w) l.pop();
  drawXboxHintBar(ctx, w, h, l.map(([btn, label]) => ({ btn, label })), dark);
}

// ============================================================================
// LOBBY, LOADING, RESULTS
// ============================================================================
function backdrop(ctx, w, h, ground, t, dpr) { // slow flight over the desert at dusk
  ctx.imageSmoothingEnabled = false;
  const z = 2 / dpr * Math.max(1, R(h * dpr / 700)), W = Math.min(w / z, 2200), H = Math.min(h / z, 1500);
  const x = (Math.sin(t * 0.03) * 0.5 + 0.5) * (MW * T - W), y = (Math.cos(t * 0.021) * 0.5 + 0.5) * (MH * T - H);
  ctx.drawImage(ground.canvas, R(x), R(y), W, H, 0, 0, w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(60,14,26,0.86)'); g.addColorStop(0.5, 'rgba(40,12,22,0.6)'); g.addColorStop(1, 'rgba(16,6,12,0.9)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
export function drawLoading(ctx, w, h, k) {
  ctx.fillStyle = '#170b0d'; ctx.fillRect(0, 0, w, h);
  ctx.save(); ctx.imageSmoothingEnabled = false;
  const s = Math.max(1, R(h / 360)); ctx.scale(s, s);
  const x = R(w / s / 2), y = R(h / s / 2);
  text(ctx, 'GOLD FRONT', x, y - 34, '#ffd23a', 3, 'center'); text(ctx, 'SURVEYING THE DESERT', x, y + 2, '#cbb696', 1, 'center'); meter(ctx, x - 60, y + 16, 120, 8, k, '#ffd23a');
  ctx.restore();
}
export function drawLobby(ctx, state, w, h, dpr, ground) {
  backdrop(ctx, w, h, ground, state.time, dpr);
  const L = state.lobby, s = Math.max(1, Math.floor(Math.min((w * dpr) / 470, (h * dpr) / 268))) / dpr, uw = w / s, uh = h / s, cx = R(uw / 2), y0 = R((uh - 34 / s) / 2 - 116), g = ctx;
  g.save(); g.scale(s, s); g.imageSmoothingEnabled = false;
  text(g, 'GOLD FRONT', cx + 2, y0 + 2, '#7a2a14', 5, 'center', false); text(g, 'GOLD FRONT', cx, y0, '#ffd23a', 5, 'center', false);
  text(g, 'DIG IT. SPEND IT. FLATTEN THEM.', cx, y0 + 42, '#e8d8b8', 1, 'center');
  for (const t of [0, 1]) {
    const x = cx + (t ? 8 : -220);
    panel(g, x, y0 + 58, 212, 126, TEAMS[t].color);
    text(g, TEAMS[t].name, x + 106, y0 + 65, TEAMS[t].light, 2, 'center');
    g.drawImage(icon('hq', t), x + 8, y0 + 62, 40, 34); g.drawImage(icon('heavy', t), x + 168, y0 + 64);
    const mine = L.seats.map((q, i) => ({ ...q, i })).filter((q) => q.on && q.team === t);
    mine.slice(0, 4).forEach((q, n) => {
      const y = y0 + 98 + n * 20;
      g.fillStyle = q.ready ? TEAMS[t].color : '#4a3026'; g.fillRect(x + 10, y, 192, 17);
      g.fillStyle = TINTS[q.i]; g.fillRect(x + 10, y, 4, 17);
      text(g, `PLAYER ${q.i + 1}`, x + 21, y + 5, '#fff'); text(g, q.ready ? 'READY' : 'A WHEN READY', x + 194, y + 5, q.ready ? '#fff' : '#ffe27a', 1, 'right');
    });
    if (!mine.length) text(g, 'NOBODY HERE YET', x + 106, y0 + 122, '#a08a6c', 1, 'center');
  }
  const out = L.seats.map((q, i) => (q.on ? 0 : i + 1)).filter(Boolean);
  if (out.length && Math.sin(state.time * 4) > -0.5) text(g, `PLAYER ${out.join(', ')}: PRESS A TO JOIN`, cx, y0 + 192, '#fff', 1, 'center');
  text(g, `STARTING GOLD  $${START_CASH[L.cash]}`, cx, y0 + 205, '#ffe27a', 1, 'center');
  text(g, L.note, cx, y0 + 219, L.go ? '#8cf06a' : '#ffb090', 1, 'center');
  g.restore();
  drawXboxHintBar(ctx, w, h, [{ btn: 'A', label: 'Join / Ready' }, { btn: 'LS', label: 'Change side' }, { btn: 'Y', label: 'Starting gold' }, { btn: 'B', label: 'Back' }], 'rgba(26,12,12,0.94)');
}
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export function drawResults(ctx, state, w, h, dpr) {
  const s = Math.max(1, Math.floor(Math.min((w * dpr) / 400, (h * dpr) / 250))) / dpr, uw = w / s, uh = h / s, cx = R(uw / 2), y = R((uh - 34 / s) / 2 - 92), g = ctx, win = TEAMS[state.winner];
  g.save(); g.scale(s, s); g.imageSmoothingEnabled = false;
  g.fillStyle = 'rgba(16,6,10,0.72)'; g.fillRect(0, 0, uw + 1, uh + 1);
  text(g, `${win.name} WINS`, cx, y, win.light, 4, 'center');
  text(g, `HEADQUARTERS DESTROYED AFTER ${clock(state.clock)}`, cx, y + 36, '#e8d8b8', 1, 'center');
  panel(g, cx - 150, y + 52, 300, 116, win.color);
  text(g, TEAMS[0].name, cx + 20, y + 60, TEAMS[0].light, 1, 'center'); text(g, TEAMS[1].name, cx + 100, y + 60, TEAMS[1].light, 1, 'center');
  [['GOLD MINED', 'mined'], ['BUILDINGS RAISED', 'built'], ['ENEMIES DESTROYED', 'killed'], ['BUILDINGS RAZED', 'razed'], ['UNITS LOST', 'lost']].forEach(([n, k], i) => {
    const Y = y + 78 + i * 17, a = Math.floor(state.teams[0].stat[k]), b = Math.floor(state.teams[1].stat[k]), best = k === 'lost' ? Math.min(a, b) : Math.max(a, b);
    text(g, n, cx - 138, Y, '#cbb696');
    text(g, a, cx + 20, Y, a === best ? '#ffe27a' : '#fff', 1, 'center'); text(g, b, cx + 100, Y, b === best ? '#ffe27a' : '#fff', 1, 'center');
  });
  if (state.matchOver) { const x = cx - 78; button(g, 'A', x, y + 176); text(g, 'REMATCH', x + 16, y + 178, '#fff'); button(g, 'B', x + 86, y + 176); text(g, 'GAME HUB', x + 102, y + 178, '#fff'); }
  g.restore();
}
export function drawCentre(ctx, w, h, dpr, big, small) {
  const s = Math.max(1, R(Math.min(w / 320, h / 220) * dpr)) / dpr;
  ctx.save(); ctx.scale(s, s); ctx.imageSmoothingEnabled = false;
  text(ctx, big, R(w / s / 2), R(h / s / 2) - 34, '#ffd23a', 5, 'center');
  text(ctx, small, R(w / s / 2), R(h / s / 2) + 8, '#fff', 1, 'center');
  ctx.restore();
}
export function drawBoard(ctx, state, w, h, dpr, ground) { // spare monitor: the whole war on one table
  ctx.fillStyle = '#170b0d'; ctx.fillRect(0, 0, w, h);
  const z = Math.min((w - 40) / MW, (h - 130) / MH), x = (w - MW * z) / 2, y = (h - MH * z) / 2 + 26, t = state.players[0].team;
  drawMap(ctx, state, t, x, y, z, ground, false);
  ctx.strokeStyle = '#a8733f'; ctx.lineWidth = 3; ctx.strokeRect(x, y, MW * z, MH * z);
  ctx.save(); ctx.imageSmoothingEnabled = false; const s = Math.max(1, R(h * dpr / 400)) / dpr; ctx.scale(s, s); text(ctx, 'WAR ROOM', w / s / 2, 6, '#ffd23a', 2, 'center'); ctx.restore();
}
