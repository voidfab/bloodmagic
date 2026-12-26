// SPDX-License-Identifier: MIT
// Studio #74 — Formal Verification 2D/2.5D Precision Workbench
// Pure 2D/2.5D anodized instrument built on ../shared/{tactile_2d, motion_fx, tactile_audio, lumen_hud}.
// Driven live by zero-import freestanding Blood WASM (./web_formal_verify.wasm).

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

const MODES = ["sat_cdcl", "datalog_fixpoint", "smt_simplex", "wasm_validate"];
const SAT_NAMES = ["8-Queens", "4-Queens", "Petersen 3C", "PHP(4,3)"];
const DL_NAMES = ["Reach + !neg", "RBAC + Deny", "Neg Cycle"];
const SMT_NAMES = ["2D LP Polytope", "Farkas UNSAT", "QF_IDL Sched"];
const WVM_NAMES = ["fib(n)", "gcd(a,b)", "mem_sum", "Type Fault", "Fuel Trap"];
const DL_NODES = ["r", "a", "b", "c", "d", "iso"];
const PET_EDGES = [[0,1],[1,2],[2,3],[3,4],[4,0],[0,5],[1,6],[2,7],[3,8],[4,9],[5,7],[7,9],[9,6],[6,8],[8,5]];
const OP_META = {
  0x02: { name: "block", cat: "ctrl", col: "#f6cb73" },
  0x03: { name: "loop", cat: "ctrl", col: "#f6cb73" },
  0x0b: { name: "end", cat: "ctrl", col: "#f6cb73" },
  0x0c: { name: "br", cat: "ctrl", col: "#ff713d" },
  0x0d: { name: "br_if", cat: "ctrl", col: "#ff713d" },
  0x20: { name: "local.get", cat: "var", col: "#9ccbdb" },
  0x21: { name: "local.set", cat: "var", col: "#9ccbdb" },
  0x28: { name: "i32.load", cat: "mem", col: "#c5cbcb" },
  0x41: { name: "i32.const", cat: "const", col: "#9bd8b2" },
  0x42: { name: "i64.const", cat: "const", col: "#ff8176" },
  0x45: { name: "i32.eqz", cat: "cmp", col: "#f6cb73" },
  0x4e: { name: "i32.ge_s", cat: "cmp", col: "#f6cb73" },
  0x6a: { name: "i32.add", cat: "alu", col: "#ff713d" },
  0x6c: { name: "i32.mul", cat: "alu", col: "#ff713d" },
  0x6f: { name: "i32.rem_s", cat: "alu", col: "#ff713d" },
};

// Exact byte offsets matching examples/web_formal_verify/src/main.blood
const OFF = {
  SAT_MODEL: 1024, SAT_BOARD: 1280,
  SAT_CL_OFF: 2048, SAT_CL_LEN: 7168, SAT_LITS: 12288,
  SAT_ASSIGN: 45056, SAT_LEVEL: 45568, SAT_REASON: 46080, SAT_TRAIL: 46592, SAT_TLIM: 47104,
  SAT_ACT: 47616, SAT_LEARN: 48640,
  SAT_RUP_OFF: 49152, SAT_RUP_LEN: 51200, SAT_RUP_LITS: 53248,
  DL_REL_META: 57344, DL_ADJ: 57600, DL_REACH: 57856, DL_NODE: 58112, DL_RBAC: 58176, DL_PROV: 58304, DL_STRATA: 58560,
  SMT_PATH: 65536, SMT_DIFF: 65792, SMT_CYC: 65824, SMT_TAB_N: 66048, SMT_TAB_D: 66560, SMT_BASIS: 67072,
  WVM_BIN: 73728, WVM_TRACE: 74000, WVM_MEM: 74512, WVM_LOCALS: 75280,
  SAT_SNAP: 81920, DL_SNAP: 82944, SMT_SNAP: 83968, WVM_SNAP: 84992,
};

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  SAT_PRESET: 16, SAT_LOCK_ON: 17, SAT_LOCK_COL: 18, SAT_STATUS: 19, SAT_VERIFIED: 20, SAT_VARS: 21,
  SAT_ORIG_CLAUSES: 22, SAT_LEARNED: 23, SAT_DECISIONS: 24, SAT_PROPS: 25, SAT_CONFLICTS: 26, SAT_RUP_STEPS: 27, SAT_SOLVES: 28, SAT_SNAP_LEN: 29,
  DL_PRESET: 40, DL_TOGGLE: 41, DL_STATUS: 42, DL_STRATA_CNT: 43, DL_ITERS: 44, DL_EDB_CNT: 45,
  DL_IDB_CNT: 46, DL_NEG_CNT: 47, DL_REL_CNT: 48, DL_PROV_LEN: 49, DL_FOCUS: 50, DL_EVALS: 51, DL_SNAP_LEN: 52,
  SMT_PRESET: 64, SMT_RHS: 65, SMT_STRICT: 66, SMT_STATUS: 67, SMT_VERIFIED: 68, SMT_PIVOTS: 69, SMT_PATH_LEN: 70,
  SMT_X_NUM: 71, SMT_X_DEN: 72, SMT_Y_NUM: 73, SMT_Y_DEN: 74, SMT_OBJ_NUM: 75, SMT_OBJ_DEN: 76,
  SMT_FK0_NUM: 77, SMT_FK0_DEN: 78, SMT_FK1_NUM: 79, SMT_FK1_DEN: 80, SMT_RHS2: 81, SMT_SOLVES: 82, SMT_SNAP_LEN: 83,
  WVM_PRESET: 88, WVM_ARG0: 89, WVM_ARG1: 90, WVM_FUEL_BUDGET: 91, WVM_FUEL_USED: 92, WVM_FUEL_LEFT: 93,
  WVM_DECODE_OK: 94, WVM_VAL_OK: 95, WVM_EXEC_STATUS: 96, WVM_RESULT: 97, WVM_BYTE_LEN: 98, WVM_FAULT_OFF: 99,
  WVM_IMPORTS: 100, WVM_EXPORTS: 101, WVM_TRACE_LEN: 102, WVM_EXEC_STEPS: 103, WVM_RUNS: 104, WVM_SNAP_LEN: 105,
};

const STAGE_HINTS = [
  "PAN · ZOOM · HOVER DAG · KNOBS: LOCK/PRESET · 1–4",
  "PAN · ZOOM · CLICK NODE · KNOBS: FOCUS/PROG · 1–4",
  "PAN · ZOOM · KNOBS: b1/b2 RAILS · DBL-CLICK RST",
  "CLICK OPCODE · KNOBS: ARG/FUEL · DBL-CLICK RST",
];

// Query params parsed synchronously so mode & reduced-motion are live before WASM resolves
const query = new URLSearchParams(window.location.search);
const parsedMode = Number(query.get("mode"));
let currentMode = Number.isInteger(parsedMode) && parsedMode >= 0 && parsedMode < MODES.length ? parsedMode : 0;
let reducedMotion = query.has("reduced")
  ? query.get("reduced") === "1"
  : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
document.documentElement.dataset.reducedMotion = String(reducedMotion);

// Runtime state
let wasm = null;
let memory = null;
let basePtr = 0, telPtr = 0, satSnapPtr = 0, dlSnapPtr = 0, smtSnapPtr = 0, wvmSnapPtr = 0;
let wasmBytes = 0, importCount = 0, exportCount = 0;
let W = 1280, H = 680, dpr = 1;
let KW = 264, KH = 92;
let lastTs = 0, simTime = 0;
let lastDeckKey = "";
let hoveredId = null, lastHoveredId = null;
let selectedWvmStep = -1;

// Shared tactile libs
const cam = new CanvasCamera2D();
const crosshair = new MagneticCrosshair2D();
const audio = new TactileAudioEngine();
const transition = new StageTransition();
const sheen = bindCursorSheen(document.documentElement);
let lightPos = { x: 0.5, y: 0.32 };

// Kinetic odometer readouts
const kCounters = [
  new KineticCounter($("m0-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m1-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m2-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m3-v"), { preset: SPRING_PRESETS.snappy }),
];

// Springs for rotary encoders & stage accents
const knobSprings = [
  new SpringValue(0.5, SPRING_PRESETS.tactile),
  new SpringValue(0.5, SPRING_PRESETS.tactile),
  new SpringValue(0.5, SPRING_PRESETS.tactile),
];
const smtOptX = new SpringValue(0, SPRING_PRESETS.fluid);
const smtOptY = new SpringValue(0, SPRING_PRESETS.fluid);
const wvmFuelSpring = new SpringValue(0, SPRING_PRESETS.fluid);

let hitRegions = [];
let snapCandidates = [];
let activeKnobs = [];

const ptr = { sx: 0, sy: 0, wx: 0, wy: 0, inside: false, dragging: false, lastX: 0, lastY: 0, moved: false };
const kptr = { activeIdx: -1, hoverIdx: -1, startY: 0, startVal: 0 };

// WASM memory helpers
const gU32 = () => new Uint32Array(memory.buffer, basePtr, 128);
const gI32 = () => new Int32Array(memory.buffer, basePtr, 128);
const gU32At = (off, n) => new Uint32Array(memory.buffer, basePtr + off, n);
const gI32At = (off, n) => new Int32Array(memory.buffer, basePtr + off, n);
const gU8At = (off, n) => new Uint8Array(memory.buffer, basePtr + off, n);
const hex32 = (v) => "0x" + (v >>> 0).toString(16).padStart(8, "0");
const fmtRat = (n, d) => (d === 1 || d === 0 ? String(n) : `${n}/${d}`);
const utf8Ptr = (ptrAddr, len) => len ? new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, ptrAddr, len)) : "";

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

function drawPill(x, y, text, {
  bg = "rgba(255,255,255,0.06)", border = "rgba(255,255,255,0.14)", color = PAL.ink,
  font = `600 9.5px ${FONT_MONO}`, padX = 7, h = 18, alignRight = false,
} = {}) {
  ctx.save();
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const pw = tw + padX * 2;
  const px = alignRight ? x - pw : x;
  roundRect(ctx, px, y, pw, h, h * 0.5);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, px + padX, y + h * 0.52);
  ctx.restore();
  return pw;
}

