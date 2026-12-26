// SPDX-License-Identifier: MIT
// Manifold Opt — Pure PostIndustrial 2D Optimization Instrument
// Built on ../shared/tactile_2d.js and manifold_opt.wasm (Canvas 2D)
import {
  paintAnodizedSurface,
  drawGlassWell,
  drawPrecisionGraticule,
  drawPhosphorTrace,
  MagneticCrosshair2D,
  CanvasCamera2D,
} from "../shared/tactile_2d.js";
import { createHarmonicSynth } from "./audio.js";

const PAL = {
  bg: "#050607",
  panel: "#0e1012",
  well: "#0e1012",
  raised: "#1b1e21",
  hairline: "#303539",
  rim: "#687175",
  ink: "#f3f2eb",
  secondary: "#c5cbcb",
  muted: "#9da7aa",
  accent: "#ff713d",
  info: "#9ccbdb",
  ok: "#9bd8b2",
  warn: "#f6cb73",
  fault: "#ff8176",
};

const FONT_DISP = '600 13px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif';
const FONT_UI = '500 10.5px Inter, system-ui, sans-serif';
const FONT_MONO = '400 10px "JetBrains Mono", ui-monospace, monospace';
const FONT_MONO_SM = '400 9px "JetBrains Mono", ui-monospace, monospace';

const STAGE_META = [
  { scrub: "WALL OFFSET", title: "MEHROTRA CENTRAL PATH · (x0, x1) SLICE", sideTitle: "DUALITY GAP SCOPE" },
  { scrub: "QUERY ORBIT", title: "LORENTZ CONE K = {||v|| <= t} · MOREAU DECOMPOSITION", sideTitle: "ADMM SPIRAL & RESIDUAL" },
  { scrub: "CUT BUDGET",  title: "CUTTING POLYTOPE · (x0, x1) LATTICE & GOMORY CUTS", sideTitle: "3-LAYER LATTICE & BOUNDS" },
  { scrub: "FLOW DEMAND", title: "TRANSSHIPMENT NETWORK · DUAL POTENTIALS π_i", sideTitle: "6×6 HUNGARIAN MATRIX" },
];

const canvas = document.getElementById("viewport");
const ctx = canvas.getContext("2d");
const hudTop = document.getElementById("hud-top");
const hudBottom = document.getElementById("hud-bottom");
const modeButtons = Array.from(document.querySelectorAll(".bm-mode-btn"));
const btnSculpt = document.getElementById("btn-sculpt");
const btnAudio = document.getElementById("btn-audio");
const btnPause = document.getElementById("btn-pause");
const btnReset = document.getElementById("btn-reset");
const scrubInput = document.getElementById("scrub-u");
const scrubTag = document.getElementById("scrub-label");
const scrubVal = document.getElementById("scrub-val");
const readoutEl = document.getElementById("readout-text");

const synth = createHarmonicSynth();
const cam = new CanvasCamera2D();
const crosshair = new MagneticCrosshair2D();

const state = {
  stage: 0,
  paused: false,
  reducedMotion: false,
  sculptMode: false,
  sculptU: 0.0,
  sculptV: 0.0,
  time: 0.0,
  dragging: false,
  dragSculpt: false,
  lastX: 0,
  lastY: 0,
  pointerX: -1,
  pointerY: -1,
  viewW: 1280,
  viewH: 800,
  mainRect: { x: 14, y: 58, w: 800, h: 680 },
};

let wasm = null;
let memF32 = null;
let ptrs = {};

function fmtSci(v) {
  if (!Number.isFinite(v)) return "0.0";
  const a = Math.abs(v);
  if (a === 0) return "0.0e+0";
  if (a < 0.01 || a >= 1000) return v.toExponential(1);
  return v.toFixed(3);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function updateReadout() {
  if (!wasm) return;
  const allocs = wasm.get_u32(10);
  if (state.stage === 0) {
    readoutEl.textContent = `DUALITY GAP ${fmtSci(wasm.get_ipm_gap())} · ITERS ${wasm.get_ipm_iters()} · OBJ ${wasm.get_ipm_obj().toFixed(3)} · ${allocs} ALLOCS`;
  } else if (state.stage === 1) {
    readoutEl.textContent = `MOREAU ORTH ${fmtSci(wasm.get_cone_orth())} · ADMM ${wasm.get_cone_iters()} IT · DIST ${wasm.get_cone_dist().toFixed(3)} · ${allocs} ALLOCS`;
  } else if (state.stage === 2) {
    readoutEl.textContent = `IP ${wasm.get_mip_incumbent().toFixed(2)} · LP ${wasm.get_mip_lp_obj().toFixed(2)} · CUTS ${wasm.get_mip_cuts()} · NODES ${wasm.get_mip_nodes()} · ${allocs} ALLOCS`;
  } else {
    readoutEl.textContent = `FLOW COST ${wasm.get_flow_cost().toFixed(2)} · ROUTED ${wasm.get_flow_total().toFixed(1)} · HUNGARIAN ${wasm.get_flow_assign_cost().toFixed(2)} · ${allocs} ALLOCS`;
  }
}

function setStage(idx) {
  state.stage = ((idx % 4) + 4) % 4;
  document.body.dataset.stage = String(state.stage);
  for (const btn of modeButtons) {
    const active = Number(btn.dataset.stage) === state.stage;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-current", String(active));
    btn.setAttribute("aria-selected", String(active));
  }
  const meta = STAGE_META[state.stage];
  state.sculptU = 0.0;
  state.sculptV = 0.0;
  scrubInput.value = "0";
  scrubTag.textContent = meta.scrub;
  scrubVal.textContent = "+0.00";
  cam.reset();
  if (wasm) {
    wasm.set_stage(state.stage);
    wasm.set_sculpt(0.0, 0.0);
    updateReadout();
  }
  synth.onStageChange(state.stage);
}

function applySculpt(u, v) {
  state.sculptU = clamp(u, -1, 1);
  state.sculptV = clamp(v, -1, 1);
  scrubInput.value = state.sculptU.toFixed(3);
  scrubVal.textContent = (state.sculptU >= 0 ? "+" : "") + state.sculptU.toFixed(2);
  if (wasm) {
    wasm.set_sculpt(state.sculptU, state.sculptV);
    updateReadout();
  }
  synth.onSculpt(state.stage, state.sculptU, state.sculptV);
}

function setSculptMode(on) {
  state.sculptMode = !!on;
  document.body.dataset.sculpt = String(state.sculptMode);
  btnSculpt.setAttribute("aria-pressed", String(state.sculptMode));
  btnSculpt.textContent = state.sculptMode ? "SCULPT" : "PAN";
}

function setPaused(on) {
  state.paused = !!on;
  btnPause.setAttribute("aria-pressed", String(state.paused));
  btnPause.classList.toggle("is-on", !state.paused);
  btnPause.textContent = state.paused ? "PLAY" : "PAUSE";
  if (wasm) wasm.set_run(state.paused ? 0 : 1);
}

function resetAll() {
  cam.reset();
  if (wasm) wasm.reset();
  setStage(state.stage);
  setPaused(state.reducedMotion);
}

// =========================================================================
// 2D GEOMETRY & DRAWING HELPERS (STRICT POSTINDUSTRIAL PALETTE)
// =========================================================================
function drawPanelHeader(rect, title, tag, accent = PAL.accent) {
  const hh = 26;
  ctx.fillStyle = PAL.raised;
  ctx.fillRect(rect.x + 1, rect.y + 1, rect.w - 2, hh);
  ctx.fillStyle = accent;
  ctx.fillRect(rect.x, rect.y, rect.w, 2);
  ctx.strokeStyle = PAL.hairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rect.x, Math.round(rect.y + hh) + 0.5);
  ctx.lineTo(rect.x + rect.w, Math.round(rect.y + hh) + 0.5);
  ctx.stroke();

  ctx.font = FONT_DISP;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, rect.x + 10, rect.y + hh * 0.5 + 1);

  if (tag) {
    ctx.font = FONT_MONO_SM;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "right";
    ctx.fillText(tag, rect.x + rect.w - 10, rect.y + hh * 0.5 + 1);
  }
  return { x: rect.x + 1, y: rect.y + hh + 1, w: rect.w - 2, h: rect.h - hh - 2 };
}

