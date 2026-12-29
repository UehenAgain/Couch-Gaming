// games/neonDerelict/hud.js — Per-player HUD, lobby and results, drawn on the Hub's 2D canvas.

import { drawXboxHintBar } from '../../core/ui.js';
import { WEAPONS, EYE, PLAYER_COLORS, TEAM_COLORS, TEAM_NAMES, colorOf, scores } from './sim.js';
import { clearLine, solids } from './map.js';

const FONT = '"Bahnschrift", "Segoe UI", system-ui, sans-serif';
const HOW = { pulse: 'PULSE', 'pulse+': 'PULSE HEADSHOT', shred: 'SHREDDER', rail: 'RAIL', 'rail+': 'RAIL HEADSHOT', rocket: 'NOVA', pit: 'REACTOR PIT' };
export const LIMITS = [5, 10, 15, 20, 30];

function text(ctx, s, x, y, size, color, align = 'left', weight = 700, max) {
  ctx.font = `${weight} ${Math.round(size)}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(2,4,12,0.75)';
  ctx.fillText(s, x + 1.5, y + 1.5, max);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y, max);
}
function slant(ctx, x, y, w, h, k = 0.35) { // leaning panel, the HUD's signature shape
  ctx.beginPath();
  ctx.moveTo(x + h * k, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - h * k, y + h); ctx.lineTo(x, y + h);
  ctx.closePath();
}
function gunIcon(ctx, i, x, y, s, color) {
  ctx.fillStyle = color;
  const r = (a, b, c, d) => ctx.fillRect(x + a * s, y + b * s, c * s, d * s);
  if (i === 0) { r(-10, -2, 14, 4); r(4, -1, 7, 2); r(-6, 2, 3, 4); r(0, 2, 3, 4); r(-13, -1, 4, 4); }
  else if (i === 1) { r(-4, -3, 15, 2); r(-4, 0, 15, 2); r(-2, 2, 7, 2); r(-7, -2, 4, 5); r(-13, 0, 7, 4); }
  else if (i === 2) { r(-5, -2, 17, 1.6); r(-5, 1, 17, 1.6); r(-9, -2, 5, 5); r(-13, 0, 5, 4); r(-6, -5, 6, 2); r(-7, 3, 2.5, 3); }
  else { r(-12, -4, 20, 6); r(8, -5, 4, 8); r(-4, 2, 3, 5); r(3, 2, 3, 4); r(-8, -6, 5, 2); }
}

// ============================================================================
// IN-GAME HUD for one view
// ============================================================================
function crosshair(ctx, p, cx, cy, s) {
  const w = p.weapon, c = WEAPONS[w].color, k = p.recoil;
  ctx.lineCap = 'butt';
  const line = (pts) => { for (const [lw, st] of [[3.6 * s, 'rgba(0,0,0,0.55)'], [1.8 * s, c]]) { ctx.lineWidth = lw; ctx.strokeStyle = st; ctx.beginPath(); for (const [a, b, d, e] of pts) { ctx.moveTo(cx + a * s, cy + b * s); ctx.lineTo(cx + d * s, cy + e * s); } ctx.stroke(); } };
  if (w === 0) { const g = 6 + k * 5, l = g + 8; line([[g, 0, l, 0], [-g, 0, -l, 0], [0, g, 0, l], [0, -g, 0, -l]]); }
  else if (w === 1) {
    const r = (20 + k * 9) * s;
    for (const [lw, st] of [[3.6 * s, 'rgba(0,0,0,0.55)'], [2 * s, c]]) { ctx.lineWidth = lw; ctx.strokeStyle = st; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(cx, cy, r, i * Math.PI / 2 + 0.35, (i + 1) * Math.PI / 2 - 0.35); ctx.stroke(); } }
  } else if (w === 2) {
    line([[7, 0, 20, 0], [-7, 0, -20, 0], [0, 7, 0, 13]]);
    const ready = 1 - p.cool / WEAPONS[2].cool;
    ctx.lineWidth = 2.4 * s; ctx.strokeStyle = ready >= 1 ? c : 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(cx, cy, 15 * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, ready)); ctx.stroke();
  } else line([[-14, -8, -14, 8], [14, -8, 14, 8], [-14, 8, -8, 8], [14, 8, 8, 8], [-14, -8, -8, -8], [14, -8, 8, -8]]);
  ctx.fillStyle = '#fff'; ctx.fillRect(cx - s, cy - s, 2 * s, 2 * s);
  if (p.hitT > 0 || p.hitKill > 0) {
    const kill = p.hitKill > 0, g = kill ? 9 : 7, l = kill ? 20 : 14;
    ctx.lineWidth = (kill ? 3.4 : 2.4) * s; ctx.strokeStyle = kill ? '#ff4040' : '#fff';
    ctx.beginPath();
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { ctx.moveTo(cx + a * g * s, cy + b * g * s); ctx.lineTo(cx + a * l * s, cy + b * l * s); }
    ctx.stroke();
  }
}

function scoreStrip(ctx, state, p, w, s) {
  const sc = scores(state), team = state.mode === '2v2';
  if (state.practice) { text(ctx, 'PRACTICE', w / 2, 24 * s, 18 * s, '#e2e8f0', 'center', 800); return; }
  const cells = team ? [0, 1].map((t) => ({ n: TEAM_NAMES[t], v: sc[t], c: TEAM_COLORS[t], me: p.team === t }))
    : state.players.map((q, i) => ({ n: `P${q.slot + 1}`, v: sc[i], c: colorOf(state, q), me: q === p }));
  const cw = (team ? 100 : 78) * s, gap = 4 * s, h = 32 * s, tot = cells.length * cw + (cells.length - 1) * gap;
  let x = (w - tot) / 2;
  for (const c of cells) {
    slant(ctx, x, 10 * s, cw, h);
    ctx.fillStyle = 'rgba(6,9,22,0.68)'; ctx.fill();
    if (c.me) { ctx.strokeStyle = c.c; ctx.lineWidth = 2 * s; ctx.stroke(); }
    text(ctx, c.n, x + 16 * s, 26.5 * s, 13 * s, c.c, 'left', 800);
    text(ctx, String(c.v), x + cw - 15 * s, 26.5 * s, 21 * s, '#fff', 'right', 800);
    x += cw + gap;
  }
  text(ctx, `FIRST TO ${state.limit}`, w / 2, 53 * s, 11 * s, 'rgba(226,232,240,0.75)', 'center', 600);
}

function nameplates(ctx, state, p, w, h, s, project) {
  for (const q of state.players) {
    if (q === p || !q.alive) continue;
    const mate = state.mode === '2v2' && q.team === p.team;
    const at = project(q.x, q.y + 2.12, q.z);
    if (!at || at[0] < 0 || at[0] > 1 || at[1] < 0 || at[1] > 1) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (!mate && (d > 26 || !clearLine(p.x, p.y + EYE, p.z, q.x, q.y + 1.5, q.z, solids))) continue;
    const x = at[0] * w, y = at[1] * h, c = colorOf(state, q);
    if (mate) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, y + 4 * s); ctx.lineTo(x - 7 * s, y - 6 * s); ctx.lineTo(x + 7 * s, y - 6 * s); ctx.fill(); }
    text(ctx, `P${q.slot + 1}`, x, y - 15 * s, 13 * s, c, 'center', 800);
  }
}

function board(ctx, state, cx, cy, s, title) {
  const rows = state.players.map((p, i) => ({ p, i })).sort((a, b) => (state.mode === '2v2' ? a.p.team - b.p.team : 0) || b.p.kills - a.p.kills || a.p.deaths - b.p.deaths);
  const w = 380 * s, rh = 36 * s, h = 62 * s + rows.length * rh, x = cx - w / 2, y = cy - h / 2;
  ctx.fillStyle = 'rgba(5,8,20,0.86)'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(125,232,255,0.8)'; ctx.fillRect(x, y, w, 2 * s);
  text(ctx, title, x + 18 * s, y + 22 * s, 17 * s, '#fff', 'left', 800);
  text(ctx, 'KILLS', x + w - 158 * s, y + 46 * s, 11 * s, '#94a3b8', 'center', 600);
  text(ctx, 'DEATHS', x + w - 94 * s, y + 46 * s, 11 * s, '#94a3b8', 'center', 600);
  text(ctx, 'DAMAGE', x + w - 34 * s, y + 46 * s, 11 * s, '#94a3b8', 'center', 600);
  rows.forEach(({ p }, i) => {
    const ry = y + 56 * s + i * rh, c = colorOf(state, p);
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.07)'; ctx.fillRect(x + 8 * s, ry, w - 16 * s, rh - 3 * s);
    ctx.fillStyle = c; ctx.fillRect(x + 8 * s, ry, 4 * s, rh - 3 * s);
    const m = ry + rh / 2 - 1.5 * s;
    text(ctx, `PLAYER ${p.slot + 1}`, x + 24 * s, m, 17 * s, c, 'left', 800);
    text(ctx, String(p.kills), x + w - 158 * s, m, 20 * s, '#fff', 'center', 800);
    text(ctx, String(p.deaths), x + w - 94 * s, m, 17 * s, '#cbd5e1', 'center', 600);
    text(ctx, String(Math.round(p.dealt)), x + w - 34 * s, m, 17 * s, '#cbd5e1', 'center', 600);
  });
}

export function drawHud(ctx, state, idx, w, h, project) {
  const p = state.players[idx], s = Math.max(0.62, Math.min(1.5, Math.min(w / 760, h / 620)));
  const me = colorOf(state, p), bottom = h - 34, cx = w / 2, cy = h / 2;
  if (p.alive) nameplates(ctx, state, p, w, h, s, project);
  if (p.alive && state.phase !== 'victory') crosshair(ctx, p, cx, cy, s);

  // where the hurt came from
  for (const d of p.hurt) {
    const a = d.a - p.yaw - Math.PI / 2, r = 78 * s;
    ctx.strokeStyle = `rgba(255,60,60,${Math.min(1, d.t)})`; ctx.lineWidth = 9 * s;
    ctx.beginPath(); ctx.arc(cx, cy, r, a - 0.32, a + 0.32); ctx.stroke();
  }

  scoreStrip(ctx, state, p, w, s);
  if (p.alive) {
    // health
    const hp = Math.ceil(p.hp), low = hp <= 30, x = 22 * s, y = bottom - 66 * s, bw = 206 * s;
    slant(ctx, x, y, bw, 52 * s); ctx.fillStyle = 'rgba(6,9,22,0.68)'; ctx.fill();
    const hc = low ? (Math.sin(state.time * 9) > 0 ? '#ff4040' : '#ff9b9b') : hp > 100 ? '#7dd3fc' : '#4ade80';
    ctx.fillStyle = hc; ctx.fillRect(x + 28 * s, y + 13 * s, 7 * s, 23 * s); ctx.fillRect(x + 20 * s, y + 21 * s, 23 * s, 7 * s);
    text(ctx, String(hp), x + 54 * s, y + 22 * s, 36 * s, '#fff', 'left', 800);
    slant(ctx, x + 6 * s, y + 42 * s, bw - 24 * s, 6 * s); ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
    slant(ctx, x + 6 * s, y + 42 * s, (bw - 24 * s) * Math.max(0.03, Math.min(1, p.hp / 100)), 6 * s); ctx.fillStyle = hc; ctx.fill();
    if (p.hp > 100) { slant(ctx, x + 6 * s, y + 36 * s, (bw - 24 * s) * (p.hp - 100) / 100, 4 * s); ctx.fillStyle = '#e0f2fe'; ctx.fill(); }

    // ammo + weapon rack
    const wp = WEAPONS[p.weapon], am = Math.floor(p.ammo[p.weapon]), ax = w - 22 * s - bw;
    slant(ctx, ax, y, bw, 52 * s); ctx.fillStyle = 'rgba(6,9,22,0.68)'; ctx.fill();
    text(ctx, String(am), ax + bw - 26 * s, y + 21 * s, 36 * s, am <= wp.ammo * 0.2 ? '#ff6b6b' : '#fff', 'right', 800);
    text(ctx, wp.name, ax + bw - 26 * s, y + 43 * s, 11.5 * s, wp.color, 'right', 700);
    gunIcon(ctx, p.weapon, ax + 48 * s, y + 21 * s, 2.1 * s, wp.color);
    for (let i = 0; i < 4; i++) {
      const rx = w - 22 * s - (4 - i) * 47 * s, ry = y - 30 * s, on = p.has[i], cur = i === p.weapon;
      slant(ctx, rx, ry, 44 * s, 24 * s); ctx.fillStyle = cur ? 'rgba(255,255,255,0.2)' : 'rgba(6,9,22,0.5)'; ctx.fill();
      if (cur) { ctx.strokeStyle = WEAPONS[i].color; ctx.lineWidth = 1.5 * s; ctx.stroke(); }
      gunIcon(ctx, i, rx + 22 * s, ry + 12 * s, 1.1 * s, !on ? 'rgba(148,163,184,0.22)' : p.ammo[i] < 1 ? 'rgba(255,90,90,0.65)' : cur ? WEAPONS[i].color : 'rgba(226,232,240,0.8)');
    }
    if (p.pickT > 0) { ctx.globalAlpha = Math.min(1, p.pickT * 2); text(ctx, `+ ${p.pick}`.replace('+ +', '+'), cx, bottom - 52 * s, 17 * s, '#d9f99d', 'center', 700); ctx.globalAlpha = 1; }
  }

  // kill feed
  let fy = 82 * s;
  for (const f of state.feed) {
    const age = state.time - f.t;
    if (age > 5) continue;
    ctx.globalAlpha = Math.min(1, (5 - age) * 1.5);
    const v = state.players[f.v], a = f.a >= 0 && f.a !== f.v ? state.players[f.a] : null;
    const how = a ? ` ${HOW[f.how] || ''} ` : f.how === 'pit' ? ' FELL IN THE REACTOR' : ' SELF-DESTRUCTED';
    ctx.font = `600 ${Math.round(12 * s)}px ${FONT}`;
    const hw = ctx.measureText(how).width;
    let x = w - 20 * s;
    if (a) { text(ctx, `P${v.slot + 1}`, x, fy, 14 * s, colorOf(state, v), 'right', 800); x -= 24 * s; text(ctx, how, x, fy, 12 * s, '#cbd5e1', 'right', 600); x -= hw; text(ctx, `P${a.slot + 1}`, x, fy, 14 * s, colorOf(state, a), 'right', 800); }
    else { text(ctx, how, x, fy, 12 * s, '#cbd5e1', 'right', 600); x -= hw; text(ctx, `P${v.slot + 1}`, x, fy, 14 * s, colorOf(state, v), 'right', 800); }
    fy += 21 * s;
  }
  ctx.globalAlpha = 1;

  // name tag: which player owns this half of the screen
  slant(ctx, 14 * s, 10 * s, 78 * s, 32 * s); ctx.fillStyle = me; ctx.fill();
  ctx.font = `800 ${Math.round(19 * s)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#060916'; ctx.fillText(`P${p.slot + 1}`, 53 * s, 27 * s);

  if (state.phase === 'countdown') {
    const n = Math.ceil(state.timer), k = state.timer - Math.floor(state.timer);
    text(ctx, n > 3 ? 'GET READY' : String(n), cx, h * 0.33, (n > 3 ? 48 : 90 + k * 50) * s, '#fff', 'center', 900);
    text(ctx, state.practice ? 'EXPLORE THE STATION' : state.mode === '2v2' ? `TEAM ${TEAM_NAMES[p.team]}` : 'FREE FOR ALL', cx, h * 0.33 + 74 * s, 22 * s, me, 'center', 800);
  } else if (state.phase === 'play') {
    if (state.fight > 0) { ctx.globalAlpha = Math.min(1, state.fight * 2); text(ctx, 'FIGHT!', cx, h * 0.33, 84 * s, me, 'center', 900); ctx.globalAlpha = 1; }
    else if (p.msgT > 0) {
      ctx.globalAlpha = Math.min(1, p.msgT * 2.5);
      if (p.msg) text(ctx, p.msg, cx, h * 0.25, 40 * s, me, 'center', 900, w * 0.9);
      text(ctx, p.sub, cx, h * 0.25 + 36 * s, 18 * s, '#fff', 'center', 700);
      ctx.globalAlpha = 1;
    }
    if (!p.alive) {
      const a = p.killer >= 0 && p.killer !== idx ? state.players[p.killer] : null;
      text(ctx, a ? `FRAGGED BY P${a.slot + 1}` : p.how === 'pit' ? 'THE REACTOR GOT YOU' : 'YOU BLEW YOURSELF UP', cx, h * 0.3, 34 * s, a ? colorOf(state, a) : '#ff6b6b', 'center', 900, w * 0.92);
      if (a) text(ctx, `${HOW[p.how] || ''}  ·  they had ${Math.max(0, Math.ceil(a.hp))} HP left`, cx, h * 0.3 + 32 * s, 15 * s, '#cbd5e1', 'center', 600);
      const left = 1.4 - p.wait;
      text(ctx, left > 0 ? `RESPAWN IN ${left.toFixed(1)}` : 'PRESS A TO RESPAWN', cx, h * 0.74, 21 * s, '#fff', 'center', 800);
    }
  }
  if (p.board && state.phase !== 'victory') board(ctx, state, cx, cy, s, state.mode === '2v2' ? '2 V 2' : 'FREE FOR ALL');

  // controls strip while people are settling in, and whenever they are waiting to respawn
  if (state.phase === 'countdown' || state.clock < 14 || !p.alive) {
    const kb = p.kb;
    const hints = kb ? [{ btn: p.slot ? '↑↓' : 'W/S', label: 'Run' }, { btn: p.slot ? '←→' : 'A/D', label: 'Turn' }, { btn: p.slot ? ',' : 'C', label: 'Strafe' }, { btn: p.slot ? '⏎' : 'SPC', label: 'Fire' }, { btn: p.slot ? 'R⇧' : 'E', label: 'Jump' }, { btn: p.slot ? ';' : 'R', label: 'Weapon' }]
      : [{ btn: 'RT', label: 'Fire' }, { btn: 'LT', label: 'Zoom' }, { btn: 'A', label: 'Jump' }, { btn: 'RB', label: 'Weapon' }, { btn: 'X', label: 'Last gun' }, { btn: '⧉', label: 'Scores' }];
    drawXboxHintBar(ctx, w, h, w < 560 ? hints.slice(0, 4) : hints);
  }
}

export function drawResults(ctx, state, w, h) {
  const s = Math.max(0.6, Math.min(1.5, Math.min(w / 900, h / 700)));
  const k = Math.min(1, Math.max(0, (state.over - 0.9) * 2));
  if (k <= 0) return;
  ctx.globalAlpha = k;
  ctx.fillStyle = 'rgba(3,5,14,0.62)'; ctx.fillRect(0, 0, w, h);
  const c = state.mode === '2v2' ? TEAM_COLORS[state.winner] : colorOf(state, state.players[state.winner]);
  const name = state.mode === '2v2' ? `TEAM ${TEAM_NAMES[state.winner]}` : `PLAYER ${state.players[state.winner].slot + 1}`;
  text(ctx, `${name} WINS`, w / 2, h * 0.2, 66 * s, c, 'center', 900, w * 0.92);
  if (state.mode === '2v2') { const t = scores(state); text(ctx, `${t[0]} — ${t[1]}`, w / 2, h * 0.2 + 58 * s, 30 * s, '#fff', 'center', 800); }
  board(ctx, state, w / 2, h * 0.52, s * 1.25, 'FINAL SCORE');
  if (state.matchOver) {
    text(ctx, 'Press A for Rematch  ·  Press B for Hub', w / 2, h * 0.84, 22 * s, '#fff', 'center', 700, w * 0.92);
    drawXboxHintBar(ctx, w, h, [{ btn: 'A', label: 'Rematch' }, { btn: 'B', label: 'Hub' }]);
  }
  ctx.globalAlpha = 1;
}

// ============================================================================
// LOBBY
// ============================================================================
function helmet(ctx, x, y, s, c, on, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const poly = (pts, f) => { ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.closePath(); ctx.fillStyle = f; ctx.fill(); };
  const body = on ? c : '#2b3145';
  poly([[-46, 50], [-34, 30], [34, 30], [46, 50]], on ? '#20263a' : '#1b2032');
  poly([[-30, 34], [-38, 0], [-30, -30], [-12, -44], [12, -44], [30, -30], [38, 0], [30, 34], [12, 44], [-12, 44]], body);
  poly([[0, -44], [12, -44], [30, -30], [38, 0], [30, 34], [12, 44], [0, 44]], 'rgba(0,0,0,0.22)');
  poly([[-7, -48], [7, -48], [5, -10], [-5, -10]], on ? '#0d1120' : '#161b2b');
  poly([[-20, 20], [20, 20], [12, 44], [-12, 44]], '#0d1120');
  poly([[-31, -8], [-22, -13], [22, -13], [31, -8], [24, 13], [-24, 13]], '#070a14');
  const glow = 0.75 + 0.25 * Math.sin(t * 3);
  poly([[-26, -5], [-20, -8], [20, -8], [26, -5], [20, 7], [-20, 7]], on ? `rgba(255,255,255,${0.55 * glow + 0.3})` : '#262d42');
  if (on) poly([[-22, -5], [-18, -7], [-2, -7], [-8, 5], [-18, 5]], c);
  ctx.restore();
}

export function drawLobby(ctx, state, w, h, place) {
  const s = Math.max(0.55, Math.min(1.6, Math.min(w / 1280, h / 720)));
  ctx.fillStyle = 'rgba(4,6,18,0.5)'; ctx.fillRect(0, 0, w, h);
  text(ctx, 'NEON DERELICT', w / 2, 74 * s, 68 * s, '#ffffff', 'center', 900);
  ctx.fillStyle = '#22d3ee'; ctx.fillRect(w / 2 - 250 * s, 116 * s, 246 * s, 4 * s);
  ctx.fillStyle = '#ff4d9d'; ctx.fillRect(w / 2 + 4 * s, 116 * s, 246 * s, 4 * s);

  // match rules
  const L = state.lobby, team = L.mode === '2v2';
  const pill = (x, btn, bc, label, value) => {
    slant(ctx, x, 138 * s, 270 * s, 46 * s); ctx.fillStyle = 'rgba(6,9,22,0.82)'; ctx.fill();
    ctx.fillStyle = bc; ctx.beginPath(); ctx.arc(x + 36 * s, 161 * s, 13 * s, 0, 7); ctx.fill();
    ctx.font = `800 ${Math.round(15 * s)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#081018'; ctx.fillText(btn, x + 36 * s, 162 * s);
    text(ctx, label, x + 60 * s, 161 * s, 13 * s, '#94a3b8', 'left', 700);
    text(ctx, value, x + 246 * s, 161 * s, 19 * s, '#fff', 'right', 800);
  };
  pill(w / 2 - 280 * s, 'X', '#3b82f6', 'MODE', team ? '2 V 2' : 'FREE FOR ALL');
  pill(w / 2 + 10 * s, 'Y', '#eab308', 'KILLS TO WIN', String(LIMITS[L.limit]));

  const cw = 268 * s, gap = 18 * s, ch = 348 * s, x0 = (w - cw * 4 - gap * 3) / 2, y0 = 212 * s;
  L.seats.forEach((q, i) => {
    const x = x0 + i * (cw + gap), c = team && q.on ? TEAM_COLORS[q.team] : PLAYER_COLORS[i], m = x + cw / 2;
    ctx.fillStyle = q.on ? 'rgba(8,12,28,0.88)' : 'rgba(8,12,28,0.62)'; ctx.fillRect(x, y0, cw, ch);
    ctx.fillStyle = q.on ? c : '#334155'; ctx.fillRect(x, y0, cw, 5 * s);
    if (q.ready) { ctx.strokeStyle = c; ctx.lineWidth = 3 * s; ctx.strokeRect(x, y0, cw, ch); }
    helmet(ctx, m, y0 + 78 * s, 1.05 * s, c, q.on, state.time + i);
    text(ctx, `PLAYER ${i + 1}`, m, y0 + 152 * s, 22 * s, q.on ? c : '#64748b', 'center', 800);
    if (!q.on) {
      if (Math.sin(state.time * 4) > -0.4) text(ctx, 'PRESS  A  TO JOIN', m, y0 + 222 * s, 18 * s, '#e2e8f0', 'center', 700);
      return;
    }
    text(ctx, place(i), m, y0 + 176 * s, 12.5 * s, '#94a3b8', 'center', 700);
    const rows = [['TEAM', team ? TEAM_NAMES[q.team] : '—'], ['LOOK SPEED', String(q.sens)], ['INVERT LOOK', q.inv ? 'ON' : 'OFF']];
    rows.forEach(([a, b], r) => {
      const ry = y0 + 206 * s + r * 32 * s, on = q.row === r && !q.ready, dim = r === 0 && !team;
      if (on) { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x + 10 * s, ry - 14 * s, cw - 20 * s, 28 * s); }
      text(ctx, a, x + 22 * s, ry, 14 * s, dim ? '#475569' : '#cbd5e1', 'left', 600);
      text(ctx, on ? `◂ ${b} ▸` : b, x + cw - 22 * s, ry, 15 * s, dim ? '#475569' : r === 0 ? c : '#fff', 'right', 800);
    });
    slant(ctx, x + 22 * s, y0 + 302 * s, cw - 44 * s, 32 * s);
    ctx.fillStyle = q.ready ? c : 'rgba(255,255,255,0.09)'; ctx.fill();
    if (q.ready) { ctx.font = `800 ${Math.round(17 * s)}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#060916'; ctx.fillText('READY', m, y0 + 319 * s); } else text(ctx, 'A  WHEN READY', m, y0 + 318 * s, 15 * s, '#fff', 'center', 700);
  });
  text(ctx, L.note, w / 2, y0 + ch + 34 * s, 19 * s, L.go ? '#4ade80' : '#e2e8f0', 'center', 700, w * 0.92);
  drawXboxHintBar(ctx, w, h, [{ btn: 'A', label: 'Join / Ready' }, { btn: 'B', label: 'Back' }, { btn: 'X', label: 'Mode' }, { btn: 'Y', label: 'Kills to win' }, { btn: 'LS', label: 'Your settings' }]);
}

export function drawLoading(ctx, w, h, progress, failed) {
  ctx.fillStyle = '#05060f'; ctx.fillRect(0, 0, w, h);
  text(ctx, 'NEON DERELICT', w / 2, h * 0.42, Math.min(w, h) * 0.09, '#fff', 'center', 900, w * 0.9);
  if (failed) { text(ctx, 'This game needs WebGL 2. Turn on hardware acceleration in your browser settings.', w / 2, h * 0.55, 18, '#fca5a5', 'center', 600, w * 0.9); return; }
  const bw = Math.min(420, w * 0.6);
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect((w - bw) / 2, h * 0.54, bw, 6);
  ctx.fillStyle = '#22d3ee'; ctx.fillRect((w - bw) / 2, h * 0.54, bw * progress, 6);
  text(ctx, 'Powering up the station lights', w / 2, h * 0.54 + 30, 16, '#94a3b8', 'center', 600);
}
