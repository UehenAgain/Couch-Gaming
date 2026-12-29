// games/blastDynasty/ai.js — Smart Danger-Map BFS AI for CPU Bombers (Zero-Jitter Cardinal Navigation)

import { TILE } from './sprites.js';

export const COLS = 13;
export const ROWS = 11;

const DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
];

export function buildDangerMap(st, extraBomb = null) {
  const danger = Array.from({ length: ROWS }, () => Array(COLS).fill(Infinity));

  for (const fl of st.flames) {
    if (fl.r >= 0 && fl.r < ROWS && fl.c >= 0 && fl.c < COLS) {
      danger[fl.r][fl.c] = 0;
    }
  }

  if (st.hurryActive && st.nextDropTile) {
    const { r, c } = st.nextDropTile;
    if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
      danger[r][c] = Math.min(danger[r][c], 0.5);
    }
  }

  const allBombs = extraBomb ? st.bombs.concat([extraBomb]) : st.bombs;

  for (const b of allBombs) {
    if (b.thrown) continue;
    const bc = Math.floor(b.x / TILE);
    const br = Math.floor(b.y / TILE);
    if (br < 0 || br >= ROWS || bc < 0 || bc >= COLS) continue;
    const t = b.remote ? 0.6 : Math.max(0.05, b.fuse);
    danger[br][bc] = Math.min(danger[br][bc], t);

    for (const [dc, dr] of DIRS) {
      for (let step = 1; step <= b.range; step++) {
        const nc = bc + dc * step;
        const nr = br + dr * step;
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) break;
        const cell = st.grid[nr][nc];
        if (cell === 1 || cell === 3) break;
        danger[nr][nc] = Math.min(danger[nr][nc], t);
        if (cell === 2 && !b.pierce) break;
      }
    }
  }
  return danger;
}

function isWalkable(st, r, c) {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
  if (st.grid[r][c] !== 0) return false;
  for (const b of st.bombs) {
    if (b.thrown) continue;
    if (Math.floor(b.y / TILE) === r && Math.floor(b.x / TILE) === c) return false;
  }
  return true;
}

// BFS returning { firstDir, targetR, targetC, dist }
function bfsSearch(st, startR, startC, danger, goalFn, avoidDanger = true, maxDist = 14) {
  const visited = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const queue = [{ r: startR, c: startC, firstDir: null, dist: 0 }];
  visited[startR][startC] = true;

  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.dist > 0 && goalFn(cur.r, cur.c, cur.dist)) {
      return { firstDir: cur.firstDir, targetR: cur.r, targetC: cur.c, dist: cur.dist };
    }
    if (cur.dist >= maxDist) continue;

    for (const [dc, dr] of DIRS) {
      const nr = cur.r + dr;
      const nc = cur.c + dc;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || visited[nr][nc]) continue;
      if (!isWalkable(st, nr, nc)) continue;
      if (avoidDanger && danger[nr][nc] < 1.3) continue;
      // Even when fleeing danger, never step into an active lethal flame!
      if (!avoidDanger && danger[nr][nc] <= 0.12) continue;
      visited[nr][nc] = true;
      queue.push({
        r: nr,
        c: nc,
        firstDir: cur.firstDir || { dc, dr },
        dist: cur.dist + 1,
      });
    }
  }
  return null;
}

function hasSafeEscapeIfBombHere(st, pl, r, c) {
  const simBomb = {
    x: c * TILE + TILE / 2,
    y: r * TILE + TILE / 2,
    range: pl.fire,
    fuse: 2.4,
    pierce: pl.pierce,
    remote: false,
  };
  const simDanger = buildDangerMap(st, simBomb);

  const visited = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const queue = [{ r, c, dist: 0 }];
  visited[r][c] = true;

  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.dist > 0 && simDanger[cur.r][cur.c] === Infinity) return true;
    if (cur.dist >= 6) continue;

    for (const [dc, dr] of DIRS) {
      const nr = cur.r + dr;
      const nc = cur.c + dc;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || visited[nr][nc]) continue;
      if (!isWalkable(st, nr, nc)) continue;
      if (simDanger[nr][nc] <= 0.35) continue;
      visited[nr][nc] = true;
      queue.push({ r: nr, c: nc, dist: cur.dist + 1 });
    }
  }
  return false;
}

function isBombValuableAt(st, pl, r, c) {
  // Adjacent to a destructible soft block?
  for (const [dc, dr] of DIRS) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && st.grid[nr][nc] === 2) {
      return true;
    }
  }
  // Opponent within blast cross?
  for (const op of st.players) {
    if (op.id !== pl.id && op.alive) {
      const oc = Math.floor(op.x / TILE);
      const or = Math.floor(op.y / TILE);
      if ((oc === c && Math.abs(or - r) <= pl.fire) || (or === r && Math.abs(oc - c) <= pl.fire)) {
        return true;
      }
    }
  }
  return false;
}

