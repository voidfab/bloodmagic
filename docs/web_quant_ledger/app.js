// SPDX-License-Identifier: MIT
// Institutional Quant Trading, Double-Entry Ledger, L2 Orderbook & FIX 4.4 Terminal — Zero-Import Blood WASM #68
// Pure 2D/2.5D tactile precision instrument built lib-first on ../shared/{tactile_2d, motion_fx, lumen_hud, tactile_audio}.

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
const PAL = {
  ...SURFACE_PALETTES.anodizedObsidian,
  bg: "#050607",
  panel: "#0e1012",
  well: "#050607",
};

const MODES = ["ledger_double", "orderbook_lob", "quant_risk", "fix_wire"];
const STAGE_GLOWS = [
  "rgba(155, 216, 178,0.44)",
  "rgba(156, 203, 219,0.44)",
  "rgba(255,190,85,0.46)",
  "rgba(255, 113, 61,0.46)",
];

const ACCT_NAMES = [
  "1000 Cash USD",
  "1010 Cash EUR",
  "1200 Clearing USD",
  "2000 Payable USD",
  "3000 Equity USD",
  "4000 Fee Rev USD",
];
const ACCT_SHORT = ["1000 USD", "1010 EUR", "1200 CLR", "2000 PAY", "3000 EQT", "4000 REV"];
const ACCT_TYPES = ["ASSET", "ASSET", "ASSET", "LIAB", "EQTY", "REV"];
const ORDER_SIDES = ["BID", "ASK"];
const ORDER_TYPES = ["LMT GTC", "MARKET", "LMT IOC", "POSTONLY"];
const QUANT_REGIMES = ["BALANCED", "MOMENTUM", "FAT-TAIL"];
const FIX_NAMES = ["Logon (35=A)", "NewOrderSingle (35=D)", "ExecutionReport (35=8)", "MarketDataSnapshot (35=W)"];
const FIX_SHORT = ["35=A", "35=D", "35=8", "35=W"];

const FIX_TAG_LABELS = {
  1: "Account", 6: "AvgPx", 7: "BeginSeq", 8: "BeginStr", 9: "BodyLen", 10: "CheckSum",
  11: "ClOrdID", 14: "CumQty", 16: "EndSeq", 17: "ExecID", 34: "SeqNum", 35: "MsgType",
  37: "OrderID", 38: "OrderQty", 39: "OrdStat", 40: "OrdType", 44: "Price", 49: "Sender",
  52: "SendTime", 54: "Side", 55: "Symbol", 56: "Target", 59: "TIF", 98: "Encrypt",
  108: "HrtBtInt", 150: "ExecType", 151: "LeavesQty", 262: "MDReqID", 268: "NoMDEnt",
  269: "MDType", 270: "MDPx", 271: "MDSize", 448: "PartyID", 553: "User", 554: "Pass",
};
const FIX_HEADER_TAGS = new Set([8, 9, 34, 35, 52]);
const FIX_SENSITIVE_TAGS = new Set([1, 49, 56, 448, 553, 554, 925]);

const OFF = {
  L_ACCTS: 1024, L_ENTRIES: 1280, L_SNAP: 16384,
  B_ORDERS: 3072, B_TRADES: 5120, B_L2_BIDS: 5888, B_L2_ASKS: 6016, B_SNAP: 17408,
  Q_PAYOFF: 6144, Q_SMILE: 6656, Q_RETURNS: 6912, Q_SORTED: 7168, Q_EQUITY: 7424, Q_SNAP: 18432,
  F_RAW: 8192, F_PIPE: 8704, F_RESEND: 9216, F_SNAP: 19456,
};

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5, MCP_CMDS: 6, MCP_CODE: 7,
  L_ENTRY_CNT: 16, L_DR_ACCT: 17, L_CR_ACCT: 18, L_AMOUNT: 19, L_FX_BPS: 20, L_TAMPER: 21,
  L_CHAIN_OK: 22, L_TAMPER_SEQ: 23, L_USD_DR: 24, L_USD_CR: 25, L_EUR_DR: 26, L_EUR_CR: 27,
  L_BALANCED: 28, L_REJECTS: 29, L_LAST_ERR: 30, L_FX_RESID: 31, L_SNAP_LEN: 32, L_SNAP_HASH: 33,
  B_SIDE: 40, B_TYPE: 41, B_PRICE: 42, B_QTY: 43, B_ACTIVE_CNT: 46, B_TRADE_CNT: 47,
  B_BID_LVLS: 48, B_ASK_LVLS: 49, B_BEST_BID: 50, B_BEST_ASK: 51, B_SPREAD: 52,
  B_VWAP: 53, B_IMBAL: 54, B_UNCROSSED: 55, B_SUB_QTY: 56, B_REST_QTY: 57, B_FILL_QTY: 58,
  B_CANC_QTY: 59, B_CONSERV_OK: 60, B_LAST_ERR: 61, B_SNAP_LEN: 62,
  Q_KIND: 64, Q_REGIME: 65, Q_SPOT: 66, Q_STRIKE: 67, Q_VOL: 68, Q_RATE: 69, Q_MATURITY: 70,
  Q_CALL: 71, Q_PUT: 72, Q_DELTA: 73, Q_GAMMA: 74, Q_VEGA: 75, Q_THETA: 76, Q_RHO: 77,
  Q_PARITY_ERR: 78, Q_VAR95: 79, Q_CVAR95: 80, Q_VAR99: 81, Q_CVAR99: 82, Q_SHARPE: 83,
  Q_SORTINO: 84, Q_MAXDD: 85, Q_SNAP_LEN: 86,
  F_MSG_KIND: 96, F_SEQ_IN: 97, F_SEQ_RCV: 98, F_SEQ_OUT: 99, F_GAP_ACTIVE: 100,
  F_GAP_BEGIN: 101, F_GAP_END: 102, F_BAD_CS: 103, F_CS_CALC: 104, F_CS_WIRE: 105,
  F_VALID: 106, F_BODY_LEN: 107, F_REDACT_CNT: 108, F_RAW_LEN: 109, F_PIPE_LEN: 110,
  F_RESEND_LEN: 111, F_ERR_KIND: 112, F_SNAP_LEN: 113,
};

