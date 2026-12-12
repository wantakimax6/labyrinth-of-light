// hud.js — the broadcast layer: score bug, race bar, Pulse meter,
// minimap that fills as you explore, live stats, event log, commentary
// ticker, menus, level select, how-to-play and result panels.
// Every system is visible in one frame, on purpose.

import { raceDistances, key } from './game.js';
import { LEVELS, DIFFICULTIES, MODES, PULSE_MAX } from './levels.js';
import {
  PALETTE, LAYOUT, FONT, panel, label, pill, roundRect,
  formatClock, formatClockShort,
} from './theme.js';
import { clamp } from './rng.js';

export function button(ctx, ui, id, x, y, w, h, text, {
  fill = 'rgba(38,42,99,0.95)', color = PALETTE.white, font = FONT.bold(16),
  stroke = 'rgba(124,131,232,0.6)', selected = false,
} = {}) {
  ui.buttons.push({ id, x, y, w, h });
  ctx.save();
  if (selected) { ctx.shadowColor = PALETTE.gold; ctx.shadowBlur = 16; }
  roundRect(ctx, x, y, w, h, 11);
  ctx.fillStyle = selected ? PALETTE.gold : fill;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = selected ? PALETTE.white : stroke;
  ctx.lineWidth = selected ? 2.4 : 1.5;
  ctx.stroke();
  label(ctx, text, x + w / 2, y + h / 2 + 0.5,
    { font, color: selected ? PALETTE.indigo : color, align: 'center' });
  ctx.restore();
}

function drawScoreBug(ctx, state, x, y) {
  label(ctx, `LEVEL ${state.level.n} · ${state.level.name.toUpperCase()}`, x, y + 14,
    { font: FONT.bold(14), color: PALETTE.cyan });
  const danger = state.timeLeft <= 15 && state.phase === 'playing';
  ctx.save();
  if (danger) { ctx.shadowColor = PALETTE.magenta; ctx.shadowBlur = 18; }
  label(ctx, formatClock(state.timeLeft), x, y + 48,
    { font: FONT.display(46), color: danger ? PALETTE.magenta : PALETTE.white });
  ctx.restore();
  label(ctx, 'TIME LEFT', x + 150, y + 34, { font: FONT.bold(11), color: 'rgba(255,246,232,0.62)' });
  label(ctx, `PAR ${formatClockShort(state.par)}`, x + 150, y + 54,
    { font: FONT.bold(13), color: 'rgba(255,246,232,0.85)' });
  // Shard pips.
  const total = state.shards.length;
  for (let i = 0; i < total; i++) {
    const px = x + 234 + (i % 8) * 16, py = y + 26 + Math.floor(i / 8) * 20;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = i < state.shardsGot ? PALETTE.gold : 'rgba(255,201,60,0.22)';
    if (i < state.shardsGot) { ctx.shadowColor = PALETTE.gold; ctx.shadowBlur = 7; }
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  }
  label(ctx, `SHARDS ${state.shardsGot}/${total}`, x + 234, y + 68,
    { font: FONT.bold(12), color: PALETTE.gold });
}

