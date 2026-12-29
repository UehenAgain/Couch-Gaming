// games/neonDrift.js — NEON DRIFT (Versus Synthwave Top-Down Arcade Racer)

import { drawRoundBanner, drawXboxHintBar, drawScreenBadge } from '../core/ui.js';

const TRACK_DEFS = [
  {
    name: 'NEON GRAND PRIX',
    width: 190,
    pts: [
      [0, -480], [520, -480], [820, -240], [740, 120],
      [420, 220], [580, 520], [180, 620], [-240, 440],
      [-580, 540], [-840, 240], [-740, -180], [-440, -440],
    ],
  },
  {
    name: 'CYBER HAIRPINS',
    width: 180,
    pts: [
      [0, -560], [640, -520], [860, -140], [420, -40],
      [820, 260], [540, 620], [0, 460], [-540, 620],
      [-860, 240], [-420, 40], [-820, -240], [-520, -540],
    ],
  },
];

function buildSmoothTrack(ctrlPts, samplesPerSeg = 14) {
  const n = ctrlPts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrlPts[(i - 1 + n) % n];
    const p1 = ctrlPts[i];
    const p2 = ctrlPts[(i + 1) % n];
    const p3 = ctrlPts[(i + 2) % n];
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push({ x, y });
    }
  }
  return out;
}

const PREBUILT_TRACKS = TRACK_DEFS.map((td) => {
  const spine = buildSmoothTrack(td.pts, 14);
  const boostPads = [14, 54, 96, 134].map((idx) => {
    const a = spine[idx % spine.length];
    const b = spine[(idx + 1) % spine.length];
    return { x: a.x, y: a.y, angle: Math.atan2(b.y - a.y, b.x - a.x) };
  });
  const orbSpots = [28, 74, 118, 152].map((idx) => spine[idx % spine.length]);
  return { ...td, spine, boostPads, orbSpots };
});

