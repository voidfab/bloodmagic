// SPDX-License-Identifier: MIT
// Studio #69 — Storage Engine & Distributed Systems 2D/2.5D Tactile Workbench
// Built lib-first on ../shared/{tactile_2d.js, motion_fx.js, lumen_hud.css, tactile_audio.js}
// Powered by zero-import freestanding Blood WASM (./web_storage_engine.wasm)

import {
  SURFACE_PALETTES,
  paintAnodizedSurface,
  drawGlassWell,
  drawPrecisionGraticule,
  drawPhosphorTrace,
  drawRotaryKnob,
  MagneticCrosshair2D,
  CanvasCamera2D,
} from "../shared/tactile_2d.js";
import {
  SPRING_PRESETS,
  SpringValue,
  KineticCounter,
  bindCursorSheen,
  StageTransition,
} from "../shared/motion_fx.js";
import { TactileAudioEngine } from "../shared/tactile_audio.js";

const $ = (id) => document.getElementById(id);
const canvas = $("stage");
const ctx = canvas.getContext("2d");
const knobCanvas = $("knob-deck");
const kctx = knobCanvas.getContext("2d");
const PAL = SURFACE_PALETTES.anodizedObsidian;

const FONT_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", system-ui, sans-serif';
const FONT_MONO = 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';

const MODES = ["lsm_memtable", "prob_sketch", "consistent_ring", "wal_frames"];
const ZONE_TITLES = [
  ["LSM ENGINE SWITCHES", "bm_lsm_memtable"],
  ["SKETCH ENGINE SWITCHES", "bm_prob_sketch"],
  ["CLUSTER RING SWITCHES", "bm_consistent_ring"],
  ["WAL & 4KB PAGE SWITCHES", "bm_wal_frames"],
];
const STAGE_HINTS = [
  "DRAG PAN · SCROLL ZOOM · CLICK MEM KEY · HOVER SSTABLE FOR RANGE CONE · 1–4",
  "DRAG PAN · SCROLL ZOOM · HOVER BLOOM / HLL++ CELLS · ROTATE ENCODERS · 1–4",
  "DRAG PAN · SCROLL ZOOM · CLICK NODE BAR TO TARGET · INSPECT CHURN CHORDS · 1–4",
  "DRAG PAN · SCROLL ZOOM · HOVER WAL FRAMES & 4KB TUPLES · S3-FIFO QUEUES · 1–4",
];

const ZONES = ["az-a", "az-b", "az-c"];
const NODE_COLS = ["#ff713d", "#9bd8b2", "#9ccbdb", "#f6cb73", "#b88cff", "#ff5c7c", "#9ccbdb", "#e6a87c"];
const WAL_TYPES = ["?", "PUT", "DEL", "CKPT"];
const WORKLOAD_NAMES = ["HOT+SCAN", "SCAN STORM", "ZIPF HOT"];

// Exact WASM linear memory layout offsets relative to get_base_ptr()
const OFF = {
  M_MEM: 1024, M_SST_META: 1280, M_SST_DATA: 2048,
  P_BLOOM: 10240, P_HLL: 10496, P_EXACT: 10752, P_FREQ: 11264, P_CMS: 12288,
  P_TOP: 13312, P_Q_HIST: 13568, P_MH_A: 14336, P_MH_B: 14464,
  R_NODES: 16384, R_POINTS: 16640, R_MAGLEV: 19712, R_BASE_RING: 20736, R_BASE_MAG: 21760,
  W_WAL_META: 24576, W_PAGE: 28672, W_CACHE_A: 32768, W_CACHE_B: 33792, W_CACHE_C: 34816,
  W_HIST_LRU: 35840, W_HIST_CLK: 35968, W_HIST_S3: 36096,
};

// Exact register table in OFF_G (0..127)
const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  M_KEY_ID: 16, M_VAL_ID: 17, M_SEQ: 18, M_MEM_CNT: 19, M_L0_CNT: 20, M_L1_CNT: 21, M_L2_CNT: 22,
  M_COMPACTIONS: 23, M_GC_TOMBS: 24, M_BLOOM_PROBES: 25, M_BLOOM_SKIPS: 26, M_BLOOM_RATIO: 27,
  M_CRC_OK: 28, M_TAMPER: 29, M_LAST_LOOKUP: 30, M_LAST_VAL: 31, M_LAST_LEVEL: 32, M_LIVE_KEYS: 33, M_SNAP_LEN: 34,
  P_DIST: 40, P_ZIPF_S: 41, P_BATCH: 42, P_OVERLAP: 43, P_TOTAL_OBS: 44, P_TRUE_DISTINCT: 45,
  P_HLL_EST: 46, P_HLL_ERR_PCT: 47, P_BLOOM_FP_OBS: 48, P_BLOOM_FP_TH: 49, P_BLOOM_FILL: 50,
  P_CMS_CONSERV: 51, P_CMS_AVG_ERR: 52, P_Q50: 53, P_Q95: 54, P_Q99: 55, P_MH_EST: 56, P_MH_TRUE: 57, P_SNAP_LEN: 58,
  R_NODE_CNT: 64, R_HEALTHY_CNT: 65, R_SEL_NODE: 66, R_VNODES: 67, R_RF: 68, R_TOTAL_PTS: 69,
  R_RING_CHURN: 70, R_MAGLEV_CHURN: 71, R_JUMP_CHURN: 72, R_RING_CV: 73, R_MAGLEV_SKEW: 74, R_MAGLEV_CV: 75,
  R_JUMP_MONO_OK: 76, R_ZONE_OK: 77, R_PROBE_KEY: 78, R_REPL0: 79, R_REPL1: 80, R_REPL2: 81, R_SNAP_LEN: 82,
  W_REC_CNT: 88, W_NEXT_LSN: 89, W_FAULT_MODE: 90, W_REC_VALID_CNT: 91, W_REC_VALID_LSN: 92,
  W_REC_FAULT_LSN: 93, W_REC_STATUS: 94, W_PAGE_SLOTS: 95, W_PAGE_LIVE: 96, W_PAGE_DEAD: 97,
  W_PAGE_FREE: 98, W_PAGE_FRAG: 99, W_PAGE_USED: 100, W_PAGE_CRC: 101, W_PAGE_COMPACTS: 102,
  W_TUPLE_SZ: 103, W_CACHE_CAP: 104, W_WORKLOAD: 105, W_LRU_HIT: 106, W_CLK_HIT: 107, W_S3_HIT: 108,
  W_LRU_EVICT: 109, W_CLK_EVICT: 110, W_S3_EVICT: 111, W_SNAP_LEN: 112, W_WAL_BYTES: 114,
};

// Parse URL query synchronously so mode & reduced-motion are live before WASM resolves
const initQuery = new URLSearchParams(window.location.search);
let pendingMode = 0;
if (initQuery.has("mode")) {
  const m = Number(initQuery.get("mode"));
  if (Number.isInteger(m) && m >= 0 && m < MODES.length) pendingMode = m;
}
let reducedMotion = initQuery.has("reduced")
  ? initQuery.get("reduced") === "1"
  : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
document.documentElement.dataset.reducedMotion = String(reducedMotion);

function applyModeButtons(modeIdx) {
  for (let i = 0; i < 4; i++) {
    const btn = $("mode-" + i);
    if (!btn) continue;
    const active = i === modeIdx;
    btn.classList.toggle("is-active", active);
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-current", active ? "true" : "false");
    btn.setAttribute("aria-selected", active ? "true" : "false");
    btn.tabIndex = active ? 0 : -1;
  }
}
applyModeButtons(pendingMode);

// Runtime state
let wasm = null;
let memory = null;
let basePtr = 0, telPtr = 0;
let snapPtrs = [0, 0, 0, 0];
let wasmBytes = 0, importCount = 0, exportCount = 0;
let W = 1280, H = 680, dpr = 1;
let KW = 320, KH = 106;
let lastTs = 0, simTime = 0;
let lastSwitchKey = "";
let hoveredId = null, lastHoveredId = null;

// Action pulse animations
const flushPulse = new SpringValue(0, SPRING_PRESETS.fluid);
const compactPulse = new SpringValue(0, SPRING_PRESETS.fluid);
const ingestPulse = new SpringValue(0, SPRING_PRESETS.fluid);
const ringPulse = new SpringValue(0, SPRING_PRESETS.fluid);
const walPulse = new SpringValue(0, SPRING_PRESETS.fluid);

// Shared tactile engines
const cam = new CanvasCamera2D();
const crosshair = new MagneticCrosshair2D();
const audio = new TactileAudioEngine();
const transition = new StageTransition();
const sheen = bindCursorSheen(document.documentElement);
let lightPos = { x: 0.5, y: 0.3 };

// Rolling odometer telemetry counters
const kCounters = [
  new KineticCounter($("m0-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m1-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m2-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m3-v"), { preset: SPRING_PRESETS.snappy }),
];

// Hit & snap registries refreshed each frame
let hitRegions = [];
let snapCandidates = [];
let knobLayout = [];

// Canvas pointer state
const ptr = {
  sx: 0, sy: 0, wx: 0, wy: 0, inside: false,
  mode: "idle", lastX: 0, lastY: 0, moved: false,
};

// Rotary encoder interaction state
const knobDrag = {
  activeIdx: -1, hoverIdx: -1, startY: 0, startNorm: 0, lastDetent: -1,
};

// WASM memory helpers
const gU32 = () => new Uint32Array(memory.buffer, basePtr, 128);
const gF32 = () => new Float32Array(memory.buffer, basePtr, 128);
const gU32At = (off, n) => new Uint32Array(memory.buffer, basePtr + off, n);
const gF32At = (off, n) => new Float32Array(memory.buffer, basePtr + off, n);
const gU8At = (off, n) => new Uint8Array(memory.buffer, basePtr + off, n);
const hex32 = (v) => "0x" + (v >>> 0).toString(16).padStart(8, "0");
const kName = (k) => "k" + String(k).padStart(2, "0");
const readUtf8Abs = (ptrAddr, len) => len ? new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, ptrAddr, len)) : "";

function hexAlpha(hex, a) {
  if (!hex || hex[0] !== "#" || hex.length !== 7) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

function roundRect(c, x, y, w, h, r) {
  r = 0;
  const cr = Math.min(r, w * 0.5, h * 0.5);
  c.beginPath();
  c.moveTo(x + cr, y);
  c.arcTo(x + w, y, x + w, y + h, cr);
  c.arcTo(x + w, y + h, x, y + h, cr);
  c.arcTo(x, y + h, x, y, cr);
  c.arcTo(x, y, x + w, y, cr);
  c.closePath();
}

function drawPill(x, y, text, { bg = "rgba(255,255,255,0.06)", border = "rgba(255,255,255,0.14)", color = PAL.ink, font = `600 9.5px ${FONT_MONO}`, padX = 7, h = 18 } = {}) {
  ctx.save();
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const pw = tw + padX * 2;
  roundRect(ctx, x, y, pw, h, h * 0.5);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + padX, y + h * 0.52);
  ctx.restore();
  return pw;
}

function computeWriteAmp(u, meta) {
  let sstEntries = 0;
  for (let s = 0; s < 12; s++) {
    if (meta[s * 12]) sstEntries += meta[s * 12 + 3];
  }
  const denom = Math.max(1, u[G.M_LIVE_KEYS]);
  return (u[G.M_MEM_CNT] + sstEntries + u[G.M_COMPACTIONS] * 6) / denom;
}

function computeGini(values) {
  const n = values.length;
  if (n <= 1) return 0;
  const sum = values.reduce((a, b) => a + b, 0);
  if (sum <= 0) return 0;
  let diffSum = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) diffSum += Math.abs(values[i] - values[j]);
  }
  return diffSum / (2 * n * sum);
}

// =========================================================================
// SYNCHRONOUS __bloodmagic BRIDGE & MCP JSON-RPC CONTRACT
// =========================================================================
function buildState() {
  if (!wasm || !memory) {
    return {
      studio: "web_storage_engine",
      studio_id: 69,
      status: "loading",
      loading: true,
      mode: pendingMode,
      mode_name: MODES[pendingMode] || "lsm_memtable",
      frame: 0,
      running: false,
      hash: "0x00000000",
    };
  }
  const u = gU32();
  const m = wasm.get_mode();
  return {
    studio: "web_storage_engine",
    studio_id: 69,
    loading: false,
    mode: m,
    mode_name: MODES[m] || "lsm_memtable",
    frame: u[G.FRAME],
    running: Boolean(u[G.RUN]),
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    lsm_memtable: JSON.parse(readUtf8Abs(snapPtrs[0], u[G.M_SNAP_LEN]) || "{}"),
    prob_sketch: JSON.parse(readUtf8Abs(snapPtrs[1], u[G.P_SNAP_LEN]) || "{}"),
    consistent_ring: JSON.parse(readUtf8Abs(snapPtrs[2], u[G.R_SNAP_LEN]) || "{}"),
    wal_frames: JSON.parse(readUtf8Abs(snapPtrs[3], u[G.W_SNAP_LEN]) || "{}"),
  };
}

