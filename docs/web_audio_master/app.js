// SPDX-License-Identifier: MIT
// Broadcast Audio Mastering & Voice DSP Console — Zero-Import Blood WASM #67
// Pure 2D/2.5D tactile mastering instrument built lib-first on ../shared/{tactile_2d, motion_fx, lumen_hud, tactile_audio}.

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

const MODES = ["audio_lufs", "audio_denoise", "audio_reverb", "audio_codec_pcm"];
const STAGE_GLOWS = ["rgba(156, 203, 219,0.44)", "rgba(155, 216, 178,0.44)", "rgba(255, 113, 61,0.48)", "rgba(255,190,85,0.44)"];
const LUFS_TARGETS = ["EBU R128 (-23)", "Streaming (-14)", "VoiceAssistant (-16)"];
const LUFS_TARGET_SHORT = ["-23 R128", "-14 STRM", "-16 VOX"];
const LUFS_SOURCES = ["Broadcast Voice", "Hot Pop +ISP", "Quiet Dialogue", "Dynamic Orchestral"];
const LUFS_SOURCE_SHORT = ["VOICE", "HOT POP", "DIALOG", "ORCH"];
const DENOISE_PRESETS = ["PODCAST", "SIBILANT", "VINYL", "CAFE"];
const REVERB_PRESETS = ["Room", "Plate", "Hall", "Cathedral", "StudioBooth"];
const REVERB_SHORT = ["ROOM", "PLATE", "HALL", "CATH", "BOOTH"];
const WALL_NAMES = ["Left", "Right", "Front", "Back", "Floor", "Ceiling"];
const CONTAINERS = ["BWF (RIFF/WAVE+bext)", "RF64 (EBU ds64)", "AIFF (FORM/SSND)"];
const CONTAINER_SHORT = ["BWF", "RF64", "AIFF"];
const CODEC_SIGNALS = ["VOCAL", "1kHz CAL", "CHIRP"];

const OFF = {
  L_HIST: 1024, L_WAVE: 1280, L_SNAP: 16384,
  D_RAW: 2048, D_CLEAN: 3072, D_GAIN: 4096, D_PSD: 4224, D_GR: 4352, D_CLICKS: 4608, D_SNAP: 17408,
  R_EDC: 5120, R_IR: 5632, R_TAPS: 6144, R_FDN: 6400, R_SNAP: 18432,
  C_PCM: 11264, C_DEC: 11776, C_ULAW_DEC: 12288, C_ADPCM_DEC: 12800,
  C_CONT: 13312, C_BFLC: 14336, C_ADPCM: 15360, C_SNAP: 19456,
};

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5, MCP_CMDS: 6, MCP_CODE: 7,
  L_TARGET: 16, L_SOURCE: 17, L_NORM_ON: 18, L_SOFT_TRIM: 19, L_TRIM_DB: 20,
  L_MOMENTARY: 21, L_SHORT_TERM: 22, L_INTEGRATED: 23, L_LRA: 24,
  L_SAMPLE_PEAK: 25, L_TRUE_PEAK: 26, L_PLR: 27, L_TARGET_LUFS: 28, L_CEILING_DBTP: 29,
  L_APPLIED_GAIN: 30, L_PEAK_LIMITED: 31, L_COMPLIANT: 32, L_CEILING_OK: 33,
  L_RAW_INTEG: 34, L_RAW_TP: 35, L_SNAP_LEN: 36, L_SNAP_HASH: 37, L_EVALS: 38,
  D_PRESET: 40, D_EN_DENOISE: 41, D_EN_DEESS: 42, D_EN_DECLICK: 43,
  D_OVERSUB: 44, D_DEESS_THR: 45, D_CLICK_SIGMA: 46,
  D_SNR_BEFORE: 47, D_SNR_AFTER: 48, D_SNR_GAIN: 49, D_NOISE_FLOOR: 50,
  D_DEESS_MAX_GR: 51, D_DEESS_MEAN_GR: 52, D_SIB_FRAMES: 53,
  D_CLICKS_INJ: 54, D_CLICKS_REP: 55, D_REP_SAMPLES: 56, D_MAX_CLICK_RED: 57,
  D_SNAP_LEN: 58, D_SNAP_HASH: 59, D_EVALS: 60,
  R_PRESET: 64, R_RT60_SET: 65, R_DAMP_SET: 66, R_WET: 67, R_PREDELAY: 68, R_ER_MIX: 69,
  R_ROOM_W: 70, R_ROOM_D: 71, R_ROOM_H: 72, R_ABSORB: 73,
  R_T20: 74, R_T30: 75, R_EDT: 76, R_MEAS_RT60: 77, R_CORR: 78, R_DAMP_POLE: 79,
  R_PING_PHASE: 80, R_SNAP_LEN: 81, R_SNAP_HASH: 82, R_EVALS: 83,
  C_CONTAINER: 88, C_SIGNAL: 89, C_TAMPER: 90, C_SAMPLE_CNT: 91, C_RAW_BYTES: 92,
  C_CONT_BYTES: 93, C_CONT_OK: 94, C_ULAW_BYTES: 95, C_ULAW_SNR: 96,
  C_ALAW_BYTES: 97, C_ALAW_SNR: 98, C_ADPCM_BYTES: 99, C_ADPCM_SNR: 100,
  C_BFLC_BYTES: 101, C_BFLC_ORDER: 102, C_BFLC_RICE_K: 103, C_BFLC_RATIO: 104,
  C_CRC_EXP: 105, C_CRC_ACT: 106, C_CRC_OK: 107, C_BIT_EXACT: 108,
  C_MAX_ERR: 109, C_ERR_KIND: 110, C_TAMPER_POS: 111, C_SNAP_LEN: 112, C_SNAP_HASH: 113, C_EVALS: 114,
};