function drawRaceBar(ctx, state, x, y, w) {
  label(ctx, state.rival ? 'RACE TO THE GATE — TRUE PATH DISTANCE' : 'ROUTE TO THE GATE — TRUE PATH DISTANCE',
    x + w / 2, y + 8, { font: FONT.bold(11), color: 'rgba(255,246,232,0.75)', align: 'center' });
  const trackY = y + 44;
  roundRect(ctx, x, trackY - 9, w, 18, 9);
  ctx.fillStyle = 'rgba(16,18,43,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(124,131,232,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Distance ticks.
  ctx.fillStyle = 'rgba(255,246,232,0.28)';
  for (let i = 1; i < 10; i++) ctx.fillRect(x + (w / 10) * i - 1, trackY - 6, 2, 12);
  const { playerDist, rivalDist } = raceDistances(state);
  const span = state.optimal + 8;
  const progress = (d) => clamp(1 - Math.max(0, d) / span, 0.02, 0.985);
  const marker = (d, color, name, above) => {
    const mx = x + progress(d) * w;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(mx, trackY, 12, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    label(ctx, name, mx, trackY + (above ? -22 : 24),
      { font: FONT.bold(11), color, align: 'center' });
    ctx.restore();
    return mx;
  };
  if (state.rival) marker(rivalDist, PALETTE.magenta, `RIVAL · ${Math.max(0, rivalDist)}`, false);
  marker(playerDist, PALETTE.cyan, `YOU · ${Math.max(0, playerDist)}`, true);
  // Exit flag at the end of the track.
  const fx = x + w - 4;
  ctx.strokeStyle = PALETTE.white;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(fx, trackY - 16); ctx.lineTo(fx, trackY + 12); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(fx, trackY - 16); ctx.lineTo(fx - 18, trackY - 10); ctx.lineTo(fx, trackY - 4);
  ctx.closePath();
  ctx.fillStyle = PALETTE.tealBright;
  ctx.fill();
  label(ctx, 'EXIT', fx - 9, trackY + 25, { font: FONT.bold(11), color: PALETTE.tealBright, align: 'center' });
}

function drawPulseMeter(ctx, state, x, y, w) {
  const ready = state.pulse >= PULSE_MAX;
  const flash = ready && Math.sin(state.time * 9) > -0.25;
  label(ctx, ready ? 'PULSE READY — SPACE TO PHASE' : 'PULSE — COLLECT SHARDS',
    x + w / 2, y + 12,
    { font: FONT.bold(13), color: flash ? PALETTE.gold : 'rgba(255,246,232,0.8)', align: 'center' });
  const segments = 10, gap = 4;
  const segW = (w - gap * (segments - 1)) / segments;
  for (let i = 0; i < segments; i++) {
    const filled = state.pulse / PULSE_MAX * segments > i;
    ctx.save();
    if (filled) { ctx.shadowColor = PALETTE.gold; ctx.shadowBlur = ready ? 13 : 7; }
    roundRect(ctx, x + i * (segW + gap), y + 24, segW, 20, 5);
    ctx.fillStyle = filled ? (flash ? '#FFE9A8' : PALETTE.gold) : 'rgba(255,201,60,0.16)';
    ctx.fill();
    ctx.restore();
  }
  pill(ctx, x, y + 52, 92, 20, state.diff.label,
    { fill: state.difficulty === 'hard' ? PALETTE.magenta : state.difficulty === 'easy' ? PALETTE.tealBright : PALETTE.cyan });
  pill(ctx, x + 100, y + 52, 92, 20, MODES[state.mode].label, { fill: PALETTE.gold });
  label(ctx, `SCORE ${state.score.toLocaleString('en-US')}`, x + w, y + 62,
    { font: FONT.display(22), color: PALETTE.white, align: 'right' });
}

export function drawTopBar(ctx, state) {
  const bar = LAYOUT.topBar;
  panel(ctx, bar.x, bar.y, bar.w, bar.h);
  drawScoreBug(ctx, state, bar.x + 18, bar.y + 6);
  ctx.strokeStyle = 'rgba(124,131,232,0.35)';
  ctx.beginPath(); ctx.moveTo(bar.x + 372, bar.y + 12); ctx.lineTo(bar.x + 372, bar.y + bar.h - 12); ctx.stroke();
  drawRaceBar(ctx, state, bar.x + 392, bar.y + 8, 470);
  ctx.beginPath(); ctx.moveTo(bar.x + 882, bar.y + 12); ctx.lineTo(bar.x + 882, bar.y + bar.h - 12); ctx.stroke();
  drawPulseMeter(ctx, state, bar.x + 900, bar.y + 6, 332);
}

function drawMinimap(ctx, state, x, y, w, h) {
  const { maze } = state;
  label(ctx, 'MAP — FILLS AS YOU GO', x, y + 10, { font: FONT.bold(12), color: PALETTE.cyan });
  const mapY = y + 22, mapH = h - 22;
  const cell = Math.min(w / maze.cols, mapH / maze.rows);
  const ox = x + (w - cell * maze.cols) / 2, oy = mapY + (mapH - cell * maze.rows) / 2;
  roundRect(ctx, ox - 4, oy - 4, cell * maze.cols + 8, cell * maze.rows + 8, 8);
  ctx.fillStyle = 'rgba(10,11,30,0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(124,131,232,0.5)';
  ctx.stroke();
  for (let cy = 0; cy < maze.rows; cy++) for (let cx = 0; cx < maze.cols; cx++) {
    const k = key(maze, cx, cy);
    if (state.player.trail.has(k)) ctx.fillStyle = 'rgba(255,201,60,0.95)';
    else if (state.rival?.trail.has(k)) ctx.fillStyle = 'rgba(255,46,99,0.8)';
    else if (state.explored.has(k)) ctx.fillStyle = 'rgba(124,131,232,0.55)';
    else continue;
    ctx.fillRect(ox + cx * cell + 0.5, oy + cy * cell + 0.5, cell - 1, cell - 1);
  }
  const dot = (cx, cy, color, r) => {
    ctx.save();
    ctx.shadowColor = color; ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
    ctx.restore();
  };
  for (const shard of state.shards) {
    if (!shard.got && state.explored.has(key(maze, shard.x, shard.y))) dot(shard.x, shard.y, PALETTE.gold, 2.4);
  }
  dot(state.exit.x, state.exit.y, PALETTE.tealBright, 5);
  if (state.rival) dot(state.rival.x, state.rival.y, PALETTE.magenta, 4.4);
  dot(state.player.x, state.player.y, PALETTE.cyan, 4.8);
  const pct = Math.round(state.explored.size / (maze.cols * maze.rows) * 100);
  label(ctx, `${pct}% MAPPED`, x + w, y + 10,
    { font: FONT.bold(12), color: PALETTE.gold, align: 'right' });
}

function statRow(ctx, x, y, w, name, value, color = PALETTE.white) {
  label(ctx, name, x, y, { font: FONT.bold(12), color: 'rgba(255,246,232,0.66)' });
  label(ctx, value, x + w, y, { font: FONT.display(19), color, align: 'right' });
}

export function drawRail(ctx, state) {
  const rail = LAYOUT.rail;
  panel(ctx, rail.x, rail.y, rail.w, rail.h);
  const x = rail.x + 16, w = rail.w - 32;
  drawMinimap(ctx, state, x, rail.y + 8, w, 134);
  let y = rail.y + 152;
  ctx.strokeStyle = 'rgba(124,131,232,0.35)';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
  y += 18;
  label(ctx, 'OBJECTIVE', x, y, { font: FONT.bold(12), color: PALETTE.cyan });
  const objective = state.door && !state.door.open
    ? (state.sunKey?.got ? 'The heart is open — run for the teal gate.'
      : 'Find the Sun Key, open the locked heart, reach the gate.')
    : state.mode === 'trial' ? 'Beat the par clock. Shards charge your Pulse.'
    : 'Reach the teal gate before the rival. Gold trail = your route.';
  wrapText(ctx, objective, x, y + 19, w, 16, FONT.body(14), PALETTE.white);
  y += 52;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
  y += 20;
  const { playerDist } = raceDistances(state);
  const efficiency = state.player.steps > 0
    ? Math.round(clamp(state.optimal / state.player.steps, 0, 1) * 100) : 100;
  statRow(ctx, x, y, w, 'PATH TO EXIT', `${Math.max(0, playerDist)} CELLS`, PALETTE.tealBright); y += 22;
  statRow(ctx, x, y, w, 'COMBO', state.combo > 1 ? `×${state.combo}` : '—', PALETTE.gold); y += 22;
  statRow(ctx, x, y, w, 'PHASES USED', String(state.phases), PALETTE.cyan); y += 22;
  statRow(ctx, x, y, w, 'ROUTE EFFICIENCY', `${efficiency}%`); y += 22;
  statRow(ctx, x, y, w, 'WALL SHIFTS', String(state.shifts), PALETTE.magenta); y += 25;
  // Shift countdown bar.
  label(ctx, state.shiftWarned ? 'WALLS SHIFTING…' : 'NEXT WALL SHIFT', x, y,
    { font: FONT.bold(12), color: state.shiftWarned ? PALETTE.magenta : 'rgba(255,246,232,0.66)' });
  label(ctx, `${Math.max(0, state.shiftIn).toFixed(0)}s`, x + w, y,
    { font: FONT.display(18), color: PALETTE.white, align: 'right' });
  y += 14;
  roundRect(ctx, x, y, w, 10, 5);
  ctx.fillStyle = 'rgba(255,46,99,0.18)';
  ctx.fill();
  const frac = clamp(1 - state.shiftIn / state.level.shiftEvery, 0, 1);
  if (frac > 0) {
    roundRect(ctx, x, y, Math.max(10, w * frac), 10, 5);
    ctx.fillStyle = state.shiftWarned ? PALETTE.magenta : '#B84A7E';
    ctx.fill();
  }
  y += 26;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
  y += 18;
  label(ctx, 'LIVE COMMENTARY', x, y, { font: FONT.bold(12), color: PALETTE.cyan });
  y += 8;
  for (const event of state.events.slice(0, 3)) {
    y += 16;
    y = wrapText(ctx, `• ${event.text}`, x, y, w, 15, FONT.body(12.5), 'rgba(255,246,232,0.88)', 2) - 4;
    if (y > rail.y + rail.h - 24) break;
  }
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, font, color, maxLines = 3) {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const words = text.split(' ');
  let line = '', lines = 0, cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      cy += lineHeight; lines++;
      if (lines >= maxLines) { ctx.restore(); return cy; }
      line = word;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, cy);
  ctx.restore();
  return cy + lineHeight;
}

