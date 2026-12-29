// games/blastDynasty.js — BLAST DYNASTY (Loving 16-Bit Tribute to Super Bomberman / Saturn Bomberman)

import { drawRoundBanner, drawXboxHintBar, drawScreenBadge } from '../core/ui.js';
import { blastMusic, playBlastSfx } from './blastDynasty/music.js';
import {
  TILE, STAGE_THEMES, POWERUP_META,
  getStageTiles, drawPowerupTile, drawBomb, drawBomber, drawPortrait,
} from './blastDynasty/sprites.js';
import { COLS, ROWS, buildDangerMap, computeCpuPad } from './blastDynasty/ai.js';

const BOARD_W = COLS * TILE; // 624
const BOARD_H = ROWS * TILE; // 528

const PLAYER_PALETTES = [
  {
    label: 'P1', isCpu: false, tagColor: '#38bdf8',
    helmetColor: '#f8fafc', helmetHi: '#ffffff', helmetShadow: '#cbd5e1',
    suitColor: '#2563eb', bootColor: '#ec4899', handColor: '#ec4899', bobbleColor: '#ec4899',
  },
  {
    label: 'P2', isCpu: false, tagColor: '#fb7185',
    helmetColor: '#1e293b', helmetHi: '#475569', helmetShadow: '#020617',
    suitColor: '#dc2626', bootColor: '#facc15', handColor: '#facc15', bobbleColor: '#f43f5e',
  },
  {
    label: 'CPU1', isCpu: true, tagColor: '#4ade80',
    helmetColor: '#dcfce7', helmetHi: '#ffffff', helmetShadow: '#86efac',
    suitColor: '#16a34a', bootColor: '#f97316', handColor: '#f97316', bobbleColor: '#22c55e',
  },
  {
    label: 'CPU2', isCpu: true, tagColor: '#facc15',
    helmetColor: '#fef9c3', helmetHi: '#ffffff', helmetShadow: '#fde047',
    suitColor: '#ca8a04', bootColor: '#9333ea', handColor: '#9333ea', bobbleColor: '#eab308',
  },
];

const SPAWN_CORNERS = [
  { c: 0, r: 0 },
  { c: COLS - 1, r: ROWS - 1 },
  { c: COLS - 1, r: 0 },
  { c: 0, r: ROWS - 1 },
];

// Clockwise inward spiral for classic Sudden Death Pressure Blocks!
function buildSpiralOrder() {
  const out = [];
  let top = 0, bottom = ROWS - 1, left = 0, right = COLS - 1;
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) out.push({ r: top, c });
    top++;
    for (let r = top; r <= bottom; r++) out.push({ r, c: right });
    right--;
    if (top <= bottom) {
      for (let c = right; c >= left; c--) out.push({ r: bottom, c });
      bottom--;
    }
    if (left <= right) {
      for (let r = bottom; r >= top; r--) out.push({ r, c: left });
      left++;
    }
  }
  return out;
}
const SPIRAL_ORDER = buildSpiralOrder();

// Stage special floor tiles (Conveyors, Warp Portals, Ice Boost Arrows)
function buildSpecialTiles(stageIdx) {
  const specials = [];
  if (stageIdx === 1) {
    // Conveyor Factory: two slick conveyor lanes carrying players AND bombs!
    for (let c = 2; c <= 10; c++) {
      specials.push({ r: 2, c, type: 'conveyor', dx: 1, dy: 0 });
      specials.push({ r: 8, c, type: 'conveyor', dx: -1, dy: 0 });
    }
    for (let r = 3; r <= 7; r++) {
      specials.push({ r, c: 2, type: 'conveyor', dx: 0, dy: -1 });
      specials.push({ r, c: 10, type: 'conveyor', dx: 0, dy: 1 });
    }
  } else if (stageIdx === 2) {
    // Warp Sanctuary: 2 linked pairs of glowing teleporter runes
    specials.push({ r: 2, c: 2, type: 'warp', pair: 0, tx: 10, ty: 8, color: '#c084fc' });
    specials.push({ r: 8, c: 10, type: 'warp', pair: 0, tx: 2, ty: 2, color: '#c084fc' });
    specials.push({ r: 2, c: 10, type: 'warp', pair: 1, tx: 2, ty: 8, color: '#38bdf8' });
    specials.push({ r: 8, c: 2, type: 'warp', pair: 1, tx: 10, ty: 2, color: '#38bdf8' });
  } else if (stageIdx === 3) {
    // Frostbite Keep: Arrow Boost Pads
    specials.push({ r: 0, c: 6, type: 'boost', dx: 0, dy: 1 });
    specials.push({ r: 10, c: 6, type: 'boost', dx: 0, dy: -1 });
    specials.push({ r: 5, c: 0, type: 'boost', dx: 1, dy: 0 });
    specials.push({ r: 5, c: 12, type: 'boost', dx: -1, dy: 0 });
    specials.push({ r: 5, c: 6, type: 'boost', dx: 0, dy: 1 });
  }
  return specials;
}

function isSpawnSafe(r, c) {
  for (const sp of SPAWN_CORNERS) {
    if (Math.abs(sp.r - r) + Math.abs(sp.c - c) <= 1) return true;
  }
  return false;
}

function rollPowerup() {
  const bag = [
    'FIRE', 'FIRE', 'FIRE', 'FIRE',
    'BOMB', 'BOMB', 'BOMB', 'BOMB',
    'SPEED', 'SPEED', 'SPEED',
    'KICK', 'KICK',
    'GLOVE', 'GLOVE',
    'PIERCE', 'REMOTE', 'SHIELD',
    'SKULL',
  ];
  return bag[Math.floor(Math.random() * bag.length)];
}

function startRound(st) {
  const specials = buildSpecialTiles(st.stageIdx);
  const specialSet = new Set(specials.map((s) => `${s.r},${s.c}`));

  // Build 13x11 classic Bomberman grid: 0=empty, 1=hard pillar, 2=soft block, 3=pressure block
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  const hiddenPowerups = {};

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (r % 2 === 1 && c % 2 === 1) {
        grid[r][c] = 1; // Classic checkerboard hard pillars!
      } else if (!isSpawnSafe(r, c) && !specialSet.has(`${r},${c}`)) {
        if (Math.random() < 0.72) {
          grid[r][c] = 2;
          if (Math.random() < 0.44) {
            hiddenPowerups[`${r},${c}`] = rollPowerup();
          }
        }
      }
    }
  }

  const count = st.fourPlayer ? 4 : 2;
  const players = [];
  for (let i = 0; i < count; i++) {
    const pal = PLAYER_PALETTES[i];
    const sp = SPAWN_CORNERS[i];
    players.push({
      id: i,
      ...pal,
      x: sp.c * TILE + TILE / 2,
      y: sp.r * TILE + TILE / 2,
      vx: 0,
      vy: 0,
      dirX: i % 2 === 0 ? 1 : -1,
      dirY: 0,
      alive: true,
      fire: 2,
      maxBombs: 1,
      speedLv: 1,
      kick: false,
      glove: false,
      pierce: false,
      remote: false,
      shield: false,
      carrying: null,
      invuln: 0,
      stunTimer: 0,
      warpCd: 0,
      curse: null, // 'AUTOBOMB' | 'TURBO' | 'SLOW' | 'REVERSE'
      curseTimer: 0,
      walkPhase: 0,
      aiBombCd: 0,
      cart: null, // Revenge Cart when eliminated in 4-way mode!
    });
  }

  st.phase = 'intro';
  st.phaseTimer = 1.6;
  st.roundClock = 120; // 2:00 classic battle timer; Hurry-Up at 0:40!
  st.hurryActive = false;
  st.hurryBanner = 0;
  st.spiralIdx = 0;
  st.dropTimer = 0.5;
  st.fallingBlocks = [];
  st.nextDropTile = SPIRAL_ORDER[0];
  st.grid = grid;
  st.specials = specials;
  st.hiddenPowerups = hiddenPowerups;
  st.players = players;
  st.bombs = [];
  st.flames = [];
  st.powerups = [];
  st.rubble = [];
  st.particles = [];
  st.scorches = [];
  st.popups = [];
  st.roundWinner = null;
  st.hitStop = 0;
  st.shake = 0;
  st.nextBombId = 1;
  st.dangerFlags = [false, false, false, false];
  st.ambient = Array.from({ length: 28 }, () => ({
    x: Math.random() * BOARD_W,
    y: Math.random() * BOARD_H,
    vx: (Math.random() - 0.5) * 28,
    vy: 14 + Math.random() * 24,
    sz: 2 + Math.random() * 3,
    phase: Math.random() * 6.28,
  }));

  blastMusic.setMode('battle');
}