function clipPolyHalfPlane(poly, a, b, c) {
  // Keeps points where a*x + b*y <= c
  if (poly.length === 0) return [];
  const out = [];
  const evalPt = (p) => a * p[0] + b * p[1] - c;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    const d1 = evalPt(p1);
    const d2 = evalPt(p2);
    const in1 = d1 <= 1e-6;
    const in2 = d2 <= 1e-6;
    if (in1 && in2) {
      out.push(p2);
    } else if (in1 && !in2) {
      const t = d1 / (d1 - d2);
      out.push([p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])]);
    } else if (!in1 && in2) {
      const t = d1 / (d1 - d2);
      out.push([p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])]);
      out.push(p2);
    }
  }
  return out;
}

function drawHatchPolygon(pts, stroke, step = 10) {
  if (pts.length < 3) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  const span = maxY - minY;
  ctx.beginPath();
  for (let x = minX - span; x < maxX + span; x += step) {
    ctx.moveTo(x, minY);
    ctx.lineTo(x + span, maxY);
  }
  ctx.stroke();
  ctx.restore();
}

function drawArrow(x0, y0, x1, y1, color, width = 1.6, head = 7) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ux = dx / len;
  const uy = dy / len;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - ux * head * 0.65, y1 - uy * head * 0.65);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * head - uy * head * 0.45, y1 - uy * head + ux * head * 0.45);
  ctx.lineTo(x1 - ux * head + uy * head * 0.45, y1 - uy * head - ux * head * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTag(x, y, text, fg = PAL.ink, border = PAL.rim, align = "left") {
  ctx.save();
  ctx.font = FONT_MONO_SM;
  const pad = 5;
  const tw = ctx.measureText(text).width + pad * 2;
  const th = 16;
  const bx = Math.round(align === "right" ? x - tw : align === "center" ? x - tw * 0.5 : x) + 0.5;
  const by = Math.round(y - th * 0.5) + 0.5;
  ctx.fillStyle = PAL.panel;
  ctx.fillRect(bx, by, tw, th);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, tw, th);
  ctx.fillStyle = fg;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, bx + pad, by + th * 0.5);
  ctx.restore();
}

function drawKvRows(x, y, w, h, rows) {
  const rowH = Math.max(18, Math.min(24, Math.floor(h / Math.max(1, rows.length))));
  ctx.save();
  for (let i = 0; i < rows.length; i++) {
    const ry = y + i * rowH;
    if (ry + rowH > y + h + 2) break;
    if (i > 0) {
      ctx.strokeStyle = PAL.raised;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, Math.round(ry) + 0.5);
      ctx.lineTo(x + w, Math.round(ry) + 0.5);
      ctx.stroke();
    }
    ctx.font = FONT_MONO_SM;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = PAL.muted;
    ctx.fillText(rows[i][0], x + 8, ry + rowH * 0.5);
    ctx.textAlign = "right";
    ctx.fillStyle = rows[i][2] || PAL.ink;
    ctx.fillText(rows[i][1], x + w - 8, ry + rowH * 0.5);
  }
  ctx.restore();
}

function makeWorldTransform(body, worldRadius, camState) {
  const scale = (Math.min(body.w, body.h) * 0.44 / worldRadius) * camState.zoom;
  const cx = body.x + body.w * 0.5 + camState.x * camState.zoom;
  const cy = body.y + body.h * 0.5 + camState.y * camState.zoom;
  return {
    toScreen: (wx, wy) => [cx + wx * scale, cy - wy * scale],
    scale,
    cx,
    cy,
  };
}

function drawAxesTicks(body, tf, step, xLabel, yLabel) {
  ctx.save();
  ctx.strokeStyle = PAL.hairline;
  ctx.lineWidth = 1;
  const [ox, oy] = tf.toScreen(0, 0);
  const ax = Math.round(ox) + 0.5;
  const ay = Math.round(oy) + 0.5;
  ctx.beginPath();
  if (ay >= body.y && ay <= body.y + body.h) {
    ctx.moveTo(body.x, ay);
    ctx.lineTo(body.x + body.w, ay);
  }
  if (ax >= body.x && ax <= body.x + body.w) {
    ctx.moveTo(ax, body.y);
    ctx.lineTo(ax, body.y + body.h);
  }
  ctx.stroke();

  ctx.font = FONT_MONO_SM;
  ctx.fillStyle = PAL.muted;
  for (let v = -4; v <= 4; v += step) {
    if (Math.abs(v) < 1e-6) continue;
    const [tx] = tf.toScreen(v, 0);
    if (tx > body.x + 24 && tx < body.x + body.w - 24 && ay > body.y + 16 && ay < body.y + body.h - 16) {
      ctx.strokeStyle = PAL.rim;
      ctx.beginPath();
      ctx.moveTo(Math.round(tx) + 0.5, ay - 3);
      ctx.lineTo(Math.round(tx) + 0.5, ay + 3);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(v.toFixed(step < 1 ? 1 : 0), tx, ay + 5);
    }
    const [, ty] = tf.toScreen(0, v);
    if (ty > body.y + 16 && ty < body.y + body.h - 16 && ax > body.x + 26 && ax < body.x + body.w - 18) {
      ctx.strokeStyle = PAL.rim;
      ctx.beginPath();
      ctx.moveTo(ax - 3, Math.round(ty) + 0.5);
      ctx.lineTo(ax + 3, Math.round(ty) + 0.5);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(v.toFixed(step < 1 ? 1 : 0), ax - 6, ty);
    }
  }
  ctx.fillStyle = PAL.secondary;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(xLabel, body.x + body.w - 8, clamp(ay - 6, body.y + 18, body.y + body.h - 6));
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(yLabel, clamp(ax + 8, body.x + 8, body.x + body.w - 40), body.y + 6);
  ctx.restore();
}

