// games/pipeBrawl.js — PIPE BRAWL '88 (Loving Tribute to Super Mario Bros. 3 NES Battle Mode!)

import { drawRoundBanner, drawXboxHintBar, drawScreenBadge } from '../core/ui.js';

// Classic 4:3-ish NES arcade proportions scaled crisply onto any monitor
const W = 960;
const H = 640;
const FLOOR_Y = 584;
const GRAVITY = 1480;
const MOVE_ACCEL = 1950;
const MAX_RUN = 305;
const JUMP_VEL = -685; // rises about 158px; the top ledges are 144px above the middle island

// Classic Mario Bros. / SMB3 Battle 3-tier platform geometry (with wrap-around edges!)
// Each platform is split into 32px bricks so individual bricks physically bulge upward when head-bonked!
const PLATFORM_SPECS = [
  // Top tier (left & right ledges with center gap)
  { x: 0, y: 192, cols: 12 },
  { x: W - 12 * 32, y: 192, cols: 12 },
  // Middle tier (center island + outer wing ledges)
  { x: 256, y: 336, cols: 14 },
  { x: 0, y: 368, cols: 5 },
  { x: W - 5 * 32, y: 368, cols: 5 },
  // Bottom tier (left & right ledges flanking the center POW block!)
  { x: 0, y: 472, cols: 11 },
  { x: W - 11 * 32, y: 472, cols: 11 },
];

const POW_BOX = { x: W / 2 - 26, y: 454, w: 52, h: 40 };

function buildBricks() {
  const bricks = [];
  for (const spec of PLATFORM_SPECS) {
    for (let c = 0; c < spec.cols; c++) {
      bricks.push({
        x: spec.x + c * 32,
        y: spec.y,
        w: 32,
        h: 24,
        bump: 0, // >0 animates upward bulge when hit from below!
      });
    }
  }
  return bricks;
}

function wrapX(ent) {
  if (ent.x < -14) ent.x += W + 28;
  else if (ent.x > W + 14) ent.x -= W + 28;
}

function makePlayer(id) {
  return {
    id,
    x: id === 0 ? 220 : W - 220,
    y: FLOOR_Y - 38,
    vx: 0,
    vy: 0,
    w: 28,
    h: 38,
    facing: id === 0 ? 1 : -1,
    grounded: false,
    coins: 0,
    invuln: 1.4,
    stunTimer: 0,
    deadTimer: 0,
    walkPhase: 0,
    capColor: id === 0 ? '#ef4444' : '#22c55e',
    overallColor: id === 0 ? '#2563eb' : '#1e3a8a',
    accent: id === 0 ? '#f87171' : '#4ade80',
  };
}

