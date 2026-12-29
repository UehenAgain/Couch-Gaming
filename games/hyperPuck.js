// games/hyperPuck.js — HYPER PUCK (Versus Futuristic Neon Air Hockey)

import { drawRoundBanner, drawXboxHintBar, drawScreenBadge } from '../core/ui.js';

// Vertical canonical rink coordinates: P1 defends BOTTOM (y > H/2), P2 defends TOP (y < H/2)
const RW = 680;
const RH = 1040;
const GOAL_W = 220;

function makePuck(x, y, vx = 0, vy = 0, bonus = false) {
  return {
    x, y, vx, vy,
    r: bonus ? 18 : 22,
    bonus,
    trail: [],
    lastHit: -1,
  };
}

export const hyperPuck = {
  id: 'hyper-puck',
  title: 'HYPER PUCK',
  mode: 'VERSUS',
  styleLabel: 'CYBER AIR HOCKEY',
  icon: '🏒',
  accent: '#22d3ee',
  cardBg: 'linear-gradient(135deg, #04121f 0%, #0e7490 50%, #f97316 100%)',
  tagline: 'Blistering futuristic air hockey with Power Dash smashes, magnet curves, and Multi-Puck orbs!',
  description: 'Fast, physical cyber-glass air hockey! First to 7 goals wins. Smash pucks with your Power Dash, bend shots with Magnet Pull, and grab mid-rink Power Orbs for Multi-Puck chaos and Giant Strikers.',
  dualPerk: '180° PERSONAL PERSPECTIVE: Monitor 1 puts P1 at the bottom shooting UP; Monitor 2 rotates 180° so P2 ALSO plays from the bottom shooting UP!',
  controls: [
    { buttons: ['LS'], action: 'Glide Striker' },
    { buttons: ['A', 'RT'], action: 'Power Dash Smash' },
    { buttons: ['B', 'LB'], action: 'Magnet Curve Pull' },
  ],

  init() {
    return {
      time: 0,
      scores: [0, 0],
      winGoal: 7,
      serveTimer: 1.1,
      goalBanner: 0,
      lastScorer: null,
      matchOver: false,
      winner: null,
      strikers: [
        { id: 0, x: RW / 2, y: RH - 140, vx: 0, vy: 0, r: 38, dashCd: 0, dashTime: 0, giantTimer: 0, magnet: false, color: '#22d3ee' },
        { id: 1, x: RW / 2, y: 140, vx: 0, vy: 0, r: 38, dashCd: 0, dashTime: 0, giantTimer: 0, magnet: false, color: '#fb923c' },
      ],
      pucks: [makePuck(RW / 2, RH / 2, 0, 0, false)],
      orb: null,
      orbTimer: 6.5,
      ripples: [],
      particles: [],
      shake: 0,
    };
  },

  update(st, pads, dt, api) {
    st.time += dt;
    st.shake = Math.max(0, st.shake - dt * 32);
    if (st.matchOver) return;

    if (st.goalBanner > 0) {
      st.goalBanner = Math.max(0, st.goalBanner - dt);
      if (st.goalBanner <= 0) {
        st.pucks = [makePuck(RW / 2, RH / 2, 0, 0, false)];
        st.strikers[0].x = RW / 2; st.strikers[0].y = RH - 140;
        st.strikers[1].x = RW / 2; st.strikers[1].y = 140;
        st.serveTimer = 0.7;
      }
      return;
    }

    if (st.serveTimer > 0) {
      st.serveTimer = Math.max(0, st.serveTimer - dt);
    }

    // Power orb spawner
    if (!st.orb) {
      st.orbTimer -= dt;
      if (st.orbTimer <= 0) {
        const kinds = ['MULTI', 'GIANT', 'HYPER'];
        st.orb = {
          x: 140 + Math.random() * (RW - 280),
          y: RH / 2 + (Math.random() - 0.5) * 180,
          kind: kinds[Math.floor(Math.random() * kinds.length)],
          r: 22,
        };
      }
    }

    // Update strikers
    for (let i = 0; i < 2; i++) {
      const s = st.strikers[i];
      const pad = pads[i];

      s.dashCd = Math.max(0, s.dashCd - dt);
      s.dashTime = Math.max(0, s.dashTime - dt);
      if (s.giantTimer > 0) {
        s.giantTimer = Math.max(0, s.giantTimer - dt);
      }
      s.r = s.giantTimer > 0 ? 54 : 38;

      // Map stick coordinates intuitively for Dual Monitor (P2 flipped 180°) vs Single Monitor (horizontal rink)
      let inX = pad.lx;
      let inY = pad.ly;
      if (api.dualMonitor) {
        if (i === 1) {
          inX = -pad.lx;
          inY = -pad.ly;
        }
      } else {
        // Single-monitor horizontal mode rotates rink -90deg (P1 left -> bottom, P2 right -> top)
        // Screen right (+lx) = toward P2 (-y in canonical); Screen down (+ly) = +x in canonical
        inX = pad.ly;
        inY = -pad.lx;
      }

      if ((api.justPressed(i, 'a') || (pad.rt > 0.5 && s.dashCd <= 0)) && s.dashCd <= 0) {
        s.dashTime = 0.16;
        s.dashCd = 0.85;
        api.audio.play('dash');
        api.rumble(i, 65, 0.35, 0.3);
      }

      s.magnet = pad.b || pad.lb;

      const speed = s.dashTime > 0 ? 1120 : 620;
      const prevX = s.x;
      const prevY = s.y;
      s.x += inX * speed * dt;
      s.y += inY * speed * dt;

      // Clamp to own half
      s.x = Math.max(20 + s.r, Math.min(RW - 20 - s.r, s.x));
      if (i === 0) {
        s.y = Math.max(RH / 2 + s.r + 4, Math.min(RH - 20 - s.r, s.y));
      } else {
        s.y = Math.max(20 + s.r, Math.min(RH / 2 - s.r - 4, s.y));
      }

      s.vx = (s.x - prevX) / dt;
      s.vy = (s.y - prevY) / dt;
    }

    // Update pucks
    for (let pi = st.pucks.length - 1; pi >= 0; pi--) {
      const p = st.pucks[pi];

      // Magnet gentle curve pull
      for (const s of st.strikers) {
        if (!s.magnet) continue;
        const dx = s.x - p.x;
        const dy = s.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 30 && d < 280) {
          p.vx += (dx / d) * 480 * dt;
          p.vy += (dy / d) * 480 * dt;
        }
      }

      // Air cushion friction
      const drag = Math.pow(0.84, dt);
      p.vx *= drag;
      p.vy *= drag;

      // Speed cap
      const spd = Math.hypot(p.vx, p.vy);
      if (spd > 1350) {
        p.vx = (p.vx / spd) * 1350;
        p.vy = (p.vy / spd) * 1350;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 14) p.trail.shift();

      // Side wall bounces
      if (p.x - p.r < 20) {
        p.x = 20 + p.r;
        p.vx = Math.abs(p.vx) * 0.94;
        api.audio.play('wallBounce');
      } else if (p.x + p.r > RW - 20) {
        p.x = RW - 20 - p.r;
        p.vx = -Math.abs(p.vx) * 0.94;
        api.audio.play('wallBounce');
      }

      // Top / Bottom walls with Goal Openings
      const inGoalX = Math.abs(p.x - RW / 2) < GOAL_W / 2 - p.r * 0.35;
      if (p.y - p.r < 20) {
        if (inGoalX) {
          if (p.y < -16) {
            scoreGoal(st, 0, pi, api);
            if (st.goalBanner > 0 || st.matchOver) return;
            continue;
          }
        } else {
          p.y = 20 + p.r;
          p.vy = Math.abs(p.vy) * 0.94;
          api.audio.play('wallBounce');
        }
      } else if (p.y + p.r > RH - 20) {
        if (inGoalX) {
          if (p.y > RH + 16) {
            scoreGoal(st, 1, pi, api);
            if (st.goalBanner > 0 || st.matchOver) return;
            continue;
          }
        } else {
          p.y = RH - 20 - p.r;
          p.vy = -Math.abs(p.vy) * 0.94;
          api.audio.play('wallBounce');
        }
      }

      // Striker collisions
      for (const s of st.strikers) {
        const dx = p.x - s.x;
        const dy = p.y - s.y;
        const dist = Math.hypot(dx, dy);
        const minD = p.r + s.r;
        if (dist > 0.001 && dist < minD) {
          const nx = dx / dist;
          const ny = dy / dist;
          p.x = s.x + nx * (minD + 1);
          p.y = s.y + ny * (minD + 1);

          const rvx = p.vx - s.vx;
          const rvy = p.vy - s.vy;
          const vn = rvx * nx + rvy * ny;
          const boost = s.dashTime > 0 ? 1.38 : 1.05;
          if (vn < 0) {
            p.vx -= (1.85 * vn) * nx;
            p.vy -= (1.85 * vn) * ny;
          }
          p.vx = (p.vx + s.vx * 0.55) * boost;
          p.vy = (p.vy + s.vy * 0.55) * boost;

          // Ensure crisp minimum bounce speed
          const newSpd = Math.hypot(p.vx, p.vy);
          if (newSpd < 340) {
            p.vx = nx * 380;
            p.vy = ny * 380;
          }

          p.lastHit = s.id;
          api.audio.play('puckHit');
          st.ripples.push({ x: p.x, y: p.y, r: 10, maxR: s.dashTime > 0 ? 110 : 60, color: s.color, life: 0.32 });
          if (s.dashTime > 0 || newSpd > 780) {
            st.shake = Math.max(st.shake, 7);
            api.rumble(s.id, 95, 0.55, 0.6);
          }
          for (let k = 0; k < 8; k++) {
            const a = Math.random() * Math.PI * 2;
            st.particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * 180, vy: Math.sin(a) * 180, color: s.color, size: 4, life: 0.28 });
          }
        }
      }

      // Power Orb pickup by puck!
      if (st.orb && Math.hypot(p.x - st.orb.x, p.y - st.orb.y) < p.r + st.orb.r) {
        const orb = st.orb;
        st.orb = null;
        st.orbTimer = 8.0;
        api.audio.play('pickup');
        if (orb.kind === 'MULTI' && st.pucks.length < 3) {
          st.pucks.push(makePuck(orb.x, orb.y, -p.vx * 0.9, p.vy * 0.9, true));
        } else if (orb.kind === 'GIANT' && p.lastHit >= 0) {
          st.strikers[p.lastHit].giantTimer = 7.5;
        } else if (orb.kind === 'HYPER') {
          p.vx *= 1.45;
          p.vy *= 1.45;
        }
      }
    }

    // Ripples & particles
    for (let i = st.ripples.length - 1; i >= 0; i--) {
      const r = st.ripples[i];
      r.life -= dt;
      r.r += (r.maxR - r.r) * Math.min(1, dt * 10);
      if (r.life <= 0) st.ripples.splice(i, 1);
    }
    for (let i = st.particles.length - 1; i >= 0; i--) {
      const pt = st.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) st.particles.splice(i, 1);
    }
  },

  render(ctx, w, h, st, viewPlayer, isDual) {
    const sx = (Math.random() - 0.5) * st.shake;
    const sy = (Math.random() - 0.5) * st.shake;

    ctx.fillStyle = '#030812';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    if (viewPlayer === 'single') {
      // Horizontal rink on single monitor (P1 Left, P2 Right)
      const scale = Math.min((w - 60) / RH, (h - 110) / RW);
      ctx.translate(w / 2 + sx, (h - 34) / 2 + sy + 10);
      ctx.scale(scale, scale);
      ctx.rotate(-Math.PI / 2);
      ctx.translate(-RW / 2, -RH / 2);
    } else {
      // Vertical rink on Dual Monitors: P1 bottom-up, P2 rotated 180deg so P2 is ALSO bottom-up!
      const scale = Math.min((w - 50) / RW, (h - 90) / RH);
      ctx.translate(w / 2 + sx, (h - 34) / 2 + sy + 6);
      ctx.scale(scale, scale);
      if (viewPlayer === 1) ctx.rotate(Math.PI);
      ctx.translate(-RW / 2, -RH / 2);
    }

    // Glossy obsidian glass rink
    ctx.fillStyle = '#071324';
    ctx.beginPath();
    ctx.roundRect(14, 14, RW - 28, RH - 28, 34);
    ctx.fill();

    // Subtle glass grid
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 40; x < RW - 20; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 20); ctx.lineTo(x, RH - 20); ctx.stroke();
    }
    for (let y = 40; y < RH - 20; y += 40) {
      ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(RW - 20, y); ctx.stroke();
    }

    // Center line & glowing face-off ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(20, RH / 2); ctx.lineTo(RW - 20, RH / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(RW / 2, RH / 2, 95, 0, Math.PI * 2); ctx.stroke();

    // Goal creases
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.5)';
    ctx.beginPath(); ctx.arc(RW / 2, 20, GOAL_W / 2, 0, Math.PI); ctx.stroke();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
    ctx.beginPath(); ctx.arc(RW / 2, RH - 20, GOAL_W / 2, Math.PI, Math.PI * 2); ctx.stroke();

    // Outer neon bumper rails (with goal gaps)
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#38bdf8';
    ctx.strokeRect(18, 18, RW - 36, RH - 36);

    // Goal mouths
    ctx.fillStyle = '#030812';
    ctx.fillRect(RW / 2 - GOAL_W / 2, 6, GOAL_W, 20);
    ctx.fillRect(RW / 2 - GOAL_W / 2, RH - 26, GOAL_W, 20);
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(RW / 2 - GOAL_W / 2, 18); ctx.lineTo(RW / 2 + GOAL_W / 2, 18); ctx.stroke();
    ctx.strokeStyle = '#22d3ee';
    ctx.beginPath(); ctx.moveTo(RW / 2 - GOAL_W / 2, RH - 18); ctx.lineTo(RW / 2 + GOAL_W / 2, RH - 18); ctx.stroke();

    // Power Orb
    if (st.orb) {
      const pulse = 1 + Math.sin(st.time * 7) * 0.14;
      ctx.save();
      ctx.translate(st.orb.x, st.orb.y);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.beginPath(); ctx.arc(0, 0, st.orb.r + 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.orb.kind, 0, 1);
      ctx.restore();
    }

    // Impact ripples
    for (const r of st.ripples) {
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.life * 3);
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Strikers
    for (const s of st.strikers) {
      ctx.save();
      ctx.translate(s.x, s.y);
      if (s.magnet) {
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, s.r + 22, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.shadowColor = s.color;
      ctx.shadowBlur = s.dashTime > 0 ? 30 : 16;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(0, 0, s.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(0, 0, s.r * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Pucks & electric trails
    for (const p of st.pucks) {
      for (let i = 1; i < p.trail.length; i++) {
        ctx.strokeStyle = p.bonus ? '#facc15' : '#e2e8f0';
        ctx.globalAlpha = (i / p.trail.length) * 0.45;
        ctx.lineWidth = p.r * 1.1 * (i / p.trail.length);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
        ctx.lineTo(p.trail[i].x, p.trail[i].y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.shadowColor = p.bonus ? '#facc15' : '#ffffff';
      ctx.shadowBlur = 18;
      ctx.fillStyle = p.bonus ? '#facc15' : '#f8fafc';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.52, 0, Math.PI * 2); ctx.stroke();
    }

    // Particles
    for (const pt of st.particles) {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = Math.max(0, pt.life * 3);
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    ctx.restore(); // end rink transform

    // Scoreboard HUD
    ctx.fillStyle = 'rgba(3, 8, 18, 0.85)';
    ctx.beginPath();
    ctx.roundRect(w / 2 - 190, 12, 380, 48, 14);
    ctx.fill();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillStyle = '#22d3ee';
    ctx.fillText(`P1  ${st.scores[0]}`, w / 2 - 96, 36);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 12px "Segoe UI", sans-serif';
    ctx.fillText(`FIRST TO ${st.winGoal}`, w / 2, 36);
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillStyle = '#fb923c';
    ctx.fillText(`${st.scores[1]}  P2`, w / 2 + 96, 36);

    if (isDual && viewPlayer !== 'single') {
      drawScreenBadge(ctx, w, `PLAYER ${viewPlayer + 1}`, st.strikers[viewPlayer].color);
    }

    if (st.goalBanner > 0 && st.lastScorer !== null) {
      const col = st.lastScorer === 0 ? '#22d3ee' : '#fb923c';
      drawRoundBanner(ctx, w, h, 'GOAL!!', `PLAYER ${st.lastScorer + 1} SCORES! (${st.scores[0]} - ${st.scores[1]})`, col);
    } else if (st.matchOver) {
      const col = st.winner === 0 ? '#22d3ee' : '#fb923c';
      drawRoundBanner(ctx, w, h, `PLAYER ${st.winner + 1} WINS!`, 'Press A for Rematch  ·  Press B for Hub', col);
    }

    drawXboxHintBar(ctx, w, h, [
      { btn: 'LS', label: 'Move Striker' },
      { btn: 'A', label: 'Power Dash Smash' },
      { btn: 'B', label: 'Magnet Curve' },
      { btn: '☰', label: 'Pause' },
    ], 'rgba(3, 8, 18, 0.88)');
  },
};

function scoreGoal(st, scorer, puckIdx, api) {
  const puck = st.pucks[puckIdx];
  st.scores[scorer]++;
  st.lastScorer = scorer;
  st.shake = 16;
  api.audio.play('goal');
  api.rumble(0, 220, 0.7, 0.8);
  api.rumble(1, 220, 0.7, 0.8);

  if (st.scores[scorer] >= st.winGoal) {
    st.matchOver = true;
    st.winner = scorer;
    api.audio.play('win');
  } else if (puck.bonus && st.pucks.length > 1) {
    st.pucks.splice(puckIdx, 1);
  } else {
    st.goalBanner = 1.5;
  }
}
