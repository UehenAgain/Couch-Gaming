// games/crumbBandits/art.js — Cozy Midnight Storybook-Cartoon Bakery, Truck, Raccoons & Pest Control Art

import { MAP_W, MAP_H, BAKERY_RIGHT, BACK_DOOR, WALLS, TRUCK, VENTS, HIDE_SPOTS, FLOUR_ZONES } from './map.js';

let floorBaked = null;

// Pre-bake cozy bakery checkered tile + moonlit outdoor alley asphalt for buttery 60fps rendering!
export function getBakeryBackdrop() {
  if (floorBaked) return floorBaked;
  const c = document.createElement('canvas');
  c.width = MAP_W;
  c.height = MAP_H;
  const g = c.getContext('2d');

  // Moonlit outdoor alley asphalt (right side)
  g.fillStyle = '#1b2333';
  g.fillRect(BAKERY_RIGHT, 40, MAP_W - BAKERY_RIGHT - 40, MAP_H - 80);
  // Subtle alley paving seams & curb line
  g.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  g.lineWidth = 2;
  for (let y = 80; y < MAP_H - 60; y += 64) {
    g.beginPath(); g.moveTo(BAKERY_RIGHT, y); g.lineTo(MAP_W - 44, y); g.stroke();
  }
  g.fillStyle = '#334155';
  g.fillRect(BAKERY_RIGHT, 68, 22, MAP_H - 136); // stone loading curb

  // Cozy Midnight Bakery interior floor (warm cream & soft terracotta/slate checkerboard!)
  const tile = 44;
  for (let y = 68; y < MAP_H - 68; y += tile) {
    for (let x = 68; x < BAKERY_RIGHT - 28; x += tile) {
      const alt = ((Math.floor(x / tile) + Math.floor(y / tile)) % 2) === 0;
      const isShowcase = y >= 610;
      if (isShowcase) {
        g.fillStyle = alt ? '#d6c5ae' : '#9c6644';
      } else {
        g.fillStyle = alt ? '#c9bfa9' : '#b2a68f';
      }
      g.fillRect(x, y, tile, tile);
      g.strokeStyle = 'rgba(40, 28, 18, 0.09)';
      g.lineWidth = 1;
      g.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
    }
  }

  // Soft moonlight slanting in from the front storefront windows (South)
  const moonGrad = g.createLinearGradient(0, MAP_H - 68, 0, MAP_H - 270);
  moonGrad.addColorStop(0, 'rgba(147, 197, 253, 0.24)');
  moonGrad.addColorStop(1, 'rgba(147, 197, 253, 0)');
  g.fillStyle = moonGrad;
  g.fillRect(80, MAP_H - 270, BAKERY_RIGHT - 120, 202);

  // Back Service Door mat
  g.fillStyle = '#78350f';
  g.fillRect(BAKERY_RIGHT - 34, 434, 44, 112);
  g.strokeStyle = '#fbbf24';
  g.lineWidth = 2;
  g.strokeRect(BAKERY_RIGHT - 31, 437, 38, 106);

  // Room labels painted softly on floor for quick callouts
  g.fillStyle = 'rgba(30, 24, 20, 0.22)';
  g.font = '900 18px "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.fillText('PANTRY', 235, 405);
  g.fillText('BAKING KITCHEN', 610, 445);
  g.fillText('COOKIE SHOWCASE', 520, 865);
  g.fillStyle = 'rgba(226, 232, 240, 0.22)';
  g.fillText('OUTSIDE ALLEY', 1245, 865);

  floorBaked = c;
  return c;
}

