// games/blueprintTanks.js — BLUEPRINT TANKS (Versus Hand-Drawn Blueprint Ricochet Tank Arena)

import { drawRoundBanner, drawXboxHintBar, drawScreenBadge } from '../core/ui.js';

const W = 1200;
const H = 720;

const ARENAS = [
  {
    name: 'SECTOR 01 — DRAFTING HALL',
    blocks: [
      { x: 300, y: 150, w: 60, h: 170, destructible: false },
      { x: 840, y: 400, w: 60, h: 170, destructible: false },
      { x: 300, y: 460, w: 120, h: 50, destructible: true },
      { x: 780, y: 210, w: 120, h: 50, destructible: true },
      { x: 550, y: 290, w: 100, h: 140, destructible: false },
      { x: 565, y: 120, w: 70, h: 65, destructible: true },
      { x: 565, y: 535, w: 70, h: 65, destructible: true },
    ],
  },
  {
    name: 'SECTOR 02 — RICOCHET VAULT',
    blocks: [
      { x: 260, y: 270, w: 70, h: 180, destructible: false },
      { x: 870, y: 270, w: 70, h: 180, destructible: false },
      { x: 460, y: 140, w: 280, h: 48, destructible: true },
      { x: 460, y: 532, w: 280, h: 48, destructible: true },
      { x: 560, y: 320, w: 80, h: 80, destructible: false },
    ],
  },
];

function collideTankBlocks(t, r, blocks) {
  t.x = Math.max(36 + r, Math.min(W - 36 - r, t.x));
  t.y = Math.max(36 + r, Math.min(H - 36 - r, t.y));
  for (const b of blocks) {
    if (b.hp <= 0) continue;
    const cx = Math.max(b.x, Math.min(t.x, b.x + b.w));
    const cy = Math.max(b.y, Math.min(t.y, b.y + b.h));
    const dx = t.x - cx;
    const dy = t.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < r * r) {
      const d = Math.sqrt(d2) || 0.001;
      t.x = cx + (dx / d) * r;
      t.y = cy + (dy / d) * r;
    }
  }
}

function resetTankRound(st) {
  const def = ARENAS[st.round % ARENAS.length];
  st.arenaIdx = st.round % ARENAS.length;
  st.blocks = def.blocks.map((b) => ({ ...b, hp: b.destructible ? 2 : 999 }));
  st.shells = [];
  st.mines = [];
  st.particles = [];
  st.scorch = [];
  st.roundTimer = 1.4;
  st.roundOverTimer = 0;
  st.roundWinner = null;

  st.tanks = [
    {
      id: 0, x: 120, y: H / 2, bodyAng: 0, turAng: 0,
      alive: true, fireCd: 0, shieldTimer: 0, shieldCd: 0, mineCd: 0,
      color: '#38bdf8', ink: '#e0f2fe',
    },
    {
      id: 1, x: W - 120, y: H / 2, bodyAng: Math.PI, turAng: Math.PI,
      alive: true, fireCd: 0, shieldTimer: 0, shieldCd: 0, mineCd: 0,
      color: '#fb7185', ink: '#ffe4e6',
    },
  ];
}

function computeRicochetPreview(ox, oy, ang, blocks) {
  const pts = [{ x: ox, y: oy }];
  let x = ox, y = oy;
  let vx = Math.cos(ang), vy = Math.sin(ang);
  const step = 8;
  let bounces = 0;
  for (let s = 0; s < 55; s++) {
    const nx = x + vx * step;
    const ny = y + vy * step;
    let bounced = false;
    if (nx < 36 || nx > W - 36) { vx = -vx; bounced = true; }
    if (ny < 36 || ny > H - 36) { vy = -vy; bounced = true; }
    if (!bounced) {
      for (const b of blocks) {
        if (b.hp <= 0) continue;
        if (nx >= b.x && nx <= b.x + b.w && ny >= b.y && ny <= b.y + b.h) {
          const prevInX = x >= b.x && x <= b.x + b.w;
          if (prevInX) vy = -vy; else vx = -vx;
          bounced = true;
          break;
        }
      }
    }
    if (bounced) {
      pts.push({ x, y });
      bounces++;
      if (bounces > 1) break;
    } else {
      x = nx; y = ny;
    }
  }
  pts.push({ x, y });
  return pts;
}