function drawCurvedArrow(x1, y1, cx, cy, x2, y2, {
  color = PAL.muted, width = 1.6, alpha = 1, dashed = false, glow = 0, pulsePhase = -1,
} = {}) {
  ctx.save();
  ctx.globalAlpha = Math.max(0.06, Math.min(1, alpha));
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  if (glow > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 0;
  }
  if (dashed) ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();

  if (pulsePhase >= 0 && !reducedMotion && alpha > 0.35) {
    const t = ((pulsePhase % 1) + 1) % 1;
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

  const ang = Math.atan2(y2 - cy, x2 - cx);
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - 7.5 * Math.cos(ang - 0.38), y2 - 7.5 * Math.sin(ang - 0.38));
  ctx.lineTo(x2 - 5.5 * Math.cos(ang), y2 - 5.5 * Math.sin(ang));
  ctx.lineTo(x2 - 7.5 * Math.cos(ang + 0.38), y2 - 7.5 * Math.sin(ang + 0.38));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function unpackStackTypes(packed) {
  const sp = (packed >>> 16) & 0xff;
  const out = [];
  for (let i = 0; i < Math.min(sp, 6); i++) {
    const t = (packed >>> (i * 2)) & 3;
    out.push(t === 2 ? "i64" : "i32");
  }
  return { sp, items: out };
}

function parseWasmImports(buf) {
  const b = new Uint8Array(buf);
  let p = 8;
  const leb = () => {
    let v = 0, s = 0;
    while (p < b.length) {
      const x = b[p++];
      v |= (x & 0x7f) << s;
      if (!(x & 0x80)) return v;
      s += 7;
    }
    return v;
  };
  while (p < b.length) {
    const id = b[p++];
    const len = leb();
    const end = p + len;
    if (id === 2) return leb();
    p = end;
  }
  return 0;
}

// Synchronous snapshot & MCP bridge (safe even before WASM finishes loading)
function buildState() {
  if (!wasm || !memory) {
    return {
      studio: "web_formal_verify",
      studio_id: 74,
      ready: false,
      loading: true,
      mode: MODES[currentMode] || "sat_cdcl",
      mode_index: currentMode,
      running: false,
      frame: 0,
      hash: "0x00000000",
    };
  }
  const u = gU32();
  const m = wasm.get_mode();
  return {
    studio: "web_formal_verify",
    studio_id: 74,
    ready: true,
    loading: false,
    mode: MODES[m] || "sat_cdcl",
    mode_index: m,
    running: Boolean(u[G.RUN]),
    frame: u[G.FRAME],
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    pointers: { basePtr, telPtr, satSnapPtr, dlSnapPtr, smtSnapPtr, wvmSnapPtr },
    sat_cdcl: JSON.parse(utf8Ptr(satSnapPtr, u[G.SAT_SNAP_LEN]) || "{}"),
    datalog_fixpoint: JSON.parse(utf8Ptr(dlSnapPtr, u[G.DL_SNAP_LEN]) || "{}"),
    smt_simplex: JSON.parse(utf8Ptr(smtSnapPtr, u[G.SMT_SNAP_LEN]) || "{}"),
    wasm_validate: JSON.parse(utf8Ptr(wvmSnapPtr, u[G.WVM_SNAP_LEN]) || "{}"),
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
      result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_formal_verify", version: "0.2.0" }, capabilities: { tools: {} } },
    };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return {
      jsonrpc: "2.0", id,
      result: {
        tools: [
          { name: "get_state", description: "Return deterministic Formal Verification Workbench snapshot across all 4 engines." },
          { name: "set_mode", description: "Switch active mode (0=sat_cdcl, 1=datalog_fixpoint, 2=smt_simplex, 3=wasm_validate)." },
          { name: "sat_action", description: "SAT action (1=preset 0..3, 2=toggle_lock, 3=set_lock_col 0..7, 4=next_lock, 5=reset)." },
          { name: "datalog_action", description: "Datalog action (1=preset 0..2, 2=toggle_fact, 3=set_focus, 4=next_focus, 5=reset)." },
          { name: "smt_action", description: "SMT action (1=preset 0..2, 2=toggle_strict, 3=set_rhs, 4=reset)." },
          { name: "wvm_action", description: "WASM VM action (1=preset 0..4, 2=set_arg0, 3=set_fuel, 4=eval, 5=reset)." },
          { name: "set_param", description: "Set numeric parameter pid (0..2 SAT, 10..12 Datalog, 20..23 SMT, 30..33 WVM)." },
        ],
      },
    };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_mode") selectMode(Number(a.mode || 0), false);
    else if (p.name === "sat_action") { wasm.sat_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "datalog_action") { wasm.datalog_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "smt_action") { wasm.smt_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "wvm_action") { wasm.wvm_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "set_param") { wasm.set_param(Number(a.pid || 0), Number(a.val || 0)); syncHud(false); }
    else wasm.mcp_exec(6, 0, 0);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

window.__bloodmagic = {
  snapshot: buildState,
  getState: buildState,
  call: mcpCall,
  exports: null,
};

function applyModeTabs(mode) {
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
  const hint = $("hud-hint");
  if (hint) hint.textContent = STAGE_HINTS[mode] || STAGE_HINTS[0];
}

// Immediately reflect ?mode=N in DOM tabs before WASM fetch resolves
applyModeTabs(currentMode);

function selectMode(nextMode, withAudio = true) {
  const clamped = Math.max(0, Math.min(3, Number(nextMode) | 0));
  const prev = currentMode;
  currentMode = clamped;
  if (wasm) wasm.set_mode(clamped);
  applyModeTabs(clamped);
  if (clamped !== prev) {
    hoveredId = null;
    lastHoveredId = null;
    selectedWvmStep = -1;
    cam.reset();
    transition.trigger(reducedMotion);
    if (withAudio) audio.modeSwell(clamped);
  }
  syncHud(true);
}

// =========================================================================
// BOTTOM TACTILE HARDWARE DECK — SWITCHES, ROTARY ENCODERS & ODOMETERS
// =========================================================================
function getKnobSpecs(mode, u) {
  if (mode === 0) {
    const pr = u[G.SAT_PRESET];
    const maxCol = pr === 1 ? 3 : (pr === 2 ? 2 : 7);
    const colVal = Math.min(maxCol, u[G.SAT_LOCK_COL]);
    return [
      {
        label: "LOCK COL", pid: 2, min: 0, max: maxCol, step: 1, def: 1, val: colVal,
        color: PAL.gold, readout: pr === 2 ? `C${colVal}` : `COL ${colVal}`,
        onChange: (v) => { wasm.set_param(1, 1); wasm.set_param(2, v); },
      },
      {
        label: "INSTANCE", pid: 0, min: 0, max: 3, step: 1, def: 0, val: pr,
        color: PAL.accent, readout: SAT_NAMES[pr],
        onChange: (v) => { wasm.set_param(0, v); },
      },
    ];
  }
  if (mode === 1) {
    const pr = u[G.DL_PRESET];
    const foc = u[G.DL_FOCUS] % 6;
    return [
      {
        label: "PROVENANCE", pid: 12, min: 0, max: 5, step: 1, def: 3, val: foc,
        color: PAL.cyan, readout: pr === 0 ? `NODE ${DL_NODES[foc]}` : `FOC ${foc}`,
        onChange: (v) => { wasm.set_param(12, v); },
      },
      {
        label: "PROGRAM", pid: 10, min: 0, max: 2, step: 1, def: 0, val: pr,
        color: PAL.emerald, readout: `P${pr} ${DL_NAMES[pr].slice(0, 6)}`,
        onChange: (v) => { wasm.set_param(10, v); },
      },
    ];
  }
  if (mode === 2) {
    const pr = u[G.SMT_PRESET];
    return [
      {
        label: pr === 2 ? "DEADLINE D" : "RHS b1", pid: 21, min: 4, max: 20, step: 1, def: pr === 2 ? 12 : (pr === 1 ? 8 : 9),
        val: u[G.SMT_RHS], color: PAL.gold, readout: `b1=${u[G.SMT_RHS]}`,
        onChange: (v) => { wasm.set_param(21, v); },
      },
      {
        label: "RHS b2", pid: 23, min: 6, max: 20, step: 1, def: 14,
        val: u[G.SMT_RHS2], color: PAL.cyan, readout: `b2=${u[G.SMT_RHS2]}`,
        onChange: (v) => { wasm.set_param(23, v); },
      },
    ];
  }
  const wp = u[G.WVM_PRESET];
  const a0Min = wp === 2 ? 1 : 0;
  const a0Max = wp === 1 ? 120 : (wp === 2 ? 8 : 20);
  const a0Def = wp === 1 ? 48 : (wp === 2 ? 5 : 10);
  return [
    {
      label: wp === 1 ? "ARG a" : "ARG n", pid: 31, min: a0Min, max: a0Max, step: 1, def: a0Def,
      val: Math.max(a0Min, Math.min(a0Max, u[G.WVM_ARG0])), color: PAL.cyan, readout: `${u[G.WVM_ARG0]}`,
      onChange: (v) => { wasm.set_param(31, v); },
    },
    {
      label: "ARG b", pid: 32, min: 1, max: 120, step: 1, def: 18,
      val: Math.max(1, Math.min(120, u[G.WVM_ARG1])), color: PAL.gold, readout: `${u[G.WVM_ARG1]}`,
      onChange: (v) => { wasm.set_param(32, v); },
    },
    {
      label: "FUEL", pid: 33, min: 10, max: 2000, step: 10, def: 500,
      val: u[G.WVM_FUEL_BUDGET], color: PAL.emerald, readout: `${u[G.WVM_FUEL_BUDGET]}`,
      onChange: (v) => { wasm.set_param(33, v); },
    },
  ];
}

function buildDeckSwitches(mode, u) {
  const key = mode === 0
    ? `0:${u[G.SAT_PRESET]}:${u[G.SAT_LOCK_ON]}:${u[G.SAT_LOCK_COL]}`
    : mode === 1
      ? `1:${u[G.DL_PRESET]}:${u[G.DL_TOGGLE]}:${u[G.DL_FOCUS]}`
      : mode === 2
        ? `2:${u[G.SMT_PRESET]}:${u[G.SMT_STRICT]}`
        : `3:${u[G.WVM_PRESET]}:${u[G.WVM_EXEC_STATUS]}`;
  if (key === lastDeckKey) return;
  lastDeckKey = key;

  const pRow = $("preset-row");
  const aRow = $("action-row");
  if (!pRow || !aRow) return;
  pRow.textContent = "";
  aRow.textContent = "";

  const addTag = (row, txt) => {
    const s = document.createElement("span");
    s.className = "fv-row-tag";
    s.textContent = txt;
    row.appendChild(s);
  };
  const addSw = (row, label, active, onClick, cls = "") => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `fv-sw${active ? " is-active" : ""}${cls ? " " + cls : ""}`;
    b.textContent = label;
    b.setAttribute("aria-pressed", String(Boolean(active)));
    b.addEventListener("click", onClick);
    row.appendChild(b);
  };

  if (mode === 0) {
    addTag(pRow, "CNF");
    SAT_NAMES.forEach((nm, i) => {
      addSw(pRow, nm, u[G.SAT_PRESET] === i, () => {
        wasm.sat_action(1, i);
        audio.chime(0.4 + i * 0.14, (i - 1.5) * 0.2);
        syncHud(false);
      });
    });
    addTag(aRow, "SAT");
    addSw(aRow, u[G.SAT_LOCK_ON] ? "LOCK: ON" : "LOCK: OFF", u[G.SAT_LOCK_ON] !== 0, () => {
      wasm.sat_action(2, 0);
      audio.chime(u[G.SAT_LOCK_ON] ? 0.35 : 0.78, -0.2);
      syncHud(false);
    }, "is-cyan");
    addSw(aRow, "NEXT COL", false, () => {
      wasm.sat_action(4, 0);
      audio.sculptPing(0.65, 0.7);
      syncHud(false);
    }, "is-action");
    addSw(aRow, "RST SAT", false, () => {
      wasm.sat_action(5, 0);
      audio.chime(0.28, -0.15);
      syncHud(false);
    });
  } else if (mode === 1) {
    addTag(pRow, "PROG");
    DL_NAMES.forEach((nm, i) => {
      addSw(pRow, nm, u[G.DL_PRESET] === i, () => {
        wasm.datalog_action(1, i);
        audio.chime(0.42 + i * 0.18, (i - 1) * 0.2);
        syncHud(false);
      });
    });
    addTag(aRow, "DL");
    const dlp = u[G.DL_PRESET];
    const togLbl = dlp === 0
      ? (u[G.DL_TOGGLE] ? "BRIDGE b→c: ON" : "BRIDGE b→c: OFF")
      : dlp === 1
        ? (u[G.DL_TOGGLE] ? "DENY(db): OFF" : "DENY(db): ON")
        : (u[G.DL_TOGGLE] ? "SELF !p" : "INDIRECT p↔!q");
    addSw(aRow, togLbl, u[G.DL_TOGGLE] !== 0, () => {
      wasm.datalog_action(2, 0);
      audio.chime(0.72, 0.15);
      syncHud(false);
    }, "is-cyan");
    addSw(aRow, "CYCLE FOCUS", false, () => {
      wasm.datalog_action(4, 0);
      audio.sculptPing(0.55, 0.65);
      syncHud(false);
    }, "is-action");
    addSw(aRow, "RST DL", false, () => {
      wasm.datalog_action(5, 0);
      audio.chime(0.28, -0.15);
      syncHud(false);
    });
  } else if (mode === 2) {
    addTag(pRow, "THEORY");
    SMT_NAMES.forEach((nm, i) => {
      addSw(pRow, nm, u[G.SMT_PRESET] === i, () => {
        wasm.smt_action(1, i);
        audio.chime(0.42 + i * 0.18, (i - 1) * 0.2);
        syncHud(false);
      });
    });
    addTag(aRow, "SMT");
    addSw(aRow, u[G.SMT_STRICT] ? "STRICT < (δ)" : "NON-STRICT ≤", u[G.SMT_STRICT] !== 0, () => {
      wasm.smt_action(2, 0);
      audio.chime(0.76, 0.2);
      syncHud(false);
    }, "is-cyan");
    addSw(aRow, "STEP b1", false, () => {
      const next = u[G.SMT_RHS] >= 18 ? 6 : u[G.SMT_RHS] + 1;
      wasm.smt_action(3, next);
      audio.sculptPing(0.6, 0.7);
      syncHud(false);
    }, "is-action");
    addSw(aRow, "RST SMT", false, () => {
      wasm.smt_action(4, 0);
      audio.chime(0.28, -0.15);
      syncHud(false);
    });
  } else {
    addTag(pRow, "WASM");
    WVM_NAMES.forEach((nm, i) => {
      addSw(pRow, nm, u[G.WVM_PRESET] === i, () => {
        selectedWvmStep = -1;
        wasm.wvm_action(1, i);
        audio.chime(0.38 + i * 0.12, (i - 2) * 0.15);
        syncHud(false);
      }, i >= 3 ? "is-danger" : "");
    });
    addTag(aRow, "VM");
    addSw(aRow, "DECODE · EXEC", false, () => {
      wasm.wvm_action(4, 0);
      audio.chime(0.88, 0.1);
      syncHud(false);
    }, "is-action");
    addSw(aRow, "FUEL 60", u[G.WVM_FUEL_BUDGET] === 60, () => {
      wasm.wvm_action(3, 60);
      audio.sculptPing(0.4, 0.7);
      syncHud(false);
    }, "is-cyan");
    addSw(aRow, "RST VM", false, () => {
      selectedWvmStep = -1;
      wasm.wvm_action(5, 0);
      audio.chime(0.28, -0.15);
      syncHud(false);
    });
  }
}

function syncHud(instantCounters = false) {
  if (!wasm || !memory) return;
  const u = gU32(), iv = gI32();
  const mode = wasm.get_mode();
  currentMode = mode;
  applyModeTabs(mode);

  const runBtn = $("btn-run");
  if (runBtn) {
    const running = Boolean(u[G.RUN]);
    runBtn.textContent = running ? "Pause" : "Run";
    runBtn.classList.toggle("is-on", running);
  }
  const soundBtn = $("btn-sound");
  if (soundBtn) soundBtn.classList.toggle("is-on", audio.enabled);

  buildDeckSwitches(mode, u);
  activeKnobs = getKnobSpecs(mode, u);
  activeKnobs.forEach((k, idx) => {
    const norm = k.max > k.min ? (k.val - k.min) / (k.max - k.min) : 0;
    knobSprings[idx].retarget(norm, instantCounters || reducedMotion);
  });

  const m0k = $("m0-k"), m1k = $("m1-k"), m2k = $("m2-k"), m3k = $("m3-k");
  const m0v = $("m0-v"), m1v = $("m1-v"), m2v = $("m2-v");
  const hashStr = hex32(wasm.get_hash());

  if (mode === 0) {
    const sat = u[G.SAT_STATUS] === 1;
    m0k.textContent = "VERDICT";
    m1k.textContent = "1-UIP / RUP";
    m2k.textContent = "PROPAGATIONS";
    m3k.textContent = "STATE HASH";
    m0v.className = sat ? "bm-metric-v ok" : "bm-metric-v danger";
    m1v.className = "bm-metric-v accent";
    m2v.className = "bm-metric-v cyan";
    kCounters[0].format = () => sat ? `SAT · ${u[G.SAT_VARS]}V` : `UNSAT □ · ${u[G.SAT_RUP_STEPS]} RUP`;
    kCounters[1].format = (v) => `${Math.round(v)} CONF · ${u[G.SAT_LEARNED]} LRN`;
    kCounters[2].format = (v) => `${Math.round(v)} UNIT · ${u[G.SAT_DECISIONS]} DEC`;
    kCounters[3].format = () => hashStr;
    kCounters[0].set(u[G.SAT_STATUS], instantCounters);
    kCounters[1].set(u[G.SAT_CONFLICTS], instantCounters);
    kCounters[2].set(u[G.SAT_PROPS], instantCounters);
    kCounters[3].set(wasm.get_hash(), true);
  } else if (mode === 1) {
    const ok = u[G.DL_STATUS] === 1;
    m0k.textContent = "FIXPOINT";
    m1k.textContent = "IDB TUPLES";
    m2k.textContent = "STRATA / Δ";
    m3k.textContent = "STATE HASH";
    m0v.className = ok ? "bm-metric-v ok" : "bm-metric-v danger";
    m1v.className = "bm-metric-v accent";
    m2v.className = "bm-metric-v cyan";
    kCounters[0].format = () => ok ? `SEALED · ${u[G.DL_ITERS]} ITERS` : "REJECTED · NEG CYC";
    kCounters[1].format = (v) => `${Math.round(v)} IDB · ${u[G.DL_EDB_CNT]} EDB`;
    kCounters[2].format = (v) => `${Math.round(v)} STRATA · ${u[G.DL_NEG_CNT]} !NEG`;
    kCounters[3].format = () => hashStr;
    kCounters[0].set(u[G.DL_ITERS], instantCounters);
    kCounters[1].set(u[G.DL_IDB_CNT], instantCounters);
    kCounters[2].set(u[G.DL_STRATA_CNT], instantCounters);
    kCounters[3].set(wasm.get_hash(), true);
  } else if (mode === 2) {
    const st = u[G.SMT_STATUS];
    m0k.textContent = st === 1 ? "OPT z*" : "DUAL CERT";
    m1k.textContent = "EXACT (x*,y*)";
    m2k.textContent = "PIVOTS";
    m3k.textContent = "STATE HASH";
    m0v.className = st === 1 ? "bm-metric-v ok" : "bm-metric-v danger";
    m1v.className = "bm-metric-v accent";
    m2v.className = "bm-metric-v cyan";
    kCounters[0].format = () => st === 1
      ? `z* = ${fmtRat(iv[G.SMT_OBJ_NUM], u[G.SMT_OBJ_DEN])}`
      : (st === 2 ? `FARKAS ${fmtRat(iv[G.SMT_OBJ_NUM], u[G.SMT_OBJ_DEN])}` : `CYC ${iv[G.SMT_OBJ_NUM]}`);
    kCounters[1].format = () => `(${fmtRat(iv[G.SMT_X_NUM], u[G.SMT_X_DEN])}, ${fmtRat(iv[G.SMT_Y_NUM], u[G.SMT_Y_DEN])})`;
    kCounters[2].format = (v) => `${Math.round(v)} ${u[G.SMT_PRESET] === 2 ? "RELAX" : "PIVOTS"}`;
    kCounters[3].format = () => hashStr;
    kCounters[0].set(iv[G.SMT_OBJ_NUM], instantCounters);
    kCounters[1].set(iv[G.SMT_X_NUM], instantCounters);
    kCounters[2].set(u[G.SMT_PIVOTS], instantCounters);
    kCounters[3].set(wasm.get_hash(), true);
  } else {
    const es = u[G.WVM_EXEC_STATUS];
    m0k.textContent = "BEACON";
    m1k.textContent = "RETURN i32";
    m2k.textContent = "FUEL USED";
    m3k.textContent = "STATE HASH";
    m0v.className = es === 1 ? "bm-metric-v ok" : "bm-metric-v danger";
    m1v.className = "bm-metric-v accent";
    m2v.className = "bm-metric-v cyan";
    kCounters[0].format = () => es === 1 ? "TYPE SOUND · 0 TRAP" : (es === 2 ? `TYPE ERR @0x${u[G.WVM_FAULT_OFF].toString(16)}` : "OUT OF FUEL");
    kCounters[1].format = (v) => es === 1 ? `i32 = ${Math.round(v)}` : "HALTED";
    kCounters[2].format = (v) => `${Math.round(v)} / ${u[G.WVM_FUEL_BUDGET]}`;
    kCounters[3].format = () => hashStr;
    kCounters[0].set(es, instantCounters);
    kCounters[1].set(iv[G.WVM_RESULT], instantCounters);
    kCounters[2].set(u[G.WVM_FUEL_USED], instantCounters);
    kCounters[3].set(wasm.get_hash(), true);
  }
}

function renderKnobDeck(dt) {
  if (!kctx) return;
  kctx.save();
  kctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  kctx.clearRect(0, 0, KW, KH);

  const count = activeKnobs.length;
  if (!count) {
    kctx.restore();
    return;
  }
  const slotW = KW / count;
  const r = count >= 3 ? 19 : 21;
  const cy = 34;

  for (let i = 0; i < count; i++) {
    const k = activeKnobs[i];
    knobSprings[i].step(dt);
    const cx = slotW * (i + 0.5);
    k._cx = cx;
    k._cy = cy;
    k._r = r + 12;
    drawRotaryKnob(kctx, {
      x: cx,
      y: cy,
      radius: r,
      value: knobSprings[i].x,
      label: k.label,
      readout: k.readout,
      active: kptr.activeIdx === i || kptr.hoverIdx === i,
      color: k.color,
      pal: PAL,
    });
  }
  kctx.restore();
}

// =========================================================================
// STAGE CANVAS ARCHITECTURAL BACKDROP & WORLD LAYOUT
// =========================================================================
function screenToWorld(sx, sy) {
  const z = Math.max(0.35, cam.zoom.x);
  return {
    x: (sx - W * 0.5) / z - cam.x.x,
    y: (sy - H * 0.5) / z - cam.y.x,
  };
}

function drawDraftingBackdrop(camState) {
  const step = 30;
  const z = camState.zoom;
  const visStep = step * z;
  if (visStep < 10) return;

  const ox = ((W * 0.5 + camState.x * z) % visStep + visStep) % visStep;
  const oy = ((H * 0.5 + camState.y * z) % visStep + visStep) % visStep;

  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.055)";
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

function drawStageHeader(x, y, w, eyebrow, title, badgeText, badgeColor = PAL.cyan) {
  ctx.save();
  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = "rgba(255, 190, 85, 0.85)";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(eyebrow, x, y + 10);

  ctx.font = `600 ${w < 560 ? 14 : 17.5}px ${FONT_SANS}`;
  ctx.fillStyle = PAL.ink;
  ctx.fillText(title, x, y + 29);

  if (badgeText && w > 420) {
    drawPill(x + w, y + 10, badgeText, {
      bg: hexAlpha(badgeColor, 0.12),
      border: hexAlpha(badgeColor, 0.44),
      color: badgeColor,
      h: 21,
      alignRight: true,
    });
  }

  const grad = ctx.createLinearGradient(x, y + 38, x + w, y + 38);
  grad.addColorStop(0, hexAlpha(badgeColor, 0.42));
  grad.addColorStop(0.4, "rgba(255,255,255,0.11)");
  grad.addColorStop(1, "rgba(255,255,255,0.02)");
  ctx.strokeStyle = grad;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 38.5);
  ctx.lineTo(x + w, y + 38.5);
  ctx.stroke();
  ctx.restore();
}

