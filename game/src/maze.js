// maze.js — the living maze itself: generation, pathfinding, wall shifts.
// Pure logic, no DOM, so the Node self-test imports this exact file.
//
// A maze is { cols, rows, walls } where walls[y][x] is a bitmask of the
// walls around cell (x,y): N=1, E=2, S=4, W=8. Every wall is stored on both
// cells it separates, so canMove() only ever reads one cell.

import { mulberry32, shuffle } from './rng.js';

export const DIR = {
  N: { dx: 0, dy: -1, bit: 1, opp: 4, name: 'N' },
  E: { dx: 1, dy: 0, bit: 2, opp: 8, name: 'E' },
  S: { dx: 0, dy: 1, bit: 4, opp: 1, name: 'S' },
  W: { dx: -1, dy: 0, bit: 8, opp: 2, name: 'W' },
};
export const DIRS = [DIR.N, DIR.E, DIR.S, DIR.W];
export const dirByDelta = (dx, dy) => DIRS.find((d) => d.dx === dx && d.dy === dy) || null;

export function emptyMaze(cols, rows) {
  return { cols, rows, walls: Array.from({ length: rows }, () => new Array(cols).fill(15)) };
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function hasWall(maze, x, y, dir) {
  return (maze.walls[y][x] & dir.bit) !== 0;
}

export function setWall(maze, x, y, dir, present) {
  if (!inBounds(maze, x, y)) return;
  if (present) maze.walls[y][x] |= dir.bit; else maze.walls[y][x] &= ~dir.bit;
  const nx = x + dir.dx, ny = y + dir.dy;
  if (inBounds(maze, nx, ny)) {
    if (present) maze.walls[ny][nx] |= dir.opp; else maze.walls[ny][nx] &= ~dir.opp;
  }
}

export function canMove(maze, x, y, dir, blocked = null) {
  const nx = x + dir.dx, ny = y + dir.dy;
  if (!inBounds(maze, nx, ny)) return false;
  if (hasWall(maze, x, y, dir)) return false;
  if (blocked && blocked.has(ny * maze.cols + nx)) return false;
  return true;
}

// Recursive-backtracker generation, then braid: knock out extra walls so the
// maze has loops. Loops are what make racing interesting — a wrong turn
// costs time instead of ending the run, and the rival can take shortcuts.
export function generateMaze(cols, rows, seed, braid = 0.16) {
  const rng = mulberry32(seed);
  const maze = emptyMaze(cols, rows);
  const seen = new Set([0]);
  const stack = [{ x: 0, y: 0 }];
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      return inBounds(maze, nx, ny) && !seen.has(ny * cols + nx);
    });
    if (!options.length) { stack.pop(); continue; }
    const dir = options[Math.floor(rng() * options.length)];
    setWall(maze, cur.x, cur.y, dir, false);
    const nx = cur.x + dir.dx, ny = cur.y + dir.dy;
    seen.add(ny * cols + nx);
    stack.push({ x: nx, y: ny });
  }
  // Braid: open a fraction of remaining interior walls to create loops.
  const interior = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (x + 1 < cols && hasWall(maze, x, y, DIR.E)) interior.push({ x, y, dir: DIR.E });
    if (y + 1 < rows && hasWall(maze, x, y, DIR.S)) interior.push({ x, y, dir: DIR.S });
  }
  const openCount = Math.floor(interior.length * braid);
  for (const w of shuffle(rng, interior).slice(0, openCount)) setWall(maze, w.x, w.y, w.dir, false);
  return maze;
}

export function cloneMaze(maze) {
  return { cols: maze.cols, rows: maze.rows, walls: maze.walls.map((r) => r.slice()) };
}