export function drawBottomBar(ctx, state, ui) {
  const bar = LAYOUT.bottomBar;
  panel(ctx, bar.x, bar.y, bar.w, bar.h);
  // Commentary ticker, scrolling like a broadcast lower-third.
  const tickerText = state.events.map((e) => e.text).join('   ◆   ')
    + '   ◆   LABYRINTH OF LIGHT — every wall you pass lights up gold.   ◆   ';
  ctx.save();
  roundRect(ctx, bar.x + 14, bar.y + 10, 900, 34, 9);
  ctx.fillStyle = 'rgba(10,11,30,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,60,0.45)';
  ctx.stroke();
  ctx.clip();
  ctx.font = FONT.bold(16);
  const textW = ctx.measureText(tickerText).width;
  const offset = (state.time * 62) % Math.max(1, textW);
  ctx.fillStyle = PALETTE.gold;
  ctx.textBaseline = 'middle';
  ctx.fillText(tickerText, bar.x + 24 - offset, bar.y + 28);
  ctx.fillText(tickerText, bar.x + 24 - offset + textW, bar.y + 28);
  ctx.restore();
  pill(ctx, bar.x + 928, bar.y + 14, 96, 26, 'LIVE', { fill: PALETTE.magenta, color: PALETTE.white, font: FONT.bold(14) });
  label(ctx, ui.muted ? 'SOUND OFF (M)' : 'SOUND ON (M)', bar.x + bar.w - 16, bar.y + 27,
    { font: FONT.bold(13), color: 'rgba(255,246,232,0.8)', align: 'right' });
  label(ctx, 'MOVE  WASD / ARROWS / CLICK-TO-WALK      PULSE  SPACE      PAUSE  P      RESTART  R      MENU  ESC',
    bar.x + 18, bar.y + 66, { font: FONT.bold(15), color: PALETTE.white });
  label(ctx, 'Touch: on-screen D-pad + PULSE button', bar.x + bar.w - 16, bar.y + 66,
    { font: FONT.body(13), color: 'rgba(255,246,232,0.62)', align: 'right' });
}

