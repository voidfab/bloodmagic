(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["modbus_wire", "nmea_gnss", "syslog_cef", "gcode_cnc"];
  const MODE_TITLES = ["Modbus RTU/TCP", "NMEA / UBX GNSS", "W3C Trace & CEF Redactor", "CNC G-Code Motion Planner"];
  const FC_NAMES = ["FC01 ReadCoils", "FC02 ReadDiscIn", "FC03 ReadHold", "FC04 ReadInReg", "FC05 WriteCoil", "FC06 WriteReg", "FC15 WriteCoils", "FC16 WriteRegs"];
  const EX_NAMES = ["None", "IllegalFunction (0x01)", "IllegalDataAddress (0x02)", "IllegalDataValue (0x03)", "ServerDeviceFailure (0x04)"];
  const TALKERS = ["GP", "GA", "GL", "GB"];
  const TALKER_COLORS = ["#9bd8b2", "#9ccbdb", "#f6cb73", "#ff713d"];
  const SPAN_NAMES = ["plc_gateway", "modbus_poll", "gnss_sync", "cef_ingest", "pii_redact", "siem_forward", "audit_commit"];

  const OFF = {
    M_COILS: 1024, M_DINPUTS: 1056, M_HREGS: 1088, M_HRO: 1152, M_IREGS: 1168,
    M_REQ: 1280, M_RESP: 1536, M_SNAP: 16384,
    N_SATS: 2048, N_NMEA: 17408, N_UBX: 17920, N_SNAP: 18432,
    S_SPANS: 3072, S_TP: 19456, S_CEF: 19584, S_LEEF: 20096, S_RAW: 20608, S_REDACT: 21120,
    C_SEGS: 4096, C_MOVES: 8192, C_GCODE: 21632, C_SNAP: 22144,
  };

  const G = {
    MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5, MCP_CMDS: 6, MCP_CODE: 7,
    M_PRESET: 16, M_TRANSPORT: 17, M_FC: 18, M_UNIT_ID: 19, M_ADDR: 20, M_QTY: 21, M_VAL: 22, M_TX_ID: 23,
    M_BAD_CRC: 24, M_REQ_LEN: 25, M_RESP_LEN: 26, M_REQ_CRC16: 27, M_CRC_CHECK: 28, M_STATUS: 29,
    M_EX_CODE: 30, M_REQ_TOT: 31, M_REQ_OK: 32, M_EX_TOT: 33, M_FRAME_ERR: 34, M_BANK_CRC32: 35,
    M_SNAP_LEN: 36, M_SNAP_HASH: 37, M_EVALS: 38,
    N_PRESET: 40, N_PROTO: 41, N_REDACT: 42, N_BAD_CS: 43, N_FIX_VALID: 44, N_FIX_MODE: 45,
    N_SAT_VIEW: 46, N_SAT_USED: 47, N_LAT_F: 48, N_LON_F: 49, N_ALT_F: 50, N_SPD_F: 51,
    N_HDG_F: 52, N_PDOP_F: 53, N_HDOP_F: 54, N_CS_CALC: 55, N_CS_WIRE: 56, N_CS_OK: 57,
    N_ERR_KIND: 58, N_NMEA_LEN: 59, N_UBX_LEN: 60, N_SNAP_LEN: 61, N_SNAP_HASH: 62, N_EVALS: 63,
    S_PRESET: 64, S_FMT: 65, S_POL_MASK: 66, S_CYCLE_INJ: 67, S_SPAN_CNT: 68, S_TRACE_US: 69,
    S_CP_US: 70, S_CP_LEN: 71, S_MAX_DEPTH: 72, S_TRACE_OK: 73, S_ERR_KIND: 74,
    S_HIT_BEARER: 75, S_HIT_KV: 76, S_HIT_EMAIL: 77, S_HIT_IPV4: 78, S_HIT_CARD: 79,
    S_HIT_TOT: 80, S_LEAKS: 81, S_RT_OK: 82, S_CEF_LEN: 83, S_LEEF_LEN: 84, S_RAW_LEN: 85, S_RED_LEN: 86, S_RED_HASH: 87,
    C_PRESET: 88, C_CHORD_TOL: 89, C_FEED: 90, C_ACCEL: 91, C_JDEV: 92, C_SEG_CNT: 93,
    C_ARC_CNT: 94, C_RAPID_CNT: 95, C_FEED_CNT: 96, C_CUT_MM: 97, C_RAPID_MM: 98, C_TIME_S: 99,
    C_PEAK_V: 100, C_LIMIT_OK: 101, C_ERR_KIND: 102, C_PROGRESS: 103, C_TOOL_X: 104, C_TOOL_Y: 105,
    C_TOOL_V: 106, C_MIN_X: 107, C_MAX_X: 108, C_MIN_Y: 109, C_MAX_Y: 110, C_FAULT_X: 111, C_FAULT_Y: 112,
    C_GCODE_LEN: 113, C_SNAP_LEN: 114, C_SNAP_HASH: 115, C_EVALS: 116,
  };

  const PARAM_IDS = {
    modbus_preset: 0, modbus_transport: 1, modbus_fc: 2, modbus_addr: 3, modbus_qty: 4, modbus_val: 5, modbus_bad_crc: 6,
    gnss_preset: 10, gnss_proto: 11, gnss_redact: 12, gnss_bad_cs: 13,
    syslog_preset: 20, syslog_fmt: 21, syslog_policy: 22, syslog_cycle: 23,
    cnc_preset: 30, cnc_chord_tol: 31, cnc_feed: 32, cnc_accel: 33, cnc_jdev: 34, cnc_progress: 35,
  };

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic Industrial Bus Studio snapshot across all 4 Wave CT libraries.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (modbus_wire|nmea_gnss|syslog_cef|gcode_cnc or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "modbus_action", description: "Run Modbus RTU/TCP action (1=exec, 2=toggle_rtu_tcp, 3=ro_write_fault, 4=toggle_bad_crc, 5=next_fc, 6=reset_bank).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "gnss_action", description: "Run GNSS action (1=toggle_nmea_ubx, 2=toggle_redact, 3=toggle_bad_cs, 4=load_preset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "syslog_action", description: "Run W3C Trace & CEF/LEEF action (1=toggle_cef_leef, 2=toggle_cycle, 3=toggle_policy_bit(arg=0..4), 4=all_clean, 5=load_preset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "cnc_action", description: "Run CNC G-Code action (1=step_toolhead, 2=soft_limit_fault, 3=arc_bulge_fault, 4=toggle_chord_tol, 5=load_preset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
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
  function f32(off, n) { return Array.from(new Float32Array(memory.buffer, basePtr + off, n)); }
  function u8(off, n) { return Array.from(new Uint8Array(memory.buffer, basePtr + off, n)); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function readModbus() {
    const g = gU32();
    const coilsRaw = u8(OFF.M_COILS, 32);
    const hregs = u32(OFF.M_HREGS, 16);
    const hro = u8(OFF.M_HRO, 16);
    const statusId = g[G.M_STATUS];
    const exCode = g[G.M_EX_CODE];
    return {
      preset: g[G.M_PRESET],
      transport: g[G.M_TRANSPORT] === 0 ? "RTU" : "TCP_MBAP",
      transportId: g[G.M_TRANSPORT],
      fcIndex: g[G.M_FC],
      fcLabel: FC_NAMES[g[G.M_FC]] || FC_NAMES[2],
      unitId: g[G.M_UNIT_ID],
      addr: g[G.M_ADDR],
      qty: g[G.M_QTY],
      val: g[G.M_VAL],
      txId: g[G.M_TX_ID],
      badCrcInjected: g[G.M_BAD_CRC] !== 0,
      reqBytes: g[G.M_REQ_LEN],
      respBytes: g[G.M_RESP_LEN],
      reqHex: hexSpaced(OFF.M_REQ, g[G.M_REQ_LEN]),
      respHex: hexSpaced(OFF.M_RESP, g[G.M_RESP_LEN]),
      reqCrc16: hex16(g[G.M_REQ_CRC16]),
      crc16CheckVector: hex16(g[G.M_CRC_CHECK]),
      crc16CheckOk: g[G.M_CRC_CHECK] === 0x4b37,
      statusId,
      status: statusId === 0 ? "OK" : statusId === 1 ? "ExceptionPDU" : "FrameErrorBadCrc",
      exceptionCode: exCode,
      exceptionLabel: EX_NAMES[exCode] || "None",
      requestsTotal: g[G.M_REQ_TOT],
      requestsSucceeded: g[G.M_REQ_OK],
      exceptionsTotal: g[G.M_EX_TOT],
      frameErrors: g[G.M_FRAME_ERR],
      bankCrc32: hex32(g[G.M_BANK_CRC32]),
      coils: coilsRaw.slice(0, 16).map((v, i) => ({ addr: i, on: v !== 0, ro: coilsRaw[16 + i] !== 0 })),
      holding: hregs.map((v, i) => ({ addr: i, value: v, ro: hro[i] !== 0 })),
      snapshotJson: utf8Slice(OFF.M_SNAP, g[G.M_SNAP_LEN]),
      evals: g[G.M_EVALS],
    };
  }

  function readGnss() {
    const g = gU32(); const f = gF32();
    const su = u32(OFF.N_SATS, 12 * 8);
    const sf = f32(OFF.N_SATS, 12 * 8);
    const satellites = [];
    for (let i = 0; i < 12; i++) {
      const k = i * 8;
      satellites.push({
        talker: TALKERS[su[k]] || "GP",
        talkerId: su[k],
        prn: su[k + 1],
        azimuthDeg: +sf[k + 2].toFixed(1),
        elevationDeg: +sf[k + 3].toFixed(1),
        snrDbHz: +sf[k + 4].toFixed(1),
        used: su[k + 5] !== 0,
        skyX: +sf[k + 6].toFixed(4),
        skyY: +sf[k + 7].toFixed(4),
      });
    }
    const protoId = g[G.N_PROTO];
    return {
      preset: g[G.N_PRESET],
      protocolId: protoId,
      protocol: protoId === 0 ? "NMEA-0183" : "UBX_NAV_PVT_92B",
      coordsRedacted: g[G.N_REDACT] !== 0,
      badChecksumInjected: g[G.N_BAD_CS] !== 0,
      fixValid: g[G.N_FIX_VALID] !== 0,
      fixMode: g[G.N_FIX_MODE],
      satellitesInView: g[G.N_SAT_VIEW],
      satellitesUsed: g[G.N_SAT_USED],
      latDeg: +f[G.N_LAT_F].toFixed(4),
      lonDeg: +f[G.N_LON_F].toFixed(4),
      altM: +f[G.N_ALT_F].toFixed(1),
      speedMs: +f[G.N_SPD_F].toFixed(1),
      headingDeg: +f[G.N_HDG_F].toFixed(1),
      pdop: +f[G.N_PDOP_F].toFixed(2),
      hdop: +f[G.N_HDOP_F].toFixed(2),
      checksumCalc: protoId === 0 ? "0x" + (g[G.N_CS_CALC] & 255).toString(16).toUpperCase().padStart(2, "0") : hex16(g[G.N_CS_CALC]),
      checksumWire: protoId === 0 ? "0x" + (g[G.N_CS_WIRE] & 255).toString(16).toUpperCase().padStart(2, "0") : hex16(g[G.N_CS_WIRE]),
      checksumOk: g[G.N_CS_OK] !== 0,
      errorKind: g[G.N_ERR_KIND] === 1 ? "NmeaChecksumMismatch" : g[G.N_ERR_KIND] === 2 ? "UbxFletcherMismatch" : "None",
      nmeaSentence: utf8Slice(OFF.N_NMEA, g[G.N_NMEA_LEN]),
      ubxBytes: g[G.N_UBX_LEN],
      ubxHeadHex: hexSpaced(OFF.N_UBX, 24),
      ubxTailHex: hexSpaced(OFF.N_UBX + 94, 6),
      snapshotJson: utf8Slice(OFF.N_SNAP, g[G.N_SNAP_LEN]),
      satellites,
      evals: g[G.N_EVALS],
    };
  }

  function readSyslog() {
    const g = gU32();
    const rawS = u32(OFF.S_SPANS, 7 * 8);
    const spans = [];
    for (let i = 0; i < 7; i++) {
      const k = i * 8;
      spans.push({
        index: i, name: SPAN_NAMES[i],
        spanId: "0000" + rawS[k].toString(16),
        parentIndex: rawS[k + 1] === 255 ? null : rawS[k + 1],
        startUs: rawS[k + 2], endUs: rawS[k + 3], durUs: rawS[k + 3] - rawS[k + 2],
        depth: rawS[k + 4], selfUs: rawS[k + 5],
        onCriticalPath: rawS[k + 6] !== 0, cyclicFault: rawS[k + 7] !== 0,
      });
    }
    const pol = g[G.S_POL_MASK];
    return {
      preset: g[G.S_PRESET],
      formatId: g[G.S_FMT],
      format: g[G.S_FMT] === 0 ? "CEF" : "LEEF_2.0",
      policyMask: pol,
      policy: {
        bearer: (pol & 1) !== 0, kv: (pol & 2) !== 0, email: (pol & 4) !== 0,
        ipv4: (pol & 8) !== 0, card: (pol & 16) !== 0,
      },
      cycleInjected: g[G.S_CYCLE_INJ] !== 0,
      traceOk: g[G.S_TRACE_OK] !== 0,
      errorKind: g[G.S_ERR_KIND] === 1 ? "CyclicSpanTree" : "None",
      spanCount: g[G.S_SPAN_CNT],
      traceUs: g[G.S_TRACE_US],
      criticalPathUs: g[G.S_CP_US],
      criticalPathLen: g[G.S_CP_LEN],
      maxDepth: g[G.S_MAX_DEPTH],
      traceparent: utf8Slice(OFF.S_TP, 55),
      cefWire: utf8Slice(OFF.S_CEF, g[G.S_CEF_LEN]),
      leefWire: utf8Slice(OFF.S_LEEF, g[G.S_LEEF_LEN]),
      roundTripOk: g[G.S_RT_OK] !== 0,
      rawLog: utf8Slice(OFF.S_RAW, g[G.S_RAW_LEN]),
      redactedLog: utf8Slice(OFF.S_REDACT, g[G.S_RED_LEN]),
      hits: {
        bearer: g[G.S_HIT_BEARER], kv: g[G.S_HIT_KV], email: g[G.S_HIT_EMAIL],
        ipv4: g[G.S_HIT_IPV4], card: g[G.S_HIT_CARD], total: g[G.S_HIT_TOT],
      },
      leaks: g[G.S_LEAKS],
      spans,
    };
  }

  function readCnc() {
    const g = gU32(); const f = gF32();
    const n = Math.min(96, g[G.C_SEG_CNT]);
    const su = u32(OFF.C_SEGS, n * 8);
    const sf = f32(OFF.C_SEGS, n * 8);
    const mf = f32(OFF.C_MOVES, n * 8);
    const segments = [];
    for (let i = 0; i < n; i++) {
      const k = i * 8;
      segments.push({
        kind: su[k], x0: sf[k + 1], y0: sf[k + 2], x1: sf[k + 3], y1: sf[k + 4],
        lengthMm: sf[k + 5], vNom: sf[k + 6], line: su[k + 7],
        vIn: mf[k], vPeak: mf[k + 1], vOut: mf[k + 2],
        tAccel: mf[k + 3], tCruise: mf[k + 4], tDecel: mf[k + 5], tStart: mf[k + 6], tDur: mf[k + 7],
      });
    }
    return {
      preset: g[G.C_PRESET],
      chordTolMm: +f[G.C_CHORD_TOL].toFixed(2),
      feedMmMin: Math.round(f[G.C_FEED]),
      accelMmS2: Math.round(f[G.C_ACCEL]),
      junctionDevMm: +f[G.C_JDEV].toFixed(2),
      segmentCount: n,
      arcSteps: g[G.C_ARC_CNT],
      rapidSegments: g[G.C_RAPID_CNT],
      feedSegments: g[G.C_FEED_CNT],
      cutMm: +f[G.C_CUT_MM].toFixed(1),
      rapidMm: +f[G.C_RAPID_MM].toFixed(1),
      estimatedTimeS: +f[G.C_TIME_S].toFixed(2),
      peakVelocityMmS: +f[G.C_PEAK_V].toFixed(1),
      softLimitOk: g[G.C_LIMIT_OK] !== 0,
      errorKind: g[G.C_ERR_KIND] === 1 ? "SoftLimitExceeded" : g[G.C_ERR_KIND] === 2 ? "ArcBulgeExceeded" : "None",
      progress: +f[G.C_PROGRESS].toFixed(3),
      toolX: +f[G.C_TOOL_X].toFixed(1),
      toolY: +f[G.C_TOOL_Y].toFixed(1),
      toolV: +f[G.C_TOOL_V].toFixed(1),
      bounds: { minX: +f[G.C_MIN_X].toFixed(1), maxX: +f[G.C_MAX_X].toFixed(1), minY: +f[G.C_MIN_Y].toFixed(1), maxY: +f[G.C_MAX_Y].toFixed(1) },
      faultPoint: { x: +f[G.C_FAULT_X].toFixed(1), y: +f[G.C_FAULT_Y].toFixed(1) },
      gcode: utf8Slice(OFF.C_GCODE, g[G.C_GCODE_LEN]),
      snapshotJson: utf8Slice(OFF.C_SNAP, g[G.C_SNAP_LEN]),
      segments,
      evals: g[G.C_EVALS],
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const g = gU32(); const f = gF32();
    const mode = wasm.get_mode();
    return {
      ready: true, studio: "industrial_bus_studio", milestone: 66,
      framingOnly: true,
      mode, modeName: MODES[mode] || "modbus_wire",
      frame: g[G.FRAME], running: g[G.RUN] !== 0, time: +f[G.TIME].toFixed(3),
      hash: hex32(wasm.get_hash()), edges, reducedMotion,
      imports: importCount, exports: exportCount, wasmBytes,
      mcpCommands: g[G.MCP_CMDS], mcpCode: g[G.MCP_CODE],
      modbus_wire: readModbus(), nmea_gnss: readGnss(),
      syslog_cef: readSyslog(), gcode_cnc: readCnc(),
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
    if (domain === "modbus_wire") wasm.modbus_action(act, arg || 0);
    else if (domain === "nmea_gnss") wasm.gnss_action(act, arg || 0);
    else if (domain === "syslog_cef") wasm.syslog_action(act, arg || 0);
    else if (domain === "gcode_cnc") wasm.cnc_action(act, arg || 0);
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
    else if (action === "reset") wasm.init_studio(6600);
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "industrial_bus_studio", version: "1.0.0" }, capabilities: { tools: {} } };
    } else if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      result = { tools: TOOLS };
    } else if (method === "tools/call") {
      const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
      if (name === "get_state") { wasm.mcp_exec(6, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_mode") { const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase()); wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_param") { const pid = resolveParamId(a.id); const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value)); result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] }; }
      else if (name === "modbus_action") { wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readModbus()) }] }; }
      else if (name === "gnss_action") { wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readGnss()) }] }; }
      else if (name === "syslog_action") { wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readSyslog()) }] }; }
      else if (name === "cnc_action") { wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readCnc()) }] }; }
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

    const m = readModbus();
    const n = readGnss();
    const s = readSyslog();
    const c = readCnc();

    // KPIs
    setText("k0-v", `${m.transport} · ${m.fcLabel.split(" ")[0]} · ${m.status === "OK" ? `CRC ${m.crc16CheckVector}` : m.status}`);
    setText("k1-v", `${n.protocol === "NMEA-0183" ? "NMEA" : "UBX92B"} · ${n.fixValid ? `${n.satellitesUsed}/12 SV` : "CS FAULT"} · ${n.coordsRedacted ? "REDACTED" : "PLAIN"}`);
    setText("k2-v", `${s.traceOk ? `CP ${s.criticalPathUs}us` : "CYCLE GUARD"} · ${s.format} · ${s.leaks} leaks`);
    setText("k3-v", `${c.softLimitOk ? `${c.estimatedTimeS}s · ${c.segmentCount} segs` : c.errorKind}`);

    // Mode 0 controls
    setVal("ctl-m-preset", m.preset); setVal("ctl-m-trans", m.transportId); setVal("ctl-m-fc", m.fcIndex);
    setVal("ctl-m-addr", m.addr); setText("v-m-addr", String(m.addr));
    setVal("ctl-m-qty", m.qty); setText("v-m-qty", String(m.qty));
    setVal("ctl-m-val", m.val); setText("v-m-val", String(m.val));
    setText("btn-m-crc", `Bad CRC-16: ${m.badCrcInjected ? "ON" : "OFF"}`);
    toggleClass("btn-m-crc", "active", m.badCrcInjected);

    // Mode 1 controls
    setVal("ctl-n-preset", n.preset); setVal("ctl-n-proto", n.protocolId);
    setText("btn-n-redact", `Coords: ${n.coordsRedacted ? "[REDACTED]" : "PLAINTEXT"}`);
    toggleClass("btn-n-redact", "ok", n.coordsRedacted);
    toggleClass("btn-n-redact", "warn", !n.coordsRedacted);
    setText("btn-n-badcs", `Bad Checksum: ${n.badChecksumInjected ? "ON" : "OFF"}`);
    toggleClass("btn-n-badcs", "active", n.badChecksumInjected);

    // Mode 2 controls
    setVal("ctl-s-preset", s.preset); setVal("ctl-s-fmt", s.formatId);
    setText("btn-s-cycle", `Cycle Guard: ${s.cycleInjected ? "CYCLIC" : "CLEAN"}`);
    toggleClass("btn-s-cycle", "active", s.cycleInjected);
    const pNames = ["Bearer", "KV", "Email", "IPv4", "Luhn"];
    const pVals = [s.policy.bearer, s.policy.kv, s.policy.email, s.policy.ipv4, s.policy.card];
    for (let i = 0; i < 5; i++) {
      setText(`btn-s-p${i}`, `${pNames[i]}: ${pVals[i] ? "ON" : "OFF"}`);
      toggleClass(`btn-s-p${i}`, "ok", pVals[i]);
      toggleClass(`btn-s-p${i}`, "warn", !pVals[i]);
    }

    // Mode 3 controls
    setVal("ctl-c-preset", c.preset);
    setVal("ctl-c-tol", c.chordTolMm); setText("v-c-tol", c.chordTolMm.toFixed(2));
    setVal("ctl-c-feed", c.feedMmMin); setText("v-c-feed", String(c.feedMmMin));
    setVal("ctl-c-acc", c.accelMmS2); setText("v-c-acc", String(c.accelMmS2));
    setVal("ctl-c-jdev", c.junctionDevMm); setText("v-c-jdev", c.junctionDevMm.toFixed(2));
    setVal("ctl-c-prog", c.progress); setText("v-c-prog", `${Math.round(c.progress * 100)}%`);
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
      const r = 6;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fill(); ctx.stroke();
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

  // ---- MODE 0: MODBUS RTU / TCP ----
  function drawModbus() {
    const m = readModbus();
    ctx.font = DISPLAY; ctx.fillStyle = C.ink;
    ctx.fillText("01 MODBUS RTU / TCP WIRE FRAMING & REGISTER BANK (bm_modbus_wire)", 16, 24);
    ctx.font = MONO_SM;
    ctx.fillStyle = m.crc16CheckOk ? C.ok : C.fault;
    ctx.fillText(`CRC-16/MODBUS("123456789")=${m.crc16CheckVector} ${m.crc16CheckOk ? "PASS" : "FAIL"}  ·  FRAMING-ONLY`, W - 365, 24);

    // Top row: Request & Response Wire Frames
    const topY = 36, topH = 126, halfW = Math.floor((W - 40) / 2);
    panel(16, topY, halfW, topH, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`REQUEST WIRE (${m.transport} · ${m.reqBytes}B · ${m.fcLabel})`, 26, topY + 18);
    ctx.fillStyle = C.info; ctx.fillText(m.reqHex.slice(0, 62), 26, topY + 42);
    if (m.reqHex.length > 62) ctx.fillText(m.reqHex.slice(62, 124), 26, topY + 58);
    ctx.fillStyle = C.sec;
    if (m.transportId === 0) {
      ctx.fillText(`RTU Frame : unit=${m.unitId} | pdu=${m.reqBytes - 3}B | CRC-16=${m.reqCrc16} ${m.badCrcInjected ? "(CORRUPTED!)" : "(VALID)"}`, 26, topY + 86);
    } else {
      ctx.fillText(`MBAP 7B   : tx=${m.txId} | proto=0x0000 | len=${m.reqBytes - 6} | unit=${m.unitId}`, 26, topY + 86);
    }
    ctx.fillStyle = C.muted;
    ctx.fillText(`Target    : addr=${m.addr} qty=${m.qty} write_val=${m.val} (0x${m.val.toString(16).toUpperCase().padStart(4, "0")})`, 26, topY + 108);

    const rx = 24 + halfW, rw = W - rx - 16;
    const respBorder = m.statusId === 0 ? C.ok : C.fault;
    panel(rx, topY, rw, topH, C.face, respBorder);
    ctx.fillStyle = m.statusId === 0 ? C.ok : C.fault;
    ctx.fillText(`RESPONSE WIRE (${m.status} · ${m.respBytes}B)`, rx + 10, topY + 18);
    if (m.statusId === 2) {
      ctx.fillStyle = C.fault;
      ctx.fillText("FAIL-CLOSED: RTU CRC-16 mismatch rejected before bank dispatch!", rx + 10, topY + 48);
      ctx.fillStyle = C.muted;
      ctx.fillText("0 response bytes emitted · frame_errors counter incremented.", rx + 10, topY + 70);
    } else {
      ctx.fillStyle = m.statusId === 1 ? C.fault : C.ok;
      ctx.fillText(m.respHex.slice(0, 62), rx + 10, topY + 42);
      if (m.respHex.length > 62) ctx.fillText(m.respHex.slice(62, 124), rx + 10, topY + 58);
      ctx.fillStyle = m.statusId === 1 ? C.warn : C.sec;
      ctx.fillText(m.statusId === 1 ? `Exception PDU: 0x80|FC -> ${m.exceptionLabel}` : `Bank Dispatch: OK · combined_crc32=${m.bankCrc32}`, rx + 10, topY + 86);
    }
    ctx.fillStyle = C.muted;
    ctx.fillText(`Counters  : req=${m.requestsTotal} ok=${m.requestsSucceeded} exc=${m.exceptionsTotal} frame_err=${m.frameErrors}`, rx + 10, topY + 108);

    // Middle: Coils (16 LEDs) + Holding Registers (16 cells)
    const midY = topY + topH + 10, midH = 228;
    panel(16, midY, W - 32, midH, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("COIL BANK (0..15 · 0..3 RO INTERLOCK)", 26, midY + 18);
    const cellW = Math.floor((W - 60) / 16);
    for (let i = 0; i < 16; i++) {
      const co = m.coils[i];
      const cx = 26 + i * cellW, cy = midY + 26;
      const inRange = (m.fcIndex === 0 || m.fcIndex === 4 || m.fcIndex === 6) && i >= m.addr && i < m.addr + (m.fcIndex === 4 ? 1 : m.qty);
      ctx.fillStyle = co.on ? "#173021" : C.bed;
      ctx.strokeStyle = inRange ? C.signal : co.ro ? C.warn : C.rule;
      ctx.fillRect(cx, cy, cellW - 4, 34);
      ctx.strokeRect(cx + 0.5, cy + 0.5, cellW - 5, 33);
      ctx.fillStyle = co.on ? C.ok : C.muted;
      ctx.fillText(`C${i}`, cx + 4, cy + 13);
      ctx.fillStyle = co.ro ? C.warn : C.sec;
      ctx.fillText(co.ro ? "RO" : co.on ? "1" : "0", cx + 4, cy + 27);
    }

    ctx.fillStyle = C.muted; ctx.fillText("HOLDING REGISTERS (0..15 · 0..3 RO CALIBRATION · HIGHLIGHTED = ACTIVE SLICE)", 26, midY + 82);
    const rCols = 8, rW = Math.floor((W - 60) / rCols), rH = 58;
    for (let i = 0; i < 16; i++) {
      const hr = m.holding[i];
      const col = i % rCols, row = Math.floor(i / rCols);
      const cx = 26 + col * rW, cy = midY + 92 + row * (rH + 8);
      const inRange = (m.fcIndex === 2 || m.fcIndex === 5 || m.fcIndex === 7) && i >= m.addr && i < m.addr + (m.fcIndex === 5 ? 1 : m.qty);
      ctx.fillStyle = inRange ? "#241610" : C.bed;
      ctx.strokeStyle = inRange ? (m.statusId === 1 ? C.fault : C.signal) : hr.ro ? C.warn : C.rule;
      ctx.fillRect(cx, cy, rW - 6, rH);
      ctx.strokeRect(cx + 0.5, cy + 0.5, rW - 7, rH - 1);
      ctx.fillStyle = hr.ro ? C.warn : C.muted;
      ctx.fillText(`HR[${i}]${hr.ro ? " RO" : ""}`, cx + 6, cy + 16);
      ctx.fillStyle = C.ink;
      ctx.fillText(String(hr.value), cx + 6, cy + 34);
      ctx.fillStyle = C.info;
      ctx.fillText(`0x${hr.value.toString(16).toUpperCase().padStart(4, "0")}`, cx + 6, cy + 49);
    }

    // Bottom: Redacted Canonical JSON Snapshot
    const botY = midY + midH + 10, botH = H - botY - 26;
    panel(16, botY, W - 32, botH, C.face, C.rule);
    ctx.fillStyle = C.ok;
    ctx.fillText('REDACTED CANONICAL SNAPSHOT (WASM OFF_M_SNAP · "framing_only":true · "values_redacted":true)', 26, botY + 18);
    ctx.fillStyle = C.sec;
    const j = m.snapshotJson;
    const chunk = Math.max(70, Math.floor((W - 64) / 6.3));
    for (let k = 0; k < 5 && k * chunk < j.length; k++) {
      ctx.fillText(j.slice(k * chunk, (k + 1) * chunk), 26, botY + 38 + k * 16);
    }
  }

  // ---- MODE 1: NMEA-0183 & UBX GNSS ----
  function drawGnss() {
    const n = readGnss();
    ctx.font = DISPLAY; ctx.fillStyle = C.ink;
    ctx.fillText("02 NMEA-0183 & UBX 92B NAV-PVT GNSS TELEMETRY (bm_nmea_gnss)", 16, 24);
    ctx.font = MONO_SM;
    ctx.fillStyle = n.checksumOk ? C.ok : C.fault;
    ctx.fillText(`${n.protocol}  ·  CS=${n.checksumWire} (${n.checksumOk ? "PASS" : n.errorKind})  ·  FRAMING-ONLY`, W - 405, 24);

    // Left: Polar Satellite Sky-Plot
    const skyX = 16, skyY = 36, skyW = Math.floor(W * 0.44), skyH = H - 62;
    panel(skyX, skyY, skyW, skyH, C.face, n.checksumOk ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText("LIVE SATELLITE SKY-PLOT (AZIMUTH / ELEVATION / SNR)", skyX + 10, skyY + 18);

    const cx = skyX + skyW / 2, cy = skyY + skyH / 2 + 6;
    const R = Math.min(skyW, skyH - 48) * 0.42;
    [1.0, 0.667, 0.333].forEach((f, idx) => {
      ctx.strokeStyle = idx === 0 ? C.edge : C.rule;
      ctx.beginPath(); ctx.arc(cx, cy, R * f, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = C.muted;
      ctx.fillText(`${idx * 30}°`, cx + 4, cy - R * f + 11);
    });
    ctx.strokeStyle = C.rule;
    ctx.beginPath(); ctx.moveTo(cx - R - 8, cy); ctx.lineTo(cx + R + 8, cy); ctx.moveTo(cx, cy - R - 8); ctx.lineTo(cx, cy + R + 8); ctx.stroke();
    ctx.fillStyle = C.signal; ctx.fillText("N", cx - 3, cy - R - 12);
    ctx.fillStyle = C.muted; ctx.fillText("S", cx - 3, cy + R + 18); ctx.fillText("E", cx + R + 12, cy + 4); ctx.fillText("W", cx - R - 20, cy + 4);

    n.satellites.forEach((s) => {
      const px = cx + s.skyX * R, py = cy + s.skyY * R;
      const col = TALKER_COLORS[s.talkerId] || C.ok;
      if (s.used) {
        ctx.strokeStyle = C.ok; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.ink;
      ctx.fillText(`${s.talker}${s.prn}`, px + 8, py - 4);
      ctx.fillStyle = C.muted;
      ctx.fillText(`${Math.round(s.snrDbHz)}dB`, px + 8, py + 7);
    });
    ctx.fillStyle = C.muted;
    ctx.fillText("Legend: GP(green) GA(cyan) GL(amber) GB(signal) · Ring = Used in 3D Fix", skyX + 10, skyY + skyH - 10);

    // Right Top: SNR Bar Chart + Fix Status
    const rx = skyX + skyW + 10, rw = W - rx - 16, rtH = 210;
    panel(rx, skyY, rw, rtH, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`SATELLITE SNR (dB-Hz) · USED ${n.satellitesUsed}/${n.satellitesInView} · PDOP ${n.pdop} · HDOP ${n.hdop}`, rx + 10, skyY + 18);
    const barW = Math.floor((rw - 36) / 12);
    const baseB = skyY + rtH - 36;
    n.satellites.forEach((s, i) => {
      const bh = Math.round((s.snrDbHz / 55) * 120);
      const bx = rx + 18 + i * barW;
      ctx.fillStyle = s.used ? (TALKER_COLORS[s.talkerId] || C.ok) : C.rule;
      ctx.fillRect(bx, baseB - bh, barW - 6, bh);
      ctx.fillStyle = C.muted;
      ctx.fillText(String(s.prn), bx + 2, baseB + 12);
      ctx.fillStyle = C.ink;
      ctx.fillText(String(Math.round(s.snrDbHz)), bx + 1, baseB - bh - 4);
    });
    ctx.fillStyle = n.fixValid ? C.ok : C.fault;
    ctx.fillText(`Fix: ${n.fixValid ? "3D LOCK" : "REJECTED"}  ·  Speed: ${n.speedMs} m/s  ·  Heading: ${n.headingDeg}°  ·  Lat/Lon: ${n.coordsRedacted ? "[REDACTED]" : `${n.latDeg}, ${n.lonDeg}`}`, rx + 10, skyY + rtH - 8);

    // Right Mid: Active Wire Frame (NMEA XOR vs UBX 92B Fletcher-8)
    const rmY = skyY + rtH + 10, rmH = 132;
    panel(rx, rmY, rw, rmH, C.face, n.checksumOk ? C.info : C.fault);
    if (n.protocolId === 0) {
      ctx.fillStyle = C.info; ctx.fillText(`NMEA-0183 WIRE SENTENCE (XOR calc=${n.checksumCalc} wire=${n.checksumWire})`, rx + 10, rmY + 18);
      ctx.fillStyle = n.checksumOk ? C.ink : C.fault;
      ctx.fillText(n.nmeaSentence.slice(0, 72), rx + 10, rmY + 44);
      if (n.nmeaSentence.length > 72) ctx.fillText(n.nmeaSentence.slice(72), rx + 10, rmY + 62);
      ctx.fillStyle = C.muted;
      ctx.fillText("Framing check: '$' .. '*' XOR byte verified fail-closed in WASM.", rx + 10, rmY + 92);
    } else {
      ctx.fillStyle = C.info; ctx.fillText(`UBX-NAV-PVT BINARY FRAME (100B = 6B hdr + 92B payload + 2B Fletcher-8)`, rx + 10, rmY + 18);
      ctx.fillStyle = C.ink; ctx.fillText(`HDR+PAY: ${n.ubxHeadHex}`, rx + 10, rmY + 44);
      ctx.fillStyle = n.checksumOk ? C.ok : C.fault;
      ctx.fillText(`TAIL+CK: ${n.ubxTailHex}  (calc=${n.checksumCalc} wire=${n.checksumWire})`, rx + 10, rmY + 68);
      ctx.fillStyle = C.muted;
      ctx.fillText("Sync 0xB5 0x62 · Class 0x01 · ID 0x07 · Len 0x005C (92B) · Fletcher-8 CK_A/CK_B", rx + 10, rmY + 96);
    }

    // Right Bottom: Redacted JSON Snapshot
    const rbY = rmY + rmH + 10, rbH = H - rbY - 26;
    panel(rx, rbY, rw, rbH, C.face, n.coordsRedacted ? C.ok : C.warn);
    ctx.fillStyle = n.coordsRedacted ? C.ok : C.warn;
    ctx.fillText(`CANONICAL GNSS SNAPSHOT ("framing_only":true · coords_redacted=${n.coordsRedacted})`, rx + 10, rbY + 18);
    ctx.fillStyle = C.sec;
    const j = n.snapshotJson;
    const ch = Math.max(46, Math.floor((rw - 24) / 6.3));
    for (let k = 0; k < 6 && k * ch < j.length; k++) {
      ctx.fillText(j.slice(k * ch, (k + 1) * ch), rx + 10, rbY + 38 + k * 15);
    }
  }

  // ---- MODE 2: W3C TRACE & CEF/LEEF REDACTOR ----
  function drawSyslog() {
    const s = readSyslog();
    ctx.font = DISPLAY; ctx.fillStyle = C.ink;
    ctx.fillText("03 W3C TRACEPARENT WATERFALL, CEF<->LEEF & O(N) PII REDACTOR (bm_syslog_cef)", 16, 24);
    ctx.font = MONO_SM;
    ctx.fillStyle = s.leaks === 0 && s.traceOk ? C.ok : C.fault;
    ctx.fillText(`LEAKS=${s.leaks} · HITS=${s.hits.total}/5 · ${s.traceOk ? `CP=${s.criticalPathUs}us` : "CyclicSpanTree"}`, W - 295, 24);

    // Top: W3C Traceparent + Span Waterfall
    const wfY = 36, wfH = 248;
    panel(16, wfY, W - 32, wfH, C.face, s.traceOk ? C.rule : C.fault);
    ctx.fillStyle = C.info;
    ctx.fillText(`W3C traceparent: ${s.traceparent}   (v00 · sampled=01 · depth=${s.maxDepth})`, 26, wfY + 18);

    if (!s.traceOk) {
      ctx.fillStyle = C.fault;
      ctx.fillText("FAIL-CLOSED GUARD: ObsErrorKind::CyclicSpanTree detected (plc_gateway -> audit_commit cycle)!", 26, wfY + 52);
      ctx.fillStyle = C.muted;
      ctx.fillText("Waterfall & critical-path computation aborted cleanly without infinite recursion.", 26, wfY + 74);
    }

    const barX = 185, barW = W - barX - 95;
    s.spans.forEach((sp, i) => {
      const y = wfY + (s.traceOk ? 36 : 92) + i * (s.traceOk ? 28 : 20);
      if (y + 18 > wfY + wfH) return;
      const indent = "  ".repeat(Math.min(3, sp.depth));
      ctx.fillStyle = sp.cyclicFault ? C.fault : sp.onCriticalPath ? C.signal : C.sec;
      ctx.fillText(`${indent}${sp.name}`, 26, y + 13);
      ctx.fillStyle = C.bed;
      ctx.fillRect(barX, y + 2, barW, 15);
      const sx = barX + (sp.startUs / 840) * barW;
      const sw = Math.max(6, (sp.durUs / 840) * barW);
      ctx.fillStyle = sp.cyclicFault ? C.fault : sp.onCriticalPath ? C.signal : C.info;
      ctx.fillRect(sx, y + 2, sw, 15);
      ctx.fillStyle = C.muted;
      ctx.fillText(`${sp.durUs}us`, barX + barW + 8, y + 13);
    });

    // Bottom Left: CEF <-> LEEF 2.0 Converter
    const by = wfY + wfH + 10, bh = H - by - 26;
    const lw = Math.floor((W - 40) * 0.48);
    panel(16, by, lw, bh, C.face, C.rule);
    ctx.fillStyle = C.signal;
    ctx.fillText(`SIEM WIRE CONVERSION (${s.format} · CEF<->LEEF RT=${s.roundTripOk ? "EXACT" : "ERR"})`, 26, by + 18);
    const wire = s.formatId === 0 ? s.cefWire : s.leefWire.replace(/\t/g, " \\t ");
    const alt = s.formatId === 0 ? s.leefWire.replace(/\t/g, " \\t ") : s.cefWire;
    const wrap = Math.max(44, Math.floor((lw - 24) / 6.3));
    ctx.fillStyle = C.ink;
    ctx.fillText(`ACTIVE (${s.format}):`, 26, by + 40);
    ctx.fillStyle = C.ok;
    for (let k = 0; k < 4 && k * wrap < wire.length; k++) ctx.fillText(wire.slice(k * wrap, (k + 1) * wrap), 26, by + 56 + k * 15);
    ctx.fillStyle = C.muted;
    ctx.fillText(`CONVERTED TWIN (${s.formatId === 0 ? "LEEF_2.0" : "CEF"}):`, 26, by + 128);
    ctx.fillStyle = C.info;
    for (let k = 0; k < 4 && k * wrap < alt.length; k++) ctx.fillText(alt.slice(k * wrap, (k + 1) * wrap), 26, by + 144 + k * 15);

    // Bottom Right: O(N) PII Redactor Audit
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, s.leaks === 0 ? C.ok : C.fault);
    ctx.fillStyle = s.leaks === 0 ? C.ok : C.fault;
    ctx.fillText(`O(N) PII REDACTOR AUDIT · LEAKS=${s.leaks} (${s.leaks === 0 ? "ZERO LEAKS VERIFIED" : "UNREDACTED SECRET!"})`, rx + 10, by + 18);
    ctx.fillStyle = C.sec;
    ctx.fillText(`Hits -> Bearer:${s.hits.bearer}  KV:${s.hits.kv}  Email:${s.hits.email}  IPv4:${s.hits.ipv4}  LuhnCard:${s.hits.card}  (Total ${s.hits.total})`, rx + 10, by + 38);
    const rwWrap = Math.max(44, Math.floor((rw - 24) / 6.3));
    ctx.fillStyle = C.muted; ctx.fillText("LIVE REDACTED UTF-8 OUTPUT (WASM OFF_S_REDACT):", rx + 10, by + 62);
    ctx.fillStyle = s.leaks === 0 ? C.ok : C.warn;
    for (let k = 0; k < 5 && k * rwWrap < s.redactedLog.length; k++) {
      ctx.fillText(s.redactedLog.slice(k * rwWrap, (k + 1) * rwWrap), rx + 10, by + 80 + k * 16);
    }
    ctx.fillStyle = C.muted;
    ctx.fillText("Zero-backtracking single-pass O(N) byte scanner · Luhn mod-10 card check", rx + 10, by + bh - 12);
  }

  // ---- MODE 3: CNC G-CODE MOTION PLANNER ----
  function drawCnc() {
    const c = readCnc();
    ctx.font = DISPLAY; ctx.fillStyle = C.ink;
    ctx.fillText("04 CNC G-CODE ARC DISCRETIZER & LOOKAHEAD VELOCITY PLANNER (bm_gcode_cnc)", 16, 24);
    ctx.font = MONO_SM;
    ctx.fillStyle = c.softLimitOk ? C.ok : C.fault;
    ctx.fillText(`${c.softLimitOk ? "ENVELOPE OK [-250..250]" : `GUARD: ${c.errorKind}`} · t=${c.estimatedTimeS}s · segs=${c.segmentCount}`, W - 385, 24);

    // Left: 2D XY Machine Envelope & Discretized Toolpath
    const mapX = 16, mapY = 36, mapW = Math.floor(W * 0.50), mapH = H - 62;
    panel(mapX, mapY, mapW, mapH, C.face, c.softLimitOk ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText("XY MACHINE ENVELOPE [-250..250mm] · G0(cyan) G1(ink) G2/G3(signal)", mapX + 10, mapY + 18);

    const cx = mapX + mapW / 2, cy = mapY + mapH / 2 + 8;
    const scale = Math.min(mapW - 60, mapH - 70) / 600;
    const toPx = (x, y) => [cx + x * scale, cy - y * scale];

    // Soft-limit box [-250, 250]
    const [bx0, by0] = toPx(-250, 250);
    const [bx1, by1] = toPx(250, -250);
    ctx.strokeStyle = c.softLimitOk ? C.edge : C.fault;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(bx0, by0, bx1 - bx0, by1 - by0);
    ctx.setLineDash([]);
    ctx.fillStyle = C.muted;
    ctx.fillText("-250,+250", bx0 + 4, by0 + 12);
    ctx.fillText("+250,-250", bx1 - 58, by1 - 4);

    // Axes
    ctx.strokeStyle = "#1f2428";
    ctx.beginPath(); ctx.moveTo(bx0, cy); ctx.lineTo(bx1, cy); ctx.moveTo(cx, by0); ctx.lineTo(cx, by1); ctx.stroke();

    // Draw segments
    c.segments.forEach((sg) => {
      const [x0, y0] = toPx(sg.x0, sg.y0);
      const [x1, y1] = toPx(sg.x1, sg.y1);
      ctx.beginPath();
      if (sg.kind === 0) { ctx.strokeStyle = C.info; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2; }
      else if (sg.kind === 1) { ctx.strokeStyle = C.ink; ctx.setLineDash([]); ctx.lineWidth = 2; }
      else { ctx.strokeStyle = C.signal; ctx.setLineDash([]); ctx.lineWidth = 2.2; }
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.setLineDash([]);
    });

    // Fault excursion marker if soft-limit or arc-bulge triggered
    if (!c.softLimitOk) {
      const [fx, fy] = toPx(c.faultPoint.x, c.faultPoint.y);
      ctx.strokeStyle = C.fault; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(fx, fy, 11, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = C.fault;
      ctx.fillText(`${c.errorKind} (${c.faultPoint.x}, ${c.faultPoint.y})`, fx - 95, fy - 15);
    } else {
      // Live toolhead reticle
      const [tx, ty] = toPx(c.toolX, c.toolY);
      ctx.strokeStyle = C.ok; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(tx, ty, 7, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = C.ok;
      ctx.fillText(`T(${c.toolX},${c.toolY}) ${c.toolV}mm/s`, tx + 10, ty - 6);
    }
    ctx.fillStyle = C.muted;
    ctx.fillText(`Bounds X:[${c.bounds.minX}, ${c.bounds.maxX}] Y:[${c.bounds.minY}, ${c.bounds.maxY}] · tol=${c.chordTolMm}mm`, mapX + 10, mapY + mapH - 10);

    // Right Top: Lookahead Trapezoidal Velocity Profile
    const rx = mapX + mapW + 10, rw = W - rx - 16, vpH = 225;
    panel(rx, mapY, rw, vpH, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`LOOKAHEAD TRAPEZOIDAL VELOCITY PROFILE (peak=${c.peakVelocityMmS} mm/s · t=${c.estimatedTimeS}s)`, rx + 10, mapY + 18);

    const gx = rx + 36, gy = mapY + 32, gw = rw - 50, gh = vpH - 64;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);

    const maxV = Math.max(45, c.peakVelocityMmS * 1.15);
    const maxT = Math.max(0.1, c.estimatedTimeS);
    if (c.segments.length > 0) {
      ctx.beginPath();
      ctx.strokeStyle = C.signal; ctx.lineWidth = 1.8;
      let started = false;
      c.segments.forEach((sg) => {
        const pts = [
          [sg.tStart, sg.vIn],
          [sg.tStart + sg.tAccel, sg.vPeak],
          [sg.tStart + sg.tAccel + sg.tCruise, sg.vPeak],
          [sg.tStart + sg.tDur, sg.vOut],
        ];
        pts.forEach(([tt, vv]) => {
          const px = gx + (tt / maxT) * gw;
          const py = gy + gh - (vv / maxV) * gh;
          if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
        });
      });
      ctx.stroke();

      // Playhead line
      const phX = gx + c.progress * gw;
      ctx.strokeStyle = C.ok; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(phX, gy); ctx.lineTo(phX, gy + gh); ctx.stroke();
    }
    ctx.fillStyle = C.muted;
    ctx.fillText(`${Math.round(maxV)}`, rx + 6, gy + 10);
    ctx.fillText("0", rx + 22, gy + gh);
    ctx.fillText(`0.0s`, gx, gy + gh + 14);
    ctx.fillText(`${c.estimatedTimeS}s`, gx + gw - 32, gy + gh + 14);

    // Right Bottom: G-Code Listing & Schedule JSON
    const rbY = mapY + vpH + 10, rbH = H - rbY - 26;
    panel(rx, rbY, rw, rbH, C.face, C.rule);
    ctx.fillStyle = C.info;
    ctx.fillText(`G-CODE PROGRAM & MOTION AUDIT (cut=${c.cutMm}mm · rapid=${c.rapidMm}mm · arcs=${c.arcSteps})`, rx + 10, rbY + 18);
    const lines = c.gcode.split("\n").filter(Boolean);
    lines.slice(0, 9).forEach((ln, idx) => {
      ctx.fillStyle = ln.includes("EXCEEDS") || ln.includes("BULGE") ? C.fault : C.sec;
      ctx.fillText(ln.slice(0, 56), rx + 10, rbY + 38 + idx * 15);
    });
    ctx.fillStyle = C.ok;
    ctx.fillText(c.snapshotJson.slice(0, 66), rx + 10, rbY + rbH - 28);
    ctx.fillText(c.snapshotJson.slice(66, 132), rx + 10, rbY + rbH - 12);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawModbus();
    else if (mode === 1) drawGnss();
    else if (mode === 2) drawSyslog();
    else drawCnc();
    ctx.font = MONO_SM; ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   edges=${edges}   hash=${hex32(wasm.get_hash())}   imports=${importCount}   framing_only=true`, 16, H - 10);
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
    wasm.init_studio(6600);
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

    // Mode 0
    bindSel("ctl-m-preset", "modbus_preset"); bindSel("ctl-m-trans", "modbus_transport"); bindSel("ctl-m-fc", "modbus_fc");
    bind("ctl-m-addr", "modbus_addr"); bind("ctl-m-qty", "modbus_qty"); bind("ctl-m-val", "modbus_val");
    $("btn-m-exec").addEventListener("click", () => runAction("modbus_wire", 1, 0));
    $("btn-m-trans").addEventListener("click", () => runAction("modbus_wire", 2, 0));
    $("btn-m-fc").addEventListener("click", () => runAction("modbus_wire", 5, 0));
    $("btn-m-ro").addEventListener("click", () => runAction("modbus_wire", 3, 0));
    $("btn-m-crc").addEventListener("click", () => runAction("modbus_wire", 4, 0));
    $("btn-m-reset").addEventListener("click", () => runAction("modbus_wire", 6, 0));

    // Mode 1
    bindSel("ctl-n-preset", "gnss_preset"); bindSel("ctl-n-proto", "gnss_proto");
    $("btn-n-proto").addEventListener("click", () => runAction("nmea_gnss", 1, 0));
    $("btn-n-redact").addEventListener("click", () => runAction("nmea_gnss", 2, 0));
    $("btn-n-badcs").addEventListener("click", () => runAction("nmea_gnss", 3, 0));
    $("btn-n-clean").addEventListener("click", () => runAction("nmea_gnss", 4, 0));

    // Mode 2
    bindSel("ctl-s-preset", "syslog_preset"); bindSel("ctl-s-fmt", "syslog_fmt");
    $("btn-s-fmt").addEventListener("click", () => runAction("syslog_cef", 1, 0));
    $("btn-s-cycle").addEventListener("click", () => runAction("syslog_cef", 2, 0));
    for (let i = 0; i < 5; i++) $(`btn-s-p${i}`).addEventListener("click", () => runAction("syslog_cef", 3, i));
    $("btn-s-all").addEventListener("click", () => runAction("syslog_cef", 4, 0));

    // Mode 3
    bindSel("ctl-c-preset", "cnc_preset");
    bind("ctl-c-tol", "cnc_chord_tol"); bind("ctl-c-feed", "cnc_feed");
    bind("ctl-c-acc", "cnc_accel"); bind("ctl-c-jdev", "cnc_jdev"); bind("ctl-c-prog", "cnc_progress");
    $("btn-c-step").addEventListener("click", () => runAction("gcode_cnc", 1, 0));
    $("btn-c-tol").addEventListener("click", () => runAction("gcode_cnc", 4, 0));
    $("btn-c-lim").addEventListener("click", () => runAction("gcode_cnc", 2, 0));
    $("btn-c-bulge").addEventListener("click", () => runAction("gcode_cnc", 3, 0));
    $("btn-c-clean").addEventListener("click", () => runAction("gcode_cnc", 5, 0));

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
      const resp = await fetch("industrial_bus_studio.wasm");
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
      if (out) out.textContent = JSON.stringify({ ready: true, protocolVersion: "2024-11-05", studio: "industrial_bus_studio", tools: TOOLS.map((x) => x.name) }, null, 2);
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) { el.style.display = "block"; el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`; }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
