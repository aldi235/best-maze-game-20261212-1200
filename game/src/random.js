// Lumen Labyrinth — deterministic seeded randomness.
// The same seed always grows the same maze, so screenshot runs and shared
// seeds (?seed=1234) reproduce exactly, while a fresh visit still surprises.

/** Mulberry32: a tiny fast PRNG with a 32-bit state. */
export function makeRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, bound). */
export function randInt(rng, bound) {
  return Math.floor(rng() * bound);
}

/** Pick one element of a non-empty array. */
export function pick(rng, items) {
  return items[randInt(rng, items.length)];
}

/** Fisher–Yates shuffle in place, driven by the seeded rng. */
export function shuffle(rng, items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/**
 * Stable per-cell hash in [0, 1) for decoration (floor speckles, wall moss).
 * Decoration must not flicker between frames, so it never uses Math.random.
 */
export function cellHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Parse ?seed= from the page URL; null when absent or not a number. */
export function seedFromUrl(search) {
  const raw = new URLSearchParams(search).get('seed');
  if (raw === null) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.floor(Math.abs(value)) : null;
}
