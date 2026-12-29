// games/inkLantern/world.js — 4-Region Shifting World Generator, Deduction Puzzle, Moral Dilemmas & 2D Raycasted Shadows

export const WORLD_W = 1520;
export const WORLD_H = 1000;

export const SIGILS = [
  { id: 'OWL', name: 'THE OWL', glyph: '🦉', desc: 'Carved wings watching the dark' },
  { id: 'CRESCENT', name: 'THE CRESCENT', glyph: '🌙', desc: 'A pale horn cut into black stone' },
  { id: 'CROWN', name: 'THE CROWN', glyph: '👑', desc: 'Three iron spikes dipped in ash' },
];

export const DIRECTIONS = ['NORTH', 'EAST', 'WEST'];

// Secret Hidden Agendas (inspired by Hidden Agenda — private motive revealed at Dawn!)
export const HIDDEN_AGENDAS = [
  { id: 'lampbearer', name: 'THE LAMPBEARER', desc: 'Be holding the Eternal Lamp when the True Exit opens.' },
  { id: 'saint',      name: 'THE PURE HEART', desc: 'Choose Compassion / Loyalty / Sacrifice at every Crossroad.' },
  { id: 'saboteur',   name: 'THE FALSE PROPHET', desc: 'Trigger at least ONE False Exit Gate in the Courtyard.' },
  { id: 'lonewolf',   name: 'THE SELFISH SHADOW', desc: 'Pick the Selfish/Secret option at 2+ Moral Crossroads.' },
  { id: 'guardian',   name: 'THE IRON WARDEN', desc: 'Revive a downed ally OR shatter an Armored/Sleeping horror.' },
  { id: 'fearless',   name: 'THE UNSHAKEN', desc: 'Reach the Dawn without suffering a single Panic Attack.' },
];

export function dealHiddenAgendas(playerCount) {
  const pool = [...HIDDEN_AGENDAS].sort(() => Math.random() - 0.5);
  return Array.from({ length: playerCount }, (_, i) => ({ ...pool[i % pool.length], fulfilled: false }));
}

// 3 Secret Individual Moral Crossroads (one per journey region!)
export const MORAL_DILEMMAS = [
  {
    id: 'keeper',
    title: 'THE BOUND LANTERN-KEEPER',
    prompt: 'A weeping phantom in chains begs for a breath of your Lamp’s warmth in exchange for guiding you forward.',
    optA: {
      key: 'A',
      label: 'SHARE THE LIGHT',
      sub: 'Compassion: reveals the path to the next Clue, but dims the Lamp briefly',
      color: '#10b981',
      moral: 1,
    },
    optB: {
      key: 'B',
      label: 'STEAL ITS WARD',
      sub: 'Selfish: grants YOU a 1-hit Panic Ward — if ALL steal, spirits swarm!',
      color: '#ef4444',
      moral: -1,
    },
  },
  {
    id: 'mirror',
    title: 'THE CRACKED SILVER MIRROR',
    prompt: 'A voice inside the mirror offers to whisper a secret shortcut ONLY to whoever gazes in — plunging the others into brief blindness.',
    optA: {
      key: 'A',
      label: 'SHATTER THE MIRROR',
      sub: 'Loyalty: keeps the whole party safe and steadies everyone’s nerves',
      color: '#10b981',
      moral: 1,
    },
    optB: {
      key: 'B',
      label: 'LISTEN ALONE',
      sub: 'Secrecy: YOU gain permanent haste — but trigger a 3s darkness surge for all!',
      color: '#ef4444',
      moral: -1,
    },
  },
  {
    id: 'chain',
    title: 'THE RUSTED CATACOMB CHAIN',
    prompt: 'The heavy iron portcullis ahead is jammed. Someone must step outside the light to pull the lever while the others watch.',
    optA: {
      key: 'A',
      label: 'STEP INTO THE DARK',
      sub: 'Sacrifice: volunteers earn an emerald Martyr Halo (panic immunity at the Exit)',
      color: '#10b981',
      moral: 1,
    },
    optB: {
      key: 'B',
      label: 'PUSH ANOTHER FORWARD',
      sub: 'Cowardice: stay safely by the Lamp — if NOBODY steps up, shadows ambush all!',
      color: '#ef4444',
      moral: -1,
    },
  },
];