export function drawTouchPad(ctx, state, ui) {
  const frame = LAYOUT.mazeFrame;
  const cx = frame.x + frame.w - 86, cy = frame.y + frame.h - 86;
  const size = 46;
  const dirs = [
    ['touch:N', cx - size / 2, cy - size - 4, '▲'],
    ['touch:S', cx - size / 2, cy + 4, '▼'],
    ['touch:W', cx - size - 4, cy - size / 2, '◀'],
    ['touch:E', cx + 4, cy - size / 2, '▶'],
  ];
  ctx.save();
  ctx.globalAlpha = 0.88;
  for (const [id, x, y, glyph] of dirs) {
    ui.buttons.push({ id, x, y, w: size, h: size });
    roundRect(ctx, x, y, size, size, 12);
    ctx.fillStyle = 'rgba(24,27,62,0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(25,194,255,0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    label(ctx, glyph, x + size / 2, y + size / 2 + 1,
      { font: FONT.bold(19), color: PALETTE.cyan, align: 'center' });
  }
  const ready = state.pulse >= PULSE_MAX;
  ui.buttons.push({ id: 'touch:pulse', x: cx - 150, y: cy - 26, w: 92, h: 52 });
  roundRect(ctx, cx - 150, cy - 26, 92, 52, 14);
  ctx.fillStyle = ready ? PALETTE.gold : 'rgba(24,27,62,0.82)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  label(ctx, 'PULSE', cx - 104, cy + 1,
    { font: FONT.display(20), color: ready ? PALETTE.indigo : 'rgba(255,201,60,0.75)', align: 'center' });
  ctx.restore();
}

