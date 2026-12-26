// SPDX-License-Identifier: MIT
// SIGINT / SDR Baseband & RF Channel Bench — Zero-Import Blood WASM #70
// Pure 2D/2.5D tactile RF instrument built lib-first on ../shared/{tactile_2d, motion_fx, lumen_hud, tactile_audio}.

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
const PAL = SURFACE_PALETTES.phosphorSlate;

const MODES = ["sdr_iq", "rf_demod", "adsb_ais", "rf_channel"];
const STAGE_GLOWS = [
  "rgba(155, 216, 178,0.44)",
  "rgba(156, 203, 219,0.46)",
  "rgba(255,190,85,0.46)",
  "rgba(96,214,255,0.44)",
];
const SCHEMES = ["BPSK", "QPSK", "16-QAM", "CPFSK"];
const CORRIDORS = ["PACIFIC", "ATLANTIC", "THAMES", "TOKYO"];
const ERR_MODES = ["CLEAN", "1-BIT", "2-BIT"];

const OFF = {
  IQ_RE: 1024, IQ_IM: 1280, IQ_PSD: 1536, IQ_WF: 2048,
  DM_RX_I: 4608, DM_RX_Q: 5120, DM_LK_I: 5632, DM_LK_Q: 6144, DM_ERR: 6656, DM_PH: 7168,
  AA_EVEN: 8192, AA_ODD: 8208, AA_CORR: 8224, AA_FIX: 8240, AA_AVR: 8256, AA_AIS1: 8320, AA_AIS2: 8416,
  CH_FRES: 9216, CH_ENV: 9472, CH_FSPL: 9728, CH_2RAY: 9984,
  IQ_SNAP: 12288, DM_SNAP: 13312, AA_SNAP: 14336, CH_SNAP: 15360,
};

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5, MCP_CMDS: 6, MCP_CODE: 7,
  IQ_NCO_HZ: 16, IQ_CORR: 17, IQ_AGC_TGT: 18, IQ_DC_BLK: 19, IQ_GAIN_IMB: 20, IQ_PH_IMB: 21,
  IQ_IRR_DB: 22, IQ_PEAK_HZ: 23, IQ_PEAK_DB: 24, IQ_FLOOR_DB: 25, IQ_SNR_DB: 26,
  IQ_AGC_GAIN: 27, IQ_RMS_OUT: 28, IQ_WF_HEAD: 29, IQ_PHASE: 30, IQ_SNAP_LEN: 31,
  DM_SCHEME: 40, DM_CFO: 41, DM_PH_DEG: 42, DM_SNR_DB: 43, DM_COSTAS: 44, DM_BW: 45,
  DM_EVM_PCT: 46, DM_EVM_DB: 47, DM_BER: 48, DM_BIT_ERRS: 49, DM_TOT_BITS: 50,
  DM_LOCKED: 51, DM_RES_PH: 52, DM_EST_CFO: 53, DM_SNAP_LEN: 54,
  AA_SCENARIO: 64, AA_ERR_MODE: 65, AA_ERR_BIT: 66, AA_REDACT: 67, AA_ODD_NEW: 68,
  AA_SYN_RAW: 69, AA_REPAIRED: 70, AA_REP_BIT: 71, AA_CRC_OK: 72, AA_ICAO: 73,
  AA_ALT_FT: 74, AA_LAT: 75, AA_LON: 76, AA_CPR_OK: 77, AA_AIS_MMSI: 78, AA_AIS_IMO: 79,
  AA_AIS_LEN: 80, AA_AIS_BEAM: 81, AA_AIS_DRFT: 82, AA_AIS_OK: 83,
  AA_AIS1_LEN: 84, AA_AIS2_LEN: 85, AA_SNAP_LEN: 86,
  CH_FREQ_MHZ: 96, CH_DIST_KM: 97, CH_RAIN: 98, CH_K_FACT: 99, CH_OBS_M: 100, CH_BW_MHZ: 101,
  CH_FSPL_DB: 102, CH_2RAY_DB: 103, CH_RAIN_DB: 104, CH_FRES_R1: 105, CH_FRES_60: 106,
  CH_CLR_OK: 107, CH_RX_DBM: 108, CH_SNR_DB: 109, CH_MARGIN: 110, CH_CAP_MBPS: 111,
  CH_ENV_MEAN: 112, CH_ENV_VAR: 113, CH_CLOSED: 114, CH_SNAP_LEN: 115,
};

const PARAM_IDS = {
  iq_nco_hz: 0, iq_corr: 1, iq_agc_tgt: 2, iq_dc_blk: 3, iq_gain_imb: 4, iq_ph_imb: 5,
  dm_scheme: 10, dm_cfo: 11, dm_ph_deg: 12, dm_snr_db: 13, dm_costas: 14, dm_bw: 15,
  aa_scenario: 20, aa_err_mode: 21, aa_err_bit: 22, aa_redact: 23,
  ch_freq_mhz: 30, ch_dist_km: 31, ch_rain: 32, ch_k_fact: 33, ch_obs_m: 34, ch_bw_mhz: 35,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Wave DB SIGINT/SDR studio snapshot across all 4 RF domains.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Switch active mode (sdr_iq|rf_demod|adsb_ais|rf_channel or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
  { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
  { name: "iq_action", description: "I/Q action (1=toggle_iq_corr, 2=toggle_dc_blk, 3=step_wf, 4=toggle_imb, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "demod_action", description: "Demod action (1=set_scheme, 2=toggle_costas, 3=cfo_stress, 4=clean, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "adsb_action", description: "ADS-B/AIS action (1=set_err_mode, 2=toggle_redact, 3=cycle_corridor, 4=toggle_recency, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "channel_action", description: "RF Channel action (1=band_preset, 2=toggle_storm, 3=toggle_fading, 4=toggle_obstruction, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "step", description: "Advance RF clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
  { name: "reset", description: "Reset bench to seed defaults.", inputSchema: { type: "object", properties: {} } },
];

const MONO_XS = '500 9.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';
const MONO_SM = '500 10.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';
const MONO_MD = '600 11.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';
const MONO_LG = '600 14px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';

let wasm = null;
let memory = null;
let basePtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let W = 1280;
let H = 800;
let dpr = 1;
let lastTs = 0;
let reducedMotion = false;
let currentMode = 0;
let radarAngle = 0.72;

// Peak-hold envelope for Mode 0 FFT spectrum (64 bins)
const peakHold = new Float32Array(64).fill(-110);
const smoothPsd = new Float32Array(64).fill(-90);
let peakHoldSeed = -1;

// Offscreen canvas for crisp GPU-scaled thermal waterfall (64x32)
const wfCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
if (wfCanvas) { wfCanvas.width = 64; wfCanvas.height = 32; }
const wfCtx = wfCanvas ? wfCanvas.getContext("2d") : null;
const wfImg = wfCtx ? wfCtx.createImageData(64, 32) : null;

// Precomputed 256-entry Rohde & Schwarz / Tektronix phosphor-thermal LUT (RGBA)
const WF_LUT = new Uint8Array(256 * 4);
for (let i = 0; i < 256; i++) {
  const t = i / 255;
  let r, g, b;
  if (t < 0.22) {
    const k = t / 0.22;
    r = 4 + 6 * k; g = 10 + 20 * k; b = 16 + 44 * k;
  } else if (t < 0.48) {
    const k = (t - 0.22) / 0.26;
    r = 10 + 18 * k; g = 30 + 125 * k; b = 60 + 92 * k;
  } else if (t < 0.72) {
    const k = (t - 0.48) / 0.24;
    r = 28 + 148 * k; g = 155 + 78 * k; b = 152 - 58 * k;
  } else if (t < 0.90) {
    const k = (t - 0.72) / 0.18;
    r = 176 + 79 * k; g = 233 - 45 * k; b = 94 - 44 * k;
  } else {
    const k = (t - 0.90) / 0.10;
    r = 255; g = 188 + 64 * k; b = 50 + 190 * k;
  }
  WF_LUT[i * 4] = Math.round(r);
  WF_LUT[i * 4 + 1] = Math.round(g);
  WF_LUT[i * 4 + 2] = Math.round(b);
  WF_LUT[i * 4 + 3] = 255;
}

const audio = new TactileAudioEngine();
const sheen = typeof window !== "undefined" ? bindCursorSheen() : { step: () => ({ x: 0.5, y: 0.3 }) };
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

let layout = { scope: { x: 20, y: 74, w: 1240, h: 520 }, deck: { x: 20, y: 608, w: 1240, h: 128 } };
let hitKnobs = [];
let hitSwitches = [];
let snapCandidates = [];
let scopeReadoutFn = null;

const ptr = {
  x: -999, y: -999, inside: false,
  hoverKnob: null, hoverSwitch: null,
  dragKnob: null, dragStartY: 0, dragStartVal: 0, lastClickId: null, lastClickMs: 0,
  lastTickStep: -999,
};

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
function hex24(v) { return (v & 0xffffff).toString(16).toUpperCase().padStart(6, "0"); }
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
function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
function gF32At(off, n) { return new Float32Array(memory.buffer, basePtr + off, n); }
function gU8At(off, n) { return new Uint8Array(memory.buffer, basePtr + off, n); }
function utf8(off, len) {
  if (!len) return "";
  return new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, basePtr + off, len));
}
function safeJson(off, len) {
  const raw = utf8(off, len);
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}
function setText(id, t) { const el = $(id); if (el) el.textContent = t; }

// ---- Complementary error function approximation for analytic BER vs Eb/N0 ----
function erfcApprox(x) {
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.5 * ax);
  const ans = t * Math.exp(
    -ax * ax - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
    t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 +
    t * (-0.82215223 + t * 0.17087277))))))))
  );
  return x >= 0 ? ans : 2 - ans;
}

// ---- WASM State Snapshot ----
function snapshot() {
  if (!wasm || !memory) {
    return {
      ready: false,
      studio: "web_sigint_sdr",
      milestone: 70,
      mode: currentMode,
      modeName: MODES[currentMode] || "sdr_iq",
      frame: 0,
      running: false,
      hash: "0x00000000",
      reducedMotion,
    };
  }
  const u = gU32();
  const f = gF32();
  const mode = wasm.get_mode();
  return {
    ready: true,
    studio: "web_sigint_sdr",
    studio_id: 70,
    milestone: 70,
    mode,
    modeName: MODES[mode] || "sdr_iq",
    frame: u[G.FRAME],
    running: u[G.RUN] !== 0,
    time: +f[G.TIME].toFixed(3),
    hash: hex32(wasm.get_hash()),
    reducedMotion,
    imports: importCount,
    exports: exportCount,
    wasmBytes,
    wasm_bytes: wasmBytes,
    sdr_iq: safeJson(OFF.IQ_SNAP, u[G.IQ_SNAP_LEN]),
    rf_demod: safeJson(OFF.DM_SNAP, u[G.DM_SNAP_LEN]),
    adsb_ais: safeJson(OFF.AA_SNAP, u[G.AA_SNAP_LEN]),
    rf_channel: safeJson(OFF.CH_SNAP, u[G.CH_SNAP_LEN]),
  };
}

// ---- Studio Controls & MCP Bridge ----
function syncTabButtons(mode) {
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

function setReducedMotion(on) {
  reducedMotion = Boolean(on);
  if (typeof document !== "undefined") document.documentElement.dataset.reducedMotion = String(reducedMotion);
  if (reducedMotion && wasm) wasm.set_run(0);
  syncDom(true);
  return reducedMotion;
}

function resolveParamId(k) {
  if (typeof k === "number" && Number.isFinite(k)) return Math.round(k);
  const key = String(k || "").toLowerCase();
  return Object.prototype.hasOwnProperty.call(PARAM_IDS, key) ? PARAM_IDS[key] : -1;
}

function setParam(id, value) {
  if (!wasm) return false;
  const pid = resolveParamId(id);
  if (pid < 0) return false;
  const ok = wasm.set_param(pid, Number(value)) !== 0;
  if (pid === 0 || pid === 1 || pid === 4 || pid === 5) peakHold.fill(-110);
  syncDom();
  render(0.016);
  return ok;
}

function setMode(m) {
  const idx = typeof m === "number"
    ? clamp(Math.round(m), 0, 3)
    : Math.max(0, MODES.indexOf(String(m || "").toLowerCase()));
  const prev = currentMode;
  currentMode = idx;
  syncTabButtons(idx);
  if (!wasm) return idx;
  const out = wasm.set_mode(idx);
  currentMode = out;
  if (out !== prev) {
    transition.trigger(reducedMotion);
    audio.modeSwell(out);
  }
  syncDom(true);
  render(0.016);
  return out;
}

function step(dt) {
  if (!wasm) return 0;
  const h = wasm.step_studio(Number(dt) || 0.02);
  syncDom();
  render(0.016);
  return h;
}

function runAction(domain, act, arg) {
  if (!wasm) return null;
  if (domain === "sdr_iq") { wasm.iq_action(act, arg || 0); if (act === 1 || act === 4 || act === 5) peakHold.fill(-110); }
  else if (domain === "rf_demod") wasm.demod_action(act, arg || 0);
  else if (domain === "adsb_ais") wasm.adsb_action(act, arg || 0);
  else if (domain === "rf_channel") wasm.channel_action(act, arg || 0);
  syncDom();
  render(0.016);
  return snapshot();
}

function dispatch(action, payload) {
  if (!wasm) return null;
  const u = gU32();
  if (action === "mode") { setMode(Number(payload) || 0); return snapshot(); }
  if (action === "toggle_run") wasm.set_run(u[G.RUN] !== 0 ? 0 : 1);
  else if (action === "run") wasm.set_run(payload ? 1 : 0);
  else if (action === "step") wasm.step_studio(Number(payload) || 0.02);
  else if (action === "reset") {
    const keepMode = wasm.get_mode();
    wasm.init_studio(7000);
    wasm.set_mode(keepMode);
    peakHold.fill(-110);
    if (reducedMotion) wasm.set_run(0);
    audio.chime(0.85, 0);
  }
  syncDom();
  render(0.016);
  return snapshot();
}

function callTool(name, args) {
  return callMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args || {} } });
}

