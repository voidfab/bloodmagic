(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["bridge", "inspector", "dock", "flamegraph"];
  const MODE_TITLES = ["GPUI Bridge", "AI Inspector", "Dock v2", "Flamegraph"];
  const STAGES = ["ACQUIRE", "RENDER", "PRESENT", "RELEASE"];
  const SLOT_STATES = ["FREE", "ACQUIRED", "RENDERED", "PRESENT"];
  const THEMES = [
    { name: "PostIndustrial", bed: "#050607", face: "#0e1012", ink: "#f3f2eb", accent: "#ff713d", sec: "#9ccbdb" },
    { name: "PaperLight", bed: "#f2efe8", face: "#e6e1d6", ink: "#1b1e21", accent: "#d14b1c", sec: "#2e5c6e" },
    { name: "AmberCRT", bed: "#0c0802", face: "#181004", ink: "#ffbe55", accent: "#ff8c1a", sec: "#d99b38" },
    { name: "CoolSlate", bed: "#080c12", face: "#111923", ink: "#dde7f0", accent: "#58b4e3", sec: "#8fd0b3" },
  ];
  const QUERIES = ["all", "role:button", "role:slider", "state:focused", "state:dirty"];
  const ROLES = ["root", "panel", "button", "slider", "canvas", "text"];
  const ZONES = ["CENTER", "LEFT", "RIGHT", "TOP", "BOTTOM"];
  const TRACKS = ["CPU_UI", "CPU_LAY", "GPU_RND", "GPU_CMP"];
  const VERDICTS = ["PASS", "WARN", "REGRESS"];

  const C = {
    bed: "#050607",
    face: "#0e1012",
    raised: "#1b1e21",
    ink: "#f3f2eb",
    sec: "#c5cbcb",
    muted: "#9da7aa",
    rule: "#303539",
    edge: "#687175",
    signal: "#ff713d",
    ok: "#9bd8b2",
    warn: "#f6cb73",
    fault: "#ff8176",
    info: "#9ccbdb",
  };

  const PARAM_IDS = {
    b_theme: 0, theme: 0,
    b_load: 1, load: 1,
    b_mailbox: 2, mailbox: 2,
    a_query: 3, query: 3,
    a_fault: 4, fault: 4,
    d_ratio: 5, ratio: 5,
    d_orient: 6, orient: 6,
    d_tearoff: 7, tearoff: 7,
    d_ptr_x: 8, ptr_x: 8,
    d_ptr_y: 9, ptr_y: 9,
    f_budget_ms: 10, budget_ms: 10, budget: 10,
    f_stress: 11, stress: 11,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    B_STAGE: 4, B_THEME: 5, B_LOAD: 6, B_FENCE: 7, B_DROPS: 8,
    B_CMD_FILL: 9, B_INP_FILL: 10, B_ACQ_IDX: 11, B_PRE_IDX: 12, B_PRESENTED: 13, B_MAILBOX: 14,
    A_QUERY: 16, A_MUT_COUNT: 17, A_DIFF_COUNT: 18, A_MATCH_COUNT: 19,
    A_SCRIPT_PASS: 20, A_SCRIPT_FAIL: 21, A_FAULT_INJ: 22, A_SCRIPT_RUNS: 23, A_TREE_VER: 24, A_SELECTED: 25,
    D_RATIO: 28, D_ORIENT: 29, D_TEAROFF: 30, D_PTR_X: 31, D_PTR_Y: 32,
    D_ZONE: 33, D_OVERLAP: 34, D_PANE_CNT: 35, D_FLOAT_X: 36, D_FLOAT_Y: 37,
    F_BUDGET_MS: 40, F_STRESS: 41, F_TRACKS: 42, F_P50: 43, F_P95: 44, F_P99: 45,
    F_REGRESS: 46, F_PASS: 47, F_WORST_MS: 48, F_SPAN_CNT: 49, F_VERDICT: 50, F_SAMPLES: 51,
    MCP_CMDS: 52, MCP_CODE: 53, MCP_OP: 54, CLICKS: 55,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across all 4 GPUI/Agent/Dock/Flamegraph engines.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (bridge|inspector|dock|flamegraph or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "swapchain_step", description: "Advance triple-buffer swapchain Acquire->Render->Present->Release stage.", inputSchema: { type: "object", properties: {} } },
    { name: "ai_mutate", description: "Simulate widget-tree mutation and compute diff count.", inputSchema: { type: "object", properties: {} } },
    { name: "ai_replay", description: "Replay semantic action script and record pass/fail.", inputSchema: { type: "object", properties: {} } },
    { name: "step", description: "Advance studio simulation by dt seconds.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
    { name: "reset", description: "Reset studio to seed defaults.", inputSchema: { type: "object", properties: {} } },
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

  const MONO_SM = '10px "JetBrains Mono", ui-monospace, monospace';
  const DISPLAY = '600 13px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif';

  function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 56); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function writeBytes(ptr, str, maxLen) {
    const out = new Uint8Array(memory.buffer, ptr, maxLen);
    const n = Math.min(maxLen, str.length);
    for (let i = 0; i < n; i++) out[i] = str.charCodeAt(i) & 0x7f;
    return n;
  }

  function readBridge() {
    const t = tel();
    const stageIdx = Math.round(t[TEL.B_STAGE]);
    const themeIdx = Math.round(t[TEL.B_THEME]);
    const rawSlots = new Uint32Array(memory.buffer, wasm.get_b_slots_ptr(), 12);
    const slots = [];
    for (let i = 0; i < 3; i++) {
      slots.push({
        id: i,
        state: rawSlots[i * 4],
        stateName: SLOT_STATES[rawSlots[i * 4]] || "FREE",
        fence: rawSlots[i * 4 + 1],
        frame: rawSlots[i * 4 + 2],
        drops: rawSlots[i * 4 + 3],
      });
    }
    return {
      stage: stageIdx,
      stageName: STAGES[stageIdx] || "ACQUIRE",
      theme: themeIdx,
      themeName: (THEMES[themeIdx] || THEMES[0]).name,
      load: +t[TEL.B_LOAD].toFixed(2),
      fence: Math.round(t[TEL.B_FENCE]),
      drops: Math.round(t[TEL.B_DROPS]),
      cmdFill: Math.round(t[TEL.B_CMD_FILL]),
      inpFill: Math.round(t[TEL.B_INP_FILL]),
      acqIdx: Math.round(t[TEL.B_ACQ_IDX]),
      preIdx: Math.round(t[TEL.B_PRE_IDX]),
      presented: Math.round(t[TEL.B_PRESENTED]),
      mailbox: t[TEL.B_MAILBOX] > 0.5,
      slots,
      cmdHist: Array.from(new Uint32Array(memory.buffer, wasm.get_b_hist_ptr(), 32)),
      inpHist: Array.from(new Uint32Array(memory.buffer, wasm.get_b_ihist_ptr(), 32)),
    };
  }

  function readInspector() {
    const t = tel();
    const q = Math.round(t[TEL.A_QUERY]);
    const rawNodes = new Uint32Array(memory.buffer, wasm.get_a_nodes_ptr(), 96);
    const nodes = [];
    for (let i = 0; i < 12; i++) {
      const b = i * 8;
      nodes.push({
        id: rawNodes[b],
        parentId: rawNodes[b + 1],
        role: ROLES[rawNodes[b + 2]] || "node",
        flags: rawNodes[b + 3],
        focused: (rawNodes[b + 3] & 1) !== 0,
        dirty: (rawNodes[b + 3] & 2) !== 0,
        disabled: (rawNodes[b + 3] & 4) !== 0,
        match: rawNodes[b + 4] !== 0,
        diff: rawNodes[b + 5] !== 0,
        value: rawNodes[b + 6],
        depth: rawNodes[b + 7],
      });
    }
    const rawScript = new Uint32Array(memory.buffer, wasm.get_a_script_ptr(), 24);
    const steps = [];
    for (let i = 0; i < 6; i++) {
      const b = i * 4;
      steps.push({
        step: rawScript[b],
        targetRole: ROLES[rawScript[b + 1]] || "button",
        expected: rawScript[b + 2],
        status: rawScript[b + 3] === 1 ? "PASS" : rawScript[b + 3] === 2 ? "FAIL" : "WAIT",
      });
    }
    return {
      query: q,
      queryName: QUERIES[q] || "all",
      mutations: Math.round(t[TEL.A_MUT_COUNT]),
      diffCount: Math.round(t[TEL.A_DIFF_COUNT]),
      matchCount: Math.round(t[TEL.A_MATCH_COUNT]),
      scriptPass: Math.round(t[TEL.A_SCRIPT_PASS]),
      scriptFail: Math.round(t[TEL.A_SCRIPT_FAIL]),
      faultInjected: t[TEL.A_FAULT_INJ] > 0.5,
      scriptRuns: Math.round(t[TEL.A_SCRIPT_RUNS]),
      treeVersion: Math.round(t[TEL.A_TREE_VER]),
      nodes,
      steps,
    };
  }

  function readDock() {
    const t = tel();
    const raw = new Float32Array(memory.buffer, wasm.get_d_rects_ptr(), 16);
    const rect = (i) => ({ x: +raw[i * 4].toFixed(3), y: +raw[i * 4 + 1].toFixed(3), w: +raw[i * 4 + 2].toFixed(3), h: +raw[i * 4 + 3].toFixed(3) });
    const zone = Math.round(t[TEL.D_ZONE]);
    return {
      ratio: +t[TEL.D_RATIO].toFixed(2),
      orient: Math.round(t[TEL.D_ORIENT]),
      orientName: Math.round(t[TEL.D_ORIENT]) === 0 ? "horizontal" : "vertical",
      tearoff: t[TEL.D_TEAROFF] > 0.5,
      ptrX: +t[TEL.D_PTR_X].toFixed(2),
      ptrY: +t[TEL.D_PTR_Y].toFixed(2),
      zone,
      zoneName: ZONES[zone] || "CENTER",
      overlaps: Math.round(t[TEL.D_OVERLAP]),
      proofOk: Math.round(t[TEL.D_OVERLAP]) === 0,
      paneCount: Math.round(t[TEL.D_PANE_CNT]),
      panes: [rect(0), rect(1), rect(2)],
      snapRect: rect(3),
    };
  }

  function readFlame() {
    const t = tel();
    const rawSpans = new Float32Array(memory.buffer, wasm.get_f_spans_ptr(), 64);
    const spans = [];
    for (let i = 0; i < 16; i++) {
      const b = i * 4;
      spans.push({
        track: Math.round(rawSpans[b]),
        trackName: TRACKS[Math.round(rawSpans[b])] || "CPU",
        start: +rawSpans[b + 1].toFixed(2),
        dur: +rawSpans[b + 2].toFixed(2),
        kind: Math.round(rawSpans[b + 3]),
      });
    }
    const vIdx = Math.round(t[TEL.F_VERDICT]);
    return {
      budgetMs: +t[TEL.F_BUDGET_MS].toFixed(1),
      stress: +t[TEL.F_STRESS].toFixed(2),
      tracks: Math.round(t[TEL.F_TRACKS]),
      p50: +t[TEL.F_P50].toFixed(2),
      p95: +t[TEL.F_P95].toFixed(2),
      p99: +t[TEL.F_P99].toFixed(2),
      regressions: Math.round(t[TEL.F_REGRESS]),
      passes: Math.round(t[TEL.F_PASS]),
      worstMs: +t[TEL.F_WORST_MS].toFixed(2),
      verdict: VERDICTS[vIdx] || "PASS",
      spans,
      samples: Array.from(new Float32Array(memory.buffer, wasm.get_f_samples_ptr(), 32)),
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "bridge",
      frame: Math.round(t[TEL.FRAME]),
      running: t[TEL.RUN] > 0.5,
      time: +t[TEL.TIME].toFixed(3),
      hash: hex32(wasm.get_hash()),
      imports: importCount,
      exports: exportCount,
      wasmBytes,
      mcpCommands: Math.round(t[TEL.MCP_CMDS]),
      mcpCode: Math.round(t[TEL.MCP_CODE]),
      clicks: Math.round(t[TEL.CLICKS]),
      bridge: readBridge(),
      inspector: readInspector(),
      dock: readDock(),
      flamegraph: readFlame(),
    };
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
    syncDom();
    render();
    return ok;
  }

  function dispatch(action, payload) {
    if (!wasm) return null;
    const t = tel();
    if (action === "mode") wasm.set_mode(Number(payload) || 0);
    else if (action === "toggle_run") wasm.set_run(t[TEL.RUN] > 0.5 ? 0 : 1);
    else if (action === "run") wasm.set_run(payload ? 1 : 0);
    else if (action === "step") wasm.step_studio(Number(payload) || 0.04);
    else if (action === "reset") wasm.init_studio(4601);
    else if (action === "swapchain_step") wasm.swapchain_step();
    else if (action === "b_mailbox") wasm.set_param(2, t[TEL.B_MAILBOX] > 0.5 ? 0 : 1);
    else if (action === "b_theme") wasm.set_param(0, Number(payload) || 0);
    else if (action === "a_query") wasm.set_param(3, Number(payload) || 0);
    else if (action === "ai_mutate") wasm.ai_mutate();
    else if (action === "ai_replay") wasm.ai_replay();
    else if (action === "a_fault") wasm.set_param(4, t[TEL.A_FAULT_INJ] > 0.5 ? 0 : 1);
    else if (action === "d_orient") wasm.set_param(6, Number(payload) || 0);
    else if (action === "d_tearoff") wasm.set_param(7, t[TEL.D_TEAROFF] > 0.5 ? 0 : 1);
    syncDom();
    render();
    return snapshot();
  }

  function callMcp(reqInput) {
    if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "WASM not loaded" } };
    let rawStr = "";
    let req = null;
    try {
      rawStr = typeof reqInput === "string" ? reqInput : JSON.stringify(reqInput);
      req = typeof reqInput === "string" ? JSON.parse(reqInput) : reqInput;
    } catch {
      return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } };
    }
    const len = writeBytes(wasm.get_mcp_buf_ptr(), rawStr, 1024);
    const parseCode = wasm.mcp_parse_buf(len);
    const id = req.id === undefined ? null : req.id;
    const method = req.method || "";
    let result;
    if (method === "initialize") {
      wasm.mcp_exec(1, 0, 0);
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "gpui_agent_studio", version: "1.0.0" }, capabilities: { tools: {} } };
    } else if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      result = { tools: TOOLS };
    } else if (method === "tools/call") {
      const p = req.params || {};
      const name = p.name || "";
      const a = p.arguments || {};
      if (name === "get_state") {
        wasm.mcp_exec(6, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
      } else if (name === "set_mode") {
        const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase());
        wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0);
        result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
      } else if (name === "set_param") {
        const pid = resolveParamId(a.id);
        const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value));
        result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] };
      } else if (name === "swapchain_step") {
        wasm.swapchain_step();
        result = { content: [{ type: "text", text: JSON.stringify(readBridge()) }] };
      } else if (name === "ai_mutate") {
        wasm.mcp_exec(8, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify(readInspector()) }] };
      } else if (name === "ai_replay") {
        wasm.mcp_exec(9, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify(readInspector()) }] };
      } else if (name === "step") {
        wasm.mcp_exec(4, 0, Number(a.dt || 0.04));
        result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
      } else if (name === "reset") {
        wasm.mcp_exec(5, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
      } else {
        wasm.mcp_exec(99, 0, 0);
        const errObj = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } };
        const out = $("mcp-out"); if (out) out.textContent = JSON.stringify(errObj, null, 2);
        return errObj;
      }
    } else {
      const errObj = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}`, parseCode } };
      const out = $("mcp-out"); if (out) out.textContent = JSON.stringify(errObj, null, 2);
      return errObj;
    }
    syncDom();
    render();
    const resp = { jsonrpc: "2.0", id, result };
    const out = $("mcp-out");
    if (out) out.textContent = JSON.stringify(resp, null, 2);
    return resp;
  }

  function syncDom() {
    if (!wasm || typeof document === "undefined") return;
    const t = tel();
    const mode = wasm.get_mode();
    setText("b-hash", hex32(wasm.get_hash()));
    setText("btn-run", t[TEL.RUN] > 0.5 ? "Pause" : "Play");
    setText("ctl-sub", `mode=${MODES[mode]}`);
    const titleEl = $("ctl-title");
    if (titleEl && titleEl.firstChild) titleEl.firstChild.nodeValue = `${MODE_TITLES[mode]} `;
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      const tab = $(`mode-${i}`);
      if (tab) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
      toggleClass(`grp-${i}`, "hidden", i !== mode);
    }

    const stIdx = Math.round(t[TEL.B_STAGE]);
    setText("k0-v", `${STAGES[stIdx]} / F=${Math.round(t[TEL.B_FENCE])}`);
    setText("k1-v", `diff=${Math.round(t[TEL.A_DIFF_COUNT])} / ${Math.round(t[TEL.A_SCRIPT_PASS])}P:${Math.round(t[TEL.A_SCRIPT_FAIL])}F`);
    const ov = Math.round(t[TEL.D_OVERLAP]);
    setText("k2-v", `${ZONES[Math.round(t[TEL.D_ZONE])]} / ${ov === 0 ? "OK" : "OVL"}`);
    const verd = VERDICTS[Math.round(t[TEL.F_VERDICT])];
    setText("k3-v", `${t[TEL.F_P95].toFixed(1)}ms / ${verd}`);

    const mbx = t[TEL.B_MAILBOX] > 0.5;
    setText("btn-b-mbx", `Mailbox: ${mbx ? "ON" : "FIFO"}`);
    toggleClass("btn-b-mbx", "active", mbx);
    const th = Math.round(t[TEL.B_THEME]);
    for (let i = 0; i < 4; i++) toggleClass(`btn-bt${i}`, "active", i === th);
    setText("v-b-load", t[TEL.B_LOAD].toFixed(2)); setVal("ctl-b-load", t[TEL.B_LOAD]);

    const aq = Math.round(t[TEL.A_QUERY]);
    for (let i = 0; i < 5; i++) toggleClass(`btn-aq${i}`, "active", i === aq);
    const flt = t[TEL.A_FAULT_INJ] > 0.5;
    setText("btn-a-flt", `Fault: ${flt ? "ON" : "OFF"}`);
    toggleClass("btn-a-flt", "ok", !flt);
    toggleClass("btn-a-flt", "fault", flt);

    const ori = Math.round(t[TEL.D_ORIENT]);
    for (let i = 0; i < 2; i++) toggleClass(`btn-do${i}`, "active", i === ori);
    const tear = t[TEL.D_TEAROFF] > 0.5;
    setText("btn-d-tear", `Tear-off: ${tear ? "FLOAT" : "DOCKED"}`);
    toggleClass("btn-d-tear", "active", tear);
    setText("v-d-rat", t[TEL.D_RATIO].toFixed(2)); setVal("ctl-d-rat", t[TEL.D_RATIO]);
    setText("v-d-px", t[TEL.D_PTR_X].toFixed(2)); setVal("ctl-d-px", t[TEL.D_PTR_X]);
    setText("v-d-py", t[TEL.D_PTR_Y].toFixed(2)); setVal("ctl-d-py", t[TEL.D_PTR_Y]);

    setText("v-f-bud", t[TEL.F_BUDGET_MS].toFixed(1)); setVal("ctl-f-bud", t[TEL.F_BUDGET_MS]);
    setText("v-f-str", t[TEL.F_STRESS].toFixed(2)); setVal("ctl-f-str", t[TEL.F_STRESS]);
  }

  function attachWasm(bytes) {
    const mod = new WebAssembly.Module(bytes);
    const imports = WebAssembly.Module.imports(mod);
    const exportsList = WebAssembly.Module.exports(mod);
    importCount = imports.length;
    exportCount = exportsList.length;
    wasmBytes = bytes.byteLength || bytes.length || 0;
    const inst = new WebAssembly.Instance(mod, {});
    wasm = inst.exports;
    memory = wasm.memory;
    wasm.init_studio(4601);
    return { importCount, exportCount, wasmBytes, exports: exportsList.map((e) => e.name) };
  }

  const api = {
    snapshot,
    dispatch,
    setParam,
    listTools: () => TOOLS.slice(),
    callMcp,
    _attachWasm: attachWasm,
  };
  if (typeof globalThis !== "undefined") globalThis.__bloodmagic = api;

  function resize() {
    if (!stage) return;
    const rect = stage.parentElement.getBoundingClientRect();
    W = Math.max(320, Math.floor(rect.width));
    H = Math.max(260, Math.floor(rect.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    stage.width = Math.floor(W * dpr);
    stage.height = Math.floor(H * dpr);
  }

  function drawGridBg() {
    ctx.fillStyle = C.bed;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#121518";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < W; x += 32) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (let y = 0; y < H; y += 32) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.stroke();
  }

  function drawBridge() {
    const b = readBridge();
    const th = THEMES[b.theme] || THEMES[0];
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`GPUI BRIDGE  ·  ${b.stageName}  ·  FENCE ${b.fence}  ·  THEME ${th.name.toUpperCase()}`, 16, 26);
    ctx.fillStyle = C.info; ctx.font = MONO_SM;
    ctx.fillText(`presented=${b.presented}   drops=${b.drops}   cmd_ring=${b.cmdFill}/32   input_ring=${b.inpFill}/16   mode=${b.mailbox ? "MAILBOX" : "FIFO"}`, 16, 44);

    // Swapchain stage pipeline bar
    const px = 16, py = 62, pw = W - 32, ph = 54;
    const sw = (pw - 24) / 4;
    for (let i = 0; i < 4; i++) {
      const sx = px + i * (sw + 8);
      const active = i === b.stage;
      ctx.fillStyle = active ? "#281711" : C.face;
      ctx.fillRect(sx, py, sw, ph);
      ctx.strokeStyle = active ? C.signal : C.rule;
      ctx.strokeRect(sx + 0.5, py + 0.5, sw - 1, ph - 1);
      ctx.fillStyle = active ? C.signal : C.muted;
      ctx.font = MONO_SM;
      ctx.fillText(`0${i + 1}`, sx + 10, py + 18);
      ctx.fillStyle = active ? C.ink : C.sec;
      ctx.font = DISPLAY;
      ctx.fillText(STAGES[i], sx + 10, py + 40);
    }

    // 3 Triple-Buffer Slots
    const slotY = 132, slotH = 128;
    const slotW = (pw - 16) / 3;
    for (let i = 0; i < 3; i++) {
      const s = b.slots[i];
      const sx = px + i * (slotW + 8);
      const col = s.state === 3 ? C.signal : s.state === 2 ? C.info : s.state === 1 ? C.ok : C.edge;
      ctx.fillStyle = C.face; ctx.fillRect(sx, slotY, slotW, slotH);
      ctx.strokeStyle = col; ctx.strokeRect(sx + 0.5, slotY + 0.5, slotW - 1, slotH - 1);
      ctx.fillStyle = col; ctx.fillRect(sx, slotY, slotW, 4);
      ctx.font = DISPLAY; ctx.fillStyle = C.ink;
      ctx.fillText(`SLOT ${i}  ·  ${s.stateName}`, sx + 12, slotY + 28);
      ctx.font = MONO_SM; ctx.fillStyle = C.sec;
      ctx.fillText(`fence: ${s.fence}`, sx + 12, slotY + 54);
      ctx.fillText(`frame: ${s.frame}`, sx + 12, slotY + 74);
      ctx.fillStyle = s.drops > 0 ? C.warn : C.muted;
      ctx.fillText(`mailbox drops: ${s.drops}`, sx + 12, slotY + 94);
      ctx.fillStyle = i === b.acqIdx ? C.ok : i === b.preIdx ? C.signal : C.muted;
      ctx.fillText(i === b.acqIdx ? "ACTIVE ACQ" : i === b.preIdx ? "ACTIVE PRESENT" : "STANDBY", sx + 12, slotY + 114);
    }

    // Command & Input Ring Fill History + ThemeSync preview
    const botY = 278, botH = H - botY - 32;
    const leftW = Math.floor((pw - 12) * 0.65);
    ctx.fillStyle = C.face; ctx.fillRect(px, botY, leftW, botH);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, botY + 0.5, leftW - 1, botH - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("COMMAND RING (ORANGE) & INPUT RING (BLUE) FILL HISTORY", px + 12, botY + 20);
    const gx = px + 14, gy = botY + 34, gw = leftW - 28, gh = botH - 52;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    const bw = gw / 32;
    for (let i = 0; i < 32; i++) {
      const ch = (b.cmdHist[i] / 32) * (gh - 6);
      ctx.fillStyle = C.signal;
      ctx.fillRect(gx + i * bw + 1, gy + gh - ch, Math.max(2, bw * 0.55), ch);
      const ih = (b.inpHist[i] / 16) * (gh - 6);
      ctx.fillStyle = C.info;
      ctx.fillRect(gx + i * bw + Math.max(2, bw * 0.55), gy + gh - ih, Math.max(2, bw * 0.35), ih);
    }

    // ThemeSync live preview card
    const rx = px + leftW + 12, rw = pw - leftW - 12;
    ctx.fillStyle = th.bed; ctx.fillRect(rx, botY, rw, botH);
    ctx.strokeStyle = th.accent; ctx.strokeRect(rx + 0.5, botY + 0.5, rw - 1, botH - 1);
    ctx.fillStyle = th.face; ctx.fillRect(rx + 10, botY + 10, rw - 20, 28);
    ctx.fillStyle = th.ink; ctx.font = MONO_SM;
    ctx.fillText(`THEMESYNC: ${th.name.toUpperCase()}`, rx + 18, botY + 28);
    ctx.fillStyle = th.accent; ctx.fillRect(rx + 12, botY + 50, rw - 24, 18);
    ctx.fillStyle = th.bed; ctx.fillText("PRIMARY SIGNAL TOKEN", rx + 18, botY + 63);
    ctx.fillStyle = th.sec; ctx.fillRect(rx + 12, botY + 78, Math.floor((rw - 24) * 0.65), 14);
    ctx.fillStyle = th.ink; ctx.fillText(`bed ${th.bed}  face ${th.face}`, rx + 12, botY + 114);
    ctx.fillText(`ink ${th.ink}  sig ${th.accent}`, rx + 12, botY + 132);
  }

  function drawInspector() {
    const a = readInspector();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`AI INSPECTOR  ·  QUERY ${a.queryName.toUpperCase()}  ·  MATCH ${a.matchCount}/12  ·  DIFF ${a.diffCount}`, 16, 26);
    ctx.fillStyle = a.scriptFail > 0 ? C.fault : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`tree_v=${a.treeVersion}   mutations=${a.mutations}   script=${a.scriptPass} PASS / ${a.scriptFail} FAIL   fault_inj=${a.faultInjected ? "ON" : "OFF"}`, 16, 44);

    const lx = 16, ly = 58, lw = Math.floor((W - 44) * 0.60), lh = H - ly - 32;
    ctx.fillStyle = C.face; ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(lx + 0.5, ly + 0.5, lw - 1, lh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("SEMANTIC WIDGET TREE (LOCATOR MATCH / DIFF HIGHLIGHT)", lx + 12, ly + 22);

    const rowH = Math.min(34, (lh - 38) / 12);
    for (let i = 0; i < a.nodes.length; i++) {
      const n = a.nodes[i];
      const ry = ly + 32 + i * rowH;
      const indent = n.depth * 18;
      if (n.diff) { ctx.fillStyle = "rgba(255,113,61,0.18)"; ctx.fillRect(lx + 6, ry, lw - 12, rowH - 2); }
      else if (n.match) { ctx.fillStyle = "rgba(155,216,178,0.10)"; ctx.fillRect(lx + 6, ry, lw - 12, rowH - 2); }
      ctx.strokeStyle = n.diff ? C.signal : n.match ? C.ok : "#1f2428";
      ctx.strokeRect(lx + 6.5, ry + 0.5, lw - 13, rowH - 3);
      ctx.fillStyle = n.match ? C.ink : C.muted;
      ctx.fillText(`#${n.id} ${n.role}`, lx + 14 + indent, ry + rowH * 0.62);
      const flags = `${n.focused ? "FOC " : ""}${n.dirty ? "DRT " : ""}${n.disabled ? "DIS" : ""}`.trim() || "vis";
      ctx.fillStyle = n.diff ? C.signal : C.info;
      ctx.fillText(`val=${n.value} [${flags}]${n.diff ? " Δ" : ""}`, lx + lw - 165, ry + rowH * 0.62);
    }

    // Right: Action Script Replay
    const rx = lx + lw + 12, rw = W - rx - 16;
    ctx.fillStyle = C.face; ctx.fillRect(rx, ly, rw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(rx + 0.5, ly + 0.5, rw - 1, lh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`ACTION-SCRIPT REPLAY (RUN #${a.scriptRuns})`, rx + 12, ly + 22);
    for (let i = 0; i < a.steps.length; i++) {
      const s = a.steps[i];
      const ry = ly + 42 + i * 48;
      const col = s.status === "PASS" ? C.ok : s.status === "FAIL" ? C.fault : C.edge;
      ctx.fillStyle = C.bed; ctx.fillRect(rx + 12, ry, rw - 24, 38);
      ctx.strokeStyle = col; ctx.strokeRect(rx + 12.5, ry + 0.5, rw - 25, 37);
      ctx.fillStyle = C.ink; ctx.fillText(`STEP ${i + 1}: query role:${s.targetRole}`, rx + 20, ry + 16);
      ctx.fillStyle = C.muted; ctx.fillText(`assert val ~ ${s.expected}`, rx + 20, ry + 31);
      ctx.fillStyle = col; ctx.fillText(s.status, rx + rw - 52, ry + 23);
    }
    ctx.fillStyle = a.scriptFail > 0 ? C.fault : C.ok;
    ctx.fillText(a.scriptFail > 0 ? `VERDICT: FAIL (${a.scriptFail} STALE LOCATOR)` : "VERDICT: ALL STEPS PASSED", rx + 12, ly + lh - 18);
  }

  function drawDock() {
    const d = readDock();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`DOCK V2  ·  ${d.orientName.toUpperCase()}  ·  RATIO ${d.ratio.toFixed(2)}  ·  SNAP ${d.zoneName}`, 16, 26);
    ctx.fillStyle = d.proofOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`docked_panes=${d.paneCount}   tearoff=${d.tearoff ? "FLOATING" : "DOCKED"}   ptr=(${d.ptrX.toFixed(2)},${d.ptrY.toFixed(2)})   non_overlap_proof=${d.proofOk ? "PASS (0)" : "FAIL"}`, 16, 44);

    const lx = 16, ly = 58, lw = Math.floor((W - 44) * 0.66), lh = H - ly - 32;
    ctx.fillStyle = C.face; ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(lx + 0.5, ly + 0.5, lw - 1, lh - 1);

    const pad = 16;
    const bx = lx + pad, by = ly + pad, bw = lw - pad * 2, bh = lh - pad * 2;
    const labels = ["PANE A · PRIMARY", "PANE B · INSPECTOR", d.tearoff ? "PANE C · FLOATING" : "PANE C · CONSOLE"];
    const cols = [C.info, C.ok, d.tearoff ? C.signal : C.warn];
    for (let i = 0; i < 3; i++) {
      const r = d.panes[i];
      const rx = bx + r.x * bw, ry = by + r.y * bh, rw = r.w * bw, rh = r.h * bh;
      ctx.fillStyle = i === 2 && d.tearoff ? "rgba(255,113,61,0.16)" : "rgba(14,16,18,0.9)";
      ctx.fillRect(rx + 2, ry + 2, Math.max(4, rw - 4), Math.max(4, rh - 4));
      ctx.strokeStyle = cols[i];
      ctx.lineWidth = i === 2 && d.tearoff ? 2 : 1.2;
      ctx.strokeRect(rx + 2.5, ry + 2.5, Math.max(3, rw - 5), Math.max(3, rh - 5));
      ctx.lineWidth = 1;
      ctx.fillStyle = cols[i]; ctx.font = MONO_SM;
      ctx.fillText(labels[i], rx + 10, ry + 20);
      ctx.fillStyle = C.muted;
      ctx.fillText(`(${r.x.toFixed(2)},${r.y.toFixed(2)}) ${r.w.toFixed(2)}×${r.h.toFixed(2)}`, rx + 10, ry + 36);
    }

    // 5-zone snap hit-test preview overlay
    const sr = d.snapRect;
    ctx.fillStyle = "rgba(255,113,61,0.14)";
    ctx.fillRect(bx + sr.x * bw, by + sr.y * bh, sr.w * bw, sr.h * bh);
    ctx.strokeStyle = C.signal;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(bx + sr.x * bw + 0.5, by + sr.y * bh + 0.5, sr.w * bw - 1, sr.h * bh - 1);
    ctx.setLineDash([]);

    // Pointer crosshair
    const px = bx + d.ptrX * bw, py = by + d.ptrY * bh;
    ctx.strokeStyle = C.ink;
    ctx.beginPath(); ctx.moveTo(px - 10, py); ctx.lineTo(px + 10, py); ctx.moveTo(px, py - 10); ctx.lineTo(px, py + 10); ctx.stroke();
    ctx.fillStyle = C.signal; ctx.fillRect(px - 3, py - 3, 6, 6);

    // Right: Proof audit table
    const ix = lx + lw + 12, iw = W - ix - 16;
    ctx.fillStyle = C.face; ctx.fillRect(ix, ly, iw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(ix + 0.5, ly + 0.5, iw - 1, lh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("NON-OVERLAP RECT PROOF", ix + 12, ly + 22);
    const rows = [
      ["ORIENTATION", d.orientName.toUpperCase(), C.ink],
      ["SPLIT RATIO", d.ratio.toFixed(2), C.signal],
      ["SNAP ZONE", d.zoneName, C.warn],
      ["TEAR-OFF", d.tearoff ? "FLOATING" : "DOCKED", C.info],
      ["DOCKED PANES", String(d.paneCount), C.ink],
      ["OVERLAPS", String(d.overlaps), d.proofOk ? C.ok : C.fault],
      ["VERDICT", d.proofOk ? "PROOF OK" : "COLLISION", d.proofOk ? C.ok : C.fault],
    ];
    for (let i = 0; i < rows.length; i++) {
      const ry = ly + 52 + i * 36;
      ctx.fillStyle = C.muted; ctx.fillText(rows[i][0], ix + 12, ry);
      ctx.fillStyle = rows[i][2]; ctx.fillText(rows[i][1], ix + iw - 92, ry);
      ctx.strokeStyle = "#1b1e21";
      ctx.beginPath(); ctx.moveTo(ix + 12, ry + 12); ctx.lineTo(ix + iw - 12, ry + 12); ctx.stroke();
    }
  }

  function drawFlame() {
    const f = readFlame();
    const vCol = f.verdict === "PASS" ? C.ok : f.verdict === "WARN" ? C.warn : C.fault;
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`FLAMEGRAPH  ·  P50 ${f.p50.toFixed(1)}ms  ·  P95 ${f.p95.toFixed(1)}ms  ·  P99 ${f.p99.toFixed(1)}ms  ·  ${f.verdict}`, 16, 26);
    ctx.fillStyle = vCol; ctx.font = MONO_SM;
    ctx.fillText(`budget=${f.budgetMs.toFixed(1)}ms   stress=${f.stress.toFixed(2)}x   worst=${f.worstMs.toFixed(1)}ms   pass=${f.passes}/32   regress=${f.regressions}/32`, 16, 44);

    // Top: Multi-track CPU/GPU Flamegraph spans
    const fx = 16, fy = 58, fw = W - 32, fh = 216;
    ctx.fillStyle = C.face; ctx.fillRect(fx, fy, fw, fh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(fx + 0.5, fy + 0.5, fw - 1, fh - 1);
    const maxT = Math.max(f.budgetMs * 1.25, 22);
    const labW = 76;
    const tx0 = fx + labW, tw = fw - labW - 18;
    const trH = (fh - 34) / 4;
    const spCols = [C.info, C.ok, C.signal, C.warn];
    for (let tr = 0; tr < 4; tr++) {
      const ry = fy + 16 + tr * trH;
      ctx.fillStyle = C.muted; ctx.font = MONO_SM;
      ctx.fillText(TRACKS[tr], fx + 12, ry + trH * 0.56);
      ctx.fillStyle = C.bed; ctx.fillRect(tx0, ry + 4, tw, trH - 8);
    }
    for (let i = 0; i < f.spans.length; i++) {
      const s = f.spans[i];
      const ry = fy + 16 + s.track * trH + 7;
      const sx = tx0 + (s.start / maxT) * tw;
      const sw = Math.max(6, (s.dur / maxT) * tw);
      ctx.fillStyle = spCols[s.kind - 1] || C.signal;
      ctx.fillRect(sx, ry, Math.min(sw, tx0 + tw - sx), trH - 14);
      ctx.strokeStyle = C.bed; ctx.strokeRect(sx + 0.5, ry + 0.5, Math.min(sw, tx0 + tw - sx) - 1, trH - 15);
    }
    // Budget ceiling line
    const bX = tx0 + Math.min(1, f.budgetMs / maxT) * tw;
    ctx.strokeStyle = vCol; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(bX, fy + 10); ctx.lineTo(bX, fy + fh - 12); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = vCol; ctx.fillText(`CEIL ${f.budgetMs.toFixed(1)}ms`, Math.min(fx + fw - 92, bX + 6), fy + fh - 4);

    // Bottom: 32-frame duration histogram vs budget ceiling
    const hy = fy + fh + 12, hh = H - hy - 32;
    ctx.fillStyle = C.face; ctx.fillRect(fx, hy, fw, hh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(fx + 0.5, hy + 0.5, fw - 1, hh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("32-FRAME TOTAL DURATION SAMPLES VS BUDGET CEILING", fx + 12, hy + 20);
    const gx = fx + 14, gy = hy + 30, gw = fw - 28, gh = hh - 46;
    const maxS = Math.max(f.worstMs * 1.15, f.budgetMs * 1.25, 10);
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    const barW = gw / 32;
    for (let i = 0; i < 32; i++) {
      const ms = f.samples[i];
      const bh = (ms / maxS) * (gh - 6);
      ctx.fillStyle = ms > f.budgetMs ? C.fault : C.ok;
      ctx.fillRect(gx + i * barW + 1, gy + gh - bh, Math.max(3, barW - 3), bh);
    }
    const ceilY = gy + gh - (f.budgetMs / maxS) * (gh - 6);
    ctx.strokeStyle = C.signal; ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(gx, ceilY); ctx.lineTo(gx + gw, ceilY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = C.signal; ctx.fillText(`BUDGET ${f.budgetMs.toFixed(1)}ms`, gx + 8, Math.max(gy + 12, ceilY - 6));
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawBridge();
    else if (mode === 1) drawInspector();
    else if (mode === 2) drawDock();
    else drawFlame();
    ctx.font = MONO_SM;
    ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   hash=${hex32(wasm.get_hash())}   imports=${importCount}`, 16, H - 10);
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    window.addEventListener("resize", resize);
    for (let i = 0; i < 4; i++) $(`mode-${i}`).addEventListener("click", () => dispatch("mode", i));
    $("btn-run").addEventListener("click", () => dispatch("toggle_run"));
    $("btn-step").addEventListener("click", () => dispatch("step", 0.04));
    $("btn-reset").addEventListener("click", () => dispatch("reset"));

    const bind = (id, key) => $(id).addEventListener("input", (e) => setParam(key, Number(e.target.value)));
    $("btn-b-step").addEventListener("click", () => dispatch("swapchain_step"));
    $("btn-b-mbx").addEventListener("click", () => dispatch("b_mailbox"));
    for (let i = 0; i < 4; i++) $(`btn-bt${i}`).addEventListener("click", () => dispatch("b_theme", i));
    bind("ctl-b-load", "b_load");

    for (let i = 0; i < 5; i++) $(`btn-aq${i}`).addEventListener("click", () => dispatch("a_query", i));
    $("btn-a-mut").addEventListener("click", () => dispatch("ai_mutate"));
    $("btn-a-rep").addEventListener("click", () => dispatch("ai_replay"));
    $("btn-a-flt").addEventListener("click", () => dispatch("a_fault"));

    for (let i = 0; i < 2; i++) $(`btn-do${i}`).addEventListener("click", () => dispatch("d_orient", i));
    $("btn-d-tear").addEventListener("click", () => dispatch("d_tearoff"));
    bind("ctl-d-rat", "d_ratio");
    bind("ctl-d-px", "d_ptr_x");
    bind("ctl-d-py", "d_ptr_y");

    bind("ctl-f-bud", "f_budget_ms");
    bind("ctl-f-str", "f_stress");

    stage.addEventListener("pointermove", (e) => {
      if (!wasm || wasm.get_mode() !== 2) return;
      const rect = stage.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      wasm.set_param(8, nx);
      wasm.set_param(9, ny);
      syncDom();
      render();
    });

    $("mcp-send").addEventListener("click", () => callMcp($("mcp-in").value));
    $("mcp-init").addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
    $("mcp-list").addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.04, Math.max(0.008, (ts - lastTs) / 1000)) : 1 / 60;
    lastTs = ts;
    if (wasm) {
      wasm.step_studio(dt);
      render();
      if ((Math.round(tel()[TEL.FRAME]) % 8) === 0) syncDom();
    }
    requestAnimationFrame(frame);
  }

  async function boot() {
    resize();
    bindEvents();
    try {
      const resp = await fetch("gpui_agent_studio.wasm");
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
