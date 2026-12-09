export class AudioManager {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.engine = null;
  }

  ensure() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      this.ctx = null;
    }
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on && this.engine) {
      this.engine.gain.gain.value = 0;
    }
  }

  startEngine() {
    this.ensure();
    if (!this.ctx || this.engine) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 60;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter).connect(gain).connect(this.ctx.destination);
    osc.start();
    this.engine = { osc, filter, gain };
  }

  updateEngine(speedRatio, running) {
    if (!this.engine || !this.enabled) return;
    const target = running ? 0.028 + speedRatio * 0.035 : 0;
    this.engine.gain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.2);
    this.engine.osc.frequency.setTargetAtTime(55 + speedRatio * 130, this.ctx.currentTime, 0.3);
  }

  stopEngine() {
    if (this.engine) {
      try { this.engine.osc.stop(); } catch { /* déjà arrêté */ }
      this.engine = null;
    }
  }

  blip(freq = 440, dur = 0.12, type = 'sine', volume = 0.12) {
    if (!this.enabled) return;
    this.ensure();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + dur);
  }

  horn() {
    this.blip(310, 0.5, 'square', 0.08);
    this.blip(415, 0.5, 'square', 0.06);
  }

  doorHiss() {
    if (!this.enabled) return;
    this.ensure();
    if (!this.ctx) return;
    const dur = 0.7;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2) * 0.4;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1200;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.1;
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start();
  }

  chime() {
    this.blip(880, 0.15, 'sine', 0.08);
    setTimeout(() => this.blip(1320, 0.2, 'sine', 0.08), 140);
  }
}
