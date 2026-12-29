// games/blastDynasty/sprites.js — High-Craft 2.5D 16-Bit Tileset Baker & Expressive Character Renderer

export const TILE = 48;

export const STAGE_THEMES = [
  {
    id: 'citadel',
    name: 'SUNLIT CITADEL',
    gimmick: 'CLASSIC TOURNAMENT ARENA',
    subtitle: 'Balanced castle courtyard with fluttering petals & glowing braziers',
    accent: '#f59e0b',
    floorA: '#3f7d44',
    floorB: '#366f3b',
    floorDetail: '#4e9153',
    pillarTop: '#b4c2d1',
    pillarSide: '#64748b',
    pillarRim: '#e2e8f0',
    softTop: '#c27b3c',
    softSide: '#8c4e1f',
    softLine: '#5c3111',
    wallColor: '#475569',
    bgGrad: ['#101c18', '#09110e'],
  },
  {
    id: 'factory',
    name: 'CONVEYOR FACTORY',
    gimmick: 'LIVE CONVEYOR BELTS MOVE BOMBS!',
    subtitle: 'Industrial foundry where live belts carry both players and ticking bombs',
    accent: '#fb923c',
    floorA: '#3b4252',
    floorB: '#323846',
    floorDetail: '#4c566a',
    pillarTop: '#d97706',
    pillarSide: '#78350f',
    pillarRim: '#fde68a',
    softTop: '#94a3b8',
    softSide: '#475569',
    softLine: '#1e293b',
    wallColor: '#334155',
    bgGrad: ['#1c120d', '#0f0907'],
  },
  {
    id: 'sanctuary',
    name: 'WARP SANCTUARY',
    gimmick: '4 LINKED TELEPORT PORTALS!',
    subtitle: 'Ancient mystic temple—step or kick bombs into runes to warp across the map',
    accent: '#a855f7',
    floorA: '#2e294e',
    floorB: '#262142',
    floorDetail: '#3f386b',
    pillarTop: '#9f7aea',
    pillarSide: '#553c9a',
    pillarRim: '#e9d5ff',
    softTop: '#805ad5',
    softSide: '#44337a',
    softLine: '#2d1e59',
    wallColor: '#3b2d66',
    bgGrad: ['#120c24', '#080512'],
  },
  {
    id: 'frostbite',
    name: 'FROSTBITE KEEP',
    gimmick: 'SLICK ICE + SPEED BOOST ARROWS!',
    subtitle: 'Crystal glacier courtyard with slippery ice footing and arrow dash pads',
    accent: '#38bdf8',
    floorA: '#1e4e6e',
    floorB: '#18425e',
    floorDetail: '#38bdf8',
    pillarTop: '#bae6fd',
    pillarSide: '#0284c7',
    pillarRim: '#f0f9ff',
    softTop: '#67e8f9',
    softSide: '#0891b2',
    softLine: '#164e63',
    wallColor: '#1e3a5f',
    bgGrad: ['#081929', '#040d17'],
  },
];

