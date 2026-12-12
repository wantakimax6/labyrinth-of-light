// game.js — run state and simulation for LABYRINTH OF LIGHT.
// Owns the runners, pickups, Pulse, shifting walls, rival brain, timer,
// score, commentary events and win/lose. Rendering lives in render.js;
// this file never touches the DOM, so it can be driven headlessly.

import {
  DIR, DIRS, generateMaze, findPath, bfsDistances, pathDistance,
  planWallShift, phaseTarget, canMove, hasWall, deadEnds, setWall, isSolvable,
} from './maze.js';
import { mulberry32, hashSeed, shuffle, clamp } from './rng.js';
import {
  LEVELS, DIFFICULTIES, COMMENTARY, PLAYER_SPEED, PULSE_MAX,
  SHARD_CHARGE, CRYSTAL_SECONDS, DECOY_PENALTY, starsFor,
} from './levels.js';

export const key = (maze, x, y) => y * maze.cols + x;

function makeRunner(x, y, speed) {
  return {
    x, y, cx: x, cy: y, tx: x, ty: y, dir: DIR.E, speed,
    moving: false, steps: 0, trail: new Map([[y * 1000 + x, 0]]),
    path: [], hesitate: 0, phaseAnim: null, pulseCooldown: 0,
  };
}

export function createRun({ levelIndex = 0, mode = 'race', difficulty = 'normal', seed = 1, endlessDepth = 0 } = {}) {
  const base = LEVELS[Math.min(levelIndex, LEVELS.length - 1)];
  const level = mode === 'endless'
    ? { ...base, n: endlessDepth + 1, name: `Endless Deep ${endlessDepth + 1}`,
        cols: Math.min(35, 19 + endlessDepth * 2), rows: Math.min(19, 11 + endlessDepth),
        par: 70 + endlessDepth * 12, shards: 8 + endlessDepth }
    : base;
  const runSeed = hashSeed(seed, level.n, mode, difficulty);
  const maze = generateMaze(level.cols, level.rows, runSeed, level.braid);
  const start = { x: 0, y: level.rows - 1 };
  const exit = { x: level.cols - 1, y: 0 };
  const rivalStart = { x: 0, y: 0 };
  const rng = mulberry32(runSeed ^ 0x5eed);
  const distFromStart = bfsDistances(maze, start.x, start.y);
  const optimal = distFromStart[key(maze, exit.x, exit.y)];

  // --- locked door + Sun Key (later levels) ---
  let door = null, sunKey = null;
  if (level.keyDoor) {
    const path = findPath(maze, start.x, start.y, exit.x, exit.y) || [];
    let bestCell = null, bestScore = -1;
    for (const cell of path.slice(3, -3)) {
      const blocked = new Set([key(maze, cell.x, cell.y)]);
      const detour = pathDistance(maze, start.x, start.y, exit.x, exit.y, blocked);
      const score = detour < 0 ? 10000 : detour - optimal;
      if (score > bestScore) { bestScore = score; bestCell = cell; }
    }
    if (bestCell) {
      door = { ...bestCell, open: false };
      const blocked = new Set([key(maze, door.x, door.y)]);
      const reachable = [];
      for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
        if (pathDistance(maze, start.x, start.y, x, y, blocked) > optimal * 0.35
            && !(x === exit.x && y === exit.y)) reachable.push({ x, y });
      }
      sunKey = shuffle(rng, reachable)[0] || null;
      if (!sunKey) door = null;
    }
  }
  const blockedCells = () => (door && !door.open ? new Set([key(maze, door.x, door.y)]) : null);

  // --- pickups: shards favour dead ends, so detours pay ---
  const taken = new Set([key(maze, start.x, start.y), key(maze, exit.x, exit.y),
    key(maze, rivalStart.x, rivalStart.y),
    ...(door ? [key(maze, door.x, door.y)] : []), ...(sunKey ? [key(maze, sunKey.x, sunKey.y)] : [])]);
  const dead = shuffle(rng, deadEnds(maze).filter((c) => !taken.has(key(maze, c.x, c.y))
    && distFromStart[key(maze, c.x, c.y)] > 4));
  const open = shuffle(rng, Array.from({ length: maze.cols * maze.rows }, (_, i) =>
    ({ x: i % maze.cols, y: Math.floor(i / maze.cols) }))
    .filter((c) => !taken.has(key(maze, c.x, c.y)) && distFromStart[key(maze, c.x, c.y)] > 5));
  const place = (count) => {
    const out = [];
    for (const pool of [dead, open]) {
      while (out.length < count && pool.length) {
        const cell = pool.pop();
        if (taken.has(key(maze, cell.x, cell.y))) continue;
        taken.add(key(maze, cell.x, cell.y));
        out.push({ ...cell, got: false });
      }
    }
    return out;
  };
  const shards = place(level.shards);
  const crystals = place(level.crystals);
  let decoy = null;
  if (level.decoy) {
    const cell = dead.find((c) => !taken.has(key(maze, c.x, c.y))
      && distFromStart[key(maze, c.x, c.y)] > optimal * 0.5);
    if (cell) decoy = { ...cell, revealed: false };
  }

  const diff = DIFFICULTIES[difficulty];
  const state = {
    level, levelIndex, mode, difficulty, diff, seed, runSeed, rng,
    maze, start, exit, rivalStart, optimal,
    player: makeRunner(start.x, start.y, PLAYER_SPEED),
    rival: mode === 'trial' ? null : makeRunner(rivalStart.x, rivalStart.y, diff.rivalSpeed),
    shards, crystals, door, sunKey: sunKey ? { ...sunKey, got: false } : null, decoy,
    blockedCells,
    phase: 'countdown', countdown: 2.4, time: 0,
    timeLeft: Math.round(level.par * diff.timeBonus),
    par: level.par,
    pulse: 0, score: 0, combo: 0, comboTimer: 0,
    shardsGot: 0, phases: 0, shifts: 0,
    desiredDir: null, clickPath: [],
    shiftIn: level.shiftEvery, shiftWarned: false, plannedShift: null, shiftAnim: null,
    events: [], banner: null, particles: [], floaters: [],
    explored: new Set(), leader: null, lowTimeWarned: false,
    result: null, endlessDepth, muted: false, paused: false,
    rivalPulse: 0,
  };
  state.player.trail = new Map([[key(maze, start.x, start.y), 0]]);
  if (state.rival) state.rival.trail = new Map([[key(maze, rivalStart.x, rivalStart.y), 0]]);
  explore(state);
  pushEvent(state, pickLine(state, 'start'));
  if (level.fog) pushEvent(state, pickLine(state, 'fog'));
  return state;
}