export const REGIONS = [
  {
    idx: 0,
    name: 'THE WEEPING WOODS',
    subtitle: 'Chapter I · Gnarled Ink Pines & Iron Trail',
    kind: 'woods',
    spawn: { x: 170, y: 500 },
    waystone: { x: 1350, y: 500 },
    cluePos: { x: 820, y: 210 },
    shrinePos: { x: 960, y: 760 },
    obstacles: [
      // Gnarled tree clusters & crooked iron fence segments
      { x: 340, y: 170, w: 72, h: 72, style: 'tree' },
      { x: 370, y: 720, w: 78, h: 78, style: 'tree' },
      { x: 600, y: 390, w: 84, h: 84, style: 'tree' },
      { x: 640, y: 110, w: 66, h: 66, style: 'tree' },
      { x: 670, y: 790, w: 74, h: 74, style: 'tree' },
      { x: 920, y: 310, w: 150, h: 28, style: 'fence' },
      { x: 930, y: 540, w: 76, h: 76, style: 'tree' },
      { x: 1140, y: 210, w: 72, h: 72, style: 'tree' },
      { x: 1150, y: 720, w: 74, h: 74, style: 'tree' },
      { x: 460, y: 540, w: 120, h: 26, style: 'fence' },
    ],
    enemySpawns: [
      { x: 740, y: 260, type: 'stalker' },
      { x: 860, y: 690, type: 'mimic' },
      { x: 1180, y: 450, type: 'stalker' },
      { x: 1080, y: 620, type: 'stalker' },
    ],
  },
  {
    idx: 1,
    name: 'THE HOLLOW MANOR',
    subtitle: 'Chapter II · Creaking Floorboards, Watchers & Sleeping Beasts',
    kind: 'manor',
    spawn: { x: 150, y: 500 },
    waystone: { x: 1360, y: 500 },
    cluePos: { x: 760, y: 820 },
    shrinePos: { x: 760, y: 180 },
    obstacles: [
      // Victorian hallway walls & tall bookshelves casting razor shadows
      { x: 330, y: 120, w: 40, h: 270, style: 'bookcase' },
      { x: 330, y: 610, w: 40, h: 270, style: 'bookcase' },
      { x: 560, y: 340, w: 190, h: 38, style: 'wall' },
      { x: 560, y: 622, w: 190, h: 38, style: 'wall' },
      { x: 890, y: 240, w: 40, h: 200, style: 'bookcase' },
      { x: 890, y: 560, w: 40, h: 200, style: 'bookcase' },
      { x: 1120, y: 120, w: 40, h: 250, style: 'wall' },
      { x: 1120, y: 630, w: 40, h: 250, style: 'wall' },
      { x: 710, y: 470, w: 96, h: 60, style: 'table' },
    ],
    enemySpawns: [
      { x: 620, y: 220, type: 'watcher' },
      { x: 640, y: 780, type: 'sleeper' },
      { x: 1020, y: 480, type: 'stalker' },
      { x: 1220, y: 360, type: 'brute' },
      { x: 1220, y: 650, type: 'stalker' },
    ],
  },
  {
    idx: 2,
    name: 'THE SUNKEN CATACOMBS',
    subtitle: 'Chapter III · Carved Sarcophagi, Mimics & Slumbering Horrors',
    kind: 'catacombs',
    spawn: { x: 150, y: 500 },
    waystone: { x: 1360, y: 500 },
    cluePos: { x: 1060, y: 190 },
    shrinePos: { x: 540, y: 780 },
    obstacles: [
      // Heavy crypt pillars & stone sarcophagi
      { x: 340, y: 260, w: 92, h: 56, style: 'tomb' },
      { x: 340, y: 680, w: 92, h: 56, style: 'tomb' },
      { x: 580, y: 160, w: 72, h: 72, style: 'pillar' },
      { x: 580, y: 460, w: 72, h: 72, style: 'pillar' },
      { x: 820, y: 280, w: 110, h: 58, style: 'tomb' },
      { x: 820, y: 660, w: 110, h: 58, style: 'tomb' },
      { x: 1080, y: 450, w: 76, h: 96, style: 'pillar' },
      { x: 1180, y: 740, w: 96, h: 56, style: 'tomb' },
      { x: 960, y: 110, w: 36, h: 130, style: 'wall' },
    ],
    enemySpawns: [
      { x: 520, y: 330, type: 'wraith' },
      { x: 640, y: 710, type: 'sleeper' },
      { x: 980, y: 250, type: 'mimic' },
      { x: 1000, y: 560, type: 'watcher' },
      { x: 1220, y: 480, type: 'brute' },
    ],
  },
  {
    idx: 3,
    name: 'THE ASHEN COURTYARD',
    subtitle: 'Final Chapter · Choose the True Exit Gate from Your Clues',
    kind: 'courtyard',
    spawn: { x: 760, y: 840 },
    waystone: null,
    cluePos: null,
    shrinePos: null,
    obstacles: [
      { x: 420, y: 340, w: 70, h: 70, style: 'pillar' },
      { x: 1030, y: 340, w: 70, h: 70, style: 'pillar' },
      { x: 420, y: 610, w: 70, h: 70, style: 'pillar' },
      { x: 1030, y: 610, w: 70, h: 70, style: 'pillar' },
      { x: 725, y: 465, w: 70, h: 70, style: 'brazier' },
    ],
    // 3 Sealed Ritual Exit Gates (North, West, East) — only ONE matches your gathered Clues!
    gates: [
      { dir: 'NORTH', x: 760, y: 110 },
      { dir: 'WEST',  x: 130, y: 500 },
      { dir: 'EAST',  x: 1390, y: 500 },
    ],
    enemySpawns: [
      { x: 300, y: 250, type: 'watcher' },
      { x: 1220, y: 250, type: 'wraith' },
      { x: 300, y: 750, type: 'brute' },
      { x: 1220, y: 750, type: 'mimic' },
    ],
  },
];