// Cache pre-baked offscreen tile canvases per theme for crisp 60fps performance
const tileCache = new Map();

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function getStageTiles(themeIdx) {
  if (tileCache.has(themeIdx)) return tileCache.get(themeIdx);
  const th = STAGE_THEMES[themeIdx] || STAGE_THEMES[0];

  // Floor tile A & B (checkerboard subtle courtyard texture)
  const bakeFloor = (base, alt) => {
    const c = makeCanvas(TILE, TILE);
    const g = c.getContext('2d');
    g.fillStyle = base;
    g.fillRect(0, 0, TILE, TILE);
    // Subtle stone/grass seam
    g.strokeStyle = 'rgba(0,0,0,0.12)';
    g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, TILE - 1, TILE - 1);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.fillRect(2, 2, TILE - 4, 2);
    // Tiny organic pixel flecks
    g.fillStyle = alt;
    g.globalAlpha = 0.25;
    g.fillRect(8, 12, 4, 3);
    g.fillRect(32, 34, 5, 3);
    g.fillRect(24, 18, 3, 3);
    g.globalAlpha = 1;
    return c;
  };

  // 2.5D Hard Pillar (chiseled top face + front vertical skirt + rivets)
  const hard = makeCanvas(TILE, TILE);
  {
    const g = hard.getContext('2d');
    const faceH = 34;
    // Lower vertical 2.5D skirt
    g.fillStyle = th.pillarSide;
    g.fillRect(0, faceH - 2, TILE, TILE - faceH + 2);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, TILE - 4, TILE, 4);
    // Top beveled cap
    g.fillStyle = th.pillarTop;
    g.fillRect(0, 0, TILE, faceH);
    // Top highlight rim & inner bevel
    g.fillStyle = th.pillarRim;
    g.fillRect(2, 2, TILE - 4, 4);
    g.fillRect(2, 2, 4, faceH - 4);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(2, faceH - 4, TILE - 4, 4);
    g.fillRect(TILE - 5, 2, 3, faceH - 4);
    // Inner architectural inset + 4 corner rivets
    g.strokeStyle = 'rgba(0,0,0,0.24)';
    g.lineWidth = 2;
    g.strokeRect(8, 7, TILE - 16, faceH - 14);
    g.fillStyle = th.pillarRim;
    for (const [rx, ry] of [[6, 5], [TILE - 9, 5], [6, faceH - 9], [TILE - 9, faceH - 9]]) {
      g.fillRect(rx, ry, 3, 3);
    }
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 1.5;
    g.strokeRect(0.75, 0.75, TILE - 1.5, TILE - 1.5);
  }

  // 2.5D Destructible Soft Block (detailed brickwork / crate with depth!)
  const soft = makeCanvas(TILE, TILE);
  {
    const g = soft.getContext('2d');
    const faceH = 35;
    // Front 2.5D face
    g.fillStyle = th.softSide;
    g.fillRect(1, faceH - 2, TILE - 2, TILE - faceH + 1);
    // Top face
    g.fillStyle = th.softTop;
    g.fillRect(1, 1, TILE - 2, faceH - 1);
    // Glossy top edge
    g.fillStyle = 'rgba(255,255,255,0.24)';
    g.fillRect(2, 2, TILE - 4, 3);
    // Brick / crate mortar lines
    g.fillStyle = th.softLine;
    g.fillRect(1, 12, TILE - 2, 2.5);
    g.fillRect(1, 24, TILE - 2, 2.5);
    g.fillRect(1, faceH - 2, TILE - 2, 2.5);
    g.fillRect(23, 1, 2.5, 11);
    g.fillRect(11, 14, 2.5, 10);
    g.fillRect(34, 14, 2.5, 10);
    g.fillRect(23, 26, 2.5, 9);
    g.fillRect(15, faceH, 2.5, TILE - faceH);
    g.fillRect(33, faceH, 2.5, TILE - faceH);
    // Outer outline
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 1.5;
    g.strokeRect(0.75, 0.75, TILE - 1.5, TILE - 1.5);
  }

  // Sudden Death metallic Pressure Block (crushes tiles!)
  const pressure = makeCanvas(TILE, TILE);
  {
    const g = pressure.getContext('2d');
    g.fillStyle = '#334155';
    g.fillRect(0, 32, TILE, 16);
    g.fillStyle = '#64748b';
    g.fillRect(0, 0, TILE, 34);
    g.fillStyle = '#cbd5e1';
    g.fillRect(2, 2, TILE - 4, 4);
    // Warning hazard diagonal stripe across pressure block
    g.fillStyle = '#eab308';
    g.fillRect(8, 12, TILE - 16, 10);
    g.fillStyle = '#0f172a';
    for (let x = 10; x < TILE - 12; x += 8) g.fillRect(x, 12, 4, 10);
    g.strokeStyle = '#0f172a';
    g.lineWidth = 2;
    g.strokeRect(1, 1, TILE - 2, TILE - 2);
  }

  const pack = {
    floorA: bakeFloor(th.floorA, th.floorDetail),
    floorB: bakeFloor(th.floorB, th.floorDetail),
    hard,
    soft,
    pressure,
  };
  tileCache.set(themeIdx, pack);
  return pack;
}

