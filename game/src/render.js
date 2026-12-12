// Lumen Labyrinth — every pixel. Canvas 2D, drawn fresh each frame from the
// state in game.js: lantern-lit maze with fog-of-war, a map that fills in as
// you explore, a glowing EXIT portal that stays findable through the dark,
// and a HUD where the run is always timed and counted (clock, steps, score).
// Layout is computed in one place so drawing and click hit-testing agree.

import { GAME_TAGLINE, GAME_TITLE, LEVELS, TUNING } from './config.js';
import { exploredPercent, objectiveText, scoreOf, gateSegment } from './game.js';
import { cellHash } from './random.js';

export function formatTime(seconds) {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const secs = Math.floor(total % 60);
  const tenths = Math.floor((total * 10) % 10);
  return `${minutes}:${String(secs).padStart(2, '0')}.${tenths}`;
}

/** Geometry for one frame: HUD, maze viewport, side panel with the map. */
export function layoutFor(game, width, height) {
  const hudHeight = 60;
  const panelWidth = Math.max(288, Math.min(338, width * 0.26));
  const areaX = 14;
  const areaY = hudHeight + 12;
  const areaW = width - panelWidth - 42;
  const areaH = height - hudHeight - 26;
  const cell = Math.min(areaW / game.maze.cols, areaH / game.maze.rows);
  const mazeW = cell * game.maze.cols;
  const mazeH = cell * game.maze.rows;
  return {
    width, height, hudHeight, panelWidth, cell,
    mazeX: areaX + (areaW - mazeW) / 2,
    mazeY: areaY + (areaH - mazeH) / 2,
    mazeW, mazeH,
    panelX: width - panelWidth - 14,
    panelY: hudHeight + 12,
    panelH: height - hudHeight - 26,
  };
}

/** Clickable buttons for the current screen, in canvas pixels. */
export function buttonsFor(game, width, height) {
  const layout = layoutFor(game, width, height);
  const buttons = [
    { id: 'pause', label: game.screen === 'paused' ? '▶' : '❚❚', x: width - 104, y: 12, w: 40, h: 36 },
    { id: 'mute', label: game.audio?.muted ? '🔇' : '🔊', x: width - 56, y: 12, w: 40, h: 36 },
  ];
  const card = cardRect(game, layout);
  if (game.screen === 'title') {
    buttons.push({ id: 'start', label: '▶  START THE RUN', x: card.x + 36, y: card.y + card.h - 118, w: card.w - 72, h: 52, primary: true });
    buttons.push({ id: 'help', label: 'HOW TO PLAY', x: card.x + 36, y: card.y + card.h - 56, w: card.w - 72, h: 42 });
  } else if (game.screen === 'help') {
    buttons.push({ id: 'back', label: '←  BACK', x: card.x + 36, y: card.y + card.h - 68, w: card.w - 72, h: 48, primary: true });
  } else if (game.screen === 'paused') {
    buttons.push({ id: 'resume', label: '▶  RESUME', x: card.x + 36, y: card.y + card.h - 132, w: card.w - 72, h: 50, primary: true });
    buttons.push({ id: 'restart', label: 'RESTART RUN', x: card.x + 36, y: card.y + card.h - 70, w: card.w - 72, h: 44 });
  } else if (game.screen === 'levelClear') {
    buttons.push({ id: 'next', label: `▶  DESCEND TO ${LEVELS[game.levelIndex + 1].name.toUpperCase()}`, x: card.x + 36, y: card.y + card.h - 76, w: card.w - 72, h: 52, primary: true });
  } else if (game.screen === 'victory' || game.screen === 'gameOver') {
    buttons.push({ id: 'again', label: '▶  RUN IT AGAIN', x: card.x + 36, y: card.y + card.h - 76, w: card.w - 72, h: 52, primary: true });
  }
  return buttons;
}

function cardRect(game, layout) {
  const { width, height } = layout;
  if (game.screen === 'title') {
    const w = Math.min(560, width * 0.5);
    const h = Math.min(560, height - 110);
    return { x: 34, y: layout.hudHeight + (height - layout.hudHeight - h) / 2, w, h };
  }
  if (game.screen === 'victory') {
    const w = Math.min(640, width * 0.56);
    const h = Math.min(580, height - 100);
    return { x: (width - layout.panelWidth - w) / 2, y: layout.hudHeight + (height - layout.hudHeight - h) / 2, w, h };
  }
  const w = Math.min(540, width * 0.5);
  const h = game.screen === 'help' ? Math.min(560, height - 110) : 400;
  return { x: (width - layout.panelWidth - w) / 2, y: layout.hudHeight + (height - layout.hudHeight - h) / 2, w, h };
}

/** Draw one complete frame. */
export function drawGame(ctx, game, width, height, joystick = null) {
  const layout = layoutFor(game, width, height);
  drawBackdrop(ctx, game, layout);
  drawMaze(ctx, game, layout);
  drawPanel(ctx, game, layout);
  drawHud(ctx, game, layout);
  if (game.message && game.clock < game.messageUntil && game.screen === 'playing') {
    drawToast(ctx, game, layout);
  }
  if (joystick) drawJoystick(ctx, joystick);
  if (game.screen !== 'playing') drawOverlay(ctx, game, layout);
  if (game.screen === 'victory') drawParticles(ctx, game, layout); // confetti over the card
  drawButtons(ctx, game, layout);
}

