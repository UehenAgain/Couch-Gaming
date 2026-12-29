// games/inkLantern/art.js — Hand-Drawn Pen-and-Ink B&W World Renderer + Rare Vivid Color FX

import { WORLD_W, WORLD_H } from './world.js';

// Pre-bake hand-drawn cross-hatched ink ground textures per region for crisp 60fps performance
const groundCache = new Map();

function jitter(seed, amp = 1.6) {
  return (Math.sin(seed * 127.1 + 311.7) * 43758.5453 % 1) * amp;
}

export function getInkGround(regionKind) {
  if (groundCache.has(regionKind)) return groundCache.get(regionKind);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');

  // Off-white antique parchment paper base (only revealed where the Magic Lamp shines!)
  g.fillStyle = regionKind === 'catacombs' ? '#d4d0c5' : regionKind === 'manor' ? '#dcd5c6' : '#e5dfd2';
  g.fillRect(0, 0, 256, 256);

  // Subtle ink stipple & grain
  g.fillStyle = 'rgba(20, 18, 16, 0.08)';
  for (let i = 0; i < 180; i++) {
    const sx = Math.abs(Math.sin(i * 19.3) * 256) % 256;
    const sy = Math.abs(Math.cos(i * 47.7) * 256) % 256;
    g.fillRect(sx, sy, 2, 1.5);
  }

  g.strokeStyle = 'rgba(18, 16, 15, 0.28)';
  g.lineWidth = 1.2;

  if (regionKind === 'woods') {
    // Sketchy grass tufts & organic ink hatching
    for (let i = 0; i < 42; i++) {
      const gx = (i * 59) % 240 + 8;
      const gy = (i * 97) % 240 + 8;
      g.beginPath();
      g.moveTo(gx, gy); g.lineTo(gx - 3, gy - 8);
      g.moveTo(gx + 3, gy); g.lineTo(gx + 5, gy - 7);
      g.moveTo(gx + 1, gy); g.lineTo(gx + 1, gy - 9);
      g.stroke();
    }
  } else if (regionKind === 'manor') {
    // Victorian creaking wooden floorboards with hand-drawn plank seams & knots
    for (let y = 0; y < 256; y += 32) {
      g.beginPath();
      g.moveTo(0, y + 0.5);
      g.lineTo(256, y + 0.5 + (y % 64 === 0 ? 1 : -1));
      g.stroke();
      const seamX = (y * 3 + 48) % 220;
      g.beginPath();
      g.moveTo(seamX, y); g.lineTo(seamX, y + 32);
      g.stroke();
    }
  } else if (regionKind === 'catacombs') {
    // Rough-hewn cross-hatched flagstone crypt tiles
    for (let y = 0; y < 256; y += 64) {
      for (let x = 0; x < 256; x += 64) {
        const ox = (y / 64) % 2 === 0 ? 0 : 32;
        g.strokeRect((x + ox) % 256 + 2, y + 2, 60, 60);
        // Corner ink hatch
        g.beginPath();
        g.moveTo((x + ox) % 256 + 6, y + 54);
        g.lineTo((x + ox) % 256 + 14, y + 46);
        g.stroke();
      }
    }
  } else {
    // Ashen Courtyard cracked cobbles
    for (let i = 0; i < 36; i++) {
      const rx = (i * 73) % 220 + 16;
      const ry = (i * 41) % 220 + 16;
      g.strokeRect(rx, ry, 28 + (i % 12), 20 + (i % 8));
    }
  }

  groundCache.set(regionKind, c);
  return c;
}

// Sketchy hand-drawn rectangle with subtle frame-by-frame "line-boil" animation!
export function sketchRect(ctx, x, y, w, h, boilFrame, stroke = '#111010', fill = '#f4efe6') {
  const j = (k) => Math.sin(boilFrame * 7.3 + k * 3.1 + x * 0.05) * 1.4;
  ctx.beginPath();
  ctx.moveTo(x + j(1), y + j(2));
  ctx.lineTo(x + w + j(3), y + j(4));
  ctx.lineTo(x + w + j(5), y + h + j(6));
  ctx.lineTo(x + j(7), y + h + j(8));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2.6;
  ctx.stroke();
}

