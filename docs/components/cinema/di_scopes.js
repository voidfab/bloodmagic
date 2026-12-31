// SPDX-License-Identifier: MIT
// PostIndustrial Cinema DI & NLE Scopes — Calm, High-DPR 60 FPS Mastering Renderer

import { PAL, drawRgbParade, drawVectorscope } from "../vision/vision_scopes.js";
import { computeScopes } from "../vision/vision_io.js";

export { PAL, computeScopes, drawRgbParade, drawVectorscope };

const FONT_MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
const FONT_COND = '"IBM Plex Sans Condensed", "Inter", system-ui, sans-serif';
const FONT_UI = 'Inter, system-ui, sans-serif';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const px = (v) => Math.round(v) + 0.5;

export const CINEMA_LUTS = [
  { id: "rec709", name: "Rec.709 Neutral", short: "REC.709", contrast: 1.04, sat: 1.00, warm: 0.0, shadowTint: [0, 0, 0], hiTint: [0, 0, 0], mono: false },
  { id: "kodak2383", name: "Kodak 2383 Print", short: "2383 D65", contrast: 1.16, sat: 1.06, warm: 0.04, shadowTint: [-0.03, 0.01, 0.04], hiTint: [0.05, 0.02, -0.03], mono: false },
  { id: "fuji3513", name: "Fuji 3513DI", short: "3513 DI", contrast: 1.12, sat: 0.96, warm: -0.01, shadowTint: [-0.02, 0.03, 0.02], hiTint: [0.02, 0.01, -0.02], mono: false },
  { id: "bleach", name: "Bleach Bypass", short: "BLEACH", contrast: 1.30, sat: 0.52, warm: -0.02, shadowTint: [-0.02, -0.01, 0.02], hiTint: [0.03, 0.02, 0.0], mono: false },
  { id: "teal_orange", name: "Teal & Orange DI", short: "TEAL/ORG", contrast: 1.16, sat: 1.12, warm: 0.05, shadowTint: [-0.05, 0.02, 0.06], hiTint: [0.06, 0.01, -0.04], mono: false },
  { id: "noir", name: "Double-X Noir B&W", short: "5222 B&W", contrast: 1.28, sat: 0.0, warm: 0.0, shadowTint: [0, 0, 0], hiTint: [0.01, 0.01, 0.0], mono: true },
];

export const ASPECT_GUIDES = [
  { id: "16:9", name: "16:9 Broadcast", ratio: 16 / 9 },
  { id: "2.39:1", name: "2.39:1 Scope", ratio: 2.39 },
  { id: "1.85:1", name: "1.85:1 Flat", ratio: 1.85 },
];

const CANVAS_CACHE = new WeakMap();
function getCache(ctx) {
  let c = CANVAS_CACHE.get(ctx);
  if (!c) { c = {}; CANVAS_CACHE.set(ctx, c); }
  return c;
}

