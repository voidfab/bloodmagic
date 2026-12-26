// SPDX-License-Identifier: MIT
// Edge Neural Inference, Quantization & LoRA Calibration Workbench — Zero-Import Blood WASM #81
// Pure 2D/2.5D tactile instrument built lib-first on ../shared/{tactile_2d, motion_fx, lumen_hud, tactile_audio}.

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

const MODES = ["quant_kernels", "rope_kv_attn", "log_mel_vad", "lora_calib"];
const STAGE_GLOWS = [
  "rgba(156, 203, 219,0.44)",
  "rgba(255, 113, 61,0.48)",
  "rgba(155, 216, 178,0.44)",
  "rgba(255,190,85,0.46)",
];
const SCHEMES = ["Q8_0", "Q4_0", "Q4_K"];
const SCHEME_DESC = ["8-bit Sym Blk32", "4-bit Sym Blk32", "4-bit Asym Min+Scale"];
const VAD_NAMES = ["Silence", "SpeechStart", "Speech", "Hangover", "Committed"];
const VAD_COLS = ["#303539", "#f6cb73", "#ff713d", "#9ccbdb", "#9bd8b2"];
const VOCAB = ["open", "play", "stop", "dim", "set", "lock", "mute", "call", "next", "temp", "scan", "ping", "sync", "cast", "wait", "none"];

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  MCP_CMDS: 6, MCP_CODE: 7, MCP_OP: 8, SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12, SNAP_HASH: 13,
  Q_SCHEME: 16, A_TEMP: 18, A_TOPP: 19, KV_WIN: 20, VAD_THRESH: 21,
  LORA_RANK: 22, CALIB_TEMP: 23, PREC_FLOOR: 24,
  Q_SQNR: 32, Q_RMSE: 33, Q_RATIO: 34, Q_MAXERR: 35, Q_RMS_OUT: 36, Q_SWI_OUT: 37, Q_BYTES: 38,
  A_SEQ_POS: 40, A_EVICTED: 41, A_ENTROPY: 42, A_PPL: 43, A_SAMPLED: 44, A_TOP_PROB: 45, A_NUC_K: 46, A_ROPE_PH: 47,
  V_STATE: 48, V_RMS_DB: 49, V_PITCH_HZ: 50, V_PROB: 51, V_COMMITS: 52, V_SPEECH_MS: 53, V_HEAD: 54, V_HANG: 55,
  L_ECE_RAW: 56, L_ECE_CAL: 57, L_NLL_RAW: 58, L_NLL_CAL: 59, L_REC90: 60, L_REC95: 61, L_PARAM_PCT: 62, L_DELTA_NRM: 63,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Studio #81 Edge-ML snapshot and telemetry.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Set mode (0=Q8/Q4 Quant, 1=GQA/RoPE KV, 2=80-Bin Mel/VAD, 3=LoRA/ECE Cal).", inputSchema: { type: "object", properties: { mode: { type: "number" } }, required: ["mode"] } },
  { name: "set_quant_scheme", description: "Set block quant scheme (0=Q8_0, 1=Q4_0, 2=Q4_K).", inputSchema: { type: "object", properties: { scheme: { type: "number" } }, required: ["scheme"] } },
  { name: "set_attn_temp", description: "Set sampler temperature [0.10..2.00].", inputSchema: { type: "object", properties: { temp: { type: "number" } }, required: ["temp"] } },
  { name: "set_attn_topp", description: "Set nucleus top-p cutoff [0.10..1.00].", inputSchema: { type: "object", properties: { top_p: { type: "number" } }, required: ["top_p"] } },
  { name: "set_kv_window", description: "Set sliding-window KV cache size [4..16].", inputSchema: { type: "object", properties: { window: { type: "number" } }, required: ["window"] } },
  { name: "set_vad_thresh", description: "Set VAD threshold in dBFS [-48..-12].", inputSchema: { type: "object", properties: { thresh_db: { type: "number" } }, required: ["thresh_db"] } },
  { name: "set_lora_rank", description: "Set LoRA adapter rank (4, 8, or 16).", inputSchema: { type: "object", properties: { rank: { type: "number" } }, required: ["rank"] } },
  { name: "set_calib_temp", description: "Set calibration temperature T [0.50..3.50].", inputSchema: { type: "object", properties: { temp: { type: "number" } }, required: ["temp"] } },
  { name: "set_param", description: "Set parameter pid (0..8) to val.", inputSchema: { type: "object", properties: { pid: { type: "number" }, val: { type: "number" } }, required: ["pid", "val"] } },
];

const MONO_XS = '500 9.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';
const MONO_SM = '500 10.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';
const MONO_MD = '600 11.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';

let wasm = null;
let memory = null;
let basePtr = 0;
let snapPtr = 0;
let quantPtr = 0;
let attnPtr = 0;
let melPtr = 0;
let loraPtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;

let W = 1280;
let H = 800;
let dpr = 1;
let lastTs = 0;
let reducedMotion = false;
let currentMode = 0;
let errZoom = 1.6;
let melContrast = 1.05;

const audio = new TactileAudioEngine();
const sheen = bindCursorSheen();
const transition = new StageTransition();
const crosshair = new MagneticCrosshair2D();
let lightPos = { x: 0.5, y: 0.3 };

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

let layout = { scope: { x: 20, y: 74, w: 1240, h: 520 }, deck: { x: 20, y: 608, w: 1240, h: 126 } };
let hitKnobs = [];
let hitSwitches = [];
let snapCandidates = [];
let scopeReadoutFn = null;

const ptr = {
  x: -999, y: -999, inside: false,
  hoverKnob: null, hoverSwitch: null,
  dragKnob: null, dragStartY: 0, dragStartVal: 0,
  lastClickId: null, lastClickMs: 0, lastTickStep: -999,
};

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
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
function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
function gU32() { return new Uint32Array(memory.buffer, basePtr, 64); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 64); }

function readSnapJson() {
  if (!wasm || !memory) return "{}";
  const len = gU32()[G.SNAP_LEN];
  return len ? new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, snapPtr, len)) : "{}";
}

function rampPhosphorHeat(t) {
  const x = clamp(t, 0, 1);
  if (x < 0.25) {
    const k = x / 0.25;
    return `rgb(${Math.round(7 + 14 * k)},${Math.round(10 + 24 * k)},${Math.round(18 + 46 * k)})`;
  } else if (x < 0.55) {
    const k = (x - 0.25) / 0.30;
    return `rgb(${Math.round(21 + 56 * k)},${Math.round(34 + 130 * k)},${Math.round(64 + 140 * k)})`;
  } else if (x < 0.82) {
    const k = (x - 0.55) / 0.27;
    return `rgb(${Math.round(77 + 178 * k)},${Math.round(164 - 50 * k)},${Math.round(204 - 166 * k)})`;
  }
  const k = (x - 0.82) / 0.18;
  return `rgb(255,${Math.round(114 + 126 * k)},${Math.round(38 + 190 * k)})`;
}

function rampSpectro(t) {
  const x = clamp(t, 0, 1);
  if (x < 0.22) {
    const k = x / 0.22;
    return `rgb(${Math.round(6 + 10 * k)},${Math.round(9 + 18 * k)},${Math.round(16 + 34 * k)})`;
  } else if (x < 0.50) {
    const k = (x - 0.22) / 0.28;
    return `rgb(${Math.round(16 + 24 * k)},${Math.round(27 + 132 * k)},${Math.round(50 + 135 * k)})`;
  } else if (x < 0.78) {
    const k = (x - 0.50) / 0.28;
    return `rgb(${Math.round(40 + 215 * k)},${Math.round(159 + 10 * k)},${Math.round(185 - 145 * k)})`;
  }
  const k = (x - 0.78) / 0.22;
  return `rgb(255,${Math.round(169 + 80 * k)},${Math.round(40 + 195 * k)})`;
}

function rampDiverge(v) {
  const x = clamp(v, -1, 1);
  if (x >= 0) {
    return `rgb(${Math.round(12 + 243 * x)},${Math.round(15 + 88 * x)},${Math.round(22 + 12 * x)})`;
  }
  const k = -x;
  return `rgb(${Math.round(12 + 65 * k)},${Math.round(15 + 211 * k)},${Math.round(22 + 233 * k)})`;
}

// ---- Deterministic Snapshot & Bridge ----
function snapshot() {
  if (!wasm || !memory) {
    return {
      ready: false,
      studio: 81,
      mode: currentMode,
      modeName: MODES[currentMode] || "quant_kernels",
      frame: 0,
      running: false,
      hash: "0x00000000",
      reducedMotion,
    };
  }
  const u = gU32();
  const snap = JSON.parse(readSnapJson());
  const mode = u[G.MODE];
  return {
    ready: true,
    ...snap,
    mode,
    modeName: MODES[mode] || "quant_kernels",
    running: u[G.RUN] !== 0,
    hash: hex32(wasm.get_hash()),
    reducedMotion,
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    telemetry_exports: {
      sqnr_db: wasm.get_sqnr_db(),
      entropy_bits: wasm.get_entropy(),
      vad_state: wasm.get_vad_state(),
      vad_label: VAD_NAMES[wasm.get_vad_state()] || "Silence",
      ece_cal: wasm.get_ece_cal(),
      slab_kib: wasm.get_slab_kib(),
    },
  };
}

function setMode(m) {
  const idx = typeof m === "number"
    ? clamp(Math.round(m), 0, 3)
    : Math.max(0, MODES.indexOf(String(m || "").toLowerCase()));
  const prev = currentMode;
  currentMode = idx;
  if (wasm) {
    const out = wasm.set_mode(idx);
    currentMode = out;
  }
  if (currentMode !== prev) {
    transition.trigger(reducedMotion);
    audio.modeSwell(currentMode);
  }
  syncDom(true);
  render(0.016);
  return currentMode;
}

function setReducedMotion(on) {
  reducedMotion = Boolean(on);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
  }
  if (reducedMotion && wasm) wasm.set_run(0);
  syncDom(true);
  return reducedMotion;
}

function dispatch(action, payload) {
  if (!wasm) return snapshot();
  const u = gU32();
  if (action === "mode") return setMode(Number(payload) || 0), snapshot();
  if (action === "toggle_run") wasm.set_run(u[G.RUN] !== 0 ? 0 : 1);
  else if (action === "run") wasm.set_run(payload ? 1 : 0);
  else if (action === "step") {
    wasm.step_once(Number(payload) || 0.04);
    wasm.set_run(0);
    audio.sculptPing(0.65, 0.55);
  } else if (action === "reset") {
    const keepMode = u[G.MODE];
    wasm.init_studio(8100);
    wasm.set_mode(keepMode);
    if (reducedMotion) wasm.set_run(0);
    errZoom = 1.6;
    melContrast = 1.05;
    audio.chime(0.85, 0);
  }
  syncDom(true);
  render(0.016);
  return snapshot();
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
    return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_edge_ml", version: "0.2.0" }, capabilities: { tools: {} } } };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  }
  if (method === "tools/call") {
    const p = req.params || {}; const a = p.arguments || {};
    if (p.name === "set_mode") setMode(Number(a.mode || 0));
    else if (p.name === "set_quant_scheme") wasm.set_quant_scheme(Number(a.scheme || 0));
    else if (p.name === "set_attn_temp") wasm.set_attn_temp(Number(a.temp || 0.7));
    else if (p.name === "set_attn_topp") wasm.set_attn_topp(Number(a.top_p || 0.9));
    else if (p.name === "set_kv_window") wasm.set_kv_window(Number(a.window || 12));
    else if (p.name === "set_vad_thresh") wasm.set_vad_thresh(Number(a.thresh_db || -26));
    else if (p.name === "set_lora_rank") wasm.set_lora_rank(Number(a.rank || 8));
    else if (p.name === "set_calib_temp") wasm.set_calib_temp(Number(a.temp || 1.85));
    else if (p.name === "set_param") wasm.set_param(Number(a.pid || 0), Number(a.val || 0));
    else wasm.mcp_exec(6, 0, 0);
    syncDom(false);
    render(0.016);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

function callTool(name, args) {
  return callMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args || {} } });
}

