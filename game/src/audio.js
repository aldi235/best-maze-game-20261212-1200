// Lumen Labyrinth — all sound is synthesized with WebAudio: no audio files,
// no network. A soft two-oscillator pad hums under the maze and every action
// (step, shard, key, gate, wisp sting, portal) has its own small voice.
// Browsers require a user gesture before audio, so the context is created
// lazily on the first key press or click and never blocks the game.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.padNodes = null;
    this.lastStepAt = 0;
  }

  /** Create/resume the context. Safe to call on every gesture. */
  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      this.startPad();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  /** A slow breathing pad: two detuned triangles through a low-pass filter. */
  startPad() {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0.045;
    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.value = 110;
    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 164.8;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    oscA.start();
    oscB.start();
    lfo.start();
    this.padNodes = { oscA, oscB, lfo, gain };
  }

  /** One enveloped tone. `slideTo` glides the pitch for whooshes and stings. */
  tone({ freq = 440, slideTo = null, type = 'sine', seconds = 0.18, volume = 0.2, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), start + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  click() { this.tone({ freq: 660, type: 'triangle', seconds: 0.07, volume: 0.12 }); }

  step(sprinting) {
    const now = performance.now();
    if (now - this.lastStepAt < (sprinting ? 150 : 210)) return;
    this.lastStepAt = now;
    this.tone({ freq: sprinting ? 210 : 170, slideTo: 120, type: 'triangle', seconds: 0.06, volume: 0.035 });
  }

  bump() { this.tone({ freq: 95, slideTo: 60, type: 'square', seconds: 0.09, volume: 0.05 }); }

  gem(combo = 0) {
    const base = 880 * Math.pow(1.0595, Math.min(combo, 8));
    this.tone({ freq: base, type: 'sine', seconds: 0.22, volume: 0.16 });
    this.tone({ freq: base * 1.5, type: 'sine', seconds: 0.3, volume: 0.1, delay: 0.05 });
  }

  key() {
    [523, 659, 784].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', seconds: 0.24, volume: 0.14, delay: i * 0.07 }));
  }

  gate() {
    this.tone({ freq: 196, slideTo: 392, type: 'sawtooth', seconds: 0.55, volume: 0.07 });
    this.tone({ freq: 587, type: 'sine', seconds: 0.5, volume: 0.12, delay: 0.18 });
  }

  hurt() {
    this.tone({ freq: 320, slideTo: 90, type: 'sawtooth', seconds: 0.32, volume: 0.16 });
    this.tone({ freq: 140, slideTo: 70, type: 'square', seconds: 0.3, volume: 0.08, delay: 0.03 });
  }

  portal() {
    this.tone({ freq: 440, slideTo: 1320, type: 'sine', seconds: 0.7, volume: 0.16 });
    this.tone({ freq: 660, slideTo: 1760, type: 'triangle', seconds: 0.7, volume: 0.08, delay: 0.08 });
  }

  levelClear() {
    [523, 659, 784, 1047].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', seconds: 0.42, volume: 0.15, delay: i * 0.11 }));
  }

  victory() {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', seconds: 0.55, volume: 0.16, delay: i * 0.14 }));
  }

  gameOver() {
    [392, 330, 262, 196].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', seconds: 0.5, volume: 0.14, delay: i * 0.16 }));
  }
}