// Power-up tile badges (crisp beveled 16-bit SNES square tiles with glossy highlight!)
export const POWERUP_META = {
  FIRE:   { label: 'FIRE UP',    bg: '#dc2626', rim: '#fca5a5', glyph: '🔥', short: '+1 RANGE' },
  BOMB:   { label: 'BOMB UP',    bg: '#1d4ed8', rim: '#93c5fd', glyph: '💣', short: '+1 BOMB' },
  SPEED:  { label: 'SPEED',      bg: '#ca8a04', rim: '#fef08a', glyph: '⚡', short: 'FASTER' },
  KICK:   { label: 'KICK BOOTS', bg: '#059669', rim: '#6ee7b7', glyph: '🥾', short: 'KICK BOMBS' },
  GLOVE:  { label: 'POWER GLOVE',bg: '#7c3aed', rim: '#d8b4fe', glyph: '🧤', short: 'THROW [X]' },
  PIERCE: { label: 'PIERCE BOMB',bg: '#be123c', rim: '#fda4af', glyph: '💥', short: 'PIERCE WALLS' },
  REMOTE: { label: 'REMOTE',     bg: '#0891b2', rim: '#a5f3fc', glyph: '📡', short: 'DETONATE [B]' },
  SHIELD: { label: 'SHIELD',     bg: '#16a34a', rim: '#bbf7d0', glyph: '🛡️', short: '1-HIT ARMOR' },
  SKULL:  { label: 'SKULL CURSE',bg: '#3f3f46', rim: '#e4e4e7', glyph: '☠️', short: 'TAG TO PASS!' },
};

export function drawPowerupTile(ctx, x, y, kind, time) {
  const meta = POWERUP_META[kind] || POWERUP_META.FIRE;
  const bob = Math.sin(time * 5.5 + x * 0.1) * 3;
  const pulse = 1 + Math.sin(time * 7) * 0.04;

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(pulse, pulse);

  // Soft ground glow
  ctx.fillStyle = meta.bg;
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.arc(0, 4, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Classic SNES square beveled tile
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-16, -16, 32, 32, 7);
  ctx.fill();

  ctx.fillStyle = meta.bg;
  ctx.beginPath();
  ctx.roundRect(-14, -14, 28, 28, 5);
  ctx.fill();

  // Top glossy highlight bevel
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(-12, -13, 24, 6);

  ctx.strokeStyle = meta.rim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-14, -14, 28, 28, 5);
  ctx.stroke();

  // Animated diagonal sheen sweep
  const sweep = ((time * 1.4 + x * 0.02) % 2.4) - 0.5;
  if (sweep >= 0 && sweep <= 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-12 + sweep * 24, -13);
    ctx.lineTo(-18 + sweep * 24, 13);
    ctx.stroke();
  }

  ctx.font = '18px "Segoe UI Emoji", "Segoe UI Symbol", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(meta.glyph, 0, 1);
  ctx.restore();
}

