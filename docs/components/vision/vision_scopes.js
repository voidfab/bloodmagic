// SPDX-License-Identifier: MIT
// PostIndustrial Computer Vision & Optical Scopes (0px square plates, flat crisp optics)

import { computeScopes, evalToneOperator, gradeRgbaFrame } from "./vision_io.js";
import "../agent-bridge.js";

export const PAL = {
  bed: "#050607",
  stage: "#030507",
  face: "#0e1012",
  raised: "#1b1e21",
  rule: "#303539",
  edge: "#687175",
  ink: "#f3f2eb",
  secondary: "#c5cbcb",
  muted: "#9da7aa",
  signal: "#ff713d",
  focus: "#ffaa72",
  info: "#9ccbdb",
  ok: "#9bd8b2",
  warn: "#f6cb73",
  fault: "#ff8176",
};

// Calibrated phosphor RGB channels exclusively for the RGB Parade & Broadcast Vectorscope
const PHOSPHOR = {
  r: [255, 85, 72],
  g: [88, 214, 141],
  b: [78, 168, 222],
  rHex: "#ff5548",
  gHex: "#58d68d",
  bHex: "#4ea8de",
};

const FONT_MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
const FONT_COND = '"IBM Plex Sans Condensed", "Inter", system-ui, sans-serif';

const TM_NAMES = ["Reinhard", "ReinhardExt", "ACES", "AgX", "Hable"];
const TM_SHORT = ["REIN", "REIN-X", "ACES", "AgX", "HABLE"];
const MORPH_NAMES = ["ERODE", "DILATE", "OPEN", "CLOSE", "GRAD"];
const SWATCH_NAMES = ["RED", "GRN", "BLU", "YEL", "CYN", "MAG", "SKN", "WHT"];
const DEFAULT_SWATCH_RGB = [
  [0.72, 0.22, 0.20],
  [0.25, 0.62, 0.34],
  [0.20, 0.36, 0.72],
  [0.86, 0.74, 0.22],
  [0.22, 0.68, 0.74],
  [0.68, 0.28, 0.62],
  [0.76, 0.56, 0.44],
  [0.92, 0.92, 0.90],
];

// Field-Signals obsidian -> steel-ice -> warm-amber -> signal-orange LUT for 2D phase correlation
const PHASE_STOPS = [
  [0.00, 3, 5, 7],
  [0.22, 14, 30, 44],
  [0.44, 35, 92, 124],
  [0.64, 156, 203, 219],
  [0.82, 246, 203, 115],
  [0.94, 255, 113, 61],
  [1.00, 243, 242, 235],
];
const PHASE_LUT = new Uint8Array(256 * 4);
for (let i = 0; i < 256; i++) {
  const t = i / 255;
  let s0 = PHASE_STOPS[0];
  let s1 = PHASE_STOPS[PHASE_STOPS.length - 1];
  for (let k = 0; k < PHASE_STOPS.length - 1; k++) {
    if (t >= PHASE_STOPS[k][0] && t <= PHASE_STOPS[k + 1][0]) {
      s0 = PHASE_STOPS[k];
      s1 = PHASE_STOPS[k + 1];
      break;
    }
  }
  const u = s1[0] > s0[0] ? (t - s0[0]) / (s1[0] - s0[0]) : 0;
  const o = i * 4;
  PHASE_LUT[o] = Math.round(s0[1] + (s1[1] - s0[1]) * u);
  PHASE_LUT[o + 1] = Math.round(s0[2] + (s1[2] - s0[2]) * u);
  PHASE_LUT[o + 2] = Math.round(s0[3] + (s1[3] - s0[3]) * u);
  PHASE_LUT[o + 3] = 255;
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const px = (v) => Math.round(v) + 0.5;

// Per-context reusable offscreen buffers (zero per-frame canvas allocations)
const CANVAS_CACHE = new WeakMap();
function getCache(ctx) {
  let c = CANVAS_CACHE.get(ctx);
  if (!c) {
    c = {};
    CANVAS_CACHE.set(ctx, c);
  }
  return c;
}

function getScratchCanvas(cache, key, w, h) {
  if (typeof document === "undefined" || typeof document.createElement !== "function") return null;
  let entry = cache[key];
  if (!entry) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const c2d = canvas.getContext("2d");
    const img = c2d && typeof c2d.createImageData === "function" ? c2d.createImageData(w, h) : null;
    entry = { canvas, ctx: c2d, img, w, h };
    cache[key] = entry;
  } else if (entry.w !== w || entry.h !== h) {
    entry.canvas.width = w;
    entry.canvas.height = h;
    entry.w = w;
    entry.h = h;
    entry.img = entry.ctx && typeof entry.ctx.createImageData === "function" ? entry.ctx.createImageData(w, h) : null;
  }
  return entry;
}

function getPointer(state) {
  const p = state && (state.pointer || state.hover || state.ptr || state.mouse);
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  if (p.inside === false) return null;
  return p;
}