// =========================================================================
// STAGE 0: CENTRAL PATH (MEHROTRA PRIMAL-DUAL IPM)
// =========================================================================
function renderStage0(mainRect, sideRect, camState) {
  drawGlassWell(ctx, mainRect.x, mainRect.y, mainRect.w, mainRect.h, 0, PAL, null);
  const body = drawPanelHeader(mainRect, STAGE_META[0].title, `ITERS=${wasm.get_ipm_iters()} · GAP=${fmtSci(wasm.get_ipm_gap())}`);

  const w0 = ptrs.ipmWall;
  const n0x = memF32[w0], n0y = memF32[w0 + 1], n0z = memF32[w0 + 2], h0 = memF32[w0 + 3];
  const n1x = memF32[w0 + 4], n1y = memF32[w0 + 5], n1z = memF32[w0 + 6], h1 = memF32[w0 + 7];
  const cxW = memF32[w0 + 8], cyW = memF32[w0 + 9];
  const qx = Math.max(0.2, memF32[w0 + 12]), qy = Math.max(0.2, memF32[w0 + 13]);

  const optOff = ptrs.ipmPath + 15 * 4;
  const optX = memF32[optOff], optY = memF32[optOff + 1], optZ = memF32[optOff + 2];
  const rhs0 = h0 - n0z * optZ;
  const rhs1 = h1 - n1z * optZ;

  const tf = makeWorldTransform(body, 1.45, camState);
  const snapCandidates = [];

  ctx.save();
  ctx.beginPath();
  ctx.rect(body.x, body.y, body.w, body.h);
  ctx.clip();

  drawPrecisionGraticule(ctx, body.x, body.y, body.w, body.h, 10, 8);
  drawAxesTicks(body, tf, 0.5, "x0", "x1");

  // Quadratic objective level-set contours centered at unconstrained minimum (cxW, cyW)
  const [ucSx, ucSy] = tf.toScreen(cxW, cyW);
  const levels = [0.06, 0.16, 0.32, 0.54, 0.84, 1.22, 1.70, 2.30];
  for (let i = 0; i < levels.length; i++) {
    const rx = Math.sqrt((2 * levels[i]) / qx) * tf.scale;
    const ry = Math.sqrt((2 * levels[i]) / qy) * tf.scale;
    ctx.strokeStyle = i % 2 === 0 ? PAL.hairline : PAL.raised;
    ctx.lineWidth = i % 2 === 0 ? 1.1 : 1;
    ctx.beginPath();
    ctx.ellipse(ucSx, ucSy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Inequality half-planes (hatched infeasible side)
  const worldBox = [[-4, -4], [4, -4], [4, 4], [-4, 4]];
  const drawHalfPlane = (nx, ny, rhs, lineColor, hatchColor, label) => {
    const infPoly = clipPolyHalfPlane(worldBox, -nx, -ny, -rhs).map(([x, y]) => tf.toScreen(x, y));
    if (infPoly.length >= 3) {
      ctx.fillStyle = "rgba(27, 30, 33, 0.42)";
      ctx.beginPath();
      ctx.moveTo(infPoly[0][0], infPoly[0][1]);
      for (let i = 1; i < infPoly.length; i++) ctx.lineTo(infPoly[i][0], infPoly[i][1]);
      ctx.closePath();
      ctx.fill();
      drawHatchPolygon(infPoly, hatchColor, 11);
    }
    const norm2 = Math.hypot(nx, ny) || 1;
    const ux = nx / norm2, uy = ny / norm2;
    const px = (rhs / norm2) * ux, py = (rhs / norm2) * uy;
    const tx = -uy, ty = ux;
    const [xA, yA] = tf.toScreen(px - tx * 4, py - ty * 4);
    const [xB, yB] = tf.toScreen(px + tx * 4, py + ty * 4);
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(xA, yA);
    ctx.lineTo(xB, yB);
    ctx.stroke();

    // Outward normal arrow at midpoint near center
    const [nx0, ny0] = tf.toScreen(px, py);
    const [nx1, ny1] = tf.toScreen(px + ux * 0.24, py + uy * 0.24);
    drawArrow(nx0, ny0, nx1, ny1, lineColor, 1.3, 6);
    drawTag(nx1 + 6, ny1, label, lineColor, PAL.hairline);
  };

  drawHalfPlane(n1x, n1y, rhs1, PAL.info, PAL.raised, "a1·x <= b1");
  drawHalfPlane(n0x, n0y, rhs0, PAL.ink, PAL.hairline, "a0·x <= b0");

  // Unconstrained minimum marker
  ctx.strokeStyle = PAL.muted;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(Math.round(ucSx - 4) + 0.5, Math.round(ucSy - 4) + 0.5, 8, 8);
  drawTag(ucSx + 8, ucSy - 10, `x_unc (${cxW.toFixed(2)}, ${cyW.toFixed(2)})`, PAL.muted, PAL.hairline);
  snapCandidates.push({ x: ucSx, y: ucSy, label: `UNCONSTRAINED (${cxW.toFixed(2)}, ${cyW.toFixed(2)})` });

  // Mehrotra central path trajectory in signal #ff713d
  const pathPts = [];
  const gapSeries = [];
  for (let i = 0; i < 16; i++) {
    const o = ptrs.ipmPath + i * 4;
    const px = memF32[o], py = memF32[o + 1], mu = memF32[o + 3];
    const sp = tf.toScreen(px, py);
    pathPts.push(sp);
    gapSeries.push(Math.max(1e-10, mu));
    if (i === 0 || i === 1 || i === 2 || i === 3 || i === 15) {
      snapCandidates.push({
        x: sp[0],
        y: sp[1],
        label: i === 15 ? `KKT x* (${px.toFixed(2)}, ${py.toFixed(2)})` : `k=${i} μ=${fmtSci(mu)}`,
      });
    }
  }
  drawPhosphorTrace(ctx, pathPts, { color: PAL.accent, width: 2.2 });

  // Iterate nodes along central path
  for (let i = 0; i < 15; i++) {
    const [sx, sy] = pathPts[i];
    if (i > 0 && Math.hypot(sx - pathPts[i - 1][0], sy - pathPts[i - 1][1]) < 4) continue;
    ctx.fillStyle = i === 0 ? PAL.info : PAL.accent;
    ctx.fillRect(Math.round(sx - 3), Math.round(sy - 3), 6, 6);
    if (i === 0) drawTag(sx + 8, sy + 10, "x0 START", PAL.info, PAL.hairline);
  }

  // KKT optimum crosshair at x*
  const [ox, oy] = tf.toScreen(optX, optY);
  const rx = Math.round(ox) + 0.5, ry = Math.round(oy) + 0.5;
  ctx.strokeStyle = PAL.accent;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(rx - 14, ry); ctx.lineTo(rx - 5, ry);
  ctx.moveTo(rx + 5, ry); ctx.lineTo(rx + 14, ry);
  ctx.moveTo(rx, ry - 14); ctx.lineTo(rx, ry - 5);
  ctx.moveTo(rx, ry + 5); ctx.lineTo(rx, ry + 14);
  ctx.stroke();
  ctx.strokeRect(rx - 5, ry - 5, 10, 10);
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(rx - 2, ry - 2, 4, 4);
  drawTag(ox + 12, oy - 12, `KKT x* (${optX.toFixed(2)}, ${optY.toFixed(2)})`, PAL.accent, PAL.accent);

  ctx.restore();

  // Side panel: Log Duality Gap Scope + KKT telemetry
  drawGlassWell(ctx, sideRect.x, sideRect.y, sideRect.w, sideRect.h, 0, PAL, null);
  const sBody = drawPanelHeader(sideRect, STAGE_META[0].sideTitle, "LOG10(μ)", PAL.info);
  const scopeH = Math.max(110, Math.floor(sBody.h * 0.54));
  const sc = { x: sBody.x + 36, y: sBody.y + 12, w: Math.max(60, sBody.w - 48), h: scopeH - 30 };

  drawPrecisionGraticule(ctx, sc.x, sc.y, sc.w, sc.h, 6, 5);
  ctx.strokeStyle = PAL.hairline;
  ctx.strokeRect(Math.round(sc.x) + 0.5, Math.round(sc.y) + 0.5, Math.round(sc.w), Math.round(sc.h));

  // Tolerance line at 1e-8
  const logMin = -10, logMax = 1;
  const yOfLog = (lv) => sc.y + sc.h * (1 - clamp((lv - logMin) / (logMax - logMin), 0, 1));
  const tolY = Math.round(yOfLog(-8)) + 0.5;
  ctx.save();
  ctx.strokeStyle = PAL.ok;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(sc.x, tolY);
  ctx.lineTo(sc.x + sc.w, tolY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = FONT_MONO_SM;
  ctx.fillStyle = PAL.ok;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText("TOL 1e-8", sc.x + sc.w - 4, tolY - 2);

  // Y-axis log labels
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const exp of [0, -4, -8, -10]) {
    ctx.fillText(`1e${exp}`, sc.x - 5, yOfLog(exp));
  }

  // Plot log10(mu_k) across iterations
  const iters = Math.max(2, Math.min(15, wasm.get_ipm_iters()));
  const logPts = [];
  for (let k = 0; k <= iters; k++) {
    const val = k === iters ? Math.max(1e-10, wasm.get_ipm_gap()) : gapSeries[k];
    const px = sc.x + (k / iters) * sc.w;
    const py = yOfLog(Math.log10(Math.max(1e-10, val)));
    logPts.push([px, py]);
  }
  drawPhosphorTrace(ctx, logPts, { color: PAL.accent, width: 1.8, fillBottomY: sc.y + sc.h });
  for (const [px, py] of logPts) {
    ctx.fillStyle = PAL.ink;
    ctx.fillRect(Math.round(px - 2.5), Math.round(py - 2.5), 5, 5);
  }
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("k=0", sc.x, sc.y + sc.h + 4);
  ctx.textAlign = "right";
  ctx.fillText(`k=${iters}`, sc.x + sc.w, sc.y + sc.h + 4);
  ctx.restore();

  const kvY = sBody.y + scopeH + 4;
  ctx.strokeStyle = PAL.hairline;
  ctx.beginPath();
  ctx.moveTo(sBody.x, Math.round(kvY) + 0.5);
  ctx.lineTo(sBody.x + sBody.w, Math.round(kvY) + 0.5);
  ctx.stroke();

  drawKvRows(sBody.x, kvY + 4, sBody.w, sBody.h - scopeH - 8, [
    ["DUALITY GAP", fmtSci(wasm.get_ipm_gap()), PAL.accent],
    ["PRIMAL RES", fmtSci(wasm.get_ipm_pres()), PAL.ok],
    ["DUAL RES", fmtSci(wasm.get_ipm_dres()), PAL.ok],
    ["OBJECTIVE", wasm.get_ipm_obj().toFixed(4), PAL.ink],
    ["WALL h0", h0.toFixed(3), PAL.info],
    ["ITERATIONS", String(wasm.get_ipm_iters()), PAL.ink],
    ["HEAP ALLOCS", String(wasm.get_u32(10)), PAL.ok],
  ]);

  return { body, snapCandidates };
}

// =========================================================================
// STAGE 1: LORENTZ CONE (MOREAU DECOMPOSITION + ADMM)
// =========================================================================
function renderStage1(mainRect, sideRect, camState) {
  drawGlassWell(ctx, mainRect.x, mainRect.y, mainRect.w, mainRect.h, 0, PAL, null);
  const body = drawPanelHeader(mainRect, STAGE_META[1].title, `ORTH=${fmtSci(wasm.get_cone_orth())}`);

  const g = ptrs.coneGeom;
  const qx = memF32[g], qt = memF32[g + 1], qz = memF32[g + 2];
  const px = memF32[g + 4], pt = memF32[g + 5], pz = memF32[g + 6];
  const rx = memF32[g + 8], rt = memF32[g + 9], rz = memF32[g + 10];
  const ax = memF32[g + 12], at = memF32[g + 13], az = memF32[g + 14];

  // Meridian basis unit vector e_v along q's spatial component (qx, qz)
  const qRad = Math.hypot(qx, qz);
  const evx = qRad > 1e-6 ? qx / qRad : 1;
  const evz = qRad > 1e-6 ? qz / qRad : 0;
  const rOf = (x, z) => x * evx + z * evz;

  const qR = rOf(qx, qz);
  const pR = rOf(px, pz);
  const rR = rOf(rx, rz);

  const tf = makeWorldTransform(body, 1.7, camState);
  const snapCandidates = [];

  ctx.save();
  ctx.beginPath();
  ctx.rect(body.x, body.y, body.w, body.h);
  ctx.clip();

  drawPrecisionGraticule(ctx, body.x, body.y, body.w, body.h, 10, 8);
  drawAxesTicks(body, tf, 0.5, "||v||", "t");

  // Primal cone K: t >= |r|
  const kPoly = [tf.toScreen(0, 0), tf.toScreen(-3.2, 3.2), tf.toScreen(3.2, 3.2)];
  ctx.fillStyle = "rgba(156, 203, 219, 0.08)";
  ctx.beginPath();
  ctx.moveTo(kPoly[0][0], kPoly[0][1]);
  ctx.lineTo(kPoly[1][0], kPoly[1][1]);
  ctx.lineTo(kPoly[2][0], kPoly[2][1]);
  ctx.closePath();
  ctx.fill();

  // Polar cone K° = -K: t <= -|r|
  const polPoly = [tf.toScreen(0, 0), tf.toScreen(-3.2, -3.2), tf.toScreen(3.2, -3.2)];
  ctx.fillStyle = "rgba(246, 203, 115, 0.05)";
  ctx.beginPath();
  ctx.moveTo(polPoly[0][0], polPoly[0][1]);
  ctx.lineTo(polPoly[1][0], polPoly[1][1]);
  ctx.lineTo(polPoly[2][0], polPoly[2][1]);
  ctx.closePath();
  ctx.fill();
  drawHatchPolygon(polPoly, PAL.raised, 11);

  // 45-degree cone boundary rays
  const [oSx, oSy] = tf.toScreen(0, 0);
  const [kpL, kpLy] = tf.toScreen(-3.2, 3.2);
  const [kpR, kpRy] = tf.toScreen(3.2, 3.2);
  const [knL, knLy] = tf.toScreen(-3.2, -3.2);
  const [knR, knRy] = tf.toScreen(3.2, -3.2);

  ctx.strokeStyle = PAL.info;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(kpL, kpLy); ctx.lineTo(oSx, oSy); ctx.lineTo(kpR, kpRy);
  ctx.stroke();

  ctx.strokeStyle = PAL.rim;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(knL, knLy); ctx.lineTo(oSx, oSy); ctx.lineTo(knR, knRy);
  ctx.stroke();

  drawTag(oSx, tf.toScreen(0, 1.32)[1], "K : ||v|| <= t", PAL.info, PAL.hairline, "center");
  drawTag(oSx, tf.toScreen(0, -1.25)[1], "K° : ||v|| <= -t", PAL.warn, PAL.hairline, "center");

  // Projected points in meridian plane
  const [qSx, qSy] = tf.toScreen(qR, qt);
  const [pSx, pSy] = tf.toScreen(pR, pt);
  const [rSx, rSy] = tf.toScreen(rR, rt);

  // Moreau rectangle dashed tethers: q -> Pi_K(q) and q -> Pi_{K°}(q)
  ctx.save();
  ctx.strokeStyle = PAL.rim;
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(qSx, qSy); ctx.lineTo(pSx, pSy);
  ctx.moveTo(qSx, qSy); ctx.lineTo(rSx, rSy);
  ctx.stroke();
  ctx.restore();

  // Exact right-angle square at origin between Pi_K(q) and Pi_{K°}(q)
  const pLen = Math.hypot(pSx - oSx, pSy - oSy);
  const rLen = Math.hypot(rSx - oSx, rSy - oSy);
  if (pLen > 14 && rLen > 14) {
    const sq = Math.min(18, pLen * 0.25, rLen * 0.25);
    const upx = ((pSx - oSx) / pLen) * sq, upy = ((pSy - oSy) / pLen) * sq;
    const urx = ((rSx - oSx) / rLen) * sq, ury = ((rSy - oSy) / rLen) * sq;
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(oSx + upx, oSy + upy);
    ctx.lineTo(oSx + upx + urx, oSy + upy + ury);
    ctx.lineTo(oSx + urx, oSy + ury);
    ctx.stroke();
  }

  // Moreau decomposition vectors
  drawArrow(oSx, oSy, pSx, pSy, PAL.info, 2.2, 8);
  drawArrow(oSx, oSy, rSx, rSy, PAL.warn, 2.0, 8);
  drawArrow(oSx, oSy, qSx, qSy, PAL.accent, 2.0, 8);

  // Markers & labels
  ctx.fillStyle = PAL.info;
  ctx.fillRect(Math.round(pSx - 4), Math.round(pSy - 4), 8, 8);
  drawTag(pSx + 10, pSy - 10, `Π_K(q) (${pR.toFixed(2)}, ${pt.toFixed(2)})`, PAL.info, PAL.info);

  ctx.fillStyle = PAL.warn;
  ctx.fillRect(Math.round(rSx - 4), Math.round(rSy - 4), 8, 8);
  drawTag(rSx + 10, rSy + 10, `Π_K°(q) (${rR.toFixed(2)}, ${rt.toFixed(2)})`, PAL.warn, PAL.warn);

  ctx.fillStyle = PAL.accent;
  ctx.fillRect(Math.round(qSx - 5), Math.round(qSy - 5), 10, 10);
  ctx.strokeStyle = PAL.ink;
  ctx.strokeRect(Math.round(qSx - 5) + 0.5, Math.round(qSy - 5) + 0.5, 10, 10);
  drawTag(qSx + 10, qSy, `q (${qR.toFixed(2)}, ${qt.toFixed(2)})`, PAL.accent, PAL.accent);

  snapCandidates.push(
    { x: qSx, y: qSy, label: `QUERY q ||v||=${qR.toFixed(2)} t=${qt.toFixed(2)}` },
    { x: pSx, y: pSy, label: `PRIMAL Π_K(q) (${pR.toFixed(2)}, ${pt.toFixed(2)})` },
    { x: rSx, y: rSy, label: `POLAR Π_K°(q) (${rR.toFixed(2)}, ${rt.toFixed(2)})` },
  );
  ctx.restore();

  // Side inset: Top = (v_x, v_z) ADMM spiral projection; Bottom = Residual trace + telemetry
  drawGlassWell(ctx, sideRect.x, sideRect.y, sideRect.w, sideRect.h, 0, PAL, null);
  const sBody = drawPanelHeader(sideRect, STAGE_META[1].sideTitle, `ADMM ${wasm.get_cone_iters()} IT`, PAL.ok);

  const topH = Math.max(110, Math.floor(sBody.h * 0.46));
  const spBox = { x: sBody.x + 10, y: sBody.y + 8, w: sBody.w - 20, h: topH - 14 };
  ctx.save();
  ctx.beginPath();
  ctx.rect(spBox.x, spBox.y, spBox.w, spBox.h);
  ctx.clip();
  drawPrecisionGraticule(ctx, spBox.x, spBox.y, spBox.w, spBox.h, 6, 6);
  ctx.strokeStyle = PAL.hairline;
  ctx.strokeRect(Math.round(spBox.x) + 0.5, Math.round(spBox.y) + 0.5, Math.round(spBox.w) - 1, Math.round(spBox.h) - 1);

  const scx = spBox.x + spBox.w * 0.5;
  const scy = spBox.y + spBox.h * 0.5;
  const sScale = Math.min(spBox.w, spBox.h) * 0.30;
  const toAz = (x, z) => [scx + x * sScale, scy - z * sScale];

  // Cone cross-section ring at t = max(0.2, pt)
  ctx.strokeStyle = PAL.hairline;
  ctx.beginPath();
  ctx.arc(scx, scy, Math.max(0.2, Math.abs(pt)) * sScale, 0, Math.PI * 2);
  ctx.stroke();

  // ADMM spiral trajectory
  const admmPts = [];
  const resVals = [];
  for (let i = 0; i < 16; i++) {
    const o = ptrs.coneTraj + i * 4;
    admmPts.push(toAz(memF32[o], memF32[o + 2]));
    resVals.push(Math.max(1e-6, memF32[o + 3]));
  }
  drawPhosphorTrace(ctx, admmPts, { color: PAL.ok, width: 1.8 });
  const [aqx, aqy] = toAz(qx, qz);
  const [apx, apy] = toAz(px, pz);
  const [aax, aay] = toAz(ax, az);
  ctx.fillStyle = PAL.accent; ctx.fillRect(Math.round(aqx - 3), Math.round(aqy - 3), 6, 6);
  ctx.fillStyle = PAL.info; ctx.fillRect(Math.round(apx - 3), Math.round(apy - 3), 6, 6);
  ctx.strokeStyle = PAL.ok; ctx.strokeRect(Math.round(aax - 4) + 0.5, Math.round(aay - 4) + 0.5, 8, 8);
  ctx.font = FONT_MONO_SM;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("AZIMUTH (v_x, v_z)", spBox.x + 6, spBox.y + 5);
  ctx.restore();

  // Residual mini-scope
  const resY = sBody.y + topH + 2;
  const resH = Math.max(66, Math.floor((sBody.h - topH) * 0.44));
  const rc = { x: sBody.x + 34, y: resY + 6, w: Math.max(50, sBody.w - 44), h: resH - 18 };
  drawPrecisionGraticule(ctx, rc.x, rc.y, rc.w, rc.h, 5, 3);
  ctx.strokeStyle = PAL.hairline;
  ctx.strokeRect(Math.round(rc.x) + 0.5, Math.round(rc.y) + 0.5, Math.round(rc.w), Math.round(rc.h));
  const resPts = resVals.map((rv, i) => {
    const lv = clamp((Math.log10(rv) + 6) / 6.5, 0, 1);
    return [rc.x + (i / 15) * rc.w, rc.y + rc.h * (1 - lv)];
  });
  drawPhosphorTrace(ctx, resPts, { color: PAL.ok, width: 1.6, fillBottomY: rc.y + rc.h });
  ctx.font = FONT_MONO_SM;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("1e0", rc.x - 4, rc.y + 4);
  ctx.fillText("1e-6", rc.x - 4, rc.y + rc.h - 2);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("ADMM RESIDUAL", rc.x + 4, rc.y + 3);

  const kvY = resY + resH + 4;
  drawKvRows(sBody.x, kvY, sBody.w, sBody.y + sBody.h - kvY - 4, [
    ["MOREAU ORTH", fmtSci(wasm.get_cone_orth()), PAL.ok],
    ["DECOMP ERR", fmtSci(wasm.get_cone_decomp_err()), PAL.ok],
    ["DIST ||q-Π_K||", wasm.get_cone_dist().toFixed(4), PAL.accent],
    ["ADMM ITERS", String(wasm.get_cone_iters()), PAL.info],
    ["CONIC OBJ", wasm.get_cone_obj().toFixed(4), PAL.ink],
  ]);

  return { body, snapCandidates };
}

// =========================================================================
// STAGE 2: CUTTING POLYTOPE (INTEGER LATTICE + LP RELAXATION + GOMORY CUTS)
// =========================================================================
function renderStage2(mainRect, sideRect, camState) {
  drawGlassWell(ctx, mainRect.x, mainRect.y, mainRect.w, mainRect.h, 0, PAL, null);
  const mv = ptrs.mipVerts;
  const mp = ptrs.mipPlanes;
  const lpX = memF32[mv], lpY = memF32[mv + 1], lpZ = memF32[mv + 2];
  const ipX = memF32[mv + 4], ipY = memF32[mv + 5], ipZ = memF32[mv + 6];
  const objCx = memF32[mv + 12], objCy = memF32[mv + 13];
  const nCuts = Math.round(memF32[mp + 29]);
  const zSlice = Math.round(ipZ);

  const body = drawPanelHeader(mainRect, STAGE_META[2].title, `SLICE x2=${zSlice >= 0 ? "+" + zSlice : zSlice} · CUTS=${nCuts}`);
  const tf = makeWorldTransform(body, 1.52, camState);
  const snapCandidates = [];

  ctx.save();
  ctx.beginPath();
  ctx.rect(body.x, body.y, body.w, body.h);
  ctx.clip();

  drawPrecisionGraticule(ctx, body.x, body.y, body.w, body.h, 10, 8);
  drawAxesTicks(body, tf, 1, "x0", "x1");

  // Compute exact 2D LP relaxation polygon on slice x2 = zSlice
  let lpPoly = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < 4; i++) {
    const o = mp + i * 4;
    lpPoly = clipPolyHalfPlane(lpPoly, memF32[o], memF32[o + 1], memF32[o + 3] - memF32[o + 2] * zSlice);
  }

  // Compute post-Gomory-cut feasible polygon
  let cutPoly = lpPoly.slice();
  for (let i = 0; i < Math.min(3, nCuts); i++) {
    const o = mp + (4 + i) * 4;
    cutPoly = clipPolyHalfPlane(cutPoly, memF32[o], memF32[o + 1], memF32[o + 3] - memF32[o + 2] * zSlice);
  }

  // Draw LP relaxation polygon
  if (lpPoly.length >= 3) {
    const sLp = lpPoly.map(([x, y]) => tf.toScreen(x, y));
    ctx.fillStyle = "rgba(156, 203, 219, 0.08)";
    ctx.beginPath();
    ctx.moveTo(sLp[0][0], sLp[0][1]);
    for (let i = 1; i < sLp.length; i++) ctx.lineTo(sLp[i][0], sLp[i][1]);
    ctx.closePath();
    ctx.fill();
    // Hatch shaved LP region
    drawHatchPolygon(sLp, "rgba(255, 113, 61, 0.22)", 9);
    ctx.strokeStyle = PAL.info;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Draw surviving post-cut polytope (clean solid dark fill covering hatch inside valid region)
  if (cutPoly.length >= 3) {
    const sCut = cutPoly.map(([x, y]) => tf.toScreen(x, y));
    ctx.fillStyle = PAL.panel;
    ctx.beginPath();
    ctx.moveTo(sCut[0][0], sCut[0][1]);
    for (let i = 1; i < sCut.length; i++) ctx.lineTo(sCut[i][0], sCut[i][1]);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PAL.ok;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Bounding box [-1, 1]^2
  const [b0x, b0y] = tf.toScreen(-1, 1);
  const [b1x, b1y] = tf.toScreen(1, -1);
  ctx.strokeStyle = PAL.hairline;
  ctx.setLineDash([3, 3]);
  ctx.strokeRect(Math.round(b0x) + 0.5, Math.round(b0y) + 0.5, Math.round(b1x - b0x), Math.round(b1y - b0y));
  ctx.setLineDash([]);

  // Gomory cut hyperplanes in signal #ff713d
  for (let i = 0; i < Math.min(3, nCuts); i++) {
    const o = mp + (4 + i) * 4;
    const gx = memF32[o], gy = memF32[o + 1], gz = memF32[o + 2], gd = memF32[o + 3];
    const rhs = gd - gz * zSlice;
    const norm = Math.hypot(gx, gy);
    if (norm < 1e-4) continue;
    const ux = gx / norm, uy = gy / norm;
    const px = (rhs / norm) * ux, py = (rhs / norm) * uy;
    const tx = -uy, ty = ux;
    const [xA, yA] = tf.toScreen(px - tx * 3.5, py - ty * 3.5);
    const [xB, yB] = tf.toScreen(px + tx * 3.5, py + ty * 3.5);
    ctx.strokeStyle = PAL.accent;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(xA, yA);
    ctx.lineTo(xB, yB);
    ctx.stroke();
    const [lx, ly] = tf.toScreen(clamp(px + tx * 0.55, -1.2, 1.2), clamp(py + ty * 0.55, -1.2, 1.2));
    drawTag(lx + 6, ly - 10, `GOMORY CUT ${i + 1}`, PAL.accent, PAL.accent);
  }

  // Objective direction vector c
  const cNorm = Math.hypot(objCx, objCy) || 1;
  const [c0x, c0y] = tf.toScreen(-1.25, -1.25);
  const [c1x, c1y] = tf.toScreen(-1.25 + (objCx / cNorm) * 0.35, -1.25 + (objCy / cNorm) * 0.35);
  drawArrow(c0x, c0y, c1x, c1y, PAL.warn, 1.6, 7);
  drawTag(c1x + 6, c1y, "max c·x", PAL.warn, PAL.hairline);

  // Integer lattice points on active slice x2 = zSlice
  for (let i = 0; i < 27; i++) {
    const o = ptrs.mipLattice + i * 4;
    const lx = memF32[o], ly = memF32[o + 1], lz = memF32[o + 2], st = memF32[o + 3];
    if (Math.round(lz) !== zSlice) continue;
    const [sx, sy] = tf.toScreen(lx, ly);
    if (st > 2.5) {
      ctx.fillStyle = PAL.ok;
      ctx.fillRect(Math.round(sx - 5), Math.round(sy - 5), 10, 10);
      ctx.strokeStyle = PAL.accent;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(Math.round(sx - 8) + 0.5, Math.round(sy - 8) + 0.5, 16, 16);
      drawTag(sx + 12, sy + 10, `IP* (${lx}, ${ly}, ${lz})`, PAL.ok, PAL.ok);
    } else if (st > 0.5) {
      ctx.fillStyle = PAL.info;
      ctx.fillRect(Math.round(sx - 4), Math.round(sy - 4), 8, 8);
    } else {
      ctx.strokeStyle = PAL.rim;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(sx - 3) + 0.5, Math.round(sy - 3) + 0.5, 6, 6);
    }
    snapCandidates.push({
      x: sx,
      y: sy,
      label: `LATTICE (${lx},${ly},${lz}) ${st > 2.5 ? "IP*" : st > 0.5 ? "FEAS" : "CUT"}`,
    });
  }

  // Fractional LP optimum marker & integrality-gap tether to IP optimum
  const [lpSx, lpSy] = tf.toScreen(lpX, lpY);
  const [ipSx, ipSy] = tf.toScreen(ipX, ipY);
  ctx.save();
  ctx.strokeStyle = PAL.warn;
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(lpSx, lpSy);
  ctx.lineTo(ipSx, ipSy);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(lpSx, lpSy);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = PAL.warn;
  ctx.fillRect(-5, -5, 10, 10);
  ctx.strokeStyle = PAL.bg;
  ctx.strokeRect(-5, -5, 10, 10);
  ctx.restore();
  drawTag(lpSx + 10, lpSy - 10, `LP* (${lpX.toFixed(2)}, ${lpY.toFixed(2)})`, PAL.warn, PAL.warn);
  snapCandidates.push({ x: lpSx, y: lpSy, label: `LP RELAX (${lpX.toFixed(2)}, ${lpY.toFixed(2)}, ${lpZ.toFixed(2)})` });

  ctx.restore();

  // Side inset: 3-Layer Z-Slice Miniatures + Objective Bounds & Telemetry
  drawGlassWell(ctx, sideRect.x, sideRect.y, sideRect.w, sideRect.h, 0, PAL, null);
  const sBody = drawPanelHeader(sideRect, STAGE_META[2].sideTitle, `NODES=${wasm.get_mip_nodes()}`, PAL.warn);

  const layerH = Math.max(92, Math.floor(sBody.h * 0.34));
  const colW = Math.floor((sBody.w - 28) / 3);
  for (let li = 0; li < 3; li++) {
    const zVal = li - 1;
    const lx = sBody.x + 8 + li * (colW + 6);
    const ly = sBody.y + 8;
    const lh = layerH - 14;
    const isCurrent = zVal === zSlice;
    ctx.fillStyle = PAL.bg;
    ctx.fillRect(lx, ly, colW, lh);
    ctx.strokeStyle = isCurrent ? PAL.accent : PAL.hairline;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(lx) + 0.5, Math.round(ly) + 0.5, colW - 1, lh - 1);

    ctx.font = FONT_MONO_SM;
    ctx.fillStyle = isCurrent ? PAL.accent : PAL.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(`x2=${zVal >= 0 ? "+" + zVal : zVal}`, lx + colW * 0.5, ly + 4);

    const gridTop = ly + 18;
    const cell = Math.min((colW - 16) / 3, (lh - 24) / 3);
    const gx0 = lx + (colW - cell * 3) * 0.5;
    const gy0 = gridTop + (lh - 22 - cell * 3) * 0.5;
    for (let i = 0; i < 27; i++) {
      const o = ptrs.mipLattice + i * 4;
      if (Math.round(memF32[o + 2]) !== zVal) continue;
      const ix = Math.round(memF32[o]) + 1;
      const iy = 1 - Math.round(memF32[o + 1]);
      const st = memF32[o + 3];
      const cx = gx0 + (ix + 0.5) * cell;
      const cy = gy0 + (iy + 0.5) * cell;
      ctx.fillStyle = st > 2.5 ? PAL.accent : st > 0.5 ? PAL.info : PAL.raised;
      ctx.fillRect(Math.round(cx - 4), Math.round(cy - 4), 8, 8);
    }
  }

  // LP vs IP Objective Comparison Bars
  const barY = sBody.y + layerH + 6;
  const barH = 62;
  const lpObj = wasm.get_mip_lp_obj();
  const ipObj = wasm.get_mip_incumbent();
  const maxObj = Math.max(10, lpObj * 1.15, ipObj * 1.15);
  const bx = sBody.x + 10, bw = sBody.w - 20;

  const drawBar = (yOff, label, val, color) => {
    ctx.font = FONT_MONO_SM;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(label, bx, yOff);
    ctx.fillStyle = color;
    ctx.textAlign = "right";
    ctx.fillText(val.toFixed(2), bx + bw, yOff);
    ctx.fillStyle = PAL.raised;
    ctx.fillRect(bx, yOff + 13, bw, 8);
    ctx.fillStyle = color;
    ctx.fillRect(bx, yOff + 13, Math.max(2, bw * clamp(val / maxObj, 0, 1)), 8);
  };
  drawBar(barY, "LP RELAXATION BOUND", lpObj, PAL.warn);
  drawBar(barY + 30, "IP EXACT INCUMBENT", ipObj, PAL.ok);

  const kvY = barY + barH + 8;
  drawKvRows(sBody.x, kvY, sBody.w, sBody.y + sBody.h - kvY - 4, [
    ["IP INCUMBENT", ipObj.toFixed(3), PAL.ok],
    ["LP BOUND", lpObj.toFixed(3), PAL.warn],
    ["INT GAP", `${(wasm.get_mip_gap() * 100).toFixed(1)}%`, PAL.accent],
    ["GOMORY CUTS", String(wasm.get_mip_cuts()), PAL.accent],
    ["B&B NODES", String(wasm.get_mip_nodes()), PAL.info],
    ["HEAP ALLOCS", String(wasm.get_u32(10)), PAL.ok],
  ]);

  return { body, snapCandidates };
}

// =========================================================================
// STAGE 3: POTENTIAL FLOW (TRANSSHIPMENT GRAPH + 6x6 HUNGARIAN MATRIX)
// =========================================================================
const NODE_NAMES = ["S", "N1", "N2", "N3", "N4", "N5", "N6", "T"];
const NODE_POS_2D = [
  [0.10, 0.50], // 0: Source S
  [0.37, 0.20], // 1: Hub A1
  [0.37, 0.50], // 2: Hub A2
  [0.37, 0.80], // 3: Hub A3
  [0.63, 0.20], // 4: Hub B1
  [0.63, 0.50], // 5: Hub B2
  [0.63, 0.80], // 6: Hub B3
  [0.90, 0.50], // 7: Sink T
];

function renderStage3(mainRect, sideRect, camState) {
  drawGlassWell(ctx, mainRect.x, mainRect.y, mainRect.w, mainRect.h, 0, PAL, null);
  const body = drawPanelHeader(mainRect, STAGE_META[3].title, `COST=${wasm.get_flow_cost().toFixed(2)} · FLOW=${wasm.get_flow_total().toFixed(1)}`);

  const snapCandidates = [];
  ctx.save();
  ctx.beginPath();
  ctx.rect(body.x, body.y, body.w, body.h);
  ctx.clip();

  drawPrecisionGraticule(ctx, body.x, body.y, body.w, body.h, 8, 6);

  const cx = body.x + body.w * 0.5;
  const cy = body.y + body.h * 0.5;
  const gw = body.w * 0.90 * camState.zoom;
  const gh = body.h * 0.84 * camState.zoom;
  const gx = cx - gw * 0.5 + camState.x * camState.zoom;
  const gy = cy - gh * 0.5 + camState.y * camState.zoom;

  const nodePts = NODE_POS_2D.map(([nx, ny]) => [gx + nx * gw, gy + ny * gh]);
  const nw = Math.max(46, Math.min(62, body.w * 0.08));
  const nh = 34;

  // Draw 14 directed edges sorted so idle draw first, saturated last
  const edges = [];
  for (let e = 0; e < 14; e++) {
    const o = ptrs.flowEdges + e * 4;
    edges.push({
      idx: e,
      u: Math.round(memF32[o]),
      v: Math.round(memF32[o + 1]),
      sat: clamp(memF32[o + 2], 0, 1),
      cost: memF32[o + 3],
    });
  }
  edges.sort((a, b) => a.sat - b.sat);

  for (const ed of edges) {
    const a = nodePts[ed.u];
    const b = nodePts[ed.v];
    if (!a || !b) continue;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const padA = Math.abs(ux) > Math.abs(uy) ? nw * 0.52 : nh * 0.56;
    const padB = Math.abs(ux) > Math.abs(uy) ? nw * 0.56 : nh * 0.60;
    const x0 = a[0] + ux * padA, y0 = a[1] + uy * padA;
    const x1 = b[0] - ux * padB, y1 = b[1] - uy * padB;

    const isSat = ed.sat >= 0.75;
    const isFlow = ed.sat > 0.04;
    const col = isSat ? PAL.accent : isFlow ? PAL.info : PAL.hairline;
    const lw = isSat ? 2.4 : isFlow ? 1.8 : 1.0;

    drawArrow(x0, y0, x1, y1, col, lw, isFlow ? 7 : 5);

    // Moving square flow markers along active conduits
    if (isFlow) {
      const speed = state.reducedMotion ? 0 : (0.35 + 0.55 * ed.sat);
      const t1 = (state.time * speed + ed.idx * 0.17) % 1;
      const t2 = (t1 + 0.5) % 1;
      ctx.fillStyle = isSat ? PAL.ink : PAL.info;
      for (const tt of [t1, t2]) {
        const px = x0 + (x1 - x0) * tt;
        const py = y0 + (y1 - y0) * tt;
        ctx.fillRect(Math.round(px - 2.5), Math.round(py - 2.5), 5, 5);
      }
      // Midpoint saturation/cost tag
      const mx = x0 + (x1 - x0) * 0.48;
      const my = y0 + (y1 - y0) * 0.48;
      drawTag(mx, my - 9, `${Math.round(ed.sat * 100)}% · c${ed.cost.toFixed(1)}`, col, PAL.hairline, "center");
    }
  }

  // Draw 8 transshipment nodes with dual potential pi_i badges
  for (let i = 0; i < 8; i++) {
    const o = ptrs.flowNodes + i * 4;
    const pot = clamp(memF32[o + 3], 0, 1);
    const [nx, ny] = nodePts[i];
    const rx = Math.round(nx - nw * 0.5) + 0.5;
    const ry = Math.round(ny - nh * 0.5) + 0.5;

    ctx.fillStyle = PAL.panel;
    ctx.fillRect(rx, ry, nw, nh);
    const topCol = i === 7 ? PAL.accent : i === 0 ? PAL.ok : pot > 0.5 ? PAL.accent : PAL.info;
    ctx.fillStyle = topCol;
    ctx.fillRect(rx, ry, nw, 2);
    ctx.strokeStyle = i === 0 || i === 7 ? PAL.rim : PAL.hairline;
    ctx.lineWidth = 1;
    ctx.strokeRect(rx, ry, nw, nh);

    ctx.font = FONT_DISP;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(NODE_NAMES[i], nx, ry + 5);

    ctx.font = FONT_MONO_SM;
    ctx.fillStyle = topCol;
    ctx.textBaseline = "bottom";
    ctx.fillText(`π=${pot.toFixed(2)}`, nx, ry + nh - 4);

    snapCandidates.push({
      x: nx,
      y: ny,
      label: `NODE ${NODE_NAMES[i]} · DUAL π=${pot.toFixed(3)}`,
    });
  }

  // Legend in bottom-left of main stage
  const legY = body.y + body.h - 14;
  ctx.font = FONT_MONO_SM;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const legend = [
    [PAL.accent, "SATURATED (>=75%)"],
    [PAL.info, "ACTIVE FLOW"],
    [PAL.hairline, "IDLE"],
  ];
  let lx = body.x + 12;
  for (const [col, txt] of legend) {
    ctx.fillStyle = col;
    ctx.fillRect(lx, legY - 3, 10, 6);
    ctx.fillStyle = PAL.muted;
    ctx.fillText(txt, lx + 14, legY);
    lx += ctx.measureText(txt).width + 28;
  }
  ctx.restore();

  // Side inset: Compact 6x6 Hungarian Assignment Matrix + Flow Telemetry
  drawGlassWell(ctx, sideRect.x, sideRect.y, sideRect.w, sideRect.h, 0, PAL, null);
  const sBody = drawPanelHeader(sideRect, STAGE_META[3].sideTitle, `OPT=${wasm.get_flow_assign_cost().toFixed(2)}`, PAL.accent);

  // Build 6x6 cost matrix anchored on the 4 live WASM Hungarian assignments + 2 live relay pairs
  const assignCol = new Array(6).fill(0);
  const assignCost = new Array(6).fill(1.5);
  for (let r = 0; r < 4; r++) {
    const ao = ptrs.flowAssign + r * 4;
    assignCol[r] = clamp(Math.round(memF32[ao + 1]), 0, 3);
    assignCost[r] = memF32[ao + 2];
  }
  assignCol[4] = 4;
  assignCost[4] = memF32[ptrs.flowEdges + 11 * 4 + 3]; // edge 4->7
  assignCol[5] = 5;
  assignCost[5] = memF32[ptrs.flowEdges + 13 * 4 + 3]; // edge 6->7

  const matH = Math.max(150, Math.floor(sBody.h * 0.62));
  const padL = 26, padT = 22, padR = 10, padB = 10;
  const gridW = Math.max(96, sBody.w - padL - padR);
  const gridH = Math.max(96, matH - padT - padB);
  const cw = gridW / 6;
  const ch = gridH / 6;
  const mx0 = sBody.x + padL;
  const my0 = sBody.y + padT;

  ctx.save();
  ctx.font = FONT_MONO_SM;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let c = 0; c < 6; c++) {
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`J${c + 1}`, mx0 + (c + 0.5) * cw, my0 - 10);
  }
  for (let r = 0; r < 6; r++) {
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "right";
    ctx.fillText(`A${r + 1}`, mx0 - 6, my0 + (r + 0.5) * ch);
    ctx.textAlign = "center";
    for (let c = 0; c < 6; c++) {
      const cx0 = mx0 + c * cw;
      const cy0 = my0 + r * ch;
      const isMatch = assignCol[r] === c;
      const edgeHint = memF32[ptrs.flowEdges + ((r * 6 + c) % 14) * 4 + 3];
      const val = isMatch
        ? assignCost[r]
        : assignCost[r] + 0.45 + ((edgeHint * 0.73 + ((r * 3 + c * 5) % 7) * 0.24) % 1.9);

      ctx.fillStyle = isMatch ? PAL.raised : PAL.bg;
      ctx.fillRect(Math.round(cx0) + 1, Math.round(cy0) + 1, Math.round(cw) - 2, Math.round(ch) - 2);
      ctx.strokeStyle = isMatch ? PAL.accent : PAL.hairline;
      ctx.lineWidth = isMatch ? 1.4 : 1;
      ctx.strokeRect(Math.round(cx0) + 0.5, Math.round(cy0) + 0.5, Math.round(cw) - 1, Math.round(ch) - 1);

      ctx.fillStyle = isMatch ? PAL.ink : PAL.muted;
      ctx.fillText(val.toFixed(1), cx0 + cw * 0.5, cy0 + ch * 0.5 + 0.5);
    }
  }
  ctx.restore();

  const kvY = sBody.y + matH + 4;
  ctx.strokeStyle = PAL.hairline;
  ctx.beginPath();
  ctx.moveTo(sBody.x, Math.round(kvY) + 0.5);
  ctx.lineTo(sBody.x + sBody.w, Math.round(kvY) + 0.5);
  ctx.stroke();

  drawKvRows(sBody.x, kvY + 4, sBody.w, sBody.h - matH - 8, [
    ["FLOW COST", wasm.get_flow_cost().toFixed(2), PAL.accent],
    ["ROUTED FLOW", wasm.get_flow_total().toFixed(1), PAL.info],
    ["HUNGARIAN", wasm.get_flow_assign_cost().toFixed(2), PAL.ok],
    ["DUAL GAP", fmtSci(wasm.get_flow_dual_gap()), PAL.ok],
    ["SIMPLEX ITERS", String(wasm.get_flow_iters()), PAL.ink],
    ["HEAP ALLOCS", String(wasm.get_u32(10)), PAL.ok],
  ]);

  return { body, snapCandidates };
}