function closestSpineIndex(spine, x, y) {
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < spine.length; i++) {
    const dx = spine[i].x - x;
    const dy = spine[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  return { idx: best, dist: Math.sqrt(bestD2) };
}

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

let trackRotate = 0;

export const neonDrift = {
  id: 'neon-drift',
  title: 'NEON DRIFT',
  mode: 'VERSUS',
  styleLabel: 'SYNTHWAVE RACER',
  icon: '🏎️',
  accent: '#00f5ff',
  cardBg: 'linear-gradient(135deg, #090322 0%, #2b074c 48%, #ff2a85 100%)',
  tagline: 'Drift glowing cyber circuits, charge nitro, and blast past your rival.',
  description: 'High-speed top-down synthwave arcade racing across wide neon circuits. Hold drift through tight corners to charge your Nitro meter, hit boost chevrons, and unleash EMP shockwaves.',
  dualPerk: 'Each player gets a dedicated full-screen chasing camera + personal HUD & mini-map—zero cramped split-screen!',
  controls: [
    { buttons: ['LS'], action: 'Steer Car' },
    { buttons: ['RT'], action: 'Accelerate (or A)' },
    { buttons: ['LT'], action: 'Brake / Reverse' },
    { buttons: ['B', 'RB'], action: 'Drift & Charge Nitro' },
    { buttons: ['X', 'LB'], action: 'Fire Nitro / EMP Pickup' },
  ],

  init() {
    const trackIdx = trackRotate % PREBUILT_TRACKS.length;
    trackRotate++;
    const tr = PREBUILT_TRACKS[trackIdx];
    const startA = tr.spine[0];
    const startB = tr.spine[1];
    const heading = Math.atan2(startB.y - startA.y, startB.x - startA.x);
    const perpX = -Math.sin(heading);
    const perpY = Math.cos(heading);

    const makeCar = (id, offset, color, glow) => ({
      id,
      x: startA.x + perpX * offset - Math.cos(heading) * 32,
      y: startA.y + perpY * offset - Math.sin(heading) * 32,
      vx: 0,
      vy: 0,
      angle: heading,
      speed: 0,
      nitro: 55,
      boosting: 0,
      drifting: false,
      empSlow: 0,
      pickup: null, // 'emp' | 'turbo'
      lap: 1,
      maxIdx: 0,
      spineIdx: 0,
      progress: 0,
      finishTime: null,
      color,
      glow,
      skids: [],
    });

    return {
      trackIdx,
      totalLaps: 3,
      time: 0,
      countdown: 3.2,
      lastCountInt: 4,
      matchOver: false,
      winner: null,
      cars: [
        makeCar(0, -36, '#00f5ff', '#38bdf8'),
        makeCar(1, 36, '#ff2a85', '#fb7185'),
      ],
      orbs: tr.orbSpots.map((p, i) => ({ x: p.x, y: p.y, active: true, respawn: 0, kind: i % 2 === 0 ? 'turbo' : 'emp' })),
      particles: [],
      pulses: [],
      shake: [0, 0],
    };
  },

  update(st, pads, dt, api) {
    const tr = PREBUILT_TRACKS[st.trackIdx];
    const spine = tr.spine;
    const N = spine.length;
    st.time += dt;

    for (let i = 0; i < 2; i++) st.shake[i] = Math.max(0, st.shake[i] - dt * 28);

    // Countdown sequence
    if (st.countdown > 0) {
      st.countdown -= dt;
      const curInt = Math.ceil(st.countdown);
      if (curInt < st.lastCountInt && curInt > 0) {
        st.lastCountInt = curInt;
        api.audio.play('countdown');
      }
      if (st.countdown <= 0) {
        st.countdown = 0;
        api.audio.play('go');
        api.rumble(0, 140, 0.4, 0.5);
        api.rumble(1, 140, 0.4, 0.5);
      }
      return;
    }

    // Update orbs
    for (const orb of st.orbs) {
      if (!orb.active) {
        orb.respawn -= dt;
        if (orb.respawn <= 0) orb.active = true;
      }
    }

    // Update cars
    for (let i = 0; i < 2; i++) {
      const car = st.cars[i];
      const pad = pads[i];

      const throttle = Math.max(pad.rt, pad.a ? 1 : 0);
      const brake = pad.lt;
      const steer = Math.abs(pad.lx) > 0.05 ? pad.lx : (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
      const wantDrift = pad.b || pad.rb;
      const wantUse = api.justPressed(i, 'x') || api.justPressed(i, 'lb');

      if (car.empSlow > 0) car.empSlow = Math.max(0, car.empSlow - dt);
      if (car.boosting > 0) car.boosting = Math.max(0, car.boosting - dt);

      // Use pickup or nitro
      if (wantUse && !st.matchOver) {
        if (car.pickup === 'emp') {
          car.pickup = null;
          const other = st.cars[1 - i];
          const d = Math.hypot(other.x - car.x, other.y - car.y);
          st.pulses.push({ x: car.x, y: car.y, r: 20, maxR: 380, color: '#facc15', life: 0.45 });
          api.audio.play('ping');
          if (d < 420) {
            other.empSlow = 2.1;
            st.shake[1 - i] = 10;
            api.rumble(1 - i, 260, 0.8, 0.9);
          }
        } else if (car.pickup === 'turbo') {
          car.pickup = null;
          car.boosting = 1.45;
          car.nitro = Math.min(100, car.nitro + 30);
          api.audio.play('boost');
          st.shake[i] = 6;
          api.rumble(i, 160, 0.5, 0.6);
        } else if (car.nitro >= 30) {
          car.nitro -= 30;
          car.boosting = 1.0;
          api.audio.play('boost');
          st.shake[i] = 5;
          api.rumble(i, 120, 0.4, 0.5);
        }
      }

      const fwdX = Math.cos(car.angle);
      const fwdY = Math.sin(car.angle);
      const rightX = -fwdY;
      const rightY = fwdX;

      let fwdSpeed = car.vx * fwdX + car.vy * fwdY;
      let latSpeed = car.vx * rightX + car.vy * rightY;

      car.drifting = wantDrift && Math.abs(fwdSpeed) > 170 && Math.abs(steer) > 0.2;

      const maxSpd = (car.boosting > 0 ? 790 : 540) * (car.empSlow > 0 ? 0.58 : 1);
      const accel = (car.boosting > 0 ? 920 : 610) * (car.empSlow > 0 ? 0.6 : 1);

      if (throttle > 0.05) fwdSpeed += throttle * accel * dt;
      if (brake > 0.05) fwdSpeed -= brake * 540 * dt;
      if (car.boosting > 0) fwdSpeed += 380 * dt;

      // Rolling drag
      fwdSpeed *= Math.pow(0.42, dt);
      fwdSpeed = Math.max(-180, Math.min(maxSpd, fwdSpeed));

      // Turning
      const speedFactor = Math.min(1, Math.abs(fwdSpeed) / 140);
      const turnRate = (car.drifting ? 3.55 : 2.65) * (fwdSpeed >= -10 ? 1 : -1);
      car.angle = normAngle(car.angle + steer * turnRate * speedFactor * dt);

      // Lateral grip (lower when drifting = slick drift slide)
      const grip = car.drifting ? 2.4 : 8.5;
      latSpeed *= Math.max(0, 1 - grip * dt);

      if (car.drifting) {
        car.nitro = Math.min(100, car.nitro + 26 * dt);
        if (Math.random() < 0.45) {
          st.particles.push({
            x: car.x - fwdX * 16 + (Math.random() - 0.5) * 10,
            y: car.y - fwdY * 16 + (Math.random() - 0.5) * 10,
            vx: -fwdX * 60 + (Math.random() - 0.5) * 60,
            vy: -fwdY * 60 + (Math.random() - 0.5) * 60,
            color: car.color,
            size: 3.5,
            life: 0.32,
          });
        }
      } else {
        car.nitro = Math.min(100, car.nitro + 4 * dt);
      }

      if (car.boosting > 0 && Math.random() < 0.7) {
        st.particles.push({
          x: car.x - fwdX * 20,
          y: car.y - fwdY * 20,
          vx: -fwdX * 140 + (Math.random() - 0.5) * 50,
          vy: -fwdY * 140 + (Math.random() - 0.5) * 50,
          color: '#facc15',
          size: 5,
          life: 0.25,
        });
      }

      const nFwdX = Math.cos(car.angle);
      const nFwdY = Math.sin(car.angle);
      const nRightX = -nFwdY;
      const nRightY = nFwdX;

      car.vx = nFwdX * fwdSpeed + nRightX * latSpeed;
      car.vy = nFwdY * fwdSpeed + nRightY * latSpeed;
      car.x += car.vx * dt;
      car.y += car.vy * dt;
      car.speed = Math.hypot(car.vx, car.vy);

      // Keep car inside neon track barriers
      const cl = closestSpineIndex(spine, car.x, car.y);
      const center = spine[cl.idx];
      const maxOffset = tr.width * 0.5 - 16;
      if (cl.dist > maxOffset) {
        const nx = (car.x - center.x) / (cl.dist || 1);
        const ny = (car.y - center.y) / (cl.dist || 1);
        car.x = center.x + nx * maxOffset;
        car.y = center.y + ny * maxOffset;
        const vn = car.vx * nx + car.vy * ny;
        if (vn > 0) {
          car.vx -= 1.45 * vn * nx;
          car.vy -= 1.45 * vn * ny;
          car.vx *= 0.84;
          car.vy *= 0.84;
          if (vn > 110) {
            api.audio.play('wallBounce');
            st.shake[i] = Math.max(st.shake[i], 4);
            api.rumble(i, 70, 0.3, 0.25);
          }
        }
      }

      // Boost pads
      for (const padObj of tr.boostPads) {
        if (Math.hypot(car.x - padObj.x, car.y - padObj.y) < 42) {
          if (car.boosting < 0.45) {
            car.boosting = 0.65;
            api.audio.play('boost');
            api.rumble(i, 90, 0.35, 0.3);
          }
        }
      }

      // Pickups
      for (const orb of st.orbs) {
        if (orb.active && Math.hypot(car.x - orb.x, car.y - orb.y) < 34) {
          orb.active = false;
          orb.respawn = 8;
          car.pickup = orb.kind;
          api.audio.play('pickup');
          api.rumble(i, 80, 0.3, 0.2);
        }
      }

      // Skid trails
      if (car.drifting || car.boosting > 0) {
        car.skids.push({ x: car.x - nFwdX * 14, y: car.y - nFwdY * 14, c: car.boosting > 0 ? '#facc15' : car.color });
        if (car.skids.length > 48) car.skids.shift();
      }

      // Lap & checkpoint tracking
      const prevIdx = car.spineIdx;
      const curIdx = cl.idx;
      const delta = (curIdx - prevIdx + N) % N;
      if (delta > 0 && delta < N * 0.35) {
        if (curIdx > car.maxIdx && curIdx - car.maxIdx < N * 0.4) {
          car.maxIdx = curIdx;
        }
        // Crossed start/finish line forward
        if (prevIdx > N * 0.78 && curIdx < N * 0.22 && car.maxIdx > N * 0.65) {
          car.lap++;
          car.maxIdx = curIdx;
          if (car.lap > st.totalLaps && !st.matchOver) {
            car.lap = st.totalLaps;
            st.matchOver = true;
            st.winner = i;
            api.audio.play('win');
            api.rumble(i, 320, 0.7, 0.9);
          } else {
            api.audio.play('lap');
          }
        }
      }
      car.spineIdx = curIdx;
      car.progress = (car.lap - 1) * N + curIdx;
    }

    // Car-to-car collision
    const c0 = st.cars[0];
    const c1 = st.cars[1];
    const dx = c1.x - c0.x;
    const dy = c1.y - c0.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.01 && dist < 36) {
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (36 - dist) * 0.5;
      c0.x -= nx * overlap;
      c0.y -= ny * overlap;
      c1.x += nx * overlap;
      c1.y += ny * overlap;
      const rvx = c1.vx - c0.vx;
      const rvy = c1.vy - c0.vy;
      const sep = rvx * nx + rvy * ny;
      if (sep < 0) {
        const imp = -sep * 0.8;
        c0.vx -= nx * imp;
        c0.vy -= ny * imp;
        c1.vx += nx * imp;
        c1.vy += ny * imp;
        api.audio.play('hit');
        st.shake[0] = Math.max(st.shake[0], 5);
        st.shake[1] = Math.max(st.shake[1], 5);
        api.rumble(0, 100, 0.5, 0.5);
        api.rumble(1, 100, 0.5, 0.5);
      }
    }

    // Particles & pulses
    for (let i = st.particles.length - 1; i >= 0; i--) {
      const p = st.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) st.particles.splice(i, 1);
    }
    for (let i = st.pulses.length - 1; i >= 0; i--) {
      const pl = st.pulses[i];
      pl.life -= dt;
      pl.r += (pl.maxR - pl.r) * Math.min(1, dt * 8);
      if (pl.life <= 0) st.pulses.splice(i, 1);
    }
  },

  render(ctx, w, h, st, viewPlayer, isDual) {
    if (viewPlayer === 'single') {
      // Crisp vertical split-screen on 1 monitor
      const half = Math.floor(w / 2);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, half, h);
      ctx.clip();
      renderDriftViewport(ctx, 0, 0, half, h, st, 0, false);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(half, 0, w - half, h);
      ctx.clip();
      renderDriftViewport(ctx, half, 0, w - half, h, st, 1, false);
      ctx.restore();

      ctx.fillStyle = '#00f5ff';
      ctx.fillRect(half - 2, 0, 4, h);
    } else {
      renderDriftViewport(ctx, 0, 0, w, h, st, viewPlayer, isDual);
    }

    // Countdown or Victory banner
    if (st.countdown > 0) {
      const n = Math.ceil(st.countdown);
      drawRoundBanner(ctx, w, h, n > 0 ? String(n) : 'GO!', PREBUILT_TRACKS[st.trackIdx].name, '#00f5ff');
    } else if (st.matchOver) {
      const winColor = st.winner === 0 ? '#00f5ff' : '#ff2a85';
      drawRoundBanner(ctx, w, h, `PLAYER ${st.winner + 1} WINS!`, 'Press A for Next Track  ·  Press B for Hub', winColor);
    }

    drawXboxHintBar(ctx, w, h, [
      { btn: 'LS', label: 'Steer' },
      { btn: 'RT', label: 'Gas' },
      { btn: 'B', label: 'Drift' },
      { btn: 'X', label: 'Nitro / EMP' },
      { btn: '☰', label: 'Pause' },
    ], 'rgba(7, 4, 21, 0.82)');
  },
};

