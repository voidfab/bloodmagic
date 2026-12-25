(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["peg", "graph", "cron", "schema"];
  const MODE_TITLES = ["PEG PARSER", "GRAPH ALGOS", "CRON SCHED", "SCHEMA VALID"];
  const PEG_KINDS = ["Expr", "Sum", "Term", "Factor", "Number", "Ident", "AddOp", "MulOp", "Group"];
  const PEG_RULES = ["Expr", "Sum", "Term", "Factor"];
  const PEG_MSTAT = ["miss:fail", "miss:ok", "HIT:ok", "HIT:fail", "LEFT_REC"];
  const PEG_ERRS = ["OK", "LeftRecursion", "MaxDepthExceeded", "MaxStepsExceeded", "MaxNodesExceeded", "MaxMemoExceeded", "ParseFailed", "InvalidInput"];
  const GR_ALGOS = ["TarjanSCC", "KahnTopo", "Dijkstra", "BellmanFord", "KruskalMST", "DinicFlow"];
  const GR_PRESETS = ["DAG+Flow", "CyclicSCC", "NegEdge", "NegCycle"];
  const GR_ERRS = ["OK", "InvalidNode", "InvalidWeight", "NegativeCycle", "CycleDetected", "CapacityExceeded"];
  const CRON_ERRS = ["OK", "InvalidFieldCount", "InvalidSyntax", "OutOfRange", "StepZero", "InvalidRange", "InvalidName", "NoMatchInHorizon"];
  const CRON_PRESETS = ["0 */15 9-17 * * 1-5", "0 0 29 2 *", "*/10 2-4 * * *", "0 30 8 * * MON-FRI", "0 */0 * * *"];
  const MONTH_NAMES = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DOW_SHORT = ["S", "M", "T", "W", "T", "F", "S"];
  const SCHEMA_RULES = [
    ["/", "type: object"],
    ["/required", "id, name, score, code"],
    ["/name", "min/maxLength [3..32]"],
    ["/score", "min/max [0..100]"],
    ["/score", "multipleOf: 2"],
    ["/tags", "min/maxItems [1..4]"],
    ["/tags", "uniqueItems: true"],
    ["/tier", "enum [free,pro,ent]"],
    ["/extra", "additionalProperties: false"],
    ["/$ref", "cycle & depth guard"],
    ["/code", "Thompson-NFA pattern"],
    ["/", "allOf / oneOf combinator"],
  ];

  const OFF = {
    P_IN: 1024, P_NK: 1088, P_NS: 1216, P_NE: 1344, P_NP: 1472, P_NV: 1600,
    P_MR: 1728, P_MP: 1984, P_MS: 2240, P_ME: 2496,
    GR_EF: 3072, GR_ET: 3136, GR_EW: 3200, GR_EC: 3264,
    GR_SCC: 3328, GR_TOPO: 3360, GR_DIST: 3392, GR_PREV: 3424, GR_MST: 3456, GR_FLOW: 3520,
    C_MASK: 4096, C_FY: 4160, C_FMO: 4208, C_FD: 4256, C_FH: 4304, C_FMI: 4352, C_FS: 4400,
    C_FJIT: 4448, C_FWIN: 4496, C_CAL: 4544, C_EXPR: 4672,
    S_STR: 5184, S_RULE: 5248, S_TR: 5344, S_NOP: 5600,
  };

  const T = {
    MODE: 0, FRAME: 1, RUN: 3, TIME: 5, MCP_CMDS: 7, MCP_CODE: 8,
    P_PRESET: 16, P_IN_LEN: 17, P_MEMO_ON: 18, P_MAX_D: 19, P_MAX_ST: 20, P_MAX_ND: 21, P_MAX_MM: 22,
    P_DMAX: 26, P_STEPS: 27, P_NODES: 28, P_MEMOS: 29, P_HITS: 30, P_MISS: 31, P_ERR: 32, P_VAL: 33,
    P_LR_ON: 34, P_EVALS: 35,
    GR_PRESET: 40, GR_ALGO: 41, GR_SRC: 42, GR_SINK: 43, GR_MAX_IT: 44, GR_EN: 45, GR_SCC_N: 46,
    GR_TOPO_OK: 47, GR_DIJ_ERR: 48, GR_BF_ERR: 49, GR_MST_W: 50, GR_MST_N: 51, GR_COMPS: 52,
    GR_FLOW: 53, GR_ITERS: 54, GR_ERR: 55, GR_T_IDX: 56, GR_EVALS: 59, GR_EXTRA_W: 60,
    C_PRESET: 64, C_FIELDS: 65, C_YR: 66, C_MO: 67, C_DAY: 68, C_HR: 69, C_MI: 70, C_N: 71,
    C_JMAX: 72, C_JSEED: 73, C_WS: 74, C_WE: 75, C_WMASK: 76, C_FCOUNT: 79, C_LEAP: 80, C_DIM: 81,
    C_ERR: 82, C_WIN_H: 83, C_EVALS: 84,
    S_PRESET: 88, S_TYPE_OK: 89, S_REQ_M: 90, S_STR_LEN: 91, S_NUM: 92, S_ARR_N: 93, S_UNIQ: 94,
    S_ENUM: 95, S_ADDL: 96, S_REF_D: 97, S_REF_CYC: 98, S_MAX_RD: 99, S_STR_B: 101,
    S_NFA_N: 102, S_NFA_OK: 103, S_NFA_ST: 104, S_NFA_PK: 105, S_ERRS: 106, S_VALID: 107, S_EVALS: 109,
    S_COMB: 110, S_ERR: 111,
  };

  const PARAM_IDS = {
    p_preset: 0, p_memo: 1, p_max_d: 2, p_max_st: 3, p_max_nd: 4, p_max_mm: 5, p_lr: 6,
    g_preset: 10, g_algo: 11, g_src: 12, g_sink: 13, g_max_it: 14, g_extra_w: 15,
    c_preset: 20, c_yr: 21, c_mo: 22, c_day: 23, c_hr: 24, c_mi: 25, c_n: 26, c_jmax: 27, c_jseed: 28, c_ws: 29, c_we: 30, c_wmask: 31,
    s_preset: 40, s_type: 41, s_req: 42, s_str_len: 43, s_num: 44, s_arr_n: 45, s_uniq: 46, s_enum: 47, s_addl: 48, s_ref_d: 49, s_ref_cyc: 50, s_max_rd: 51, s_comb: 52,
  };

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
  };
  const SCC_COLS = ["#9bd8b2", "#9ccbdb", "#ff713d", "#f6cb73", "#c5cbcb", "#ff8176"];

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across PEG, Graph Algos, Cron Sched, and Schema Valid.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (peg|graph|cron|schema or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "eval_peg", description: "Parse expression string with packrat memo & fuel guards.", inputSchema: { type: "object", properties: { expr: { type: "string" } } } },
    { name: "eval_graph", description: "Run Tarjan SCC, Kahn Topo, Dijkstra, Bellman-Ford, Kruskal MST, and Dinic Max-Flow.", inputSchema: { type: "object", properties: {} } },
    { name: "eval_cron", description: "Parse 5-/6-field cron expression and compute next-N fire times with jitter.", inputSchema: { type: "object", properties: { expr: { type: "string" } } } },
    { name: "eval_schema", description: "Validate draft-2020-12 rules and run Thompson-NFA on candidate string.", inputSchema: { type: "object", properties: { code: { type: "string" } } } },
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
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 116); }
  function u32(off, n) { return Array.from(new Uint32Array(memory.buffer, basePtr + off, n)); }
  function i32(off, n) { return Array.from(new Int32Array(memory.buffer, basePtr + off, n)); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }
  function pad2(n) { return String(Math.round(n)).padStart(2, "0"); }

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

  function readPeg() {
    const t = tel();
    const nNodes = Math.min(32, Math.round(t[T.P_NODES]));
    const nMemo = Math.min(64, Math.round(t[T.P_MEMOS]));
    const nk = u32(OFF.P_NK, nNodes), ns = u32(OFF.P_NS, nNodes), ne = u32(OFF.P_NE, nNodes), np = u32(OFF.P_NP, nNodes), nv = i32(OFF.P_NV, nNodes);
    const mr = u32(OFF.P_MR, nMemo), mp = u32(OFF.P_MP, nMemo), ms = u32(OFF.P_MS, nMemo), me = u32(OFF.P_ME, nMemo);
    const errCode = Math.round(t[T.P_ERR]);
    return {
      preset: Math.round(t[T.P_PRESET]),
      input: readAscii(OFF.P_IN, Math.round(t[T.P_IN_LEN])),
      memoOn: t[T.P_MEMO_ON] > 0.5,
      leftRecOn: t[T.P_LR_ON] > 0.5,
      maxDepth: Math.round(t[T.P_MAX_D]),
      maxSteps: Math.round(t[T.P_MAX_ST]),
      maxNodes: Math.round(t[T.P_MAX_ND]),
      maxMemo: Math.round(t[T.P_MAX_MM]),
      depthSeen: Math.round(t[T.P_DMAX]),
      steps: Math.round(t[T.P_STEPS]),
      memoHits: Math.round(t[T.P_HITS]),
      memoMisses: Math.round(t[T.P_MISS]),
      value: Math.round(t[T.P_VAL]),
      evals: Math.round(t[T.P_EVALS]),
      errCode, err: PEG_ERRS[errCode] || "Unknown", ok: errCode === 0,
      nodes: nk.map((k, i) => ({ id: i, kind: PEG_KINDS[k] || "Node", start: ns[i], end: ne[i], parent: np[i] === 255 ? null : np[i], val: nv[i] })),
      memo: mr.map((r, i) => ({ rule: PEG_RULES[r] || "R" + r, pos: mp[i], statusId: ms[i], status: PEG_MSTAT[ms[i]] || "?", end: me[i] })),
    };
  }

  function readGraph() {
    const t = tel();
    const en = Math.min(16, Math.round(t[T.GR_EN]));
    const ef = u32(OFF.GR_EF, en), et = u32(OFF.GR_ET, en), ew = i32(OFF.GR_EW, en), ec = i32(OFF.GR_EC, en);
    const mst = u32(OFF.GR_MST, en), fl = i32(OFF.GR_FLOW, en);
    const scc = u32(OFF.GR_SCC, 6), topo = u32(OFF.GR_TOPO, 6), dist = i32(OFF.GR_DIST, 6), prev = u32(OFF.GR_PREV, 6);
    const errCode = Math.round(t[T.GR_ERR]);
    return {
      preset: Math.round(t[T.GR_PRESET]), presetName: GR_PRESETS[Math.round(t[T.GR_PRESET])] || "DAG+Flow",
      algo: Math.round(t[T.GR_ALGO]), algoName: GR_ALGOS[Math.round(t[T.GR_ALGO])] || "Dijkstra",
      src: Math.round(t[T.GR_SRC]), sink: Math.round(t[T.GR_SINK]), maxIters: Math.round(t[T.GR_MAX_IT]),
      extraWeight: Math.round(t[T.GR_EXTRA_W]),
      sccCount: Math.round(t[T.GR_SCC_N]), topoOk: t[T.GR_TOPO_OK] > 0.5,
      dijkstraErr: GR_ERRS[Math.round(t[T.GR_DIJ_ERR])] || "OK",
      bellmanErr: GR_ERRS[Math.round(t[T.GR_BF_ERR])] || "OK",
      mstWeight: Math.round(t[T.GR_MST_W]), mstEdges: Math.round(t[T.GR_MST_N]), components: Math.round(t[T.GR_COMPS]),
      maxFlow: Math.round(t[T.GR_FLOW]), iters: Math.round(t[T.GR_ITERS]), evals: Math.round(t[T.GR_EVALS]),
      errCode, err: GR_ERRS[errCode] || "Unknown", ok: errCode === 0,
      scc, topo: topo.filter((x) => x < 6), dist: dist.map((d) => (d >= 999999 ? null : d)), prev: prev.map((p) => (p === 255 ? null : p)),
      edges: ef.map((u, i) => ({ u, v: et[i], w: ew[i], cap: ec[i], inMst: mst[i] === 1, flow: fl[i] })),
    };
  }

  function readCron() {
    const t = tel();
    const fc = Math.min(10, Math.round(t[T.C_FCOUNT]));
    const fy = u32(OFF.C_FY, fc), fmo = u32(OFF.C_FMO, fc), fd = u32(OFF.C_FD, fc);
    const fh = u32(OFF.C_FH, fc), fmi = u32(OFF.C_FMI, fc), fs = u32(OFF.C_FS, fc);
    const jit = u32(OFF.C_FJIT, fc), win = u32(OFF.C_FWIN, fc);
    const errCode = Math.round(t[T.C_ERR]);
    return {
      preset: Math.round(t[T.C_PRESET]), fields: Math.round(t[T.C_FIELDS]),
      year: Math.round(t[T.C_YR]), month: Math.round(t[T.C_MO]), day: Math.round(t[T.C_DAY]),
      leapYear: t[T.C_LEAP] > 0.5, daysInMonth: Math.round(t[T.C_DIM]),
      nextN: Math.round(t[T.C_N]), jitterMaxS: Math.round(t[T.C_JMAX]), windowStart: Math.round(t[T.C_WS]), windowEnd: Math.round(t[T.C_WE]),
      windowHits: Math.round(t[T.C_WIN_H]), evals: Math.round(t[T.C_EVALS]),
      errCode, err: CRON_ERRS[errCode] || "Unknown", ok: errCode === 0,
      masks: u32(OFF.C_MASK, 8), calHits: u32(OFF.C_CAL, 32),
      fires: fy.map((y, i) => ({
        iso: `${y}-${pad2(fmo[i])}-${pad2(fd[i])}T${pad2(fh[i])}:${pad2(fmi[i])}:${pad2(fs[i])}Z`,
        jitterS: jit[i], inWindow: win[i] === 1,
      })),
    };
  }

  function readSchema() {
    const t = tel();
    const rs = u32(OFF.S_RULE, 12);
    const slen = Math.min(64, Math.round(t[T.S_STR_B]));
    const trace = u32(OFF.S_TR, slen);
    const errors = [];
    const rules = SCHEMA_RULES.map(([ptr, label], i) => {
      const ok = rs[i] === 1;
      if (!ok) errors.push({ pointer: ptr, rule: label });
      return { ptr, label, ok };
    });
    return {
      preset: Math.round(t[T.S_PRESET]),
      valid: t[T.S_VALID] > 0.5,
      errorCount: Math.round(t[T.S_ERRS]),
      typeOk: t[T.S_TYPE_OK] > 0.5,
      uniqueItems: t[T.S_UNIQ] > 0.5,
      additionalProps: t[T.S_ADDL] > 0.5,
      refDepth: Math.round(t[T.S_REF_D]),
      refCycle: t[T.S_REF_CYC] > 0.5,
      maxRefDepth: Math.round(t[T.S_MAX_RD]),
      score: Math.round(t[T.S_NUM]),
      nameLen: Math.round(t[T.S_STR_LEN]),
      tagsCount: Math.round(t[T.S_ARR_N]),
      pattern: Math.round(t[T.S_PRESET]) === 3 ? "(a+)+b" : "^[A-Z]{2}-[0-9]+$",
      candidate: readAscii(OFF.S_STR, slen),
      nfaStates: Math.round(t[T.S_NFA_N]),
      nfaMatch: t[T.S_NFA_OK] > 0.5,
      nfaSteps: Math.round(t[T.S_NFA_ST]),
      nfaPeak: Math.round(t[T.S_NFA_PK]),
      nfaTrace: trace,
      rules, errors, evals: Math.round(t[T.S_EVALS]),
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true, mode, modeName: MODES[mode] || "peg",
      frame: Math.round(t[T.FRAME]), running: t[T.RUN] > 0.5, time: +t[T.TIME].toFixed(3),
      hash: hex32(wasm.get_hash()), edges, reducedMotion,
      imports: importCount, exports: exportCount, wasmBytes,
      mcpCommands: Math.round(t[T.MCP_CMDS]), mcpCode: Math.round(t[T.MCP_CODE]),
      peg: readPeg(), graph: readGraph(), cron: readCron(), schema: readSchema(),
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

  function evalPeg(expr) {
    if (!wasm) return null;
    const n = writeUtf8(OFF.P_IN, expr, 64);
    wasm.peg_eval(n);
    syncDom(); render();
    return readPeg();
  }
  function evalCron(expr) {
    if (!wasm) return null;
    const n = writeUtf8(OFF.C_EXPR, expr, 64);
    wasm.cron_eval(n);
    syncDom(); render();
    return readCron();
  }
  function evalSchema(code) {
    if (!wasm) return null;
    const n = writeUtf8(OFF.S_STR, code, 64);
    wasm.schema_eval(n);
    syncDom(); render();
    return readSchema();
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
    else if (action === "reset") wasm.init_studio(5600);
    else if (action === "p_memo") wasm.set_param(1, t[T.P_MEMO_ON] > 0.5 ? 0 : 1);
    else if (action === "p_lr") wasm.set_param(6, t[T.P_LR_ON] > 0.5 ? 0 : 1);
    else if (action === "g_eval") wasm.graph_eval();
    else if (action === "g_cyc") { wasm.set_param(10, 1); wasm.set_param(11, 1); }
    else if (action === "g_neg") { wasm.set_param(10, 3); wasm.set_param(11, 3); }
    else if (action === "c_leap") { wasm.set_param(20, 1); wasm.set_param(21, 2024); wasm.set_param(22, 2); }
    else if (action === "c_overnight") { wasm.set_param(20, 2); wasm.set_param(29, 22); wasm.set_param(30, 4); }
    else if (action === "c_step0") wasm.set_param(20, 4);
    else if (action === "s_type") wasm.set_param(41, t[T.S_TYPE_OK] > 0.5 ? 0 : 1);
    else if (action === "s_uniq") wasm.set_param(46, t[T.S_UNIQ] > 0.5 ? 0 : 1);
    else if (action === "s_addl") wasm.set_param(48, t[T.S_ADDL] > 0.5 ? 0 : 1);
    else if (action === "s_cyc") wasm.set_param(50, t[T.S_REF_CYC] > 0.5 ? 0 : 1);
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "compiler_graph_studio", version: "1.0.0" }, capabilities: { tools: {} } };
    } else if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      result = { tools: TOOLS };
    } else if (method === "tools/call") {
      const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
      if (name === "get_state") { wasm.mcp_exec(6, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_mode") { const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase()); wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_param") { const pid = resolveParamId(a.id); const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value)); result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] }; }
      else if (name === "eval_peg") { if (typeof a.expr === "string") evalPeg(a.expr); else wasm.mcp_exec(8, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readPeg()) }] }; }
      else if (name === "eval_graph") { wasm.mcp_exec(9, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readGraph()) }] }; }
      else if (name === "eval_cron") { if (typeof a.expr === "string") evalCron(a.expr); else wasm.mcp_exec(10, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readCron()) }] }; }
      else if (name === "eval_schema") { if (typeof a.code === "string") evalSchema(a.code); else wasm.mcp_exec(11, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readSchema()) }] }; }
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

    const pe = PEG_ERRS[Math.round(t[T.P_ERR])] || "OK";
    setText("k0-v", pe === "OK" ? `val=${Math.round(t[T.P_VAL])} n=${Math.round(t[T.P_NODES])}` : pe);
    const ge = GR_ERRS[Math.round(t[T.GR_ERR])] || "OK";
    setText("k1-v", ge === "OK" ? `scc=${Math.round(t[T.GR_SCC_N])} flow=${Math.round(t[T.GR_FLOW])}` : ge);
    const ce = CRON_ERRS[Math.round(t[T.C_ERR])] || "OK";
    setText("k2-v", ce === "OK" ? `n=${Math.round(t[T.C_FCOUNT])} win=${Math.round(t[T.C_WIN_H])}` : ce);
    setText("k3-v", t[T.S_VALID] > 0.5 ? `VALID nfa=${Math.round(t[T.S_NFA_ST])}st` : `${Math.round(t[T.S_ERRS])} ERR / $ref:${t[T.S_REF_CYC] > 0.5 ? "CYC" : "OK"}`);

    setVal("ctl-p-preset", String(Math.round(t[T.P_PRESET])));
    setVal("ctl-p-maxd", String(Math.round(t[T.P_MAX_D]))); setText("v-p-maxd", String(Math.round(t[T.P_MAX_D])));
    setVal("ctl-p-maxs", String(Math.round(t[T.P_MAX_ST]))); setText("v-p-maxs", String(Math.round(t[T.P_MAX_ST])));
    setVal("ctl-p-maxn", String(Math.round(t[T.P_MAX_ND]))); setText("v-p-maxn", String(Math.round(t[T.P_MAX_ND])));
    setVal("ctl-p-maxm", String(Math.round(t[T.P_MAX_MM]))); setText("v-p-maxm", String(Math.round(t[T.P_MAX_MM])));
    const memoOn = t[T.P_MEMO_ON] > 0.5;
    setText("btn-p-memo", `Packrat Memo: ${memoOn ? "ON" : "OFF"}`); toggleClass("btn-p-memo", "ok", memoOn);
    const lrOn = t[T.P_LR_ON] > 0.5;
    setText("btn-p-lr", `LeftRec Rule: ${lrOn ? "ON" : "OFF"}`); toggleClass("btn-p-lr", "fault", lrOn);

    setVal("ctl-g-preset", String(Math.round(t[T.GR_PRESET])));
    setVal("ctl-g-algo", String(Math.round(t[T.GR_ALGO])));
    setVal("ctl-g-src", String(Math.round(t[T.GR_SRC]))); setText("v-g-src", String(Math.round(t[T.GR_SRC])));
    setVal("ctl-g-sink", String(Math.round(t[T.GR_SINK]))); setText("v-g-sink", String(Math.round(t[T.GR_SINK])));
    setVal("ctl-g-maxit", String(Math.round(t[T.GR_MAX_IT]))); setText("v-g-maxit", String(Math.round(t[T.GR_MAX_IT])));
    setVal("ctl-g-ew", String(Math.round(t[T.GR_EXTRA_W]))); setText("v-g-ew", String(Math.round(t[T.GR_EXTRA_W])));

    setVal("ctl-c-preset", String(Math.round(t[T.C_PRESET])));
    setVal("ctl-c-yr", String(Math.round(t[T.C_YR]))); setText("v-c-yr", String(Math.round(t[T.C_YR])));
    setVal("ctl-c-mo", String(Math.round(t[T.C_MO]))); setText("v-c-mo", String(Math.round(t[T.C_MO])));
    setVal("ctl-c-n", String(Math.round(t[T.C_N]))); setText("v-c-n", String(Math.round(t[T.C_N])));
    setVal("ctl-c-jm", String(Math.round(t[T.C_JMAX]))); setText("v-c-jm", String(Math.round(t[T.C_JMAX])));
    setVal("ctl-c-ws", String(Math.round(t[T.C_WS]))); setText("v-c-ws", String(Math.round(t[T.C_WS])));
    setVal("ctl-c-we", String(Math.round(t[T.C_WE]))); setText("v-c-we", String(Math.round(t[T.C_WE])));

    setVal("ctl-s-preset", String(Math.round(t[T.S_PRESET])));
    setVal("ctl-s-num", String(Math.round(t[T.S_NUM]))); setText("v-s-num", String(Math.round(t[T.S_NUM])));
    setVal("ctl-s-sl", String(Math.round(t[T.S_STR_LEN]))); setText("v-s-sl", String(Math.round(t[T.S_STR_LEN])));
    setVal("ctl-s-an", String(Math.round(t[T.S_ARR_N]))); setText("v-s-an", String(Math.round(t[T.S_ARR_N])));
    setVal("ctl-s-mrd", String(Math.round(t[T.S_MAX_RD]))); setText("v-s-mrd", String(Math.round(t[T.S_MAX_RD])));
    const tok = t[T.S_TYPE_OK] > 0.5;
    setText("btn-s-type", `type: ${tok ? "OK" : "FAIL"}`); toggleClass("btn-s-type", "ok", tok); toggleClass("btn-s-type", "fault", !tok);
    const uq = t[T.S_UNIQ] > 0.5;
    setText("btn-s-uniq", `unique: ${uq ? "ON" : "OFF"}`); toggleClass("btn-s-uniq", "ok", uq); toggleClass("btn-s-uniq", "fault", !uq);
    const ad = t[T.S_ADDL] > 0.5;
    setText("btn-s-addl", `extra: ${ad ? "ON" : "OFF"}`); toggleClass("btn-s-addl", "fault", ad);
    const cy = t[T.S_REF_CYC] > 0.5;
    setText("btn-s-cyc", `$ref cycle: ${cy ? "ON" : "OFF"}`); toggleClass("btn-s-cyc", "fault", cy);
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
    wasm.init_studio(5600);
    return { importCount, exportCount, wasmBytes, exports: exportsList.map((e) => e.name) };
  }

  const api = {
    snapshot, setMode, step, dispatch, setParam, evalPeg, evalCron, evalSchema,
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

  function drawPeg() {
    const p = readPeg();
    const col = p.ok ? C.ok : C.fault;
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`PEG PACKRAT PARSER  ·  ${p.ok ? "OK val=" + p.value : "GUARD: " + p.err}`, 16, 26);
    ctx.fillStyle = col; ctx.font = MONO_SM;
    ctx.fillText(`input="${p.input}"  nodes=${p.nodes.length}/${p.maxNodes}  steps=${p.steps}/${p.maxSteps}  depth=${p.depthSeen}/${p.maxDepth}  memo=${p.memoOn ? "ON" : "OFF"} hits=${p.memoHits} miss=${p.memoMisses}`, 16, 44);

    // Fuel meters
    const fw = (W - 56) / 4;
    const fuels = [
      ["DEPTH", p.depthSeen, p.maxDepth],
      ["STEPS", p.steps, p.maxSteps],
      ["AST NODES", p.nodes.length, p.maxNodes],
      ["MEMO ENTRIES", p.memo.length, p.maxMemo],
    ];
    fuels.forEach(([k, v, mx], i) => {
      const x = 16 + i * (fw + 8);
      panel(x, 56, fw, 36, C.face, v > mx ? C.fault : C.rule);
      ctx.fillStyle = C.muted; ctx.font = MONO_SM; ctx.fillText(`${k} ${v}/${mx}`, x + 8, 71);
      ctx.fillStyle = C.raised; ctx.fillRect(x + 8, 78, fw - 16, 7);
      ctx.fillStyle = v > mx ? C.fault : v / mx > 0.8 ? C.warn : C.ok;
      ctx.fillRect(x + 8, 78, Math.min(1, v / Math.max(1, mx)) * (fw - 16), 7);
    });

    // Left: AST Arena spans
    const lw = Math.floor((W - 40) * 0.56), py = 102, ph = H - py - 28;
    panel(16, py, lw, ph, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("AST ARENA & SOURCE SPANS", 28, py + 18);
    const maxR = Math.min(p.nodes.length, Math.floor((ph - 34) / 22));
    for (let i = 0; i < maxR; i++) {
      const n = p.nodes[i];
      const y = py + 28 + i * 22;
      const inLen = Math.max(1, p.input.length);
      const bx = 135, bw = lw - 155;
      const sx = bx + (n.start / inLen) * bw;
      const ex = bx + (Math.max(n.start + 1, n.end) / inLen) * bw;
      ctx.fillStyle = C.sec; ctx.fillText(`#${n.id} ${n.kind}`, 28, y + 13);
      ctx.fillStyle = C.raised; ctx.fillRect(bx, y + 2, bw, 14);
      const nc = n.kind === "Number" || n.kind === "Ident" ? C.ok : n.kind === "AddOp" || n.kind === "MulOp" ? C.signal : C.info;
      ctx.fillStyle = nc; ctx.fillRect(sx, y + 2, Math.max(6, ex - sx), 14);
      ctx.fillStyle = C.ink;
      const slice = p.input.slice(n.start, n.end).slice(0, 12);
      ctx.fillText(`[${n.start}:${n.end}] ${slice}`, bx + 4, y + 13);
    }

    // Right: Packrat Memo Table
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, py, rw, ph, C.face, p.errCode === 1 ? C.fault : C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`PACKRAT MEMO LOG (${p.memo.length})`, rx + 12, py + 18);
    const mRows = Math.min(p.memo.length, Math.floor((ph - 34) / 20));
    for (let i = 0; i < mRows; i++) {
      const m = p.memo[i];
      const y = py + 28 + i * 20;
      const mc = m.statusId === 4 ? C.fault : m.statusId === 2 ? C.ok : m.statusId === 1 ? C.info : C.warn;
      ctx.fillStyle = C.raised; ctx.fillRect(rx + 10, y, rw - 20, 16);
      ctx.fillStyle = mc;
      ctx.fillText(`${m.rule}@${m.pos} -> [${m.end}] ${m.status}`, rx + 16, y + 12);
    }
    if (p.memo.length === 0) {
      ctx.fillStyle = C.muted;
      ctx.fillText(p.memoOn ? "No memo entries recorded" : "Memoization DISABLED", rx + 14, py + 44);
    }
  }

  function drawGraph() {
    const g = readGraph();
    const col = g.ok ? C.ok : C.fault;
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`GRAPH ALGOS  ·  ${g.presetName}  ·  FOCUS=${g.algoName.toUpperCase()}  ·  ${g.ok ? "OK" : g.err}`, 16, 26);
    ctx.fillStyle = col; ctx.font = MONO_SM;
    ctx.fillText(`scc=${g.sccCount}  topo=${g.topoOk ? g.topo.join("→") : "CYCLE!"}  mst_w=${g.mstWeight} (${g.mstEdges}e)  max_flow(${g.src}→${g.sink})=${g.maxFlow}  iters=${g.iters}`, 16, 44);

    // Graph canvas area
    const gx = 16, gy = 58, gw = W - 32, gh = H - gy - 116;
    panel(gx, gy, gw, gh, C.face, g.ok ? C.rule : C.fault);
    const pts = [
      [gx + gw * 0.12, gy + gh * 0.50],
      [gx + gw * 0.34, gy + gh * 0.24],
      [gx + gw * 0.34, gy + gh * 0.76],
      [gx + gw * 0.62, gy + gh * 0.24],
      [gx + gw * 0.62, gy + gh * 0.76],
      [gx + gw * 0.88, gy + gh * 0.50],
    ];
    // Edges
    g.edges.forEach((e) => {
      const [x1, y1] = pts[e.u], [x2, y2] = pts[e.v];
      const back = e.u > e.v;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + (back ? 42 : 0);
      let ecol = "#4a5256", lw = 1.5;
      if (g.algo === 4 && e.inMst) { ecol = C.ok; lw = 3.5; }
      else if (g.algo === 5 && e.flow > 0) { ecol = C.info; lw = 1.8 + Math.min(4, e.flow * 0.45); }
      else if ((g.algo === 2 || g.algo === 3) && g.prev[e.v] === e.u) { ecol = C.signal; lw = 3; }
      else if (e.w < 0) { ecol = C.fault; lw = 2.5; }
      ctx.strokeStyle = ecol; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(x1, y1);
      if (back) ctx.quadraticCurveTo(mx, my, x2, y2); else ctx.lineTo(x2, y2);
      ctx.stroke();
      const ang = Math.atan2(y2 - (back ? my : y1), x2 - (back ? mx : x1));
      const ax = x2 - Math.cos(ang) * 24, ay = y2 - Math.sin(ang) * 24;
      ctx.fillStyle = ecol;
      ctx.beginPath(); ctx.moveTo(ax, ay);
      ctx.lineTo(ax - Math.cos(ang - 0.45) * 9, ay - Math.sin(ang - 0.45) * 9);
      ctx.lineTo(ax - Math.cos(ang + 0.45) * 9, ay - Math.sin(ang + 0.45) * 9);
      ctx.closePath(); ctx.fill();
      const lx = back ? mx : (x1 + x2) / 2, ly = back ? my - 10 : (y1 + y2) / 2 - 6;
      const lbl = g.algo === 5 ? `${e.flow}/${e.cap}` : `w=${e.w}`;
      ctx.fillStyle = C.bed; ctx.fillRect(lx - 18, ly - 9, 36, 13);
      ctx.fillStyle = e.w < 0 ? C.fault : C.ink; ctx.font = MONO_SM;
      ctx.fillText(lbl, lx - 14, ly + 1);
    });
    ctx.lineWidth = 1;
    // Nodes
    pts.forEach(([x, y], i) => {
      const sccCol = SCC_COLS[g.scc[i] % SCC_COLS.length];
      ctx.fillStyle = i === g.src ? "#10281b" : i === g.sink ? "#2a1610" : C.raised;
      ctx.strokeStyle = g.algo === 0 ? sccCol : i === g.src ? C.ok : i === g.sink ? C.signal : C.edge;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 1;
      ctx.fillStyle = C.ink; ctx.font = DISPLAY; ctx.fillText(`N${i}`, x - 8, y + 4);
      const sub = g.algo === 0 ? `scc=${g.scc[i]}` : g.dist[i] === null ? "d=∞" : `d=${g.dist[i]}`;
      ctx.fillStyle = C.sec; ctx.font = MONO_SM; ctx.fillText(sub, x - 16, y + 36);
    });

    // Summary strip
    const sy = gy + gh + 10, sh = H - sy - 26;
    const cw = (gw - 24) / 4;
    const cards = [
      ["DIJKSTRA", g.dijkstraErr, g.dijkstraErr === "OK" ? C.ok : C.fault],
      ["BELLMAN-FORD", g.bellmanErr, g.bellmanErr === "OK" ? C.ok : C.fault],
      ["KRUSKAL MST", `w=${g.mstWeight} comps=${g.components}`, C.ok],
      ["DINIC MAX-FLOW", `flow=${g.maxFlow} (${g.src}→${g.sink})`, C.info],
    ];
    cards.forEach(([k, v, c], i) => {
      const x = 16 + i * (cw + 8);
      panel(x, sy, cw, sh, C.face, c);
      ctx.fillStyle = C.muted; ctx.font = MONO_SM; ctx.fillText(k, x + 10, sy + 20);
      ctx.fillStyle = c; ctx.font = DISPLAY; ctx.fillText(v, x + 10, sy + 44);
    });
  }

  function drawCron() {
    const c = readCron();
    const col = c.ok ? C.ok : C.fault;
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`CRON SCHEDULER  ·  ${c.fields}-FIELD  ·  ${c.ok ? "OK" : "GUARD: " + c.err}`, 16, 26);
    ctx.fillStyle = col; ctx.font = MONO_SM;
    ctx.fillText(`start=${c.year}-${pad2(c.month)}-${pad2(c.day)}  leap=${c.leapYear ? "YES" : "NO"}  days=${c.daysInMonth}  jitter≤${c.jitterMaxS}s  win=${pad2(c.windowStart)}:00-${pad2(c.windowEnd)}:00  hits=${c.windowHits}/${c.fires.length}`, 16, 44);

    // Bitmask bars (top)
    panel(16, 56, W - 32, 108, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("COMPILED 6-FIELD BITMASKS (SEC / MIN / HOUR / DOM / MON / DOW)", 28, 72);
    const rows = [
      ["SEC", 60, (v) => ((c.masks[v < 32 ? 0 : 1] >>> (v % 32)) & 1) === 1],
      ["MIN", 60, (v) => ((c.masks[v < 32 ? 2 : 3] >>> (v % 32)) & 1) === 1],
      ["HR ", 24, (v) => ((c.masks[4] >>> v) & 1) === 1],
      ["DOM", 31, (v) => ((c.masks[5] >>> (v + 1)) & 1) === 1],
      ["MON", 12, (v) => ((c.masks[6] >>> (v + 1)) & 1) === 1],
      ["DOW", 7, (v) => ((c.masks[7] >>> v) & 1) === 1],
    ];
    rows.forEach(([lbl, n, fn], r) => {
      const y = 80 + r * 13;
      ctx.fillStyle = C.sec; ctx.fillText(lbl, 28, y + 9);
      const bw = (W - 110) / n;
      for (let v = 0; v < n; v++) {
        ctx.fillStyle = fn(v) ? C.accent : "#1d2226";
        ctx.fillRect(68 + v * bw, y + 1, Math.max(2, bw - 1.5), 9);
      }
    });

    // Bottom left: Leap-year month calendar
    const by = 174, bh = H - by - 26, cw = Math.floor((W - 40) * 0.44);
    panel(16, by, cw, bh, C.face, c.leapYear && c.month === 2 ? C.ok : C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`${MONTH_NAMES[c.month]} ${c.year} ${c.leapYear ? "[LEAP YEAR]" : "[COMMON]"}`, 28, by + 20);
    const cellW = (cw - 24) / 7, cellH = Math.max(24, (bh - 58) / 6);
    DOW_SHORT.forEach((d, i) => { ctx.fillStyle = C.muted; ctx.fillText(d, 34 + i * cellW, by + 38); });
    const firstDow = new Date(Date.UTC(c.year, c.month - 1, 1)).getUTCDay();
    for (let d = 1; d <= c.daysInMonth; d++) {
      const idx = firstDow + d - 1;
      const x = 28 + (idx % 7) * cellW, y = by + 46 + Math.floor(idx / 7) * cellH;
      const hit = c.calHits[d] === 1;
      const isFeb29 = c.month === 2 && d === 29;
      panel(x + 1, y + 1, cellW - 4, cellH - 4, hit ? "#173022" : C.raised, isFeb29 ? C.warn : hit ? C.ok : C.rule);
      ctx.fillStyle = isFeb29 ? C.warn : hit ? C.ok : C.sec;
      ctx.fillText(String(d), x + 8, y + cellH * 0.58);
    }

    // Bottom right: Next-N fire times with jitter & maintenance window
    const rx = 24 + cw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, c.ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`NEXT-${c.nextN} UTC FIRE TIMES (FNV-1a JITTER & MAINT WINDOW)`, rx + 12, by + 20);
    if (c.fires.length === 0) {
      ctx.fillStyle = C.fault;
      ctx.fillText(c.ok ? "No matches in 12-year scan" : `Error: ${c.err}`, rx + 14, by + 50);
    } else {
      const rh = Math.min(28, (bh - 34) / c.fires.length);
      c.fires.forEach((f, i) => {
        const y = by + 30 + i * rh;
        panel(rx + 10, y, rw - 20, rh - 4, C.raised, f.inWindow ? C.ok : C.rule);
        ctx.fillStyle = C.ink; ctx.fillText(`#${i + 1} ${f.iso}`, rx + 18, y + (rh - 4) * 0.65);
        ctx.fillStyle = C.info; ctx.fillText(`+${f.jitterS}s`, rx + rw - 135, y + (rh - 4) * 0.65);
        ctx.fillStyle = f.inWindow ? C.ok : C.muted;
        ctx.fillText(f.inWindow ? "IN WIN" : "outside", rx + rw - 76, y + (rh - 4) * 0.65);
      });
    }
  }

  function drawSchema() {
    const s = readSchema();
    const col = s.valid ? C.ok : C.fault;
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`SCHEMA VALIDATOR  ·  DRAFT-2020-12  ·  ${s.valid ? "VALID" : s.errorCount + " ERROR(S)"}`, 16, 26);
    ctx.fillStyle = col; ctx.font = MONO_SM;
    ctx.fillText(`$ref=${s.refCycle ? "CYCLE_GUARD" : "depth " + s.refDepth + "/" + s.maxRefDepth}  pattern=${s.pattern}  nfa=${s.nfaMatch ? "MATCH" : "NO"} (${s.nfaSteps} steps, peak ${s.nfaPeak}/${s.nfaStates} states)`, 16, 44);

    // Left: 12-rule Draft 2020-12 matrix + RFC 6901 pointers
    const lw = Math.floor((W - 40) * 0.58), py = 58, ph = H - py - 26;
    panel(16, py, lw, ph, C.face, col);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("DRAFT-2020-12 RULES & RFC 6901 POINTERS", 28, py + 18);
    const rh = Math.max(24, Math.floor((ph - 30) / 12));
    s.rules.forEach((r, i) => {
      const y = py + 26 + i * rh;
      panel(26, y, lw - 20, rh - 4, r.ok ? C.raised : "#2a1413", r.ok ? C.rule : C.fault);
      ctx.fillStyle = C.info; ctx.fillText(r.ptr, 34, y + (rh - 4) * 0.66);
      ctx.fillStyle = C.ink; ctx.fillText(r.label, 128, y + (rh - 4) * 0.66);
      ctx.fillStyle = r.ok ? C.ok : C.fault;
      ctx.fillText(r.ok ? "PASS" : "FAIL", lw - 52, y + (rh - 4) * 0.66);
    });

    // Right top: Thompson-NFA linear-time active-state chart
    const rx = 24 + lw, rw = W - rx - 16, nh = Math.floor(ph * 0.58);
    panel(rx, py, rw, nh, C.face, s.nfaMatch ? C.ok : C.warn);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`THOMPSON-NFA TRACE (${s.pattern})`, rx + 12, py + 18);
    ctx.fillStyle = C.sec;
    ctx.fillText(`input="${s.candidate}"  O(n*states) linear!`, rx + 12, py + 34);
    const gx = rx + 12, gy = py + 48, gw = rw - 24, gh = nh - 74;
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx, gy, gw, gh);
    const n = Math.max(1, s.nfaTrace.length), bw = gw / n;
    for (let i = 0; i < s.nfaTrace.length; i++) {
      const v = s.nfaTrace[i];
      const bh = Math.max(2, (v / Math.max(1, s.nfaStates)) * (gh - 6));
      ctx.fillStyle = v > 0 ? C.info : C.fault;
      ctx.fillRect(gx + i * bw + 1, gy + gh - bh, Math.max(2, bw - 2), bh);
      if (n <= 18) { ctx.fillStyle = C.sec; ctx.fillText(s.candidate[i] || "", gx + i * bw + 2, gy + gh + 12); }
    }

    // Right bottom: RFC 6901 error summary
    const ey = py + nh + 10, eh = ph - nh - 10;
    panel(rx, ey, rw, eh, C.face, s.errors.length === 0 ? C.ok : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`RFC 6901 ERROR POINTERS (${s.errors.length})`, rx + 12, ey + 18);
    if (s.errors.length === 0) {
      ctx.fillStyle = C.ok; ctx.fillText("All 12 constraints satisfied.", rx + 12, ey + 42);
    } else {
      const maxE = Math.min(s.errors.length, Math.floor((eh - 28) / 17));
      for (let i = 0; i < maxE; i++) {
        ctx.fillStyle = C.fault;
        ctx.fillText(`${s.errors[i].pointer}  (${s.errors[i].rule})`, rx + 12, ey + 36 + i * 17);
      }
    }
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawPeg();
    else if (mode === 1) drawGraph();
    else if (mode === 2) drawCron();
    else drawSchema();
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

    bindSel("ctl-p-preset", "p_preset");
    bind("ctl-p-maxd", "p_max_d"); bind("ctl-p-maxs", "p_max_st");
    bind("ctl-p-maxn", "p_max_nd"); bind("ctl-p-maxm", "p_max_mm");
    $("btn-p-parse").addEventListener("click", () => evalPeg($("ctl-p-in").value));
    $("btn-p-memo").addEventListener("click", () => dispatch("p_memo"));
    $("btn-p-lr").addEventListener("click", () => dispatch("p_lr"));

    bindSel("ctl-g-preset", "g_preset"); bindSel("ctl-g-algo", "g_algo");
    bind("ctl-g-src", "g_src"); bind("ctl-g-sink", "g_sink");
    bind("ctl-g-maxit", "g_max_it"); bind("ctl-g-ew", "g_extra_w");
    $("btn-g-eval").addEventListener("click", () => dispatch("g_eval"));
    $("btn-g-cyc").addEventListener("click", () => dispatch("g_cyc"));
    $("btn-g-neg").addEventListener("click", () => dispatch("g_neg"));

    bindSel("ctl-c-preset", "c_preset");
    $("ctl-c-preset").addEventListener("change", (e) => { $("ctl-c-expr").value = CRON_PRESETS[Number(e.target.value)] || ""; });
    $("btn-c-eval").addEventListener("click", () => evalCron($("ctl-c-expr").value));
    bind("ctl-c-yr", "c_yr"); bind("ctl-c-mo", "c_mo");
    bind("ctl-c-n", "c_n"); bind("ctl-c-jm", "c_jmax");
    bind("ctl-c-ws", "c_ws"); bind("ctl-c-we", "c_we");
    $("btn-c-leap").addEventListener("click", () => dispatch("c_leap"));
    $("btn-c-overnight").addEventListener("click", () => dispatch("c_overnight"));
    $("btn-c-step0").addEventListener("click", () => dispatch("c_step0"));

    bindSel("ctl-s-preset", "s_preset");
    $("btn-s-eval").addEventListener("click", () => evalSchema($("ctl-s-str").value));
    bind("ctl-s-num", "s_num"); bind("ctl-s-sl", "s_str_len");
    bind("ctl-s-an", "s_arr_n"); bind("ctl-s-mrd", "s_max_rd");
    $("btn-s-type").addEventListener("click", () => dispatch("s_type"));
    $("btn-s-uniq").addEventListener("click", () => dispatch("s_uniq"));
    $("btn-s-addl").addEventListener("click", () => dispatch("s_addl"));
    $("btn-s-cyc").addEventListener("click", () => dispatch("s_cyc"));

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
      const resp = await fetch("compiler_graph_studio.wasm");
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
      if (out) out.textContent = JSON.stringify({ ready: true, protocolVersion: "2024-11-05", tools: TOOLS.map((x) => x.name) }, null, 2);
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) { el.style.display = "block"; el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`; }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