// =========================================================================
// MAIN 2D RENDER LOOP & LAYOUT
// =========================================================================
function ensureCanvasSize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(canvas.clientWidth));
  const h = Math.max(1, Math.round(canvas.clientHeight));
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  state.viewW = w;
  state.viewH = h;
  return { w, h };
}

function computeLayout(w, h) {
  const topH = hudTop ? Math.ceil(hudTop.getBoundingClientRect().height) : 46;
  const botH = hudBottom ? Math.ceil(hudBottom.getBoundingClientRect().height) : 38;
  const pad = w < 640 ? 8 : 12;
  const gap = w < 640 ? 8 : 10;
  const availW = Math.max(240, w - pad * 2);
  const availH = Math.max(220, h - topH - botH - pad * 2);
  const y0 = topH + pad;

  if (w >= 820) {
    const sideW = Math.max(260, Math.min(350, Math.round(availW * 0.31)));
    const mainW = availW - sideW - gap;
    return {
      mainRect: { x: pad, y: y0, w: mainW, h: availH },
      sideRect: { x: pad + mainW + gap, y: y0, w: sideW, h: availH },
    };
  }
  const mainH = Math.round(availH * 0.56);
  const sideH = availH - mainH - gap;
  return {
    mainRect: { x: pad, y: y0, w: availW, h: mainH },
    sideRect: { x: pad, y: y0 + mainH + gap, w: availW, h: sideH },
  };
}

