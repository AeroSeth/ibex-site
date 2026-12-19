// Procedural audio: engine hum, thrust noise, ambient pad, and small effects.
export class SpaceAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  init() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(comp);

    // Echo bus for chimes
    this.delay = ctx.createDelay(1);
    this.delay.delayTime.value = 0.33;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    this.delay.connect(fb).connect(this.delay);
    this.delay.connect(this.master);

    // Engine
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 260;
    this.engFilter.Q.value = 5;
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;
    this.engFilter.connect(this.engGain).connect(this.master);
    this.engOsc = [];
    [[46, 'sawtooth', 1], [46.7, 'sawtooth', 1], [23, 'square', 0.5]].forEach(([f, type, g]) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const gg = ctx.createGain();
      gg.gain.value = g;
      o.connect(gg).connect(this.engFilter);
      o.start();
      this.engOsc.push([o, f]);
    });

    // Thrust noise
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
    this.noiseBuf = buf;
    const n = ctx.createBufferSource();
    n.buffer = buf;
    n.loop = true;
    this.noiseFilter = ctx.createBiquadFilter();
    this.noiseFilter.type = 'bandpass';
    this.noiseFilter.frequency.value = 500;
    this.noiseFilter.Q.value = 0.6;
    this.noiseGain = ctx.createGain();
    this.noiseGain.gain.value = 0;
    n.connect(this.noiseFilter).connect(this.noiseGain).connect(this.master);
    n.start();

    // Ambient pad
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 700;
    const padGain = ctx.createGain();
    padGain.gain.value = 0;
    padGain.gain.linearRampToValueAtTime(0.07, ctx.currentTime + 5);
    padFilter.connect(padGain).connect(this.master);
    padGain.connect(this.delay);
    [110, 164.81, 220, 246.94, 329.63].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i % 2 ? 'triangle' : 'sine';
      o.frequency.value = f;
      o.detune.value = (i - 2) * 4;
      const g = ctx.createGain();
      g.gain.value = 0.2;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05 + i * 0.023;
      const lg = ctx.createGain();
      lg.gain.value = 0.18;
      lfo.connect(lg).connect(g.gain);
      o.connect(g).connect(padFilter);
      o.start();
      lfo.start();
    });
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.03;
    const lg = ctx.createGain();
    lg.gain.value = 350;
    lfo.connect(lg).connect(padFilter.frequency);
    lfo.start();
  }

  update(throttle, speedNorm, boost) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engGain.gain.setTargetAtTime(0.035 + throttle * 0.08 + boost * 0.05, t, 0.12);
    this.engFilter.frequency.setTargetAtTime(180 + speedNorm * 1100 + boost * 700, t, 0.15);
    for (const [o, f] of this.engOsc) o.frequency.setTargetAtTime(f * (1 + speedNorm * 0.8 + boost * 0.3), t, 0.2);
    this.noiseGain.gain.setTargetAtTime(0.01 + throttle * 0.05 + boost * 0.08, t, 0.12);
    this.noiseFilter.frequency.setTargetAtTime(350 + speedNorm * 900 + boost * 1200, t, 0.15);
  }

  tone(freq, dur, type = 'sine', vol = 0.15, toDelay = true, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    if (toDelay) g.connect(this.delay);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  chime() {
    this.tone(659.25, 0.9, 'sine', 0.12);
    this.tone(987.77, 1.2, 'sine', 0.09, true, 0.12);
    this.tone(1318.5, 1.4, 'triangle', 0.05, true, 0.24);
  }

  click() {
    this.tone(1400, 0.06, 'square', 0.03, false);
  }

  thud(strength = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(35, t + 0.3);
    const g = ctx.createGain();
    const v = Math.min(0.35, 0.08 + strength * 0.12);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.4);
    this.burst(0.25, 900, v * 0.6);
  }

  burst(dur, freq, vol, sweepTo) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    f.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  whoosh() {
    this.burst(1.1, 300, 0.5, 3200);
    this.tone(220, 0.8, 'sawtooth', 0.03, true);
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }
}
