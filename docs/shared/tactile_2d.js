// SPDX-License-Identifier: MIT
// BloodMagic Shared Tactile 2D/2.5D Precision Instrument Runtime
// Pairs with libs/ui/bm_tactile_deck, bm_phosphor_scope, and bm_flow_canvas.
// Built for natively 2D precision studios (audio, SDR, compilers, vision, DB) — zero forced 3D.

import { SpringValue, SPRING_PRESETS } from "./motion_fx.js";

export const SURFACE_PALETTES = {
  anodizedObsidian: {
    bg: "#090b10", panel: "#10141d", well: "#07090d",
    hairline: "rgba(255,255,255,0.09)", rim: "rgba(255,255,255,0.16)",
    ink: "#eef2f8", muted: "#8c97ab",
    accent: "#ff5e1a", gold: "#ffbe55", cyan: "#4de2ff", emerald: "#44e5a0", fault: "#ff4666"
  },
  phosphorSlate: {
    bg: "#070c10", panel: "#0d151c", well: "#05090c",
    hairline: "rgba(110,220,255,0.11)", rim: "rgba(110,220,255,0.22)",
    ink: "#e6f5fa", muted: "#7c99ab",
    accent: "#4de2ff", gold: "#ffbe55", cyan: "#4de2ff", emerald: "#44e5a0", fault: "#ff5a72"
  },
  warmDrafting: {
    bg: "#131210", panel: "#1b1916", well: "#0e0d0b",
    hairline: "rgba(255,235,205,0.10)", rim: "rgba(255,210,150,0.20)",
    ink: "#f6efe4", muted: "#a79c8c",
    accent: "#ff6b2b", gold: "#ffc86b", cyan: "#6bd8ee", emerald: "#5cd69a", fault: "#ff5268"
  }
};

export function paintAnodizedSurface(ctx, w, h, pal = SURFACE_PALETTES.anodizedObsidian, lightX = 0.5, lightY = 0.3) {
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, w, h);
  const gx = w * lightX, gy = h * lightY;
  const grad = ctx.createRadialGradient(gx, gy, 12, gx, gy, Math.max(w, h) * 0.78);
  grad.addColorStop(0, "rgba(255, 255, 255, 0.045)");
  grad.addColorStop(0.45, "rgba(77, 226, 255, 0.018)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0.32)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

export function drawGlassWell(ctx, x, y, w, h, r = 12, pal = SURFACE_PALETTES.anodizedObsidian, glowColor = null) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = pal.well;
  ctx.fill();
  ctx.strokeStyle = pal.hairline;
  ctx.lineWidth = 1;
  ctx.stroke();
  // Top specular rim highlight
  const rimGrad = ctx.createLinearGradient(x, y, x + w, y);
  rimGrad.addColorStop(0, "rgba(255,255,255,0.02)");
  rimGrad.addColorStop(0.5, glowColor || pal.rim);
  rimGrad.addColorStop(1, "rgba(255,255,255,0.02)");
  ctx.beginPath();
  ctx.moveTo(x + r, y + 0.5);
  ctx.lineTo(x + w - r, y + 0.5);
  ctx.strokeStyle = rimGrad;
  ctx.stroke();
  ctx.restore();
}

export function drawPrecisionGraticule(ctx, x, y, w, h, cols = 10, rows = 6) {
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
  ctx.lineWidth = 1;
  for (let i = 1; i < cols; i++) {
    const px = Math.round(x + (w * i) / cols) + 0.5;
    ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y + h); ctx.stroke();
  }
  for (let j = 1; j < rows; j++) {
    const py = Math.round(y + (h * j) / rows) + 0.5;
    ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x + w, py); ctx.stroke();
  }
  // Center cross ticks
  ctx.strokeStyle = "rgba(255, 255, 255, 0.10)";
  const cx = x + w * 0.5, cy = y + h * 0.5;
  ctx.beginPath();
  ctx.moveTo(x, cy); ctx.lineTo(x + w, cy);
  ctx.moveTo(cx, y); ctx.lineTo(cx, y + h);
  ctx.stroke();
  ctx.restore();
}