// ---- HUD & Kinetic Counter Sync ----
function syncDom(instantCounters = false) {
  if (typeof document === "undefined") return;
  const mode = wasm ? gU32()[G.MODE] : currentMode;
  currentMode = mode;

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

  const soundBtn = $("btn-sound");
  if (soundBtn) soundBtn.classList.toggle("is-on", audio.enabled);

  if (!wasm || !memory) return;

  const u = gU32();
  const f = gF32();
  const running = u[G.RUN] !== 0;

  const runBtn = $("btn-run");
  if (runBtn) {
    runBtn.textContent = running ? "Pause" : "Play";
    runBtn.classList.toggle("is-on", running);
  }

  const instant = instantCounters || lastCounterMode !== mode || reducedMotion;
  lastCounterMode = mode;

  if (mode === 0) {
    setText("m0-k", "SQNR");
    setText("m1-k", "RMSE");
    setText("m2-k", "COMPRESS");
    setText("m3-k", "SWIGLU |Y|");
    counters[0].format = (v) => `${v.toFixed(2)} dB`;
    counters[1].format = (v) => v.toFixed(4);
    counters[2].format = (v) => `${v.toFixed(2)}×`;
    counters[3].format = (v) => v.toFixed(3);
    counters[0].set(f[G.Q_SQNR], instant);
    counters[1].set(f[G.Q_RMSE], instant);
    counters[2].set(f[G.Q_RATIO], instant);
    counters[3].set(f[G.Q_SWI_OUT], instant);
  } else if (mode === 1) {
    setText("m0-k", "ENTROPY");
    setText("m1-k", "PPL");
    setText("m2-k", "KV WIN");
    setText("m3-k", "TOP PROB");
    counters[0].format = (v) => `${v.toFixed(2)} b`;
    counters[1].format = (v) => v.toFixed(2);
    counters[2].format = (v) => `${Math.round(v)}/${u[G.KV_WIN]}`;
    counters[3].format = (v) => `${v.toFixed(1)}%`;
    counters[0].set(f[G.A_ENTROPY], instant);
    counters[1].set(f[G.A_PPL], instant);
    counters[2].set(Math.min(u[G.A_SEQ_POS], u[G.KV_WIN]), instant);
    counters[3].set(f[G.A_TOP_PROB] * 100, instant);
  } else if (mode === 2) {
    setText("m0-k", "RMS LEVEL");
    setText("m1-k", "VAD PROB");
    setText("m2-k", "PITCH F0");
    setText("m3-k", "COMMITS");
    counters[0].format = (v) => `${v.toFixed(1)} dB`;
    counters[1].format = (v) => `${v.toFixed(0)}%`;
    counters[2].format = (v) => `${Math.round(v)} Hz`;
    counters[3].format = (v) => `${Math.round(v)}`;
    counters[0].set(f[G.V_RMS_DB], instant);
    counters[1].set(f[G.V_PROB] * 100, instant);
    counters[2].set(f[G.V_PITCH_HZ], instant);
    counters[3].set(u[G.V_COMMITS], instant);
  } else {
    setText("m0-k", "ECE CAL");
    setText("m1-k", "R@P90");
    setText("m2-k", "R@P95");
    setText("m3-k", "‖ΔW‖");
    counters[0].format = (v) => v.toFixed(4);
    counters[1].format = (v) => `${v.toFixed(1)}%`;
    counters[2].format = (v) => `${v.toFixed(1)}%`;
    counters[3].format = (v) => v.toFixed(2);
    counters[0].set(f[G.L_ECE_CAL], instant);
    counters[1].set(f[G.L_REC90] * 100, instant);
    counters[2].set(f[G.L_REC95] * 100, instant);
    counters[3].set(f[G.L_DELTA_NRM], instant);
  }

  setText("m4-v", `${importCount} IMP · ${(wasmBytes / 1024).toFixed(0)}KB · ${u[G.SLAB_KIB]}KiB`);
}

// ---- Dynamic Responsive Workbench Layout ----
function computeLayout() {
  const topEl = $("hud-top");
  const botEl = $("hud-bottom");
  const topRect = topEl ? topEl.getBoundingClientRect() : { bottom: 60 };
  const botRect = botEl ? botEl.getBoundingClientRect() : { top: H - 52 };
  const padX = W < 560 ? 10 : 22;
  const topY = Math.max(58, Math.ceil(topRect.bottom) + (W < 560 ? 8 : 12));
  const botY = Math.min(H - 46, Math.floor(botRect.top) - (W < 560 ? 8 : 12));
  const availH = Math.max(260, botY - topY);
  const gap = W < 560 ? 8 : 12;
  const deckH = clamp(Math.round(availH * (W < 560 ? 0.24 : 0.20)), W < 560 ? 96 : 116, 140);
  const scopeH = Math.max(160, availH - deckH - gap);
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

// ---- Shared Tactile Hardware Primitives ----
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

  const ledX = x + 10;
  const ledY = y + h * 0.5;
  ctx.beginPath();
  ctx.arc(ledX, ledY, 2.6, 0, Math.PI * 2);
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

  ctx.font = W < 560 ? '600 8.5px ui-monospace, "SF Mono", Menlo, monospace' : '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = active ? "#ffffff" : hovered ? PAL.ink : PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + 18, ledY + 0.5);
  ctx.restore();
}