function getStageFrame() {
  const padX = Math.max(14, Math.min(36, W * 0.028));
  const padY = Math.max(12, Math.min(22, H * 0.028));
  const fw = Math.min(1380, Math.max(330, W - padX * 2));
  const fh = Math.min(760, Math.max(360, H - padY * 2));
  return { x: -fw * 0.5, y: -fh * 0.5, w: fw, h: fh };
}

// =========================================================================
// MODE 0 — CDCL SAT: SUGIYAMA IMPLICATION DAG, CONFLICT CUT & 1-UIP STRIP
// =========================================================================
function buildSatDag(u) {
  const sat = u[G.SAT_STATUS] === 1;
  const nVars = Math.min(64, u[G.SAT_VARS]);
  const levels = gU32At(OFF.SAT_LEVEL, 66);
  const reasons = gI32At(OFF.SAT_REASON, 66);
  const trail = gI32At(OFF.SAT_TRAIL, 80);
  const clOff = gU32At(OFF.SAT_CL_OFF, 1280);
  const clLen = gU32At(OFF.SAT_CL_LEN, 1280);
  const lits = gI32At(OFF.SAT_LITS, 8192);
  const rupCnt = Math.min(10, u[G.SAT_RUP_STEPS]);
  const rOff = gU32At(OFF.SAT_RUP_OFF, 32);
  const rLen = gU32At(OFF.SAT_RUP_LEN, 32);
  const rLits = gI32At(OFF.SAT_RUP_LITS, 512);
  const rupClauses = readRupClauses(rupCnt, rOff, rLen, rLits);

  const nodes = [];
  const edges = [];
  const levelCounts = new Array(8).fill(0);
  const nodeByVar = new Map();

  if (sat) {
    const raw = [];
    for (let i = 0; i < nVars; i++) {
      const lit = trail[i];
      if (!lit) break;
      const v = Math.abs(lit);
      if (v < 1 || v > nVars) continue;
      const lv = Math.min(7, levels[v]);
      levelCounts[lv]++;
      raw.push({ lit, v, lv, reason: reasons[v], idx: i });
    }
    // Select 14 representative trail literals spread across chronological propagation waves (4 Sugiyama layers)
    const picked = [];
    const decisions = raw.filter((r) => r.reason < 0);
    const props = raw.filter((r) => r.reason >= 0);
    decisions.slice(0, 3).forEach((d) => picked.push({ ...d, layer: 0 }));
    const propBuckets = 3;
    const stride = Math.max(1, Math.floor(props.length / 10));
    for (let k = 0; k < props.length && picked.length < 13; k += stride) {
      const p = props[k];
      const layer = Math.min(propBuckets, 1 + Math.floor((k / Math.max(1, props.length)) * propBuckets));
      picked.push({ ...p, layer });
    }
    if (picked.length === 0) {
      for (let v = 1; v <= Math.min(10, nVars); v++) {
        picked.push({ lit: v, v, lv: v % 4, reason: v <= 2 ? -1 : v, idx: v, layer: Math.min(3, Math.floor((v - 1) / 3)) });
      }
    }
    const rowsInCol = new Map();
    picked.forEach((p, idx) => {
      const col = p.layer;
      const row = rowsInCol.get(col) || 0;
      rowsInCol.set(col, row + 1);
      const n = {
        id: `sat:${idx}`,
        lit: p.lit,
        v: p.v,
        lv: p.lv,
        col,
        row,
        isDec: p.reason < 0,
        isConflict: false,
        reason: p.reason,
        label: `${p.lit > 0 ? "" : "¬"}x${p.v}`,
        sub: p.reason < 0 ? `DEC@${p.lv}` : `C${p.reason}@L${p.lv}`,
      };
      nodes.push(n);
      nodeByVar.set(p.v, n);
    });

    // Add 1-UIP learned-clause synthesis column when conflicts were learned during solve
    const hasLearned = rupClauses.length > 0;
    const cols = hasLearned ? 5 : 4;
    if (hasLearned) {
      const learnedCount = Math.min(3, rupClauses.length);
      for (let i = 0; i < learnedCount; i++) {
        const c = rupClauses[i];
        const firstLit = c.lits[0] || 1;
        nodes.push({
          id: `sat:uip${i}`,
          lit: firstLit,
          v: Math.abs(firstLit),
          lv: 0,
          col: 4,
          row: i,
          isDec: false,
          isConflict: true,
          reason: -3,
          label: `UIP·C${c.idx}`,
          sub: `${c.lits.length}-LIT LRN`,
        });
      }
    }

    // Build real unit-propagation implication arcs from SAT_REASON clauses + topological continuity
    for (const n of nodes) {
      if (n.isConflict) {
        const prevCol = nodes.filter((m) => m.col === 3);
        if (prevCol.length) {
          const s1 = prevCol[n.row % prevCol.length];
          const s2 = prevCol[(n.row + 1) % prevCol.length];
          edges.push({ from: s1, to: n, kind: "conflict", clause: n.row });
          if (s2 !== s1) edges.push({ from: s2, to: n, kind: "conflict", clause: n.row });
        }
        continue;
      }
      if (n.col === 0) continue;
      let added = 0;
      if (n.reason >= 0 && n.reason < 1280) {
        const off = clOff[n.reason];
        const len = Math.min(8, clLen[n.reason]);
        for (let k = 0; k < len; k++) {
          const av = Math.abs(lits[off + k]);
          if (av !== n.v && nodeByVar.has(av)) {
            const src = nodeByVar.get(av);
            if (src.col < n.col) {
              edges.push({ from: src, to: n, kind: "prop", clause: n.reason });
              added++;
              if (added >= 2) break;
            }
          }
        }
      }
      if (added === 0) {
        const prev = nodes.filter((m) => !m.isConflict && m.col === n.col - 1);
        if (prev.length) {
          edges.push({ from: prev[n.row % prev.length], to: n, kind: "prop", clause: n.reason });
          if (prev.length > 1 && n.row % 2 === 1) {
            edges.push({ from: prev[(n.row + 1) % prev.length], to: n, kind: "prop", clause: n.reason });
          }
        }
      }
    }
    return { nodes, edges, cols, levelCounts, conflictNode: null, rupClauses };
  }

  // UNSAT: build implication & crimson 1-UIP conflict-cut DAG from real RUP proof clauses leading to □
  const cols = Math.min(5, Math.max(4, rupClauses.length));
  const usedLits = [];
  for (let i = 0; i < Math.min(rupClauses.length, 6); i++) {
    for (const l of rupClauses[i].lits) {
      if (usedLits.length < 11 && !usedLits.includes(l)) usedLits.push(l);
    }
  }
  if (usedLits.length < 6) {
    for (let v = 1; v <= 8; v++) usedLits.push(v % 2 ? v : -v);
  }
  const perCol = Math.ceil(usedLits.length / (cols - 1));
  usedLits.forEach((lit, idx) => {
    const col = Math.min(cols - 2, Math.floor(idx / perCol));
    const row = idx % perCol;
    levelCounts[col]++;
    nodes.push({
      id: `sat:${idx}`,
      lit,
      v: Math.abs(lit),
      lv: col,
      col,
      row,
      isDec: col === 0,
      isConflict: col === cols - 2,
      reason: idx,
      label: `${lit > 0 ? "" : "¬"}x${Math.abs(lit)}`,
      sub: col === 0 ? `ASM@0` : `RUP#${idx}`,
    });
  });
  const botNode = {
    id: "sat:bot",
    lit: 0,
    v: 0,
    lv: cols - 1,
    col: cols - 1,
    row: 0,
    isDec: false,
    isConflict: true,
    reason: -2,
    label: "κ · □",
    sub: "UNSAT CUT",
  };
  nodes.push(botNode);
  levelCounts[cols - 1] = 1;

  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const nextColNodes = nodes.filter((b) => b.col === a.col + 1);
    if (nextColNodes.length) {
      const target = nextColNodes[i % nextColNodes.length];
      edges.push({ from: a, to: target, kind: target === botNode ? "conflict" : "prop", clause: i });
      if (a.col === cols - 2 && target !== botNode) {
        edges.push({ from: a, to: botNode, kind: "conflict", clause: i });
      }
    }
  }
  nodes.filter((n) => n.col === cols - 2).forEach((n) => {
    if (!edges.some((e) => e.from === n && e.to === botNode)) {
      edges.push({ from: n, to: botNode, kind: "conflict", clause: n.reason });
    }
  });
  return { nodes, edges, cols, levelCounts, conflictNode: botNode, rupClauses };
}

function readRupClauses(rupCnt, rOff, rLen, rLits) {
  const out = [];
  for (let i = 0; i < rupCnt; i++) {
    const off = rOff[i];
    const len = Math.min(6, rLen[i]);
    const arr = [];
    for (let k = 0; k < len; k++) arr.push(rLits[off + k]);
    out.push({ idx: i, empty: rLen[i] === 0, lits: arr });
  }
  return out;
}