function mcpCall(req) {
  const id = req && req.id !== undefined ? req.id : 1;
  const method = req && req.method ? req.method : "";
  if (!wasm) return { jsonrpc: "2.0", id, error: { code: -32000, message: "WASM initializing" } };
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    return {
      jsonrpc: "2.0", id,
      result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_storage_engine", version: "0.2.0" }, capabilities: { tools: {} } },
    };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return {
      jsonrpc: "2.0", id,
      result: {
        tools: [
          { name: "get_state", description: "Return deterministic Studio #69 Storage Engine snapshot." },
          { name: "set_mode", description: "Switch active stage (0=LSM, 1=Sketches, 2=Ring/Maglev, 3=4KB Page/WAL)." },
          { name: "set_param", description: "Set parameter pid to numeric value." },
          { name: "lsm_action", description: "LSM action (1=put, 2=del, 3=flush, 4=compact, 5=bloom_sweep, 6=tamper, 7=reset)." },
          { name: "sketch_action", description: "Sketch action (1=ingest, 2=toggle_dist, 3=toggle_cms_conserv, 4=reset)." },
          { name: "ring_action", description: "Ring action (1=add, 2=drain, 3=restore, 4=anchor_churn, 5=reset)." },
          { name: "wal_action", description: "WAL/Page action (1=append, 2=set_fault, 3=insert_tuple, 4=del_tuple, 5=compact_page, 6=reset)." },
        ],
      },
    };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_mode") selectMode(Number(a.mode || 0), false);
    else if (p.name === "set_param") { wasm.set_param(Number(a.pid || 0), Number(a.val || 0)); syncHud(false); }
    else if (p.name === "lsm_action") { wasm.lsm_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "sketch_action") { wasm.sketch_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "ring_action") { wasm.ring_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "wal_action") { wasm.wal_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else wasm.mcp_exec(6, 0, 0);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

// Synchronous global registration before WASM resolves
window.__bloodmagic = {
  snapshot: buildState,
  getState: buildState,
  call: mcpCall,
};

// =========================================================================
// ROTARY ENCODER DEFINITIONS (WIRED TO wasm.set_param)
// =========================================================================
function getEncoderSpecs(mode) {
  if (mode === 0) {
    return [
      { pid: 0, label: "KEY ID", min: 0, max: 63, step: 1, def: 12, color: PAL.accent, read: (u) => u[G.M_KEY_ID], fmt: (v) => kName(Math.round(v)) },
      { pid: 1, label: "PAYLOAD", min: 1, max: 999, step: 1, def: 420, color: PAL.cyan, read: (u) => u[G.M_VAL_ID], fmt: (v) => String(Math.round(v)) },
    ];
  }
  if (mode === 1) {
    return [
      { pid: 11, label: "ZIPF S", min: 0.6, max: 2.2, step: 0.05, def: 1.3, color: PAL.accent, read: (_u, f) => f[G.P_ZIPF_S], fmt: (v) => v.toFixed(2) },
      { pid: 12, label: "BATCH", min: 32, max: 512, step: 32, def: 128, color: PAL.cyan, read: (u) => u[G.P_BATCH], fmt: (v) => String(Math.round(v)) },
      { pid: 13, label: "OVERLAP", min: 0, max: 1, step: 0.05, def: 0.5, color: PAL.emerald, read: (_u, f) => f[G.P_OVERLAP], fmt: (v) => Math.round(v * 100) + "%" },
    ];
  }
  if (mode === 2) {
    return [
      { pid: 20, label: "TARGET", min: 0, max: 7, step: 1, def: 2, color: PAL.accent, read: (u) => u[G.R_SEL_NODE], fmt: (v) => `n${Math.round(v) + 1}·${ZONES[Math.round(v) % 3]}` },
      { pid: 21, label: "VNODES", min: 4, max: 28, step: 2, def: 16, color: PAL.cyan, read: (u) => u[G.R_VNODES], fmt: (v) => `${Math.round(v)}/nd` },
      { pid: 22, label: "PROBE", min: 0, max: 255, step: 1, def: 42, color: PAL.gold, read: (u) => u[G.R_PROBE_KEY], fmt: (v) => `#${Math.round(v)}` },
    ];
  }
  return [
    { pid: 31, label: "TUPLE B", min: 48, max: 512, step: 16, def: 180, color: PAL.accent, read: (u) => u[G.W_TUPLE_SZ], fmt: (v) => `${Math.round(v)}B` },
    { pid: 32, label: "CACHE", min: 8, max: 32, step: 2, def: 16, color: PAL.emerald, read: (u) => u[G.W_CACHE_CAP], fmt: (v) => `${Math.round(v)} FR` },
    { pid: 33, label: "WORKLOAD", min: 0, max: 2, step: 1, def: 0, color: PAL.cyan, read: (u) => u[G.W_WORKLOAD], fmt: (v) => WORKLOAD_NAMES[Math.round(v) % 3] },
  ];
}

function renderKnobDeck() {
  if (!kctx || !wasm || !memory) return;
  const u = gU32(), f = gF32();
  const mode = wasm.get_mode();
  const specs = getEncoderSpecs(mode);

  kctx.save();
  kctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  kctx.clearRect(0, 0, KW, KH);

  const n = specs.length;
  const slotW = KW / n;
  const radius = Math.max(18, Math.min(23, slotW * 0.23, KH * 0.24));
  const cy = Math.max(radius + 11, KH * 0.42);
  knobLayout = [];

  for (let i = 0; i < n; i++) {
    const s = specs[i];
    const cx = slotW * (i + 0.5);
    const val = s.read(u, f);
    const norm = Math.max(0, Math.min(1, (val - s.min) / Math.max(1e-6, s.max - s.min)));
    const active = knobDrag.activeIdx === i || knobDrag.hoverIdx === i;

    // Subtle divider between encoders
    if (i > 0) {
      kctx.strokeStyle = "rgba(255,255,255,0.06)";
      kctx.lineWidth = 1;
      kctx.beginPath();
      kctx.moveTo(Math.round(slotW * i) + 0.5, 8);
      kctx.lineTo(Math.round(slotW * i) + 0.5, KH - 8);
      kctx.stroke();
    }

    drawRotaryKnob(kctx, {
      x: cx,
      y: cy,
      radius,
      value: norm,
      label: s.label,
      readout: s.fmt(val),
      active,
      color: s.color,
      pal: PAL,
    });
    knobLayout.push({ cx, cy, r: radius + 12, spec: s, norm });
  }
  kctx.restore();
}

function setEncoderNorm(spec, norm) {
  if (!wasm) return;
  const clamped = Math.max(0, Math.min(1, norm));
  const raw = spec.min + clamped * (spec.max - spec.min);
  const snapped = Math.round(raw / spec.step) * spec.step;
  const bounded = Math.max(spec.min, Math.min(spec.max, Number(snapped.toFixed(4))));
  wasm.set_param(spec.pid, bounded);
  const detent = Math.round((bounded - spec.min) / spec.step);
  if (detent !== knobDrag.lastDetent) {
    knobDrag.lastDetent = detent;
    audio.sculptPing(clamped, 0.48);
  }
  if (wasm.get_mode() === 2) ringPulse.retarget(1, true);
  syncHud(false);
}

// =========================================================================
// TACTILE HARDWARE SWITCH MATRIX (WIRED TO *_action EXPORTS)
// =========================================================================
function buildSwitchMatrix(mode, u) {
  const grid = $("switch-grid");
  if (!grid) return;
  const key = mode === 0 ? `0:${u[G.M_TAMPER]}`
    : mode === 1 ? `1:${u[G.P_DIST]}:${u[G.P_CMS_CONSERV]}`
    : mode === 2 ? `2:${u[G.R_SEL_NODE]}:${u[G.R_HEALTHY_CNT]}`
    : `3:${u[G.W_FAULT_MODE]}`;
  if (key === lastSwitchKey) return;
  lastSwitchKey = key;

  $("sw-zone-title").textContent = ZONE_TITLES[mode][0];
  $("sw-zone-sub").textContent = ZONE_TITLES[mode][1];
  grid.textContent = "";

  const addSw = (label, tone, active, onClick) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `se-sw${tone ? " tone-" + tone : ""}${active ? " is-active" : ""}`;
    const led = document.createElement("span");
    led.className = "se-sw-led";
    led.setAttribute("aria-hidden", "true");
    b.appendChild(led);
    b.appendChild(document.createTextNode(label));
    b.setAttribute("aria-pressed", String(Boolean(active)));
    b.addEventListener("click", onClick);
    grid.appendChild(b);
  };

  if (mode === 0) {
    addSw("Put Key", "accent", false, () => { wasm.lsm_action(1, 0); audio.chime(0.62, -0.2); syncHud(false); });
    addSw("Tombstone", "gold", false, () => { wasm.lsm_action(2, 0); audio.chime(0.32, -0.1); syncHud(false); });
    addSw("Flush L0", "ok", false, () => { wasm.lsm_action(3, 0); flushPulse.retarget(1, true); audio.chime(0.76, 0.1); syncHud(false); });
    addSw("Compact", "cyan", false, () => { wasm.lsm_action(4, 0); compactPulse.retarget(1, true); audio.chime(0.88, 0.2); syncHud(false); });
    addSw("Bloom Sweep", "cyan", false, () => { wasm.lsm_action(5, 0); audio.chime(0.7, 0); syncHud(false); });
    addSw(u[G.M_TAMPER] ? "Tamper: ON" : "CRC Tamper", "fault", Boolean(u[G.M_TAMPER]), () => { wasm.lsm_action(6, 0); audio.chime(0.18, 0.3); syncHud(false); });
    addSw("Reset LSM", "", false, () => { wasm.lsm_action(7, 0); audio.chime(0.5, 0); syncHud(false); });
  } else if (mode === 1) {
    addSw("Ingest Batch", "accent", false, () => { wasm.sketch_action(1, 0); ingestPulse.retarget(1, true); audio.chime(0.72, 0); syncHud(false); });
    addSw(u[G.P_DIST] === 0 ? "Dist: Zipf" : "Dist: Uniform", "cyan", u[G.P_DIST] === 0, () => { wasm.sketch_action(2, 0); audio.chime(0.58, -0.15); syncHud(false); });
    addSw(u[G.P_CMS_CONSERV] ? "CMS Conserv: ON" : "CMS Conserv: OFF", "ok", Boolean(u[G.P_CMS_CONSERV]), () => { wasm.sketch_action(3, 0); audio.chime(0.8, 0.15); syncHud(false); });
    addSw("Reset Sketch", "", false, () => { wasm.sketch_action(4, 0); audio.chime(0.42, 0); syncHud(false); });
  } else if (mode === 2) {
    addSw("Add Node", "accent", false, () => { wasm.ring_action(1, 0); ringPulse.retarget(1, true); audio.chime(0.82, -0.2); syncHud(false); });
    addSw("Drain Node", "fault", false, () => { wasm.ring_action(2, 0); ringPulse.retarget(1, true); audio.chime(0.24, 0.2); syncHud(false); });
    addSw("Restore Node", "ok", false, () => { wasm.ring_action(3, 0); ringPulse.retarget(1, true); audio.chime(0.74, 0.1); syncHud(false); });
    addSw("Anchor Churn", "gold", false, () => { wasm.ring_action(4, 0); audio.chime(0.6, 0); syncHud(false); });
    addSw("Reset Ring", "", false, () => { wasm.ring_action(5, 0); audio.chime(0.45, 0); syncHud(false); });
  } else {
    addSw("WAL Put", "accent", false, () => { wasm.wal_action(1, 1); walPulse.retarget(1, true); audio.chime(0.65, -0.2); syncHud(false); });
    addSw("Checkpoint", "ok", false, () => { wasm.wal_action(1, 3); walPulse.retarget(1, true); audio.chime(0.86, 0); syncHud(false); });
    addSw("Clean WAL", "ok", u[G.W_FAULT_MODE] === 0, () => { wasm.wal_action(2, 0); audio.chime(0.75, 0); syncHud(false); });
    addSw("Torn Tail", "gold", u[G.W_FAULT_MODE] === 1, () => { wasm.wal_action(2, 1); audio.chime(0.35, 0.1); syncHud(false); });
    addSw("Mid-CRC", "fault", u[G.W_FAULT_MODE] === 2, () => { wasm.wal_action(2, 2); audio.chime(0.16, 0.25); syncHud(false); });
    addSw("Ins Tuple", "cyan", false, () => { wasm.wal_action(3, 0); audio.chime(0.7, -0.1); syncHud(false); });
    addSw("Del Tuple", "gold", false, () => { wasm.wal_action(4, 0); audio.chime(0.38, 0.1); syncHud(false); });
    addSw("Compact 4KB", "ok", false, () => { wasm.wal_action(5, 0); audio.chime(0.92, 0); syncHud(false); });
  }
}

// =========================================================================
// HUD & TELEMETRY ODOMETER SYNCHRONIZATION
// =========================================================================
function selectMode(nextMode, withAudio = true) {
  const clamped = Math.max(0, Math.min(3, Number(nextMode) | 0));
  pendingMode = clamped;
  applyModeButtons(clamped);
  if (!wasm) return;
  const prev = wasm.get_mode();
  wasm.set_mode(clamped);
  if (clamped !== prev) {
    hoveredId = null;
    lastHoveredId = null;
    cam.reset();
    transition.trigger(reducedMotion);
    if (withAudio) audio.modeSwell(clamped);
  }
  syncHud(true);
}

function syncHud(instantCounters = false) {
  if (!wasm || !memory) return;
  const u = gU32(), f = gF32();
  const mode = wasm.get_mode();
  applyModeButtons(mode);

  const runBtn = $("btn-run");
  if (runBtn) {
    const running = Boolean(u[G.RUN]);
    runBtn.textContent = running ? "Pause" : "Run";
    runBtn.classList.toggle("is-on", running);
  }
  const soundBtn = $("btn-sound");
  if (soundBtn) soundBtn.classList.toggle("is-on", audio.enabled);

  $("hud-hint").textContent = STAGE_HINTS[mode];
  $("meta-hash").textContent = hex32(wasm.get_hash());
  $("meta-wasm").textContent = `${importCount} IMP · ${(wasmBytes / 1024).toFixed(1)} KB · ${exportCount} EXP`;

  buildSwitchMatrix(mode, u);
  renderKnobDeck();

  const m0k = $("m0-k"), m1k = $("m1-k"), m2k = $("m2-k"), m3k = $("m3-k");
  const m0v = $("m0-v"), m1v = $("m1-v"), m2v = $("m2-v"), m3v = $("m3-v");

  if (mode === 0) {
    const meta = gU32At(OFF.M_SST_META, 12 * 12);
    const wa = computeWriteAmp(u, meta);
    const crcOk = u[G.M_CRC_OK] === 1;
    m0k.textContent = "WRITE AMP";
    m1k.textContent = "BLOOM SKIP";
    m2k.textContent = "TOMB GC";
    m3k.textContent = "CRC32C AUDIT";
    m0v.className = "se-odo-v cyan";
    m1v.className = "se-odo-v ok";
    m2v.className = "se-odo-v accent";
    m3v.className = crcOk ? "se-odo-v ok" : "se-odo-v danger";
    kCounters[0].format = (v) => `${v.toFixed(2)}× (${u[G.M_LIVE_KEYS]} LIVE)`;
    kCounters[1].format = (v) => `${v.toFixed(1)}% (${u[G.M_BLOOM_SKIPS]}/${u[G.M_BLOOM_PROBES]})`;
    kCounters[2].format = (v) => `${Math.round(v)} RECLAIMED`;
    kCounters[3].format = (v) => v >= 0.5 ? `VERIFIED · #${u[G.M_SEQ]}` : "CRC FAULT!";
    kCounters[0].set(wa, instantCounters);
    kCounters[1].set(f[G.M_BLOOM_RATIO] * 100, instantCounters);
    kCounters[2].set(u[G.M_GC_TOMBS], instantCounters);
    kCounters[3].set(crcOk ? 1 : 0, true);
  } else if (mode === 1) {
    m0k.textContent = "HLL++ EST";
    m1k.textContent = "BLOOM FP";
    m2k.textContent = "CMS OVEREST";
    m3k.textContent = "MINHASH J";
    m0v.className = f[G.P_HLL_ERR_PCT] < 8 ? "se-odo-v ok" : "se-odo-v accent";
    m1v.className = "se-odo-v cyan";
    m2v.className = u[G.P_CMS_CONSERV] ? "se-odo-v ok" : "se-odo-v accent";
    m3v.className = "se-odo-v cyan";
    kCounters[0].format = (v) => `${v.toFixed(0)}/${u[G.P_TRUE_DISTINCT]} (${f[G.P_HLL_ERR_PCT].toFixed(1)}%)`;
    kCounters[1].format = (v) => `${v.toFixed(2)}% (TH ${(f[G.P_BLOOM_FP_TH] * 100).toFixed(1)}%)`;
    kCounters[2].format = (v) => `+${v.toFixed(2)} ERR`;
    kCounters[3].format = (v) => `${v.toFixed(3)} / ${f[G.P_MH_TRUE].toFixed(2)}`;
    kCounters[0].set(f[G.P_HLL_EST], instantCounters);
    kCounters[1].set(f[G.P_BLOOM_FP_OBS] * 100, instantCounters);
    kCounters[2].set(f[G.P_CMS_AVG_ERR], instantCounters);
    kCounters[3].set(f[G.P_MH_EST], instantCounters);
  } else if (mode === 2) {
    const nodes = gU32At(OFF.R_NODES, 8 * 8);
    const magLoads = [];
    for (let i = 0; i < 8; i++) if (nodes[i * 8] && nodes[i * 8 + 1]) magLoads.push(nodes[i * 8 + 5]);
    const gini = computeGini(magLoads);
    m0k.textContent = "RING CHURN";
    m1k.textContent = "MAGLEV SKEW";
    m2k.textContent = "GINI COEFF";
    m3k.textContent = "RF=3 ZONES";
    m0v.className = f[G.R_RING_CHURN] < 35 ? "se-odo-v ok" : "se-odo-v accent";
    m1v.className = "se-odo-v cyan";
    m2v.className = gini < 0.08 ? "se-odo-v ok" : "se-odo-v accent";
    m3v.className = u[G.R_ZONE_OK] ? "se-odo-v ok" : "se-odo-v danger";
    kCounters[0].format = (v) => `${v.toFixed(1)}% MOVED`;
    kCounters[1].format = (v) => `${v.toFixed(3)}× (M=251)`;
    kCounters[2].format = (v) => `${v.toFixed(3)} · ${u[G.R_HEALTHY_CNT]}/${u[G.R_NODE_CNT]} UP`;
    kCounters[3].format = (v) => v >= 0.5 ? "3/3 DISTINCT" : "DEGRADED";
    kCounters[0].set(f[G.R_RING_CHURN], instantCounters);
    kCounters[1].set(f[G.R_MAGLEV_SKEW], instantCounters);
    kCounters[2].set(gini, instantCounters);
    kCounters[3].set(u[G.R_ZONE_OK], true);
  } else {
    const delta = f[G.W_S3_HIT] - f[G.W_LRU_HIT];
    const recSt = u[G.W_REC_STATUS];
    m0k.textContent = "WAL RECOVERY";
    m1k.textContent = "4KB FRAG";
    m2k.textContent = "S3-FIFO HIT";
    m3k.textContent = "vs LRU DELTA";
    m0v.className = recSt === 0 ? "se-odo-v ok" : recSt === 1 ? "se-odo-v accent" : "se-odo-v danger";
    m1v.className = u[G.W_PAGE_FRAG] > 0 ? "se-odo-v accent" : "se-odo-v ok";
    m2v.className = "se-odo-v ok";
    m3v.className = delta >= 0 ? "se-odo-v cyan" : "se-odo-v danger";
    kCounters[0].format = (v) => `LSN ${Math.round(v)}/${u[G.W_REC_CNT]} ${recSt === 0 ? "OK" : recSt === 1 ? "TORN" : "HALT"}`;
    kCounters[1].format = (v) => `${Math.round(v)} B (${u[G.W_PAGE_DEAD]} DEAD)`;
    kCounters[2].format = (v) => `${v.toFixed(1)}% (CLK ${f[G.W_CLK_HIT].toFixed(0)}%)`;
    kCounters[3].format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;
    kCounters[0].set(u[G.W_REC_VALID_LSN], instantCounters);
    kCounters[1].set(u[G.W_PAGE_FRAG], instantCounters);
    kCounters[2].set(f[G.W_S3_HIT], instantCounters);
    kCounters[3].set(delta, instantCounters);
  }
}

// =========================================================================
// CANVAS WORLD GEOMETRY & ARCHITECTURAL BACKDROP
// =========================================================================
function screenToWorld(sx, sy) {
  const z = Math.max(0.25, cam.zoom.x);
  return {
    x: (sx - W * 0.5) / z - cam.x.x,
    y: (sy - H * 0.5) / z - cam.y.x,
  };
}

function getStageFrame() {
  const padX = Math.max(16, Math.min(44, W * 0.03));
  const padTop = 18;
  const padBot = 34;
  const fw = Math.min(1380, Math.max(320, W - padX * 2));
  const fh = Math.min(680, Math.max(320, H - padTop - padBot));
  return {
    x: -fw * 0.5,
    y: -fh * 0.5 + (padTop - padBot) * 0.5,
    w: fw,
    h: fh,
  };
}

function drawDraftingDotGrid(camState) {
  const step = 32;
  const visStep = step * camState.zoom;
  if (visStep < 10) return;
  const ox = ((W * 0.5 + camState.x * camState.zoom) % visStep + visStep) % visStep;
  const oy = ((H * 0.5 + camState.y * camState.zoom) % visStep + visStep) % visStep;
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  for (let x = ox; x < W; x += visStep) {
    for (let y = oy; y < H; y += visStep) ctx.fillRect(x - 0.5, y - 0.5, 1.1, 1.1);
  }
  const major = visStep * 4;
  const mx = ((W * 0.5 + camState.x * camState.zoom) % major + major) % major;
  const my = ((H * 0.5 + camState.y * camState.zoom) % major + major) % major;
  ctx.strokeStyle = "rgba(156, 203, 219, 0.036)";
  ctx.lineWidth = 1;
  for (let x = mx; x < W; x += major) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke(); }
  for (let y = my; y < H; y += major) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke(); }
  ctx.restore();
}

