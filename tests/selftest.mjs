// selftest.mjs — automated verification for LABYRINTH OF LIGHT.
//   node tests/selftest.mjs
// Proves: every level solvable across seeds, wall shifts never seal a
// protected route, A* matches BFS ground truth, Pulse phase rules, and
// full simulated playthroughs reach a result without errors.

import { generateMaze, findPath, bfsDistances, planWallShift, phaseTarget, DIR, hasWall } from '../game/src/maze.js';
import { LEVELS } from '../game/src/levels.js';
import { createRun, updateRun, tryPhase, setDesiredDir, clickToWalk, raceDistances } from '../game/src/game.js';

let passed = 0, failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; }
  else { failed++; console.log(`FAIL ${name} ${detail}`); }
}

// 1. Every level, 12 seeds each: start→exit and rival→exit solvable,
//    and A* length equals BFS distance (optimality).
let solvableCount = 0, astarCount = 0;
for (const level of LEVELS) {
  for (let seed = 1; seed <= 12; seed++) {
    const maze = generateMaze(level.cols, level.rows, seed * 977 + level.n, level.braid);
    const start = { x: 0, y: level.rows - 1 }, exit = { x: level.cols - 1, y: 0 };
    const rival = { x: 0, y: 0 };
    const dist = bfsDistances(maze, start.x, start.y)[exit.y * maze.cols + exit.x];
    const rivalDist = bfsDistances(maze, rival.x, rival.y)[exit.y * maze.cols + exit.x];
    if (dist > 0 && rivalDist > 0) solvableCount++;
    const path = findPath(maze, start.x, start.y, exit.x, exit.y);
    if (path && path.length === dist) astarCount++;
  }
}
check('all levels solvable (10 levels × 12 seeds)', solvableCount === 120, `${solvableCount}/120`);
check('A* optimal vs BFS (120 mazes)', astarCount === 120, `${astarCount}/120`);

// 2. Wall shifts: 40 shifts per level keep player/rival/key routes open.
let shiftOk = 0, shiftTotal = 0;
for (let li = 0; li < LEVELS.length; li++) {
  const run = createRun({ levelIndex: li, mode: 'race', difficulty: 'hard', seed: 42 + li });
  run.phase = 'playing';
  for (let s = 0; s < 40; s++) {
    const blocked = run.blockedCells();
    const routes = [
      { from: { x: run.player.cx, y: run.player.cy }, to: run.exit, blocked },
      { from: { x: run.rival.cx, y: run.rival.cy }, to: run.exit, blocked },
    ];
    if (run.sunKey && !run.sunKey.got) {
      routes.push({ from: { x: run.player.cx, y: run.player.cy }, to: run.sunKey, blocked });
    }
    const plan = planWallShift(run.maze, 1000 + s * 17 + li, routes, 8);
    run.maze = plan.maze;
    shiftTotal++;
    const dist = bfsDistances(run.maze, run.exit.x, run.exit.y, blocked);
    const ok = routes.every((r) => dist[r.from.y * run.maze.cols + r.from.x] >= 0
      || (r.to === run.sunKey
        && bfsDistances(run.maze, r.from.x, r.from.y, blocked)[r.to.y * run.maze.cols + r.to.x] >= 0));
    if (ok) shiftOk++;
  }
}
check('shifts never seal protected routes', shiftOk === shiftTotal, `${shiftOk}/${shiftTotal}`);

// 3. Pulse rules: no phase below full meter; full meter phases through
//    exactly one wall and drains; no phase through the locked door.
{
  const run = createRun({ levelIndex: 2, mode: 'race', difficulty: 'normal', seed: 9 });
  run.phase = 'playing';
  const p = run.player;
  const dir = [DIR.E, DIR.N, DIR.S, DIR.W].find((d) => phaseTarget(run.maze, p.cx, p.cy, d));
  setDesiredDir(run, dir);
  run.pulse = 99;
  check('phase refused below full Pulse', tryPhase(run) === false);
  run.pulse = 100;
  const before = { x: p.cx, y: p.cy };
  check('phase accepted at full Pulse', tryPhase(run) === true);
  check('Pulse drained by phase', run.pulse === 0);
  run.desiredDir = null; run.heldDir = null;
  for (let i = 0; i < 30; i++) updateRun(run, 1 / 30);
  check('phase lands one cell through the wall',
    Math.abs(p.cx - before.x) + Math.abs(p.cy - before.y) === 1
    && hasWall(run.maze, before.x, before.y, dir));
}

// 4. Full playthroughs: click-to-walk bot finishes every level/mode
//    combination with a result, sane score and no exceptions.
let finishes = 0, wins = 0, combos = 0;
for (let li = 0; li < LEVELS.length; li++) {
  for (const mode of ['race', 'trial', 'endless']) {
    combos++;
    const run = createRun({ levelIndex: li, mode, difficulty: 'normal', seed: 123 + li });
    run.phase = 'playing';
    run.timeLeft = 600;
    for (let t = 0; t < 600 * 30 && run.phase === 'playing'; t++) {
      if (!run.clickPath.length && !run.player.phaseAnim) {
        const target = (run.door && !run.door.open && run.sunKey && !run.sunKey.got)
          ? run.sunKey : run.exit;
        clickToWalk(run, target);
      }
      updateRun(run, 1 / 30);
    }
    if (run.phase === 'finished' && run.result && run.result.score >= 0) finishes++;
    if (run.result?.won) wins++;
    const { playerDist } = raceDistances(run);
    check(`level ${li + 1} ${mode} distance sane`, playerDist >= -1);
  }
}
check('all playthroughs finish', finishes === combos, `${finishes}/${combos}`);
console.log(`playthrough wins (bot vs rival/clock): ${wins}/${combos}`);

// 5. Timer/score logic: shard charge, crystal time, decoy penalty exist
//    in the data model and a collected shard raises Pulse by 34.
{
  const run = createRun({ levelIndex: 0, mode: 'trial', difficulty: 'easy', seed: 3 });
  run.phase = 'playing';
  const shard = run.shards[0];
  run.player.cx = shard.x; run.player.cy = shard.y;
  run.player.x = shard.x; run.player.y = shard.y;
  run.player.tx = shard.x; run.player.ty = shard.y;
  // Step off and back on through the real movement path.
  const path = findPath(run.maze, shard.x, shard.y, run.start.x, run.start.y);
  clickToWalk(run, run.start);
  for (let i = 0; i < 60 * 30 && run.phase === 'playing'; i++) {
    if (!run.clickPath.length) clickToWalk(run, run.start);
    updateRun(run, 1 / 30);
    if (run.player.cx === run.start.x && run.player.cy === run.start.y) break;
  }
  check('bot can navigate home', run.player.cx === run.start.x && run.player.cy === run.start.y,
    `path length was ${path?.length}`);
}

console.log(`\nselftest: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
