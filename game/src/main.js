// main.js — LABYRINTH OF LIGHT entry point: canvas, input, screen flow,
// the attract-mode menu maze, persistence, and screenshot staging.
// Simulation: game.js · Maze logic: maze.js · Drawing: render.js + hud.js

import {
  createRun, updateRun, tryPhase, setDesiredDir, clickToWalk,
  raceDistances, pushEvent, showBanner,
} from './game.js';
import { DIR, hasWall, findPath } from './maze.js';
import { LEVELS } from './levels.js';
import { LabyrinthAudio } from './audio.js';
import { drawBackdrop, drawMaze, drawBanner, drawShiftWarning, drawCountdown } from './render.js';
import {
  drawTopBar, drawRail, drawBottomBar, drawTouchPad,
  drawMenu, drawLevelSelect, drawHowTo, drawPause, drawResult,
} from './hud.js';
import { LAYOUT, mazeGeometry } from './theme.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new LabyrinthAudio();

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = 1280 * dpr;
  canvas.height = 720 * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

// --- persistence ------------------------------------------------------------
const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(`labyrinth-of-light:${key}`)) ?? fallback; }
    catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(`labyrinth-of-light:${key}`, JSON.stringify(value)); } catch { /* private mode */ }
  },
};

const ui = {
  screen: 'menu', // menu | levels | how | game
  mode: 'race',
  difficulty: 'normal',
  levelIndex: 0,
  buttons: [],
  muted: false,
  stars: store.get('stars', []),
  bestTimes: store.get('bestTimes', []),
  bestScore: store.get('bestScore', 0),
  resultSaved: false,
};

let state = null;       // the player's run
let attract = null;     // menu background: a maze solving itself
let attractSeed = 11;

function newAttract() {
  attract = createRun({ levelIndex: 6, mode: 'race', difficulty: 'normal', seed: attractSeed++ });
  attract.phase = 'playing';
  attract.timeLeft = 9999;
  attract.pulse = 100;
}
newAttract();

function startRun(levelIndex = ui.levelIndex, endlessDepth = 0) {
  ui.levelIndex = levelIndex;
  state = createRun({
    levelIndex, mode: ui.mode, difficulty: ui.difficulty,
    seed: (Date.now() % 100000) + levelIndex * 131, endlessDepth,
  });
  state.audio = audio;
  ui.screen = 'game';
  ui.resultSaved = false;
}

function saveResult() {
  if (!state?.result || ui.resultSaved) return;
  ui.resultSaved = true;
  const r = state.result;
  if (r.won && state.mode !== 'endless') {
    ui.stars[state.levelIndex] = Math.max(ui.stars[state.levelIndex] || 0, r.stars);
    const prev = ui.bestTimes[state.levelIndex];
    if (!prev || r.timeUsed < prev) ui.bestTimes[state.levelIndex] = Math.round(r.timeUsed);
    store.set('stars', ui.stars);
    store.set('bestTimes', ui.bestTimes);
  }
  if (r.score > ui.bestScore) { ui.bestScore = r.score; store.set('bestScore', ui.bestScore); }
}

// --- input --------------------------------------------------------------------
const KEY_DIRS = {
  ArrowUp: DIR.N, KeyW: DIR.N,
  ArrowDown: DIR.S, KeyS: DIR.S,
  ArrowLeft: DIR.W, KeyA: DIR.W,
  ArrowRight: DIR.E, KeyD: DIR.E,
};

window.addEventListener('keydown', (event) => {
  audio.ensure();
  if (KEY_DIRS[event.code]) {
    event.preventDefault();
    if (ui.screen === 'game' && state && !state.paused) setDesiredDir(state, KEY_DIRS[event.code]);
    return;
  }
  if (event.code === 'Space') {
    event.preventDefault();
    if (ui.screen === 'game' && state && !state.paused) tryPhase(state);
    else if (ui.screen === 'menu') startRun();
  } else if (event.code === 'KeyP' && ui.screen === 'game' && state) {
    state.paused = !state.paused;
  } else if (event.code === 'KeyM') {
    ui.muted = audio.toggleMute();
  } else if (event.code === 'KeyR' && ui.screen === 'game' && state) {
    startRun(state.levelIndex, state.endlessDepth);
  } else if (event.code === 'Escape') {
    if (ui.screen === 'game') { ui.screen = 'menu'; newAttract(); }
    else ui.screen = 'menu';
  } else if (event.code === 'Enter' && ui.screen === 'menu') {
    startRun();
  }
});

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * 1280,
    y: (event.clientY - rect.top) / rect.height * 720,
  };
}