const PARAM_IDS = {
  lufs_target: 0, lufs_source: 1, lufs_norm: 2, lufs_soft_trim: 3, lufs_trim_db: 4,
  denoise_preset: 10, denoise_enable: 11, deesser_enable: 12, declick_enable: 13,
  denoise_oversub: 14, deesser_threshold: 15, declick_sigma: 16,
  reverb_preset: 20, reverb_rt60: 21, reverb_damping: 22, reverb_wet: 23, reverb_predelay: 24, reverb_er_mix: 25,
  codec_container: 30, codec_signal: 31, codec_tamper: 32,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Broadcast Audio Mastering Studio snapshot across all 4 Wave CV libraries.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Switch active mode (audio_lufs|audio_denoise|audio_reverb|audio_codec_pcm or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
  { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
  { name: "lufs_action", description: "Run LUFS action (1=normalize, 2=bypass, 3=set_target(0..2), 4=toggle_soft_trim, 5=set_source(0..3)).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "denoise_action", description: "Run Voice Restoration action (1=toggle_wiener, 2=toggle_deesser, 3=toggle_declick, 4=all_on, 5=bypass_all, 6=set_preset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "reverb_action", description: "Run 8x8 FDN Reverb action (1=load_preset(0..4), 2=fire_impulse_ping, 3=next_preset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "codec_action", description: "Run Broadcast Codec action (1=set_container(0..2), 2=toggle_crc16_tamper, 3=set_signal(0..2), 4=restore_clean).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "step", description: "Advance studio clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
  { name: "reset", description: "Reset studio to seed defaults.", inputSchema: { type: "object", properties: {} } },
];

const MONO_XS = '500 9.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';
const MONO_SM = '500 10.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';
const MONO_MD = '600 11.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';
const SANS_TAG = '600 10px -apple-system, BlinkMacSystemFont, "SF Pro Display", Inter, system-ui, sans-serif';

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
let edges = "square";
let reducedMotion = false;
let currentMode = 0;

const audio = new TactileAudioEngine();
const sheen = bindCursorSheen();
const transition = new StageTransition();
const crosshair = new MagneticCrosshair2D();
let lightPos = { x: 0.5, y: 0.3 };

// Spring-smoothed meter ballistics (5 LUFS columns) and rotary knob needles
const lufsMeterSprings = Array.from({ length: 5 }, () => new SpringValue(-48, SPRING_PRESETS.snappy));
const knobSprings = new Map();
function getKnobSpring(key, initVal) {
  let s = knobSprings.get(key);
  if (!s) {
    s = new SpringValue(initVal, SPRING_PRESETS.tactile);
    knobSprings.set(key, s);
  }
  return s;
}

// Kinetic tabular counters in the bottom telemetry ribbon
const counters = [
  new KineticCounter($("m0-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m1-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m2-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m3-v"), { preset: SPRING_PRESETS.snappy }),
];
let lastCounterMode = -1;

// Interactive hardware geometry populated on each layout/render
let layout = { scope: { x: 20, y: 74, w: 1240, h: 520 }, deck: { x: 20, y: 608, w: 1240, h: 126 } };
let hitKnobs = [];
let hitSwitches = [];
let snapCandidates = [];
let scopeReadoutFn = null;

// Pointer state
const ptr = {
  x: -999, y: -999, inside: false,
  hoverKnob: null, hoverSwitch: null,
  dragKnob: null, dragStartY: 0, dragStartVal: 0, lastClickId: null, lastClickMs: 0,
  lastTickStep: -999,
};

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
function hex16(h) { return "0x" + ((h >>> 0) & 0xffff).toString(16).toUpperCase().padStart(4, "0"); }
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
function hexSpaced(off, n) {
  const arr = new Uint8Array(memory.buffer, basePtr + off, n);
  let out = "";
  for (let i = 0; i < arr.length; i++) out += (i ? " " : "") + arr[i].toString(16).toUpperCase().padStart(2, "0");
  return out;
}
function utf8Slice(off, len) {
  if (!len) return "";
  const bytes = new Uint8Array(memory.buffer, basePtr + off, len);
  return new TextDecoder("utf-8").decode(bytes);
}
function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
function u32(off, n) { return Array.from(new Uint32Array(memory.buffer, basePtr + off, n)); }
function i32(off, n) { return Array.from(new Int32Array(memory.buffer, basePtr + off, n)); }
function f32(off, n) { return Array.from(new Float32Array(memory.buffer, basePtr + off, n)); }
function setText(id, text) { const el = $(id); if (el) el.textContent = text; }

// ---- WASM State Readers (exact parity with audio_master_studio.wasm) ----
function readLufs() {
  const g = gU32(); const f = gF32();
  return {
    targetId: g[G.L_TARGET],
    targetLabel: LUFS_TARGETS[g[G.L_TARGET]] || LUFS_TARGETS[0],
    sourceId: g[G.L_SOURCE],
    sourceLabel: LUFS_SOURCES[g[G.L_SOURCE]] || LUFS_SOURCES[0],
    normalized: g[G.L_NORM_ON] !== 0,
    softPeakTrim: g[G.L_SOFT_TRIM] !== 0,
    trimDb: +f[G.L_TRIM_DB].toFixed(1),
    momentaryLufs: +f[G.L_MOMENTARY].toFixed(2),
    shortTermLufs: +f[G.L_SHORT_TERM].toFixed(2),
    integratedLufs: +f[G.L_INTEGRATED].toFixed(2),
    lraLu: +f[G.L_LRA].toFixed(2),
    samplePeakDbfs: +f[G.L_SAMPLE_PEAK].toFixed(2),
    truePeakDbtp: +f[G.L_TRUE_PEAK].toFixed(2),
    plrLu: +f[G.L_PLR].toFixed(2),
    targetLufs: +f[G.L_TARGET_LUFS].toFixed(1),
    ceilingDbtp: +f[G.L_CEILING_DBTP].toFixed(1),
    appliedGainDb: +f[G.L_APPLIED_GAIN].toFixed(2),
    peakLimited: g[G.L_PEAK_LIMITED] !== 0,
    ceilingOk: g[G.L_CEILING_OK] !== 0,
    compliant: g[G.L_COMPLIANT] !== 0,
    rawIntegratedLufs: +f[G.L_RAW_INTEG].toFixed(2),
    rawTruePeakDbtp: +f[G.L_RAW_TP].toFixed(2),
    history: f32(OFF.L_HIST, 64),
    wave: f32(OFF.L_WAVE, 128),
    snapshotJson: utf8Slice(OFF.L_SNAP, g[G.L_SNAP_LEN]),
    evals: g[G.L_EVALS],
  };
}

function readDenoise() {
  const g = gU32(); const f = gF32();
  const clickRaw = u32(OFF.D_CLICKS, 16);
  const repairedClicks = [];
  for (let i = 0; i < Math.min(8, g[G.D_CLICKS_REP]); i++) {
    repairedClicks.push({ index: clickRaw[i * 2], repaired: clickRaw[i * 2 + 1] !== 0 });
  }
  return {
    preset: g[G.D_PRESET],
    enableDenoise: g[G.D_EN_DENOISE] !== 0,
    enableDeesser: g[G.D_EN_DEESS] !== 0,
    enableDeclick: g[G.D_EN_DECLICK] !== 0,
    oversub: +f[G.D_OVERSUB].toFixed(2),
    deesserThresholdDb: +f[G.D_DEESS_THR].toFixed(1),
    declickSigma: +f[G.D_CLICK_SIGMA].toFixed(1),
    snrBeforeDb: +f[G.D_SNR_BEFORE].toFixed(2),
    snrAfterDb: +f[G.D_SNR_AFTER].toFixed(2),
    snrGainDb: +f[G.D_SNR_GAIN].toFixed(2),
    noiseFloorDb: +f[G.D_NOISE_FLOOR].toFixed(1),
    deesserMaxGrDb: +f[G.D_DEESS_MAX_GR].toFixed(2),
    deesserMeanGrDb: +f[G.D_DEESS_MEAN_GR].toFixed(2),
    sibilantFrames: g[G.D_SIB_FRAMES],
    clicksInjected: g[G.D_CLICKS_INJ],
    clicksRepaired: g[G.D_CLICKS_REP],
    repairedSamples: g[G.D_REP_SAMPLES],
    maxClickReduction: +f[G.D_MAX_CLICK_RED].toFixed(3),
    repairedClicks,
    raw: f32(OFF.D_RAW, 256),
    clean: f32(OFF.D_CLEAN, 256),
    wienerGain: f32(OFF.D_GAIN, 32),
    inputPsd: f32(OFF.D_PSD, 32),
    deesserGr: f32(OFF.D_GR, 64),
    snapshotJson: utf8Slice(OFF.D_SNAP, g[G.D_SNAP_LEN]),
    evals: g[G.D_EVALS],
  };
}

function readReverb() {
  const g = gU32(); const f = gF32();
  const tu = u32(OFF.R_TAPS, 6 * 8);
  const tf = f32(OFF.R_TAPS, 6 * 8);
  const taps = [];
  for (let i = 0; i < 6; i++) {
    const k = i * 8;
    taps.push({
      wallId: tu[k], wall: WALL_NAMES[i],
      distanceM: +tf[k + 1].toFixed(2), delayMs: +tf[k + 2].toFixed(2),
      gain: +tf[k + 3].toFixed(3), pan: +tf[k + 4].toFixed(2),
      gainL: +tf[k + 5].toFixed(3), gainR: +tf[k + 6].toFixed(3),
      delaySamples: tu[k + 7],
    });
  }
  const fu = u32(OFF.R_FDN, 8 * 4);
  const ff = f32(OFF.R_FDN, 8 * 4);
  const channels = [];
  for (let i = 0; i < 8; i++) {
    const k = i * 4;
    channels.push({
      channel: i, delaySamples: fu[k], feedbackGain: +ff[k + 1].toFixed(4),
      energy: +ff[k + 2].toFixed(3), dampPole: +ff[k + 3].toFixed(3),
    });
  }
  return {
    presetId: g[G.R_PRESET],
    preset: REVERB_PRESETS[g[G.R_PRESET]] || "Room",
    rt60SetS: +f[G.R_RT60_SET].toFixed(2),
    hfDamping: +f[G.R_DAMP_SET].toFixed(2),
    wet: +f[G.R_WET].toFixed(2),
    preDelayMs: +f[G.R_PREDELAY].toFixed(1),
    erMix: +f[G.R_ER_MIX].toFixed(2),
    roomDims: {
      widthM: +f[G.R_ROOM_W].toFixed(1),
      depthM: +f[G.R_ROOM_D].toFixed(1),
      heightM: +f[G.R_ROOM_H].toFixed(1),
      absorption: +f[G.R_ABSORB].toFixed(2),
    },
    t20S: +f[G.R_T20].toFixed(2),
    t30S: +f[G.R_T30].toFixed(2),
    edtS: +f[G.R_EDT].toFixed(2),
    measuredRt60S: +f[G.R_MEAS_RT60].toFixed(2),
    interChannelCorr: +f[G.R_CORR].toFixed(3),
    dampPole: +f[G.R_DAMP_POLE].toFixed(3),
    pingPhase: +f[G.R_PING_PHASE].toFixed(3),
    edcDb: f32(OFF.R_EDC, 128),
    irEnergy: f32(OFF.R_IR, 128),
    taps,
    channels,
    snapshotJson: utf8Slice(OFF.R_SNAP, g[G.R_SNAP_LEN]),
    evals: g[G.R_EVALS],
  };
}

function readCodec() {
  const g = gU32(); const f = gF32();
  const bflcLen = g[G.C_BFLC_BYTES];
  const contLen = g[G.C_CONT_BYTES];
  return {
    containerId: g[G.C_CONTAINER],
    container: CONTAINERS[g[G.C_CONTAINER]] || CONTAINERS[0],
    signalId: g[G.C_SIGNAL],
    tamperInjected: g[G.C_TAMPER] !== 0,
    sampleCount: g[G.C_SAMPLE_CNT],
    rawBytes: g[G.C_RAW_BYTES],
    containerBytes: contLen,
    containerOk: g[G.C_CONT_OK] !== 0,
    ulawBytes: g[G.C_ULAW_BYTES],
    ulawSnrDb: +f[G.C_ULAW_SNR].toFixed(2),
    alawBytes: g[G.C_ALAW_BYTES],
    alawSnrDb: +f[G.C_ALAW_SNR].toFixed(2),
    adpcmBytes: g[G.C_ADPCM_BYTES],
    adpcmSnrDb: +f[G.C_ADPCM_SNR].toFixed(2),
    bflcBytes: bflcLen,
    lpcOrder: g[G.C_BFLC_ORDER],
    riceK: g[G.C_BFLC_RICE_K],
    losslessRatio: +f[G.C_BFLC_RATIO].toFixed(3),
    losslessSavingsPct: +((1 - f[G.C_BFLC_RATIO]) * 100).toFixed(1),
    crc16Expected: hex16(g[G.C_CRC_EXP]),
    crc16Actual: hex16(g[G.C_CRC_ACT]),
    crc16Ok: g[G.C_CRC_OK] !== 0,
    bitExact: g[G.C_BIT_EXACT] !== 0,
    maxAbsErr: g[G.C_MAX_ERR],
    errorKind: g[G.C_ERR_KIND] === 1 ? "CrcMismatch" : "None",
    tamperPos: g[G.C_TAMPER_POS],
    containerHeadHex: hexSpaced(OFF.C_CONT, Math.min(36, contLen)),
    bflcHeadHex: hexSpaced(OFF.C_BFLC, Math.min(32, bflcLen)),
    bflcTailHex: bflcLen >= 6 ? hexSpaced(OFF.C_BFLC + bflcLen - 6, 6) : "",
    pcmSrc: i32(OFF.C_PCM, 128),
    pcmDec: i32(OFF.C_DEC, 128),
    pcmAdpcm: i32(OFF.C_ADPCM_DEC, 128),
    snapshotJson: utf8Slice(OFF.C_SNAP, g[G.C_SNAP_LEN]),
    evals: g[G.C_EVALS],
  };
}

function snapshot() {
  if (!wasm) return { ready: false };
  const g = gU32(); const f = gF32();
  const mode = wasm.get_mode();
  return {
    ready: true, studio: "audio_master_studio", milestone: 67,
    mode, modeName: MODES[mode] || "audio_lufs",
    frame: g[G.FRAME], running: g[G.RUN] !== 0, time: +f[G.TIME].toFixed(3),
    hash: hex32(wasm.get_hash()), edges, reducedMotion,
    imports: importCount, exports: exportCount, wasmBytes,
    mcpCommands: g[G.MCP_CMDS], mcpCode: g[G.MCP_CODE],
    audio_lufs: readLufs(), audio_denoise: readDenoise(),
    audio_reverb: readReverb(), audio_codec_pcm: readCodec(),
  };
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
  if (reducedMotion && wasm) wasm.set_run(0);
  syncDom();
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
  syncDom();
  render(0.016);
  return ok;
}

function setMode(m) {
  if (!wasm) return 0;
  const idx = typeof m === "number" ? clamp(Math.round(m), 0, 3) : Math.max(0, MODES.indexOf(String(m || "").toLowerCase()));
  const prev = wasm.get_mode();
  const out = wasm.set_mode(idx);
  currentMode = out;
  if (out !== prev) {
    transition.trigger(reducedMotion);
    audio.modeSwell(out);
  }
  syncDom();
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
  if (domain === "audio_lufs") wasm.lufs_action(act, arg || 0);
  else if (domain === "audio_denoise") wasm.denoise_action(act, arg || 0);
  else if (domain === "audio_reverb") wasm.reverb_action(act, arg || 0);
  else if (domain === "audio_codec_pcm") wasm.codec_action(act, arg || 0);
  syncDom();
  render(0.016);
  return snapshot();
}

function dispatch(action, payload) {
  if (!wasm) return null;
  const g = gU32();
  if (action === "mode") return setMode(Number(payload) || 0), snapshot();
  if (action === "toggle_run") wasm.set_run(g[G.RUN] !== 0 ? 0 : 1);
  else if (action === "run") wasm.set_run(payload ? 1 : 0);
  else if (action === "step") wasm.step_studio(Number(payload) || 0.02);
  else if (action === "reset") {
    const keepMode = wasm.get_mode();
    wasm.init_studio(6700);
    wasm.set_mode(keepMode);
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
    result = { protocolVersion: "2024-11-05", serverInfo: { name: "audio_master_studio", version: "1.0.0" }, capabilities: { tools: {} } };
  } else if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    result = { tools: TOOLS };
  } else if (method === "tools/call") {
    const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
    if (name === "get_state") { wasm.mcp_exec(6, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
    else if (name === "set_mode") {
      const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase());
      wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0);
      transition.trigger(reducedMotion);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    }
    else if (name === "set_param") { const pid = resolveParamId(a.id); const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value)); result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] }; }
    else if (name === "lufs_action") { wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readLufs()) }] }; }
    else if (name === "denoise_action") { wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readDenoise()) }] }; }
    else if (name === "reverb_action") { wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readReverb()) }] }; }
    else if (name === "codec_action") { wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readCodec()) }] }; }
    else if (name === "step") { wasm.mcp_exec(4, 0, Number(a.dt || 0.02)); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
    else if (name === "reset") { wasm.mcp_exec(5, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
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
  basePtr = wasm.get_base_ptr();
  wasm.init_studio(6700);
  return snapshot();
}

// ---- HUD & Kinetic Counter Synchronization ----
function syncDom(instantCounters = false) {
  if (!wasm || typeof document === "undefined") return;
  const g = gU32();
  const mode = wasm.get_mode();
  currentMode = mode;
  const running = g[G.RUN] !== 0;

  const runBtn = $("btn-run");
  if (runBtn) {
    runBtn.textContent = running ? "Pause" : "Play";
    runBtn.classList.toggle("is-on", running);
  }
  const soundBtn = $("btn-sound");
  if (soundBtn) soundBtn.classList.toggle("is-on", audio.enabled);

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

  const instant = instantCounters || lastCounterMode !== mode || reducedMotion;
  lastCounterMode = mode;

  if (mode === 0) {
    const l = readLufs();
    setText("m0-k", "INTEGRATED");
    setText("m1-k", "TRUE PEAK");
    setText("m2-k", "LRA");
    setText("m3-k", "APPLIED");
    counters[0].format = (v) => `${v.toFixed(2)} LUFS`;
    counters[1].format = (v) => `${v.toFixed(2)} dBTP`;
    counters[2].format = (v) => `${v.toFixed(2)} LU`;
    counters[3].format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)} dB`;
    counters[0].set(l.integratedLufs, instant);
    counters[1].set(l.truePeakDbtp, instant);
    counters[2].set(l.lraLu, instant);
    counters[3].set(l.appliedGainDb, instant);
    $("m1-v")?.classList.toggle("ok", l.ceilingOk);
  } else if (mode === 1) {
    const d = readDenoise();
    setText("m0-k", "SNR GAIN");
    setText("m1-k", "SIB MAX GR");
    setText("m2-k", "CLICKS");
    setText("m3-k", "NOISE FLR");
    counters[0].format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)} dB`;
    counters[1].format = (v) => `-${Math.abs(v).toFixed(2)} dB`;
    counters[2].format = (v) => `${Math.round(v)}/${d.clicksInjected}`;
    counters[3].format = (v) => `${v.toFixed(1)} dB`;
    counters[0].set(d.snrGainDb, instant);
    counters[1].set(d.deesserMaxGrDb, instant);
    counters[2].set(d.clicksRepaired, instant);
    counters[3].set(d.noiseFloorDb, instant);
  } else if (mode === 2) {
    const r = readReverb();
    setText("m0-k", "MEAS RT60");
    setText("m1-k", "T30 / EDT");
    setText("m2-k", "CORR");
    setText("m3-k", "DAMP POLE");
    counters[0].format = (v) => `${v.toFixed(2)} s`;
    counters[1].format = (v) => `${v.toFixed(2)} s`;
    counters[2].format = (v) => v.toFixed(3);
    counters[3].format = (v) => v.toFixed(3);
    counters[0].set(r.measuredRt60S, instant);
    counters[1].set(r.t30S, instant);
    counters[2].set(r.interChannelCorr, instant);
    counters[3].set(r.dampPole, instant);
  } else {
    const c = readCodec();
    setText("m0-k", "BFLC RATIO");
    setText("m1-k", "SAVINGS");
    setText("m2-k", "ADPCM SNR");
    setText("m3-k", c.crc16Ok ? "MAX ERR" : "CRC FAULT");
    counters[0].format = (v) => `${v.toFixed(1)}%`;
    counters[1].format = (v) => `${v.toFixed(1)}%`;
    counters[2].format = (v) => `${v.toFixed(2)} dB`;
    counters[3].format = (v) => (c.crc16Ok ? `${Math.round(v)} LSB` : `BYTE ${c.tamperPos}`);
    counters[0].set(c.losslessRatio * 100, instant);
    counters[1].set(c.losslessSavingsPct, instant);
    counters[2].set(c.adpcmSnrDb, instant);
    counters[3].set(c.crc16Ok ? c.maxAbsErr : c.tamperPos, instant);
  }

  setText("m4-v", `${importCount} IMP · ${(wasmBytes / 1024).toFixed(0)}KB`);
}