export function pickLine(state, kind) {
  const lines = COMMENTARY[kind] || [''];
  return lines[Math.floor(state.rng() * lines.length)];
}

export function pushEvent(state, text) {
  state.events.unshift({ text, at: state.time });
  state.events = state.events.slice(0, 6);
}

export function showBanner(state, text, sub = '', seconds = 1.6) {
  state.banner = { text, sub, until: state.time + seconds, born: state.time };
}

function explore(state) {
  const { maze, player } = state;
  const radius = 2.4;
  for (let y = Math.max(0, player.cy - 3); y <= Math.min(maze.rows - 1, player.cy + 3); y++) {
    for (let x = Math.max(0, player.cx - 3); x <= Math.min(maze.cols - 1, player.cx + 3); x++) {
      if (Math.hypot(x - player.cx, y - player.cy) <= radius) state.explored.add(key(maze, x, y));
    }
  }
}

export function burst(state, x, y, color, count = 26, speed = 3.2) {
  for (let i = 0; i < count; i++) {
    const a = state.rng() * Math.PI * 2, v = (0.3 + state.rng() * 0.7) * speed;
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6,
      life: 0.7 + state.rng() * 0.6, born: state.time, color,
      size: 0.05 + state.rng() * 0.09,
    });
  }
}

export function floater(state, x, y, text, color = '#FFC93C') {
  state.floaters.push({ x, y, text, color, born: state.time, life: 1.25 });
}

// --- movement ------------------------------------------------------------
// Runners glide centre-to-centre (Pac-Man turning): input is buffered, so
// a turn pressed early still lands, and walls are never clipped.

