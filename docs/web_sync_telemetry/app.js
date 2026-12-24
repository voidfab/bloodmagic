(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["wire_rpc", "crdt_state", "tsdb_gorilla", "event_replay"];
  const MODE_TITLES = ["Wire RPC", "CRDT State", "TSDB Gorilla", "Event Replay"];
  const SLOT_STATES = ["EMPTY", "INFLIGHT", "OK", "TIMEOUT", "CRC_ERR"];
  const VC_LABELS = ["EQUAL", "BEFORE", "AFTER", "CONCURRENT"];
  const ITEM_NAMES = ["alpha", "bravo", "delta", "gamma", "omega", "sigma"];
  const NODE_NAMES = ["NODE A", "NODE B", "NODE C"];
  const EV_KINDS = ["APPEND", "RPC_OK", "CRDT_M", "TS_SPIKE", "CKPT", "FORK"];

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
    w_hi_wm: 0, hi_wm: 0,
    w_lo_wm: 1, lo_wm: 1,
    w_tamper: 2, rpc_tamper: 2,
    c_node: 3, node: 3,
    c_partition: 4, partition: 4,
    t_freq: 5, freq: 5,
    t_spike: 6, spike: 6,
    t_buckets: 7, buckets: 7,
    t_z_thresh: 8, z_thresh: 8,
    e_cursor: 9, cursor: 9,
    e_tamper: 10, log_tamper: 10,
    e_branch: 11, branch: 11,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    W_INFLIGHT: 4, W_COMPLETED: 5, W_TIMEOUTS: 6, W_DROPPED: 7,
    W_HI_WM: 8, W_LO_WM: 9, W_BP: 10, W_RTT_EWMA: 11, W_TAMPER: 12, W_CRC_OK: 13, W_CRC_FAIL: 14,
    C_PART: 16, C_NODE: 17, C_CONV: 18, C_VC_AB: 19, C_VC_AC: 20, C_SYNCS: 21, C_OPS: 22, C_VAL_A: 23, C_VAL_B: 24, C_VAL_C: 25,
    T_FREQ: 28, T_SPIKE: 29, T_BUCKETS: 30, T_Z_THRESH: 31, T_RAW_BITS: 32, T_COMP_BITS: 33, T_RATIO: 34, T_ANOM_CNT: 35,
    E_LEN: 40, E_CURSOR: 41, E_CKPT: 42, E_FORKED: 43, E_BRANCH: 44, E_FORK_LEN: 45, E_DIFF: 46, E_TAMPER: 47, E_CRC_OK: 48, E_SEQ: 49, E_BAD_IDX: 50,
    MCP_CMDS: 52, MCP_CODE: 53, MCP_OP: 54, CLICKS: 55,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across Wire RPC, CRDT State, TSDB Gorilla, and Event Replay.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (wire_rpc|crdt_state|tsdb_gorilla|event_replay or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "rpc_push", description: "Push a new multiplexed Wire RPC call.", inputSchema: { type: "object", properties: {} } },
    { name: "crdt_sync", description: "Merge CRDT state across reachable nodes.", inputSchema: { type: "object", properties: {} } },
    { name: "replay_append", description: "Append an event to the active Event Replay branch.", inputSchema: { type: "object", properties: { kind: { type: "number" } } } },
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

  function readWireRpc() {
    const t = tel();
    const raw = new Uint32Array(memory.buffer, wasm.get_w_slots_ptr(), 48);
    const slots = [];
    for (let i = 0; i < 12; i++) {
      const b = i * 4;
      slots.push({ id: raw[b], state: raw[b + 1], stateName: SLOT_STATES[raw[b + 1]] || "EMPTY", age: raw[b + 2], rttMs: +(raw[b + 3] / 10).toFixed(1) });
    }
    return {
      inflight: Math.round(t[TEL.W_INFLIGHT]),
      completed: Math.round(t[TEL.W_COMPLETED]),
      timeouts: Math.round(t[TEL.W_TIMEOUTS]),
      dropped: Math.round(t[TEL.W_DROPPED]),
      hiWm: Math.round(t[TEL.W_HI_WM]),
      loWm: Math.round(t[TEL.W_LO_WM]),
      backpressure: t[TEL.W_BP] > 0.5,
      rttEwma: +t[TEL.W_RTT_EWMA].toFixed(2),
      tamper: t[TEL.W_TAMPER] > 0.5,
      crcOk: Math.round(t[TEL.W_CRC_OK]),
      crcFail: Math.round(t[TEL.W_CRC_FAIL]),
      slots,
      rttHist: Array.from(new Uint32Array(memory.buffer, wasm.get_w_rtt_ptr(), 32)).map((x) => +(x / 10).toFixed(1)),
      inflHist: Array.from(new Uint32Array(memory.buffer, wasm.get_w_infl_ptr(), 32)),
    };
  }

  function readCrdt() {
    const t = tel();
    const pn = new Uint32Array(memory.buffer, wasm.get_c_pn_ptr(), 18);
    const orAdd = new Uint32Array(memory.buffer, wasm.get_c_or_add_ptr(), 18);
    const orRem = new Uint32Array(memory.buffer, wasm.get_c_or_rem_ptr(), 18);
    const vc = new Uint32Array(memory.buffer, wasm.get_c_vc_ptr(), 9);
    const hashes = new Uint32Array(memory.buffer, wasm.get_c_hash_ptr(), 3);
    const vals = [Math.round(t[TEL.C_VAL_A]), Math.round(t[TEL.C_VAL_B]), Math.round(t[TEL.C_VAL_C])];
    const nodes = [];
    for (let n = 0; n < 3; n++) {
      const items = [];
      for (let k = 0; k < 6; k++) {
        const live = (orAdd[n * 6 + k] & ~orRem[n * 6 + k]) >>> 0;
        if (live !== 0) items.push(ITEM_NAMES[k]);
      }
      nodes.push({
        name: NODE_NAMES[n],
        pnValue: vals[n],
        p: [pn[n * 6], pn[n * 6 + 1], pn[n * 6 + 2]],
        n: [pn[n * 6 + 3], pn[n * 6 + 4], pn[n * 6 + 5]],
        items,
        vc: [vc[n * 3], vc[n * 3 + 1], vc[n * 3 + 2]],
        hash: hex32(hashes[n]),
      });
    }
    return {
      partitioned: t[TEL.C_PART] > 0.5,
      activeNode: Math.round(t[TEL.C_NODE]),
      converged: t[TEL.C_CONV] > 0.5,
      vcAB: VC_LABELS[Math.round(t[TEL.C_VC_AB])] || "EQUAL",
      vcAC: VC_LABELS[Math.round(t[TEL.C_VC_AC])] || "EQUAL",
      syncs: Math.round(t[TEL.C_SYNCS]),
      ops: Math.round(t[TEL.C_OPS]),
      nodes,
    };
  }

  function readTsdb() {
    const t = tel();
    const buckets = Math.round(t[TEL.T_BUCKETS]);
    return {
      freq: +t[TEL.T_FREQ].toFixed(1),
      spike: +t[TEL.T_SPIKE].toFixed(1),
      buckets,
      zThresh: +t[TEL.T_Z_THRESH].toFixed(1),
      rawBits: Math.round(t[TEL.T_RAW_BITS]),
      compBits: Math.round(t[TEL.T_COMP_BITS]),
      ratio: +t[TEL.T_RATIO].toFixed(2),
      anomalies: Math.round(t[TEL.T_ANOM_CNT]),
      raw: Array.from(new Float32Array(memory.buffer, wasm.get_t_raw_ptr(), 64)),
      lttbX: Array.from(new Float32Array(memory.buffer, wasm.get_t_lttb_x_ptr(), buckets)),
      lttbY: Array.from(new Float32Array(memory.buffer, wasm.get_t_lttb_y_ptr(), buckets)),
      zScore: Array.from(new Float32Array(memory.buffer, wasm.get_t_z_ptr(), 64)),
      anom: Array.from(new Uint32Array(memory.buffer, wasm.get_t_anom_ptr(), 64)),
      bits: Array.from(new Uint32Array(memory.buffer, wasm.get_t_bits_ptr(), 64)),
    };
  }

  function readReplay() {
    const t = tel();
    const len = Math.round(t[TEL.E_LEN]);
    const flen = Math.round(t[TEL.E_FORK_LEN]);
    const rawM = new Uint32Array(memory.buffer, wasm.get_e_log_ptr(), 128);
    const rawF = new Uint32Array(memory.buffer, wasm.get_e_fork_ptr(), 128);
    const decode = (arr, n) => {
      const out = [];
      for (let i = 0; i < n; i++) {
        const b = i * 4;
        out.push({ seq: arr[b], kind: arr[b + 1], kindName: EV_KINDS[arr[b + 1]] || "APPEND", payload: arr[b + 2], crc: hex32(arr[b + 3]) });
      }
      return out;
    };
    return {
      len,
      cursor: Math.round(t[TEL.E_CURSOR]),
      checkpoint: Math.round(t[TEL.E_CKPT]),
      forked: t[TEL.E_FORKED] > 0.5,
      branch: Math.round(t[TEL.E_BRANCH]),
      branchName: Math.round(t[TEL.E_BRANCH]) === 0 ? "MAIN" : "FORK",
      forkLen: flen,
      diffCount: Math.round(t[TEL.E_DIFF]),
      tamper: t[TEL.E_TAMPER] > 0.5,
      crcOk: t[TEL.E_CRC_OK] > 0.5,
      seq: Math.round(t[TEL.E_SEQ]),
      badIdx: Math.round(t[TEL.E_BAD_IDX]),
      mainLog: decode(rawM, len),
      forkLog: decode(rawF, flen),
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "wire_rpc",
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
      wireRpc: readWireRpc(),
      crdt: readCrdt(),
      tsdb: readTsdb(),
      replay: readReplay(),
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
    else if (action === "reset") wasm.init_studio(4701);
    else if (action === "rpc_push") wasm.rpc_push();
    else if (action === "rpc_complete") wasm.rpc_complete();
    else if (action === "rpc_timeout") wasm.rpc_timeout();
    else if (action === "w_tamper") wasm.set_param(2, t[TEL.W_TAMPER] > 0.5 ? 0 : 1);
    else if (action === "c_node") wasm.set_param(3, Number(payload) || 0);
    else if (action === "c_partition") wasm.crdt_toggle_partition();
    else if (action === "crdt_inc") wasm.crdt_inc(Math.round(t[TEL.C_NODE]));
    else if (action === "crdt_dec") wasm.crdt_dec(Math.round(t[TEL.C_NODE]));
    else if (action === "crdt_add") wasm.crdt_add(Math.round(t[TEL.C_NODE]), Number(payload === undefined ? 2 : payload));
    else if (action === "crdt_remove") wasm.crdt_remove(Math.round(t[TEL.C_NODE]), Number(payload === undefined ? 2 : payload));
    else if (action === "crdt_sync") wasm.crdt_sync();
    else if (action === "tsdb_regen") wasm.tsdb_regen();
    else if (action === "replay_append") wasm.replay_append(Number(payload === undefined ? 0 : payload));
    else if (action === "replay_seek") wasm.replay_seek(Number(payload) || 0);
    else if (action === "replay_fork") wasm.replay_fork();
    else if (action === "replay_checkpoint") wasm.replay_checkpoint();
    else if (action === "replay_branch") wasm.set_param(11, t[TEL.E_BRANCH] > 0.5 ? 0 : 1);
    else if (action === "replay_tamper") wasm.replay_toggle_tamper();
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "sync_telemetry_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "rpc_push") {
        wasm.mcp_exec(8, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify(readWireRpc()) }] };
      } else if (name === "crdt_sync") {
        wasm.mcp_exec(9, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify(readCrdt()) }] };
      } else if (name === "replay_append") {
        wasm.mcp_exec(10, Number(a.kind || 0), 0);
        result = { content: [{ type: "text", text: JSON.stringify(readReplay()) }] };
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

    setText("k0-v", `inf=${Math.round(t[TEL.W_INFLIGHT])} / ${t[TEL.W_RTT_EWMA].toFixed(1)}ms`);
    setText("k1-v", `${t[TEL.C_CONV] > 0.5 ? "CONV" : "DIVERG"} / ${t[TEL.C_PART] > 0.5 ? "PART" : "OK"}`);
    setText("k2-v", `${t[TEL.T_RATIO].toFixed(2)}x / ${Math.round(t[TEL.T_ANOM_CNT])} hit`);
    setText("k3-v", `diff=${Math.round(t[TEL.E_DIFF])} / ${t[TEL.E_CRC_OK] > 0.5 ? "CRC OK" : "BAD"}`);

    const wtmp = t[TEL.W_TAMPER] > 0.5;
    setText("btn-w-tmp", `CRC32C Tamper: ${wtmp ? "ON" : "OFF"}`);
    toggleClass("btn-w-tmp", "ok", !wtmp);
    toggleClass("btn-w-tmp", "fault", wtmp);
    setText("v-w-hi", String(Math.round(t[TEL.W_HI_WM]))); setVal("ctl-w-hi", Math.round(t[TEL.W_HI_WM]));
    setText("v-w-lo", String(Math.round(t[TEL.W_LO_WM]))); setVal("ctl-w-lo", Math.round(t[TEL.W_LO_WM]));

    const cn = Math.round(t[TEL.C_NODE]);
    for (let i = 0; i < 3; i++) toggleClass(`btn-cn${i}`, "active", i === cn);
    const part = t[TEL.C_PART] > 0.5;
    setText("btn-c-part", `Link: ${part ? "PARTITION" : "HEALED"}`);
    toggleClass("btn-c-part", "ok", !part);
    toggleClass("btn-c-part", "fault", part);

    setText("v-t-freq", t[TEL.T_FREQ].toFixed(1)); setVal("ctl-t-freq", t[TEL.T_FREQ]);
    setText("v-t-spk", t[TEL.T_SPIKE].toFixed(1)); setVal("ctl-t-spk", t[TEL.T_SPIKE]);
    setText("v-t-bkt", String(Math.round(t[TEL.T_BUCKETS]))); setVal("ctl-t-bkt", Math.round(t[TEL.T_BUCKETS]));
    setText("v-t-z", t[TEL.T_Z_THRESH].toFixed(1)); setVal("ctl-t-z", t[TEL.T_Z_THRESH]);

    const br = Math.round(t[TEL.E_BRANCH]);
    setText("btn-e-br", `Branch: ${br === 0 ? "MAIN" : "FORK"}`);
    const etmp = t[TEL.E_TAMPER] > 0.5;
    setText("btn-e-tmp", `Log Tamper: ${etmp ? "ON" : "OFF"}`);
    toggleClass("btn-e-tmp", "ok", !etmp);
    toggleClass("btn-e-tmp", "fault", etmp);
    const maxCur = br === 0 ? Math.round(t[TEL.E_LEN]) : Math.round(t[TEL.E_FORK_LEN]);
    const curEl = $("ctl-e-cur");
    if (curEl) curEl.max = String(Math.max(1, maxCur));
    setText("v-e-cur", String(Math.round(t[TEL.E_CURSOR]))); setVal("ctl-e-cur", Math.round(t[TEL.E_CURSOR]));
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
    wasm.init_studio(4701);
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

  function drawWireRpc() {
    const w = readWireRpc();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`WIRE RPC  ·  INFLIGHT ${w.inflight}/12  ·  EWMA ${w.rttEwma.toFixed(1)}ms  ·  ${w.backpressure ? "BACKPRESSURE ON" : "FLOW OPEN"}`, 16, 26);
    ctx.fillStyle = w.crcFail > 0 ? C.fault : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`completed=${w.completed}   timeouts=${w.timeouts}   dropped=${w.dropped}   hi/lo=${w.hiWm}/${w.loWm}   crc_ok=${w.crcOk}   crc_fail=${w.crcFail}`, 16, 44);

    // 12 multiplexed call slots grid
    const px = 16, py = 60, pw = W - 32;
    const cols = 4, rows = 3, gap = 8;
    const cw = (pw - gap * (cols - 1)) / cols;
    const ch = 64;
    for (let i = 0; i < 12; i++) {
      const s = w.slots[i];
      const cx = px + (i % cols) * (cw + gap);
      const cy = py + Math.floor(i / cols) * (ch + gap);
      const col = s.state === 1 ? C.signal : s.state === 2 ? C.ok : s.state === 3 ? C.warn : s.state === 4 ? C.fault : C.rule;
      ctx.fillStyle = C.face; ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = col; ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
      ctx.fillStyle = col; ctx.fillRect(cx, cy, cw, 3);
      ctx.font = MONO_SM; ctx.fillStyle = s.state === 0 ? C.muted : C.ink;
      ctx.fillText(s.id > 0 ? `CALL #${s.id}` : `SLOT ${i}`, cx + 8, cy + 20);
      ctx.fillStyle = col; ctx.fillText(s.stateName, cx + 8, cy + 37);
      ctx.fillStyle = C.muted;
      ctx.fillText(`age=${s.age}  rtt=${s.rttMs.toFixed(1)}ms`, cx + 8, cy + 53);
    }

    // Bottom: Inflight backpressure chart + RTT EWMA history
    const by = py + rows * (ch + gap) + 14;
    const bh = H - by - 32;
    const lw = Math.floor((pw - 12) * 0.5);
    ctx.fillStyle = C.face; ctx.fillRect(px, by, lw, bh);
    ctx.strokeStyle = w.backpressure ? C.signal : C.rule; ctx.strokeRect(px + 0.5, by + 0.5, lw - 1, bh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("INFLIGHT WATERMARKS (HI=ORANGE / LO=INFO)", px + 10, by + 18);
    const gx = px + 12, gy = by + 28, gw = lw - 24, gh = bh - 42;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    const bw = gw / 32;
    for (let i = 0; i < 32; i++) {
      const h = (w.inflHist[i] / 12) * (gh - 6);
      ctx.fillStyle = w.inflHist[i] >= w.hiWm ? C.signal : C.info;
      ctx.fillRect(gx + i * bw + 1, gy + gh - h, Math.max(2, bw - 2), h);
    }
    const hiY = gy + gh - (w.hiWm / 12) * (gh - 6);
    const loY = gy + gh - (w.loWm / 12) * (gh - 6);
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = C.signal; ctx.beginPath(); ctx.moveTo(gx, hiY); ctx.lineTo(gx + gw, hiY); ctx.stroke();
    ctx.strokeStyle = C.ok; ctx.beginPath(); ctx.moveTo(gx, loY); ctx.lineTo(gx + gw, loY); ctx.stroke();
    ctx.setLineDash([]);

    const rx = px + lw + 12, rw = pw - lw - 12;
    ctx.fillStyle = C.face; ctx.fillRect(rx, by, rw, bh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(rx + 0.5, by + 0.5, rw - 1, bh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`RTT HISTORY (ms) · EWMA ${w.rttEwma.toFixed(1)}ms`, rx + 10, by + 18);
    const rgx = rx + 12, rgy = by + 28, rgw = rw - 24, rgh = bh - 42;
    ctx.fillStyle = C.bed; ctx.fillRect(rgx, rgy, rgw, rgh);
    ctx.strokeStyle = C.ok; ctx.lineWidth = 1.6;
    ctx.beginPath();
    const maxR = Math.max(30, ...w.rttHist);
    for (let i = 0; i < 32; i++) {
      const vx = rgx + (i / 31) * rgw;
      const vy = rgy + rgh - (w.rttHist[i] / maxR) * (rgh - 10) - 4;
      if (i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
    }
    ctx.stroke(); ctx.lineWidth = 1;
  }

  function drawCrdt() {
    const c = readCrdt();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`CRDT STATE  ·  ${c.partitioned ? "PARTITIONED (C ISOLATED)" : "HEALED MESH"}  ·  ${c.converged ? "CONVERGED" : "DIVERGED"}`, 16, 26);
    ctx.fillStyle = c.converged ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(`vc(A,B)=${c.vcAB}   vc(A,C)=${c.vcAC}   syncs=${c.syncs}   ops=${c.ops}   active=${NODE_NAMES[c.activeNode]}`, 16, 44);

    const px = 16, py = 62, pw = W - 32;
    const nw = (pw - 24) / 3;
    const nh = 264;
    for (let i = 0; i < 3; i++) {
      const n = c.nodes[i];
      const nx = px + i * (nw + 12);
      const isAct = i === c.activeNode;
      const isolated = c.partitioned && i === 2;
      ctx.fillStyle = C.face; ctx.fillRect(nx, py, nw, nh);
      ctx.strokeStyle = isolated ? C.fault : isAct ? C.signal : C.rule;
      ctx.lineWidth = isAct ? 2 : 1;
      ctx.strokeRect(nx + 0.5, py + 0.5, nw - 1, nh - 1);
      ctx.lineWidth = 1;
      ctx.fillStyle = isolated ? C.fault : isAct ? C.signal : C.info;
      ctx.fillRect(nx, py, nw, 4);
      ctx.font = DISPLAY; ctx.fillStyle = C.ink;
      ctx.fillText(`${n.name}${isolated ? " [ISOL]" : isAct ? " [SEL]" : ""}`, nx + 12, py + 28);
      ctx.font = '600 28px "JetBrains Mono", monospace';
      ctx.fillStyle = C.ok;
      ctx.fillText(`PN = ${n.pnValue}`, nx + 12, py + 70);
      ctx.font = MONO_SM; ctx.fillStyle = C.sec;
      ctx.fillText(`P:[${n.p.join(",")}]  N:[${n.n.join(",")}]`, nx + 12, py + 96);
      ctx.fillStyle = C.info;
      ctx.fillText(`VC: [${n.vc.join(", ")}]`, nx + 12, py + 120);
      ctx.fillStyle = C.muted;
      ctx.fillText("OR-SET (ADD-WINS):", nx + 12, py + 150);
      ctx.fillStyle = C.text || C.ink;
      ctx.fillText(n.items.length ? n.items.join(" · ") : "(empty)", nx + 12, py + 170);
      ctx.fillStyle = c.converged ? C.ok : C.warn;
      ctx.fillText(`hash ${n.hash}`, nx + 12, py + nh - 22);
    }

    // Mesh link diagram bar
    const ly = py + nh + 18, lh = H - ly - 32;
    ctx.fillStyle = C.face; ctx.fillRect(px, ly, pw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, ly + 0.5, pw - 1, lh - 1);
    const cy = ly + lh * 0.52;
    const xs = [px + nw * 0.5, px + nw + 12 + nw * 0.5, px + 2 * (nw + 12) + nw * 0.5];
    ctx.lineWidth = 2;
    ctx.strokeStyle = C.ok;
    ctx.beginPath(); ctx.moveTo(xs[0], cy); ctx.lineTo(xs[1], cy); ctx.stroke();
    ctx.strokeStyle = c.partitioned ? C.fault : C.ok;
    if (c.partitioned) ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(xs[1], cy); ctx.lineTo(xs[2], cy); ctx.stroke();
    ctx.setLineDash([]); ctx.lineWidth = 1;
    ctx.fillStyle = C.ok; ctx.font = MONO_SM;
    ctx.fillText("A <-> B CONNECTED", (xs[0] + xs[1]) * 0.5 - 52, cy - 12);
    ctx.fillStyle = c.partitioned ? C.fault : C.ok;
    ctx.fillText(c.partitioned ? "B X C PARTITIONED" : "B <-> C CONNECTED", (xs[1] + xs[2]) * 0.5 - 52, cy - 12);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === c.activeNode ? C.signal : C.raised;
      ctx.fillRect(xs[i] - 32, cy - 14, 64, 28);
      ctx.strokeStyle = c.nodes[i].hash === c.nodes[0].hash ? C.ok : C.warn;
      ctx.strokeRect(xs[i] - 31.5, cy - 13.5, 63, 27);
      ctx.fillStyle = C.ink; ctx.fillText(NODE_NAMES[i], xs[i] - 20, cy + 4);
    }
  }

  function drawTsdb() {
    const t = readTsdb();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`TSDB GORILLA  ·  RATIO ${t.ratio.toFixed(2)}x  ·  LTTB ${t.buckets}/64  ·  ANOMALIES ${t.anomalies}`, 16, 26);
    ctx.fillStyle = t.anomalies > 0 ? C.warn : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`raw=${t.rawBits}b   gorilla=${t.compBits}b   freq=${t.freq.toFixed(1)}   spike=${t.spike.toFixed(1)}   z_thresh=${t.zThresh.toFixed(1)}`, 16, 44);

    // Top: Raw signal + LTTB overlay + Anomaly spikes
    const px = 16, py = 58, pw = W - 32, ph = 246;
    ctx.fillStyle = C.face; ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
    const gx = px + 16, gy = py + 28, gw = pw - 32, gh = ph - 44;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    const minV = Math.min(...t.raw) - 2;
    const maxV = Math.max(...t.raw) + 2;
    const span = Math.max(1, maxV - minV);
    const xOf = (i) => gx + (i / 63) * gw;
    const yOf = (v) => gy + gh - ((v - minV) / span) * (gh - 12) - 6;

    // Raw polyline
    ctx.strokeStyle = C.edge; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 64; i++) { if (i === 0) ctx.moveTo(xOf(i), yOf(t.raw[i])); else ctx.lineTo(xOf(i), yOf(t.raw[i])); }
    ctx.stroke();

    // LTTB polyline
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < t.lttbX.length; i++) {
      if (i === 0) ctx.moveTo(xOf(t.lttbX[i]), yOf(t.lttbY[i]));
      else ctx.lineTo(xOf(t.lttbX[i]), yOf(t.lttbY[i]));
    }
    ctx.stroke(); ctx.lineWidth = 1;
    for (let i = 0; i < t.lttbX.length; i++) {
      ctx.fillStyle = C.signal; ctx.fillRect(xOf(t.lttbX[i]) - 2.5, yOf(t.lttbY[i]) - 2.5, 5, 5);
    }
    // Anomaly markers
    for (let i = 0; i < 64; i++) {
      if (t.anom[i]) {
        ctx.strokeStyle = C.fault;
        ctx.strokeRect(xOf(i) - 5, yOf(t.raw[i]) - 5, 10, 10);
      }
    }
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("RAW (GREY) · LTTB (ORANGE) · Z-SCORE ANOMALIES (RED BOX)", px + 14, py + 18);

    // Bottom: Gorilla XOR bit cost per sample
    const by = py + ph + 12, bh = H - by - 32;
    ctx.fillStyle = C.face; ctx.fillRect(px, by, pw, bh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, by + 0.5, pw - 1, bh - 1);
    ctx.fillStyle = C.muted; ctx.fillText("GORILLA ENCODED BITS PER SAMPLE (VS 32b RAW)", px + 14, by + 18);
    const bx = px + 16, bgy = by + 28, bgw = pw - 32, bgh = bh - 42;
    ctx.fillStyle = C.bed; ctx.fillRect(bx, bgy, bgw, bgh);
    const barW = bgw / 64;
    for (let i = 0; i < 64; i++) {
      const h = (Math.min(48, t.bits[i]) / 48) * (bgh - 6);
      ctx.fillStyle = t.anom[i] ? C.fault : t.bits[i] < 16 ? C.ok : C.info;
      ctx.fillRect(bx + i * barW + 1, bgy + bgh - h, Math.max(2, barW - 2), h);
    }
    const rawY = bgy + bgh - (32 / 48) * (bgh - 6);
    ctx.strokeStyle = C.warn; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(bx, rawY); ctx.lineTo(bx + bgw, rawY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = C.warn; ctx.fillText("32b RAW", bx + 6, rawY - 4);
  }

  function drawReplay() {
    const r = readReplay();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`EVENT REPLAY  ·  BRANCH ${r.branchName}  ·  CURSOR ${r.cursor}  ·  DIFF ${r.diffCount}`, 16, 26);
    ctx.fillStyle = r.crcOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`main_len=${r.len}   fork_len=${r.forkLen}   checkpoint=${r.checkpoint}   integrity=${r.crcOk ? "CRC32C OK" : "TAMPER DETECTED"}`, 16, 44);

    const lx = 16, ly = 60, lw = Math.floor((W - 44) * (r.forked ? 0.5 : 1.0)), lh = H - ly - 32;
    const drawLogCol = (x, w, title, entries, isActive, checkTamper) => {
      ctx.fillStyle = C.face; ctx.fillRect(x, ly, w, lh);
      ctx.strokeStyle = isActive ? C.signal : C.rule; ctx.strokeRect(x + 0.5, ly + 0.5, w - 1, lh - 1);
      ctx.fillStyle = isActive ? C.signal : C.muted; ctx.font = MONO_SM;
      ctx.fillText(title, x + 12, ly + 20);
      const maxRows = Math.max(1, Math.min(16, entries.length));
      const rowH = Math.min(26, (lh - 38) / Math.max(1, maxRows));
      const start = Math.max(0, entries.length - maxRows);
      for (let i = start; i < entries.length; i++) {
        const e = entries[i];
        const ry = ly + 30 + (i - start) * rowH;
        const isBad = checkTamper && i === r.badIdx;
        const isCur = isActive && i + 1 === r.cursor;
        const isCkpt = i + 1 === r.checkpoint;
        if (isBad) { ctx.fillStyle = "rgba(255,129,118,0.2)"; ctx.fillRect(x + 6, ry, w - 12, rowH - 2); }
        else if (isCur) { ctx.fillStyle = "rgba(255,113,61,0.18)"; ctx.fillRect(x + 6, ry, w - 12, rowH - 2); }
        ctx.strokeStyle = isBad ? C.fault : isCkpt ? C.ok : "#1f2428";
        ctx.strokeRect(x + 6.5, ry + 0.5, w - 13, rowH - 3);
        ctx.fillStyle = isBad ? C.fault : isCur ? C.ink : C.sec;
        ctx.fillText(`#${e.seq} ${e.kindName} v=${e.payload}${isCkpt ? " [CKPT]" : ""}${isBad ? " [BAD]" : ""}`, x + 12, ry + rowH * 0.65);
        if (w > 340) { ctx.fillStyle = C.muted; ctx.fillText(e.crc, x + w - 92, ry + rowH * 0.65); }
      }
    };

    drawLogCol(lx, lw, `MAIN LOG (${r.len} events)`, r.mainLog, r.branch === 0, true);
    if (r.forked) {
      const rx = lx + lw + 12, rw = W - rx - 16;
      drawLogCol(rx, rw, `FORK BRANCH (${r.forkLen} events · diff=${r.diffCount})`, r.forkLog, r.branch === 1, false);
    }
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawWireRpc();
    else if (mode === 1) drawCrdt();
    else if (mode === 2) drawTsdb();
    else drawReplay();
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
    $("btn-w-push").addEventListener("click", () => dispatch("rpc_push"));
    $("btn-w-done").addEventListener("click", () => dispatch("rpc_complete"));
    $("btn-w-to").addEventListener("click", () => dispatch("rpc_timeout"));
    $("btn-w-tmp").addEventListener("click", () => dispatch("w_tamper"));
    bind("ctl-w-hi", "w_hi_wm");
    bind("ctl-w-lo", "w_lo_wm");

    for (let i = 0; i < 3; i++) $(`btn-cn${i}`).addEventListener("click", () => dispatch("c_node", i));
    $("btn-c-part").addEventListener("click", () => dispatch("c_partition"));
    $("btn-c-inc").addEventListener("click", () => dispatch("crdt_inc"));
    $("btn-c-dec").addEventListener("click", () => dispatch("crdt_dec"));
    $("btn-c-add").addEventListener("click", () => dispatch("crdt_add", 2));
    $("btn-c-rem").addEventListener("click", () => dispatch("crdt_remove", 2));
    $("btn-c-sync").addEventListener("click", () => dispatch("crdt_sync"));

    $("btn-t-regen").addEventListener("click", () => dispatch("tsdb_regen"));
    bind("ctl-t-freq", "t_freq");
    bind("ctl-t-spk", "t_spike");
    bind("ctl-t-bkt", "t_buckets");
    bind("ctl-t-z", "t_z_thresh");

    $("btn-e-app").addEventListener("click", () => dispatch("replay_append", 0));
    $("btn-e-fork").addEventListener("click", () => dispatch("replay_fork"));
    $("btn-e-ckpt").addEventListener("click", () => dispatch("replay_checkpoint"));
    $("btn-e-br").addEventListener("click", () => dispatch("replay_branch"));
    $("btn-e-tmp").addEventListener("click", () => dispatch("replay_tamper"));
    bind("ctl-e-cur", "e_cursor");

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
      const resp = await fetch("sync_telemetry_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      attachWasm(bytes);
      const urlMode = new URLSearchParams(window.location.search).get("mode");
      if (urlMode !== null && /^[0-3]$/.test(urlMode)) wasm.set_mode(Number(urlMode));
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
