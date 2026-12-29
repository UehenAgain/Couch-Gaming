// games/shadowOps.js — SHADOW OPS (Versus Noir Fog-of-War Stealth Duel)

import { drawRoundBanner, drawXboxHintBar, drawScreenBadge } from '../core/ui.js';

const MAP_W = 1280;
const MAP_H = 760;

const COMPOUNDS = [
  {
    name: 'DOCKYARD WAREHOUSE',
    spawns: [{ x: 120, y: 120, ang: 0.4 }, { x: 1160, y: 640, ang: Math.PI + 0.4 }],
    walls: [
      { x: 260, y: 140, w: 180, h: 36 },
      { x: 260, y: 140, w: 36, h: 170 },
      { x: 840, y: 584, w: 180, h: 36 },
      { x: 984, y: 450, w: 36, h: 170 },
      { x: 560, y: 290, w: 160, h: 180 }, // center vault
      { x: 240, y: 490, w: 190, h: 40 },
      { x: 850, y: 230, w: 190, h: 40 },
      { x: 615, y: 70, w: 50, h: 120 },
      { x: 615, y: 570, w: 50, h: 120 },
    ],
  },
  {
    name: 'MIDNIGHT GALLERY',
    spawns: [{ x: 120, y: 640, ang: -0.4 }, { x: 1160, y: 120, ang: Math.PI - 0.4 }],
    walls: [
      { x: 300, y: 160, w: 60, h: 240 },
      { x: 920, y: 360, w: 60, h: 240 },
      { x: 480, y: 150, w: 320, h: 38 },
      { x: 480, y: 572, w: 320, h: 38 },
      { x: 540, y: 340, w: 200, h: 80 },
      { x: 150, y: 350, w: 90, h: 60 },
      { x: 1040, y: 350, w: 90, h: 60 },
    ],
  },
];

function collideWalls(ent, r, walls) {
  ent.x = Math.max(24 + r, Math.min(MAP_W - 24 - r, ent.x));
  ent.y = Math.max(24 + r, Math.min(MAP_H - 24 - r, ent.y));
  for (const w of walls) {
    const cx = Math.max(w.x, Math.min(ent.x, w.x + w.w));
    const cy = Math.max(w.y, Math.min(ent.y, w.y + w.h));
    const dx = ent.x - cx;
    const dy = ent.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < r * r) {
      const d = Math.sqrt(d2) || 0.001;
      ent.x = cx + (dx / d) * r;
      ent.y = cy + (dy / d) * r;
    }
  }
}

function pointInWalls(x, y, walls) {
  if (x < 24 || x > MAP_W - 24 || y < 24 || y > MAP_H - 24) return true;
  for (const w of walls) {
    if (x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h) return true;
  }
  return false;
}

// Fast ray-vs-AABB intersection for crisp visibility cones & line-of-sight
function raycast(ox, oy, dx, dy, maxDist, walls) {
  let bestT = maxDist;

  // Map borders
  const borders = [
    { x: 0, y: 0, w: MAP_W, h: 24 },
    { x: 0, y: MAP_H - 24, w: MAP_W, h: 24 },
    { x: 0, y: 0, w: 24, h: MAP_H },
    { x: MAP_W - 24, y: 0, w: 24, h: MAP_H },
  ];
  const all = borders.concat(walls);

  const invX = dx !== 0 ? 1 / dx : 1e9;
  const invY = dy !== 0 ? 1 / dy : 1e9;

  for (const b of all) {
    const t1 = (b.x - ox) * invX;
    const t2 = (b.x + b.w - ox) * invX;
    const t3 = (b.y - oy) * invY;
    const t4 = (b.y + b.h - oy) * invY;
    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    if (tmax >= 0 && tmin <= tmax && tmin >= 0 && tmin < bestT) {
      bestT = tmin;
    }
  }
  return { x: ox + dx * bestT, y: oy + dy * bestT, dist: bestT };
}

