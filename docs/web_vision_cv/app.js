// SPDX-License-Identifier: MIT
// VISION / CV · Computer Vision, Morphology, RANSAC & DaVinci HDR Darkroom (Zero-Import Blood WASM #85)

import {
  loadImageFile,
  CameraFeed,
  gradeRgbaFrame,
  computeDaVinciScopes,
  downloadBlob,
} from "../components/vision/vision_io.js";
import {
  PAL,
  drawEdgesStage,
  drawMorphStage,
  drawRansacStage,
  drawColorHdrStage,
} from "../components/vision/davinci_scopes.js";
import { loadControls } from "../components/light/controls.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const all = (sel) => (typeof document !== "undefined" ? [...document.querySelectorAll(sel)] : []);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const signed = (v, digits = 1) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}`;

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
const SCENE_NAMES = ["Checker", "Rings", "Rot-Box", "Facade"];
const MORPH_SCENES = ["Cells", "PCB", "Gear", "Tri-Blob"];
const CORNER_MODES = ["ALL", "HARRIS", "SHI-TOM", "FAST-9"];
const MORPH_OPS = ["ERODE", "DILATE", "OPEN", "CLOSE", "GRAD"];
const TM_NAMES = ["REINHARD", "REINHARD EXT", "ACES FILMIC", "AGX FILMIC", "UNCHARTED 2"];
const TM_SHORT = ["REIN", "REIN-X", "ACES", "AgX", "UNCH2"];

const PARAM_IDS = {
  scene_preset: 1,
  canny_low: 2,
  canny_high: 3,
  corner_mode: 4,
  morph_op: 5,
  outlier_pct: 6,
  warp_tilt: 7,
  tonemap_op: 8,
  exposure_ev: 9,
  clahe_clip: 10,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Studio #85 Computer Vision & HDR snapshot.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Set mode (0=Edges, 1=Morph, 2=RANSAC, 3=Color & HDR).", inputSchema: { type: "object", properties: { mode: { type: "number" } }, required: ["mode"] } },
  { name: "set_scene_preset", description: "Set synthetic CV test scene preset (0..3).", inputSchema: { type: "object", properties: { preset: { type: "number" } }, required: ["preset"] } },
  { name: "set_canny_thresh", description: "Set Canny hysteresis thresholds {low, high}.", inputSchema: { type: "object", properties: { low: { type: "number" }, high: { type: "number" } } } },
  { name: "set_corner_mode", description: "Set corner detector overlay (0=All, 1=Harris, 2=Shi-Tomasi, 3=FAST-9).", inputSchema: { type: "object", properties: { corner_mode: { type: "number" } }, required: ["corner_mode"] } },
  { name: "set_morph_op", description: "Set morphology operator (0=Erode, 1=Dilate, 2=Open, 3=Close, 4=Gradient).", inputSchema: { type: "object", properties: { op: { type: "number" } }, required: ["op"] } },
  { name: "set_outlier_pct", description: "Set RANSAC outlier contamination ratio (0..60%).", inputSchema: { type: "object", properties: { pct: { type: "number" } }, required: ["pct"] } },
  { name: "set_warp_tilt", description: "Set projective warp tilt (0.0..0.60).", inputSchema: { type: "object", properties: { tilt: { type: "number" } }, required: ["tilt"] } },
  { name: "set_tonemap_op", description: "Set HDR tone mapper (0=Reinhard, 1=ReinhardExt, 2=ACES, 3=AgX, 4=Uncharted2).", inputSchema: { type: "object", properties: { op: { type: "number" } }, required: ["op"] } },
  { name: "set_exposure_ev", description: "Set HDR exposure compensation (-3.0..+3.0 EV).", inputSchema: { type: "object", properties: { ev: { type: "number" } }, required: ["ev"] } },
  { name: "set_clahe_clip", description: "Set CLAHE clip limit (1.0..8.0).", inputSchema: { type: "object", properties: { clip: { type: "number" } }, required: ["clip"] } },
  { name: "set_param", description: "Set parameter pid (0..10) to val.", inputSchema: { type: "object", properties: { pid: { type: "number" }, val: { type: "number" } }, required: ["pid", "val"] } },
];

const DIAL_MODES = [
  { title: "Canny High Threshold", min: 20, max: 220, step: 1, origin: 87, page: 10, unit: "thr", reading: (v) => String(Math.round(v)), format: (v) => `${Math.round(v)} / 255` },
  { title: "EDT Iso-Contour Scale", min: 1, max: 8, step: 0.5, origin: 4, page: 2, unit: "×", reading: (v) => v.toFixed(1), format: (v) => `${v.toFixed(1)}×` },
  { title: "Outlier Ratio", min: 0, max: 60, step: 1, origin: 20, page: 5, unit: "%", reading: (v) => String(Math.round(v)), format: (v) => `${Math.round(v)}%` },
  { title: "Exposure", min: -3.0, max: 3.0, step: 0.1, origin: 0.0, page: 5, unit: "EV", reading: (v) => signed(v, 1), format: (v) => `${signed(v, 1)} EV` },
];

const ui = typeof StudioUI !== "undefined" ? StudioUI : {
  initialMode: () => 0,
  damped: (v) => (t) => t,
  loadFonts: () => Promise.resolve(),
  edges: "square",
  reduced: false,
};

const cameraFeed = new CameraFeed();
let cameraState = "off";
const CAMERA_STAMP = { live: ["LIVE CAMERA", "live"], silent: ["NO PICTURE", "warn"], lost: ["CAMERA LOST", "fault"] };

// What the pictures of the camera are at this moment. An old one says how old it is.
function cameraLine(task) {
  if (cameraState === "live") return `${camFrame ? `${camFrame.width}×${camFrame.height}` : "Connecting…"} · ${task}`;
  const age = camFrame ? `${Math.floor((performance.now() - camFrame.at) / 1000)} s ago` : "";
  return cameraState === "lost" ? `Lost ${age} · Press Camera to retry` : age ? `Last picture ${age}` : "No picture yet";
}

function grabCamera() {
  const now = cameraFeed.state;
  if (now === "lost" && cameraState !== "lost") notice("The camera is gone. The charts keep its last picture.", 6000);
  cameraState = now;
  const grabbed = cameraFeed.grabFrame();
  if (grabbed) camFrame = Object.assign(grabbed, { at: performance.now() });
  return Boolean(grabbed);
}

let wasm = null;
let memory = null;
let basePtr = 0;
let snapPtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let controlsReady = false;
let ready = false;
let currentMode = 0;
let edges = ui.edges || "square";
let reducedMotion = Boolean(ui.reduced);
let dialConfiguredMode = -1;
let presetConfiguredMode = -1;
let syncingDial = false;

let wipeEnabled = true;
let wipeX = 0.5;
let savedWipeX = 0.5;
let loupeEnabled = true;
let loupeZoom = 5.0;
let showIsoRings = true;
let edtIsoScale = 4.0;
let selectedBlobId = null;

let localImage = null; // { name, width, height, rgba }
let camFrame = null;   // { rgba, width, height }
let cachedGrade = { key: "", gradedRgba: null, scopeData: null };
let cachedEdge = { key: "", dstRgba: null, scopeData: null, edgeTotal: 0, meanGrad: 0 };
let lastScopeMetrics = { clipPct: 0, meanLuma: 0 };

let lastHit = null;
let lastTs = 0;
let rafId = 0;
let noticeTimer = 0;
let wakeTimer = 0;
let clockFrame = 0;

const pointer = {
  x: -999,
  y: -999,
  inside: false,
  dragging: null,
  pid: null,
};

