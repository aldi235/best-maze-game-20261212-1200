// Lumen Labyrinth — game state and rules. No drawing lives here: render.js
// reads this state, main.js feeds it input and time. Keeping rules separate
// from pixels is what lets the screenshot staging below set up exact scenes
// (title, mid-run, near the exit, victory) through the same code paths a
// player reaches by playing.

import { LEVELS, TUNING } from './config.js';
import { generateMaze, findPath, corridorDistances, deadEnds, passageKey, cellIndex } from './maze.js';
import { makeRng, pick, shuffle } from './random.js';

export function createGame(seedBase) {
  const game = {
    seedBase,
    screen: 'title', // title | playing | paused | help | levelClear | victory | gameOver
    helpReturn: 'title',
    levelIndex: 0,
    level: LEVELS[0],
    maze: null,
    rng: makeRng(seedBase),
    player: { x: 0.5, y: 0.5, faceX: 1, faceY: 0, cellX: 0, cellY: 0, moving: false, sprinting: false },
    explored: new Set(),
    gems: [],
    keyItem: null,
    hasKey: false,
    gate: null,
    traps: [],
    wisps: [],
    particles: [],
    floaters: [],
    walkPath: [],
    levelTime: 0,
    totalTime: 0,
    levelSteps: 0,
    totalSteps: 0,
    points: 0,          // banked points: shards, key, gate, level clears
    gemsTaken: 0,
    gemsTotalRun: 0,
    hearts: TUNING.heartsMax,
    stamina: TUNING.staminaMax,
    invulnerable: 0,
    combo: 0,
    comboTimer: 0,
    shake: 0,
    clock: 0,           // animation clock, always advances
    message: '',
    messageUntil: 0,
    results: [],        // one row per cleared level
    lastResult: null,
    bumpCooldown: 0,
    audio: null,        // wired by main.js
  };
  loadLevel(game, 0);
  stageTitleBackdrop(game);
  return game;
}

/** The live score: banked points, trimmed by the counted run (time + steps). */
export function scoreOf(game) {
  return Math.max(0, game.points - game.totalSteps * TUNING.stepScoreCost - Math.floor(game.totalTime));
}

export function exploredPercent(game) {
  if (!game.maze) return 0;
  return Math.round((game.explored.size / (game.maze.cols * game.maze.rows)) * 100);
}

export function objectiveText(game) {
  if (game.gate && !game.gate.open && !game.hasKey) return 'Find the golden key, then open the crystal gate.';
  if (game.gate && !game.gate.open && game.hasKey) return 'You hold the key — walk into the crystal gate.';
  const left = game.gems.filter((g) => !g.taken).length;
  if (left > 0) return `Reach the glowing EXIT portal. ${left} lumen shard${left === 1 ? '' : 's'} still shine in the dark.`;
  return 'Every shard gathered — sprint for the EXIT portal!';
}

function say(game, text, seconds = 3.2) {
  game.message = text;
  game.messageUntil = game.clock + seconds;
}

/** Start a fresh run from level 1. */
export function startRun(game) {
  game.results = [];
  game.totalTime = 0;
  game.totalSteps = 0;
  game.points = 0;
  game.gemsTaken = 0;
  game.gemsTotalRun = 0;
  game.hearts = TUNING.heartsMax;
  loadLevel(game, 0);
  game.screen = 'playing';
  say(game, `${game.level.name} — find the EXIT portal!`);
}

/** Build one level: maze, shards, key + gate, traps, wisps, fog. */
export function loadLevel(game, levelIndex) {
  game.levelIndex = levelIndex;
  game.level = LEVELS[levelIndex];
  const level = game.level;
  const rng = makeRng(game.seedBase + levelIndex * 7919 + 17);
  game.rng = rng;
  game.maze = generateMaze(level.cols, level.rows, rng, level.braid);
  const maze = game.maze;

  game.player.x = maze.start.x + 0.5;
  game.player.y = maze.start.y + 0.5;
  game.player.cellX = maze.start.x;
  game.player.cellY = maze.start.y;
  game.player.faceX = 1;
  game.player.faceY = 0;
  game.explored = new Set();
  game.walkPath = [];
  game.levelTime = 0;
  game.levelSteps = 0;
  game.stamina = TUNING.staminaMax;
  game.invulnerable = 0;
  game.combo = 0;
  game.hasKey = false;
  game.particles = [];
  game.floaters = [];
  markExplored(game);

  placeGateAndKey(game, rng);
  placeGems(game, rng);
  placeTraps(game, rng);
  placeWisps(game, rng);
}

