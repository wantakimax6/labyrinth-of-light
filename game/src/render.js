// render.js — draws the living maze: aurora sky, gold light trail,
// beveled indigo walls, pickups, the teal gate, both runners, particles.
// Crisp vector shapes at full canvas resolution; no sprites, no blur.

import { DIR, hasWall } from './maze.js';
import { key } from './game.js';
import { PALETTE, LAYOUT, FONT, panel, label, roundRect, mazeGeometry, cellCenter } from './theme.js';
import { clamp, easeOutCubic } from './rng.js';

// Deterministic starfield + drifting motes (seeded by index, not random).
const STARS = Array.from({ length: 170 }, (_, i) => ({
  x: ((i * 7919) % 1280) / 1280,
  y: ((i * 104729) % 720) / 720,
  r: 0.6 + ((i * 31) % 10) / 7,
  tw: (i % 17) / 17 * Math.PI * 2,
}));
const MOTES = Array.from({ length: 46 }, (_, i) => ({
  x: ((i * 15485863) % 1280) / 1280,
  y: ((i * 32452843) % 720) / 720,
  speed: 0.004 + ((i * 13) % 10) / 1600,
  r: 1.2 + ((i * 7) % 10) / 4,
}));

export function drawBackdrop(ctx, time, w = 1280, h = 720) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0B0D24');
  grad.addColorStop(0.55, PALETTE.indigo);
  grad.addColorStop(1, '#141638');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Aurora ribbons in palette colours, slow sine drift.
  const ribbons = [
    { color: 'rgba(14,124,123,0.20)', base: 0.10, amp: 46, speed: 0.11, width: 130 },
    { color: 'rgba(25,194,255,0.13)', base: 0.20, amp: 60, speed: 0.08, width: 170 },
    { color: 'rgba(255,46,99,0.10)', base: 0.06, amp: 38, speed: 0.14, width: 100 },
    { color: 'rgba(255,201,60,0.07)', base: 0.30, amp: 52, speed: 0.06, width: 200 },
  ];
  for (const rib of ribbons) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 32) {
      const y = h * rib.base + Math.sin(x / 260 + time * rib.speed * Math.PI * 2) * rib.amp
        + Math.sin(x / 97 - time * rib.speed * 3) * rib.amp * 0.3;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rib.color;
    ctx.lineWidth = rib.width;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  for (const star of STARS) {
    const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * 1.6 + star.tw));
    ctx.globalAlpha = a;
    ctx.fillStyle = PALETTE.white;
    ctx.beginPath();
    ctx.arc(star.x * w, star.y * h, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const mote of MOTES) {
    const y = ((mote.y - time * mote.speed) % 1 + 1) % 1;
    ctx.globalAlpha = 0.16 + 0.12 * Math.sin(time + mote.x * 20);
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(mote.x * w + Math.sin(time * 0.4 + mote.y * 30) * 12, y * h, mote.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloor(ctx, state, geo) {
  const { maze } = state;
  const fog = state.level.fog;
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    const px = geo.x + x * geo.cell, py = geo.y + y * geo.cell;
    const k = key(maze, x, y);
    const explored = state.explored.has(k);
    ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.indigoFloorA : PALETTE.indigoFloorB;
    ctx.fillRect(px, py, geo.cell + 0.5, geo.cell + 0.5);
    if (explored) {
      ctx.fillStyle = 'rgba(124,131,232,0.13)';
      ctx.fillRect(px, py, geo.cell + 0.5, geo.cell + 0.5);
    }
    // Rival trail: magenta wash. Player trail: the gold light itself,
    // brightest where you just ran, cooling to an ember behind you.
    if (state.rival?.trail.has(k)) {
      ctx.fillStyle = 'rgba(255,46,99,0.20)';
      ctx.fillRect(px + 1, py + 1, geo.cell - 2, geo.cell - 2);
    }
    if (state.player.trail.has(k)) {
      const age = state.time - state.player.trail.get(k);
      const heat = clamp(1 - age / 26, 0.34, 1);
      const g = ctx.createRadialGradient(
        px + geo.cell / 2, py + geo.cell / 2, 1,
        px + geo.cell / 2, py + geo.cell / 2, geo.cell * 0.72);
      g.addColorStop(0, `rgba(255,201,60,${0.78 * heat})`);
      g.addColorStop(0.6, `rgba(255,160,40,${0.42 * heat})`);
      g.addColorStop(1, 'rgba(255,140,30,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - 2, py - 2, geo.cell + 4, geo.cell + 4);
    }
    // Fogfall: darkness beyond your light, but the trail still glows.
    if (fog) {
      const d = Math.hypot(x - state.player.x, y - state.player.y);
      if (d > fog * 0.55) {
        const a = clamp((d - fog * 0.55) / (fog * 0.75), 0, 0.82);
        if (!state.player.trail.has(k)) {
          ctx.fillStyle = `rgba(8,9,26,${a})`;
          ctx.fillRect(px, py, geo.cell + 0.5, geo.cell + 0.5);
        }
      }
    }
  }
  // Floor grid texture.
  ctx.strokeStyle = 'rgba(124,131,232,0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= maze.cols; x++) {
    ctx.moveTo(geo.x + x * geo.cell, geo.y);
    ctx.lineTo(geo.x + x * geo.cell, geo.y + geo.h);
  }
  for (let y = 0; y <= maze.rows; y++) {
    ctx.moveTo(geo.x, geo.y + y * geo.cell);
    ctx.lineTo(geo.x + geo.w, geo.y + y * geo.cell);
  }
  ctx.stroke();
}

function wallSegment(ctx, geo, x, y, dir) {
  const px = geo.x + x * geo.cell, py = geo.y + y * geo.cell;
  if (dir === DIR.N) return [px, py, px + geo.cell, py];
  if (dir === DIR.S) return [px, py + geo.cell, px + geo.cell, py + geo.cell];
  if (dir === DIR.W) return [px, py, px, py + geo.cell];
  return [px + geo.cell, py, px + geo.cell, py + geo.cell];
}

function strokeSegment(ctx, seg, width, style, offset = 0) {
  const [x1, y1, x2, y2] = seg;
  const horizontal = y1 === y2;
  ctx.beginPath();
  ctx.moveTo(x1 + (horizontal ? 0 : offset), y1 + (horizontal ? offset : 0));
  ctx.lineTo(x2 + (horizontal ? 0 : offset), y2 + (horizontal ? offset : 0));
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawWalls(ctx, state, geo) {
  const { maze } = state;
  const width = Math.max(4, geo.cell * 0.17);
  const segments = [];
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    if (hasWall(maze, x, y, DIR.N)) segments.push({ x, y, dir: DIR.N });
    if (hasWall(maze, x, y, DIR.W)) segments.push({ x, y, dir: DIR.W });
    if (x === maze.cols - 1 && hasWall(maze, x, y, DIR.E)) segments.push({ x, y, dir: DIR.E });
    if (y === maze.rows - 1 && hasWall(maze, x, y, DIR.S)) segments.push({ x, y, dir: DIR.S });
  }
  // Pass 1: shadow body. Pass 2: lit face. Pass 3: bevel highlight.
  // Walls bordering the gold trail catch its light.
  for (const pass of [0, 1, 2]) {
    for (const seg of segments) {
      const coords = wallSegment(ctx, geo, seg.x, seg.y, seg.dir);
      const nearTrail = state.player.trail.has(key(maze, seg.x, seg.y));
      if (pass === 0) {
        ctx.save();
        if (nearTrail) { ctx.shadowColor = 'rgba(255,201,60,0.55)'; ctx.shadowBlur = 9; }
        strokeSegment(ctx, coords, width, PALETTE.indigoWallDark);
        ctx.restore();
      } else if (pass === 1) {
        strokeSegment(ctx, coords, width * 0.72, nearTrail ? '#5B61C4' : PALETTE.indigoWall);
      } else {
        strokeSegment(ctx, coords, Math.max(1.4, width * 0.2),
          nearTrail ? 'rgba(255,220,130,0.9)' : 'rgba(160,167,255,0.55)', -width * 0.22);
      }
    }
  }
  // Planned shift: walls about to move flash in warning colours.
  if (state.plannedShift && state.phase === 'playing') {
    const flash = 0.45 + 0.55 * Math.abs(Math.sin(state.time * 7));
    for (const change of state.plannedShift) {
      const coords = wallSegment(ctx, geo, change.x, change.y, change.dir);
      ctx.save();
      ctx.globalAlpha = flash;
      ctx.shadowColor = change.added ? PALETTE.magenta : PALETTE.gold;
      ctx.shadowBlur = 16;
      strokeSegment(ctx, coords, width * 1.15, change.added ? PALETTE.magenta : PALETTE.gold);
      ctx.restore();
    }
  }
  // Shift animation: new walls slide in, removed walls dissolve sideways.
  if (state.shiftAnim) {
    const t = easeOutCubic(clamp(state.shiftAnim.t, 0, 1));
    for (const change of state.shiftAnim.changes) {
      const coords = wallSegment(ctx, geo, change.x, change.y, change.dir);
      ctx.save();
      if (change.added) {
        ctx.globalAlpha = t;
        const slide = (1 - t) * geo.cell * 0.5;
        strokeSegment(ctx, coords, width, PALETTE.magenta, slide);
      } else {
        ctx.globalAlpha = 1 - t;
        strokeSegment(ctx, coords, width, PALETTE.gold, t * geo.cell * 0.45);
      }
      ctx.restore();
    }
  }
}

function drawShard(ctx, state, geo, shard) {
  if (shard.got) return;
  const c = cellCenter(geo, shard.x, shard.y);
  const bob = Math.sin(state.time * 3.2 + shard.x * 1.7 + shard.y) * geo.cell * 0.05;
  const r = geo.cell * 0.21;
  ctx.save();
  ctx.translate(c.x, c.y + bob);
  ctx.rotate(state.time * 1.4 + shard.x);
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.62, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.62, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, '#FFE9A8'); g.addColorStop(0.5, PALETTE.gold); g.addColorStop(1, '#E08A00');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,246,232,0.85)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