function drawScopeHeader(sc, badgeText, shortTitle, badgeColor, subText, rightBadge, rightColor) {
  ctx.save();
  const title = W < 700 ? (shortTitle || badgeText) : badgeText;
  ctx.fillStyle = badgeColor;
  ctx.shadowColor = badgeColor;
  ctx.shadowBlur = 0;
  ctx.fillRect(sc.x + 14, sc.y + 13, 3, 13);
  ctx.shadowBlur = 0;

  ctx.font = W < 560 ? '600 10.5px ui-monospace, "SF Mono", Menlo, monospace' : MONO_MD;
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
    ctx.font = W < 560 ? '600 8.5px ui-monospace, "SF Mono", Menlo, monospace' : '600 10px ui-monospace, "SF Mono", Menlo, monospace';
    const tw = ctx.measureText(rightBadge).width + (W < 560 ? 12 : 18);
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
  ctx.strokeStyle = hexAlpha(accent, 0.34);
  ctx.lineWidth = 1;
  const len = 10;
  const pts = [
    [sc.x + 8, sc.y + 8, 1, 1],
    [sc.x + sc.w - 8, sc.y + 8, -1, 1],
    [sc.x + 8, sc.y + sc.h - 8, 1, -1],
    [sc.x + sc.w - 8, sc.y + sc.h - 8, -1, -1],
  ];
  for (const [px, py, dx, dy] of pts) {
    ctx.beginPath();
    ctx.moveTo(px, py + dy * len);
    ctx.lineTo(px, py);
    ctx.lineTo(px + dx * len, py);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDeckChassis(dk, modeIdx, tag, subtitle, accent) {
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

  if (W >= 820) {
    ctx.fillStyle = accent;
    ctx.fillRect(dk.x + 22, dk.y + 20, 3, dk.h - 40);
    ctx.font = '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`STAGE 0${modeIdx + 1}`, dk.x + 33, dk.y + 22);
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "SF Pro Display", Inter, sans-serif';
    ctx.fillStyle = PAL.ink;
    ctx.fillText(tag, dk.x + 33, dk.y + 38);
    ctx.font = '500 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = "rgba(140,151,171,0.72)";
    ctx.fillText(subtitle, dk.x + 33, dk.y + 60);
    ctx.fillText("64 KiB · 0 ALLOCS", dk.x + 33, dk.y + 76);

    ctx.strokeStyle = PAL.hairline;
    ctx.beginPath();
    ctx.moveTo(dk.x + 170, dk.y + 16);
    ctx.lineTo(dk.x + 170, dk.y + dk.h - 16);
    ctx.stroke();
  }
  ctx.restore();
}

function layoutAndDrawDeck(dk, modeIdx, tag, subtitle, accent, knobSpecs, switchSpecs, dt) {
  drawDeckChassis(dk, modeIdx, tag, subtitle, accent);
  hitKnobs = [];
  hitSwitches = [];

  const compact = W < 640;
  const leftStart = W >= 820 ? dk.x + 188 : dk.x + 16;
  const rightEnd = dk.x + dk.w - 16;
  const usableW = Math.max(200, rightEnd - leftStart);

  const hasSwitches = switchSpecs.length > 0;
  const swCols = Math.min(2, switchSpecs.length);
  const swRows = Math.ceil(switchSpecs.length / Math.max(1, swCols));
  const swZoneW = hasSwitches ? (compact ? Math.min(usableW * 0.46, 168) : Math.min(usableW * 0.36, 320)) : 0;
  const knobZoneW = usableW - swZoneW - (hasSwitches ? 14 : 0);

  const nKnobs = knobSpecs.length;
  const radius = compact ? clamp(Math.floor(dk.h * 0.16), 13, 18) : clamp(Math.floor(dk.h * 0.21), 20, 26);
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
    const cellH = Math.min(compact ? 24 : 30, (dk.h - 28 - gapY * (swRows - 1)) / Math.max(1, swRows));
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
// STAGE 0: Q8_0 / Q4_0 / Q4_K BLOCK QUANTIZATION, RMSNORM & SWIGLU
// =========================================================================
function renderStage0Scope(sc) {
  const u = gU32();
  const f = gF32();
  const scheme = u[G.Q_SCHEME];
  const fp = new Float32Array(memory.buffer, quantPtr, 256);
  const dq = new Float32Array(memory.buffer, quantPtr + 1024, 256);
  const er = new Float32Array(memory.buffer, quantPtr + 2048, 256);
  const rms = new Float32Array(memory.buffer, quantPtr + 3072, 64);
  const swi = new Float32Array(memory.buffer, quantPtr + 3328, 64);
  const scales = new Float32Array(memory.buffer, quantPtr + 3584, 16);
  const cmp = new Float32Array(memory.buffer, quantPtr + 3648, 12);

  drawScopeHeader(
    sc,
    `BLOCK-32 QUANTIZATION HEATMAP & ${SCHEMES[scheme]} PHOSPHOR KERNEL`,
    `${SCHEMES[scheme]} QUANT`,
    PAL.cyan,
    `${SCHEME_DESC[scheme]} · ${u[G.Q_BYTES]}B / 1024B FP32 · MAX ERR ${f[G.Q_MAXERR].toFixed(4)}`,
    `SQNR ${f[G.Q_SQNR].toFixed(2)} dB · ${f[G.Q_RATIO].toFixed(2)}×`,
    scheme === 0 ? PAL.emerald : PAL.accent
  );

  const compact = W < 700;
  const padL = compact ? 14 : 42;
  const padR = 16;
  const innerX = sc.x + padL;
  const innerY = sc.y + 42;
  const innerW = sc.w - padL - padR;
  const innerH = sc.h - 62;
  const topH = Math.round(innerH * 0.60);
  const botY = innerY + topH + 14;
  const botH = innerH - topH - 14;

  const rightW = compact ? 0 : clamp(Math.round(innerW * 0.32), 250, 355);
  const leftW = innerW - (rightW ? rightW + 18 : 0);

  // --- Upper-Left: 8x32 Tensor Block Heatmap Strip + FP32 vs Dequantized Phosphor Overlay ---
  const heatLblH = 14;
  const heatY = innerY + heatLblH;
  const heatH = clamp(Math.round(topH * 0.23), 40, 58);
  const waveY = heatY + heatH + 10;
  const waveH = topH - heatLblH - heatH - 10;

  // 8x32 Tensor Block Quantization Heatmap (8 blocks vertically, 32 weights horizontally)
  const cellW = leftW / 32;
  const cellH = heatH / 8;
  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(compact ? `8×32 QUANT ERROR HEATMAP (${errZoom.toFixed(1)}×)` : `8×32 TENSOR BLOCK QUANT ERROR HEATMAP (RESIDUAL GAIN ${errZoom.toFixed(1)}×)`, innerX, innerY);

  for (let b = 0; b < 8; b++) {
    for (let j = 0; j < 32; j++) {
      const idx = b * 32 + j;
      const errNorm = clamp((er[idx] * errZoom) / 0.24, 0, 1);
      const valNorm = clamp(Math.abs(fp[idx]) / 2.2, 0, 1);
      ctx.fillStyle = rampPhosphorHeat(0.22 * valNorm + 0.78 * errNorm);
      ctx.fillRect(innerX + j * cellW, heatY + b * cellH, Math.ceil(cellW + 0.2), Math.ceil(cellH - 0.6));
    }
    if (!compact && b % 2 === 0) {
      ctx.font = '500 8px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = "rgba(140,151,171,0.75)";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(`B${b}`, innerX - 6, heatY + (b + 0.5) * cellH);
    }
  }
  ctx.strokeStyle = PAL.rim;
  ctx.strokeRect(innerX + 0.5, heatY + 0.5, leftW - 1, heatH - 1);
  ctx.restore();

  // FP32 vs Dequantized Phosphor Scope
  drawPrecisionGraticule(ctx, innerX, waveY, leftW, waveH, 8, 4);
  const midY = waveY + waveH * 0.5;
  const ampY = waveH * 0.44;

  // Quantization residual vertical bars
  ctx.save();
  const barStep = leftW / 256;
  for (let i = 0; i < 256; i++) {
    const px = innerX + (i / 255) * leftW;
    const eh = clamp(er[i] * errZoom * waveH * 0.55, 0, ampY);
    if (eh > 0.6) {
      ctx.fillStyle = "rgba(255, 129, 118,0.30)";
      ctx.fillRect(px, midY - eh, Math.max(1.4, barStep), eh * 2);
    }
  }
  ctx.restore();

  const fpPts = [];
  const dqPts = [];
  let maxErrIdx = 0;
  let maxFpIdx = 0;
  for (let i = 0; i < 256; i++) {
    const px = innerX + (i / 255) * leftW;
    fpPts.push([px, midY - clamp(fp[i] / 2.3, -1, 1) * ampY]);
    dqPts.push([px, midY - clamp(dq[i] / 2.3, -1, 1) * ampY]);
    if (er[i] > er[maxErrIdx]) maxErrIdx = i;
    if (Math.abs(fp[i]) > Math.abs(fp[maxFpIdx])) maxFpIdx = i;
  }

  drawPhosphorTrace(ctx, fpPts, { color: PAL.cyan, coreColor: "#ffffff", width: 1.7, bloom: 11 });
  drawPhosphorTrace(ctx, dqPts, { color: PAL.accent, coreColor: "#f3f2eb", width: 1.5, bloom: 9 });

  // Peak error reticle
  const [ex, ey] = dqPts[maxErrIdx];
  ctx.save();
  ctx.beginPath();
  ctx.arc(ex, ey, 5.5, 0, Math.PI * 2);
  ctx.strokeStyle = PAL.fault;
  ctx.shadowColor = PAL.fault;
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Block labels & inline legend
  ctx.font = MONO_XS;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = PAL.cyan; ctx.fillText("━ FP32 REF", innerX + 8, waveY + 6);
  ctx.fillStyle = PAL.accent; ctx.fillText(`━ ${SCHEMES[scheme]} DEQ`, innerX + 84, waveY + 6);
  ctx.fillStyle = PAL.fault; ctx.fillText("█ |ERR|", innerX + 166, waveY + 6);

  if (!compact) {
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.muted;
    ctx.fillText("+2.2", innerX - 6, waveY + 6);
    ctx.fillText("0.0", innerX - 6, midY - 4);
    ctx.fillText("-2.2", innerX - 6, waveY + waveH - 12);
  }
  ctx.restore();

  snapCandidates.push(
    { x: ex, y: ey, label: `MAX ERR[${maxErrIdx}] Δ=${er[maxErrIdx].toFixed(4)} · BLK ${maxErrIdx >> 5}` },
    { x: fpPts[maxFpIdx][0], y: fpPts[maxFpIdx][1], label: `PEAK W[${maxFpIdx}] ${fp[maxFpIdx].toFixed(3)} → ${dq[maxFpIdx].toFixed(3)}` }
  );

  // --- Upper-Right: Live Scheme Benchmark + Weight Distribution Histogram ---
  if (rightW > 0) {
    const rx = innerX + leftW + 18;
    ctx.save();
    ctx.strokeStyle = PAL.hairline;
    ctx.beginPath();
    ctx.moveTo(rx - 9, innerY);
    ctx.lineTo(rx - 9, innerY + topH);
    ctx.stroke();

    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("SCHEME SQNR BENCHMARK (256W)", rx, innerY + 2);

    const benchH = Math.round(topH * 0.56);
    const rowH = (benchH - 22) / 3;
    for (let s = 0; s < 3; s++) {
      const sq = cmp[s * 4], rm = cmp[s * 4 + 1], ra = cmp[s * 4 + 2], by = Math.round(cmp[s * 4 + 3]);
      const ry = innerY + 20 + s * rowH;
      const active = s === scheme;
      const col = active ? PAL.accent : (s === 0 ? PAL.emerald : PAL.cyan);

      roundRect(rx, ry, rightW, rowH - 6, 7);
      ctx.fillStyle = active ? hexAlpha(PAL.accent, 0.14) : "rgba(255,255,255,0.025)";
      ctx.fill();
      ctx.strokeStyle = active ? hexAlpha(PAL.accent, 0.65) : PAL.hairline;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = '600 10px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = active ? "#ffffff" : PAL.ink;
      ctx.textAlign = "left";
      ctx.fillText(`${SCHEMES[s]}  ${sq.toFixed(1)} dB`, rx + 9, ry + 7);
      ctx.font = '500 9px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "right";
      ctx.fillText(`${ra.toFixed(2)}× · ${by}B · ε${rm.toFixed(3)}`, rx + rightW - 9, ry + 8);

      const barW = rightW - 18;
      const fillW = clamp(sq / 52, 0.05, 1) * barW;
      roundRect(rx + 9, ry + rowH - 18, barW, 7, 3);
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fill();
      roundRect(rx + 9, ry + rowH - 18, fillW, 7, 3);
      ctx.fillStyle = col;
      if (active) { ctx.shadowColor = col; ctx.shadowBlur = 0; }
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Weight Distribution Histogram (16 bins across [-2.2..+2.2])
    const distY = innerY + benchH + 8;
    const distH = topH - benchH - 8;
    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText("DEQUANTIZED WEIGHT DISTRIBUTION & BLOCK SCALES", rx, distY);

    const bins = new Float32Array(16);
    let maxBin = 1;
    for (let i = 0; i < 256; i++) {
      const bi = clamp(Math.floor(((dq[i] + 2.2) / 4.4) * 16), 0, 15);
      bins[bi]++;
      if (bins[bi] > maxBin) maxBin = bins[bi];
    }
    const hy = distY + 16;
    const hh = Math.max(24, distH - 34);
    const bw = rightW / 16;
    for (let b = 0; b < 16; b++) {
      const h = (bins[b] / maxBin) * hh;
      const bx = rx + b * bw + 1.5;
      ctx.fillStyle = b >= 7 && b <= 8 ? hexAlpha(PAL.cyan, 0.72) : hexAlpha(PAL.gold, 0.55);
      ctx.fillRect(bx, hy + hh - h, Math.max(2, bw - 3), h);
    }
    ctx.strokeStyle = PAL.hairline;
    ctx.beginPath(); ctx.moveTo(rx, hy + hh + 0.5); ctx.lineTo(rx + rightW, hy + hh + 0.5); ctx.stroke();
    // Block scale spark ticks cleanly below histogram baseline
    ctx.fillStyle = PAL.muted;
    ctx.font = '500 8.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillText(`Δs₀=${scales[0].toFixed(3)} · Δs₄=${scales[4].toFixed(3)} · z₀=${scales[8].toFixed(2)}`, rx, hy + hh + 6);
    ctx.restore();
  }

  // --- Bottom Unified Band: RMSNorm(x) & SwiGLU(gate, up) Phosphor Activation Scopes ---
  ctx.save();
  ctx.strokeStyle = PAL.rim;
  ctx.beginPath();
  ctx.moveTo(innerX, botY - 7);
  ctx.lineTo(innerX + innerW, botY - 7);
  ctx.stroke();
  ctx.restore();

  const splitGap = 16;
  const halfW = Math.floor((innerW - splitGap) * 0.5);

  // Left: RMSNorm(x)
  drawPrecisionGraticule(ctx, innerX, botY, halfW, botH, 8, 2);
  const rMid = botY + botH * 0.56;
  const rAmp = botH * 0.34;
  const rmsPts = [];
  for (let i = 0; i < 64; i++) {
    const px = innerX + (i / 63) * halfW;
    const py = rMid - clamp(rms[i] / 2.2, -1, 1) * rAmp;
    rmsPts.push([px, py]);
    ctx.fillStyle = rms[i] >= 0 ? "rgba(155, 216, 178,0.20)" : "rgba(156, 203, 219,0.18)";
    ctx.fillRect(px - 1, Math.min(rMid, py), Math.max(1.5, halfW / 64 - 1), Math.abs(rMid - py));
  }
  drawPhosphorTrace(ctx, rmsPts, { color: PAL.emerald, coreColor: "#ffffff", width: 1.8, bloom: 12 });
  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.emerald;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("RMSNORM(x) · 64D", innerX + 8, botY + 5);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.muted;
  ctx.fillText(`RMS ${f[G.Q_RMS_OUT].toFixed(3)}`, innerX + halfW - 8, botY + 5);
  ctx.restore();

  // Right: SwiGLU(gate, up) auto-ranged so subtle activation dynamics read with razor clarity
  const sx0 = innerX + halfW + splitGap;
  const swW = innerW - halfW - splitGap;
  drawPrecisionGraticule(ctx, sx0, botY, swW, botH, 8, 2);
  const sMid = botY + botH * 0.56;
  const sAmp = botH * 0.34;
  let maxAbsSwi = 0.08;
  let maxSwiIdx = 0;
  for (let i = 0; i < 64; i++) {
    const av = Math.abs(swi[i]);
    if (av > maxAbsSwi) maxAbsSwi = av;
    if (av > Math.abs(swi[maxSwiIdx])) maxSwiIdx = i;
  }
  const swiScale = maxAbsSwi * 1.18;
  const swiPts = [];
  for (let i = 0; i < 64; i++) {
    const px = sx0 + (i / 63) * swW;
    const py = sMid - clamp(swi[i] / swiScale, -1, 1) * sAmp;
    swiPts.push([px, py]);
    ctx.fillStyle = swi[i] >= 0 ? "rgba(255, 113, 61,0.22)" : "rgba(255,190,85,0.20)";
    ctx.fillRect(px - 1, Math.min(sMid, py), Math.max(1.5, swW / 64 - 1), Math.abs(sMid - py));
  }
  drawPhosphorTrace(ctx, swiPts, { color: PAL.accent, coreColor: "#f3f2eb", width: 1.8, bloom: 12 });
  snapCandidates.push({
    x: swiPts[maxSwiIdx][0],
    y: swiPts[maxSwiIdx][1],
    label: `SWIGLU[${maxSwiIdx}] = ${swi[maxSwiIdx].toFixed(3)}`,
  });

  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.accent;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("SWIGLU(gate, up) FFN · 64D", sx0 + 8, botY + 5);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.muted;
  ctx.fillText(`MEAN |y| ${f[G.Q_SWI_OUT].toFixed(3)} · ±${swiScale.toFixed(2)}`, sx0 + swW - 8, botY + 5);
  ctx.restore();

  scopeReadoutFn = (px, py) => {
    if (px >= innerX && px <= innerX + leftW && py >= waveY && py <= waveY + waveH) {
      const idx = clamp(Math.round(((px - innerX) / leftW) * 255), 0, 255);
      return `W[${idx}] B${idx >> 5} · FP32 ${fp[idx].toFixed(3)} · ${SCHEMES[scheme]} ${dq[idx].toFixed(3)} · Δ${er[idx].toFixed(4)}`;
    }
    if (px >= innerX && px <= innerX + leftW && py >= heatY && py <= heatY + heatH) {
      const blk = clamp(Math.floor(((py - heatY) / heatH) * 8), 0, 7);
      const col = clamp(Math.floor(((px - innerX) / leftW) * 32), 0, 31);
      const idx = blk * 32 + col;
      return `BLK ${blk}[${col}] · s=${scales[blk].toFixed(4)} · Δ=${er[idx].toFixed(4)}`;
    }
    if (py >= botY && py <= botY + botH) {
      if (px >= innerX && px <= innerX + halfW) {
        const idx = clamp(Math.round(((px - innerX) / halfW) * 63), 0, 63);
        return `RMSNORM[${idx}] = ${rms[idx].toFixed(3)}`;
      }
      if (px >= sx0 && px <= sx0 + swW) {
        const idx = clamp(Math.round(((px - sx0) / swW) * 63), 0, 63);
        return `SWIGLU[${idx}] = ${swi[idx].toFixed(3)}`;
      }
    }
    return "";
  };

  return { scheme, sqnr: f[G.Q_SQNR], ratio: f[G.Q_RATIO] };
}

function renderStage0Deck(dk, st, dt) {
  const knobSpecs = [
    {
      id: "quant_scheme", label: "QUANT SCHEME", shortLabel: "SCHEME",
      min: 0, max: 2, step: 1, def: 2, value: st.scheme, discrete: true, color: PAL.accent,
      format: (v) => SCHEMES[Math.round(v)] || "Q4_K",
      apply: (v) => wasm.set_quant_scheme(Math.round(v)),
    },
    {
      id: "err_zoom", label: "RESIDUAL GAIN", shortLabel: "ERR GAIN",
      min: 0.5, max: 4.0, step: 0.1, def: 1.6, value: errZoom, color: PAL.cyan,
      format: (v) => `${v.toFixed(1)}×`,
      apply: (v) => { errZoom = v; },
    },
  ];
  const switchSpecs = [
    { id: "q-0", label: "Q8_0 (3.8×)", active: st.scheme === 0, color: PAL.emerald, onClick: () => wasm.set_quant_scheme(0) },
    { id: "q-1", label: "Q4_0 (7.1×)", active: st.scheme === 1, color: PAL.cyan, onClick: () => wasm.set_quant_scheme(1) },
    { id: "q-2", label: "Q4_K (6.7×)", active: st.scheme === 2, color: PAL.accent, onClick: () => wasm.set_quant_scheme(2) },
    { id: "q-step", label: "STEP +1", active: false, color: PAL.gold, onClick: () => dispatch("step") },
  ];
  layoutAndDrawDeck(dk, 0, "Q8 / Q4 QUANT", "BLOCK-32 · RMS · SWIGLU", PAL.cyan, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// STAGE 1: GQA CAUSAL SOFTMAX MATRIX + RoPE PHASE DIAL + SLIDING KV CACHE
// =========================================================================
function renderStage1Scope(sc) {
  const u = gU32();
  const f = gF32();
  const mat = new Float32Array(memory.buffer, attnPtr, 1024);
  const rope = new Float32Array(memory.buffer, attnPtr + 4096, 128);
  const probs = new Float32Array(memory.buffer, attnPtr + 4672, 16);
  const kvAge = new Uint32Array(memory.buffer, attnPtr + 5760, 16);

  const seqPos = u[G.A_SEQ_POS];
  const kvWin = u[G.KV_WIN];
  const evicted = u[G.A_EVICTED];
  const temp = f[G.A_TEMP];
  const topp = f[G.A_TOPP];
  const sampled = u[G.A_SAMPLED];

  drawScopeHeader(
    sc,
    "GQA 4:2 CAUSAL ATTENTION · RoPE ROTARY DIAL & SLIDING KV-CACHE",
    "GQA / RoPE KV",
    PAL.accent,
    `POS ${seqPos} · WIN ${kvWin}/16 (EVICTED ${evicted}) · T=${temp.toFixed(2)} · TOP-P=${topp.toFixed(2)}`,
    `TOKEN "${VOCAB[sampled].toUpperCase()}" · H=${f[G.A_ENTROPY].toFixed(2)}b`,
    PAL.accent
  );

  const compact = W < 700;
  const innerX = sc.x + 16;
  const innerY = sc.y + 42;
  const innerW = sc.w - 32;
  const innerH = sc.h - 58;

  const leftW = compact ? innerW : Math.round(innerW * 0.46);
  const rightX = innerX + leftW + 16;
  const rightW = innerW - leftW - 16;

  // --- Left: 2x2 GQA Softmax Weight Matrix (4 Q-Heads -> 2 KV-Heads) ---
  const matAreaH = compact ? Math.round(innerH * 0.56) : innerH;
  const cellGap = 12;
  const headW = Math.floor((leftW - cellGap) * 0.5);
  const headH = Math.floor((matAreaH - cellGap) * 0.5);
  const side = Math.max(64, Math.min(headW - 6, headH - 18));
  const cs = side / 16;

  const headBoxes = [];
  for (let qh = 0; qh < 4; qh++) {
    const col = qh % 2;
    const row = Math.floor(qh / 2);
    const gx = innerX + col * (headW + cellGap) + Math.floor((headW - side) * 0.5);
    const gy = innerY + row * (headH + cellGap) + 15;
    headBoxes.push({ qh, gx, gy, side });

    ctx.save();
    ctx.font = '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = qh < 2 ? PAL.cyan : PAL.accent;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(`Q${qh} → KV${qh >> 1}`, gx, gy - 3);
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "right";
    ctx.fillText(`GQA 4:2`, gx + side, gy - 3);

    for (let qi = 0; qi < 16; qi++) {
      for (let ki = 0; ki < 16; ki++) {
        const val = mat[(qh * 16 + qi) * 16 + ki];
        if (ki > qi) {
          ctx.fillStyle = "rgba(8,10,15,0.92)";
        } else {
          ctx.fillStyle = rampPhosphorHeat(Math.pow(clamp(val, 0, 1), 0.58));
        }
        ctx.fillRect(gx + ki * cs, gy + qi * cs, Math.ceil(cs + 0.15), Math.ceil(cs + 0.15));
      }
    }

    // Highlight active causal sliding-window diagonal boundary
    const diagOffset = clamp(kvWin, 4, 16);
    if (diagOffset < 16) {
      ctx.strokeStyle = hexAlpha(PAL.gold, 0.72);
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(gx, gy + diagOffset * cs);
      ctx.lineTo(gx + (16 - diagOffset) * cs, gy + 16 * cs);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = PAL.rim;
    ctx.lineWidth = 1;
    ctx.strokeRect(gx + 0.5, gy + 0.5, side, side);
    ctx.restore();
  }

  // --- Right Panel (Desktop) or Lower Band (Mobile): RoPE Rotary Dial + KV Strip + Top-P Sampler ---
  const rX = compact ? innerX : rightX;
  const rY = compact ? innerY + matAreaH + 10 : innerY;
  const rW = compact ? innerW : rightW;
  const rH = compact ? innerH - matAreaH - 10 : innerH;

  if (!compact) {
    ctx.save();
    ctx.strokeStyle = PAL.hairline;
    ctx.beginPath();
    ctx.moveTo(rX - 8, innerY);
    ctx.lineTo(rX - 8, innerY + innerH);
    ctx.stroke();
    ctx.restore();
  }

  const topPanelH = Math.round(rH * 0.54);
  const botPanelY = rY + topPanelH + 12;
  const botPanelH = rH - topPanelH - 12;

  // 1. RoPE Frequency-Band Rotary Phase Dial + Carrier Phosphor Traces + KV Strip
  const kvStripH = compact ? 30 : 42;
  const dialAreaH = topPanelH - kvStripH - 12;
  const dialR = clamp(Math.floor(dialAreaH * 0.42), 26, 62);
  const dialCx = rX + dialR + 14;
  const dialCy = rY + 14 + dialAreaH * 0.5;
  const pairCols = [PAL.accent, PAL.gold, PAL.emerald, PAL.cyan];
  const pairFreqs = ["1.00", "0.32", "0.10", "0.03"];

  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("RoPE FREQUENCY-BAND ROTARY PHASE DIAL (θ = p·ωₖ)", rX, rY);

  // Outer machined dial bezel & degree ticks
  for (let ring = 0; ring < 4; ring++) {
    const rr = dialR * (1 - ring * 0.19);
    ctx.beginPath();
    ctx.arc(dialCx, dialCy, rr, 0, Math.PI * 2);
    ctx.strokeStyle = ring === 0 ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  for (let deg = 0; deg < 24; deg++) {
    const a = (deg / 24) * Math.PI * 2;
    const r0 = dialR + 2;
    const r1 = dialR + (deg % 6 === 0 ? 7 : 4);
    ctx.strokeStyle = deg % 6 === 0 ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.10)";
    ctx.beginPath();
    ctx.moveTo(dialCx + Math.cos(a) * r0, dialCy + Math.sin(a) * r0);
    ctx.lineTo(dialCx + Math.cos(a) * r1, dialCy + Math.sin(a) * r1);
    ctx.stroke();
  }

  const lastRow = clamp(seqPos - 1, 0, 15);
  for (let d = 0; d < 4; d++) {
    const rc = rope[lastRow * 8 + d * 2];
    const rs = rope[lastRow * 8 + d * 2 + 1];
    const rad = dialR * (1 - d * 0.19);
    const vx = dialCx + rc * rad;
    const vy = dialCy - rs * rad;
    ctx.strokeStyle = pairCols[d];
    ctx.shadowColor = pairCols[d];
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(dialCx, dialCy);
    ctx.lineTo(vx, vy);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(vx, vy, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.shadowBlur = 0;
    snapCandidates.push({
      x: vx, y: vy,
      label: `RoPE ω${d}=${pairFreqs[d]} · cos=${rc.toFixed(2)} sin=${rs.toFixed(2)}`,
    });
  }
  ctx.beginPath();
  ctx.arc(dialCx, dialCy, 3, 0, Math.PI * 2);
  ctx.fillStyle = PAL.ink;
  ctx.fill();

  // RoPE 4-band cos carrier phosphor waves to right of dial
  const waveX = dialCx + dialR + 20;
  const waveW = Math.max(60, rX + rW - waveX);
  const waveY = rY + 20;
  const waveH = dialAreaH - 14;
  if (waveW > 80) {
    drawPrecisionGraticule(ctx, waveX, waveY, waveW, waveH, 8, 2);
    for (let d = 0; d < 4; d++) {
      const pts = [];
      for (let p = 0; p < 16; p++) {
        pts.push([
          waveX + (p / 15) * waveW,
          waveY + waveH * 0.5 - rope[p * 8 + d * 2] * (waveH * 0.42),
        ]);
      }
      drawPhosphorTrace(ctx, pts, { color: pairCols[d], coreColor: "#ffffff", width: 1.3, bloom: 7 });
    }
  }

  // Sliding KV-Cache Occupancy Strip (16 ring slots)
  const kvY = rY + topPanelH - kvStripH;
  const slotW = rW / 16;
  const minActive = seqPos > kvWin ? seqPos - kvWin : 0;
  const newestSlot = seqPos > 0 ? (seqPos - 1) % 16 : 0;
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.fillText(`SLIDING KV-CACHE RING (ACTIVE ${Math.min(seqPos, kvWin)}/${kvWin} · EVICTED ${evicted})`, rX, kvY - 12);

  for (let s = 0; s < 16; s++) {
    const age = kvAge[s];
    const active = age !== 0xFFFFFFFF && age >= minActive;
    const isHead = active && s === newestSlot;
    const sx = rX + s * slotW;
    const sw = Math.max(6, slotW - 3);
    const sh = kvStripH - 4;

    roundRect(sx, kvY + 2, sw, sh, 5);
    if (isHead) {
      ctx.fillStyle = hexAlpha(PAL.cyan, 0.24);
      ctx.strokeStyle = PAL.cyan;
    } else if (active) {
      ctx.fillStyle = hexAlpha(PAL.accent, 0.20);
      ctx.strokeStyle = hexAlpha(PAL.accent, 0.72);
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
    }
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.stroke();

    // Top occupancy LED bar
    if (active) {
      ctx.fillStyle = isHead ? PAL.cyan : PAL.accent;
      ctx.fillRect(sx + 3, kvY + 5, sw - 6, 2.5);
    }
    if (sw >= 18) {
      ctx.font = '600 8.5px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = isHead ? "#ffffff" : active ? PAL.ink : "rgba(140,151,171,0.45)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(age === 0xFFFFFFFF ? "--" : String(age % 100), sx + sw * 0.5, kvY + 2 + sh * 0.58);
    }
  }
  ctx.restore();

  // 2. Bottom-Right: Temperature + Nucleus Top-P Token Sampler
  ctx.save();
  ctx.strokeStyle = PAL.hairline;
  ctx.beginPath();
  ctx.moveTo(rX, botPanelY - 6);
  ctx.lineTo(rX + rW, botPanelY - 6);
  ctx.stroke();

  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(`NUCLEUS TOP-P SAMPLER (k=${u[G.A_NUC_K]} ACTIVE · PPL ${f[G.A_PPL].toFixed(2)})`, rX, botPanelY);
  ctx.restore();

  const barY = botPanelY + 18;
  const barH = Math.max(36, botPanelH - 36);
  drawPrecisionGraticule(ctx, rX, barY, rW, barH, 8, 3);
  const colW = rW / 16;
  const maxP = Math.max(0.25, ...probs);

  ctx.save();
  for (let i = 0; i < 16; i++) {
    const p = probs[i];
    const h = clamp((p / maxP) * (barH - 8), 0, barH - 6);
    const bx = rX + i * colW + 2;
    const bw = Math.max(4, colW - 4);
    const isSamp = i === sampled;
    const inNuc = p > 0.0001;

    roundRect(bx, barY + barH - Math.max(2, h), bw, Math.max(2, h), 3);
    if (isSamp) {
      ctx.fillStyle = PAL.accent;
      ctx.shadowColor = PAL.accent;
      ctx.shadowBlur = 0;
    } else if (inNuc) {
      ctx.fillStyle = hexAlpha(PAL.cyan, 0.72);
      ctx.shadowBlur = 0;
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.shadowBlur = 0;
    }
    ctx.fill();
    ctx.shadowBlur = 0;

    if (isSamp) {
      snapCandidates.push({
        x: bx + bw * 0.5,
        y: barY + barH - h,
        label: `SAMPLED "${VOCAB[i]}" · p=${(p * 100).toFixed(1)}%`,
      });
    }

    if (!compact || i % 2 === 0 || isSamp) {
      ctx.font = '500 8.5px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = isSamp ? PAL.accent : inNuc ? PAL.ink : "rgba(140,151,171,0.4)";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(VOCAB[i].slice(0, 4), bx + bw * 0.5, barY + barH + 4);
    }
  }
  ctx.restore();

  scopeReadoutFn = (px, py) => {
    for (const hb of headBoxes) {
      if (px >= hb.gx && px <= hb.gx + hb.side && py >= hb.gy && py <= hb.gy + hb.side) {
        const ki = clamp(Math.floor(((px - hb.gx) / hb.side) * 16), 0, 15);
        const qi = clamp(Math.floor(((py - hb.gy) / hb.side) * 16), 0, 15);
        const val = mat[(hb.qh * 16 + qi) * 16 + ki];
        return `Q${hb.qh}[q=${qi},k=${ki}] → α=${val.toFixed(3)}${ki > qi ? " (MASKED)" : ""}`;
      }
    }
    if (px >= rX && px <= rX + rW && py >= barY && py <= barY + barH) {
      const idx = clamp(Math.floor(((px - rX) / rW) * 16), 0, 15);
      return `VOCAB "${VOCAB[idx]}" · p=${(probs[idx] * 100).toFixed(1)}%`;
    }
    return "";
  };

  return { temp, topp, kvWin, seqPos, sampled };
}

function renderStage1Deck(dk, st, dt) {
  const knobSpecs = [
    {
      id: "attn_temp", label: "SAMPLER TEMP", shortLabel: "TEMP",
      min: 0.10, max: 2.00, step: 0.05, def: 0.70, value: st.temp, color: PAL.accent,
      format: (v) => `T=${v.toFixed(2)}`,
      apply: (v) => wasm.set_attn_temp(v),
    },
    {
      id: "attn_topp", label: "NUCLEUS TOP-P", shortLabel: "TOP-P",
      min: 0.10, max: 1.00, step: 0.05, def: 0.90, value: st.topp, color: PAL.cyan,
      format: (v) => `p=${v.toFixed(2)}`,
      apply: (v) => wasm.set_attn_topp(v),
    },
    {
      id: "kv_window", label: "KV WINDOW", shortLabel: "KV WIN",
      min: 4, max: 16, step: 1, def: 12, value: st.kvWin, discrete: true, color: PAL.gold,
      format: (v) => `${Math.round(v)} / 16`,
      apply: (v) => wasm.set_kv_window(Math.round(v)),
    },
  ];
  const switchSpecs = [
    { id: "a-greedy", label: "GREEDY 0.2", active: st.temp <= 0.25, color: PAL.cyan, onClick: () => { wasm.set_attn_temp(0.20); wasm.set_attn_topp(0.60); } },
    { id: "a-bal", label: "BALANCED", active: Math.abs(st.temp - 0.70) < 0.06 && Math.abs(st.topp - 0.90) < 0.06, color: PAL.emerald, onClick: () => { wasm.set_attn_temp(0.70); wasm.set_attn_topp(0.90); } },
    { id: "a-w8", label: "KV WIN 8", active: st.kvWin === 8, color: PAL.gold, onClick: () => wasm.set_kv_window(8) },
    { id: "a-w16", label: "KV WIN 16", active: st.kvWin === 16, color: PAL.accent, onClick: () => wasm.set_kv_window(16) },
  ];
  layoutAndDrawDeck(dk, 1, "GQA / RoPE KV", "4Q:2KV · TOP-P SAMPLER", PAL.accent, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// STAGE 2: 80-BIN LOG-MEL SPECTROGRAM + MFCC CEPSTRAL ENVELOPE + VAD GATE
// =========================================================================
function renderStage2Scope(sc) {
  const u = gU32();
  const f = gF32();
  const spec = new Float32Array(memory.buffer, melPtr, 2048);
  const wave = new Float32Array(memory.buffer, melPtr + 8192, 128);
  const vadH = new Uint32Array(memory.buffer, melPtr + 8704, 64);
  const rmsH = new Float32Array(memory.buffer, melPtr + 8960, 64);
  const pitH = new Float32Array(memory.buffer, melPtr + 9216, 64);

  const head = u[G.V_HEAD];
  const vadState = u[G.V_STATE];
  const rmsDb = f[G.V_RMS_DB];
  const pitchHz = f[G.V_PITCH_HZ];
  const vadThresh = f[G.VAD_THRESH];
  const commits = u[G.V_COMMITS];
  const vadCol = VAD_COLS[vadState] || PAL.muted;

  drawScopeHeader(
    sc,
    "80-BIN LOG-MEL WATERFALL · MFCC CEPSTRAL ENVELOPE & VAD GATE",
    "80-BIN MEL / VAD",
    PAL.emerald,
    `F0 ${pitchHz.toFixed(0)} Hz · RMS ${rmsDb.toFixed(1)} dBFS · THR ${vadThresh.toFixed(1)} dB · ${commits} COMMITS`,
    `VAD: ${(VAD_NAMES[vadState] || "SILENCE").toUpperCase()} · ${(f[G.V_PROB] * 100).toFixed(0)}%`,
    vadCol
  );

  const compact = W < 680;
  const padL = compact ? 14 : 44;
  const innerX = sc.x + padL;
  const innerY = sc.y + 42;
  const innerW = sc.w - padL - 16;
  const innerH = sc.h - 58;

  const specH = Math.round(innerH * 0.53);
  const vadStripH = 34;
  const botY = innerY + specH + vadStripH + 20;
  const botH = Math.max(70, innerH - specH - vadStripH - 20);

  const envW = compact ? 0 : clamp(Math.round(innerW * 0.21), 160, 235);
  const wfW = innerW - (envW ? envW + 14 : 0);

  // --- 1. Luminous 80-Bin Log-Mel Spectrogram Waterfall (interpolated smoothly from live 32-band WASM matrix) ---
  const bins80 = 80;
  const cw = wfW / 64;
  const ch = specH / bins80;
  for (let col = 0; col < 64; col++) {
    const idx = (head + col) % 64;
    const base = idx * 32;
    for (let b = 0; b < bins80; b++) {
      const mPos = (b / (bins80 - 1)) * 31;
      const m0 = Math.floor(mPos);
      const m1 = Math.min(31, m0 + 1);
      const frac = mPos - m0;
      const val = (spec[base + m0] * (1 - frac) + spec[base + m1] * frac) * melContrast;
      ctx.fillStyle = rampSpectro(val);
      ctx.fillRect(innerX + col * cw, innerY + (bins80 - 1 - b) * ch, Math.ceil(cw + 0.35), Math.ceil(ch + 0.35));
    }
  }

  // Subtle horizontal Mel frequency guide lines + scale labels
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  ctx.font = MONO_XS;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const [frac, lbl] of [[0.0, "8kHz"], [0.25, "4kHz"], [0.5, "1.8k"], [0.75, "600"], [1.0, "80Hz"]]) {
    const py = innerY + frac * specH;
    ctx.beginPath(); ctx.moveTo(innerX, py); ctx.lineTo(innerX + wfW, py); ctx.stroke();
    if (!compact) {
      ctx.fillStyle = "rgba(140,151,171,0.75)";
      ctx.fillText(lbl, innerX - 6, py);
    }
  }
  ctx.strokeStyle = PAL.rim;
  ctx.strokeRect(innerX + 0.5, innerY + 0.5, wfW - 1, specH - 1);
  ctx.restore();

  // Glowing F0 Pitch Contour phosphor overlay
  const pitchSegments = [];
  let curSeg = [];
  let maxPitchPt = null;
  let maxPitchVal = 0;
  for (let col = 0; col < 64; col++) {
    const pit = pitH[(head + col) % 64];
    if (pit > 40) {
      const px = innerX + (col + 0.5) * cw;
      const py = innerY + specH - clamp(pit / 320, 0, 1) * specH;
      curSeg.push([px, py]);
      if (pit > maxPitchVal) { maxPitchVal = pit; maxPitchPt = { x: px, y: py, pit }; }
    } else if (curSeg.length) {
      pitchSegments.push(curSeg);
      curSeg = [];
    }
  }
  if (curSeg.length) pitchSegments.push(curSeg);
  for (const seg of pitchSegments) {
    if (seg.length >= 2) drawPhosphorTrace(ctx, seg, { color: PAL.emerald, coreColor: "#ffffff", width: 2.0, bloom: 12 });
  }
  if (maxPitchPt) {
    snapCandidates.push({ x: maxPitchPt.x, y: maxPitchPt.y, label: `F0 PEAK ${maxPitchPt.pit.toFixed(0)} Hz` });
  }

  // --- Right Integrated Panel: MFCC Cepstral Spectral Envelope (live + peak-hold decay) ---
  if (envW > 0) {
    const ex = innerX + wfW + 14;
    drawPrecisionGraticule(ctx, ex, innerY, envW, specH, 4, 4);
    const melLive = new Float32Array(32);
    const melHold = new Float32Array(32);
    const newest = (head + 63) % 64;
    for (let m = 0; m < 32; m++) {
      melLive[m] = spec[newest * 32 + m];
      let pk = 0;
      for (let back = 0; back < 24; back++) {
        const fi = (head + 63 - back) % 64;
        const wDecay = Math.exp(-back * 0.085);
        pk = Math.max(pk, spec[fi * 32 + m] * wDecay);
      }
      melHold[m] = Math.max(melLive[m], pk);
    }

    const envPts = [];
    for (let b = 0; b < 40; b++) {
      const mPos = (b / 39) * 31;
      let acc = 0, wsum = 0;
      for (let m = 0; m < 32; m++) {
        const d = (m - mPos) * 0.55;
        const w = Math.exp(-d * d);
        acc += melHold[m] * w;
        wsum += w;
      }
      const sm = clamp((acc / Math.max(1e-5, wsum)) * melContrast, 0, 1);
      const py = innerY + 18 + (1 - b / 39) * (specH - 22);
      const px = ex + 6 + sm * (envW - 14);
      envPts.push([px, py]);
    }

    ctx.save();
    for (let m = 0; m < 32; m++) {
      const vHold = clamp(melHold[m] * melContrast, 0, 1);
      const vLive = clamp(melLive[m] * melContrast, 0, 1);
      const py = innerY + 18 + (1 - (m + 0.5) / 32) * (specH - 22);
      const bh = Math.max(2, (specH - 22) / 32 - 2);
      ctx.fillStyle = hexAlpha(PAL.cyan, 0.22);
      ctx.fillRect(ex + 4, py - bh * 0.5, vHold * (envW - 12), bh);
      ctx.fillStyle = hexAlpha(PAL.emerald, 0.52);
      ctx.fillRect(ex + 4, py - bh * 0.5, vLive * (envW - 12), bh);
    }
    ctx.restore();
    drawPhosphorTrace(ctx, envPts, { color: PAL.gold, coreColor: "#ffffff", width: 2.0, bloom: 12 });

    ctx.save();
    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.gold;
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText("MFCC CEPSTRAL ENV", ex + envW - 8, innerY + 5);
    ctx.strokeStyle = PAL.rim;
    ctx.strokeRect(ex + 0.5, innerY + 0.5, envW - 1, specH - 1);
    ctx.restore();
  }

  // --- 2. Endpointing VAD FSM Ribbon ---
  const vy = innerY + specH + 10;
  ctx.save();
  const segW = innerW / 64;
  for (let col = 0; col < 64; col++) {
    const st = vadH[(head + col) % 64];
    ctx.fillStyle = VAD_COLS[st] || "#303539";
    ctx.fillRect(innerX + col * segW, vy, Math.ceil(segW - 0.8), 14);
  }
  ctx.strokeStyle = PAL.hairline;
  ctx.strokeRect(innerX + 0.5, vy + 0.5, innerW - 1, 14);

  // Legend badges below ribbon
  let lx = innerX;
  ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (let s = 0; s < 5; s++) {
    const active = vadState === s;
    ctx.fillStyle = VAD_COLS[s];
    if (active) { ctx.shadowColor = VAD_COLS[s]; ctx.shadowBlur = 0; }
    ctx.fillRect(lx, vy + 21, 7, 7);
    ctx.shadowBlur = 0;
    ctx.fillStyle = active ? "#ffffff" : PAL.muted;
    const lbl = compact ? VAD_NAMES[s].slice(0, 6) : VAD_NAMES[s];
    ctx.fillText(lbl, lx + 11, vy + 25);
    lx += compact ? 66 : 96;
  }
  ctx.restore();

  // --- 3. Bottom Band: Voiced Frame Waveform (Left) + Live VAD RMS Gate Trace (Right) ---
  const gapX = 16;
  const halfW = Math.floor((innerW - gapX) * 0.5);
  const traceHdr = 16;
  const traceY = botY + traceHdr;
  const traceH = Math.max(48, botH - traceHdr);

  // Left: Voiced Waveform
  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.accent;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("VOICED AUDIO FRAME (128 SMP)", innerX, botY);
  ctx.restore();
  drawPrecisionGraticule(ctx, innerX, traceY, halfW, traceH, 8, 2);
  const wMid = traceY + traceH * 0.5;
  const wAmp = traceH * 0.42;
  const wPts = [];
  for (let i = 0; i < 128; i++) {
    wPts.push([innerX + (i / 127) * halfW, wMid - clamp(wave[i], -1, 1) * wAmp]);
  }
  drawPhosphorTrace(ctx, wPts, { color: PAL.accent, coreColor: "#f3f2eb", width: 1.7, bloom: 10 });

  // Right: VAD RMS Energy vs Speech-Gate Threshold
  const rx = innerX + halfW + gapX;
  const rw = innerW - halfW - gapX;
  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.cyan;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("VAD SPEECH-GATE RMS TRACE", rx, botY);
  ctx.fillStyle = PAL.gold;
  ctx.textAlign = "right";
  ctx.fillText(`THR ${vadThresh.toFixed(1)} dBFS`, rx + rw, botY);
  ctx.restore();

  drawPrecisionGraticule(ctx, rx, traceY, rw, traceH, 8, 3);
  const dbToY = (db) => traceY + 4 + (1 - clamp((db + 60) / 60, 0, 1)) * (traceH - 8);
  const thrY = dbToY(vadThresh);

  // Shaded speech-gate open region above threshold
  ctx.save();
  const gateGrad = ctx.createLinearGradient(0, traceY, 0, thrY);
  gateGrad.addColorStop(0, "rgba(155, 216, 178,0.16)");
  gateGrad.addColorStop(1, "rgba(155, 216, 178,0.03)");
  ctx.fillStyle = gateGrad;
  ctx.fillRect(rx, traceY, rw, Math.max(0, thrY - traceY));

  ctx.strokeStyle = PAL.gold;
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(rx, thrY);
  ctx.lineTo(rx + rw, thrY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const rmsPts = [];
  for (let col = 0; col < 64; col++) {
    const db = rmsH[(head + col) % 64];
    rmsPts.push([rx + (col / 63) * rw, dbToY(db)]);
  }
  drawPhosphorTrace(ctx, rmsPts, {
    color: PAL.cyan,
    coreColor: "#ffffff",
    width: 2.0,
    bloom: 12,
    fillBottomY: traceY + traceH,
  });

  const lastRms = rmsPts[rmsPts.length - 1];
  snapCandidates.push({ x: lastRms[0], y: lastRms[1], label: `RMS ${rmsDb.toFixed(1)} dBFS · THR ${vadThresh.toFixed(1)} dB` });

  scopeReadoutFn = (px, py) => {
    if (px >= innerX && px <= innerX + wfW && py >= innerY && py <= innerY + specH) {
      const col = clamp(Math.floor(((px - innerX) / wfW) * 64), 0, 63);
      const bin = clamp(Math.floor((1 - (py - innerY) / specH) * 80), 0, 79);
      const idx = (head + col) % 64;
      const m = Math.round((bin / 79) * 31);
      const e = spec[idx * 32 + m];
      return `MEL BIN ${bin + 1}/80 · F=${col} · E=${e.toFixed(2)} · F0=${pitH[idx].toFixed(0)}Hz`;
    }
    if (px >= rx && px <= rx + rw && py >= botY && py <= botY + botH) {
      const col = clamp(Math.round(((px - rx) / rw) * 63), 0, 63);
      const idx = (head + col) % 64;
      return `RMS ${rmsH[idx].toFixed(1)} dBFS · ${VAD_NAMES[vadH[idx]]}`;
    }
    return "";
  };

  return { vadThresh, vadState, commits };
}

function renderStage2Deck(dk, st, dt) {
  const knobSpecs = [
    {
      id: "vad_thresh", label: "VAD THRESHOLD", shortLabel: "VAD THR",
      min: -48, max: -12, step: 1, def: -26, value: st.vadThresh, color: PAL.emerald,
      format: (v) => `${v.toFixed(1)} dB`,
      apply: (v) => wasm.set_vad_thresh(v),
    },
    {
      id: "mel_contrast", label: "SPEC GAIN", shortLabel: "GAIN",
      min: 0.6, max: 1.8, step: 0.05, def: 1.05, value: melContrast, color: PAL.gold,
      format: (v) => `${v.toFixed(2)}×`,
      apply: (v) => { melContrast = v; },
    },
  ];
  const switchSpecs = [
    { id: "v-sens", label: "SENS -36dB", active: Math.abs(st.vadThresh + 36) < 1.5, color: PAL.cyan, onClick: () => wasm.set_vad_thresh(-36) },
    { id: "v-std", label: "STD -26dB", active: Math.abs(st.vadThresh + 26) < 1.5, color: PAL.emerald, onClick: () => wasm.set_vad_thresh(-26) },
    { id: "v-tight", label: "TIGHT -18dB", active: Math.abs(st.vadThresh + 18) < 1.5, color: PAL.gold, onClick: () => wasm.set_vad_thresh(-18) },
    { id: "v-step", label: "STEP FRAME", active: false, color: PAL.accent, onClick: () => dispatch("step") },
  ];
  layoutAndDrawDeck(dk, 2, "80-BIN MEL / VAD", "CEPSTRAL · SPEECH GATE", PAL.emerald, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// STAGE 3: MULTI-RANK LoRA SPECTRUM + RELIABILITY DIAGRAM + RECALL@FLOOR
// =========================================================================
function renderStage3Scope(sc) {
  const u = gU32();
  const f = gF32();
  const delta = new Float32Array(memory.buffer, loraPtr, 256);
  const bins = new Float32Array(memory.buffer, loraPtr + 1024, 60);
  const pr = new Float32Array(memory.buffer, loraPtr + 1280, 64);

  const rank = u[G.LORA_RANK];
  const calT = f[G.CALIB_TEMP];
  const eceRaw = f[G.L_ECE_RAW];
  const eceCal = f[G.L_ECE_CAL];
  const nllRaw = f[G.L_NLL_RAW];
  const nllCal = f[G.L_NLL_CAL];
  const rec90 = f[G.L_REC90];
  const rec95 = f[G.L_REC95];
  const paramPct = f[G.L_PARAM_PCT];
  const deltaNorm = f[G.L_DELTA_NRM];
  const precFloor = f[G.PREC_FLOOR];

  drawScopeHeader(
    sc,
    `LoRA RANK r=${rank} ENERGY SPECTRUM · ECE CALIBRATION & RECALL@FLOOR`,
    `LoRA r=${rank} & ECE`,
    PAL.gold,
    `PARAMS ${paramPct.toFixed(2)}% (d=512) · T=${calT.toFixed(2)} · NLL ${nllRaw.toFixed(3)}→${nllCal.toFixed(3)}`,
    `ECE ${eceRaw.toFixed(3)}→${eceCal.toFixed(3)} · R@95 ${(rec95 * 100).toFixed(0)}%`,
    eceCal < eceRaw ? PAL.emerald : PAL.gold
  );

  const compact = W < 700;
  const innerX = sc.x + 16;
  const innerY = sc.y + 42;
  const innerW = sc.w - 32;
  const innerH = sc.h - 58;

  const topH = Math.round(innerH * 0.55);
  const botY = innerY + topH + 14;
  const botH = innerH - topH - 14;

  const leftW = compact ? innerW : Math.round(innerW * 0.44);
  const rightX = innerX + leftW + 18;
  const rightW = innerW - leftW - 18;

  // --- Top-Left: LoRA 16x16 ΔW Heatmap + Multi-Rank Energy Spectrum Bars ---
  const matSide = clamp(Math.min(topH - 28, Math.floor(leftW * (compact ? 0.46 : 0.52))), 74, 220);
  const gx = innerX;
  const gy = innerY + 18;
  const cs = matSide / 16;

  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(`LoRA ΔW = (α/r)·B·A (r=${rank} · ‖ΔW‖=${deltaNorm.toFixed(2)})`, innerX, innerY);

  const rowEnergy = new Float32Array(16);
  let maxRowE = 1e-4;
  for (let r = 0; r < 16; r++) {
    let e = 0;
    for (let c = 0; c < 16; c++) {
      const v = delta[r * 16 + c];
      e += v * v;
      ctx.fillStyle = rampDiverge(v * 1.45);
      ctx.fillRect(gx + c * cs, gy + r * cs, Math.ceil(cs + 0.15), Math.ceil(cs + 0.15));
    }
    rowEnergy[r] = Math.sqrt(e);
    if (rowEnergy[r] > maxRowE) maxRowE = rowEnergy[r];
  }
  ctx.strokeStyle = PAL.rim;
  ctx.strokeRect(gx + 0.5, gy + 0.5, matSide, matSide);

  // Energy Spectrum beside ΔW heatmap (sorted descending singular-proxy row norms)
  const spX = gx + matSide + 14;
  const spW = leftW - matSide - 14;
  if (spW > 65) {
    const sorted = Array.from(rowEnergy).sort((a, b) => b - a);
    ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.gold;
    ctx.fillText("RANK ENERGY SPECTRUM", spX, gy);

    const barTop = gy + 16;
    const barAreaH = matSide - 34;
    const bw = spW / 16;
    for (let k = 0; k < 16; k++) {
      const activeRank = k < rank;
      const h = clamp((sorted[k] / maxRowE) * barAreaH, 2, barAreaH);
      const bx = spX + k * bw + 1;
      roundRect(bx, barTop + barAreaH - h, Math.max(2, bw - 2.5), h, 2);
      ctx.fillStyle = activeRank ? (k < 4 ? PAL.accent : k < 8 ? PAL.gold : PAL.cyan) : "rgba(255,255,255,0.08)";
      ctx.fill();
    }
    // Rank cutoff vertical guide
    const cutX = spX + (rank / 16) * spW;
    ctx.strokeStyle = PAL.emerald;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cutX, barTop);
    ctx.lineTo(cutX, barTop + barAreaH);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '500 8.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`r=${rank} · ${paramPct.toFixed(2)}% PARAMS`, spX, gy + matSide - 12);
  }
  ctx.restore();

  // --- Top-Right: Temperature-Scaled Reliability Diagram (ECE Pre vs Post) ---
  if (!compact) {
    ctx.save();
    ctx.strokeStyle = PAL.hairline;
    ctx.beginPath();
    ctx.moveTo(rightX - 9, innerY);
    ctx.lineTo(rightX - 9, innerY + topH);
    ctx.stroke();

    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`RELIABILITY DIAGRAM (TEMP SCALE T=${calT.toFixed(2)})`, rightX, innerY);
    ctx.restore();

    const rx = rightX + 26;
    const ry = innerY + 20;
    const rw = rightW - 34;
    const rh = topH - 36;
    drawPrecisionGraticule(ctx, rx, ry, rw, rh, 10, 4);

    // Perfect calibration diagonal y = x
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.34)";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(rx, ry + rh);
    ctx.lineTo(rx + rw, ry);
    ctx.stroke();
    ctx.setLineDash([]);

    const bw = rw / 10;
    const calLinePts = [];
    for (let b = 0; b < 10; b++) {
      const rAcc = bins[b * 6 + 1], rCnt = bins[b * 6 + 2];
      const cAcc = bins[b * 6 + 4], cCnt = bins[b * 6 + 5];
      if (rCnt > 0) {
        const bh = clamp(rAcc, 0, 1) * rh;
        roundRect(rx + b * bw + 2, ry + rh - bh, bw * 0.42, bh, 2);
        ctx.fillStyle = "rgba(255, 129, 118,0.42)";
        ctx.fill();
      }
      if (cCnt > 0) {
        const bh = clamp(cAcc, 0, 1) * rh;
        roundRect(rx + b * bw + bw * 0.48, ry + rh - bh, bw * 0.44, bh, 2);
        ctx.fillStyle = hexAlpha(PAL.emerald, 0.78);
        ctx.fill();
        calLinePts.push([rx + (b + 0.7) * bw, ry + rh - bh]);
      }
    }
    if (calLinePts.length >= 2) {
      drawPhosphorTrace(ctx, calLinePts, { color: PAL.emerald, coreColor: "#ffffff", width: 1.5, bloom: 8 });
    }

    ctx.font = MONO_XS;
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.muted;
    ctx.fillText("1.0", rx - 6, ry + 4);
    ctx.fillText("0.5", rx - 6, ry + rh * 0.5 + 2);
    ctx.fillText("0.0", rx - 6, ry + rh);

    ctx.textAlign = "left";
    ctx.fillStyle = PAL.fault;
    ctx.fillText(`■ PRE-CAL ECE ${eceRaw.toFixed(4)}`, rx + 8, ry + 10);
    ctx.fillStyle = PAL.emerald;
    ctx.fillText(`■ POST-CAL ECE ${eceCal.toFixed(4)}`, rx + 8, ry + 24);
    ctx.restore();
  }

  // --- Bottom Full-Width: Recall@PrecisionFloor Phosphor Curve ---
  ctx.save();
  ctx.strokeStyle = PAL.rim;
  ctx.beginPath();
  ctx.moveTo(innerX, botY - 7);
  ctx.lineTo(innerX + innerW, botY - 7);
  ctx.stroke();

  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(compact ? "PRECISION–RECALL & R@FLOOR (0.90 / 0.95)" : "PRECISION–RECALL PHOSPHOR CURVE & RECALL@PRECISION FLOOR (0.90 / 0.95)", innerX, botY);
  ctx.restore();

  const prX = innerX + (compact ? 24 : 34);
  const prY = botY + 18;
  const prW = innerW - (compact ? 32 : 44);
  const prH = Math.max(48, botH - 34);
  drawPrecisionGraticule(ctx, prX, prY, prW, prH, 10, 4);

  const y90 = prY + (1 - 0.90) * prH;
  const y95 = prY + (1 - 0.95) * prH;

  ctx.save();
  // Shaded precision-floor operating corridor [0.90..1.00]
  const corrGrad = ctx.createLinearGradient(0, prY, 0, y90);
  corrGrad.addColorStop(0, "rgba(255, 113, 61,0.16)");
  corrGrad.addColorStop(1, "rgba(255,190,85,0.04)");
  ctx.fillStyle = corrGrad;
  ctx.fillRect(prX, prY, prW, Math.max(0, y90 - prY));

  ctx.strokeStyle = PAL.gold;
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = precFloor < 0.925 ? 1.6 : 1.0;
  ctx.beginPath(); ctx.moveTo(prX, y90); ctx.lineTo(prX + prW, y90); ctx.stroke();

  ctx.strokeStyle = PAL.accent;
  ctx.lineWidth = precFloor >= 0.925 ? 1.6 : 1.0;
  ctx.beginPath(); ctx.moveTo(prX, y95); ctx.lineTo(prX + prW, y95); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const prPts = [];
  for (let i = 0; i < 32; i++) {
    const rec = clamp(pr[i * 2], 0, 1);
    const prec = clamp(pr[i * 2 + 1], 0, 1);
    prPts.push([prX + rec * prW, prY + (1 - prec) * prH]);
  }
  drawPhosphorTrace(ctx, prPts, {
    color: PAL.cyan,
    coreColor: "#ffffff",
    width: 2.3,
    bloom: 15,
    fillBottomY: prY + prH,
  });

  // Illuminated operating points for R@90 and R@95
  const r90x = prX + clamp(rec90, 0, 1) * prW;
  const r95x = prX + clamp(rec95, 0, 1) * prW;

  ctx.save();
  for (const [mx, my, col, lbl] of [
    [r90x, y90, PAL.gold, `R@90 ${(rec90 * 100).toFixed(1)}%`],
    [r95x, y95, PAL.accent, `R@95 ${(rec95 * 100).toFixed(1)}%`],
  ]) {
    ctx.strokeStyle = hexAlpha(col, 0.45);
    ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx, prY + prH); ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(mx, my, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = col;
    ctx.shadowBlur = 0;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.font = '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = col;
    ctx.textAlign = mx > prX + prW - 90 ? "right" : "left";
    ctx.fillText(lbl, mx > prX + prW - 90 ? mx - 9 : mx + 9, my + (col === PAL.accent ? -7 : 12));

    snapCandidates.push({ x: mx, y: my, label: lbl });
  }

  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.fillText("1.0", prX - 6, prY + 4);
  ctx.fillText("0.5", prX - 6, prY + prH * 0.5 + 3);
  ctx.fillText("0.0", prX - 6, prY + prH);
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.gold; ctx.fillText("P=0.90", prX + 6, y90 + 11);
  ctx.fillStyle = PAL.accent; ctx.fillText("P=0.95", prX + 6, Math.max(prY + 9, y95 - 4));
  ctx.textAlign = "center";
  ctx.fillStyle = PAL.muted;
  ctx.fillText("RECALL 0.0 → 1.0", prX + prW * 0.5, prY + prH + 12);
  ctx.restore();

  scopeReadoutFn = (px, py) => {
    if (px >= prX && px <= prX + prW && py >= prY && py <= prY + prH) {
      const rec = clamp((px - prX) / prW, 0, 1);
      const prec = clamp(1 - (py - prY) / prH, 0, 1);
      return `RECALL ${(rec * 100).toFixed(1)}% · PREC ${(prec * 100).toFixed(1)}%`;
    }
    if (px >= gx && px <= gx + matSide && py >= gy && py <= gy + matSide) {
      const c = clamp(Math.floor(((px - gx) / matSide) * 16), 0, 15);
      const r = clamp(Math.floor(((py - gy) / matSide) * 16), 0, 15);
      return `ΔW[${r},${c}] = ${delta[r * 16 + c].toFixed(4)}`;
    }
    return "";
  };

  return { rank, calT, precFloor, eceCal };
}

function renderStage3Deck(dk, st, dt) {
  const rankIdx = st.rank <= 4 ? 0 : st.rank <= 8 ? 1 : 2;
  const knobSpecs = [
    {
      id: "calib_temp", label: "CALIB TEMP T", shortLabel: "CAL T",
      min: 0.50, max: 3.50, step: 0.05, def: 1.85, value: st.calT, color: PAL.gold,
      format: (v) => `T=${v.toFixed(2)}`,
      apply: (v) => wasm.set_calib_temp(v),
    },
    {
      id: "lora_rank_knob", label: "LORA RANK", shortLabel: "RANK",
      min: 0, max: 2, step: 1, def: 1, value: rankIdx, discrete: true, color: PAL.cyan,
      format: (v) => `r=${[4, 8, 16][Math.round(v)] || 8}`,
      apply: (v) => wasm.set_lora_rank([4, 8, 16][Math.round(v)] || 8),
    },
  ];
  const switchSpecs = [
    { id: "l-r4", label: "RANK r=4", active: st.rank === 4, color: PAL.cyan, onClick: () => wasm.set_lora_rank(4) },
    { id: "l-r8", label: "RANK r=8", active: st.rank === 8, color: PAL.gold, onClick: () => wasm.set_lora_rank(8) },
    { id: "l-r16", label: "RANK r=16", active: st.rank === 16, color: PAL.accent, onClick: () => wasm.set_lora_rank(16) },
    {
      id: "l-cal",
      label: Math.abs(st.calT - 1.0) < 0.06 ? "OPT T=1.85" : "RAW T=1.00",
      active: Math.abs(st.calT - 1.85) < 0.08,
      color: PAL.emerald,
      onClick: () => wasm.set_calib_temp(Math.abs(st.calT - 1.0) < 0.06 ? 1.85 : 1.0),
    },
  ];
  layoutAndDrawDeck(dk, 3, "LoRA & ECE CAL", "ΔW SPECTRUM · TEMP SCALE", PAL.gold, knobSpecs, switchSpecs, dt);
}

// ---- Master Frame Renderer ----
function render(dt = 0.016) {
  if (!ctx || !wasm) return;
  computeLayout();
  const mode = gU32()[G.MODE];
  currentMode = mode;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paintAnodizedSurface(ctx, W, H, PAL, lightPos.x, lightPos.y);

  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.012)";
  for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 1);
  ctx.restore();

  const sc = layout.scope;
  const dk = layout.deck;
  drawGlassWell(ctx, sc.x, sc.y, sc.w, sc.h, 14, PAL, STAGE_GLOWS[mode]);
  drawCornerReticles(sc, STAGE_GLOWS[mode]);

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

  let stageState = null;
  if (mode === 0) stageState = renderStage0Scope(sc);
  else if (mode === 1) stageState = renderStage1Scope(sc);
  else if (mode === 2) stageState = renderStage2Scope(sc);
  else stageState = renderStage3Scope(sc);

  const inScope = ptr.inside && !ptr.dragKnob &&
    ptr.x >= sc.x && ptr.x <= sc.x + sc.w && ptr.y >= sc.y && ptr.y <= sc.y + sc.h;
  crosshair.visible = inScope;
  if (inScope) {
    crosshair.update(ptr.x, ptr.y, snapCandidates, 28, dt);
    if (!crosshair.snapped && scopeReadoutFn) {
      crosshair.label = scopeReadoutFn(ptr.x, ptr.y);
    }
    const chColor = mode === 0 ? PAL.cyan : mode === 1 ? PAL.accent : mode === 2 ? PAL.emerald : PAL.gold;
    crosshair.draw(ctx, sc, chColor);
  }
  ctx.restore();

  if (transition.active) {
    const gx = sc.x + sc.w * wipe;
    const glow = transition.edgeGlow;
    ctx.save();
    const grad = ctx.createLinearGradient(gx - 38, 0, gx + 10, 0);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.8, hexAlpha(PAL.cyan, 0.35 * glow));
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(gx - 38, sc.y + 2, 48, sc.h - 4);
    ctx.restore();
  }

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
  render(0.016);
}

function updateCursorClass() {
  if (!stage) return;
  stage.classList.toggle("is-knob-drag", Boolean(ptr.dragKnob));
  stage.classList.toggle("is-knob-hover", !ptr.dragKnob && Boolean(ptr.hoverKnob));
  stage.classList.toggle("is-btn-hover", !ptr.dragKnob && !ptr.hoverKnob && Boolean(ptr.hoverSwitch));
  const sc = layout.scope;
  const inScope = ptr.inside && !ptr.dragKnob && !ptr.hoverKnob && !ptr.hoverSwitch &&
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
      const delta = dy * sensitivity * (k.max - k.min);
      applyKnobValue(k, ptr.dragStartVal + delta);
      updateCursorClass();
      return;
    }

    ptr.hoverKnob = hitTestKnob(x, y);
    ptr.hoverSwitch = ptr.hoverKnob ? null : hitTestSwitch(x, y);
    updateCursorClass();
  });

  const endDrag = () => {
    if (ptr.dragKnob) {
      ptr.dragKnob = null;
      updateCursorClass();
    }
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);
  stage.addEventListener("pointerleave", () => {
    if (!ptr.dragKnob) {
      ptr.inside = false;
      ptr.hoverKnob = null;
      ptr.hoverSwitch = null;
      crosshair.visible = false;
      updateCursorClass();
    }
  });

  stage.addEventListener("wheel", (e) => {
    const rect = stage.getBoundingClientRect();
    const k = hitTestKnob(e.clientX - rect.left, e.clientY - rect.top);
    if (!k) return;
    e.preventDefault();
    const dir = e.deltaY < 0 ? 1 : -1;
    const inc = k.discrete ? 1 : (k.step || (k.max - k.min) / 40) * (e.shiftKey ? 0.25 : 1);
    applyKnobValue(k, k.value + dir * inc);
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

// ---- Register Global Bridge Synchronously Before Async WASM Fetch ----
const wrapExport = (fn) => (...args) => {
  if (!wasm) return 0;
  const r = fn(...args);
  syncDom(false);
  render(0.016);
  return r;
};

const api = {
  snapshot,
  getState: snapshot,
  call: callMcp,
  callMcp,
  callTool,
  setMode,
  set_mode: setMode,
  set_quant_scheme: wrapExport((s) => wasm.set_quant_scheme(Number(s))),
  set_attn_temp: wrapExport((t) => wasm.set_attn_temp(Number(t))),
  set_attn_topp: wrapExport((p) => wasm.set_attn_topp(Number(p))),
  set_kv_window: wrapExport((w) => wasm.set_kv_window(Number(w))),
  set_vad_thresh: wrapExport((db) => wasm.set_vad_thresh(Number(db))),
  set_lora_rank: wrapExport((r) => wasm.set_lora_rank(Number(r))),
  set_calib_temp: wrapExport((t) => wasm.set_calib_temp(Number(t))),
  set_run: wrapExport((r) => wasm.set_run(Number(r))),
  set_param: wrapExport((pid, val) => wasm.set_param(Number(pid), Number(val))),
  setParam: wrapExport((pid, val) => wasm.set_param(Number(pid), Number(val))),
  step: wrapExport((dt) => wasm.step_studio(Number(dt) || 0.02)),
  step_once: wrapExport((dt) => wasm.step_once(Number(dt) || 0.04)),
  mcp_exec: wrapExport((op, arg, val) => wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0))),
  dispatch,
  setReducedMotion,
  get exports() { return wasm; },
};
if (typeof window !== "undefined") window.__bloodmagic = api;

async function boot() {
  const qs = new URLSearchParams(window.location.search);
  const urlMode = qs.get("mode");
  if (urlMode !== null && /^[0-3]$/.test(urlMode)) {
    currentMode = Number(urlMode);
  }
  const wantsReduced = qs.has("reduced")
    ? qs.get("reduced") === "1"
    : (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  setReducedMotion(wantsReduced);

  resize();
  bindEvents();
  syncDom(true);

  try {
    const resp = await fetch("edge_ml.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching edge_ml.wasm`);
    const buf = await resp.arrayBuffer();
    wasmBytes = buf.byteLength;
    const mod = new WebAssembly.Module(buf);
    importCount = WebAssembly.Module.imports(mod).length;
    if (importCount !== 0) throw new Error(`Expected 0 WASM imports, got ${importCount}`);
    exportCount = WebAssembly.Module.exports(mod).length;
    const inst = new WebAssembly.Instance(mod, {});
    wasm = inst.exports;
    memory = wasm.memory;

    wasm.init_studio(8100);
    basePtr = wasm.get_base_ptr();
    snapPtr = wasm.get_snap_ptr();
    quantPtr = wasm.get_quant_ptr();
    attnPtr = wasm.get_attn_ptr();
    melPtr = wasm.get_mel_ptr();
    loraPtr = wasm.get_lora_ptr();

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
