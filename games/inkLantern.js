// games/inkLantern.js — THE INK LANTERN (2–4 Player Hand-Drawn Ink Co-op Horror, Combat, Stealth & Secret Agendas)

import { drawXboxHintBar, drawScreenBadge } from '../core/ui.js';
import { horrorAudio } from './inkLantern/audio.js';
import {
  WORLD_W, WORLD_H, REGIONS, MORAL_DILEMMAS, dealHiddenAgendas,
  generateDeductionPuzzle, collideObstacles, computeLightPolygon, isPointInLampLight,
} from './inkLantern/world.js';
import {
  getInkGround, sketchRect, drawInkObstacle, drawMagicLamp, drawInkPlayer, drawInkEnemy, drawHallucination,
} from './inkLantern/art.js';

// Who watches which screen: P1 + P3 on Monitor 1, P2 + P4 on Monitor 2, everybody on a single monitor
function crewOf(st, viewPlayer) {
  return viewPlayer === 'single' ? st.players : st.players.filter((p) => p.id % 2 === viewPlayer);
}

function createPlayer(id, x, y) {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    aim: 0,
    walkPhase: 0,
    creeping: false,
    stepRippleTimer: 0,
    holdingLamp: false,
    // Hidden health (NEVER shown numerically — diegetic crimson vignette, hunched stance & heartbeat only!)
    hp: 5,
    maxHp: 5,
    outOfCombatTimer: 0,
    healAccum: 0,
    hurtFlash: 0,
    invuln: 0,
    knockedOut: false,
    reviveProgress: 0,
    // Combat: Tap X Swing + Hold X/RT Vivid Charge Attack
    chargeTime: 0,
    chargeReadyPlayed: false,
    attackTimer: 0,
    attackDur: 0.22,
    attackCharged: false,
    attackCd: 0,
    // Panic Attack & Paranoia (drives private Dual-Monitor Hallucinations!)
    dread: 0,
    panicState: 'none', // 'none' | 'run' | 'cling'
    panicTimer: 0,
    panicCount: 0,
    hallucinationCd: 4.5,
    // Moral Crossroad perks + Hidden Agenda + 1-Time Vote Override Seal!
    panicWard: false,
    haste: false,
    martyrHalo: false,
    moralScore: 0,
    choices: [],
    agenda: null,
    overrideLeft: 1,
    triggeredFalseGate: false,
    guardianFeats: 0,
  };
}

function loadRegion(st, regionIdx, preservePerks = true) {
  const reg = REGIONS[regionIdx];
  st.regionIdx = regionIdx;
  st.regionBanner = 2.8;
  st.clueFoundHere = st.foundClues.some((c) => c.region === regionIdx);
  st.shrineDoneHere = st.completedDilemmas.includes(regionIdx);
  st.gateWrongMsg = '';
  st.gateWrongTimer = 0;

  const count = st.playerCount;
  const oldPlayers = st.players || [];
  const freshAgendas = !preservePerks ? dealHiddenAgendas(count) : null;

  st.players = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const px = reg.spawn.x + Math.cos(angle) * 38;
    const py = reg.spawn.y + Math.sin(angle) * 38;
    const pl = createPlayer(i, px, py);
    if (preservePerks && oldPlayers[i]) {
      pl.panicWard = oldPlayers[i].panicWard;
      pl.haste = oldPlayers[i].haste;
      pl.martyrHalo = oldPlayers[i].martyrHalo;
      pl.moralScore = oldPlayers[i].moralScore;
      pl.choices = [...oldPlayers[i].choices];
      pl.agenda = oldPlayers[i].agenda;
      pl.overrideLeft = oldPlayers[i].overrideLeft;
      pl.panicCount = oldPlayers[i].panicCount;
      pl.triggeredFalseGate = oldPlayers[i].triggeredFalseGate;
      pl.guardianFeats = oldPlayers[i].guardianFeats;
    } else if (freshAgendas) {
      pl.agenda = freshAgendas[i];
    }
    st.players.push(pl);
  }

  st.lamp = {
    x: reg.spawn.x,
    y: reg.spawn.y,
    vx: 0,
    vy: 0,
    holder: -1,
    baseRadius: 295,
    dimTimer: 0,
    surgeBlackout: 0,
  };

  st.enemies = reg.enemySpawns.map((es, idx) => makeEnemy(idx, es.x, es.y, es.type, count));
  st.darkEyes = Array.from({ length: 16 }, () => ({
    x: 80 + Math.random() * (WORLD_W - 160),
    y: 80 + Math.random() * (WORLD_H - 160),
    phase: Math.random() * 6.28,
  }));
  st.soundRipples = [];
  st.hallucinations = [];
  st.slashes = [];
  st.particles = [];
  st.popups = [];
  st.mothGuideTimer = 0;

  saveCheckpoint(st);
}

function makeEnemy(id, x, y, type, playerCount = 2) {
  return {
    id,
    type, // 'stalker' | 'brute' | 'wraith' | 'mimic' | 'watcher' | 'sleeper'
    x,
    y,
    aim: Math.random() * Math.PI * 2,
    vx: 0,
    vy: 0,
    r: (type === 'brute' || type === 'sleeper') ? 26 : type === 'wraith' ? 19 : type === 'watcher' ? 18 : 17,
    hp: type === 'sleeper' ? 7 : type === 'brute' ? 6 : type === 'watcher' ? 5 : type === 'wraith' ? 4 : 3,
    armored: type === 'brute' || type === 'sleeper',
    sleeping: type === 'sleeper',
    frozen: false,
    mimicRevealed: false,
    mimicTargetId: Math.floor(Math.random() * Math.max(2, playerCount)),
    speed: type === 'watcher' ? 192 : type === 'mimic' ? 148 : type === 'stalker' ? 128 : type === 'wraith' ? 104 : 84,
    attackCd: 0.6,
    hitFlash: 0,
    stun: 0,
  };
}

function saveCheckpoint(st) {
  st.checkpoint = {
    regionIdx: st.regionIdx,
    foundClues: st.foundClues.map((c) => ({ ...c })),
    completedDilemmas: [...st.completedDilemmas],
    moralLog: st.moralLog.map((m) => ({ ...m, votes: [...m.votes] })),
    playerMeta: st.players.map((p) => ({
      panicWard: p.panicWard,
      haste: p.haste,
      martyrHalo: p.martyrHalo,
      moralScore: p.moralScore,
      choices: [...p.choices],
      agenda: p.agenda,
      overrideLeft: p.overrideLeft,
      panicCount: p.panicCount,
      triggeredFalseGate: p.triggeredFalseGate,
      guardianFeats: p.guardianFeats,
    })),
  };
}

function restoreCheckpoint(st) {
  const cp = st.checkpoint;
  if (!cp) return;
  st.foundClues = cp.foundClues.map((c) => ({ ...c }));
  st.completedDilemmas = [...cp.completedDilemmas];
  st.moralLog = cp.moralLog.map((m) => ({ ...m, votes: [...m.votes] }));
  loadRegion(st, cp.regionIdx, false);
  cp.playerMeta.forEach((meta, i) => {
    if (st.players[i]) Object.assign(st.players[i], meta);
  });
  st.phase = 'play';
  st.popups.push({ x: st.lamp.x, y: st.lamp.y - 52, text: 'RESTORED AT SAVE WAYSTONE', color: '#f59e0b', life: 2.2 });
}

function evaluateHiddenAgendas(st) {
  for (const pl of st.players) {
    if (!pl.agenda) continue;
    const id = pl.agenda.id;
    let ok = false;
    if (id === 'lampbearer') ok = pl.holdingLamp;
    else if (id === 'saint') ok = pl.choices.length > 0 && pl.choices.every((c) => c.choice === 'A');
    else if (id === 'saboteur') ok = pl.triggeredFalseGate;
    else if (id === 'lonewolf') ok = pl.choices.filter((c) => c.choice === 'B').length >= 2;
    else if (id === 'guardian') ok = pl.guardianFeats >= 1;
    else if (id === 'fearless') ok = pl.panicCount === 0;
    pl.agenda = { ...pl.agenda, fulfilled: ok };
  }
}

function getMoralTitle(pl) {
  const s = pl.moralScore;
  if (s >= 3) return { title: 'THE STEADFAST KEEPER', color: '#10b981' };
  if (s >= 1) return { title: 'THE WATCHFUL LANTERN', color: '#38bdf8' };
  if (s === 0) return { title: 'THE DIVIDED SOUL', color: '#f59e0b' };
  if (s >= -2) return { title: 'THE SHADOW OPPORTUNIST', color: '#fb7185' };
  return { title: 'THE SILVER-TONGUED BETRAYER', color: '#ef4444' };
}

