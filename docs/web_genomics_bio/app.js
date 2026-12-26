// SPDX-License-Identifier: MIT
// Studio #75 — Genomics & Molecular Biology Pure 2D/2.5D Tactile Workbench
// Lib-first on ../shared/{tactile_2d.js, motion_fx.js, tactile_audio.js, lumen_hud.css}
// Driven by zero-import freestanding Blood WASM (./web_genomics_bio.wasm)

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
const stage = $("stage");
const ctx = stage.getContext("2d");
const knobCanvas = $("knob-deck");
const kctx = knobCanvas.getContext("2d");
const PAL = SURFACE_PALETTES.anodizedObsidian;

const FONT_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", system-ui, sans-serif';
const FONT_MONO = 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';

const MODES = ["seq_align", "phylo_tree", "rna_fold", "protein_chem"];
const ALN_PRESETS = ["Hemoglobin", "Zinc Finger", "TATA DNA", "CRISPR Indel"];
const PHY_PRESETS = ["Primate Cyt-b", "Long-Branch", "Ultrametric"];
const PHY_MODELS = ["JC69", "K2P", "p-dist"];
const PHY_TAXA = ["Human", "Chimp", "Gorilla", "Orang", "Gibbon", "Macaque"];
const RNA_PRESETS = ["UUCG Hairpin", "GNRA Loop", "Tandem Stems", "Cloverleaf"];
const PRO_PRESETS = ["TM Channel", "Acidic Helix", "Basic Defensin", "Kinase ORF"];

// Exact WASM linear memory offsets (matching examples/web_genomics_bio/src/main.blood)
const OFF = {
  ALN_DP: 1024, ALN_Q: 18000, ALN_T: 18064, ALN_AQ: 18128, ALN_AT: 18224, ALN_CIGAR: 18320,
  ALN_FMTXT: 18416, ALN_FMPAT: 18512, ALN_BWT: 18544, ALN_FM_HITS: 18880, ALN_PATH: 19136,
  PHY_SEQS: 20480, PHY_DMAT: 20736, PHY_PMAT: 20992, PHY_NODES: 21248,
  RNA_SEQ: 28672, RNA_DB: 28736, RNA_PAIRS: 28928, RNA_MTN: 29184, RNA_BPP: 65984, RNA_ENT: 71168,
  PRO_DNA: 73728, PRO_AA: 74112, PRO_SS: 74208, PRO_ORFS: 74368, PRO_TITR: 74624, PRO_KD: 74880, PRO_KD_RAW: 75392, PRO_TM: 75904,
  ALN_SNAP: 81920, PHY_SNAP: 82944, RNA_SNAP: 83968, PRO_SNAP: 84992,
};

// Global state register indices (basePtr + index * 4)
const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  ALN_PRESET: 16, ALN_LOCAL: 17, ALN_MATRIX: 18, ALN_GAP_OPEN: 19, ALN_GAP_EXT: 20, ALN_FM_PAT: 21,
  ALN_SCORE: 22, ALN_VERIFIED: 23, ALN_QLEN: 24, ALN_TLEN: 25, ALN_ALEN: 26, ALN_CIGAR_LEN: 27,
  ALN_MATCHES: 28, ALN_GAPS: 29, ALN_PATH_LEN: 30, ALN_FM_TLEN: 31, ALN_FM_PLEN: 32, ALN_FM_CNT: 33, ALN_RUNS: 34, ALN_SNAP_LEN: 35,
  PHY_PRESET: 40, PHY_MODEL: 41, PHY_ALGO: 42, PHY_PERTURB: 43, PHY_TAXA: 44, PHY_NODES: 45, PHY_ROOT: 46,
  PHY_TOT_LEN: 47, PHY_RMSE: 48, PHY_MAX_ERR: 49, PHY_RF_DIST: 50, PHY_RF_REF: 51, PHY_ULTRAMETRIC: 52, PHY_EVALS: 53, PHY_SNAP_LEN: 54,
  RNA_PRESET: 64, RNA_ALGO: 65, RNA_TEMP_C: 66, RNA_MIN_LOOP: 67, RNA_LEN: 68, RNA_MFE_CAL: 69,
  RNA_PAIRS: 70, RNA_NUSS_PAIRS: 71, RNA_STEMS: 72, RNA_GNRA: 73, RNA_ENS_DG: 74, RNA_MEAN_ENT: 75, RNA_MAX_MTN: 76, RNA_EVALS: 77, RNA_SNAP_LEN: 78,
  PRO_PRESET: 88, PRO_PH_X10: 89, PRO_TM_WIN: 90, PRO_TM_THR_X10: 91, PRO_MASS_MODE: 92, PRO_DNA_LEN: 93, PRO_AA_LEN: 94,
  PRO_ORF_CNT: 95, PRO_BEST_FRAME: 96, PRO_MW: 97, PRO_EXT_RED: 98, PRO_EXT_OX: 99, PRO_PI: 100, PRO_Q_PROBE: 101,
  PRO_GRAVY: 102, PRO_TM_CNT: 103, PRO_HELIX_PCT: 104, PRO_SHEET_PCT: 105, PRO_TURN_PCT: 106, PRO_KD_LEN: 107, PRO_EVALS: 108, PRO_SNAP_LEN: 109,
};

// Parse URL parameters synchronously so initial tab & snapshot reflect ?mode=N & ?reduced=1 immediately
const bootQuery = new URLSearchParams(window.location.search);
let bootMode = 0;
if (bootQuery.has("mode")) {
  const m = Number(bootQuery.get("mode"));
  if (Number.isInteger(m) && m >= 0 && m < 4) bootMode = m;
}
let reducedMotion = bootQuery.has("reduced")
  ? bootQuery.get("reduced") === "1"
  : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
document.documentElement.dataset.reducedMotion = String(reducedMotion);

// Runtime state
let wasm = null;
let memory = null;
let basePtr = 0;
let telPtr = 0;
let snapPtrs = [0, 0, 0, 0];
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let W = 1280, H = 640, dpr = 1;
let KW = 300, KH = 104;
let lastTs = 0;
let simTime = 0;
let lastSwitchKey = "";
let hoverTarget = null;

// Shared motion & tactile engines
const cam = new CanvasCamera2D();
const crosshair = new MagneticCrosshair2D();
const audio = new TactileAudioEngine();
const transition = new StageTransition();
const sheen = bindCursorSheen(document.documentElement);
let lightPos = { x: 0.5, y: 0.3 };

const kCounters = [
  new KineticCounter($("m0-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m1-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m2-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m3-v"), { preset: SPRING_PRESETS.snappy }),
];

const knobSprings = [
  new SpringValue(0.5, SPRING_PRESETS.tactile),
  new SpringValue(0.5, SPRING_PRESETS.tactile),
  new SpringValue(0.5, SPRING_PRESETS.tactile),
];

// Interactive regions refreshed per render
let snapCandidates = [];
let hitZones = [];
let phScrubRect = null;
let activeKnobSpecs = [];
let activeKnobIdx = -1;
let hoveredKnobIdx = -1;
let knobDrag = { active: false, idx: -1, startY: 0, startVal: 0 };

const ptr = {
  sx: 0, sy: 0, wx: 0, wy: 0, inside: false,
  mode: "idle", // "idle" | "pan" | "scrub_ph"
  lastX: 0, lastY: 0,
};

const decoder = new TextDecoder("utf-8");
const gU32 = () => new Uint32Array(memory.buffer, basePtr, 128);
const gI32 = () => new Int32Array(memory.buffer, basePtr, 128);
const gF32 = () => new Float32Array(memory.buffer, basePtr, 128);
const telU32 = () => new Uint32Array(memory.buffer, telPtr, 120);
const gU32At = (off, n) => new Uint32Array(memory.buffer, basePtr + off, n);
const gI32At = (off, n) => new Int32Array(memory.buffer, basePtr + off, n);
const gF32At = (off, n) => new Float32Array(memory.buffer, basePtr + off, n);
const utf8 = (off, len) => len ? decoder.decode(new Uint8Array(memory.buffer, basePtr + off, len)) : "";
const snapStr = (m, len) => len ? decoder.decode(new Uint8Array(memory.buffer, snapPtrs[m], len)) : "{}";
const hex32 = (v) => "0x" + (v >>> 0).toString(16).padStart(8, "0");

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

function residueColor(ch, isProtein) {
  if (!isProtein) {
    if (ch === "A") return "#9bd8b2";
    if (ch === "T" || ch === "U") return "#f6cb73";
    if (ch === "G") return "#ff6b35";
    if (ch === "C") return "#9ccbdb";
    return "#9da7aa";
  }
  if ("AVILMFWP".includes(ch)) return "#f6cb73";
  if ("STNQYC".includes(ch)) return "#9ccbdb";
  if ("KRH".includes(ch)) return "#9bd8b2";
  if ("DE".includes(ch)) return "#ff5e72";
  if (ch === "G") return "#c5cbcb";
  return "#9da7aa";
}

function applyModeTabUi(mode) {
  for (let i = 0; i < 4; i++) {
    const btn = $("mode-" + i);
    if (!btn) continue;
    const active = i === mode;
    btn.classList.toggle("is-active", active);
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-current", active ? "true" : "false");
    btn.setAttribute("aria-selected", active ? "true" : "false");
    btn.tabIndex = active ? 0 : -1;
  }
}

// Immediately reflect ?mode=N on DOM tabs before WASM finishes resolving
applyModeTabUi(bootMode);

function buildState() {
  if (!wasm || !memory) {
    return {
      studio: "web_genomics_bio",
      studio_id: 75,
      status: "loading",
      mode: MODES[bootMode] || "seq_align",
      mode_index: bootMode,
      running: false,
      frame: 0,
      hash: "0x00000000",
    };
  }
  const u = gU32();
  const t = telU32();
  const modeIdx = wasm.get_mode();
  return {
    studio: "web_genomics_bio",
    studio_id: 75,
    milestone: true,
    mode: MODES[modeIdx] || "seq_align",
    mode_index: modeIdx,
    running: Boolean(t[G.RUN]),
    frame: t[G.FRAME],
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    seq_align: JSON.parse(snapStr(0, u[G.ALN_SNAP_LEN])),
    phylo_tree: JSON.parse(snapStr(1, u[G.PHY_SNAP_LEN])),
    rna_fold: JSON.parse(snapStr(2, u[G.RNA_SNAP_LEN])),
    protein_chem: JSON.parse(snapStr(3, u[G.PRO_SNAP_LEN])),
  };
}

function mcpCall(req) {
  const id = req && req.id !== undefined ? req.id : 1;
  const method = req && req.method ? req.method : "";
  if (!wasm) return { jsonrpc: "2.0", id, error: { code: -32000, message: "WASM initializing" } };
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_genomics_bio", version: "0.2.0" }, capabilities: { tools: {} } } };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return {
      jsonrpc: "2.0", id,
      result: {
        tools: [
          { name: "get_state", description: "Return deterministic Studio #75 Bioinformatics snapshot across all 4 engines." },
          { name: "set_mode", description: "Switch active mode (0=seq_align, 1=phylo_tree, 2=rna_fold, 3=protein_chem)." },
          { name: "align_action", description: "Seq align action (1=preset 0..3, 2=toggle SW/NW, 3=toggle BLOSUM62/DNA, 4=fm_pat 0..3, 5=reset)." },
          { name: "phylo_action", description: "Phylo action (1=preset 0..2, 2=toggle NJ/UPGMA, 3=model 0..2, 4=perturb 0..10, 5=reset)." },
          { name: "rna_action", description: "RNA action (1=preset 0..3, 2=toggle Zuker/Nussinov, 3=temp_c 10..85, 4=min_loop, 5=reset)." },
          { name: "protein_action", description: "Protein action (1=preset 0..3, 2=ph_x10 0..140, 3=toggle mass mode, 4=tm_win 5..21, 5=reset)." },
          { name: "set_param", description: "Set parameter pid (3=gap_open, 4=gap_ext, 5=fm_pat, 11=model, 13=perturb, 22=temp_c, 23=min_loop, 31=ph_x10, 32=tm_win, 33=tm_thr_x10)." },
        ],
      },
    };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_mode") selectMode(Number(a.mode || 0), false);
    else if (p.name === "align_action") { wasm.align_action(Number(a.act || 1), Number(a.arg || 0)); syncUi(false); }
    else if (p.name === "phylo_action") { wasm.phylo_action(Number(a.act || 1), Number(a.arg || 0)); syncUi(false); }
    else if (p.name === "rna_action") { wasm.rna_action(Number(a.act || 1), Number(a.arg || 0)); syncUi(false); }
    else if (p.name === "protein_action") { wasm.protein_action(Number(a.act || 1), Number(a.arg || 0)); syncUi(false); }
    else if (p.name === "set_param") { wasm.set_param(Number(a.pid || 0), Number(a.val || 0)); syncUi(false); }
    else { wasm.mcp_exec(6, 0, 0); syncUi(false); }
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

