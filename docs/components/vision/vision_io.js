// SPDX-License-Identifier: MIT
// PostIndustrial Vision / CV I/O, Fast 60 FPS HDR Grading & DaVinci Scope Analyzers

const MAX_IMAGE_BYTES = 32 * 1024 * 1024;
const MAX_W = 384;
const MAX_H = 256;
const CAM_W = 256;
const CAM_H = 170;
const ALLOWED_EXT = /\.(png|jpe?g|webp|bmp)$/i;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// Precomputed IEC 61966-2-1 sRGB <-> Linear lookup tables
const SRGB_TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const s = i / 255;
  SRGB_TO_LIN[i] = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

const LIN_LUT_SIZE = 4096;
const LIN_TO_SRGB = new Uint8Array(LIN_LUT_SIZE);
for (let i = 0; i < LIN_LUT_SIZE; i++) {
  const l = i / (LIN_LUT_SIZE - 1);
  const s = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
  LIN_TO_SRGB[i] = clamp(Math.round(s * 255), 0, 255);
}

const linToSrgbByte = (l) => LIN_TO_SRGB[clamp((l * (LIN_LUT_SIZE - 1) + 0.5) | 0, 0, LIN_LUT_SIZE - 1)];

// Uncharted 2 (Hable) helper
function hablePartial(x) {
  return ((x * (0.15 * x + 0.05) + 0.004) / (x * (0.15 * x + 0.5) + 0.06)) - 0.004 / 0.06;
}
const HABLE_INV_W = 1 / hablePartial(11.2);

// Precomputed AgX log2+sigmoid LUT for [0..64] linear range (eliminates per-pixel Math.log)
const AGX_LUT_SIZE = 4096;
const AGX_LUT_MAX = 64.0;
const AGX_CURVE_LUT = new Float32Array(AGX_LUT_SIZE);

// AgX 6th-order polynomial contrast approximation (Troy Sobotka)
function agxDefaultContrast(x) {
  const x2 = x * x;
  const x4 = x2 * x2;
  return (
    15.5 * x4 * x2
    - 40.14 * x4 * x
    + 31.96 * x4
    - 6.868 * x2 * x
    + 0.4298 * x2
    + 0.1191 * x
    - 0.00232
  );
}

for (let i = 0; i < AGX_LUT_SIZE; i++) {
  const u = i / (AGX_LUT_SIZE - 1);
  // Quadratic domain spacing gives high precision in shadows [0..1] and covers highlights up to 64.0
  const lin = u * u * AGX_LUT_MAX;
  const logv = clamp((Math.log2(lin > 1e-6 ? lin : 1e-6) + 12.47393) / 16.5, 0, 1);
  AGX_CURVE_LUT[i] = clamp(agxDefaultContrast(logv), 0, 1);
}
const AGX_SCALE = (AGX_LUT_SIZE - 1) / Math.sqrt(AGX_LUT_MAX);

// Scalar 1D tone mapper for response curves and 1D-channel operators
export function evalToneOperator(linVal, operator = 2) {
  const x = linVal > 0 ? linVal : 0;
  if (operator === 0) {
    return x / (1 + x);
  }
  if (operator === 1) {
    const w2 = 16.0;
    return (x * (1 + x / w2)) / (1 + x);
  }
  if (operator === 2) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1);
  }
  if (operator === 3) {
    const eps = x < 1e-6 ? 1e-6 : x;
    const logv = clamp((Math.log2(eps) + 12.47393) / 16.5, 0, 1);
    return clamp(agxDefaultContrast(logv), 0, 1);
  }
  return clamp(hablePartial(x * 2.0) * HABLE_INV_W, 0, 1);
}

function applyClaheContrast(s, strength) {
  if (strength <= 1e-5) return s;
  const x = clamp(s, 0, 1);
  // Smooth S-curve local tonal contrast + gentle shadow lift
  const sc = x * x * (3 - 2 * x);
  const lifted = x + (sc - x) * strength + (x * (1 - x) * 0.14 * strength);
  return clamp(lifted, 0, 1);
}

// Scratch LUT for 1D operators (zero per-frame GC churn)
const CHANNEL_LUT = new Uint8Array(256);