function getScratch(cache, key, w, h) {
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

function blitRgba(ctx, cache, key, rgba, srcW, srcH, dstRect, smooth = true) {
  const entry = getScratch(cache, key, srcW, srcH);
  if (entry && entry.ctx && entry.img && typeof ctx.drawImage === "function") {
    const data = entry.img.data;
    const len = Math.min(data.length, rgba.length);
    data.set(rgba.subarray ? rgba.subarray(0, len) : rgba.slice(0, len));
    entry.ctx.putImageData(entry.img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = smooth;
    if (smooth) ctx.imageSmoothingQuality = "high";
    ctx.drawImage(entry.canvas, dstRect.x, dstRect.y, dstRect.w, dstRect.h);
    ctx.restore();
  }
}

// ============================================================================
// 1. CRISP ANTI-ALIASED TWILIGHT CINEMA PLATE (GPU CANVAS2D -> RGBA, <0.6ms)
// ============================================================================
const PLATE_SCRATCH = { canvas: null, ctx: null, w: 0, h: 0 };

export function generateCinemaPlate(outRgba, w, h, opts = {}) {
  const t = Number.isFinite(opts.time) ? opts.time : 0;
  const playhead = Number.isFinite(opts.playhead) ? opts.playhead : 0;
  const preset = opts.preset | 0;
  const shakeX = Number.isFinite(opts.shakeX) ? opts.shakeX * 0.0025 : 0;
  const shakeY = Number.isFinite(opts.shakeY) ? opts.shakeY * 0.0025 : 0;
  const phase = playhead * 0.012 + t * 0.35;

  const sunX = (0.27 + Math.sin(phase * 0.45 + preset * 0.9) * 0.08 + shakeX) * w;
  const sunY = (0.47 + Math.cos(phase * 0.32 + preset * 0.6) * 0.03 + shakeY) * h;
  const rimX = (0.78 + Math.cos(phase * 0.38) * 0.05 + shakeX) * w;
  const rimY = (0.38 + Math.sin(phase * 0.28) * 0.04 + shakeY) * h;
  const horizon = (0.64 + shakeY * 0.4) * h;

  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    if (!PLATE_SCRATCH.canvas || PLATE_SCRATCH.w !== w || PLATE_SCRATCH.h !== h) {
      PLATE_SCRATCH.canvas = document.createElement("canvas");
      PLATE_SCRATCH.canvas.width = w;
      PLATE_SCRATCH.canvas.height = h;
      PLATE_SCRATCH.ctx = PLATE_SCRATCH.canvas.getContext("2d", { willReadFrequently: true });
      PLATE_SCRATCH.w = w;
      PLATE_SCRATCH.h = h;
    }
    const c = PLATE_SCRATCH.ctx;
    if (c) {
      // 1. Deep twilight sky gradient
      const sky = c.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, "#090f1a");
      sky.addColorStop(0.55, "#151d2a");
      sky.addColorStop(1, "#2a2420");
      c.fillStyle = sky;
      c.fillRect(0, 0, w, horizon + 1);

      // 2. Warm tungsten sun glow + cool cyan studio rim glow
      const sg = c.createRadialGradient(sunX, sunY, 1, sunX, sunY, w * 0.42);
      sg.addColorStop(0, "rgba(255, 224, 168, 0.92)");
      sg.addColorStop(0.16, "rgba(242, 148, 72, 0.62)");
      sg.addColorStop(0.50, "rgba(168, 86, 44, 0.22)");
      sg.addColorStop(1, "rgba(0, 0, 0, 0)");
      c.fillStyle = sg;
      c.fillRect(0, 0, w, horizon + 1);

      // Subtle horizontal anamorphic lens streak
      const st = c.createLinearGradient(sunX - w * 0.45, sunY, sunX + w * 0.45, sunY);
      st.addColorStop(0, "rgba(255, 168, 92, 0)");
      st.addColorStop(0.5, "rgba(255, 198, 132, 0.34)");
      st.addColorStop(1, "rgba(255, 168, 92, 0)");
      c.fillStyle = st;
      c.fillRect(0, sunY - 2.5, w, 5);

      const rg = c.createRadialGradient(rimX, rimY, 2, rimX, rimY, w * 0.36);
      rg.addColorStop(0, "rgba(72, 162, 214, 0.42)");
      rg.addColorStop(0.55, "rgba(38, 102, 152, 0.16)");
      rg.addColorStop(1, "rgba(0, 0, 0, 0)");
      c.fillStyle = rg;
      c.fillRect(0, 0, w, horizon + 1);

      // 3. Smooth anti-aliased distant alpine ridge silhouettes (zero staircase!)
      const drawRidge = (fn, fill) => {
        c.beginPath();
        c.moveTo(0, horizon + 1);
        for (let i = 0; i <= 80; i++) {
          const u = i / 80;
          c.lineTo(u * w, fn(u) * h);
        }
        c.lineTo(w, horizon + 1);
        c.closePath();
        c.fillStyle = fill;
        c.fill();
      };
      const r1Grad = c.createLinearGradient(sunX, horizon - h * 0.22, w * 0.85, horizon);
      r1Grad.addColorStop(0, "#3a251d");
      r1Grad.addColorStop(0.45, "#171c26");
      r1Grad.addColorStop(1, "#0d1622");
      drawRidge(
        (u) => 0.64 - 0.055 - Math.sin(u * 5.2 + 0.8) * 0.040 - Math.sin(u * 13.7) * 0.011 - Math.exp(-Math.pow((u - 0.64) * 5.2, 2)) * 0.135,
        r1Grad,
      );
      drawRidge(
        (u) => 0.64 - 0.018 - Math.sin(u * 7.6 + 2.4) * 0.020 - Math.exp(-Math.pow((u - 0.36) * 4.5, 2)) * 0.058,
        "#0b0f16",
      );

      // 4. Reflective obsidian water / studio floor below horizon
      const fl = c.createLinearGradient(0, horizon, 0, h);
      fl.addColorStop(0, "#101319");
      fl.addColorStop(0.45, "#0a0d12");
      fl.addColorStop(1, "#06080b");
      c.fillStyle = fl;
      c.fillRect(0, horizon, w, h - horizon);

      const refl = c.createRadialGradient(sunX, horizon + 4, 2, sunX, horizon + h * 0.18, w * 0.28);
      refl.addColorStop(0, "rgba(230, 134, 62, 0.34)");
      refl.addColorStop(0.5, "rgba(148, 76, 36, 0.12)");
      refl.addColorStop(1, "rgba(0, 0, 0, 0)");
      c.fillStyle = refl;
      c.fillRect(0, horizon, w, h - horizon);

      const cRefl = c.createRadialGradient(rimX, horizon + 4, 2, rimX, horizon + h * 0.16, w * 0.22);
      cRefl.addColorStop(0, "rgba(62, 148, 198, 0.22)");
      cRefl.addColorStop(1, "rgba(0, 0, 0, 0)");
      c.fillStyle = cRefl;
      c.fillRect(0, horizon, w, h - horizon);

      // 5. Crisp studio optical reference sphere (satin warm bronze + cyan fresnel rim)
      const cx = (0.50 + shakeX) * w;
      const cy = (0.49 + shakeY) * h;
      const rad = h * 0.175;
      c.save();
      c.beginPath();
      c.arc(cx, cy, rad, 0, Math.PI * 2);
      c.closePath();
      c.clip();

      const sph = c.createRadialGradient(cx - rad * 0.36, cy - rad * 0.24, rad * 0.06, cx + rad * 0.12, cy + rad * 0.12, rad * 1.18);
      sph.addColorStop(0, "#f5d3b2");
      sph.addColorStop(0.28, "#b87f5a");
      sph.addColorStop(0.66, "#3a2a24");
      sph.addColorStop(1, "#0b111a");
      c.fillStyle = sph;
      c.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);

      // Cool studio fresnel rim on right hemisphere
      const sRim = c.createRadialGradient(cx + rad * 0.72, cy - rad * 0.10, rad * 0.05, cx + rad * 0.55, cy, rad * 0.85);
      sRim.addColorStop(0, "rgba(114, 196, 238, 0.42)");
      sRim.addColorStop(0.55, "rgba(72, 146, 198, 0.12)");
      sRim.addColorStop(1, "rgba(0, 0, 0, 0)");
      c.fillStyle = sRim;
      c.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      c.restore();

      // Soft ambient vignette
      const vig = c.createRadialGradient(w * 0.5, h * 0.5, h * 0.25, w * 0.5, h * 0.5, w * 0.65);
      vig.addColorStop(0, "rgba(0, 0, 0, 0)");
      vig.addColorStop(1, "rgba(3, 5, 7, 0.45)");
      c.fillStyle = vig;
      c.fillRect(0, 0, w, h);

      const img = c.getImageData(0, 0, w, h);
      outRgba.set(img.data);
      return outRgba;
    }
  }
  return outRgba;
}