function drawWorldHeader(x, y, w, eyebrow, title, badgeText, badgeCol = PAL.cyan) {
  ctx.save();
  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = "rgba(255, 190, 85, 0.85)";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(eyebrow, x, y + 8);

  ctx.font = `600 ${w < 540 ? 14 : 17}px ${FONT_SANS}`;
  ctx.fillStyle = PAL.ink;
  ctx.fillText(title, x, y + 27);

  if (badgeText && w >= 520) {
    ctx.font = `600 9.5px ${FONT_MONO}`;
    const bw = ctx.measureText(badgeText).width + 16;
    drawPill(x + w - bw, y + 9, badgeText, {
      bg: hexAlpha(badgeCol, 0.13),
      border: hexAlpha(badgeCol, 0.42),
      color: badgeCol,
      h: 20,
    });
  }

  const rule = ctx.createLinearGradient(x, y + 36, x + w, y + 36);
  rule.addColorStop(0, "rgba(255, 113, 61, 0.42)");
  rule.addColorStop(0.35, "rgba(255, 255, 255, 0.11)");
  rule.addColorStop(1, "rgba(255, 255, 255, 0.02)");
  ctx.strokeStyle = rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 36.5);
  ctx.lineTo(x + w, y + 36.5);
  ctx.stroke();
  ctx.restore();
}

