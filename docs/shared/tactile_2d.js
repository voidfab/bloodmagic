// SPDX-License-Identifier: MIT
// BloodMagic Shared Industrial 2D Precision Instrument Runtime
// Strictly aligned to bm_theme.theme_post_industrial() & docs/components.css:
// #050607 bed, #0e1012 face, #1b1e21 raised, #303539 rule, #f3f2eb ink, #ff713d signal, #9ccbdb info.

import { SpringValue, SPRING_PRESETS } from "./motion_fx.js";

const POST_INDUSTRIAL = {
  bg: "#050607", panel: "#0e1012", well: "#080a0c", raised: "#1b1e21",
  hairline: "#303539", rim: "#687175",
  ink: "#f3f2eb", secondary: "#c5cbcb", muted: "#9da7aa",
  accent: "#ff713d", gold: "#f6cb73", cyan: "#9ccbdb", emerald: "#9bd8b2", fault: "#ff8176"
};

export const SURFACE_PALETTES = {
  postIndustrial: POST_INDUSTRIAL,
  anodizedObsidian: POST_INDUSTRIAL,
  phosphorSlate: POST_INDUSTRIAL,
  warmDrafting: POST_INDUSTRIAL
};

export function paintAnodizedSurface(ctx, w, h, pal = POST_INDUSTRIAL) {
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, w, h);
}

export function drawGlassWell(ctx, x, y, w, h, _r = 0, pal = POST_INDUSTRIAL, accentRule = null) {
  ctx.save();
  const rx = Math.round(x) + 0.5;
  const ry = Math.round(y) + 0.5;
  const rw = Math.max(1, Math.round(w) - 1);
  const rh = Math.max(1, Math.round(h) - 1);
  ctx.fillStyle = pal.panel;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = pal.hairline;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx, ry, rw, rh);
  if (accentRule) {
    ctx.fillStyle = accentRule;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), 2);
  }
  ctx.restore();
}

export function drawPrecisionGraticule(ctx, x, y, w, h, cols = 10, rows = 6) {
  ctx.save();
  ctx.strokeStyle = "#1b1e21";
  ctx.lineWidth = 1;
  for (let i = 1; i < cols; i++) {
    const px = Math.round(x + (w * i) / cols) + 0.5;
    ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y + h); ctx.stroke();
  }
  for (let j = 1; j < rows; j++) {
    const py = Math.round(y + (h * j) / rows) + 0.5;
    ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x + w, py); ctx.stroke();
  }
  ctx.strokeStyle = "#303539";
  const cx = Math.round(x + w * 0.5) + 0.5;
  const cy = Math.round(y + h * 0.5) + 0.5;
  ctx.beginPath();
  ctx.moveTo(x, cy); ctx.lineTo(x + w, cy);
  ctx.moveTo(cx, y); ctx.lineTo(cx, y + h);
  ctx.stroke();
  ctx.restore();
}

// High-precision calibrated industrial trace (crisp hairline clarity, zero neon bloom)
export function drawPhosphorTrace(ctx, points, {
  color = "#ff713d",
  width = 1.6,
  fillBottomY = null
} = {}) {
  if (!points || points.length < 2) return;
  const ink = mapIndustrialInk(color);
  ctx.save();
  if (fillBottomY != null) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], fillBottomY);
    for (const [px, py] of points) ctx.lineTo(px, py);
    ctx.lineTo(points[points.length - 1][0], fillBottomY);
    ctx.closePath();
    const fg = ctx.createLinearGradient(0, fillBottomY - 220, 0, fillBottomY);
    fg.addColorStop(0, hexAlpha(ink, 0.14));
    fg.addColorStop(1, hexAlpha(ink, 0.0));
    ctx.fillStyle = fg;
    ctx.fill();
  }
  ctx.lineJoin = "miter";
  ctx.miterLimit = 2.5;
  ctx.lineCap = "butt";
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.2, width);
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.stroke();
  ctx.restore();
}

