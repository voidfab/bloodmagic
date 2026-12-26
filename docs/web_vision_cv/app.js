// SPDX-License-Identifier: MIT
// Computer Vision, Morphology, RANSAC & HDR Darkroom Workbench — Zero-Import Blood WASM #85
// Pure 2D/2.5D DaVinci/Leica/Hasselblad precision optical console on ../shared/{tactile_2d, motion_fx, lumen_hud, tactile_audio}.

import {
  SURFACE_PALETTES,
  paintAnodizedSurface,
  drawGlassWell,
  drawPrecisionGraticule,
  drawPhosphorTrace,
  drawRotaryKnob,
  MagneticCrosshair2D,
} from "../shared/tactile_2d.js";
import {
  SPRING_PRESETS,
  SpringValue,
  KineticCounter,
  bindCursorSheen,
  StageTransition,
} from "../shared/motion_fx.js";
import { TactileAudioEngine } from "../shared/tactile_audio.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const stage = $("stage");
const ctx = stage && stage.getContext ? stage.getContext("2d") : null;
const PAL = SURFACE_PALETTES.anodizedObsidian;

const IMG_W = 48;
const IMG_H = 32;
const OFF = {
  SNAP: 256,
  FB_L: 1280,
  FB_R: 7424,
  KPS: 50432,
  BLOBS: 51456,
  MATCH: 52032,
  HOMOG: 52992,
  PHASE: 53120,
  HDR: 54144,
};

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12,
  SCENE_PRESET: 16, CANNY_LOW: 17, CANNY_HIGH: 18, CORNER_MODE: 19,
  MORPH_OP: 20, OUTLIER_PCT: 21, WARP_TILT: 22, TONEMAP_OP: 23, EXPOSURE_EV: 24, CLAHE_CLIP: 25,
  EDGE_STRONG: 32, EDGE_WEAK_PROM: 33, EDGE_TOTAL: 34, KP_HARRIS: 35, KP_SHITOMASI: 36, KP_FAST9: 37, KP_STORED: 38, EDGE_MEAN_GRAD: 39,
  OTSU_THRESH: 40, OTSU_VAR: 41, MORPH_FG: 42, CCL_BLOBS: 43, CCL_LARGEST: 44, EDT_MAX: 45, EDT_MEAN: 46, BLOBS_STORED: 47,
  RANSAC_TOTAL: 48, RANSAC_INLIERS: 49, RANSAC_OUTLIERS: 50, RANSAC_REPROJ: 51, PHASE_DX: 52, PHASE_DY: 53, PHASE_ERR: 54, PHASE_PEAK: 55,
  HDR_CIEDE_MEAN: 56, HDR_CIEDE_MAX: 57, HDR_BILAT_SHARP: 58, HDR_GAUSS_SHARP: 59, HDR_EDGE_RATIO: 60, HDR_DR_STOPS: 61, HDR_MEAN_LUMA: 62, HDR_CLIP_PCT: 63,
};

const MODES = ["edges_corners", "morph_edt", "ransac_warp", "color_hdr"];
const STAGE_GLOWS = [
  "rgba(255,138,61,0.46)",
  "rgba(155, 216, 178,0.44)",
  "rgba(156, 203, 219,0.46)",
  "rgba(255,190,85,0.48)",
];
const SCENE_NAMES = ["CHECKER", "RINGS", "ROT-BOX", "FACADE"];
const MORPH_SCENES = ["CELLS", "PCB", "GEAR", "TRI-BLOB"];
const CORNER_MODES = ["ALL", "HARRIS", "SHI-TOM", "FAST-9"];
const MORPH_OPS = ["ERODE", "DILATE", "OPEN", "CLOSE", "GRAD"];
const TM_OPS = ["Reinhard", "ReinhardExt", "ACES", "AgX", "Uncharted2"];
const TM_SHORT = ["REIN", "REIN-X", "ACES", "AgX", "UNCH2"];
const TM_COLS = ["#9ccbdb", "#c5cbcb", "#ff6b2b", "#9bd8b2", "#f6cb73"];
const SWATCH_NAMES = ["RED", "GRN", "BLU", "YEL", "CYN", "MAG", "SKN", "WHT"];
const BLOB_PAL = ["#ff6b2b", "#9bd8b2", "#9ccbdb", "#f6cb73", "#c5cbcb", "#9ccbdb"];

const MONO_XS = '500 9.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';
const MONO_SM = '500 10.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';
const MONO_MD = '600 11.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';

let wasm = null;
let memory = null;
let basePtr = 0;
let snapPtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let W = 1280;
let H = 800;
let dpr = 1;
let lastTs = 0;
let reducedMotion = false;
let currentMode = 0;
let loupeZoom = 4.5;
let showIsoRings = true;

// Offscreen scratch canvases for crisp pixel blitting and optical magnification
const offL = typeof document !== "undefined" ? document.createElement("canvas") : null;
const offR = typeof document !== "undefined" ? document.createElement("canvas") : null;
if (offL && offR) {
  offL.width = IMG_W; offL.height = IMG_H;
  offR.width = IMG_W; offR.height = IMG_H;
}
const offLCtx = offL ? offL.getContext("2d") : null;
const offRCtx = offR ? offR.getContext("2d") : null;
const edtGrid = new Float32Array(IMG_W * IMG_H);

const audio = new TactileAudioEngine();
const sheen = typeof window !== "undefined" ? bindCursorSheen() : { step: () => ({ x: 0.5, y: 0.32 }) };
const transition = new StageTransition();
const crosshair = new MagneticCrosshair2D();
let lightPos = { x: 0.5, y: 0.32 };

const loupeX = new SpringValue(0, SPRING_PRESETS.magnetic);
const loupeY = new SpringValue(0, SPRING_PRESETS.magnetic);
let loupeInit = false;

const knobSprings = new Map();
function getKnobSpring(key, initVal) {
  let s = knobSprings.get(key);
  if (!s) {
    s = new SpringValue(initVal, SPRING_PRESETS.tactile);
    knobSprings.set(key, s);
  }
  return s;
}

const counters = [
  new KineticCounter($("m0-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m1-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m2-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m3-v"), { preset: SPRING_PRESETS.snappy }),
];
let lastCounterMode = -1;

// Interactive regions computed per frame
let layout = { scope: { x: 20, y: 74, w: 1240, h: 520 }, deck: { x: 20, y: 608, w: 1240, h: 126 } };
let hitKnobs = [];
let hitSwitches = [];
let snapCandidates = [];
let scopeReadoutFn = null;
let loupePlates = [];
let hdrCurveRect = null;

const ptr = {
  x: -999, y: -999, inside: false,
  hoverKnob: null, hoverSwitch: null, hoverCurve: false, hoverLoupe: false,
  dragKnob: null, dragCurve: false, dragStartY: 0, dragStartX: 0, dragStartVal: 0,
  lastClickId: null, lastClickMs: 0, lastTickStep: -999,
};

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function hex32(v) { return "0x" + (v >>> 0).toString(16).padStart(8, "0"); }
function hexAlpha(hex, a) {
  if (!hex || !hex.startsWith("#") || hex.length !== 7) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
}
function roundRect(x, y, w, h, r) {
  r = 0;
  const cr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + cr, y);
  ctx.arcTo(x + w, y, x + w, y + h, cr);
  ctx.arcTo(x + w, y + h, x, y + h, cr);
  ctx.arcTo(x, y + h, x, y, cr);
  ctx.arcTo(x, y, x + w, y, cr);
  ctx.closePath();
}
function gU32() { return new Uint32Array(memory.buffer, basePtr, 64); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 64); }
function setText(id, text) { const el = $(id); if (el) el.textContent = text; }

function readSnapJson() {
  if (!wasm || !memory) return {};
  const len = gU32()[G.SNAP_LEN];
  if (!len) return {};
  try {
    return JSON.parse(new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, snapPtr, len)));
  } catch {
    return {};
  }
}

function buildState() {
  if (!wasm || !memory) {
    return {
      ready: false,
      studio: 85,
      wave: "EE",
      mode: currentMode,
      modeName: MODES[currentMode] || "edges_corners",
      frame: 0,
      running: false,
      hash: "0x00000000",
      reducedMotion,
    };
  }
  const snap = readSnapJson();
  const u = gU32();
  const f = gF32();
  const mode = u[G.MODE];
  return {
    ...snap,
    ready: true,
    mode,
    modeName: MODES[mode] || "edges_corners",
    frame: u[G.FRAME],
    running: u[G.RUN] !== 0,
    hash: hex32(wasm.get_hash()),
    reducedMotion,
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    telemetry: {
      edge_total: u[G.EDGE_TOTAL],
      otsu_thresh: u[G.OTSU_THRESH],
      blob_count: u[G.CCL_BLOBS],
      max_edt: Number(f[G.EDT_MAX].toFixed(3)),
      ransac_inliers: u[G.RANSAC_INLIERS],
      phase_err: Number(f[G.PHASE_ERR].toFixed(4)),
      ciede2000_mean: Number(f[G.HDR_CIEDE_MEAN].toFixed(3)),
      bilateral_edge_ratio: Number(f[G.HDR_EDGE_RATIO].toFixed(3)),
      slab_kib: u[G.SLAB_KIB],
    },
  };
}

// ---- Mode & DOM Synchronization ----
function syncModeButtons(mode) {
  if (typeof document === "undefined") return;
  for (let i = 0; i < 4; i++) {
    const btn = $(`mode-${i}`);
    if (!btn) continue;
    const active = i === mode;
    btn.classList.toggle("is-active", active);
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-current", active ? "true" : "false");
    btn.setAttribute("aria-selected", active ? "true" : "false");
    btn.tabIndex = active ? 0 : -1;
  }
}