export async function loadImageFile(file) {
  if (!file) throw new Error("No image file supplied");
  const name = typeof file.name === "string" && file.name ? file.name : "image.png";
  if (typeof file.size === "number" && file.size > MAX_IMAGE_BYTES) {
    throw new Error(`Image file exceeds 32 MiB limit (${file.size} bytes)`);
  }
  const type = typeof file.type === "string" ? file.type.toLowerCase() : "";
  if (type && !type.startsWith("image/") && !ALLOWED_EXT.test(name)) {
    throw new Error(`Unsupported image type: ${type || name}`);
  }
  if (!type && name && !ALLOWED_EXT.test(name)) {
    throw new Error(`Unsupported image extension: ${name}`);
  }
  if (typeof document === "undefined") {
    throw new Error("loadImageFile requires a browser DOM canvas environment");
  }

  let source = null;
  let srcW = 0;
  let srcH = 0;
  let closeBitmap = false;
  let objectUrl = null;

  try {
    if (typeof createImageBitmap === "function") {
      source = await createImageBitmap(file);
      srcW = source.width;
      srcH = source.height;
      closeBitmap = true;
    } else {
      objectUrl = URL.createObjectURL(file);
      source = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Failed to decode image"));
        img.src = objectUrl;
      });
      srcW = source.naturalWidth || source.width;
      srcH = source.naturalHeight || source.height;
    }

    if (!srcW || !srcH) throw new Error("Decoded image has invalid dimensions");

    const scale = Math.min(1, MAX_W / srcW, MAX_H / srcH);
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Unable to create 2D canvas context");
    ctx.imageSmoothingEnabled = true;
    if ("imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, width, height);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    return { name, width, height, canvas, rgba };
  } finally {
    if (closeBitmap && source && typeof source.close === "function") source.close();
    if (objectUrl && typeof URL !== "undefined") URL.revokeObjectURL(objectUrl);
  }
}

export class CameraFeed {
  constructor() {
    this.active = false;
    this.stream = null;
    this.video = null;
    this.canvas = null;
    this.ctx = null;
    if (typeof document !== "undefined" && typeof document.createElement === "function") {
      this.canvas = document.createElement("canvas");
      this.canvas.width = CAM_W;
      this.canvas.height = CAM_H;
      this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    }
  }

  // "live", "lost" when the camera is gone, "silent" while it sends no pictures, or "off".
  get state() {
    if (!this.active) return "off";
    const track = this.stream?.getVideoTracks?.()[0];
    if (!track) return "live";
    return track.readyState === "ended" ? "lost" : track.muted ? "silent" : "live";
  }

  async toggle() {
    if (this.active || this.stream) {
      if (this.stream && typeof this.stream.getTracks === "function") {
        for (const track of this.stream.getTracks()) {
          try { track.stop(); } catch {}
        }
      }
      if (this.video) {
        try { this.video.pause(); } catch {}
        this.video.srcObject = null;
      }
      this.stream = null;
      this.active = false;
      return { ok: true, active: false };
    }

    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : null;
    if (!md || typeof md.getUserMedia !== "function") {
      return { ok: false, reason: "Camera getUserMedia API unavailable" };
    }

    try {
      const stream = await md.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (!this.video && typeof document !== "undefined") {
        const v = document.createElement("video");
        v.playsInline = true;
        v.muted = true;
        v.autoplay = true;
        this.video = v;
      }
      if (!this.canvas && typeof document !== "undefined") {
        this.canvas = document.createElement("canvas");
        this.canvas.width = CAM_W;
        this.canvas.height = CAM_H;
        this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
      }
      this.stream = stream;
      if (this.video) {
        this.video.srcObject = stream;
        if (typeof this.video.play === "function") {
          try { await this.video.play(); } catch {}
        }
      }
      this.active = true;
      return { ok: true, active: true };
    } catch (err) {
      this.stream = null;
      this.active = false;
      return { ok: false, reason: err && err.message ? err.message : String(err) };
    }
  }

  grabFrame() {
    // A camera that is gone gives black. The last true picture stays instead.
    if (this.state !== "live" || !this.video || !this.ctx || !this.canvas) return null;
    const vw = this.video.videoWidth || 0;
    const vh = this.video.videoHeight || 0;
    if (this.video.readyState < 2 || vw <= 0 || vh <= 0) return null;

    const w = this.canvas.width;
    const h = this.canvas.height;
    const srcAspect = vw / vh;
    const dstAspect = w / h;
    let sx = 0, sy = 0, sw = vw, sh = vh;
    if (srcAspect > dstAspect) {
      sw = vh * dstAspect;
      sx = (vw - sw) * 0.5;
    } else {
      sh = vw / dstAspect;
      sy = (vh - sh) * 0.5;
    }
    this.ctx.drawImage(this.video, sx, sy, sw, sh, 0, 0, w, h);
    const rgba = this.ctx.getImageData(0, 0, w, h).data;
    return { rgba, width: w, height: h, canvas: this.canvas };
  }
}