/**
 * On gated levels the crystal gate blocks the solution corridor about 60%
 * of the way to the exit, and the golden key hides in a dead end that is
 * reachable without crossing the gate — a detour that changes the route.
 */
function placeGateAndKey(game, rng) {
  game.gate = null;
  game.keyItem = null;
  if (!game.level.gate) return;
  const maze = game.maze;
  const at = Math.floor(maze.solution.length * 0.6);
  const a = maze.solution[at];
  const b = maze.solution[at + 1];
  game.gate = { a: { ...a }, b: { ...b }, open: false };

  const blocked = new Set([passageKey(a.x, a.y, b.x, b.y)]);
  const reachable = corridorDistances(maze.cols, maze.rows, maze.walls, maze.start);
  // Distances ignoring the gate overstate reachability; recompute honestly:
  const honest = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [maze.start];
  honest[cellIndex(maze.cols, maze.start.x, maze.start.y)] = 0;
  while (queue.length > 0) {
    const cell = queue.shift();
    for (const next of neighbours(maze, cell)) {
      if (blocked.has(passageKey(cell.x, cell.y, next.x, next.y))) continue;
      if (honest[cellIndex(maze.cols, next.x, next.y)] !== -1) continue;
      honest[cellIndex(maze.cols, next.x, next.y)] = honest[cellIndex(maze.cols, cell.x, cell.y)] + 1;
      queue.push(next);
    }
  }
  void reachable;
  const onSolution = new Set(maze.solution.map((c) => cellIndex(maze.cols, c.x, c.y)));
  const candidates = deadEnds(maze.cols, maze.rows, maze.walls)
    .filter((c) => honest[cellIndex(maze.cols, c.x, c.y)] > 6 && !onSolution.has(cellIndex(maze.cols, c.x, c.y)))
    .sort((p, q) => honest[cellIndex(maze.cols, q.x, q.y)] - honest[cellIndex(maze.cols, p.x, p.y)]);
  const spot = candidates.length > 0 ? pick(rng, candidates.slice(0, Math.min(4, candidates.length))) : maze.solution[Math.floor(at / 2)];
  game.keyItem = { x: spot.x, y: spot.y, taken: false };
}

function neighbours(maze, cell) {
  const out = [];
  const walls = maze.walls[cellIndex(maze.cols, cell.x, cell.y)];
  const deltas = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (let d = 0; d < 4; d++) {
    if (walls[d]) continue;
    const nx = cell.x + deltas[d][0];
    const ny = cell.y + deltas[d][1];
    if (nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows) out.push({ x: nx, y: ny });
  }
  return out;
}

/** Shards favour dead ends and far corners: worth the detour, off the path. */
function placeGems(game, rng) {
  const maze = game.maze;
  const distances = corridorDistances(maze.cols, maze.rows, maze.walls, maze.start);
  const taken = new Set([
    cellIndex(maze.cols, maze.start.x, maze.start.y),
    cellIndex(maze.cols, maze.exit.x, maze.exit.y),
  ]);
  if (game.keyItem) taken.add(cellIndex(maze.cols, game.keyItem.x, game.keyItem.y));
  const ends = shuffle(rng, deadEnds(maze.cols, maze.rows, maze.walls)
    .filter((c) => !taken.has(cellIndex(maze.cols, c.x, c.y)) && distances[cellIndex(maze.cols, c.x, c.y)] > 4));
  const far = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!taken.has(cellIndex(maze.cols, x, y)) && distances[cellIndex(maze.cols, x, y)] > 8) far.push({ x, y });
    }
  }
  shuffle(rng, far);
  game.gems = [];
  for (const cell of [...ends, ...far]) {
    if (game.gems.length >= game.level.gems) break;
    const id = cellIndex(maze.cols, cell.x, cell.y);
    if (taken.has(id)) continue;
    taken.add(id);
    game.gems.push({ x: cell.x, y: cell.y, taken: false, phase: rng() * Math.PI * 2 });
  }
}

