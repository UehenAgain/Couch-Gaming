// games/cryptCrawlers.js — CRYPT CRAWLERS (Co-op Pixel-Art Twin-Stick Dungeon Survival)

import { drawRoundBanner, drawXboxHintBar, drawScreenBadge } from '../core/ui.js';

const ARENA_W = 1920;
const ARENA_H = 1280;

const PILLARS = [
  { x: 420, y: 310, w: 130, h: 130 },
  { x: 1370, y: 310, w: 130, h: 130 },
  { x: 420, y: 840, w: 130, h: 130 },
  { x: 1370, y: 840, w: 130, h: 130 },
  { x: 895, y: 575, w: 130, h: 130 },
  { x: 895, y: 150, w: 130, h: 70 },
  { x: 895, y: 1060, w: 130, h: 70 },
];

const TORCHES = [
  { x: 240, y: 160 }, { x: 960, y: 130 }, { x: 1680, y: 160 },
  { x: 240, y: 640 }, { x: 1680, y: 640 },
  { x: 240, y: 1120 }, { x: 960, y: 1150 }, { x: 1680, y: 1120 },
  { x: 485, y: 460 }, { x: 1435, y: 460 }, { x: 485, y: 820 }, { x: 1435, y: 820 },
];

function collidePillars(ent, r) {
  ent.x = Math.max(46 + r, Math.min(ARENA_W - 46 - r, ent.x));
  ent.y = Math.max(46 + r, Math.min(ARENA_H - 46 - r, ent.y));
  for (const b of PILLARS) {
    const cx = Math.max(b.x, Math.min(ent.x, b.x + b.w));
    const cy = Math.max(b.y, Math.min(ent.y, b.y + b.h));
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

function hitPillarPoint(x, y) {
  if (x < 46 || x > ARENA_W - 46 || y < 46 || y > ARENA_H - 46) return true;
  for (const b of PILLARS) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return true;
  }
  return false;
}

export const cryptCrawlers = {
  id: 'crypt-crawlers',
  title: 'CRYPT CRAWLERS',
  mode: 'CO-OP',
  styleLabel: '16-BIT DUNGEON',
  icon: '⚔️',
  accent: '#f59e0b',
  cardBg: 'linear-gradient(135deg, #1c1917 0%, #44403c 45%, #b45309 100%)',
  tagline: 'Explore a torchlit dungeon together, slay monster waves, and revive each other.',
  description: 'Chunky 16-bit twin-stick co-op survival! Battle slimes, skeletons, necromancers, and giant Lich bosses across a sprawling crypt. Loot weapon relics and rush to revive your partner if they fall.',
  dualPerk: 'Split up across the massive crypt on independent full-screen cameras—flank bosses or loot opposite wings with a live partner compass!',
  controls: [
    { buttons: ['LS'], action: 'Move Hero' },
    { buttons: ['RS'], action: 'Aim & Auto-Shoot (or RT)' },
    { buttons: ['LB', 'B'], action: 'Dodge Roll (Invincible)' },
    { buttons: ['RB', 'X'], action: 'Arcane Nova Blast' },
  ],

  init() {
    const makeHero = (id, x, y, color, cloak) => ({
      id,
      x,
      y,
      aimX: 1,
      aimY: 0,
      hp: 100,
      maxHp: 100,
      downed: false,
      bleedTimer: 18,
      reviveProgress: 0,
      fireCd: 0,
      dashCd: 0,
      dashTime: 0,
      dashVx: 0,
      dashVy: 0,
      novaCd: 0,
      invuln: 0,
      weapon: 'BOLT', // BOLT | SPREAD | RAPID | FROST
      weaponTimer: 0,
      kills: 0,
      color,
      cloak,
    });

    return {
      time: 0,
      wave: 1,
      waveBanner: 2.2,
      enemiesToSpawn: 10,
      spawnTimer: 0.6,
      score: 0,
      gold: 0,
      matchOver: false,
      heroes: [
        makeHero(0, 740, 640, '#38bdf8', '#1d4ed8'),
        makeHero(1, 1180, 640, '#fb7185', '#be123c'),
      ],
      enemies: [],
      bullets: [],
      eBullets: [],
      loots: [],
      particles: [],
      texts: [],
      shake: [0, 0],
    };
  },

  update(st, pads, dt, api) {
    st.time += dt;
    if (st.waveBanner > 0) st.waveBanner = Math.max(0, st.waveBanner - dt);
    for (let i = 0; i < 2; i++) st.shake[i] = Math.max(0, st.shake[i] - dt * 24);
    if (st.matchOver) return;

    // Update heroes
    for (let i = 0; i < 2; i++) {
      const h = st.heroes[i];
      const pad = pads[i];

      h.fireCd = Math.max(0, h.fireCd - dt);
      h.dashCd = Math.max(0, h.dashCd - dt);
      h.novaCd = Math.max(0, h.novaCd - dt);
      h.invuln = Math.max(0, h.invuln - dt);
      if (h.weaponTimer > 0) {
        h.weaponTimer -= dt;
        if (h.weaponTimer <= 0) h.weapon = 'BOLT';
      }

      if (h.downed) {
        h.bleedTimer = Math.max(0, h.bleedTimer - dt);
        const ally = st.heroes[1 - i];
        if (!ally.downed && Math.hypot(ally.x - h.x, ally.y - h.y) < 76) {
          h.reviveProgress += dt * 0.55;
          if (h.reviveProgress >= 1) {
            h.downed = false;
            h.hp = Math.round(h.maxHp * 0.65);
            h.invuln = 2.0;
            h.reviveProgress = 0;
            h.bleedTimer = 18;
            api.audio.play('revive');
            api.rumble(0, 140, 0.4, 0.5);
            api.rumble(1, 140, 0.4, 0.5);
            st.texts.push({ x: h.x, y: h.y - 28, text: 'REVIVED!', color: '#4ade80', life: 1.2 });
          }
        } else {
          h.reviveProgress = Math.max(0, h.reviveProgress - dt * 0.35);
        }
        continue;
      }

      // Movement
      const mx = pad.lx;
      const my = pad.ly;
      const moveLen = Math.hypot(mx, my);

      // Dash roll
      if ((api.justPressed(i, 'lb') || api.justPressed(i, 'b')) && h.dashCd <= 0) {
        const dx = moveLen > 0.1 ? mx / moveLen : h.aimX;
        const dy = moveLen > 0.1 ? my / moveLen : h.aimY;
        h.dashVx = dx * 690;
        h.dashVy = dy * 690;
        h.dashTime = 0.18;
        h.dashCd = 1.05;
        h.invuln = 0.28;
        api.audio.play('dash');
        api.rumble(i, 70, 0.3, 0.2);
      }

      if (h.dashTime > 0) {
        h.dashTime -= dt;
        h.x += h.dashVx * dt;
        h.y += h.dashVy * dt;
        st.particles.push({ x: h.x, y: h.y + 8, vx: 0, vy: 0, color: '#cbd5e1', size: 6, life: 0.2 });
      } else {
        h.x += mx * 275 * dt;
        h.y += my * 275 * dt;
      }
      collidePillars(h, 16);

      // Aiming (right stick, or movement direction fallback)
      const rMag = Math.hypot(pad.rx, pad.ry);
      if (rMag > 0.25) {
        h.aimX = pad.rx / rMag;
        h.aimY = pad.ry / rMag;
      } else if (moveLen > 0.25) {
        h.aimX = mx / moveLen;
        h.aimY = my / moveLen;
      }

      // Shooting (pushing right stick OR holding RT / A)
      const wantShoot = rMag > 0.32 || pad.rt > 0.25 || pad.a;
      if (wantShoot && h.fireCd <= 0) {
        const baseAng = Math.atan2(h.aimY, h.aimX);
        const fire = (angOffset, spd, dmg, col, rad = 5) => {
          const a = baseAng + angOffset;
          st.bullets.push({
            owner: i,
            x: h.x + Math.cos(a) * 18,
            y: h.y + Math.sin(a) * 18,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            dmg,
            color: col,
            r: rad,
            frost: h.weapon === 'FROST',
            life: 1.15,
          });
        };

        if (h.weapon === 'SPREAD') {
          fire(-0.22, 620, 22, '#facc15', 5);
          fire(0, 640, 24, '#facc15', 6);
          fire(0.22, 620, 22, '#facc15', 5);
          h.fireCd = 0.24;
        } else if (h.weapon === 'RAPID') {
          fire((Math.random() - 0.5) * 0.1, 740, 17, '#4ade80', 4.5);
          h.fireCd = 0.085;
        } else if (h.weapon === 'FROST') {
          fire(-0.08, 600, 28, '#67e8f9', 7);
          fire(0.08, 600, 28, '#67e8f9', 7);
          h.fireCd = 0.2;
        } else {
          fire(0, 660, 26, h.color, 5.5);
          h.fireCd = 0.17;
        }
        api.audio.play('shoot');
      }

      // Arcane Nova
      if ((api.justPressed(i, 'rb') || api.justPressed(i, 'x')) && h.novaCd <= 0) {
        h.novaCd = 5.0;
        api.audio.play('explode');
        st.shake[i] = 9;
        api.rumble(i, 170, 0.6, 0.7);
        for (let k = 0; k < 20; k++) {
          const a = (k / 20) * Math.PI * 2;
          st.particles.push({ x: h.x, y: h.y, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, color: '#f59e0b', size: 6, life: 0.35 });
        }
        for (const e of st.enemies) {
          const d = Math.hypot(e.x - h.x, e.y - h.y);
          if (d < 210) {
            e.hp -= 65;
            const nx = (e.x - h.x) / (d || 1);
            const ny = (e.y - h.y) / (d || 1);
            e.x += nx * 70;
            e.y += ny * 70;
            collidePillars(e, e.r);
            st.texts.push({ x: e.x, y: e.y - 16, text: '65', color: '#f59e0b', life: 0.7 });
          }
        }
      }
    }

    // Check game over (both downed or bled out)
    if (st.heroes.every((h) => h.downed) || st.heroes.some((h) => h.downed && h.bleedTimer <= 0)) {
      st.matchOver = true;
      api.audio.play('lose');
      return;
    }

    // Wave spawning
    if (st.enemiesToSpawn > 0) {
      st.spawnTimer -= dt;
      if (st.spawnTimer <= 0) {
        st.enemiesToSpawn--;
        st.spawnTimer = Math.max(0.28, 1.05 - st.wave * 0.06);
        spawnEnemy(st);
      }
    } else if (st.enemies.length === 0) {
      st.wave++;
      st.waveBanner = 2.4;
      st.enemiesToSpawn = 8 + st.wave * 4;
      api.audio.play('lap');
      // Heal living heroes a bit between waves
      for (const h of st.heroes) {
        if (!h.downed) h.hp = Math.min(h.maxHp, h.hp + 20);
      }
      // Spawn Boss every 3 waves
      if (st.wave % 3 === 0) {
        st.enemies.push({
          type: 'boss',
          x: ARENA_W / 2,
          y: 260,
          r: 34,
          hp: 420 + st.wave * 110,
          maxHp: 420 + st.wave * 110,
          speed: 95,
          shootCd: 1.5,
          slowTimer: 0,
        });
      }
    }

    // Update enemies
    for (let i = st.enemies.length - 1; i >= 0; i--) {
      const e = st.enemies[i];
      if (e.hp <= 0) {
        st.score += e.type === 'boss' ? 500 : e.type === 'mage' ? 80 : 40;
        api.audio.play(e.type === 'boss' ? 'explode' : 'hit');
        for (let k = 0; k < (e.type === 'boss' ? 24 : 8); k++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 60 + Math.random() * 140;
          st.particles.push({
            x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            color: e.type === 'slime' ? '#4ade80' : e.type === 'mage' ? '#c084fc' : '#f87171',
            size: e.type === 'boss' ? 7 : 4, life: 0.4,
          });
        }
        // Drop loot
        if (e.type === 'boss' || Math.random() < 0.24) {
          const pool = ['HEART', 'SPREAD', 'RAPID', 'FROST', 'GOLD'];
          const kind = e.type === 'boss' ? 'HEART' : pool[Math.floor(Math.random() * pool.length)];
          st.loots.push({ x: e.x, y: e.y, kind, life: 14 });
        }
        st.enemies.splice(i, 1);
        continue;
      }

      if (e.slowTimer > 0) e.slowTimer -= dt;

      // Target nearest living hero
      let target = null;
      let bestD = Infinity;
      for (const h of st.heroes) {
        if (h.downed) continue;
        const d = Math.hypot(h.x - e.x, h.y - e.y);
        if (d < bestD) { bestD = d; target = h; }
      }
      if (!target) continue;

      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const spd = e.speed * (e.slowTimer > 0 ? 0.45 : 1);

      if (e.type === 'mage' && dist < 240) {
        // Keep distance
        e.x -= (dx / dist) * spd * 0.5 * dt;
        e.y -= (dy / dist) * spd * 0.5 * dt;
      } else {
        e.x += (dx / dist) * spd * dt;
        e.y += (dy / dist) * spd * dt;
      }
      collidePillars(e, e.r);

      // Ranged enemy fire
      if (e.type === 'mage' || e.type === 'boss') {
        e.shootCd -= dt;
        if (e.shootCd <= 0) {
          const base = Math.atan2(dy, dx);
          if (e.type === 'boss') {
            e.shootCd = 1.65;
            for (let k = -2; k <= 2; k++) {
              const a = base + k * 0.24;
              st.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 290, vy: Math.sin(a) * 290, r: 8, dmg: 18, life: 2.8 });
            }
          } else {
            e.shootCd = 2.1;
            st.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(base) * 260, vy: Math.sin(base) * 260, r: 6, dmg: 14, life: 2.4 });
          }
        }
      }

      // Contact damage
      for (const h of st.heroes) {
        if (h.downed || h.invuln > 0) continue;
        if (Math.hypot(h.x - e.x, h.y - e.y) < 16 + e.r) {
          damageHero(st, h, e.type === 'boss' ? 24 : 15, api);
        }
      }
    }

    // Player bullets
    for (let i = st.bullets.length - 1; i >= 0; i--) {
      const b = st.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || hitPillarPoint(b.x, b.y)) {
        st.bullets.splice(i, 1);
        continue;
      }
      for (const e of st.enemies) {
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + b.r) {
          e.hp -= b.dmg;
          if (b.frost) e.slowTimer = 2.4;
          st.texts.push({ x: e.x + (Math.random() - 0.5) * 14, y: e.y - e.r, text: String(b.dmg), color: b.color, life: 0.55 });
          if (e.hp <= 0) st.heroes[b.owner].kills++;
          st.bullets.splice(i, 1);
          break;
        }
      }
    }

    // Enemy bullets
    for (let i = st.eBullets.length - 1; i >= 0; i--) {
      const b = st.eBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || hitPillarPoint(b.x, b.y)) {
        st.eBullets.splice(i, 1);
        continue;
      }
      for (const h of st.heroes) {
        if (h.downed || h.invuln > 0) continue;
        if (Math.hypot(h.x - b.x, h.y - b.y) < 16 + b.r) {
          damageHero(st, h, b.dmg, api);
          st.eBullets.splice(i, 1);
          break;
        }
      }
    }

    // Loot pickups
    for (let i = st.loots.length - 1; i >= 0; i--) {
      const l = st.loots[i];
      l.life -= dt;
      if (l.life <= 0) { st.loots.splice(i, 1); continue; }
      for (const h of st.heroes) {
        if (h.downed) continue;
        if (Math.hypot(h.x - l.x, h.y - l.y) < 30) {
          api.audio.play('pickup');
          if (l.kind === 'HEART') {
            h.hp = Math.min(h.maxHp, h.hp + 35);
            st.texts.push({ x: h.x, y: h.y - 24, text: '+35 HP', color: '#4ade80', life: 0.9 });
          } else if (l.kind === 'GOLD') {
            st.gold += 25;
            st.score += 100;
            st.texts.push({ x: h.x, y: h.y - 24, text: '+25 GOLD', color: '#facc15', life: 0.9 });
          } else {
            h.weapon = l.kind;
            h.weaponTimer = 14;
            st.texts.push({ x: h.x, y: h.y - 24, text: `${l.kind}!`, color: '#38bdf8', life: 1.0 });
          }
          st.loots.splice(i, 1);
          break;
        }
      }
    }

    // Particles & floating text
    for (let i = st.particles.length - 1; i >= 0; i--) {
      const p = st.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) st.particles.splice(i, 1);
    }
    for (let i = st.texts.length - 1; i >= 0; i--) {
      const t = st.texts[i];
      t.y -= 34 * dt;
      t.life -= dt;
      if (t.life <= 0) st.texts.splice(i, 1);
    }
  },

  render(ctx, w, h, st, viewPlayer, isDual) {
    // Camera setup: individual full-screen camera in Dual Monitor, shared smart camera in Single Monitor
    let camX, camY, zoom;
    let shake = 0;
    if (viewPlayer === 'single') {
      const h0 = st.heroes[0];
      const h1 = st.heroes[1];
      camX = (h0.x + h1.x) * 0.5;
      camY = (h0.y + h1.y) * 0.5;
      const spanX = Math.abs(h0.x - h1.x) + 460;
      const spanY = Math.abs(h0.y - h1.y) + 340;
      zoom = Math.max(0.55, Math.min(1.05, Math.min(w / spanX, h / spanY)));
      shake = Math.max(st.shake[0], st.shake[1]);
    } else {
      const focus = st.heroes[viewPlayer];
      camX = focus.x;
      camY = focus.y;
      zoom = Math.min(w, h) / 640;
      shake = st.shake[viewPlayer] || 0;
    }

    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    ctx.fillStyle = '#0c0a09';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2 + sx, h / 2 + sy);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    // Pixel stone dungeon floor
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(40, 40, ARENA_W - 80, ARENA_H - 80);

    // Flagstone tile grid
    const tile = 64;
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 2;
    for (let x = 40; x <= ARENA_W - 40; x += tile) {
      ctx.beginPath(); ctx.moveTo(x, 40); ctx.lineTo(x, ARENA_H - 40); ctx.stroke();
    }
    for (let y = 40; y <= ARENA_H - 40; y += tile) {
      ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(ARENA_W - 40, y); ctx.stroke();
    }

    // Outer dungeon walls
    ctx.strokeStyle = '#57534e';
    ctx.lineWidth = 18;
    ctx.strokeRect(36, 36, ARENA_W - 72, ARENA_H - 72);

    // Warm torchlight pools
    for (const t of TORCHES) {
      const flicker = 165 + Math.sin(st.time * 10 + t.x) * 14;
      const g = ctx.createRadialGradient(t.x, t.y, 6, t.x, t.y, flicker);
      g.addColorStop(0, 'rgba(251, 146, 60, 0.28)');
      g.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(t.x, t.y, flicker, 0, Math.PI * 2);
      ctx.fill();

      // Torch flame
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(t.x - 5, t.y - 5, 10, 10);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(t.x - 2, t.y - 3, 4, 4);
    }

    // Stone pillars (chunky pixel bevel)
    for (const b of PILLARS) {
      ctx.fillStyle = '#44403c';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#57534e';
      ctx.fillRect(b.x, b.y, b.w, 12);
      ctx.fillStyle = '#292524';
      ctx.fillRect(b.x, b.y + b.h - 14, b.w, 14);
      ctx.strokeStyle = '#78716c';
      ctx.lineWidth = 3;
      ctx.strokeRect(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3);
    }

    // Loot pickups
    for (const l of st.loots) {
      const bob = Math.sin(st.time * 6 + l.x) * 4;
      const col = l.kind === 'HEART' ? '#ef4444' : l.kind === 'GOLD' ? '#facc15' : '#38bdf8';
      ctx.fillStyle = col;
      ctx.fillRect(l.x - 10, l.y - 10 + bob, 20, 20);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(l.x - 10, l.y - 10 + bob, 20, 20);
      ctx.fillStyle = '#fff';
      ctx.font = '800 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(l.kind, l.x, l.y - 16 + bob);
    }

    // Enemies
    for (const e of st.enemies) {
      ctx.save();
      ctx.translate(e.x, e.y);
      const col = e.slowTimer > 0 ? '#67e8f9' : e.type === 'slime' ? '#22c55e' : e.type === 'mage' ? '#a855f7' : e.type === 'boss' ? '#dc2626' : '#e7e5e4';
      // Chunky pixel body
      ctx.fillStyle = col;
      ctx.fillRect(-e.r, -e.r, e.r * 2, e.r * 2);
      ctx.fillStyle = '#0c0a09';
      ctx.fillRect(-e.r * 0.5, -e.r * 0.3, 6, 6);
      ctx.fillRect(e.r * 0.2, -e.r * 0.3, 6, 6);

      if (e.type === 'boss') {
        // Golden Lich Crown
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-20, -e.r - 12, 40, 12);
      }

      // HP bar
      const bw = e.r * 2.2;
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(-bw / 2, -e.r - 18, bw, 6);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-bw / 2, -e.r - 18, bw * Math.max(0, e.hp / e.maxHp), 6);
      ctx.restore();
    }

    // Heroes
    for (const h of st.heroes) {
      ctx.save();
      ctx.translate(h.x, h.y);

      if (h.downed) {
        // Revive ring
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 42, 0, Math.PI * 2);
        ctx.stroke();
        if (h.reviveProgress > 0) {
          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(0, 0, 42, -Math.PI / 2, -Math.PI / 2 + h.reviveProgress * Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(-16, -10, 32, 20);
        ctx.fillStyle = '#fecaca';
        ctx.font = '900 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`REVIVE! ${Math.ceil(h.bleedTimer)}s`, 0, -24);
      } else {
        if (h.invuln > 0 && Math.floor(st.time * 20) % 2 === 0) ctx.globalAlpha = 0.5;
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath(); ctx.ellipse(0, 14, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
        // Cloak & torso
        ctx.fillStyle = h.cloak;
        ctx.fillRect(-14, -14, 28, 28);
        ctx.fillStyle = h.color;
        ctx.fillRect(-10, -16, 20, 14);
        // Eyes toward aim
        ctx.fillStyle = '#fff';
        ctx.fillRect(h.aimX * 4 - 4, -12, 3, 4);
        ctx.fillRect(h.aimX * 4 + 2, -12, 3, 4);
        // Aim reticle
        ctx.strokeStyle = h.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(h.aimX * 44, h.aimY * 44, 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        // Player label
        ctx.fillStyle = h.color;
        ctx.font = '800 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`P${h.id + 1}`, 0, -24);
      }
      ctx.restore();
    }

    // Bullets
    for (const b of st.bullets) {
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }
    for (const b of st.eBullets) {
      ctx.fillStyle = '#e879f9';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.45, 0, Math.PI * 2); ctx.fill();
    }

    // Particles & damage numbers
    for (const p of st.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life * 2.5);
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    ctx.font = '900 14px monospace';
    ctx.textAlign = 'center';
    for (const t of st.texts) {
      ctx.fillStyle = t.color;
      ctx.globalAlpha = Math.min(1, t.life * 1.6);
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore(); // end world transform

    // Dual-Monitor Teammate Compass Arrow if partner is offscreen
    if (viewPlayer !== 'single') {
      const me = st.heroes[viewPlayer];
      const ally = st.heroes[1 - viewPlayer];
      const relX = (ally.x - camX) * zoom;
      const relY = (ally.y - camY) * zoom;
      if (Math.abs(relX) > w * 0.45 || Math.abs(relY) > h * 0.45) {
        const ang = Math.atan2(relY, relX);
        const ax = w / 2 + Math.cos(ang) * (Math.min(w, h) * 0.4);
        const ay = h / 2 + Math.sin(ang) * (Math.min(w, h) * 0.36);
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = ally.downed ? '#ef4444' : ally.color;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-10, -10);
        ctx.lineTo(-10, 10);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = ally.downed ? '#fca5a5' : ally.color;
        ctx.font = '900 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(ally.downed ? `REVIVE P${ally.id + 1}!` : `P${ally.id + 1}`, ax, ay + 22);
      }
    }

    // Top HUD
    ctx.fillStyle = 'rgba(12, 10, 9, 0.8)';
    ctx.beginPath();
    ctx.roundRect(16, 14, 340, 74, 12);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 18px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`WAVE ${st.wave}`, 30, 40);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 14px monospace';
    ctx.fillText(`SCORE ${st.score}  ·  LEFT ${st.enemies.length + st.enemiesToSpawn}`, 130, 40);

    // P1 & P2 HP bars
    st.heroes.forEach((hr, idx) => {
      const bx = 30 + idx * 160;
      ctx.fillStyle = hr.color;
      ctx.font = '800 11px monospace';
      ctx.fillText(`P${idx + 1} ${hr.weapon}`, bx, 60);
      ctx.fillStyle = '#292524';
      ctx.fillRect(bx, 66, 142, 10);
      ctx.fillStyle = hr.downed ? '#ef4444' : hr.color;
      ctx.fillRect(bx, 66, 142 * Math.max(0, hr.hp / hr.maxHp), 10);
    });

    if (isDual && viewPlayer !== 'single') {
      drawScreenBadge(ctx, w, `PLAYER ${viewPlayer + 1}`, st.heroes[viewPlayer].color);
    }

    if (st.waveBanner > 0 && !st.matchOver) {
      drawRoundBanner(ctx, w, h, `WAVE ${st.wave}`, st.wave % 3 === 0 ? 'BOSS INCOMING — LICH KING!' : 'SURVIVE TOGETHER!', '#f59e0b');
    } else if (st.matchOver) {
      drawRoundBanner(ctx, w, h, 'CRYPT FALLEN', `Reached Wave ${st.wave} · Score ${st.score}  |  A: Retry · B: Hub`, '#ef4444');
    }

    drawXboxHintBar(ctx, w, h, [
      { btn: 'LS', label: 'Move' },
      { btn: 'RS', label: 'Aim & Shoot' },
      { btn: 'LB', label: 'Dodge Roll' },
      { btn: 'RB', label: 'Arcane Nova' },
      { btn: '☰', label: 'Pause' },
    ], 'rgba(12, 10, 9, 0.85)');
  },
};