// --- menus & overlays -------------------------------------------------------

export function drawMenu(ctx, ui) {
  const x = 54, y = 118, w = 640, h = 492;
  panel(ctx, x, y, w, h, { fill: 'rgba(13,15,38,0.93)', stroke: 'rgba(255,201,60,0.55)', r: 20 });
  label(ctx, 'LABYRINTH', x + 36, y + 58, { font: FONT.display(72), color: PALETTE.white });
  ctx.save();
  ctx.shadowColor = 'rgba(255,201,60,0.7)';
  ctx.shadowBlur = 24;
  label(ctx, 'OF LIGHT', x + 36, y + 122, { font: FONT.display(72), color: PALETTE.gold });
  ctx.restore();
  wrapText(ctx, 'Race a living, shifting maze. Every wall you pass lights up gold, '
    + 'shards charge your Pulse, and a full Pulse phases you through one wall — '
    + 'while the maze rebuilds itself and a magenta rival hunts the same teal gate.',
    x + 36, y + 162, w - 72, 20, FONT.body(16), 'rgba(255,246,232,0.92)', 3);
  let by = y + 220;
  label(ctx, 'MODE', x + 36, by, { font: FONT.bold(13), color: PALETTE.cyan });
  Object.values(MODES).forEach((mode, i) => {
    button(ctx, ui, `mode:${mode.id}`, x + 36 + i * 196, by + 14, 184, 44, mode.label,
      { selected: ui.mode === mode.id, font: FONT.display(20) });
  });
  label(ctx, MODES[ui.mode].blurb, x + 36, by + 76, { font: FONT.body(14), color: 'rgba(255,246,232,0.8)' });
  by += 98;
  label(ctx, 'DIFFICULTY', x + 36, by, { font: FONT.bold(13), color: PALETTE.cyan });
  Object.values(DIFFICULTIES).forEach((diff, i) => {
    button(ctx, ui, `diff:${diff.id}`, x + 36 + i * 196, by + 14, 184, 40, diff.label,
      { selected: ui.difficulty === diff.id, font: FONT.display(19) });
  });
  by += 70;
  button(ctx, ui, 'play', x + 36, by, 280, 58, `▶  PLAY LEVEL ${ui.levelIndex + 1}`,
    { fill: PALETTE.teal, font: FONT.display(25), stroke: PALETTE.tealBright });
  button(ctx, ui, 'levels', x + 332, by, 124, 58, 'LEVELS', { font: FONT.display(20) });
  button(ctx, ui, 'how', x + 468, by, 136, 58, 'HOW TO PLAY', { font: FONT.display(18) });
  label(ctx, `${LEVELS[ui.levelIndex].name} · ${LEVELS[ui.levelIndex].cols}×${LEVELS[ui.levelIndex].rows} · walls shift every ${LEVELS[ui.levelIndex].shiftEvery}s`
    + (ui.bestScore ? ` · best score ${ui.bestScore.toLocaleString('en-US')}` : ''),
    x + 36, by + 76, { font: FONT.body(14), color: 'rgba(255,246,232,0.75)' });

  // Feature rail: the systems, named, so the menu itself teaches the game.
  const fx = 724, fw = 502;
  panel(ctx, fx, y, fw, h, { fill: 'rgba(13,15,38,0.88)', r: 20 });
  label(ctx, 'THE SYSTEMS', fx + 28, y + 36, { font: FONT.display(30), color: PALETTE.cyan });
  const features = [
    ['◆ GOLD LIGHT TRAIL', 'Your route stays lit. The map fills as you explore.', PALETTE.gold],
    ['⬢ PULSE PHASE', 'Three shards fill the meter. Space walks through one wall.', PALETTE.gold],
    ['⚠ SHIFTING WALLS', 'Every few seconds the maze rebuilds — never sealing the exit.', PALETTE.magenta],
    ['● MAGENTA RIVAL', 'An A* runner with its own trail. Race bar uses true path distance.', PALETTE.magenta],
    ['⬟ TIME CRYSTALS · SUN KEY', '+5s crystals, locked hearts, decoy gates, fogfall.', PALETTE.cyan],
    ['★ 10 LEVELS · 3 MODES', 'Race, Time Trial and Endless. Stars and best times saved.', PALETTE.tealBright],
  ];
  let fy = y + 80;
  for (const [title, body, color] of features) {
    label(ctx, title, fx + 28, fy, { font: FONT.bold(17), color });
    wrapText(ctx, body, fx + 28, fy + 21, fw - 56, 17, FONT.body(14), 'rgba(255,246,232,0.88)', 2);
    fy += 52;
  }
}