export const blueprintTanks = {
  id: 'blueprint-tanks',
  title: 'BLUEPRINT TANKS',
  mode: 'VERSUS',
  styleLabel: 'ARCHITECTURAL BLUEPRINT',
  icon: '📐',
  accent: '#60a5fa',
  cardBg: 'linear-gradient(135deg, #071e40 0%, #0d3b7a 60%, #1d4ed8 100%)',
  tagline: 'Bank ricochet shells off drafting walls, plant hidden mines, and deflect enemy fire.',
  description: 'Tactical tabletop tank warfare rendered on a crisp cyanotype architectural blueprint. Bounce shells around corners, blast through cross-hatched brick cover, lay mines, and time your deflector shield.',
  dualPerk: 'Private drafting overlays: only YOU see your live ricochet trajectory guide and your armed landmines’ blast rings!',
  controls: [
    { buttons: ['LS'], action: 'Drive Tank' },
    { buttons: ['RS'], action: 'Aim Turret' },
    { buttons: ['RT', 'A'], action: 'Fire Ricochet Shell' },
    { buttons: ['B', 'RB'], action: 'Plant Landmine (Max 2)' },
    { buttons: ['LB', 'X'], action: 'Deflector Shield Pulse' },
  ],

  init() {
    const st = {
      time: 0,
      round: 0,
      arenaIdx: 0,
      scores: [0, 0],
      winGoal: 3,
      roundTimer: 1.4,
      roundOverTimer: 0,
      roundWinner: null,
      matchOver: false,
      winner: null,
      blocks: [],
      tanks: [],
      shells: [],
      mines: [],
      particles: [],
      scorch: [],
      shake: 0,
    };
    resetTankRound(st);
    return st;
  },

  update(st, pads, dt, api) {
    st.time += dt;
    st.shake = Math.max(0, st.shake - dt * 28);
    if (st.matchOver) return;

    if (st.roundTimer > 0) {
      st.roundTimer = Math.max(0, st.roundTimer - dt);
      return;
    }

    if (st.roundOverTimer > 0) {
      st.roundOverTimer -= dt;
      if (st.roundOverTimer <= 0) {
        st.round++;
        resetTankRound(st);
        api.audio.play('go');
      }
      return;
    }

    // Tanks
    for (let i = 0; i < 2; i++) {
      const t = st.tanks[i];
      if (!t.alive) continue;
      const pad = pads[i];

      t.fireCd = Math.max(0, t.fireCd - dt);
      t.mineCd = Math.max(0, t.mineCd - dt);
      t.shieldCd = Math.max(0, t.shieldCd - dt);
      t.shieldTimer = Math.max(0, t.shieldTimer - dt);

      const moveMag = Math.hypot(pad.lx, pad.ly);
      if (moveMag > 0.1) {
        t.x += pad.lx * 195 * dt;
        t.y += pad.ly * 195 * dt;
        const targetAng = Math.atan2(pad.ly, pad.lx);
        let diff = targetAng - t.bodyAng;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        t.bodyAng += diff * Math.min(1, dt * 10);
      }
      collideTankBlocks(t, 20, st.blocks);

      const rMag = Math.hypot(pad.rx, pad.ry);
      if (rMag > 0.2) {
        t.turAng = Math.atan2(pad.ry, pad.rx);
      } else if (moveMag > 0.25) {
        t.turAng = t.bodyAng;
      }

      // Shield pulse
      if ((api.justPressed(i, 'lb') || api.justPressed(i, 'x')) && t.shieldCd <= 0) {
        t.shieldTimer = 0.55;
        t.shieldCd = 3.2;
        api.audio.play('ping');
      }

      // Plant mine
      if ((api.justPressed(i, 'b') || api.justPressed(i, 'rb')) && t.mineCd <= 0) {
        const myMines = st.mines.filter((m) => m.owner === i);
        if (myMines.length < 2) {
          t.mineCd = 1.2;
          st.mines.push({ owner: i, x: t.x, y: t.y, arm: 0.7, r: 44, life: 22 });
          api.audio.play('menuMove');
        }
      }

      // Fire ricochet shell
      const wantFire = api.justPressed(i, 'a') || (pad.rt > 0.4 && t.fireCd <= 0);
      const activeOwn = st.shells.filter((s) => s.owner === i).length;
      if (wantFire && t.fireCd <= 0 && activeOwn < 4) {
        t.fireCd = 0.42;
        st.shells.push({
          owner: i,
          x: t.x + Math.cos(t.turAng) * 28,
          y: t.y + Math.sin(t.turAng) * 28,
          vx: Math.cos(t.turAng) * 480,
          vy: Math.sin(t.turAng) * 480,
          bounces: 2,
          grace: 0.14,
          color: t.color,
        });
        api.audio.play('tankFire');
        api.rumble(i, 95, 0.45, 0.5);
        st.shake = Math.max(st.shake, 4);
      }
    }

    // Mines
    for (let i = st.mines.length - 1; i >= 0; i--) {
      const m = st.mines[i];
      m.arm = Math.max(0, m.arm - dt);
      m.life -= dt;
      if (m.life <= 0) { st.mines.splice(i, 1); continue; }
      if (m.arm > 0) continue;

      let triggered = false;
      for (const t of st.tanks) {
        if (!t.alive) continue;
        if (t.id === m.owner) continue;
        if (Math.hypot(t.x - m.x, t.y - m.y) < m.r) {
          triggered = true;
          detonateMine(st, m, api);
          break;
        }
      }
      if (triggered) st.mines.splice(i, 1);
    }

    // Shells
    for (let i = st.shells.length - 1; i >= 0; i--) {
      const s = st.shells[i];
      s.grace = Math.max(0, s.grace - dt);
      const nx = s.x + s.vx * dt;
      const ny = s.y + s.vy * dt;
      let dead = false;

      // Border bounce
      if (nx < 36 || nx > W - 36) {
        if (s.bounces > 0) { s.vx = -s.vx; s.bounces--; api.audio.play('ricochet'); spawnSparks(st, s.x, s.y); }
        else dead = true;
      }
      if (ny < 36 || ny > H - 36) {
        if (s.bounces > 0) { s.vy = -s.vy; s.bounces--; api.audio.play('ricochet'); spawnSparks(st, s.x, s.y); }
        else dead = true;
      }

      // Block bounce / destructible damage
      if (!dead) {
        for (const b of st.blocks) {
          if (b.hp <= 0) continue;
          if (nx >= b.x - 4 && nx <= b.x + b.w + 4 && ny >= b.y - 4 && ny <= b.y + b.h + 4) {
            if (b.destructible) {
              b.hp--;
              dead = true;
              api.audio.play('hit');
              spawnSparks(st, nx, ny, '#f59e0b');
            } else if (s.bounces > 0) {
              const prevInX = s.x >= b.x - 4 && s.x <= b.x + b.w + 4;
              if (prevInX) s.vy = -s.vy; else s.vx = -s.vx;
              s.bounces--;
              api.audio.play('ricochet');
              spawnSparks(st, s.x, s.y);
            } else {
              dead = true;
            }
            break;
          }
        }
      }

      if (!dead) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;

        // Shoot mines!
        for (let mi = st.mines.length - 1; mi >= 0; mi--) {
          const m = st.mines[mi];
          if (Math.hypot(m.x - s.x, m.y - s.y) < 16) {
            detonateMine(st, m, api);
            st.mines.splice(mi, 1);
            dead = true;
            break;
          }
        }
      }

      // Tank hits
      if (!dead) {
        for (const t of st.tanks) {
          if (!t.alive) continue;
          if (t.id === s.owner && s.grace > 0) continue;
          const d = Math.hypot(t.x - s.x, t.y - s.y);
          if (d < 34 && t.shieldTimer > 0 && t.id !== s.owner) {
            // Deflect!
            s.vx = -s.vx * 1.15;
            s.vy = -s.vy * 1.15;
            s.owner = t.id;
            s.color = t.color;
            s.grace = 0.15;
            api.audio.play('ricochet');
            api.rumble(t.id, 90, 0.5, 0.4);
            break;
          }
          if (d < 22) {
            destroyTank(st, t, api);
            dead = true;
            break;
          }
        }
      }

      if (dead) st.shells.splice(i, 1);
    }

    // Particles
    for (let i = st.particles.length - 1; i >= 0; i--) {
      const p = st.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) st.particles.splice(i, 1);
    }
  },

  render(ctx, w, h, st, viewPlayer, isDual) {
    const scale = Math.min((w - 28) / W, (h - 90) / H);
    const ox = (w - W * scale) / 2;
    const oy = (h - 34 - H * scale) / 2 + 12;
    const sx = (Math.random() - 0.5) * st.shake;
    const sy = (Math.random() - 0.5) * st.shake;

    // Deep cyanotype blueprint background
    ctx.fillStyle = '#071d3d';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(ox + sx, oy + sy);
    ctx.scale(scale, scale);

    // Drafting paper surface
    ctx.fillStyle = '#0a2a58';
    ctx.fillRect(0, 0, W, H);

    // Fine engineering grid
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 30) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += 30) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    // Major 120px grid
    ctx.strokeStyle = 'rgba(191, 219, 254, 0.22)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= W; x += 120) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += 120) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Technical drawing outer frame
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 32, W - 64, H - 64);
    ctx.lineWidth = 1;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // Title block stamp (bottom right of sheet)
    ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
    ctx.font = '700 11px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`FIG ${st.round + 1}.0  ·  ${ARENAS[st.arenaIdx].name}  ·  SCALE 1:100`, W - 44, H - 42);

    // Scorch marks
    for (const sc of st.scorch) {
      ctx.fillStyle = 'rgba(7, 20, 42, 0.55)';
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Blocks (solid hatched vs destructible dashed brick)
    for (const b of st.blocks) {
      if (b.hp <= 0) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = b.destructible ? 'rgba(251, 191, 36, 0.14)' : 'rgba(224, 242, 254, 0.12)';
      ctx.fill();
      ctx.clip();

      // Diagonal architectural hatch lines
      ctx.strokeStyle = b.destructible ? 'rgba(253, 224, 71, 0.42)' : 'rgba(224, 242, 254, 0.35)';
      ctx.lineWidth = 1.5;
      for (let d = -b.h; d < b.w + b.h; d += 12) {
        ctx.beginPath();
        ctx.moveTo(b.x + d, b.y);
        ctx.lineTo(b.x + d - b.h, b.y + b.h);
        ctx.stroke();
      }
      ctx.restore();

      ctx.strokeStyle = b.destructible ? '#fde047' : '#e0f2fe';
      ctx.lineWidth = b.destructible && b.hp === 1 ? 1.5 : 2.5;
      if (b.destructible) ctx.setLineDash([8, 4]);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.setLineDash([]);
    }

    // Private Ricochet Sightline (only shown for this screen's player in Dual-Monitor mode!)
    const sightOwners = viewPlayer === 'single' ? st.tanks : [st.tanks[viewPlayer]];
    for (const t of sightOwners) {
      if (!t.alive) continue;
      const pts = computeRicochetPreview(t.x + Math.cos(t.turAng) * 26, t.y + Math.sin(t.turAng) * 26, t.turAng, st.blocks);
      ctx.strokeStyle = t.color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // Landmines (full blast ring visible ONLY to owner on dual monitors!)
    for (const m of st.mines) {
      const isMineOwner = viewPlayer === 'single' || viewPlayer === m.owner;
      if (isMineOwner) {
        ctx.strokeStyle = m.owner === 0 ? 'rgba(56, 189, 248, 0.45)' : 'rgba(251, 113, 133, 0.45)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = m.arm > 0 ? '#94a3b8' : '#ef4444';
        ctx.beginPath();
        ctx.arc(m.x, m.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        // Subtle faint pencil mark for rival (hard to spot unless paying close attention!)
        ctx.fillStyle = 'rgba(224, 242, 254, 0.22)';
        ctx.beginPath();
        ctx.arc(m.x, m.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Tanks
    for (const t of st.tanks) {
      if (!t.alive) continue;
      ctx.save();
      ctx.translate(t.x, t.y);

      // Deflector shield ring
      if (t.shieldTimer > 0) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Tank hull
      ctx.save();
      ctx.rotate(t.bodyAng);
      ctx.fillStyle = 'rgba(10, 42, 88, 0.9)';
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 3;
      ctx.fillRect(-20, -16, 40, 32);
      ctx.strokeRect(-20, -16, 40, 32);
      // Treads
      ctx.strokeStyle = t.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(-22, -20, 44, 6);
      ctx.strokeRect(-22, 14, 44, 6);
      ctx.restore();

      // Turret
      ctx.save();
      ctx.rotate(t.turAng);
      ctx.fillStyle = t.color;
      ctx.fillRect(0, -4, 28, 8);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, -4, 28, 8);
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    // Shells
    for (const s of st.shells) {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Particles
    for (const p of st.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life * 2.5);
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    ctx.restore(); // end world transform

    // Score HUD
    ctx.fillStyle = 'rgba(7, 29, 61, 0.88)';
    ctx.beginPath();
    ctx.roundRect(w / 2 - 190, 12, 380, 46, 12);
    ctx.fill();
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 22px monospace';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`P1  ${st.scores[0]}`, w / 2 - 90, 35);
    ctx.fillStyle = '#bfdbfe';
    ctx.font = '700 12px monospace';
    ctx.fillText(`FIRST TO ${st.winGoal}`, w / 2, 35);
    ctx.font = '900 22px monospace';
    ctx.fillStyle = '#fb7185';
    ctx.fillText(`${st.scores[1]}  P2`, w / 2 + 90, 35);

    if (isDual && viewPlayer !== 'single') {
      drawScreenBadge(ctx, w, `PLAYER ${viewPlayer + 1}`, st.tanks[viewPlayer].color);
    }

    if (st.roundTimer > 0) {
      drawRoundBanner(ctx, w, h, `ROUND ${st.round + 1}`, ARENAS[st.arenaIdx].name, '#60a5fa');
    } else if (st.roundOverTimer > 0 && st.roundWinner !== null) {
      const col = st.roundWinner === 0 ? '#38bdf8' : '#fb7185';
      drawRoundBanner(ctx, w, h, `PLAYER ${st.roundWinner + 1} SCORES!`, `Score ${st.scores[0]} - ${st.scores[1]}`, col);
    } else if (st.matchOver) {
      const col = st.winner === 0 ? '#38bdf8' : '#fb7185';
      drawRoundBanner(ctx, w, h, `PLAYER ${st.winner + 1} WINS!`, 'Press A for Rematch  ·  Press B for Hub', col);
    }

    drawXboxHintBar(ctx, w, h, [
      { btn: 'LS', label: 'Drive' },
      { btn: 'RS', label: 'Aim Turret' },
      { btn: 'RT', label: 'Ricochet Shell' },
      { btn: 'B', label: 'Plant Mine' },
      { btn: 'LB', label: 'Deflect Shield' },
    ], 'rgba(7, 29, 61, 0.9)');
  },
};

function spawnSparks(st, x, y, color = '#e0f2fe') {
  for (let k = 0; k < 8; k++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 140;
    st.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color, size: 3.5, life: 0.3 });
  }
}

function detonateMine(st, m, api) {
  api.audio.play('explode');
  st.shake = 12;
  st.scorch.push({ x: m.x, y: m.y, r: 34 });
  spawnSparks(st, m.x, m.y, '#fb923c');
  spawnSparks(st, m.x, m.y, '#fde047');
  for (const t of st.tanks) {
    if (t.alive && Math.hypot(t.x - m.x, t.y - m.y) < 62) {
      destroyTank(st, t, api);
    }
  }
}

function destroyTank(st, t, api) {
  t.alive = false;
  st.shake = 14;
  st.scorch.push({ x: t.x, y: t.y, r: 30 });
  api.audio.play('explode');
  api.rumble(t.id, 300, 0.85, 0.95);
  for (let k = 0; k < 24; k++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 80 + Math.random() * 220;
    st.particles.push({ x: t.x, y: t.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color: k % 2 ? '#fb923c' : '#fde047', size: 5, life: 0.55 });
  }
  const winner = 1 - t.id;
  if (st.roundWinner === null) {
    st.scores[winner]++;
    st.roundWinner = winner;
    if (st.scores[winner] >= st.winGoal) {
      st.matchOver = true;
      st.winner = winner;
      api.audio.play('win');
    } else {
      st.roundOverTimer = 2.0;
    }
  }
}