// Breadth-first distances from a cell: the ground truth for race bars,
// par times, shard placement and solvability checks.
export function bfsDistances(maze, sx, sy, blocked = null) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[sy * maze.cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const dir of DIRS) {
      if (!canMove(maze, cur.x, cur.y, dir, blocked)) continue;
      const nx = cur.x + dir.dx, ny = cur.y + dir.dy;
      if (dist[ny * maze.cols + nx] === -1) {
        dist[ny * maze.cols + nx] = dist[cur.y * maze.cols + cur.x] + 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

export function pathDistance(maze, sx, sy, tx, ty, blocked = null) {
  return bfsDistances(maze, sx, sy, blocked)[ty * maze.cols + tx];
}

// A* with a Manhattan heuristic — the rival's brain and the player's
// click-to-walk. Returns the cell list excluding the start, including target.
export function findPath(maze, sx, sy, tx, ty, blocked = null) {
  if (sx === tx && sy === ty) return [];
  const key = (x, y) => y * maze.cols + x;
  const open = [{ x: sx, y: sy, g: 0, f: Math.abs(tx - sx) + Math.abs(ty - sy) }];
  const cameFrom = new Map();
  const gScore = new Map([[key(sx, sy), 0]]);
  const closed = new Set();
  while (open.length) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[best].f) best = i;
    const cur = open.splice(best, 1)[0];
    if (cur.x === tx && cur.y === ty) {
      const path = [{ x: tx, y: ty }];
      let k = key(tx, ty);
      while (cameFrom.has(k)) {
        const prev = cameFrom.get(k);
        if (prev.x === sx && prev.y === sy) break;
        path.unshift(prev);
        k = key(prev.x, prev.y);
      }
      return path;
    }
    closed.add(key(cur.x, cur.y));
    for (const dir of DIRS) {
      if (!canMove(maze, cur.x, cur.y, dir, blocked)) continue;
      const nx = cur.x + dir.dx, ny = cur.y + dir.dy;
      const nk = key(nx, ny);
      if (closed.has(nk)) continue;
      const g = cur.g + 1;
      if (g < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, g);
        cameFrom.set(nk, { x: cur.x, y: cur.y });
        open.push({ x: nx, y: ny, g, f: g + Math.abs(tx - nx) + Math.abs(ty - ny) });
      }
    }
  }
  return null; // unreachable
}

export function isSolvable(maze, sx, sy, tx, ty, blocked = null) {
  return pathDistance(maze, sx, sy, tx, ty, blocked) >= 0;
}

// The signature event: walls slide. Some open passages close, some closed
// walls open — but only after proving, on a clone, that every protected
// route (player→exit, rival→exit, player→key) still exists. The maze can
// betray you; it can never seal you in. Returns the applied wall changes
// so the renderer can animate them sliding.
export function planWallShift(maze, seed, protectedRoutes, count = 6) {
  const rng = mulberry32(seed);
  const trial = cloneMaze(maze);
  const changes = [];
  const candidates = [];
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    if (x + 1 < maze.cols) candidates.push({ x, y, dir: DIR.E });
    if (y + 1 < maze.rows) candidates.push({ x, y, dir: DIR.S });
  }
  for (const cand of shuffle(rng, candidates)) {
    if (changes.length >= count) break;
    const wasWall = hasWall(trial, cand.x, cand.y, cand.dir);
    // Never close a wall right on top of a runner's current cell edge.
    setWall(trial, cand.x, cand.y, cand.dir, !wasWall);
    const ok = protectedRoutes.every((r) =>
      isSolvable(trial, r.from.x, r.from.y, r.to.x, r.to.y, r.blocked || null));
    if (ok) changes.push({ ...cand, added: !wasWall });
    else setWall(trial, cand.x, cand.y, cand.dir, wasWall);
  }
  return { maze: trial, changes };
}

// Dead ends and junctions, for shard placement and commentary.
export function cellDegree(maze, x, y) {
  return DIRS.filter((d) => canMove(maze, x, y, d)).length;
}

export function deadEnds(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    if (cellDegree(maze, x, y) === 1) out.push({ x, y });
  }
  return out;
}

// Pulse phase target: the cell on the far side of a wall, if it exists.
// Phasing is the only legal way through a wall, and it costs a full meter.
export function phaseTarget(maze, x, y, dir) {
  const nx = x + dir.dx, ny = y + dir.dy;
  if (!inBounds(maze, nx, ny)) return null;
  if (!hasWall(maze, x, y, dir)) return null; // no wall: just walk
  return { x: nx, y: ny };
}