function inRect(p, r) {
  return Boolean(p && r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
}

function drawHeaderBar(ctx, w, title, badges = []) {
  const hh = 24;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(0, 0, w, hh);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, px(hh));
  ctx.lineTo(w, px(hh));
  ctx.stroke();

  ctx.fillStyle = PAL.signal;
  ctx.fillRect(0, 0, 3, hh);

  ctx.font = `600 11px ${FONT_COND}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, 10, hh * 0.5 + 0.5);

  let rx = w - 8;
  ctx.font = `500 9.5px ${FONT_MONO}`;
  const minLeft = Math.min(w * 0.46, w < 540 ? 155 : 270);
  for (let i = badges.length - 1; i >= 0; i--) {
    const b = badges[i];
    if (!b || !b.text) continue;
    const tw = Math.ceil(ctx.measureText(b.text).width);
    const bw = tw + 10;
    if (rx - bw < minLeft) break;
    const bx = rx - bw;
    ctx.fillStyle = b.bg || PAL.bed;
    ctx.fillRect(bx, 4, bw, hh - 8);
    ctx.strokeStyle = b.border || PAL.rule;
    ctx.strokeRect(px(bx), 4.5, bw - 1, hh - 9);
    ctx.fillStyle = b.color || PAL.secondary;
    ctx.textAlign = "center";
    ctx.fillText(b.text, bx + bw * 0.5, hh * 0.5 + 0.5);
    rx = bx - 5;
  }
  return hh;
}

function drawPlate(ctx, x, y, w, h, title, rightText, rightColor = PAL.muted) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.max(12, Math.round(w));
  const rh = Math.max(12, Math.round(h));
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

  const th = title || rightText ? 19 : 0;
  if (th) {
    ctx.fillStyle = PAL.face;
    ctx.fillRect(rx + 1, ry + 1, rw - 2, th);
    ctx.strokeStyle = PAL.rule;
    ctx.beginPath();
    ctx.moveTo(rx + 1, ry + th + 0.5);
    ctx.lineTo(rx + rw - 1, ry + th + 0.5);
    ctx.stroke();

    ctx.textBaseline = "middle";
    if (title) {
      ctx.font = `600 9.5px ${FONT_COND}`;
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "left";
      ctx.fillText(title, rx + 7, ry + th * 0.5 + 1);
    }
    if (rightText && rw >= 165) {
      ctx.font = `500 9px ${FONT_MONO}`;
      ctx.fillStyle = rightColor;
      ctx.textAlign = "right";
      ctx.fillText(rightText, rx + rw - 7, ry + th * 0.5 + 1);
    }
  }
  return { x: rx, y: ry, w: rw, h: rh, innerY: ry + th + 1, innerH: Math.max(8, rh - th - 2) };
}

function drawTag(ctx, x, y, text, color = PAL.ink, bg = PAL.bed, border = PAL.rule, align = "left") {
  ctx.font = `500 9px ${FONT_MONO}`;
  const tw = Math.ceil(ctx.measureText(text).width);
  const bw = tw + 8;
  const bh = 15;
  const bx = align === "right" ? x - bw : align === "center" ? x - bw * 0.5 : x;
  const rx = Math.round(bx);
  const ry = Math.round(y);
  ctx.fillStyle = bg;
  ctx.fillRect(rx, ry, bw, bh);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, bw - 1, bh - 1);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, rx + bw * 0.5, ry + bh * 0.5 + 0.5);
  return { x: rx, y: ry, w: bw, h: bh };
}

function drawCornerTicks(ctx, r, color = PAL.edge, len = 6) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(r.x + 1, r.y + 1 + len); ctx.lineTo(r.x + 1, r.y + 1); ctx.lineTo(r.x + 1 + len, r.y + 1);
  ctx.moveTo(r.x + r.w - 1 - len, r.y + 1); ctx.lineTo(r.x + r.w - 1, r.y + 1); ctx.lineTo(r.x + r.w - 1, r.y + 1 + len);
  ctx.moveTo(r.x + 1, r.y + r.h - 1 - len); ctx.lineTo(r.x + 1, r.y + r.h - 1); ctx.lineTo(r.x + 1 + len, r.y + r.h - 1);
  ctx.moveTo(r.x + r.w - 1 - len, r.y + r.h - 1); ctx.lineTo(r.x + r.w - 1, r.y + r.h - 1); ctx.lineTo(r.x + r.w - 1, r.y + r.h - 1 - len);
  ctx.stroke();
}

function drawWipeDivider(ctx, rect, wipeXPx, leftLabel, rightLabel) {
  const x = Math.round(wipeXPx);
  ctx.save();
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 0.5, rect.y);
  ctx.lineTo(x + 0.5, rect.y + rect.h);
  ctx.stroke();

  const gy = Math.round(rect.y + rect.h * 0.5 - 14);
  ctx.fillStyle = PAL.face;
  ctx.fillRect(x - 5, gy, 11, 28);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 4.5, gy + 0.5, 10, 27);
  ctx.strokeStyle = PAL.focus;
  for (let i = 0; i < 3; i++) {
    const ty = gy + 9 + i * 5 + 0.5;
    ctx.beginPath();
    ctx.moveTo(x - 2, ty);
    ctx.lineTo(x + 3, ty);
    ctx.stroke();
  }

  if (x - rect.x > 66 && leftLabel) {
    drawTag(ctx, x - 6, rect.y + 5, leftLabel, PAL.secondary, PAL.bed, PAL.rule, "right");
  }
  if (rect.x + rect.w - x > 70 && rightLabel) {
    drawTag(ctx, x + 7, rect.y + 5, rightLabel, PAL.signal, PAL.bed, PAL.signal, "left");
  }
  ctx.restore();
}

function fitRect(bx, by, bw, bh, aspect) {
  let w = bw;
  let h = w / aspect;
  if (h > bh) {
    h = bh;
    w = h * aspect;
  }
  return {
    x: Math.round(bx + (bw - w) * 0.5),
    y: Math.round(by + (bh - h) * 0.5),
    w: Math.max(16, Math.round(w)),
    h: Math.max(16, Math.round(h)),
  };
}

function makeSyntheticPlate(w = 48, h = 32, variant = 0) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const v = y / (h - 1);
      let r, g, b;
      if (variant === 3) {
        // Synthetic HDR color bars + smooth gradient
        const band = Math.floor(u * 6);
        const lum = 0.25 + 0.72 * (1 - v);
        const cols = [
          [0.95, 0.24, 0.20],
          [0.92, 0.78, 0.20],
          [0.24, 0.82, 0.42],
          [0.20, 0.72, 0.82],
          [0.26, 0.42, 0.92],
          [0.86, 0.30, 0.76],
        ][clamp(band, 0, 5)];
        r = cols[0] * lum * 255;
        g = cols[1] * lum * 255;
        b = cols[2] * lum * 255;
      } else {
        const chk = ((x >> 2) ^ (y >> 2)) & 1;
        const ring = Math.sin(Math.hypot(u - 0.5, v - 0.5) * 24) * 0.5 + 0.5;
        const val = clamp(Math.round((chk ? 190 : 38) * 0.6 + ring * 110), 12, 240);
        r = val; g = val; b = Math.min(255, val + 6);
      }
      const o = (y * w + x) * 4;
      rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = 255;
    }
  }
  return { rgba, width: w, height: h };
}

function resolveRgba(rgba, width, height, fallbackVariant = 0) {
  if (rgba && rgba.length >= 4) {
    let w = width | 0;
    let h = height | 0;
    const pxCount = rgba.length >> 2;
    if (w <= 0 || h <= 0 || w * h > pxCount) {
      if (pxCount === 48 * 32) { w = 48; h = 32; }
      else if (pxCount === 256 * 170) { w = 256; h = 170; }
      else {
        w = Math.max(1, Math.round(Math.sqrt(pxCount * 1.5)));
        h = Math.max(1, Math.floor(pxCount / w));
      }
    }
    return { rgba, width: w, height: h };
  }
  return makeSyntheticPlate(48, 32, fallbackVariant);
}

function blitRgba(ctx, cache, key, rgba, srcW, srcH, dstRect, smooth = false) {
  const entry = getScratchCanvas(cache, key, srcW, srcH);
  if (entry && entry.ctx && entry.img && typeof ctx.drawImage === "function") {
    const data = entry.img.data;
    const len = Math.min(data.length, rgba.length);
    data.set(rgba.subarray ? rgba.subarray(0, len) : rgba.slice(0, len));
    entry.ctx.putImageData(entry.img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = smooth;
    ctx.drawImage(entry.canvas, dstRect.x, dstRect.y, dstRect.w, dstRect.h);
    ctx.restore();
    return;
  }
  // Headless / mock-context fallback: crisp sampled block grid
  const stepX = Math.max(1, Math.ceil(srcW / 32));
  const stepY = Math.max(1, Math.ceil(srcH / 24));
  const cw = (dstRect.w / srcW) * stepX;
  const ch = (dstRect.h / srcH) * stepY;
  for (let y = 0; y < srcH; y += stepY) {
    for (let x = 0; x < srcW; x += stepX) {
      const o = (y * srcW + x) * 4;
      ctx.fillStyle = `rgb(${rgba[o]},${rgba[o + 1]},${rgba[o + 2]})`;
      ctx.fillRect(dstRect.x + (x / srcW) * dstRect.w, dstRect.y + (y / srcH) * dstRect.h, Math.ceil(cw), Math.ceil(ch));
    }
  }
}

// Square Optical Pixel Loupe (0px square frame, flat optics, 4x-8x magnification)
function drawSquareLoupe(ctx, plateRect, ptr, srcRgba, dstRgba, imgW, imgH, wipeXPx, opts = {}) {
  if (!inRect(ptr, plateRect)) return;
  const zoom = clamp(Number.isFinite(opts.zoom) ? opts.zoom : 6, 4, 8);
  const uImg = clamp((ptr.x - plateRect.x) / plateRect.w, 0, 0.9999) * imgW;
  const vImg = clamp((ptr.y - plateRect.y) / plateRect.h, 0, 0.9999) * imgH;
  const pxX = clamp(Math.floor(uImg), 0, imgW - 1);
  const pxY = clamp(Math.floor(vImg), 0, imgH - 1);

  const boxSize = plateRect.w < 340 ? 84 : 112;
  const footH = 20;
  const totalH = boxSize + footH;

  // Position smartly offset from pointer so the inspected pixel remains unobstructed
  let lx = ptr.x + 16;
  let ly = ptr.y - totalH - 12;
  if (lx + boxSize > plateRect.x + plateRect.w - 4) lx = ptr.x - boxSize - 16;
  if (lx < plateRect.x + 4) lx = plateRect.x + 4;
  if (ly < plateRect.y + 4) ly = ptr.y + 16;
  if (ly + totalH > plateRect.y + plateRect.h - 4) ly = plateRect.y + plateRect.h - totalH - 4;
  lx = Math.round(lx);
  ly = Math.round(ly);

  const useRight = wipeXPx !== null && ptr.x >= wipeXPx && dstRgba;
  const sampleBuf = useRight ? dstRgba : srcRgba;

  // Target crosshair on the plate itself
  ctx.save();
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px(ptr.x - 7), px(ptr.y)); ctx.lineTo(px(ptr.x - 2), px(ptr.y));
  ctx.moveTo(px(ptr.x + 2), px(ptr.y)); ctx.lineTo(px(ptr.x + 7), px(ptr.y));
  ctx.moveTo(px(ptr.x), px(ptr.y - 7)); ctx.lineTo(px(ptr.x), px(ptr.y - 2));
  ctx.moveTo(px(ptr.x), px(ptr.y + 2)); ctx.lineTo(px(ptr.x), px(ptr.y + 7));
  ctx.stroke();

  // Crisp square housing
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(lx, ly, boxSize, totalH);

  // Magnified pixel matrix clipped to square optical window
  ctx.save();
  ctx.beginPath();
  ctx.rect(lx + 1, ly + 1, boxSize - 2, boxSize - 2);
  ctx.clip();

  const cellPx = Math.max(6, Math.round(zoom * (imgW <= 64 ? 2.4 : 1.45)));
  const halfX = Math.ceil(boxSize * 0.5 / cellPx) + 1;
  const halfY = Math.ceil(boxSize * 0.5 / cellPx) + 1;
  const cx = lx + boxSize * 0.5;
  const cy = ly + boxSize * 0.5;
  const splitImgX = wipeXPx !== null ? ((wipeXPx - plateRect.x) / plateRect.w) * imgW : -1;

  for (let dy = -halfY; dy <= halfY; dy++) {
    const sy = pxY + dy;
    if (sy < 0 || sy >= imgH) continue;
    for (let dx = -halfX; dx <= halfX; dx++) {
      const sx = pxX + dx;
      if (sx < 0 || sx >= imgW) continue;
      const buf = (wipeXPx !== null && sx >= splitImgX && dstRgba) ? dstRgba : srcRgba;
      const o = (sy * imgW + sx) * 4;
      const rx = cx + (sx - uImg) * cellPx;
      const ry = cy + (sy - vImg) * cellPx;
      ctx.fillStyle = `rgb(${buf[o]},${buf[o + 1]},${buf[o + 2]})`;
      ctx.fillRect(rx, ry, cellPx + 0.5, cellPx + 0.5);
      if (cellPx >= 7) {
        ctx.strokeStyle = "rgba(3,5,7,0.34)";
        ctx.lineWidth = 0.6;
        ctx.strokeRect(rx + 0.3, ry + 0.3, cellPx - 0.6, cellPx - 0.6);
      }
    }
  }

  // Wipe split hairline inside loupe if divider intersects view
  if (wipeXPx !== null && splitImgX >= pxX - halfX && splitImgX <= pxX + halfX) {
    const wx = cx + (splitImgX - uImg) * cellPx;
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px(wx), ly + 1);
    ctx.lineTo(px(wx), ly + boxSize - 1);
    ctx.stroke();
  }

  // Center sampled pixel highlight & reticle
  const boxX = cx + (pxX - uImg) * cellPx;
  const boxY = cy + (pxY - vImg) * cellPx;
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(Math.round(boxX) + 0.5, Math.round(boxY) + 0.5, Math.round(cellPx) - 1, Math.round(cellPx) - 1);

  ctx.strokeStyle = "rgba(243,242,235,0.45)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(lx + 2, px(cy)); ctx.lineTo(lx + 10, px(cy));
  ctx.moveTo(lx + boxSize - 10, px(cy)); ctx.lineTo(lx + boxSize - 2, px(cy));
  ctx.moveTo(px(cx), ly + 2); ctx.lineTo(px(cx), ly + 10);
  ctx.moveTo(px(cx), ly + boxSize - 10); ctx.lineTo(px(cx), ly + boxSize - 2);
  ctx.stroke();
  ctx.restore();

  // Outer machined border + zoom badge
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(lx + 0.5, ly + 0.5, boxSize - 1, totalH - 1);
  ctx.strokeStyle = PAL.signal;
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(lx, ly, 3, boxSize);

  // Integrated footer telemetry bar
  const fy = ly + boxSize;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(lx + 1, fy, boxSize - 2, footH - 1);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(lx + 1, px(fy));
  ctx.lineTo(lx + boxSize - 1, px(fy));
  ctx.stroke();

  const so = (pxY * imgW + pxX) * 4;
  const r = sampleBuf[so];
  const g = sampleBuf[so + 1];
  const b = sampleBuf[so + 2];
  const luma = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const ire = Math.round((luma / 255) * 100);

  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.ink;
  const line = opts.rgbMode
    ? `${r}/${g}/${b}`
    : `(${pxX},${pxY}) Y${luma}`;
  ctx.fillText(line, lx + 5, fy + footH * 0.5 + 0.5);

  ctx.textAlign = "right";
  ctx.fillStyle = opts.rgbMode ? PAL.signal : PAL.info;
  ctx.fillText(opts.rgbMode ? `${ire}IRE` : `${zoom.toFixed(0)}×`, lx + boxSize - 5, fy + footH * 0.5 + 0.5);
  ctx.restore();
}

// ============================================================================
// 1. RGB PARADE (0–100 IRE, CRISP PHOSPHOR)
// ============================================================================
export function drawRgbParade(ctx, rect, scopeData) {
  const rx = Math.round(rect.x);
  const ry = Math.round(rect.y);
  const rw = Math.max(80, Math.round(rect.w));
  const rh = Math.max(60, Math.round(rect.h));

  let sd = scopeData;
  if (!sd || !sd.paradeR) {
    if (sd && sd.rgba) {
      const p = resolveRgba(sd.rgba, sd.width, sd.height, 3);
      sd = computeScopes(p.rgba, p.width, p.height);
    } else {
      const p = makeSyntheticPlate(48, 32, 3);
      sd = computeScopes(p.rgba, p.width, p.height);
    }
  }

  const cols = sd.cols || 96;
  const bins = sd.bins || Math.max(8, Math.floor(sd.paradeR.length / cols));
  const meanIre = sd.meanLuma <= 1.001 ? sd.meanLuma * 100 : sd.meanLuma;
  const clipPct = Number.isFinite(sd.clipPct) ? sd.clipPct : 0;

  const plate = drawPlate(
    ctx,
    rx,
    ry,
    rw,
    rh,
    rw < 280 ? "RGB PARADE" : "RGB PARADE · 0–100 IRE",
    `Y ${meanIre.toFixed(0)} IRE · CLIP ${clipPct.toFixed(1)}%`,
    clipPct > 2.5 ? PAL.fault : PAL.secondary
  );

  const axisL = rw < 240 ? 22 : 28;
  const padR = 8;
  const padT = 8;
  const footH = 17;
  const gx = plate.x + axisL;
  const gy = plate.innerY + padT;
  const gw = Math.max(48, plate.w - axisL - padR);
  const gh = Math.max(28, plate.innerH - padT - footH);

  const chGap = 4;
  const chW = Math.max(12, (gw - chGap * 2) / 3);
  const channels = [
    { key: "r", name: "R", grid: sd.paradeR, rgb: PHOSPHOR.r, hex: PHOSPHOR.rHex },
    { key: "g", name: "G", grid: sd.paradeG, rgb: PHOSPHOR.g, hex: PHOSPHOR.gHex },
    { key: "b", name: "B", grid: sd.paradeB, rgb: PHOSPHOR.b, hex: PHOSPHOR.bHex },
  ];

  // Calibrated normalization per column so dense & sparse images both show crisp phosphor traces
  const pMax = Math.max(1, sd.paradeMax || 1);
  const normDenom = Math.max(2.5, Math.min(pMax, pMax * 0.62));
  const cache = getCache(ctx);

  for (let ci = 0; ci < 3; ci++) {
    const ch = channels[ci];
    const cx0 = Math.round(gx + ci * (chW + chGap));
    const cw = Math.round(chW);

    ctx.fillStyle = PAL.stage;
    ctx.fillRect(cx0, gy, cw, gh);

    // Compute smooth per-column envelope (min, max, mean) + optical phosphor density cloud
    const colMin = new Float32Array(cols);
    const colMax = new Float32Array(cols);
    const colMean = new Float32Array(cols);
    const colHas = new Uint8Array(cols);
    let chSum = 0;
    let chCount = 0;

    for (let col = 0; col < cols; col++) {
      let lo = bins - 1;
      let hi = 0;
      let s = 0;
      let c = 0;
      for (let bin = 0; bin < bins; bin++) {
        const cnt = ch.grid[bin * cols + col];
        if (cnt > 0) {
          if (bin < lo) lo = bin;
          if (bin > hi) hi = bin;
          s += cnt * bin;
          c += cnt;
        }
      }
      if (c > 0) {
        colHas[col] = 1;
        colMin[col] = lo / (bins - 1);
        colMax[col] = hi / (bins - 1);
        colMean[col] = (s / c) / (bins - 1);
        chSum += s;
        chCount += c;
      }
    }

    const [cr, cg, cb] = ch.rgb;
    const colStep = cw / cols;

    // 1) Faint continuous vertical min-to-max waveform spread envelope per column
    ctx.fillStyle = `rgba(${cr},${cg},${cb},0.16)`;
    for (let col = 0; col < cols; col++) {
      if (!colHas[col]) continue;
      const yTop = gy + gh * (1 - colMax[col]);
      const yBot = gy + gh * (1 - colMin[col]);
      ctx.fillRect(cx0 + col * colStep, yTop, Math.max(1, colStep + 0.35), Math.max(1.5, yBot - yTop));
    }

    // 2) Smooth optical phosphor density cloud (vertically softened, bilinearly blended — never blocky!)
    const scratch = getScratchCanvas(cache, `parade_${ch.key}`, cols, bins);
    if (scratch && scratch.ctx && scratch.img && typeof ctx.drawImage === "function") {
      const data = scratch.img.data;
      for (let bin = 0; bin < bins; bin++) {
        const yRow = bins - 1 - bin;
        const dstRow = yRow * cols * 4;
        const bPrev = bin > 0 ? bin - 1 : bin;
        const bNext = bin + 1 < bins ? bin + 1 : bin;
        for (let col = 0; col < cols; col++) {
          const c0 = ch.grid[bin * cols + col];
          const cUp = ch.grid[bNext * cols + col];
          const cDn = ch.grid[bPrev * cols + col];
          // Soft optical vertical Gaussian kernel [0.22, 0.56, 0.22]
          const blurCnt = c0 * 0.62 + (cUp + cDn) * 0.24;
          const o = dstRow + (col << 2);
          if (blurCnt < 0.08) {
            data[o] = 0; data[o + 1] = 0; data[o + 2] = 0; data[o + 3] = 0;
          } else {
            const norm = clamp(blurCnt / normDenom, 0, 1);
            const gain = 0.28 + 0.72 * Math.pow(norm, 0.44);
            const hot = norm > 0.55 ? (norm - 0.55) * 1.45 : 0;
            const clipBoost = bin >= bins - 2 ? 0.28 : 0;
            data[o] = clamp(Math.round(cr * gain + (255 - cr) * (hot * 0.52 + clipBoost)), 0, 255);
            data[o + 1] = clamp(Math.round(cg * gain + (255 - cg) * (hot * 0.52 + clipBoost)), 0, 255);
            data[o + 2] = clamp(Math.round(cb * gain + (255 - cb) * (hot * 0.52 + clipBoost)), 0, 255);
            data[o + 3] = clamp(Math.round((0.28 + 0.72 * Math.pow(norm, 0.52)) * 255), 0, 255);
          }
        }
      }
      scratch.ctx.putImageData(scratch.img, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(scratch.canvas, cx0, gy, cw, gh);
      ctx.restore();
    }

    // 3) Luminous white-cored mean phosphor filament gliding across the channel
    const tracePts = [];
    for (let col = 0; col < cols; col++) {
      if (!colHas[col]) continue;
      // 3-tap horizontal smoothing for liquid optical filament feel
      const cL = col > 0 && colHas[col - 1] ? colMean[col - 1] : colMean[col];
      const cR = col + 1 < cols && colHas[col + 1] ? colMean[col + 1] : colMean[col];
      const sm = cL * 0.25 + colMean[col] * 0.5 + cR * 0.25;
      tracePts.push([cx0 + (col + 0.5) * colStep, gy + gh * (1 - sm)]);
    }
    if (tracePts.length >= 2) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx0 + 1, gy + 1, cw - 2, gh - 2);
      ctx.clip();
      const strokePath = () => {
        ctx.beginPath();
        ctx.moveTo(tracePts[0][0], tracePts[0][1]);
        for (let k = 1; k < tracePts.length; k++) ctx.lineTo(tracePts[k][0], tracePts[k][1]);
        ctx.stroke();
      };
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},0.28)`;
      ctx.lineWidth = 4.2;
      strokePath();
      ctx.strokeStyle = ch.hex;
      ctx.lineWidth = 1.65;
      strokePath();
      ctx.strokeStyle = "rgba(255,255,255,0.82)";
      ctx.lineWidth = 0.75;
      strokePath();
      ctx.restore();
    }

    // Channel frame border
    ctx.strokeStyle = PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx0 + 0.5, gy + 0.5, cw - 1, gh - 1);

    // Bottom square channel tag with mean IRE
    const meanChIre = chCount > 0 ? Math.round((chSum / chCount / (bins - 1)) * 100) : 0;
    const tagText = cw >= 58 ? `${ch.name} ${meanChIre}` : ch.name;
    const ty = gy + gh + 2;
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(cx0, ty, cw, 13);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(cx0 + 0.5, ty + 0.5, cw - 1, 12);
    ctx.fillStyle = ch.hex;
    ctx.fillRect(cx0 + 1, ty + 1, 3, 11);
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tagText, cx0 + cw * 0.5 + 1, ty + 7);
  }

  // IRE dashed graticules drawn cleanly over channels
  ctx.save();
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const ire of [0, 25, 50, 75, 100]) {
    const py = gy + gh - (ire / 100) * gh;
    ctx.strokeStyle = ire === 100 ? "rgba(255,129,118,0.48)" : ire === 0 ? "rgba(104,113,117,0.55)" : "rgba(157,167,170,0.22)";
    ctx.lineWidth = 1;
    if (ire > 0 && ire < 100) ctx.setLineDash([3, 3]);
    else ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(gx, px(py));
    ctx.lineTo(gx + gw, px(py));
    ctx.stroke();
    ctx.fillStyle = ire === 100 ? PAL.fault : PAL.muted;
    ctx.fillText(String(ire), gx - 4, py);
  }
  ctx.setLineDash([]);
  ctx.restore();
}

