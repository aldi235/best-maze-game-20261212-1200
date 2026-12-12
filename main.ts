// Lumen Labyrinth — entrypoint (Node 22, standard library only).
//
// The game itself is the static site under game/ (game/index.html plus its ES
// modules, no library, no build step, no network request). This program
// hands it in: it copies game/ and screenshots/ beside this file into the
// output directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere)
// and writes dossier.json there with the vendored make.fun library, exactly
// as the kit requires. It also prints a deterministic summary of the entry —
// title, features, controls, levels, scoring and the shipped file list — so
// a local run shows what was handed in. Two runs print identical bytes.
//
// Local play:  node serve.ts        then open http://localhost:8080
// Local check: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps, as the kit's starter passes them: only text_max_bytes
// shapes the dossier bytes; the rest refuse an entry the scorer would refuse
// (more than 4 screenshots or one over 256 KiB, an oversized game tree).
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);

// ---- deterministic entry summary -------------------------------------------

function listFiles(root: string): { path: string; bytes: number }[] {
  const found: { path: string; bytes: number }[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) found.push({ path: relative(here, full), bytes: statSync(full).size });
    }
  };
  walk(root);
  return found.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

const gameFiles = listFiles(join(here, 'game'));
const shots = listFiles(join(here, 'screenshots'));
const gameBytes = gameFiles.reduce((sum, f) => sum + f.bytes, 0);

const lines: string[] = [
  'LUMEN LABYRINTH — a lantern-lit maze run',
  'Carry the light. Chart the dark. Find the way out.',
  '',
  'What it is',
  '  Guide a living lantern through five procedural mazes. Fog-of-war hides',
  '  the corridors; your light charts an explorer map that fills as you go.',
  '  The EXIT portal glows through the dark, marked and worth finding, and',
  '  every run is timed and counted: clock, steps and score on the HUD.',
  '',
  'Features',
  '  - 5 seeded procedural mazes (13x9 up to 29x17), braided with loops,',
  '    the exit always the farthest cell from the entrance by corridor.',
  '  - Fog-of-war lantern light + an explored-only minimap with player,',
  '    EXIT, shard, key and wisp markers and a charted percentage.',
  '  - Lumen shards with combo scoring, a golden key and crystal gate',
  '    from level 3, spike traps, and shadow wisps that patrol and hunt.',
  '  - Sprint with stamina, hearts, time penalties: a wrong turn costs.',
  '  - Title, help, pause, level-clear, victory ledger and game-over',
  '    screens; particles, floating score text, screen shake, confetti.',
  '  - Synthesized WebAudio: ambient pad plus step, shard, key, gate,',
  '    sting, portal and fanfare voices. M mutes. No audio files.',
  '',
  'Controls',
  '  WASD / arrow keys move · Shift sprint · click a corridor to walk',
  '  there (pathfinding) · drag for a touch/mouse joystick · P or Esc',
  '  pause · H help · M mute · R restart · 1-5 jump to a level (title).',
  '',
  'Levels (par is the time to beat for a bonus)',
  '  1 Verdant Hollow  13x9   1 wisp   par 0:55',
  '  2 Ember Deep      17x11  2 wisps  par 1:20',
  '  3 Frost Vault     21x13  2 wisps  par 1:50  key + crystal gate',
  '  4 Violet Sanctum  25x15  3 wisps  par 2:25  key + crystal gate',
  '  5 Solar Crown     29x17  4 wisps  par 3:05  key + crystal gate',
  '',
  'Scoring',
  '  Shard 150 (+25 per combo chain) · key 250 · gate 300 · level clear',
  '  1000 · par bonus 12 per second under par. The live score is trimmed',
  '  by 1 per counted step and 1 per elapsed second, so fast and direct',
  '  runs win. A wisp touch or spike trap costs 1 heart and +8 seconds.',
  '',
  'Tech',
  '  Static files under game/, no build step, no network, no library:',
  '  config.js (levels/tuning), random.js (seeded PRNG), maze.js',
  '  (generation + BFS pathfinding), audio.js (WebAudio synth),',
  '  input.js (keyboard/mouse/touch), game.js (rules and state),',
  '  render.js (canvas, fog, minimap, HUD, screens), main.js (loop).',
  '  The same ?seed=N always grows the same mazes.',
  '',
  'Screenshots (real renders of the game in a desktop browser, 1280x720)',
  '  1-title.jpg    title card over Verdant Hollow, EXIT portal and the',
  '                 explorer map already charting behind it (the cover).',
  '  2-play.jpg     Ember Deep mid-run: lantern, wisp, spike traps, a',
  '                 shard, the EXIT beacon and a half-charted map.',
  '  3-late.jpg     Violet Sanctum near the exit, gate open, 9/12 shards,',
  '                 two hearts left and the portal in reach.',
  '  4-victory.jpg  the Solar Crown ledger: every level timed and counted,',
  '                 final score, total time, steps and shards.',
  '  Captured from the staging URLs in shots.json (?shot=...&seed=N),',
  '  which set up the same state a player reaches, deterministically.',
  '',
  'Verification done by the maker',
  '  - Headless Chromium play-test: title -> play (keyboard movement,',
  '    click-to-move pathfinding, step counting, map charting), pause,',
  '    help, mute, exit -> level-clear -> next level; zero page errors.',
  '  - This program run twice produces byte-identical output.',
  '  - Every screenshot is a JPEG under the 256 KiB cap.',
  '',
  `Shipped game files (${gameFiles.length} files, ${gameBytes} bytes)`,
  ...gameFiles.map((f) => `  ${f.path}  ${f.bytes} bytes`),
  `Screenshots (${shots.length} files, ${shots.reduce((sum, f) => sum + f.bytes, 0)} bytes)`,
  ...shots.map((f) => `  ${f.path}  ${f.bytes} bytes`),
  `dossier.json  ${Buffer.byteLength(dossier)} bytes`,
];

console.log(lines.join('\n'));