export function gradeRgbaFrame(srcRgba, width, height, opts = {}) {
  const w = Math.max(0, width | 0);
  const h = Math.max(0, height | 0);
  const totalPx = w * h;
  const out = new Uint8ClampedArray(totalPx * 4);
  if (!srcRgba || totalPx === 0 || srcRgba.length < totalPx * 4) return out;

  const operator = clamp((opts.operator ?? 2) | 0, 0, 4);
  const exposureEv = clamp(Number.isFinite(opts.exposureEv) ? opts.exposureEv : 0, -6, 6);
  const claheClip = clamp(Number.isFinite(opts.claheClip) ? opts.claheClip : 2.0, 0.5, 10);
  const gain = Math.pow(2, exposureEv);
  const contrastStrength = clamp((claheClip - 1.0) / 7.0, 0, 1) * 0.42;

  const byteLen = totalPx * 4;

  // Fast 256-entry LUT path for 1D channel operators (Reinhard, ReinhardExt, ACES, Uncharted2)
  if (operator !== 3) {
    const lut = CHANNEL_LUT;
    for (let i = 0; i < 256; i++) {
      const lin = SRGB_TO_LIN[i] * gain;
      const mapped = evalToneOperator(lin, operator);
      let srgb = LIN_TO_SRGB[clamp((mapped * (LIN_LUT_SIZE - 1) + 0.5) | 0, 0, LIN_LUT_SIZE - 1)] / 255;
      if (contrastStrength > 1e-5) srgb = applyClaheContrast(srgb, contrastStrength);
      lut[i] = clamp(Math.round(srgb * 255), 0, 255);
    }
    for (let i = 0; i < byteLen; i += 4) {
      out[i] = lut[srcRgba[i]];
      out[i + 1] = lut[srcRgba[i + 1]];
      out[i + 2] = lut[srcRgba[i + 2]];
      out[i + 3] = srcRgba[i + 3];
    }
    return out;
  }

  // Authentic AgX 3x3 inset -> precomputed log2+sigmoid LUT -> 3x3 outset path (scalar, zero allocations)
  const useContrast = contrastStrength > 1e-5;
  const cLut = CHANNEL_LUT;
  if (useContrast) {
    for (let i = 0; i < 256; i++) {
      cLut[i] = clamp(Math.round(applyClaheContrast(i / 255, contrastStrength) * 255), 0, 255);
    }
  }
  const agxMaxIdx = AGX_LUT_SIZE - 1;
  const linMaxIdx = LIN_LUT_SIZE - 1;

  for (let i = 0; i < byteLen; i += 4) {
    const r = SRGB_TO_LIN[srcRgba[i]] * gain;
    const g = SRGB_TO_LIN[srcRgba[i + 1]] * gain;
    const b = SRGB_TO_LIN[srcRgba[i + 2]] * gain;

    // AgX inset matrix (subtle crosstalk for filmic highlight roll-off)
    const ir = 0.84247906 * r + 0.07843360 * g + 0.07922375 * b;
    const ig = 0.04232824 * r + 0.87846864 * g + 0.07916613 * b;
    const ib = 0.04237565 * r + 0.07843360 * g + 0.87914297 * b;

    const ri = Math.sqrt(ir > 0 ? ir : 0) * AGX_SCALE;
    const gi = Math.sqrt(ig > 0 ? ig : 0) * AGX_SCALE;
    const bi = Math.sqrt(ib > 0 ? ib : 0) * AGX_SCALE;
    const cr = AGX_CURVE_LUT[ri >= agxMaxIdx ? agxMaxIdx : ri | 0];
    const cg = AGX_CURVE_LUT[gi >= agxMaxIdx ? agxMaxIdx : gi | 0];
    const cb = AGX_CURVE_LUT[bi >= agxMaxIdx ? agxMaxIdx : bi | 0];

    // AgX outset matrix back to display linear
    const or = 1.19687900 * cr - 0.09802088 * cg - 0.09902975 * cb;
    const og = -0.05289685 * cr + 1.15190313 * cg - 0.09896118 * cb;
    const ob = -0.05297163 * cr - 0.09804345 * cg + 1.15107368 * cb;

    let br = LIN_TO_SRGB[or <= 0 ? 0 : or >= 1 ? linMaxIdx : (or * linMaxIdx) | 0];
    let bg = LIN_TO_SRGB[og <= 0 ? 0 : og >= 1 ? linMaxIdx : (og * linMaxIdx) | 0];
    let bb = LIN_TO_SRGB[ob <= 0 ? 0 : ob >= 1 ? linMaxIdx : (ob * linMaxIdx) | 0];
    if (useContrast) {
      br = cLut[br];
      bg = cLut[bg];
      bb = cLut[bb];
    }
    out[i] = br;
    out[i + 1] = bg;
    out[i + 2] = bb;
    out[i + 3] = srcRgba[i + 3];
  }
  return out;
}