function drawBackdrop(ctx, game, layout) {
  const { width, height } = layout;
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#0b1230');
  gradient.addColorStop(0.55, '#070b18');
  gradient.addColorStop(1, '#04060f');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  // Fixed starfield / dust motes (hashed, so they never twinkle randomly).
  for (let i = 0; i < 110; i++) {
    const x = cellHash(i, 7, 3) * width;
    const y = cellHash(i, 13, 5) * height;
    const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(game.clock * 1.4 + i));
    ctx.fillStyle = `rgba(190, 220, 255, ${0.16 * twinkle})`;
    ctx.beginPath();
    ctx.arc(x, y, cellHash(i, 21, 9) * 1.7 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function cellToPx(layout, x, y) {
  return { x: layout.mazeX + x * layout.cell, y: layout.mazeY + y * layout.cell };
}

function drawMaze(ctx, game, layout) {
  const maze = game.maze;
  const theme = game.level.theme;
  const cell = layout.cell;
  ctx.save();
  if (game.shake > 0) {
    const amount = game.shake * 5;
    ctx.translate(Math.sin(game.clock * 70) * amount, Math.cos(game.clock * 83) * amount);
  }

  // Frame plate under the maze.
  roundRect(ctx, layout.mazeX - 10, layout.mazeY - 10, layout.mazeW + 20, layout.mazeH + 20, 16);
  ctx.fillStyle = 'rgba(10, 16, 36, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 227, 255, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawFloors(ctx, game, layout);
  drawTrapsAndPickups(ctx, game, layout);
  drawWalls(ctx, game, layout);
  drawWalkPath(ctx, game, layout);
  for (const wisp of game.wisps) drawWisp(ctx, game, layout, wisp);
  drawFog(ctx, game, layout);
  drawExitPortal(ctx, game, layout);
  drawStartMarker(ctx, game, layout);
  drawParticles(ctx, game, layout);
  drawPlayer(ctx, game, layout);
  drawFloaters(ctx, game, layout);
  void theme;
  void cell;
  void maze;
  ctx.restore();
}

function isExplored(game, x, y) {
  return game.explored.has(y * game.maze.cols + x);
}

function lightAt(game, x, y) {
  const dist = Math.hypot(x - game.player.x, y - game.player.y);
  return Math.max(0, 1 - dist / TUNING.lightRadius);
}

function drawFloors(ctx, game, layout) {
  const maze = game.maze;
  const theme = game.level.theme;
  const cell = layout.cell;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = layout.mazeX + x * cell;
      const py = layout.mazeY + y * cell;
      const explored = isExplored(game, x, y);
      const light = lightAt(game, x + 0.5, y + 0.5);
      if (explored || light > 0.04) {
        ctx.fillStyle = (x + y) % 2 === 0 ? theme.floorA : theme.floorB;
        ctx.globalAlpha = explored ? 0.55 + 0.45 * Math.max(light, 0.35) : light;
      } else {
        ctx.fillStyle = '#0a1024';
        ctx.globalAlpha = 1;
      }
      ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
      ctx.globalAlpha = 1;
      // Stone speckles, only where the lantern has been.
      if (explored && cell > 20) {
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        for (let s = 0; s < 3; s++) {
          const sx = px + cellHash(x, y, s + 1) * cell;
          const sy = py + cellHash(y, x, s + 11) * cell;
          ctx.fillRect(sx, sy, 2, 2);
        }
      }
    }
  }
}

function segmentVisible(game, seg) {
  const midX = (seg.x1 + seg.x2) / 2;
  const midY = (seg.y1 + seg.y2) / 2;
  if (lightAt(game, midX, midY) > 0.03) return 1;
  const maze = game.maze;
  const probes = seg.y1 === seg.y2
    ? [[Math.floor(midX), seg.y1 - 1], [Math.floor(midX), seg.y1]]
    : [[seg.x1 - 1, Math.floor(midY)], [seg.x1, Math.floor(midY)]];
  for (const [x, y] of probes) {
    if (x >= 0 && y >= 0 && x < maze.cols && y < maze.rows && isExplored(game, x, y)) return 0.75;
  }
  return 0;
}