export const blastDynasty = {
  id: 'blast-dynasty',
  title: 'BLAST DYNASTY',
  mode: 'VERSUS',
  styleLabel: '16-BIT BOMBERMAN',
  icon: '💣',
  accent: '#f59e0b',
  cardBg: 'linear-gradient(135deg, #1b2e1e 0%, #92400e 52%, #ef4444 100%)',
  tagline: 'Deluxe 16-bit Bomberman tribute! 4 themed arenas, Power Glove throws, Kick + Remote Stop, Skull Curses, Sudden Death & chiptune soundtrack!',
  description: 'A loving tribute to Super Bomberman & Saturn Bomberman. Pick from 4 gimmick stages and play 1v1 Duel or 4-Way Chaos with 2 smart CPU Bombers! Master corner-sliding, chain reactions, bomb kicking, over-wall throws, Sudden Death falling blocks, and Revenge Carts.',
  dualPerk: 'Dedicated P1 & P2 Battle Dashboards with live animated portraits (panicking when trapped!), glowing power-up racks, and private tactical blast-range floor previews!',
  controls: [
    { buttons: ['LS'], action: 'Move with Silky Corner-Slide (or D-Pad)' },
    { buttons: ['A'], action: 'Plant Bomb / Throw Carried Bomb' },
    { buttons: ['X', 'RT'], action: 'Power Glove: Pick Up & Hurl Bomb Over Walls' },
    { buttons: ['B', 'RB'], action: 'Remote Detonate / Stop Sliding Kicked Bomb' },
  ],

  init() {
    blastMusic.setPaused(false);
    blastMusic.setMode('select');
    return {
      time: 0,
      phase: 'select', // 'select' | 'intro' | 'play' | 'roundOver' | 'matchOver'
      phaseTimer: 0,
      stageIdx: 0,
      fourPlayer: true, // Default to iconic 4-Way Bomberman Chaos (2P + 2 Smart CPUs)!
      winGoal: 3,
      wins: [0, 0, 0, 0],
      roundNum: 1,
      matchOver: false,
      winner: null,
      grid: [],
      specials: [],
      hiddenPowerups: {},
      players: [],
      bombs: [],
      flames: [],
      powerups: [],
      rubble: [],
      particles: [],
      scorches: [],
      popups: [],
      fallingBlocks: [],
      ambient: [],
      dangerFlags: [false, false, false, false],
      roundClock: 120,
      hurryActive: false,
      hurryBanner: 0,
      spiralIdx: 0,
      dropTimer: 0,
      nextDropTile: null,
      roundWinner: null,
      hitStop: 0,
      shake: 0,
      nextBombId: 1,
      selCooldown: 0,
    };
  },

  onPause(paused) {
    blastMusic.setPaused(paused);
  },

  cleanup() {
    blastMusic.stop();
  },

  update(st, pads, dt, api) {
    st.time += dt;
    st.shake = Math.max(0, st.shake - dt * 42);
    st.selCooldown = Math.max(0, st.selCooldown - dt);

    // ------------------------------------------------------------------
    // PHASE: IN-GAME STAGE & MODE SELECT
    // ------------------------------------------------------------------
    if (st.phase === 'select') {
      blastMusic.setMode('select');
      const lx = Math.abs(pads[0].lx) > 0.45 ? pads[0].lx : Math.abs(pads[1].lx) > 0.45 ? pads[1].lx : 0;
      const left = api.justPressed(0, 'left') || api.justPressed(1, 'left') || (lx < -0.55 && st.selCooldown <= 0);
      const right = api.justPressed(0, 'right') || api.justPressed(1, 'right') || (lx > 0.55 && st.selCooldown <= 0);
      const toggleMode = api.justPressed(0, 'x') || api.justPressed(1, 'x') ||
                         api.justPressed(0, 'y') || api.justPressed(1, 'y') ||
                         api.justPressed(0, 'up') || api.justPressed(1, 'up') ||
                         api.justPressed(0, 'down') || api.justPressed(1, 'down');

      if (left) {
        st.stageIdx = (st.stageIdx - 1 + STAGE_THEMES.length) % STAGE_THEMES.length;
        st.selCooldown = 0.22;
        api.audio.play('menuMove');
      } else if (right) {
        st.stageIdx = (st.stageIdx + 1) % STAGE_THEMES.length;
        st.selCooldown = 0.22;
        api.audio.play('menuMove');
      } else if (toggleMode) {
        st.fourPlayer = !st.fourPlayer;
        api.audio.play('menuSelect');
      } else if (api.justPressed(0, 'a') || api.justPressed(1, 'a')) {
        api.audio.play('go');
        startRound(st);
      }
      return;
    }

    if (st.matchOver) {
      blastMusic.setMode('select');
      return;
    }

    // Crisp arcade hit-stop freeze on KOs!
    if (st.hitStop > 0) {
      st.hitStop = Math.max(0, st.hitStop - dt);
      return;
    }

    // Update ambient stage petals/fireflies/snowflakes
    for (const a of st.ambient) {
      a.x = (a.x + (a.vx + Math.sin(st.time * 2 + a.phase) * 18) * dt + BOARD_W) % BOARD_W;
      a.y = (a.y + a.vy * dt + BOARD_H) % BOARD_H;
    }

    // Intro "READY... GO!"
    if (st.phase === 'intro') {
      st.phaseTimer -= dt;
      if (st.phaseTimer <= 0) {
        st.phase = 'play';
        api.audio.play('go');
      }
      return;
    }

    // Round Over celebration pause
    if (st.phase === 'roundOver') {
      st.phaseTimer -= dt;
      updateVisualFX(st, dt);
      if (st.phaseTimer <= 0) {
        st.roundNum++;
        startRound(st);
      }
      return;
    }

    // ------------------------------------------------------------------
    // PHASE: LIVE BATTLE
    // ------------------------------------------------------------------
    st.roundClock = Math.max(0, st.roundClock - dt);
    if (st.hurryBanner > 0) st.hurryBanner = Math.max(0, st.hurryBanner - dt);

    // Trigger Sudden Death Hurry-Up at 0:40!
    if (!st.hurryActive && st.roundClock <= 40) {
      st.hurryActive = true;
      st.hurryBanner = 2.2;
      playBlastSfx('hurry');
      blastMusic.setMode('hurry');
      api.rumble(0, 220, 0.5, 0.7);
      api.rumble(1, 220, 0.5, 0.7);
    }

    // Sudden Death Falling Pressure Blocks
    if (st.hurryActive && st.spiralIdx < SPIRAL_ORDER.length - 9) {
      st.dropTimer -= dt;
      st.nextDropTile = SPIRAL_ORDER[st.spiralIdx];
      if (st.dropTimer <= 0) {
        st.dropTimer = 0.44;
        const target = SPIRAL_ORDER[st.spiralIdx++];
        st.fallingBlocks.push({ r: target.r, c: target.c, z: 340, vz: 0 });
      }
    }

    for (let i = st.fallingBlocks.length - 1; i >= 0; i--) {
      const fb = st.fallingBlocks[i];
      fb.vz += 1800 * dt;
      fb.z -= fb.vz * dt;
      if (fb.z <= 0) {
        st.grid[fb.r][fb.c] = 3; // Indestructible Pressure Block!
        st.shake = Math.max(st.shake, 7);
        playBlastSfx('blockSlam');
        const cx = fb.c * TILE + TILE / 2;
        const cy = fb.r * TILE + TILE / 2;
        spawnParticles(st, cx, cy, '#cbd5e1', 10, 120);
        // Crush any powerups, bombs, or players on this tile!
        st.powerups = st.powerups.filter((pu) => !(pu.r === fb.r && pu.c === fb.c));
        st.bombs = st.bombs.filter((b) => !(Math.floor(b.x / TILE) === fb.c && Math.floor(b.y / TILE) === fb.r && !b.thrown));
        for (const pl of st.players) {
          if (pl.alive && Math.floor(pl.x / TILE) === fb.c && Math.floor(pl.y / TILE) === fb.r) {
            eliminatePlayer(st, pl, -1, api, 'CRUSHED!');
          }
        }
        st.fallingBlocks.splice(i, 1);
      }
    }

    // Build real-time Danger Map (used BOTH by smart CPU AI and by player panic-face & HUD danger glow!)
    const dangerMap = buildDangerMap(st);

    // Update Players & CPUs
    for (let i = 0; i < st.players.length; i++) {
      const pl = st.players[i];
      if (pl.aiBombCd > 0) pl.aiBombCd -= dt;

      // Dead human player in 4-way mode drives a Revenge Cart along the perimeter rail!
      if (!pl.alive) {
        if (!pl.isCpu && pl.cart) {
          updateRevengeCart(st, pl, pads[i], dt, api);
        }
        st.dangerFlags[i] = false;
        continue;
      }

      const pr = Math.max(0, Math.min(ROWS - 1, Math.floor(pl.y / TILE)));
      const pc = Math.max(0, Math.min(COLS - 1, Math.floor(pl.x / TILE)));
      st.dangerFlags[i] = dangerMap[pr][pc] < Infinity;

      pl.invuln = Math.max(0, pl.invuln - dt);
      pl.stunTimer = Math.max(0, pl.stunTimer - dt);
      pl.warpCd = Math.max(0, pl.warpCd - dt);

      if (pl.curseTimer > 0) {
        pl.curseTimer -= dt;
        if (pl.curseTimer <= 0) {
          pl.curse = null;
          st.popups.push({ x: pl.x, y: pl.y - 34, text: 'CURED!', color: '#4ade80', life: 0.9 });
        }
      }

      let rawPad;
      let pressA = false, pressB = false, pressX = false;
      if (pl.isCpu) {
        rawPad = computeCpuPad(st, pl, dangerMap);
        pressA = rawPad.a;
        pressB = rawPad.b;
        pressX = rawPad.x;
      } else {
        rawPad = pads[i];
        pressA = api.justPressed(i, 'a');
        pressB = api.justPressed(i, 'b') || api.justPressed(i, 'rb');
        pressX = api.justPressed(i, 'x') || (rawPad.rt > 0.65 && !pl._prevRt);
        pl._prevRt = rawPad.rt > 0.65;
      }

      if (pl.stunTimer <= 0) {
        let mx = Math.abs(rawPad.lx) > 0.14 ? rawPad.lx : (rawPad.right ? 1 : 0) - (rawPad.left ? 1 : 0);
        let my = Math.abs(rawPad.ly) > 0.14 ? rawPad.ly : (rawPad.down ? 1 : 0) - (rawPad.up ? 1 : 0);

        // Skull Curse: Reversed controls!
        if (pl.curse === 'REVERSE') { mx = -mx; my = -my; }

        // Prioritize dominant cardinal axis slightly for razor-sharp grid navigation
        if (Math.abs(mx) > 0.15 || Math.abs(my) > 0.15) {
          if (Math.abs(mx) > Math.abs(my) * 1.15) my = 0;
          else if (Math.abs(my) > Math.abs(mx) * 1.15) mx = 0;
          const mlen = Math.hypot(mx, my) || 1;
          mx /= mlen;
          my /= mlen;
          pl.dirX = Math.abs(mx) >= Math.abs(my) ? Math.sign(mx) : 0;
          pl.dirY = Math.abs(my) > Math.abs(mx) ? Math.sign(my) : 0;
        } else {
          mx = 0; my = 0;
        }

        let spd = 162 + (pl.speedLv - 1) * 26;
        if (pl.curse === 'TURBO') spd = 315;
        if (pl.curse === 'SLOW') spd = 88;

        // Ice stage momentum vs crisp dry footing
        const isIce = st.stageIdx === 3;
        if (isIce) {
          pl.vx += (mx * spd - pl.vx) * Math.min(1, dt * 4.2);
          pl.vy += (my * spd - pl.vy) * Math.min(1, dt * 4.2);
        } else {
          pl.vx = mx * spd;
          pl.vy = my * spd;
        }

        // Apply Conveyor Belt & Boost Pad pushes!
        applyStageFloorForce(st, pl, dt);

        // Hudson-grade Corner-Sliding Grid Movement!
        moveWithCornerSlide(st, pl, dt, api);

        if (Math.hypot(pl.vx, pl.vy) > 20) {
          pl.walkPhase += Math.hypot(pl.vx, pl.vy) * dt * 0.045;
          if (Math.random() < 0.18) {
            st.particles.push({ x: pl.x, y: pl.y + 13, vx: -pl.vx * 0.15, vy: -12, color: 'rgba(255,255,255,0.45)', size: 4, life: 0.25 });
          }
        }

        // Carried bomb fuse still ticks! If it hits 0, explodes overhead!
        if (pl.carrying) {
          pl.carrying.fuse -= dt;
          if (pl.carrying.fuse <= 0) {
            const b = pl.carrying;
            pl.carrying = null;
            b.x = pl.x; b.y = pl.y;
            detonateBomb(st, b, api, 0);
            continue;
          }
        }

        // Auto-Bomb Skull Curse!
        if (pl.curse === 'AUTOBOMB') pressA = true;

        // X (Power Glove): Pick up bomb OR Throw carried bomb!
        if (pressX) {
          if (pl.carrying) {
            throwCarriedBomb(st, pl);
          } else if (pl.glove) {
            tryPickUpBomb(st, pl);
          }
        }

        // A: Throw carried bomb OR Plant a new bomb!
        if (pressA) {
          if (pl.carrying) {
            throwCarriedBomb(st, pl);
          } else {
            tryPlantBomb(st, pl);
          }
        }

        // B: Remote Detonate OR Stop own sliding kicked bombs!
        if (pressB) {
          let stoppedAny = false;
          for (const b of st.bombs) {
            if (b.kickedBy === pl.id && (b.vx !== 0 || b.vy !== 0)) {
              b.vx = 0; b.vy = 0;
              b.x = Math.floor(b.x / TILE) * TILE + TILE / 2;
              b.y = Math.floor(b.y / TILE) * TILE + TILE / 2;
              stoppedAny = true;
              playBlastSfx('plant');
            }
          }
          if (!stoppedAny && pl.remote) {
            const rem = st.bombs.find((b) => b.owner === pl.id && b.remote && !b.thrown);
            if (rem) {
              rem.fuse = 0;
            }
          }
        }
      }

      // Collect Power-Ups!
      const nr = Math.max(0, Math.min(ROWS - 1, Math.floor(pl.y / TILE)));
      const nc = Math.max(0, Math.min(COLS - 1, Math.floor(pl.x / TILE)));
      for (let pi = st.powerups.length - 1; pi >= 0; pi--) {
        const pu = st.powerups[pi];
        if (pu.r === nr && pu.c === nc) {
          applyPowerup(st, pl, pu.kind, api);
          st.powerups.splice(pi, 1);
        }
      }
    }

    // Skull Curse Tag-Passing between colliding players!
    for (let i = 0; i < st.players.length; i++) {
      for (let j = i + 1; j < st.players.length; j++) {
        const a = st.players[i];
        const b = st.players[j];
        if (!a.alive || !b.alive) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) < 28) {
          if (a.curse && !b.curse && a.curseTimer < 8.2) {
            b.curse = a.curse; b.curseTimer = 8.5;
            a.curse = null; a.curseTimer = 0;
            playBlastSfx('curse');
            st.popups.push({ x: b.x, y: b.y - 36, text: 'TAGGED! ☠️', color: '#c084fc', life: 1.0 });
          } else if (b.curse && !a.curse && b.curseTimer < 8.2) {
            a.curse = b.curse; a.curseTimer = 8.5;
            b.curse = null; b.curseTimer = 0;
            playBlastSfx('curse');
            st.popups.push({ x: a.x, y: a.y - 36, text: 'TAGGED! ☠️', color: '#c084fc', life: 1.0 });
          }
        }
      }
    }

    // Update Bombs (Timers, Sliding Kicks, Over-Wall Parabolic Throws, Warp Portals!)
    for (let i = st.bombs.length - 1; i >= 0; i--) {
      const b = st.bombs[i];
      if (!b.remote || b.chainTriggered) {
        b.fuse -= dt;
      }

      if (b.thrown) {
        updateThrownBomb(st, b, dt, api);
        continue;
      }

      // Conveyor belts & boost pads move bombs too!!
      if (b.vx === 0 && b.vy === 0) {
        const br = Math.floor(b.y / TILE);
        const bc = Math.floor(b.x / TILE);
        const sp = st.specials.find((s) => s.r === br && s.c === bc);
        if (sp && sp.type === 'conveyor') {
          const nc = bc + sp.dx;
          const nr = br + sp.dy;
          if (isTileEmptyForBomb(st, nr, nc, b.id)) {
            b.x += sp.dx * 75 * dt;
            b.y += sp.dy * 75 * dt;
          }
        }
      } else {
        // Sliding Kicked Bomb!
        const nextX = b.x + b.vx * dt;
        const nextY = b.y + b.vy * dt;
        const aheadX = nextX + Math.sign(b.vx) * 20;
        const aheadY = nextY + Math.sign(b.vy) * 20;
        const ac = Math.floor(aheadX / TILE);
        const ar = Math.floor(aheadY / TILE);
        let blocked = ac < 0 || ac >= COLS || ar < 0 || ar >= ROWS || st.grid[ar][ac] !== 0;

        if (!blocked) {
          for (const other of st.bombs) {
            if (other.id !== b.id && !other.thrown && Math.hypot(other.x - nextX, other.y - nextY) < 38) {
              blocked = true;
              break;
            }
          }
        }
        if (!blocked) {
          for (const pl of st.players) {
            if (pl.alive && Math.hypot(pl.x - nextX, pl.y - nextY) < 30 && b.kickGrace <= 0) {
              blocked = true;
              break;
            }
          }
        }
        b.kickGrace = Math.max(0, (b.kickGrace || 0) - dt);

        if (blocked) {
          b.vx = 0; b.vy = 0;
          b.x = Math.max(0, Math.min(COLS - 1, Math.floor(b.x / TILE))) * TILE + TILE / 2;
          b.y = Math.max(0, Math.min(ROWS - 1, Math.floor(b.y / TILE))) * TILE + TILE / 2;
          playBlastSfx('bounce');
        } else {
          b.x = nextX;
          b.y = nextY;
          // Kicked bomb entering Warp Portal teleports out the linked portal!!
          const br = Math.floor(b.y / TILE);
          const bc = Math.floor(b.x / TILE);
          b.warpCd = Math.max(0, (b.warpCd || 0) - dt);
          const sp = st.specials.find((s) => s.r === br && s.c === bc);
          if (sp && sp.type === 'warp' && b.warpCd <= 0) {
            b.x = sp.tx * TILE + TILE / 2;
            b.y = sp.ty * TILE + TILE / 2;
            b.warpCd = 0.8;
            playBlastSfx('warp');
            spawnParticles(st, b.x, b.y, sp.color, 12, 140);
          } else if (sp && sp.type === 'boost') {
            b.vx = sp.dx * 390;
            b.vy = sp.dy * 390;
          }
        }
      }

      // Clear pass-through owners once they step off the bomb
      if (b.passOwners) {
        b.passOwners = b.passOwners.filter((pid) => {
          const pl = st.players[pid];
          return pl && pl.alive && Math.hypot(pl.x - b.x, pl.y - b.y) < 36;
        });
      }

      if (b.fuse <= 0) {
        st.bombs.splice(i, 1);
        detonateBomb(st, b, api, b.chainCount || 0);
      }
    }

    // Update Active Flames (hurt players, trigger chain bombs, burn powerups!)
    for (let i = st.flames.length - 1; i >= 0; i--) {
      const fl = st.flames[i];
      fl.life -= dt;
      if (fl.life <= 0) {
        st.flames.splice(i, 1);
        continue;
      }

      // Chain-trigger any bomb touched by flame!
      for (const b of st.bombs) {
        if (!b.thrown && !b.chainTriggered && Math.floor(b.x / TILE) === fl.c && Math.floor(b.y / TILE) === fl.r) {
          b.chainTriggered = true;
          b.fuse = Math.min(b.fuse, 0.06);
          b.chainCount = (fl.chain || 0) + 1;
        }
      }

      // Hit living players!
      const fx = fl.c * TILE + TILE / 2;
      const fy = fl.r * TILE + TILE / 2;
      for (const pl of st.players) {
        if (!pl.alive || pl.invuln > 0) continue;
        if (Math.hypot(pl.x - fx, pl.y - fy) < 26) {
          if (pl.shield) {
            pl.shield = false;
            pl.invuln = 1.6;
            playBlastSfx('shieldBreak');
            api.rumble(pl.id, 140, 0.6, 0.5);
            spawnParticles(st, pl.x, pl.y, '#4ade80', 16, 170);
            st.popups.push({ x: pl.x, y: pl.y - 36, text: 'SHIELD SAVED!', color: '#4ade80', life: 1.0 });
          } else {
            eliminatePlayer(st, pl, fl.owner, api);
          }
        }
      }
    }

    updateVisualFX(st, dt);

    // Check Round End (<= 1 survivor left!)
    const survivors = st.players.filter((p) => p.alive);
    if (survivors.length <= 1 && st.flames.length === 0) {
      if (survivors.length === 1) {
        const wIdx = survivors[0].id;
        st.wins[wIdx]++;
        st.roundWinner = wIdx;
        playBlastSfx('roundWin');
        if (st.wins[wIdx] >= st.winGoal) {
          st.matchOver = true;
          st.winner = wIdx;
          st.phase = 'matchOver';
        } else {
          st.phase = 'roundOver';
          st.phaseTimer = 2.6;
        }
      } else {
        st.roundWinner = -1; // DRAW GAME!
        st.phase = 'roundOver';
        st.phaseTimer = 2.4;
      }
    }
  },

  render(ctx, w, h, st, viewPlayer, isDual) {
    const theme = STAGE_THEMES[st.stageIdx] || STAGE_THEMES[0];

    // Rich themed stage backdrop gradient
    const bg = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, Math.max(w, h) * 0.72);
    bg.addColorStop(0, theme.bgGrad[0]);
    bg.addColorStop(1, theme.bgGrad[1]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // ------------------------------------------------------------------
    // STAGE & MODE SELECT SCREEN
    // ------------------------------------------------------------------
    if (st.phase === 'select') {
      renderStageSelect(ctx, w, h, st, viewPlayer, isDual);
      return;
    }

    // Compute Arena Scale & Position (leaves clean room for Dual-Monitor Side Dashboards!)
    const padX = w > 1050 ? 270 : 36;
    const padY = 104;
    const scale = Math.min((w - padX) / (BOARD_W + 44), (h - padY) / (BOARD_H + 44));
    const ox = (w - BOARD_W * scale) / 2;
    const oy = (h - 34 - BOARD_H * scale) / 2 + 16;

    const sx = (Math.random() - 0.5) * st.shake;
    const sy = (Math.random() - 0.5) * st.shake;

    const tiles = getStageTiles(st.stageIdx);

    ctx.save();
    ctx.translate(ox + sx, oy + sy);
    ctx.scale(scale, scale);

    // Outer Castle Battlement Frame + Corner Braziers!
    drawArenaFrame(ctx, theme, st.time);

    // Floor Tiles
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const img = (r + c) % 2 === 0 ? tiles.floorA : tiles.floorB;
        ctx.drawImage(img, c * TILE, r * TILE);
      }
    }

    // Special Stage Gimmick Floor Tiles (Conveyors, Warp Portals, Boost Arrows)
    drawSpecialFloorTiles(ctx, st.specials, st.time);

    // Dual-Monitor Tactical Perk: Subtle Floor Blast Preview for THIS screen's player's bombs!
    if (viewPlayer !== 'single') {
      drawTacticalPreview(ctx, st, viewPlayer);
    }

    // Fading Explosion Scorch Marks
    for (const sc of st.scorches) {
      ctx.fillStyle = `rgba(10, 10, 16, ${Math.min(0.45, sc.life * 0.12)})`;
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, 19, 0, Math.PI * 2);
      ctx.fill();
    }

    // Upcoming Sudden Death Pressure Block Target Warning!
    if (st.hurryActive && st.nextDropTile && st.spiralIdx < SPIRAL_ORDER.length - 9) {
      const nt = st.nextDropTile;
      const pulse = 0.25 + Math.abs(Math.sin(st.time * 12)) * 0.35;
      ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
      ctx.fillRect(nt.c * TILE + 2, nt.r * TILE + 2, TILE - 4, TILE - 4);
    }

    // 2.5D Cast Drop-Shadows below every solid block! (Huge visual upgrade!)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (st.grid[r][c] !== 0 && r + 1 < ROWS && st.grid[r + 1][c] === 0) {
          ctx.fillRect(c * TILE, (r + 1) * TILE, TILE, 10);
        }
      }
    }

    // Power-ups on floor
    for (const pu of st.powerups) {
      drawPowerupTile(ctx, pu.c * TILE + TILE / 2, pu.r * TILE + TILE / 2, pu.kind, st.time);
    }

    // Y-Sorted Entities + Grid Rows for TRUE 2.5D DEPTH OVERLAP!
    const drawList = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = st.grid[r][c];
        if (cell !== 0) {
          drawList.push({ y: (r + 1) * TILE, kind: 'tile', r, c, cell });
        }
      }
    }
    for (const b of st.bombs) {
      drawList.push({ y: b.thrown ? b.y + 400 : b.y + 12, kind: 'bomb', obj: b });
    }
    for (const pl of st.players) {
      if (pl.alive) drawList.push({ y: pl.y + 16, kind: 'player', obj: pl });
    }
    drawList.sort((a, b) => a.y - b.y);

    for (const item of drawList) {
      if (item.kind === 'tile') {
        const img = item.cell === 1 ? tiles.hard : item.cell === 2 ? tiles.soft : tiles.pressure;
        ctx.drawImage(img, item.c * TILE, item.r * TILE);
      } else if (item.kind === 'bomb') {
        drawBomb(ctx, item.obj.x, item.obj.y, item.obj, st.time, item.obj.z || 0);
      } else if (item.kind === 'player') {
        drawBomber(ctx, item.obj, st.time, st.dangerFlags[item.obj.id]);
      }
    }

    // Volumetric Multi-Layer Cross Flames!
    drawVolumetricFlames(ctx, st.flames, st.time);

    // Crumbling Brick Rubble Chunks
    for (const rb of st.rubble) {
      ctx.save();
      ctx.translate(rb.x, rb.y - rb.z);
      ctx.rotate(rb.rot);
      ctx.fillStyle = rb.color;
      ctx.fillRect(-rb.sz / 2, -rb.sz / 2, rb.sz, rb.sz);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-rb.sz / 2, -rb.sz / 2, rb.sz, rb.sz);
      ctx.restore();
    }

    // Falling Sudden Death Pressure Blocks (with growing ground shadow!)
    for (const fb of st.fallingBlocks) {
      const fx = fb.c * TILE;
      const fy = fb.r * TILE;
      const shadowScale = Math.max(0.25, 1 - fb.z / 380);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.ellipse(fx + TILE / 2, fy + TILE / 2, 22 * shadowScale, 14 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(tiles.pressure, fx, fy - fb.z);
    }

    // Revenge Carts riding along outer castle rail!
    for (const pl of st.players) {
      if (!pl.alive && pl.cart) drawRevengeCart(ctx, pl, st.time);
    }

    // Sparks & Smoke Particles
    for (const pt of st.particles) {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life * 2.5));
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ambient Petals / Fireflies / Snowflakes
    drawAmbientFX(ctx, st.ambient, st.stageIdx, st.time);

    // Floating Comic Popups
    ctx.font = '900 15px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    for (const pp of st.popups) {
      ctx.globalAlpha = Math.min(1, pp.life * 1.8);
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 4;
      ctx.strokeText(pp.text, pp.x, pp.y);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x, pp.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore(); // end arena transform

    // Dual-Monitor Danger Vignette (pulses red around YOUR monitor edges if YOU are in a blast line!)
    if (viewPlayer !== 'single' && st.dangerFlags[viewPlayer]) {
      const pulse = 0.16 + Math.abs(Math.sin(st.time * 14)) * 0.18;
      const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.65);
      vig.addColorStop(0, 'rgba(239, 68, 68, 0)');
      vig.addColorStop(1, `rgba(239, 68, 68, ${pulse})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    // Top Scoreboard + Timer Bar
    drawTopBar(ctx, w, st, theme);

    // Side Player Dashboards (Bespoke live portrait + loadout rack!)
    if (w > 1050) {
      if (viewPlayer === 'single') {
        drawSidePanel(ctx, 16, 84, 114, st.players[0], st.wins[0], st.winGoal, st.time, st.dangerFlags[0]);
        drawSidePanel(ctx, w - 130, 84, 114, st.players[1], st.wins[1], st.winGoal, st.time, st.dangerFlags[1]);
      } else {
        const me = st.players[viewPlayer];
        const rival = st.players[1 - viewPlayer];
        drawSidePanel(ctx, 16, 84, 118, me, st.wins[me.id], st.winGoal, st.time, st.dangerFlags[me.id], true);
        drawSidePanel(ctx, w - 134, 84, 118, rival, st.wins[rival.id], st.winGoal, st.time, st.dangerFlags[rival.id], false);
      }
    }

    if (isDual && viewPlayer !== 'single') {
      drawScreenBadge(ctx, w, `PLAYER ${viewPlayer + 1}`, st.players[viewPlayer].tagColor);
    }

    // Dramatic Announcer Banners
    if (st.phase === 'intro') {
      drawRoundBanner(ctx, w, h, `ROUND ${st.roundNum}`, `${theme.name}  ·  FIRST TO ${st.winGoal} CROWNS`, theme.accent);
    } else if (st.hurryBanner > 0) {
      drawRoundBanner(ctx, w, h, 'HURRY UP!!', 'FALLING PRESSURE BLOCKS INBOUND!', '#ef4444');
    } else if (st.phase === 'roundOver') {
      if (st.roundWinner >= 0) {
        const winPl = st.players[st.roundWinner];
        drawRoundBanner(ctx, w, h, `${winPl.label} TAKES THE ROUND!`, `Crown ${st.wins[winPl.id]} / ${st.winGoal}`, winPl.tagColor);
      } else {
        drawRoundBanner(ctx, w, h, 'DRAW GAME!', 'Everyone went boom!', '#facc15');
      }
    } else if (st.matchOver) {
      const champ = st.players[st.winner];
      drawRoundBanner(ctx, w, h, `${champ.label} IS CHAMPION!`, 'Press A for Rematch  ·  Press B for Hub', champ.tagColor);
    }

    drawXboxHintBar(ctx, w, h, [
      { btn: 'LS', label: 'Move' },
      { btn: 'A', label: 'Bomb / Throw' },
      { btn: 'X', label: 'Glove Lift/Throw' },
      { btn: 'B', label: 'Remote / Stop Kick' },
      { btn: '☰', label: 'Pause' },
    ], 'rgba(6, 10, 18, 0.88)');
  },
};

// ============================================================================
// CORE BOMBERMAN MECHANICS HELPERS
// ============================================================================

function isTileEmptyForBomb(st, r, c, ignoreBombId = -1) {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
  if (st.grid[r][c] !== 0) return false;
  for (const b of st.bombs) {
    if (b.id !== ignoreBombId && !b.thrown && Math.floor(b.x / TILE) === c && Math.floor(b.y / TILE) === r) {
      return false;
    }
  }
  return true;
}

function tileBlockedForPlayer(st, pl, r, c) {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return true;
  if (st.grid[r][c] !== 0) return true;
  for (const b of st.bombs) {
    if (b.thrown) continue;
    const bc = Math.floor(b.x / TILE);
    const br = Math.floor(b.y / TILE);
    if (br === r && bc === c) {
      if (b.passOwners && b.passOwners.includes(pl.id)) return false;
      return true;
    }
  }
  return false;
}

// Authentic Hudson Soft Corner-Sliding Grid Movement!
function moveWithCornerSlide(st, pl, dt, api) {
  const rad = 16;
  const stepX = pl.vx * dt;
  const stepY = pl.vy * dt;

  // Try X movement with vertical corner slide
  if (Math.abs(stepX) > 0.001) {
    const dir = Math.sign(stepX);
    const nx = pl.x + stepX;
    const leadC = Math.floor((nx + dir * rad) / TILE);
    const topR = Math.floor((pl.y - rad + 3) / TILE);
    const botR = Math.floor((pl.y + rad - 3) / TILE);

    const topBlocked = tileBlockedForPlayer(st, pl, topR, leadC);
    const botBlocked = tileBlockedForPlayer(st, pl, botR, leadC);

    // Check Kick Boots!
    if (pl.kick && (topBlocked || botBlocked)) {
      const midR = Math.floor(pl.y / TILE);
      tryKickBombAt(st, pl, midR, leadC, dir, 0, api);
    }

    if (!topBlocked && !botBlocked) {
      pl.x = nx;
    } else if (topBlocked && !botBlocked) {
      // Smoothly glide downward around corner!
      pl.y += Math.abs(stepX) * 0.92;
    } else if (!topBlocked && botBlocked) {
      // Smoothly glide upward around corner!
      pl.y -= Math.abs(stepX) * 0.92;
    } else {
      // Snap cleanly against wall edge
      pl.x = dir > 0 ? leadC * TILE - rad - 0.1 : (leadC + 1) * TILE + rad + 0.1;
      pl.vx = 0;
    }
  }

  // Try Y movement with horizontal corner slide
  if (Math.abs(stepY) > 0.001) {
    const dir = Math.sign(stepY);
    const ny = pl.y + stepY;
    const leadR = Math.floor((ny + dir * rad) / TILE);
    const leftC = Math.floor((pl.x - rad + 3) / TILE);
    const rightC = Math.floor((pl.x + rad - 3) / TILE);

    const leftBlocked = tileBlockedForPlayer(st, pl, leadR, leftC);
    const rightBlocked = tileBlockedForPlayer(st, pl, leadR, rightC);

    if (pl.kick && (leftBlocked || rightBlocked)) {
      const midC = Math.floor(pl.x / TILE);
      tryKickBombAt(st, pl, leadR, midC, 0, dir, api);
    }

    if (!leftBlocked && !rightBlocked) {
      pl.y = ny;
    } else if (leftBlocked && !rightBlocked) {
      pl.x += Math.abs(stepY) * 0.92;
    } else if (!leftBlocked && rightBlocked) {
      pl.x -= Math.abs(stepY) * 0.92;
    } else {
      pl.y = dir > 0 ? leadR * TILE - rad - 0.1 : (leadR + 1) * TILE + rad + 0.1;
      pl.vy = 0;
    }
  }

  pl.x = Math.max(rad, Math.min(BOARD_W - rad, pl.x));
  pl.y = Math.max(rad, Math.min(BOARD_H - rad, pl.y));
}

function applyStageFloorForce(st, pl, dt) {
  const r = Math.max(0, Math.min(ROWS - 1, Math.floor(pl.y / TILE)));
  const c = Math.max(0, Math.min(COLS - 1, Math.floor(pl.x / TILE)));
  const sp = st.specials.find((s) => s.r === r && s.c === c);
  if (!sp) return;

  if (sp.type === 'conveyor') {
    pl.vx += sp.dx * 78;
    pl.vy += sp.dy * 78;
  } else if (sp.type === 'boost') {
    pl.vx += sp.dx * 170;
    pl.vy += sp.dy * 170;
  } else if (sp.type === 'warp' && pl.warpCd <= 0) {
    pl.x = sp.tx * TILE + TILE / 2;
    pl.y = sp.ty * TILE + TILE / 2;
    pl.warpCd = 1.3;
    playBlastSfx('warp');
    spawnParticles(st, pl.x, pl.y, sp.color, 14, 150);
  }
}

function tryPlantBomb(st, pl) {
  const c = Math.max(0, Math.min(COLS - 1, Math.floor(pl.x / TILE)));
  const r = Math.max(0, Math.min(ROWS - 1, Math.floor(pl.y / TILE)));
  const ownActive = st.bombs.filter((b) => b.owner === pl.id).length;
  if (ownActive >= pl.maxBombs) return;
  if (!isTileEmptyForBomb(st, r, c)) return;

  // Anyone currently overlapping this tile can smoothly step off it
  const passOwners = st.players
    .filter((p) => p.alive && Math.hypot(p.x - (c * TILE + TILE / 2), p.y - (r * TILE + TILE / 2)) < 36)
    .map((p) => p.id);

  st.bombs.push({
    id: st.nextBombId++,
    owner: pl.id,
    x: c * TILE + TILE / 2,
    y: r * TILE + TILE / 2,
    vx: 0,
    vy: 0,
    z: 0,
    fuse: 2.55,
    range: pl.fire,
    pierce: pl.pierce,
    remote: pl.remote,
    passOwners,
    thrown: false,
    kickedBy: -1,
    chainTriggered: false,
    chainCount: 0,
  });
  playBlastSfx('plant');
}

function tryKickBombAt(st, pl, r, c, dx, dy, api) {
  const b = st.bombs.find((bm) => !bm.thrown && Math.floor(bm.x / TILE) === c && Math.floor(bm.y / TILE) === r);
  if (!b || b.vx !== 0 || b.vy !== 0) return;
  const nc = c + dx;
  const nr = r + dy;
  if (!isTileEmptyForBomb(st, nr, nc, b.id)) return;
  b.vx = dx * 340;
  b.vy = dy * 340;
  b.kickedBy = pl.id;
  b.kickGrace = 0.14;
  playBlastSfx('kick');
  api.rumble(pl.id, 65, 0.3, 0.35);
}

function tryPickUpBomb(st, pl) {
  // Check tile under player OR tile directly in front of player
  const c0 = Math.floor(pl.x / TILE);
  const r0 = Math.floor(pl.y / TILE);
  const targets = [[r0, c0], [r0 + pl.dirY, c0 + pl.dirX]];
  for (const [tr, tc] of targets) {
    const idx = st.bombs.findIndex((b) => !b.thrown && Math.floor(b.x / TILE) === tc && Math.floor(b.y / TILE) === tr);
    if (idx >= 0) {
      pl.carrying = st.bombs.splice(idx, 1)[0];
      pl.carrying.vx = 0; pl.carrying.vy = 0;
      playBlastSfx('pickupBomb');
      return;
    }
  }
}

function throwCarriedBomb(st, pl) {
  const b = pl.carrying;
  pl.carrying = null;
  const dx = pl.dirX || 0;
  const dy = pl.dirY || (dx === 0 ? 1 : 0);
  const startC = Math.max(0, Math.min(COLS - 1, Math.floor(pl.x / TILE)));
  const startR = Math.max(0, Math.min(ROWS - 1, Math.floor(pl.y / TILE)));
  const targetC = ((startC + dx * 3) % COLS + COLS) % COLS;
  const targetR = ((startR + dy * 3) % ROWS + ROWS) % ROWS;

  b.x = pl.x;
  b.y = pl.y;
  b.thrown = true;
  b.throwT = 0;
  b.throwDur = 0.42;
  b.startX = pl.x;
  b.startY = pl.y;
  b.targetX = targetC * TILE + TILE / 2;
  b.targetY = targetR * TILE + TILE / 2;
  b.throwDx = dx;
  b.throwDy = dy;
  b.z = 36;
  b.passOwners = [];
  st.bombs.push(b);
  playBlastSfx('throw');
}

function updateThrownBomb(st, b, dt, api) {
  b.throwT += dt / b.throwDur;
  const t = Math.min(1, b.throwT);
  b.x = b.startX + (b.targetX - b.startX) * t;
  b.y = b.startY + (b.targetY - b.startY) * t;
  b.z = Math.sin(t * Math.PI) * 95 + (1 - t) * 26;

  if (b.throwT >= 1) {
    const tc = Math.max(0, Math.min(COLS - 1, Math.floor(b.targetX / TILE)));
    const tr = Math.max(0, Math.min(ROWS - 1, Math.floor(b.targetY / TILE)));

    // Did it bonk a player on the head?! STUN THEM!
    let hitPlayer = false;
    for (const pl of st.players) {
      if (pl.alive && Math.floor(pl.x / TILE) === tc && Math.floor(pl.y / TILE) === tr) {
        pl.stunTimer = 1.25;
        hitPlayer = true;
        playBlastSfx('stun');
        api.rumble(pl.id, 180, 0.7, 0.7);
        st.popups.push({ x: pl.x, y: pl.y - 40, text: 'BONK! 💫', color: '#facc15', life: 1.0 });
      }
    }

    // Bounce forward 1 tile if landing spot is blocked or hit a player!
    if (hitPlayer || !isTileEmptyForBomb(st, tr, tc, b.id)) {
      const nextC = ((tc + (b.throwDx || 0)) % COLS + COLS) % COLS;
      const nextR = ((tr + (b.throwDy || 0)) % ROWS + ROWS) % ROWS;
      b.startX = tc * TILE + TILE / 2;
      b.startY = tr * TILE + TILE / 2;
      b.targetX = nextC * TILE + TILE / 2;
      b.targetY = nextR * TILE + TILE / 2;
      b.throwT = 0;
      b.throwDur = 0.22;
      playBlastSfx('bounce');
    } else {
      b.thrown = false;
      b.z = 0;
      b.x = tc * TILE + TILE / 2;
      b.y = tr * TILE + TILE / 2;
      playBlastSfx('bounce');
    }
  }
}

function detonateBomb(st, b, api, chain = 0) {
  const bc = Math.max(0, Math.min(COLS - 1, Math.floor(b.x / TILE)));
  const br = Math.max(0, Math.min(ROWS - 1, Math.floor(b.y / TILE)));
  const flameDur = 0.44;

  playBlastSfx('boom', chain);
  st.shake = Math.max(st.shake, Math.min(18, 9 + chain * 3));
  api.rumble(0, 140, 0.45, 0.55);
  api.rumble(1, 140, 0.45, 0.55);

  if (chain >= 1) {
    st.popups.push({ x: b.x, y: b.y - 26, text: `CHAIN x${chain + 1}!`, color: '#facc15', life: 0.9 });
  }

  const addFlame = (r, c, kind, dir) => {
    st.flames.push({ r, c, kind, dir, life: flameDur, maxLife: flameDur, owner: b.owner, chain, pierce: b.pierce });
    st.scorches.push({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2, life: 5.5 });
    if (st.scorches.length > 48) st.scorches.shift();
  };

  addFlame(br, bc, 'center', 0);
  spawnParticles(st, bc * TILE + TILE / 2, br * TILE + TILE / 2, '#fef08a', 12, 165);

  const dirs = [[1, 0, 'h'], [-1, 0, 'h'], [0, 1, 'v'], [0, -1, 'v']];
  const theme = STAGE_THEMES[st.stageIdx];

  for (const [dc, dr, axis] of dirs) {
    for (let step = 1; step <= b.range; step++) {
      const nc = bc + dc * step;
      const nr = br + dr * step;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) break;
      const cell = st.grid[nr][nc];
      if (cell === 1 || cell === 3) break; // Hard or Pressure block stops flame

      if (cell === 2) {
        // Shatter Soft Block with flying 2.5D rubble chunks!
        st.grid[nr][nc] = 0;
        const bx = nc * TILE + TILE / 2;
        const by = nr * TILE + TILE / 2;
        for (let k = 0; k < 7; k++) {
          const a = Math.random() * Math.PI * 2;
          st.rubble.push({
            x: bx + (Math.random() - 0.5) * 16,
            y: by + (Math.random() - 0.5) * 16,
            vx: Math.cos(a) * (60 + Math.random() * 90),
            vy: Math.sin(a) * (60 + Math.random() * 90),
            z: 8,
            vz: 140 + Math.random() * 120,
            rot: Math.random() * 6,
            vrot: (Math.random() - 0.5) * 12,
            sz: 7 + Math.random() * 6,
            color: k % 2 ? theme.softTop : theme.softSide,
            life: 0.55,
          });
        }
        // Reveal hidden Power-Up!
        const key = `${nr},${nc}`;
        if (st.hiddenPowerups[key]) {
          st.powerups.push({ r: nr, c: nc, kind: st.hiddenPowerups[key], protect: 0.5 });
          delete st.hiddenPowerups[key];
          spawnParticles(st, bx, by, '#facc15', 10, 110);
        }
        addFlame(nr, nc, step === b.range || !b.pierce ? 'tip' : axis, [dc, dr]);
        if (!b.pierce) break; // Pierce Bombs punch right THROUGH crates!!
      } else {
        // Burn unprotected exposed power-ups on floor
        for (let pi = st.powerups.length - 1; pi >= 0; pi--) {
          const pu = st.powerups[pi];
          if (pu.r === nr && pu.c === nc && (pu.protect || 0) <= 0) {
            spawnParticles(st, nc * TILE + TILE / 2, nr * TILE + TILE / 2, '#fb923c', 8, 90);
            st.powerups.splice(pi, 1);
          }
        }
        addFlame(nr, nc, step === b.range ? 'tip' : axis, [dc, dr]);
      }
    }
  }
}

function applyPowerup(st, pl, kind, api) {
  const meta = POWERUP_META[kind];
  if (kind === 'SKULL') {
    const curses = ['AUTOBOMB', 'TURBO', 'SLOW', 'REVERSE'];
    pl.curse = curses[Math.floor(Math.random() * curses.length)];
    pl.curseTimer = 9.0;
    playBlastSfx('curse');
    api.rumble(pl.id, 180, 0.6, 0.7);
    st.popups.push({ x: pl.x, y: pl.y - 38, text: `☠️ ${pl.curse}!`, color: '#c084fc', life: 1.2 });
    return;
  }

  playBlastSfx('powerup');
  api.rumble(pl.id, 75, 0.3, 0.25);
  if (kind === 'FIRE') pl.fire = Math.min(8, pl.fire + 1);
  else if (kind === 'BOMB') pl.maxBombs = Math.min(8, pl.maxBombs + 1);
  else if (kind === 'SPEED') pl.speedLv = Math.min(6, pl.speedLv + 1);
  else if (kind === 'KICK') pl.kick = true;
  else if (kind === 'GLOVE') pl.glove = true;
  else if (kind === 'PIERCE') pl.pierce = true;
  else if (kind === 'REMOTE') pl.remote = true;
  else if (kind === 'SHIELD') pl.shield = true;

  spawnParticles(st, pl.x, pl.y, meta.rim, 14, 130);
  st.popups.push({ x: pl.x, y: pl.y - 38, text: `${meta.glyph} ${meta.short}`, color: meta.rim, life: 1.1 });
}

function eliminatePlayer(st, pl, killerId, api, customMsg = null) {
  pl.alive = false;
  pl.carrying = null;
  st.hitStop = 0.085;
  st.shake = 16;
  playBlastSfx('ko');
  api.rumble(pl.id, 340, 0.85, 0.95);
  spawnParticles(st, pl.x, pl.y, pl.tagColor, 26, 210);
  spawnParticles(st, pl.x, pl.y, '#fef08a', 14, 160);

  const label = customMsg || (killerId === pl.id ? 'SELF KO!' : killerId >= 0 && !st.players[killerId]?.alive ? 'REVENGE KO!!' : 'KO!!');
  st.popups.push({ x: pl.x, y: pl.y - 26, text: label, color: '#ef4444', life: 1.3 });

  // Spawn Revenge Cart along outer rail if 2+ players are still alive!
  const remaining = st.players.filter((p) => p.alive).length;
  if (!pl.isCpu && remaining >= 2) {
    pl.cart = { side: pl.id === 0 ? 0 : 2, pos: 0.5, cd: 1.2 };
  }
}

// Revenge Cart on Outer Perimeter Rail (classic Super Bomberman couch magic!)
function updateRevengeCart(st, pl, pad, dt, api) {
  const c = pl.cart;
  c.cd = Math.max(0, c.cd - dt);
  const mv = (Math.abs(pad.lx) > 0.2 ? pad.lx : 0) + (Math.abs(pad.ly) > 0.2 ? pad.ly : 0);
  c.pos += mv * dt * 0.42;
  if (c.pos > 1) { c.pos -= 1; c.side = (c.side + 1) % 4; }
  if (c.pos < 0) { c.pos += 1; c.side = (c.side + 3) % 4; }

  if (api.justPressed(pl.id, 'a') && c.cd <= 0) {
    c.cd = 1.65;
    const { x, y, dx, dy } = getCartPose(c);
    const tc = Math.max(1, Math.min(COLS - 2, Math.floor((x + dx * TILE * 3.5) / TILE)));
    const tr = Math.max(1, Math.min(ROWS - 2, Math.floor((y + dy * TILE * 3.5) / TILE)));
    st.bombs.push({
      id: st.nextBombId++,
      owner: pl.id,
      x, y, vx: 0, vy: 0, z: 45,
      fuse: 2.3, range: 2, pierce: false, remote: false,
      thrown: true, throwT: 0, throwDur: 0.5,
      startX: x, startY: y, targetX: tc * TILE + TILE / 2, targetY: tr * TILE + TILE / 2,
      throwDx: dx, throwDy: dy,
      passOwners: [], kickedBy: -1, chainTriggered: false, chainCount: 0,
    });
    playBlastSfx('throw');
  }
}

function getCartPose(cart) {
  const m = 24;
  if (cart.side === 0) return { x: cart.pos * BOARD_W, y: -m, dx: 0, dy: 1 };
  if (cart.side === 1) return { x: BOARD_W + m, y: cart.pos * BOARD_H, dx: -1, dy: 0 };
  if (cart.side === 2) return { x: (1 - cart.pos) * BOARD_W, y: BOARD_H + m, dx: 0, dy: -1 };
  return { x: -m, y: (1 - cart.pos) * BOARD_H, dx: 1, dy: 0 };
}

function spawnParticles(st, x, y, color, count, speed) {
  for (let k = 0; k < count; k++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.35 + Math.random() * 0.75);
    st.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color, size: 3 + Math.random() * 4, life: 0.32 + Math.random() * 0.25 });
  }
}

function updateVisualFX(st, dt) {
  for (const pu of st.powerups) {
    if (pu.protect > 0) pu.protect = Math.max(0, pu.protect - dt);
  }
  for (let i = st.rubble.length - 1; i >= 0; i--) {
    const rb = st.rubble[i];
    rb.x += rb.vx * dt;
    rb.y += rb.vy * dt;
    rb.vz -= 680 * dt;
    rb.z = Math.max(0, rb.z + rb.vz * dt);
    rb.rot += rb.vrot * dt;
    rb.life -= dt;
    if (rb.life <= 0) st.rubble.splice(i, 1);
  }
  for (let i = st.particles.length - 1; i >= 0; i--) {
    const pt = st.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) st.particles.splice(i, 1);
  }
  for (let i = st.scorches.length - 1; i >= 0; i--) {
    st.scorches[i].life -= dt;
    if (st.scorches[i].life <= 0) st.scorches.splice(i, 1);
  }
  for (let i = st.popups.length - 1; i >= 0; i--) {
    st.popups[i].y -= 36 * dt;
    st.popups[i].life -= dt;
    if (st.popups[i].life <= 0) st.popups.splice(i, 1);
  }
}

// ============================================================================
// HIGH-CRAFT 16-BIT RENDERING HELPERS
// ============================================================================

function drawArenaFrame(ctx, theme, time) {
  const b = 22;
  // Outer deep shadow
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.beginPath();
  ctx.roundRect(-b - 6, -b - 4, BOARD_W + b * 2 + 12, BOARD_H + b * 2 + 16, 18);
  ctx.fill();

  // Parapet stone/metal border frame
  ctx.fillStyle = theme.wallColor;
  ctx.beginPath();
  ctx.roundRect(-b, -b, BOARD_W + b * 2, BOARD_H + b * 2, 12);
  ctx.fill();
  ctx.strokeStyle = theme.pillarRim;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Inner beveled recess
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 4;
  ctx.strokeRect(-2, -2, BOARD_W + 4, BOARD_H + 4);

  // 4 Corner Flickering Braziers (dynamic firelight glow!)
  const corners = [[-12, -12], [BOARD_W + 12, -12], [-12, BOARD_H + 12], [BOARD_W + 12, BOARD_H + 12]];
  for (const [cx, cy] of corners) {
    const flick = 44 + Math.sin(time * 13 + cx) * 7;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, flick);
    g.addColorStop(0, 'rgba(251, 146, 60, 0.55)');
    g.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, flick, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath(); ctx.arc(cx, cy, 5.5 + Math.sin(time * 18 + cy) * 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.arc(cx, cy, 2.8, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSpecialFloorTiles(ctx, specials, time) {
  for (const sp of specials) {
    const x = sp.c * TILE;
    const y = sp.r * TILE;
    if (sp.type === 'conveyor') {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.5;
      const shift = ((time * 55) % 16) - 8;
      ctx.save();
      ctx.translate(x + TILE / 2, y + TILE / 2);
      ctx.rotate(Math.atan2(sp.dy, sp.dx));
      for (const ox of [-10, 6]) {
        ctx.beginPath();
        ctx.moveTo(ox + shift - 5, -9);
        ctx.lineTo(ox + shift + 5, 0);
        ctx.lineTo(ox + shift - 5, 9);
        ctx.stroke();
      }
      ctx.restore();
    } else if (sp.type === 'warp') {
      const cx = x + TILE / 2;
      const cy = y + TILE / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 17, time * 3, time * 3 + Math.PI * 1.4); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 10, -time * 4, -time * 4 + Math.PI * 1.3); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(0, 0, 3.5 + Math.sin(time * 8) * 1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (sp.type === 'boost') {
      ctx.save();
      ctx.translate(x + TILE / 2, y + TILE / 2);
      ctx.rotate(Math.atan2(sp.dy, sp.dx));
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.fillRect(-20, -20, 40, 40);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3;
      const s = ((time * 60) % 12) - 6;
      ctx.beginPath();
      ctx.moveTo(-8 + s, -12); ctx.lineTo(6 + s, 0); ctx.lineTo(-8 + s, 12);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawTacticalPreview(ctx, st, viewPlayer) {
  const pl = st.players[viewPlayer];
  if (!pl || !pl.alive) return;
  const ownBombs = st.bombs.filter((b) => b.owner === viewPlayer && !b.thrown);
  if (ownBombs.length === 0) return;

  ctx.save();
  ctx.fillStyle = viewPlayer === 0 ? 'rgba(56, 189, 248, 0.16)' : 'rgba(251, 113, 133, 0.16)';
  for (const b of ownBombs) {
    const bc = Math.floor(b.x / TILE);
    const br = Math.floor(b.y / TILE);
    ctx.fillRect(bc * TILE + 3, br * TILE + 3, TILE - 6, TILE - 6);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let s = 1; s <= b.range; s++) {
        const nc = bc + dc * s;
        const nr = br + dr * s;
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) break;
        if (st.grid[nr][nc] === 1 || st.grid[nr][nc] === 3) break;
        ctx.fillRect(nc * TILE + 3, nr * TILE + 3, TILE - 6, TILE - 6);
        if (st.grid[nr][nc] === 2 && !b.pierce) break;
      }
    }
  }
  ctx.restore();
}

function drawVolumetricFlames(ctx, flames, time) {
  if (flames.length === 0) return;
  ctx.save();
  for (const fl of flames) {
    const ratio = Math.max(0, fl.life / fl.maxLife);
    const thickness = Math.sin(Math.min(1, ratio * 1.4) * Math.PI * 0.5) * 0.88 + 0.12;
    const cx = fl.c * TILE + TILE / 2;
    const cy = fl.r * TILE + TILE / 2;
    const outerCol = fl.pierce ? '#f43f5e' : '#f97316';
    const midCol = fl.pierce ? '#fda4af' : '#facc15';
    const coreCol = '#ffffff';

    ctx.globalAlpha = Math.min(1, ratio * 2.2);

    if (fl.kind === 'center') {
      const r = 24 * thickness + Math.sin(time * 40) * 2;
      ctx.fillStyle = outerCol;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = midCol;
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = coreCol;
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2); ctx.fill();
    } else {
      const horiz = fl.kind === 'h' || (fl.kind === 'tip' && fl.dir[0] !== 0);
      const wOuter = horiz ? TILE + 4 : 34 * thickness;
      const hOuter = horiz ? 34 * thickness : TILE + 4;
      ctx.fillStyle = outerCol;
      ctx.beginPath(); ctx.roundRect(cx - wOuter / 2, cy - hOuter / 2, wOuter, hOuter, 12); ctx.fill();

      const wMid = horiz ? TILE + 2 : 22 * thickness;
      const hMid = horiz ? 22 * thickness : TILE + 2;
      ctx.fillStyle = midCol;
      ctx.beginPath(); ctx.roundRect(cx - wMid / 2, cy - hMid / 2, wMid, hMid, 9); ctx.fill();

      const wCore = horiz ? TILE : 10 * thickness;
      const hCore = horiz ? 10 * thickness : TILE;
      ctx.fillStyle = coreCol;
      ctx.beginPath(); ctx.roundRect(cx - wCore / 2, cy - hCore / 2, wCore, hCore, 5); ctx.fill();
    }
  }
  ctx.restore();
}

function drawRevengeCart(ctx, pl, time) {
  const { x, y, dx, dy } = getCartPose(pl.cart);

  // Target landing reticle inside the arena so eliminated players can snipe survivors!
  const tc = Math.max(1, Math.min(COLS - 2, Math.floor((x + dx * TILE * 3.5) / TILE)));
  const tr = Math.max(1, Math.min(ROWS - 2, Math.floor((y + dy * TILE * 3.5) / TILE)));
  const rx = tc * TILE + TILE / 2;
  const ry = tr * TILE + TILE / 2;
  ctx.save();
  ctx.strokeStyle = pl.tagColor;
  ctx.globalAlpha = 0.55 + Math.sin(time * 10) * 0.25;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(rx, ry, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = pl.tagColor;
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-16, -11, 32, 22, 6);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = '900 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`REV P${pl.id + 1}`, 0, 3);
  ctx.restore();
}

function drawAmbientFX(ctx, ambient, stageIdx, time) {
  for (const a of ambient) {
    if (stageIdx === 0) {
      // Sunlit Citadel warm fluttering petals
      ctx.fillStyle = 'rgba(254, 240, 138, 0.45)';
      ctx.beginPath();
      ctx.ellipse(a.x, a.y, a.sz, a.sz * 0.5, time + a.phase, 0, Math.PI * 2);
      ctx.fill();
    } else if (stageIdx === 1) {
      // Factory glowing embers
      ctx.fillStyle = 'rgba(251, 146, 60, 0.55)';
      ctx.fillRect(a.x, BOARD_H - a.y, 2.5, 2.5);
    } else if (stageIdx === 2) {
      // Warp Sanctuary pulsing fireflies
      ctx.fillStyle = `rgba(192, 132, 252, ${0.35 + Math.sin(time * 5 + a.phase) * 0.3})`;
      ctx.beginPath(); ctx.arc(a.x, a.y, a.sz * 0.7, 0, Math.PI * 2); ctx.fill();
    } else {
      // Frostbite snow crystals
      ctx.fillStyle = 'rgba(224, 242, 254, 0.6)';
      ctx.beginPath(); ctx.arc(a.x, a.y, a.sz * 0.65, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawTopBar(ctx, w, st, theme) {
  const barW = 480;
  ctx.fillStyle = 'rgba(8, 12, 22, 0.88)';
  ctx.beginPath();
  ctx.roundRect(w / 2 - barW / 2, 10, barW, 48, 14);
  ctx.fill();
  ctx.strokeStyle = st.hurryActive ? '#ef4444' : theme.accent;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Clock center
  const mins = Math.floor(st.roundClock / 60);
  const secs = Math.floor(st.roundClock % 60);
  const clockStr = `${mins}:${String(secs).padStart(2, '0')}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = st.hurryActive ? '#ef4444' : '#fef08a';
  ctx.font = '900 22px monospace';
  ctx.fillText(clockStr, w / 2, 34);

  // Player crown counters
  st.players.forEach((pl, idx) => {
    const slotX = idx < 2
      ? (idx === 0 ? w / 2 - 190 : w / 2 - 102)
      : (idx === 2 ? w / 2 + 102 : w / 2 + 190);
    const xPos = st.players.length === 2
      ? (idx === 0 ? w / 2 - 145 : w / 2 + 145)
      : slotX;

    ctx.fillStyle = pl.alive ? pl.tagColor : '#475569';
    ctx.font = '900 13px "Segoe UI", sans-serif';
    ctx.fillText(`${pl.label} 👑${st.wins[idx]}`, xPos, 34);
  });
}

