// SPDX-License-Identifier: MIT
// BloodMagic Shared Tactile WebAudio Mirror (pairs with libs/ui/bm_tactile_audio)
// Silent until explicitly enabled by user gesture; Lydian glass-marimba + warm sub-drone.

const LYDIAN_HZ = [220.0, 246.94, 277.18, 311.13, 329.63, 369.99, 415.30, 440.0, 493.88, 554.37, 659.25];

export class TactileAudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.droneGain = null;
    this.enabled = false;
    this._lastSculptMs = 0;
  }

  toggle() {
    return this.enabled ? this.disable() : this.enable();
  }

  enable() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0001;
      this.master.connect(this.ctx.destination);

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 260;
      filter.Q.value = 0.9;
      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0.045;
      filter.connect(this.droneGain);
      this.droneGain.connect(this.master);

      for (const freq of [55.0, 82.41, 110.22]) {
        const osc = this.ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = freq;
        osc.connect(filter);
        osc.start();
      }
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.32, now, 0.14);
    this.enabled = true;
    this.chime(0.8, 0.0);
    return true;
  }

  disable() {
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.0001, now, 0.08);
    }
    this.enabled = false;
    return false;
  }

  _modalTone(freq, peak, decay, panVal = 0) {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    const dst = pan || this.master;
    if (pan) {
      pan.pan.value = Math.max(-0.85, Math.min(0.85, panVal));
      pan.connect(this.master);
    }
    const partials = [[1.0, 1.0], [2.756, 0.22], [5.404, 0.07]];
    for (const [ratio, weight] of partials) {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq * ratio;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak * weight, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, now + decay / Math.sqrt(ratio));
      osc.connect(env);
      env.connect(dst);
      osc.start(now);
      osc.stop(now + decay + 0.05);
    }
  }

  chime(quality01 = 0.8, pan = 0) {
    const idx = Math.max(0, Math.min(LYDIAN_HZ.length - 1, Math.floor(quality01 * (LYDIAN_HZ.length - 1))));
    this._modalTone(LYDIAN_HZ[idx], 0.11, 1.35, pan);
    this._modalTone(LYDIAN_HZ[Math.min(LYDIAN_HZ.length - 1, idx + 2)], 0.06, 1.6, -pan * 0.6);
  }

  modeSwell(stageIdx = 0) {
    const base = LYDIAN_HZ[(stageIdx * 2) % LYDIAN_HZ.length];
    this._modalTone(base, 0.10, 1.5, -0.25);
    this._modalTone(base * 1.5, 0.065, 1.8, 0.25);
  }

  sculptPing(u = 0.5, energy = 0.6) {
    const t = performance.now();
    if (t - this._lastSculptMs < 95) return;
    this._lastSculptMs = t;
    const idx = Math.max(0, Math.min(LYDIAN_HZ.length - 1, Math.floor(u * LYDIAN_HZ.length)));
    this._modalTone(LYDIAN_HZ[idx], 0.055 * Math.max(0.25, energy), 0.75, (u - 0.5) * 1.2);
  }
}
