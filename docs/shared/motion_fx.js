// SPDX-License-Identifier: MIT
// BloodMagic Shared Motion Choreography, Surface FX & Kinetic Readout Runtime
// Pairs with libs/ui/bm_motion_choreo, bm_surface_fx, and bm_kinetic_readout.

export const SPRING_PRESETS = {
  snappy:   { stiffness: 320, damping: 28 },
  fluid:    { stiffness: 170, damping: 22 },
  tactile:  { stiffness: 420, damping: 30 },
  velvet:   { stiffness: 120, damping: 20 },
  magnetic: { stiffness: 260, damping: 24 }
};

export class SpringValue {
  constructor(initial = 0, preset = SPRING_PRESETS.snappy) {
    this.x = initial;
    this.target = initial;
    this.v = 0;
    this.k = preset.stiffness;
    this.c = preset.damping;
  }

  retarget(next, instant = false) {
    this.target = next;
    if (instant) {
      this.x = next;
      this.v = 0;
    }
  }

  impulse(dv) {
    this.v += dv;
  }

  step(dt) {
    const h = Math.min(0.05, Math.max(0.0005, dt));
    // Substepped semi-implicit integration for unconditional stability at 60-120Hz
    const sub = 4;
    const sh = h / sub;
    for (let i = 0; i < sub; i++) {
      const a = -this.k * (this.x - this.target) - this.c * this.v;
      this.v += a * sh;
      this.x += this.v * sh;
    }
    if (Math.abs(this.x - this.target) < 1e-4 && Math.abs(this.v) < 1e-4) {
      this.x = this.target;
      this.v = 0;
    }
    return this.x;
  }

  get settled() {
    return this.x === this.target && this.v === 0;
  }
}

export class KineticCounter {
  constructor(el, { format = (v) => v.toFixed(2), preset = SPRING_PRESETS.snappy, flashThreshold = 1e-4 } = {}) {
    this.el = el;
    this.format = format;
    this.spring = new SpringValue(0, preset);
    this.flashThreshold = flashThreshold;
    this.flash = 0;
    this.initialized = false;
  }

  set(value, instant = false) {
    if (!Number.isFinite(value)) return;
    if (!this.initialized || instant) {
      this.spring.retarget(value, true);
      this.initialized = true;
      this.render();
      return;
    }
    if (Math.abs(value - this.spring.target) > this.flashThreshold) {
      this.flash = 1.0;
    }
    this.spring.retarget(value, false);
  }

  step(dt) {
    this.spring.step(dt);
    this.flash = Math.max(0, this.flash - dt * 2.8);
    this.render();
  }

  render() {
    if (!this.el) return;
    this.el.textContent = this.format(this.spring.x);
    if (this.flash > 0.02) {
      this.el.style.textShadow = `0 0 ${Math.round(14 * this.flash)}px rgba(255, 190, 85, ${(0.75 * this.flash).toFixed(2)})`;
    } else if (this.el.style.textShadow) {
      this.el.style.textShadow = "";
    }
  }
}

export function bindCursorSheen(container = document.documentElement) {
  let tx = 0.5, ty = 0.35, cx = 0.5, cy = 0.35;
  window.addEventListener("pointermove", (e) => {
    tx = e.clientX / Math.max(1, window.innerWidth);
    ty = e.clientY / Math.max(1, window.innerHeight);
  }, { passive: true });
  return {
    step(dt) {
      const k = 1 - Math.exp(-10 * Math.min(0.05, dt));
      cx += (tx - cx) * k;
      cy += (ty - cy) * k;
      container.style.setProperty("--bm-light-x", `${(cx * 100).toFixed(1)}%`);
      container.style.setProperty("--bm-light-y", `${(cy * 100).toFixed(1)}%`);
      return { x: cx, y: cy };
    }
  };
}

export class StageTransition {
  constructor() {
    this.progress = 1.0;
    this.active = false;
  }

  trigger(reduced = false) {
    this.progress = reduced ? 1.0 : 0.0;
    this.active = !reduced;
  }

  step(dt) {
    if (!this.active) return 1.0;
    this.progress = Math.min(1.0, this.progress + dt * 3.4);
    if (this.progress >= 1.0) this.active = false;
    // Cubic ease-out
    const inv = 1.0 - this.progress;
    return 1.0 - inv * inv * inv;
  }

  get edgeGlow() {
    if (!this.active) return 0.0;
    return Math.sin(this.progress * Math.PI);
  }
}

export function formatSI(v, unit = "") {
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)}G${unit}`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M${unit}`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(2)}k${unit}`;
  if (a >= 1 || a === 0) return `${v.toFixed(2)}${unit}`;
  if (a >= 1e-3) return `${(v * 1e3).toFixed(2)}m${unit}`;
  return `${(v * 1e6).toFixed(1)}u${unit}`;
}