export function drawRotaryKnob(ctx, {
  x, y, radius = 24, value = 0.5, label = "", readout = "",
  bipolar = false, active = false, color = "#ff713d", pal = POST_INDUSTRIAL
}) {
  const startA = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  const valA = startA + Math.max(0, Math.min(1, value)) * sweep;
  const midA = startA + sweep * 0.5;
  const ink = mapIndustrialInk(color);

  ctx.save();
  // Calibrated tick ring (industrial dial style)
  for (let i = 0; i <= 12; i++) {
    const a = startA + (i / 12) * sweep;
    const major = i % 3 === 0;
    const r0 = radius + 3;
    const r1 = radius + (major ? 8 : 6);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
    ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
    ctx.strokeStyle = major ? pal.rim : pal.hairline;
    ctx.lineWidth = major ? 1.2 : 1;
    ctx.stroke();
  }

  // Track arc
  ctx.beginPath();
  ctx.arc(x, y, radius + 4, startA, startA + sweep);
  ctx.strokeStyle = pal.hairline;
  ctx.lineWidth = 2;
  ctx.lineCap = "butt";
  ctx.stroke();

  // Active measured arc (crisp, zero neon halo)
  ctx.beginPath();
  if (bipolar) {
    ctx.arc(x, y, radius + 4, Math.min(midA, valA), Math.max(midA, valA));
  } else {
    ctx.arc(x, y, radius + 4, startA, valA);
  }
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Matte graphite dial cap
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = active ? pal.raised : pal.panel;
  ctx.fill();
  ctx.strokeStyle = active ? pal.ink : pal.rim;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Sharp indicator needle
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(valA) * (radius * 0.22), y + Math.sin(valA) * (radius * 0.22));
  ctx.lineTo(x + Math.cos(valA) * (radius * 0.86), y + Math.sin(valA) * (radius * 0.86));
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Label + numeric readout
  ctx.textAlign = "center";
  ctx.font = '400 9.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = pal.muted;
  if (label) ctx.fillText(label, x, y + radius + 19);
  if (readout) {
    ctx.fillStyle = active ? pal.signal || pal.accent : pal.ink;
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

  draw(ctx, bounds, color = "#ff713d") {
    if (!this.visible) return;
    const cx = Math.round(this.x.x) + 0.5;
    const cy = Math.round(this.y.x) + 0.5;
    if (cx < bounds.x || cx > bounds.x + bounds.w || cy < bounds.y || cy > bounds.y + bounds.h) return;
    const ink = mapIndustrialInk(color);
    ctx.save();
    ctx.strokeStyle = hexAlpha(ink, this.snapped ? 0.72 : 0.36);
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, bounds.y); ctx.lineTo(cx, bounds.y + bounds.h);
    ctx.moveTo(bounds.x, cy); ctx.lineTo(bounds.x + bounds.w, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Crisp square reticle
    const s = this.snapped ? 5 : 3;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(cx - s, cy - s, s * 2, s * 2);

    if (this.label) {
      ctx.font = '400 10px "JetBrains Mono", ui-monospace, monospace';
      const tw = ctx.measureText(this.label).width + 12;
      const bx = Math.round(Math.min(bounds.x + bounds.w - tw - 6, cx + 10)) + 0.5;
      const by = Math.round(Math.max(bounds.y + 6, cy - 24)) + 0.5;
      ctx.fillStyle = POST_INDUSTRIAL.panel;
      ctx.fillRect(bx, by, tw, 19);
      ctx.strokeStyle = POST_INDUSTRIAL.rim;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, tw, 19);
      ctx.fillStyle = POST_INDUSTRIAL.ink;
      ctx.fillText(this.label, bx + 6, by + 13);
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

function mapIndustrialInk(c) {
  if (!c || typeof c !== "string") return POST_INDUSTRIAL.accent;
  const lc = c.toLowerCase();
  if (lc === "#4de2ff" || lc === "#38bdf8" || lc === "#6bd8ee") return POST_INDUSTRIAL.cyan;
  if (lc === "#44e5a0" || lc === "#5cd69a" || lc === "#2ee6a6") return POST_INDUSTRIAL.emerald;
  if (lc === "#ff5e1a" || lc === "#ff6b2b") return POST_INDUSTRIAL.accent;
  if (lc === "#ffbe55" || lc === "#ffc86b") return POST_INDUSTRIAL.gold;
  if (lc === "#ff4666" || lc === "#ff5a72" || lc === "#ff5268") return POST_INDUSTRIAL.fault;
  return c;
}

function hexAlpha(hex, a) {
  if (!hex || !hex.startsWith("#") || hex.length !== 7) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
}