function drawSidePanel(ctx, x, y, panelW, pl, wins, winGoal, time, inDanger, isOwner = false) {
  if (!pl) return;
  const panelH = 385;
  ctx.save();
  ctx.fillStyle = 'rgba(8, 13, 25, 0.86)';
  ctx.beginPath();
  ctx.roundRect(x, y, panelW, panelH, 16);
  ctx.fill();
  ctx.strokeStyle = inDanger ? '#ef4444' : isOwner ? pl.tagColor : 'rgba(148,163,184,0.28)';
  ctx.lineWidth = isOwner || inDanger ? 2.5 : 1.5;
  ctx.stroke();

  const cx = x + panelW / 2;
  drawPortrait(ctx, cx, y + 48, 34, pl, time, inDanger);

  ctx.textAlign = 'center';
  ctx.fillStyle = pl.tagColor;
  ctx.font = '900 15px "Segoe UI", sans-serif';
  ctx.fillText(isOwner ? `YOU (${pl.label})` : pl.label, cx, y + 98);

  // Crowns
  ctx.fillStyle = '#facc15';
  ctx.font = '14px sans-serif';
  ctx.fillText('👑'.repeat(wins) + '·'.repeat(Math.max(0, winGoal - wins)), cx, y + 118);

  // Live Stat Rows
  const stats = [
    ['🔥 FIRE', pl.fire],
    ['💣 BOMBS', pl.maxBombs],
    ['⚡ SPEED', pl.speedLv],
    ['🥾 KICK', pl.kick ? 'ON' : '—'],
    ['🧤 GLOVE', pl.glove ? 'ON' : '—'],
    ['💥 PIERCE', pl.pierce ? 'ON' : '—'],
    ['📡 REMOTE', pl.remote ? 'ON' : '—'],
    ['🛡️ SHIELD', pl.shield ? 'ON' : '—'],
  ];

  ctx.font = '700 11.5px monospace';
  stats.forEach(([k, v], idx) => {
    const ry = y + 148 + idx * 25;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(k, x + 12, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = v === '—' ? '#475569' : v === 'ON' ? '#4ade80' : '#f8fafc';
    ctx.fillText(String(v), x + panelW - 12, ry);
  });

  if (pl.curse) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#c084fc';
    ctx.font = '900 11px monospace';
    ctx.fillText(`☠️ ${pl.curse}`, cx, y + panelH - 18);
  } else if (!pl.alive && pl.cart) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = '900 10.5px monospace';
    ctx.fillText('REVENGE CART!', cx, y + panelH - 18);
  } else if (inDanger) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ef4444';
    ctx.font = '900 11.5px monospace';
    ctx.fillText('⚠ DANGER!', cx, y + panelH - 18);
  }

  ctx.restore();
}

