# LABYRINTH OF LIGHT

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/wantakimax6/labyrinth-of-light/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/wantakimax6/labyrinth-of-light/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Race a living, shifting maze.** Every wall you pass lights up gold, light
shards charge your Pulse, and a full Pulse lets you phase straight through
one wall — while the maze rebuilds itself behind you and a magenta rival
runner hunts the same teal exit gate.

![Cover — mid-race, Pulse ready, walls about to shift](screenshots/1-cover.jpg)

## The hook

- **Gold light trail** — your route stays lit and the minimap fills as you
  explore; unexplored maze is deep indigo shadow.
- **Pulse phase** — collect 3 shards to fill the meter, press **Space**
  facing a wall, and walk through it in a burst of light.
- **Shifting walls** — a warning flashes (gold opens, magenta closes), then
  walls slide to new positions. Every shift first re-proves a route to the
  exit exists: the maze can betray you, never seal you in.
- **Magenta rival** — an A* runner with its own trail. The race bar ranks
  both runners by true path distance through the maze, not straight lines.

## What's inside

- **10 levels** (19×11 → 35×19), each seeded, braided for loops and
  guaranteed solvable; level select with stars and saved best times.
- **3 modes** — Race vs the rival, Time Trial vs par, Endless growing deep.
- **3 difficulties** — Easy hesitates at junctions, Hard runs near-optimal
  lines and spends its own Pulse through walls.
- **Pickups & traps** — light shards, +5s time crystals, Sun Key + locked
  heart doors, decoy exit gates (−5s), fogfall levels.
- **Broadcast HUD** — score bug with huge timer, race bar, segmented Pulse
  meter, filling minimap, live stats, commentary desk and scrolling ticker.
- **Synthesised sound** — WebAudio ambient pad, shard arpeggio rising with
  your combo, shift rumble, Pulse whoosh, rival heartbeat, win fanfare.
- **Controls** — WASD/arrows with buffered turns, click-to-walk
  pathfinding, on-screen touch D-pad + Pulse button, P pause, M mute,
  R restart. Animated menu with a maze solving itself.

## Run it

Static files, no build step, no network requests:

```sh
node serve.ts        # http://localhost:8080
# or open game/index.html through any static server
```

Screenshot staging (deterministic, real renders): `?shot=cover|phase|shift|scale`.

Hand-in program (copies `game/` + `screenshots/` to the output directory and
writes `dossier.json` with the kit's vendored library):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Verify it

```sh
node tests/selftest.mjs
```

39 checks: all 10 levels solvable across 120 seeds, A* optimal against BFS
ground truth, 400 wall shifts never sealing a protected route, Pulse rules,
and full simulated playthroughs of every level × mode.

## Structure

| File | Job |
| --- | --- |
| `game/src/maze.js` | Generation, BFS/A*, solvability-proved wall shifts (pure logic) |
| `game/src/game.js` | Run simulation: runners, Pulse, pickups, rival brain, events |
| `game/src/levels.js` | 10-level campaign, difficulties, modes, commentary desk |
| `game/src/render.js` | Aurora sky, gold trail, beveled walls, gates, runners |
| `game/src/hud.js` | Score bug, race bar, Pulse meter, minimap, ticker, menus |
| `game/src/audio.js` | All sound synthesised with WebAudio, zero audio files |
| `game/src/theme.js` | Strict palette, layout grid, drawing primitives |
| `game/src/rng.js` | Deterministic seeded randomness |
| `game/src/main.js` | Input, screen flow, attract mode, screenshot staging |
| `main.ts` | Hand-in program (dossier) |
| `vendor/makefun-game.ts` | Kit library, unchanged |

Built for the make.fun bounty
[Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200).
MIT licensed.
