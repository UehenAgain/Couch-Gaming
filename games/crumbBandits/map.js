// games/crumbBandits/map.js — Cozy Midnight Bakery + Outdoor Alley & Pest Control Truck Layout

export const MAP_W = 1560;
export const MAP_H = 980;
export const BAKERY_RIGHT = 1140; // x < 1140 = Indoor Bakery; x >= 1140 = Moonlit Alley & Pest Control Truck!
export const BACK_DOOR = { x: 1112, y: 420, w: 28, h: 140, cx: 1126, cy: 490 };

// Structural walls (block movement AND cast flashlight shadows for Pest Control!)
export const WALLS = [
  // Bakery outer perimeter (with Back Service Door opening at x=1140, y=420..560!)
  { x: 40, y: 40, w: 1100, h: 28, style: 'outer' },                  // North wall
  { x: 40, y: 912, w: 1100, h: 28, style: 'outer' },                 // South storefront window wall
  { x: 40, y: 40, w: 28, h: 900, style: 'outer' },                   // West wall
  { x: 1112, y: 40, w: 28, h: 380, style: 'outer' },                 // East bakery wall (top of back door)
  { x: 1112, y: 560, w: 28, h: 380, style: 'outer' },                // East bakery wall (bottom of back door)

  // Alley outer fences (bounds outdoor loading area around the Pest Control Truck)
  { x: 1140, y: 40, w: 380, h: 24, style: 'fence' },
  { x: 1140, y: 916, w: 380, h: 24, style: 'fence' },
  { x: 1496, y: 40, w: 24, h: 900, style: 'fence' },

  // Interior Room Partitions (Front Showcase / Main Kitchen / Back Pantry / Cold Storage)
  { x: 410, y: 68, w: 24, h: 250, style: 'wall' },                   // Pantry <-> Kitchen divider (top)
  { x: 410, y: 450, w: 24, h: 170, style: 'wall' },                  // Kitchen <-> Showcase mid divider
  { x: 68, y: 596, w: 220, h: 24, style: 'wall' },                   // West Showcase wall
  { x: 560, y: 596, w: 290, h: 24, style: 'wall' },                  // Main Showcase counter wall
  { x: 790, y: 68, w: 24, h: 250, style: 'wall' },                   // Kitchen <-> Back Room divider

  // Solid Kitchen Islands / Display Counters (cast shadows, raccoons run around them!)
  { x: 170, y: 230, w: 120, h: 64, style: 'counter' },               // Pantry shelf
  { x: 550, y: 250, w: 140, h: 74, style: 'ovenBlock' },             // Brick oven island
  { x: 910, y: 200, w: 120, h: 64, style: 'counter' },               // Prep bench
  { x: 200, y: 740, w: 170, h: 56, style: 'displayCase' },           // Front West Cookie Case
  { x: 630, y: 740, w: 210, h: 56, style: 'displayCase' },           // Front East Cookie Case
];

// Pest Control Truck parked outside in the Moonlit Alley!
export const TRUCK = {
  x: 1295,
  y: 355,
  w: 176,
  h: 270,
  cageZone: { x: 1265, y: 490, r: 68 }, // Drop-off & rescue zone right behind the truck's rear cages!
};

// Connected Air Vent Network (6 grates! Raccoons crawl inside X-ray ducts between connected grates!)
// Pest Control can clamp grates shut with B — stays clamped until a raccoon unscrews it!
export const VENTS = [
  { id: 0, x: 115, y: 115, room: 'Pantry', links: [1, 3] },
  { id: 1, x: 620, y: 115, room: 'Kitchen', links: [0, 2, 4] },
  { id: 2, x: 1055, y: 115, room: 'Back Hall', links: [1, 5] },
  { id: 3, x: 115, y: 855, room: 'West Display', links: [0, 4] },
  { id: 4, x: 960, y: 855, room: 'East Display', links: [1, 3, 5] },
  { id: 5, x: 1215, y: 185, room: 'Alley Exhaust', links: [2, 4] }, // Sneaky outdoor alley vent right near the truck!
];

