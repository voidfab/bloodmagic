(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["rf", "fec", "ble", "can"];
  const MODE_TITLES = ["RF IQ DSP", "FEC CODEC", "BLE GATT", "CAN-FD / DBC"];
  const RF_PRESETS = ["FM Carrier", "AM Envelope", "2-FSK 0xA5", "DualTone+Blocker"];
  const RF_DEMODS = ["FM Quadrature", "AM Envelope", "2-FSK Matched"];
  const BLE_OPS = ["ExchangeMtuReq", "ReadReq", "WriteReq", "HandleValueNtf"];
  const BLE_AD_NAMES = { 0x01: "Flags", 0x03: "UUID16", 0x09: "CompleteName", 0x0a: "TxPower", 0xff: "MfrData" };
  const BLE_ATT_ERRS = { 0: "OK", 1: "InvalidHandle", 2: "ReadNotPermitted", 3: "WriteNotPermitted", 6: "ReqNotSupported", 10: "AttrNotFound" };
  const BLE_ADV_ERRS = ["OK", "Truncated", "InvalidLength", "MalformedAd"];
  const BLE_DISCLAIMER = "Wire framing & GATT codec ONLY — no radio hardware, OS Bluetooth stack, or SMP cryptographic pairing/encryption.";
  const ITP_KINDS = ["SF", "FF", "CF", "FC"];
  const ITP_ERRS = ["OK", "IsoTpSequenceError", "IsoTpOverflow"];
  const DBC_META = [
    { name: "EngineRPM", order: "Intel(LE)", start: 0, len: 16, unit: "rpm" },
    { name: "CoolantTemp", order: "Intel(LE)", start: 16, len: 8, unit: "C" },
    { name: "TorqueNm", order: "Motorola(BE)", start: 31, len: 12, unit: "Nm" },
    { name: "BusVoltage", order: "Motorola(BE)", start: 47, len: 12, unit: "V" },
  ];

  const OFF = {
    RF_I: 1024, RF_Q: 1536, RF_FI: 2048, RF_FQ: 2560, RF_PSD: 3072, RF_PSDR: 3328, RF_DEM: 3584, RF_BITS: 4096, RF_TAPS: 4224,
    RS_SYND: 6720, RS_MAP: 6784, VIT_IN: 7296, VIT_DEC: 7360, CRC_BUF: 17152, LFSR_R: 17216, LFSR_S: 17248, SYNC_D: 17280,
    BLE_W: 17664, BLE_TLV: 17920, BLE_GATT: 18048, BLE_REQ: 18560, BLE_RSP: 18624, BLE_CRV: 18688,
    CAN_D: 19200, CAN_SIG: 19264, CAN_TX: 19328, CAN_RX: 19456, CAN_LOG: 19584, CAN_ARB: 19840, CAN_BITS: 19904,
  };

  const T = {
    MODE: 0, FRAME: 1, RUN: 3, TIME: 5, MCP_CMDS: 7, MCP_CODE: 8,
    RF_PRESET: 16, RF_DEMOD: 17, RF_NCO: 18, RF_FIR_ON: 19, RF_CUT: 20, RF_TAPS: 21, RF_WIN: 22, RF_NOISE: 23,
    RF_PK_BIN: 24, RF_PK_HZ: 25, RF_PK_DB: 26, RF_NF_DB: 27, RF_SNR: 28, RF_PWR: 29, RF_PAPR: 30, RF_EVM: 31, RF_ACLR: 32, RF_ATTEN: 33, RF_FSK_ERR: 34, RF_EVALS: 35,
    F_PRESET: 40, F_RS_ERRS: 41, F_SEC_FL: 42, F_VIT_FL: 43, F_SEED: 44, F_STOL: 45,
    F_RS_OK: 46, F_RS_COR: 47, F_RS_EC: 48, F_RS_SNZ: 49, F_SEC_OK: 50, F_SEC_COR: 51, F_SEC_DED: 52, F_SEC_SYN: 53,
    F_VIT_OK: 54, F_VIT_PM: 55, F_VIT_MAT: 56, F_CRC_VAL: 57, F_CRC_LEN: 58, F_LFSR_OK: 60, F_SYNC_OFF: 61, F_SYNC_D: 62, F_SYNC_OK: 63, F_EVALS: 64,
    B_PRESET: 68, B_EXT: 69, B_OP: 70, B_HDL: 71, B_CMTU: 72, B_RSSI: 73, B_TX1M: 74, B_PATHN: 75,
    B_WLEN: 76, B_TLVN: 77, B_ADV_ERR: 78, B_MTU: 79, B_REQ_LEN: 80, B_RSP_LEN: 81, B_RSP_OP: 82, B_ATT_ERR: 83, B_DIST: 84, B_EVALS: 85,
    C_PRESET: 88, C_FD: 89, C_BRS: 90, C_DLC: 91, C_NOM: 92, C_DAT: 93, C_RATE: 94, C_ITPL: 95, C_ITPE: 96, C_RPM: 97, C_TRQ: 98,
    C_DLEN: 99, C_ITP_N: 100, C_ITP_OK: 101, C_ITP_EC: 102, C_ITP_RX: 103, C_FBITS: 104, C_LOAD: 105, C_LOAD_C: 106, C_EVALS: 107,
  };

  const PARAM_IDS = {
    rf_preset: 0, rf_demod: 1, rf_nco: 2, rf_fir_on: 3, rf_cut: 4, rf_taps: 5, rf_win: 6, rf_noise: 7,
    fec_preset: 10, fec_rs_errs: 11, fec_sec_flips: 12, fec_vit_flips: 13, fec_seed: 14, fec_sync_tol: 15,
    ble_preset: 20, ble_ext: 21, ble_op: 22, ble_hdl: 23, ble_cmtu: 24, ble_rssi: 25, ble_tx1m: 26, ble_path_n: 27,
    can_preset: 30, can_fd: 31, can_brs: 32, can_dlc: 33, can_nom: 34, can_dat: 35, can_rate: 36, can_itp_len: 37, can_itp_err: 38, can_rpm: 39, can_trq: 40,
  };

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across RF IQ DSP, FEC Codec, BLE GATT (framing_only:true), and CAN-FD/DBC.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (rf|fec|ble|can or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "eval_rf", description: "Run Welch PSD, NCO DDC shift, FIR filter, demodulator, and SNR/EVM/ACLR.", inputSchema: { type: "object", properties: {} } },
    { name: "eval_fec", description: "Run RS(255,223), SECDED(72,64), K=7 Viterbi, CRC-16-CCITT, and LFSR sync.", inputSchema: { type: "object", properties: { crc_input: { type: "string" } } } },
    { name: "eval_ble", description: "Run framing-only BLE ADV/EXT TLV codec, GATT dispatch, and RSSI distance (no radio/SMP crypto).", inputSchema: { type: "object", properties: {} } },
    { name: "eval_can", description: "Run CAN-FD 64B DLC, Intel/Motorola DBC unpack, ISO-TP reassembly, and bus load.", inputSchema: { type: "object", properties: {} } },
    { name: "step", description: "Advance studio frame clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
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
  function hex16(h) { return "0x" + (h & 0xffff).toString(16).toUpperCase().padStart(4, "0"); }
  function hexBytes(arr) { return arr.map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" "); }
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 112); }
  function f32(off, n) { return Array.from(new Float32Array(memory.buffer, basePtr + off, n)); }
  function u32(off, n) { return Array.from(new Uint32Array(memory.buffer, basePtr + off, n)); }
  function u8(off, n) { return Array.from(new Uint8Array(memory.buffer, basePtr + off, n)); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function writeUtf8(off, str, maxLen) {
    const out = new Uint8Array(memory.buffer, basePtr + off, maxLen);
    const s = String(str || "");
    const enc = typeof TextEncoder !== "undefined" ? new TextEncoder().encode(s) : Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
    const n = Math.min(maxLen, enc.length);
    for (let i = 0; i < maxLen; i++) out[i] = i < n ? enc[i] : 0;
    return n;
  }
  function readAscii(off, maxLen) {
    const b = new Uint8Array(memory.buffer, basePtr + off, maxLen);
    let s = "";
    for (let i = 0; i < maxLen && b[i] !== 0; i++) s += String.fromCharCode(b[i]);
    return s;
  }

  function readRf() {
    const t = tel();
    const dmode = Math.round(t[T.RF_DEMOD]);
    const preset = Math.round(t[T.RF_PRESET]);
    return {
      preset, presetName: RF_PRESETS[preset] || "FM",
      demod: dmode, demodName: RF_DEMODS[dmode] || "FM",
      ncoHz: Math.round(t[T.RF_NCO]),
      firOn: t[T.RF_FIR_ON] > 0.5,
      firCutHz: Math.round(t[T.RF_CUT]),
      firTaps: Math.round(t[T.RF_TAPS]),
      window: t[T.RF_WIN] > 0.5 ? "Blackman" : "Hann",
      noisePct: Math.round(t[T.RF_NOISE]),
      peakBin: Math.round(t[T.RF_PK_BIN]),
      peakFreqHz: +t[T.RF_PK_HZ].toFixed(1),
      peakDb: +t[T.RF_PK_DB].toFixed(2),
      noiseFloorDb: +t[T.RF_NF_DB].toFixed(2),
      snrDb: +t[T.RF_SNR].toFixed(2),
      powerDbfs: +t[T.RF_PWR].toFixed(2),
      paprDb: +t[T.RF_PAPR].toFixed(2),
      evmRms: +t[T.RF_EVM].toFixed(4),
      aclrDb: +t[T.RF_ACLR].toFixed(2),
      firAttenDb: +t[T.RF_ATTEN].toFixed(2),
      fskErrors: Math.round(t[T.RF_FSK_ERR]),
      fskBits: u32(OFF.RF_BITS, 8),
      psdDb: f32(OFF.RF_PSD, 64),
      psdRawDb: f32(OFF.RF_PSDR, 64),
      demodWave: f32(OFF.RF_DEM, 128),
      evals: Math.round(t[T.RF_EVALS]),
    };
  }

  function readFec() {
    const t = tel();
    const crc = Math.round(t[T.F_CRC_VAL]) & 0xffff;
    const clen = Math.min(64, Math.round(t[T.F_CRC_LEN]));
    return {
      preset: Math.round(t[T.F_PRESET]),
      rsInjected: Math.round(t[T.F_RS_ERRS]),
      rsOk: t[T.F_RS_OK] > 0.5,
      rsCorrected: Math.round(t[T.F_RS_COR]),
      rsErrCode: Math.round(t[T.F_RS_EC]),
      rsSyndNonZero: Math.round(t[T.F_RS_SNZ]),
      rsMap: u8(OFF.RS_MAP, 255),
      secdedFlips: Math.round(t[T.F_SEC_FL]),
      secdedOk: t[T.F_SEC_OK] > 0.5,
      secdedCorrected: t[T.F_SEC_COR] > 0.5,
      secdedDoubleErr: t[T.F_SEC_DED] > 0.5,
      secdedSynd: Math.round(t[T.F_SEC_SYN]),
      viterbiFlips: Math.round(t[T.F_VIT_FL]),
      viterbiOk: t[T.F_VIT_OK] > 0.5,
      viterbiMetric: Math.round(t[T.F_VIT_PM]),
      viterbiMatchBytes: Math.round(t[T.F_VIT_MAT]),
      viterbiIn: readAscii(OFF.VIT_IN, 8),
      viterbiOut: readAscii(OFF.VIT_DEC, 8),
      crcInput: readAscii(OFF.CRC_BUF, clen),
      crc16: crc,
      crc16Hex: hex16(crc),
      crcIs29B1: crc === 0x29b1,
      lfsrSeed: Math.round(t[T.F_SEED]),
      lfsrRoundtripOk: t[T.F_LFSR_OK] > 0.5,
      syncBestOffset: Math.round(t[T.F_SYNC_OFF]),
      syncBestDist: Math.round(t[T.F_SYNC_D]),
      syncTol: Math.round(t[T.F_STOL]),
      syncLocked: t[T.F_SYNC_OK] > 0.5,
      syncProfile: u32(OFF.SYNC_D, 64),
      evals: Math.round(t[T.F_EVALS]),
    };
  }

  function readBle() {
    const t = tel();
    const wlen = Math.min(128, Math.round(t[T.B_WLEN]));
    const tlvn = Math.min(8, Math.round(t[T.B_TLVN]));
    const tlvRaw = u32(OFF.BLE_TLV, tlvn * 4);
    const tlvs = [];
    for (let i = 0; i < tlvn; i++) {
      const tp = tlvRaw[i * 4];
      tlvs.push({ type: tp, name: BLE_AD_NAMES[tp] || "0x" + tp.toString(16), len: tlvRaw[i * 4 + 1], off: tlvRaw[i * 4 + 2], v0: tlvRaw[i * 4 + 3] });
    }
    const gRaw = u32(OFF.BLE_GATT, 48);
    const attrs = [];
    for (let i = 0; i < 6; i++) {
      const b = i * 8;
      attrs.push({
        handle: gRaw[b], handleHex: hex16(gRaw[b]), uuid16Hex: hex16(gRaw[b + 1]),
        r: (gRaw[b + 2] & 1) !== 0, w: (gRaw[b + 2] & 2) !== 0, n: (gRaw[b + 2] & 4) !== 0,
        len: gRaw[b + 3], valHex: hex16(gRaw[b + 4]),
      });
    }
    const advErr = Math.round(t[T.B_ADV_ERR]);
    const attErr = Math.round(t[T.B_ATT_ERR]);
    return {
      schema: "bm_ble_gatt.v1",
      framing_only: true,
      disclaimer: BLE_DISCLAIMER,
      preset: Math.round(t[T.B_PRESET]),
      extended: t[T.B_EXT] > 0.5,
      pduType: t[T.B_EXT] > 0.5 ? "ADV_EXT_IND" : "ADV_IND",
      wireLen: wlen,
      wireHex: hexBytes(u8(OFF.BLE_W, Math.min(wlen, 32))),
      tlvs,
      advErrCode: advErr,
      advErr: BLE_ADV_ERRS[advErr] || "Error",
      op: Math.round(t[T.B_OP]),
      opName: BLE_OPS[Math.round(t[T.B_OP])] || "ReadReq",
      handle: Math.round(t[T.B_HDL]),
      handleHex: hex16(Math.round(t[T.B_HDL])),
      clientMtu: Math.round(t[T.B_CMTU]),
      mtu: Math.round(t[T.B_MTU]),
      reqHex: hexBytes(u8(OFF.BLE_REQ, Math.round(t[T.B_REQ_LEN]))),
      rspHex: hexBytes(u8(OFF.BLE_RSP, Math.round(t[T.B_RSP_LEN]))),
      rspOp: Math.round(t[T.B_RSP_OP]),
      attErrCode: attErr,
      attErr: BLE_ATT_ERRS[attErr] || ("0x" + attErr.toString(16)),
      rssiDbm: Math.round(t[T.B_RSSI]),
      tx1mDbm: Math.round(t[T.B_TX1M]),
      pathLossN: +(t[T.B_PATHN] * 0.1).toFixed(1),
      distanceM: +t[T.B_DIST].toFixed(2),
      distanceCurve: f32(OFF.BLE_CRV, 32),
      attrs,
      evals: Math.round(t[T.B_EVALS]),
    };
  }

  function readCan() {
    const t = tel();
    const dlen = Math.min(64, Math.round(t[T.C_DLEN]));
    const sigF = f32(OFF.CAN_SIG, 8);
    const signals = DBC_META.map((m, i) => ({ ...m, raw: Math.round(sigF[i * 2]), phys: +sigF[i * 2 + 1].toFixed(2) }));
    const itpN = Math.min(12, Math.round(t[T.C_ITP_N]));
    const logRaw = u32(OFF.CAN_LOG, itpN * 4);
    const isotpFrames = [];
    for (let i = 0; i < itpN; i++) {
      isotpFrames.push({
        kind: ITP_KINDS[logRaw[i * 4]] || "?",
        meta: logRaw[i * 4 + 1],
        bytes: logRaw[i * 4 + 2],
        ok: logRaw[i * 4 + 3] === 1,
      });
    }
    const arbIds = u32(OFF.CAN_ARB, 6);
    const arbBits = u32(OFF.CAN_BITS, 6);
    const ec = Math.round(t[T.C_ITP_EC]);
    return {
      preset: Math.round(t[T.C_PRESET]),
      fd: t[T.C_FD] > 0.5,
      brs: t[T.C_BRS] > 0.5,
      dlc: Math.round(t[T.C_DLC]),
      dataLen: dlen,
      dataHex: hexBytes(u8(OFF.CAN_D, Math.min(dlen, 16))),
      nominalKbps: Math.round(t[T.C_NOM]),
      dataKbps: Math.round(t[T.C_DAT]),
      rateHz: Math.round(t[T.C_RATE]),
      rpmSet: Math.round(t[T.C_RPM]),
      torqueSet: Math.round(t[T.C_TRQ]),
      signals,
      isotpLen: Math.round(t[T.C_ITPL]),
      isotpRxBytes: Math.round(t[T.C_ITP_RX]),
      isotpOk: t[T.C_ITP_OK] > 0.5,
      isotpErrCode: ec,
      isotpErr: ITP_ERRS[ec] || "Error",
      isotpFrames,
      frameBits: Math.round(t[T.C_FBITS]),
      busLoadPct: +t[T.C_LOAD].toFixed(2),
      classicLoadPct: +t[T.C_LOAD_C].toFixed(2),
      arbOrder: arbIds.map((id, i) => ({ id: "0x" + id.toString(16).toUpperCase(), bits: arbBits[i] })),
      evals: Math.round(t[T.C_EVALS]),
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true, mode, modeName: MODES[mode] || "rf",
      frame: Math.round(t[T.FRAME]), running: t[T.RUN] > 0.5, time: +t[T.TIME].toFixed(3),
      hash: hex32(wasm.get_hash()), edges, reducedMotion,
      imports: importCount, exports: exportCount, wasmBytes,
      mcpCommands: Math.round(t[T.MCP_CMDS]), mcpCode: Math.round(t[T.MCP_CODE]),
      rf: readRf(), fec: readFec(), ble: readBle(), can: readCan(),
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

  function evalCrc(text) {
    if (!wasm) return null;
    const n = writeUtf8(OFF.CRC_BUF, text, 64);
    wasm.fec_eval(n);
    syncDom(); render();
    return readFec();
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

  function dispatch(action, payload) {
    if (!wasm) return null;
    const t = tel();
    if (action === "mode") wasm.set_mode(Number(payload) || 0);
    else if (action === "toggle_run") wasm.set_run(t[T.RUN] > 0.5 ? 0 : 1);
    else if (action === "run") wasm.set_run(payload ? 1 : 0);
    else if (action === "step") wasm.step_studio(Number(payload) || 0.02);
    else if (action === "reset") wasm.init_studio(5700);
    else if (action === "r_fir") wasm.set_param(3, t[T.RF_FIR_ON] > 0.5 ? 0 : 1);
    else if (action === "r_win") wasm.set_param(6, t[T.RF_WIN] > 0.5 ? 0 : 1);
    else if (action === "r_blk") wasm.set_param(0, 3);
    else if (action === "f_16") { wasm.set_param(11, 16); wasm.set_param(12, 1); }
    else if (action === "f_17") wasm.set_param(11, 17);
    else if (action === "f_ded") wasm.set_param(12, 2);
    else if (action === "b_ext") wasm.set_param(21, t[T.B_EXT] > 0.5 ? 0 : 1);
    else if (action === "b_ro") wasm.set_param(20, 2);
    else if (action === "b_bad") wasm.set_param(20, 3);
    else if (action === "c_fd") wasm.set_param(31, t[T.C_FD] > 0.5 ? 0 : 1);
    else if (action === "c_brs") wasm.set_param(32, t[T.C_BRS] > 0.5 ? 0 : 1);
    else if (action === "c_mf") wasm.set_param(30, 1);
    else if (action === "c_seq") wasm.set_param(30, 2);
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "rf_bus_studio", version: "1.0.0" }, capabilities: { tools: {} } };
    } else if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      result = { tools: TOOLS };
    } else if (method === "tools/call") {
      const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
      if (name === "get_state") { wasm.mcp_exec(6, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_mode") { const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase()); wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_param") { const pid = resolveParamId(a.id); const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value)); result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] }; }
      else if (name === "eval_rf") { wasm.mcp_exec(8, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readRf()) }] }; }
      else if (name === "eval_fec") { if (typeof a.crc_input === "string") evalCrc(a.crc_input); else wasm.mcp_exec(9, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readFec()) }] }; }
      else if (name === "eval_ble") { wasm.mcp_exec(10, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readBle()) }] }; }
      else if (name === "eval_can") { wasm.mcp_exec(11, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readCan()) }] }; }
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
    const t = tel();
    const mode = wasm.get_mode();
    setText("b-hash", hex32(wasm.get_hash()));
    setText("btn-run", t[T.RUN] > 0.5 ? "Pause" : "Play");
    setText("ctl-sub", `mode=${MODES[mode]}`);
    const titleEl = $("ctl-title");
    if (titleEl && titleEl.firstChild) titleEl.firstChild.nodeValue = `${MODE_TITLES[mode]} `;
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      const tab = $(`mode-${i}`); if (tab) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
      toggleClass(`grp-${i}`, "hidden", i !== mode);
    }

    setText("k0-v", `SNR ${t[T.RF_SNR].toFixed(1)}dB · ACLR ${t[T.RF_ACLR].toFixed(1)}dB`);
    setText("k1-v", `${t[T.F_RS_OK] > 0.5 ? "RS OK" : "RS FAIL"} (${Math.round(t[T.F_RS_ERRS])}B) · ${hex16(Math.round(t[T.F_CRC_VAL]))}`);
    setText("k2-v", `framing_only · d=${t[T.B_DIST].toFixed(2)}m · MTU ${Math.round(t[T.B_MTU])}`);
    setText("k3-v", `${t[T.C_FD] > 0.5 ? "FD" : "CLS"} ${Math.round(t[T.C_DLEN])}B · ${t[T.C_LOAD].toFixed(1)}% · ${t[T.C_ITP_OK] > 0.5 ? "ITP OK" : "ITP ERR"}`);

    setVal("ctl-r-preset", String(Math.round(t[T.RF_PRESET])));
    setVal("ctl-r-demod", String(Math.round(t[T.RF_DEMOD])));
    setVal("ctl-r-nco", String(Math.round(t[T.RF_NCO]))); setText("v-r-nco", String(Math.round(t[T.RF_NCO])));
    setVal("ctl-r-cut", String(Math.round(t[T.RF_CUT]))); setText("v-r-cut", String(Math.round(t[T.RF_CUT])));
    setVal("ctl-r-taps", String(Math.round(t[T.RF_TAPS]))); setText("v-r-taps", String(Math.round(t[T.RF_TAPS])));
    setVal("ctl-r-noise", String(Math.round(t[T.RF_NOISE]))); setText("v-r-noise", String(Math.round(t[T.RF_NOISE])));
    const firOn = t[T.RF_FIR_ON] > 0.5;
    setText("btn-r-fir", `FIR Filter: ${firOn ? "ON" : "BYPASS"}`); toggleClass("btn-r-fir", "ok", firOn);
    setText("btn-r-win", `Window: ${t[T.RF_WIN] > 0.5 ? "Blackman" : "Hann"}`);

    setVal("ctl-f-preset", String(Math.round(t[T.F_PRESET])));
    setVal("ctl-f-rs", String(Math.round(t[T.F_RS_ERRS]))); setText("v-f-rs", String(Math.round(t[T.F_RS_ERRS])));
    setVal("ctl-f-sec", String(Math.round(t[T.F_SEC_FL]))); setText("v-f-sec", String(Math.round(t[T.F_SEC_FL])));
    setVal("ctl-f-vit", String(Math.round(t[T.F_VIT_FL]))); setText("v-f-vit", String(Math.round(t[T.F_VIT_FL])));
    setVal("ctl-f-seed", String(Math.round(t[T.F_SEED]))); setText("v-f-seed", String(Math.round(t[T.F_SEED])));
    setVal("ctl-f-stol", String(Math.round(t[T.F_STOL]))); setText("v-f-stol", String(Math.round(t[T.F_STOL])));

    setVal("ctl-b-preset", String(Math.round(t[T.B_PRESET])));
    setVal("ctl-b-op", String(Math.round(t[T.B_OP])));
    setVal("ctl-b-hdl", String(Math.round(t[T.B_HDL])));
    setVal("ctl-b-mtu", String(Math.round(t[T.B_CMTU]))); setText("v-b-mtu", String(Math.round(t[T.B_CMTU])));
    setVal("ctl-b-rssi", String(Math.round(t[T.B_RSSI]))); setText("v-b-rssi", String(Math.round(t[T.B_RSSI])));
    setVal("ctl-b-tx1m", String(Math.round(t[T.B_TX1M]))); setText("v-b-tx1m", String(Math.round(t[T.B_TX1M])));
    setVal("ctl-b-pn", String(Math.round(t[T.B_PATHN]))); setText("v-b-pn", (t[T.B_PATHN] * 0.1).toFixed(1));
    setText("btn-b-ext", `PDU: ${t[T.B_EXT] > 0.5 ? "BLE 5.x EXT" : "Legacy ADV"}`); toggleClass("btn-b-ext", "ok", t[T.B_EXT] > 0.5);

    setVal("ctl-c-preset", String(Math.round(t[T.C_PRESET])));
    setVal("ctl-c-dlc", String(Math.round(t[T.C_DLC]))); setText("v-c-dlc", `${Math.round(t[T.C_DLC])} (${Math.round(t[T.C_DLEN])}B)`);
    setVal("ctl-c-itpl", String(Math.round(t[T.C_ITPL]))); setText("v-c-itpl", String(Math.round(t[T.C_ITPL])));
    setVal("ctl-c-rpm", String(Math.round(t[T.C_RPM]))); setText("v-c-rpm", String(Math.round(t[T.C_RPM])));
    setVal("ctl-c-trq", String(Math.round(t[T.C_TRQ]))); setText("v-c-trq", String(Math.round(t[T.C_TRQ])));
    setVal("ctl-c-dat", String(Math.round(t[T.C_DAT]))); setText("v-c-dat", String(Math.round(t[T.C_DAT])));
    setVal("ctl-c-rate", String(Math.round(t[T.C_RATE]))); setText("v-c-rate", String(Math.round(t[T.C_RATE])));
    const fdOn = t[T.C_FD] > 0.5; const brsOn = fdOn && t[T.C_BRS] > 0.5;
    setText("btn-c-fd", `CAN-FD: ${fdOn ? "ON" : "CLASSIC"}`); toggleClass("btn-c-fd", "ok", fdOn);
    setText("btn-c-brs", `BRS: ${brsOn ? "ON" : "OFF"}`); toggleClass("btn-c-brs", "ok", brsOn);
  }

  function attachWasm(bytes) {
    const mod = new WebAssembly.Module(bytes);
    const imports = WebAssembly.Module.imports(mod);
    const exportsList = WebAssembly.Module.exports(mod);
    importCount = imports.length; exportCount = exportsList.length;
    wasmBytes = bytes.byteLength || bytes.length || 0;
    const inst = new WebAssembly.Instance(mod, {});
    wasm = inst.exports; memory = wasm.memory;
    basePtr = wasm.get_base_ptr();
    wasm.init_studio(5700);
    return { importCount, exportCount, wasmBytes, exports: exportsList.map((e) => e.name) };
  }

  const api = {
    snapshot, setMode, step, dispatch, setParam, evalCrc,
    setEdges, setReducedMotion, listTools: () => TOOLS.slice(), callTool, callMcp, _attachWasm: attachWasm,
  };
  if (typeof globalThis !== "undefined") globalThis.__bloodmagic = api;
  if (typeof window !== "undefined") window.__bloodmagic = api;

  function resize() {
    if (!stage) return;
    const rect = stage.parentElement.getBoundingClientRect();
    W = Math.max(320, Math.floor(rect.width));
    H = Math.max(260, Math.floor(rect.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    stage.width = Math.floor(W * dpr);
    stage.height = Math.floor(H * dpr);
  }
  function boxPath(x, y, w, h, r) {
    ctx.beginPath();
    if (edges === "rounded" && ctx.roundRect) ctx.roundRect(x, y, w, h, Math.min(r || 6, w / 2, h / 2));
    else if (edges === "chamfered") {
      const c = Math.min(r || 6, w / 2, h / 2);
      ctx.moveTo(x, y); ctx.lineTo(x + w - c, y); ctx.lineTo(x + w, y + c);
      ctx.lineTo(x + w, y + h); ctx.lineTo(x + c, y + h); ctx.lineTo(x, y + h - c); ctx.closePath();
    } else ctx.rect(x, y, w, h);
  }
  function panel(x, y, w, h, fill, stroke) { boxPath(x, y, w, h, 6); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.stroke(); }
  function drawGridBg() {
    ctx.fillStyle = C.bed; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#121518"; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x < W; x += 32) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (let y = 0; y < H; y += 32) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.stroke();
  }

  function drawRf() {
    const r = readRf();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`RF IQ DSP  ·  ${r.presetName.toUpperCase()}  ·  DEMOD=${r.demodName.toUpperCase()}  ·  NCO=${r.ncoHz >= 0 ? "+" : ""}${r.ncoHz}Hz`, 16, 26);
    ctx.fillStyle = C.ok; ctx.font = MONO_SM;
    ctx.fillText(`peak=${r.peakFreqHz}Hz (${r.peakDb}dB)  floor=${r.noiseFloorDb}dB  SNR=${r.snrDb}dB  EVM=${(r.evmRms * 100).toFixed(2)}%  ACLR=${r.aclrDb}dB  FIR_atten=${r.firAttenDb}dB`, 16, 44);

    // Top: Welch PSD Spectrum (-24kHz..+24kHz, raw ghost + FIR filtered)
    const sx = 16, sy = 56, sw = W - 32, sh = Math.floor((H - 130) * 0.54);
    panel(sx, sy, sw, sh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`WELCH 64-PT PSD (-24kHz .. +24kHz) · FIR ${r.firOn ? r.window + " " + r.firTaps + "-tap @" + r.firCutHz + "Hz" : "BYPASS"}`, sx + 12, sy + 18);
    const gx = sx + 44, gy = sy + 28, gw = sw - 60, gh = sh - 46;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    const mapY = (db) => gy + gh - Math.max(0, Math.min(1, (db + 110) / 115)) * gh;
    // Raw PSD overlay
    ctx.strokeStyle = "#566066"; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 0; i < 64; i++) {
      const bin = (i + 32) % 64;
      const x = gx + (i / 63) * gw, y = mapY(r.psdRawDb[bin]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // Filtered PSD
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 64; i++) {
      const bin = (i + 32) % 64;
      const x = gx + (i / 63) * gw, y = mapY(r.psdDb[bin]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.lineWidth = 1;
    // Cutoff markers
    const cOff = (r.firCutHz / 24000) * (gw * 0.5);
    ctx.strokeStyle = C.info; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(gx + gw * 0.5 - cOff, gy); ctx.lineTo(gx + gw * 0.5 - cOff, gy + gh);
    ctx.moveTo(gx + gw * 0.5 + cOff, gy); ctx.lineTo(gx + gw * 0.5 + cOff, gy + gh); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = C.muted;
    ctx.fillText("-24k", gx, gy + gh + 12); ctx.fillText("0Hz", gx + gw * 0.5 - 10, gy + gh + 12); ctx.fillText("+24k", gx + gw - 26, gy + gh + 12);

    // Bottom: Demodulator waveform + Link Quality metrics
    const by = sy + sh + 8, bh = H - by - 26, lw = Math.floor((W - 40) * 0.64);
    panel(16, by, lw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(r.demod === 2 ? `2-FSK DEMOD BITS: ${r.fskBits.join("")} (ref 10100101, errs=${r.fskErrors})` : `${r.demodName.toUpperCase()} OUTPUT WAVEFORM (128 samples)`, 28, by + 18);
    const wx = 28, wy = by + 28, ww = lw - 24, wh = bh - 40;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(wx, wy, ww, wh);
    let maxA = 1e-4;
    for (let i = 0; i < r.demodWave.length; i++) maxA = Math.max(maxA, Math.abs(r.demodWave[i]));
    ctx.strokeStyle = C.ok; ctx.lineWidth = 1.8; ctx.beginPath();
    for (let i = 0; i < r.demodWave.length; i++) {
      const x = wx + (i / 127) * ww, y = wy + wh * 0.5 - (r.demodWave[i] / maxA) * (wh * 0.44);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.lineWidth = 1;

    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("RF LINK METRICS (bm_rf_dsp)", rx + 12, by + 18);
    const rows = [
      ["Power", `${r.powerDbfs} dBFS`, C.ink],
      ["PAPR", `${r.paprDb} dB`, C.info],
      ["Welch SNR", `${r.snrDb} dB`, r.snrDb > 12 ? C.ok : C.warn],
      ["EVM RMS", `${(r.evmRms * 100).toFixed(2)} %`, r.evmRms < 0.12 ? C.ok : C.fault],
      ["ACLR", `${r.aclrDb} dB`, r.aclrDb > 18 ? C.ok : C.warn],
      ["FIR Atten", `${r.firAttenDb} dB`, r.firAttenDb > 8 ? C.ok : C.sec],
    ];
    rows.forEach(([k, v, col], i) => {
      const y = by + 38 + i * Math.min(26, (bh - 42) / 6);
      ctx.fillStyle = C.muted; ctx.fillText(k, rx + 12, y);
      ctx.fillStyle = col; ctx.fillText(v, rx + rw - 104, y);
    });
  }

  function drawFec() {
    const f = readFec();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`FEC CODEC  ·  RS(255,223) ${f.rsOk ? "RECOVERED" : "TOO MANY ERRORS"}  ·  CRC16=${f.crc16Hex}${f.crcIs29B1 ? " (0x29B1 OK)" : ""}`, 16, 26);
    ctx.fillStyle = f.rsOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`RS_errs=${f.rsInjected}/16 (cor=${f.rsCorrected})  SECDED=${f.secdedDoubleErr ? "DOUBLE_BIT_ERR" : f.secdedCorrected ? "1-BIT_FIXED" : "CLEAN"}  Viterbi=${f.viterbiOk ? "OK" : "ERR"}(pm=${f.viterbiMetric})  Sync@${f.syncBestOffset}b(d=${f.syncBestDist})`, 16, 44);

    // Top: RS(255,223) Codeword Byte Grid (255 bytes: 223 data + 32 parity)
    panel(16, 56, W - 32, 168, C.face, f.rsOk ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`RS(255,223) GF(2^8) 0x11D CODEWORD MAP  (bytes 0..222 data, 223..254 parity | green=corrected, red=uncorrectable >16)`, 28, 74);
    const cols = 32, cw = (W - 60) / cols, ch = 15;
    for (let i = 0; i < 255; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      const x = 28 + c * cw, y = 84 + r * (ch + 2);
      const st = f.rsMap[i];
      ctx.fillStyle = st === 2 ? C.ok : st === 3 ? C.fault : st === 1 ? C.warn : i >= 223 ? "#23303a" : "#181d21";
      ctx.fillRect(x, y, cw - 2, ch);
    }

    // Bottom Left: SECDED + Viterbi + CRC + LFSR cards
    const by = 234, bh = H - by - 26, lw = Math.floor((W - 40) * 0.54);
    panel(16, by, lw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("BLOCK / CONVOLUTIONAL / FRAMING CHECKS", 28, by + 20);
    const items = [
      ["RS(255,223) BM/Chien/Forney", f.rsOk ? `PASS (${f.rsCorrected} fixed, <=16)` : `FAIL TooManyErrors (${f.rsInjected}>16)`, f.rsOk ? C.ok : C.fault],
      ["SECDED(72,64) Ext-Hamming", f.secdedDoubleErr ? `DED REJECT (2b, synd=${f.secdedSynd})` : f.secdedCorrected ? `SEC FIXED (1b, synd=${f.secdedSynd})` : "CLEAN (0 errors)", f.secdedDoubleErr ? C.fault : C.ok],
      ["K=7 Viterbi (0o171/0o133)", `${f.viterbiOk ? "PASS" : "LOSS"} "${f.viterbiOut}" (${f.viterbiMatchBytes}/8B, pm=${f.viterbiMetric})`, f.viterbiOk ? C.ok : C.warn],
      ["CRC-16-CCITT (0x1021)", `"${f.crcInput.slice(0, 14)}" → ${f.crc16Hex}${f.crcIs29B1 ? " [CANONICAL]" : ""}`, f.crcIs29B1 ? C.ok : C.info],
      ["CCSDS LFSR Scrambler", `seed=0x${f.lfsrSeed.toString(16).toUpperCase().padStart(2, "0")} self-inverse=${f.lfsrRoundtripOk ? "VERIFIED" : "FAIL"}`, f.lfsrRoundtripOk ? C.ok : C.fault],
    ];
    const rh = Math.min(44, (bh - 34) / items.length);
    items.forEach(([k, v, col], i) => {
      const y = by + 30 + i * rh;
      panel(26, y, lw - 20, rh - 5, C.raised, col);
      ctx.fillStyle = C.sec; ctx.fillText(k, 34, y + 14);
      ctx.fillStyle = col; ctx.fillText(v, 34, y + 29);
    });

    // Bottom Right: CCSDS 32-bit Sync Word (0x1ACFFC1D) Correlation Profile
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, f.syncLocked ? C.ok : C.warn);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`SYNC CORRELATOR (0x1ACFFC1D) · best@${f.syncBestOffset}b d=${f.syncBestDist}`, rx + 12, by + 20);
    const gx = rx + 14, gy = by + 34, gw = rw - 28, gh = bh - 56;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    const bw = gw / 64;
    for (let i = 0; i < 64; i++) {
      const d = f.syncProfile[i];
      const inv = (32 - d) / 32;
      const barH = Math.max(2, inv * (gh - 4));
      ctx.fillStyle = i === f.syncBestOffset ? C.ok : d <= f.syncTol ? C.warn : "#354047";
      ctx.fillRect(gx + i * bw, gy + gh - barH, Math.max(2, bw - 1), barH);
    }
    ctx.fillStyle = C.muted;
    ctx.fillText("bit offset 0", gx, gy + gh + 13);
    ctx.fillText("offset 16 (ASM lock)", gx + gw * 0.25, gy + gh + 13);
    ctx.fillText("63", gx + gw - 14, gy + gh + 13);
  }

  function drawBle() {
    const b = readBle();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`BLE GATT CODEC  ·  ${b.pduType}  ·  ${b.opName}(${b.handleHex})  ·  d=${b.distanceM}m`, 16, 26);
    // Prominent FRAMING_ONLY disclaimer banner on canvas
    panel(16, 36, W - 32, 24, "#241d0f", C.warn);
    ctx.fillStyle = C.warn; ctx.font = MONO_SM;
    ctx.fillText(`"framing_only":true  —  ${BLE_DISCLAIMER}`, 24, 52);

    // Top Left: ADV / EXT TLV Wire Inspector
    const ty = 68, th = 196, lw = Math.floor((W - 40) * 0.54);
    panel(16, ty, lw, th, C.face, b.advErrCode === 0 ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`WIRE PDU (${b.wireLen}B, status=${b.advErr})`, 28, ty + 18);
    ctx.fillStyle = C.info;
    ctx.fillText(b.wireHex.slice(0, 56), 28, ty + 35);
    ctx.fillText(b.wireHex.slice(56, 112), 28, ty + 49);
    b.tlvs.forEach((tlv, i) => {
      const y = ty + 64 + i * 24;
      panel(26, y, lw - 20, 20, C.raised, C.rule);
      ctx.fillStyle = C.signal; ctx.fillText(`0x${tlv.type.toString(16).toUpperCase().padStart(2, "0")}`, 34, y + 14);
      ctx.fillStyle = C.ink; ctx.fillText(`${tlv.name} (${tlv.len}B @+${tlv.off})`, 78, y + 14);
      ctx.fillStyle = C.ok; ctx.fillText(`v0=0x${tlv.v0.toString(16).toUpperCase().padStart(2, "0")}`, lw - 80, y + 14);
    });
    if (b.advErrCode !== 0) {
      ctx.fillStyle = C.fault; ctx.fillText(`GUARD TRIGGERED: ${b.advErr} (strict TLV framing)`, 28, ty + th - 12);
    }

    // Top Right: RSSI Log-Distance Path-Loss Curve
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, ty, rw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`RSSI PATH-LOSS (RSSI=${b.rssiDbm}dBm, Tx@1m=${b.tx1mDbm}, n=${b.pathLossN})`, rx + 12, ty + 18);
    const gx = rx + 16, gy = ty + 30, gw = rw - 32, gh = th - 58;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    const maxD = Math.max(10, Math.min(80, b.distanceCurve[31] || 30));
    ctx.strokeStyle = C.info; ctx.lineWidth = 2; ctx.beginPath();
    b.distanceCurve.forEach((d, i) => {
      const x = gx + (i / 31) * gw, y = gy + gh - Math.min(1, d / maxD) * (gh - 6);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.lineWidth = 1;
    const mx = gx + Math.max(0, Math.min(1, (-30 - b.rssiDbm) / 62)) * gw;
    const my = gy + gh - Math.min(1, b.distanceM / maxD) * (gh - 6);
    ctx.fillStyle = C.signal; ctx.beginPath(); ctx.arc(mx, my, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.ok; ctx.fillText(`d = ${b.distanceM} m`, rx + 16, ty + th - 10);
    ctx.fillStyle = C.muted; ctx.fillText("-30dBm → -92dBm", rx + rw - 114, ty + th - 10);

    // Bottom: Bounded GATT Attribute Table & ATT Dispatch
    const by = ty + th + 10, bh = H - by - 26;
    panel(16, by, W - 32, bh, C.face, b.attErrCode === 0 ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`GATT TABLE (MTU=${b.mtu}B) · REQ=[${b.reqHex}] → RSP=[${b.rspHex}] (${b.attErr})`, 28, by + 18);
    const rowH = Math.min(27, (bh - 34) / 6);
    b.attrs.forEach((a, i) => {
      const y = by + 28 + i * rowH;
      const sel = a.handle === b.handle;
      panel(26, y, W - 52, rowH - 3, sel ? "#1c2620" : C.raised, sel ? C.ok : C.rule);
      ctx.fillStyle = C.info; ctx.fillText(a.handleHex, 36, y + (rowH - 3) * 0.68);
      ctx.fillStyle = C.ink; ctx.fillText(`UUID ${a.uuid16Hex}`, 110, y + (rowH - 3) * 0.68);
      const perm = `${a.r ? "R" : "-"}${a.w ? "W" : "-"}${a.n ? "N" : "-"}`;
      ctx.fillStyle = C.warn; ctx.fillText(`perm=${perm}`, 240, y + (rowH - 3) * 0.68);
      ctx.fillStyle = C.ok; ctx.fillText(`len=${a.len}B  val=${a.valHex}`, 360, y + (rowH - 3) * 0.68);
    });
  }

  function drawCan() {
    const c = readCan();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`CAN-FD / DBC  ·  ${c.fd ? "CAN-FD" : "CLASSIC"} DLC=${c.dlc} (${c.dataLen}B) ${c.brs ? "BRS" : ""}  ·  LOAD=${c.busLoadPct}% (classic ${c.classicLoadPct}%)`, 16, 26);
    ctx.fillStyle = c.isotpOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`ISO-TP ${c.isotpRxBytes}/${c.isotpLen}B (${c.isotpFrames.length} frames, ${c.isotpErr})  frame_bits=${c.frameBits}  nom=${c.nominalKbps}k  data=${c.dataKbps}k  rate=${c.rateHz}Hz`, 16, 44);

    // Top Left: DBC Intel & Motorola Unpacked Signals
    const ty = 56, th = 186, lw = Math.floor((W - 40) * 0.56);
    panel(16, ty, lw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`DBC SIGNAL PACK/UNPACK  ·  PAYLOAD=[${c.dataHex}]`, 28, ty + 18);
    c.signals.forEach((s, i) => {
      const y = ty + 30 + i * 36;
      panel(26, y, lw - 20, 31, C.raised, s.order.startsWith("Intel") ? C.info : C.signal);
      ctx.fillStyle = C.ink; ctx.fillText(`${s.name} [${s.order}]`, 34, y + 13);
      ctx.fillStyle = C.muted; ctx.fillText(`start=${s.start} len=${s.len}b raw=${s.raw}`, 34, y + 26);
      ctx.fillStyle = C.ok; ctx.font = DISPLAY; ctx.fillText(`${s.phys} ${s.unit}`, lw - 120, y + 21);
      ctx.font = MONO_SM;
    });

    // Top Right: Arbitration Priority & Bus Load Comparison
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, ty, rw, th, C.face, c.busLoadPct > 80 ? C.fault : C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("BUS LOAD (BRS vs CLASSIC) & ARBITRATION ORDER", rx + 12, ty + 18);
    // Load bars
    const drawBar = (y, lbl, pct, col) => {
      ctx.fillStyle = C.sec; ctx.fillText(`${lbl}: ${pct.toFixed(1)}%`, rx + 12, y);
      ctx.fillStyle = C.raised; ctx.fillRect(rx + 12, y + 5, rw - 24, 12);
      ctx.fillStyle = pct > 80 ? C.fault : col;
      ctx.fillRect(rx + 12, y + 5, Math.min(1, pct / 100) * (rw - 24), 12);
    };
    drawBar(ty + 36, c.brs ? "FD+BRS" : "ACTIVE", c.busLoadPct, C.ok);
    drawBar(ty + 66, "NO-BRS", c.classicLoadPct, C.warn);
    ctx.fillStyle = C.muted; ctx.fillText("ARBITRATION PRIORITY (LOWEST ID WINS):", rx + 12, ty + 104);
    c.arbOrder.forEach((a, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      ctx.fillStyle = i === 0 ? C.ok : C.sec;
      ctx.fillText(`#${i + 1} ${a.id} (${a.bits}b)`, rx + 12 + col * ((rw - 20) / 2), ty + 122 + row * 18);
    });

    // Bottom: ISO-TP Multi-Frame SF / FF / FC / CF Reassembly Timeline
    const by = ty + th + 10, bh = H - by - 26;
    panel(16, by, W - 32, bh, C.face, c.isotpOk ? C.ok : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`ISO-TP 15765-2 MULTI-FRAME REASSEMBLY (${c.isotpRxBytes}/${c.isotpLen}B · ${c.isotpErr})`, 28, by + 18);
    const nf = Math.max(1, c.isotpFrames.length);
    const cardW = Math.min(145, (W - 60 - (nf - 1) * 6) / nf);
    c.isotpFrames.forEach((fr, i) => {
      const x = 28 + i * (cardW + 6), y = by + 32, ch = bh - 50;
      const fcol = !fr.ok ? C.fault : fr.kind === "FC" ? C.warn : fr.kind === "FF" ? C.signal : fr.kind === "SF" ? C.ok : C.info;
      panel(x, y, cardW, ch, C.raised, fcol);
      ctx.fillStyle = fcol; ctx.font = DISPLAY; ctx.fillText(fr.kind, x + 10, y + 22);
      ctx.font = MONO_SM; ctx.fillStyle = C.ink;
      const detail = fr.kind === "FF" ? `total=${fr.meta}B` : fr.kind === "CF" ? `seq=${fr.meta}` : fr.kind === "FC" ? (fr.meta === 0 ? "CTS" : "OVFL") : "single";
      ctx.fillText(detail, x + 10, y + 42);
      ctx.fillStyle = C.sec; ctx.fillText(`data=${fr.bytes}B`, x + 10, y + 58);
      ctx.fillStyle = fr.ok ? C.ok : C.fault; ctx.fillText(fr.ok ? "ACCEPT" : "REJECT", x + 10, y + 76);
    });
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawRf();
    else if (mode === 1) drawFec();
    else if (mode === 2) drawBle();
    else drawCan();
    ctx.font = MONO_SM; ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   edges=${edges}   hash=${hex32(wasm.get_hash())}   imports=${importCount}`, 16, H - 10);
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

    bindSel("ctl-r-preset", "rf_preset"); bindSel("ctl-r-demod", "rf_demod");
    bind("ctl-r-nco", "rf_nco"); bind("ctl-r-cut", "rf_cut");
    bind("ctl-r-taps", "rf_taps"); bind("ctl-r-noise", "rf_noise");
    $("btn-r-fir").addEventListener("click", () => dispatch("r_fir"));
    $("btn-r-win").addEventListener("click", () => dispatch("r_win"));
    $("btn-r-blk").addEventListener("click", () => dispatch("r_blk"));

    bindSel("ctl-f-preset", "fec_preset");
    bind("ctl-f-rs", "fec_rs_errs"); bind("ctl-f-sec", "fec_sec_flips");
    bind("ctl-f-vit", "fec_vit_flips"); bind("ctl-f-seed", "fec_seed"); bind("ctl-f-stol", "fec_sync_tol");
    $("btn-f-crc").addEventListener("click", () => evalCrc($("ctl-f-crc").value));
    $("btn-f-16").addEventListener("click", () => dispatch("f_16"));
    $("btn-f-17").addEventListener("click", () => dispatch("f_17"));
    $("btn-f-ded").addEventListener("click", () => dispatch("f_ded"));

    bindSel("ctl-b-preset", "ble_preset"); bindSel("ctl-b-op", "ble_op"); bindSel("ctl-b-hdl", "ble_hdl");
    bind("ctl-b-mtu", "ble_cmtu"); bind("ctl-b-rssi", "ble_rssi");
    bind("ctl-b-tx1m", "ble_tx1m"); bind("ctl-b-pn", "ble_path_n");
    $("btn-b-ext").addEventListener("click", () => dispatch("b_ext"));
    $("btn-b-ro").addEventListener("click", () => dispatch("b_ro"));
    $("btn-b-bad").addEventListener("click", () => dispatch("b_bad"));

    bindSel("ctl-c-preset", "can_preset");
    bind("ctl-c-dlc", "can_dlc"); bind("ctl-c-itpl", "can_itp_len");
    bind("ctl-c-rpm", "can_rpm"); bind("ctl-c-trq", "can_trq");
    bind("ctl-c-dat", "can_dat"); bind("ctl-c-rate", "can_rate");
    $("btn-c-fd").addEventListener("click", () => dispatch("c_fd"));
    $("btn-c-brs").addEventListener("click", () => dispatch("c_brs"));
    $("btn-c-mf").addEventListener("click", () => dispatch("c_mf"));
    $("btn-c-seq").addEventListener("click", () => dispatch("c_seq"));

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
      if ((Math.round(tel()[T.FRAME]) % 8) === 0) syncDom();
    }
    requestAnimationFrame(frame);
  }

  async function boot() {
    resize();
    bindEvents();
    const qs = new URLSearchParams(window.location.search);
    const qEdges = qs.get("edges"); if (qEdges) setEdges(qEdges);
    if (qs.get("reduced") === "1") setReducedMotion(true);
    try {
      const resp = await fetch("rf_bus_studio.wasm");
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
      if (out) out.textContent = JSON.stringify({ ready: true, protocolVersion: "2024-11-05", framing_only_ble: true, tools: TOOLS.map((x) => x.name) }, null, 2);
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) { el.style.display = "block"; el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`; }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
