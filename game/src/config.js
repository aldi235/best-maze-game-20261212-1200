// Lumen Labyrinth — level table, palette and tuning constants.
// One clear job: every number the other modules agree on lives here.

export const GAME_TITLE = 'LUMEN LABYRINTH';
export const GAME_TAGLINE = 'Carry the light. Chart the dark. Find the way out.';

// Five hand-tuned depths. Each maze is generated fresh from a seed, but the
// shape of the challenge is fixed here: bigger grids, more wisps, more traps,
// a crystal gate from level 3 on, and a par time worth beating.
export const LEVELS = [
  {
    name: 'Verdant Hollow', cols: 13, rows: 9, wisps: 1, traps: 3, gems: 6,
    gate: false, parSeconds: 55, braid: 0.10,
    theme: { floorA: '#123527', floorB: '#0d2b20', wall: '#2f9e6e', wallTop: '#7fe3ae', glow: '#b8ffd2', accent: '#ffd166' },
  },
  {
    name: 'Ember Deep', cols: 17, rows: 11, wisps: 2, traps: 5, gems: 8,
    gate: false, parSeconds: 80, braid: 0.08,
    theme: { floorA: '#38200f', floorB: '#2b180b', wall: '#c96a2c', wallTop: '#ffb066', glow: '#ffe0b8', accent: '#7fe3ff' },
  },
  {
    name: 'Frost Vault', cols: 21, rows: 13, wisps: 2, traps: 7, gems: 10,
    gate: true, parSeconds: 110, braid: 0.07,
    theme: { floorA: '#12283e', floorB: '#0d1f31', wall: '#3d8fc9', wallTop: '#a5dcff', glow: '#dff4ff', accent: '#ffd166' },
  },
  {
    name: 'Violet Sanctum', cols: 25, rows: 15, wisps: 3, traps: 9, gems: 12,
    gate: true, parSeconds: 145, braid: 0.06,
    theme: { floorA: '#2a1745', floorB: '#211136', wall: '#8a5fd6', wallTop: '#cfaeff', glow: '#f0e2ff', accent: '#7fe3ae' },
  },
  {
    name: 'Solar Crown', cols: 29, rows: 17, wisps: 4, traps: 12, gems: 14,
    gate: true, parSeconds: 185, braid: 0.05,
    theme: { floorA: '#3a2c10', floorB: '#2e220b', wall: '#d6a83d', wallTop: '#ffe9a5', glow: '#fff6d8', accent: '#ff8fa3' },
  },
];

export const TUNING = {
  walkSpeed: 4.6,        // cells per second
  sprintSpeed: 7.4,      // cells per second while Shift is held
  playerRadius: 0.31,    // in cell units
  wallHalf: 0.085,       // half thickness of a wall segment, cell units
  lightRadius: 3.4,      // fog-of-war lantern radius, cells
  exploreRadius: 1.9,    // cells charted onto the map around the lantern
  staminaMax: 100,
  staminaDrain: 34,      // per second of sprinting
  staminaRegen: 22,      // per second while not sprinting
  heartsMax: 3,
  wispSpeed: 1.55,       // cells per second, +0.18 per level
  hurtPenaltySeconds: 8, // a wisp touch or a trap costs time, not just health
  invulnerableSeconds: 1.6,
  gemScore: 150,
  keyScore: 250,
  gateScore: 300,
  levelClearScore: 1000,
  parBonusPerSecond: 12,
  stepScoreCost: 1,      // every counted step trims the score a little
};

// Direction table shared by maze generation, pathfinding and movement.
// Index order is N, E, S, W everywhere in this codebase.
export const DIRS = [
  { dx: 0, dy: -1, name: 'north' },
  { dx: 1, dy: 0, name: 'east' },
  { dx: 0, dy: 1, name: 'south' },
  { dx: -1, dy: 0, name: 'west' },
];
export const OPPOSITE = [2, 3, 0, 1];
