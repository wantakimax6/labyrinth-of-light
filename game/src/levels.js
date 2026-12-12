// levels.js — the campaign: ten hand-tuned labyrinths of growing size,
// three difficulties, three modes, and the commentary desk that narrates
// every run like a broadcast final.

export const LEVELS = [
  { n: 1,  name: 'First Light',        cols: 19, rows: 11, braid: 0.22, shards: 6,  crystals: 1, shiftEvery: 26, fog: 0,    decoy: false, keyDoor: false, par: 50,  hue: 'dawn' },
  { n: 2,  name: 'Goldthread',         cols: 21, rows: 11, braid: 0.20, shards: 7,  crystals: 1, shiftEvery: 24, fog: 0,    decoy: false, keyDoor: false, par: 55,  hue: 'dawn' },
  { n: 3,  name: 'The Rival Wakes',    cols: 23, rows: 13, braid: 0.18, shards: 8,  crystals: 2, shiftEvery: 22, fog: 0,    decoy: false, keyDoor: false, par: 65,  hue: 'dusk' },
  { n: 4,  name: 'False Gates',        cols: 25, rows: 13, braid: 0.18, shards: 9,  crystals: 2, shiftEvery: 21, fog: 0,    decoy: true,  keyDoor: false, par: 72,  hue: 'dusk' },
  { n: 5,  name: 'Fogfall',            cols: 25, rows: 15, braid: 0.16, shards: 10, crystals: 2, shiftEvery: 20, fog: 5.5,  decoy: true,  keyDoor: false, par: 82, hue: 'mist' },
  { n: 6,  name: 'The Locked Heart',   cols: 27, rows: 15, braid: 0.16, shards: 10, crystals: 2, shiftEvery: 20, fog: 0,    decoy: true,  keyDoor: true,  par: 90, hue: 'ember' },
  { n: 7,  name: 'Shifting Choir',     cols: 29, rows: 15, braid: 0.15, shards: 12, crystals: 3, shiftEvery: 18, fog: 5.0,  decoy: true,  keyDoor: true,  par: 100, hue: 'mist' },
  { n: 8,  name: 'Magenta Hour',       cols: 31, rows: 17, braid: 0.14, shards: 12, crystals: 3, shiftEvery: 18, fog: 0,    decoy: true,  keyDoor: true,  par: 112, hue: 'ember' },
  { n: 9,  name: 'The Long Dark',      cols: 33, rows: 19, braid: 0.13, shards: 14, crystals: 3, shiftEvery: 16, fog: 4.6,  decoy: true,  keyDoor: true,  par: 128, hue: 'night' },
  { n: 10, name: 'Labyrinth of Light', cols: 35, rows: 19, braid: 0.12, shards: 16, crystals: 4, shiftEvery: 15, fog: 0,    decoy: true,  keyDoor: true,  par: 145, hue: 'night' },
];

export const DIFFICULTIES = {
  easy:   { id: 'easy',   label: 'EASY',   rivalSpeed: 2.55, hesitate: 0.45, rivalPulse: false, timeBonus: 1.35, scoreMul: 1 },
  normal: { id: 'normal', label: 'NORMAL', rivalSpeed: 3.15, hesitate: 0.18, rivalPulse: false, timeBonus: 1.0,  scoreMul: 2 },
  hard:   { id: 'hard',   label: 'HARD',   rivalSpeed: 3.85, hesitate: 0.03, rivalPulse: true,  timeBonus: 0.85, scoreMul: 3 },
};

export const MODES = {
  race:     { id: 'race',     label: 'RACE',       blurb: 'Beat the magenta rival to the teal gate.' },
  trial:    { id: 'trial',    label: 'TIME TRIAL', blurb: 'No rival. Beat the par clock, chase the stars.' },
  endless:  { id: 'endless',  label: 'ENDLESS',    blurb: 'The maze grows. Every exit refills the clock.' },
};

export const PLAYER_SPEED = 4.6;      // cells per second, gliding
export const PULSE_MAX = 100;
export const SHARD_CHARGE = 34;       // three shards fill the Pulse
export const CRYSTAL_SECONDS = 5;
export const DECOY_PENALTY = 5;

// The commentary desk. Lines fire on real game events; the ticker scrolls
// them like a broadcast lower-third.
export const COMMENTARY = {
  start: [
    'The gates open — cyan and magenta, one exit, no mercy.',
    'A fresh labyrinth, and both runners can smell the teal gate.',
    'The maze is awake. Every wall you pass will remember you in gold.',
  ],
  shard: [
    'Shard banked — the Pulse meter climbs.',
    'Gold in hand. One step closer to walking through a wall.',
    'That detour just paid for itself.',
  ],
  pulseReady: [
    'PULSE READY — one wall in this maze is about to stop mattering.',
    'Full charge. Space, and the wall becomes a suggestion.',
  ],
  phase: [
    'THROUGH THE WALL! The maze did not see that coming.',
    'A phase! Physics has filed a formal complaint.',
    'Straight through solid indigo — outrageous, legal, beautiful.',
  ],
  shiftWarn: [
    'The walls are humming… the labyrinth is about to rebuild itself.',
    'Shift warning — hold your line, the floor plan is negotiable.',
  ],
  shift: [
    'WALLS SHIFTED. Old routes are history; new ones just opened.',
    'The maze rebuilt itself mid-race. Adapt or admire the scenery.',
    'Somewhere, a shortcut was just born. Somewhere else, one died.',
  ],
  rivalLead: [
    'Magenta leads on true path distance — cyan needs a shortcut.',
    'The rival found the clean line. Pressure on.',
  ],
  playerLead: [
    'Cyan leads the race bar — the gold trail is the fastest line.',
    'Player in front, and the trail proves it.',
  ],
  rivalClose: [
    'Neck and neck — you can hear the rival breathing.',
    'One wrong turn decides this race now.',
  ],
  crystal: ['Time crystal! Five seconds back on the clock.'],
  key: ['The Sun Key is yours — the locked heart can open.'],
  door: ['The locked door swings wide. The exit is real now.'],
  decoy: ['A decoy gate! Five seconds burned on a painted lie.'],
  fog: ['Fogfall — trust the gold trail and the minimap.'],
  lowTime: ['The clock is bleeding. Run the trail, not the maze.'],
  win: [
    'THE TEAL GATE! Cyan takes the labyrinth.',
    'Out — and the gold trail tells the whole story.',
  ],
  loseRival: ['Magenta reached the gate first. The rematch is one key away.'],
  loseTime: ['The clock ran dry in the dark. The trail remembers; try again.'],
};

export function starsFor({ won, timeLeft, par, shards, shardTotal, efficiency }) {
  if (!won) return 0;
  let stars = 1;
  if (timeLeft > par * 0.25 || efficiency >= 0.72) stars++;
  if (shards >= Math.ceil(shardTotal * 0.7) && efficiency >= 0.6) stars++;
  return Math.min(3, stars);
}