function renderFrame(dt) {
  const { w, h } = ensureCanvasSize();
  paintAnodizedSurface(ctx, w, h, PAL);
  if (!wasm || !memF32) return;

  const { mainRect, sideRect } = computeLayout(w, h);
  state.mainRect = mainRect;
  const camState = cam.step(dt);

  let res;
  if (state.stage === 0) res = renderStage0(mainRect, sideRect, camState);
  else if (state.stage === 1) res = renderStage1(mainRect, sideRect, camState);
  else if (state.stage === 2) res = renderStage2(mainRect, sideRect, camState);
  else res = renderStage3(mainRect, sideRect, camState);

  if (res && crosshair.visible) {
    crosshair.update(state.pointerX, state.pointerY, res.snapCandidates, 24, dt);
    crosshair.draw(ctx, res.body, PAL.accent);
  }
}

// =========================================================================
// POINTER, WHEEL, KEYBOARD & CONTROL INTERACTION
// =========================================================================
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add("is-dragging");
  state.dragging = true;
  state.dragSculpt = state.sculptMode || e.shiftKey;
  state.lastX = e.clientX;
  state.lastY = e.clientY;
});

canvas.addEventListener("pointermove", (e) => {
  const rect = canvas.getBoundingClientRect();
  state.pointerX = e.clientX - rect.left;
  state.pointerY = e.clientY - rect.top;
  crosshair.visible = true;
  if (!state.dragging) return;
  const dx = e.clientX - state.lastX;
  const dy = e.clientY - state.lastY;
  state.lastX = e.clientX;
  state.lastY = e.clientY;
  if (state.dragSculpt || e.shiftKey) {
    applySculpt(state.sculptU + dx * 0.0055, state.sculptV - dy * 0.0055);
  } else {
    cam.pan(dx, dy);
  }
});