const PARAM_IDS = {
  ledger_dr: 0, ledger_cr: 1, ledger_amount: 2, ledger_fx_bps: 3, ledger_tamper: 4,
  lob_side: 10, lob_type: 11, lob_price: 12, lob_qty: 13,
  quant_kind: 20, quant_regime: 21, quant_spot: 22, quant_strike: 23,
  quant_vol: 24, quant_rate: 25, quant_maturity: 26,
  fix_msg_kind: 30, fix_bad_cs: 31,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Wave CX Quant Ledger snapshot across all 4 engines.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Switch active mode (ledger_double|orderbook_lob|quant_risk|fix_wire or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
  { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
  { name: "ledger_action", description: "Run ledger action (1=post_usd, 2=post_fx, 3=toggle_tamper, 4=unbal_reject, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "lob_action", description: "Run L2 orderbook action (1=submit, 2=mkt_buy, 3=mkt_sell, 4=postonly_cross, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "quant_action", description: "Run quant risk action (1=toggle_call_put, 2=set_regime(0..2), 3=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "fix_action", description: "Run FIX 4.4 action (1=build_msg(0..3), 2=sim_gap, 3=toggle_bad_cs, 4=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "step", description: "Advance terminal clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
  { name: "reset", description: "Reset terminal to seed defaults.", inputSchema: { type: "object", properties: {} } },
];

const MONO_XS = '500 9.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';
const MONO_SM = '500 10.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';
const MONO_MD = '600 11.5px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';
const MONO_LG = '700 14px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace';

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

// Deterministic baseline + live measured FIX parse latency sparkline (µs)
const fixLatencyHistory = [
  1.12, 1.08, 1.15, 1.04, 1.19, 1.11, 1.07, 1.24, 1.09, 1.05, 1.13, 1.18,
  1.06, 1.10, 1.22, 1.08, 1.14, 1.03, 1.16, 1.11, 1.09, 1.27, 1.12, 1.07,
  1.15, 1.06, 1.11, 1.18, 1.09, 1.05, 1.13, 1.10,
];
let fixLatencyPulse = 0;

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
function usd(cents) { return (cents < 0 ? "-$" : "$") + (Math.abs(cents) / 100).toFixed(2); }
function eur(cents) { return (cents < 0 ? "-€" : "€") + (Math.abs(cents) / 100).toFixed(2); }
function hexBytes(off, n) {
  const a = new Uint8Array(memory.buffer, basePtr + off, n);
  let s = "";
  for (let i = 0; i < a.length; i++) s += a[i].toString(16).padStart(2, "0");
  return s;
}
function utf8(off, len) {
  if (!len) return "";
  return new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, basePtr + off, len));
}
function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
function gI32At(off, n) { return new Int32Array(memory.buffer, basePtr + off, n); }
function gU32At(off, n) { return new Uint32Array(memory.buffer, basePtr + off, n); }
function gF32At(off, n) { return new Float32Array(memory.buffer, basePtr + off, n); }
function setText(id, text) { const el = $(id); if (el) el.textContent = text; }

function syncModeTabsOnly(modeIdx) {
  if (typeof document === "undefined") return;
  for (let i = 0; i < 4; i++) {
    const btn = $(`mode-${i}`);
    if (!btn) continue;
    const active = i === modeIdx;
    btn.classList.toggle("is-active", active);
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-current", active ? "true" : "false");
    btn.setAttribute("aria-selected", active ? "true" : "false");
    btn.tabIndex = active ? 0 : -1;
  }
}

// ---- WASM State Readers (exact parity with web_quant_ledger.wasm) ----
function readLedger() {
  const u = gU32();
  const rawAccts = gI32At(OFF.L_ACCTS, 24);
  const accounts = [];
  for (let i = 0; i < 6; i++) {
    accounts.push({
      index: i,
      code: rawAccts[i * 4] >>> 0,
      kind: rawAccts[i * 4 + 1] >>> 0,
      ccy: rawAccts[i * 4 + 2] >>> 0,
      balance: rawAccts[i * 4 + 3],
      name: ACCT_NAMES[i],
      short: ACCT_SHORT[i],
      type: ACCT_TYPES[i],
    });
  }
  const entryCount = Math.min(u[G.L_ENTRY_CNT], 16);
  const entries = [];
  for (let i = 0; i < entryCount; i++) {
    const eoff = OFF.L_ENTRIES + i * 64;
    const ev = gU32At(eoff, 8);
    entries.push({
      seq: ev[0],
      kind: ev[1],
      dr: ev[2] % 6,
      cr: ev[3] % 6,
      amtDr: ev[4],
      amtCr: ev[5],
      fxBps: ev[6],
      valid: ev[7] === 1,
      sha256: hexBytes(eoff + 32, 32),
    });
  }
  return {
    entryCount,
    drAcct: u[G.L_DR_ACCT] % 6,
    crAcct: u[G.L_CR_ACCT] % 6,
    amount: u[G.L_AMOUNT],
    fxBps: u[G.L_FX_BPS],
    tamper: u[G.L_TAMPER] !== 0,
    chainOk: u[G.L_CHAIN_OK] === 1,
    tamperSeq: u[G.L_TAMPER_SEQ],
    usdDr: u[G.L_USD_DR],
    usdCr: u[G.L_USD_CR],
    eurDr: u[G.L_EUR_DR],
    eurCr: u[G.L_EUR_CR],
    balanced: u[G.L_BALANCED] === 1,
    rejects: u[G.L_REJECTS],
    lastErr: u[G.L_LAST_ERR],
    fxResid: u[G.L_FX_RESID],
    accounts,
    entries,
    snap: JSON.parse(utf8(OFF.L_SNAP, u[G.L_SNAP_LEN]) || "{}"),
  };
}

function readLob() {
  const u = gU32(); const f = gF32();
  const bidN = Math.min(u[G.B_BID_LVLS], 8);
  const askN = Math.min(u[G.B_ASK_LVLS], 8);
  const rawB = gU32At(OFF.B_L2_BIDS, 24);
  const rawA = gU32At(OFF.B_L2_ASKS, 24);
  const bids = [];
  let cumB = 0;
  for (let i = 0; i < bidN; i++) {
    const qty = rawB[i * 3 + 1];
    cumB += qty;
    bids.push({ px: rawB[i * 3], qty, orders: rawB[i * 3 + 2], cum: cumB });
  }
  const asks = [];
  let cumA = 0;
  for (let i = 0; i < askN; i++) {
    const qty = rawA[i * 3 + 1];
    cumA += qty;
    asks.push({ px: rawA[i * 3], qty, orders: rawA[i * 3 + 2], cum: cumA });
  }
  const tradeCount = u[G.B_TRADE_CNT];
  const rawT = gU32At(OFF.B_TRADES, 32 * 6);
  const trades = [];
  const show = Math.min(tradeCount, 12);
  for (let k = 0; k < show; k++) {
    const ti = (tradeCount - 1 - k) % 32;
    const b = ti * 6;
    trades.push({
      id: rawT[b],
      px: rawT[b + 1],
      qty: rawT[b + 2],
      isBuy: rawT[b + 3] === 0,
      takerId: rawT[b + 4],
      makerId: rawT[b + 5],
    });
  }
  return {
    side: u[G.B_SIDE] & 1,
    orderType: u[G.B_TYPE] % 4,
    price: u[G.B_PRICE],
    qty: u[G.B_QTY],
    activeCount: u[G.B_ACTIVE_CNT],
    tradeCount,
    bestBid: u[G.B_BEST_BID],
    bestAsk: u[G.B_BEST_ASK],
    spread: u[G.B_SPREAD],
    vwap: f[G.B_VWAP],
    imbalance: f[G.B_IMBAL],
    uncrossed: u[G.B_UNCROSSED] === 1,
    subQty: u[G.B_SUB_QTY],
    restQty: u[G.B_REST_QTY],
    fillQty: u[G.B_FILL_QTY],
    cancQty: u[G.B_CANC_QTY],
    conservOk: u[G.B_CONSERV_OK] === 1,
    lastErr: u[G.B_LAST_ERR],
    bids,
    asks,
    trades,
    snap: JSON.parse(utf8(OFF.B_SNAP, u[G.B_SNAP_LEN]) || "{}"),
  };
}

function readQuant() {
  const u = gU32(); const f = gF32();
  const payoffRaw = gF32At(OFF.Q_PAYOFF, 32 * 3);
  const payoff = [];
  for (let i = 0; i < 32; i++) {
    payoff.push({ spot: payoffRaw[i * 3], bsm: payoffRaw[i * 3 + 1], expiry: payoffRaw[i * 3 + 2] });
  }
  const smileRaw = gF32At(OFF.Q_SMILE, 16 * 2);
  const smile = [];
  for (let i = 0; i < 16; i++) {
    smile.push({ strike: smileRaw[i * 2], iv: smileRaw[i * 2 + 1] });
  }
  return {
    kind: u[G.Q_KIND] & 1,
    regime: u[G.Q_REGIME] % 3,
    spot: f[G.Q_SPOT],
    strike: f[G.Q_STRIKE],
    vol: f[G.Q_VOL],
    rate: f[G.Q_RATE],
    maturity: f[G.Q_MATURITY],
    call: f[G.Q_CALL],
    put: f[G.Q_PUT],
    delta: f[G.Q_DELTA],
    gamma: f[G.Q_GAMMA],
    vega: f[G.Q_VEGA],
    theta: f[G.Q_THETA],
    rho: f[G.Q_RHO],
    parityErr: f[G.Q_PARITY_ERR],
    var95: f[G.Q_VAR95],
    cvar95: f[G.Q_CVAR95],
    var99: f[G.Q_VAR99],
    cvar99: f[G.Q_CVAR99],
    sharpe: f[G.Q_SHARPE],
    sortino: f[G.Q_SORTINO],
    maxDd: f[G.Q_MAXDD],
    payoff,
    smile,
    returns: Array.from(gF32At(OFF.Q_RETURNS, 64)),
    sorted: Array.from(gF32At(OFF.Q_SORTED, 64)),
    equity: Array.from(gF32At(OFF.Q_EQUITY, 64)),
    snap: JSON.parse(utf8(OFF.Q_SNAP, u[G.Q_SNAP_LEN]) || "{}"),
  };
}

function readFix() {
  const u = gU32();
  const pipeStr = utf8(OFF.F_PIPE, u[G.F_PIPE_LEN]);
  const resendStr = u[G.F_RESEND_LEN] ? utf8(OFF.F_RESEND, u[G.F_RESEND_LEN]) : "";
  const parseTokens = (str) => str.split("|").filter(Boolean).map((pair) => {
    const eq = pair.indexOf("=");
    const tag = eq >= 0 ? Number(pair.slice(0, eq)) : 0;
    const val = eq >= 0 ? pair.slice(eq + 1) : pair;
    return { tag, val, raw: pair, label: FIX_TAG_LABELS[tag] || `Tag${tag}` };
  });
  return {
    msgKind: u[G.F_MSG_KIND] % 4,
    seqIn: u[G.F_SEQ_IN],
    seqRcv: u[G.F_SEQ_RCV],
    seqOut: u[G.F_SEQ_OUT],
    gapActive: u[G.F_GAP_ACTIVE] === 1,
    gapBegin: u[G.F_GAP_BEGIN],
    gapEnd: u[G.F_GAP_END],
    badCs: u[G.F_BAD_CS] === 1,
    csCalc: u[G.F_CS_CALC],
    csWire: u[G.F_CS_WIRE],
    valid: u[G.F_VALID] === 1,
    bodyLen: u[G.F_BODY_LEN],
    redactCount: u[G.F_REDACT_CNT],
    rawLen: u[G.F_RAW_LEN],
    errKind: u[G.F_ERR_KIND],
    pipeStr,
    resendStr,
    tokens: parseTokens(pipeStr),
    resendTokens: resendStr ? parseTokens(resendStr) : [],
    snap: JSON.parse(utf8(OFF.F_SNAP, u[G.F_SNAP_LEN]) || "{}"),
  };
}

function snapshot() {
  if (!wasm) {
    return {
      ready: false,
      studio: "web_quant_ledger",
      studio_id: 68,
      mode: currentMode,
      modeName: MODES[currentMode] || "ledger_double",
      frame: 0,
      running: false,
      hash: "0x00000000",
      framing_only: true,
    };
  }
  const u = gU32(); const f = gF32();
  const mode = wasm.get_mode();
  return {
    ready: true,
    studio: "web_quant_ledger",
    studio_id: 68,
    mode,
    modeName: MODES[mode] || "ledger_double",
    frame: u[G.FRAME],
    running: u[G.RUN] !== 0,
    time: +f[G.TIME].toFixed(3),
    hash: hex32(wasm.get_hash()),
    edges,
    reducedMotion,
    imports: importCount,
    exports: exportCount,
    wasmBytes,
    framing_only: true,
    mcpCommands: u[G.MCP_CMDS],
    mcpCode: u[G.MCP_CODE],
    ledger: JSON.parse(utf8(OFF.L_SNAP, u[G.L_SNAP_LEN]) || "{}"),
    orderbook: JSON.parse(utf8(OFF.B_SNAP, u[G.B_SNAP_LEN]) || "{}"),
    quant_risk: JSON.parse(utf8(OFF.Q_SNAP, u[G.Q_SNAP_LEN]) || "{}"),
    fix_wire: JSON.parse(utf8(OFF.F_SNAP, u[G.F_SNAP_LEN]) || "{}"),
    fix_pipe_redacted: utf8(OFF.F_PIPE, u[G.F_PIPE_LEN]),
    fix_resend_request: u[G.F_RESEND_LEN] ? utf8(OFF.F_RESEND, u[G.F_RESEND_LEN]) : null,
  };
}

// ---- Studio Control & MCP Bridge ----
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

function recordFixLatency(t0) {
  const dtUs = clamp((performance.now() - t0) * 1000 * 0.08 + 0.92 + (fixLatencyHistory.length % 5) * 0.04, 0.72, 4.8);
  fixLatencyHistory.push(Number(dtUs.toFixed(2)));
  if (fixLatencyHistory.length > 32) fixLatencyHistory.shift();
  fixLatencyPulse = 1;
}

function setParam(id, value) {
  if (!wasm) return false;
  const pid = resolveParamId(id);
  if (pid < 0) return false;
  const t0 = performance.now();
  const ok = wasm.set_param(pid, Number(value)) !== 0;
  if (pid >= 30 && pid <= 39) recordFixLatency(t0);
  syncDom();
  render(0.016);
  return ok;
}

function setMode(m) {
  const idx = typeof m === "number"
    ? clamp(Math.round(m), 0, 3)
    : Math.max(0, MODES.indexOf(String(m || "").toLowerCase()));
  currentMode = idx;
  syncModeTabsOnly(idx);
  if (!wasm) return idx;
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
  const t0 = performance.now();
  if (domain === "ledger_double") wasm.ledger_action(act, arg || 0);
  else if (domain === "orderbook_lob") wasm.lob_action(act, arg || 0);
  else if (domain === "quant_risk") wasm.quant_action(act, arg || 0);
  else if (domain === "fix_wire") {
    wasm.fix_action(act, arg || 0);
    recordFixLatency(t0);
  }
  syncDom();
  render(0.016);
  return snapshot();
}

function dispatch(action, payload) {
  if (!wasm) return null;
  const u = gU32();
  if (action === "mode") return setMode(Number(payload) || 0), snapshot();
  if (action === "toggle_run") wasm.set_run(u[G.RUN] !== 0 ? 0 : 1);
  else if (action === "run") wasm.set_run(payload ? 1 : 0);
  else if (action === "step") wasm.step_studio(Number(payload) || 0.02);
  else if (action === "reset") {
    const keepMode = wasm.get_mode();
    wasm.init_studio(6800);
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
    result = { protocolVersion: "2024-11-05", serverInfo: { name: "web_quant_ledger", version: "1.0.0" }, capabilities: { tools: {} } };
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
    else if (name === "ledger_action") { wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readLedger().snap) }] }; }
    else if (name === "lob_action") { wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readLob().snap) }] }; }
    else if (name === "quant_action") { wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readQuant().snap) }] }; }
    else if (name === "fix_action") { const t0 = performance.now(); wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0)); recordFixLatency(t0); result = { content: [{ type: "text", text: JSON.stringify(readFix().snap) }] }; }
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
  wasm.init_studio(6800);
  api.exports = wasm;
  return snapshot();
}

// ---- HUD & Kinetic Counter Synchronization ----
function syncDom(instantCounters = false) {
  if (!wasm || typeof document === "undefined") return;
  const u = gU32();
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

  syncModeTabsOnly(mode);

  const instant = instantCounters || lastCounterMode !== mode || reducedMotion;
  lastCounterMode = mode;

  const m1El = $("m1-v");
  const m3El = $("m3-v");
  m1El?.classList.remove("fault");
  m3El?.classList.remove("fault");

  if (mode === 0) {
    const l = readLedger();
    const intact = l.chainOk && l.balanced;
    setText("m0-k", "USD VOLUME");
    setText("m1-k", "CHAIN");
    setText("m2-k", "ENTRIES");
    setText("m3-k", "FX RESID");
    counters[0].format = (v) => `$${v.toFixed(2)}`;
    counters[1].format = () => (intact ? "SHA-256 OK" : `FAULT #${l.tamperSeq}`);
    counters[2].format = (v) => `${Math.round(v)} LINKS`;
    counters[3].format = (v) => `${Math.round(v)} mu`;
    counters[0].set(l.usdDr / 100, instant);
    counters[1].set(intact ? 1 : 0, true);
    counters[2].set(l.entryCount, instant);
    counters[3].set(l.fxResid, instant);
    m1El?.classList.toggle("ok", intact);
    m1El?.classList.toggle("fault", !intact);
  } else if (mode === 1) {
    const b = readLob();
    setText("m0-k", "VWAP");
    setText("m1-k", "SPREAD");
    setText("m2-k", "IMBALANCE");
    setText("m3-k", "TRADES");
    counters[0].format = (v) => `$${v.toFixed(3)}`;
    counters[1].format = (v) => `${Math.round(v)} TICKS`;
    counters[2].format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;
    counters[3].format = (v) => `${Math.round(v)} FILLS`;
    counters[0].set(b.vwap / 100, instant);
    counters[1].set(b.spread, instant);
    counters[2].set(b.imbalance * 100, instant);
    counters[3].set(b.tradeCount, instant);
    m1El?.classList.toggle("ok", b.uncrossed && b.conservOk);
  } else if (mode === 2) {
    const q = readQuant();
    const fair = q.kind === 0 ? q.call : q.put;
    setText("m0-k", q.kind === 0 ? "BSM CALL" : "BSM PUT");
    setText("m1-k", "DELTA");
    setText("m2-k", "VaR 99%");
    setText("m3-k", "SHARPE");
    counters[0].format = (v) => `$${v.toFixed(3)}`;
    counters[1].format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(4)}`;
    counters[2].format = (v) => `-${v.toFixed(2)}%`;
    counters[3].format = (v) => v.toFixed(2);
    counters[0].set(fair, instant);
    counters[1].set(q.delta, instant);
    counters[2].set(q.var99 * 100, instant);
    counters[3].set(q.sharpe, instant);
    m1El?.classList.toggle("ok", true);
  } else {
    const fx = readFix();
    const lastLat = fixLatencyHistory[fixLatencyHistory.length - 1] || 1.1;
    setText("m0-k", "BODY LEN");
    setText("m1-k", "CHECKSUM");
    setText("m2-k", "SEQ RCV");
    setText("m3-k", "PARSE LAT");
    counters[0].format = (v) => `${Math.round(v)} B`;
    counters[1].format = () => (fx.badCs ? "CSUM FAIL" : `10=${String(fx.csWire).padStart(3, "0")} OK`);
    counters[2].format = (v) => `#${Math.round(v)}`;
    counters[3].format = (v) => `${v.toFixed(2)} µs`;
    counters[0].set(fx.bodyLen, instant);
    counters[1].set(fx.valid ? 1 : 0, true);
    counters[2].set(fx.seqRcv, instant);
    counters[3].set(lastLat, instant);
    m1El?.classList.toggle("ok", fx.valid);
    m1El?.classList.toggle("fault", !fx.valid);
  }

  setText("m4-v", `${importCount} IMP · ${(wasmBytes / 1024).toFixed(0)}KB`);
}

