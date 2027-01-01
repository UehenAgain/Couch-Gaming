// games/crumbBandits.js — CRUMB BANDITS (Asymmetric Dual-Monitor 1 vs 1-4 Bakery Heist!)

import { drawRoundBanner, drawXboxHintBar, drawScreenBadge } from '../core/ui.js';
import {
  MAP_W, MAP_H, BAKERY_RIGHT, BACK_DOOR, WALLS, TRUCK, VENTS, HIDE_SPOTS, FLOUR_ZONES, COOKIE_SPOTS,
  collideMap, raycastFlashlight, canCatcherSeePoint,
} from './crumbBandits/map.js';
import { heistMusic, playBanditSfx } from './crumbBandits/audio.js';
import {
  getBakeryBackdrop, drawWallsAndFurniture, drawFlourZones, drawHideSpots,
  drawVentNetwork, drawBackDoor, drawPestControlTruck, drawCookie, drawRaccoon, drawPestControl,
} from './crumbBandits/art.js';

const RACCOON_COLORS = ['#38bdf8', '#fb7185', '#4ade80', '#facc15'];

function createRaccoons(raccoonPlayers) {
  // Exact scaling requested:
  // 1 raccoon player  -> 2 switchable raccoons
  // 2 raccoon players -> 2 switchable raccoons EACH (4 total)
  // 3 raccoon players -> 1 raccoon each (3 total)
  // 4 raccoon players -> 1 raccoon each (4 total)
  const perPlayer = raccoonPlayers <= 2 ? 2 : 1;
  const spawns = [
    { x: 115, y: 155 },
    { x: 155, y: 855 },
    { x: 960, y: 825 },
    { x: 1030, y: 155 },
  ];

  const list = [];
  let rid = 0;
  for (let rp = 0; rp < raccoonPlayers; rp++) {
    const controllerIdx = rp + 1; // pads[0] = Pest Control; pads[1..3] = Raccoon Players!
    for (let k = 0; k < perPlayer; k++) {
      const sp = spawns[rid % spawns.length];
      const suffix = perPlayer === 2 ? (k === 0 ? 'A' : 'B') : '';
      list.push({
        id: rid,
        ownerSlot: rp, // 0..raccoonPlayers-1
        controllerIdx,
        pairIdx: k,
        label: `R${rp + 1}${suffix}`,
        color: RACCOON_COLORS[rp % RACCOON_COLORS.length],
        x: sp.x + k * 24,
        y: sp.y,
        vx: 0,
        vy: 0,
        aim: 0,
        state: 'free', // 'free' | 'hiding' | 'vent' | 'carried' | 'caged'
        hideId: -1,
        hideTime: 0,
        ventFrom: -1,
        ventTo: -1,
        ventT: 0,
        ventClankCd: 0,
        flourTimer: 0,
        pawTimer: 0,
        sugarRush: 0,
        chubbyTimer: 0,
        snaredTimer: 0,
        flourCd: 0,
        tinCd: 0,
        munchSfxCd: 0,
        unscrewSfxCd: 0,
      });
      rid++;
    }
  }
  return list;
}

function startMatch(st) {
  st.phase = 'play';
  st.matchOver = false;
  st.winner = null; // 'catcher' | 'raccoons'
  st.introTimer = 2.0;

  st.catcher = {
    x: 1190,
    y: 490,
    vx: 0,
    vy: 0,
    aim: Math.PI,
    lungeTimer: 0,
    lungeCd: 0,
    carryingId: -1,
    strobeTimer: 0,
    strobeCd: 0,
    blindTimer: 0,
    clampOrder: [], // tracks active clamped vent IDs (max 2)
  };

  st.raccoons = createRaccoons(st.raccoonPlayers);
  st.activeRaccoonByOwner = Array.from({ length: st.raccoonPlayers }, (_, rp) =>
    st.raccoons.find((r) => r.ownerSlot === rp)?.id ?? 0
  );

  st.cookies = COOKIE_SPOTS.map((c) => ({ ...c, eaten: false, biteProgress: 0 }));
  st.ventClamps = VENTS.map((v) => ({ id: v.id, clamped: false, unscrew: 0 }));
  st.doorBroom = { jammed: false, shakes: 0, timer: 0, cd: 0, shakeAnim: 0, pushAccum: 0, fallTimer: 0 };
  st.traps = [];
  st.pawprints = [];
  st.ripples = [];
  st.tins = [];
  st.clouds = [];
  st.particles = [];
  st.popups = [];
  st.truckRescueProgress = 0;
  st.shake = 0;

  heistMusic.setMode('sneak');
}

