// Lumen Labyrinth — procedural maze generation and pathfinding.
// A maze is a grid of cells; each cell carries four walls [N, E, S, W].
// Generation is an iterative recursive-backtracker (a perfect maze), then a
// small "braid" pass knocks out extra walls so loops exist and a wrong turn
// is a detour rather than a dead stop. The exit is the cell farthest from the
// start by corridor distance, so the way out is always worth finding.

import { DIRS, OPPOSITE } from './config.js';
import { randInt, shuffle } from './random.js';

export function cellIndex(cols, x, y) {
  return y * cols + x;
}

export function inBounds(cols, rows, x, y) {
  return x >= 0 && y >= 0 && x < cols && y < rows;
}

/**
 * Generate one maze.
 * Returns { cols, rows, walls, start, exit, solution, segments } where
 * walls[i] is [north, east, south, west] booleans, start/exit are {x, y},
 * solution is the list of cells from start to exit, and segments is the
 * deduplicated wall geometry used for both drawing and collision.
 */
export function generateMaze(cols, rows, rng, braid = 0.08) {
  const walls = Array.from({ length: cols * rows }, () => [true, true, true, true]);
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: rows - 1 }];
  visited[cellIndex(cols, 0, rows - 1)] = 1;

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (let d = 0; d < 4; d++) {
      const nx = current.x + DIRS[d].dx;
      const ny = current.y + DIRS[d].dy;
      if (inBounds(cols, rows, nx, ny) && !visited[cellIndex(cols, nx, ny)]) {
        options.push(d);
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[randInt(rng, options.length)];
    const nx = current.x + DIRS[dir].dx;
    const ny = current.y + DIRS[dir].dy;
    walls[cellIndex(cols, current.x, current.y)][dir] = false;
    walls[cellIndex(cols, nx, ny)][OPPOSITE[dir]] = false;
    visited[cellIndex(cols, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }

  braidMaze(cols, rows, walls, rng, braid);

  const start = { x: 0, y: rows - 1 };
  const distances = corridorDistances(cols, rows, walls, start);
  let exit = { x: cols - 1, y: 0 };
  let best = -1;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const d = distances[cellIndex(cols, x, y)];
      // Prefer far cells, with a gentle pull toward the far corner so the
      // portal tends to sit opposite the entrance.
      const score = d + (x + (rows - 1 - y)) * 0.15;
      if (score > best) {
        best = score;
        exit = { x, y };
      }
    }
  }

  const solution = findPath(cols, rows, walls, start, exit) || [start, exit];
  return { cols, rows, walls, start, exit, solution, segments: wallSegments(cols, rows, walls) };
}

/** Knock out a few interior walls so the maze has loops, not only dead ends. */
function braidMaze(cols, rows, walls, rng, braid) {
  const candidates = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (x + 1 < cols && walls[cellIndex(cols, x, y)][1]) candidates.push({ x, y, dir: 1 });
      if (y + 1 < rows && walls[cellIndex(cols, x, y)][2]) candidates.push({ x, y, dir: 2 });
    }
  }
  shuffle(rng, candidates);
  const knockOut = Math.floor(candidates.length * braid);
  for (let i = 0; i < knockOut; i++) {
    const { x, y, dir } = candidates[i];
    walls[cellIndex(cols, x, y)][dir] = false;
    walls[cellIndex(cols, x + DIRS[dir].dx, y + DIRS[dir].dy)][OPPOSITE[dir]] = false;
  }
}

/** Breadth-first corridor distances from one cell; -1 where unreachable. */
export function corridorDistances(cols, rows, walls, from) {
  const distances = new Int32Array(cols * rows).fill(-1);
  const queue = [from];
  distances[cellIndex(cols, from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = distances[cellIndex(cols, cell.x, cell.y)];
    for (let dir = 0; dir < 4; dir++) {
      if (walls[cellIndex(cols, cell.x, cell.y)][dir]) continue;
      const nx = cell.x + DIRS[dir].dx;
      const ny = cell.y + DIRS[dir].dy;
      if (!inBounds(cols, rows, nx, ny)) continue;
      if (distances[cellIndex(cols, nx, ny)] !== -1) continue;
      distances[cellIndex(cols, nx, ny)] = d + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return distances;
}

/**
 * Shortest corridor path from `from` to `to` as a list of cells (both ends
 * included), or null when no route exists. `blocked` is an optional Set of
 * "x,y>nx,ny" passage keys treated as walled (the crystal gate uses this).
 */
export function findPath(cols, rows, walls, from, to, blocked = null) {
  if (from.x === to.x && from.y === to.y) return [{ x: from.x, y: from.y }];
  const parent = new Int32Array(cols * rows).fill(-2);
  const queue = [from];
  parent[cellIndex(cols, from.x, from.y)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    for (let dir = 0; dir < 4; dir++) {
      if (walls[cellIndex(cols, cell.x, cell.y)][dir]) continue;
      const nx = cell.x + DIRS[dir].dx;
      const ny = cell.y + DIRS[dir].dy;
      if (!inBounds(cols, rows, nx, ny)) continue;
      if (blocked && blocked.has(passageKey(cell.x, cell.y, nx, ny))) continue;
      if (parent[cellIndex(cols, nx, ny)] !== -2) continue;
      parent[cellIndex(cols, nx, ny)] = cellIndex(cols, cell.x, cell.y);
      if (nx === to.x && ny === to.y) {
        const path = [{ x: nx, y: ny }];
        let cursor = parent[cellIndex(cols, nx, ny)];
        while (cursor !== -1) {
          path.push({ x: cursor % cols, y: Math.floor(cursor / cols) });
          cursor = parent[cursor];
        }
        return path.reverse();
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

/** Canonical key for the passage between two adjacent cells. */
export function passageKey(x1, y1, x2, y2) {
  return x1 < x2 || (x1 === x2 && y1 < y2) ? `${x1},${y1}>${x2},${y2}` : `${x2},${y2}>${x1},${y1}`;
}

/**
 * Deduplicated wall segments in cell coordinates: each is {x1, y1, x2, y2}
 * on the grid lines. Drawing strokes these; collision treats them as boxes.
 */
export function wallSegments(cols, rows, walls) {
  const segments = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const w = walls[cellIndex(cols, x, y)];
      if (w[0]) segments.push({ x1: x, y1: y, x2: x + 1, y2: y });         // north
      if (w[3]) segments.push({ x1: x, y1: y, x2: x, y2: y + 1 });         // west
      if (x === cols - 1 && w[1]) segments.push({ x1: x + 1, y1: y, x2: x + 1, y2: y + 1 });
      if (y === rows - 1 && w[2]) segments.push({ x1: x, y1: y + 1, x2: x + 1, y2: y + 1 });
    }
  }
  return segments;
}

/** Dead-end cells (exactly one open side), good homes for gems and the key. */
export function deadEnds(cols, rows, walls) {
  const ends = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const open = walls[cellIndex(cols, x, y)].filter((w) => !w).length;
      if (open === 1) ends.push({ x, y });
    }
  }
  return ends;
}