export const pipeBrawl = {
  id: 'pipe-brawl',
  title: "PIPE BRAWL '88",
  mode: 'VERSUS',
  styleLabel: '8-BIT NES BATTLE',
  icon: '🍄',
  accent: '#ef4444',
  cardBg: 'linear-gradient(135deg, #0b1026 0%, #14532d 48%, #dc2626 100%)',
  tagline: 'A loving tribute to Mario 3 NES Battle Mode! Bump bricks, hit the POW block, stomp your rival, first to 5 Coins!',
  description: 'Classic wrap-around 8-bit pipe arena! Head-bonk bricks underneath turtles, crabs, and hops-flies to flip them, then kick them for Golden Battle Coins—or launch sliding shells and head-stomp your rival to knock their coins loose! First to 5 Coins wins.',
  dualPerk: 'Dedicated P1 & P2 NES Arcade Cabinet displays with full-screen crisp pixel action, live rival steal callouts, and individual rumble!',
  controls: [
    { buttons: ['LS'], action: 'Run & Wrap Screen Edges (or D-Pad)' },
    { buttons: ['A'], action: 'Jump / Head-Bonk Bricks / Stomp Rival' },
    { buttons: ['X', 'RT'], action: 'Hold to Sprint Faster' },
    { buttons: ['B'], action: 'Fast-Drop Stomp in Midair' },
  ],

  init() {
    return {
      time: 0,
      winGoal: 5,
      introTimer: 1.6,
      matchOver: false,
      winner: null,
      bricks: buildBricks(),
      pow: { charges: 3, bump: 0, respawnTimer: 0 },
      players: [makePlayer(0), makePlayer(1)],
      enemies: [],
      coins: [],
      fireball: null,
      fireballTimer: 16,
      spawnTimer: 1.2,
      coinPipeTimer: 6.5,
      spawnSide: 0,
      particles: [],
      popups: [],
      shake: 0,
      powFlash: 0,
    };
  },

  update(st, pads, dt, api) {
    st.time += dt;
    st.shake = Math.max(0, st.shake - dt * 36);
    st.powFlash = Math.max(0, st.powFlash - dt * 4);

    for (const br of st.bricks) {
      if (br.bump > 0) br.bump = Math.max(0, br.bump - dt * 6.5);
    }
    if (st.pow.bump > 0) st.pow.bump = Math.max(0, st.pow.bump - dt * 6);
    if (st.pow.charges <= 0) {
      st.pow.respawnTimer -= dt;
      if (st.pow.respawnTimer <= 0) {
        st.pow.charges = 3;
        st.pow.bump = 0.8;
        api.audio.play('nesPipe');
      }
    }

    if (st.matchOver) return;
    if (st.introTimer > 0) {
      st.introTimer = Math.max(0, st.introTimer - dt);
      return;
    }

    // Spawn classic NES enemies from top pipes (Turtles, Crabs, Fighter Flies!)
    st.spawnTimer -= dt;
    if (st.spawnTimer <= 0 && st.enemies.length < 6) {
      st.spawnTimer = 3.1;
      const side = st.spawnSide % 2;
      st.spawnSide++;
      const roll = Math.random();
      const type = roll < 0.48 ? 'turtle' : roll < 0.78 ? 'crab' : 'fly';
      st.enemies.push({
        type,
        x: side === 0 ? 78 : W - 78,
        y: 124,
        vx: (side === 0 ? 1 : -1) * (type === 'fly' ? 115 : 105),
        vy: 0,
        w: 30,
        h: 28,
        state: 'walk', // 'walk' | 'angry' | 'flipped' | 'shell'
        flipTimer: 0,
        shellOwner: -1,
        hopTimer: 0.7,
        grounded: false,
      });
      api.audio.play('nesPipe');
    }

    // Periodic bonus Golden Coin bursting from a top pipe (classic SMB3 Battle excitement!)
    st.coinPipeTimer -= dt;
    if (st.coinPipeTimer <= 0 && st.coins.length < 4) {
      st.coinPipeTimer = 8.5;
      const leftSide = Math.random() < 0.5;
      st.coins.push({
        x: leftSide ? 86 : W - 86,
        y: 128,
        vx: (leftSide ? 1 : -1) * 145,
        vy: -120,
        r: 13,
        life: 16,
        bounces: 0,
      });
      api.audio.play('nesPipe');
    }

    // Bouncing classic Mario Bros. Fireball hazard
    if (!st.fireball) {
      st.fireballTimer -= dt;
      if (st.fireballTimer <= 0) {
        const fromLeft = Math.random() < 0.5;
        st.fireball = {
          x: fromLeft ? 10 : W - 10,
          y: 260 + Math.random() * 180,
          vx: (fromLeft ? 1 : -1) * 175,
          vy: -160,
          life: 11,
        };
      }
    } else {
      const fb = st.fireball;
      fb.life -= dt;
      fb.x += fb.vx * dt;
      fb.y += fb.vy * dt;
      fb.vy += 420 * dt;
      if (fb.y > FLOOR_Y - 12) { fb.y = FLOOR_Y - 12; fb.vy = -310; }
      if (fb.y < 80) { fb.y = 80; fb.vy = 160; }
      wrapX(fb);
      if (fb.life <= 0) {
        st.fireball = null;
        st.fireballTimer = 14;
      }
    }

    // Update Players
    for (let i = 0; i < 2; i++) {
      const p = st.players[i];
      const pad = pads[i];

      if (p.deadTimer > 0) {
        p.deadTimer -= dt;
        if (p.deadTimer <= 0) {
          // Respawn on classic top respawn platform!
          p.x = i === 0 ? 290 : W - 290;
          p.y = 104;
          p.vx = 0;
          p.vy = 0;
          p.invuln = 2.2;
          p.stunTimer = 0;
        }
        continue;
      }

      p.invuln = Math.max(0, p.invuln - dt);
      p.stunTimer = Math.max(0, p.stunTimer - dt);

      const moveIn = Math.abs(pad.lx) > 0.12 ? pad.lx : (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
      const sprint = pad.x || pad.rt > 0.35 ? 1.24 : 1.0;

      if (p.stunTimer <= 0) {
        if (Math.abs(moveIn) > 0.08) {
          p.vx += moveIn * MOVE_ACCEL * sprint * dt;
          p.facing = moveIn > 0 ? 1 : -1;
          if (p.grounded) p.walkPhase += Math.abs(p.vx) * dt * 0.06;
        } else {
          // Classic snappy-yet-slightly-slippery NES skid friction!
          const fric = p.grounded ? 1400 : 320;
          if (Math.abs(p.vx) <= fric * dt) p.vx = 0;
          else p.vx -= Math.sign(p.vx) * fric * dt;
        }
        p.vx = Math.max(-MAX_RUN * sprint, Math.min(MAX_RUN * sprint, p.vx));

        // Jump!
        if (api.justPressed(i, 'a') && p.grounded) {
          p.vy = JUMP_VEL;
          p.grounded = false;
          api.audio.play('nesJump');
        }
        // Variable jump height (release A early for crisp short hops!)
        if (!pad.a && p.vy < -240) {
          p.vy *= Math.pow(0.25, dt * 8);
        }
        // Fast-drop stomp with B in midair
        if (api.justPressed(i, 'b') && !p.grounded && p.vy < 380) {
          p.vy = 460;
        }
      } else {
        p.vx *= Math.pow(0.15, dt);
      }

      // Gravity & horizontal movement
      const vy0 = p.vy;
      p.vy = Math.min(820, p.vy + GRAVITY * dt);
      const prevY = p.y;
      p.x += p.vx * dt;
      wrapX(p);
      p.y += (vy0 + p.vy) * 0.5 * dt; // averaged, so jumps reach the same height at any refresh rate
      p.grounded = false;

      // Floor collision
      if (p.y + p.h >= FLOOR_Y) {
        p.y = FLOOR_Y - p.h;
        p.vy = 0;
        p.grounded = true;
      }

      // Brick platform collisions (landing ON TOP vs HEAD-BONKING FROM BELOW!)
      for (const br of st.bricks) {
        const overlapX = p.x + p.w * 0.42 > br.x && p.x - p.w * 0.42 < br.x + br.w;
        if (!overlapX) continue;

        // Landing on top of brick
        if (p.vy >= 0 && prevY + p.h <= br.y + 10 && p.y + p.h >= br.y) {
          p.y = br.y - p.h;
          p.vy = 0;
          p.grounded = true;
        }
        // Head-bonking brick from underneath!!
        else if (p.vy < 0 && prevY >= br.y + br.h - 10 && p.y <= br.y + br.h) {
          p.y = br.y + br.h;
          p.vy = 110;
          bumpBrick(st, br, i, api);
        }
      }

      // POW Block collision (head-bonk from below OR jump-stomp from above!)
      if (st.pow.charges > 0) {
        const px1 = p.x - p.w * 0.45;
        const px2 = p.x + p.w * 0.45;
        if (px2 > POW_BOX.x && px1 < POW_BOX.x + POW_BOX.w) {
          if (p.vy < 0 && prevY >= POW_BOX.y + POW_BOX.h - 10 && p.y <= POW_BOX.y + POW_BOX.h) {
            p.y = POW_BOX.y + POW_BOX.h;
            p.vy = 130;
            triggerPow(st, i, api);
          } else if (p.vy >= 0 && prevY + p.h <= POW_BOX.y + 10 && p.y + p.h >= POW_BOX.y) {
            p.y = POW_BOX.y - p.h;
            p.vy = 0;
            p.grounded = true;
          }
        }
      }

      // Fireball hazard hit
      if (st.fireball && p.invuln <= 0 && Math.hypot(p.x - st.fireball.x, (p.y + p.h / 2) - st.fireball.y) < 24) {
        knockCoinLoose(st, p, -1, api);
        st.fireball = null;
        st.fireballTimer = 14;
      }
    }

    // Player-vs-Player Mario 3 Classic Battle Interactions (HEAD-STOMP STEAL + Body Bump!)
    const p0 = st.players[0];
    const p1 = st.players[1];
    if (p0.deadTimer <= 0 && p1.deadTimer <= 0) {
      const dx = p1.x - p0.x;
      const dy = (p1.y + p1.h / 2) - (p0.y + p0.h / 2);
      if (Math.abs(dx) < 28 && Math.abs(dy) < 34) {
        // Check if P0 stomped P1 from above
        if (p0.vy > 60 && p0.y + p0.h < p1.y + p1.h * 0.65 && p1.invuln <= 0) {
          p0.vy = -510;
          stompRival(st, p0, p1, api);
        } else if (p1.vy > 60 && p1.y + p1.h < p0.y + p0.h * 0.65 && p0.invuln <= 0) {
          p1.vy = -510;
          stompRival(st, p1, p0, api);
        } else {
          // Classic bouncy side shoulder-bump!
          const dir = dx >= 0 ? 1 : -1;
          p0.vx = -dir * 240;
          p1.vx = dir * 240;
          p0.x -= dir * 4;
          p1.x += dir * 4;
          api.audio.play('nesBump');
          api.rumble(0, 60, 0.3, 0.25);
          api.rumble(1, 60, 0.3, 0.25);
        }
      }
    }

    // Update Enemies (Turtles, Crabs, Fighter Flies, and Sliding Shells!)
    for (let i = st.enemies.length - 1; i >= 0; i--) {
      const e = st.enemies[i];

      if (e.state === 'flipped') {
        e.flipTimer -= dt;
        e.vx *= Math.pow(0.08, dt);
        if (e.flipTimer <= 0) {
          // Wakes back up ANGRY & FAST!
          e.state = 'angry';
          e.vx = (Math.random() < 0.5 ? -1 : 1) * 165;
        }
      } else if (e.type === 'fly' && e.grounded && e.state !== 'shell') {
        e.hopTimer -= dt;
        if (e.hopTimer <= 0) {
          e.vy = -380;
          e.grounded = false;
          e.hopTimer = 0.65;
        }
      }

      e.vy = Math.min(720, e.vy + GRAVITY * 0.85 * dt);
      const prevY = e.y;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.grounded = false;

      if (e.y + e.h >= FLOOR_Y) {
        e.y = FLOOR_Y - e.h;
        e.vy = 0;
        e.grounded = true;
      }

      // Platform collision for enemies
      for (const br of st.bricks) {
        if (e.x + 12 > br.x && e.x - 12 < br.x + br.w) {
          if (e.vy >= 0 && prevY + e.h <= br.y + 12 && e.y + e.h >= br.y) {
            e.y = br.y - e.h;
            e.vy = 0;
            e.grounded = true;
          }
        }
      }

      // Bottom Corner Pipes: grounded walking enemies warp back to the TOP pipes!
      if (e.grounded && e.y + e.h >= FLOOR_Y - 2 && e.state !== 'flipped') {
        if ((e.x < 54 && e.vx < 0) || (e.x > W - 54 && e.vx > 0)) {
          if (e.state === 'shell') {
            // Sliding shell vanishes into pipe cleanly
            st.enemies.splice(i, 1);
            continue;
          }
          const leftOut = e.x > W / 2;
          e.x = leftOut ? 78 : W - 78;
          e.y = 124;
          e.vx = (leftOut ? 1 : -1) * Math.abs(e.vx);
          e.vy = 0;
          api.audio.play('nesPipe');
        }
      } else {
        wrapX(e);
      }

      // Sliding shell kills other enemies too!
      if (e.state === 'shell') {
        for (let j = st.enemies.length - 1; j >= 0; j--) {
          if (i === j) continue;
          const o = st.enemies[j];
          if (o && Math.hypot(o.x - e.x, o.y - e.y) < 28) {
            spawnCoinAt(st, o.x, o.y, (Math.random() - 0.5) * 160, -280);
            burstPixels(st, o.x, o.y, '#4ade80', 10);
            st.enemies.splice(j, 1);
            if (j < i) i--;
            api.audio.play('nesKick');
          }
        }
      }

      // Player interactions with enemy
      for (let pi = 0; pi < 2; pi++) {
        const p = st.players[pi];
        if (p.deadTimer > 0) continue;
        if (Math.abs(p.x - e.x) < 26 && Math.abs((p.y + p.h / 2) - (e.y + e.h / 2)) < 28) {
          if (e.state === 'flipped') {
            // KICK FLIPPED ENEMY! Spawns a Golden Battle Coin AND launches turtles as sliding shells!
            api.audio.play('nesKick');
            api.rumble(pi, 110, 0.5, 0.5);
            spawnCoinAt(st, e.x, e.y - 12, -p.facing * 120, -320);
            st.popups.push({ x: e.x, y: e.y - 20, text: 'KICK!', color: '#facc15', life: 0.75 });
            if (e.type === 'turtle') {
              e.state = 'shell';
              e.vx = p.facing * 490;
              e.vy = -60;
              e.shellOwner = pi;
              e.x += p.facing * 24;
            } else {
              burstPixels(st, e.x, e.y, e.type === 'crab' ? '#f97316' : '#c084fc', 14);
              st.enemies.splice(i, 1);
            }
            break;
          } else if (e.state === 'shell') {
            if (e.shellOwner !== pi && p.invuln <= 0) {
              knockCoinLoose(st, p, e.shellOwner, api);
              e.vx = -e.vx;
            }
          } else if (p.invuln <= 0) {
            // Touched upright enemy -> player gets knocked & loses a coin!
            knockCoinLoose(st, p, -1, api);
          }
        }
      }
    }

    // Golden Battle Coins (First to 5 Wins!)
    for (let i = st.coins.length - 1; i >= 0; i--) {
      const c = st.coins[i];
      c.life -= dt;
      c.vy = Math.min(620, c.vy + GRAVITY * 0.75 * dt);
      const prevY = c.y;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      wrapX(c);

      if (c.y + c.r >= FLOOR_Y) {
        c.y = FLOOR_Y - c.r;
        c.vy = -Math.abs(c.vy) * 0.62;
        c.vx *= 0.85;
        if (Math.abs(c.vy) < 40) c.vy = 0;
      }
      for (const br of st.bricks) {
        if (c.x + c.r > br.x && c.x - c.r < br.x + br.w) {
          if (c.vy >= 0 && prevY + c.r <= br.y + 10 && c.y + c.r >= br.y) {
            c.y = br.y - c.r;
            c.vy = -Math.abs(c.vy) * 0.55;
            c.vx *= 0.86;
          }
        }
      }

      if (c.life <= 0) { st.coins.splice(i, 1); continue; }

      for (let pi = 0; pi < 2; pi++) {
        const p = st.players[pi];
        if (p.deadTimer > 0) continue;
        if (Math.hypot(p.x - c.x, (p.y + p.h / 2) - c.y) < 30) {
          p.coins++;
          api.audio.play('nesCoin');
          api.rumble(pi, 90, 0.4, 0.35);
          burstPixels(st, c.x, c.y, '#facc15', 10);
          st.popups.push({ x: c.x, y: c.y - 16, text: '+1 COIN!', color: '#fde047', life: 0.9 });
          st.coins.splice(i, 1);
          if (p.coins >= st.winGoal) {
            st.matchOver = true;
            st.winner = pi;
            api.audio.play('win');
            api.rumble(pi, 320, 0.8, 0.9);
          }
          break;
        }
      }
    }

    // Particles & popups
    for (let i = st.particles.length - 1; i >= 0; i--) {
      const pt = st.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 400 * dt;
      pt.life -= dt;
      if (pt.life <= 0) st.particles.splice(i, 1);
    }
    for (let i = st.popups.length - 1; i >= 0; i--) {
      const pp = st.popups[i];
      pp.y -= 42 * dt;
      pp.life -= dt;
      if (pp.life <= 0) st.popups.splice(i, 1);
    }
  },

  render(ctx, w, h, st, viewPlayer, isDual) {
    const scale = Math.min((w - 24) / W, (h - 92) / H);
    const ox = (w - W * scale) / 2;
    const oy = (h - 34 - H * scale) / 2 + 14;
    const sx = (Math.random() - 0.5) * st.shake;
    const sy = (Math.random() - 0.5) * st.shake;

    // Classic jet-black NES arcade cabinet surround
    ctx.fillStyle = '#05060d';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(ox + sx, oy + sy);
    ctx.scale(scale, scale);

    // Classic midnight-black SMB3 Battle arena backdrop
    ctx.fillStyle = '#080b18';
    ctx.fillRect(0, 0, W, H);

    // Crisp retro pixel border frame
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);

    // Subtle wrap-around edge portal arrows
    ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.font = '900 18px monospace';
    ctx.textAlign = 'center';
    for (const wy of [260, 425]) {
      ctx.fillText('◀', 12, wy);
      ctx.fillText('▶', W - 12, wy);
    }

    // Bottom classic blue-stone NES floor
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(0, FLOOR_Y, W, 6);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 32) {
      ctx.strokeRect(x, FLOOR_Y + 6, 32, 24);
      ctx.strokeRect(x + 16, FLOOR_Y + 30, 32, 26);
    }

    // 4 Iconic Glossy Green NES Warp Pipes (2 Top, 2 Bottom)
    drawPipe(ctx, 0, 96, 74, 52, true);
    drawPipe(ctx, W - 74, 96, 74, 52, false);
    drawPipe(ctx, 0, FLOOR_Y - 52, 66, 52, true);
    drawPipe(ctx, W - 66, FLOOR_Y - 52, 66, 52, false);

    // Brick Platforms (individual bricks bulge upward when head-bonked!)
    for (const br of st.bricks) {
      const lift = Math.sin(br.bump * Math.PI) * 14;
      const by = br.y - lift;
      ctx.fillStyle = '#b45309';
      ctx.fillRect(br.x + 1, by, br.w - 2, br.h);
      // NES brick highlight & mortar lines
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(br.x + 2, by + 1, br.w - 4, 4);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(br.x + 1, by + 11, br.w - 2, 2);
      ctx.fillRect(br.x + 15, by + 1, 2, 10);
      ctx.fillRect(br.x + 7, by + 13, 2, 10);
      ctx.fillRect(br.x + 23, by + 13, 2, 10);
    }

    // Iconic POW Block!
    if (st.pow.charges > 0) {
      const pLift = Math.sin(st.pow.bump * Math.PI) * 14;
      const shrink = (3 - st.pow.charges) * 7;
      const py = POW_BOX.y + shrink - pLift;
      const ph = POW_BOX.h - shrink;

      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(POW_BOX.x, py, POW_BOX.w, ph);
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 3;
      ctx.strokeRect(POW_BOX.x + 1.5, py + 1.5, POW_BOX.w - 3, ph - 3);
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 17px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('POW', POW_BOX.x + POW_BOX.w / 2, py + ph / 2 + 1);
    }

    // Golden Battle Coins (spinning NES coins!)
    for (const c of st.coins) {
      const spin = Math.max(0.25, Math.abs(Math.cos(st.time * 7 + c.x * 0.05)));
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(spin, 1);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, 0, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(-3, -7, 6, 14);
      ctx.restore();
    }

    // Bouncing Fireball
    if (st.fireball) {
      const fb = st.fireball;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(fb.x, fb.y, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(fb.x, fb.y, 6 + Math.sin(st.time * 24) * 2, 0, Math.PI * 2); ctx.fill();
    }

    // Classic NES Enemies (Shell Creepers, Crabs, Fighter Flies)
    for (const e of st.enemies) {
      ctx.save();
      ctx.translate(e.x, e.y + e.h / 2);
      if (e.state === 'flipped') ctx.scale(1, -1);

      if (e.type === 'turtle') {
        const col = e.state === 'angry' ? '#ef4444' : '#22c55e';
        // Rounded pixel shell
        ctx.fillStyle = col;
        ctx.fillRect(-14, -12, 28, 18);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-12, 6, 24, 5);
        if (e.state !== 'shell') {
          const dir = e.vx >= 0 ? 1 : -1;
          ctx.fillStyle = '#fde047';
          ctx.fillRect(dir > 0 ? 10 : -18, -4, 9, 10);
          ctx.fillStyle = '#000';
          ctx.fillRect(dir > 0 ? 15 : -16, -2, 3, 3);
        }
      } else if (e.type === 'crab') {
        ctx.fillStyle = e.state === 'angry' ? '#dc2626' : '#f97316';
        ctx.fillRect(-15, -8, 30, 16);
        // Raised claws
        ctx.fillRect(-18, -16, 7, 10);
        ctx.fillRect(11, -16, 7, 10);
        ctx.fillStyle = '#fff';
        ctx.fillRect(-7, -4, 5, 5);
        ctx.fillRect(2, -4, 5, 5);
      } else {
        // Fighter Fly
        ctx.fillStyle = e.state === 'angry' ? '#ec4899' : '#a855f7';
        ctx.fillRect(-12, -8, 24, 16);
        const wingY = Math.sin(st.time * 28) * 5;
        ctx.fillStyle = '#e0e7ff';
        ctx.fillRect(-18, -14 + wingY, 10, 8);
        ctx.fillRect(8, -14 + wingY, 10, 8);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-6, -3, 4, 4);
        ctx.fillRect(2, -3, 4, 4);
      }

      if (e.state === 'flipped' && e.flipTimer < 2.0 && Math.floor(st.time * 16) % 2 === 0) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.strokeRect(-16, -14, 32, 28);
      }
      ctx.restore();
    }

    // Players (Chunky 8-bit NES Plumber Sprites!)
    for (const p of st.players) {
      if (p.deadTimer > 0) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.invuln > 0 && Math.floor(st.time * 20) % 2 === 0) ctx.globalAlpha = 0.45;
      if (p.stunTimer > 0) ctx.translate((Math.random() - 0.5) * 4, 0);

      ctx.save();
      ctx.scale(p.facing, 1);

      // Iconic Cap
      ctx.fillStyle = p.capColor;
      ctx.fillRect(-11, 0, 22, 8);
      ctx.fillRect(-6, 4, 20, 4); // bill facing forward

      // Face + Mustache
      ctx.fillStyle = '#fed7aa';
      ctx.fillRect(-9, 8, 18, 11);
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(3, 10, 3, 4); // eye
      ctx.fillRect(1, 15, 9, 3); // classic mustache!

      // Shirt & Overalls
      ctx.fillStyle = p.capColor;
      ctx.fillRect(-11, 19, 22, 10);
      ctx.fillStyle = p.overallColor;
      ctx.fillRect(-9, 21, 18, 12);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-6, 22, 3, 3); // gold buttons
      ctx.fillRect(3, 22, 3, 3);

      // Animated boots
      const stride = p.grounded ? Math.sin(p.walkPhase) * 5 : 4;
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-10 - stride, 32, 9, 6);
      ctx.fillRect(1 + stride, 32, 9, 6);

      ctx.restore();

      // Floating P1 / P2 indicator + coin pips above head
      ctx.globalAlpha = 1;
      ctx.fillStyle = p.accent;
      ctx.font = '900 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`P${p.id + 1}`, 0, -8);
      ctx.restore();
    }

    // Particles & Popups
    for (const pt of st.particles) {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = Math.max(0, pt.life * 2.5);
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    ctx.font = '900 15px monospace';
    ctx.textAlign = 'center';
    for (const pp of st.popups) {
      ctx.fillStyle = pp.color;
      ctx.globalAlpha = Math.min(1, pp.life * 1.8);
      ctx.fillText(pp.text, pp.x, pp.y);
    }
    ctx.globalAlpha = 1;

    // POW screen flash
    if (st.powFlash > 0) {
      ctx.fillStyle = `rgba(147, 197, 253, ${st.powFlash * 0.45})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore(); // end arena transform

    // Classic NES Scoreboard Header (5 Golden Coin Slots per player!)
    ctx.fillStyle = 'rgba(8, 11, 24, 0.9)';
    ctx.beginPath();
    ctx.roundRect(w / 2 - 245, 10, 490, 48, 10);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.stroke();

    drawCoinTrack(ctx, w / 2 - 225, 34, 'P1', st.players[0].coins, st.winGoal, '#ef4444');
    ctx.fillStyle = '#94a3b8';
    ctx.font = '900 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FIRST TO 5', w / 2, 34);
    drawCoinTrack(ctx, w / 2 + 65, 34, 'P2', st.players[1].coins, st.winGoal, '#22c55e');

    if (isDual && viewPlayer !== 'single') {
      const col = viewPlayer === 0 ? '#ef4444' : '#22c55e';
      drawScreenBadge(ctx, w, `PLAYER ${viewPlayer + 1}`, col);
    }

    if (st.introTimer > 0) {
      drawRoundBanner(ctx, w, h, "PIPE BRAWL '88", 'BUMP BRICKS · HIT POW · STOMP RIVAL · FIRST TO 5 COINS!', '#facc15');
    } else if (st.matchOver) {
      const col = st.winner === 0 ? '#ef4444' : '#22c55e';
      drawRoundBanner(ctx, w, h, `PLAYER ${st.winner + 1} WINS!`, 'Press A for Rematch  ·  Press B for Hub', col);
    }

    drawXboxHintBar(ctx, w, h, [
      { btn: 'LS', label: 'Run & Wrap Edges' },
      { btn: 'A', label: 'Jump / Bump / Stomp' },
      { btn: 'X', label: 'Sprint' },
      { btn: 'B', label: 'Fast-Drop' },
      { btn: '☰', label: 'Pause' },
    ], 'rgba(5, 6, 13, 0.9)');
  },
};

function drawCoinTrack(ctx, x, cy, label, count, max, color) {
  ctx.fillStyle = color;
  ctx.font = '900 16px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, cy);
  for (let i = 0; i < max; i++) {
    const cx = x + 42 + i * 24;
    ctx.beginPath();
    ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
    if (i < count) {
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawPipe(ctx, x, y, w, h, openRight) {
  // Pipe body
  ctx.fillStyle = '#15803d';
  ctx.fillRect(x, y + 6, w, h - 12);
  // Glossy NES highlight stripe
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(x, y + 11, w, 9);
  ctx.fillStyle = '#14532d';
  ctx.fillRect(x, y + h - 15, w, 9);

  // Pipe lip collar
  const lipX = openRight ? x + w - 16 : x;
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(lipX, y, 16, h);
  ctx.fillStyle = '#86efac';
  ctx.fillRect(lipX + 2, y + 6, 12, 10);
  ctx.strokeStyle = '#052e16';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(lipX, y, 16, h);
}

function bumpBrick(st, br, attackerIdx, api) {
  br.bump = 1.0;
  api.audio.play('nesBump');
  const cx = br.x + br.w / 2;

  // Flip enemies standing above this brick!
  for (const e of st.enemies) {
    if (e.grounded && Math.abs(e.x - cx) < 38 && Math.abs((e.y + e.h) - br.y) < 14) {
      flipEnemy(st, e, api);
    }
  }

  // Launch rival standing directly above this brick & shake a coin loose!
  const rival = st.players[1 - attackerIdx];
  if (rival.deadTimer <= 0 && rival.grounded && Math.abs(rival.x - cx) < 34 && Math.abs((rival.y + rival.h) - br.y) < 14) {
    rival.vy = -440;
    rival.grounded = false;
    rival.stunTimer = 0.55;
    api.audio.play('nesStomp');
    api.rumble(rival.id, 140, 0.6, 0.6);
    st.popups.push({ x: rival.x, y: rival.y - 14, text: 'BONKED!', color: '#fb923c', life: 0.8 });
    if (rival.coins > 0) {
      rival.coins--;
      spawnCoinAt(st, rival.x, rival.y - 16, (Math.random() - 0.5) * 200, -340);
    }
  }
}

function triggerPow(st, attackerIdx, api) {
  st.pow.charges--;
  st.pow.bump = 1.0;
  if (st.pow.charges <= 0) st.pow.respawnTimer = 15;
  st.shake = 18;
  st.powFlash = 1.0;
  api.audio.play('nesPow');
  api.rumble(0, 260, 0.8, 0.9);
  api.rumble(1, 260, 0.8, 0.9);

  // Flip EVERY grounded enemy on the entire screen!
  for (const e of st.enemies) {
    if (e.grounded) flipEnemy(st, e, api);
  }
  // Rattle grounded rival!
  const rival = st.players[1 - attackerIdx];
  if (rival.deadTimer <= 0 && rival.grounded) {
    rival.vy = -290;
    rival.grounded = false;
    rival.stunTimer = 0.5;
  }
}

function flipEnemy(st, e, api) {
  e.vy = -270;
  e.grounded = false;
  if (e.type === 'crab' && e.state === 'walk') {
    // Classic Sidestepper Crab: 1st hit makes it ANGRY, 2nd hit flips it!
    e.state = 'angry';
    e.vx = Math.sign(e.vx || 1) * 185;
    st.popups.push({ x: e.x, y: e.y - 14, text: 'MAD!', color: '#f97316', life: 0.6 });
    return;
  }
  if (e.state === 'flipped') {
    // Bumping an already flipped enemy flips it back upright (authentic arcade detail!)
    e.state = 'angry';
    e.vx = (Math.random() < 0.5 ? -1 : 1) * 155;
  } else {
    e.state = 'flipped';
    e.flipTimer = 6.2;
    api.audio.play('nesKick');
  }
}

function stompRival(st, attacker, victim, api) {
  api.audio.play('nesStomp');
  api.rumble(attacker.id, 90, 0.4, 0.4);
  api.rumble(victim.id, 180, 0.75, 0.8);
  victim.stunTimer = 0.7;
  victim.invuln = 1.1;
  st.shake = 8;

  if (victim.coins > 0) {
    victim.coins--;
    spawnCoinAt(st, victim.x, victim.y - 16, (victim.x > attacker.x ? 1 : -1) * 170, -340);
    st.popups.push({ x: victim.x, y: victim.y - 20, text: 'COIN STOLEN!', color: '#facc15', life: 0.95 });
  } else {
    st.popups.push({ x: victim.x, y: victim.y - 20, text: 'STOMP!', color: '#38bdf8', life: 0.75 });
  }
}

function knockCoinLoose(st, victim, attackerIdx, api) {
  api.audio.play('nesHurt');
  api.rumble(victim.id, 220, 0.8, 0.85);
  st.shake = 10;
  burstPixels(st, victim.x, victim.y + 18, victim.capColor, 14);
  if (victim.coins > 0) {
    victim.coins--;
    spawnCoinAt(st, victim.x, victim.y - 10, (Math.random() - 0.5) * 200, -330);
  }
  victim.deadTimer = 1.35;
}

function spawnCoinAt(st, x, y, vx, vy) {
  st.coins.push({ x, y, vx, vy, r: 13, life: 16, bounces: 0 });
}

function burstPixels(st, x, y, color, count) {
  for (let k = 0; k < count; k++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 70 + Math.random() * 190;
    st.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, color, size: 5, life: 0.42 });
  }
}