export function drawLevelSelect(ctx, ui) {
  panel(ctx, 120, 92, 1040, 536, { fill: 'rgba(13,15,38,0.95)', stroke: 'rgba(255,201,60,0.5)', r: 20 });
  label(ctx, 'CHOOSE YOUR LABYRINTH', 640, 140,
    { font: FONT.display(44), color: PALETTE.white, align: 'center' });
  label(ctx, 'Ten mazes, growing teeth. Stars are earned, never given.',
    640, 176, { font: FONT.body(16), color: 'rgba(255,246,232,0.8)', align: 'center' });
  LEVELS.forEach((level, i) => {
    const col = i % 5, row = Math.floor(i / 5);
    const x = 156 + col * 198, y = 206 + row * 168, w = 182, h = 150;
    const stars = ui.stars[i] || 0;
    ui.buttons.push({ id: `level:${i}`, x, y, w, h });
    ctx.save();
    if (i === ui.levelIndex) { ctx.shadowColor = PALETTE.gold; ctx.shadowBlur = 18; }
    roundRect(ctx, x, y, w, h, 14);
    ctx.fillStyle = i === ui.levelIndex ? 'rgba(58,46,16,0.95)' : 'rgba(27,30,71,0.95)';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = i === ui.levelIndex ? PALETTE.gold : 'rgba(124,131,232,0.5)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
    label(ctx, `LEVEL ${level.n}`, x + 16, y + 26, { font: FONT.bold(13), color: PALETTE.cyan });
    wrapText(ctx, level.name, x + 16, y + 52, w - 28, 21, FONT.display(22), PALETTE.white, 2);
    label(ctx, `${level.cols}×${level.rows} · shift ${level.shiftEvery}s${level.fog ? ' · fog' : ''}${level.keyDoor ? ' · key' : ''}`,
      x + 16, y + 96, { font: FONT.body(12.5), color: 'rgba(255,246,232,0.72)' });
    label(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), x + 16, y + 122,
      { font: FONT.bold(21), color: PALETTE.gold });
    if (ui.bestTimes[i]) {
      label(ctx, `best ${formatClockShort(ui.bestTimes[i])}`, x + w - 14, y + 122,
        { font: FONT.bold(13), color: PALETTE.tealBright, align: 'right' });
    }
  });
  button(ctx, ui, 'back', 540, 560, 200, 48, 'BACK', { font: FONT.display(20) });
}

export function drawHowTo(ctx, ui) {
  panel(ctx, 190, 78, 900, 564, { fill: 'rgba(13,15,38,0.96)', stroke: 'rgba(25,194,255,0.55)', r: 20 });
  label(ctx, 'HOW TO PLAY', 640, 124, { font: FONT.display(46), color: PALETTE.white, align: 'center' });
  const rows = [
    ['MOVE', 'WASD / arrow keys, click a cell to walk there, or the touch D-pad. Turns are buffered — press early, glide through corners.', PALETTE.cyan],
    ['GOLD TRAIL + MAP', 'Every cell you enter lights up gold and fills the minimap. Your trail is your memory; the rival leaves magenta.', PALETTE.gold],
    ['PULSE', 'Collect 3 light shards to fill the Pulse meter, then press SPACE facing a wall to phase straight through it.', PALETTE.gold],
    ['SHIFTING WALLS', 'A warning flashes, then walls slide: gold opens, magenta closes. The maze always re-proves a route to the exit first.', PALETTE.magenta],
    ['RACE BAR', 'Cyan vs magenta by true path distance through the maze — not straight-line distance. Shortcuts are everything.', PALETTE.magenta],
    ['PICKUPS & TRAPS', 'Time crystals +5s. The Sun Key opens the locked heart. Decoy gates look like exits and burn 5 seconds. Fog hides all but your light.', PALETTE.tealBright],
    ['WIN', 'Reach the teal EXIT gate before the clock — and before the rival. Stars reward speed, shards and a clean route.', PALETTE.tealBright],
  ];
  let y = 176;
  for (const [title, body, color] of rows) {
    pill(ctx, 236, y - 14, 168, 28, title, { fill: color, font: FONT.bold(13) });
    wrapText(ctx, body, 424, y - 8, 620, 19, FONT.body(15), 'rgba(255,246,232,0.92)', 2);
    y += 52;
  }
  button(ctx, ui, 'back', 540, 578, 200, 48, 'BACK', { font: FONT.display(20) });
}