// Expressive animated glossy bomb with sparking fuse!
export function drawBomb(ctx, x, y, bomb, time, liftZ = 0) {
  const urgency = Math.max(0, 1 - bomb.fuse / 2.6);
  const pulseFreq = 8 + urgency * 18;
  const sx = 1 + Math.sin(time * pulseFreq) * (0.06 + urgency * 0.08);
  const sy = 1 - Math.sin(time * pulseFreq) * (0.05 + urgency * 0.07);

  ctx.save();
  ctx.translate(x, y);

  // Soft ground shadow (stays on floor when thrown in the air!)
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 16 * Math.max(0.55, 1 - liftZ / 130), 7 * Math.max(0.55, 1 - liftZ / 130), 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, -liftZ);
  ctx.scale(sx, sy);

  // Bomb sphere gradient
  const r = 17;
  const isPierce = bomb.pierce;
  const isRemote = bomb.remote;
  const flashRed = urgency > 0.72 && Math.floor(time * 22) % 2 === 0;

  const grad = ctx.createRadialGradient(-6, -7, 2, 0, 0, r);
  if (flashRed) {
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.5, '#ef4444');
    grad.addColorStop(1, '#7f1d1d');
  } else if (isPierce) {
    grad.addColorStop(0, '#fda4af');
    grad.addColorStop(0.45, '#be123c');
    grad.addColorStop(1, '#4c0519');
  } else if (isRemote) {
    grad.addColorStop(0, '#67e8f9');
    grad.addColorStop(0.45, '#0e7490');
    grad.addColorStop(1, '#083344');
  } else {
    grad.addColorStop(0, '#64748b');
    grad.addColorStop(0.45, '#1e293b');
    grad.addColorStop(1, '#020617');
  }

  // Spikes if Pierce Bomb
  if (isPierce) {
    ctx.fillStyle = '#f43f5e';
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + time * 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r + 5), Math.sin(a) * (r + 5));
      ctx.lineTo(Math.cos(a - 0.25) * (r - 2), Math.sin(a - 0.25) * (r - 2));
      ctx.lineTo(Math.cos(a + 0.25) * (r - 2), Math.sin(a + 0.25) * (r - 2));
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Crisp glossy specular highlight
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.beginPath();
  ctx.ellipse(-6, -7, 5, 3, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // Remote antenna indicator or burning fuse!
  if (isRemote) {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = Math.floor(time * 10) % 2 === 0 ? '#fef08a' : '#ef4444';
    ctx.fillRect(-2, -r - 7, 4, 8);
  } else {
    // Metal fuse cap
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-4, -r - 3, 8, 5);
    // Curved fuse cord
    ctx.strokeStyle = '#d6d3d1';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -r - 3);
    ctx.quadraticCurveTo(8, -r - 12, 11, -r - 6);
    ctx.stroke();
    // Sputtering spark star
    const sp = 4 + Math.random() * 4;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(11, -r - 6, sp, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(11, -r - 6, sp * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// Expressive Chibi 16-bit Bomber character with spring antenna, feet animation, carrying pose, and facial emotions!
export function drawBomber(ctx, pl, time, inDanger = false) {
  ctx.save();
  ctx.translate(pl.x, pl.y);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 15, 16, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shield aura
  if (pl.shield) {
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = 'rgba(74, 222, 128, 0.14)';
    ctx.beginPath();
    ctx.arc(0, -4, 24 + Math.sin(time * 8) * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Skull Curse purple miasma aura
  if (pl.curse) {
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, -4, 23, time * 4, time * 4 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (pl.invuln > 0 && Math.floor(time * 20) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  const moving = Math.hypot(pl.vx, pl.vy) > 15;
  const bob = moving ? Math.abs(Math.sin(pl.walkPhase * 2)) * 3.5 : Math.sin(time * 4 + pl.id) * 1.2;
  const stride = moving ? Math.sin(pl.walkPhase * 2) * 5.5 : 0;

  ctx.translate(0, -bob);

  // Stubby animated boots
  ctx.fillStyle = pl.bootColor;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(-7, 11 + stride * 0.4, 6.5, 4.5, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(7, 11 - stride * 0.4, 6.5, 4.5, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Rounded tunic torso + belt
  ctx.fillStyle = pl.suitColor;
  ctx.beginPath();
  ctx.roundRect(-11, -3, 22, 15, 7);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-11, 4, 22, 3);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-3, 3.5, 6, 4); // belt buckle

  // Arms (raised overhead when carrying a bomb!)
  ctx.fillStyle = pl.handColor;
  if (pl.carrying) {
    ctx.beginPath(); ctx.arc(-13, -15, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(13, -15, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(-13, 3 + stride * 0.5, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(13, 3 - stride * 0.5, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // Iconic Glossy Bomber Helmet!
  const helmGrad = ctx.createRadialGradient(-5, -18, 2, 0, -13, 17);
  helmGrad.addColorStop(0, pl.helmetHi);
  helmGrad.addColorStop(0.65, pl.helmetColor);
  helmGrad.addColorStop(1, pl.helmetShadow);
  ctx.fillStyle = helmGrad;
  ctx.beginPath();
  ctx.ellipse(0, -13, 16, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Springy bobble antenna on top of helmet!
  const sway = Math.sin(time * 9 + pl.id) * 2.5 - (pl.vx * 0.015);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.quadraticCurveTo(sway * 0.5, -31, sway, -34);
  ctx.stroke();
  ctx.fillStyle = pl.bobbleColor;
  ctx.beginPath();
  ctx.arc(sway, -35, 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Face visor plate (shifts subtly toward facing direction!)
  const fx = pl.dirX * 3.5;
  const fy = pl.dirY * 2.2;
  ctx.fillStyle = '#fde6c4';
  ctx.beginPath();
  ctx.roundRect(-10.5 + fx, -18 + fy, 21, 11.5, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Expressive Eyes (stunned spirals, panic wide eyes, or classic confident vertical ovals!)
  if (pl.stunTimer > 0) {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    for (const ex of [-4.5, 4.5]) {
      ctx.beginPath();
      ctx.moveTo(ex - 2 + fx, -14.5 + fy); ctx.lineTo(ex + 2 + fx, -10.5 + fy);
      ctx.moveTo(ex + 2 + fx, -14.5 + fy); ctx.lineTo(ex - 2 + fx, -10.5 + fy);
      ctx.stroke();
    }
    // Orbiting cartoon stun stars
    for (let s = 0; s < 3; s++) {
      const a = time * 6 + (s * Math.PI * 2) / 3;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 14, -30 + Math.sin(a) * 4, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (inDanger) {
    // Wide-eyed panic!
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-4.5 + fx, -12.5 + fy, 3.6, 0, Math.PI * 2);
    ctx.arc(4.5 + fx, -12.5 + fy, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-4.5 + fx, -12.5 + fy, 1.5, 0, Math.PI * 2);
    ctx.arc(4.5 + fx, -12.5 + fy, 1.5, 0, Math.PI * 2);
    ctx.fill();
    // Sweat drop!
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(13, -21, 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Classic Super Bomberman expressive vertical oval eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(-4.5 + fx, -12.5 + fy, 2.2, 4.2, 0, 0, Math.PI * 2);
    ctx.ellipse(4.5 + fx, -12.5 + fy, 2.2, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-5.3 + fx, -15 + fy, 1.5, 2);
    ctx.fillRect(3.7 + fx, -15 + fy, 1.5, 2);
  }

  // Carried bomb held aloft over helmet!
  if (pl.carrying) {
    drawBomb(ctx, 0, -34, pl.carrying, time, 0);
  }

  // Crisp player badge tag (P1 / P2 / CPU)
  ctx.globalAlpha = 1;
  ctx.fillStyle = pl.tagColor;
  ctx.font = '900 10px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(pl.label, 0, pl.carrying ? -57 : -44);

  ctx.restore();
}

// Draw live expressive portrait for Dual-Monitor side HUD!
export function drawPortrait(ctx, x, y, size, pl, time, inDanger) {
  ctx.save();
  ctx.translate(x, y);
  // Circular portrait medallion
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.beginPath();
  ctx.arc(0, 0, size, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = inDanger ? '#ef4444' : pl.tagColor;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, size - 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.scale(size / 22, size / 22);
  ctx.translate(0, 14);
  if (!pl.alive) {
    ctx.globalAlpha = 0.45;
  }
  const clone = { ...pl, x: 0, y: 0, vx: 0, vy: 0, carrying: null, invuln: 0, dirX: 0, dirY: 0.4, label: '' };
  drawBomber(ctx, clone, time, inDanger);
  ctx.restore();
  ctx.restore();
}