// Synchronous pre-WASM registration required by browser harness probes
window.__bloodmagic = {
  call: mcpCall,
  getState: buildState,
  snapshot: buildState,
  set_mode: (m) => { if (!wasm) { bootMode = Math.max(0, Math.min(3, Number(m) | 0)); applyModeTabUi(bootMode); return bootMode; } selectMode(m, false); return wasm.get_mode(); },
  set_run: (r) => { if (!wasm) return 0; const v = wasm.set_run(Number(r)); syncUi(false); return v; },
  set_param: (pid, val) => { if (!wasm) return 0; const v = wasm.set_param(Number(pid), Number(val)); syncUi(false); return v; },
  align_action: (act, arg) => { if (!wasm) return 0; const v = wasm.align_action(Number(act), Number(arg || 0)); syncUi(false); return v; },
  phylo_action: (act, arg) => { if (!wasm) return 0; const v = wasm.phylo_action(Number(act), Number(arg || 0)); syncUi(false); return v; },
  rna_action: (act, arg) => { if (!wasm) return 0; const v = wasm.rna_action(Number(act), Number(arg || 0)); syncUi(false); return v; },
  protein_action: (act, arg) => { if (!wasm) return 0; const v = wasm.protein_action(Number(act), Number(arg || 0)); syncUi(false); return v; },
  mcp_exec: (op, arg, val) => { if (!wasm) return 0; const v = wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)); syncUi(false); return v; },
  exports: null,
};

function selectMode(nextMode, withAudio = true) {
  const clamped = Math.max(0, Math.min(3, Number(nextMode) | 0));
  if (!wasm) {
    bootMode = clamped;
    applyModeTabUi(clamped);
    return;
  }
  const prev = wasm.get_mode();
  wasm.set_mode(clamped);
  if (clamped !== prev) {
    hoverTarget = null;
    cam.reset();
    transition.trigger(reducedMotion);
    if (withAudio) audio.modeSwell(clamped);
  }
  syncUi(true);
}

// =========================================================================
// TACTILE ROTARY ENCODER SPECS & HARDWARE DECK
// =========================================================================
function getKnobSpecs() {
  if (!wasm || !memory) return [];
  const u = gU32();
  const mode = wasm.get_mode();
  if (mode === 0) {
    const fmPat = utf8(OFF.ALN_FMPAT, u[G.ALN_FM_PLEN]) || `P${u[G.ALN_FM_PAT]}`;
    const defOpen = u[G.ALN_PRESET] < 2 ? 11 : 4;
    return [
      { pid: 3, label: "GAP OPEN", min: 1, max: 15, step: 1, val: u[G.ALN_GAP_OPEN], def: defOpen, color: PAL.accent, fmt: (v) => `-${Math.round(v)}` },
      { pid: 4, label: "GAP EXT", min: 1, max: 6, step: 1, val: u[G.ALN_GAP_EXT], def: 1, color: PAL.gold, fmt: (v) => `-${Math.round(v)}` },
      { pid: 5, label: "FM QUERY", min: 0, max: 3, step: 1, val: u[G.ALN_FM_PAT], def: 0, color: PAL.cyan, fmt: () => fmPat.slice(0, 7) },
    ];
  }
  if (mode === 1) {
    return [
      { pid: 13, label: "MUTATIONS", min: 0, max: 10, step: 1, val: u[G.PHY_PERTURB], def: 0, color: PAL.accent, fmt: (v) => `${Math.round(v)} mut` },
      { pid: 11, label: "SUBST MODEL", min: 0, max: 2, step: 1, val: u[G.PHY_MODEL], def: 1, color: PAL.cyan, fmt: (v) => PHY_MODELS[Math.round(v)] || "K2P" },
    ];
  }
  if (mode === 2) {
    return [
      { pid: 22, label: "TEMP °C", min: 10, max: 85, step: 1, val: u[G.RNA_TEMP_C], def: 37, color: PAL.accent, fmt: (v) => `${Math.round(v)}°C` },
      { pid: 23, label: "MIN LOOP", min: 3, max: 5, step: 1, val: u[G.RNA_MIN_LOOP], def: 3, color: PAL.emerald, fmt: (v) => `${Math.round(v)} nt` },
    ];
  }
  return [
    { pid: 31, label: "PROBE pH", min: 0, max: 140, step: 1, val: u[G.PRO_PH_X10], def: 74, color: PAL.accent, fmt: (v) => `pH ${(v * 0.1).toFixed(1)}` },
    { pid: 32, label: "KD WINDOW", min: 5, max: 21, step: 2, val: u[G.PRO_TM_WIN], def: 19, color: PAL.emerald, fmt: (v) => `${Math.round(v)} aa` },
    { pid: 33, label: "TM THRESH", min: 5, max: 30, step: 1, val: u[G.PRO_TM_THR_X10], def: 16, color: PAL.gold, fmt: (v) => (v * 0.1).toFixed(1) },
  ];
}

function renderKnobDeck(dt) {
  if (!kctx) return;
  kctx.save();
  kctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  kctx.clearRect(0, 0, KW, KH);

  // Machined subtle dark-slate sheen inside encoder well
  const bg = kctx.createLinearGradient(0, 0, 0, KH);
  bg.addColorStop(0, "#0e1012");
  bg.addColorStop(1, "#050607");
  kctx.fillStyle = bg;
  kctx.fillRect(0, 0, KW, KH);

  activeKnobSpecs = getKnobSpecs();
  const n = activeKnobSpecs.length;
  if (n === 0) {
    kctx.restore();
    return;
  }

  const slotW = KW / n;
  const radius = Math.min(22, Math.max(16, slotW * 0.21));
  const cy = KH * 0.41;

  for (let i = 0; i < n; i++) {
    const s = activeKnobSpecs[i];
    const cx = slotW * (i + 0.5);
    s._cx = cx;
    s._cy = cy;
    s._r = radius + 12;

    const norm = (s.val - s.min) / Math.max(1e-6, s.max - s.min);
    knobSprings[i].retarget(norm, reducedMotion || (knobDrag.active && knobDrag.idx === i));
    knobSprings[i].step(dt);

    // Subtle divider between encoder bays
    if (i > 0) {
      kctx.strokeStyle = "rgba(255,255,255,0.06)";
      kctx.lineWidth = 1;
      kctx.beginPath();
      kctx.moveTo(Math.round(slotW * i) + 0.5, 10);
      kctx.lineTo(Math.round(slotW * i) + 0.5, KH - 10);
      kctx.stroke();
    }

    drawRotaryKnob(kctx, {
      x: cx,
      y: cy,
      radius,
      value: knobSprings[i].x,
      label: s.label,
      readout: s.fmt(s.val),
      active: i === activeKnobIdx || i === hoveredKnobIdx,
      color: s.color,
      pal: PAL,
    });
  }
  kctx.restore();
}

function setKnobSpecValue(spec, rawVal) {
  if (!wasm || !spec) return;
  let v = Math.max(spec.min, Math.min(spec.max, rawVal));
  v = spec.min + Math.round((v - spec.min) / spec.step) * spec.step;
  v = Math.max(spec.min, Math.min(spec.max, v));
  if (v !== spec.val) {
    wasm.set_param(spec.pid, v);
    const norm = (v - spec.min) / Math.max(1e-6, spec.max - spec.min);
    audio.sculptPing(0.15 + norm * 0.7, 0.45);
    syncUi(false);
  }
}

function buildSwitchDeck(mode, u) {
  const deck = $("switch-deck");
  if (!deck) return;
  const key = mode === 0
    ? `0:${u[G.ALN_PRESET]}:${u[G.ALN_LOCAL]}:${u[G.ALN_MATRIX]}`
    : mode === 1
      ? `1:${u[G.PHY_PRESET]}:${u[G.PHY_ALGO]}:${u[G.PHY_MODEL]}`
      : mode === 2
        ? `2:${u[G.RNA_PRESET]}:${u[G.RNA_ALGO]}`
        : `3:${u[G.PRO_PRESET]}:${u[G.PRO_MASS_MODE]}`;
  if (key === lastSwitchKey) return;
  lastSwitchKey = key;
  deck.textContent = "";

  const titles = [
    "SEQ ALIGN · GOTOH & FM-INDEX",
    "PHYLO TREE · NJ / UPGMA CLADOGRAM",
    "RNA FOLD · TURNER ZUKER & BPP",
    "PROTEIN CHEM · HYDROPATHY & pI",
  ];
  const swTitle = $("sw-title");
  if (swTitle) swTitle.textContent = titles[mode];

  const makeRow = (tag) => {
    const row = document.createElement("div");
    row.className = "bio-sw-row";
    const t = document.createElement("span");
    t.className = "bio-sw-tag";
    t.textContent = tag;
    row.appendChild(t);
    deck.appendChild(row);
    return row;
  };

  const addSw = (row, label, active, onClick, cls = "") => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `bio-sw-btn${active ? " is-active" : ""}${cls ? " " + cls : ""}`;
    btn.setAttribute("aria-pressed", String(Boolean(active)));
    const led = document.createElement("span");
    led.className = "bio-sw-led";
    led.setAttribute("aria-hidden", "true");
    btn.appendChild(led);
    btn.appendChild(document.createTextNode(label));
    btn.addEventListener("click", onClick);
    row.appendChild(btn);
  };

  if (mode === 0) {
    const r1 = makeRow("PRESET");
    ALN_PRESETS.forEach((name, idx) => {
      addSw(r1, name, u[G.ALN_PRESET] === idx, () => {
        wasm.align_action(1, idx);
        audio.chime(0.4 + idx * 0.14, (idx - 1.5) * 0.2);
        syncUi(false);
      });
    });
    const r2 = makeRow("ENGINE");
    addSw(r2, u[G.ALN_LOCAL] ? "SW LOCAL" : "NW GLOBAL", Boolean(u[G.ALN_LOCAL]), () => {
      wasm.align_action(2, 0);
      audio.chime(0.68, -0.2);
      syncUi(false);
    }, "is-cyan");
    addSw(r2, u[G.ALN_MATRIX] ? "BLOSUM62" : "DNA +2/-1", Boolean(u[G.ALN_MATRIX]), () => {
      wasm.align_action(3, 0);
      audio.chime(0.54, 0.2);
      syncUi(false);
    }, "is-emerald");
    addSw(r2, "RESET ALN", false, () => {
      wasm.align_action(5, 0);
      audio.chime(0.32, 0);
      syncUi(false);
    }, "is-reset");
  } else if (mode === 1) {
    const r1 = makeRow("CLADE");
    PHY_PRESETS.forEach((name, idx) => {
      addSw(r1, name, u[G.PHY_PRESET] === idx, () => {
        wasm.phylo_action(1, idx);
        audio.chime(0.42 + idx * 0.16, (idx - 1) * 0.25);
        syncUi(false);
      });
    });
    const r2 = makeRow("SOLVER");
    addSw(r2, u[G.PHY_ALGO] === 0 ? "SAITOU-NEI NJ" : "UPGMA CLOCK", u[G.PHY_ALGO] === 0, () => {
      wasm.phylo_action(2, 0);
      audio.chime(0.72, -0.2);
      syncUi(false);
    }, "is-emerald");
    PHY_MODELS.forEach((mname, idx) => {
      addSw(r2, mname, u[G.PHY_MODEL] === idx, () => {
        wasm.phylo_action(3, idx);
        audio.chime(0.5 + idx * 0.12, 0.2);
        syncUi(false);
      }, "is-cyan");
    });
    addSw(r2, "RESET", false, () => {
      wasm.phylo_action(5, 0);
      audio.chime(0.32, 0);
      syncUi(false);
    }, "is-reset");
  } else if (mode === 2) {
    const r1 = makeRow("MOTIF");
    RNA_PRESETS.forEach((name, idx) => {
      addSw(r1, name, u[G.RNA_PRESET] === idx, () => {
        wasm.rna_action(1, idx);
        audio.chime(0.42 + idx * 0.15, (idx - 1.5) * 0.2);
        syncUi(false);
      });
    });
    const r2 = makeRow("FOLDER");
    addSw(r2, u[G.RNA_ALGO] === 0 ? "ZUKER MFE (TURNER)" : "NUSSINOV MAX-BP", u[G.RNA_ALGO] === 0, () => {
      wasm.rna_action(2, 0);
      audio.chime(0.76, -0.15);
      syncUi(false);
    }, "is-emerald");
    addSw(r2, "37°C BIO", u[G.RNA_TEMP_C] === 37, () => {
      wasm.rna_action(3, 37);
      audio.chime(0.62, 0.15);
      syncUi(false);
    }, "is-cyan");
    addSw(r2, "RESET RNA", false, () => {
      wasm.rna_action(5, 0);
      audio.chime(0.32, 0);
      syncUi(false);
    }, "is-reset");
  } else {
    const r1 = makeRow("ORF");
    PRO_PRESETS.forEach((name, idx) => {
      addSw(r1, name, u[G.PRO_PRESET] === idx, () => {
        wasm.protein_action(1, idx);
        audio.chime(0.42 + idx * 0.15, (idx - 1.5) * 0.2);
        syncUi(false);
      });
    });
    const r2 = makeRow("CHEM");
    addSw(r2, u[G.PRO_MASS_MODE] ? "AVG MASS" : "MONOISOTOPIC", !u[G.PRO_MASS_MODE], () => {
      wasm.protein_action(3, 0);
      audio.chime(0.66, -0.2);
      syncUi(false);
    }, "is-cyan");
    addSw(r2, "pH 7.4 PHYS", u[G.PRO_PH_X10] === 74, () => {
      wasm.protein_action(2, 74);
      audio.chime(0.74, 0.1);
      syncUi(false);
    }, "is-emerald");
    addSw(r2, "RESET PRO", false, () => {
      wasm.protein_action(5, 0);
      audio.chime(0.32, 0);
      syncUi(false);
    }, "is-reset");
  }
}

