// SPDX-License-Identifier: MIT
// Studio #72 — Cryptography, X.509/CBOR/COSE & SSH Pure 2D/2.5D Tactile Workbench
// Built lib-first on ../shared/{tactile_2d.js, motion_fx.js, tactile_audio.js, lumen_hud.css}
// Driven live by zero-import freestanding Blood WASM (./web_crypto_wire.wasm)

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
const knobCanvas = $("knob-canvas");
const kctx = knobCanvas.getContext("2d");

const PAL = SURFACE_PALETTES.anodizedObsidian;
const FONT_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", system-ui, sans-serif';
const FONT_MONO = 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';

const MODES = ["asn1_x509", "cbor_cose", "aead_hkdf", "ssh_wire"];
const ASN_PROFS = ["Leaf Ed25519", "Root P-256 CA", "TLS RSA-256"];
const ASN_FAULTS = ["Clean DER", "Non-Min Len", "BER 0x80", "Bad INT"];
const ASN_ERRS = ["OK", "INDEFINITE_BER_LENGTH", "NON_MINIMAL_LENGTH", "TRUNCATED_TLV", "NON_CANONICAL_INTEGER"];
const TAG_NAMES = {
  0x01: "BOOLEAN", 0x02: "INTEGER", 0x03: "BIT_STRING", 0x04: "OCTET_STR",
  0x05: "NULL", 0x06: "OID", 0x0c: "UTF8_STR", 0x17: "UTC_TIME",
  0x30: "SEQUENCE", 0x31: "SET", 0xa0: "[0] VER", 0xa3: "[3] EXTS",
};

const CBOR_KINDS = ["COSE_Sign1", "COSE_Mac0"];
const CBOR_ALGS = ["EdDSA (-8)", "ES256 (-7)", "HMAC-256"];
const CBOR_FAULTS = ["Clean CDE", "Dup Key", "Indef 0x9F", "Non-Min Int"];
const CBOR_ERRS = ["OK", "INDEFINITE_LENGTH", "DUPLICATE_MAP_KEY", "NON_MINIMAL_INT", "TRUNCATED"];
const CBOR_MT_COLS = ["#9ccbdb", "#c084fc", "#9bd8b2", "#f6cb73", "#ff713d", "#f472b6", "#ff713d", "#94a3b8"];
const CBOR_MT_NAMES = ["MT0 UINT", "MT1 NINT", "MT2 BSTR", "MT3 TSTR", "MT4 ARR", "MT5 MAP", "MT6 TAG", "MT7 SIMP"];

const AEAD_PROFS = ["Telemetry", "All-Zero", "ASCII Banner"];
const AEAD_TAMPERS = ["Clean", "CT 1b", "AAD 1b", "Tag 1b", "Nonce 1b"];
const TAMPER_LABELS = ["CLEAN (NO TAMPER)", "CIPHERTEXT 1-BIT FLIP", "AAD 1-BIT FLIP", "TAG 1-BIT FLIP", "NONCE 1-BIT FLIP"];

const SSH_NS = ["git", "file", "email"];
const SSH_FAULTS = ["Clean SSHSIG", "Bad Magic", "Version 99", "Truncated"];
const SSH_ERRS = ["OK", "BAD_SSHSIG_MAGIC", "UNSUPPORTED_VERSION", "TRUNCATED"];
const CERT_STATS = ["VALID", "NOT_YET_VALID", "EXPIRED"];

// Exact WASM linear memory byte offsets (relative to basePtr) from examples/web_crypto_wire/src/main.blood
const OFF = {
  SCR_CC_WORK: 1856,
  SCR_CC_KS: 1920,
  SCR_MAC_TAG: 2016,
  ASN_DER: 2560, ASN_WIRE: 3072, ASN_PEM: 3584, ASN_NODES: 4608,
  CBOR_FWD: 6144, CBOR_REV: 6400, COSE_WIRE: 6656, COSE_SIG: 7168,
  AEAD_AAD: 8336, AEAD_CT: 8528, AEAD_TAG: 8656, AEAD_TCT: 8672,
  AEAD_TAAD: 8800, AEAD_TTAG: 8864, AEAD_BINS: 10048, AEAD_PTB: 10112,
  SSH_KEYBLOB: 10240, SSH_FP: 10368, SSH_PUBLINE: 10432, SSH_SIGBLOB: 10688,
  SSH_ARMOR: 11200, SSH_SIGNDATA: 12224, SSH_CERT: 12480,
  ASN_SNAP: 16384, CBOR_SNAP: 17408, AEAD_SNAP: 18432, SSH_SNAP: 19456,
};

// Exact u32/f32 global register indices
const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  ASN_PROFILE: 16, ASN_FAULT: 17, ASN_REDACT: 18, ASN_DER_LEN: 19, ASN_WIRE_LEN: 20, ASN_PEM_LEN: 21,
  ASN_NODE_CNT: 22, ASN_PARSE_OK: 23, ASN_ERR_CODE: 24, ASN_ERR_OFF: 25, ASN_OK_CNT: 26, ASN_REJ_CNT: 27,
  ASN_IS_CA: 28, ASN_KEY_BYTES: 29, ASN_SNAP_LEN: 30,
  CBOR_KIND: 40, CBOR_ALG: 41, CBOR_FAULT: 42, CBOR_REDACT: 43, CBOR_FWD_LEN: 44, CBOR_REV_LEN: 45,
  CBOR_CDE_EQ: 46, CBOR_WIRE_LEN: 47, CBOR_SIG_LEN: 48, CBOR_PARSE_OK: 49, CBOR_ERR_CODE: 50,
  CBOR_ERR_OFF: 51, CBOR_TAG: 52, CBOR_OK_CNT: 53, CBOR_REJ_CNT: 54, CBOR_SNAP_LEN: 55,
  AEAD_PROFILE: 64, AEAD_TAMPER: 65, AEAD_FLIP_BIT: 66, AEAD_EPOCH: 67, AEAD_PT_LEN: 68, AEAD_AAD_LEN: 69,
  AEAD_CT_LEN: 70, AEAD_OPEN_OK: 71, AEAD_CT_EQ: 72, AEAD_ENTROPY: 73, AEAD_PT_ENT: 74, AEAD_UNIQ: 75,
  AEAD_SEAL_CNT: 76, AEAD_FAIL_CNT: 77, AEAD_TAG_HASH: 78, AEAD_SNAP_LEN: 79,
  SSH_NS: 96, SSH_FAULT: 97, SSH_REDACT: 98, SSH_NOW_HR: 99, SSH_KEY_IDX: 100, SSH_KEYBLOB_LEN: 101,
  SSH_FP_LEN: 102, SSH_PUBLINE_LEN: 103, SSH_SIGBLOB_LEN: 104, SSH_ARMOR_LEN: 105, SSH_SIGNDATA_LEN: 106,
  SSH_CERT_LEN: 107, SSH_PARSE_OK: 108, SSH_ERR_CODE: 109, SSH_CERT_STAT: 110, SSH_OK_CNT: 111,
  SSH_REJ_CNT: 112, SSH_SNAP_LEN: 113,
};

// Parse URL query synchronously so mode buttons and reducedMotion activate immediately on boot
const bootQuery = new URLSearchParams(window.location.search);
const parsedMode = bootQuery.has("mode") ? Number(bootQuery.get("mode")) : 0;
let initialMode = Number.isInteger(parsedMode) && parsedMode >= 0 && parsedMode < 4 ? parsedMode : 0;
let reducedMotion = bootQuery.has("reduced")
  ? bootQuery.get("reduced") === "1"
  : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
document.documentElement.dataset.reducedMotion = String(reducedMotion);

// Runtime state
let wasm = null;
let memory = null;
let basePtr = 0, telPtr = 0, asnSnapPtr = 0, cborSnapPtr = 0, aeadSnapPtr = 0, sshSnapPtr = 0;
let wasmBytes = 0, importCount = 0, exportCount = 0;
let W = 1280, H = 680, dpr = 1;
let KW = 200, KH = 100;
let lastTs = 0, simTime = 0;
let lastSwitchKey = "";
let hoveredId = null, lastHoveredId = null;

// Shared tactile libs
const cam = new CanvasCamera2D();
const crosshair = new MagneticCrosshair2D();
const audio = new TactileAudioEngine();
const transition = new StageTransition();
const sheen = bindCursorSheen(document.documentElement);
let lightPos = { x: 0.5, y: 0.35 };

// Kinetic odometer telemetry counters
const kCounters = [
  new KineticCounter($("m0-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m1-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m2-v"), { preset: SPRING_PRESETS.snappy }),
  new KineticCounter($("m3-v"), { preset: SPRING_PRESETS.snappy }),
];

// Knob springs (2 brushed rotary encoders per mode)
const knobSprings = [
  new SpringValue(0, SPRING_PRESETS.tactile),
  new SpringValue(0, SPRING_PRESETS.tactile),
];
const knobDrag = { activeIdx: -1, startY: 0, startVal: 0, hoverIdx: -1 };

// Canvas interactive hit & scrub geometry
let hitRegions = [];
let snapCandidates = [];
let sshTimelineRect = null;

const ptr = {
  sx: 0, sy: 0, wx: 0, wy: 0, inside: false,
  mode: "idle", // "idle" | "pan" | "scrub_ssh"
  lastX: 0, lastY: 0,
};