function drawCrystal(ctx, state, geo, crystal) {
  if (crystal.got) return;
  const c = cellCenter(geo, crystal.x, crystal.y);
  const r = geo.cell * 0.24;
  const pulse = 1 + Math.sin(state.time * 4 + crystal.x * 2) * 0.1;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(pulse, pulse);
  ctx.shadowColor = PALETTE.cyan;
  ctx.shadowBlur = 15;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(25,194,255,0.85)';
  ctx.fill();
  ctx.shadowBlur = 0;
  label(ctx, '+5s', 0, 0.5, { font: FONT.bold(Math.max(9, geo.cell * 0.3)), color: PALETTE.indigo, align: 'center' });
  ctx.restore();
}

function drawGate(ctx, state, geo, cell, { decoy = false, revealed = false } = {}) {
  const c = cellCenter(geo, cell.x, cell.y);
  const w = geo.cell * 0.86, h = geo.cell * 0.92;
  const pulse = 0.75 + 0.25 * Math.sin(state.time * 3.4);
  ctx.save();
  // Light column so the exit is findable across the whole maze.
  if (!decoy) {
    const col = ctx.createLinearGradient(0, geo.y, 0, c.y);
    col.addColorStop(0, 'rgba(23,230,200,0)');
    col.addColorStop(1, `rgba(23,230,200,${0.16 * pulse})`);
    ctx.fillStyle = col;
    ctx.fillRect(c.x - w * 0.42, geo.y, w * 0.84, c.y - geo.y);
  }
  ctx.shadowColor = decoy && revealed ? PALETTE.magenta : PALETTE.tealBright;
  ctx.shadowBlur = 24 * pulse;
  roundRect(ctx, c.x - w / 2, c.y - h / 2, w, h, w * 0.42);
  const g = ctx.createLinearGradient(0, c.y - h / 2, 0, c.y + h / 2);
  if (decoy && revealed) { g.addColorStop(0, '#5E1230'); g.addColorStop(1, '#2A0A1C'); }
  else { g.addColorStop(0, '#BFFFF2'); g.addColorStop(0.45, PALETTE.tealBright); g.addColorStop(1, PALETTE.teal); }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = PALETTE.white;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Arch bars.
  ctx.strokeStyle = 'rgba(16,18,43,0.55)';
  ctx.lineWidth = Math.max(1.6, geo.cell * 0.05);
  for (const fx of [-0.24, 0, 0.24]) {
    ctx.beginPath();
    ctx.moveTo(c.x + w * fx, c.y - h * 0.34);
    ctx.lineTo(c.x + w * fx, c.y + h * 0.42);
    ctx.stroke();
  }
  if (decoy && revealed) {
    ctx.strokeStyle = PALETTE.magenta;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(c.x - w * 0.3, c.y - h * 0.3); ctx.lineTo(c.x + w * 0.3, c.y + h * 0.3);
    ctx.moveTo(c.x + w * 0.3, c.y - h * 0.3); ctx.lineTo(c.x - w * 0.3, c.y + h * 0.3);
    ctx.stroke();
  }
  label(ctx, decoy ? (revealed ? 'DECOY' : 'EXIT?') : 'EXIT', c.x,
    cell.y === 0 ? c.y + h / 2 + 10 : c.y - h / 2 - 9,
    { font: FONT.display(Math.max(11, geo.cell * 0.4)), color: decoy && revealed ? PALETTE.magenta : PALETTE.tealBright, align: 'center' });
  ctx.restore();
}