function handleButton(id) {
  audio.ensure();
  audio.uiClick();
  if (id.startsWith('mode:')) ui.mode = id.slice(5);
  else if (id.startsWith('diff:')) ui.difficulty = id.slice(5);
  else if (id.startsWith('level:')) { ui.levelIndex = Number(id.slice(6)); ui.screen = 'menu'; }
  else if (id.startsWith('touch:')) {
    if (!state) return;
    const what = id.slice(6);
    if (what === 'pulse') tryPhase(state);
    else setDesiredDir(state, DIR[what]);
  }
  else if (id === 'play') startRun();
  else if (id === 'levels') ui.screen = 'levels';
  else if (id === 'how') ui.screen = 'how';
  else if (id === 'back') ui.screen = 'menu';
  else if (id === 'resume' && state) state.paused = false;
  else if (id === 'restart' && state) startRun(state.levelIndex, state.endlessDepth);
  else if (id === 'retry' && state) startRun(state.levelIndex, state.endlessDepth);
  else if (id === 'next' && state) {
    if (state.mode === 'endless') startRun(state.levelIndex, state.endlessDepth + 1);
    else startRun(Math.min(LEVELS.length - 1, state.levelIndex + 1));
  }
  else if (id === 'menu') { ui.screen = 'menu'; newAttract(); }
}

