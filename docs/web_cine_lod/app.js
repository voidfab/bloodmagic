(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["rail", "lod", "oklch", "gantt"];
  const MODE_TITLES = ["Camera Rail Controls", "LOD Hysteresis Controls", "OKLCH & CVD Controls", "Task Graph Controls"];
  const SCHEMES = ["Complementary", "Triadic", "Analogous", "SplitComp", "Tetradic"];
  const CVD_NAMES = ["Normal", "Protan", "Deutan", "Tritan"];
  const DAG_PRESETS = ["Frame Pipe", "Asset Bake", "Build Graph"];
  const TASK_NAMES = [
    ["Cull", "Shadow", "GBuf", "Light", "Bloom", "SSAO", "VolFog", "ToneMap", "TAA", "Present"],
    ["Scan", "Parse", "MeshOpt", "Atlas", "LightBake", "Compress", "LODGen", "Hash", "Pack", "Manifest"],
    ["Fetch", "CompileA", "CompileB", "Lint", "Codegen", "LinkA", "UnitTest", "LinkB", "Bundle", "Sign"],
  ];
  const LANE_COLORS = ["#52b2cf", "#5ec79d", "#d99b52", "#9e86e8", "#d96c7b", "#6ecde6"];

  const PARAM_IDS = {
    cam_t: 0, t: 0,
    trauma: 1, cam_trauma: 1,
    fov: 2, cam_fov: 2,
    near: 3, cam_near: 3,
    far: 4, cam_far: 4,
    shake_amp: 5, amp: 5,
    lod_dist: 6, dist: 6,
    lod_px: 7, px: 7,
    lod_band: 8, band: 8, hysteresis: 8,
    lod_morph_w: 9, morph_w: 9,
    lod_bias: 10, bias: 10,
    scheme: 11, col_scheme: 11,
    l: 12, col_l: 12, lightness: 12,
    c: 13, col_c: 13, chroma: 13,
    h: 14, col_h: 14, hue: 14,
    cvd: 15, col_cvd: 15,
    bg_l: 16, col_bg_l: 16,
    workers: 17, dag_workers: 17,
    dag_preset: 18, preset: 18,
    dag_scale: 19, scale: 19,
    dag_sel: 20, sel: 20,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    CAM_T: 4, CAM_TRAUMA: 5, CAM_FOV: 6, CAM_NEAR: 7, CAM_FAR: 8,
    CAM_PX: 9, CAM_PY: 10, CAM_PZ: 11, CAM_SX: 12, CAM_SY: 13, CAM_SR: 14,
    CAM_VIS: 15, CAM_AMP: 16,
    LOD_DIST: 17, LOD_PX: 18, LOD_BAND: 19, LOD_MORPH_W: 20, LOD_BIAS: 21,
    LOD_CUR: 22, LOD_MORPH: 23, LOD_SSE: 24, LOD_SW: 25,
    COL_SCHEME: 26, COL_L: 27, COL_C: 28, COL_H: 29, COL_CVD: 30, COL_BG_L: 31,
    COL_AA: 32, COL_MIN_CR: 33, COL_CNT: 34,
    DAG_WORKERS: 35, DAG_MAKE: 36, DAG_CRIT_LEN: 37, DAG_CRIT_CNT: 38, DAG_UTIL: 39,
    DAG_PRESET: 40, DAG_SEL: 41, DAG_SCALE: 42,
    MCP_CMDS: 43, MCP_CODE: 44, MCP_OP: 45, CLICKS: 46,
    CAM_TX: 47, CAM_TY: 48, CAM_TZ: 49,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic simulation snapshot across all 4 engines.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch studio tab (rail|lod|oklch|gantt or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set a studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "add_trauma", description: "Add camera shake trauma impulse in [0,1].", inputSchema: { type: "object", properties: { delta: { type: "number" } } } },
    { name: "set_scheme", description: "Select OKLCH harmony scheme (0..4).", inputSchema: { type: "object", properties: { scheme: { type: "number" } }, required: ["scheme"] } },
    { name: "set_cvd", description: "Select CVD simulation mode (0=Normal,1=Protan,2=Deutan,3=Tritan).", inputSchema: { type: "object", properties: { cvd: { type: "number" } }, required: ["cvd"] } },
    { name: "set_dag", description: "Select DAG preset (0..2) and/or worker lanes (1..6).", inputSchema: { type: "object", properties: { preset: { type: "number" }, workers: { type: "number" } } } },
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
  let ganttHits = [];

  function hexHash(h) {
    return "0x" + (h >>> 0).toString(16).padStart(8, "0");
  }
  function tel() {
    return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 64);
  }
  function setText(id, text) {
    const el = $(id);
    if (el) el.textContent = text;
  }
  function setVal(id, v) {
    const el = $(id);
    if (el && String(el.value) !== String(v)) el.value = v;
  }
  function toggleClass(id, cls, on) {
    const el = $(id);
    if (el && el.classList) el.classList.toggle(cls, Boolean(on));
  }
  function rgbCss(r, g, b, a) {
    const rr = Math.round(Math.max(0, Math.min(1, r)) * 255);
    const gg = Math.round(Math.max(0, Math.min(1, g)) * 255);
    const bb = Math.round(Math.max(0, Math.min(1, b)) * 255);
    return a === undefined ? `rgb(${rr},${gg},${bb})` : `rgba(${rr},${gg},${bb},${a})`;
  }
  function hexRgb(r, g, b) {
    const h = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0");
    return "#" + h(r) + h(g) + h(b);
  }

  function readCamera() {
    const t = tel();
    const ctrlBuf = new Float32Array(memory.buffer, wasm.get_cam_ctrl_ptr(), 24);
    const railBuf = new Float32Array(memory.buffer, wasm.get_cam_rail_ptr(), 96);
    const tgtBuf = new Float32Array(memory.buffer, wasm.get_cam_targets_ptr(), 96);
    const ctrl = [];
    for (let i = 0; i < 8; i++) ctrl.push([+ctrlBuf[i * 3].toFixed(2), +ctrlBuf[i * 3 + 1].toFixed(2), +ctrlBuf[i * 3 + 2].toFixed(2)]);
    const rail = [];
    for (let i = 0; i < 32; i++) rail.push([+railBuf[i * 3].toFixed(2), +railBuf[i * 3 + 1].toFixed(2), +railBuf[i * 3 + 2].toFixed(2)]);
    const targets = [];
    for (let i = 0; i < 12; i++) {
      const o = i * 8;
      targets.push({
        id: i,
        pos: [+tgtBuf[o].toFixed(2), +tgtBuf[o + 1].toFixed(2), +tgtBuf[o + 2].toFixed(2)],
        r: +tgtBuf[o + 3].toFixed(2),
        ndc: [+tgtBuf[o + 4].toFixed(3), +tgtBuf[o + 5].toFixed(3)],
        depth: +tgtBuf[o + 6].toFixed(2),
        status: tgtBuf[o + 7] === 1 ? "visible" : tgtBuf[o + 7] === 2 ? "clipped" : "culled",
      });
    }
    return {
      t: +t[TEL.CAM_T].toFixed(4),
      trauma: +t[TEL.CAM_TRAUMA].toFixed(3),
      shake: +(t[TEL.CAM_TRAUMA] * t[TEL.CAM_TRAUMA]).toFixed(3),
      fov: +t[TEL.CAM_FOV].toFixed(1),
      near: +t[TEL.CAM_NEAR].toFixed(1),
      far: +t[TEL.CAM_FAR].toFixed(1),
      amp: +t[TEL.CAM_AMP].toFixed(1),
      pos: [+t[TEL.CAM_PX].toFixed(2), +t[TEL.CAM_PY].toFixed(2), +t[TEL.CAM_PZ].toFixed(2)],
      target: [+t[TEL.CAM_TX].toFixed(2), +t[TEL.CAM_TY].toFixed(2), +t[TEL.CAM_TZ].toFixed(2)],
      shakeDeg: [+t[TEL.CAM_SX].toFixed(2), +t[TEL.CAM_SY].toFixed(2), +t[TEL.CAM_SR].toFixed(2)],
      visible: Math.round(t[TEL.CAM_VIS]),
      totalTargets: 12,
      ctrl,
      rail,
      targets,
    };
  }

  function readLod() {
    const t = tel();
    const profBuf = new Float32Array(memory.buffer, wasm.get_lod_prof_ptr(), 128);
    const thrBuf = new Float32Array(memory.buffer, wasm.get_lod_thr_ptr(), 12);
    const profile = [];
    for (let i = 0; i < 32; i++) {
      const o = i * 4;
      profile.push({ dist: +profBuf[o].toFixed(2), sse: +profBuf[o + 1].toFixed(2), lod: Math.round(profBuf[o + 2]), morph: +profBuf[o + 3].toFixed(3) });
    }
    const thresholds = [];
    for (let i = 0; i < 3; i++) {
      const o = i * 4;
      thresholds.push({ level: i, sseEnter: +thrBuf[o].toFixed(2), sseExit: +thrBuf[o + 1].toFixed(2), distEnter: +thrBuf[o + 2].toFixed(2), distExit: +thrBuf[o + 3].toFixed(2) });
    }
    return {
      dist: +t[TEL.LOD_DIST].toFixed(2),
      px: Math.round(t[TEL.LOD_PX]),
      band: +t[TEL.LOD_BAND].toFixed(3),
      morphWidth: +t[TEL.LOD_MORPH_W].toFixed(3),
      bias: +t[TEL.LOD_BIAS].toFixed(2),
      currentLod: Math.round(t[TEL.LOD_CUR]),
      morph: +t[TEL.LOD_MORPH].toFixed(3),
      sse: +t[TEL.LOD_SSE].toFixed(2),
      switches: Math.round(t[TEL.LOD_SW]),
      thresholds,
      profile,
    };
  }

  function readColor() {
    const t = tel();
    const meta = new Float32Array(memory.buffer, wasm.get_col_meta_ptr(), 12);
    const cnt = Math.round(t[TEL.COL_CNT]);
    const swBuf = new Float32Array(memory.buffer, wasm.get_col_swatch_ptr(), cnt * 12);
    const swatches = [];
    for (let i = 0; i < cnt; i++) {
      const o = i * 12;
      swatches.push({
        oklch: [+swBuf[o].toFixed(3), +swBuf[o + 1].toFixed(3), +swBuf[o + 2].toFixed(1)],
        rgb: [+swBuf[o + 3].toFixed(3), +swBuf[o + 4].toFixed(3), +swBuf[o + 5].toFixed(3)],
        hex: hexRgb(swBuf[o + 3], swBuf[o + 4], swBuf[o + 5]),
        cvdRgb: [+swBuf[o + 6].toFixed(3), +swBuf[o + 7].toFixed(3), +swBuf[o + 8].toFixed(3)],
        cvdHex: hexRgb(swBuf[o + 6], swBuf[o + 7], swBuf[o + 8]),
        contrastBg: +swBuf[o + 9].toFixed(2),
        contrastCvd: +swBuf[o + 10].toFixed(2),
        clipped: swBuf[o + 11] > 0.5,
      });
    }
    const scheme = Math.round(t[TEL.COL_SCHEME]);
    const cvd = Math.round(t[TEL.COL_CVD]);
    return {
      scheme,
      schemeName: SCHEMES[scheme] || "Triadic",
      cvd,
      cvdName: CVD_NAMES[cvd] || "Normal",
      base: [+t[TEL.COL_L].toFixed(3), +t[TEL.COL_C].toFixed(3), +t[TEL.COL_H].toFixed(1)],
      bgLightness: +t[TEL.COL_BG_L].toFixed(3),
      bgHex: hexRgb(meta[0], meta[1], meta[2]),
      bgCvdHex: hexRgb(meta[3], meta[4], meta[5]),
      passAA: Math.round(t[TEL.COL_AA]),
      minContrast: +t[TEL.COL_MIN_CR].toFixed(2),
      count: cnt,
      swatches,
    };
  }

  function readDag() {
    const t = tel();
    const preset = Math.round(t[TEL.DAG_PRESET]);
    const defBuf = new Uint32Array(memory.buffer, wasm.get_task_def_ptr(), 40);
    const outBuf = new Uint32Array(memory.buffer, wasm.get_task_out_ptr(), 100);
    const names = TASK_NAMES[preset] || TASK_NAMES[0];
    const tasks = [];
    for (let i = 0; i < 10; i++) {
      const d = i * 4;
      const o = i * 10;
      const deps = [];
      if (defBuf[d + 1] < 10) deps.push(defBuf[d + 1]);
      if (defBuf[d + 2] < 10) deps.push(defBuf[d + 2]);
      tasks.push({
        id: i,
        name: names[i],
        deps,
        dur: outBuf[o],
        est: outBuf[o + 1],
        eft: outBuf[o + 2],
        lst: outBuf[o + 3],
        lft: outBuf[o + 4],
        slack: outBuf[o + 5],
        critical: outBuf[o + 6] !== 0,
        lane: outBuf[o + 7],
        start: outBuf[o + 8],
        end: outBuf[o + 9],
      });
    }
    return {
      preset,
      presetName: DAG_PRESETS[preset] || "Frame Pipe",
      workers: Math.round(t[TEL.DAG_WORKERS]),
      scale: +t[TEL.DAG_SCALE].toFixed(2),
      makespan: Math.round(t[TEL.DAG_MAKE]),
      criticalLength: Math.round(t[TEL.DAG_CRIT_LEN]),
      criticalCount: Math.round(t[TEL.DAG_CRIT_CNT]),
      utilization: +t[TEL.DAG_UTIL].toFixed(3),
      selected: Math.round(t[TEL.DAG_SEL]),
      tasks,
    };
  }

  function buildSnapshot() {
    const t = tel();
    const mode = wasm.get_mode();
    return {
      studio: "cine_lod_studio",
      wasmBytes,
      imports: importCount,
      exports: exportCount,
      hash: hexHash(wasm.get_hash()),
      mode,
      modeName: MODES[mode],
      running: t[TEL.RUN] > 0.5,
      frame: Math.round(t[TEL.FRAME]),
      time: +t[TEL.TIME].toFixed(3),
      camera: readCamera(),
      lod: readLod(),
      color: readColor(),
      dag: readDag(),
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
    try {
      req = typeof input === "string" ? JSON.parse(input) : input;
    } catch (_) {
      const code = wasm.mcp_parse_buf(writeMcpBuf(raw));
      syncDom();
      return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error", wasmCode: code } };
    }
    const id = req && req.id !== undefined ? req.id : null;
    const method = req && typeof req.method === "string" ? req.method : "";
    const wasmCode = wasm.mcp_parse_buf(writeMcpBuf(raw));

    if (method === "initialize") {
      wasm.mcp_exec(1, 0, 0);
      syncDom();
      return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "cine_lod_studio", version: "1.0.0", wasmCode } } };
    }
    if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      syncDom();
      return { jsonrpc: "2.0", id, result: { tools: TOOLS, wasmCode } };
    }
    if (method === "tools/call") {
      const params = (req && req.params) || {};
      const name = String(params.name || "");
      const args = params.arguments || {};
      if (name === "set_param") {
        const pid = resolveParamId(args.id);
        const val = Number(args.value);
        const c = wasm.mcp_exec(3, pid >= 0 ? pid : 99, Number.isFinite(val) ? val : 0);
        syncDom();
        return c === 200
          ? { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } }
          : { jsonrpc: "2.0", id, error: { code: -32602, message: "Unknown param", wasmCode: c } };
      }
      if (name === "set_mode") {
        const m = resolveMode(args.mode);
        if (m < 0) return { jsonrpc: "2.0", id, error: { code: -32602, message: "Invalid mode", wasmCode: 400 } };
        const c = wasm.mcp_exec(7, m, 0);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "add_trauma") {
        const c = wasm.mcp_exec(8, 0, Number.isFinite(Number(args.delta)) ? Number(args.delta) : 0.35);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "set_scheme") {
        wasm.color_set_scheme(Number(args.scheme) | 0);
        const c = wasm.mcp_exec(6, 0, 0);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "set_cvd") {
        wasm.color_set_cvd(Number(args.cvd) | 0);
        const c = wasm.mcp_exec(6, 0, 0);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "set_dag") {
        if (args.preset !== undefined) wasm.dag_set_preset(Number(args.preset) | 0);
        if (args.workers !== undefined) wasm.dag_set_workers(Number(args.workers) | 0);
        const c = wasm.mcp_exec(6, 0, 0);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "step") {
        const c = wasm.mcp_exec(4, 0, Number.isFinite(Number(args.dt)) ? Number(args.dt) : 0.05);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "reset") {
        const c = wasm.mcp_exec(5, 0, 0);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "get_state") {
        const c = wasm.mcp_exec(6, 0, 0);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      const c = wasm.mcp_exec(99, 0, 0);
      syncDom();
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
      wasm.set_param(pid, num);
      syncDom();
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
      if (a === "toggle_run") {
        wasm.set_running(tel()[TEL.RUN] > 0.5 ? 0 : 1); syncDom();
        return { ok: true, status: "OK", running: tel()[TEL.RUN] > 0.5 };
      }
      if (a === "step") {
        wasm.step_studio(Number.isFinite(Number(payload)) ? Number(payload) : 0.05); syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "reset") {
        wasm.init_studio(42); syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "trauma" || a === "add_trauma") {
        const tr = wasm.cam_add_trauma(Number.isFinite(Number(payload)) ? Number(payload) : 0.35); syncDom();
        return { ok: true, status: "OK", trauma: +tr.toFixed(3), hash: hexHash(wasm.get_hash()) };
      }
      if (a === "lod_dist") {
        const l = wasm.lod_set_dist(Number(payload)); syncDom();
        return { ok: true, status: "OK", lod: l, hash: hexHash(wasm.get_hash()) };
      }
      if (a === "scheme" || a === "color_scheme") {
        const cnt = wasm.color_set_scheme(Number(payload) | 0); syncDom();
        return { ok: true, status: "OK", count: cnt, hash: hexHash(wasm.get_hash()) };
      }
      if (a === "cvd" || a === "color_cvd") {
        const c = wasm.color_set_cvd(Number(payload) | 0); syncDom();
        return { ok: true, status: "OK", cvd: c, hash: hexHash(wasm.get_hash()) };
      }
      if (a === "dag_preset") {
        const mk = wasm.dag_set_preset(Number(payload) | 0); syncDom();
        return { ok: true, status: "OK", makespan: mk, hash: hexHash(wasm.get_hash()) };
      }
      if (a === "dag_workers") {
        const mk = wasm.dag_set_workers(Number(payload) | 0); syncDom();
        return { ok: true, status: "OK", makespan: mk, hash: hexHash(wasm.get_hash()) };
      }
      if (a === "dag_select") {
        wasm.set_param(20, Number(payload) | 0); syncDom();
        return { ok: true, status: "OK", selected: Number(payload) | 0 };
      }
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

  function syncDom() {
    if (!wasm || typeof document === "undefined") return;
    const t = tel();
    const mode = wasm.get_mode();
    setText("b-hash", hexHash(wasm.get_hash()));
    setText("btn-run", t[TEL.RUN] > 0.5 ? "Pause" : "Run");
    setText("ctl-title", MODE_TITLES[mode]);
    setText("ctl-sub", `mode=${MODES[mode]}`);
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      toggleClass(`grp-${i}`, "hidden", i !== mode);
    }

    setText("k0-v", `${Math.round(t[TEL.CAM_VIS])} / 12`);
    setText("k1-v", `${t[TEL.CAM_TRAUMA].toFixed(2)} / ${(t[TEL.CAM_TRAUMA] ** 2).toFixed(2)}`);
    setText("k2-v", `LOD${Math.round(t[TEL.LOD_CUR])} · m=${t[TEL.LOD_MORPH].toFixed(2)}`);
    setText("k3-v", `${Math.round(t[TEL.DAG_MAKE])}t (${Math.round(t[TEL.DAG_WORKERS])}w)`);

    setText("v-cam-t", t[TEL.CAM_T].toFixed(2)); setVal("ctl-cam-t", t[TEL.CAM_T].toFixed(3));
    setText("v-cam-tr", t[TEL.CAM_TRAUMA].toFixed(2)); setVal("ctl-cam-tr", t[TEL.CAM_TRAUMA].toFixed(2));
    setText("v-cam-fov", String(Math.round(t[TEL.CAM_FOV]))); setVal("ctl-cam-fov", Math.round(t[TEL.CAM_FOV]));
    setText("v-cam-amp", t[TEL.CAM_AMP].toFixed(1)); setVal("ctl-cam-amp", t[TEL.CAM_AMP].toFixed(1));
    setText("v-cam-far", String(Math.round(t[TEL.CAM_FAR]))); setVal("ctl-cam-far", Math.round(t[TEL.CAM_FAR]));

    setText("v-lod-d", t[TEL.LOD_DIST].toFixed(1)); setVal("ctl-lod-d", t[TEL.LOD_DIST].toFixed(1));
    setText("v-lod-band", t[TEL.LOD_BAND].toFixed(2)); setVal("ctl-lod-band", t[TEL.LOD_BAND].toFixed(2));
    setText("v-lod-mw", t[TEL.LOD_MORPH_W].toFixed(2)); setVal("ctl-lod-mw", t[TEL.LOD_MORPH_W].toFixed(2));
    setText("v-lod-bias", t[TEL.LOD_BIAS].toFixed(2)); setVal("ctl-lod-bias", t[TEL.LOD_BIAS].toFixed(2));
    setText("v-lod-px", String(Math.round(t[TEL.LOD_PX]))); setVal("ctl-lod-px", Math.round(t[TEL.LOD_PX]));

    const sch = Math.round(t[TEL.COL_SCHEME]);
    const cvd = Math.round(t[TEL.COL_CVD]);
    for (let i = 0; i < 5; i++) toggleClass(`btn-sch-${i}`, "active", i === sch);
    for (let i = 0; i < 4; i++) toggleClass(`btn-cvd-${i}`, "active", i === cvd);
    setText("v-col-h", String(Math.round(t[TEL.COL_H]))); setVal("ctl-col-h", Math.round(t[TEL.COL_H]));
    setText("v-col-l", t[TEL.COL_L].toFixed(2)); setVal("ctl-col-l", t[TEL.COL_L].toFixed(2));
    setText("v-col-c", t[TEL.COL_C].toFixed(3)); setVal("ctl-col-c", t[TEL.COL_C].toFixed(3));
    setText("v-col-bg", t[TEL.COL_BG_L].toFixed(2)); setVal("ctl-col-bg", t[TEL.COL_BG_L].toFixed(2));

    const dp = Math.round(t[TEL.DAG_PRESET]);
    for (let i = 0; i < 3; i++) toggleClass(`btn-dp-${i}`, "active", i === dp);
    setText("v-dag-w", String(Math.round(t[TEL.DAG_WORKERS]))); setVal("ctl-dag-w", Math.round(t[TEL.DAG_WORKERS]));
    setText("v-dag-sc", t[TEL.DAG_SCALE].toFixed(2)); setVal("ctl-dag-sc", t[TEL.DAG_SCALE].toFixed(1));
  }

  function resize() {
    if (!stage || typeof window === "undefined") return;
    const r = stage.parentElement.getBoundingClientRect();
    W = Math.max(360, Math.floor(r.width));
    H = Math.max(320, Math.floor(r.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    stage.width = Math.floor(W * dpr);
    stage.height = Math.floor(H * dpr);
  }

  function drawBg() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0c1320");
    g.addColorStop(1, "#070b12");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.045)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  }

  function drawCamera() {
    const cam = readCamera();
    const splitX = W * 0.56;
    const cx = splitX * 0.5;
    const cy = H * 0.52;
    const sc = Math.min(splitX, H) / 36;
    const toMap = (x, z) => [cx + x * sc, cy + z * sc];

    ctx.save();
    ctx.strokeStyle = "rgba(82, 178, 207, 0.25)";
    ctx.lineWidth = 1;
    ctx.strokeRect(14, 56, splitX - 24, H - 84);

    // Rail curve
    ctx.strokeStyle = "rgba(82, 178, 207, 0.72)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    cam.rail.forEach((p, i) => {
      const [x, y] = toMap(p[0], p[2]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();

    // Control points
    for (const p of cam.ctrl) {
      const [x, y] = toMap(p[0], p[2]);
      ctx.fillStyle = "#132333";
      ctx.strokeStyle = "#52b2cf";
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // Frustum cone (top-down)
    const [mx, my] = toMap(cam.pos[0], cam.pos[2]);
    const dx = cam.target[0] - cam.pos[0];
    const dz = cam.target[2] - cam.pos[2];
    const baseAng = Math.atan2(dz, dx) + (cam.shakeDeg[1] * Math.PI) / 180;
    const halfFov = ((cam.fov * 1.6 * 0.5) * Math.PI) / 180;
    const nearR = cam.near * sc;
    const farR = Math.min(cam.far, 28) * sc;
    ctx.fillStyle = "rgba(82, 178, 207, 0.10)";
    ctx.strokeStyle = "rgba(94, 199, 157, 0.65)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(mx + Math.cos(baseAng - halfFov) * nearR, my + Math.sin(baseAng - halfFov) * nearR);
    ctx.lineTo(mx + Math.cos(baseAng - halfFov) * farR, my + Math.sin(baseAng - halfFov) * farR);
    ctx.lineTo(mx + Math.cos(baseAng + halfFov) * farR, my + Math.sin(baseAng + halfFov) * farR);
    ctx.lineTo(mx + Math.cos(baseAng + halfFov) * nearR, my + Math.sin(baseAng + halfFov) * nearR);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Targets
    for (const tg of cam.targets) {
      const [x, y] = toMap(tg.pos[0], tg.pos[2]);
      const col = tg.status === "visible" ? "#5ec79d" : tg.status === "clipped" ? "#d96c7b" : "#587082";
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(x, y, 3.5 + tg.r * 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "#e8f1f6";
    ctx.beginPath(); ctx.arc(mx, my, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#52b2cf"; ctx.lineWidth = 2; ctx.stroke();

    // Perspective viewport preview (right)
    const vx = splitX + 6;
    const vy = 56;
    const vw = W - vx - 14;
    const vh = H - 150;
    ctx.fillStyle = "#080e18";
    ctx.fillRect(vx, vy, vw, vh);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.28)";
    ctx.strokeRect(vx, vy, vw, vh);
    ctx.save();
    ctx.beginPath(); ctx.rect(vx, vy, vw, vh); ctx.clip();
    const horizon = vy + vh * 0.5 + cam.shakeDeg[0] * 3.5;
    ctx.strokeStyle = "rgba(82, 178, 207, 0.24)";
    ctx.beginPath(); ctx.moveTo(vx, horizon); ctx.lineTo(vx + vw, horizon); ctx.stroke();
    for (const tg of cam.targets) {
      if (tg.status !== "visible") continue;
      const sx = vx + (tg.ndc[0] * 0.5 + 0.5) * vw;
      const sy = vy + (0.5 - tg.ndc[1] * 0.5) * vh;
      const rad = Math.max(4, Math.min(34, (tg.r * vh * 0.45) / Math.max(2, tg.depth)));
      ctx.fillStyle = "rgba(94, 199, 157, 0.26)";
      ctx.strokeStyle = "#5ec79d";
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#e8f1f6";
      ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(`#${tg.id}`, sx - 6, sy + 3);
    }
    ctx.restore();

    // Trauma^2 meter
    const my2 = vy + vh + 14;
    ctx.fillStyle = "#0c1320";
    ctx.fillRect(vx, my2, vw, 44);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.16)";
    ctx.strokeRect(vx, my2, vw, 44);
    ctx.fillStyle = "#d99b52";
    ctx.fillRect(vx + 10, my2 + 24, (vw - 20) * cam.trauma, 6);
    ctx.fillStyle = "#52b2cf";
    ctx.fillRect(vx + 10, my2 + 33, (vw - 20) * cam.shake, 6);
    ctx.fillStyle = "#8ea7b8";
    ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`trauma=${cam.trauma.toFixed(2)}  trauma²=${cam.shake.toFixed(2)}  p/y/r=(${cam.shakeDeg.map((v) => v.toFixed(1)).join("°,")}°)`, vx + 10, my2 + 16);

    ctx.fillStyle = "#e8f1f6";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Catmull-Rom 3D Rail & Frustum  |  t=${cam.t.toFixed(3)}  pos=(${cam.pos.join(", ")})  vis=${cam.visible}/12`, 16, 30);
    ctx.fillStyle = "#8ea7b8";
    ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Mint = visible  ·  Rose = near/far clipped  ·  Slate = frustum culled  ·  FOV=${cam.fov}°`, 16, 46);
    ctx.restore();
  }

  function drawLod() {
    const lod = readLod();
    const px = 62, py = 72, pw = W - 260, ph = H - 148;
    ctx.fillStyle = "rgba(11, 16, 26, 0.85)";
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.22)";
    ctx.strokeRect(px, py, pw, ph);

    const maxSse = 42;
    const xOf = (d) => px + ((d - 2) / 62) * pw;
    const yOf = (s) => py + ph - Math.min(1, s / maxSse) * ph;

    // Hysteresis deadbands
    for (const th of lod.thresholds) {
      const y1 = yOf(th.sseExit), y2 = yOf(th.sseEnter);
      ctx.fillStyle = "rgba(217, 155, 82, 0.12)";
      ctx.fillRect(px, y1, pw, Math.max(2, y2 - y1));
      ctx.strokeStyle = "rgba(217, 155, 82, 0.45)";
      ctx.beginPath(); ctx.moveTo(px, yOf((th.sseEnter + th.sseExit) * 0.5)); ctx.lineTo(px + pw, yOf((th.sseEnter + th.sseExit) * 0.5)); ctx.stroke();
    }

    // Active LOD step band
    ctx.strokeStyle = "#9e86e8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    lod.profile.forEach((p, i) => {
      const x = xOf(p.dist);
      const y = py + ph - ((3 - p.lod) / 3) * (ph * 0.28) - 8;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Geomorph curve
    ctx.strokeStyle = "#5ec79d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    lod.profile.forEach((p, i) => {
      const x = xOf(p.dist);
      const y = py + ph - p.morph * (ph * 0.26) - 6;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // SSE curve
    ctx.strokeStyle = "#52b2cf";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    lod.profile.forEach((p, i) => {
      const x = xOf(p.dist), y = yOf(p.sse);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Probe marker
    const curX = xOf(lod.dist), curY = yOf(lod.sse);
    ctx.strokeStyle = "rgba(232, 241, 246, 0.4)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(curX, py); ctx.lineTo(curX, py + ph); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#e8f1f6";
    ctx.beginPath(); ctx.arc(curX, curY, 6, 0, Math.PI * 2); ctx.fill();

    // Mesh density morph preview card
    const rx = px + pw + 18, ry = py, rw = 166, rh = 200;
    ctx.fillStyle = "rgba(11, 16, 26, 0.9)";
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.25)";
    ctx.strokeRect(rx, ry, rw, rh);
    const segs = [24, 14, 8, 5][lod.currentLod];
    const nextSegs = [14, 8, 5, 5][lod.currentLod];
    const effSegs = Math.max(4, Math.round(segs + (nextSegs - segs) * lod.morph));
    const cx = rx + rw * 0.5, cy = ry + 92, rr = 58;
    ctx.strokeStyle = LANE_COLORS[lod.currentLod];
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i <= effSegs; i++) {
      const a = (i / effSegs) * Math.PI * 2;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    for (let i = 0; i < effSegs; i++) {
      const a = (i / effSegs) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); ctx.stroke();
    }
    ctx.fillStyle = "#e8f1f6";
    ctx.font = "bold 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`LOD ${lod.currentLod}  (${effSegs} seg)`, rx + 18, ry + 174);
    ctx.fillStyle = "#5ec79d";
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`geomorph t = ${lod.morph.toFixed(2)}`, rx + 18, ry + 190);

    ctx.fillStyle = "#e8f1f6";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`LOD Screen-Space Error & Geomorph  |  dist=${lod.dist}m  sse=${lod.sse.toFixed(1)}px  LOD${lod.currentLod}  switches=${lod.switches}`, 16, 30);
    ctx.fillStyle = "#8ea7b8";
    ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Cyan = SSE px  ·  Amber bands = hysteresis ±${Math.round(lod.band * 100)}%  ·  Mint = geomorph t ∈ [0,1]  ·  Violet = LOD step`, 16, 48);
  }

  function drawColor() {
    const col = readColor();
    const wx = 148, wy = H * 0.52, wr = Math.min(115, H * 0.25);

    // Hue ring
    for (let a = 0; a < 360; a += 6) {
      ctx.strokeStyle = `hsl(${a}, 70%, 58%)`;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(wx, wy, wr, ((a - 90) * Math.PI) / 180, ((a - 83) * Math.PI) / 180);
      ctx.stroke();
    }
    ctx.fillStyle = col.bgHex;
    ctx.beginPath(); ctx.arc(wx, wy, wr - 16, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(140,205,225,0.22)"; ctx.lineWidth = 1; ctx.stroke();

    // Harmony markers
    for (const sw of col.swatches) {
      const a = ((sw.oklch[2] - 90) * Math.PI) / 180;
      const mx = wx + Math.cos(a) * wr;
      const my = wy + Math.sin(a) * wr;
      ctx.strokeStyle = "rgba(232,241,246,0.45)";
      ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(mx, my); ctx.stroke();
      ctx.fillStyle = sw.hex;
      ctx.strokeStyle = "#070a10"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(mx, my, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = "#e8f1f6";
    ctx.font = "bold 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(col.schemeName, wx - 42, wy + 4);

    // Swatch cards (original vs CVD)
    const sx0 = 308, sy0 = 76, gap = 12;
    const cw = Math.max(96, (W - sx0 - 22 - gap * (col.count - 1)) / col.count);
    col.swatches.forEach((sw, i) => {
      const x = sx0 + i * (cw + gap);
      const y = sy0;
      ctx.fillStyle = "rgba(11, 16, 26, 0.9)";
      ctx.fillRect(x, y, cw, H - 140);
      ctx.strokeStyle = "rgba(140, 205, 225, 0.22)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, cw, H - 140);

      // Original swatch
      ctx.fillStyle = sw.hex;
      ctx.fillRect(x + 6, y + 6, cw - 12, 118);
      ctx.fillStyle = col.bgHex;
      ctx.fillRect(x + 12, y + 92, cw - 24, 24);
      ctx.fillStyle = sw.hex;
      ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(`Aa ${sw.contrastBg}:1`, x + 18, y + 108);

      // CVD swatch
      ctx.fillStyle = sw.cvdHex;
      ctx.fillRect(x + 6, y + 136, cw - 12, 118);
      ctx.fillStyle = col.bgCvdHex;
      ctx.fillRect(x + 12, y + 222, cw - 24, 24);
      ctx.fillStyle = sw.cvdHex;
      ctx.fillText(`CVD ${sw.contrastCvd}:1`, x + 16, y + 238);

      const grade = sw.contrastBg >= 7 ? "AAA" : sw.contrastBg >= 4.5 ? "AA" : sw.contrastBg >= 3 ? "AA+" : "FAIL";
      ctx.fillStyle = sw.contrastBg >= 4.5 ? "#5ec79d" : "#d96c7b";
      ctx.fillText(grade, x + 10, y + 278);
      ctx.fillStyle = "#e8f1f6";
      ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(sw.hex, x + 10, y + 298);
      ctx.fillStyle = "#8ea7b8";
      ctx.fillText(`L${sw.oklch[0].toFixed(2)} C${sw.oklch[1].toFixed(2)}`, x + 10, y + 316);
      ctx.fillText(`H${Math.round(sw.oklch[2])}°${sw.clipped ? " clip" : ""}`, x + 10, y + 334);
    });

    ctx.fillStyle = "#e8f1f6";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`OKLCH Harmony & CVD Lab  |  ${col.schemeName} (${col.count})  CVD=${col.cvdName}  AA=${col.passAA}/${col.count}  min=${col.minContrast}:1`, 16, 30);
    ctx.fillStyle = "#8ea7b8";
    ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Top = sRGB output vs BG ${col.bgHex}  ·  Bottom = simulated ${col.cvdName} vision  ·  WCAG 2.1 contrast`, 16, 48);
  }

  function drawDag() {
    const dag = readDag();
    ganttHits = [];
    const px = 86, py = 74, pw = W - 116, laneH = Math.min(58, (H - 196) / Math.max(1, dag.workers));
    const maxT = Math.max(1, dag.makespan);
    const xOf = (t) => px + (t / maxT) * pw;

    // Grid & ticks
    for (let t = 0; t <= maxT; t += Math.max(1, Math.ceil(maxT / 12))) {
      const x = xOf(t);
      ctx.strokeStyle = "rgba(140, 205, 225, 0.10)";
      ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x, py + dag.workers * laneH); ctx.stroke();
      ctx.fillStyle = "#587082";
      ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(`${t}t`, x - 6, py - 8);
    }

    // Lanes
    for (let w = 0; w < dag.workers; w++) {
      const y = py + w * laneH;
      ctx.fillStyle = w % 2 === 0 ? "rgba(15, 22, 34, 0.65)" : "rgba(11, 16, 26, 0.55)";
      ctx.fillRect(px, y, pw, laneH - 4);
      ctx.strokeStyle = "rgba(140, 205, 225, 0.12)";
      ctx.strokeRect(px, y, pw, laneH - 4);
      ctx.fillStyle = "#8ea7b8";
      ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(`W${w}`, 32, y + laneH * 0.5 + 3);
    }

    // Critical path line
    ctx.strokeStyle = "rgba(217, 108, 123, 0.38)";
    ctx.lineWidth = 1.6;
    for (const tk of dag.tasks) {
      for (const dep of tk.deps) {
        const p = dag.tasks[dep];
        const x1 = xOf(p.end), y1 = py + p.lane * laneH + (laneH - 4) * 0.5;
        const x2 = xOf(tk.start), y2 = py + tk.lane * laneH + (laneH - 4) * 0.5;
        ctx.strokeStyle = tk.critical && p.critical ? "rgba(217, 108, 123, 0.72)" : "rgba(140, 205, 225, 0.18)";
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.bezierCurveTo((x1 + x2) * 0.5, y1, (x1 + x2) * 0.5, y2, x2, y2);
        ctx.stroke();
      }
    }

    // Task bars
    for (const tk of dag.tasks) {
      const x = xOf(tk.start);
      const w = Math.max(22, xOf(tk.end) - x);
      const y = py + tk.lane * laneH + 7;
      const h = laneH - 18;
      const isSel = tk.id === dag.selected;
      ctx.fillStyle = tk.critical ? "rgba(217, 108, 123, 0.34)" : "rgba(82, 178, 207, 0.28)";
      ctx.strokeStyle = isSel ? "#e8f1f6" : tk.critical ? "#d96c7b" : LANE_COLORS[tk.lane % LANE_COLORS.length];
      ctx.lineWidth = isSel ? 2.4 : 1.6;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = "#e8f1f6";
      ctx.font = "bold 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(`${tk.name}`, x + 6, y + h * 0.5 + 3);
      ganttHits.push({ id: tk.id, x, y, w, h });
    }

    // Selected task detail card
    const sel = dag.tasks[dag.selected] || dag.tasks[0];
    const dy = H - 86;
    ctx.fillStyle = "rgba(11, 16, 26, 0.9)";
    ctx.fillRect(18, dy, W - 36, 48);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.22)";
    ctx.strokeRect(18, dy, W - 36, 48);
    ctx.fillStyle = sel.critical ? "#d96c7b" : "#5ec79d";
    ctx.font = "bold 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`#${sel.id} ${sel.name}  [${sel.critical ? "CRITICAL" : "SLACK=" + sel.slack + "t"}]`, 32, dy + 20);
    ctx.fillStyle = "#8ea7b8";
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`dur=${sel.dur}t  EST=${sel.est}  EFT=${sel.eft}  LST=${sel.lst}  LFT=${sel.lft}  lane=W${sel.lane} [${sel.start}..${sel.end}]  deps=[${sel.deps.join(",")}]`, 32, dy + 38);

    ctx.fillStyle = "#e8f1f6";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`DAG Task Scheduler & Gantt  |  ${dag.presetName}  workers=${dag.workers}  makespan=${dag.makespan}t  crit=${dag.criticalLength}t (${dag.criticalCount})  util=${(dag.utilization * 100).toFixed(1)}%`, 16, 30);
    ctx.fillStyle = "#8ea7b8";
    ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Rose = zero-slack critical path  ·  Click any bar to inspect EST/EFT/LST/LFT`, 16, 48);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawCamera();
    else if (mode === 1) drawLod();
    else if (mode === 2) drawColor();
    else drawDag();
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "rgba(142, 167, 184, 0.80)";
    ctx.fillText(`mode=${MODES[mode]}  hash=${hexHash(wasm.get_hash())}`, 14, H - 12);
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    window.addEventListener("resize", resize);
    for (let i = 0; i < 4; i++) $(`mode-${i}`).addEventListener("click", () => api.dispatch("mode", i));
    $("btn-run").addEventListener("click", () => api.dispatch("toggle_run"));
    $("btn-step").addEventListener("click", () => api.dispatch("step", 0.08));
    $("btn-reset").addEventListener("click", () => api.dispatch("reset"));

    $("btn-impulse").addEventListener("click", () => api.dispatch("trauma", 0.35));
    $("btn-calm").addEventListener("click", () => api.setParam("trauma", 0));

    const bind = (id, key) => $(id).addEventListener("input", (e) => api.setParam(key, Number(e.target.value)));
    bind("ctl-cam-t", "cam_t"); bind("ctl-cam-tr", "trauma"); bind("ctl-cam-fov", "fov");
    bind("ctl-cam-amp", "shake_amp"); bind("ctl-cam-far", "far");
    bind("ctl-lod-d", "lod_dist"); bind("ctl-lod-band", "lod_band"); bind("ctl-lod-mw", "lod_morph_w");
    bind("ctl-lod-bias", "lod_bias"); bind("ctl-lod-px", "lod_px");
    bind("ctl-col-h", "hue"); bind("ctl-col-l", "lightness"); bind("ctl-col-c", "chroma"); bind("ctl-col-bg", "bg_l");
    bind("ctl-dag-w", "workers"); bind("ctl-dag-sc", "dag_scale");

    for (let i = 0; i < 5; i++) $(`btn-sch-${i}`).addEventListener("click", () => api.dispatch("scheme", i));
    for (let i = 0; i < 4; i++) $(`btn-cvd-${i}`).addEventListener("click", () => api.dispatch("cvd", i));
    for (let i = 0; i < 3; i++) $(`btn-dp-${i}`).addEventListener("click", () => api.dispatch("dag_preset", i));

    $("mcp-send").addEventListener("click", () => api.callMcp($("mcp-in").value));
    $("mcp-init").addEventListener("click", () => api.callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
    $("mcp-list").addEventListener("click", () => api.callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));

    stage.addEventListener("pointerdown", (e) => {
      if (!wasm || wasm.get_mode() !== 3) return;
      const r = stage.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      for (const h of ganttHits) {
        if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) { api.dispatch("dag_select", h.id); return; }
      }
    });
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
      const resp = await fetch("cine_lod_studio.wasm");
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
