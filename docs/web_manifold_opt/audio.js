// SPDX-License-Identifier: MIT
// Whisper-subtle optional WebAudio spatial harmonic synth (muted by default)
export function createHarmonicSynth() {
  let ctx = null;
  let enabled = false;
  let lastChime = 0;

  const SCALES = [
    [261.63, 329.63, 392.00, 523.25], // Stage 0: warm C major 9 shimmer
    [293.66, 369.99, 440.00, 587.33], // Stage 1: crystalline D lydian
    [246.94, 311.13, 369.99, 493.88], // Stage 2: luminous B major
    [220.00, 277.18, 329.63, 440.00], // Stage 3: harmonic A fifths
  ];

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function playTone(freq, gainPeak = 0.038, dur = 0.65) {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const osc2 = ac.createOscillator();
    const filt = ac.createBiquadFilter();
    const gain = ac.createGain();
    osc.type = "sine";
    osc2.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 1.5, now);
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(1400, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(filt);
    osc2.connect(filt);
    filt.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + dur + 0.04);
    osc2.stop(now + dur + 0.04);
  }

  return {
    toggle() {
      enabled = !enabled;
      if (enabled) {
        ensureCtx();
        playTone(392.0, 0.04, 0.8);
      }
      return enabled;
    },
    isEnabled() { return enabled; },
    onStageChange(stage) {
      if (!enabled) return;
      const notes = SCALES[stage % 4];
      playTone(notes[0], 0.032, 0.9);
      setTimeout(() => playTone(notes[2], 0.024, 0.8), 65);
    },
    onSculpt(stage, u, v) {
      if (!enabled) return;
      const now = performance.now();
      if (now - lastChime < 110) return;
      lastChime = now;
      const notes = SCALES[stage % 4];
      const idx = Math.min(3, Math.max(0, Math.floor((u * 0.5 + 0.5) * 4)));
      const pitch = notes[idx] * (0.94 + 0.14 * (v * 0.5 + 0.5));
      playTone(pitch, 0.022, 0.36);
    },
  };
}