// ============================================================================
// 2. FAST 60 FPS DI GRADING PIPELINE (256-ENTRY LUT + SPLIT TONE + GRAIN)
// ============================================================================
const LUT_R = new Uint8Array(256);
const LUT_G = new Uint8Array(256);
const LUT_B = new Uint8Array(256);

export function applyDiGrade(srcRgba, dstRgba, w, h, grade = {}) {
  const n = w * h;
  const lut = CINEMA_LUTS[clamp((grade.lutIndex ?? 1) | 0, 0, CINEMA_LUTS.length - 1)] || CINEMA_LUTS[0];
  const lift = grade.lift || { x: 0, y: 0, luma: 0 };
  const gamma = grade.gamma || { x: 0, y: 0, luma: 0 };
  const gain = grade.gain || { x: 0, y: 0, luma: 0 };
  const sat = clamp(Number.isFinite(grade.saturation) ? grade.saturation : 1.0, 0, 2.0) * lut.sat;
  const contrast = clamp(Number.isFinite(grade.contrast) ? grade.contrast : 1.0, 0.5, 1.8) * lut.contrast;
  const grainAmt = clamp(Number.isFinite(grade.grain) ? grade.grain : 0.12, 0, 1.0);
  const grainScale = grainAmt * 24;
  let rng = ((grade.frame | 0) * 1664525 + 1013904223) >>> 0;

  const wheelToRgb = (wh, strength) => {
    const wx = clamp(wh.x || 0, -1, 1) * strength;
    const wy = clamp(wh.y || 0, -1, 1) * strength;
    const wl = clamp(wh.luma || 0, -0.5, 0.5);
    return [wl + wx * 0.9 - wy * 0.55, wl - wx * 0.45 - wy * 0.55, wl - wx * 0.45 + wy * 1.0];
  };
  const [lr, lg, lb] = wheelToRgb(lift, 0.20);
  const [mr, mg, mb] = wheelToRgb(gamma, 0.30);
  const [gr, gg, gb] = wheelToRgb(gain, 0.38);
  const powR = Math.pow(2, -mr);
  const powG = Math.pow(2, -mg);
  const powB = Math.pow(2, -mb);

  // Precompute 256-entry per-channel tone+LUT tables (zero Math.pow inside pixel loop!)
  for (let i = 0; i < 256; i++) {
    const u = i / 255;
    const shW = clamp(1 - u * 2.1, 0, 1);
    const hiW = clamp((u - 0.45) * 1.8, 0, 1);
    const rr = clamp((Math.pow(clamp(u * (1 + gr) + lr * (1 - u), 0, 1), powR) - 0.42) * contrast + 0.42 + lut.shadowTint[0] * shW + lut.hiTint[0] * hiW + lut.warm * 0.14, 0, 1);
    const ggv = clamp((Math.pow(clamp(u * (1 + gg) + lg * (1 - u), 0, 1), powG) - 0.42) * contrast + 0.42 + lut.shadowTint[1] * shW + lut.hiTint[1] * hiW, 0, 1);
    const bb = clamp((Math.pow(clamp(u * (1 + gb) + lb * (1 - u), 0, 1), powB) - 0.42) * contrast + 0.42 + lut.shadowTint[2] * shW + lut.hiTint[2] * hiW - lut.warm * 0.14, 0, 1);
    LUT_R[i] = Math.round(rr * 255);
    LUT_G[i] = Math.round(ggv * 255);
    LUT_B[i] = Math.round(bb * 255);
  }

  const isMono = Boolean(lut.mono);
  const hasGrain = grainScale > 0.2;
  for (let i = 0; i < n; i++) {
    const o = i << 2;
    let r = LUT_R[srcRgba[o]];
    let g = LUT_G[srcRgba[o + 1]];
    let b = LUT_B[srcRgba[o + 2]];

    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (isMono) {
      r = y; g = y; b = y;
    } else if (sat !== 1.0) {
      r = y + (r - y) * sat;
      g = y + (g - y) * sat;
      b = y + (b - y) * sat;
    }
    if (hasGrain) {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
      const gn = ((rng >>> 24) / 255 - 0.5) * grainScale;
      r += gn; g += gn; b += gn;
    }
    dstRgba[o] = r < 0 ? 0 : r > 255 ? 255 : r | 0;
    dstRgba[o + 1] = g < 0 ? 0 : g > 255 ? 255 : g | 0;
    dstRgba[o + 2] = b < 0 ? 0 : b > 255 ? 255 : b | 0;
    dstRgba[o + 3] = 255;
  }
  return dstRgba;
}

