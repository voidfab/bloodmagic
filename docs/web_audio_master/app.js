(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["audio_lufs", "audio_denoise", "audio_reverb", "audio_codec_pcm"];
  const MODE_TITLES = [
    "ITU-R BS.1770-4 LUFS",
    "Voice Restoration DSP",
    "8x8 Hadamard FDN Reverb",
    "Broadcast Audio Codecs",
  ];
  const LUFS_TARGETS = ["EBU R128 (-23)", "Streaming (-14)", "VoiceAssistant (-16)"];
  const LUFS_SOURCES = ["Broadcast Voice", "Hot Pop +ISP", "Quiet Dialogue", "Dynamic Orchestral"];
  const REVERB_PRESETS = ["Room", "Plate", "Hall", "Cathedral", "StudioBooth"];
  const WALL_NAMES = ["Left", "Right", "Front", "Back", "Floor", "Ceiling"];
  const CONTAINERS = ["BWF (RIFF/WAVE+bext)", "RF64 (EBU ds64)", "AIFF (FORM/SSND)"];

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

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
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

  let wasm = null;
  let memory = null;
  let basePtr = 0;
  let wasmBytes = 0;
  let importCount = 0;
  let exportCount = 0;
  let W = 960;
  let H = 600;
  let dpr = 1;
  let lastTs = 0;
  let edges = "square";
  let reducedMotion = false;

  const MONO_SM = '10px "JetBrains Mono", ui-monospace, monospace';
  const DISPLAY = '600 13px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif';

  function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
  function hex16(h) { return "0x" + ((h >>> 0) & 0xffff).toString(16).toUpperCase().padStart(4, "0"); }
  function hexSpaced(off, n) {
    const arr = new Uint8Array(memory.buffer, basePtr + off, n);
    let out = "";
    for (let i = 0; i < arr.length; i++) out += (i ? " " : "") + arr[i].toString(16).toUpperCase().padStart(2, "0");
    return out;
  }
  function utf8Slice(off, len) {
    if (!len) return "";
    const bytes = new Uint8Array(memory.buffer, basePtr + off, len);
    if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8").decode(bytes);
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return s;
  }
  function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
  function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
  function u32(off, n) { return Array.from(new Uint32Array(memory.buffer, basePtr + off, n)); }
  function i32(off, n) { return Array.from(new Int32Array(memory.buffer, basePtr + off, n)); }
  function f32(off, n) { return Array.from(new Float32Array(memory.buffer, basePtr + off, n)); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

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

  function setEdges(shape) {
    edges = ["square", "chamfered", "rounded"].includes(shape) ? shape : "square";
    if (typeof document !== "undefined") {
      document.documentElement.dataset.edges = edges;
      for (const k of ["square", "chamfered", "rounded"]) toggleClass(`btn-edge-${k}`, "active", k === edges);
    }
    render();
    return edges;
  }

  function setReducedMotion(on) {
    reducedMotion = Boolean(on);
    if (typeof document !== "undefined") {
      document.documentElement.dataset.reducedMotion = String(reducedMotion);
      setText("btn-motion", `Motion: ${reducedMotion ? "Reduced" : "Live"}`);
      toggleClass("btn-motion", "warn", reducedMotion);
    }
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
    syncDom(); render();
    return ok;
  }

  function setMode(m) {
    if (!wasm) return 0;
    const idx = typeof m === "number" ? m : MODES.indexOf(String(m || "").toLowerCase());
    const out = wasm.set_mode(idx < 0 ? 0 : idx);
    syncDom(); render();
    return out;
  }

  function step(dt) {
    if (!wasm) return 0;
    const h = wasm.step_studio(Number(dt) || 0.02);
    syncDom(); render();
    return h;
  }

  function runAction(domain, act, arg) {
    if (!wasm) return null;
    if (domain === "audio_lufs") wasm.lufs_action(act, arg || 0);
    else if (domain === "audio_denoise") wasm.denoise_action(act, arg || 0);
    else if (domain === "audio_reverb") wasm.reverb_action(act, arg || 0);
    else if (domain === "audio_codec_pcm") wasm.codec_action(act, arg || 0);
    syncDom(); render();
    return snapshot();
  }

  function dispatch(action, payload) {
    if (!wasm) return null;
    const g = gU32();
    if (action === "mode") wasm.set_mode(Number(payload) || 0);
    else if (action === "toggle_run") wasm.set_run(g[G.RUN] !== 0 ? 0 : 1);
    else if (action === "run") wasm.set_run(payload ? 1 : 0);
    else if (action === "step") wasm.step_studio(Number(payload) || 0.02);
    else if (action === "reset") wasm.init_studio(6700);
    syncDom(); render();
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
      else if (name === "set_mode") { const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase()); wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_param") { const pid = resolveParamId(a.id); const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value)); result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] }; }
      else if (name === "lufs_action") { wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readLufs()) }] }; }
      else if (name === "denoise_action") { wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readDenoise()) }] }; }
      else if (name === "reverb_action") { wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readReverb()) }] }; }
      else if (name === "codec_action") { wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readCodec()) }] }; }
      else if (name === "step") { wasm.mcp_exec(4, 0, Number(a.dt || 0.02)); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "reset") { wasm.mcp_exec(5, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else { wasm.mcp_exec(99, 0, 0); const e = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } }; const o = $("mcp-out"); if (o) o.textContent = JSON.stringify(e, null, 2); return e; }
    } else {
      const e = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}` } };
      const o = $("mcp-out"); if (o) o.textContent = JSON.stringify(e, null, 2);
      return e;
    }
    syncDom(); render();
    const resp = { jsonrpc: "2.0", id, result };
    const out = $("mcp-out"); if (out) out.textContent = JSON.stringify(resp, null, 2);
    return resp;
  }

  function syncDom() {
    if (!wasm || typeof document === "undefined") return;
    const g = gU32();
    const mode = wasm.get_mode();
    setText("b-hash", hex32(wasm.get_hash()));
    setText("btn-run", g[G.RUN] !== 0 ? "Pause" : "Play");
    setText("ctl-sub", `mode=${MODES[mode]}`);
    const titleEl = $("ctl-title");
    if (titleEl && titleEl.firstChild) titleEl.firstChild.textContent = `${MODE_TITLES[mode]} `;
    for (let i = 0; i < 4; i++) {
      const tab = $(`mode-${i}`);
      if (tab) { tab.classList.toggle("active", i === mode); tab.setAttribute("aria-selected", String(i === mode)); }
      const grp = $(`grp-${i}`);
      if (grp) grp.classList.toggle("hidden", i !== mode);
    }

    const l = readLufs();
    const d = readDenoise();
    const r = readReverb();
    const c = readCodec();

    setText("k0-v", `I=${l.integratedLufs} LUFS · TP=${l.truePeakDbtp} dBTP · ${l.compliant ? "PASS" : l.normalized ? "CLAMPED" : "RAW"}`);
    setText("k1-v", `SNR +${d.snrGainDb}dB · GR ${d.deesserMaxGrDb}dB · ${d.clicksRepaired}/${d.clicksInjected} clicks`);
    setText("k2-v", `${r.preset} · RT60 ${r.rt60SetS}s · damp ${r.hfDamping} · 6 ER`);
    setText("k3-v", `${c.container.split(" ")[0]} · BFLC ${(c.losslessRatio * 100).toFixed(0)}% · ${c.crc16Ok && c.bitExact ? "EXACT" : "CRC FAULT"}`);

    // Mode 0 controls
    setVal("ctl-l-target", l.targetId); setVal("ctl-l-source", l.sourceId);
    setVal("ctl-l-trim", l.trimDb); setText("v-l-trim", l.trimDb.toFixed(1));
    toggleClass("btn-l-norm", "active", l.normalized);
    toggleClass("btn-l-bypass", "active", !l.normalized);
    for (let i = 0; i < 3; i++) toggleClass(`btn-l-t${i}`, "active", l.targetId === i);
    setText("btn-l-soft", `Ceiling: ${l.softPeakTrim ? "Soft Trim" : "Linear Clamp"}`);
    toggleClass("btn-l-soft", "ok", l.softPeakTrim);

    // Mode 1 controls
    setVal("ctl-d-preset", d.preset);
    setVal("ctl-d-over", d.oversub); setText("v-d-over", d.oversub.toFixed(2));
    setVal("ctl-d-thr", d.deesserThresholdDb); setText("v-d-thr", d.deesserThresholdDb.toFixed(1));
    setVal("ctl-d-sig", d.declickSigma); setText("v-d-sig", d.declickSigma.toFixed(1));
    setText("btn-d-dn", `Wiener/MMSE: ${d.enableDenoise ? "ON" : "OFF"}`);
    toggleClass("btn-d-dn", "ok", d.enableDenoise); toggleClass("btn-d-dn", "warn", !d.enableDenoise);
    setText("btn-d-de", `De-Esser 5-9k: ${d.enableDeesser ? "ON" : "OFF"}`);
    toggleClass("btn-d-de", "ok", d.enableDeesser); toggleClass("btn-d-de", "warn", !d.enableDeesser);
    setText("btn-d-dc", `De-Clicker: ${d.enableDeclick ? "ON" : "OFF"}`);
    toggleClass("btn-d-dc", "ok", d.enableDeclick); toggleClass("btn-d-dc", "warn", !d.enableDeclick);

    // Mode 2 controls
    setVal("ctl-r-preset", r.presetId);
    for (let i = 0; i < 5; i++) toggleClass(`btn-r-p${i}`, "active", r.presetId === i);
    setVal("ctl-r-rt60", r.rt60SetS); setText("v-r-rt60", r.rt60SetS.toFixed(2));
    setVal("ctl-r-damp", r.hfDamping); setText("v-r-damp", r.hfDamping.toFixed(2));
    setVal("ctl-r-wet", r.wet); setText("v-r-wet", r.wet.toFixed(2));
    setVal("ctl-r-pd", r.preDelayMs); setText("v-r-pd", r.preDelayMs.toFixed(1));
    setVal("ctl-r-er", r.erMix); setText("v-r-er", r.erMix.toFixed(2));

    // Mode 3 controls
    setVal("ctl-c-cont", c.containerId); setVal("ctl-c-sig", c.signalId);
    toggleClass("btn-c-bwf", "active", c.containerId === 0);
    toggleClass("btn-c-rf64", "active", c.containerId === 1);
    toggleClass("btn-c-aiff", "active", c.containerId === 2);
    setText("btn-c-tamper", `CRC-16 Tamper: ${c.tamperInjected ? "ON" : "OFF"}`);
    toggleClass("btn-c-tamper", "active", c.tamperInjected);
  }

  function resize() {
    if (!stage || typeof window === "undefined") return;
    const rect = stage.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(640, Math.round(rect.width || 960));
    H = Math.max(400, Math.round(rect.height || 600));
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
    render();
  }

  function panel(x, y, w, h, fill, stroke) {
    ctx.fillStyle = fill || C.face;
    ctx.strokeStyle = stroke || C.rule;
    ctx.lineWidth = 1;
    if (edges === "chamfered") {
      const c = 8;
      ctx.beginPath();
      ctx.moveTo(x + c, y); ctx.lineTo(x + w - c, y); ctx.lineTo(x + w, y + c);
      ctx.lineTo(x + w, y + h - c); ctx.lineTo(x + w - c, y + h); ctx.lineTo(x + c, y + h);
      ctx.lineTo(x, y + h - c); ctx.lineTo(x, y + c); ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (edges === "rounded") {
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
  }

  function drawGridBg() {
    ctx.fillStyle = C.bed;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#121518";
    ctx.lineWidth = 1;
    for (let x = 32; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke(); }
    for (let y = 32; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke(); }
  }

  // ---- MODE 0: ITU-R BS.1770-4 LUFS ----
  function drawLufs() {
    const l = readLufs();
    ctx.font = DISPLAY; ctx.fillStyle = C.ink;
    ctx.fillText("01 ITU-R BS.1770-4 LUFS & 4x POLYPHASE TRUE-PEAK METERING (bm_audio_lufs)", 16, 24);
    ctx.font = MONO_SM;
    ctx.fillStyle = l.compliant ? C.ok : l.ceilingOk ? C.warn : C.fault;
    ctx.fillText(`TARGET=${l.targetLabel} · CEIL=${l.ceilingDbtp} dBTP · ${l.compliant ? "COMPLIANT" : l.ceilingOk ? "NEEDS NORM" : "OVER CEILING"}`, W - 405, 24);

    // Left: Vertical Loudness & True-Peak Bar Bridge
    const mX = 16, mY = 36, mW = Math.floor(W * 0.44), mH = 384;
    panel(mX, mY, mW, mH, C.face, l.ceilingOk ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText("LIVE METERS (LUFS / dBTP · -48 .. 0 dB)", mX + 10, mY + 18);

    const plotY = mY + 32, plotH = mH - 92;
    const dbToY = (db) => plotY + (1 - Math.max(0, Math.min(1, (db + 48) / 48))) * plotH;

    // Grid lines
    [-42, -36, -30, -23, -16, -14, -6, -1, 0].forEach((db) => {
      const y = dbToY(db);
      ctx.strokeStyle = db === l.targetLufs ? C.signal : db === l.ceilingDbtp ? C.fault : "#1e2327";
      ctx.beginPath(); ctx.moveTo(mX + 34, y); ctx.lineTo(mX + mW - 14, y); ctx.stroke();
      ctx.fillStyle = db === l.targetLufs ? C.signal : db === l.ceilingDbtp ? C.fault : C.muted;
      ctx.fillText(String(db), mX + 8, y + 3);
    });

    const bars = [
      { label: "M (400ms)", val: l.momentaryLufs, col: C.info },
      { label: "S (3s)", val: l.shortTermLufs, col: C.ok },
      { label: "I (Gated)", val: l.integratedLufs, col: C.signal },
      { label: "SP dBFS", val: l.samplePeakDbfs, col: C.warn },
      { label: "4x TP", val: l.truePeakDbtp, col: l.ceilingOk ? C.ok : C.fault },
    ];
    const bw = Math.floor((mW - 60) / bars.length);
    bars.forEach((b, idx) => {
      const bx = mX + 42 + idx * bw;
      const topY = dbToY(b.val);
      ctx.fillStyle = C.bed;
      ctx.fillRect(bx, plotY, bw - 14, plotH);
      ctx.fillStyle = b.col;
      ctx.fillRect(bx, topY, bw - 14, Math.max(2, plotY + plotH - topY));
      ctx.fillStyle = C.ink;
      ctx.fillText(b.val.toFixed(1), bx + 2, Math.max(plotY + 12, topY - 4));
      ctx.fillStyle = C.muted;
      ctx.fillText(b.label, bx, plotY + plotH + 14);
    });

    // Summary row inside meter panel
    ctx.fillStyle = C.sec;
    ctx.fillText(`LRA: ${l.lraLu} LU  ·  PLR: ${l.plrLu} LU  ·  Gain Applied: ${l.appliedGainDb >= 0 ? "+" : ""}${l.appliedGainDb} dB`, mX + 10, mY + mH - 28);
    ctx.fillStyle = l.ceilingOk ? C.ok : C.fault;
    ctx.fillText(`Ceiling Check (${l.ceilingDbtp} dBTP): ${l.ceilingOk ? "VERIFIED CLAMPED" : "EXCEEDED!"}  ·  Peak-Limited: ${l.peakLimited ? "YES" : "NO"}`, mX + 10, mY + mH - 11);

    // Right Top: Momentary Loudness History + Target Band
    const rx = mX + mW + 10, rw = W - rx - 16, rtH = 198;
    panel(rx, mY, rw, rtH, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`MOMENTARY LUFS TRACE & TARGET BAND (${l.sourceLabel})`, rx + 10, mY + 18);
    const gx = rx + 36, gy = mY + 30, gw = rw - 48, gh = rtH - 50;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    const ty = gy + (1 - Math.max(0, Math.min(1, (l.targetLufs + 40) / 40))) * gh;
    ctx.fillStyle = "rgba(255,113,61,0.14)";
    ctx.fillRect(gx, ty - 7, gw, 14);
    ctx.strokeStyle = C.signal; ctx.beginPath(); ctx.moveTo(gx, ty); ctx.lineTo(gx + gw, ty); ctx.stroke();

    ctx.strokeStyle = C.info; ctx.lineWidth = 1.8; ctx.beginPath();
    l.history.forEach((v, i) => {
      const px = gx + (i / 63) * gw;
      const py = gy + (1 - Math.max(0, Math.min(1, (v + 40) / 40))) * gh;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = C.muted;
    ctx.fillText("0", rx + 18, gy + 10); ctx.fillText("-40", rx + 10, gy + gh);
    ctx.fillStyle = C.signal; ctx.fillText(`Target ${l.targetLufs} LUFS`, gx + gw - 108, ty - 4);

    // Right Mid: Waveform & Normalization Before/After Plan
    const rmY = mY + rtH + 10, rmH = 176;
    panel(rx, rmY, rw, rmH, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`OUTPUT WAVEFORM & NORMALIZATION PLAN (${l.normalized ? "NORMALIZED" : "RAW BYPASS"})`, rx + 10, rmY + 18);
    const wx = rx + 12, wy = rmY + 28, ww = rw - 24, wh = 86;
    ctx.fillStyle = C.bed; ctx.fillRect(wx, wy, ww, wh);
    const ceilLin = Math.pow(10, l.ceilingDbtp / 20);
    const cy = wy + wh / 2;
    ctx.strokeStyle = C.fault; ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(wx, cy - ceilLin * (wh * 0.46)); ctx.lineTo(wx + ww, cy - ceilLin * (wh * 0.46));
    ctx.moveTo(wx, cy + ceilLin * (wh * 0.46)); ctx.lineTo(wx + ww, cy + ceilLin * (wh * 0.46));
    ctx.stroke(); ctx.setLineDash([]);

    ctx.strokeStyle = l.normalized ? C.ok : C.warn; ctx.lineWidth = 1.5; ctx.beginPath();
    l.wave.forEach((s, i) => {
      const px = wx + (i / 127) * ww;
      const py = cy - Math.max(-1.05, Math.min(1.05, s)) * (wh * 0.46);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = C.sec;
    ctx.fillText(`Before Norm: I=${l.rawIntegratedLufs} LUFS · 4x TP=${l.rawTruePeakDbtp} dBTP`, rx + 12, rmY + 136);
    ctx.fillStyle = l.compliant ? C.ok : C.info;
    ctx.fillText(`After Norm : I=${l.integratedLufs} LUFS · 4x TP=${l.truePeakDbtp} dBTP · Mode=${l.softPeakTrim ? "SoftTrim" : "LinearClamp"}`, rx + 12, rmY + 156);

    // Bottom: Canonical JSON Snapshot
    const botY = mY + mH + 10, botH = H - botY - 26;
    panel(16, botY, W - 32, botH, C.face, C.rule);
    ctx.fillStyle = C.ok; ctx.fillText("CANONICAL LUFS SNAPSHOT (WASM OFF_L_SNAP · ITU-R BS.1770-4 / EBU R128)", 26, botY + 18);
    ctx.fillStyle = C.sec;
    const ch = Math.max(70, Math.floor((W - 64) / 6.3));
    for (let k = 0; k < 4 && k * ch < l.snapshotJson.length; k++) {
      ctx.fillText(l.snapshotJson.slice(k * ch, (k + 1) * ch), 26, botY + 38 + k * 16);
    }
  }

  // ---- MODE 1: VOICE RESTORATION ----
  function drawDenoise() {
    const d = readDenoise();
    ctx.font = DISPLAY; ctx.fillStyle = C.ink;
    ctx.fillText("02 VOICE RESTORATION: WIENER/MMSE + 5–9 kHz DE-ESSER + DE-CLICKER (bm_audio_denoise)", 16, 24);
    ctx.font = MONO_SM;
    ctx.fillStyle = d.snrGainDb > 0 ? C.ok : C.warn;
    ctx.fillText(`SNR GAIN=${d.snrGainDb >= 0 ? "+" : ""}${d.snrGainDb} dB · SIBILANCE GR=${d.deesserMaxGrDb} dB · CLICKS=${d.clicksRepaired}/${d.clicksInjected}`, W - 445, 24);

    // Top: Dual Waveform Overlay (Raw + Click Spikes vs Restored)
    const wY = 36, wH = 216;
    panel(16, wY, W - 32, wH, C.face, C.rule);
    ctx.fillStyle = C.muted;
    ctx.fillText(`WAVEFORM COMPARISON: RAW NOISY+CLICKS (muted/red) vs RESTORED VOICE (green) · NOISE FLOOR ${d.noiseFloorDb} dB`, 26, wY + 18);

    const gx = 28, gy = wY + 30, gw = W - 56, gh = wH - 64;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    const cy = gy + gh / 2;
    // Highlight sibilance zone [120..192]
    ctx.fillStyle = "rgba(246,203,115,0.09)";
    ctx.fillRect(gx + (120 / 255) * gw, gy, ((192 - 120) / 255) * gw, gh);
    ctx.fillStyle = C.warn;
    ctx.fillText("5–9 kHz Sibilance Burst", gx + (124 / 255) * gw, gy + 12);

    // Raw trace
    ctx.strokeStyle = "#687175"; ctx.lineWidth = 1.1; ctx.beginPath();
    d.raw.forEach((v, i) => {
      const px = gx + (i / 255) * gw, py = cy - Math.max(-1.2, Math.min(1.2, v)) * (gh * 0.42);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Restored trace
    ctx.strokeStyle = C.ok; ctx.lineWidth = 1.8; ctx.beginPath();
    d.clean.forEach((v, i) => {
      const px = gx + (i / 255) * gw, py = cy - Math.max(-1.2, Math.min(1.2, v)) * (gh * 0.42);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Click spike markers (42, 108, 214)
    [42, 108, 214].forEach((idx) => {
      const px = gx + (idx / 255) * gw;
      const pyRaw = cy - Math.max(-1.2, Math.min(1.2, d.raw[idx])) * (gh * 0.42);
      const rep = d.enableDeclick && d.clicksRepaired > 0;
      ctx.strokeStyle = rep ? C.ok : C.fault;
      ctx.beginPath(); ctx.arc(px, pyRaw, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = rep ? C.ok : C.fault;
      ctx.fillText(rep ? "REPAIRED" : "CLICK!", px - 18, pyRaw < cy ? pyRaw - 9 : pyRaw + 16);
    });

    ctx.fillStyle = C.sec;
    ctx.fillText(`SNR Before: ${d.snrBeforeDb} dB  ->  SNR After: ${d.snrAfterDb} dB  (Gain: ${d.snrGainDb >= 0 ? "+" : ""}${d.snrGainDb} dB)  ·  Max Click Spike Reduction: ${d.maxClickReduction}`, 26, wY + wH - 12);

    // Bottom Left: 32-Bin Wiener/MMSE Spectral Gain & PSD
    const bY = wY + wH + 10, bH = H - bY - 26;
    const lw = Math.floor((W - 40) * 0.54);
    panel(16, bY, lw, bH, C.face, C.rule);
    ctx.fillStyle = C.info; ctx.fillText(`WIENER/MMSE SPECTRAL GAIN (32 BINS · 0..12 kHz · oversub=${d.oversub})`, 26, bY + 18);
    const bx0 = 28, by0 = bY + 32, bw = lw - 24, bh = bH - 64;
    ctx.fillStyle = C.bed; ctx.fillRect(bx0, by0, bw, bh);
    // Highlight 5..9 kHz region (bins 13..24)
    ctx.fillStyle = "rgba(255,113,61,0.12)";
    ctx.fillRect(bx0 + (13 / 32) * bw, by0, (11 / 32) * bw, bh);
    const barW = bw / 32;
    d.wienerGain.forEach((gval, i) => {
      const h1 = Math.max(2, gval * (bh - 8));
      ctx.fillStyle = (i >= 13 && i <= 24) ? C.signal : C.info;
      ctx.fillRect(bx0 + i * barW + 1, by0 + bh - h1, Math.max(2, barW - 3), h1);
    });
    ctx.fillStyle = C.muted;
    ctx.fillText("0 Hz", bx0, by0 + bh + 14);
    ctx.fillText("5–9 kHz De-Esser Band", bx0 + (13 / 32) * bw, by0 + bh + 14);
    ctx.fillText("12 kHz", bx0 + bw - 36, by0 + bh + 14);

    // Bottom Right: Split-Band De-Esser GR Envelope & JSON Snapshot
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, bY, rw, bH, C.face, C.rule);
    ctx.fillStyle = C.warn;
    ctx.fillText(`SPLIT-BAND 5–9 kHz DE-ESSER GR (Max ${d.deesserMaxGrDb} dB · Mean ${d.deesserMeanGrDb} dB)`, rx + 10, bY + 18);
    const dx0 = rx + 12, dy0 = bY + 32, dw = rw - 24, dh = 104;
    ctx.fillStyle = C.bed; ctx.fillRect(dx0, dy0, dw, dh);
    ctx.strokeStyle = C.warn; ctx.lineWidth = 1.8; ctx.beginPath();
    d.deesserGr.forEach((gr, i) => {
      const px = dx0 + (i / 63) * dw;
      const py = dy0 + (Math.min(16, gr) / 16) * (dh - 6) + 2;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = C.muted; ctx.fillText("0 dB GR", dx0 + 4, dy0 + 12); ctx.fillText("-16 dB GR", dx0 + 4, dy0 + dh - 4);
    ctx.fillStyle = C.ok; ctx.fillText("VOICE RESTORATION SNAPSHOT (OFF_D_SNAP):", rx + 10, dy0 + dh + 22);
    ctx.fillStyle = C.sec;
    const ch = Math.max(40, Math.floor((rw - 24) / 6.3));
    for (let k = 0; k < 4 && k * ch < d.snapshotJson.length; k++) {
      ctx.fillText(d.snapshotJson.slice(k * ch, (k + 1) * ch), rx + 10, dy0 + dh + 38 + k * 15);
    }
  }

  // ---- MODE 2: 8x8 HADAMARD FDN REVERB ----
  function drawReverb() {
    const r = readReverb();
    ctx.font = DISPLAY; ctx.fillStyle = C.ink;
    ctx.fillText("03 8x8 ORTHOGONAL HADAMARD FDN REVERB & 6-WALL EARLY REFLECTIONS (bm_audio_reverb)", 16, 24);
    ctx.font = MONO_SM;
    ctx.fillStyle = C.ok;
    ctx.fillText(`PRESET=${r.preset} · RT60=${r.rt60SetS}s (T30=${r.t30S}s) · DAMP=${r.hfDamping} · CORR=${r.interChannelCorr}`, W - 435, 24);

    // Top Left: Schroeder EDC Decay Curve (0 to -60 dB)
    const topY = 36, topH = 266, lw = Math.floor((W - 40) * 0.56);
    panel(16, topY, lw, topH, C.face, C.rule);
    ctx.fillStyle = C.signal;
    ctx.fillText(`SCHROEDER BACKWARD-INTEGRATED EDC DECAY CURVE (EDT ${r.edtS}s · T20 ${r.t20S}s · T30 ${r.t30S}s)`, 26, topY + 18);
    const gx = 48, gy = topY + 32, gw = lw - 46, gh = topH - 64;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);

    [0, -5, -20, -35, -60].forEach((db) => {
      const y = gy + (-db / 65) * gh;
      ctx.strokeStyle = (db === -5 || db === -35) ? "#3b2c1a" : "#1a1f24";
      ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + gw, y); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.fillText(`${db}dB`, 18, y + 3);
    });

    // Impulse sweep playhead
    const sx = gx + r.pingPhase * gw;
    ctx.strokeStyle = "rgba(155,216,178,0.45)";
    ctx.beginPath(); ctx.moveTo(sx, gy); ctx.lineTo(sx, gy + gh); ctx.stroke();

    // EDC Curve
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2.1; ctx.beginPath();
    r.edcDb.forEach((db, i) => {
      const px = gx + (i / 127) * gw;
      const py = gy + (Math.min(65, Math.max(0, -db)) / 65) * gh;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = C.muted;
    ctx.fillText("0.0s", gx, gy + gh + 14);
    ctx.fillText(`${Math.max(0.8, r.rt60SetS * 1.15).toFixed(2)}s`, gx + gw - 36, gy + gh + 14);
    ctx.fillStyle = C.info;
    ctx.fillText(`Room: ${r.roomDims.widthM}m × ${r.roomDims.depthM}m × ${r.roomDims.heightM}m · abs=${r.roomDims.absorption} · damp_pole=${r.dampPole}`, 26, topY + topH - 8);

    // Top Right: 6-Wall Early Reflections Stereo Taps (L up / R down)
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, topY, rw, topH, C.face, C.rule);
    ctx.fillStyle = C.info;
    ctx.fillText(`6-WALL EARLY REFLECTIONS STEREO TAPS (L=cyan / R=orange · pre=${r.preDelayMs}ms)`, rx + 10, topY + 18);
    const ex = rx + 18, ey = topY + 34, ew = rw - 32, eh = 138, ecy = ey + eh / 2;
    ctx.fillStyle = C.bed; ctx.fillRect(ex, ey, ew, eh);
    ctx.strokeStyle = C.rule; ctx.beginPath(); ctx.moveTo(ex, ecy); ctx.lineTo(ex + ew, ecy); ctx.stroke();
    const maxMs = Math.max(40, ...r.taps.map((t) => t.delayMs * 1.15));
    r.taps.forEach((t) => {
      const px = ex + 10 + (t.delayMs / maxMs) * (ew - 24);
      const hL = Math.min(eh * 0.44, t.gainL * 145);
      const hR = Math.min(eh * 0.44, t.gainR * 145);
      ctx.strokeStyle = C.info; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(px, ecy); ctx.lineTo(px, ecy - hL); ctx.stroke();
      ctx.strokeStyle = C.signal; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(px + 3, ecy); ctx.lineTo(px + 3, ecy + hR); ctx.stroke();
      ctx.fillStyle = C.ink; ctx.fillText(t.wall[0], px - 2, ecy - hL - 4);
    });
    // Tap table below stems
    r.taps.forEach((t, idx) => {
      const col = idx % 2, row = Math.floor(idx / 2);
      ctx.fillStyle = C.sec;
      ctx.fillText(`${t.wall.padEnd(7)} ${t.delayMs.toFixed(1)}ms L:${t.gainL.toFixed(2)} R:${t.gainR.toFixed(2)}`, rx + 12 + col * Math.floor((rw - 20) / 2), ey + eh + 20 + row * 16);
    });

    // Bottom: 8x8 Hadamard FDN Prime Delay Lines + Feedback Gains & JSON Snapshot
    const bY = topY + topH + 10, bH = H - bY - 26;
    panel(16, bY, W - 32, bH, C.face, C.rule);
    ctx.fillStyle = C.ok; ctx.fillText("8x8 HADAMARD FDN TANK LINES (DISTINCT PRIMES · 1/sqrt(8) ORTHOGONAL MIXING MATRIX)", 26, bY + 18);
    const cw = Math.floor((W - 60) / 8);
    r.channels.forEach((ch, i) => {
      const cx = 26 + i * cw, cy = bY + 28;
      ctx.fillStyle = C.bed; ctx.fillRect(cx, cy, cw - 6, 78);
      ctx.strokeStyle = C.rule; ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 7, 77);
      ctx.fillStyle = C.signal; ctx.fillText(`CH${i} · ${ch.delaySamples}s`, cx + 6, cy + 15);
      ctx.fillStyle = C.ink; ctx.fillText(`g=${ch.feedbackGain.toFixed(3)}`, cx + 6, cy + 32);
      const bw2 = Math.round(ch.feedbackGain * (cw - 18));
      ctx.fillStyle = C.ok; ctx.fillRect(cx + 6, cy + 44, bw2, 8);
      ctx.fillStyle = C.muted; ctx.fillText(`E=${ch.energy.toFixed(2)}`, cx + 6, cy + 68);
    });
    ctx.fillStyle = C.sec;
    ctx.fillText(r.snapshotJson.slice(0, 128), 26, bY + bH - 28);
    ctx.fillText(r.snapshotJson.slice(128, 256), 26, bY + bH - 12);
  }

  // ---- MODE 3: BROADCAST AUDIO CODECS ----
  function drawCodec() {
    const c = readCodec();
    ctx.font = DISPLAY; ctx.fillStyle = C.ink;
    ctx.fillText("04 BROADCAST CONTAINERS (BWF/RF64/AIFF), G.711, IMA-ADPCM & FIXED-LPC+RICE (bm_audio_codec_pcm)", 16, 24);
    ctx.font = MONO_SM;
    ctx.fillStyle = c.crc16Ok && c.bitExact ? C.ok : C.fault;
    ctx.fillText(`CRC-16/IBM=${c.crc16Actual} (exp ${c.crc16Expected}) · ${c.crc16Ok ? "BIT-EXACT PASS" : "FAIL-CLOSED CrcMismatch"}`, W - 430, 24);

    // Top Left: Codec Compression Ratio & SNR Benchmark Table + Bars
    const topY = 36, topH = 264, lw = Math.floor((W - 40) * 0.54);
    panel(16, topY, lw, topH, C.face, C.rule);
    ctx.fillStyle = C.info;
    ctx.fillText(`CODEC COMPARISON (${c.sampleCount} PCM16 samples = ${c.rawBytes}B raw · 48 kHz)`, 26, topY + 18);

    const rows = [
      { name: "Raw PCM16", bytes: c.rawBytes, ratio: 1.0, snr: "INF (Lossless)", col: C.edge },
      { name: "G.711 mu-Law", bytes: c.ulawBytes, ratio: c.ulawBytes / c.rawBytes, snr: `${c.ulawSnrDb} dB (2:1)`, col: C.info },
      { name: "G.711 A-Law", bytes: c.alawBytes, ratio: c.alawBytes / c.rawBytes, snr: `${c.alawSnrDb} dB (2:1)`, col: C.info },
      { name: "IMA-ADPCM 4b", bytes: c.adpcmBytes, ratio: c.adpcmBytes / c.rawBytes, snr: `${c.adpcmSnrDb} dB (~4:1)`, col: C.warn },
      { name: `LPC${c.lpcOrder}+Rice(k=${c.riceK})`, bytes: c.bflcBytes, ratio: c.losslessRatio, snr: c.bitExact ? "BIT-EXACT (0 err)" : "CRC REJECTED!", col: c.bitExact ? C.ok : C.fault },
    ];
    const barMaxW = lw - 245;
    rows.forEach((row, idx) => {
      const ry = topY + 38 + idx * 42;
      ctx.fillStyle = C.ink; ctx.fillText(row.name, 26, ry + 13);
      ctx.fillStyle = C.bed; ctx.fillRect(142, ry, barMaxW, 18);
      ctx.fillStyle = row.col; ctx.fillRect(142, ry, Math.max(6, Math.min(barMaxW, row.ratio * barMaxW)), 18);
      ctx.fillStyle = C.sec;
      ctx.fillText(`${row.bytes}B (${(row.ratio * 100).toFixed(0)}%)`, 148, ry + 13);
      ctx.fillStyle = idx === 4 ? (c.bitExact ? C.ok : C.fault) : C.muted;
      ctx.fillText(row.snr, 148 + barMaxW + 6, ry + 13);
    });

    // Top Right: Binary Container & BFLC Frame Hex Inspector
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, topY, rw, topH, C.face, c.crc16Ok ? C.ok : C.fault);
    ctx.fillStyle = C.signal;
    ctx.fillText(`CONTAINER WIRE (${c.container} · ${c.containerBytes}B · ${c.containerOk ? "VALID" : "ERR"})`, rx + 10, topY + 18);
    ctx.fillStyle = C.info;
    ctx.fillText(c.containerHeadHex.slice(0, 56), rx + 10, topY + 40);
    ctx.fillText(c.containerHeadHex.slice(56, 112), rx + 10, topY + 56);

    ctx.fillStyle = c.crc16Ok ? C.ok : C.fault;
    ctx.fillText(`BFLC LOSSLESS FRAME (${c.bflcBytes}B · ord=${c.lpcOrder} · k=${c.riceK} · CRC-16/0x8005)`, rx + 10, topY + 94);
    ctx.fillStyle = C.sec;
    ctx.fillText(`HDR: ${c.bflcHeadHex.slice(0, 50)}`, rx + 10, topY + 114);
    ctx.fillText(`     ${c.bflcHeadHex.slice(50, 100)}`, rx + 10, topY + 130);
    ctx.fillStyle = c.crc16Ok ? C.ok : C.fault;
    ctx.fillText(`END+CRC16: ${c.bflcTailHex}  exp=${c.crc16Expected} act=${c.crc16Actual}`, rx + 10, topY + 154);
    if (!c.crc16Ok) {
      ctx.fillStyle = C.fault;
      ctx.fillText(`TAMPER FAULT AT BYTE[${c.tamperPos}] (^0x40):`, rx + 10, topY + 186);
      ctx.fillText("Decoder aborted fail-closed (CodecError::CrcMismatch).", rx + 10, topY + 204);
    } else {
      ctx.fillStyle = C.ok;
      ctx.fillText(`VERIFIED: 128/128 samples bit-exact (max_abs_err = ${c.maxAbsErr})`, rx + 10, topY + 190);
      ctx.fillStyle = C.muted;
      ctx.fillText(`Lossless savings: ${c.losslessSavingsPct}% vs raw 16-bit PCM`, rx + 10, topY + 210);
    }

    // Bottom: Waveform Reconstruction (PCM Source vs Lossless vs IMA-ADPCM) + JSON Snapshot
    const bY = topY + topH + 10, bH = H - bY - 26;
    panel(16, bY, W - 32, bH, C.face, C.rule);
    ctx.fillStyle = C.muted;
    ctx.fillText("RECONSTRUCTED WAVEFORM OVERLAY (Source PCM16=ink · Fixed-LPC+Rice=green · IMA-ADPCM 4:1=amber)", 26, bY + 18);
    const wx = 26, wy = bY + 28, ww = W - 52, wh = Math.max(70, bH - 86), wcy = wy + wh / 2;
    ctx.fillStyle = C.bed; ctx.fillRect(wx, wy, ww, wh);
    const plotI32 = (arr, col, lw2) => {
      ctx.strokeStyle = col; ctx.lineWidth = lw2; ctx.beginPath();
      arr.forEach((v, i) => {
        const px = wx + (i / 127) * ww;
        const py = wcy - (v / 32768) * (wh * 0.44);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
    };
    plotI32(c.pcmSrc, C.ink, 1.2);
    plotI32(c.pcmAdpcm, C.warn, 1.4);
    if (c.bitExact) plotI32(c.pcmDec, C.ok, 1.8);

    ctx.fillStyle = C.sec;
    ctx.fillText(c.snapshotJson.slice(0, 130), 26, bY + bH - 28);
    ctx.fillText(c.snapshotJson.slice(130, 260), 26, bY + bH - 12);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawLufs();
    else if (mode === 1) drawDenoise();
    else if (mode === 2) drawReverb();
    else drawCodec();
    ctx.font = MONO_SM; ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   edges=${edges}   hash=${hex32(wasm.get_hash())}   imports=${importCount}   caps=[]`, 16, H - 10);
  }

  function attachWasm(buf) {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    wasmBytes = bytes.byteLength;
    const mod = new WebAssembly.Module(bytes);
    const imps = WebAssembly.Module.imports(mod);
    importCount = imps.length;
    if (importCount !== 0) throw new Error(`Expected 0 WASM imports, got ${importCount}`);
    exportCount = WebAssembly.Module.exports(mod).length;
    const inst = new WebAssembly.Instance(mod, {});
    wasm = inst.exports;
    memory = wasm.memory;
    basePtr = wasm.get_base_ptr();
    wasm.init_studio(6700);
    return snapshot();
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    window.addEventListener("resize", resize);
    for (let i = 0; i < 4; i++) $(`mode-${i}`).addEventListener("click", () => dispatch("mode", i));
    for (const k of ["square", "chamfered", "rounded"]) $(`btn-edge-${k}`).addEventListener("click", () => setEdges(k));
    $("btn-motion").addEventListener("click", () => setReducedMotion(!reducedMotion));
    $("btn-run").addEventListener("click", () => dispatch("toggle_run"));
    $("btn-step").addEventListener("click", () => dispatch("step", 0.02));
    $("btn-reset").addEventListener("click", () => dispatch("reset"));

    const bind = (id, key) => $(id).addEventListener("input", (e) => setParam(key, Number(e.target.value)));
    const bindSel = (id, key) => $(id).addEventListener("change", (e) => setParam(key, Number(e.target.value)));

    // Mode 0: LUFS
    bindSel("ctl-l-target", "lufs_target"); bindSel("ctl-l-source", "lufs_source");
    bind("ctl-l-trim", "lufs_trim_db");
    $("btn-l-norm").addEventListener("click", () => runAction("audio_lufs", 1, 0));
    $("btn-l-bypass").addEventListener("click", () => runAction("audio_lufs", 2, 0));
    $("btn-l-t0").addEventListener("click", () => runAction("audio_lufs", 3, 0));
    $("btn-l-t1").addEventListener("click", () => runAction("audio_lufs", 3, 1));
    $("btn-l-t2").addEventListener("click", () => runAction("audio_lufs", 3, 2));
    $("btn-l-soft").addEventListener("click", () => runAction("audio_lufs", 4, 0));

    // Mode 1: Denoise
    bindSel("ctl-d-preset", "denoise_preset");
    bind("ctl-d-over", "denoise_oversub"); bind("ctl-d-thr", "deesser_threshold"); bind("ctl-d-sig", "declick_sigma");
    $("btn-d-dn").addEventListener("click", () => runAction("audio_denoise", 1, 0));
    $("btn-d-de").addEventListener("click", () => runAction("audio_denoise", 2, 0));
    $("btn-d-dc").addEventListener("click", () => runAction("audio_denoise", 3, 0));
    $("btn-d-all").addEventListener("click", () => runAction("audio_denoise", 4, 0));
    $("btn-d-none").addEventListener("click", () => runAction("audio_denoise", 5, 0));

    // Mode 2: Reverb
    bindSel("ctl-r-preset", "reverb_preset");
    for (let i = 0; i < 5; i++) $(`btn-r-p${i}`).addEventListener("click", () => runAction("audio_reverb", 1, i));
    bind("ctl-r-rt60", "reverb_rt60"); bind("ctl-r-damp", "reverb_damping");
    bind("ctl-r-wet", "reverb_wet"); bind("ctl-r-pd", "reverb_predelay"); bind("ctl-r-er", "reverb_er_mix");
    $("btn-r-ping").addEventListener("click", () => runAction("audio_reverb", 2, 0));
    $("btn-r-next").addEventListener("click", () => runAction("audio_reverb", 3, 0));

    // Mode 3: Codecs
    bindSel("ctl-c-cont", "codec_container"); bindSel("ctl-c-sig", "codec_signal");
    $("btn-c-bwf").addEventListener("click", () => runAction("audio_codec_pcm", 1, 0));
    $("btn-c-rf64").addEventListener("click", () => runAction("audio_codec_pcm", 1, 1));
    $("btn-c-aiff").addEventListener("click", () => runAction("audio_codec_pcm", 1, 2));
    $("btn-c-tamper").addEventListener("click", () => runAction("audio_codec_pcm", 2, 0));
    $("btn-c-clean").addEventListener("click", () => runAction("audio_codec_pcm", 4, 0));

    $("mcp-send").addEventListener("click", () => callMcp($("mcp-in").value));
    $("mcp-init").addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
    $("mcp-list").addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.05, Math.max(0.008, (ts - lastTs) / 1000)) : 1 / 60;
    lastTs = ts;
    if (wasm) {
      if (!reducedMotion) wasm.step_studio(dt);
      render();
      if ((gU32()[G.FRAME] % 6) === 0) syncDom();
    }
    requestAnimationFrame(frame);
  }

  const api = {
    snapshot, getState: snapshot, setMode, setParam, step, runAction, dispatch,
    callTool, callMcp, setEdges, setReducedMotion, attachWasm,
  };
  if (typeof window !== "undefined") window.__bloodmagic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  async function boot() {
    resize();
    bindEvents();
    const qs = new URLSearchParams(window.location.search);
    const qEdges = qs.get("edges"); if (qEdges) setEdges(qEdges);
    if (qs.get("reduced") === "1") setReducedMotion(true);
    try {
      const resp = await fetch("audio_master_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      attachWasm(await resp.arrayBuffer());
      const urlMode = qs.get("mode");
      if (urlMode !== null && /^[0-3]$/.test(urlMode)) wasm.set_mode(Number(urlMode));
      if (reducedMotion) wasm.set_run(0);
      setText("b-imports", String(importCount));
      setText("b-bytes", `${(wasmBytes / 1024).toFixed(1)} KB`);
      setText("b-exports", String(exportCount));
      syncDom();
      const out = $("mcp-out");
      if (out) out.textContent = JSON.stringify({ ready: true, protocolVersion: "2024-11-05", studio: "audio_master_studio", tools: TOOLS.map((x) => x.name) }, null, 2);
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) { el.style.display = "block"; el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`; }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