function renderSatStage(frame) {
  const u = gU32();
  const pr = u[G.SAT_PRESET];
  const sat = u[G.SAT_STATUS] === 1;
  const ver = u[G.SAT_VERIFIED] !== 0;

  drawStageHeader(
    frame.x, frame.y, frame.w,
    "STAGE 01 · CDCL SAT SOLVER · 1-UIP IMPLICATION GRAPH & RUP PROOF",
    `CDCL Implication Workbench — ${SAT_NAMES[pr]} (${u[G.SAT_VARS]} Vars · ${u[G.SAT_ORIG_CLAUSES]} CNF Clauses)`,
    sat ? (ver ? "SAT · MODEL VERIFIED" : "SAT") : `UNSAT □ · RUP CERTIFIED (${u[G.SAT_RUP_STEPS]})`,
    sat ? PAL.emerald : PAL.fault
  );

  const compact = frame.w < 760;
  const topY = frame.y + 48;
  const stripH = 66;
  const mainH = Math.max(210, frame.h - 48 - stripH - 12);
  const dagW = compact ? frame.w : Math.floor(frame.w * 0.68);
  const gap = compact ? 0 : 16;
  const sideW = compact ? 0 : frame.w - dagW - gap;

  // 1. Primary Sugiyama Implication DAG Well
  drawGlassWell(ctx, frame.x, topY, dagW, mainH, 14, PAL, sat ? "rgba(156, 203, 219,0.34)" : "rgba(255, 129, 118,0.44)");
  drawPrecisionGraticule(ctx, frame.x + 10, topY + 10, dagW - 20, mainH - 20, 8, 5);

  const dag = buildSatDag(u);
  const padL = 22, padR = 22, padT = 36, padB = 46;
  const innerW = Math.max(120, dagW - padL - padR);
  const innerH = Math.max(100, mainH - padT - padB);
  const colCounts = new Array(dag.cols).fill(0);
  dag.nodes.forEach((n) => { colCounts[n.col] = Math.max(colCounts[n.col], n.row + 1); });

  const nodeW = Math.min(84, Math.max(58, (innerW / Math.max(4, dag.cols)) * 0.62));
  const nodeH = 36;

  dag.nodes.forEach((n) => {
    const colFrac = (n.col + 0.5) / dag.cols;
    const rowsHere = Math.max(1, colCounts[n.col]);
    const rowFrac = (n.row + 0.5) / rowsHere;
    n.x = frame.x + padL + colFrac * innerW;
    n.y = topY + padT + rowFrac * innerH;
  });

  // Crimson Conflict-Cut Frontier vertical dashed divider
  const cutX = frame.x + padL + ((dag.cols - 1) / dag.cols) * innerW;
  ctx.save();
  ctx.strokeStyle = "rgba(255, 129, 118, 0.58)";
  ctx.lineWidth = sat ? 1.5 : 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(cutX, topY + 20);
  ctx.lineTo(cutX, topY + mainH - 42);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `600 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.fault;
  ctx.textAlign = "center";
  ctx.fillText(sat ? "1-UIP CONFLICT CUT" : "CONFLICT CUT → □", cutX, topY + 15);
  ctx.restore();

  // Implication & conflict arcs
  const hovSat = hoveredId && hoveredId.startsWith("sat:") ? hoveredId : null;
  dag.edges.forEach((e, idx) => {
    const isConfl = e.kind === "conflict";
    const focused = !hovSat || e.from.id === hovSat || e.to.id === hovSat;
    const col = isConfl ? PAL.fault : PAL.cyan;
    const x1 = e.from.x + nodeW * 0.48;
    const y1 = e.from.y;
    const x2 = e.to.x - nodeW * 0.48;
    const y2 = e.to.y;
    const cx = (x1 + x2) * 0.5;
    const cy = (y1 + y2) * 0.5 + ((idx % 2 ? 1 : -1) * 14);
    drawCurvedArrow(x1, y1, cx, cy, x2, y2, {
      color: col,
      width: isConfl ? 2.2 : 1.7,
      alpha: focused ? 0.92 : 0.16,
      dashed: isConfl,
      glow: focused ? (isConfl ? 12 : 9) : 0,
      pulsePhase: simTime * (isConfl ? 0.55 : 0.35) + idx * 0.19,
    });
  });

  // Literal nodes in Sugiyama layout
  dag.nodes.forEach((n) => {
    const isHov = hoveredId === n.id;
    const bx = n.x - nodeW * 0.5;
    const by = n.y - nodeH * 0.5 - (isHov ? 2 : 0);
    hitRegions.push({ id: n.id, x: bx, y: by, w: nodeW, h: nodeH });
    snapCandidates.push({ x: n.x, y: n.y, label: `${n.label} (${n.sub})` });

    const border = n.isConflict ? PAL.fault : (n.isDec ? PAL.gold : PAL.cyan);
    const focused = !hovSat || isHov || dag.edges.some((e) => (e.from.id === hovSat && e.to.id === n.id) || (e.to.id === hovSat && e.from.id === n.id));
    ctx.save();
    ctx.globalAlpha = focused ? 1 : 0.28;
    // 2.5D card shadow
    roundRect(ctx, bx + 2, by + 4, nodeW, nodeH, 8);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fill();
    // Card body
    roundRect(ctx, bx, by, nodeW, nodeH, 8);
    const ng = ctx.createLinearGradient(bx, by, bx, by + nodeH);
    ng.addColorStop(0, n.isConflict ? "rgba(72, 18, 28, 0.92)" : "rgba(22, 29, 42, 0.94)");
    ng.addColorStop(1, "rgba(11, 14, 21, 0.96)");
    ctx.fillStyle = ng;
    ctx.fill();
    ctx.strokeStyle = isHov ? "#ffffff" : hexAlpha(border, 0.72);
    ctx.lineWidth = isHov ? 1.8 : 1.2;
    if (isHov || n.isConflict) {
      ctx.shadowColor = border;
      ctx.shadowBlur = 0;
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = n.isConflict ? "#ffc2cc" : PAL.ink;
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(n.label, n.x, by + 12);

    ctx.fillStyle = hexAlpha(border, 0.88);
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillText(n.sub, n.x, by + 25);
    ctx.restore();
  });

  // Decision-Level Bar Strip inside bottom of DAG well
  const barY = topY + mainH - 34;
  const maxLvCnt = Math.max(1, ...dag.levelCounts);
  ctx.save();
  ctx.font = `600 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.fillText("DECISION LEVELS", frame.x + 14, barY + 14);
  const bStartX = frame.x + 124;
  const bSpan = Math.max(80, dagW - 140);
  const segW = bSpan / 8;
  for (let lv = 0; lv < 8; lv++) {
    const cnt = dag.levelCounts[lv];
    const sx = bStartX + lv * segW;
    const hFill = cnt > 0 ? Math.max(4, (cnt / maxLvCnt) * 18) : 2;
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fillRect(sx + 2, barY + 2, segW - 6, 18);
    ctx.fillStyle = cnt > 0 ? (lv === 0 ? PAL.emerald : (sat ? PAL.cyan : PAL.fault)) : "rgba(255,255,255,0.12)";
    ctx.fillRect(sx + 2, barY + 20 - hFill, segW - 6, hFill);
    ctx.fillStyle = PAL.muted;
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText(`L${lv}:${cnt}`, sx + (segW - 2) * 0.5, barY + 28);
  }
  ctx.restore();

  // 2. Right Side Panel: Decoded Model Visual (Board / Petersen / PHP) + VSIDS Telemetry
  if (!compact && sideW > 180) {
    const rx = frame.x + dagW + gap;
    drawGlassWell(ctx, rx, topY, sideW, mainH, 14, PAL, sat ? "rgba(155, 216, 178,0.28)" : "rgba(255, 129, 118,0.34)");
    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(sat ? "MODEL WITNESS" : "CONTRADICTION WITNESS", rx + 14, topY + 22);
    const board = gU32At(OFF.SAT_BOARD, 16);
    const vx = rx + 16, vy = topY + 34, vw = sideW - 32, vh = Math.max(120, mainH - 122);

    if (pr === 0 || pr === 1) {
      const n = pr === 0 ? 8 : 4;
      const side = Math.min(vw, vh);
      const bx = vx + (vw - side) * 0.5;
      const by = vy + (vh - side) * 0.5;
      const cell = side / n;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.015)";
          ctx.fillRect(bx + c * cell, by + r * cell, cell, cell);
        }
      }
      if (u[G.SAT_LOCK_ON]) {
        const lc = u[G.SAT_LOCK_COL] % n;
        ctx.fillStyle = "rgba(255, 190, 85, 0.20)";
        ctx.fillRect(bx + lc * cell, by, cell, cell);
        ctx.strokeStyle = PAL.gold;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(bx + lc * cell + 1, by + 1, cell - 2, cell - 2);
      }
      if (sat) {
        for (let r = 0; r < n; r++) {
          const c = board[r];
          const cx = bx + (c + 0.5) * cell;
          const cy = by + (r + 0.5) * cell;
          const col = (r === 0 && u[G.SAT_LOCK_ON]) ? PAL.gold : PAL.cyan;
          ctx.shadowColor = col;
          ctx.shadowBlur = 0;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(cx, cy, cell * 0.31, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.fillStyle = "#050607";
          ctx.font = `700 ${Math.max(9, Math.round(cell * 0.34))}px ${FONT_MONO}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("Q", cx, cy + 0.5);
        }
      } else {
        ctx.fillStyle = "rgba(42, 12, 18, 0.86)";
        roundRect(ctx, bx + 8, by + side * 0.34, side - 16, side * 0.32, 8);
        ctx.fill();
        ctx.strokeStyle = PAL.fault;
        ctx.stroke();
        ctx.fillStyle = PAL.fault;
        ctx.font = `700 11px ${FONT_MONO}`;
        ctx.textAlign = "center";
        ctx.fillText(`UNSAT @ Q(0,${u[G.SAT_LOCK_COL] % n})`, bx + side * 0.5, by + side * 0.47);
        ctx.fillStyle = PAL.emerald;
        ctx.font = `600 9px ${FONT_MONO}`;
        ctx.fillText(`RUP □ VERIFIED`, bx + side * 0.5, by + side * 0.58);
      }
      ctx.strokeStyle = PAL.hairline;
      ctx.strokeRect(bx + 0.5, by + 0.5, side - 1, side - 1);
    } else if (pr === 2) {
      const cx = vx + vw * 0.5, cy = vy + vh * 0.5;
      const rOut = Math.min(vw, vh) * 0.44, rIn = rOut * 0.48;
      const pts = [];
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        pts.push([cx + rOut * Math.cos(a), cy + rOut * Math.sin(a)]);
      }
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        pts.push([cx + rIn * Math.cos(a), cy + rIn * Math.sin(a)]);
      }
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1.4;
      PET_EDGES.forEach(([a, b]) => {
        ctx.beginPath(); ctx.moveTo(pts[a][0], pts[a][1]); ctx.lineTo(pts[b][0], pts[b][1]); ctx.stroke();
      });
      const cols = [PAL.accent, PAL.emerald, PAL.cyan];
      pts.forEach(([px, py], i) => {
        const c = cols[board[i] % 3];
        ctx.shadowColor = c; ctx.shadowBlur = 0;
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#050607"; ctx.font = `700 9px ${FONT_MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(`v${i}`, px, py + 0.5);
      });
    } else {
      const lx = vx + vw * 0.24, rx2 = vx + vw * 0.76;
      ctx.strokeStyle = "rgba(255, 129, 118, 0.34)";
      ctx.lineWidth = 1.2;
      for (let p = 0; p < 4; p++) {
        const py = vy + 18 + p * ((vh - 36) / 3);
        for (let h = 0; h < 3; h++) {
          const hy = vy + 32 + h * ((vh - 64) / 2);
          ctx.beginPath(); ctx.moveTo(lx + 12, py); ctx.lineTo(rx2 - 14, hy); ctx.stroke();
        }
      }
      for (let p = 0; p < 4; p++) {
        const py = vy + 18 + p * ((vh - 36) / 3);
        ctx.fillStyle = PAL.fault; ctx.beginPath(); ctx.arc(lx, py, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#050607"; ctx.font = `700 9px ${FONT_MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(`P${p}`, lx, py + 0.5);
      }
      for (let h = 0; h < 3; h++) {
        const hy = vy + 32 + h * ((vh - 64) / 2);
        roundRect(ctx, rx2 - 14, hy - 11, 28, 22, 5);
        ctx.fillStyle = PAL.cyan; ctx.fill();
        ctx.fillStyle = "#050607"; ctx.font = `700 9px ${FONT_MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(`H${h}`, rx2, hy + 0.5);
      }
    }

    // Mini solver readout rows at bottom of right panel
    const statY = topY + mainH - 76;
    const stats = [
      ["DECISIONS", String(u[G.SAT_DECISIONS]), PAL.ink],
      ["UNIT PROPS", String(u[G.SAT_PROPS]), PAL.cyan],
      ["1-UIP LEARNED", String(u[G.SAT_LEARNED]), PAL.gold],
      ["RUP STEPS", String(u[G.SAT_RUP_STEPS]), sat ? PAL.emerald : PAL.fault],
    ];
    stats.forEach(([k, v, col], idx) => {
      const sy = statY + idx * 17;
      ctx.font = `600 9px ${FONT_MONO}`;
      ctx.textAlign = "left";
      ctx.fillStyle = PAL.muted;
      ctx.fillText(k, rx + 14, sy);
      ctx.textAlign = "right";
      ctx.fillStyle = col;
      ctx.fillText(v, rx + sideW - 14, sy);
    });
    ctx.restore();
  }

  // 3. Bottom 1-UIP Learned Clause Strip
  const sy = topY + mainH + 12;
  drawGlassWell(ctx, frame.x, sy, frame.w, stripH, 12, PAL, sat ? "rgba(255,190,85,0.28)" : "rgba(255, 129, 118,0.42)");
  ctx.save();
  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = sat ? PAL.gold : PAL.fault;
  ctx.textAlign = "left";
  ctx.fillText(sat ? "1-UIP LEARNED CLAUSES & VERIFIED ASSIGNMENT" : "CERTIFIED 1-UIP / RUP DERIVATION STRIP (→ □)", frame.x + 14, sy + 18);

  let cx = frame.x + 14;
  const maxX = frame.x + frame.w - 14;
  const clauses = dag.rupClauses.slice(0, 7);
  if (clauses.length > 0) {
    for (const c of clauses) {
      const txt = c.empty
        ? "□ EMPTY"
        : `C${c.idx}: (${c.lits.map((l) => (l > 0 ? `x${l}` : `¬x${-l}`)).join(" ∨ ")})`;
      ctx.font = `600 9.5px ${FONT_MONO}`;
      const needW = ctx.measureText(txt).width + 18;
      if (cx + needW > maxX) break;
      drawPill(cx, sy + 30, txt, {
        bg: c.empty ? "rgba(255, 129, 118,0.22)" : "rgba(156, 203, 219,0.10)",
        border: c.empty ? "rgba(255, 129, 118,0.65)" : "rgba(156, 203, 219,0.34)",
        color: c.empty ? "#ff8176" : PAL.ink,
        h: 24,
      });
      cx += needW + 6;
    }
  } else {
    const board = gU32At(OFF.SAT_BOARD, 10);
    const modelTxt = pr <= 1
      ? `SATISFYING WITNESS: Q = [${Array.from(board.slice(0, pr === 0 ? 8 : 4)).join(", ")}] · 0 CONFLICTS NEEDED`
      : `PETERSEN 3-COLOR WITNESS: [${Array.from(board.slice(0, 10)).map((c) => ["R", "G", "B"][c % 3]).join(" ")}]`;
    ctx.fillStyle = PAL.emerald;
    ctx.font = `600 10.5px ${FONT_MONO}`;
    ctx.fillText(modelTxt, cx, sy + 45);
  }
  ctx.restore();
}

// =========================================================================
// MODE 1 — DATALOG FIXPOINT: STRATIFIED GRAPH, Δ-WAVEFRONT & MONOTONIC CURVE
// =========================================================================
function renderDatalogStage(frame) {
  const u = gU32();
  const pr = u[G.DL_PRESET];
  const ok = u[G.DL_STATUS] === 1;

  drawStageHeader(
    frame.x, frame.y, frame.w,
    "STAGE 02 · STRATIFIED DATALOG · SEMI-NAIVE Δ-WAVEFRONT & FIXPOINT SEAL",
    `Relational Derivation Engine — ${DL_NAMES[pr]} (${u[G.DL_STRATA_CNT]} Strata · ${u[G.DL_ITERS]} Iters)`,
    ok ? `FIXPOINT SEALED · ${u[G.DL_IDB_CNT]} IDB` : "FAIL-CLOSED · NEGATIVE CYCLE",
    ok ? PAL.emerald : PAL.fault
  );

  const compact = frame.w < 780;
  const topY = frame.y + 48;
  const stripH = 66;
  const mainH = Math.max(210, frame.h - 48 - stripH - 12);
  const leftW = compact ? frame.w : Math.floor(frame.w * 0.60);
  const gap = compact ? 0 : 16;
  const rightW = compact ? 0 : frame.w - leftW - gap;

  // 1. Stratified Relational Derivation Graph
  drawGlassWell(ctx, frame.x, topY, leftW, mainH, 14, PAL, ok ? "rgba(155, 216, 178,0.34)" : "rgba(255, 129, 118,0.44)");
  drawPrecisionGraticule(ctx, frame.x + 10, topY + 10, leftW - 20, mainH - 20, 6, 4);

  const gx = frame.x + 18, gy = topY + 26, gw = leftW - 36, gh = mainH - 42;

  if (pr === 0) {
    const nst = gU32At(OFF.DL_NODE, 6);
    const adj = gU32At(OFF.DL_ADJ, 64);
    const reachIter = gU32At(OFF.DL_REACH, 64);
    const pos = [
      { x: gx + gw * 0.12, y: gy + gh * 0.50, stratum: 0 },
      { x: gx + gw * 0.34, y: gy + gh * 0.24, stratum: 0 },
      { x: gx + gw * 0.34, y: gy + gh * 0.76, stratum: 0 },
      { x: gx + gw * 0.62, y: gy + gh * 0.30, stratum: 1 },
      { x: gx + gw * 0.86, y: gy + gh * 0.30, stratum: 1 },
      { x: gx + gw * 0.76, y: gy + gh * 0.76, stratum: 2 },
    ];

    // Stratum bands
    ctx.save();
    const bands = [
      { x: gx, w: gw * 0.46, lbl: "S0 · EDB + reach(X)", col: PAL.cyan },
      { x: gx + gw * 0.47, w: gw * 0.53, lbl: "S1/S2 · !unreachable → covered", col: PAL.emerald },
    ];
    bands.forEach((b) => {
      roundRect(ctx, b.x, gy - 8, b.w, gh + 10, 10);
      ctx.fillStyle = hexAlpha(b.col, 0.035);
      ctx.fill();
      ctx.strokeStyle = hexAlpha(b.col, 0.15);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = `600 8.5px ${FONT_MONO}`;
      ctx.fillStyle = hexAlpha(b.col, 0.75);
      ctx.fillText(b.lbl, b.x + 10, gy + 6);
    });
    ctx.restore();

    // Edges with Δ-wavefront iteration glow (offset reciprocal edges cleanly)
    for (let a = 0; a < 6; a++) {
      for (let b = 0; b < 6; b++) {
        if (!adj[a * 8 + b]) continue;
        const deltaIt = reachIter[a * 8 + b];
        const isBridge = a === 2 && b === 3;
        const hasReverse = Boolean(adj[b * 8 + a]);
        const p1 = pos[a], p2 = pos[b];
        const col = isBridge ? PAL.accent : (deltaIt > 0 ? PAL.cyan : "rgba(180,196,216,0.5)");
        const dx = p2.x - p1.x, dy = p2.y - p1.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const nx = -dy / dist, ny = dx / dist;
        const bend = hasReverse ? 24 : (isBridge ? -22 : -10);
        const cx = (p1.x + p2.x) * 0.5 + nx * bend;
        const cy = (p1.y + p2.y) * 0.5 + ny * bend;
        const padR = 21;
        drawCurvedArrow(
          p1.x + (dx / dist) * padR, p1.y + (dy / dist) * padR,
          cx, cy,
          p2.x - (dx / dist) * padR, p2.y - (dy / dist) * padR,
          {
            color: col,
            width: isBridge ? 2.6 : 1.9,
            alpha: 0.92,
            glow: deltaIt > 0 || isBridge ? 12 : 0,
            pulsePhase: simTime * 0.42 + deltaIt * 0.25 + a * 0.13,
          }
        );
        if (deltaIt > 0) {
          drawPill(cx - 14, cy - 8, `Δ${deltaIt}`, {
            bg: "rgba(9,16,24,0.92)", border: "rgba(156, 203, 219,0.58)", color: PAL.cyan,
            h: 16, padX: 5, font: `700 8.5px ${FONT_MONO}`,
          });
        }
      }
    }
    // Dashed dormant bridge preview when b->c is OFF
    if (!adj[2 * 8 + 3]) {
      const p1 = pos[2], p2 = pos[3];
      const cx = (p1.x + p2.x) * 0.5, cy = (p1.y + p2.y) * 0.5 - 24;
      drawCurvedArrow(p1.x + 18, p1.y - 12, cx, cy, p2.x - 18, p2.y + 12, {
        color: "rgba(255, 190, 85, 0.34)", width: 1.3, alpha: 0.7, dashed: true,
      });
      drawPill(cx - 34, cy - 9, "BRIDGE OFF", {
        bg: "rgba(12,14,20,0.85)", border: "rgba(255,190,85,0.28)", color: "rgba(255,190,85,0.72)",
        h: 16, padX: 6, font: `600 8px ${FONT_MONO}`,
      });
    }

    // Nodes
    pos.forEach((p, i) => {
      const st = nst[i];
      const foc = u[G.DL_FOCUS] === i;
      const isHov = hoveredId === `dl:${i}`;
      const col = st === 2 ? PAL.cyan : (st === 1 ? PAL.emerald : PAL.fault);
      hitRegions.push({ id: `dl:${i}`, x: p.x - 24, y: p.y - 24, w: 48, h: 48, onClick: () => { wasm.datalog_action(3, i); audio.chime(0.6 + i * 0.05, 0); syncHud(false); } });
      snapCandidates.push({ x: p.x, y: p.y, label: `${DL_NODES[i]} · ${st === 2 ? "root" : (st === 1 ? "reachable" : "!reachable")}` });

      ctx.save();
      if (foc || isHov) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
        ctx.strokeStyle = PAL.gold;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.shadowColor = col;
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 19, 0, Math.PI * 2);
      ctx.fillStyle = "#0e1012";
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = col;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = PAL.ink;
      ctx.font = `700 11px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(DL_NODES[i], p.x, p.y - 1);

      ctx.fillStyle = col;
      ctx.font = `600 8.5px ${FONT_MONO}`;
      ctx.fillText(st === 2 ? "ROOT" : (st === 1 ? "REACH" : "!REACH"), p.x, p.y + 30);
      ctx.restore();
    });
  } else if (pr === 1) {
    // Stratified RBAC Matrix + Negation Flow
    const rbac = gU32At(OFF.DL_RBAC, 16);
    const users = ["alice (admin)", "bob (editor)", "carol (viewer)"];
    const perms = ["READ", "WRITE", "DB"];
    const lblW = Math.min(130, gw * 0.34);
    const cw = (gw - lblW) / 3;
    const ch = Math.min(64, (gh - 34) / 3);
    ctx.save();
    perms.forEach((pm, j) => {
      ctx.fillStyle = PAL.cyan;
      ctx.font = `700 10px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.fillText(pm, gx + lblW + cw * (j + 0.5), gy + 10);
    });
    users.forEach((us, i) => {
      const ry = gy + 24 + i * (ch + 8);
      ctx.fillStyle = PAL.ink;
      ctx.font = `600 10px ${FONT_MONO}`;
      ctx.textAlign = "left";
      ctx.fillText(us, gx + 4, ry + ch * 0.54);
      perms.forEach((_, j) => {
        const v = rbac[i * 4 + j];
        const cx = gx + lblW + j * cw + 5;
        const col = v === 2 ? PAL.emerald : (v === 3 ? PAL.fault : PAL.muted);
        roundRect(ctx, cx, ry, cw - 10, ch, 9);
        ctx.fillStyle = v === 2 ? "rgba(155, 216, 178,0.14)" : (v === 3 ? "rgba(255, 129, 118,0.18)" : "rgba(255,255,255,0.03)");
        ctx.fill();
        ctx.strokeStyle = hexAlpha(col, v ? 0.62 : 0.16);
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.font = `700 9.5px ${FONT_MONO}`;
        ctx.textAlign = "center";
        ctx.fillText(v === 2 ? "ALLOW · S1" : (v === 3 ? "BLOCKED · S2" : "—"), cx + (cw - 10) * 0.5, ry + ch * 0.54);
      });
    });
    ctx.restore();
  } else {
    // Negative-cycle fail-closed detector
    const selfNeg = u[G.DL_TOGGLE] !== 0;
    const cx = gx + gw * 0.5, cy = gy + gh * 0.48;
    ctx.save();
    if (selfNeg) {
      ctx.strokeStyle = PAL.fault;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 4]);
      ctx.shadowColor = PAL.fault;
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(cx, cy - 42, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 28, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(65,14,22,0.92)";
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ffc4cf";
      ctx.font = `700 11px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.fillText("paradox(X)", cx, cy + 8);
      ctx.fillStyle = PAL.fault;
      ctx.fillText("!paradox  (NEG SELF-EDGE)", cx, cy - 86);
    } else {
      drawCurvedArrow(cx - 72, cy - 12, cx, cy - 44, cx + 72, cy - 12, { color: PAL.fault, width: 2.3, dashed: true, glow: 12, pulsePhase: simTime * 0.55 });
      drawCurvedArrow(cx + 72, cy + 12, cx, cy + 44, cx - 72, cy + 12, { color: PAL.fault, width: 2.3, dashed: true, glow: 12, pulsePhase: simTime * 0.55 + 0.5 });
      [[cx - 94, "p(X)"], [cx + 94, "q(X)"]].forEach(([nx, lbl]) => {
        ctx.beginPath(); ctx.arc(nx, cy, 26, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(65,14,22,0.92)"; ctx.fill();
        ctx.strokeStyle = PAL.fault; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = "#ffc4cf"; ctx.font = `700 11px ${FONT_MONO}`; ctx.textAlign = "center";
        ctx.fillText(lbl, nx, cy + 4);
      });
      ctx.fillStyle = PAL.fault; ctx.font = `600 9.5px ${FONT_MONO}`; ctx.textAlign = "center";
      ctx.fillText("!q(X)", cx, cy - 38);
      ctx.fillText("!p(X)", cx, cy + 46);
    }
    ctx.fillStyle = PAL.fault;
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText("UNSTRATIFIABLE NEGATIVE CYCLE — EVALUATION REFUSED", cx, gy + gh - 6);
    ctx.restore();
  }

  // 2. Right Panel: Monotonic Tuple-Count Step Curve + Convergence Seal + Strata Table
  if (!compact && rightW > 180) {
    const rx = frame.x + leftW + gap;
    const curveH = Math.floor(mainH * 0.50);
    drawGlassWell(ctx, rx, topY, rightW, curveH, 14, PAL, ok ? "rgba(156, 203, 219,0.30)" : "rgba(255, 129, 118,0.34)");

    // Build monotonic tuple step curve from EDB -> Δ-iterations -> Fixpoint plateau
    const edb = u[G.DL_EDB_CNT];
    const idb = u[G.DL_IDB_CNT];
    const iters = Math.max(1, u[G.DL_ITERS]);
    const total = Math.max(1, edb + idb);
    const px = rx + 34, py = topY + 30, pw = rightW - 50, ph = curveH - 54;
    drawPrecisionGraticule(ctx, px, py, pw, ph, 5, 4);

    ctx.save();
    ctx.font = `600 9px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText("MONOTONIC TUPLE-COUNT STEP CURVE", rx + 14, topY + 18);

    const pts = [];
    const steps = Math.max(4, iters + 2);
    for (let s = 0; s <= steps; s++) {
      const frac = s / steps;
      const gain = ok
        ? (s === 0 ? 0 : Math.min(1, Math.pow(Math.min(1, s / Math.max(1, iters)), 0.65)))
        : 0;
      const tuples = edb + idb * gain;
      const sx = px + frac * pw;
      const sy = py + ph - (tuples / (total * 1.12)) * ph;
      if (s > 0) pts.push([sx, pts[pts.length - 1][1]]);
      pts.push([sx, sy]);
    }
    drawPhosphorTrace(ctx, pts, {
      color: ok ? PAL.emerald : PAL.fault,
      coreColor: "#ffffff",
      width: 2.0,
      bloom: 12,
      fillBottomY: py + ph,
    });

    // Fixpoint convergence seal
    const sealX = rx + rightW - 14;
    drawPill(sealX, topY + 8, ok ? "FIXPOINT SEAL ✓" : "NEG CYCLE ✕", {
      bg: ok ? "rgba(155, 216, 178,0.16)" : "rgba(255, 129, 118,0.20)",
      border: ok ? "rgba(155, 216, 178,0.58)" : "rgba(255, 129, 118,0.62)",
      color: ok ? PAL.emerald : PAL.fault,
      h: 18,
      alignRight: true,
    });
    ctx.fillStyle = PAL.muted;
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.fillText(`t=0 (EDB ${edb})`, px, py + ph + 14);
    ctx.textAlign = "right";
    ctx.fillStyle = ok ? PAL.emerald : PAL.fault;
    ctx.fillText(`t=${iters} (${edb + idb} TUPLES)`, px + pw, py + ph + 14);
    ctx.restore();

    // Lower-right: Stratified Relations Table
    const ty = topY + curveH + 10;
    const th = mainH - curveH - 10;
    drawGlassWell(ctx, rx, ty, rightW, th, 14, PAL, null);
    ctx.save();
    ctx.font = `600 9px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText("STRATA REGISTRY", rx + 14, ty + 18);
    const relMeta = gU32At(OFF.DL_REL_META, 32);
    const relNames = pr === 0
      ? ["node", "root", "edge", "reachable", "!unreachable", "covered"]
      : pr === 1
        ? ["user_role", "role_parent", "has_role", "grant_cand", "deny", "allow", "blocked"]
        : (u[G.DL_TOGGLE] ? ["node", "paradox"] : ["node", "p", "q"]);
    const rc = Math.min(relNames.length, u[G.DL_REL_CNT]);
    const rowStep = Math.max(15, (th - 30) / Math.max(1, rc));
    for (let i = 0; i < rc; i++) {
      const s = relMeta[i * 4], edbC = relMeta[i * 4 + 1], idbC = relMeta[i * 4 + 2];
      const ry = ty + 32 + i * rowStep;
      const col = s === 99 ? PAL.fault : (s === 0 ? PAL.cyan : (s === 1 ? PAL.gold : PAL.emerald));
      ctx.fillStyle = col;
      ctx.font = `700 9px ${FONT_MONO}`;
      ctx.textAlign = "left";
      ctx.fillText(s === 99 ? "[ERR]" : `[S${s}]`, rx + 14, ry);
      ctx.fillStyle = PAL.ink;
      ctx.font = `500 9.5px ${FONT_MONO}`;
      ctx.fillText(relNames[i], rx + 54, ry);
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "right";
      ctx.fillText(`E:${edbC}  I:${idbC}`, rx + rightW - 14, ry);
    }
    ctx.restore();
  }

  // 3. Bottom Derivation Provenance Strip
  const sy = topY + mainH + 12;
  drawGlassWell(ctx, frame.x, sy, frame.w, stripH, 12, PAL, ok ? "rgba(155, 216, 178,0.28)" : "rgba(255, 129, 118,0.40)");
  ctx.save();
  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = ok ? PAL.cyan : PAL.fault;
  ctx.fillText("DERIVATION PROVENANCE CHAIN (SEMI-NAIVE EXPLAIN)", frame.x + 14, sy + 18);
  const plen = Math.min(6, u[G.DL_PROV_LEN]);
  const prov = gU32At(OFF.DL_PROV, plen * 4);
  const stepsTxt = [];
  for (let i = 0; i < plen; i++) {
    const rid = prov[i * 4 + 1], a = prov[i * 4 + 2], b2 = prov[i * 4 + 3];
    if (rid === 1) stepsTxt.push("root(r) ⊢ reach(r)");
    else if (rid === 2) stepsTxt.push(`edge(${DL_NODES[a]},${DL_NODES[b2]}) ⊢ reach(${DL_NODES[b2]})`);
    else if (rid === 3) stepsTxt.push(`!reach(${DL_NODES[a]}) ⊢ unreachable(${DL_NODES[a]})`);
    else if (rid === 4) stepsTxt.push(`!unreachable(${DL_NODES[a]}) ⊢ covered(${DL_NODES[a]})`);
    else if (rid === 10) stepsTxt.push("user_role(alice,admin) ⊢ has_role");
    else if (rid === 11) stepsTxt.push("has_role ∧ perm(db) ⊢ grant_cand");
    else if (rid === 12) stepsTxt.push("!deny(alice,db) ⊢ allow");
    else if (rid === 13) stepsTxt.push("deny(alice,db) ⊢ blocked");
    else if (rid === 20) stepsTxt.push("FAIL-CLOSED: p ← !q ← !p");
    else stepsTxt.push("FAIL-CLOSED: paradox ← !paradox");
  }
  ctx.fillStyle = ok ? PAL.ink : "#ff8176";
  ctx.font = `600 10px ${FONT_MONO}`;
  ctx.fillText(stepsTxt.join("   ⇒   "), frame.x + 14, sy + 44);
  ctx.restore();
}

// =========================================================================
// MODE 2 — SMT SIMPLEX: 2D POLYTOPE, HALF-SPACE RAILS, PIVOT PATH & TABLEAU
// =========================================================================
function renderSmtStage(dt, frame) {
  const u = gU32(), iv = gI32();
  const pr = u[G.SMT_PRESET];
  const st = u[G.SMT_STATUS];
  const rhs = u[G.SMT_RHS];
  const rhs2 = u[G.SMT_RHS2];
  const strict = u[G.SMT_STRICT] !== 0;

  drawStageHeader(
    frame.x, frame.y, frame.w,
    "STAGE 03 · EXACT RATIONAL SIMPLEX · HALF-SPACE POLYTOPE & SLACK TABLEAU",
    `SMT Linear Arithmetic — ${SMT_NAMES[pr]} (b1=${rhs}, b2=${rhs2}, ${strict ? "Strict < δ" : "Non-Strict ≤"})`,
    st === 1 ? `OPT z* = ${fmtRat(iv[G.SMT_OBJ_NUM], u[G.SMT_OBJ_DEN])}` : (st === 2 ? "FARKAS UNSAT CERTIFIED" : "NEG-CYCLE UNSAT"),
    st === 1 ? PAL.emerald : PAL.fault
  );

  const compact = frame.w < 780;
  const topY = frame.y + 48;
  const stripH = 62;
  const mainH = Math.max(210, frame.h - 48 - stripH - 12);
  const leftW = compact ? frame.w : Math.floor(frame.w * 0.60);
  const gap = compact ? 0 : 16;
  const rightW = compact ? 0 : frame.w - leftW - gap;

  // 1. 2D Feasibility Polytope / QF_IDL Gantt
  drawGlassWell(ctx, frame.x, topY, leftW, mainH, 14, PAL, st === 1 ? "rgba(156, 203, 219,0.34)" : "rgba(255, 129, 118,0.42)");
  const gx = frame.x + 42, gy = topY + 26, gw = leftW - 60, gh = mainH - 52;
  drawPrecisionGraticule(ctx, gx, gy, gw, gh, 7, 7);

  if (pr < 2) {
    const maxV = 14;
    const mx = (x) => gx + (x / maxV) * gw;
    const my = (y) => gy + gh - (y / maxV) * gh;

    ctx.save();
    // Axis labels
    ctx.fillStyle = PAL.muted;
    ctx.font = `600 9px ${FONT_MONO}`;
    for (let t = 0; t <= maxV; t += 2) {
      ctx.textAlign = "center";
      ctx.fillText(String(t), mx(t), gy + gh + 15);
      ctx.textAlign = "right";
      ctx.fillText(String(t), gx - 8, my(t) + 3);
    }
    ctx.fillStyle = PAL.cyan;
    ctx.textAlign = "right";
    ctx.fillText("x →", gx + gw - 16, gy + gh + 15);
    ctx.textAlign = "right";
    ctx.fillText("y ↑", gx - 8, gy - 6);

    const drawHalfSpaceRail = (a, b, rVal, col, label, dashed = false, labelT = 0.5) => {
      const pts = [];
      if (b !== 0) {
        const y0 = rVal / b; if (y0 >= 0 && y0 <= maxV) pts.push([0, y0]);
        const y1 = (rVal - a * maxV) / b; if (y1 >= 0 && y1 <= maxV) pts.push([maxV, y1]);
      }
      if (a !== 0) {
        const x0 = rVal / a; if (x0 >= 0 && x0 <= maxV) pts.push([x0, 0]);
        const x1 = (rVal - b * maxV) / a; if (x1 >= 0 && x1 <= maxV) pts.push([x1, maxV]);
      }
      if (pts.length < 2) return;
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.0;
      ctx.shadowColor = col;
      ctx.shadowBlur = 0;
      if (dashed) ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(mx(pts[0][0]), my(pts[0][1]));
      ctx.lineTo(mx(pts[1][0]), my(pts[1][1]));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.shadowBlur = 0;
      const lx = mx(pts[0][0]) + (mx(pts[1][0]) - mx(pts[0][0])) * labelT;
      const ly = my(pts[0][1]) + (my(pts[1][1]) - my(pts[0][1])) * labelT - 10;
      drawPill(lx - 26, Math.max(gy + 4, Math.min(gy + gh - 22, ly)), label, {
        bg: "rgba(9,12,18,0.88)", border: hexAlpha(col, 0.55), color: col, h: 17, padX: 6, font: `600 8.5px ${FONT_MONO}`,
      });
      ctx.restore();
    };

    if (pr === 0) {
      const eps = strict ? 0.25 : 0;
      const r1 = rhs - eps;
      const cands = [[0, 0], [Math.min(r1, rhs2 / 2), 0], [0, Math.min(r1, 6)]];
      const inter = (a1, b1, c1, a2, b2, c2) => {
        const d = a1 * b2 - a2 * b1;
        if (d) cands.push([(c1 * b2 - c2 * b1) / d, (a1 * c2 - a2 * c1) / d]);
      };
      inter(1, 1, r1, 2, 1, rhs2);
      inter(1, 1, r1, 1, 3, 18);
      inter(2, 1, rhs2, 1, 3, 18);
      const poly = cands.filter(([x, y]) =>
        x >= -1e-6 && y >= -1e-6 && x + y <= r1 + 1e-6 && 2 * x + y <= rhs2 + 1e-6 && x + 3 * y <= 18 + 1e-6
      );
      if (poly.length >= 3) {
        const cx0 = poly.reduce((s, p) => s + p[0], 0) / poly.length;
        const cy0 = poly.reduce((s, p) => s + p[1], 0) / poly.length;
        poly.sort((a, b) => Math.atan2(a[1] - cy0, a[0] - cx0) - Math.atan2(b[1] - cy0, b[0] - cx0));
        const pGrad = ctx.createLinearGradient(gx, gy + gh, gx + gw, gy);
        pGrad.addColorStop(0, "rgba(156, 203, 219, 0.12)");
        pGrad.addColorStop(1, "rgba(155, 216, 178, 0.24)");
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        poly.forEach(([x, y], i) => (i ? ctx.lineTo(mx(x), my(y)) : ctx.moveTo(mx(x), my(y))));
        ctx.closePath();
        ctx.fill();
      }
      drawHalfSpaceRail(1, 1, r1, PAL.gold, `x+y${strict ? "<" : "≤"}${rhs}`, strict, 0.24);
      drawHalfSpaceRail(2, 1, rhs2, PAL.cyan, `2x+y≤${rhs2}`, false, 0.42);
      drawHalfSpaceRail(1, 3, 18, "rgba(180,198,224,0.75)", "x+3y≤18", false, 0.62);
    } else {
      drawHalfSpaceRail(1, 2, rhs, PAL.cyan, `x+2y≤${rhs}`, strict);
      drawHalfSpaceRail(2, 1, rhs, PAL.gold, `2x+y≤${rhs}`, false);
      drawHalfSpaceRail(1, 1, 12, PAL.fault, "x+y≥12", false);
      if (st === 2) {
        drawPill(gx + gw * 0.5 - 92, gy + 10, "EMPTY POLYTOPE · FARKAS SEPARATED", {
          bg: "rgba(255, 129, 118,0.22)", border: "rgba(255, 129, 118,0.65)", color: "#ff8176", h: 22,
        });
      }
    }

    // Radiant Simplex pivot path
    const plen = Math.min(16, u[G.SMT_PATH_LEN]);
    const pbuf = gI32At(OFF.SMT_PATH, plen * 4);
    if (plen > 0) {
      const pathPts = [];
      for (let i = 0; i < plen; i++) {
        const xv = pbuf[i * 4] / Math.max(1, pbuf[i * 4 + 1]);
        const yv = pbuf[i * 4 + 2] / Math.max(1, pbuf[i * 4 + 3]);
        pathPts.push([mx(xv), my(yv)]);
        snapCandidates.push({
          x: mx(xv), y: my(yv),
          label: `P${i} (${fmtRat(pbuf[i * 4], pbuf[i * 4 + 1])}, ${fmtRat(pbuf[i * 4 + 2], pbuf[i * 4 + 3])})`,
        });
      }
      if (pathPts.length >= 2) {
        drawPhosphorTrace(ctx, pathPts, { color: PAL.accent, coreColor: "#fff2d6", width: 2.3, bloom: 14 });
      }
      const lastPt = pathPts[pathPts.length - 1];
      smtOptX.retarget(lastPt[0], reducedMotion);
      smtOptY.retarget(lastPt[1], reducedMotion);
      smtOptX.step(dt);
      smtOptY.step(dt);

      for (let i = 0; i < plen; i++) {
        const [px, py] = pathPts[i];
        const isOpt = i === plen - 1;
        const col = isOpt ? PAL.emerald : PAL.accent;
        ctx.shadowColor = col;
        ctx.shadowBlur = 0;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(isOpt ? smtOptX.x : px, isOpt ? smtOptY.x : py, isOpt ? 6.5 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        if (isOpt) {
          const xn = pbuf[i * 4], xd = pbuf[i * 4 + 1], yn = pbuf[i * 4 + 2], yd = pbuf[i * 4 + 3];
          drawPill(Math.min(gx + gw - 128, smtOptX.x + 10), Math.max(gy + 8, smtOptY.x - 24), `v*=(${fmtRat(xn, xd)}, ${fmtRat(yn, yd)})`, {
            bg: "rgba(9,16,14,0.92)", border: "rgba(155, 216, 178,0.68)", color: PAL.emerald, h: 20,
          });
        }
      }
    }
    ctx.restore();
  } else {
    // QF_IDL Task Schedule Gantt
    const dval = gI32At(OFF.SMT_DIFF, 4);
    const dEff = strict ? rhs - 1 : rhs;
    const maxT = 18;
    const tx = (t) => gx + 62 + (t / maxT) * (gw - 74);
    ctx.save();
    ctx.strokeStyle = st === 1 ? PAL.gold : PAL.fault;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(tx(dEff), gy + 12); ctx.lineTo(tx(dEff), gy + gh - 12); ctx.stroke();
    ctx.setLineDash([]);
    drawPill(tx(dEff) - 22, gy + 4, `D=${dEff}`, {
      bg: "rgba(10,12,18,0.9)", border: st === 1 ? PAL.gold : PAL.fault, color: st === 1 ? PAL.gold : PAL.fault, h: 18,
    });

    const tasks = [
      { name: "T0 Init", dur: 5, start: st === 1 ? dval[0] : 0 },
      { name: "T1 Parse", dur: 2, start: st === 1 ? dval[1] : 5 },
      { name: "T2 Verify", dur: 4, start: st === 1 ? dval[2] : 7 },
      { name: "T3 Commit", dur: 1, start: st === 1 ? dval[3] : 11 },
    ];
    tasks.forEach((t, i) => {
      const y = gy + 38 + i * Math.floor((gh - 66) / 4);
      ctx.fillStyle = PAL.ink; ctx.font = `600 10px ${FONT_MONO}`; ctx.textAlign = "left";
      ctx.fillText(t.name, gx + 4, y + 15);
      const x0 = tx(t.start);
      const bw = Math.max(18, (t.dur / maxT) * (gw - 74));
      const col = st === 1 ? (i === 3 ? PAL.emerald : PAL.cyan) : PAL.fault;
      roundRect(ctx, x0, y + 2, bw, 22, 6);
      ctx.fillStyle = hexAlpha(col, 0.28); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = PAL.ink; ctx.font = `700 9.5px ${FONT_MONO}`;
      ctx.fillText(`t=${t.start}`, x0 + 6, y + 16);
    });
    ctx.restore();
  }

  // 2. Right Panel: Live Exact Rational Simplex Tableau & Slack Readouts
  if (!compact && rightW > 180) {
    const rx = frame.x + leftW + gap;
    drawGlassWell(ctx, rx, topY, rightW, mainH, 14, PAL, st === 1 ? "rgba(155, 216, 178,0.30)" : "rgba(255, 129, 118,0.36)");
    ctx.save();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.gold;
    ctx.fillText(pr === 0 ? "EXACT RATIONAL SIMPLEX TABLEAU" : "EXACT RATIONAL CERTIFICATES", rx + 14, topY + 20);

    if (pr === 0) {
      const tabN = gI32At(OFF.SMT_TAB_N, 32);
      const tabD = gI32At(OFF.SMT_TAB_D, 32);
      const basis = gU32At(OFF.SMT_BASIS, 3);
      const vNames = ["x", "y", "s1", "s2", "s3", "RHS"];
      const cols = 6;
      const cw = (rightW - 58) / cols;
      const ty = topY + 40;
      ctx.font = `700 9px ${FONT_MONO}`;
      ctx.fillStyle = PAL.cyan;
      ctx.fillText("BAS", rx + 14, ty);
      for (let c = 0; c < cols; c++) {
        ctx.textAlign = "right";
        ctx.fillText(vNames[c], rx + 46 + (c + 1) * cw, ty);
      }
      for (let r = 0; r < 4; r++) {
        const y = ty + 24 + r * 28;
        roundRect(ctx, rx + 10, y - 14, rightW - 20, 22, 6);
        ctx.fillStyle = r === 3 ? "rgba(155, 216, 178,0.10)" : "rgba(255,255,255,0.03)";
        ctx.fill();
        ctx.textAlign = "left";
        ctx.fillStyle = r === 3 ? PAL.emerald : PAL.gold;
        ctx.font = `700 9.5px ${FONT_MONO}`;
        ctx.fillText(r < 3 ? vNames[basis[r]] || `v${basis[r]}` : "z*", rx + 14, y);
        for (let c = 0; c < cols; c++) {
          const n = tabN[r * 8 + c], d = tabD[r * 8 + c];
          ctx.textAlign = "right";
          ctx.fillStyle = c === 5 ? (r === 3 ? PAL.emerald : PAL.ink) : (n === 0 ? "rgba(140,151,171,0.45)" : PAL.ink);
          ctx.font = `600 9.5px ${FONT_MONO}`;
          ctx.fillText(fmtRat(n, d), rx + 46 + (c + 1) * cw, y);
        }
      }
    }

    // Exact Rational Summary Rows
    const baseY = pr === 0 ? topY + 186 : topY + 46;
    if (pr === 0) {
      ctx.strokeStyle = "rgba(255,255,255,0.09)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rx + 14, topY + 168);
      ctx.lineTo(rx + rightW - 14, topY + 168);
      ctx.stroke();
    }
    const rows = [
      ["STATUS", st === 1 ? "SAT_OPTIMAL" : (st === 2 ? "UNSAT_FARKAS" : "NEG_CYCLE"), st === 1 ? PAL.emerald : PAL.fault],
      ["EXACT x*", fmtRat(iv[G.SMT_X_NUM], u[G.SMT_X_DEN]), PAL.cyan],
      ["EXACT y*", fmtRat(iv[G.SMT_Y_NUM], u[G.SMT_Y_DEN]), PAL.cyan],
      [st === 1 ? "OBJECTIVE z*" : "CONTRADICTION", fmtRat(iv[G.SMT_OBJ_NUM], u[G.SMT_OBJ_DEN]), st === 1 ? PAL.emerald : PAL.fault],
      ["FARKAS λ", st === 2 ? `${fmtRat(iv[G.SMT_FK0_NUM], u[G.SMT_FK0_DEN])}, ${fmtRat(iv[G.SMT_FK1_NUM], u[G.SMT_FK1_DEN])}, 1` : "—", PAL.gold],
      ["CHECKER", u[G.SMT_VERIFIED] ? "EXACT PASS ✓" : "FAIL", u[G.SMT_VERIFIED] ? PAL.emerald : PAL.fault],
    ];
    rows.forEach(([k, v, col], idx) => {
      const y = baseY + idx * 24;
      if (y > topY + mainH - 10) return;
      ctx.font = `600 9.5px ${FONT_MONO}`;
      ctx.textAlign = "left";
      ctx.fillStyle = PAL.muted;
      ctx.fillText(k, rx + 14, y);
      ctx.textAlign = "right";
      ctx.fillStyle = col;
      ctx.fillText(v, rx + rightW - 14, y);
    });
    ctx.restore();
  }

  // 3. Bottom Exact Rational Pivot Trace Strip
  const sy = topY + mainH + 12;
  drawGlassWell(ctx, frame.x, sy, frame.w, stripH, 12, PAL, st === 1 ? "rgba(155, 216, 178,0.28)" : "rgba(255, 129, 118,0.40)");
  ctx.save();
  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = PAL.cyan;
  ctx.fillText("EXACT RATIONAL SIMPLEX TRACE · ZERO FLOATING-POINT DRIFT", frame.x + 14, sy + 18);
  ctx.font = `600 10.5px ${FONT_MONO}`;
  if (pr === 0) {
    const plen = Math.min(16, u[G.SMT_PATH_LEN]);
    const pbuf = gI32At(OFF.SMT_PATH, plen * 4);
    const pts = [];
    for (let i = 0; i < plen; i++) pts.push(`(${fmtRat(pbuf[i * 4], pbuf[i * 4 + 1])}, ${fmtRat(pbuf[i * 4 + 2], pbuf[i * 4 + 3])})`);
    ctx.fillStyle = PAL.emerald;
    ctx.fillText(`PIVOT VERTICES:  ${pts.join("  →  ")}   |   MAX 3x + 2y = ${fmtRat(iv[G.SMT_OBJ_NUM], u[G.SMT_OBJ_DEN])}`, frame.x + 14, sy + 42);
  } else if (pr === 1) {
    ctx.fillStyle = st === 2 ? PAL.fault : PAL.emerald;
    ctx.fillText(st === 2
      ? `FARKAS DUAL: (1/3)(x+2y) + (1/3)(2x+y) + (-x-y) = 0 ≤ ${fmtRat(iv[G.SMT_OBJ_NUM], u[G.SMT_OBJ_DEN])}  (CONTRADICTION CERTIFIED)`
      : `FEASIBLE BOUNDARY HIT AT (${fmtRat(iv[G.SMT_X_NUM], u[G.SMT_X_DEN])}, ${fmtRat(iv[G.SMT_Y_NUM], u[G.SMT_Y_DEN])})`, frame.x + 14, sy + 42);
  } else {
    const dval = gI32At(OFF.SMT_DIFF, 4);
    ctx.fillStyle = st === 1 ? PAL.emerald : PAL.fault;
    ctx.fillText(st === 1
      ? `VERIFIED QF_IDL SCHEDULE: t0=${dval[0]}, t1=${dval[1]}, t2=${dval[2]}, t3=${dval[3]} (MAKESPAN ≤ ${strict ? rhs - 1 : rhs})`
      : `BELLMAN-FORD NEGATIVE CYCLE 0→3→2→1→0 · WEIGHT = ${iv[G.SMT_OBJ_NUM]} < 0`, frame.x + 14, sy + 42);
  }
  ctx.restore();
}

// =========================================================================
// MODE 3 — WASM VALIDATOR: OPCODE RIBBON, TYPE-STACK TOWER & ZERO-TRAP BEACON
// =========================================================================
function renderWvmStage(dt, frame) {
  const u = gU32(), iv = gI32();
  const pr = u[G.WVM_PRESET];
  const es = u[G.WVM_EXEC_STATUS];
  const valOk = u[G.WVM_VAL_OK] !== 0;
  const tlen = Math.min(24, u[G.WVM_TRACE_LEN]);
  const tr = gU32At(OFF.WVM_TRACE, tlen * 4);

  const beaconLabel = es === 1 ? "TYPE SOUND · ZERO TRAP" : (es === 2 ? `TYPE MISMATCH @0x${u[G.WVM_FAULT_OFF].toString(16)}` : `TRAP: OUT OF FUEL (${u[G.WVM_FUEL_USED]})`);
  const beaconCol = es === 1 ? PAL.emerald : (es === 2 ? PAL.fault : PAL.gold);

  drawStageHeader(
    frame.x, frame.y, frame.w,
    "STAGE 04 · WASM 1.0 WIRE VALIDATOR · POLYMORPHIC TYPE-STACK & FUEL VM",
    `Bytecode Verifier — ${WVM_NAMES[pr]} (${u[G.WVM_BYTE_LEN]}B Wire · ${u[G.WVM_IMPORTS]} Imports)`,
    beaconLabel,
    beaconCol
  );

  // Determine inspected opcode step (hover > selected > fault or richest visible ALU step)
  const visCount = Math.min(tlen, Math.max(5, Math.floor((frame.w - 28) / 86)));
  let activeStep = Math.max(0, Math.min(tlen, visCount) - 1);
  for (let i = 0; i < Math.min(tlen, visCount); i++) {
    const aft = tr[i * 4 + 3];
    const op = tr[i * 4 + 1];
    if ((aft & 0x80000000) !== 0) { activeStep = i; break; }
    if (op === 0x6a || op === 0x6c || op === 0x6f || op === 0x4e) activeStep = i;
  }
  if (selectedWvmStep >= 0 && selectedWvmStep < tlen) activeStep = selectedWvmStep;
  if (hoveredId && hoveredId.startsWith("wvm:")) activeStep = Math.min(tlen - 1, Number(hoveredId.slice(4)));

  const topY = frame.y + 48;
  const ribbonH = 88;
  const stripH = 62;
  const midY = topY + ribbonH + 12;
  const midH = Math.max(150, frame.h - 48 - ribbonH - stripH - 24);

  // 1. Color-Coded WebAssembly Opcode Ribbon
  drawGlassWell(ctx, frame.x, topY, frame.w, ribbonH, 14, PAL, hexAlpha(beaconCol, 0.36));
  ctx.save();
  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.fillText("WASM 1.0 COLOR-CODED OPCODE RIBBON  (CLICK OR HOVER ANY INSTRUCTION TO INSPECT TYPE STACK)", frame.x + 14, topY + 18);

  const chipW = Math.min(108, (frame.w - 28 - (visCount - 1) * 6) / Math.max(1, visCount));
  for (let i = 0; i < visCount; i++) {
    const off = tr[i * 4];
    const op = tr[i * 4 + 1];
    const aft = tr[i * 4 + 3];
    const isErr = (aft & 0x80000000) !== 0;
    const meta = OP_META[op] || { name: `0x${op.toString(16)}`, col: PAL.muted };
    const col = isErr ? PAL.fault : meta.col;
    const cx = frame.x + 14 + i * (chipW + 6);
    const cy = topY + 28;
    const ch = 48;
    const isSel = i === activeStep;

    hitRegions.push({
      id: `wvm:${i}`, x: cx, y: cy, w: chipW, h: ch,
      onClick: () => { selectedWvmStep = i; audio.sculptPing(i / Math.max(1, visCount), 0.7); },
    });
    snapCandidates.push({ x: cx + chipW * 0.5, y: cy + ch * 0.5, label: `0x${off.toString(16)} ${meta.name}` });

    roundRect(ctx, cx, cy, chipW, ch, 8);
    ctx.fillStyle = isSel ? hexAlpha(col, 0.24) : (isErr ? "rgba(74,16,26,0.85)" : "rgba(17,22,32,0.92)");
    ctx.fill();
    ctx.strokeStyle = isSel ? "#ffffff" : hexAlpha(col, 0.65);
    ctx.lineWidth = isSel ? 1.8 : 1.1;
    if (isSel || isErr) { ctx.shadowColor = col; ctx.shadowBlur = 0; }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Top color bar
    ctx.fillStyle = col;
    ctx.fillRect(cx + 6, cy + 3, chipW - 12, 2.5);

    ctx.fillStyle = PAL.ink;
    ctx.font = `700 ${chipW < 76 ? 8.5 : 9.8}px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText(meta.name, cx + chipW * 0.5, cy + 23);

    ctx.fillStyle = PAL.muted;
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillText(`0x${off.toString(16).padStart(2, "0")} · #${i}`, cx + chipW * 0.5, cy + 38);
  }
  ctx.restore();

  // 2. Middle Split: Live Polymorphic Operand Type-Stack Tower + Beacon & Wire Hex
  const compact = frame.w < 740;
  const towerW = compact ? frame.w : Math.floor(frame.w * 0.46);
  const gap = compact ? 0 : 16;
  const wireW = compact ? 0 : frame.w - towerW - gap;

  drawGlassWell(ctx, frame.x, midY, towerW, midH, 14, PAL, valOk ? "rgba(155, 216, 178,0.34)" : "rgba(255, 129, 118,0.44)");
  ctx.save();
  const stepOff = tlen > 0 ? tr[activeStep * 4] : 0;
  const stepOp = tlen > 0 ? tr[activeStep * 4 + 1] : 0;
  const stepBef = tlen > 0 ? tr[activeStep * 4 + 2] : 0;
  const stepAft = tlen > 0 ? tr[activeStep * 4 + 3] : 0;
  const stepErr = (stepAft & 0x80000000) !== 0;
  const opMeta = OP_META[stepOp] || { name: `0x${stepOp.toString(16)}`, col: PAL.cyan };

  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = PAL.cyan;
  ctx.fillText(`POLYMORPHIC OPERAND TYPE-STACK  ·  STEP #${activeStep} (${opMeta.name} @0x${stepOff.toString(16)})`, frame.x + 14, midY + 19);

  const befStack = unpackStackTypes(stepBef);
  const aftStack = unpackStackTypes(stepAft);
  const drawStackTower = (tx, title, stackObj, accentCol, isFaultTower = false) => {
    const tw = Math.min(148, (towerW - 74) * 0.5);
    const th = midH - 54;
    const ty = midY + 34;
    roundRect(ctx, tx, ty, tw, th, 10);
    ctx.fillStyle = "rgba(6, 8, 12, 0.78)";
    ctx.fill();
    ctx.strokeStyle = isFaultTower ? "rgba(255, 129, 118,0.58)" : "rgba(255,255,255,0.10)";
    ctx.stroke();

    ctx.fillStyle = isFaultTower ? PAL.fault : PAL.muted;
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText(`${title} (SP=${stackObj.sp})`, tx + tw * 0.5, ty + 14);

    if (stackObj.items.length === 0) {
      ctx.fillStyle = "rgba(140,151,171,0.45)";
      ctx.font = `600 10px ${FONT_MONO}`;
      ctx.fillText("[ EMPTY ]", tx + tw * 0.5, ty + th * 0.56);
    } else {
      const slotH = Math.min(28, (th - 30) / Math.max(3, stackObj.items.length));
      stackObj.items.forEach((tp, idx) => {
        const sy = ty + th - 10 - (idx + 1) * (slotH + 4);
        const col = tp === "i64" ? PAL.fault : (isFaultTower ? PAL.fault : accentCol);
        roundRect(ctx, tx + 10, sy, tw - 20, slotH, 6);
        ctx.fillStyle = hexAlpha(col, 0.22);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = PAL.ink;
        ctx.font = `700 10.5px ${FONT_MONO}`;
        ctx.textAlign = "center";
        ctx.fillText(`slot[${idx}] : ${tp}`, tx + tw * 0.5, sy + slotH * 0.56);
      });
    }
    return tw;
  };

  const t1x = frame.x + 18;
  const twUsed = drawStackTower(t1x, "BEFORE", befStack, PAL.cyan, false);
  const t2x = frame.x + towerW - 18 - twUsed;
  drawStackTower(t2x, stepErr ? "TYPE FAULT" : "AFTER", aftStack, PAL.emerald, stepErr);

  // Transition arrow between BEFORE and AFTER towers
  drawCurvedArrow(t1x + twUsed + 8, midY + midH * 0.56, frame.x + towerW * 0.5, midY + midH * 0.48, t2x - 8, midY + midH * 0.56, {
    color: stepErr ? PAL.fault : opMeta.col,
    width: 2.2,
    glow: 12,
    pulsePhase: simTime * 0.5,
  });
  ctx.fillStyle = stepErr ? PAL.fault : PAL.ink;
  ctx.font = `700 9.5px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.fillText(stepErr ? "✕ MISMATCH" : opMeta.name, frame.x + towerW * 0.5, midY + midH * 0.42);
  ctx.restore();

  // Right Middle Panel: TYPE SOUND · ZERO TRAP Beacon + WASM 1.0 Wire Binary Inspector
  if (!compact && wireW > 180) {
    const rx = frame.x + towerW + gap;
    drawGlassWell(ctx, rx, midY, wireW, midH, 14, PAL, hexAlpha(beaconCol, 0.42));
    ctx.save();

    // Status Beacon Header Card
    const bH = 52;
    roundRect(ctx, rx + 12, midY + 12, wireW - 24, bH, 10);
    ctx.fillStyle = hexAlpha(beaconCol, 0.14);
    ctx.fill();
    ctx.strokeStyle = hexAlpha(beaconCol, 0.62);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Pulsing LED indicator
    const pulse = reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(simTime * 3.8);
    ctx.shadowColor = beaconCol;
    ctx.shadowBlur = 0;
    ctx.fillStyle = beaconCol;
    ctx.beginPath();
    ctx.arc(rx + 30, midY + 38, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = beaconCol;
    ctx.font = `700 12.5px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.fillText(beaconLabel, rx + 46, midY + 34);
    ctx.fillStyle = PAL.muted;
    ctx.font = `600 9.5px ${FONT_MONO}`;
    const resDetail = es === 1
      ? (pr === 0 ? `export "run": fib(${u[G.WVM_ARG0]}) = ${iv[G.WVM_RESULT]}`
        : pr === 1 ? `export "run": gcd(${u[G.WVM_ARG0]}, ${u[G.WVM_ARG1]}) = ${iv[G.WVM_RESULT]}`
        : `export "run": mem_sum(${u[G.WVM_ARG0]}) = ${iv[G.WVM_RESULT]}`)
      : (es === 2 ? `Validator halted before execution · i32.add saw [i32, i64]`
        : `Deterministic fuel meter exhausted after ${u[G.WVM_FUEL_USED]} ops`);
    ctx.fillText(resDetail, rx + 46, midY + 51);

    // Compact WASM 1.0 Wire Hex Dump
    const blen = Math.min(96, u[G.WVM_BYTE_LEN]);
    const bin = gU8At(OFF.WVM_BIN, blen);
    const faultOff = u[G.WVM_FAULT_OFF];
    const perRow = Math.max(8, Math.min(16, Math.floor((wireW - 76) / 22)));
    const hx = rx + 58;
    const hy = midY + 84;
    for (let i = 0; i < blen; i++) {
      const r = Math.floor(i / perRow);
      const c = i % perRow;
      const y = hy + r * 18;
      if (y > midY + midH - 12) break;
      if (c === 0) {
        ctx.fillStyle = PAL.muted;
        ctx.font = `600 9px ${FONT_MONO}`;
        ctx.fillText(i.toString(16).padStart(4, "0"), rx + 14, y);
      }
      const x = hx + c * 22;
      const isFault = (es === 2 || es === 3) && i === faultOff;
      const isActiveByte = i === stepOff;
      if (isFault || isActiveByte) {
        roundRect(ctx, x - 3, y - 10, 18, 13, 3);
        ctx.fillStyle = isFault ? "rgba(255, 129, 118,0.35)" : "rgba(156, 203, 219,0.28)";
        ctx.fill();
      }
      ctx.fillStyle = isFault ? PAL.fault : (i < 8 ? PAL.emerald : (i < 24 ? PAL.cyan : PAL.ink));
      ctx.font = `${isFault || isActiveByte ? 700 : 500} 9.5px ${FONT_MONO}`;
      ctx.fillText(bin[i].toString(16).padStart(2, "0"), x, y);
    }

    // Live VM Locals & Signature strip at bottom of Wire Inspector
    const locY = midY + midH - 46;
    if (locY > hy + 72) {
      const locals = gI32At(OFF.WVM_LOCALS, 5);
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.beginPath(); ctx.moveTo(rx + 14, locY - 12); ctx.lineTo(rx + wireW - 14, locY - 12); ctx.stroke();
      ctx.fillStyle = PAL.muted;
      ctx.font = `600 8.5px ${FONT_MONO}`;
      ctx.fillText("VM LOCALS REGISTER FILE", rx + 14, locY + 2);
      const lSpan = (wireW - 28) / 5;
      for (let li = 0; li < 5; li++) {
        const lx = rx + 14 + li * lSpan;
        roundRect(ctx, lx, locY + 10, lSpan - 6, 24, 6);
        ctx.fillStyle = "rgba(156, 203, 219,0.07)";
        ctx.fill();
        ctx.strokeStyle = "rgba(156, 203, 219,0.22)";
        ctx.stroke();
        ctx.fillStyle = PAL.cyan;
        ctx.font = `600 9px ${FONT_MONO}`;
        ctx.textAlign = "center";
        ctx.fillText(`L${li}: ${locals[li]}`, lx + (lSpan - 6) * 0.5, locY + 25);
      }
      ctx.textAlign = "left";
    }
    ctx.restore();
  }

  // 3. Bottom Deterministic Fuel Gauge & Linear Memory Strip
  const sy = midY + midH + 12;
  drawGlassWell(ctx, frame.x, sy, frame.w, stripH, 12, PAL, hexAlpha(beaconCol, 0.28));
  const budget = Math.max(1, u[G.WVM_FUEL_BUDGET]);
  const used = u[G.WVM_FUEL_USED];
  const ratio = Math.min(1, used / budget);
  wvmFuelSpring.retarget(ratio, reducedMotion);
  wvmFuelSpring.step(dt);

  ctx.save();
  const barW = Math.min(frame.w * 0.52, frame.w - 28);
  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.fillText(`DETERMINISTIC FUEL METER  ·  USED ${used} / ${budget} (${(ratio * 100).toFixed(1)}%)  ·  STEPS ${u[G.WVM_EXEC_STEPS]}`, frame.x + 14, sy + 18);

  roundRect(ctx, frame.x + 14, sy + 28, barW, 18, 6);
  ctx.fillStyle = "rgba(6, 8, 12, 0.85)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.stroke();

  const fCol = es === 3 ? PAL.fault : (ratio > 0.75 ? PAL.gold : PAL.emerald);
  const fw = Math.max(4, wvmFuelSpring.x * (barW - 4));
  roundRect(ctx, frame.x + 16, sy + 30, fw, 14, 4);
  ctx.fillStyle = fCol;
  ctx.shadowColor = fCol;
  ctx.shadowBlur = 0;
  ctx.fill();
  ctx.shadowBlur = 0;

  if (frame.w > 640) {
    const mx = frame.x + 28 + barW;
    ctx.fillStyle = PAL.cyan;
    ctx.font = `600 9.5px ${FONT_MONO}`;
    if (pr === 2) {
      const mem = gI32At(OFF.WVM_MEM, 8);
      ctx.fillText(`LINEAR MEM[0..7]: [${Array.from(mem).join(", ")}]`, mx, sy + 26);
      ctx.fillStyle = PAL.emerald;
      ctx.fillText(`SUM(0..${u[G.WVM_ARG0]}) = ${iv[G.WVM_RESULT]}`, mx, sy + 44);
    } else {
      ctx.fillText(`MAGIC \\0asm v1 · DECODE ${u[G.WVM_DECODE_OK] ? "OK" : "ERR"} · VALID ${valOk ? "OK" : "ERR"}`, mx, sy + 26);
      ctx.fillStyle = beaconCol;
      ctx.fillText(`FUEL LEFT: ${u[G.WVM_FUEL_LEFT]} · RUNS: ${u[G.WVM_RUNS]}`, mx, sy + 44);
    }
  }
  ctx.restore();
}

// =========================================================================
// MAIN RENDER LOOP
// =========================================================================
function renderFrame(dt) {
  if (!ctx) return;
  const camState = cam.step(dt);
  const trAlpha = transition.step(dt);
  lightPos = sheen.step(dt);
  kCounters.forEach((kc) => kc.step(dt));
  renderKnobDeck(dt);

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paintAnodizedSurface(ctx, W, H, PAL, lightPos.x, lightPos.y);
  drawDraftingBackdrop(camState);

  if (!wasm || !memory) {
    ctx.fillStyle = PAL.muted;
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText("INITIALIZING ZERO-IMPORT BLOOD WASM FORMAL ENGINE...", W * 0.5, H * 0.5);
    ctx.restore();
    return;
  }

  hitRegions = [];
  snapCandidates = [];

  ctx.save();
  ctx.translate(W * 0.5, H * 0.5);
  ctx.scale(camState.zoom, camState.zoom);
  ctx.translate(camState.x, camState.y);
  ctx.globalAlpha = 0.25 + 0.75 * trAlpha;

  const frame = getStageFrame();
  const mode = wasm.get_mode();
  if (mode === 0) renderSatStage(frame);
  else if (mode === 1) renderDatalogStage(frame);
  else if (mode === 2) renderSmtStage(dt, frame);
  else renderWvmStage(dt, frame);

  // Magnetic precision crosshair over interactive vertices / nodes
  if (ptr.inside && !ptr.dragging) {
    const wp = screenToWorld(ptr.sx, ptr.sy);
    ptr.wx = wp.x;
    ptr.wy = wp.y;
    crosshair.visible = true;
    crosshair.update(wp.x, wp.y, snapCandidates, 28, dt);
    crosshair.draw(ctx, frame, PAL.gold);

    let nextHover = null;
    for (let i = hitRegions.length - 1; i >= 0; i--) {
      const r = hitRegions[i];
      if (wp.x >= r.x && wp.x <= r.x + r.w && wp.y >= r.y && wp.y <= r.y + r.h) {
        nextHover = r.id;
        break;
      }
    }
    hoveredId = nextHover;
    if (hoveredId && hoveredId !== lastHoveredId) {
      audio.sculptPing(0.55, 0.35);
    }
    lastHoveredId = hoveredId;
  } else {
    crosshair.visible = false;
  }

  ctx.restore();

  // Stage transition specular edge flash
  if (transition.edgeGlow > 0.01) {
    ctx.strokeStyle = hexAlpha(PAL.gold, transition.edgeGlow * 0.35);
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
  }
  ctx.restore();
}

function tick(ts) {
  const dt = lastTs ? Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000)) : 0.016;
  lastTs = ts;
  if (!reducedMotion) simTime += dt;

  if (wasm && memory) {
    const u = gU32();
    const prevHash = wasm.get_hash();
    wasm.step_studio(dt);
    if (u[G.RUN] || wasm.get_hash() !== prevHash) syncHud(false);
  }
  renderFrame(dt);
  requestAnimationFrame(tick);
}

