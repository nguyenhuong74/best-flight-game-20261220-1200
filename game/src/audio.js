// Synthesised sound only — no audio files. A puttering prop engine whose
// pitch follows the throttle, wind rush with speed, chimes for rings and
// a soft thump for the landing. Starts on the first user gesture.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.engine = null;
    this.wind = null;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    const master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    this.master = master;
    // Engine: two detuned saws through a low-pass, amplitude-chopped by an LFO
    // so it putters like a small piston engine.
    const osc1 = ctx.createOscillator(); osc1.type = 'sawtooth'; osc1.frequency.value = 62;
    const osc2 = ctx.createOscillator(); osc2.type = 'square'; osc2.frequency.value = 31;
    const chop = ctx.createGain(); chop.gain.value = 0.55;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 21;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.4;
    lfo.connect(lfoGain); lfoGain.connect(chop.gain);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    const eg = ctx.createGain(); eg.gain.value = 0.0;
    osc1.connect(chop); osc2.connect(chop); chop.connect(lp); lp.connect(eg); eg.connect(master);
    osc1.start(); osc2.start(); lfo.start();
    this.engine = { osc1, osc2, lfo, eg };
    // Wind: filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    const wg = ctx.createGain(); wg.gain.value = 0;
    src.connect(bp); bp.connect(wg); wg.connect(master); src.start();
    this.wind = { bp, wg };
  }

  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const e = this.engine;
    e.osc1.frequency.setTargetAtTime(48 + throttle * 74, t, 0.08);
    e.osc2.frequency.setTargetAtTime(24 + throttle * 37, t, 0.08);
    e.lfo.frequency.setTargetAtTime(15 + throttle * 17, t, 0.08);
    e.eg.gain.setTargetAtTime(flying ? 0.10 + throttle * 0.13 : 0.03, t, 0.15);
    this.wind.wg.gain.setTargetAtTime(Math.min(0.16, speed * 0.0016), t, 0.2);
    this.wind.bp.frequency.setTargetAtTime(420 + speed * 7, t, 0.2);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  ring(combo) {
    const base = 660 + Math.min(combo, 8) * 55;
    this.tone(base, 0.35, 'sine', 0.18);
    this.tone(base * 1.5, 0.45, 'sine', 0.13, 0.07);
    this.tone(base * 2, 0.5, 'triangle', 0.08, 0.14);
  }

  thump(hard) {
    this.tone(hard ? 70 : 95, 0.4, 'sine', 0.3, 0, 38);
    if (hard) this.tone(180, 0.5, 'sawtooth', 0.1, 0, 50);
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.16, i * 0.13));
  }
}
