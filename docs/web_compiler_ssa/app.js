// SPDX-License-Identifier: MIT
// Studio #83 — SSA Compiler, Register Allocator & Bytecode VM Pure 2D/2.5D Workbench
// Built lib-first on ../shared/{tactile_2d.js, motion_fx.js, lumen_hud.css, tactile_audio.js}
// Powered by zero-import freestanding Blood WASM (./compiler_ssa.wasm)

import {
  SURFACE_PALETTES,
  paintAnodizedSurface,
  drawGlassWell,
  drawPrecisionGraticule,
  drawPhosphorTrace,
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
const PAL = SURFACE_PALETTES.anodizedObsidian;

const MODES = ["cfg_ssa_dom", "ssa_opt_passes", "regalloc_dag", "bytecode_vm"];
const CFG_NAMES = ["Diamond", "While", "Nested", "Irreducible"];
const CFG_BLKS = [
  ["B0 Entry", "B1 Then", "B2 Else", "B3 Merge", "B4 Exit"],
  ["B0 Entry", "B1 Header", "B2 Body", "B3 After", "B4 Exit"],
  ["B0 Entry", "B1 OutHdr", "B2 InHdr", "B3 InBody", "B4 OutLatch", "B5 Epilog", "B6 Exit"],
  ["B0 Entry", "B1 Left", "B2 Right", "B3 Join", "B4 Exit"],
];
const OPT_OPS = ["PARAM", "CONST", "ADD", "SUB", "MUL", "LOOP_SUM", "RET"];
const PASS_NAMES = ["SCCP", "GVN/CSE", "ADCE", "LICM"];
const VM_PROGS = ["Fib(12)", "10k TCO GCD", "SumSq(20)", "Closure"];
const VM_PROG_FULL = [
  "Fibonacci(12) = 144",
  "10k TailCall GCD(70007, 7) = 7",
  "Sum-of-Squares(20) = 2870",
  "Closure Adder(42+i, 100+i) = 1208",
];
const VM_OPS = {
  0: "HALT", 1: "LOADK", 2: "MOV", 3: "ADD", 4: "SUB", 5: "MUL", 7: "ADDI", 8: "SUBI",
  9: "JZ", 11: "JLT", 12: "JMP", 13: "CALL", 14: "RET", 15: "TAILCALL", 16: "MKCLOS", 17: "CALLCLOS",
};
const DAG_NAMES = ["LD a", "LD b", "LD c", "MUL a,b", "ADD b,c", "LD d", "MUL c,d", "ADD 3,4", "SUB 7,6", "ST out"];
const REG_COLS = ["#ff7840", "#44e5a0", "#4de2ff", "#ffbe55", "#c792ff", "#5ce1e6"];

const STAGE_HINTS = [
  "DRAG PAN · SCROLL ZOOM · HOVER BLOCK FOR DOM/DF FOCUS CONE · DBL-CLICK FIT · 1–4",
  "DRAG PAN · SCROLL ZOOM · HOVER SSA OP FOR DEF-USE CONE · TOGGLE PASSES · 1–4",
  "DRAG PLAYHEAD TO SCRUB LIVE RANGES · HOVER BAR FOR INTERFERENCE CONE · 1–4",
  "DRAG DAG CYCLE OR TRACE PLAYHEAD · HOVER DAG NODE FOR DEPS · 1–4",
];

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12, VM_TRACE_HEAD: 14,
  CFG_PRESET: 16, OPT_MASK: 17, REG_K: 18, VM_PROG: 19,
  CFG_NBLOCKS: 32, CFG_NEDGES: 33, CFG_PHIS: 34, CFG_LOOPS: 35, CFG_IRRED: 36, CFG_MAX_LIVE: 37, CFG_DOM_DEPTH: 38,
  OPT_BEFORE: 40, OPT_AFTER: 41, OPT_RED_PCT: 42, OPT_BSTEPS: 43, OPT_ASTEPS: 44, OPT_STEP_PCT: 45, OPT_EQUIV: 46, OPT_HOIST: 47,
  RA_NINT: 48, RA_LS_SP: 49, RA_GC_SP: 50, RA_COAL: 51, RA_SER: 52, RA_SCH: 53, RA_SPD: 54, RA_MAXP: 55,
  VM_PC: 56, VM_GAS: 57, VM_DEPTH: 58, VM_MAXD: 59, VM_HALT: 60, VM_RES: 61, VM_TAIL: 62, VM_NINSTR: 63,
};

const UNSET = 0xFFFFFFFF;
const FONT_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", system-ui, sans-serif';
const FONT_MONO = 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';

// Runtime state
let wasm = null;
let memory = null;
let basePtr = 0, snapPtr = 0, cfgPtr = 0, optPtr = 0, raPtr = 0, vmPtr = 0;
let wasmBytes = 0, importCount = 0, exportCount = 0;
let W = 1280, H = 760, dpr = 1;
let lastTs = 0, simTime = 0;
let reducedMotion = false;
let lastDockKey = "";
let hoveredId = null;
let lastHoveredId = null;

// Shared tactile libraries
const cam = new CanvasCamera2D();
const crosshair = new MagneticCrosshair2D();
const audio = new TactileAudioEngine();
const transition = new StageTransition();
const sheen = bindCursorSheen(document.documentElement);
let lightPos = { x: 0.5, y: 0.35 };

// Kinetic counters for telemetry ribbon
const kCounters = [
  new KineticCounter($("m0-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m1-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m2-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m3-v"), { preset: SPRING_PRESETS.snappy }),
];

// Per-entity springs for silky focus-cone dimming, pass dissolve & playhead scrubbing
const cfgFocusSprings = Array.from({ length: 10 }, () => new SpringValue(1, SPRING_PRESETS.snappy));
const optFocusSprings = Array.from({ length: 19 }, () => new SpringValue(1, SPRING_PRESETS.snappy));
const optAliveSprings = Array.from({ length: 19 }, () => new SpringValue(1, SPRING_PRESETS.fluid));
const optHoistSprings = Array.from({ length: 19 }, () => new SpringValue(0, SPRING_PRESETS.fluid));
const optBarSprings = [
  new SpringValue(1, SPRING_PRESETS.fluid),
  new SpringValue(1, SPRING_PRESETS.fluid),
];
const raFocusSprings = Array.from({ length: 12 }, () => new SpringValue(1, SPRING_PRESETS.snappy));
const dagFocusSprings = Array.from({ length: 10 }, () => new SpringValue(1, SPRING_PRESETS.snappy));
const vmPcSpring = new SpringValue(0, SPRING_PRESETS.tactile);
const vmRegFlash = new Float32Array(16);
const vmPrevRegs = new Int32Array(16);

// Playhead springs (Stage 2 register timeline t=0..31, Stage 3 DAG cycle, Stage 3 VM trace)
const raPlayhead = new SpringValue(10, SPRING_PRESETS.magnetic);
const dagPlayhead = new SpringValue(4, SPRING_PRESETS.magnetic);
const vmTracePlayhead = new SpringValue(1, SPRING_PRESETS.magnetic);
let lastScrubTick = -1;

// Hit regions refreshed each render frame in world coordinates
let hitRegions = [];
let snapCandidates = [];
let scrubRegions = {};

// Pointer interaction state
const ptr = {
  sx: 0, sy: 0, wx: 0, wy: 0, inside: false,
  mode: "idle", // "idle" | "pan" | "scrub_ra" | "scrub_dag" | "scrub_trace"
  lastX: 0, lastY: 0, moved: false,
};

// WASM memory accessors
const gU32 = () => new Uint32Array(memory.buffer, basePtr, 64);
const gI32 = () => new Int32Array(memory.buffer, basePtr, 64);
const gF32 = () => new Float32Array(memory.buffer, basePtr, 64);
const hex32 = (v) => "0x" + (v >>> 0).toString(16).padStart(8, "0");
const readSnap = () => {
  if (!memory) return "{}";
  const len = gU32()[G.SNAP_LEN];
  return len ? new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, snapPtr, len)) : "{}";
};
const maskVars = (m) => {
  const out = [];
  for (let i = 0; i < 4; i++) if (m & (1 << i)) out.push("v" + i);
  return out.length ? out.join(",") : "∅";
};
const maskBlks = (m, n) => {
  const out = [];
  for (let i = 0; i < n; i++) if (m & (1 << i)) out.push("B" + i);
  return out.length ? out.join(",") : "∅";
};

function hexAlpha(hex, a) {
  if (!hex || hex[0] !== "#" || hex.length !== 7) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

function roundRect(x, y, w, h, r) {
  const cr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + cr, y);
  ctx.arcTo(x + w, y, x + w, y + h, cr);
  ctx.arcTo(x + w, y + h, x, y + h, cr);
  ctx.arcTo(x, y + h, x, y, cr);
  ctx.arcTo(x, y, x + w, y, cr);
  ctx.closePath();
}