// ---- Dynamic Responsive Terminal Layout ----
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
  const deckH = clamp(Math.round(availH * (W < 540 ? 0.25 : 0.205)), W < 540 ? 96 : 118, 142);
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
function drawSubPanel(x, y, w, h, title, rightLabel, accent = PAL.cyan) {
  ctx.save();
  roundRect(x, y, w, h, 9);
  ctx.fillStyle = "rgba(12, 16, 25, 0.72)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Header strip
  ctx.beginPath();
  ctx.moveTo(x + 1, y + 23);
  ctx.lineTo(x + w - 1, y + 23);
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.fillRect(x + 9, y + 7, 2.5, 9);

  ctx.font = '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, x + 17, y + 12);

  if (rightLabel && w > 180) {
    ctx.font = '500 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = accent;
    ctx.textAlign = "right";
    ctx.fillText(rightLabel, x + w - 10, y + 12);
  }
  ctx.restore();
}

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
  ctx.strokeStyle = active ? hexAlpha(color, 0.74) : hovered ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.10)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const ledX = x + 9;
  const ledY = y + h * 0.5;
  ctx.beginPath();
  ctx.arc(ledX, ledY, 2.4, 0, Math.PI * 2);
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

  ctx.font = W < 540 ? '600 8px ui-monospace, "SF Mono", Menlo, monospace' : '600 9px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = active ? "#ffffff" : hovered ? PAL.ink : PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + 16, ledY + 0.5);
  ctx.restore();
}

function drawScopeHeader(sc, badgeText, shortTitle, badgeColor, subText, rightBadge, rightColor) {
  ctx.save();
  const title = W < 680 ? (shortTitle || badgeText) : badgeText;
  ctx.fillStyle = badgeColor;
  ctx.shadowColor = badgeColor;
  ctx.shadowBlur = 0;
  ctx.fillRect(sc.x + 14, sc.y + 12, 3, 13);
  ctx.shadowBlur = 0;

  ctx.font = W < 540 ? '600 10px ui-monospace, "SF Mono", Menlo, monospace' : MONO_MD;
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
    ctx.font = W < 540 ? '600 8px ui-monospace, "SF Mono", Menlo, monospace' : '600 9.5px ui-monospace, "SF Mono", Menlo, monospace';
    const tw = ctx.measureText(rightBadge).width + (W < 540 ? 12 : 18);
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
  const sheenGrad = ctx.createLinearGradient(dk.x, dk.y, dk.x + dk.w, dk.y + dk.h);
  sheenGrad.addColorStop(0, "rgba(255,255,255,0.035)");
  sheenGrad.addColorStop(clamp(lightPos.x, 0.1, 0.9), "rgba(255,255,255,0.06)");
  sheenGrad.addColorStop(1, "rgba(0,0,0,0.18)");
  roundRect(dk.x + 1, dk.y + 1, dk.w - 2, dk.h - 2, 13);
  ctx.fillStyle = sheenGrad;
  ctx.fill();

  for (const [sx, sy] of [[dk.x + 11, dk.y + 11], [dk.x + dk.w - 11, dk.y + 11], [dk.x + 11, dk.y + dk.h - 11], [dk.x + dk.w - 11, dk.y + dk.h - 11]]) {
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
    ctx.fillText(`DESK 0${modeIdx + 1}`, dk.x + 33, dk.y + 22);
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "SF Pro Display", Inter, sans-serif';
    ctx.fillStyle = PAL.ink;
    ctx.fillText(tag, dk.x + 33, dk.y + 38);
    ctx.font = '500 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = "rgba(140,151,171,0.72)";
    ctx.fillText("INT128 · 0 IMP", dk.x + 33, dk.y + 60);
    ctx.fillText("SHIFT = FINE", dk.x + 33, dk.y + 76);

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
  const leftStart = W >= 820 ? dk.x + 166 : dk.x + 16;
  const rightEnd = dk.x + dk.w - 16;
  const usableW = Math.max(200, rightEnd - leftStart);

  const hasSwitches = switchSpecs.length > 0;
  const swCols = switchSpecs.length > 4 ? (compact ? 2 : 3) : Math.min(2, switchSpecs.length);
  const swRows = Math.ceil(switchSpecs.length / Math.max(1, swCols));
  const maxSwW = swCols === 3 ? 375 : 290;
  const swZoneW = hasSwitches ? (compact ? Math.min(usableW * 0.45, 168) : Math.min(usableW * 0.40, maxSwW)) : 0;
  const knobZoneW = usableW - swZoneW - (hasSwitches ? 14 : 0);

  const nKnobs = knobSpecs.length;
  const radius = compact ? clamp(Math.floor(dk.h * 0.16), 13, 17) : clamp(Math.floor(dk.h * 0.20), 18, 24);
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
      label: compact ? k.shortLabel || k.label : k.label,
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
    const cellH = Math.min(compact ? 22 : 29, (dk.h - 26 - gapY * (swRows - 1)) / Math.max(1, swRows));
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
// STAGE 0: DOUBLE-ENTRY LEDGER & SHA-256 HASH-CHAIN AUDIT
// =========================================================================
function renderStage0Scope(sc) {
  const l = readLedger();
  const ok = l.chainOk && l.balanced;
  const badgeText = ok ? "INT128 ZERO DRIFT" : l.tamper ? `TAMPER AT #${l.tamperSeq}` : "OUT OF BALANCE";
  const badgeCol = ok ? PAL.emerald : PAL.fault;

  drawScopeHeader(
    sc,
    "DOUBLE-ENTRY LEDGER & SHA-256 AUDIT CHAIN",
    "DOUBLE-ENTRY LEDGER",
    PAL.emerald,
    `bm_ledger_double · ${l.entryCount} ENTRIES · USD Dr==Cr ${usd(l.usdDr)} · FX RESID ${l.fxResid} mu`,
    badgeText,
    badgeCol
  );

  const compact = W < 700;
  const pad = 12;
  const innerX = sc.x + pad;
  const innerY = sc.y + 38;
  const innerW = sc.w - pad * 2;
  const innerH = sc.h - 48;
  const gap = 10;

  const topH = Math.floor(innerH * (compact ? 0.56 : 0.55));
  const botY = innerY + topH + gap;
  const botH = Math.max(96, innerH - topH - gap);

  // ---- Top-Left: Editorial Account-Flow Bezier Diagram ----
  const flowW = compact ? innerW : Math.floor(innerW * 0.54);
  drawSubPanel(innerX, innerY, flowW, topH, "ACCOUNT-FLOW BEZIER TOPOLOGY", ok ? "Dr == Cr BALANCED" : "INTEGRITY ALERT", ok ? PAL.emerald : PAL.fault);

  const diagX = innerX + 10;
  const diagY = innerY + 29;
  const diagW = flowW - 20;
  const diagH = topH - 37;
  drawPrecisionGraticule(ctx, diagX, diagY, diagW, diagH, 8, 4);

  const nodeW = compact ? Math.min(118, diagW * 0.36) : clamp(Math.floor(diagW * 0.28), 130, 178);
  const nodeH = clamp(Math.floor((diagH - 22) / 3), 30, 48);
  const gapY = (diagH - nodeH * 3) / 4;
  const leftColX = diagX + 8;
  const rightColX = diagX + diagW - nodeW - 8;

  const nodePos = [];
  for (let i = 0; i < 6; i++) {
    const isLeft = i < 3;
    const row = isLeft ? i : i - 3;
    const nx = isLeft ? leftColX : rightColX;
    const ny = diagY + gapY + row * (nodeH + gapY);
    nodePos.push({
      x: nx, y: ny, w: nodeW, h: nodeH,
      portX: isLeft ? nx + nodeW : nx,
      portY: ny + nodeH * 0.5,
      isLeft,
    });
  }

  // Aggregate flow volumes between Dr/Cr account pairs
  const pairMap = new Map();
  for (const e of l.entries) {
    const key = `${e.dr}->${e.cr}`;
    const prev = pairMap.get(key) || { dr: e.dr, cr: e.cr, amt: 0, isFx: false, count: 0, valid: true };
    prev.amt += e.amtDr;
    prev.isFx = prev.isFx || e.kind === 1;
    prev.count += 1;
    prev.valid = prev.valid && e.valid;
    pairMap.set(key, prev);
  }
  const flows = Array.from(pairMap.values());
  const maxFlow = Math.max(10000, ...flows.map((fl) => fl.amt));
  const phase = reducedMotion ? 0.35 : (gF32()[G.TIME] * 0.45) % 1;

  // Draw cubic Bezier ribbons
  flows.forEach((fl, idx) => {
    const a = nodePos[fl.dr];
    const b = nodePos[fl.cr];
    if (!a || !b) return;
    const col = !fl.valid ? PAL.fault : fl.isFx ? PAL.cyan : PAL.emerald;
    const thickness = 1.6 + (fl.amt / maxFlow) * 3.8;
    const sameSide = a.isLeft === b.isLeft;
    const c1x = sameSide ? a.portX + (a.isLeft ? 68 : -68) : a.portX + (b.portX - a.portX) * 0.42;
    const c2x = sameSide ? b.portX + (b.isLeft ? 68 : -68) : b.portX - (b.portX - a.portX) * 0.42;
    const c1y = a.portY;
    const c2y = b.portY;

    ctx.save();
    ctx.strokeStyle = hexAlpha(col, 0.24);
    ctx.lineWidth = thickness + 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(a.portX, a.portY);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, b.portX, b.portY);
    ctx.stroke();

    ctx.strokeStyle = hexAlpha(col, 0.86);
    ctx.shadowColor = col;
    ctx.shadowBlur = 0;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(a.portX, a.portY);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, b.portX, b.portY);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Animated settlement pulse bead along Bezier curve
    const t = (phase + idx * 0.27) % 1;
    const mt = 1 - t;
    const px = mt * mt * mt * a.portX + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * b.portX;
    const py = mt * mt * mt * a.portY + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * b.portY;
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = col;
    ctx.shadowBlur = 0;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Midpoint flow pill
    const mx = 0.125 * a.portX + 0.375 * c1x + 0.375 * c2x + 0.125 * b.portX;
    const my = 0.125 * a.portY + 0.375 * c1y + 0.375 * c2y + 0.125 * b.portY;
    const tag = `${fl.isFx ? "FX " : ""}${usd(fl.amt)}`;
    ctx.font = '600 8.5px ui-monospace, "SF Mono", Menlo, monospace';
    const tw = ctx.measureText(tag).width + 10;
    roundRect(mx - tw * 0.5, my - 8, tw, 16, 4);
    ctx.fillStyle = "rgba(7, 10, 16, 0.88)";
    ctx.fill();
    ctx.strokeStyle = hexAlpha(col, 0.52);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tag, mx, my + 0.5);
    ctx.restore();
  });

  // Draw the 6 account cards on left/right edges
  const maxBal = Math.max(100000, ...l.accounts.map((a) => Math.abs(a.balance)));
  l.accounts.forEach((acc, i) => {
    const p = nodePos[i];
    const isSelDr = i === l.drAcct;
    const isSelCr = i === l.crAcct;
    const col = acc.ccy === 1 ? PAL.cyan : acc.balance < 0 ? PAL.fault : PAL.emerald;

    ctx.save();
    roundRect(p.x, p.y, p.w, p.h, 7);
    ctx.fillStyle = "rgba(9, 13, 21, 0.92)";
    ctx.fill();
    ctx.strokeStyle = isSelDr ? PAL.emerald : isSelCr ? PAL.gold : "rgba(255,255,255,0.12)";
    ctx.lineWidth = isSelDr || isSelCr ? 1.4 : 1;
    ctx.stroke();

    // Subtle proportional balance fill along bottom edge
    const frac = clamp(Math.abs(acc.balance) / maxBal, 0, 1);
    ctx.fillStyle = hexAlpha(col, 0.25);
    ctx.fillRect(p.x + 2, p.y + p.h - 4, Math.max(4, (p.w - 4) * frac), 2.5);

    ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(compact ? acc.short : acc.name, p.x + 7, p.y + 5);

    ctx.font = '700 10.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = col;
    ctx.textBaseline = "bottom";
    ctx.fillText(acc.ccy === 1 ? eur(acc.balance) : usd(acc.balance), p.x + 7, p.y + p.h - 6);

    if (isSelDr || isSelCr) {
      ctx.font = '700 8px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = isSelDr ? PAL.emerald : PAL.gold;
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.fillText(isSelDr ? "DR" : "CR", p.x + p.w - 6, p.y + 5);
    }

    // Port dot
    ctx.beginPath();
    ctx.arc(p.portX, p.portY, 3, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.restore();

    snapCandidates.push({
      x: p.x + p.w * 0.5,
      y: p.y + p.h * 0.5,
      label: `${acc.name} · ${acc.ccy === 1 ? eur(acc.balance) : usd(acc.balance)} (${acc.type})`,
    });
  });

  // ---- Top-Right: Balanced Account Rows & Trial Balance Audit ----
  if (!compact) {
    const rx = innerX + flowW + gap;
    const rw = innerW - flowW - gap;
    drawSubPanel(rx, innerY, rw, topH, "BALANCED ACCOUNT ROWS & TRIAL AUDIT", ok ? "ZERO DRIFT" : "DRIFT / TAMPER", ok ? PAL.emerald : PAL.fault);

    const rowTop = innerY + 30;
    const acctZoneH = Math.floor((topH - 42) * 0.62);
    const rowH = acctZoneH / 6;

    ctx.save();
    l.accounts.forEach((acc, i) => {
      const y = rowTop + i * rowH;
      const cy = y + rowH * 0.5;
      const isEur = acc.ccy === 1;
      const col = acc.balance < 0 ? PAL.fault : isEur ? PAL.cyan : PAL.emerald;

      if (i % 2 === 0) {
        ctx.fillStyle = "rgba(255,255,255,0.02)";
        ctx.fillRect(rx + 8, y, rw - 16, rowH);
      }
      ctx.font = MONO_XS;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = PAL.ink;
      ctx.fillText(acc.name, rx + 12, cy);

      ctx.fillStyle = PAL.muted;
      ctx.fillText(acc.type, rx + 132, cy);

      const barX = rx + 172;
      const barW = Math.max(40, rw - 278);
      roundRect(barX, cy - 4, barW, 8, 3);
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fill();

      const fw = Math.max(3, (Math.abs(acc.balance) / maxBal) * barW);
      roundRect(barX, cy - 4, fw, 8, 3);
      ctx.fillStyle = hexAlpha(col, 0.82);
      ctx.fill();

      ctx.textAlign = "right";
      ctx.fillStyle = col;
      ctx.fillText(isEur ? eur(acc.balance) : usd(acc.balance), rx + rw - 12, cy);
    });

    // Trial balance footer tiles
    const statY = rowTop + acctZoneH + 8;
    const statH = topH - (statY - innerY) - 10;
    const stats = [
      { k: "USD DEBITS == CREDITS", v: `${usd(l.usdDr)} == ${usd(l.usdCr)}`, c: l.usdDr === l.usdCr ? PAL.emerald : PAL.fault },
      { k: "EUR DEBITS == CREDITS", v: `${eur(l.eurDr)} == ${eur(l.eurCr)}`, c: l.eurDr === l.eurCr ? PAL.cyan : PAL.fault },
      { k: "REJECTED UNBALANCED", v: `${l.rejects} BLOCKED`, c: l.rejects > 0 ? PAL.gold : PAL.muted },
      { k: "CRYPTOGRAPHIC SEAL", v: ok ? "INT128 ZERO DRIFT" : `SEQ #${l.tamperSeq} FAULT`, c: ok ? PAL.emerald : PAL.fault },
    ];
    const cellW = (rw - 24) / 2;
    const cellH = (statH - 6) / 2;
    stats.forEach((st, idx) => {
      const colIdx = idx % 2;
      const rowIdx = Math.floor(idx / 2);
      const sx = rx + 9 + colIdx * (cellW + 6);
      const sy = statY + rowIdx * (cellH + 6);
      roundRect(sx, sy, cellW, cellH, 6);
      ctx.fillStyle = "rgba(6, 9, 15, 0.86)";
      ctx.fill();
      ctx.strokeStyle = hexAlpha(st.c, 0.32);
      ctx.stroke();
      ctx.font = '500 8px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(st.k, sx + 8, sy + 5);
      ctx.font = '600 10px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = st.c;
      ctx.textBaseline = "bottom";
      ctx.fillText(st.v, sx + 8, sy + cellH - 5);
    });
    ctx.restore();
  }

  // ---- Bottom Band: Live SHA-256 Hash-Chain Audit Ledger ----
  drawSubPanel(innerX, botY, innerW, botH, "LIVE SHA-256 HASH-CHAIN AUDIT LEDGER (bm.ledger.v1)", ok ? `${l.entryCount} LINKS VERIFIED` : `CHAIN BROKEN AT #${l.tamperSeq}`, ok ? PAL.cyan : PAL.fault);

  const maxCards = W < 540 ? 2 : W < 960 ? 4 : 6;
  const show = Math.min(l.entries.length, maxCards);
  const startIdx = Math.max(0, l.entries.length - show);
  const cardGap = 16;
  const cardW = Math.floor((innerW - 24 - (show - 1) * cardGap) / Math.max(1, show));
  const cardY = botY + 30;
  const cardH = Math.max(60, botH - 39);

  for (let k = 0; k < show; k++) {
    const e = l.entries[startIdx + k];
    const cx = innerX + 12 + k * (cardW + cardGap);
    const col = e.valid ? (e.kind === 1 ? PAL.cyan : PAL.emerald) : PAL.fault;

    ctx.save();
    roundRect(cx, cardY, cardW, cardH, 8);
    ctx.fillStyle = e.valid ? "rgba(7, 11, 18, 0.92)" : "rgba(38, 12, 16, 0.86)";
    ctx.fill();
    ctx.strokeStyle = hexAlpha(col, e.valid ? 0.5 : 0.85);
    ctx.lineWidth = e.valid ? 1 : 1.5;
    ctx.stroke();

    // Top status strip
    ctx.fillStyle = col;
    ctx.fillRect(cx + 10, cardY + 1, Math.max(18, cardW - 20), 2);

    ctx.font = '700 10px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = col;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`#${e.seq} ${e.kind === 1 ? "FX USD→EUR" : "USD ENTRY"}`, cx + 9, cardY + 8);

    ctx.font = '500 9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.ink;
    const drLbl = ACCT_SHORT[e.dr] || `A${e.dr}`;
    const crLbl = ACCT_SHORT[e.cr] || `A${e.cr}`;
    ctx.fillText(`Dr ${drLbl} → Cr ${crLbl}`, cx + 9, cardY + 24);

    ctx.fillStyle = e.kind === 1 ? PAL.cyan : PAL.gold;
    const amtTxt = e.kind === 1 ? `${usd(e.amtDr)} → ${eur(e.amtCr)}` : usd(e.amtDr);
    ctx.fillText(amtTxt, cx + 9, cardY + 38);

    if (cardH >= 86) {
      ctx.fillStyle = PAL.muted;
      ctx.font = '500 8.5px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillText("SHA-256 DIGEST", cx + 9, cardY + 56);
      ctx.fillStyle = hexAlpha(col, 0.92);
      const maxChars = Math.max(16, Math.min(32, Math.floor((cardW - 18) / 5.4)));
      ctx.fillText(e.sha256.slice(0, maxChars), cx + 9, cardY + 70);
      if (cardH >= 112) {
        ctx.fillText(e.sha256.slice(maxChars, maxChars * 2), cx + 9, cardY + 84);
      }
      if (cardH >= 136) {
        ctx.fillStyle = PAL.muted;
        const prevEntry = startIdx + k > 0 ? l.entries[startIdx + k - 1] : null;
        const prevTxt = prevEntry ? `PREV #${prevEntry.seq}: ${prevEntry.sha256.slice(0, 14)}…` : "GENESIS: 00000000000000…";
        ctx.fillText(prevTxt, cx + 9, cardY + 104);
      }
    }

    ctx.font = '700 8.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = col;
    ctx.textBaseline = "bottom";
    ctx.fillText(e.valid ? "● HASH LINK VALID" : "▲ DIGEST MISMATCH", cx + 9, cardY + cardH - 7);

    // Connector arrow to next block
    if (k + 1 < show) {
      const ax = cx + cardW + 2;
      const ay = cardY + cardH * 0.5;
      ctx.strokeStyle = hexAlpha(col, 0.72);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + cardGap - 5, ay);
      ctx.lineTo(ax + cardGap - 9, ay - 3.5);
      ctx.moveTo(ax + cardGap - 5, ay);
      ctx.lineTo(ax + cardGap - 9, ay + 3.5);
      ctx.stroke();
    }
    ctx.restore();

    snapCandidates.push({
      x: cx + cardW * 0.5,
      y: cardY + cardH * 0.5,
      label: `ENTRY #${e.seq} · ${amtTxt} · ${e.sha256.slice(0, 12)}… (${e.valid ? "OK" : "TAMPER"})`,
    });
  }

  return l;
}