// Draw hand-inked obstacle (gnarled trees, Victorian bookcases, sarcophagi, iron fences, stone pillars)
export function drawInkObstacle(ctx, b, boilFrame) {
  ctx.save();
  if (b.style === 'tree') {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const r = b.w * 0.54;
    // Ink shadow under canopy
    ctx.fillStyle = 'rgba(12, 11, 10, 0.25)';
    ctx.beginPath(); ctx.ellipse(cx + 6, cy + 12, r, r * 0.72, 0, 0, Math.PI * 2); ctx.fill();

    // Jagged ink pine/gnarled canopy silhouette
    ctx.fillStyle = '#141312';
    ctx.beginPath();
    const spikes = 12;
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * Math.PI * 2;
      const rad = (i % 2 === 0 ? r * 1.05 : r * 0.76) + Math.sin(boilFrame * 4 + i + cx) * 1.6;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    // White scratchboard woodcut highlights inside canopy
    ctx.strokeStyle = '#e7e1d4';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx - 5, cy - 6, r * 0.42, 3.2, 5.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + 4); ctx.lineTo(cx - 2, cy - 10);
    ctx.moveTo(cx + 4, cy + 10); ctx.lineTo(cx + 12, cy - 4);
    ctx.stroke();
  } else if (b.style === 'bookcase' || b.style === 'wall') {
    sketchRect(ctx, b.x, b.y, b.w, b.h, boilFrame, '#0e0d0d', '#1b1a18');
    // Cross-hatching ink lines
    ctx.strokeStyle = '#d6cfc2';
    ctx.lineWidth = 1.1;
    for (let d = 8; d < b.w + b.h; d += 12) {
      const x1 = b.x + Math.min(d, b.w);
      const y1 = b.y + Math.max(0, d - b.w);
      const x2 = b.x + Math.max(0, d - b.h);
      const y2 = b.y + Math.min(d, b.h);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    if (b.style === 'bookcase') {
      // Book spine ticks along shelf edge
      ctx.fillStyle = '#ede8dd';
      for (let sy = b.y + 8; sy < b.y + b.h - 10; sy += 14) {
        ctx.fillRect(b.x + 6, sy, b.w - 12, 4);
      }
    }
  } else if (b.style === 'tomb') {
    sketchRect(ctx, b.x, b.y, b.w, b.h, boilFrame, '#0d0c0c', '#c9c3b8');
    sketchRect(ctx, b.x + 8, b.y + 8, b.w - 16, b.h - 16, boilFrame, '#1c1a18', '#b5afa4');
    // Carved gothic cross on sarcophagus lid
    ctx.strokeStyle = '#111010';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(b.x + 24, b.y + b.h / 2); ctx.lineTo(b.x + b.w - 24, b.y + b.h / 2);
    ctx.moveTo(b.x + b.w * 0.38, b.y + 14); ctx.lineTo(b.x + b.w * 0.38, b.y + b.h - 14);
    ctx.stroke();
  } else if (b.style === 'fence') {
    ctx.strokeStyle = '#111010';
    ctx.lineWidth = 3;
    ctx.strokeRect(b.x, b.y + 6, b.w, b.h - 12);
    for (let fx = b.x + 10; fx < b.x + b.w; fx += 18) {
      ctx.beginPath();
      ctx.moveTo(fx, b.y - 4); ctx.lineTo(fx, b.y + b.h + 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(fx - 4, b.y); ctx.lineTo(fx, b.y - 7); ctx.lineTo(fx + 4, b.y);
      ctx.fillStyle = '#111010'; ctx.fill();
    }
  } else if (b.style === 'brazier') {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    sketchRect(ctx, b.x, b.y, b.w, b.h, boilFrame, '#111010', '#2b2927');
    ctx.fillStyle = '#0c0b0a';
    ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fill();
  } else {
    // Stone pillar / manor table
    sketchRect(ctx, b.x, b.y, b.w, b.h, boilFrame, '#0c0b0a', '#262422');
    ctx.strokeStyle = '#d8d2c5';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(b.x + 7, b.y + 7, b.w - 14, b.h - 14);
  }
  ctx.restore();
}

// The Eternal Magic Lamp (RARE VIVID AMBER-GOLD COLOR!)
export function drawMagicLamp(ctx, x, y, time, carried = false, flickerScale = 1) {
  ctx.save();
  ctx.translate(x, y);

  // Vivid amber-gold halo around the eternal flame!
  const glowR = (38 + Math.sin(time * 9) * 4) * flickerScale;
  const g = ctx.createRadialGradient(0, -4, 3, 0, -4, glowR);
  g.addColorStop(0, 'rgba(255, 214, 102, 0.92)');
  g.addColorStop(0.45, 'rgba(245, 158, 11, 0.42)');
  g.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, -4, glowR, 0, Math.PI * 2); ctx.fill();

  if (!carried) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(0, 12, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Ornate hand-inked brass iron lantern cage
  ctx.fillStyle = '#1c1917';
  ctx.strokeStyle = '#0c0a09';
  ctx.lineWidth = 2;
  ctx.fillRect(-9, 6, 18, 5);   // base
  ctx.fillRect(-8, -14, 16, 4); // roof
  ctx.beginPath(); ctx.arc(0, -16, 6, Math.PI, Math.PI * 2); ctx.stroke(); // handle

  // Living vivid golden glass heart
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-7, -10, 14, 16);
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.ellipse(0, -2 + Math.sin(time * 16) * 1.2, 4, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Iron cage bars
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 2;
  ctx.strokeRect(-7, -10, 14, 16);
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, 6); ctx.stroke();

  ctx.restore();
}