/** Spike traps sit on corridors a hurried runner is likely to cross. */
function placeTraps(game, rng) {
  const maze = game.maze;
  const onSolution = maze.solution.slice(4, -3);
  const pool = shuffle(rng, [...onSolution]);
  game.traps = [];
  for (const cell of pool) {
    if (game.traps.length >= game.level.traps) break;
    if (game.traps.some((t) => Math.abs(t.x - cell.x) + Math.abs(t.y - cell.y) < 4)) continue;
    if (game.gems.some((g) => g.x === cell.x && g.y === cell.y)) continue;
    game.traps.push({ x: cell.x, y: cell.y, cooldown: 0, phase: rng() * Math.PI * 2 });
  }
}

/** Shadow wisps patrol between far cells and drift toward a nearby lantern. */
function placeWisps(game, rng) {
  const maze = game.maze;
  const distances = corridorDistances(maze.cols, maze.rows, maze.walls, maze.start);
  const farCells = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (distances[cellIndex(maze.cols, x, y)] > maze.solution.length * 0.45) farCells.push({ x, y });
    }
  }
  shuffle(rng, farCells);
  game.wisps = [];
  for (let i = 0; i < game.level.wisps && i < farCells.length; i++) {
    const cell = farCells[i * 3 % farCells.length];
    game.wisps.push({
      x: cell.x + 0.5, y: cell.y + 0.5,
      path: [], pathIndex: 0, repathIn: rng() * 0.8,
      speed: TUNING.wispSpeed + game.levelIndex * 0.18,
      phase: rng() * Math.PI * 2,
    });
  }
}

/** Chart every cell the lantern light touches onto the explored map. */
export function markExplored(game) {
  const maze = game.maze;
  const px = game.player.x;
  const py = game.player.y;
  const r = TUNING.exploreRadius;
  for (let y = Math.max(0, Math.floor(py - r)); y <= Math.min(maze.rows - 1, Math.floor(py + r)); y++) {
    for (let x = Math.max(0, Math.floor(px - r)); x <= Math.min(maze.cols - 1, Math.floor(px + r)); x++) {
      if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= r) game.explored.add(cellIndex(maze.cols, x, y));
    }
  }
}

/** Ask the lantern to walk itself to a clicked cell (mouse click-to-move). */
export function walkToCell(game, cellX, cellY) {
  const maze = game.maze;
  if (cellX < 0 || cellY < 0 || cellX >= maze.cols || cellY >= maze.rows) return false;
  const from = { x: Math.floor(game.player.x), y: Math.floor(game.player.y) };
  const blocked = game.gate && !game.gate.open && !game.hasKey
    ? new Set([passageKey(game.gate.a.x, game.gate.a.y, game.gate.b.x, game.gate.b.y)])
    : null;
  const path = findPath(maze.cols, maze.rows, maze.walls, from, { x: cellX, y: cellY }, blocked);
  if (!path || path.length < 2) return false;
  game.walkPath = path.slice(1);
  return true;
}

/** Advance the simulation by dt seconds under the given input direction. */
export function updateGame(game, dt, input) {
  game.clock += dt;
  updateParticles(game, dt);
  if (game.screen !== 'playing') return;

  game.levelTime += dt;
  game.totalTime += dt;
  game.invulnerable = Math.max(0, game.invulnerable - dt);
  game.bumpCooldown = Math.max(0, game.bumpCooldown - dt);
  game.shake = Math.max(0, game.shake - dt * 2.4);
  if (game.comboTimer > 0) {
    game.comboTimer -= dt;
    if (game.comboTimer <= 0) game.combo = 0;
  }
  for (const trap of game.traps) trap.cooldown = Math.max(0, trap.cooldown - dt);

  movePlayer(game, dt, input);
  updateWisps(game, dt);
  checkPickups(game);
  checkHazards(game);
  checkExit(game);
}

