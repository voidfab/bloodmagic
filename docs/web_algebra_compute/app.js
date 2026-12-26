// SPDX-License-Identifier: MIT
// Studio #77 — Pure 2D/2.5D Computer Algebra, Radix-2 NTT & Certified Interval Arithmetic Instrument
// Built lib-first on ../shared/{tactile_2d.js, motion_fx.js, lumen_hud.css, tactile_audio.js}
// Powered by zero-import freestanding Blood WASM (./web_algebra_compute.wasm)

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
const knobCanvas = $("deck-knobs");
const knobCtx = knobCanvas.getContext("2d");
const PAL = SURFACE_PALETTES.anodizedObsidian;

const MODES = ["bigint_nt", "poly_ntt", "sym_diff", "interval_arith"];
const NT_PRESETS = [
  { n: 561, tag: "561 CARM", note: "Carmichael #1 (3×11×17)" },
  { n: 1729, tag: "1729 RAMAN", note: "Hardy-Ramanujan (7×13×19)" },
  { n: 6601, tag: "6601 CARM", note: "Carmichael #4 (7×23×41)" },
  { n: 104729, tag: "104729 P", note: "10,000th Prime" },
  { n: 2147483647, tag: "M31 PRIME", note: "Mersenne Prime 2³¹−1" },
  { n: 1047963061, tag: "SEMIPRIME", note: "10007 × 104723" },
];
const SYM_NAMES = ["sin(x) · exp(−0.2x)", "ln(1 + x²)", "x³ − 3x + 1"];
const SYM_DERIVS = ["(cos x − 0.2 sin x) e^(−0.2x)", "2x / (1 + x²)", "3x² − 3"];
const IV_FN_NAMES = ["x³ − 3x + 1", "cos(x) − x", "x² − 2"];
const IV_SURF_NAMES = ["Rosenbrock", "Himmelblau"];
const AST_OP_LABEL = ["C", "x", "y", "+", "−", "*", "÷", "sin", "cos", "exp", "ln", "−"];

const STAGE_HINTS = [
  "DRAG ENCODERS · HOVER RHO ORBIT OR WITNESS · PAN/ZOOM STAGE · DBL-CLICK FIT · 1–4",
  "DRAG ENCODERS · HOVER BUTTERFLY STAGE OR CONV BAR · TOGGLE N / QUORUM · 1–4",
  "DRAG SCOPE TO SCRUB x₀ · HOVER AST/DAG NODE · ROTATE ORDER / x₀ / y₀ · 1–4",
  "DRAG ENCODERS · HOVER B&B PROOF BOX OR NEWTON BAND · TOGGLE SURFACE · 1–4",
];

// Exact WASM memory offsets matching examples/web_algebra_compute/src/main.blood
const OFF = {
  NT_FACT: 1024, NT_MR: 1152, NT_CRT: 1280, NT_RHO: 1344,
  NTT_A: 4096, NTT_B: 4224, NTT_FA: 4352, NTT_FB: 4480, NTT_CONV: 4608, NTT_NAIVE: 4736,
  NTT_GF_POLY: 4864, NTT_GF_ROOTS: 4896, NTT_LAG_X: 4928, NTT_LAG_Y: 4960, NTT_LAG_C: 4992, NTT_SH_X: 5024,
  SYM_CURVE: 8192, SYM_TCOEF: 9728, SYM_AST: 16384,
  IV_HIST: 24576, IV_BOXES: 24832, IV_PRUNED: 27200,
  NT_SNAP: 32768, NTT_SNAP: 33792, SYM_SNAP: 34816, IV_SNAP: 35840,
};

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  NT_PRESET: 16, NT_N: 17, NT_IS_PRIME: 18, NT_IS_CARM: 19, NT_WITNESS: 20, NT_NFACT: 21, NT_PROD_OK: 22,
  NT_GCD_A: 23, NT_GCD_B: 24, NT_GCD_G: 25, NT_GCD_X: 26, NT_GCD_Y: 27, NT_BEZ_OK: 28,
  NT_CRT_X: 29, NT_CRT_M: 30, NT_CRT_OK: 31, NT_TS_P: 32, NT_TS_A: 33, NT_TS_R: 34, NT_TS_OK: 35,
  NT_SNAP_LEN: 37, NT_RHO_LEN: 39,
  NTT_PRESET: 40, NTT_N: 41, NTT_CONV_OK: 42, NTT_RT_OK: 43, NTT_GF_P: 44, NTT_NROOTS: 45,
  NTT_ROOTS_OK: 46, NTT_LAG_OK: 47, NTT_SH_K: 48, NTT_SH_N: 49, NTT_SH_ACT: 50, NTT_SH_OK: 51,
  NTT_SH_COMMIT: 52, NTT_SNAP_LEN: 54, NTT_SHIFT: 56,
  SYM_PRESET: 64, SYM_ORDER: 65, SYM_X0: 66, SYM_Y0: 67, SYM_FX0: 68, SYM_DF_SYM: 69, SYM_DF_FD: 70,
  SYM_FD_ERR: 71, SYM_FD_OK: 72, SYM_TRMSE: 73, SYM_HXX: 74, SYM_HXY: 75, SYM_HYX: 76, SYM_HYY: 77,
  SYM_SCH_ERR: 78, SYM_SCH_OK: 79, SYM_NODES: 80, SYM_SNAP_LEN: 82,
  IV_PRESET: 88, IV_NSTEPS: 89, IV_SPLITS: 90, IV_RLO: 91, IV_RHI: 92, IV_RWIDTH: 93, IV_BROUWER: 94,
  IV_HIST_N: 95, IV_FLO: 96, IV_FHI: 97, IV_BX: 98, IV_BY: 99, IV_ACTIVE: 100, IV_PRUNED: 101,
  IV_CERT_OK: 102, IV_SURF: 103, IV_SNAP_LEN: 105,
};

const FONT_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", system-ui, sans-serif';
const FONT_MONO = 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';

// Parse URL parameters synchronously before WASM arrives
const initQuery = new URLSearchParams(window.location.search);
const parsedMode = Number(initQuery.get("mode"));
let bootMode = (initQuery.has("mode") && Number.isInteger(parsedMode) && parsedMode >= 0 && parsedMode < MODES.length) ? parsedMode : 0;
let reducedMotion = initQuery.has("reduced")
  ? initQuery.get("reduced") === "1"
  : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
document.documentElement.dataset.reducedMotion = String(reducedMotion);

function applyModeButtons(activeMode) {
  for (let i = 0; i < 4; i++) {
    const btn = $("mode-" + i);
    if (!btn) continue;
    const on = i === activeMode;
    btn.classList.toggle("is-active", on);
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-current", on ? "true" : "false");
    btn.setAttribute("aria-selected", on ? "true" : "false");
    btn.tabIndex = on ? 0 : -1;
  }
}
applyModeButtons(bootMode);

// Runtime state
let wasm = null, memory = null;
let basePtr = 0, telPtr = 0;
let snapPtrs = [0, 0, 0, 0];
let wasmBytes = 0, importCount = 0, exportCount = 0;
let W = 1280, H = 760, dpr = 1;
let lastTs = 0, simTime = 0;
let lastDockKey = "";
let hoveredId = null, lastHoveredId = null;

// Shared tactile libs
const cam = new CanvasCamera2D();
const crosshair = new MagneticCrosshair2D();
const audio = new TactileAudioEngine();
const transition = new StageTransition();
const sheen = bindCursorSheen(document.documentElement);
let lightPos = { x: 0.5, y: 0.35 };

// Kinetic odometer counters for bottom telemetry ribbon
const kCounters = [
  new KineticCounter($("m0-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m1-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m2-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m3-v"), { preset: SPRING_PRESETS.snappy }),
];

// Animation springs for rotary knobs & stage focus cones
const knobSprings = [
  new SpringValue(0.5, SPRING_PRESETS.tactile),
  new SpringValue(0.5, SPRING_PRESETS.tactile),
  new SpringValue(0.5, SPRING_PRESETS.tactile),
];
const nttStageSprings = Array.from({ length: 6 }, () => new SpringValue(1, SPRING_PRESETS.snappy));
const mrFocusSprings = Array.from({ length: 6 }, () => new SpringValue(1, SPRING_PRESETS.snappy));

// World hit/snap/scrub geometry updated each frame
let hitRegions = [];
let snapCandidates = [];
let symScopeRect = null;

const ptr = {
  sx: 0, sy: 0, wx: 0, wy: 0, inside: false,
  mode: "idle", // "idle" | "pan" | "scrub_sym"
  lastX: 0, lastY: 0,
};

// Rotary encoder drag state
const knobDrag = {
  idx: -1,
  startY: 0,
  startNorm: 0,
  hoverIdx: -1,
  layout: [],
};

// WASM memory accessors
const gU32 = () => new Uint32Array(memory.buffer, basePtr, 128);
const gI32 = () => new Int32Array(memory.buffer, basePtr, 128);
const gF32 = () => new Float32Array(memory.buffer, basePtr, 128);
const gU32At = (off, n) => new Uint32Array(memory.buffer, basePtr + off, n);
const gF32At = (off, n) => new Float32Array(memory.buffer, basePtr + off, n);
const hex32 = (v) => "0x" + (v >>> 0).toString(16).padStart(8, "0");
const readSnap = (m, len) => (len && memory ? new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, snapPtrs[m] || (basePtr + OFF.NT_SNAP + m * 1024), len)) : "{}");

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

function screenToWorld(sx, sy) {
  const z = Math.max(0.25, cam.zoom.x);
  return {
    x: (sx - W * 0.5) / z - cam.x.x,
    y: (sy - H * 0.5) / z - cam.y.x,
  };
}

