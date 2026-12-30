// SPDX-License-Identifier: MIT
// PostIndustrial Canvas 2D Computer Algebra, Radix-2 NTT & Certified Interval Arithmetic Scopes
// Zero-dependency ES2022 · 0px square geometry · Local fonts only

import "../agent-bridge.js";

export const PAL = {
  bed: "#050607",
  stage: "#050607",
  face: "#0e1012",
  raised: "#1b1e21",
  rule: "#303539",
  edge: "#687175",
  ink: "#f3f2eb",
  secondary: "#c5cbcb",
  muted: "#9da7aa",
  signal: "#ff713d",
  info: "#9ccbdb",
  ok: "#9bd8b2",
  warn: "#f6cb73",
  fault: "#ff8176",
  focus: "#f3f2eb",
};

const FONT_COND = '"IBM Plex Sans Condensed", "Inter", sans-serif';
const FONT_SANS = '"Inter", "IBM Plex Sans Condensed", sans-serif';
const FONT_MONO = '"JetBrains Mono", monospace';

// Memory offsets of the algebra module
const OFF = {
  NT_FACT: 1024, NT_MR: 1152, NT_CRT: 1280, NT_RHO: 1344,
  NTT_A: 4096, NTT_B: 4224, NTT_FA: 4352, NTT_FB: 4480, NTT_CONV: 4608, NTT_NAIVE: 4736,
  NTT_GF_POLY: 4864, NTT_GF_ROOTS: 4896, NTT_LAG_X: 4928, NTT_LAG_Y: 4960, NTT_LAG_C: 4992, NTT_SH_X: 5024,
  SYM_CURVE: 8192, SYM_TCOEF: 9728, SYM_AST: 16384,
  IV_HIST: 24576, IV_BOXES: 24832, IV_PRUNED: 27200,
};

const G = {
  NT_PRESET: 16, NT_N: 17, NT_IS_PRIME: 18, NT_IS_CARM: 19, NT_WITNESS: 20, NT_NFACT: 21, NT_PROD_OK: 22,
  NT_GCD_A: 23, NT_GCD_B: 24, NT_GCD_G: 25, NT_GCD_X: 26, NT_GCD_Y: 27, NT_BEZ_OK: 28,
  NT_CRT_X: 29, NT_CRT_M: 30, NT_CRT_OK: 31, NT_TS_P: 32, NT_TS_A: 33, NT_TS_R: 34, NT_TS_OK: 35,
  NT_RHO_LEN: 39,
  NTT_PRESET: 40, NTT_N: 41, NTT_CONV_OK: 42, NTT_RT_OK: 43, NTT_GF_P: 44, NTT_NROOTS: 45,
  NTT_ROOTS_OK: 46, NTT_LAG_OK: 47, NTT_SH_K: 48, NTT_SH_N: 49, NTT_SH_ACT: 50, NTT_SH_OK: 51,
  NTT_SH_COMMIT: 52,
  SYM_PRESET: 64, SYM_ORDER: 65, SYM_X0: 66, SYM_Y0: 67, SYM_FX0: 68, SYM_DF_SYM: 69, SYM_DF_FD: 70,
  SYM_FD_ERR: 71, SYM_FD_OK: 72, SYM_TRMSE: 73, SYM_HXX: 74, SYM_HXY: 75, SYM_HYX: 76, SYM_HYY: 77,
  SYM_SCH_ERR: 78, SYM_SCH_OK: 79, SYM_NODES: 80,
  IV_PRESET: 88, IV_NSTEPS: 89, IV_SPLITS: 90, IV_RLO: 91, IV_RHI: 92, IV_RWIDTH: 93, IV_BROUWER: 94,
  IV_HIST_N: 95, IV_FLO: 96, IV_FHI: 97, IV_BX: 98, IV_BY: 99, IV_ACTIVE: 100, IV_PRUNED: 101,
  IV_CERT_OK: 102, IV_SURF: 103,
};

const SYM_NAMES = ["sin(x)·exp(-0.2x)", "ln(1 + x^2)", "x^3 - 3x + 1"];
const SYM_DERIVS = ["(cos x - 0.2 sin x)e^(-0.2x)", "2x / (1 + x^2)", "3x^2 - 3"];
const AST_OP_LABEL = ["C", "x", "y", "+", "-", "*", "/", "sin", "cos", "exp", "ln", "neg"];
const IV_FN_NAMES = ["x^3 - 3x + 1", "cos(x) - x", "x^2 - 2"];
const IV_SURF_NAMES = ["Rosenbrock", "Himmelblau"];
const DEFAULT_MR_BASES = [2, 3, 5, 7, 11, 13];

// Calibrated Field Signals thermal LUT (obsidian -> slate -> steel-ice -> amber -> signal-orange)
const FIELD_STOPS = [
  [0.00, 5, 6, 7],
  [0.20, 16, 26, 36],
  [0.45, 42, 76, 98],
  [0.68, 128, 174, 192],
  [0.86, 214, 172, 92],
  [1.00, 232, 102, 54],
];

const FIELD_LUT = new Array(256);
for (let i = 0; i < 256; i++) {
  const t = i / 255;
  let s0 = FIELD_STOPS[0];
  let s1 = FIELD_STOPS[FIELD_STOPS.length - 1];
  for (let k = 0; k < FIELD_STOPS.length - 1; k++) {
    if (t >= FIELD_STOPS[k][0] && t <= FIELD_STOPS[k + 1][0]) {
      s0 = FIELD_STOPS[k];
      s1 = FIELD_STOPS[k + 1];
      break;
    }
  }
  const f = (t - s0[0]) / Math.max(1e-6, s1[0] - s0[0]);
  const r = Math.round(s0[1] + (s1[1] - s0[1]) * f);
  const g = Math.round(s0[2] + (s1[2] - s0[2]) * f);
  const b = Math.round(s0[3] + (s1[3] - s0[3]) * f);
  FIELD_LUT[i] = `rgb(${r},${g},${b})`;
}

const fin = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
const clamp = (v, lo, hi) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return n < lo ? lo : n > hi ? hi : n;
};
const px = (v) => Math.round(fin(v, 0)) + 0.5;
const hex32 = (v) => "0x" + ((fin(v, 0) >>> 0).toString(16).padStart(8, "0"));

function hexAlpha(hex, a) {
  if (!hex || hex[0] !== "#" || hex.length !== 7) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
}