function drawPill(x, y, text, { bg = "rgba(255,255,255,0.06)", border = "rgba(255,255,255,0.14)", color = PAL.ink, font = `600 9.5px ${FONT_MONO}`, padX = 7, h = 18 } = {}) {
  ctx.save();
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const pw = tw + padX * 2;
  roundRect(x, y, pw, h, h * 0.5);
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

function worldToScreen(wx, wy) {
  return {
    x: (wx + cam.x.x) * cam.zoom.x + W * 0.5,
    y: (wy + cam.y.x) * cam.zoom.x + H * 0.5,
  };
}

function buildState() {
  if (!wasm || !memory) {
    return { status: "loading", studio: 83, running: false, frame: 0 };
  }
  const snap = JSON.parse(readSnap());
  const u = gU32();
  return {
    ...snap,
    running: Boolean(u[G.RUN]),
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    telemetry_exports: {
      phi_count: wasm.get_phi_count(),
      opt_reduction_pct: wasm.get_opt_reduction_pct(),
      opt_equiv: wasm.get_opt_equiv(),
      ra_ls_spills: wasm.get_ra_ls_spills(),
      ra_gc_spills: wasm.get_ra_gc_spills(),
      dag_speedup: wasm.get_dag_speedup(),
      vm_result: wasm.get_vm_result(),
      vm_max_depth: wasm.get_vm_max_depth(),
      vm_tailcalls: wasm.get_vm_tailcalls(),
      slab_kib: wasm.get_slab_kib(),
    },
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
      result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_compiler_ssa", version: "0.2.0" }, capabilities: { tools: {} } },
    };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return {
      jsonrpc: "2.0", id,
      result: {
        tools: [
          { name: "get_state", description: "Return deterministic Studio #83 Compiler/SSA/VM snapshot and telemetry." },
          { name: "set_mode", description: "Set mode (0=CFG+SSA Dom, 1=SSA Opt Passes, 2=RegAlloc+DAG, 3=Bytecode VM)." },
          { name: "set_cfg_preset", description: "Set CFG preset (0=Diamond, 1=While, 2=Nested Loop, 3=Irreducible)." },
          { name: "set_opt_mask", description: "Set SSA pass bitmask (bit0=SCCP, bit1=GVN/CSE, bit2=ADCE, bit3=LICM)." },
          { name: "toggle_opt_pass", description: "Toggle SSA optimization pass bit (0..3)." },
          { name: "set_reg_k", description: "Set physical register budget K (2..6)." },
          { name: "set_vm_prog", description: "Select Bytecode VM program (0=Fib, 1=10k TailCall GCD, 2=SumSq, 3=Closure)." },
          { name: "vm_step", description: "Execute N bytecode VM instructions." },
          { name: "vm_run_to_halt", description: "Run active bytecode VM program to completion." },
          { name: "set_param", description: "Set parameter pid (0..4) to val." },
        ],
      },
    };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_mode") selectMode(Number(a.mode || 0), false);
    else if (p.name === "set_cfg_preset") { wasm.set_cfg_preset(Number(a.preset || 0)); syncHud(false); }
    else if (p.name === "set_opt_mask") { wasm.set_opt_mask(Number(a.mask ?? 15)); syncHud(false); }
    else if (p.name === "toggle_opt_pass") { wasm.toggle_opt_pass(Number(a.bit || 0)); syncHud(false); }
    else if (p.name === "set_reg_k") { wasm.set_reg_k(Number(a.k || 4)); syncHud(false); }
    else if (p.name === "set_vm_prog") { wasm.set_vm_prog(Number(a.prog || 0)); syncHud(false); }
    else if (p.name === "vm_step") { wasm.vm_step(Number(a.steps || 1)); syncHud(false); }
    else if (p.name === "vm_run_to_halt") { wasm.vm_run_to_halt(); syncHud(false); }
    else if (p.name === "set_param") { wasm.set_param(Number(a.pid || 0), Number(a.val || 0)); syncHud(false); }
    else wasm.mcp_exec(6, 0, 0);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

// Early bridge registration so pre-WASM snapshot probes never throw
window.__bloodmagic = {
  call: mcpCall,
  getState: buildState,
  snapshot: buildState,
};

function selectMode(nextMode, withAudio = true) {
  if (!wasm) return;
  const clamped = Math.max(0, Math.min(3, Number(nextMode) | 0));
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

function buildStageDock(mode, u) {
  const dock = $("stage-dock");
  if (!dock) return;
  const key = mode === 0 ? `0:${u[G.CFG_PRESET]}`
    : mode === 1 ? `1:${u[G.OPT_MASK]}`
    : mode === 2 ? `2:${u[G.REG_K]}`
    : `3:${u[G.VM_PROG]}:${u[G.VM_HALT]}`;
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
    addLabel("CFG");
    for (let i = 0; i < 4; i++) {
      addChip(CFG_NAMES[i], u[G.CFG_PRESET] === i, () => {
        wasm.set_cfg_preset(i);
        hoveredId = null;
        audio.chime(0.45 + i * 0.14, (i - 1.5) * 0.2);
        syncHud(false);
      });
    }
  } else if (mode === 1) {
    addLabel("PASSES");
    const om = u[G.OPT_MASK];
    for (let i = 0; i < 4; i++) {
      const on = Boolean(om & (1 << i));
      addChip(PASS_NAMES[i], on, () => {
        wasm.toggle_opt_pass(i);
        audio.chime(on ? 0.35 : 0.78, (i - 1.5) * 0.25);
        syncHud(false);
      }, i % 2 === 1 ? "is-cyan" : "");
    }
    addSep();
    addChip("ALL", om === 15, () => { wasm.set_opt_mask(15); audio.chime(0.92, 0); syncHud(false); }, "is-action");
    addChip("RAW", om === 0, () => { wasm.set_opt_mask(0); audio.chime(0.22, 0); syncHud(false); });
  } else if (mode === 2) {
    addLabel("BUDGET");
    for (let k = 2; k <= 6; k++) {
      addChip(`K=${k}`, u[G.REG_K] === k, () => {
        wasm.set_reg_k(k);
        audio.chime(0.3 + (k - 2) * 0.16, (k - 4) * 0.22);
        syncHud(false);
      }, "is-cyan");
    }
  } else {
    addLabel("PROG");
    for (let p = 0; p < 4; p++) {
      addChip(VM_PROGS[p], u[G.VM_PROG] === p, () => {
        wasm.set_vm_prog(p);
        audio.chime(0.42 + p * 0.14, -0.2);
        syncHud(false);
      });
    }
    addSep();
    addChip("+1", false, () => { wasm.set_run(0); wasm.vm_step(1); audio.sculptPing(0.55, 0.7); syncHud(false); }, "is-action");
    addChip("+100", false, () => { wasm.set_run(0); wasm.vm_step(100); audio.chime(0.7, 0.2); syncHud(false); }, "is-action");
    addChip("HALT", u[G.VM_HALT] === 1, () => { wasm.set_run(0); wasm.vm_run_to_halt(); audio.chime(0.95, 0); syncHud(false); }, "is-cyan");
    addChip("RST", false, () => { wasm.vm_reset(); audio.chime(0.3, -0.2); syncHud(false); });
  }
}

function syncHud(instantCounters = false) {
  if (!wasm || !memory) return;
  const u = gU32(), iv = gI32(), f = gF32();
  const mode = u[G.MODE];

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

  // Configure KineticCounter formats & targets per stage
  const m0k = $("m0-k"), m1k = $("m1-k"), m2k = $("m2-k"), m3k = $("m3-k");
  const m2v = $("m2-v");
  if (mode === 0) {
    m0k.textContent = "BLOCKS";
    m1k.textContent = "MIN φ";
    m2k.textContent = "MAX LIVE";
    m3k.textContent = "WASM";
    m2v.className = u[G.CFG_IRRED] ? "bm-metric-v danger" : "bm-metric-v ok";
    kCounters[0].format = (v) => `${Math.round(v)}B · ${u[G.CFG_NEDGES]}E`;
    kCounters[1].format = (v) => `${Math.round(v)} φ · D${u[G.CFG_DOM_DEPTH]}`;
    kCounters[2].format = (v) => `${Math.round(v)}v · ${u[G.CFG_IRRED] ? "IRRED" : `${u[G.CFG_LOOPS]} LOOP`}`;
    kCounters[3].format = () => `0 IMP · ${(wasmBytes / 1024).toFixed(1)}KB`;
    kCounters[0].set(u[G.CFG_NBLOCKS], instantCounters);
    kCounters[1].set(u[G.CFG_PHIS], instantCounters);
    kCounters[2].set(u[G.CFG_MAX_LIVE], instantCounters);
    kCounters[3].set(wasmBytes, true);
  } else if (mode === 1) {
    m0k.textContent = "IR OPS";
    m1k.textContent = "STEPS";
    m2k.textContent = "ORACLE";
    m3k.textContent = "HOIST";
    m2v.className = u[G.OPT_EQUIV] ? "bm-metric-v ok" : "bm-metric-v danger";
    kCounters[0].format = (v) => `${u[G.OPT_BEFORE]}→${Math.round(v)} (-${f[G.OPT_RED_PCT].toFixed(0)}%)`;
    kCounters[1].format = (v) => `-${v.toFixed(1)}% (${u[G.OPT_ASTEPS]})`;
    kCounters[2].format = (v) => v >= 0.5 ? "8/8 BIT-EXACT" : "MISMATCH";
    kCounters[3].format = (v) => `${Math.round(v)} TRANSFORMS`;
    kCounters[0].set(u[G.OPT_AFTER], instantCounters);
    kCounters[1].set(f[G.OPT_STEP_PCT], instantCounters);
    kCounters[2].set(u[G.OPT_EQUIV], instantCounters);
    kCounters[3].set(u[G.OPT_HOIST], instantCounters);
  } else if (mode === 2) {
    m0k.textContent = "BUDGET";
    m1k.textContent = "SPILLS";
    m2k.textContent = "COALESCED";
    m3k.textContent = "PEAK P";
    m2v.className = "bm-metric-v ok";
    kCounters[0].format = (v) => `K=${Math.round(v)} REGS`;
    kCounters[1].format = (v) => `LS ${Math.round(v)} · GC ${u[G.RA_GC_SP]}`;
    kCounters[2].format = (v) => `${Math.round(v)} / 3 MOVES`;
    kCounters[3].format = (v) => `${Math.round(v)} LIVE · ${f[G.RA_SPD].toFixed(2)}× DAG`;
    kCounters[0].set(u[G.REG_K], instantCounters);
    kCounters[1].set(u[G.RA_LS_SP], instantCounters);
    kCounters[2].set(u[G.RA_COAL], instantCounters);
    kCounters[3].set(u[G.RA_MAXP], instantCounters);
  } else {
    m0k.textContent = "RESULT R0";
    m1k.textContent = "GAS / PC";
    m2k.textContent = "TCO DEPTH";
    m3k.textContent = "DAG 2-WIDE";
    m2v.className = "bm-metric-v ok";
    kCounters[0].format = (v) => `${Math.round(v)} · ${u[G.VM_HALT] ? "HALT" : "LIVE"}`;
    kCounters[1].format = (v) => `${Math.round(v)} · PC ${u[G.VM_PC]}`;
    kCounters[2].format = (v) => `MAX ${u[G.VM_MAXD]} · ${Math.round(v)} TCO`;
    kCounters[3].format = (v) => `${u[G.RA_SER]}→${u[G.RA_SCH]}c (${v.toFixed(2)}×)`;
    kCounters[0].set(iv[G.VM_RES], instantCounters);
    kCounters[1].set(u[G.VM_GAS], instantCounters);
    kCounters[2].set(u[G.VM_TAIL], instantCounters);
    kCounters[3].set(f[G.RA_SPD], instantCounters);
  }
}

// =========================================================================
// SHARED CANVAS ARCHITECTURAL BACKDROP & WORLD LAYOUT HELPERS
// =========================================================================
function drawDraftingDotGrid(camState) {
  const step = 32;
  const z = camState.zoom;
  const visStep = step * z;
  if (visStep < 10) return;

  const ox = ((W * 0.5 + camState.x * z) % visStep + visStep) % visStep;
  const oy = ((H * 0.5 + camState.y * z) % visStep + visStep) % visStep;

  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.065)";
  for (let x = ox; x < W; x += visStep) {
    for (let y = oy; y < H; y += visStep) {
      ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
    }
  }
  // Major hairline registration crosshairs every 4 cells
  const major = visStep * 4;
  const mx = ((W * 0.5 + camState.x * z) % major + major) % major;
  const my = ((H * 0.5 + camState.y * z) % major + major) % major;
  ctx.strokeStyle = "rgba(77, 226, 255, 0.04)";
  ctx.lineWidth = 1;
  for (let x = mx; x < W; x += major) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, H);
    ctx.stroke();
  }
  for (let y = my; y < H; y += major) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWorldHeader(x, y, w, eyebrow, title, rightBadge) {
  ctx.save();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = "rgba(255, 190, 85, 0.82)";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(eyebrow, x, y);

  ctx.font = `600 18px ${FONT_SANS}`;
  ctx.fillStyle = PAL.ink;
  ctx.fillText(title, x, y + 21);

  if (rightBadge) {
    ctx.font = `600 10px ${FONT_MONO}`;
    const bw = ctx.measureText(rightBadge).width + 18;
    drawPill(x + w - bw, y + 4, rightBadge, {
      bg: "rgba(77, 226, 255, 0.09)",
      border: "rgba(77, 226, 255, 0.28)",
      color: PAL.cyan,
      h: 20,
    });
  }

  // Subtle architectural rule
  const ruleGrad = ctx.createLinearGradient(x, y + 31, x + w, y + 31);
  ruleGrad.addColorStop(0, "rgba(255, 190, 85, 0.35)");
  ruleGrad.addColorStop(0.35, "rgba(255, 255, 255, 0.11)");
  ruleGrad.addColorStop(1, "rgba(255, 255, 255, 0.02)");
  ctx.strokeStyle = ruleGrad;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 31.5);
  ctx.lineTo(x + w, y + 31.5);
  ctx.stroke();
  ctx.restore();
}