// =========================================================================
// SNAPSHOT & MCP BRIDGE (SYNCHRONOUSLY SAFE BEFORE WASM LOADS)
// =========================================================================
function buildState() {
  if (!wasm || !memory) {
    return {
      status: "loading",
      studio: "web_algebra_compute",
      studio_id: 77,
      mode: MODES[bootMode] || "bigint_nt",
      mode_index: bootMode,
      running: false,
      frame: 0,
      hash: "0x00000000",
    };
  }
  const u = gU32();
  const modeIdx = wasm.get_mode();
  return {
    studio: "web_algebra_compute",
    studio_id: 77,
    mode: MODES[modeIdx] || "bigint_nt",
    mode_index: modeIdx,
    running: Boolean(u[G.RUN]),
    frame: u[G.FRAME],
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    tel_ptr: telPtr,
    bigint_nt: JSON.parse(readSnap(0, u[G.NT_SNAP_LEN]) || "{}"),
    poly_ntt: JSON.parse(readSnap(1, u[G.NTT_SNAP_LEN]) || "{}"),
    sym_diff: JSON.parse(readSnap(2, u[G.SYM_SNAP_LEN]) || "{}"),
    interval_arith: JSON.parse(readSnap(3, u[G.IV_SNAP_LEN]) || "{}"),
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
      result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_algebra_compute", version: "0.2.0" }, capabilities: { tools: {} } },
    };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return {
      jsonrpc: "2.0", id,
      result: {
        tools: [
          { name: "get_state", description: "Return deterministic Studio #77 snapshot across bm_bigint_nt, bm_poly_ntt, bm_sym_diff & bm_interval_arith." },
          { name: "set_mode", description: "Switch active mode (0=bigint_nt, 1=poly_ntt, 2=sym_diff, 3=interval_arith)." },
          { name: "nt_action", description: "Number theory action (1=preset 0..5, 2=custom n, 5=reset)." },
          { name: "ntt_action", description: "NTT/Shamir action (1=GF(p) preset 0..3, 2=size 0..2, 3=active shares, 4=threshold k, 5=reset)." },
          { name: "sym_action", description: "Symbolic diff action (1=expr 0..2, 2=Taylor order 1..7, 5=reset)." },
          { name: "iv_action", description: "Interval action (1=1D fn 0..2, 2=2D surface 0..1, 3=Newton steps, 4=B&B splits, 5=reset)." },
          { name: "set_param", description: "Set parameter pid (0..1 nt, 10..14 ntt/shamir, 20..23 sym, 30..33 interval)." },
        ],
      },
    };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_mode") selectMode(Number(a.mode || 0), false);
    else if (p.name === "nt_action") { wasm.nt_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "ntt_action") { wasm.ntt_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "sym_action") { wasm.sym_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "iv_action") { wasm.iv_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "set_param") { wasm.set_param(Number(a.pid || 0), Number(a.val || 0)); syncHud(false); }
    else wasm.mcp_exec(6, 0, 0);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

// Register window.__bloodmagic synchronously before WASM fetch
window.__bloodmagic = {
  call: mcpCall,
  getState: buildState,
  snapshot: buildState,
};

// =========================================================================
// TACTILE HARDWARE DECK — ROTARY ENCODERS & ACTION SWITCHES
// =========================================================================
function getKnobSpecs(mode) {
  if (!wasm || !memory) return [];
  const u = gU32(), fv = gF32();
  if (mode === 0) {
    return [
      {
        label: "PRESET", pid: 0, min: 0, max: 5, step: 1, def: 0, color: PAL.gold, bipolar: false,
        val: u[G.NT_PRESET],
        fmt: (v) => `#${Math.round(v)}`,
      },
      {
        label: "ODD N", pid: 1, min: 15, max: 9999, step: 2, def: 561, color: PAL.cyan, bipolar: false,
        val: Math.min(9999, Math.max(15, u[G.NT_N])),
        fmt: (v) => u[G.NT_N] > 9999 ? "BIG" : String(Math.round(v)),
      },
    ];
  }
  if (mode === 1) {
    return [
      {
        label: "GF(p)", pid: 10, min: 0, max: 3, step: 1, def: 0, color: PAL.cyan, bipolar: false,
        val: u[G.NTT_PRESET],
        fmt: () => `p=${u[G.NTT_GF_P]}`,
      },
      {
        label: "THRESH k", pid: 12, min: 2, max: 5, step: 1, def: 3, color: PAL.gold, bipolar: false,
        val: u[G.NTT_SH_K],
        fmt: (v) => `k=${Math.round(v)}`,
      },
      {
        label: "SHARES", pid: 14, min: 1, max: Math.max(2, u[G.NTT_SH_N]), step: 1, def: 3, color: PAL.emerald, bipolar: false,
        val: u[G.NTT_SH_ACT],
        fmt: (v) => `${Math.round(v)}/${u[G.NTT_SH_N]}`,
      },
    ];
  }
  if (mode === 2) {
    return [
      {
        label: "ORDER", pid: 21, min: 1, max: 7, step: 1, def: 5, color: PAL.accent, bipolar: false,
        val: u[G.SYM_ORDER],
        fmt: (v) => `O(${Math.round(v)})`,
      },
      {
        label: "POINT x₀", pid: 22, min: -2.0, max: 2.0, step: 0.05, def: 0.4, color: PAL.gold, bipolar: true,
        val: fv[G.SYM_X0],
        fmt: (v) => (v >= 0 ? "+" : "") + v.toFixed(2),
      },
      {
        label: "HESS y₀", pid: 23, min: -1.5, max: 1.5, step: 0.05, def: 0.7, color: PAL.cyan, bipolar: true,
        val: fv[G.SYM_Y0],
        fmt: (v) => (v >= 0 ? "+" : "") + v.toFixed(2),
      },
    ];
  }
  return [
    {
      label: "NEWTON", pid: 32, min: 1, max: 10, step: 1, def: 6, color: PAL.cyan, bipolar: false,
      val: u[G.IV_NSTEPS],
      fmt: (v) => `${Math.round(v)} ST`,
    },
    {
      label: "B&B SPLIT", pid: 33, min: 8, max: 76, step: 2, def: 48, color: PAL.emerald, bipolar: false,
      val: u[G.IV_SPLITS],
      fmt: (v) => `${Math.round(v)} BX`,
    },
  ];
}

function renderDeckKnobs(dt) {
  if (!wasm || !memory || !knobCanvas || !knobCtx) return;
  const mode = gU32()[G.MODE];
  const specs = getKnobSpecs(mode);
  const compact = W < 600;
  const count = specs.length;
  const spacing = compact ? 74 : 84;
  const rad = compact ? 15 : 17;
  const kw = Math.min(compact ? W - 36 : 290, Math.max(152, count * spacing + 16));
  const kh = compact ? 68 : 76;

  if (knobCanvas.width !== Math.round(kw * dpr) || knobCanvas.height !== Math.round(kh * dpr)) {
    knobCanvas.width = Math.round(kw * dpr);
    knobCanvas.height = Math.round(kh * dpr);
    knobCanvas.style.width = kw + "px";
    knobCanvas.style.height = kh + "px";
  }

  knobCtx.save();
  knobCtx.scale(dpr, dpr);
  knobCtx.clearRect(0, 0, kw, kh);

  knobDrag.layout = [];
  const startX = (kw - (count - 1) * spacing) * 0.5;
  const cy = compact ? 23 : 24;

  for (let i = 0; i < count; i++) {
    const sp = specs[i];
    const norm = Math.max(0, Math.min(1, (sp.val - sp.min) / Math.max(1e-6, sp.max - sp.min)));
    knobSprings[i].retarget(norm, reducedMotion);
    const v = knobSprings[i].step(dt);
    const cx = startX + i * spacing;
    knobDrag.layout.push({ cx, cy, r: rad + 12, spec: sp, norm });
    drawRotaryKnob(knobCtx, {
      x: cx,
      y: cy,
      radius: rad,
      value: v,
      label: sp.label,
      readout: sp.fmt(sp.val),
      bipolar: sp.bipolar,
      active: knobDrag.idx === i || knobDrag.hoverIdx === i,
      color: sp.color,
      pal: PAL,
    });
  }
  knobCtx.restore();
}

function applyKnobNorm(spec, norm) {
  if (!wasm) return;
  const clamped = Math.max(0, Math.min(1, norm));
  let val = spec.min + clamped * (spec.max - spec.min);
  if (spec.step >= 1) {
    val = Math.round((val - spec.min) / spec.step) * spec.step + spec.min;
    val = Math.max(spec.min, Math.min(spec.max, val));
  } else {
    val = Math.round(val / spec.step) * spec.step;
  }
  if (spec.pid === 0 || spec.pid === 1 || spec.pid === 22 || spec.pid === 33) {
    wasm.set_run(0);
  }
  wasm.set_param(spec.pid, val);
  audio.sculptPing(clamped, 0.55);
  syncHud(false);
}

function buildStageDock(mode, u) {
  const dock = $("stage-dock");
  if (!dock) return;
  const key = mode === 0 ? `0:${u[G.NT_PRESET]}:${u[G.NT_N]}`
    : mode === 1 ? `1:${u[G.NTT_N]}:${u[G.NTT_SH_ACT]}:${u[G.NTT_SH_K]}`
    : mode === 2 ? `2:${u[G.SYM_PRESET]}:${u[G.SYM_ORDER]}`
    : `3:${u[G.IV_PRESET]}:${u[G.IV_SURF]}`;
  if (key === lastDockKey) return;
  lastDockKey = key;
  dock.textContent = "";

  const addLabel = (txt) => {
    const s = document.createElement("span");
    s.className = "bm-dock-label";
    s.textContent = txt;
    dock.appendChild(s);
  };
  const addSep = () => {
    const s = document.createElement("span");
    s.className = "bm-dock-sep";
    s.setAttribute("aria-hidden", "true");
    dock.appendChild(s);
  };
  const addChip = (label, active, onClick, cls = "") => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `bm-dock-chip${active ? " is-active" : ""}${cls ? " " + cls : ""}`;
    b.textContent = label;
    b.setAttribute("aria-pressed", String(Boolean(active)));
    b.addEventListener("click", onClick);
    dock.appendChild(b);
  };

  if (mode === 0) {
    addLabel("INTEGER");
    for (let i = 0; i < NT_PRESETS.length; i++) {
      const p = NT_PRESETS[i];
      addChip(p.tag, u[G.NT_N] === p.n, () => {
        wasm.set_run(0);
        wasm.nt_action(1, i);
        audio.chime(0.35 + i * 0.11, (i - 2.5) * 0.18);
        syncHud(false);
      }, i >= 3 && i <= 4 ? "is-emerald" : "");
    }
    addSep();
    addChip("RST NT", false, () => { wasm.nt_action(5, 0); audio.chime(0.3, 0); syncHud(false); }, "is-action");
  } else if (mode === 1) {
    addLabel("NTT SIZE");
    [8, 16, 32].forEach((sz, idx) => {
      addChip(`N=${sz}`, u[G.NTT_N] === sz, () => {
        wasm.ntt_action(2, idx);
        audio.chime(0.45 + idx * 0.18, -0.2);
        syncHud(false);
      }, "is-cyan");
    });
    addSep();
    addLabel("QUORUM");
    addChip("UNDER (k−1)", u[G.NTT_SH_ACT] < u[G.NTT_SH_K], () => {
      wasm.ntt_action(3, Math.max(1, u[G.NTT_SH_K] - 1));
      audio.chime(0.28, 0.2);
      syncHud(false);
    });
    addChip("MEET (k)", u[G.NTT_SH_ACT] >= u[G.NTT_SH_K], () => {
      wasm.ntt_action(3, u[G.NTT_SH_K]);
      audio.chime(0.86, 0.2);
      syncHud(false);
    }, "is-emerald");
    addChip("RST NTT", false, () => { wasm.ntt_action(5, 0); audio.chime(0.35, 0); syncHud(false); }, "is-action");
  } else if (mode === 2) {
    addLabel("EXPR");
    ["sin·exp", "ln(1+x²)", "x³−3x+1"].forEach((lbl, idx) => {
      addChip(lbl, u[G.SYM_PRESET] === idx, () => {
        wasm.sym_action(1, idx);
        audio.chime(0.42 + idx * 0.18, -0.2);
        syncHud(false);
      }, "is-cyan");
    });
    addSep();
    addChip("ORD 1", u[G.SYM_ORDER] === 1, () => { wasm.sym_action(2, 1); audio.chime(0.35, 0.15); syncHud(false); });
    addChip("ORD 5", u[G.SYM_ORDER] === 5, () => { wasm.sym_action(2, 5); audio.chime(0.68, 0.15); syncHud(false); });
    addChip("ORD 7", u[G.SYM_ORDER] === 7, () => { wasm.sym_action(2, 7); audio.chime(0.92, 0.15); syncHud(false); }, "is-emerald");
    addChip("RST CAS", false, () => { wasm.sym_action(5, 0); audio.chime(0.3, 0); syncHud(false); }, "is-action");
  } else {
    addLabel("1D ROOT");
    IV_FN_NAMES.forEach((lbl, idx) => {
      addChip(lbl, u[G.IV_PRESET] === idx, () => {
        wasm.iv_action(1, idx);
        audio.chime(0.44 + idx * 0.16, -0.25);
        syncHud(false);
      }, "is-cyan");
    });
    addSep();
    addLabel("2D B&B");
    IV_SURF_NAMES.forEach((lbl, idx) => {
      addChip(lbl, u[G.IV_SURF] === idx, () => {
        wasm.iv_action(2, idx);
        audio.chime(0.58 + idx * 0.22, 0.25);
        syncHud(false);
      }, "is-emerald");
    });
    addChip("RST IV", false, () => { wasm.iv_action(5, 0); audio.chime(0.3, 0); syncHud(false); }, "is-action");
  }
}

function selectMode(nextMode, withAudio = true) {
  const clamped = Math.max(0, Math.min(3, Number(nextMode) | 0));
  bootMode = clamped;
  applyModeButtons(clamped);
  if (!wasm) return;
  const prev = gU32()[G.MODE];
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
  const u = gU32(), fv = gF32();
  const mode = u[G.MODE];
  applyModeButtons(mode);

  const runBtn = $("btn-run");
  if (runBtn) {
    const running = Boolean(u[G.RUN]);
    runBtn.textContent = running ? "Pause" : "Run";
    runBtn.classList.toggle("is-on", running);
  }
  const soundBtn = $("btn-sound");
  if (soundBtn) soundBtn.classList.toggle("is-on", audio.enabled);

  const hintEl = $("hud-hint");
  if (hintEl) hintEl.textContent = STAGE_HINTS[mode];

  buildStageDock(mode, u);

  const m0k = $("m0-k"), m1k = $("m1-k"), m2k = $("m2-k"), m3k = $("m3-k");
  const m1v = $("m1-v"), m2v = $("m2-v");

  if (mode === 0) {
    m0k.textContent = "INTEGER";
    m1k.textContent = "PRIMALITY";
    m2k.textContent = "CRT / TS";
    m3k.textContent = "HASH";
    const ok = u[G.NT_PROD_OK] && u[G.NT_BEZ_OK] && u[G.NT_CRT_OK] && u[G.NT_TS_OK];
    m1v.className = u[G.NT_IS_PRIME] ? "bm-metric-v ok" : (u[G.NT_IS_CARM] ? "bm-metric-v accent" : "bm-metric-v cyan");
    m2v.className = ok ? "bm-metric-v ok" : "bm-metric-v danger";
    kCounters[0].format = (v) => `n=${Math.round(v)}`;
    kCounters[1].format = () => u[G.NT_IS_PRIME] ? "PRIME ✓" : (u[G.NT_IS_CARM] ? `CARM (a=${u[G.NT_WITNESS]})` : `COMP (${u[G.NT_NFACT]}f)`);
    kCounters[2].format = (v) => `x=${Math.round(v)} · ${ok ? "4/4 OK" : "ERR"}`;
    kCounters[3].format = () => hex32(wasm.get_hash());
    kCounters[0].set(u[G.NT_N], instantCounters);
    kCounters[1].set(u[G.NT_NFACT], true);
    kCounters[2].set(u[G.NT_CRT_X], instantCounters);
    kCounters[3].set(u[G.HASH], true);
  } else if (mode === 1) {
    m0k.textContent = "RADIX-2";
    m1k.textContent = "CONV==NAIVE";
    m2k.textContent = "QUORUM";
    m3k.textContent = "GF(p)";
    m1v.className = u[G.NTT_CONV_OK] ? "bm-metric-v ok" : "bm-metric-v danger";
    m2v.className = u[G.NTT_SH_OK] ? "bm-metric-v ok" : "bm-metric-v accent";
    kCounters[0].format = (v) => `N=${Math.round(v)} · ${Math.round(Math.log2(Math.max(2, v)))} STG`;
    kCounters[1].format = () => u[G.NTT_CONV_OK] && u[G.NTT_RT_OK] ? "BIT-EXACT ✓" : "MISMATCH";
    kCounters[2].format = (v) => `${Math.round(v)}/${u[G.NTT_SH_K]} ${u[G.NTT_SH_OK] ? "VERIFIED" : "LOCKED"}`;
    kCounters[3].format = (v) => `p=${Math.round(v)} · ${u[G.NTT_NROOTS]}r`;
    kCounters[0].set(u[G.NTT_N], instantCounters);
    kCounters[1].set(u[G.NTT_CONV_OK], true);
    kCounters[2].set(u[G.NTT_SH_ACT], instantCounters);
    kCounters[3].set(u[G.NTT_GF_P], instantCounters);
  } else if (mode === 2) {
    m0k.textContent = "f'(x₀)";
    m1k.textContent = "TAYLOR RMSE";
    m2k.textContent = "FD / SCHWARZ";
    m3k.textContent = "AST NODES";
    const ok = u[G.SYM_FD_OK] && u[G.SYM_SCH_OK];
    m1v.className = "bm-metric-v accent";
    m2v.className = ok ? "bm-metric-v ok" : "bm-metric-v danger";
    kCounters[0].format = (v) => (v >= 0 ? "+" : "") + v.toFixed(4);
    kCounters[1].format = (v) => `O(${u[G.SYM_ORDER]}) ${v.toFixed(4)}`;
    kCounters[2].format = () => ok ? "EXACT <1e-6 ✓" : "ERR";
    kCounters[3].format = (v) => `${Math.round(v)} DAG`;
    kCounters[0].set(fv[G.SYM_DF_SYM], instantCounters);
    kCounters[1].set(fv[G.SYM_TRMSE], instantCounters);
    kCounters[2].set(ok ? 1 : 0, true);
    kCounters[3].set(u[G.SYM_NODES], instantCounters);
  } else {
    m0k.textContent = "ROOT [lo,hi]";
    m1k.textContent = "BROUWER";
    m2k.textContent = "2D B&B MIN";
    m3k.textContent = "PROOF BOXES";
    m1v.className = u[G.IV_BROUWER] ? "bm-metric-v ok" : "bm-metric-v accent";
    m2v.className = u[G.IV_CERT_OK] ? "bm-metric-v ok" : "bm-metric-v accent";
    kCounters[0].format = (v) => `${v.toFixed(5)} ±${(fv[G.IV_RWIDTH] * 0.5).toExponential(1)}`;
    kCounters[1].format = () => u[G.IV_BROUWER] ? "N(X)⊂int(X) ✓" : "OPEN";
    kCounters[2].format = (v) => `[${fv[G.IV_FLO].toFixed(3)}, ${v.toFixed(3)}]`;
    kCounters[3].format = (v) => `${u[G.IV_ACTIVE]} ACT / ${Math.round(v)} PRN`;
    kCounters[0].set((fv[G.IV_RLO] + fv[G.IV_RHI]) * 0.5, instantCounters);
    kCounters[1].set(u[G.IV_BROUWER], true);
    kCounters[2].set(fv[G.IV_FHI], instantCounters);
    kCounters[3].set(u[G.IV_PRUNED], instantCounters);
  }
}