export function computeCpuPad(st, pl, danger) {
  const pad = { lx: 0, ly: 0, a: false, b: false, x: false };
  if (!pl.alive || pl.stunTimer > 0) return pad;

  const c = Math.max(0, Math.min(COLS - 1, Math.floor(pl.x / TILE)));
  const r = Math.max(0, Math.min(ROWS - 1, Math.floor(pl.y / TILE)));
  const tileCx = c * TILE + TILE / 2;
  const tileCy = r * TILE + TILE / 2;

  // 1. PRIORITY ONE: Standing in danger -> flee immediately to nearest completely safe tile!
  if (danger[r][c] < Infinity) {
    pl.aiGoal = null;
    const esc = bfsSearch(st, r, c, danger, (tr, tc) => danger[tr][tc] === Infinity, false, 10);
    if (esc && esc.firstDir) {
      steerCardinal(pad, pl, (c + esc.firstDir.dc) * TILE + TILE / 2, (r + esc.firstDir.dr) * TILE + TILE / 2);
      return pad;
    }
    // Fallback: move toward tile with longest remaining fuse time
    let bestDir = null;
    let bestTime = danger[r][c];
    for (const [dc, dr] of DIRS) {
      const nr = r + dr, nc = c + dc;
      if (isWalkable(st, nr, nc) && danger[nr][nc] > bestTime) {
        bestTime = danger[nr][nc];
        bestDir = { dc, dr };
      }
    }
    if (bestDir) {
      steerCardinal(pad, pl, (c + bestDir.dc) * TILE + TILE / 2, (r + bestDir.dr) * TILE + TILE / 2);
    }
    return pad;
  }

  // 2. Remote Detonator trigger when safe and an opponent walks into our bomb's blast cross!
  if (pl.remote) {
    for (const b of st.bombs) {
      if (b.owner === pl.id && b.remote && !b.thrown) {
        const bc = Math.floor(b.x / TILE);
        const br = Math.floor(b.y / TILE);
        const selfSafe = (bc !== c || Math.abs(br - r) > b.range) && (br !== r || Math.abs(bc - c) > b.range);
        if (selfSafe) {
          for (const op of st.players) {
            if (op.id !== pl.id && op.alive) {
              const oc = Math.floor(op.x / TILE);
              const or = Math.floor(op.y / TILE);
              if ((oc === bc && Math.abs(or - br) <= b.range) || (or === br && Math.abs(oc - bc) <= b.range)) {
                pad.b = true;
                return pad;
              }
            }
          }
        }
      }
    }
  }

  // 3. Grab nearby beneficial Power-Up (never Skulls!)
  const puHit = bfsSearch(
    st, r, c, danger,
    (tr, tc) => st.powerups.some((p) => p.r === tr && p.c === tc && p.kind !== 'SKULL'),
    true, 8
  );
  if (puHit && puHit.firstDir) {
    pl.aiGoal = null;
    steerCardinal(pad, pl, (c + puHit.firstDir.dc) * TILE + TILE / 2, (r + puHit.firstDir.dr) * TILE + TILE / 2);
    return pad;
  }

  // 4. Already on a valuable bombing spot? Finish centering & PLANT BOMB decisively!
  const activeOwn = st.bombs.filter((b) => b.owner === pl.id && !b.thrown).length;
  const hasBombHere = st.bombs.some((b) => !b.thrown && Math.floor(b.x / TILE) === c && Math.floor(b.y / TILE) === r);

  if (!hasBombHere && activeOwn < pl.maxBombs && pl.aiBombCd <= 0 && isBombValuableAt(st, pl, r, c)) {
    if (hasSafeEscapeIfBombHere(st, pl, r, c)) {
      const distCenter = Math.hypot(pl.x - tileCx, pl.y - tileCy);
      if (distCenter <= 12) {
        pad.a = true;
        pl.aiBombCd = 0.75;
        pl.aiGoal = null;
        return pad;
      }
      // Smoothly finish stepping onto the center of this tile so we NEVER ping-pong on tile edges!
      steerCardinal(pad, pl, tileCx, tileCy);
      return pad;
    }
  }

  // 5. Commit to a specific reachable safe goal tile (prevents jitter between equidistant targets!)
  if (pl.aiGoal) {
    const gr = pl.aiGoal.r;
    const gc = pl.aiGoal.c;
    const reached = gr === r && gc === c && Math.hypot(pl.x - tileCx, pl.y - tileCy) < 10;
    const invalid = !isWalkable(st, gr, gc) || danger[gr][gc] < 1.3;
    if (reached || invalid) {
      pl.aiGoal = null;
    } else {
      const stepToGoal = bfsSearch(st, r, c, danger, (tr, tc) => tr === gr && tc === gc, true, 14);
      if (stepToGoal && stepToGoal.firstDir) {
        steerCardinal(pad, pl, (c + stepToGoal.firstDir.dc) * TILE + TILE / 2, (r + stepToGoal.firstDir.dr) * TILE + TILE / 2);
        return pad;
      }
      pl.aiGoal = null;
    }
  }

  // 6. Pick a new safe bombing spot (prefer hunting players or nearest breakable crate)
  const hunt = bfsSearch(
    st, r, c, danger,
    (tr, tc) => isBombValuableAt(st, pl, tr, tc) && hasSafeEscapeIfBombHere(st, pl, tr, tc),
    true, 14
  );
  if (hunt && hunt.firstDir) {
    pl.aiGoal = { r: hunt.targetR, c: hunt.targetC };
    steerCardinal(pad, pl, (c + hunt.firstDir.dc) * TILE + TILE / 2, (r + hunt.firstDir.dr) * TILE + TILE / 2);
    return pad;
  }

  // 7. Waiting for own bomb to blow up a crate — park calmly at current safe tile center!
  if (Math.hypot(pl.x - tileCx, pl.y - tileCy) > 4) {
    steerCardinal(pad, pl, tileCx, tileCy);
  }
  return pad;
}

// Clean single-axis cardinal steering so CPUs glide smoothly down corridors without snagging
function steerCardinal(pad, pl, tx, ty) {
  const dx = tx - pl.x;
  const dy = ty - pl.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (Math.abs(dx) > 2.5) pad.lx = Math.sign(dx);
    else if (Math.abs(dy) > 2.5) pad.ly = Math.sign(dy);
  } else {
    if (Math.abs(dy) > 2.5) pad.ly = Math.sign(dy);
    else if (Math.abs(dx) > 2.5) pad.lx = Math.sign(dx);
  }
}
