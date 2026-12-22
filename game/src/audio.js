// Sound, all synthesized with WebAudio — no audio files, no network.
// Engine hum tracks speed, drift hisses, heat warning ticks faster as the
// ice thins, and the breakthrough is a crack you feel in your teeth.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch from speed.
    this.engineOsc = ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = ctx.createOscillator(); this.engineOsc2.type = 'square';
    this.engineFilter = ctx.createBiquadFilter(); this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter); this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
    // Drift / spray hiss: looped noise through a bandpass.
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    this.hiss = ctx.createBufferSource(); this.hiss.buffer = buf; this.hiss.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600;
    this.hissGain = ctx.createGain(); this.hissGain.gain.value = 0;
    this.hiss.connect(bp); bp.connect(this.hissGain); this.hissGain.connect(this.master);
    this.hiss.start();
  }

  engine(speedRatio, drifting, boosting, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 55 + speedRatio * 165 + (boosting ? 40 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(base * 1.5 + 3, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1400, t, 0.08);
    this.engineGain.gain.setTargetAtTime(active && !this.muted ? 0.055 : 0, t, 0.09);
    this.hissGain.gain.setTargetAtTime(drifting && !this.muted ? 0.06 : 0, t, 0.06);
  }

  tone(freq, dur = 0.15, type = 'sine', vol = 0.16, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  noise(dur = 0.3, vol = 0.2, freq = 900) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.02);
  }

  pickup() { this.tone(880, 0.1, 'triangle', 0.14); setTimeout(() => this.tone(1320, 0.14, 'triangle', 0.14), 70); }
  useItem() { this.tone(520, 0.18, 'triangle', 0.15, 980); }
  boost() { this.noise(0.5, 0.12, 1800); this.tone(220, 0.45, 'sawtooth', 0.06, 660); }
  hit() { this.noise(0.25, 0.22, 700); this.tone(160, 0.3, 'square', 0.1, 70); }
  blocked() { this.tone(1040, 0.2, 'sine', 0.15); }
  heatTick() { this.tone(1560, 0.05, 'square', 0.05); }
  breakthrough() {
    this.noise(0.7, 0.3, 2400);                       // the crack
    setTimeout(() => this.noise(0.9, 0.2, 420), 120); // the splash
    this.tone(90, 0.8, 'sine', 0.22, 45);
  }
  lap() { this.tone(660, 0.12, 'triangle', 0.15); setTimeout(() => this.tone(990, 0.2, 'triangle', 0.15), 110); }
  countdown(final) { this.tone(final ? 1046 : 523, final ? 0.5 : 0.18, 'square', 0.12); }
  finish(win) {
    const notes = win ? [523, 659, 784, 1046] : [392, 330, 262];
    notes.forEach((n, i) => setTimeout(() => this.tone(n, 0.32, 'triangle', 0.16), i * 150));
  }
}