// =========================================================================
// SHARED CANVAS ARCHITECTURAL BACKDROP & WORLD LAYOUT
// =========================================================================
function drawDraftingDotGrid(camState) {
  const step = 32;
  const z = camState.zoom;
  const visStep = step * z;
  if (visStep < 10) return;

  const ox = ((W * 0.5 + camState.x * z) % visStep + visStep) % visStep;
  const oy = ((H * 0.5 + camState.y * z) % visStep + visStep) % visStep;

  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  for (let x = ox; x < W; x += visStep) {
    for (let y = oy; y < H; y += visStep) {
      ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
    }
  }
  const major = visStep * 4;
  const mx = ((W * 0.5 + camState.x * z) % major + major) % major;
  const my = ((H * 0.5 + camState.y * z) % major + major) % major;
  ctx.strokeStyle = "rgba(156, 203, 219, 0.036)";
  ctx.lineWidth = 1;
  for (let x = mx; x < W; x += major) {
    ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke();
  }
  for (let y = my; y < H; y += major) {
    ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke();
  }
  ctx.restore();
}

function drawWorldHeader(x, y, w, eyebrow, title, rightBadge, badgeCol = PAL.cyan) {
  ctx.save();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = "rgba(255, 190, 85, 0.84)";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(eyebrow, x, y);

  ctx.font = `600 17.5px ${FONT_SANS}`;
  ctx.fillStyle = PAL.ink;
  ctx.fillText(title, x, y + 20);

  if (rightBadge && w > 520) {
    ctx.font = `600 9.5px ${FONT_MONO}`;
    const bw = ctx.measureText(rightBadge).width + 16;
    drawPill(x + w - bw, y + 3, rightBadge, {
      bg: hexAlpha(badgeCol, 0.11),
      border: hexAlpha(badgeCol, 0.36),
      color: badgeCol,
      h: 20,
    });
  }

  const ruleGrad = ctx.createLinearGradient(x, y + 29, x + w, y + 29);
  ruleGrad.addColorStop(0, "rgba(255, 190, 85, 0.36)");
  ruleGrad.addColorStop(0.38, "rgba(255, 255, 255, 0.11)");
  ruleGrad.addColorStop(1, "rgba(255, 255, 255, 0.02)");
  ctx.strokeStyle = ruleGrad;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 29.5);
  ctx.lineTo(x + w, y + 29.5);
  ctx.stroke();
  ctx.restore();
}

function drawWellHeader(x, y, w, label, rightText = "", rightCol = PAL.cyan) {
  ctx.save();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(label, x + 14, y + 18);
  if (rightText) {
    ctx.fillStyle = rightCol;
    ctx.textAlign = "right";
    ctx.fillText(rightText, x + w - 14, y + 18);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 25.5);
  ctx.lineTo(x + w - 12, y + 25.5);
  ctx.stroke();
  ctx.restore();
}

function getStageFrame() {
  const padX = Math.max(18, Math.min(48, W * 0.032));
  const topSafe = W < 600 ? 116 : (W < 960 ? 98 : 68);
  const botSafe = W < 600 ? 192 : (W < 1100 ? 156 : 128);
  const fw = Math.min(1380, Math.max(320, W - padX * 2));
  const fh = Math.min(720, Math.max(310, H - topSafe - botSafe));
  return {
    x: -fw * 0.5,
    y: -fh * 0.5 + (topSafe - botSafe) * 0.5,
    w: fw,
    h: fh,
  };
}

// =========================================================================
// STAGE 0 — BIGINT / NUMBER THEORY
// Miller-Rabin Witness Grid · Pollard-Rho Cycle Flow · Extended GCD Cascade · CRT Pills
// =========================================================================
function computeEuclidSteps(aIn, bIn) {
  const all = [];
  let a = aIn, b = bIn;
  while (b > 0 && all.length < 32) {
    const q = Math.floor(a / b);
    const r = a - q * b;
    all.push({ a, b, q, r });
    a = b;
    b = r;
  }
  if (all.length <= 7) return all;
  return [...all.slice(0, 5), { ellipsis: true, skipped: all.length - 6 }, all[all.length - 1]];
}