function renderStageSelect(ctx, w, h, st, viewPlayer, isDual) {
  const th = STAGE_THEMES[st.stageIdx];
  const tiles = getStageTiles(st.stageIdx);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = th.accent;
  ctx.font = '900 13px "Segoe UI", sans-serif';
  ctx.fillText('SUPER BOMBERMAN TRIBUTE · SELECT ARENA & MODE', w / 2, 46);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px "Segoe UI", sans-serif';
  ctx.fillText('BLAST DYNASTY', w / 2, 92);

  // 4 Stage Selector Cards
  const cardW = Math.min(230, (w - 110) / 4);
  const cardH = 215;
  const totalW = cardW * 4 + 16 * 3;
  const startX = (w - totalW) / 2;
  const cardY = 128;

  STAGE_THEMES.forEach((s, idx) => {
    const cx = startX + idx * (cardW + 16);
    const active = idx === st.stageIdx;
    const tPack = getStageTiles(idx);

    ctx.fillStyle = active ? 'rgba(15, 23, 42, 0.96)' : 'rgba(15, 23, 42, 0.65)';
    ctx.beginPath();
    ctx.roundRect(cx, cardY, cardW, cardH, 16);
    ctx.fill();
    ctx.strokeStyle = active ? s.accent : 'rgba(148,163,184,0.22)';
    ctx.lineWidth = active ? 3.5 : 1.5;
    ctx.stroke();

    // Live mini-tileset preview swatch!
    const sw = 32;
    const sx0 = cx + (cardW - sw * 4) / 2;
    const sy0 = cardY + 18;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const img = (r === 1 && c === 1) ? tPack.hard : (r === 1 && c === 2) ? tPack.soft : ((r + c) % 2 ? tPack.floorA : tPack.floorB);
        ctx.drawImage(img, sx0 + c * sw, sy0 + r * sw, sw, sw);
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx0, sy0, sw * 4, sw * 3);

    ctx.fillStyle = '#fff';
    ctx.font = '900 15px "Segoe UI", sans-serif';
    ctx.fillText(s.name, cx + cardW / 2, cardY + 142);

    ctx.fillStyle = s.accent;
    ctx.font = '800 10.5px "Segoe UI", sans-serif';
    ctx.fillText(s.gimmick, cx + cardW / 2, cardY + 166);

    if (active) {
      ctx.fillStyle = s.accent;
      ctx.font = '900 11px monospace';
      ctx.fillText('▲ SELECTED ▲', cx + cardW / 2, cardY + 196);
    }
  });

  // Mode Toggle Pill (4-Way Chaos vs 1v1 Duel)
  const pillY = cardY + cardH + 34;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.beginPath();
  ctx.roundRect(w / 2 - 270, pillY, 540, 72, 16);
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 11px "Segoe UI", sans-serif';
  ctx.fillText('BATTLE MODE  (PRESS X / Y OR UP / DOWN TO TOGGLE)', w / 2, pillY + 22);

  ctx.fillStyle = st.fourPlayer ? '#4ade80' : '#38bdf8';
  ctx.font = '900 21px "Segoe UI", sans-serif';
  ctx.fillText(
    st.fourPlayer ? '⚔️  4-WAY CHAOS  (P1 + P2 + 2 SMART CPUs + REVENGE CARTS)' : '🥊  PURE 1v1 DUEL  (P1 vs P2 ONLY)',
    w / 2,
    pillY + 49
  );

  // Ready Start Callout
  const pulse = 1 + Math.sin(st.time * 6) * 0.04;
  ctx.save();
  ctx.translate(w / 2, pillY + 116);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.roundRect(-170, -24, 340, 48, 14);
  ctx.fill();
  ctx.fillStyle = '#052e16';
  ctx.font = '900 19px "Segoe UI", sans-serif';
  ctx.fillText('PRESS [A] TO START BATTLE!', 0, 2);
  ctx.restore();

  if (isDual && viewPlayer !== 'single') {
    drawScreenBadge(ctx, w, `PLAYER ${viewPlayer + 1}`, viewPlayer === 0 ? '#38bdf8' : '#fb7185');
  }

  drawXboxHintBar(ctx, w, h, [
    { btn: 'LS', label: 'Pick Arena' },
    { btn: 'X', label: 'Toggle 4-Way / 1v1' },
    { btn: 'A', label: 'Start Battle' },
    { btn: '☰', label: 'Pause / Hub' },
  ], 'rgba(6, 10, 18, 0.9)');

  ctx.restore();
}