// ============================================================================
// 3. SINGLE CALM OPTICAL SCOPE (RIGHT RAIL — PARADE / LUMA / VECTORSCOPE)
// ============================================================================
function drawCleanLumaWaveform(ctx, x, y, w, h, scopeData) {
  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(x, y, w, h);

  const px0 = x + 24;
  const pw = Math.max(20, w - 28);
  const py0 = y + 8;
  const ph = Math.max(20, h - 18);

  // Subtle IRE graticule (0, 25, 50, 75, 100)
  ctx.font = `400 8.5px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const ire of [0, 25, 50, 75, 100]) {
    const gy = px(py0 + ph * (1 - ire / 100));
    ctx.strokeStyle = ire === 0 || ire === 100 ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px0, gy);
    ctx.lineTo(px0 + pw, gy);
    ctx.stroke();
    ctx.fillStyle = PAL.muted;
    ctx.fillText(String(ire), px0 - 5, gy);
  }

  if (scopeData && scopeData.lumaWave && scopeData.cols > 0 && scopeData.bins > 0) {
    const { lumaWave, cols, bins } = scopeData;
    const colW = pw / cols;
    const binH = ph / bins;
    let peak = 1;
    for (let i = 0; i < lumaWave.length; i++) if (lumaWave[i] > peak) peak = lumaWave[i];
    const logPeak = Math.log1p(peak);

    // Smooth phosphor density cloud
    for (let c = 0; c < cols; c++) {
      const cx = px0 + c * colW;
      for (let b = 0; b < bins; b++) {
        const v = lumaWave[c * bins + b];
        if (!v) continue;
        const a = clamp(Math.log1p(v) / logPeak, 0, 1);
        ctx.fillStyle = `rgba(156, 203, 219, ${(0.08 + a * 0.54).toFixed(3)})`;
        ctx.fillRect(cx, py0 + ph - (b + 1) * binH, Math.ceil(colW) + 0.5, Math.ceil(binH) + 0.5);
      }
    }

    // Crisp luminous mean filament
    ctx.strokeStyle = "rgba(243, 242, 235, 0.85)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let c = 0; c < cols; c++) {
      let sum = 0, wSum = 0;
      for (let b = 0; b < bins; b++) {
        const v = lumaWave[c * bins + b];
        sum += v * b;
        wSum += v;
      }
      const meanB = wSum > 0 ? sum / wSum : 0;
      const fx = px0 + (c + 0.5) * colW;
      const fy = py0 + ph - ((meanB + 0.5) / bins) * ph;
      if (c === 0) ctx.moveTo(fx, fy);
      else ctx.lineTo(fx, fy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawSingleScope(ctx, w, h, scopeData, mode = "parade") {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const rect = { x: 0, y: 0, w, h };
  if (mode === "waveform") {
    drawCleanLumaWaveform(ctx, 0, 0, w, h, scopeData);
  } else if (mode === "vector") {
    drawVectorscope(ctx, rect, scopeData);
  } else {
    drawRgbParade(ctx, rect, scopeData);
  }
}

// ============================================================================
// 4. MONUMENTAL SIGNALS-GRADE CINEMA STAGE
// ============================================================================
const CHIPS_HEX = ["#b83a36", "#c98f6b", "#d9b53b", "#3da158", "#34a5ba", "#3d62c7", "#ae42a3", "#eae8e0"];

export function drawCinemaMonitor(ctx, w, h, opts) {
  const {
    mode = 0,
    rawRgba,
    gradedRgba,
    srcW = 320,
    srcH = 180,
    wasmRgba = null,
    wasmW = 160,
    wasmH = 100,
    wipeEnabled = true,
    wipeX = 0.48,
    guidesEnabled = true,
    aspectId = "2.39:1",
    lutShort = "2383 D65",
    springs = null,
    captions = null,
    render = null,
  } = opts;

  const cache = getCache(ctx);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural drafting grid on deep obsidian bed (like SIGNALS)
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.025)";
  ctx.lineWidth = 1;
  const gStep = 48;
  for (let gx = (w % gStep) * 0.5; gx < w; gx += gStep) {
    ctx.beginPath(); ctx.moveTo(px(gx), 0); ctx.lineTo(px(gx), h); ctx.stroke();
  }
  for (let gy = (h % gStep) * 0.5; gy < h; gy += gStep) {
    ctx.beginPath(); ctx.moveTo(0, px(gy)); ctx.lineTo(w, px(gy)); ctx.stroke();
  }
  ctx.restore();

  // Compute generous centered 16:9 cinema viewport with breathing room below top-left masthead and above bottom-left pills
  const topPad = 94;
  const botPad = 56;
  const sidePad = 36;
  const availW = Math.max(240, w - sidePad * 2);
  const availH = Math.max(150, h - topPad - botPad);
  let mw = availW;
  let mh = mw * (9 / 16);
  if (mh > availH) {
    mh = availH;
    mw = mh * (16 / 9);
  }
  const mx = Math.round((w - mw) * 0.5);
  const my = Math.round(topPad + (availH - mh) * 0.48);
  const monRect = { x: mx, y: my, w: Math.round(mw), h: Math.round(mh) };

  // Mode 1 (Springs): Calm Vector Motion Choreography Stage instead of noisy pixel overlay
  if (mode === 1 && springs) {
    drawSpringsStage(ctx, monRect, springs);
    return { monitorRect: monRect, wipePx: monRect.x + monRect.w * wipeX };
  }

  // Blit high-res graded cinema frame (with smooth high-quality scaling)
  const wipePx = Math.round(monRect.x + monRect.w * clamp(wipeX, 0.06, 0.94));
  if (wipeEnabled && rawRgba && gradedRgba) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(monRect.x, monRect.y, wipePx - monRect.x, monRect.h);
    ctx.clip();
    blitRgba(ctx, cache, "raw", rawRgba, srcW, srcH, monRect, true);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(wipePx, monRect.y, monRect.x + monRect.w - wipePx, monRect.h);
    ctx.clip();
    blitRgba(ctx, cache, "graded", gradedRgba, srcW, srcH, monRect, true);
    ctx.restore();
  } else if (gradedRgba) {
    blitRgba(ctx, cache, "graded", gradedRgba, srcW, srcH, monRect, true);
  }

  // Aspect ratio letterbox mattes (2.39:1 Scope or 1.85:1 Flat)
  const activeGuide = ASPECT_GUIDES.find((a) => a.id === aspectId) || ASPECT_GUIDES[0];
  let cropH = monRect.h;
  if (activeGuide.ratio > 16 / 9 + 0.01) {
    cropH = Math.round(monRect.w / activeGuide.ratio);
    const barH = Math.max(0, Math.round((monRect.h - cropH) * 0.5));
    ctx.fillStyle = "rgba(5, 6, 7, 0.86)";
    ctx.fillRect(monRect.x, monRect.y, monRect.w, barH);
    ctx.fillRect(monRect.x, monRect.y + monRect.h - barH, monRect.w, barH);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(monRect.x, px(monRect.y + barH));
    ctx.lineTo(monRect.x + monRect.w, px(monRect.y + barH));
    ctx.moveTo(monRect.x, px(monRect.y + monRect.h - barH));
    ctx.lineTo(monRect.x + monRect.w, px(monRect.y + monRect.h - barH));
    ctx.stroke();
  }

  // Crisp subtle framing guides & razor-sharp vector color calibration reference strip
  if (guidesEnabled) {
    ctx.save();
    const safePadX = Math.round(monRect.w * 0.05);
    const safePadY = Math.round(monRect.h * 0.05);
    ctx.strokeStyle = "rgba(243, 242, 235, 0.16)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(
      monRect.x + safePadX + 0.5,
      monRect.y + safePadY + 0.5,
      monRect.w - safePadX * 2 - 1,
      monRect.h - safePadY * 2 - 1,
    );
    ctx.setLineDash([]);

    // Quiet center crosshair
    const cx = px(monRect.x + monRect.w * 0.5);
    const cy = px(monRect.y + monRect.h * 0.5);
    ctx.strokeStyle = "rgba(243, 242, 235, 0.28)";
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy); ctx.lineTo(cx + 8, cy);
    ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy + 8);
    ctx.stroke();

    // Subtle precision Macbeth chip bar along lower-left matte (vector-sharp, never blurry)
    if (mode !== 3) {
      const chipW = 14;
      const chipH = 7;
      const bx = monRect.x + 14;
      const by = monRect.y + monRect.h - 18;
      for (let i = 0; i < CHIPS_HEX.length; i++) {
        ctx.fillStyle = CHIPS_HEX[i];
        ctx.fillRect(bx + i * (chipW + 2), by, chipW, chipH);
      }
    }
    ctx.restore();
  }

  // Mode 2 (Grade & Raster): Razor-sharp 1:1/1.2x integer-pixel WASM SDF Matte Inset (NEVER blown up blurry!)
  if (mode === 2 && wasmRgba && render) {
    const iw = 192;
    const ih = 120;
    const ix = monRect.x + monRect.w - iw - 14;
    const iy = monRect.y + monRect.h - ih - 14;
    ctx.save();
    ctx.fillStyle = "rgba(5, 6, 7, 0.92)";
    ctx.fillRect(ix - 1, iy - 19, iw + 2, ih + 20);
    blitRgba(ctx, cache, "wasm_pip", wasmRgba, wasmW, wasmH, { x: ix, y: iy, w: iw, h: ih }, false);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1;
    ctx.strokeRect(ix - 0.5, iy - 18.5, iw + 1, ih + 19);
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.fillStyle = PAL.secondary;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`WASM MATTE · ${wasmW}×${wasmH}`, ix + 6, iy - 9);
    ctx.fillStyle = PAL.ok;
    ctx.textAlign = "right";
    ctx.fillText(render.blendName.toUpperCase(), ix + iw - 6, iy - 9);
    ctx.restore();
  }

  // Mode 3 (Captions): Clean broadcast karaoke lower-third
  if (mode === 3 && captions && captions.cues && captions.cues.length > 0) {
    const activeCue = captions.cues[captions.activeCue] || captions.cues[0];
    const words = activeCue.words || [];
    if (words.length > 0) {
      ctx.save();
      const fontSize = clamp(Math.round(monRect.h * 0.044), 13, 20);
      ctx.font = `500 ${fontSize}px ${FONT_UI}`;
      const fullLine = words.join(" ");
      const tw = ctx.measureText(fullLine).width;
      const bw = Math.min(monRect.w - 48, tw + 32);
      const bh = fontSize + 18;
      const bx = Math.round(monRect.x + (monRect.w - bw) * 0.5);
      const by = Math.round(monRect.y + monRect.h - bh - 24);

      ctx.fillStyle = "rgba(5, 6, 7, 0.80)";
      ctx.fillRect(bx, by, bw, bh);

      // Highlight active karaoke word calmly
      const spaceW = ctx.measureText(" ").width;
      let curX = monRect.x + (monRect.w - tw) * 0.5;
      const baseY = by + bh * 0.5 + 1;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      for (let i = 0; i < words.length; i++) {
        const wIdx = activeCue.wordOffset + i;
        const isHot = wIdx === captions.activeWordIndex;
        const isPast = wIdx < captions.activeWordIndex;
        ctx.fillStyle = isHot ? PAL.signal : isPast ? PAL.ink : "rgba(243, 242, 235, 0.58)";
        ctx.fillText(words[i], curX, baseY);
        curX += ctx.measureText(words[i]).width + spaceW;
      }
      ctx.restore();
    }
  }

  // Minimal razor-thin A/B Wipe hairline (NO bulky boxed labels!)
  if (wipeEnabled) {
    ctx.save();
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(px(wipePx), monRect.y);
    ctx.lineTo(px(wipePx), monRect.y + monRect.h);
    ctx.stroke();

    // Subtle minimalist drag thumb
    const hy = Math.round(monRect.y + monRect.h * 0.5);
    ctx.fillStyle = PAL.bed;
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.25;
    ctx.fillRect(wipePx - 5, hy - 14, 10, 28);
    ctx.strokeRect(wipePx - 4.5, hy - 13.5, 9, 27);

    // Whisper text labels (no bordered boxes)
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.textBaseline = "top";
    ctx.fillStyle = "rgba(243, 242, 235, 0.72)";
    ctx.textAlign = "right";
    ctx.fillText("LOG", wipePx - 10, monRect.y + 10);
    ctx.fillStyle = PAL.signal;
    ctx.textAlign = "left";
    ctx.fillText(lutShort, wipePx + 10, monRect.y + 10);
    ctx.restore();
  }

  // Single 1px subtle frame around cinema viewport
  ctx.strokeStyle = "rgba(255, 255, 255, 0.10)";
  ctx.lineWidth = 1;
  ctx.strokeRect(monRect.x + 0.5, monRect.y + 0.5, monRect.w - 1, monRect.h - 1);

  return { monitorRect: monRect, wipePx };
}

function drawSpringsStage(ctx, rect, sp) {
  ctx.save();
  // Clean vector damped-harmonic response + golden-spiral staggered motion bars
  const padX = 28;
  const padY = 24;
  const gx = rect.x + padX;
  const gy = rect.y + padY;
  const gw = rect.w - padX * 2;
  const gh = rect.h - padY * 2;

  // Target equilibrium line (y = 1.0)
  const targetY = gy + gh * 0.34;
  const baseY = gy + gh * 0.80;
  const spanY = baseY - targetY;

  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(gx, px(targetY)); ctx.lineTo(gx + gw, px(targetY));
  ctx.moveTo(gx, px(baseY)); ctx.lineTo(gx + gw, px(baseY));
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = `400 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText("TARGET  1.00", gx + gw, targetY - 6);
  ctx.textBaseline = "top";
  ctx.fillText("REST  0.00", gx + gw, baseY + 6);

  // Smooth spring curve fill + crisp luminous stroke
  const pts = sp.posCurve || [];
  if (pts.length > 1) {
    const grad = ctx.createLinearGradient(0, targetY - 40, 0, baseY);
    grad.addColorStop(0, "rgba(156, 203, 219, 0.16)");
    grad.addColorStop(1, "rgba(156, 203, 219, 0.0)");

    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const u = i / (pts.length - 1);
      const sx = gx + u * gw;
      const sy = baseY - clamp(pts[i], -0.4, 1.55) * spanY;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = PAL.info;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.lineTo(gx + gw, baseY);
    ctx.lineTo(gx, baseY);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Active scrub cursor dot
    const tu = clamp((sp.scrubT || 0) / 2.0, 0, 1);
    const cx = gx + tu * gw;
    const cy = baseY - clamp(sp.curPos || 0, -0.4, 1.55) * spanY;
    ctx.strokeStyle = "rgba(255, 113, 61, 0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px(cx), gy); ctx.lineTo(px(cx), baseY + 12);
    ctx.stroke();

    ctx.fillStyle = PAL.signal;
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle 12-element stagger cadence strip along bottom of stage
  const progs = sp.staggerProgs || [];
  if (progs.length > 0) {
    const barW = Math.min(28, (gw - 40) / progs.length - 8);
    const totalW = progs.length * (barW + 8) - 8;
    const bx0 = gx + (gw - totalW) * 0.5;
    const by0 = rect.y + rect.h - 22;
    for (let i = 0; i < progs.length; i++) {
      const p = clamp(progs[i], 0, 1);
      const x = bx0 + i * (barW + 8);
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      ctx.fillRect(x, by0, barW, 3);
      ctx.fillStyle = p > 0.85 ? PAL.ok : PAL.signal;
      ctx.fillRect(x, by0, barW * p, 3);
    }
  }
  ctx.restore();
}

// ============================================================================
// 5. FULL-WIDTH CALM BOTTOM TIMELINE STRIP (SIGNALS RHYTHM)
// ============================================================================
export function drawModeDeck(ctx, w, h, opts) {
  const { mode = 0, timeline, springs, captions, scopeData } = opts;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const sx = 16;
  const sw = Math.max(120, w - 32);
  const sy = 6;
  const sh = Math.max(24, h - 22);
  const scrubRect = { x: sx, y: sy, w: sw, h: sh };

  // Bottom hairline ruler ticks
  const rulerY = sy + sh + 4;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.10)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(sx, px(sy + sh));
  ctx.lineTo(sx + sw, px(sy + sh));
  ctx.stroke();

  ctx.font = `400 9px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textBaseline = "top";

  if (mode === 0 && timeline) {
    const maxF = 360;
    const clips = timeline.clips || [];
    const lanes = ["V0", "V1", "A0", "C0"];
    const laneH = Math.max(6, Math.floor((sh - 8) / lanes.length));
    for (let li = 0; li < lanes.length; li++) {
      const ly = sy + 2 + li * laneH;
      for (const c of clips) {
        if (c.track !== lanes[li]) continue;
        const cx = sx + clamp(c.start / maxF, 0, 1) * sw;
        const cw = Math.max(4, clamp(c.dur / maxF, 0, 1) * sw - 2);
        const col = li === 0 ? "rgba(156, 203, 219, 0.34)" : li === 1 ? "rgba(155, 216, 178, 0.28)" : li === 2 ? "rgba(246, 203, 115, 0.24)" : "rgba(255, 255, 255, 0.18)";
        ctx.fillStyle = col;
        ctx.fillRect(cx, ly + 1, cw, laneH - 3);
      }
    }
    const u = clamp((timeline.playhead % maxF) / maxF, 0, 1);
    drawPlayhead(ctx, sx + u * sw, sy, sh);
    drawRulerLabels(ctx, sx, sw, rulerY, ["00:00", "00:03", "00:06", "00:09", "00:12"]);
    return { scrubRect, maxF };
  }

  if (mode === 1 && springs) {
    const pts = springs.posCurve || [];
    const bars = pts.length || 64;
    const bw = sw / bars;
    for (let i = 0; i < bars; i++) {
      const v = clamp(Math.abs(pts[i] || 0), 0.04, 1.35) / 1.35;
      const bh = v * (sh - 6);
      ctx.fillStyle = "rgba(156, 203, 219, 0.34)";
      ctx.fillRect(sx + i * bw, sy + sh - bh, Math.max(1, bw - 2), bh);
    }
    const u = clamp((springs.scrubT || 0) / 2.0, 0, 1);
    drawPlayhead(ctx, sx + u * sw, sy, sh);
    drawRulerLabels(ctx, sx, sw, rulerY, ["0.00 s", "0.50 s", "1.00 s", "1.50 s", "2.00 s"]);
    return { scrubRect, maxT: 2.0 };
  }

  if (mode === 2) {
    // Calm tonal luminance distribution strip across the frame
    const cols = scopeData && scopeData.cols ? scopeData.cols : 64;
    const bins = scopeData && scopeData.bins ? scopeData.bins : 56;
    const hist = scopeData && scopeData.lumaWave ? scopeData.lumaWave : null;
    const bw = sw / cols;
    for (let c = 0; c < cols; c++) {
      let sum = 0, wSum = 0;
      if (hist) {
        for (let b = 0; b < bins; b++) {
          const v = hist[c * bins + b];
          sum += v * b;
          wSum += v;
        }
      }
      const norm = wSum > 0 ? clamp((sum / wSum) / bins * 1.65, 0.08, 1) : 0.25;
      const bh = Math.max(3, norm * (sh - 6));
      ctx.fillStyle = "rgba(156, 203, 219, 0.42)";
      ctx.fillRect(sx + c * bw, sy + sh - bh, Math.max(1, bw - 2), bh);
    }
    drawRulerLabels(ctx, sx, sw, rulerY, ["0% FRAME", "25%", "50%", "75%", "100% FRAME"]);
    return { scrubRect, maxF: 360 };
  }

  // Mode 3: Captions cue spans
  const maxMs = 8000;
  if (captions && captions.cues) {
    for (const cue of captions.cues) {
      const cx = sx + clamp(cue.startMs / maxMs, 0, 1) * sw;
      const cw = Math.max(8, clamp((cue.endMs - cue.startMs) / maxMs, 0, 1) * sw - 3);
      const isAct = cue.index === captions.activeCue;
      ctx.fillStyle = isAct ? "rgba(255, 113, 61, 0.38)" : "rgba(156, 203, 219, 0.28)";
      ctx.fillRect(cx, sy + 8, cw, sh - 16);
    }
    const u = clamp((captions.timeMs || 0) / maxMs, 0, 1);
    drawPlayhead(ctx, sx + u * sw, sy, sh);
  }
  drawRulerLabels(ctx, sx, sw, rulerY, ["0.0 s", "2.0 s", "4.0 s", "6.0 s", "8.0 s"]);
  return { scrubRect, maxMs };
}

function drawPlayhead(ctx, xPos, y0, h) {
  const rx = px(xPos);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(rx, y0);
  ctx.lineTo(rx, y0 + h);
  ctx.stroke();
  ctx.fillStyle = PAL.signal;
  ctx.beginPath();
  ctx.moveTo(rx - 4, y0);
  ctx.lineTo(rx + 4, y0);
  ctx.lineTo(rx, y0 + 6);
  ctx.closePath();
  ctx.fill();
}

function drawRulerLabels(ctx, x, w, y, labels) {
  for (let i = 0; i < labels.length; i++) {
    const u = i / Math.max(1, labels.length - 1);
    ctx.textAlign = i === 0 ? "left" : i === labels.length - 1 ? "right" : "center";
    ctx.fillText(labels[i], x + u * w, y);
  }
}

// ============================================================================
// 6. CLEAN COLOR WHEEL (MINIMAL, HIGH-PRECISION)
// ============================================================================
export function drawColorWheel(ctx, w, h, wheel = { x: 0, y: 0 }) {
  ctx.clearRect(0, 0, w, h);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const r = Math.min(w, h) * 0.44;

  // Crisp 36-segment chromatic outer ring
  const segs = 36;
  ctx.lineWidth = 3;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1.15) / segs) * Math.PI * 2;
    const hue = ((i / segs) * 360 + 18) % 360;
    ctx.strokeStyle = `hsla(${hue}, 68%, 56%, 0.78)`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    ctx.stroke();
  }

  // Calm interior & crosshair
  ctx.fillStyle = "rgba(14, 16, 18, 0.9)";
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - r + 6, cy); ctx.lineTo(cx + r - 6, cy);
  ctx.moveTo(cx, cy - r + 6); ctx.lineTo(cx, cy + r - 6);
  ctx.stroke();

  // Vector handle
  const dx = clamp(wheel.x || 0, -1, 1) * (r - 7);
  const dy = clamp(wheel.y || 0, -1, 1) * (r - 7);
  ctx.strokeStyle = "rgba(255, 113, 61, 0.65)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + dx, cy + dy);
  ctx.stroke();

  ctx.fillStyle = PAL.ink;
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx + dx, cy + dy, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

export function drawScopesRack(ctx, w, h, scopeData, layout = "parade") {
  drawSingleScope(ctx, w, h, scopeData, layout === "triple" ? "parade" : layout);
}