function stepRunner(state, runner, dt, decide) {
  if (runner.phaseAnim) {
    const a = runner.phaseAnim;
    a.t += dt / a.dur;
    const t = clamp(a.t, 0, 1);
    runner.x = a.from.x + (a.to.x - a.from.x) * t;
    runner.y = a.from.y + (a.to.y - a.from.y) * t;
    if (a.t >= 1) {
      runner.cx = a.to.x; runner.cy = a.to.y;
      runner.tx = a.to.x; runner.ty = a.to.y;
      runner.phaseAnim = null;
      runner.steps++;
      onEnterCell(state, runner);
    }
    return;
  }
  let remaining = runner.speed * dt;
  let guard = 0;
  while (remaining > 0 && guard++ < 8) {
    if (runner.cx === runner.tx && runner.cy === runner.ty) {
      const next = decide(state, runner);
      if (!next) { runner.moving = false; return; }
      runner.tx = next.x; runner.ty = next.y;
      runner.dir = next.dir;
      runner.moving = true;
    }
    const dx = runner.tx - runner.x, dy = runner.ty - runner.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= remaining) {
      runner.x = runner.tx; runner.y = runner.ty;
      runner.cx = runner.tx; runner.cy = runner.ty;
      remaining -= dist;
      runner.steps++;
      onEnterCell(state, runner);
      if (state.phase !== 'playing') return;
    } else {
      runner.x += (dx / dist) * remaining;
      runner.y += (dy / dist) * remaining;
      remaining = 0;
    }
  }
}

function tryStep(state, runner, dir, blocked) {
  if (!dir || !canMove(state.maze, runner.cx, runner.cy, dir, blocked)) return null;
  return { x: runner.cx + dir.dx, y: runner.cy + dir.dy, dir };
}

function decidePlayer(state, runner) {
  const blocked = state.blockedCells();
  if (state.clickPath.length) {
    const nextCell = state.clickPath[0];
    const dir = DIRS.find((d) => runner.cx + d.dx === nextCell.x && runner.cy + d.dy === nextCell.y);
    const step = tryStep(state, runner, dir, blocked);
    if (step) { state.clickPath.shift(); return step; }
    state.clickPath = [];
  }
  return tryStep(state, runner, state.desiredDir, blocked)
    || (state.heldDir && state.heldDir !== state.desiredDir
      ? tryStep(state, runner, state.heldDir, blocked) : null);
}

function decideRival(state, runner) {
  const blocked = state.blockedCells();
  if (runner.hesitate > 0) return null;
  // Hard rival spends its own Pulse on a wall that saves real distance.
  if (state.diff.rivalPulse && runner.pulseCooldown <= 0) {
    const dist = bfsDistances(state.maze, state.exit.x, state.exit.y, blocked);
    const here = dist[key(state.maze, runner.cx, runner.cy)];
    for (const dir of DIRS) {
      const target = phaseTarget(state.maze, runner.cx, runner.cy, dir);
      if (target && dist[key(state.maze, target.x, target.y)] >= 0
          && dist[key(state.maze, target.x, target.y)] < here - 3
          && !(state.door && !state.door.open && target.x === state.door.x && target.y === state.door.y)) {
        runner.pulseCooldown = 14;
        runner.phaseAnim = { from: { x: runner.cx, y: runner.cy }, to: target, t: 0, dur: 0.4 };
        runner.dir = dir;
        pushEvent(state, 'The rival phased through a wall on Hard. Outrageous.');
        return null;
      }
    }
  }
  if (!runner.path.length) {
    runner.path = findPath(state.maze, runner.cx, runner.cy, state.exit.x, state.exit.y, blocked) || [];
    // Human imperfection: at junctions, Easy/Normal sometimes wander.
    if (state.rng() < state.diff.hesitate) {
      const options = DIRS.map((d) => tryStep(state, runner, d, blocked)).filter(Boolean);
      if (options.length > 1 && state.rng() < 0.6) {
        runner.path = [];
        return options[Math.floor(state.rng() * options.length)];
      }
      runner.hesitate = 0.25 + state.rng() * 0.5;
      return null;
    }
  }
  const nextCell = runner.path[0];
  if (!nextCell) return null;
  const dir = DIRS.find((d) => runner.cx + d.dx === nextCell.x && runner.cy + d.dy === nextCell.y);
  const step = tryStep(state, runner, dir, blocked);
  if (!step) { runner.path = []; return null; }
  runner.path.shift();
  return step;
}