// Physically modeled beam-velocity phosphor trace (slower slope -> hotter luminous core)
export function drawPhosphorTrace(ctx, points, {
  color = "#4de2ff",
  coreColor = "#ffffff",
  width = 1.9,
  bloom = 14,
  fillBottomY = null
} = {}) {
  if (!points || points.length < 2) return;
  ctx.save();
  if (fillBottomY != null) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], fillBottomY);
    for (const [px, py] of points) ctx.lineTo(px, py);
    ctx.lineTo(points[points.length - 1][0], fillBottomY);
    ctx.closePath();
    const fg = ctx.createLinearGradient(0, fillBottomY - 220, 0, fillBottomY);
    fg.addColorStop(0, hexAlpha(color, 0.22));
    fg.addColorStop(1, hexAlpha(color, 0.0));
    ctx.fillStyle = fg;
    ctx.fill();
  }
  // Outer soft phosphor bloom pass
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = color;
  ctx.shadowBlur = bloom;
  ctx.strokeStyle = hexAlpha(color, 0.78);
  ctx.lineWidth = width + 1.4;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.stroke();

  // Inner hot filament core pass modulated by local beam velocity
  ctx.shadowBlur = bloom * 0.35;
  ctx.lineWidth = Math.max(1.0, width * 0.62);
  for (let i = 1; i < points.length; i++) {
    const dx = points[i][0] - points[i - 1][0];
    const dy = points[i][1] - points[i - 1][1];
    const vel = Math.hypot(dx, dy);
    const heat = Math.max(0.35, Math.min(1.0, 1.0 / (0.65 + vel * 0.06)));
    ctx.strokeStyle = hexAlpha(coreColor, 0.45 + 0.55 * heat);
    ctx.beginPath();
    ctx.moveTo(points[i - 1][0], points[i - 1][1]);
    ctx.lineTo(points[i][0], points[i][1]);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawRotaryKnob(ctx, {
  x, y, radius = 24, value = 0.5, label = "", readout = "",
  bipolar = false, active = false, color = "#ff5e1a", pal = SURFACE_PALETTES.anodizedObsidian
}) {
  const startA = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  const valA = startA + Math.max(0, Math.min(1, value)) * sweep;
  const midA = startA + sweep * 0.5;

  ctx.save();
  // Recessed track ring
  ctx.beginPath();
  ctx.arc(x, y, radius + 5, startA, startA + sweep);
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.stroke();

  // Luminous value arc
  ctx.beginPath();
  if (bipolar) {
    ctx.arc(x, y, radius + 5, Math.min(midA, valA), Math.max(midA, valA));
  } else {
    ctx.arc(x, y, radius + 5, startA, valA);
  }
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = active ? 14 : 7;
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Machined anodized knob body
  const bg = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.35, 2, x, y, radius);
  bg.addColorStop(0, "#242b38");
  bg.addColorStop(1, "#0d1017");
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = active ? hexAlpha(color, 0.7) : pal.rim;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Indicator needle
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(valA) * (radius * 0.28), y + Math.sin(valA) * (radius * 0.28));
  ctx.lineTo(x + Math.cos(valA) * (radius * 0.82), y + Math.sin(valA) * (radius * 0.82));
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Label + numeric readout
  ctx.textAlign = "center";
  ctx.font = '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = pal.muted;
  if (label) ctx.fillText(label, x, y + radius + 19);
  if (readout) {
    ctx.fillStyle = active ? "#ffffff" : pal.ink;
    ctx.fillText(readout, x, y + radius + 31);
  }
  ctx.restore();
}

export class MagneticCrosshair2D {
  constructor() {
    this.x = new SpringValue(0, SPRING_PRESETS.magnetic);
    this.y = new SpringValue(0, SPRING_PRESETS.magnetic);
    this.visible = false;
    this.snapped = false;
    this.label = "";
  }

  update(px, py, candidates, snapRadius = 26, dt = 0.016) {
    let best = null, bestD = snapRadius;
    if (candidates) {
      for (const c of candidates) {
        const d = Math.hypot(c.x - px, c.y - py);
        if (d < bestD) { bestD = d; best = c; }
      }
    }
    this.snapped = !!best;
    this.x.retarget(best ? best.x : px);
    this.y.retarget(best ? best.y : py);
    this.label = best ? (best.label || "") : "";
    this.x.step(dt);
    this.y.step(dt);
  }

  draw(ctx, bounds, color = "#ffbe55") {
    if (!this.visible) return;
    const cx = this.x.x, cy = this.y.x;
    if (cx < bounds.x || cx > bounds.x + bounds.w || cy < bounds.y || cy > bounds.y + bounds.h) return;
    ctx.save();
    ctx.strokeStyle = hexAlpha(color, this.snapped ? 0.55 : 0.28);
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, bounds.y); ctx.lineTo(cx, bounds.y + bounds.h);
    ctx.moveTo(bounds.x, cy); ctx.lineTo(bounds.x + bounds.w, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(cx, cy, this.snapped ? 6.5 : 4, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = this.snapped ? 12 : 4;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.shadowBlur = 0;

    if (this.label) {
      ctx.font = '600 10px ui-monospace, "SF Mono", Menlo, monospace';
      const tw = ctx.measureText(this.label).width + 14;
      const bx = Math.min(bounds.x + bounds.w - tw - 6, cx + 12);
      const by = Math.max(bounds.y + 6, cy - 26);
      roundRectPath(ctx, bx, by, tw, 20, 6);
      ctx.fillStyle = "rgba(9, 12, 18, 0.86)";
      ctx.fill();
      ctx.strokeStyle = hexAlpha(color, 0.55);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(this.label, bx + 7, by + 13.5);
    }
    ctx.restore();
  }
}

export class CanvasCamera2D {
  constructor() {
    this.x = new SpringValue(0, SPRING_PRESETS.fluid);
    this.y = new SpringValue(0, SPRING_PRESETS.fluid);
    this.zoom = new SpringValue(1, SPRING_PRESETS.fluid);
  }

  pan(dx, dy) {
    this.x.retarget(this.x.target + dx / Math.max(0.25, this.zoom.target));
    this.y.retarget(this.y.target + dy / Math.max(0.25, this.zoom.target));
  }

  zoomAt(sx, sy, cx, cy, factor) {
    const nextZ = Math.max(0.45, Math.min(3.5, this.zoom.target * factor));
    const wx = (sx - cx) / this.zoom.target - this.x.target;
    const wy = (sy - cy) / this.zoom.target - this.y.target;
    this.zoom.retarget(nextZ);
    this.x.retarget((sx - cx) / nextZ - wx);
    this.y.retarget((sy - cy) / nextZ - wy);
  }

  reset() {
    this.x.retarget(0); this.y.retarget(0); this.zoom.retarget(1);
  }

  step(dt) {
    return { x: this.x.step(dt), y: this.y.step(dt), zoom: this.zoom.step(dt) };
  }
}

function roundRectPath(ctx, x, y, w, h, r) {
  const cr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + cr, y);
  ctx.arcTo(x + w, y, x + w, y + h, cr);
  ctx.arcTo(x + w, y + h, x, y + h, cr);
  ctx.arcTo(x, y + h, x, y, cr);
  ctx.arcTo(x, y, x + w, y, cr);
  ctx.closePath();
}

function hexAlpha(hex, a) {
  if (!hex || !hex.startsWith("#") || hex.length !== 7) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
}