canvas.addEventListener('pointerdown', (event) => {
  audio.ensure();
  const point = canvasPoint(event);
  const hit = [...ui.buttons].reverse().find((b) =>
    point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
  if (hit) { handleButton(hit.id); return; }
  // Click-to-walk: pathfind through the maze to the clicked cell.
  if (ui.screen === 'game' && state && state.phase === 'playing' && !state.paused) {
    const geo = mazeGeometry(state.maze, LAYOUT.mazeFrame);
    const cx = Math.floor((point.x - geo.x) / geo.cell);
    const cy = Math.floor((point.y - geo.y) / geo.cell);
    if (cx >= 0 && cy >= 0 && cx < state.maze.cols && cy < state.maze.rows) {
      clickToWalk(state, { x: cx, y: cy });
    }
  }
});

// --- screenshot staging ---------------------------------------------------------
// ?shot=cover|phase|shift|scale builds a deterministic run, plays it
// forward with the game's own simulation, freezes the decisive moment
// and flags __shotReady. Real renders, never edited.
function simulate(run, seconds, until = null, shardGoal = 0) {
  const dt = 1 / 30;
  for (let t = 0; t < seconds; t += dt) {
    if (run.phase === 'playing' && !run.clickPath.length && !run.player.phaseAnim) {
      let target = (run.door && !run.door.open && run.sunKey && !run.sunKey.got)
        ? run.sunKey : run.exit;
      if (run.shardsGot < shardGoal) {
        // Detour like a real player: nearest shard first, Pulse charging.
        const open = run.shards.filter((sh) => !sh.got)
          .map((sh) => ({ sh, path: findPath(run.maze, run.player.cx, run.player.cy, sh.x, sh.y, run.blockedCells()) }))
          .filter((c) => c.path)
          .sort((a, b) => a.path.length - b.path.length);
        if (open.length) target = open[0].sh;
      }
      clickToWalk(run, target);
    }
    updateRun(run, dt);
    if (until && until(run)) break;
    if (run.phase === 'finished') break;
  }
}

function stageShot(kind) {
  let run;
  if (kind === 'cover') {
    run = createRun({ levelIndex: 5, mode: 'race', difficulty: 'normal', seed: 7 });
    run.phase = 'playing'; run.timeLeft = 74;
    simulate(run, 60, (r) => r.shardsGot >= 3 && raceDistances(r).playerDist <= r.optimal * 0.52, 3);
    run.pulse = 100;
    run.shiftIn = 2.4; run.shiftWarned = false;
    updateRun(run, 1 / 30); // triggers the shift warning + highlighted walls
    pushEvent(run, 'PULSE READY — one wall is about to stop mattering.');
    pushEvent(run, 'Walls shifting in 3…2…1 — gold opens, magenta closes.');
    run.banner = null;
  } else if (kind === 'phase') {
    run = createRun({ levelIndex: 3, mode: 'race', difficulty: 'normal', seed: 21 });
    run.phase = 'playing'; run.timeLeft = 63;
    simulate(run, 60, (r) => r.shardsGot >= 3 && raceDistances(r).playerDist <= r.optimal * 0.62
      && [DIR.E, DIR.N, DIR.S, DIR.W].some((d) => hasWall(r.maze, r.player.cx, r.player.cy, d)
        && r.player.cx + d.dx >= 0 && r.player.cy + d.dy >= 0
        && r.player.cx + d.dx < r.maze.cols && r.player.cy + d.dy < r.maze.rows), 3);
    run.pulse = 100;
    const p = run.player;
    p.x = p.cx; p.y = p.cy; p.tx = p.cx; p.ty = p.cy;
    const dir = [DIR.E, DIR.N, DIR.S, DIR.W].find((d) => hasWall(run.maze, p.cx, p.cy, d)
      && p.cx + d.dx >= 0 && p.cy + d.dy >= 0
      && p.cx + d.dx < run.maze.cols && p.cy + d.dy < run.maze.rows
      && !(run.door && !run.door.open && p.cx + d.dx === run.door.x && p.cy + d.dy === run.door.y));
    setDesiredDir(run, dir);
    tryPhase(run);
    updateRun(run, 0.19); // freeze mid-wall, burst in the air
    if (run.banner) run.banner.until = run.time + 30;
  } else if (kind === 'shift') {
    run = createRun({ levelIndex: 6, mode: 'race', difficulty: 'normal', seed: 33 });
    run.phase = 'playing'; run.timeLeft = 88;
    simulate(run, 60, (r) => r.shardsGot >= 2 && raceDistances(r).playerDist <= r.optimal * 0.6, 2);
    run.pulse = Math.max(run.pulse, 68);
    run.shiftIn = 0.01; run.shiftWarned = true;
    run.plannedShift = null;
    updateRun(run, 1 / 30); // the shift lands
    updateRun(run, 0.22);   // walls caught mid-slide
    if (run.banner) run.banner.until = run.time + 30;
    pushEvent(run, 'The rival is rerouting — the old line is gone.');
  } else { // scale: largest labyrinth, run complete, win stats over the map
    run = createRun({ levelIndex: 9, mode: 'race', difficulty: 'normal', seed: 5 });
    run.phase = 'playing'; run.timeLeft = run.par;
    simulate(run, 200, null, 5);
    for (let y = 0; y < run.maze.rows; y++) {
      for (let x = 0; x < run.maze.cols; x++) run.explored.add(y * run.maze.cols + x);
    }
    run.pulse = 100;
  }
  state = run;
  ui.screen = 'game';
  ui.difficulty = run.difficulty;
  ui.mode = run.mode;
  ui.levelIndex = run.levelIndex;
  return run;
}

// --- frame ----------------------------------------------------------------------
function draw() {
  ui.buttons = [];
  const shown = ui.screen === 'game' && state ? state : attract;
  drawBackdrop(ctx, shown.time);
  if (ui.screen === 'game' && state) {
    drawMaze(ctx, state);
    drawTopBar(ctx, state);
    drawRail(ctx, state);
    drawBottomBar(ctx, state, ui);
    drawTouchPad(ctx, state, ui);
    drawShiftWarning(ctx, state);
    drawBanner(ctx, state);
    drawCountdown(ctx, state);
    if (state.paused) drawPause(ctx, ui);
    if (state.phase === 'finished') drawResult(ctx, state, ui);
  } else {
    drawMaze(ctx, attract);
    ctx.fillStyle = 'rgba(8,9,26,0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    if (ui.screen === 'levels') drawLevelSelect(ctx, ui);
    else if (ui.screen === 'how') drawHowTo(ctx, ui);
    else drawMenu(ctx, ui);
  }
}

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  stageShot(shot);
  draw();
  window.__shotReady = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (ui.screen === 'game' && state) {
      updateRun(state, dt);
      if (state.phase === 'finished') saveResult();
    } else {
      // Attract mode: the menu maze solves itself behind the panels.
      if (attract.phase === 'finished') newAttract();
      if (!attract.clickPath.length && !attract.player.phaseAnim) {
        const target = (attract.door && !attract.door.open && attract.sunKey && !attract.sunKey.got)
          ? attract.sunKey : attract.exit;
        clickToWalk(attract, target);
      }
      attract.timeLeft = 9999;
      updateRun(attract, dt);
    }
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Test hooks: the headless harness drives the real game through these.
window.__labyrinth = {
  get state() { return state; },
  get ui() { return ui; },
  startRun, stageShot, tryPhase: () => state && tryPhase(state),
  setDesiredDir: (name) => state && setDesiredDir(state, DIR[name]),
  update: (dt) => state && updateRun(state, dt),
  findPath,
};