function drawWalls(ctx, game, layout) {
  const theme = game.level.theme;
  const cell = layout.cell;
  ctx.lineCap = 'round';
  // Pass 1: unexplored silhouettes — the maze shape is always readable.
  for (const pass of [0, 1, 2]) {
    for (const seg of game.maze.segments) {
      const visibility = segmentVisible(game, seg);
      const a = cellToPx(layout, seg.x1, seg.y1);
      const b = cellToPx(layout, seg.x2, seg.y2);
      if (pass === 0 && visibility > 0) continue;
      if (pass > 0 && visibility === 0) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      if (pass === 0) {
        ctx.strokeStyle = 'rgba(88, 110, 170, 0.30)';
        ctx.lineWidth = Math.max(2, cell * 0.13);
      } else if (pass === 1) {
        ctx.strokeStyle = theme.wall;
        ctx.globalAlpha = 0.5 + 0.5 * visibility;
        ctx.lineWidth = Math.max(3, cell * 0.30);
      } else {
        ctx.strokeStyle = theme.wallTop;
        ctx.globalAlpha = 0.55 + 0.45 * visibility;
        ctx.lineWidth = Math.max(1.6, cell * 0.13);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  drawGate(ctx, game, layout);
}

function drawGate(ctx, game, layout) {
  if (!game.gate || game.gate.open) return;
  const seg = gateSegment(game.gate);
  const a = cellToPx(layout, seg.x1, seg.y1);
  const b = cellToPx(layout, seg.x2, seg.y2);
  const pulse = 0.7 + 0.3 * Math.sin(game.clock * 4);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(207, 174, 255, ${0.35 * pulse})`;
  ctx.lineWidth = layout.cell * 0.52;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = '#cfaeff';
  ctx.lineWidth = Math.max(3, layout.cell * 0.2);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  // Crystal teeth along the gate.
  const teeth = 4;
  ctx.fillStyle = '#f0e2ff';
  for (let i = 0; i < teeth; i++) {
    const t = (i + 0.5) / teeth;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const s = layout.cell * 0.16 * pulse;
    ctx.beginPath();
    ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.6, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.6, y);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawTrapsAndPickups(ctx, game, layout) {
  const cell = layout.cell;
  for (const trap of game.traps) {
    if (!isExplored(game, trap.x, trap.y) && lightAt(game, trap.x + 0.5, trap.y + 0.5) < 0.05) continue;
    const { x, y } = cellToPx(layout, trap.x + 0.5, trap.y + 0.5);
    const armed = trap.cooldown <= 0;
    const rise = armed ? 0.72 + 0.28 * Math.sin(game.clock * 3 + trap.phase) : 0.25;
    ctx.fillStyle = armed ? 'rgba(255, 107, 107, 0.20)' : 'rgba(160,160,180,0.12)';
    ctx.beginPath(); ctx.arc(x, y, cell * 0.36, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = armed ? '#e8ecf7' : '#8a93ad';
    for (let i = -1; i <= 1; i++) {
      const bx = x + i * cell * 0.2;
      const h = cell * 0.3 * rise;
      ctx.beginPath();
      ctx.moveTo(bx - cell * 0.09, y + cell * 0.18);
      ctx.lineTo(bx, y + cell * 0.18 - h);
      ctx.lineTo(bx + cell * 0.09, y + cell * 0.18);
      ctx.closePath(); ctx.fill();
    }
  }
  for (const gem of game.gems) {
    if (gem.taken) continue;
    if (!isExplored(game, gem.x, gem.y) && lightAt(game, gem.x + 0.5, gem.y + 0.5) < 0.05) continue;
    const { x, y } = cellToPx(layout, gem.x + 0.5, gem.y + 0.5);
    const bob = Math.sin(game.clock * 3.2 + gem.phase) * cell * 0.06;
    const s = cell * 0.24;
    const halo = ctx.createRadialGradient(x, y + bob, 0, x, y + bob, cell * 0.55);
    halo.addColorStop(0, 'rgba(127, 227, 255, 0.55)');
    halo.addColorStop(1, 'rgba(127, 227, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(x, y + bob, cell * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#aef1ff';
    ctx.strokeStyle = '#2c9fd8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y + bob - s);
    ctx.lineTo(x + s * 0.66, y + bob);
    ctx.lineTo(x, y + bob + s);
    ctx.lineTo(x - s * 0.66, y + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(x - s * 0.2, y + bob - s * 0.25, s * 0.16, 0, Math.PI * 2); ctx.fill();
  }
  if (game.keyItem && !game.keyItem.taken) {
    const key = game.keyItem;
    if (isExplored(game, key.x, key.y) || lightAt(game, key.x + 0.5, key.y + 0.5) > 0.05) {
      const { x, y } = cellToPx(layout, key.x + 0.5, key.y + 0.5);
      const bob = Math.sin(game.clock * 2.6) * cell * 0.05;
      const halo = ctx.createRadialGradient(x, y + bob, 0, x, y + bob, cell * 0.7);
      halo.addColorStop(0, 'rgba(255, 209, 102, 0.6)');
      halo.addColorStop(1, 'rgba(255, 209, 102, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(x, y + bob, cell * 0.7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = Math.max(2.5, cell * 0.09);
      ctx.beginPath(); ctx.arc(x - cell * 0.14, y + bob, cell * 0.16, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y + bob);
      ctx.lineTo(x + cell * 0.34, y + bob);
      ctx.moveTo(x + cell * 0.24, y + bob);
      ctx.lineTo(x + cell * 0.24, y + bob + cell * 0.16);
      ctx.moveTo(x + cell * 0.34, y + bob);
      ctx.lineTo(x + cell * 0.34, y + bob + cell * 0.2);
      ctx.stroke();
    }
  }
}

function drawWalkPath(ctx, game, layout) {
  if (game.walkPath.length === 0) return;
  ctx.fillStyle = 'rgba(255, 233, 165, 0.75)';
  game.walkPath.forEach((cellPos, i) => {
    if (i % 1 !== 0) return;
    const { x, y } = cellToPx(layout, cellPos.x + 0.5, cellPos.y + 0.5);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, layout.cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawFog(ctx, game, layout) {
  const playerPx = cellToPx(layout, game.player.x, game.player.y);
  const radius = TUNING.lightRadius * layout.cell;
  const fog = ctx.createRadialGradient(playerPx.x, playerPx.y, radius * 0.25, playerPx.x, playerPx.y, radius * 1.9);
  fog.addColorStop(0, 'rgba(4, 6, 18, 0)');
  fog.addColorStop(0.55, 'rgba(4, 6, 18, 0.28)');
  fog.addColorStop(1, 'rgba(4, 6, 18, 0.62)');
  ctx.save();
  ctx.beginPath();
  ctx.rect(layout.mazeX, layout.mazeY, layout.mazeW, layout.mazeH);
  ctx.clip();
  ctx.fillStyle = fog;
  ctx.fillRect(layout.mazeX, layout.mazeY, layout.mazeW, layout.mazeH);
  // Warm lantern glow at the centre of the fog.
  const glow = ctx.createRadialGradient(playerPx.x, playerPx.y, 0, playerPx.x, playerPx.y, radius * 0.95);
  glow.addColorStop(0, 'rgba(255, 214, 130, 0.30)');
  glow.addColorStop(1, 'rgba(255, 214, 130, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(layout.mazeX, layout.mazeY, layout.mazeW, layout.mazeH);
  ctx.restore();
}

function drawExitPortal(ctx, game, layout) {
  const exit = game.maze.exit;
  const { x, y } = cellToPx(layout, exit.x + 0.5, exit.y + 0.5);
  const cell = layout.cell;
  const pulse = 0.5 + 0.5 * Math.sin(game.clock * 3.4);
  // Beacon column: the way out is marked and findable through the fog.
  const beam = ctx.createLinearGradient(x, y - cell * 2.6, x, y);
  beam.addColorStop(0, 'rgba(127, 255, 190, 0)');
  beam.addColorStop(1, `rgba(127, 255, 190, ${0.30 + 0.18 * pulse})`);
  ctx.fillStyle = beam;
  ctx.fillRect(x - cell * 0.3, y - cell * 2.6, cell * 0.6, cell * 2.6);
  const halo = ctx.createRadialGradient(x, y, 0, x, y, cell * (1.15 + 0.2 * pulse));
  halo.addColorStop(0, 'rgba(160, 255, 205, 0.75)');
  halo.addColorStop(0.5, 'rgba(80, 230, 160, 0.30)');
  halo.addColorStop(1, 'rgba(80, 230, 160, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y, cell * 1.35, 0, Math.PI * 2); ctx.fill();
  // Swirling rings.
  for (let ring = 0; ring < 3; ring++) {
    const r = cell * (0.42 - ring * 0.11);
    ctx.strokeStyle = ring === 0 ? '#b8ffd2' : ring === 1 ? '#5eeaa0' : '#eafff2';
    ctx.lineWidth = Math.max(2, cell * 0.07);
    ctx.beginPath();
    const start = game.clock * (2.2 + ring * 0.9) * (ring % 2 ? -1 : 1);
    ctx.arc(x, y, r, start, start + Math.PI * 1.45);
    ctx.stroke();
  }
  ctx.fillStyle = '#eafff2';
  ctx.beginPath(); ctx.arc(x, y, cell * 0.1, 0, Math.PI * 2); ctx.fill();
  // EXIT label with a dark pill behind it so it reads at any size.
  const label = 'EXIT ⤴';
  ctx.font = `800 ${Math.max(13, cell * 0.42)}px system-ui, sans-serif`;
  const w = ctx.measureText(label).width + 16;
  // Keep the pill inside the maze: below the portal when it hugs the top.
  const ly = y - cell * 0.95 < layout.mazeY + 18 ? y + cell * 0.95 : y - cell * 0.95;
  roundRect(ctx, x - w / 2, ly - 13, w, 26, 13);
  ctx.fillStyle = 'rgba(6, 40, 26, 0.88)';
  ctx.fill();
  ctx.strokeStyle = '#5eeaa0';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#b8ffd2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, ly + 1);
}

function drawStartMarker(ctx, game, layout) {
  const start = game.maze.start;
  if (Math.floor(game.player.x) === start.x && Math.floor(game.player.y) === start.y) return;
  const { x, y } = cellToPx(layout, start.x + 0.5, start.y + 0.5);
  ctx.fillStyle = 'rgba(255, 209, 102, 0.85)';
  ctx.font = `700 ${Math.max(10, layout.cell * 0.3)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('START', x, y);
}

function drawWisp(ctx, game, layout, wisp) {
  const { x, y } = cellToPx(layout, wisp.x, wisp.y);
  const cell = layout.cell;
  const bob = Math.sin(game.clock * 4.2 + wisp.phase) * cell * 0.07;
  const r = cell * 0.34;
  const halo = ctx.createRadialGradient(x, y + bob, 0, x, y + bob, cell * 0.8);
  halo.addColorStop(0, 'rgba(150, 90, 255, 0.45)');
  halo.addColorStop(1, 'rgba(150, 90, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y + bob, cell * 0.8, 0, Math.PI * 2); ctx.fill();
  // Tattered cloak body.
  ctx.fillStyle = '#1b1033';
  ctx.strokeStyle = 'rgba(190, 150, 255, 0.8)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x, y + bob - r * 0.25, r, Math.PI, 0);
  const teeth = 5;
  for (let i = 0; i <= teeth; i++) {
    const tx = x + r - (2 * r * i) / teeth;
    const ty = y + bob + r * (i % 2 === 0 ? 0.95 : 0.45) + Math.sin(game.clock * 6 + wisp.phase + i) * 2;
    ctx.lineTo(tx, ty);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Eyes that track the lantern.
  const lookX = Math.sign(game.player.x - wisp.x) * r * 0.14;
  ctx.fillStyle = '#ff5d73';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + side * r * 0.36 + lookX, y + bob - r * 0.3, Math.max(2, r * 0.17), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, game, layout) {
  const player = game.player;
  const { x, y } = cellToPx(layout, player.x, player.y);
  const cell = layout.cell;
  const blink = game.invulnerable > 0 && Math.floor(game.clock * 14) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.35;
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x, y + cell * 0.34, cell * 0.3, cell * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  const squash = player.moving ? 1 + Math.sin(game.clock * (player.sprinting ? 16 : 11)) * 0.06 : 1;
  const r = cell * 0.34;
  const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.15, x, y, r * 1.25);
  body.addColorStop(0, '#fff6d8');
  body.addColorStop(0.55, '#ffd166');
  body.addColorStop(1, '#e08a2e');
  ctx.fillStyle = body;
  ctx.strokeStyle = '#8a5510';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y, r / squash, r * squash, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Lantern cap and flame.
  ctx.fillStyle = '#5b4326';
  roundRect(ctx, x - r * 0.42, y - r * 1.28, r * 0.84, r * 0.34, r * 0.14);
  ctx.fill();
  const flame = 0.8 + 0.3 * Math.sin(game.clock * 13);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.ellipse(x, y - r * 1.05, r * 0.16 * flame, r * 0.3 * flame, 0, 0, Math.PI * 2);
  ctx.fill();
  // Eyes look where the lantern walks.
  const lookX = player.faceX * r * 0.22;
  const lookY = player.faceY * r * 0.16;
  ctx.fillStyle = '#33220a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + side * r * 0.34 + lookX, y - r * 0.08 + lookY, Math.max(2, r * 0.15), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#7a4d10';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x + lookX, y + r * 0.22 + lookY, r * 0.34, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  // Key carried, shown on the lantern's belt.
  if (game.hasKey) {
    ctx.font = `${Math.max(14, cell * 0.5)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('🗝', x + r * 0.95, y + r * 0.55);
  }
  ctx.restore();
}

function drawParticles(ctx, game, layout) {
  for (const p of game.particles) {
    const { x, y } = cellToPx(layout, p.x, p.y);
    ctx.globalAlpha = Math.max(0, 1 - p.life / p.ttl);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.2, p.size * layout.cell), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, game, layout) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of game.floaters) {
    const { x, y } = cellToPx(layout, f.x, f.y);
    ctx.globalAlpha = Math.max(0, 1 - f.life / f.ttl);
    ctx.font = `800 ${Math.max(15, layout.cell * 0.5)}px system-ui, sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(4,6,18,0.85)';
    ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, x, y);
  }
  ctx.globalAlpha = 1;
}

// ---- side panel: the map that fills as you go ------------------------------

function drawPanel(ctx, game, layout) {
  const x = layout.panelX;
  const y = layout.panelY;
  const w = layout.panelWidth;
  roundRect(ctx, x, y, w, layout.panelH, 16);
  ctx.fillStyle = 'rgba(10, 16, 36, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 227, 255, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#aef1ff';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText('🗺  EXPLORER MAP', x + 18, y + 32);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(`${exploredPercent(game)}%`, x + w - 18, y + 32);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(210, 228, 255, 0.75)';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('Charted by your lantern light', x + 18, y + 52);

  const mapY = y + 62;
  const mapH = drawMinimap(ctx, game, x + 16, mapY, w - 32);

  let cursor = mapY + mapH + 22;
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 14.5px system-ui, sans-serif';
  ctx.fillText('OBJECTIVE', x + 18, cursor);
  cursor += 6;
  ctx.fillStyle = '#e8f2ff';
  ctx.font = '600 14.5px system-ui, sans-serif';
  cursor = wrapText(ctx, objectiveText(game), x + 18, cursor + 15, w - 36, 19) + 26;

  ctx.fillStyle = '#ffd166';
  ctx.font = '800 14.5px system-ui, sans-serif';
  ctx.fillText('LEGEND', x + 18, cursor);
  cursor += 21;
  const legend = [
    ['#ffd166', '●', 'You, the lantern'],
    ['#5eeaa0', '◎', 'EXIT portal — reach it'],
    ['#aef1ff', '◆', 'Lumen shard  +150'],
    ['#ffd166', '🗝', game.level.gate ? 'Golden key → crystal gate' : 'Key (deeper levels)'],
    ['#ff5d73', '●', 'Shadow wisp — costs a heart'],
    ['#e8ecf7', '▲', 'Spike trap — +8s penalty'],
  ];
  ctx.font = '600 14px system-ui, sans-serif';
  for (const [colour, glyph, label] of legend) {
    ctx.fillStyle = colour;
    ctx.textAlign = 'center';
    ctx.fillText(glyph, x + 30, cursor);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(232, 242, 255, 0.92)';
    ctx.fillText(label, x + 48, cursor);
    cursor += 20;
  }

  cursor += 6;
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 14.5px system-ui, sans-serif';
  ctx.fillText('CONTROLS', x + 18, cursor);
  cursor += 20;
  ctx.fillStyle = 'rgba(210, 228, 255, 0.85)';
  ctx.font = '600 13.5px system-ui, sans-serif';
  for (const line of ['WASD / ←↑↓→  move', 'Shift  sprint (stamina)', 'Click a corridor  walk there', 'Drag  joystick · P pause · M mute']) {
    ctx.fillText(line, x + 18, cursor);
    cursor += 18;
  }

  // Level progress pips pinned to the panel foot.
  const pipY = y + layout.panelH - 26;
  ctx.fillStyle = 'rgba(210, 228, 255, 0.75)';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('DEPTH', x + 18, pipY + 5);
  LEVELS.forEach((level, i) => {
    const px = x + 78 + i * 34;
    ctx.beginPath();
    ctx.arc(px, pipY, 11, 0, Math.PI * 2);
    ctx.fillStyle = i < game.levelIndex ? '#5eeaa0' : i === game.levelIndex ? '#ffd166' : 'rgba(120,140,190,0.35)';
    ctx.fill();
    ctx.fillStyle = '#0a1024';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), px, pipY + 4);
    ctx.textAlign = 'left';
  });
  void cursor;
}

/** The explored-only minimap. Returns its pixel height. */
function drawMinimap(ctx, game, x, y, w) {
  const maze = game.maze;
  const cell = Math.min(w / maze.cols, 205 / maze.rows);
  const mapW = cell * maze.cols;
  const mapH = cell * maze.rows;
  const ox = x + (w - mapW) / 2;
  roundRect(ctx, ox - 6, y - 6, mapW + 12, mapH + 12, 10);
  ctx.fillStyle = '#060a1c';
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 227, 255, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const theme = game.level.theme;
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      const px = ox + cx * cell;
      const py = y + cy * cell;
      if (isExplored(game, cx, cy)) {
        ctx.fillStyle = theme.floorA;
        ctx.fillRect(px, py, cell, cell);
        ctx.strokeStyle = theme.wallTop;
        ctx.lineWidth = Math.max(1.4, cell * 0.16);
        ctx.lineCap = 'round';
        const walls = maze.walls[cy * maze.cols + cx];
        ctx.beginPath();
        if (walls[0]) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
        if (walls[1]) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
        if (walls[2]) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
        if (walls[3]) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(38, 52, 96, 0.30)';
        ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
      }
    }
  }
  // Shards, key and wisps appear on the map once charted.
  for (const gem of game.gems) {
    if (gem.taken || !isExplored(game, gem.x, gem.y)) continue;
    ctx.fillStyle = '#aef1ff';
    ctx.beginPath();
    ctx.arc(ox + (gem.x + 0.5) * cell, y + (gem.y + 0.5) * cell, Math.max(2, cell * 0.2), 0, Math.PI * 2);
    ctx.fill();
  }
  if (game.keyItem && !game.keyItem.taken && isExplored(game, game.keyItem.x, game.keyItem.y)) {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(ox + (game.keyItem.x + 0.5) * cell, y + (game.keyItem.y + 0.5) * cell, Math.max(2.5, cell * 0.26), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const wisp of game.wisps) {
    if (!isExplored(game, Math.floor(wisp.x), Math.floor(wisp.y))) continue;
    ctx.fillStyle = '#ff5d73';
    ctx.beginPath();
    ctx.arc(ox + wisp.x * cell, y + wisp.y * cell, Math.max(2.5, cell * 0.24), 0, Math.PI * 2);
    ctx.fill();
  }
  // EXIT marker: always charted by its beacon, pulsing so it is findable.
  const exit = maze.exit;
  const ex = ox + (exit.x + 0.5) * cell;
  const ey = y + (exit.y + 0.5) * cell;
  const pulse = 0.6 + 0.4 * Math.sin(game.clock * 4);
  ctx.strokeStyle = `rgba(94, 234, 160, ${pulse})`;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(ex, ey, Math.max(5, cell * 0.55), 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#5eeaa0';
  ctx.beginPath(); ctx.arc(ex, ey, Math.max(3, cell * 0.3), 0, Math.PI * 2); ctx.fill();
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#b8ffd2';
  const exitLabelY = ey - Math.max(8, cell * 0.7) < y + 10 ? ey + Math.max(14, cell * 0.95) : ey - Math.max(8, cell * 0.7);
  ctx.fillText('EXIT', ex, exitLabelY);
  ctx.textAlign = 'left';
  // The lantern itself.
  const px = ox + game.player.x * cell;
  const py = y + game.player.y * cell;
  ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
  ctx.beginPath(); ctx.arc(px, py, Math.max(7, cell * 0.8), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.strokeStyle = '#fff6d8';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(px, py, Math.max(3.5, cell * 0.34), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  return mapH + 12;
}

// ---- HUD: the run, timed and counted ----------------------------------------

function drawHud(ctx, game, layout) {
  const { width } = layout;
  ctx.fillStyle = 'rgba(8, 12, 28, 0.94)';
  ctx.fillRect(0, 0, width, layout.hudHeight);
  ctx.fillStyle = 'rgba(127, 227, 255, 0.35)';
  ctx.fillRect(0, layout.hudHeight, width, 1.5);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillText('🏮 LUMEN LABYRINTH', 16, 22);
  ctx.fillStyle = 'rgba(210, 228, 255, 0.85)';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(`Level ${game.levelIndex + 1}/${LEVELS.length} · ${game.level.name} · par ${formatTime(game.level.parSeconds)}`, 16, 45);

  const stats = [
    ['⏱ TIME', formatTime(game.levelTime), '#aef1ff'],
    ['👣 STEPS', String(game.levelSteps), '#aef1ff'],
    ['★ SCORE', scoreOf(game).toLocaleString('en-US'), '#ffd166'],
    ['◆ SHARDS', `${game.gems.filter((g) => g.taken).length}/${game.gems.length}`, '#aef1ff'],
  ];
  let x = Math.max(400, width * 0.34);
  for (const [label, value, colour] of stats) {
    ctx.fillStyle = 'rgba(170, 196, 240, 0.8)';
    ctx.font = '800 11.5px system-ui, sans-serif';
    ctx.fillText(label, x, 16);
    ctx.fillStyle = colour;
    ctx.font = '900 25px system-ui, sans-serif';
    ctx.fillText(value, x, 40);
    x += Math.max(118, ctx.measureText(value).width + 44);
  }

  // Hearts, key and stamina.
  const hx = width - 330;
  ctx.font = '20px system-ui, sans-serif';
  let hearts = '';
  for (let i = 0; i < TUNING.heartsMax; i++) hearts += i < game.hearts ? '❤️' : '🖤';
  ctx.fillText(hearts, hx, 20);
  if (game.hasKey) {
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText('🗝 KEY', hx + 108, 20);
  }
  ctx.fillStyle = 'rgba(170, 196, 240, 0.8)';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText('SPRINT', hx, 42);
  roundRect(ctx, hx + 52, 37, 120, 10, 5);
  ctx.fillStyle = 'rgba(120,140,190,0.35)';
  ctx.fill();
  roundRect(ctx, hx + 52, 37, 120 * (game.stamina / TUNING.staminaMax), 10, 5);
  ctx.fillStyle = game.stamina > 25 ? '#7fe3ae' : '#ff8fa3';
  ctx.fill();
  ctx.textBaseline = 'alphabetic';
}

function drawToast(ctx, game, layout) {
  ctx.font = '700 17px system-ui, sans-serif';
  const w = ctx.measureText(game.message).width + 36;
  const x = layout.mazeX + (layout.mazeW - w) / 2;
  const y = layout.mazeY + layout.mazeH - 46;
  roundRect(ctx, x, y, w, 36, 18);
  ctx.fillStyle = 'rgba(6, 10, 26, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.7)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#fff3c4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(game.message, x + w / 2, y + 19);
  ctx.textBaseline = 'alphabetic';
}

function drawJoystick(ctx, joystick) {
  ctx.strokeStyle = 'rgba(174, 241, 255, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(joystick.baseX, joystick.baseY, 46, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255, 209, 102, 0.85)';
  ctx.beginPath(); ctx.arc(joystick.knobX, joystick.knobY, 20, 0, Math.PI * 2); ctx.fill();
}

// ---- overlay screens --------------------------------------------------------

function drawOverlay(ctx, game, layout) {
  const card = cardRect(game, layout);
  ctx.fillStyle = game.screen === 'title' ? 'rgba(4, 6, 18, 0.34)' : 'rgba(4, 6, 18, 0.62)';
  ctx.fillRect(0, layout.hudHeight, layout.width, layout.height - layout.hudHeight);
  roundRect(ctx, card.x, card.y, card.w, card.h, 22);
  const gradient = ctx.createLinearGradient(card.x, card.y, card.x, card.y + card.h);
  gradient.addColorStop(0, 'rgba(18, 26, 58, 0.97)');
  gradient.addColorStop(1, 'rgba(8, 12, 30, 0.97)');
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (game.screen === 'title') drawTitleCard(ctx, game, card);
  else if (game.screen === 'help') drawHelpCard(ctx, game, card);
  else if (game.screen === 'paused') drawPausedCard(ctx, game, card);
  else if (game.screen === 'levelClear') drawLevelClearCard(ctx, game, card);
  else if (game.screen === 'victory') drawVictoryCard(ctx, game, card);
  else if (game.screen === 'gameOver') drawGameOverCard(ctx, game, card);
}

function cardTitle(ctx, card, text, colour = '#ffd166', size = 44) {
  ctx.textAlign = 'center';
  ctx.fillStyle = colour;
  ctx.font = `900 ${size}px system-ui, sans-serif`;
  ctx.fillText(text, card.x + card.w / 2, card.y + 68);
}

function drawTitleCard(ctx, game, card) {
  ctx.textAlign = 'center';
  ctx.font = '52px system-ui, sans-serif';
  ctx.fillText('🏮', card.x + card.w / 2, card.y + 66);
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 47px system-ui, sans-serif';
  ctx.fillText(GAME_TITLE, card.x + card.w / 2, card.y + 122);
  ctx.fillStyle = '#aef1ff';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText(GAME_TAGLINE, card.x + card.w / 2, card.y + 152);

  const features = [
    ['🌀', '5 procedural mazes, each deeper and darker'],
    ['🗺', 'Fog-of-war + a map that fills as you explore'],
    ['◎', 'A glowing EXIT portal, marked through the dark'],
    ['⏱', 'Every run timed and counted: clock · steps · score'],
    ['◆', 'Lumen shards, a golden key, crystal gates'],
    ['👻', 'Shadow wisps and spike traps — wrong turns cost you'],
  ];
  ctx.textAlign = 'left';
  let y = card.y + 196;
  for (const [glyph, text] of features) {
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(glyph, card.x + 44, y);
    ctx.fillStyle = '#e8f2ff';
    ctx.font = '600 17.5px system-ui, sans-serif';
    ctx.fillText(text, card.x + 82, y);
    y += 34;
  }
  ctx.fillStyle = 'rgba(210, 228, 255, 0.8)';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD / arrows · Shift sprint · click to walk · drag joystick', card.x + card.w / 2, y + 6);
  void game;
}

function drawHelpCard(ctx, game, card) {
  cardTitle(ctx, card, 'HOW TO PLAY', '#aef1ff', 38);
  const lines = [
    'Guide the lantern to the glowing EXIT portal in each of the',
    '5 mazes. Your light charts the EXPLORER MAP as you go —',
    'unexplored corridors stay dark, so the map is your memory.',
    '',
    '◆  Lumen shards score 150+ and chain into combos.',
    '🗝  From Frost Vault on, a crystal gate blocks the way:',
    '     find the golden key in a dead end to shatter it.',
    '👻  Shadow wisps hunt a nearby lantern. A touch costs',
    '     1 heart and adds 8 seconds to your clock.',
    '▲  Spike traps do the same. Sprint (Shift) to escape,',
    '     but watch the stamina bar.',
    '',
    'Score = shards, key, gate and level clears, trimmed by',
    'every step and second. Beat par for a time bonus.',
    'Clear a level to regain a heart. Lose all 3 and the',
    'light goes out.',
  ];
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8f2ff';
  ctx.font = '600 16.5px system-ui, sans-serif';
  let y = card.y + 108;
  for (const line of lines) {
    ctx.fillText(line, card.x + 40, y);
    y += 23;
  }
  void game;
}

function drawPausedCard(ctx, game, card) {
  cardTitle(ctx, card, '❚❚ PAUSED', '#aef1ff', 40);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8f2ff';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText(`${game.level.name} · ⏱ ${formatTime(game.levelTime)} · 👣 ${game.levelSteps} steps`, card.x + card.w / 2, card.y + 122);
  ctx.fillText(`Score ${scoreOf(game).toLocaleString('en-US')} · map ${exploredPercent(game)}% charted`, card.x + card.w / 2, card.y + 152);
  ctx.fillStyle = 'rgba(210, 228, 255, 0.8)';
  ctx.font = '600 15.5px system-ui, sans-serif';
  ctx.fillText('P / Esc resume · M mute · H help', card.x + card.w / 2, card.y + 196);
}

function statRows(ctx, card, rows, startY) {
  let y = startY;
  ctx.font = '600 18px system-ui, sans-serif';
  for (const [label, value] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(210, 228, 255, 0.85)';
    ctx.fillText(label, card.x + 52, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff3c4';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(value, card.x + card.w - 52, y);
    ctx.font = '600 18px system-ui, sans-serif';
    y += 34;
  }
  return y;
}

function drawLevelClearCard(ctx, game, card) {
  const result = game.lastResult;
  cardTitle(ctx, card, '◎ LEVEL CLEAR!', '#5eeaa0', 40);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#aef1ff';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText(result ? result.level : game.level.name, card.x + card.w / 2, card.y + 104);
  if (result) {
    statRows(ctx, card, [
      ['⏱  Time', `${formatTime(result.time)}  (par ${formatTime(game.level.parSeconds)})`],
      ['👣  Steps counted', String(result.steps)],
      ['◆  Shards', `${result.gems}/${result.gemsTotal}`],
      ['🗺  Map charted', `${result.explored}%`],
      ['★  Par bonus', result.parBonus > 0 ? `+${result.parBonus}` : '—'],
      ['★  Score so far', scoreOf(game).toLocaleString('en-US')],
    ], card.y + 150);
  }
}

function drawVictoryCard(ctx, game, card) {
  ctx.textAlign = 'center';
  ctx.font = '54px system-ui, sans-serif';
  ctx.fillText('🏆', card.x + card.w / 2, card.y + 64);
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 42px system-ui, sans-serif';
  ctx.fillText('THE CROWN IS LIT!', card.x + card.w / 2, card.y + 116);
  ctx.fillStyle = '#aef1ff';
  ctx.font = '700 17.5px system-ui, sans-serif';
  ctx.fillText('All five mazes escaped — the labyrinth bows to your lantern.', card.x + card.w / 2, card.y + 146);

  // Per-level ledger: the whole run, timed and counted.
  let y = card.y + 186;
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(170, 196, 240, 0.85)';
  const cols = [card.x + 40, card.x + 250, card.x + 350, card.x + 440, card.x + card.w - 40];
  ctx.textAlign = 'left';
  ctx.fillText('LEVEL', cols[0], y);
  ctx.textAlign = 'right';
  ctx.fillText('TIME', cols[1], y);
  ctx.fillText('STEPS', cols[2], y);
  ctx.fillText('SHARDS', cols[3], y);
  ctx.fillText('MAP', cols[4], y);
  y += 12;
  ctx.fillStyle = 'rgba(127, 227, 255, 0.4)';
  ctx.fillRect(card.x + 36, y, card.w - 72, 1.5);
  y += 30;
  ctx.font = '600 17px system-ui, sans-serif';
  for (const result of game.results) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8f2ff';
    ctx.fillText(result.level, cols[0], y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff3c4';
    ctx.fillText(formatTime(result.time), cols[1], y);
    ctx.fillText(String(result.steps), cols[2], y);
    ctx.fillText(`${result.gems}/${result.gemsTotal}`, cols[3], y);
    ctx.fillText(`${result.explored}%`, cols[4], y);
    y += 31;
  }
  y += 8;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText(`★ FINAL SCORE  ${scoreOf(game).toLocaleString('en-US')}`, card.x + card.w / 2, y + 22);
  ctx.fillStyle = 'rgba(210, 228, 255, 0.9)';
  ctx.font = '700 16.5px system-ui, sans-serif';
  ctx.fillText(`Total ⏱ ${formatTime(game.totalTime)} · 👣 ${game.totalSteps} steps · ◆ ${game.gemsTaken} shards`, card.x + card.w / 2, y + 52);
}

function drawGameOverCard(ctx, game, card) {
  ctx.textAlign = 'center';
  ctx.font = '52px system-ui, sans-serif';
  ctx.fillText('🕯', card.x + card.w / 2, card.y + 70);
  cardTitle(ctx, card, 'THE LIGHT GOES OUT', '#ff8fa3', 36);
  ctx.fillStyle = '#e8f2ff';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText(`The wisps claimed the lantern in ${game.level.name}.`, card.x + card.w / 2, card.y + 140);
  statRows(ctx, card, [
    ['⏱  Survived', formatTime(game.totalTime)],
    ['👣  Steps counted', String(game.totalSteps)],
    ['◆  Shards gathered', String(game.gemsTaken)],
    ['★  Score', scoreOf(game).toLocaleString('en-US')],
  ], card.y + 196);
}

function drawButtons(ctx, game, layout) {
  for (const button of buttonsFor(game, layout.width, layout.height)) {
    roundRect(ctx, button.x, button.y, button.w, button.h, button.h / 2);
    ctx.fillStyle = button.primary ? '#ffd166' : 'rgba(20, 30, 64, 0.92)';
    ctx.fill();
    ctx.strokeStyle = button.primary ? '#fff3c4' : 'rgba(127, 227, 255, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = button.primary ? '#33220a' : '#e8f2ff';
    ctx.font = `800 ${button.w < 50 ? 17 : 18}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }
}

// ---- small canvas helpers ---------------------------------------------------

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cursorY = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) ctx.fillText(line, x, cursorY);
  return cursorY;
}
