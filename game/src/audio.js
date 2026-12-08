// All sound is made here with the Web Audio API, no files: a crowd bed that swells with the game,
// a roar for goals and a groan for near misses, the referee's whistle, and the thump of each kick.
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  /** Browsers start audio only after a key or click: call this from the first input. */
  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.6;
    this.master.connect(this.ctx.destination);
    this.noise = this.makeNoise();
    // crowd bed: two band-passed noise layers
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0.05;
    for (const [f, q] of [[480, 0.7], [1150, 1.2]]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = q;
      src.connect(bp).connect(this.crowdGain);
      src.start();
    }
    this.crowdGain.connect(this.master);
  }

  makeNoise() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = last * 0.6 + (Math.random() * 2 - 1) * 0.4;
      data[i] = last;
    }
    return buf;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.6;
  }

  crowd(excitement) {
    if (!this.ctx) return;
    this.crowdGain.gain.setTargetAtTime(0.035 + excitement * 0.12, this.ctx.currentTime, 0.3);
  }

  play(events) {
    if (!this.ctx) return;
    for (const e of events) {
      if (e.type === 'kick') this.kick(e.power ?? 0.5);
      else if (e.type === 'touch') this.kick(0.15);
      else if (e.type === 'tackle') this.kick(0.35);
      else if (e.type === 'whistle') this.whistle(e.count ?? 1);
      else if (e.type === 'goal') this.swell(0.5, 4, 700);
      else if (e.type === 'ooh' || e.type === 'save') this.swell(0.22, 1.6, 380);
      else if (e.type === 'post') this.clang();
      else if (e.type === 'net') this.swish();
    }
  }

  kick(power) {
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150 + power * 60, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    g.gain.setValueAtTime(0.25 + power * 0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.18);
  }

  whistle(count) {
    for (let i = 0; i < count; i++) {
      const t = this.ctx.currentTime + i * 0.45;
      const len = count === 3 && i === 2 ? 0.9 : 0.32;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.setValueAtTime(0.18, t + len - 0.05);
      g.gain.linearRampToValueAtTime(0, t + len);
      const trill = this.ctx.createOscillator();
      const trillGain = this.ctx.createGain();
      trill.frequency.value = 38;
      trillGain.gain.value = 90;
      trill.connect(trillGain);
      for (const f of [2900, 3150]) {
        const o = this.ctx.createOscillator();
        o.frequency.value = f;
        trillGain.connect(o.frequency);
        o.connect(g);
        o.start(t);
        o.stop(t + len);
      }
      trill.start(t);
      trill.stop(t + len);
      g.connect(this.master);
    }
  }

  swell(peak, seconds, freq) {
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, t);
    bp.frequency.linearRampToValueAtTime(freq * 1.4, t + 0.4);
    bp.Q.value = 0.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + seconds + 0.1);
  }

  clang() {
    const t = this.ctx.currentTime;
    for (const f of [820, 1340, 2210]) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 0.75);
    }
    this.swell(0.25, 1.5, 420);
  }

  swish() {
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    src.connect(hp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 0.32);
  }
}