// WASM memory helpers
const gU32 = () => new Uint32Array(memory.buffer, basePtr, 128);
const gF32 = () => new Float32Array(memory.buffer, basePtr, 128);
const gU32At = (off, n) => new Uint32Array(memory.buffer, basePtr + off, n);
const gU8At = (off, n) => new Uint8Array(memory.buffer, basePtr + off, n);
const utf8Ptr = (absPtr, len) => len ? new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, absPtr, len)) : "";
const utf8 = (off, len) => utf8Ptr(basePtr + off, len);
const hex32 = (v) => "0x" + (v >>> 0).toString(16).padStart(8, "0");
const hexByte = (v) => (v & 0xff).toString(16).toUpperCase().padStart(2, "0");
const hexSlice = (arr, n) => Array.from(arr.subarray(0, n), hexByte).join(" ");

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
  bg = "rgba(255,255,255,0.06)",
  border = "rgba(255,255,255,0.14)",
  color = PAL.ink,
  font = `600 9.5px ${FONT_MONO}`,
  padX = 7,
  h = 18,
} = {}) {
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
// SYNCHRONOUS MODE ACTIVATION & __bloodmagic BRIDGE (SAFE PRE-WASM)
// =========================================================================
function applyModeButtonDom(activeMode) {
  for (let i = 0; i < 4; i++) {
    const btn = $("mode-" + i);
    if (!btn) continue;
    const active = i === activeMode;
    btn.classList.toggle("is-active", active);
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-current", active ? "true" : "false");
    btn.setAttribute("aria-selected", active ? "true" : "false");
    btn.tabIndex = active ? 0 : -1;
  }
}

// Activate queried mode immediately before WASM fetch resolves
applyModeButtonDom(initialMode);

function buildState() {
  if (!wasm || !memory) {
    return {
      status: "loading",
      studio: "web_crypto_wire",
      studio_id: 72,
      mode: initialMode,
      mode_name: MODES[initialMode],
      running: false,
      frame: 0,
      hash: "0x00000000",
    };
  }
  const u = gU32();
  const modeIdx = wasm.get_mode();
  return {
    studio: "web_crypto_wire",
    studio_id: 72,
    mode: modeIdx,
    mode_name: MODES[modeIdx] || "asn1_x509",
    running: Boolean(u[G.RUN]),
    frame: u[G.FRAME],
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    base_ptr: basePtr,
    tel_ptr: telPtr,
    asn1_x509: JSON.parse(utf8Ptr(asnSnapPtr, u[G.ASN_SNAP_LEN]) || "{}"),
    cbor_cose: JSON.parse(utf8Ptr(cborSnapPtr, u[G.CBOR_SNAP_LEN]) || "{}"),
    aead_hkdf: JSON.parse(utf8Ptr(aeadSnapPtr, u[G.AEAD_SNAP_LEN]) || "{}"),
    ssh_wire: JSON.parse(utf8Ptr(sshSnapPtr, u[G.SSH_SNAP_LEN]) || "{}"),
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
      result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_crypto_wire", version: "0.2.0" }, capabilities: { tools: {} } },
    };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return {
      jsonrpc: "2.0", id,
      result: {
        tools: [
          { name: "get_state", description: "Return deterministic Studio #72 Crypto Wire snapshot." },
          { name: "set_mode", description: "Switch active mode (0=asn1_x509, 1=cbor_cose, 2=aead_hkdf, 3=ssh_wire)." },
          { name: "asn_action", description: "ASN.1/X.509 action (1=profile 0..2, 2=fault 0..3, 3=toggle_redact, 4=reset)." },
          { name: "cbor_action", description: "CBOR/COSE action (1=kind 0..1, 2=alg 0..2, 3=fault 0..3, 4=toggle_redact, 5=reset)." },
          { name: "aead_action", description: "AEAD/HKDF action (1=tamper 0..4, 2=rotate_epoch, 3=profile 0..2, 4=reset)." },
          { name: "ssh_action", description: "OpenSSH/SSHSIG action (1=ns 0..2, 2=fault 0..3, 3=toggle_redact, 4=rotate_key, 5=reset)." },
          { name: "set_param", description: "Set parameter pid to float val." },
        ],
      },
    };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_mode") selectMode(Number(a.mode || 0), false);
    else if (p.name === "asn_action") { wasm.asn_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "cbor_action") { wasm.cbor_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "aead_action") { wasm.aead_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "ssh_action") { wasm.ssh_action(Number(a.act || 1), Number(a.arg || 0)); syncHud(false); }
    else if (p.name === "set_param") { wasm.set_param(Number(a.pid || 0), Number(a.val || 0)); syncHud(false); }
    else wasm.mcp_exec(6, 0, 0);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

// Synchronous early registration before WASM resolves
window.__bloodmagic = {
  snapshot: buildState,
  getState: buildState,
  call: mcpCall,
};

function selectMode(nextMode, withAudio = true) {
  const clamped = Math.max(0, Math.min(3, Number(nextMode) | 0));
  initialMode = clamped;
  applyModeButtonDom(clamped);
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

// =========================================================================
// ROTARY ENCODER DESCRIPTORS (2 BRUSHED ENCODERS PER STAGE -> set_param)
// =========================================================================
function getEncoderSpecs(mode, u, f) {
  if (mode === 0) {
    const prof = u[G.ASN_PROFILE] % 3;
    const fault = u[G.ASN_FAULT] % 4;
    return [
      {
        label: "CERT PROF", pid: 0, min: 0, max: 2, step: 1, def: 0, val: prof,
        readout: ["ED25519", "P256-CA", "TLS-RSA"][prof], color: PAL.cyan,
      },
      {
        label: "DER FAULT", pid: 1, min: 0, max: 3, step: 1, def: 0, val: fault,
        readout: ["CLEAN", "NON-MIN", "BER 0x80", "BAD INT"][fault],
        color: fault === 0 ? PAL.emerald : PAL.fault,
      },
    ];
  }
  if (mode === 1) {
    const alg = u[G.CBOR_ALG] % 3;
    const fault = u[G.CBOR_FAULT] % 4;
    return [
      {
        label: "COSE ALG", pid: 11, min: 0, max: 2, step: 1, def: 0, val: alg,
        readout: ["EdDSA", "ES256", "HMAC256"][alg], color: PAL.gold,
      },
      {
        label: "CDE FAULT", pid: 12, min: 0, max: 3, step: 1, def: 0, val: fault,
        readout: ["CLEAN", "DUP KEY", "INDEF 9F", "NON-MIN"][fault],
        color: fault === 0 ? PAL.emerald : PAL.fault,
      },
    ];
  }
  if (mode === 2) {
    const fbit = u[G.AEAD_FLIP_BIT] % 96;
    const ep = Math.max(1, Math.min(99, u[G.AEAD_EPOCH]));
    return [
      {
        label: "FLIP BIT", pid: 22, min: 0, max: 95, step: 1, def: 19, val: fbit,
        readout: `BIT #${String(fbit).padStart(2, "0")}`,
        color: u[G.AEAD_TAMPER] > 0 ? PAL.fault : PAL.accent,
      },
      {
        label: "HKDF EP", pid: 23, min: 1, max: 99, step: 1, def: 1, val: ep,
        readout: `EP #${String(ep).padStart(2, "0")}`, color: PAL.cyan,
      },
    ];
  }
  const hr = Math.round(f[G.SSH_NOW_HR]);
  const kidx = u[G.SSH_KEY_IDX] % 3;
  return [
    {
      label: "CERT HR", pid: 33, min: -12, max: 84, step: 1, def: 24, val: hr,
      readout: `${hr >= 0 ? "+" : ""}${hr}h`,
      color: u[G.SSH_CERT_STAT] === 0 ? PAL.emerald : (u[G.SSH_CERT_STAT] === 1 ? PAL.gold : PAL.fault),
      bipolar: false,
    },
    {
      label: "KEY SLOT", pid: 34, min: 0, max: 2, step: 1, def: 0, val: kidx,
      readout: `KEY #${kidx + 1}`, color: PAL.cyan,
    },
  ];
}

function getKnobCenters() {
  const r = KH < 84 ? 16 : 19.5;
  const cy = KH < 84 ? KH * 0.36 : KH * 0.36;
  return [
    { x: KW * 0.27, y: cy, r },
    { x: KW * 0.73, y: cy, r },
  ];
}

function renderKnobDeck(dt) {
  if (!kctx || !wasm || !memory) return;
  const u = gU32(), f = gF32();
  const mode = wasm.get_mode();
  const specs = getEncoderSpecs(mode, u, f);
  const centers = getKnobCenters();

  kctx.save();
  kctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  kctx.clearRect(0, 0, KW, KH);

  // Subtle brushed-slate well gradient + center divider
  const bg = kctx.createLinearGradient(0, 0, 0, KH);
  bg.addColorStop(0, "#0e1012");
  bg.addColorStop(1, "#050607");
  kctx.fillStyle = bg;
  kctx.fillRect(0, 0, KW, KH);

  kctx.strokeStyle = "rgba(255,255,255,0.06)";
  kctx.lineWidth = 1;
  kctx.beginPath();
  kctx.moveTo(Math.round(KW * 0.5) + 0.5, 10);
  kctx.lineTo(Math.round(KW * 0.5) + 0.5, KH - 10);
  kctx.stroke();

  for (let i = 0; i < 2; i++) {
    const sp = specs[i];
    const norm = (sp.val - sp.min) / Math.max(1e-6, sp.max - sp.min);
    knobSprings[i].retarget(norm, reducedMotion);
    const smoothVal = knobSprings[i].step(dt);
    const c = centers[i];
    drawRotaryKnob(kctx, {
      x: c.x, y: c.y, radius: c.r,
      value: smoothVal,
      label: sp.label,
      readout: sp.readout,
      bipolar: Boolean(sp.bipolar),
      active: knobDrag.activeIdx === i || knobDrag.hoverIdx === i,
      color: sp.color,
      pal: PAL,
    });
  }
  kctx.restore();
}

// =========================================================================
// TACTILE HARDWARE SWITCH BANK & TELEMETRY SYNC
// =========================================================================
function buildSwitchBank(mode, u) {
  const bank = $("switch-bank");
  if (!bank) return;
  const key = mode === 0
    ? `0:${u[G.ASN_PROFILE]}:${u[G.ASN_FAULT]}:${u[G.ASN_REDACT]}`
    : mode === 1
      ? `1:${u[G.CBOR_KIND]}:${u[G.CBOR_ALG]}:${u[G.CBOR_FAULT]}:${u[G.CBOR_REDACT]}`
      : mode === 2
        ? `2:${u[G.AEAD_PROFILE]}:${u[G.AEAD_TAMPER]}:${u[G.AEAD_EPOCH]}`
        : `3:${u[G.SSH_NS]}:${u[G.SSH_FAULT]}:${u[G.SSH_REDACT]}:${u[G.SSH_CERT_STAT]}`;
  if (key === lastSwitchKey) return;
  lastSwitchKey = key;
  bank.textContent = "";

  const makeRow = (grpName, items) => {
    const row = document.createElement("div");
    row.className = "cw-sw-row";
    const lbl = document.createElement("span");
    lbl.className = "cw-sw-grp";
    lbl.textContent = grpName;
    row.appendChild(lbl);
    for (const it of items) {
      if (it.sep) {
        const sep = document.createElement("span");
        sep.className = "cw-sw-sep";
        sep.setAttribute("aria-hidden", "true");
        row.appendChild(sep);
        continue;
      }
      const b = document.createElement("button");
      b.type = "button";
      b.className = `cw-sw${it.active ? " is-active" : ""}${it.cls ? " " + it.cls : ""}`;
      b.textContent = it.label;
      b.setAttribute("aria-pressed", String(Boolean(it.active)));
      b.addEventListener("click", it.onClick);
      row.appendChild(b);
    }
    bank.appendChild(row);
  };

  if (mode === 0) {
    makeRow("CERT", [
      ...ASN_PROFS.map((name, i) => ({
        label: name, active: u[G.ASN_PROFILE] === i, cls: "is-cyan",
        onClick: () => { wasm.asn_action(1, i); audio.chime(0.45 + i * 0.16, -0.2); syncHud(false); },
      })),
      { sep: true },
      {
        label: u[G.ASN_REDACT] ? "REDACT: ON" : "REDACT: OFF",
        active: Boolean(u[G.ASN_REDACT]), cls: "",
        onClick: () => { wasm.asn_action(3, 0); audio.sculptPing(0.6, 0.7); syncHud(false); },
      },
    ]);
    makeRow("DER", [
      ...ASN_FAULTS.map((name, i) => ({
        label: name, active: u[G.ASN_FAULT] === i, cls: i === 0 ? "is-ok" : "is-fault",
        onClick: () => { wasm.asn_action(2, i); audio.chime(i === 0 ? 0.85 : 0.24, (i - 1.5) * 0.2); syncHud(false); },
      })),
      { sep: true },
      {
        label: "RST X.509", active: false, cls: "is-momentary",
        onClick: () => { wasm.asn_action(4, 0); audio.chime(0.72, 0); syncHud(false); },
      },
    ]);
  } else if (mode === 1) {
    makeRow("COSE", [
      ...CBOR_KINDS.map((name, i) => ({
        label: name, active: u[G.CBOR_KIND] === i, cls: "is-cyan",
        onClick: () => { wasm.cbor_action(1, i); audio.chime(0.55 + i * 0.18, -0.2); syncHud(false); },
      })),
      { sep: true },
      ...CBOR_ALGS.map((name, i) => ({
        label: name, active: u[G.CBOR_ALG] === i, cls: "",
        onClick: () => { wasm.cbor_action(2, i); audio.sculptPing(0.35 + i * 0.22, 0.65); syncHud(false); },
      })),
      { sep: true },
      {
        label: u[G.CBOR_REDACT] ? "KID REDACT" : "KID CLEAR",
        active: Boolean(u[G.CBOR_REDACT]), cls: "",
        onClick: () => { wasm.cbor_action(4, 0); audio.sculptPing(0.7, 0.6); syncHud(false); },
      },
    ]);
    makeRow("CDE", [
      ...CBOR_FAULTS.map((name, i) => ({
        label: name, active: u[G.CBOR_FAULT] === i, cls: i === 0 ? "is-ok" : "is-fault",
        onClick: () => { wasm.cbor_action(3, i); audio.chime(i === 0 ? 0.88 : 0.22, (i - 1.5) * 0.2); syncHud(false); },
      })),
      { sep: true },
      {
        label: "RST COSE", active: false, cls: "is-momentary",
        onClick: () => { wasm.cbor_action(5, 0); audio.chime(0.72, 0); syncHud(false); },
      },
    ]);
  } else if (mode === 2) {
    makeRow("HKDF", [
      ...AEAD_PROFS.map((name, i) => ({
        label: name, active: u[G.AEAD_PROFILE] === i, cls: "is-cyan",
        onClick: () => { wasm.aead_action(3, i); audio.sculptPing(0.4 + i * 0.2, 0.65); syncHud(false); },
      })),
      { sep: true },
      {
        label: "ROTATE EPOCH", active: false, cls: "is-momentary",
        onClick: () => { wasm.aead_action(2, 0); audio.chime(0.82, 0.2); syncHud(false); },
      },
      {
        label: "RST AEAD", active: false, cls: "is-momentary",
        onClick: () => { wasm.aead_action(4, 0); audio.chime(0.65, 0); syncHud(false); },
      },
    ]);
    makeRow("TAMPER", AEAD_TAMPERS.map((name, i) => ({
      label: name, active: u[G.AEAD_TAMPER] === i, cls: i === 0 ? "is-ok" : "is-fault",
      onClick: () => { wasm.aead_action(1, i); audio.chime(i === 0 ? 0.90 : 0.18, (i - 2) * 0.2); syncHud(false); },
    })));
  } else {
    makeRow("SSHSIG", [
      ...SSH_NS.map((name, i) => ({
        label: `ns=${name}`, active: u[G.SSH_NS] === i, cls: "is-cyan",
        onClick: () => { wasm.ssh_action(1, i); audio.sculptPing(0.35 + i * 0.22, 0.65); syncHud(false); },
      })),
      { sep: true },
      {
        label: "ROTATE KEY", active: false, cls: "is-momentary",
        onClick: () => { wasm.ssh_action(4, 0); audio.chime(0.78, 0.15); syncHud(false); },
      },
      {
        label: u[G.SSH_REDACT] ? "REDACT: ON" : "REDACT: OFF",
        active: Boolean(u[G.SSH_REDACT]), cls: "",
        onClick: () => { wasm.ssh_action(3, 0); audio.sculptPing(0.6, 0.6); syncHud(false); },
      },
    ]);
    makeRow("FAULT", [
      ...SSH_FAULTS.map((name, i) => ({
        label: name, active: u[G.SSH_FAULT] === i, cls: i === 0 ? "is-ok" : "is-fault",
        onClick: () => { wasm.ssh_action(2, i); audio.chime(i === 0 ? 0.88 : 0.2, (i - 1.5) * 0.2); syncHud(false); },
      })),
      { sep: true },
      {
        label: "RST SSH", active: false, cls: "is-momentary",
        onClick: () => { wasm.ssh_action(5, 0); audio.chime(0.7, 0); syncHud(false); },
      },
    ]);
  }
}

function syncHud(instantCounters = false) {
  if (!wasm || !memory) return;
  const u = gU32(), f = gF32();
  const mode = wasm.get_mode();
  applyModeButtonDom(mode);

  const runBtn = $("btn-run");
  if (runBtn) {
    const running = Boolean(u[G.RUN]);
    runBtn.textContent = running ? "Pause" : "Run";
    runBtn.classList.toggle("is-on", running);
  }
  const soundBtn = $("btn-sound");
  if (soundBtn) soundBtn.classList.toggle("is-on", audio.enabled);

  const hashEl = $("deck-hash");
  if (hashEl) hashEl.textContent = `HASH ${hex32(wasm.get_hash())}`;

  buildSwitchBank(mode, u);

  const m0k = $("m0-k"), m1k = $("m1-k"), m2k = $("m2-k"), m3k = $("m3-k");
  const m1v = $("m1-v"), m2v = $("m2-v");

  if (mode === 0) {
    const ok = u[G.ASN_PARSE_OK] !== 0;
    m0k.textContent = "DER / PEM";
    m1k.textContent = "STRICT DER";
    m2k.textContent = "TLV NODES";
    m3k.textContent = "WASM";
    m1v.className = ok ? "cw-odo-v ok" : "cw-odo-v fault";
    m2v.className = "cw-odo-v accent";
    kCounters[0].format = (v) => `${Math.round(v)}B / ${u[G.ASN_PEM_LEN]}B`;
    kCounters[1].format = (v) => v >= 0.5 ? "STRICT OK" : `ERR @+${u[G.ASN_ERR_OFF]}`;
    kCounters[2].format = (v) => `${Math.round(v)} TLV · ${u[G.ASN_OK_CNT]}✓/${u[G.ASN_REJ_CNT]}✕`;
    kCounters[3].format = () => `0 IMP · ${(wasmBytes / 1024).toFixed(1)}KB`;
    kCounters[0].set(u[G.ASN_WIRE_LEN], instantCounters);
    kCounters[1].set(ok ? 1 : 0, instantCounters);
    kCounters[2].set(u[G.ASN_NODE_CNT], instantCounters);
    kCounters[3].set(wasmBytes, true);
  } else if (mode === 1) {
    const ok = u[G.CBOR_PARSE_OK] !== 0;
    const eq = u[G.CBOR_CDE_EQ] !== 0;
    m0k.textContent = "COSE WIRE";
    m1k.textContent = "CDE / STRICT";
    m2k.textContent = "SIG_STRUCT";
    m3k.textContent = "WASM";
    m1v.className = ok && eq ? "cw-odo-v ok" : "cw-odo-v fault";
    m2v.className = "cw-odo-v accent";
    kCounters[0].format = (v) => `TAG ${u[G.CBOR_TAG]} · ${Math.round(v)}B`;
    kCounters[1].format = (v) => v >= 0.5 ? "CDE MATCH OK" : `REJECT @+${u[G.CBOR_ERR_OFF]}`;
    kCounters[2].format = (v) => `${Math.round(v)}B · ${u[G.CBOR_OK_CNT]}✓/${u[G.CBOR_REJ_CNT]}✕`;
    kCounters[3].format = () => `0 IMP · ${(wasmBytes / 1024).toFixed(1)}KB`;
    kCounters[0].set(u[G.CBOR_WIRE_LEN], instantCounters);
    kCounters[1].set(ok && eq ? 1 : 0, instantCounters);
    kCounters[2].set(u[G.CBOR_SIG_LEN], instantCounters);
    kCounters[3].set(wasmBytes, true);
  } else if (mode === 2) {
    const ok = u[G.AEAD_OPEN_OK] !== 0;
    m0k.textContent = "CT ENTROPY";
    m1k.textContent = "POLY1305";
    m2k.textContent = "HKDF EPOCH";
    m3k.textContent = "WASM";
    m1v.className = ok ? "cw-odo-v ok" : "cw-odo-v fault";
    m2v.className = "cw-odo-v accent";
    kCounters[0].format = (v) => `${v.toFixed(3)} bpb`;
    kCounters[1].format = (v) => v >= 0.5 ? "AUTH_OK (ct_eq)" : "AUTH_FAILED";
    kCounters[2].format = (v) => `EP #${Math.round(v)} · ${u[G.AEAD_UNIQ]}/128u`;
    kCounters[3].format = () => `0 IMP · ${(wasmBytes / 1024).toFixed(1)}KB`;
    kCounters[0].set(f[G.AEAD_ENTROPY], instantCounters);
    kCounters[1].set(ok ? 1 : 0, instantCounters);
    kCounters[2].set(u[G.AEAD_EPOCH], instantCounters);
    kCounters[3].set(wasmBytes, true);
  } else {
    const ok = u[G.SSH_PARSE_OK] !== 0;
    const cs = u[G.SSH_CERT_STAT];
    m0k.textContent = "SSHSIG BLOB";
    m1k.textContent = "ED25519 SIG";
    m2k.textContent = "CERT-V01";
    m3k.textContent = "WASM";
    m1v.className = ok ? "cw-odo-v ok" : "cw-odo-v fault";
    m2v.className = cs === 0 ? "cw-odo-v ok" : (cs === 1 ? "cw-odo-v accent" : "cw-odo-v fault");
    kCounters[0].format = (v) => `${Math.round(v)}B · ${u[G.SSH_ARMOR_LEN]}B ARM`;
    kCounters[1].format = (v) => v >= 0.5 ? "SSHSIG v1 OK" : SSH_ERRS[u[G.SSH_ERR_CODE]];
    kCounters[2].format = (v) => `${CERT_STATS[cs]} (${Math.round(v) >= 0 ? "+" : ""}${Math.round(v)}h)`;
    kCounters[3].format = () => `0 IMP · ${(wasmBytes / 1024).toFixed(1)}KB`;
    kCounters[0].set(u[G.SSH_SIGBLOB_LEN], instantCounters);
    kCounters[1].set(ok ? 1 : 0, instantCounters);
    kCounters[2].set(f[G.SSH_NOW_HR], instantCounters);
    kCounters[3].set(wasmBytes, true);
  }
}

// =========================================================================
// SHARED CANVAS ARCHITECTURAL HELPERS
// =========================================================================
function drawDraftingDotGrid(camState) {
  const step = 30;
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
  ctx.restore();
}

function getStageFrame() {
  const padX = Math.max(12, Math.min(34, W * 0.025));
  const padY = Math.max(10, Math.min(20, H * 0.026));
  const fw = Math.min(1380, Math.max(330, W - padX * 2));
  const fh = Math.min(680, Math.max(320, H - padY * 2));
  return { x: -fw * 0.5, y: -fh * 0.5, w: fw, h: fh };
}

function drawStageHeader(x, y, w, eyebrow, title, badgeText, badgeOk = true) {
  ctx.save();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = "rgba(255, 190, 85, 0.85)";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(eyebrow, x, y + 10);

  ctx.font = `600 ${w < 540 ? 14 : 17}px ${FONT_SANS}`;
  ctx.fillStyle = PAL.ink;
  ctx.fillText(title, x, y + 29);

  if (badgeText && w >= 540) {
    ctx.font = `600 9.5px ${FONT_MONO}`;
    const bw = ctx.measureText(badgeText).width + 16;
    const col = badgeOk ? PAL.emerald : PAL.fault;
    drawPill(x + w - bw, y + 10, badgeText, {
      bg: hexAlpha(col, 0.12),
      border: hexAlpha(col, 0.42),
      color: col,
      h: 20,
    });
  }

  const rule = ctx.createLinearGradient(x, y + 38, x + w, y + 38);
  rule.addColorStop(0, "rgba(255, 190, 85, 0.42)");
  rule.addColorStop(0.35, "rgba(255, 255, 255, 0.12)");
  rule.addColorStop(1, "rgba(255, 255, 255, 0.02)");
  ctx.strokeStyle = rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 38.5);
  ctx.lineTo(x + w, y + 38.5);
  ctx.stroke();
  ctx.restore();
}

function drawVerifySeal(cx, cy, r, ok, title, subtitle, pulse = 0) {
  const col = ok ? PAL.emerald : PAL.fault;
  ctx.save();
  // Soft radial beacon
  const glow = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r * 1.48);
  glow.addColorStop(0, hexAlpha(col, 0.22 + pulse * 0.08));
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.48, 0, Math.PI * 2);
  ctx.fill();

  // Outer machined bezel
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  const face = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 4, cx, cy, r);
  face.addColorStop(0, "#1b1e21");
  face.addColorStop(1, "#0e1012");
  ctx.fillStyle = face;
  ctx.fill();
  ctx.strokeStyle = hexAlpha(col, 0.72);
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Dashed precision ring
  ctx.save();
  ctx.translate(cx, cy);
  if (!reducedMotion) ctx.rotate(simTime * (ok ? 0.18 : -0.35));
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, r - 6, 0, Math.PI * 2);
  ctx.strokeStyle = hexAlpha(col, 0.45);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  // Center mark (checkmark or X)
  ctx.strokeStyle = col;
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = col;
  ctx.shadowBlur = 0;
  ctx.beginPath();
  if (ok) {
    ctx.moveTo(cx - r * 0.22, cy - r * 0.10);
    ctx.lineTo(cx - r * 0.05, cy + r * 0.08);
    ctx.lineTo(cx + r * 0.24, cy - r * 0.24);
  } else {
    ctx.moveTo(cx - r * 0.18, cy - r * 0.22);
    ctx.lineTo(cx + r * 0.18, cy + r * 0.12);
    ctx.moveTo(cx + r * 0.18, cy - r * 0.22);
    ctx.lineTo(cx - r * 0.18, cy + r * 0.12);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Text inside seal
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${Math.max(8, Math.round(r * 0.21))}px ${FONT_MONO}`;
  ctx.fillStyle = col;
  ctx.fillText(title, cx, cy + r * 0.34);

  if (subtitle) {
    ctx.font = `500 ${Math.max(7.5, Math.round(r * 0.17))}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(subtitle, cx, cy + r * 0.56);
  }
  ctx.restore();
}

