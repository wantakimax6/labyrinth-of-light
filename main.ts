// LABYRINTH OF LIGHT — hand-in program (Node 22, standard library only).
//
// The game is this repository's game/ folder: plain static files a desktop
// browser plays offline (game/index.html plus its ES modules, no library,
// no network request). This program copies game/ and screenshots/ beside
// this file into the output directory and writes dossier.json there with
// the kit's vendored buildDossier, under the scorer's own caps.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it locally with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps: game/ at most 993 entries and 48 MiB, screenshots at
// most 4 files of 256 KiB, dossier source text capped at 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn(): void {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // The grader keeps this program's output from the entrant, so a local
    // run is where a refusal must be read: name it and exit nonzero.
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    console.error('Check game/ and screenshots/ against the kit gate caps, then run again.');
    process.exitCode = 1;
  }
}

handIn();