// =========================================================================
// INTERACTION WIRING (STAGE CANVAS, ROTARY ENCODERS, TABS & HOTKEYS)
// =========================================================================
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const sr = $("stage-wrap").getBoundingClientRect();
  W = Math.max(320, Math.floor(sr.width));
  H = Math.max(320, Math.floor(sr.height));
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);

  const kr = knobCanvas.getBoundingClientRect();
  KW = Math.max(180, Math.floor(kr.width));
  KH = Math.max(84, Math.floor(kr.height));
  knobCanvas.width = Math.floor(KW * dpr);
  knobCanvas.height = Math.floor(KH * dpr);
}

function wireInteractions() {
  // Mode tabs + WAI-ARIA keyboard roving
  for (let i = 0; i < 4; i++) {
    const btn = $("mode-" + i);
    if (!btn) continue;
    btn.addEventListener("click", () => selectMode(i, true));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = (i + 1) % 4;
        selectMode(next, true);
        $("mode-" + next)?.focus();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prev = (i + 3) % 4;
        selectMode(prev, true);
        $("mode-" + prev)?.focus();
      }
    });
  }

  $("btn-sound")?.addEventListener("click", () => {
    audio.toggle();
    syncHud(false);
  });
  $("btn-run")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_run(gU32()[G.RUN] ? 0 : 1);
    audio.chime(gU32()[G.RUN] ? 0.78 : 0.34, 0);
    syncHud(false);
  });
  $("btn-step")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_run(0);
    wasm.mcp_exec(4, 0, 0.02);
    audio.sculptPing(0.65, 0.7);
    syncHud(false);
  });
  $("btn-fit")?.addEventListener("click", () => {
    cam.reset();
    audio.chime(0.55, 0);
  });
  $("btn-reset")?.addEventListener("click", () => {
    if (!wasm) return;
    const mode = wasm.get_mode();
    wasm.init_studio(7400);
    wasm.set_mode(mode);
    if (reducedMotion) wasm.set_run(0);
    selectedWvmStep = -1;
    cam.reset();
    audio.chime(0.32, -0.2);
    syncHud(true);
  });

  // Main stage pan / zoom / click hit regions
  canvas.addEventListener("pointerdown", (e) => {
    const r = canvas.getBoundingClientRect();
    ptr.sx = e.clientX - r.left;
    ptr.sy = e.clientY - r.top;
    ptr.dragging = true;
    ptr.moved = false;
    ptr.lastX = ptr.sx;
    ptr.lastY = ptr.sy;
    canvas.classList.add("is-dragging");
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    ptr.sx = e.clientX - r.left;
    ptr.sy = e.clientY - r.top;
    ptr.inside = true;
    if (ptr.dragging) {
      const dx = ptr.sx - ptr.lastX;
      const dy = ptr.sy - ptr.lastY;
      if (Math.hypot(dx, dy) > 2) ptr.moved = true;
      cam.pan(dx, dy);
      ptr.lastX = ptr.sx;
      ptr.lastY = ptr.sy;
    }
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!ptr.moved && wasm) {
      const wp = screenToWorld(ptr.sx, ptr.sy);
      for (let i = hitRegions.length - 1; i >= 0; i--) {
        const hr = hitRegions[i];
        if (hr.onClick && wp.x >= hr.x && wp.x <= hr.x + hr.w && wp.y >= hr.y && wp.y <= hr.y + hr.h) {
          hr.onClick();
          break;
        }
      }
    }
    ptr.dragging = false;
    canvas.classList.remove("is-dragging");
    try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
  });
  canvas.addEventListener("pointerleave", () => { ptr.inside = false; hoveredId = null; });
  canvas.addEventListener("dblclick", () => { cam.reset(); audio.chime(0.55, 0); });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    cam.zoomAt(e.clientX - r.left, e.clientY - r.top, W * 0.5, H * 0.5, factor);
  }, { passive: false });

  // Brushed Rotary Encoder Deck: drag vertically, scroll wheel, double-click to reset
  const hitKnob = (clientX, clientY) => {
    const r = knobCanvas.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    for (let i = 0; i < activeKnobs.length; i++) {
      const k = activeKnobs[i];
      if (Math.hypot(x - k._cx, y - k._cy) <= (k._r || 32)) return i;
    }
    return -1;
  };
  const applyKnobValue = (idx, rawVal) => {
    const k = activeKnobs[idx];
    if (!k || !wasm) return;
    const stepped = Math.round(rawVal / k.step) * k.step;
    const clamped = Math.max(k.min, Math.min(k.max, stepped));
    if (clamped !== k.val) {
      k.onChange(clamped);
      const norm = k.max > k.min ? (clamped - k.min) / (k.max - k.min) : 0;
      audio.sculptPing(norm, 0.6);
      syncHud(false);
    }
  };
  knobCanvas.addEventListener("pointerdown", (e) => {
    const idx = hitKnob(e.clientX, e.clientY);
    if (idx < 0) return;
    kptr.activeIdx = idx;
    kptr.startY = e.clientY;
    kptr.startVal = activeKnobs[idx].val;
    knobCanvas.setPointerCapture(e.pointerId);
  });
  knobCanvas.addEventListener("pointermove", (e) => {
    if (kptr.activeIdx >= 0) {
      const k = activeKnobs[kptr.activeIdx];
      if (!k) return;
      const dy = kptr.startY - e.clientY;
      const next = kptr.startVal + (dy / 110) * (k.max - k.min);
      applyKnobValue(kptr.activeIdx, next);
    } else {
      kptr.hoverIdx = hitKnob(e.clientX, e.clientY);
    }
  });
  knobCanvas.addEventListener("pointerup", (e) => {
    kptr.activeIdx = -1;
    try { knobCanvas.releasePointerCapture(e.pointerId); } catch (_) {}
  });
  knobCanvas.addEventListener("pointerleave", () => { kptr.hoverIdx = -1; });
  knobCanvas.addEventListener("wheel", (e) => {
    const idx = hitKnob(e.clientX, e.clientY);
    if (idx < 0) return;
    e.preventDefault();
    const k = activeKnobs[idx];
    const dir = e.deltaY < 0 ? 1 : -1;
    applyKnobValue(idx, k.val + dir * k.step);
  }, { passive: false });
  knobCanvas.addEventListener("dblclick", (e) => {
    const idx = hitKnob(e.clientX, e.clientY);
    if (idx < 0) return;
    applyKnobValue(idx, activeKnobs[idx].def);
    audio.chime(0.55, 0);
  });

  // Global keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key >= "1" && e.key <= "4") selectMode(Number(e.key) - 1, true);
    else if (e.key === " ") { e.preventDefault(); $("btn-run")?.click(); }
    else if (e.key === "m" || e.key === "M") $("btn-sound")?.click();
    else if (e.key === "r" || e.key === "R") $("btn-fit")?.click();
    else if (e.key === "s" || e.key === "S") $("btn-step")?.click();
  });
}