function callMcp(reqInput) {
  if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "WASM not loaded" } };
  let req;
  try { req = typeof reqInput === "string" ? JSON.parse(reqInput) : reqInput; }
  catch { return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }; }
  const id = req.id === undefined ? null : req.id;
  const method = req.method || "";
  let result;
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    result = { protocolVersion: "2024-11-05", serverInfo: { name: "web_sigint_sdr", version: "2.0.0" }, capabilities: { tools: {} } };
  } else if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    result = { tools: TOOLS };
  } else if (method === "tools/call") {
    const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
    if (name === "get_state") { wasm.mcp_exec(6, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
    else if (name === "set_mode") {
      const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase());
      wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0);
      currentMode = wasm.get_mode();
      transition.trigger(reducedMotion);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    }
    else if (name === "set_param") {
      const pid = resolveParamId(a.id);
      const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value));
      result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] };
    }
    else if (name === "iq_action") { wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(snapshot().sdr_iq) }] }; }
    else if (name === "demod_action") { wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(snapshot().rf_demod) }] }; }
    else if (name === "adsb_action") { wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(snapshot().adsb_ais) }] }; }
    else if (name === "channel_action") { wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(snapshot().rf_channel) }] }; }
    else if (name === "step") { wasm.mcp_exec(4, 0, Number(a.dt || 0.02)); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
    else if (name === "reset") { wasm.mcp_exec(5, 0, 0); peakHold.fill(-110); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
    else { wasm.mcp_exec(99, 0, 0); return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } }; }
  } else {
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}` } };
  }
  syncDom();
  render(0.016);
  return { jsonrpc: "2.0", id, result };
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
  wasm.init_studio(7000);
  basePtr = wasm.get_base_ptr();
  api.exports = wasm;
  return snapshot();
}

// ---- HUD & Kinetic Counter Synchronization ----
function syncDom(instantCounters = false) {
  if (typeof document === "undefined") return;
  if (!wasm) {
    syncTabButtons(currentMode);
    return;
  }
  const u = gU32();
  const f = gF32();
  const mode = wasm.get_mode();
  currentMode = mode;
  const running = u[G.RUN] !== 0;

  const runBtn = $("btn-run");
  if (runBtn) {
    runBtn.textContent = running ? "Pause" : "Play";
    runBtn.classList.toggle("is-on", running);
  }
  const soundBtn = $("btn-sound");
  if (soundBtn) soundBtn.classList.toggle("is-on", audio.enabled);

  syncTabButtons(mode);

  const instant = instantCounters || lastCounterMode !== mode || reducedMotion;
  lastCounterMode = mode;

  if (mode === 0) {
    setText("m0-k", "PEAK FREQ");
    setText("m1-k", "IRR");
    setText("m2-k", "EST SNR");
    setText("m3-k", "AGC GAIN");
    counters[0].format = (v) => `${(v / 1000).toFixed(2)} kHz`;
    counters[1].format = (v) => `${v.toFixed(1)} dB`;
    counters[2].format = (v) => `${v.toFixed(1)} dB`;
    counters[3].format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} dB`;
    counters[0].set(f[G.IQ_PEAK_HZ], instant);
    counters[1].set(f[G.IQ_IRR_DB], instant);
    counters[2].set(f[G.IQ_SNR_DB], instant);
    counters[3].set(f[G.IQ_AGC_GAIN], instant);
  } else if (mode === 1) {
    setText("m0-k", "EVM RMS");
    setText("m1-k", "AWGN SNR");
    setText("m2-k", "EST CFO");
    setText("m3-k", "BER");
    counters[0].format = (v) => `${v.toFixed(2)}%`;
    counters[1].format = (v) => `${v.toFixed(1)} dB`;
    counters[2].format = (v) => `${v >= 0 ? "+" : ""}${(v * 1000).toFixed(1)} mrad`;
    counters[3].format = (v) => `${v.toFixed(2)}%`;
    counters[0].set(f[G.DM_EVM_PCT], instant);
    counters[1].set(f[G.DM_SNR_DB], instant);
    counters[2].set(f[G.DM_EST_CFO], instant);
    counters[3].set(f[G.DM_BER] * 100, instant);
  } else if (mode === 2) {
    setText("m0-k", "BARO ALT");
    setText("m1-k", "SYNDROME");
    setText("m2-k", "AIS LEN");
    setText("m3-k", "CRC-24");
    counters[0].format = (v) => `${Math.round(v)} ft`;
    counters[1].format = (v) => `0x${hex24(Math.round(v))}`;
    counters[2].format = (v) => `${Math.round(v)}m × ${u[G.AA_AIS_BEAM]}m`;
    counters[3].format = () => (u[G.AA_CRC_OK] ? (u[G.AA_REPAIRED] ? `FIXED b${u[G.AA_REP_BIT]}` : "PASS") : "FAULT");
    counters[0].set(u[G.AA_ALT_FT], instant);
    counters[1].set(u[G.AA_SYN_RAW], true);
    counters[2].set(u[G.AA_AIS_LEN], instant);
    counters[3].set(u[G.AA_CRC_OK], true);
  } else {
    setText("m0-k", "LINK MARGIN");
    setText("m1-k", "SHANNON");
    setText("m2-k", "FSPL");
    setText("m3-k", "RAIN LOSS");
    counters[0].format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} dB`;
    counters[1].format = (v) => `${v.toFixed(1)} Mbps`;
    counters[2].format = (v) => `${v.toFixed(1)} dB`;
    counters[3].format = (v) => `${v.toFixed(2)} dB`;
    counters[0].set(f[G.CH_MARGIN], instant);
    counters[1].set(f[G.CH_CAP_MBPS], instant);
    counters[2].set(f[G.CH_FSPL_DB], instant);
    counters[3].set(f[G.CH_RAIN_DB], instant);
  }

  setText("m4-v", `${importCount} IMP · ${(wasmBytes / 1024).toFixed(0)}KB`);
}

// ---- Dynamic Responsive Instrument Layout (~75% Scope, ~21% Tactile Deck) ----
function computeLayout() {
  const topEl = $("hud-top");
  const botEl = $("hud-bottom");
  const topRect = topEl ? topEl.getBoundingClientRect() : { bottom: 60 };
  const botRect = botEl ? botEl.getBoundingClientRect() : { top: H - 52 };
  const padX = W < 560 ? 10 : 20;
  const topY = Math.max(56, Math.ceil(topRect.bottom) + (W < 560 ? 6 : 10));
  const botY = Math.min(H - 44, Math.floor(botRect.top) - (W < 560 ? 6 : 10));
  const availH = Math.max(260, botY - topY);
  const gap = W < 560 ? 8 : 11;
  const deckH = clamp(Math.round(availH * (W < 560 ? 0.25 : 0.205)), W < 560 ? 94 : 118, 146);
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

// ---- Hardware Drawing Primitives ----
function drawHardwarePill(sw) {
  const { x, y, w, h, label, active, color, hovered } = sw;
  ctx.save();
  roundRect(x, y, w, h, 7);
  if (active) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, hexAlpha(color, 0.28));
    g.addColorStop(1, hexAlpha(color, 0.11));
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = hovered ? "rgba(180,235,255,0.085)" : "rgba(255,255,255,0.032)";
  }
  ctx.fill();
  ctx.strokeStyle = active ? hexAlpha(color, 0.75) : hovered ? "rgba(180,235,255,0.28)" : "rgba(110,220,255,0.12)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const ledX = x + (W < 560 ? 8 : 10);
  const ledY = y + h * 0.5;
  ctx.beginPath();
  ctx.arc(ledX, ledY, 2.5, 0, Math.PI * 2);
  if (active) {
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 0;
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    ctx.fillStyle = "rgba(140,180,200,0.22)";
    ctx.fill();
  }

  ctx.font = W < 560 ? '600 8px ui-monospace, "SF Mono", Menlo, monospace' : '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = active ? "#ffffff" : hovered ? PAL.ink : PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, ledX + 7, ledY + 0.5);
  ctx.restore();
}

function drawScopeHeader(sc, badgeText, shortTitle, badgeColor, subText, rightBadge, rightColor) {
  ctx.save();
  const title = W < 700 ? (shortTitle || badgeText) : badgeText;
  ctx.fillStyle = badgeColor;
  ctx.shadowColor = badgeColor;
  ctx.shadowBlur = 0;
  ctx.fillRect(sc.x + 14, sc.y + 12, 3, 14);
  ctx.shadowBlur = 0;

  ctx.font = W < 560 ? '600 10px ui-monospace, "SF Mono", Menlo, monospace' : MONO_MD;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, sc.x + 24, sc.y + 19);

  if (W >= 880 && subText) {
    const bw = ctx.measureText(title).width;
    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(subText, sc.x + 36 + bw, sc.y + 19);
  }

  if (rightBadge) {
    ctx.font = W < 560 ? '600 8px ui-monospace, "SF Mono", Menlo, monospace' : '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
    const tw = ctx.measureText(rightBadge).width + (W < 560 ? 12 : 18);
    const rx = sc.x + sc.w - tw - 12;
    const ry = sc.y + 9;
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
  ctx.lineWidth = 1.1;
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

function drawSubWell(x, y, w, h, title, rightText, accent = PAL.cyan) {
  ctx.save();
  roundRect(x, y, w, h, 9);
  ctx.fillStyle = "rgba(4, 9, 13, 0.88)";
  ctx.fill();
  ctx.strokeStyle = "rgba(110, 220, 255, 0.12)";
  ctx.lineWidth = 1;
  ctx.stroke();

  if (title) {
    ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(title, x + 10, y + 7);
  }
  if (rightText) {
    ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = accent;
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText(rightText, x + w - 10, y + 7);
  }
  ctx.restore();
}

function drawDeckChassis(dk, modeIdx, tag, subTag, accent) {
  drawGlassWell(ctx, dk.x, dk.y, dk.w, dk.h, 14, PAL, hexAlpha(accent, 0.42));
  ctx.save();
  const sheenGrad = ctx.createLinearGradient(dk.x, dk.y, dk.x + dk.w, dk.y + dk.h);
  sheenGrad.addColorStop(0, "rgba(110,220,255,0.03)");
  sheenGrad.addColorStop(clamp(lightPos.x, 0.1, 0.9), "rgba(160,235,255,0.065)");
  sheenGrad.addColorStop(1, "rgba(0,0,0,0.22)");
  roundRect(dk.x + 1, dk.y + 1, dk.w - 2, dk.h - 2, 13);
  ctx.fillStyle = sheenGrad;
  ctx.fill();

  for (const [sx, sy] of [[dk.x + 11, dk.y + 11], [dk.x + dk.w - 11, dk.y + 11], [dk.x + 11, dk.y + dk.h - 11], [dk.x + dk.w - 11, dk.y + dk.h - 11]]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(160,220,245,0.14)";
    ctx.fill();
  }

  if (W >= 860) {
    ctx.fillStyle = accent;
    ctx.fillRect(dk.x + 22, dk.y + 20, 3, dk.h - 40);
    ctx.font = '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`RF-0${modeIdx + 1} BENCH`, dk.x + 33, dk.y + 22);
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "SF Pro Display", Inter, sans-serif';
    ctx.fillStyle = PAL.ink;
    ctx.fillText(tag, dk.x + 33, dk.y + 38);
    ctx.font = '500 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = "rgba(124,153,171,0.82)";
    ctx.fillText(subTag, dk.x + 33, dk.y + 60);
    ctx.fillText("SHIFT = FINE · DBL = RST", dk.x + 33, dk.y + 76);

    ctx.strokeStyle = PAL.hairline;
    ctx.beginPath();
    ctx.moveTo(dk.x + 158, dk.y + 16);
    ctx.lineTo(dk.x + 158, dk.y + dk.h - 16);
    ctx.stroke();
  }
  ctx.restore();
}

function drawVfoFlywheelRing(kx, ky, radius, norm, active, color) {
  ctx.save();
  // Weighted machined outer flange & dimpled finger recess for main VFO tuning encoder
  ctx.beginPath();
  ctx.arc(kx, ky, radius + 12, 0, Math.PI * 2);
  ctx.strokeStyle = active ? hexAlpha(color, 0.38) : "rgba(110,220,255,0.10)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const knurls = 24;
  for (let i = 0; i < knurls; i++) {
    const a = (i / knurls) * Math.PI * 2 + norm * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(kx + Math.cos(a) * (radius - 2), ky + Math.sin(a) * (radius - 2));
    ctx.lineTo(kx + Math.cos(a) * (radius + 1.5), ky + Math.sin(a) * (radius + 1.5));
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // Finger dimple rotates with VFO encoder
  const dimpleA = Math.PI * 0.75 + norm * Math.PI * 1.5;
  const dx = kx + Math.cos(dimpleA) * (radius * 0.56);
  const dy = ky + Math.sin(dimpleA) * (radius * 0.56);
  ctx.beginPath();
  ctx.arc(dx, dy, Math.max(3, radius * 0.16), 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fill();
  ctx.strokeStyle = hexAlpha(color, active ? 0.8 : 0.45);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function layoutAndDrawDeck(dk, modeIdx, tag, subTag, accent, knobSpecs, switchSpecs, dt) {
  drawDeckChassis(dk, modeIdx, tag, subTag, accent);
  hitKnobs = [];
  hitSwitches = [];

  const compact = W < 640;
  const leftStart = W >= 860 ? dk.x + 174 : dk.x + 14;
  const rightEnd = dk.x + dk.w - 14;
  const usableW = Math.max(180, rightEnd - leftStart);

  const visibleKnobs = compact ? knobSpecs.slice(0, 3) : knobSpecs;
  const visibleSwitches = compact ? switchSpecs.slice(0, 4) : switchSpecs;

  const hasSwitches = visibleSwitches.length > 0;
  const swCols = Math.min(2, visibleSwitches.length);
  const swRows = Math.ceil(visibleSwitches.length / Math.max(1, swCols));
  const swZoneW = hasSwitches ? (compact ? Math.min(usableW * 0.43, 152) : Math.min(usableW * 0.34, 300)) : 0;
  const knobZoneW = usableW - swZoneW - (hasSwitches ? 12 : 0);

  const nKnobs = visibleKnobs.length;
  const baseRadius = compact ? clamp(Math.floor(dk.h * 0.16), 13, 17) : clamp(Math.floor(dk.h * 0.20), 19, 23);
  const baseKnobY = dk.y + dk.h * 0.41;

  for (let i = 0; i < nKnobs; i++) {
    const k = visibleKnobs[i];
    const radius = k.large && !compact ? Math.min(28, baseRadius + 5) : baseRadius;
    const knobY = k.large && !compact ? baseKnobY - 4 : baseKnobY;
    const kx = leftStart + ((i + 0.5) / Math.max(1, nKnobs)) * knobZoneW;
    const normTarget = clamp((k.value - k.min) / Math.max(1e-6, k.max - k.min), 0, 1);
    const sp = getKnobSpring(`${modeIdx}:${k.id}`, normTarget);
    sp.retarget(normTarget, reducedMotion);
    const norm = sp.step(dt);

    const isDragging = ptr.dragKnob && ptr.dragKnob.id === k.id;
    const isHovered = ptr.hoverKnob && ptr.hoverKnob.id === k.id;

    // Tick bezel
    ctx.save();
    const startA = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const ticks = k.discrete ? Math.min(13, k.max - k.min + 1) : 11;
    for (let t = 0; t < ticks; t++) {
      const u = ticks > 1 ? t / (ticks - 1) : 0.5;
      const a = startA + u * sweep;
      const r1 = radius + 7.5;
      const r2 = radius + (k.discrete ? 11.5 : 10);
      ctx.strokeStyle = Math.abs(u - norm) < 0.06 ? k.color : "rgba(140,210,240,0.16)";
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

    if (k.bipolar) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(kx, knobY - radius - 5, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = Math.abs(norm - 0.5) < 0.03 ? (k.color || accent) : "rgba(180,235,255,0.35)";
      ctx.fill();
      ctx.restore();
    }

    if (k.large) {
      drawVfoFlywheelRing(kx, knobY, radius, norm, isDragging || isHovered, k.color || accent);
    }

    hitKnobs.push({ ...k, x: kx, y: knobY, r: radius + 13 });
  }

  if (hasSwitches) {
    const sx0 = leftStart + knobZoneW + 12;
    ctx.save();
    ctx.strokeStyle = PAL.hairline;
    ctx.beginPath();
    ctx.moveTo(sx0 - 6, dk.y + 16);
    ctx.lineTo(sx0 - 6, dk.y + dk.h - 16);
    ctx.stroke();
    ctx.restore();

    const gapX = 5;
    const gapY = 5;
    const cellW = (swZoneW - gapX * (swCols - 1)) / swCols;
    const cellH = Math.min(compact ? 22 : 28, (dk.h - 24 - gapY * (swRows - 1)) / Math.max(1, swRows));
    const totalH = swRows * cellH + (swRows - 1) * gapY;
    const sy0 = dk.y + (dk.h - totalH) * 0.5;

    visibleSwitches.forEach((sw, idx) => {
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
// MODE 0: PERSISTENCE PHOSPHOR FFT SPECTRUM + THERMAL WATERFALL SPECTROGRAM
// =========================================================================
function renderMode0Scope(sc, dt) {
  const u = gU32();
  const f = gF32();
  const corrOn = u[G.IQ_CORR] !== 0;
  const irr = f[G.IQ_IRR_DB];
  const peakHz = f[G.IQ_PEAK_HZ];
  const peakDb = f[G.IQ_PEAK_DB];
  const floorDb = f[G.IQ_FLOOR_DB];
  const snrDb = f[G.IQ_SNR_DB];

  drawScopeHeader(
    sc,
    "PHOSPHOR FFT SPECTRUM & WATERFALL ANALYZER (64-BIN BLACKMAN-HARRIS)",
    "IQ / WATERFALL",
    PAL.emerald,
    `Fs 48 kHz · NCO ${Math.round(f[G.IQ_NCO_HZ])} Hz · IRR ${irr.toFixed(1)} dB`,
    corrOn ? `GRAM-SCHMIDT ON · ${irr.toFixed(1)} dB` : `RAW IQ · IRR ${irr.toFixed(1)} dB`,
    corrOn ? PAL.emerald : PAL.gold
  );

  const compact = W < 640;
  const innerX = sc.x + 12;
  const innerY = sc.y + 38;
  const innerW = sc.w - 24;
  const innerH = sc.h - 48;
  const gap = 8;

  const sideW = W >= 960 ? 228 : 0;
  const mainW = innerW - (sideW ? sideW + gap : 0);
  const specH = Math.floor(innerH * 0.54);
  const wfH = innerH - specH - gap;

  // 1. Top Panel: Persistence Phosphor Spectrum Analyzer
  drawSubWell(innerX, innerY, mainW, specH, "REAL-TIME PHOSPHOR PSD · PEAK HOLD (AMBER)", `SPAN 48.0 kHz · RBW 750 Hz`, PAL.emerald);
  const gx = innerX + (compact ? 32 : 44);
  const gy = innerY + 24;
  const gw = mainW - (compact ? 42 : 58);
  const gh = specH - 42;

  drawPrecisionGraticule(ctx, gx, gy, gw, gh, 8, 5);

  const psd = gF32At(OFF.IQ_PSD, 64);
  const decay = reducedMotion ? 0 : dt * 3.8;
  if (peakHoldSeed !== u[G.SEED]) {
    peakHold.set(psd);
    smoothPsd.set(psd);
    peakHoldSeed = u[G.SEED];
  }
  const tracePts = [];
  const holdPts = [];
  let maxBin = 0;
  let maxVal = -200;
  for (let i = 0; i < 64; i++) {
    const val = clamp(psd[i], -110, 0);
    smoothPsd[i] = reducedMotion ? val : smoothPsd[i] + (val - smoothPsd[i]) * Math.min(1, dt * 18);
    peakHold[i] = Math.max(val, peakHold[i] - decay);
    if (val > maxVal) { maxVal = val; maxBin = i; }
    const px = gx + (i / 63) * gw;
    const py = gy + clamp((-smoothPsd[i]) / 110, 0, 1) * gh;
    const hy = gy + clamp((-peakHold[i]) / 110, 0, 1) * gh;
    tracePts.push([px, py]);
    holdPts.push([px, hy]);
  }

  // dBFS Y-axis labels
  ctx.save();
  ctx.font = '500 8.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let db = 0; db >= -100; db -= 20) {
    const ly = gy + (-db / 110) * gh;
    ctx.fillText(`${db}`, gx - 6, ly);
  }
  // Frequency X-axis ticks
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const fTicks = compact ? [-24, 0, 24] : [-24, -12, 0, 12, 24];
  for (const fk of fTicks) {
    const fx = gx + ((fk + 24) / 48) * gw;
    ctx.fillText(fk === 0 ? "DC 0" : `${fk > 0 ? "+" : ""}${fk}k`, fx, gy + gh + 4);
  }
  ctx.restore();

  // Dashed noise floor threshold
  const nfY = gy + clamp((-floorDb) / 110, 0, 1) * gh;
  ctx.save();
  ctx.strokeStyle = hexAlpha(PAL.gold, 0.42);
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(gx, nfY); ctx.lineTo(gx + gw, nfY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = '600 8.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = hexAlpha(PAL.gold, 0.85);
  ctx.textAlign = "right";
  ctx.fillText(`NF ${floorDb.toFixed(1)} dBFS`, gx + gw - 6, nfY - 5);
  ctx.restore();

  // Amber peak-hold envelope trace
  ctx.save();
  ctx.strokeStyle = hexAlpha(PAL.gold, 0.72);
  ctx.shadowColor = PAL.gold;
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let i = 0; i < holdPts.length; i++) {
    if (i === 0) ctx.moveTo(holdPts[i][0], holdPts[i][1]);
    else ctx.lineTo(holdPts[i][0], holdPts[i][1]);
  }
  ctx.stroke();
  ctx.restore();

  // Main emerald beam-velocity phosphor FFT trace
  drawPhosphorTrace(ctx, tracePts, {
    color: PAL.emerald,
    coreColor: "#f3f2eb",
    width: 2.0,
    bloom: 14,
    fillBottomY: gy + gh,
  });

  // Live peak marker diamond + magnetic snap candidates
  const pkX = tracePts[maxBin][0];
  const pkY = tracePts[maxBin][1];
  ctx.save();
  ctx.fillStyle = PAL.gold;
  ctx.shadowColor = PAL.gold;
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(pkX, pkY - 7);
  ctx.lineTo(pkX + 5, pkY - 1);
  ctx.lineTo(pkX, pkY + 5);
  ctx.lineTo(pkX - 5, pkY - 1);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.font = '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = PAL.gold;
  ctx.textAlign = pkX > gx + gw * 0.65 ? "right" : "left";
  ctx.fillText(`M1 ${(peakHz / 1000).toFixed(2)} kHz · ${peakDb.toFixed(1)} dBFS`, pkX + (pkX > gx + gw * 0.65 ? -10 : 10), Math.max(gy + 12, pkY - 9));
  ctx.restore();

  // Mirror image frequency snap candidate
  const imgBin = clamp(63 - maxBin, 0, 63);
  snapCandidates.push(
    { x: pkX, y: pkY, label: `PEAK ${(peakHz / 1000).toFixed(2)} kHz · ${peakDb.toFixed(1)} dBFS` },
    { x: tracePts[imgBin][0], y: tracePts[imgBin][1], label: `IMAGE ${(-peakHz / 1000).toFixed(2)} kHz · ${psd[imgBin].toFixed(1)} dBFS` },
    { x: gx + gw * 0.5, y: tracePts[32][1], label: `DC 0.00 kHz · ${psd[32].toFixed(1)} dBFS` }
  );
  scopeReadoutFn = (mx, my) => {
    if (mx >= gx && mx <= gx + gw && my >= gy && my <= gy + gh) {
      const fKhz = ((mx - gx) / gw) * 48 - 24;
      const db = -((my - gy) / gh) * 110;
      return `${fKhz >= 0 ? "+" : ""}${fKhz.toFixed(2)} kHz · ${db.toFixed(1)} dBFS`;
    }
    return "";
  };

  // 2. Bottom Panel: Live Scrolling Thermal/Phosphor Waterfall Spectrogram
  const wfY = innerY + specH + gap;
  drawSubWell(innerX, wfY, mainW, wfH, "SCROLLING PHOSPHOR WATERFALL SPECTROGRAM (32×64)", corrOn ? "IMAGE SUPPRESSED" : "MIRROR IMAGE ACTIVE", corrOn ? PAL.emerald : PAL.gold);
  const wx = gx;
  const wy = wfY + 23;
  const ww = gw;
  const wh = Math.max(24, wfH - 33);

  const wf = gU8At(OFF.IQ_WF, 32 * 64);
  const head = u[G.IQ_WF_HEAD] & 31;
  if (wfCtx && wfImg) {
    const data = wfImg.data;
    for (let r = 0; r < 32; r++) {
      const srcRow = (head - r + 32) & 31;
      const srcBase = srcRow * 64;
      const dstBase = r * 64 * 4;
      for (let b = 0; b < 64; b++) {
        const idx = wf[srcBase + b] * 4;
        data[dstBase + b * 4] = WF_LUT[idx];
        data[dstBase + b * 4 + 1] = WF_LUT[idx + 1];
        data[dstBase + b * 4 + 2] = WF_LUT[idx + 2];
        data[dstBase + b * 4 + 3] = 255;
      }
    }
    wfCtx.putImageData(wfImg, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(wfCanvas, wx, wy, ww, wh);
    // Subtle oscilloscope scanline & center DC marker overlay
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    for (let sy = wy; sy < wy + wh; sy += 4) ctx.fillRect(wx, sy, ww, 1);
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.5, wy); ctx.lineTo(wx + ww * 0.5, wy + wh);
    ctx.stroke();
    ctx.strokeStyle = "rgba(110,220,255,0.22)";
    ctx.strokeRect(wx + 0.5, wy + 0.5, ww - 1, wh - 1);
    ctx.restore();
  }

  // Time labels on left of waterfall + thermal scale bar on right
  ctx.save();
  ctx.font = '500 8.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("NOW", wx - 6, wy + 7);
  ctx.fillText("-1s", wx - 6, wy + wh * 0.5);
  ctx.fillText("-2s", wx - 6, wy + wh - 6);
  if (!compact) {
    const barX = wx + ww + 5;
    const barW = 6;
    const grad = ctx.createLinearGradient(0, wy, 0, wy + wh);
    grad.addColorStop(0, "#fff8d6");
    grad.addColorStop(0.25, "#f6cb73");
    grad.addColorStop(0.55, "#9bd8b2");
    grad.addColorStop(0.8, "#687175");
    grad.addColorStop(1, "#050607");
    ctx.fillStyle = grad;
    ctx.fillRect(barX, wy, barW, wh);
  }
  ctx.restore();

  // 3. Right Side RF Receiver Telemetry Column (Desktop)
  if (sideW > 0) {
    const sx = innerX + mainW + gap;
    drawSubWell(sx, innerY, sideW, innerH, "BASEBAND RECEIVER METRICS", "bm_sdr_iq", PAL.cyan);
    const items = [
      { k: "IMAGE REJECTION", v: `${irr.toFixed(1)} dB`, c: irr > 35 ? PAL.emerald : PAL.gold, bar: clamp(irr / 65, 0, 1) },
      { k: "ESTIMATED SNR", v: `${snrDb.toFixed(1)} dB`, c: PAL.cyan, bar: clamp(snrDb / 60, 0, 1) },
      { k: "AGC GAIN", v: `${f[G.IQ_AGC_GAIN] >= 0 ? "+" : ""}${f[G.IQ_AGC_GAIN].toFixed(1)} dB`, c: PAL.ink, bar: clamp((f[G.IQ_AGC_GAIN] + 20) / 40, 0, 1) },
      { k: "RMS LEVEL", v: `${f[G.IQ_RMS_OUT].toFixed(2)} / ${f[G.IQ_AGC_TGT].toFixed(2)}`, c: PAL.emerald, bar: clamp(f[G.IQ_RMS_OUT], 0, 1) },
    ];
    let cy = innerY + 32;
    for (const it of items) {
      ctx.save();
      ctx.font = '600 8.5px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.fillText(it.k, sx + 12, cy);
      ctx.font = MONO_MD;
      ctx.fillStyle = it.c;
      ctx.textAlign = "right";
      ctx.fillText(it.v, sx + sideW - 12, cy + 2);
      // Phosphor bar meter
      const bx = sx + 12, by = cy + 16, bw = sideW - 24, bh = 5;
      roundRect(bx, by, bw, bh, 3);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fill();
      roundRect(bx, by, Math.max(4, bw * it.bar), bh, 3);
      ctx.fillStyle = it.c;
      ctx.shadowColor = it.c;
      ctx.shadowBlur = 0;
      ctx.fill();
      ctx.restore();
      cy += 42;
    }

    // Mini I/Q Time-Domain Lissajous / Baseband Oscilloscope
    const lisY = cy + 6;
    const lisH = Math.max(80, innerY + innerH - lisY - 12);
    if (lisH >= 74) {
      drawSubWell(sx + 10, lisY, sideW - 20, lisH, "I(t) / Q(t) BASEBAND", u[G.IQ_DC_BLK] ? "DC BLK" : "RAW", PAL.emerald);
      const lx = sx + 18, ly = lisY + 22, lw = sideW - 36, lh = lisH - 30;
      const iqRe = gF32At(OFF.IQ_RE, 64);
      const iqIm = gF32At(OFF.IQ_IM, 64);
      const ptsI = [], ptsQ = [];
      for (let i = 0; i < 64; i++) {
        const px = lx + (i / 63) * lw;
        ptsI.push([px, ly + lh * 0.5 - clamp(iqRe[i], -1.2, 1.2) * lh * 0.38]);
        ptsQ.push([px, ly + lh * 0.5 - clamp(iqIm[i], -1.2, 1.2) * lh * 0.38]);
      }
      drawPhosphorTrace(ctx, ptsI, { color: PAL.cyan, coreColor: "#f3f2eb", width: 1.3, bloom: 7 });
      drawPhosphorTrace(ctx, ptsQ, { color: PAL.emerald, coreColor: "#f3f2eb", width: 1.3, bloom: 7 });
    }
  }

  return { corrOn, dcOn: u[G.IQ_DC_BLK] !== 0, f };
}

function renderMode0Deck(dk, { corrOn, dcOn, f }, dt) {
  const knobSpecs = [
    {
      id: "iq_nco_hz", label: "VFO NCO OFFSET", shortLabel: "VFO NCO", large: true, bipolar: true,
      min: -18000, max: 18000, step: 250, def: 0, value: f[G.IQ_NCO_HZ], color: PAL.emerald,
      format: (v) => `${v >= 0 ? "+" : ""}${(v / 1000).toFixed(2)}kHz`,
      apply: (v) => setParam(0, v),
    },
    {
      id: "iq_agc_tgt", label: "AGC TARGET", shortLabel: "AGC",
      min: 0.15, max: 0.95, step: 0.05, def: 0.55, value: f[G.IQ_AGC_TGT], color: PAL.cyan,
      format: (v) => `${v.toFixed(2)} RMS`,
      apply: (v) => setParam(2, v),
    },
    {
      id: "iq_gain_imb", label: "Q/I GAIN IMB", shortLabel: "GAIN IMB",
      min: 1.0, max: 1.45, step: 0.02, def: 1.24, value: f[G.IQ_GAIN_IMB], color: PAL.gold,
      format: (v) => `${v.toFixed(2)}×`,
      apply: (v) => setParam(4, v),
    },
    {
      id: "iq_ph_imb", label: "PHASE ERROR", shortLabel: "PH ERR",
      min: 0.0, max: 0.45, step: 0.02, def: 0.24, value: f[G.IQ_PH_IMB], color: "#ff7e52",
      format: (v) => `${v.toFixed(2)} rad`,
      apply: (v) => setParam(5, v),
    },
  ];
  const switchSpecs = [
    { id: "iq-corr", label: corrOn ? "IQ CORR ON" : "IQ CORR OFF", active: corrOn, color: PAL.emerald, onClick: () => runAction("sdr_iq", 1, 0) },
    { id: "iq-dc", label: dcOn ? "DC BLK ON" : "DC BLK OFF", active: dcOn, color: PAL.cyan, onClick: () => runAction("sdr_iq", 2, 0) },
    { id: "iq-imb", label: "HEAVY IMB", active: f[G.IQ_GAIN_IMB] >= 1.28, color: PAL.gold, onClick: () => runAction("sdr_iq", 4, 0) },
    { id: "iq-step", label: "STEP SWEEP", active: false, color: PAL.cyan, onClick: () => runAction("sdr_iq", 3, 0) },
  ];
  layoutAndDrawDeck(dk, 0, "IQ / WATERFALL", "48 kHz · 64-BIN FFT", PAL.emerald, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// MODE 1: BEAM-VELOCITY XY CONSTELLATION + PERSISTENCE EYE DIAGRAM + COSTAS
// =========================================================================
function renderMode1Scope(sc) {
  const u = gU32();
  const f = gF32();
  const scheme = u[G.DM_SCHEME];
  const locked = u[G.DM_LOCKED] !== 0;
  const costasOn = u[G.DM_COSTAS] !== 0;
  const evmPct = f[G.DM_EVM_PCT];
  const snrDb = f[G.DM_SNR_DB];
  const estCfo = f[G.DM_EST_CFO];

  drawScopeHeader(
    sc,
    `PHOSPHOR XY CONSTELLATION & PERSISTENCE EYE DIAGRAM (${SCHEMES[scheme]})`,
    `DEMOD / EYE · ${SCHEMES[scheme]}`,
    PAL.cyan,
    `CFO ${f[G.DM_CFO].toFixed(3)} rad · SNR ${snrDb.toFixed(1)} dB · EVM ${evmPct.toFixed(2)}%`,
    locked ? "COSTAS LOCKED" : costasOn ? "ACQUIRING" : "LOOP BYPASSED",
    locked ? PAL.emerald : PAL.fault
  );

  const compact = W < 680;
  const innerX = sc.x + 12;
  const innerY = sc.y + 38;
  const innerW = sc.w - 24;
  const innerH = sc.h - 48;
  const gap = 8;

  const leftW = compact ? innerW : Math.floor(innerW * 0.45);
  const leftH = compact ? Math.floor(innerH * 0.56) : innerH;

  // 1. Left: Beam-Velocity Phosphor XY Constellation
  drawSubWell(
    innerX, innerY, leftW, leftH,
    `XY VECTOR CONSTELLATION (${SCHEMES[scheme]})`,
    `AMBER RAW · ${locked ? "EMERALD LOCKED" : "OPEN"}`,
    locked ? PAL.emerald : PAL.fault
  );

  const cx = innerX + leftW * 0.5;
  const cy = innerY + 24 + (leftH - 36) * 0.5;
  const scale = Math.min(leftW - 44, leftH - 54) * 0.34;

  // Precision XY polar/decision grid
  ctx.save();
  ctx.strokeStyle = "rgba(110, 220, 255, 0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, scale, 0, Math.PI * 2);
  ctx.arc(cx, cy, scale * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  // Decision boundaries
  ctx.strokeStyle = "rgba(110, 220, 255, 0.16)";
  ctx.beginPath();
  ctx.moveTo(innerX + 14, cy); ctx.lineTo(innerX + leftW - 14, cy);
  ctx.moveTo(cx, innerY + 26); ctx.lineTo(cx, innerY + leftH - 12);
  ctx.stroke();
  if (scheme === 2) {
    // 16-QAM additional decision boundaries at +/- 2/sqrt(10)
    const d = 0.632455 * scale;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(cx - d, innerY + 26); ctx.lineTo(cx - d, innerY + leftH - 12);
    ctx.moveTo(cx + d, innerY + 26); ctx.lineTo(cx + d, innerY + leftH - 12);
    ctx.moveTo(innerX + 14, cy - d); ctx.lineTo(innerX + leftW - 14, cy - d);
    ctx.moveTo(innerX + 14, cy + d); ctx.lineTo(innerX + leftW - 14, cy + d);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Ideal reference constellation targets
  const refs = scheme === 0 ? [[-1, 0], [1, 0]]
    : scheme === 1 ? [[-0.707, -0.707], [-0.707, 0.707], [0.707, -0.707], [0.707, 0.707]]
    : scheme === 2 ? [-0.949, -0.316, 0.316, 0.949].flatMap((a) => [-0.949, -0.316, 0.316, 0.949].map((b) => [a, b]))
    : [[-1, 0], [1, 0]];
  ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
  ctx.lineWidth = 1;
  for (const [ri, rq] of refs) {
    const px = cx + ri * scale;
    const py = cy - rq * scale;
    ctx.beginPath();
    ctx.moveTo(px - 5, py); ctx.lineTo(px + 5, py);
    ctx.moveTo(px, py - 5); ctx.lineTo(px, py + 5);
    ctx.stroke();
    snapCandidates.push({ x: px, y: py, label: `REF (${ri.toFixed(2)}, ${rq.toFixed(2)})` });
  }

  // Raw impaired ghost symbols (amber dim)
  const rxI = gF32At(OFF.DM_RX_I, 128);
  const rxQ = gF32At(OFF.DM_RX_Q, 128);
  for (let i = 0; i < 128; i++) {
    const px = cx + clamp(rxI[i], -1.45, 1.45) * scale;
    const py = cy - clamp(rxQ[i], -1.45, 1.45) * scale;
    ctx.fillStyle = "rgba(255, 190, 85, 0.24)";
    ctx.beginPath();
    ctx.arc(px, py, 2.0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Locked beam-velocity transition filaments (faint phosphor trails between settled symbols)
  const lkI = gF32At(OFF.DM_LK_I, 128);
  const lkQ = gF32At(OFF.DM_LK_Q, 128);
  const symCol = locked ? PAL.emerald : PAL.fault;
  ctx.strokeStyle = hexAlpha(symCol, 0.08);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (let i = 32; i < 128; i++) {
    const px = cx + clamp(lkI[i], -1.45, 1.45) * scale;
    const py = cy - clamp(lkQ[i], -1.45, 1.45) * scale;
    if (i === 32) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Luminous phosphor symbol clouds
  for (let i = 0; i < 128; i++) {
    const settled = i >= 32;
    const px = cx + clamp(lkI[i], -1.45, 1.45) * scale;
    const py = cy - clamp(lkQ[i], -1.45, 1.45) * scale;
    if (settled) {
      ctx.fillStyle = hexAlpha(symCol, 0.22);
      ctx.beginPath(); ctx.arc(px, py, 6.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = symCol;
      ctx.beginPath(); ctx.arc(px, py, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(px, py, 1.1, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = "rgba(156, 203, 219, 0.35)";
      ctx.beginPath(); ctx.arc(px, py, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.fillText("+I", innerX + leftW - 16, cy - 6);
  ctx.textAlign = "left";
  ctx.fillText("+Q", cx + 6, innerY + 34);
  ctx.restore();

  // 2. Right Side: Persistence Eye Diagram + Costas Error & Odometer Strip
  const rx = compact ? innerX : innerX + leftW + gap;
  const ry = compact ? innerY + leftH + gap : innerY;
  const rw = compact ? innerW : innerW - leftW - gap;
  const rh = compact ? innerH - leftH - gap : innerH;

  const eyeH = compact ? rh : Math.floor(rh * 0.56);
  drawSubWell(rx, ry, rw, eyeH, "PERSISTENCE EYE DIAGRAM (I-CHANNEL · 2 UI RAISED-COSINE)", `EVM ${evmPct.toFixed(1)}% · BER ${(f[G.DM_BER] * 100).toFixed(2)}%`, PAL.cyan);
  const ex = rx + 14;
  const ey = ry + 24;
  const ew = rw - 28;
  const eh = Math.max(36, eyeH - 36);
  drawPrecisionGraticule(ctx, ex, ey, ew, eh, 8, 4);

  // Raised-cosine pulse interpolation over 2-symbol windows from live WASM locked symbols
  ctx.save();
  const midY = ey + eh * 0.5;
  const yAmp = eh * 0.36;
  const steps = 28;
  const traceCount = 44;
  for (let s = 34; s < Math.min(125, 34 + traceCount); s++) {
    const a0 = clamp(lkI[s - 1], -1.35, 1.35);
    const a1 = clamp(lkI[s], -1.35, 1.35);
    const a2 = clamp(lkI[s + 1], -1.35, 1.35);
    const a3 = clamp(lkI[s + 2], -1.35, 1.35);
    ctx.beginPath();
    for (let k = 0; k <= steps; k++) {
      const u2 = (k / steps) * 2.0; // 0..2 UI
      let v;
      if (u2 <= 1.0) {
        const w = 0.5 - 0.5 * Math.cos(u2 * Math.PI);
        v = a0 * (1 - w) + a1 * w + 0.08 * (a1 - a2) * Math.sin(u2 * Math.PI);
      } else {
        const t = u2 - 1.0;
        const w = 0.5 - 0.5 * Math.cos(t * Math.PI);
        v = a1 * (1 - w) + a2 * w + 0.08 * (a2 - a3) * Math.sin(t * Math.PI);
      }
      const px = ex + (k / steps) * ew;
      const py = midY - clamp(v, -1.4, 1.4) * yAmp;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = locked ? "rgba(156, 203, 219, 0.22)" : "rgba(255, 90, 114, 0.24)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  // Eye center sampling instant crosshair (1.0 UI)
  ctx.strokeStyle = hexAlpha(PAL.gold, 0.45);
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(ex + ew * 0.5, ey); ctx.lineTo(ex + ew * 0.5, ey + eh);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Bottom-Right (Desktop): Costas Phase Error Trajectory + EVM / SNR / CFO Odometer Cards
  if (!compact) {
    const by = ry + eyeH + gap;
    const bh = rh - eyeH - gap;
    drawSubWell(rx, by, rw, bh, "COSTAS PHASE ERROR CONVERGENCE & DEMOD ODOMETERS", `RES ERR ${f[G.DM_RES_PH].toFixed(4)} rad`, PAL.gold);

    const odoH = 44;
    const odoY = by + 24;
    const odoW = (rw - 36) / 3;
    const odos = [
      { k: "EVM RMS", v: `${evmPct.toFixed(2)}%`, c: evmPct < 22 ? PAL.emerald : PAL.gold },
      { k: "AWGN SNR", v: `${snrDb.toFixed(1)} dB`, c: PAL.cyan },
      { k: "EST CFO", v: `${estCfo >= 0 ? "+" : ""}${(estCfo * 1000).toFixed(1)} mrad`, c: PAL.gold },
    ];
    odos.forEach((o, i) => {
      const ox = rx + 12 + i * (odoW + 6);
      ctx.save();
      roundRect(ox, odoY, odoW, odoH, 7);
      ctx.fillStyle = "rgba(10, 19, 26, 0.85)";
      ctx.fill();
      ctx.strokeStyle = hexAlpha(o.c, 0.34);
      ctx.stroke();
      ctx.font = '600 8.5px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.fillText(o.k, ox + 9, odoY + 13);
      ctx.font = MONO_LG;
      ctx.fillStyle = o.c;
      ctx.fillText(o.v, ox + 9, odoY + 33);
      ctx.restore();
    });

    // Phase Error Trace below odometers
    const tx = rx + 14;
    const ty = odoY + odoH + 10;
    const tw = rw - 28;
    const th = Math.max(32, by + bh - ty - 10);
    drawPrecisionGraticule(ctx, tx, ty, tw, th, 8, 2);
    const err = gF32At(OFF.DM_ERR, 128);
    const errPts = [];
    for (let i = 0; i < 128; i++) {
      errPts.push([tx + (i / 127) * tw, ty + th * 0.5 - clamp(err[i], -1, 1) * th * 0.42]);
    }
    drawPhosphorTrace(ctx, errPts, { color: PAL.gold, coreColor: "#fff6d8", width: 1.7, bloom: 9 });
  }

  return { scheme, costasOn, locked, f };
}

function renderMode1Deck(dk, { scheme, costasOn, f }, dt) {
  const knobSpecs = [
    {
      id: "dm_snr_db", label: "AWGN SNR", shortLabel: "SNR", large: true,
      min: 4, max: 32, step: 0.5, def: 20, value: f[G.DM_SNR_DB], color: PAL.cyan,
      format: (v) => `${v.toFixed(1)} dB`,
      apply: (v) => setParam(13, v),
    },
    {
      id: "dm_cfo", label: "CARRIER CFO", shortLabel: "CFO", bipolar: true,
      min: -0.12, max: 0.12, step: 0.005, def: 0.04, value: f[G.DM_CFO], color: PAL.gold,
      format: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(3)}`,
      apply: (v) => setParam(11, v),
    },
    {
      id: "dm_ph_deg", label: "PHASE OFFSET", shortLabel: "PHASE", bipolar: true,
      min: -45, max: 45, step: 1, def: 22, value: f[G.DM_PH_DEG], color: PAL.emerald,
      format: (v) => `${Math.round(v)}°`,
      apply: (v) => setParam(12, v),
    },
    {
      id: "dm_bw", label: "COSTAS BW", shortLabel: "LOOP BW",
      min: 0.02, max: 0.22, step: 0.005, def: 0.08, value: f[G.DM_BW], color: "#ff7e52",
      format: (v) => v.toFixed(3),
      apply: (v) => setParam(15, v),
    },
  ];
  const switchSpecs = [
    { id: "dm-s0", label: "BPSK", active: scheme === 0, color: PAL.cyan, onClick: () => runAction("rf_demod", 1, 0) },
    { id: "dm-s1", label: "QPSK", active: scheme === 1, color: PAL.cyan, onClick: () => runAction("rf_demod", 1, 1) },
    { id: "dm-s2", label: "16-QAM", active: scheme === 2, color: PAL.cyan, onClick: () => runAction("rf_demod", 1, 2) },
    { id: "dm-s3", label: "CPFSK", active: scheme === 3, color: PAL.cyan, onClick: () => runAction("rf_demod", 1, 3) },
    { id: "dm-costas", label: costasOn ? "COSTAS ON" : "COSTAS OFF", active: costasOn, color: PAL.emerald, onClick: () => runAction("rf_demod", 2, 0) },
    { id: "dm-stress", label: "CFO STRESS", active: Math.abs(f[G.DM_CFO]) >= 0.07, color: PAL.gold, onClick: () => runAction("rf_demod", 3, 0) },
  ];
  layoutAndDrawDeck(dk, 1, "DEMOD / EYE", "PI COSTAS · 128 SYM", PAL.cyan, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// MODE 2: 2D PHOSPHOR PPI RADAR SCOPE + MODE-S CRC-24 & AIS TYPE 5 FRAMING
// =========================================================================
function renderMode2Scope(sc, dt) {
  const u = gU32();
  const f = gF32();
  const redact = u[G.AA_REDACT] !== 0;
  const crcOk = u[G.AA_CRC_OK] !== 0;
  const repaired = u[G.AA_REPAIRED] !== 0;
  const cprOk = u[G.AA_CPR_OK] !== 0;
  const aisOk = u[G.AA_AIS_OK] !== 0;
  const scenario = u[G.AA_SCENARIO];
  const snap = safeJson(OFF.AA_SNAP, u[G.AA_SNAP_LEN]);

  if (!reducedMotion && u[G.RUN] !== 0) {
    radarAngle = (radarAngle + dt * 1.15) % (Math.PI * 2);
  }

  const badgeTxt = !crcOk
    ? "FRAMING ONLY · CRC-24 FAULT"
    : repaired
      ? `FRAMING ONLY · CRC-24 REPAIRED b${u[G.AA_REP_BIT]}`
      : "FRAMING ONLY · CRC-24 PASS";
  const badgeCol = !crcOk ? PAL.fault : repaired ? PAL.gold : PAL.emerald;

  drawScopeHeader(
    sc,
    "ADS-B / AIS PHOSPHOR PPI SCOPE & MODE-S CRC-24 FRAMING BENCH",
    "ADS-B / AIS PPI",
    PAL.gold,
    `CORRIDOR ${CORRIDORS[scenario] || "PACIFIC"} · PRIVACY ${redact ? "[REDACTED]" : "CLEAR"} · NO RF HW IO`,
    badgeTxt,
    badgeCol
  );

  const compact = W < 740;
  const innerX = sc.x + 12;
  const innerY = sc.y + 38;
  const innerW = sc.w - 24;
  const innerH = sc.h - 48;
  const gap = 8;

  const ppiW = compact ? innerW : Math.floor(innerW * 0.50);
  const ppiH = compact ? Math.floor(innerH * 0.58) : innerH;

  // 1. Left: Pure 2D Phosphor PPI Radar Scope
  drawSubWell(innerX, innerY, ppiW, ppiH, `2D PHOSPHOR PPI · ${CORRIDORS[scenario] || "PACIFIC"} SECTOR`, cprOk ? "CPR LOCKED · 200 NM" : "CPR BLOCKED", cprOk ? PAL.emerald : PAL.fault);

  const rcx = innerX + ppiW * 0.5;
  const rcy = innerY + 24 + (ppiH - 34) * 0.5;
  const rad = Math.max(40, Math.min(ppiW - 44, ppiH - 52) * 0.48);

  ctx.save();
  // Recessed dark CRT phosphor bowl
  const bowlGrad = ctx.createRadialGradient(rcx, rcy, 4, rcx, rcy, rad);
  bowlGrad.addColorStop(0, "rgba(10, 44, 34, 0.42)");
  bowlGrad.addColorStop(0.75, "rgba(4, 18, 16, 0.72)");
  bowlGrad.addColorStop(1, "rgba(2, 8, 10, 0.94)");
  ctx.beginPath();
  ctx.arc(rcx, rcy, rad, 0, Math.PI * 2);
  ctx.fillStyle = bowlGrad;
  ctx.fill();

  // Clip sweep inside radar circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(rcx, rcy, rad, 0, Math.PI * 2);
  ctx.clip();

  // Range rings (50, 100, 150, 200 NM) & 30-deg azimuth radials
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.arc(rcx, rcy, rad * (i / 4), 0, Math.PI * 2);
    ctx.strokeStyle = i === 4 ? "rgba(155, 216, 178, 0.34)" : "rgba(155, 216, 178, 0.14)";
    ctx.lineWidth = i === 4 ? 1.2 : 0.9;
    ctx.stroke();
  }
  for (let deg = 0; deg < 360; deg += 30) {
    const a = (deg - 90) * (Math.PI / 180);
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + Math.cos(a) * rad, rcy + Math.sin(a) * rad);
    ctx.strokeStyle = deg % 90 === 0 ? "rgba(155, 216, 178, 0.22)" : "rgba(155, 216, 178, 0.08)";
    ctx.stroke();
  }

  // Rotating phosphor sweep afterglow wedge (16 decaying slices)
  const slices = 18;
  const wedgeSpan = 0.85;
  for (let s = 0; s < slices; s++) {
    const a1 = radarAngle - (s / slices) * wedgeSpan;
    const a0 = radarAngle - ((s + 1) / slices) * wedgeSpan;
    const alpha = Math.pow(1 - s / slices, 2.2) * 0.26;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.arc(rcx, rcy, rad, a0, a1);
    ctx.closePath();
    ctx.fillStyle = `rgba(155, 216, 178, ${alpha.toFixed(3)})`;
    ctx.fill();
  }

  // Bright leading sweep beam
  ctx.beginPath();
  ctx.moveTo(rcx, rcy);
  ctx.lineTo(rcx + Math.cos(radarAngle) * rad, rcy + Math.sin(radarAngle) * rad);
  ctx.strokeStyle = "#9bd8b2";
  ctx.shadowColor = PAL.emerald;
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Deterministic corridor transponder blips derived from live WASM state
  const acTheta = ((scenario * 1.38 + 0.55) % (Math.PI * 2));
  const acDist = 0.44 + ((u[G.AA_ALT_FT] % 12000) / 12000) * 0.26;
  const vesTheta = (acTheta + 2.35) % (Math.PI * 2);
  const vesDist = 0.62;
  const targets = [
    {
      kind: "ADS-B",
      theta: acTheta,
      r: acDist,
      color: cprOk ? PAL.emerald : PAL.fault,
      tag: redact ? "[REDACTED]" : String(snap.callsign || `ICAO ${hex24(u[G.AA_ICAO])}`),
      sub: `FL${Math.round(u[G.AA_ALT_FT] / 100)} · ${cprOk ? "CRC OK" : "CRC ERR"}`,
      primary: true,
    },
    {
      kind: "AIS-5",
      theta: vesTheta,
      r: vesDist,
      color: aisOk ? PAL.cyan : PAL.fault,
      tag: redact ? "VESSEL [MASK]" : String(snap.vessel || "AIS TYPE 5"),
      sub: `${u[G.AA_AIS_LEN]}m × ${u[G.AA_AIS_BEAM]}m`,
      primary: true,
    },
    {
      kind: "ECHO",
      theta: (acTheta + 4.1) % (Math.PI * 2),
      r: 0.76,
      color: PAL.gold,
      tag: redact ? "TRK-03" : `COR-${scenario + 1}B`,
      sub: "FL340",
      primary: false,
    },
  ];

  for (const t of targets) {
    const tx = rcx + Math.cos(t.theta) * rad * t.r;
    const ty = rcy + Math.sin(t.theta) * rad * t.r;
    // Phosphor decay intensity based on angular lag behind sweep beam
    let lag = (radarAngle - t.theta) % (Math.PI * 2);
    if (lag < 0) lag += Math.PI * 2;
    const persistence = reducedMotion ? 0.92 : clamp(1.0 - lag / (Math.PI * 2.1), 0.32, 1.0);

    // Decaying radar return halo + heading tick
    ctx.beginPath();
    ctx.arc(tx, ty, t.primary ? 11 : 7, 0, Math.PI * 2);
    ctx.strokeStyle = hexAlpha(t.color, 0.32 * persistence);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(tx, ty, t.primary ? 4.2 : 3.0, 0, Math.PI * 2);
    ctx.fillStyle = hexAlpha(t.color, persistence);
    ctx.shadowColor = t.color;
    ctx.shadowBlur = 0;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Leader line & crisp callsign/altitude tag
    const dirX = tx > rcx ? -1 : 1;
    const lx = tx + dirX * 14;
    const ly = ty - 10;
    ctx.strokeStyle = hexAlpha(t.color, 0.55);
    ctx.beginPath();
    ctx.moveTo(tx, ty); ctx.lineTo(lx, ly);
    ctx.stroke();

    ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = dirX > 0 ? "left" : "right";
    ctx.fillText(t.tag, lx + dirX * 3, ly - 1);
    ctx.font = '500 8px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = t.color;
    ctx.fillText(t.sub, lx + dirX * 3, ly + 9);

    snapCandidates.push({ x: tx, y: ty, label: `${t.kind}: ${t.tag} (${t.sub})` });
  }
  ctx.restore();

  // Compass N / E / S / W labels outside rim
  ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = hexAlpha(PAL.emerald, 0.72);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N 000°", rcx, rcy - rad - 8);
  ctx.fillText("S 180°", rcx, rcy + rad + 9);
  ctx.textAlign = "left";
  ctx.fillText("E", rcx + rad + 6, rcy);
  ctx.textAlign = "right";
  ctx.fillText("W", rcx - rad - 6, rcy);
  ctx.restore();

  // 2. Right Side: Mode-S 112-Bit Frame CRC-24 Matrix + AIS Type 5 Reassembly
  const rx = compact ? innerX : innerX + ppiW + gap;
  const ry = compact ? innerY + ppiH + gap : innerY;
  const rw = compact ? innerW : innerW - ppiW - gap;
  const rh = compact ? innerH - ppiH - gap : innerH;

  const topH = compact ? rh : Math.floor(rh * 0.54);
  drawSubWell(rx, ry, rw, topH, "MODE-S DF17 112-BIT FRAME & CRC-24 SYNDROME", `SYN 0x${hex24(u[G.AA_SYN_RAW])}`, badgeCol);

  const corrB = gU8At(OFF.AA_CORR, 14);
  const fixB = gU8At(OFF.AA_FIX, 14);
  const cleanB = gU8At(OFF.AA_EVEN, 14);
  const bx0 = rx + 10;
  const by0 = ry + 26;
  const cellW = (rw - 20) / 14;
  const segCols = [PAL.gold, PAL.cyan, PAL.cyan, PAL.cyan, PAL.emerald, PAL.emerald, PAL.emerald, PAL.emerald, PAL.emerald, PAL.emerald, PAL.emerald, PAL.gold, PAL.gold, PAL.gold];

  for (let bi = 0; bi < 14; bi++) {
    const cx0 = bx0 + bi * cellW;
    const diff = corrB[bi] ^ cleanB[bi];
    const fixedDiff = fixB[bi] ^ cleanB[bi];
    ctx.save();
    roundRect(cx0, by0, Math.max(12, cellW - 2), 34, 4);
    ctx.fillStyle = fixedDiff ? "rgba(255,90,114,0.22)" : diff ? "rgba(255,190,85,0.20)" : "rgba(10,18,24,0.85)";
    ctx.fill();
    ctx.strokeStyle = fixedDiff ? PAL.fault : diff ? PAL.gold : hexAlpha(segCols[bi], 0.45);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = redact && bi >= 1 && bi <= 3 ? PAL.gold : PAL.ink;
    ctx.textAlign = "center";
    const hx = redact && bi >= 1 && bi <= 3 ? "**" : fixB[bi].toString(16).toUpperCase().padStart(2, "0");
    ctx.fillText(hx, cx0 + (cellW - 2) * 0.5, by0 + 15);
    ctx.font = '500 7.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = fixedDiff ? PAL.fault : diff ? PAL.gold : PAL.emerald;
    ctx.fillText(fixedDiff ? "ERR" : diff ? "FIX" : "OK", cx0 + (cellW - 2) * 0.5, by0 + 28);
    ctx.restore();
  }

  const mRows = [
    ["CRC-24 VERDICT", !crcOk ? "REJECTED (>1 BIT)" : repaired ? `REPAIRED BIT #${u[G.AA_REP_BIT]}` : "ZERO ERRORS (0x000000)", badgeCol],
    ["ICAO24 / CALLSIGN", `${String(snap.icao24 || "[REDACTED]")} · ${String(snap.callsign || "[REDACTED]")}`, redact ? PAL.gold : PAL.cyan],
    ["CPR POSITION", redact ? "[REDACTED] (PRIVACY ON)" : `${f[G.AA_LAT].toFixed(4)}°, ${f[G.AA_LON].toFixed(4)}°`, redact ? PAL.gold : PAL.emerald],
    ["BARO ALTITUDE", `${u[G.AA_ALT_FT]} ft · REF ${u[G.AA_ODD_NEW] ? "ODD" : "EVEN"}`, PAL.ink],
  ];
  const rowTop = by0 + 54;
  const rowStep = Math.max(22, Math.floor((ry + topH - rowTop - 8) / mRows.length));
  mRows.forEach((r, i) => {
    const y = rowTop + i * rowStep;
    if (y > ry + topH - 6) return;
    ctx.save();
    if (i > 0) {
      ctx.strokeStyle = "rgba(110, 220, 255, 0.08)";
      ctx.beginPath();
      ctx.moveTo(rx + 12, y - rowStep * 0.48);
      ctx.lineTo(rx + rw - 12, y - rowStep * 0.48);
      ctx.stroke();
    }
    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText(r[0], rx + 12, y);
    ctx.fillStyle = r[2];
    ctx.textAlign = "right";
    ctx.fillText(r[1], rx + rw - 12, y);
    ctx.restore();
  });

  if (!compact) {
    const ay = ry + topH + gap;
    const ah = rh - topH - gap;
    drawSubWell(rx, ay, rw, ah, "MARITIME AIS TYPE 5 (2-FRAG !AIVDM REASSEMBLY)", aisOk ? "2/2 FRAGS OK · 424b" : "AIS ERR", aisOk ? PAL.emerald : PAL.fault);
    const s1 = redact ? "!AIVDM,2,1,3,B,[60-CHAR ARMOR MASKED],0*OK" : utf8(OFF.AA_AIS1, u[G.AA_AIS1_LEN]);
    const s2 = redact ? "!AIVDM,2,2,3,B,[11-CHAR ARMOR MASKED],2*OK" : utf8(OFF.AA_AIS2, u[G.AA_AIS2_LEN]);
    ctx.save();
    roundRect(rx + 10, ay + 24, rw - 20, 34, 6);
    ctx.fillStyle = "rgba(7, 16, 22, 0.9)";
    ctx.fill();
    ctx.strokeStyle = "rgba(110, 220, 255, 0.12)";
    ctx.stroke();
    ctx.font = '500 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.emerald;
    ctx.textAlign = "left";
    const maxCh = Math.max(28, Math.floor((rw - 32) / 5.7));
    ctx.fillText(s1.slice(0, maxCh), rx + 16, ay + 37);
    ctx.fillStyle = PAL.cyan;
    ctx.fillText(s2.slice(0, maxCh), rx + 16, ay + 51);

    const aRows = [
      ["VESSEL / MMSI", `${String(snap.vessel || "[REDACTED]")} · ${String(snap.mmsi || "[REDACTED]")}`, redact ? PAL.gold : PAL.cyan],
      ["DESTINATION", String(snap.destination || "[REDACTED]"), redact ? PAL.gold : PAL.emerald],
      ["HULL DIMS", `${u[G.AA_AIS_LEN]}m × ${u[G.AA_AIS_BEAM]}m · DRAUGHT ${f[G.AA_AIS_DRFT].toFixed(1)}m`, PAL.ink],
    ];
    const aTop = ay + 78;
    const aStep = Math.max(22, Math.floor((ay + ah - aTop - 8) / aRows.length));
    aRows.forEach((r, i) => {
      const y = aTop + i * aStep;
      if (y > ay + ah - 6) return;
      if (i > 0) {
        ctx.strokeStyle = "rgba(110, 220, 255, 0.08)";
        ctx.beginPath();
        ctx.moveTo(rx + 12, y - aStep * 0.48);
        ctx.lineTo(rx + rw - 12, y - aStep * 0.48);
        ctx.stroke();
      }
      ctx.fillStyle = PAL.muted; ctx.textAlign = "left"; ctx.fillText(r[0], rx + 12, y);
      ctx.fillStyle = r[2]; ctx.textAlign = "right"; ctx.fillText(r[1], rx + rw - 12, y);
    });
    ctx.restore();
  }

  return { scenario, errMode: u[G.AA_ERR_MODE], errBit: u[G.AA_ERR_BIT], redact, oddNew: u[G.AA_ODD_NEW] !== 0 };
}