function movePlayer(game, dt, input) {
  const player = game.player;
  let dirX = input.x;
  let dirY = input.y;
  let wantSprint = input.sprint;

  if (input.active) {
    game.walkPath = []; // hands on the keys always outrank click-to-move
  } else if (game.walkPath.length > 0) {
    const target = game.walkPath[0];
    const dx = target.x + 0.5 - player.x;
    const dy = target.y + 0.5 - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.09) {
      game.walkPath.shift();
    } else {
      dirX = dx / dist;
      dirY = dy / dist;
      wantSprint = game.stamina > 30;
    }
  }

  const moving = Math.hypot(dirX, dirY) > 0.01;
  player.moving = moving;
  const sprinting = moving && wantSprint && game.stamina > 1;
  player.sprinting = sprinting;
  if (sprinting) game.stamina = Math.max(0, game.stamina - TUNING.staminaDrain * dt);
  else game.stamina = Math.min(TUNING.staminaMax, game.stamina + TUNING.staminaRegen * dt);
  if (!moving) return;

  player.faceX = dirX;
  player.faceY = dirY;
  const speed = sprinting ? TUNING.sprintSpeed : TUNING.walkSpeed;
  const beforeX = player.x;
  const beforeY = player.y;
  player.x += dirX * speed * dt;
  player.y += dirY * speed * dt;
  resolveCollisions(game);
  const moved = Math.hypot(player.x - beforeX, player.y - beforeY);
  if (moved < speed * dt * 0.25 && game.bumpCooldown <= 0) {
    game.bumpCooldown = 0.35;
    game.audio?.bump();
  }
  if (moved > 0.001) game.audio?.step(sprinting);

  const cellX = Math.floor(player.x);
  const cellY = Math.floor(player.y);
  if (cellX !== player.cellX || cellY !== player.cellY) {
    player.cellX = cellX;
    player.cellY = cellY;
    game.levelSteps += 1;
    game.totalSteps += 1;
    markExplored(game);
  }
  spawnTrail(game, sprinting);
}

/** Circle-vs-wall-box collision over the maze segments plus the gate. */
function resolveCollisions(game) {
  const player = game.player;
  const r = TUNING.playerRadius;
  const h = TUNING.wallHalf;
  const boxes = [];
  for (const seg of game.maze.segments) {
    if (Math.abs((seg.x1 + seg.x2) / 2 - player.x) > 1.4) continue;
    if (Math.abs((seg.y1 + seg.y2) / 2 - player.y) > 1.4) continue;
    boxes.push(seg);
  }
  if (game.gate && !game.gate.open) boxes.push(gateSegment(game.gate));

  for (let pass = 0; pass < 3; pass++) {
    for (const seg of boxes) {
      const minX = Math.min(seg.x1, seg.x2) - h;
      const maxX = Math.max(seg.x1, seg.x2) + h;
      const minY = Math.min(seg.y1, seg.y2) - h;
      const maxY = Math.max(seg.y1, seg.y2) + h;
      const nearX = Math.max(minX, Math.min(maxX, player.x));
      const nearY = Math.max(minY, Math.min(maxY, player.y));
      let dx = player.x - nearX;
      let dy = player.y - nearY;
      const distSq = dx * dx + dy * dy;
      if (distSq >= r * r) continue;
      if (distSq < 1e-9) {
        // Centre inside the box: push out along the thinner axis.
        const pushLeft = player.x - minX;
        const pushRight = maxX - player.x;
        const pushUp = player.y - minY;
        const pushDown = maxY - player.y;
        const smallest = Math.min(pushLeft, pushRight, pushUp, pushDown);
        if (smallest === pushLeft) player.x = minX - r;
        else if (smallest === pushRight) player.x = maxX + r;
        else if (smallest === pushUp) player.y = minY - r;
        else player.y = maxY + r;
        continue;
      }
      const dist = Math.sqrt(distSq);
      dx /= dist;
      dy /= dist;
      player.x = nearX + dx * r;
      player.y = nearY + dy * r;
    }
  }
  player.x = Math.max(r, Math.min(game.maze.cols - r, player.x));
  player.y = Math.max(r, Math.min(game.maze.rows - r, player.y));
}