function onEnterCell(state, runner) {
  runner.trail.set(key(state.maze, runner.cx, runner.cy), state.time);
  if (runner === state.player) {
    explore(state);
    collectAt(state, runner.cx, runner.cy);
    if (runner.cx === state.exit.x && runner.cy === state.exit.y) finishRun(state, true, 'exit');
  } else if (runner.cx === state.exit.x && runner.cy === state.exit.y) {
    finishRun(state, false, 'rival');
  }
}

function collectAt(state, x, y) {
  for (const shard of state.shards) {
    if (!shard.got && shard.x === x && shard.y === y) {
      shard.got = true;
      state.shardsGot++;
      state.combo++; state.comboTimer = 6;
      const points = 100 * state.combo * state.diff.scoreMul;
      state.score += points;
      const wasReady = state.pulse >= PULSE_MAX;
      state.pulse = clamp(state.pulse + SHARD_CHARGE, 0, PULSE_MAX);
      burst(state, x, y, '#FFC93C', 22);
      floater(state, x, y - 0.4, `+${points}`);
      state.audio?.shard(state.combo);
      if (!wasReady && state.pulse >= PULSE_MAX) {
        pushEvent(state, pickLine(state, 'pulseReady'));
        showBanner(state, 'PULSE READY', 'SPACE TO PHASE THROUGH A WALL', 1.4);
        state.audio?.pulseReady();
      } else pushEvent(state, pickLine(state, 'shard'));
    }
  }
  for (const crystal of state.crystals) {
    if (!crystal.got && crystal.x === x && crystal.y === y) {
      crystal.got = true;
      state.timeLeft += CRYSTAL_SECONDS;
      state.score += 50 * state.diff.scoreMul;
      burst(state, x, y, '#19C2FF', 20);
      floater(state, x, y - 0.4, `+${CRYSTAL_SECONDS}s`, '#19C2FF');
      pushEvent(state, pickLine(state, 'crystal'));
      state.audio?.crystal();
    }
  }
  if (state.sunKey && !state.sunKey.got && state.sunKey.x === x && state.sunKey.y === y) {
    state.sunKey.got = true;
    burst(state, x, y, '#FFC93C', 34, 4);
    floater(state, x, y - 0.4, 'SUN KEY', '#FFC93C');
    pushEvent(state, pickLine(state, 'key'));
    state.audio?.key();
    if (state.door && !state.door.open) {
      state.door.open = true;
      pushEvent(state, pickLine(state, 'door'));
      showBanner(state, 'THE LOCKED HEART OPENS', 'THE TEAL GATE IS REACHABLE', 1.6);
      state.audio?.door();
      if (state.rival) state.rival.path = [];
    }
  }
  if (state.decoy && !state.decoy.revealed && state.decoy.x === x && state.decoy.y === y) {
    state.decoy.revealed = true;
    state.timeLeft = Math.max(1, state.timeLeft - DECOY_PENALTY);
    state.combo = 0;
    burst(state, x, y, '#FF2E63', 24);
    floater(state, x, y - 0.4, `DECOY −${DECOY_PENALTY}s`, '#FF2E63');
    pushEvent(state, pickLine(state, 'decoy'));
    state.audio?.decoy();
  }
}

// --- Pulse phase ---------------------------------------------------------
export function tryPhase(state) {
  const p = state.player;
  if (state.phase !== 'playing' || p.phaseAnim) return false;
  if (state.pulse < PULSE_MAX) { state.audio?.bump(); return false; }
  const dir = state.desiredDir || p.dir;
  const target = phaseTarget(state.maze, p.cx, p.cy, dir);
  if (!target) { state.audio?.bump(); return false; }
  if (state.door && !state.door.open && target.x === state.door.x && target.y === state.door.y) {
    state.audio?.bump(); return false;
  }
  state.pulse = 0;
  state.phases++;
  state.score += 150 * state.diff.scoreMul;
  p.dir = dir;
  p.tx = p.cx; p.ty = p.cy; p.x = p.cx; p.y = p.cy;
  p.phaseAnim = { from: { x: p.cx, y: p.cy }, to: target, t: 0, dur: 0.42 };
  burst(state, p.cx, p.cy, '#FFC93C', 40, 4.4);
  burst(state, target.x, target.y, '#19C2FF', 30, 3.6);
  showBanner(state, 'PULSE!', 'THROUGH THE WALL', 1.1);
  pushEvent(state, pickLine(state, 'phase'));
  state.audio?.phase();
  return true;
}