export function computeDaVinciScopes(rgba, width, height, cols = 96, bins = 96) {
  const c = Math.max(8, cols | 0);
  const b = Math.max(8, bins | 0);
  const gridLen = c * b;
  const paradeR = new Uint16Array(gridLen);
  const paradeG = new Uint16Array(gridLen);
  const paradeB = new Uint16Array(gridLen);
  const lumaWave = new Uint16Array(gridLen);

  const w = Math.max(0, width | 0);
  const h = Math.max(0, height | 0);
  const totalPx = w * h;
  if (!rgba || totalPx === 0 || rgba.length < totalPx * 4) {
    return {
      paradeR,
      paradeG,
      paradeB,
      lumaWave,
      vecPoints: new Float32Array(0),
      vecStride: 5,
      meanLuma: 0,
      clipPct: 0,
      paradeMax: 1,
      cols: c,
      bins: b,
    };
  }

  // Subsample stride for vectorscope (cap ~1800 crisp samples for 60 FPS)
  const targetVecPts = Math.min(totalPx, 1800);
  const vecStep = Math.max(1, Math.floor(totalPx / targetVecPts));
  const vecCount = Math.ceil(totalPx / vecStep);
  const vecPoints = new Float32Array(vecCount * 5);

  // Column mapping LUT (avoid division in inner loop)
  const colMap = new Uint16Array(w);
  for (let x = 0; x < w; x++) {
    colMap[x] = Math.min(c - 1, ((x * c) / w) | 0);
  }
  const binScale = (b - 1) / 255;

  let lumaSum = 0;
  let clipCount = 0;
  let vecOut = 0;
  let pIdx = 0;
  const inv255 = 1 / 255;
  const invCb = 1 / 1.8556;
  const invCr = 1 / 1.5748;

  for (let y = 0; y < h; y++) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      const o = rowOff + (x << 2);
      const r = rgba[o];
      const g = rgba[o + 1];
      const bl = rgba[o + 2];
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
      lumaSum += luma;
      if (r >= 253 || g >= 253 || bl >= 253) clipCount++;

      const col = colMap[x];
      const br = (r * binScale + 0.5) | 0;
      const bg = (g * binScale + 0.5) | 0;
      const bb = (bl * binScale + 0.5) | 0;
      const by = (luma * binScale + 0.5) | 0;

      paradeR[br * c + col]++;
      paradeG[bg * c + col]++;
      paradeB[bb * c + col]++;
      lumaWave[by * c + col]++;

      if (pIdx % vecStep === 0 && vecOut + 5 <= vecPoints.length) {
        const rn = r * inv255;
        const gn = g * inv255;
        const bn = bl * inv255;
        const yn = luma * inv255;
        vecPoints[vecOut] = (bn - yn) * invCb;
        vecPoints[vecOut + 1] = (rn - yn) * invCr;
        vecPoints[vecOut + 2] = rn;
        vecPoints[vecOut + 3] = gn;
        vecPoints[vecOut + 4] = bn;
        vecOut += 5;
      }
      pIdx++;
    }
  }

  let paradeMax = 1;
  for (let i = 0; i < gridLen; i++) {
    const m = paradeR[i] > paradeG[i]
      ? (paradeR[i] > paradeB[i] ? paradeR[i] : paradeB[i])
      : (paradeG[i] > paradeB[i] ? paradeG[i] : paradeB[i]);
    if (m > paradeMax) paradeMax = m;
  }

  return {
    paradeR,
    paradeG,
    paradeB,
    lumaWave,
    vecPoints: vecOut === vecPoints.length ? vecPoints : vecPoints.subarray(0, vecOut),
    vecStride: 5,
    meanLuma: (lumaSum / totalPx) * inv255,
    clipPct: (clipCount / totalPx) * 100,
    paradeMax,
    cols: c,
    bins: b,
  };
}

export function downloadBlob(blob, filename) {
  if (!blob || typeof document === "undefined" || typeof URL === "undefined") return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "vision-frame.png";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