// Generate a fresh, coherent 3-Clue Escape Puzzle for every playthrough!
export function generateDeductionPuzzle() {
  const trueDirIdx = Math.floor(Math.random() * 3);
  const trueDir = DIRECTIONS[trueDirIdx];

  // Shuffle the 3 sigils onto the 3 courtyard gates
  const shuffledSigils = [...SIGILS].sort(() => Math.random() - 0.5);
  const gateAssignments = DIRECTIONS.map((dir, i) => ({
    dir,
    sigil: shuffledSigils[i],
    isTrue: dir === trueDir,
  }));

  const trueGate = gateAssignments.find((g) => g.isTrue);
  const falseGates = gateAssignments.filter((g) => !g.isTrue);

  // 3 interconnected clues — each narrows down the truth, together they pinpoint the exact True Gate!
  const clues = [
    {
      region: 0,
      title: 'TORN WOODSMAN NOTE',
      text: `“Never trust ${falseGates[0].dir} — that arch wears ${falseGates[0].sigil.name} and feeds the dark.”`,
      hintShort: `NOT ${falseGates[0].dir} (${falseGates[0].sigil.glyph})`,
    },
    {
      region: 1,
      title: 'MANOR JOURNAL PAGE',
      text: `“The Dawn opens ONLY through the door carved with ${trueGate.sigil.name} (${trueGate.sigil.glyph}).”`,
      hintShort: `SIGIL: ${trueGate.sigil.name} ${trueGate.sigil.glyph}`,
    },
    {
      region: 2,
      title: 'CATACOMB INSCRIPTION',
      text: `“Walk ${trueGate.dir} beneath the Ashen Belltower. ${falseGates[1].sigil.name} is a trap.”`,
      hintShort: `TRUE GATE: ${trueGate.dir} (${trueGate.sigil.glyph})`,
    },
  ];

  return { gateAssignments, trueDir, trueSigil: trueGate.sigil, clues };
}

export function collideObstacles(ent, r, obstacles) {
  ent.x = Math.max(44 + r, Math.min(WORLD_W - 44 - r, ent.x));
  ent.y = Math.max(44 + r, Math.min(WORLD_H - 44 - r, ent.y));
  for (const b of obstacles) {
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

// Fast 2D Raycast vs AABBs for authentic Eternal Magic Lamp dynamic shadows!
export function raycastLamp(ox, oy, dx, dy, maxDist, obstacles) {
  let bestT = maxDist;
  const invX = dx !== 0 ? 1 / dx : 1e9;
  const invY = dy !== 0 ? 1 / dy : 1e9;

  for (const b of obstacles) {
    // Low fences & braziers don't block lamp rays
    if (b.style === 'fence' || b.style === 'brazier' || b.style === 'table') continue;
    const t1 = (b.x - ox) * invX;
    const t2 = (b.x + b.w - ox) * invX;
    const t3 = (b.y - oy) * invY;
    const t4 = (b.y + b.h - oy) * invY;
    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    if (tmax >= 0 && tmin <= tmax && tmin >= 0 && tmin < bestT) {
      bestT = tmin;
    }
  }
  return { x: ox + dx * bestT, y: oy + dy * bestT, dist: bestT };
}

export function computeLightPolygon(ox, oy, radius, obstacles, rays = 96) {
  const pts = [];
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const hit = raycastLamp(ox, oy, Math.cos(a), Math.sin(a), radius, obstacles);
    pts.push({ x: hit.x, y: hit.y });
  }
  return pts;
}

export function isPointInLampLight(px, py, lampX, lampY, radius, obstacles) {
  const dx = px - lampX;
  const dy = py - lampY;
  const dist = Math.hypot(dx, dy);
  if (dist > radius) return false;
  if (dist < 22) return true;
  const hit = raycastLamp(lampX, lampY, dx / dist, dy / dist, dist, obstacles);
  return hit.dist >= dist - 14;
}