function syncUi(instant = false) {
  if (!wasm || !memory) return;
  const u = gU32(), iv = gI32(), fv = gF32();
  const mode = wasm.get_mode();
  applyModeTabUi(mode);

  const runBtn = $("btn-run");
  if (runBtn) {
    const running = Boolean(u[G.RUN]);
    runBtn.textContent = running ? "Pause" : "Run";
    runBtn.classList.toggle("is-on", running);
  }
  const soundBtn = $("btn-sound");
  if (soundBtn) soundBtn.classList.toggle("is-on", audio.enabled);

  const proof = $("wasm-proof");
  if (proof) proof.textContent = `${importCount} IMP · ${(wasmBytes / 1024).toFixed(1)} KB · ${hex32(wasm.get_hash())}`;

  buildSwitchDeck(mode, u);

  const k0 = $("m0-k"), k1 = $("m1-k"), k2 = $("m2-k"), k3 = $("m3-k");
  const v0 = $("m0-v"), v1 = $("m1-v"), v2 = $("m2-v"), v3 = $("m3-v");
  if (mode === 0) {
    const alen = Math.max(1, u[G.ALN_ALEN]);
    const idPct = (u[G.ALN_MATCHES] * 100) / alen;
    const cigar = utf8(OFF.ALN_CIGAR, u[G.ALN_CIGAR_LEN]);
    k0.textContent = u[G.ALN_LOCAL] ? "SW SCORE" : "NW SCORE";
    k1.textContent = "IDENTITY";
    k2.textContent = "FM EXACT";
    k3.textContent = "SAM CIGAR";
    v0.className = u[G.ALN_VERIFIED] ? "bio-odo-v gold" : "bio-odo-v fault";
    v1.className = "bio-odo-v ok";
    v2.className = "bio-odo-v cyan";
    v3.className = "bio-odo-v";
    kCounters[0].format = (x) => `${Math.round(x)} · ${u[G.ALN_VERIFIED] ? "VERIFIED" : "ERR"}`;
    kCounters[1].format = (x) => `${x.toFixed(1)}% · ${u[G.ALN_GAPS]} GAP`;
    kCounters[2].format = (x) => `${Math.round(x)} HITS`;
    kCounters[3].format = () => cigar || "--";
    kCounters[0].set(iv[G.ALN_SCORE], instant);
    kCounters[1].set(idPct, instant);
    kCounters[2].set(u[G.ALN_FM_CNT], instant);
    kCounters[3].set(u[G.ALN_CIGAR_LEN], true);
  } else if (mode === 1) {
    k0.textContent = "TREE LEN";
    k1.textContent = "PATRISTIC RMSE";
    k2.textContent = "RF(NJ,UPGMA)";
    k3.textContent = "TOPOLOGY";
    v0.className = "bio-odo-v gold";
    v1.className = "bio-odo-v ok";
    v2.className = u[G.PHY_RF_DIST] === 0 ? "bio-odo-v ok" : "bio-odo-v cyan";
    v3.className = "bio-odo-v";
    kCounters[0].format = (x) => `${x.toFixed(3)} sub/site`;
    kCounters[1].format = (x) => x.toFixed(4);
    kCounters[2].format = (x) => `${Math.round(x)} · REF ${u[G.PHY_RF_REF]}`;
    kCounters[3].format = () => (u[G.PHY_ULTRAMETRIC] ? "ULTRAMETRIC" : "ADDITIVE");
    kCounters[0].set(fv[G.PHY_TOT_LEN], instant);
    kCounters[1].set(fv[G.PHY_RMSE], instant);
    kCounters[2].set(u[G.PHY_RF_DIST], instant);
    kCounters[3].set(u[G.PHY_ULTRAMETRIC], true);
  } else if (mode === 2) {
    k0.textContent = "MFE ΔG";
    k1.textContent = "BASE PAIRS";
    k2.textContent = "ENTROPY H";
    k3.textContent = "ENSEMBLE ΔG";
    v0.className = iv[G.RNA_MFE_CAL] < 0 ? "bio-odo-v gold" : "bio-odo-v fault";
    v1.className = "bio-odo-v ok";
    v2.className = "bio-odo-v cyan";
    v3.className = "bio-odo-v";
    kCounters[0].format = (x) => `${x.toFixed(2)} kcal/mol`;
    kCounters[1].format = (x) => `${Math.round(x)} BP · ${u[G.RNA_STEMS]} STEM`;
    kCounters[2].format = (x) => `${x.toFixed(3)} nats`;
    kCounters[3].format = (x) => `${(x / 1000).toFixed(2)} kcal`;
    kCounters[0].set(iv[G.RNA_MFE_CAL] / 1000, instant);
    kCounters[1].set(u[G.RNA_PAIRS], instant);
    kCounters[2].set(fv[G.RNA_MEAN_ENT], instant);
    kCounters[3].set(fv[G.RNA_ENS_DG], instant);
  } else {
    k0.textContent = "ISOELECTRIC pI";
    k1.textContent = `NET Q (pH ${(u[G.PRO_PH_X10] * 0.1).toFixed(1)})`;
    k2.textContent = "MOLECULAR WT";
    k3.textContent = "TM HELICES";
    v0.className = "bio-odo-v ok";
    v1.className = fv[G.PRO_Q_PROBE] >= 0 ? "bio-odo-v gold" : "bio-odo-v cyan";
    v2.className = "bio-odo-v cyan";
    v3.className = u[G.PRO_TM_CNT] > 0 ? "bio-odo-v gold" : "bio-odo-v";
    kCounters[0].format = (x) => `pI ${x.toFixed(2)}`;
    kCounters[1].format = (x) => `${x >= 0 ? "+" : ""}${x.toFixed(2)} e`;
    kCounters[2].format = (x) => `${x.toFixed(1)} Da`;
    kCounters[3].format = (x) => `${Math.round(x)} TM · GRAVY ${fv[G.PRO_GRAVY].toFixed(2)}`;
    kCounters[0].set(fv[G.PRO_PI], instant);
    kCounters[1].set(fv[G.PRO_Q_PROBE], instant);
    kCounters[2].set(fv[G.PRO_MW], instant);
    kCounters[3].set(u[G.PRO_TM_CNT], instant);
  }
}

// =========================================================================
// STAGE BACKDROP & HELPERS
// =========================================================================
function drawDraftingGrid(camState) {
  const step = 32;
  const z = camState.zoom;
  const vis = step * z;
  if (vis < 10) return;
  const ox = ((W * 0.5 + camState.x * z) % vis + vis) % vis;
  const oy = ((H * 0.5 + camState.y * z) % vis + vis) % vis;
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.055)";
  for (let x = ox; x < W; x += vis) {
    for (let y = oy; y < H; y += vis) ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
  }
  const major = vis * 4;
  const mx = ((W * 0.5 + camState.x * z) % major + major) % major;
  const my = ((H * 0.5 + camState.y * z) % major + major) % major;
  ctx.strokeStyle = "rgba(156, 203, 219, 0.032)";
  ctx.lineWidth = 1;
  for (let x = mx; x < W; x += major) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke(); }
  for (let y = my; y < H; y += major) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke(); }
  ctx.restore();
}

function drawStageHeader(x, y, w, eyebrow, title, badgeText, badgeColor = PAL.cyan) {
  ctx.save();
  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = "rgba(255, 190, 85, 0.85)";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(eyebrow, x, y + 10);

  ctx.font = `600 ${w < 540 ? 14 : 17}px ${FONT_SANS}`;
  ctx.fillStyle = PAL.ink;
  ctx.fillText(title, x, y + 29);

  if (badgeText && w > 440) {
    ctx.font = `600 9.5px ${FONT_MONO}`;
    const bw = ctx.measureText(badgeText).width + 16;
    drawPill(x + w - bw, y + 11, badgeText, {
      bg: hexAlpha(badgeColor, 0.11),
      border: hexAlpha(badgeColor, 0.34),
      color: badgeColor,
      h: 20,
    });
  }

  const grad = ctx.createLinearGradient(x, y + 38, x + w, y + 38);
  grad.addColorStop(0, "rgba(255, 190, 85, 0.36)");
  grad.addColorStop(0.4, "rgba(255, 255, 255, 0.10)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0.02)");
  ctx.strokeStyle = grad;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 38.5);
  ctx.lineTo(x + w, y + 38.5);
  ctx.stroke();
  ctx.restore();
}

function getFrame() {
  const padX = Math.max(14, Math.min(34, W * 0.028));
  const padY = Math.max(10, Math.min(20, H * 0.024));
  const fw = Math.min(1380, Math.max(300, W - padX * 2));
  const fh = Math.min(760, Math.max(320, H - padY * 2));
  return { x: -fw * 0.5, y: -fh * 0.5, w: fw, h: fh };
}

function screenToWorld(sx, sy) {
  const z = Math.max(0.25, cam.zoom.x);
  return {
    x: (sx - W * 0.5) / z - cam.x.x,
    y: (sy - H * 0.5) / z - cam.y.x,
  };
}