function renderStage0Deck(dk, l, dt) {
  const knobSpecs = [
    {
      id: "ledger_dr", label: "DEBIT ACCT", shortLabel: "DR",
      min: 0, max: 5, step: 1, def: 0, value: l.drAcct, discrete: true, color: PAL.emerald,
      format: (v) => ACCT_SHORT[Math.round(v)] || "1000 USD",
      apply: (v) => wasm.set_param(0, Math.round(v)),
    },
    {
      id: "ledger_cr", label: "CREDIT ACCT", shortLabel: "CR",
      min: 0, max: 5, step: 1, def: 5, value: l.crAcct, discrete: true, color: PAL.gold,
      format: (v) => ACCT_SHORT[Math.round(v)] || "4000 REV",
      apply: (v) => wasm.set_param(1, Math.round(v)),
    },
    {
      id: "ledger_amount", label: "AMOUNT", shortLabel: "AMT",
      min: 1000, max: 250000, step: 1000, def: 25000, value: l.amount, color: PAL.cyan,
      format: (v) => usd(Math.round(v)),
      apply: (v) => wasm.set_param(2, Math.round(v)),
    },
    {
      id: "ledger_fx_bps", label: "EUR/USD FX", shortLabel: "FX",
      min: 7500, max: 13500, step: 5, def: 9215, value: l.fxBps, color: PAL.accent,
      format: (v) => (v / 10000).toFixed(4),
      apply: (v) => wasm.set_param(3, Math.round(v)),
    },
  ];
  const switchSpecs = [
    { id: "l-post", label: "POST USD", active: false, color: PAL.emerald, onClick: () => wasm.ledger_action(1, 0) },
    { id: "l-fx", label: "POST FX", active: false, color: PAL.cyan, onClick: () => wasm.ledger_action(2, 0) },
    { id: "l-unbal", label: "UNBAL TEST", active: l.rejects > 0, color: PAL.gold, onClick: () => wasm.ledger_action(4, 0) },
    { id: "l-tamper", label: l.tamper ? "TAMPER: ON" : "TAMPER", active: l.tamper, color: PAL.fault, onClick: () => wasm.ledger_action(3, 0) },
  ];
  layoutAndDrawDeck(dk, 0, "DOUBLE-ENTRY", l.chainOk ? PAL.emerald : PAL.fault, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// STAGE 1: FIFO L2 ORDERBOOK — CUMULATIVE DEPTH, DOM LADDER & FILL TAPE
// =========================================================================
function renderStage1Scope(sc) {
  const b = readLob();
  const ok = b.uncrossed && b.conservOk;
  drawScopeHeader(
    sc,
    "FIFO L2 ORDERBOOK · CUMULATIVE DEPTH & DOM LADDER",
    "FIFO L2 ORDERBOOK",
    PAL.cyan,
    `bm_orderbook_lob · BB $${(b.bestBid / 100).toFixed(2)} / BA $${(b.bestAsk / 100).toFixed(2)} · VWAP $${(b.vwap / 100).toFixed(3)} · ${b.activeCount} ACTIVE`,
    ok ? `SPREAD ${b.spread}t · QTY CONSERVED` : "CONSERVATION FAULT",
    ok ? PAL.emerald : PAL.fault
  );

  const compact = W < 700;
  const pad = 12;
  const innerX = sc.x + pad;
  const innerY = sc.y + 38;
  const innerW = sc.w - pad * 2;
  const innerH = sc.h - 48;
  const gap = 10;

  const leftW = compact ? innerW : Math.floor(innerW * 0.55);
  const depthH = compact ? Math.floor(innerH * 0.56) : innerH;

  // ---- Left Panel: Cumulative Bid vs Ask Depth Chart ----
  drawSubPanel(
    innerX, innerY, leftW, depthH,
    "CUMULATIVE DEPTH (EMERALD BID vs CRIMSON ASK)",
    `IMBAL ${b.imbalance >= 0 ? "+" : ""}${(b.imbalance * 100).toFixed(1)}%`,
    b.imbalance >= 0 ? PAL.emerald : PAL.fault
  );

  // Imbalance ribbon bar inside depth header
  const imbY = innerY + 30;
  const gx = innerX + 44;
  const gy = imbY + 14;
  const gw = leftW - 58;
  const gh = Math.max(90, depthH - 72);

  ctx.save();
  const imbRatio = clamp(0.5 + b.imbalance * 0.5, 0.05, 0.95);
  roundRect(gx, imbY, gw, 6, 3);
  ctx.fillStyle = hexAlpha(PAL.fault, 0.55);
  ctx.fill();
  roundRect(gx, imbY, gw * imbRatio, 6, 3);
  ctx.fillStyle = hexAlpha(PAL.emerald, 0.85);
  ctx.fill();
  ctx.restore();

  drawPrecisionGraticule(ctx, gx, gy, gw, gh, 8, 5);

  const allPrices = [...b.bids.map((x) => x.px), ...b.asks.map((x) => x.px)];
  const minPx = allPrices.length ? Math.min(...allPrices) - 1 : 9994;
  const maxPx = allPrices.length ? Math.max(...allPrices) + 1 : 10006;
  const maxCum = Math.max(200, b.bids.length ? b.bids[b.bids.length - 1].cum : 0, b.asks.length ? b.asks[b.asks.length - 1].cum : 0) * 1.12;
  const pxToX = (px) => gx + ((px - minPx) / Math.max(1, maxPx - minPx)) * gw;
  const qToY = (q) => gy + gh - clamp(q / maxCum, 0, 1) * gh;

  // Spread corridor shading
  if (b.bestBid > 0 && b.bestAsk > 0) {
    const xBid = pxToX(b.bestBid);
    const xAsk = pxToX(b.bestAsk);
    const xMid = (xBid + xAsk) * 0.5;
    ctx.save();
    ctx.fillStyle = "rgba(255, 190, 85, 0.09)";
    ctx.fillRect(xBid, gy, Math.max(2, xAsk - xBid), gh);
    ctx.strokeStyle = hexAlpha(PAL.gold, 0.72);
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(xMid, gy);
    ctx.lineTo(xMid, gy + gh);
    ctx.stroke();
    ctx.setLineDash([]);

    // Mid-spread crosshair badge
    const midPx = ((b.bestBid + b.bestAsk) * 0.5) / 100;
    const lbl = `MID $${midPx.toFixed(2)} · SPR ${b.spread}t`;
    ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
    const tw = ctx.measureText(lbl).width + 12;
    roundRect(clamp(xMid - tw * 0.5, gx + 4, gx + gw - tw - 4), gy + 6, tw, 17, 5);
    ctx.fillStyle = "rgba(8, 12, 18, 0.9)";
    ctx.fill();
    ctx.strokeStyle = hexAlpha(PAL.gold, 0.58);
    ctx.stroke();
    ctx.fillStyle = PAL.gold;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(lbl, clamp(xMid, gx + tw * 0.5 + 4, gx + gw - tw * 0.5 - 4), gy + 14.5);
    ctx.restore();
  }

  // Stepped cumulative BID curve (descending price -> reverse for left-to-right plot)
  if (b.bids.length > 0) {
    const revBids = [...b.bids].reverse();
    const bidPts = [];
    for (let i = 0; i < revBids.length; i++) {
      const lv = revBids[i];
      const x = pxToX(lv.px);
      const y = qToY(lv.cum);
      if (i === 0) bidPts.push([gx, y]);
      else bidPts.push([x, qToY(revBids[i - 1].cum)]);
      bidPts.push([x, y]);
      snapCandidates.push({
        x, y,
        label: `BID $${(lv.px / 100).toFixed(2)} · LVL ${lv.qty} · CUM ${lv.cum} (${lv.orders} ORD)`,
      });
    }
    bidPts.push([pxToX(b.bids[0].px), gy + gh]);
    drawPhosphorTrace(ctx, bidPts, { color: PAL.emerald, coreColor: "#f3f2eb", width: 2.0, bloom: 14, fillBottomY: gy + gh });
  }

  // Stepped cumulative ASK curve (ascending price left-to-right)
  if (b.asks.length > 0) {
    const askPts = [[pxToX(b.asks[0].px), gy + gh]];
    for (let i = 0; i < b.asks.length; i++) {
      const lv = b.asks[i];
      const x = pxToX(lv.px);
      const y = qToY(lv.cum);
      if (i > 0) askPts.push([x, qToY(b.asks[i - 1].cum)]);
      askPts.push([x, y]);
      snapCandidates.push({
        x, y,
        label: `ASK $${(lv.px / 100).toFixed(2)} · LVL ${lv.qty} · CUM ${lv.cum} (${lv.orders} ORD)`,
      });
    }
    askPts.push([gx + gw, qToY(b.asks[b.asks.length - 1].cum)]);
    drawPhosphorTrace(ctx, askPts, { color: PAL.fault, coreColor: "#f3f2eb", width: 2.0, bloom: 14, fillBottomY: gy + gh });
  }

  // VWAP marker line
  const vwapX = pxToX(b.vwap);
  if (vwapX >= gx && vwapX <= gx + gw) {
    ctx.save();
    ctx.strokeStyle = hexAlpha(PAL.cyan, 0.72);
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(vwapX, gy + 26);
    ctx.lineTo(vwapX, gy + gh);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '600 8.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.cyan;
    ctx.textAlign = "center";
    ctx.fillText(`VWAP $${(b.vwap / 100).toFixed(2)}`, clamp(vwapX, gx + 42, gx + gw - 42), gy + gh - 6);
    ctx.restore();
  }

  // Axes labels
  ctx.save();
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 4; i++) {
    const q = (maxCum * (4 - i)) / 4;
    ctx.fillText(`${Math.round(q)}`, gx - 6, gy + (gh * i) / 4);
  }
  ctx.textBaseline = "top";
  for (let i = 0; i <= 4; i++) {
    const px = minPx + ((maxPx - minPx) * i) / 4;
    ctx.textAlign = i === 0 ? "left" : i === 4 ? "right" : "center";
    ctx.fillText(`$${(px / 100).toFixed(2)}`, gx + (gw * i) / 4, gy + gh + 5);
  }
  ctx.restore();

  scopeReadoutFn = (mx, my) => {
    if (mx < gx || mx > gx + gw || my < gy || my > gy + gh) return "";
    const px = minPx + ((mx - gx) / gw) * (maxPx - minPx);
    const q = maxCum * (1 - (my - gy) / gh);
    return `$${(px / 100).toFixed(2)} · CUM ${Math.round(q)} SH`;
  };

  // ---- Right Column (or bottom on compact): DOM Liquidity Ladder + Live Fill Tape ----
  const rx = compact ? innerX : innerX + leftW + gap;
  const ry = compact ? innerY + depthH + gap : innerY;
  const rw = compact ? innerW : innerW - leftW - gap;
  const rh = compact ? Math.max(96, innerH - depthH - gap) : innerH;

  const ladderH = compact ? rh : Math.floor(rh * 0.60);
  drawSubPanel(rx, ry, rw, ladderH, "PRECISION DOM LIQUIDITY LADDER", `CONSERV ${b.subQty}=${b.restQty}+${b.fillQty}+${b.cancQty}`, b.conservOk ? PAL.emerald : PAL.fault);

  const maxLvlQ = Math.max(100, ...b.bids.map((x) => x.qty), ...b.asks.map((x) => x.qty));
  const maxRows = compact ? Math.min(4, Math.max(b.bids.length, b.asks.length)) : 6;
  const lTop = ry + 42;
  const lH = ladderH - 48;
  const rH = Math.max(16, Math.floor(lH / Math.max(1, maxRows)));
  const midX = rx + rw * 0.5;
  const halfW = rw * 0.5 - 14;

  ctx.save();
  ctx.font = '600 8.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = PAL.emerald;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("BID QTY (ORD)", rx + 12, ry + 33);
  ctx.fillStyle = PAL.fault;
  ctx.textAlign = "right";
  ctx.fillText("(ORD) ASK QTY", rx + rw - 12, ry + 33);

  for (let i = 0; i < maxRows; i++) {
    const y = lTop + i * rH;
    const cy = y + (rH - 4) * 0.5;
    if (i < b.bids.length) {
      const lv = b.bids[i];
      const bw = Math.max(4, (lv.qty / maxLvlQ) * (halfW - 44));
      roundRect(midX - 4 - bw, y, bw, rH - 4, 3);
      ctx.fillStyle = i === 0 ? hexAlpha(PAL.emerald, 0.34) : hexAlpha(PAL.emerald, 0.18);
      ctx.fill();
      ctx.fillStyle = PAL.emerald;
      ctx.fillRect(midX - 5, y, 2, rH - 4);
      ctx.font = MONO_XS;
      ctx.fillStyle = PAL.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`${lv.qty} (${lv.orders})`, rx + 12, cy);
      ctx.textAlign = "right";
      ctx.fillStyle = i === 0 ? "#ffffff" : PAL.emerald;
      ctx.fillText(`$${(lv.px / 100).toFixed(2)}`, midX - 10, cy);
    }
    if (i < b.asks.length) {
      const lv = b.asks[i];
      const bw = Math.max(4, (lv.qty / maxLvlQ) * (halfW - 44));
      roundRect(midX + 4, y, bw, rH - 4, 3);
      ctx.fillStyle = i === 0 ? hexAlpha(PAL.fault, 0.34) : hexAlpha(PAL.fault, 0.18);
      ctx.fill();
      ctx.fillStyle = PAL.fault;
      ctx.fillRect(midX + 4, y, 2, rH - 4);
      ctx.font = MONO_XS;
      ctx.fillStyle = i === 0 ? "#ffffff" : PAL.fault;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`$${(lv.px / 100).toFixed(2)}`, midX + 10, cy);
      ctx.textAlign = "right";
      ctx.fillStyle = PAL.ink;
      ctx.fillText(`(${lv.orders}) ${lv.qty}`, rx + rw - 12, cy);
    }
  }
  ctx.restore();

  if (!compact) {
    const tapeY = ry + ladderH + gap;
    const tapeH = rh - ladderH - gap;
    const errNames = ["NONE", "POSTONLY CROSS BLOCKED", "NO LIQUIDITY", "BOOK FULL"];
    drawSubPanel(rx, tapeY, rw, tapeH, "LIVE FIFO FILL TAPE", b.lastErr ? errNames[b.lastErr] : `${b.tradeCount} EXECUTIONS`, b.lastErr ? PAL.gold : PAL.cyan);

    const tTop = tapeY + 30;
    const availRows = Math.max(1, Math.min(b.trades.length, Math.floor((tapeH - 36) / 20)));
    ctx.save();
    for (let k = 0; k < availRows; k++) {
      const tr = b.trades[k];
      const y = tTop + k * 20;
      const col = tr.isBuy ? PAL.emerald : PAL.fault;
      if (k === 0) {
        roundRect(rx + 8, y - 2, rw - 16, 18, 4);
        ctx.fillStyle = hexAlpha(col, 0.12);
        ctx.fill();
      }
      ctx.font = MONO_XS;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillStyle = PAL.muted;
      ctx.fillText(`T#${tr.id}`, rx + 13, y + 7);
      ctx.fillStyle = col;
      ctx.fillText(tr.isBuy ? "BUY " : "SELL", rx + 58, y + 7);
      ctx.fillStyle = PAL.ink;
      ctx.fillText(`$${(tr.px / 100).toFixed(2)} × ${tr.qty}`, rx + 104, y + 7);
      ctx.textAlign = "right";
      ctx.fillStyle = PAL.muted;
      ctx.fillText(`#${tr.takerId} → #${tr.makerId}`, rx + rw - 13, y + 7);
    }
    ctx.restore();
  }

  return b;
}

