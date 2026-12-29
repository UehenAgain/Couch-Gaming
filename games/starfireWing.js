// games/starfireWing.js — STARFIRE WING (Co-op CRT Arcade Space Shooter)

import { drawRoundBanner, drawXboxHintBar, drawScreenBadge } from '../core/ui.js';

const SECTOR_W = 1600;
const SECTOR_H = 900;

const STARS = Array.from({ length: 130 }, (_, i) => ({
  x: (i * 197) % SECTOR_W,
  y: (i * 313) % SECTOR_H,
  spd: 45 + (i % 4) * 55,
  sz: 1 + (i % 3),
}));

export const starfireWing = {
  id: 'starfire-wing',
  title: 'STARFIRE WING',
  mode: 'CO-OP',
  styleLabel: 'CRT ARCADE SHMUP',
  icon: '🚀',
  accent: '#a855f7',
  cardBg: 'linear-gradient(135deg, #040312 0%, #2e1065 55%, #ec4899 100%)',
  tagline: 'Blast alien armadas across a wide dual-screen space sector and link Wingman Beams!',
  description: 'Classic 90s CRT arcade co-op space shooter! Upgrade to Spread Lasers, unleash screen-clearing EMP Bombs, fly near your partner to ignite an electric Wingman Tether Beam, and crush Dreadnought bosses.',
  dualPerk: 'WIDE DUAL-SECTOR CABINET: Monitor 1 tracks P1’s flank while Monitor 2 tracks P2’s flank across a huge 1600px starfield!',
  controls: [
    { buttons: ['LS'], action: 'Pilot Starfighter' },
    { buttons: ['RT', 'A'], action: 'Fire Plasma Cannons' },
    { buttons: ['B', 'RB'], action: 'EMP Mega-Bomb' },
    { buttons: ['LB', 'X'], action: 'Barrel-Roll Dodge' },
  ],

  init() {
    const makeShip = (id, x, color, trim) => ({
      id,
      x,
      y: SECTOR_H - 130,
      hp: 4,
      maxHp: 4,
      lives: 3,
      bombs: 2,
      weaponLv: 1, // 1..3
      fireCd: 0,
      rollCd: 0,
      rollTime: 0,
      invuln: 1.5,
      alive: true,
      respawn: 0,
      color,
      trim,
    });

    return {
      time: 0,
      wave: 1,
      waveBanner: 2.2,
      score: 0,
      enemiesLeft: 14,
      spawnTimer: 0.7,
      tetherActive: false,
      bombFlash: 0,
      matchOver: false,
      ships: [
        makeShip(0, 480, '#38bdf8', '#bae6fd'),
        makeShip(1, 1120, '#f43f5e', '#fecdd3'),
      ],
      enemies: [],
      boss: null,
      bullets: [],
      eBullets: [],
      powerups: [],
      particles: [],
      shake: 0,
    };
  },

  update(st, pads, dt, api) {
    st.time += dt;
    if (st.waveBanner > 0) st.waveBanner = Math.max(0, st.waveBanner - dt);
    st.bombFlash = Math.max(0, st.bombFlash - dt * 2.5);
    st.shake = Math.max(0, st.shake - dt * 28);
    if (st.matchOver) return;

    // Ships
    for (let i = 0; i < 2; i++) {
      const s = st.ships[i];
      const pad = pads[i];

      if (!s.alive) {
        if (s.lives > 0) {
          s.respawn -= dt;
          if (s.respawn <= 0) {
            s.alive = true;
            s.hp = s.maxHp;
            s.invuln = 2.4;
            s.x = i === 0 ? 500 : 1100;
            s.y = SECTOR_H - 130;
            api.audio.play('revive');
          }
        }
        continue;
      }

      s.fireCd = Math.max(0, s.fireCd - dt);
      s.rollCd = Math.max(0, s.rollCd - dt);
      s.rollTime = Math.max(0, s.rollTime - dt);
      s.invuln = Math.max(0, s.invuln - dt);

      if ((api.justPressed(i, 'lb') || api.justPressed(i, 'x')) && s.rollCd <= 0) {
        s.rollTime = 0.28;
        s.invuln = Math.max(s.invuln, 0.36);
        s.rollCd = 1.4;
        api.audio.play('dash');
      }

      const spd = s.rollTime > 0 ? 640 : 410;
      s.x = Math.max(40, Math.min(SECTOR_W - 40, s.x + pad.lx * spd * dt));
      s.y = Math.max(90, Math.min(SECTOR_H - 60, s.y + pad.ly * spd * dt));

      // Fire cannons
      const wantFire = pad.rt > 0.2 || pad.a;
      if (wantFire && s.fireCd <= 0) {
        s.fireCd = s.weaponLv >= 3 ? 0.11 : 0.14;
        api.audio.play('laser');
        const addB = (ox, vx, vy, dmg = 16) => {
          st.bullets.push({ owner: i, x: s.x + ox, y: s.y - 20, vx, vy, dmg, color: s.color });
        };
        if (s.weaponLv === 1) {
          addB(-10, 0, -900, 18);
          addB(10, 0, -900, 18);
        } else if (s.weaponLv === 2) {
          addB(0, 0, -940, 20);
          addB(-14, -120, -880, 15);
          addB(14, 120, -880, 15);
        } else {
          addB(-10, 0, -960, 18);
          addB(10, 0, -960, 18);
          addB(-18, -170, -880, 15);
          addB(18, 170, -880, 15);
        }
      }

      // EMP Mega-Bomb
      if ((api.justPressed(i, 'b') || api.justPressed(i, 'rb')) && s.bombs > 0) {
        s.bombs--;
        st.bombFlash = 1.0;
        st.shake = 16;
        st.eBullets = [];
        api.audio.play('explode');
        api.rumble(0, 260, 0.7, 0.9);
        api.rumble(1, 260, 0.7, 0.9);
        for (const e of st.enemies) e.hp -= 120;
        if (st.boss) st.boss.hp -= 140;
      }
    }

    // Check game over
    if (st.ships.every((s) => !s.alive && s.lives <= 0)) {
      st.matchOver = true;
      api.audio.play('lose');
      return;
    }

    // Wingman Tether Beam when both ships fly close (< 270px)!
    const s0 = st.ships[0];
    const s1 = st.ships[1];
    st.tetherActive = s0.alive && s1.alive && Math.hypot(s1.x - s0.x, s1.y - s0.y) < 270;
    if (st.tetherActive) {
      for (const e of st.enemies) {
        if (pointSegDist(e.x, e.y, s0.x, s0.y, s1.x, s1.y) < e.r + 12) {
          e.hp -= 150 * dt;
        }
      }
      if (st.boss && pointSegDist(st.boss.x, st.boss.y, s0.x, s0.y, s1.x, s1.y) < 75) {
        st.boss.hp -= 110 * dt;
      }
    }

    // Spawning waves & bosses
    if (st.boss) {
      updateBoss(st, dt, api);
    } else if (st.enemiesLeft > 0) {
      st.spawnTimer -= dt;
      if (st.spawnTimer <= 0) {
        st.enemiesLeft--;
        st.spawnTimer = Math.max(0.24, 0.78 - st.wave * 0.05);
        spawnAlien(st);
      }
    } else if (st.enemies.length === 0) {
      if (st.wave % 2 === 0 && !st.bossDefeatedThisWave) {
        // Spawn Dreadnought Boss!
        st.boss = {
          x: SECTOR_W / 2,
          y: -80,
          targetY: 165,
          vx: 155,
          hp: 950 + st.wave * 320,
          maxHp: 950 + st.wave * 320,
          shootCd: 1.0,
          phase: 0,
        };
        st.waveBanner = 2.2;
        api.audio.play('ping');
      } else {
        st.wave++;
        st.bossDefeatedThisWave = false;
        st.waveBanner = 2.0;
        st.enemiesLeft = 12 + st.wave * 4;
        api.audio.play('lap');
      }
    }

    // Update enemies
    for (let i = st.enemies.length - 1; i >= 0; i--) {
      const e = st.enemies[i];
      if (e.hp <= 0) {
        st.score += e.type === 'cruiser' ? 250 : 100;
        api.audio.play('hit');
        burst(st, e.x, e.y, e.color, 10);
        if (Math.random() < 0.16) {
          const kinds = ['UPGRADE', 'BOMB', 'REPAIR'];
          st.powerups.push({ x: e.x, y: e.y, vy: 110, kind: kinds[Math.floor(Math.random() * kinds.length)] });
        }
        st.enemies.splice(i, 1);
        continue;
      }

      e.t += dt;
      e.y += e.vy * dt;
      e.x += Math.sin(e.t * e.freq) * e.amp * dt;
      e.x = Math.max(40, Math.min(SECTOR_W - 40, e.x));

      e.shootCd -= dt;
      if (e.shootCd <= 0 && e.y > 40 && e.y < SECTOR_H - 220) {
        e.shootCd = e.type === 'cruiser' ? 1.35 : 2.1;
        if (e.type === 'cruiser') {
          for (let k = -1; k <= 1; k++) {
            st.eBullets.push({ x: e.x, y: e.y + 18, vx: k * 110, vy: 310, r: 6 });
          }
        } else {
          st.eBullets.push({ x: e.x, y: e.y + 16, vx: 0, vy: 340, r: 5.5 });
        }
      }

      // Collision with ships
      for (const s of st.ships) {
        if (!s.alive || s.invuln > 0) continue;
        if (Math.hypot(s.x - e.x, s.y - e.y) < e.r + 18) {
          hitShip(st, s, api);
          e.hp -= 40;
        }
      }

      if (e.y > SECTOR_H + 60) st.enemies.splice(i, 1);
    }

    // Player bullets
    for (let i = st.bullets.length - 1; i >= 0; i--) {
      const b = st.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -20 || b.x < -20 || b.x > SECTOR_W + 20) {
        st.bullets.splice(i, 1);
        continue;
      }
      let hit = false;
      for (const e of st.enemies) {
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + 8) {
          e.hp -= b.dmg;
          hit = true;
          break;
        }
      }
      if (!hit && st.boss && Math.abs(b.x - st.boss.x) < 95 && Math.abs(b.y - st.boss.y) < 46) {
        st.boss.hp -= b.dmg;
        burst(st, b.x, b.y, '#fef08a', 3);
        hit = true;
      }
      if (hit) st.bullets.splice(i, 1);
    }

    // Enemy bullets
    for (let i = st.eBullets.length - 1; i >= 0; i--) {
      const b = st.eBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y > SECTOR_H + 30 || b.y < -30 || b.x < -30 || b.x > SECTOR_W + 30) {
        st.eBullets.splice(i, 1);
        continue;
      }
      for (const s of st.ships) {
        if (!s.alive || s.invuln > 0) continue;
        if (Math.hypot(s.x - b.x, s.y - b.y) < 16 + b.r) {
          hitShip(st, s, api);
          st.eBullets.splice(i, 1);
          break;
        }
      }
    }

    // Powerups
    for (let i = st.powerups.length - 1; i >= 0; i--) {
      const p = st.powerups[i];
      p.y += p.vy * dt;
      if (p.y > SECTOR_H + 30) { st.powerups.splice(i, 1); continue; }
      for (const s of st.ships) {
        if (!s.alive) continue;
        if (Math.hypot(s.x - p.x, s.y - p.y) < 32) {
          api.audio.play('pickup');
          if (p.kind === 'UPGRADE') s.weaponLv = Math.min(3, s.weaponLv + 1);
          else if (p.kind === 'BOMB') s.bombs = Math.min(4, s.bombs + 1);
          else s.hp = Math.min(s.maxHp, s.hp + 2);
          st.score += 150;
          st.powerups.splice(i, 1);
          break;
        }
      }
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
    // Wide sector camera: Dual-monitor pans smoothly with each pilot's flank; Single-monitor fits whole sector
    const scaleY = (h - 34) / SECTOR_H;
    let scale, camX;
    if (viewPlayer === 'single') {
      scale = Math.min(w / SECTOR_W, scaleY);
      camX = SECTOR_W / 2;
    } else {
      scale = scaleY;
      const viewWorldW = w / scale;
      const pilot = st.ships[viewPlayer];
      const desired = pilot.alive ? pilot.x : (viewPlayer === 0 ? SECTOR_W * 0.3 : SECTOR_W * 0.7);
      const halfView = Math.min(SECTOR_W / 2, viewWorldW / 2);
      camX = Math.max(halfView, Math.min(SECTOR_W - halfView, desired));
    }

    const sx = (Math.random() - 0.5) * st.shake;
    const sy = (Math.random() - 0.5) * st.shake;

    ctx.fillStyle = '#040210';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2 + sx, (h - 34) / 2 + sy);
    ctx.scale(scale, scale);
    ctx.translate(-camX, -SECTOR_H / 2);

    // Space sector backdrop
    ctx.fillStyle = '#060318';
    ctx.fillRect(0, 0, SECTOR_W, SECTOR_H);

    // Parallax starfield
    for (const stStar of STARS) {
      const syPos = (stStar.y + st.time * stStar.spd) % SECTOR_H;
      ctx.fillStyle = stStar.sz > 2 ? '#e0e7ff' : 'rgba(196, 181, 253, 0.55)';
      ctx.fillRect(stStar.x, syPos, stStar.sz, stStar.sz * 2.2);
    }

    // Sector borders
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, SECTOR_W - 4, SECTOR_H - 4);

    // Wingman Electric Tether Beam
    if (st.tetherActive) {
      const a = st.ships[0];
      const b = st.ships[1];
      ctx.save();
      ctx.strokeStyle = '#facc15';
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 18;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const segs = 7;
      for (let k = 1; k < segs; k++) {
        const t = k / segs;
        const jx = (Math.random() - 0.5) * 16;
        const jy = (Math.random() - 0.5) * 16;
        ctx.lineTo(a.x + (b.x - a.x) * t + jx, a.y + (b.y - a.y) * t + jy);
      }
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }

    // Powerups
    for (const p of st.powerups) {
      const col = p.kind === 'UPGRADE' ? '#facc15' : p.kind === 'BOMB' ? '#a855f7' : '#22c55e';
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.font = '900 13px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.kind[0], p.x, p.y + 1);
    }

    // Enemies
    for (const e of st.enemies) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.fillStyle = e.color;
      ctx.beginPath();
      if (e.type === 'cruiser') {
        ctx.moveTo(0, e.r);
        ctx.lineTo(-e.r, -e.r * 0.4);
        ctx.lineTo(-e.r * 0.5, -e.r);
        ctx.lineTo(e.r * 0.5, -e.r);
        ctx.lineTo(e.r, -e.r * 0.4);
      } else {
        ctx.moveTo(0, e.r);
        ctx.lineTo(-e.r, -e.r * 0.7);
        ctx.lineTo(0, -e.r * 0.2);
        ctx.lineTo(e.r, -e.r * 0.7);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-4, -2, 8, 6);
      ctx.restore();
    }

    // Dreadnought Boss
    if (st.boss) {
      const b = st.boss;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = '#4c1d95';
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 56);
      ctx.lineTo(-105, 16);
      ctx.lineTo(-85, -48);
      ctx.lineTo(85, -48);
      ctx.lineTo(105, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing core
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(0, 6, 20 + Math.sin(st.time * 12) * 3, 0, Math.PI * 2);
      ctx.fill();

      // Boss HP bar
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(-110, -70, 220, 12);
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(-110, -70, 220 * Math.max(0, b.hp / b.maxHp), 12);
      ctx.restore();
    }

    // Player Ships
    for (const s of st.ships) {
      if (!s.alive) continue;
      ctx.save();
      ctx.translate(s.x, s.y);
      if (s.invuln > 0 && Math.floor(st.time * 22) % 2 === 0) ctx.globalAlpha = 0.45;
      if (s.rollTime > 0) ctx.scale(Math.cos(st.time * 32), 1);

      // Thruster flame
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(-7, 20);
      ctx.lineTo(0, 34 + Math.random() * 12);
      ctx.lineTo(7, 20);
      ctx.closePath();
      ctx.fill();

      // Fighter fuselage
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(-24, 18);
      ctx.lineTo(-6, 12);
      ctx.lineTo(0, 20);
      ctx.lineTo(6, 12);
      ctx.lineTo(24, 18);
      ctx.closePath();
      ctx.fill();

      // Cockpit
      ctx.fillStyle = s.trim;
      ctx.beginPath();
      ctx.ellipse(0, -4, 5, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.fillStyle = s.color;
      ctx.font = '800 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`P${s.id + 1}`, 0, 38);
      ctx.restore();
    }

    // Bullets
    for (const b of st.bullets) {
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x - 3, b.y - 12, 6, 22);
    }
    for (const b of st.eBullets) {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // Particles
    for (const p of st.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life * 2.2);
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    ctx.restore(); // end world

    // EMP Bomb Flash
    if (st.bombFlash > 0) {
      ctx.fillStyle = `rgba(216, 180, 254, ${st.bombFlash * 0.55})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Crisp CRT Scanline texture overlay
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1.5);

    // Arcade HUD
    ctx.fillStyle = 'rgba(4, 2, 16, 0.82)';
    ctx.beginPath();
    ctx.roundRect(16, 12, 360, 68, 12);
    ctx.fill();
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#e879f9';
    ctx.font = '900 17px monospace';
    ctx.fillText(`WAVE ${st.wave}   SCORE ${String(st.score).padStart(6, '0')}`, 28, 34);

    st.ships.forEach((s, idx) => {
      const bx = 28 + idx * 172;
      ctx.fillStyle = s.color;
      ctx.font = '800 12px monospace';
      ctx.fillText(`P${idx + 1} ♥${s.lives}  💣${s.bombs}  LV${s.weaponLv}`, bx, 60);
    });

    if (st.tetherActive) {
      ctx.fillStyle = '#facc15';
      ctx.font = '900 15px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('⚡ WINGMAN LINK ACTIVE! ⚡', w / 2, 34);
    }

    if (isDual && viewPlayer !== 'single') {
      drawScreenBadge(ctx, w, `PLAYER ${viewPlayer + 1}`, st.ships[viewPlayer].color);
    }

    if (st.waveBanner > 0 && !st.matchOver) {
      drawRoundBanner(ctx, w, h, st.boss ? 'WARNING: DREADNOUGHT!' : `WAVE ${st.wave}`, st.boss ? 'Link Wingman Beams to melt its armor!' : 'DEFEND THE STAR SECTOR', '#a855f7');
    } else if (st.matchOver) {
      drawRoundBanner(ctx, w, h, 'GAME OVER', `Final Score ${st.score} · Wave ${st.wave}  |  A: Retry · B: Hub`, '#f43f5e');
    }

    drawXboxHintBar(ctx, w, h, [
      { btn: 'LS', label: 'Fly' },
      { btn: 'RT', label: 'Plasma Fire' },
      { btn: 'B', label: 'EMP Bomb' },
      { btn: 'LB', label: 'Barrel Roll' },
      { btn: '☰', label: 'Pause' },
    ], 'rgba(4, 2, 16, 0.88)');
  },
};

function spawnAlien(st) {
  const cruiser = Math.random() < 0.25 + st.wave * 0.03;
  st.enemies.push({
    type: cruiser ? 'cruiser' : 'drone',
    x: 90 + Math.random() * (SECTOR_W - 180),
    y: -30,
    vy: cruiser ? 85 : 135 + st.wave * 8,
    amp: cruiser ? 55 : 140,
    freq: cruiser ? 1.5 : 2.8,
    t: Math.random() * 6,
    r: cruiser ? 26 : 16,
    hp: (cruiser ? 95 : 32) + st.wave * 10,
    shootCd: 0.6 + Math.random() * 1.1,
    color: cruiser ? '#ec4899' : '#22d3ee',
  });
}

function updateBoss(st, dt, api) {
  const b = st.boss;
  if (b.y < b.targetY) {
    b.y += 140 * dt;
  } else {
    b.x += b.vx * dt;
    if (b.x < 180 || b.x > SECTOR_W - 180) b.vx = -b.vx;
  }

  b.shootCd -= dt;
  if (b.shootCd <= 0) {
    b.phase++;
    b.shootCd = 0.85;
    if (b.phase % 2 === 0) {
      for (let k = -3; k <= 3; k++) {
        st.eBullets.push({ x: b.x + k * 24, y: b.y + 44, vx: k * 55, vy: 320, r: 7 });
      }
    } else {
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI + 0.1;
        st.eBullets.push({ x: b.x, y: b.y + 20, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, r: 6.5 });
      }
    }
  }

  if (b.hp <= 0) {
    st.score += 2000;
    st.shake = 20;
    api.audio.play('explode');
    api.rumble(0, 320, 0.8, 0.95);
    api.rumble(1, 320, 0.8, 0.95);
    burst(st, b.x, b.y, '#ec4899', 36);
    burst(st, b.x, b.y, '#facc15', 24);
    st.powerups.push({ x: b.x - 40, y: b.y, vy: 90, kind: 'UPGRADE' });
    st.powerups.push({ x: b.x + 40, y: b.y, vy: 90, kind: 'BOMB' });
    st.boss = null;
    st.bossDefeatedThisWave = true;
  }
}

function hitShip(st, s, api) {
  s.hp--;
  s.invuln = 1.4;
  st.shake = 10;
  api.audio.play('hit');
  api.rumble(s.id, 180, 0.7, 0.8);
  burst(st, s.x, s.y, s.color, 12);
  if (s.hp <= 0) {
    s.alive = false;
    s.lives--;
    s.respawn = 2.0;
    s.weaponLv = Math.max(1, s.weaponLv - 1);
    api.audio.play('explode');
    burst(st, s.x, s.y, '#facc15', 22);
  }
}

function burst(st, x, y, color, count) {
  for (let k = 0; k < count; k++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 70 + Math.random() * 220;
    st.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color, size: 4 + Math.random() * 3, life: 0.45 });
  }
}

function pointSegDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