export const crumbBandits = {
  id: 'crumb-bandits',
  title: 'CRUMB BANDITS',
  mode: 'VERSUS',
  styleLabel: 'ASYMMETRIC HEIST',
  icon: '🦝',
  accent: '#f59e0b',
  cardBg: 'linear-gradient(135deg, #1e1b2e 0%, #78350f 52%, #f59e0b 100%)',
  tagline: '1 Pest Control (Monitor 1) vs. Raccoon Bakery Bandits (Monitor 2)! Air vents, hiding spots, truck cages, and cookie mayhem!',
  description: 'Asymmetric midnight bakery heist! Monitor 1 plays Pest Control with a narrow flashlight—catch raccoons in your net, haul them OUTSIDE to the Pest Control Truck cages, clamp air vents shut, and track flour pawprints. Monitor 2 controls the Raccoon crew (1-2 players get 2 switchable raccoons each!) crawling X-ray air vents, unscrewing clamped grates, staging truck rescues, and eating all 10 cookies!',
  dualPerk: 'TRUE ASYMMETRIC MONITORS: Monitor 1 is Pest Control (blind to air vents & hiding spots outside his flashlight); Monitor 2 is the Raccoon Crew with X-ray vents & full heist map!',
  controls: [
    { buttons: ['A', 'RT'], action: 'Catcher: Net Scoop · Raccoon: Munch / Vent / Unscrew / Rescue' },
    { buttons: ['B'], action: 'Catcher: Bolt Vent Clamp · Raccoon: Hide in Barrel/Oven/Bin' },
    { buttons: ['X'], action: 'Catcher: Set Net-Trap · Raccoon: Blinding Flour Cloud' },
    { buttons: ['Y', 'LB'], action: 'Catcher (LB): Flashlight Strobe · Raccoon: Switch Raccoon / RB Pie Tin' },
  ],

  init() {
    heistMusic.setPaused(false);
    return {
      time: 0,
      phase: 'lobby', // 'lobby' | 'play'
      raccoonPlayers: 1, // 1..4 raccoon players (+ 1 Pest Control on Monitor 1!)
      lobbyCd: 0,
      introTimer: 0,
      matchOver: false,
      winner: null,
      catcher: null,
      raccoons: [],
      activeRaccoonByOwner: [],
      cookies: [],
      ventClamps: [],
      doorBroom: { jammed: false, shakes: 0, timer: 0, cd: 0, shakeAnim: 0, pushAccum: 0, fallTimer: 0 },
      traps: [],
      pawprints: [],
      ripples: [],
      tins: [],
      clouds: [],
      particles: [],
      popups: [],
      truckRescueProgress: 0,
      shake: 0,
    };
  },

  onPause(paused) { heistMusic.setPaused(paused); },
  cleanup() { heistMusic.stop(); },

  update(st, pads, dt, api) {
    st.time += dt;
    st.shake = Math.max(0, st.shake - dt * 32);
    st.lobbyCd = Math.max(0, st.lobbyCd - dt);

    // ------------------------------------------------------------------
    // LOBBY: PICK 1, 2, 3, OR 4 RACCOON PLAYERS (Monitors: P1 Catcher vs P2+ Raccoons!)
    // ------------------------------------------------------------------
    if (st.phase === 'lobby') {
      const lx = Math.abs(pads[0].lx) > 0.45 ? pads[0].lx : Math.abs(pads[1]?.lx || 0) > 0.45 ? pads[1].lx : 0;
      const left = api.justPressed(0, 'left') || api.justPressed(1, 'left') || (lx < -0.55 && st.lobbyCd <= 0);
      const right = api.justPressed(0, 'right') || api.justPressed(1, 'right') || (lx > 0.55 && st.lobbyCd <= 0);

      if (left) {
        st.raccoonPlayers = st.raccoonPlayers <= 1 ? 4 : st.raccoonPlayers - 1;
        st.lobbyCd = 0.22;
        api.audio.play('menuMove');
      } else if (right) {
        st.raccoonPlayers = st.raccoonPlayers >= 4 ? 1 : st.raccoonPlayers + 1;
        st.lobbyCd = 0.22;
        api.audio.play('menuMove');
      } else if (api.justPressed(0, 'a') || api.justPressed(1, 'a')) {
        api.audio.play('go');
        startMatch(st);
      }
      return;
    }

    if (st.matchOver) {
      heistMusic.setMode('off');
      return;
    }
    if (st.introTimer > 0) {
      st.introTimer = Math.max(0, st.introTimer - dt);
      return;
    }

    // Dynamic music intensity: speeds up to frantic chase whenever Pest Control is hauling a raccoon!
    heistMusic.setMode(st.catcher.carryingId >= 0 ? 'chase' : 'sneak');

    // ------------------------------------------------------------------
    // 1. UPDATE PEST CONTROL (PLAYER 1 — MONITOR 1)
    // ------------------------------------------------------------------
    const pc = st.catcher;
    const p1 = pads[0];
    pc.lungeTimer = Math.max(0, pc.lungeTimer - dt);
    pc.lungeCd = Math.max(0, pc.lungeCd - dt);
    pc.strobeTimer = Math.max(0, pc.strobeTimer - dt);
    pc.strobeCd = Math.max(0, pc.strobeCd - dt);
    pc.blindTimer = Math.max(0, pc.blindTimer - dt);

    // Carrying a squirming raccoon slows him down (even more if the bagged raccoon mashes A!)
    let pcSpd = pc.carryingId >= 0 ? 156 : 212;
    if (pc.lungeTimer > 0) pcSpd = 340;
    if (pc.blindTimer > 0) pcSpd *= 0.58;

    // Update Back Door Broom Lock timer & animations
    const db = st.doorBroom;
    db.cd = Math.max(0, db.cd - dt);
    db.shakeAnim = Math.max(0, db.shakeAnim - dt * 3.5);
    db.fallTimer = Math.max(0, db.fallTimer - dt);
    if (db.jammed) {
      db.timer -= dt;
      if (db.timer <= 0) {
        freeBroomDoor(st);
      }
    }

    pc.vx = p1.lx * pcSpd;
    pc.vy = p1.ly * pcSpd;
    pc.x += pc.vx * dt;
    pc.y += pc.vy * dt;
    collideMap(pc, 18, true, db.jammed);

    // Pest Control shaking the broom-jammed back door (mash A OR push against the door — even while hauling a raccoon!)
    const nearBackDoor = Math.hypot(pc.x - BACK_DOOR.cx, pc.y - BACK_DOOR.cy) < 78;
    if (db.jammed && nearBackDoor) {
      let didShake = api.justPressed(0, 'a') || api.justPressed(0, 'b');
      // Pushing into the locked door also rattles it every 0.55s!
      if (Math.hypot(p1.lx, p1.ly) > 0.5) {
        db.pushAccum += dt;
        if (db.pushAccum >= 0.52) {
          db.pushAccum = 0;
          didShake = true;
        }
      }
      if (didShake) {
        db.shakes += 1;
        db.shakeAnim = 1.0;
        st.shake = Math.max(st.shake, 7);
        playBanditSfx('doorShake');
        api.rumble(0, 110, 0.5, 0.55);
        emitRipple(st, BACK_DOOR.cx, BACK_DOOR.cy, 210, '#facc15', 'RATTLE!');
        spawnCrumbs(st, BACK_DOOR.cx, BACK_DOOR.cy, '#d97706', 6);
        if (db.shakes >= 4) {
          freeBroomDoor(st);
        }
      }
    }

    const rMag = Math.hypot(p1.rx, p1.ry);
    if (rMag > 0.25) pc.aim = Math.atan2(p1.ry, p1.rx);
    else if (Math.hypot(pc.vx, pc.vy) > 15) pc.aim = Math.atan2(pc.vy, pc.vx);

    // Keep carried raccoon synced to Pest Control's shoulder bag!
    if (pc.carryingId >= 0) {
      const bagRc = st.raccoons[pc.carryingId];
      if (bagRc && bagRc.state === 'carried') {
        bagRc.x = pc.x;
        bagRc.y = pc.y;
        // Drop into Pest Control Truck wire cages when reaching the back of the truck OUTSIDE!
        const cz = TRUCK.cageZone;
        if (Math.hypot(pc.x - cz.x, pc.y - cz.y) < cz.r) {
          bagRc.state = 'caged';
          pc.carryingId = -1;
          playBanditSfx('caged');
          st.shake = 8;
          api.rumble(0, 140, 0.5, 0.5);
          api.rumble(bagRc.controllerIdx, 220, 0.7, 0.8);
          st.popups.push({ x: cz.x, y: cz.y - 36, text: `${bagRc.label} CAGED IN TRUCK!`, color: '#facc15', life: 1.6 });
          ensureActiveFreeRaccoon(st, bagRc.ownerSlot);
        }
      } else {
        pc.carryingId = -1;
      }
    }

    // A / RT: Net Lunge Scoop (catch visible raccoons OR search hiding spots right in front!)
    const wantNet = api.justPressed(0, 'a') || (p1.rt > 0.5 && pc.lungeCd <= 0);
    if (wantNet && !(db.jammed && nearBackDoor) && pc.lungeCd <= 0 && pc.carryingId < 0) {
      pc.lungeTimer = 0.2;
      pc.lungeCd = 0.65;
      playBanditSfx('netSwipe');
      const nx = pc.x + Math.cos(pc.aim) * 40;
      const ny = pc.y + Math.sin(pc.aim) * 40;

      // Check catching any free raccoon in net hoop!
      let caughtOne = false;
      for (const rc of st.raccoons) {
        if (rc.state === 'free' && Math.hypot(rc.x - nx, rc.y - ny) < 40) {
          bagRaccoon(st, rc, api);
          caughtOne = true;
          break;
        }
      }
      // Or flushing a raccoon hiding inside a barrel/oven/bin right in front!
      if (!caughtOne) {
        for (const hs of HIDE_SPOTS) {
          if (Math.hypot(hs.x - nx, hs.y - ny) < 42) {
            const hider = st.raccoons.find((r) => r.state === 'hiding' && r.hideId === hs.id);
            if (hider) {
              hider.hideId = -1;
              bagRaccoon(st, hider, api);
              st.popups.push({ x: hs.x, y: hs.y - 34, text: 'FOUND YOU!!', color: '#ef4444', life: 1.3 });
              break;
            }
          }
        }
      }
    }

    // B: Bolt a Persistent Vent Clamp onto nearest Air Vent Grate (lasts until a raccoon unscrews it!)
    if (api.justPressed(0, 'b') && pc.carryingId < 0) {
      const nearV = VENTS.find((v) => Math.hypot(v.x - pc.x, v.y - pc.y) < 62);
      if (nearV) {
        const cl = st.ventClamps[nearV.id];
        if (!cl.clamped) {
          if (pc.clampOrder.length >= 2) {
            const oldId = pc.clampOrder.shift();
            st.ventClamps[oldId].clamped = false;
            st.ventClamps[oldId].unscrew = 0;
          }
          cl.clamped = true;
          cl.unscrew = 0;
          pc.clampOrder.push(nearV.id);
          playBanditSfx('clampBolt');
          api.rumble(0, 100, 0.4, 0.5);
          st.popups.push({ x: nearV.x, y: nearV.y - 32, text: 'VENT CLAMPED!', color: '#ef4444', life: 1.2 });
        }
      }
    }

    // X: Drop a Net-Snare Trap (max 2)
    if (api.justPressed(0, 'x') && pc.carryingId < 0) {
      if (st.traps.length >= 2) st.traps.shift();
      st.traps.push({ x: pc.x + Math.cos(pc.aim) * 26, y: pc.y + Math.sin(pc.aim) * 26, armed: 0.4 });
      playBanditSfx('trapSet');
      st.popups.push({ x: pc.x, y: pc.y - 30, text: 'NET TRAP SET', color: '#facc15', life: 0.9 });
    }

    // LB: Flashlight Strobe (makes hidden raccoons' eyes glint inside barrels/ovens!)
    if (api.justPressed(0, 'lb') && pc.strobeCd <= 0) {
      pc.strobeTimer = 1.6;
      pc.strobeCd = 5.5;
      playBanditSfx('strobe');
    }

    // ------------------------------------------------------------------
    // 2. UPDATE RACCOON BANDITS (PLAYERS 2+ — MONITOR 2)
    // ------------------------------------------------------------------
    // First handle Hot-Swapping (Y or LB) for 1-2 Raccoon Players who own 2 raccoons each!
    for (let rp = 0; rp < st.raccoonPlayers; rp++) {
      const cIdx = rp + 1;
      const owned = st.raccoons.filter((r) => r.ownerSlot === rp);
      if (owned.length > 1 && (api.justPressed(cIdx, 'y') || api.justPressed(cIdx, 'lb'))) {
        const curId = st.activeRaccoonByOwner[rp];
        const other = owned.find((r) => r.id !== curId);
        if (other && other.state !== 'caged' && other.state !== 'carried') {
          st.activeRaccoonByOwner[rp] = other.id;
          playBanditSfx('switch');
          st.popups.push({ x: other.x, y: other.y - 32, crew: true, text: `SWAPPED → ${other.label}`, color: other.color, life: 0.9 });
        }
      }
    }

    let someoneRescuingTruck = false;

    for (const rc of st.raccoons) {
      rc.flourCd = Math.max(0, rc.flourCd - dt);
      rc.tinCd = Math.max(0, rc.tinCd - dt);
      rc.sugarRush = Math.max(0, rc.sugarRush - dt);
      rc.chubbyTimer = Math.max(0, rc.chubbyTimer - dt);
      rc.snaredTimer = Math.max(0, rc.snaredTimer - dt);
      rc.flourTimer = Math.max(0, rc.flourTimer - dt);
      rc.munchSfxCd = Math.max(0, rc.munchSfxCd - dt);
      rc.unscrewSfxCd = Math.max(0, rc.unscrewSfxCd - dt);

      const isControlled = st.activeRaccoonByOwner[rc.ownerSlot] === rc.id;
      const pad = isControlled ? (pads[rc.controllerIdx] || { lx: 0, ly: 0, a: false, b: false, x: false, rb: false, rt: 0 }) : { lx: 0, ly: 0, a: false, b: false, x: false, rb: false, rt: 0 };
      const pressA = isControlled && api.justPressed(rc.controllerIdx, 'a');
      const pressB = isControlled && api.justPressed(rc.controllerIdx, 'b');
      const pressX = isControlled && (api.justPressed(rc.controllerIdx, 'x') || (pad.rt > 0.5 && rc.flourCd <= 0));
      const pressRB = isControlled && api.justPressed(rc.controllerIdx, 'rb');

      if (rc.state === 'caged' || rc.state === 'carried') {
        // Wiggling inside net bag slows Pest Control slightly!
        if (rc.state === 'carried' && pressA) {
          pc.x -= pc.vx * dt * 0.6;
          pc.y -= pc.vy * dt * 0.6;
        }
        continue;
      }

      // HIDING STATE (Inside Barrel / Oven / Table / Cart / Bin)
      if (rc.state === 'hiding') {
        const hs = HIDE_SPOTS[rc.hideId];
        rc.x = hs.x; rc.y = hs.y; rc.vx = 0; rc.vy = 0;
        if (hs.dusty) {
          rc.hideTime += dt;
          if (rc.hideTime > 6.5) {
            // Funny dusty flour sneeze! Gives away location with a puff & sound ripple!
            rc.hideTime = 0;
            playBanditSfx('sneeze');
            emitRipple(st, hs.x, hs.y, 210, '#f8fafc', 'ACHOO!!');
            spawnCrumbs(st, hs.x, hs.y, '#ffffff', 12);
          }
        }
        if (pressB || pressA) {
          rc.state = 'free';
          rc.hideId = -1;
          rc.hideTime = 0;
          rc.y += 26;
          collideMap(rc, 14, true, db.jammed);
          playBanditSfx('hide');
        }
        continue;
      }

      // AIR VENT CRAWL STATE (Travel freely along connected metallic X-ray ducts!)
      if (rc.state === 'vent') {
        const fromV = VENTS[rc.ventFrom];
        const moveMag = Math.hypot(pad.lx, pad.ly);

        if (rc.ventTo < 0) {
          // Parked at grate `ventFrom` — pick a linked tunnel with stick OR press A/B to pop out!
          rc.x = fromV.x; rc.y = fromV.y;
          if (pressA || pressB) {
            const cl = st.ventClamps[fromV.id];
            if (cl.clamped) {
              st.popups.push({ x: fromV.x, y: fromV.y - 30, crew: true, text: 'GRATE CLAMPED SHUT!', color: '#ef4444', life: 1.0 });
            } else {
              rc.state = 'free';
              rc.ventFrom = -1;
              playBanditSfx('ventEnter');
              emitRipple(st, fromV.x, fromV.y, 130, '#38bdf8', 'CLANK');
            }
          } else if (moveMag > 0.45) {
            // Pick linked grate most aligned with stick direction!
            const sAng = Math.atan2(pad.ly, pad.lx);
            let bestLink = -1;
            let bestDot = 0.35;
            for (const lid of fromV.links) {
              const target = VENTS[lid];
              const lAng = Math.atan2(target.y - fromV.y, target.x - fromV.x);
              const dot = Math.cos(sAng - lAng);
              if (dot > bestDot) { bestDot = dot; bestLink = lid; }
            }
            if (bestLink >= 0) {
              rc.ventTo = bestLink;
              rc.ventT = 0;
              playBanditSfx('ventClank');
            }
          }
        } else {
          // Crawling through duct from ventFrom -> ventTo!
          const toV = VENTS[rc.ventTo];
          const segLen = Math.hypot(toV.x - fromV.x, toV.y - fromV.y) || 1;
          const speed = moveMag > 0.75 ? 305 : 155; // Fast crawl is noisy; slow crawl is silent!
          rc.ventT += (speed / segLen) * dt;
          rc.x = fromV.x + (toV.x - fromV.x) * Math.min(1, rc.ventT);
          rc.y = fromV.y + (toV.y - fromV.y) * Math.min(1, rc.ventT);
          rc.aim = Math.atan2(toV.y - fromV.y, toV.x - fromV.x);

          if (speed > 240) {
            rc.ventClankCd -= dt;
            if (rc.ventClankCd <= 0) {
              rc.ventClankCd = 0.45;
              playBanditSfx('ventClank');
              emitRipple(st, rc.x, rc.y, 165, '#94a3b8', 'CLANK!');
            }
          }
          if (rc.ventT >= 1) {
            rc.ventFrom = rc.ventTo;
            rc.ventTo = -1;
            rc.ventT = 0;
            rc.x = toV.x; rc.y = toV.y;
          }
        }
        continue;
      }

      // FREE SCURRYING STATE
      if (rc.snaredTimer > 0) {
        rc.vx = 0; rc.vy = 0;
        continue;
      }

      let spd = rc.sugarRush > 0 ? 315 : rc.chubbyTimer > 0 ? 182 : 232;
      rc.vx = pad.lx * spd;
      rc.vy = pad.ly * spd;
      rc.x += rc.vx * dt;
      rc.y += rc.vy * dt;
      collideMap(rc, 14, true, db.jammed);
      if (Math.hypot(rc.vx, rc.vy) > 15) rc.aim = Math.atan2(rc.vy, rc.vx);

      // Spilled Flour Zones -> coat paws -> leave trackable white Flour Pawprints!
      for (const fz of FLOUR_ZONES) {
        if (Math.hypot(rc.x - fz.x, rc.y - fz.y) < fz.r) rc.flourTimer = 7.5;
      }
      if (rc.flourTimer > 0 && Math.hypot(rc.vx, rc.vy) > 40) {
        rc.pawTimer -= dt;
        if (rc.pawTimer <= 0) {
          rc.pawTimer = 0.22;
          st.pawprints.push({ x: rc.x, y: rc.y, ang: rc.aim, life: 8.5 });
          if (st.pawprints.length > 65) st.pawprints.shift();
        }
      }

      // Trigger Pest Control Net-Snare Traps!
      for (let ti = st.traps.length - 1; ti >= 0; ti--) {
        const tr = st.traps[ti];
        if (tr.armed <= 0 && Math.hypot(rc.x - tr.x, rc.y - tr.y) < 28) {
          rc.snaredTimer = 3.2;
          st.traps.splice(ti, 1);
          playBanditSfx('trapSnap');
          emitRipple(st, rc.x, rc.y, 260, '#facc15', 'SNARED!!');
          api.rumble(rc.controllerIdx, 220, 0.7, 0.7);
          st.popups.push({ x: rc.x, y: rc.y - 30, text: 'TANGLED IN NET!', color: '#facc15', life: 1.4 });
          break;
        }
      }

      // B: Hop into nearby Hiding Spot!
      if (pressB) {
        const hs = HIDE_SPOTS.find((h) =>
          Math.hypot(h.x - rc.x, h.y - rc.y) < 46 &&
          !st.raccoons.some((o) => o.state === 'hiding' && o.hideId === h.id)
        );
        if (hs) {
          rc.state = 'hiding';
          rc.hideId = hs.id;
          rc.hideTime = 0;
          playBanditSfx('hide');
          continue;
        }
      }

      // X / RT: Blinding Flour Cloud Bomb (also frees a teammate if Pest Control is carrying them!)
      if (pressX && rc.flourCd <= 0) {
        rc.flourCd = 7.0;
        const cx = rc.x + Math.cos(rc.aim) * 34;
        const cy = rc.y + Math.sin(rc.aim) * 34;
        st.clouds.push({ x: cx, y: cy, r: 72, life: 3.0 });
        playBanditSfx('flourBomb');
        spawnCrumbs(st, cx, cy, '#f8fafc', 18);
        if (Math.hypot(pc.x - cx, pc.y - cy) < 88) {
          pc.blindTimer = 2.6;
          api.rumble(0, 220, 0.7, 0.8);
          if (pc.carryingId >= 0) {
            const freed = st.raccoons[pc.carryingId];
            pc.carryingId = -1;
            if (freed) {
              freed.state = 'free';
              freed.x = pc.x - Math.cos(pc.aim) * 36;
              freed.y = pc.y - Math.sin(pc.aim) * 36;
              collideMap(freed, 14, true, db.jammed);
              playBanditSfx('rescue');
              st.popups.push({ x: freed.x, y: freed.y - 36, text: 'FLOUR RESCUE!!', color: '#4ade80', life: 1.5 });
            }
          }
        }
      }

      // RB: Toss Clattering Pie Tin Decoy (creates huge sound ripple to bait Pest Control!)
      if (pressRB && rc.tinCd <= 0) {
        rc.tinCd = 6.0;
        st.tins.push({
          x: rc.x, y: rc.y,
          vx: Math.cos(rc.aim) * 440,
          vy: Math.sin(rc.aim) * 440,
          life: 0.65,
        });
        playBanditSfx('hide');
      }

      // HELD [A] ACTIONS: 1) Truck Cage Rescue, 2) Unscrew Clamped Vent, 3) Munch Cookie, 4) Tap A Enter Vent!
      if (pad.a) {
        // 1. Rescue Caged Buddies from back of the Pest Control Truck!
        const hasCaged = st.raccoons.some((r) => r.state === 'caged');
        if (hasCaged && Math.hypot(rc.x - TRUCK.cageZone.x, rc.y - TRUCK.cageZone.y) < TRUCK.cageZone.r + 12) {
          someoneRescuingTruck = true;
          st.truckRescueProgress += dt * 0.56;
          if (rc.unscrewSfxCd <= 0) {
            rc.unscrewSfxCd = 0.28;
            playBanditSfx('unscrewTick');
            emitRipple(st, TRUCK.cageZone.x, TRUCK.cageZone.y, 200, '#4ade80', 'CAGE LATCH!');
          }
          if (st.truckRescueProgress >= 1) {
            st.truckRescueProgress = 0;
            for (const cagedRc of st.raccoons) {
              if (cagedRc.state === 'caged') {
                cagedRc.state = 'free';
                cagedRc.x = TRUCK.cageZone.x - 24 + (Math.random() - 0.5) * 24;
                cagedRc.y = TRUCK.cageZone.y + (Math.random() - 0.5) * 40;
              }
            }
            playBanditSfx('rescue');
            st.popups.push({ x: TRUCK.cageZone.x, y: TRUCK.cageZone.y - 44, text: 'JAILBREAK!!', color: '#4ade80', life: 1.8 });
          }
        } else {
          // 2. Unscrew a Bolted Vent Clamp (LASTS UNTIL UNSCREWED — MAKES METALLIC SOUND!)
          const clampedVent = VENTS.find((v) => st.ventClamps[v.id].clamped && Math.hypot(v.x - rc.x, v.y - rc.y) < 46);
          if (clampedVent) {
            const cl = st.ventClamps[clampedVent.id];
            cl.unscrew += dt * 0.48;
            if (rc.unscrewSfxCd <= 0) {
              rc.unscrewSfxCd = 0.24;
              playBanditSfx('unscrewTick');
              emitRipple(st, clampedVent.x, clampedVent.y, 240, '#f59e0b', 'UNSCREW!');
            }
            if (cl.unscrew >= 1) {
              cl.clamped = false;
              cl.unscrew = 0;
              pc.clampOrder = pc.clampOrder.filter((id) => id !== clampedVent.id);
              playBanditSfx('clampOff');
              st.popups.push({ x: clampedVent.x, y: clampedVent.y - 32, crew: true, text: 'VENT UNCLAMPED!', color: '#38bdf8', life: 1.3 });
            }
          } else {
            // 3. Munch a delicious Cookie!
            const ck = st.cookies.find((c) => !c.eaten && Math.hypot(c.x - rc.x, c.y - rc.y) < 44);
            if (ck) {
              ck.biteProgress += dt * 0.72;
              if (rc.munchSfxCd <= 0) {
                rc.munchSfxCd = 0.25;
                playBanditSfx('munch');
                spawnCrumbs(st, ck.x, ck.y, ck.golden ? '#facc15' : '#b45309', 4);
                emitRipple(st, ck.x, ck.y, 135, '#fbbf24', 'NOM!');
              }
              if (ck.biteProgress >= 1) {
                ck.eaten = true;
                rc.chubbyTimer = 4.2;
                if (ck.golden) {
                  rc.sugarRush = 5.5;
                  playBanditSfx('sugarRush');
                  st.popups.push({ x: ck.x, y: ck.y - 32, crew: true, text: 'SUGAR RUSH!! ✨', color: '#facc15', life: 1.5 });
                } else {
                  playBanditSfx('cookieDone');
                  st.popups.push({ x: ck.x, y: ck.y - 30, crew: true, text: 'COOKIE EATEN!', color: '#4ade80', life: 1.2 });
                }
                emitRipple(st, ck.x, ck.y, 230, '#facc15', 'COOKIE GONE!');
              }
            } else if (pressA) {
              // 4. Tap A near Back Service Door -> wedge a wooden BROOM across the door to lock it!
              if (!db.jammed && db.cd <= 0 && Math.hypot(rc.x - BACK_DOOR.cx, rc.y - BACK_DOOR.cy) < 68) {
                db.jammed = true;
                db.shakes = 0;
                db.timer = 9.5;
                db.shakeAnim = 0.8;
                db.pushAccum = 0;
                // Step raccoon safely clear of the locked door slab
                if (Math.abs(rc.x - BACK_DOOR.cx) < 28) {
                  rc.x = rc.x < BACK_DOOR.cx ? BACK_DOOR.x - 18 : BACK_DOOR.x + BACK_DOOR.w + 18;
                }
                playBanditSfx('broomJam');
                emitRipple(st, BACK_DOOR.cx, BACK_DOOR.cy, 220, '#facc15', 'BROOM JAMMED!');
                st.popups.push({ x: BACK_DOOR.cx, y: BACK_DOOR.cy - 44, text: 'DOOR JAMMED WITH BROOM!', color: '#facc15', life: 1.5 });
              } else {
                // 5. Tap A on an open Air Vent Grate -> slip inside!
                const openV = VENTS.find((v) => !st.ventClamps[v.id].clamped && Math.hypot(v.x - rc.x, v.y - rc.y) < 46);
                if (openV) {
                  rc.state = 'vent';
                  rc.ventFrom = openV.id;
                  rc.ventTo = -1;
                  rc.ventT = 0;
                  rc.x = openV.x; rc.y = openV.y;
                  playBanditSfx('ventEnter');
                  emitRipple(st, openV.x, openV.y, 130, '#38bdf8', 'CLANK');
                }
              }
            }
          }
        }
      }
    }

    if (!someoneRescuingTruck) {
      st.truckRescueProgress = Math.max(0, st.truckRescueProgress - dt * 0.35);
    }

    // Update Traps, Pie Tins, Flour Clouds, Pawprints, Ripples, Particles
    for (const tr of st.traps) tr.armed = Math.max(0, tr.armed - dt);
    for (let i = st.tins.length - 1; i >= 0; i--) {
      const tn = st.tins[i];
      tn.x += tn.vx * dt;
      tn.y += tn.vy * dt;
      tn.vx *= Math.pow(0.18, dt);
      tn.vy *= Math.pow(0.18, dt);
      collideMap(tn, 8, true, db.jammed);
      tn.life -= dt;
      if (tn.life <= 0) {
        playBanditSfx('pieTin');
        emitRipple(st, tn.x, tn.y, 290, '#e2e8f0', 'CRASH!!');
        st.tins.splice(i, 1);
      }
    }
    for (let i = st.clouds.length - 1; i >= 0; i--) {
      st.clouds[i].life -= dt;
      if (st.clouds[i].life <= 0) st.clouds.splice(i, 1);
    }
    for (let i = st.pawprints.length - 1; i >= 0; i--) {
      st.pawprints[i].life -= dt;
      if (st.pawprints[i].life <= 0) st.pawprints.splice(i, 1);
    }
    for (let i = st.ripples.length - 1; i >= 0; i--) {
      const rp = st.ripples[i];
      rp.life -= dt;
      rp.r += (rp.maxR - rp.r) * Math.min(1, dt * 6);
      if (rp.life <= 0) st.ripples.splice(i, 1);
    }
    for (let i = st.particles.length - 1; i >= 0; i--) {
      const pt = st.particles[i];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
      if (pt.life <= 0) st.particles.splice(i, 1);
    }
    for (let i = st.popups.length - 1; i >= 0; i--) {
      st.popups[i].y -= 30 * dt; st.popups[i].life -= dt;
      if (st.popups[i].life <= 0) st.popups.splice(i, 1);
    }

    // WIN CONDITIONS!
    if (st.cookies.every((c) => c.eaten)) {
      st.matchOver = true;
      st.winner = 'raccoons';
      playBanditSfx('win');
    } else if (st.raccoons.every((r) => r.state === 'caged')) {
      st.matchOver = true;
      st.winner = 'catcher';
      playBanditSfx('win');
    }
  },

  render(ctx, w, h, st, viewPlayer, isDual) {
    if (st.phase === 'lobby') {
      renderLobby(ctx, w, h, st);
      return;
    }

    // Monitor 1 = Pest Control (Asymmetric Flashlight View); Monitor 2 = Raccoon Crew (X-Ray Heist Map!)
    const isCatcherView = viewPlayer === 0;
    const pc = st.catcher;
    const sx = (Math.random() - 0.5) * st.shake;
    const sy = (Math.random() - 0.5) * st.shake;

    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    if (isCatcherView) {
      // Focused Pest Control Camera following him closely through the dark bakery!
      const zoom = Math.min(w, h) / 620;
      ctx.translate(w / 2 + sx, h / 2 + sy);
      ctx.scale(zoom, zoom);
      ctx.translate(-pc.x, -pc.y);
    } else {
      // Full Cozy Bakery + Moonlit Alley Map for the Raccoon Crew on Monitor 2 (or Single Monitor!)
      const scale = Math.min((w - 24) / MAP_W, (h - 96) / MAP_H);
      const ox = (w - MAP_W * scale) / 2;
      const oy = (h - 34 - MAP_H * scale) / 2 + 16;
      ctx.translate(ox + sx, oy + sy);
      ctx.scale(scale, scale);
    }

    // 1. Base Bakery + Alley Backdrop
    ctx.drawImage(getBakeryBackdrop(), 0, 0);
    drawFlourZones(ctx);
    drawWallsAndFurniture(ctx);

    // Flour Pawprints!
    for (const pw of st.pawprints) {
      ctx.save();
      ctx.translate(pw.x, pw.y);
      ctx.rotate(pw.ang);
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.85, pw.life * 0.25)})`;
      ctx.beginPath(); ctx.arc(0, -4, 3.2, 0, Math.PI * 2); ctx.arc(0, 4, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    drawVentNetwork(ctx, st, isCatcherView);
    drawHideSpots(ctx, st.raccoons, isCatcherView, pc.strobeTimer);
    drawBackDoor(ctx, st.doorBroom, isCatcherView, st.time);
    drawPestControlTruck(ctx, st, st.time);

    // Net-Snare Traps
    for (const tr of st.traps) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(tr.x, tr.y, 18, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Cookies
    for (const ck of st.cookies) drawCookie(ctx, ck, st.time);

    // Flying Pie Tins
    for (const tn of st.tins) {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.arc(tn.x, tn.y, 8, 0, Math.PI * 2); ctx.fill();
    }

    // Raccoons (STRICT ASYMMETRY ON MONITOR 1!)
    for (const rc of st.raccoons) {
      if (rc.state === 'caged' || rc.state === 'carried' || rc.state === 'hiding') continue;
      if (isCatcherView) {
        if (rc.state === 'vent') continue; // Pest Control CANNOT see inside Air Vents!
        if (!canCatcherSeePoint(pc, rc.x, rc.y, pc.strobeTimer > 0 ? 450 : 350, 0.7)) continue;
      }
      const active = !isCatcherView && st.activeRaccoonByOwner[rc.ownerSlot] === rc.id;
      drawRaccoon(ctx, rc, st.time, active);
    }

    // Pest Control Guy
    drawPestControl(ctx, pc, st.time);

    // Blinding Flour Clouds
    for (const cl of st.clouds) {
      ctx.fillStyle = `rgba(248, 250, 252, ${Math.min(0.82, cl.life * 0.45)})`;
      ctx.beginPath(); ctx.arc(cl.x, cl.y, cl.r, 0, Math.PI * 2); ctx.fill();
    }

    // Particles
    for (const pt of st.particles) {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = Math.max(0, pt.life * 2.5);
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 2. PEST CONTROL ASYMMETRIC DARKNESS MASK (Monitor 1 ONLY!)
    if (isCatcherView) {
      const coneLen = pc.strobeTimer > 0 ? 460 : 355;
      const spread = pc.strobeTimer > 0 ? 0.92 : 0.7;
      const rays = 48;

      // Darken everything outside Pest Control's raycasted flashlight beam!
      ctx.save();
      ctx.beginPath();
      ctx.rect(pc.x - 1400, pc.y - 1000, 2800, 2000);
      // Cut out flashlight cone (even-odd rule!)
      ctx.moveTo(pc.x, pc.y);
      for (let i = 0; i <= rays; i++) {
        const a = pc.aim - spread + (i / rays) * (spread * 2);
        const hit = raycastFlashlight(pc.x, pc.y, Math.cos(a), Math.sin(a), coneLen);
        ctx.lineTo(hit.x, hit.y);
      }
      ctx.closePath();
      // Cut out close 360 ambient awareness
      ctx.moveTo(pc.x + 84, pc.y);
      ctx.arc(pc.x, pc.y, 84, 0, Math.PI * 2, true);
      ctx.fillStyle = pc.blindTimer > 0 ? 'rgba(248, 250, 252, 0.92)' : 'rgba(6, 9, 18, 0.84)';
      ctx.fill('evenodd');
      ctx.restore();
    }

    // Sound Ripples (ALWAYS visible even through Pest Control's darkness — unscrewing, clanks, sneezes, pie tins!)
    for (const rp of st.ripples) {
      ctx.save();
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = Math.max(0, rp.life * 1.1);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2); ctx.stroke();
      if (rp.label) {
        ctx.fillStyle = rp.color;
        ctx.font = '900 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(rp.label, rp.x, rp.y - rp.r * 0.5);
      }
      ctx.restore();
    }

    // Floating Popups
    ctx.font = '900 14px monospace';
    ctx.textAlign = 'center';
    for (const pp of st.popups) {
      if (pp.crew && isCatcherView) continue; // raccoon-only news would give away who is hiding where
      ctx.globalAlpha = Math.min(1, pp.life * 1.6);
      ctx.strokeStyle = '#020617'; ctx.lineWidth = 4;
      ctx.strokeText(pp.text, pp.x, pp.y);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x, pp.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore(); // end camera transform

    // TOP HUD BAR
    const eatenCount = st.cookies.filter((c) => c.eaten).length;
    const cagedCount = st.raccoons.filter((r) => r.state === 'caged').length;
    const totalRaccoons = st.raccoons.length;

    ctx.fillStyle = 'rgba(9, 13, 22, 0.88)';
    ctx.beginPath(); ctx.roundRect(w / 2 - 235, 10, 470, 46, 12); ctx.fill();
    ctx.strokeStyle = isCatcherView ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 2; ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 16px monospace';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`🍪 COOKIES: ${eatenCount}/${st.cookies.length}`, w / 2 - 115, 33);
    ctx.fillStyle = '#f87171';
    ctx.fillText(`🚚 CAGED: ${cagedCount}/${totalRaccoons}`, w / 2 + 115, 33);

    if (isDual) {
      drawScreenBadge(ctx, w, isCatcherView ? 'PEST CONTROL' : 'RACCOON CREW', isCatcherView ? '#facc15' : '#38bdf8');
    }

    if (st.introTimer > 0) {
      drawRoundBanner(
        ctx, w, h, 'CRUMB BANDITS',
        isCatcherView ? 'BAG EVERY RACCOON & HAUL THEM OUTSIDE TO YOUR TRUCK!' : 'EAT ALL 10 COOKIES · USE VENTS · RESCUE CAGED BUDDIES!',
        isCatcherView ? '#facc15' : '#38bdf8'
      );
    } else if (st.matchOver) {
      const rWin = st.winner === 'raccoons';
      drawRoundBanner(
        ctx, w, h,
        rWin ? 'RACCOONS WIN! 🍪🦝' : 'PEST CONTROL WINS! 🚚',
        rWin ? 'Every last cookie devoured!  |  A: Rematch · B: Hub' : 'All bandits locked in the truck!  |  A: Rematch · B: Hub',
        rWin ? '#4ade80' : '#facc15'
      );
    }

    drawXboxHintBar(ctx, w, h, isCatcherView ? [
      { btn: 'LS', label: 'Walk / Aim' },
      { btn: 'A', label: 'Net Scoop & Search' },
      { btn: 'B', label: 'Bolt Vent Clamp' },
      { btn: 'X', label: 'Set Net-Trap' },
      { btn: 'LB', label: 'Flashlight Strobe' },
    ] : [
      { btn: 'A', label: 'Munch / Vent / Unscrew / Rescue' },
      { btn: 'B', label: 'Hide' },
      { btn: 'X', label: 'Flour Cloud' },
      { btn: 'RB', label: 'Pie Tin Decoy' },
      { btn: 'Y', label: 'Switch Raccoon' },
    ], 'rgba(9, 13, 22, 0.9)');
  },
};

function freeBroomDoor(st) {
  const db = st.doorBroom;
  db.jammed = false;
  db.shakes = 0;
  db.timer = 0;
  db.cd = 12.0;
  db.fallTimer = 1.5;
  playBanditSfx('broomFall');
  spawnCrumbs(st, BACK_DOOR.cx, BACK_DOOR.cy, '#facc15', 10);
  st.popups.push({ x: BACK_DOOR.cx, y: BACK_DOOR.cy - 40, text: 'BROOM FELL! DOOR OPEN!', color: '#4ade80', life: 1.3 });
}

function bagRaccoon(st, rc, api) {
  rc.state = 'carried';
  rc.snaredTimer = 0;
  st.catcher.carryingId = rc.id;
  playBanditSfx('caught');
  st.shake = 10;
  api.rumble(0, 140, 0.5, 0.6);
  api.rumble(rc.controllerIdx, 260, 0.8, 0.85);
  st.popups.push({ x: rc.x, y: rc.y - 34, text: `BAGGED ${rc.label}! TAKE TO TRUCK!`, color: '#facc15', life: 1.6 });
  ensureActiveFreeRaccoon(st, rc.ownerSlot);
}

function ensureActiveFreeRaccoon(st, ownerSlot) {
  const curId = st.activeRaccoonByOwner[ownerSlot];
  const cur = st.raccoons[curId];
  if (cur && cur.state !== 'caged' && cur.state !== 'carried') return;
  const alt = st.raccoons.find((r) => r.ownerSlot === ownerSlot && r.state !== 'caged' && r.state !== 'carried');
  if (alt) {
    st.activeRaccoonByOwner[ownerSlot] = alt.id;
  }
}

function emitRipple(st, x, y, maxR, color, label = '') {
  st.ripples.push({ x, y, r: 10, maxR, color, label, life: 0.95 });
}

function spawnCrumbs(st, x, y, color, count) {
  for (let k = 0; k < count; k++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 130;
    st.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color, size: 3 + Math.random() * 3, life: 0.45 });
  }
}

function renderLobby(ctx, w, h, st) {
  ctx.save();
  ctx.fillStyle = '#0d1322';
  ctx.fillRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f59e0b';
  ctx.font = '900 13px monospace';
  ctx.fillText('ASYMMETRIC DUAL-MONITOR BAKERY HEIST', w / 2, 68);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 46px "Segoe UI", sans-serif';
  ctx.fillText('🦝  CRUMB BANDITS  🚚', w / 2, 122);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 16px "Segoe UI", sans-serif';
  ctx.fillText('Monitor 1: Pest Control (Player 1)   ·   Monitor 2: Raccoon Crew (Players 2+)', w / 2, 162);

  // Raccoon Player Count Selector (1, 2, 3, or 4 Raccoon Players!)
  const boxW = 620;
  const boxY = 210;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(w / 2 - boxW / 2, boxY, boxW, 180, 16); ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#facc15';
  ctx.font = '900 12px monospace';
  ctx.fillText('SELECT NUMBER OF RACCOON PLAYERS  (LEFT / RIGHT ON STICK)', w / 2, boxY + 28);

  [
    { n: 1, sub: '2 Raccoons (Switchable!)' },
    { n: 2, sub: '2 Each (4 Total!)' },
    { n: 3, sub: '1 Each (3 Total)' },
    { n: 4, sub: '1 Each (4 Total)' },
  ].forEach((opt, idx) => {
    const cx = w / 2 - 225 + idx * 150;
    const active = st.raccoonPlayers === opt.n;
    ctx.fillStyle = active ? '#f59e0b' : '#1e293b';
    ctx.beginPath(); ctx.roundRect(cx - 66, boxY + 48, 132, 86, 10); ctx.fill();
    ctx.fillStyle = active ? '#09090b' : '#f8fafc';
    ctx.font = '900 22px monospace';
    ctx.fillText(`${opt.n}P`, cx, boxY + 80);
    ctx.font = '700 10px "Segoe UI", sans-serif';
    ctx.fillText(opt.sub, cx, boxY + 108);
  });

  const totalR = st.raccoonPlayers <= 2 ? st.raccoonPlayers * 2 : st.raccoonPlayers;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 13px monospace';
  ctx.fillText(`CREW: 1 Pest Control vs. ${st.raccoonPlayers} Raccoon Player(s) controlling ${totalR} Raccoons`, w / 2, boxY + 158);

  ctx.fillStyle = '#22c55e';
  ctx.beginPath(); ctx.roundRect(w / 2 - 170, boxY + 216, 340, 50, 14); ctx.fill();
  ctx.fillStyle = '#052e16';
  ctx.font = '900 19px "Segoe UI", sans-serif';
  ctx.fillText('PRESS [A] TO START HEIST!', w / 2, boxY + 247);

  drawXboxHintBar(ctx, w, h, [
    { btn: 'LS', label: '1–4 Raccoon Players' },
    { btn: 'A', label: 'Start Heist' },
    { btn: '☰', label: 'Pause / Swap Monitors' },
  ], 'rgba(9, 13, 22, 0.92)');
  ctx.restore();
}