export const inkLantern = {
  id: 'ink-lantern',
  title: 'THE INK LANTERN',
  mode: 'CO-OP',
  styleLabel: 'INK HORROR · 2-4P',
  icon: '🕯️',
  accent: '#f59e0b',
  cardBg: 'linear-gradient(135deg, #09090b 0%, #1c1917 58%, #b45309 100%)',
  tagline: 'B&W ink horror across 4 shifting regions! Eternal Lamp, Mimics, Watchers, Sleeping Beasts, Private Hallucinations & Secret Agendas.',
  description: '2–4 players explore 4 hand-drawn ink regions with one eternal Magic Lamp. Heave-pass the Lamp with B, tiptoe past Sleeping Beasts with LT, keep eyes on Watchers, spot Mimic doppelgangers, fight with hidden-HP Swing & Charge attacks, and hijack secret Moral Crossroads with your Override Seal!',
  dualPerk: 'Private per-monitor Secret Agendas, private dread Hallucinations ONLY YOU can see, independent horror cameras, and secret Moral Choice voting!',
  controls: [
    { buttons: ['LS'], action: 'Move (Hold LT to Silent Creep past Sleepers)' },
    { buttons: ['A'], action: 'Carry / Set Down Lamp · Interact · Revive' },
    { buttons: ['B'], action: 'Emergency Lamp Pass (while carrying Lamp)' },
    { buttons: ['X'], action: 'Tap: Swing · Hold (or RT): Vivid Charge Cleave' },
    { buttons: ['Y'], action: 'Hold on a shared screen: Peek at Your Secret Agenda' },
    { buttons: ['X', 'B', 'Y'], action: 'Moral Crossroads: Secret Vote + Y Override Seal' },
  ],

  init() {
    horrorAudio.setPaused(false);
    return {
      time: 0,
      phase: 'lobby', // 'lobby' | 'play' | 'clueModal' | 'moralVote' | 'moralReveal' | 'wipe' | 'dawn' | 'epilogue'
      playerCount: 2,
      lobbyCd: 0,
      matchOver: false,
      regionIdx: 0,
      regionBanner: 0,
      puzzle: generateDeductionPuzzle(),
      foundClues: [],
      completedDilemmas: [],
      moralLog: [],
      activeClue: null,
      activeDilemma: null,
      moralVotes: [],
      moralOverrideBy: -1, // player index who popped their 1-time Y Override Seal!
      moralRevealIdx: 0,
      moralRevealTimer: 0,
      moralOutcomeText: '',
      players: [],
      lamp: { x: 200, y: 500, vx: 0, vy: 0, holder: -1, baseRadius: 295, dimTimer: 0, surgeBlackout: 0 },
      enemies: [],
      darkEyes: [],
      soundRipples: [],
      hallucinations: [],
      slashes: [],
      particles: [],
      popups: [],
      checkpoint: null,
      wipeTimer: 0,
      dawnProgress: 0,
      mothGuideTimer: 0,
      shake: 0,
      gateWrongMsg: '',
      gateWrongTimer: 0,
      clueFoundHere: false,
      shrineDoneHere: false,
      peeking: [], // ids of players holding Y to read their secret agenda on a shared screen
    };
  },

  onPause(paused) {
    horrorAudio.setPaused(paused);
  },

  cleanup() {
    horrorAudio.stop();
  },

  update(st, pads, dt, api) {
    st.time += dt;
    st.shake = Math.max(0, st.shake - dt * 36);
    st.lobbyCd = Math.max(0, st.lobbyCd - dt);
    st.peeking = st.phase === 'play' ? st.players.filter((p) => pads[p.id]?.y).map((p) => p.id) : [];

    // ------------------------------------------------------------------
    // LOBBY: PICK 2, 3, OR 4 PLAYERS
    // ------------------------------------------------------------------
    if (st.phase === 'lobby') {
      const lx = Math.abs(pads[0].lx) > 0.45 ? pads[0].lx : Math.abs(pads[1]?.lx || 0) > 0.45 ? pads[1].lx : 0;
      const left = api.justPressed(0, 'left') || api.justPressed(1, 'left') || (lx < -0.55 && st.lobbyCd <= 0);
      const right = api.justPressed(0, 'right') || api.justPressed(1, 'right') || (lx > 0.55 && st.lobbyCd <= 0);
      if (left) {
        st.playerCount = st.playerCount <= 2 ? 4 : st.playerCount - 1;
        st.lobbyCd = 0.22;
        api.audio.play('menuMove');
      } else if (right) {
        st.playerCount = st.playerCount >= 4 ? 2 : st.playerCount + 1;
        st.lobbyCd = 0.22;
        api.audio.play('menuMove');
      } else if (api.justPressed(0, 'a') || api.justPressed(1, 'a')) {
        horrorAudio.start();
        horrorAudio.tollBell(0.38);
        st.puzzle = generateDeductionPuzzle();
        st.foundClues = [];
        st.completedDilemmas = [];
        st.moralLog = [];
        loadRegion(st, 0, false);
        st.phase = 'play';
      }
      return;
    }

    if (st.phase === 'clueModal') {
      horrorAudio.updateMix(st.regionIdx, 0, 0, dt);
      for (let i = 0; i < st.playerCount; i++) {
        if (api.justPressed(i, 'a') || api.justPressed(i, 'b')) {
          st.activeClue = null;
          st.phase = 'play';
          break;
        }
      }
      return;
    }

    // ------------------------------------------------------------------
    // SECRET MORAL CROSSROAD — PRIVATE VOTING + ONE-TIME [Y] OVERRIDE SEAL!
    // ------------------------------------------------------------------
    if (st.phase === 'moralVote') {
      horrorAudio.updateMix(st.regionIdx, 0.35, 0, dt);
      for (let i = 0; i < st.playerCount; i++) {
        const pl = st.players[i];
        // Press Y to arm/hijack with your one-time Override Seal!
        if (api.justPressed(i, 'y') && pl.overrideLeft > 0 && st.moralOverrideBy !== i) {
          pl.overrideLeft--;
          st.moralOverrideBy = i;
          horrorAudio.playSfx('overrideSeal');
          api.rumble(i, 150, 0.6, 0.7);
        }
        if (st.moralVotes[i] !== null) continue;
        if (api.justPressed(i, 'x') || api.justPressed(i, 'lb')) {
          st.moralVotes[i] = 'A';
          horrorAudio.playSfx('moralLock');
          api.rumble(i, 70, 0.3, 0.2);
        } else if (api.justPressed(i, 'b') || api.justPressed(i, 'rb')) {
          st.moralVotes[i] = 'B';
          horrorAudio.playSfx('moralLock');
          api.rumble(i, 70, 0.3, 0.2);
        }
      }
      if (st.moralVotes.every((v) => v !== null)) {
        applyMoralConsequences(st);
        st.phase = 'moralReveal';
        st.moralRevealIdx = 0;
        st.moralRevealTimer = 0.9;
        horrorAudio.tollBell(0.45);
      }
      return;
    }

    if (st.phase === 'moralReveal') {
      horrorAudio.updateMix(st.regionIdx, 0.2, 0, dt);
      if (st.moralRevealIdx < st.playerCount) {
        st.moralRevealTimer -= dt;
        if (st.moralRevealTimer <= 0) {
          st.moralRevealIdx++;
          st.moralRevealTimer = 0.85;
          horrorAudio.playSfx('moralReveal');
          api.rumble(Math.min(1, st.moralRevealIdx - 1), 110, 0.4, 0.5);
        }
      } else {
        for (let i = 0; i < st.playerCount; i++) {
          if (api.justPressed(i, 'a')) {
            st.phase = 'play';
            st.activeDilemma = null;
            st.moralOverrideBy = -1;
            saveCheckpoint(st);
            break;
          }
        }
      }
      return;
    }

    if (st.phase === 'wipe') {
      horrorAudio.updateMix(st.regionIdx, 0.8, 0.8, dt);
      st.wipeTimer -= dt;
      if (st.wipeTimer <= 0) {
        horrorAudio.tollBell(0.4);
        restoreCheckpoint(st);
      }
      return;
    }

    if (st.phase === 'dawn') {
      st.dawnProgress = Math.min(1, st.dawnProgress + dt * 0.42);
      horrorAudio.updateMix(st.regionIdx, 0, 0, dt);
      if (st.dawnProgress >= 1) {
        evaluateHiddenAgendas(st);
        st.phase = 'epilogue';
        st.matchOver = true;
      }
      return;
    }

    if (st.phase === 'epilogue') {
      horrorAudio.updateMix(0, 0, 0, dt);
      return;
    }

    // ------------------------------------------------------------------
    // LIVE EXPLORATION, LAMP PASS, STEALTH, PANIC, HALLUCINATIONS & COMBAT
    // ------------------------------------------------------------------
    const reg = REGIONS[st.regionIdx];
    const obstacles = reg.obstacles;

    if (st.regionBanner > 0) st.regionBanner = Math.max(0, st.regionBanner - dt);
    if (st.gateWrongTimer > 0) st.gateWrongTimer = Math.max(0, st.gateWrongTimer - dt);
    if (st.mothGuideTimer > 0) st.mothGuideTimer = Math.max(0, st.mothGuideTimer - dt);
    if (st.lamp.dimTimer > 0) st.lamp.dimTimer = Math.max(0, st.lamp.dimTimer - dt);
    if (st.lamp.surgeBlackout > 0) st.lamp.surgeBlackout = Math.max(0, st.lamp.surgeBlackout - dt);

    // Lamp Holder sync OR Emergency Lamp Pass Skid Physics!
    if (st.lamp.holder >= 0) {
      const hPl = st.players[st.lamp.holder];
      if (!hPl || hPl.knockedOut || hPl.panicState !== 'none') {
        if (hPl) hPl.holdingLamp = false;
        st.lamp.holder = -1;
        horrorAudio.playSfx('lampDrop');
      } else {
        st.lamp.x = hPl.x;
        st.lamp.y = hPl.y;
        st.lamp.vx = 0;
        st.lamp.vy = 0;
      }
    } else if (Math.hypot(st.lamp.vx, st.lamp.vy) > 6) {
      st.lamp.x += st.lamp.vx * dt;
      st.lamp.y += st.lamp.vy * dt;
      collideObstacles(st.lamp, 14, obstacles);
      st.lamp.vx *= Math.pow(0.05, dt);
      st.lamp.vy *= Math.pow(0.05, dt);
      if (Math.random() < 0.7) {
        st.particles.push({
          x: st.lamp.x + (Math.random() - 0.5) * 10,
          y: st.lamp.y + 8,
          vx: -st.lamp.vx * 0.2 + (Math.random() - 0.5) * 40,
          vy: -st.lamp.vy * 0.2 + (Math.random() - 0.5) * 40,
          color: '#fbbf24', size: 3.5, life: 0.3,
        });
      }
    }

    const clingers = st.players.filter((p) => p.panicState === 'cling').length;
    const lampRadius = getEffectiveLampRadius(st, clingers);

    let maxDread = 0;
    let maxWound = 0;

    // Update Players
    for (let i = 0; i < st.playerCount; i++) {
      const pl = st.players[i];
      const pad = pads[i] || { lx: 0, ly: 0, lt: 0, rt: 0, a: false, b: false, x: false };

      pl.hurtFlash = Math.max(0, pl.hurtFlash - dt);
      pl.invuln = Math.max(0, pl.invuln - dt);
      pl.attackCd = Math.max(0, pl.attackCd - dt);
      if (pl.attackTimer > 0) pl.attackTimer = Math.max(0, pl.attackTimer - dt);

      // Hidden Out-of-Combat Automatic Healing!
      if (!pl.knockedOut) {
        pl.outOfCombatTimer += dt;
        if (pl.outOfCombatTimer >= 4.2 && pl.hp < pl.maxHp) {
          pl.healAccum += dt;
          if (pl.healAccum >= 1.15) {
            pl.healAccum = 0;
            pl.hp = Math.min(pl.maxHp, pl.hp + 1);
          }
        }
        maxWound = Math.max(maxWound, (pl.maxHp - pl.hp) / pl.maxHp);
      }

      if (pl.knockedOut) {
        let reviving = false;
        for (let j = 0; j < st.playerCount; j++) {
          if (i === j) continue;
          const ally = st.players[j];
          const allyPad = pads[j];
          if (!ally.knockedOut && !ally.holdingLamp && ally.panicState === 'none' &&
              allyPad?.a && Math.hypot(ally.x - pl.x, ally.y - pl.y) < 62) {
            reviving = true;
            pl.reviveProgress += dt * 0.65;
            if (pl.reviveProgress >= 1) {
              pl.knockedOut = false;
              pl.hp = 3;
              pl.invuln = 2.0;
              pl.reviveProgress = 0;
              ally.guardianFeats++;
              horrorAudio.playSfx('revive');
              api.rumble(i, 120, 0.4, 0.4);
              st.popups.push({ x: pl.x, y: pl.y - 36, text: 'BACK UP!', color: '#10b981', life: 1.1 });
            }
          }
        }
        if (!reviving) pl.reviveProgress = Math.max(0, pl.reviveProgress - dt * 0.4);
        continue;
      }

      // PANIC ATTACK STATE
      if (pl.panicState === 'run') {
        const dx = st.lamp.x - pl.x;
        const dy = st.lamp.y - pl.y;
        const dist = Math.hypot(dx, dy) || 1;
        pl.aim = Math.atan2(dy, dx);
        pl.vx = (dx / dist) * 320;
        pl.vy = (dy / dist) * 320;
        pl.x += pl.vx * dt;
        pl.y += pl.vy * dt;
        pl.walkPhase += 320 * dt * 0.05;
        collideObstacles(pl, 16, obstacles);
        maxDread = 1;
        if (dist < 42) {
          pl.panicState = 'cling';
          pl.panicTimer = 3.6;
          pl.vx = 0; pl.vy = 0;
          emitSoundRipple(st, pl.x, pl.y, 185);
          st.popups.push({ x: pl.x, y: pl.y - 42, text: 'CLINGING TO THE LIGHT!!', color: '#ef4444', life: 1.4 });
        }
        continue;
      } else if (pl.panicState === 'cling') {
        pl.panicTimer -= dt;
        const angle = (pl.id * 1.57) + Math.sin(st.time * 12) * 0.05;
        pl.x += (st.lamp.x + Math.cos(angle) * 28 - pl.x) * Math.min(1, dt * 12);
        pl.y += (st.lamp.y + Math.sin(angle) * 28 - pl.y) * Math.min(1, dt * 12);
        pl.vx = 0; pl.vy = 0;
        maxDread = Math.max(maxDread, 0.55);
        if (pl.panicTimer <= 0) {
          pl.panicState = 'none';
          pl.dread = 0;
        }
        continue;
      }

      // Silent Creep with LT (prevents waking Sleeping Behemoths!)
      pl.creeping = (pad.lt || 0) > 0.35;
      let moveSpd = pl.holdingLamp ? (clingers > 0 ? 72 : 142) : (pl.haste ? 248 : 212);
      if (pl.creeping) moveSpd *= 0.54;
      if (pl.chargeTime > 0.1) moveSpd *= 0.62;
      if (pl.hp <= 2) moveSpd *= 0.88;

      pl.vx = pad.lx * moveSpd;
      pl.vy = pad.ly * moveSpd;
      pl.x += pl.vx * dt;
      pl.y += pl.vy * dt;
      collideObstacles(pl, 16, obstacles);

      const moveSpdMag = Math.hypot(pl.vx, pl.vy);
      if (moveSpdMag > 14) {
        pl.aim = Math.atan2(pl.vy, pl.vx);
        pl.walkPhase += moveSpdMag * dt * 0.045;
        // Loud footsteps emit visible ink sound-ripples unless creeping silently with LT!
        if (!pl.creeping && moveSpdMag > 110) {
          pl.stepRippleTimer -= dt;
          if (pl.stepRippleTimer <= 0) {
            pl.stepRippleTimer = 0.52;
            emitSoundRipple(st, pl.x, pl.y, 125);
          }
        }
      }

      // Darkness Dread Check
      const safeInLight = pl.holdingLamp || isPointInLampLight(pl.x, pl.y, st.lamp.x, st.lamp.y, lampRadius, obstacles);
      if (!safeInLight && st.lamp.surgeBlackout <= 0) {
        pl.dread = Math.min(1.05, pl.dread + dt * 0.72);
        maxDread = Math.max(maxDread, pl.dread);
        if (pl.dread >= 1.0) {
          triggerDarkSpiritPanic(st, pl, api);
          continue;
        }
      } else {
        pl.dread = Math.max(0, pl.dread - dt * 1.4);
      }

      // Private Dual-Monitor Hallucinations when wounded or full of dread!
      const paranoia = Math.max(pl.dread, (pl.maxHp - pl.hp) / pl.maxHp);
      if (paranoia > 0.34) {
        pl.hallucinationCd -= dt * (1 + paranoia);
        if (pl.hallucinationCd <= 0 && st.hallucinations.length < 8) {
          pl.hallucinationCd = 4.2 + Math.random() * 3.5;
          const ang = Math.random() * Math.PI * 2;
          const dist = 70 + Math.random() * 140;
          const kinds = ['hands', 'fakeClue', 'glimpse'];
          const kind = kinds[Math.floor(Math.random() * kinds.length)];
          st.hallucinations.push({
            owner: i,
            kind,
            x: Math.max(80, Math.min(WORLD_W - 80, pl.x + Math.cos(ang) * dist)),
            y: Math.max(80, Math.min(WORLD_H - 80, pl.y + Math.sin(ang) * dist)),
            life: kind === 'glimpse' ? 1.0 : 5.5,
          });
          horrorAudio.playSfx('whisper');
        }
      }

      // EMERGENCY LAMP PASS (B while holding the Lamp -> heave-slide it with sparks!)
      if (pl.holdingLamp && api.justPressed(i, 'b')) {
        pl.holdingLamp = false;
        st.lamp.holder = -1;
        st.lamp.x = pl.x + Math.cos(pl.aim) * 20;
        st.lamp.y = pl.y + Math.sin(pl.aim) * 20;
        st.lamp.vx = Math.cos(pl.aim) * 470;
        st.lamp.vy = Math.sin(pl.aim) * 470;
        horrorAudio.playSfx('lampSlide');
        emitSoundRipple(st, st.lamp.x, st.lamp.y, 195);
        api.rumble(i, 95, 0.4, 0.45);
        st.popups.push({ x: pl.x, y: pl.y - 36, text: 'LAMP PASS!', color: '#fbbf24', life: 0.9 });
      }

      // A BUTTON: Pick up / Set down Magic Lamp OR interact!
      if (api.justPressed(i, 'a')) {
        if (pl.holdingLamp) {
          pl.holdingLamp = false;
          st.lamp.holder = -1;
          st.lamp.x = pl.x + Math.cos(pl.aim) * 20;
          st.lamp.y = pl.y + Math.sin(pl.aim) * 20;
          horrorAudio.playSfx('lampDrop');
          if (!pl.creeping) emitSoundRipple(st, st.lamp.x, st.lamp.y, 150);
        } else {
          const didInteract = tryWorldInteract(st, pl, reg, api);
          if (!didInteract && st.lamp.holder === -1 && Math.hypot(pl.x - st.lamp.x, pl.y - st.lamp.y) < 58) {
            pl.holdingLamp = true;
            pl.chargeTime = 0;
            st.lamp.holder = i;
            st.lamp.vx = 0; st.lamp.vy = 0;
            horrorAudio.playSfx('lampPickup');
            api.rumble(i, 60, 0.25, 0.2);
          }
        }
      }

      // COMBAT: SWING (Tap X) & CHARGE CLEAVE (Hold X or RT) — Disabled while carrying the heavy Lamp!
      if (!pl.holdingLamp) {
        const holdingAtk = pad.x || pad.rt > 0.35;
        if (holdingAtk && pl.attackCd <= 0) {
          pl.chargeTime += dt;
          if (pl.chargeTime >= 0.72 && !pl.chargeReadyPlayed) {
            pl.chargeReadyPlayed = true;
            horrorAudio.playSfx('chargeReady');
            api.rumble(i, 75, 0.3, 0.35);
          }
        } else if (pl.chargeTime > 0) {
          const isCharged = pl.chargeTime >= 0.72;
          performMeleeAttack(st, pl, isCharged, api);
          pl.chargeTime = 0;
          pl.chargeReadyPlayed = false;
        }
      } else {
        pl.chargeTime = 0;
        pl.chargeReadyPlayed = false;
      }
    }

    // Update Private Hallucinations (Fake Clues dissolve into crimson moths when approached!)
    for (let i = st.hallucinations.length - 1; i >= 0; i--) {
      const hal = st.hallucinations[i];
      hal.life -= dt;
      const ownerPl = st.players[hal.owner];
      if (hal.kind === 'fakeClue' && ownerPl && Math.hypot(ownerPl.x - hal.x, ownerPl.y - hal.y) < 54) {
        spawnInkBurst(st, hal.x, hal.y, '#ef4444', 12);
        horrorAudio.playSfx('whisper');
        st.popups.push({ x: hal.x, y: hal.y - 24, text: 'IT WASN’T REAL...', color: '#ef4444', life: 1.1 });
        st.hallucinations.splice(i, 1);
        continue;
      }
      if (hal.life <= 0) st.hallucinations.splice(i, 1);
    }

    // Update Ink Sound Ripples (Wake Sleeping Behemoths!)
    for (let i = st.soundRipples.length - 1; i >= 0; i--) {
      const rp = st.soundRipples[i];
      rp.life -= dt;
      rp.r += (rp.maxR - rp.r) * Math.min(1, dt * 8);
      for (const e of st.enemies) {
        if (e.type === 'sleeper' && e.sleeping && Math.hypot(e.x - rp.x, e.y - rp.y) < rp.maxR) {
          wakeSleeper(st, e);
        }
      }
      if (rp.life <= 0) st.soundRipples.splice(i, 1);
    }

    // Update Shadow Horrors (Stalker, Brute, Wraith, Mimic, Watcher, Sleeper!)
    for (let i = st.enemies.length - 1; i >= 0; i--) {
      const e = st.enemies[i];
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.stun = Math.max(0, e.stun - dt);
      e.attackCd = Math.max(0, e.attackCd - dt);

      if (e.hp <= 0) {
        horrorAudio.playSfx('enemyDie');
        spawnInkBurst(st, e.x, e.y, '#111010', 14);
        spawnInkBurst(st, e.x, e.y, '#ef4444', 6);
        st.enemies.splice(i, 1);
        continue;
      }

      if (e.stun > 0) {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vx *= Math.pow(0.05, dt);
        e.vy *= Math.pow(0.05, dt);
        collideObstacles(e, e.r, obstacles);
        continue;
      }

      // 1. SLEEPING BEHEMOTH: stays curled unless bumped or woken by sound ripple!
      if (e.type === 'sleeper' && e.sleeping) {
        for (const pl of st.players) {
          if (!pl.knockedOut && Math.hypot(pl.x - e.x, pl.y - e.y) < e.r + 22) {
            wakeSleeper(st, e);
            break;
          }
        }
        continue;
      }

      // 2. INK DOPPELGANGER (MIMIC): Disguised as teammate until approached!
      if (e.type === 'mimic' && !e.mimicRevealed) {
        // Slowly drifts near edge of light like a lost teammate
        e.aim += Math.sin(st.time + e.id) * dt * 0.4;
        for (const pl of st.players) {
          if (!pl.knockedOut && Math.hypot(pl.x - e.x, pl.y - e.y) < 92) {
            revealMimic(st, e, api);
            break;
          }
        }
        continue;
      }

      // 3. THE WATCHER: Freezes like a statue whenever ANY player faces it inside the light!
      if (e.type === 'watcher') {
        const inLight = isPointInLampLight(e.x, e.y, st.lamp.x, st.lamp.y, lampRadius, obstacles);
        let watched = false;
        if (inLight) {
          for (const pl of st.players) {
            if (pl.knockedOut) continue;
            const d = Math.hypot(e.x - pl.x, e.y - pl.y);
            if (d < 440) {
              const angTo = Math.atan2(e.y - pl.y, e.x - pl.x);
              let diff = angTo - pl.aim;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              if (Math.abs(diff) < 0.78) {
                watched = true;
                break;
              }
            }
          }
        }
        e.frozen = watched;
        if (e.frozen) {
          e.vx = 0; e.vy = 0;
          continue;
        }
      }

      // Aggro nearest standing player
      let target = null;
      let bestD = 500;
      for (const pl of st.players) {
        if (pl.knockedOut) continue;
        const d = Math.hypot(pl.x - e.x, pl.y - e.y);
        if (d < bestD) { bestD = d; target = pl; }
      }

      if (target) {
        const dx = target.x - e.x;
        const dy = target.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        const lampDist = Math.hypot(e.x - st.lamp.x, e.y - st.lamp.y);
        const lightSlow = lampDist < lampRadius * 0.65 ? 0.8 : 1.0;
        e.vx = (dx / d) * e.speed * lightSlow;
        e.vy = (dy / d) * e.speed * lightSlow;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.type !== 'wraith') collideObstacles(e, e.r, obstacles);

        if (d < e.r + 18 && e.attackCd <= 0 && target.invuln <= 0) {
          e.attackCd = (e.type === 'brute' || e.type === 'sleeper') ? 1.35 : 1.0;
          damagePlayer(st, target, (e.type === 'brute' || e.type === 'sleeper') ? 2 : 1, api);
        }
      }
    }

    if (st.players.length > 0 && st.players.every((p) => p.knockedOut)) {
      st.phase = 'wipe';
      st.wipeTimer = 2.6;
      horrorAudio.playScare(0);
      return;
    }

    for (let i = st.slashes.length - 1; i >= 0; i--) {
      st.slashes[i].life -= dt;
      if (st.slashes[i].life <= 0) st.slashes.splice(i, 1);
    }
    for (let i = st.particles.length - 1; i >= 0; i--) {
      const pt = st.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) st.particles.splice(i, 1);
    }
    for (let i = st.popups.length - 1; i >= 0; i--) {
      st.popups[i].y -= 32 * dt;
      st.popups[i].life -= dt;
      if (st.popups[i].life <= 0) st.popups.splice(i, 1);
    }

    horrorAudio.updateMix(st.regionIdx, maxDread, maxWound, dt);
  },

  render(ctx, w, h, st, viewPlayer, isDual) {
    const boilFrame = Math.floor(st.time * 6);

    if (st.phase === 'lobby') {
      renderLobby(ctx, w, h, st, boilFrame);
      return;
    }
    if (st.phase === 'epilogue') {
      renderEpilogue(ctx, w, h, st, boilFrame);
      return;
    }

    const reg = REGIONS[st.regionIdx];
    const obstacles = reg.obstacles;
    const clingers = st.players.filter((p) => p.panicState === 'cling').length;
    const lampRadius = getEffectiveLampRadius(st, clingers);

    const crew = crewOf(st, viewPlayer);
    let camX, camY, zoom;
    if (viewPlayer !== 'single' && crew.length === 1) {
      const me = crew[0];
      camX = me.x;
      camY = me.y;
      zoom = Math.min(w, h) / 620;
    } else {
      // Shared screen: keep everyone who is watching it in the picture, however far apart they are
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of viewPlayer === 'single' ? [...crew, st.lamp] : crew) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
      camX = (minX + maxX) / 2;
      camY = (minY + maxY) / 2;
      const spanX = Math.max(660, (maxX - minX) + 340);
      const spanY = Math.max(480, (maxY - minY) + 280);
      zoom = Math.min(viewPlayer === 'single' ? 1.18 : Math.min(w, h) / 620, w / spanX, h / spanY);
    }

    const sx = (Math.random() - 0.5) * st.shake;
    const sy = (Math.random() - 0.5) * st.shake;

    ctx.fillStyle = '#050506';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2 + sx, h / 2 + sy);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    // 1. RAYCASTED MAGIC LAMP LIGHT CLIPPED HAND-DRAWN INK WORLD
    const lightPoly = computeLightPolygon(st.lamp.x, st.lamp.y, lampRadius, obstacles, 96);

    ctx.save();
    ctx.beginPath();
    lightPoly.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.closePath();
    ctx.clip();

    const tileCanvas = getInkGround(reg.kind);
    const pat = ctx.createPattern(tileCanvas, 'repeat');
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    ctx.strokeStyle = '#0d0c0c';
    ctx.lineWidth = 10;
    ctx.strokeRect(42, 42, WORLD_W - 84, WORLD_H - 84);

    // Ink Sound Ripples (visible on parchment floor!)
    for (const rp of st.soundRipples) {
      ctx.strokeStyle = `rgba(18, 16, 15, ${Math.max(0, rp.life * 0.9)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    if (reg.cluePos && !st.clueFoundHere) drawClueObject(ctx, reg.cluePos.x, reg.cluePos.y, st.time);
    if (reg.shrinePos && !st.shrineDoneHere) drawMoralShrine(ctx, reg.shrinePos.x, reg.shrinePos.y, st.time);
    if (reg.waystone) drawSaveWaystone(ctx, reg.waystone.x, reg.waystone.y, st.time, st.clueFoundHere);
    if (reg.gates) {
      reg.gates.forEach((gPos, gi) => {
        drawCourtyardGate(ctx, gPos.x, gPos.y, gPos.dir, st.puzzle.gateAssignments[gi].sigil, st.time);
      });
    }

    for (const b of obstacles) drawInkObstacle(ctx, b, boilFrame);

    if (st.mothGuideTimer > 0 && reg.cluePos && !st.clueFoundHere) {
      for (let m = 0; m < 6; m++) {
        const t = ((st.time * 0.45 + m * 0.16) % 1);
        const mx = st.lamp.x + (reg.cluePos.x - st.lamp.x) * t + Math.sin(st.time * 8 + m) * 14;
        const my = st.lamp.y + (reg.cluePos.y - st.lamp.y) * t + Math.cos(st.time * 7 + m) * 14;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.arc(mx, my, 4, 0, Math.PI * 2); ctx.fill();
      }
    }

    const lightGrad = ctx.createRadialGradient(st.lamp.x, st.lamp.y, 20, st.lamp.x, st.lamp.y, lampRadius);
    lightGrad.addColorStop(0, 'rgba(255, 224, 130, 0.24)');
    lightGrad.addColorStop(0.55, 'rgba(245, 158, 11, 0.08)');
    lightGrad.addColorStop(0.84, 'rgba(8, 7, 7, 0.58)');
    lightGrad.addColorStop(1, 'rgba(5, 5, 6, 0.98)');
    ctx.fillStyle = lightGrad;
    ctx.fillRect(st.lamp.x - lampRadius - 10, st.lamp.y - lampRadius - 10, lampRadius * 2 + 20, lampRadius * 2 + 20);

    ctx.restore(); // end light clip

    // 2. ENTITIES, PRIVATE HALLUCINATIONS & DARKNESS EYES
    for (const de of st.darkEyes) {
      const d = Math.hypot(de.x - st.lamp.x, de.y - st.lamp.y);
      if (d > lampRadius * 0.92 && d < lampRadius + 240) {
        if (Math.sin(st.time * 2.5 + de.phase) > -0.82) {
          const alpha = Math.max(0, 1 - (d - lampRadius * 0.92) / 240) * 0.85;
          ctx.fillStyle = `rgba(239, 68, 68, ${alpha})`;
          ctx.beginPath();
          ctx.arc(de.x - 5, de.y, 2.3, 0, Math.PI * 2);
          ctx.arc(de.x + 5, de.y, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // PRIVATE DUAL-MONITOR HALLUCINATIONS (ONLY rendered on that specific player's monitor!)
    for (const hal of st.hallucinations) {
      if (crew.some((p) => p.id === hal.owner)) {
        drawHallucination(ctx, hal, st.time);
      }
    }

    if (st.lamp.holder === -1) {
      const fScale = st.lamp.dimTimer > 0 ? 0.78 : clingers > 0 ? 0.84 : 1;
      drawMagicLamp(ctx, st.lamp.x, st.lamp.y, st.time, false, fScale);
    }

    for (const e of st.enemies) {
      const inLight = isPointInLampLight(e.x, e.y, st.lamp.x, st.lamp.y, lampRadius, obstacles);
      drawInkEnemy(ctx, e, st.time, inLight);
    }

    for (const pl of st.players) {
      const inLight = pl.holdingLamp || isPointInLampLight(pl.x, pl.y, st.lamp.x, st.lamp.y, lampRadius, obstacles);
      ctx.save();
      if (!inLight) ctx.globalAlpha = 0.42;
      drawInkPlayer(ctx, pl, st.time, boilFrame);
      ctx.restore();
    }

    for (const sl of st.slashes) {
      ctx.save();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.globalAlpha = Math.max(0, sl.life * 2.4);
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(sl.x - 24 + k * 7, sl.y - 24);
        ctx.lineTo(sl.x + 24 + k * 7, sl.y + 24);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const pt of st.particles) {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = Math.max(0, pt.life * 2.5);
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.font = '900 14px monospace';
    ctx.textAlign = 'center';
    for (const pp of st.popups) {
      ctx.globalAlpha = Math.min(1, pp.life * 1.6);
      ctx.strokeStyle = '#050506';
      ctx.lineWidth = 4;
      ctx.strokeText(pp.text, pp.x, pp.y);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x, pp.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore(); // end world transform

    // 3. DIEGETIC HIDDEN-HEALTH WOUND & DREAD VIGNETTE
    const dreadIntensity = Math.max(0, ...crew.map((p) => Math.max(p.dread, p.panicState !== 'none' ? 0.9 : 0)));
    const woundIntensity = Math.max(0, ...crew.map((p) => (p.maxHp - p.hp) / p.maxHp));
    const hurtFlash = Math.max(0, ...crew.map((p) => p.hurtFlash));

    if (dreadIntensity > 0.1 || woundIntensity > 0.25 || hurtFlash > 0) {
      const pulse = Math.abs(Math.sin(st.time * (5 + dreadIntensity * 12)));
      const alpha = Math.min(0.75, dreadIntensity * 0.45 + woundIntensity * 0.34 * (0.6 + pulse * 0.4) + hurtFlash * 0.5);
      const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.24, w / 2, h / 2, Math.max(w, h) * 0.68);
      vig.addColorStop(0, 'rgba(185, 28, 28, 0)');
      vig.addColorStop(1, `rgba(185, 28, 28, ${alpha})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    drawInkHud(ctx, w, h, st, reg, viewPlayer, isDual, crew);

    if (st.regionBanner > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, st.regionBanner * 0.8);
      ctx.fillStyle = 'rgba(5, 5, 6, 0.82)';
      ctx.fillRect(0, h * 0.36, w, 118);
      ctx.strokeStyle = '#f5f0e6';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, h * 0.36); ctx.lineTo(w, h * 0.36); ctx.moveTo(0, h * 0.36 + 118); ctx.lineTo(w, h * 0.36 + 118); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f5f0e6';
      ctx.font = '900 34px Georgia, serif';
      ctx.fillText(reg.name, w / 2, h * 0.36 + 52);
      ctx.fillStyle = '#f59e0b';
      ctx.font = '700 14px monospace';
      ctx.fillText(reg.subtitle, w / 2, h * 0.36 + 88);
      ctx.restore();
    }

    if (st.gateWrongTimer > 0) {
      ctx.fillStyle = 'rgba(127, 29, 29, 0.9)';
      ctx.fillRect(w / 2 - 220, 74, 440, 40);
      ctx.fillStyle = '#fef2f2';
      ctx.font = '900 15px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(st.gateWrongMsg, w / 2, 99);
    }

    if (st.phase === 'clueModal' && st.activeClue) {
      renderClueModal(ctx, w, h, st.activeClue, boilFrame);
    } else if (st.phase === 'moralVote' && st.activeDilemma) {
      renderMoralVote(ctx, w, h, st, crew, boilFrame);
    } else if (st.phase === 'moralReveal' && st.activeDilemma) {
      renderMoralReveal(ctx, w, h, st, boilFrame);
    } else if (st.phase === 'wipe') {
      ctx.fillStyle = `rgba(12, 4, 4, ${Math.min(0.92, (2.6 - st.wipeTimer) * 0.6)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ef4444';
      ctx.font = '900 40px Georgia, serif';
      ctx.fillText('THE DARKNESS CLAIMS YOU...', w / 2, h / 2 - 12);
      ctx.fillStyle = '#d6d3d1';
      ctx.font = '700 16px monospace';
      ctx.fillText('Returning to the Last Save Waystone...', w / 2, h / 2 + 34);
    } else if (st.phase === 'dawn') {
      ctx.fillStyle = `rgba(254, 240, 138, ${st.dawnProgress})`;
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#1c1917';
      ctx.font = '900 44px Georgia, serif';
      ctx.fillText('INTO THE DAWN...', w / 2, h / 2);
    }

    drawXboxHintBar(ctx, w, h, [
      { btn: 'LT', label: 'Silent Creep' },
      { btn: 'A', label: 'Lamp / Interact' },
      { btn: 'B', label: 'Lamp Pass' },
      { btn: 'X', label: 'Swing · Hold: Charge' },
      { btn: '☰', label: 'Pause' },
    ], 'rgba(5, 5, 6, 0.92)');
  },
};

// ============================================================================
// GAMEPLAY HELPER FUNCTIONS
// ============================================================================

function emitSoundRipple(st, x, y, maxR) {
  st.soundRipples.push({ x, y, r: 8, maxR, life: 0.65 });
}

function wakeSleeper(st, e) {
  if (!e.sleeping) return;
  e.sleeping = false;
  st.shake = Math.max(st.shake, 10);
  horrorAudio.playSfx('sleeperWake');
  st.popups.push({ x: e.x, y: e.y - 36, text: 'AWAKENED!!', color: '#ef4444', life: 1.3 });
}

function revealMimic(st, e, api) {
  if (e.mimicRevealed) return;
  e.mimicRevealed = true;
  st.shake = Math.max(st.shake, 11);
  const pan = Math.max(-1, Math.min(1, (e.x - st.lamp.x) / 360));
  horrorAudio.playScare(pan);
  api.rumble(0, 180, 0.6, 0.7);
  api.rumble(1, 180, 0.6, 0.7);
  spawnInkBurst(st, e.x, e.y, '#ef4444', 12);
  st.popups.push({ x: e.x, y: e.y - 40, text: 'DOPPELGANGER!!', color: '#ef4444', life: 1.4 });
}

function getEffectiveLampRadius(st, clingers) {
  if (st.lamp.surgeBlackout > 0) return 85;
  let r = st.lamp.holder === -1 ? st.lamp.baseRadius : 255;
  if (st.lamp.dimTimer > 0) r *= 0.78;
  if (clingers > 0) r *= Math.max(0.72, 1 - clingers * 0.12);
  return r + Math.sin(st.time * 7) * 5;
}

function triggerDarkSpiritPanic(st, pl, api) {
  if (pl.martyrHalo) {
    pl.dread = 0.25;
    return;
  }
  if (pl.panicWard) {
    pl.panicWard = false;
    pl.dread = 0;
    pl.invuln = 2.0;
    horrorAudio.playSfx('revive');
    st.popups.push({ x: pl.x, y: pl.y - 38, text: 'WARD BLOCKED PANIC!', color: '#a855f7', life: 1.2 });
    return;
  }

  pl.dread = 0;
  pl.chargeTime = 0;
  pl.panicCount++;
  pl.panicState = 'run';
  st.shake = 14;
  st.slashes.push({ x: pl.x, y: pl.y, life: 0.45 });
  spawnInkBurst(st, pl.x, pl.y, '#ef4444', 12);

  const pan = Math.max(-1, Math.min(1, (pl.x - st.lamp.x) / 360));
  horrorAudio.playScare(pan);
  api.rumble(pl.id, 300, 0.85, 0.95);
  st.popups.push({ x: pl.x, y: pl.y - 38, text: 'PANIC ATTACK!!', color: '#ef4444', life: 1.4 });
}

function performMeleeAttack(st, pl, charged, api) {
  pl.attackCharged = charged;
  pl.attackDur = charged ? 0.3 : 0.2;
  pl.attackTimer = pl.attackDur;
  pl.attackCd = charged ? 0.45 : 0.28;

  horrorAudio.playSfx(charged ? 'chargeSlash' : 'swing');
  emitSoundRipple(st, pl.x, pl.y, charged ? 235 : 165);
  if (charged) {
    st.shake = Math.max(st.shake, 9);
    api.rumble(pl.id, 160, 0.65, 0.75);
  }

  const reach = charged ? 76 : 54;
  const cone = charged ? 1.4 : 0.95;
  const dmg = charged ? 3 : 1;

  for (const e of st.enemies) {
    const dx = e.x - pl.x;
    const dy = e.y - pl.y;
    const dist = Math.hypot(dx, dy);
    if (dist > reach + e.r) continue;
    let diff = Math.atan2(dy, dx) - pl.aim;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > cone) continue;

    if (e.type === 'mimic' && !e.mimicRevealed) {
      revealMimic(st, e, api);
    }

    const stealthAmbush = e.type === 'sleeper' && e.sleeping && charged;
    if (e.type === 'sleeper' && e.sleeping) {
      e.sleeping = false;
    }

    if (e.armored && !charged) {
      horrorAudio.playSfx('lampDrop');
      st.popups.push({ x: e.x, y: e.y - 30, text: 'HOLD X TO BREAK!', color: '#f59e0b', life: 0.9 });
      e.vx = (dx / (dist || 1)) * 90;
      e.vy = (dy / (dist || 1)) * 90;
      e.stun = 0.25;
      continue;
    }

    if (e.armored && charged) {
      e.armored = false;
      pl.guardianFeats++;
      st.popups.push({ x: e.x, y: e.y - 34, text: stealthAmbush ? 'STEALTH SHATTER!' : 'ARMOR SHATTERED!', color: '#ef4444', life: 1.1 });
    }

    e.hp -= stealthAmbush ? dmg + 2 : dmg;
    e.hitFlash = 0.22;
    e.stun = charged ? 1.65 : 0.35;
    e.vx = (dx / (dist || 1)) * (charged ? 320 : 180);
    e.vy = (dy / (dist || 1)) * (charged ? 320 : 180);
    horrorAudio.playSfx('enemyHit');
    spawnInkBurst(st, e.x, e.y, charged ? '#ef4444' : '#f5f0e6', charged ? 14 : 7);
  }
}

function damagePlayer(st, pl, dmg, api) {
  pl.hp = Math.max(0, pl.hp - dmg);
  pl.outOfCombatTimer = 0;
  pl.healAccum = 0;
  pl.hurtFlash = 0.45;
  pl.invuln = 0.95;
  st.shake = Math.max(st.shake, 9);
  spawnInkBurst(st, pl.x, pl.y, '#ef4444', 10);

  if (pl.hp <= 0) {
    pl.knockedOut = true;
    pl.chargeTime = 0;
    pl.panicState = 'none';
    if (pl.holdingLamp) {
      pl.holdingLamp = false;
      st.lamp.holder = -1;
    }
    horrorAudio.playSfx('knockout');
    api.rumble(pl.id, 340, 0.9, 0.95);
    st.popups.push({ x: pl.x, y: pl.y - 36, text: `P${pl.id + 1} KNOCKED OUT!`, color: '#ef4444', life: 1.5 });
  } else {
    horrorAudio.playSfx('playerHurt');
    api.rumble(pl.id, 150, 0.65, 0.6);
  }
}

function tryWorldInteract(st, pl, reg, api) {
  if (reg.cluePos && !st.clueFoundHere && Math.hypot(pl.x - reg.cluePos.x, pl.y - reg.cluePos.y) < 62) {
    const clue = st.puzzle.clues[reg.idx];
    st.clueFoundHere = true;
    st.foundClues.push(clue);
    st.activeClue = clue;
    st.phase = 'clueModal';
    horrorAudio.playSfx('clue');
    saveCheckpoint(st);
    return true;
  }

  if (reg.shrinePos && !st.shrineDoneHere && Math.hypot(pl.x - reg.shrinePos.x, pl.y - reg.shrinePos.y) < 68) {
    const dil = MORAL_DILEMMAS[reg.idx];
    st.shrineDoneHere = true;
    st.completedDilemmas.push(reg.idx);
    st.activeDilemma = dil;
    st.moralVotes = Array(st.playerCount).fill(null);
    st.moralOverrideBy = -1;
    st.phase = 'moralVote';
    horrorAudio.tollBell(0.35);
    return true;
  }

  if (reg.waystone && Math.hypot(pl.x - reg.waystone.x, pl.y - reg.waystone.y) < 68) {
    horrorAudio.tollBell(0.45);
    loadRegion(st, st.regionIdx + 1, true);
    return true;
  }

  if (reg.gates) {
    for (let gi = 0; gi < reg.gates.length; gi++) {
      const gp = reg.gates[gi];
      if (Math.hypot(pl.x - gp.x, pl.y - gp.y) < 76) {
        const assign = st.puzzle.gateAssignments[gi];
        if (assign.isTrue) {
          st.phase = 'dawn';
          st.dawnProgress = 0;
          horrorAudio.playSfx('dawn');
          api.rumble(0, 260, 0.5, 0.6);
          api.rumble(1, 260, 0.5, 0.6);
        } else {
          pl.triggeredFalseGate = true;
          st.gateWrongMsg = `${gp.dir} (${assign.sigil.name}) IS FALSE! SHADOWS SURGE!`;
          st.gateWrongTimer = 2.8;
          horrorAudio.playScare(0);
          st.shake = 14;
          st.enemies.push(makeEnemy(90 + st.enemies.length, gp.x, gp.y + 40, 'stalker', st.playerCount));
          st.enemies.push(makeEnemy(91 + st.enemies.length, gp.x - 40, gp.y, 'wraith', st.playerCount));
        }
        return true;
      }
    }
  }
  return false;
}

function applyMoralConsequences(st) {
  const dil = st.activeDilemma;
  const votes = st.moralVotes;
  const hijacker = st.moralOverrideBy;

  votes.forEach((v, i) => {
    const opt = v === 'A' ? dil.optA : dil.optB;
    st.players[i].moralScore += opt.moral;
    st.players[i].choices.push({
      dilemmaId: dil.id, title: dil.title, choice: v, label: opt.label, color: opt.color, hijacked: hijacker === i,
    });
  });
  st.moralLog.push({ title: dil.title, votes: [...votes], hijacker, optA: dil.optA, optB: dil.optB });

  // If someone used their 1-Time OVERRIDE SEAL, their vote forces the group outcome!
  const effectiveVotes = hijacker >= 0 ? Array(st.playerCount).fill(votes[hijacker]) : votes;
  const countA = effectiveVotes.filter((v) => v === 'A').length;
  const countB = effectiveVotes.filter((v) => v === 'B').length;
  const prefix = hijacker >= 0 ? `⚡ P${hijacker + 1} HIJACKED THE VOTE! ` : '';

  if (dil.id === 'keeper') {
    if (countB === st.playerCount) {
      st.moralOutcomeText = `${prefix}THE SPIRIT RAGES — SHADOWS SWARM!`;
      st.enemies.push(makeEnemy(80, st.lamp.x + 170, st.lamp.y, 'stalker', st.playerCount));
      st.enemies.push(makeEnemy(81, st.lamp.x - 170, st.lamp.y, 'wraith', st.playerCount));
    } else {
      votes.forEach((v, i) => { if (v === 'B') st.players[i].panicWard = true; });
      if (countA >= countB) {
        st.mothGuideTimer = 24;
        st.lamp.dimTimer = 18;
        st.moralOutcomeText = `${prefix}GOLDEN MOTHS GUIDE YOU TO THE CLUE (LAMP DIMMED)`;
      } else {
        st.moralOutcomeText = `${prefix}THOSE WHO STOLE GAINED A 1-HIT PANIC WARD...`;
      }
    }
  } else if (dil.id === 'mirror') {
    if (countB > 0) {
      votes.forEach((v, i) => { if (v === 'B') st.players[i].haste = true; });
      st.lamp.surgeBlackout = 3.0;
      st.moralOutcomeText = `${prefix}HASTE GRANTED — 3s BLACKOUT SURGE FOR ALL!`;
    } else {
      st.players.forEach((p) => { p.hp = p.maxHp; });
      st.moralOutcomeText = `${prefix}THE MIRROR SHATTERS — EVERYONE STANDS UNITED!`;
    }
  } else if (dil.id === 'chain') {
    if (countA === 0) {
      st.moralOutcomeText = `${prefix}NOBODY STEPPED UP — SHADOWS AMBUSH THE PARTY!`;
      st.enemies.push(makeEnemy(82, st.lamp.x + 140, st.lamp.y - 80, 'brute', st.playerCount));
      st.enemies.push(makeEnemy(83, st.lamp.x - 140, st.lamp.y + 80, 'stalker', st.playerCount));
    } else {
      votes.forEach((v, i) => { if (v === 'A') st.players[i].martyrHalo = true; });
      st.moralOutcomeText = `${prefix}VOLUNTEERS EARN AN EMERALD MARTYR HALO!`;
    }
  }
}

function spawnInkBurst(st, x, y, color, count) {
  for (let k = 0; k < count; k++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 50 + Math.random() * 170;
    st.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color, size: 3 + Math.random() * 4, life: 0.4 });
  }
}

// ============================================================================
// HAND-DRAWN INK OBJECT & UI RENDERERS
// ============================================================================

function drawClueObject(ctx, x, y, time) {
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 4) * 3);
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 38);
  g.addColorStop(0, 'rgba(168, 85, 247, 0.72)');
  g.addColorStop(1, 'rgba(168, 85, 247, 0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 38, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#f5f0e6';
  ctx.strokeStyle = '#6b21a8';
  ctx.lineWidth = 2.5;
  ctx.fillRect(-13, -16, 26, 32);
  ctx.strokeRect(-13, -16, 26, 32);
  ctx.fillStyle = '#7e22ce';
  ctx.fillRect(-8, -9, 16, 3);
  ctx.fillRect(-8, -2, 12, 3);
  ctx.fillRect(-8, 5, 15, 3);

  ctx.fillStyle = '#e9d5ff';
  ctx.font = '900 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CLUE [A]', 0, -24);
  ctx.restore();
}

function drawMoralShrine(ctx, x, y, time) {
  ctx.save();
  ctx.translate(x, y);
  const pulse = Math.sin(time * 3.5);
  const col = pulse >= 0 ? 'rgba(16, 185, 129, 0.55)' : 'rgba(239, 68, 68, 0.55)';
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
  g.addColorStop(0, col);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#18181b';
  ctx.strokeStyle = '#f5f0e6';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -24); ctx.lineTo(18, 0); ctx.lineTo(0, 24); ctx.lineTo(-18, 0);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = pulse >= 0 ? '#10b981' : '#ef4444';
  ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#f5f0e6';
  ctx.font = '900 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CROSSROAD [A]', 0, -32);
  ctx.restore();
}

function drawSaveWaystone(ctx, x, y, time, hasClue) {
  ctx.save();
  ctx.translate(x, y);
  const g = ctx.createRadialGradient(0, 0, 6, 0, 0, 52);
  g.addColorStop(0, 'rgba(245, 158, 11, 0.62)');
  g.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#292524';
  ctx.strokeStyle = '#f5f0e6';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-18, 22); ctx.lineTo(-14, -20); ctx.lineTo(0, -32); ctx.lineTo(14, -20); ctx.lineTo(18, 22);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, -4, 7, 0, Math.PI * 2); ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.font = '900 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(hasClue ? 'WAYSTONE · NEXT REGION [A]' : 'WAYSTONE [A] (CLUE STILL HERE!)', 0, -40);
  ctx.restore();
}

function drawCourtyardGate(ctx, x, y, dir, sigil, time) {
  ctx.save();
  ctx.translate(x, y);
  const g = ctx.createRadialGradient(0, 0, 6, 0, 0, 56);
  g.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
  g.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#18181b';
  ctx.strokeStyle = '#f5f0e6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -6, 26, Math.PI, Math.PI * 2);
  ctx.lineTo(26, 24); ctx.lineTo(-26, 24); ctx.closePath();
  ctx.fill(); ctx.stroke();

  ctx.font = '24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sigil.glyph, 0, 2);

  ctx.fillStyle = '#bae6fd';
  ctx.font = '900 12px monospace';
  ctx.fillText(`${dir} · ${sigil.name} [A]`, 0, -42);
  ctx.restore();
}

function drawInkHud(ctx, w, h, st, reg, viewPlayer, isDual, crew) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 10, 12, 0.86)';
  ctx.strokeStyle = '#e7e1d4';
  ctx.lineWidth = 1.8;
  const boxH = 54 + st.foundClues.length * 20;
  ctx.beginPath();
  ctx.roundRect(14, 12, 310, boxH, 8);
  ctx.fill(); ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '900 14px Georgia, serif';
  ctx.fillText(reg.name, 26, 33);

  ctx.fillStyle = '#a8a29e';
  ctx.font = '700 11px monospace';
  ctx.fillText(`CLUES: ${st.foundClues.length}/3  ·  SAVE ACTIVE`, 26, 51);

  st.foundClues.forEach((c, idx) => {
    ctx.fillStyle = '#c084fc';
    ctx.font = '700 11px monospace';
    ctx.fillText(`• ${c.hintShort}`, 26, 72 + idx * 20);
  });

  // PRIVATE SECRET AGENDA CARD: always up on a screen of your own; on a shared screen, hold Y to peek
  if (crew.length > 1) {
    const peekers = crew.filter((p) => p.agenda && st.peeking.includes(p.id));
    if (peekers.length) peekers.forEach((p, i) => drawAgendaPeek(ctx, w, h, p, i, peekers.length));
    else if (st.phase === 'play') {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#f59e0b';
      ctx.font = '900 14px monospace';
      ctx.fillText('HOLD [Y]: READ YOUR SECRET AGENDA (OTHERS LOOK AWAY)', w - 18, h - 52);
    }
  } else if (crew[0]?.agenda) {
    const me = crew[0];
    const aw = 266;
    const ah = 82;
    const ax = w - aw - 14;
    const ay = h - ah - 46;
    ctx.fillStyle = 'rgba(10, 10, 12, 0.88)';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(ax, ay, aw, ah, 8); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.font = '900 10px monospace';
    ctx.fillText(`SECRET AGENDA (PRIVATE · SEAL: ${me.overrideLeft})`, ax + 10, ay + 18);
    ctx.fillStyle = '#f5f0e6';
    ctx.font = '900 13px Georgia, serif';
    ctx.fillText(me.agenda.name, ax + 10, ay + 36);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 10.5px "Segoe UI", sans-serif';
    wrapTextLeft(ctx, me.agenda.desc, ax + 10, ay + 53, aw - 20, 14);
  }
  ctx.restore();

  if (isDual && viewPlayer !== 'single') {
    drawScreenBadge(ctx, w, crew.length > 1 ? crew.map((p) => `P${p.id + 1}`).join(' + ') : `PLAYER ${viewPlayer + 1}`, '#f59e0b');
  }
}

function drawAgendaPeek(ctx, w, h, pl, i, n) {
  const gap = 16;
  const cw = Math.min(380, (w - 40 - gap * (n - 1)) / n);
  const ch = 150;
  const x = w / 2 + (i - (n - 1) / 2) * (cw + gap) - cw / 2;
  const y = h - ch - 52;
  ctx.fillStyle = 'rgba(10, 10, 12, 0.96)';
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 10); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f59e0b';
  ctx.font = '900 14px monospace';
  ctx.fillText(`P${pl.id + 1} SECRET AGENDA · SEAL: ${pl.overrideLeft}`, x + 16, y + 28);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '900 19px Georgia, serif';
  ctx.fillText(pl.agenda.name, x + 16, y + 58);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 15px "Segoe UI", sans-serif';
  wrapTextLeft(ctx, pl.agenda.desc, x + 16, y + 84, cw - 32, 20);
}

function renderClueModal(ctx, w, h, clue, boilFrame) {
  ctx.save();
  ctx.fillStyle = 'rgba(5, 5, 6, 0.78)';
  ctx.fillRect(0, 0, w, h);

  const mw = Math.min(620, w - 60);
  const mh = 240;
  sketchRect(ctx, w / 2 - mw / 2, h / 2 - mh / 2, mw, mh, boilFrame, '#111010', '#ede7da');

  ctx.textAlign = 'center';
  ctx.fillStyle = '#7e22ce';
  ctx.font = '900 13px monospace';
  ctx.fillText('CLUE UNCOVERED · ADDED TO JOURNAL', w / 2, h / 2 - 74);

  ctx.fillStyle = '#111010';
  ctx.font = '900 24px Georgia, serif';
  ctx.fillText(clue.title, w / 2, h / 2 - 38);

  ctx.font = 'italic 700 18px Georgia, serif';
  ctx.fillText(clue.text, w / 2, h / 2 + 12);

  ctx.fillStyle = '#57534e';
  ctx.font = '800 13px monospace';
  ctx.fillText('PRESS [A] TO CONTINUE', w / 2, h / 2 + 84);
  ctx.restore();
}

function renderMoralVote(ctx, w, h, st, crew, boilFrame) {
  const dil = st.activeDilemma;
  ctx.save();
  ctx.fillStyle = 'rgba(5, 5, 6, 0.9)';
  ctx.fillRect(0, 0, w, h);

  const mw = Math.min(760, w - 50);
  const mh = 445;
  const mx = w / 2 - mw / 2;
  const my = h / 2 - mh / 2;
  sketchRect(ctx, mx, my, mw, mh, boilFrame, '#f5f0e6', '#101012');

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f59e0b';
  ctx.font = '900 12px monospace';
  ctx.fillText('SECRET MORAL CROSSROAD — HIDDEN UNTIL ALL LOCK IN · [Y] HIJACK OVERRIDE SEAL', w / 2, my + 32);

  ctx.fillStyle = '#f5f0e6';
  ctx.font = '900 28px Georgia, serif';
  ctx.fillText(dil.title, w / 2, my + 70);

  ctx.fillStyle = '#d6d3d1';
  ctx.font = 'italic 15.5px Georgia, serif';
  ctx.fillText(dil.prompt, w / 2, my + 106);

  const cw = (mw - 72) / 2;
  const cy = my + 136;
  const ch = 152;
  const myVote = crew.length === 1 ? st.moralVotes[crew[0].id] : null; // stays hidden on a shared screen

  [
    { x: mx + 24, opt: dil.optA, btn: 'PRESS [X] / [LB]', chosen: myVote === 'A' },
    { x: mx + 48 + cw, opt: dil.optB, btn: 'PRESS [B] / [RB]', chosen: myVote === 'B' },
  ].forEach((card) => {
    ctx.fillStyle = card.chosen ? 'rgba(255,255,255,0.12)' : 'rgba(24,24,27,0.9)';
    ctx.strokeStyle = card.opt.color;
    ctx.lineWidth = card.chosen ? 4 : 2;
    ctx.beginPath(); ctx.roundRect(card.x, cy, cw, ch, 12); ctx.fill(); ctx.stroke();

    ctx.fillStyle = card.opt.color;
    ctx.font = '900 12px monospace';
    ctx.fillText(card.btn, card.x + cw / 2, cy + 28);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 20px Georgia, serif';
    ctx.fillText(card.opt.label, card.x + cw / 2, cy + 62);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 12.5px "Segoe UI", sans-serif';
    wrapText(ctx, card.opt.sub, card.x + cw / 2, cy + 96, cw - 28, 18);
  });

  // Override Seal tension banner (doesn't reveal WHO hijacked until the reveal!)
  if (st.moralOverrideBy >= 0) {
    ctx.fillStyle = '#facc15';
    ctx.font = '900 14px monospace';
    ctx.fillText('⚡ SOMEONE JUST SLAMMED AN OVERRIDE SEAL!! ⚡', w / 2, my + 322);
  } else {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 12px monospace';
    ctx.fillText('Press [Y] to burn your 1-Time OVERRIDE SEAL and hijack this Crossroad!', w / 2, my + 322);
  }

  const badgeY = my + 378;
  for (let i = 0; i < st.playerCount; i++) {
    const bx = w / 2 + (i - (st.playerCount - 1) / 2) * 140;
    const locked = st.moralVotes[i] !== null;
    ctx.fillStyle = locked ? '#f59e0b' : '#27272a';
    ctx.beginPath(); ctx.roundRect(bx - 56, badgeY - 18, 112, 36, 8); ctx.fill();
    ctx.fillStyle = locked ? '#09090b' : '#a1a1aa';
    ctx.font = '900 13px monospace';
    ctx.fillText(locked ? `P${i + 1} SEALED ✓` : `P${i + 1} CHOOSING`, bx, badgeY + 5);
  }

  ctx.restore();
}

function renderMoralReveal(ctx, w, h, st, boilFrame) {
  const dil = st.activeDilemma;
  ctx.save();
  ctx.fillStyle = 'rgba(5, 5, 6, 0.94)';
  ctx.fillRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f59e0b';
  ctx.font = '900 13px monospace';
  ctx.fillText('THE INK REVEALS EVERY HEART', w / 2, 72);

  ctx.fillStyle = '#f5f0e6';
  ctx.font = '900 34px Georgia, serif';
  ctx.fillText(dil.title, w / 2, 114);

  const cardW = 195;
  const totalW = st.playerCount * cardW + (st.playerCount - 1) * 18;
  const sx = (w - totalW) / 2;

  for (let i = 0; i < st.playerCount; i++) {
    const cx = sx + i * (cardW + 18);
    const cy = 160;
    const revealed = i < st.moralRevealIdx;
    const v = st.moralVotes[i];
    const opt = v === 'A' ? dil.optA : dil.optB;
    const isHijacker = st.moralOverrideBy === i;

    sketchRect(ctx, cx, cy, cardW, 224, boilFrame, revealed ? opt.color : '#52525b', revealed ? '#18181b' : '#09090b');

    ctx.fillStyle = '#f5f0e6';
    ctx.font = '900 22px monospace';
    ctx.fillText(`PLAYER ${i + 1}`, cx + cardW / 2, cy + 44);

    if (revealed) {
      ctx.fillStyle = opt.color;
      ctx.font = '900 16px Georgia, serif';
      wrapText(ctx, opt.label, cx + cardW / 2, cy + 108, cardW - 24, 22);
      if (isHijacker) {
        ctx.fillStyle = '#facc15';
        ctx.font = '900 12px monospace';
        ctx.fillText('⚡ HIJACKED VOTE!', cx + cardW / 2, cy + 190);
      }
    } else {
      ctx.fillStyle = '#52525b';
      ctx.font = '900 32px Georgia, serif';
      ctx.fillText('?', cx + cardW / 2, cy + 120);
    }
  }

  if (st.moralRevealIdx >= st.playerCount) {
    ctx.fillStyle = '#fde68a';
    ctx.font = '900 17px monospace';
    ctx.fillText(st.moralOutcomeText, w / 2, 434);

    ctx.fillStyle = '#f5f0e6';
    ctx.font = '800 15px monospace';
    ctx.fillText('PRESS [A] TO CONTINUE INTO THE DARK', w / 2, 482);
  }
  ctx.restore();
}

function renderLobby(ctx, w, h, st, boilFrame) {
  ctx.save();
  ctx.fillStyle = '#070708';
  ctx.fillRect(0, 0, w, h);

  const g = ctx.createRadialGradient(w / 2, h * 0.34, 10, w / 2, h * 0.34, 290);
  g.addColorStop(0, 'rgba(245, 158, 11, 0.32)');
  g.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  drawMagicLamp(ctx, w / 2, h * 0.21, st.time, false, 1.3);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '900 48px Georgia, serif';
  ctx.fillText('THE INK LANTERN', w / 2, h * 0.34);

  ctx.fillStyle = '#a8a29e';
  ctx.font = 'italic 16.5px Georgia, serif';
  ctx.fillText('Mimics · Watchers · Sleeping Beasts · Private Hallucinations · Secret Agendas', w / 2, h * 0.40);

  const boxW = 460;
  const boxY = h * 0.47;
  sketchRect(ctx, w / 2 - boxW / 2, boxY, boxW, 110, boilFrame, '#f5f0e6', '#111012');

  ctx.fillStyle = '#f59e0b';
  ctx.font = '900 12px monospace';
  ctx.fillText('SELECT PARTY SIZE  (LEFT / RIGHT ON STICK OR D-PAD)', w / 2, boxY + 28);

  [2, 3, 4].forEach((n, idx) => {
    const px = w / 2 + (idx - 1) * 126;
    const active = st.playerCount === n;
    ctx.fillStyle = active ? '#f59e0b' : '#27272a';
    ctx.beginPath(); ctx.roundRect(px - 48, boxY + 46, 96, 44, 8); ctx.fill();
    ctx.fillStyle = active ? '#09090b' : '#d6d3d1';
    ctx.font = '900 18px monospace';
    ctx.fillText(`${n}P`, px, boxY + 74);
  });

  ctx.fillStyle = '#f5f0e6';
  ctx.font = '900 20px monospace';
  ctx.fillText('PRESS [A] TO STEP INTO THE WEEPING WOODS', w / 2, boxY + 160);

  drawXboxHintBar(ctx, w, h, [
    { btn: 'LS', label: '2–4 Players' },
    { btn: 'A', label: 'Begin Journey' },
    { btn: '☰', label: 'Pause / Hub' },
  ], 'rgba(5, 5, 6, 0.92)');
  ctx.restore();
}

function renderEpilogue(ctx, w, h, st, boilFrame) {
  ctx.save();
  ctx.fillStyle = '#f4ebd9';
  ctx.fillRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#b45309';
  ctx.font = '900 13px monospace';
  ctx.fillText('YOU ESCAPED THE DARKNESS · MORAL & SECRET AGENDA RECKONING', w / 2, 48);

  ctx.fillStyle = '#111010';
  ctx.font = '900 38px Georgia, serif';
  ctx.fillText('THE DAWN REMEMBERS EVERYTHING', w / 2, 92);

  const cardW = Math.min(265, (w - 80) / st.playerCount - 14);
  const totalW = st.playerCount * cardW + (st.playerCount - 1) * 16;
  const sx = (w - totalW) / 2;

  for (let i = 0; i < st.playerCount; i++) {
    const pl = st.players[i];
    const cx = sx + i * (cardW + 16);
    const cy = 124;
    const verdict = getMoralTitle(pl);

    sketchRect(ctx, cx, cy, cardW, 385, boilFrame, '#111010', '#fbf7ee');
    ctx.fillStyle = '#111010';
    ctx.font = '900 19px monospace';
    ctx.fillText(`PLAYER ${i + 1}`, cx + cardW / 2, cy + 32);

    ctx.fillStyle = verdict.color;
    ctx.font = '900 12.5px Georgia, serif';
    wrapText(ctx, verdict.title, cx + cardW / 2, cy + 58, cardW - 20, 17);

    // Reveal Secret Hidden Agenda & Result!
    if (pl.agenda) {
      ctx.fillStyle = pl.agenda.fulfilled ? 'rgba(16, 185, 129, 0.14)' : 'rgba(82, 82, 91, 0.12)';
      ctx.fillRect(cx + 10, cy + 84, cardW - 20, 74);
      ctx.fillStyle = pl.agenda.fulfilled ? '#047857' : '#52525b';
      ctx.font = '900 10px monospace';
      ctx.fillText(`AGENDA: ${pl.agenda.fulfilled ? 'FULFILLED ★' : 'FAILED ✗'}`, cx + cardW / 2, cy + 102);
      ctx.fillStyle = '#111010';
      ctx.font = '900 12px Georgia, serif';
      ctx.fillText(pl.agenda.name, cx + cardW / 2, cy + 120);
      ctx.fillStyle = '#57534e';
      ctx.font = '600 10px "Segoe UI", sans-serif';
      wrapText(ctx, pl.agenda.desc, cx + cardW / 2, cy + 137, cardW - 28, 13);
    }

    pl.choices.forEach((ch, ci) => {
      const ry = cy + 184 + ci * 60;
      ctx.fillStyle = '#57534e';
      ctx.font = '700 9.5px monospace';
      ctx.fillText(ch.title + (ch.hijacked ? ' ⚡' : ''), cx + cardW / 2, ry);
      ctx.fillStyle = ch.color;
      ctx.font = '900 12.5px Georgia, serif';
      ctx.fillText(ch.label, cx + cardW / 2, ry + 18);
    });
  }

  ctx.fillStyle = '#111010';
  ctx.font = '900 15px monospace';
  ctx.fillText('PRESS [A] FOR A NEW JOURNEY  ·  PRESS [B] FOR GAME HUB', w / 2, h - 42);
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}

function wrapTextLeft(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}