export function drawWallsAndFurniture(ctx) {
  for (const b of WALLS) {
    // Ground drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(b.x + 5, b.y + 7, b.w, b.h);

    if (b.style === 'outer' || b.style === 'wall') {
      ctx.fillStyle = b.style === 'outer' ? '#3f2d21' : '#5c4033';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#7f5539';
      ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, 6);
      ctx.strokeStyle = '#1f140d';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    } else if (b.style === 'fence') {
      ctx.fillStyle = '#475569';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    } else if (b.style === 'ovenBlock') {
      // Warm terracotta brick oven block
      ctx.fillStyle = '#9a3412';
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 8); ctx.fill();
      ctx.fillStyle = '#c2410c';
      ctx.fillRect(b.x + 6, b.y + 6, b.w - 12, 16);
      ctx.fillStyle = '#1c1917';
      ctx.beginPath(); ctx.roundRect(b.x + 26, b.y + 28, b.w - 52, 32, 10); ctx.fill();
      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    } else if (b.style === 'displayCase') {
      // Glass bakery pastry case
      ctx.fillStyle = '#78350f';
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 6); ctx.fill();
      ctx.fillStyle = 'rgba(186, 230, 253, 0.42)';
      ctx.fillRect(b.x + 6, b.y + 6, b.w - 12, b.h - 14);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x + 6, b.y + 6, b.w - 12, b.h - 14);
    } else {
      // Wood bakery prep counter
      ctx.fillStyle = '#b08968';
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 6); ctx.fill();
      ctx.fillStyle = '#ddb892';
      ctx.fillRect(b.x + 4, b.y + 4, b.w - 8, 12);
      ctx.strokeStyle = '#5c4033';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    }
  }
}