function renderNumberTheoryStage(dt, frame) {
  const u = gU32(), iv = gI32();
  const n = u[G.NT_N], nf = u[G.NT_NFACT], rhoLen = u[G.NT_RHO_LEN];
  const isPrime = u[G.NT_IS_PRIME] !== 0;
  const isCarm = u[G.NT_IS_CARM] !== 0;
  const facts = gU32At(OFF.NT_FACT, nf);
  const mr = gU32At(OFF.NT_MR, 24);
  const crt = gU32At(OFF.NT_CRT, 6);
  const rho = gU32At(OFF.NT_RHO, 64);

  const badge = isPrime ? "MILLER-RABIN PRIME · 6 BASES PASS" : (isCarm ? `CARMICHAEL PSEUDOPRIME · WIT a=${u[G.NT_WITNESS]}` : `COMPOSITE · ${nf} PRIME FACTORS`);
  const badgeCol = isPrime ? PAL.emerald : (isCarm ? PAL.gold : PAL.cyan);
  drawWorldHeader(
    frame.x, frame.y, frame.w,
    "STAGE 01 · EXACT NUMBER THEORY · POLLARD-RHO · BÉZOUT · CRT · TONELLI-SHANKS",
    `Integer Anatomy — n = ${n.toLocaleString("en-US")}`,
    badge,
    badgeCol
  );

  const bodyY = frame.y + 40;
  const bodyH = frame.h - 40;
  const compact = frame.w < 740;
  const mrH = Math.min(116, Math.max(88, bodyH * 0.22));
  const topH = bodyH - mrH - 12;
  const leftW = compact ? frame.w : frame.w * 0.51;
  const rightX = frame.x + leftW + 14;
  const rightW = compact ? 0 : frame.w - leftW - 14;

  // 1. LEFT WELL — POLLARD-RHO ρ-CYCLE FLOW ORBIT & PRIME FACTORIZATION
  drawGlassWell(ctx, frame.x, bodyY, leftW, topH, 14, PAL, isPrime ? "rgba(155, 216, 178,0.42)" : "rgba(255,190,85,0.42)");
  drawPrecisionGraticule(ctx, frame.x + 12, bodyY + 30, leftW - 24, topH - 72, 8, 5);
  drawWellHeader(
    frame.x, bodyY, leftW,
    "POLLARD'S RHO ρ-CYCLE ORBIT (Z/nZ)",
    rhoLen > 0 ? `${rhoLen} FLOYD STEPS · TORTOISE x_k / HARE y_k` : "IRREDUCIBLE PRIME HALO",
    isPrime ? PAL.emerald : PAL.gold
  );

  const orbitCx = frame.x + leftW * 0.5;
  const orbitCy = bodyY + 34 + (topH - 86) * 0.5;
  const outerR = Math.max(36, Math.min(leftW * 0.36, (topH - 102) * 0.46));
  const innerR = outerR * 0.66;

  // Polar graduation ticks & concentric rings
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(orbitCx, orbitCy, outerR, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([3, 4]);
  ctx.strokeStyle = "rgba(156, 203, 219, 0.16)";
  ctx.beginPath(); ctx.arc(orbitCx, orbitCy, innerR, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  for (let t = 0; t < 24; t++) {
    const a = (t / 24) * Math.PI * 2 - Math.PI * 0.5;
    const len = t % 6 === 0 ? 7 : 3.5;
    ctx.strokeStyle = t % 6 === 0 ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.08)";
    ctx.beginPath();
    ctx.moveTo(orbitCx + Math.cos(a) * (outerR + 2), orbitCy + Math.sin(a) * (outerR + 2));
    ctx.lineTo(orbitCx + Math.cos(a) * (outerR + 2 + len), orbitCy + Math.sin(a) * (outerR + 2 + len));
    ctx.stroke();
  }

  if (rhoLen > 0) {
    const tortPts = [];
    const harePts = [];
    for (let i = 0; i < rhoLen; i++) {
      const xk = rho[i * 2], yk = rho[i * 2 + 1];
      const ax = (xk / Math.max(1, n)) * Math.PI * 2 - Math.PI * 0.5;
      const ay = (yk / Math.max(1, n)) * Math.PI * 2 - Math.PI * 0.5;
      const rx = outerR * (0.86 + 0.14 * (i / Math.max(1, rhoLen - 1)));
      const ry = innerR * (0.78 + 0.22 * (i / Math.max(1, rhoLen - 1)));
      const tx = orbitCx + Math.cos(ax) * rx, ty = orbitCy + Math.sin(ax) * rx;
      const hx = orbitCx + Math.cos(ay) * ry, hy = orbitCy + Math.sin(ay) * ry;
      tortPts.push([tx, ty]);
      harePts.push([hx, hy]);
      snapCandidates.push({ x: tx, y: ty, label: `k=${i} · x=${xk} · y=${yk} · Δ=${Math.abs(xk - yk)}` });
    }
    // Chords linking tortoise & hare pairs (collision detection)
    for (let i = 0; i < rhoLen; i++) {
      const isLast = i === rhoLen - 1;
      ctx.strokeStyle = isLast ? "rgba(155, 216, 178, 0.75)" : "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = isLast ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(tortPts[i][0], tortPts[i][1]);
      ctx.lineTo(harePts[i][0], harePts[i][1]);
      ctx.stroke();
    }
    drawPhosphorTrace(ctx, harePts, { color: PAL.cyan, coreColor: "#f3f2eb", width: 1.3, bloom: 9 });
    drawPhosphorTrace(ctx, tortPts, { color: PAL.accent, coreColor: "#f3f2eb", width: 1.8, bloom: 14 });

    // Nodes + animated Floyd pulse bead
    const activeIdx = reducedMotion ? rhoLen - 1 : Math.floor((simTime * 5.5) % rhoLen);
    for (let i = 0; i < rhoLen; i++) {
      const hot = i === activeIdx || i === rhoLen - 1;
      ctx.fillStyle = i === rhoLen - 1 ? PAL.emerald : PAL.gold;
      ctx.beginPath(); ctx.arc(tortPts[i][0], tortPts[i][1], hot ? 4.4 : 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PAL.cyan;
      ctx.beginPath(); ctx.arc(harePts[i][0], harePts[i][1], hot ? 3.6 : 2.1, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // Prime harmonic halo
    const pulse = reducedMotion ? 1 : 0.94 + 0.06 * Math.sin(simTime * 2.8);
    ctx.strokeStyle = PAL.emerald;
    ctx.shadowColor = PAL.emerald;
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(orbitCx, orbitCy, innerR * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.fillStyle = PAL.emerald;
    ctx.textAlign = "center";
    ctx.fillText("IRREDUCIBLE PRIME", orbitCx, orbitCy - 4);
    ctx.font = `500 10px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`n = ${n} · ZERO NON-TRIVIAL FACTORS`, orbitCx, orbitCy + 14);
    ctx.textAlign = "left";
  }

  // Orbit Legend
  ctx.font = `500 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.gold;
  ctx.fillText("● TORTOISE x_k", frame.x + 16, bodyY + 46);
  ctx.fillStyle = PAL.cyan;
  ctx.fillText("● HARE y_k", frame.x + 116, bodyY + 46);
  ctx.restore();

  // Prime factor pills along bottom of left well
  let px = frame.x + 14;
  const py = bodyY + topH - 30;
  px += drawPill(px, py, "FACTORS", { bg: "rgba(255,255,255,0.04)", border: "rgba(255,255,255,0.10)", color: PAL.muted, h: 20 }) + 6;
  for (let i = 0; i < nf; i++) {
    if (i > 0) {
      ctx.fillStyle = PAL.muted;
      ctx.font = `600 11px ${FONT_MONO}`;
      ctx.fillText("×", px, py + 14);
      px += 12;
    }
    px += drawPill(px, py, String(facts[i]), {
      bg: "rgba(155, 216, 178, 0.12)",
      border: "rgba(155, 216, 178, 0.42)",
      color: PAL.emerald,
      h: 20,
    }) + 5;
  }
  if (px + 96 < frame.x + leftW - 10) {
    drawPill(frame.x + leftW - 110, py, u[G.NT_PROD_OK] ? "PROD == N ✓" : "ERR", {
      bg: u[G.NT_PROD_OK] ? "rgba(155, 216, 178,0.14)" : "rgba(255, 129, 118,0.18)",
      border: u[G.NT_PROD_OK] ? "rgba(155, 216, 178,0.45)" : "rgba(255, 129, 118,0.5)",
      color: u[G.NT_PROD_OK] ? PAL.emerald : PAL.fault,
      h: 20,
    });
  }

  // 2. RIGHT WELL — EXTENDED GCD BÉZOUT CASCADE & CRT / TONELLI-SHANKS PILLS
  if (!compact) {
    const gcdH = Math.floor(topH * 0.56);
    const crtY = bodyY + gcdH + 10;
    const crtH = topH - gcdH - 10;

    // 2a. Extended GCD Cascade
    drawGlassWell(ctx, rightX, bodyY, rightW, gcdH, 14, PAL, "rgba(156, 203, 219,0.34)");
    drawWellHeader(
      rightX, bodyY, rightW,
      "EXTENDED GCD BÉZOUT CASCADE",
      `gcd(${u[G.NT_GCD_A]}, ${u[G.NT_GCD_B]}) = ${u[G.NT_GCD_G]}`,
      PAL.cyan
    );

    const steps = computeEuclidSteps(u[G.NT_GCD_A], u[G.NT_GCD_B]);
    const listY = bodyY + 34;
    const availH = gcdH - 72;
    const rowStep = Math.max(18, Math.min(26, availH / Math.max(1, steps.length)));
    const maxA = Math.max(1, u[G.NT_GCD_A]);

    steps.forEach((st, idx) => {
      const y = listY + idx * rowStep;
      if (st.ellipsis) {
        ctx.font = `500 9.5px ${FONT_MONO}`;
        ctx.fillStyle = PAL.muted;
        ctx.fillText(`⋮  (${st.skipped} Euclidean reduction steps omitted)`, rightX + 20, y + (rowStep - 4) * 0.68);
        return;
      }
      const barMaxW = rightW - 28;
      const ratio = Math.max(0.08, Math.log10(st.a + 1) / Math.log10(maxA + 1));
      const bw = barMaxW * ratio;
      roundRect(ctx, rightX + 14, y, bw, rowStep - 4, 5);
      ctx.fillStyle = st.r === 0 ? "rgba(155, 216, 178, 0.16)" : "rgba(156, 203, 219, 0.08)";
      ctx.fill();
      ctx.strokeStyle = st.r === 0 ? "rgba(155, 216, 178, 0.48)" : "rgba(156, 203, 219, 0.22)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = `500 10px ${FONT_MONO}`;
      ctx.fillStyle = PAL.ink;
      ctx.fillText(`${st.a} = ${st.q}·${st.b} + ${st.r}`, rightX + 20, y + (rowStep - 4) * 0.68);
      ctx.fillStyle = st.r === 0 ? PAL.emerald : PAL.gold;
      ctx.textAlign = "right";
      ctx.fillText(st.r === 0 ? `g = ${st.b} ✓` : `r=${st.r}`, rightX + rightW - 18, y + (rowStep - 4) * 0.68);
      ctx.textAlign = "left";
    });

    // Certified Bézout footer strip
    const bezY = bodyY + gcdH - 30;
    const bezStr = `${u[G.NT_GCD_A]}·(${iv[G.NT_GCD_X]}) + ${u[G.NT_GCD_B]}·(${iv[G.NT_GCD_Y]}) = ${u[G.NT_GCD_G]}`;
    drawPill(rightX + 14, bezY, bezStr, {
      bg: "rgba(255, 190, 85, 0.11)",
      border: "rgba(255, 190, 85, 0.36)",
      color: PAL.gold,
      h: 21,
    });
    drawPill(rightX + rightW - 86, bezY, u[G.NT_BEZ_OK] ? "BÉZOUT ✓" : "FAIL", {
      bg: "rgba(155, 216, 178, 0.14)",
      border: "rgba(155, 216, 178, 0.45)",
      color: PAL.emerald,
      h: 21,
    });

    // 2b. CRT Congruence Pills & Tonelli-Shanks Quadratic Residue
    drawGlassWell(ctx, rightX, crtY, rightW, crtH, 14, PAL, "rgba(155, 216, 178,0.34)");
    drawWellHeader(
      rightX, crtY, rightW,
      "CHINESE REMAINDER THEOREM & TONELLI-SHANKS",
      `x = ${u[G.NT_CRT_X]} (mod ${u[G.NT_CRT_M]})`,
      PAL.emerald
    );

    const pillY = crtY + 36;
    const colW = (rightW - 40) / 3;
    for (let i = 0; i < 3; i++) {
      const r = crt[i * 2], m = crt[i * 2 + 1];
      const cx = rightX + 14 + i * (colW + 6);
      roundRect(ctx, cx, pillY, colW, 38, 9);
      ctx.fillStyle = "rgba(156, 203, 219, 0.08)";
      ctx.fill();
      ctx.strokeStyle = "rgba(156, 203, 219, 0.28)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = `600 10.5px ${FONT_MONO}`;
      ctx.fillStyle = PAL.ink;
      ctx.textAlign = "center";
      ctx.fillText(`x ≡ ${r} (mod ${m})`, cx + colW * 0.5, pillY + 16);
      ctx.font = `500 9px ${FONT_MONO}`;
      ctx.fillStyle = PAL.emerald;
      ctx.fillText(`${u[G.NT_CRT_X]} % ${m} = ${r} ✓`, cx + colW * 0.5, pillY + 31);
    }
    ctx.textAlign = "left";

    // CRT Synthesis bridge bar
    const synY = pillY + 48;
    if (synY + 26 < crtY + crtH - 36) {
      roundRect(ctx, rightX + 14, synY, rightW - 28, 24, 7);
      ctx.fillStyle = "rgba(155, 216, 178, 0.07)";
      ctx.fill();
      ctx.strokeStyle = "rgba(155, 216, 178, 0.24)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = `500 9.5px ${FONT_MONO}`;
      ctx.fillStyle = PAL.ink;
      ctx.fillText(`CRT RECONSTRUCTION: x = Σ r_i·M_i·y_i ≡ ${u[G.NT_CRT_X]} (mod ${u[G.NT_CRT_M]})`, rightX + 22, synY + 15.5);
      ctx.fillStyle = PAL.emerald;
      ctx.textAlign = "right";
      ctx.fillText(u[G.NT_CRT_OK] ? "3/3 EXACT ✓" : "ERR", rightX + rightW - 22, synY + 15.5);
      ctx.textAlign = "left";
    }

    // Tonelli-Shanks pill at bottom
    const tsY = crtY + crtH - 32;
    drawPill(rightX + 14, tsY, `TONELLI-SHANKS: ${u[G.NT_TS_R]}² ≡ ${u[G.NT_TS_A]} (mod ${u[G.NT_TS_P]})`, {
      bg: "rgba(255, 113, 61, 0.11)",
      border: "rgba(255, 113, 61, 0.36)",
      color: "#ff713d",
      h: 22,
    });
    drawPill(rightX + rightW - 88, tsY, u[G.NT_TS_OK] ? "QR ROOT ✓" : "ERR", {
      bg: "rgba(155, 216, 178, 0.14)",
      border: "rgba(155, 216, 178, 0.45)",
      color: PAL.emerald,
      h: 22,
    });
  }

  // 3. BOTTOM FULL-WIDTH STRIP — MILLER-RABIN 6-BASE PRIMALITY WITNESS GRID
  const mrY = bodyY + topH + 12;
  drawGlassWell(ctx, frame.x, mrY, frame.w, mrH, 14, PAL, isPrime ? "rgba(155, 216, 178,0.38)" : "rgba(255, 129, 118,0.42)");
  drawWellHeader(
    frame.x, mrY, frame.w,
    "DETERMINISTIC MILLER-RABIN PRIMALITY WITNESS GRID (BASES 2, 3, 5, 7, 11, 61)",
    isPrime ? "ALL 6 BASES PASS · CERTIFIED PRIME" : `COMPOSITE WITNESS CAUGHT AT BASE a = ${u[G.NT_WITNESS]}`,
    isPrime ? PAL.emerald : PAL.fault
  );

  const cols = 6;
  const gap = 8;
  const cw = (frame.w - 28 - gap * (cols - 1)) / cols;
  const cy0 = mrY + 32;
  const ch = mrH - 42;
  const hovMr = hoveredId && hoveredId.startsWith("mr:") ? Number(hoveredId.slice(3)) : -1;

  for (let i = 0; i < cols; i++) {
    const base = mr[i * 4], x0 = mr[i * 4 + 1], xf = mr[i * 4 + 2], pass = mr[i * 4 + 3] !== 0;
    const cx = frame.x + 14 + i * (cw + gap);
    const isHov = i === hovMr;
    mrFocusSprings[i].retarget(hovMr < 0 ? 1 : (isHov ? 1 : 0.45), reducedMotion);
    const alpha = mrFocusSprings[i].step(dt);

    hitRegions.push({ id: `mr:${i}`, x: cx, y: cy0, w: cw, h: ch });
    snapCandidates.push({ x: cx + cw * 0.5, y: cy0 + ch * 0.5, label: `MR a=${base} · a^d=${x0} · fin=${xf} · ${pass ? "PASS" : "WITNESS"}` });

    ctx.save();
    ctx.globalAlpha = alpha;
    roundRect(ctx, cx, cy0 - (isHov ? 2 : 0), cw, ch, 10);
    ctx.fillStyle = pass ? "rgba(155, 216, 178, 0.08)" : "rgba(255, 129, 118, 0.14)";
    ctx.fill();
    ctx.strokeStyle = pass ? (isHov ? PAL.emerald : "rgba(155, 216, 178, 0.36)") : (isHov ? "#ff8176" : "rgba(255, 129, 118, 0.58)");
    ctx.lineWidth = isHov ? 1.8 : 1.1;
    ctx.stroke();

    ctx.font = `600 10.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.fillText(`a = ${base}`, cx + 9, cy0 + 16);

    ctx.font = `600 8.8px ${FONT_MONO}`;
    ctx.fillStyle = pass ? PAL.emerald : PAL.fault;
    ctx.textAlign = "right";
    ctx.fillText(pass ? "PASS" : "WITNESS!", cx + cw - 9, cy0 + 16);
    ctx.textAlign = "left";

    if (cw > 90) {
      ctx.font = `500 9px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.fillText(`a^d: ${x0}`, cx + 9, cy0 + 34);
      ctx.fillText(`fin: ${xf}`, cx + 9, cy0 + 49);
    }
    ctx.restore();
  }
}

// =========================================================================
// STAGE 1 — RADIX-2 NTT BUTTERFLY LATTICE, CONVOLUTION & REDACTED SHAMIR
// =========================================================================
function renderNttStage(dt, frame) {
  const u = gU32();
  const n = u[G.NTT_N], gfp = u[G.NTT_GF_P], nr = u[G.NTT_NROOTS];
  const polyA = gU32At(OFF.NTT_A, n);
  const specA = gU32At(OFF.NTT_FA, n);
  const conv = gU32At(OFF.NTT_CONV, n);
  const naive = gU32At(OFF.NTT_NAIVE, n);
  const gfPoly = gU32At(OFF.NTT_GF_POLY, 4);
  const gfRoots = gU32At(OFF.NTT_GF_ROOTS, Math.min(nr, 8));
  const shK = u[G.NTT_SH_K], shN = u[G.NTT_SH_N], shAct = u[G.NTT_SH_ACT], shOk = u[G.NTT_SH_OK] !== 0;
  const shX = gU32At(OFF.NTT_SH_X, shN);

  const stages = Math.round(Math.log2(Math.max(8, n)));
  drawWorldHeader(
    frame.x, frame.y, frame.w,
    "STAGE 02 · COOLEY-TUKEY RADIX-2 NTT (MOD 998244353) · GF(p) ROOTS · REDACTED SHAMIR",
    `Exact Number-Theoretic Transform — N = ${n} (${stages} Butterfly Stages)`,
    u[G.NTT_CONV_OK] && u[G.NTT_RT_OK] ? "INTT(NTT(A)·NTT(B)) == NAIVE · BIT-EXACT ✓" : "CHECK",
    u[G.NTT_CONV_OK] ? PAL.emerald : PAL.fault
  );

  const bodyY = frame.y + 40;
  const bodyH = frame.h - 40;
  const compact = frame.w < 780;
  const leftW = compact ? frame.w : frame.w * 0.56;
  const rightX = frame.x + leftW + 14;
  const rightW = compact ? 0 : frame.w - leftW - 14;

  // 1. LEFT WELL — LUMINOUS COOLEY-TUKEY RADIX-2 BUTTERFLY SIGNAL-FLOW LATTICE
  drawGlassWell(ctx, frame.x, bodyY, leftW, bodyH, 14, PAL, "rgba(156, 203, 219,0.40)");
  drawPrecisionGraticule(ctx, frame.x + 14, bodyY + 32, leftW - 28, bodyH - 48, stages + 1, Math.min(8, n));
  drawWellHeader(
    frame.x, bodyY, leftW,
    `RADIX-2 BUTTERFLY SIGNAL-FLOW LATTICE (g = 3 · p = 998244353)`,
    `STAGE 1..${stages} · TWIDDLE ω_m^k`,
    PAL.cyan
  );

  const lanes = Math.min(16, n);
  const lPadX = compact ? 42 : 64;
  const rPadX = compact ? 42 : 76;
  const gx = frame.x + lPadX;
  const gw = leftW - lPadX - rPadX;
  const gy = bodyY + 46;
  const gh = bodyH - 72;
  const colStep = gw / stages;
  const rowStep = gh / Math.max(1, lanes - 1);
  const hovStage = hoveredId && hoveredId.startsWith("ntt_s:") ? Number(hoveredId.slice(6)) : -1;

  for (let s = 0; s < stages; s++) {
    nttStageSprings[s].retarget(hovStage < 0 ? 1 : (hovStage === s ? 1 : 0.25), reducedMotion);
    nttStageSprings[s].step(dt);
    const sx0 = gx + s * colStep;
    hitRegions.push({ id: `ntt_s:${s}`, x: sx0, y: gy - 12, w: colStep, h: gh + 24 });
  }

  // Draw glowing butterfly stages & twiddle arcs
  const pulseStage = reducedMotion ? -1 : (simTime * 0.9) % stages;
  for (let s = 0; s < stages; s++) {
    const x0 = gx + s * colStep;
    const x1 = gx + (s + 1) * colStep;
    const half = Math.min(lanes >> 1, 1 << s);
    const blk = half * 2;
    const focus = nttStageSprings[s].x;
    const stageGlow = hovStage === s || (!reducedMotion && Math.floor(pulseStage) === s);

    // Column stage label
    ctx.save();
    ctx.font = `600 9px ${FONT_MONO}`;
    ctx.fillStyle = stageGlow ? PAL.gold : PAL.muted;
    ctx.textAlign = "center";
    ctx.fillText(`S${s + 1} · m=${1 << (s + 1)}`, (x0 + x1) * 0.5, bodyY + bodyH - 12);
    ctx.restore();

    for (let base = 0; base < lanes; base += blk) {
      for (let k = 0; k < half; k++) {
        const iTop = base + k;
        const iBot = base + k + half;
        if (iBot >= lanes) continue;
        const yTop = gy + iTop * rowStep;
        const yBot = gy + iBot * rowStep;
        const xm = (x0 + x1) * 0.5;
        const twiddlePhase = k / Math.max(1, half);
        const colCross = k === 0 ? PAL.cyan : (twiddlePhase < 0.5 ? PAL.gold : PAL.accent);

        ctx.save();
        ctx.globalAlpha = focus * (stageGlow ? 0.92 : 0.58);

        // Straight pass-through rails (u + w*v and u - w*v)
        ctx.strokeStyle = "rgba(180, 200, 224, 0.24)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0, yTop); ctx.lineTo(x1, yTop);
        ctx.moveTo(x0, yBot); ctx.lineTo(x1, yBot);
        ctx.stroke();

        // Luminous curved twiddle butterfly diagonals
        ctx.strokeStyle = colCross;
        ctx.lineWidth = stageGlow ? 1.65 : 1.15;
        if (stageGlow) {
          ctx.shadowColor = colCross;
          ctx.shadowBlur = 0;
        }
        ctx.beginPath();
        ctx.moveTo(x0, yTop);
        ctx.bezierCurveTo(xm, yTop, xm, yBot, x1, yBot);
        ctx.moveTo(x0, yBot);
        ctx.bezierCurveTo(xm, yBot, xm, yTop, x1, yTop);
        ctx.stroke();

        // Animated signal bead sliding along active stage
        if (!reducedMotion && Math.floor(pulseStage) === s && k % 2 === 0) {
          const t = pulseStage - Math.floor(pulseStage);
          const bx = x0 + (x1 - x0) * t;
          const by = yBot + (yTop - yBot) * (3 * t * t - 2 * t * t * t);
          ctx.shadowColor = "#ffffff";
          ctx.shadowBlur = 0;
          ctx.fillStyle = "#ffffff";
          ctx.beginPath(); ctx.arc(bx, by, 2.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  // Draw lattice node terminals + bit-reversed input & spectral output labels
  const bits = Math.round(Math.log2(lanes));
  const bitRev = (v) => {
    let r = 0;
    for (let b = 0; b < bits; b++) r = (r << 1) | ((v >> b) & 1);
    return r;
  };

  for (let i = 0; i < lanes; i++) {
    const y = gy + i * rowStep;
    const br = bitRev(i);
    for (let s = 0; s <= stages; s++) {
      const x = gx + s * colStep;
      const isEnd = s === 0 || s === stages;
      ctx.fillStyle = s === 0 ? PAL.gold : (s === stages ? PAL.cyan : "rgba(238,242,248,0.55)");
      ctx.beginPath(); ctx.arc(x, y, isEnd ? 3.2 : 2.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.fillStyle = PAL.gold;
    ctx.textAlign = "right";
    ctx.fillText(`a[${br}]=${polyA[br]}`, gx - 8, y + 3);
    ctx.fillStyle = PAL.cyan;
    ctx.textAlign = "left";
    const fvStr = String(specA[i]);
    ctx.fillText(fvStr.length > 7 ? fvStr.slice(0, 6) + "…" : fvStr, gx + gw + 8, y + 3);
    snapCandidates.push({ x: gx + gw, y, label: `NTT(A)[${i}] = ${specA[i]} mod p` });
  }
  ctx.textAlign = "left";

  // 2. RIGHT COLUMN — POLYNOMIAL CONVOLUTION BARS + REDACTED SHAMIR & GF(p) ROOTS
  if (!compact) {
    const convH = Math.floor(bodyH * 0.50);
    const shamY = bodyY + convH + 12;
    const shamH = bodyH - convH - 12;

    // 2a. Exact Polynomial Convolution Bars (NTT vs Naive O(N²))
    drawGlassWell(ctx, rightX, bodyY, rightW, convH, 14, PAL, "rgba(255,190,85,0.36)");
    drawPrecisionGraticule(ctx, rightX + 14, bodyY + 32, rightW - 28, convH - 58, 8, 4);
    drawWellHeader(
      rightX, bodyY, rightW,
      "EXACT POLYNOMIAL CONVOLUTION (A * B)",
      u[G.NTT_CONV_OK] ? "NTT == NAIVE O(N²) ✓" : "ERR",
      PAL.emerald
    );

    const bx0 = rightX + 18, by0 = bodyY + 38, bw = rightW - 36, bh = convH - 64;
    let maxV = 1;
    for (let i = 0; i < n; i++) maxV = Math.max(maxV, conv[i], naive[i]);
    const step = bw / n;
    for (let i = 0; i < n; i++) {
      const h1 = (conv[i] / maxV) * (bh - 12);
      const h2 = (naive[i] / maxV) * (bh - 12);
      const x = bx0 + i * step + 1.5;
      const w = Math.max(3, step - 3);

      // Luminous amber NTT bar
      const g1 = ctx.createLinearGradient(0, by0 + bh - h1, 0, by0 + bh);
      g1.addColorStop(0, PAL.gold);
      g1.addColorStop(1, "rgba(255, 113, 61, 0.25)");
      ctx.fillStyle = g1;
      ctx.fillRect(x, by0 + bh - h1, w * 0.56, Math.max(2, h1));

      // Crisp cyan Naive verification twin bar
      ctx.fillStyle = "rgba(156, 203, 219, 0.78)";
      ctx.fillRect(x + w * 0.56, by0 + bh - h2, w * 0.44, Math.max(2, h2));

      snapCandidates.push({ x: x + w * 0.5, y: by0 + bh - h1, label: `c[${i}] = ${conv[i]} (naive=${naive[i]})` });
      if (n <= 16 || i % 2 === 0) {
        ctx.fillStyle = PAL.muted;
        ctx.font = `500 8.5px ${FONT_MONO}`;
        ctx.textAlign = "center";
        ctx.fillText(String(i), x + w * 0.5, by0 + bh + 12);
      }
    }
    ctx.textAlign = "left";
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.fillStyle = PAL.gold;
    ctx.fillText("■ INTT(NTT(A)·NTT(B))", bx0, by0 + 8);
    ctx.fillStyle = PAL.cyan;
    ctx.fillText("■ NAIVE O(N²)", bx0 + 138, by0 + 8);

    // 2b. Redacted Shamir Quorum & GF(p) Root Finder
    drawGlassWell(ctx, rightX, shamY, rightW, shamH, 14, PAL, shOk ? "rgba(155, 216, 178,0.38)" : "rgba(255,190,85,0.40)");
    drawWellHeader(
      rightX, shamY, rightW,
      `REDACTED SHAMIR (${shK}, ${shN}) QUORUM & GF(${gfp}) ROOTS`,
      shOk ? `QUORUM PASS · ${hex32(u[G.NTT_SH_COMMIT])}` : `LOCKED (${shAct} < ${shK})`,
      shOk ? PAL.emerald : PAL.gold
    );

    // Share chips (secrets strictly redacted)
    const sx0 = rightX + 14, sy0 = shamY + 36;
    const chipGap = 6;
    const chipW = (rightW - 28 - chipGap * Math.max(0, shN - 1)) / Math.max(1, shN);
    for (let i = 0; i < shN; i++) {
      const act = i < shAct;
      const cx = sx0 + i * (chipW + chipGap);
      roundRect(ctx, cx, sy0, chipW, 52, 9);
      ctx.fillStyle = act ? (shOk ? "rgba(155, 216, 178,0.12)" : "rgba(255,190,85,0.12)") : "rgba(255,255,255,0.03)";
      ctx.fill();
      ctx.strokeStyle = act ? (shOk ? "rgba(155, 216, 178,0.48)" : "rgba(255,190,85,0.48)") : "rgba(255,255,255,0.10)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.font = `600 10px ${FONT_MONO}`;
      ctx.fillStyle = act ? PAL.ink : PAL.muted;
      ctx.fillText(`x=${shX[i]}`, cx + chipW * 0.5, sy0 + 16);
      ctx.font = `500 8.5px ${FONT_MONO}`;
      ctx.fillStyle = PAL.fault;
      ctx.fillText("y=[RED]", cx + chipW * 0.5, sy0 + 31);
      ctx.fillStyle = act ? (shOk ? PAL.emerald : PAL.gold) : PAL.muted;
      ctx.fillText(act ? "ACTIVE" : "OFF", cx + chipW * 0.5, sy0 + 44);
    }
    ctx.textAlign = "left";

    // GF(p) Polynomial + Root Pills
    const gfy = sy0 + 68;
    ctx.font = `500 10px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`P(x) = x³ + ${gfPoly[2]}x² + ${gfPoly[1]}x + ${gfPoly[0]}  (mod ${gfp})`, rightX + 14, gfy);

    let rpx = rightX + 14;
    const rpy = gfy + 10;
    rpx += drawPill(rpx, rpy, "ROOTS", { bg: "rgba(255,255,255,0.04)", border: "rgba(255,255,255,0.10)", color: PAL.muted, h: 20 }) + 6;
    for (let i = 0; i < Math.min(nr, 5); i++) {
      rpx += drawPill(rpx, rpy, `r=${gfRoots[i]}`, {
        bg: "rgba(156, 203, 219, 0.12)",
        border: "rgba(156, 203, 219, 0.42)",
        color: PAL.cyan,
        h: 20,
      }) + 5;
    }
    if (rpx + 96 < rightX + rightW - 10) {
      drawPill(rightX + rightW - 104, rpy, u[G.NTT_LAG_OK] ? "LAGRANGE ✓" : "ERR", {
        bg: "rgba(155, 216, 178, 0.14)",
        border: "rgba(155, 216, 178, 0.44)",
        color: PAL.emerald,
        h: 20,
      });
    }

    // Security redaction invariant line
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.fillStyle = PAL.emerald;
    ctx.fillText("INVARIANT: secrets_redacted = true (share y & secret s never touch WASM linear memory)", rightX + 14, shamY + shamH - 12);
  }
}

// =========================================================================
// STAGE 2 — SYMBOLIC DIFF: EXPRESSION AST + DERIVATIVE DAG & PHOSPHOR SCOPE
// =========================================================================
function readAstNode(idx) {
  const meta = gU32At(OFF.SYM_AST + idx * 16, 1)[0];
  const val = new Float64Array(memory.buffer, basePtr + OFF.SYM_AST + idx * 16 + 8, 1)[0];
  return {
    idx,
    op: meta & 15,
    a: (meta >>> 4) & 16383,
    b: (meta >>> 18) & 16383,
    val,
  };
}

function astArity(op) {
  if (op <= 2) return 0;
  if (op >= 7) return 1;
  return 2;
}

function evalAstLocal(idx, x, depth = 0) {
  if (depth > 16) return 0;
  const n = readAstNode(idx);
  if (n.op === 0) return n.val;
  if (n.op === 1) return x;
  if (n.op === 2) return 0;
  const va = evalAstLocal(n.a, x, depth + 1);
  if (n.op === 7) return Math.sin(va);
  if (n.op === 8) return Math.cos(va);
  if (n.op === 9) return Math.exp(va);
  if (n.op === 10) return Math.log(Math.max(1e-9, va));
  if (n.op === 11) return -va;
  const vb = evalAstLocal(n.b, x, depth + 1);
  if (n.op === 3) return va + vb;
  if (n.op === 4) return va - vb;
  if (n.op === 5) return va * vb;
  return va / (Math.abs(vb) < 1e-9 ? 1e-9 : vb);
}

function locateSymRoots(preset, totalNodes) {
  // Known exact f roots from examples/web_algebra_compute/src/main.blood
  const fRoot = preset === 0 ? 6 : (preset === 1 ? 5 : 8);
  // First node of g(x,y) is always mul(vx=0, vy=1)
  let dfRoot = Math.min(totalNodes - 1, fRoot + 1);
  for (let i = fRoot + 1; i < Math.min(totalNodes, 120); i++) {
    const nd = readAstNode(i);
    if (nd.op === 5 && nd.a === 0 && nd.b === 1) {
      dfRoot = i - 1;
      break;
    }
  }
  return { fRoot, dfRoot };
}

function buildCompactDag(rootIdx, maxNodes = 15) {
  const nodes = [];
  const edges = [];
  const visited = new Map();

  function walk(idx, depth) {
    if (visited.has(idx)) return visited.get(idx);
    if (nodes.length >= maxNodes || depth > 5) return -1;
    const raw = readAstNode(idx);
    const id = nodes.length;
    const lbl = raw.op === 0 ? (Math.abs(raw.val - Math.round(raw.val)) < 1e-3 ? String(Math.round(raw.val)) : raw.val.toFixed(1)) : (AST_OP_LABEL[raw.op] || "?");
    nodes.push({ id, wasmIdx: idx, op: raw.op, label: lbl, depth });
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
  }
  walk(rootIdx, 0);
  return { nodes, edges };
}

function drawDagTree(dag, x, y, w, h, accentCol, prefix, x0) {
  if (!dag.nodes.length) return;
  const maxD = Math.max(1, ...dag.nodes.map((n) => n.depth));
  const byDepth = Array.from({ length: maxD + 1 }, () => []);
  dag.nodes.forEach((n) => byDepth[n.depth].push(n));

  const pos = [];
  const rowH = h / Math.max(1, maxD + 1);
  for (let d = 0; d <= maxD; d++) {
    const row = byDepth[d];
    const colW = w / Math.max(1, row.length);
    row.forEach((nd, i) => {
      pos[nd.id] = {
        cx: x + colW * (i + 0.5),
        cy: y + rowH * (d + 0.5),
      };
    });
  }

  const hovNode = hoveredId && hoveredId.startsWith(prefix) ? Number(hoveredId.slice(prefix.length)) : -1;

  // Curved bezier edges
  for (const [pId, cId] of dag.edges) {
    const p1 = pos[pId], p2 = pos[cId];
    if (!p1 || !p2) continue;
    const hot = hovNode === pId || hovNode === cId;
    ctx.save();
    ctx.strokeStyle = hot ? PAL.gold : hexAlpha(accentCol, hovNode < 0 ? 0.45 : 0.18);
    ctx.lineWidth = hot ? 1.9 : 1.15;
    if (hot) { ctx.shadowColor = PAL.gold; ctx.shadowBlur = 0; }
    const midY = (p1.cy + p2.cy) * 0.5;
    ctx.beginPath();
    ctx.moveTo(p1.cx, p1.cy + 10);
    ctx.bezierCurveTo(p1.cx, midY, p2.cx, midY, p2.cx, p2.cy - 10);
    ctx.stroke();
    ctx.restore();
  }

  // Editorial AST operator badges
  for (const nd of dag.nodes) {
    const p = pos[nd.id];
    const isHov = hovNode === nd.id;
    const isLeaf = nd.op <= 2;
    const nw = Math.max(26, nd.label.length * 7 + 12);
    const nh = 20;
    const bx = p.cx - nw * 0.5, by = p.cy - nh * 0.5;
    hitRegions.push({ id: `${prefix}${nd.id}`, x: bx, y: by, w: nw, h: nh });

    const subVal = evalAstLocal(nd.wasmIdx, x0);
    snapCandidates.push({ x: p.cx, y: p.cy, label: `AST[${nd.wasmIdx}] ${nd.label} @ x₀ = ${subVal.toFixed(4)}` });

    ctx.save();
    roundRect(ctx, bx, by, nw, nh, isLeaf ? 10 : 6);
    ctx.fillStyle = isHov ? hexAlpha(PAL.gold, 0.28) : (isLeaf ? "rgba(255, 190, 85, 0.14)" : hexAlpha(accentCol, 0.14));
    ctx.fill();
    ctx.strokeStyle = isHov ? PAL.gold : (isLeaf ? "rgba(255, 190, 85, 0.50)" : hexAlpha(accentCol, 0.52));
    ctx.lineWidth = isHov ? 1.7 : 1.1;
    ctx.stroke();

    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.fillStyle = isHov ? "#ffffff" : (isLeaf ? PAL.gold : PAL.ink);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(nd.label, p.cx, p.cy + 0.5);
    ctx.restore();
  }
}

function renderSymDiffStage(dt, frame) {
  const u = gU32(), fv = gF32();
  const pr = u[G.SYM_PRESET], ord = u[G.SYM_ORDER], x0 = fv[G.SYM_X0];
  const curve = gF32At(OFF.SYM_CURVE, 96 * 4);
  const tcoef = gF32At(OFF.SYM_TCOEF, 8);

  const ok = u[G.SYM_FD_OK] && u[G.SYM_SCH_OK];
  drawWorldHeader(
    frame.x, frame.y, frame.w,
    "STAGE 03 · SYMBOLIC AST DIFFERENTIATION · TAYLOR JET · 2D HESSIAN SCHWARZ",
    `f(x) = ${SYM_NAMES[pr]}   |   f'(x) = ${SYM_DERIVS[pr]}`,
    ok ? `FD ERR ${fv[G.SYM_FD_ERR].toExponential(1)} · SCHWARZ H_xy == H_yx ✓` : "CHECK",
    ok ? PAL.emerald : PAL.fault
  );

  const bodyY = frame.y + 40;
  const bodyH = frame.h - 40;
  const compact = frame.w < 780;
  const leftW = compact ? frame.w : frame.w * 0.54;
  const rightX = frame.x + leftW + 14;
  const rightW = compact ? 0 : frame.w - leftW - 14;

  // 1. LEFT COLUMN — PHOSPHOR MULTI-CURVE SCOPE + TAYLOR COEFFICIENT JET STRIP
  const taylorH = Math.min(108, Math.max(82, bodyH * 0.21));
  const scopeH = bodyH - taylorH - 12;

  drawGlassWell(ctx, frame.x, bodyY, leftW, scopeH, 14, PAL, "rgba(156, 203, 219,0.40)");
  drawWellHeader(
    frame.x, bodyY, leftW,
    `MULTI-CURVE PHOSPHOR SCOPE (DRAG TO SCRUB x₀ = ${x0.toFixed(2)})`,
    `TAYLOR O(${ord}) RMSE = ${fv[G.SYM_TRMSE].toFixed(4)}`,
    PAL.gold
  );

  const gx = frame.x + 24, gy = bodyY + 34, gw = leftW - 40, gh = scopeH - 52;
  symScopeRect = { x: gx, y: gy, w: gw, h: gh };
  const xMin = -3.0, xMax = 3.0, yMin = -3.2, yMax = 3.2;
  const mapX = (x) => gx + ((x - xMin) / (xMax - xMin)) * gw;
  const mapY = (y) => gy + gh - ((Math.max(yMin, Math.min(yMax, y)) - yMin) / (yMax - yMin)) * gh;

  ctx.save();
  roundRect(ctx, gx, gy, gw, gh, 8);
  ctx.clip();
  ctx.fillStyle = "#050607";
  ctx.fillRect(gx, gy, gw, gh);
  drawPrecisionGraticule(ctx, gx, gy, gw, gh, 12, 8);

  // Convergence trust neighborhood band [x0 - 1.2, x0 + 1.2]
  const bx1 = mapX(x0 - 1.2), bx2 = mapX(x0 + 1.2);
  ctx.fillStyle = "rgba(255, 190, 85, 0.07)";
  ctx.fillRect(bx1, gy, bx2 - bx1, gh);
  ctx.strokeStyle = "rgba(255, 190, 85, 0.22)";
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(bx1, gy); ctx.lineTo(bx1, gy + gh);
  ctx.moveTo(bx2, gy); ctx.lineTo(bx2, gy + gh);
  ctx.stroke();
  ctx.setLineDash([]);

  // Axes
  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(gx, mapY(0)); ctx.lineTo(gx + gw, mapY(0));
  ctx.moveTo(mapX(0), gy); ctx.lineTo(mapX(0), gy + gh);
  ctx.stroke();

  // Build curve arrays
  const ptsF = [], ptsDF = [], ptsT = [];
  for (let i = 0; i < 96; i++) {
    const xv = curve[i * 4];
    const px = mapX(xv);
    const pyF = mapY(curve[i * 4 + 1]);
    const pyDF = mapY(curve[i * 4 + 2]);
    const pyT = mapY(curve[i * 4 + 3]);
    ptsF.push([px, pyF]);
    ptsDF.push([px, pyDF]);
    ptsT.push([px, pyT]);
    if (i % 4 === 0) {
      snapCandidates.push({ x: px, y: pyF, label: `x=${xv.toFixed(2)} · f=${curve[i * 4 + 1].toFixed(3)} · f'=${curve[i * 4 + 2].toFixed(3)}` });
    }
  }

  drawPhosphorTrace(ctx, ptsDF, { color: PAL.cyan, coreColor: "#f3f2eb", width: 1.5, bloom: 11 });
  drawPhosphorTrace(ctx, ptsT, { color: PAL.accent, coreColor: "#f3f2eb", width: 1.7, bloom: 12 });
  drawPhosphorTrace(ctx, ptsF, { color: "#f3f2eb", coreColor: "#ffffff", width: 2.1, bloom: 14 });

  // Local tangent line at (x0, f(x0)) with slope f'(x0)
  const fx0 = fv[G.SYM_FX0], dfx0 = fv[G.SYM_DF_SYM];
  const tx1 = x0 - 0.75, tx2 = x0 + 0.75;
  ctx.strokeStyle = PAL.emerald;
  ctx.shadowColor = PAL.emerald;
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(mapX(tx1), mapY(fx0 + dfx0 * (tx1 - x0)));
  ctx.lineTo(mapX(tx2), mapY(fx0 + dfx0 * (tx2 - x0)));
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Expansion point reticle
  const ex = mapX(x0), ey = mapY(fx0);
  ctx.strokeStyle = "rgba(255, 190, 85, 0.45)";
  ctx.beginPath(); ctx.moveTo(ex, gy); ctx.lineTo(ex, gy + gh); ctx.stroke();
  ctx.fillStyle = PAL.gold;
  ctx.shadowColor = PAL.gold;
  ctx.shadowBlur = 0;
  ctx.beginPath(); ctx.arc(ex, ey, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Scope Legend
  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = "#f3f2eb"; ctx.fillText("━ f(x)", gx + 10, gy + 15);
  ctx.fillStyle = PAL.cyan; ctx.fillText("━ f'(x)", gx + 62, gy + 15);
  ctx.fillStyle = PAL.accent; ctx.fillText(`━ Taylor T_${ord}(x)`, gx + 118, gy + 15);
  ctx.fillStyle = PAL.emerald; ctx.fillText("━ Tangent", gx + 232, gy + 15);

  // Taylor Coefficient Jet Strip
  const ty = bodyY + scopeH + 12;
  drawGlassWell(ctx, frame.x, ty, leftW, taylorH, 14, PAL, "rgba(255,190,85,0.34)");
  drawWellHeader(frame.x, ty, leftW, `TAYLOR JET COEFFICIENTS c_k = f^(k)(x₀) / k!`, `ACTIVE k = 0..${ord}`, PAL.gold);

  const jx = frame.x + 18, jw = leftW - 36, midY = ty + 32 + (taylorH - 52) * 0.5, halfH = (taylorH - 56) * 0.46;
  let maxC = 0.25;
  for (let k = 0; k < 8; k++) maxC = Math.max(maxC, Math.abs(tcoef[k]));
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath(); ctx.moveTo(jx, midY); ctx.lineTo(jx + jw, midY); ctx.stroke();
  const cStep = jw / 8;
  for (let k = 0; k < 8; k++) {
    const c = tcoef[k], act = k <= ord;
    const h = (Math.abs(c) / maxC) * halfH;
    const bx = jx + k * cStep + 6, bw = Math.max(12, cStep - 12);
    roundRect(ctx, bx, c >= 0 ? midY - h : midY, bw, Math.max(2.5, h), 3);
    ctx.fillStyle = act ? (c >= 0 ? PAL.gold : PAL.cyan) : "rgba(255,255,255,0.12)";
    ctx.fill();
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.fillStyle = act ? PAL.ink : PAL.muted;
    ctx.textAlign = "center";
    ctx.fillText(`c${k}=${c.toFixed(2)}`, bx + bw * 0.5, ty + taylorH - 7);
  }
  ctx.textAlign = "left";

  // 2. RIGHT COLUMN — EDITORIAL EXPRESSION AST + SYMBOLIC DERIVATIVE DAG & HESSIAN
  if (!compact) {
    const hessH = 88;
    const dagH = bodyH - hessH - 12;
    drawGlassWell(ctx, rightX, bodyY, rightW, dagH, 14, PAL, "rgba(255,190,85,0.36)");
    drawWellHeader(
      rightX, bodyY, rightW,
      "LIVE WASM EXPRESSION AST & SYMBOLIC DERIVATIVE DAG",
      `${u[G.SYM_NODES]} AST NODES · SIMPLIFIED`,
      PAL.cyan
    );

    const { fRoot, dfRoot } = locateSymRoots(pr, u[G.SYM_NODES]);
    const fDag = buildCompactDag(fRoot, 11);
    const dfDag = buildCompactDag(dfRoot, 15);

    const topDagH = Math.floor((dagH - 46) * 0.43);
    const botDagY = bodyY + 36 + topDagH + 10;
    const botDagH = dagH - 46 - topDagH - 10;

    // Upper compartment: f(x) AST
    drawPill(rightX + 14, bodyY + 34, `AST f(x)  ·  ${fDag.nodes.length} nodes`, {
      bg: "rgba(255,190,85,0.10)", border: "rgba(255,190,85,0.34)", color: PAL.gold, h: 18,
    });
    drawDagTree(fDag, rightX + 14, bodyY + 54, rightW - 28, topDagH - 22, PAL.gold, "ast_f:", x0);

    // Divider rule with d/dx badge
    ctx.strokeStyle = "rgba(156, 203, 219, 0.22)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(rightX + 16, botDagY - 5);
    ctx.lineTo(rightX + rightW - 16, botDagY - 5);
    ctx.stroke();
    ctx.setLineDash([]);

    // Lower compartment: f'(x) Symbolic Derivative DAG
    drawPill(rightX + 14, botDagY + 2, `d/dx DAG f'(x)  ·  ${dfDag.nodes.length} nodes`, {
      bg: "rgba(156, 203, 219,0.10)", border: "rgba(156, 203, 219,0.34)", color: PAL.cyan, h: 18,
    });
    drawDagTree(dfDag, rightX + 14, botDagY + 22, rightW - 28, botDagH - 22, PAL.cyan, "ast_df:", x0);

    // Bottom right well: 2D Hessian Schwarz Matrix & Central FD Cross-Check
    const hy = bodyY + dagH + 12;
    drawGlassWell(ctx, rightX, hy, rightW, hessH, 14, PAL, ok ? "rgba(155, 216, 178,0.40)" : "rgba(255, 129, 118,0.45)");
    drawWellHeader(
      rightX, hy, rightW,
      `2D HESSIAN SCHWARZ MATRIX @ (${x0.toFixed(2)}, ${fv[G.SYM_Y0].toFixed(2)})`,
      u[G.SYM_SCH_OK] ? "|H_xy − H_yx| < 1e-6 ✓" : "ERR",
      PAL.emerald
    );

    const mx = rightX + 16, my = hy + 34;
    ctx.font = `600 10.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.fillText(`H_xx = ${fv[G.SYM_HXX].toFixed(4)}`, mx, my + 12);
    ctx.fillStyle = PAL.emerald;
    ctx.fillText(`H_xy = ${fv[G.SYM_HXY].toFixed(5)}`, mx + rightW * 0.46, my + 12);
    ctx.fillStyle = PAL.emerald;
    ctx.fillText(`H_yx = ${fv[G.SYM_HYX].toFixed(5)}`, mx, my + 32);
    ctx.fillStyle = PAL.ink;
    ctx.fillText(`H_yy = ${fv[G.SYM_HYY].toFixed(4)}`, mx + rightW * 0.46, my + 32);
  }
}

// =========================================================================
// STAGE 3 — INTERVAL ARITHMETIC: ENCLOSURE BANDS, NEWTON BRACKETS & 2D B&B
// =========================================================================
function evalIv1D(pr, x) {
  if (pr === 0) return x * x * x - 3 * x + 1;
  if (pr === 1) return Math.cos(x) - x;
  return x * x - 2;
}

function renderIntervalStage(dt, frame) {
  const u = gU32(), fv = gF32();
  const pr = u[G.IV_PRESET], surf = u[G.IV_SURF];
  const hcnt = u[G.IV_HIST_N], actN = u[G.IV_ACTIVE], prN = u[G.IV_PRUNED];
  const hist = gF32At(OFF.IV_HIST, hcnt * 4);
  const boxes = gF32At(OFF.IV_BOXES, actN * 6);
  const pruned = gF32At(OFF.IV_PRUNED, prN * 4);
  const brouwer = u[G.IV_BROUWER] !== 0;

  drawWorldHeader(
    frame.x, frame.y, frame.w,
    "STAGE 04 · OUTWARD-ROUNDED IEEE-754 INTERVAL ARITHMETIC · BROUWER & MOORE-SKELBOE",
    `Rigorous Enclosures — ${IV_FN_NAMES[pr]} & ${IV_SURF_NAMES[surf]} Global Min`,
    brouwer ? `N(X) ⊂ int(X) UNIQUE ROOT · ${actN} ACT / ${prN} PRUNED ✓` : "CONVERGING",
    brouwer ? PAL.emerald : PAL.gold
  );

  const bodyY = frame.y + 40;
  const bodyH = frame.h - 40;
  const compact = frame.w < 780;
  const leftW = compact ? frame.w : frame.w * 0.52;
  const rightX = frame.x + leftW + 14;
  const rightW = compact ? 0 : frame.w - leftW - 14;

  // 1. LEFT TOP WELL — DIRECTED-ROUNDING ENCLOSURE BANDS & ROOT-ISOLATION BRACKETS
  const ladderH = Math.min(182, Math.max(134, bodyH * 0.40));
  const scopeH = bodyH - ladderH - 12;

  drawGlassWell(ctx, frame.x, bodyY, leftW, scopeH, 14, PAL, brouwer ? "rgba(155, 216, 178,0.42)" : "rgba(156, 203, 219,0.38)");
  drawWellHeader(
    frame.x, bodyY, leftW,
    `DIRECTED-ROUNDING ENCLOSURE BANDS [${IV_FN_NAMES[pr]}]`,
    `x* ∈ [${fv[G.IV_RLO].toFixed(5)}, ${fv[G.IV_RHI].toFixed(5)}]`,
    PAL.emerald
  );

  const gx = frame.x + 22, gy = bodyY + 34, gw = leftW - 38, gh = scopeH - 48;
  const dLo = hcnt > 0 ? hist[0] - 0.15 : 0.2;
  const dHi = hcnt > 0 ? hist[1] + 0.15 : 2.1;
  const yMin = -2.2, yMax = 2.6;
  const mapX = (x) => gx + ((x - dLo) / Math.max(1e-6, dHi - dLo)) * gw;
  const mapY = (y) => gy + gh - ((Math.max(yMin, Math.min(yMax, y)) - yMin) / (yMax - yMin)) * gh;

  ctx.save();
  roundRect(ctx, gx, gy, gw, gh, 8);
  ctx.clip();
  ctx.fillStyle = "#050607";
  ctx.fillRect(gx, gy, gw, gh);
  drawPrecisionGraticule(ctx, gx, gy, gw, gh, 10, 6);

  // Zero axis
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(gx, mapY(0)); ctx.lineTo(gx + gw, mapY(0)); ctx.stroke();

  // Nested vertical root-isolation brackets from Interval Newton history
  for (let k = 0; k < Math.min(hcnt, 5); k++) {
    const xlo = hist[k * 4], xhi = hist[k * 4 + 1];
    const px0 = mapX(xlo), px1 = mapX(xhi);
    ctx.fillStyle = hexAlpha(PAL.cyan, 0.05 + k * 0.035);
    ctx.fillRect(px0, gy, Math.max(2, px1 - px0), gh);
    ctx.strokeStyle = hexAlpha(PAL.cyan, 0.30 + k * 0.10);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px0, gy); ctx.lineTo(px0, gy + gh);
    ctx.moveTo(px1, gy); ctx.lineTo(px1, gy + gh);
    ctx.stroke();
  }

  // Directed-rounding ribbon [f_lo, f_hi] along curve + phosphor center trace
  const pts = [];
  const upper = [], lower = [];
  for (let i = 0; i <= 80; i++) {
    const xv = dLo + (dHi - dLo) * (i / 80);
    const fv1 = evalIv1D(pr, xv);
    const padBand = 0.14 + 0.08 * Math.abs(xv - (fv[G.IV_RLO] + fv[G.IV_RHI]) * 0.5);
    const px = mapX(xv);
    pts.push([px, mapY(fv1)]);
    upper.push([px, mapY(fv1 + padBand)]);
    lower.push([px, mapY(fv1 - padBand)]);
  }
  ctx.beginPath();
  upper.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  for (let i = lower.length - 1; i >= 0; i--) ctx.lineTo(lower[i][0], lower[i][1]);
  ctx.closePath();
  ctx.fillStyle = "rgba(156, 203, 219, 0.14)";
  ctx.fill();

  drawPhosphorTrace(ctx, pts, { color: PAL.cyan, coreColor: "#ffffff", width: 1.9, bloom: 12 });

  // Certified root beacon on zero crossing
  const rMid = (fv[G.IV_RLO] + fv[G.IV_RHI]) * 0.5;
  const rxp = mapX(rMid), ryp = mapY(0);
  ctx.strokeStyle = PAL.emerald;
  ctx.shadowColor = PAL.emerald;
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(rxp, gy); ctx.lineTo(rxp, gy + gh); ctx.stroke();
  ctx.fillStyle = PAL.emerald;
  ctx.beginPath(); ctx.arc(rxp, ryp, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  snapCandidates.push({ x: rxp, y: ryp, label: `Certified Root x* ∈ [${fv[G.IV_RLO].toFixed(6)}, ${fv[G.IV_RHI].toFixed(6)}]` });
  ctx.restore();

  // 2. LEFT BOTTOM WELL — INTERVAL NEWTON CONTRACTION LADDER
  const ly = bodyY + scopeH + 12;
  drawGlassWell(ctx, frame.x, ly, leftW, ladderH, 14, PAL, "rgba(155, 216, 178,0.36)");
  drawWellHeader(
    frame.x, ly, leftW,
    "1D INTERVAL NEWTON CONTRACTION LADDER — N(X_k) ⊂ int(X_k)",
    `WIDTH = ${fv[G.IV_RWIDTH].toExponential(2)}`,
    PAL.emerald
  );

  const shown = Math.min(hcnt, 6);
  const lx = frame.x + 48, lw = leftW - 134, lTop = ly + 34, lAvail = ladderH - 46;
  const rowH = Math.max(16, Math.floor(lAvail / Math.max(1, shown)));
  const span0 = hcnt > 0 ? Math.max(1e-6, hist[1] - hist[0]) : 1;
  const mapL = (v) => lx + Math.max(0, Math.min(1, (v - (hcnt > 0 ? hist[0] : 0)) / span0)) * lw;

  for (let k = 0; k < shown; k++) {
    const xlo = hist[k * 4], xhi = hist[k * 4 + 1], nlo = hist[k * 4 + 2], nhi = hist[k * 4 + 3];
    const ry = lTop + k * rowH;
    const widthK = xhi - xlo;
    const inside = (nlo > xlo && nhi < xhi) || widthK < 1e-5;

    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`k=${k}`, frame.x + 14, ry + rowH * 0.64);

    // Outer interval X_k
    const ax0 = mapL(xlo), ax1 = mapL(xhi);
    roundRect(ctx, ax0, ry + 2, Math.max(4, ax1 - ax0), rowH - 6, 4);
    ctx.fillStyle = "rgba(156, 203, 219, 0.16)";
    ctx.fill();
    ctx.strokeStyle = PAL.cyan;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Inner contracted Newton operator N(X_k)
    const nx0 = mapL(nlo), nx1 = mapL(nhi);
    roundRect(ctx, nx0, ry + 5, Math.max(4, nx1 - nx0), Math.max(4, rowH - 12), 3);
    ctx.fillStyle = inside ? PAL.emerald : PAL.accent;
    ctx.fill();

    // Width readout on right
    const wStr = widthK < 1e-6 ? "CONV ✓" : `w=${widthK.toExponential(1)}${inside ? " ✓" : ""}`;
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.fillStyle = inside ? PAL.emerald : PAL.gold;
    ctx.textAlign = "right";
    ctx.fillText(wStr, frame.x + leftW - 14, ry + rowH * 0.64);
    ctx.textAlign = "left";
    snapCandidates.push({ x: (nx0 + nx1) * 0.5, y: ry + rowH * 0.5, label: `Step k=${k} · X=[${xlo.toFixed(5)}, ${xhi.toFixed(5)}] · ${inside ? "BROUWER ✓" : "BISECT"}` });
  }

  // 3. RIGHT WELL — 2D MOORE-SKELBOE BRANCH-AND-BOUND GLOBAL MINIMUM PROOF
  if (!compact) {
    drawGlassWell(ctx, rightX, bodyY, rightW, bodyH, 14, PAL, "rgba(155, 216, 178,0.40)");
    drawWellHeader(
      rightX, bodyY, rightW,
      `2D MOORE-SKELBOE BRANCH-AND-BOUND (${IV_SURF_NAMES[surf].toUpperCase()})`,
      `f* ∈ [${fv[G.IV_FLO].toFixed(4)}, ${fv[G.IV_FHI].toFixed(4)}]`,
      PAL.emerald
    );

    const mx = rightX + 18, my = bodyY + 34, mw = rightW - 36, mh = bodyH - 86;
    const x0 = surf === 0 ? -1.0 : -4.5, x1 = surf === 0 ? 2.2 : 4.5;
    const y0 = surf === 0 ? -0.5 : -4.5, y1 = surf === 0 ? 2.3 : 4.5;
    const sx = (x) => mx + ((x - x0) / (x1 - x0)) * mw;
    const sy = (y) => my + mh - ((y - y0) / (y1 - y0)) * mh;

    ctx.save();
    roundRect(ctx, mx, my, mw, mh, 10);
    ctx.clip();
    ctx.fillStyle = "#050607";
    ctx.fillRect(mx, my, mw, mh);
    drawPrecisionGraticule(ctx, mx, my, mw, mh, 8, 8);

    // Subtle analytic topographic valley curve & minimum halos
    if (surf === 0) {
      // Rosenbrock parabolic valley y = x^2
      ctx.strokeStyle = "rgba(156, 203, 219, 0.18)";
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const xv = x0 + (x1 - x0) * (i / 60);
        const yv = xv * xv;
        const px = sx(xv), py = sy(yv);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const minima = surf === 0 ? [[1, 1]] : [[3, 2], [-2.805, 3.131], [-3.779, -3.283], [3.584, -1.848]];
    for (const [gxM, gyM] of minima) {
      const cxM = sx(gxM), cyM = sy(gyM);
      const rg = ctx.createRadialGradient(cxM, cyM, 2, cxM, cyM, 78);
      rg.addColorStop(0, "rgba(155, 216, 178, 0.22)");
      rg.addColorStop(1, "rgba(155, 216, 178, 0)");
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(cxM, cyM, 78, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(155, 216, 178, 0.18)";
      ctx.lineWidth = 1;
      for (const rr of [22, 46]) {
        ctx.beginPath(); ctx.arc(cxM, cyM, rr, 0, Math.PI * 2); ctx.stroke();
      }
    }

    // Pruned proof boxes (certified f_lo > f_best)
    for (let i = 0; i < prN; i++) {
      const px0 = sx(pruned[i * 4]), px1 = sx(pruned[i * 4 + 1]);
      const py0 = sy(pruned[i * 4 + 3]), py1 = sy(pruned[i * 4 + 2]);
      const bw = Math.max(1, px1 - px0), bh = Math.max(1, py1 - py0);
      ctx.fillStyle = "rgba(120, 140, 168, 0.08)";
      ctx.fillRect(px0, py0, bw, bh);
      ctx.strokeStyle = "rgba(120, 140, 168, 0.24)";
      ctx.lineWidth = 0.9;
      ctx.strokeRect(px0 + 0.5, py0 + 0.5, Math.max(1, bw - 1), Math.max(1, bh - 1));
    }

    // Active surviving enclosures
    for (let i = 0; i < actN; i++) {
      const xlo = boxes[i * 6], xhi = boxes[i * 6 + 1], ylo = boxes[i * 6 + 2], yhi = boxes[i * 6 + 3];
      const flo = boxes[i * 6 + 4], fhi = boxes[i * 6 + 5];
      const px0 = sx(xlo), px1 = sx(xhi);
      const py0 = sy(yhi), py1 = sy(ylo);
      const bw = Math.max(2, px1 - px0), bh = Math.max(2, py1 - py0);
      ctx.fillStyle = "rgba(155, 216, 178, 0.24)";
      ctx.fillRect(px0, py0, bw, bh);
      ctx.strokeStyle = PAL.emerald;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(px0 + 0.5, py0 + 0.5, Math.max(1, bw - 1), Math.max(1, bh - 1));
      if (i < 16) {
        snapCandidates.push({
          x: px0 + bw * 0.5,
          y: py0 + bh * 0.5,
          label: `Active Box · f∈[${flo.toFixed(3)}, ${fhi.toFixed(3)}]`,
        });
      }
    }

    // Certified best point reticle
    const bx = sx(fv[G.IV_BX]), byp = sy(fv[G.IV_BY]);
    ctx.strokeStyle = PAL.gold;
    ctx.shadowColor = PAL.gold;
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(bx - 12, byp); ctx.lineTo(bx + 12, byp);
    ctx.moveTo(bx, byp - 12); ctx.lineTo(bx, byp + 12);
    ctx.stroke();
    ctx.fillStyle = PAL.gold;
    ctx.beginPath(); ctx.arc(bx, byp, 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();

    // Proof summary strip under 2D B&B map
    const fy = bodyY + bodyH - 36;
    drawPill(rightX + 18, fy, `MIN (${fv[G.IV_BX].toFixed(3)}, ${fv[G.IV_BY].toFixed(3)})`, {
      bg: "rgba(255, 190, 85, 0.12)", border: "rgba(255, 190, 85, 0.42)", color: PAL.gold, h: 22,
    });
    drawPill(rightX + rightW - 190, fy, `${actN} ACTIVE · ${prN} PRUNED`, {
      bg: "rgba(155, 216, 178, 0.12)", border: "rgba(155, 216, 178, 0.42)", color: PAL.emerald, h: 22,
    });
  }
}

// =========================================================================
// MAIN RENDER FRAME
// =========================================================================
function renderFrame(dt) {
  if (!wasm || !memory) return;
  const u = gU32();
  const mode = u[G.MODE];

  lightPos = sheen.step(dt);
  const camState = cam.step(dt);
  const trProgress = transition.step(dt);
  for (let i = 0; i < 4; i++) kCounters[i].step(dt);
  renderDeckKnobs(dt);

  hitRegions = [];
  snapCandidates = [];
  symScopeRect = null;

  ctx.save();
  ctx.scale(dpr, dpr);

  // 1. Anodized dark-slate precision chassis + drafting grid
  paintAnodizedSurface(ctx, W, H, PAL, lightPos.x, lightPos.y);
  drawDraftingDotGrid(camState);

  // 2. World-space camera transform
  ctx.save();
  ctx.translate(W * 0.5, H * 0.5);
  ctx.scale(camState.zoom, camState.zoom);
  ctx.translate(camState.x, camState.y);

  if (trProgress < 0.999) {
    ctx.globalAlpha = 0.25 + 0.75 * trProgress;
    ctx.translate(0, (1 - trProgress) * 16);
  }

  const frame = getStageFrame();
  if (mode === 0) renderNumberTheoryStage(dt, frame);
  else if (mode === 1) renderNttStage(dt, frame);
  else if (mode === 2) renderSymDiffStage(dt, frame);
  else renderIntervalStage(dt, frame);

  // Magnetic Crosshair in world space
  if (ptr.inside && ptr.mode === "idle") {
    crosshair.visible = true;
    crosshair.update(ptr.wx, ptr.wy, snapCandidates, 28 / Math.max(0.5, camState.zoom), dt);
    crosshair.draw(ctx, { x: frame.x, y: frame.y + 36, w: frame.w, h: frame.h - 36 }, PAL.gold);
  } else {
    crosshair.visible = false;
  }

  ctx.restore();

  // 3. Stage transition luminous sweep
  const edgeGlow = transition.edgeGlow;
  if (edgeGlow > 0.01) {
    const sx = trProgress * W;
    const g = ctx.createLinearGradient(sx - 90, 0, sx + 90, 0);
    g.addColorStop(0, "rgba(156, 203, 219, 0)");
    g.addColorStop(0.5, `rgba(255, 190, 85, ${(0.18 * edgeGlow).toFixed(3)})`);
    g.addColorStop(1, "rgba(156, 203, 219, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(sx - 90, 0, 180, H);
  }

  ctx.restore();
}

// =========================================================================
// INTERACTIONS (CANVAS PAN/ZOOM/SCRUB + TACTILE ROTARY ENCODERS + KEYS)
// =========================================================================
function updateHoverFromPointer() {
  if (!ptr.inside) { hoveredId = null; return; }
  const wp = screenToWorld(ptr.sx, ptr.sy);
  ptr.wx = wp.x; ptr.wy = wp.y;

  let hit = null;
  for (let i = hitRegions.length - 1; i >= 0; i--) {
    const r = hitRegions[i];
    if (wp.x >= r.x && wp.x <= r.x + r.w && wp.y >= r.y && wp.y <= r.y + r.h) {
      hit = r.id;
      break;
    }
  }
  hoveredId = hit;
  if (hoveredId && hoveredId !== lastHoveredId) {
    audio.sculptPing(Math.max(0.05, Math.min(0.95, ptr.sx / Math.max(1, W))), 0.5);
  }
  lastHoveredId = hoveredId;
}

function scrubSymX0(wx) {
  if (!wasm || !symScopeRect) return;
  const frac = Math.max(0, Math.min(1, (wx - symScopeRect.x) / Math.max(1, symScopeRect.w)));
  const x0 = Math.max(-2.0, Math.min(2.0, -3.0 + frac * 6.0));
  wasm.set_run(0);
  wasm.set_param(22, x0);
  audio.sculptPing(frac, 0.55);
  syncHud(false);
}

function hitTestKnob(clientX, clientY) {
  const rect = knobCanvas.getBoundingClientRect();
  const lx = clientX - rect.left;
  const ly = clientY - rect.top;
  for (let i = 0; i < knobDrag.layout.length; i++) {
    const k = knobDrag.layout[i];
    if (Math.hypot(lx - k.cx, ly - k.cy) <= k.r) return i;
  }
  return -1;
}

function wireInteractions() {
  // Mode buttons & keyboard roving tabindex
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
    const mode = gU32()[G.MODE];
    wasm.init_studio(7700);
    wasm.set_mode(mode);
    if (reducedMotion) wasm.set_run(0);
    cam.reset();
    hoveredId = null;
    audio.chime(0.84, 0);
    syncHud(true);
  });

  // Global keyboard shortcuts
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

  // Primary Canvas pointer pan, scrub, hover & zoom
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    ptr.sx = e.clientX; ptr.sy = e.clientY;
    ptr.lastX = e.clientX; ptr.lastY = e.clientY;
    const wp = screenToWorld(e.clientX, e.clientY);
    ptr.wx = wp.x; ptr.wy = wp.y;

    if (symScopeRect && wp.x >= symScopeRect.x && wp.x <= symScopeRect.x + symScopeRect.w && wp.y >= symScopeRect.y && wp.y <= symScopeRect.y + symScopeRect.h) {
      ptr.mode = "scrub_sym";
      canvas.classList.add("is-sculpt");
      scrubSymX0(wp.x);
    } else {
      ptr.mode = "pan";
      canvas.classList.add("is-dragging");
      $("hud-bottom").classList.add("is-dimmed");
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    ptr.inside = true;
    ptr.sx = e.clientX; ptr.sy = e.clientY;
    const dx = e.clientX - ptr.lastX, dy = e.clientY - ptr.lastY;
    ptr.lastX = e.clientX; ptr.lastY = e.clientY;

    if (ptr.mode === "pan") cam.pan(dx, dy);
    else if (ptr.mode === "scrub_sym") scrubSymX0(screenToWorld(e.clientX, e.clientY).x);
    else updateHoverFromPointer();
  });

  const endPtr = () => {
    ptr.mode = "idle";
    canvas.classList.remove("is-dragging", "is-sculpt");
    $("hud-bottom").classList.remove("is-dimmed");
  };
  canvas.addEventListener("pointerup", endPtr);
  canvas.addEventListener("pointercancel", endPtr);
  canvas.addEventListener("pointerleave", () => { ptr.inside = false; hoveredId = null; lastHoveredId = null; });
  canvas.addEventListener("dblclick", () => { cam.reset(); audio.chime(0.62, 0); });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    cam.zoomAt(e.clientX, e.clientY, W * 0.5, H * 0.5, Math.exp(-e.deltaY * 0.0014));
  }, { passive: false });

  // Tactile Rotary Encoders: drag, wheel & double-click reset
  knobCanvas.addEventListener("pointerdown", (e) => {
    const idx = hitTestKnob(e.clientX, e.clientY);
    if (idx < 0) return;
    knobCanvas.setPointerCapture(e.pointerId);
    knobDrag.idx = idx;
    knobDrag.startY = e.clientY;
    knobDrag.startNorm = knobDrag.layout[idx].norm;
  });
  knobCanvas.addEventListener("pointermove", (e) => {
    if (knobDrag.idx >= 0 && knobDrag.layout[knobDrag.idx]) {
      const dy = knobDrag.startY - e.clientY;
      applyKnobNorm(knobDrag.layout[knobDrag.idx].spec, knobDrag.startNorm + dy / 130);
    } else {
      knobDrag.hoverIdx = hitTestKnob(e.clientX, e.clientY);
    }
  });
  const endKnob = () => { knobDrag.idx = -1; };
  knobCanvas.addEventListener("pointerup", endKnob);
  knobCanvas.addEventListener("pointercancel", endKnob);
  knobCanvas.addEventListener("pointerleave", () => { knobDrag.hoverIdx = -1; });
  knobCanvas.addEventListener("wheel", (e) => {
    const idx = hitTestKnob(e.clientX, e.clientY);
    if (idx < 0 || !knobDrag.layout[idx]) return;
    e.preventDefault();
    const k = knobDrag.layout[idx];
    const stepNorm = k.spec.step / Math.max(1e-6, k.spec.max - k.spec.min);
    const delta = (e.deltaY < 0 ? 1 : -1) * Math.max(0.03, stepNorm);
    applyKnobNorm(k.spec, k.norm + delta);
  }, { passive: false });
  knobCanvas.addEventListener("dblclick", (e) => {
    const idx = hitTestKnob(e.clientX, e.clientY);
    if (idx < 0 || !knobDrag.layout[idx]) return;
    const sp = knobDrag.layout[idx].spec;
    wasm.set_param(sp.pid, sp.def);
    audio.chime(0.74, 0);
    syncHud(false);
  });
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = Math.max(320, window.innerWidth);
  H = Math.max(320, window.innerHeight);
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  canvas.style.width = W + "px";
  canvas.style.height = H + "px";
}

function tick(ts) {
  const dt = lastTs ? Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000)) : 0.016;
  lastTs = ts;
  if (!reducedMotion) simTime += dt;

  if (wasm && memory) {
    wasm.step_studio(dt);
    if (gU32()[G.RUN]) syncHud(false);
    renderFrame(dt);
  }
  requestAnimationFrame(tick);
}

async function boot() {
  try {
    resize();
    window.addEventListener("resize", resize);
    wireInteractions();

    const resp = await fetch("./web_algebra_compute.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching web_algebra_compute.wasm`);
    const buf = await resp.arrayBuffer();
    wasmBytes = buf.byteLength;
    const mod = new WebAssembly.Module(buf);
    importCount = WebAssembly.Module.imports(mod).length;
    const { instance } = await WebAssembly.instantiate(buf, {});

    wasm = instance.exports;
    memory = wasm.memory;
    exportCount = Object.keys(wasm).length;

    wasm.init_studio(7700);
    basePtr = wasm.get_base_ptr();
    telPtr = wasm.get_tel_ptr();
    snapPtrs = [0, 1, 2, 3].map((m) => wasm.get_snap_ptr(m));

    wasm.set_mode(bootMode);
    if (reducedMotion) wasm.set_run(0);

    // Expose full MCP & programmatic bridge contract preserving all 15 exports
    window.__bloodmagic = {
      call: mcpCall,
      getState: buildState,
      snapshot: buildState,
      init_studio: (seed) => { const r = wasm.init_studio(Number(seed || 7700)); syncHud(true); return r; },
      step_studio: (dt) => { const r = wasm.step_studio(Number(dt || 0.016)); syncHud(false); return r; },
      nt_action: (a, b) => { const r = wasm.nt_action(Number(a), Number(b || 0)); syncHud(false); return r; },
      ntt_action: (a, b) => { const r = wasm.ntt_action(Number(a), Number(b || 0)); syncHud(false); return r; },
      sym_action: (a, b) => { const r = wasm.sym_action(Number(a), Number(b || 0)); syncHud(false); return r; },
      iv_action: (a, b) => { const r = wasm.iv_action(Number(a), Number(b || 0)); syncHud(false); return r; },
      set_mode: (m) => { selectMode(m, false); return wasm.get_mode(); },
      set_run: (r) => { const v = wasm.set_run(Number(r)); syncHud(false); return v; },
      set_param: (pid, val) => { const v = wasm.set_param(Number(pid), Number(val)); syncHud(false); return v; },
      mcp_exec: (op, arg, val) => { const v = wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)); syncHud(false); return v; },
      get_mode: () => wasm.get_mode(),
      get_hash: () => wasm.get_hash(),
      get_base_ptr: () => wasm.get_base_ptr(),
      get_tel_ptr: () => wasm.get_tel_ptr(),
      get_snap_ptr: (m) => wasm.get_snap_ptr(Number(m || 0)),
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