function drawBezierArc(x1, y1, cx, cy, x2, y2, { color = PAL.cyan, width = 1.6, alpha = 0.8, glow = 8, dashed = false, pulse = -1 } = {}) {
  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, alpha));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  if (glow > 0) { ctx.shadowColor = color; ctx.shadowBlur = 0; }
  if (dashed) ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();

  if (pulse >= 0 && !reducedMotion) {
    const t = ((pulse % 1) + 1) % 1;
    const inv = 1 - t;
    const bx = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
    const by = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
    ctx.setLineDash([]);
    ctx.shadowColor = color;
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(bx, by, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// =========================================================================
// STAGE 0 — LSM COMPACTION (MemTable -> L0 -> L1 -> L2)
// =========================================================================
function renderLsmStage(dt, frame) {
  const u = gU32(), f = gF32();
  const mem = gU32At(OFF.M_MEM, 12 * 4);
  const meta = gU32At(OFF.M_SST_META, 12 * 12);
  const crcOk = u[G.M_CRC_OK] === 1;
  const wa = computeWriteAmp(u, meta);

  flushPulse.retarget(0); flushPulse.step(dt);
  compactPulse.retarget(0); compactPulse.step(dt);

  drawWorldHeader(
    frame.x, frame.y, frame.w,
    "STAGE 01 · LEVELED LSM-TREE ENGINE · BLOOM FILTER SKIP & CASTAGNOLI CRC32C",
    "MemTable → L0 → L1 → L2 Compaction Topology",
    crcOk ? `CRC32C OK · GC ${u[G.M_GC_TOMBS]} TOMBS · WA ${wa.toFixed(2)}×` : "SSTABLE CRC32C FAULT",
    crcOk ? PAL.emerald : PAL.fault
  );

  const topY = frame.y + 44;
  const bodyH = frame.h - 44;
  const compact = frame.w < 760;
  const leftW = compact ? frame.w : Math.floor(frame.w * 0.67);
  const gap = compact ? 0 : 16;
  const rightW = compact ? 0 : frame.w - leftW - gap;
  const lx = frame.x;

  // Main LSM Pipeline Well
  drawGlassWell(ctx, lx, topY, leftW, bodyH, 14, PAL, crcOk ? "rgba(156, 203, 219,0.28)" : "rgba(255, 129, 118,0.55)");
  drawPrecisionGraticule(ctx, lx + 10, topY + 10, leftW - 20, bodyH - 20, 8, 4);

  const pad = 14;
  const innerX = lx + pad;
  const innerW = leftW - pad * 2;
  const labelW = compact ? 64 : 106;
  const bayX = innerX + labelW;
  const bayW = innerW - labelW;

  // Tier vertical bands: compact MemTable + spacious gaps for glowing flush/merge Bezier arcs
  const gapY = 20;
  const memH = Math.min(82, Math.max(66, Math.floor(bodyH * 0.17)));
  const sstH = Math.floor((bodyH - pad * 2 - memH - gapY * 3) / 3);
  const tierY = [
    topY + pad,
    topY + pad + memH + gapY,
    topY + pad + memH + gapY + sstH + gapY,
    topY + pad + memH + gapY + (sstH + gapY) * 2,
  ];
  const tierHeights = [memH, sstH, sstH, sstH];

  // Determine hovered SSTable key range for cross-level focus highlight
  const hovSst = hoveredId && hoveredId.startsWith("sst:") ? Number(hoveredId.slice(4)) : -1;
  const hovMin = hovSst >= 0 && meta[hovSst * 12] ? meta[hovSst * 12 + 5] : -1;
  const hovMax = hovSst >= 0 && meta[hovSst * 12] ? meta[hovSst * 12 + 6] : -1;

  // Compute SSTable slot centers for glowing flush/merge Bezier arcs
  const slotW = (bayW - 18) / 4;
  const slotCenter = (lvl, s) => ({
    x: bayX + s * (slotW + 6) + slotW * 0.5,
    yTop: tierY[lvl + 1],
    yBot: tierY[lvl + 1] + sstH,
  });

  // Draw glowing flush & compaction Bezier arcs BEFORE cards
  const memCx = bayX + bayW * 0.5;
  const memBot = tierY[0] + memH;
  for (let s = 0; s < 4; s++) {
    if (meta[s * 12]) {
      const dst = slotCenter(0, s);
      const boost = flushPulse.x;
      drawBezierArc(memCx, memBot - 2, (memCx + dst.x) * 0.5, memBot + gapY * 0.65, dst.x, dst.yTop + 1, {
        color: PAL.accent,
        width: 1.7 + boost * 2.2,
        alpha: 0.55 + boost * 0.45,
        glow: 10 + boost * 14,
        pulse: simTime * 0.45 + s * 0.25,
      });
    }
  }
  // L0 -> L1 merge arcs
  for (let s0 = 0; s0 < 4; s0++) {
    if (!meta[s0 * 12]) continue;
    for (let s1 = 0; s1 < 4; s1++) {
      if (!meta[(4 + s1) * 12]) continue;
      const a = slotCenter(0, s0), b = slotCenter(1, s1);
      const boost = compactPulse.x;
      const midX = (a.x + b.x) * 0.5 + (s0 === s1 ? 26 : 0);
      drawBezierArc(a.x, a.yBot - 1, midX, (a.yBot + b.yTop) * 0.5, b.x, b.yTop + 1, {
        color: PAL.gold,
        width: 1.6 + boost * 2.0,
        alpha: 0.48 + boost * 0.50,
        glow: 9 + boost * 12,
        pulse: simTime * 0.36 + (s0 + s1) * 0.19,
      });
    }
  }
  // L1 -> L2 bottom GC merge arcs
  for (let s1 = 0; s1 < 4; s1++) {
    if (!meta[(4 + s1) * 12]) continue;
    for (let s2 = 0; s2 < 4; s2++) {
      if (!meta[(8 + s2) * 12]) continue;
      const a = slotCenter(1, s1), b = slotCenter(2, s2);
      const boost = compactPulse.x;
      const midX = (a.x + b.x) * 0.5 + (s1 === s2 ? 26 : 0);
      drawBezierArc(a.x, a.yBot - 1, midX, (a.yBot + b.yTop) * 0.5, b.x, b.yTop + 1, {
        color: PAL.emerald,
        width: 1.6 + boost * 2.0,
        alpha: 0.50 + boost * 0.48,
        glow: 9 + boost * 12,
        pulse: simTime * 0.32 + (s1 + s2) * 0.21,
      });
    }
  }

  // Tier 0: MemTable Bank
  const memCnt = u[G.M_MEM_CNT];
  ctx.save();
  ctx.font = `600 10px ${FONT_MONO}`;
  ctx.fillStyle = PAL.accent;
  ctx.fillText("MEMTABLE", innerX, tierY[0] + 18);
  ctx.fillStyle = PAL.muted;
  ctx.font = `500 9px ${FONT_MONO}`;
  ctx.fillText(`${memCnt} / 12 SLOTS`, innerX, tierY[0] + 32);
  // Capacity mini meter
  const capW = Math.min(76, labelW - 14);
  roundRect(ctx, innerX, tierY[0] + 40, capW, 5, 2.5);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fill();
  roundRect(ctx, innerX, tierY[0] + 40, Math.max(3, capW * (memCnt / 12)), 5, 2.5);
  ctx.fillStyle = memCnt >= 10 ? PAL.fault : PAL.accent;
  ctx.fill();

  const mCols = 6, mRows = 2;
  const chipW = (bayW - (mCols - 1) * 5) / mCols;
  const chipH = Math.min(34, (memH - 10) / mRows);
  const selKey = u[G.M_KEY_ID];

  for (let i = 0; i < 12; i++) {
    const col = i % mCols, row = Math.floor(i / mCols);
    const cx = bayX + col * (chipW + 5);
    const cy = tierY[0] + 4 + row * (chipH + 5);
    const occupied = i < memCnt;
    if (!occupied) {
      roundRect(ctx, cx, cy, chipW, chipH, 6);
      ctx.fillStyle = "rgba(255,255,255,0.02)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      ctx.stroke();
      continue;
    }
    const k = mem[i * 4], v = mem[i * 4 + 1], sq = mem[i * 4 + 2], tb = mem[i * 4 + 3] !== 0;
    const isSel = k === selKey;
    const isHov = hoveredId === `mem:${i}`;
    roundRect(ctx, cx, cy, chipW, chipH, 6);
    ctx.fillStyle = tb ? "rgba(255, 129, 118,0.16)" : isSel ? "rgba(255,190,85,0.18)" : "rgba(155, 216, 178,0.11)";
    ctx.fill();
    ctx.strokeStyle = isHov || isSel ? PAL.gold : tb ? "rgba(255, 129, 118,0.58)" : "rgba(155, 216, 178,0.42)";
    ctx.lineWidth = isHov || isSel ? 1.5 : 1;
    ctx.stroke();

    ctx.fillStyle = tb ? "#ff8ca0" : PAL.ink;
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.fillText(tb ? `${kName(k)}:DEL` : `${kName(k)}=${v}`, cx + 6, cy + chipH * 0.5);
    if (chipW > 86) {
      ctx.fillStyle = PAL.muted;
      ctx.font = `500 8px ${FONT_MONO}`;
      ctx.textAlign = "right";
      ctx.fillText(`#${sq}`, cx + chipW - 5, cy + chipH * 0.5);
      ctx.textAlign = "left";
    }
    hitRegions.push({ id: `mem:${i}`, x: cx, y: cy, w: chipW, h: chipH, key: k });
    snapCandidates.push({ x: cx + chipW * 0.5, y: cy + chipH * 0.5, label: tb ? `${kName(k)} TOMBSTONE #${sq}` : `${kName(k)}=${v} (seq #${sq})` });
  }
  ctx.restore();

  // Tiers 1..3: L0, L1, L2 SSTables
  const lvlNames = ["L0 UNSORTED", "L1 MERGED", "L2 BOTTOM GC"];
  const lvlSub = ["overlapping", "key-disjoint", "tombstones GC'd"];
  const lvlCols = [PAL.gold, PAL.cyan, PAL.emerald];

  for (let lvl = 0; lvl < 3; lvl++) {
    const ry = tierY[lvl + 1];
    const tierH = tierHeights[lvl + 1];
    ctx.save();
    ctx.font = `600 9.8px ${FONT_MONO}`;
    ctx.fillStyle = lvlCols[lvl];
    ctx.fillText(lvlNames[lvl], innerX, ry + 18);
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(lvlSub[lvl], innerX, ry + 32);
    if (lvl === 2 && u[G.M_GC_TOMBS] > 0) {
      drawPill(innerX, ry + 40, `GC:${u[G.M_GC_TOMBS]}`, {
        bg: "rgba(155, 216, 178,0.16)", border: "rgba(155, 216, 178,0.48)", color: PAL.emerald, h: 16, padX: 6,
        font: `600 8.5px ${FONT_MONO}`,
      });
    }

    for (let s = 0; s < 4; s++) {
      const slot = lvl * 4 + s;
      const m = slot * 12;
      const sx = bayX + s * (slotW + 6);
      const active = meta[m] !== 0;

      if (!active) {
        roundRect(ctx, sx, ry, slotW, tierH, 9);
        ctx.fillStyle = "rgba(255,255,255,0.015)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.06)";
        ctx.setLineDash([3, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(140,151,171,0.32)";
        ctx.font = `500 9px ${FONT_MONO}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("EMPTY BAY", sx + slotW * 0.5, ry + tierH * 0.5);
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        continue;
      }

      const tid = meta[m + 1], cnt = meta[m + 3], tombs = meta[m + 4];
      const minK = meta[m + 5], maxK = meta[m + 6], crc = meta[m + 7], ok = meta[m + 8] === 1;
      const isHov = hovSst === slot;
      const overlapsHov = hovSst >= 0 && !(maxK < hovMin || minK > hovMax);
      const containsSel = selKey >= minK && selKey <= maxK;
      const cardCol = ok ? lvlCols[lvl] : PAL.fault;
      const alpha = hovSst >= 0 && !isHov && !overlapsHov ? 0.36 : 1.0;

      ctx.save();
      ctx.globalAlpha = alpha;
      // 2.5D card elevation
      roundRect(ctx, sx, ry + (isHov ? -2 : 0), slotW, tierH, 9);
      const bgGrad = ctx.createLinearGradient(sx, ry, sx, ry + tierH);
      bgGrad.addColorStop(0, ok ? "#1b1e21" : "#1b1e21");
      bgGrad.addColorStop(1, ok ? "#0e1012" : "#0e1012");
      ctx.fillStyle = bgGrad;
      ctx.fill();
      ctx.strokeStyle = isHov ? "#ffffff" : containsSel ? PAL.gold : hexAlpha(cardCol, 0.58);
      ctx.lineWidth = isHov || containsSel ? 1.6 : 1.1;
      if (isHov || !ok) { ctx.shadowColor = cardCol; ctx.shadowBlur = 0; }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Top accent edge
      ctx.fillStyle = cardCol;
      roundRect(ctx, sx + 1, ry + (isHov ? -2 : 0), slotW - 2, 2.5, 2);
      ctx.fill();

      const cy0 = ry + (isHov ? -2 : 0);
      ctx.fillStyle = ok ? PAL.ink : "#ff8da0";
      ctx.font = `600 10px ${FONT_MONO}`;
      ctx.fillText(`SST#${tid}`, sx + 8, cy0 + 17);

      ctx.fillStyle = tombs > 0 ? PAL.gold : PAL.muted;
      ctx.font = `500 8.8px ${FONT_MONO}`;
      ctx.textAlign = "right";
      ctx.fillText(`${cnt}e${tombs > 0 ? `/${tombs}t` : ""}`, sx + slotW - 8, cy0 + 17);
      ctx.textAlign = "left";

      // Key-Range Span Bar across [k00..k63]
      const rbx = sx + 8, rby = cy0 + 25, rbw = slotW - 16, rbh = 8;
      roundRect(ctx, rbx, rby, rbw, rbh, 4);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fill();
      const fMin = minK / 63, fMax = Math.max(fMin + 0.04, maxK / 63);
      roundRect(ctx, rbx + fMin * rbw, rby, Math.max(5, (fMax - fMin) * rbw), rbh, 4);
      ctx.fillStyle = cardCol;
      ctx.fill();
      if (containsSel) {
        const kx = rbx + (selKey / 63) * rbw;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(kx - 1, rby - 2, 2, rbh + 4);
      }

      ctx.fillStyle = PAL.muted;
      ctx.font = `500 8.5px ${FONT_MONO}`;
      ctx.fillText(`[${kName(minK)}..${kName(maxK)}]`, sx + 8, cy0 + 45);
      ctx.textAlign = "right";
      ctx.fillStyle = ok ? PAL.emerald : PAL.fault;
      ctx.fillText(ok ? hex32(crc).slice(2, 8) : "BAD CRC", sx + slotW - 8, cy0 + 45);
      ctx.textAlign = "left";

      // Inline sample key-value pills read directly from OFF.M_SST_DATA
      if (tierH >= 96 && slotW >= 130) {
        const sData = gU32At(OFF.M_SST_DATA + slot * 512, Math.min(cnt, 4) * 4);
        const shown = Math.min(cnt, 4);
        const pColW = (slotW - 20) / 2;
        for (let ei = 0; ei < shown; ei++) {
          const ek = sData[ei * 4], ev = sData[ei * 4 + 1], etb = sData[ei * 4 + 3] !== 0;
          const px = sx + 8 + (ei % 2) * (pColW + 4);
          const py = cy0 + 53 + Math.floor(ei / 2) * 16;
          roundRect(ctx, px, py, pColW, 13, 3);
          ctx.fillStyle = etb ? "rgba(255, 129, 118,0.16)" : "rgba(255,255,255,0.045)";
          ctx.fill();
          ctx.fillStyle = etb ? "#ff8da0" : PAL.ink;
          ctx.font = `500 8px ${FONT_MONO}`;
          ctx.fillText(etb ? `${kName(ek)}:DEL` : `${kName(ek)}=${ev}`, px + 4, py + 9.5);
        }
      }

      // 96-bit Bloom filter micro-LED matrix (3 rows × 32 bits from meta[m+9..11])
      if (tierH >= 66) {
        const bx0 = sx + 8, by0 = cy0 + tierH - 18, bwTot = slotW - 16;
        const cellW = bwTot / 32;
        for (let r = 0; r < 3; r++) {
          const word = meta[m + 9 + r];
          for (let b = 0; b < 32; b++) {
            const on = (word & (1 << b)) !== 0;
            ctx.fillStyle = on ? cardCol : "rgba(255,255,255,0.06)";
            ctx.fillRect(bx0 + b * cellW, by0 + r * 4, Math.max(1.2, cellW - 0.8), 2.8);
          }
        }
      }
      ctx.restore();

      hitRegions.push({ id: `sst:${slot}`, x: sx, y: ry, w: slotW, h: tierH });
      snapCandidates.push({
        x: sx + slotW * 0.5, y: ry + tierH * 0.5,
        label: `SST#${tid} L${lvl} [${kName(minK)}..${kName(maxK)}] ${ok ? "CRC OK" : "CRC FAIL"}`,
      });
    }
    ctx.restore();
  }

  // Right Inspector Column (desktop/tablet)
  if (!compact && rightW > 180) {
    const rx = lx + leftW + gap;
    const topCardH = Math.floor(bodyH * 0.56);
    const botCardY = topY + topCardH + 12;
    const botCardH = bodyH - topCardH - 12;

    // Top-right: Point Lookup Cascade & Audit
    drawGlassWell(ctx, rx, topY, rightW, topCardH, 14, PAL, "rgba(255,190,85,0.32)");
    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.gold;
    ctx.fillText("POINT LOOKUP CASCADE", rx + 14, topY + 22);
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.ink;
    ctx.fillText(`KEY ${kName(selKey)}`, rx + rightW - 14, topY + 22);
    ctx.textAlign = "left";

    const stNames = ["NOT FOUND", "FOUND (LIVE)", "TOMBSTONE (DEL)"];
    const stCols = [PAL.muted, PAL.emerald, PAL.fault];
    const lst = u[G.M_LAST_LOOKUP];
    const llvl = u[G.M_LAST_LEVEL];
    const lvlStr = llvl === 0 ? "MemTable" : llvl <= 3 ? `L${llvl - 1} SSTable` : "—";

    const verdictY = topY + 34;
    roundRect(ctx, rx + 14, verdictY, rightW - 28, 42, 8);
    ctx.fillStyle = hexAlpha(stCols[lst] || PAL.muted, 0.12);
    ctx.fill();
    ctx.strokeStyle = hexAlpha(stCols[lst] || PAL.muted, 0.42);
    ctx.stroke();
    ctx.fillStyle = stCols[lst] || PAL.muted;
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.fillText(stNames[lst] || "NOT FOUND", rx + 24, verdictY + 18);
    ctx.fillStyle = PAL.ink;
    ctx.font = `500 9.5px ${FONT_MONO}`;
    ctx.fillText(`VAL=${u[G.M_LAST_VAL]}  ·  TIER=${lvlStr}`, rx + 24, verdictY + 33);

    const auditRows = [
      ["Sequence Counter", `#${u[G.M_SEQ]}`, PAL.cyan],
      ["Live Keys (0..63)", `${u[G.M_LIVE_KEYS]} active`, PAL.ink],
      ["Compactions Run", `${u[G.M_COMPACTIONS]} merges`, PAL.gold],
      ["Tombstones GC'd", `${u[G.M_GC_TOMBS]} at L2`, PAL.emerald],
      ["Bloom Probes / Skips", `${u[G.M_BLOOM_PROBES]} / ${u[G.M_BLOOM_SKIPS]}`, PAL.cyan],
      ["Write Amplification", `${wa.toFixed(2)}× est`, PAL.accent],
      ["Castagnoli CRC32C", crcOk ? "ALL VERIFIED" : "TAMPER FAULT", crcOk ? PAL.emerald : PAL.fault],
    ];
    const rowStep = Math.max(18, Math.floor((topCardH - 96) / auditRows.length));
    auditRows.forEach((r, i) => {
      const y = verdictY + 62 + i * rowStep;
      ctx.fillStyle = PAL.muted;
      ctx.font = `500 9.5px ${FONT_MONO}`;
      ctx.fillText(r[0], rx + 14, y);
      ctx.fillStyle = r[2];
      ctx.font = `600 9.5px ${FONT_MONO}`;
      ctx.textAlign = "right";
      ctx.fillText(r[1], rx + rightW - 14, y);
      ctx.textAlign = "left";
    });
    ctx.restore();

    // Bottom-right: Bloom Skip Gauge & Level Occupancy Bars
    drawGlassWell(ctx, rx, botCardY, rightW, botCardH, 14, PAL, "rgba(155, 216, 178,0.30)");
    ctx.save();
    const skipRatio = f[G.M_BLOOM_RATIO];
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.emerald;
    ctx.fillText("BLOOM NEGATIVE-LOOKUP SKIP", rx + 14, botCardY + 22);
    ctx.textAlign = "right";
    ctx.fillText(`${(skipRatio * 100).toFixed(1)}%`, rx + rightW - 14, botCardY + 22);
    ctx.textAlign = "left";

    const gx = rx + 14, gy = botCardY + 32, gw = rightW - 28;
    roundRect(ctx, gx, gy, gw, 16, 6);
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fill();
    const fillW = Math.max(6, gw * Math.min(1, skipRatio));
    const gGrad = ctx.createLinearGradient(gx, gy, gx + fillW, gy);
    gGrad.addColorStop(0, PAL.cyan);
    gGrad.addColorStop(1, PAL.emerald);
    roundRect(ctx, gx, gy, fillW, 16, 6);
    ctx.fillStyle = gGrad;
    ctx.fill();

    // Tier occupancy breakdown
    const counts = [memCnt, 0, 0, 0];
    for (let s = 0; s < 12; s++) if (meta[s * 12]) counts[meta[s * 12 + 2] + 1] += meta[s * 12 + 3];
    const barNames = ["MEM", "L0", "L1", "L2"];
    const barCols = [PAL.accent, PAL.gold, PAL.cyan, PAL.emerald];
    const rowH2 = Math.max(20, Math.floor((botCardH - 72) / 4));
    for (let i = 0; i < 4; i++) {
      const y = gy + 32 + i * rowH2;
      ctx.fillStyle = barCols[i];
      ctx.font = `600 9px ${FONT_MONO}`;
      ctx.fillText(barNames[i], gx, y + 9);
      const bx = gx + 34, bw = gw - 74;
      roundRect(ctx, bx, y + 1, bw, 10, 4);
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fill();
      roundRect(ctx, bx, y + 1, Math.max(3, bw * Math.min(1, counts[i] / 28)), 10, 4);
      ctx.fillStyle = barCols[i];
      ctx.fill();
      ctx.fillStyle = PAL.ink;
      ctx.textAlign = "right";
      ctx.fillText(`${counts[i]}r`, gx + gw, y + 9);
      ctx.textAlign = "left";
    }
    ctx.restore();
  }
}

// =========================================================================
// STAGE 1 — BLOOM / HLL++ / CMS / QUANTILE / MINHASH
// =========================================================================
function renderSketchStage(dt, frame) {
  const u = gU32(), f = gF32();
  const bloom = gU32At(OFF.P_BLOOM, 64);
  const hll = gU8At(OFF.P_HLL, 256);
  const top = gU32At(OFF.P_TOP, 32);
  const qh = gU32At(OFF.P_Q_HIST, 64);
  const mhA = gU32At(OFF.P_MH_A, 32);
  const mhB = gU32At(OFF.P_MH_B, 32);

  ingestPulse.retarget(0); ingestPulse.step(dt);

  const distTag = u[G.P_DIST] === 0 ? `ZIPF s=${f[G.P_ZIPF_S].toFixed(2)}` : "UNIFORM";
  drawWorldHeader(
    frame.x, frame.y, frame.w,
    "STAGE 02 · SUB-LINEAR STREAMING SKETCHES · 2048b BLOOM · HLL++ · CMS · MINHASH",
    "Probabilistic Data Structures Observatory",
    `${u[G.P_TOTAL_OBS]} EVENTS · ${distTag} · HLL ERR ${f[G.P_HLL_ERR_PCT].toFixed(1)}%`,
    PAL.cyan
  );

  const topY = frame.y + 44;
  const bodyH = frame.h - 44;
  const gap = 14;
  const compact = frame.w < 700;
  const colW = compact ? frame.w : Math.floor((frame.w - gap) * 0.5);
  const rowH = Math.floor((bodyH - gap) * 0.5);
  const rx = frame.x + colW + gap;
  const by = topY + rowH + gap;

  // --- QUADRANT 1 (TOP-LEFT): 2048-BIT BLOOM FILTER MATRIX (64x32) ---
  drawGlassWell(ctx, frame.x, topY, colW, rowH, 14, PAL, "rgba(156, 203, 219,0.34)");
  ctx.save();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.cyan;
  ctx.fillText("2048-BIT BLOOM FILTER ARRAY (k=4)", frame.x + 14, topY + 21);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.ink;
  ctx.fillText(`FILL ${(f[G.P_BLOOM_FILL] * 100).toFixed(1)}% · FP ${(f[G.P_BLOOM_FP_OBS] * 100).toFixed(2)}% (TH ${(f[G.P_BLOOM_FP_TH] * 100).toFixed(2)}%)`, frame.x + colW - 14, topY + 21);
  ctx.textAlign = "left";

  const bmx = frame.x + 14, bmy = topY + 32;
  const bmw = colW - 28, bmh = rowH - 46;
  const bCols = 64, bRows = 32;
  const cw = bmw / bCols, ch = bmh / bRows;
  const boost = ingestPulse.x;

  for (let bit = 0; bit < 2048; bit++) {
    const word = bloom[bit >> 5];
    const on = (word & (1 << (bit & 31))) !== 0;
    const c = bit % bCols;
    const r = Math.floor(bit / bCols);
    const px = bmx + c * cw, py = bmy + r * ch;
    if (on) {
      const shimmer = !reducedMotion ? 0.8 + 0.2 * Math.sin(simTime * 2.2 + c * 0.2 + r * 0.3) : 1;
      ctx.fillStyle = boost > 0.15 ? PAL.gold : hexAlpha(PAL.cyan, 0.72 * shimmer + 0.28);
      ctx.fillRect(px + 0.4, py + 0.4, Math.max(1.5, cw - 1.0), Math.max(1.5, ch - 1.0));
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.04)";
      ctx.fillRect(px + 0.5, py + 0.5, Math.max(1.2, cw - 1.2), Math.max(1.2, ch - 1.2));
    }
  }
  ctx.restore();

  // --- QUADRANT 2 (TOP-RIGHT): HLL++ 256-REGISTER HEATMAP (32x8) ---
  if (!compact) {
    drawGlassWell(ctx, rx, topY, colW, rowH, 14, PAL, "rgba(155, 216, 178,0.34)");
    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.emerald;
    ctx.fillText("HYPERLOGLOG++ 256 REGISTERS (p=8)", rx + 14, topY + 21);
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.ink;
    ctx.fillText(`EST ${f[G.P_HLL_EST].toFixed(1)} vs TRUE ${u[G.P_TRUE_DISTINCT]} (ERR ${f[G.P_HLL_ERR_PCT].toFixed(2)}%)`, rx + colW - 14, topY + 21);
    ctx.textAlign = "left";

    const hmx = rx + 14, hmy = topY + 32;
    const hmw = colW - 28, hmh = rowH - 60;
    const hCols = 32, hRows = 8;
    const hcw = hmw / hCols, hch = hmh / hRows;

    for (let i = 0; i < 256; i++) {
      const v = hll[i];
      const c = i % hCols, r = Math.floor(i / hCols);
      const px = hmx + c * hcw, py = hmy + r * hch;
      let col = "rgba(255,255,255,0.035)";
      if (v > 0) {
        if (v <= 2) col = hexAlpha(PAL.cyan, 0.25 + v * 0.16);
        else if (v <= 4) col = hexAlpha(PAL.emerald, 0.42 + (v - 2) * 0.22);
        else if (v <= 6) col = hexAlpha(PAL.gold, 0.65 + (v - 4) * 0.15);
        else col = PAL.accent;
      }
      roundRect(ctx, px + 1, py + 1, Math.max(2, hcw - 2), Math.max(2, hch - 2), 2.5);
      ctx.fillStyle = col;
      ctx.fill();
      if (v >= 5) {
        ctx.strokeStyle = "rgba(255,255,255,0.35)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      if (i % 4 === 0) {
        snapCandidates.push({ x: px + hcw * 0.5, y: py + hch * 0.5, label: `HLL reg[${i}] ρ=${v}` });
      }
    }
    // Scale legend
    const legY = topY + rowH - 13;
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText("ρ=0 (empty)", hmx, legY);
    ctx.fillStyle = PAL.cyan; ctx.fillText("ρ=1..2", hmx + 86, legY);
    ctx.fillStyle = PAL.emerald; ctx.fillText("ρ=3..4", hmx + 144, legY);
    ctx.fillStyle = PAL.gold; ctx.fillText("ρ=5..6", hmx + 202, legY);
    ctx.fillStyle = PAL.accent; ctx.fillText("ρ≥7 (rare tail)", hmx + 260, legY);
    ctx.restore();
  }

  // --- QUADRANT 3 (BOTTOM-LEFT): COUNT-MIN SKETCH TOP-8 HEAVY HITTERS ---
  drawGlassWell(ctx, frame.x, by, colW, rowH, 14, PAL, "rgba(255,190,85,0.30)");
  ctx.save();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.gold;
  ctx.fillText(`COUNT-MIN SKETCH HEAVY HITTERS (${u[G.P_CMS_CONSERV] ? "CONSERVATIVE" : "STANDARD"})`, frame.x + 14, by + 21);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.muted;
  ctx.fillText(`MEAN +${f[G.P_CMS_AVG_ERR].toFixed(2)} ERR`, frame.x + colW - 14, by + 21);
  ctx.textAlign = "left";

  let maxC = 10;
  for (let i = 0; i < 8; i++) maxC = Math.max(maxC, top[i * 4 + 2], top[i * 4 + 1]);
  const rStep = (rowH - 42) / 8;
  for (let i = 0; i < 8; i++) {
    const id = top[i * 4], tru = top[i * 4 + 1], est = top[i * 4 + 2], err = top[i * 4 + 3];
    const y = by + 32 + i * rStep;
    const bh = Math.max(9, Math.min(14, rStep - 5));
    ctx.fillStyle = PAL.ink;
    ctx.font = `600 9px ${FONT_MONO}`;
    ctx.fillText(`id#${String(id).padStart(3, "0")}`, frame.x + 14, y + bh * 0.78);

    const bx = frame.x + 68, bw = colW - 178;
    roundRect(ctx, bx, y, bw, bh, 4);
    ctx.fillStyle = "rgba(255,255,255,0.045)";
    ctx.fill();
    // CMS estimate bar (gold halo)
    if (est > 0) {
      roundRect(ctx, bx, y, Math.max(3, (est / maxC) * bw), bh, 4);
      ctx.fillStyle = err > 0 ? "rgba(255,190,85,0.62)" : "rgba(155, 216, 178,0.45)";
      ctx.fill();
    }
    // Exact true frequency bar (emerald core)
    if (tru > 0) {
      roundRect(ctx, bx, y + 1.5, Math.max(3, (tru / maxC) * bw), bh - 3, 3);
      ctx.fillStyle = PAL.emerald;
      ctx.fill();
    }

    ctx.textAlign = "right";
    ctx.fillStyle = err === 0 ? PAL.emerald : PAL.gold;
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.fillText(`${tru}/${est} (+${err})`, frame.x + colW - 14, y + bh * 0.78);
    ctx.textAlign = "left";
    snapCandidates.push({ x: bx + (tru / maxC) * bw, y: y + bh * 0.5, label: `id#${id} true=${tru} cms=${est} (+${err})` });
  }
  ctx.restore();

  // --- QUADRANT 4 (BOTTOM-RIGHT): QUANTILE LATENCY PHOSPHOR TRACE & MINHASH k=32 ---
  if (!compact) {
    drawGlassWell(ctx, rx, by, colW, rowH, 14, PAL, "rgba(255, 113, 61,0.30)");
    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.accent;
    ctx.fillText("QUANTILESKETCH p50 / p95 / p99 & MINHASH (k=32)", rx + 14, by + 21);
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.cyan;
    ctx.fillText(`J=${f[G.P_MH_EST].toFixed(3)} / ${f[G.P_MH_TRUE].toFixed(3)}`, rx + colW - 14, by + 21);
    ctx.textAlign = "left";

    const qx = rx + 14, qy = by + 32, qw = colW - 28, qhPx = Math.max(60, rowH - 96);
    drawPrecisionGraticule(ctx, qx, qy, qw, qhPx, 8, 4);
    let qMax = 1;
    for (let i = 0; i < 64; i++) qMax = Math.max(qMax, qh[i]);

    const barW = qw / 64;
    const tracePts = [];
    for (let i = 0; i < 64; i++) {
      const h = (qh[i] / qMax) * (qhPx - 8);
      ctx.fillStyle = i >= 48 ? "rgba(255, 129, 118,0.34)" : "rgba(156, 203, 219,0.22)";
      ctx.fillRect(qx + i * barW, qy + qhPx - h, Math.max(1, barW - 1), h);
      tracePts.push([qx + (i + 0.5) * barW, qy + qhPx - h]);
    }
    drawPhosphorTrace(ctx, tracePts, { color: PAL.cyan, width: 1.5, bloom: 10, fillBottomY: qy + qhPx });

    const markQ = (ms, col, lbl) => {
      const x = qx + Math.min(1, ms / 96.0) * qw;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, qy);
      ctx.lineTo(x, qy + qhPx);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = col;
      ctx.font = `600 8.8px ${FONT_MONO}`;
      ctx.fillText(`${lbl} ${ms.toFixed(0)}ms`, Math.min(qx + qw - 58, x + 4), qy + 12);
    };
    markQ(f[G.P_Q50], PAL.emerald, "p50");
    markQ(f[G.P_Q95], PAL.gold, "p95");
    markQ(f[G.P_Q99], PAL.accent, "p99");

    // MinHash k=32 signature comparator strip
    const mhy = qy + qhPx + 14;
    ctx.fillStyle = PAL.muted;
    ctx.font = `500 8.6px ${FONT_MONO}`;
    ctx.fillText("MINHASH k=32 SIGNATURE MATCHES (GREEN = MATCH):", qx, mhy + 8);
    const cellW = qw / 32;
    for (let i = 0; i < 32; i++) {
      const eq = mhA[i] === mhB[i];
      roundRect(ctx, qx + i * cellW + 1, mhy + 14, Math.max(2, cellW - 2.5), 18, 3);
      ctx.fillStyle = eq ? PAL.emerald : "rgba(255,255,255,0.06)";
      ctx.fill();
      if (eq) {
        ctx.strokeStyle = "rgba(255,255,255,0.35)";
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

// =========================================================================
// STAGE 2 — MAGLEV HASH RING (Polar Vnodes, Migration Chords, Gini)
// =========================================================================
function renderRingStage(dt, frame) {
  const u = gU32(), f = gF32();
  const nodes = gU32At(OFF.R_NODES, 8 * 8);
  const pts = u[G.R_TOTAL_PTS];
  const pArr = gU32At(OFF.R_POINTS, pts * 3);
  const mag = gU32At(OFF.R_MAGLEV, 251);
  const baseRing = gU32At(OFF.R_BASE_RING, 256);

  ringPulse.retarget(0); ringPulse.step(dt);

  const selNode = u[G.R_SEL_NODE] & 7;
  const magLoads = [], ringLoads = [];
  for (let i = 0; i < 8; i++) {
    if (nodes[i * 8] && nodes[i * 8 + 1]) {
      ringLoads.push(nodes[i * 8 + 4]);
      magLoads.push(nodes[i * 8 + 5]);
    }
  }
  const giniRing = computeGini(ringLoads);
  const giniMag = computeGini(magLoads);

  drawWorldHeader(
    frame.x, frame.y, frame.w,
    "STAGE 03 · POLAR CONSISTENT HASH RING · GOOGLE MAGLEV M=251 · JUMP MONOTONICITY",
    "Virtual-Node Partition Ring & Key-Migration Chords",
    `${u[G.R_HEALTHY_CNT]}/${u[G.R_NODE_CNT]} UP · ${pts} VNODES · GINI ${giniMag.toFixed(3)} · ${u[G.R_JUMP_MONO_OK] ? "JUMP MONO PASS" : "MONO FAIL"}`,
    u[G.R_ZONE_OK] ? PAL.emerald : PAL.gold
  );

  const topY = frame.y + 44;
  const bodyH = frame.h - 44;
  const compact = frame.w < 760;
  const leftW = compact ? frame.w : Math.floor(frame.w * 0.48);
  const gap = compact ? 0 : 16;
  const rightW = compact ? 0 : frame.w - leftW - gap;

  // --- LEFT: POLAR CONSISTENT HASH RING ---
  drawGlassWell(ctx, frame.x, topY, leftW, bodyH, 14, PAL, "rgba(156, 203, 219,0.34)");
  const cx = frame.x + leftW * 0.5;
  const cy = topY + bodyH * 0.47;
  const rad = Math.min(leftW, bodyH) * 0.35;

  ctx.save();
  // Outer degree reticle & cardinal hex markers
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy, rad + 18, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, rad - 16, 0, Math.PI * 2); ctx.stroke();

  for (let t = 0; t < 36; t++) {
    const a = (t / 36) * Math.PI * 2 - Math.PI * 0.5;
    const major = t % 9 === 0;
    ctx.strokeStyle = major ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.08)";
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (rad + 14), cy + Math.sin(a) * (rad + 14));
    ctx.lineTo(cx + Math.cos(a) * (rad + (major ? 22 : 18)), cy + Math.sin(a) * (rad + (major ? 22 : 18)));
    ctx.stroke();
  }
  ctx.fillStyle = PAL.muted;
  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.fillText("0x00000000", cx, cy - rad - 26);
  ctx.fillText("0x80000000", cx, cy + rad + 34);
  ctx.textAlign = "left";
  ctx.fillText("0x4000", cx + rad + 25, cy + 3);
  ctx.textAlign = "right";
  ctx.fillText("0xC000", cx - rad - 25, cy + 3);
  ctx.textAlign = "left";

  // Helper: map 32-bit hash to polar angle
  const hashToAng = (h) => (h / 4294967296) * Math.PI * 2 - Math.PI * 0.5;

  // Compute representative angular centroid per node for migration chords
  const nodeFirstAng = new Float64Array(8).fill(-999);
  for (let i = 0; i < pts; i++) {
    const nd = pArr[i * 3 + 1] & 7;
    if (nodeFirstAng[nd] < -900) nodeFirstAng[nd] = hashToAng(pArr[i * 3]);
  }
  for (let n = 0; n < 8; n++) {
    if (nodeFirstAng[n] < -900) nodeFirstAng[n] = (n / 8) * Math.PI * 2 - Math.PI * 0.5;
  }

  // Draw color-coded vnode partition arcs around full 360° ring
  const hovNode = hoveredId && hoveredId.startsWith("node:") ? Number(hoveredId.slice(5)) : -1;
  if (pts > 0) {
    for (let i = 0; i < pts; i++) {
      const prevIdx = (i + pts - 1) % pts;
      const a0 = hashToAng(pArr[prevIdx * 3]);
      let a1 = hashToAng(pArr[i * 3]);
      if (i === 0) a1 += Math.PI * 2;
      const nd = pArr[i * 3 + 1] & 7;
      const isFocus = hovNode < 0 || hovNode === nd;
      const isSel = nd === selNode;

      ctx.beginPath();
      ctx.arc(cx, cy, rad, a0, a1);
      ctx.strokeStyle = hexAlpha(NODE_COLS[nd], isFocus ? (isSel ? 0.96 : 0.78) : 0.16);
      ctx.lineWidth = isSel ? 9 : 6.5;
      ctx.stroke();

      // Crisp vnode tick pip
      const px = cx + Math.cos(a1) * (rad + 6);
      const py = cy + Math.sin(a1) * (rad + 6);
      ctx.fillStyle = hexAlpha(NODE_COLS[nd], isFocus ? 1 : 0.25);
      ctx.beginPath();
      ctx.arc(px, py, isSel ? 2.8 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Animated Key-Migration Bezier Chords (baseline vs current ring owner for 256 test keys)
  const mix32js = (xIn) => {
    let x = (xIn ^ (xIn >>> 16)) >>> 0;
    x = Math.imul(x, 0x7feb352d) >>> 0;
    x = (x ^ (x >>> 15)) >>> 0;
    x = Math.imul(x, 0x846ca68b) >>> 0;
    return (x ^ (x >>> 16)) >>> 0;
  };
  const findOwnerJs = (h) => {
    if (pts === 0) return 0;
    let lo = 0, hi = pts;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (pArr[mid * 3] < h) lo = mid + 1; else hi = mid;
    }
    return pArr[(lo >= pts ? 0 : lo) * 3 + 1] & 7;
  };

  let drawnChords = 0;
  const boost = ringPulse.x;
  for (let ki = 0; ki < 256 && drawnChords < 28; ki += 2) {
    const kh = mix32js((Math.imul(ki, 2654435761) + 0x243f6a88) >>> 0);
    const curOwn = findOwnerJs(kh);
    const oldOwn = baseRing[ki] & 7;
    if (curOwn !== oldOwn) {
      const a1 = nodeFirstAng[oldOwn] + (ki % 7 - 3) * 0.04;
      const a2 = hashToAng(kh);
      const x1 = cx + Math.cos(a1) * (rad - 10), y1 = cy + Math.sin(a1) * (rad - 10);
      const x2 = cx + Math.cos(a2) * (rad - 10), y2 = cy + Math.sin(a2) * (rad - 10);
      drawBezierArc(x1, y1, cx, cy, x2, y2, {
        color: NODE_COLS[curOwn],
        width: 1.2 + boost * 1.4,
        alpha: 0.42 + boost * 0.45,
        glow: 8,
        pulse: simTime * 0.45 + drawnChords * 0.13,
      });
      drawnChords++;
    }
  }

  // RF=3 Distinct-Zone Probe Key & Replica Chords
  const pk = u[G.R_PROBE_KEY] & 255;
  const pkh = mix32js((Math.imul(pk, 2654435761) + 0x243f6a88) >>> 0);
  const pAng = hashToAng(pkh);
  const pkx = cx + Math.cos(pAng) * (rad + 14);
  const pky = cy + Math.sin(pAng) * (rad + 14);
  const repls = [u[G.R_REPL0], u[G.R_REPL1], u[G.R_REPL2]].filter((r) => r < 8);
  repls.forEach((rn, idx) => {
    const rAng = nodeFirstAng[rn];
    const rx2 = cx + Math.cos(rAng) * (rad - 8);
    const ry2 = cy + Math.sin(rAng) * (rad - 8);
    drawBezierArc(
      cx + Math.cos(pAng) * (rad - 8),
      cy + Math.sin(pAng) * (rad - 8),
      cx + (idx - 1) * 18,
      cy + (idx - 1) * 18,
      rx2, ry2,
      { color: idx === 0 ? PAL.gold : PAL.cyan, width: idx === 0 ? 2.1 : 1.5, alpha: 0.9, glow: 12, dashed: idx > 0, pulse: simTime * 0.6 + idx * 0.3 }
    );
  });
  ctx.fillStyle = PAL.gold;
  ctx.shadowColor = PAL.gold;
  ctx.shadowBlur = 0;
  ctx.beginPath(); ctx.arc(pkx, pky, 5, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  snapCandidates.push({ x: pkx, y: pky, label: `Probe key#${pk} → ${repls.map((x) => `n${x + 1}`).join(",")}` });

  // Center Telemetry Medallion
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(46, rad * 0.44), 0, Math.PI * 2);
  ctx.fillStyle = "rgba(7, 10, 16, 0.94)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = PAL.gold;
  ctx.font = `600 10px ${FONT_MONO}`;
  ctx.fillText(`PROBE KEY #${pk}`, cx, cy - 17);
  ctx.fillStyle = u[G.R_ZONE_OK] ? PAL.emerald : PAL.fault;
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillText(u[G.R_ZONE_OK] ? "RF=3 ZONES OK" : "UNDER-REPLICATED", cx, cy - 2);
  ctx.fillStyle = PAL.cyan;
  ctx.font = `500 9px ${FONT_MONO}`;
  ctx.fillText(repls.map((x) => `n${x + 1}(${ZONES[x % 3].slice(-1)})`).join(" → ") || "—", cx, cy + 13);
  ctx.fillStyle = PAL.muted;
  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillText(drawnChords > 0 ? `${drawnChords * 2}+ CHURN ARCS` : "0% CHURN (ANCHORED)", cx, cy + 28);
  ctx.textAlign = "left";

  // Node legend chips at bottom of ring well
  const legW = (leftW - 28) / 4;
  for (let i = 0; i < 8; i++) {
    const act = nodes[i * 8], hlth = nodes[i * 8 + 1], zn = nodes[i * 8 + 2];
    const lx = frame.x + 14 + (i % 4) * legW;
    const ly = topY + bodyH - 42 + Math.floor(i / 4) * 18;
    const isSel = i === selNode;
    ctx.fillStyle = !act ? "rgba(255,255,255,0.12)" : hlth ? NODE_COLS[i] : PAL.fault;
    roundRect(ctx, lx, ly - 7, 8, 8, 2);
    ctx.fill();
    ctx.fillStyle = isSel ? "#ffffff" : !act ? "rgba(140,151,171,0.4)" : hlth ? PAL.ink : PAL.fault;
    ctx.font = `${isSel ? 700 : 500} 9px ${FONT_MONO}`;
    ctx.fillText(`n${i + 1}:${ZONES[zn]}${!act ? "·OFF" : hlth ? "" : "·DRN"}`, lx + 12, ly);
    hitRegions.push({ id: `node:${i}`, x: lx - 2, y: ly - 10, w: legW - 4, h: 16, nodeIdx: i });
  }
  ctx.restore();

  // --- RIGHT COLUMN: MAGLEV STRIP, GINI BALANCE HISTOGRAM & CHURN ---
  if (!compact && rightW > 200) {
    const rx = frame.x + leftW + gap;
    const topH = Math.floor(bodyH * 0.61);
    const botY = topY + topH + 12;
    const botH = bodyH - topH - 12;

    drawGlassWell(ctx, rx, topY, rightW, topH, 14, PAL, "rgba(255,190,85,0.30)");
    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.gold;
    ctx.fillText("MAGLEV M=251 O(1) PERMUTATION & BALANCE GINI HISTOGRAM", rx + 14, topY + 21);
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.emerald;
    ctx.fillText(`GINI M:${giniMag.toFixed(3)} · R:${giniRing.toFixed(3)}`, rx + rightW - 14, topY + 21);
    ctx.textAlign = "left";

    // 251-slot Maglev luminous strip
    const sx0 = rx + 14, sy0 = topY + 32, sw = rightW - 28;
    const slotW = sw / 251;
    for (let s = 0; s < 251; s++) {
      const nd = mag[s];
      ctx.fillStyle = nd < 8 ? NODE_COLS[nd] : "#0e1012";
      ctx.fillRect(sx0 + s * slotW, sy0, Math.ceil(slotW), 16);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.strokeRect(sx0 + 0.5, sy0 + 0.5, sw - 1, 15);

    // Per-node balance bars (click any row to target node)
    const rStep = Math.floor((topH - 64) / 8);
    const idealMag = u[G.R_HEALTHY_CNT] > 0 ? 251 / u[G.R_HEALTHY_CNT] : 42;
    for (let i = 0; i < 8; i++) {
      const act = nodes[i * 8], hlth = nodes[i * 8 + 1], zn = nodes[i * 8 + 2];
      const rk = nodes[i * 8 + 4], ms = nodes[i * 8 + 5], jk = nodes[i * 8 + 6];
      const y = sy0 + 26 + i * rStep;
      const isSel = i === selNode;
      const isHov = hovNode === i;

      if (isSel || isHov) {
        roundRect(ctx, sx0 - 4, y - 2, sw + 8, rStep - 2, 6);
        ctx.fillStyle = isSel ? "rgba(255,190,85,0.09)" : "rgba(255,255,255,0.04)";
        ctx.fill();
      }
      ctx.fillStyle = !act ? "rgba(140,151,171,0.35)" : hlth ? NODE_COLS[i] : PAL.fault;
      ctx.font = `600 9.2px ${FONT_MONO}`;
      ctx.fillText(`${isSel ? "▸" : " "}n${i + 1} ${ZONES[zn]} ${!act ? "OFF" : hlth ? "UP " : "DRN"}`, sx0, y + 11);

      const bx = sx0 + 104, bw = sw - 236;
      roundRect(ctx, bx, y + 2, bw, 11, 4);
      ctx.fillStyle = "rgba(255,255,255,0.045)";
      ctx.fill();
      if (act && hlth) {
        // Maglev bar (solid) + Ring bar (thin cyan overlay)
        roundRect(ctx, bx, y + 2, Math.max(3, Math.min(1, ms / 72) * bw), 7, 3);
        ctx.fillStyle = NODE_COLS[i];
        ctx.fill();
        roundRect(ctx, bx, y + 10, Math.max(2, Math.min(1, rk / 72) * bw), 3, 1.5);
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.fill();
      }
      // Ideal mean tick line
      const ix = bx + Math.min(1, idealMag / 72) * bw;
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.beginPath(); ctx.moveTo(ix, y + 1); ctx.lineTo(ix, y + 14); ctx.stroke();

      ctx.fillStyle = PAL.ink;
      ctx.font = `500 9px ${FONT_MONO}`;
      ctx.textAlign = "right";
      ctx.fillText(`R:${rk} M:${ms} J:${jk}`, rx + rightW - 14, y + 11);
      ctx.textAlign = "left";

      hitRegions.push({ id: `node:${i}`, x: sx0 - 4, y: y - 2, w: sw + 8, h: rStep, nodeIdx: i });
      snapCandidates.push({ x: bx + bw * 0.5, y: y + 7, label: `node-${i + 1} (${ZONES[zn]}) Ring:${rk} Maglev:${ms} Jump:${jk}` });
    }
    ctx.restore();

    // Bottom-right: Comparative Churn & Monotonicity Audit
    drawGlassWell(ctx, rx, botY, rightW, botH, 14, PAL, "rgba(155, 216, 178,0.28)");
    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.cyan;
    ctx.fillText("KEY CHURN COMPARISON & LOAD VARIANCE", rx + 14, botY + 21);
    ctx.textAlign = "right";
    ctx.fillStyle = u[G.R_JUMP_MONO_OK] ? PAL.emerald : PAL.fault;
    ctx.fillText(`SKEW ${f[G.R_MAGLEV_SKEW].toFixed(3)}× · CV ${f[G.R_MAGLEV_CV].toFixed(3)}`, rx + rightW - 14, botY + 21);
    ctx.textAlign = "left";

    const churns = [
      ["CONSISTENT RING CHURN", f[G.R_RING_CHURN], PAL.emerald],
      ["MAGLEV M=251 CHURN", f[G.R_MAGLEV_CHURN], PAL.cyan],
      ["JUMP HASH CHURN", f[G.R_JUMP_CHURN], PAL.accent],
    ];
    const cStep = Math.floor((botH - 38) / 3);
    churns.forEach((c, i) => {
      const y = botY + 34 + i * cStep;
      ctx.fillStyle = PAL.muted;
      ctx.font = `600 9px ${FONT_MONO}`;
      ctx.fillText(c[0], rx + 14, y + 9);
      ctx.fillStyle = c[2];
      ctx.textAlign = "right";
      ctx.fillText(`${c[1].toFixed(2)}% keys moved`, rx + rightW - 14, y + 9);
      ctx.textAlign = "left";
      const bx = rx + 14, bw = rightW - 28;
      roundRect(ctx, bx, y + 14, bw, 9, 4);
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fill();
      roundRect(ctx, bx, y + 14, Math.max(3, Math.min(1, c[1] / 100) * bw), 9, 4);
      ctx.fillStyle = c[2];
      ctx.fill();
    });
    ctx.restore();
  }
}

// =========================================================================
// STAGE 3 — 4KB SLOTTED PAGE, CRC32C WAL & S3-FIFO CACHE
// =========================================================================
function renderWalPageStage(dt, frame) {
  const u = gU32(), f = gF32();
  const walMeta = gU32At(OFF.W_WAL_META, 12 * 8);
  const pageBytes = gU8At(OFF.W_PAGE, 4096);
  const s3Mem = gU32At(OFF.W_CACHE_C, 160);

  walPulse.retarget(0); walPulse.step(dt);

  const recSt = u[G.W_REC_STATUS];
  const stLbl = recSt === 0 ? "CLEAN RECOVERY" : recSt === 1 ? "TORN-TAIL SALVAGED" : "MID-CRC FAIL-CLOSED";
  const stCol = recSt === 0 ? PAL.emerald : recSt === 1 ? PAL.gold : PAL.fault;

  drawWorldHeader(
    frame.x, frame.y, frame.w,
    "STAGE 04 · 18B CASTAGNOLI WAL · 4096B SLOTTED PAGE · S3-FIFO SCAN-RESISTANT CACHE",
    "Slotted-Page Inspector, WAL Recovery & S3-FIFO Queues",
    `${stLbl} · LSN ${u[G.W_REC_VALID_LSN]}/${u[G.W_REC_CNT]} · PAGE CRC ${hex32(u[G.W_PAGE_CRC]).slice(2, 10)}`,
    stCol
  );

  const topY = frame.y + 44;
  const bodyH = frame.h - 44;
  const gap = 14;
  const compact = frame.w < 720;
  const topH = Math.floor((bodyH - gap) * 0.49);
  const botY = topY + topH + gap;
  const botH = bodyH - topH - gap;
  const leftW = compact ? frame.w : Math.floor((frame.w - gap) * 0.50);
  const rx = frame.x + leftW + gap;
  const rightW = compact ? frame.w : frame.w - leftW - gap;

  // --- TOP-LEFT: LIVE 4KB SLOTTED PAGE MEMORY INSPECTOR ---
  drawGlassWell(ctx, frame.x, topY, leftW, topH, 14, PAL, "rgba(255, 113, 61,0.34)");
  ctx.save();
  const rdU16 = (off) => pageBytes[off] | (pageBytes[off + 1] << 8);
  const slotCnt = rdU16(4);
  const lower = rdU16(6);
  const upper = rdU16(8);

  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.accent;
  ctx.fillText("4KB SLOTTED PAGE MEMORY MAP (0x0000 .. 0x1000)", frame.x + 14, topY + 21);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.cyan;
  ctx.fillText(`LOWER ${lower}B · UPPER ${upper}B`, frame.x + leftW - 14, topY + 21);
  ctx.textAlign = "left";

  const px = frame.x + 14, py = topY + 34, pw = leftW - 28, ph = 46;
  // Recessed page frame
  roundRect(ctx, px, py, pw, ph, 7);
  ctx.fillStyle = "#050607";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const b2x = (byteOff) => px + (Math.max(0, Math.min(4096, byteOff)) / 4096) * pw;

  // 1. Header (0..32)
  const hdrEnd = Math.max(px + 6, b2x(32));
  ctx.fillStyle = PAL.accent;
  ctx.fillRect(px + 1, py + 1, hdrEnd - px - 1, ph - 2);

  // 2. Slot Directory (32..lower)
  const lowX = Math.max(hdrEnd + 4, b2x(lower));
  ctx.fillStyle = PAL.cyan;
  ctx.fillRect(hdrEnd, py + 1, Math.max(4, lowX - hdrEnd), ph - 2);

  // 3. Free Space (lower..upper) with subtle diagonal hatch
  const upX = b2x(upper);
  ctx.fillStyle = "rgba(255,255,255,0.03)";
  ctx.fillRect(lowX, py + 1, Math.max(0, upX - lowX), ph - 2);

  // 4. Dead fragmentation background in [upper..4096], overlaid by live tuples read from slot directory!
  if (upper < 4096) {
    ctx.fillStyle = "rgba(255, 129, 118,0.34)";
    ctx.fillRect(upX, py + 1, px + pw - upX - 1, ph - 2);
  }
  for (let i = 0; i < slotCnt && i < 32; i++) {
    const toff = rdU16(32 + i * 4);
    const tlen = rdU16(32 + i * 4 + 2);
    if (tlen > 0 && toff >= upper && toff + tlen <= 4096) {
      const tx1 = b2x(toff), tx2 = b2x(toff + tlen);
      ctx.fillStyle = i % 2 === 0 ? "rgba(155, 216, 178,0.84)" : "rgba(62,210,165,0.70)";
      ctx.fillRect(tx1 + 0.5, py + 3, Math.max(2, tx2 - tx1 - 1), ph - 6);
      if (tx2 - tx1 > 20) {
        ctx.fillStyle = "#0e1012";
        ctx.font = `700 8.5px ${FONT_MONO}`;
        ctx.textAlign = "center";
        ctx.fillText(`s${i}`, (tx1 + tx2) * 0.5, py + ph * 0.58);
        ctx.textAlign = "left";
      }
      snapCandidates.push({ x: (tx1 + tx2) * 0.5, y: py + ph * 0.5, label: `Tuple s${i} @${toff}B (${tlen}B)` });
    }
  }
  // Free space centered label
  if (upX - lowX > 84) {
    ctx.fillStyle = "rgba(140,151,171,0.55)";
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText(`FREE SPACE · ${u[G.W_PAGE_FREE]} B`, (lowX + upX) * 0.5, py + ph * 0.58);
    ctx.textAlign = "left";
  }

  // Segment legend & stats below page bar
  const legY = py + ph + 16;
  const segs = [
    ["HDR 32B", PAL.accent],
    [`SLOTS ${slotCnt * 4}B`, PAL.cyan],
    [`FREE ${u[G.W_PAGE_FREE]}B`, PAL.muted],
    [`FRAG ${u[G.W_PAGE_FRAG]}B`, PAL.fault],
    [`LIVE ${u[G.W_PAGE_USED]}B`, PAL.emerald],
  ];
  let lxCursor = px;
  ctx.font = `600 8.8px ${FONT_MONO}`;
  for (const [txt, col] of segs) {
    ctx.fillStyle = col;
    ctx.fillRect(lxCursor, legY - 7, 7, 7);
    ctx.fillStyle = PAL.ink;
    ctx.fillText(txt, lxCursor + 10, legY);
    lxCursor += ctx.measureText(txt).width + 20;
    if (lxCursor > px + pw - 70) break;
  }

  const pageRows = [
    ["Live / Dead Slots", `${u[G.W_PAGE_LIVE]} live · ${u[G.W_PAGE_DEAD]} dead`, u[G.W_PAGE_DEAD] > 0 ? PAL.gold : PAL.emerald],
    ["Reclaimable Holes", `${u[G.W_PAGE_FRAG]} bytes (${u[G.W_PAGE_COMPACTS]} compactions)`, u[G.W_PAGE_FRAG] > 0 ? PAL.fault : PAL.emerald],
    ["Contiguous Free Space", `${u[G.W_PAGE_FREE]} B (${((u[G.W_PAGE_FREE] / 4096) * 100).toFixed(1)}%)`, PAL.cyan],
  ];
  const prStep = Math.max(18, Math.floor((topH - (legY - topY) - 24) / 3));
  pageRows.forEach((r, i) => {
    const y = legY + 22 + i * prStep;
    ctx.fillStyle = PAL.muted;
    ctx.font = `500 9.2px ${FONT_MONO}`;
    ctx.fillText(r[0], px, y);
    ctx.fillStyle = r[2];
    ctx.font = `600 9.2px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillText(r[1], px + pw, y);
    ctx.textAlign = "left";
  });
  ctx.restore();

  // --- TOP-RIGHT: CRC32C WAL 18B FRAME STREAM ---
  if (!compact) {
    drawGlassWell(ctx, rx, topY, rightW, topH, 14, PAL, hexAlpha(stCol, 0.44));
    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = stCol;
    ctx.fillText(`CRC32C WAL FRAME STREAM (${u[G.W_WAL_BYTES]} B)`, rx + 14, topY + 21);
    ctx.textAlign = "right";
    ctx.fillText(stLbl, rx + rightW - 14, topY + 21);
    ctx.textAlign = "left";

    const cnt = u[G.W_REC_CNT];
    const cols = 4, rows = 3;
    const gx0 = rx + 14, gy0 = topY + 32;
    const cw = (rightW - 28 - (cols - 1) * 8) / cols;
    const ch = Math.min(54, (topH - 58 - (rows - 1) * 7) / rows);

    for (let i = 0; i < cnt; i++) {
      const m = i * 8;
      const col = i % cols, row = Math.floor(i / cols);
      const fx = gx0 + col * (cw + 8);
      const fy = gy0 + row * (ch + 7);
      const lsn = walMeta[m], rtype = walMeta[m + 1], off = walMeta[m + 2], plen = walMeta[m + 3], st = walMeta[m + 6];
      const fc = st === 0 ? PAL.emerald : st === 1 ? PAL.gold : st === 2 ? PAL.fault : "rgba(140,151,171,0.35)";

      // Chain connector arrow to previous frame in same row
      if (col > 0) {
        ctx.strokeStyle = st === 0 ? "rgba(155, 216, 178,0.45)" : "rgba(255, 129, 118,0.35)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(fx - 8, fy + ch * 0.5);
        ctx.lineTo(fx, fy + ch * 0.5);
        ctx.stroke();
      }

      roundRect(ctx, fx, fy, cw, ch, 7);
      ctx.fillStyle = st === 2 ? "rgba(255, 129, 118,0.18)" : st === 1 ? "rgba(255,190,85,0.14)" : st === 0 ? "rgba(155, 216, 178,0.08)" : "rgba(255,255,255,0.02)";
      ctx.fill();
      ctx.strokeStyle = fc;
      ctx.lineWidth = st === 2 || st === 1 ? 1.5 : 1;
      if (st === 1) ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = fc;
      ctx.font = `600 9.5px ${FONT_MONO}`;
      ctx.fillText(`LSN#${lsn} ${WAL_TYPES[rtype] || "?"}`, fx + 7, fy + 15);
      ctx.fillStyle = PAL.muted;
      ctx.font = `500 8.5px ${FONT_MONO}`;
      ctx.fillText(`${plen}B @${off}`, fx + 7, fy + 29);
      ctx.fillStyle = fc;
      ctx.font = `600 8.2px ${FONT_MONO}`;
      ctx.fillText(st === 0 ? "✓ CRC OK" : st === 1 ? "⚠ TORN TAIL" : st === 2 ? "✕ CRC FAIL" : "SKIPPED", fx + 7, fy + ch - 7);

      snapCandidates.push({
        x: fx + cw * 0.5, y: fy + ch * 0.5,
        label: `LSN#${lsn} ${WAL_TYPES[rtype]} ${plen}B CRC=${hex32(walMeta[m + 4]).slice(2, 10)}`,
      });
    }
    ctx.restore();
  }

  // --- BOTTOM-LEFT: S3-FIFO LIVE SMALL / MAIN / GHOST QUEUES ---
  drawGlassWell(ctx, frame.x, botY, leftW, botH, 14, PAL, "rgba(155, 216, 178,0.30)");
  ctx.save();
  const cap = Math.max(8, Math.min(32, u[G.W_CACHE_CAP]));
  const sCap = Math.max(2, Math.floor(cap / 5));
  const mCap = cap - sCap;
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.emerald;
  ctx.fillText(`S3-FIFO LIVE CACHE QUEUES (${cap} FRAMES · ${WORKLOAD_NAMES[u[G.W_WORKLOAD] % 3]})`, frame.x + 14, botY + 21);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.muted;
  ctx.font = `500 8.4px ${FONT_MONO}`;
  ctx.fillText("f>0 → MAIN · f=0 → GHOST", frame.x + leftW - 14, botY + 21);
  ctx.textAlign = "left";

  const drawQueue = (label, col, y, maxSlots, pidOff, freqOff) => {
    ctx.fillStyle = col;
    ctx.font = `600 9px ${FONT_MONO}`;
    ctx.fillText(label, frame.x + 14, y + 12);
    const qx = frame.x + 114, qw = leftW - 128;
    const shown = Math.min(maxSlots, 16);
    const cellW = (qw - (shown - 1) * 4) / shown;
    const cellH = Math.min(34, Math.floor((botH - 54) / 3) - 6);
    for (let i = 0; i < shown; i++) {
      const pid = s3Mem[pidOff + i];
      const freq = freqOff >= 0 ? s3Mem[freqOff + i] : 0;
      const cx = qx + i * (cellW + 4);
      const valid = pid !== 0xffffffff;
      roundRect(ctx, cx, y, cellW, cellH, 5);
      ctx.fillStyle = valid ? hexAlpha(col, freqOff >= 0 ? 0.14 + Math.min(3, freq) * 0.12 : 0.11) : "rgba(255,255,255,0.025)";
      ctx.fill();
      ctx.strokeStyle = valid ? hexAlpha(col, 0.52) : "rgba(255,255,255,0.07)";
      ctx.lineWidth = 1;
      ctx.stroke();
      if (valid) {
        ctx.fillStyle = PAL.ink;
        ctx.font = `600 8.5px ${FONT_MONO}`;
        ctx.textAlign = "center";
        ctx.fillText(`p${pid}`, cx + cellW * 0.5, y + cellH * 0.48);
        if (freqOff >= 0 && cellH >= 24) {
          ctx.fillStyle = freq > 0 ? PAL.gold : PAL.muted;
          ctx.font = `500 7.8px ${FONT_MONO}`;
          ctx.fillText(`f:${freq}`, cx + cellW * 0.5, y + cellH - 5);
        }
        ctx.textAlign = "left";
      }
    }
  };
  const qStep = Math.floor((botH - 36) / 3);
  drawQueue(`SMALL (${sCap})`, PAL.cyan, botY + 32, sCap, 0, 32);
  drawQueue(`MAIN (${mCap})`, PAL.emerald, botY + 32 + qStep, mCap, 64, 96);
  drawQueue("GHOST (RING)", PAL.gold, botY + 32 + qStep * 2, 16, 128, -1);
  ctx.restore();

  // --- BOTTOM-RIGHT: LRU vs CLOCK vs S3-FIFO PHOSPHOR HIT-RATE SCOPE ---
  if (!compact) {
    const delta = f[G.W_S3_HIT] - f[G.W_LRU_HIT];
    drawGlassWell(ctx, rx, botY, rightW, botH, 14, PAL, "rgba(156, 203, 219,0.30)");
    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.cyan;
    ctx.fillText("256-ACCESS CUMULATIVE HIT-RATE SCOPE", rx + 14, botY + 21);
    ctx.textAlign = "right";
    ctx.fillStyle = delta >= 0 ? PAL.emerald : PAL.fault;
    ctx.fillText(`S3-FIFO ${delta >= 0 ? "+" : ""}${delta.toFixed(1)}% vs LRU`, rx + rightW - 14, botY + 21);
    ctx.textAlign = "left";

    const gx = rx + 42, gy = botY + 34, gw = rightW - 58, gh = botH - 72;
    drawPrecisionGraticule(ctx, gx, gy, gw, gh, 8, 4);
    ctx.fillStyle = PAL.muted;
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillText("100%", gx - 6, gy + 8);
    ctx.fillText("50%", gx - 6, gy + gh * 0.5 + 3);
    ctx.fillText("0%", gx - 6, gy + gh);
    ctx.textAlign = "left";

    const traceOf = (off) => {
      const arr = gF32At(off, 32);
      const pts = [];
      for (let i = 0; i < 32; i++) {
        pts.push([gx + (i / 31) * gw, gy + gh - (Math.max(0, Math.min(100, arr[i])) / 100) * gh]);
      }
      return pts;
    };
    drawPhosphorTrace(ctx, traceOf(OFF.W_HIST_CLK), { color: PAL.gold, width: 1.5, bloom: 8 });
    // Offset LRU slightly if coinciding with Clock so both curves remain visibly legible
    const lruPts = traceOf(OFF.W_HIST_LRU).map(([x, y]) => [x, Math.min(gy + gh, y + 2.2)]);
    drawPhosphorTrace(ctx, lruPts, { color: PAL.fault, width: 1.5, bloom: 8 });
    drawPhosphorTrace(ctx, traceOf(OFF.W_HIST_S3), { color: PAL.emerald, width: 2.0, bloom: 14, fillBottomY: gy + gh });

    // Legend bar
    const ly = botY + botH - 16;
    const pols = [
      [`S3-FIFO ${f[G.W_S3_HIT].toFixed(1)}% (${u[G.W_S3_EVICT]} ev)`, PAL.emerald],
      [`CLOCK ${f[G.W_CLK_HIT].toFixed(1)}% (${u[G.W_CLK_EVICT]} ev)`, PAL.gold],
      [`LRU ${f[G.W_LRU_HIT].toFixed(1)}% (${u[G.W_LRU_EVICT]} ev)`, PAL.fault],
    ];
    let cxLeg = rx + 14;
    ctx.font = `600 8.8px ${FONT_MONO}`;
    for (const [txt, col] of pols) {
      ctx.fillStyle = col;
      ctx.fillRect(cxLeg, ly - 7, 8, 8);
      ctx.fillStyle = PAL.ink;
      ctx.fillText(txt, cxLeg + 12, ly);
      cxLeg += ctx.measureText(txt).width + 22;
    }
    ctx.restore();
  }
}

// =========================================================================
// MAIN RENDER FRAME
// =========================================================================
function renderFrame(dt) {
  if (!ctx || !wasm || !memory) return;
  const camState = cam.step(dt);
  const trProgress = transition.step(dt);
  lightPos = sheen.step(dt);
  for (const kc of kCounters) kc.step(dt);

  hitRegions = [];
  snapCandidates = [];

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1. Anodized dark-slate backdrop & precision drafting grid
  paintAnodizedSurface(ctx, W, H, PAL, lightPos.x, lightPos.y);
  drawDraftingDotGrid(camState);

  // 2. World-space stage render
  ctx.save();
  ctx.translate(W * 0.5, H * 0.5);
  ctx.scale(camState.zoom, camState.zoom);
  ctx.translate(camState.x, camState.y);

  if (trProgress < 0.999) {
    ctx.globalAlpha = 0.25 + 0.75 * trProgress;
    ctx.translate(0, (1 - trProgress) * 14);
  }

  const frame = getStageFrame();
  const mode = wasm.get_mode();
  if (mode === 0) renderLsmStage(dt, frame);
  else if (mode === 1) renderSketchStage(dt, frame);
  else if (mode === 2) renderRingStage(dt, frame);
  else renderWalPageStage(dt, frame);

  // Magnetic Crosshair in world space
  if (ptr.inside && ptr.mode === "idle") {
    crosshair.visible = true;
    crosshair.update(ptr.wx, ptr.wy, snapCandidates, 26 / Math.max(0.5, camState.zoom), dt);
    crosshair.draw(ctx, { x: frame.x, y: frame.y + 38, w: frame.w, h: frame.h - 38 }, PAL.gold);
  } else {
    crosshair.visible = false;
  }
  ctx.restore();

  // 3. Stage Transition Luminous Edge Sweep
  const edgeGlow = transition.edgeGlow;
  if (edgeGlow > 0.01) {
    const sx = trProgress * W;
    const g = ctx.createLinearGradient(sx - 80, 0, sx + 80, 0);
    g.addColorStop(0, "rgba(156, 203, 219, 0)");
    g.addColorStop(0.5, `rgba(255, 190, 85, ${(0.18 * edgeGlow).toFixed(3)})`);
    g.addColorStop(1, "rgba(156, 203, 219, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(sx - 80, 0, 160, H);
  }

  ctx.restore();
}

// =========================================================================
// INTERACTIONS (CANVAS + ROTARY ENCODERS + KEYBOARD)
// =========================================================================
function updateHover() {
  if (!ptr.inside) { hoveredId = null; canvas.classList.remove("is-hover"); return; }
  const wp = screenToWorld(ptr.sx, ptr.sy);
  ptr.wx = wp.x; ptr.wy = wp.y;
  let hit = null;
  for (let i = hitRegions.length - 1; i >= 0; i--) {
    const r = hitRegions[i];
    if (wp.x >= r.x && wp.x <= r.x + r.w && wp.y >= r.y && wp.y <= r.y + r.h) { hit = r; break; }
  }
  hoveredId = hit ? hit.id : null;
  canvas.classList.toggle("is-hover", Boolean(hit && (hit.key !== undefined || hit.nodeIdx !== undefined)));
  if (hoveredId && hoveredId !== lastHoveredId) {
    audio.sculptPing(Math.max(0.05, Math.min(0.95, ptr.sx / Math.max(1, W))), 0.45);
  }
  lastHoveredId = hoveredId;
}

function wireInteractions() {
  for (let i = 0; i < 4; i++) {
    const btn = $("mode-" + i);
    if (!btn) continue;
    btn.addEventListener("click", () => selectMode(i, true));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); selectMode((i + 1) % 4, true); $("mode-" + ((i + 1) % 4)).focus(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); selectMode((i + 3) % 4, true); $("mode-" + ((i + 3) % 4)).focus(); }
    });
  }

  $("btn-sound").addEventListener("click", () => { audio.toggle(); syncHud(false); });
  $("btn-run").addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_run(gU32()[G.RUN] ? 0 : 1);
    audio.chime(gU32()[G.RUN] ? 0.72 : 0.34, 0);
    syncHud(false);
  });
  $("btn-fit").addEventListener("click", () => { cam.reset(); audio.chime(0.62, 0); });
  $("btn-reset").addEventListener("click", () => {
    if (!wasm) return;
    const mode = wasm.get_mode();
    wasm.init_studio(6900);
    wasm.set_mode(mode);
    if (reducedMotion) wasm.set_run(0);
    cam.reset();
    hoveredId = null;
    audio.chime(0.84, 0);
    syncHud(true);
  });

  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key >= "1" && e.key <= "4") selectMode(Number(e.key) - 1, true);
    else if (e.key === "r" || e.key === "R") { cam.reset(); audio.chime(0.62, 0); }
    else if (e.key === "m" || e.key === "M") { audio.toggle(); syncHud(false); }
    else if (e.key === " ") {
      e.preventDefault();
      if (wasm) { wasm.set_run(gU32()[G.RUN] ? 0 : 1); syncHud(false); }
    }
  });

  // Main instrument canvas pan/zoom/click-select
  canvas.addEventListener("pointerdown", (e) => {
    const rect = canvas.getBoundingClientRect();
    canvas.setPointerCapture(e.pointerId);
    ptr.sx = e.clientX - rect.left;
    ptr.sy = e.clientY - rect.top;
    ptr.lastX = ptr.sx; ptr.lastY = ptr.sy;
    ptr.moved = false;
    ptr.mode = "pan";
    canvas.classList.add("is-dragging");
  });

  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    ptr.inside = true;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const dx = sx - ptr.lastX, dy = sy - ptr.lastY;
    if (Math.hypot(dx, dy) > 3) ptr.moved = true;
    ptr.sx = sx; ptr.sy = sy;
    ptr.lastX = sx; ptr.lastY = sy;
    if (ptr.mode === "pan") cam.pan(dx, dy);
    else updateHover();
  });

  const endStagePtr = () => {
    if (!ptr.moved && wasm) {
      const wp = screenToWorld(ptr.sx, ptr.sy);
      for (let i = hitRegions.length - 1; i >= 0; i--) {
        const r = hitRegions[i];
        if (wp.x >= r.x && wp.x <= r.x + r.w && wp.y >= r.y && wp.y <= r.y + r.h) {
          if (r.key !== undefined) { wasm.set_param(0, r.key); audio.chime(0.68, 0); syncHud(false); }
          else if (r.nodeIdx !== undefined) { wasm.set_param(20, r.nodeIdx); audio.chime(0.64, 0); syncHud(false); }
          break;
        }
      }
    }
    ptr.mode = "idle";
    canvas.classList.remove("is-dragging");
  };
  canvas.addEventListener("pointerup", endStagePtr);
  canvas.addEventListener("pointercancel", endStagePtr);
  canvas.addEventListener("pointerleave", () => { ptr.inside = false; hoveredId = null; });
  canvas.addEventListener("dblclick", () => { cam.reset(); audio.chime(0.62, 0); });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    cam.zoomAt(e.clientX - rect.left, e.clientY - rect.top, W * 0.5, H * 0.5, Math.exp(-e.deltaY * 0.0014));
  }, { passive: false });

  // Rotary Encoder Deck (drag / wheel / double-click reset)
  const hitKnob = (x, y) => {
    for (let i = 0; i < knobLayout.length; i++) {
      const k = knobLayout[i];
      if (Math.hypot(x - k.cx, y - k.cy) <= k.r + 16) return i;
    }
    return -1;
  };

  knobCanvas.addEventListener("pointerdown", (e) => {
    const r = knobCanvas.getBoundingClientRect();
    const idx = hitKnob(e.clientX - r.left, e.clientY - r.top);
    if (idx < 0) return;
    knobCanvas.setPointerCapture(e.pointerId);
    knobDrag.activeIdx = idx;
    knobDrag.startY = e.clientY;
    knobDrag.startNorm = knobLayout[idx].norm;
    knobDrag.lastDetent = -1;
    renderKnobDeck();
  });

  knobCanvas.addEventListener("pointermove", (e) => {
    const r = knobCanvas.getBoundingClientRect();
    if (knobDrag.activeIdx >= 0 && knobLayout[knobDrag.activeIdx]) {
      const sens = e.shiftKey ? 340 : 150;
      const nextNorm = knobDrag.startNorm + (knobDrag.startY - e.clientY) / sens;
      setEncoderNorm(knobLayout[knobDrag.activeIdx].spec, nextNorm);
    } else {
      const idx = hitKnob(e.clientX - r.left, e.clientY - r.top);
      if (idx !== knobDrag.hoverIdx) { knobDrag.hoverIdx = idx; renderKnobDeck(); }
    }
  });

  const endKnob = () => { knobDrag.activeIdx = -1; renderKnobDeck(); };
  knobCanvas.addEventListener("pointerup", endKnob);
  knobCanvas.addEventListener("pointercancel", endKnob);
  knobCanvas.addEventListener("pointerleave", () => { knobDrag.hoverIdx = -1; if (knobDrag.activeIdx < 0) renderKnobDeck(); });

  knobCanvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = knobCanvas.getBoundingClientRect();
    const idx = hitKnob(e.clientX - r.left, e.clientY - r.top);
    if (idx < 0 || !knobLayout[idx]) return;
    const k = knobLayout[idx];
    const dir = e.deltaY < 0 ? 1 : -1;
    const stepNorm = k.spec.step / Math.max(1e-6, k.spec.max - k.spec.min);
    setEncoderNorm(k.spec, k.norm + dir * Math.max(stepNorm, 0.04));
  }, { passive: false });

  knobCanvas.addEventListener("dblclick", (e) => {
    const r = knobCanvas.getBoundingClientRect();
    const idx = hitKnob(e.clientX - r.left, e.clientY - r.top);
    if (idx < 0 || !knobLayout[idx] || !wasm) return;
    const s = knobLayout[idx].spec;
    wasm.set_param(s.pid, s.def);
    audio.chime(0.75, 0);
    syncHud(false);
  });
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const sRect = $("stage-wrap").getBoundingClientRect();
  W = Math.max(320, Math.floor(sRect.width));
  H = Math.max(300, Math.floor(sRect.height));
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);

  const kRect = $("knob-well").getBoundingClientRect();
  KW = Math.max(200, Math.floor(kRect.width));
  KH = Math.max(96, Math.floor(kRect.height));
  knobCanvas.width = Math.floor(KW * dpr);
  knobCanvas.height = Math.floor(KH * dpr);
  if (wasm) renderKnobDeck();
}

