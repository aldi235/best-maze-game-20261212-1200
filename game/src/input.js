// Lumen Labyrinth — keyboard, mouse and touch input, unified.
// Held keys give a direction vector; a mouse click asks the game to walk to
// that corridor (pathfinding lives in game.js); dragging — mouse or finger —
// becomes a virtual joystick. One-shot actions (pause, mute, confirm…) are
// queued as events the game drains each frame, so nothing is ever missed
// between frames and the input module knows nothing about game state.

const KEY_DIRECTIONS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

const KEY_ACTIONS = {
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute',
  KeyH: 'help',
  KeyR: 'restart',
  Enter: 'confirm', Space: 'confirm',
  Digit1: 'level1', Digit2: 'level2', Digit3: 'level3', Digit4: 'level4', Digit5: 'level5',
};

export class Input {
  constructor(canvas, onGesture) {
    this.canvas = canvas;
    this.onGesture = onGesture;
    this.held = new Set();
    this.events = [];
    this.pointer = { down: false, x: 0, y: 0, startX: 0, startY: 0, id: null, dragged: false };
    this.clickQueue = [];
    this.attach();
  }

  attach() {
    window.addEventListener('keydown', (event) => {
      this.onGesture();
      if (KEY_DIRECTIONS[event.code] || event.code === 'Space') event.preventDefault();
      if (event.repeat) return;
      this.held.add(event.code);
      const action = KEY_ACTIONS[event.code];
      if (action) this.events.push(action);
    });
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('blur', () => {
      this.held.clear();
      this.pointer.down = false;
    });

    const toCanvas = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * this.canvas.width,
        y: ((event.clientY - rect.top) / rect.height) * this.canvas.height,
      };
    };

    this.canvas.addEventListener('pointerdown', (event) => {
      this.onGesture();
      const pos = toCanvas(event);
      this.pointer = { down: true, x: pos.x, y: pos.y, startX: pos.x, startY: pos.y, id: event.pointerId, dragged: false };
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (!this.pointer.down || event.pointerId !== this.pointer.id) return;
      const pos = toCanvas(event);
      this.pointer.x = pos.x;
      this.pointer.y = pos.y;
      if (Math.hypot(pos.x - this.pointer.startX, pos.y - this.pointer.startY) > 14) {
        this.pointer.dragged = true;
      }
    });
    const release = (event) => {
      if (event.pointerId !== this.pointer.id) return;
      const pos = toCanvas(event);
      if (this.pointer.down && !this.pointer.dragged) {
        this.clickQueue.push({ x: pos.x, y: pos.y });
      }
      this.pointer.down = false;
      this.pointer.dragged = false;
      this.pointer.id = null;
    };
    this.canvas.addEventListener('pointerup', release);
    this.canvas.addEventListener('pointercancel', release);
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  /** Current movement intent: {x, y} normalised-ish, plus sprint flag. */
  direction() {
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      const dir = KEY_DIRECTIONS[code];
      if (dir) {
        x += dir[0];
        y += dir[1];
      }
    }
    if (x === 0 && y === 0 && this.pointer.down && this.pointer.dragged) {
      const dx = this.pointer.x - this.pointer.startX;
      const dy = this.pointer.y - this.pointer.startY;
      const length = Math.hypot(dx, dy);
      if (length > 10) {
        const scale = Math.min(1, length / 70);
        x = (dx / length) * scale;
        y = (dy / length) * scale;
      }
    }
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    const sprint = this.held.has('ShiftLeft') || this.held.has('ShiftRight');
    return { x, y, sprint, active: length > 0.01 };
  }

  /** Drain queued one-shot actions ('pause', 'mute', 'confirm', …). */
  drainEvents() {
    const events = this.events;
    this.events = [];
    return events;
  }

  /** Drain queued clicks in canvas pixel coordinates. */
  drainClicks() {
    const clicks = this.clickQueue;
    this.clickQueue = [];
    return clicks;
  }

  /** Joystick geometry for the renderer, or null when not dragging. */
  joystick() {
    if (!this.pointer.down || !this.pointer.dragged) return null;
    return {
      baseX: this.pointer.startX, baseY: this.pointer.startY,
      knobX: this.pointer.x, knobY: this.pointer.y,
    };
  }
}