canvas.addEventListener("pointerup", (e) => {
  state.dragging = false;
  canvas.classList.remove("is-dragging");
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
});

canvas.addEventListener("pointerleave", () => {
  crosshair.visible = false;
});

canvas.addEventListener("dblclick", () => cam.reset());

canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const cx = state.mainRect.x + state.mainRect.w * 0.5;
  const cy = state.mainRect.y + state.mainRect.h * 0.5;
  cam.zoomAt(sx, sy, cx, cy, Math.exp(-e.deltaY * 0.0014));
}, { passive: false });

for (const btn of modeButtons) {
  btn.addEventListener("click", () => setStage(Number(btn.dataset.stage)));
}
btnSculpt.addEventListener("click", () => setSculptMode(!state.sculptMode));
btnAudio.addEventListener("click", () => {
  const on = synth.toggle();
  btnAudio.setAttribute("aria-pressed", String(on));
});
btnPause.addEventListener("click", () => setPaused(!state.paused));
btnReset.addEventListener("click", resetAll);
scrubInput.addEventListener("input", () => {
  applySculpt(parseFloat(scrubInput.value), state.sculptV);
});

window.addEventListener("keydown", (e) => {
  if (e.target && e.target.tagName === "INPUT") return;
  if (e.key === "1") setStage(0);
  else if (e.key === "2") setStage(1);
  else if (e.key === "3") setStage(2);
  else if (e.key === "4") setStage(3);
  else if (e.key === " ") { e.preventDefault(); setPaused(!state.paused); }
  else if (e.key === "r" || e.key === "R") resetAll();
  else if (e.key === "s" || e.key === "S") setSculptMode(!state.sculptMode);
  else if (e.key === "m" || e.key === "M") {
    const on = synth.toggle();
    btnAudio.setAttribute("aria-pressed", String(on));
  }
});