function fieldColor(t) {
  return FIELD_LUT[clamp(Math.round(clamp(t, 0, 1) * 255), 0, 255)];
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

function fitText(ctx, text, maxW) {
  if (text == null || maxW <= 6) return "";
  const s = String(text);
  if (ctx.measureText(s).width <= maxW) return s;
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(s.slice(0, mid) + "…").width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? s.slice(0, lo) + "…" : "";
}

function fmtSci(v) {
  const n = Math.abs(fin(v, 0));
  if (n === 0) return "0";
  if (n < 1e-3 || n >= 1e5) return fin(v, 0).toExponential(1);
  return fin(v, 0).toFixed(4);
}

function fmtCompactInt(v) {
  const n = Math.round(fin(v, 0));
  if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(2) + "B";
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(2) + "M";
  return String(n);
}

function drawHeaderBar(ctx, w, title, compactTitle, badges = []) {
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

  const narrow = w < 580;
  const label = narrow && compactTitle ? compactTitle : title;
  ctx.font = `600 ${narrow ? 10 : 11}px ${FONT_COND}`;
  const titleW = Math.ceil(ctx.measureText(label).width);

  let rx = w - 6;
  ctx.font = `600 ${narrow ? 8 : 8.8}px ${FONT_MONO}`;
  const minLeft = Math.min(w - 16, Math.max(narrow ? 110 : 210, Math.min(titleW + 18, w * 0.56)));
  const drawnBadges = [];
  for (let i = badges.length - 1; i >= 0; i--) {
    const b = badges[i];
    if (!b || !b.text) continue;
    const tw = Math.ceil(ctx.measureText(b.text).width);
    const bw = tw + (narrow ? 8 : 10);
    if (rx - bw < minLeft) break;
    const bx = Math.round(rx - bw);
    drawnBadges.push({ b, bx, bw });
    rx = bx - 5;
  }

  ctx.font = `600 ${narrow ? 10 : 11}px ${FONT_COND}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, label, Math.max(36, rx - 14)), 10, hh * 0.5 + 0.5);

  ctx.font = `600 ${narrow ? 8 : 8.8}px ${FONT_MONO}`;
  for (const { b, bx, bw } of drawnBadges) {
    ctx.fillStyle = b.bg || PAL.bed;
    ctx.fillRect(bx, 4, bw, hh - 8);
    ctx.strokeStyle = b.border || PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, 4.5, bw - 1, hh - 9);
    ctx.fillStyle = b.color || PAL.secondary;
    ctx.textAlign = "center";
    ctx.fillText(b.text, bx + bw * 0.5, hh * 0.5 + 0.5);
  }
  return hh;
}

function drawPlate(ctx, x, y, w, h, title, rightText = "", rightColor = PAL.muted, borderCol = PAL.rule) {
  const rx = Math.round(fin(x));
  const ry = Math.round(fin(y));
  const rw = Math.max(12, Math.round(fin(w, 12)));
  const rh = Math.max(12, Math.round(fin(h, 12)));
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

  const th = title || rightText ? 18 : 0;
  if (th) {
    ctx.fillStyle = PAL.face;
    ctx.fillRect(rx + 1, ry + 1, rw - 2, th);
    ctx.strokeStyle = PAL.rule;
    ctx.beginPath();
    ctx.moveTo(rx + 1, ry + th + 0.5);
    ctx.lineTo(rx + rw - 1, ry + th + 0.5);
    ctx.stroke();

    ctx.textBaseline = "middle";
    let rightW = 0;
    let drawRight = false;
    if (rightText && rw >= 136) {
      ctx.font = `600 8.2px ${FONT_MONO}`;
      rightW = Math.ceil(ctx.measureText(rightText).width);
      if (rightW < rw * 0.52) drawRight = true;
    }
    if (title) {
      ctx.font = `600 9.2px ${FONT_COND}`;
      const maxTitleW = Math.max(20, rw - 14 - (drawRight ? rightW + 10 : 0));
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "left";
      ctx.fillText(fitText(ctx, title, maxTitleW), rx + 7, ry + th * 0.5 + 1);
    }
    if (drawRight) {
      ctx.font = `600 8.2px ${FONT_MONO}`;
      ctx.fillStyle = rightColor;
      ctx.textAlign = "right";
      ctx.fillText(rightText, rx + rw - 7, ry + th * 0.5 + 1);
    }
  }
  return {
    x: rx,
    y: ry,
    w: rw,
    h: rh,
    innerX: rx + 1,
    innerY: ry + th + 1,
    innerW: Math.max(8, rw - 2),
    innerH: Math.max(8, rh - th - 2),
  };
}

function drawTag(ctx, x, y, text, color = PAL.ink, bg = PAL.bed, border = PAL.rule, align = "left", h = 14) {
  ctx.font = `600 8px ${FONT_MONO}`;
  const tw = Math.ceil(ctx.measureText(text).width);
  const bw = tw + 8;
  const bx = align === "right" ? x - bw : align === "center" ? x - bw * 0.5 : x;
  const rx = Math.round(fin(bx));
  const ry = Math.round(fin(y));
  ctx.fillStyle = bg;
  ctx.fillRect(rx, ry, bw, h);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, bw - 1, h - 1);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, rx + bw * 0.5, ry + h * 0.5 + 0.5);
  return { x: rx, y: ry, w: bw, h };
}

function drawGrid(ctx, x, y, w, h, cols, rows) {
  ctx.strokeStyle = hexAlpha(PAL.rule, 0.5);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < cols; i++) {
    const gx = px(x + (i / cols) * w);
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
  }
  for (let j = 1; j < rows; j++) {
    const gy = px(y + (j / rows) * h);
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
  }
  ctx.stroke();
}

function drawPolyRing(ctx, cx, cy, r, sides = 32, dashed = false) {
  if (r <= 1) return;
  ctx.save();
  if (dashed) ctx.setLineDash([3, 3]);
  ctx.beginPath();
  for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2 - Math.PI * 0.5;
    const vx = fin(cx + Math.cos(a) * r);
    const vy = fin(cy + Math.sin(a) * r);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.stroke();
  if (dashed) ctx.setLineDash([]);
  ctx.restore();
}

function drawPolyline(ctx, pts, color, width = 1.4, dashed = false) {
  if (!pts || pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (dashed) ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(fin(pts[0][0]), fin(pts[0][1]));
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(fin(pts[i][0]), fin(pts[i][1]));
  }
  ctx.stroke();
  if (dashed) ctx.setLineDash([]);
  ctx.restore();
}

function drawSquareNode(ctx, cx, cy, halfSize, fill, stroke = null, strokeW = 1) {
  const s = Math.max(1, halfSize);
  const rx = Math.round(fin(cx - s));
  const ry = Math.round(fin(cy - s));
  const sz = Math.max(2, Math.round(s * 2));
  ctx.fillStyle = fill;
  ctx.fillRect(rx, ry, sz, sz);
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeW;
    ctx.strokeRect(rx + 0.5, ry + 0.5, sz - 1, sz - 1);
  }
}

function getWasmViews(state) {
  if (!state || !state.memory || !Number.isFinite(state.basePtr)) return null;
  const buf = state.memory.buffer || state.memory;
  const bp = state.basePtr | 0;
  if (bp < 0 || bp + 512 > buf.byteLength) return null;
  return {
    buf,
    bp,
    u: new Uint32Array(buf, bp, 128),
    i32: new Int32Array(buf, bp, 128),
    f: new Float32Array(buf, bp, 128),
    u32At: (off, len) => (bp + off + len * 4 <= buf.byteLength ? new Uint32Array(buf, bp + off, len) : new Uint32Array(len)),
    f32At: (off, len) => (bp + off + len * 4 <= buf.byteLength ? new Float32Array(buf, bp + off, len) : new Float32Array(len)),
  };
}

// ============================================================================
// STAGE 1: BIGINT / NUMBER THEORY
// ============================================================================
function modPow(base, exp, mod) {
  let b = BigInt(base) % BigInt(mod);
  let e = BigInt(exp);
  const m = BigInt(mod);
  let r = 1n;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return Number(r);
}

function buildNtFallback() {
  const n = 561;
  const facts = [3, 11, 17];
  const mr = DEFAULT_MR_BASES.map((base) => {
    // 560 = 16 * 35
    const x0 = modPow(base, 35, n);
    let x = x0;
    let pass = x === 1 || x === n - 1;
    for (let r = 1; r < 4 && !pass; r++) {
      x = modPow(x, 2, n);
      if (x === n - 1) pass = true;
    }
    return { base, x0, xf: x, pass };
  });
  // Synthetic Pollard's Rho orbit mod 561 with visible tail + cycle loop
  const rho = [];
  let t = 2;
  let h = 2;
  for (let i = 0; i < 12; i++) {
    t = (t * t + 1) % n;
    h = (h * h + 1) % n;
    h = (h * h + 1) % n;
    rho.push({ x: t, y: h });
  }
  return {
    n,
    isPrime: false,
    isCarm: true,
    witness: 2,
    facts,
    mr,
    prodOk: true,
    gcdA: 561, gcdB: 355, gcdG: 1, gcdX: 81, gcdY: -128, bezOk: true,
    crt: [[3, 11], [7, 13], [7, 17]],
    crtX: 542, crtM: 2431, crtOk: true,
    tsP: 97, tsA: 88, tsR: 66, tsOk: true,
    rho,
  };
}

function normalizeNtState(state) {
  const s = state || {};
  const wv = getWasmViews(s);
  if (wv) {
    const u = wv.u;
    const iv = wv.i32;
    const n = u[G.NT_N] || 561;
    const nf = clamp(u[G.NT_NFACT], 0, 32) | 0;
    const fArr = Array.from(wv.u32At(OFF.NT_FACT, nf));
    const mrRaw = wv.u32At(OFF.NT_MR, 24);
    const mr = [];
    for (let i = 0; i < 6; i++) {
      mr.push({
        base: mrRaw[i * 4] || DEFAULT_MR_BASES[i],
        x0: mrRaw[i * 4 + 1],
        xf: mrRaw[i * 4 + 2],
        pass: mrRaw[i * 4 + 3] !== 0,
      });
    }
    const crtRaw = wv.u32At(OFF.NT_CRT, 6);
    const crt = [
      [crtRaw[0], crtRaw[1]],
      [crtRaw[2], crtRaw[3]],
      [crtRaw[4], crtRaw[5]],
    ];
    const rhoLen = clamp(u[G.NT_RHO_LEN], 0, 32) | 0;
    const rhoRaw = wv.u32At(OFF.NT_RHO, rhoLen * 2);
    const rho = [];
    for (let i = 0; i < rhoLen; i++) {
      rho.push({ x: rhoRaw[i * 2], y: rhoRaw[i * 2 + 1] });
    }
    return {
      n,
      isPrime: u[G.NT_IS_PRIME] !== 0,
      isCarm: u[G.NT_IS_CARM] !== 0,
      witness: u[G.NT_WITNESS],
      facts: fArr,
      mr,
      prodOk: u[G.NT_PROD_OK] !== 0,
      gcdA: u[G.NT_GCD_A], gcdB: u[G.NT_GCD_B], gcdG: u[G.NT_GCD_G],
      gcdX: iv[G.NT_GCD_X], gcdY: iv[G.NT_GCD_Y], bezOk: u[G.NT_BEZ_OK] !== 0,
      crt, crtX: u[G.NT_CRT_X], crtM: u[G.NT_CRT_M], crtOk: u[G.NT_CRT_OK] !== 0,
      tsP: u[G.NT_TS_P], tsA: u[G.NT_TS_A], tsR: u[G.NT_TS_R], tsOk: u[G.NT_TS_OK] !== 0,
      rho,
      hoverOrbit: Number.isInteger(s.hoverOrbit) ? s.hoverOrbit : -1,
    };
  }
  const fb = buildNtFallback();
  return {
    n: fin(s.n, fb.n),
    isPrime: s.isPrime ?? fb.isPrime,
    isCarm: s.isCarm ?? fb.isCarm,
    witness: fin(s.witness, fb.witness),
    facts: Array.isArray(s.facts) ? s.facts : fb.facts,
    mr: Array.isArray(s.mr) ? s.mr : fb.mr,
    prodOk: s.prodOk ?? fb.prodOk,
    gcdA: fin(s.gcdA, fb.gcdA), gcdB: fin(s.gcdB, fb.gcdB), gcdG: fin(s.gcdG, fb.gcdG),
    gcdX: fin(s.gcdX, fb.gcdX), gcdY: fin(s.gcdY, fb.gcdY), bezOk: s.bezOk ?? fb.bezOk,
    crt: Array.isArray(s.crt) ? s.crt : fb.crt,
    crtX: fin(s.crtX, fb.crtX), crtM: fin(s.crtM, fb.crtM), crtOk: s.crtOk ?? fb.crtOk,
    tsP: fin(s.tsP, fb.tsP), tsA: fin(s.tsA, fb.tsA), tsR: fin(s.tsR, fb.tsR), tsOk: s.tsOk ?? fb.tsOk,
    rho: Array.isArray(s.rho) ? s.rho : fb.rho,
    hoverOrbit: Number.isInteger(s.hoverOrbit) ? s.hoverOrbit : -1,
  };
}

export function drawBigIntNtStage(ctx, w, h, state = {}) {
  const W = Math.max(240, Math.round(fin(w, 1200)));
  const H = Math.max(240, Math.round(fin(h, 540)));
  const narrow = W < 580;
  const pad = narrow ? 5 : 8;
  const ptr = getPointer(state);
  const s = normalizeNtState(state);
  const orbitHits = [];

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const sealText = s.isPrime ? "PRIME" : (s.isCarm ? "CARMICHAEL" : "COMPOSITE");
  const sealCol = s.isPrime ? PAL.ok : (s.isCarm ? PAL.warn : PAL.info);
  const certsOk = s.prodOk && s.bezOk && s.crtOk && s.tsOk;

  const hh = drawHeaderBar(
    ctx,
    W,
    `01 · BIGINT NUMBER THEORY · POLLARD RHO · MILLER-RABIN · BÉZOUT · CRT`,
    `01 NUMBER THEORY · n=${fmtCompactInt(s.n)}`,
    [
      { text: `n=${s.n}`, color: PAL.ink, border: PAL.rule },
      { text: sealText, color: sealCol, bg: hexAlpha(sealCol, 0.14), border: sealCol },
      { text: certsOk ? "4/4 CERT OK" : "CHECK", color: certsOk ? PAL.ok : PAL.fault, border: certsOk ? PAL.ok : PAL.fault },
    ],
  );

  const bodyY = hh + pad;
  const bodyW = W - pad * 2;
  const bodyH = Math.max(180, H - bodyY - pad);

  let leftRect, mrRect, ledRect;
  if (narrow) {
    const oH = Math.round(bodyH * 0.42);
    const mH = Math.round(bodyH * 0.25);
    const lH = Math.max(82, bodyH - oH - mH - pad * 2);
    leftRect = { x: pad, y: bodyY, w: bodyW, h: oH };
    mrRect = { x: pad, y: bodyY + oH + pad, w: bodyW, h: mH };
    ledRect = { x: pad, y: bodyY + oH + mH + pad * 2, w: bodyW, h: lH };
  } else {
    const lw = Math.round(bodyW * 0.49);
    const rw = bodyW - lw - pad;
    const mH = Math.round(bodyH * 0.43);
    const lH = bodyH - mH - pad;
    leftRect = { x: pad, y: bodyY, w: lw, h: bodyH };
    mrRect = { x: pad + lw + pad, y: bodyY, w: rw, h: mH };
    ledRect = { x: pad + lw + pad, y: bodyY + mH + pad, w: rw, h: lH };
  }

  // ---- LEFT PANE: POLLARD'S RHO CYCLE-FINDING ORBIT ----
  const rhoPlate = drawPlate(
    ctx,
    leftRect.x,
    leftRect.y,
    leftRect.w,
    leftRect.h,
    narrow ? "POLLARD RHO ORBIT (MOD n)" : "POLLARD'S RHO CYCLE-FINDING ORBIT (Z/nZ)",
    s.rho.length > 0 ? `${s.rho.length} STEPS · mod ${fmtCompactInt(s.n)}` : "PRIME MODULUS",
    s.isPrime ? PAL.ok : PAL.signal,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(rhoPlate.innerX, rhoPlate.innerY, rhoPlate.innerW, rhoPlate.innerH);
  ctx.clip();

  const footH = narrow ? 18 : 22;
  const legH = 15;
  const plotX = rhoPlate.innerX + 4;
  const plotY = rhoPlate.innerY + legH;
  const plotW = Math.max(40, rhoPlate.innerW - 8);
  const plotH = Math.max(40, rhoPlate.innerH - legH - footH - 2);
  drawGrid(ctx, plotX, plotY, plotW, plotH, 6, 4);

  const cx = plotX + plotW * 0.5;
  const cy = plotY + plotH * 0.5;
  const outerR = Math.max(20, Math.min(plotW * 0.41, plotH * 0.43));
  const innerR = outerR * 0.64;

  // Crisp 32-gon modular rings + cardinal ticks
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  drawPolyRing(ctx, cx, cy, outerR, 32, false);
  ctx.strokeStyle = hexAlpha(PAL.info, 0.35);
  drawPolyRing(ctx, cx, cy, innerR, 32, true);

  for (let t = 0; t < 16; t++) {
    const a = (t / 16) * Math.PI * 2 - Math.PI * 0.5;
    const major = t % 4 === 0;
    const len = major ? 6 : 3;
    ctx.strokeStyle = major ? PAL.edge : PAL.rule;
    ctx.beginPath();
    ctx.moveTo(fin(cx + Math.cos(a) * (outerR + 1)), fin(cy + Math.sin(a) * (outerR + 1)));
    ctx.lineTo(fin(cx + Math.cos(a) * (outerR + 1 + len)), fin(cy + Math.sin(a) * (outerR + 1 + len)));
    ctx.stroke();
  }

  // Cardinal modular labels
  if (!narrow && outerR >= 48) {
    ctx.font = `500 7.8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("0", cx, cy - outerR - 11);
    ctx.fillText(fmtCompactInt(Math.floor(s.n * 0.5)), cx, cy + outerR + 11);
    ctx.textAlign = "left";
    ctx.fillText(fmtCompactInt(Math.floor(s.n * 0.25)), cx + outerR + 9, cy);
    ctx.textAlign = "right";
    ctx.fillText(fmtCompactInt(Math.floor(s.n * 0.75)), cx - outerR - 9, cy);
  }

  // Build orbit vertices (live WASM rho steps, or prime residue witnesses when rhoLen == 0)
  const nodes = [];
  if (s.rho.length > 0) {
    const len = s.rho.length;
    for (let i = 0; i < len; i++) {
      const xv = fin(s.rho[i].x, 0);
      const yv = fin(s.rho[i].y, 0);
      const ax = (xv / Math.max(1, s.n)) * Math.PI * 2 - Math.PI * 0.5;
      const ay = (yv / Math.max(1, s.n)) * Math.PI * 2 - Math.PI * 0.5;
      const rx = outerR * (0.84 + 0.16 * (i / Math.max(1, len - 1)));
      const ry = innerR * (0.82 + 0.18 * (i / Math.max(1, len - 1)));
      nodes.push({
        idx: i,
        val: xv,
        hare: yv,
        tx: fin(cx + Math.cos(ax) * rx),
        ty: fin(cy + Math.sin(ax) * rx),
        hx: fin(cx + Math.cos(ay) * ry),
        hy: fin(cy + Math.sin(ay) * ry),
      });
    }
  } else {
    // Irreducible prime: show the 6 Miller-Rabin base residue orbits a^d mod n on the ring
    for (let i = 0; i < s.mr.length; i++) {
      const val = fin(s.mr[i].x0, s.mr[i].base);
      const a = (val / Math.max(1, s.n)) * Math.PI * 2 - Math.PI * 0.5;
      nodes.push({
        idx: i,
        val,
        hare: fin(s.mr[i].xf, 1),
        tx: fin(cx + Math.cos(a) * outerR * 0.92),
        ty: fin(cy + Math.sin(a) * outerR * 0.92),
        hx: fin(cx + Math.cos(a) * innerR * 0.85),
        hy: fin(cy + Math.sin(a) * innerR * 0.85),
        primeMode: true,
      });
    }
  }

  // Detect cycle boundary (repeated residue or final third / collision closure)
  let cycleStart = Math.max(0, Math.floor(nodes.length * 0.6));
  if (nodes.length >= 2 && !nodes[0].primeMode) {
    const seen = new Map();
    let found = -1;
    for (let i = 0; i < nodes.length; i++) {
      if (seen.has(nodes[i].val)) {
        found = seen.get(nodes[i].val);
        break;
      }
      seen.set(nodes[i].val, i);
    }
    cycleStart = found >= 0 ? found : Math.max(0, nodes.length - Math.max(2, Math.ceil(nodes.length * 0.35)));
  }

  // Draw tortoise-hare collision chords
  for (let i = 0; i < nodes.length; i++) {
    const nd = nodes[i];
    const isLast = i === nodes.length - 1 && !nd.primeMode;
    ctx.strokeStyle = isLast ? PAL.signal : hexAlpha(PAL.rule, 0.75);
    ctx.lineWidth = isLast ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(nd.tx, nd.ty);
    ctx.lineTo(nd.hx, nd.hy);
    ctx.stroke();
  }

  // Draw tail edges (#9ccbdb) and detected cycle loop (#ff713d)
  if (nodes.length >= 2) {
    for (let i = 0; i < nodes.length - 1; i++) {
      const inCycle = !nodes[0].primeMode && i >= cycleStart;
      ctx.strokeStyle = nodes[0].primeMode ? hexAlpha(PAL.ok, 0.55) : (inCycle ? PAL.signal : PAL.info);
      ctx.lineWidth = inCycle ? 1.8 : 1.3;
      ctx.beginPath();
      ctx.moveTo(nodes[i].tx, nodes[i].ty);
      ctx.lineTo(nodes[i + 1].tx, nodes[i + 1].ty);
      ctx.stroke();
    }
    // Close cycle loop visually on last -> cycleStart when composite
    if (!nodes[0].primeMode) {
      const last = nodes[nodes.length - 1];
      const back = nodes[cycleStart];
      ctx.save();
      ctx.strokeStyle = PAL.signal;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(last.tx, last.ty);
      ctx.lineTo(back.tx, back.ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  } else if (nodes.length === 1 && !nodes[0].primeMode) {
    // Single-step immediate collision chord highlighted in signal
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    ctx.lineTo(nodes[0].tx, nodes[0].ty);
    ctx.lineTo(nodes[0].hx, nodes[0].hy);
    ctx.stroke();
  }

  // Hit-test & draw machined square vertices
  let hovIdx = s.hoverOrbit;
  const hitPad = 8;
  for (let i = 0; i < nodes.length; i++) {
    const nd = nodes[i];
    const hit = { idx: nd.idx, val: nd.val, x: Math.round(nd.tx - hitPad), y: Math.round(nd.ty - hitPad), w: hitPad * 2, h: hitPad * 2 };
    orbitHits.push(hit);
    if (inRect(ptr, hit)) hovIdx = i;
  }
  if (hovIdx < 0 && nodes.length > 0) hovIdx = nodes.length - 1;

  for (let i = 0; i < nodes.length; i++) {
    const nd = nodes[i];
    const isHov = i === hovIdx;
    const inCycle = !nd.primeMode && i >= cycleStart;
    // Hare square marker
    drawSquareNode(ctx, nd.hx, nd.hy, isHov ? 3 : 2, hexAlpha(PAL.info, 0.75), PAL.bed, 1);
    // Tortoise square marker
    const col = nd.primeMode ? PAL.ok : (inCycle ? PAL.signal : PAL.info);
    drawSquareNode(ctx, nd.tx, nd.ty, isHov ? 4.5 : 3, col, isHov ? PAL.focus : PAL.bed, 1);
  }

  // Center readout badge for prime vs composite
  if (s.isPrime) {
    drawTag(ctx, cx, cy - 7, "IRREDUCIBLE PRIME", PAL.ok, PAL.face, PAL.ok, "center", 14);
  } else if (outerR >= 44) {
    const fStr = s.facts.slice(0, 3).join("×");
    drawTag(ctx, cx, cy - 7, `f: ${fStr}`, PAL.secondary, PAL.face, PAL.rule, "center", 14);
  }

  // Legend top strip inside plate
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const ly = rhoPlate.innerY + 8;
  ctx.fillStyle = PAL.info;
  ctx.fillRect(rhoPlate.innerX + 6, ly - 3, 6, 6);
  ctx.fillStyle = PAL.muted;
  ctx.fillText(s.isPrime ? "MR ORBIT" : "TAIL x_i", rhoPlate.innerX + 16, ly);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(rhoPlate.innerX + 74, ly - 3, 6, 6);
  ctx.fillStyle = PAL.muted;
  ctx.fillText(s.isPrime ? "NO CYCLE" : "CYCLE LOOP", rhoPlate.innerX + 84, ly);

  // Hovered step footer bar
  const fy = rhoPlate.innerY + rhoPlate.innerH - footH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(rhoPlate.innerX, fy, rhoPlate.innerW, footH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(rhoPlate.innerX, px(fy));
  ctx.lineTo(rhoPlate.innerX + rhoPlate.innerW, px(fy));
  ctx.stroke();

  const activeNode = nodes[hovIdx] || null;
  ctx.font = `600 8.3px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const stepTxt = activeNode
    ? (activeNode.primeMode
      ? `base a=${s.mr[activeNode.idx]?.base ?? 2}  a^d=${activeNode.val}  fin=${activeNode.hare}`
      : `step ${activeNode.idx}  x_${activeNode.idx}=${activeNode.val}  y_${activeNode.idx}=${activeNode.hare}  |Δ|=${Math.abs(activeNode.val - activeNode.hare)}`)
    : `n = ${s.n}`;
  ctx.fillText(fitText(ctx, stepTxt, rhoPlate.innerW - 12), rhoPlate.innerX + 7, fy + footH * 0.5 + 0.5);
  ctx.restore();

  // ---- RIGHT TOP PANE: DETERMINISTIC MILLER-RABIN WITNESS MATRIX ----
  const mrPlate = drawPlate(
    ctx,
    mrRect.x,
    mrRect.y,
    mrRect.w,
    mrRect.h,
    narrow ? "MILLER-RABIN WITNESSES" : "DETERMINISTIC MILLER-RABIN WITNESS MATRIX",
    sealText,
    sealCol,
    s.isPrime ? PAL.ok : PAL.rule,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(mrPlate.innerX, mrPlate.innerY, mrPlate.innerW, mrPlate.innerH);
  ctx.clip();

  const mrPad = 5;
  const cols = narrow ? 6 : 3;
  const rows = narrow ? 1 : 2;
  const sealRowH = narrow ? 0 : 20;
  const gridX = mrPlate.innerX + mrPad;
  const gridY = mrPlate.innerY + mrPad;
  const gridW = Math.max(40, mrPlate.innerW - mrPad * 2);
  const gridH = Math.max(24, mrPlate.innerH - mrPad * 2 - sealRowH);
  const tileGap = narrow ? 3 : 5;
  const tw = (gridW - tileGap * (cols - 1)) / cols;
  const th = (gridH - tileGap * (rows - 1)) / rows;

  for (let i = 0; i < 6; i++) {
    const m = s.mr[i] || { base: DEFAULT_MR_BASES[i], x0: 1, xf: 1, pass: true };
    const col = i % cols;
    const row = Math.floor(i / cols);
    const tx = Math.round(gridX + col * (tw + tileGap));
    const ty = Math.round(gridY + row * (th + tileGap));
    const rw = Math.max(18, Math.round(tw));
    const rh = Math.max(18, Math.round(th));
    const isWit = !m.pass;
    const colA = isWit ? PAL.fault : PAL.ok;

    ctx.fillStyle = hexAlpha(colA, isWit ? 0.14 : 0.08);
    ctx.fillRect(tx, ty, rw, rh);
    ctx.strokeStyle = isWit ? PAL.fault : hexAlpha(PAL.ok, 0.55);
    ctx.lineWidth = 1;
    ctx.strokeRect(tx + 0.5, ty + 0.5, rw - 1, rh - 1);
    ctx.fillStyle = colA;
    ctx.fillRect(tx, ty, 2, rh);

    ctx.textBaseline = "middle";
    if (narrow) {
      ctx.font = `600 8px ${FONT_MONO}`;
      ctx.fillStyle = PAL.ink;
      ctx.textAlign = "center";
      ctx.fillText(`a=${m.base}`, tx + rw * 0.5, ty + rh * 0.32);
      ctx.font = `600 7.4px ${FONT_MONO}`;
      ctx.fillStyle = colA;
      ctx.fillText(isWit ? "WIT" : "PASS", tx + rw * 0.5, ty + rh * 0.72);
    } else {
      ctx.font = `600 9px ${FONT_MONO}`;
      ctx.fillStyle = PAL.ink;
      ctx.textAlign = "left";
      ctx.fillText(`a = ${m.base}`, tx + 7, ty + 11);
      ctx.font = `600 7.8px ${FONT_MONO}`;
      ctx.fillStyle = colA;
      ctx.textAlign = "right";
      ctx.fillText(isWit ? "WITNESS" : "PASS", tx + rw - 6, ty + 11);
      if (rh >= 38) {
        ctx.font = `500 8px ${FONT_MONO}`;
        ctx.fillStyle = PAL.muted;
        ctx.textAlign = "left";
        ctx.fillText(fitText(ctx, `a^d=${m.x0}`, rw - 12), tx + 7, ty + 25);
        if (rh >= 50) {
          ctx.fillText(fitText(ctx, `fin=${m.xf}`, rw - 12), tx + 7, ty + 37);
        }
      }
    }
  }

  if (!narrow) {
    const sy = mrPlate.innerY + mrPlate.innerH - sealRowH;
    ctx.fillStyle = PAL.face;
    ctx.fillRect(mrPlate.innerX, sy, mrPlate.innerW, sealRowH);
    ctx.strokeStyle = PAL.rule;
    ctx.beginPath();
    ctx.moveTo(mrPlate.innerX, px(sy));
    ctx.lineTo(mrPlate.innerX + mrPlate.innerW, px(sy));
    ctx.stroke();

    const sealNote = s.isPrime
      ? `ALL 6 BASES PASS · CERTIFIED PRIME`
      : (s.isCarm ? `CARMICHAEL PSEUDOPRIME · WIT a=${s.witness}` : `COMPOSITE · WITNESS a=${s.witness}`);
    ctx.font = `600 8.2px ${FONT_MONO}`;
    ctx.fillStyle = sealCol;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, sealNote, mrPlate.innerW - 76), mrPlate.innerX + 7, sy + sealRowH * 0.5 + 0.5);
    drawTag(ctx, mrPlate.innerX + mrPlate.innerW - 6, sy + 3, sealText, sealCol, hexAlpha(sealCol, 0.14), sealCol, "right", 14);
  }
  ctx.restore();

  // ---- RIGHT BOTTOM PANE: 4-ROW EXACT CERTIFICATE LEDGER ----
  const ledPlate = drawPlate(
    ctx,
    ledRect.x,
    ledRect.y,
    ledRect.w,
    ledRect.h,
    narrow ? "EXACT CERTIFICATE LEDGER" : "FACTORIZATION · BÉZOUT · CRT · TONELLI-SHANKS LEDGER",
    certsOk ? "4/4 VERIFIED" : "FAULT",
    certsOk ? PAL.ok : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(ledPlate.innerX, ledPlate.innerY, ledPlate.innerW, ledPlate.innerH);
  ctx.clip();

  const factExpr = s.facts.length > 0 ? `${s.facts.join(" × ")} = ${s.n}` : `${s.n} (prime)`;
  const crtExpr = s.crt.map(([r, m]) => `${r}(mod ${m})`).join(", ") + ` ⇒ x=${s.crtX} (mod ${s.crtM})`;
  const rowsData = [
    { tag: "FACTOR", expr: factExpr, ok: s.prodOk, badge: s.prodOk ? "OK" : "ERR" },
    { tag: "BÉZOUT", expr: `${s.gcdA}·(${s.gcdX}) + ${s.gcdB}·(${s.gcdY}) = ${s.gcdG}`, ok: s.bezOk, badge: s.bezOk ? "OK" : "ERR" },
    { tag: "CRT", expr: narrow ? `x=${s.crtX} (mod ${s.crtM})` : crtExpr, ok: s.crtOk, badge: s.crtOk ? "OK" : "ERR" },
    { tag: "TONELLI", expr: `${s.tsR}² ≡ ${s.tsA} (mod ${s.tsP})`, ok: s.tsOk, badge: s.tsOk ? "OK" : "ERR" },
  ];

  const rPad = 5;
  const rGap = 4;
  const availH = Math.max(48, ledPlate.innerH - rPad * 2);
  const rowH = Math.max(14, Math.floor((availH - rGap * 3) / 4));
  const tagW = narrow ? 48 : 58;
  const okW = 30;

  for (let i = 0; i < 4; i++) {
    const r = rowsData[i];
    const ry = ledPlate.innerY + rPad + i * (rowH + rGap);
    const rx = ledPlate.innerX + rPad;
    const rw = ledPlate.innerW - rPad * 2;
    const col = r.ok ? PAL.ok : PAL.fault;

    ctx.fillStyle = PAL.face;
    ctx.fillRect(rx, ry, rw, rowH);
    ctx.strokeStyle = PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rowH - 1);
    ctx.fillStyle = col;
    ctx.fillRect(rx, ry, 2, rowH);

    const midY = ry + rowH * 0.5 + 0.5;
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.info;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(r.tag, rx + 7, midY);

    ctx.font = `500 ${narrow ? 8 : 8.8}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.fillText(fitText(ctx, r.expr, Math.max(24, rw - tagW - okW - 14)), rx + tagW + 4, midY);

    drawTag(ctx, rx + rw - 4, Math.round(midY - 6.5), r.badge, col, hexAlpha(col, 0.14), col, "right", 13);
  }
  ctx.restore();
  ctx.restore();

  return { orbitHits };
}

// ============================================================================
// STAGE 2: RADIX-2 NTT BUTTERFLY LATTICE, CONVOLUTION & SHAMIR QUORUM
// ============================================================================
function buildNttFallback() {
  const n = 16;
  const polyA = new Uint32Array(n);
  const polyB = new Uint32Array(n);
  const specA = new Uint32Array(n);
  const conv = new Uint32Array(n);
  const naive = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    polyA[i] = i < 6 ? (i * 3 + 2) : 0;
    polyB[i] = i < 6 ? (7 - i) : 0;
    specA[i] = ((i + 1) * 1948271) % 998244353;
  }
  for (let i = 0; i < n; i++) {
    let acc = 0;
    for (let j = 0; j <= i; j++) acc += polyA[j] * polyB[i - j];
    conv[i] = acc;
    naive[i] = acc;
  }
  return {
    n,
    convOk: true,
    rtOk: true,
    gfP: 97,
    nRoots: 3,
    rootsOk: true,
    lagOk: true,
    shK: 3,
    shN: 5,
    shAct: 3,
    shOk: true,
    shCommit: 0xa73c91e4,
    polyA,
    polyB,
    specA,
    conv,
    naive,
    gfPoly: [12, 5, 1, 1],
    gfRoots: [4, 21, 71],
    shX: [1, 2, 3, 4, 5],
  };
}

function normalizeNttState(state) {
  const s = state || {};
  const wv = getWasmViews(s);
  if (wv) {
    const u = wv.u;
    const n = clamp(u[G.NTT_N] || 16, 4, 32) | 0;
    const shN = clamp(u[G.NTT_SH_N] || 5, 2, 8) | 0;
    const nr = clamp(u[G.NTT_NROOTS], 0, 8) | 0;
    return {
      n,
      convOk: u[G.NTT_CONV_OK] !== 0,
      rtOk: u[G.NTT_RT_OK] !== 0,
      gfP: u[G.NTT_GF_P] || 97,
      nRoots: nr,
      rootsOk: u[G.NTT_ROOTS_OK] !== 0,
      lagOk: u[G.NTT_LAG_OK] !== 0,
      shK: clamp(u[G.NTT_SH_K] || 3, 1, shN) | 0,
      shN,
      shAct: clamp(u[G.NTT_SH_ACT], 0, shN) | 0,
      shOk: u[G.NTT_SH_OK] !== 0,
      shCommit: u[G.NTT_SH_COMMIT],
      polyA: wv.u32At(OFF.NTT_A, n),
      polyB: wv.u32At(OFF.NTT_B, n),
      specA: wv.u32At(OFF.NTT_FA, n),
      conv: wv.u32At(OFF.NTT_CONV, n),
      naive: wv.u32At(OFF.NTT_NAIVE, n),
      gfPoly: wv.u32At(OFF.NTT_GF_POLY, 4),
      gfRoots: wv.u32At(OFF.NTT_GF_ROOTS, nr),
      shX: wv.u32At(OFF.NTT_SH_X, shN),
      activeStage: Number.isInteger(s.activeStage) ? s.activeStage : -1,
      shareMask: Number.isInteger(s.shareMask) ? s.shareMask : -1,
    };
  }
  const fb = buildNttFallback();
  const shN = clamp(s.shN ?? fb.shN, 2, 8) | 0;
  const shK = clamp(s.shK ?? fb.shK, 1, shN) | 0;
  const shAct = clamp(s.shAct ?? fb.shAct, 0, shN) | 0;
  return {
    n: clamp(s.n ?? fb.n, 4, 32) | 0,
    convOk: s.convOk ?? fb.convOk,
    rtOk: s.rtOk ?? fb.rtOk,
    gfP: fin(s.gfP, fb.gfP),
    nRoots: fin(s.nRoots, fb.nRoots),
    rootsOk: s.rootsOk ?? fb.rootsOk,
    lagOk: s.lagOk ?? fb.lagOk,
    shK,
    shN,
    shAct,
    shOk: s.shOk ?? (shAct >= shK),
    shCommit: fin(s.shCommit, fb.shCommit),
    polyA: s.polyA || fb.polyA,
    polyB: s.polyB || fb.polyB,
    specA: s.specA || fb.specA,
    conv: s.conv || fb.conv,
    naive: s.naive || fb.naive,
    gfPoly: s.gfPoly || fb.gfPoly,
    gfRoots: s.gfRoots || fb.gfRoots,
    shX: s.shX || fb.shX,
    activeStage: Number.isInteger(s.activeStage) ? s.activeStage : -1,
    shareMask: Number.isInteger(s.shareMask) ? s.shareMask : -1,
  };
}

export function drawPolyNttStage(ctx, w, h, state = {}) {
  const W = Math.max(240, Math.round(fin(w, 1200)));
  const H = Math.max(240, Math.round(fin(h, 540)));
  const narrow = W < 580;
  const pad = narrow ? 5 : 8;
  const ptr = getPointer(state);
  const s = normalizeNttState(state);
  const stageHits = [];
  const shareHits = [];

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const stages = Math.max(2, Math.round(Math.log2(Math.max(4, s.n))));
  const hh = drawHeaderBar(
    ctx,
    W,
    `02 · COOLEY-TUKEY RADIX-2 NTT · CONVOLUTION · SHAMIR (${s.shK}-OF-${s.shN}) QUORUM`,
    `02 RADIX-2 NTT · N=${s.n}`,
    [
      { text: `N=${s.n} · ${stages} STG`, color: PAL.info, border: PAL.rule },
      { text: s.rtOk ? "ROUNDTRIP EXACT" : "RT ERR", color: s.rtOk ? PAL.ok : PAL.fault, bg: hexAlpha(s.rtOk ? PAL.ok : PAL.fault, 0.14), border: s.rtOk ? PAL.ok : PAL.fault },
      { text: s.shOk ? `QUORUM ${s.shAct}/${s.shK}` : `UNDER ${s.shAct}/${s.shK}`, color: s.shOk ? PAL.ok : PAL.fault, border: s.shOk ? PAL.ok : PAL.fault },
    ],
  );

  const bodyY = hh + pad;
  const bodyW = W - pad * 2;
  const bodyH = Math.max(180, H - bodyY - pad);

  let topRect, convRect, shamRect;
  if (narrow) {
    const tH = Math.round(bodyH * 0.44);
    const cH = Math.round(bodyH * 0.27);
    const sH = Math.max(80, bodyH - tH - cH - pad * 2);
    topRect = { x: pad, y: bodyY, w: bodyW, h: tH };
    convRect = { x: pad, y: bodyY + tH + pad, w: bodyW, h: cH };
    shamRect = { x: pad, y: bodyY + tH + cH + pad * 2, w: bodyW, h: sH };
  } else {
    const tH = Math.round(bodyH * 0.52);
    const bY = bodyY + tH + pad;
    const bH = bodyH - tH - pad;
    const cW = Math.round(bodyW * 0.54);
    const sW = bodyW - cW - pad;
    topRect = { x: pad, y: bodyY, w: bodyW, h: tH };
    convRect = { x: pad, y: bY, w: cW, h: bH };
    shamRect = { x: pad + cW + pad, y: bY, w: sW, h: bH };
  }

  // ---- TOP PANE: COOLEY-TUKEY RADIX-2 NTT BUTTERFLY SIGNAL-FLOW LATTICE ----
  const latPlate = drawPlate(
    ctx,
    topRect.x,
    topRect.y,
    topRect.w,
    topRect.h,
    narrow ? `RADIX-2 NTT LATTICE (N=${s.n})` : `COOLEY-TUKEY RADIX-2 NTT BUTTERFLY LATTICE (p=998244353, g=3)`,
    s.rtOk ? "ROUNDTRIP EXACT" : "RT MISMATCH",
    s.rtOk ? PAL.ok : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(latPlate.innerX, latPlate.innerY, latPlate.innerW, latPlate.innerH);
  ctx.clip();

  const lanes = Math.min(narrow ? 8 : 16, s.n);
  const drawStages = Math.max(2, Math.min(stages, Math.round(Math.log2(lanes))));
  const topStripH = 18;
  const botStripH = 16;
  const lPad = narrow ? 30 : 62;
  const rPad = narrow ? 34 : 74;
  const gx = latPlate.innerX + lPad;
  const gw = Math.max(48, latPlate.innerW - lPad - rPad);
  const gy = latPlate.innerY + topStripH + 4;
  const gh = Math.max(36, latPlate.innerH - topStripH - botStripH - 8);
  const colStep = gw / drawStages;
  const rowStep = gh / Math.max(1, lanes - 1);

  let hovStage = s.activeStage;
  for (let st = 0; st < drawStages; st++) {
    const hr = {
      stage: st,
      x: Math.round(gx + st * colStep),
      y: Math.round(gy - 4),
      w: Math.max(8, Math.round(colStep)),
      h: Math.round(gh + 8),
    };
    stageHits.push(hr);
    if (inRect(ptr, hr)) hovStage = st;
  }
  const activeSt = hovStage >= 0 && hovStage < drawStages ? hovStage : drawStages - 1;

  // Stage column highlight backdrop
  const actHr = stageHits[activeSt];
  if (actHr) {
    ctx.fillStyle = hexAlpha(PAL.signal, 0.08);
    ctx.fillRect(actHr.x, actHr.y, actHr.w, actHr.h);
    ctx.strokeStyle = hexAlpha(PAL.signal, 0.45);
    ctx.lineWidth = 1;
    ctx.strokeRect(actHr.x + 0.5, actHr.y + 0.5, actHr.w - 1, actHr.h - 1);
  }

  // Twiddle root badge + roundtrip seal on top strip
  const mSpan = 1 << (activeSt + 1);
  drawTag(ctx, latPlate.innerX + 6, latPlate.innerY + 2, `TWIDDLE ω_${mSpan} = 3^((p-1)/${mSpan})`, PAL.warn, PAL.face, PAL.rule, "left", 14);
  if (!narrow) {
    drawTag(
      ctx,
      latPlate.innerX + latPlate.innerW - 6,
      latPlate.innerY + 2,
      s.rtOk ? "INTT(NTT(A)) == A · EXACT" : "ROUNDTRIP ERR",
      s.rtOk ? PAL.ok : PAL.fault,
      hexAlpha(s.rtOk ? PAL.ok : PAL.fault, 0.12),
      s.rtOk ? PAL.ok : PAL.fault,
      "right",
      14,
    );
  }

  // Straight butterfly criss-cross segments (0px crisp straight lines, NO curves)
  for (let st = 0; st < drawStages; st++) {
    const x0 = fin(gx + st * colStep);
    const x1 = fin(gx + (st + 1) * colStep);
    const half = Math.min(lanes >> 1, 1 << st);
    const blk = half * 2;
    const isAct = st === activeSt;

    for (let base = 0; base < lanes; base += blk) {
      for (let k = 0; k < half; k++) {
        const iTop = base + k;
        const iBot = base + k + half;
        if (iBot >= lanes) continue;
        const yTop = fin(gy + iTop * rowStep);
        const yBot = fin(gy + iBot * rowStep);

        // Pass-through rails
        ctx.strokeStyle = isAct ? hexAlpha(PAL.secondary, 0.42) : hexAlpha(PAL.rule, 0.65);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0, yTop);
        ctx.lineTo(x1, yTop);
        ctx.moveTo(x0, yBot);
        ctx.lineTo(x1, yBot);
        ctx.stroke();

        // Butterfly criss-cross diagonals
        ctx.strokeStyle = isAct
          ? PAL.signal
          : (k === 0 ? hexAlpha(PAL.info, 0.45) : hexAlpha(PAL.warn, 0.32));
        ctx.lineWidth = isAct ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(x0, yTop);
        ctx.lineTo(x1, yBot);
        ctx.moveTo(x0, yBot);
        ctx.lineTo(x1, yTop);
        ctx.stroke();
      }
    }

    // Bottom stage column label
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillStyle = isAct ? PAL.signal : PAL.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`S${st + 1} (m=${1 << (st + 1)})`, (x0 + x1) * 0.5, latPlate.innerY + latPlate.innerH - 8);
  }

  // Square lattice nodes + bit-reversed input & spectral output labels
  const bits = Math.round(Math.log2(lanes));
  const bitRev = (v) => {
    let r = 0;
    for (let b = 0; b < bits; b++) r = (r << 1) | ((v >> b) & 1);
    return r;
  };
  const labelStride = lanes > 8 && gh < 145 ? 2 : 1;
  for (let i = 0; i < lanes; i++) {
    const y = fin(gy + i * rowStep);
    const br = bitRev(i);
    for (let st = 0; st <= drawStages; st++) {
      const x = fin(gx + st * colStep);
      const hot = st === activeSt || st === activeSt + 1;
      const col = st === 0 ? PAL.warn : (st === drawStages ? PAL.info : (hot ? PAL.signal : PAL.edge));
      drawSquareNode(ctx, x, y, st === 0 || st === drawStages ? 2.5 : 1.8, col);
    }
    if (i % labelStride === 0) {
      ctx.font = `500 8px ${FONT_MONO}`;
      ctx.textBaseline = "middle";
      ctx.fillStyle = PAL.warn;
      ctx.textAlign = "right";
      const inLbl = narrow ? `a${br}` : `a[${br}]=${s.polyA[br] ?? 0}`;
      ctx.fillText(inLbl, gx - 6, y);

      ctx.fillStyle = PAL.info;
      ctx.textAlign = "left";
      const outRaw = String(s.specA[i] ?? 0);
      const outLbl = narrow ? outRaw.slice(0, 4) : (outRaw.length > 7 ? outRaw.slice(0, 6) + "…" : outRaw);
      ctx.fillText(outLbl, gx + gw + 6, y);
    }
  }
  ctx.restore();

  // ---- BOTTOM-LEFT PANE: NTT vs NAIVE POLYNOMIAL CONVOLUTION COMPARATOR ----
  let maxDrift = 0;
  let maxVal = 1;
  for (let i = 0; i < s.n; i++) {
    const c = fin(s.conv[i], 0);
    const nv = fin(s.naive[i], 0);
    maxVal = Math.max(maxVal, c, nv);
    maxDrift = Math.max(maxDrift, Math.abs(c - nv));
  }
  const convExact = s.convOk && maxDrift === 0;

  const convPlate = drawPlate(
    ctx,
    convRect.x,
    convRect.y,
    convRect.w,
    convRect.h,
    narrow ? "NTT vs NAIVE CONVOLUTION" : "NTT vs NAIVE POLYNOMIAL CONVOLUTION COMPARATOR",
    convExact ? "CONV EXACT · 0 DRIFT" : `DRIFT ${maxDrift}`,
    convExact ? PAL.ok : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(convPlate.innerX, convPlate.innerY, convPlate.innerW, convPlate.innerH);
  ctx.clip();

  const cTop = 16;
  const cBot = 16;
  const bx0 = convPlate.innerX + 8;
  const by0 = convPlate.innerY + cTop;
  const bw = Math.max(40, convPlate.innerW - 16);
  const bh = Math.max(24, convPlate.innerH - cTop - cBot);
  drawGrid(ctx, bx0, by0, bw, bh, 8, 3);

  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bx0, px(by0 + bh));
  ctx.lineTo(bx0 + bw, px(by0 + bh));
  ctx.stroke();

  const step = bw / Math.max(1, s.n);
  let hovBar = -1;
  for (let i = 0; i < s.n; i++) {
    const x = bx0 + i * step;
    if (ptr && ptr.x >= x && ptr.x < x + step && ptr.y >= by0 && ptr.y <= by0 + bh) hovBar = i;
  }

  for (let i = 0; i < s.n; i++) {
    const c = fin(s.conv[i], 0);
    const nv = fin(s.naive[i], 0);
    const h1 = Math.max(c > 0 ? 2 : 0, (c / maxVal) * (bh - 6));
    const h2 = Math.max(nv > 0 ? 2 : 0, (nv / maxVal) * (bh - 6));
    const x = Math.round(bx0 + i * step + 1);
    const barW = Math.max(2, Math.floor(step - 2));
    const w1 = Math.max(1, Math.floor(barW * 0.52));
    const w2 = Math.max(1, barW - w1);
    const isHov = i === hovBar;

    ctx.fillStyle = isHov ? PAL.signal : PAL.warn;
    ctx.fillRect(x, Math.round(by0 + bh - h1), w1, Math.round(h1));

    ctx.fillStyle = isHov ? PAL.focus : PAL.info;
    ctx.fillRect(x + w1, Math.round(by0 + bh - h2), w2, Math.round(h2));

    if (s.n <= 16 || i % 2 === 0) {
      ctx.font = `500 7.6px ${FONT_MONO}`;
      ctx.fillStyle = isHov ? PAL.ink : PAL.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), x + barW * 0.5, by0 + bh + 8);
    }
  }

  // Legend / hover strip at top of convolution plate
  const clY = convPlate.innerY + 8;
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.warn;
  ctx.fillRect(bx0, clY - 3, 6, 6);
  ctx.fillStyle = PAL.muted;
  ctx.fillText("NTT_CONV", bx0 + 9, clY);
  ctx.fillStyle = PAL.info;
  ctx.fillRect(bx0 + 68, clY - 3, 6, 6);
  ctx.fillStyle = PAL.muted;
  ctx.fillText("NAIVE", bx0 + 77, clY);

  if (hovBar >= 0) {
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "right";
    ctx.fillText(`c[${hovBar}]=${s.conv[hovBar]} (naive=${s.naive[hovBar]})`, bx0 + bw, clY);
  }
  ctx.restore();

  // ---- BOTTOM-RIGHT PANE: INTERACTIVE SHAMIR k-OF-n QUORUM MATRIX ----
  let actCount = 0;
  const activeFlags = [];
  for (let i = 0; i < s.shN; i++) {
    const on = s.shareMask >= 0 ? ((s.shareMask >> i) & 1) !== 0 : i < s.shAct;
    activeFlags.push(on);
    if (on) actCount++;
  }
  const quorumMet = s.shareMask >= 0 ? actCount >= s.shK : (s.shOk && actCount >= s.shK);
  const qCol = quorumMet ? PAL.ok : PAL.fault;

  const shamPlate = drawPlate(
    ctx,
    shamRect.x,
    shamRect.y,
    shamRect.w,
    shamRect.h,
    narrow ? `SHAMIR ${s.shK}-OF-${s.shN} QUORUM` : `INTERACTIVE SHAMIR ${s.shK}-OF-${s.shN} QUORUM MATRIX`,
    quorumMet ? "SECRET RECONSTRUCTED" : "UNDER QUORUM",
    qCol,
    quorumMet ? PAL.ok : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(shamPlate.innerX, shamPlate.innerY, shamPlate.innerW, shamPlate.innerH);
  ctx.clip();

  const sp = 6;
  const barAreaH = narrow ? 28 : 34;
  const sealAreaH = narrow ? 20 : 24;
  const cardsY = shamPlate.innerY + sp;
  const cardsH = Math.max(28, shamPlate.innerH - sp * 2 - barAreaH - sealAreaH);
  const gap = 4;
  const cardW = (shamPlate.innerW - sp * 2 - gap * Math.max(0, s.shN - 1)) / Math.max(1, s.shN);

  for (let i = 0; i < s.shN; i++) {
    const cx = Math.round(shamPlate.innerX + sp + i * (cardW + gap));
    const cw = Math.max(20, Math.round(cardW));
    const ch = Math.max(26, Math.round(cardsH));
    const active = activeFlags[i];
    const hit = { idx: i, active, x: cx, y: cardsY, w: cw, h: ch };
    shareHits.push(hit);
    const hov = inRect(ptr, hit);

    ctx.fillStyle = active ? hexAlpha(quorumMet ? PAL.ok : PAL.warn, hov ? 0.22 : 0.12) : (hov ? PAL.raised : PAL.face);
    ctx.fillRect(cx, cardsY, cw, ch);
    ctx.strokeStyle = hov ? PAL.signal : (active ? (quorumMet ? PAL.ok : PAL.warn) : PAL.rule);
    ctx.lineWidth = hov ? 1.5 : 1;
    ctx.strokeRect(cx + 0.5, cardsY + 0.5, cw - 1, ch - 1);
    ctx.fillStyle = active ? (quorumMet ? PAL.ok : PAL.warn) : PAL.rule;
    ctx.fillRect(cx, cardsY, cw, 2);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.fillStyle = active ? PAL.ink : PAL.muted;
    ctx.fillText(`#${i + 1}`, cx + cw * 0.5, cardsY + Math.min(13, ch * 0.26));

    if (ch >= 42) {
      ctx.font = `500 7.6px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.fillText(`x=${s.shX[i] ?? (i + 1)}`, cx + cw * 0.5, cardsY + ch * 0.52);
    }

    ctx.font = `600 7.6px ${FONT_MONO}`;
    ctx.fillStyle = active ? (quorumMet ? PAL.ok : PAL.warn) : PAL.muted;
    ctx.fillText(active ? "ACT" : "OFF", cx + cw * 0.5, cardsY + ch - Math.min(10, ch * 0.22));
  }

  // Quorum progress bar with signal-orange threshold marker at k/n
  const qBarY = cardsY + cardsH + 6;
  const qBarX = shamPlate.innerX + sp;
  const qBarW = shamPlate.innerW - sp * 2;
  const barH = 10;

  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`QUORUM ${actCount} / ${s.shK} (n=${s.shN})`, qBarX, qBarY + 5);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.info;
  ctx.fillText(`GF(${s.gfP}) · ${s.nRoots}r`, qBarX + qBarW, qBarY + 5);

  const trackY = qBarY + 13;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(qBarX, trackY, qBarW, barH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(qBarX + 0.5, trackY + 0.5, qBarW - 1, barH - 1);

  const fillW = Math.round((actCount / Math.max(1, s.shN)) * (qBarW - 2));
  if (fillW > 0) {
    ctx.fillStyle = hexAlpha(qCol, 0.72);
    ctx.fillRect(qBarX + 1, trackY + 1, fillW, barH - 2);
  }
  // Threshold line at k/n in PAL.signal
  const threshX = px(qBarX + (s.shK / Math.max(1, s.shN)) * qBarW);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(threshX, trackY - 2);
  ctx.lineTo(threshX, trackY + barH + 2);
  ctx.stroke();

  // Bottom status seal strip
  const sealY = shamPlate.innerY + shamPlate.innerH - sealAreaH;
  ctx.fillStyle = hexAlpha(qCol, 0.12);
  ctx.fillRect(shamPlate.innerX, sealY, shamPlate.innerW, sealAreaH);
  ctx.strokeStyle = qCol;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(shamPlate.innerX, px(sealY));
  ctx.lineTo(shamPlate.innerX + shamPlate.innerW, px(sealY));
  ctx.stroke();

  ctx.font = `600 8.5px ${FONT_MONO}`;
  ctx.fillStyle = qCol;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(
    quorumMet ? "SECRET RECONSTRUCTED" : `UNDER QUORUM (${actCount} < ${s.shK})`,
    shamPlate.innerX + 7,
    sealY + sealAreaH * 0.5 + 0.5,
  );
  if (!narrow) {
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "right";
    ctx.fillText(`COMMIT ${hex32(s.shCommit)}`, shamPlate.innerX + shamPlate.innerW - 7, sealY + sealAreaH * 0.5 + 0.5);
  }
  ctx.restore();
  ctx.restore();

  return { stageHits, shareHits };
}

// ============================================================================
// STAGE 3: SYMBOLIC DIFFERENTIATION, TAYLOR JET & HESSIAN SCHWARZ AUDIT
// ============================================================================
function buildSymFallback() {
  const x0 = 0.4;
  const y0 = 0.7;
  const ord = 5;
  const f = (x) => Math.sin(x) * Math.exp(-0.2 * x);
  const df = (x) => (Math.cos(x) - 0.2 * Math.sin(x)) * Math.exp(-0.2 * x);
  // Numerical Taylor derivatives for fallback f(x) = sin(x) exp(-0.2x) using exact recurrence
  const derivs = [];
  let cS = 1;
  let cC = 0;
  for (let k = 0; k <= 7; k++) {
    const val = (cS * Math.sin(x0) + cC * Math.cos(x0)) * Math.exp(-0.2 * x0);
    derivs.push(val);
    const nS = -0.2 * cS - cC;
    const nC = cS - 0.2 * cC;
    cS = nS;
    cC = nC;
  }
  const tcoef = new Float32Array(8);
  let fact = 1;
  for (let k = 0; k < 8; k++) {
    if (k > 1) fact *= k;
    tcoef[k] = derivs[k] / fact;
  }
  const curve = new Float32Array(96 * 4);
  let sqSum = 0;
  let sqCnt = 0;
  for (let i = 0; i < 96; i++) {
    const xv = -3.0 + (6.0 * i) / 95;
    const fv = f(xv);
    const dfv = df(xv);
    let tv = 0;
    let dxp = 1;
    for (let k = 0; k <= ord; k++) {
      tv += tcoef[k] * dxp;
      dxp *= (xv - x0);
    }
    curve[i * 4] = xv;
    curve[i * 4 + 1] = fv;
    curve[i * 4 + 2] = dfv;
    curve[i * 4 + 3] = tv;
    if (Math.abs(xv - x0) <= 1.2) {
      sqSum += (fv - tv) * (fv - tv);
      sqCnt++;
    }
  }
  // Compact AST for sin(x) * exp(-0.2 * x)
  const astNodes = [
    { idx: 6, op: 5, label: "*", a: 2, b: 5, val: f(x0), depth: 0 },
    { idx: 2, op: 7, label: "sin", a: 0, b: 0, val: Math.sin(x0), depth: 1 },
    { idx: 5, op: 9, label: "exp", a: 4, b: 0, val: Math.exp(-0.2 * x0), depth: 1 },
    { idx: 0, op: 1, label: "x", a: 0, b: 0, val: x0, depth: 2 },
    { idx: 4, op: 5, label: "*", a: 3, b: 0, val: -0.2 * x0, depth: 2 },
    { idx: 3, op: 0, label: "-0.2", a: 0, b: 0, val: -0.2, depth: 3 },
  ];
  const astEdges = [[0, 1], [0, 2], [1, 3], [2, 4], [4, 5], [4, 3]];
  return {
    preset: 0,
    order: ord,
    x0,
    y0,
    fx0: f(x0),
    dfSym: df(x0),
    dfFd: df(x0),
    fdErr: 4.2e-13,
    fdOk: true,
    tRmse: Math.sqrt(sqSum / Math.max(1, sqCnt)),
    hxx: -0.5812,
    hxy: 0.42718,
    hyx: 0.42718,
    hyy: -0.3104,
    schErr: 0,
    schOk: true,
    totalNodes: 233,
    curve,
    tcoef,
    ast: { nodes: astNodes, edges: astEdges },
  };
}

function astArity(op) {
  if (op <= 2) return 0;
  if (op >= 7) return 1;
  return 2;
}

function readWasmAst(wv, preset, totalNodes, x0) {
  const buf = wv.buf;
  const bp = wv.bp;
  const readNode = (idx) => {
    const off = bp + OFF.SYM_AST + idx * 16;
    if (off + 16 > buf.byteLength) return { idx, op: 0, a: 0, b: 0, val: 0 };
    const meta = new Uint32Array(buf, off, 1)[0];
    const val = new Float64Array(buf, off + 8, 1)[0];
    return { idx, op: meta & 15, a: (meta >>> 4) & 16383, b: (meta >>> 18) & 16383, val };
  };
  const evalLocal = (idx, depth = 0) => {
    if (depth > 14) return 0;
    const nd = readNode(idx);
    if (nd.op === 0) return fin(nd.val, 0);
    if (nd.op === 1) return x0;
    if (nd.op === 2) return 0;
    const va = evalLocal(nd.a, depth + 1);
    if (nd.op === 7) return Math.sin(va);
    if (nd.op === 8) return Math.cos(va);
    if (nd.op === 9) return Math.exp(va);
    if (nd.op === 10) return Math.log(Math.max(1e-9, va));
    if (nd.op === 11) return -va;
    const vb = evalLocal(nd.b, depth + 1);
    if (nd.op === 3) return va + vb;
    if (nd.op === 4) return va - vb;
    if (nd.op === 5) return va * vb;
    return va / (Math.abs(vb) < 1e-9 ? 1e-9 : vb);
  };

  const fRoot = preset === 0 ? 6 : (preset === 1 ? 5 : 8);
  const nodes = [];
  const edges = [];
  const visited = new Map();
  const walk = (idx, depth) => {
    if (visited.has(idx)) return visited.get(idx);
    if (nodes.length >= 13 || depth > 4 || idx >= Math.max(12, totalNodes)) return -1;
    const raw = readNode(idx);
    const id = nodes.length;
    const lbl = raw.op === 0
      ? (Math.abs(raw.val - Math.round(raw.val)) < 1e-3 ? String(Math.round(raw.val)) : raw.val.toFixed(1))
      : (AST_OP_LABEL[raw.op] || "?");
    nodes.push({ id, idx, op: raw.op, label: lbl, val: fin(evalLocal(idx, 0), 0), depth });
    visited.set(idx, id);
    const ar = astArity(raw.op);
    if (ar >= 1) {
      const ca = walk(raw.a, depth + 1);
      if (ca >= 0) edges.push([id, ca]);
    }
    if (ar === 2) {
      const cb = walk(raw.b, depth + 1);
      if (cb >= 0) edges.push([id, cb]);
    }
    return id;
  };
  walk(fRoot, 0);
  return { nodes, edges };
}

function normalizeSymState(state) {
  const s = state || {};
  const wv = getWasmViews(s);
  if (wv) {
    const u = wv.u;
    const fv = wv.f;
    const preset = clamp(u[G.SYM_PRESET], 0, 2) | 0;
    const x0 = clamp(fin(fv[G.SYM_X0], 0.4), -2.8, 2.8);
    const totalNodes = clamp(u[G.SYM_NODES], 1, 512) | 0;
    return {
      preset,
      order: clamp(u[G.SYM_ORDER] || 5, 1, 7) | 0,
      x0,
      y0: fin(fv[G.SYM_Y0], 0.7),
      fx0: fin(fv[G.SYM_FX0], 0),
      dfSym: fin(fv[G.SYM_DF_SYM], 0),
      dfFd: fin(fv[G.SYM_DF_FD], 0),
      fdErr: Math.abs(fin(fv[G.SYM_FD_ERR], 0)),
      fdOk: u[G.SYM_FD_OK] !== 0,
      tRmse: Math.abs(fin(fv[G.SYM_TRMSE], 0)),
      hxx: fin(fv[G.SYM_HXX], 0),
      hxy: fin(fv[G.SYM_HXY], 0),
      hyx: fin(fv[G.SYM_HYX], 0),
      hyy: fin(fv[G.SYM_HYY], 0),
      schErr: Math.abs(fin(fv[G.SYM_SCH_ERR], 0)),
      schOk: u[G.SYM_SCH_OK] !== 0,
      totalNodes,
      curve: wv.f32At(OFF.SYM_CURVE, 96 * 4),
      tcoef: wv.f32At(OFF.SYM_TCOEF, 8),
      ast: readWasmAst(wv, preset, totalNodes, x0),
      hoverAst: Number.isInteger(s.hoverAst) ? s.hoverAst : -1,
    };
  }
  const fb = buildSymFallback();
  return {
    ...fb,
    preset: clamp(s.preset ?? fb.preset, 0, 2) | 0,
    order: clamp(s.order ?? fb.order, 1, 7) | 0,
    x0: clamp(fin(s.x0, fb.x0), -2.8, 2.8),
    hoverAst: Number.isInteger(s.hoverAst) ? s.hoverAst : -1,
  };
}

export function drawSymDiffStage(ctx, w, h, state = {}) {
  const W = Math.max(240, Math.round(fin(w, 1200)));
  const H = Math.max(240, Math.round(fin(h, 540)));
  const narrow = W < 580;
  const pad = narrow ? 5 : 8;
  const ptr = getPointer(state);
  const s = normalizeSymState(state);
  const astHits = [];

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const hh = drawHeaderBar(
    ctx,
    W,
    `03 · SYMBOLIC DIFFERENTIATION · TAYLOR O(${s.order}) · AST & 2×2 HESSIAN SCHWARZ`,
    `03 SYM DIFF · O(${s.order})`,
    [
      { text: SYM_NAMES[s.preset], color: PAL.info, border: PAL.rule },
      { text: `FD ERR ${fmtSci(s.fdErr)}`, color: s.fdOk ? PAL.ok : PAL.fault, border: s.fdOk ? PAL.ok : PAL.fault },
      { text: s.schOk ? "SCHWARZ EXACT" : "SCHWARZ ERR", color: s.schOk ? PAL.ok : PAL.fault, bg: hexAlpha(s.schOk ? PAL.ok : PAL.fault, 0.14), border: s.schOk ? PAL.ok : PAL.fault },
    ],
  );

  const bodyY = hh + pad;
  const bodyW = W - pad * 2;
  const bodyH = Math.max(180, H - bodyY - pad);

  let scopeRect, astRect, hessRect;
  if (narrow) {
    const sH = Math.round(bodyH * 0.46);
    const aH = Math.round(bodyH * 0.30);
    const hH = Math.max(78, bodyH - sH - aH - pad * 2);
    scopeRect = { x: pad, y: bodyY, w: bodyW, h: sH };
    astRect = { x: pad, y: bodyY + sH + pad, w: bodyW, h: aH };
    hessRect = { x: pad, y: bodyY + sH + aH + pad * 2, w: bodyW, h: hH };
  } else {
    const lw = Math.round(bodyW * 0.58);
    const rw = bodyW - lw - pad;
    const aH = Math.round(bodyH * 0.58);
    const hH = bodyH - aH - pad;
    scopeRect = { x: pad, y: bodyY, w: lw, h: bodyH };
    astRect = { x: pad + lw + pad, y: bodyY, w: rw, h: aH };
    hessRect = { x: pad + lw + pad, y: bodyY + aH + pad, w: rw, h: hH };
  }

  // ---- LEFT PANE: INTERACTIVE FUNCTION, DERIVATIVE & TAYLOR SCOPE ----
  const scopePlate = drawPlate(
    ctx,
    scopeRect.x,
    scopeRect.y,
    scopeRect.w,
    scopeRect.h,
    narrow ? `f(x) & TAYLOR T_${s.order}(x)` : `FUNCTION f(x), SYMBOLIC DERIVATIVE & ORDER-${s.order} TAYLOR SCOPE`,
    `FD vs SYM ${fmtSci(s.fdErr)}`,
    s.fdOk ? PAL.ok : PAL.fault,
  );

  const xMin = -3.0;
  const xMax = 3.0;
  const yMin = -3.2;
  const yMax = 3.2;
  const legH = 16;
  const footH = narrow ? 16 : 18;
  const axisL = narrow ? 24 : 30;
  const gx = scopePlate.innerX + axisL;
  const gy = scopePlate.innerY + legH + 2;
  const gw = Math.max(48, scopePlate.innerW - axisL - 8);
  const gh = Math.max(44, scopePlate.innerH - legH - footH - 6);
  const symRect = { x: Math.round(gx), y: Math.round(gy), w: Math.round(gw), h: Math.round(gh), xMin, xMax };

  const mapX = (x) => fin(gx + ((x - xMin) / (xMax - xMin)) * gw);
  const mapY = (y) => fin(gy + gh - ((clamp(y, yMin, yMax) - yMin) / (yMax - yMin)) * gh);

  ctx.save();
  ctx.beginPath();
  ctx.rect(scopePlate.innerX, scopePlate.innerY, scopePlate.innerW, scopePlate.innerH);
  ctx.clip();

  // Scope legend strip
  const ly = scopePlate.innerY + 8;
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.info;
  ctx.fillRect(gx, ly - 1, 10, 2);
  ctx.fillStyle = PAL.secondary;
  ctx.fillText("f(x)", gx + 13, ly);

  ctx.fillStyle = PAL.warn;
  ctx.fillRect(gx + 44, ly - 1, 10, 2);
  ctx.fillStyle = PAL.secondary;
  ctx.fillText(`T_${s.order}(x)`, gx + 57, ly);

  ctx.fillStyle = PAL.signal;
  ctx.fillRect(gx + 104, ly - 1, 10, 2);
  ctx.fillStyle = PAL.secondary;
  ctx.fillText("TANGENT", gx + 117, ly);

  if (!narrow && gw > 280) {
    ctx.fillStyle = PAL.ok;
    ctx.fillRect(gx + 174, ly - 1, 10, 2);
    ctx.fillStyle = PAL.muted;
    ctx.fillText("f'(x)", gx + 187, ly);
  }

  // Plot well
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(gx, gy, gw, gh);
  drawGrid(ctx, gx, gy, gw, gh, 12, 8);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(px(gx) - 0.5, px(gy) - 0.5, gw, gh);

  // Axis ticks
  ctx.font = `500 7.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const yv of [-3, 0, 3]) {
    ctx.fillText(String(yv), gx - 4, mapY(yv));
  }
  ctx.textAlign = "center";
  for (const xv of [-3, -1.5, 0, 1.5, 3]) {
    ctx.fillText(String(xv), mapX(xv), gy + gh + 8);
  }

  // Clipped curve region
  ctx.save();
  ctx.beginPath();
  ctx.rect(gx + 1, gy + 1, Math.max(2, gw - 2), Math.max(2, gh - 2));
  ctx.clip();

  // Zero axes
  ctx.strokeStyle = hexAlpha(PAL.edge, 0.55);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(gx, px(mapY(0)));
  ctx.lineTo(gx + gw, px(mapY(0)));
  ctx.moveTo(px(mapX(0)), gy);
  ctx.lineTo(px(mapX(0)), gy + gh);
  ctx.stroke();

  // Trust radius band [x0 - 1.2, x0 + 1.2]
  const tb1 = mapX(s.x0 - 1.2);
  const tb2 = mapX(s.x0 + 1.2);
  ctx.fillStyle = hexAlpha(PAL.warn, 0.05);
  ctx.fillRect(tb1, gy, tb2 - tb1, gh);

  // Build curve polylines
  const ptsF = [];
  const ptsDF = [];
  const ptsT = [];
  for (let i = 0; i < 96; i++) {
    const xv = fin(s.curve[i * 4], xMin + (i / 95) * (xMax - xMin));
    const pxv = mapX(xv);
    ptsF.push([pxv, mapY(fin(s.curve[i * 4 + 1], 0))]);
    ptsDF.push([pxv, mapY(fin(s.curve[i * 4 + 2], 0))]);
    ptsT.push([pxv, mapY(fin(s.curve[i * 4 + 3], 0))]);
  }

  drawPolyline(ctx, ptsDF, hexAlpha(PAL.ok, 0.45), 1.1, false);
  drawPolyline(ctx, ptsT, PAL.warn, 1.6, true);
  drawPolyline(ctx, ptsF, PAL.info, 1.9, false);

  // Exact tangent line at x0
  const tSpan = 0.95;
  const tx1 = s.x0 - tSpan;
  const tx2 = s.x0 + tSpan;
  drawPolyline(
    ctx,
    [
      [mapX(tx1), mapY(s.fx0 + s.dfSym * (tx1 - s.x0))],
      [mapX(tx2), mapY(s.fx0 + s.dfSym * (tx2 - s.x0))],
    ],
    PAL.signal,
    1.7,
    false,
  );

  // Draggable vertical #ff713d x0 reticle
  const ex = px(mapX(s.x0));
  const ey = mapY(s.fx0);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(ex, gy);
  ctx.lineTo(ex, gy + gh);
  ctx.stroke();

  // Top & bottom machined handle tabs
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(Math.round(ex - 4), gy, 8, 4);
  ctx.fillRect(Math.round(ex - 4), gy + gh - 4, 8, 4);
  drawSquareNode(ctx, ex, ey, 4, PAL.signal, PAL.focus, 1);

  // Non-overlapping x0 / f(x0) / f'(x0) callout box
  const cLines = [
    `x0 = ${s.x0.toFixed(2)}`,
    `f(x0) = ${s.fx0.toFixed(3)}`,
    `f'(x0) = ${s.dfSym.toFixed(3)}`,
  ];
  ctx.font = `600 8px ${FONT_MONO}`;
  let boxW = 86;
  for (const l of cLines) boxW = Math.max(boxW, Math.ceil(ctx.measureText(l).width) + 12);
  const boxH = 38;
  const placeLeft = ex + 10 + boxW > gx + gw - 4;
  const bx = Math.round(clamp(placeLeft ? ex - 10 - boxW : ex + 10, gx + 4, gx + gw - boxW - 4));
  const by = Math.round(clamp(ey - boxH * 0.5, gy + 6, gy + gh - boxH - 6));

  ctx.fillStyle = hexAlpha(PAL.face, 0.94);
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(bx, by, 2, boxH);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PAL.signal;
  ctx.fillText(cLines[0], bx + 6, by + 8);
  ctx.fillStyle = PAL.info;
  ctx.fillText(cLines[1], bx + 6, by + 19);
  ctx.fillStyle = PAL.ok;
  ctx.fillText(cLines[2], bx + 6, by + 30);

  ctx.restore();
  ctx.restore();

  // ---- RIGHT TOP PANE: EXPRESSION AST / AD GRAPH ----
  const astPlate = drawPlate(
    ctx,
    astRect.x,
    astRect.y,
    astRect.w,
    astRect.h,
    narrow ? "EXPRESSION AST / AD" : "EXPRESSION AST / AD GRAPH",
    `${s.totalNodes} NODES`,
    PAL.info,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(astPlate.innerX, astPlate.innerY, astPlate.innerW, astPlate.innerH);
  ctx.clip();

  const astFootH = 18;
  const dagX = astPlate.innerX + 6;
  const dagY = astPlate.innerY + 4;
  const dagW = Math.max(40, astPlate.innerW - 12);
  const dagH = Math.max(36, astPlate.innerH - astFootH - 6);

  const nodes = s.ast.nodes || [];
  const edges = s.ast.edges || [];
  const maxD = Math.max(1, ...nodes.map((n) => n.depth || 0));
  const byDepth = Array.from({ length: maxD + 1 }, () => []);
  nodes.forEach((n, i) => byDepth[clamp(n.depth || 0, 0, maxD)].push({ ...n, _arrIdx: i }));

  const pos = new Array(nodes.length);
  const rowH = dagH / Math.max(1, maxD + 1);
  for (let d = 0; d <= maxD; d++) {
    const row = byDepth[d];
    const colW = dagW / Math.max(1, row.length);
    for (let i = 0; i < row.length; i++) {
      pos[row[i]._arrIdx] = {
        cx: fin(dagX + colW * (i + 0.5)),
        cy: fin(dagY + rowH * (d + 0.5)),
      };
    }
  }

  // Hit-test AST nodes first so hover illuminates connected orthogonal edges
  let hovAst = s.hoverAst;
  const nodeBoxes = [];
  ctx.font = `600 8.4px ${FONT_MONO}`;
  for (let i = 0; i < nodes.length; i++) {
    const nd = nodes[i];
    const p = pos[i];
    if (!p) continue;
    const nw = Math.max(24, Math.ceil(ctx.measureText(nd.label).width) + 10);
    const nh = 16;
    const bx = Math.round(p.cx - nw * 0.5);
    const by = Math.round(p.cy - nh * 0.5);
    const hit = { idx: nd.idx, op: nd.label, x: bx, y: by, w: nw, h: nh };
    astHits.push(hit);
    nodeBoxes.push({ hit, nd, p });
    if (inRect(ptr, hit)) hovAst = i;
  }

  // Draw crisp orthogonal tree connectors (horizontal + vertical elbows only)
  for (const [pIdx, cIdx] of edges) {
    const p1 = pos[pIdx];
    const p2 = pos[cIdx];
    if (!p1 || !p2) continue;
    const hot = hovAst === pIdx || hovAst === cIdx;
    const midY = px((p1.cy + p2.cy) * 0.5);
    ctx.strokeStyle = hot ? PAL.signal : PAL.edge;
    ctx.lineWidth = hot ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(px(p1.cx), fin(p1.cy + 8));
    ctx.lineTo(px(p1.cx), midY);
    ctx.lineTo(px(p2.cx), midY);
    ctx.lineTo(px(p2.cx), fin(p2.cy - 8));
    ctx.stroke();
  }

  // Draw machined square AST operator tiles
  for (let i = 0; i < nodeBoxes.length; i++) {
    const { hit, nd, p } = nodeBoxes[i];
    const isHov = i === hovAst;
    const isLeaf = nd.op <= 2;
    const col = isHov ? PAL.signal : (isLeaf ? PAL.warn : PAL.info);

    ctx.fillStyle = isHov ? hexAlpha(PAL.signal, 0.22) : PAL.face;
    ctx.fillRect(hit.x, hit.y, hit.w, hit.h);
    ctx.strokeStyle = col;
    ctx.lineWidth = isHov ? 1.5 : 1;
    ctx.strokeRect(hit.x + 0.5, hit.y + 0.5, hit.w - 1, hit.h - 1);

    ctx.font = `600 8.4px ${FONT_MONO}`;
    ctx.fillStyle = isHov ? PAL.ink : col;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(nd.label, p.cx, p.cy + 0.5);
  }

  // AST footer inspector
  const afY = astPlate.innerY + astPlate.innerH - astFootH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(astPlate.innerX, afY, astPlate.innerW, astFootH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(astPlate.innerX, px(afY));
  ctx.lineTo(astPlate.innerX + astPlate.innerW, px(afY));
  ctx.stroke();

  const selNd = nodes[hovAst >= 0 ? hovAst : 0];
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.secondary;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const ndTxt = selNd
    ? `NODE[${selNd.idx}] "${selNd.label}" @ x0=${s.x0.toFixed(2)} ⇒ ${fin(selNd.val, 0).toFixed(4)}`
    : `f'(x) = ${SYM_DERIVS[s.preset]}`;
  ctx.fillText(fitText(ctx, ndTxt, astPlate.innerW - 12), astPlate.innerX + 7, afY + astFootH * 0.5 + 0.5);
  ctx.restore();

  // ---- RIGHT BOTTOM PANE: 2×2 HESSIAN MATRIX & SCHWARZ SYMMETRY AUDIT ----
  const hessPlate = drawPlate(
    ctx,
    hessRect.x,
    hessRect.y,
    hessRect.w,
    hessRect.h,
    narrow ? "2×2 HESSIAN & SCHWARZ" : `2×2 HESSIAN & SCHWARZ AUDIT @ (${s.x0.toFixed(2)}, ${s.y0.toFixed(2)})`,
    s.schOk ? "SCHWARZ EXACT" : "ASYM ERR",
    s.schOk ? PAL.ok : PAL.fault,
    s.schOk ? PAL.ok : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(hessPlate.innerX, hessPlate.innerY, hessPlate.innerW, hessPlate.innerH);
  ctx.clip();

  const hp = 6;
  const auditH = narrow ? 20 : 24;
  const matX = hessPlate.innerX + hp;
  const matY = hessPlate.innerY + hp;
  const matW = hessPlate.innerW - hp * 2;
  const matH = Math.max(32, hessPlate.innerH - hp * 2 - auditH - 4);
  const cellW = Math.floor((matW - 4) / 2);
  const cellH = Math.floor((matH - 4) / 2);

  const cells = [
    { k: "H_xx", v: s.hxx, col: PAL.info },
    { k: "H_xy", v: s.hxy, col: s.schOk ? PAL.ok : PAL.fault },
    { k: "H_yx", v: s.hyx, col: s.schOk ? PAL.ok : PAL.fault },
    { k: "H_yy", v: s.hyy, col: PAL.info },
  ];

  for (let i = 0; i < 4; i++) {
    const c = cells[i];
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = matX + col * (cellW + 4);
    const cy = matY + row * (cellH + 4);
    const offDiag = i === 1 || i === 2;

    ctx.fillStyle = offDiag ? hexAlpha(c.col, 0.1) : PAL.face;
    ctx.fillRect(cx, cy, cellW, cellH);
    ctx.strokeStyle = offDiag ? hexAlpha(c.col, 0.55) : PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx + 0.5, cy + 0.5, cellW - 1, cellH - 1);

    ctx.textBaseline = "middle";
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText(c.k, cx + 6, cy + cellH * 0.5 + 0.5);

    ctx.font = `600 8.8px ${FONT_MONO}`;
    ctx.fillStyle = c.col;
    ctx.textAlign = "right";
    ctx.fillText(fin(c.v, 0).toFixed(4), cx + cellW - 6, cy + cellH * 0.5 + 0.5);
  }

  // Bottom Schwarz symmetry + Taylor RMSE strip
  const ay = hessPlate.innerY + hessPlate.innerH - auditH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(hessPlate.innerX, ay, hessPlate.innerW, auditH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(hessPlate.innerX, px(ay));
  ctx.lineTo(hessPlate.innerX + hessPlate.innerW, px(ay));
  ctx.stroke();

  const schDiff = Math.abs(s.hxy - s.hyx);
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = s.schOk ? PAL.ok : PAL.fault;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(
    fitText(ctx, `|H_xy-H_yx|=${fmtSci(schDiff)} · T_RMSE=${s.tRmse.toFixed(4)}`, hessPlate.innerW - 86),
    hessPlate.innerX + 7,
    ay + auditH * 0.5 + 0.5,
  );
  drawTag(
    ctx,
    hessPlate.innerX + hessPlate.innerW - 6,
    ay + Math.round((auditH - 14) * 0.5),
    s.schOk ? "SCHWARZ OK" : "ERR",
    s.schOk ? PAL.ok : PAL.fault,
    hexAlpha(s.schOk ? PAL.ok : PAL.fault, 0.14),
    s.schOk ? PAL.ok : PAL.fault,
    "right",
    14,
  );
  ctx.restore();
  ctx.restore();

  return { symRect, astHits };
}

// ============================================================================
// STAGE 4: CERTIFIED INTERVAL ARITHMETIC (2D B&B + 1D INTERVAL NEWTON)
// ============================================================================
function evalSurface(surf, x, y) {
  if (surf === 1) {
    const a = x * x + y - 11;
    const b = x + y * y - 7;
    return a * a + b * b;
  }
  const a = 1 - x;
  const b = y - x * x;
  return a * a + 100 * b * b;
}

function buildIvFallback() {
  const hist = new Float32Array([
    1.25, 1.95, 1.4246, 1.5648,
    1.4246, 1.5648, 1.5280, 1.5416,
    1.5280, 1.5416, 1.53205, 1.53214,
    1.53205, 1.53214, 1.532089, 1.532089,
  ]);
  const boxes = new Float32Array([
    0.85, 1.15, 0.85, 1.15, 0.0, 0.18,
    0.92, 1.08, 0.90, 1.10, 0.0, 0.04,
    0.96, 1.04, 0.95, 1.05, 0.0, 0.008,
    0.72, 0.92, 0.55, 0.85, 0.01, 0.42,
    1.08, 1.28, 1.15, 1.55, 0.02, 0.65,
  ]);
  const pruned = new Float32Array([
    -1.0, 0.2, -0.5, 0.9,
    -1.0, 0.2, 0.9, 2.3,
    0.2, 1.2, -0.5, 0.5,
    1.2, 2.2, -0.5, 0.9,
    0.2, 0.85, 1.2, 2.3,
    1.3, 2.2, 1.5, 2.3,
  ]);
  return {
    preset: 0,
    surf: 0,
    rLo: 1.532088,
    rHi: 1.532089,
    rWidth: 1e-6,
    brouwer: true,
    histN: 4,
    fLo: 0.0,
    fHi: 0.000047,
    bx: 1.0,
    by: 1.0,
    actN: 5,
    prN: 6,
    certOk: true,
    hist,
    boxes,
    pruned,
  };
}

function normalizeIvState(state) {
  const s = state || {};
  const wv = getWasmViews(s);
  if (wv) {
    const u = wv.u;
    const fv = wv.f;
    const histN = clamp(u[G.IV_HIST_N], 0, 12) | 0;
    const actN = clamp(u[G.IV_ACTIVE], 0, 96) | 0;
    const prN = clamp(u[G.IV_PRUNED], 0, 128) | 0;
    return {
      preset: clamp(u[G.IV_PRESET], 0, 2) | 0,
      surf: clamp(u[G.IV_SURF], 0, 1) | 0,
      rLo: fin(fv[G.IV_RLO], 1.53),
      rHi: fin(fv[G.IV_RHI], 1.53),
      rWidth: Math.abs(fin(fv[G.IV_RWIDTH], 0)),
      brouwer: u[G.IV_BROUWER] !== 0,
      histN,
      fLo: fin(fv[G.IV_FLO], 0),
      fHi: fin(fv[G.IV_FHI], 0),
      bx: fin(fv[G.IV_BX], 1),
      by: fin(fv[G.IV_BY], 1),
      actN,
      prN,
      certOk: u[G.IV_CERT_OK] !== 0,
      hist: wv.f32At(OFF.IV_HIST, histN * 4),
      boxes: wv.f32At(OFF.IV_BOXES, actN * 6),
      pruned: wv.f32At(OFF.IV_PRUNED, prN * 4),
      hoverBox: Number.isInteger(s.hoverBox) ? s.hoverBox : -1,
    };
  }
  const fb = buildIvFallback();
  return {
    ...fb,
    preset: clamp(s.preset ?? fb.preset, 0, 2) | 0,
    surf: clamp(s.surf ?? fb.surf, 0, 1) | 0,
    hoverBox: Number.isInteger(s.hoverBox) ? s.hoverBox : -1,
  };
}

export function drawIntervalArithStage(ctx, w, h, state = {}) {
  const W = Math.max(240, Math.round(fin(w, 1200)));
  const H = Math.max(240, Math.round(fin(h, 540)));
  const narrow = W < 580;
  const pad = narrow ? 5 : 8;
  const ptr = getPointer(state);
  const s = normalizeIvState(state);
  const boxHits = [];

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const hh = drawHeaderBar(
    ctx,
    W,
    `04 · CERTIFIED INTERVAL ARITHMETIC · 2D B&B (${IV_SURF_NAMES[s.surf].toUpperCase()}) · 1D NEWTON`,
    `04 INTERVAL · ${IV_SURF_NAMES[s.surf].toUpperCase()}`,
    [
      { text: `${s.actN} ACT / ${s.prN} PRN`, color: PAL.info, border: PAL.rule },
      { text: s.brouwer ? "BROUWER CERTIFIED" : "CONVERGING", color: s.brouwer ? PAL.ok : PAL.warn, bg: hexAlpha(s.brouwer ? PAL.ok : PAL.warn, 0.14), border: s.brouwer ? PAL.ok : PAL.warn },
    ],
  );

  const bodyY = hh + pad;
  const bodyW = W - pad * 2;
  const bodyH = Math.max(180, H - bodyY - pad);

  let bbRect, newtonRect;
  if (narrow) {
    const tH = Math.round(bodyH * 0.50);
    const bH = Math.max(100, bodyH - tH - pad);
    bbRect = { x: pad, y: bodyY, w: bodyW, h: tH };
    newtonRect = { x: pad, y: bodyY + tH + pad, w: bodyW, h: bH };
  } else {
    const lw = Math.round(bodyW * 0.54);
    const rw = bodyW - lw - pad;
    bbRect = { x: pad, y: bodyY, w: lw, h: bodyH };
    newtonRect = { x: pad + lw + pad, y: bodyY, w: rw, h: bodyH };
  }

  // ---- LEFT PANE: 2D CERTIFIED BRANCH-AND-BOUND LANDSCAPE ----
  const bbPlate = drawPlate(
    ctx,
    bbRect.x,
    bbRect.y,
    bbRect.w,
    bbRect.h,
    narrow ? `2D B&B · ${IV_SURF_NAMES[s.surf].toUpperCase()}` : `2D CERTIFIED BRANCH-AND-BOUND (${IV_SURF_NAMES[s.surf].toUpperCase()})`,
    `f*∈[${s.fLo.toFixed(3)},${s.fHi.toFixed(3)}]`,
    PAL.ok,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(bbPlate.innerX, bbPlate.innerY, bbPlate.innerW, bbPlate.innerH);
  ctx.clip();

  const footH = narrow ? 18 : 22;
  const mx = bbPlate.innerX + 6;
  const my = bbPlate.innerY + 5;
  const mw = Math.max(48, bbPlate.innerW - 12);
  const mh = Math.max(48, bbPlate.innerH - footH - 10);

  const xMin = s.surf === 0 ? -1.0 : -4.5;
  const xMax = s.surf === 0 ? 2.2 : 4.5;
  const yMin = s.surf === 0 ? -0.5 : -4.5;
  const yMax = s.surf === 0 ? 2.3 : 4.5;
  const mapX = (x) => fin(mx + ((x - xMin) / (xMax - xMin)) * mw);
  const mapY = (y) => fin(my + mh - ((y - yMin) / (yMax - yMin)) * mh);

  // Field Signals calibrated thermal contour grid (obsidian -> slate -> steel-ice -> amber -> signal-orange)
  const gCols = narrow ? 28 : 42;
  const gRows = narrow ? 20 : 30;
  const cw = mw / gCols;
  const ch = mh / gRows;
  const logCap = s.surf === 0 ? Math.log1p(260) : Math.log1p(380);
  for (let r = 0; r < gRows; r++) {
    const yv = yMax - ((r + 0.5) / gRows) * (yMax - yMin);
    const py0 = Math.floor(my + r * ch);
    const py1 = Math.ceil(my + (r + 1) * ch);
    for (let c = 0; c < gCols; c++) {
      const xv = xMin + ((c + 0.5) / gCols) * (xMax - xMin);
      const fv = evalSurface(s.surf, xv, yv);
      const t = clamp(Math.log1p(Math.max(0, fv)) / logCap, 0, 1);
      const px0 = Math.floor(mx + c * cw);
      const px1 = Math.ceil(mx + (c + 1) * cw);
      ctx.fillStyle = fieldColor(t * 0.82);
      ctx.fillRect(px0, py0, Math.max(1, px1 - px0), Math.max(1, py1 - py0));
    }
  }

  // Crisp subtle grid over thermal landscape
  drawGrid(ctx, mx, my, mw, mh, 6, 6);

  // Dimmed pruned boxes (#303539)
  for (let i = 0; i < s.prN; i++) {
    const p0 = mapX(fin(s.pruned[i * 4], xMin));
    const p1 = mapX(fin(s.pruned[i * 4 + 1], xMin));
    const q0 = mapY(fin(s.pruned[i * 4 + 3], yMax));
    const q1 = mapY(fin(s.pruned[i * 4 + 2], yMin));
    const rx = Math.round(clamp(Math.min(p0, p1), mx, mx + mw));
    const ry = Math.round(clamp(Math.min(q0, q1), my, my + mh));
    const rw = Math.max(1, Math.round(clamp(Math.abs(p1 - p0), 1, mx + mw - rx)));
    const rh = Math.max(1, Math.round(clamp(Math.abs(q1 - q0), 1, my + mh - ry)));
    ctx.fillStyle = hexAlpha(PAL.bed, 0.36);
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1));
  }

  // Active candidate boxes (#ff713d) + hit regions
  let hovIdx = s.hoverBox;
  for (let i = 0; i < s.actN; i++) {
    const xLo = fin(s.boxes[i * 6], 0);
    const xHi = fin(s.boxes[i * 6 + 1], 0);
    const yLo = fin(s.boxes[i * 6 + 2], 0);
    const yHi = fin(s.boxes[i * 6 + 3], 0);
    const fLo = fin(s.boxes[i * 6 + 4], 0);
    const fHi = fin(s.boxes[i * 6 + 5], 0);
    const p0 = mapX(xLo);
    const p1 = mapX(xHi);
    const q0 = mapY(yHi);
    const q1 = mapY(yLo);
    const rx = Math.round(clamp(Math.min(p0, p1), mx, mx + mw - 2));
    const ry = Math.round(clamp(Math.min(q0, q1), my, my + mh - 2));
    const rw = Math.max(3, Math.round(clamp(Math.abs(p1 - p0), 3, mx + mw - rx)));
    const rh = Math.max(3, Math.round(clamp(Math.abs(q1 - q0), 3, my + mh - ry)));
    const hit = { idx: i, xLo, xHi, yLo, yHi, fLo, fHi, x: rx, y: ry, w: rw, h: rh };
    boxHits.push(hit);
    if (inRect(ptr, hit)) hovIdx = i;
  }

  for (let i = 0; i < boxHits.length; i++) {
    const b = boxHits[i];
    const isHov = i === hovIdx;
    ctx.fillStyle = hexAlpha(PAL.signal, isHov ? 0.34 : 0.16);
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = isHov ? PAL.focus : PAL.signal;
    ctx.lineWidth = isHov ? 1.8 : 1.2;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, Math.max(1, b.w - 1), Math.max(1, b.h - 1));
  }

  // Optimal minimum enclosure reticle [x*, y*]
  const optX = mapX(s.bx);
  const optY = mapY(s.by);
  ctx.strokeStyle = PAL.ok;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(optX - 9, px(optY));
  ctx.lineTo(optX + 9, px(optY));
  ctx.moveTo(px(optX), optY - 9);
  ctx.lineTo(px(optX), optY + 9);
  ctx.stroke();
  drawSquareNode(ctx, optX, optY, 3, PAL.ok, PAL.bed, 1);

  // Border around 2D map
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(px(mx) - 0.5, px(my) - 0.5, mw, mh);

  // Corner LUT scale legend inside 2D map (top-right, compact)
  if (!narrow && mw > 220) {
    const lgW = 74;
    const lgX = mx + mw - lgW - 6;
    const lgY = my + 6;
    ctx.fillStyle = hexAlpha(PAL.bed, 0.84);
    ctx.fillRect(lgX - 4, lgY - 3, lgW + 8, 18);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(lgX - 3.5, lgY - 2.5, lgW + 7, 17);
    for (let i = 0; i < lgW; i++) {
      ctx.fillStyle = fieldColor((i / lgW) * 0.82);
      ctx.fillRect(lgX + i, lgY, 1, 5);
    }
    ctx.font = `500 7px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("LOW", lgX, lgY + 10);
    ctx.textAlign = "right";
    ctx.fillText("HIGH f", lgX + lgW, lgY + 10);
  }

  // Footer box / minimum inspector strip
  const fy = bbPlate.innerY + bbPlate.innerH - footH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(bbPlate.innerX, fy, bbPlate.innerW, footH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(bbPlate.innerX, px(fy));
  ctx.lineTo(bbPlate.innerX + bbPlate.innerW, px(fy));
  ctx.stroke();

  const hb = hovIdx >= 0 && boxHits[hovIdx] ? boxHits[hovIdx] : null;
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = hb ? PAL.signal : PAL.ok;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const inspTxt = hb
    ? `BOX#${hb.idx} x∈[${hb.xLo.toFixed(2)},${hb.xHi.toFixed(2)}] y∈[${hb.yLo.toFixed(2)},${hb.yHi.toFixed(2)}] f∈[${hb.fLo.toFixed(2)},${hb.fHi.toFixed(2)}]`
    : `MIN [x*,y*]=(${s.bx.toFixed(3)}, ${s.by.toFixed(3)}) · ${s.actN} ACT / ${s.prN} PRUNED`;
  ctx.fillText(fitText(ctx, inspTxt, bbPlate.innerW - 12), bbPlate.innerX + 7, fy + footH * 0.5 + 0.5);
  ctx.restore();

  // ---- RIGHT PANE: DUAL 1D INTERVAL NEWTON & BROUWER CERTIFICATE ----
  const nwPlate = drawPlate(
    ctx,
    newtonRect.x,
    newtonRect.y,
    newtonRect.w,
    newtonRect.h,
    narrow ? `1D NEWTON · ${IV_FN_NAMES[s.preset]}` : `1D INTERVAL NEWTON & BROUWER CERTIFICATE (${IV_FN_NAMES[s.preset]})`,
    `w=${fmtSci(s.rWidth)}`,
    s.brouwer ? PAL.ok : PAL.warn,
    s.brouwer ? PAL.ok : PAL.rule,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(nwPlate.innerX, nwPlate.innerY, nwPlate.innerW, nwPlate.innerH);
  ctx.clip();

  const sealH = narrow ? 20 : 24;
  const contentH = Math.max(60, nwPlate.innerH - sealH);
  const topH = Math.round(contentH * 0.54);
  const botY = nwPlate.innerY + topH;
  const botH = Math.max(36, contentH - topH);

  // TOP HALF: Nested Interval Brackets [lo_k, hi_k] around root x*
  const shown = Math.max(1, Math.min(s.histN, narrow ? 5 : 6));
  const domLo = s.histN > 0 ? fin(s.hist[0], 0) : 0;
  const domHi = s.histN > 0 ? Math.max(domLo + 1e-6, fin(s.hist[1], 1)) : 1;
  const lx = nwPlate.innerX + 34;
  const lw = Math.max(40, nwPlate.innerW - (narrow ? 96 : 116));
  const lTop = nwPlate.innerY + 18;
  const lAvail = Math.max(24, topH - 22);
  const rStep = Math.max(10, Math.floor(lAvail / shown));
  const mapL = (v) => fin(lx + clamp((v - domLo) / Math.max(1e-9, domHi - domLo), 0, 1) * lw);

  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`BRACKETS [lo_k, hi_k] → x*=${((s.rLo + s.rHi) * 0.5).toFixed(5)}`, nwPlate.innerX + 6, nwPlate.innerY + 9);

  // Certified root hairline in PAL.signal
  const rootMid = (s.rLo + s.rHi) * 0.5;
  const rootPx = px(mapL(rootMid));
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(rootPx, lTop - 2);
  ctx.lineTo(rootPx, lTop + shown * rStep);
  ctx.stroke();

  const widths = [];
  for (let k = 0; k < shown; k++) {
    const xlo = s.histN > k ? fin(s.hist[k * 4], domLo) : domLo;
    const xhi = s.histN > k ? fin(s.hist[k * 4 + 1], domHi) : domHi;
    const nlo = s.histN > k ? fin(s.hist[k * 4 + 2], xlo) : xlo;
    const nhi = s.histN > k ? fin(s.hist[k * 4 + 3], xhi) : xhi;
    const wk = Math.max(0, xhi - xlo);
    widths.push(wk);
    const ry = lTop + k * rStep;
    const barH = Math.max(6, rStep - 4);
    const inside = (nlo > xlo && nhi < xhi) || wk < 1e-5;

    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText(`k=${k}`, nwPlate.innerX + 6, ry + barH * 0.5 + 0.5);

    const ax0 = Math.round(mapL(xlo));
    const ax1 = Math.round(mapL(xhi));
    ctx.fillStyle = hexAlpha(PAL.info, 0.16);
    ctx.fillRect(ax0, ry + 1, Math.max(3, ax1 - ax0), barH);
    ctx.strokeStyle = PAL.info;
    ctx.lineWidth = 1;
    ctx.strokeRect(ax0 + 0.5, ry + 1.5, Math.max(2, ax1 - ax0 - 1), Math.max(2, barH - 1));

    const nx0 = Math.round(mapL(nlo));
    const nx1 = Math.round(mapL(nhi));
    ctx.fillStyle = inside ? PAL.ok : PAL.signal;
    ctx.fillRect(nx0, ry + 3, Math.max(2, nx1 - nx0), Math.max(2, barH - 4));

    ctx.font = `500 7.6px ${FONT_MONO}`;
    ctx.fillStyle = inside ? PAL.ok : PAL.warn;
    ctx.textAlign = "right";
    ctx.fillText(wk < 1e-6 ? "CONV" : fmtSci(wk), nwPlate.innerX + nwPlate.innerW - 6, ry + barH * 0.5 + 0.5);
  }

  // Divider between brackets and quadratic width bars
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(nwPlate.innerX, px(botY));
  ctx.lineTo(nwPlate.innerX + nwPlate.innerW, px(botY));
  ctx.stroke();

  // BOTTOM HALF: Quadratic width contraction bars (log10 width)
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("QUADRATIC CONTRACTION (−log10 WIDTH)", nwPlate.innerX + 6, botY + 9);

  const qx = nwPlate.innerX + 8;
  const qy = botY + 18;
  const qw = Math.max(40, nwPlate.innerW - 16);
  const qh = Math.max(18, botH - 32);
  drawGrid(ctx, qx, qy, qw, qh, shown, 2);

  const qStep = qw / Math.max(1, widths.length);
  for (let k = 0; k < widths.length; k++) {
    const wk = Math.max(1e-7, widths[k]);
    const negLog = clamp(-Math.log10(wk), 0.1, 7.0);
    const barH = Math.max(3, Math.round((negLog / 7.0) * (qh - 2)));
    const bx = Math.round(qx + k * qStep + 3);
    const bw = Math.max(6, Math.round(qStep - 6));
    const isLast = k === widths.length - 1;
    ctx.fillStyle = isLast ? PAL.ok : (k === 0 ? PAL.info : PAL.warn);
    ctx.fillRect(bx, Math.round(qy + qh - barH), bw, barH);

    ctx.font = `500 7.4px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "center";
    ctx.fillText(`k${k}`, bx + bw * 0.5, qy + qh + 7);
  }

  // Bottom Brouwer Fixed-Point Certified Seal
  const sy = nwPlate.innerY + nwPlate.innerH - sealH;
  const sealCol = s.brouwer ? PAL.ok : PAL.warn;
  ctx.fillStyle = hexAlpha(sealCol, 0.12);
  ctx.fillRect(nwPlate.innerX, sy, nwPlate.innerW, sealH);
  ctx.strokeStyle = sealCol;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(nwPlate.innerX, px(sy));
  ctx.lineTo(nwPlate.innerX + nwPlate.innerW, px(sy));
  ctx.stroke();

  ctx.font = `600 8.2px ${FONT_MONO}`;
  ctx.fillStyle = sealCol;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const bSeal = s.brouwer
    ? (narrow ? "BROUWER CERTIFIED" : "BROUWER FIXED-POINT CERTIFIED")
    : "ITERATING CONTRACTION";
  ctx.fillText(fitText(ctx, bSeal, nwPlate.innerW - 108), nwPlate.innerX + 7, sy + sealH * 0.5 + 0.5);

  ctx.fillStyle = PAL.secondary;
  ctx.textAlign = "right";
  ctx.fillText(
    `[${s.fLo.toFixed(2)},${s.fHi.toFixed(2)}] · ${s.actN}/${s.prN}`,
    nwPlate.innerX + nwPlate.innerW - 7,
    sy + sealH * 0.5 + 0.5,
  );

  ctx.restore();
  ctx.restore();

  return { boxHits };
}