// ============================================================================
// 2. AUTHENTIC BROADCAST VECTORSCOPE (BT.709 75% TARGETS + SKIN-TONE I AXIS)
// ============================================================================
const VEC_TARGETS = [
  { id: "R",  cb: -0.1146, cr:  0.5000, col: "#ff5548" },
  { id: "Mg", cb:  0.3854, cr:  0.4542, col: "#d173c8" },
  { id: "B",  cb:  0.5000, cr: -0.0458, col: "#4ea8de" },
  { id: "Cy", cb:  0.1146, cr: -0.5000, col: "#9ccbdb" },
  { id: "G",  cb: -0.3854, cr: -0.4542, col: "#58d68d" },
  { id: "Yl", cb: -0.5000, cr:  0.0458, col: "#f6cb73" },
];

export function drawVectorscope(ctx, rect, scopeData) {
  const rx = Math.round(rect.x);
  const ry = Math.round(rect.y);
  const rw = Math.max(72, Math.round(rect.w));
  const rh = Math.max(72, Math.round(rect.h));

  let sd = scopeData;
  if (!sd || !sd.vecPoints) {
    if (sd && sd.rgba) {
      const p = resolveRgba(sd.rgba, sd.width, sd.height, 3);
      sd = computeScopes(p.rgba, p.width, p.height);
    } else {
      const p = makeSyntheticPlate(48, 32, 3);
      sd = computeScopes(p.rgba, p.width, p.height);
    }
  }

  const plate = drawPlate(
    ctx,
    rx,
    ry,
    rw,
    rh,
    rw < 185 ? "VECTORSCOPE" : "BROADCAST VECTORSCOPE · BT.709",
    rw >= 200 ? "75% TGT · I-LINE" : "75%",
    PAL.info
  );

  const cx = plate.x + plate.w * 0.5;
  const cy = plate.innerY + plate.innerH * 0.5;
  const rad = Math.max(24, Math.min(plate.w, plate.innerH) * 0.43);

  ctx.save();
  // Matte circular phosphor field
  ctx.fillStyle = PAL.stage;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.fill();

  // Concentric calibrated rings (25%, 50%, 75%, 100%)
  for (let i = 1; i <= 4; i++) {
    ctx.strokeStyle = i === 4 ? PAL.edge : i === 3 ? "rgba(104,113,117,0.48)" : "rgba(48,53,57,0.65)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, rad * (i * 0.25), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer degree ticks every 10° (major every 30°)
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let deg = 0; deg < 360; deg += 10) {
    const a = (deg * Math.PI) / 180;
    const r0 = deg % 30 === 0 ? rad - 5 : rad - 2.5;
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.stroke();

  // Cb / Cr orthogonal axes
  ctx.strokeStyle = "rgba(48,53,57,0.8)";
  ctx.beginPath();
  ctx.moveTo(cx - rad, px(cy)); ctx.lineTo(cx + rad, px(cy));
  ctx.moveTo(px(cx), cy - rad); ctx.lineTo(px(cx), cy + rad);
  ctx.stroke();

  // Skin-tone I axis (123° in standard Cb/Cr broadcast plane -> upper-left warm flesh quadrant)
  const iAng = (-123 * Math.PI) / 180;
  const qAng = iAng + Math.PI * 0.5;
  ctx.strokeStyle = "rgba(255,170,114,0.48)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(iAng) * rad, cy + Math.sin(iAng) * rad);
  ctx.stroke();

  ctx.strokeStyle = "rgba(157,167,170,0.22)";
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(qAng) * rad * 0.85, cy - Math.sin(qAng) * rad * 0.85);
  ctx.lineTo(cx + Math.cos(qAng) * rad * 0.85, cy + Math.sin(qAng) * rad * 0.85);
  ctx.stroke();
  ctx.setLineDash([]);

  // I-axis label
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.focus;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("I", cx + Math.cos(iAng) * (rad + 7), cy + Math.sin(iAng) * (rad + 7));

  // Crisp live chroma cloud rendered via additive density buffer
  const pts = sd.vecPoints;
  const stride = sd.vecStride || 5;
  if (pts && pts.length >= stride) {
    const bufSz = 128;
    const cache = getCache(ctx);
    const scratch = getScratchCanvas(cache, "vectorscope_cloud", bufSz, bufSz);
    const half = bufSz * 0.5;
    const scale = half * 0.94; // 0.5 normalized chroma -> 47% of buffer half -> 94% radius

    if (scratch && scratch.ctx && scratch.img && typeof ctx.drawImage === "function") {
      const data = scratch.img.data;
      data.fill(0);
      const count = Math.floor(pts.length / stride);
      for (let i = 0; i < count; i++) {
        const o = i * stride;
        const cb = clamp(pts[o], -0.55, 0.55);
        const cr = clamp(pts[o + 1], -0.55, 0.55);
        const bx = clamp(Math.round(half + cb * 2 * scale), 1, bufSz - 2);
        const by = clamp(Math.round(half - cr * 2 * scale), 1, bufSz - 2);
        const tr = stride >= 5 ? clamp(pts[o + 2], 0.15, 1) : 0.61;
        const tg = stride >= 5 ? clamp(pts[o + 3], 0.15, 1) : 0.80;
        const tb = stride >= 5 ? clamp(pts[o + 4], 0.15, 1) : 0.86;
        // Phosphor blend with saturated chroma tint
        const addR = Math.round((0.35 + 0.65 * tr) * 86);
        const addG = Math.round((0.35 + 0.65 * tg) * 86);
        const addB = Math.round((0.35 + 0.65 * tb) * 86);
        const idx = (by * bufSz + bx) * 4;
        data[idx] = Math.min(255, data[idx] + addR);
        data[idx + 1] = Math.min(255, data[idx + 1] + addG);
        data[idx + 2] = Math.min(255, data[idx + 2] + addB);
        data[idx + 3] = Math.min(255, data[idx + 3] + 150);
      }
      scratch.ctx.putImageData(scratch.img, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rad - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(scratch.canvas, cx - rad, cy - rad, rad * 2, rad * 2);
      ctx.restore();
    } else {
      const count = Math.min(900, Math.floor(pts.length / stride));
      for (let i = 0; i < count; i++) {
        const o = i * stride;
        const vx = cx + clamp(pts[o], -0.5, 0.5) * 2 * rad * 0.94;
        const vy = cy - clamp(pts[o + 1], -0.5, 0.5) * 2 * rad * 0.94;
        const r = stride >= 5 ? Math.round(pts[o + 2] * 255) : 156;
        const g = stride >= 5 ? Math.round(pts[o + 3] * 255) : 203;
        const b = stride >= 5 ? Math.round(pts[o + 4] * 255) : 219;
        ctx.fillStyle = `rgba(${r},${g},${b},0.65)`;
        ctx.fillRect(vx - 0.75, vy - 0.75, 1.5, 1.5);
      }
    }
  }

  // 75% Square Broadcast Target Boxes (R, Mg, B, Cy, G, Yl)
  const boxOut = Math.max(7, Math.round(rad * 0.14));
  const boxIn = Math.max(3, Math.round(boxOut * 0.45));
  ctx.font = `600 8px ${FONT_MONO}`;
  for (const t of VEC_TARGETS) {
    const tx = cx + t.cb * 2 * rad * 0.75 * 0.94;
    const ty = cy - t.cr * 2 * rad * 0.75 * 0.94;
    ctx.strokeStyle = t.col;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(tx - boxOut * 0.5) + 0.5, Math.round(ty - boxOut * 0.5) + 0.5, boxOut - 1, boxOut - 1);
    ctx.strokeStyle = "rgba(243,242,235,0.45)";
    ctx.strokeRect(Math.round(tx - boxIn * 0.5) + 0.5, Math.round(ty - boxIn * 0.5) + 0.5, boxIn - 1, boxIn - 1);

    const ang = Math.atan2(ty - cy, tx - cx);
    const lx = tx + Math.cos(ang) * (boxOut * 0.5 + 8);
    const ly = ty + Math.sin(ang) * (boxOut * 0.5 + 7);
    ctx.fillStyle = t.col;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(t.id, lx, ly);
  }

  // Center neutral white crosshair
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(Math.round(cx) - 1, Math.round(cy) - 1, 3, 3);
  ctx.restore();
}