function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
function gU32() { return new Uint32Array(memory.buffer, basePtr, 64); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 64); }
function fbView(offBytes) { return new Uint8ClampedArray(memory.buffer, basePtr + offBytes, IMG_W * IMG_H * 4); }
function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(2).padStart(5, "0")}`;
}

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
      edges,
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
    studio: 85,
    mode,
    modeName: MODES[mode] || "edges_corners",
    frame: u[G.FRAME],
    running: u[G.RUN] !== 0,
    time: +f[G.TIME].toFixed(3),
    hash: hex32(wasm.get_hash()),
    edges,
    reducedMotion,
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    source: cameraFeed.active ? (cameraState === "live" ? "camera" : `camera ${cameraState}`) : localImage ? localImage.name : "synthetic",
    wipeX: +wipeX.toFixed(3),
    loupeZoom: +loupeZoom.toFixed(1),
    edtIsoScale: +edtIsoScale.toFixed(1),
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

// ---- Fast Edge Map for Real Local Image / Camera Frames ----
function computeLiveEdges(rgba, w, h, cannyLow, cannyHigh) {
  const n = w * h;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i << 2;
    lum[i] = (0.2126 * rgba[o] + 0.7152 * rgba[o + 1] + 0.0722 * rgba[o + 2]) / 255;
  }
  const dst = new Uint8ClampedArray(n * 4);
  const lo = clamp(cannyLow, 0.02, 0.9);
  const hi = clamp(cannyHigh, lo + 0.02, 0.95);
  let strongCnt = 0;
  let gradSum = 0;
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      const gx = -lum[idx - w - 1] + lum[idx - w + 1] - 2 * lum[idx - 1] + 2 * lum[idx + 1] - lum[idx + w - 1] + lum[idx + w + 1];
      const gy = -lum[idx - w - 1] - 2 * lum[idx - w] - lum[idx - w + 1] + lum[idx + w - 1] + 2 * lum[idx + w] + lum[idx + w + 1];
      const mag = Math.min(1, Math.hypot(gx, gy) * 0.5);
      gradSum += mag;
      const o = idx << 2;
      if (mag >= hi) {
        dst[o] = 255; dst[o + 1] = 113; dst[o + 2] = 61; dst[o + 3] = 255;
        strongCnt++;
      } else if (mag >= lo) {
        dst[o] = 156; dst[o + 1] = 203; dst[o + 2] = 219; dst[o + 3] = 255;
        strongCnt++;
      } else {
        const bg = (lum[idx] * 26) | 0;
        dst[o] = bg; dst[o + 1] = bg + 2; dst[o + 2] = bg + 4; dst[o + 3] = 255;
      }
    }
  }
  return { dstRgba: dst, edgeTotal: strongCnt, meanGrad: gradSum / Math.max(1, n) };
}

function getScaledEdtField(dstRgba) {
  const n = IMG_W * IMG_H;
  const field = new Float32Array(n);
  const scale = edtIsoScale / 4.0;
  for (let i = 0; i < n; i++) {
    const o = i << 2;
    const r = dstRgba[o];
    const g = dstRgba[o + 1];
    const b = dstRgba[o + 2];
    if (r <= 11 && g <= 12 && b <= 16) {
      field[i] = 0;
    } else {
      const rf = r / 255;
      const gf = g / 255;
      field[i] = clamp((rf > 0.06 ? (rf + 0.35) / 2.2 : gf / 1.6) * scale, 0, 1);
    }
  }
  return field;
}

// ---- Notice & Focus / Inspector Helpers ----
function notice(text = "", ms = 3600) {
  const el = $("notice");
  if (!el) return;
  clearTimeout(noticeTimer);
  el.textContent = text;
  el.hidden = !text;
  if (text && ms > 0) noticeTimer = setTimeout(() => { el.hidden = true; }, ms);
}

function wakeClean() {
  if (!document.body.classList.contains("clean")) return;
  document.body.classList.add("wake");
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(() => document.body.classList.remove("wake"), 1400);
}

function setClean(on) {
  document.body.classList.toggle("clean", on);
  const btn = $("clean");
  if (btn) {
    btn.setAttribute("aria-pressed", String(on));
    btn.title = on ? "Show controls (F)" : "Focus / Clean view (F)";
  }
  wakeClean();
  render(0.016);
}

function setInspector(open) {
  const aside = $("inspector");
  if (aside) aside.hidden = !open;
  $("toggle")?.setAttribute("aria-pressed", String(open));
  render(0.016);
}

// ---- Primary <bm-light-dial> Sync ----
function getDialValueForMode(mode) {
  if (!wasm) return DIAL_MODES[mode].origin;
  const f = gF32();
  if (mode === 0) return clamp(Math.round(f[G.CANNY_HIGH] * 255), 20, 220);
  if (mode === 1) return clamp(edtIsoScale, 1, 8);
  if (mode === 2) return clamp(Math.round(f[G.OUTLIER_PCT]), 0, 60);
  return clamp(Number(f[G.EXPOSURE_EV].toFixed(1)), -3.0, 3.0);
}

function configureDialForMode(mode) {
  const cfg = DIAL_MODES[mode] || DIAL_MODES[0];
  const titleEl = $("dial-title");
  if (titleEl) titleEl.textContent = cfg.title;
  const dial = $("primary-dial");
  if (!dial) return;
  const val = clamp(getDialValueForMode(mode), cfg.min, cfg.max);
  syncingDial = true;
  try {
    dial.configure({
      min: cfg.min,
      max: cfg.max,
      step: cfg.step,
      origin: cfg.origin,
      value: val,
      page: cfg.page,
      format: cfg.format,
      label: cfg.title,
    });
    dial.reading = cfg.reading;
    dial.unit = cfg.unit;
    dialConfiguredMode = mode;
  } catch {}
  syncingDial = false;
  updateDialButtons();
}

function syncDialValue() {
  if (dialConfiguredMode !== currentMode) {
    configureDialForMode(currentMode);
    return;
  }
  const dial = $("primary-dial");
  if (!dial) return;
  const cfg = DIAL_MODES[currentMode];
  const val = clamp(getDialValueForMode(currentMode), cfg.min, cfg.max);
  if (Math.abs(dial.value - val) > 1e-4) {
    syncingDial = true;
    dial.value = val;
    syncingDial = false;
  }
  updateDialButtons();
}

function updateDialButtons() {
  const dial = $("primary-dial");
  if (!dial) return;
  const cfg = DIAL_MODES[currentMode];
  const down = $("dial-down");
  const up = $("dial-up");
  if (down) down.disabled = dial.value <= cfg.min + 1e-6;
  if (up) up.disabled = dial.value >= cfg.max - 1e-6;
}

function setCanny8Bit(lo8, hi8) {
  if (!wasm) return;
  const lo = clamp(lo8 / 255, 0.03, 0.50);
  const hi = clamp(Math.max(hi8 / 255, lo + 0.04), 0.08, 0.86);
  wasm.set_canny_thresh(lo, hi);
}

function applyDialValue(v) {
  const cfg = DIAL_MODES[currentMode];
  const val = clamp(Number(v), cfg.min, cfg.max);
  if (currentMode === 0 && wasm) {
    const lo8 = Math.min(val - 10, Math.round(gF32()[G.CANNY_LOW] * 255));
    setCanny8Bit(lo8, val);
  } else if (currentMode === 1) {
    edtIsoScale = val;
  } else if (currentMode === 2 && wasm) {
    wasm.set_param(PARAM_IDS.outlier_pct, Math.round(val));
  } else if (currentMode === 3 && wasm) {
    wasm.set_param(PARAM_IDS.exposure_ev, val);
  }
  updateDialButtons();
  syncUi();
  render(0.016);
}

// ---- Header Scene/Preset Select Sync ----
function populatePresetSelect(mode) {
  const sel = $("preset");
  if (!sel || presetConfiguredMode === mode) return;
  presetConfiguredMode = mode;
  const names = mode === 1 ? MORPH_SCENES : SCENE_NAMES;
  const opts = names.map((label, idx) => {
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = label;
    return opt;
  });
  const loc = document.createElement("option");
  loc.value = "local";
  loc.textContent = localImage ? `Image: ${localImage.name.slice(0, 12)}` : "Local Image";
  loc.hidden = !localImage;
  opts.push(loc);

  const cam = document.createElement("option");
  cam.value = "camera";
  cam.textContent = "Live Camera";
  cam.hidden = !cameraFeed.active;
  opts.push(cam);

  sel.replaceChildren(...opts);
}

async function applyPresetSelect(val) {
  if (!wasm) return;
  if (val === "local" || val === "camera") return;
  if (cameraFeed.active) {
    await cameraFeed.toggle();
    camFrame = null;
  }
  localImage = null;
  cachedGrade.key = "";
  cachedEdge.key = "";
  const idx = clamp(parseInt(val, 10) || 0, 0, 3);
  wasm.set_param(PARAM_IDS.scene_preset, idx);
  selectedBlobId = null;
  syncUi();
  render(0.016);
}

// ---- DOM & Telemetry Sync ----
function setRangeFill(input, text) {
  if (!input) return;
  const min = Number(input.min);
  const max = Number(input.max);
  const val = Number(input.value);
  const pct = max > min ? clamp(((val - min) / (max - min)) * 100, 0, 100) : 0;
  input.style.setProperty("--at", `${pct}%`);
  const out = document.querySelector(`output[for="${input.id}"]`);
  if (out) out.textContent = text;
}

function setIcon(btnId, symbol) {
  const use = $(btnId)?.querySelector("use");
  if (use) use.setAttribute("href", `#i-${symbol}`);
}