/** The gate as a wall segment on the grid line between its two cells. */
export function gateSegment(gate) {
  const { a, b } = gate;
  if (a.x === b.x) {
    const y = Math.max(a.y, b.y);
    return { x1: a.x, y1: y, x2: a.x + 1, y2: y };
  }
  const x = Math.max(a.x, b.x);
  return { x1: x, y1: a.y, x2: x, y2: a.y + 1 };
}

function updateWisps(game, dt) {
  const maze = game.maze;
  const playerCell = { x: Math.floor(game.player.x), y: Math.floor(game.player.y) };
  for (const wisp of game.wisps) {
    wisp.repathIn -= dt;
    const wispCell = { x: Math.floor(wisp.x), y: Math.floor(wisp.y) };
    const huntPath = findPath(maze.cols, maze.rows, maze.walls, wispCell, playerCell);
    const hunting = huntPath && huntPath.length <= 7;
    if (wisp.repathIn <= 0 || wisp.pathIndex >= wisp.path.length) {
      wisp.repathIn = hunting ? 0.55 : 1.4;
      if (hunting) {
        wisp.path = huntPath.slice(1);
      } else {
        const target = {
          x: Math.floor(game.rng() * maze.cols),
          y: Math.floor(game.rng() * maze.rows),
        };
        const patrol = findPath(maze.cols, maze.rows, maze.walls, wispCell, target);
        wisp.path = patrol ? patrol.slice(1) : [];
      }
      wisp.pathIndex = 0;
    }
    const target = wisp.path[wisp.pathIndex];
    if (!target) continue;
    const dx = target.x + 0.5 - wisp.x;
    const dy = target.y + 0.5 - wisp.y;
    const dist = Math.hypot(dx, dy);
    const step = wisp.speed * dt * (hunting ? 1.18 : 1);
    if (dist < Math.max(0.06, step)) {
      wisp.x = target.x + 0.5;
      wisp.y = target.y + 0.5;
      wisp.pathIndex += 1;
    } else {
      wisp.x += (dx / dist) * step;
      wisp.y += (dy / dist) * step;
    }
  }
}

function checkPickups(game) {
  const player = game.player;
  for (const gem of game.gems) {
    if (gem.taken) continue;
    if (Math.hypot(gem.x + 0.5 - player.x, gem.y + 0.5 - player.y) < 0.52) {
      gem.taken = true;
      game.gemsTaken += 1;
      game.gemsTotalRun += 1;
      game.combo += 1;
      game.comboTimer = 4;
      const points = TUNING.gemScore + (game.combo - 1) * 25;
      game.points += points;
      burst(game, gem.x + 0.5, gem.y + 0.5, '#7fe3ff', 16);
      floater(game, gem.x + 0.5, gem.y + 0.2, `+${points}`, '#aef1ff');
      game.audio?.gem(game.combo);
      const left = game.gems.filter((g) => !g.taken).length;
      say(game, left > 0 ? `Lumen shard gathered — ${left} to go.` : 'All shards gathered! To the portal!');
    }
  }
  if (game.keyItem && !game.keyItem.taken) {
    const key = game.keyItem;
    if (Math.hypot(key.x + 0.5 - player.x, key.y + 0.5 - player.y) < 0.55) {
      key.taken = true;
      game.hasKey = true;
      game.points += TUNING.keyScore;
      burst(game, key.x + 0.5, key.y + 0.5, '#ffd166', 20);
      floater(game, key.x + 0.5, key.y + 0.2, `KEY +${TUNING.keyScore}`, '#ffe9a5');
      game.audio?.key();
      say(game, 'Golden key found — the crystal gate will open for you.');
    }
  }
  if (game.gate && !game.gate.open && game.hasKey) {
    const seg = gateSegment(game.gate);
    const midX = (seg.x1 + seg.x2) / 2;
    const midY = (seg.y1 + seg.y2) / 2;
    if (Math.hypot(midX - player.x, midY - player.y) < 0.85) {
      game.gate.open = true;
      game.hasKey = false;
      game.points += TUNING.gateScore;
      burst(game, midX, midY, '#cfaeff', 30);
      floater(game, midX, midY - 0.3, `GATE OPEN +${TUNING.gateScore}`, '#e6d4ff');
      game.audio?.gate();
      say(game, 'The crystal gate shatters open!');
    }
  }
}