// =========================================================================
// MODE 0 — SEQUENCE ALIGNMENT RIBBON + GOTOH DP HEATMAP & GOLDEN TRACEBACK
// =========================================================================
function renderAlignStage(f) {
  const u = gU32(), iv = gI32();
  const qlen = u[G.ALN_QLEN], tlen = u[G.ALN_TLEN], alen = u[G.ALN_ALEN];
  const qStr = utf8(OFF.ALN_Q, qlen), tStr = utf8(OFF.ALN_T, tlen);
  const aq = utf8(OFF.ALN_AQ, alen), at = utf8(OFF.ALN_AT, alen);
  const cigar = utf8(OFF.ALN_CIGAR, u[G.ALN_CIGAR_LEN]);
  const fmTxt = utf8(OFF.ALN_FMTXT, u[G.ALN_FM_TLEN]), fmPat = utf8(OFF.ALN_FMPAT, u[G.ALN_FM_PLEN]);
  const bwt = utf8(OFF.ALN_BWT, u[G.ALN_FM_TLEN] + 1);
  const fmCnt = u[G.ALN_FM_CNT];
  const fmHits = Array.from(gU32At(OFF.ALN_FM_HITS, Math.min(32, fmCnt)));
  const isProt = u[G.ALN_MATRIX] !== 0;

  drawStageHeader(
    f.x, f.y, f.w,
    `STAGE 01 · GOTOH AFFINE DP (${u[G.ALN_LOCAL] ? "SMITH-WATERMAN LOCAL" : "NEEDLEMAN-WUNSCH GLOBAL"}) & BWT/FM-INDEX`,
    `Pairwise Sequence Alignment — ${ALN_PRESETS[u[G.ALN_PRESET]]}`,
    `${isProt ? "BLOSUM62" : "DNA +2/-1"} · SCORE ${iv[G.ALN_SCORE]} · ${u[G.ALN_VERIFIED] ? "VERIFIED" : "ERR"}`,
    u[G.ALN_VERIFIED] ? PAL.emerald : PAL.fault
  );

  const bodyY = f.y + 48;
  const bodyH = f.h - 48;
  const compact = f.w < 720;

  // Top Ribbon Well (~30% height): Color-coded DNA/Protein Alignment Ribbon + FM-Index Hit Tape
  const ribH = Math.max(122, Math.min(168, bodyH * 0.30));
  drawGlassWell(ctx, f.x, bodyY, f.w, ribH, 14, PAL, "rgba(255, 190, 85, 0.35)");

  ctx.save();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("PAIRWISE ALIGNMENT RIBBON", f.x + 14, bodyY + 17);
  drawPill(f.x + 194, bodyY + 8, `CIGAR ${cigar}`, {
    bg: "rgba(255, 190, 85, 0.12)", border: "rgba(255, 190, 85, 0.36)", color: PAL.gold, h: 17, padX: 6,
  });
  if (f.w > 560) {
    const idPct = alen ? ((u[G.ALN_MATCHES] * 100) / alen).toFixed(1) : "0.0";
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.emerald;
    ctx.fillText(`${u[G.ALN_MATCHES]}/${alen} IDENT (${idPct}%) · ${u[G.ALN_GAPS]} GAPS`, f.x + f.w - 14, bodyY + 17);
    ctx.textAlign = "left";
  }

  const labelW = compact ? 42 : 58;
  const trackX = f.x + 14 + labelW;
  const trackW = f.w - 28 - labelW;
  const cellW = Math.min(48, Math.max(10, trackW / Math.max(1, alen)));
  const tileW = Math.max(8, cellW - 4);
  const rowQ = bodyY + 34;
  const rowM = bodyY + 58;
  const rowT = bodyY + 72;

  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.fillText("QUERY", f.x + 14, rowQ + 9);
  ctx.fillText("TARGET", f.x + 14, rowT + 9);

  for (let k = 0; k < alen; k++) {
    const cx = trackX + k * cellW;
    const qa = aq[k], ta = at[k];
    const eq = qa === ta && qa !== "-";
    const gp = qa === "-" || ta === "-";
    const isHov = hoverTarget && hoverTarget.type === "aln_col" && hoverTarget.k === k;

    hitZones.push({ type: "aln_col", k, x: cx, y: rowQ, w: cellW, h: 56 });
    snapCandidates.push({ x: cx + tileW * 0.5, y: rowM + 4, label: `#${k + 1} ${qa}↔${ta} (${eq ? "MATCH" : gp ? "GAP" : "SUB"})` });

    const qCol = qa === "-" ? PAL.fault : residueColor(qa, isProt);
    const tCol = ta === "-" ? PAL.fault : residueColor(ta, isProt);

    // Query tile
    roundRect(ctx, cx, rowQ, tileW, 19, 4);
    ctx.fillStyle = hexAlpha(qCol, isHov ? 0.38 : (qa === "-" ? 0.16 : 0.22));
    ctx.fill();
    ctx.strokeStyle = hexAlpha(qCol, isHov ? 0.95 : 0.45);
    ctx.lineWidth = isHov ? 1.4 : 0.9;
    ctx.stroke();

    // Target tile
    roundRect(ctx, cx, rowT, tileW, 19, 4);
    ctx.fillStyle = hexAlpha(tCol, isHov ? 0.38 : (ta === "-" ? 0.16 : 0.22));
    ctx.fill();
    ctx.strokeStyle = hexAlpha(tCol, isHov ? 0.95 : 0.45);
    ctx.lineWidth = isHov ? 1.4 : 0.9;
    ctx.stroke();

    // Conservation connector
    ctx.textAlign = "center";
    ctx.font = `700 ${tileW < 13 ? 8.5 : 10.5}px ${FONT_MONO}`;
    ctx.fillStyle = "#f4f7fc";
    ctx.fillText(qa, cx + tileW * 0.5, rowQ + 10);
    ctx.fillText(ta, cx + tileW * 0.5, rowT + 10);

    if (eq) {
      ctx.strokeStyle = PAL.emerald;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx + tileW * 0.5, rowQ + 20);
      ctx.lineTo(cx + tileW * 0.5, rowT - 1);
      ctx.stroke();
    } else if (!gp) {
      ctx.fillStyle = PAL.gold;
      ctx.beginPath();
      ctx.arc(cx + tileW * 0.5, rowM + 4, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Integrated FM-Index Exact Hit Tape along bottom of top ribbon well
  const fmY = bodyY + ribH - 34;
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.beginPath();
  ctx.moveTo(f.x + 14, fmY - 7);
  ctx.lineTo(f.x + f.w - 14, fmY - 7);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = PAL.cyan;
  ctx.fillText(`FM-INDEX "${fmPat}"`, f.x + 14, fmY + 11);

  const fmStartX = f.x + (compact ? 116 : 158);
  const fmAvailW = Math.max(100, f.w - (fmStartX - f.x) - (compact ? 14 : 165));
  const fCell = Math.min(36, Math.max(8, fmAvailW / Math.max(1, fmTxt.length)));
  const hitMask = new Uint8Array(fmTxt.length);
  fmHits.forEach((off) => { for (let k = 0; k < fmPat.length && off + k < fmTxt.length; k++) hitMask[off + k] = 1; });

  for (let k = 0; k < fmTxt.length; k++) {
    const fx = fmStartX + k * fCell;
    const isHit = hitMask[k] === 1;
    if (isHit) {
      roundRect(ctx, fx, fmY + 1, fCell - 2, 19, 3);
      ctx.fillStyle = "rgba(255, 113, 61, 0.28)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 190, 85, 0.72)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.font = `${isHit ? "700" : "500"} ${fCell < 12 ? 8.5 : 10}px ${FONT_MONO}`;
    ctx.fillStyle = isHit ? "#ffffff" : PAL.muted;
    ctx.fillText(fmTxt[k], fx + (fCell - 2) * 0.5, fmY + 11);
  }
  if (!compact) {
    ctx.textAlign = "right";
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = fmCnt > 0 ? PAL.gold : PAL.muted;
    ctx.fillText(fmCnt > 0 ? `HITS [${fmHits.join(",")}]` : "0 MATCHES", f.x + f.w - 14, fmY + 11);
  }
  ctx.restore();

  // Bottom Main Split: DP Heatmap + Inspector
  const botY = bodyY + ribH + 12;
  const botH = Math.max(160, f.y + f.h - botY);
  const leftW = compact ? f.w : Math.floor(f.w * 0.65);
  const rightW = compact ? 0 : f.w - leftW - 14;

  // Left: Gotoh DP Score Heatmap with Glowing Golden Traceback Spine
  drawGlassWell(ctx, f.x, botY, leftW, botH, 14, PAL, "rgba(156, 203, 219, 0.30)");
  const dp = gI32At(OFF.ALN_DP, 36 * 36);
  const mx = f.x + 34, my = botY + 34;
  const mw = leftW - 48, mh = botH - 48;
  const cw = mw / Math.max(1, tlen), ch = mh / Math.max(1, qlen);

  let maxV = 1, minV = 0;
  for (let i = 1; i <= qlen; i++) {
    for (let j = 1; j <= tlen; j++) {
      const v = dp[i * 36 + j];
      if (v > -1e7) { if (v > maxV) maxV = v; if (v < minV) minV = v; }
    }
  }
  const span = Math.max(1, maxV - minV);

  for (let i = 1; i <= qlen; i++) {
    for (let j = 1; j <= tlen; j++) {
      const v = dp[i * 36 + j];
      const t = v < -1e7 ? 0 : Math.max(0, Math.min(1, (v - minV) / span));
      // Deep obsidian -> teal -> phosphor cyan -> warm amber highlight
      const r = Math.round(11 + t * t * 185);
      const g = Math.round(16 + Math.pow(t, 0.85) * 165);
      const b = Math.round(26 + (t < 0.7 ? t * 215 : 150 - (t - 0.7) * 180));
      const rx = mx + (j - 1) * cw;
      const ry = my + (i - 1) * ch;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(rx + 0.5, ry + 0.5, Math.max(1, cw - 1), Math.max(1, ch - 1));
    }
  }

  // Register sparse magnetic crosshair snap candidates on DP traceback nodes
  const plen = u[G.ALN_PATH_LEN];
  const path = gU32At(OFF.ALN_PATH, plen);
  const pathPts = [];
  for (let k = 0; k < plen; k++) {
    const pi = (path[k] >>> 16) & 0xffff;
    const pj = path[k] & 0xffff;
    const px = mx + (pj - 0.5) * cw;
    const py = my + (pi - 0.5) * ch;
    pathPts.push([px, py, pi, pj]);
    const score = dp[pi * 36 + pj];
    snapCandidates.push({
      x: px, y: py,
      label: `DP[${pi},${pj}] ${qStr[pi - 1] || "-"}↔${tStr[pj - 1] || "-"} = ${score}`,
    });
  }

  // Glowing Golden Traceback Spine
  if (pathPts.length > 1) {
    ctx.save();
    // Outer molten gold bloom
    ctx.strokeStyle = "rgba(255, 190, 85, 0.42)";
    ctx.lineWidth = 6.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = PAL.gold;
    ctx.shadowBlur = 0;
    ctx.beginPath();
    pathPts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();

    // Inner bright gold core
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffe59e";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Waypoint diamonds + peak starburst
    ctx.shadowBlur = 0;
    for (let k = 0; k < pathPts.length; k++) {
      const [px, py] = pathPts[k];
      const isPeak = k === 0;
      ctx.fillStyle = isPeak ? "#ffffff" : PAL.gold;
      ctx.beginPath();
      ctx.arc(px, py, isPeak ? 4.4 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Animated tracer pulse climbing toward optimal peak
    if (!reducedMotion) {
      const rev = 1 - ((simTime * 0.42) % 1);
      const pos = rev * (pathPts.length - 1);
      const i0 = Math.floor(pos);
      const i1 = Math.min(pathPts.length - 1, i0 + 1);
      const frac = pos - i0;
      const bx = pathPts[i0][0] + (pathPts[i1][0] - pathPts[i0][0]) * frac;
      const by = pathPts[i0][1] + (pathPts[i1][1] - pathPts[i0][1]) * frac;
      ctx.shadowColor = "#ffffff";
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Matrix axes labels
  ctx.save();
  ctx.font = `600 ${cw < 14 ? 8 : 9.5}px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  for (let j = 0; j < tlen; j++) {
    ctx.fillStyle = residueColor(tStr[j], isProt);
    ctx.fillText(tStr[j], mx + (j + 0.5) * cw, my - 5);
  }
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i < qlen; i++) {
    ctx.fillStyle = residueColor(qStr[i], isProt);
    ctx.fillText(qStr[i], mx - 6, my + (i + 0.5) * ch);
  }
  ctx.strokeStyle = PAL.rim;
  ctx.lineWidth = 1;
  ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);
  ctx.restore();

  // Right: Diagnostic Inspector Card (desktop / tablet)
  if (!compact && rightW > 180) {
    const rx = f.x + leftW + 14;
    drawGlassWell(ctx, rx, botY, rightW, botH, 14, PAL, "rgba(155, 216, 178, 0.28)");
    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.gold;
    ctx.textAlign = "left";
    ctx.fillText("SCORING & BWT DIAGNOSTICS", rx + 14, botY + 22);

    const rows = [
      ["ALGORITHM", u[G.ALN_LOCAL] ? "Smith-Waterman (Local)" : "Needleman-Wunsch (Global)", PAL.gold],
      ["MATRIX", isProt ? "NCBI BLOSUM62 (20×20)" : "DNA Simple (+2 / -1)", PAL.cyan],
      ["AFFINE GAPS", `open -${u[G.ALN_GAP_OPEN]} · extend -${u[G.ALN_GAP_EXT]}`, PAL.ink],
      ["DP OPTIMAL", `${iv[G.ALN_SCORE]} (${u[G.ALN_VERIFIED] ? "RE-VERIFIED" : "FAIL"})`, u[G.ALN_VERIFIED] ? PAL.emerald : PAL.fault],
      ["PATH CELLS", `${plen} traceback states`, PAL.gold],
      ["BWT(TEXT+$)", bwt.slice(0, 22), PAL.cyan],
      ["FM PATTERN", `"${fmPat}" (${fmTxt.length} bp ref)`, PAL.ink],
      ["FM MATCHES", `${fmCnt} exact offset${fmCnt === 1 ? "" : "s"}`, fmCnt > 0 ? PAL.emerald : PAL.muted],
    ];

    const rowStep = Math.min(29, (botH - 86) / rows.length);
    rows.forEach(([k, v, col], idx) => {
      const y = botY + 46 + idx * rowStep;
      ctx.font = `500 9px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.fillText(k, rx + 14, y);
      ctx.font = `600 10px ${FONT_MONO}`;
      ctx.fillStyle = col;
      ctx.textAlign = "right";
      ctx.fillText(v, rx + rightW - 14, y);
      if (idx < rows.length - 1) {
        ctx.strokeStyle = "rgba(255,255,255,0.045)";
        ctx.beginPath();
        ctx.moveTo(rx + 14, y + rowStep * 0.46);
        ctx.lineTo(rx + rightW - 14, y + rowStep * 0.46);
        ctx.stroke();
      }
    });

    // Conservation composition meter bar at bottom of inspector
    const barY = botY + botH - 32;
    const barW = rightW - 28;
    const mismatches = Math.max(0, alen - u[G.ALN_MATCHES] - u[G.ALN_GAPS]);
    const tot = Math.max(1, alen);
    const mW = (u[G.ALN_MATCHES] / tot) * barW;
    const sW = (mismatches / tot) * barW;
    const gW = (u[G.ALN_GAPS] / tot) * barW;

    ctx.textAlign = "left";
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`MATCH ${u[G.ALN_MATCHES]} · SUB ${mismatches} · GAP ${u[G.ALN_GAPS]}`, rx + 14, barY - 6);
    roundRect(ctx, rx + 14, barY, barW, 10, 5);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fill();
    if (mW > 0) { roundRect(ctx, rx + 14, barY, mW, 10, 5); ctx.fillStyle = PAL.emerald; ctx.fill(); }
    if (sW > 0) { ctx.fillStyle = PAL.gold; ctx.fillRect(rx + 14 + mW, barY, sW, 10); }
    if (gW > 0) { ctx.fillStyle = PAL.fault; ctx.fillRect(rx + 14 + mW + sW, barY, gW, 10); }
    ctx.restore();
  }
}

// =========================================================================
// MODE 1 — EDITORIAL ROOTED CLADOGRAM / PHYLOGRAM & DISTANCE MATRIX
// =========================================================================
function renderPhyloStage(f) {
  const u = gU32(), fv = gF32();
  const nn = u[G.PHY_NODES], root = u[G.PHY_ROOT], algo = u[G.PHY_ALGO];
  const nodesU = gU32At(OFF.PHY_NODES, 16 * 8);
  const nodesF = gF32At(OFF.PHY_NODES, 16 * 8);
  const dmat = gF32At(OFF.PHY_DMAT, 36);
  const seqs = utf8(OFF.PHY_SEQS, 96);
  const modelName = PHY_MODELS[u[G.PHY_MODEL]] || "K2P";

  drawStageHeader(
    f.x, f.y, f.w,
    `STAGE 02 · ${algo === 0 ? "SAITOU-NEI NEIGHBOR-JOINING" : "UPGMA ULTRAMETRIC CLUSTERING"} · ${modelName}`,
    `Phylogenetic Cladogram — ${PHY_PRESETS[u[G.PHY_PRESET]]}`,
    `${u[G.PHY_ULTRAMETRIC] ? "ULTRAMETRIC PASS" : "ADDITIVE NON-CLOCK"} · RF=${u[G.PHY_RF_DIST]} · RMSE ${fv[G.PHY_RMSE].toFixed(3)}`,
    algo === 0 ? PAL.emerald : PAL.cyan
  );

  const bodyY = f.y + 48;
  const bodyH = f.h - 48;
  const compact = f.w < 760;
  const leftW = compact ? f.w : Math.floor(f.w * 0.58);
  const rightW = compact ? 0 : f.w - leftW - 14;

  // Left: Editorial Phylogram Well
  drawGlassWell(ctx, f.x, bodyY, leftW, bodyH, 14, PAL, algo === 0 ? "rgba(155, 216, 178, 0.35)" : "rgba(156, 203, 219, 0.35)");
  drawPrecisionGraticule(ctx, f.x + 14, bodyY + 14, leftW - 28, bodyH - 28, 8, 6);

  const showSeqs = leftW > 520;
  const seqReserve = showSeqs ? 196 : 82;
  const gx = f.x + 34;
  const gy = bodyY + 48;
  const gw = Math.max(110, leftW - 44 - seqReserve);
  const gh = bodyH - 104;

  let maxX = 0.05;
  for (let i = 0; i < nn; i++) {
    const nx = nodesF[i * 8 + 5];
    if (nx > maxX) maxX = nx;
  }
  const sx = (x) => gx + (x / maxX) * gw;
  const sy = (y) => gy + y * gh;

  // Determine hovered taxon / node lineage highlight
  const hovNode = hoverTarget && hoverTarget.type === "phy_node" ? hoverTarget.idx : -1;
  const lineage = new Set();
  if (hovNode >= 0) {
    let cur = hovNode;
    while (cur < nn && !lineage.has(cur)) {
      lineage.add(cur);
      cur = nodesU[cur * 8];
    }
  }

  // Subtle clade guide ticks from tips to taxon labels
  for (let i = 0; i < 6; i++) {
    const cx = sx(nodesF[i * 8 + 5]);
    const cy = sy(nodesF[i * 8 + 6]);
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(cx + 8, cy);
    ctx.lineTo(gx + gw + 10, cy);
    ctx.stroke();
    ctx.restore();
  }

  // Orthogonal editorial phylogram branches with rounded elbows
  for (let i = 0; i < nn; i++) {
    const par = nodesU[i * 8];
    if (par >= nn) continue;
    const px = sx(nodesF[par * 8 + 5]), py = sy(nodesF[par * 8 + 6]);
    const cx = sx(nodesF[i * 8 + 5]), cy = sy(nodesF[i * 8 + 6]);
    const bl = nodesF[i * 8 + 4];
    const inLin = hovNode >= 0 && lineage.has(i);
    const dimmed = hovNode >= 0 && !inLin;

    ctx.save();
    const col = inLin ? PAL.gold : (i < 6 ? PAL.emerald : PAL.cyan);
    ctx.globalAlpha = dimmed ? 0.25 : 0.96;
    ctx.strokeStyle = col;
    ctx.lineWidth = inLin ? 2.8 : 2.1;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (inLin) { ctx.shadowColor = PAL.gold; ctx.shadowBlur = 0; }

    const corner = Math.min(8, Math.abs(cy - py) * 0.45, Math.abs(cx - px) * 0.45);
    const dirY = cy >= py ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(px, py);
    if (corner > 1.5) {
      ctx.lineTo(px, cy - dirY * corner);
      ctx.quadraticCurveTo(px, cy, px + corner, cy);
    } else {
      ctx.lineTo(px, cy);
    }
    ctx.lineTo(cx, cy);
    ctx.stroke();

    // Branch length label
    if (bl > 0.002 && Math.abs(cx - px) > 26) {
      ctx.shadowBlur = 0;
      ctx.font = `600 8.8px ${FONT_MONO}`;
      ctx.fillStyle = inLin ? PAL.gold : "rgba(182, 196, 216, 0.82)";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(bl.toFixed(3), (px + cx) * 0.5, cy - 4);
    }
    ctx.restore();
  }

  // Nodes, Taxa Labels & Aligned MSA Barcode Strips
  const s0 = seqs.slice(0, 16);
  for (let i = 0; i < nn; i++) {
    const cx = sx(nodesF[i * 8 + 5]);
    const cy = sy(nodesF[i * 8 + 6]);
    const isLeaf = i < 6;
    const isRoot = i === root;
    const isHov = hovNode === i;
    const bl = nodesF[i * 8 + 4];

    hitZones.push({ type: "phy_node", idx: i, x: cx - 14, y: cy - 14, w: isLeaf ? 140 : 28, h: 28 });
    snapCandidates.push({
      x: cx, y: cy,
      label: isLeaf ? `${PHY_TAXA[i]} · len=${bl.toFixed(3)}` : (isRoot ? "ROOT ANCHOR" : `CLADE #${i} · len=${bl.toFixed(3)}`),
    });

    ctx.save();
    const col = isRoot ? PAL.gold : (isLeaf ? PAL.accent : PAL.cyan);
    ctx.shadowColor = col;
    ctx.shadowBlur = 0;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx, cy, isHov ? 6.5 : (isLeaf ? 5 : 4.2), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (isLeaf) {
      const lx = gx + gw + 14;
      ctx.save();
      ctx.font = `600 11px ${FONT_MONO}`;
      ctx.fillStyle = isHov ? PAL.gold : PAL.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(PHY_TAXA[i], lx, cy);

      if (showSeqs) {
        const s = seqs.slice(i * 16, i * 16 + 16);
        const bx = lx + 64;
        for (let k = 0; k < 16; k++) {
          const mut = s[k] !== s0[k];
          const ch = s[k];
          const c = mut ? PAL.accent : residueColor(ch, false);
          roundRect(ctx, bx + k * 7.2, cy - 6, 5.8, 12, 2);
          ctx.fillStyle = hexAlpha(c, mut ? 0.85 : 0.24);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  // Calibrated Evolutionary Scale Bar
  const scaleY = bodyY + bodyH - 22;
  const barLen = Math.min(gw * 0.38, (0.1 / maxX) * gw);
  ctx.save();
  ctx.strokeStyle = PAL.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(gx, scaleY);
  ctx.lineTo(gx + barLen, scaleY);
  ctx.moveTo(gx, scaleY - 4);
  ctx.lineTo(gx, scaleY + 4);
  ctx.moveTo(gx + barLen, scaleY - 4);
  ctx.lineTo(gx + barLen, scaleY + 4);
  ctx.stroke();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.gold;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("0.10 subst/site", gx + barLen + 10, scaleY);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.muted;
  ctx.fillText(`PERTURB: ${u[G.PHY_PERTURB]} MUTS`, f.x + leftW - 14, scaleY);
  ctx.restore();

  // Right Side: Distance Matrix + Patristic Residuals
  if (!compact && rightW > 180) {
    const rx = f.x + leftW + 14;
    const matH = Math.floor(bodyH * 0.67);
    drawGlassWell(ctx, rx, bodyY, rightW, matH, 14, PAL, "rgba(156, 203, 219, 0.30)");

    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.cyan;
    ctx.textAlign = "left";
    ctx.fillText(`${modelName} PAIRWISE DISTANCE MATRIX`, rx + 14, bodyY + 21);

    const mx = rx + 62, my = bodyY + 48;
    const mw = rightW - 76, mh = matH - 62;
    const cw = mw / 6, ch = mh / 6;
    let maxD = 0.05;
    for (let i = 0; i < 36; i++) if (dmat[i] > maxD) maxD = dmat[i];

    for (let i = 0; i < 6; i++) {
      ctx.font = `600 9px ${FONT_MONO}`;
      ctx.fillStyle = hovNode === i ? PAL.gold : PAL.muted;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(PHY_TAXA[i], mx - 8, my + (i + 0.5) * ch);
      ctx.textAlign = "center";
      ctx.fillText(PHY_TAXA[i].slice(0, 4), mx + (i + 0.5) * cw, my - 10);

      for (let j = 0; j < 6; j++) {
        const d = dmat[i * 6 + j];
        const t = Math.min(1, d / maxD);
        const cx = mx + j * cw + 2, cy = my + i * ch + 2;
        const hi = hovNode === i || hovNode === j;
        roundRect(ctx, cx, cy, cw - 4, ch - 4, 5);
        if (i === j) {
          ctx.fillStyle = "rgba(255,255,255,0.03)";
        } else {
          const r = Math.round(16 + t * 210);
          const g = Math.round(30 + (1 - Math.abs(t - 0.5) * 1.4) * 115);
          const b = Math.round(48 + (1 - t) * 135);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
        }
        ctx.fill();
        if (hi && i !== j) {
          ctx.strokeStyle = PAL.gold;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        ctx.fillStyle = i === j ? "rgba(255,255,255,0.22)" : (t > 0.62 ? "#0e1012" : "#f3f2eb");
        ctx.font = `600 9.5px ${FONT_MONO}`;
        ctx.fillText(d.toFixed(2), cx + (cw - 4) * 0.5, cy + (ch - 4) * 0.52);

        if (i !== j) {
          snapCandidates.push({
            x: cx + (cw - 4) * 0.5, y: cy + (ch - 4) * 0.5,
            label: `${PHY_TAXA[i]}–${PHY_TAXA[j]}: ${d.toFixed(3)}`,
          });
        }
      }
    }
    ctx.restore();

    // Bottom Right: Patristic Fit & RF Diagnostics
    const resY = bodyY + matH + 12;
    const resH = bodyH - matH - 12;
    drawGlassWell(ctx, rx, resY, rightW, resH, 14, PAL, "rgba(255, 190, 85, 0.25)");
    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.gold;
    ctx.textAlign = "left";
    ctx.fillText("PATRISTIC FIT & ROBINSON-FOULDS", rx + 14, resY + 21);

    const stats = [
      ["PATRISTIC RMSE", fv[G.PHY_RMSE].toFixed(4), PAL.emerald],
      ["MAX RESIDUAL", fv[G.PHY_MAX_ERR].toFixed(4), PAL.cyan],
      ["RF (NJ vs UPGMA)", String(u[G.PHY_RF_DIST]), u[G.PHY_RF_DIST] === 0 ? PAL.emerald : PAL.gold],
      ["RF (vs REF)", String(u[G.PHY_RF_REF]), u[G.PHY_RF_REF] === 0 ? PAL.emerald : PAL.accent],
    ];
    const stepY = Math.min(24, (resH - 36) / stats.length);
    stats.forEach(([k, v, col], idx) => {
      const y = resY + 42 + idx * stepY;
      ctx.font = `500 9px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.fillText(k, rx + 14, y);
      ctx.font = `600 10.5px ${FONT_MONO}`;
      ctx.fillStyle = col;
      ctx.textAlign = "right";
      ctx.fillText(v, rx + rightW - 14, y);
    });
    ctx.restore();
  }
}

// =========================================================================
// MODE 2 — CIRCULAR RNA SECONDARY-STRUCTURE CHORD DIAGRAM & BPP MATRIX
// =========================================================================
function renderRnaStage(f) {
  const u = gU32(), iv = gI32(), fv = gF32();
  const n = Math.max(1, u[G.RNA_LEN]);
  const pcnt = u[G.RNA_PAIRS];
  const seq = utf8(OFF.RNA_SEQ, n);
  const db = utf8(OFF.RNA_DB, n);
  const pairs = gU32At(OFF.RNA_PAIRS, pcnt * 2);
  const mtn = gI32At(OFF.RNA_MTN, n);
  const bpp = gF32At(OFF.RNA_BPP, 36 * 36);
  const ent = gF32At(OFF.RNA_ENT, n);
  const mfeKcal = iv[G.RNA_MFE_CAL] / 1000;

  drawStageHeader(
    f.x, f.y, f.w,
    `STAGE 03 · TURNER NEAREST-NEIGHBOR ${u[G.RNA_ALGO] === 0 ? "ZUKER MFE" : "NUSSINOV"} & McCASKILL BPP`,
    `Circular RNA Secondary Structure — ${RNA_PRESETS[u[G.RNA_PRESET]]}`,
    `${mfeKcal.toFixed(2)} kcal/mol · ${pcnt} BP · ${u[G.RNA_TEMP_C]}°C${u[G.RNA_GNRA] ? " · GNRA" : ""}`,
    u[G.RNA_GNRA] ? PAL.gold : PAL.emerald
  );

  const bodyY = f.y + 48;
  const bodyH = f.h - 48;
  const compact = f.w < 760;
  const leftW = compact ? f.w : Math.floor(f.w * 0.58);
  const rightW = compact ? 0 : f.w - leftW - 14;

  // Left: Iconic Circular Chord Diagram + Bottom Dot-Bracket Ribbon
  drawGlassWell(ctx, f.x, bodyY, leftW, bodyH, 14, PAL, "rgba(255, 190, 85, 0.32)");

  const ribH = 58;
  const circleAreaH = bodyH - ribH - 12;
  const cx = f.x + leftW * 0.5;
  const cy = bodyY + circleAreaH * 0.5 + 4;
  const R = Math.max(70, Math.min(leftW * 0.40, circleAreaH * 0.42));

  // Subtle concentric calibration rings
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([2, 5]);
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.66, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Compute nucleotide ring coordinates (5' at top-right of gap, sweeping clockwise to 3')
  const gapAngle = 0.28;
  const startA = -Math.PI * 0.5 + gapAngle * 0.5;
  const sweepA = Math.PI * 2 - gapAngle;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = startA + (i / Math.max(1, n - 1)) * sweepA;
    pts.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, a });
  }

  // Backbone perimeter arc
  ctx.save();
  ctx.strokeStyle = "rgba(180, 198, 224, 0.24)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, R, startA, startA + sweepA);
  ctx.stroke();
  // 5' and 3' terminal markers cleanly separated at 12 o'clock
  ctx.font = `700 10px ${FONT_MONO}`;
  ctx.fillStyle = PAL.emerald;
  ctx.textAlign = "left";
  ctx.fillText("5'→", pts[0].x + 14, pts[0].y - 12);
  ctx.fillStyle = PAL.accent;
  ctx.textAlign = "right";
  ctx.fillText("←3'", pts[n - 1].x - 14, pts[n - 1].y - 12);
  ctx.restore();

  // Map partner index for hover spotlight
  const partner = new Int32Array(n).fill(-1);
  for (let k = 0; k < pcnt; k++) {
    const a = pairs[k * 2], b = pairs[k * 2 + 1];
    partner[a] = b;
    partner[b] = a;
  }
  const hovNt = hoverTarget && hoverTarget.type === "rna_nt" ? hoverTarget.idx : -1;

  // Draw Luminous Watson-Crick & Wobble Bezier Base-Pair Chords
  for (let k = 0; k < pcnt; k++) {
    const a = pairs[k * 2], b = pairs[k * 2 + 1];
    if (a >= n || b >= n) continue;
    const pa = pts[a], pb = pts[b];
    const pstr = seq[a] + seq[b];
    const isGC = pstr === "GC" || pstr === "CG";
    const isAU = pstr === "AU" || pstr === "UA";
    const col = isGC ? "#ff6b35" : (isAU ? "#9bd8b2" : "#9ccbdb");
    const prob = bpp[a * 36 + b];
    const isFocus = hovNt === a || hovNt === b;
    const dimmed = hovNt >= 0 && !isFocus;

    // Pull Bezier control point smoothly toward center based on angular separation
    const midX = (pa.x + pb.x) * 0.5;
    const midY = (pa.y + pb.y) * 0.5;
    const pull = 0.72;
    const ctrlX = midX + (cx - midX) * pull;
    const ctrlY = midY + (cy - midY) * pull;

    ctx.save();
    ctx.globalAlpha = dimmed ? 0.14 : (isFocus ? 1.0 : 0.84);
    ctx.strokeStyle = col;
    ctx.lineWidth = isFocus ? 3.2 : (isGC ? 2.4 : 1.9);
    ctx.shadowColor = col;
    ctx.shadowBlur = 0;
    if (!isGC && !isAU) ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.quadraticCurveTo(ctrlX, ctrlY, pb.x, pb.y);
    ctx.stroke();

    // Inner bright filament for G-C triple H-bonds or focused chord
    if (isGC || isFocus) {
      ctx.setLineDash([]);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255, 245, 220, 0.65)";
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // Subtle animated energy bead on active chords
    if (!reducedMotion && !dimmed && prob > 0.25) {
      const t = (simTime * 0.28 + k * 0.17) % 1;
      const inv = 1 - t;
      const bx = inv * inv * pa.x + 2 * inv * t * ctrlX + t * t * pb.x;
      const by = inv * inv * pa.y + 2 * inv * t * ctrlY + t * t * pb.y;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(bx, by, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw Nucleotide Beads around perimeter
  const nodeR = n > 24 ? 8.5 : 10.5;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const ch = seq[i];
    const col = residueColor(ch, false);
    const isPaired = partner[i] >= 0;
    const isFocus = hovNt === i || (hovNt >= 0 && partner[hovNt] === i);

    hitZones.push({ type: "rna_nt", idx: i, x: p.x - nodeR - 2, y: p.y - nodeR - 2, w: (nodeR + 2) * 2, h: (nodeR + 2) * 2 });
    const pLabel = isPaired ? `${i + 1}:${ch}–${partner[i] + 1}:${seq[partner[i]]} P=${bpp[i * 36 + partner[i]].toFixed(2)}` : `${i + 1}:${ch} unpaired · H=${ent[i].toFixed(2)}`;
    snapCandidates.push({ x: p.x, y: p.y, label: pLabel });

    ctx.save();
    ctx.fillStyle = "#0e1012";
    ctx.beginPath();
    ctx.arc(p.x, p.y, nodeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hexAlpha(col, isFocus ? 0.45 : (isPaired ? 0.24 : 0.12));
    ctx.fill();
    ctx.strokeStyle = isFocus ? "#ffffff" : hexAlpha(col, isPaired ? 0.92 : 0.46);
    ctx.lineWidth = isFocus ? 1.8 : 1.2;
    if (isFocus) { ctx.shadowColor = col; ctx.shadowBlur = 0; }
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.font = `700 ${n > 24 ? 9 : 10.5}px ${FONT_MONO}`;
    ctx.fillStyle = "#f4f7fc";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ch, p.x, p.y + 0.5);

    // Outer numeric index tick every 5 nt (skip 1 and n since 5'/3' label them)
    if ((i + 1) % 5 === 0 && i > 0 && i < n - 1) {
      const tx = cx + Math.cos(p.a) * (R + nodeR + 12);
      const ty = cy + Math.sin(p.a) * (R + nodeR + 12);
      ctx.font = `500 8.5px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.fillText(String(i + 1), tx, ty);
    }
    ctx.restore();
  }

  // Legend & MFE pill in upper-left corner of chord well
  ctx.save();
  drawPill(f.x + 14, bodyY + 12, `ΔG ${mfeKcal.toFixed(2)} kcal/mol`, {
    bg: "rgba(255, 190, 85, 0.12)", border: "rgba(255, 190, 85, 0.40)", color: PAL.gold, h: 19,
  });
  const legY = bodyY + 38;
  [["G≡C", "#ff6b35"], ["A=U", "#9bd8b2"], ["G·U", "#9ccbdb"]].forEach(([lbl, col], idx) => {
    const lx = f.x + 16 + idx * 48;
    ctx.fillStyle = col;
    ctx.fillRect(lx, legY + 3, 10, 3);
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText(lbl, lx + 14, legY + 7);
  });
  ctx.restore();

  // Bottom Dot-Bracket Ribbon inside left well
  const dbY = bodyY + bodyH - ribH;
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.07)";
  ctx.beginPath();
  ctx.moveTo(f.x + 14, dbY);
  ctx.lineTo(f.x + leftW - 14, dbY);
  ctx.stroke();

  const dbX = f.x + 16;
  const dbW = leftW - 32;
  const step = dbW / n;
  for (let i = 0; i < n; i++) {
    const x = dbX + (i + 0.5) * step;
    const isFocus = hovNt === i || (hovNt >= 0 && partner[hovNt] === i);
    if (isFocus) {
      roundRect(ctx, dbX + i * step + 1, dbY + 7, Math.max(4, step - 2), 42, 4);
      ctx.fillStyle = "rgba(255, 190, 85, 0.18)";
      ctx.fill();
    }
    ctx.textAlign = "center";
    ctx.font = `700 ${step < 14 ? 9 : 11}px ${FONT_MONO}`;
    ctx.fillStyle = residueColor(seq[i], false);
    ctx.fillText(seq[i], x, dbY + 22);
    ctx.font = `700 ${step < 14 ? 9.5 : 11.5}px ${FONT_MONO}`;
    ctx.fillStyle = db[i] === "." ? PAL.muted : PAL.gold;
    ctx.fillText(db[i], x, dbY + 41);
  }
  ctx.restore();

  // Right Side: McCaskill BPP Dot-Plot Matrix + Mountain/Entropy Phosphor Scope
  if (!compact && rightW > 180) {
    const rx = f.x + leftW + 14;
    const bppH = Math.floor(bodyH * 0.58);
    drawGlassWell(ctx, rx, bodyY, rightW, bppH, 14, PAL, "rgba(156, 203, 219, 0.28)");

    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.cyan;
    ctx.textAlign = "left";
    ctx.fillText("McCASKILL BPP DOT-PLOT", rx + 14, bodyY + 21);
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.muted;
    ctx.fillText("UP: P(i,j) · LO: MFE", rx + rightW - 14, bodyY + 21);

    const side = Math.min(rightW - 36, bppH - 48);
    const bx = rx + (rightW - side) * 0.5;
    const by = bodyY + 34;
    const sc = side / n;

    ctx.fillStyle = "#050607";
    ctx.fillRect(bx, by, side, side);
    ctx.strokeStyle = PAL.hairline;
    ctx.strokeRect(bx + 0.5, by + 0.5, side - 1, side - 1);
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + side, by + side);
    ctx.stroke();

    // Upper triangle: Boltzmann pair probability squares
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const pr = bpp[i * 36 + j];
        if (pr > 0.01) {
          const sz = Math.max(2.2, Math.sqrt(pr) * sc * 0.9);
          ctx.fillStyle = pr > 0.72 ? PAL.accent : (pr > 0.32 ? PAL.gold : PAL.cyan);
          ctx.fillRect(bx + (j + 0.5) * sc - sz * 0.5, by + (i + 0.5) * sc - sz * 0.5, sz, sz);
        }
      }
    }
    // Lower triangle: Active folded pairs
    for (let k = 0; k < pcnt; k++) {
      const a = pairs[k * 2], b = pairs[k * 2 + 1];
      ctx.fillStyle = PAL.emerald;
      ctx.fillRect(bx + a * sc + 1, by + b * sc + 1, Math.max(2, sc - 2), Math.max(2, sc - 2));
    }
    ctx.restore();

    // Bottom Right: Mountain Plot & Positional Shannon Entropy Phosphor Trace
    const mY = bodyY + bppH + 12;
    const mH = bodyH - bppH - 12;
    drawGlassWell(ctx, rx, mY, rightW, mH, 14, PAL, "rgba(155, 216, 178, 0.28)");
    const px = rx + 14, py = mY + 32, pw = rightW - 28, ph = mH - 46;
    drawPrecisionGraticule(ctx, px, py, pw, ph, 6, 4);

    const maxM = Math.max(1, u[G.RNA_MAX_MTN]);
    let maxE = 0.5;
    for (let i = 0; i < n; i++) if (ent[i] > maxE) maxE = ent[i];

    const mtnPts = [];
    const entPts = [];
    for (let i = 0; i < n; i++) {
      const x = px + (i / Math.max(1, n - 1)) * pw;
      mtnPts.push([x, py + ph - 3 - (mtn[i] / maxM) * (ph - 12)]);
      entPts.push([x, py + ph - 3 - (ent[i] / maxE) * (ph - 12)]);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, pw, ph);
    ctx.clip();
    drawPhosphorTrace(ctx, mtnPts, { color: PAL.emerald, coreColor: "#ffffff", width: 2.0, bloom: 12, fillBottomY: py + ph });
    drawPhosphorTrace(ctx, entPts, { color: PAL.cyan, coreColor: "#e6fdff", width: 1.5, bloom: 9 });
    ctx.restore();

    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.emerald;
    ctx.textAlign = "left";
    ctx.fillText(`MOUNTAIN (MAX ${maxM})`, rx + 14, mY + 20);
    ctx.fillStyle = PAL.cyan;
    ctx.textAlign = "right";
    ctx.fillText(`ENTROPY H=${fv[G.RNA_MEAN_ENT].toFixed(2)}`, rx + rightW - 14, mY + 20);
    ctx.restore();
  }
}

// =========================================================================
// MODE 3 — HYDROPATHY PHOSPHOR TRACE + pH TITRATION CURVE & 6-FRAME ORFs
// =========================================================================
function renderProteinStage(f) {
  const u = gU32(), iv = gI32(), fv = gF32();
  const aaLen = u[G.PRO_AA_LEN], kdLen = u[G.PRO_KD_LEN], tmCnt = u[G.PRO_TM_CNT], orfCnt = u[G.PRO_ORF_CNT];
  const aa = utf8(OFF.PRO_AA, aaLen), ss = utf8(OFF.PRO_SS, aaLen);
  const titr = gF32At(OFF.PRO_TITR, 57), kd = gF32At(OFF.PRO_KD, kdLen), kdRaw = gF32At(OFF.PRO_KD_RAW, aaLen);
  const tmU = gU32At(OFF.PRO_TM, tmCnt * 4), tmF = gF32At(OFF.PRO_TM, tmCnt * 4);
  const orfs = gI32At(OFF.PRO_ORFS, orfCnt * 4);

  const pi = fv[G.PRO_PI];
  const pPh = u[G.PRO_PH_X10] * 0.1;
  const qP = fv[G.PRO_Q_PROBE];
  const thr = u[G.PRO_TM_THR_X10] * 0.1;

  drawStageHeader(
    f.x, f.y, f.w,
    `STAGE 04 · KYTE-DOOLITTLE HYDROPATHY, HENDERSON-HASSELBALCH pI & 6-FRAME ORFs`,
    `Protein Biophysical Chemistry — ${PRO_PRESETS[u[G.PRO_PRESET]]}`,
    `pI ${pi.toFixed(2)} · MW ${fv[G.PRO_MW].toFixed(1)} Da · ${tmCnt} TM · ${orfCnt} ORFs`,
    tmCnt > 0 ? PAL.gold : PAL.emerald
  );

  const bodyY = f.y + 48;
  const bodyH = f.h - 48;
  const compact = f.w < 740;
  const topH = Math.floor(bodyH * (compact ? 0.56 : 0.63));
  const leftW = compact ? f.w : Math.floor(f.w * 0.52);
  const rightW = compact ? 0 : f.w - leftW - 14;

  // TOP-LEFT: Glowing Kyte-Doolittle Hydropathy Phosphor Trace (Amber Peaks vs Cyan Valleys)
  drawGlassWell(ctx, f.x, bodyY, leftW, topH, 14, PAL, "rgba(255, 190, 85, 0.34)");
  const kx = f.x + 38, ky = bodyY + 38, kw = leftW - 54, kh = topH - 64;
  drawPrecisionGraticule(ctx, kx, ky, kw, kh, 8, 6);

  const kpy = (v) => ky + kh * 0.5 - (v / 4.5) * (kh * 0.45);
  const zeroY = kpy(0);

  // Shaded TM Helix detection bands
  for (let t = 0; t < tmCnt; t++) {
    const s = tmU[t * 4], e = tmU[t * 4 + 1], pk = tmF[t * 4 + 2];
    const x0 = kx + (s / Math.max(1, aaLen)) * kw;
    const x1 = kx + (e / Math.max(1, aaLen)) * kw;
    ctx.save();
    const grad = ctx.createLinearGradient(0, ky, 0, ky + kh);
    grad.addColorStop(0, "rgba(255, 110, 48, 0.28)");
    grad.addColorStop(1, "rgba(255, 190, 85, 0.04)");
    ctx.fillStyle = grad;
    ctx.fillRect(x0, ky + 1, Math.max(6, x1 - x0), kh - 2);
    ctx.strokeStyle = "rgba(255, 190, 85, 0.45)";
    ctx.strokeRect(x0 + 0.5, ky + 1, Math.max(6, x1 - x0) - 1, kh - 2);
    drawPill(x0 + 4, ky + 6, `TM${t + 1} [${s}..${e}] pk ${pk.toFixed(2)}`, {
      bg: "rgba(255, 113, 61, 0.24)", border: "rgba(255, 190, 85, 0.58)", color: PAL.gold, h: 16, padX: 5, font: `600 8.5px ${FONT_MONO}`,
    });
    ctx.restore();
  }

  // Zero line and TM threshold line
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(kx, zeroY);
  ctx.lineTo(kx + kw, zeroY);
  ctx.stroke();

  ctx.strokeStyle = PAL.gold;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(kx, kpy(thr));
  ctx.lineTo(kx + kw, kpy(thr));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Per-residue raw Kyte-Doolittle hydropathy impulse bars (amber hydrophobic vs cyan hydrophilic)
  if (aaLen > 1) {
    ctx.save();
    const barW = Math.max(2, (kw / aaLen) * 0.48);
    for (let i = 0; i < aaLen; i++) {
      const rv = kdRaw[i];
      const rx = kx + ((i + 0.5) / aaLen) * kw;
      const ry = kpy(rv);
      ctx.fillStyle = rv >= 0 ? "rgba(255, 165, 72, 0.24)" : "rgba(156, 203, 219, 0.28)";
      ctx.fillRect(rx - barW * 0.5, Math.min(zeroY, ry), barW, Math.max(1.5, Math.abs(ry - zeroY)));
    }
    ctx.restore();
  }

  // Split curve into hydrophobic (>=0 amber) and hydrophilic (<0 cyan) clipped phosphor traces
  if (kdLen > 1) {
    const kdPts = [];
    for (let i = 0; i < kdLen; i++) {
      const resIdx = i + u[G.PRO_TM_WIN] * 0.5;
      const x = kx + (resIdx / Math.max(1, aaLen)) * kw;
      const y = kpy(kd[i]);
      kdPts.push([x, y]);
      if (i % 2 === 0) {
        snapCandidates.push({
          x, y,
          label: `aa #${Math.round(resIdx)} (${aa[Math.min(aaLen - 1, Math.round(resIdx))] || ""}) KD=${kd[i].toFixed(2)}`,
        });
      }
    }

    // Hydrophobic upper half (amber/coral)
    ctx.save();
    ctx.beginPath();
    ctx.rect(kx, ky, kw, zeroY - ky);
    ctx.clip();
    drawPhosphorTrace(ctx, kdPts, { color: "#ff8c38", coreColor: "#fff4d6", width: 2.3, bloom: 16, fillBottomY: zeroY });
    ctx.restore();

    // Hydrophilic lower half (electric cyan)
    ctx.save();
    ctx.beginPath();
    ctx.rect(kx, zeroY, kw, ky + kh - zeroY);
    ctx.clip();
    // Soft upward cyan fill toward zero line
    ctx.beginPath();
    ctx.moveTo(kdPts[0][0], zeroY);
    for (const [px, py] of kdPts) ctx.lineTo(px, py);
    ctx.lineTo(kdPts[kdPts.length - 1][0], zeroY);
    ctx.closePath();
    const cGrad = ctx.createLinearGradient(0, zeroY, 0, ky + kh);
    cGrad.addColorStop(0, "rgba(156, 203, 219, 0.04)");
    cGrad.addColorStop(1, "rgba(156, 203, 219, 0.24)");
    ctx.fillStyle = cGrad;
    ctx.fill();
    drawPhosphorTrace(ctx, kdPts, { color: PAL.cyan, coreColor: "#e8fdff", width: 2.2, bloom: 14 });
    ctx.restore();
  }

  // Labels on Hydropathy Scope
  ctx.save();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.gold;
  ctx.textAlign = "left";
  ctx.fillText(`KYTE-DOOLITTLE HYDROPATHY (WIN=${u[G.PRO_TM_WIN]})`, f.x + 14, bodyY + 21);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.muted;
  ctx.fillText(`GRAVY ${fv[G.PRO_GRAVY].toFixed(2)} · THR ${thr.toFixed(1)}`, f.x + leftW - 14, bodyY + 21);

  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = "#ff9b55";
  ctx.textAlign = "right";
  ctx.fillText("+4.0", kx - 6, ky + 10);
  ctx.fillStyle = PAL.muted;
  ctx.fillText("0.0", kx - 6, zeroY + 3);
  ctx.fillStyle = PAL.cyan;
  ctx.fillText("-4.0", kx - 6, ky + kh - 3);
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255, 165, 85, 0.72)";
  ctx.fillText("HYDROPHOBIC (+)", kx + 6, ky + kh + 14);
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(156, 203, 219, 0.72)";
  ctx.fillText("HYDROPHILIC (−)", kx + kw - 6, ky + kh + 14);
  ctx.restore();

  // TOP-RIGHT: Henderson-Hasselbalch pH Net-Charge Titration Curve Crossing pI
  phScrubRect = null;
  if (!compact && rightW > 180) {
    const rx = f.x + leftW + 14;
    drawGlassWell(ctx, rx, bodyY, rightW, topH, 14, PAL, "rgba(156, 203, 219, 0.34)");
    const tx = rx + 40, ty = bodyY + 38, tw = rightW - 56, th = topH - 64;
    drawPrecisionGraticule(ctx, tx, ty, tw, th, 7, 6);
    phScrubRect = { x: tx, y: ty, w: tw, h: th };

    let qMax = 4;
    for (let i = 0; i <= 56; i++) qMax = Math.max(qMax, Math.abs(titr[i]) + 1);
    const px = (ph) => tx + (ph / 14) * tw;
    const py = (q) => ty + th * 0.5 - (q / qMax) * (th * 0.44);
    const qZeroY = py(0);

    // Zero net charge axis & pI vertical asymptote
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tx, qZeroY);
    ctx.lineTo(tx + tw, qZeroY);
    ctx.stroke();

    const piX = px(pi);
    ctx.strokeStyle = PAL.emerald;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(piX, ty);
    ctx.lineTo(piX, ty + th);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Titration phosphor curve
    const tPts = [];
    for (let i = 0; i <= 56; i++) {
      const ph = i * 0.25;
      const x = px(ph), y = py(titr[i]);
      tPts.push([x, y]);
      if (i % 4 === 0) {
        snapCandidates.push({ x, y, label: `pH ${ph.toFixed(1)} → Q=${titr[i] >= 0 ? "+" : ""}${titr[i].toFixed(2)}` });
      }
    }
    drawPhosphorTrace(ctx, tPts, { color: PAL.cyan, coreColor: "#ffffff", width: 2.2, bloom: 14 });

    // Glowing pI Crossing Ring
    ctx.save();
    ctx.shadowColor = PAL.emerald;
    ctx.shadowBlur = 0;
    ctx.strokeStyle = PAL.emerald;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(piX, qZeroY, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(piX, qZeroY, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawPill(Math.min(tx + tw - 82, Math.max(tx + 4, piX + 10)), Math.max(ty + 6, qZeroY - 26), `pI = ${pi.toFixed(2)}`, {
      bg: "rgba(9, 15, 22, 0.90)", border: "rgba(155, 216, 178, 0.65)", color: PAL.emerald, h: 18, padX: 6,
    });

    // Interactive pH Probe Cursor
    const mx = px(pPh), my = py(qP);
    ctx.save();
    ctx.strokeStyle = "rgba(255, 113, 61, 0.58)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(mx, ty);
    ctx.lineTo(mx, ty + th);
    ctx.stroke();
    ctx.shadowColor = PAL.accent;
    ctx.shadowBlur = 0;
    ctx.fillStyle = PAL.accent;
    ctx.beginPath();
    ctx.arc(mx, my, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const probeText = `pH ${pPh.toFixed(1)} → Q=${qP >= 0 ? "+" : ""}${qP.toFixed(2)}`;
    const lblX = Math.min(tx + tw - 134, Math.max(tx + 6, mx > tx + tw * 0.55 ? mx - 136 : mx + 10));
    const lblY = Math.max(ty + 8, my - 26);
    drawPill(lblX, lblY, probeText, {
      bg: "rgba(18, 12, 12, 0.92)", border: "rgba(255, 190, 85, 0.72)", color: "#ffffff", h: 19, padX: 7,
    });

    // Axes & header labels
    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.cyan;
    ctx.textAlign = "left";
    ctx.fillText("NET-CHARGE TITRATION (DRAG TO SCRUB pH)", rx + 14, bodyY + 21);
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "center";
    for (let p = 0; p <= 14; p += 2) ctx.fillText(String(p), px(p), ty + th + 14);
    ctx.textAlign = "right";
    ctx.fillText(`+${qMax.toFixed(0)}`, tx - 6, ty + 10);
    ctx.fillText("0", tx - 6, qZeroY + 3);
    ctx.fillText(`-${qMax.toFixed(0)}`, tx - 6, ty + th - 3);
    ctx.restore();
  }

  // BOTTOM FULL-WIDTH: 6-Frame ORFs, MW / A280 & Chou-Fasman 2D Structure Track
  const botY = bodyY + topH + 12;
  const botH = Math.max(118, bodyH - topH - 12);
  drawGlassWell(ctx, f.x, botY, f.w, botH, 14, PAL, "rgba(155, 216, 178, 0.28)");

  ctx.save();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.emerald;
  ctx.textAlign = "left";
  ctx.fillText(
    `6-FRAME ORFs (${orfCnt}) · BEST F${iv[G.PRO_BEST_FRAME] > 0 ? "+" + iv[G.PRO_BEST_FRAME] : iv[G.PRO_BEST_FRAME]} · ${aaLen} AA · ε280 ${u[G.PRO_EXT_RED]}/${u[G.PRO_EXT_OX]}`,
    f.x + 14, botY + 20
  );
  if (!compact) {
    const orfSummary = [];
    for (let i = 0; i < Math.min(3, orfCnt); i++) {
      const fr = orfs[i * 4];
      orfSummary.push(`F${fr > 0 ? "+" + fr : fr}[${orfs[i * 4 + 1]}..${orfs[i * 4 + 2]}](${orfs[i * 4 + 3]}aa)`);
    }
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.muted;
    ctx.fillText(orfSummary.join("  "), f.x + f.w - 14, botY + 20);
  }

  // Residue + Secondary Structure Track
  const trackX = f.x + (compact ? 42 : 66);
  const trackW = f.w - (compact ? 56 : 80);
  const step = Math.min(28, Math.max(7, trackW / Math.max(1, aaLen)));
  const tileW = Math.max(5.5, step - 2.5);
  const yAA = botY + 46;
  const ySS = botY + 60;

  ctx.textAlign = "left";
  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.fillText("AA", f.x + 14, yAA);
  ctx.fillText("2D", f.x + 14, ySS + 10);

  for (let i = 0; i < aaLen; i++) {
    const cx = trackX + i * step;
    const s = ss[i];
    const col = s === "H" ? PAL.accent : (s === "E" ? PAL.cyan : (s === "T" ? PAL.gold : "#687175"));
    ctx.textAlign = "center";
    if (step >= 10) {
      ctx.font = `600 ${step < 14 ? 8.5 : 10}px ${FONT_MONO}`;
      ctx.fillStyle = residueColor(aa[i], true);
      ctx.fillText(aa[i], cx + tileW * 0.5, yAA);
    }
    roundRect(ctx, cx, ySS, tileW, 20, 3);
    ctx.fillStyle = hexAlpha(col, s === "C" ? 0.32 : 0.82);
    ctx.fill();
    if (step >= 11) {
      ctx.font = `700 9px ${FONT_MONO}`;
      ctx.fillStyle = s === "C" ? PAL.muted : "#050607";
      ctx.fillText(s, cx + tileW * 0.5, ySS + 13.5);
    }
  }

  // Legend & composition percentages
  const legY = botY + botH - 14;
  ctx.textAlign = "left";
  ctx.font = `600 8.8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.accent;
  ctx.fillText(`■ H-HELIX ${u[G.PRO_HELIX_PCT]}%`, f.x + 14, legY);
  ctx.fillStyle = PAL.cyan;
  ctx.fillText(`■ E-SHEET ${u[G.PRO_SHEET_PCT]}%`, f.x + 132, legY);
  ctx.fillStyle = PAL.gold;
  ctx.fillText(`■ T-TURN ${u[G.PRO_TURN_PCT]}%`, f.x + 248, legY);
  ctx.restore();
}

// =========================================================================
// MAIN RENDER LOOP & POINTER / ENCODER WIRING
// =========================================================================
function renderFrame(dt) {
  if (!wasm || !memory) return;
  const camState = cam.step(dt);
  const tr = transition.step(dt);
  lightPos = sheen.step(dt);
  for (const kc of kCounters) kc.step(dt);

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paintAnodizedSurface(ctx, W, H, PAL, lightPos.x, lightPos.y);
  drawDraftingGrid(camState);

  snapCandidates = [];
  hitZones = [];
  phScrubRect = null;

  ctx.save();
  ctx.translate(W * 0.5, H * 0.5);
  ctx.scale(camState.zoom, camState.zoom);
  ctx.translate(camState.x, camState.y);

  if (tr < 0.999) {
    ctx.globalAlpha = 0.25 + 0.75 * tr;
    ctx.translate(0, (1 - tr) * 14);
  }

  const frame = getFrame();
  const mode = wasm.get_mode();
  if (mode === 0) renderAlignStage(frame);
  else if (mode === 1) renderPhyloStage(frame);
  else if (mode === 2) renderRnaStage(frame);
  else renderProteinStage(frame);

  if (ptr.inside && ptr.mode === "idle") {
    crosshair.visible = true;
    crosshair.update(ptr.wx, ptr.wy, snapCandidates, 26 / Math.max(0.5, camState.zoom), dt);
    crosshair.draw(ctx, { x: frame.x, y: frame.y + 44, w: frame.w, h: frame.h - 44 }, PAL.gold);
  } else {
    crosshair.visible = false;
  }
  ctx.restore();

  const edgeGlow = transition.edgeGlow;
  if (edgeGlow > 0.01) {
    const sx = tr * W;
    const g = ctx.createLinearGradient(sx - 80, 0, sx + 80, 0);
    g.addColorStop(0, "rgba(156, 203, 219, 0)");
    g.addColorStop(0.5, `rgba(255, 190, 85, ${(0.18 * edgeGlow).toFixed(3)})`);
    g.addColorStop(1, "rgba(156, 203, 219, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(sx - 80, 0, 160, H);
  }
  ctx.restore();

  renderKnobDeck(dt);
}

function updateStageHover() {
  if (!ptr.inside) {
    hoverTarget = null;
    stage.classList.remove("is-hover", "is-scrub");
    return;
  }
  const wp = screenToWorld(ptr.sx, ptr.sy);
  ptr.wx = wp.x;
  ptr.wy = wp.y;

  const overPh = phScrubRect && wp.x >= phScrubRect.x && wp.x <= phScrubRect.x + phScrubRect.w && wp.y >= phScrubRect.y && wp.y <= phScrubRect.y + phScrubRect.h;
  stage.classList.toggle("is-scrub", Boolean(overPh));

  let found = null;
  for (let i = hitZones.length - 1; i >= 0; i--) {
    const z = hitZones[i];
    if (wp.x >= z.x && wp.x <= z.x + z.w && wp.y >= z.y && wp.y <= z.y + z.h) {
      found = z;
      break;
    }
  }
  hoverTarget = found;
  stage.classList.toggle("is-hover", Boolean(found && !overPh));
}

function applyPhScrub(wx) {
  if (!wasm || !phScrubRect) return;
  const frac = Math.max(0, Math.min(1, (wx - phScrubRect.x) / Math.max(1, phScrubRect.w)));
  const nextPhX10 = Math.round(frac * 140);
  if (nextPhX10 !== gU32()[G.PRO_PH_X10]) {
    wasm.set_param(31, nextPhX10);
    audio.sculptPing(0.15 + frac * 0.7, 0.4);
    syncUi(false);
  }
}

function findKnobAt(localX, localY) {
  for (let i = 0; i < activeKnobSpecs.length; i++) {
    const s = activeKnobSpecs[i];
    if (s._cx !== undefined && Math.hypot(localX - s._cx, localY - s._cy) <= s._r + 12) return i;
  }
  return -1;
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

  $("btn-sound").addEventListener("click", () => { audio.toggle(); syncUi(false); });
  $("btn-run").addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_run(gU32()[G.RUN] ? 0 : 1);
    audio.chime(gU32()[G.RUN] ? 0.72 : 0.34, 0);
    syncUi(false);
  });
  $("btn-reset").addEventListener("click", () => {
    if (!wasm) return;
    const mode = wasm.get_mode();
    wasm.init_studio(7500);
    wasm.set_mode(mode);
    if (reducedMotion) wasm.set_run(0);
    cam.reset();
    hoverTarget = null;
    audio.chime(0.84, 0);
    syncUi(true);
  });

  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key >= "1" && e.key <= "4") selectMode(Number(e.key) - 1, true);
    else if (e.key === "r" || e.key === "R") { cam.reset(); audio.chime(0.62, 0); }
    else if (e.key === "m" || e.key === "M") { audio.toggle(); syncUi(false); }
    else if (e.key === " ") {
      e.preventDefault();
      if (wasm) { wasm.set_run(gU32()[G.RUN] ? 0 : 1); syncUi(false); }
    }
  });

  // Primary Instrument Canvas Pan / Zoom / Scrub
  stage.addEventListener("pointerdown", (e) => {
    stage.setPointerCapture(e.pointerId);
    const rect = stage.getBoundingClientRect();
    ptr.sx = e.clientX - rect.left;
    ptr.sy = e.clientY - rect.top;
    ptr.lastX = ptr.sx;
    ptr.lastY = ptr.sy;
    const wp = screenToWorld(ptr.sx, ptr.sy);
    ptr.wx = wp.x;
    ptr.wy = wp.y;

    if (phScrubRect && wp.x >= phScrubRect.x && wp.x <= phScrubRect.x + phScrubRect.w && wp.y >= phScrubRect.y && wp.y <= phScrubRect.y + phScrubRect.h) {
      ptr.mode = "scrub_ph";
      applyPhScrub(wp.x);
    } else {
      ptr.mode = "pan";
      stage.classList.add("is-dragging");
    }
  });

  stage.addEventListener("pointermove", (e) => {
    const rect = stage.getBoundingClientRect();
    ptr.inside = true;
    ptr.sx = e.clientX - rect.left;
    ptr.sy = e.clientY - rect.top;
    const dx = ptr.sx - ptr.lastX;
    const dy = ptr.sy - ptr.lastY;
    ptr.lastX = ptr.sx;
    ptr.lastY = ptr.sy;

    if (ptr.mode === "pan") {
      cam.pan(dx, dy);
    } else if (ptr.mode === "scrub_ph") {
      applyPhScrub(screenToWorld(ptr.sx, ptr.sy).x);
    } else {
      updateStageHover();
    }
  });

  const endStagePtr = () => {
    ptr.mode = "idle";
    stage.classList.remove("is-dragging");
  };
  stage.addEventListener("pointerup", endStagePtr);
  stage.addEventListener("pointercancel", endStagePtr);
  stage.addEventListener("pointerleave", () => {
    ptr.inside = false;
    hoverTarget = null;
    stage.classList.remove("is-hover", "is-scrub");
  });
  stage.addEventListener("dblclick", () => { cam.reset(); audio.chime(0.62, 0); });
  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    const rect = stage.getBoundingClientRect();
    const factor = Math.exp(-e.deltaY * 0.0013);
    cam.zoomAt(e.clientX - rect.left, e.clientY - rect.top, W * 0.5, H * 0.5, factor);
  }, { passive: false });

  // Rotary Encoder Deck: Drag, Wheel & Double-Click Reset
  knobCanvas.addEventListener("pointerdown", (e) => {
    const rect = knobCanvas.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    const idx = findKnobAt(lx, ly);
    if (idx < 0) return;
    knobCanvas.setPointerCapture(e.pointerId);
    activeKnobIdx = idx;
    knobDrag = { active: true, idx, startY: e.clientY, startVal: activeKnobSpecs[idx].val };
  });

  knobCanvas.addEventListener("pointermove", (e) => {
    const rect = knobCanvas.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    if (knobDrag.active && knobDrag.idx >= 0) {
      const s = activeKnobSpecs[knobDrag.idx];
      if (!s) return;
      const dy = knobDrag.startY - e.clientY;
      const span = s.max - s.min;
      const next = knobDrag.startVal + (dy / 110) * span;
      setKnobSpecValue(s, next);
    } else {
      hoveredKnobIdx = findKnobAt(lx, ly);
    }
  });

  const endKnobPtr = () => {
    knobDrag.active = false;
    knobDrag.idx = -1;
    activeKnobIdx = -1;
  };
  knobCanvas.addEventListener("pointerup", endKnobPtr);
  knobCanvas.addEventListener("pointercancel", endKnobPtr);
  knobCanvas.addEventListener("pointerleave", () => { hoveredKnobIdx = -1; });

  knobCanvas.addEventListener("wheel", (e) => {
    const rect = knobCanvas.getBoundingClientRect();
    const idx = findKnobAt(e.clientX - rect.left, e.clientY - rect.top);
    if (idx < 0) return;
    e.preventDefault();
    const s = activeKnobSpecs[idx];
    const dir = e.deltaY < 0 ? 1 : -1;
    setKnobSpecValue(s, s.val + dir * s.step);
  }, { passive: false });

  knobCanvas.addEventListener("dblclick", (e) => {
    const rect = knobCanvas.getBoundingClientRect();
    const idx = findKnobAt(e.clientX - rect.left, e.clientY - rect.top);
    if (idx < 0) return;
    const s = activeKnobSpecs[idx];
    setKnobSpecValue(s, s.def);
    audio.chime(0.75, 0);
  });
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const sr = stage.getBoundingClientRect();
  W = Math.max(300, Math.floor(sr.width));
  H = Math.max(280, Math.floor(sr.height));
  stage.width = Math.floor(W * dpr);
  stage.height = Math.floor(H * dpr);

  const kr = knobCanvas.getBoundingClientRect();
  KW = Math.max(200, Math.floor(kr.width));
  KH = Math.max(88, Math.floor(kr.height));
  knobCanvas.width = Math.floor(KW * dpr);
  knobCanvas.height = Math.floor(KH * dpr);
}

function tick(ts) {
  const dt = lastTs ? Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000)) : 0.016;
  lastTs = ts;
  if (!reducedMotion) simTime += dt;

  if (wasm && memory) {
    wasm.step_studio(dt);
    if (gU32()[G.RUN]) syncUi(false);
    renderFrame(dt);
  }
  requestAnimationFrame(tick);
}

async function boot() {
  try {
    resize();
    window.addEventListener("resize", resize);
    wireInteractions();

    const resp = await fetch("./web_genomics_bio.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching web_genomics_bio.wasm`);
    const buf = await resp.arrayBuffer();
    wasmBytes = buf.byteLength;
    const mod = new WebAssembly.Module(buf);
    importCount = WebAssembly.Module.imports(mod).length;
    const { instance } = await WebAssembly.instantiate(buf, {});

    wasm = instance.exports;
    memory = wasm.memory;
    exportCount = Object.keys(wasm).length;

    wasm.init_studio(7500);
    basePtr = wasm.get_base_ptr();
    telPtr = wasm.get_tel_ptr();
    snapPtrs = [0, 1, 2, 3].map((m) => wasm.get_snap_ptr(m));

    wasm.set_mode(bootMode);
    if (reducedMotion) wasm.set_run(0);
    window.__bloodmagic.exports = wasm;

    resize();
    syncUi(true);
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