// --- shifting walls --------------------------------------------------------
function protectedRoutes(state) {
  const blocked = state.blockedCells();
  const routes = [{ from: { x: state.player.cx, y: state.player.cy }, to: state.exit, blocked }];
  if (state.rival) routes.push({ from: { x: state.rival.cx, y: state.rival.cy }, to: state.exit, blocked });
  if (state.sunKey && !state.sunKey.got) {
    routes.push({ from: { x: state.player.cx, y: state.player.cy }, to: state.sunKey, blocked });
  }
  return routes;
}

function applyShift(state) {
  const plan = planWallShift(state.maze, hashSeed(state.runSeed, state.shifts + 1),
    protectedRoutes(state), 5 + Math.floor(state.level.n / 3));
  // Re-verify each change against where the runners stand NOW (they moved
  // during the warning); drop any change that would seal a protected route.
  const applied = [];
  for (const change of plan.changes) {
    const wasWall = hasWall(state.maze, change.x, change.y, change.dir);
    setWall(state.maze, change.x, change.y, change.dir, change.added);
    const ok = protectedRoutes(state).every((r) =>
      isSolvable(state.maze, r.from.x, r.from.y, r.to.x, r.to.y, r.blocked));
    if (ok) applied.push(change);
    else setWall(state.maze, change.x, change.y, change.dir, wasWall);
  }
  state.shifts++;
  state.shiftAnim = { changes: applied, t: 0 };
  state.plannedShift = null;
  state.shiftWarned = false;
  state.shiftIn = state.level.shiftEvery;
  if (state.rival) state.rival.path = [];
  state.clickPath = [];
  showBanner(state, 'THE WALLS HAVE SHIFTED', `${applied.length} WALLS MOVED — ROUTES REWRITTEN`, 1.7);
  pushEvent(state, pickLine(state, 'shift'));
  state.audio?.shift();
}

// --- race telemetry ---------------------------------------------------------
export function raceDistances(state) {
  const blocked = state.blockedCells();
  const dist = bfsDistances(state.maze, state.exit.x, state.exit.y, blocked);
  const playerDist = dist[key(state.maze, state.player.cx, state.player.cy)];
  const rivalDist = state.rival ? dist[key(state.maze, state.rival.cx, state.rival.cy)] : -1;
  return { playerDist, rivalDist, optimal: state.optimal };
}

function finishRun(state, won, reason) {
  if (state.phase === 'finished') return;
  state.phase = 'finished';
  const efficiency = state.player.steps > 0
    ? clamp(state.optimal / Math.max(1, state.player.steps), 0, 1) : 0;
  if (won) state.score += Math.round(state.timeLeft) * 10 * state.diff.scoreMul;
  state.result = {
    won, reason,
    timeUsed: state.time,
    timeLeft: Math.max(0, state.timeLeft),
    shards: state.shardsGot, shardTotal: state.shards.length,
    phases: state.phases, shifts: state.shifts,
    steps: state.player.steps, optimal: state.optimal,
    efficiency,
    score: state.score,
    stars: starsFor({ won, timeLeft: state.timeLeft, par: state.par,
      shards: state.shardsGot, shardTotal: state.shards.length, efficiency }),
  };
  if (won) {
    burst(state, state.exit.x, state.exit.y, '#0E7C7B', 70, 5);
    burst(state, state.exit.x, state.exit.y, '#FFC93C', 50, 4);
    pushEvent(state, pickLine(state, 'win'));
    state.audio?.win();
  } else {
    pushEvent(state, pickLine(state, reason === 'rival' ? 'loseRival' : 'loseTime'));
    state.audio?.lose();
  }
}