// ============================================================================
// Luma Waveform Helper (used by Mode 0)
// ============================================================================
function drawLumaWaveform(ctx, rect, scopeData, cannyLow, cannyHigh) {
  const plate = drawPlate(
    ctx,
    rect.x,
    rect.y,
    rect.w,
    rect.h,
    rect.w < 340 ? "LUMA WAVEFORM · HYSTERESIS" : "REAL-TIME LUMA WAVEFORM (0–100 IRE) · HYSTERESIS BAND",
    `LO ${(cannyLow * 100).toFixed(0)} / HI ${(cannyHigh * 100).toFixed(0)} IRE`,
    PAL.signal
  );

  const axisL = 28;
  const gx = plate.x + axisL;
  const gy = plate.innerY + 6;
  const gw = Math.max(48, plate.w - axisL - 10);
  const gh = Math.max(24, plate.innerH - 14);

  ctx.fillStyle = PAL.stage;
  ctx.fillRect(gx, gy, gw, gh);

  const cols = scopeData.cols || 96;
  const bins = scopeData.bins || Math.max(8, Math.floor(scopeData.lumaWave.length / cols));
  const lw = scopeData.lumaWave;
  let maxCnt = 1;
  for (let i = 0; i < lw.length; i++) if (lw[i] > maxCnt) maxCnt = lw[i];
  const normDenom = Math.max(2.5, maxCnt * 0.62);

  const cache = getCache(ctx);
  const scratch = getScratchCanvas(cache, "luma_wave", cols, bins);
  if (scratch && scratch.ctx && scratch.img && typeof ctx.drawImage === "function") {
    const data = scratch.img.data;
    for (let bin = 0; bin < bins; bin++) {
      const yRow = bins - 1 - bin;
      const srcRow = bin * cols;
      const dstRow = yRow * cols * 4;
      for (let col = 0; col < cols; col++) {
        const cnt = lw[srcRow + col];
        const o = dstRow + (col << 2);
        if (!cnt) {
          data[o] = 3; data[o + 1] = 5; data[o + 2] = 7; data[o + 3] = 255;
        } else {
          const n = clamp(cnt / normDenom, 0, 1);
          const g = 0.20 + 0.80 * Math.pow(n, 0.45);
          // Crisp cold steel-ice phosphor trending to warm ivory core
          data[o] = clamp(Math.round(3 + (156 + 87 * n) * g), 0, 255);
          data[o + 1] = clamp(Math.round(5 + (203 + 39 * n) * g), 0, 255);
          data[o + 2] = clamp(Math.round(7 + (219 + 16 * n) * g), 0, 255);
          data[o + 3] = 255;
        }
      }
    }
    scratch.ctx.putImageData(scratch.img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(scratch.canvas, gx, gy, gw, gh);
    ctx.restore();
  } else {
    const cw = gw / cols;
    const bh = gh / bins;
    for (let bin = 0; bin < bins; bin++) {
      const py = gy + gh - (bin + 1) * bh;
      const row = bin * cols;
      for (let col = 0; col < cols; col++) {
        const cnt = lw[row + col];
        if (!cnt) continue;
        const a = clamp(0.22 + 0.78 * Math.pow(cnt / normDenom, 0.45), 0.22, 1);
        ctx.fillStyle = `rgba(156,203,219,${a.toFixed(2)})`;
        ctx.fillRect(gx + col * cw, py, Math.max(1, cw), Math.max(1, bh));
      }
    }
  }

  // Hysteresis Threshold Band (LOW .. HIGH)
  const loY = gy + gh * (1 - clamp(cannyLow, 0, 1));
  const hiY = gy + gh * (1 - clamp(cannyHigh, 0, 1));
  ctx.fillStyle = "rgba(156,203,219,0.10)";
  ctx.fillRect(gx, Math.min(loY, hiY), gw, Math.abs(loY - hiY));

  // IRE graticule ticks
  ctx.save();
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const ire of [0, 25, 50, 75, 100]) {
    const y = gy + gh * (1 - ire / 100);
    ctx.strokeStyle = ire === 100 ? "rgba(255,129,118,0.4)" : "rgba(48,53,57,0.7)";
    ctx.setLineDash(ire > 0 && ire < 100 ? [3, 3] : []);
    ctx.beginPath();
    ctx.moveTo(gx, px(y));
    ctx.lineTo(gx + gw, px(y));
    ctx.stroke();
    ctx.fillStyle = PAL.muted;
    ctx.fillText(String(ire), gx - 4, y);
  }
  ctx.setLineDash([]);

  // LOW & HIGH threshold hairlines
  ctx.strokeStyle = PAL.info;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(gx, px(loY));
  ctx.lineTo(gx + gw, px(loY));
  ctx.stroke();

  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(gx, px(hiY));
  ctx.lineTo(gx + gw, px(hiY));
  ctx.stroke();

  drawTag(ctx, gx + gw - 4, clamp(hiY - 16, gy + 2, gy + gh - 34), `HIGH ${(cannyHigh * 100).toFixed(0)}`, PAL.signal, PAL.bed, PAL.signal, "right");
  drawTag(ctx, gx + gw - 4, clamp(loY + 2, gy + 18, gy + gh - 17), `LOW ${(cannyLow * 100).toFixed(0)}`, PAL.info, PAL.bed, PAL.info, "right");

  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
  ctx.restore();
}

// ============================================================================
// MODE 0: 01 EDGES & FEATURES (SPLIT-WIPE + LOUPE + LUMA WAVEFORM)
// ============================================================================
function normalizeKeypoints(state) {
  const raw = state.keypoints || state.kps;
  if (!raw) return [];
  if (Array.isArray(raw) && raw.length > 0 && typeof raw[0] === "object") {
    return raw.map((k) => ({
      x: Number(k.x) || 0,
      y: Number(k.y) || 0,
      score: Number(k.score) || 0,
      kind: (k.kind ?? 0) | 0,
      angle: Number.isFinite(k.angle) ? k.angle : ((k.x * 13 + k.y * 7) % 360) * (Math.PI / 180),
    }));
  }
  if (raw.length >= 4) {
    const count = Math.min(Number.isFinite(state.kpCount) ? state.kpCount : (raw.length >> 2), raw.length >> 2);
    const out = [];
    for (let i = 0; i < count; i++) {
      const o = i * 4;
      const x = raw[o];
      const y = raw[o + 1];
      out.push({
        x,
        y,
        score: raw[o + 2],
        kind: raw[o + 3] | 0,
        angle: ((x * 19 + y * 11) % 360) * (Math.PI / 180),
      });
    }
    return out;
  }
  return [];
}

export function drawEdgesStage(ctx, w, h, state = {}) {
  const s = state || {};
  const src = resolveRgba(s.srcRgba || s.leftRgba || s.viewL || s.rgba, s.width || s.imgW, s.height || s.imgH, 0);
  const dst = resolveRgba(s.dstRgba || s.rightRgba || s.viewR || src.rgba, s.width || s.imgW || src.width, s.height || s.imgH || src.height, 0);
  const wipeX = clamp(Number.isFinite(s.wipeX) ? s.wipeX : 0.5, 0.08, 0.92);
  const cannyLow = clamp(Number.isFinite(s.cannyLow) ? s.cannyLow : 0.12, 0.01, 0.95);
  const cannyHigh = clamp(Number.isFinite(s.cannyHigh) ? s.cannyHigh : 0.36, cannyLow + 0.02, 0.99);
  const kps = normalizeKeypoints(s);
  const edgeTotal = Number.isFinite(s.edgeTotal) ? s.edgeTotal : 0;
  const meanGrad = Number.isFinite(s.meanGrad) ? s.meanGrad : 0;
  const ptr = getPointer(s);

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const hh = drawHeaderBar(
    ctx,
    w,
    w < 540 ? "01 EDGES & FEATURES" : "01 EDGES & FEATURES · CANNY HYSTERESIS & CORNER DETECTORS",
    [
      { text: `EDGES ${edgeTotal}`, color: PAL.info },
      { text: `KP ${kps.length}`, color: PAL.ok },
      { text: `GRAD ${meanGrad.toFixed(2)}`, color: PAL.secondary },
      { text: `LO ${cannyLow.toFixed(2)} / HI ${cannyHigh.toFixed(2)}`, color: PAL.signal, border: PAL.signal },
    ]
  );

  const pad = 6;
  const gap = 6;
  const bodyY = hh + pad;
  const bodyW = Math.max(120, w - pad * 2);
  const bodyH = Math.max(140, h - bodyY - pad);
  const topH = Math.floor((bodyH - gap) * 0.66);
  const botY = bodyY + topH + gap;
  const botH = Math.max(70, bodyH - topH - gap);

  const topPlate = drawPlate(
    ctx,
    pad,
    bodyY,
    bodyW,
    topH,
    w < 540 ? "OPTICAL BENCH · SPLIT-WIPE" : "OPTICAL BENCH · SOURCE vs CANNY + HARRIS / SHI-TOMASI / FAST-9",
    s.sceneName ? `${s.sceneName} · ${src.width}×${src.height}` : `${src.width}×${src.height}`,
    PAL.muted
  );

  const plateRect = fitRect(
    topPlate.x + 8,
    topPlate.innerY + 6,
    topPlate.w - 16,
    topPlate.innerH - 12,
    src.width / src.height
  );
  const wipeXPx = plateRect.x + plateRect.w * wipeX;
  const cache = getCache(ctx);

  // Left half: Source plate
  ctx.save();
  ctx.beginPath();
  ctx.rect(plateRect.x, plateRect.y, Math.max(0, wipeXPx - plateRect.x), plateRect.h);
  ctx.clip();
  blitRgba(ctx, cache, "edges_src", src.rgba, src.width, src.height, plateRect, false);
  ctx.restore();

  // Right half: Canny Hysteresis Edges + Feature Crosshairs with directional ticks
  ctx.save();
  ctx.beginPath();
  ctx.rect(wipeXPx, plateRect.y, Math.max(0, plateRect.x + plateRect.w - wipeXPx), plateRect.h);
  ctx.clip();
  blitRgba(ctx, cache, "edges_dst", dst.rgba, dst.width, dst.height, plateRect, false);

  for (let i = 0; i < kps.length; i++) {
    const k = kps[i];
    const cx = plateRect.x + ((k.x + 0.5) / src.width) * plateRect.w;
    const cy = plateRect.y + ((k.y + 0.5) / src.height) * plateRect.h;
    const dx = Math.cos(k.angle) * 7;
    const dy = Math.sin(k.angle) * 7;
    ctx.lineWidth = 1.25;
    if (k.kind === 0) {
      // Harris crosshair
      ctx.strokeStyle = PAL.signal;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy); ctx.lineTo(cx + 5, cy);
      ctx.moveTo(cx, cy - 5); ctx.lineTo(cx, cy + 5);
      ctx.moveTo(cx, cy); ctx.lineTo(cx + dx, cy + dy);
      ctx.stroke();
    } else if (k.kind === 1) {
      // Shi-Tomasi square reticle
      ctx.strokeStyle = PAL.ok;
      ctx.strokeRect(Math.round(cx) - 4 + 0.5, Math.round(cy) - 4 + 0.5, 8, 8);
      ctx.beginPath();
      ctx.moveTo(cx, cy); ctx.lineTo(cx + dx * 0.85, cy + dy * 0.85);
      ctx.stroke();
    } else {
      // FAST-9 diamond + directional tick
      ctx.strokeStyle = PAL.info;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 4.5); ctx.lineTo(cx + 4.5, cy);
      ctx.lineTo(cx, cy + 4.5); ctx.lineTo(cx - 4.5, cy);
      ctx.closePath();
      ctx.moveTo(cx, cy); ctx.lineTo(cx + dx * 0.85, cy + dy * 0.85);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(plateRect.x + 0.5, plateRect.y + 0.5, plateRect.w - 1, plateRect.h - 1);
  drawCornerTicks(ctx, plateRect, PAL.edge, 7);
  drawWipeDivider(ctx, plateRect, wipeXPx, "SOURCE", "CANNY + KP");

  // Compact corner detector legend on bottom-left of plate
  if (plateRect.w >= 260) {
    drawTag(ctx, plateRect.x + 6, plateRect.y + plateRect.h - 20, "+ HARRIS", PAL.signal, "rgba(5,6,7,0.88)", PAL.rule, "left");
    drawTag(ctx, plateRect.x + 70, plateRect.y + plateRect.h - 20, "□ SHI-TOM", PAL.ok, "rgba(5,6,7,0.88)", PAL.rule, "left");
    drawTag(ctx, plateRect.x + 140, plateRect.y + plateRect.h - 20, "◇ FAST-9", PAL.info, "rgba(5,6,7,0.88)", PAL.rule, "left");
  }

  // Square Optical Pixel Loupe on hover
  if (ptr) {
    drawSquareLoupe(ctx, plateRect, ptr, src.rgba, dst.rgba, src.width, src.height, wipeXPx, {
      zoom: s.loupeZoom || 6,
      rgbMode: false,
    });
  }

  // Bottom 34%: Real-Time Luma Waveform Monitor + Hysteresis Band
  const scopeData = (s.scopeData && s.scopeData.lumaWave)
    ? s.scopeData
    : computeScopes(src.rgba, src.width, src.height, 96, 48);
  drawLumaWaveform(ctx, { x: pad, y: botY, w: bodyW, h: botH }, scopeData, cannyLow, cannyHigh);

  return { wipeXPx, plateRect };
}