export function drawPause(ctx, ui) {
  ctx.fillStyle = 'rgba(8,9,26,0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 440, 196, 400, 328, { fill: 'rgba(13,15,38,0.96)', stroke: PALETTE.cyan, r: 20 });
  label(ctx, 'PAUSED', 640, 252, { font: FONT.display(52), color: PALETTE.white, align: 'center' });
  label(ctx, 'The maze holds its breath.', 640, 292,
    { font: FONT.body(16), color: 'rgba(255,246,232,0.8)', align: 'center' });
  button(ctx, ui, 'resume', 510, 322, 260, 52, 'RESUME', { fill: PALETTE.teal, font: FONT.display(22) });
  button(ctx, ui, 'restart', 510, 386, 260, 52, 'RESTART LEVEL', { font: FONT.display(20) });
  button(ctx, ui, 'menu', 510, 450, 260, 52, 'MAIN MENU', { font: FONT.display(20) });
}

export function drawResult(ctx, state, ui) {
  const r = state.result;
  if (!r) return;
  ctx.fillStyle = 'rgba(8,9,26,0.45)';
  ctx.fillRect(0, 0, 1280, 720);
  const x = 330, y = 128, w = 620, h = 464;
  panel(ctx, x, y, w, h, {
    fill: 'rgba(13,15,38,0.96)',
    stroke: r.won ? PALETTE.gold : PALETTE.magenta, r: 22,
  });
  const title = r.won ? 'THE GATE IS YOURS' : r.reason === 'rival' ? 'RIVAL TAKES THE GATE' : 'THE CLOCK RAN DRY';
  ctx.save();
  ctx.shadowColor = r.won ? 'rgba(255,201,60,0.7)' : 'rgba(255,46,99,0.6)';
  ctx.shadowBlur = 24;
  label(ctx, title, x + w / 2, y + 52,
    { font: FONT.display(48), color: r.won ? PALETTE.gold : PALETTE.magenta, align: 'center' });
  ctx.restore();
  label(ctx, `${state.level.name} · ${MODES[state.mode].label} · ${state.diff.label}`,
    x + w / 2, y + 90, { font: FONT.bold(15), color: 'rgba(255,246,232,0.8)', align: 'center' });
  label(ctx, '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars), x + w / 2, y + 128,
    { font: FONT.bold(40), color: PALETTE.gold, align: 'center' });
  const stats = [
    ['TIME', formatClock(r.timeUsed)],
    ['TIME LEFT', formatClock(r.timeLeft)],
    ['SHARDS', `${r.shards}/${r.shardTotal}`],
    ['PHASES', String(r.phases)],
    ['WALL SHIFTS SURVIVED', String(r.shifts)],
    ['ROUTE EFFICIENCY', `${Math.round(r.efficiency * 100)}% (${r.steps} steps vs ${r.optimal} optimal)`],
    ['SCORE', r.score.toLocaleString('en-US')],
  ];
  let sy = y + 172;
  for (const [name, value] of stats) {
    label(ctx, name, x + 64, sy, { font: FONT.bold(14), color: 'rgba(255,246,232,0.66)' });
    label(ctx, value, x + w - 64, sy, { font: FONT.display(22), color: PALETTE.white, align: 'right' });
    sy += 34;
  }
  const by = y + h - 74;
  if (r.won && state.mode === 'endless') {
    button(ctx, ui, 'next', x + 44, by, 240, 54, 'DEEPER ▶', { fill: PALETTE.teal, font: FONT.display(23) });
  } else if (r.won && state.levelIndex < LEVELS.length - 1) {
    button(ctx, ui, 'next', x + 44, by, 240, 54, 'NEXT LEVEL ▶', { fill: PALETTE.teal, font: FONT.display(23) });
  } else {
    button(ctx, ui, 'retry', x + 44, by, 240, 54, 'RUN IT AGAIN', { fill: PALETTE.teal, font: FONT.display(22) });
  }
  button(ctx, ui, 'retry', x + 300, by, 140, 54, 'RETRY', { font: FONT.display(20) });
  button(ctx, ui, 'menu', x + 456, by, 120, 54, 'MENU', { font: FONT.display(20) });
}