export function drawFlourZones(ctx) {
  for (const fz of FLOUR_ZONES) {
    ctx.save();
    ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
    ctx.beginPath();
    ctx.arc(fz.x, fz.y, fz.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(fz.x - 14, fz.y + 8, fz.r * 0.55, 0, Math.PI * 2);
    ctx.arc(fz.x + 18, fz.y - 10, fz.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawHideSpots(ctx, raccoons, isCatcherView, strobeTimer) {
  for (const hs of HIDE_SPOTS) {
    const occupant = raccoons.find((r) => r.state === 'hiding' && r.hideId === hs.id);
    ctx.save();
    ctx.translate(hs.x, hs.y);

    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(3, 12, 22, 10, 0, 0, Math.PI * 2); ctx.fill();

    if (hs.kind === 'barrel') {
      ctx.fillStyle = '#a16207';
      ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#451a03'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
    } else if (hs.kind === 'oven') {
      ctx.fillStyle = '#451a03';
      ctx.beginPath(); ctx.roundRect(-22, -18, 44, 36, 8); ctx.fill();
      ctx.fillStyle = '#1c1917';
      ctx.beginPath(); ctx.arc(0, 2, 13, Math.PI, Math.PI * 2); ctx.lineTo(13, 14); ctx.lineTo(-13, 14); ctx.closePath(); ctx.fill();
    } else if (hs.kind === 'table') {
      ctx.fillStyle = '#92400e';
      ctx.beginPath(); ctx.roundRect(-28, -18, 56, 36, 6); ctx.fill();
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2; ctx.stroke();
    } else if (hs.kind === 'cart') {
      ctx.fillStyle = '#64748b';
      ctx.beginPath(); ctx.roundRect(-24, -16, 48, 32, 6); ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-18, -10, 36, 20);
    } else {
      // Trash / Flour Bin
      ctx.fillStyle = '#334155';
      ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2.5; ctx.stroke();
    }

    // Raccoons on Monitor 2 see who's hiding inside; Pest Control ONLY sees eye glint during Flashlight Strobe!
    if (occupant && (!isCatcherView || strobeTimer > 0)) {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(-5, -2, 3, 0, Math.PI * 2);
      ctx.arc(5, -2, 3, 0, Math.PI * 2);
      ctx.fill();
      if (!isCatcherView) {
        ctx.fillStyle = occupant.color;
        ctx.font = '900 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(occupant.label, 0, -26);
      }
    } else if (!isCatcherView) {
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '700 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('HIDE [B]', 0, 30);
    }
    ctx.restore();
  }
}

export function drawVentNetwork(ctx, st, isCatcherView) {
  // X-ray metallic air vent duct lines ONLY visible on Monitor 2 (Raccoons)!
  if (!isCatcherView) {
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    const drawn = new Set();
    for (const v of VENTS) {
      for (const lid of v.links) {
        const key = v.id < lid ? `${v.id}-${lid}` : `${lid}-${v.id}`;
        if (drawn.has(key)) continue;
        drawn.add(key);
        const o = VENTS[lid];
        ctx.beginPath(); ctx.moveTo(v.x, v.y); ctx.lineTo(o.x, o.y); ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    drawn.clear();
    for (const v of VENTS) {
      for (const lid of v.links) {
        const key = v.id < lid ? `${v.id}-${lid}` : `${lid}-${v.id}`;
        if (drawn.has(key)) continue;
        drawn.add(key);
        const o = VENTS[lid];
        ctx.beginPath(); ctx.moveTo(v.x, v.y); ctx.lineTo(o.x, o.y); ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Vent Grates (visible to everyone; shows heavy bolted Steel Clamp if Pest Control locked it!)
  for (const v of VENTS) {
    const cl = st.ventClamps[v.id];
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.roundRect(-20, -20, 40, 40, 5); ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Vent slats
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    for (let sy = -11; sy <= 11; sy += 7) {
      ctx.beginPath(); ctx.moveTo(-14, sy); ctx.lineTo(14, sy); ctx.stroke();
    }

    if (cl && cl.clamped) {
      // Heavy crimson/steel bolted Vent Clamp!
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-18, -18); ctx.lineTo(18, 18);
      ctx.moveTo(18, -18); ctx.lineTo(-18, 18);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();

      // Unscrewing progress ring!
      if (cl.unscrew > 0) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + cl.unscrew * Math.PI * 2);
        ctx.stroke();
      }
      if (!isCatcherView) {
        ctx.fillStyle = '#fca5a5';
        ctx.font = '900 9.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('CLAMPED [HOLD A]', 0, 31);
      }
    } else if (!isCatcherView) {
      ctx.fillStyle = '#7dd3fc';
      ctx.font = '800 9.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('VENT [A]', 0, 31);
    }
    ctx.restore();
  }
}

export function drawBackDoor(ctx, doorBroom, isCatcherView, time) {
  const d = BACK_DOOR;
  ctx.save();

  if (doorBroom.jammed) {
    const rattle = doorBroom.shakeAnim > 0 ? Math.sin(time * 75) * 5 * doorBroom.shakeAnim : 0;
    ctx.translate(rattle, 0);

    // Closed heavy wooden bakery service door
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 3;
    ctx.fillRect(d.x + 2, d.y, d.w - 4, d.h);
    ctx.strokeRect(d.x + 2, d.y, d.w - 4, d.h);

    // Chunky wooden BROOM wedged diagonally across the door handle!
    ctx.save();
    ctx.translate(d.cx, d.cy);
    ctx.rotate(-0.32 + rattle * 0.03);
    // Wooden handle shaft
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-5, -54, 10, 86, 4); ctx.fill(); ctx.stroke();
    // Golden straw broom bristles!
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(-14, 30); ctx.lineTo(14, 30); ctx.lineTo(19, 54); ctx.lineTo(-19, 54);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-13, 28, 26, 6); // red broom binding band
    ctx.restore();

    // Shake-to-free progress bar!
    const pct = Math.min(1, doorBroom.shakes / 4);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(d.cx - 42, d.y - 24, 84, 10);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(d.cx - 40, d.y - 22, 80 * pct, 6);

    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 3;
    ctx.font = '900 11px monospace';
    ctx.textAlign = 'center';
    const txt = isCatcherView ? 'BROOM JAMMED! [MASH A]' : 'DOOR JAMMED!';
    ctx.strokeText(txt, d.cx, d.y - 30);
    ctx.fillText(txt, d.cx, d.y - 30);
  } else {
    // Open service doorway threshold + hint for raccoons when broom is ready!
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(d.x + 4, d.y + 4, d.w - 8, d.h - 8);
    ctx.setLineDash([]);

    // Fallen broom clattering on floor briefly after being shaken loose
    if (doorBroom.fallTimer > 0) {
      ctx.save();
      ctx.translate(d.cx - 34, d.cy + 18);
      ctx.rotate(1.1 + (1.4 - doorBroom.fallTimer) * 0.4);
      ctx.globalAlpha = Math.min(1, doorBroom.fallTimer);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(-4, -36, 8, 56);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-12, 18, 24, 18);
      ctx.restore();
    }

    if (!isCatcherView && doorBroom.cd <= 0) {
      ctx.fillStyle = '#fde68a';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 3;
      ctx.font = '900 10px monospace';
      ctx.textAlign = 'center';
      ctx.strokeText('BROOM JAM [A]', d.cx, d.y - 10);
      ctx.fillText('BROOM JAM [A]', d.cx, d.y - 10);
    }
  }
  ctx.restore();
}

export function drawPestControlTruck(ctx, st, time) {
  const t = TRUCK;
  ctx.save();

  // Rear loading & rescue drop zone
  const cz = t.cageZone;
  ctx.strokeStyle = st.catcher.carryingId >= 0 ? '#facc15' : 'rgba(250, 204, 21, 0.35)';
  ctx.lineWidth = st.catcher.carryingId >= 0 ? 3.5 : 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath(); ctx.arc(cz.x, cz.y, cz.r, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);

  // Truck ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.roundRect(t.x + 8, t.y + 10, t.w, t.h, 16); ctx.fill();

  // Truck Bed (Left/Rear half facing the bakery back door — holds Wire Cages!)
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(t.x, t.y, t.w, t.h, 14); ctx.fill(); ctx.stroke();

  // Truck Cab (top/north end)
  ctx.fillStyle = '#1e3a8a';
  ctx.beginPath(); ctx.roundRect(t.x + 8, t.y + 10, t.w - 16, 74, 10); ctx.fill();
  ctx.fillStyle = '#bae6fd';
  ctx.beginPath(); ctx.roundRect(t.x + 18, t.y + 18, t.w - 36, 32, 6); ctx.fill(); // windshield

  // Flashing Amber Roof Beacon!
  const beaconOn = Math.floor(time * 6) % 2 === 0;
  ctx.fillStyle = beaconOn ? '#f59e0b' : '#78350f';
  ctx.beginPath(); ctx.arc(t.x + t.w / 2, t.y + 66, 9, 0, Math.PI * 2); ctx.fill();
  if (beaconOn) {
    const g = ctx.createRadialGradient(t.x + t.w / 2, t.y + 66, 4, t.x + t.w / 2, t.y + 66, 56);
    g.addColorStop(0, 'rgba(245, 158, 11, 0.5)');
    g.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(t.x + t.w / 2, t.y + 66, 56, 0, Math.PI * 2); ctx.fill();
  }

  // "PEST CONTROL" stripe + Wire Cage Bay in rear bed!
  ctx.fillStyle = '#eab308';
  ctx.fillRect(t.x + 8, t.y + 92, t.w - 16, 22);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PEST CONTROL TRUCK', t.x + t.w / 2, t.y + 107);

  // Cage enclosure bay
  const bayX = t.x + 14;
  const bayY = t.y + 122;
  const bayW = t.w - 28;
  const bayH = 132;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(bayX, bayY, bayW, bayH);

  // Draw Caged Raccoons rattling inside the truck bed!
  const caged = st.raccoons.filter((r) => r.state === 'caged');
  caged.forEach((rc, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const rx = bayX + 36 + col * 72 + Math.sin(time * 16 + idx) * 2;
    const ry = bayY + 38 + row * 58;
    drawRaccoonMini(ctx, rx, ry, rc, time);
  });

  // Wire cage bars over bay
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.strokeRect(bayX, bayY, bayW, bayH);
  for (let bx = bayX + 18; bx < bayX + bayW; bx += 18) {
    ctx.beginPath(); ctx.moveTo(bx, bayY); ctx.lineTo(bx, bayY + bayH); ctx.stroke();
  }

  // Rescue progress ring if a raccoon is unlocking the truck cages!
  if (st.truckRescueProgress > 0) {
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cz.x, cz.y, 38, -Math.PI / 2, -Math.PI / 2 + st.truckRescueProgress * Math.PI * 2);
    ctx.stroke();
  }

  if (caged.length > 0) {
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`CAGED: ${caged.length}  (RESCUE [HOLD A])`, cz.x, cz.y + 52);
  } else {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '800 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('DROP CAGE ZONE', cz.x, cz.y + 50);
  }
  ctx.restore();
}