// ============================================================================
// MODE 1: 02 MORPH & EDT (SPLIT-WIPE + CCL BLOBS + EDT ISO + OTSU HISTOGRAM)
// ============================================================================
function normalizeBlobs(state, imgW, imgH) {
  const raw = state.blobs;
  if (Array.isArray(raw)) {
    return raw.map((b, idx) => ({
      id: b.id ?? idx + 1,
      area: Number(b.area) || 0,
      cx: Number(b.cx) || 0,
      cy: Number(b.cy) || 0,
      edtMax: Number(b.edtMax ?? b.maxEdt ?? b.edt) || 0,
      minX: b.minX,
      minY: b.minY,
      maxX: b.maxX,
      maxY: b.maxY,
    })).filter((b) => b.area > 0);
  }
  const u = state.blobsU;
  const f = state.blobsF;
  if (u && f) {
    const n = Math.min(24, Number.isFinite(state.blobCount) ? state.blobCount : Math.floor(u.length / 6));
    const out = [];
    for (let i = 0; i < n; i++) {
      const id = u[i * 6];
      const area = u[i * 6 + 1];
      if (!area) continue;
      out.push({
        id,
        area,
        cx: f[i * 6 + 2],
        cy: f[i * 6 + 3],
        edtMax: f[i * 6 + 4],
      });
    }
    return out;
  }
  // Minimal deterministic fallback blob if none supplied
  return [{ id: 1, area: Math.round(imgW * imgH * 0.14), cx: imgW * 0.5, cy: imgH * 0.5, edtMax: 5.2 }];
}

function extractEdtField(dstRgba, w, h, explicitEdt) {
  if (explicitEdt && explicitEdt.length >= w * h) return explicitEdt;
  const field = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const r = dstRgba[o];
    const g = dstRgba[o + 1];
    const b = dstRgba[o + 2];
    if (r <= 11 && g <= 12 && b <= 16) {
      field[i] = 0;
    } else {
      const rf = r / 255;
      const gf = g / 255;
      field[i] = clamp(rf > 0.06 ? (rf + 0.35) / 2.2 : gf / 1.6, 0, 1);
    }
  }
  return field;
}

function drawEdtIsoContours(ctx, plateRect, edtField, imgW, imgH) {
  const cw = plateRect.w / imgW;
  const ch = plateRect.h / imgH;
  const levels = [
    [0.16, "rgba(156,203,219,0.55)", 1.0],
    [0.36, "rgba(155,216,178,0.72)", 1.15],
    [0.58, "rgba(246,203,115,0.82)", 1.3],
    [0.80, "rgba(255,113,61,0.92)", 1.5],
  ];
  for (const [level, color, lw] of levels) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let y = 0; y < imgH - 1; y++) {
      const row = y * imgW;
      for (let x = 0; x < imgW - 1; x++) {
        const v0 = edtField[row + x];
        const v1 = edtField[row + x + 1];
        const v2 = edtField[row + imgW + x + 1];
        const v3 = edtField[row + imgW + x];
        const c = (v0 >= level ? 1 : 0) | (v1 >= level ? 2 : 0) | (v2 >= level ? 4 : 0) | (v3 >= level ? 8 : 0);
        if (c === 0 || c === 15) continue;
        const lerp = (a, b) => Math.abs(b - a) < 1e-5 ? 0.5 : clamp((level - a) / (b - a), 0, 1);
        const gx = (v) => plateRect.x + (v + 0.5) * cw;
        const gy = (v) => plateRect.y + (v + 0.5) * ch;
        const pts = [];
        if ((c & 1) !== ((c >> 1) & 1)) pts.push([gx(x + lerp(v0, v1)), gy(y)]);
        if (((c >> 1) & 1) !== ((c >> 2) & 1)) pts.push([gx(x + 1), gy(y + lerp(v1, v2))]);
        if (((c >> 2) & 1) !== ((c >> 3) & 1)) pts.push([gx(x + 1 - lerp(v2, v3)), gy(y + 1)]);
        if (((c >> 3) & 1) !== (c & 1)) pts.push([gx(x), gy(y + 1 - lerp(v3, v0))]);
        if (pts.length >= 2) {
          ctx.moveTo(pts[0][0], pts[0][1]);
          ctx.lineTo(pts[1][0], pts[1][1]);
        }
        if (pts.length === 4) {
          ctx.moveTo(pts[2][0], pts[2][1]);
          ctx.lineTo(pts[3][0], pts[3][1]);
        }
      }
    }
    ctx.stroke();
  }
}