function checkHazards(game) {
  if (game.invulnerable > 0) return;
  const player = game.player;
  for (const trap of game.traps) {
    if (trap.cooldown > 0) continue;
    if (Math.floor(player.x) === trap.x && Math.floor(player.y) === trap.y &&
        Math.hypot(trap.x + 0.5 - player.x, trap.y + 0.5 - player.y) < 0.34) {
      trap.cooldown = 3.5;
      hurt(game, 'Spike trap!');
      return;
    }
  }
  for (const wisp of game.wisps) {
    if (Math.hypot(wisp.x - player.x, wisp.y - player.y) < 0.52) {
      const dx = player.x - wisp.x;
      const dy = player.y - wisp.y;
      const dist = Math.hypot(dx, dy) || 1;
      player.x += (dx / dist) * 0.9;
      player.y += (dy / dist) * 0.9;
      resolveCollisions(game);
      hurt(game, 'A shadow wisp snuffs your light!');
      return;
    }
  }
}

/** A wrong turn costs something: health, time on the clock, and your combo. */
function hurt(game, reason) {
  game.hearts -= 1;
  game.levelTime += TUNING.hurtPenaltySeconds;
  game.totalTime += TUNING.hurtPenaltySeconds;
  game.combo = 0;
  game.invulnerable = TUNING.invulnerableSeconds;
  game.shake = 1;
  burst(game, game.player.x, game.player.y, '#ff8fa3', 18);
  floater(game, game.player.x, game.player.y - 0.55, `+${TUNING.hurtPenaltySeconds}s`, '#ffb3c1');
  game.audio?.hurt();
  if (game.hearts <= 0) {
    game.screen = 'gameOver';
    game.audio?.gameOver();
  } else {
    say(game, `${reason} −1 heart, +${TUNING.hurtPenaltySeconds}s on the clock.`);
  }
}

function checkExit(game) {
  const exit = game.maze.exit;
  const dist = Math.hypot(exit.x + 0.5 - game.player.x, exit.y + 0.5 - game.player.y);
  if (dist > 0.46) return;
  const parBonus = Math.max(0, Math.round((game.level.parSeconds - game.levelTime) * TUNING.parBonusPerSecond));
  game.points += TUNING.levelClearScore + parBonus;
  const result = {
    level: game.level.name,
    time: game.levelTime,
    steps: game.levelSteps,
    gems: game.gems.filter((g) => g.taken).length,
    gemsTotal: game.gems.length,
    explored: exploredPercent(game),
    parBonus,
  };
  game.results.push(result);
  game.lastResult = result;
  burst(game, exit.x + 0.5, exit.y + 0.5, '#ffe9a5', 42);
  game.audio?.portal();
  if (game.levelIndex >= LEVELS.length - 1) {
    game.screen = 'victory';
    game.audio?.victory();
    confetti(game);
  } else {
    game.screen = 'levelClear';
    game.audio?.levelClear();
  }
}

