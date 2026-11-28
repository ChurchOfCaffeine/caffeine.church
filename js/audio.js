const KEY = 'caffeine-church-muted';
const BELL = [0.5, 1, 1.183, 1.506, 2, 2.514, 2.662, 3.011, 4.166];

function impulse(ctx, seconds, decay) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

export class Ambience {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem(KEY) === '1';
    this.lastNear = -1;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      document.hidden ? this.ctx.suspend() : this.ctx.resume();
    });
  }

  get playing() {
    return !!this.ctx && !this.muted;
  }

  start() {
    if (this.muted) return;
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx, 7, 2.6);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.8;
    this.wet.connect(reverb).connect(this.master);
    this.dry = ctx.createGain();
    this.dry.gain.value = 0.3;
    this.dry.connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

    this.organ();
    this.choir();
    this.ring(4);
    this.fade(0.8, 4);
  }

  send(node, dry = 1, wet = 1) {
    const d = this.ctx.createGain();
    d.gain.value = dry;
    const w = this.ctx.createGain();
    w.gain.value = wet;
    node.connect(d).connect(this.dry);
    node.connect(w).connect(this.wet);
  }

  organ() {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05;
    const depth = ctx.createGain();
    depth.gain.value = 160;
    lfo.connect(depth).connect(filter.frequency);
    lfo.start();
    const bus = ctx.createGain();
    bus.gain.value = 0.05;
    for (const f of [73.42, 110, 146.83, 174.61]) {
      for (const detune of [-5, 5]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = detune;
        o.connect(filter);
        o.start();
      }
    }
    const sub = ctx.createOscillator();
    sub.frequency.value = 36.71;
    const subGain = ctx.createGain();
    subGain.gain.value = 1.4;
    sub.connect(subGain).connect(bus);
    sub.start();
    filter.connect(bus);
    this.send(bus, 0.6, 0.8);
  }

  choir() {
    const ctx = this.ctx;
    this.near = ctx.createGain();
    this.near.gain.value = 0.4;
    const swell = ctx.createGain();
    swell.gain.value = 0.025;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 1 / 26;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain).connect(swell.gain);
    lfo.start();
    for (const [i, f] of [293.66, 349.23, 440, 523.25].entries()) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const vib = ctx.createOscillator();
      vib.frequency.value = 4.6 + i * 0.37;
      const vibDepth = ctx.createGain();
      vibDepth.gain.value = 6;
      vib.connect(vibDepth).connect(o.detune);
      vib.start();
      for (const [freq, q] of [[700, 6], [1150, 8]]) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = freq;
        bp.Q.value = q;
        o.connect(bp).connect(swell);
      }
      o.start();
    }
    swell.connect(this.near);
    this.send(this.near, 0.15, 1);
  }

  ring(delay) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const base = 98;
    const bus = ctx.createGain();
    bus.gain.value = 0.18;
    this.send(bus, 0.25, 1);
    BELL.forEach((r, i) => {
      const o = ctx.createOscillator();
      o.frequency.value = base * r;
      const g = ctx.createGain();
      const amp = 1 / (1 + i * 0.6);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(amp, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 9 / Math.sqrt(r));
      o.connect(g).connect(bus);
      o.start(t0);
      o.stop(t0 + 10 / Math.sqrt(r));
    });
    clearTimeout(this.bellTimer);
    this.bellTimer = setTimeout(() => this.ctx && this.ring(0), (delay + 40 + Math.random() * 35) * 1000);
  }

  step(intensity) {
    if (!this.playing) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 260 + Math.random() * 180;
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35 + intensity * 0.35, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    src.connect(bp).connect(g);
    this.send(g, 0.7, 0.6);
    src.start(t);
    src.stop(t + 0.2);
  }

  sip() {
    if (!this.playing) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.9;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(1400, t + 0.5);
    lp.frequency.linearRampToValueAtTime(400, t + 1);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1);
    src.connect(lp).connect(g);
    this.send(g, 1, 0.3);
    src.start(t);
    src.stop(t + 1.05);
  }

  setNear(k) {
    if (!this.playing || Math.abs(k - this.lastNear) < 0.02) return;
    this.lastNear = k;
    this.near.gain.setTargetAtTime(0.25 + k * 0.9, this.ctx.currentTime, 0.8);
  }

  fade(to, seconds) {
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setTargetAtTime(to, this.ctx.currentTime, seconds / 3);
  }

  toggle() {
    this.muted = !this.muted;
    localStorage.setItem(KEY, this.muted ? '1' : '0');
    if (this.muted) {
      if (this.ctx) this.fade(0, 0.6);
    } else if (this.ctx) {
      this.ctx.resume();
      this.fade(0.8, 1.5);
    } else {
      this.start();
    }
    return this.muted;
  }
}