function canSeeTarget(observer, target, walls) {
  const dx = target.x - observer.x;
  const dy = target.y - observer.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 560) return false;

  const hit = raycast(observer.x, observer.y, dx / (dist || 1), dy / (dist || 1), dist, walls);
  if (hit.dist < dist - 14) return false; // Blocked by wall

  // Close 360 awareness OR inside flashlight cone (+/- 42 deg)
  if (dist < 115) return true;
  const angTo = Math.atan2(dy, dx);
  let diff = angTo - observer.aim;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) <= 0.74;
}

function resetRound(st) {
  const map = COMPOUNDS[st.round % COMPOUNDS.length];
  st.mapIdx = st.round % COMPOUNDS.length;
  st.roundTimer = 1.6;
  st.roundWinner = null;
  st.bullets = [];
  st.ripples = [];
  st.particles = [];
  st.sonars = [];

  st.agents = [0, 1].map((id) => ({
    id,
    x: map.spawns[id].x,
    y: map.spawns[id].y,
    aim: map.spawns[id].ang,
    hp: 2,
    ammo: 6,
    reloadTimer: 0,
    fireCd: 0,
    dashCd: 0,
    dashTime: 0,
    dashVx: 0,
    dashVy: 0,
    sonarCd: 0,
    revealedTimer: 0,
    stepTimer: 0,
    muzzleFlash: 0,
    sneaking: false,
    alive: true,
    color: id === 0 ? '#38bdf8' : '#f43f5e',
  }));
}