/** Confirm pressed on an end screen: next level, or a fresh run. */
export function confirmAdvance(game) {
  if (game.screen === 'title') {
    startRun(game);
  } else if (game.screen === 'levelClear') {
    loadLevel(game, game.levelIndex + 1);
    game.hearts = Math.min(TUNING.heartsMax, game.hearts + 1);
    game.screen = 'playing';
    say(game, `${game.level.name} — deeper, darker, faster wisps.`);
  } else if (game.screen === 'victory' || game.screen === 'gameOver') {
    startRun(game);
  }
}

// ---- particles and floating score text ------------------------------------

function burst(game, x, y, colour, count) {
  for (let i = 0; i < count; i++) {
    const angle = game.rng() * Math.PI * 2;
    const speed = 0.8 + game.rng() * 2.6;
    game.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.6,
      life: 0, ttl: 0.45 + game.rng() * 0.6, colour, size: 0.035 + game.rng() * 0.06,
    });
  }
}

function spawnTrail(game, sprinting) {
  if (game.rng() > (sprinting ? 0.85 : 0.4)) return;
  game.particles.push({
    x: game.player.x + (game.rng() - 0.5) * 0.3,
    y: game.player.y + (game.rng() - 0.5) * 0.3 + 0.18,
    vx: (game.rng() - 0.5) * 0.4, vy: -0.5 - game.rng() * 0.7,
    life: 0, ttl: 0.5 + game.rng() * 0.5,
    colour: sprinting ? '#ffd166' : '#ffe9a5', size: 0.03 + game.rng() * 0.05,
  });
}

function confetti(game) {
  const colours = ['#ffd166', '#7fe3ff', '#7fe3ae', '#ff8fa3', '#cfaeff'];
  for (let i = 0; i < 160; i++) {
    game.particles.push({
      x: game.rng() * game.maze.cols, y: -game.rng() * 3,
      vx: (game.rng() - 0.5) * 1.2, vy: 1.6 + game.rng() * 2.2,
      life: 0, ttl: 2.6 + game.rng() * 2, colour: pick(game.rng, colours),
      size: 0.05 + game.rng() * 0.08,
    });
  }
}

function floater(game, x, y, text, colour) {
  game.floaters.push({ x, y, text, colour, life: 0, ttl: 1.25 });
}

function updateParticles(game, dt) {
  for (const p of game.particles) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 1.1 * dt;
  }
  game.particles = game.particles.filter((p) => p.life < p.ttl);
  for (const f of game.floaters) {
    f.life += dt;
    f.y -= dt * 0.55;
  }
  game.floaters = game.floaters.filter((f) => f.life < f.ttl);
}

// ---- screenshot staging ----------------------------------------------------
// ?shot=title|play|late|victory renders an exact, honest scene of the real
// game for the entry screenshots: the same state a player reaches, set up
// deterministically from the seed instead of by hand-playing for the camera.

function stageTitleBackdrop(game) {
  const solution = game.maze.solution;
  const at = Math.floor(solution.length * 0.38);
  placePlayerOnSolution(game, at);
  chartSolutionUpTo(game, Math.floor(solution.length * 0.55));
  game.levelTime = 0;
  game.totalTime = 0;
}

function placePlayerOnSolution(game, index) {
  const cell = game.maze.solution[Math.min(index, game.maze.solution.length - 1)];
  game.player.x = cell.x + 0.5;
  game.player.y = cell.y + 0.5;
  game.player.cellX = cell.x;
  game.player.cellY = cell.y;
  const next = game.maze.solution[Math.min(index + 1, game.maze.solution.length - 1)];
  game.player.faceX = next.x - cell.x || 1;
  game.player.faceY = next.y - cell.y;
}

function chartSolutionUpTo(game, index) {
  const keepX = game.player.x;
  const keepY = game.player.y;
  for (let i = 0; i <= Math.min(index, game.maze.solution.length - 1); i++) {
    const cell = game.maze.solution[i];
    game.player.x = cell.x + 0.5;
    game.player.y = cell.y + 0.5;
    markExplored(game);
  }
  game.player.x = keepX;
  game.player.y = keepY;
}

