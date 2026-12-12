// theme.js — the strict palette, layout grid and drawing primitives.
// One palette everywhere: game, HUD, menus, screenshots.
//   indigo shadow maze · gold light trail · cyan player · magenta rival
//   warm white text · teal exit gate.

export const PALETTE = {
  indigo: '#10122B',
  indigoPanel: '#181B3E',
  indigoFloorA: '#1B1E47',
  indigoFloorB: '#161938',
  indigoWall: '#454BA6',
  indigoWallDark: '#262A63',
  indigoWallLight: '#7C83E8',
  gold: '#FFC93C',
  cyan: '#19C2FF',
  magenta: '#FF2E63',
  white: '#FFF6E8',
  teal: '#0E7C7B',
  tealBright: '#17E6C8',
};

export const VIEW = { w: 1280, h: 720 };
export const LAYOUT = {
  topBar: { x: 14, y: 10, w: 1252, h: 80 },
  mazeFrame: { x: 14, y: 100, w: 952, h: 512 },
  rail: { x: 978, y: 100, w: 288, h: 512 },
  bottomBar: { x: 14, y: 622, w: 1252, h: 88 },
};

export const FONT = {
  display: (px) => `900 ${px}px "Arial Narrow", "Segoe UI", system-ui, sans-serif`,
  bold: (px) => `800 ${px}px "Segoe UI", system-ui, sans-serif`,
  body: (px) => `600 ${px}px "Segoe UI", system-ui, sans-serif`,
  mono: (px) => `800 ${px}px "Consolas", "SF Mono", monospace`,
};

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, { fill = 'rgba(24,27,62,0.92)', stroke = 'rgba(124,131,232,0.45)', r = 14 } = {}) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function label(ctx, text, x, y, { font = FONT.bold(13), color = PALETTE.white, align = 'left', alpha = 1, spacing = 0 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function pill(ctx, x, y, w, h, text, { fill, color = PALETTE.indigo, font = FONT.bold(12) } = {}) {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  label(ctx, text, x + w / 2, y + h / 2 + 0.5, { font, color, align: 'center' });
}

export function formatClock(seconds) {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest.toFixed(1).padStart(4, '0')}`;
}

export function formatClockShort(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Maze geometry: fit the grid into the frame, centred, square cells.
export function mazeGeometry(maze, frame = LAYOUT.mazeFrame) {
  const pad = 12;
  const cell = Math.min((frame.w - pad * 2) / maze.cols, (frame.h - pad * 2) / maze.rows);
  const w = cell * maze.cols, h = cell * maze.rows;
  return { cell, x: frame.x + (frame.w - w) / 2, y: frame.y + (frame.h - h) / 2, w, h, frame };
}

export function cellCenter(geo, cx, cy) {
  return { x: geo.x + (cx + 0.5) * geo.cell, y: geo.y + (cy + 0.5) * geo.cell };
}