// =========================================================================
// BOOTSTRAP ZERO-IMPORT BLOOD WASM
// =========================================================================
async function boot() {
  wireInteractions();
  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(tick);

  try {
    const resp = await fetch("./web_formal_verify.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading web_formal_verify.wasm`);
    const buf = await resp.arrayBuffer();
    wasmBytes = buf.byteLength;
    importCount = parseWasmImports(buf);
    const { instance } = await WebAssembly.instantiate(buf, {});
    wasm = instance.exports;
    memory = wasm.memory;
    exportCount = Object.keys(wasm).length;

    wasm.init_studio(7400);
    basePtr = wasm.get_base_ptr();
    telPtr = wasm.get_tel_ptr();
    satSnapPtr = wasm.get_sat_snap_ptr();
    dlSnapPtr = wasm.get_dl_snap_ptr();
    smtSnapPtr = wasm.get_smt_snap_ptr();
    wvmSnapPtr = wasm.get_wvm_snap_ptr();

    wasm.set_mode(currentMode);
    if (reducedMotion) wasm.set_run(0);

    window.__bloodmagic.exports = wasm;
    const wb = $("wasm-badge");
    if (wb) wb.textContent = `${importCount} IMP · ${(wasmBytes / 1024).toFixed(1)} KB · ${exportCount} EXP`;
    syncHud(true);
  } catch (err) {
    const eEl = $("err");
    if (eEl) {
      eEl.textContent = "Boot failure: " + String(err);
      eEl.classList.add("is-visible");
    }
  }
}

boot();