function tick(ts) {
  const dt = lastTs ? Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000)) : 0.016;
  lastTs = ts;
  if (!reducedMotion) simTime += dt;
  if (wasm && memory) {
    wasm.step_studio(dt);
    if (gU32()[G.RUN]) $("meta-hash").textContent = hex32(wasm.get_hash());
    renderFrame(dt);
  }
  requestAnimationFrame(tick);
}

async function boot() {
  try {
    resize();
    window.addEventListener("resize", resize);
    wireInteractions();

    const resp = await fetch("./web_storage_engine.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching web_storage_engine.wasm`);
    const buf = await resp.arrayBuffer();
    wasmBytes = buf.byteLength;
    const mod = new WebAssembly.Module(buf);
    importCount = WebAssembly.Module.imports(mod).length;
    const { instance } = await WebAssembly.instantiate(buf, {});

    wasm = instance.exports;
    memory = wasm.memory;
    exportCount = Object.keys(wasm).length;

    wasm.init_studio(6900);
    basePtr = wasm.get_base_ptr();
    telPtr = wasm.get_tel_ptr();
    snapPtrs = [
      wasm.get_lsm_snap_ptr(),
      wasm.get_sketch_snap_ptr(),
      wasm.get_ring_snap_ptr(),
      wasm.get_wal_snap_ptr(),
    ];

    wasm.set_mode(pendingMode);
    if (reducedMotion) wasm.set_run(0);

    // Full programmatic & MCP bridge preserving all 18 WASM exports
    window.__bloodmagic = {
      snapshot: buildState,
      getState: buildState,
      call: mcpCall,
      init_studio: (seed) => { const r = wasm.init_studio(Number(seed || 6900)); syncHud(true); return r; },
      step_studio: (dt) => { const r = wasm.step_studio(Number(dt || 0.016)); syncHud(false); return r; },
      lsm_action: (a, b) => { const r = wasm.lsm_action(Number(a), Number(b || 0)); syncHud(false); return r; },
      sketch_action: (a, b) => { const r = wasm.sketch_action(Number(a), Number(b || 0)); syncHud(false); return r; },
      ring_action: (a, b) => { const r = wasm.ring_action(Number(a), Number(b || 0)); syncHud(false); return r; },
      wal_action: (a, b) => { const r = wasm.wal_action(Number(a), Number(b || 0)); syncHud(false); return r; },
      set_mode: (m) => { selectMode(m, false); return wasm.get_mode(); },
      set_run: (v) => { const r = wasm.set_run(Number(v)); syncHud(false); return r; },
      set_param: (p, v) => { const r = wasm.set_param(Number(p), Number(v)); syncHud(false); return r; },
      mcp_exec: (op, a, v) => { const r = wasm.mcp_exec(Number(op), Number(a || 0), Number(v || 0)); syncHud(false); return r; },
      get_mode: () => wasm.get_mode(),
      get_hash: () => wasm.get_hash(),
      get_base_ptr: () => basePtr,
      get_tel_ptr: () => telPtr,
      get_lsm_snap_ptr: () => snapPtrs[0],
      get_sketch_snap_ptr: () => snapPtrs[1],
      get_ring_snap_ptr: () => snapPtrs[2],
      get_wal_snap_ptr: () => snapPtrs[3],
      exports: wasm,
    };

    syncHud(true);
    renderFrame(0.016);
    requestAnimationFrame(tick);
  } catch (err) {
    const el = $("err");
    if (el) {
      el.textContent = "Boot failure: " + String(err);
      el.classList.add("is-visible");
    }
  }
}

boot();