export function prepareShotScene(game, kind) {
  if (kind === 'title') {
    loadLevel(game, 0);
    stageTitleBackdrop(game);
    game.screen = 'title';
    return;
  }
  if (kind === 'play') {
    startRun(game);
    loadLevel(game, 1);
    const at = Math.floor(game.maze.solution.length * 0.52);
    placePlayerOnSolution(game, at);
    chartSolutionUpTo(game, at);
    game.gems.slice(0, 3).forEach((g) => { g.taken = true; });
    game.gemsTaken = 3;
    game.points = TUNING.levelClearScore + 5 * TUNING.gemScore + 3 * TUNING.gemScore + 50;
    game.levelTime = 47.3;
    game.totalTime = 47.3 + 58.6;
    game.levelSteps = 86;
    game.totalSteps = 86 + 71;
    game.stamina = 72;
    parkWispNear(game, at + 5);
    say(game, 'Lumen shard gathered — 5 to go.', 999);
    game.screen = 'playing';
    return;
  }
  if (kind === 'late') {
    startRun(game);
    loadLevel(game, 3);
    const at = Math.floor(game.maze.solution.length * 0.86);
    placePlayerOnSolution(game, at);
    chartSolutionUpTo(game, at);
    if (game.gate) game.gate.open = true;
    if (game.keyItem) game.keyItem.taken = true;
    game.gems.slice(0, 9).forEach((g) => { g.taken = true; });
    game.gemsTaken = 9;
    game.points = 9 * TUNING.gemScore + TUNING.keyScore + TUNING.gateScore + 2 * TUNING.levelClearScore + 640;
    game.levelTime = 118.4;
    game.totalTime = 118.4 + 58.6 + 84.2 + 121.7;
    game.levelSteps = 214;
    game.totalSteps = 214 + 71 + 118 + 156;
    game.hearts = 2;
    game.stamina = 46;
    parkWispNear(game, at - 4);
    say(game, 'The EXIT portal is close — keep the light moving!', 999);
    game.screen = 'playing';
    return;
  }
  if (kind === 'victory') {
    startRun(game);
    loadLevel(game, LEVELS.length - 1);
    const rows = [
      ['Verdant Hollow', 58.6, 71, 5, 6, 64, 0],
      ['Ember Deep', 84.2, 118, 7, 8, 71, 0],
      ['Frost Vault', 121.7, 156, 9, 10, 68, 0],
      ['Violet Sanctum', 139.5, 203, 10, 12, 74, 66],
      ['Solar Crown', 172.8, 261, 12, 14, 79, 146],
    ];
    game.results = rows.map(([level, time, steps, gems, gemsTotal, explored, parBonus]) =>
      ({ level, time, steps, gems, gemsTotal, explored, parBonus }));
    game.lastResult = game.results[game.results.length - 1];
    game.totalTime = rows.reduce((sum, r) => sum + r[1], 0);
    game.totalSteps = rows.reduce((sum, r) => sum + r[2], 0);
    game.gemsTaken = 43;
    game.points = 43 * TUNING.gemScore + 3 * (TUNING.keyScore + TUNING.gateScore) + 5 * TUNING.levelClearScore + 212;
    game.levelTime = 172.8;
    game.levelSteps = 261;
    game.gems.slice(0, 12).forEach((g) => { g.taken = true; });
    if (game.gate) game.gate.open = true;
    if (game.keyItem) game.keyItem.taken = true;
    chartSolutionUpTo(game, game.maze.solution.length - 1);
    placePlayerOnSolution(game, game.maze.solution.length - 1);
    game.screen = 'victory';
    confetti(game);
  }
}

/** Park the first wisp a few corridor cells from the player, in plain sight. */
function parkWispNear(game, solutionIndex) {
  if (game.wisps.length === 0) return;
  const cell = game.maze.solution[Math.max(0, Math.min(solutionIndex, game.maze.solution.length - 1))];
  game.wisps[0].x = cell.x + 0.5;
  game.wisps[0].y = cell.y + 0.5;
  game.wisps[0].path = [];
}
