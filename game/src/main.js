// Lumen Labyrinth — bootstrap and frame loop.
// Wires input, audio, game rules and rendering together, handles the
// screen-state transitions buttons and keys ask for, and honours the
// screenshot staging URLs (?shot=title|play|late|victory&seed=N) that
// shots.json uses to capture the entry's four screenshots.

import { LanternAudio } from './audio.js';
import { confirmAdvance, createGame, loadLevel, prepareShotScene, startRun, updateGame, walkToCell } from './game.js';
import { Input } from './input.js';
import { seedFromUrl } from './random.js';
import { buttonsFor, drawGame, layoutFor } from './render.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const urlSeed = seedFromUrl(window.location.search);
const seedBase = urlSeed ?? Math.floor(Math.random() * 1_000_000_000);

const audio = new LanternAudio();
const game = createGame(seedBase);
game.audio = audio;
if (shot) prepareShotScene(game, shot);

const input = new Input(canvas, () => audio.unlock());

function resize() {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * scale);
  canvas.height = Math.floor(window.innerHeight * scale);
}
window.addEventListener('resize', resize);
resize();

let announcedScreen = '';
function announce() {
  if (game.screen === announcedScreen) return;
  announcedScreen = game.screen;
  const lines = {
    title: 'Lumen Labyrinth title screen. Press Enter to start the run.',
    playing: `${game.level.name}. Find the glowing exit portal.`,
    paused: 'Paused.',
    help: 'How to play.',
    levelClear: 'Level clear. Press Enter to descend.',
    victory: 'Victory. All five mazes escaped.',
    gameOver: 'The light goes out. Press Enter to run again.',
  };
  status.textContent = lines[game.screen] || '';
}

function handleAction(action) {
  audio.unlock();
  if (action === 'mute') {
    audio.toggleMute();
    return;
  }
  if (action === 'pause') {
    if (game.screen === 'playing') game.screen = 'paused';
    else if (game.screen === 'paused') game.screen = 'playing';
    return;
  }
  if (action === 'help') {
    if (game.screen === 'help') game.screen = game.helpReturn;
    else if (game.screen === 'title' || game.screen === 'paused' || game.screen === 'playing') {
      game.helpReturn = game.screen === 'playing' ? 'paused' : game.screen;
      game.screen = 'help';
    }
    return;
  }
  if (action === 'restart') {
    if (game.screen === 'playing' || game.screen === 'paused' || game.screen === 'gameOver') startRun(game);
    return;
  }
  if (action === 'confirm') {
    if (game.screen === 'help') game.screen = game.helpReturn;
    else if (game.screen === 'paused') game.screen = 'playing';
    else confirmAdvance(game);
    return;
  }
  if (action.startsWith('level') && game.screen === 'title') {
    const index = Number(action.slice(5)) - 1;
    startRun(game);
    if (index > 0) {
      loadLevel(game, index);
      game.screen = 'playing';
    }
  }
}

function handleButton(id) {
  audio.unlock();
  audio.click();
  if (id === 'pause') handleAction('pause');
  else if (id === 'mute') handleAction('mute');
  else if (id === 'start') startRun(game);
  else if (id === 'help') handleAction('help');
  else if (id === 'back') game.screen = game.helpReturn;
  else if (id === 'resume') game.screen = 'playing';
  else if (id === 'restart' || id === 'again') startRun(game);
  else if (id === 'next') confirmAdvance(game);
}

function handleClick(click) {
  for (const button of buttonsFor(game, canvas.width, canvas.height)) {
    if (click.x >= button.x && click.x <= button.x + button.w &&
        click.y >= button.y && click.y <= button.y + button.h) {
      handleButton(button.id);
      return;
    }
  }
  if (game.screen !== 'playing') return;
  const layout = layoutFor(game, canvas.width, canvas.height);
  const cellX = Math.floor((click.x - layout.mazeX) / layout.cell);
  const cellY = Math.floor((click.y - layout.mazeY) / layout.cell);
  walkToCell(game, cellX, cellY);
}

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;

  for (const action of input.drainEvents()) handleAction(action);
  for (const click of input.drainClicks()) handleClick(click);

  if (shot) {
    // Screenshot staging: freeze the run, keep only the ambient animation
    // (portal swirl, lantern flame, confetti) alive for the capture.
    game.clock += dt;
    for (const p of game.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 1.1 * dt;
    }
    game.particles = game.particles.filter((p) => p.life < p.ttl);
  } else {
    updateGame(game, dt, input.direction());
  }

  drawGame(ctx, game, canvas.width, canvas.height, input.joystick());
  announce();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A tiny handle for curious players (and automated play-tests) in devtools.
window.lumenLabyrinth = { game, startRun: () => startRun(game) };