export function drawMorphStage(ctx, w, h, state = {}) {
  const s = state || {};
  const src = resolveRgba(s.srcRgba || s.leftRgba || s.viewL || s.rgba, s.width || s.imgW, s.height || s.imgH, 1);
  const dst = resolveRgba(s.dstRgba || s.rightRgba || s.viewR || src.rgba, s.width || s.imgW || src.width, s.height || s.imgH || src.height, 1);
  const wipeX = clamp(Number.isFinite(s.wipeX) ? s.wipeX : 0.48, 0.08, 0.92);
  const otsuThresh = clamp(Number.isFinite(s.otsuThresh) ? Math.round(s.otsuThresh) : 124, 0, 255);
  const morphOpIdx = clamp((s.morphOp ?? 2) | 0, 0, 4);
  const morphName = typeof s.morphOpName === "string" ? s.morphOpName : MORPH_NAMES[morphOpIdx];
  const edtMax = Number.isFinite(s.edtMax) ? s.edtMax : 6.4;
  const blobs = normalizeBlobs(s, src.width, src.height);
  const selectedId = s.selectedBlobId ?? (blobs[0] ? blobs[0].id : null);
  const ptr = getPointer(s);

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const hh = drawHeaderBar(
    ctx,
    w,
    w < 540 ? "02 MORPH & EDT" : "02 MORPHOLOGY & EDT · OTSU THRESHOLD / CCL BLOBS / MEIJSTER EDT",
    [
      { text: morphName, color: PAL.ok },
      { text: `OTSU T=${otsuThresh}`, color: PAL.signal },
      { text: `BLOBS ${blobs.length}`, color: PAL.info },
      { text: `EDT ${edtMax.toFixed(2)}px`, color: PAL.secondary },
    ]
  );

  const pad = 6;
  const gap = 6;
  const bodyY = hh + pad;
  const bodyW = Math.max(120, w - pad * 2);
  const bodyH = Math.max(140, h - bodyY - pad);
  const topH = Math.floor((bodyH - gap) * 0.66);
  const botY = bodyY + topH + gap;
  const botH = Math.max(76, bodyH - topH - gap);

  const topPlate = drawPlate(
    ctx,
    pad,
    bodyY,
    bodyW,
    topH,
    w < 540 ? "MORPH / CCL / EDT PLATE" : "SPLIT-WIPE · SOURCE + OTSU MASK vs MORPHOLOGY + CCL + EDT ISO-CONTOURS",
    `CLICK BLOB TO INSPECT · ${src.width}×${src.height}`,
    PAL.muted
  );

  const plateRect = fitRect(
    topPlate.x + 8,
    topPlate.innerY + 6,
    topPlate.w - 16,
    topPlate.innerH - 12,
    src.width / src.height
  );
  const wipeXPx = plateRect.x + plateRect.w * wipeX;
  const cache = getCache(ctx);

  // Left half: Source + subtle Otsu thresholded foreground tint
  ctx.save();
  ctx.beginPath();
  ctx.rect(plateRect.x, plateRect.y, Math.max(0, wipeXPx - plateRect.x), plateRect.h);
  ctx.clip();
  blitRgba(ctx, cache, "morph_src", src.rgba, src.width, src.height, plateRect, false);
  ctx.restore();

  // Right half: Morphology + Meijster EDT iso-contour rings + Clickable CCL Blob boxes
  const edtField = extractEdtField(dst.rgba, dst.width, dst.height, s.edtField);
  ctx.save();
  ctx.beginPath();
  ctx.rect(wipeXPx, plateRect.y, Math.max(0, plateRect.x + plateRect.w - wipeXPx), plateRect.h);
  ctx.clip();
  blitRgba(ctx, cache, "morph_dst", dst.rgba, dst.width, dst.height, plateRect, true);
  if (s.showIsoRings !== false) {
    drawEdtIsoContours(ctx, plateRect, edtField, dst.width, dst.height);
  }
  ctx.restore();

  // Compute and draw clickable CCL blob boxes across plate
  const blobBoxes = [];
  const scaleX = plateRect.w / src.width;
  const scaleY = plateRect.h / src.height;
  for (let i = 0; i < blobs.length; i++) {
    const b = blobs[i];
    const halfSpan = Math.max(3.2, Math.sqrt(b.area) * 0.56);
    const bx0 = Number.isFinite(b.minX) ? b.minX : clamp(b.cx - halfSpan, 0, src.width - 2);
    const by0 = Number.isFinite(b.minY) ? b.minY : clamp(b.cy - halfSpan, 0, src.height - 2);
    const bx1 = Number.isFinite(b.maxX) ? b.maxX : clamp(b.cx + halfSpan, bx0 + 2, src.width);
    const by1 = Number.isFinite(b.maxY) ? b.maxY : clamp(b.cy + halfSpan, by0 + 2, src.height);

    const rx = Math.round(plateRect.x + bx0 * scaleX);
    const ry = Math.round(plateRect.y + by0 * scaleY);
    const rw = Math.max(16, Math.round((bx1 - bx0) * scaleX));
    const rh = Math.max(16, Math.round((by1 - by0) * scaleY));
    const cx = plateRect.x + (b.cx + 0.5) * scaleX;
    const cy = plateRect.y + (b.cy + 0.5) * scaleY;
    const isSel = b.id === selectedId;
    const isHover = inRect(ptr, { x: rx, y: ry, w: rw, h: rh });
    blobBoxes.push({ id: b.id, x: rx, y: ry, w: rw, h: rh });

    ctx.save();
    ctx.strokeStyle = isSel ? PAL.signal : isHover ? PAL.focus : PAL.ok;
    ctx.lineWidth = isSel ? 1.75 : 1;
    ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
    if (isSel) {
      ctx.fillStyle = "rgba(255,113,61,0.10)";
      ctx.fillRect(rx + 1, ry + 1, rw - 2, rh - 2);
    }
    // Centroid crosshair
    ctx.strokeStyle = isSel ? PAL.signal : PAL.ink;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy); ctx.lineTo(cx + 4, cy);
    ctx.moveTo(cx, cy - 4); ctx.lineTo(cx, cy + 4);
    ctx.stroke();

    const lbl = isSel ? `#${b.id} · ${b.area}px · EDT ${b.edtMax.toFixed(1)}` : `#${b.id}`;
    drawTag(ctx, clamp(rx, plateRect.x + 2, plateRect.x + plateRect.w - 40), Math.max(plateRect.y + 2, ry - 16), lbl, isSel ? PAL.signal : PAL.ok, PAL.bed, isSel ? PAL.signal : PAL.rule, "left");
    ctx.restore();
  }

  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(plateRect.x + 0.5, plateRect.y + 0.5, plateRect.w - 1, plateRect.h - 1);
  drawCornerTicks(ctx, plateRect, PAL.edge, 7);
  drawWipeDivider(ctx, plateRect, wipeXPx, "SRC + OTSU", `${morphName} + EDT`);

  // Bottom 34%: Left 58% = Otsu Grayscale Histogram (0..255), Right 42% = Selected Blob & EDT Telemetry Table
  const compact = bodyW < 540;
  const histW = compact ? bodyW : Math.floor((bodyW - gap) * 0.58);
  const tblW = compact ? 0 : bodyW - histW - gap;

  const histPlate = drawPlate(
    ctx,
    pad,
    botY,
    histW,
    botH,
    "OTSU GRAYSCALE HISTOGRAM (0..255)",
    `T = ${otsuThresh} · ${Number.isFinite(s.otsuVar) ? `σ² ${s.otsuVar.toFixed(0)}` : "BIMODAL"}`,
    PAL.signal
  );

  // Compute 64-bin grayscale histogram from srcRgba (or use state.histogram)
  const hist = new Uint32Array(64);
  if (s.histogram && s.histogram.length >= 64) {
    const step = Math.floor(s.histogram.length / 64);
    for (let i = 0; i < 64; i++) {
      let sum = 0;
      for (let k = 0; k < step; k++) sum += s.histogram[i * step + k];
      hist[i] = sum;
    }
  } else {
    const nPx = src.width * src.height;
    for (let i = 0; i < nPx; i++) {
      const o = i * 4;
      const y = (0.2126 * src.rgba[o] + 0.7152 * src.rgba[o + 1] + 0.0722 * src.rgba[o + 2]) | 0;
      hist[clamp(y >> 2, 0, 63)]++;
    }
  }
  let hMax = 1;
  for (let i = 0; i < 64; i++) if (hist[i] > hMax) hMax = hist[i];

  const hx = histPlate.x + 10;
  const hy = histPlate.innerY + 8;
  const hw = Math.max(40, histPlate.w - 20);
  const hhPlot = Math.max(24, histPlate.innerH - 22);
  const barStep = hw / 64;
  const threshBin = otsuThresh / 4;

  ctx.fillStyle = PAL.stage;
  ctx.fillRect(hx, hy, hw, hhPlot);
  for (let i = 0; i < 64; i++) {
    const bh = Math.round((hist[i] / hMax) * (hhPlot - 3));
    if (bh <= 0) continue;
    ctx.fillStyle = i >= threshBin ? PAL.info : "rgba(104,113,117,0.65)";
    ctx.fillRect(hx + i * barStep, hy + hhPlot - bh, Math.max(1, barStep - 0.8), bh);
  }

  // Otsu vertical threshold split line
  const tx = hx + (otsuThresh / 255) * hw;
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px(tx), hy);
  ctx.lineTo(px(tx), hy + hhPlot);
  ctx.stroke();
  drawTag(ctx, clamp(tx, hx + 28, hx + hw - 28), hy + 2, `T=${otsuThresh}`, PAL.signal, PAL.bed, PAL.signal, "center");

  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(hx + 0.5, hy + 0.5, hw - 1, hhPlot - 1);

  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textBaseline = "top";
  for (const tick of [0, 64, 128, 192, 255]) {
    ctx.textAlign = tick === 0 ? "left" : tick === 255 ? "right" : "center";
    ctx.fillText(String(tick), hx + (tick / 255) * hw, hy + hhPlot + 3);
  }

  // Right 42%: Selected Blob & EDT Telemetry Table
  if (tblW > 80) {
    const selBlob = blobs.find((b) => b.id === selectedId) || blobs[0];
    const tblPlate = drawPlate(
      ctx,
      pad + histW + gap,
      botY,
      tblW,
      botH,
      "CCL BLOB & EDT TELEMETRY",
      selBlob ? `ACTIVE #${selBlob.id}` : "NO BLOBS",
      PAL.signal
    );

    const tx0 = tblPlate.x + 8;
    const tw0 = tblPlate.w - 16;
    const rowY0 = tblPlate.innerY + 5;
    const rowH = 16;

    // Column headers
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText("ID", tx0 + 4, rowY0 + 6);
    ctx.fillText("AREA", tx0 + tw0 * 0.22, rowY0 + 6);
    ctx.fillText("CENTROID", tx0 + tw0 * 0.48, rowY0 + 6);
    ctx.textAlign = "right";
    ctx.fillText("EDT MAX", tx0 + tw0 - 2, rowY0 + 6);

    ctx.strokeStyle = PAL.rule;
    ctx.beginPath();
    ctx.moveTo(tx0, px(rowY0 + 13));
    ctx.lineTo(tx0 + tw0, px(rowY0 + 13));
    ctx.stroke();

    const maxRows = Math.max(1, Math.floor((tblPlate.innerH - 22) / rowH));
    for (let i = 0; i < Math.min(maxRows, blobs.length); i++) {
      const b = blobs[i];
      const ry = rowY0 + 15 + i * rowH;
      const isSel = b.id === selectedId;
      if (isSel) {
        ctx.fillStyle = "rgba(255,113,61,0.12)";
        ctx.fillRect(tx0, ry, tw0, rowH - 1);
        ctx.fillStyle = PAL.signal;
        ctx.fillRect(tx0, ry, 2, rowH - 1);
      }
      ctx.font = `500 8.5px ${FONT_MONO}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillStyle = isSel ? PAL.signal : PAL.ink;
      ctx.fillText(`#${b.id}`, tx0 + 5, ry + rowH * 0.5);
      ctx.fillStyle = PAL.secondary;
      ctx.fillText(`${b.area}px`, tx0 + tw0 * 0.22, ry + rowH * 0.5);
      ctx.fillText(`(${b.cx.toFixed(1)},${b.cy.toFixed(1)})`, tx0 + tw0 * 0.48, ry + rowH * 0.5);
      ctx.textAlign = "right";
      ctx.fillStyle = isSel ? PAL.ink : PAL.ok;
      ctx.fillText(`${b.edtMax.toFixed(2)}px`, tx0 + tw0 - 2, ry + rowH * 0.5);
    }
  }

  return { wipeXPx, plateRect, blobBoxes };
}

// ============================================================================
// MODE 2: 03 RANSAC & WARP (DUAL PLATES + RAYS + 2D PHASE + REPROJ HIST + H)
// ============================================================================
function normalizeMatches(state) {
  const raw = state.matches;
  if (Array.isArray(raw)) {
    return raw.map((m) => ({
      sx: Number(m.sx) || 0,
      sy: Number(m.sy) || 0,
      dx: Number(m.dx) || 0,
      dy: Number(m.dy) || 0,
      err: Number(m.err) || 0,
      inlier: Boolean(m.inlier),
    }));
  }
  if (raw && raw.length >= 6) {
    const n = Math.min(64, Math.floor(raw.length / 6));
    const out = [];
    for (let i = 0; i < n; i++) {
      const o = i * 6;
      out.push({
        sx: raw[o],
        sy: raw[o + 1],
        dx: raw[o + 2],
        dy: raw[o + 3],
        err: raw[o + 4],
        inlier: raw[o + 5] > 0.5,
      });
    }
    return out;
  }
  // Clean deterministic synthetic matches when state omits matches
  const out = [];
  for (let i = 0; i < 18; i++) {
    const sx = 6 + (i % 6) * 7;
    const sy = 6 + Math.floor(i / 6) * 9;
    const inlier = i % 5 !== 0;
    out.push({
      sx,
      sy,
      dx: inlier ? sx + 1.5 : clamp(44 - sx, 4, 44),
      dy: inlier ? sy + 0.8 : clamp(28 - sy, 4, 28),
      err: inlier ? 0.18 + (i % 4) * 0.14 : 4.2 + (i % 3) * 1.4,
      inlier,
    });
  }
  return out;
}

function resolveHomography(state) {
  const raw = state.homography || state.homog || state.H;
  if (raw && raw.length >= 18) return Array.from(raw.slice(9, 18));
  if (raw && raw.length >= 9) return Array.from(raw.slice(0, 9));
  return [1, 0, 0, 0, 1, 0, 0, 0, 1];
}

function applyH3(h, x, y) {
  const denom = h[6] * x + h[7] * y + h[8];
  const inv = Math.abs(denom) < 1e-6 ? 1 : 1 / denom;
  return [(h[0] * x + h[1] * y + h[2]) * inv, (h[3] * x + h[4] * y + h[5]) * inv];
}