function renderMode2Deck(dk, { scenario, errMode, errBit, redact, oddNew }, dt) {
  const knobSpecs = [
    {
      id: "aa_err_bit", label: "BIT FLIP INDEX", shortLabel: "BIT IDX", large: true, discrete: true,
      min: 0, max: 111, step: 1, def: 47, value: errBit, color: PAL.gold,
      format: (v) => `bit #${Math.round(v)}`,
      apply: (v) => setParam(22, Math.round(v)),
    },
    {
      id: "aa_scenario", label: "CORRIDOR", shortLabel: "SECTOR", discrete: true,
      min: 0, max: 3, step: 1, def: 0, value: scenario, color: PAL.cyan,
      format: (v) => CORRIDORS[Math.round(v)] || "PACIFIC",
      apply: (v) => setParam(20, Math.round(v)),
    },
    {
      id: "aa_err_mode", label: "FAULT INJECT", shortLabel: "FAULT", discrete: true,
      min: 0, max: 2, step: 1, def: 0, value: errMode, color: errMode === 2 ? PAL.fault : PAL.emerald,
      format: (v) => ERR_MODES[Math.round(v)] || "CLEAN",
      apply: (v) => runAction("adsb_ais", 1, Math.round(v)),
    },
  ];
  const switchSpecs = [
    { id: "aa-clean", label: "CLEAN", active: errMode === 0, color: PAL.emerald, onClick: () => runAction("adsb_ais", 1, 0) },
    { id: "aa-e1", label: "1-BIT ERR", active: errMode === 1, color: PAL.gold, onClick: () => runAction("adsb_ais", 1, 1) },
    { id: "aa-e2", label: "2-BIT FAULT", active: errMode === 2, color: PAL.fault, onClick: () => runAction("adsb_ais", 1, 2) },
    { id: "aa-red", label: redact ? "REDACTED ON" : "UNREDACTED", active: redact, color: PAL.gold, onClick: () => runAction("adsb_ais", 2, 0) },
    { id: "aa-rec", label: oddNew ? "CPR ODD" : "CPR EVEN", active: oddNew, color: PAL.cyan, onClick: () => runAction("adsb_ais", 4, 0) },
    { id: "aa-cor", label: "NEXT SECTOR", active: false, color: PAL.cyan, onClick: () => runAction("adsb_ais", 3, 0) },
  ];
  layoutAndDrawDeck(dk, 2, "ADS-B / AIS PPI", "CRC-24 · FRAMING ONLY", PAL.gold, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// MODE 3: RF CHANNEL — PDP IMPULSE TAPS, DOPPLER SPECTRUM & BER WATERFALL
// =========================================================================
function renderMode3Scope(sc) {
  const u = gU32();
  const f = gF32();
  const freqMhz = f[G.CH_FREQ_MHZ];
  const distKm = f[G.CH_DIST_KM];
  const rain = f[G.CH_RAIN];
  const kFact = f[G.CH_K_FACT];
  const obsM = f[G.CH_OBS_M];
  const clrOk = u[G.CH_CLR_OK] !== 0;
  const closed = u[G.CH_CLOSED] !== 0;
  const snrDb = f[G.CH_SNR_DB];

  const freqTxt = freqMhz >= 1000 ? `${(freqMhz / 1000).toFixed(2)} GHz` : `${freqMhz.toFixed(0)} MHz`;
  drawScopeHeader(
    sc,
    "RF CHANNEL — PDP MULTIPATH TAPS, DOPPLER SPECTRUM & BER vs Eb/N0",
    "RF CHANNEL",
    PAL.cyan,
    `${freqTxt} · ${distKm.toFixed(1)} km · K=${kFact.toFixed(1)} · RAIN ${Math.round(rain)} mm/h`,
    closed ? `LINK CLOSED (+${f[G.CH_MARGIN].toFixed(1)} dB)` : `MARGIN FAIL (${f[G.CH_MARGIN].toFixed(1)} dB)`,
    closed ? PAL.emerald : PAL.fault
  );

  const compact = W < 700;
  const innerX = sc.x + 12;
  const innerY = sc.y + 38;
  const innerW = sc.w - 24;
  const innerH = sc.h - 48;
  const gap = 8;

  const topH = Math.floor(innerH * 0.50);
  const botH = innerH - topH - gap;
  const topLeftW = compact ? innerW : Math.floor(innerW * 0.54);
  const topRightW = innerW - topLeftW - gap;

  // 1. Top-Left: Power Delay Profile (PDP) Multipath Taps + Fresnel Clearance Inset
  drawSubWell(
    innerX, innerY, topLeftW, topH,
    `POWER DELAY PROFILE (PDP) TAPS & 1ST FRESNEL CLEARANCE`,
    clrOk ? `60% FRESNEL CLEAR (${obsM.toFixed(0)}m)` : `OBSTRUCTED (${obsM.toFixed(0)}m < ${f[G.CH_FRES_60].toFixed(1)}m)`,
    clrOk ? PAL.emerald : PAL.fault
  );

  const env = gF32At(OFF.CH_ENV, 64);
  const fres = gF32At(OFF.CH_FRES, 64);
  const px = innerX + 36;
  const py = innerY + 24;
  const pw = topLeftW - 48;
  const ph = topH - 42;
  drawPrecisionGraticule(ctx, px, py, pw, ph, 8, 4);

  // Subtle Fresnel ellipsoid background silhouette showing geometric LOS health
  const r1Max = Math.max(1, f[G.CH_FRES_R1]);
  const fLosY = py + ph * 0.34;
  const fScale = (ph * 0.24) / r1Max;
  ctx.save();
  ctx.fillStyle = clrOk ? "rgba(156, 203, 219, 0.07)" : "rgba(255, 90, 114, 0.09)";
  ctx.beginPath();
  for (let i = 0; i < 64; i++) {
    const x = px + (i / 63) * pw;
    const y = fLosY - fres[i] * fScale;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = 63; i >= 0; i--) {
    ctx.lineTo(px + (i / 63) * pw, fLosY + fres[i] * fScale);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = hexAlpha(clrOk ? PAL.cyan : PAL.fault, 0.30);
  ctx.lineWidth = 1;
  ctx.stroke();

  // Mid-path obstacle peak marker
  const obsY = clamp(fLosY + obsM * fScale, py + 8, py + ph - 4);
  ctx.strokeStyle = clrOk ? PAL.emerald : PAL.fault;
  ctx.beginPath();
  ctx.moveTo(px + pw * 0.5 - 16, py + ph);
  ctx.lineTo(px + pw * 0.5, obsY);
  ctx.lineTo(px + pw * 0.5 + 16, py + ph);
  ctx.stroke();

  // 10 Multipath PDP Impulse Taps (tap 0 = specular LOS scaled by Rician K, taps 1..9 = diffuse multipath)
  const tapCount = 10;
  const losPowDb = kFact < 0.1 ? -4.5 : 0;
  const nlosScale = 1 / (1 + kFact * 0.45);
  const envPts = [];
  for (let t = 0; t < tapCount; t++) {
    const tx = px + ((t + 0.6) / (tapCount + 0.6)) * pw;
    const envSample = env[(t * 6) & 63];
    const tapDb = t === 0
      ? losPowDb
      : clamp(-3.2 * t - (1 - nlosScale) * 14 + (envSample - 1.0) * 6.5 - (clrOk ? 0 : 4.5), -38, -2);
    const ty = py + clamp((-tapDb) / 40, 0, 1) * ph;
    envPts.push([tx, ty]);
    const tapCol = t === 0 ? PAL.emerald : PAL.cyan;
    ctx.strokeStyle = tapCol;
    ctx.shadowColor = tapCol;
    ctx.shadowBlur = 0;
    ctx.lineWidth = t === 0 ? 3.0 : 2.0;
    ctx.beginPath();
    ctx.moveTo(tx, py + ph);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(tx, ty, t === 0 ? 3.4 : 2.3, 0, Math.PI * 2);
    ctx.fill();

    if (t === 0 || t === 2 || t === 5) {
      snapCandidates.push({ x: tx, y: ty, label: `TAP ${t} (${(t * 0.45).toFixed(2)} µs) · ${tapDb.toFixed(1)} dB` });
    }
  }
  // Dashed exponential PDP decay envelope
  ctx.strokeStyle = hexAlpha(PAL.gold, 0.45);
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  envPts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = '500 8.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.fillText("0dB", px - 5, py + 6);
  ctx.fillText("-20", px - 5, py + ph * 0.5);
  ctx.fillText("-40", px - 5, py + ph);
  ctx.textAlign = "center";
  ctx.fillText("0 µs (LOS)", px + 26, py + ph + 11);
  ctx.fillText("DELAY τ → 4.5 µs", px + pw - 52, py + ph + 11);
  ctx.restore();

  // 2. Top-Right (Desktop): Jakes Doppler Spectrum + Rician/Rayleigh Fading Envelope
  if (!compact) {
    const dx = innerX + topLeftW + gap;
    drawSubWell(
      dx, innerY, topRightW, topH,
      `DOPPLER SPECTRUM & FADING (${kFact < 0.1 ? "RAYLEIGH" : `RICIAN K=${kFact.toFixed(1)}`})`,
      `MEAN ${f[G.CH_ENV_MEAN].toFixed(2)} · VAR ${f[G.CH_ENV_VAR].toFixed(3)}`,
      kFact < 0.1 ? PAL.fault : PAL.emerald
    );
    const gx2 = dx + 14;
    const gy2 = innerY + 24;
    const gw2 = topRightW - 28;
    const gh2 = Math.floor((topH - 42) * 0.54);
    drawPrecisionGraticule(ctx, gx2, gy2, gw2, gh2, 6, 3);

    // Classic Jakes U-shaped Doppler PSD + LOS delta spike proportional to Rician K
    const dopPts = [];
    for (let i = 0; i < 64; i++) {
      const uNorm = (i / 63) * 2 - 1; // -1..+1 f/fd
      const clampedU = clamp(Math.abs(uNorm), 0, 0.94);
      const jakes = 1 / Math.sqrt(Math.max(0.08, 1 - clampedU * clampedU));
      const losSpike = Math.exp(-Math.pow((uNorm - 0.18) * 14, 2)) * kFact * 0.55;
      const val = clamp((jakes * (1 / (1 + kFact * 0.2)) + losSpike) / (3.8 + kFact * 0.4), 0.04, 0.96);
      dopPts.push([gx2 + (i / 63) * gw2, gy2 + gh2 - val * gh2]);
    }
    drawPhosphorTrace(ctx, dopPts, { color: PAL.cyan, coreColor: "#f3f2eb", width: 1.7, bloom: 10, fillBottomY: gy2 + gh2 });

    // Below Doppler: Live WASM Fading Envelope |h[n]|
    const ey2 = gy2 + gh2 + 16;
    const eh2 = Math.max(28, innerY + topH - ey2 - 12);
    const fPts = [];
    for (let i = 0; i < 64; i++) {
      fPts.push([gx2 + (i / 63) * gw2, ey2 + eh2 - clamp(env[i] / 2.4, 0, 1) * eh2]);
    }
    drawPhosphorTrace(ctx, fPts, { color: kFact < 0.1 ? PAL.fault : PAL.emerald, coreColor: "#e8fff5", width: 1.6, bloom: 8 });
    ctx.save();
    ctx.font = '500 8px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText("JAKES DOPPLER PSD (-fd .. +fd)", gx2 + 4, gy2 + 10);
    ctx.fillText("FADING ENVELOPE |h[n]|", gx2 + 4, ey2 + 2);
    ctx.restore();
  }

  // 3. Bottom-Left: BER vs Eb/N0 Phosphor Waterfall Curve
  const by = innerY + topH + gap;
  const botLeftW = compact ? innerW : Math.floor(innerW * 0.52);
  drawSubWell(innerX, by, botLeftW, botH, "BER vs Eb/N0 PHOSPHOR WATERFALL CURVE", `LIVE SNR ${snrDb.toFixed(1)} dB`, PAL.gold);

  const bx = innerX + 38;
  const bby = by + 24;
  const bw = botLeftW - 50;
  const bh = Math.max(36, botH - 42);
  drawPrecisionGraticule(ctx, bx, bby, bw, bh, 6, 6);

  const ebMin = 0, ebMax = 24;
  const berToY = (ber) => {
    const logB = clamp(Math.log10(Math.max(1e-6, ber)), -6, 0);
    return bby + ((-logB) / 6) * bh;
  };
  const ricianBer = (ebLin, k) => {
    // Smooth Gauss-Hermite / MGF Rician QPSK BER approximation (exact at K=0 Rayleigh and K->inf AWGN)
    const denom = 1 + k + ebLin;
    const expArg = -(k * ebLin) / Math.max(1e-6, denom);
    const ray = 0.5 * (1 - Math.sqrt(ebLin / (ebLin + 1)));
    const awgn = 0.5 * erfcApprox(Math.sqrt(ebLin));
    const mgf = 0.5 * ((1 + k) / denom) * Math.exp(expArg);
    return k < 0.05 ? ray : Math.max(awgn, Math.min(ray, mgf));
  };
  const awgnPts = [];
  const qamPts = [];
  const fadePts = [];
  for (let i = 0; i <= 60; i++) {
    const ebDb = ebMin + (i / 60) * (ebMax - ebMin);
    const lin = Math.pow(10, ebDb / 10);
    const x = bx + (i / 60) * bw;
    const berQpsk = 0.5 * erfcApprox(Math.sqrt(lin));
    const ber16Qam = 0.375 * erfcApprox(Math.sqrt(0.4 * lin));
    const berFade = ricianBer(lin, kFact);
    if (berQpsk >= 0.8e-6) awgnPts.push([x, berToY(berQpsk)]);
    if (ber16Qam >= 0.8e-6) qamPts.push([x, berToY(ber16Qam)]);
    if (berFade >= 0.8e-6) fadePts.push([x, berToY(berFade)]);
  }
  drawPhosphorTrace(ctx, awgnPts, { color: PAL.emerald, coreColor: "#f3f2eb", width: 1.6, bloom: 9 });
  drawPhosphorTrace(ctx, qamPts, { color: PAL.cyan, coreColor: "#f3f2eb", width: 1.5, bloom: 8 });
  drawPhosphorTrace(ctx, fadePts, { color: PAL.gold, coreColor: "#fff8de", width: 1.8, bloom: 11 });

  // Live operating point marker on fading BER curve
  const opEb = clamp(snrDb * 0.65, ebMin, ebMax);
  const opLin = Math.pow(10, opEb / 10);
  const opBer = ricianBer(opLin, kFact);
  const opX = bx + ((opEb - ebMin) / (ebMax - ebMin)) * bw;
  const opY = berToY(opBer);
  ctx.save();
  ctx.beginPath();
  ctx.arc(opX, opY, 5.2, 0, Math.PI * 2);
  ctx.fillStyle = PAL.gold;
  ctx.shadowColor = PAL.gold;
  ctx.shadowBlur = 0;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.font = '600 8.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.fillText("1e-0", bx - 5, bby + 5);
  ctx.fillText("1e-3", bx - 5, bby + bh * 0.5);
  ctx.fillText("1e-6", bx - 5, bby + bh);
  ctx.textAlign = "center";
  ctx.fillText("0 dB", bx + 12, bby + bh + 11);
  ctx.fillText("12 dB Eb/N0", bx + bw * 0.5, bby + bh + 11);
  ctx.fillText("24 dB", bx + bw - 14, bby + bh + 11);
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.emerald; ctx.fillText("QPSK AWGN", bx + 6, bby + 11);
  ctx.fillStyle = PAL.cyan; ctx.fillText("16-QAM", bx + 68, bby + 11);
  ctx.fillStyle = PAL.gold; ctx.fillText(`RICIAN K=${kFact.toFixed(1)}`, bx + 116, bby + 11);
  ctx.restore();
  snapCandidates.push({ x: opX, y: opY, label: `OP POINT Eb/N0 ${opEb.toFixed(1)} dB · BER ${opBer.toExponential(1)}` });

  // 4. Bottom-Right (Desktop): Path Loss vs Distance (FSPL vs Two-Ray)
  if (!compact) {
    const px2 = innerX + botLeftW + gap;
    const pw2 = innerW - botLeftW - gap;
    drawSubWell(px2, by, pw2, botH, "PATH LOSS vs DISTANCE (FRIIS FSPL vs TWO-RAY)", `FSPL ${f[G.CH_FSPL_DB].toFixed(1)} dB · CAP ${f[G.CH_CAP_MBPS].toFixed(1)} Mbps`, PAL.cyan);
    const gx3 = px2 + 38;
    const gy3 = by + 24;
    const gw3 = pw2 - 50;
    const gh3 = bh;
    drawPrecisionGraticule(ctx, gx3, gy3, gw3, gh3, 6, 4);

    const fsplArr = gF32At(OFF.CH_FSPL, 64);
    const twoArr = gF32At(OFF.CH_2RAY, 64);
    const fsplPts = [], twoPts = [];
    for (let i = 0; i < 64; i++) {
      const x = gx3 + (i / 63) * gw3;
      fsplPts.push([x, gy3 + gh3 - clamp((fsplArr[i] - 60) / 120, 0, 1) * gh3]);
      twoPts.push([x, gy3 + gh3 - clamp((twoArr[i] - 60) / 120, 0, 1) * gh3]);
    }
    drawPhosphorTrace(ctx, fsplPts, { color: PAL.cyan, coreColor: "#f3f2eb", width: 1.7, bloom: 9 });
    drawPhosphorTrace(ctx, twoPts, { color: PAL.gold, coreColor: "#fff5d4", width: 1.7, bloom: 9 });

    ctx.save();
    ctx.font = '500 8.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "right";
    ctx.fillText("180dB", gx3 - 5, gy3 + 5);
    ctx.fillText("120dB", gx3 - 5, gy3 + gh3 * 0.5);
    ctx.fillText("60dB", gx3 - 5, gy3 + gh3);
    ctx.textAlign = "center";
    ctx.fillText("0.2 km", gx3 + 16, gy3 + gh3 + 11);
    ctx.fillText(`${(distKm * 0.5).toFixed(1)} km`, gx3 + gw3 * 0.5, gy3 + gh3 + 11);
    ctx.fillText(`${distKm.toFixed(1)} km`, gx3 + gw3 - 18, gy3 + gh3 + 11);
    ctx.textAlign = "left";
    ctx.fillStyle = PAL.cyan; ctx.fillText("FRIIS FSPL", gx3 + 8, gy3 + 11);
    ctx.fillStyle = PAL.gold; ctx.fillText("TWO-RAY", gx3 + 74, gy3 + 11);
    ctx.restore();
  }

  return { freqMhz, distKm, rain, kFact, obsM, clrOk };
}

function renderMode3Deck(dk, { freqMhz, distKm, rain, kFact, obsM, clrOk }, dt) {
  const knobSpecs = [
    {
      id: "ch_freq_mhz", label: "CARRIER FREQ", shortLabel: "FREQ", large: true,
      min: 100, max: 30000, step: 100, def: 5800, value: freqMhz, color: PAL.cyan,
      format: (v) => (v >= 1000 ? `${(v / 1000).toFixed(2)}GHz` : `${Math.round(v)}MHz`),
      apply: (v) => setParam(30, v),
    },
    {
      id: "ch_k_fact", label: "RICIAN K", shortLabel: "K-FACT",
      min: 0, max: 20, step: 0.5, def: 6, value: kFact, color: PAL.emerald,
      format: (v) => (v < 0.1 ? "RAYL 0" : `K=${v.toFixed(1)}`),
      apply: (v) => setParam(33, v),
    },
    {
      id: "ch_dist_km", label: "PATH DIST", shortLabel: "DIST",
      min: 0.5, max: 100, step: 0.5, def: 12, value: distKm, color: PAL.gold,
      format: (v) => `${v.toFixed(1)} km`,
      apply: (v) => setParam(31, v),
    },
    {
      id: "ch_rain", label: "RAIN RATE", shortLabel: "RAIN",
      min: 0, max: 100, step: 1, def: 12, value: rain, color: "#9ccbdb",
      format: (v) => `${Math.round(v)} mm/h`,
      apply: (v) => setParam(32, v),
    },
    {
      id: "ch_obs_m", label: "CLEARANCE", shortLabel: "OBS M",
      min: 0, max: 80, step: 1, def: 14, value: obsM, color: clrOk ? PAL.emerald : PAL.fault,
      format: (v) => `${Math.round(v)} m`,
      apply: (v) => setParam(34, v),
    },
  ];
  const switchSpecs = [
    { id: "ch-b1", label: "1090 MHz", active: Math.abs(freqMhz - 1090) < 20, color: PAL.cyan, onClick: () => runAction("rf_channel", 1, 1) },
    { id: "ch-b3", label: "5.8 GHz", active: Math.abs(freqMhz - 5800) < 100, color: PAL.cyan, onClick: () => runAction("rf_channel", 1, 3) },
    { id: "ch-b5", label: "28G Ka", active: freqMhz >= 27000, color: PAL.cyan, onClick: () => runAction("rf_channel", 1, 5) },
    { id: "ch-storm", label: rain >= 40 ? "STORM ON" : "STORM", active: rain >= 40, color: PAL.gold, onClick: () => runAction("rf_channel", 2, 0) },
    { id: "ch-fade", label: kFact < 0.5 ? "RAYLEIGH" : "RICIAN", active: kFact < 0.5, color: PAL.emerald, onClick: () => runAction("rf_channel", 3, 0) },
    { id: "ch-obs", label: clrOk ? "OBSTRUCT" : "CLEAR LOS", active: !clrOk, color: PAL.fault, onClick: () => runAction("rf_channel", 4, 0) },
  ];
  layoutAndDrawDeck(dk, 3, "RF CHANNEL", "FRIIS · ITU P.838", PAL.cyan, knobSpecs, switchSpecs, dt);
}

// ---- Master Frame Renderer ----
function render(dt = 0.016) {
  if (!ctx || !wasm) return;
  computeLayout();
  const mode = wasm.get_mode();
  currentMode = mode;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1. Anodized phosphor-slate chassis bed with cursor-reactive directional sheen
  paintAnodizedSurface(ctx, W, H, PAL, lightPos.x, lightPos.y);

  // Micro-machined horizontal anodized chassis lines
  ctx.save();
  ctx.fillStyle = "rgba(120, 210, 240, 0.012)";
  for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 1);
  ctx.restore();

  // 2. Full-focus primary optical glass well (~75% viewport)
  const sc = layout.scope;
  const dk = layout.deck;
  drawGlassWell(ctx, sc.x, sc.y, sc.w, sc.h, 14, PAL, STAGE_GLOWS[mode]);
  drawCornerReticles(sc, STAGE_GLOWS[mode]);

  // 3. Stage scope clipped with StageTransition optical wipe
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
  if (mode === 0) stageState = renderMode0Scope(sc, dt);
  else if (mode === 1) stageState = renderMode1Scope(sc);
  else if (mode === 2) stageState = renderMode2Scope(sc, dt);
  else stageState = renderMode3Scope(sc);

  // 4. Interactive MagneticCrosshair2D inside optical scope
  const inScope = ptr.inside && !ptr.dragKnob &&
    ptr.x >= sc.x && ptr.x <= sc.x + sc.w && ptr.y >= sc.y && ptr.y <= sc.y + sc.h;
  crosshair.visible = inScope;
  if (inScope) {
    crosshair.update(ptr.x, ptr.y, snapCandidates, 28, dt);
    if (!crosshair.snapped && scopeReadoutFn) {
      crosshair.label = scopeReadoutFn(ptr.x, ptr.y);
    }
    const chColor = mode === 0 ? PAL.emerald : mode === 1 ? PAL.cyan : mode === 2 ? PAL.gold : PAL.cyan;
    crosshair.draw(ctx, sc, chColor);
  }
  ctx.restore();

  if (transition.active) {
    const gx = sc.x + sc.w * wipe;
    const glow = transition.edgeGlow;
    ctx.save();
    const grad = ctx.createLinearGradient(gx - 38, 0, gx + 10, 0);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.8, hexAlpha(PAL.emerald, 0.36 * glow));
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(gx - 38, sc.y + 2, 48, sc.h - 4);
    ctx.restore();
  }

  // 5. Bottom Tactile Hardware Encoder Deck
  if (mode === 0) renderMode0Deck(dk, stageState, dt);
  else if (mode === 1) renderMode1Deck(dk, stageState, dt);
  else if (mode === 2) renderMode2Deck(dk, stageState, dt);
  else renderMode3Deck(dk, stageState, dt);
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
  const st = k.step || 0.01;
  return Number((Math.round(clamped / st) * st).toFixed(4));
}

function applyKnobValue(k, nextVal) {
  const q = quantizeKnob(k, nextVal);
  if (Math.abs(q - k.value) < 1e-6) return;
  k.apply(q);
  k.value = q;
  const norm = clamp((q - k.min) / Math.max(1e-6, k.max - k.min), 0, 1);
  const tickBucket = Math.round(norm * (k.discrete ? Math.min(24, k.max - k.min) : 24));
  if (tickBucket !== ptr.lastTickStep) {
    ptr.lastTickStep = tickBucket;
    audio.sculptPing(norm, 0.7);
  }
  syncDom();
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

  $("btn-sound")?.addEventListener("click", () => { audio.toggle(); syncDom(); });
  $("btn-run")?.addEventListener("click", () => dispatch("toggle_run"));
  $("btn-reset")?.addEventListener("click", () => dispatch("reset"));

  window.addEventListener("keydown", (e) => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key >= "1" && e.key <= "4") { setMode(Number(e.key) - 1); }
    else if (e.code === "Space") { e.preventDefault(); dispatch("toggle_run"); }
    else if (e.key === "r" || e.key === "R") { dispatch("reset"); }
    else if (e.key === "m" || e.key === "M") { audio.toggle(); syncDom(); }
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
      syncDom();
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
      const sensitivity = (e.shiftKey ? 0.15 : 1.0) / (k.discrete ? 64 : 150);
      applyKnobValue(k, ptr.dragStartVal + dy * sensitivity * (k.max - k.min));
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

// ---- Animation Loop ----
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

// ---- Synchronous Global Bridge (Safe Before WASM Resolves) ----
const api = {
  snapshot, getState: snapshot, call: callMcp, callMcp, callTool,
  setMode, setParam, step, runAction, dispatch, setReducedMotion, attachWasm,
  exports: null,
};
if (typeof window !== "undefined") window.__bloodmagic = api;

async function boot() {
  const qs = new URLSearchParams(window.location.search);
  const urlMode = qs.get("mode");
  if (urlMode !== null && /^[0-3]$/.test(urlMode)) {
    currentMode = Number(urlMode);
    syncTabButtons(currentMode);
  }
  const prefersReduced = qs.has("reduced")
    ? qs.get("reduced") === "1"
    : (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  if (prefersReduced) setReducedMotion(true);

  resize();
  bindEvents();

  try {
    const resp = await fetch("web_sigint_sdr.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    attachWasm(await resp.arrayBuffer());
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