// =========================================================================
// BOOTSTRAP WASM & ANIMATION LOOP
// =========================================================================
async function boot() {
  const resp = await fetch("./manifold_opt.wasm");
  if (!resp.ok) throw new Error(`Failed to fetch manifold_opt.wasm (${resp.status})`);
  const bytes = await resp.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  wasm = instance.exports;
  wasm.init(9104);
  memF32 = new Float32Array(wasm.memory.buffer);
  ptrs = {
    ipmPath: wasm.get_buf_ptr(0) >> 2,
    ipmWall: wasm.get_buf_ptr(1) >> 2,
    coneGeom: wasm.get_buf_ptr(2) >> 2,
    coneTraj: wasm.get_buf_ptr(3) >> 2,
    mipVerts: wasm.get_buf_ptr(4) >> 2,
    mipPlanes: wasm.get_buf_ptr(5) >> 2,
    mipLattice: wasm.get_buf_ptr(6) >> 2,
    flowNodes: wasm.get_buf_ptr(7) >> 2,
    flowEdges: wasm.get_buf_ptr(8) >> 2,
    flowAssign: wasm.get_buf_ptr(9) >> 2,
  };

  const params = new URLSearchParams(window.location.search);
  const initMode = Number.parseInt(params.get("mode") ?? "0", 10);
  const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  state.reducedMotion = params.get("reduced") === "1" || prefersReduced;
  document.documentElement.dataset.reducedMotion = String(state.reducedMotion);

  setStage(Number.isFinite(initMode) ? initMode : 0);
  if (state.reducedMotion) setPaused(true);

  window.__manifoldOpt = {
    setStage,
    applySculpt,
    setSculptMode,
    getRendererKind: () => "canvas2d",
    wasm,
  };
  window.__bloodmagic = {
    snapshot: () => ({
      stage: state.stage,
      renderer: "canvas2d",
      hash: wasm.get_hash(),
      readout: readoutEl.textContent,
    }),
  };

  let prev = performance.now();
  function frame(now) {
    const dt = clamp((now - prev) * 0.001, 0.004, 0.05);
    prev = now;
    if (!state.paused) {
      state.time += dt;
      wasm.step(dt);
      updateReadout();
    }
    renderFrame(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  readoutEl.textContent = `LOAD ERROR: ${err.message}`;
  console.error(err);
});