function spawnEnemy(st) {
  const edge = Math.floor(Math.random() * 4);
  let x, y;
  if (edge === 0) { x = 90 + Math.random() * (ARENA_W - 180); y = 85; }
  else if (edge === 1) { x = 90 + Math.random() * (ARENA_W - 180); y = ARENA_H - 85; }
  else if (edge === 2) { x = 85; y = 90 + Math.random() * (ARENA_H - 180); }
  else { x = ARENA_W - 85; y = 90 + Math.random() * (ARENA_H - 180); }

  const r = Math.random();
  let type = 'slime';
  if (st.wave >= 2 && r > 0.72) type = 'mage';
  else if (r > 0.42) type = 'skeleton';

  const scale = 1 + (st.wave - 1) * 0.14;
  st.enemies.push({
    type,
    x,
    y,
    r: type === 'slime' ? 15 : type === 'mage' ? 16 : 14,
    hp: Math.round((type === 'mage' ? 52 : type === 'skeleton' ? 68 : 42) * scale),
    maxHp: Math.round((type === 'mage' ? 52 : type === 'skeleton' ? 68 : 42) * scale),
    speed: type === 'skeleton' ? 148 : type === 'mage' ? 105 : 118,
    shootCd: 1.2 + Math.random(),
    slowTimer: 0,
  });
}

function damageHero(st, h, dmg, api) {
  h.hp = Math.max(0, h.hp - dmg);
  h.invuln = 0.75;
  st.shake[h.id] = 8;
  api.audio.play('hit');
  api.rumble(h.id, 130, 0.6, 0.5);
  st.texts.push({ x: h.x, y: h.y - 20, text: `-${dmg}`, color: '#ef4444', life: 0.7 });
  if (h.hp <= 0) {
    h.downed = true;
    h.bleedTimer = 18;
    h.reviveProgress = 0;
    api.audio.play('explode');
    api.rumble(h.id, 280, 0.8, 0.9);
  }
}