function drawKeyAndDoor(ctx, state, geo) {
  if (state.sunKey && !state.sunKey.got) {
    const c = cellCenter(geo, state.sunKey.x, state.sunKey.y);
    const r = geo.cell * 0.2;
    ctx.save();
    ctx.translate(c.x, c.y + Math.sin(state.time * 2.6) * 2);
    ctx.rotate(Math.sin(state.time * 1.8) * 0.35);
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = Math.max(2.6, geo.cell * 0.09);
    ctx.beginPath(); ctx.arc(-r * 0.7, 0, r * 0.72, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.05, 0); ctx.lineTo(r * 1.5, 0);
    ctx.moveTo(r * 1.05, 0); ctx.lineTo(r * 1.05, r * 0.62);
    ctx.moveTo(r * 1.5, 0); ctx.lineTo(r * 1.5, r * 0.8);
    ctx.stroke();
    ctx.restore();
    label(ctx, 'SUN KEY', Math.max(geo.x + 34, Math.min(geo.x + geo.w - 34, c.x)), c.y - geo.cell * 0.42,
      { font: FONT.bold(Math.max(9, geo.cell * 0.3)), color: PALETTE.gold, align: 'center' });
  }
  if (state.door && !state.door.open) {
    const c = cellCenter(geo, state.door.x, state.door.y);
    const w = geo.cell * 0.92, h = geo.cell * 0.92;
    ctx.save();
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 12;
    roundRect(ctx, c.x - w / 2, c.y - h / 2, w, h, 6);
    ctx.fillStyle = '#3A2E10';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,201,60,0.75)';
    ctx.lineWidth = Math.max(2, geo.cell * 0.07);
    for (const fx of [-0.28, 0, 0.28]) {
      ctx.beginPath();
      ctx.moveTo(c.x + w * fx, c.y - h / 2 + 3);
      ctx.lineTo(c.x + w * fx, c.y + h / 2 - 3);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(c.x, c.y, geo.cell * 0.13, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.gold;
    ctx.fill();
    label(ctx, 'LOCKED', Math.max(geo.x + 34, Math.min(geo.x + geo.w - 34, c.x)), c.y - h / 2 - 8,
      { font: FONT.bold(Math.max(9, geo.cell * 0.3)), color: PALETTE.gold, align: 'center' });
    ctx.restore();
  }
}

function drawRunner(ctx, state, geo, runner, { color, name, isPlayer }) {
  const c = cellCenter(geo, runner.x, runner.y);
  const r = geo.cell * 0.31;
  const phasing = !!runner.phaseAnim;
  ctx.save();
  // Ground glow + motion streak behind the runner.
  ctx.shadowColor = color;
  ctx.shadowBlur = phasing ? 34 : 20;
  const body = ctx.createRadialGradient(c.x - r * 0.35, c.y - r * 0.4, r * 0.15, c.x, c.y, r * 1.25);
  body.addColorStop(0, PALETTE.white);
  body.addColorStop(0.35, color);
  body.addColorStop(1, isPlayer ? '#0B6E96' : '#8F1038');
  ctx.beginPath();
  if (phasing) {
    // Stretched comet while passing through the wall.
    const stretch = 1 + Math.sin(clamp(runner.phaseAnim.t, 0, 1) * Math.PI) * 0.9;
    ctx.ellipse(c.x, c.y, r * (runner.dir.dx ? stretch : 0.82),
      r * (runner.dir.dy ? stretch : 0.82), 0, 0, Math.PI * 2);
  } else {
    const squash = runner.moving ? 1 + Math.sin(state.time * 16) * 0.05 : 1;
    ctx.ellipse(c.x, c.y, r * squash, r / squash, 0, 0, Math.PI * 2);
  }
  ctx.fillStyle = body;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,246,232,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Visor showing facing.
  const vx = c.x + runner.dir.dx * r * 0.42, vy = c.y + runner.dir.dy * r * 0.42;
  ctx.beginPath();
  ctx.ellipse(vx, vy, r * 0.34, r * 0.24, Math.atan2(runner.dir.dy, runner.dir.dx), 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.indigo;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(vx + runner.dir.dx * r * 0.1, vy + runner.dir.dy * r * 0.1, r * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.white;
  ctx.fill();
  if (phasing) {
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = 0.5 - i * 0.13;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r * (1 + i * 0.55), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // Name pill.
  const pillW = isPlayer ? 44 : 58;
  const pillY = runner.cy === 0 ? c.y + r + 7 : c.y - r - 24;
  roundRect(ctx, c.x - pillW / 2, pillY, pillW, 17, 8);
  ctx.fillStyle = color;
  ctx.fill();
  label(ctx, name, c.x, pillY + 8.5,
    { font: FONT.bold(11), color: PALETTE.indigo, align: 'center' });
  ctx.restore();
}

export function drawMaze(ctx, state) {
  const frame = LAYOUT.mazeFrame;
  panel(ctx, frame.x, frame.y, frame.w, frame.h, { fill: 'rgba(13,15,38,0.94)' });
  const geo = mazeGeometry(state.maze, frame);
  ctx.save();
  roundRect(ctx, frame.x + 3, frame.y + 3, frame.w - 6, frame.h - 6, 12);
  ctx.clip();
  drawFloor(ctx, state, geo);
  // Start pads.
  for (const [cell, color, text] of [
    [state.start, PALETTE.cyan, 'START'],
    ...(state.rival ? [[state.rivalStart, PALETTE.magenta, 'RIVAL START']] : []),
  ]) {
    const c = cellCenter(geo, cell.x, cell.y);
    ctx.beginPath();
    ctx.arc(c.x, c.y, geo.cell * 0.4, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.globalAlpha = 1;
    label(ctx, text, Math.max(geo.x + 34, c.x),
      cell.y === state.maze.rows - 1 ? c.y - geo.cell * 0.52 : c.y + geo.cell * 0.52,
      { font: FONT.bold(Math.max(8, geo.cell * 0.27)), color, align: 'center', alpha: 0.9 });
  }
  for (const shard of state.shards) drawShard(ctx, state, geo, shard);
  for (const crystal of state.crystals) drawCrystal(ctx, state, geo, crystal);
  if (state.decoy) drawGate(ctx, state, geo, state.decoy, { decoy: true, revealed: state.decoy.revealed });
  drawGate(ctx, state, geo, state.exit);
  drawKeyAndDoor(ctx, state, geo);
  drawWalls(ctx, state, geo);
  if (state.rival) drawRunner(ctx, state, geo, state.rival, { color: PALETTE.magenta, name: 'RIVAL', isPlayer: false });
  drawRunner(ctx, state, geo, state.player, { color: PALETTE.cyan, name: 'YOU', isPlayer: true });
  // Particles + floating score text.
  for (const p of state.particles) {
    const age = (state.time - p.born) / p.life;
    const c = cellCenter(geo, p.x, p.y);
    ctx.globalAlpha = clamp(1 - age, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(1.4, p.size * geo.cell), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    const age = (state.time - f.born) / f.life;
    const c = cellCenter(geo, f.x, f.y - age * 0.8);
    ctx.save();
    ctx.globalAlpha = clamp(1.15 - age, 0, 1);
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 6;
    label(ctx, f.text, c.x, c.y, { font: FONT.display(Math.max(15, geo.cell * 0.52)), color: f.color, align: 'center' });
    ctx.restore();
  }
  ctx.restore();
  return geo;
}

export function drawBanner(ctx, state) {
  if (!state.banner || state.time > state.banner.until) return;
  const age = state.time - state.banner.born;
  const total = state.banner.until - state.banner.born;
  const alpha = clamp(Math.min(age / 0.14, (total - age) / 0.3), 0, 1);
  const scale = 0.86 + 0.14 * easeOutCubic(clamp(age / 0.22, 0, 1));
  const cx = LAYOUT.mazeFrame.x + LAYOUT.mazeFrame.w / 2;
  const cy = LAYOUT.mazeFrame.y + 108;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.font = FONT.display(54);
  const w = Math.max(ctx.measureText(state.banner.text).width + 72, 380);
  panel(ctx, -w / 2, -46, w, state.banner.sub ? 96 : 76,
    { fill: 'rgba(16,18,43,0.88)', stroke: PALETTE.gold, r: 16 });
  ctx.shadowColor = 'rgba(255,201,60,0.65)';
  ctx.shadowBlur = 22;
  label(ctx, state.banner.text, 0, state.banner.sub ? -16 : 2,
    { font: FONT.display(50), color: PALETTE.gold, align: 'center' });
  ctx.shadowBlur = 0;
  if (state.banner.sub) {
    label(ctx, state.banner.sub, 0, 26, { font: FONT.bold(17), color: PALETTE.white, align: 'center' });
  }
  ctx.restore();
}

export function drawShiftWarning(ctx, state) {
  if (!state.shiftWarned || state.phase !== 'playing') return;
  const frame = LAYOUT.mazeFrame;
  const flash = 0.72 + 0.28 * Math.sin(state.time * 10);
  ctx.save();
  ctx.globalAlpha = flash;
  panel(ctx, frame.x + frame.w / 2 - 260, frame.y + frame.h - 52, 520, 40,
    { fill: 'rgba(94,18,48,0.92)', stroke: PALETTE.magenta, r: 10 });
  label(ctx, `⚠ WALLS SHIFTING IN ${Math.max(0, state.shiftIn).toFixed(1)} — GOLD OPENS · MAGENTA CLOSES`,
    frame.x + frame.w / 2, frame.y + frame.h - 31,
    { font: FONT.bold(16), color: PALETTE.white, align: 'center' });
  ctx.restore();
}

export function drawCountdown(ctx, state) {
  if (state.phase !== 'countdown') return;
  const n = Math.ceil(state.countdown);
  const frac = state.countdown - Math.floor(state.countdown);
  const cx = LAYOUT.mazeFrame.x + LAYOUT.mazeFrame.w / 2;
  const cy = LAYOUT.mazeFrame.y + LAYOUT.mazeFrame.h / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(8,9,26,0.38)';
  ctx.fillRect(LAYOUT.mazeFrame.x, LAYOUT.mazeFrame.y, LAYOUT.mazeFrame.w, LAYOUT.mazeFrame.h);
  const scale = 1.25 - frac * 0.25;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 36;
  label(ctx, String(n), 0, -18, { font: FONT.display(150), color: PALETTE.gold, align: 'center' });
  ctx.shadowBlur = 0;
  label(ctx, `${state.level.name.toUpperCase()} — REACH THE TEAL GATE`, 0, 78,
    { font: FONT.bold(21), color: PALETTE.white, align: 'center' });
  ctx.restore();
}