// --- main update ------------------------------------------------------------
export function updateRun(state, dt) {
  state.time += dt;
  state.particles = state.particles.filter((p) => state.time - p.born < p.life);
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.2 * dt; p.vx *= 0.985;
  }
  state.floaters = state.floaters.filter((f) => state.time - f.born < f.life);
  if (state.shiftAnim) {
    state.shiftAnim.t += dt / 0.9;
    if (state.shiftAnim.t >= 1) state.shiftAnim = null;
  }
  if (state.phase === 'countdown') {
    const before = Math.ceil(state.countdown);
    state.countdown -= dt;
    if (Math.ceil(state.countdown) !== before && state.countdown > 0) state.audio?.countdown(false);
    if (state.countdown <= 0) {
      state.phase = 'playing';
      showBanner(state, 'RUN!', 'REACH THE TEAL GATE', 0.9);
      state.audio?.countdown(true);
    }
    return;
  }
  if (state.phase !== 'playing' || state.paused) return;

  state.timeLeft -= dt;
  if (state.timeLeft <= 15 && !state.lowTimeWarned) {
    state.lowTimeWarned = true;
    pushEvent(state, pickLine(state, 'lowTime'));
  }
  if (state.timeLeft <= 0) { state.timeLeft = 0; finishRun(state, false, 'time'); return; }

  if (state.comboTimer > 0) { state.comboTimer -= dt; if (state.comboTimer <= 0) state.combo = 0; }
  if (state.rival) {
    state.rival.hesitate = Math.max(0, state.rival.hesitate - dt);
    state.rival.pulseCooldown = Math.max(0, state.rival.pulseCooldown - dt);
  }

  // Shifting walls: warn 3s out (highlight the plan), then rebuild.
  state.shiftIn -= dt;
  if (state.shiftIn <= 3 && !state.shiftWarned) {
    state.shiftWarned = true;
    const plan = planWallShift(state.maze, hashSeed(state.runSeed, state.shifts + 1),
      protectedRoutes(state), 5 + Math.floor(state.level.n / 3));
    state.plannedShift = plan.changes;
    pushEvent(state, pickLine(state, 'shiftWarn'));
    state.audio?.shiftWarn();
  }
  if (state.shiftIn <= 0) applyShift(state);

  const prevCell = key(state.maze, state.player.cx, state.player.cy);
  stepRunner(state, state.player, dt, decidePlayer);
  if (key(state.maze, state.player.cx, state.player.cy) !== prevCell) state.audio?.step();
  if (state.rival && state.phase === 'playing') stepRunner(state, state.rival, dt, decideRival);

  // Leader changes narrate themselves; heartbeat when the race is tight.
  if (state.rival && state.phase === 'playing') {
    const { playerDist, rivalDist } = raceDistances(state);
    const leader = playerDist < rivalDist ? 'player' : rivalDist < playerDist ? 'rival' : 'tie';
    if (state.leader && leader !== state.leader && leader !== 'tie') {
      pushEvent(state, pickLine(state, leader === 'player' ? 'playerLead' : 'rivalLead'));
    }
    if (Math.abs(playerDist - rivalDist) <= 2 && playerDist < state.optimal * 0.45) {
      state.audio?.heartbeat(state.time);
      if (!state.closeWarned) { state.closeWarned = true; pushEvent(state, pickLine(state, 'rivalClose')); }
    }
    state.leader = leader;
  }
}

export function setDesiredDir(state, dir) {
  state.desiredDir = dir;
  state.heldDir = dir;
  state.clickPath = [];
  // Instant reverse, like any good arcade runner.
  const p = state.player;
  if (p.moving && !p.phaseAnim && dir
      && p.tx - p.cx === -dir.dx && p.ty - p.cy === -dir.dy) {
    [p.cx, p.tx] = [p.tx, p.cx];
    [p.cy, p.ty] = [p.ty, p.cy];
    p.dir = dir;
  }
}

export function clickToWalk(state, cell) {
  const path = findPath(state.maze, state.player.cx, state.player.cy,
    cell.x, cell.y, state.blockedCells());
  if (path && path.length) {
    state.clickPath = path;
    state.desiredDir = null;
    return true;
  }
  return false;
}