function drawPanelTitle(x, y, w, label, rightLabel = "", accentCol = PAL.cyan) {
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.03)";
  roundRect(ctx, x + 1, y + 1, w - 2, 24, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 8, y + 25.5);
  ctx.lineTo(x + w - 8, y + 25.5);
  ctx.stroke();

  ctx.fillStyle = accentCol;
  ctx.beginPath();
  ctx.arc(x + 14, y + 13, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + 23, y + 13.5);

  if (rightLabel) {
    ctx.fillStyle = accentCol;
    ctx.textAlign = "right";
    ctx.fillText(rightLabel, x + w - 12, y + 13.5);
  }
  ctx.restore();
}

function parseDerByteRoles(wire, len, nodes, nodeCount) {
  // Classify each byte as 'tag', 'len', or 'val' and record owning TLV node index
  const roles = new Array(len).fill("val");
  const owner = new Int16Array(len).fill(-1);
  for (let i = 0; i < nodeCount; i++) {
    const tag = nodes[i * 4];
    const off = nodes[i * 4 + 2];
    const vlen = nodes[i * 4 + 3];
    if (off >= len) continue;
    let hl = 2;
    const l0 = wire[off + 1] || 0;
    if ((l0 & 0x80) !== 0 && l0 !== 0x80) hl = 2 + (l0 & 0x7f);
    const totalEnd = Math.min(len, off + hl + vlen);
    for (let k = off; k < totalEnd; k++) owner[k] = i;
    roles[off] = "tag";
    for (let k = off + 1; k < Math.min(len, off + hl); k++) roles[k] = "len";
    if ((tag & 0x20) === 0) {
      for (let k = off + hl; k < totalEnd; k++) roles[k] = "val";
    }
  }
  return { roles, owner };
}

