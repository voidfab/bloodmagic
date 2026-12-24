(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["spline", "hair", "pivot", "hsm"];
  const MODE_TITLES = ["Bishop Spline Controls", "Hair XPBD & Kajiya-Kay", "Pivot Table Controls", "Statechart Controls"];
  const SPL_PRESETS = ["Trefoil", "S-Wave", "Lissajous"];
  const PIV_PRESETS = ["Edge Fleet", "Render Farm", "Audio Nodes"];
  const PIV_GROUPS = ["Region", "Category", "Quarter"];
  const PIV_METRICS = ["Throughput", "Latency (ms)", "Cost ($)"];
  const PIV_DIM_LABELS = [
    ["US-West", "EU-Cent", "AP-East", "US-East"],
    ["Compute", "Storage", "Ingress", "Audio"],
    ["Q1", "Q2", "Q3", "Q4"],
  ];
  const HSM_NAMES = ["ROOT", "OFF", "ACTIVE", "IDLE", "RUNNING", "FETCH", "COMPUTE", "COMMIT", "PAUSED", "FAULT"];
  const HSM_EVTS = ["START", "ADVANCE", "PAUSE", "RESUME", "FAULT", "RECOVER", "POWER_OFF", "SYNC"];
  const TRACE_KINDS = ["", "EXIT", "ENTRY", "DEFER", "REPLAY", "H_SAVE", "H_REST", "NOOP"];

  const PARAM_IDS = {
    spl_preset: 0, spline_preset: 0,
    spl_twist: 1, twist: 1,
    spl_radius: 2, radius: 2,
    spl_t: 3, t: 3,
    spl_shape: 4, shape: 4,
    spl_yaw: 5, yaw: 5,
    hair_wind: 6, wind: 6,
    hair_gust: 7, gust: 7,
    hair_grav: 8, grav: 8, gravity: 8,
    hair_stiff: 9, stiff: 9, stiffness: 9,
    hair_head_r: 10, head_r: 10,
    hair_shift1: 11, shift1: 11,
    hair_shift2: 12, shift2: 12,
    hair_light: 13, light: 13,
    piv_preset: 14,
    piv_group: 15, group: 15,
    piv_metric: 16, metric: 16,
    piv_filter: 17, filter: 17,
    piv_sort: 18, sort: 18,
    hair_exp1: 19,
    hair_exp2: 20,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    SPL_PRESET: 4, SPL_TWIST: 5, SPL_RADIUS: 6, SPL_T: 7, SPL_SHAPE: 8,
    SPL_BIS_MAX: 9, SPL_FRN_MAX: 10, SPL_FLIPS: 11, SPL_BIS_TOT: 12, SPL_FRN_TOT: 13,
    HAIR_WIND: 14, HAIR_GUST: 15, HAIR_GRAV: 16, HAIR_STIFF: 17, HAIR_HEAD_R: 18,
    HAIR_SHIFT1: 19, HAIR_SHIFT2: 20, HAIR_LIGHT: 21, HAIR_COLLS: 22, HAIR_MAX_SPEC: 23,
    PIV_PRESET: 24, PIV_GROUP: 25, PIV_METRIC: 26, PIV_FILTER: 27, PIV_SORT: 28,
    PIV_ACT_ROWS: 29, PIV_TOT_SUM: 30, PIV_TOT_MEAN: 31, PIV_TOT_P50: 32, PIV_TOT_P95: 33,
    HSM_CUR: 34, HSM_HIST: 35, HSM_DEF: 36, HSM_DEF_CNT: 37, HSM_TRACE_CNT: 38,
    HSM_LAST_LCA: 39, HSM_EXITS: 40, HSM_ENTRIES: 41, HSM_EVENTS: 42, HSM_REPLAYS: 43,
    HSM_HIST_REST: 44, HSM_LAST_EVT: 45, HSM_LAST_EX: 46, HSM_LAST_EN: 47,
    MCP_CMDS: 48, MCP_CODE: 49, MCP_OP: 50, CLICKS: 51, SPL_YAW: 52, HAIR_EXP1: 53, HAIR_EXP2: 54,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic simulation snapshot across all 4 engines.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch studio tab (spline|hair|pivot|hsm or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set a studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "spl_preset", description: "Select spline preset (0=Trefoil,1=S-Wave,2=Lissajous).", inputSchema: { type: "object", properties: { preset: { type: "number" } }, required: ["preset"] } },
    { name: "hair_gust", description: "Apply wind gust impulse to XPBD hair strands.", inputSchema: { type: "object", properties: { strength: { type: "number" } } } },
    { name: "piv_config", description: "Configure pivot dataset preset, groupBy, metric, and filter.", inputSchema: { type: "object", properties: { preset: { type: "number" }, group: { type: "number" }, metric: { type: "number" }, filter: { type: "number" } } } },
    { name: "hsm_send", description: "Dispatch event (0..7 or name) to hierarchical statechart.", inputSchema: { type: "object", properties: { event: { type: "string" } }, required: ["event"] } },
    { name: "step", description: "Advance simulation by dt seconds.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
    { name: "reset", description: "Reset simulation to seed defaults.", inputSchema: { type: "object", properties: {} } },
  ];

  let wasm = null;
  let memory = null;
  let wasmBytes = 0;
  let importCount = 0;
  let exportCount = 0;
  let W = 960;
  let H = 600;
  let dpr = 1;
  let lastTs = 0;

  function hexHash(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 64); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function readSpline() {
    const t = tel();
    const posBuf = new Float32Array(memory.buffer, wasm.get_spl_pos_ptr(), 108);
    const bisBuf = new Float32Array(memory.buffer, wasm.get_spl_bis_ptr(), 216);
    const frnBuf = new Float32Array(memory.buffer, wasm.get_spl_frn_ptr(), 216);
    const twBuf = new Float32Array(memory.buffer, wasm.get_spl_tw_ptr(), 144);
    const pos = [], bishop = [], frenet = [], twist = [];
    for (let i = 0; i < 36; i++) {
      pos.push([posBuf[i * 3], posBuf[i * 3 + 1], posBuf[i * 3 + 2]]);
      bishop.push([bisBuf[i * 6], bisBuf[i * 6 + 1], bisBuf[i * 6 + 2], bisBuf[i * 6 + 3], bisBuf[i * 6 + 4], bisBuf[i * 6 + 5]]);
      frenet.push([frnBuf[i * 6], frnBuf[i * 6 + 1], frnBuf[i * 6 + 2], frnBuf[i * 6 + 3], frnBuf[i * 6 + 4], frnBuf[i * 6 + 5]]);
      twist.push({ bishopDeg: +twBuf[i * 4].toFixed(2), frenetDeg: +twBuf[i * 4 + 1].toFixed(2), curv: +twBuf[i * 4 + 2].toFixed(3), flip: twBuf[i * 4 + 3] > 0.5 });
    }
    const preset = Math.round(t[TEL.SPL_PRESET]);
    return {
      preset,
      presetName: SPL_PRESETS[preset] || "Trefoil",
      twistAmp: +t[TEL.SPL_TWIST].toFixed(2),
      radius: +t[TEL.SPL_RADIUS].toFixed(2),
      probeT: +t[TEL.SPL_T].toFixed(2),
      shape: Math.round(t[TEL.SPL_SHAPE]) === 0 ? "ribbon" : "tube",
      yaw: +t[TEL.SPL_YAW].toFixed(1),
      bishopMaxDeg: +t[TEL.SPL_BIS_MAX].toFixed(2),
      frenetMaxDeg: +t[TEL.SPL_FRN_MAX].toFixed(2),
      bishopTotalDeg: +t[TEL.SPL_BIS_TOT].toFixed(1),
      frenetTotalDeg: +t[TEL.SPL_FRN_TOT].toFixed(1),
      frenetFlips: Math.round(t[TEL.SPL_FLIPS]),
      pos, bishop, frenet, twist,
    };
  }

  function readHair() {
    const t = tel();
    const posBuf = new Float32Array(memory.buffer, wasm.get_hair_pos_ptr(), 240);
    const spBuf = new Float32Array(memory.buffer, wasm.get_hair_spec_ptr(), 320);
    const strands = [];
    for (let s = 0; s < 8; s++) {
      const nodes = [];
      for (let n = 0; n < 10; n++) {
        const k = s * 10 + n;
        nodes.push({
          x: posBuf[k * 3], y: posBuf[k * 3 + 1], z: posBuf[k * 3 + 2],
          spec1: spBuf[k * 4], spec2: spBuf[k * 4 + 1], kd: spBuf[k * 4 + 2], col: spBuf[k * 4 + 3] > 0.5,
        });
      }
      strands.push(nodes);
    }
    return {
      wind: +t[TEL.HAIR_WIND].toFixed(2),
      gust: +t[TEL.HAIR_GUST].toFixed(2),
      gravity: +t[TEL.HAIR_GRAV].toFixed(2),
      stiffness: +t[TEL.HAIR_STIFF].toFixed(2),
      headRadius: +t[TEL.HAIR_HEAD_R].toFixed(2),
      shift1: +t[TEL.HAIR_SHIFT1].toFixed(2),
      shift2: +t[TEL.HAIR_SHIFT2].toFixed(2),
      lightDeg: +t[TEL.HAIR_LIGHT].toFixed(1),
      collisions: Math.round(t[TEL.HAIR_COLLS]),
      maxSpec: +t[TEL.HAIR_MAX_SPEC].toFixed(3),
      strands,
    };
  }

  function readPivot() {
    const t = tel();
    const outBuf = new Float32Array(memory.buffer, wasm.get_piv_out_ptr(), 32);
    const totBuf = new Float32Array(memory.buffer, wasm.get_piv_tot_ptr(), 8);
    const preset = Math.round(t[TEL.PIV_PRESET]);
    const grp = Math.round(t[TEL.PIV_GROUP]);
    const metric = Math.round(t[TEL.PIV_METRIC]);
    const flt = Math.round(t[TEL.PIV_FILTER]);
    const labels = PIV_DIM_LABELS[grp] || PIV_DIM_LABELS[0];
    const groups = [];
    for (let g = 0; g < 4; g++) {
      const o = g * 8;
      groups.push({
        id: g, label: labels[g],
        count: Math.round(outBuf[o]),
        sum: +outBuf[o + 1].toFixed(2),
        mean: +outBuf[o + 2].toFixed(2),
        min: +outBuf[o + 3].toFixed(2),
        max: +outBuf[o + 4].toFixed(2),
        p50: +outBuf[o + 5].toFixed(2),
        p95: +outBuf[o + 6].toFixed(2),
        sharePct: +outBuf[o + 7].toFixed(1),
      });
    }
    return {
      preset, presetName: PIV_PRESETS[preset] || "Edge Fleet",
      group: grp, groupName: PIV_GROUPS[grp] || "Region",
      metric, metricName: PIV_METRICS[metric] || "Throughput",
      filter: flt,
      total: {
        count: Math.round(totBuf[0]), sum: +totBuf[1].toFixed(2), mean: +totBuf[2].toFixed(2),
        min: +totBuf[3].toFixed(2), max: +totBuf[4].toFixed(2), p50: +totBuf[5].toFixed(2),
        p95: +totBuf[6].toFixed(2), activeGroups: Math.round(totBuf[7]),
      },
      groups,
    };
  }

  function readHsm() {
    const meta = new Uint32Array(memory.buffer, wasm.get_hsm_meta_ptr(), 16);
    const cnts = new Uint32Array(memory.buffer, wasm.get_hsm_cnt_ptr(), 10);
    const tcnt = meta[4];
    const trBuf = new Uint32Array(memory.buffer, wasm.get_hsm_trace_ptr(), tcnt * 4);
    const trace = [];
    for (let i = 0; i < tcnt; i++) {
      const o = i * 4;
      trace.push({
        kind: TRACE_KINDS[trBuf[o]] || String(trBuf[o]),
        a: trBuf[o + 1] === 255 ? "NONE" : (HSM_NAMES[trBuf[o + 1]] || String(trBuf[o + 1])),
        b: trBuf[o + 2] === 255 ? "NONE" : (HSM_NAMES[trBuf[o + 2]] || String(trBuf[o + 2])),
        ev: HSM_EVTS[trBuf[o + 3]] || String(trBuf[o + 3]),
      });
    }
    return {
      current: meta[0], currentName: HSM_NAMES[meta[0]] || "ROOT",
      history: meta[1] === 255 ? null : HSM_NAMES[meta[1]],
      deferred: meta[2] === 255 ? null : HSM_EVTS[meta[2]],
      deferredCount: meta[3],
      traceCount: tcnt,
      lastLca: meta[5] === 255 ? "NONE" : (HSM_NAMES[meta[5]] || "ROOT"),
      exits: meta[6], entries: meta[7], events: meta[8],
      replays: meta[9], historyRestores: meta[10],
      lastEvent: meta[11] === 255 ? null : HSM_EVTS[meta[11]],
      lastExits: meta[12], lastEntries: meta[13],
      visits: Array.from(cnts),
      trace,
    };
  }

  function buildSnapshot() {
    const t = tel();
    const mode = wasm.get_mode();
    return {
      studio: "strand_hsm_studio",
      wasmBytes, imports: importCount, exports: exportCount,
      hash: hexHash(wasm.get_hash()),
      mode, modeName: MODES[mode],
      running: t[TEL.RUN] > 0.5,
      frame: Math.round(t[TEL.FRAME]),
      time: +t[TEL.TIME].toFixed(3),
      spline: readSpline(),
      hair: readHair(),
      pivot: readPivot(),
      hsm: readHsm(),
      mcp: { cmds: Math.round(t[TEL.MCP_CMDS]), lastCode: Math.round(t[TEL.MCP_CODE]), lastOp: Math.round(t[TEL.MCP_OP]) },
    };
  }

  function resolveParamId(key) {
    if (typeof key === "number" && Number.isFinite(key)) return key | 0;
    const s = String(key || "").trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(PARAM_IDS, s) ? PARAM_IDS[s] : -1;
  }
  function resolveMode(m) {
    if (typeof m === "number" && Number.isFinite(m)) return m >= 0 && m <= 3 ? m | 0 : -1;
    const s = String(m || "").trim().toLowerCase();
    const idx = MODES.indexOf(s);
    if (idx >= 0) return idx;
    const num = Number(s);
    return Number.isInteger(num) && num >= 0 && num <= 3 ? num : -1;
  }
  function resolveEvent(e) {
    if (typeof e === "number" && Number.isFinite(e)) return e >= 0 && e <= 7 ? e | 0 : -1;
    const s = String(e || "").trim().toUpperCase();
    const idx = HSM_EVTS.indexOf(s);
    if (idx >= 0) return idx;
    const num = Number(s);
    return Number.isInteger(num) && num >= 0 && num <= 7 ? num : -1;
  }

  function writeMcpBuf(text) {
    const enc = new TextEncoder().encode(String(text || ""));
    const n = Math.min(enc.length, 1024);
    const dst = new Uint8Array(memory.buffer, wasm.get_mcp_buf_ptr(), 1024);
    dst.set(enc.subarray(0, n));
    return n;
  }

  function handleMcp(input) {
    let req;
    const raw = typeof input === "string" ? input : JSON.stringify(input || {});
    try { req = typeof input === "string" ? JSON.parse(input) : input; }
    catch (_) {
      const code = wasm.mcp_parse_buf(writeMcpBuf(raw));
      syncDom();
      return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error", wasmCode: code } };
    }
    const id = req && req.id !== undefined ? req.id : null;
    const method = req && typeof req.method === "string" ? req.method : "";
    const wasmCode = wasm.mcp_parse_buf(writeMcpBuf(raw));

    if (method === "initialize") {
      wasm.mcp_exec(1, 0, 0); syncDom();
      return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "strand_hsm_studio", version: "1.0.0", wasmCode } } };
    }
    if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0); syncDom();
      return { jsonrpc: "2.0", id, result: { tools: TOOLS, wasmCode } };
    }
    if (method === "tools/call") {
      const params = (req && req.params) || {};
      const name = String(params.name || "");
      const args = params.arguments || {};
      if (name === "set_param") {
        const pid = resolveParamId(args.id);
        const val = Number(args.value);
        const c = wasm.mcp_exec(3, pid >= 0 ? pid : 99, Number.isFinite(val) ? val : 0); syncDom();
        return c === 200 ? { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } } : { jsonrpc: "2.0", id, error: { code: -32602, message: "Unknown param", wasmCode: c } };
      }
      if (name === "set_mode") {
        const m = resolveMode(args.mode);
        if (m < 0) return { jsonrpc: "2.0", id, error: { code: -32602, message: "Invalid mode", wasmCode: 400 } };
        const c = wasm.mcp_exec(7, m, 0); syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "spl_preset") {
        wasm.spl_set_preset(Number(args.preset) | 0);
        const c = wasm.mcp_exec(6, 0, 0); syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "hair_gust") {
        wasm.hair_gust(Number.isFinite(Number(args.strength)) ? Number(args.strength) : 10.5);
        const c = wasm.mcp_exec(6, 0, 0); syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "piv_config") {
        const t = tel();
        wasm.piv_set_config(
          args.preset !== undefined ? Number(args.preset) | 0 : Math.round(t[TEL.PIV_PRESET]),
          args.group !== undefined ? Number(args.group) | 0 : Math.round(t[TEL.PIV_GROUP]),
          args.metric !== undefined ? Number(args.metric) | 0 : Math.round(t[TEL.PIV_METRIC]),
          args.filter !== undefined ? Number(args.filter) | 0 : Math.round(t[TEL.PIV_FILTER])
        );
        const c = wasm.mcp_exec(6, 0, 0); syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "hsm_send") {
        const ev = resolveEvent(args.event);
        if (ev < 0) return { jsonrpc: "2.0", id, error: { code: -32602, message: "Invalid HSM event", wasmCode: 400 } };
        const c = wasm.mcp_exec(8, ev, 0); syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "step") {
        const c = wasm.mcp_exec(4, 0, Number.isFinite(Number(args.dt)) ? Number(args.dt) : 0.04); syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "reset") {
        const c = wasm.mcp_exec(5, 0, 0); syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "get_state") {
        const c = wasm.mcp_exec(6, 0, 0); syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      const c = wasm.mcp_exec(99, 0, 0); syncDom();
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}`, wasmCode: c } };
    }
    syncDom();
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}`, wasmCode } };
  }

  const api = {
    snapshot() { return wasm ? buildSnapshot() : null; },
    listTools() { return TOOLS.slice(); },
    setParam(key, value) {
      if (!wasm) return { ok: false, status: "ERR_NOT_READY" };
      const pid = resolveParamId(key);
      if (pid < 0) return { ok: false, status: "ERR_UNKNOWN_PARAM", key };
      const num = Number(value);
      if (!Number.isFinite(num)) return { ok: false, status: "ERR_INVALID_VALUE", key };
      wasm.set_param(pid, num); syncDom();
      return { ok: true, status: "OK", id: pid, value: num, hash: hexHash(wasm.get_hash()) };
    },
    dispatch(action, payload) {
      if (!wasm) return { ok: false, status: "ERR_NOT_READY" };
      const a = String(action || "").trim().toLowerCase();
      if (a === "mode" || a === "set_mode") {
        const m = resolveMode(payload);
        if (m < 0) return { ok: false, status: "ERR_INVALID_MODE" };
        wasm.set_mode(m); syncDom();
        return { ok: true, status: "OK", mode: m, modeName: MODES[m], hash: hexHash(wasm.get_hash()) };
      }
      if (a === "toggle_run") { wasm.set_running(tel()[TEL.RUN] > 0.5 ? 0 : 1); syncDom(); return { ok: true, status: "OK", running: tel()[TEL.RUN] > 0.5 }; }
      if (a === "step") { wasm.step_studio(Number.isFinite(Number(payload)) ? Number(payload) : 0.04); syncDom(); return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) }; }
      if (a === "reset") { wasm.init_studio(42); syncDom(); return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) }; }
      if (a === "spl_preset") { const fl = wasm.spl_set_preset(Number(payload) | 0); syncDom(); return { ok: true, status: "OK", flips: fl, hash: hexHash(wasm.get_hash()) }; }
      if (a === "spl_shape") { wasm.set_param(4, Number(payload) | 0); syncDom(); return { ok: true, status: "OK", shape: Number(payload) | 0 }; }
      if (a === "hair_gust") { const c = wasm.hair_gust(Number.isFinite(Number(payload)) ? Number(payload) : 10.5); syncDom(); return { ok: true, status: "OK", collisions: c, hash: hexHash(wasm.get_hash()) }; }
      if (a === "piv_preset") { const t = tel(); const n = wasm.piv_set_config(Number(payload) | 0, Math.round(t[TEL.PIV_GROUP]), Math.round(t[TEL.PIV_METRIC]), Math.round(t[TEL.PIV_FILTER])); syncDom(); return { ok: true, status: "OK", rows: n, hash: hexHash(wasm.get_hash()) }; }
      if (a === "piv_group") { const t = tel(); const n = wasm.piv_set_config(Math.round(t[TEL.PIV_PRESET]), Number(payload) | 0, Math.round(t[TEL.PIV_METRIC]), Math.round(t[TEL.PIV_FILTER])); syncDom(); return { ok: true, status: "OK", rows: n, hash: hexHash(wasm.get_hash()) }; }
      if (a === "piv_metric") { const t = tel(); const n = wasm.piv_set_config(Math.round(t[TEL.PIV_PRESET]), Math.round(t[TEL.PIV_GROUP]), Number(payload) | 0, Math.round(t[TEL.PIV_FILTER])); syncDom(); return { ok: true, status: "OK", rows: n, hash: hexHash(wasm.get_hash()) }; }
      if (a === "piv_filter") { const t = tel(); const n = wasm.piv_set_config(Math.round(t[TEL.PIV_PRESET]), Math.round(t[TEL.PIV_GROUP]), Math.round(t[TEL.PIV_METRIC]), Number(payload) | 0); syncDom(); return { ok: true, status: "OK", rows: n, hash: hexHash(wasm.get_hash()) }; }
      if (a === "hsm_send" || a === "event") {
        const ev = resolveEvent(payload);
        if (ev < 0) return { ok: false, status: "ERR_INVALID_EVENT" };
        const st = wasm.hsm_send(ev); syncDom();
        return { ok: true, status: "OK", state: st, stateName: HSM_NAMES[st], hash: hexHash(wasm.get_hash()) };
      }
      if (a === "hsm_reset") { const st = wasm.hsm_reset(); syncDom(); return { ok: true, status: "OK", state: st, stateName: HSM_NAMES[st], hash: hexHash(wasm.get_hash()) }; }
      return { ok: false, status: "ERR_UNKNOWN_ACTION", action: a };
    },
    callMcp(input) {
      if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "Not ready" } };
      const res = handleMcp(input);
      const out = $("mcp-out");
      if (out) out.textContent = JSON.stringify(res, null, 2);
      return res;
    },
  };

  if (typeof window !== "undefined") window.__bloodmagic = api;
  if (typeof globalThis !== "undefined") globalThis.__bloodmagic_attach = attachWasm;

  function attachWasm(bytes) {
    const mod = new WebAssembly.Module(bytes);
    importCount = WebAssembly.Module.imports(mod).length;
    exportCount = WebAssembly.Module.exports(mod).length;
    wasmBytes = bytes.byteLength;
    const inst = new WebAssembly.Instance(mod, {});
    wasm = inst.exports;
    memory = wasm.memory;
    wasm.init_studio(42);
    return api;
  }

  function resize() {
    if (!stage || typeof window === "undefined") return;
    const r = stage.getBoundingClientRect();
    W = Math.max(320, Math.round(r.width));
    H = Math.max(240, Math.round(r.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
  }

  function syncDom() {
    if (!wasm || typeof document === "undefined") return;
    const t = tel();
    const mode = wasm.get_mode();
    setText("b-hash", hexHash(wasm.get_hash()));
    setText("ctl-title", MODE_TITLES[mode]);
    setText("ctl-sub", `mode=${MODES[mode]}`);
    setText("btn-run", t[TEL.RUN] > 0.5 ? "Pause" : "Run");
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      toggleClass(`grp-${i}`, "hidden", i !== mode);
    }

    setText("k0-v", `${t[TEL.SPL_BIS_MAX].toFixed(1)}° / ${t[TEL.SPL_FRN_MAX].toFixed(1)}°`);
    setText("k1-v", `${Math.round(t[TEL.HAIR_COLLS])} nodes · ${t[TEL.HAIR_MAX_SPEC].toFixed(2)}`);
    setText("k2-v", `${t[TEL.PIV_TOT_SUM].toFixed(0)} · p95 ${t[TEL.PIV_TOT_P95].toFixed(0)}`);
    setText("k3-v", `${HSM_NAMES[Math.round(t[TEL.HSM_CUR])] || "?"}${t[TEL.HSM_DEF] < 255 ? " [D]" : ""}`);

    const sp = Math.round(t[TEL.SPL_PRESET]), sh = Math.round(t[TEL.SPL_SHAPE]);
    for (let i = 0; i < 3; i++) toggleClass(`btn-sp-${i}`, "active", i === sp);
    for (let i = 0; i < 2; i++) toggleClass(`btn-sh-${i}`, "active", i === sh);
    setText("v-spl-tw", t[TEL.SPL_TWIST].toFixed(2)); setVal("ctl-spl-tw", t[TEL.SPL_TWIST].toFixed(2));
    setText("v-spl-rad", t[TEL.SPL_RADIUS].toFixed(2)); setVal("ctl-spl-rad", t[TEL.SPL_RADIUS].toFixed(2));
    setText("v-spl-t", t[TEL.SPL_T].toFixed(2)); setVal("ctl-spl-t", t[TEL.SPL_T].toFixed(2));
    setText("v-spl-yaw", String(Math.round(t[TEL.SPL_YAW]))); setVal("ctl-spl-yaw", Math.round(t[TEL.SPL_YAW]));

    setText("v-hr-w", t[TEL.HAIR_WIND].toFixed(1)); setVal("ctl-hr-w", t[TEL.HAIR_WIND].toFixed(1));
    setText("v-hr-g", t[TEL.HAIR_GUST].toFixed(1)); setVal("ctl-hr-g", t[TEL.HAIR_GUST].toFixed(1));
    setText("v-hr-gr", t[TEL.HAIR_GRAV].toFixed(1)); setVal("ctl-hr-gr", t[TEL.HAIR_GRAV].toFixed(1));
    setText("v-hr-st", t[TEL.HAIR_STIFF].toFixed(2)); setVal("ctl-hr-st", t[TEL.HAIR_STIFF].toFixed(2));
    setText("v-hr-r", t[TEL.HAIR_HEAD_R].toFixed(2)); setVal("ctl-hr-r", t[TEL.HAIR_HEAD_R].toFixed(2));
    setText("v-hr-s1", t[TEL.HAIR_SHIFT1].toFixed(2)); setVal("ctl-hr-s1", t[TEL.HAIR_SHIFT1].toFixed(2));
    setText("v-hr-s2", t[TEL.HAIR_SHIFT2].toFixed(2)); setVal("ctl-hr-s2", t[TEL.HAIR_SHIFT2].toFixed(2));
    setText("v-hr-la", String(Math.round(t[TEL.HAIR_LIGHT]))); setVal("ctl-hr-la", Math.round(t[TEL.HAIR_LIGHT]));

    const pp = Math.round(t[TEL.PIV_PRESET]), pg = Math.round(t[TEL.PIV_GROUP]), pm = Math.round(t[TEL.PIV_METRIC]), pf = Math.round(t[TEL.PIV_FILTER]);
    for (let i = 0; i < 3; i++) { toggleClass(`btn-pp-${i}`, "active", i === pp); toggleClass(`btn-pg-${i}`, "active", i === pg); toggleClass(`btn-pm-${i}`, "active", i === pm); }
    for (let i = 0; i <= 4; i++) toggleClass(`btn-pf-${i}`, "active", i === pf);
  }

  function drawBg() {
    ctx.fillStyle = "#070b12";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.055)";
    ctx.lineWidth = 1;
    const step = 36;
    for (let x = step; x < W; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = step; y < H; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  }

  function proj3(p, cx, cy, scale, yawDeg) {
    const yaw = (yawDeg * Math.PI) / 180;
    const pit = 0.36;
    const cyw = Math.cos(yaw), syw = Math.sin(yaw);
    const cp = Math.cos(pit), sp = Math.sin(pit);
    const x1 = p[0] * cyw + p[2] * syw;
    const z1 = -p[0] * syw + p[2] * cyw;
    const y2 = p[1] * cp - z1 * sp;
    const z2 = p[1] * sp + z1 * cp + 6.5;
    const f = scale / Math.max(1.2, z2);
    return [cx + x1 * f, cy - y2 * f, z2];
  }

  function drawSweepPanel(spl, cx, cy, scale, isBishop, color, title) {
    const n = spl.pos.length;
    const frames = isBishop ? spl.bishop : spl.frenet;
    const rad = spl.radius;

    ctx.strokeStyle = isBishop ? "rgba(82, 178, 207, 0.55)" : "rgba(217, 108, 123, 0.55)";
    ctx.lineWidth = 1.1;
    const closed = spl.preset !== 1;
    const segs = closed ? n : n - 1;

    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % n;
      const p0 = spl.pos[i], p1 = spl.pos[j];
      const f0 = frames[i], f1 = frames[j];
      if (spl.shape === "ribbon") {
        const a0 = proj3([p0[0] - f0[0] * rad, p0[1] - f0[1] * rad, p0[2] - f0[2] * rad], cx, cy, scale, spl.yaw);
        const b0 = proj3([p0[0] + f0[0] * rad, p0[1] + f0[1] * rad, p0[2] + f0[2] * rad], cx, cy, scale, spl.yaw);
        const a1 = proj3([p1[0] - f1[0] * rad, p1[1] - f1[1] * rad, p1[2] - f1[2] * rad], cx, cy, scale, spl.yaw);
        const b1 = proj3([p1[0] + f1[0] * rad, p1[1] + f1[1] * rad, p1[2] + f1[2] * rad], cx, cy, scale, spl.yaw);
        ctx.fillStyle = isBishop ? "rgba(82, 178, 207, 0.14)" : (spl.twist[i].flip ? "rgba(217, 108, 123, 0.34)" : "rgba(217, 108, 123, 0.13)");
        ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]); ctx.lineTo(a1[0], a1[1]); ctx.closePath(); ctx.fill();
        ctx.stroke();
      } else {
        for (let k = 0; k < 4; k++) {
          const ang = (k * Math.PI) / 2;
          const ca = Math.cos(ang) * rad, sa = Math.sin(ang) * rad;
          const q0 = proj3([p0[0] + f0[0] * ca + f0[3] * sa, p0[1] + f0[1] * ca + f0[4] * sa, p0[2] + f0[2] * ca + f0[5] * sa], cx, cy, scale, spl.yaw);
          const q1 = proj3([p1[0] + f1[0] * ca + f1[3] * sa, p1[1] + f1[1] * ca + f1[4] * sa, p1[2] + f1[2] * ca + f1[5] * sa], cx, cy, scale, spl.yaw);
          ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.stroke();
        }
      }
    }

    // Centerline & probe triad
    ctx.strokeStyle = "#e8f1f6";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const q = proj3(spl.pos[i], cx, cy, scale, spl.yaw);
      if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
    }
    if (closed) ctx.closePath();
    ctx.stroke();

    const pi = Math.min(n - 1, Math.floor(spl.probeT * n));
    const pp = spl.pos[pi], pf = frames[pi];
    const o = proj3(pp, cx, cy, scale, spl.yaw);
    const pn = proj3([pp[0] + pf[0] * 0.72, pp[1] + pf[1] * 0.72, pp[2] + pf[2] * 0.72], cx, cy, scale, spl.yaw);
    const pb = proj3([pp[0] + pf[3] * 0.72, pp[1] + pf[4] * 0.72, pp[2] + pf[5] * 0.72], cx, cy, scale, spl.yaw);
    ctx.strokeStyle = "#5ec79d"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(pn[0], pn[1]); ctx.stroke();
    ctx.strokeStyle = "#d99b52"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(title, cx - 108, 72);
  }

  function drawSpline() {
    const spl = readSpline();
    const scale = Math.min(W * 0.50, H * 0.76);
    const midY = H * 0.42;
    drawSweepPanel(spl, W * 0.27, midY, scale, true, "#52b2cf", `BISHOP  max=${spl.bishopMaxDeg}°  sum=${spl.bishopTotalDeg}°`);
    drawSweepPanel(spl, W * 0.73, midY, scale, false, "#d96c7b", `FRENET  max=${spl.frenetMaxDeg}°  flips=${spl.frenetFlips}`);

    // Twist stability chart along bottom
    const gx = 32, gy = H - 152, gw = W - 64, gh = 112;
    ctx.fillStyle = "rgba(11, 16, 26, 0.86)";
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.20)";
    ctx.strokeRect(gx, gy, gw, gh);
    const maxA = Math.max(20, spl.frenetMaxDeg * 1.15, spl.bishopMaxDeg * 1.4);

    // 45° flip threshold
    if (45 < maxA) {
      const ty = gy + gh - (45 / maxA) * (gh - 20) - 8;
      ctx.strokeStyle = "rgba(217, 155, 82, 0.4)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(gx, ty); ctx.lineTo(gx + gw, ty); ctx.stroke();
      ctx.setLineDash([]);
    }

    const plot = (key, color) => {
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < spl.twist.length; i++) {
        const x = gx + 8 + (i / (spl.twist.length - 1)) * (gw - 16);
        const y = gy + gh - 8 - (spl.twist[i][key] / maxA) * (gh - 22);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    plot("frenetDeg", "#d96c7b");
    plot("bishopDeg", "#52b2cf");

    ctx.fillStyle = "#e8f1f6";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Bishop Parallel-Transport vs Frenet  |  ${spl.presetName}  ${spl.shape}  r=${spl.radius}  amp=${spl.twistAmp}`, 16, 28);
    ctx.fillStyle = "#8ea7b8";
    ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Step-to-step normal twist (deg) — Cyan=Bishop (smooth)  Rose=Frenet (flips>45°=${spl.frenetFlips})`, gx + 8, gy + 15);
  }

  function drawHair() {
    const hair = readHair();
    const cx = W * 0.44, cy = H * 0.36;
    const scale = Math.min(W, H) * 0.22;

    // Head collision sphere
    const hr = hair.headRadius * scale;
    const grad = ctx.createRadialGradient(cx - hr * 0.28, cy - hr * 0.32, hr * 0.08, cx, cy, hr);
    grad.addColorStop(0, "rgba(82, 178, 207, 0.32)");
    grad.addColorStop(0.65, "rgba(19, 26, 40, 0.90)");
    grad.addColorStop(1, "rgba(7, 10, 16, 0.96)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy, hr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(140, 205, 225, 0.35)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Strands with Kajiya-Kay dual-lobe specular tinting
    for (let s = 0; s < hair.strands.length; s++) {
      const nodes = hair.strands[s];
      for (let n = 0; n + 1 < nodes.length; n++) {
        const a = nodes[n], b = nodes[n + 1];
        const x1 = cx + a.x * scale + a.z * scale * 0.28;
        const y1 = cy - a.y * scale;
        const x2 = cx + b.x * scale + b.z * scale * 0.28;
        const y2 = cy - b.y * scale;
        const sp1 = Math.min(1, b.spec1 * 1.6);
        const sp2 = Math.min(1, b.spec2 * 1.1);
        const kd = 0.25 + b.kd * 0.55;
        const r = Math.min(255, Math.round(45 * kd + 215 * sp1 + 215 * sp2 * 0.72));
        const g = Math.min(255, Math.round(92 * kd + 240 * sp1 + 145 * sp2 * 0.6));
        const bl = Math.min(255, Math.round(135 * kd + 255 * sp1 + 98 * sp2 * 0.45));
        ctx.strokeStyle = `rgb(${r},${g},${bl})`;
        ctx.lineWidth = 4.6 - n * 0.28;
        ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

        if (b.col && n > 0) {
          ctx.fillStyle = "#d99b52";
          ctx.beginPath(); ctx.arc(x2, y2, 3.2, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // Kajiya-Kay dual-lobe profile card on the right
    const px = W - 268, py = 74, pw = 242, ph = H - 130;
    ctx.fillStyle = "rgba(11, 16, 26, 0.88)";
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.22)";
    ctx.strokeRect(px, py, pw, ph);
    ctx.fillStyle = "#e8f1f6";
    ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("Kajiya-Kay Dual-Lobe Specular", px + 14, py + 22);
    ctx.fillStyle = "#8ea7b8";
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`shift1=${hair.shift1}  shift2=${hair.shift2}`, px + 14, py + 40);
    ctx.fillText(`light=${hair.lightDeg}°  wind=${hair.wind}`, px + 14, py + 56);

    const gy = py + 76, gh = ph - 120;
    for (let s = 0; s < hair.strands.length; s++) {
      const y = gy + s * (gh / hair.strands.length) + 12;
      ctx.fillStyle = "#587082";
      ctx.fillText(`S${s}`, px + 12, y + 4);
      const nodes = hair.strands[s];
      for (let n = 0; n < nodes.length; n++) {
        const bx = px + 36 + n * 19;
        const v1 = Math.min(1, nodes[n].spec1 * 1.4);
        const v2 = Math.min(1, nodes[n].spec2 * 1.2);
        ctx.fillStyle = `rgba(82, 178, 207, ${(0.12 + v1 * 0.88).toFixed(2)})`;
        ctx.fillRect(bx, y - 6, 15, 7);
        ctx.fillStyle = `rgba(217, 155, 82, ${(0.12 + v2 * 0.88).toFixed(2)})`;
        ctx.fillRect(bx, y + 2, 15, 7);
      }
    }
    ctx.fillStyle = "#52b2cf"; ctx.fillText("■ primary white-cyan lobe", px + 14, py + ph - 26);
    ctx.fillStyle = "#d99b52"; ctx.fillText("■ secondary warm shift lobe", px + 14, py + ph - 12);

    ctx.fillStyle = "#e8f1f6";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`XPBD Hair Strands & Head-Sphere Collision  |  wind=${hair.wind}  gust=${hair.gust}  colls=${hair.collisions}  peakSpec=${hair.maxSpec}`, 16, 28);
    ctx.fillStyle = "#8ea7b8";
    ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`8 strands × 10 nodes (3 XPBD distance/collision iters)  ·  Amber dots = sphere contact projection`, 16, 46);
  }

  function drawPivot() {
    const piv = readPivot();
    const tx = 28, ty = 72, tw = W - 56;
    const cols = ["Bucket", "Cnt", "Sum", "Mean", "Min", "Max", "P50", "P95", "Share%"];
    const cw = [126, 54, 96, 86, 82, 82, 82, 82, 78];

    // Header
    ctx.fillStyle = "rgba(22, 34, 52, 0.90)";
    ctx.fillRect(tx, ty, tw, 30);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.25)";
    ctx.strokeRect(tx, ty, tw, 30);
    ctx.fillStyle = "#52b2cf";
    ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    let cx = tx + 10;
    for (let i = 0; i < cols.length; i++) {
      ctx.fillText(cols[i], cx, ty + 19);
      cx += (cw[i] / 768) * (tw - 20);
    }

    // Rows
    const maxSum = Math.max(1, ...piv.groups.map((g) => g.sum));
    const maxP95 = Math.max(1, ...piv.groups.map((g) => g.p95));
    for (let r = 0; r < piv.groups.length; r++) {
      const g = piv.groups[r];
      const ry = ty + 32 + r * 36;
      ctx.fillStyle = r % 2 === 0 ? "rgba(13, 19, 30, 0.80)" : "rgba(10, 15, 24, 0.72)";
      ctx.fillRect(tx, ry, tw, 34);
      ctx.strokeStyle = "rgba(140, 205, 225, 0.12)";
      ctx.strokeRect(tx, ry, tw, 34);
      const vals = [g.label, String(g.count), g.sum.toFixed(1), g.mean.toFixed(1), g.min.toFixed(1), g.max.toFixed(1), g.p50.toFixed(1), g.p95.toFixed(1), `${g.sharePct.toFixed(1)}%`];
      cx = tx + 10;
      for (let i = 0; i < vals.length; i++) {
        ctx.fillStyle = i === 0 ? "#e8f1f6" : (i === 7 ? "#d99b52" : "#9ed9ec");
        ctx.font = i === 0 ? "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace" : "11px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillText(vals[i], cx, ry + 21);
        cx += (cw[i] / 768) * (tw - 20);
      }
    }

    // Grand total row
    const gty = ty + 32 + 4 * 36 + 4;
    ctx.fillStyle = "rgba(32, 68, 86, 0.42)";
    ctx.fillRect(tx, gty, tw, 34);
    ctx.strokeStyle = "rgba(82, 178, 207, 0.45)";
    ctx.strokeRect(tx, gty, tw, 34);
    const gt = piv.total;
    const gvals = ["TOTAL", String(gt.count), gt.sum.toFixed(1), gt.mean.toFixed(1), gt.min.toFixed(1), gt.max.toFixed(1), gt.p50.toFixed(1), gt.p95.toFixed(1), "100.0%"];
    cx = tx + 10;
    for (let i = 0; i < gvals.length; i++) {
      ctx.fillStyle = "#e8f1f6";
      ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(gvals[i], cx, gty + 21);
      cx += (cw[i] / 768) * (tw - 20);
    }

    // Grouped distribution bars (Sum + P50/P95 markers)
    const by = gty + 62, bh = H - by - 46;
    const bw = (tw - 30) / 4;
    for (let i = 0; i < 4; i++) {
      const g = piv.groups[i];
      const bx = tx + 6 + i * (bw + 6);
      ctx.fillStyle = "rgba(11, 16, 26, 0.85)";
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = "rgba(140, 205, 225, 0.16)";
      ctx.strokeRect(bx, by, bw, bh);

      const sh = (g.sum / maxSum) * (bh - 52);
      ctx.fillStyle = "rgba(82, 178, 207, 0.34)";
      ctx.fillRect(bx + 18, by + bh - 26 - sh, bw * 0.34, sh);
      ctx.strokeStyle = "#52b2cf";
      ctx.strokeRect(bx + 18, by + bh - 26 - sh, bw * 0.34, sh);

      const ph95 = (g.p95 / maxP95) * (bh - 52);
      const ph50 = (g.p50 / maxP95) * (bh - 52);
      ctx.fillStyle = "rgba(217, 155, 82, 0.34)";
      ctx.fillRect(bx + 26 + bw * 0.38, by + bh - 26 - ph95, bw * 0.34, ph95);
      ctx.strokeStyle = "#d99b52";
      ctx.strokeRect(bx + 26 + bw * 0.38, by + bh - 26 - ph95, bw * 0.34, ph95);
      ctx.strokeStyle = "#5ec79d"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(bx + 24 + bw * 0.38, by + bh - 26 - ph50); ctx.lineTo(bx + 28 + bw * 0.72, by + bh - 26 - ph50); ctx.stroke();
      ctx.lineWidth = 1;

      ctx.fillStyle = "#e8f1f6";
      ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(g.label, bx + 12, by + bh - 8);
      ctx.fillStyle = "#8ea7b8";
      ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(`sum / p95+p50`, bx + 12, by + 18);
    }

    ctx.fillStyle = "#e8f1f6";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Analytical Pivot Aggregator  |  ${piv.presetName}  group=${piv.groupName}  metric=${piv.metricName}  filter=${piv.filter >= 4 ? "ALL" : "F" + piv.filter}`, 16, 28);
    ctx.fillStyle = "#8ea7b8";
    ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Cyan bar = Sum · Amber bar = P95 · Mint line = P50 median · ${gt.count} matched rows`, 16, 46);
  }

  function drawStateBox(x, y, w, h, label, active, extra, borderColor) {
    ctx.fillStyle = active ? "rgba(82, 178, 207, 0.24)" : "rgba(13, 19, 30, 0.78)";
    ctx.strokeStyle = active ? "#5ec79d" : (borderColor || "rgba(140, 205, 225, 0.26)");
    ctx.lineWidth = active ? 2.4 : 1.2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = active ? "#e9f9fe" : "#8ea7b8";
    ctx.font = active ? "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace" : "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(label, x + 8, y + 17);
    if (extra) {
      ctx.fillStyle = "#5ec79d";
      ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(extra, x + 8, y + h - 7);
    }
    ctx.lineWidth = 1;
  }

  function drawHsm() {
    const hsm = readHsm();
    const cur = hsm.current;
    const inActive = cur === 2 || cur === 3 || cur === 4 || cur === 5 || cur === 6 || cur === 7 || cur === 8;
    const inRunning = cur === 4 || cur === 5 || cur === 6 || cur === 7;

    // ROOT container
    drawStateBox(22, 66, W - 306, H - 110, "ROOT", cur === 0, null, "rgba(140, 205, 225, 0.16)");
    // OFF
    drawStateBox(40, 108, 106, 62, "OFF (1)", cur === 1, `v=${hsm.visits[1]}`, null);
    // FAULT
    drawStateBox(40, 198, 106, 72, "FAULT (9)", cur === 9, `v=${hsm.visits[9]}`, "rgba(217, 108, 123, 0.48)");

    // ACTIVE composite
    const ax = 170, ay = 98, aw = W - 472, ah = H - 166;
    drawStateBox(ax, ay, aw, ah, `ACTIVE (2)  ${hsm.history ? "[H=" + hsm.history + "]" : "[H=none]"}`, inActive, null, "rgba(82, 178, 207, 0.36)");
    // IDLE & PAUSED
    drawStateBox(ax + 18, ay + 40, 132, 62, "IDLE (3)", cur === 3, `v=${hsm.visits[3]}`, null);
    drawStateBox(ax + 18, ay + 124, 132, 62, "PAUSED (8)", cur === 8, `v=${hsm.visits[8]}`, "rgba(217, 155, 82, 0.42)");

    // RUNNING composite
    const rx = ax + 170, ry = ay + 36, rw = aw - 188, rh = ah - 58;
    drawStateBox(rx, ry, rw, rh, `RUNNING (4) ${hsm.deferred ? "[DEFER:" + hsm.deferred + "]" : ""}`, inRunning, null, "rgba(94, 199, 157, 0.42)");
    const sh = Math.min(58, (rh - 56) / 3);
    drawStateBox(rx + 16, ry + 34, rw - 32, sh, "FETCH (5)", cur === 5, `v=${hsm.visits[5]}`, null);
    drawStateBox(rx + 16, ry + 42 + sh, rw - 32, sh, "COMPUTE (6)", cur === 6, `v=${hsm.visits[6]}`, null);
    drawStateBox(rx + 16, ry + 50 + sh * 2, rw - 32, sh, "COMMIT (7)", cur === 7, `v=${hsm.visits[7]}`, null);

    // Status line inside ROOT bottom
    ctx.fillStyle = "#8ea7b8";
    ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`LCA=${hsm.lastLca}  exits=${hsm.exits} (${hsm.lastExits})  entries=${hsm.entries} (${hsm.lastEntries})  histRest=${hsm.historyRestores}  replays=${hsm.replays}`, 38, H - 56);

    // Trace panel on right
    const lx = W - 266, ly = 66, lw = 244, lh = H - 110;
    ctx.fillStyle = "rgba(11, 16, 26, 0.90)";
    ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.24)";
    ctx.strokeRect(lx, ly, lw, lh);
    ctx.fillStyle = "#52b2cf";
    ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`LCA Exit / Entry Trace (${hsm.traceCount})`, lx + 12, ly + 22);

    const visible = Math.min(hsm.trace.length, Math.floor((lh - 40) / 17));
    const start = Math.max(0, hsm.trace.length - visible);
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    for (let i = 0; i < visible; i++) {
      const tr = hsm.trace[start + i];
      const ty = ly + 42 + i * 17;
      ctx.fillStyle = tr.kind === "EXIT" ? "#d96c7b" : tr.kind === "ENTRY" ? "#5ec79d" : tr.kind === "DEFER" ? "#d99b52" : tr.kind === "H_SAVE" || tr.kind === "H_REST" ? "#9e86e8" : "#9ed9ec";
      ctx.fillText(`${tr.kind.padEnd(6)} ${tr.a}→${tr.b} [${tr.ev}]`, lx + 10, ty);
    }

    ctx.fillStyle = "#e8f1f6";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Hierarchical Statechart  |  state=${hsm.currentName}  history=${hsm.history || "none"}  deferred=${hsm.deferred || "none"}`, 16, 28);
    ctx.fillStyle = "#8ea7b8";
    ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`events=${hsm.events}  last=${hsm.lastEvent || "none"}  lastLCA=${hsm.lastLca}  ·  SYNC deferred in RUNNING, auto-replayed on exit`, 16, 46);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawSpline();
    else if (mode === 1) drawHair();
    else if (mode === 2) drawPivot();
    else drawHsm();
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "rgba(142, 167, 184, 0.80)";
    ctx.fillText(`mode=${MODES[mode]}  hash=${hexHash(wasm.get_hash())}`, 14, H - 12);
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    window.addEventListener("resize", resize);
    for (let i = 0; i < 4; i++) $(`mode-${i}`).addEventListener("click", () => api.dispatch("mode", i));
    $("btn-run").addEventListener("click", () => api.dispatch("toggle_run"));
    $("btn-step").addEventListener("click", () => api.dispatch("step", 0.04));
    $("btn-reset").addEventListener("click", () => api.dispatch("reset"));

    const bind = (id, key) => $(id).addEventListener("input", (e) => api.setParam(key, Number(e.target.value)));
    bind("ctl-spl-tw", "spl_twist"); bind("ctl-spl-rad", "spl_radius"); bind("ctl-spl-t", "spl_t"); bind("ctl-spl-yaw", "spl_yaw");
    for (let i = 0; i < 3; i++) $(`btn-sp-${i}`).addEventListener("click", () => api.dispatch("spl_preset", i));
    for (let i = 0; i < 2; i++) $(`btn-sh-${i}`).addEventListener("click", () => api.dispatch("spl_shape", i));

    $("btn-gust").addEventListener("click", () => api.dispatch("hair_gust", 10.5));
    $("btn-calm").addEventListener("click", () => api.dispatch("hair_gust", 0.5));
    bind("ctl-hr-w", "hair_wind"); bind("ctl-hr-g", "hair_gust"); bind("ctl-hr-gr", "hair_grav");
    bind("ctl-hr-st", "hair_stiff"); bind("ctl-hr-r", "hair_head_r");
    bind("ctl-hr-s1", "hair_shift1"); bind("ctl-hr-s2", "hair_shift2"); bind("ctl-hr-la", "hair_light");

    for (let i = 0; i < 3; i++) {
      $(`btn-pp-${i}`).addEventListener("click", () => api.dispatch("piv_preset", i));
      $(`btn-pg-${i}`).addEventListener("click", () => api.dispatch("piv_group", i));
      $(`btn-pm-${i}`).addEventListener("click", () => api.dispatch("piv_metric", i));
    }
    for (let i = 0; i <= 4; i++) $(`btn-pf-${i}`).addEventListener("click", () => api.dispatch("piv_filter", i));

    for (let i = 0; i < 8; i++) $(`btn-ev-${i}`).addEventListener("click", () => api.dispatch("hsm_send", i));
    $("btn-hsm-rst").addEventListener("click", () => api.dispatch("hsm_reset"));

    $("mcp-send").addEventListener("click", () => api.callMcp($("mcp-in").value));
    $("mcp-init").addEventListener("click", () => api.callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
    $("mcp-list").addEventListener("click", () => api.callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.04, Math.max(0.004, (ts - lastTs) / 1000)) : 1 / 60;
    lastTs = ts;
    if (wasm) {
      wasm.step_studio(dt);
      render();
      if ((Math.round(tel()[TEL.FRAME]) % 10) === 0) syncDom();
    }
    requestAnimationFrame(frame);
  }

  async function boot() {
    resize();
    bindEvents();
    try {
      const resp = await fetch("strand_hsm_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      attachWasm(bytes);
      setText("b-imports", String(importCount));
      setText("b-bytes", `${(wasmBytes / 1024).toFixed(1)} KB`);
      setText("b-exports", String(exportCount));
      syncDom();
      const out = $("mcp-out");
      if (out) out.textContent = JSON.stringify({ ready: true, protocolVersion: "2024-11-05", tools: TOOLS.map((x) => x.name) }, null, 2);
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) { el.style.display = "block"; el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`; }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
