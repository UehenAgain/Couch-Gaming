// games/goldFront/data.js — Every number that shapes a match: units, buildings, tech and teams.

export const T = 24;          // tile size in world pixels
export const UNIT_CAP = 40;   // per side
export const START_CASH = [2000, 5000, 10000];

export const TEAMS = [
  { name: 'REDROCK', color: '#e8402c', dark: '#8c1d17', light: '#ff9a6b', ramp: [[232, 64, 44], [168, 38, 30]] },
  { name: 'BLUE MESA', color: '#3f8cf0', dark: '#1b3f8f', light: '#9fd0ff', ramp: [[63, 134, 236], [38, 84, 176]] },
];

// Damage multipliers by target armour
//   inf = on foot, lit = light vehicles, hvy = heavy tank, bld = buildings and walls
export const UNITS = {
  rifle: {
    name: 'RIFLEMAN', tab: 1, cost: 100, time: 4, hp: 55, spd: 46, r: 5, sight: 6, armor: 'inf', needs: ['barracks'],
    gun: { kind: 'mg', dmg: 8, cd: 0.5, range: 4.6, vs: { inf: 1, lit: 0.45, hvy: 0.2, bld: 0.25 } },
    tip: 'Cheap. Beats men on foot, loses to tanks.',
  },
  rocket: {
    name: 'ROCKET SOLDIER', tab: 1, cost: 250, time: 6, hp: 50, spd: 40, r: 5, sight: 7, armor: 'inf', needs: ['barracks'],
    gun: { kind: 'rocket', dmg: 42, cd: 2.2, range: 6.2, vs: { inf: 0.25, lit: 1, hvy: 1.05, bld: 0.7 } },
    tip: 'Kills tanks. Riflemen and buggies kill it.',
  },
  engineer: {
    name: 'ENGINEER', tab: 1, cost: 400, time: 8, hp: 40, spd: 46, r: 5, sight: 5, armor: 'inf', needs: ['barracks'],
    tip: 'Captures enemy buildings. Repairs yours.',
  },
  truck: {
    name: 'GOLD TRUCK', tab: 2, cost: 800, time: 12, hp: 480, spd: 62, r: 10, turn: 4, sight: 5, armor: 'lit', needs: ['factory'],
    tip: 'Digs gold and brings it home by itself.',
  },
  scout: {
    name: 'SCOUT BUGGY', tab: 2, cost: 400, time: 7, hp: 150, spd: 112, r: 9, turn: 6, sight: 9, armor: 'lit', needs: ['factory'], turret: true,
    gun: { kind: 'mg', dmg: 9, cd: 0.3, range: 5, vs: { inf: 1.1, lit: 0.55, hvy: 0.15, bld: 0.2 } },
    tip: 'Very fast. Raids trucks and men on foot.',
  },
  light: {
    name: 'LIGHT TANK', tab: 2, cost: 700, time: 11, hp: 320, spd: 68, r: 11, turn: 4, sight: 7, armor: 'lit', needs: ['factory'], turret: true,
    gun: { kind: 'shell', dmg: 32, cd: 1.4, range: 5.6, vs: { inf: 0.5, lit: 1, hvy: 0.65, bld: 0.8 } },
    tip: 'Good all-rounder. Fires on the move.',
  },
  heavy: {
    name: 'HEAVY TANK', tab: 2, cost: 1500, time: 20, hp: 760, spd: 44, r: 12, turn: 2.6, sight: 7, armor: 'hvy', needs: ['factory', 'lab'], turret: true, crush: true,
    gun: { kind: 'shell', dmg: 58, cd: 1.8, range: 6, vs: { inf: 0.5, lit: 1, hvy: 1, bld: 1 } },
    tip: 'Slow and brutal. Rolls over men on foot.',
  },
  arty: {
    name: 'ARTILLERY', tab: 2, cost: 1000, time: 15, hp: 130, spd: 40, r: 11, turn: 3, sight: 6, armor: 'lit', needs: ['factory', 'lab'],
    gun: { kind: 'arc', dmg: 85, cd: 4, range: 11, min: 3, splash: 1.5, vs: { inf: 1, lit: 0.7, hvy: 0.6, bld: 1.35 } },
    tip: 'Outranges turrets. Needs a spotter and guards.',
  },
};

// w,h in tiles. `exit` keeps the row below clear so trucks and new units can get out.
export const BLDS = {
  hq: { name: 'HEADQUARTERS', w: 3, h: 3, hp: 7000, power: 30, sight: 9, exit: true },
  power: { name: 'POWER PLANT', w: 2, h: 2, cost: 300, time: 7, hp: 750, power: 100, sight: 5, needs: [], tip: 'Keeps production and turrets at full speed.' },
  refinery: { name: 'REFINERY', w: 3, h: 2, cost: 1400, time: 14, hp: 1400, power: -30, sight: 6, needs: ['power'], exit: true, tip: 'Fast gold drop-off. Comes with a free truck.' },
  barracks: { name: 'BARRACKS', w: 2, h: 2, cost: 400, time: 9, hp: 1000, power: -15, sight: 6, needs: ['power'], exit: true, tip: 'Trains soldiers and engineers.' },
  factory: { name: 'WAR FACTORY', w: 3, h: 2, cost: 1200, time: 15, hp: 1600, power: -35, sight: 6, needs: ['refinery', 'barracks'], exit: true, tip: 'Builds trucks, buggies and tanks.' },
  lab: { name: 'TECH LAB', w: 2, h: 2, cost: 1500, time: 18, hp: 1000, power: -50, sight: 6, needs: ['factory'], tip: 'Unlocks the heavy tank and artillery.' },
  turret: {
    name: 'GUN TURRET', w: 1, h: 1, cost: 500, time: 9, hp: 950, power: -20, sight: 8, needs: ['barracks'], tip: 'Guards your base. Slow when power is low.',
    gun: { kind: 'shell', dmg: 38, cd: 1.2, range: 7, vs: { inf: 0.6, lit: 1, hvy: 0.8, bld: 1 } },
  },
  wall: { name: 'WALL', w: 1, h: 1, cost: 40, time: 1.2, hp: 420, power: 0, sight: 1, needs: [], tip: 'Hold A to lay a line. Leave gaps for trucks.' },
};
export const BUILD_REACH = 4; // tiles from an existing building

// Build wheel: slot 0 is up, then clockwise in eighths
export const TABS = [
  { name: 'BASE', items: ['power', 'refinery', 'barracks', 'factory', 'lab', 'turret', 'wall', 'sell'] },
  { name: 'SOLDIERS', items: ['rifle', null, 'rocket', null, null, null, 'engineer', null] },
  { name: 'VEHICLES', items: ['truck', 'scout', 'light', null, 'heavy', null, 'arty', null] },
];

export const TRUCK_LOAD = 700, RICH_LOAD = 1200; // a full truck of plain or rich gold
export const HQ_TRICKLE = 4;                    // gold per second, so nobody is ever stuck at zero