function renderDriftViewport(ctx, vx, vy, vw, vh, st, focusIdx, isDual) {
  const tr = PREBUILT_TRACKS[st.trackIdx];
  const spine = tr.spine;
  const focus = st.cars[focusIdx];
  const shakeAmt = st.shake[focusIdx] || 0;
  const sx = (Math.random() - 0.5) * shakeAmt;
  const sy = (Math.random() - 0.5) * shakeAmt;

  ctx.save();
  ctx.translate(vx, vy);

  // Midnight synthwave background
  ctx.fillStyle = '#070415';
  ctx.fillRect(0, 0, vw, vh);

  const zoom = Math.min(vw, vh) / 680;
  const camX = focus.x + focus.vx * 0.22;
  const camY = focus.y + focus.vy * 0.22;

  ctx.save();
  ctx.translate(vw / 2 + sx, vh / 2 + sy);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  // Synthwave neon grid
  const gridSize = 120;
  const minX = Math.floor((camX - vw / zoom) / gridSize) * gridSize;
  const maxX = Math.ceil((camX + vw / zoom) / gridSize) * gridSize;
  const minY = Math.floor((camY - vh / zoom) / gridSize) * gridSize;
  const maxY = Math.ceil((camY + vh / zoom) / gridSize) * gridSize;

  ctx.strokeStyle = 'rgba(168, 85, 247, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let gx = minX; gx <= maxX; gx += gridSize) {
    ctx.moveTo(gx, minY);
    ctx.lineTo(gx, maxY);
  }
  for (let gy = minY; gy <= maxY; gy += gridSize) {
    ctx.moveTo(minX, gy);
    ctx.lineTo(maxX, gy);
  }
  ctx.stroke();

  // Track outer glow border
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  spine.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();

  ctx.strokeStyle = '#ff2a85';
  ctx.lineWidth = tr.width + 14;
  ctx.stroke();

  ctx.strokeStyle = '#15122b';
  ctx.lineWidth = tr.width;
  ctx.stroke();

  // Inner dashed lane line
  ctx.strokeStyle = 'rgba(0, 245, 255, 0.28)';
  ctx.lineWidth = 3;
  ctx.setLineDash([22, 24]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Start / Finish gate
  const p0 = spine[0];
  const p1 = spine[1];
  const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  ctx.save();
  ctx.translate(p0.x, p0.y);
  ctx.rotate(ang);
  const sq = 16;
  const rows = Math.floor(tr.width / sq);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < 2; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#090322';
      ctx.fillRect(-sq + c * sq, -tr.width / 2 + r * sq, sq, sq);
    }
  }
  ctx.restore();

  // Boost pads
  for (const pad of tr.boostPads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    for (let k = -1; k <= 1; k++) {
      const ox = k * 14 + ((st.time * 60) % 14) - 7;
      ctx.beginPath();
      ctx.moveTo(ox - 8, -18);
      ctx.lineTo(ox + 8, 0);
      ctx.lineTo(ox - 8, 18);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Pickups
  for (const orb of st.orbs) {
    if (!orb.active) continue;
    const pulse = 1 + Math.sin(st.time * 6) * 0.14;
    ctx.save();
    ctx.translate(orb.x, orb.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = orb.kind === 'emp' ? 'rgba(250, 204, 21, 0.25)' : 'rgba(56, 189, 248, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = orb.kind === 'emp' ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '900 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(orb.kind === 'emp' ? 'EMP' : 'NOS', 0, 1);
    ctx.restore();
  }

  // Skid marks
  for (const car of st.cars) {
    for (let i = 1; i < car.skids.length; i++) {
      const a = car.skids[i - 1];
      const b = car.skids[i];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 45) continue;
      ctx.strokeStyle = b.c;
      ctx.globalAlpha = (i / car.skids.length) * 0.45;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // EMP Pulses
  for (const pl of st.pulses) {
    ctx.strokeStyle = pl.color;
    ctx.globalAlpha = Math.max(0, pl.life / 0.45);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Particles
  for (const p of st.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, p.life * 3);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Cars
  for (const car of st.cars) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);

    // Underglow
    ctx.shadowColor = car.color;
    ctx.shadowBlur = car.boosting > 0 ? 28 : 16;

    // Car body (sleek cyber coupe)
    ctx.fillStyle = car.empSlow > 0 ? '#facc15' : car.color;
    ctx.beginPath();
    ctx.roundRect(-22, -12, 44, 24, 6);
    ctx.fill();

    // Windshield & canopy
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#090322';
    ctx.beginPath();
    ctx.roundRect(-6, -8.5, 18, 17, 4);
    ctx.fill();

    // Headlight cones
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(22, -8);
    ctx.lineTo(75, -24);
    ctx.lineTo(75, 24);
    ctx.lineTo(22, 8);
    ctx.closePath();
    ctx.fill();

    // Rear thruster glow
    if (car.boosting > 0) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(-22, -7);
      ctx.lineTo(-42 - Math.random() * 14, 0);
      ctx.lineTo(-22, 7);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();

    // Floating player tag above rival
    if (car.id !== focusIdx) {
      ctx.fillStyle = car.color;
      ctx.font = '800 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`P${car.id + 1}`, car.x, car.y - 26);
    }
  }

  ctx.restore(); // end world transform

  // HUD overlay for this player
  const other = st.cars[1 - focusIdx];
  const place = focus.progress >= other.progress ? '1ST' : '2ND';

  ctx.fillStyle = 'rgba(7, 4, 21, 0.78)';
  ctx.beginPath();
  ctx.roundRect(16, 14, 218, 86, 14);
  ctx.fill();
  ctx.strokeStyle = focus.color;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = focus.color;
  ctx.font = '900 32px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(place, 30, 52);

  ctx.fillStyle = '#fff';
  ctx.font = '800 16px "Segoe UI", sans-serif';
  ctx.fillText(`LAP ${focus.lap} / ${st.totalLaps}`, 110, 40);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 13px "Segoe UI", sans-serif';
  ctx.fillText(`${Math.round(focus.speed * 0.42)} KM/H`, 110, 60);

  // Nitro bar
  ctx.fillStyle = '#1e1b4b';
  ctx.fillRect(30, 74, 186, 12);
  ctx.fillStyle = focus.nitro >= 30 ? '#facc15' : '#475569';
  ctx.fillRect(30, 74, 186 * (focus.nitro / 100), 12);

  if (focus.pickup) {
    ctx.fillStyle = '#facc15';
    ctx.font = '900 14px sans-serif';
    ctx.fillText(`ITEM READY [X]: ${focus.pickup.toUpperCase()}`, 18, 122);
  }

  // Mini-map (bottom-right)
  const mapR = 72;
  const mx = vw - mapR - 22;
  const my = vh - mapR - 50;
  ctx.fillStyle = 'rgba(7, 4, 21, 0.75)';
  ctx.beginPath();
  ctx.roundRect(mx - mapR, my - mapR, mapR * 2, mapR * 2, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(168, 85, 247, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const scale = 0.068;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  spine.forEach((p, idx) => {
    const px = mx + p.x * scale;
    const py = my + p.y * scale;
    idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();

  for (const c of st.cars) {
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(mx + c.x * scale, my + c.y * scale, c.id === focusIdx ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (isDual) {
    drawScreenBadge(ctx, vw, `PLAYER ${focusIdx + 1}`, focus.color);
  }

  ctx.restore();
}