// ---- Dynamic Responsive Console Layout ----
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
  const deckH = clamp(Math.round(availH * (W < 540 ? 0.25 : 0.21)), W < 540 ? 96 : 118, 144);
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

// ---- Tactile Hardware Drawing Primitives ----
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

  // Tactile LED indicator dot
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

  ctx.font = W < 540 ? '600 8.5px ui-monospace, "SF Mono", Menlo, monospace' : '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = active ? "#ffffff" : hovered ? PAL.ink : PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + 18, ledY + 0.5);
  ctx.restore();
}

function drawScopeHeader(sc, badgeText, shortTitle, badgeColor, subText, rightBadge, rightColor) {
  ctx.save();
  const title = W < 680 ? (shortTitle || badgeText) : badgeText;
  // Top-left luminous mode indicator bar
  ctx.fillStyle = badgeColor;
  ctx.shadowColor = badgeColor;
  ctx.shadowBlur = 0;
  ctx.fillRect(sc.x + 14, sc.y + 13, 3, 13);
  ctx.shadowBlur = 0;

  ctx.font = W < 540 ? '600 10.5px ui-monospace, "SF Mono", Menlo, monospace' : MONO_MD;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, sc.x + 24, sc.y + 20);

  if (W >= 820 && subText) {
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

function drawDeckChassis(dk, modeIdx, tag, accent) {
  drawGlassWell(ctx, dk.x, dk.y, dk.w, dk.h, 14, PAL, hexAlpha(accent, 0.38));
  ctx.save();
  // Subtle anodized brushed sheen line across the hardware strip
  const sheenGrad = ctx.createLinearGradient(dk.x, dk.y, dk.x + dk.w, dk.y + dk.h);
  sheenGrad.addColorStop(0, "rgba(255,255,255,0.035)");
  sheenGrad.addColorStop(clamp(lightPos.x, 0.1, 0.9), "rgba(255,255,255,0.06)");
  sheenGrad.addColorStop(1, "rgba(0,0,0,0.18)");
  roundRect(dk.x + 1, dk.y + 1, dk.w - 2, dk.h - 2, 13);
  ctx.fillStyle = sheenGrad;
  ctx.fill();

  // Machined hex screws in corners
  for (const [sx, sy] of [[dk.x + 11, dk.y + 11], [dk.x + dk.w - 11, dk.y + 11], [dk.x + 11, dk.y + dk.h - 11], [dk.x + dk.w - 11, dk.y + dk.h - 11]]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fill();
  }

  // Left vertical engraving label (desktop)
  if (W >= 820) {
    ctx.fillStyle = accent;
    ctx.fillRect(dk.x + 22, dk.y + 22, 3, dk.h - 44);
    ctx.font = '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`CH 0${modeIdx + 1}`, dk.x + 33, dk.y + 24);
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "SF Pro Display", Inter, sans-serif';
    ctx.fillStyle = PAL.ink;
    ctx.fillText(tag, dk.x + 33, dk.y + 40);
    ctx.font = '500 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = "rgba(140,151,171,0.72)";
    ctx.fillText("48 kHz · 0 IMP", dk.x + 33, dk.y + 62);
    ctx.fillText("SHIFT = 0.15x", dk.x + 33, dk.y + 78);

    // Hairline divider
    ctx.strokeStyle = PAL.hairline;
    ctx.beginPath();
    ctx.moveTo(dk.x + 148, dk.y + 16);
    ctx.lineTo(dk.x + 148, dk.y + dk.h - 16);
    ctx.stroke();
  }
  ctx.restore();
}

function layoutAndDrawDeck(dk, modeIdx, tag, accent, knobSpecs, switchSpecs, dt) {
  drawDeckChassis(dk, modeIdx, tag, accent);
  hitKnobs = [];
  hitSwitches = [];

  const compact = W < 640;
  const leftStart = W >= 820 ? dk.x + 166 : dk.x + 18;
  const rightEnd = dk.x + dk.w - 18;
  const usableW = Math.max(200, rightEnd - leftStart);

  // Reserve right area for switches when wide; stack cleanly when narrow
  const hasSwitches = switchSpecs.length > 0;
  const swCols = Math.min(2, switchSpecs.length);
  const swRows = Math.ceil(switchSpecs.length / Math.max(1, swCols));
  const swZoneW = hasSwitches ? (compact ? Math.min(usableW * 0.44, 165) : Math.min(usableW * 0.36, 300)) : 0;
  const knobZoneW = usableW - swZoneW - (hasSwitches ? 14 : 0);

  const nKnobs = knobSpecs.length;
  const radius = compact ? clamp(Math.floor(dk.h * 0.17), 14, 18) : clamp(Math.floor(dk.h * 0.21), 20, 26);
  const knobY = dk.y + dk.h * 0.41;

  for (let i = 0; i < nKnobs; i++) {
    const k = knobSpecs[i];
    const kx = leftStart + ((i + 0.5) / Math.max(1, nKnobs)) * knobZoneW;
    const normTarget = clamp((k.value - k.min) / Math.max(1e-6, k.max - k.min), 0, 1);
    const sp = getKnobSpring(`${modeIdx}:${k.id}`, normTarget);
    sp.retarget(normTarget, reducedMotion);
    const norm = sp.step(dt);

    const isDragging = ptr.dragKnob && ptr.dragKnob.id === k.id;
    const isHovered = ptr.hoverKnob && ptr.hoverKnob.id === k.id;

    // Subtle tick bezel around knob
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
      label: compact ? k.shortLabel || k.label : k.label,
      readout: k.format(k.value),
      bipolar: Boolean(k.bipolar),
      active: isDragging || isHovered,
      color: k.color || accent,
      pal: PAL,
    });

    hitKnobs.push({
      ...k,
      x: kx,
      y: knobY,
      r: radius + 12,
    });
  }

  if (hasSwitches) {
    const sx0 = leftStart + knobZoneW + 14;
    // Subtle vertical divider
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
// STAGE 0: ITU-R BS.1770-4 LUFS & 4x POLYPHASE TRUE-PEAK MASTERING SCOPE
// =========================================================================
function renderStage0Scope(sc, dt) {
  const l = readLufs();
  const statusCol = l.compliant ? PAL.emerald : l.ceilingOk ? PAL.gold : PAL.fault;
  const statusTxt = l.compliant ? "BS.1770 COMPLIANT" : l.normalized ? "CEILING CLAMPED" : l.ceilingOk ? "RAW BYPASS" : "OVER CEILING";

  drawScopeHeader(
    sc,
    "BS.1770-4 LOUDNESS & 4× TRUE-PEAK SCOPE",
    "BS.1770 LUFS",
    PAL.cyan,
    `FEED: ${l.sourceLabel.toUpperCase()} · TARGET ${l.targetLufs} LUFS · CEIL ${l.ceilingDbtp} dBTP`,
    statusTxt,
    statusCol
  );

  const compact = W < 640;
  const innerY = sc.y + 44;
  const innerH = sc.h - 70;
  const meterW = compact ? Math.round(sc.w * 0.30) : clamp(Math.round(sc.w * 0.23), 210, 290);
  const traceX = sc.x + 42;
  const traceW = sc.w - meterW - 64;

  // Precision dB graticule for the main panoramic LUFS trace
  drawPrecisionGraticule(ctx, traceX, innerY, traceW, innerH, 8, 6);

  const dbToY = (db) => innerY + (1 - clamp((db + 48) / 48, 0, 1)) * innerH;

  // Calibrated dB axis labels & horizontal reference rails
  ctx.save();
  ctx.font = MONO_XS;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const db of [0, -6, -14, -23, -32, -40, -48]) {
    const py = dbToY(db);
    ctx.fillStyle = db === l.targetLufs ? PAL.accent : "rgba(140,151,171,0.68)";
    ctx.fillText(`${db}`, traceX - 7, py);
  }

  // Luminous target loudness tolerance corridor (±1.5 LU)
  const targetY = dbToY(l.targetLufs);
  const bandH = (3 / 48) * innerH;
  const bandGrad = ctx.createLinearGradient(0, targetY - bandH * 0.5, 0, targetY + bandH * 0.5);
  bandGrad.addColorStop(0, "rgba(255, 113, 61,0.03)");
  bandGrad.addColorStop(0.5, "rgba(255, 113, 61,0.18)");
  bandGrad.addColorStop(1, "rgba(255, 113, 61,0.03)");
  ctx.fillStyle = bandGrad;
  ctx.fillRect(traceX, targetY - bandH * 0.5, traceW, bandH);

  ctx.strokeStyle = hexAlpha(PAL.accent, 0.78);
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(traceX, targetY);
  ctx.lineTo(traceX + traceW, targetY);
  ctx.stroke();

  // True-peak ceiling rail
  const ceilY = dbToY(l.ceilingDbtp);
  ctx.strokeStyle = hexAlpha(l.ceilingOk ? PAL.gold : PAL.fault, 0.75);
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(traceX, ceilY);
  ctx.lineTo(traceX + traceW, ceilY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Inline labels for target & ceiling
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.accent;
  ctx.fillText(`TARGET ${l.targetLufs.toFixed(1)} LUFS`, traceX + 8, targetY - 9);
  ctx.fillStyle = l.ceilingOk ? PAL.gold : PAL.fault;
  ctx.fillText(`CEILING ${l.ceilingDbtp.toFixed(1)} dBTP`, traceX + 8, ceilY + 10);
  ctx.restore();

  // Secondary layer: live output waveform envelope centered in upper-middle band
  const waveCenterY = innerY + innerH * 0.52;
  const waveAmp = innerH * 0.24;
  const wavePts = l.wave.map((s, i) => [
    traceX + (i / (l.wave.length - 1)) * traceW,
    waveCenterY - clamp(s, -1.05, 1.05) * waveAmp,
  ]);
  drawPhosphorTrace(ctx, wavePts, {
    color: l.normalized ? "#9bd8b2" : "#f6cb73",
    coreColor: "#f3f2eb",
    width: 1.1,
    bloom: 6,
  });

  // Hero trace: Momentary LUFS phosphor trajectory with beam-velocity brightness modulation
  const histPts = l.history.map((v, i) => [
    traceX + (i / (l.history.length - 1)) * traceW,
    dbToY(v),
  ]);
  drawPhosphorTrace(ctx, histPts, {
    color: PAL.cyan,
    coreColor: "#ffffff",
    width: 2.3,
    bloom: 16,
    fillBottomY: innerY + innerH,
  });

  // Glowing phosphor head dot at newest momentary sample
  const head = histPts[histPts.length - 1];
  ctx.save();
  ctx.beginPath();
  ctx.arc(head[0], head[1], 4.2, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = PAL.cyan;
  ctx.shadowBlur = 0;
  ctx.fill();
  ctx.restore();

  // Bottom comparison legend inside scope
  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  const compStr = compact
    ? `RAW ${l.rawIntegratedLufs} → OUT ${l.integratedLufs} LUFS`
    : `BEFORE: I=${l.rawIntegratedLufs} LUFS · TP=${l.rawTruePeakDbtp} dBTP   |   AFTER: I=${l.integratedLufs} LUFS · TP=${l.truePeakDbtp} dBTP · PLR ${l.plrLu} LU`;
  ctx.fillText(compStr, traceX, sc.y + sc.h - 10);
  ctx.restore();

  // Magnetic snap candidates along momentary LUFS peaks & head
  let peakIdx = 0;
  let minIdx = 0;
  for (let i = 1; i < l.history.length; i++) {
    if (l.history[i] > l.history[peakIdx]) peakIdx = i;
    if (l.history[i] < l.history[minIdx]) minIdx = i;
  }
  snapCandidates = [
    { x: histPts[peakIdx][0], y: histPts[peakIdx][1], label: `PEAK ${l.history[peakIdx].toFixed(1)} LUFS` },
    { x: histPts[minIdx][0], y: histPts[minIdx][1], label: `VALLEY ${l.history[minIdx].toFixed(1)} LUFS` },
    { x: head[0], y: head[1], label: `LIVE M ${l.momentaryLufs.toFixed(1)} LUFS` },
  ];
  scopeReadoutFn = (px, py) => {
    if (px < traceX || px > traceX + traceW || py < innerY || py > innerY + innerH) return "";
    const db = -48 + (1 - (py - innerY) / innerH) * 48;
    const tSec = ((px - traceX) / traceW - 1) * 12;
    return `${db.toFixed(1)} LUFS · ${tSec.toFixed(1)}s`;
  };

  // Integrated Right-Side LED-Segmented Mastering Meter Bridge (inside same well)
  const mx = traceX + traceW + 18;
  const barTrackH = innerH - (compact ? 22 : 34);
  ctx.save();
  ctx.strokeStyle = PAL.hairline;
  ctx.beginPath();
  ctx.moveTo(mx - 9, innerY);
  ctx.lineTo(mx - 9, innerY + innerH);
  ctx.stroke();

  const bars = [
    { label: "M", val: l.momentaryLufs, col: PAL.cyan },
    { label: "S", val: l.shortTermLufs, col: PAL.emerald },
    { label: "I", val: l.integratedLufs, col: PAL.accent },
    { label: "SP", val: l.samplePeakDbfs, col: PAL.gold },
    { label: "TP", val: l.truePeakDbtp, col: PAL.emerald },
  ];
  const colW = meterW / bars.length;
  const segs = 26;
  const segGap = 2;
  const segH = (barTrackH - (segs - 1) * segGap) / segs;

  bars.forEach((b, i) => {
    lufsMeterSprings[i].retarget(b.val, reducedMotion);
    const curVal = lufsMeterSprings[i].step(dt);
    const norm = clamp((curVal + 48) / 48, 0, 1);
    const litCount = Math.round(norm * segs);
    const bx = mx + i * colW + 4;
    const bw = Math.max(8, colW - 10);

    // Recessed meter slot
    roundRect(bx, innerY, bw, barTrackH, 4);
    ctx.fillStyle = "rgba(255,255,255,0.025)";
    ctx.fill();

    for (let s = 0; s < segs; s++) {
      const sy = innerY + barTrackH - (s + 1) * segH - s * segGap;
      const isLit = s < litCount;
      const segDb = -48 + ((s + 1) / segs) * 48;
      let segCol = b.col;
      if (i >= 3) {
        if (segDb > l.ceilingDbtp) segCol = PAL.fault;
        else if (segDb > -8) segCol = PAL.gold;
        else segCol = i === 4 ? PAL.emerald : PAL.cyan;
      } else if (segDb > l.ceilingDbtp) {
        segCol = PAL.fault;
      }

      ctx.fillStyle = isLit ? segCol : "rgba(255,255,255,0.045)";
      if (isLit && s === litCount - 1) {
        ctx.shadowColor = segCol;
        ctx.shadowBlur = 0;
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.fillRect(bx + 2, sy, bw - 4, Math.max(1.5, segH));
    }
    ctx.shadowBlur = 0;

    // Target tick across M/S/I columns
    if (i < 3) {
      const ty = innerY + (1 - clamp((l.targetLufs + 48) / 48, 0, 1)) * barTrackH;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(bx - 1, ty - 0.8, bw + 2, 1.6);
    }

    ctx.font = '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = i === 4 && !l.ceilingOk ? PAL.fault : b.col;
    ctx.fillText(b.label, bx + bw * 0.5, innerY + barTrackH + 13);

    if (!compact) {
      ctx.font = '500 8.5px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = i === 4 && !l.ceilingOk ? PAL.fault : PAL.ink;
      ctx.fillText(curVal.toFixed(1), bx + bw * 0.5, innerY + barTrackH + 26);
    }
  });
  ctx.restore();
  return l;
}

function renderStage0Deck(dk, l, dt) {
  const knobSpecs = [
    {
      id: "lufs_trim_db", label: "INPUT TRIM", shortLabel: "TRIM",
      min: -12, max: 12, step: 0.5, def: 0, value: l.trimDb, bipolar: true, color: PAL.accent,
      format: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} dB`,
      apply: (v) => wasm.set_param(PARAM_IDS.lufs_trim_db, v),
    },
    {
      id: "lufs_target", label: "TARGET LUFS", shortLabel: "TARGET",
      min: 0, max: 2, step: 1, def: 0, value: l.targetId, discrete: true, color: PAL.cyan,
      format: (v) => LUFS_TARGET_SHORT[Math.round(v)] || LUFS_TARGET_SHORT[0],
      apply: (v) => wasm.lufs_action(3, Math.round(v)),
    },
    {
      id: "lufs_source", label: "PROGRAM FEED", shortLabel: "FEED",
      min: 0, max: 3, step: 1, def: 1, value: l.sourceId, discrete: true, color: PAL.gold,
      format: (v) => LUFS_SOURCE_SHORT[Math.round(v)] || LUFS_SOURCE_SHORT[0],
      apply: (v) => wasm.lufs_action(5, Math.round(v)),
    },
  ];
  const switchSpecs = [
    { id: "l-norm", label: l.normalized ? "NORM: ON" : "NORM: BYP", active: l.normalized, color: PAL.emerald, onClick: () => wasm.lufs_action(l.normalized ? 2 : 1, 0) },
    { id: "l-soft", label: l.softPeakTrim ? "CEIL: SOFT" : "CEIL: CLMP", active: l.softPeakTrim, color: PAL.gold, onClick: () => wasm.lufs_action(4, 0) },
    { id: "l-t0", label: "R128 -23", active: l.targetId === 0, color: PAL.cyan, onClick: () => wasm.lufs_action(3, 0) },
    { id: "l-t1", label: "STRM -14", active: l.targetId === 1, color: PAL.accent, onClick: () => wasm.lufs_action(3, 1) },
  ];
  layoutAndDrawDeck(dk, 0, "BS.1770 LUFS", PAL.cyan, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// STAGE 1: STFT WIENER/MMSE DENOISER + 5–9 kHz DE-ESSER + DE-CLICKER
// =========================================================================
function renderStage1Scope(sc) {
  const d = readDenoise();
  const activeCount = (d.enableDenoise ? 1 : 0) + (d.enableDeesser ? 1 : 0) + (d.enableDeclick ? 1 : 0);
  const badgeCol = activeCount > 0 ? PAL.emerald : PAL.gold;
  const badgeTxt = activeCount === 3 ? "ALL 3 STAGES ENGAGED" : activeCount === 0 ? "BYPASS (RAW INPUT)" : `${activeCount}/3 STAGES ACTIVE`;

  drawScopeHeader(
    sc,
    "STFT WIENER/MMSE RESTORATION & 5–9 kHz DE-ESSER",
    "STFT DENOISE",
    PAL.emerald,
    `SCENARIO: ${DENOISE_PRESETS[d.preset] || "PODCAST"} · SNR ${d.snrBeforeDb} → ${d.snrAfterDb} dB · FLOOR ${d.noiseFloorDb} dB`,
    badgeTxt,
    badgeCol
  );

  const gx = sc.x + 42;
  const gw = sc.w - 58;
  const topY = sc.y + 42;
  const totalH = sc.h - 68;
  const waveH = Math.round(totalH * 0.54);
  const specY = topY + waveH + 14;
  const specH = totalH - waveH - 14;

  // --- Upper Band: Dual Waveform Overlay + Top-Down FabFilter De-Esser GR Ribbon ---
  drawPrecisionGraticule(ctx, gx, topY, gw, waveH, 10, 4);

  // Sibilance burst zone shimmer [120..192]
  const sibX0 = gx + (120 / 255) * gw;
  const sibW = ((192 - 120) / 255) * gw;
  ctx.save();
  const sibGrad = ctx.createLinearGradient(0, topY, 0, topY + waveH);
  sibGrad.addColorStop(0, "rgba(255,190,85,0.16)");
  sibGrad.addColorStop(1, "rgba(255,190,85,0.02)");
  ctx.fillStyle = sibGrad;
  ctx.fillRect(sibX0, topY, sibW, waveH);
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.gold;
  ctx.textAlign = "center";
  ctx.fillText("5–9 kHz SIBILANCE ZONE", sibX0 + sibW * 0.5, topY + waveH - 10);
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(255,190,85,0.78)";
  ctx.fillText("DE-ESSER GR (-dB)", gx + gw - 6, topY + 13);
  ctx.restore();

  // FabFilter Pro-DS style top-down De-Esser Gain Reduction curve hanging from topY
  const grPts = d.deesserGr.map((gr, i) => [
    gx + (i / (d.deesserGr.length - 1)) * gw,
    topY + (clamp(gr, 0, 16) / 16) * (waveH * 0.42),
  ]);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(gx, topY);
  for (const [px, py] of grPts) ctx.lineTo(px, py);
  ctx.lineTo(gx + gw, topY);
  ctx.closePath();
  ctx.fillStyle = "rgba(255,190,85,0.16)";
  ctx.fill();
  ctx.restore();
  drawPhosphorTrace(ctx, grPts, { color: PAL.gold, coreColor: "#fff4d6", width: 1.5, bloom: 9 });

  // Raw degraded waveform (subtle muted rose-slate)
  const wcy = topY + waveH * 0.56;
  const wAmp = waveH * 0.36;
  const rawPts = d.raw.map((v, i) => [gx + (i / 255) * gw, wcy - clamp(v, -1.2, 1.2) * wAmp]);
  drawPhosphorTrace(ctx, rawPts, { color: "#8c7286", coreColor: "#b8a4b2", width: 1.0, bloom: 3 });

  // Restored voice waveform (luminous emerald phosphor)
  const cleanPts = d.clean.map((v, i) => [gx + (i / 255) * gw, wcy - clamp(v, -1.2, 1.2) * wAmp]);
  drawPhosphorTrace(ctx, cleanPts, { color: PAL.emerald, coreColor: "#ffffff", width: 2.0, bloom: 14 });

  // Impulsive click reticles at indices [42, 108, 214]
  snapCandidates = [];
  const clickIdxs = [42, 108, 214];
  ctx.save();
  ctx.font = MONO_XS;
  ctx.textAlign = "center";
  clickIdxs.forEach((idx, ci) => {
    const px = gx + (idx / 255) * gw;
    const py = wcy - clamp(d.raw[idx], -1.2, 1.2) * wAmp;
    const rep = d.enableDeclick && d.clicksRepaired > 0;
    const col = rep ? PAL.emerald : PAL.fault;
    ctx.strokeStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px, py, 6.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = col;
    ctx.fillText(rep ? `FIXED #${ci + 1}` : `CLICK #${ci + 1}`, px, py < wcy ? Math.max(topY + 24, py - 11) : Math.min(topY + waveH - 6, py + 15));
    snapCandidates.push({
      x: px, y: py,
      label: rep ? `CLICK #${ci + 1} REPAIRED (Δ${d.maxClickReduction.toFixed(2)})` : `IMPULSE CLICK #${ci + 1} (BYPASSED)`,
    });
  });
  ctx.restore();

  // --- Lower Band: Continuous 32-Bin Wiener/MMSE Spectral Transfer Curve (0..12 kHz) ---
  ctx.save();
  ctx.strokeStyle = PAL.rim;
  ctx.beginPath();
  ctx.moveTo(gx, specY - 7);
  ctx.lineTo(gx + gw, specY - 7);
  ctx.stroke();
  ctx.restore();

  drawPrecisionGraticule(ctx, gx, specY, gw, specH, 12, 3);

  // 5–9 kHz De-Esser split-band highlight ribbon (bins 13..24 of 32)
  const deX0 = gx + (13 / 31) * gw;
  const deW = ((24 - 13) / 31) * gw;
  ctx.save();
  ctx.fillStyle = "rgba(255, 113, 61,0.10)";
  ctx.fillRect(deX0, specY, deW, specH);
  ctx.strokeStyle = hexAlpha(PAL.accent, 0.35);
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(deX0, specY); ctx.lineTo(deX0, specY + specH);
  ctx.moveTo(deX0 + deW, specY); ctx.lineTo(deX0 + deW, specY + specH);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Input PSD background silhouette
  const maxPsd = Math.max(0.05, ...d.inputPsd);
  const psdPts = d.inputPsd.map((p, i) => [
    gx + (i / 31) * gw,
    specY + specH - clamp(p / maxPsd, 0, 1) * (specH - 12) - 4,
  ]);
  drawPhosphorTrace(ctx, psdPts, {
    color: "#9da7aa",
    coreColor: "#c5cbcb",
    width: 1.1,
    bloom: 5,
    fillBottomY: specY + specH,
  });

  // Hero Wiener/MMSE Spectral Gain curve
  const gainPts = d.wienerGain.map((gv, i) => [
    gx + (i / 31) * gw,
    specY + specH - clamp(gv, 0, 1) * (specH - 14) - 5,
  ]);
  drawPhosphorTrace(ctx, gainPts, {
    color: PAL.cyan,
    coreColor: "#ffffff",
    width: 2.2,
    bloom: 14,
    fillBottomY: specY + specH,
  });

  // Highlight peak & deepest attenuation bin for magnetic snapping
  let minBin = 0;
  let maxBin = 0;
  for (let i = 1; i < d.wienerGain.length; i++) {
    if (d.wienerGain[i] < d.wienerGain[minBin]) minBin = i;
    if (d.wienerGain[i] > d.wienerGain[maxBin]) maxBin = i;
  }
  const binToKhz = (b) => ((b / 31) * 12).toFixed(1);
  snapCandidates.push(
    { x: gainPts[maxBin][0], y: gainPts[maxBin][1], label: `PASSBAND ${binToKhz(maxBin)} kHz · G=${d.wienerGain[maxBin].toFixed(2)}` },
    { x: gainPts[minBin][0], y: gainPts[minBin][1], label: `NOTCH ${binToKhz(minBin)} kHz · G=${d.wienerGain[minBin].toFixed(2)}` }
  );

  // Calibrated frequency & gain labels
  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.fillText("1.0", gx - 7, specY + 8);
  ctx.fillText("0.5", gx - 7, specY + specH * 0.5 + 3);
  ctx.fillText("0.0", gx - 7, specY + specH - 2);
  ctx.fillText("+1", gx - 7, topY + 12);
  ctx.fillText("0", gx - 7, wcy + 3);
  ctx.fillText("-1", gx - 7, topY + waveH - 4);

  ctx.textAlign = "left";
  for (const khz of [0, 2, 4, 6, 8, 10, 12]) {
    const fx = gx + (khz / 12) * gw;
    ctx.fillStyle = (khz >= 6 && khz <= 8) ? PAL.accent : "rgba(140,151,171,0.72)";
    ctx.fillText(khz === 12 ? "12 kHz" : `${khz}k`, Math.min(gx + gw - 34, fx), sc.y + sc.h - 10);
  }
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(156, 203, 219,0.75)";
  ctx.fillText("WIENER / MMSE SPECTRAL GAIN", gx + gw - 6, specY + 13);
  ctx.restore();

  scopeReadoutFn = (px, py) => {
    if (px < gx || px > gx + gw) return "";
    if (py >= specY && py <= specY + specH) {
      const khz = ((px - gx) / gw) * 12;
      const gVal = clamp(1 - (py - specY) / specH, 0, 1);
      return `${khz.toFixed(2)} kHz · GAIN ${gVal.toFixed(2)}`;
    }
    if (py >= topY && py <= topY + waveH) {
      const idx = Math.round(((px - gx) / gw) * 255);
      return `SMP[${idx}] · OUT ${d.clean[clamp(idx, 0, 255)].toFixed(2)}`;
    }
    return "";
  };
  return { d, activeCount };
}

function renderStage1Deck(dk, { d, activeCount }, dt) {
  const knobSpecs = [
    {
      id: "denoise_oversub", label: "WIENER OVERSUB", shortLabel: "OVERSUB",
      min: 0.5, max: 4.0, step: 0.1, def: 1.5, value: d.oversub, color: PAL.cyan,
      format: (v) => `${v.toFixed(2)}×`,
      apply: (v) => wasm.set_param(PARAM_IDS.denoise_oversub, v),
    },
    {
      id: "deesser_threshold", label: "DE-ESS THR", shortLabel: "DE-ESS",
      min: -36, max: -6, step: 1, def: -24, value: d.deesserThresholdDb, color: PAL.gold,
      format: (v) => `${v.toFixed(1)} dB`,
      apply: (v) => wasm.set_param(PARAM_IDS.deesser_threshold, v),
    },
    {
      id: "declick_sigma", label: "CLICK SIGMA", shortLabel: "SIGMA",
      min: 3.0, max: 15.0, step: 0.5, def: 6.0, value: d.declickSigma, color: PAL.emerald,
      format: (v) => `${v.toFixed(1)} σ`,
      apply: (v) => wasm.set_param(PARAM_IDS.declick_sigma, v),
    },
    {
      id: "denoise_preset", label: "SCENARIO", shortLabel: "SCENE",
      min: 0, max: 3, step: 1, def: 0, value: d.preset, discrete: true, color: PAL.accent,
      format: (v) => DENOISE_PRESETS[Math.round(v)] || DENOISE_PRESETS[0],
      apply: (v) => wasm.denoise_action(6, Math.round(v)),
    },
  ];
  const switchSpecs = [
    { id: "d-dn", label: "WIENER", active: d.enableDenoise, color: PAL.cyan, onClick: () => wasm.denoise_action(1, 0) },
    { id: "d-de", label: "DE-ESSER", active: d.enableDeesser, color: PAL.gold, onClick: () => wasm.denoise_action(2, 0) },
    { id: "d-dc", label: "DE-CLICK", active: d.enableDeclick, color: PAL.emerald, onClick: () => wasm.denoise_action(3, 0) },
    { id: "d-all", label: activeCount === 3 ? "BYP ALL" : "ALL ON", active: activeCount === 3, color: PAL.accent, onClick: () => wasm.denoise_action(activeCount === 3 ? 5 : 4, 0) },
  ];
  layoutAndDrawDeck(dk, 1, "STFT DENOISE", PAL.emerald, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// STAGE 2: 8×8 HADAMARD FDN REVERB & 6-WALL STEREO ACOUSTIC CHAMBER
// =========================================================================
function renderStage2Scope(sc) {
  const r = readReverb();
  drawScopeHeader(
    sc,
    "8×8 ORTHOGONAL HADAMARD FDN REVERB & SCHROEDER EDC",
    "8×8 FDN REVERB",
    PAL.accent,
    `${r.preset.toUpperCase()} · ${r.roomDims.widthM}×${r.roomDims.depthM}×${r.roomDims.heightM}m · ABS ${r.roomDims.absorption} · PRE ${r.preDelayMs}ms`,
    `RT60 ${r.measuredRt60S.toFixed(2)}s · CORR ${r.interChannelCorr.toFixed(3)}`,
    PAL.accent
  );

  const compact = W < 680;
  const innerY = sc.y + 42;
  const innerH = sc.h - 68;
  const rightW = compact ? 0 : clamp(Math.round(sc.w * 0.29), 240, 340);
  const edcX = sc.x + 44;
  const edcW = sc.w - (rightW ? rightW + 76 : 60);
  const tankH = 44;
  const edcH = innerH - tankH - 16;

  // --- Main Panoramic Schroeder EDC Decay Scope ---
  drawPrecisionGraticule(ctx, edcX, innerY, edcW, edcH, 10, 6);

  const dbToY = (db) => innerY + (clamp(-db, 0, 65) / 65) * edcH;
  const timeSpan = Math.max(0.8, r.rt60SetS * 1.15);

  // Calibrated dB decay rails (0, -5 EDT, -20 T20, -35 T30, -60 RT60)
  ctx.save();
  ctx.font = MONO_XS;
  for (const [db, tag] of [[0, "0dB"], [-5, "-5"], [-20, "-20"], [-35, "-35"], [-60, "-60"]]) {
    const py = dbToY(db);
    ctx.strokeStyle = (db === -5 || db === -35 || db === -60) ? "rgba(255,190,85,0.22)" : "rgba(255,255,255,0.05)";
    ctx.beginPath();
    ctx.moveTo(edcX, py);
    ctx.lineTo(edcX + edcW, py);
    ctx.stroke();
    ctx.textAlign = "right";
    ctx.fillStyle = (db === -60 || db === -35) ? PAL.gold : "rgba(140,151,171,0.72)";
    ctx.fillText(tag, edcX - 7, py + 3);
  }
  ctx.restore();

  // Background luminous IR energy stems underneath EDC
  ctx.save();
  const maxIr = Math.max(0.05, ...r.irEnergy);
  for (let i = 0; i < r.irEnergy.length; i++) {
    const px = edcX + (i / (r.irEnergy.length - 1)) * edcW;
    const h = clamp(r.irEnergy[i] / maxIr, 0, 1) * edcH * 0.62;
    ctx.strokeStyle = "rgba(156, 203, 219,0.20)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px, innerY + edcH);
    ctx.lineTo(px, innerY + edcH - h);
    ctx.stroke();
  }
  ctx.restore();

  // Hero Schroeder EDC phosphor curve
  const edcPts = r.edcDb.map((db, i) => [
    edcX + (i / (r.edcDb.length - 1)) * edcW,
    dbToY(db),
  ]);
  drawPhosphorTrace(ctx, edcPts, {
    color: PAL.accent,
    coreColor: "#f3f2eb",
    width: 2.4,
    bloom: 16,
    fillBottomY: innerY + edcH,
  });

  // Animated luminous impulse ping playhead with phosphor trail
  const pingX = edcX + clamp(r.pingPhase, 0, 1) * edcW;
  ctx.save();
  const trailW = 46;
  const trail = ctx.createLinearGradient(pingX - trailW, 0, pingX, 0);
  trail.addColorStop(0, "rgba(155, 216, 178,0)");
  trail.addColorStop(1, "rgba(155, 216, 178,0.22)");
  ctx.fillStyle = trail;
  ctx.fillRect(Math.max(edcX, pingX - trailW), innerY, Math.min(trailW, pingX - edcX), edcH);
  ctx.strokeStyle = hexAlpha(PAL.emerald, 0.85);
  ctx.shadowColor = PAL.emerald;
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pingX, innerY);
  ctx.lineTo(pingX, innerY + edcH);
  ctx.stroke();
  ctx.restore();

  // Locate knee crossings (-10 dB EDT, -25 dB T20, -35 dB T30, -60 dB RT60) for markers + magnetic crosshair!
  snapCandidates = [];
  const knees = [
    { db: -10, name: `EDT ${r.edtS.toFixed(2)}s`, col: PAL.cyan },
    { db: -25, name: `T20 ${r.t20S.toFixed(2)}s`, col: PAL.emerald },
    { db: -35, name: `T30 ${r.t30S.toFixed(2)}s`, col: PAL.gold },
    { db: -60, name: `RT60 ${r.measuredRt60S.toFixed(2)}s`, col: PAL.accent },
  ];
  ctx.save();
  ctx.font = MONO_XS;
  for (const kn of knees) {
    let bestI = 0;
    let bestDiff = 999;
    for (let i = 0; i < r.edcDb.length; i++) {
      const diff = Math.abs(r.edcDb[i] - kn.db);
      if (diff < bestDiff) { bestDiff = diff; bestI = i; }
    }
    const [kx, ky] = edcPts[bestI];
    ctx.beginPath();
    ctx.arc(kx, ky, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = kn.col;
    ctx.shadowColor = kn.col;
    ctx.shadowBlur = 0;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "left";
    ctx.fillText(kn.name, Math.min(edcX + edcW - 76, kx + 8), Math.max(innerY + 12, ky - 6));
    snapCandidates.push({ x: kx, y: ky, label: `${kn.name} (${kn.db} dB)` });
  }
  ctx.restore();

  // --- Lower Strip Inside Same Optical Well: 8×8 Hadamard Prime Tank Resonators ---
  const ty = innerY + edcH + 14;
  const cw = edcW / 8;
  ctx.save();
  for (let i = 0; i < 8; i++) {
    const ch = r.channels[i];
    const cx = edcX + i * cw;
    const bw = cw - 6;
    roundRect(cx, ty, bw, tankH, 6);
    ctx.fillStyle = "rgba(255,255,255,0.025)";
    ctx.fill();
    ctx.strokeStyle = PAL.hairline;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Resonator energy fill bar
    const fillW = clamp(ch.feedbackGain, 0, 1) * (bw - 10);
    ctx.fillStyle = hexAlpha(PAL.emerald, 0.25 + 0.55 * clamp(ch.energy, 0, 1));
    ctx.fillRect(cx + 5, ty + tankH - 10, fillW, 4);

    ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textAlign = "left";
    ctx.fillStyle = PAL.accent;
    ctx.fillText(`CH${i}`, cx + 6, ty + 13);
    if (bw > 64) {
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "right";
      ctx.fillText(`${ch.delaySamples}s`, cx + bw - 6, ty + 13);
    }
    ctx.font = '500 8.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textAlign = "left";
    ctx.fillStyle = PAL.ink;
    ctx.fillText(`g=${ch.feedbackGain.toFixed(2)}`, cx + 6, ty + 27);
  }
  ctx.restore();

  // --- Right Panel Inside Same Optical Well: 6-Wall Stereo ER Stems + 2.5D Wireframe Room ---
  if (rightW > 0) {
    const rx = edcX + edcW + 20;
    ctx.save();
    ctx.strokeStyle = PAL.hairline;
    ctx.beginPath();
    ctx.moveTo(rx - 10, innerY);
    ctx.lineTo(rx - 10, innerY + innerH);
    ctx.stroke();

    // Top Half: 6-Wall Stereo Early Reflections (L cyan up / R orange down)
    const erH = Math.round(innerH * 0.48);
    const ecy = innerY + erH * 0.54;
    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.cyan;
    ctx.textAlign = "left";
    ctx.fillText("6-WALL EARLY REFLECTIONS (L/R)", rx, innerY + 10);

    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.beginPath();
    ctx.moveTo(rx, ecy);
    ctx.lineTo(rx + rightW, ecy);
    ctx.stroke();

    const maxMs = Math.max(35, ...r.taps.map((t) => t.delayMs * 1.18));
    r.taps.forEach((t, ti) => {
      const px = rx + 14 + (t.delayMs / maxMs) * (rightW - 30);
      const hL = clamp(t.gainL * 115, 6, erH * 0.34);
      const hR = clamp(t.gainR * 115, 6, erH * 0.34);

      ctx.strokeStyle = PAL.cyan;
      ctx.shadowColor = PAL.cyan;
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(px, ecy); ctx.lineTo(px, ecy - hL); ctx.stroke();

      ctx.strokeStyle = PAL.accent;
      ctx.shadowColor = PAL.accent;
      ctx.beginPath(); ctx.moveTo(px + 3, ecy); ctx.lineTo(px + 3, ecy + hR); ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = ti % 2 === 0 ? PAL.ink : PAL.gold;
      ctx.textAlign = "center";
      // Alternate odd/even wall labels above vs below stems to eliminate label collision
      const ly = ti % 2 === 0 ? (ecy - hL - 7) : (ecy + hR + 13);
      ctx.fillText(t.wall.slice(0, 2).toUpperCase(), px + 1, ly);
      snapCandidates.push({
        x: px, y: ecy - hL,
        label: `${t.wall.toUpperCase()} ${t.delayMs.toFixed(1)}ms · L:${t.gainL.toFixed(2)} R:${t.gainR.toFixed(2)}`,
      });
    });

    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText("0ms", rx, innerY + erH - 12);
    ctx.textAlign = "right";
    ctx.fillText(`${Math.round(maxMs)}ms`, rx + rightW - 2, innerY + erH - 12);

    // Bottom Half: Crisp 2.5D Isometric Wireframe Acoustic Chamber scaled by roomDims
    const roomY = innerY + erH + 14;
    const roomH = innerH - erH - 14;
    ctx.strokeStyle = PAL.hairline;
    ctx.beginPath();
    ctx.moveTo(rx, roomY - 6);
    ctx.lineTo(rx + rightW, roomY - 6);
    ctx.stroke();

    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText(`CHAMBER ${r.roomDims.widthM}×${r.roomDims.depthM}×${r.roomDims.heightM}m`, rx, roomY + 10);

    const maxDim = Math.max(r.roomDims.widthM, r.roomDims.depthM, r.roomDims.heightM, 1);
    const sx = (r.roomDims.widthM / maxDim) * Math.min(rightW * 0.34, roomH * 0.48);
    const sy = (r.roomDims.depthM / maxDim) * Math.min(rightW * 0.28, roomH * 0.40);
    const sz = (r.roomDims.heightM / maxDim) * Math.min(rightW * 0.32, roomH * 0.46);
    const cx = rx + rightW * 0.49;
    const cy = roomY + roomH * 0.58;
    const iso = (x, y, z) => [cx + (x - y) * 0.86, cy + (x + y) * 0.42 - z];

    const v = [
      iso(-sx, -sy, -sz * 0.5), iso(sx, -sy, -sz * 0.5), iso(sx, sy, -sz * 0.5), iso(-sx, sy, -sz * 0.5),
      iso(-sx, -sy, sz * 0.5), iso(sx, -sy, sz * 0.5), iso(sx, sy, sz * 0.5), iso(-sx, sy, sz * 0.5),
    ];
    const edgesIdx = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
    ctx.strokeStyle = hexAlpha(PAL.cyan, 0.42);
    ctx.lineWidth = 1.1;
    for (const [a, b] of edgesIdx) {
      ctx.beginPath(); ctx.moveTo(v[a][0], v[a][1]); ctx.lineTo(v[b][0], v[b][1]); ctx.stroke();
    }
    // Acoustic impulse rays radiating from center source to 6 wall centers
    const src = iso(0, 0, 0);
    const walls = [
      iso(-sx, 0, 0), iso(sx, 0, 0), iso(0, -sy, 0),
      iso(0, sy, 0), iso(0, 0, -sz * 0.5), iso(0, 0, sz * 0.5),
    ];
    walls.forEach((wp, wi) => {
      const pulse = 0.25 + 0.75 * Math.max(0, 1 - Math.abs(r.pingPhase * 2.5 - wi * 0.16));
      ctx.strokeStyle = hexAlpha(PAL.accent, 0.22 + 0.55 * pulse);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(src[0], src[1]); ctx.lineTo(wp[0], wp[1]); ctx.stroke();
      ctx.beginPath(); ctx.arc(wp[0], wp[1], 2.5, 0, Math.PI * 2);
      ctx.fillStyle = PAL.gold; ctx.fill();
    });
    ctx.beginPath(); ctx.arc(src[0], src[1], 4, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff"; ctx.shadowColor = PAL.accent; ctx.shadowBlur = 0; ctx.fill();
    ctx.restore();
  }

  scopeReadoutFn = (px, py) => {
    if (px < edcX || px > edcX + edcW || py < innerY || py > innerY + edcH) return "";
    const t = ((px - edcX) / edcW) * timeSpan;
    const db = -((py - innerY) / edcH) * 65;
    return `${t.toFixed(2)}s · ${db.toFixed(1)} dB`;
  };
  return r;
}

function renderStage2Deck(dk, r, dt) {
  const knobSpecs = [
    {
      id: "reverb_rt60", label: "RT60 DECAY", shortLabel: "RT60",
      min: 0.2, max: 8.0, step: 0.05, def: 0.85, value: r.rt60SetS, color: PAL.accent,
      format: (v) => `${v.toFixed(2)} s`,
      apply: (v) => wasm.set_param(PARAM_IDS.reverb_rt60, v),
    },
    {
      id: "reverb_damping", label: "HF DAMPING", shortLabel: "DAMP",
      min: 0.0, max: 1.0, step: 0.02, def: 0.40, value: r.hfDamping, color: PAL.cyan,
      format: (v) => `${Math.round(v * 100)}%`,
      apply: (v) => wasm.set_param(PARAM_IDS.reverb_damping, v),
    },
    {
      id: "reverb_wet", label: "DRY / WET", shortLabel: "WET",
      min: 0.0, max: 1.0, step: 0.02, def: 0.30, value: r.wet, color: PAL.gold,
      format: (v) => `${Math.round(v * 100)}%`,
      apply: (v) => wasm.set_param(PARAM_IDS.reverb_wet, v),
    },
    {
      id: "reverb_predelay", label: "PRE-DELAY", shortLabel: "PRE",
      min: 0, max: 80, step: 1, def: 10, value: r.preDelayMs, color: PAL.emerald,
      format: (v) => `${v.toFixed(0)} ms`,
      apply: (v) => wasm.set_param(PARAM_IDS.reverb_predelay, v),
    },
    {
      id: "reverb_er_mix", label: "ER MIX", shortLabel: "ER",
      min: 0.0, max: 1.0, step: 0.02, def: 0.30, value: r.erMix, color: PAL.cyan,
      format: (v) => `${Math.round(v * 100)}%`,
      apply: (v) => wasm.set_param(PARAM_IDS.reverb_er_mix, v),
    },
  ];
  const switchSpecs = [
    { id: "r-ping", label: "PING IMPULSE", active: true, color: PAL.emerald, onClick: () => { wasm.reverb_action(2, 0); audio.chime(0.9, 0); } },
    { id: "r-next", label: `SPACE: ${REVERB_SHORT[r.presetId] || "ROOM"}`, active: false, color: PAL.accent, onClick: () => wasm.reverb_action(3, 0) },
    { id: "r-p1", label: "PLATE", active: r.presetId === 1, color: PAL.cyan, onClick: () => wasm.reverb_action(1, 1) },
    { id: "r-p3", label: "CATHEDRAL", active: r.presetId === 3, color: PAL.gold, onClick: () => wasm.reverb_action(1, 3) },
  ];
  layoutAndDrawDeck(dk, 2, "FDN REVERB", PAL.accent, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// STAGE 3: BWF / RF64 / AIFF CONTAINERS & BIT-EXACT LPC+RICE + CRC-16
// =========================================================================
function renderStage3Scope(sc) {
  const c = readCodec();
  const ok = c.crc16Ok && c.bitExact;
  const statusCol = ok ? PAL.emerald : PAL.fault;
  const statusTxt = ok ? `CRC-16 ${c.crc16Actual} · BIT-EXACT` : `CRC FAULT · BYTE[${c.tamperPos}]`;

  drawScopeHeader(
    sc,
    "BWF / RF64 / AIFF WIRE & FIXED-LPC + GOLOMB-RICE LOSSLESS",
    "BWF / LOSSLESS",
    ok ? PAL.gold : PAL.fault,
    `${c.container} · ${c.containerBytes}B · ORDER ${c.lpcOrder} · RICE k=${c.riceK}`,
    statusTxt,
    statusCol
  );

  const gx = sc.x + 42;
  const gw = sc.w - 58;
  const topY = sc.y + 42;
  const totalH = sc.h - 68;
  const waveH = Math.round(totalH * 0.56);
  const botY = topY + waveH + 14;
  const botH = totalH - waveH - 14;

  // --- Upper Band: Panoramic Multi-Codec Waveform Reconstruction Scope ---
  drawPrecisionGraticule(ctx, gx, topY, gw, waveH, 10, 4);
  const wcy = topY + waveH * 0.50;
  const wAmp = waveH * 0.42;

  const toPts = (arr) => arr.map((v, i) => [gx + (i / 127) * gw, wcy - clamp(v / 32768, -1.05, 1.05) * wAmp]);
  const srcPts = toPts(c.pcmSrc);
  const adpcmPts = toPts(c.pcmAdpcm);
  const decPts = toPts(c.pcmDec);

  // Amplified IMA-ADPCM quantization error residual shimmer along center axis
  const errPts = c.pcmSrc.map((v, i) => {
    const diff = (v - c.pcmAdpcm[i]) / 32768;
    return [gx + (i / 127) * gw, topY + waveH - 12 - Math.abs(diff) * waveH * 2.2];
  });
  drawPhosphorTrace(ctx, errPts, { color: "#ff713d", coreColor: "#ffd0b8", width: 1.0, bloom: 5 });

  // Source PCM16 reference trace
  drawPhosphorTrace(ctx, srcPts, { color: "#c5cbcb", coreColor: "#f3f2eb", width: 1.1, bloom: 4 });
  // IMA-ADPCM 4:1 trace
  drawPhosphorTrace(ctx, adpcmPts, { color: PAL.gold, coreColor: "#fff4d6", width: 1.4, bloom: 8 });
  // Lossless Fixed-LPC + Golomb-Rice decoded trace (or fail-closed fault alert)
  if (ok) {
    drawPhosphorTrace(ctx, decPts, { color: PAL.emerald, coreColor: "#ffffff", width: 2.1, bloom: 14 });
  } else {
    ctx.save();
    roundRect(gx + gw * 0.5 - 175, wcy - 22, 350, 44, 10);
    ctx.fillStyle = "rgba(42, 10, 16, 0.88)";
    ctx.fill();
    ctx.strokeStyle = hexAlpha(PAL.fault, 0.78);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.font = MONO_MD;
    ctx.fillStyle = PAL.fault;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`FAIL-CLOSED: CrcMismatch AT BYTE[${c.tamperPos}]`, gx + gw * 0.5, wcy - 6);
    ctx.font = MONO_XS;
    ctx.fillStyle = "#ffc2cc";
    ctx.fillText(`EXP ${c.crc16Expected} ≠ ACT ${c.crc16Actual} · DECODER HALTED`, gx + gw * 0.5, wcy + 10);
    ctx.restore();
  }

  // Axis scale & inline legend
  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.fillText("+32k", gx - 7, topY + 12);
  ctx.fillText("0", gx - 7, wcy + 3);
  ctx.fillText("-32k", gx - 7, topY + waveH - 6);

  ctx.textAlign = "left";
  if (W < 540) {
    ctx.fillStyle = "#f3f2eb"; ctx.fillText("━ PCM", gx + 6, topY + 13);
    ctx.fillStyle = PAL.gold; ctx.fillText("━ ADPCM", gx + 58, topY + 13);
    ctx.fillStyle = ok ? PAL.emerald : PAL.fault;
    ctx.fillText(ok ? "━ BFLC" : "✕ FAULT", gx + 122, topY + 13);
    ctx.fillStyle = PAL.accent; ctx.fillText("━ ERR", gx + 180, topY + 13);
  } else {
    ctx.fillStyle = "#f3f2eb"; ctx.fillText("━ PCM16 SRC", gx + 8, topY + 13);
    ctx.fillStyle = PAL.gold; ctx.fillText("━ IMA-ADPCM 4:1", gx + 96, topY + 13);
    ctx.fillStyle = ok ? PAL.emerald : PAL.fault;
    ctx.fillText(ok ? "━ BFLC LOSSLESS (0 ERR)" : "✕ BFLC REJECTED", gx + 216, topY + 13);
    ctx.fillStyle = PAL.accent; ctx.fillText("━ ADPCM RESIDUAL", gx + 378, topY + 13);
  }
  ctx.restore();

  // Magnetic snap points at PCM peaks
  let pMax = 0;
  let pMin = 0;
  for (let i = 1; i < c.pcmSrc.length; i++) {
    if (c.pcmSrc[i] > c.pcmSrc[pMax]) pMax = i;
    if (c.pcmSrc[i] < c.pcmSrc[pMin]) pMin = i;
  }
  snapCandidates = [
    { x: srcPts[pMax][0], y: srcPts[pMax][1], label: `PEAK[${pMax}] ${c.pcmSrc[pMax]} · ADPCM Δ=${Math.abs(c.pcmSrc[pMax] - c.pcmAdpcm[pMax])}` },
    { x: srcPts[pMin][0], y: srcPts[pMin][1], label: `MIN[${pMin}] ${c.pcmSrc[pMin]} · BFLC ERR=${ok ? 0 : "FAULT"}` },
  ];
  scopeReadoutFn = (px, py) => {
    if (px < gx || px > gx + gw || py < topY || py > topY + waveH) return "";
    const idx = clamp(Math.round(((px - gx) / gw) * 127), 0, 127);
    const err = Math.abs(c.pcmSrc[idx] - c.pcmAdpcm[idx]);
    return `SMP[${idx}] PCM=${c.pcmSrc[idx]} · ADPCM Δ${err}`;
  };

  // --- Lower Unified Band: Codec Bitrate Laser Bars (Left) + Binary Wire Hex Inspector (Right) ---
  ctx.save();
  ctx.strokeStyle = PAL.rim;
  ctx.beginPath();
  ctx.moveTo(gx, botY - 7);
  ctx.lineTo(gx + gw, botY - 7);
  ctx.stroke();
  ctx.restore();

  const compact = W < 680;
  const leftW = compact ? gw : Math.round(gw * 0.52);

  const rows = [
    { name: "PCM16 RAW", bytes: c.rawBytes, ratio: 1.0, note: "16b REF", col: "#9da7aa" },
    { name: "G.711 μ-LAW", bytes: c.ulawBytes, ratio: c.ulawBytes / c.rawBytes, note: `${c.ulawSnrDb} dB`, col: PAL.cyan },
    { name: "G.711 A-LAW", bytes: c.alawBytes, ratio: c.alawBytes / c.rawBytes, note: `${c.alawSnrDb} dB`, col: PAL.cyan },
    { name: "IMA-ADPCM", bytes: c.adpcmBytes, ratio: c.adpcmBytes / c.rawBytes, note: `${c.adpcmSnrDb} dB`, col: PAL.gold },
    { name: `BFLC LPC${c.lpcOrder}`, bytes: c.bflcBytes, ratio: c.losslessRatio, note: ok ? "BIT-EXACT" : "CRC FAULT", col: ok ? PAL.emerald : PAL.fault },
  ];

  const rowH = Math.min(26, (botH - 6) / rows.length);
  const labelW = 86;
  const noteW = 72;
  const barW = Math.max(40, leftW - labelW - noteW - 16);

  ctx.save();
  ctx.font = MONO_XS;
  rows.forEach((row, idx) => {
    const ry = botY + idx * rowH;
    const cy = ry + rowH * 0.5;
    ctx.fillStyle = idx === 4 ? (ok ? PAL.emerald : PAL.fault) : PAL.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(row.name, gx, cy);

    const bx = gx + labelW;
    roundRect(bx, cy - 6, barW, 12, 4);
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    ctx.fill();

    const fw = Math.max(6, clamp(row.ratio, 0, 1) * barW);
    roundRect(bx, cy - 6, fw, 12, 4);
    ctx.fillStyle = hexAlpha(row.col, 0.78);
    if (idx === 4) { ctx.shadowColor = row.col; ctx.shadowBlur = 0; }
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = "#050607";
    ctx.font = '700 8.5px ui-monospace, "SF Mono", Menlo, monospace';
    if (fw > 48) ctx.fillText(`${row.bytes}B (${Math.round(row.ratio * 100)}%)`, bx + 6, cy + 0.5);

    ctx.font = MONO_XS;
    ctx.fillStyle = idx === 4 ? row.col : PAL.muted;
    ctx.textAlign = "right";
    ctx.fillText(row.note, gx + leftW - 6, cy);
  });
  ctx.restore();

  if (!compact) {
    const rx = gx + leftW + 14;
    const rw = gw - leftW - 14;
    ctx.save();
    ctx.strokeStyle = PAL.hairline;
    ctx.beginPath();
    ctx.moveTo(rx - 7, botY);
    ctx.lineTo(rx - 7, botY + botH);
    ctx.stroke();

    ctx.font = MONO_XS;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = PAL.accent;
    ctx.fillText(`CONTAINER WIRE (${c.container.split(" ")[0]} · ${c.containerBytes}B · ${c.containerOk ? "VALID" : "ERR"})`, rx, botY + 2);
    ctx.fillStyle = PAL.cyan;
    const maxChars = Math.max(30, Math.floor(rw / 6.1));
    ctx.fillText(c.containerHeadHex.slice(0, maxChars), rx, botY + 18);
    ctx.fillText(c.containerHeadHex.slice(maxChars, maxChars * 2), rx, botY + 32);

    ctx.fillStyle = ok ? PAL.emerald : PAL.fault;
    ctx.fillText(`BFLC FRAME (${c.bflcBytes}B · CRC-16/IBM 0x8005)`, rx, botY + 54);
    ctx.fillStyle = PAL.ink;
    ctx.fillText(`HDR: ${c.bflcHeadHex.slice(0, maxChars - 5)}`, rx, botY + 70);
    ctx.fillStyle = ok ? PAL.emerald : PAL.fault;
    ctx.fillText(`TAIL: ${c.bflcTailHex} · EXP ${c.crc16Expected} · ACT ${c.crc16Actual}`, rx, botY + 86);
    ctx.fillStyle = ok ? PAL.muted : PAL.fault;
    ctx.fillText(
      ok
        ? `VERIFIED 128/128 BIT-EXACT · SAVINGS ${c.losslessSavingsPct}% VS PCM16`
        : `TAMPER INJECTED AT BYTE[${c.tamperPos}] (^0x40) · FAIL-CLOSED`,
      rx,
      botY + 104
    );
    ctx.restore();
  }
  return { c, ok };
}

function renderStage3Deck(dk, { c, ok }, dt) {
  const knobSpecs = [
    {
      id: "codec_container", label: "CONTAINER", shortLabel: "FORMAT",
      min: 0, max: 2, step: 1, def: 0, value: c.containerId, discrete: true, color: PAL.cyan,
      format: (v) => CONTAINER_SHORT[Math.round(v)] || "BWF",
      apply: (v) => wasm.codec_action(1, Math.round(v)),
    },
    {
      id: "codec_signal", label: "PCM SIGNAL", shortLabel: "SIGNAL",
      min: 0, max: 2, step: 1, def: 0, value: c.signalId, discrete: true, color: PAL.gold,
      format: (v) => CODEC_SIGNALS[Math.round(v)] || "VOCAL",
      apply: (v) => wasm.codec_action(3, Math.round(v)),
    },
  ];
  const switchSpecs = [
    { id: "c-bwf", label: "BWF", active: c.containerId === 0, color: PAL.cyan, onClick: () => wasm.codec_action(1, 0) },
    { id: "c-rf64", label: "RF64", active: c.containerId === 1, color: PAL.cyan, onClick: () => wasm.codec_action(1, 1) },
    { id: "c-aiff", label: "AIFF", active: c.containerId === 2, color: PAL.cyan, onClick: () => wasm.codec_action(1, 2) },
    {
      id: "c-tamper",
      label: c.tamperInjected ? (W < 540 ? "CLEAN" : "RESTORE CLEAN") : (W < 540 ? "TAMPER" : "CRC TAMPER"),
      active: c.tamperInjected,
      color: c.tamperInjected ? PAL.fault : PAL.gold,
      onClick: () => {
        wasm.codec_action(c.tamperInjected ? 4 : 2, 0);
        audio.chime(c.tamperInjected ? 0.9 : 0.15, 0);
      },
    },
  ];
  layoutAndDrawDeck(dk, 3, "BWF / LOSSLESS", ok ? PAL.gold : PAL.fault, knobSpecs, switchSpecs, dt);
}

// ---- Master Frame Renderer ----
function render(dt = 0.016) {
  if (!ctx || !wasm) return;
  computeLayout();
  const mode = wasm.get_mode();
  currentMode = mode;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1. Anodized obsidian hardware bed with cursor-reactive directional sheen
  paintAnodizedSurface(ctx, W, H, PAL, lightPos.x, lightPos.y);

  // Subtle horizontal micro-machined aluminum texture lines
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.012)";
  for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 1);
  ctx.restore();

  // 2. Hero full-width recessed optical glass well
  const sc = layout.scope;
  const dk = layout.deck;
  drawGlassWell(ctx, sc.x, sc.y, sc.w, sc.h, 14, PAL, STAGE_GLOWS[mode]);
  drawCornerReticles(sc, STAGE_GLOWS[mode]);

  // 3. Stage scope content clipped cleanly with StageTransition optical wipe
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
  if (mode === 0) stageState = renderStage0Scope(sc, dt);
  else if (mode === 1) stageState = renderStage1Scope(sc);
  else if (mode === 2) stageState = renderStage2Scope(sc);
  else stageState = renderStage3Scope(sc);

  // 4. Interactive MagneticCrosshair2D inside hero optical scope
  const inScope = ptr.inside && !ptr.dragKnob &&
    ptr.x >= sc.x && ptr.x <= sc.x + sc.w && ptr.y >= sc.y && ptr.y <= sc.y + sc.h;
  crosshair.visible = inScope;
  if (inScope) {
    crosshair.update(ptr.x, ptr.y, snapCandidates, 28, dt);
    if (!crosshair.snapped && scopeReadoutFn) {
      crosshair.label = scopeReadoutFn(ptr.x, ptr.y);
    }
    const chColor = mode === 0 ? PAL.cyan : mode === 1 ? PAL.emerald : mode === 2 ? PAL.accent : PAL.gold;
    crosshair.draw(ctx, sc, chColor);
  }
  ctx.restore();

  // Optical wipe luminous scanline edge glow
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

  // 5. Sleek Bottom Machined Hardware Strip (OUTSIDE scope clip!)
  if (mode === 0) renderStage0Deck(dk, stageState, dt);
  else if (mode === 1) renderStage1Deck(dk, stageState, dt);
  else if (mode === 2) renderStage2Deck(dk, stageState, dt);
  else renderStage3Deck(dk, stageState, dt);
}

// ---- Pointer & Keyboard Interaction (Knobs, Switches, Crosshair, Tabs) ----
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
        // Double-click resets knob to default!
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

// ---- Register Global MCP Bridge Before Async WASM Fetch ----
const api = {
  snapshot, getState: snapshot, setMode, setParam, step, runAction, dispatch,
  callTool, callMcp, setEdges, setReducedMotion, attachWasm,
};
if (typeof window !== "undefined") window.__bloodmagic = api;

async function boot() {
  resize();
  bindEvents();
  const qs = new URLSearchParams(window.location.search);
  const qEdges = qs.get("edges");
  if (qEdges) setEdges(qEdges);
  if (qs.get("reduced") === "1") setReducedMotion(true);

  try {
    const resp = await fetch("audio_master_studio.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    attachWasm(await resp.arrayBuffer());
    const urlMode = qs.get("mode");
    if (urlMode !== null && /^[0-3]$/.test(urlMode)) {
      wasm.set_mode(Number(urlMode));
      currentMode = Number(urlMode);
    }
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