export function drawCookie(ctx, ck, time) {
  if (ck.eaten) return;
  ctx.save();
  ctx.translate(ck.x, ck.y);

  // Baking tray parchment
  ctx.fillStyle = '#e2e8f0';
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-18, -14, 36, 28, 5); ctx.fill(); ctx.stroke();

  // Golden glow for Sugar-Rush cookies!
  if (ck.golden) {
    const pulse = 1 + Math.sin(time * 7) * 0.14;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
    ctx.beginPath(); ctx.arc(0, 0, 22 * pulse, 0, Math.PI * 2); ctx.fill();
  }

  // Cookie disc (shrinks as it gets nibbled!)
  const rem = Math.max(0.25, 1 - ck.biteProgress);
  ctx.fillStyle = ck.golden ? '#facc15' : '#b45309';
  ctx.beginPath(); ctx.arc(0, 0, 12 * rem, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ck.golden ? '#fef08a' : '#78350f';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Chocolate chips or frosting swirl
  ctx.fillStyle = ck.golden ? '#f472b6' : '#29170b';
  ctx.beginPath();
  ctx.arc(-4 * rem, -3 * rem, 2.2, 0, Math.PI * 2);
  ctx.arc(4 * rem, -2 * rem, 2.2, 0, Math.PI * 2);
  ctx.arc(0, 4 * rem, 2.2, 0, Math.PI * 2);
  ctx.fill();

  if (ck.biteProgress > 0) {
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 19, -Math.PI / 2, -Math.PI / 2 + ck.biteProgress * Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// Expressive Masked Raccoon Bandit with twitching striped tail!
export function drawRaccoon(ctx, rc, time, isActiveControlled = false) {
  ctx.save();
  ctx.translate(rc.x, rc.y);

  // Active controlled highlight ring (super clear when switching between your 2 raccoons!)
  if (isActiveControlled) {
    ctx.strokeStyle = rc.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 4, 22 + Math.sin(time * 8) * 1.5, 0, Math.PI * 2); ctx.stroke();
  }

  // Sugar Rush rainbow glow!
  if (rc.sugarRush > 0) {
    ctx.strokeStyle = `hsl(${(time * 360) % 360}, 95%, 62%)`;
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, 0, 25, 0, Math.PI * 2); ctx.stroke();
  }

  // Snared in a net trap!
  if (rc.snaredTimer > 0) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-18, -18, 36, 36);
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(0, 12, 15, 6, 0, 0, Math.PI * 2); ctx.fill();

  const wag = Math.sin(time * (Math.hypot(rc.vx, rc.vy) > 20 ? 18 : 6) + rc.id) * 0.35;
  const chubby = rc.chubbyTimer > 0 ? 1.18 : 1.0;

  ctx.save();
  ctx.rotate(rc.aim);

  // Bushy striped raccoon tail wagging behind!
  ctx.save();
  ctx.rotate(wag);
  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(-18, 0, 11, 5.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-23, -4.5, 3.5, 9);
  ctx.fillRect(-16, -4.5, 3.5, 9);
  ctx.restore();

  // Plump furry body (extra chubby right after eating a cookie!)
  ctx.scale(chubby, chubby);
  ctx.fillStyle = '#94a3b8';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(-1, 0, 14, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // Little scarf/bandana in player color!
  ctx.fillStyle = rc.color;
  ctx.beginPath(); ctx.arc(5, 0, 9.5, -1.2, 1.2); ctx.fill();

  // Cute ears
  ctx.fillStyle = '#475569';
  ctx.beginPath(); ctx.arc(5, -10, 4.5, 0, Math.PI * 2); ctx.arc(5, 10, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // Pointy snout + ICONIC BLACK BANDIT MASK!
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath(); ctx.ellipse(10, 0, 9, 8.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath(); ctx.ellipse(10, -4, 3.5, 3.2, 0, 0, Math.PI * 2); ctx.ellipse(10, 4, 3.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
  // Bright mischievous eyes & little black nose
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(11, -4, 1.4, 0, Math.PI * 2); ctx.arc(11, 4, 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#020617';
  ctx.beginPath(); ctx.arc(18, 0, 2.6, 0, Math.PI * 2); ctx.fill();

  ctx.restore();

  // Player & Raccoon tag
  ctx.fillStyle = rc.color;
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 3;
  ctx.font = '900 10px monospace';
  ctx.textAlign = 'center';
  const lbl = rc.state === 'vent' ? `${rc.label} (VENT)` : rc.label;
  ctx.strokeText(lbl, 0, -22);
  ctx.fillText(lbl, 0, -22);
  ctx.restore();
}

function drawRaccoonMini(ctx, x, y, rc, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-9, -4, 18, 6);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(-4, -1, 2, 0, Math.PI * 2); ctx.arc(4, -1, 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = rc.color;
  ctx.font = '900 9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(rc.label, 0, 20);
  ctx.restore();
}

// Grumbling Mustachioed Pest Control Guy with Catch-Net & Squirming Bag!
export function drawPestControl(ctx, pc, time) {
  ctx.save();
  ctx.translate(pc.x, pc.y);

  // Flour blind cloud over his face!
  if (pc.blindTimer > 0) {
    ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.beginPath(); ctx.arc(0, 0, 28 + Math.sin(time * 16) * 3, 0, Math.PI * 2); ctx.fill();
  }

  ctx.fillStyle = 'rgba(0,0,0,0.36)';
  ctx.beginPath(); ctx.ellipse(0, 14, 18, 8, 0, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.rotate(pc.aim);

  // Heavy Coveralls shoulders
  ctx.fillStyle = '#1e40af';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(-13, -17, 26, 34, 9); ctx.fill(); ctx.stroke();

  // Catch-Net pole & hoop (lunges forward on Net Swipe!)
  const lunge = pc.lungeTimer > 0 ? 18 : 0;
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(8, 12); ctx.lineTo(30 + lunge, 8); ctx.stroke();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
  ctx.beginPath(); ctx.arc(38 + lunge, 6, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // Squirming captured raccoon bag slung over shoulder when carrying to the Truck!
  if (pc.carryingId >= 0) {
    const wig = Math.sin(time * 24) * 3;
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(-10 + wig, -14, 13, 10, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // Head + Pest Control Cap + Bushy Mustache
  ctx.fillStyle = '#fed7aa';
  ctx.beginPath(); ctx.arc(2, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Cap brim facing forward
  ctx.fillStyle = '#eab308';
  ctx.beginPath(); ctx.arc(0, 0, 10.5, Math.PI * 0.55, Math.PI * 1.45); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(6, -8, 9, 16);
  // Mustache
  ctx.fillStyle = '#451a03';
  ctx.fillRect(10, -7, 4, 14);

  ctx.restore();

  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 3;
  ctx.font = '900 10.5px monospace';
  ctx.textAlign = 'center';
  ctx.strokeText(pc.carryingId >= 0 ? 'HAULING TO TRUCK!' : 'PEST CONTROL', 0, -26);
  ctx.fillText(pc.carryingId >= 0 ? 'HAULING TO TRUCK!' : 'PEST CONTROL', 0, -26);
  ctx.restore();
}