// =========================================================================
// MODE 0 — ASN.1 DER / X.509v3 WORKBENCH
// =========================================================================
function renderAsn1Stage(frame) {
  const u = gU32();
  const ok = u[G.ASN_PARSE_OK] !== 0;
  const errCode = u[G.ASN_ERR_CODE];
  const errOff = u[G.ASN_ERR_OFF];
  const wireLen = Math.min(256, u[G.ASN_WIRE_LEN]);
  const wire = gU8At(OFF.ASN_WIRE, wireLen);
  const nodeCnt = Math.min(64, u[G.ASN_NODE_CNT]);
  const nodes = gU32At(OFF.ASN_NODES, 256);
  const snap = JSON.parse(utf8Ptr(asnSnapPtr, u[G.ASN_SNAP_LEN]) || "{}");
  const { roles, owner } = parseDerByteRoles(wire, wireLen, nodes, nodeCnt);

  drawStageHeader(
    frame.x, frame.y, frame.w,
    'STAGE 01 · STRICT ASN.1 DER / X.509v3 WIRE INSPECTOR · "framing_only":true',
    `X.509v3 DER Certificate — ${ASN_PROFS[u[G.ASN_PROFILE] % 3]}`,
    ok ? `STRICT DER OK · ${wireLen} B` : `REJECT: ${ASN_ERRS[errCode]} @ +${errOff}`,
    ok
  );

  const compact = frame.w < 740;
  const topY = frame.y + 46;
  const availH = frame.h - 46;
  const gap = 14;

  // Hover state: either hovered TLV node ("tlv:i") or hovered DER byte ("derb:i")
  let focusNode = -1;
  let focusByte = -1;
  if (hoveredId && hoveredId.startsWith("tlv:")) focusNode = Number(hoveredId.slice(4));
  if (hoveredId && hoveredId.startsWith("derb:")) {
    focusByte = Number(hoveredId.slice(5));
    if (focusByte >= 0 && focusByte < wireLen) focusNode = owner[focusByte];
  }

  // Span of focused node
  let focusStart = -1, focusEnd = -1;
  if (focusNode >= 0 && focusNode < nodeCnt) {
    const off = nodes[focusNode * 4 + 2];
    const vlen = nodes[focusNode * 4 + 3];
    const l0 = wire[off + 1] || 0;
    const hl = ((l0 & 0x80) !== 0 && l0 !== 0x80) ? 2 + (l0 & 0x7f) : 2;
    focusStart = off;
    focusEnd = off + hl + vlen;
  }

  // Layout geometry
  const leftW = compact ? frame.w : Math.floor(frame.w * 0.44);
  const rightW = compact ? frame.w : frame.w - leftW - gap;
  const leftH = compact ? Math.floor(availH * 0.50) : availH;
  const rightX = compact ? frame.x : frame.x + leftW + gap;
  const rightTopY = compact ? topY + leftH + gap : topY;
  const rightTopH = compact ? Math.floor(availH * 0.48) : Math.floor(availH * 0.54);
  const rightBotY = rightTopY + rightTopH + gap;
  const rightBotH = compact ? 0 : Math.max(120, availH - rightTopH - gap);

  // ── PANEL 1 (Left): Editorial TLV AST Tree ─────────────────────────────
  drawGlassWell(ctx, frame.x, topY, leftW, leftH, 12, PAL, ok ? "rgba(156, 203, 219,0.28)" : "rgba(255, 129, 118,0.45)");
  drawPanelTitle(frame.x, topY, leftW, "EDITORIAL TLV AST TREE", `${nodeCnt} NODES · DER`, PAL.cyan);

  const rowH = Math.max(19, Math.min(24, (leftH - 42) / Math.max(10, Math.min(nodeCnt, 18))));
  const maxNodes = Math.min(nodeCnt, Math.floor((leftH - 42) / rowH));
  const tx0 = frame.x + 14;
  const ty0 = topY + 34;

  // Draw crisp vertical hierarchy spine lines
  for (let i = 0; i < maxNodes; i++) {
    const tag = nodes[i * 4];
    const depth = Math.min(5, nodes[i * 4 + 1]);
    const off = nodes[i * 4 + 2];
    const vlen = nodes[i * 4 + 3];
    const isConstructed = (tag & 0x20) !== 0;
    const isFoc = i === focusNode;
    const ry = ty0 + i * rowH;
    const indent = depth * (compact ? 11 : 15);
    const rx = tx0 + indent;
    const rw = leftW - 26 - indent;

    hitRegions.push({ id: `tlv:${i}`, x: frame.x + 8, y: ry, w: leftW - 16, h: rowH - 1 });
    snapCandidates.push({ x: rx + 10, y: ry + rowH * 0.5, label: `0x${hexByte(tag)} ${TAG_NAMES[tag] || "TLV"} @+${off} (${vlen}B)` });

    // Tree guide line
    if (depth > 0) {
      ctx.strokeStyle = isFoc ? PAL.gold : "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rx - 9, ry - rowH * 0.45);
      ctx.lineTo(rx - 9, ry + rowH * 0.48);
      ctx.lineTo(rx - 2, ry + rowH * 0.48);
      ctx.stroke();
    }

    // Row highlight
    if (isFoc) {
      roundRect(ctx, frame.x + 8, ry + 1, leftW - 16, rowH - 2, 6);
      ctx.fillStyle = "rgba(255, 190, 85, 0.14)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 190, 85, 0.45)";
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (i % 2 === 1) {
      roundRect(ctx, frame.x + 8, ry + 1, leftW - 16, rowH - 2, 5);
      ctx.fillStyle = "rgba(255,255,255,0.018)";
      ctx.fill();
    }

    // Tag badge
    const tagCol = isConstructed ? PAL.gold : (tag === 0x06 ? PAL.cyan : (tag === 0x03 ? PAL.emerald : "#b9c6da"));
    roundRect(ctx, rx, ry + 3, 30, rowH - 6, 4);
    ctx.fillStyle = hexAlpha(tagCol, isFoc ? 0.28 : 0.13);
    ctx.fill();
    ctx.strokeStyle = hexAlpha(tagCol, isFoc ? 0.72 : 0.35);
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.font = `600 9px ${FONT_MONO}`;
    ctx.fillStyle = tagCol;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(hexByte(tag), rx + 15, ry + rowH * 0.52);

    // Node name
    const tname = TAG_NAMES[tag] || `TAG_0x${hexByte(tag)}`;
    ctx.textAlign = "left";
    ctx.font = `${isConstructed ? 600 : 500} 10px ${FONT_MONO}`;
    ctx.fillStyle = isFoc ? "#ffffff" : (isConstructed ? PAL.ink : "#bcc6d6");
    ctx.fillText(tname, rx + 36, ry + rowH * 0.52);

    // Offset & length readout aligned right
    ctx.textAlign = "right";
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.fillStyle = isFoc ? PAL.cyan : PAL.muted;
    ctx.fillText(`+${off} · ${vlen}B`, frame.x + leftW - 14, ry + rowH * 0.52);
  }

  if (!ok) {
    const ey = topY + leftH - 22;
    drawPill(frame.x + 12, ey - 4, `FAIL-CLOSED @ +${errOff}: ${ASN_ERRS[errCode]}`, {
      bg: "rgba(255, 129, 118,0.18)", border: "rgba(255, 129, 118,0.55)", color: "#ff8fa3", h: 19,
    });
  }

  // ── PANEL 2 (Top-Right): Color-Coded DER Hex Byte Ribbon ───────────────
  drawGlassWell(ctx, rightX, rightTopY, rightW, rightTopH, 12, PAL, ok ? "rgba(255,190,85,0.28)" : "rgba(255, 129, 118,0.52)");
  drawPanelTitle(
    rightX, rightTopY, rightW,
    "DER WIRE HEX BYTE RIBBON (TAG · LENGTH · VALUE)",
    ok ? `${wireLen} BYTES CANONICAL` : `FAULT @ BYTE +${errOff}`,
    ok ? PAL.gold : PAL.fault
  );

  // Legend pills
  const ly = rightTopY + 32;
  let lx = rightX + 12;
  lx += drawPill(lx, ly, "TAG", { bg: "rgba(255,190,85,0.15)", border: "rgba(255,190,85,0.45)", color: PAL.gold, h: 16, padX: 6, font: `600 8.5px ${FONT_MONO}` }) + 6;
  lx += drawPill(lx, ly, "LENGTH", { bg: "rgba(156, 203, 219,0.15)", border: "rgba(156, 203, 219,0.45)", color: PAL.cyan, h: 16, padX: 6, font: `600 8.5px ${FONT_MONO}` }) + 6;
  lx += drawPill(lx, ly, "VALUE", { bg: "rgba(155, 216, 178,0.11)", border: "rgba(155, 216, 178,0.32)", color: PAL.emerald, h: 16, padX: 6, font: `600 8.5px ${FONT_MONO}` }) + 6;
  if (!ok) {
    drawPill(lx, ly, "REJECTED", { bg: "rgba(255, 129, 118,0.22)", border: "rgba(255, 129, 118,0.65)", color: PAL.fault, h: 16, padX: 6, font: `600 8.5px ${FONT_MONO}` });
  }

  const cols = compact ? 12 : 16;
  const bx0 = rightX + 12;
  const by0 = ly + 24;
  const availGridH = rightTopH - (by0 - rightTopY) - 12;
  const maxRows = Math.max(4, Math.min(8, Math.floor(availGridH / 25)));
  const cellW = (rightW - 24) / cols;
  const cellH = Math.min(24, Math.floor(availGridH / maxRows) - 3);
  const showBytes = Math.min(wireLen, cols * maxRows);

  for (let i = 0; i < showBytes; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = bx0 + c * cellW;
    const y = by0 + r * (cellH + 3);
    const role = roles[i];
    const isBad = !ok && i === errOff;
    const inSpan = focusStart >= 0 && i >= focusStart && i < focusEnd;
    const isExact = i === focusByte;

    hitRegions.push({ id: `derb:${i}`, x, y, w: cellW - 2, h: cellH });

    let bgCol = "#0e1012";
    let brdCol = "rgba(255,255,255,0.08)";
    let txtCol = PAL.ink;
    if (isBad) {
      bgCol = "rgba(255, 129, 118, 0.28)";
      brdCol = PAL.fault;
      txtCol = "#ffffff";
    } else if (role === "tag") {
      bgCol = inSpan ? "rgba(255, 190, 85, 0.28)" : "rgba(255, 190, 85, 0.11)";
      brdCol = inSpan ? PAL.gold : "rgba(255, 190, 85, 0.36)";
      txtCol = PAL.gold;
    } else if (role === "len") {
      bgCol = inSpan ? "rgba(156, 203, 219, 0.28)" : "rgba(156, 203, 219, 0.11)";
      brdCol = inSpan ? PAL.cyan : "rgba(156, 203, 219, 0.36)";
      txtCol = PAL.cyan;
    } else {
      bgCol = inSpan ? "rgba(155, 216, 178, 0.20)" : "rgba(255, 255, 255, 0.025)";
      brdCol = inSpan ? "rgba(155, 216, 178, 0.62)" : "rgba(255, 255, 255, 0.08)";
      txtCol = inSpan ? "#f3f2eb" : "#c4cedd";
    }

    roundRect(ctx, x + 1, y, cellW - 3, cellH, 4);
    ctx.fillStyle = bgCol;
    ctx.fill();
    ctx.strokeStyle = isExact ? "#ffffff" : brdCol;
    ctx.lineWidth = isExact || isBad ? 1.4 : 0.9;
    ctx.stroke();

    ctx.font = `600 ${cellW < 34 ? 8.5 : 9.8}px ${FONT_MONO}`;
    ctx.fillStyle = txtCol;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(hexByte(wire[i]), x + cellW * 0.5 - 0.5, y + cellH * 0.53);
  }

  // ── PANEL 3 (Bottom-Right): STRICT DER SEAL + X.509v3 Telemetry + PEM ──
  if (!compact && rightBotH > 90) {
    drawGlassWell(ctx, rightX, rightBotY, rightW, rightBotH, 12, PAL, ok ? "rgba(155, 216, 178,0.38)" : "rgba(255, 129, 118,0.50)");
    drawPanelTitle(
      rightX, rightBotY, rightW,
      "X.509v3 FRAMING SEAL & PEM ARMOR",
      u[G.ASN_REDACT] ? "[REDACTED] ON" : "CLEAR MODE",
      ok ? PAL.emerald : PAL.fault
    );

    const sealR = Math.min(54, Math.max(38, (rightBotH - 42) * 0.44));
    const sealCx = rightX + sealR + 22;
    const sealCy = rightBotY + 28 + (rightBotH - 32) * 0.5;
    drawVerifySeal(
      sealCx, sealCy, sealR, ok,
      ok ? "STRICT DER OK" : "DER REJECT",
      ok ? "RFC 5280" : `ERR #${errCode}`,
      Math.sin(simTime * 2.5) * 0.5 + 0.5
    );

    // Telemetry + PEM columns beside seal
    const infoX = sealCx + sealR + 22;
    const infoW = Math.max(180, rightX + rightW - infoX - 14);
    const metaRows = [
      ["ALG OID", snap.oid || "--", PAL.cyan],
      ["SUBJECT CN", snap.subject_cn || "[REDACTED]", u[G.ASN_REDACT] ? PAL.gold : PAL.ink],
      ["SERIAL", snap.serial || "[REDACTED]", u[G.ASN_REDACT] ? PAL.gold : PAL.ink],
      ["BASIC CA", u[G.ASN_IS_CA] ? "CA=TRUE (ROOT)" : "CA=FALSE (LEAF)", PAL.emerald],
    ];
    let my = rightBotY + 40;
    for (const [k, v, col] of metaRows) {
      ctx.font = `500 9px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.fillText(k, infoX, my);
      ctx.fillStyle = col;
      ctx.textAlign = "right";
      ctx.fillText(v, infoX + infoW, my);
      my += 18;
    }

    // Compact PEM preview strip
    const pemLines = utf8(OFF.ASN_PEM, u[G.ASN_PEM_LEN]).split("\n").filter(Boolean);
    const pemY = my + 6;
    const pemAvail = rightBotY + rightBotH - pemY - 10;
    if (pemAvail > 36 && pemLines.length > 0) {
      roundRect(ctx, infoX, pemY, infoW, pemAvail, 6);
      ctx.fillStyle = "rgba(4, 6, 10, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.07)";
      ctx.stroke();
      ctx.font = `500 8.5px ${FONT_MONO}`;
      ctx.textAlign = "left";
      const showL = Math.min(pemLines.length, Math.floor((pemAvail - 8) / 12));
      for (let i = 0; i < showL; i++) {
        const ln = pemLines[i];
        ctx.fillStyle = (i === 0 || ln.startsWith("-----END")) ? PAL.accent : PAL.emerald;
        ctx.fillText(ln.slice(0, Math.floor(infoW / 5.4)), infoX + 8, pemY + 12 + i * 12);
      }
    }
  }
}

// =========================================================================
// MODE 1 — RFC 8949 CBOR CDE & COSE ENVELOPE WORKBENCH
// =========================================================================
function renderCborStage(frame) {
  const u = gU32();
  const ok = u[G.CBOR_PARSE_OK] !== 0;
  const cdeEq = u[G.CBOR_CDE_EQ] !== 0;
  const kind = u[G.CBOR_KIND] & 1;
  const snap = JSON.parse(utf8Ptr(cborSnapPtr, u[G.CBOR_SNAP_LEN]) || "{}");
  const fwdLen = u[G.CBOR_FWD_LEN];
  const revLen = u[G.CBOR_REV_LEN];
  const fwd = gU8At(OFF.CBOR_FWD, fwdLen);
  const rev = gU8At(OFF.CBOR_REV, revLen);
  const wLen = Math.min(64, u[G.CBOR_WIRE_LEN]);
  const wire = gU8At(OFF.COSE_WIRE, wLen);
  const sigLen = u[G.CBOR_SIG_LEN];
  const sig = gU8At(OFF.COSE_SIG, sigLen);

  drawStageHeader(
    frame.x, frame.y, frame.w,
    'STAGE 02 · RFC 8949 DETERMINISTIC CBOR (CDE) & RFC 9052 COSE · "framing_only":true',
    `${snap.envelope || "COSE_Sign1"} (Tag ${u[G.CBOR_TAG]}) — ${CBOR_ALGS[u[G.CBOR_ALG] % 3]}`,
    ok && cdeEq ? `STRICT CDE PASS · TAG ${u[G.CBOR_TAG]}` : `REJECT: ${CBOR_ERRS[u[G.CBOR_ERR_CODE]]} @ +${u[G.CBOR_ERR_OFF]}`,
    ok && cdeEq
  );

  const compact = frame.w < 740;
  const topY = frame.y + 46;
  const availH = frame.h - 46;
  const gap = 12;

  // ── ROW 1: 4-Stage COSE_Sign1 / COSE_Mac0 Envelope Pipeline ────────────
  const pipeH = compact ? 104 : 114;
  drawGlassWell(ctx, frame.x, topY, frame.w, pipeH, 12, PAL, ok ? "rgba(255,190,85,0.32)" : "rgba(255, 129, 118,0.52)");
  drawPanelTitle(
    frame.x, topY, frame.w,
    `4-STAGE ${snap.envelope || "COSE_Sign1"} ENVELOPE PIPELINE (CBOR TAG ${u[G.CBOR_TAG]} · 4-ELEMENT ARRAY)`,
    `ALG=${snap.alg || "EdDSA"} · KID=${snap.kid || "[REDACTED]"}`,
    PAL.gold
  );

  const stages = [
    { id: "cose:0", k: "01 PROTECTED", v: `{ 1: ${snap.alg || "EdDSA"} }`, sub: "bstr · 3B CBOR map", col: PAL.cyan, span: [2, 6] },
    { id: "cose:1", k: "02 UNPROTECTED", v: `{ 4: ${snap.kid || "[REDACTED]"} }`, sub: u[G.CBOR_FAULT] === 1 ? "FAULT: DUP KEY 4" : "map · kid header", col: u[G.CBOR_FAULT] === 1 || u[G.CBOR_FAULT] === 3 ? PAL.fault : PAL.gold, span: [6, 19] },
    { id: "cose:2", k: "03 PAYLOAD", v: '"bm-cose-payload"', sub: "bstr · 15B body", col: PAL.emerald, span: [19, 36] },
    { id: "cose:3", k: kind === 0 ? "04 SIGNATURE" : "04 AUTH TAG", v: `${kind === 0 ? "Sig_struct" : "MAC_struct"} (${sigLen}B)`, sub: "bstr · 16B wire", col: PAL.accent, span: [36, wLen] },
  ];

  const cardPad = 14;
  const arrowGap = compact ? 10 : 26;
  const cardW = (frame.w - cardPad * 2 - arrowGap * 3) / 4;
  const cardY = topY + 34;
  const cardH = pipeH - 44;

  let activeCoseSpan = null;
  for (let i = 0; i < 4; i++) {
    const st = stages[i];
    const cx = frame.x + cardPad + i * (cardW + arrowGap);
    const isHov = hoveredId === st.id;
    if (isHov) activeCoseSpan = st.span;

    hitRegions.push({ id: st.id, x: cx, y: cardY, w: cardW, h: cardH });
    snapCandidates.push({ x: cx + cardW * 0.5, y: cardY + cardH * 0.5, label: `${st.k}: ${st.v}` });

    // Connector bus arrow to next stage
    if (i < 3) {
      const ax1 = cx + cardW + 2;
      const ax2 = cx + cardW + arrowGap - 2;
      const ay = cardY + cardH * 0.5;
      ctx.save();
      ctx.strokeStyle = hexAlpha(st.col, 0.55);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ax1, ay);
      ctx.lineTo(ax2 - 4, ay);
      ctx.stroke();
      ctx.fillStyle = st.col;
      ctx.beginPath();
      ctx.moveTo(ax2, ay);
      ctx.lineTo(ax2 - 6, ay - 3.5);
      ctx.lineTo(ax2 - 6, ay + 3.5);
      ctx.closePath();
      ctx.fill();
      // Traveling signal bead
      if (!reducedMotion) {
        const t = (simTime * 0.7 + i * 0.28) % 1;
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = st.col;
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(ax1 + (ax2 - ax1) * t, ay, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2.5D glass envelope card
    ctx.save();
    roundRect(ctx, cx, cardY - (isHov ? 2 : 0), cardW, cardH, 9);
    const cg = ctx.createLinearGradient(cx, cardY, cx, cardY + cardH);
    cg.addColorStop(0, isHov ? "#1a2232" : "#1b1e21");
    cg.addColorStop(1, "#0e1012");
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = hexAlpha(st.col, isHov ? 0.85 : 0.38);
    ctx.lineWidth = isHov ? 1.6 : 1;
    ctx.stroke();

    // Top accent rim
    ctx.fillStyle = st.col;
    roundRect(ctx, cx + 10, cardY + 1 - (isHov ? 2 : 0), Math.min(48, cardW * 0.35), 2.5, 2);
    ctx.fill();

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `600 8.8px ${FONT_MONO}`;
    ctx.fillStyle = st.col;
    ctx.fillText(st.k, cx + 10, cardY + 18 - (isHov ? 2 : 0));

    ctx.font = `600 ${compact ? 9.5 : 11.5}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.fillText(st.v.slice(0, Math.floor((cardW - 18) / 6.8)), cx + 10, cardY + 38 - (isHov ? 2 : 0));

    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(st.sub, cx + 10, cardY + cardH - 10 - (isHov ? 2 : 0));
    ctx.restore();
  }

  // ── ROW 2: Left = Canonical CBOR CDE Tree & Invariance Proof, Right = Major-Type Wire Ribbon ──
  const midY = topY + pipeH + gap;
  const midH = availH - pipeH - gap;
  const leftW = compact ? frame.w : Math.floor(frame.w * 0.48);
  const rightW = compact ? frame.w : frame.w - leftW - gap;
  const rightX = compact ? frame.x : frame.x + leftW + gap;

  // Left panel: RFC 8949 CDE Canonical Map Tree + Forward/Reverse Proof
  drawGlassWell(ctx, frame.x, midY, leftW, midH, 12, PAL, cdeEq ? "rgba(155, 216, 178,0.34)" : "rgba(255, 129, 118,0.5)");
  drawPanelTitle(
    frame.x, midY, leftW,
    "RFC 8949 CANONICAL CBOR TREE & CDE PROOF",
    cdeEq ? "FWD == REV (100%)" : "DIFF",
    cdeEq ? PAL.emerald : PAL.fault
  );

  // Canonical sorted map tree entries
  const treeEntries = [
    { key: "0x01", kdesc: "uint(1)", val: "0x27", vdesc: "nint(-8)  // EdDSA", mt: 0 },
    { key: "0x03", kdesc: "uint(3)", val: "0x6463626F72", vdesc: 'tstr("cbor")', mt: 3 },
    { key: "0x647A657461", kdesc: 'tstr("zeta")', val: "0x182A", vdesc: "uint(42)", mt: 3 },
    { key: "0x65616C706861", kdesc: 'tstr("alpha")', val: "0x07", vdesc: "uint(7)", mt: 3 },
  ];
  let ty = midY + 38;
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.gold;
  ctx.textAlign = "left";
  ctx.fillText("MAP(4) [0xA4] · RFC 8949 §4.2.1 Bytewise Lexicographic Order:", frame.x + 14, ty);
  ty += 12;

  for (let i = 0; i < treeEntries.length; i++) {
    const e = treeEntries[i];
    const ry = ty + i * 24;
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(frame.x + 20, ry - 4);
    ctx.lineTo(frame.x + 20, ry + 11);
    ctx.lineTo(frame.x + 30, ry + 11);
    ctx.stroke();

    roundRect(ctx, frame.x + 32, ry + 1, leftW - 46, 20, 5);
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.stroke();

    ctx.font = `600 9px ${FONT_MONO}`;
    ctx.fillStyle = PAL.cyan;
    ctx.fillText(`${e.kdesc}`, frame.x + 40, ry + 14);
    ctx.fillStyle = PAL.muted;
    ctx.fillText("→", frame.x + 132, ry + 14);
    ctx.fillStyle = PAL.emerald;
    ctx.fillText(e.vdesc, frame.x + 148, ry + 14);

    if (leftW > 430) {
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(255,190,85,0.75)";
      ctx.fillText(`${e.key} ${e.val}`, frame.x + leftW - 22, ry + 14);
      ctx.textAlign = "left";
    }
  }

  // Forward vs Reverse CDE byte lock comparison strip
  const cmpY = ty + treeEntries.length * 24 + 14;
  ctx.font = `500 9px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.fillText("FWD {1,3,zeta,alpha} vs REV {alpha,zeta,3,1} WIRE BYTES:", frame.x + 14, cmpY);

  const lockW = (leftW - 28) / Math.max(1, fwdLen);
  for (let i = 0; i < fwdLen; i++) {
    const lx = frame.x + 14 + i * lockW;
    const ly = cmpY + 8;
    const same = fwd[i] === rev[i];
    roundRect(ctx, lx, ly, Math.max(10, lockW - 2), 24, 4);
    ctx.fillStyle = same ? "rgba(155, 216, 178,0.14)" : "rgba(255, 129, 118,0.28)";
    ctx.fill();
    ctx.strokeStyle = same ? "rgba(155, 216, 178,0.52)" : PAL.fault;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.font = `600 ${lockW < 20 ? 7.5 : 8.8}px ${FONT_MONO}`;
    ctx.fillStyle = same ? PAL.emerald : PAL.fault;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(hexByte(fwd[i]), lx + Math.max(10, lockW - 2) * 0.5, ly + 12.5);
  }

  // Canonical Sig_structure / MAC_structure TBS preview
  const tbsY = cmpY + 48;
  if (tbsY + 34 < midY + midH) {
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `600 9px ${FONT_MONO}`;
    ctx.fillStyle = PAL.cyan;
    ctx.fillText(`CANONICAL ${kind === 0 ? "Sig_structure" : "MAC_structure"} (${sigLen} B):`, frame.x + 14, tbsY);
    roundRect(ctx, frame.x + 14, tbsY + 7, leftW - 28, Math.min(48, midY + midH - tbsY - 16), 6);
    ctx.fillStyle = "rgba(4,6,10,0.75)";
    ctx.fill();
    ctx.strokeStyle = "rgba(156, 203, 219,0.22)";
    ctx.stroke();
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.fillText(hexSlice(sig, Math.min(sig.length, 20)), frame.x + 22, tbsY + 23);
    if (sig.length > 20) ctx.fillText(hexSlice(sig.subarray(20), Math.min(20, sig.length - 20)), frame.x + 22, tbsY + 38);
  }

  // Right panel: Major-Type Byte Ribbon + Strict CDE Seal
  if (!compact) {
    drawGlassWell(ctx, rightX, midY, rightW, midH, 12, PAL, ok ? "rgba(156, 203, 219,0.32)" : "rgba(255, 129, 118,0.52)");
    drawPanelTitle(
      rightX, midY, rightW,
      "MAJOR-TYPE CBOR WIRE RIBBON",
      ok ? `${wLen}B · STRICT PASS` : `FAIL @ +${u[G.CBOR_ERR_OFF]}`,
      ok ? PAL.cyan : PAL.fault
    );

    // Major-type color legend
    let mlX = rightX + 12;
    const mlY = midY + 32;
    for (let m = 0; m < 7; m++) {
      if (mlX + 64 > rightX + rightW - 10) break;
      mlX += drawPill(mlX, mlY, CBOR_MT_NAMES[m], {
        bg: hexAlpha(CBOR_MT_COLS[m], 0.13),
        border: hexAlpha(CBOR_MT_COLS[m], 0.42),
        color: CBOR_MT_COLS[m],
        h: 16, padX: 5, font: `600 8px ${FONT_MONO}`,
      }) + 5;
    }

    const cols = 12;
    const gx0 = rightX + 12;
    const gy0 = mlY + 24;
    const cellW = (rightW - 24) / cols;
    const cellH = 26;
    const maxCells = Math.min(wLen, 60);

    for (let i = 0; i < maxCells; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = gx0 + c * cellW;
      const y = gy0 + r * (cellH + 4);
      const b = wire[i];
      const mt = (b >> 5) & 7;
      const mtCol = CBOR_MT_COLS[mt];
      const isErr = !ok && i === u[G.CBOR_ERR_OFF];
      const inStage = activeCoseSpan && i >= activeCoseSpan[0] && i < activeCoseSpan[1];

      hitRegions.push({ id: `cborb:${i}`, x, y, w: cellW - 3, h: cellH });
      snapCandidates.push({ x: x + cellW * 0.5, y: y + cellH * 0.5, label: `+${i} 0x${hexByte(b)} (${CBOR_MT_NAMES[mt]})` });

      roundRect(ctx, x, y, cellW - 3, cellH, 4);
      ctx.fillStyle = isErr ? "rgba(255, 129, 118,0.30)" : hexAlpha(mtCol, inStage ? 0.26 : 0.10);
      ctx.fill();
      ctx.strokeStyle = isErr ? PAL.fault : hexAlpha(mtCol, inStage ? 0.90 : 0.36);
      ctx.lineWidth = isErr || inStage ? 1.4 : 0.9;
      ctx.stroke();

      ctx.font = `500 7.2px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(i === 0 ? "T6" : `+${i}`, x + 3, y + 9);

      ctx.font = `600 9.5px ${FONT_MONO}`;
      ctx.fillStyle = isErr ? "#ffffff" : mtCol;
      ctx.textAlign = "center";
      ctx.fillText(hexByte(b), x + (cellW - 3) * 0.5, y + 21);
    }

    // Bottom seal strip inside right panel
    const sealY = gy0 + Math.ceil(maxCells / cols) * (cellH + 4) + 12;
    const remH = midY + midH - sealY - 10;
    if (remH >= 56) {
      const sr = Math.min(44, remH * 0.48);
      drawVerifySeal(
        rightX + sr + 18, sealY + remH * 0.5, sr, ok && cdeEq,
        ok ? "CDE VALID" : "CDE REJECT",
        `TAG ${u[G.CBOR_TAG]}`,
        Math.sin(simTime * 2.4) * 0.5 + 0.5
      );
      const tx = rightX + sr * 2 + 34;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.font = `600 10px ${FONT_MONO}`;
      ctx.fillStyle = ok ? PAL.emerald : PAL.fault;
      ctx.fillText(ok ? "STRICT RFC 8949 DETERMINISTIC PASS" : `FAIL-CLOSED: ${CBOR_ERRS[u[G.CBOR_ERR_CODE]]}`, tx, sealY + remH * 0.35);
      ctx.font = `500 9px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.fillText(`Rejected Indefinite/Duplicate/Non-Minimal · Accepted ${u[G.CBOR_OK_CNT]} / Rejected ${u[G.CBOR_REJ_CNT]}`, tx, sealY + remH * 0.65);
    }
  }
}

// =========================================================================
// MODE 2 — CHACHA20-POLY1305 AEAD & HKDF-SHA256 WORKBENCH
// =========================================================================
function renderAeadStage(frame) {
  const u = gU32(), f = gF32();
  const ok = u[G.AEAD_OPEN_OK] !== 0;
  const ctEq = u[G.AEAD_CT_EQ] !== 0;
  const tamp = u[G.AEAD_TAMPER];
  const fbit = u[G.AEAD_FLIP_BIT];
  const ep = u[G.AEAD_EPOCH];

  // Read live post-20-round keystream state & Poly1305 tags (never reading raw secret keys!)
  const ccWork = gU32At(OFF.SCR_CC_WORK, 16);
  const expTag = gU8At(OFF.SCR_MAC_TAG, 16);
  const wireTag = gU8At(OFF.AEAD_TTAG, 16);
  const ctOrig = gU8At(OFF.AEAD_CT, 32);
  const ctTamp = gU8At(OFF.AEAD_TCT, 32);
  const ctBins = gU32At(OFF.AEAD_BINS, 16);
  const ptBins = gU32At(OFF.AEAD_PTB, 16);

  drawStageHeader(
    frame.x, frame.y, frame.w,
    'STAGE 03 · REAL RFC 8439 CHACHA20-POLY1305 & RFC 5869 HKDF-SHA256 · "secrets_redacted":true',
    `ChaCha20 ARX State Matrix, HKDF Epoch #${ep} & Poly1305 Fail-Closed Seal`,
    ok ? `AUTH_OK · H=${f[G.AEAD_ENTROPY].toFixed(3)} bpb` : `AUTH_FAILED · ${TAMPER_LABELS[tamp]}`,
    ok
  );

  const compact = frame.w < 760;
  const topY = frame.y + 46;
  const availH = frame.h - 46;
  const gap = 14;

  const leftW = compact ? frame.w : Math.floor(frame.w * 0.45);
  const rightW = compact ? frame.w : frame.w - leftW - gap;
  const rightX = compact ? frame.x : frame.x + leftW + gap;
  const topPanelH = compact ? Math.floor(availH * 0.58) : Math.floor(availH * 0.62);
  const botY = topY + topPanelH + gap;
  const botH = availH - topPanelH - gap;

  // ── TOP-LEFT: Glowing 4×4 ChaCha20 ARX State Matrix with Quarter-Round Beams ──
  drawGlassWell(ctx, frame.x, topY, leftW, topPanelH, 12, PAL, ok ? "rgba(156, 203, 219,0.34)" : "rgba(255, 129, 118,0.52)");

  // Animated quarter-round cycle: 0..3 = column rounds, 4..7 = diagonal rounds
  const qrGroups = [
    [0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15],
    [0, 5, 10, 15], [1, 6, 11, 12], [2, 7, 8, 13], [3, 4, 9, 14],
  ];
  const activeQrIdx = reducedMotion ? 0 : Math.floor(simTime * 1.4) % 8;
  const isDiag = activeQrIdx >= 4;
  const activeQr = qrGroups[activeQrIdx];
  const qrCol = isDiag ? PAL.gold : PAL.cyan;

  drawPanelTitle(
    frame.x, topY, leftW,
    "CHACHA20 4×4 ARX STATE MATRIX (20 ROUNDS)",
    isDiag ? `DIAGONAL QR(${activeQr.join(",")})` : `COLUMN QR(${activeQr.join(",")})`,
    qrCol
  );

  const gridPad = 14;
  const gx0 = frame.x + gridPad;
  const gy0 = topY + 34;
  const gw = leftW - gridPad * 2;
  const gh = topPanelH - 64;
  const cw = (gw - 24) / 4;
  const ch = (gh - 24) / 4;

  const cellCenters = [];
  for (let i = 0; i < 16; i++) {
    const r = Math.floor(i / 4);
    const c = i % 4;
    cellCenters.push({ x: gx0 + c * (cw + 8) + cw * 0.5, y: gy0 + r * (ch + 8) + ch * 0.5 });
  }

  // Draw glowing Quarter-Round ARX beams connecting the 4 active matrix words
  ctx.save();
  ctx.strokeStyle = hexAlpha(qrCol, 0.72);
  ctx.lineWidth = 2.4;
  ctx.shadowColor = qrCol;
  ctx.shadowBlur = 0;
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const pt = cellCenters[activeQr[k]];
    if (k === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();

  // Animated ARX pulse bead along the quarter-round chain
  if (!reducedMotion) {
    const segT = (simTime * 2.8) % 3;
    const seg = Math.floor(segT);
    const fseg = segT - seg;
    const pA = cellCenters[activeQr[seg]];
    const pB = cellCenters[activeQr[seg + 1]];
    ctx.fillStyle = "#ffffff";
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(pA.x + (pB.x - pA.x) * fseg, pA.y + (pB.y - pA.y) * fseg, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const constLabels = ['"expa"', '"nd 3"', '"2-by"', '"te k"'];
  const constHex = ["61707865", "3320646E", "79622D32", "6B206574"];

  for (let i = 0; i < 16; i++) {
    const r = Math.floor(i / 4);
    const c = i % 4;
    const x = gx0 + c * (cw + 8);
    const y = gy0 + r * (ch + 8);
    const inQr = activeQr.includes(i);
    const isHov = hoveredId === `cc:${i}`;

    let roleTag, valStr, roleCol;
    if (r === 0) {
      roleTag = `CONST ${constLabels[c]}`;
      valStr = constHex[c];
      roleCol = PAL.gold;
    } else if (r === 1 || r === 2) {
      // Never display raw secret key; display ARX post-round diffused state word with REDACTED tag
      roleTag = `ARX·W${i} [KEY]`;
      valStr = (ccWork[i] >>> 0).toString(16).toUpperCase().padStart(8, "0");
      roleCol = PAL.cyan;
    } else if (c === 0) {
      roleTag = "CTR32";
      valStr = "00000001";
      roleCol = PAL.emerald;
    } else {
      roleTag = `NONCE·W${c - 1}`;
      valStr = (ccWork[i] >>> 0).toString(16).toUpperCase().padStart(8, "0");
      roleCol = PAL.accent;
    }

    hitRegions.push({ id: `cc:${i}`, x, y, w: cw, h: ch });
    snapCandidates.push({ x: x + cw * 0.5, y: y + ch * 0.5, label: `S[${i}] ${roleTag} · 0x${valStr}` });

    ctx.save();
    roundRect(ctx, x, y, cw, ch, 8);
    const cellBg = ctx.createLinearGradient(x, y, x, y + ch);
    cellBg.addColorStop(0, inQr || isHov ? "#1a2538" : "#1b1e21");
    cellBg.addColorStop(1, "#050607");
    ctx.fillStyle = cellBg;
    ctx.fill();
    ctx.strokeStyle = isHov ? "#ffffff" : (inQr ? qrCol : hexAlpha(roleCol, 0.30));
    ctx.lineWidth = isHov || inQr ? 1.6 : 1;
    if (inQr) {
      ctx.shadowColor = qrCol;
      ctx.shadowBlur = 0;
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillStyle = roleCol;
    ctx.fillText(roleTag, x + 7, y + 14);

    ctx.font = `600 ${cw < 88 ? 9.5 : 11}px ${FONT_MONO}`;
    ctx.fillStyle = inQr ? "#ffffff" : PAL.ink;
    ctx.fillText(valStr, x + 7, y + ch - 10);

    // Corner word index
    ctx.textAlign = "right";
    ctx.font = `500 8px ${FONT_MONO}`;
    ctx.fillStyle = inQr ? qrCol : "rgba(255,255,255,0.28)";
    ctx.fillText(`w${i}`, x + cw - 6, y + 14);
    ctx.restore();
  }

  // Footer ARX formula ribbon
  ctx.font = `500 9px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.fillText("ARX: a+=b; d^=a; d<<<16; c+=d; b^=c; b<<<12; a+=b; d^=a; d<<<8; c+=d; b^=c; b<<<7", frame.x + 14, topY + topPanelH - 10);

  // ── TOP-RIGHT: HKDF-SHA256 Key Flow + Poly1305 AEAD Tag Seal ───────────
  if (!compact) {
    const hkdfH = Math.floor(topPanelH * 0.44);
    const sealPanelY = topY + hkdfH + 12;
    const sealPanelH = topPanelH - hkdfH - 12;

    // HKDF Extract -> Expand flow
    drawGlassWell(ctx, rightX, topY, rightW, hkdfH, 12, PAL, "rgba(255,190,85,0.30)");
    drawPanelTitle(rightX, topY, rightW, "HKDF-SHA256 EXTRACT → EXPAND KEY FLOW", `EPOCH #${ep} · 44B OKM`, PAL.gold);

    const nodes = [
      { title: "IKM + SALT", sub: `32B · ep#${ep}`, note: "[REDACTED]", col: PAL.gold },
      { title: "EXTRACT", sub: "HMAC-SHA256", note: "PRK (32B)", col: PAL.accent },
      { title: "EXPAND", sub: '"bm-rfc8439-v1"', note: "T(1) || T(2)", col: PAL.cyan },
      { title: "AEAD OKM", sub: "32B Key + 12B IV", note: "secrets_redacted", col: PAL.emerald },
    ];
    const nw = (rightW - 28 - 3 * 22) / 4;
    const ny = topY + 34;
    const nh = hkdfH - 46;
    for (let i = 0; i < 4; i++) {
      const nd = nodes[i];
      const nx = rightX + 14 + i * (nw + 22);
      if (i < 3) {
        const ax1 = nx + nw + 2, ax2 = nx + nw + 20, ay = ny + nh * 0.5;
        ctx.strokeStyle = hexAlpha(nd.col, 0.55);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ax1, ay);
        ctx.lineTo(ax2 - 4, ay);
        ctx.stroke();
        ctx.fillStyle = nd.col;
        ctx.beginPath();
        ctx.moveTo(ax2, ay);
        ctx.lineTo(ax2 - 5, ay - 3);
        ctx.lineTo(ax2 - 5, ay + 3);
        ctx.closePath();
        ctx.fill();
      }
      roundRect(ctx, nx, ny, nw, nh, 8);
      ctx.fillStyle = "rgba(15, 20, 30, 0.85)";
      ctx.fill();
      ctx.strokeStyle = hexAlpha(nd.col, 0.42);
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.font = `600 9px ${FONT_MONO}`;
      ctx.fillStyle = nd.col;
      ctx.fillText(nd.title, nx + 8, ny + 18);
      ctx.font = `500 8.5px ${FONT_MONO}`;
      ctx.fillStyle = PAL.ink;
      ctx.fillText(nd.sub, nx + 8, ny + 34);
      ctx.fillStyle = PAL.muted;
      ctx.fillText(nd.note, nx + 8, ny + nh - 10);
    }

    // Poly1305 AEAD Tag Verification Seal + byte-by-byte ct_eq comparison
    drawGlassWell(ctx, rightX, sealPanelY, rightW, sealPanelH, 12, PAL, ok ? "rgba(155, 216, 178,0.45)" : "rgba(255, 129, 118,0.58)");
    drawPanelTitle(
      rightX, sealPanelY, rightW,
      "POLY1305 128-BIT TAG VERIFICATION (CONSTANT-TIME ct_eq)",
      ok ? "XOR ACC = 0x00" : `FAIL-CLOSED · BIT #${fbit}`,
      ok ? PAL.emerald : PAL.fault
    );

    const sr = Math.min(54, Math.max(38, (sealPanelH - 36) * 0.44));
    const scx = rightX + sr + 22;
    const scy = sealPanelY + 26 + (sealPanelH - 28) * 0.5;
    drawVerifySeal(
      scx, scy, sr, ok,
      ok ? "AUTH_OK" : "AUTH_FAIL",
      ctEq ? "ct_eq=1" : "ct_eq=0",
      Math.sin(simTime * 3.0) * 0.5 + 0.5
    );

    const tx = scx + sr + 22;
    const tw = rightX + rightW - tx - 14;
    const cellW = tw / 16;

    const drawTagRow = (y, label, bytes, cmpBytes) => {
      ctx.font = `600 8.5px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.fillText(label, tx, y);
      for (let i = 0; i < 16; i++) {
        const bx = tx + i * cellW;
        const diff = cmpBytes && bytes[i] !== cmpBytes[i];
        roundRect(ctx, bx, y + 5, cellW - 2, 20, 3);
        ctx.fillStyle = diff ? "rgba(255, 129, 118,0.32)" : (ok ? "rgba(155, 216, 178,0.12)" : "rgba(255,255,255,0.04)");
        ctx.fill();
        ctx.strokeStyle = diff ? PAL.fault : (ok ? "rgba(155, 216, 178,0.36)" : "rgba(255,255,255,0.10)");
        ctx.lineWidth = diff ? 1.2 : 0.8;
        ctx.stroke();
        ctx.font = `600 ${cellW < 24 ? 7.5 : 8.5}px ${FONT_MONO}`;
        ctx.fillStyle = diff ? "#ffffff" : (ok ? PAL.emerald : PAL.ink);
        ctx.textAlign = "center";
        ctx.fillText(hexByte(bytes[i]), bx + (cellW - 2) * 0.5, y + 18);
      }
    };

    drawTagRow(sealPanelY + 42, "EXPECTED POLY1305 TAG (16 B):", expTag, null);
    drawTagRow(sealPanelY + 80, "WIRE POLY1305 TAG (RECEIVED):", wireTag, expTag);

    ctx.textAlign = "left";
    ctx.font = `600 9px ${FONT_MONO}`;
    ctx.fillStyle = ok ? PAL.emerald : PAL.fault;
    ctx.fillText(
      ok
        ? `SEALED ${u[G.AEAD_SEAL_CNT]} · ZERO PLAINTEXT LEAK · TAG HASH ${hex32(u[G.AEAD_TAG_HASH])}`
        : `TAMPER DETECTED (${TAMPER_LABELS[tamp]}) · OUTPUT BUFFER ZEROED`,
      tx, sealPanelY + sealPanelH - 12
    );
  }

  // ── BOTTOM: Entropy Phosphor Scope + Tamper Ciphertext Diff Ribbon ─────
  drawGlassWell(ctx, frame.x, botY, frame.w, botH, 12, PAL, "rgba(156, 203, 219,0.28)");
  drawPanelTitle(
    frame.x, botY, frame.w,
    "SHANNON BYTE ENTROPY DISTRIBUTION (PLAINTEXT vs CHACHA20 CIPHERTEXT) & WIRE DIFF",
    `PT H=${f[G.AEAD_PT_ENT].toFixed(2)} bpb → CT H=${f[G.AEAD_ENTROPY].toFixed(3)} bpb`,
    PAL.cyan
  );

  const scopeW = compact ? frame.w - 24 : Math.floor(frame.w * 0.48);
  const sx = frame.x + 14;
  const sy = botY + 34;
  const sh = botH - 52;
  drawPrecisionGraticule(ctx, sx, sy, scopeW, sh, 8, 4);

  let maxBin = 14;
  for (let i = 0; i < 16; i++) maxBin = Math.max(maxBin, ctBins[i], Math.min(28, ptBins[i]));
  const slotW = scopeW / 16;

  // Ideal uniform dashed line (8 bytes per nibble bin)
  const idealY = sy + sh - (8 / maxBin) * (sh - 10);
  ctx.save();
  ctx.strokeStyle = "rgba(255, 190, 85, 0.65)";
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(sx, idealY);
  ctx.lineTo(sx + scopeW, idealY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const ctPts = [];
  for (let i = 0; i < 16; i++) {
    const bx = sx + i * slotW + 2;
    const bw = Math.max(4, slotW - 5);
    const ptH = Math.min(1, ptBins[i] / maxBin) * (sh - 10);
    const ctH = Math.min(1, ctBins[i] / maxBin) * (sh - 10);

    // Plaintext bar (muted signal orange)
    ctx.fillStyle = "rgba(255, 113, 61, 0.34)";
    ctx.fillRect(bx, sy + sh - ptH, bw * 0.45, ptH);

    // Ciphertext bar
    ctx.fillStyle = ok ? "rgba(155, 216, 178, 0.42)" : "rgba(255, 129, 118, 0.42)";
    ctx.fillRect(bx + bw * 0.50, sy + sh - ctH, bw * 0.48, ctH);

    ctPts.push([bx + bw * 0.74, sy + sh - ctH]);

    ctx.font = `500 8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "center";
    ctx.fillText(i.toString(16).toUpperCase() + "x", bx + bw * 0.5, sy + sh + 11);
  }
  drawPhosphorTrace(ctx, ctPts, { color: ok ? PAL.emerald : PAL.fault, width: 1.6, bloom: 10 });

  // Right side of bottom well: 32-byte authenticated ciphertext tamper diff ribbon
  if (!compact) {
    const dx = sx + scopeW + 22;
    const dw = frame.x + frame.w - dx - 14;
    ctx.textAlign = "left";
    ctx.font = `600 9px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText("AUTHENTICATED CIPHERTEXT WIRE (FIRST 32 B · FLIPPED BYTE HIGHLIGHTED):", dx, sy + 9);

    const cols = 16;
    const bCellW = dw / cols;
    const bCellH = Math.min(28, (sh - 20) * 0.46);
    for (let i = 0; i < 32; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = dx + c * bCellW;
      const y = sy + 18 + r * (bCellH + 5);
      const flipped = ctOrig[i] !== ctTamp[i];

      roundRect(ctx, x, y, bCellW - 3, bCellH, 4);
      ctx.fillStyle = flipped ? "rgba(255, 129, 118,0.34)" : "rgba(255,255,255,0.03)";
      ctx.fill();
      ctx.strokeStyle = flipped ? PAL.fault : "rgba(255,255,255,0.10)";
      ctx.lineWidth = flipped ? 1.5 : 0.9;
      ctx.stroke();

      ctx.font = `600 9px ${FONT_MONO}`;
      ctx.fillStyle = flipped ? "#ffffff" : (ok ? PAL.ink : "#d9b4be");
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(hexByte(ctTamp[i]), x + (bCellW - 3) * 0.5, y + bCellH * 0.53);
    }
  }
}

// =========================================================================
// MODE 3 — OPENSSH WIRE, SSHSIG PACKET RIBBON & FINGERPRINT WORKBENCH
// =========================================================================
function parseSshSigSegments(blob, len) {
  // Parse SSHSIG v1 wire structure into labeled color-coded segments
  const segs = [];
  if (len >= 6) segs.push({ name: "MAGIC", start: 0, end: 6, col: PAL.accent, detail: '"SSHSIG"' });
  if (len >= 10) segs.push({ name: "VER", start: 6, end: 10, col: PAL.gold, detail: "u32 BE" });
  const fieldNames = ["PUBKEY", "NS", "RES", "HASH", "ED25519 SIG"];
  const fieldCols = [PAL.cyan, PAL.emerald, "#94a3b8", PAL.gold, "#c084fc"];
  let p = 10;
  for (let k = 0; k < 5 && p + 4 <= len; k++) {
    const slen = ((blob[p] << 24) | (blob[p + 1] << 16) | (blob[p + 2] << 8) | blob[p + 3]) >>> 0;
    const end = Math.min(len, p + 4 + slen);
    segs.push({ name: fieldNames[k], start: p, end, col: fieldCols[k], detail: `4+${slen}B` });
    p = end;
  }
  return segs;
}

function renderSshStage(frame) {
  const u = gU32(), f = gF32();
  const ok = u[G.SSH_PARSE_OK] !== 0;
  const cstat = u[G.SSH_CERT_STAT];
  const nowHr = f[G.SSH_NOW_HR];
  const snap = JSON.parse(utf8Ptr(sshSnapPtr, u[G.SSH_SNAP_LEN]) || "{}");
  const fp = utf8(OFF.SSH_FP, u[G.SSH_FP_LEN]);
  const publine = utf8(OFF.SSH_PUBLINE, u[G.SSH_PUBLINE_LEN]);
  const sigLen = Math.min(256, u[G.SSH_SIGBLOB_LEN]);
  const sigBlob = gU8At(OFF.SSH_SIGBLOB, sigLen);
  const armorLines = utf8(OFF.SSH_ARMOR, u[G.SSH_ARMOR_LEN]).split("\n").filter(Boolean);
  const segs = parseSshSigSegments(sigBlob, sigLen);

  drawStageHeader(
    frame.x, frame.y, frame.w,
    'STAGE 04 · OPENSSH WIRE PROTOCOL, SSHSIG v1 & CERT-V01 · "framing_only":true',
    `OpenSSH Ed25519 Wire & SSHSIG (ns=${snap.ns || "git"} · sha256)`,
    ok ? `SSHSIG VALID · CERT ${CERT_STATS[cstat]}` : `REJECT: ${SSH_ERRS[u[G.SSH_ERR_CODE]]}`,
    ok && cstat === 0
  );

  const compact = frame.w < 760;
  const topY = frame.y + 46;
  const availH = frame.h - 46;
  const gap = 14;

  // ── TOP: Color-Coded SSHSIG Binary Wire Frame Ribbon ───────────────────
  const ribH = compact ? 156 : 186;
  drawGlassWell(ctx, frame.x, topY, frame.w, ribH, 12, PAL, ok ? "rgba(156, 203, 219,0.34)" : "rgba(255, 129, 118,0.52)");
  drawPanelTitle(
    frame.x, topY, frame.w,
    "SSHSIG BINARY WIRE FRAME RIBBON (MAGIC | VER | PUBKEY | NS | RES | HASH | ED25519 SIG)",
    `${sigLen} BYTES · ${ok ? "LEN-PREFIXED OK" : SSH_ERRS[u[G.SSH_ERR_CODE]]}`,
    ok ? PAL.cyan : PAL.fault
  );

  // Segmented proportional header bar
  const barX = frame.x + 14;
  const barY = topY + 34;
  const barW = frame.w - 28;
  const barH = 30;
  let activeSeg = null;
  let cursorX = barX;
  const totalB = Math.max(1, sigLen);
  for (let i = 0; i < segs.length; i++) {
    const sg = segs[i];
    const sw = Math.max(compact ? 30 : 48, ((sg.end - sg.start) / totalB) * barW);
    const clampedW = Math.min(sw, barX + barW - cursorX);
    if (clampedW <= 4) break;
    const isHov = hoveredId === `sshseg:${i}`;
    if (isHov) activeSeg = sg;
    hitRegions.push({ id: `sshseg:${i}`, x: cursorX, y: barY, w: clampedW, h: barH });
    snapCandidates.push({ x: cursorX + clampedW * 0.5, y: barY + barH * 0.5, label: `${sg.name} [${sg.start}..${sg.end}] (${sg.detail})` });

    const isBadSeg = !ok && ((u[G.SSH_ERR_CODE] === 1 && i === 0) || (u[G.SSH_ERR_CODE] === 2 && i === 1) || (u[G.SSH_ERR_CODE] === 3 && i === segs.length - 1));
    const col = isBadSeg ? PAL.fault : sg.col;

    roundRect(ctx, cursorX, barY, clampedW - 3, barH, 6);
    ctx.fillStyle = hexAlpha(col, isHov || isBadSeg ? 0.30 : 0.14);
    ctx.fill();
    ctx.strokeStyle = hexAlpha(col, isHov || isBadSeg ? 0.90 : 0.45);
    ctx.lineWidth = isHov || isBadSeg ? 1.5 : 1;
    ctx.stroke();

    ctx.font = `600 8.8px ${FONT_MONO}`;
    ctx.fillStyle = isBadSeg ? "#ffffff" : col;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (clampedW > 42) ctx.fillText(sg.name, cursorX + (clampedW - 3) * 0.5, barY + barH * 0.52);
    cursorX += clampedW;
  }

  // Color-coded raw wire hex grid underneath
  const cols = compact ? 16 : 32;
  const hx0 = frame.x + 14;
  const hy0 = barY + barH + 10;
  const cellW = (frame.w - 28) / cols;
  const maxHexRows = compact ? 3 : 4;
  const cellH = Math.min(22, Math.floor((ribH - (hy0 - topY) - 10) / maxHexRows) - 3);
  const showBytes = Math.min(sigLen, cols * maxHexRows);

  for (let i = 0; i < showBytes; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = hx0 + c * cellW;
    const y = hy0 + r * (cellH + 3);

    // Find segment color
    let segCol = PAL.muted;
    let inActive = false;
    for (const sg of segs) {
      if (i >= sg.start && i < sg.end) {
        segCol = sg.col;
        if (activeSeg === sg) inActive = true;
        break;
      }
    }
    const isFaultByte = !ok && ((u[G.SSH_ERR_CODE] === 1 && i === 0) || (u[G.SSH_ERR_CODE] === 2 && i >= 6 && i < 10));

    roundRect(ctx, x, y, cellW - 2, cellH, 3);
    ctx.fillStyle = isFaultByte ? "rgba(255, 129, 118,0.34)" : hexAlpha(segCol, inActive ? 0.28 : 0.08);
    ctx.fill();
    ctx.strokeStyle = isFaultByte ? PAL.fault : hexAlpha(segCol, inActive ? 0.85 : 0.26);
    ctx.lineWidth = isFaultByte || inActive ? 1.2 : 0.7;
    ctx.stroke();

    ctx.font = `600 ${cellW < 28 ? 7.6 : 8.8}px ${FONT_MONO}`;
    ctx.fillStyle = isFaultByte ? "#ffffff" : segCol;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(hexByte(sigBlob[i]), x + (cellW - 2) * 0.5, y + cellH * 0.53);
  }

  // ── BOTTOM: Left = SHA-256 Pubkey Fingerprint + cert-v01 Timeline, Right = Ed25519 Beacon + Armor ──
  const botY = topY + ribH + gap;
  const botH = availH - ribH - gap;
  const leftW = compact ? frame.w : Math.floor(frame.w * 0.55);
  const rightW = compact ? frame.w : frame.w - leftW - gap;
  const rightX = compact ? frame.x : frame.x + leftW + gap;

  drawGlassWell(ctx, frame.x, botY, leftW, botH, 12, PAL, cstat === 0 ? "rgba(155, 216, 178,0.34)" : "rgba(255,190,85,0.42)");
  drawPanelTitle(
    frame.x, botY, leftW,
    "SHA-256 PUBKEY FINGERPRINT & CERT-V01 VALIDITY WINDOW",
    `KEY SLOT #${(u[G.SSH_KEY_IDX] % 3) + 1} · ${CERT_STATS[cstat]}`,
    cstat === 0 ? PAL.emerald : (cstat === 1 ? PAL.gold : PAL.fault)
  );

  // Deterministic 5×5 symmetric visual key-fingerprint matrix (randomart-inspired)
  const artSize = Math.min(72, Math.max(50, botH * 0.30));
  const artX = frame.x + 16;
  const artY = botY + 36;
  roundRect(ctx, artX, artY, artSize, artSize, 8);
  ctx.fillStyle = "#050607";
  ctx.fill();
  ctx.strokeStyle = "rgba(155, 216, 178,0.38)";
  ctx.stroke();

  const cellS = (artSize - 12) / 5;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 3; col++) {
      const chCode = fp.charCodeAt(7 + (row * 3 + col) % Math.max(1, fp.length - 7)) || 42;
      const on = ((chCode + row * 7 + col * 11) & 1) === 1;
      const accent = ((chCode >> 2) & 3) === 0;
      if (!on) continue;
      const fill = accent ? PAL.cyan : PAL.emerald;
      ctx.fillStyle = fill;
      ctx.fillRect(artX + 6 + col * cellS + 1, artY + 6 + row * cellS + 1, cellS - 2, cellS - 2);
      if (col < 2) {
        ctx.fillRect(artX + 6 + (4 - col) * cellS + 1, artY + 6 + row * cellS + 1, cellS - 2, cellS - 2);
      }
    }
  }

  // Fingerprint & authorized_keys readout
  const fx = artX + artSize + 16;
  const fw = leftW - (fx - frame.x) - 14;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 8.8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.fillText("RFC 4251 ssh-ed25519 SHA-256 FINGERPRINT:", fx, artY + 12);

  ctx.font = `700 ${compact ? 10 : 12}px ${FONT_MONO}`;
  ctx.fillStyle = PAL.emerald;
  ctx.fillText(fp.slice(0, Math.floor(fw / 7.2)), fx, artY + 30);

  ctx.font = `500 8.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.fillText("AUTHORIZED_KEYS WIRE LINE:", fx, artY + 50);
  ctx.fillStyle = PAL.cyan;
  ctx.fillText(publine.slice(0, Math.floor(fw / 5.4)), fx, artY + 64);

  // Interactive cert-v01 validity window scrub bar [-12h .. +84h]
  const tlX = frame.x + 16;
  const tlY = artY + artSize + 28;
  const tlW = leftW - 32;
  const tlH = Math.min(46, Math.max(30, botY + botH - tlY - 34));
  sshTimelineRect = { x: tlX, y: tlY - 8, w: tlW, h: tlH + 16 };

  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ink;
  ctx.fillText("ssh-ed25519-cert-v01@openssh.com VALIDITY WINDOW (DRAG TO SCRUB CHECK TIME):", tlX, tlY - 8);

  const mapHrX = (hr) => tlX + ((hr + 12) / 96) * tlW;
  const x0 = mapHrX(0);
  const x72 = mapHrX(72);

  // Before window [-12..0]
  roundRect(ctx, tlX, tlY, tlW, tlH, 7);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "rgba(255, 190, 85, 0.14)";
  ctx.fillRect(tlX, tlY, x0 - tlX, tlH);
  ctx.fillStyle = "rgba(155, 216, 178, 0.16)";
  ctx.fillRect(x0, tlY, x72 - x0, tlH);
  ctx.fillStyle = "rgba(255, 129, 118, 0.18)";
  ctx.fillRect(x72, tlY, tlX + tlW - x72, tlH);
  ctx.restore();

  roundRect(ctx, tlX, tlY, tlW, tlH, 7);
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Zone labels
  ctx.font = `600 8.5px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillStyle = PAL.gold;
  ctx.fillText("NOT YET", (tlX + x0) * 0.5, tlY + tlH * 0.5);
  ctx.fillStyle = PAL.emerald;
  ctx.fillText("VALID WINDOW [0h .. +72h]", (x0 + x72) * 0.5, tlY + tlH * 0.5);
  ctx.fillStyle = PAL.fault;
  ctx.fillText("EXPIRED", (x72 + tlX + tlW) * 0.5, tlY + tlH * 0.5);

  // Playhead needle
  const nx = mapHrX(nowHr);
  const needleCol = cstat === 0 ? PAL.emerald : (cstat === 1 ? PAL.gold : PAL.fault);
  ctx.save();
  ctx.strokeStyle = needleCol;
  ctx.lineWidth = 2.2;
  ctx.shadowColor = needleCol;
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(nx, tlY - 5);
  ctx.lineTo(nx, tlY + tlH + 5);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(nx, tlY + tlH * 0.5, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = needleCol;
  ctx.fillText(`CHECK TIME: ${nowHr >= 0 ? "+" : ""}${Math.round(nowHr)}h → ${CERT_STATS[cstat]}`, tlX, tlY + tlH + 18);

  const sdY = tlY + tlH + 30;
  const sdH = botY + botH - sdY - 12;
  if (sdH >= 38) {
    roundRect(ctx, tlX, sdY, tlW, sdH, 7);
    ctx.fillStyle = "rgba(4, 6, 10, 0.74)";
    ctx.fill();
    ctx.strokeStyle = "rgba(156, 203, 219, 0.20)";
    ctx.stroke();
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.cyan;
    ctx.fillText(`CANONICAL SSHSIG SIGNDATA (${u[G.SSH_SIGNDATA_LEN]} B) · CERT-V01 BLOB (${u[G.SSH_CERT_LEN]} B)`, tlX + 10, sdY + 15);
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`"SSHSIG" || ns="${snap.ns || "git"}" || reserved="" || hash="sha256" || SHA256(msg)`, tlX + 10, sdY + 30);
    if (sdH >= 52) {
      const sdBytes = gU8At(OFF.SSH_SIGNDATA, Math.min(24, u[G.SSH_SIGNDATA_LEN]));
      ctx.fillStyle = PAL.ink;
      ctx.fillText(hexSlice(sdBytes, sdBytes.length), tlX + 10, sdY + 45);
    }
  }

  // ── BOTTOM-RIGHT: Ed25519 Verification Beacon & Armored SSHSIG Block ───
  if (!compact) {
    drawGlassWell(ctx, rightX, botY, rightW, botH, 12, PAL, ok ? "rgba(155, 216, 178,0.42)" : "rgba(255, 129, 118,0.55)");
    drawPanelTitle(
      rightX, botY, rightW,
      "ED25519 SSHSIG BEACON & ARMORED BLOCK",
      `${u[G.SSH_ARMOR_LEN]} B · 70-CHAR WRAP`,
      ok ? PAL.emerald : PAL.fault
    );

    const sr = Math.min(54, Math.max(38, (botH - 42) * 0.38));
    const scx = rightX + sr + 22;
    const scy = botY + 34 + sr + 4;
    drawVerifySeal(
      scx, scy, sr, ok,
      ok ? "SSHSIG OK" : "SIG REJECT",
      `ns=${snap.ns || "git"}`,
      Math.sin(simTime * 2.6) * 0.5 + 0.5
    );

    const tx = scx + sr + 20;
    const tw = rightX + rightW - tx - 14;
    const meta = [
      ["ALGORITHM", "ssh-ed25519 / sha256", PAL.cyan],
      ["SIGNDATA", `${u[G.SSH_SIGNDATA_LEN]} B canonical`, PAL.ink],
      ["COMMENT", snap.comment || "[REDACTED]", u[G.SSH_REDACT] ? PAL.gold : PAL.ink],
      ["RAW KEY", snap.raw_key || "[REDACTED]", u[G.SSH_REDACT] ? PAL.gold : PAL.ink],
      ["VERDICTS", `${u[G.SSH_OK_CNT]} OK / ${u[G.SSH_REJ_CNT]} REJ`, ok ? PAL.emerald : PAL.fault],
    ];
    let my = botY + 46;
    for (const [k, v, col] of meta) {
      ctx.font = `500 8.8px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.fillText(k, tx, my);
      ctx.fillStyle = col;
      ctx.textAlign = "right";
      ctx.fillText(v, tx + tw, my);
      my += 18;
    }

    // Armored SSHSIG preview
    const armY = Math.max(scy + sr + 14, my + 6);
    const armH = botY + botH - armY - 12;
    if (armH > 36) {
      roundRect(ctx, rightX + 14, armY, rightW - 28, armH, 7);
      ctx.fillStyle = "rgba(4, 6, 10, 0.78)";
      ctx.fill();
      ctx.strokeStyle = ok ? "rgba(155, 216, 178,0.22)" : "rgba(255, 129, 118,0.34)";
      ctx.stroke();
      ctx.font = `500 8.5px ${FONT_MONO}`;
      ctx.textAlign = "left";
      const maxL = Math.min(armorLines.length, Math.floor((armH - 8) / 12.5));
      for (let i = 0; i < maxL; i++) {
        const ln = armorLines[i];
        ctx.fillStyle = (i === 0 || ln.startsWith("-----END")) ? PAL.accent : (ok ? PAL.emerald : PAL.fault);
        ctx.fillText(ln.slice(0, Math.floor((rightW - 44) / 5.2)), rightX + 22, armY + 13 + i * 12.5);
      }
    }
  }
}

// =========================================================================
// MAIN FRAME ORCHESTRATION
// =========================================================================
function renderFrame(dt) {
  if (!ctx || !wasm || !memory) return;
  lightPos = sheen.step(dt);
  const camState = cam.step(dt);
  const transT = transition.step(dt);

  for (const kc of kCounters) kc.step(dt);

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paintAnodizedSurface(ctx, W, H, PAL, lightPos.x, lightPos.y);
  drawDraftingDotGrid(camState);

  // World-space camera transform
  ctx.save();
  ctx.translate(W * 0.5, H * 0.5);
  ctx.scale(camState.zoom, camState.zoom);
  ctx.translate(camState.x, camState.y);
  if (transT < 1) {
    ctx.globalAlpha = 0.25 + 0.75 * transT;
  }

  hitRegions = [];
  snapCandidates = [];
  sshTimelineRect = null;

  const frame = getStageFrame();
  const mode = wasm.get_mode();
  if (mode === 0) renderAsn1Stage(frame);
  else if (mode === 1) renderCborStage(frame);
  else if (mode === 2) renderAeadStage(frame);
  else renderSshStage(frame);

  // Magnetic precision crosshair overlay inside stage frame
  if (ptr.inside && ptr.mode === "idle") {
    crosshair.visible = true;
    const wp = screenToWorld(ptr.sx, ptr.sy);
    crosshair.update(wp.x, wp.y, snapCandidates, 28, dt);
    crosshair.draw(ctx, frame, mode === 2 ? PAL.cyan : PAL.gold);
  } else {
    crosshair.visible = false;
  }

  ctx.restore();
  ctx.restore();

  renderKnobDeck(dt);
}

// =========================================================================
// POINTER, KNOB, KEYBOARD & RESIZE INTERACTIONS
// =========================================================================
function updateHoverFromPointer() {
  if (!ptr.inside) { hoveredId = null; return; }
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
  canvas.classList.toggle("is-interactive", Boolean(hit));
  if (hoveredId && hoveredId !== lastHoveredId) {
    audio.sculptPing(Math.max(0.08, Math.min(0.92, ptr.sx / Math.max(1, W))), 0.45);
  }
  lastHoveredId = hoveredId;
}

function scrubSshTimeline(wx) {
  if (!wasm || !sshTimelineRect) return;
  const frac = Math.max(0, Math.min(1, (wx - sshTimelineRect.x) / Math.max(1, sshTimelineRect.w)));
  const hr = Math.round(-12 + frac * 96);
  wasm.set_param(33, hr);
  syncHud(false);
}

function applyKnobValue(idx, rawVal) {
  if (!wasm || !memory) return;
  const specs = getEncoderSpecs(wasm.get_mode(), gU32(), gF32());
  const sp = specs[idx];
  if (!sp) return;
  const clamped = Math.max(sp.min, Math.min(sp.max, Math.round(rawVal / sp.step) * sp.step));
  if (clamped !== sp.val) {
    wasm.set_param(sp.pid, clamped);
    const norm = (clamped - sp.min) / Math.max(1, sp.max - sp.min);
    audio.sculptPing(0.15 + norm * 0.7, 0.55);
    syncHud(false);
  }
}

function hitKnobIndex(e) {
  const rect = knobCanvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const centers = getKnobCenters();
  let best = -1, bestD = 44;
  for (let i = 0; i < centers.length; i++) {
    const d = Math.hypot(x - centers[i].x, y - centers[i].y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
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

  $("btn-sound").addEventListener("click", () => {
    audio.toggle();
    syncHud(false);
  });
  $("btn-run").addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_run(gU32()[G.RUN] ? 0 : 1);
    audio.chime(gU32()[G.RUN] ? 0.74 : 0.34, 0);
    syncHud(false);
  });
  $("btn-reset").addEventListener("click", () => {
    if (!wasm) return;
    const m = wasm.get_mode();
    wasm.init_studio(7200);
    wasm.set_mode(m);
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

  // Primary instrument canvas interactions
  canvas.addEventListener("pointerdown", (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    canvas.setPointerCapture(e.pointerId);
    ptr.sx = sx; ptr.sy = sy;
    ptr.lastX = sx; ptr.lastY = sy;

    const wp = screenToWorld(sx, sy);
    if (sshTimelineRect && wp.x >= sshTimelineRect.x && wp.x <= sshTimelineRect.x + sshTimelineRect.w && wp.y >= sshTimelineRect.y && wp.y <= sshTimelineRect.y + sshTimelineRect.h) {
      ptr.mode = "scrub_ssh";
      canvas.classList.add("is-scrub");
      scrubSshTimeline(wp.x);
    } else {
      ptr.mode = "pan";
      canvas.classList.add("is-dragging");
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    ptr.inside = true;
    const dx = sx - ptr.lastX;
    const dy = sy - ptr.lastY;
    ptr.sx = sx; ptr.sy = sy;
    ptr.lastX = sx; ptr.lastY = sy;

    if (ptr.mode === "pan") cam.pan(dx, dy);
    else if (ptr.mode === "scrub_ssh") scrubSshTimeline(screenToWorld(sx, sy).x);
    else updateHoverFromPointer();
  });

  const endStagePtr = () => {
    ptr.mode = "idle";
    canvas.classList.remove("is-dragging", "is-scrub");
  };
  canvas.addEventListener("pointerup", endStagePtr);
  canvas.addEventListener("pointercancel", endStagePtr);
  canvas.addEventListener("pointerleave", () => {
    ptr.inside = false;
    hoveredId = null;
    lastHoveredId = null;
    canvas.classList.remove("is-interactive");
  });

  canvas.addEventListener("dblclick", () => {
    cam.reset();
    audio.chime(0.62, 0);
  });

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    cam.zoomAt(sx, sy, W * 0.5, H * 0.5, Math.exp(-e.deltaY * 0.0013));
  }, { passive: false });

  // Brushed rotary encoder canvas interactions (drag / wheel / double-click reset)
  knobCanvas.addEventListener("pointerdown", (e) => {
    const idx = hitKnobIndex(e);
    if (idx < 0 || !wasm) return;
    knobCanvas.setPointerCapture(e.pointerId);
    const sp = getEncoderSpecs(wasm.get_mode(), gU32(), gF32())[idx];
    knobDrag.activeIdx = idx;
    knobDrag.startY = e.clientY;
    knobDrag.startVal = sp.val;
  });

  knobCanvas.addEventListener("pointermove", (e) => {
    if (knobDrag.activeIdx >= 0 && wasm) {
      const sp = getEncoderSpecs(wasm.get_mode(), gU32(), gF32())[knobDrag.activeIdx];
      const range = sp.max - sp.min;
      const dy = knobDrag.startY - e.clientY;
      const sensitivity = range <= 5 ? 42 : 140;
      applyKnobValue(knobDrag.activeIdx, knobDrag.startVal + (dy / sensitivity) * range);
    } else {
      knobDrag.hoverIdx = hitKnobIndex(e);
    }
  });

  const endKnob = () => { knobDrag.activeIdx = -1; };
  knobCanvas.addEventListener("pointerup", endKnob);
  knobCanvas.addEventListener("pointercancel", endKnob);
  knobCanvas.addEventListener("pointerleave", () => { knobDrag.hoverIdx = -1; });

  knobCanvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const idx = hitKnobIndex(e);
    if (idx < 0 || !wasm) return;
    const sp = getEncoderSpecs(wasm.get_mode(), gU32(), gF32())[idx];
    const dir = e.deltaY < 0 ? 1 : -1;
    applyKnobValue(idx, sp.val + dir * sp.step);
  }, { passive: false });

  knobCanvas.addEventListener("dblclick", (e) => {
    const idx = hitKnobIndex(e);
    if (idx < 0 || !wasm) return;
    const sp = getEncoderSpecs(wasm.get_mode(), gU32(), gF32())[idx];
    applyKnobValue(idx, sp.def);
    audio.chime(0.68, 0);
  });
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const r = canvas.parentElement.getBoundingClientRect();
  W = Math.max(320, Math.floor(r.width));
  H = Math.max(260, Math.floor(r.height));
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);

  const kr = knobCanvas.parentElement.getBoundingClientRect();
  KW = Math.max(150, Math.floor(kr.width));
  KH = Math.max(68, Math.floor(kr.height));
  knobCanvas.width = Math.floor(KW * dpr);
  knobCanvas.height = Math.floor(KH * dpr);
}

function tick(ts) {
  const dt = lastTs ? Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000)) : 0.016;
  lastTs = ts;
  if (!reducedMotion && wasm && gU32()[G.RUN]) simTime += dt;

  if (wasm && memory) {
    wasm.step_studio(dt);
    const hashEl = $("deck-hash");
    if (hashEl) hashEl.textContent = `HASH ${hex32(wasm.get_hash())}`;
    renderFrame(dt);
  }
  requestAnimationFrame(tick);
}

async function boot() {
  try {
    resize();
    window.addEventListener("resize", resize);
    wireInteractions();

    const resp = await fetch("./web_crypto_wire.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching web_crypto_wire.wasm`);
    const buf = await resp.arrayBuffer();
    wasmBytes = buf.byteLength;
    const mod = new WebAssembly.Module(buf);
    importCount = WebAssembly.Module.imports(mod).length;
    const { instance } = await WebAssembly.instantiate(buf, {});

    wasm = instance.exports;
    memory = wasm.memory;
    exportCount = Object.keys(wasm).length;

    wasm.init_studio(7200);
    basePtr = wasm.get_base_ptr();
    telPtr = wasm.get_tel_ptr();
    asnSnapPtr = wasm.get_asn_snap_ptr();
    cborSnapPtr = wasm.get_cbor_snap_ptr();
    aeadSnapPtr = wasm.get_aead_snap_ptr();
    sshSnapPtr = wasm.get_ssh_snap_ptr();

    wasm.set_mode(initialMode);
    if (reducedMotion) wasm.set_run(0);

    // Expose full contract preserving all 18 WASM exports + MCP bridge
    window.__bloodmagic = {
      snapshot: buildState,
      getState: buildState,
      call: mcpCall,
      init_studio: (s) => { const r = wasm.init_studio(Number(s || 7200)); syncHud(true); return r; },
      step_studio: (dt) => wasm.step_studio(Number(dt || 0.016)),
      asn_action: (a, arg) => { const r = wasm.asn_action(Number(a), Number(arg || 0)); syncHud(false); return r; },
      cbor_action: (a, arg) => { const r = wasm.cbor_action(Number(a), Number(arg || 0)); syncHud(false); return r; },
      aead_action: (a, arg) => { const r = wasm.aead_action(Number(a), Number(arg || 0)); syncHud(false); return r; },
      ssh_action: (a, arg) => { const r = wasm.ssh_action(Number(a), Number(arg || 0)); syncHud(false); return r; },
      set_mode: (m) => { selectMode(m, false); return wasm.get_mode(); },
      set_run: (r) => { const v = wasm.set_run(Number(r)); syncHud(false); return v; },
      set_param: (pid, val) => { const v = wasm.set_param(Number(pid), Number(val)); syncHud(false); return v; },
      mcp_exec: (op, arg, val) => { const v = wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)); syncHud(false); return v; },
      get_mode: () => wasm.get_mode(),
      get_hash: () => wasm.get_hash(),
      get_base_ptr: () => wasm.get_base_ptr(),
      get_tel_ptr: () => wasm.get_tel_ptr(),
      get_asn_snap_ptr: () => wasm.get_asn_snap_ptr(),
      get_cbor_snap_ptr: () => wasm.get_cbor_snap_ptr(),
      get_aead_snap_ptr: () => wasm.get_aead_snap_ptr(),
      get_ssh_snap_ptr: () => wasm.get_ssh_snap_ptr(),
      exports: wasm,
    };

    syncHud(true);
    resize();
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