export function drawRansacStage(ctx, w, h, state = {}) {
  const s = state || {};
  const plateA = resolveRgba(s.srcRgba || s.leftRgba || s.viewL || s.rgba, s.width || s.imgW, s.height || s.imgH, 0);
  const plateB = resolveRgba(s.dstRgba || s.rightRgba || s.viewR || plateA.rgba, s.width || s.imgW || plateA.width, s.height || s.imgH || plateA.height, 0);
  const matches = normalizeMatches(s);
  const H = resolveHomography(s);
  const inliers = Number.isFinite(s.inliers) ? s.inliers : matches.filter((m) => m.inlier).length;
  const totalM = Number.isFinite(s.totalMatches) ? s.totalMatches : matches.length;
  const reprojErr = Number.isFinite(s.reprojErr) ? s.reprojErr : 0.42;
  const phaseDx = Number.isFinite(s.phaseDx) ? s.phaseDx : 0;
  const phaseDy = Number.isFinite(s.phaseDy) ? s.phaseDy : 0;
  const phasePeak = Number.isFinite(s.phasePeak) ? s.phasePeak : 0.86;
  const outPct = Number.isFinite(s.outlierPct) ? s.outlierPct : (totalM > 0 ? Math.round(((totalM - inliers) / totalM) * 100) : 0);

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const hh = drawHeaderBar(
    ctx,
    w,
    w < 540 ? "03 RANSAC & WARP" : "03 RANSAC & WARP · HARTLEY-DLT HOMOGRAPHY & 2D PHASE CORRELATION",
    [
      { text: `INLIERS ${inliers}/${totalM}`, color: PAL.ok },
      { text: `REPROJ ${reprojErr.toFixed(2)}px`, color: PAL.info },
      { text: `OUT ${outPct}%`, color: outPct > 30 ? PAL.signal : PAL.fault },
      { text: `Δ(${phaseDx.toFixed(2)},${phaseDy.toFixed(2)})`, color: PAL.secondary },
    ]
  );

  const pad = 6;
  const gap = 6;
  const bodyY = hh + pad;
  const bodyW = Math.max(120, w - pad * 2);
  const bodyH = Math.max(140, h - bodyY - pad);
  const topH = Math.floor((bodyH - gap) * 0.64);
  const botY = bodyY + topH + gap;
  const botH = Math.max(76, bodyH - topH - gap);

  // Top 64%: Dual Side-by-Side Optical Registration Plates + Correspondence Rays
  const regPlate = drawPlate(
    ctx,
    pad,
    bodyY,
    bodyW,
    topH,
    w < 540 ? "REF A ↔ WARPED B" : "OPTICAL REGISTRATION · REF PLATE A ↔ WARPED PLATE B (INLIER / OUTLIER RAYS)",
    `${inliers} IN / ${Math.max(0, totalM - inliers)} OUT`,
    PAL.ok
  );

  const bridgeW = clamp(Math.round(regPlate.w * 0.08), 18, 52);
  const halfAvailW = Math.max(40, Math.floor((regPlate.w - 16 - bridgeW) * 0.5));
  const innerH = Math.max(30, regPlate.innerH - 18);
  const plateARect = fitRect(regPlate.x + 8, regPlate.innerY + 12, halfAvailW, innerH, plateA.width / plateA.height);
  const plateBRect = fitRect(regPlate.x + 8 + halfAvailW + bridgeW, regPlate.innerY + 12, halfAvailW, innerH, plateB.width / plateB.height);

  const cache = getCache(ctx);
  blitRgba(ctx, cache, "ransac_a", plateA.rgba, plateA.width, plateA.height, plateARect, false);
  blitRgba(ctx, cache, "ransac_b", plateB.rgba, plateB.width, plateB.height, plateBRect, false);

  // Reference quad on Plate A & Estimated Hartley-DLT Warped Quad on Plate B
  const refQuad = [[3, 3], [plateA.width - 4, 3], [plateA.width - 4, plateA.height - 4], [3, plateA.height - 4]];
  const mapA = (x, y) => [plateARect.x + (x / plateA.width) * plateARect.w, plateARect.y + (y / plateA.height) * plateARect.h];
  const mapB = (x, y) => [plateBRect.x + (x / plateB.width) * plateBRect.w, plateBRect.y + (y / plateB.height) * plateBRect.h];

  ctx.save();
  ctx.strokeStyle = "rgba(243,242,235,0.45)";
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  refQuad.forEach(([x, y], i) => {
    const [px0, py0] = mapA(x, y);
    if (i === 0) ctx.moveTo(px0, py0); else ctx.lineTo(px0, py0);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = PAL.warn;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  refQuad.forEach(([x, y], i) => {
    const [wx, wy] = applyH3(H, x, y);
    const [px0, py0] = mapB(clamp(wx, 0, plateB.width), clamp(wy, 0, plateB.height));
    if (i === 0) ctx.moveTo(px0, py0); else ctx.lineTo(px0, py0);
  });
  ctx.closePath();
  ctx.stroke();

  // Rejected Outlier dashed rays (#ff8176)
  ctx.strokeStyle = "rgba(255,129,118,0.78)";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    if (m.inlier) continue;
    const [ax, ay] = mapA(m.sx, m.sy);
    const [bx, by] = mapB(m.dx, m.dy);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Crisp Inlier rays (#9bd8b2) + endpoint ticks
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const [ax, ay] = mapA(m.sx, m.sy);
    const [bx, by] = mapB(m.dx, m.dy);
    if (m.inlier) {
      ctx.strokeStyle = "rgba(155,216,178,0.72)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.fillStyle = PAL.ok;
      ctx.fillRect(Math.round(ax) - 1, Math.round(ay) - 1, 3, 3);
      ctx.fillRect(Math.round(bx) - 1, Math.round(by) - 1, 3, 3);
    } else {
      ctx.strokeStyle = PAL.fault;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(bx - 3, by - 3); ctx.lineTo(bx + 3, by + 3);
      ctx.moveTo(bx + 3, by - 3); ctx.lineTo(bx - 3, by + 3);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Plate frames & labels
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(plateARect.x + 0.5, plateARect.y + 0.5, plateARect.w - 1, plateARect.h - 1);
  ctx.strokeRect(plateBRect.x + 0.5, plateBRect.y + 0.5, plateBRect.w - 1, plateBRect.h - 1);
  drawCornerTicks(ctx, plateARect, PAL.edge, 6);
  drawCornerTicks(ctx, plateBRect, PAL.warn, 6);
  drawTag(ctx, plateARect.x + 4, plateARect.y + 4, "REF PLATE A", PAL.ink, "rgba(5,6,7,0.88)", PAL.rule, "left");
  drawTag(ctx, plateBRect.x + 4, plateBRect.y + 4, "WARPED PLATE B", PAL.warn, "rgba(5,6,7,0.88)", PAL.rule, "left");

  // Bottom 36%: 2D FFT Phase-Correlation Heatmap + Reprojection Error Histogram + 3x3 H_est Matrix
  const compact = bodyW < 580;
  const phaseW = compact ? Math.floor((bodyW - gap) * 0.50) : Math.floor((bodyW - gap * 2) * 0.36);
  const histW = compact ? (bodyW - gap - phaseW) : Math.floor((bodyW - gap * 2) * 0.32);
  const matW = compact ? 0 : (bodyW - gap * 2 - phaseW - histW);

  // 1) FFT Phase-Correlation 2D Peak Surface
  const phPlate = drawPlate(
    ctx,
    pad,
    botY,
    phaseW,
    botH,
    phaseW < 180 ? "2D PHASE CORR" : "FFT PHASE-CORR 2D PEAK",
    `PK ${phasePeak.toFixed(2)}`,
    PAL.signal
  );

  const phaseArr = s.phase && s.phase.length >= 256 ? s.phase : null;
  const mapSz = Math.max(36, Math.min(phPlate.innerH - 12, phPlate.w < 210 ? phPlate.w - 16 : phPlate.w * 0.52));
  const px0 = phPlate.x + 8;
  const py0 = phPlate.innerY + Math.floor((phPlate.innerH - mapSz) * 0.5);
  const cell = mapSz / 16;

  let peakR = 8, peakC = 8, bestV = -1e9;
  const pDen = Math.max(0.05, phasePeak);
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 16; c++) {
      let val;
      if (phaseArr) {
        val = phaseArr[r * 16 + c];
      } else {
        const d2 = (r - 8 - phaseDy) * (r - 8 - phaseDy) + (c - 8 - phaseDx) * (c - 8 - phaseDx);
        val = pDen * Math.exp(-d2 * 0.35);
      }
      if (val > bestV) { bestV = val; peakR = r; peakC = c; }
      const lutIdx = clamp(Math.round((val / pDen) * 255), 0, 255) * 4;
      ctx.fillStyle = `rgb(${PHASE_LUT[lutIdx]},${PHASE_LUT[lutIdx + 1]},${PHASE_LUT[lutIdx + 2]})`;
      ctx.fillRect(px0 + c * cell, py0 + r * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  ctx.strokeStyle = PAL.edge;
  ctx.strokeRect(px0 + 0.5, py0 + 0.5, mapSz - 1, mapSz - 1);

  const pkX = px0 + (peakC + 0.5) * cell;
  const pkY = py0 + (peakR + 0.5) * cell;
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(px0, px(pkY)); ctx.lineTo(px0 + mapSz, px(pkY));
  ctx.moveTo(px(pkX), py0); ctx.lineTo(px(pkX), py0 + mapSz);
  ctx.stroke();

  if (phPlate.w > mapSz + 96) {
    const tx = px0 + mapSz + 10;
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = PAL.muted; ctx.fillText("SUB-PX SHIFT", tx, py0 + 2);
    ctx.fillStyle = PAL.ink;   ctx.fillText(`Δx ${phaseDx >= 0 ? "+" : ""}${phaseDx.toFixed(3)}`, tx, py0 + 18);
    ctx.fillStyle = PAL.ink;   ctx.fillText(`Δy ${phaseDy >= 0 ? "+" : ""}${phaseDy.toFixed(3)}`, tx, py0 + 32);
    ctx.fillStyle = PAL.ok;    ctx.fillText(`PK ${phasePeak.toFixed(3)}`, tx, py0 + 48);
  }

  // 2) Reprojection Error Histogram
  const hiPlate = drawPlate(
    ctx,
    pad + phaseW + gap,
    botY,
    histW,
    botH,
    histW < 180 ? "REPROJ HIST" : "REPROJECTION ERROR HIST",
    `MEAN ${reprojErr.toFixed(2)}px`,
    PAL.info
  );

  const nBins = 12;
  const errBins = new Uint16Array(nBins);
  const inlBins = new Uint16Array(nBins);
  for (let i = 0; i < matches.length; i++) {
    const bIdx = clamp(Math.floor(matches[i].err * 1.5), 0, nBins - 1);
    errBins[bIdx]++;
    if (matches[i].inlier) inlBins[bIdx]++;
  }
  let eMax = 1;
  for (let i = 0; i < nBins; i++) if (errBins[i] > eMax) eMax = errBins[i];

  const ehx = hiPlate.x + 8;
  const ehy = hiPlate.innerY + 8;
  const ehw = Math.max(36, hiPlate.w - 16);
  const ehh = Math.max(24, hiPlate.innerH - 22);
  const bStep = ehw / nBins;
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(ehx, ehy, ehw, ehh);

  for (let i = 0; i < nBins; i++) {
    const totH = Math.round((errBins[i] / eMax) * (ehh - 4));
    const inH = Math.round((inlBins[i] / eMax) * (ehh - 4));
    const bx = ehx + i * bStep + 1;
    const bw = Math.max(2, bStep - 2);
    if (totH > inH) {
      ctx.fillStyle = PAL.fault;
      ctx.fillRect(bx, ehy + ehh - totH, bw, totH - inH);
    }
    if (inH > 0) {
      ctx.fillStyle = PAL.ok;
      ctx.fillRect(bx, ehy + ehh - inH, bw, inH);
    }
  }
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(ehx + 0.5, ehy + 0.5, ehw - 1, ehh - 1);
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";   ctx.fillText("0px", ehx, ehy + ehh + 3);
  ctx.textAlign = "center"; ctx.fillText("3px", ehx + ehw * 0.45, ehy + ehh + 3);
  ctx.textAlign = "right";  ctx.fillText("8px+", ehx + ehw, ehy + ehh + 3);

  // 3) Live 3x3 Homography Matrix Readout (pill-less square plate)
  if (matW > 90) {
    const mPlate = drawPlate(
      ctx,
      pad + phaseW + histW + gap * 2,
      botY,
      matW,
      botH,
      "3×3 HOMOGRAPHY H_est",
      "HARTLEY-DLT",
      PAL.warn
    );
    const mx0 = mPlate.x + 8;
    const mw = mPlate.w - 16;
    const colW = mw / 3;
    const rowH = Math.max(15, Math.floor((mPlate.innerH - 12) / 3));
    const my0 = mPlate.innerY + Math.floor((mPlate.innerH - rowH * 3) * 0.5);

    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const val = H[r * 3 + c];
        const cx = mx0 + c * colW;
        const cy = my0 + r * rowH;
        ctx.fillStyle = PAL.bed;
        ctx.fillRect(cx + 1, cy + 1, colW - 2, rowH - 2);
        ctx.strokeStyle = PAL.rule;
        ctx.strokeRect(Math.round(cx + 1) + 0.5, Math.round(cy + 1) + 0.5, Math.round(colW - 2) - 1, Math.round(rowH - 2) - 1);
        ctx.fillStyle = r === c ? PAL.warn : r === 2 && c < 2 ? PAL.info : PAL.ink;
        ctx.textAlign = "right";
        ctx.fillText(val.toFixed(3), cx + colW - 5, cy + rowH * 0.5);
      }
    }
  }

  return { plateARect, plateBRect };
}

// ============================================================================
// MODE 3: 04 COLOR & HDR — DARKROOM
// ============================================================================
function resolveSwatches(state, operator, exposureEv) {
  if (Array.isArray(state.swatches) && state.swatches.length >= 8) return state.swatches;
  if (state.hdr && state.hdr.length >= 224) {
    const out = [];
    for (let i = 0; i < 8; i++) {
      const o = 160 + i * 8;
      out.push({
        name: SWATCH_NAMES[i],
        ref: [state.hdr[o], state.hdr[o + 1], state.hdr[o + 2]],
        mapped: [state.hdr[o + 3], state.hdr[o + 4], state.hdr[o + 5]],
        de: state.hdr[o + 6],
      });
    }
    return out;
  }
  const gain = Math.pow(2, exposureEv);
  return DEFAULT_SWATCH_RGB.map((rgb, i) => {
    const mr = evalToneOperator(rgb[0] * gain, operator);
    const mg = evalToneOperator(rgb[1] * gain, operator);
    const mb = evalToneOperator(rgb[2] * gain, operator);
    const de = Math.hypot((mr - rgb[0]) * 42, (mg - rgb[1]) * 48, (mb - rgb[2]) * 38);
    return { name: SWATCH_NAMES[i], ref: rgb, mapped: [mr, mg, mb], de };
  });
}

export function drawColorHdrStage(ctx, w, h, state = {}) {
  const s = state || {};
  const operator = clamp((s.operator ?? s.tonemapOp ?? 2) | 0, 0, 4);
  const exposureEv = clamp(Number.isFinite(s.exposureEv) ? s.exposureEv : (Number.isFinite(s.ev) ? s.ev : 0), -4, 4);
  const claheClip = clamp(Number.isFinite(s.claheClip) ? s.claheClip : (Number.isFinite(s.clahe) ? s.clahe : 2.0), 1, 8);
  const wipeX = clamp(Number.isFinite(s.wipeX) ? s.wipeX : 0.5, 0.08, 0.92);
  const ptr = getPointer(s);

  const src = resolveRgba(s.srcRgba || s.rawRgba || s.leftRgba || s.viewL || s.rgba, s.width || s.imgW, s.height || s.imgH, 3);
  const gradedRgba = (s.gradedRgba || s.dstRgba || s.rightRgba)
    || gradeRgbaFrame(src.rgba, src.width, src.height, { operator, exposureEv, claheClip });
  const scopeData = (s.scopeData && s.scopeData.paradeR && s.scopeData.vecPoints)
    ? s.scopeData
    : computeScopes(gradedRgba, src.width, src.height, 96, 48);

  const swatches = resolveSwatches(s, operator, exposureEv);
  const ciedeMean = Number.isFinite(s.ciedeMean)
    ? s.ciedeMean
    : swatches.reduce((acc, sw) => acc + (sw.de || 0), 0) / Math.max(1, swatches.length);

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const hh = drawHeaderBar(
    ctx,
    w,
    w < 540 ? "04 COLOR & HDR" : "04 COLOR & HDR · GRADING DECK / RGB PARADE / VECTORSCOPE",
    [
      { text: TM_NAMES[operator].toUpperCase(), color: PAL.signal, border: PAL.signal },
      { text: `${exposureEv >= 0 ? "+" : ""}${exposureEv.toFixed(1)} EV`, color: PAL.ink },
      { text: `CLAHE ${claheClip.toFixed(1)}`, color: PAL.info },
      { text: `ΔE00 ${ciedeMean.toFixed(2)}`, color: ciedeMean < 8 ? PAL.ok : PAL.warn },
    ]
  );

  const pad = 6;
  const gap = 6;
  const bodyY = hh + pad;
  const bodyW = Math.max(120, w - pad * 2);
  const bodyH = Math.max(180, h - bodyY - pad);
  const topH = Math.floor((bodyH - gap) * 0.52);
  const botY = bodyY + topH + gap;
  const botH = Math.max(90, bodyH - topH - gap);

  // ---- TOP 52%: Left 62% Split-Wipe HDR Plate, Right 38% Tone Curve + CIEDE2000 Strip ----
  const compact = bodyW < 580;
  const leftW = compact ? bodyW : Math.floor((bodyW - gap) * 0.62);
  const rightW = compact ? 0 : (bodyW - gap - leftW);

  const gradePlate = drawPlate(
    ctx,
    pad,
    bodyY,
    leftW,
    topH,
    w < 540 ? "HDR GRADING PLATE" : `HDR GRADING PLATE · LINEAR vs ${TM_NAMES[operator].toUpperCase()}`,
    s.sourceName ? `${String(s.sourceName).slice(0, 20)} · ${src.width}×${src.height}` : `${src.width}×${src.height}`,
    PAL.muted
  );

  const plateRect = fitRect(
    gradePlate.x + 8,
    gradePlate.innerY + 6,
    gradePlate.w - 16,
    gradePlate.innerH - 12,
    src.width / src.height
  );
  const wipeXPx = plateRect.x + plateRect.w * wipeX;
  const cache = getCache(ctx);

  // Left of wipe: Linear/Source plate
  ctx.save();
  ctx.beginPath();
  ctx.rect(plateRect.x, plateRect.y, Math.max(0, wipeXPx - plateRect.x), plateRect.h);
  ctx.clip();
  blitRgba(ctx, cache, "hdr_src", src.rgba, src.width, src.height, plateRect, src.width > 64);
  ctx.restore();

  // Right of wipe: Graded HDR output
  ctx.save();
  ctx.beginPath();
  ctx.rect(wipeXPx, plateRect.y, Math.max(0, plateRect.x + plateRect.w - wipeXPx), plateRect.h);
  ctx.clip();
  blitRgba(ctx, cache, "hdr_dst", gradedRgba, src.width, src.height, plateRect, src.width > 64);
  ctx.restore();

  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(plateRect.x + 0.5, plateRect.y + 0.5, plateRect.w - 1, plateRect.h - 1);
  drawCornerTicks(ctx, plateRect, PAL.edge, 7);
  drawWipeDivider(ctx, plateRect, wipeXPx, "LINEAR SRC", `${TM_SHORT[operator]} ${exposureEv >= 0 ? "+" : ""}${exposureEv.toFixed(1)}EV`);

  if (ptr) {
    drawSquareLoupe(ctx, plateRect, ptr, src.rgba, gradedRgba, src.width, src.height, wipeXPx, {
      zoom: s.loupeZoom || 6,
      rgbMode: true,
    });
  }

  // Right 38%: 5-Operator HDR Tone-Mapping Response Curve + 8-Swatch CIEDE2000 Strip
  let curveRect = { x: pad + leftW + gap, y: bodyY, w: Math.max(10, rightW), h: Math.max(10, topH) };
  if (rightW > 110) {
    const rx = pad + leftW + gap;
    const curveBoxH = Math.floor((topH - gap) * 0.67);
    const swatchY = bodyY + curveBoxH + gap;
    const swatchH = Math.max(46, topH - curveBoxH - gap);

    const curvePlate = drawPlate(
      ctx,
      rx,
      bodyY,
      rightW,
      curveBoxH,
      "HDR TONE RESPONSE (-4..+4 EV)",
      TM_SHORT[operator],
      PAL.signal
    );

    const cx0 = curvePlate.x + 28;
    const cy0 = curvePlate.innerY + 8;
    const cw = Math.max(48, curvePlate.w - 38);
    const ch = Math.max(36, curvePlate.innerH - 26);
    curveRect = { x: cx0, y: cy0, w: cw, h: ch };

    ctx.fillStyle = PAL.stage;
    ctx.fillRect(cx0, cy0, cw, ch);

    // EV & IRE grid
    ctx.save();
    ctx.font = `500 8px ${FONT_MONO}`;
    for (const ire of [0, 25, 50, 75, 100]) {
      const y = cy0 + ch * (1 - ire / 100);
      ctx.strokeStyle = "rgba(48,53,57,0.65)";
      ctx.beginPath();
      ctx.moveTo(cx0, px(y));
      ctx.lineTo(cx0 + cw, px(y));
      ctx.stroke();
      if (ire % 50 === 0) {
        ctx.fillStyle = PAL.muted;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(String(ire), cx0 - 4, y);
      }
    }
    for (const evTick of [-4, -2, 0, 2, 4]) {
      const x = cx0 + ((evTick + 4) / 8) * cw;
      ctx.strokeStyle = evTick === 0 ? "rgba(104,113,117,0.55)" : "rgba(48,53,57,0.5)";
      ctx.beginPath();
      ctx.moveTo(px(x), cy0);
      ctx.lineTo(px(x), cy0 + ch);
      ctx.stroke();
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(`${evTick > 0 ? "+" : ""}${evTick}`, x, cy0 + ch + 3);
    }

    const gain = Math.pow(2, exposureEv);
    const inactiveCols = [
      "rgba(156,203,219,0.42)",
      "rgba(197,203,203,0.38)",
      "rgba(157,167,170,0.42)",
      "rgba(155,216,178,0.42)",
      "rgba(246,203,115,0.42)",
    ];

    // Draw 4 inactive operator curves first, then bold active curve in #ff713d
    for (let pass = 0; pass < 2; pass++) {
      for (let op = 0; op < 5; op++) {
        const isActive = op === operator;
        if ((pass === 0 && isActive) || (pass === 1 && !isActive)) continue;
        ctx.strokeStyle = isActive ? PAL.signal : inactiveCols[op];
        ctx.lineWidth = isActive ? 2.0 : 1.0;
        ctx.beginPath();
        for (let k = 0; k <= 40; k++) {
          const u = k / 40;
          const evIn = -4 + u * 8;
          const lin = Math.pow(2, evIn) * 0.18 * gain;
          const outVal = evalToneOperator(lin, op);
          const x = cx0 + u * cw;
          const y = cy0 + ch * (1 - clamp(outVal, 0, 1));
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    // Current mid-gray (0 EV) operating point marker
    const midOut = evalToneOperator(0.18 * gain, operator);
    const mx = cx0 + ((clamp(exposureEv, -4, 4) + 4) / 8) * cw;
    const my = cy0 + ch * (1 - clamp(midOut, 0, 1));
    ctx.strokeStyle = "rgba(255,113,61,0.5)";
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(px(mx), cy0); ctx.lineTo(px(mx), cy0 + ch);
    ctx.moveTo(cx0, px(my)); ctx.lineTo(cx0 + cw, px(my));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = PAL.signal;
    ctx.fillRect(Math.round(mx) - 3, Math.round(my) - 3, 7, 7);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(mx) - 2.5, Math.round(my) - 2.5, 6, 6);

    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(cx0 + 0.5, cy0 + 0.5, cw - 1, ch - 1);
    ctx.restore();

    // 8-Swatch CIEDE2000 Color Checker Strip
    const swPlate = drawPlate(
      ctx,
      rx,
      swatchY,
      rightW,
      swatchH,
      "ΔE CIEDE2000 CHECKER",
      `μ ${ciedeMean.toFixed(2)}`,
      ciedeMean < 8 ? PAL.ok : PAL.warn
    );
    const sx0 = swPlate.x + 6;
    const swGap = 3;
    const chipW = Math.max(8, (swPlate.w - 12 - swGap * 7) / 8);
    const sy0 = swPlate.innerY + 4;
    const chipH = Math.max(12, swPlate.innerH - 18);

    for (let i = 0; i < 8; i++) {
      const sw = swatches[i];
      const bx = sx0 + i * (chipW + swGap);
      const r0 = clamp(Math.round((sw.ref[0] || 0) * 255), 0, 255);
      const g0 = clamp(Math.round((sw.ref[1] || 0) * 255), 0, 255);
      const b0 = clamp(Math.round((sw.ref[2] || 0) * 255), 0, 255);
      const r1 = clamp(Math.round((sw.mapped[0] || 0) * 255), 0, 255);
      const g1 = clamp(Math.round((sw.mapped[1] || 0) * 255), 0, 255);
      const b1 = clamp(Math.round((sw.mapped[2] || 0) * 255), 0, 255);

      const halfH = Math.floor(chipH * 0.5);
      ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
      ctx.fillRect(bx, sy0, chipW, halfH);
      ctx.fillStyle = `rgb(${r1},${g1},${b1})`;
      ctx.fillRect(bx, sy0 + halfH, chipW, chipH - halfH);
      ctx.strokeStyle = PAL.rule;
      ctx.strokeRect(Math.round(bx) + 0.5, Math.round(sy0) + 0.5, Math.round(chipW) - 1, chipH - 1);

      const de = Number.isFinite(sw.de) ? sw.de : 0;
      ctx.font = `500 7.5px ${FONT_MONO}`;
      ctx.fillStyle = de < 4 ? PAL.ok : de < 10 ? PAL.warn : PAL.signal;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(de.toFixed(1), bx + chipW * 0.5, sy0 + chipH + 2);
    }
  }

  // ---- BOTTOM 48%: DUAL SCOPE DECK ----
  const paradeW = compact ? Math.floor((bodyW - gap) * 0.60) : Math.floor((bodyW - gap) * 0.64);
  const vecW = bodyW - gap - paradeW;

  drawRgbParade(ctx, { x: pad, y: botY, w: paradeW, h: botH }, scopeData);
  drawVectorscope(ctx, { x: pad + paradeW + gap, y: botY, w: vecW, h: botH }, scopeData);

  return { wipeXPx, plateRect, curveRect };
}