function syncDom(instantCounters = false) {
  syncModeButtons(wasm ? gU32()[G.MODE] : currentMode);
  if (!wasm || !memory || typeof document === "undefined") return;
  const u = gU32();
  const f = gF32();
  const mode = u[G.MODE];
  currentMode = mode;
  const running = u[G.RUN] !== 0;

  const runBtn = $("btn-run");
  if (runBtn) {
    runBtn.textContent = running ? "Pause" : "Play";
    runBtn.classList.toggle("is-on", running);
  }
  const soundBtn = $("btn-sound");
  if (soundBtn) soundBtn.classList.toggle("is-on", audio.enabled);

  const instant = instantCounters || lastCounterMode !== mode || reducedMotion;
  lastCounterMode = mode;

  if (mode === 0) {
    setText("m0-k", "EDGES");
    setText("m1-k", "CORNERS");
    setText("m2-k", "MEAN GRAD");
    setText("m3-k", "LOUPE");
    counters[0].format = (v) => `${Math.round(v)} px`;
    counters[1].format = (v) => `${Math.round(v)} pts`;
    counters[2].format = (v) => v.toFixed(3);
    counters[3].format = (v) => `${v.toFixed(1)}×`;
    counters[0].set(u[G.EDGE_TOTAL], instant);
    counters[1].set(u[G.KP_HARRIS] + u[G.KP_SHITOMASI] + u[G.KP_FAST9], instant);
    counters[2].set(f[G.EDGE_MEAN_GRAD], instant);
    counters[3].set(loupeZoom, instant);
  } else if (mode === 1) {
    setText("m0-k", "EDT PEAK");
    setText("m1-k", "CCL BLOBS");
    setText("m2-k", "OTSU T");
    setText("m3-k", "FG AREA");
    counters[0].format = (v) => `${v.toFixed(2)} px`;
    counters[1].format = (v) => `${Math.round(v)} objs`;
    counters[2].format = (v) => `${Math.round(v)}/255`;
    counters[3].format = (v) => `${Math.round(v)} px`;
    counters[0].set(f[G.EDT_MAX], instant);
    counters[1].set(u[G.CCL_BLOBS], instant);
    counters[2].set(u[G.OTSU_THRESH], instant);
    counters[3].set(u[G.MORPH_FG], instant);
  } else if (mode === 2) {
    setText("m0-k", "INLIERS");
    setText("m1-k", "REPROJ ERR");
    setText("m2-k", "PHASE ERR");
    setText("m3-k", "PEAK");
    counters[0].format = (v) => `${Math.round(v)}/${u[G.RANSAC_TOTAL]}`;
    counters[1].format = (v) => `${v.toFixed(3)} px`;
    counters[2].format = (v) => `${v.toFixed(3)} px`;
    counters[3].format = (v) => v.toFixed(3);
    counters[0].set(u[G.RANSAC_INLIERS], instant);
    counters[1].set(f[G.RANSAC_REPROJ], instant);
    counters[2].set(f[G.PHASE_ERR], instant);
    counters[3].set(f[G.PHASE_PEAK], instant);
  } else {
    setText("m0-k", "ΔE00 MEAN");
    setText("m1-k", "EDGE GAIN");
    setText("m2-k", "DYN RANGE");
    setText("m3-k", "EXPOSURE");
    counters[0].format = (v) => `${v.toFixed(2)} ΔE`;
    counters[1].format = (v) => `${v.toFixed(2)}×`;
    counters[2].format = (v) => `${v.toFixed(1)} EV`;
    counters[3].format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} EV`;
    counters[0].set(f[G.HDR_CIEDE_MEAN], instant);
    counters[1].set(f[G.HDR_EDGE_RATIO], instant);
    counters[2].set(f[G.HDR_DR_STOPS], instant);
    counters[3].set(f[G.EXPOSURE_EV], instant);
  }

  setText("m4-v", `${importCount} IMP · ${(wasmBytes / 1024).toFixed(0)}KB`);
}

function setMode(m) {
  const idx = clamp(Math.round(Number(m) || 0), 0, 3);
  const prev = currentMode;
  currentMode = idx;
  if (wasm) wasm.set_mode(idx);
  if (idx !== prev) {
    transition.trigger(reducedMotion);
    audio.modeSwell(idx);
  }
  syncDom(false);
  render(0.016);
  return idx;
}

function setMotion(reduced) {
  reducedMotion = Boolean(reduced);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
  }
  if (reducedMotion && wasm) wasm.set_run(0);
  syncDom(true);
  return reducedMotion;
}

function dispatch(action, payload) {
  if (!wasm) return buildState();
  const u = gU32();
  if (action === "mode") { setMode(payload); return buildState(); }
  if (action === "toggle_run") wasm.set_run(u[G.RUN] ? 0 : 1);
  else if (action === "run") wasm.set_run(payload ? 1 : 0);
  else if (action === "step") { wasm.step_once(Number(payload) || 0.04); wasm.set_run(0); }
  else if (action === "reset") {
    const keepMode = u[G.MODE];
    wasm.init_studio(8500);
    wasm.set_mode(keepMode);
    if (reducedMotion) wasm.set_run(0);
    loupeZoom = 4.5;
    showIsoRings = true;
    audio.chime(0.85, 0);
  }
  syncDom(false);
  render(0.016);
  return buildState();
}

function mcpCall(req) {
  const id = req && req.id !== undefined ? req.id : 1;
  const method = req && req.method ? req.method : "";
  if (!wasm) return { jsonrpc: "2.0", id, error: { code: -32000, message: "WASM not loaded" } };
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_vision_cv", version: "2.0.0" }, capabilities: { tools: {} } } };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return {
      jsonrpc: "2.0", id,
      result: {
        tools: [
          { name: "get_state", description: "Return deterministic Studio #85 Computer Vision & HDR snapshot." },
          { name: "set_mode", description: "Set mode (0=Edges+Loupe, 1=Morph+EDT, 2=Homography, 3=ACES+HDR)." },
          { name: "set_scene_preset", description: "Set synthetic CV test scene preset (0..3)." },
          { name: "set_canny_thresh", description: "Set Canny hysteresis thresholds {low, high}." },
          { name: "set_corner_mode", description: "Set corner detector overlay (0=All, 1=Harris, 2=Shi-Tomasi, 3=FAST-9)." },
          { name: "set_morph_op", description: "Set morphology operator (0=Erode, 1=Dilate, 2=Open, 3=Close, 4=Gradient)." },
          { name: "set_outlier_pct", description: "Set RANSAC outlier contamination ratio (0..45%)." },
          { name: "set_warp_tilt", description: "Set projective warp tilt (0.0..0.60)." },
          { name: "set_tonemap_op", description: "Set HDR tone mapper (0=Reinhard, 1=ReinhardExt, 2=ACES, 3=AgX, 4=Uncharted2)." },
          { name: "set_exposure_ev", description: "Set HDR exposure compensation (-3.0..+3.0 EV)." },
          { name: "set_clahe_clip", description: "Set CLAHE clip limit (1.0..8.0)." },
          { name: "set_param", description: "Set parameter pid (0..10) to val." },
        ],
      },
    };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_mode") setMode(Number(a.mode || 0));
    else if (p.name === "set_scene_preset") wasm.set_param(1, Number(a.preset || 0));
    else if (p.name === "set_canny_thresh") wasm.set_canny_thresh(Number(a.low ?? 0.10), Number(a.high ?? 0.34));
    else if (p.name === "set_corner_mode") wasm.set_param(4, Number(a.corner_mode || 0));
    else if (p.name === "set_morph_op") wasm.set_param(5, Number(a.op || 0));
    else if (p.name === "set_outlier_pct") wasm.set_param(6, Number(a.pct ?? 20));
    else if (p.name === "set_warp_tilt") wasm.set_param(7, Number(a.tilt ?? 0.25));
    else if (p.name === "set_tonemap_op") wasm.set_param(8, Number(a.op || 0));
    else if (p.name === "set_exposure_ev") wasm.set_param(9, Number(a.ev ?? 0));
    else if (p.name === "set_clahe_clip") wasm.set_param(10, Number(a.clip ?? 2.5));
    else if (p.name === "set_param") wasm.set_param(Number(a.pid || 0), Number(a.val || 0));
    else wasm.mcp_exec(6, 0, 0);
    syncDom(false);
    render(0.016);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

// ---- Dynamic Responsive Layout ----
function computeLayout() {
  const topEl = $("hud-top");
  const botEl = $("hud-bottom");
  const topRect = topEl ? topEl.getBoundingClientRect() : { bottom: 60 };
  const botRect = botEl ? botEl.getBoundingClientRect() : { top: H - 52 };
  const padX = W < 540 ? 10 : 22;
  const topY = Math.max(58, Math.ceil(topRect.bottom) + (W < 540 ? 8 : 12));
  const botY = Math.min(H - 46, Math.floor(botRect.top) - (W < 540 ? 8 : 12));
  const availH = Math.max(260, botY - topY);
  const gap = W < 540 ? 8 : 12;
  const deckH = clamp(Math.round(availH * (W < 540 ? 0.24 : 0.20)), W < 540 ? 94 : 116, 140);
  const scopeH = Math.max(165, availH - deckH - gap);
  layout = {
    scope: { x: padX, y: topY, w: W - padX * 2, h: scopeH },
    deck: { x: padX, y: topY + scopeH + gap, w: W - padX * 2, h: deckH },
  };
}

function resize() {
  if (!stage || typeof window === "undefined") return;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = Math.max(320, window.innerWidth);
  H = Math.max(400, window.innerHeight);
  stage.width = Math.round(W * dpr);
  stage.height = Math.round(H * dpr);
  computeLayout();
  render(0.016);
}

// ---- Framebuffer Utilities ----
function updateOffscreen(offBytes, targetCtx) {
  const view = new Uint8ClampedArray(memory.buffer, basePtr + offBytes, IMG_W * IMG_H * 4);
  const img = new ImageData(new Uint8ClampedArray(view), IMG_W, IMG_H);
  targetCtx.putImageData(img, 0, 0);
  return view;
}

function fitAspectRect(bx, by, bw, bh, aspect = IMG_W / IMG_H) {
  let w = bw;
  let h = w / aspect;
  if (h > bh) {
    h = bh;
    w = h * aspect;
  }
  return { x: bx + (bw - w) * 0.5, y: by + (bh - h) * 0.5, w, h };
}

function drawOpticalPlateFrame(r, title, right, accent) {
  drawGlassWell(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, 10, PAL, hexAlpha(accent, 0.32));
  ctx.save();
  // Leica-style corner framing ticks
  const tk = 7;
  ctx.strokeStyle = hexAlpha(accent, 0.55);
  ctx.lineWidth = 1.2;
  for (const [cx, cy, dx, dy] of [
    [r.x + 5, r.y + 5, 1, 1],
    [r.x + r.w - 5, r.y + 5, -1, 1],
    [r.x + 5, r.y + r.h - 5, 1, -1],
    [r.x + r.w - 5, r.y + r.h - 5, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * tk);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * tk, cy);
    ctx.stroke();
  }
  if (title) {
    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(title, r.x + 2, r.y - 5);
  }
  if (right && r.w > 190) {
    ctx.font = MONO_XS;
    ctx.fillStyle = accent;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText(right, r.x + r.w - 2, r.y - 5);
  }
  ctx.restore();
}

// ---- Shared Tactile Hardware Primitives ----
function drawScopeHeader(sc, badgeText, shortTitle, badgeColor, subText, rightBadge, rightColor) {
  ctx.save();
  const title = W < 700 ? (shortTitle || badgeText) : badgeText;
  ctx.fillStyle = badgeColor;
  ctx.shadowColor = badgeColor;
  ctx.shadowBlur = 0;
  ctx.fillRect(sc.x + 14, sc.y + 13, 3, 13);
  ctx.shadowBlur = 0;

  ctx.font = W < 540 ? '600 10px ui-monospace, "SF Mono", Menlo, monospace' : MONO_MD;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, sc.x + 24, sc.y + 20);

  if (W >= 880 && subText) {
    const bw = ctx.measureText(title).width;
    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(subText, sc.x + 36 + bw, sc.y + 20);
  }

  if (rightBadge) {
    ctx.font = W < 540 ? '600 8.5px ui-monospace, "SF Mono", Menlo, monospace' : '600 10px ui-monospace, "SF Mono", Menlo, monospace';
    const tw = ctx.measureText(rightBadge).width + (W < 540 ? 12 : 18);
    const rx = sc.x + sc.w - tw - 12;
    const ry = sc.y + 10;
    roundRect(rx, ry, tw, 20, 99);
    ctx.fillStyle = hexAlpha(rightColor, 0.16);
    ctx.fill();
    ctx.strokeStyle = hexAlpha(rightColor, 0.58);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = rightColor;
    ctx.textAlign = "center";
    ctx.fillText(rightBadge, rx + tw * 0.5, ry + 10.5);
  }
  ctx.restore();
}

function drawCornerReticles(sc, accent) {
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1;
  const len = 10;
  for (const [px, py, dx, dy] of [
    [sc.x + 8, sc.y + 8, 1, 1],
    [sc.x + sc.w - 8, sc.y + 8, -1, 1],
    [sc.x + 8, sc.y + sc.h - 8, 1, -1],
    [sc.x + sc.w - 8, sc.y + sc.h - 8, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(px, py + dy * len);
    ctx.lineTo(px, py);
    ctx.lineTo(px + dx * len, py);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHardwarePill(sw) {
  const { x, y, w, h, label, active, color, hovered } = sw;
  ctx.save();
  roundRect(x, y, w, h, 7);
  if (active) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, hexAlpha(color, 0.28));
    g.addColorStop(1, hexAlpha(color, 0.12));
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = hovered ? "rgba(255,255,255,0.075)" : "rgba(255,255,255,0.03)";
  }
  ctx.fill();
  ctx.strokeStyle = active ? hexAlpha(color, 0.72) : hovered ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.10)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const ledX = x + 9;
  const ledY = y + h * 0.5;
  ctx.beginPath();
  ctx.arc(ledX, ledY, 2.4, 0, Math.PI * 2);
  if (active) {
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 0;
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fill();
  }

  ctx.font = W < 540 ? '600 8px ui-monospace, "SF Mono", Menlo, monospace' : '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = active ? "#ffffff" : hovered ? PAL.ink : PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const textLabel = (W < 540 && sw.shortLabel) ? sw.shortLabel : label;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 15, y, Math.max(8, w - 18), h);
  ctx.clip();
  ctx.fillText(textLabel, x + 17, ledY + 0.5);
  ctx.restore();
  ctx.restore();
}

function drawDeckChassis(dk, modeIdx, tag, accent) {
  drawGlassWell(ctx, dk.x, dk.y, dk.w, dk.h, 14, PAL, hexAlpha(accent, 0.38));
  ctx.save();
  const sheenGrad = ctx.createLinearGradient(dk.x, dk.y, dk.x + dk.w, dk.y + dk.h);
  sheenGrad.addColorStop(0, "rgba(255,255,255,0.035)");
  sheenGrad.addColorStop(clamp(lightPos.x, 0.1, 0.9), "rgba(255,255,255,0.06)");
  sheenGrad.addColorStop(1, "rgba(0,0,0,0.18)");
  roundRect(dk.x + 1, dk.y + 1, dk.w - 2, dk.h - 2, 13);
  ctx.fillStyle = sheenGrad;
  ctx.fill();

  for (const [sx, sy] of [
    [dk.x + 11, dk.y + 11],
    [dk.x + dk.w - 11, dk.y + 11],
    [dk.x + 11, dk.y + dk.h - 11],
    [dk.x + dk.w - 11, dk.y + dk.h - 11],
  ]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fill();
  }

  if (W >= 840) {
    ctx.fillStyle = accent;
    ctx.fillRect(dk.x + 22, dk.y + 20, 3, dk.h - 40);
    ctx.font = '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`OPT 0${modeIdx + 1}`, dk.x + 33, dk.y + 22);
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "SF Pro Display", Inter, sans-serif';
    ctx.fillStyle = PAL.ink;
    ctx.fillText(tag, dk.x + 33, dk.y + 38);
    ctx.font = '500 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = "rgba(140,151,171,0.72)";
    ctx.fillText("64 KiB · 0 ALLOC", dk.x + 33, dk.y + 59);
    ctx.fillText("SHIFT = 0.15×", dk.x + 33, dk.y + 74);

    ctx.strokeStyle = PAL.hairline;
    ctx.beginPath();
    ctx.moveTo(dk.x + 150, dk.y + 16);
    ctx.lineTo(dk.x + 150, dk.y + dk.h - 16);
    ctx.stroke();
  }
  ctx.restore();
}

function layoutAndDrawDeck(dk, modeIdx, tag, accent, knobSpecs, switchSpecs, dt) {
  drawDeckChassis(dk, modeIdx, tag, accent);
  hitKnobs = [];
  hitSwitches = [];

  const compact = W < 640;
  const leftStart = W >= 840 ? dk.x + 168 : dk.x + 16;
  const rightEnd = dk.x + dk.w - 16;
  const usableW = Math.max(200, rightEnd - leftStart);

  const nKnobs = knobSpecs.length;
  const hasSwitches = switchSpecs.length > 0;
  const swCols = switchSpecs.length > 4 ? 3 : Math.min(2, switchSpecs.length);
  const swRows = Math.ceil(switchSpecs.length / Math.max(1, swCols));
  const swZoneW = hasSwitches
    ? (compact
        ? Math.min(usableW * (nKnobs <= 2 ? 0.54 : 0.46), 196)
        : Math.min(usableW * 0.39, 340))
    : 0;
  const knobZoneW = usableW - swZoneW - (hasSwitches ? 14 : 0);

  const radius = compact ? clamp(Math.floor(dk.h * 0.17), 13, 17) : clamp(Math.floor(dk.h * 0.21), 19, 25);
  const knobY = dk.y + dk.h * 0.40;

  for (let i = 0; i < nKnobs; i++) {
    const k = knobSpecs[i];
    const kx = leftStart + ((i + 0.5) / Math.max(1, nKnobs)) * knobZoneW;
    const normTarget = clamp((k.value - k.min) / Math.max(1e-6, k.max - k.min), 0, 1);
    const sp = getKnobSpring(`${modeIdx}:${k.id}`, normTarget);
    sp.retarget(normTarget, reducedMotion);
    const norm = sp.step(dt);

    const isDragging = ptr.dragKnob && ptr.dragKnob.id === k.id;
    const isHovered = ptr.hoverKnob && ptr.hoverKnob.id === k.id;

    ctx.save();
    const startA = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const ticks = k.discrete ? (k.max - k.min + 1) : 11;
    for (let t = 0; t < ticks; t++) {
      const u = ticks > 1 ? t / (ticks - 1) : 0.5;
      const a = startA + u * sweep;
      const r1 = radius + 8;
      const r2 = radius + (k.discrete ? 12 : 10.5);
      ctx.strokeStyle = Math.abs(u - norm) < 0.06 ? k.color : "rgba(255,255,255,0.14)";
      ctx.lineWidth = k.discrete ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(kx + Math.cos(a) * r1, knobY + Math.sin(a) * r1);
      ctx.lineTo(kx + Math.cos(a) * r2, knobY + Math.sin(a) * r2);
      ctx.stroke();
    }
    ctx.restore();

    drawRotaryKnob(ctx, {
      x: kx,
      y: knobY,
      radius,
      value: norm,
      label: compact ? (k.shortLabel || k.label) : k.label,
      readout: k.format(k.value),
      bipolar: Boolean(k.bipolar),
      active: isDragging || isHovered,
      color: k.color || accent,
      pal: PAL,
    });

    hitKnobs.push({ ...k, x: kx, y: knobY, r: radius + 12 });
  }

  if (hasSwitches) {
    const sx0 = leftStart + knobZoneW + 14;
    ctx.save();
    ctx.strokeStyle = PAL.hairline;
    ctx.beginPath();
    ctx.moveTo(sx0 - 7, dk.y + 16);
    ctx.lineTo(sx0 - 7, dk.y + dk.h - 16);
    ctx.stroke();
    ctx.restore();

    const gapX = 6;
    const gapY = 6;
    const cellW = (swZoneW - gapX * (swCols - 1)) / swCols;
    const cellH = Math.min(compact ? 23 : 29, (dk.h - 24 - gapY * (swRows - 1)) / Math.max(1, swRows));
    const totalH = swRows * cellH + (swRows - 1) * gapY;
    const sy0 = dk.y + (dk.h - totalH) * 0.5;

    switchSpecs.forEach((sw, idx) => {
      const col = idx % swCols;
      const row = Math.floor(idx / swCols);
      const bx = sx0 + col * (cellW + gapX);
      const by = sy0 + row * (cellH + gapY);
      const hovered = ptr.hoverSwitch && ptr.hoverSwitch.id === sw.id;
      const item = { ...sw, x: bx, y: by, w: cellW, h: cellH, hovered };
      drawHardwarePill(item);
      hitSwitches.push(item);
    });
  }
}

// =========================================================================
// STAGE 0: EDGE / LOUPE — LEICA M-MONOCHROM OPTICAL BENCH + 3x-6x LOUPE
// =========================================================================
function classifyEdgePixel(viewR, idx) {
  const o = idx * 4;
  const r = viewR[o];
  const g = viewR[o + 1];
  const b = viewR[o + 2];
  // Strong Canny: 0xFF3D71FF -> R=255, G=113, B=61
  if (r > 220 && g > 80 && g < 155 && b < 95) return 2;
  // Promoted hysteresis weak edge: 0xFFDBCB9C -> R=156, G=203, B=219
  if (b > 180 && g > 170 && r > 120) return 3;
  // Suppressed weak candidate: 0xFF294752 -> R=82, G=71, B=41
  if (r > 65 && g > 55 && b < 60 && r < 110) return 1;
  return 0;
}

function drawGlowingEdgesOverlay(plate, viewR, alphaStrong = 0.92, alphaWeak = 0.78) {
  const cw = plate.w / IMG_W;
  const ch = plate.h / IMG_H;
  ctx.save();
  // Strong Scharr/Canny edges (luminous amber-vermilion)
  ctx.fillStyle = hexAlpha("#ff6b2b", alphaStrong);
  ctx.shadowColor = "#ff713d";
  ctx.shadowBlur = 0;
  for (let y = 0; y < IMG_H; y++) {
    for (let x = 0; x < IMG_W; x++) {
      if (classifyEdgePixel(viewR, y * IMG_W + x) === 2) {
        ctx.fillRect(plate.x + x * cw, plate.y + y * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }
  }
  // Hysteresis promoted edges (luminous optical cyan)
  ctx.fillStyle = hexAlpha("#9ccbdb", alphaWeak);
  ctx.shadowColor = "#9ccbdb";
  ctx.shadowBlur = 0;
  for (let y = 0; y < IMG_H; y++) {
    for (let x = 0; x < IMG_W; x++) {
      if (classifyEdgePixel(viewR, y * IMG_W + x) === 3) {
        ctx.fillRect(plate.x + x * cw, plate.y + y * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }
  }
  ctx.restore();
}

function drawOpticalLoupe(sc, viewL, viewR, kps, nkp, dt) {
  if (!loupePlates.length) return;
  // Determine active plate + anchor coordinates
  let activePlate = loupePlates[0];
  let targetX = activePlate.x + activePlate.w * 0.56;
  let targetY = activePlate.y + activePlate.h * 0.44;
  let pointerTracking = false;

  if (ptr.inside && !ptr.dragKnob) {
    for (const p of loupePlates) {
      if (ptr.x >= p.x && ptr.x <= p.x + p.w && ptr.y >= p.y && ptr.y <= p.y + p.h) {
        activePlate = p;
        targetX = ptr.x;
        targetY = ptr.y;
        pointerTracking = true;
        break;
      }
    }
  }
  if (!pointerTracking && nkp > 0) {
    // Park smoothly over a central salient Harris/Shi-Tomasi corner so loupe is immediately compelling
    let bestI = 0;
    let bestScore = -1;
    for (let i = 0; i < nkp; i++) {
      const kx = kps[i * 4];
      const ky = kps[i * 4 + 1];
      const distCenter = Math.hypot(kx - IMG_W * 0.52, ky - IMG_H * 0.46);
      const kindBonus = kps[i * 4 + 3] === 0 ? 12 : 4;
      const scVal = kindBonus - distCenter * 0.35;
      if (scVal > bestScore) { bestScore = scVal; bestI = i; }
    }
    const kx = kps[bestI * 4];
    const ky = kps[bestI * 4 + 1];
    targetX = activePlate.x + ((kx + 0.5) / IMG_W) * activePlate.w;
    targetY = activePlate.y + ((ky + 0.5) / IMG_H) * activePlate.h;
  }

  if (!loupeInit) {
    loupeX.retarget(targetX, true);
    loupeY.retarget(targetY, true);
    loupeInit = true;
  } else {
    loupeX.retarget(targetX, reducedMotion);
    loupeY.retarget(targetY, reducedMotion);
  }
  const lx = loupeX.step(dt);
  const ly = loupeY.step(dt);

  // Normalized pixel coordinate on the active plate
  const uImg = clamp((lx - activePlate.x) / activePlate.w, 0, 0.999) * IMG_W;
  const vImg = clamp((ly - activePlate.y) / activePlate.h, 0, 0.999) * IMG_H;
  const pxIdx = clamp(Math.floor(uImg), 0, IMG_W - 1);
  const pyIdx = clamp(Math.floor(vImg), 0, IMG_H - 1);

  const loupeR = W < 540 ? 46 : clamp(Math.round(Math.min(activePlate.w, activePlate.h) * 0.24), 56, 78);
  // Keep loupe inside scope bounds
  const cx = clamp(lx, sc.x + loupeR + 12, sc.x + sc.w - loupeR - 12);
  const cy = clamp(ly, sc.y + loupeR + 36, sc.y + sc.h - loupeR - 36);

  const cellPx = Math.max(7, loupeZoom * (W < 540 ? 2.8 : 4.1));
  const halfCellsX = Math.ceil(loupeR / cellPx) + 1;
  const halfCellsY = Math.ceil(loupeR / cellPx) + 1;

  ctx.save();
  // Drop shadow for floating precision glass optic
  ctx.beginPath();
  ctx.arc(cx, cy, loupeR + 4, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.68)";
  ctx.shadowColor = "rgba(0,0,0,0.85)";
  ctx.shadowBlur = 0;
  ctx.fill();
  ctx.shadowBlur = 0;

  // Clip interior optical glass
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, loupeR, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = "#050607";
  ctx.fillRect(cx - loupeR, cy - loupeR, loupeR * 2, loupeR * 2);

  // Render magnified pixel cells (crisp Leica pixel-level darkroom view + glowing edges)
  const useEdgePlate = activePlate.kind === "edge";
  for (let dy = -halfCellsY; dy <= halfCellsY; dy++) {
    const sy = Math.floor(vImg) + dy;
    if (sy < 0 || sy >= IMG_H) continue;
    for (let dx = -halfCellsX; dx <= halfCellsX; dx++) {
      const sx = Math.floor(uImg) + dx;
      if (sx < 0 || sx >= IMG_W) continue;
      const idx = sy * IMG_W + sx;
      const o = idx * 4;
      const rx = cx + (sx - uImg) * cellPx;
      const ry = cy + (sy - vImg) * cellPx;
      if (useEdgePlate) {
        const st = classifyEdgePixel(viewR, idx);
        ctx.fillStyle = st === 2 ? "#ff6b2b" : st === 3 ? "#9ccbdb" : st === 1 ? "#303539" : `rgb(${viewR[o]},${viewR[o + 1]},${viewR[o + 2]})`;
      } else {
        const luma = viewL[o];
        const st = classifyEdgePixel(viewR, idx);
        if (st === 2) ctx.fillStyle = `rgb(${Math.min(255, luma * 0.45 + 200)},${Math.min(255, luma * 0.35 + 78)},${Math.min(255, luma * 0.25 + 24)})`;
        else if (st === 3) ctx.fillStyle = `rgb(${Math.min(255, luma * 0.35 + 48)},${Math.min(255, luma * 0.45 + 168)},${Math.min(255, luma * 0.5 + 195)})`;
        else ctx.fillStyle = `rgb(${luma},${luma},${Math.min(255, luma + 4)})`;
      }
      ctx.fillRect(rx, ry, cellPx + 0.5, cellPx + 0.5);

      // Micro pixel grid lines at >= 3.5x magnification
      if (cellPx >= 11) {
        ctx.strokeStyle = "rgba(0,0,0,0.28)";
        ctx.lineWidth = 0.7;
        ctx.strokeRect(rx + 0.35, ry + 0.35, cellPx - 0.7, cellPx - 0.7);
      }
    }
  }

  // Render magnified corner keypoint crosshairs inside the loupe
  for (let i = 0; i < nkp; i++) {
    const kx = kps[i * 4];
    const ky = kps[i * 4 + 1];
    const kind = kps[i * 4 + 3];
    const mx = cx + (kx + 0.5 - uImg) * cellPx;
    const my = cy + (ky + 0.5 - vImg) * cellPx;
    if (Math.hypot(mx - cx, my - cy) > loupeR + 8) continue;
    ctx.save();
    ctx.lineWidth = 1.8;
    if (kind === 0) {
      ctx.strokeStyle = "#ff6b2b";
      ctx.shadowColor = "#ff6b2b";
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.moveTo(mx - 8, my); ctx.lineTo(mx + 8, my); ctx.moveTo(mx, my - 8); ctx.lineTo(mx, my + 8); ctx.stroke();
    } else if (kind === 1) {
      ctx.strokeStyle = "#9bd8b2";
      ctx.shadowColor = "#9bd8b2";
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(mx, my, 6.5, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.strokeStyle = "#9ccbdb";
      ctx.shadowColor = "#9ccbdb";
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.moveTo(mx, my - 6.5); ctx.lineTo(mx + 6.5, my); ctx.lineTo(mx, my + 6.5); ctx.lineTo(mx - 6.5, my); ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
  }

  // Optical glass center target reticle
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - loupeR, cy); ctx.lineTo(cx - 10, cy);
  ctx.moveTo(cx + 10, cy); ctx.lineTo(cx + loupeR, cy);
  ctx.moveTo(cx, cy - loupeR); ctx.lineTo(cx, cy - 10);
  ctx.moveTo(cx, cy + 10); ctx.lineTo(cx, cy + loupeR);
  ctx.stroke();

  // Center sampled pixel highlight box
  const boxX = cx + (pxIdx - uImg) * cellPx;
  const boxY = cy + (pyIdx - vImg) * cellPx;
  ctx.strokeStyle = "#f6cb73";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(boxX, boxY, cellPx, cellPx);

  // Subtle curved lens glass specular reflection
  const lensGrad = ctx.createLinearGradient(cx - loupeR, cy - loupeR, cx + loupeR * 0.6, cy + loupeR * 0.6);
  lensGrad.addColorStop(0, "rgba(255,255,255,0.16)");
  lensGrad.addColorStop(0.28, "rgba(255,255,255,0.03)");
  lensGrad.addColorStop(0.55, "rgba(255,255,255,0)");
  lensGrad.addColorStop(1, "rgba(0,0,0,0.22)");
  ctx.fillStyle = lensGrad;
  ctx.fillRect(cx - loupeR, cy - loupeR, loupeR * 2, loupeR * 2);
  ctx.restore(); // end interior clip

  // Anodized machined outer barrel bezel (Leica brass/graphite double ring)
  ctx.beginPath();
  ctx.arc(cx, cy, loupeR + 3.5, 0, Math.PI * 2);
  ctx.strokeStyle = "#1b1e21";
  ctx.lineWidth = 6.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, loupeR + 6.5, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, loupeR + 0.5, 0, Math.PI * 2);
  ctx.strokeStyle = hexAlpha("#f6cb73", pointerTracking ? 0.85 : 0.58);
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Engraved barrel ticks at 0/90/180/270 deg
  ctx.strokeStyle = "rgba(255,190,85,0.65)";
  ctx.lineWidth = 1.4;
  for (let a = 0; a < 4; a++) {
    const ang = a * Math.PI * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * (loupeR + 1.5), cy + Math.sin(ang) * (loupeR + 1.5));
    ctx.lineTo(cx + Math.cos(ang) * (loupeR + 6.5), cy + Math.sin(ang) * (loupeR + 6.5));
    ctx.stroke();
  }

  // Compact optical telemetry badge under the loupe barrel
  const st = classifyEdgePixel(viewR, pyIdx * IMG_W + pxIdx);
  const stLabel = st === 2 ? "STRONG" : st === 3 ? "PROM" : st === 1 ? "WEAK" : "BG";
  const luma = viewL[(pyIdx * IMG_W + pxIdx) * 4];
  const tag = `${loupeZoom.toFixed(1)}× · (${pxIdx},${pyIdx}) Y=${luma} ${stLabel}`;
  ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
  const tw = ctx.measureText(tag).width + 14;
  const bx = clamp(cx - tw * 0.5, sc.x + 8, sc.x + sc.w - tw - 8);
  const by = (cy + loupeR + 28 < sc.y + sc.h - 6) ? (cy + loupeR + 10) : (cy - loupeR - 28);
  roundRect(bx, by, tw, 18, 9);
  ctx.fillStyle = "rgba(8, 10, 15, 0.92)";
  ctx.fill();
  ctx.strokeStyle = st === 2 ? hexAlpha("#ff6b2b", 0.72) : st === 3 ? hexAlpha("#9ccbdb", 0.72) : "rgba(255,190,85,0.45)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tag, bx + tw * 0.5, by + 9.5);
  ctx.restore();
}

function renderStage0Scope(sc, dt) {
  const u = gU32();
  const f = gF32();
  const viewL = updateOffscreen(OFF.FB_L, offLCtx);
  const viewR = updateOffscreen(OFF.FB_R, offRCtx);
  const kps = new Uint32Array(memory.buffer, basePtr + OFF.KPS, 64 * 4);
  const nkp = Math.min(64, u[G.KP_STORED]);

  drawScopeHeader(
    sc,
    "SCHARR / CANNY CONTOURS · HARRIS / SHI-TOMASI / FAST-9 · OPTICAL LOUPE",
    "EDGE / LOUPE",
    PAL.accent,
    `SCENE ${SCENE_NAMES[u[G.SCENE_PRESET]]} · ${u[G.EDGE_STRONG]} STRONG + ${u[G.EDGE_WEAK_PROM]} PROMOTED`,
    `LO ${f[G.CANNY_LOW].toFixed(2)} / HI ${f[G.CANNY_HIGH].toFixed(2)}`,
    PAL.accent
  );

  const pad = W < 540 ? 12 : 18;
  const topY = sc.y + 48;
  const bandH = W < 540 ? 34 : 42;
  const platesH = Math.max(110, sc.h - 48 - bandH - 20);
  const stacked = W < 700;

  loupePlates = [];

  if (stacked) {
    const pL = fitAspectRect(sc.x + pad, topY + 6, sc.w - pad * 2, platesH - 10);
    drawOpticalPlateFrame(pL, "MONOCHROM PLATE + CANNY + CORNERS", `${u[G.KP_STORED]} KP`, PAL.accent);
    ctx.save();
    roundRect(pL.x, pL.y, pL.w, pL.h, 9);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offL, pL.x, pL.y, pL.w, pL.h);
    drawGlowingEdgesOverlay(pL, viewR, 0.84, 0.72);
    drawKeypointMarkers(pL, kps, nkp);
    ctx.restore();
    loupePlates.push({ ...pL, kind: "src" });
  } else {
    const gap = 16;
    const halfW = Math.floor((sc.w - pad * 2 - gap) * 0.54);
    const rightW = sc.w - pad * 2 - gap - halfW;
    const pL = fitAspectRect(sc.x + pad, topY + 12, halfW, platesH - 18);
    const pR = fitAspectRect(sc.x + pad + halfW + gap, topY + 12, rightW, platesH - 18);

    // Left hero plate: Leica M-Monochrom source + luminous edge overlay + corner reticles
    drawOpticalPlateFrame(pL, "LEICA MONOCHROM · CANNY OVERLAY + CORNERS", `${CORNER_MODES[u[G.CORNER_MODE]]} (${nkp})`, PAL.accent);
    ctx.save();
    roundRect(pL.x, pL.y, pL.w, pL.h, 9);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offL, pL.x, pL.y, pL.w, pL.h);
    drawGlowingEdgesOverlay(pL, viewR, 0.78, 0.65);
    drawKeypointMarkers(pL, kps, nkp);
    ctx.restore();

    // Right plate: Pure NMS + Hysteresis Flood contour plate
    drawOpticalPlateFrame(pR, "CANNY NMS + HYSTERESIS FLOOD MAP", `${u[G.EDGE_TOTAL]} EDGES`, PAL.cyan);
    ctx.save();
    roundRect(pR.x, pR.y, pR.w, pR.h, 9);
    ctx.clip();
    ctx.fillStyle = "#050607";
    ctx.fillRect(pR.x, pR.y, pR.w, pR.h);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.65;
    ctx.drawImage(offR, pR.x, pR.y, pR.w, pR.h);
    ctx.globalAlpha = 1.0;
    drawGlowingEdgesOverlay(pR, viewR, 0.96, 0.88);
    ctx.restore();

    loupePlates.push({ ...pL, kind: "src" }, { ...pR, kind: "edge" });
  }

  // Bottom Hysteresis Threshold Band & Detector Legend
  const by = sc.y + sc.h - bandH - 8;
  const bx = sc.x + pad;
  const bw = sc.w - pad * 2;
  ctx.save();
  roundRect(bx, by, bw, 14, 7);
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  ctx.fill();
  ctx.strokeStyle = PAL.hairline;
  ctx.lineWidth = 1;
  ctx.stroke();

  const loX = bx + clamp(f[G.CANNY_LOW], 0.02, 0.9) * bw;
  const hiX = bx + clamp(f[G.CANNY_HIGH], 0.06, 0.98) * bw;
  roundRect(loX, by + 1, Math.max(4, hiX - loX), 12, 5);
  ctx.fillStyle = hexAlpha(PAL.cyan, 0.34);
  ctx.fill();
  roundRect(hiX, by + 1, Math.max(4, bx + bw - hiX), 12, 5);
  ctx.fillStyle = hexAlpha(PAL.accent, 0.44);
  ctx.fill();

  // Threshold ticks
  for (const [tx, col, lbl] of [[loX, PAL.cyan, `LO ${f[G.CANNY_LOW].toFixed(2)}`], [hiX, PAL.accent, `HI ${f[G.CANNY_HIGH].toFixed(2)}`]]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tx, by - 2); ctx.lineTo(tx, by + 16); ctx.stroke();
    ctx.font = '600 8.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = col;
    ctx.textAlign = "center";
    ctx.fillText(lbl, clamp(tx, bx + 26, bx + bw - 26), by - 5);
  }

  // Legend line
  const ly = by + 29;
  ctx.font = W < 540 ? '500 8.5px ui-monospace, "SF Mono", Menlo, monospace' : MONO_XS;
  ctx.textAlign = "left";
  if (W < 620) {
    ctx.fillStyle = PAL.accent; ctx.fillText(`+ H:${u[G.KP_HARRIS]}`, bx, ly);
    ctx.fillStyle = PAL.emerald; ctx.fillText(`○ ST:${u[G.KP_SHITOMASI]}`, bx + 72, ly);
    ctx.fillStyle = PAL.cyan; ctx.fillText(`◇ F9:${u[G.KP_FAST9]}`, bx + 152, ly);
    ctx.fillStyle = PAL.gold; ctx.textAlign = "right"; ctx.fillText(`LOUPE ${loupeZoom.toFixed(1)}×`, bx + bw, ly);
  } else {
    ctx.fillStyle = PAL.accent; ctx.fillText(`+ HARRIS: ${u[G.KP_HARRIS]}`, bx, ly);
    ctx.fillStyle = PAL.emerald; ctx.fillText(`○ SHI-TOMASI: ${u[G.KP_SHITOMASI]}`, bx + 125, ly);
    ctx.fillStyle = PAL.cyan; ctx.fillText(`◇ FAST-9: ${u[G.KP_FAST9]}`, bx + 275, ly);
    ctx.fillStyle = PAL.accent; ctx.fillText(`■ STRONG: ${u[G.EDGE_STRONG]}`, bx + 395, ly);
    ctx.fillStyle = PAL.cyan; ctx.fillText(`■ HYSTERESIS: ${u[G.EDGE_WEAK_PROM]}`, bx + 520, ly);
    ctx.fillStyle = PAL.gold; ctx.textAlign = "right"; ctx.fillText(`OPTICAL LOUPE ${loupeZoom.toFixed(1)}× (SCROLL TO ZOOM)`, bx + bw, ly);
  }
  ctx.restore();

  // Draw the Leica/Hasselblad floating optical magnification loupe on top
  drawOpticalLoupe(sc, viewL, viewR, kps, nkp, dt);

  return {
    scene: u[G.SCENE_PRESET],
    low: f[G.CANNY_LOW],
    high: f[G.CANNY_HIGH],
    cmode: u[G.CORNER_MODE],
  };
}

function drawKeypointMarkers(plate, kps, nkp) {
  for (let i = 0; i < nkp; i++) {
    const kx = kps[i * 4];
    const ky = kps[i * 4 + 1];
    const kind = kps[i * 4 + 3];
    const cx = plate.x + ((kx + 0.5) / IMG_W) * plate.w;
    const cy = plate.y + ((ky + 0.5) / IMG_H) * plate.h;
    ctx.save();
    ctx.lineWidth = 1.5;
    if (kind === 0) {
      ctx.strokeStyle = "#ff6b2b";
      ctx.shadowColor = "#ff6b2b";
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.moveTo(cx - 5.5, cy); ctx.lineTo(cx + 5.5, cy); ctx.moveTo(cx, cy - 5.5); ctx.lineTo(cx, cy + 5.5); ctx.stroke();
    } else if (kind === 1) {
      ctx.strokeStyle = "#9bd8b2";
      ctx.shadowColor = "#9bd8b2";
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(cx, cy, 4.6, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.strokeStyle = "#9ccbdb";
      ctx.shadowColor = "#9ccbdb";
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.moveTo(cx, cy - 4.5); ctx.lineTo(cx + 4.5, cy); ctx.lineTo(cx, cy + 4.5); ctx.lineTo(cx - 4.5, cy); ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
  }
}

function renderStage0Deck(dk, st, dt) {
  const knobSpecs = [
    {
      id: "canny_low", label: "CANNY LOW", shortLabel: "LOW",
      min: 0.03, max: 0.50, step: 0.01, def: 0.10, value: st.low, color: PAL.cyan,
      format: (v) => v.toFixed(2),
      apply: (v) => wasm.set_canny_thresh(v, Math.max(v + 0.05, gF32()[G.CANNY_HIGH])),
    },
    {
      id: "canny_high", label: "CANNY HIGH", shortLabel: "HIGH",
      min: 0.10, max: 0.85, step: 0.01, def: 0.34, value: st.high, color: PAL.accent,
      format: (v) => v.toFixed(2),
      apply: (v) => wasm.set_canny_thresh(Math.min(v - 0.05, gF32()[G.CANNY_LOW]), v),
    },
    {
      id: "loupe_zoom", label: "LOUPE MAG", shortLabel: "LOUPE",
      min: 3.0, max: 6.0, step: 0.1, def: 4.5, value: loupeZoom, color: PAL.gold,
      format: (v) => `${v.toFixed(1)}×`,
      apply: (v) => { loupeZoom = clamp(v, 3.0, 6.0); },
    },
    {
      id: "scene_preset", label: "TEST PLATE", shortLabel: "PLATE",
      min: 0, max: 3, step: 1, def: 0, value: st.scene, discrete: true, color: PAL.emerald,
      format: (v) => SCENE_NAMES[Math.round(v)] || "CHECKER",
      apply: (v) => wasm.set_param(1, Math.round(v)),
    },
  ];
  const switchSpecs = [
    { id: "cm-0", label: "ALL CORNERS", active: st.cmode === 0, color: PAL.gold, onClick: () => wasm.set_param(4, 0) },
    { id: "cm-1", label: "HARRIS", active: st.cmode === 1, color: PAL.accent, onClick: () => wasm.set_param(4, 1) },
    { id: "cm-2", label: "SHI-TOMASI", active: st.cmode === 2, color: PAL.emerald, onClick: () => wasm.set_param(4, 2) },
    { id: "cm-3", label: "FAST-9", active: st.cmode === 3, color: PAL.cyan, onClick: () => wasm.set_param(4, 3) },
  ];
  layoutAndDrawDeck(dk, 0, "EDGE / LOUPE", PAL.accent, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// STAGE 1: MORPH / EDT — EXACT MEIJSTER TOPOGRAPHIC ISO-CONTOUR FIELD
// =========================================================================
function decodeEdtField(viewR) {
  for (let i = 0; i < IMG_W * IMG_H; i++) {
    const o = i * 4;
    const r = viewR[o];
    const g = viewR[o + 1];
    const b = viewR[o + 2];
    // Background sentinel in main.blood: 0xFF0D0A08 -> R=8, G=10, B=13
    if (r <= 11 && g <= 12 && b <= 16) {
      edtGrid[i] = 0;
      continue;
    }
    const rf = r / 255;
    const gf = g / 255;
    let d;
    if (rf > 0.06) {
      d = (rf + 0.35) / 2.2;
    } else {
      d = gf / 1.6;
    }
    edtGrid[i] = clamp(d, 0, 1);
  }
}

function drawMarchingSquaresIso(plate, level, color, width, glow) {
  const cw = plate.w / IMG_W;
  const ch = plate.h / IMG_H;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (glow > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 0;
  }
  ctx.beginPath();
  for (let y = 0; y < IMG_H - 1; y++) {
    const row = y * IMG_W;
    for (let x = 0; x < IMG_W - 1; x++) {
      const v0 = edtGrid[row + x];
      const v1 = edtGrid[row + x + 1];
      const v2 = edtGrid[row + IMG_W + x + 1];
      const v3 = edtGrid[row + IMG_W + x];
      const c = (v0 >= level ? 1 : 0) | (v1 >= level ? 2 : 0) | (v2 >= level ? 4 : 0) | (v3 >= level ? 8 : 0);
      if (c === 0 || c === 15) continue;

      const interp = (va, vb) => Math.abs(vb - va) < 1e-5 ? 0.5 : clamp((level - va) / (vb - va), 0, 1);
      const px = (gx) => plate.x + (gx + 0.5) * cw;
      const py = (gy) => plate.y + (gy + 0.5) * ch;

      const pts = [];
      if ((c & 1) !== ((c >> 1) & 1)) pts.push([px(x + interp(v0, v1)), py(y)]);
      if (((c >> 1) & 1) !== ((c >> 2) & 1)) pts.push([px(x + 1), py(y + interp(v1, v2))]);
      if (((c >> 2) & 1) !== ((c >> 3) & 1)) pts.push([px(x + 1 - interp(v2, v3)), py(y + 1)]);
      if (((c >> 3) & 1) !== (c & 1)) pts.push([px(x), py(y + 1 - interp(v3, v0))]);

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
  ctx.restore();
}

function renderStage1Scope(sc) {
  const u = gU32();
  const f = gF32();
  updateOffscreen(OFF.FB_L, offLCtx);
  const viewR = updateOffscreen(OFF.FB_R, offRCtx);
  decodeEdtField(viewR);

  const blobsU = new Uint32Array(memory.buffer, basePtr + OFF.BLOBS, 24 * 6);
  const blobsF = new Float32Array(memory.buffer, basePtr + OFF.BLOBS, 24 * 6);
  const nb = Math.min(24, u[G.BLOBS_STORED]);
  const mop = u[G.MORPH_OP];

  drawScopeHeader(
    sc,
    `MEIJSTER EXACT EDT TOPOGRAPHY · OTSU (T=${u[G.OTSU_THRESH]}) + ${MORPH_OPS[mop]} + UNION-FIND CCL`,
    "MORPH / EDT",
    PAL.emerald,
    `${MORPH_SCENES[u[G.SCENE_PRESET]]} · ${u[G.CCL_BLOBS]} BLOBS · FG ${u[G.MORPH_FG]} PX`,
    `EDT PEAK ${f[G.EDT_MAX].toFixed(2)} PX`,
    PAL.emerald
  );

  const pad = W < 540 ? 12 : 18;
  const topY = sc.y + 48;
  const chipH = W < 540 ? 34 : 52;
  const platesH = Math.max(115, sc.h - 48 - chipH - 22);
  const stacked = W < 700;

  let edtPlate;
  let cclPlate = null;

  if (stacked) {
    edtPlate = fitAspectRect(sc.x + pad, topY + 8, sc.w - pad * 2, platesH - 14);
  } else {
    const gap = 16;
    const leftW = Math.floor((sc.w - pad * 2 - gap) * 0.45);
    const rightW = sc.w - pad * 2 - gap - leftW;
    cclPlate = fitAspectRect(sc.x + pad, topY + 12, leftW, platesH - 18);
    edtPlate = fitAspectRect(sc.x + pad + leftW + gap, topY + 12, rightW, platesH - 18);
  }

  // Left Plate (desktop): Otsu + Morphology + Union-Find CCL Connected Components
  if (cclPlate) {
    drawOpticalPlateFrame(cclPlate, `UNION-FIND CCL · ${MORPH_OPS[mop]}`, `${u[G.CCL_BLOBS]} BLOBS`, PAL.cyan);
    ctx.save();
    roundRect(cclPlate.x, cclPlate.y, cclPlate.w, cclPlate.h, 9);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offL, cclPlate.x, cclPlate.y, cclPlate.w, cclPlate.h);
    // Subtle darkroom scan grid
    drawPrecisionGraticule(ctx, cclPlate.x, cclPlate.y, cclPlate.w, cclPlate.h, 8, 6);

    for (let i = 0; i < nb; i++) {
      const id = blobsU[i * 6];
      const ar = blobsU[i * 6 + 1];
      if (!ar) continue;
      const cx = cclPlate.x + ((blobsF[i * 6 + 2] + 0.5) / IMG_W) * cclPlate.w;
      const cy = cclPlate.y + ((blobsF[i * 6 + 3] + 0.5) / IMG_H) * cclPlate.h;
      const col = BLOB_PAL[(id - 1) % BLOB_PAL.length];
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.strokeStyle = hexAlpha(col, 0.72);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      roundRect(cx - 12, cy - 8, 24, 15, 4);
      ctx.fillStyle = "rgba(7, 9, 14, 0.88)";
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`#${id}`, cx, cy);

      snapCandidates.push({ x: cx, y: cy, label: `BLOB #${id} · ${ar}px · EDT ${blobsF[i * 6 + 4].toFixed(2)}px` });
    }
    ctx.restore();
  }

  // Hero Plate: Meijster Exact EDT Topographic Iso-Contour Field
  drawOpticalPlateFrame(edtPlate, "MEIJSTER EXACT EDT · TOPOGRAPHIC ISO-CONTOURS", `MEAN ${f[G.EDT_MEAN].toFixed(2)} PX`, PAL.emerald);
  ctx.save();
  roundRect(edtPlate.x, edtPlate.y, edtPlate.w, edtPlate.h, 9);
  ctx.clip();
  ctx.fillStyle = "#050607";
  ctx.fillRect(edtPlate.x, edtPlate.y, edtPlate.w, edtPlate.h);

  // Smooth bilinear thermal field base from WASM Meijster EDT
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.76;
  ctx.drawImage(offR, edtPlate.x, edtPlate.y, edtPlate.w, edtPlate.h);
  ctx.globalAlpha = 1.0;

  // Topographic iso-contour rings via Marching Squares
  if (showIsoRings) {
    const levels = [
      [0.10, "rgba(156, 203, 219,0.55)", 1.1, 4],
      [0.24, "rgba(155, 216, 178,0.72)", 1.3, 6],
      [0.40, "rgba(130,245,160,0.82)", 1.4, 8],
      [0.58, "rgba(255,190,85,0.88)", 1.6, 10],
      [0.76, "rgba(255,112,48,0.95)", 1.8, 12],
      [0.90, "#ffffff", 2.0, 14],
    ];
    for (const [lv, col, w, gl] of levels) {
      drawMarchingSquaresIso(edtPlate, lv, col, w, gl);
    }
  }

  // Highlight exact Meijster EDT maximum peak ridge (argmax of edtGrid) + subtle blob centroids
  let bestEdtVal = 0;
  let bestEdtX = 0;
  let bestEdtY = 0;
  for (let y = 0; y < IMG_H; y++) {
    for (let x = 0; x < IMG_W; x++) {
      const v = edtGrid[y * IMG_W + x];
      if (v > bestEdtVal) { bestEdtVal = v; bestEdtX = x; bestEdtY = y; }
    }
  }
  if (bestEdtVal > 0.01) {
    const pkX = edtPlate.x + ((bestEdtX + 0.5) / IMG_W) * edtPlate.w;
    const pkY = edtPlate.y + ((bestEdtY + 0.5) / IMG_H) * edtPlate.h;
    ctx.strokeStyle = "rgba(255,255,255,0.65)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pkX - 9, pkY); ctx.lineTo(pkX + 9, pkY);
    ctx.moveTo(pkX, pkY - 9); ctx.lineTo(pkX, pkY + 9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(pkX, pkY, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = PAL.gold;
    ctx.shadowBlur = 0;
    ctx.fill();
    ctx.shadowBlur = 0;
    snapCandidates.push({ x: pkX, y: pkY, label: `EDT PEAK (${bestEdtX},${bestEdtY}) ${f[G.EDT_MAX].toFixed(2)}px` });
  }
  for (let i = 0; i < Math.min(8, nb); i++) {
    const id = blobsU[i * 6];
    const ar = blobsU[i * 6 + 1];
    if (!ar) continue;
    const cx = edtPlate.x + ((blobsF[i * 6 + 2] + 0.5) / IMG_W) * edtPlate.w;
    const cy = edtPlate.y + ((blobsF[i * 6 + 3] + 0.5) / IMG_H) * edtPlate.h;
    const medt = blobsF[i * 6 + 4];
    ctx.strokeStyle = "rgba(255,255,255,0.38)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.stroke();
    snapCandidates.push({ x: cx, y: cy, label: `CENTROID #${id} · EDT ${medt.toFixed(2)}px (${ar}px)` });
  }
  ctx.restore();

  scopeReadoutFn = (px, py) => {
    if (px >= edtPlate.x && px <= edtPlate.x + edtPlate.w && py >= edtPlate.y && py <= edtPlate.y + edtPlate.h) {
      const gx = clamp(Math.floor(((px - edtPlate.x) / edtPlate.w) * IMG_W), 0, IMG_W - 1);
      const gy = clamp(Math.floor(((py - edtPlate.y) / edtPlate.h) * IMG_H), 0, IMG_H - 1);
      const dPx = edtGrid[gy * IMG_W + gx] * f[G.EDT_MAX];
      return `(${gx},${gy}) EDT=${dPx.toFixed(2)} px`;
    }
    return "";
  };

  // Bottom Connected Component Descriptor Strip
  const by = sc.y + sc.h - chipH - 8;
  const maxChips = W < 540 ? 3 : W < 900 ? 4 : 6;
  const shown = Math.min(maxChips, Math.max(1, nb));
  const chipGap = 8;
  const chipW = (sc.w - pad * 2 - chipGap * (shown - 1)) / shown;
  ctx.save();
  for (let i = 0; i < Math.min(shown, nb); i++) {
    const id = blobsU[i * 6];
    const ar = blobsU[i * 6 + 1];
    const cx = blobsF[i * 6 + 2];
    const cy = blobsF[i * 6 + 3];
    const medt = blobsF[i * 6 + 4];
    const col = BLOB_PAL[(id - 1) % BLOB_PAL.length];
    const bx = sc.x + pad + i * (chipW + chipGap);
    roundRect(bx, by, chipW, chipH, 8);
    ctx.fillStyle = "rgba(255,255,255,0.025)";
    ctx.fill();
    ctx.strokeStyle = hexAlpha(col, 0.35);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = col;
    ctx.fillRect(bx + 1, by + 6, 3, chipH - 12);

    ctx.font = '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`BLOB #${id}`, bx + 10, by + 7);
    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "right";
    ctx.fillText(`${ar}px`, bx + chipW - 8, by + 7);

    if (chipH >= 44) {
      ctx.textAlign = "left";
      ctx.fillStyle = PAL.muted;
      ctx.fillText(`(${cx.toFixed(1)}, ${cy.toFixed(1)})`, bx + 10, by + 23);
      ctx.fillStyle = PAL.emerald;
      ctx.textAlign = "right";
      ctx.fillText(`EDT ${medt.toFixed(1)}`, bx + chipW - 8, by + 23);
    }
  }
  ctx.restore();

  return { scene: u[G.SCENE_PRESET], mop };
}

function renderStage1Deck(dk, st, dt) {
  const knobSpecs = [
    {
      id: "morph_scene", label: "SPECIMEN", shortLabel: "SCENE",
      min: 0, max: 3, step: 1, def: 0, value: st.scene, discrete: true, color: PAL.cyan,
      format: (v) => MORPH_SCENES[Math.round(v)] || "CELLS",
      apply: (v) => wasm.set_param(1, Math.round(v)),
    },
    {
      id: "morph_op", label: "MORPH OP", shortLabel: "OP",
      min: 0, max: 4, step: 1, def: 2, value: st.mop, discrete: true, color: PAL.emerald,
      format: (v) => MORPH_OPS[Math.round(v)] || "OPEN",
      apply: (v) => wasm.set_param(5, Math.round(v)),
    },
  ];
  const switchSpecs = [
    { id: "mop-0", label: "ERODE", shortLabel: "ERO", active: st.mop === 0, color: PAL.cyan, onClick: () => wasm.set_param(5, 0) },
    { id: "mop-1", label: "DILATE", shortLabel: "DIL", active: st.mop === 1, color: PAL.cyan, onClick: () => wasm.set_param(5, 1) },
    { id: "mop-2", label: "OPEN", shortLabel: "OPN", active: st.mop === 2, color: PAL.emerald, onClick: () => wasm.set_param(5, 2) },
    { id: "mop-3", label: "CLOSE", shortLabel: "CLS", active: st.mop === 3, color: PAL.emerald, onClick: () => wasm.set_param(5, 3) },
    { id: "mop-4", label: "GRADIENT", shortLabel: "GRD", active: st.mop === 4, color: PAL.gold, onClick: () => wasm.set_param(5, 4) },
    { id: "iso-on", label: "ISO RINGS", shortLabel: "ISO", active: showIsoRings, color: PAL.accent, onClick: () => { showIsoRings = !showIsoRings; } },
  ];
  layoutAndDrawDeck(dk, 1, "MORPH / EDT", PAL.emerald, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// STAGE 2: HOMOGRAPHY — HARTLEY-DLT WARPED QUAD, RANSAC FILAMENTS, 2D PHASE
// =========================================================================
function applyH3(h, offset, x, y) {
  const w = h[offset + 6] * x + h[offset + 7] * y + h[offset + 8];
  const iw = Math.abs(w) < 1e-6 ? 1 : 1 / w;
  return [
    (h[offset] * x + h[offset + 1] * y + h[offset + 2]) * iw,
    (h[offset + 3] * x + h[offset + 4] * y + h[offset + 5]) * iw,
  ];
}

function renderStage2Scope(sc) {
  const u = gU32();
  const f = gF32();
  updateOffscreen(OFF.FB_L, offLCtx);
  updateOffscreen(OFF.FB_R, offRCtx);
  const matches = new Float32Array(memory.buffer, basePtr + OFF.MATCH, 40 * 6);
  const hom = new Float32Array(memory.buffer, basePtr + OFF.HOMOG, 27);
  const phase = new Float32Array(memory.buffer, basePtr + OFF.PHASE, 256);

  const outPct = Math.round(f[G.OUTLIER_PCT]);
  const badgeCol = outPct > 32 ? PAL.gold : PAL.cyan;
  drawScopeHeader(
    sc,
    "HARTLEY-DLT RANSAC HOMOGRAPHY · PROJECTIVE WARP · 2D FFT PHASE CORRELATION",
    "HOMOGRAPHY",
    PAL.cyan,
    `${u[G.RANSAC_INLIERS]}/${u[G.RANSAC_TOTAL]} INLIERS · REPROJ ${f[G.RANSAC_REPROJ].toFixed(3)} PX · 64 TRIALS`,
    `${outPct}% OUTLIERS · Δ(${f[G.PHASE_DX].toFixed(2)},${f[G.PHASE_DY].toFixed(2)})`,
    badgeCol
  );

  const pad = W < 540 ? 12 : 18;
  const topY = sc.y + 46;
  const usableH = sc.h - 56;
  const stacked = W < 740;

  const topH = Math.round(usableH * (stacked ? 0.56 : 0.62));
  const botY = topY + topH + 14;
  const botH = usableH - topH - 14;
  const gap = 16;

  // Upper Plates: Left = Reference + Hartley-DLT Warped Quad + RANSAC Filaments, Right = Inverse Warped Frame
  const leftW = stacked ? (sc.w - pad * 2) : Math.floor((sc.w - pad * 2 - gap) * 0.53);
  const pL = fitAspectRect(sc.x + pad, topY + 12, leftW, topH - 16);

  drawOpticalPlateFrame(pL, "REF QUAD vs HARTLEY-DLT WARP · RANSAC FILAMENTS", `${u[G.RANSAC_INLIERS]} IN / ${u[G.RANSAC_OUTLIERS]} OUT`, PAL.cyan);
  ctx.save();
  roundRect(pL.x, pL.y, pL.w, pL.h, 9);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 0.62;
  ctx.drawImage(offL, pL.x, pL.y, pL.w, pL.h);
  ctx.globalAlpha = 1.0;

  const mapPt = (x, y) => [pL.x + (x / IMG_W) * pL.w, pL.y + (y / IMG_H) * pL.h];

  // Reference calibration quad [3..44, 3..28]
  const refCorners = [[3, 3], [44, 3], [44, 28], [3, 28]];
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  refCorners.forEach(([rx, ry], idx) => {
    const [px, py] = mapPt(rx, ry);
    if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Hartley-DLT estimated projective warped quad
  const warpCorners = refCorners.map(([rx, ry]) => applyH3(hom, 9, rx, ry));
  ctx.save();
  ctx.strokeStyle = PAL.gold;
  ctx.shadowColor = PAL.gold;
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  warpCorners.forEach(([wx, wy], idx) => {
    const [px, py] = mapPt(wx, wy);
    if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = "rgba(255,190,85,0.07)";
  ctx.fill();
  ctx.restore();

  // Crimson outlier arcs (curved dashed Bezier so rejected outliers visually separate from inliers)
  for (let i = 0; i < 40; i++) {
    const o = i * 6;
    if (matches[o + 5] > 0.5) continue;
    const [sx, sy] = mapPt(matches[o], matches[o + 1]);
    const [dx, dy] = mapPt(matches[o + 2], matches[o + 3]);
    const mx = (sx + dx) * 0.5 - (dy - sy) * 0.18;
    const my = (sy + dy) * 0.5 + (dx - sx) * 0.18;
    ctx.save();
    ctx.strokeStyle = hexAlpha("#ff5270", 0.80);
    ctx.shadowColor = "#ff8176";
    ctx.shadowBlur = 0;
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(mx, my, dx, dy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ff5270";
    ctx.beginPath();
    ctx.moveTo(dx - 3.2, dy - 3.2); ctx.lineTo(dx + 3.2, dy + 3.2);
    ctx.moveTo(dx + 3.2, dy - 3.2); ctx.lineTo(dx - 3.2, dy + 3.2);
    ctx.stroke();
    ctx.restore();
  }

  // Glowing cyan RANSAC inlier filaments
  for (let i = 0; i < 40; i++) {
    const o = i * 6;
    if (matches[o + 5] <= 0.5) continue;
    const [sx, sy] = mapPt(matches[o], matches[o + 1]);
    const [dx, dy] = mapPt(matches[o + 2], matches[o + 3]);
    ctx.save();
    ctx.strokeStyle = hexAlpha(PAL.cyan, 0.85);
    ctx.shadowColor = PAL.cyan;
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.45;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(dx, dy); ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(dx, dy, 2.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (i % 3 === 0) {
      snapCandidates.push({ x: dx, y: dy, label: `INLIER #${i} · err ${matches[o + 4].toFixed(2)}px` });
    }
  }
  ctx.restore();

  if (!stacked) {
    const rightW = sc.w - pad * 2 - gap - leftW;
    const pR = fitAspectRect(sc.x + pad + leftW + gap, topY + 12, rightW, topH - 16);
    drawOpticalPlateFrame(pR, "INVERSE BILINEAR PROJECTIVE WARP (H⁻¹)", `TILT ${f[G.WARP_TILT].toFixed(2)}`, PAL.gold);
    ctx.save();
    roundRect(pR.x, pR.y, pR.w, pR.h, 9);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offR, pR.x, pR.y, pR.w, pR.h);
    drawPrecisionGraticule(ctx, pR.x, pR.y, pR.w, pR.h, 6, 4);
    ctx.restore();
  }

  // Bottom Row: Left = 3x3 Homography Matrix H_est, Right = 16x16 2D Phase-Correlation Peak Crosshair
  const blW = stacked ? Math.floor((sc.w - pad * 2 - 10) * 0.52) : Math.floor((sc.w - pad * 2 - gap) * 0.52);
  const brW = sc.w - pad * 2 - (stacked ? 10 : gap) - blW;
  const brx = sc.x + pad + blW + (stacked ? 10 : gap);

  // Matrix well
  drawGlassWell(ctx, sc.x + pad, botY, blW, botH, 10, PAL, hexAlpha(PAL.gold, 0.25));
  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(stacked ? "H_est (3×3 DLT)" : "ESTIMATED 3×3 HOMOGRAPHY MATRIX H_est (4-PT HARTLEY DLT)", sc.x + pad + 12, botY + 9);

  const cellStartX = sc.x + pad + (stacked ? 12 : 56);
  const colStep = Math.floor((blW - (stacked ? 24 : 74)) / 3);
  const rowStep = clamp(Math.floor((botH - 42) / 3), 18, 28);
  const mY0 = botY + 30;
  ctx.font = stacked ? '500 9.5px ui-monospace, "SF Mono", Menlo, monospace' : MONO_SM;
  for (let r = 0; r < 3; r++) {
    const ry = mY0 + r * rowStep;
    if (!stacked) {
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.fillText(`r${r}`, sc.x + pad + 16, ry);
    }
    for (let c = 0; c < 3; c++) {
      const val = hom[9 + r * 3 + c];
      ctx.fillStyle = r === c ? PAL.gold : (r === 2 && c < 2 ? PAL.cyan : PAL.ink);
      ctx.textAlign = "right";
      ctx.fillText(val.toFixed(4), cellStartX + (c + 1) * colStep - 6, ry);
    }
  }
  if (!stacked && botH >= 108) {
    ctx.font = MONO_XS;
    ctx.textAlign = "left";
    ctx.fillStyle = PAL.cyan; ctx.fillText("━ CYAN: INLIER FILAMENTS", sc.x + pad + 12, botY + botH - 18);
    ctx.fillStyle = PAL.fault; ctx.fillText("┄ CRIMSON: REJECTED OUTLIERS", sc.x + pad + 185, botY + botH - 18);
    ctx.fillStyle = PAL.gold; ctx.fillText("▢ WARPED QUAD", sc.x + pad + 382, botY + botH - 18);
  }
  ctx.restore();

  // 2D Phase-Correlation Surface + Peak Crosshair
  drawGlassWell(ctx, brx, botY, brW, botH, 10, PAL, hexAlpha(PAL.cyan, 0.3));
  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(stacked ? "2D PHASE CORR" : "2D FFT PHASE CORRELATION SURFACE (16×16)", brx + 12, botY + 9);

  const sz = Math.max(48, Math.min(botH - 28, stacked ? brW - 24 : 112));
  const px0 = brx + 12;
  const py0 = botY + 24;
  const cell = sz / 16;
  const pmax = Math.max(0.05, f[G.PHASE_PEAK]);
  let peakR = 8;
  let peakC = 8;
  let peakBest = -1e9;
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 16; c++) {
      const val = phase[r * 16 + c];
      if (val > peakBest) { peakBest = val; peakR = r; peakC = c; }
      const v = clamp(val / pmax, 0, 1);
      const cr = Math.round(10 + Math.pow(v, 0.8) * 245);
      const cg = Math.round(16 + Math.pow(v, 1.3) * 185);
      const cb = Math.round(28 + (v < 0.5 ? v * 210 : (1 - v) * 240));
      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.fillRect(px0 + c * cell, py0 + r * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  ctx.strokeStyle = PAL.rim;
  ctx.strokeRect(px0 + 0.5, py0 + 0.5, sz - 1, sz - 1);

  // Glowing 2D phase-correlation peak crosshair
  const pkX = px0 + (peakC + 0.5) * cell;
  const pkY = py0 + (peakR + 0.5) * cell;
  ctx.strokeStyle = PAL.cyan;
  ctx.shadowColor = PAL.cyan;
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(px0, pkY); ctx.lineTo(px0 + sz, pkY);
  ctx.moveTo(pkX, py0); ctx.lineTo(pkX, py0 + sz);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pkX, pkY, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  snapCandidates.push({ x: pkX, y: pkY, label: `PHASE PEAK (${f[G.PHASE_DX].toFixed(2)}, ${f[G.PHASE_DY].toFixed(2)})` });

  if (!stacked && brW > sz + 115) {
    const tx = px0 + sz + 16;
    ctx.font = MONO_SM;
    ctx.fillStyle = PAL.ink;
    ctx.fillText("SUB-PIXEL SHIFT", tx, py0 + 4);
    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.cyan; ctx.fillText(`Δx = ${f[G.PHASE_DX].toFixed(3)} px`, tx, py0 + 24);
    ctx.fillStyle = PAL.cyan; ctx.fillText(`Δy = ${f[G.PHASE_DY].toFixed(3)} px`, tx, py0 + 40);
    ctx.fillStyle = PAL.emerald; ctx.fillText(`ERR = ${f[G.PHASE_ERR].toFixed(4)} px`, tx, py0 + 58);
    ctx.fillStyle = PAL.gold; ctx.fillText(`PEAK = ${f[G.PHASE_PEAK].toFixed(3)}`, tx, py0 + 74);
  }
  ctx.restore();

  return { outPct: f[G.OUTLIER_PCT], tilt: f[G.WARP_TILT] };
}

function renderStage2Deck(dk, st, dt) {
  const knobSpecs = [
    {
      id: "outlier_pct", label: "OUTLIERS", shortLabel: "OUTLIER",
      min: 0, max: 45, step: 1, def: 20, value: st.outPct, color: PAL.fault,
      format: (v) => `${Math.round(v)}%`,
      apply: (v) => wasm.set_param(6, v),
    },
    {
      id: "warp_tilt", label: "PROJ TILT", shortLabel: "TILT",
      min: 0.0, max: 0.60, step: 0.02, def: 0.25, value: st.tilt, color: PAL.cyan,
      format: (v) => v.toFixed(2),
      apply: (v) => wasm.set_param(7, v),
    },
  ];
  const switchSpecs = [
    { id: "r-clean", label: "0% CLEAN", active: Math.round(st.outPct) === 0, color: PAL.emerald, onClick: () => wasm.set_param(6, 0) },
    { id: "r-std", label: "20% STD", active: Math.round(st.outPct) === 20, color: PAL.cyan, onClick: () => wasm.set_param(6, 20) },
    { id: "r-stress", label: "40% STRESS", active: Math.round(st.outPct) >= 38, color: PAL.fault, onClick: () => wasm.set_param(6, 40) },
    { id: "r-step", label: "STEP FRAME", active: false, color: PAL.gold, onClick: () => { wasm.step_once(0.04); wasm.set_run(0); } },
  ];
  layoutAndDrawDeck(dk, 2, "HOMOGRAPHY", PAL.cyan, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// STAGE 3: ACES / HDR — DAVINCI RGB PARADE + PHOSPHOR TONE CURVE + CIEDE2000
// =========================================================================
function drawRgbParade(rx, ry, rw, rh, viewL) {
  drawGlassWell(ctx, rx, ry, rw, rh, 10, PAL, hexAlpha(PAL.gold, 0.28));
  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("DAVINCI RGB PARADE (0–100 IRE)", rx + 12, ry + 8);

  const gx = rx + 26;
  const gy = ry + 24;
  const gw = rw - 36;
  const gh = rh - 42;

  // IRE horizontal reference ticks
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  ctx.font = '500 8px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const ire of [0, 25, 50, 75, 100]) {
    const py = Math.round(gy + gh - (ire / 100) * gh) + 0.5;
    ctx.beginPath(); ctx.moveTo(gx, py); ctx.lineTo(gx + gw, py); ctx.stroke();
    ctx.fillStyle = ire === 100 ? hexAlpha(PAL.fault, 0.7) : "rgba(140,151,171,0.55)";
    ctx.fillText(String(ire), gx - 5, py);
  }

  const chGap = 6;
  const chW = (gw - chGap * 2) / 3;
  const channels = [
    { name: "R", off: 0, col: "#ff4f5e", dim: "rgba(255,79,94,0.22)" },
    { name: "G", off: 1, col: "#9bd8b2", dim: "rgba(155, 216, 178,0.22)" },
    { name: "B", off: 2, col: "#9ccbdb", dim: "rgba(77,166,255,0.22)" },
  ];

  channels.forEach((ch, ci) => {
    const cx0 = gx + ci * (chW + chGap);
    ctx.fillStyle = "rgba(0,0,0,0.30)";
    ctx.fillRect(cx0, gy, chW, gh);
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.strokeRect(cx0 + 0.5, gy + 0.5, chW - 1, gh - 1);

    // Plot per-column vertical phosphor traces for all 48 image columns
    const colStep = chW / IMG_W;
    const meanPts = [];
    for (let x = 0; x < IMG_W; x++) {
      let minV = 255;
      let maxV = 0;
      let sumV = 0;
      const px = cx0 + (x + 0.5) * colStep;
      for (let y = 0; y < IMG_H; y++) {
        const val = viewL[(y * IMG_W + x) * 4 + ch.off];
        if (val < minV) minV = val;
        if (val > maxV) maxV = val;
        sumV += val;
        const py = gy + gh - (val / 255) * gh;
        ctx.fillStyle = hexAlpha(ch.col, 0.24);
        ctx.fillRect(px - colStep * 0.45, py - 0.8, Math.max(1.3, colStep * 0.9), 1.8);
      }
      // Faint envelope bar
      const yMin = gy + gh - (maxV / 255) * gh;
      const yMax = gy + gh - (minV / 255) * gh;
      ctx.fillStyle = ch.dim;
      ctx.fillRect(px - 0.5, yMin, 1, Math.max(1, yMax - yMin));
      meanPts.push([px, gy + gh - (sumV / IMG_H / 255) * gh]);
    }
    // Luminous mean parade phosphor filament
    drawPhosphorTrace(ctx, meanPts, { color: ch.col, coreColor: "#ffffff", width: 1.3, bloom: 7 });

    // Crisp recessed channel footer badge below 0 IRE line (DaVinci Resolve style)
    const tagW = 28;
    roundRect(cx0 + chW * 0.5 - tagW * 0.5, gy + gh + 3, tagW, 13, 4);
    ctx.fillStyle = "rgba(8, 11, 16, 0.88)";
    ctx.fill();
    ctx.strokeStyle = hexAlpha(ch.col, 0.45);
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = ch.col;
    ctx.font = '700 8px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ch.name, cx0 + chW * 0.5, gy + gh + 9.8);
  });
  ctx.restore();
}

function renderStage3Scope(sc) {
  const u = gU32();
  const f = gF32();
  const viewL = updateOffscreen(OFF.FB_L, offLCtx);
  updateOffscreen(OFF.FB_R, offRCtx);
  const hdr = new Float32Array(memory.buffer, basePtr + OFF.HDR, 256);

  const op = u[G.TONEMAP_OP];
  const ev = f[G.EXPOSURE_EV];
  const clahe = f[G.CLAHE_CLIP];
  const opCol = TM_COLS[op] || PAL.gold;

  drawScopeHeader(
    sc,
    `ACES / HDR GRADING · ${TM_OPS[op].toUpperCase()} (${ev >= 0 ? "+" : ""}${ev.toFixed(1)} EV) · RGB PARADE · CIEDE2000`,
    "ACES / HDR",
    opCol,
    `CLAHE ${clahe.toFixed(1)} · BILAT/GAUSS ${f[G.HDR_EDGE_RATIO].toFixed(2)}× · CLIP ${f[G.HDR_CLIP_PCT].toFixed(1)}%`,
    `ΔE00 ${f[G.HDR_CIEDE_MEAN].toFixed(2)} · ${f[G.HDR_DR_STOPS].toFixed(1)} STOPS`,
    opCol
  );

  const pad = W < 540 ? 12 : 18;
  const topY = sc.y + 46;
  const usableH = sc.h - 56;
  const gap = 14;
  const stacked = W < 740;

  const topH = Math.round(usableH * (stacked ? 0.46 : 0.52));
  const botY = topY + topH + gap;
  const botH = usableH - topH - gap;

  // Top Row: Left = Graded HDR Monitor (+ Bilateral split on wide), Right = Live DaVinci RGB Parade
  const leftW = stacked ? Math.floor((sc.w - pad * 2 - 10) * 0.48) : Math.floor((sc.w - pad * 2 - gap) * 0.52);
  const rightW = sc.w - pad * 2 - (stacked ? 10 : gap) - leftW;
  const rx = sc.x + pad + leftW + (stacked ? 10 : gap);

  if (!stacked && leftW > 360) {
    // Side-by-side Graded HDR Monitor + Bilateral vs Gaussian comparison monitor
    const mGap = 10;
    const mw = Math.floor((leftW - mGap) * 0.54);
    const bw = leftW - mGap - mw;
    const pM = fitAspectRect(sc.x + pad, topY + 12, mw, topH - 16);
    const pB = fitAspectRect(sc.x + pad + mw + mGap, topY + 12, bw, topH - 16);

    drawOpticalPlateFrame(pM, `TONE-MAPPED (${TM_OPS[op].toUpperCase()})`, `CLIP ${f[G.HDR_CLIP_PCT].toFixed(1)}%`, opCol);
    ctx.save();
    roundRect(pM.x, pM.y, pM.w, pM.h, 9);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offL, pM.x, pM.y, pM.w, pM.h);
    ctx.restore();

    drawOpticalPlateFrame(pB, "GAUSS | BILATERAL", `${f[G.HDR_EDGE_RATIO].toFixed(2)}× EDGE`, PAL.emerald);
    ctx.save();
    roundRect(pB.x, pB.y, pB.w, pB.h, 9);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offR, pB.x, pB.y, pB.w, pB.h);
    ctx.strokeStyle = opCol;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(pB.x + pB.w * 0.5, pB.y); ctx.lineTo(pB.x + pB.w * 0.5, pB.y + pB.h); ctx.stroke();
    ctx.restore();
  } else {
    const pM = fitAspectRect(sc.x + pad, topY + 10, leftW, topH - 14);
    drawOpticalPlateFrame(pM, `${TM_OPS[op].toUpperCase()} GRADE`, `${ev >= 0 ? "+" : ""}${ev.toFixed(1)} EV`, opCol);
    ctx.save();
    roundRect(pM.x, pM.y, pM.w, pM.h, 9);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offL, pM.x, pM.y, pM.w, pM.h);
    ctx.restore();
  }

  // Right Upper: Live DaVinci RGB Parade
  drawRgbParade(rx, topY, rightW, topH, viewL);

  // Bottom Row: Left = Luminous Phosphor ACES/AgX/Reinhard Tone Curve (Draggable Exposure/Knee!), Right = CIEDE2000 Swatches
  const curveW = stacked ? (sc.w - pad * 2) : Math.floor((sc.w - pad * 2 - gap) * 0.52);
  drawGlassWell(ctx, sc.x + pad, botY, curveW, botH, 10, PAL, hexAlpha(opCol, 0.34));

  const gx = sc.x + pad + 26;
  const gy = botY + 24;
  const gw = curveW - 40;
  const gh = botH - 42;
  hdrCurveRect = { x: gx, y: gy, w: gw, h: gh };

  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("HDR TONE TRANSFER CURVE (DRAG KNEE FOR EV / CLAHE)", sc.x + pad + 12, botY + 8);
  ctx.fillStyle = opCol;
  ctx.textAlign = "right";
  ctx.fillText(TM_OPS[op].toUpperCase(), sc.x + pad + curveW - 12, botY + 8);

  drawPrecisionGraticule(ctx, gx, gy, gw, gh, 8, 4);

  // Ghost curves for non-active operators
  for (let cop = 0; cop < 5; cop++) {
    if (cop === op) continue;
    ctx.strokeStyle = hexAlpha(TM_COLS[cop], 0.32);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let j = 0; j < 32; j++) {
      const px = gx + (j / 31) * gw;
      const py = gy + gh - hdr[cop * 32 + j] * (gh - 4) - 2;
      if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Active tone curve with luminous phosphor bloom
  const activePts = [];
  for (let j = 0; j < 32; j++) {
    activePts.push([gx + (j / 31) * gw, gy + gh - hdr[op * 32 + j] * (gh - 4) - 2]);
  }
  drawPhosphorTrace(ctx, activePts, { color: opCol, coreColor: "#ffffff", width: 2.3, bloom: 15, fillBottomY: gy + gh });

  // Draggable Exposure / Knee handle on curve
  const evNorm = clamp((ev + 3.0) / 6.0, 0, 1);
  const kneeIdx = clamp(Math.round(evNorm * 23 + 4), 2, 29);
  const hx = activePts[kneeIdx][0];
  const hy = activePts[kneeIdx][1];
  ctx.beginPath();
  ctx.arc(hx, hy, ptr.dragCurve || ptr.hoverCurve ? 8 : 6, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(8, 10, 15, 0.9)";
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.shadowColor = opCol;
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.shadowBlur = 0;

  const kneeTag = `${ev >= 0 ? "+" : ""}${ev.toFixed(1)}EV · C${clahe.toFixed(1)}`;
  ctx.font = '600 8.5px ui-monospace, "SF Mono", Menlo, monospace';
  const ktw = ctx.measureText(kneeTag).width + 12;
  const ktx = clamp(hx - ktw - 12, gx + 4, gx + gw - ktw - 4);
  const kty = clamp(hy - 22, gy + 4, gy + gh - 20);
  roundRect(ktx, kty, ktw, 16, 6);
  ctx.fillStyle = "rgba(8, 10, 15, 0.90)";
  ctx.fill();
  ctx.strokeStyle = hexAlpha(opCol, 0.65);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = PAL.gold;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(kneeTag, ktx + ktw * 0.5, kty + 8.5);

  // Operator color legend along bottom of curve well
  ctx.font = '500 8.5px ui-monospace, "SF Mono", Menlo, monospace';
  const stepLeg = gw / 5;
  for (let cop = 0; cop < 5; cop++) {
    ctx.fillStyle = cop === op ? TM_COLS[cop] : hexAlpha(TM_COLS[cop], 0.55);
    ctx.textAlign = "left";
    ctx.fillText(TM_SHORT[cop], gx + cop * stepLeg, botY + botH - 12);
  }
  ctx.restore();

  snapCandidates.push({ x: hx, y: hy, label: `KNEE ${ev >= 0 ? "+" : ""}${ev.toFixed(1)}EV · CLAHE ${clahe.toFixed(1)}` });

  // Bottom Right (desktop): CIEDE2000 Perceptual 8-Swatch Color Checker
  if (!stacked) {
    const swX = sc.x + pad + curveW + gap;
    const swWTotal = sc.w - pad * 2 - gap - curveW;
    drawGlassWell(ctx, swX, botY, swWTotal, botH, 10, PAL, hexAlpha(PAL.emerald, 0.25));
    ctx.save();
    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("CIEDE2000 (ΔE00) REF vs TONEMAPPED SWATCHES", swX + 12, botY + 8);
    ctx.fillStyle = PAL.emerald;
    ctx.textAlign = "right";
    ctx.fillText(`MEAN ${f[G.HDR_CIEDE_MEAN].toFixed(2)} · MAX ${f[G.HDR_CIEDE_MAX].toFixed(2)}`, swX + swWTotal - 12, botY + 8);

    const sGap = 5;
    const chipW = (swWTotal - 24 - sGap * 7) / 8;
    const sy = botY + 26;
    const sh = Math.max(28, botH - 56);
    for (let i = 0; i < 8; i++) {
      const o = 160 + i * 8;
      const cx = swX + 12 + i * (chipW + sGap);
      const rr = Math.round(hdr[o] * 255);
      const rg = Math.round(hdr[o + 1] * 255);
      const rb = Math.round(hdr[o + 2] * 255);
      const tr = Math.round(hdr[o + 3] * 255);
      const tg = Math.round(hdr[o + 4] * 255);
      const tb = Math.round(hdr[o + 5] * 255);
      const de = hdr[o + 6];

      roundRect(cx, sy, chipW, sh, 5);
      ctx.save();
      ctx.clip();
      ctx.fillStyle = `rgb(${rr},${rg},${rb})`;
      ctx.fillRect(cx, sy, chipW, Math.floor(sh * 0.5));
      ctx.fillStyle = `rgb(${tr},${tg},${tb})`;
      ctx.fillRect(cx, sy + Math.floor(sh * 0.5), chipW, Math.ceil(sh * 0.5));
      ctx.restore();
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.stroke();

      ctx.font = '600 8.5px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = PAL.ink;
      ctx.fillText(SWATCH_NAMES[i], cx + chipW * 0.5, sy + sh + 11);
      ctx.fillStyle = de < 8 ? PAL.emerald : de < 15 ? PAL.gold : PAL.accent;
      ctx.fillText(de.toFixed(1), cx + chipW * 0.5, sy + sh + 22);
    }
    ctx.restore();
  }

  return { op, ev, clahe };
}

function renderStage3Deck(dk, st, dt) {
  const knobSpecs = [
    {
      id: "exposure_ev", label: "EXPOSURE", shortLabel: "EV",
      min: -3.0, max: 3.0, step: 0.1, def: 0.0, value: st.ev, bipolar: true, color: PAL.gold,
      format: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}EV`,
      apply: (v) => wasm.set_param(9, v),
    },
    {
      id: "clahe_clip", label: "CLAHE CLIP", shortLabel: "CLAHE",
      min: 1.0, max: 8.0, step: 0.1, def: 2.5, value: st.clahe, color: PAL.cyan,
      format: (v) => v.toFixed(1),
      apply: (v) => wasm.set_param(10, v),
    },
    {
      id: "tonemap_op", label: "TONE OP", shortLabel: "OP",
      min: 0, max: 4, step: 1, def: 2, value: st.op, discrete: true, color: TM_COLS[st.op] || PAL.accent,
      format: (v) => TM_SHORT[Math.round(v)] || "ACES",
      apply: (v) => wasm.set_param(8, Math.round(v)),
    },
  ];
  const switchSpecs = [
    { id: "tm-2", label: "ACES", active: st.op === 2, color: TM_COLS[2], onClick: () => wasm.set_param(8, 2) },
    { id: "tm-3", label: "AgX", active: st.op === 3, color: TM_COLS[3], onClick: () => wasm.set_param(8, 3) },
    { id: "tm-0", label: "REINHARD", active: st.op === 0, color: TM_COLS[0], onClick: () => wasm.set_param(8, 0) },
    { id: "tm-4", label: "UNCHARTED2", active: st.op === 4, color: TM_COLS[4], onClick: () => wasm.set_param(8, 4) },
  ];
  layoutAndDrawDeck(dk, 3, "ACES / HDR", TM_COLS[st.op] || PAL.gold, knobSpecs, switchSpecs, dt);
}

// ---- Master Frame Renderer ----
function render(dt = 0.016) {
  if (!ctx || !wasm || !memory) return;
  computeLayout();
  const mode = gU32()[G.MODE];
  currentMode = mode;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1. Anodized darkroom graphite/obsidian surface with cursor-reactive sheen
  paintAnodizedSurface(ctx, W, H, PAL, lightPos.x, lightPos.y);

  // Subtle horizontal brushed-aluminum micro-grain
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.011)";
  for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 1);
  ctx.restore();

  // 2. Hero recessed optical scope well (~75% viewport)
  const sc = layout.scope;
  const dk = layout.deck;
  drawGlassWell(ctx, sc.x, sc.y, sc.w, sc.h, 14, PAL, STAGE_GLOWS[mode]);
  drawCornerReticles(sc, STAGE_GLOWS[mode]);

  // 3. Stage scope content with StageTransition optical wipe
  const wipe = transition.step(dt);
  ctx.save();
  roundRect(sc.x + 1, sc.y + 1, sc.w - 2, sc.h - 2, 13);
  ctx.clip();

  if (transition.active) {
    ctx.beginPath();
    ctx.rect(sc.x, sc.y, sc.w * wipe, sc.h);
    ctx.clip();
  }

  snapCandidates = [];
  scopeReadoutFn = null;
  loupePlates = [];
  hdrCurveRect = null;

  let stageState = null;
  if (mode === 0) stageState = renderStage0Scope(sc, dt);
  else if (mode === 1) stageState = renderStage1Scope(sc);
  else if (mode === 2) stageState = renderStage2Scope(sc);
  else stageState = renderStage3Scope(sc);

  // 4. Interactive MagneticCrosshair2D on non-loupe modes (Modes 1..3)
  const inScope = ptr.inside && !ptr.dragKnob && !ptr.dragCurve &&
    ptr.x >= sc.x && ptr.x <= sc.x + sc.w && ptr.y >= sc.y && ptr.y <= sc.y + sc.h;
  crosshair.visible = inScope && mode !== 0;
  if (crosshair.visible) {
    crosshair.update(ptr.x, ptr.y, snapCandidates, 28, dt);
    if (!crosshair.snapped && scopeReadoutFn) {
      crosshair.label = scopeReadoutFn(ptr.x, ptr.y);
    }
    const chColor = mode === 1 ? PAL.emerald : mode === 2 ? PAL.cyan : PAL.gold;
    crosshair.draw(ctx, sc, chColor);
  }
  ctx.restore();

  // Optical wipe edge glow
  if (transition.active) {
    const gx = sc.x + sc.w * wipe;
    const glow = transition.edgeGlow;
    ctx.save();
    const grad = ctx.createLinearGradient(gx - 38, 0, gx + 10, 0);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.8, hexAlpha(PAL.gold, 0.32 * glow));
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(gx - 38, sc.y + 2, 48, sc.h - 4);
    ctx.restore();
  }

  // 5. Bottom Tactile Hardware Deck
  if (mode === 0) renderStage0Deck(dk, stageState, dt);
  else if (mode === 1) renderStage1Deck(dk, stageState, dt);
  else if (mode === 2) renderStage2Deck(dk, stageState, dt);
  else renderStage3Deck(dk, stageState, dt);
}

// ---- Pointer & Keyboard Interaction ----
function hitTestKnob(x, y) {
  for (const k of hitKnobs) {
    if (Math.hypot(x - k.x, y - k.y) <= k.r) return k;
  }
  return null;
}

function hitTestSwitch(x, y) {
  for (const s of hitSwitches) {
    if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return s;
  }
  return null;
}

function inHdrCurve(x, y) {
  return hdrCurveRect && x >= hdrCurveRect.x && x <= hdrCurveRect.x + hdrCurveRect.w && y >= hdrCurveRect.y && y <= hdrCurveRect.y + hdrCurveRect.h;
}

function inLoupePlate(x, y) {
  for (const p of loupePlates) {
    if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) return true;
  }
  return false;
}

function quantizeKnob(k, rawVal) {
  const clamped = clamp(rawVal, k.min, k.max);
  if (k.discrete) return Math.round(clamped);
  const step = k.step || 0.01;
  return Number((Math.round(clamped / step) * step).toFixed(4));
}

function applyKnobValue(k, nextVal) {
  const q = quantizeKnob(k, nextVal);
  if (Math.abs(q - k.value) < 1e-6) return;
  k.apply(q);
  k.value = q;
  const norm = clamp((q - k.min) / Math.max(1e-6, k.max - k.min), 0, 1);
  const tickBucket = Math.round(norm * (k.discrete ? (k.max - k.min) : 24));
  if (tickBucket !== ptr.lastTickStep) {
    ptr.lastTickStep = tickBucket;
    audio.sculptPing(norm, 0.72);
  }
  syncDom(false);
}

function applyCurveDrag(x, y) {
  if (!hdrCurveRect || !wasm) return;
  const u = clamp((x - hdrCurveRect.x) / hdrCurveRect.w, 0, 1);
  const v = clamp(1 - (y - hdrCurveRect.y) / hdrCurveRect.h, 0, 1);
  const ev = Number((-3.0 + u * 6.0).toFixed(1));
  const clahe = Number((1.0 + v * 7.0).toFixed(1));
  wasm.set_param(9, ev);
  wasm.set_param(10, clahe);
  audio.sculptPing(u, 0.65);
  syncDom(false);
}

function updateCursorClass() {
  if (!stage) return;
  stage.classList.toggle("is-knob-drag", Boolean(ptr.dragKnob));
  stage.classList.toggle("is-knob-hover", !ptr.dragKnob && Boolean(ptr.hoverKnob));
  stage.classList.toggle("is-btn-hover", !ptr.dragKnob && !ptr.hoverKnob && Boolean(ptr.hoverSwitch));
  stage.classList.toggle("is-curve-drag", Boolean(ptr.dragCurve));
  stage.classList.toggle("is-curve-hover", !ptr.dragCurve && Boolean(ptr.hoverCurve));
  stage.classList.toggle("is-loupe-hover", !ptr.dragKnob && Boolean(ptr.hoverLoupe));
  const sc = layout.scope;
  const inScope = ptr.inside && !ptr.dragKnob && !ptr.hoverKnob && !ptr.hoverSwitch && !ptr.hoverLoupe && !ptr.hoverCurve &&
    ptr.x >= sc.x && ptr.x <= sc.x + sc.w && ptr.y >= sc.y && ptr.y <= sc.y + sc.h;
  stage.classList.toggle("is-scope-hover", inScope);
}

function bindEvents() {
  if (!stage || typeof document === "undefined") return;
  window.addEventListener("resize", resize);

  for (let i = 0; i < 4; i++) {
    const btn = $(`mode-${i}`);
    if (!btn) continue;
    btn.addEventListener("click", () => setMode(i));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); const n = (i + 1) % 4; setMode(n); $(`mode-${n}`)?.focus(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); const n = (i + 3) % 4; setMode(n); $(`mode-${n}`)?.focus(); }
    });
  }

  $("btn-sound")?.addEventListener("click", () => { audio.toggle(); syncDom(false); });
  $("btn-run")?.addEventListener("click", () => dispatch("toggle_run"));
  $("btn-step")?.addEventListener("click", () => dispatch("step"));
  $("btn-reset")?.addEventListener("click", () => dispatch("reset"));

  window.addEventListener("keydown", (e) => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key >= "1" && e.key <= "4") setMode(Number(e.key) - 1);
    else if (e.code === "Space") { e.preventDefault(); dispatch("toggle_run"); }
    else if (e.key === "s" || e.key === "S") dispatch("step");
    else if (e.key === "r" || e.key === "R") dispatch("reset");
    else if (e.key === "m" || e.key === "M") { audio.toggle(); syncDom(false); }
  });

  stage.addEventListener("pointerdown", (e) => {
    const rect = stage.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    ptr.x = x; ptr.y = y; ptr.inside = true;

    const k = hitTestKnob(x, y);
    if (k) {
      const now = performance.now();
      if (ptr.lastClickId === k.id && now - ptr.lastClickMs < 320) {
        applyKnobValue(k, k.def);
        audio.chime(0.82, 0);
        ptr.lastClickId = null;
        return;
      }
      ptr.lastClickId = k.id;
      ptr.lastClickMs = now;
      ptr.dragKnob = k;
      ptr.dragStartY = y;
      ptr.dragStartVal = k.value;
      ptr.lastTickStep = -999;
      stage.setPointerCapture?.(e.pointerId);
      updateCursorClass();
      return;
    }

    const sw = hitTestSwitch(x, y);
    if (sw) {
      sw.onClick();
      audio.sculptPing(sw.active ? 0.35 : 0.78, 0.8);
      syncDom(false);
      render(0.016);
      return;
    }

    if (currentMode === 3 && inHdrCurve(x, y)) {
      ptr.dragCurve = true;
      applyCurveDrag(x, y);
      stage.setPointerCapture?.(e.pointerId);
      updateCursorClass();
    }
  });

  stage.addEventListener("pointermove", (e) => {
    const rect = stage.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    ptr.x = x; ptr.y = y; ptr.inside = true;

    if (ptr.dragKnob) {
      const k = ptr.dragKnob;
      const dy = ptr.dragStartY - y;
      const sensitivity = (e.shiftKey ? 0.15 : 1.0) / (k.discrete ? 68 : 150);
      applyKnobValue(k, ptr.dragStartVal + dy * sensitivity * (k.max - k.min));
      updateCursorClass();
      return;
    }

    if (ptr.dragCurve) {
      applyCurveDrag(x, y);
      updateCursorClass();
      return;
    }

    ptr.hoverKnob = hitTestKnob(x, y);
    ptr.hoverSwitch = ptr.hoverKnob ? null : hitTestSwitch(x, y);
    ptr.hoverCurve = !ptr.hoverKnob && !ptr.hoverSwitch && currentMode === 3 && inHdrCurve(x, y);
    ptr.hoverLoupe = !ptr.hoverKnob && !ptr.hoverSwitch && currentMode === 0 && inLoupePlate(x, y);
    updateCursorClass();
  });

  const endDrag = () => {
    if (ptr.dragKnob || ptr.dragCurve) {
      ptr.dragKnob = null;
      ptr.dragCurve = false;
      updateCursorClass();
    }
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);
  stage.addEventListener("pointerleave", () => {
    if (!ptr.dragKnob && !ptr.dragCurve) {
      ptr.inside = false;
      ptr.hoverKnob = null;
      ptr.hoverSwitch = null;
      ptr.hoverCurve = false;
      ptr.hoverLoupe = false;
      crosshair.visible = false;
      updateCursorClass();
    }
  });

  stage.addEventListener("wheel", (e) => {
    const rect = stage.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const k = hitTestKnob(x, y);
    if (k) {
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1 : -1;
      const inc = k.discrete ? 1 : (k.step || (k.max - k.min) / 40) * (e.shiftKey ? 0.25 : 1);
      applyKnobValue(k, k.value + dir * inc);
      return;
    }
    if (currentMode === 0 && inLoupePlate(x, y)) {
      e.preventDefault();
      loupeZoom = clamp(Number((loupeZoom + (e.deltaY < 0 ? 0.25 : -0.25)).toFixed(2)), 3.0, 6.0);
      audio.sculptPing((loupeZoom - 3.0) / 3.0, 0.5);
      syncDom(false);
    }
  }, { passive: false });
}

// ---- Main Animation Loop ----
function frame(ts) {
  const dt = lastTs ? clamp((ts - lastTs) / 1000, 0.008, 0.05) : 1 / 60;
  lastTs = ts;
  lightPos = sheen.step(dt);
  if (wasm) {
    if (!reducedMotion && gU32()[G.RUN] !== 0) {
      wasm.step_studio(dt);
      if ((gU32()[G.FRAME] % 4) === 0) syncDom(false);
    }
    for (const c of counters) c.step(dt);
    render(dt);
  }
  requestAnimationFrame(frame);
}

// ---- Synchronous URL Query Parse + Global __bloodmagic Contract (Before Async WASM Fetch) ----
const initialQs = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
const initialModeParam = initialQs.get("mode");
if (initialModeParam !== null && /^[0-3]$/.test(initialModeParam)) {
  currentMode = Number(initialModeParam);
}
if (typeof window !== "undefined") {
  const initReduced = initialQs.has("reduced")
    ? initialQs.get("reduced") === "1"
    : window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || false;
  reducedMotion = Boolean(initReduced);
  document.documentElement.dataset.reducedMotion = String(reducedMotion);
  syncModeButtons(currentMode);
}

const api = {
  call: mcpCall,
  getState: buildState,
  snapshot: buildState,
  setMode,
  set_mode: setMode,
  set_scene_preset: (p) => { const r = wasm ? wasm.set_param(1, Number(p)) : 0; syncDom(false); render(0.016); return r; },
  set_canny_thresh: (lo, hi) => { const r = wasm ? wasm.set_canny_thresh(Number(lo), Number(hi)) : 0; syncDom(false); render(0.016); return r; },
  set_corner_mode: (cm) => { const r = wasm ? wasm.set_param(4, Number(cm)) : 0; syncDom(false); render(0.016); return r; },
  set_morph_op: (op) => { const r = wasm ? wasm.set_param(5, Number(op)) : 0; syncDom(false); render(0.016); return r; },
  set_outlier_pct: (pct) => { const r = wasm ? wasm.set_param(6, Number(pct)) : 0; syncDom(false); render(0.016); return r; },
  set_warp_tilt: (t) => { const r = wasm ? wasm.set_param(7, Number(t)) : 0; syncDom(false); render(0.016); return r; },
  set_tonemap_op: (op) => { const r = wasm ? wasm.set_param(8, Number(op)) : 0; syncDom(false); render(0.016); return r; },
  set_exposure_ev: (ev) => { const r = wasm ? wasm.set_param(9, Number(ev)) : 0; syncDom(false); render(0.016); return r; },
  set_clahe_clip: (c) => { const r = wasm ? wasm.set_param(10, Number(c)) : 0; syncDom(false); render(0.016); return r; },
  set_run: (r) => { const v = wasm ? wasm.set_run(Number(r)) : 0; syncDom(false); render(0.016); return v; },
  set_param: (pid, val) => { const v = wasm ? wasm.set_param(Number(pid), Number(val)) : 0; syncDom(false); render(0.016); return v; },
  setParam: (pid, val) => { const v = wasm ? wasm.set_param(Number(pid), Number(val)) : 0; syncDom(false); render(0.016); return v; },
  step: (dt) => { const v = wasm ? wasm.step_once(Number(dt) || 0.04) : 0; syncDom(false); render(0.016); return v; },
  mcp_exec: (op, arg, val) => { const v = wasm ? wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)) : 0; syncDom(false); render(0.016); return v; },
  setReducedMotion: setMotion,
  dispatch,
  get exports() { return wasm; },
};

if (typeof window !== "undefined") window.__bloodmagic = api;

async function boot() {
  resize();
  bindEvents();
  try {
    const resp = await fetch("vision_cv.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching vision_cv.wasm`);
    const buf = await resp.arrayBuffer();
    wasmBytes = buf.byteLength;
    const mod = new WebAssembly.Module(buf);
    importCount = WebAssembly.Module.imports(mod).length;
    if (importCount !== 0) throw new Error(`Expected 0 WASM imports, got ${importCount}`);
    const { instance } = await WebAssembly.instantiate(buf, {});
    wasm = instance.exports;
    memory = wasm.memory;
    exportCount = Object.keys(wasm).length;
    wasm.init_studio(8500);
    basePtr = wasm.get_base_ptr();
    snapPtr = wasm.get_snap_ptr();

    wasm.set_mode(currentMode);
    if (reducedMotion) wasm.set_run(0);

    syncDom(true);
    render(0.016);
    requestAnimationFrame(frame);
  } catch (err) {
    const el = $("err");
    if (el) {
      el.classList.add("is-visible");
      el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`;
    }
  }
}

if (typeof window !== "undefined" && typeof fetch === "function") boot();
