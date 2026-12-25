(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["build_dag", "workflow_fsm", "config_toml", "template_ast"];
  const MODE_TITLES = ["Build DAG", "Saga Workflow FSM", "Layered TOML / .env", "Template AST"];
  const DAG_NAMES = ["fetch_spec", "gen_schema", "compile_core", "compile_ui", "compile_cli", "run_unit", "bundle_assets", "package_release"];
  const DAG_ENVS = ["dev (-O0)", "release (-O2)", "lto (-Oz)"];
  const WF_STEPS = [
    { id: "reserve_inventory", kind: "Activity", comp: "release_inventory" },
    { id: "fork_fulfill", kind: "ParallelFork", comp: null },
    { id: "charge_payment", kind: "Activity", comp: "refund_payment" },
    { id: "book_shipping", kind: "Activity", comp: "cancel_shipment" },
    { id: "join_fulfill", kind: "BarrierJoin", comp: null },
    { id: "wait_approval", kind: "SignalWait", comp: null },
    { id: "dispatch_order", kind: "Activity", comp: "recall_dispatch" },
  ];
  const WF_STEP_STATUS = ["Pending", "Scheduled", "Running", "WaitingRetry", "WaitingSignal", "Completed", "Failed", "Compensating", "Compensated"];
  const WF_STATUS = ["Pending", "Running", "Compensating", "Completed", "Compensated", "Failed"];
  const WF_EVTS = ["WorkflowStarted", "StepScheduled", "StepStarted", "StepCompleted", "StepFailed", "RetryScheduled", "ForkOpened", "JoinSatisfied", "SignalReceived", "CompStarted", "CompCompleted", "WorkflowCompleted", "WorkflowCompensated"];
  const CFG_KEYS = ["server.host", "server.port", "server.workers", "server.tls", "db.pool_size", "db.password", "auth.api_token", "signing.secret_key", "cache.ttl_sec", "telemetry.sample_rate"];
  const CFG_LAYERS = ["Default", "File", ".env", "CLI"];
  const CFG_TYPES = ["string", "integer", "boolean", "float"];
  const TPL_ESC = ["Html", "Json", "None"];
  const TPL_FLTS = ["trim", "trim | upper", "trim | lower", "trim | truncate(24)"];

  const OFF = {
    D_TASKS: 1024, D_KEYS: 1280, D_CACHE: 1536, D_CYCLE: 1792, D_INP: 1856,
    W_STEPS: 2048, W_COMP: 2304, W_JRNL: 2432, W_WIRE: 18432,
    C_KEYS: 3072, C_SNAP: 20480,
    T_RAW: 22528, T_OUT: 23040,
  };

  const G = {
    MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5, MCP_CMDS: 6, MCP_CODE: 7,
    D_PRESET: 16, D_TASK_CNT: 17, D_EDGE_CNT: 18, D_WAVE_CNT: 19, D_MAX_WIDTH: 20, D_T1_MS: 21, D_TINF_MS: 22,
    D_SPEEDUP: 23, D_CP_LEN: 24, D_HITS: 25, D_MISSES: 26, D_SAVED_MS: 27, D_REBUILD_MS: 28,
    D_CYCLE_INJ: 29, D_CYCLE_FOUND: 30, D_CYCLE_LEN: 31, D_ENV_OPT: 32, D_DIRTY_IDX: 33, D_ERR_KIND: 34, D_SEEDED: 35, D_EVALS: 36,
    W_PRESET: 40, W_STATUS: 41, W_TICK: 42, W_FAIL_TGT: 43, W_MAX_RETRY: 44, W_EVT_CNT: 45,
    W_COMP_LEN: 46, W_COMP_DONE: 47, W_WIRE_LEN: 48, W_CRC32C: 49, W_CRC_FAULT: 50, W_CRC_OK: 51,
    W_LIVE_HASH: 52, W_REPLAY_HASH: 53, W_REPLAY_OK: 54, W_ERR_KIND: 55, W_CLOCK_MS: 56, W_EVALS: 57,
    C_PRESET: 64, C_LAY_DEF: 65, C_LAY_FILE: 66, C_LAY_ENV: 67, C_LAY_CLI: 68, C_DUP_INJ: 69, C_REDACT_ON: 70,
    C_KEY_CNT: 71, C_LAYER_CNT: 72, C_OVERRIDES: 73, C_SECRETS: 74, C_REDACTED: 75, C_LEAKS: 76,
    C_PARSE_OK: 77, C_ERR_KIND: 78, C_ERR_LINE: 79, C_SNAP_LEN: 80, C_SNAP_HASH: 81, C_EVALS: 82,
    T_PRESET: 88, T_ESC_MODE: 89, T_PAYLOAD: 90, T_IF_FLAG: 91, T_LOOP_CNT: 92, T_FILTER: 93, T_FUEL_LIM: 94,
    T_FUEL_USED: 95, T_ESCAPES: 96, T_OUT_LEN: 97, T_RAW_LEN: 98, T_OK: 99, T_ERR_KIND: 100,
    T_XSS_RAW: 101, T_IF_TAKEN: 102, T_ITERS: 103, T_OUT_HASH: 104, T_EVALS: 105,
  };

  const PARAM_IDS = {
    dag_preset: 0, dag_env: 1, dag_cycle: 2, dag_invalidate: 3,
    wf_preset: 10, wf_tick: 11, wf_fail_target: 12, wf_max_retry: 13, wf_crc_fault: 14,
    cfg_preset: 20, cfg_default: 21, cfg_file: 22, cfg_env: 23, cfg_cli: 24, cfg_dup_key: 25,
    tpl_preset: 30, tpl_escape: 31, tpl_payload: 32, tpl_if: 33, tpl_loops: 34, tpl_filter: 35, tpl_fuel: 36,
  };

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic Pipeline & Declarative Ops Studio snapshot across all 4 Wave CR modules.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (build_dag|workflow_fsm|config_toml|template_ast or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "dag_action", description: "Run Build DAG action (1=invalidate_input(arg=0..7), 2=toggle_cycle, 3=commit_cache, 4=clear_cache, 5=cycle_env, 6=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "workflow_action", description: "Run Saga Workflow FSM action (1=step_tick, 2=toggle_fail_unwind, 3=toggle_crc_corrupt, 4=run_terminal, 5=tick_1, 6=happy_path).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "config_action", description: "Run Layered TOML/.env Config action (1=toggle_default, 2=toggle_file, 3=toggle_env, 4=toggle_cli, 5=toggle_dup_key, 6=all_clean).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "template_action", description: "Run Sandboxed Template AST action (1=cycle_escape, 2=cycle_payload, 3=fuel_exhaustion, 4=toggle_if, 5=cycle_filter, 6=safe_reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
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
  function hexSlice(off, n) {
    const arr = new Uint8Array(memory.buffer, basePtr + off, n);
    let out = "";
    for (let i = 0; i < arr.length; i++) out += arr[i].toString(16).padStart(2, "0");
    return out;
  }
  function hexSpaced(off, n) {
    const arr = new Uint8Array(memory.buffer, basePtr + off, n);
    let out = "";
    for (let i = 0; i < arr.length; i++) out += (i ? " " : "") + arr[i].toString(16).padStart(2, "0");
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
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function formatCfgVal(k, ival, redacted) {
    if (redacted) return "[REDACTED]";
    if (k === 0) return ival === 0 ? '"127.0.0.1"' : '"0.0.0.0"';
    if (k === 3) return ival ? "true" : "false";
    if (k === 9) return (ival / 100).toFixed(2);
    return String(ival);
  }

  function readBuildDag() {
    const g = gU32(); const f = gF32();
    const raw = u32(OFF.D_TASKS, 8 * 8);
    const tasks = [];
    for (let i = 0; i < 8; i++) {
      const sha = hexSlice(OFF.D_KEYS + i * 32, 32);
      const cached = hexSlice(OFF.D_CACHE + i * 32, 32);
      const depMask = raw[i * 8 + 6];
      const deps = [];
      for (let d = 0; d < 8; d++) if ((depMask >> d) & 1) deps.push(d);
      tasks.push({
        index: i, name: DAG_NAMES[i], estMs: raw[i * 8], wave: raw[i * 8 + 1],
        esMs: raw[i * 8 + 2], efMs: raw[i * 8 + 3], onCriticalPath: raw[i * 8 + 4] !== 0,
        cacheHit: raw[i * 8 + 5] !== 0, deps, inputRev: raw[i * 8 + 7],
        actionKey: sha, shortKey: sha.slice(0, 12), cachedShortKey: cached.slice(0, 12),
      });
    }
    const cycLen = g[G.D_CYCLE_LEN];
    const cycRaw = u32(OFF.D_CYCLE, Math.min(16, cycLen));
    const cycleWitness = cycRaw.map((idx) => DAG_NAMES[idx] || `t${idx}`);
    return {
      preset: g[G.D_PRESET], taskCount: g[G.D_TASK_CNT], edgeCount: g[G.D_EDGE_CNT],
      waveCount: g[G.D_WAVE_CNT], maxWidth: g[G.D_MAX_WIDTH],
      t1Ms: g[G.D_T1_MS], tInfMs: g[G.D_TINF_MS], speedup: +f[G.D_SPEEDUP].toFixed(2),
      criticalPathLen: g[G.D_CP_LEN], cacheHits: g[G.D_HITS], cacheMisses: g[G.D_MISSES],
      savedMs: g[G.D_SAVED_MS], rebuildMs: g[G.D_REBUILD_MS],
      cycleInjected: g[G.D_CYCLE_INJ] !== 0, cycleDetected: g[G.D_CYCLE_FOUND] !== 0,
      errorKind: g[G.D_ERR_KIND] === 1 ? "CycleDetected" : "None",
      cycleWitness, cycleWitnessStr: cycleWitness.join(" -> "),
      envOpt: g[G.D_ENV_OPT], envName: DAG_ENVS[g[G.D_ENV_OPT]] || DAG_ENVS[1],
      dirtyIndex: g[G.D_DIRTY_IDX], cacheSeeded: g[G.D_SEEDED] !== 0,
      tasks, evals: g[G.D_EVALS],
    };
  }

  function readWorkflowFsm() {
    const g = gU32();
    const rawS = u32(OFF.W_STEPS, 7 * 6);
    const steps = WF_STEPS.map((meta, i) => ({
      index: i, id: meta.id, kind: meta.kind, compensation: meta.comp,
      statusId: rawS[i * 6 + 1], status: WF_STEP_STATUS[rawS[i * 6 + 1]] || "Pending",
      attempts: rawS[i * 6 + 2], retryDelayMs: rawS[i * 6 + 3],
      compStatus: ["None", "Armed", "Running", "Compensated"][rawS[i * 6 + 4]] || "None",
      completedSeq: rawS[i * 6 + 5],
    }));
    const compLen = g[G.W_COMP_LEN];
    const rawC = u32(OFF.W_COMP, compLen * 2);
    const compStack = [];
    for (let i = 0; i < compLen; i++) {
      const si = rawC[i * 2];
      compStack.push({
        stepIndex: si, stepId: WF_STEPS[si] ? WF_STEPS[si].id : `s${si}`,
        action: WF_STEPS[si] && WF_STEPS[si].comp ? WF_STEPS[si].comp : "noop",
        status: ["None", "Armed", "Running", "Compensated"][rawC[i * 2 + 1]] || "Armed",
      });
    }
    const evtCnt = g[G.W_EVT_CNT];
    const rawE = u32(OFF.W_JRNL, evtCnt * 4);
    const events = [];
    for (let i = 0; i < evtCnt; i++) {
      const si = rawE[i * 4 + 2];
      events.push({
        seq: rawE[i * 4], kind: WF_EVTS[rawE[i * 4 + 1]] || "Event",
        stepId: WF_STEPS[si] ? WF_STEPS[si].id : `s${si}`, tsMs: rawE[i * 4 + 3],
      });
    }
    return {
      preset: g[G.W_PRESET], statusId: g[G.W_STATUS], status: WF_STATUS[g[G.W_STATUS]] || "Pending",
      tick: g[G.W_TICK], failTarget: g[G.W_FAIL_TGT], maxRetries: g[G.W_MAX_RETRY],
      eventCount: evtCnt, compDepth: compLen, compDone: g[G.W_COMP_DONE],
      wireBytes: g[G.W_WIRE_LEN], crc32c: hex32(g[G.W_CRC32C]),
      crcFault: g[G.W_CRC_FAULT] !== 0, crcOk: g[G.W_CRC_OK] !== 0,
      liveHash: hex32(g[G.W_LIVE_HASH]), replayHash: hex32(g[G.W_REPLAY_HASH]),
      replayExact: g[G.W_REPLAY_OK] !== 0,
      errorKind: g[G.W_ERR_KIND] === 1 ? "CorruptCrc" : "None",
      clockMs: g[G.W_CLOCK_MS], wireHeadHex: hexSpaced(OFF.W_WIRE, Math.min(16, g[G.W_WIRE_LEN])),
      steps, compStack, events, evals: g[G.W_EVALS],
    };
  }

  function readConfigToml() {
    const g = gU32();
    const rawK = u32(OFF.C_KEYS, 10 * 8);
    const keys = CFG_KEYS.map((path, i) => {
      const win = rawK[i * 8];
      const histMask = rawK[i * 8 + 2];
      const history = [];
      for (let l = 0; l < 4; l++) if ((histMask >> l) & 1) history.push(CFG_LAYERS[l]);
      const isSecret = rawK[i * 8 + 4] !== 0;
      const redacted = rawK[i * 8 + 5] !== 0;
      const ival = rawK[i * 8 + 6];
      return {
        index: i, path, winningLayer: CFG_LAYERS[win] || "Default", winningLayerId: win,
        overrideCount: rawK[i * 8 + 1], history, valueType: CFG_TYPES[rawK[i * 8 + 3]] || "string",
        isSecret, redacted, displayValue: formatCfgVal(i, ival, redacted),
      };
    });
    const snapText = utf8Slice(OFF.C_SNAP, g[G.C_SNAP_LEN]);
    return {
      preset: g[G.C_PRESET],
      layers: {
        default: g[G.C_LAY_DEF] !== 0, file: g[G.C_LAY_FILE] !== 0,
        env: g[G.C_LAY_ENV] !== 0, cli: g[G.C_LAY_CLI] !== 0,
      },
      activeLayerCount: g[G.C_LAYER_CNT], keyCount: g[G.C_KEY_CNT],
      totalOverrides: g[G.C_OVERRIDES], secretCount: g[G.C_SECRETS],
      redactedCount: g[G.C_REDACTED], secretLeaks: g[G.C_LEAKS],
      duplicateInjected: g[G.C_DUP_INJ] !== 0, parseOk: g[G.C_PARSE_OK] !== 0,
      errorKind: g[G.C_ERR_KIND] === 1 ? "DuplicateKey" : "None",
      errorLine: g[G.C_ERR_LINE], snapshotBytes: g[G.C_SNAP_LEN],
      snapshotHash: hex32(g[G.C_SNAP_HASH]), snapshotText: snapText,
      keys, evals: g[G.C_EVALS],
    };
  }

  function readTemplateAst() {
    const g = gU32();
    const rawPayload = utf8Slice(OFF.T_RAW, g[G.T_RAW_LEN]);
    const renderedText = utf8Slice(OFF.T_OUT, g[G.T_OUT_LEN]);
    return {
      preset: g[G.T_PRESET], escapeModeId: g[G.T_ESC_MODE], escapeMode: TPL_ESC[g[G.T_ESC_MODE]] || "Html",
      payloadId: g[G.T_PAYLOAD], rawPayload, ifShowAlert: g[G.T_IF_FLAG] !== 0,
      loopCount: g[G.T_LOOP_CNT], filterId: g[G.T_FILTER], filterName: TPL_FLTS[g[G.T_FILTER]] || "trim",
      fuelLimit: g[G.T_FUEL_LIM], fuelUsed: g[G.T_FUEL_USED], escapesApplied: g[G.T_ESCAPES],
      outputBytes: g[G.T_OUT_LEN], ok: g[G.T_OK] !== 0,
      errorKind: g[G.T_ERR_KIND] === 1 ? "FuelExhausted" : "None",
      xssUnescapedCount: g[G.T_XSS_RAW], ifTaken: g[G.T_IF_TAKEN] !== 0,
      iterationsDone: g[G.T_ITERS], outputHash: hex32(g[G.T_OUT_HASH]),
      renderedText, evals: g[G.T_EVALS],
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const g = gU32(); const f = gF32();
    const mode = wasm.get_mode();
    return {
      ready: true, studio: "pipeline_ops_studio", milestone: 65,
      mode, modeName: MODES[mode] || "build_dag",
      frame: g[G.FRAME], running: g[G.RUN] !== 0, time: +f[G.TIME].toFixed(3),
      hash: hex32(wasm.get_hash()), edges, reducedMotion,
      imports: importCount, exports: exportCount, wasmBytes,
      mcpCommands: g[G.MCP_CMDS], mcpCode: g[G.MCP_CODE],
      build_dag: readBuildDag(), workflow_fsm: readWorkflowFsm(),
      config_toml: readConfigToml(), template_ast: readTemplateAst(),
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
    if (domain === "build_dag") wasm.dag_action(act, arg || 0);
    else if (domain === "workflow_fsm") wasm.workflow_action(act, arg || 0);
    else if (domain === "config_toml") wasm.config_action(act, arg || 0);
    else if (domain === "template_ast") wasm.template_action(act, arg || 0);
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
    else if (action === "reset") wasm.init_studio(6500);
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "pipeline_ops_studio", version: "1.0.0" }, capabilities: { tools: {} } };
    } else if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      result = { tools: TOOLS };
    } else if (method === "tools/call") {
      const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
      if (name === "get_state") { wasm.mcp_exec(6, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_mode") { const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase()); wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_param") { const pid = resolveParamId(a.id); const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value)); result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] }; }
      else if (name === "dag_action") { wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readBuildDag()) }] }; }
      else if (name === "workflow_action") { wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readWorkflowFsm()) }] }; }
      else if (name === "config_action") { wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readConfigToml()) }] }; }
      else if (name === "template_action") { wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readTemplateAst()) }] }; }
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
    if (titleEl && titleEl.firstChild) titleEl.firstChild.nodeValue = `${MODE_TITLES[mode]} `;
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      const tab = $(`mode-${i}`); if (tab) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
      toggleClass(`grp-${i}`, "hidden", i !== mode);
    }

    const dg = readBuildDag(); const wf = readWorkflowFsm(); const cf = readConfigToml(); const tp = readTemplateAst();
    setText("k0-v", dg.cycleDetected ? "ERR CycleDetected" : `${dg.waveCount}w · ${dg.speedup}x · Hit ${dg.cacheHits}/8`);
    setText("k1-v", `${wf.status} · comp ${wf.compDone}/${wf.compDepth} · CRC=${wf.replayExact ? "EXACT" : wf.errorKind}`);
    setText("k2-v", `${cf.parseOk ? "OK" : cf.errorKind} · ${cf.activeLayerCount} layers · leaks=${cf.secretLeaks}`);
    setText("k3-v", tp.ok ? `${tp.escapeMode} · esc=${tp.escapesApplied} · fuel=${tp.fuelUsed}/${tp.fuelLimit}` : `ERR ${tp.errorKind} (${tp.fuelUsed}/${tp.fuelLimit})`);

    // Mode 0
    setVal("ctl-d-preset", String(dg.preset));
    setVal("ctl-d-env", String(dg.envOpt));
    setText("btn-d-cycle", `Cycle Witness: ${dg.cycleInjected ? "INJECTED" : "OFF"}`);
    toggleClass("btn-d-cycle", "fault", dg.cycleInjected);

    // Mode 1
    setVal("ctl-w-preset", String(wf.preset));
    setVal("ctl-w-fail", String(wf.failTarget));
    setVal("ctl-w-tick", String(wf.tick)); setText("v-w-tick", `${wf.tick} / 12`);
    setVal("ctl-w-retry", String(wf.maxRetries)); setText("v-w-retry", String(wf.maxRetries));
    setText("btn-w-crc", `Corrupt CRC32C: ${wf.crcFault ? "INJECTED" : "OFF"}`);
    toggleClass("btn-w-crc", "fault", wf.crcFault);

    // Mode 2
    setVal("ctl-c-preset", String(cf.preset));
    setText("btn-c-def", `Default: ${cf.layers.default ? "ON" : "OFF"}`);
    toggleClass("btn-c-def", "ok", cf.layers.default);
    setText("btn-c-file", `File: ${cf.layers.file ? "ON" : "OFF"}`);
    toggleClass("btn-c-file", "ok", cf.layers.file);
    setText("btn-c-env", `.env: ${cf.layers.env ? "ON" : "OFF"}`);
    toggleClass("btn-c-env", "ok", cf.layers.env);
    setText("btn-c-cli", `CLI: ${cf.layers.cli ? "ON" : "OFF"}`);
    toggleClass("btn-c-cli", "ok", cf.layers.cli);
    setText("btn-c-dup", `DuplicateKey Guard: ${cf.duplicateInjected ? "REJECTED" : "CLEAN"}`);
    toggleClass("btn-c-dup", "fault", cf.duplicateInjected);

    // Mode 3
    setVal("ctl-t-preset", String(tp.preset));
    setVal("ctl-t-esc", String(tp.escapeModeId));
    setVal("ctl-t-pay", String(tp.payloadId));
    setVal("ctl-t-flt", String(tp.filterId));
    setVal("ctl-t-loop", String(tp.loopCount)); setText("v-t-loop", String(tp.loopCount));
    setVal("ctl-t-fuel", String(tp.fuelLimit)); setText("v-t-fuel", String(tp.fuelLimit));
    setText("btn-t-if", `{% if alert %}: ${tp.ifShowAlert ? "ON" : "OFF"}`);
    toggleClass("btn-t-if", "ok", tp.ifShowAlert);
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
    wasm.init_studio(6500);
    return { importCount, exportCount, wasmBytes, exports: exportsList.map((e) => e.name) };
  }

  const api = {
    snapshot, setMode, step, dispatch, setParam, runAction,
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

  function drawBuildDag() {
    const d = readBuildDag();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`BUILD DAG (bm_build_dag)  ·  ${d.waveCount} KAHN WAVES  ·  T_1=${d.t1Ms}ms  ·  T_inf=${d.tInfMs}ms  ·  SPEEDUP=${d.speedup}x`, 16, 26);
    ctx.fillStyle = d.cycleDetected ? C.fault : C.ok; ctx.font = MONO_SM;
    ctx.fillText(d.cycleDetected
      ? `FAIL-CLOSED REJECT: CycleDetected (${d.cycleWitnessStr})  ·  env=${d.envName}`
      : `DAG=ACYCLIC  env=${d.envName}  cache=${d.cacheHits} HIT / ${d.cacheMisses} MISS  saved=${d.savedMs}ms  rebuild=${d.rebuildMs}ms`, 16, 44);

    // Left: Kahn Parallel Waves & Critical Path Timeline
    const ty = 56, th = H - 84, lw = Math.floor((W - 40) * 0.52);
    panel(16, ty, lw, th, C.face, d.cycleDetected ? C.fault : C.rule);
    if (d.cycleDetected) {
      ctx.fillStyle = C.fault; ctx.fillText("CYCLE WITNESS REJECTION (KAHN UNSCHEDULED SUBGRAPH)", 28, ty + 20);
      ctx.fillStyle = "rgba(255,129,118,0.16)";
      ctx.fillRect(28, ty + 34, lw - 24, 54);
      ctx.strokeStyle = C.fault; ctx.strokeRect(28, ty + 34, lw - 24, 54);
      ctx.fillStyle = C.fault;
      ctx.fillText("DagError::CycleDetected", 38, ty + 54);
      ctx.fillStyle = C.ink;
      ctx.fillText(d.cycleWitnessStr, 38, ty + 74);
      ctx.fillStyle = C.muted;
      ctx.fillText("Cycle path rotated to canonical minimum node id. Clear cycle to resume wave scheduling.", 28, ty + 110);
    } else {
      ctx.fillStyle = C.muted; ctx.fillText(`KAHN PARALLEL WAVES & CRITICAL PATH (orange=CP, green=CACHE HIT, red=MISS)`, 28, ty + 18);
      const scale = d.tInfMs > 0 ? (lw - 130) / d.tInfMs : 1;
      d.tasks.forEach((t, i) => {
        const y = ty + 36 + i * 38;
        ctx.fillStyle = t.onCriticalPath ? C.signal : C.sec;
        ctx.fillText(`W${t.wave} ${t.name}`, 24, y + 14);
        const bx = 132 + Math.floor(t.esMs * scale);
        const bw = Math.max(18, Math.floor(t.estMs * scale));
        ctx.fillStyle = t.cacheHit ? "rgba(155,216,178,0.22)" : "rgba(255,113,61,0.28)";
        ctx.fillRect(bx, y, bw, 22);
        ctx.strokeStyle = t.onCriticalPath ? C.signal : t.cacheHit ? C.ok : C.warn;
        ctx.lineWidth = t.onCriticalPath ? 2 : 1;
        ctx.strokeRect(bx, y, bw, 22);
        ctx.lineWidth = 1;
        ctx.fillStyle = C.ink;
        ctx.fillText(`${t.estMs}ms ${t.cacheHit ? "HIT" : "MISS"}${t.onCriticalPath ? " ★CP" : ""}`, bx + 5, y + 14);
      });
    }

    // Right: SHA-256 Transitive Action Keys & Cache Table
    const rx = 24 + lw, rw = W - rx - 16, rth = Math.floor(th * 0.68);
    panel(rx, ty, rw, rth, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("FIPS-180-4 SHA-256 ACTION KEYS (TRANSITIVE)", rx + 12, ty + 18);
    d.tasks.forEach((t, i) => {
      const y = ty + 38 + i * 28;
      const dirty = d.dirtyIndex === i;
      ctx.fillStyle = dirty ? "rgba(246,203,115,0.18)" : "#121518";
      ctx.fillRect(rx + 10, y - 13, rw - 20, 22);
      ctx.strokeStyle = dirty ? C.warn : t.cacheHit ? C.ok : C.signal;
      ctx.strokeRect(rx + 10, y - 13, rw - 20, 22);
      ctx.fillStyle = t.cacheHit ? C.ok : C.signal;
      ctx.fillText(t.cacheHit ? "HIT " : "MISS", rx + 16, y + 1);
      ctx.fillStyle = C.ink;
      ctx.fillText(`${t.name.padEnd(15, " ")} sha256=${t.shortKey} r${t.inputRev}`, rx + 52, y + 1);
    });

    // Right Bottom: Metrics Receipt
    const rby = ty + rth + 8, rbh = th - rth - 8;
    panel(rx, rby, rw, rbh, C.face, d.cycleDetected ? C.fault : C.ok);
    ctx.fillStyle = C.info; ctx.fillText("CRITICAL PATH & INCREMENTAL CACHE RECEIPT", rx + 12, rby + 18);
    const lines = [
      `T_1 (total work)  = ${d.t1Ms} ms   ·  T_inf (span) = ${d.tInfMs} ms`,
      `Parallel Speedup  = ${d.speedup}x  ·  Max Wave Width = ${d.maxWidth}`,
      `Incremental Cache = ${d.cacheHits} HIT (${d.savedMs}ms saved) / ${d.cacheMisses} MISS (${d.rebuildMs}ms)`,
      `Domain Tag        = bm.build.action.v1 · dirty=${d.dirtyIndex < 8 ? DAG_NAMES[d.dirtyIndex] : "none"}`,
    ];
    lines.forEach((ln, i) => { ctx.fillStyle = i === 2 ? C.ok : C.sec; ctx.fillText(ln, rx + 12, rby + 38 + i * 19); });
  }

  function drawWorkflowFsm() {
    const w = readWorkflowFsm();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`SAGA WORKFLOW FSM (bm_workflow_fsm)  ·  STATUS=${w.status.toUpperCase()}  ·  TICK=${w.tick}/12  ·  EVENTS=${w.eventCount}`, 16, 26);
    ctx.fillStyle = w.replayExact ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`WFJ1=${w.wireBytes}B  CRC32C=${w.crc32c}(${w.crcOk ? "OK" : "CorruptCrc"})  live=${w.liveHash}  replay=${w.replayHash}  exact=${w.replayExact}`, 16, 44);

    // Top: 7-Step ParallelFork / BarrierJoin Workflow Graph
    const ty = 56, th = Math.floor((H - 126) * 0.48);
    panel(16, ty, W - 32, th, C.face, w.crcOk ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText("WORKFLOW DAG: Activity -> ParallelFork -> [charge_payment || book_shipping] -> BarrierJoin -> SignalWait -> dispatch_order", 28, ty + 18);
    const colW = (W - 60) / 6;
    const coords = [
      [0, 0.5], [1, 0.5], [2, 0.22], [2, 0.78], [3, 0.5], [4, 0.5], [5, 0.5],
    ];
    const edgesWf = [[0, 1], [1, 2], [1, 3], [2, 4], [3, 4], [4, 5], [5, 6]];
    const nodePos = (idx) => {
      const [cx, cy] = coords[idx];
      return { x: 28 + cx * colW + colW * 0.5, y: ty + 28 + cy * (th - 42) };
    };
    ctx.strokeStyle = C.edge; ctx.lineWidth = 1.5;
    edgesWf.forEach(([a, b]) => {
      const pa = nodePos(a), pb = nodePos(b);
      ctx.beginPath(); ctx.moveTo(pa.x + 56, pa.y); ctx.lineTo(pb.x - 56, pb.y); ctx.stroke();
    });
    ctx.lineWidth = 1;
    w.steps.forEach((s, i) => {
      const p = nodePos(i);
      const bw = Math.min(130, colW - 14), bh = 46;
      const col = s.status === "Completed" ? C.ok : s.status === "Failed" ? C.fault : s.status === "Compensated" || s.status === "Compensating" ? C.warn : s.status === "Running" ? C.signal : C.rule;
      ctx.fillStyle = s.status === "Failed" ? "rgba(255,129,118,0.22)" : s.status === "Compensated" ? "rgba(246,203,115,0.18)" : "#12161a";
      ctx.fillRect(p.x - bw / 2, p.y - bh / 2, bw, bh);
      ctx.strokeStyle = col; ctx.strokeRect(p.x - bw / 2, p.y - bh / 2, bw, bh);
      ctx.fillStyle = C.ink; ctx.fillText(s.id.slice(0, 16), p.x - bw / 2 + 6, p.y - 6);
      ctx.fillStyle = col; ctx.fillText(`${s.status} (a=${s.attempts})`, p.x - bw / 2 + 6, p.y + 9);
      ctx.fillStyle = C.muted; ctx.fillText(s.retryDelayMs ? `retry=${s.retryDelayMs}ms` : s.kind, p.x - bw / 2 + 6, p.y + 20);
    });

    // Bottom Left: LIFO Saga Compensation Stack & Event Journal
    const by = ty + th + 8, bh = H - by - 26, lw = Math.floor((W - 40) * 0.50);
    panel(16, by, lw, bh, C.face, C.rule);
    ctx.fillStyle = C.warn; ctx.fillText(`LIFO SAGA COMPENSATION STACK (${w.compDone}/${w.compDepth} UNWOUND)`, 28, by + 18);
    if (w.compStack.length === 0) {
      ctx.fillStyle = C.muted; ctx.fillText("Stack empty — step workflow to arm compensations.", 28, by + 40);
    } else {
      for (let i = w.compStack.length - 1; i >= 0; i--) {
        const c = w.compStack[i];
        const row = (w.compStack.length - 1 - i);
        const y = by + 36 + row * 24;
        const done = c.status === "Compensated";
        ctx.fillStyle = done ? "rgba(246,203,115,0.18)" : "#121518";
        ctx.fillRect(28, y - 12, lw - 24, 19);
        ctx.strokeStyle = done ? C.warn : C.info;
        ctx.strokeRect(28, y - 12, lw - 24, 19);
        ctx.fillStyle = done ? C.warn : C.ink;
        ctx.fillText(`LIFO #${row + 1}  ${c.action}  (${c.stepId})  [${c.status}]`, 36, y + 1);
      }
    }
    ctx.fillStyle = C.muted; ctx.fillText("RECENT JOURNAL EVENTS:", 28, by + 124);
    w.events.slice(-4).forEach((ev, i) => {
      ctx.fillStyle = ev.kind.includes("Failed") ? C.fault : ev.kind.includes("Comp") ? C.warn : C.sec;
      ctx.fillText(`#${ev.seq} ${ev.kind} @ ${ev.stepId} (${ev.tsMs}ms)`, 28, by + 142 + i * 16);
    });

    // Bottom Right: WFJ1 Binary Journal & CRC32C Replay Receipt
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, w.replayExact ? C.ok : C.fault);
    ctx.fillStyle = C.info; ctx.fillText("WFJ1 BINARY JOURNAL & BIT-EXACT CRC32C REPLAY", rx + 12, by + 18);
    const lines = [
      `Wire Format     : WFJ1 v1 · ${w.wireBytes} bytes (${w.eventCount} events)`,
      `Castagnoli CRC  : ${w.crc32c} [${w.crcOk ? "PASS" : "FAIL: CorruptCrc"}]`,
      `Live FNV Hash   : ${w.liveHash}`,
      `Replay FNV Hash : ${w.replayHash}`,
      `Bit-Exact Proof : ${w.replayExact ? "PASS (live_hash == replay_hash)" : "REJECTED (fail-closed)"}`,
      `wire[0..15]     : ${w.wireHeadHex}`,
    ];
    lines.forEach((ln, i) => {
      ctx.fillStyle = ln.includes("FAIL") || ln.includes("REJECTED") ? C.fault : ln.includes("PASS") ? C.ok : C.sec;
      ctx.fillText(ln, rx + 12, by + 40 + i * 22);
    });
  }

  function drawConfigToml() {
    const c = readConfigToml();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`LAYERED TOML & .env CONFIG (bm_config_toml)  ·  ${c.activeLayerCount}/4 LAYERS  ·  ${c.totalOverrides} OVERRIDES  ·  LEAKS=${c.secretLeaks}`, 16, 26);
    ctx.fillStyle = c.parseOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(c.parseOk
      ? `STRICT PARSER=PASS  redacted=${c.redactedCount}/${c.secretCount} secrets  secret_leaks=${c.secretLeaks}  snapshot=${c.snapshotBytes}B (${c.snapshotHash})`
      : `FAIL-CLOSED REJECT: ConfigError::DuplicateKey @ line ${c.errorLine} (duplicate server.port in [server])`, 16, 44);

    // Top: Precedence Layers Strip
    const ty = 56, lh = 48;
    panel(16, ty, W - 32, lh, C.face, c.parseOk ? C.rule : C.fault);
    const layFlags = [c.layers.default, c.layers.file, c.layers.env, c.layers.cli];
    const layLabels = ["0: Default (base)", "1: File (config.toml)", "2: .env (secrets+env)", "3: CLI (--set)"];
    const bw = (W - 76) / 4;
    layLabels.forEach((lbl, i) => {
      const x = 28 + i * (bw + 8);
      ctx.fillStyle = layFlags[i] ? "rgba(155,216,178,0.16)" : "#111316";
      ctx.fillRect(x, ty + 10, bw, 28);
      ctx.strokeStyle = layFlags[i] ? C.ok : C.rule;
      ctx.strokeRect(x, ty + 10, bw, 28);
      ctx.fillStyle = layFlags[i] ? C.ok : C.muted;
      ctx.fillText(`${lbl}  [${layFlags[i] ? "ON" : "OFF"}]`, x + 8, ty + 28);
    });

    // Bottom Left: Per-Key Provenance Table (10 keys)
    const by = ty + lh + 8, bh = H - by - 26, lw = Math.floor((W - 40) * 0.62);
    panel(16, by, lw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("PER-KEY PROVENANCE TABLE & [REDACTED] SECRET MASKING", 28, by + 18);
    c.keys.forEach((k, i) => {
      const y = by + 38 + i * 28;
      ctx.fillStyle = k.isSecret ? "rgba(255,113,61,0.12)" : "#121518";
      ctx.fillRect(24, y - 13, lw - 16, 22);
      ctx.strokeStyle = k.isSecret ? C.signal : C.rule;
      ctx.strokeRect(24, y - 13, lw - 16, 22);
      ctx.fillStyle = C.ink; ctx.fillText(k.path.padEnd(22, " "), 32, y + 1);
      ctx.fillStyle = k.isSecret ? C.signal : C.ok; ctx.fillText(k.displayValue.padEnd(13, " "), 175, y + 1);
      ctx.fillStyle = C.info; ctx.fillText(`win=${k.winningLayer.padEnd(7, " ")}`, 270, y + 1);
      ctx.fillStyle = C.muted; ctx.fillText(`hist=[${k.history.join(">")}]`, 352, y + 1);
    });

    // Bottom Right: Redacted Snapshot Buffer & Duplicate-Key Guard
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, c.parseOk ? C.ok : C.fault);
    ctx.fillStyle = C.info; ctx.fillText("REDACTED SNAPSHOT AUDIT (WASM LINEAR MEM)", rx + 12, by + 18);
    const meta = [
      `Parser Status : ${c.parseOk ? "PASS (strict TOML v1.0)" : `ERR DuplicateKey @ L${c.errorLine}`}`,
      `Secret Masking: ${c.redactedCount}/${c.secretCount} keys -> [REDACTED]`,
      `Leak ByteScan : ${c.secretLeaks} leaks (0 raw secrets)`,
      `Snapshot Hash : ${c.snapshotHash} (${c.snapshotBytes}B)`,
      "--- LIVE WASM BUFFER (OFF_C_SNAP) ---",
    ];
    meta.forEach((ln, i) => {
      ctx.fillStyle = ln.includes("ERR") ? C.fault : ln.includes("0 leaks") || ln.includes("PASS") ? C.ok : C.sec;
      ctx.fillText(ln, rx + 12, by + 38 + i * 20);
    });
    const snapLines = c.snapshotText.split("\n").filter(Boolean);
    snapLines.slice(0, 10).forEach((ln, i) => {
      ctx.fillStyle = ln.includes("[REDACTED]") ? C.signal : C.muted;
      ctx.fillText(ln, rx + 12, by + 144 + i * 16);
    });
  }

  function drawTemplateAst() {
    const t = readTemplateAst();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`SANDBOXED TEMPLATE AST (bm_template_ast)  ·  ESCAPE=${t.escapeMode.toUpperCase()}  ·  FILTER=${t.filterName}  ·  FUEL=${t.fuelUsed}/${t.fuelLimit}`, 16, 26);
    ctx.fillStyle = !t.ok ? C.fault : t.xssUnescapedCount > 0 ? C.warn : C.ok; ctx.font = MONO_SM;
    ctx.fillText(!t.ok
      ? `FAIL-CLOSED HALT: TemplateError::${t.errorKind} (fuel=${t.fuelUsed} > limit=${t.fuelLimit}; partial output suppressed)`
      : `RENDER=OK  escapes_applied=${t.escapesApplied}  xss_unescaped_tags=${t.xssUnescapedCount}  iters=${t.iterationsDone}/${t.loopCount}  out=${t.outputBytes}B`, 16, 44);

    // Top: Pipeline AST + Fuel Budget Gauge
    const ty = 56, th = 96;
    panel(16, ty, W - 32, th, C.face, !t.ok ? C.fault : C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("TEMPLATE PIPELINE:  {% if show_alert %}[ALERT] {{ payload | filter }}{% endif %}  +  {% for i in 1..N %}#i: {{ payload | filter }}{% endfor %}", 28, ty + 20);
    const ratio = Math.min(1, t.fuelUsed / Math.max(1, t.fuelLimit));
    const gx = 28, gy = ty + 34, gw = W - 56, gh = 22;
    ctx.fillStyle = "#121518"; ctx.fillRect(gx, gy, gw, gh);
    ctx.fillStyle = !t.ok ? C.fault : ratio > 0.75 ? C.warn : C.ok;
    ctx.fillRect(gx, gy, Math.floor(gw * ratio), gh);
    ctx.strokeStyle = !t.ok ? C.fault : C.edge; ctx.strokeRect(gx, gy, gw, gh);
    ctx.fillStyle = C.ink;
    ctx.fillText(`FUEL METER: ${t.fuelUsed} / ${t.fuelLimit} units (${Math.round(ratio * 100)}%)  ·  if_taken=${t.ifTaken}  ·  loop_iters=${t.iterationsDone}/${t.loopCount}`, gx + 8, gy + 15);
    ctx.fillStyle = C.sec;
    ctx.fillText(`Untrusted Raw Input (${t.rawPayload.length}B): ${t.rawPayload}`, 28, ty + 78);

    // Bottom Left: Escaping & XSS Defense Summary
    const by = ty + th + 8, bh = H - by - 26, lw = Math.floor((W - 40) * 0.42);
    panel(16, by, lw, bh, C.face, !t.ok ? C.fault : t.xssUnescapedCount > 0 ? C.warn : C.ok);
    ctx.fillStyle = C.info; ctx.fillText("SANDBOX & XSS AUTO-ESCAPE AUDIT", 28, by + 18);
    const audit = [
      `Escape Mode   : ${t.escapeMode} (${t.escapeMode === "Html" ? "& < > \" '" : t.escapeMode === "Json" ? "\\ \" \\u003c \\u003e \\u0026" : "NONE - RAW"})`,
      `Filter Chain  : ${t.filterName}`,
      `Escapes Count : ${t.escapesApplied} characters neutralized`,
      `Raw XSS Tags  : ${t.xssUnescapedCount} ${t.xssUnescapedCount === 0 ? "(SAFE)" : "(UNSAFE - SWITCH TO Html/Json!)"}`,
      `Fuel Guard    : ${t.ok ? `PASS (${t.fuelUsed}/${t.fuelLimit})` : "FAIL-CLOSED FuelExhausted"}`,
      `Output Digest : ${t.outputHash} (${t.outputBytes}B)`,
    ];
    audit.forEach((ln, i) => {
      ctx.fillStyle = ln.includes("FAIL") || ln.includes("UNSAFE") ? C.fault : ln.includes("SAFE") || ln.includes("PASS") ? C.ok : C.sec;
      ctx.fillText(ln, 28, by + 42 + i * 24);
    });

    // Bottom Right: Live Rendered UTF-8 Output from WASM Linear Memory
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, !t.ok ? C.fault : C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`LIVE RENDERED UTF-8 OUTPUT (WASM OFF_T_OUT · ${t.outputBytes}B)`, rx + 12, by + 18);
    if (!t.ok) {
      ctx.fillStyle = C.fault;
      ctx.fillText("TemplateError::FuelExhausted — evaluator halted fail-closed.", rx + 12, by + 46);
      ctx.fillStyle = C.muted;
      ctx.fillText("Partial rendered bytes cleared (0B emitted). Increase Fuel Budget or reduce Loop Count.", rx + 12, by + 68);
    } else {
      const lines = t.renderedText.split("\n").filter(Boolean);
      lines.slice(0, 14).forEach((ln, i) => {
        ctx.fillStyle = t.xssUnescapedCount > 0 ? C.warn : C.ok;
        ctx.fillText(ln.slice(0, 68), rx + 12, by + 40 + i * 18);
      });
    }
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawBuildDag();
    else if (mode === 1) drawWorkflowFsm();
    else if (mode === 2) drawConfigToml();
    else drawTemplateAst();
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

    // Mode 0
    bindSel("ctl-d-preset", "dag_preset"); bindSel("ctl-d-env", "dag_env");
    $("btn-d-inv0").addEventListener("click", () => runAction("build_dag", 1, 0));
    $("btn-d-inv1").addEventListener("click", () => runAction("build_dag", 1, 1));
    $("btn-d-inv2").addEventListener("click", () => runAction("build_dag", 1, 2));
    $("btn-d-inv3").addEventListener("click", () => runAction("build_dag", 1, 3));
    $("btn-d-cycle").addEventListener("click", () => runAction("build_dag", 2, 0));
    $("btn-d-seed").addEventListener("click", () => runAction("build_dag", 3, 0));
    $("btn-d-clear").addEventListener("click", () => runAction("build_dag", 4, 0));

    // Mode 1
    bindSel("ctl-w-preset", "wf_preset"); bindSel("ctl-w-fail", "wf_fail_target");
    bind("ctl-w-tick", "wf_tick"); bind("ctl-w-retry", "wf_max_retry");
    $("btn-w-step").addEventListener("click", () => runAction("workflow_fsm", 1, 0));
    $("btn-w-fail").addEventListener("click", () => runAction("workflow_fsm", 2, 6));
    $("btn-w-crc").addEventListener("click", () => runAction("workflow_fsm", 3, 0));
    $("btn-w-end").addEventListener("click", () => runAction("workflow_fsm", 4, 0));
    $("btn-w-zero").addEventListener("click", () => runAction("workflow_fsm", 5, 0));
    $("btn-w-happy").addEventListener("click", () => runAction("workflow_fsm", 6, 0));

    // Mode 2
    bindSel("ctl-c-preset", "cfg_preset");
    $("btn-c-def").addEventListener("click", () => runAction("config_toml", 1, 0));
    $("btn-c-file").addEventListener("click", () => runAction("config_toml", 2, 0));
    $("btn-c-env").addEventListener("click", () => runAction("config_toml", 3, 0));
    $("btn-c-cli").addEventListener("click", () => runAction("config_toml", 4, 0));
    $("btn-c-dup").addEventListener("click", () => runAction("config_toml", 5, 0));
    $("btn-c-clean").addEventListener("click", () => runAction("config_toml", 6, 0));

    // Mode 3
    bindSel("ctl-t-preset", "tpl_preset"); bindSel("ctl-t-esc", "tpl_escape");
    bindSel("ctl-t-pay", "tpl_payload"); bindSel("ctl-t-flt", "tpl_filter");
    bind("ctl-t-loop", "tpl_loops"); bind("ctl-t-fuel", "tpl_fuel");
    $("btn-t-esc").addEventListener("click", () => runAction("template_ast", 1, 0));
    $("btn-t-if").addEventListener("click", () => runAction("template_ast", 4, 0));
    $("btn-t-fuel").addEventListener("click", () => runAction("template_ast", 3, 0));
    $("btn-t-safe").addEventListener("click", () => runAction("template_ast", 6, 0));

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

  async function boot() {
    resize();
    bindEvents();
    const qs = new URLSearchParams(window.location.search);
    const qEdges = qs.get("edges"); if (qEdges) setEdges(qEdges);
    if (qs.get("reduced") === "1") setReducedMotion(true);
    try {
      const resp = await fetch("pipeline_ops_studio.wasm");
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
      if (out) out.textContent = JSON.stringify({ ready: true, protocolVersion: "2024-11-05", studio: "pipeline_ops_studio", tools: TOOLS.map((x) => x.name) }, null, 2);
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) { el.style.display = "block"; el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`; }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