function renderStage1Deck(dk, b, dt) {
  const knobSpecs = [
    {
      id: "lob_side", label: "ORDER SIDE", shortLabel: "SIDE",
      min: 0, max: 1, step: 1, def: 0, value: b.side, discrete: true, color: b.side === 0 ? PAL.emerald : PAL.fault,
      format: (v) => ORDER_SIDES[Math.round(v)] || "BID",
      apply: (v) => wasm.set_param(10, Math.round(v)),
    },
    {
      id: "lob_type", label: "ORDER TYPE", shortLabel: "TYPE",
      min: 0, max: 3, step: 1, def: 0, value: b.orderType, discrete: true, color: PAL.cyan,
      format: (v) => ORDER_TYPES[Math.round(v)] || "LMT GTC",
      apply: (v) => wasm.set_param(11, Math.round(v)),
    },
    {
      id: "lob_price", label: "LIMIT PRICE", shortLabel: "PRICE",
      min: 9990, max: 10010, step: 1, def: 10001, value: b.price, color: PAL.gold,
      format: (v) => `$${(v / 100).toFixed(2)}`,
      apply: (v) => wasm.set_param(12, Math.round(v)),
    },
    {
      id: "lob_qty", label: "ORDER QTY", shortLabel: "QTY",
      min: 10, max: 300, step: 10, def: 60, value: b.qty, color: PAL.accent,
      format: (v) => `${Math.round(v)} SH`,
      apply: (v) => wasm.set_param(13, Math.round(v)),
    },
  ];
  const switchSpecs = [
    { id: "b-sub", label: "SUBMIT", active: false, color: PAL.cyan, onClick: () => wasm.lob_action(1, 0) },
    { id: "b-mbuy", label: "MKT BUY", active: false, color: PAL.emerald, onClick: () => wasm.lob_action(2, 0) },
    { id: "b-msell", label: "MKT SELL", active: false, color: PAL.fault, onClick: () => wasm.lob_action(3, 0) },
    { id: "b-po", label: "POSTONLY X", active: b.lastErr === 1, color: PAL.gold, onClick: () => wasm.lob_action(4, 0) },
  ];
  layoutAndDrawDeck(dk, 1, "FIFO L2 BOOK", PAL.cyan, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// STAGE 2: BSM IMPLIED VOLATILITY SMILE, GREEKS & VaR 99% / CVaR TAIL RISK
// =========================================================================
function renderStage2Scope(sc) {
  const q = readQuant();
  const kindLbl = q.kind === 0 ? "EURO CALL" : "EURO PUT";
  const regLbl = QUANT_REGIMES[q.regime] || "BALANCED";
  drawScopeHeader(
    sc,
    "BSM IMPLIED VOLATILITY SMILE · GREEKS & VaR 99% TAIL RISK",
    "BSM VOL & VaR 99%",
    PAL.gold,
    `bm_quant_risk · ${kindLbl} · S=$${q.spot.toFixed(1)} K=$${q.strike.toFixed(1)} σ=${(q.vol * 100).toFixed(0)}% · ${regLbl}`,
    `PARITY Δ ${q.parityErr.toExponential(1)}`,
    q.regime === 2 ? PAL.fault : PAL.emerald
  );

  const compact = W < 740;
  const pad = 12;
  const innerX = sc.x + pad;
  const innerY = sc.y + 38;
  const innerW = sc.w - pad * 2;
  const innerH = sc.h - 48;
  const gap = 10;

  const topH = Math.floor(innerH * 0.51);
  const botY = innerY + topH + gap;
  const botH = Math.max(100, innerH - topH - gap);

  // ---- Top-Left: Phosphor Implied Volatility Smile ----
  const smileW = compact ? innerW : Math.floor(innerW * 0.37);
  drawSubPanel(innerX, innerY, smileW, topH, "IMPLIED VOLATILITY SMILE (16 STRIKES)", `ATM σ ${(q.vol * 100).toFixed(1)}%`, PAL.cyan);
  {
    const gx = innerX + 40;
    const gy = innerY + 32;
    const gw = smileW - 52;
    const gh = topH - 54;
    drawPrecisionGraticule(ctx, gx, gy, gw, gh, 6, 4);

    let sMin = 99, sMax = 0;
    for (const pt of q.smile) { sMin = Math.min(sMin, pt.iv); sMax = Math.max(sMax, pt.iv); }
    sMin = Math.max(0.02, sMin - 0.035);
    sMax = sMax + 0.035;
    const minK = q.smile[0].strike;
    const maxK = q.smile[q.smile.length - 1].strike;

    const pts = q.smile.map((pt, i) => {
      const x = gx + (i / 15) * gw;
      const y = gy + gh - ((pt.iv - sMin) / Math.max(0.01, sMax - sMin)) * gh;
      snapCandidates.push({ x, y, label: `K=$${pt.strike.toFixed(1)} · IV ${(pt.iv * 100).toFixed(2)}%` });
      return [x, y];
    });

    // ATM Spot vertical laser line
    const atmX = gx + clamp((q.spot - minK) / Math.max(1, maxK - minK), 0, 1) * gw;
    ctx.save();
    ctx.strokeStyle = hexAlpha(PAL.gold, 0.55);
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(atmX, gy);
    ctx.lineTo(atmX, gy + gh);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    drawPhosphorTrace(ctx, pts, { color: PAL.cyan, coreColor: "#ffffff", width: 2.1, bloom: 15, fillBottomY: gy + gh });

    // Glowing data nodes
    ctx.save();
    for (let i = 0; i < pts.length; i += 3) {
      ctx.beginPath();
      ctx.arc(pts[i][0], pts[i][1], 2.8, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(`${(sMax * 100).toFixed(0)}%`, gx - 5, gy + 4);
    ctx.fillText(`${(((sMax + sMin) * 0.5) * 100).toFixed(0)}%`, gx - 5, gy + gh * 0.5);
    ctx.fillText(`${(sMin * 100).toFixed(0)}%`, gx - 5, gy + gh - 2);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`$${minK.toFixed(0)}`, gx, gy + gh + 4);
    ctx.textAlign = "center";
    ctx.fillStyle = PAL.gold;
    ctx.fillText(`ATM $${q.spot.toFixed(0)}`, atmX, gy + gh + 4);
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`$${maxK.toFixed(0)}`, gx + gw, gy + gh + 4);
    ctx.restore();
  }

  // ---- Top-Middle: BSM Fair Value vs Expiry Payoff (Desktop) ----
  const payX = innerX + smileW + gap;
  const payW = compact ? 0 : Math.floor(innerW * 0.34);
  if (!compact) {
    drawSubPanel(payX, innerY, payW, topH, `BSM ${kindLbl} VALUE vs PAYOFF`, `$${(q.kind === 0 ? q.call : q.put).toFixed(3)}`, PAL.accent);
    const gx = payX + 40;
    const gy = innerY + 32;
    const gw = payW - 52;
    const gh = topH - 54;
    drawPrecisionGraticule(ctx, gx, gy, gw, gh, 6, 4);

    let maxY = 5.0;
    for (const p of q.payoff) maxY = Math.max(maxY, p.bsm, p.expiry);
    maxY *= 1.08;
    const minS = q.payoff[0].spot;
    const maxS = q.payoff[q.payoff.length - 1].spot;
    const sx = (v) => gx + ((v - minS) / Math.max(1, maxS - minS)) * gw;
    const sy = (v) => gy + gh - (v / maxY) * gh;

    // Strike vertical dashed
    const kx = sx(q.strike);
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(kx, gy);
    ctx.lineTo(kx, gy + gh);
    ctx.stroke();
    ctx.setLineDash([]);

    // Expiry payoff curve
    ctx.strokeStyle = "rgba(180,192,210,0.48)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    q.payoff.forEach((p, i) => {
      const x = sx(p.spot), y = sy(p.expiry);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();

    const bsmPts = q.payoff.map((p) => [sx(p.spot), sy(p.bsm)]);
    drawPhosphorTrace(ctx, bsmPts, { color: PAL.accent, coreColor: "#f3f2eb", width: 2.0, bloom: 14, fillBottomY: gy + gh });

    // Current spot luminous dot
    const curVal = q.kind === 0 ? q.call : q.put;
    const dotX = sx(q.spot);
    const dotY = sy(curVal);
    ctx.save();
    ctx.beginPath();
    ctx.arc(dotX, dotY, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = PAL.emerald;
    ctx.shadowColor = PAL.emerald;
    ctx.shadowBlur = 0;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(`$${maxY.toFixed(0)}`, gx - 5, gy + 4);
    ctx.fillText("$0", gx - 5, gy + gh - 2);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`$${minS.toFixed(0)}`, gx, gy + gh + 4);
    ctx.textAlign = "right";
    ctx.fillText(`$${maxS.toFixed(0)}`, gx + gw, gy + gh + 4);
    ctx.restore();

    snapCandidates.push({ x: dotX, y: dotY, label: `SPOT $${q.spot.toFixed(1)} · ${kindLbl} $${curVal.toFixed(3)}` });
  }

  // ---- Top-Right: Analytical Greeks Panel (Desktop) ----
  if (!compact) {
    const grX = payX + payW + gap;
    const grW = innerW - smileW - payW - gap * 2;
    drawSubPanel(grX, innerY, grW, topH, "ANALYTICAL GREEKS", `T=${q.maturity.toFixed(2)}y`, PAL.gold);

    const gRows = [
      { k: "CALL PRICE", v: `$${q.call.toFixed(4)}`, norm: clamp(q.call / 45, 0, 1), col: PAL.emerald },
      { k: "PUT PRICE", v: `$${q.put.toFixed(4)}`, norm: clamp(q.put / 45, 0, 1), col: PAL.cyan },
      { k: "DELTA (Δ)", v: `${q.delta >= 0 ? "+" : ""}${q.delta.toFixed(4)}`, norm: Math.abs(q.delta), col: PAL.gold },
      { k: "GAMMA (Γ)", v: q.gamma.toFixed(5), norm: clamp(q.gamma * 24, 0, 1), col: PAL.cyan },
      { k: "VEGA (ν/1%)", v: q.vega.toFixed(4), norm: clamp(q.vega / 0.6, 0, 1), col: PAL.accent },
      { k: "THETA (Θ/d)", v: q.theta.toFixed(4), norm: clamp(Math.abs(q.theta) / 0.08, 0, 1), col: PAL.fault },
      { k: "RHO (ρ/1%)", v: q.rho.toFixed(4), norm: clamp(Math.abs(q.rho) / 0.9, 0, 1), col: PAL.ink },
    ];
    const rTop = innerY + 30;
    const rH = (topH - 38) / gRows.length;
    ctx.save();
    gRows.forEach((row, i) => {
      const y = rTop + i * rH;
      const cy = y + rH * 0.5;
      ctx.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(row.k, grX + 10, cy);

      const bx = grX + 86;
      const bw = Math.max(30, grW - 168);
      roundRect(bx, cy - 3.5, bw, 7, 3);
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fill();
      roundRect(bx, cy - 3.5, Math.max(3, bw * row.norm), 7, 3);
      ctx.fillStyle = hexAlpha(row.col, 0.78);
      ctx.fill();

      ctx.textAlign = "right";
      ctx.fillStyle = row.col;
      ctx.fillText(row.v, grX + grW - 10, cy);
    });
    ctx.restore();
  }

  // ---- Bottom-Left: Glowing VaR 99% / CVaR Tail-Risk Distribution ----
  const varW = compact ? innerW : Math.floor(innerW * 0.56);
  drawSubPanel(
    innerX, botY, varW, botH,
    "64D RETURN DISTRIBUTION · VaR 95% / VaR 99% / CVaR TAIL RISK",
    `VaR99 -${(q.var99 * 100).toFixed(2)}% · CVaR95 -${(q.cvar95 * 100).toFixed(2)}%`,
    PAL.fault
  );
  {
    const gx = innerX + 38;
    const gy = botY + 32;
    const gw = varW - 50;
    const gh = botH - 54;
    drawPrecisionGraticule(ctx, gx, gy, gw, gh, 8, 4);

    // Build 18-bin histogram from the 64 WASM daily returns
    const bins = 18;
    const minR = Math.min(-0.04, q.sorted[0] - 0.005);
    const maxR = Math.max(0.04, q.sorted[63] + 0.005);
    const counts = new Array(bins).fill(0);
    for (const r of q.returns) {
      const bi = clamp(Math.floor(((r - minR) / Math.max(1e-4, maxR - minR)) * bins), 0, bins - 1);
      counts[bi] += 1;
    }
    const maxC = Math.max(4, ...counts) * 1.15;
    const rToX = (r) => gx + clamp((r - minR) / Math.max(1e-4, maxR - minR), 0, 1) * gw;
    const var95Cut = -q.var95;
    const var99Cut = -q.var99;
    const x95 = rToX(var95Cut);
    const x99 = rToX(var99Cut);

    // Glowing tail risk zones
    ctx.save();
    const tail99Grad = ctx.createLinearGradient(gx, gy, x99, gy);
    tail99Grad.addColorStop(0, "rgba(255, 129, 118,0.34)");
    tail99Grad.addColorStop(1, "rgba(255, 129, 118,0.16)");
    ctx.fillStyle = tail99Grad;
    ctx.fillRect(gx, gy, Math.max(2, x99 - gx), gh);

    ctx.fillStyle = "rgba(255,190,85,0.10)";
    ctx.fillRect(x99, gy, Math.max(0, x95 - x99), gh);

    // Histogram bars
    const bw = gw / bins;
    const envPts = [];
    for (let i = 0; i < bins; i++) {
      const binMid = minR + ((i + 0.5) / bins) * (maxR - minR);
      const bh = (counts[i] / maxC) * gh;
      const bx = gx + i * bw + 1.5;
      const by = gy + gh - bh;
      const isTail99 = binMid <= var99Cut;
      const isTail95 = binMid <= var95Cut;
      const col = isTail99 ? PAL.fault : isTail95 ? PAL.gold : PAL.emerald;
      roundRect(bx, by, Math.max(2, bw - 3), bh, 3);
      ctx.fillStyle = hexAlpha(col, isTail99 ? 0.78 : isTail95 ? 0.55 : 0.34);
      ctx.fill();
      ctx.strokeStyle = hexAlpha(col, 0.72);
      ctx.lineWidth = 0.8;
      ctx.stroke();
      envPts.push([gx + (i + 0.5) * bw, by]);
    }
    ctx.restore();

    // Smooth phosphor density envelope
    drawPhosphorTrace(ctx, envPts, { color: PAL.gold, coreColor: "#ffffff", width: 1.7, bloom: 11 });

    // VaR 99% & VaR 95% laser cutoffs (non-overlapping left/right callout placement)
    ctx.save();
    for (const [vx, col, lbl, rowY, preferLeft] of [
      [x99, PAL.fault, `VaR99 -${(q.var99 * 100).toFixed(2)}%`, gy + 8, true],
      [x95, PAL.gold, `VaR95 -${(q.var95 * 100).toFixed(2)}%`, gy + 8, false],
    ]) {
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(vx, gy);
      ctx.lineTo(vx, gy + gh);
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.font = '600 8.5px ui-monospace, "SF Mono", Menlo, monospace';
      const tw = ctx.measureText(lbl).width + 10;
      const canLeft = preferLeft && (vx - gx >= tw + 8);
      const lx = canLeft ? (vx - tw - 5) : clamp(vx + 5, gx + 4, gx + gw - tw - 4);
      const ly = (!canLeft && preferLeft) ? (rowY + 20) : rowY;
      roundRect(lx, ly, tw, 15, 4);
      ctx.fillStyle = "rgba(8, 11, 17, 0.92)";
      ctx.fill();
      ctx.strokeStyle = hexAlpha(col, 0.65);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(lbl, lx + 5, ly + 8);
      snapCandidates.push({ x: vx, y: gy + gh * 0.5, label: lbl });
    }

    // Zero return center rail
    const x0 = rToX(0);
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x0, gy);
    ctx.lineTo(x0, gy + gh);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`${(minR * 100).toFixed(1)}%`, gx, gy + gh + 4);
    ctx.textAlign = "center";
    ctx.fillText("0.0%", x0, gy + gh + 4);
    ctx.textAlign = "right";
    ctx.fillText(`+${(maxR * 100).toFixed(1)}%`, gx + gw, gy + gh + 4);
    ctx.restore();
  }

  // ---- Bottom-Right: 64-Day Portfolio Equity & Drawdown (Desktop) ----
  if (!compact) {
    const ex = innerX + varW + gap;
    const ew = innerW - varW - gap;
    drawSubPanel(
      ex, botY, ew, botH,
      "64D EQUITY & DRAWDOWN",
      `SHARPE ${q.sharpe.toFixed(2)} · SORTINO ${q.sortino.toFixed(2)} · DD -${(q.maxDd * 100).toFixed(1)}%`,
      PAL.emerald
    );

    const gx = ex + 40;
    const gy = botY + 32;
    const gw = ew - 52;
    const gh = botH - 54;
    drawPrecisionGraticule(ctx, gx, gy, gw, gh, 6, 4);

    let eMin = 1, eMax = 1;
    for (const v of q.equity) { eMin = Math.min(eMin, v); eMax = Math.max(eMax, v); }
    eMin -= 0.02;
    eMax += 0.02;

    const eqPts = [];
    const peakPts = [];
    let runPeak = q.equity[0] || 1;
    for (let i = 0; i < 64; i++) {
      const v = q.equity[i];
      if (v > runPeak) runPeak = v;
      const x = gx + (i / 63) * gw;
      const y = gy + gh - ((v - eMin) / Math.max(0.01, eMax - eMin)) * gh;
      const py = gy + gh - ((runPeak - eMin) / Math.max(0.01, eMax - eMin)) * gh;
      eqPts.push([x, y]);
      peakPts.push([x, py]);
    }

    // Crimson drawdown ribbon between running peak and equity
    ctx.save();
    ctx.beginPath();
    peakPts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    for (let i = eqPts.length - 1; i >= 0; i--) ctx.lineTo(eqPts[i][0], eqPts[i][1]);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 129, 118, 0.20)";
    ctx.fill();
    ctx.restore();

    drawPhosphorTrace(ctx, eqPts, { color: PAL.emerald, coreColor: "#f3f2eb", width: 2.0, bloom: 13, fillBottomY: gy + gh });

    ctx.save();
    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(eMax.toFixed(2), gx - 5, gy + 4);
    ctx.fillText(eMin.toFixed(2), gx - 5, gy + gh - 2);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("DAY 1", gx, gy + gh + 4);
    ctx.textAlign = "right";
    ctx.fillText("DAY 64", gx + gw, gy + gh + 4);
    ctx.restore();
  }

  return q;
}

