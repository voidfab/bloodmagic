(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["sky", "decal", "cmd", "dag"];
  const MODE_LABELS = ["Sky Scattering", "Decal Projector", "Command Palette", "Undo Tree DAG"];
  const SKY_PRESETS = ["Twilight", "Noon", "Dusk", "Night"];
  const SURF_NAMES = ["Curved Arch", "Planar Wall", "Sphere Dome"];
  const DAG_OPS = ["Init", "Sky", "Decal", "Cmd", "Edit", "Fork", "Ckpt"];
  const LANE_COLORS = ["#52b2cf", "#5ec79d", "#d99b52", "#9e86e8", "#d96c7b", "#6ecde6"];

  const PARAM_IDS = {
    sky_preset: 0, preset: 0,
    sun_elev: 1, elev: 1, elevation: 1,
    turbidity: 2, turb: 2,
    ozone: 3,
    exposure: 4, exp: 4,
    decal_surf: 5, surf: 5, surface: 5,
    decal_yaw: 6, yaw: 6,
    decal_pitch: 7, pitch: 7,
    decal_feather: 8, feather: 8,
    decal_nfade: 9, nfade: 9,
    decal_scale: 10, scale: 10,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    SKY_PRESET: 4, SKY_ELEV: 5, SKY_TURB: 6, SKY_OZONE: 7, SKY_EXP: 8,
    SKY_TR: 9, SKY_TG: 10, SKY_TB: 11,
    SKY_ZR: 12, SKY_ZG: 13, SKY_ZB: 14,
    SKY_HR: 15, SKY_HG: 16, SKY_HB: 17,
    DEC_SURF: 18, DEC_YAW: 19, DEC_PITCH: 20, DEC_FEATHER: 21, DEC_NFADE: 22, DEC_SCALE: 23,
    DEC_HITS: 24, DEC_COV: 25, DEC_MEAN_W: 26, DEC_CU: 27, DEC_CV: 28, DEC_CE: 29, DEC_CN: 30, DEC_CA: 31,
    CMD_QLEN: 32, CMD_MATCHES: 33, CMD_BEST: 34, CMD_BEST_SCORE: 35, CMD_LAST_EXEC: 36, CMD_EXEC_CNT: 37,
    DAG_CNT: 38, DAG_EDGES: 39, DAG_CURSOR: 40, DAG_BRANCHES: 41, DAG_CKPTS: 42,
    MCP_CMDS: 43, MCP_CODE: 44, MCP_OP: 45, CLICKS: 46,
  };

  let wasm = null;
  let memory = null;
  let wasmBytes = 0;
  let importCount = 0;
  let exportCount = 0;
  let SKY_BANDS = 16;
  let DECAL_RES = 8;
  let CMD_COUNT = 16;
  let W = 960;
  let H = 600;
  let dpr = 1;
  let lastTs = 0;
  let dagNodeHits = [];
  let cmdRowHits = [];
  let currentQuery = "";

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

  function readCmdText(cmdId) {
    const bytes = new Uint8Array(memory.buffer, wasm.get_cmd_texts_ptr() + cmdId * 24, 24);
    let s = "";
    for (let i = 0; i < 24 && bytes[i] !== 0; i++) s += String.fromCharCode(bytes[i]);
    return s;
  }

  function readCmdResults() {
    const order = new Uint32Array(memory.buffer, wasm.get_cmd_order_ptr(), CMD_COUNT);
    const scores = new Int32Array(memory.buffer, wasm.get_cmd_scores_ptr(), CMD_COUNT);
    const mru = new Uint32Array(memory.buffer, wasm.get_cmd_mru_ptr(), CMD_COUNT);
    const flags = new Uint32Array(memory.buffer, wasm.get_cmd_flags_ptr(), CMD_COUNT);
    const bound = new Uint32Array(memory.buffer, wasm.get_cmd_bound_ptr(), CMD_COUNT);
    const camel = new Uint32Array(memory.buffer, wasm.get_cmd_camel_ptr(), CMD_COUNT);
    const mlens = new Uint32Array(memory.buffer, wasm.get_cmd_matchlen_ptr(), CMD_COUNT);
    const posBuf = new Uint8Array(memory.buffer, wasm.get_cmd_pos_ptr(), CMD_COUNT * 16);
    const out = [];
    for (let r = 0; r < CMD_COUNT; r++) {
      const id = order[r];
      const sc = scores[id];
      if (sc < 0) continue;
      const positions = [];
      const ml = mlens[id];
      for (let k = 0; k < ml; k++) positions.push(posBuf[id * 16 + k]);
      out.push({
        id,
        label: readCmdText(id),
        score: sc,
        mru: mru[id],
        mask: flags[id],
        boundaryHits: bound[id],
        camelHits: camel[id],
        positions,
      });
    }
    return out;
  }

  function readDag() {
    const cnt = wasm.get_dag_count();
    const ecnt = wasm.get_dag_edge_count();
    const nbuf = new Uint32Array(memory.buffer, wasm.get_dag_nodes_ptr(), cnt * 8);
    const ebuf = new Uint32Array(memory.buffer, wasm.get_dag_edges_ptr(), ecnt * 2);
    const nodes = [];
    for (let i = 0; i < cnt; i++) {
      const o = i * 8;
      nodes.push({
        id: i,
        parent: nbuf[o] === 999 ? null : nbuf[o],
        activeChild: nbuf[o + 1] === 999 ? null : nbuf[o + 1],
        depth: nbuf[o + 2],
        lane: nbuf[o + 3],
        checkpoint: nbuf[o + 4] !== 0,
        op: DAG_OPS[nbuf[o + 5]] || "Edit",
        seq: nbuf[o + 6],
        hash: hexHash(nbuf[o + 7]),
      });
    }
    const edges = [];
    for (let i = 0; i < ecnt; i++) {
      edges.push([ebuf[i * 2], ebuf[i * 2 + 1]]);
    }
    return { count: cnt, edgeCount: ecnt, cursor: wasm.get_dag_cursor(), nodes, edges };
  }

  function readSkyBands() {
    const buf = new Float32Array(memory.buffer, wasm.get_sky_ptr(), 80);
    const bands = [];
    for (let i = 0; i < SKY_BANDS; i++) {
      const o = i * 4;
      bands.push({
        r: Number(buf[o].toFixed(3)),
        g: Number(buf[o + 1].toFixed(3)),
        b: Number(buf[o + 2].toFixed(3)),
        transmittance: Number(buf[o + 3].toFixed(3)),
      });
    }
    return {
      bands,
      zenith: [buf[64], buf[65], buf[66]].map((v) => Number(v.toFixed(3))),
      horizon: [buf[67], buf[68], buf[69]].map((v) => Number(v.toFixed(3))),
      sunTransmittance: [buf[70], buf[71], buf[72]].map((v) => Number(v.toFixed(3))),
      opticalDepth: {
        rayleigh: Number(buf[73].toFixed(3)),
        mie: Number(buf[74].toFixed(3)),
        ozone: Number(buf[75].toFixed(3)),
      },
      sunDir: [buf[76], buf[77], buf[78]].map((v) => Number(v.toFixed(3))),
    };
  }

  function readDecalSamples() {
    const total = DECAL_RES * DECAL_RES;
    const buf = new Float32Array(memory.buffer, wasm.get_decal_ptr(), total * 6);
    const samples = [];
    for (let i = 0; i < total; i++) {
      const o = i * 6;
      samples.push({
        x: buf[o], y: buf[o + 1], z: buf[o + 2],
        u: Number(buf[o + 3].toFixed(3)),
        v: Number(buf[o + 4].toFixed(3)),
        w: Number(buf[o + 5].toFixed(3)),
      });
    }
    return samples;
  }

  function setQueryText(str) {
    currentQuery = String(str || "").slice(0, 32);
    const enc = new TextEncoder().encode(currentQuery);
    const n = Math.min(enc.length, 32);
    const dst = new Uint8Array(memory.buffer, wasm.get_cmd_query_ptr(), 32);
    dst.fill(0);
    dst.set(enc.subarray(0, n));
    return wasm.cmd_eval_query(n);
  }

  const TOOLS = [
    { name: "set_param", description: "Update param (sky_preset, sun_elev, turbidity, ozone, exposure, decal_surf, decal_yaw, decal_pitch, decal_feather, decal_nfade, decal_scale)", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "set_mode", description: "Switch mode (0..3 or sky/decal/cmd/dag)", inputSchema: { type: "object", properties: { mode: { type: ["number", "string"] } }, required: ["mode"] } },
    { name: "cmd_filter", description: "Run live fuzzy command palette query and return ranked matches with matched character positions", inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } },
    { name: "cmd_exec", description: "Execute a command id (0..15) and boost its MRU rank", inputSchema: { type: "object", properties: { id: { type: "number" } }, required: ["id"] } },
    { name: "dag_op", description: "Operate on undo/redo DAG tree (push, undo, redo, fork, switch, checkpoint)", inputSchema: { type: "object", properties: { op: { type: "string" }, nodeId: { type: "number" }, checkpoint: { type: "boolean" } }, required: ["op"] } },
    { name: "step", description: "Advance studio clock by dt seconds", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
    { name: "get_state", description: "Return deterministic snapshot of Sky, Decal, Command Palette, Undo DAG, and FNV-1a hash", inputSchema: { type: "object", properties: {} } },
    { name: "reset", description: "Reset studio to default seed", inputSchema: { type: "object", properties: {} } },
  ];

  function buildSnapshot() {
    const t = tel();
    const mode = wasm.get_mode();
    const sky = readSkyBands();
    const cmdResults = readCmdResults();
    const dag = readDag();
    return {
      studio: "atmos_cmd_studio",
      protocolVersion: "2024-11-05",
      imports: importCount,
      exports: exportCount,
      wasmBytes,
      mode,
      modeName: MODES[mode] || "sky",
      frame: Math.round(t[TEL.FRAME]),
      running: t[TEL.RUN] > 0.5,
      time: Number(t[TEL.TIME].toFixed(3)),
      hash: hexHash(wasm.get_hash()),
      sky: {
        preset: SKY_PRESETS[Math.round(t[TEL.SKY_PRESET]) % 4],
        elevation: Number(t[TEL.SKY_ELEV].toFixed(2)),
        turbidity: Number(t[TEL.SKY_TURB].toFixed(2)),
        ozone: Number(t[TEL.SKY_OZONE].toFixed(2)),
        exposure: Number(t[TEL.SKY_EXP].toFixed(2)),
        zenith: sky.zenith,
        horizon: sky.horizon,
        sunTransmittance: sky.sunTransmittance,
        opticalDepth: sky.opticalDepth,
        bandCount: SKY_BANDS,
        bandsSample: [sky.bands[0], sky.bands[7], sky.bands[15]],
      },
      decal: {
        surface: SURF_NAMES[Math.round(t[TEL.DEC_SURF]) % 3],
        yaw: Number(t[TEL.DEC_YAW].toFixed(2)),
        pitch: Number(t[TEL.DEC_PITCH].toFixed(2)),
        feather: Number(t[TEL.DEC_FEATHER].toFixed(2)),
        normalFade: Number(t[TEL.DEC_NFADE].toFixed(2)),
        scale: Number(t[TEL.DEC_SCALE].toFixed(2)),
        hits: Math.round(t[TEL.DEC_HITS]),
        coverage: Number(t[TEL.DEC_COV].toFixed(3)),
        meanWeight: Number(t[TEL.DEC_MEAN_W].toFixed(3)),
        centerUv: [Number(t[TEL.DEC_CU].toFixed(3)), Number(t[TEL.DEC_CV].toFixed(3))],
        centerEdge: Number(t[TEL.DEC_CE].toFixed(3)),
        centerNormalFade: Number(t[TEL.DEC_CN].toFixed(3)),
        centerAlpha: Number(t[TEL.DEC_CA].toFixed(3)),
      },
      cmd: {
        query: currentQuery,
        total: CMD_COUNT,
        matches: Math.round(t[TEL.CMD_MATCHES]),
        bestId: Math.round(t[TEL.CMD_BEST]),
        bestScore: Math.round(t[TEL.CMD_BEST_SCORE]),
        lastExecId: Math.round(t[TEL.CMD_LAST_EXEC]),
        execCount: Math.round(t[TEL.CMD_EXEC_CNT]),
        results: cmdResults.slice(0, 6),
      },
      dag,
      mcp: {
        cmds: Math.round(t[TEL.MCP_CMDS]),
        lastCode: Math.round(t[TEL.MCP_CODE]),
        lastOp: Math.round(t[TEL.MCP_OP]),
      },
    };
  }

  function resolveParamId(key) {
    if (typeof key === "number" && Number.isFinite(key)) return key | 0;
    const s = String(key || "").trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(PARAM_IDS, s) ? PARAM_IDS[s] : -1;
  }

  function resolveMode(m) {
    if (typeof m === "number" && Number.isFinite(m)) {
      const n = m | 0;
      return n >= 0 && n <= 3 ? n : -1;
    }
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
      return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "atmos_cmd_studio", version: "1.0.0", wasmCode } } };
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
      if (name === "cmd_filter") {
        setQueryText(args.query || "");
        const c = wasm.mcp_exec(6, 0, 0);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "cmd_exec") {
        const cid = Math.max(0, Math.min(CMD_COUNT - 1, Number(args.id) | 0));
        const c = wasm.mcp_exec(9, cid, 0);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "dag_op") {
        const op = String(args.op || "").toLowerCase();
        const actMap = { push: 0, undo: 1, redo: 2, fork: 3, switch: 4 };
        if (op === "checkpoint") {
          wasm.dag_checkpoint();
          const c = wasm.mcp_exec(6, 0, 0);
          syncDom();
          return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
        }
        const act = Object.prototype.hasOwnProperty.call(actMap, op) ? actMap[op] : 0;
        const val = op === "switch" ? Number(args.nodeId || 0) : (args.checkpoint ? 1 : 0);
        const c = wasm.mcp_exec(8, act, val);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "step") {
        const dt = Number(args.dt);
        const c = wasm.mcp_exec(4, 0, Number.isFinite(dt) ? dt : 0.05);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "reset") {
        currentQuery = "";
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
    snapshot() {
      return wasm ? buildSnapshot() : null;
    },
    listTools() {
      return TOOLS.slice();
    },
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
        wasm.set_mode(m);
        syncDom();
        return { ok: true, status: "OK", mode: m, modeName: MODES[m], hash: hexHash(wasm.get_hash()) };
      }
      if (a === "toggle_run") {
        wasm.set_running(tel()[TEL.RUN] > 0.5 ? 0 : 1);
        syncDom();
        return { ok: true, status: "OK", running: tel()[TEL.RUN] > 0.5 };
      }
      if (a === "sky_preset") {
        wasm.sky_set_preset(Number(payload) | 0);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "decal_surf") {
        wasm.decal_set_surface(Number(payload) | 0);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "cmd_filter" || a === "query") {
        const matches = setQueryText(payload);
        syncDom();
        return { ok: true, status: "OK", matches, query: currentQuery, hash: hexHash(wasm.get_hash()) };
      }
      if (a === "cmd_exec") {
        const cnt = wasm.cmd_execute(Number(payload) | 0);
        syncDom();
        return { ok: true, status: "OK", execCount: cnt, hash: hexHash(wasm.get_hash()) };
      }
      if (a === "dag_push") {
        const op = payload && payload.op !== undefined ? payload.op | 0 : 4;
        const ck = payload && payload.checkpoint ? 1 : 0;
        const nid = wasm.dag_push(op, ck);
        syncDom();
        return { ok: true, status: "OK", nodeId: nid, cursor: wasm.get_dag_cursor(), hash: hexHash(wasm.get_hash()) };
      }
      if (a === "dag_fork") {
        const op = payload && payload.op !== undefined ? payload.op | 0 : 5;
        const ck = payload && payload.checkpoint ? 1 : 0;
        const nid = wasm.dag_fork(op, ck);
        syncDom();
        return { ok: true, status: "OK", nodeId: nid, cursor: wasm.get_dag_cursor(), hash: hexHash(wasm.get_hash()) };
      }
      if (a === "dag_undo") {
        const cur = wasm.dag_undo();
        syncDom();
        return { ok: true, status: "OK", cursor: cur, hash: hexHash(wasm.get_hash()) };
      }
      if (a === "dag_redo") {
        const cur = wasm.dag_redo();
        syncDom();
        return { ok: true, status: "OK", cursor: cur, hash: hexHash(wasm.get_hash()) };
      }
      if (a === "dag_switch") {
        const cur = wasm.dag_switch(Number(payload) | 0);
        syncDom();
        return { ok: true, status: "OK", cursor: cur, hash: hexHash(wasm.get_hash()) };
      }
      if (a === "dag_checkpoint") {
        const ck = wasm.dag_checkpoint();
        syncDom();
        return { ok: true, status: "OK", checkpoints: ck, hash: hexHash(wasm.get_hash()) };
      }
      if (a === "step") {
        const dt = Number(payload && payload.dt !== undefined ? payload.dt : payload);
        wasm.mcp_exec(4, 0, Number.isFinite(dt) && dt > 0 ? dt : 0.05);
        syncDom();
        return { ok: true, status: "OK", frame: Math.round(tel()[TEL.FRAME]), hash: hexHash(wasm.get_hash()) };
      }
      if (a === "reset") {
        currentQuery = "";
        wasm.init_studio(35001);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "set_param" && payload) return api.setParam(payload.id, payload.value);
      return { ok: false, status: "ERR_UNKNOWN_ACTION", action };
    },
    callMcp(req) {
      if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "WASM not ready" } };
      const resp = handleMcp(req);
      const out = $("mcp-out");
      if (out) out.textContent = JSON.stringify(resp, null, 2);
      return resp;
    },
  };

  if (typeof window !== "undefined") window.__bloodmagic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = { api, attachWasm };

  function attachWasm(bytes) {
    wasmBytes = bytes.byteLength;
    const mod = new WebAssembly.Module(bytes);
    importCount = WebAssembly.Module.imports(mod).length;
    exportCount = WebAssembly.Module.exports(mod).length;
    const inst = new WebAssembly.Instance(mod, {});
    wasm = inst.exports;
    memory = wasm.memory;
    wasm.init_studio(35001);
    SKY_BANDS = wasm.get_sky_bands();
    DECAL_RES = wasm.get_decal_res();
    CMD_COUNT = wasm.get_cmd_count();
    currentQuery = "";
    return api;
  }

  function renderCmdListDom() {
    const list = $("cmd-list");
    if (!list || typeof document === "undefined") return;
    const items = readCmdResults();
    list.innerHTML = "";
    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "cmd-item";
      empty.textContent = "No matching commands";
      list.appendChild(empty);
      return;
    }
    for (const item of items) {
      const row = document.createElement("div");
      row.className = "cmd-item";
      const lbl = document.createElement("span");
      const posSet = new Set(item.positions);
      for (let i = 0; i < item.label.length; i++) {
        if (posSet.has(i)) {
          const sp = document.createElement("span");
          sp.className = "hit";
          sp.textContent = item.label[i];
          lbl.appendChild(sp);
        } else {
          lbl.appendChild(document.createTextNode(item.label[i]));
        }
      }
      const sc = document.createElement("span");
      sc.className = "sc";
      sc.textContent = `sc=${item.score} mru=${item.mru}`;
      row.appendChild(lbl);
      row.appendChild(sc);
      row.addEventListener("click", () => api.dispatch("cmd_exec", item.id));
      list.appendChild(row);
    }
  }

  function syncDom() {
    if (!wasm || typeof document === "undefined") return;
    const t = tel();
    const mode = wasm.get_mode();
    setText("b-hash", hexHash(wasm.get_hash()));
    setText("mode-badge", MODE_LABELS[mode] || MODE_LABELS[0]);
    setText("grp-label", MODE_LABELS[mode] || MODE_LABELS[0]);
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      toggleClass(`grp-${i}`, "active", i === mode);
      const tab = $(`mode-${i}`);
      if (tab && tab.setAttribute) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
    }
    const hints = [
      "Physical Rayleigh + Mie + Ozone sky scattering gradient and optical transmittance",
      "3D OBB decal projector mapped over Arch / Wall / Dome with hit UV & fade weights",
      "Subsequence fuzzy matching with word-boundary, camelCase, and MRU boosts",
      "Click any node on the canvas to jump branches; Push / Undo / Redo / Fork live",
    ];
    setText("stage-hint", hints[mode] || hints[0]);
    const running = t[TEL.RUN] > 0.5;
    setText("btn-run", running ? "Pause" : "Resume");
    toggleClass("btn-run", "active", running);

    const sp = Math.round(t[TEL.SKY_PRESET]) % 4;
    setText("val-sky-preset", SKY_PRESETS[sp]);
    for (let i = 0; i < 4; i++) toggleClass(`btn-sky-${i}`, "active", i === sp);
    setText("val-elev", t[TEL.SKY_ELEV].toFixed(1)); setVal("ctl-elev", t[TEL.SKY_ELEV]);
    setText("val-turb", t[TEL.SKY_TURB].toFixed(1)); setVal("ctl-turb", t[TEL.SKY_TURB]);
    setText("val-ozone", t[TEL.SKY_OZONE].toFixed(2)); setVal("ctl-ozone", t[TEL.SKY_OZONE]);
    setText("val-exp", t[TEL.SKY_EXP].toFixed(2)); setVal("ctl-exp", t[TEL.SKY_EXP]);

    const sf = Math.round(t[TEL.DEC_SURF]) % 3;
    setText("val-decal-surf", SURF_NAMES[sf]);
    for (let i = 0; i < 3; i++) toggleClass(`btn-surf-${i}`, "active", i === sf);
    setText("val-yaw", t[TEL.DEC_YAW].toFixed(2)); setVal("ctl-yaw", t[TEL.DEC_YAW]);
    setText("val-pitch", t[TEL.DEC_PITCH].toFixed(2)); setVal("ctl-pitch", t[TEL.DEC_PITCH]);
    setText("val-feather", t[TEL.DEC_FEATHER].toFixed(2)); setVal("ctl-feather", t[TEL.DEC_FEATHER]);
    setText("val-nfade", t[TEL.DEC_NFADE].toFixed(2)); setVal("ctl-nfade", t[TEL.DEC_NFADE]);
    setText("val-dscale", t[TEL.DEC_SCALE].toFixed(2)); setVal("ctl-dscale", t[TEL.DEC_SCALE]);

    setText("val-cmd-matches", `${Math.round(t[TEL.CMD_MATCHES])} / ${CMD_COUNT}`);
    setVal("ctl-cmd-q", currentQuery);
    renderCmdListDom();

    const cur = Math.round(t[TEL.DAG_CURSOR]);
    setText("val-dag-cur", `node #${cur}`);
    const dag = readDag();
    const curNode = dag.nodes[cur] || dag.nodes[0];
    setText(
      "dag-summary",
      `Nodes: ${dag.count}  Edges: ${dag.edgeCount}  Branches: ${Math.round(t[TEL.DAG_BRANCHES])}  Ckpts: ${Math.round(t[TEL.DAG_CKPTS])}\n` +
      `Cursor: #${cur} (${curNode.op}, lane ${curNode.lane}, depth ${curNode.depth})\n` +
      `Parent: ${curNode.parent === null ? "root" : "#" + curNode.parent}  ActiveChild: ${curNode.activeChild === null ? "leaf" : "#" + curNode.activeChild}\n` +
      `Snapshot: ${curNode.hash}`
    );

    if (mode === 0) {
      setText("mk-0", "Sun Elev"); setText("mv-0", `${t[TEL.SKY_ELEV].toFixed(1)}°`);
      setText("mk-1", "Transmittance"); setText("mv-1", `${t[TEL.SKY_TR].toFixed(2)}, ${t[TEL.SKY_TG].toFixed(2)}, ${t[TEL.SKY_TB].toFixed(2)}`);
      setText("mk-2", "Zenith RGB"); setText("mv-2", `${t[TEL.SKY_ZR].toFixed(2)}, ${t[TEL.SKY_ZG].toFixed(2)}, ${t[TEL.SKY_ZB].toFixed(2)}`);
      setText("mk-3", "Horizon RGB"); setText("mv-3", `${t[TEL.SKY_HR].toFixed(2)}, ${t[TEL.SKY_HG].toFixed(2)}, ${t[TEL.SKY_HB].toFixed(2)}`);
    } else if (mode === 1) {
      setText("mk-0", "Hits / 64"); setText("mv-0", `${Math.round(t[TEL.DEC_HITS])} (${(t[TEL.DEC_COV] * 100).toFixed(0)}%)`);
      setText("mk-1", "Center UV"); setText("mv-1", `${t[TEL.DEC_CU].toFixed(2)}, ${t[TEL.DEC_CV].toFixed(2)}`);
      setText("mk-2", "Edge / Norm"); setText("mv-2", `${t[TEL.DEC_CE].toFixed(2)} / ${t[TEL.DEC_CN].toFixed(2)}`);
      setText("mk-3", "Center Alpha"); setText("mv-3", t[TEL.DEC_CA].toFixed(3));
    } else if (mode === 2) {
      setText("mk-0", "Matches"); setText("mv-0", `${Math.round(t[TEL.CMD_MATCHES])} / ${CMD_COUNT}`);
      setText("mk-1", "Top Score"); setText("mv-1", `${Math.round(t[TEL.CMD_BEST_SCORE])}`);
      setText("mk-2", "Top Cmd"); setText("mv-2", readCmdText(Math.round(t[TEL.CMD_BEST])));
      setText("mk-3", "Exec Count"); setText("mv-3", `${Math.round(t[TEL.CMD_EXEC_CNT])}`);
    } else {
      setText("mk-0", "DAG Nodes"); setText("mv-0", `${dag.count}`);
      setText("mk-1", "Cursor"); setText("mv-1", `#${cur} (L${curNode.lane})`);
      setText("mk-2", "Branches"); setText("mv-2", `${Math.round(t[TEL.DAG_BRANCHES])}`);
      setText("mk-3", "Checkpoints"); setText("mv-3", `${Math.round(t[TEL.DAG_CKPTS])}`);
    }
  }

  function resize() {
    if (!stage || typeof window === "undefined") return;
    const rect = stage.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(320, Math.floor(rect.width));
    H = Math.max(240, Math.floor(rect.height));
    stage.width = Math.floor(W * dpr);
    stage.height = Math.floor(H * dpr);
  }

  function drawBg() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0b1220");
    g.addColorStop(1, "#06090f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.05)";
    ctx.lineWidth = 1;
    for (let x = 40; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 40; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  }

  function drawSky() {
    const t = tel();
    const sky = readSkyBands();
    const pad = 28;
    const skyW = W - pad * 2 - 220;
    const skyH = H - 108;
    const sx = pad;
    const sy = 50;

    // 16-band physical gradient (zenith top -> horizon bottom)
    const grad = ctx.createLinearGradient(0, sy, 0, sy + skyH);
    for (let i = 0; i < SKY_BANDS; i++) {
      const b = sky.bands[SKY_BANDS - 1 - i];
      grad.addColorStop(i / (SKY_BANDS - 1), rgbCss(b.r, b.g, b.b));
    }
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, skyW, skyH);

    // Solar disc positioned by elevation
    const elev = t[TEL.SKY_ELEV];
    const sunFrac = Math.max(-0.18, Math.min(1.0, elev / 90));
    const sunX = sx + skyW * 0.52 + Math.sin(t[TEL.TIME] * 0.35) * 18;
    const sunY = sy + skyH - sunFrac * skyH;
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, sy, skyW, skyH);
    ctx.clip();
    const tr = sky.sunTransmittance;
    const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 120);
    halo.addColorStop(0, rgbCss(Math.min(1, tr[0] * 1.15), Math.min(1, tr[1] * 1.12), Math.min(1, tr[2] * 1.05), 0.92));
    halo.addColorStop(0.25, rgbCss(tr[0], tr[1], tr[2], 0.35));
    halo.addColorStop(1, rgbCss(tr[0], tr[1], tr[2], 0));
    ctx.fillStyle = halo;
    ctx.fillRect(sx, sy, skyW, skyH);
    ctx.restore();

    ctx.strokeStyle = "rgba(140, 205, 225, 0.28)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(sx, sy, skyW, skyH);

    // Horizon ground silhouette line
    ctx.fillStyle = "rgba(7, 10, 16, 0.72)";
    ctx.fillRect(sx, sy + skyH, skyW, 24);
    ctx.strokeStyle = "#52b2cf";
    ctx.beginPath(); ctx.moveTo(sx, sy + skyH); ctx.lineTo(sx + skyW, sy + skyH); ctx.stroke();

    // Right panel: Transmittance & Optical Depth bars
    const px = sx + skyW + 18;
    const pw = W - px - pad;
    ctx.fillStyle = "rgba(11, 16, 26, 0.86)";
    ctx.fillRect(px, sy, pw, skyH + 24);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.18)";
    ctx.strokeRect(px, sy, pw, skyH + 24);

    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#e8f1f6";
    ctx.fillText("DIRECT TRANSMITTANCE", px + 14, sy + 24);
    const chNames = ["R 680nm", "G 550nm", "B 440nm"];
    const chCols = ["#e87b70", "#65cc9a", "#58b4e3"];
    for (let i = 0; i < 3; i++) {
      const y = sy + 42 + i * 32;
      ctx.fillStyle = "#8ea7b8";
      ctx.fillText(`${chNames[i]}  ${tr[i].toFixed(3)}`, px + 14, y);
      ctx.fillStyle = "rgba(6, 10, 16, 0.9)";
      ctx.fillRect(px + 14, y + 6, pw - 28, 10);
      ctx.fillStyle = chCols[i];
      ctx.fillRect(px + 14, y + 6, (pw - 28) * tr[i], 10);
    }

    ctx.fillStyle = "#e8f1f6";
    ctx.fillText("OPTICAL DEPTH (τ)", px + 14, sy + 162);
    const od = [
      ["Rayleigh", sky.opticalDepth.rayleigh, "#52b2cf"],
      ["Mie", sky.opticalDepth.mie, "#d99b52"],
      ["Ozone", sky.opticalDepth.ozone, "#9e86e8"],
    ];
    for (let i = 0; i < 3; i++) {
      const y = sy + 182 + i * 32;
      const frac = Math.min(1, od[i][1] / 3.0);
      ctx.fillStyle = "#8ea7b8";
      ctx.fillText(`${od[i][0].padEnd(8)} ${od[i][1].toFixed(3)}`, px + 14, y);
      ctx.fillStyle = "rgba(6, 10, 16, 0.9)";
      ctx.fillRect(px + 14, y + 6, pw - 28, 10);
      ctx.fillStyle = od[i][2];
      ctx.fillRect(px + 14, y + 6, (pw - 28) * frac, 10);
    }

    // Altitude band transmittance curve
    ctx.fillStyle = "#e8f1f6";
    ctx.fillText("VIEW T(θ) 0°→90°", px + 14, sy + 298);
    const gx = px + 14, gy = sy + 310, gw = pw - 28, gh = Math.max(48, skyH - 304);
    ctx.fillStyle = "rgba(6, 10, 16, 0.85)";
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "#5ec79d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < SKY_BANDS; i++) {
      const x = gx + (i / (SKY_BANDS - 1)) * gw;
      const y = gy + gh - sky.bands[i].transmittance * (gh - 8) - 4;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#e8f1f6";
    ctx.fillText(`Preset: ${SKY_PRESETS[Math.round(t[TEL.SKY_PRESET]) % 4]}  |  elev=${elev.toFixed(1)}°  turb=${t[TEL.SKY_TURB].toFixed(1)}  O₃=${t[TEL.SKY_OZONE].toFixed(2)}  exp=${t[TEL.SKY_EXP].toFixed(2)}`, sx, 30);
  }

  function proj3d(x, y, z, orbitYaw) {
    const cy = Math.cos(orbitYaw), sy = Math.sin(orbitYaw);
    const rx = x * cy - z * sy;
    const rz = x * sy + z * cy;
    const s = Math.min(W, H) * 0.255;
    const persp = 3.6 / (3.6 - rz);
    return [W * 0.50 + rx * s * persp, H * 0.51 - y * s * persp];
  }

  function drawDecal() {
    const t = tel();
    const samples = readDecalSamples();
    const meta = new Float32Array(memory.buffer, wasm.get_decal_meta_ptr(), 24);
    const orbit = 0.42 + Math.sin(t[TEL.TIME] * 0.35) * 0.14;

    // Draw target surface wireframe grid
    ctx.strokeStyle = "rgba(140, 205, 225, 0.22)";
    ctx.lineWidth = 1;
    for (let iy = 0; iy < DECAL_RES; iy++) {
      ctx.beginPath();
      for (let ix = 0; ix < DECAL_RES; ix++) {
        const s = samples[iy * DECAL_RES + ix];
        const p = proj3d(s.x, s.y, s.z, orbit);
        if (ix === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();
    }
    for (let ix = 0; ix < DECAL_RES; ix++) {
      ctx.beginPath();
      for (let iy = 0; iy < DECAL_RES; iy++) {
        const s = samples[iy * DECAL_RES + ix];
        const p = proj3d(s.x, s.y, s.z, orbit);
        if (iy === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();
    }

    // Draw projected OBB wireframe from basis vectors in meta
    const fx = meta[6], fy = meta[7], fz = meta[8];
    const rx = meta[9], ry = meta[10], rz = meta[11];
    const ux = meta[12], uy = meta[13], uz = meta[14];
    const scl = t[TEL.DEC_SCALE];
    const hx = scl * 0.68, hy = scl * 0.56;
    const orig = [-fx * 1.15, -fy * 1.15, -fz * 1.15];
    const corner = (sx, sy, sz) => [
      orig[0] + rx * sx + ux * sy + fx * sz,
      orig[1] + ry * sx + uy * sy + fy * sz,
      orig[2] + rz * sx + uz * sy + fz * sz,
    ];
    const cs = [
      corner(-hx, -hy, 0.25), corner(hx, -hy, 0.25), corner(hx, hy, 0.25), corner(-hx, hy, 0.25),
      corner(-hx, -hy, 1.55), corner(hx, -hy, 1.55), corner(hx, hy, 1.55), corner(-hx, hy, 1.55),
    ].map((c) => proj3d(c[0], c[1], c[2], orbit));
    const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
    ctx.save();
    ctx.strokeStyle = "#d99b52";
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const [a, b] of edges) { ctx.moveTo(cs[a][0], cs[a][1]); ctx.lineTo(cs[b][0], cs[b][1]); }
    ctx.stroke();
    ctx.restore();

    // Draw surface hit samples colored by UV and faded by exact WASM weight
    for (const s of samples) {
      const p = proj3d(s.x, s.y, s.z, orbit);
      if (s.w > 0.005) {
        const rr = Math.max(0, Math.min(1, s.u));
        const gg = Math.max(0, Math.min(1, s.v));
        const bb = 0.78;
        ctx.fillStyle = rgbCss(rr, gg, bb, 0.25 + s.w * 0.75);
        ctx.beginPath();
        ctx.arc(p[0], p[1], 4 + s.w * 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(232,241,246,${0.18 + s.w * 0.6})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.fillStyle = "rgba(88, 112, 130, 0.35)";
        ctx.beginPath(); ctx.arc(p[0], p[1], 2.2, 0, Math.PI * 2); ctx.fill();
      }
    }

    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#e8f1f6";
    ctx.fillText(`Surface: ${SURF_NAMES[Math.round(t[TEL.DEC_SURF]) % 3]}  |  hits=${Math.round(t[TEL.DEC_HITS])}/64 (${(t[TEL.DEC_COV] * 100).toFixed(0)}%)  centerUV=(${t[TEL.DEC_CU].toFixed(2)},${t[TEL.DEC_CV].toFixed(2)})  alpha=${t[TEL.DEC_CA].toFixed(3)}`, 18, 28);
    ctx.fillStyle = "#8ea7b8";
    ctx.fillText(`Amber dashed = 3D OBB projector  ·  UV-tinted discs = hit samples scaled by edge feather × normal fade`, 18, 48);
  }

  function drawCmd() {
    const items = readCmdResults();
    cmdRowHits = [];
    const pad = 26;
    const cw = W - pad * 2;
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#e8f1f6";
    ctx.fillText(`LIVE FUZZY PALETTE  |  query="${currentQuery}"  |  matches=${items.length} / ${CMD_COUNT}`, pad, 30);

    const topY = 52;
    const rowH = Math.min(31, (H - 86) / Math.max(1, CMD_COUNT));
    const maxScore = items.length ? Math.max(40, items[0].score) : 40;

    for (let r = 0; r < items.length; r++) {
      const it = items[r];
      const y = topY + r * rowH;
      const isTop = r === 0;
      ctx.fillStyle = isTop ? "rgba(82, 178, 207, 0.22)" : (r % 2 === 0 ? "rgba(13, 19, 30, 0.72)" : "rgba(10, 15, 24, 0.72)");
      ctx.fillRect(pad, y, cw, rowH - 3);
      ctx.strokeStyle = isTop ? "rgba(82, 178, 207, 0.65)" : "rgba(140, 205, 225, 0.12)";
      ctx.strokeRect(pad, y, cw, rowH - 3);

      // Draw command label highlighting exact matched character positions
      let cx = pad + 14;
      const cy = y + rowH * 0.64;
      const posSet = new Set(it.positions);
      ctx.font = "bold 12px ui-monospace, SFMono-Regular, Menlo, monospace";
      for (let i = 0; i < it.label.length; i++) {
        const ch = it.label[i];
        const hit = posSet.has(i);
        ctx.fillStyle = hit ? "#5ec79d" : (isTop ? "#eef9fd" : "#a3bac9");
        ctx.fillText(ch, cx, cy);
        if (hit) {
          ctx.fillRect(cx, cy + 3, 7.2, 1.8);
        }
        cx += 7.4;
      }

      // Bonus tags
      ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = "#8ea7b8";
      ctx.fillText(`b:${it.boundaryHits} c:${it.camelHits} mru:${it.mru}`, pad + 265, cy);

      // Score bar
      const bx = pad + 395;
      const bw = Math.max(80, cw - 475);
      ctx.fillStyle = "rgba(6, 10, 16, 0.85)";
      ctx.fillRect(bx, y + 7, bw, rowH - 17);
      ctx.fillStyle = isTop ? "#5ec79d" : "#52b2cf";
      ctx.fillRect(bx, y + 7, bw * Math.max(0.03, it.score / maxScore), rowH - 17);

      ctx.fillStyle = "#e8f1f6";
      ctx.fillText(`${it.score}`, bx + bw + 12, cy);
      cmdRowHits.push({ id: it.id, x: pad, y, w: cw, h: rowH - 3 });
    }
    if (!items.length) {
      ctx.fillStyle = "#d96c7b";
      ctx.font = "bold 14px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText("No commands match subsequence query.", pad + 18, topY + 42);
    }
  }

  function drawDag() {
    const dag = readDag();
    dagNodeHits = [];
    const maxDepth = dag.nodes.reduce((m, n) => Math.max(m, n.depth), 1);
    const maxLane = dag.nodes.reduce((m, n) => Math.max(m, n.lane), 0);
    const padX = 76;
    const padY = 82;
    const spanX = Math.max(120, W - padX * 2);
    const spanY = Math.max(100, H - padY * 2 - 20);
    const coords = dag.nodes.map((n) => [
      padX + (n.depth / Math.max(1, maxDepth)) * spanX,
      padY + (maxLane === 0 ? spanY * 0.48 : (n.lane / maxLane) * spanY * 0.86 + 22),
    ]);

    // Compute active root->cursor path for highlight
    const activeSet = new Set();
    let walk = dag.cursor;
    for (let i = 0; i < dag.count && walk !== null; i++) {
      activeSet.add(walk);
      walk = dag.nodes[walk].parent;
    }

    // Draw edges
    for (const [a, b] of dag.edges) {
      const pa = coords[a], pb = coords[b];
      const onPath = activeSet.has(a) && activeSet.has(b);
      ctx.save();
      ctx.strokeStyle = onPath ? "#5ec79d" : LANE_COLORS[dag.nodes[b].lane % LANE_COLORS.length];
      ctx.globalAlpha = onPath ? 0.95 : 0.48;
      ctx.lineWidth = onPath ? 3.2 : 1.8;
      const mx = (pa[0] + pb[0]) * 0.5;
      ctx.beginPath();
      ctx.moveTo(pa[0], pa[1]);
      ctx.bezierCurveTo(mx, pa[1], mx, pb[1], pb[0], pb[1]);
      ctx.stroke();
      ctx.restore();
    }

    // Draw nodes
    const t = tel();
    for (const n of dag.nodes) {
      const [x, y] = coords[n.id];
      const isCur = n.id === dag.cursor;
      const col = LANE_COLORS[n.lane % LANE_COLORS.length];
      if (isCur) {
        const pulse = 20 + Math.sin(t[TEL.TIME] * 4) * 3;
        ctx.fillStyle = "rgba(94, 199, 157, 0.22)";
        ctx.beginPath(); ctx.arc(x, y, pulse, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = isCur ? "#5ec79d" : (n.checkpoint ? "#1b2838" : "#0e1622");
      ctx.strokeStyle = isCur ? "#e8f1f6" : col;
      ctx.lineWidth = n.checkpoint ? 2.8 : 2;
      ctx.beginPath(); ctx.arc(x, y, isCur ? 14 : 11.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      if (n.checkpoint) {
        ctx.strokeStyle = "#d99b52";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y - 18); ctx.lineTo(x + 18, y); ctx.lineTo(x, y + 18); ctx.lineTo(x - 18, y); ctx.closePath();
        ctx.stroke();
      }
      ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = isCur ? "#061018" : "#e8f1f6";
      ctx.fillText(String(n.id), x - (n.id >= 10 ? 7 : 3.5), y + 4);

      ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = "#8ea7b8";
      ctx.fillText(n.op, x - 11, y + 29);
      dagNodeHits.push({ id: n.id, x, y, r: 19 });
    }

    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#e8f1f6";
    ctx.fillText(`Branching Undo/Redo DAG  |  nodes=${dag.count}  edges=${dag.edgeCount}  cursor=#${dag.cursor}  branches=${Math.round(t[TEL.DAG_BRANCHES])}`, 18, 28);
    ctx.fillStyle = "#8ea7b8";
    ctx.fillText(`Mint path = active history  ·  Amber diamond = checkpoint  ·  Click any node to switch branch`, 18, 48);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawSky();
    else if (mode === 1) drawDecal();
    else if (mode === 2) drawCmd();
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

    for (let i = 0; i < 4; i++) $(`btn-sky-${i}`).addEventListener("click", () => api.dispatch("sky_preset", i));
    for (let i = 0; i < 3; i++) $(`btn-surf-${i}`).addEventListener("click", () => api.dispatch("decal_surf", i));

    const bind = (id, key) => $(id).addEventListener("input", (e) => api.setParam(key, Number(e.target.value)));
    bind("ctl-elev", "sun_elev"); bind("ctl-turb", "turbidity");
    bind("ctl-ozone", "ozone"); bind("ctl-exp", "exposure");
    bind("ctl-yaw", "decal_yaw"); bind("ctl-pitch", "decal_pitch");
    bind("ctl-feather", "decal_feather"); bind("ctl-nfade", "decal_nfade");
    bind("ctl-dscale", "decal_scale");

    $("ctl-cmd-q").addEventListener("input", (e) => api.dispatch("cmd_filter", e.target.value));
    $("btn-q-st").addEventListener("click", () => api.dispatch("cmd_filter", "sT"));
    $("btn-q-dpa").addEventListener("click", () => api.dispatch("cmd_filter", "dpA"));
    $("btn-q-fck").addEventListener("click", () => api.dispatch("cmd_filter", "fCk"));
    $("btn-q-clr").addEventListener("click", () => api.dispatch("cmd_filter", ""));

    $("btn-dag-push").addEventListener("click", () => api.dispatch("dag_push", { op: 4 }));
    $("btn-dag-undo").addEventListener("click", () => api.dispatch("dag_undo"));
    $("btn-dag-redo").addEventListener("click", () => api.dispatch("dag_redo"));
    $("btn-dag-fork").addEventListener("click", () => api.dispatch("dag_fork", { op: 5 }));
    $("btn-dag-ckpt").addEventListener("click", () => api.dispatch("dag_checkpoint"));

    $("mcp-send").addEventListener("click", () => api.callMcp($("mcp-in").value));
    $("mcp-init").addEventListener("click", () => api.callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
    $("mcp-list").addEventListener("click", () => api.callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));

    stage.addEventListener("pointerdown", (e) => {
      if (!wasm) return;
      const r = stage.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const mode = wasm.get_mode();
      if (mode === 3) {
        for (const h of dagNodeHits) {
          const dx = x - h.x, dy = y - h.y;
          if (dx * dx + dy * dy <= h.r * h.r) { api.dispatch("dag_switch", h.id); return; }
        }
      } else if (mode === 2) {
        for (const h of cmdRowHits) {
          if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) { api.dispatch("cmd_exec", h.id); return; }
        }
      }
    });
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.04, Math.max(0.004, (ts - lastTs) / 1000)) : 1 / 60;
    lastTs = ts;
    if (wasm) {
      wasm.step_studio(dt);
      render();
      if ((Math.round(tel()[TEL.FRAME]) % 16) === 0) syncDom();
    }
    requestAnimationFrame(frame);
  }

  async function boot() {
    resize();
    bindEvents();
    try {
      const resp = await fetch("atmos_cmd_studio.wasm");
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
      if (el) {
        el.style.display = "block";
        el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`;
      }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