function setReadout(id, text, tone = "") {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = tone;
}

function setFooterCell(id, text, tone = "") {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = `cv-v${tone ? ` ${tone}` : ""}`;
}

function findSelectedBlob(u) {
  const nb = Math.min(24, u[G.BLOBS_STORED]);
  const blobsU = new Uint32Array(memory.buffer, basePtr + OFF.BLOBS, 24 * 6);
  const blobsF = new Float32Array(memory.buffer, basePtr + OFF.BLOBS, 24 * 6);
  let fallback = null;
  for (let i = 0; i < nb; i++) {
    const id = blobsU[i * 6];
    const area = blobsU[i * 6 + 1];
    if (!area) continue;
    const item = { id, area, cx: blobsF[i * 6 + 2], cy: blobsF[i * 6 + 3], edtMax: blobsF[i * 6 + 4] };
    if (!fallback) fallback = item;
    if (selectedBlobId === id) return item;
  }
  return fallback;
}

function syncUi() {
  if (!wasm || typeof document === "undefined") return;
  const u = gU32();
  const f = gF32();
  const mode = u[G.MODE];
  currentMode = mode;
  const running = u[G.RUN] !== 0 && !reducedMotion;

  for (let i = 0; i < 4; i++) {
    const tab = $(`mode-${i}`);
    if (tab) {
      tab.setAttribute("aria-current", String(i === mode));
      tab.classList.toggle("is-active", i === mode);
    }
    const panel = $(`panel-${i}`);
    if (panel) panel.hidden = i !== mode;
  }

  populatePresetSelect(mode);
  syncDialValue();

  // Header Camera & Preset state
  const camBtn = $("camera");
  if (camBtn) {
    camBtn.setAttribute("aria-pressed", String(cameraFeed.active));
    camBtn.title = cameraFeed.active && cameraState === "lost" ? "Try the camera again (C)" : cameraFeed.active ? "Stop live camera (C)" : "Toggle live camera (C)";
  }
  const presetSel = $("preset");
  if (presetSel) {
    const locOpt = presetSel.querySelector('[value="local"]');
    if (locOpt) {
      locOpt.hidden = !localImage;
      if (localImage) locOpt.textContent = `Image: ${localImage.name.slice(0, 12)}`;
    }
    const camOpt = presetSel.querySelector('[value="camera"]');
    if (camOpt) camOpt.hidden = !cameraFeed.active;
    if (cameraFeed.active) presetSel.value = "camera";
    else if (localImage) presetSel.value = "local";
    else presetSel.value = String(clamp(u[G.SCENE_PRESET], 0, 3));
  }

  // Stage utility tools
  $("wipe-btn")?.setAttribute("aria-pressed", String(wipeEnabled));
  $("loupe-btn")?.setAttribute("aria-pressed", String(loupeEnabled));
  const wipeAllowed = mode !== 2;
  if ($("wipe-btn")) $("wipe-btn").disabled = !wipeAllowed;
  if ($("loupe-btn")) $("loupe-btn").disabled = mode === 2;

  // Footer transport & clock
  const playBtn = $("play");
  if (playBtn) {
    const label = running ? "Pause" : "Play";
    setIcon("play", running ? "pause" : "play");
    playBtn.setAttribute("aria-label", label);
    playBtn.title = `${label} (Space)`;
  }
  const clockEl = $("clock");
  if (clockEl) clockEl.textContent = formatClock(f[G.TIME]);

  const metaKb = Math.round(wasmBytes / 1024);
  const srcDims = cameraFeed.active && camFrame
    ? `${camFrame.width}×${camFrame.height} CAM`
    : localImage
      ? `${localImage.width}×${localImage.height} IMG`
      : `${IMG_W}×${IMG_H} PLATE`;
  const capEl = $("capture-rate");
  if (capEl) capEl.textContent = `${srcDims} · ${importCount} IMP · ${metaKb} KB`;
  const helpWasm = $("help-wasm");
  if (helpWasm) helpWasm.textContent = `vision_cv.wasm · ${importCount} IMP · ${metaKb} KB`;

  // Footer 4-cell live telemetry strip
  const edgeCount = (mode === 0 && (cameraFeed.active || localImage) && cachedEdge.dstRgba)
    ? cachedEdge.edgeTotal
    : u[G.EDGE_TOTAL];
  setFooterCell("f-edges", `${edgeCount} px`, "info");
  setFooterCell("f-blobs", `${u[G.CCL_BLOBS]}`, u[G.CCL_BLOBS] > 0 ? "ok" : "warn");
  setFooterCell("f-reproj", `${f[G.RANSAC_REPROJ].toFixed(2)} px`, f[G.RANSAC_REPROJ] < 1.2 ? "ok" : "warn");
  setFooterCell("f-de", `ΔE ${f[G.HDR_CIEDE_MEAN].toFixed(2)}`, f[G.HDR_CIEDE_MEAN] < 8 ? "ok" : "warn");

  const eyebrow = $("hero-eyebrow");
  const metric = $("hero-metric");
  const stamp = $("hero-stamp");
  const srcLabel = $("source-label");
  const detail = $("detail");
  const liveMedia = cameraFeed.active || Boolean(localImage);

  if (mode === 0) {
    const lo8 = Math.round(f[G.CANNY_LOW] * 255);
    const hi8 = Math.round(f[G.CANNY_HIGH] * 255);
    const cmode = u[G.CORNER_MODE];
    const totalKps = u[G.KP_HARRIS] + u[G.KP_SHITOMASI] + u[G.KP_FAST9];
    const meanGrad = (liveMedia && cachedEdge.dstRgba) ? cachedEdge.meanGrad : f[G.EDGE_MEAN_GRAD];

    if (eyebrow) eyebrow.textContent = "01 / CANNY HYSTERESIS · HARRIS · FAST-9";
    if (metric) metric.textContent = `${edgeCount} EDGES`;
    if (stamp) {
      if (cameraFeed.active) [stamp.textContent, stamp.dataset.tone] = CAMERA_STAMP[cameraState] || CAMERA_STAMP.live;
      else if (localImage) { stamp.textContent = "LOCAL IMAGE"; stamp.dataset.tone = "live"; }
      else { stamp.textContent = "HYSTERESIS OK"; stamp.dataset.tone = "ok"; }
    }
    if (srcLabel) {
      srcLabel.textContent = cameraFeed.active
        ? `${cameraState === "live" ? "Live Webcam" : "Webcam"} · ${cameraLine("Drag A/B Wipe")}`
        : localImage
          ? `Local Image · ${localImage.name} (${localImage.width}×${localImage.height}) · Wheel Loupe`
          : `${SCENE_NAMES[u[G.SCENE_PRESET]] || "Checker"} Synthetic Plate · Drag A/B Wipe · Wheel Loupe`;
    }
    if (detail) detail.textContent = `LO ${lo8} · HI ${hi8} · ${CORNER_MODES[cmode] || "ALL"} · LOUPE ${loupeZoom.toFixed(1)}×`;

    for (const b of all("[data-corner]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.corner) === cmode));
    }
    const sLo = $("cv-canny-low");
    if (sLo) { sLo.value = String(clamp(lo8, 8, 130)); setRangeFill(sLo, String(lo8)); }
    const sHi = $("cv-canny-high");
    if (sHi) { sHi.value = String(clamp(hi8, 20, 220)); setRangeFill(sHi, String(hi8)); }

    setReadout("r0-strong", `${u[G.EDGE_STRONG]} px`, "info");
    setReadout("r0-kps", `${totalKps} pts`, "ok");
    setReadout("r0-grad", meanGrad.toFixed(3));
    setReadout("r0-prom", `${u[G.EDGE_WEAK_PROM]} px`, "warn");
  } else if (mode === 1) {
    const mop = u[G.MORPH_OP];
    const blobs = u[G.CCL_BLOBS];
    const selBlob = findSelectedBlob(u);

    if (eyebrow) eyebrow.textContent = "02 / OTSU · MORPHOLOGY · CCL · EDT";
    if (metric) metric.textContent = `${blobs} ${blobs === 1 ? "BLOB" : "BLOBS"}`;
    if (stamp) {
      stamp.textContent = showIsoRings ? "EDT LOCKED" : "ISO OFF";
      stamp.dataset.tone = showIsoRings ? "ok" : "warn";
    }
    if (srcLabel) {
      srcLabel.textContent = `${MORPH_SCENES[u[G.SCENE_PRESET]] || "Cells"} · ${MORPH_OPS[mop] || "OPEN"} · Click Blob to Inspect`;
    }
    if (detail) {
      detail.textContent = selBlob
        ? `BLOB #${selBlob.id} · ${selBlob.area}px · (${selBlob.cx.toFixed(1)},${selBlob.cy.toFixed(1)}) · EDT ${selBlob.edtMax.toFixed(2)}`
        : `OTSU ${u[G.OTSU_THRESH]} · ISO ${edtIsoScale.toFixed(1)}×`;
    }

    for (const b of all("[data-morph]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.morph) === mop));
    }
    $("morph-iso")?.setAttribute("aria-pressed", String(showIsoRings));

    setReadout("r1-otsu", `${u[G.OTSU_THRESH]} / 255`, "info");
    setReadout("r1-blobs", `${blobs}`, "ok");
    setReadout("r1-largest", `${u[G.CCL_LARGEST]} px`);
    setReadout("r1-edt", `${f[G.EDT_MAX].toFixed(2)} px`, "ok");
  } else if (mode === 2) {
    const inliers = u[G.RANSAC_INLIERS];
    const outliers = u[G.RANSAC_OUTLIERS];
    const total = Math.max(1, u[G.RANSAC_TOTAL]);
    const inlierPct = Math.round((inliers / total) * 100);
    const outPct = Math.round(f[G.OUTLIER_PCT]);
    const tilt = f[G.WARP_TILT];
    const reproj = f[G.RANSAC_REPROJ];

    if (eyebrow) eyebrow.textContent = "03 / RANSAC HOMOGRAPHY · PHASE CORRELATION";
    if (metric) metric.textContent = `${reproj.toFixed(2)} px ERR`;
    if (stamp) {
      stamp.textContent = `INLIERS ${inlierPct}%`;
      stamp.dataset.tone = inlierPct >= 65 ? "ok" : inlierPct >= 45 ? "warn" : "fault";
    }
    if (srcLabel) {
      srcLabel.textContent = `${SCENE_NAMES[u[G.SCENE_PRESET]] || "Checker"} · Hartley-DLT 3×3 Homography · 2D FFT Phase Peak`;
    }
    if (detail) {
      detail.textContent = `Δ(${signed(f[G.PHASE_DX], 2)}, ${signed(f[G.PHASE_DY], 2)}) · PEAK ${f[G.PHASE_PEAK].toFixed(3)}`;
    }

    const sOut = $("cv-outlier");
    if (sOut) { sOut.value = String(clamp(outPct, 0, 60)); setRangeFill(sOut, `${outPct}%`); }
    const sTilt = $("cv-tilt");
    if (sTilt) { sTilt.value = String(tilt); setRangeFill(sTilt, tilt.toFixed(2)); }

    setReadout("r2-inliers", `${inliers} / ${total}`, "ok");
    setReadout("r2-outliers", `${outliers}`, outliers > 12 ? "fault" : "warn");
    setReadout("r2-reproj", `${reproj.toFixed(3)} px`, reproj < 1.2 ? "ok" : "warn");
    setReadout("r2-phase", `${signed(f[G.PHASE_DX], 2)}, ${signed(f[G.PHASE_DY], 2)}`, "info");
  } else {
    const op = u[G.TONEMAP_OP];
    const ev = f[G.EXPOSURE_EV];
    const clahe = f[G.CLAHE_CLIP];
    const ciede = f[G.HDR_CIEDE_MEAN];
    const clipPct = liveMedia ? lastScopeMetrics.clipPct : f[G.HDR_CLIP_PCT];

    if (eyebrow) eyebrow.textContent = "04 / DAVINCI RGB PARADE · HDR TONE MAPPING";
    if (metric) metric.textContent = `ΔE ${ciede.toFixed(2)}`;
    if (stamp) {
      if (cameraFeed.active) [stamp.textContent, stamp.dataset.tone] = CAMERA_STAMP[cameraState] || CAMERA_STAMP.live;
      else if (localImage) { stamp.textContent = `${TM_SHORT[op]} · IMAGE`; stamp.dataset.tone = "live"; }
      else { stamp.textContent = TM_NAMES[op] || "ACES FILMIC"; stamp.dataset.tone = "ok"; }
    }
    if (srcLabel) {
      srcLabel.textContent = cameraFeed.active
        ? `${cameraState === "live" ? "Live Camera" : "Camera"} · ${cameraLine("Real-Time RGB Parade & Vectorscope")}`
        : localImage
          ? `Local Image · ${localImage.name} (${localImage.width}×${localImage.height}) · Drag Wipe or Tone Curve`
          : `HDR Synthetic Plate · ${TM_NAMES[op]} · Drag A/B Wipe or Tone Curve`;
    }
    if (detail) detail.textContent = `${signed(ev, 1)} EV · CLAHE ${clahe.toFixed(1)} · CLIP ${clipPct.toFixed(1)}%`;

    for (const b of all("[data-tonemap]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.tonemap) === op));
    }
    const sEv = $("cv-ev");
    if (sEv) { sEv.value = String(ev); setRangeFill(sEv, `${signed(ev, 1)} EV`); }
    const sClahe = $("cv-clahe");
    if (sClahe) { sClahe.value = String(clahe); setRangeFill(sClahe, clahe.toFixed(1)); }

    setReadout("r3-ciede", `${ciede.toFixed(2)} ΔE`, ciede < 8 ? "ok" : "warn");
    setReadout("r3-dr", `${f[G.HDR_DR_STOPS].toFixed(1)} EV`, "info");
    setReadout("r3-edge", `${f[G.HDR_EDGE_RATIO].toFixed(2)}×`, "ok");
    setReadout("r3-clip", `${clipPct.toFixed(1)}%`, clipPct > 2.5 ? "fault" : "ok");
  }
}

// ---- Stage State Builders ----
function getActiveWipe() {
  return wipeEnabled ? wipeX : 0.08;
}

function getActivePointer(exportMode = false) {
  if (exportMode || !loupeEnabled || pointer.dragging) return null;
  return pointer.inside ? pointer : null;
}

function buildEdgesState(exportMode = false) {
  const u = gU32();
  const f = gF32();
  const cannyLow = f[G.CANNY_LOW];
  const cannyHigh = f[G.CANNY_HIGH];
  const activeMedia = cameraFeed.active ? camFrame : localImage;

  if (activeMedia && activeMedia.rgba) {
    const key = cameraFeed.active
      ? `cam:${u[G.FRAME]}:${cannyLow.toFixed(2)}:${cannyHigh.toFixed(2)}`
      : `img:${activeMedia.name}:${cannyLow.toFixed(2)}:${cannyHigh.toFixed(2)}`;
    if (cachedEdge.key !== key) {
      const res = computeLiveEdges(activeMedia.rgba, activeMedia.width, activeMedia.height, cannyLow, cannyHigh);
      const scopeData = computeDaVinciScopes(activeMedia.rgba, activeMedia.width, activeMedia.height, 96, 48);
      cachedEdge = { key, dstRgba: res.dstRgba, scopeData, edgeTotal: res.edgeTotal, meanGrad: res.meanGrad };
    }
    return {
      srcRgba: activeMedia.rgba,
      dstRgba: cachedEdge.dstRgba,
      width: activeMedia.width,
      height: activeMedia.height,
      wipeX: getActiveWipe(),
      cannyLow,
      cannyHigh,
      keypoints: [],
      edgeTotal: cachedEdge.edgeTotal,
      meanGrad: cachedEdge.meanGrad,
      sceneName: cameraFeed.active ? (cameraState === "live" ? "LIVE CAMERA" : "LAST PICTURE") : activeMedia.name.slice(0, 18),
      loupeZoom,
      scopeData: cachedEdge.scopeData,
      pointer: getActivePointer(exportMode),
    };
  }

  return {
    srcRgba: fbView(OFF.FB_L),
    dstRgba: fbView(OFF.FB_R),
    width: IMG_W,
    height: IMG_H,
    wipeX: getActiveWipe(),
    cannyLow,
    cannyHigh,
    kps: new Uint32Array(memory.buffer, basePtr + OFF.KPS, 64 * 4),
    kpCount: Math.min(64, u[G.KP_STORED]),
    edgeTotal: u[G.EDGE_TOTAL],
    meanGrad: f[G.EDGE_MEAN_GRAD],
    sceneName: (SCENE_NAMES[u[G.SCENE_PRESET]] || "Checker").toUpperCase(),
    loupeZoom,
    pointer: getActivePointer(exportMode),
  };
}

function buildMorphState(exportMode = false) {
  const u = gU32();
  const f = gF32();
  const dstRgba = fbView(OFF.FB_R);
  return {
    srcRgba: fbView(OFF.FB_L),
    dstRgba,
    width: IMG_W,
    height: IMG_H,
    wipeX: getActiveWipe(),
    otsuThresh: u[G.OTSU_THRESH],
    otsuVar: f[G.OTSU_VAR],
    morphOp: u[G.MORPH_OP],
    morphOpName: MORPH_OPS[u[G.MORPH_OP]] || "OPEN",
    edtMax: f[G.EDT_MAX],
    showIsoRings,
    edtField: Math.abs(edtIsoScale - 4.0) > 1e-3 ? getScaledEdtField(dstRgba) : null,
    blobsU: new Uint32Array(memory.buffer, basePtr + OFF.BLOBS, 24 * 6),
    blobsF: new Float32Array(memory.buffer, basePtr + OFF.BLOBS, 24 * 6),
    blobCount: Math.min(24, u[G.BLOBS_STORED]),
    selectedBlobId,
    pointer: exportMode ? null : (pointer.inside ? pointer : null),
  };
}

function buildRansacState() {
  const u = gU32();
  const f = gF32();
  return {
    srcRgba: fbView(OFF.FB_L),
    dstRgba: fbView(OFF.FB_R),
    width: IMG_W,
    height: IMG_H,
    matches: new Float32Array(memory.buffer, basePtr + OFF.MATCH, 40 * 6),
    homog: new Float32Array(memory.buffer, basePtr + OFF.HOMOG, 27),
    phase: new Float32Array(memory.buffer, basePtr + OFF.PHASE, 256),
    inliers: u[G.RANSAC_INLIERS],
    totalMatches: u[G.RANSAC_TOTAL],
    outlierPct: Math.round(f[G.OUTLIER_PCT]),
    reprojErr: f[G.RANSAC_REPROJ],
    phaseDx: f[G.PHASE_DX],
    phaseDy: f[G.PHASE_DY],
    phasePeak: f[G.PHASE_PEAK],
  };
}

function buildColorHdrState(exportMode = false) {
  const u = gU32();
  const f = gF32();
  const operator = u[G.TONEMAP_OP];
  const exposureEv = f[G.EXPOSURE_EV];
  const claheClip = f[G.CLAHE_CLIP];
  const hdr = new Float32Array(memory.buffer, basePtr + OFF.HDR, 256);
  const activeMedia = cameraFeed.active ? camFrame : localImage;

  if (activeMedia && activeMedia.rgba) {
    const key = cameraFeed.active
      ? `cam:${clockFrame}:${operator}:${exposureEv.toFixed(2)}:${claheClip.toFixed(2)}`
      : `img:${activeMedia.name}:${operator}:${exposureEv.toFixed(2)}:${claheClip.toFixed(2)}`;
    if (cachedGrade.key !== key) {
      const gradedRgba = gradeRgbaFrame(activeMedia.rgba, activeMedia.width, activeMedia.height, {
        operator,
        exposureEv,
        claheClip,
      });
      const scopeData = computeDaVinciScopes(gradedRgba, activeMedia.width, activeMedia.height, 96, 48);
      lastScopeMetrics = { clipPct: scopeData.clipPct, meanLuma: scopeData.meanLuma };
      cachedGrade = { key, gradedRgba, scopeData };
    }
    return {
      srcRgba: activeMedia.rgba,
      gradedRgba: cachedGrade.gradedRgba,
      scopeData: cachedGrade.scopeData,
      width: activeMedia.width,
      height: activeMedia.height,
      operator,
      exposureEv,
      claheClip,
      wipeX: getActiveWipe(),
      hdr,
      ciedeMean: f[G.HDR_CIEDE_MEAN],
      sourceName: cameraFeed.active ? (cameraState === "live" ? "LIVE CAMERA" : "LAST PICTURE") : activeMedia.name,
      loupeZoom,
      pointer: getActivePointer(exportMode),
    };
  }

  const fbL = fbView(OFF.FB_L);
  const fbR = fbView(OFF.FB_R);
  return {
    srcRgba: fbR,
    gradedRgba: fbL,
    width: IMG_W,
    height: IMG_H,
    operator,
    exposureEv,
    claheClip,
    wipeX: getActiveWipe(),
    hdr,
    ciedeMean: f[G.HDR_CIEDE_MEAN],
    sourceName: (SCENE_NAMES[u[G.SCENE_PRESET]] || "Checker").toUpperCase(),
    loupeZoom,
    pointer: getActivePointer(exportMode),
  };
}

// ---- Canvas 60 FPS Renderer ----
function sizeCanvas(canvas) {
  if (!canvas) return null;
  const w = Math.max(1, Math.round(canvas.clientWidth));
  const h = Math.max(1, Math.round(canvas.clientHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function render() {
  if (!wasm || typeof document === "undefined") return;
  const scopeCanvas = $("scope");
  const scoped = sizeCanvas(scopeCanvas);
  if (!scoped) return;

  const mode = gU32()[G.MODE];
  currentMode = mode;

  if (mode === 0) lastHit = drawEdgesStage(scoped.ctx, scoped.w, scoped.h, buildEdgesState(false));
  else if (mode === 1) lastHit = drawMorphStage(scoped.ctx, scoped.w, scoped.h, buildMorphState(false));
  else if (mode === 2) lastHit = drawRansacStage(scoped.ctx, scoped.w, scoped.h, buildRansacState());
  else lastHit = drawColorHdrStage(scoped.ctx, scoped.w, scoped.h, buildColorHdrState(false));
}

function tick(ts) {
  rafId = requestAnimationFrame(tick);
  if (document.hidden) { lastTs = ts; return; }
  const dt = lastTs ? clamp((ts - lastTs) / 1000, 0.004, 0.05) : 1 / 60;
  lastTs = ts;

  if (wasm) {
    const u = gU32();
    const running = !reducedMotion && u[G.RUN] !== 0;
    if (cameraFeed.active) {
      if (grabCamera()) {
        cachedGrade.key = "";
        cachedEdge.key = "";
      }
    }
    if (running) {
      wasm.step_studio(dt);
    }
    if ((running || cameraFeed.active) && (++clockFrame % 4) === 0) {
      syncUi();
    }
    render();
  }
}

// ---- Studio Control & MCP Bridge API ----
function setEdges(shape) {
  edges = ["square", "chamfered", "rounded"].includes(shape) ? shape : "square";
  if (typeof document !== "undefined") document.documentElement.dataset.edges = edges;
  return edges;
}

function setReducedMotion(on) {
  reducedMotion = Boolean(on);
  if (typeof document !== "undefined") document.documentElement.dataset.reducedMotion = String(reducedMotion);
  const dial = $("primary-dial");
  if (dial && reducedMotion) {
    dial.setAttribute("quiet", "");
    $("quiet")?.setAttribute("aria-pressed", "true");
  }
  if (reducedMotion && wasm) wasm.set_run(0);
  syncUi();
  return reducedMotion;
}

function resolveParamId(k) {
  if (typeof k === "number" && Number.isFinite(k)) return Math.round(k);
  const key = String(k || "").toLowerCase();
  return Object.prototype.hasOwnProperty.call(PARAM_IDS, key) ? PARAM_IDS[key] : -1;
}

function setParam(id, value) {
  if (!wasm) return 0;
  const pid = resolveParamId(id);
  if (pid < 0) return 0;
  const res = wasm.set_param(pid, Number(value));
  syncUi();
  render();
  return res;
}

function setMode(m) {
  const idx = typeof m === "number"
    ? clamp(Math.round(m), 0, 3)
    : Math.max(0, MODES.indexOf(String(m || "").toLowerCase()));
  currentMode = idx;
  if (!wasm) return idx;
  wasm.set_mode(idx);
  currentMode = gU32()[G.MODE];
  configureDialForMode(currentMode);
  syncUi();
  render();
  return currentMode;
}

function step(dt) {
  if (!wasm) return 0;
  const v = wasm.step_once(Number(dt) || 0.04);
  syncUi();
  render();
  return v;
}

async function resetStudio() {
  if (!wasm) return;
  const keepMode = gU32()[G.MODE];
  if (cameraFeed.active) {
    await cameraFeed.toggle();
    camFrame = null;
  }
  localImage = null;
  cachedGrade.key = "";
  cachedEdge.key = "";
  wasm.init_studio(8500);
  wasm.set_mode(keepMode);
  if (reducedMotion) wasm.set_run(0);
  wipeEnabled = true;
  wipeX = 0.5;
  savedWipeX = 0.5;
  loupeEnabled = true;
  loupeZoom = 5.0;
  showIsoRings = true;
  edtIsoScale = 4.0;
  selectedBlobId = null;
  configureDialForMode(keepMode);
  syncUi();
  render();
}

function dispatch(action, payload) {
  if (!wasm) return buildState();
  const u = gU32();
  if (action === "mode") { setMode(Number(payload) || 0); return buildState(); }
  if (action === "toggle_run") wasm.set_run(u[G.RUN] ? 0 : 1);
  else if (action === "run") wasm.set_run(payload ? 1 : 0);
  else if (action === "step") { wasm.step_once(Number(payload) || 0.04); wasm.set_run(0); }
  else if (action === "reset") { resetStudio(); return buildState(); }
  syncUi();
  render();
  return buildState();
}

function callTool(name, args) {
  return callMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args || {} } });
}

function callMcp(reqInput) {
  if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "WASM not loaded" } };
  let req;
  try { req = typeof reqInput === "string" ? JSON.parse(reqInput) : reqInput; }
  catch { return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }; }
  const id = req && req.id !== undefined ? req.id : 1;
  const method = req && req.method ? req.method : "";

  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        serverInfo: { name: "web_vision_cv", version: "3.0.0" },
        capabilities: { tools: {} },
      },
    };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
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
    syncUi();
    render();
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}` } };
}

function attachWasm(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  wasmBytes = bytes.byteLength;
  const mod = new WebAssembly.Module(bytes);
  importCount = WebAssembly.Module.imports(mod).length;
  if (importCount !== 0) throw new Error(`Expected 0 WASM imports, got ${importCount}`);
  exportCount = WebAssembly.Module.exports(mod).length;
  const inst = new WebAssembly.Instance(mod, {});
  wasm = inst.exports;
  memory = wasm.memory;
  wasm.init_studio(8500);
  basePtr = wasm.get_base_ptr();
  snapPtr = wasm.get_snap_ptr();
  return buildState();
}

// ---- Interactive Canvas Gestures ----
function inRect(x, y, r) {
  return Boolean(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

function nearWipe(x, y) {
  if (!lastHit?.plateRect || !Number.isFinite(lastHit.wipeXPx)) return false;
  return y >= lastHit.plateRect.y && y <= lastHit.plateRect.y + lastHit.plateRect.h && Math.abs(x - lastHit.wipeXPx) <= 14;
}

function hitBlobBox(x, y) {
  if (currentMode !== 1 || !Array.isArray(lastHit?.blobBoxes)) return null;
  return lastHit.blobBoxes.find((b) => inRect(x, y, b)) || null;
}

function applyWipeFromX(x) {
  if (!lastHit?.plateRect) return;
  const r = lastHit.plateRect;
  wipeEnabled = true;
  wipeX = clamp((x - r.x) / Math.max(1, r.w), 0.08, 0.92);
  savedWipeX = wipeX;
  syncUi();
}

function applyCurveFromXY(x, y) {
  if (!wasm || !lastHit?.curveRect) return;
  const r = lastHit.curveRect;
  const u = clamp((x - r.x) / Math.max(1, r.w), 0, 1);
  const v = clamp(1 - (y - r.y) / Math.max(1, r.h), 0, 1);
  const ev = Number((-3.0 + u * 6.0).toFixed(1));
  const clahe = Number((1.0 + v * 7.0).toFixed(1));
  wasm.set_param(PARAM_IDS.exposure_ev, ev);
  wasm.set_param(PARAM_IDS.clahe_clip, clahe);
  syncUi();
}

function updateScopeCursor(x, y) {
  const sc = $("scope");
  if (!sc || !lastHit) return;
  const onWipe = pointer.dragging === "wipe" || (currentMode !== 2 && nearWipe(x, y));
  const onBlob = !onWipe && Boolean(hitBlobBox(x, y));
  const onCurve = !onWipe && currentMode === 3 && (pointer.dragging === "curve" || inRect(x, y, lastHit.curveRect));
  const onLoupe = !onWipe && !onBlob && !onCurve && loupeEnabled && currentMode !== 2 && inRect(x, y, lastHit.plateRect);

  sc.classList.toggle("is-ew", onWipe);
  sc.classList.toggle("is-pointer", onBlob);
  sc.classList.toggle("is-grab", onCurve && pointer.dragging !== "curve");
  sc.classList.toggle("is-grabbing", pointer.dragging === "curve");
  sc.classList.toggle("is-loupe", onLoupe);
}

function bindScopeGestures() {
  const sc = $("scope");
  if (!sc) return;

  sc.addEventListener("pointerdown", (e) => {
    if (!ready || !e.isPrimary || e.button !== 0) return;
    const rect = sc.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointer.x = x; pointer.y = y; pointer.inside = true;
    wakeClean();

    if (currentMode !== 2 && nearWipe(x, y)) {
      pointer.dragging = "wipe";
      pointer.pid = e.pointerId;
      sc.setPointerCapture(e.pointerId);
      applyWipeFromX(x);
      updateScopeCursor(x, y);
      render();
      return;
    }

    if (currentMode === 1) {
      const blob = hitBlobBox(x, y);
      if (blob) {
        selectedBlobId = blob.id;
        syncUi();
        render();
        return;
      }
    }

    if (currentMode === 3 && inRect(x, y, lastHit?.curveRect)) {
      pointer.dragging = "curve";
      pointer.pid = e.pointerId;
      sc.setPointerCapture(e.pointerId);
      applyCurveFromXY(x, y);
      updateScopeCursor(x, y);
      render();
      return;
    }

    if (currentMode !== 2 && inRect(x, y, lastHit?.plateRect)) {
      pointer.dragging = "wipe";
      pointer.pid = e.pointerId;
      sc.setPointerCapture(e.pointerId);
      applyWipeFromX(x);
      updateScopeCursor(x, y);
      render();
    }
  });

  sc.addEventListener("pointermove", (e) => {
    const rect = sc.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointer.x = x; pointer.y = y; pointer.inside = true;
    wakeClean();

    if (pointer.dragging === "wipe") {
      applyWipeFromX(x);
      render();
    } else if (pointer.dragging === "curve") {
      applyCurveFromXY(x, y);
      render();
    } else if (loupeEnabled && currentMode !== 2) {
      render();
    }
    updateScopeCursor(x, y);
  });

  const endDrag = (e) => {
    if (pointer.pid !== null && e.pointerId === pointer.pid) {
      pointer.dragging = null;
      pointer.pid = null;
      updateScopeCursor(pointer.x, pointer.y);
      render();
    }
  };
  sc.addEventListener("pointerup", endDrag);
  sc.addEventListener("lostpointercapture", endDrag);
  sc.addEventListener("pointerleave", () => {
    if (!pointer.dragging) {
      pointer.inside = false;
      updateScopeCursor(-999, -999);
      render();
    }
  });

  sc.addEventListener("dblclick", (e) => {
    const rect = sc.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (currentMode === 3 && inRect(x, y, lastHit?.curveRect) && wasm) {
      wasm.set_param(PARAM_IDS.exposure_ev, 0.0);
      wasm.set_param(PARAM_IDS.clahe_clip, 2.5);
      syncUi();
      render();
      return;
    }
    if (currentMode !== 2) {
      wipeEnabled = true;
      wipeX = 0.5;
      savedWipeX = 0.5;
      syncUi();
      render();
    }
  });

  sc.addEventListener("wheel", (e) => {
    if (!ready || currentMode === 2 || !loupeEnabled) return;
    const rect = sc.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (!inRect(x, y, lastHit?.plateRect)) return;
    e.preventDefault();
    loupeZoom = clamp(Number((loupeZoom + (e.deltaY < 0 ? 0.5 : -0.5)).toFixed(1)), 3.0, 10.0);
    syncUi();
    render();
  }, { passive: false });
}

// ---- Local Image & Live Camera ----
async function openLocalImage(file) {
  if (!file) return;
  try {
    notice(`Loading ${file.name}…`, 0);
    if (cameraFeed.active) {
      await cameraFeed.toggle();
      camFrame = null;
    }
    const img = await loadImageFile(file);
    localImage = img;
    cachedGrade.key = "";
    cachedEdge.key = "";
    if (currentMode !== 0 && currentMode !== 3) setMode(3);
    else { syncUi(); render(); }
    notice(`Loaded ${img.name} · ${img.width}×${img.height}`);
  } catch (err) {
    notice(err && err.message ? err.message : "Could not load image file.");
  }
}

async function toggleLiveCamera() {
  // A camera that is gone is asked for again. Any other one is stopped.
  if (cameraFeed.state === "lost") await cameraFeed.toggle();
  const res = await cameraFeed.toggle();
  if (!res.ok) {
    notice(res.reason || "Camera access denied or unavailable.");
    syncUi();
    return;
  }
  if (res.active) {
    localImage = null;
    camFrame = null;
    grabCamera();
    cachedGrade.key = "";
    cachedEdge.key = "";
    if (currentMode !== 0 && currentMode !== 3) setMode(3);
    notice("Live camera active · real-time grading & DaVinci scopes enabled.");
  } else {
    camFrame = null;
    cachedGrade.key = "";
    cachedEdge.key = "";
    notice("Camera stopped.");
  }
  syncUi();
  render();
}

// ---- Export Plate PNG (1280x800) & Vision Telemetry JSON ----
async function exportPlatePng() {
  const w = 1280, h = 800, headH = 88;
  const off = document.createElement("canvas");
  off.width = w; off.height = h;
  const g = off.getContext("2d", { alpha: false });
  g.fillStyle = PAL.stage;
  g.fillRect(0, 0, w, h);

  g.fillStyle = PAL.ink;
  g.font = '600 16px "IBM Plex Sans Condensed", sans-serif';
  g.textAlign = "left";
  g.textBaseline = "top";
  g.fillText("BLOODMAGIC · VISION / CV", 22, 14);

  g.fillStyle = PAL.muted;
  g.font = '400 11px "JetBrains Mono", monospace';
  g.fillText($("hero-eyebrow")?.textContent || "", 22, 36);

  g.fillStyle = PAL.ink;
  g.font = '600 32px "IBM Plex Sans Condensed", sans-serif';
  g.fillText($("hero-metric")?.textContent || "", 22, 50);

  g.fillStyle = PAL.signal;
  g.font = '400 11px "JetBrains Mono", monospace';
  g.textAlign = "right";
  g.fillText($("hero-stamp")?.textContent || "", w - 22, 22);
  g.fillStyle = PAL.muted;
  g.fillText($("source-label")?.textContent || "", w - 22, 42);
  g.fillText($("detail")?.textContent || "", w - 22, 60);

  g.strokeStyle = PAL.rule;
  g.beginPath();
  g.moveTo(0, headH - 0.5);
  g.lineTo(w, headH - 0.5);
  g.stroke();

  g.save();
  g.translate(0, headH);
  const sh = h - headH;
  const mode = gU32()[G.MODE];
  if (mode === 0) drawEdgesStage(g, w, sh, buildEdgesState(true));
  else if (mode === 1) drawMorphStage(g, w, sh, buildMorphState(true));
  else if (mode === 2) drawRansacStage(g, w, sh, buildRansacState());
  else drawColorHdrStage(g, w, sh, buildColorHdrState(true));
  g.restore();

  const blob = await new Promise((resolve) => off.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  downloadBlob(blob, `vision-cv-stage-0${mode + 1}.png`);
}

async function copyTelemetryJson() {
  const payload = JSON.stringify({
    studio: "BloodMagic VISION / CV",
    exportedAt: new Date().toISOString(),
    snapshot: buildState(),
  }, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(payload);
    return "Vision telemetry JSON copied to clipboard.";
  }
  downloadBlob(new Blob([payload], { type: "application/json" }), "vision-cv-telemetry.json");
  return "Clipboard unavailable — downloaded Vision telemetry JSON.";
}

// ---- Bind All Controls, Drag-and-Drop & Keyboard Shortcuts ----
function bindControls() {
  for (const b of all("[data-mode]")) {
    b.addEventListener("click", () => setMode(Number(b.dataset.mode)));
  }

  $("about")?.addEventListener("click", () => $("help")?.showModal());
  $("toggle")?.addEventListener("click", () => setInspector($("inspector").hidden));
  $("clean")?.addEventListener("click", () => setClean(!document.body.classList.contains("clean")));
  $("reset")?.addEventListener("click", resetStudio);

  $("wipe-btn")?.addEventListener("click", () => {
    wipeEnabled = !wipeEnabled;
    if (wipeEnabled) wipeX = savedWipeX;
    syncUi();
    render();
  });
  $("loupe-btn")?.addEventListener("click", () => {
    loupeEnabled = !loupeEnabled;
    syncUi();
    render();
  });

  $("preset")?.addEventListener("change", (e) => applyPresetSelect(e.target.value));
  $("open")?.addEventListener("click", () => $("file")?.click());
  $("file")?.addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) openLocalImage(f);
  });
  $("camera")?.addEventListener("click", toggleLiveCamera);

  // Export dialog
  $("save")?.addEventListener("click", () => {
    const note = $("export-note");
    if (note) note.textContent = "Exports reflect the active vision stage, live optical scopes, and parameters.";
    $("export")?.showModal();
  });
  $("exp-png")?.addEventListener("click", async () => {
    try {
      await exportPlatePng();
      $("export")?.close();
      notice("Saved 1280×800 vision plate PNG.");
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });
  $("exp-json")?.addEventListener("click", async () => {
    try {
      const msg = await copyTelemetryJson();
      $("export")?.close();
      notice(msg);
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });

  // Primary <bm-light-dial> + fine buttons + Quiet toggle
  const dial = $("primary-dial");
  dial?.addEventListener("input", () => {
    if (syncingDial) return;
    applyDialValue(dial.value);
  });
  const stepDial = (dir) => {
    const cfg = DIAL_MODES[currentMode];
    if (controlsReady && dial && typeof dial.increment === "function") {
      dial.increment(dir);
    } else {
      applyDialValue(clamp(getDialValueForMode(currentMode) + dir * cfg.step, cfg.min, cfg.max));
    }
  };
  $("dial-down")?.addEventListener("click", () => stepDial(-1));
  $("dial-up")?.addEventListener("click", () => stepDial(1));
  $("dial-reset")?.addEventListener("click", () => {
    const cfg = DIAL_MODES[currentMode];
    if (controlsReady && dial && typeof dial.reset === "function") dial.reset();
    else applyDialValue(cfg.origin);
  });
  $("quiet")?.addEventListener("click", () => {
    if (!dial) return;
    const flat = !dial.hasAttribute("quiet");
    dial.toggleAttribute("quiet", flat);
    $("quiet")?.setAttribute("aria-pressed", String(flat));
  });

  // Mode 0 controls
  for (const b of all("[data-corner]")) {
    b.addEventListener("click", () => setParam(PARAM_IDS.corner_mode, Number(b.dataset.corner)));
  }
  $("cv-canny-low")?.addEventListener("input", (e) => {
    const lo8 = Number(e.target.value);
    const hi8 = Math.max(lo8 + 10, Math.round(gF32()[G.CANNY_HIGH] * 255));
    setCanny8Bit(lo8, hi8);
    syncUi();
    render();
  });
  $("cv-canny-high")?.addEventListener("input", (e) => {
    const hi8 = Number(e.target.value);
    const lo8 = Math.min(hi8 - 10, Math.round(gF32()[G.CANNY_LOW] * 255));
    setCanny8Bit(lo8, hi8);
    syncUi();
    render();
  });

  // Mode 1 controls
  for (const b of all("[data-morph]")) {
    b.addEventListener("click", () => setParam(PARAM_IDS.morph_op, Number(b.dataset.morph)));
  }
  $("morph-iso")?.addEventListener("click", () => {
    showIsoRings = !showIsoRings;
    syncUi();
    render();
  });

  // Mode 2 controls
  $("cv-outlier")?.addEventListener("input", (e) => setParam(PARAM_IDS.outlier_pct, Number(e.target.value)));
  $("cv-tilt")?.addEventListener("input", (e) => setParam(PARAM_IDS.warp_tilt, Number(e.target.value)));

  // Mode 3 controls
  for (const b of all("[data-tonemap]")) {
    b.addEventListener("click", () => setParam(PARAM_IDS.tonemap_op, Number(b.dataset.tonemap)));
  }
  $("cv-ev")?.addEventListener("input", (e) => setParam(PARAM_IDS.exposure_ev, Number(e.target.value)));
  $("cv-clahe")?.addEventListener("input", (e) => setParam(PARAM_IDS.clahe_clip, Number(e.target.value)));

  // Footer transport
  $("play")?.addEventListener("click", () => dispatch("toggle_run"));
  $("step-btn")?.addEventListener("click", () => dispatch("step"));

  // Drag-and-drop image files anywhere on viewport
  document.addEventListener("dragover", (e) => {
    if (!e.dataTransfer?.types?.includes("Files")) return;
    e.preventDefault();
    document.body.classList.add("dragging");
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) document.body.classList.remove("dragging");
  });
  document.addEventListener("drop", (e) => {
    e.preventDefault();
    document.body.classList.remove("dragging");
    const file = e.dataTransfer?.files?.[0];
    if (file) openLocalImage(file);
  });

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (!ready || e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog[open]") ||
        e.target.matches("input,select,textarea,a") || (e.code === "Space" && e.target.matches("button"))) return;
    const k = e.key.toLowerCase();
    if (k >= "1" && k <= "4") { e.preventDefault(); setMode(Number(k) - 1); }
    else if (k === " ") { e.preventDefault(); dispatch("toggle_run"); }
    else if (k === ".") { e.preventDefault(); dispatch("step"); }
    else if (k === "w" && currentMode !== 2) { e.preventDefault(); $("wipe-btn")?.click(); }
    else if (k === "l" && currentMode !== 2) { e.preventDefault(); $("loupe-btn")?.click(); }
    else if (k === "o") { e.preventDefault(); $("open")?.click(); }
    else if (k === "c") { e.preventDefault(); toggleLiveCamera(); }
    else if (k === "r") { e.preventDefault(); resetStudio(); }
    else if (k === "i") { e.preventDefault(); $("toggle")?.click(); }
    else if (k === "f") { e.preventDefault(); $("clean")?.click(); }
    else if (k === "escape") { setClean(false); }
    else if (k === "?") { e.preventDefault(); $("about")?.click(); }
  });

  window.addEventListener("studio-motion", () => {
    setReducedMotion(ui.reduced);
  });
  new ResizeObserver(() => render()).observe($("stage"));
  bindScopeGestures();
}

// ---- Synchronous Global MCP & Studio Bridges (Safe Before WASM Resolves) ----
const mcpApi = {
  listTools: () => TOOLS.slice(),
  callTool,
  call: callMcp,
  callMcp,
  getState: buildState,
  snapshot: buildState,
  setMode,
  set_mode: setMode,
  set_scene_preset: (p) => setParam(1, Number(p)),
  set_canny_thresh: (lo, hi) => {
    const r = wasm ? wasm.set_canny_thresh(Number(lo), Number(hi)) : 0;
    syncUi();
    render();
    return r;
  },
  set_corner_mode: (cm) => setParam(4, Number(cm)),
  set_morph_op: (op) => setParam(5, Number(op)),
  set_outlier_pct: (pct) => setParam(6, Number(pct)),
  set_warp_tilt: (t) => setParam(7, Number(t)),
  set_tonemap_op: (op) => setParam(8, Number(op)),
  set_exposure_ev: (ev) => setParam(9, Number(ev)),
  set_clahe_clip: (c) => setParam(10, Number(c)),
  set_run: (r) => {
    const v = wasm ? wasm.set_run(Number(r)) : 0;
    syncUi();
    render();
    return v;
  },
  set_param: setParam,
  setParam,
  step,
  mcp_exec: (op, arg, val) => {
    const v = wasm ? wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)) : 0;
    syncUi();
    render();
    return v;
  },
  setEdges,
  setReducedMotion,
  dispatch,
  attachWasm,
  get exports() { return wasm; },
  navigate(n) {
    if (!Number.isInteger(n) || n < 0 || n > 3) return { ok: false };
    setMode(n);
    return { ok: true };
  },
  click(id) {
    const el = $(id);
    if (!el || el.disabled || el.hidden) return { ok: false };
    el.click();
    return { ok: true };
  },
  assertState(name, expected) {
    const actual = buildState()[name];
    return { ok: actual === expected, expected, actual };
  },
  mcpTools: () => ({ app: "web_vision_cv", tools: TOOLS.map((t) => t.name) }),
};

if (typeof window !== "undefined") {
  window.__BLOODMAGIC_MCP__ = mcpApi;
  window.__bloodmagic = mcpApi;
}

// ---- Boot ----
async function boot() {
  const qs = new URLSearchParams(window.location.search);
  if (qs.get("edges")) setEdges(qs.get("edges"));
  if (qs.get("reduced") === "1" || ui.reduced) reducedMotion = true;

  const [wasmBuf, ctrl] = await Promise.all([
    fetch("vision_cv.wasm").then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} fetching vision_cv.wasm`);
      return r.arrayBuffer();
    }),
    loadControls().catch(() => null),
    ui.loadFonts(),
  ]);

  controlsReady = Boolean(ctrl);
  attachWasm(wasmBuf);

  const initialMode = ui.initialMode(4);
  wasm.set_mode(initialMode);
  currentMode = initialMode;

  bindControls();
  configureDialForMode(currentMode);

  const dial = $("primary-dial");
  if (dial && (reducedMotion || qs.get("quiet") === "1")) {
    dial.setAttribute("quiet", "");
    $("quiet")?.setAttribute("aria-pressed", "true");
  }

  const narrowMq = window.matchMedia("(max-width: 820px)");
  narrowMq.addEventListener("change", (ev) => {
    if (ev.matches && !qs.has("panel")) setInspector(false);
  });
  setInspector(qs.has("panel") ? qs.get("panel") === "1" : window.innerWidth > 820);
  if (qs.get("clean") === "1") setClean(true);
  if (reducedMotion || qs.get("still") === "1") wasm.set_run(0);

  ready = true;
  syncUi();
  render();
  rafId = requestAnimationFrame(tick);
}

if (typeof window !== "undefined" && typeof fetch === "function") {
  boot().catch((err) => {
    notice(`WASM boot failed: ${err && err.message ? err.message : String(err)}`, 0);
  });
}