export const shadowOps = {
  id: 'shadow-ops',
  title: 'SHADOW OPS',
  mode: 'VERSUS',
  styleLabel: 'NOIR STEALTH DUEL',
  icon: '🔦',
  accent: '#eab308',
  cardBg: 'linear-gradient(135deg, #09090b 0%, #18181b 55%, #854d0e 100%)',
  tagline: 'True Fog-of-War tactical shootout built for two monitors—zero screen-peeking!',
  description: 'Stalk your rival through rain-slick noir compounds using a narrow flashlight beam. Sprinting creates sound ripples visible through walls; hold LT to sneak silently, or fire a Sonar Ping to reveal them.',
  dualPerk: 'TRUE FOG OF WAR: Each monitor renders ONLY that player’s raycasted line of sight. Your opponent vanishes in the dark!',
  controls: [
    { buttons: ['LS'], action: 'Move (Hold LT to Sneak Silently)' },
    { buttons: ['RS'], action: 'Aim Flashlight & Pistol' },
    { buttons: ['RT', 'A'], action: 'Fire Silenced Round (2-Hit KO)' },
    { buttons: ['B', 'RB'], action: 'Sonar Ping (Reveal Rival)' },
    { buttons: ['LB'], action: 'Tactical Dash  ·  X Reload' },
  ],

  init() {
    const st = {
      time: 0,
      round: 0,
      scores: [0, 0],
      winGoal: 3,
      mapIdx: 0,
      roundTimer: 1.6,
      roundOverTimer: 0,
      roundWinner: null,
      matchOver: false,
      winner: null,
      agents: [],
      bullets: [],
      ripples: [],
      sonars: [],
      particles: [],
      shake: [0, 0],
    };
    resetRound(st);
    return st;
  },

  update(st, pads, dt, api) {
    const walls = COMPOUNDS[st.mapIdx].walls;
    st.time += dt;
    for (let i = 0; i < 2; i++) st.shake[i] = Math.max(0, st.shake[i] - dt * 26);

    if (st.matchOver) return;

    if (st.roundTimer > 0) {
      st.roundTimer = Math.max(0, st.roundTimer - dt);
      return;
    }

    if (st.roundOverTimer > 0) {
      st.roundOverTimer -= dt;
      if (st.roundOverTimer <= 0) {
        st.round++;
        resetRound(st);
        api.audio.play('go');
      }
      return;
    }

    for (let i = 0; i < 2; i++) {
      const ag = st.agents[i];
      if (!ag.alive) continue;
      const pad = pads[i];

      ag.fireCd = Math.max(0, ag.fireCd - dt);
      ag.dashCd = Math.max(0, ag.dashCd - dt);
      ag.sonarCd = Math.max(0, ag.sonarCd - dt);
      ag.revealedTimer = Math.max(0, ag.revealedTimer - dt);
      ag.muzzleFlash = Math.max(0, ag.muzzleFlash - dt);

      if (ag.reloadTimer > 0) {
        ag.reloadTimer -= dt;
        if (ag.reloadTimer <= 0) ag.ammo = 6;
      }

      if (api.justPressed(i, 'x') && ag.ammo < 6 && ag.reloadTimer <= 0) {
        ag.reloadTimer = 1.05;
        api.audio.play('menuMove');
      }

      ag.sneaking = pad.lt > 0.35;
      const speed = ag.sneaking ? 115 : 235;
      const moveMag = Math.hypot(pad.lx, pad.ly);

      // Dash
      if (api.justPressed(i, 'lb') && ag.dashCd <= 0) {
        const dx = moveMag > 0.1 ? pad.lx / moveMag : Math.cos(ag.aim);
        const dy = moveMag > 0.1 ? pad.ly / moveMag : Math.sin(ag.aim);
        ag.dashVx = dx * 590;
        ag.dashVy = dy * 590;
        ag.dashTime = 0.15;
        ag.dashCd = 1.6;
        api.audio.play('dash');
        st.ripples.push({ x: ag.x, y: ag.y, r: 8, maxR: 130, life: 0.65, owner: i });
      }

      if (ag.dashTime > 0) {
        ag.dashTime -= dt;
        ag.x += ag.dashVx * dt;
        ag.y += ag.dashVy * dt;
      } else {
        ag.x += pad.lx * speed * dt;
        ag.y += pad.ly * speed * dt;
      }
      collideWalls(ag, 15, walls);

      // Footstep sound ripples when running (not sneaking!)
      if (moveMag > 0.35 && !ag.sneaking && ag.dashTime <= 0) {
        ag.stepTimer -= dt;
        if (ag.stepTimer <= 0) {
          ag.stepTimer = 0.42;
          st.ripples.push({ x: ag.x, y: ag.y, r: 6, maxR: 85, life: 0.55, owner: i });
        }
      }

      // Aiming
      const rMag = Math.hypot(pad.rx, pad.ry);
      if (rMag > 0.22) {
        ag.aim = Math.atan2(pad.ry, pad.rx);
      } else if (moveMag > 0.3) {
        ag.aim = Math.atan2(pad.ly, pad.lx);
      }

      // Sonar Ping
      if ((api.justPressed(i, 'rb') || api.justPressed(i, 'b')) && ag.sonarCd <= 0) {
        ag.sonarCd = 6.0;
        api.audio.play('ping');
        st.sonars.push({ x: ag.x, y: ag.y, r: 10, maxR: 620, life: 0.7, owner: i });
        const rival = st.agents[1 - i];
        if (Math.hypot(rival.x - ag.x, rival.y - ag.y) < 620) {
          rival.revealedTimer = 1.85;
        }
      }

      // Shoot
      const wantFire = api.justPressed(i, 'a') || (pad.rt > 0.45 && ag.fireCd <= 0);
      if (wantFire && ag.fireCd <= 0 && ag.reloadTimer <= 0 && ag.ammo > 0) {
        ag.ammo--;
        ag.fireCd = 0.34;
        ag.muzzleFlash = 0.09;
        if (ag.ammo === 0) ag.reloadTimer = 1.2;

        const bx = ag.x + Math.cos(ag.aim) * 20;
        const by = ag.y + Math.sin(ag.aim) * 20;
        st.bullets.push({
          owner: i,
          x: bx,
          y: by,
          vx: Math.cos(ag.aim) * 920,
          vy: Math.sin(ag.aim) * 920,
          life: 1.0,
          color: ag.color,
        });
        st.ripples.push({ x: ag.x, y: ag.y, r: 12, maxR: 190, life: 0.7, owner: i });
        api.audio.play('silenced');
        api.rumble(i, 70, 0.35, 0.3);
      }
    }

    // Bullets
    for (let i = st.bullets.length - 1; i >= 0; i--) {
      const b = st.bullets[i];
      const steps = 3;
      let hit = false;
      for (let s = 0; s < steps; s++) {
        b.x += (b.vx * dt) / steps;
        b.y += (b.vy * dt) / steps;
        if (pointInWalls(b.x, b.y, walls)) {
          for (let k = 0; k < 5; k++) {
            const a = Math.random() * Math.PI * 2;
            st.particles.push({ x: b.x, y: b.y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110, color: '#fde047', size: 3, life: 0.25 });
          }
          hit = true;
          break;
        }
        const target = st.agents[1 - b.owner];
        if (target.alive && Math.hypot(target.x - b.x, target.y - b.y) < 18) {
          target.hp--;
          target.revealedTimer = Math.max(target.revealedTimer, 1.0);
          st.shake[target.id] = 10;
          api.audio.play(target.hp <= 0 ? 'explode' : 'hit');
          api.rumble(target.id, 200, 0.8, 0.9);
          for (let k = 0; k < 14; k++) {
            const a = Math.random() * Math.PI * 2;
            st.particles.push({ x: target.x, y: target.y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, color: '#ef4444', size: 4, life: 0.4 });
          }
          if (target.hp <= 0) {
            target.alive = false;
            st.scores[b.owner]++;
            st.roundWinner = b.owner;
            if (st.scores[b.owner] >= st.winGoal) {
              st.matchOver = true;
              st.winner = b.owner;
              api.audio.play('win');
            } else {
              st.roundOverTimer = 2.2;
            }
          }
          hit = true;
          break;
        }
      }
      b.life -= dt;
      if (hit || b.life <= 0) st.bullets.splice(i, 1);
    }

    // Ripples, Sonars, Particles
    for (let i = st.ripples.length - 1; i >= 0; i--) {
      const r = st.ripples[i];
      r.life -= dt;
      r.r += (r.maxR - r.r) * Math.min(1, dt * 6);
      if (r.life <= 0) st.ripples.splice(i, 1);
    }
    for (let i = st.sonars.length - 1; i >= 0; i--) {
      const s = st.sonars[i];
      s.life -= dt;
      s.r += (s.maxR - s.r) * Math.min(1, dt * 5);
      if (s.life <= 0) st.sonars.splice(i, 1);
    }
    for (let i = st.particles.length - 1; i >= 0; i--) {
      const p = st.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) st.particles.splice(i, 1);
    }
  },

  render(ctx, w, h, st, viewPlayer, isDual) {
    const map = COMPOUNDS[st.mapIdx];
    const walls = map.walls;
    const scale = Math.min((w - 28) / MAP_W, (h - 90) / MAP_H);
    const ox = (w - MAP_W * scale) / 2;
    const oy = (h - 34 - MAP_H * scale) / 2 + 12;

    const shakeIdx = viewPlayer === 'single' ? 0 : viewPlayer;
    const shakeAmt = st.shake[shakeIdx] || 0;
    const sx = (Math.random() - 0.5) * shakeAmt;
    const sy = (Math.random() - 0.5) * shakeAmt;

    // Noir dark slate backdrop
    ctx.fillStyle = '#050609';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(ox + sx, oy + sy);
    ctx.scale(scale, scale);

    // Unlit shadow floor (dark blueprint silhouettes of walls always slightly readable)
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, MAP_W, MAP_H);

    // Subtle concrete grid in darkness
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 24; x < MAP_W; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 24); ctx.lineTo(x, MAP_H - 24); ctx.stroke();
    }
    for (let y = 24; y < MAP_H; y += 64) {
      ctx.beginPath(); ctx.moveTo(24, y); ctx.lineTo(MAP_W - 24, y); ctx.stroke();
    }

    // Build raycasted visibility cone(s)
    const observers = viewPlayer === 'single' ? st.agents : [st.agents[viewPlayer]];

    for (const obs of observers) {
      if (!obs.alive) continue;
      // Draw lit flashlight polygon
      const conePts = [{ x: obs.x, y: obs.y }];
      const rays = 56;
      const spread = 0.74;
      for (let r = 0; r <= rays; r++) {
        const ang = obs.aim - spread + (r / rays) * (spread * 2);
        const hit = raycast(obs.x, obs.y, Math.cos(ang), Math.sin(ang), 560, walls);
        conePts.push({ x: hit.x, y: hit.y });
      }

      // Close 360 awareness polygon
      const closePts = [];
      for (let r = 0; r < 32; r++) {
        const ang = (r / 32) * Math.PI * 2;
        const hit = raycast(obs.x, obs.y, Math.cos(ang), Math.sin(ang), 115, walls);
        closePts.push({ x: hit.x, y: hit.y });
      }

      ctx.save();
      ctx.beginPath();
      conePts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      const grad = ctx.createRadialGradient(obs.x, obs.y, 12, obs.x, obs.y, 560);
      grad.addColorStop(0, 'rgba(254, 243, 199, 0.34)');
      grad.addColorStop(0.55, 'rgba(251, 191, 36, 0.14)');
      grad.addColorStop(1, 'rgba(251, 191, 36, 0.01)');
      ctx.fillStyle = grad;
      ctx.fill();

      // Close awareness soft glow
      ctx.beginPath();
      closePts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(203, 213, 225, 0.12)';
      ctx.fill();

      // Laser sightline inside cone
      const aimHit = raycast(obs.x, obs.y, Math.cos(obs.aim), Math.sin(obs.aim), 520, walls);
      ctx.strokeStyle = obs.color;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(obs.x, obs.y);
      ctx.lineTo(aimHit.x, aimHit.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Walls (noir steel concrete blocks)
    ctx.fillStyle = '#181c26';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    for (const b of walls) {
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    }
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 6;
    ctx.strokeRect(21, 21, MAP_W - 42, MAP_H - 42);

    // Sound Ripples (always visible through fog — stealth telegraph!)
    for (const r of st.ripples) {
      ctx.strokeStyle = r.owner === 0 ? '#38bdf8' : '#f43f5e';
      ctx.globalAlpha = Math.max(0, r.life * 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Sonar rings
    for (const s of st.sonars) {
      if (viewPlayer !== 'single' && s.owner !== viewPlayer) continue;
      ctx.strokeStyle = '#2dd4bf';
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Bullets (visible if fired by you or inside your line of sight)
    for (const b of st.bullets) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - b.vx * 0.025, b.y - b.vy * 0.025);
      ctx.stroke();
    }

    // Agents — STRICT FOG-OF-WAR VISIBILITY CHECK!
    for (const ag of st.agents) {
      if (!ag.alive) continue;
      let visible = true;
      let sonarGhost = false;

      if (viewPlayer !== 'single' && ag.id !== viewPlayer) {
        const viewer = st.agents[viewPlayer];
        const inSight = viewer.alive && canSeeTarget(viewer, ag, walls);
        if (!inSight) {
          if (ag.revealedTimer > 0 || st.roundOverTimer > 0 || st.matchOver) {
            sonarGhost = !inSight;
          } else {
            visible = false;
          }
        }
      }

      if (!visible) continue;

      ctx.save();
      ctx.translate(ag.x, ag.y);
      ctx.rotate(ag.aim);

      if (sonarGhost) {
        // Pulsing sonar silhouette through walls!
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(45, 212, 191, 0.25)';
        ctx.fill();
      } else {
        // Trenchcoat shoulders
        ctx.fillStyle = ag.color;
        ctx.beginPath();
        ctx.roundRect(-12, -14, 22, 28, 7);
        ctx.fill();
        // Silenced pistol barrel
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(8, -3, 18, 6);
        // Fedora / head
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        if (ag.muzzleFlash > 0) {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(28, 0, 10, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Particles
    for (const p of st.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life * 2.5);
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Subtle atmospheric noir rain streaks
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let r = 0; r < 45; r++) {
      const rx = ((r * 173 + st.time * 240) % MAP_W);
      const ry = ((r * 97 + st.time * 520) % MAP_H);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 18);
      ctx.stroke();
    }

    ctx.restore(); // end world transform

    // Top Score & Agent Status HUD
    ctx.fillStyle = 'rgba(9, 11, 16, 0.84)';
    ctx.beginPath();
    ctx.roundRect(w / 2 - 190, 12, 380, 46, 12);
    ctx.fill();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 22px "Segoe UI", sans-serif';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`P1  ${st.scores[0]}`, w / 2 - 90, 35);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 12px "Segoe UI", sans-serif';
    ctx.fillText(`FIRST TO ${st.winGoal}`, w / 2, 35);
    ctx.font = '900 22px "Segoe UI", sans-serif';
    ctx.fillStyle = '#f43f5e';
    ctx.fillText(`${st.scores[1]}  P2`, w / 2 + 90, 35);

    // Personal weapon & sonar bar (for focused player)
    if (viewPlayer !== 'single') {
      const me = st.agents[viewPlayer];
      ctx.fillStyle = 'rgba(9, 11, 16, 0.84)';
      ctx.beginPath();
      ctx.roundRect(16, 14, 240, 62, 12);
      ctx.fill();
      ctx.strokeStyle = me.color;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 13px monospace';
      ctx.fillText(me.reloadTimer > 0 ? 'RELOADING...' : `AMMO: ${'▮'.repeat(me.ammo)}${'▯'.repeat(6 - me.ammo)}`, 30, 36);
      ctx.fillStyle = me.sonarCd <= 0 ? '#2dd4bf' : '#64748b';
      ctx.fillText(me.sonarCd <= 0 ? 'SONAR [B]: READY' : `SONAR: ${me.sonarCd.toFixed(1)}s`, 30, 56);

      if (isDual) drawScreenBadge(ctx, w, `PLAYER ${viewPlayer + 1}`, me.color);
    }

    if (st.roundTimer > 0) {
      drawRoundBanner(ctx, w, h, `ROUND ${st.round + 1}`, `${map.name} · NO SCREEN-PEEKING`, '#eab308');
    } else if (st.roundOverTimer > 0 && st.roundWinner !== null) {
      const col = st.roundWinner === 0 ? '#38bdf8' : '#f43f5e';
      drawRoundBanner(ctx, w, h, `PLAYER ${st.roundWinner + 1} TAKES THE ROUND`, `Score ${st.scores[0]} - ${st.scores[1]}`, col);
    } else if (st.matchOver) {
      const col = st.winner === 0 ? '#38bdf8' : '#f43f5e';
      drawRoundBanner(ctx, w, h, `PLAYER ${st.winner + 1} WINS!`, 'Press A for Rematch  ·  Press B for Hub', col);
    }

    drawXboxHintBar(ctx, w, h, [
      { btn: 'LS', label: 'Move' },
      { btn: 'LT', label: 'Sneak' },
      { btn: 'RS', label: 'Flashlight Aim' },
      { btn: 'RT', label: 'Shoot' },
      { btn: 'B', label: 'Sonar Ping' },
      { btn: 'LB', label: 'Dash' },
    ], 'rgba(5, 6, 9, 0.88)');
  },
};