function drawCurvedArrow(x1, y1, cx, cy, x2, y2, { color = PAL.muted, width = 1.6, alpha = 1, dashed = false, glow = 0, pulsePhase = -1 } = {}) {
  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, alpha));
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  if (glow > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = glow;
  }
  if (dashed) ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();

  // Animated luminous data bead along edge
  if (pulsePhase >= 0 && !reducedMotion && alpha > 0.35) {
    const t = pulsePhase % 1;
    const inv = 1 - t;
    const bx = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
    const by = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
    ctx.setLineDash([]);
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(bx, by, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp arrowhead
  const ang = Math.atan2(y2 - cy, x2 - cx);
  ctx.setLineDash([]);
  ctx.shadowBlur = glow * 0.5;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - 8 * Math.cos(ang - 0.38), y2 - 8 * Math.sin(ang - 0.38));
  ctx.lineTo(x2 - 6 * Math.cos(ang), y2 - 6 * Math.sin(ang));
  ctx.lineTo(x2 - 8 * Math.cos(ang + 0.38), y2 - 8 * Math.sin(ang + 0.38));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Compute safe world-space content frame clear of whisper-thin top/bottom HUD
function getStageFrame() {
  const padX = Math.max(24, Math.min(56, W * 0.04));
  const topSafe = W < 600 ? 116 : 74;
  const botSafe = W < 600 ? 126 : 104;
  const fw = Math.min(1340, Math.max(340, W - padX * 2));
  const fh = Math.min(720, Math.max(360, H - topSafe - botSafe));
  return {
    x: -fw * 0.5,
    y: -fh * 0.5 + (topSafe - botSafe) * 0.5,
    w: fw,
    h: fh,
  };
}

// =========================================================================
// STAGE 0 — CFG, COOPER-HARVEY-KENNEDY DOMINATORS & MINIMAL PHI-NODES
// =========================================================================
function renderCfgStage(dt, frame) {
  const u = gU32();
  const blks = new Uint32Array(memory.buffer, cfgPtr, 16 * 16);
  const domBits = new Uint32Array(memory.buffer, cfgPtr + (768 - 512) * 4, 16);
  const n = Math.min(10, u[G.CFG_NBLOCKS]);
  const preset = u[G.CFG_PRESET];
  const names = CFG_BLKS[preset] || CFG_BLKS[0];

  const compact = frame.w < 780;
  const graphW = compact ? frame.w : frame.w * 0.61;
  const gap = compact ? 0 : 28;
  const sideW = compact ? 0 : frame.w - graphW - gap;

  drawWorldHeader(
    frame.x, frame.y, frame.w,
    "STAGE 01 · COOPER-HARVEY-KENNEDY DOMINANCE & IDF MINIMAL SSA",
    `Control Flow Blueprint — ${CFG_NAMES[preset]} Topology`,
    u[G.CFG_IRRED] ? "IRREDUCIBLE CYCLE" : `${n} BLOCKS · ${u[G.CFG_PHIS]} φ-NODES · ${u[G.CFG_LOOPS]} LOOPS`
  );

  const gx = frame.x;
  const gy = frame.y + 44;
  const gh = frame.h - 44;

  // Determine focus-cone membership for hovered block
  const hovBlk = hoveredId && hoveredId.startsWith("cfg:") ? Number(hoveredId.slice(4)) : -1;
  const domChainMask = hovBlk >= 0 ? domBits[hovBlk] : 0;
  const succMask = hovBlk >= 0 ? blks[hovBlk * 16 + 2] : 0;
  const dfMask = hovBlk >= 0 ? blks[hovBlk * 16 + 4] : 0;
  // Also highlight blocks dominated by hovBlk (strictly downstream in dom tree)
  let domChildrenMask = 0;
  if (hovBlk >= 0) {
    for (let i = 0; i < n; i++) {
      if (i !== hovBlk && (domBits[i] & (1 << hovBlk))) domChildrenMask |= (1 << i);
    }
  }

  for (let i = 0; i < n; i++) {
    let target = 1.0;
    if (hovBlk >= 0) {
      const bit = 1 << i;
      if (i === hovBlk) target = 1.0;
      else if ((domChainMask & bit) || (succMask & bit) || (dfMask & bit) || (domChildrenMask & bit)) target = 0.94;
      else target = 0.20;
    }
    cfgFocusSprings[i].retarget(target, reducedMotion);
    cfgFocusSprings[i].step(dt);
  }

  // Compute spacious block positions
  const bw = Math.min(168, Math.max(122, graphW * 0.22));
  const bh = n > 5 ? 64 : 72;
  const padX = bw * 0.62;
  const padY = bh * 0.68;
  const pos = [];
  for (let i = 0; i < n; i++) {
    const xm = blks[i * 16 + 12] / 1000;
    const ym = blks[i * 16 + 13] / 1000;
    pos.push({
      cx: gx + padX + xm * Math.max(40, graphW - padX * 2),
      cy: gy + padY + ym * Math.max(40, gh - padY * 2 - 26),
    });
  }

  // Subtle glass stage bed behind CFG graph
  drawGlassWell(ctx, gx, gy, graphW, gh, 16, PAL, hovBlk >= 0 ? "rgba(255,190,85,0.38)" : null);
  drawPrecisionGraticule(ctx, gx + 12, gy + 12, graphW - 24, gh - 24, 8, 5);

  // 1. Draw Dominator Tree arcs (luminous molten-gold when focused, subtle emerald otherwise)
  for (let i = 1; i < n; i++) {
    const idom = blks[i * 16 + 3];
    if (idom >= n) continue;
    const p1 = pos[idom], p2 = pos[i];
    const inDomFocus = hovBlk >= 0 && ((domChainMask & (1 << i)) && (domChainMask & (1 << idom)));
    const inChildFocus = hovBlk >= 0 && (idom === hovBlk || ((domChildrenMask & (1 << i)) && (domBits[i] & (1 << hovBlk))));
    const alpha = hovBlk < 0 ? 0.34 : (inDomFocus || inChildFocus ? 0.95 : 0.10);
    const col = inDomFocus ? PAL.gold : (inChildFocus ? PAL.cyan : PAL.emerald);
    const dx = p2.cx - p1.cx, dy = p2.cy - p1.cy;
    const ctrlX = (p1.cx + p2.cx) * 0.5 + (Math.abs(dx) < 20 ? 54 : dx * 0.14);
    const ctrlY = (p1.cy + p2.cy) * 0.5 - 12;
    drawCurvedArrow(
      p1.cx + 18, p1.cy + bh * 0.44,
      ctrlX, ctrlY,
      p2.cx + 18, p2.cy - bh * 0.48,
      { color: col, width: inDomFocus || inChildFocus ? 2.1 : 1.2, alpha, dashed: !inDomFocus, glow: inDomFocus ? 12 : 0 }
    );
  }

  // 2. Draw CFG Control-Flow Edges
  for (let i = 0; i < n; i++) {
    const sm = blks[i * 16 + 2];
    const bm = blks[i * 16 + 15];
    for (let j = 0; j < n; j++) {
      if (!(sm & (1 << j))) continue;
      const isBack = Boolean(bm & (1 << j));
      const isCross = !isBack && preset === 3 && ((i === 1 && j === 2) || (i === 2 && j === 1));
      const p1 = pos[i], p2 = pos[j];

      let edgeFocus = 0.72;
      let col = isBack ? PAL.accent : (isCross ? PAL.gold : "rgba(180, 198, 224, 0.78)");
      let glow = isBack ? 10 : 0;
      let width = isBack ? 2.2 : 1.65;

      if (hovBlk >= 0) {
        if (i === hovBlk) {
          col = isBack ? PAL.accent : PAL.cyan;
          edgeFocus = 1.0; glow = 14; width = 2.4;
        } else if (j === hovBlk) {
          col = PAL.gold;
          edgeFocus = 1.0; glow = 14; width = 2.4;
        } else {
          edgeFocus = 0.15; glow = 0;
        }
      }

      // Compute anchor points on card borders
      const dx = p2.cx - p1.cx, dy = p2.cy - p1.cy;
      let x1, y1, x2, y2, cx, cy;
      if (isBack) {
        x1 = p1.cx - bw * 0.48;
        y1 = p1.cy;
        x2 = p2.cx - bw * 0.48;
        y2 = p2.cy + 6;
        cx = Math.min(p1.cx, p2.cx) - bw * 0.92 - 28;
        cy = (y1 + y2) * 0.5;
      } else if (isCross) {
        const dir = i === 1 ? -1 : 1;
        x1 = p1.cx + (i === 1 ? bw * 0.5 : -bw * 0.5);
        y1 = p1.cy + dir * 10;
        x2 = p2.cx + (i === 1 ? -bw * 0.5 : bw * 0.5);
        y2 = p2.cy + dir * 10;
        cx = (x1 + x2) * 0.5;
        cy = (y1 + y2) * 0.5 + dir * 34;
      } else {
        x1 = p1.cx + Math.max(-bw * 0.25, Math.min(bw * 0.25, dx * 0.18));
        y1 = p1.cy + (dy >= 0 ? bh * 0.5 : -bh * 0.5);
        x2 = p2.cx - Math.max(-bw * 0.25, Math.min(bw * 0.25, dx * 0.18));
        y2 = p2.cy - (dy >= 0 ? bh * 0.5 + 2 : -bh * 0.5 - 2);
        cx = (x1 + x2) * 0.5 + dx * 0.08;
        cy = (y1 + y2) * 0.5;
      }

      drawCurvedArrow(x1, y1, cx, cy, x2, y2, {
        color: col, width, alpha: edgeFocus, dashed: isCross, glow,
        pulsePhase: simTime * (isBack ? 0.55 : 0.34) + (i * 0.23 + j * 0.17),
      });

      if (isBack && edgeFocus > 0.35) {
        ctx.save();
        ctx.globalAlpha = edgeFocus;
        drawPill(cx - 22, cy - 9, "BACK-EDGE", {
          bg: "rgba(255, 94, 26, 0.20)", border: "rgba(255, 94, 26, 0.55)", color: "#ff9b6a", h: 17, padX: 6,
          font: `600 8.5px ${FONT_MONO}`,
        });
        ctx.restore();
      }
    }
  }

  // 3. Draw 2.5D Floating Basic Block Glass Cards
  for (let i = 0; i < n; i++) {
    const o = i * 16;
    const p = pos[i];
    const phi = blks[o + 5];
    const hdr = blks[o + 14];
    const idom = blks[o + 3];
    const rpo = blks[o + 11];
    const focus = cfgFocusSprings[i].x;
    const isHov = i === hovBlk;
    const isUpstreamDom = hovBlk >= 0 && i !== hovBlk && Boolean(domChainMask & (1 << i));
    const isDownstream = hovBlk >= 0 && i !== hovBlk && (Boolean(succMask & (1 << i)) || Boolean(dfMask & (1 << i)));

    const bx = p.cx - bw * 0.5;
    const by = p.cy - bh * 0.5 - (isHov ? 2.5 : 0);

    hitRegions.push({ id: `cfg:${i}`, x: bx, y: by, w: bw, h: bh });
    snapCandidates.push({ x: p.cx, y: p.cy, label: `${names[i]} · idom=B${idom} · RPO#${rpo}` });

    ctx.save();
    ctx.globalAlpha = focus;

    // 2.5D elevation shadow
    ctx.shadowColor = isHov ? "rgba(255, 190, 85, 0.32)"
      : isUpstreamDom ? "rgba(255, 190, 85, 0.22)"
      : isDownstream ? "rgba(77, 226, 255, 0.24)"
      : "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = isHov ? 26 : (isUpstreamDom || isDownstream ? 18 : 16);
    ctx.shadowOffsetY = isHov ? 8 : 5;

    roundRect(bx, by, bw, bh, 12);
    const cardGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
    if (isHov) {
      cardGrad.addColorStop(0, "#1d2230");
      cardGrad.addColorStop(1, "#10141f");
    } else if (hdr === 1) {
      cardGrad.addColorStop(0, "#231713");
      cardGrad.addColorStop(1, "#120d0c");
    } else if (hdr === 2) {
      cardGrad.addColorStop(0, "#231d11");
      cardGrad.addColorStop(1, "#12100b");
    } else {
      cardGrad.addColorStop(0, "#151a26");
      cardGrad.addColorStop(1, "#0b0e16");
    }
    ctx.fillStyle = cardGrad;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Border & luminous top specular rim
    const borderCol = isHov ? PAL.gold
      : isUpstreamDom ? "rgba(255, 190, 85, 0.78)"
      : isDownstream ? "rgba(77, 226, 255, 0.78)"
      : hdr === 1 ? "rgba(255, 94, 26, 0.65)"
      : hdr === 2 ? "rgba(255, 190, 85, 0.60)"
      : phi ? "rgba(68, 229, 160, 0.52)"
      : "rgba(255, 255, 255, 0.14)";
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = isHov || isUpstreamDom || isDownstream ? 1.8 : 1.1;
    ctx.stroke();

    // Top specular highlight line
    const spec = ctx.createLinearGradient(bx + 10, by, bx + bw - 10, by);
    spec.addColorStop(0, "rgba(255,255,255,0)");
    spec.addColorStop(0.5, isHov ? "rgba(255,220,145,0.75)" : isDownstream ? "rgba(120,238,255,0.55)" : "rgba(255,255,255,0.22)");
    spec.addColorStop(1, "rgba(255,255,255,0)");
    ctx.strokeStyle = spec;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx + 12, by + 0.7);
    ctx.lineTo(bx + bw - 12, by + 0.7);
    ctx.stroke();

    // Focus role micro-tag
    if (isUpstreamDom || isDownstream) {
      const role = isUpstreamDom ? "DOM" : (dfMask & (1 << i)) ? "DF / USE" : "SUCC";
      const rc = isUpstreamDom ? PAL.gold : PAL.cyan;
      drawPill(bx + bw - 48, by - 9, role, {
        bg: "rgba(7,10,16,0.92)", border: hexAlpha(rc, 0.7), color: rc, h: 16, padX: 6, font: `600 8px ${FONT_MONO}`,
      });
    }

    // Card typography
    ctx.fillStyle = PAL.ink;
    ctx.font = `600 12px ${FONT_SANS}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(names[i] || `B${i}`, bx + 12, by + 22);

    ctx.fillStyle = PAL.muted;
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillText(`RPO #${rpo}`, bx + bw - 12, by + 21);

    // Subtle hairline inside card
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.beginPath();
    ctx.moveTo(bx + 10, by + 30.5);
    ctx.lineTo(bx + bw - 10, by + 30.5);
    ctx.stroke();

    // Bottom metadata: Minimal φ-node pill or idom + live set
    ctx.textAlign = "left";
    if (phi) {
      drawPill(bx + 10, by + 37, `φ(${maskVars(phi)})`, {
        bg: "rgba(68, 229, 160, 0.14)", border: "rgba(68, 229, 160, 0.48)", color: PAL.emerald, h: 19, padX: 7, font: `600 9.5px ${FONT_MONO}`,
      });
    } else {
      ctx.fillStyle = PAL.muted;
      ctx.font = `500 9.5px ${FONT_MONO}`;
      ctx.fillText(i === 0 ? "ENTRY ROOT" : `idom → B${idom}`, bx + 12, by + 50);
    }

    ctx.textAlign = "right";
    ctx.fillStyle = hdr === 1 ? "#ff8c5a" : (hdr === 2 ? PAL.gold : "rgba(180,196,218,0.68)");
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.fillText(hdr === 1 ? "LOOP HDR" : (hdr === 2 ? "IRRED" : `def{${maskVars(blks[o + 8])}}`), bx + bw - 12, by + 50);
    ctx.restore();
  }

  // Minimal legend tucked cleanly at bottom of graph glass well
  ctx.save();
  ctx.font = `500 9.5px ${FONT_MONO}`;
  ctx.textAlign = "left";
  const ly = gy + gh - 12;
  ctx.fillStyle = "rgba(180,198,224,0.72)"; ctx.fillText("→ CFG EDGE", gx + 16, ly);
  ctx.fillStyle = PAL.accent; ctx.fillText("→ LOOP BACK-EDGE", gx + 104, ly);
  ctx.fillStyle = PAL.emerald; ctx.fillText("┄ DOM TREE / φ", gx + 234, ly);
  if (hovBlk >= 0) {
    ctx.fillStyle = PAL.gold;
    ctx.textAlign = "right";
    ctx.fillText(`FOCUS: B${hovBlk} · DOM={${maskBlks(domChainMask, n)}} · DF={${maskBlks(dfMask, n)}}`, gx + graphW - 16, ly);
  }
  ctx.restore();

  // 4. Right Editorial Inspector Rail: Dominance Frontiers & Liveness Table
  if (!compact && sideW > 220) {
    const rx = gx + graphW + gap;
    drawGlassWell(ctx, rx, gy, sideW, gh, 16, PAL);

    ctx.save();
    ctx.fillStyle = PAL.ink;
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.fillText("DOMINANCE · FRONTIERS · LIVENESS", rx + 16, gy + 24);
    ctx.fillStyle = PAL.cyan;
    ctx.font = `500 9.5px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillText(`DEPTH ${u[G.CFG_DOM_DEPTH]} · MAX LIVE ${u[G.CFG_MAX_LIVE]}`, rx + sideW - 16, gy + 24);

    // Table headers
    const headY = gy + 44;
    ctx.textAlign = "left";
    ctx.fillStyle = PAL.muted;
    ctx.font = `600 9px ${FONT_MONO}`;
    const cBlk = rx + 16;
    const cDom = rx + 58;
    const cDf = rx + 106;
    const cPhi = rx + 178;
    const cLive = rx + 248;
    ctx.fillText("BLK", cBlk, headY);
    ctx.fillText("IDOM", cDom, headY);
    ctx.fillText("DF(B)", cDf, headY);
    ctx.fillText("φ-VARS", cPhi, headY);
    if (sideW > 320) ctx.fillText("LIVE IN → OUT", cLive, headY);

    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.beginPath();
    ctx.moveTo(rx + 14, headY + 8.5);
    ctx.lineTo(rx + sideW - 14, headY + 8.5);
    ctx.stroke();

    const availH = gh - 74;
    const rowH = Math.min(64, Math.floor(availH / Math.max(5, n)));
    for (let i = 0; i < n; i++) {
      const o = i * 16;
      const ry = headY + 16 + i * rowH;
      const focus = cfgFocusSprings[i].x;
      const isHov = i === hovBlk;
      const idom = blks[o + 3], df = blks[o + 4], phi = blks[o + 5];
      const lin = blks[o + 6], lout = blks[o + 7], defs = blks[o + 8], uses = blks[o + 9];

      hitRegions.push({ id: `cfg:${i}`, x: rx + 10, y: ry, w: sideW - 20, h: rowH - 6 });

      ctx.save();
      ctx.globalAlpha = Math.max(0.28, focus);
      roundRect(rx + 12, ry, sideW - 24, rowH - 7, 10);
      ctx.fillStyle = isHov ? "rgba(255, 190, 85, 0.12)" : (i % 2 === 0 ? "rgba(255,255,255,0.025)" : "rgba(255,255,255,0.012)");
      ctx.fill();
      ctx.strokeStyle = isHov ? "rgba(255, 190, 85, 0.55)" : (phi ? "rgba(68, 229, 160, 0.24)" : "rgba(255,255,255,0.06)");
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = isHov ? PAL.gold : PAL.ink;
      ctx.font = `600 10.5px ${FONT_MONO}`;
      ctx.fillText(`B${i}`, cBlk, ry + 19);

      ctx.fillStyle = PAL.cyan;
      ctx.font = `500 10px ${FONT_MONO}`;
      ctx.fillText(`B${idom}`, cDom, ry + 19);

      ctx.fillStyle = df ? PAL.gold : PAL.muted;
      ctx.fillText(maskBlks(df, n), cDf, ry + 19);

      ctx.fillStyle = phi ? PAL.emerald : PAL.muted;
      ctx.fillText(maskVars(phi), cPhi, ry + 19);

      if (sideW > 320) {
        ctx.fillStyle = "rgba(230,238,248,0.84)";
        ctx.fillText(`${maskVars(lin)} → ${maskVars(lout)}`, cLive, ry + 19);
      }

      if (rowH >= 48) {
        ctx.fillStyle = PAL.muted;
        ctx.font = `500 9px ${FONT_MONO}`;
        ctx.fillText(`def={${maskVars(defs)}}  use={${maskVars(uses)}}  dom={${maskBlks(domBits[i], n)}}`, cBlk, ry + 36);
      }
      ctx.restore();
    }

    // Balanced editorial summary footer at bottom of dominance rail
    const footY = gy + gh - 96;
    if (headY + 16 + n * rowH < footY - 8) {
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.beginPath();
      ctx.moveTo(rx + 14, footY);
      ctx.lineTo(rx + sideW - 14, footY);
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.font = `600 9px ${FONT_MONO}`;
      ctx.fillStyle = hovBlk >= 0 ? PAL.gold : PAL.cyan;
      ctx.fillText(hovBlk >= 0 ? `INSPECTING ${names[hovBlk] || "B" + hovBlk}` : "SSA FORM INVARIANTS", rx + 16, footY + 18);

      ctx.font = `500 9.5px ${FONT_MONO}`;
      ctx.fillStyle = PAL.ink;
      if (hovBlk >= 0) {
        const ho = hovBlk * 16;
        ctx.fillText(`Dom Chain : {${maskBlks(domChainMask, n)}}  (depth ${blks[ho + 10]})`, rx + 16, footY + 37);
        ctx.fillStyle = PAL.cyan;
        ctx.fillText(`Frontier  : {${maskBlks(blks[ho + 4], n)}}  · Succ {${maskBlks(blks[ho + 2], n)}}`, rx + 16, footY + 54);
        ctx.fillStyle = PAL.emerald;
        ctx.fillText(`Minimal φ : {${maskVars(blks[ho + 5])}}  · Live {${maskVars(blks[ho + 6])}} → {${maskVars(blks[ho + 7])}}`, rx + 16, footY + 71);
      } else {
        const rpoOrder = Array.from({ length: n }, (_, k) => {
          const rpoIdx = blks[k * 16 + 11];
          return { k, rpoIdx };
        }).sort((a, b) => a.rpoIdx - b.rpoIdx).map((x) => `B${x.k}`).join(" → ");
        ctx.fillText(`RPO Order : ${rpoOrder}`, rx + 16, footY + 37);
        ctx.fillStyle = PAL.emerald;
        ctx.fillText(`IDF Fixpt : ${u[G.CFG_PHIS]} minimal φ-nodes · ${u[G.CFG_LOOPS]} natural loop(s)`, rx + 16, footY + 54);
        ctx.fillStyle = PAL.muted;
        ctx.fillText("Hover any block card to illuminate dom + DF cone", rx + 16, footY + 71);
      }
    }
    ctx.restore();
  }
}

// =========================================================================
// STAGE 1 — SSA OPTIMIZER PASSES (SCCP / GVN-CSE / ADCE / LICM + EQUIVALENCE)
// =========================================================================
function renderOptStage(dt, frame) {
  const u = gU32(), f = gF32();
  const ir = new Uint32Array(memory.buffer, optPtr, 24 * 8);
  const irI = new Int32Array(memory.buffer, optPtr, 24 * 8);
  const passStats = new Uint32Array(memory.buffer, optPtr + (1440 - 1024) * 4, 8);
  const eq = new Int32Array(memory.buffer, optPtr + (1472 - 1024) * 4, 32);
  const eqU = new Uint32Array(memory.buffer, optPtr + (1472 - 1024) * 4, 32);
  const n = 19;

  const compact = frame.w < 780;
  const leftW = compact ? frame.w : frame.w * 0.60;
  const gap = compact ? 0 : 26;
  const rightW = compact ? 0 : frame.w - leftW - gap;

  drawWorldHeader(
    frame.x, frame.y, frame.w,
    "STAGE 02 · SPARSE CONDITIONAL CONSTANT PROPAGATION · GVN/CSE · ADCE · LICM",
    "SSA Dataflow Pass Pipeline & Bit-Exact Equivalence Oracle",
    `${u[G.OPT_BEFORE]} → ${u[G.OPT_AFTER]} OPS (-${f[G.OPT_RED_PCT].toFixed(1)}%) · ${u[G.OPT_EQUIV] ? "8/8 EQUIV" : "FAIL"}`
  );

  const gx = frame.x;
  const gy = frame.y + 44;
  const gh = frame.h - 44;

  // Build operand graph for focus-cone illumination
  const hovOp = hoveredId && hoveredId.startsWith("opt:") ? Number(hoveredId.slice(4)) : -1;
  const upstreamSet = new Set();
  const downstreamSet = new Set();
  if (hovOp >= 0) {
    // Walk upstream operands recursively
    const stack = [hovOp];
    while (stack.length) {
      const cur = stack.pop();
      const o = cur * 8, op = ir[o];
      if (op >= 2) {
        const a = ir[o + 1];
        if (!upstreamSet.has(a) && a < n) { upstreamSet.add(a); stack.push(a); }
        if (op !== 6) {
          const c = ir[o + 2];
          if (!upstreamSet.has(c) && c < n) { upstreamSet.add(c); stack.push(c); }
        }
      }
    }
    // Walk downstream uses
    const q = [hovOp];
    while (q.length) {
      const cur = q.shift();
      for (let i = 0; i < n; i++) {
        const o = i * 8, op = ir[o];
        if (op >= 2 && (ir[o + 1] === cur || (op !== 6 && ir[o + 2] === cur))) {
          if (!downstreamSet.has(i)) { downstreamSet.add(i); q.push(i); }
        }
      }
    }
  }

  for (let i = 0; i < n; i++) {
    const o = i * 8;
    const alive = ir[o + 5] !== 0;
    const hoisted = Boolean(ir[o + 6] & 16);
    optAliveSprings[i].retarget(alive ? 1.0 : 0.44, reducedMotion);
    optAliveSprings[i].step(dt);
    optHoistSprings[i].retarget(hoisted ? 1.0 : 0.0, reducedMotion);
    optHoistSprings[i].step(dt);

    let focus = 1.0;
    if (hovOp >= 0) {
      if (i === hovOp || upstreamSet.has(i) || downstreamSet.has(i)) focus = 1.0;
      else focus = 0.20;
    }
    optFocusSprings[i].retarget(focus, reducedMotion);
    optFocusSprings[i].step(dt);
  }

  // Left Glass Blueprint: SSA Instruction Stream with curved Def-Use Rails
  drawGlassWell(ctx, gx, gy, leftW, gh, 16, PAL, hovOp >= 0 ? "rgba(77,226,255,0.34)" : null);

  const railW = Math.min(118, leftW * 0.22);
  const loopGap = 14;
  const rowTop = gy + 36;
  const rowH = Math.max(15, (gh - 54 - loopGap) / n);
  const rowY = (idx) => rowTop + idx * rowH + (idx >= 13 ? loopGap : 0);
  const codeX = gx + railW;
  const codeW = leftW - railW - 14;

  // Sub-header inside stream
  ctx.save();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.fillText("DEF-USE RAILS", gx + 14, gy + 22);
  ctx.fillText("SSA INSTRUCTION STREAM (v00..v18)", codeX + 6, gy + 22);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.gold;
  ctx.fillText(`PASS HITS: SCCP ${passStats[1]} · GVN ${passStats[3]} · ADCE ${passStats[5]} · LICM ${passStats[7]}`, gx + leftW - 16, gy + 22);
  ctx.restore();

  // Loop body region highlight bracket (v13..v17 originally in loop) with clean separation above v13
  const loopY0 = rowY(13) - 3;
  const loopY1 = rowY(18) - 2;
  ctx.save();
  roundRect(codeX - 4, loopY0, codeW + 8, loopY1 - loopY0, 8);
  ctx.fillStyle = "rgba(255, 94, 26, 0.048)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 94, 26, 0.24)";
  ctx.setLineDash([4, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `600 8.5px ${FONT_MONO}`;
  ctx.fillStyle = "rgba(255, 146, 86, 0.92)";
  ctx.textAlign = "left";
  ctx.fillText("HOT LOOP BODY ×16 (LICM CANDIDATE REGION)", codeX + 4, loopY0 - 4);
  ctx.restore();

  // Draw curved Def-Use Bezier rails on the left margin
  for (let i = 0; i < n; i++) {
    const o = i * 8, op = ir[o];
    if (op < 2) continue;
    const deps = op === 6 ? [ir[o + 1]] : [ir[o + 1], ir[o + 2]];
    const y2 = rowY(i) + rowH * 0.5;
    const aliveA = optAliveSprings[i].x;

    for (let dIdx = 0; dIdx < deps.length; dIdx++) {
      const src = deps[dIdx];
      if (src >= n) continue;
      const y1 = rowY(src) + rowH * 0.5;
      const span = Math.abs(i - src);
      const laneX = codeX - 10 - Math.min(railW - 22, 10 + span * 4.6 + dIdx * 8);

      let edgeCol = "rgba(140, 158, 184, 0.28)";
      let edgeAlpha = aliveA * 0.65;
      let width = 1.0;
      let glow = 0;

      if (hovOp >= 0) {
        const isUp = (i === hovOp || upstreamSet.has(i)) && upstreamSet.has(src);
        const isDown = (src === hovOp || downstreamSet.has(src)) && downstreamSet.has(i);
        if (isUp) {
          edgeCol = PAL.gold; edgeAlpha = 0.96; width = 1.9; glow = 10;
        } else if (isDown) {
          edgeCol = PAL.cyan; edgeAlpha = 0.96; width = 1.9; glow = 10;
        } else {
          edgeAlpha = 0.06;
        }
      }

      ctx.save();
      ctx.globalAlpha = edgeAlpha;
      ctx.strokeStyle = edgeCol;
      ctx.lineWidth = width;
      if (glow > 0) { ctx.shadowColor = edgeCol; ctx.shadowBlur = glow; }
      ctx.beginPath();
      ctx.moveTo(codeX - 4, y1);
      ctx.bezierCurveTo(laneX, y1, laneX, y2, codeX - 4, y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Draw each SSA instruction strip with spring dissolve & LICM glide
  for (let i = 0; i < n; i++) {
    const o = i * 8;
    const op = ir[o], a = ir[o + 1], c = ir[o + 2];
    const origLoop = ir[o + 3], imm = irI[o + 4], alive = ir[o + 5] !== 0, flags = ir[o + 6], curLoop = ir[o + 7];
    const ry = rowY(i);
    const aliveA = optAliveSprings[i].x;
    const hoistX = optHoistSprings[i].x * -12;
    const focus = optFocusSprings[i].x;
    const effAlpha = Math.max(0.16, Math.min(1, aliveA * focus));
    const isHov = i === hovOp;
    const isUp = upstreamSet.has(i);
    const isDown = downstreamSet.has(i);

    const sx = codeX + hoistX;
    const sw = codeW - hoistX;
    hitRegions.push({ id: `opt:${i}`, x: sx, y: ry, w: sw, h: rowH - 1 });
    snapCandidates.push({ x: sx + 8, y: ry + rowH * 0.5, label: `v${String(i).padStart(2, "0")} · ${OPT_OPS[op]}` });

    const tag = (flags & 4) ? "GVN/CSE"
      : (flags & 8) ? "ADCE"
      : (flags & 2) ? (alive ? "SCCP FOLD" : "SCCP PRUNE")
      : (flags & 16) ? "LICM HOIST"
      : (curLoop ? "LOOP ×16" : "LIVE");
    const tagCol = !alive ? PAL.fault
      : (flags & 16) ? PAL.gold
      : (flags & 2) ? PAL.cyan
      : (curLoop ? PAL.accent : PAL.emerald);

    ctx.save();
    ctx.globalAlpha = effAlpha;
    roundRect(sx, ry + 1, sw, rowH - 3, 6);
    ctx.fillStyle = isHov ? "rgba(255, 190, 85, 0.16)"
      : isUp ? "rgba(255, 190, 85, 0.09)"
      : isDown ? "rgba(77, 226, 255, 0.09)"
      : !alive ? "rgba(255, 70, 102, 0.05)"
      : origLoop && !curLoop ? "rgba(255, 190, 85, 0.06)"
      : "rgba(255, 255, 255, 0.022)";
    ctx.fill();

    if (isHov || isUp || isDown) {
      ctx.strokeStyle = isHov || isUp ? "rgba(255, 190, 85, 0.65)" : "rgba(77, 226, 255, 0.65)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Left pin dot
    ctx.fillStyle = isHov ? PAL.gold : (isUp ? PAL.gold : isDown ? PAL.cyan : tagCol);
    ctx.beginPath();
    ctx.arc(sx + 7, ry + rowH * 0.5, isHov ? 3 : 2, 0, Math.PI * 2);
    ctx.fill();

    // Instruction text
    const rhs = op === 0 ? "PARAM x"
      : op === 1 ? `CONST ${imm}`
      : op === 6 ? `RET v${a}`
      : `${OPT_OPS[op]} v${a}, v${c}`;
    ctx.font = `${isHov ? 600 : 500} 10.5px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isHov ? "#ffffff" : (alive ? PAL.ink : "#b0bacb");
    const labelStr = `v${String(i).padStart(2, "0")} = ${rhs}`;
    ctx.fillText(labelStr, sx + 16, ry + rowH * 0.52);

    // Surgical dissolve strike-through when eliminated
    if (aliveA < 0.78) {
      const strikeW = ctx.measureText(labelStr).width * Math.min(1, (1 - aliveA) / 0.56);
      ctx.strokeStyle = "rgba(255, 88, 114, 0.78)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx + 16, ry + rowH * 0.52);
      ctx.lineTo(sx + 16 + Math.max(0, strikeW), ry + rowH * 0.52);
      ctx.stroke();
    }

    // Tag pill on right
    ctx.font = `600 8.5px ${FONT_MONO}`;
    const pillW = ctx.measureText(tag).width + 12;
    drawPill(sx + sw - pillW - 6, ry + Math.max(1.5, (rowH - 16) * 0.5), tag, {
      bg: hexAlpha(tagCol, 0.14), border: hexAlpha(tagCol, 0.42), color: tagCol, h: Math.min(16, rowH - 4), padX: 6,
      font: `600 8.5px ${FONT_MONO}`,
    });
    ctx.restore();
  }

  // Right Editorial Column: Kinetic Reduction Gauges + 8/8 Equivalence Oracle
  if (!compact && rightW > 220) {
    const rx = gx + leftW + gap;
    const topH = Math.min(200, gh * 0.36);
    const botY = gy + topH + 16;
    const botH = gh - topH - 16;

    // Top Well: Spring-animated static & dynamic reduction comparison
    drawGlassWell(ctx, rx, gy, rightW, topH, 16, PAL, "rgba(255, 190, 85, 0.28)");
    const staticRatio = u[G.OPT_AFTER] / Math.max(1, u[G.OPT_BEFORE]);
    const stepRatio = u[G.OPT_ASTEPS] / Math.max(1, u[G.OPT_BSTEPS]);
    optBarSprings[0].retarget(staticRatio, reducedMotion);
    optBarSprings[1].retarget(stepRatio, reducedMotion);
    const sr0 = optBarSprings[0].step(dt);
    const sr1 = optBarSprings[1].step(dt);

    ctx.save();
    ctx.fillStyle = PAL.ink;
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.fillText("OPTIMIZATION YIELD", rx + 16, gy + 24);
    ctx.fillStyle = PAL.emerald;
    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillText(`-${f[G.OPT_STEP_PCT].toFixed(1)}% DYNAMIC`, rx + rightW - 16, gy + 24);

    const metrics = [
      { k: "STATIC IR OPS", before: u[G.OPT_BEFORE], after: u[G.OPT_AFTER], ratio: sr0, col: PAL.accent, pct: f[G.OPT_RED_PCT] },
      { k: "DYNAMIC STEPS (8×)", before: u[G.OPT_BSTEPS], after: u[G.OPT_ASTEPS], ratio: sr1, col: PAL.emerald, pct: f[G.OPT_STEP_PCT] },
    ];
    for (let m = 0; m < 2; m++) {
      const my = gy + 48 + m * 68;
      const bw = rightW - 32;
      const item = metrics[m];
      ctx.textAlign = "left";
      ctx.fillStyle = PAL.muted;
      ctx.font = `600 9.5px ${FONT_MONO}`;
      ctx.fillText(item.k, rx + 16, my);
      ctx.textAlign = "right";
      ctx.fillStyle = PAL.ink;
      ctx.fillText(`${item.before} → ${item.after}  (-${item.pct.toFixed(1)}%)`, rx + rightW - 16, my);

      // Baseline track
      roundRect(rx + 16, my + 8, bw, 10, 5);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fill();

      // Optimized phosphor bar
      const fillW = Math.max(10, bw * Math.max(0.03, Math.min(1, item.ratio)));
      roundRect(rx + 16, my + 24, bw, 14, 7);
      ctx.fillStyle = "rgba(255,255,255,0.04)";
      ctx.fill();
      roundRect(rx + 16, my + 24, fillW, 14, 7);
      const bg = ctx.createLinearGradient(rx + 16, my + 24, rx + 16 + fillW, my + 24);
      bg.addColorStop(0, hexAlpha(item.col, 0.55));
      bg.addColorStop(1, item.col);
      ctx.fillStyle = bg;
      ctx.shadowColor = item.col;
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();

    // Bottom Well: 8/8 Bit-Exact Equivalence Oracle
    drawGlassWell(ctx, rx, botY, rightW, botH, 16, PAL, u[G.OPT_EQUIV] ? "rgba(68,229,160,0.34)" : "rgba(255,70,102,0.55)");
    ctx.save();
    ctx.fillStyle = PAL.ink;
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.fillText("EQUIVALENCE ORACLE (8 INPUTS)", rx + 16, botY + 24);
    ctx.textAlign = "right";
    ctx.fillStyle = u[G.OPT_EQUIV] ? PAL.emerald : PAL.fault;
    ctx.fillText(u[G.OPT_EQUIV] ? "100% BIT-EXACT" : "MISMATCH", rx + rightW - 16, botY + 24);

    const erH = Math.floor((botH - 42) / 8);
    for (let i = 0; i < 8; i++) {
      const xv = eq[i * 4], ob = eq[i * 4 + 1], oa = eq[i * 4 + 2], sp = eqU[i * 4 + 3];
      const sb = sp >>> 16, sa = sp & 0xFFFF;
      const ry = botY + 34 + i * erH;
      const ok = ob === oa;

      roundRect(rx + 12, ry, rightW - 24, erH - 4, 7);
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.028)" : "rgba(255,255,255,0.012)";
      ctx.fill();

      ctx.font = `500 10px ${FONT_MONO}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = PAL.cyan;
      ctx.fillText(`x=${String(xv).padStart(2, " ")}`, rx + 20, ry + (erH - 4) * 0.52);

      ctx.fillStyle = PAL.ink;
      ctx.fillText(`${ob} == ${oa}`, rx + 68, ry + (erH - 4) * 0.52);

      ctx.textAlign = "right";
      ctx.fillStyle = PAL.muted;
      ctx.fillText(`${sb}→${sa}c`, rx + rightW - 58, ry + (erH - 4) * 0.52);

      ctx.fillStyle = ok ? PAL.emerald : PAL.fault;
      ctx.font = `600 9.5px ${FONT_MONO}`;
      ctx.fillText(ok ? "EQ ✓" : "ERR", rx + rightW - 20, ry + (erH - 4) * 0.52);
    }
    ctx.restore();
  }
}

// =========================================================================
// STAGE 2 — REGISTER ALLOCATOR (PRESSURE SCOPE + SWIMLANES + INTERFERENCE)
// =========================================================================
function renderRegAllocStage(dt, frame) {
  const u = gU32();
  const ints = new Uint32Array(memory.buffer, raPtr, 12 * 12);
  const press = new Uint32Array(memory.buffer, raPtr + (2320 - 2048) * 4, 32);
  const k = u[G.REG_K];
  const n = 12;

  const compact = frame.w < 820;
  const mainW = compact ? frame.w : frame.w * 0.72;
  const gap = compact ? 0 : 22;
  const ringW = compact ? 0 : frame.w - mainW - gap;

  drawWorldHeader(
    frame.x, frame.y, frame.w,
    "STAGE 03 · LINEAR SCAN vs CHAITIN-BRIGGS GRAPH COLORING & COALESCING",
    `Register Allocation Studio — K = ${k} Physical Registers`,
    `LS ${u[G.RA_LS_SP]} SPILLS · GC ${u[G.RA_GC_SP]} SPILLS · ${u[G.RA_COAL]}/3 COALESCED`
  );

  const gx = frame.x;
  const gy = frame.y + 44;
  const gh = frame.h - 44;

  // Step playhead spring
  const playT = raPlayhead.step(dt);
  const playSlot = Math.max(0, Math.min(31, Math.round(playT)));

  // Hover focus-cone: hovered interval + interfering neighbors + coalesced partner
  const hovInt = hoveredId && hoveredId.startsWith("ra:") ? Number(hoveredId.slice(3)) : -1;
  const hovInterf = hovInt >= 0 ? ints[hovInt * 12 + 6] : 0;
  const hovPartner = hovInt >= 0 ? ints[hovInt * 12 + 7] : UNSET;

  for (let i = 0; i < n; i++) {
    let target = 1.0;
    if (hovInt >= 0) {
      if (i === hovInt || (hovInterf & (1 << i)) || i === hovPartner) target = 1.0;
      else target = 0.20;
    }
    raFocusSprings[i].retarget(target, reducedMotion);
    raFocusSprings[i].step(dt);
  }

  // Top Band: Register Pressure Phosphor Scope
  const scopeH = Math.min(138, gh * 0.25);
  const laneY = gy + scopeH + 14;
  const laneH = gh - scopeH - 14;
  const timelineX = gx + 62;
  const timelineW = mainW - 84;

  // Register scrub region covering both pressure scope and swimlanes
  scrubRegions.ra = { x: timelineX, y: gy + 16, w: timelineW, h: gh - 24 };

  drawGlassWell(ctx, gx, gy, mainW, scopeH, 16, PAL, "rgba(77, 226, 255, 0.28)");
  const plotY = gy + 28;
  const plotH = scopeH - 42;
  drawPrecisionGraticule(ctx, timelineX, plotY, timelineW, plotH, 8, 4);

  const maxY = Math.max(8, u[G.RA_MAXP] + 1);
  const kLineY = plotY + plotH - (k / maxY) * plotH;

  // Crimson spill hazard zone above K
  ctx.save();
  const hazGrad = ctx.createLinearGradient(0, plotY, 0, kLineY);
  hazGrad.addColorStop(0, "rgba(255, 70, 102, 0.20)");
  hazGrad.addColorStop(1, "rgba(255, 70, 102, 0.03)");
  ctx.fillStyle = hazGrad;
  ctx.fillRect(timelineX, plotY, timelineW, Math.max(0, kLineY - plotY));

  // K Budget Threshold Line
  ctx.strokeStyle = "rgba(255, 190, 85, 0.78)";
  ctx.lineWidth = 1.25;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(timelineX, kLineY);
  ctx.lineTo(timelineX + timelineW, kLineY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = PAL.gold;
  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.fillText(`K=${k}`, timelineX - 8, kLineY + 3);

  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.fillText("PRESSURE P(t)", gx + 14, gy + 18);
  const curP = press[playSlot] || 0;
  ctx.textAlign = "right";
  ctx.fillStyle = curP > k ? PAL.fault : PAL.cyan;
  ctx.fillText(`t=${playSlot} · LIVE=${curP} / K=${k}${curP > k ? " · SPILL PRESSURE" : " · FIT"}`, gx + mainW - 16, gy + 18);
  ctx.restore();

  // Phosphor Pressure Trace
  const pts = [];
  for (let t = 0; t < 32; t++) {
    const px = timelineX + (t / 31) * timelineW;
    const py = plotY + plotH - (press[t] / maxY) * plotH;
    pts.push([px, py]);
  }
  drawPhosphorTrace(ctx, pts, {
    color: curP > k ? "#ff5a72" : "#4de2ff",
    coreColor: "#ffffff",
    width: 2.0,
    bloom: 14,
    fillBottomY: plotY + plotH,
  });

  // Main Band: Dual Allocator Swimlanes (Linear Scan top / Chaitin-Briggs bottom)
  drawGlassWell(ctx, gx, laneY, mainW, laneH, 16, PAL, hovInt >= 0 ? "rgba(255,190,85,0.34)" : null);

  ctx.save();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.fillText("LIVE INTERVAL SWIMLANES (TOP = LINEAR SCAN · BOTTOM = CHAITIN-BRIGGS)", gx + 16, laneY + 20);
  ctx.restore();

  const rowsTop = laneY + 32;
  const rowsBot = laneY + laneH - 24;
  const rowH = (rowsBot - rowsTop) / n;

  // Vertical time ticks (0, 8, 16, 24, 31)
  ctx.save();
  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.textAlign = "center";
  for (const tick of [0, 4, 8, 12, 16, 20, 24, 28, 31]) {
    const tx = timelineX + (tick / 31) * timelineW;
    ctx.strokeStyle = "rgba(255,255,255,0.055)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tx + 0.5, rowsTop - 4);
    ctx.lineTo(tx + 0.5, rowsBot);
    ctx.stroke();
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`t${tick}`, tx, laneY + laneH - 8);
  }
  ctx.restore();

  // Draw coalesced move partner arcs behind swimlanes
  for (let i = 0; i < n; i++) {
    const o = i * 12;
    const partner = ints[o + 7];
    const coal = ints[o + 8];
    if (partner < n && i < partner) {
      const en1 = ints[o + 2], st2 = ints[partner * 12 + 1];
      const x1 = timelineX + (en1 / 31) * timelineW;
      const y1 = rowsTop + (i + 0.5) * rowH;
      const x2 = timelineX + (st2 / 31) * timelineW;
      const y2 = rowsTop + (partner + 0.5) * rowH;
      const focus = Math.min(raFocusSprings[i].x, raFocusSprings[partner].x);
      ctx.save();
      ctx.globalAlpha = coal ? focus * 0.78 : focus * 0.25;
      ctx.strokeStyle = coal ? PAL.emerald : PAL.muted;
      ctx.lineWidth = coal ? 1.5 : 1;
      ctx.setLineDash(coal ? [] : [3, 4]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.bezierCurveTo(x1 + 24, y1, x2 - 24, y2, x2, y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Draw 12 interval swimlanes
  for (let i = 0; i < n; i++) {
    const o = i * 12;
    const st = ints[o + 1], en = ints[o + 2], w100 = ints[o + 3];
    const ls = ints[o + 4], gc = ints[o + 5], coal = ints[o + 8], deg = ints[o + 9];
    const ry = rowsTop + i * rowH;
    const focus = raFocusSprings[i].x;
    const isHov = i === hovInt;
    const isPartner = i === hovPartner;
    const activeAtPlayhead = playSlot >= st && playSlot < en;

    const bx = timelineX + (st / 31) * timelineW;
    const bw = Math.max(16, ((en - st) / 31) * timelineW);
    const barH = Math.max(12, rowH - 6);
    const halfH = Math.floor((barH - 2) * 0.5);

    hitRegions.push({ id: `ra:${i}`, x: gx + 10, y: ry, w: mainW - 20, h: rowH });
    snapCandidates.push({
      x: bx + bw * 0.5,
      y: ry + rowH * 0.5,
      label: `v${String(i).padStart(2, "0")} [${st}..${en}] deg=${deg} w=${w100} LS:${ls < k ? "R" + ls : "SP"} GC:${gc < k ? "R" + gc : "SP"}`,
    });

    ctx.save();
    ctx.globalAlpha = focus;

    // Subtle row track highlight when hovered or active at playhead
    if (isHov || activeAtPlayhead) {
      roundRect(timelineX - 4, ry + 1, timelineW + 8, rowH - 2, 6);
      ctx.fillStyle = isHov ? "rgba(255, 190, 85, 0.08)" : "rgba(77, 226, 255, 0.035)";
      ctx.fill();
    }

    // Left virtual register label
    ctx.font = `${isHov || activeAtPlayhead ? 600 : 500} 10px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isHov ? PAL.gold : (coal ? PAL.emerald : (activeAtPlayhead ? PAL.ink : PAL.muted));
    ctx.fillText(`v${String(i).padStart(2, "0")}${coal ? "✦" : ""}`, gx + 16, ry + rowH * 0.5);

    const lsCol = ls < k ? REG_COLS[ls % 6] : PAL.fault;
    const gcCol = gc < k ? REG_COLS[gc % 6] : PAL.fault;

    // Linear Scan upper capsule
    roundRect(bx, ry + 2.5, bw, halfH, 4);
    ctx.fillStyle = hexAlpha(lsCol, activeAtPlayhead || isHov ? 0.92 : 0.72);
    if (isHov || isPartner) { ctx.shadowColor = isHov ? PAL.gold : PAL.emerald; ctx.shadowBlur = 10; }
    ctx.fill();
    ctx.shadowBlur = 0;

    // Chaitin-Briggs lower capsule
    roundRect(bx, ry + 4.5 + halfH, bw, halfH, 4);
    ctx.fillStyle = hexAlpha(gcCol, activeAtPlayhead || isHov ? 0.92 : 0.72);
    ctx.fill();

    // Outer focus rim around pair
    if (isHov || isPartner) {
      roundRect(bx - 1.5, ry + 1, bw + 3, barH + 3, 5);
      ctx.strokeStyle = isHov ? PAL.gold : PAL.emerald;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Crisp register labels inside capsules
    if (bw >= 28 && halfH >= 7) {
      ctx.font = `700 ${Math.min(9, halfH - 1)}px ${FONT_MONO}`;
      ctx.fillStyle = "#080b10";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(ls < k ? `R${ls}` : "SP", bx + 5, ry + 2.5 + halfH * 0.55);
      ctx.fillText(gc < k ? `R${gc}` : "SP", bx + 5, ry + 4.5 + halfH * 1.55);
    }
    ctx.restore();
  }

  // Glowing Magnetic Playhead Beam across BOTH Pressure Scope and Swimlanes
  const phX = timelineX + (Math.max(0, Math.min(31, playT)) / 31) * timelineW;
  ctx.save();
  ctx.strokeStyle = PAL.gold;
  ctx.lineWidth = 1.6;
  ctx.shadowColor = PAL.gold;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(phX, plotY - 4);
  ctx.lineTo(phX, rowsBot + 2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Top draggable playhead diamond handle
  ctx.fillStyle = PAL.gold;
  ctx.beginPath();
  ctx.moveTo(phX, plotY - 12);
  ctx.lineTo(phX + 6, plotY - 5);
  ctx.lineTo(phX, plotY + 1);
  ctx.lineTo(phX - 6, plotY - 5);
  ctx.closePath();
  ctx.fill();

  // Clean magnetic pill positioned in the gutter between scope and swimlanes (never collides with header text!)
  drawPill(Math.min(timelineX + timelineW - 76, Math.max(timelineX, phX - 34)), gy + scopeH - 3, `t=${playSlot} · P=${curP}`, {
    bg: "rgba(12, 15, 22, 0.94)", border: "rgba(255, 190, 85, 0.72)", color: PAL.gold, h: 18, padX: 8, font: `600 9px ${FONT_MONO}`,
  });
  ctx.restore();

  // Right Panel: Chaitin-Briggs Interference Chord Ring
  if (!compact && ringW > 200) {
    const rx = gx + mainW + gap;
    drawGlassWell(ctx, rx, gy, ringW, gh, 16, PAL, hovInt >= 0 ? "rgba(77,226,255,0.34)" : null);

    ctx.save();
    ctx.fillStyle = PAL.ink;
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.fillText("INTERFERENCE GRAPH", rx + 16, gy + 24);
    ctx.fillStyle = PAL.muted;
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.fillText("CHAITIN-BRIGGS COLORING", rx + 16, gy + 38);

    const cx = rx + ringW * 0.5;
    const cy = gy + gh * 0.44;
    const rad = Math.min(ringW * 0.36, gh * 0.27);

    const nodes = [];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * 0.5 + (i / n) * Math.PI * 2;
      nodes.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad });
    }

    // Interference edges
    for (let i = 0; i < n; i++) {
      const im = ints[i * 12 + 6];
      for (let j = i + 1; j < n; j++) {
        if (!(im & (1 << j))) continue;
        const focused = hovInt === i || hovInt === j;
        const alpha = hovInt < 0 ? 0.22 : (focused ? 0.90 : 0.05);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = focused ? PAL.cyan : "rgba(180, 198, 224, 0.65)";
        ctx.lineWidth = focused ? 1.7 : 0.9;
        if (focused) { ctx.shadowColor = PAL.cyan; ctx.shadowBlur = 8; }
        ctx.beginPath();
        ctx.moveTo(nodes[i].x, nodes[i].y);
        ctx.quadraticCurveTo(cx, cy, nodes[j].x, nodes[j].y);
        ctx.stroke();
        ctx.restore();
      }
      // Coalesced dashed emerald chord
      const mp = ints[i * 12 + 7];
      if (mp < n && i < mp && ints[i * 12 + 8]) {
        const focused = hovInt < 0 || hovInt === i || hovInt === mp;
        ctx.save();
        ctx.globalAlpha = focused ? 0.85 : 0.14;
        ctx.strokeStyle = PAL.emerald;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(nodes[i].x, nodes[i].y);
        ctx.lineTo(nodes[mp].x, nodes[mp].y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Graph nodes
    for (let i = 0; i < n; i++) {
      const gc = ints[i * 12 + 5];
      const focus = raFocusSprings[i].x;
      const isHov = i === hovInt;
      const col = gc < k ? REG_COLS[gc % 6] : PAL.fault;
      const nd = nodes[i];

      hitRegions.push({ id: `ra:${i}`, x: nd.x - 16, y: nd.y - 16, w: 32, h: 32 });

      ctx.save();
      ctx.globalAlpha = focus;
      ctx.beginPath();
      ctx.arc(nd.x, nd.y, isHov ? 14 : 11.5, 0, Math.PI * 2);
      ctx.fillStyle = "#0a0e16";
      ctx.fill();
      ctx.strokeStyle = isHov ? PAL.gold : col;
      ctx.lineWidth = isHov ? 2.4 : 1.8;
      if (isHov) { ctx.shadowColor = PAL.gold; ctx.shadowBlur = 14; }
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = isHov ? "#ffffff" : col;
      ctx.font = `600 8.5px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`v${i}`, nd.x, nd.y + 0.5);
      ctx.restore();
    }

    // Register Legend & Spill Summary at bottom of ring card
    const legY = gy + gh - 122;
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.beginPath();
    ctx.moveTo(rx + 16, legY);
    ctx.lineTo(rx + ringW - 16, legY);
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText("REGISTER PALETTE", rx + 16, legY + 18);

    for (let r = 0; r < k; r++) {
      const colIdx = r % 4;
      const rowIdx = Math.floor(r / 4);
      const px = rx + 16 + colIdx * Math.floor((ringW - 32) / 4);
      const py = legY + 28 + rowIdx * 23;
      drawPill(px, py, `R${r}`, {
        bg: hexAlpha(REG_COLS[r], 0.16), border: hexAlpha(REG_COLS[r], 0.55), color: REG_COLS[r], h: 18, padX: 7,
      });
    }
    const spSlot = k;
    const spX = rx + 16 + (spSlot % 4) * Math.floor((ringW - 32) / 4);
    const spY = legY + 28 + Math.floor(spSlot / 4) * 23;
    drawPill(spX, spY, "SP", {
      bg: hexAlpha(PAL.fault, 0.16), border: hexAlpha(PAL.fault, 0.58), color: PAL.fault, h: 18, padX: 7,
    });

    // Bottom readout
    const infoY = gy + gh - 34;
    ctx.fillStyle = PAL.ink;
    ctx.font = `500 9.5px ${FONT_MONO}`;
    const focusInfo = hovInt >= 0
      ? `v${hovInt}: deg=${ints[hovInt * 12 + 9]} · LS ${ints[hovInt * 12 + 4] < k ? "R" + ints[hovInt * 12 + 4] : "SPILL"} · GC ${ints[hovInt * 12 + 5] < k ? "R" + ints[hovInt * 12 + 5] : "SPILL"}`
      : `Linear Scan: ${u[G.RA_LS_SP]} spills · Chaitin: ${u[G.RA_GC_SP]} spills`;
    ctx.fillText(focusInfo, rx + 16, infoY);
    ctx.fillStyle = PAL.emerald;
    ctx.fillText(`Coalesced move pairs: ${u[G.RA_COAL]} / 3`, rx + 16, infoY + 16);
    ctx.restore();
  }
}

// =========================================================================
// STAGE 3 — 2-WIDE SUPERSCALAR DAG SCHEDULER + LIVE REGISTER BYTECODE VM
// =========================================================================
function renderVmSchedStage(dt, frame) {
  const u = gU32(), iv = gI32(), f = gF32();
  const dag = new Uint32Array(memory.buffer, raPtr + (2240 - 2048) * 4, 10 * 8);
  const regs = new Int32Array(memory.buffer, vmPtr, 16);
  const prog = new Uint32Array(memory.buffer, vmPtr + 16 * 4, 32 * 4);
  const progI = new Int32Array(memory.buffer, vmPtr + 16 * 4, 32 * 4);
  const upvals = new Int32Array(memory.buffer, vmPtr + (3280 - 3072) * 4, 8);
  const traceU = new Uint32Array(memory.buffer, vmPtr + (3296 - 3072) * 4, 64);
  const traceI = new Int32Array(memory.buffer, vmPtr + (3296 - 3072) * 4, 64);

  const ninstr = u[G.VM_NINSTR];
  const pc = u[G.VM_PC];
  const maxC = Math.max(10, u[G.RA_SCH] + 1);

  // Detect register mutations for tactile phosphor flash
  for (let r = 0; r < 16; r++) {
    if (regs[r] !== vmPrevRegs[r]) {
      vmRegFlash[r] = 1.0;
      vmPrevRegs[r] = regs[r];
    } else {
      vmRegFlash[r] = Math.max(0, vmRegFlash[r] - dt * 2.4);
    }
  }
  vmPcSpring.retarget(pc, reducedMotion);
  const smoothPc = vmPcSpring.step(dt);

  const dagCyc = dagPlayhead.step(dt);
  const tracePos = vmTracePlayhead.step(dt);

  drawWorldHeader(
    frame.x, frame.y, frame.w,
    "STAGE 04 · 2-WIDE CRITICAL-PATH DAG SCHEDULER & REGISTER BYTECODE VM",
    VM_PROG_FULL[u[G.VM_PROG]] || "Bytecode VM",
    `R0 = ${iv[G.VM_RES]} · GAS ${u[G.VM_GAS]} · ${u[G.VM_HALT] ? "HALTED" : "LIVE"} · DAG ${f[G.RA_SPD].toFixed(2)}×`
  );

  const gx = frame.x;
  const gy = frame.y + 44;
  const gh = frame.h - 44;

  // 1. TOP BAND: 2-Wide Superscalar DAG Schedule with Focus-Cone Deps & Playhead
  const dagH = Math.min(162, gh * 0.29);
  drawGlassWell(ctx, gx, gy, frame.w, dagH, 16, PAL, "rgba(255, 190, 85, 0.30)");

  const sx = gx + 68;
  const sw = frame.w - 86;
  const pipeTop = gy + 32;
  const pipeGap = 10;
  const pipeH = Math.max(26, (dagH - 54 - pipeGap) * 0.5);

  scrubRegions.dag = { x: sx, y: gy + 16, w: sw, h: dagH - 22 };

  // Compute DAG hover focus-cone (upstream deps + downstream dependents)
  const hovDag = hoveredId && hoveredId.startsWith("dag:") ? Number(hoveredId.slice(4)) : -1;
  const dagUp = new Set();
  const dagDown = new Set();
  if (hovDag >= 0) {
    const stk = [hovDag];
    while (stk.length) {
      const cur = stk.pop();
      const dm = dag[cur * 8 + 3];
      for (let p = 0; p < 10; p++) {
        if ((dm & (1 << p)) && !dagUp.has(p)) { dagUp.add(p); stk.push(p); }
      }
    }
    const q = [hovDag];
    while (q.length) {
      const cur = q.shift();
      for (let c = 0; c < 10; c++) {
        if ((dag[c * 8 + 3] & (1 << cur)) && !dagDown.has(c)) { dagDown.add(c); q.push(c); }
      }
    }
  }
  for (let i = 0; i < 10; i++) {
    const target = hovDag < 0 ? 1.0 : (i === hovDag || dagUp.has(i) || dagDown.has(i) ? 1.0 : 0.20);
    dagFocusSprings[i].retarget(target, reducedMotion);
    dagFocusSprings[i].step(dt);
  }

  ctx.save();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.fillText(`2-WIDE SUPERSCALAR DAG SCHEDULE (${u[G.RA_SER]} SERIAL → ${u[G.RA_SCH]} CYCLES)`, gx + 16, gy + 20);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.gold;
  ctx.fillText(`CYCLE ${dagCyc.toFixed(1)} / ${u[G.RA_SCH]} · ${f[G.RA_SPD].toFixed(2)}× SPEEDUP`, gx + frame.w - 16, gy + 20);

  // Pipe swimlane beds & cycle ticks
  for (let p = 0; p < 2; p++) {
    const py = pipeTop + p * (pipeH + pipeGap);
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`PIPE ${p}`, gx + 16, py + pipeH * 0.5);
    roundRect(sx, py, sw, pipeH, 8);
    ctx.fillStyle = "rgba(255,255,255,0.024)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.stroke();
  }
  for (let c = 0; c <= maxC; c++) {
    const cx = sx + (c / maxC) * sw;
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.beginPath();
    ctx.moveTo(cx + 0.5, pipeTop);
    ctx.lineTo(cx + 0.5, pipeTop + pipeH * 2 + pipeGap);
    ctx.stroke();
    ctx.fillStyle = PAL.muted;
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText(`c${c}`, cx, gy + dagH - 8);
  }
  ctx.restore();

  // Compute non-overlapping pipelined DAG node rects (2 sub-tracks per pipe so pipelined 3-cycle ops never overlap!)
  const dagRects = [];
  const pipeTrackEnd = [
    [-1, -1],
    [-1, -1],
  ];
  const dagOrder = Array.from({ length: 10 }, (_, idx) => idx).sort((a, b) => dag[a * 8 + 6] - dag[b * 8 + 6]);
  const subTrackOf = new Array(10).fill(0);
  for (const idx of dagOrder) {
    const o = idx * 8, lat = dag[o + 2], cyc = dag[o + 6], pipe = dag[o + 7];
    if (cyc === UNSET) continue;
    const tracks = pipeTrackEnd[pipe & 1];
    const t = tracks[0] <= cyc ? 0 : (tracks[1] <= cyc ? 1 : (tracks[0] <= tracks[1] ? 0 : 1));
    subTrackOf[idx] = t;
    tracks[t] = cyc + lat;
  }

  for (let i = 0; i < 10; i++) {
    const o = i * 8, lat = dag[o + 2], cyc = dag[o + 6], pipe = dag[o + 7];
    if (cyc === UNSET) { dagRects.push(null); continue; }
    const subH = (pipeH - 10) * 0.5;
    const py = pipeTop + pipe * (pipeH + pipeGap) + 3 + subTrackOf[i] * (subH + 3);
    const bx = sx + (cyc / maxC) * sw + 2;
    const bw = Math.max(22, (lat / maxC) * sw - 4);
    const issueW = Math.max(16, (1 / maxC) * sw - 3);
    dagRects.push({ x: bx, y: py, w: bw, issueW, h: subH, cyc, lat, pipe, cp: dag[o + 4] });
  }

  // Draw DAG dependency Bezier edges
  for (let i = 0; i < 10; i++) {
    const r2 = dagRects[i];
    if (!r2) continue;
    const dm = dag[i * 8 + 3];
    for (let p = 0; p < 10; p++) {
      if (!(dm & (1 << p)) || !dagRects[p]) continue;
      const r1 = dagRects[p];
      const isUpEdge = hovDag >= 0 && (i === hovDag || dagUp.has(i)) && dagUp.has(p);
      const isDownEdge = hovDag >= 0 && (p === hovDag || dagDown.has(p)) && dagDown.has(i);
      const alpha = hovDag < 0 ? 0.24 : (isUpEdge || isDownEdge ? 0.95 : 0.05);
      const col = isUpEdge ? PAL.gold : (isDownEdge ? PAL.cyan : "rgba(180,198,224,0.6)");
      const x1 = r1.x + r1.w, y1 = r1.y + r1.h * 0.5;
      const x2 = r2.x, y2 = r2.y + r2.h * 0.5;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = col;
      ctx.lineWidth = isUpEdge || isDownEdge ? 1.8 : 1;
      if (isUpEdge || isDownEdge) { ctx.shadowColor = col; ctx.shadowBlur = 8; }
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.bezierCurveTo((x1 + x2) * 0.5, y1, (x1 + x2) * 0.5, y2, x2, y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Draw DAG scheduled instruction capsules
  for (let i = 0; i < 10; i++) {
    const r = dagRects[i];
    if (!r) continue;
    const focus = dagFocusSprings[i].x;
    const isHov = i === hovDag;
    const isUp = dagUp.has(i);
    const isDown = dagDown.has(i);
    const inFlight = dagCyc >= r.cyc && dagCyc < r.cyc + r.lat;
    const col = r.lat >= 3 ? PAL.accent : PAL.cyan;

    hitRegions.push({ id: `dag:${i}`, x: r.x, y: r.y, w: r.w, h: r.h });
    snapCandidates.push({
      x: r.x + r.w * 0.5, y: r.y + r.h * 0.5,
      label: `${DAG_NAMES[i]} · c${r.cyc}..c${r.cyc + r.lat} (lat=${r.lat}c, cp=${r.cp})`,
    });

    ctx.save();
    ctx.globalAlpha = focus;
    roundRect(r.x, r.y, r.w, r.h, 5);
    const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y);
    g.addColorStop(0, hexAlpha(col, inFlight || isHov ? 0.54 : 0.34));
    g.addColorStop(Math.min(1, r.issueW / r.w), hexAlpha(col, inFlight || isHov ? 0.36 : 0.22));
    g.addColorStop(1, hexAlpha(col, inFlight || isHov ? 0.18 : 0.09));
    ctx.fillStyle = g;
    ctx.fill();

    // Crisp 1-cycle issue head bar on left edge
    roundRect(r.x, r.y, Math.min(r.w, r.issueW), r.h, 5);
    ctx.fillStyle = hexAlpha(col, inFlight || isHov ? 0.34 : 0.20);
    ctx.fill();

    roundRect(r.x, r.y, r.w, r.h, 5);
    ctx.strokeStyle = isHov ? PAL.gold : (isUp ? PAL.gold : isDown ? PAL.cyan : inFlight ? "#ffffff" : hexAlpha(col, 0.72));
    ctx.lineWidth = isHov || inFlight ? 1.5 : 1.0;
    if (isHov || inFlight) { ctx.shadowColor = isHov ? PAL.gold : col; ctx.shadowBlur = 10; }
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = PAL.ink;
    ctx.font = `600 8.8px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const lbl = r.w > 78 ? `${DAG_NAMES[i]} · ${r.lat}c` : DAG_NAMES[i];
    ctx.fillText(lbl, r.x + 6, r.y + r.h * 0.54);
    ctx.restore();
  }

  // DAG Cycle Playhead Beam
  const dagPhX = sx + (Math.max(0, Math.min(maxC, dagCyc)) / maxC) * sw;
  ctx.save();
  ctx.strokeStyle = PAL.gold;
  ctx.lineWidth = 1.5;
  ctx.shadowColor = PAL.gold;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(dagPhX, pipeTop - 4);
  ctx.lineTo(dagPhX, pipeTop + pipeH * 2 + pipeGap + 4);
  ctx.stroke();
  ctx.restore();

  // 2. LOWER BAND: Register Bytecode VM (Disassembly | Register File | Execution Trace Scrubber)
  const vmY = gy + dagH + 16;
  const vmH = gh - dagH - 16;
  const narrow = frame.w < 840;
  const colGap = 16;
  const disW = narrow ? frame.w * 0.54 : frame.w * 0.36;
  const regW = narrow ? frame.w - disW - colGap : frame.w * 0.32;
  const trW = narrow ? 0 : frame.w - disW - regW - colGap * 2;

  // 2A. Bytecode Disassembly Well
  drawGlassWell(ctx, gx, vmY, disW, vmH, 16, PAL, "rgba(255, 94, 26, 0.28)");
  ctx.save();
  ctx.fillStyle = PAL.ink;
  ctx.font = `600 10.5px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.fillText("BYTECODE STREAM", gx + 14, vmY + 22);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.accent;
  ctx.fillText(`PC ${pc} / ${ninstr}`, gx + disW - 14, vmY + 22);

  const codeTop = vmY + 32;
  const iRowH = Math.min(25, (vmH - 42) / Math.max(11, ninstr));

  // Subtle spring motion trail + razor-sharp live PC highlight pill (never lags behind ▶)
  const trailY = codeTop + Math.max(0, Math.min(ninstr - 1, smoothPc)) * iRowH;
  const pcBarY = codeTop + Math.max(0, Math.min(ninstr - 1, pc)) * iRowH;
  if (Math.abs(trailY - pcBarY) > 1.5) {
    roundRect(gx + 10, trailY, disW - 20, iRowH - 2, 6);
    ctx.fillStyle = "rgba(255, 94, 26, 0.08)";
    ctx.fill();
  }
  roundRect(gx + 10, pcBarY, disW - 20, iRowH - 2, 6);
  ctx.fillStyle = "rgba(255, 94, 26, 0.22)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 130, 68, 0.78)";
  ctx.lineWidth = 1.25;
  ctx.stroke();

  for (let i = 0; i < ninstr; i++) {
    const o = i * 4, op = prog[o], rd = prog[o + 1], ra = prog[o + 2], imm = progI[o + 3];
    const ry = codeTop + i * iRowH;
    const isCur = i === pc;
    const mn = VM_OPS[op] || `OP${op}`;
    const args = (op === 0 || op === 14) ? ""
      : op === 1 ? `R${rd}, #${imm}`
      : op === 2 ? `R${rd}, R${ra}`
      : (op === 12 || op === 13 || op === 15) ? `@${imm}`
      : op === 9 ? `R${ra}, @${imm}`
      : op === 11 ? `R${rd}, R${ra}, @${imm}`
      : (op === 7 || op === 8) ? `R${rd}, R${ra}, #${imm}`
      : op === 16 ? `R${rd}, uv[${imm}], R${ra}`
      : `R${rd}, R${ra}, R${imm}`;

    ctx.font = `${isCur ? 600 : 500} 10px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = isCur ? PAL.gold : PAL.muted;
    ctx.fillText(`${isCur ? "▶" : " "} ${String(i).padStart(2, "0")}`, gx + 16, ry + (iRowH - 2) * 0.52);

    ctx.fillStyle = op === 15 ? PAL.emerald : (op === 16 || op === 17 ? PAL.cyan : isCur ? "#ffffff" : PAL.ink);
    ctx.fillText(`${mn.padEnd(9, " ")} ${args}`, gx + 54, ry + (iRowH - 2) * 0.52);
  }
  ctx.restore();

  // 2B. Live 16-Register File Well
  const regX = gx + disW + colGap;
  drawGlassWell(ctx, regX, vmY, regW, vmH, 16, PAL, "rgba(68, 229, 160, 0.28)");
  ctx.save();
  ctx.fillStyle = PAL.ink;
  ctx.font = `600 10.5px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.fillText("REGISTER FILE (R0..R15)", regX + 14, vmY + 22);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.emerald;
  ctx.fillText(`R0 = ${iv[G.VM_RES]}`, regX + regW - 14, vmY + 22);

  const cellGap = 6;
  const cw = (regW - 28 - cellGap) * 0.5;
  const ch = Math.min(34, (vmH - 86 - cellGap * 7) / 8);
  for (let r = 0; r < 16; r++) {
    const col = r < 8 ? 0 : 1;
    const row = r % 8;
    const cx = regX + 14 + col * (cw + cellGap);
    const cy = vmY + 34 + row * (ch + cellGap);
    const val = regs[r];
    const fl = vmRegFlash[r];

    roundRect(cx, cy, cw, ch, 7);
    ctx.fillStyle = r === 0 ? "rgba(68, 229, 160, 0.12)"
      : fl > 0.05 ? `rgba(255, 190, 85, ${(0.06 + fl * 0.22).toFixed(3)})`
      : val !== 0 ? "rgba(255, 255, 255, 0.035)" : "rgba(255, 255, 255, 0.014)";
    ctx.fill();
    ctx.strokeStyle = r === 0 ? "rgba(68, 229, 160, 0.52)"
      : fl > 0.05 ? `rgba(255, 190, 85, ${(0.35 + fl * 0.5).toFixed(3)})`
      : val !== 0 ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.055)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = r === 0 ? PAL.emerald : PAL.muted;
    ctx.fillText(`R${r}`, cx + 8, cy + ch * 0.52);

    ctx.textAlign = "right";
    ctx.fillStyle = fl > 0.1 ? PAL.gold : (val !== 0 ? PAL.ink : PAL.muted);
    ctx.fillText(String(val), cx + cw - 8, cy + ch * 0.52);
  }

  // Bottom upval & TCO summary strip inside register well
  const sumY = vmY + vmH - 36;
  ctx.font = `500 9.5px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.cyan;
  ctx.fillText(`UPVALS: uv0=${upvals[0]}  uv1=${upvals[1]}`, regX + 14, sumY);
  ctx.fillStyle = PAL.emerald;
  ctx.fillText(`CALL DEPTH ${u[G.VM_DEPTH]}/${u[G.VM_MAXD]} · TCO ${u[G.VM_TAIL]}`, regX + 14, sumY + 16);
  ctx.restore();

  // 2C. Execution Trace Scrubber & R0 Phosphor Waveform
  if (!narrow && trW > 180) {
    const tx = regX + regW + colGap;
    drawGlassWell(ctx, tx, vmY, trW, vmH, 16, PAL, "rgba(77, 226, 255, 0.28)");

    // Collect ordered non-empty entries from 16-slot ring buffer
    const head = u[G.VM_TRACE_HEAD] & 15;
    const entries = [];
    for (let k = 0; k < 16; k++) {
      const idx = (head + k) & 15;
      const to = idx * 4;
      if (traceU[to] > 0) {
        entries.push({ gas: traceU[to], pc: traceU[to + 1], op: traceU[to + 2], r0: traceI[to + 3] });
      }
    }

    const waveX = tx + 16;
    const waveY = vmY + 34;
    const waveW = trW - 32;
    const waveH = Math.min(130, vmH * 0.36);

    scrubRegions.trace = { x: waveX, y: waveY, w: waveW, h: vmH - 46 };

    ctx.save();
    ctx.fillStyle = PAL.ink;
    ctx.font = `600 10.5px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.fillText("EXECUTION TRACE SCRUBBER", tx + 14, vmY + 22);
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.cyan;
    ctx.fillText(`${entries.length} SAMPLES`, tx + trW - 14, vmY + 22);

    drawPrecisionGraticule(ctx, waveX, waveY, waveW, waveH, 6, 4);

    if (entries.length >= 2) {
      const spanPc = Math.max(1, ninstr - 1);
      const pcPts = entries.map((e, idx) => [
        waveX + (idx / Math.max(1, entries.length - 1)) * waveW,
        waveY + waveH - 12 - (Math.min(spanPc, e.pc) / spanPc) * (waveH - 24),
      ]);
      drawPhosphorTrace(ctx, pcPts, { color: PAL.cyan, coreColor: "#ffffff", width: 1.85, bloom: 12, fillBottomY: waveY + waveH });

      // Overlay R0 value trace in warm emerald/gold when R0 varies
      let minR = entries[0].r0, maxR = entries[0].r0;
      for (const e of entries) {
        if (e.r0 < minR) minR = e.r0;
        if (e.r0 > maxR) maxR = e.r0;
      }
      if (maxR > minR) {
        const spanR = maxR - minR;
        const r0Pts = entries.map((e, idx) => [
          waveX + (idx / Math.max(1, entries.length - 1)) * waveW,
          waveY + waveH - 12 - ((e.r0 - minR) / spanR) * (waveH - 24),
        ]);
        drawPhosphorTrace(ctx, r0Pts, { color: PAL.emerald, coreColor: "#ffffff", width: 1.5, bloom: 9 });
      }
      ctx.font = `600 8.5px ${FONT_MONO}`;
      ctx.fillStyle = PAL.cyan;
      ctx.textAlign = "left";
      ctx.fillText("PC TRAJECTORY", waveX + 6, waveY + 11);
      if (maxR > minR) {
        ctx.fillStyle = PAL.emerald;
        ctx.textAlign = "right";
        ctx.fillText("R0 ACCUM", waveX + waveW - 6, waveY + 11);
      }
    }

    // Playhead selection in trace
    const selIdx = entries.length > 0 ? Math.min(entries.length - 1, Math.max(0, Math.round(tracePos * (entries.length - 1)))) : -1;
    const phX = waveX + Math.max(0, Math.min(1, tracePos)) * waveW;
    ctx.strokeStyle = PAL.gold;
    ctx.lineWidth = 1.4;
    ctx.shadowColor = PAL.gold;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(phX, waveY);
    ctx.lineTo(phX, waveY + waveH);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Trace list below waveform
    const listY = waveY + waveH + 14;
    const maxRows = Math.min(entries.length, Math.max(4, Math.floor((vmY + vmH - listY - 12) / 20)));
    const startIdx = Math.max(0, entries.length - maxRows);
    ctx.font = `500 9.5px ${FONT_MONO}`;
    for (let j = 0; j < maxRows; j++) {
      const idx = startIdx + j;
      const e = entries[idx];
      const ry = listY + j * 20;
      const isSel = idx === selIdx;
      if (isSel) {
        roundRect(tx + 12, ry - 2, trW - 24, 18, 5);
        ctx.fillStyle = "rgba(255, 190, 85, 0.16)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 190, 85, 0.5)";
        ctx.stroke();
      }
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = isSel ? PAL.gold : PAL.muted;
      ctx.fillText(`#${String(e.gas).padStart(4, " ")}`, tx + 18, ry + 7);
      ctx.fillStyle = isSel ? "#ffffff" : PAL.ink;
      ctx.fillText(`PC${String(e.pc).padStart(2, "0")} ${(VM_OPS[e.op] || "OP").padEnd(8, " ")}`, tx + 64, ry + 7);
      ctx.textAlign = "right";
      ctx.fillStyle = PAL.emerald;
      ctx.fillText(`R0=${e.r0}`, tx + trW - 18, ry + 7);
    }
    if (entries.length === 0) {
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "center";
      ctx.fillText("PRESS +1 / RUN TO CAPTURE VM TRACE", tx + trW * 0.5, waveY + waveH * 0.5);
    }
    ctx.restore();
  }
}

// =========================================================================
// MAIN RENDER & ANIMATION LOOP
// =========================================================================
function renderFrame(dt) {
  if (!wasm || !memory) return;
  const u = gU32();
  const mode = u[G.MODE];
  const camState = cam.step(dt);
  const trProgress = transition.step(dt);
  lightPos = sheen.step(dt);

  for (const kc of kCounters) kc.step(dt);

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1. Anodized Obsidian Metallic Backdrop with Pointer-Tracked Specular Sheen
  paintAnodizedSurface(ctx, W, H, PAL, lightPos.x, lightPos.y);
  drawDraftingDotGrid(camState);

  // 2. World-Space Transformed Compiler Canvas
  hitRegions = [];
  snapCandidates = [];
  scrubRegions = {};

  ctx.save();
  ctx.translate(W * 0.5, H * 0.5);
  ctx.scale(camState.zoom, camState.zoom);
  ctx.translate(camState.x, camState.y);

  // Subtle stage transition glide & fade
  if (trProgress < 0.999) {
    ctx.globalAlpha = 0.25 + 0.75 * trProgress;
    ctx.translate(0, (1 - trProgress) * 18);
  }

  const frame = getStageFrame();
  if (mode === 0) renderCfgStage(dt, frame);
  else if (mode === 1) renderOptStage(dt, frame);
  else if (mode === 2) renderRegAllocStage(dt, frame);
  else renderVmSchedStage(dt, frame);

  // Magnetic Crosshair in world space
  if (ptr.inside && ptr.mode === "idle") {
    crosshair.visible = true;
    crosshair.update(ptr.wx, ptr.wy, snapCandidates, 28 / Math.max(0.5, camState.zoom), dt);
    crosshair.draw(ctx, { x: frame.x, y: frame.y + 40, w: frame.w, h: frame.h - 40 }, PAL.gold);
  } else {
    crosshair.visible = false;
  }

  ctx.restore();

  // 3. Stage Transition Luminous Edge Sweep
  const edgeGlow = transition.edgeGlow;
  if (edgeGlow > 0.01) {
    const sx = trProgress * W;
    const g = ctx.createLinearGradient(sx - 90, 0, sx + 90, 0);
    g.addColorStop(0, "rgba(77, 226, 255, 0)");
    g.addColorStop(0.5, `rgba(255, 190, 85, ${(0.18 * edgeGlow).toFixed(3)})`);
    g.addColorStop(1, "rgba(77, 226, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(sx - 90, 0, 180, H);
  }

  ctx.restore();
}

function updateHoverFromPointer() {
  if (!ptr.inside) {
    hoveredId = null;
    return;
  }
  const wp = screenToWorld(ptr.sx, ptr.sy);
  ptr.wx = wp.x;
  ptr.wy = wp.y;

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
    const u = Math.max(0.05, Math.min(0.95, ptr.sx / Math.max(1, W)));
    audio.sculptPing(u, 0.55);
  }
  lastHoveredId = hoveredId;
}

function applyScrub(wx) {
  if (ptr.mode === "scrub_ra" && scrubRegions.ra) {
    const r = scrubRegions.ra;
    const t = Math.max(0, Math.min(1, (wx - r.x) / Math.max(1, r.w))) * 31;
    raPlayhead.retarget(t, reducedMotion);
    const tick = Math.round(t);
    if (tick !== lastScrubTick) {
      lastScrubTick = tick;
      audio.sculptPing(tick / 31, 0.65);
    }
  } else if (ptr.mode === "scrub_dag" && scrubRegions.dag) {
    const r = scrubRegions.dag;
    const maxC = Math.max(10, gU32()[G.RA_SCH] + 1);
    const c = Math.max(0, Math.min(1, (wx - r.x) / Math.max(1, r.w))) * maxC;
    dagPlayhead.retarget(c, reducedMotion);
    const tick = Math.round(c);
    if (tick !== lastScrubTick) {
      lastScrubTick = tick;
      audio.sculptPing(tick / maxC, 0.65);
    }
  } else if (ptr.mode === "scrub_trace" && scrubRegions.trace) {
    const r = scrubRegions.trace;
    const frac = Math.max(0, Math.min(1, (wx - r.x) / Math.max(1, r.w)));
    vmTracePlayhead.retarget(frac, reducedMotion);
    const tick = Math.round(frac * 15);
    if (tick !== lastScrubTick) {
      lastScrubTick = tick;
      audio.sculptPing(frac, 0.6);
    }
  }
}

function wireInteractions() {
  // Mode rail clicks & keyboard navigation
  for (let i = 0; i < 4; i++) {
    const btn = $("mode-" + i);
    if (!btn) continue;
    btn.addEventListener("click", () => selectMode(i, true));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); selectMode((i + 1) % 4, true); $("mode-" + ((i + 1) % 4)).focus(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); selectMode((i + 3) % 4, true); $("mode-" + ((i + 3) % 4)).focus(); }
    });
  }

  $("btn-sound").addEventListener("click", () => {
    audio.toggle();
    syncHud(false);
  });
  $("btn-run").addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_run(gU32()[G.RUN] ? 0 : 1);
    audio.chime(gU32()[G.RUN] ? 0.72 : 0.34, 0);
    syncHud(false);
  });
  $("btn-fit").addEventListener("click", () => {
    cam.reset();
    audio.chime(0.62, 0);
  });
  $("btn-reset").addEventListener("click", () => {
    if (!wasm) return;
    const mode = gU32()[G.MODE];
    wasm.init_studio(8300);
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
    if (e.key >= "1" && e.key <= "4") { selectMode(Number(e.key) - 1, true); }
    else if (e.key === "r" || e.key === "R") { cam.reset(); audio.chime(0.62, 0); }
    else if (e.key === "m" || e.key === "M") { audio.toggle(); syncHud(false); }
    else if (e.key === " ") {
      e.preventDefault();
      if (wasm) { wasm.set_run(gU32()[G.RUN] ? 0 : 1); syncHud(false); }
    }
  });

  // Canvas pointer pan, scrub, hover & cursor-centered zoom
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    ptr.sx = e.clientX;
    ptr.sy = e.clientY;
    ptr.lastX = e.clientX;
    ptr.lastY = e.clientY;
    ptr.moved = false;
    lastScrubTick = -1;

    const wp = screenToWorld(e.clientX, e.clientY);
    ptr.wx = wp.x;
    ptr.wy = wp.y;

    // Check interactive playhead scrub regions first
    const inRect = (r) => r && wp.x >= r.x && wp.x <= r.x + r.w && wp.y >= r.y && wp.y <= r.y + r.h;
    if (inRect(scrubRegions.ra)) {
      ptr.mode = "scrub_ra";
      canvas.classList.add("is-sculpt");
      applyScrub(wp.x);
    } else if (inRect(scrubRegions.dag)) {
      ptr.mode = "scrub_dag";
      canvas.classList.add("is-sculpt");
      applyScrub(wp.x);
    } else if (inRect(scrubRegions.trace)) {
      ptr.mode = "scrub_trace";
      canvas.classList.add("is-sculpt");
      applyScrub(wp.x);
    } else {
      ptr.mode = "pan";
      canvas.classList.add("is-dragging");
      $("hud-bottom").classList.add("is-dimmed");
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    ptr.inside = true;
    ptr.sx = e.clientX;
    ptr.sy = e.clientY;
    const dx = e.clientX - ptr.lastX;
    const dy = e.clientY - ptr.lastY;
    if (Math.hypot(dx, dy) > 2) ptr.moved = true;
    ptr.lastX = e.clientX;
    ptr.lastY = e.clientY;

    if (ptr.mode === "pan") {
      cam.pan(dx, dy);
    } else if (ptr.mode.startsWith("scrub_")) {
      const wp = screenToWorld(e.clientX, e.clientY);
      applyScrub(wp.x);
    } else {
      updateHoverFromPointer();
    }
  });

  const endPointer = () => {
    ptr.mode = "idle";
    canvas.classList.remove("is-dragging", "is-sculpt");
    $("hud-bottom").classList.remove("is-dimmed");
  };
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("pointerleave", () => {
    ptr.inside = false;
    hoveredId = null;
    lastHoveredId = null;
  });

  canvas.addEventListener("dblclick", () => {
    cam.reset();
    audio.chime(0.62, 0);
  });

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * 0.0014);
    cam.zoomAt(e.clientX, e.clientY, W * 0.5, H * 0.5, factor);
  }, { passive: false });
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

    const resp = await fetch("./compiler_ssa.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching compiler_ssa.wasm`);
    const buf = await resp.arrayBuffer();
    wasmBytes = buf.byteLength;
    const mod = new WebAssembly.Module(buf);
    importCount = WebAssembly.Module.imports(mod).length;
    const { instance } = await WebAssembly.instantiate(buf, {});

    wasm = instance.exports;
    memory = wasm.memory;
    exportCount = Object.keys(wasm).length;

    wasm.init_studio(8300);
    basePtr = wasm.get_base_ptr();
    snapPtr = wasm.get_snap_ptr();
    cfgPtr = wasm.get_cfg_ptr();
    optPtr = wasm.get_opt_ptr();
    raPtr = wasm.get_ra_ptr();
    vmPtr = wasm.get_vm_ptr();

    const query = new URLSearchParams(window.location.search);
    const qMode = query.get("mode");
    if (qMode !== null) {
      const m = Number(qMode);
      if (Number.isInteger(m) && m >= 0 && m < MODES.length) wasm.set_mode(m);
    }
    reducedMotion = query.has("reduced")
      ? query.get("reduced") === "1"
      : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
    if (reducedMotion) wasm.set_run(0);

    // Seed initial VM register snapshot to avoid boot flash
    const initRegs = new Int32Array(memory.buffer, vmPtr, 16);
    vmPrevRegs.set(initRegs);
    vmPcSpring.retarget(gU32()[G.VM_PC], true);

    // Expose full MCP & programmatic bridge contract
    window.__bloodmagic = {
      call: mcpCall,
      getState: buildState,
      snapshot: buildState,
      set_mode: (m) => { selectMode(m, false); return gU32()[G.MODE]; },
      set_cfg_preset: (p) => { const r = wasm.set_cfg_preset(Number(p)); syncHud(false); return r; },
      set_opt_mask: (m) => { const r = wasm.set_opt_mask(Number(m)); syncHud(false); return r; },
      toggle_opt_pass: (b) => { const r = wasm.toggle_opt_pass(Number(b)); syncHud(false); return r; },
      set_reg_k: (k) => { const r = wasm.set_reg_k(Number(k)); syncHud(false); return r; },
      set_vm_prog: (p) => { const r = wasm.set_vm_prog(Number(p)); syncHud(false); return r; },
      vm_step: (n) => { const r = wasm.vm_step(Number(n || 1)); syncHud(false); return r; },
      vm_run_to_halt: () => { const r = wasm.vm_run_to_halt(); syncHud(false); return r; },
      vm_reset: () => { const r = wasm.vm_reset(); syncHud(false); return r; },
      set_run: (r) => { const v = wasm.set_run(Number(r)); syncHud(false); return v; },
      set_param: (pid, val) => { const v = wasm.set_param(Number(pid), Number(val)); syncHud(false); return v; },
      mcp_exec: (op, arg, val) => { const v = wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)); syncHud(false); return v; },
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