// Hand-drawn Ink Traveler Character (B&W cloak & hat — rare vivid color ONLY for charge flare, panic crimson, or halo!)
export function drawInkPlayer(ctx, pl, time, boilFrame) {
  ctx.save();
  ctx.translate(pl.x, pl.y);

  // Ground ink shadow
  ctx.fillStyle = 'rgba(12, 10, 10, 0.32)';
  ctx.beginPath(); ctx.ellipse(0, 16, 15, 6, 0, 0, Math.PI * 2); ctx.fill();

  // Knocked-out crumpled ink heap (teammates hold A to revive!)
  if (pl.knockedOut) {
    ctx.fillStyle = '#181716';
    ctx.strokeStyle = '#f5f0e6';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 6, 18, 10, 0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Vivid crimson distress ring + revive progress arc
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 2, 26 + Math.sin(time * 7) * 2, 0, Math.PI * 2); ctx.stroke();
    if (pl.reviveProgress > 0) {
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, 2, 26, -Math.PI / 2, -Math.PI / 2 + pl.reviveProgress * Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#ef4444';
    ctx.font = '900 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`P${pl.id + 1} DOWN [HOLD A]`, 0, -24);
    ctx.restore();
    return;
  }

  // Martyr Halo (vivid emerald ring from Moral Crossroad III!)
  if (pl.martyrHalo) {
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(0, -34, 12, 4, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // Panic Ward ring (from Moral Crossroad I)
  if (pl.panicWard) {
    ctx.strokeStyle = '#a855f7';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, -2, 22, time * 2, time * 2 + Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }

  // Trembling panic shake OR hunched posture when badly wounded (diegetic hidden health!)
  const hurtHunch = pl.hp <= 2 ? 3.5 : 0;
  if (pl.panicState !== 'none') {
    ctx.translate((Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 3);
  }
  const moving = Math.hypot(pl.vx, pl.vy) > 15;
  const bob = moving ? Math.abs(Math.sin(pl.walkPhase * 2)) * 3 : 0;
  ctx.translate(0, -bob + hurtHunch);

  // Hand-inked coat & silhouette (distinct hat/collar style per P1-P4 in pure B&W ink!)
  ctx.fillStyle = '#141312';
  ctx.strokeStyle = '#f4efe6';
  ctx.lineWidth = 2;

  // Long traveler cloak
  ctx.beginPath();
  ctx.moveTo(-12, 14);
  ctx.lineTo(-9, -8);
  ctx.lineTo(9, -8);
  ctx.lineTo(12, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pale parchment face & eyes
  ctx.fillStyle = '#f2ece1';
  ctx.beginPath(); ctx.arc(0, -15, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#111010';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Distinct ink hat per player (P1: Wide-brim, P2: Hood, P3: Top Hat, P4: Hooded Cap)
  ctx.fillStyle = '#111010';
  if (pl.id === 0) {
    ctx.fillRect(-14, -22, 28, 4);
    ctx.fillRect(-8, -30, 16, 8);
  } else if (pl.id === 1) {
    ctx.beginPath(); ctx.arc(0, -19, 10, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-11, -21, 22, 3);
  } else if (pl.id === 2) {
    ctx.fillRect(-12, -22, 24, 3);
    ctx.fillRect(-7, -33, 14, 12);
  } else {
    ctx.beginPath(); ctx.moveTo(-11, -20); ctx.lineTo(0, -33); ctx.lineTo(11, -20); ctx.closePath(); ctx.fill();
  }

  // Expressive eyes (vivid crimson terrified eyes when panicking!)
  const ex = Math.cos(pl.aim) * 2.5;
  const ey = Math.sin(pl.aim) * 1.5;
  ctx.fillStyle = pl.panicState !== 'none' ? '#ef4444' : '#111010';
  const eyeR = pl.panicState !== 'none' ? 2.6 : 1.7;
  ctx.beginPath();
  ctx.arc(-3 + ex, -15 + ey, eyeR, 0, Math.PI * 2);
  ctx.arc(3 + ex, -15 + ey, eyeR, 0, Math.PI * 2);
  ctx.fill();

  // Diegetic blood-crimson ink droplets when badly hurt (NO HP BAR!)
  if (pl.hp <= 2) {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.arc(-6, -2, 2.5, 0, Math.PI * 2); ctx.fill();
    if (pl.hp === 1) {
      ctx.beginPath(); ctx.arc(5, 4, 3, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Carrying the Heavy Magic Lamp OR Holding Iron Weapon + Charge Flare!
  if (pl.holdingLamp) {
    drawMagicLamp(ctx, Math.cos(pl.aim) * 16, -2 + Math.sin(pl.aim) * 10, time, true, 1);
  } else {
    // Charge Attack Vivid Flare Gathering on Weapon!
    if (pl.chargeTime > 0.12) {
      const pct = Math.min(1, pl.chargeTime / 0.72);
      const bx = Math.cos(pl.aim) * 18;
      const by = -4 + Math.sin(pl.aim) * 18;
      ctx.fillStyle = pct >= 1 ? 'rgba(239, 68, 68, 0.85)' : 'rgba(245, 158, 11, 0.65)';
      ctx.beginPath(); ctx.arc(bx, by, 5 + pct * 12, 0, Math.PI * 2); ctx.fill();
      if (pct >= 1) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(bx, by, 18 + Math.sin(time * 24) * 3, 0, Math.PI * 2); ctx.stroke();
      }
    }

    // Active Swing or Vivid Charge Slash Arc!
    if (pl.attackTimer > 0) {
      const p = 1 - pl.attackTimer / pl.attackDur;
      const sweep = pl.attackCharged ? 2.45 : 1.55;
      const reach = pl.attackCharged ? 66 : 46;
      const startA = pl.aim - sweep / 2;
      const curA = startA + sweep * Math.min(1, p * 1.4);

      ctx.save();
      ctx.strokeStyle = pl.attackCharged ? '#ef4444' : '#f8fafc';
      ctx.lineWidth = pl.attackCharged ? 12 : 6;
      ctx.lineCap = 'round';
      ctx.globalAlpha = Math.max(0, 1 - p * 0.85);
      ctx.beginPath();
      ctx.arc(0, -4, reach, startA, curA);
      ctx.stroke();

      if (pl.attackCharged) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, -4, reach - 6, startA, curA);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Crisp subtle player tag
  ctx.fillStyle = pl.panicState !== 'none' ? '#ef4444' : '#f5f0e6';
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 3;
  ctx.font = '800 11px monospace';
  ctx.textAlign = 'center';
  const lbl = pl.panicState === 'cling' ? `P${pl.id + 1} PANIC!` : pl.holdingLamp ? `P${pl.id + 1} [LAMP]` : `P${pl.id + 1}`;
  ctx.strokeText(lbl, 0, -37);
  ctx.fillText(lbl, 0, -37);

  ctx.restore();
}

// Hand-Inked Shadow Horrors (Stalker, Brute, Wraith, Mimic Doppelganger, Watcher, Sleeping Behemoth!)
export function drawInkEnemy(ctx, e, time, inLight) {
  ctx.save();
  ctx.translate(e.x, e.y);

  // 1. INK DOPPELGANGER (Disguised as a teammate until approached or hit!)
  if (e.type === 'mimic' && !e.mimicRevealed) {
    if (!inLight) {
      // Faint eerie pale outline beckoning from the dark edge!
      ctx.globalAlpha = 0.4;
    }
    const fakePl = {
      id: e.mimicTargetId || 0,
      x: 0, y: 0, vx: e.vx, vy: e.vy, aim: e.aim || 0,
      walkPhase: time * 2, hp: 5, knockedOut: false,
      holdingLamp: false, panicState: 'none', chargeTime: 0, attackTimer: 0,
      martyrHalo: false, panicWard: false,
    };
    drawInkPlayer(ctx, fakePl, time, Math.floor(time * 6));
    ctx.restore();
    return;
  }

  // 2. SLEEPING INK BEHEMOTH (Curled slumbering mass — hold LT to tiptoe past!)
  if (e.type === 'sleeper' && e.sleeping) {
    if (!inLight) { ctx.restore(); return; }
    const breath = 1 + Math.sin(time * 2.2 + e.id) * 0.06;
    ctx.scale(breath, 1 / breath);
    ctx.fillStyle = '#0c0b0b';
    ctx.strokeStyle = '#d6cfc2';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(0, 4, e.r * 1.15, e.r * 0.85, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Closed eyes & drifting ink sleep wisps
    ctx.strokeStyle = '#a8a29e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, 2); ctx.lineTo(-4, 2);
    ctx.moveTo(4, 2); ctx.lineTo(10, 2);
    ctx.stroke();
    ctx.fillStyle = '#a8a29e';
    ctx.font = 'italic 700 11px monospace';
    ctx.textAlign = 'center';
    const zy = -e.r - 4 - ((time * 16) % 16);
    ctx.fillText('zZz [LT: CREEP]', 0, zy);
    ctx.restore();
    return;
  }

  // Even outside the light, faint terrifying crimson eyes peer out from the black ink!
  if (!inLight) {
    const blink = Math.sin(time * 3 + e.x) > -0.88;
    if (blink) {
      ctx.fillStyle = e.type === 'watcher' ? 'rgba(245, 240, 230, 0.82)' : 'rgba(239, 68, 68, 0.72)';
      ctx.beginPath();
      ctx.arc(-5, -6, 2.5, 0, Math.PI * 2);
      ctx.arc(5, -6, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const r = e.r;
  const flash = e.hitFlash > 0;

  // 3. THE WATCHER (Tall gaunt pale-masked statue that freezes when stared at!)
  if (e.type === 'watcher') {
    ctx.fillStyle = flash ? '#ef4444' : '#0b0a0a';
    ctx.strokeStyle = e.frozen ? '#a8a29e' : '#f5f0e6';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-11, 20); ctx.lineTo(-7, -22); ctx.lineTo(7, -22); ctx.lineTo(11, 20);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Tall blank porcelain mask face
    ctx.fillStyle = '#f5f0e6';
    ctx.beginPath(); ctx.ellipse(0, -25, 9, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Hollow staring eyes (stone gray when frozen, piercing crimson when rushing!)
    ctx.fillStyle = e.frozen ? '#1c1917' : '#ef4444';
    ctx.beginPath();
    ctx.ellipse(-3.5, -26, 2, 3.5, 0, 0, Math.PI * 2);
    ctx.ellipse(3.5, -26, 2, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (e.frozen) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '800 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('WATCHED · FROZEN', 0, -44);
    }
    ctx.restore();
    return;
  }

  // Jagged quivering ink-blot body (Stalker / Brute / Wraith / Unmasked Mimic / Awakened Sleeper)
  ctx.fillStyle = flash ? '#ef4444' : '#090808';
  ctx.strokeStyle = (e.type === 'brute' || e.type === 'sleeper') ? '#e7e1d4' : '#3f3b38';
  ctx.lineWidth = (e.type === 'brute' || e.type === 'sleeper') ? 2.8 : 1.8;
  ctx.beginPath();
  const pts = (e.type === 'brute' || e.type === 'sleeper') ? 10 : 14;
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2 + time * (e.type === 'wraith' ? 1.8 : 0.7);
    const rr = r * (i % 2 === 0 ? 1.15 : 0.82) + Math.sin(time * 14 + i * 2) * 2.5;
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Armored Ink Brute / Awakened Behemoth horned mask (signals: use CHARGE ATTACK!)
  if (e.armored) {
    ctx.strokeStyle = '#f5f0e6';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, -10); ctx.lineTo(-22, -26);
    ctx.moveTo(14, -10); ctx.lineTo(22, -26);
    ctx.stroke();
  }

  // Unmasked Mimic jagged crimson grin!
  if (e.type === 'mimic' && e.mimicRevealed) {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-10, 5); ctx.lineTo(-5, 9); ctx.lineTo(0, 5); ctx.lineTo(5, 9); ctx.lineTo(10, 5);
    ctx.stroke();
  }

  // Vivid Blood-Crimson Glowing Eyes!
  ctx.shadowColor = '#ef4444';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(-6, -4, (e.type === 'brute' || e.type === 'sleeper') ? 4 : 3, 0, Math.PI * 2);
  ctx.arc(6, -4, (e.type === 'brute' || e.type === 'sleeper') ? 4 : 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  if (e.stun > 0) {
    ctx.fillStyle = '#facc15';
    ctx.font = '900 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STAGGERED!', 0, -r - 12);
  }

  ctx.restore();
}

// Private Dual-Monitor Hallucinations (Phantom Ink Hands, Fake Violet Clues, Shadow Glimpses)
export function drawHallucination(ctx, hal, time) {
  ctx.save();
  ctx.translate(hal.x, hal.y);
  ctx.globalAlpha = Math.min(0.92, hal.life * 1.4);

  if (hal.kind === 'hands') {
    // Sketchy grasping ink fingers clawing up out of the floorboards!
    ctx.strokeStyle = '#0c0b0b';
    ctx.lineWidth = 3;
    for (let f = -2; f <= 2; f++) {
      const sway = Math.sin(time * 9 + f) * 4;
      ctx.beginPath();
      ctx.moveTo(f * 5, 16);
      ctx.quadraticCurveTo(f * 7 + sway, 0, f * 6 + sway, -14 - Math.abs(f === 0 ? 6 : 2));
      ctx.stroke();
    }
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(0, 16, 18, 6, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (hal.kind === 'fakeClue') {
    // Flickering phantom violet clue scroll that dissolves into crimson moths when approached!
    const g = ctx.createRadialGradient(0, 0, 3, 0, 0, 34);
    g.addColorStop(0, 'rgba(168, 85, 247, 0.58)');
    g.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f5f0e6';
    ctx.strokeStyle = '#7e22ce';
    ctx.lineWidth = 2;
    ctx.fillRect(-11, -14, 22, 28);
    ctx.strokeRect(-11, -14, 22, 28);
  } else {
    // Brief crimson-eyed shadow glimpse!
    ctx.fillStyle = 'rgba(10, 9, 9, 0.78)';
    ctx.beginPath(); ctx.ellipse(0, 0, 14, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(-4, -8, 2.5, 0, Math.PI * 2);
    ctx.arc(4, -8, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