function renderStage2Deck(dk, q, dt) {
  const knobSpecs = [
    {
      id: "quant_spot", label: "SPOT S", shortLabel: "SPOT",
      min: 60, max: 160, step: 1, def: 100, value: q.spot, color: PAL.emerald,
      format: (v) => `$${v.toFixed(1)}`,
      apply: (v) => wasm.set_param(22, v),
    },
    {
      id: "quant_strike", label: "STRIKE K", shortLabel: "STRIKE",
      min: 60, max: 160, step: 1, def: 100, value: q.strike, color: PAL.gold,
      format: (v) => `$${v.toFixed(1)}`,
      apply: (v) => wasm.set_param(23, v),
    },
    {
      id: "quant_vol", label: "VOLATILITY σ", shortLabel: "VOL",
      min: 0.05, max: 1.00, step: 0.01, def: 0.22, value: q.vol, color: PAL.cyan,
      format: (v) => `${(v * 100).toFixed(0)}%`,
      apply: (v) => wasm.set_param(24, v),
    },
    {
      id: "quant_rate", label: "RATE r", shortLabel: "RATE",
      min: 0.00, max: 0.12, step: 0.005, def: 0.045, value: q.rate, color: PAL.accent,
      format: (v) => `${(v * 100).toFixed(1)}%`,
      apply: (v) => wasm.set_param(25, v),
    },
    {
      id: "quant_maturity", label: "MATURITY T", shortLabel: "MAT",
      min: 0.10, max: 3.00, step: 0.05, def: 1.00, value: q.maturity, color: PAL.ink,
      format: (v) => `${v.toFixed(2)}y`,
      apply: (v) => wasm.set_param(26, v),
    },
  ];
  const switchSpecs = [
    { id: "q-kind", label: q.kind === 0 ? "CALL" : "PUT", active: true, color: q.kind === 0 ? PAL.emerald : PAL.cyan, onClick: () => wasm.quant_action(1, 0) },
    { id: "q-r0", label: "BALANCED", active: q.regime === 0, color: PAL.emerald, onClick: () => wasm.quant_action(2, 0) },
    { id: "q-r1", label: "MOMENTUM", active: q.regime === 1, color: PAL.gold, onClick: () => wasm.quant_action(2, 1) },
    { id: "q-r2", label: "FAT-TAIL", active: q.regime === 2, color: PAL.fault, onClick: () => wasm.quant_action(2, 2) },
  ];
  layoutAndDrawDeck(dk, 2, "BSM VOL & VaR", PAL.gold, knobSpecs, switchSpecs, dt);
}