// Cozy Bakery Hiding Spots (press B to hop inside — invisible to Pest Control unless strobed or searched!)
export const HIDE_SPOTS = [
  { id: 0, x: 120, y: 365, kind: 'barrel', label: 'Flour Barrel', dusty: true },
  { id: 1, x: 345, y: 140, kind: 'bin', label: 'Trash Bin', dusty: false },
  { id: 2, x: 520, y: 288, kind: 'oven', label: 'Cold Oven', dusty: false },
  { id: 3, x: 740, y: 420, kind: 'table', label: 'Under Prep Table', dusty: false },
  { id: 4, x: 1035, y: 335, kind: 'barrel', label: 'Flour Sack', dusty: true },
  { id: 5, x: 465, y: 768, kind: 'cart', label: 'Pastry Cart', dusty: false },
  { id: 6, x: 980, y: 690, kind: 'bin', label: 'Flour Bin', dusty: true },
  { id: 7, x: 1205, y: 740, kind: 'bin', label: 'Alley Dumpster', dusty: false },
];

// Spilled Flour Zones — walking through coats paws in white flour -> leaves trackable white pawprints!
export const FLOUR_ZONES = [
  { x: 520, y: 420, r: 58 },
  { x: 910, y: 360, r: 52 },
  { x: 285, y: 675, r: 54 },
];

// Cookie Trays scattered across the bakery (eat ALL cookies for Raccoons to win!)
export const COOKIE_SPOTS = [
  { id: 0, x: 245, y: 710, golden: false, name: 'Choc-Chip' },
  { id: 1, x: 325, y: 710, golden: false, name: 'Snickerdoodle' },
  { id: 2, x: 680, y: 710, golden: false, name: 'Double Fudge' },
  { id: 3, x: 790, y: 710, golden: true,  name: 'Golden Frost' },
  { id: 4, x: 230, y: 195, golden: false, name: 'Oatmeal Raisin' },
  { id: 5, x: 620, y: 215, golden: true,  name: 'Golden Macaron' },
  { id: 6, x: 970, y: 165, golden: false, name: 'Sugar Cookie' },
  { id: 7, x: 975, y: 540, golden: false, name: 'Ginger Snap' },
  { id: 8, x: 500, y: 560, golden: false, name: 'Peanut Butter' },
  { id: 9, x: 160, y: 540, golden: true,  name: 'Golden Croissant' },
];

export function collideMap(ent, r, includeTruck = true, doorLocked = false) {
  ent.x = Math.max(68 + r, Math.min(MAP_W - 64 - r, ent.x));
  ent.y = Math.max(68 + r, Math.min(MAP_H - 68 - r, ent.y));

  for (const b of WALLS) {
    pushOutRect(ent, r, b);
  }
  if (doorLocked) {
    pushOutRect(ent, r, BACK_DOOR);
  }
  if (includeTruck) {
    pushOutRect(ent, r, TRUCK);
  }
}

function pushOutRect(ent, r, b) {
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

// Fast 2D raycast for Pest Control's flashlight cone!
export function raycastFlashlight(ox, oy, dx, dy, maxDist) {
  let bestT = maxDist;
  const invX = dx !== 0 ? 1 / dx : 1e9;
  const invY = dy !== 0 ? 1 / dy : 1e9;

  for (const b of WALLS) {
    if (b.style === 'fence' || b.style === 'displayCase') continue; // glass cases & alley fences let flashlight shine over!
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

export function canCatcherSeePoint(catcher, px, py, coneLen = 360, halfCone = 0.68) {
  const dx = px - catcher.x;
  const dy = py - catcher.y;
  const dist = Math.hypot(dx, dy);
  if (dist > coneLen) return false;
  if (dist < 82) {
    // Close peripheral awareness if unobstructed by walls
    const hit = raycastFlashlight(catcher.x, catcher.y, dx / (dist || 1), dy / (dist || 1), dist);
    return hit.dist >= dist - 14;
  }
  const ang = Math.atan2(dy, dx);
  let diff = ang - catcher.aim;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) > halfCone) return false;
  const hit = raycastFlashlight(catcher.x, catcher.y, dx / (dist || 1), dy / (dist || 1), dist);
  return hit.dist >= dist - 14;
}
