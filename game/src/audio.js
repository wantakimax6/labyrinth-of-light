// audio.js — every sound synthesised with WebAudio, zero audio files.
// Ambient pad, shard arpeggio that rises with the combo, shift rumble,
// Pulse whoosh, rival heartbeat, win fanfare. M toggles mute.

export class LabyrinthAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.padNodes = [];
    this.heartbeatAt = 0;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startPad();
  }

  startPad() {
    // Slow indigo pad: two detuned triangles through a breathing filter.
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420; filter.Q.value = 0.6;
    const gain = ctx.createGain(); gain.gain.value = 0.045;
    filter.connect(gain); gain.connect(this.master);
    for (const freq of [110, 164.81, 220]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle'; osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 8;
      osc.connect(filter); osc.start();
      this.padNodes.push(osc);
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 180;
    lfo.connect(lfoGain); lfoGain.connect(filter.frequency); lfo.start();
    this.padNodes.push(lfo);
  }

  tone(freq, dur, { type = 'sine', vol = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  noise(dur, { vol = 0.2, from = 400, to = 2400, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t0);
  }

  step() { this.tone(190 + Math.random() * 40, 0.05, { type: 'triangle', vol: 0.035 }); }
  bump() { this.tone(90, 0.09, { type: 'square', vol: 0.05 }); }
  shard(combo) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
    const base = scale[Math.min(combo, scale.length - 1)];
    this.tone(base, 0.28, { vol: 0.16 });
    this.tone(base * 2, 0.2, { vol: 0.06, delay: 0.03 });
  }
  crystal() { [880, 1108.7, 1318.5].forEach((f, i) => this.tone(f, 0.3, { vol: 0.12, delay: i * 0.07 })); }
  key() { [659.25, 987.77].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', vol: 0.16, delay: i * 0.1 })); }
  door() { this.noise(0.5, { vol: 0.12, from: 200, to: 700 }); this.tone(146.83, 0.5, { type: 'triangle', vol: 0.14 }); }
  decoy() { this.tone(311, 0.35, { type: 'sawtooth', vol: 0.08, slideTo: 155 }); }
  pulseReady() { this.tone(1046.5, 0.22, { vol: 0.12 }); this.tone(1568, 0.3, { vol: 0.1, delay: 0.08 }); }
  phase() {
    this.noise(0.45, { vol: 0.22, from: 300, to: 3800 });
    this.tone(392, 0.45, { vol: 0.14, slideTo: 1568 });
  }
  shiftWarn() { this.tone(739.99, 0.16, { type: 'triangle', vol: 0.12 }); this.tone(739.99, 0.16, { type: 'triangle', vol: 0.12, delay: 0.22 }); }
  shift() {
    this.noise(0.8, { vol: 0.2, from: 90, to: 320 });
    this.tone(65.4, 0.8, { type: 'sine', vol: 0.22, slideTo: 49 });
  }
  countdown(final) { this.tone(final ? 1046.5 : 523.25, final ? 0.5 : 0.18, { type: 'triangle', vol: 0.16 }); }
  heartbeat(now) {
    if (now - this.heartbeatAt < 0.85) return;
    this.heartbeatAt = now;
    this.tone(58, 0.14, { vol: 0.3 });
    this.tone(52, 0.12, { vol: 0.22, delay: 0.16 });
  }
  win() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) =>
      this.tone(f, 0.55, { type: 'triangle', vol: 0.17, delay: i * 0.11 }));
    this.noise(0.7, { vol: 0.06, from: 2000, to: 6000, delay: 0.2 });
  }
  lose() { [392, 329.63, 261.63].forEach((f, i) => this.tone(f, 0.45, { type: 'triangle', vol: 0.14, delay: i * 0.16 })); }
  uiClick() { this.tone(783.99, 0.08, { type: 'triangle', vol: 0.08 }); }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