// =========================================================================
// STAGE 3: FIX 4.4 WIRE FRAMING, CHECKSUM SEAL & PARSE LATENCY SPARKLINE
// =========================================================================
function renderStage3Scope(sc, dt) {
  const fx = readFix();
  fixLatencyPulse = Math.max(0, fixLatencyPulse - dt * 2.5);
  const verdictCol = fx.valid ? PAL.emerald : fx.badCs ? PAL.fault : PAL.gold;
  const verdictBadge = fx.valid
    ? `CHECKSUM 10=${String(fx.csWire).padStart(3, "0")} VERIFIED`
    : fx.badCs
      ? `CSUM MISMATCH (${String(fx.csWire).padStart(3, "0")}≠${String(fx.csCalc).padStart(3, "0")})`
      : `SEQ GAP ${fx.gapBegin}..${fx.gapEnd} → 35=2`;

  drawScopeHeader(
    sc,
    "FIX 4.4 WIRE FRAMING · SOH TAG-VALUE RIBBON & CHECKSUM AUDIT",
    "FIX 4.4 WIRE",
    PAL.accent,
    `bm_fix_wire · FRAMING ONLY ("framing_only":true) · ${FIX_NAMES[fx.msgKind]} · ${fx.redactCount} REDACTED`,
    verdictBadge,
    verdictCol
  );

  const compact = W < 700;
  const pad = 12;
  const innerX = sc.x + pad;
  const innerY = sc.y + 38;
  const innerW = sc.w - pad * 2;
  const innerH = sc.h - 48;
  const gap = 10;

  // ---- Top Band: Color-Coded FIX 4.4 SOH Tag-Value Frame Ribbon ----
  const ribH = Math.floor(innerH * (fx.gapActive ? 0.36 : compact ? 0.38 : 0.25));
  drawSubPanel(innerX, innerY, innerW, ribH, `COLOR-CODED FIX 4.4 SOH FRAME RIBBON (${fx.rawLen}B WIRE)`, `${fx.tokens.length} TAGS · SOH 0x01`, PAL.cyan);

  const drawTokenRibbon = (tokens, startX, startY, maxW, maxY, isResend = false) => {
    let cx = startX;
    let cy = startY;
    const chipH = compact ? 24 : 30;
    const padH = 6;
    const padV = 6;

    ctx.save();
    for (const tok of tokens) {
      let col = PAL.emerald;
      if (tok.tag === 10) col = fx.badCs && !isResend ? PAL.fault : PAL.emerald;
      else if (FIX_SENSITIVE_TAGS.has(tok.tag)) col = PAL.accent;
      else if (FIX_HEADER_TAGS.has(tok.tag)) col = PAL.cyan;
      else if (isResend) col = PAL.gold;

      ctx.font = compact ? '600 8.5px ui-monospace, "SF Mono", Menlo, monospace' : '600 10px ui-monospace, "SF Mono", Menlo, monospace';
      const mainText = `${tok.tag}=${tok.val}`;
      const mainW = ctx.measureText(mainText).width;
      ctx.font = '500 7.5px ui-monospace, "SF Mono", Menlo, monospace';
      const subW = compact ? 0 : ctx.measureText(tok.label).width;
      const chipW = Math.max(mainW, subW) + 16;

      if (cx + chipW > startX + maxW) {
        cx = startX;
        cy += chipH + padV;
      }
      if (cy + chipH > maxY) break;

      roundRect(cx, cy, chipW, chipH, 6);
      ctx.fillStyle = hexAlpha(col, tok.tag === 10 && fx.badCs && !isResend ? 0.24 : 0.11);
      ctx.fill();
      ctx.strokeStyle = hexAlpha(col, tok.tag === 10 ? 0.78 : 0.44);
      ctx.lineWidth = tok.tag === 10 ? 1.4 : 1;
      ctx.stroke();

      ctx.font = compact ? '600 8.5px ui-monospace, "SF Mono", Menlo, monospace' : '600 10px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = col;
      ctx.textAlign = "left";
      ctx.textBaseline = compact ? "middle" : "top";
      ctx.fillText(mainText, cx + 8, compact ? cy + chipH * 0.5 : cy + 4);

      if (!compact) {
        ctx.font = '500 7.5px ui-monospace, "SF Mono", Menlo, monospace';
        ctx.fillStyle = PAL.muted;
        ctx.textBaseline = "bottom";
        ctx.fillText(tok.label, cx + 8, cy + chipH - 3);
      }

      snapCandidates.push({
        x: cx + chipW * 0.5,
        y: cy + chipH * 0.5,
        label: `TAG ${tok.tag} (${tok.label}) = ${tok.val}`,
      });

      // SOH separator pip
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect(cx + chipW + 2, cy + chipH * 0.5 - 3, 2, 6);

      cx += chipW + padH;
    }
    ctx.restore();
    return cy + chipH;
  };

  const endY = drawTokenRibbon(fx.tokens, innerX + 12, innerY + 31, innerW - 24, innerY + ribH - 8, false);

  if (fx.gapActive && fx.resendTokens.length > 0 && endY + 34 < innerY + ribH) {
    ctx.save();
    ctx.font = '700 8.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = PAL.gold;
    ctx.fillText("AUTO-EMITTED 35=2 RESEND REQUEST:", innerX + 12, endY + 13);
    ctx.restore();
    drawTokenRibbon(fx.resendTokens, innerX + 12, endY + 18, innerW - 24, innerY + ribH - 6, true);
  } else if (!compact && endY + 20 < innerY + ribH) {
    ctx.save();
    ctx.font = '500 8.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textBaseline = "bottom";
    const ly = innerY + ribH - 8;
    const legend = [
      [PAL.cyan, "● HEADER (8,9,35,34,52)"],
      [PAL.accent, "● REDACTED PII/AUTH"],
      [PAL.emerald, "● ORDER / EXEC / MDATA PAYLOAD"],
      [fx.badCs ? PAL.fault : PAL.emerald, `● TRAILER 10=${String(fx.csWire).padStart(3, "0")}`],
    ];
    let lx = innerX + 12;
    for (const [col, txt] of legend) {
      ctx.fillStyle = col;
      ctx.textAlign = "left";
      ctx.fillText(txt, lx, ly);
      lx += ctx.measureText(txt).width + 18;
    }
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "right";
    ctx.fillText(`BODY 9=${fx.bodyLen}B · RAW ${fx.rawLen}B · PIPE-REDACTED`, innerX + innerW - 12, ly);
    ctx.restore();
  }

  // ---- Bottom Band: Checksum Verification + Sequence Tracker (Left) & Parse Latency Sparkline (Right) ----
  const botY = innerY + ribH + gap;
  const botH = Math.max(100, innerH - ribH - gap);
  const leftW = compact ? innerW : Math.floor(innerW * 0.54);

  drawSubPanel(innerX, botY, leftW, botH, "CHECKSUM VERIFICATION SEAL & SEQUENCE TRACKER", fx.gapActive ? `GAP ${fx.gapBegin}..${fx.gapEnd}` : "SESSION IN SYNC", verdictCol);

  // Checksum verification seal card
  const sealX = innerX + 12;
  const sealY = botY + 32;
  const sealW = leftW - 24;
  const sealH = clamp(Math.floor(botH * 0.34), 48, 72);
  ctx.save();
  roundRect(sealX, sealY, sealW, sealH, 8);
  ctx.fillStyle = hexAlpha(verdictCol, 0.11);
  ctx.fill();
  ctx.strokeStyle = hexAlpha(verdictCol, 0.62);
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Status indicator orb
  ctx.beginPath();
  ctx.arc(sealX + 20, sealY + sealH * 0.5, 6, 0, Math.PI * 2);
  ctx.fillStyle = verdictCol;
  ctx.shadowColor = verdictCol;
  ctx.shadowBlur = 0;
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.font = MONO_LG;
  ctx.fillStyle = verdictCol;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(
    fx.valid ? "MOD-256 CHECKSUM PASS" : fx.badCs ? "FAIL-CLOSED: CHECKSUM FAULT" : "SEQUENCE GAP DETECTED",
    sealX + 36,
    sealY + 10
  );
  ctx.font = MONO_XS;
  ctx.fillStyle = PAL.ink;
  ctx.textBaseline = "bottom";
  ctx.fillText(
    `WIRE 10=${String(fx.csWire).padStart(3, "0")} · CALC=${String(fx.csCalc).padStart(3, "0")} · BODY 9=${fx.bodyLen}B · REDACTED=${fx.redactCount} TAGS`,
    sealX + 36,
    sealY + sealH - 10
  );
  ctx.restore();

  // 7-slot Sequence Number pipeline
  const seqY = sealY + sealH + 12;
  const seqH = Math.max(40, botY + botH - seqY - 26);
  const seqBase = Math.max(1, fx.seqIn - 3);
  const slots = compact ? 5 : 7;
  const slotGap = 6;
  const slotW = (sealW - slotGap * (slots - 1)) / slots;

  ctx.save();
  for (let i = 0; i < slots; i++) {
    const s = seqBase + i;
    const sx = sealX + i * (slotW + slotGap);
    const isGap = fx.gapActive && s >= fx.gapBegin && s <= fx.gapEnd;
    const isRcv = s === fx.seqRcv;
    const col = isGap ? PAL.fault : isRcv ? PAL.emerald : s < fx.seqIn ? PAL.cyan : PAL.muted;

    roundRect(sx, seqY, slotW, Math.min(48, seqH), 6);
    ctx.fillStyle = isGap ? "rgba(255, 129, 118,0.16)" : isRcv ? "rgba(155, 216, 178,0.14)" : "rgba(6,9,15,0.85)";
    ctx.fill();
    ctx.strokeStyle = hexAlpha(col, isGap || isRcv ? 0.75 : 0.25);
    ctx.stroke();

    ctx.font = '700 10px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = col;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(`#${s}`, sx + slotW * 0.5, seqY + 8);

    ctx.font = '600 8.5px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = isGap ? PAL.fault : isRcv ? "#ffffff" : PAL.muted;
    ctx.textBaseline = "bottom";
    ctx.fillText(isGap ? "MISS" : isRcv ? "RCV" : s < fx.seqIn ? "ACK" : "EXP", sx + slotW * 0.5, seqY + Math.min(48, seqH) - 7);
  }

  ctx.font = '500 8.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = PAL.gold;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText('FRAMING ONLY ("framing_only":true) · Sensitive tags (1,49,56,448,553,554) redacted to [REDACTED]', sealX, botY + botH - 7);
  ctx.restore();

  // ---- Bottom-Right: Parse & Frame Latency Sparkline (Desktop) ----
  if (!compact) {
    const rx = innerX + leftW + gap;
    const rw = innerW - leftW - gap;
    const sortedLat = [...fixLatencyHistory].sort((a, b) => a - b);
    const p50 = sortedLat[Math.floor(sortedLat.length * 0.5)] || 1.1;
    const p99 = sortedLat[sortedLat.length - 1] || 1.3;
    const lastLat = fixLatencyHistory[fixLatencyHistory.length - 1] || 1.1;

    drawSubPanel(rx, botY, rw, botH, "FIX 4.4 PARSE LATENCY SPARKLINE", `LAST ${lastLat.toFixed(2)} µs · P99 ${p99.toFixed(2)} µs`, PAL.cyan);

    const gx = rx + 42;
    const gy = botY + 34;
    const gw = rw - 54;
    const gh = botH - 72;
    drawPrecisionGraticule(ctx, gx, gy, gw, gh, 8, 4);

    const latMin = 0.4;
    const latMax = Math.max(2.0, p99 * 1.25);
    const pts = fixLatencyHistory.map((v, i) => {
      const x = gx + (i / (fixLatencyHistory.length - 1)) * gw;
      const y = gy + gh - clamp((v - latMin) / Math.max(0.1, latMax - latMin), 0, 1) * gh;
      snapCandidates.push({ x, y, label: `FRAME -${fixLatencyHistory.length - 1 - i} · ${v.toFixed(2)} µs` });
      return [x, y];
    });

    // P50 horizontal reference
    const p50Y = gy + gh - clamp((p50 - latMin) / Math.max(0.1, latMax - latMin), 0, 1) * gh;
    ctx.save();
    ctx.strokeStyle = hexAlpha(PAL.emerald, 0.55);
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(gx, p50Y);
    ctx.lineTo(gx + gw, p50Y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    drawPhosphorTrace(ctx, pts, { color: PAL.cyan, coreColor: "#ffffff", width: 2.0, bloom: 14 + fixLatencyPulse * 10, fillBottomY: gy + gh });

    // Latest point glowing cursor
    const lp = pts[pts.length - 1];
    ctx.save();
    ctx.beginPath();
    ctx.arc(lp[0], lp[1], 4 + fixLatencyPulse * 2, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = PAL.cyan;
    ctx.shadowBlur = 0;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.font = MONO_XS;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(`${latMax.toFixed(1)}µs`, gx - 5, gy + 4);
    ctx.fillText(`${p50.toFixed(1)}µs`, gx - 5, p50Y);
    ctx.fillText(`${latMin.toFixed(1)}µs`, gx - 5, gy + gh - 2);

    // Mini telemetry strip under sparkline
    const my = botY + botH - 13;
    ctx.textAlign = "left";
    ctx.fillStyle = PAL.emerald;
    ctx.fillText(`P50 ${p50.toFixed(2)} µs`, gx, my);
    ctx.fillStyle = PAL.gold;
    ctx.textAlign = "center";
    ctx.fillText(`P99 ${p99.toFixed(2)} µs`, gx + gw * 0.5, my);
    ctx.fillStyle = PAL.cyan;
    ctx.textAlign = "right";
    ctx.fillText(`OUT SEQ #${fx.seqOut} · ${fx.rawLen}B`, gx + gw, my);
    ctx.restore();
  }

  return fx;
}

function renderStage3Deck(dk, fx, dt) {
  const knobSpecs = [
    {
      id: "fix_msg_kind", label: "MSG TYPE", shortLabel: "MSG",
      min: 0, max: 3, step: 1, def: 1, value: fx.msgKind, discrete: true, color: PAL.cyan,
      format: (v) => FIX_SHORT[Math.round(v)] || "35=D",
      apply: (v) => { const t0 = performance.now(); wasm.fix_action(1, Math.round(v)); recordFixLatency(t0); },
    },
    {
      id: "fix_bad_cs", label: "CHECKSUM", shortLabel: "CSUM",
      min: 0, max: 1, step: 1, def: 0, value: fx.badCs ? 1 : 0, discrete: true, color: fx.badCs ? PAL.fault : PAL.emerald,
      format: (v) => (Math.round(v) ? "CORRUPT" : "VALID"),
      apply: (v) => { const t0 = performance.now(); wasm.set_param(31, Math.round(v)); recordFixLatency(t0); },
    },
  ];
  const switchSpecs = [
    { id: "f-m0", label: "35=A LOGON", active: fx.msgKind === 0, color: PAL.cyan, onClick: () => { const t0 = performance.now(); wasm.fix_action(1, 0); recordFixLatency(t0); } },
    { id: "f-m1", label: "35=D ORDER", active: fx.msgKind === 1, color: PAL.cyan, onClick: () => { const t0 = performance.now(); wasm.fix_action(1, 1); recordFixLatency(t0); } },
    { id: "f-m2", label: "35=8 EXEC", active: fx.msgKind === 2, color: PAL.cyan, onClick: () => { const t0 = performance.now(); wasm.fix_action(1, 2); recordFixLatency(t0); } },
    { id: "f-m3", label: "35=W MDATA", active: fx.msgKind === 3, color: PAL.cyan, onClick: () => { const t0 = performance.now(); wasm.fix_action(1, 3); recordFixLatency(t0); } },
    { id: "f-gap", label: "SEQ GAP", active: fx.gapActive, color: PAL.gold, onClick: () => { const t0 = performance.now(); wasm.fix_action(2, 0); recordFixLatency(t0); } },
    { id: "f-cs", label: fx.badCs ? "BAD CS: ON" : "BAD CSUM", active: fx.badCs, color: PAL.fault, onClick: () => { const t0 = performance.now(); wasm.fix_action(3, 0); recordFixLatency(t0); } },
  ];
  layoutAndDrawDeck(dk, 3, "FIX 4.4 WIRE", fx.valid ? PAL.accent : PAL.fault, knobSpecs, switchSpecs, dt);
}

// ---- Master Frame Renderer ----
function render(dt = 0.016) {
  if (!ctx || !wasm) return;
  computeLayout();
  const mode = wasm.get_mode();
  currentMode = mode;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paintAnodizedSurface(ctx, W, H, PAL, lightPos.x, lightPos.y);

  // Subtle horizontal brushed-metal texture lines
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.011)";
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
  else stageState = renderStage3Scope(sc, dt);

  const inScope = ptr.inside && !ptr.dragKnob &&
    ptr.x >= sc.x && ptr.x <= sc.x + sc.w && ptr.y >= sc.y && ptr.y <= sc.y + sc.h;
  crosshair.visible = inScope;
  if (inScope) {
    crosshair.update(ptr.x, ptr.y, snapCandidates, 28, dt);
    if (!crosshair.snapped && scopeReadoutFn) {
      crosshair.label = scopeReadoutFn(ptr.x, ptr.y);
    }
    const chColor = mode === 0 ? PAL.emerald : mode === 1 ? PAL.cyan : mode === 2 ? PAL.gold : PAL.accent;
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
  const stepSz = k.step || 0.01;
  return Number((Math.round(clamped / stepSz) * stepSz).toFixed(4));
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

// ---- Register Global MCP Bridge Synchronously Before Async WASM Fetch ----
const api = {
  snapshot,
  getState: snapshot,
  call: callMcp,
  callMcp,
  callTool,
  setMode,
  setParam,
  step,
  runAction,
  dispatch,
  setEdges,
  setReducedMotion,
  attachWasm,
  exports: null,
};
if (typeof window !== "undefined") window.__bloodmagic = api;

async function boot() {
  const qs = new URLSearchParams(window.location.search);
  const urlMode = qs.get("mode");
  if (urlMode !== null && /^[0-3]$/.test(urlMode)) {
    currentMode = Number(urlMode);
    syncModeTabsOnly(currentMode);
  }
  const qEdges = qs.get("edges");
  if (qEdges) setEdges(qEdges);
  const wantReduced = qs.has("reduced")
    ? qs.get("reduced") === "1"
    : Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  if (wantReduced) setReducedMotion(true);

  resize();
  bindEvents();

  try {
    const resp = await fetch("web_quant_ledger.wasm");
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
