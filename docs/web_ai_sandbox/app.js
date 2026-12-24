(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["tensor", "bpe", "ann", "vm"];
  const MODE_TITLES = ["TENSOR", "BPE", "ANN", "EXPR VM"];
  const T_OPS = ["MATMUL", "SOFTMAX", "RMSNORM", "ROPE", "INT8_QUANT"];
  const T_ERRS = ["OK", "NaNDetected", "ShapeMismatch", "InvalidDim"];
  const B_PRESETS = ["hello world hello", "blood wasm the best", "ai sandbox: ok!", "café ✓", "bad:FF FE 80"];
  const B_ERRS = ["OK", "InvalidUtf8", "RoundtripMismatch", "BufferOverflow"];
  const B_MERGES = {
    256: "he", 257: "ll", 258: "hell", 259: "hello",
    260: "th", 261: "the", 262: "wo", 263: "rl",
    264: "bl", 265: "oo", 266: "bloo", 267: "an",
    268: "sa", 269: "db", 270: "é", 271: " the",
    272: "<|bos|>", 273: "<|eos|>", 274: "<|sep|>",
  };
  const A_METRICS = ["Cosine", "L2", "Dot"];
  const A_ERRS = ["OK", "ZeroVector", "InvalidNprobe"];
  const V_PROGS = ["Arithmetic", "LoopSum", "TightLoop", "DivByZero", "HostCall"];
  const V_STATUS = ["READY", "RUNNING", "HALTED", "FAULTED"];
  const V_ERRS = ["OK", "OutOfFuel", "DivisionByZero", "HostDenied", "StackOverflow", "StackUnderflow", "InvalidOpcode"];
  const V_OPS = ["HALT", "PUSH", "ADD", "SUB", "MUL", "DIV", "LOAD", "STORE", "DUP", "JNZ", "HOST", "MOD"];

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
  const CLUSTER_COLORS = ["#9ccbdb", "#ff713d", "#9bd8b2", "#f6cb73"];

  const PARAM_IDS = {
    t_op: 0, tensor_op: 0,
    t_m: 1, m: 1,
    t_ka: 2, ka: 2,
    t_kb: 3, kb: 3,
    t_n: 4, n: 4,
    t_temp: 5, temp: 5,
    t_pos: 6, rope_pos: 6,
    t_nan: 7, inject_nan: 7,
    b_preset: 10, bpe_preset: 10,
    b_special: 11, special_tokens: 11,
    b_maxm: 12, max_merges: 12,
    a_dim: 20, dim: 20,
    a_metric: 21, metric: 21,
    a_nprobe: 22, nprobe: 22,
    a_topk: 23, topk: 23,
    a_qpre: 24, qpreset: 24,
    a_qx: 25, qx: 25,
    a_qy: 26, qy: 26,
    v_prog: 30, prog: 30,
    v_fuel: 31, fuel: 31,
    v_host: 32, host_allow: 32,
    v_n: 33, loop_n: 33,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    T_OP: 4, T_M: 5, T_KA: 6, T_KB: 7, T_N: 8, T_TEMP: 9, T_POS: 10, T_NAN: 11,
    T_SCALE: 12, T_MAXERR: 13, T_ERR: 14, T_CHK: 15, T_RMS: 16, T_STEP: 17,
    B_PRE: 20, B_SPEC: 21, B_MAXM: 22, B_INLEN: 23, B_TOKLEN: 24, B_DECLEN: 25,
    B_APP: 26, B_UTF8: 27, B_RT: 28, B_ERR: 29, B_CUSTOM: 30,
    A_DIM: 36, A_MET: 37, A_NP: 38, A_K: 39, A_QPRE: 40, A_QX: 41, A_QY: 42,
    A_VIS: 43, A_REC: 44, A_BESTE: 45, A_BESTI: 46, A_ERR: 47, A_HITS: 48,
    V_PROG: 56, V_FUEL_I: 57, V_FUEL: 58, V_HOST: 59, V_LOOP_N: 60, V_IP: 61,
    V_SP: 62, V_ST: 63, V_ERR: 64, V_STEPS: 65, V_RES: 66, V_CLEN: 67,
    V_TRH: 68, V_TRC: 69, V_HCALLS: 70,
    MCP_CMDS: 80, MCP_CODE: 81, MCP_OP: 82, CLICKS: 83,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across Tensor, BPE, ANN, and Expr VM.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (tensor|bpe|ann|vm or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "tensor_step", description: "Cycle tensor kernel operation and recompute.", inputSchema: { type: "object", properties: {} } },
    { name: "bpe_encode", description: "Encode custom UTF-8 text with byte-level BPE.", inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] } },
    { name: "vm_action", description: "Control Expr VM: step|run|reset.", inputSchema: { type: "object", properties: { action: { type: "string" } }, required: ["action"] } },
    { name: "step", description: "Advance studio frame clock by dt seconds.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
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
  let edges = "square";
  let reducedMotion = false;

  const MONO_SM = '10px "JetBrains Mono", ui-monospace, monospace';
  const DISPLAY = '600 13px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif';

  function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 96); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function writeUtf8(ptr, str, maxLen) {
    const out = new Uint8Array(memory.buffer, ptr, maxLen);
    let enc;
    if (typeof TextEncoder !== "undefined") {
      enc = new TextEncoder().encode(String(str || ""));
    } else {
      const s = String(str || "");
      enc = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) enc[i] = s.charCodeAt(i) & 0xff;
    }
    const n = Math.min(maxLen, enc.length);
    for (let i = 0; i < n; i++) out[i] = enc[i];
    return n;
  }

  function decodeUtf8(bytes) {
    if (typeof TextDecoder !== "undefined") {
      try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { /* fall through */ }
    }
    let out = "";
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      out += (b >= 32 && b < 127) ? String.fromCharCode(b) : `\\x${b.toString(16).padStart(2, "0")}`;
    }
    return out;
  }

  function tokLabel(tid) {
    if (B_MERGES[tid]) return B_MERGES[tid];
    if (tid >= 32 && tid < 127) return String.fromCharCode(tid);
    return `0x${tid.toString(16).padStart(2, "0")}`;
  }

  function readTensor() {
    const t = tel();
    const err = Math.round(t[TEL.T_ERR]);
    const op = Math.round(t[TEL.T_OP]);
    const a = Array.from(new Float32Array(memory.buffer, wasm.get_tensor_a_ptr(), 16)).map((v) => Number.isFinite(v) ? +v.toFixed(3) : null);
    const out = Array.from(new Float32Array(memory.buffer, wasm.get_tensor_out_ptr(), 16)).map((v) => Number.isFinite(v) ? +v.toFixed(3) : null);
    const q = Array.from(new Int32Array(memory.buffer, wasm.get_tensor_q_ptr(), 16));
    return {
      opId: op,
      op: T_OPS[op] || "MATMUL",
      m: Math.round(t[TEL.T_M]),
      ka: Math.round(t[TEL.T_KA]),
      kb: Math.round(t[TEL.T_KB]),
      n: Math.round(t[TEL.T_N]),
      temp: +t[TEL.T_TEMP].toFixed(2),
      ropePos: Math.round(t[TEL.T_POS]),
      injectNan: t[TEL.T_NAN] > 0.5,
      scale: +t[TEL.T_SCALE].toFixed(5),
      maxErr: +t[TEL.T_MAXERR].toFixed(5),
      rms: +t[TEL.T_RMS].toFixed(4),
      checksum: +t[TEL.T_CHK].toFixed(4),
      errCode: err,
      err: T_ERRS[err] || "Unknown",
      ok: err === 0,
      crc: hex32(wasm.get_t_crc()),
      a,
      out,
      q,
    };
  }

  function readBpe() {
    const t = tel();
    const err = Math.round(t[TEL.B_ERR]);
    const inLen = Math.round(t[TEL.B_INLEN]);
    const tokLen = Math.round(t[TEL.B_TOKLEN]);
    const decLen = Math.round(t[TEL.B_DECLEN]);
    const inBytes = new Uint8Array(memory.buffer, wasm.get_bpe_in_ptr(), inLen).slice();
    const decBytes = new Uint8Array(memory.buffer, wasm.get_bpe_dec_ptr(), decLen).slice();
    const toks = Array.from(new Uint32Array(memory.buffer, wasm.get_bpe_toks_ptr(), tokLen));
    return {
      preset: Math.round(t[TEL.B_PRE]),
      specialTokens: t[TEL.B_SPEC] > 0.5,
      maxMerges: Math.round(t[TEL.B_MAXM]),
      mergesApplied: Math.round(t[TEL.B_APP]),
      inLen,
      tokLen,
      decLen,
      utf8Ok: t[TEL.B_UTF8] > 0.5,
      roundtripOk: t[TEL.B_RT] > 0.5,
      inputPreview: decodeUtf8(inBytes),
      decodedPreview: decodeUtf8(decBytes),
      tokens: toks,
      tokenLabels: toks.map(tokLabel),
      errCode: err,
      err: B_ERRS[err] || "Unknown",
      ok: err === 0,
      crc: hex32(wasm.get_b_crc()),
    };
  }

  function readAnn() {
    const t = tel();
    const err = Math.round(t[TEL.A_ERR]);
    const topk = Math.round(t[TEL.A_K]);
    const metricId = Math.round(t[TEL.A_MET]);
    const vecsRaw = new Float32Array(memory.buffer, wasm.get_ann_vecs_ptr(), 128);
    const centsRaw = new Float32Array(memory.buffer, wasm.get_ann_cents_ptr(), 16);
    const cids = new Uint32Array(memory.buffer, wasm.get_ann_cid_ptr(), 32);
    const pmask = Array.from(new Uint32Array(memory.buffer, wasm.get_ann_pmask_ptr(), 4));
    const exact = Array.from(new Uint32Array(memory.buffer, wasm.get_ann_exact_ptr(), topk));
    const ivf = Array.from(new Uint32Array(memory.buffer, wasm.get_ann_ivf_ptr(), topk)).filter((x) => x < 32);
    const scores = new Float32Array(memory.buffer, wasm.get_ann_scores_ptr(), 32);
    const vectors = [];
    for (let i = 0; i < 32; i++) {
      vectors.push({ id: i, x: vecsRaw[i * 4], y: vecsRaw[i * 4 + 1], z: vecsRaw[i * 4 + 2], w: vecsRaw[i * 4 + 3], cluster: cids[i], score: +scores[i].toFixed(3) });
    }
    const centroids = [];
    for (let c = 0; c < 4; c++) {
      centroids.push({ id: c, x: centsRaw[c * 4], y: centsRaw[c * 4 + 1], probed: pmask[c] !== 0 });
    }
    return {
      dim: Math.round(t[TEL.A_DIM]),
      metricId,
      metric: A_METRICS[metricId] || "Cosine",
      nprobe: Math.round(t[TEL.A_NP]),
      topk,
      qpreset: Math.round(t[TEL.A_QPRE]),
      qx: +t[TEL.A_QX].toFixed(2),
      qy: +t[TEL.A_QY].toFixed(2),
      visited: Math.round(t[TEL.A_VIS]),
      total: 32,
      hits: Math.round(t[TEL.A_HITS]),
      recallAtK: +t[TEL.A_REC].toFixed(3),
      exactTopK: exact,
      ivfTopK: ivf,
      errCode: err,
      err: A_ERRS[err] || "Unknown",
      ok: err === 0,
      crc: hex32(wasm.get_a_crc()),
      vectors,
      centroids,
    };
  }

  function readVm() {
    const t = tel();
    const err = Math.round(t[TEL.V_ERR]);
    const st = Math.round(t[TEL.V_ST]);
    const clen = Math.round(t[TEL.V_CLEN]);
    const sp = Math.round(t[TEL.V_SP]);
    const codeRaw = new Uint32Array(memory.buffer, wasm.get_vm_code_ptr(), clen * 2);
    const code = [];
    for (let i = 0; i < clen; i++) {
      code.push({ ip: i, opId: codeRaw[i * 2], op: V_OPS[codeRaw[i * 2]] || "?", arg: codeRaw[i * 2 + 1] });
    }
    const stack = Array.from(new Int32Array(memory.buffer, wasm.get_vm_stack_ptr(), sp));
    const trCnt = Math.round(t[TEL.V_TRC]);
    const trHead = Math.round(t[TEL.V_TRH]);
    const trRaw = new Uint32Array(memory.buffer, wasm.get_vm_trace_ptr(), 32);
    const trace = [];
    for (let i = 0; i < trCnt; i++) {
      const idx = (trHead - trCnt + i + 8) % 8;
      const b = idx * 4;
      trace.push({ ip: trRaw[b], op: V_OPS[trRaw[b + 1]] || "?", arg: trRaw[b + 2], sp: trRaw[b + 3] });
    }
    return {
      progId: Math.round(t[TEL.V_PROG]),
      prog: V_PROGS[Math.round(t[TEL.V_PROG])] || "Arithmetic",
      fuelInit: Math.round(t[TEL.V_FUEL_I]),
      fuel: Math.round(t[TEL.V_FUEL]),
      hostAllow: t[TEL.V_HOST] > 0.5,
      hostCalls: Math.round(t[TEL.V_HCALLS]),
      loopN: Math.round(t[TEL.V_LOOP_N]),
      ip: Math.round(t[TEL.V_IP]),
      sp,
      statusId: st,
      status: V_STATUS[st] || "READY",
      errCode: err,
      err: V_ERRS[err] || "Unknown",
      steps: Math.round(t[TEL.V_STEPS]),
      result: Math.round(t[TEL.V_RES]),
      ok: err === 0,
      crc: hex32(wasm.get_v_crc()),
      code,
      stack,
      trace,
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "tensor",
      frame: Math.round(t[TEL.FRAME]),
      running: t[TEL.RUN] > 0.5,
      time: +t[TEL.TIME].toFixed(3),
      hash: hex32(wasm.get_hash()),
      edges,
      reducedMotion,
      imports: importCount,
      exports: exportCount,
      wasmBytes,
      mcpCommands: Math.round(t[TEL.MCP_CMDS]),
      mcpCode: Math.round(t[TEL.MCP_CODE]),
      clicks: Math.round(t[TEL.CLICKS]),
      tensor: readTensor(),
      bpe: readBpe(),
      ann: readAnn(),
      vm: readVm(),
    };
  }

  function setEdges(shape) {
    edges = ["square", "chamfered", "rounded"].includes(shape) ? shape : "square";
    if (typeof document !== "undefined") {
      document.documentElement.dataset.edges = edges;
      for (const k of ["square", "chamfered", "rounded"]) {
        toggleClass(`btn-edge-${k}`, "active", k === edges);
      }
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
    syncDom();
    render();
    return ok;
  }

  function setMode(m) {
    if (!wasm) return 0;
    const idx = typeof m === "number" ? m : MODES.indexOf(String(m || "").toLowerCase());
    const out = wasm.set_mode(idx < 0 ? 0 : idx);
    syncDom();
    render();
    return out;
  }

  function step(dt) {
    if (!wasm) return 0;
    const h = wasm.step_studio(Number(dt) || 0.04);
    syncDom();
    render();
    return h;
  }

  function encodeCustomBpe(text) {
    if (!wasm) return 0;
    const n = writeUtf8(wasm.get_bpe_in_ptr(), text, 64);
    const out = wasm.bpe_encode(n);
    syncDom();
    render();
    return out;
  }

  function dispatch(action, payload) {
    if (!wasm) return null;
    const t = tel();
    if (action === "mode") wasm.set_mode(Number(payload) || 0);
    else if (action === "toggle_run") wasm.set_run(t[TEL.RUN] > 0.5 ? 0 : 1);
    else if (action === "run") wasm.set_run(payload ? 1 : 0);
    else if (action === "step") wasm.step_studio(Number(payload) || 0.04);
    else if (action === "reset") wasm.init_studio(5201);
    else if (action === "t_step") wasm.tensor_step();
    else if (action === "t_nan") wasm.set_param(7, t[TEL.T_NAN] > 0.5 ? 0 : 1);
    else if (action === "t_mismatch") { wasm.set_param(0, 0); wasm.set_param(2, 3); wasm.set_param(3, 4); }
    else if (action === "b_spec") wasm.set_param(11, t[TEL.B_SPEC] > 0.5 ? 0 : 1);
    else if (action === "b_enc") encodeCustomBpe(payload !== undefined ? String(payload) : ($("ctl-b-custom") ? $("ctl-b-custom").value : "blood"));
    else if (action === "v_step") wasm.vm_step();
    else if (action === "v_run") wasm.vm_run();
    else if (action === "v_reset") wasm.vm_reset();
    else if (action === "v_host") wasm.set_param(32, t[TEL.V_HOST] > 0.5 ? 0 : 1);
    syncDom();
    render();
    return snapshot();
  }

  function callTool(name, args) {
    return callMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args || {} } });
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
    const len = writeUtf8(wasm.get_mcp_buf_ptr(), rawStr, 1024);
    const parseCode = wasm.mcp_parse_buf(len);
    const id = req.id === undefined ? null : req.id;
    const method = req.method || "";
    let result;
    if (method === "initialize") {
      wasm.mcp_exec(1, 0, 0);
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "ai_sandbox_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "tensor_step") {
        wasm.mcp_exec(9, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify(readTensor()) }] };
      } else if (name === "bpe_encode") {
        encodeCustomBpe(String(a.text || ""));
        wasm.mcp_exec(6, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify(readBpe()) }] };
      } else if (name === "vm_action") {
        const map = { step: 0, run: 1, reset: 2 };
        const actId = Object.prototype.hasOwnProperty.call(map, a.action) ? map[a.action] : 99;
        wasm.mcp_exec(8, actId, 0);
        result = { content: [{ type: "text", text: JSON.stringify(readVm()) }] };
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

    setText("k0-v", `${T_OPS[Math.round(t[TEL.T_OP])]} / ${T_ERRS[Math.round(t[TEL.T_ERR])]}`);
    setText("k1-v", `${Math.round(t[TEL.B_TOKLEN])}T / ${t[TEL.B_RT] > 0.5 && t[TEL.B_UTF8] > 0.5 ? "RT OK" : B_ERRS[Math.round(t[TEL.B_ERR])]}`);
    setText("k2-v", `R@${Math.round(t[TEL.A_K])}=${(t[TEL.A_REC] * 100).toFixed(0)}% (${Math.round(t[TEL.A_VIS])}/32)`);
    setText("k3-v", `${V_STATUS[Math.round(t[TEL.V_ST])]} res=${Math.round(t[TEL.V_RES])}`);

    setVal("ctl-t-op", Math.round(t[TEL.T_OP]));
    setText("v-t-m", String(Math.round(t[TEL.T_M]))); setVal("ctl-t-m", Math.round(t[TEL.T_M]));
    setText("v-t-ka", String(Math.round(t[TEL.T_KA]))); setVal("ctl-t-ka", Math.round(t[TEL.T_KA]));
    setText("v-t-kb", String(Math.round(t[TEL.T_KB]))); setVal("ctl-t-kb", Math.round(t[TEL.T_KB]));
    setText("v-t-n", String(Math.round(t[TEL.T_N]))); setVal("ctl-t-n", Math.round(t[TEL.T_N]));
    setText("v-t-temp", t[TEL.T_TEMP].toFixed(1)); setVal("ctl-t-temp", t[TEL.T_TEMP].toFixed(1));
    setText("v-t-pos", String(Math.round(t[TEL.T_POS]))); setVal("ctl-t-pos", Math.round(t[TEL.T_POS]));
    const nanOn = t[TEL.T_NAN] > 0.5;
    setText("btn-t-nan", nanOn ? "Clear NaN" : "Inject NaN");

    setVal("ctl-b-pre", Math.round(t[TEL.B_PRE]));
    setText("v-b-maxm", String(Math.round(t[TEL.B_MAXM]))); setVal("ctl-b-maxm", Math.round(t[TEL.B_MAXM]));
    const bSpec = t[TEL.B_SPEC] > 0.5;
    setText("btn-b-spec", `Special Tokens: ${bSpec ? "ON" : "OFF"}`);
    toggleClass("btn-b-spec", "ok", bSpec);

    setVal("ctl-a-dim", Math.round(t[TEL.A_DIM]));
    setVal("ctl-a-metric", Math.round(t[TEL.A_MET]));
    setText("v-a-np", String(Math.round(t[TEL.A_NP]))); setVal("ctl-a-np", Math.round(t[TEL.A_NP]));
    setText("v-a-k", String(Math.round(t[TEL.A_K]))); setVal("ctl-a-k", Math.round(t[TEL.A_K]));
    setVal("ctl-a-qpre", Math.round(t[TEL.A_QPRE]));
    setText("v-a-qx", t[TEL.A_QX].toFixed(2)); setVal("ctl-a-qx", t[TEL.A_QX].toFixed(2));
    setText("v-a-qy", t[TEL.A_QY].toFixed(2)); setVal("ctl-a-qy", t[TEL.A_QY].toFixed(2));

    setVal("ctl-v-prog", Math.round(t[TEL.V_PROG]));
    setText("v-v-fuel", String(Math.round(t[TEL.V_FUEL_I]))); setVal("ctl-v-fuel", Math.round(t[TEL.V_FUEL_I]));
    setText("v-v-n", String(Math.round(t[TEL.V_LOOP_N]))); setVal("ctl-v-n", Math.round(t[TEL.V_LOOP_N]));
    const hOn = t[TEL.V_HOST] > 0.5;
    setText("btn-v-host", `Host: ${hOn ? "ALLOWED" : "DENIED"}`);
    toggleClass("btn-v-host", "ok", hOn);
    toggleClass("btn-v-host", "fault", !hOn);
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
    wasm.init_studio(5201);
    return { importCount, exportCount, wasmBytes, exports: exportsList.map((e) => e.name) };
  }

  const api = {
    snapshot,
    setMode,
    step,
    dispatch,
    setParam,
    setEdges,
    setReducedMotion,
    encodeCustomBpe,
    listTools: () => TOOLS.slice(),
    callTool,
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

  function boxPath(x, y, w, h, r) {
    ctx.beginPath();
    if (edges === "rounded" && ctx.roundRect) {
      ctx.roundRect(x, y, w, h, Math.min(r || 6, w / 2, h / 2));
    } else if (edges === "chamfered") {
      const c = Math.min(r || 6, w / 2, h / 2);
      ctx.moveTo(x, y); ctx.lineTo(x + w - c, y); ctx.lineTo(x + w, y + c);
      ctx.lineTo(x + w, y + h); ctx.lineTo(x + c, y + h); ctx.lineTo(x, y + h - c);
      ctx.closePath();
    } else {
      ctx.rect(x, y, w, h);
    }
  }

  function panel(x, y, w, h, fill, stroke) {
    boxPath(x, y, w, h, 6);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.stroke();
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

  function drawMat4(x, y, w, h, title, vals, rows, cols, isInt, accent) {
    panel(x, y, w, h, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(title, x + 12, y + 19);
    const cw = (w - 24) / 4;
    const ch = (h - 42) / 4;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const cx = x + 12 + c * cw;
        const cy = y + 30 + r * ch;
        const active = r < rows && c < cols;
        const v = vals[r * 4 + c];
        const mag = v === null ? 1 : Math.min(1, Math.abs(v) / (isInt ? 127 : 3));
        const fill = !active ? "#090b0c" : v === null ? "#3a1514" : (v >= 0 ? `rgba(255,113,61,${0.08 + mag * 0.28})` : `rgba(156,203,219,${0.08 + mag * 0.25})`);
        panel(cx + 2, cy + 2, cw - 4, ch - 4, fill, active ? (v === null ? C.fault : accent) : "#1d2125");
        ctx.fillStyle = !active ? "#3d4449" : v === null ? C.fault : C.ink;
        ctx.font = '400 11px "JetBrains Mono", monospace';
        const txt = !active ? "·" : v === null ? "NaN" : isInt ? String(v) : v.toFixed(2);
        ctx.fillText(txt, cx + 8, cy + ch * 0.58);
      }
    }
  }

  function drawTensor() {
    const tn = readTensor();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`TENSOR KERNEL  ·  ${tn.op}  ·  ${tn.ok ? "OK" : "GUARD: " + tn.err}`, 16, 26);
    ctx.fillStyle = tn.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`shape=(${tn.m}×${tn.ka})·(${tn.kb}×${tn.n})  temp=${tn.temp}  pos=${tn.ropePos}  rms=${tn.rms}  scale=${tn.scale}  crc=${tn.crc}`, 16, 44);

    const px = 16, py = 60, pw = W - 32;
    const mh = Math.floor((H - py - 102) * 0.96);
    const mw = Math.floor((pw - 12) / 2);
    drawMat4(px, py, mw, mh, "INPUT A (4×4 SLICE)", tn.a, tn.m, tn.ka, false, "#3f474c");
    const outTitle = tn.opId === 4 ? "OUTPUT INT8 Q (SYMMETRIC)" : `OUTPUT (${tn.op})`;
    drawMat4(px + mw + 12, py, mw, mh, outTitle, tn.opId === 4 ? tn.q : tn.out, tn.m, tn.opId === 0 ? tn.n : tn.ka, tn.opId === 4, tn.ok ? C.signal : C.fault);

    const fy = py + mh + 12, fh = H - fy - 34;
    panel(px, fy, pw, fh, C.face, tn.ok ? C.rule : C.fault);
    ctx.fillStyle = tn.ok ? C.muted : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`CHECKSUM=${tn.checksum}   MAX_QUANT_ERR=${tn.maxErr}   GUARD=${tn.err}   NAN_INJECT=${tn.injectNan ? 1 : 0}`, px + 14, fy + 24);
    ctx.fillStyle = C.info;
    ctx.fillText(tn.opId === 0 ? "Rule: matmul requires K_A == K_B" : tn.opId === 1 ? "Rule: softmax row sums = 1.0 (exp(x-max)/sum)" : tn.opId === 2 ? "Rule: RMSNorm x / sqrt(mean(x^2)+1e-5) * gamma" : tn.opId === 3 ? "Rule: RoPE rotates (x[2k], x[2k+1]) by pos * freq" : "Rule: int8 q = clamp(round(x / scale), -127, 127)", px + 14, fy + 44);
  }

  function drawBpe() {
    const bp = readBpe();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`BYTE-LEVEL BPE  ·  ${bp.inLen}B -> ${bp.tokLen} TOKENS  ·  ${bp.ok ? "ROUNDTRIP OK" : "GUARD: " + bp.err}`, 16, 26);
    ctx.fillStyle = bp.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`merges=${bp.mergesApplied}/${bp.maxMerges}  special=${bp.specialTokens ? "ON" : "OFF"}  utf8=${bp.utf8Ok ? "VALID" : "INVALID"}  rt=${bp.roundtripOk ? "EXACT" : "FAIL"}  crc=${bp.crc}`, 16, 44);

    const px = 16, py = 60, pw = W - 32;
    panel(px, py, pw, 72, C.face, bp.utf8Ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`INPUT (${bp.inLen} BYTES)  ·  PRESET="${B_PRESETS[bp.preset] || "custom"}"`, px + 14, py + 20);
    ctx.fillStyle = C.ink; ctx.font = '400 13px "JetBrains Mono", monospace';
    ctx.fillText(bp.inputPreview.slice(0, 64), px + 14, py + 48);

    const ty = py + 84, th = H - ty - 114;
    panel(px, ty, pw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`TOKEN STREAM (${bp.tokLen} TOKENS)  ·  ORANGE=MERGED(256+)  YELLOW=SPECIAL(272+)`, px + 14, ty + 20);
    let tx = px + 14, rowY = ty + 34;
    const chipH = 38;
    for (let i = 0; i < bp.tokens.length; i++) {
      const tid = bp.tokens[i];
      const lbl = bp.tokenLabels[i];
      const cw = Math.max(48, lbl.length * 7.5 + 18);
      if (tx + cw > px + pw - 14) { tx = px + 14; rowY += chipH + 6; }
      if (rowY + chipH > ty + th - 8) break;
      const col = tid >= 272 ? C.warn : tid >= 256 ? C.signal : C.info;
      panel(tx, rowY, cw, chipH, tid >= 272 ? "#262010" : tid >= 256 ? "#24140e" : C.raised, col);
      ctx.fillStyle = col; ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText(String(tid), tx + 6, rowY + 14);
      ctx.fillStyle = C.ink; ctx.font = MONO_SM;
      ctx.fillText(lbl.replace(/ /g, "·"), tx + 6, rowY + 29);
      tx += cw + 5;
    }

    const dy = ty + th + 12, dh = H - dy - 34;
    panel(px, dy, pw, dh, C.face, bp.roundtripOk ? C.ok : C.fault);
    ctx.fillStyle = bp.roundtripOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`DECODED (${bp.decLen}B)  ·  UTF-8=${bp.utf8Ok ? "OK" : "INVALID"}  EXACT_MATCH=${bp.roundtripOk ? "YES" : "NO"}`, px + 14, dy + 22);
    ctx.fillStyle = C.ink; ctx.font = '400 12px "JetBrains Mono", monospace';
    ctx.fillText(bp.decodedPreview.slice(0, 64), px + 14, dy + 44);
  }

  function drawAnn() {
    const an = readAnn();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`IVF-FLAT ANN  ·  ${an.dim}D ${an.metric.toUpperCase()}  ·  RECALL@${an.topk}=${(an.recallAtK * 100).toFixed(0)}%  ·  ${an.ok ? "OK" : "GUARD: " + an.err}`, 16, 26);
    ctx.fillStyle = an.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`nprobe=${an.nprobe}/4  visited=${an.visited}/32  hits=${an.hits}/${an.topk}  q=(${an.qx},${an.qy})  crc=${an.crc}`, 16, 44);

    const px = 16, py = 60, pw = Math.floor((W - 44) * 0.62), ph = H - py - 34;
    panel(px, py, pw, ph, C.face, an.ok ? C.rule : C.fault);
    const sx = (v) => px + pw * 0.5 + v * (pw * 0.42);
    const sy = (v) => py + ph * 0.5 - v * (ph * 0.42);

    ctx.strokeStyle = "#24292e";
    ctx.beginPath(); ctx.moveTo(sx(-1), sy(0)); ctx.lineTo(sx(1), sy(0)); ctx.moveTo(sx(0), sy(-1)); ctx.lineTo(sx(0), sy(1)); ctx.stroke();

    const exactSet = new Set(an.exactTopK);
    const ivfSet = new Set(an.ivfTopK);

    // Centroids & probe halos
    for (const c of an.centroids) {
      const cx = sx(c.x), cy = sy(c.y);
      ctx.beginPath(); ctx.arc(cx, cy, c.probed ? 48 : 26, 0, Math.PI * 2);
      ctx.strokeStyle = c.probed ? CLUSTER_COLORS[c.id] : "#2b3035";
      ctx.setLineDash(c.probed ? [] : [3, 4]); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = CLUSTER_COLORS[c.id];
      ctx.fillRect(cx - 5, cy - 5, 10, 10);
      ctx.font = MONO_SM; ctx.fillText(`C${c.id}${c.probed ? "*" : ""}`, cx + 8, cy - 6);
    }

    // Vectors
    for (const v of an.vectors) {
      const vx = sx(v.x), vy = sy(v.y);
      const isE = exactSet.has(v.id), isI = ivfSet.has(v.id);
      if (isE) {
        ctx.beginPath(); ctx.strokeStyle = isI ? C.ok : C.fault;
        ctx.moveTo(sx(an.qx), sy(an.qy)); ctx.lineTo(vx, vy); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(vx, vy, isI || isE ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = CLUSTER_COLORS[v.cluster]; ctx.fill();
      if (isE || isI) {
        ctx.lineWidth = 2; ctx.strokeStyle = isI && isE ? C.ok : isE ? C.fault : C.warn; ctx.stroke(); ctx.lineWidth = 1;
      }
    }

    // Query star
    const qpx = sx(an.qx), qpy = sy(an.qy);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(qpx - 7, qpy); ctx.lineTo(qpx + 7, qpy); ctx.moveTo(qpx, qpy - 7); ctx.lineTo(qpx, qpy + 7); ctx.stroke();
    ctx.lineWidth = 1;

    // Right comparison panel
    const rx = px + pw + 12, rw = W - rx - 16;
    panel(rx, py, rw, ph, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`EXACT TOP-${an.topk} (32/32) vs IVF (${an.visited}/32)`, rx + 12, py + 22);
    for (let i = 0; i < an.topk; i++) {
      const eid = an.exactTopK[i];
      const iid = an.ivfTopK[i];
      const hit = ivfSet.has(eid);
      const rowY = py + 44 + i * 24;
      ctx.fillStyle = hit ? C.ok : C.fault;
      ctx.fillText(`#${i + 1} exact=#${String(eid).padStart(2, "0")}  ivf=${iid !== undefined ? "#" + String(iid).padStart(2, "0") : "--"}  ${hit ? "HIT" : "MISS"}`, rx + 12, rowY);
    }
    ctx.fillStyle = C.muted;
    ctx.fillText("GREEN RING = Exact∩IVF hit", rx + 12, py + ph - 52);
    ctx.fillText("RED RING   = Exact missed by nprobe", rx + 12, py + ph - 34);
    ctx.fillText("DASHED     = Unprobed centroid", rx + 12, py + ph - 16);
  }

  function drawVm() {
    const vm = readVm();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`EXPR VM  ·  ${vm.prog.toUpperCase()}  ·  ${vm.status}  ·  ${vm.ok ? "OK" : "GUARD: " + vm.err}`, 16, 26);
    ctx.fillStyle = vm.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`ip=${vm.ip}  sp=${vm.sp}  fuel=${vm.fuel}/${vm.fuelInit}  steps=${vm.steps}  result=${vm.result}  host=${vm.hostAllow ? "ALLOW" : "DENY"}  crc=${vm.crc}`, 16, 44);

    const px = 16, py = 60, pw = W - 32, ph = H - py - 34;
    const cw = Math.floor(pw * 0.44), sw = Math.floor(pw * 0.24), tw = pw - cw - sw - 16;

    // Bytecode listing
    panel(px, py, cw, ph, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`BYTECODE (${vm.code.length} INSNS)`, px + 12, py + 20);
    for (let i = 0; i < vm.code.length && i < 18; i++) {
      const ins = vm.code[i];
      const ry = py + 34 + i * 20;
      const cur = i === vm.ip && (vm.statusId === 0 || vm.statusId === 1);
      if (cur) { ctx.fillStyle = "#281711"; ctx.fillRect(px + 8, ry - 12, cw - 16, 17); }
      ctx.fillStyle = cur ? C.signal : C.info; ctx.font = MONO_SM;
      const argStr = ins.op === "PUSH" || ins.op === "LOAD" || ins.op === "STORE" || ins.op === "JNZ" || ins.op === "HOST" ? ` ${ins.arg}` : "";
      ctx.fillText(`${cur ? ">" : " "} ${String(i).padStart(2, "0")}: ${ins.op}${argStr}`, px + 12, ry);
    }

    // Operand stack
    const sx = px + cw + 8;
    panel(sx, py, sw, ph, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`STACK (sp=${vm.sp})`, sx + 12, py + 20);
    for (let i = 0; i < Math.min(12, vm.stack.length); i++) {
      const idx = vm.stack.length - 1 - i;
      const ry = py + 36 + i * 26;
      panel(sx + 12, ry, sw - 24, 22, idx === vm.stack.length - 1 ? "#24140e" : C.raised, idx === vm.stack.length - 1 ? C.signal : C.rule);
      ctx.fillStyle = C.ink; ctx.fillText(`[${idx}] ${vm.stack[idx]}`, sx + 20, ry + 15);
    }

    // Fuel bar + Trace ring
    const tx = sx + sw + 8;
    panel(tx, py, tw, ph, C.face, vm.ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`FUEL ${vm.fuel}/${vm.fuelInit}`, tx + 12, py + 20);
    const fw = tw - 24, frac = Math.max(0, Math.min(1, vm.fuel / Math.max(1, vm.fuelInit)));
    ctx.fillStyle = "#191d20"; ctx.fillRect(tx + 12, py + 28, fw, 12);
    ctx.fillStyle = vm.errCode === 1 ? C.fault : frac < 0.25 ? C.warn : C.ok;
    ctx.fillRect(tx + 12, py + 28, fw * frac, 12);
    ctx.fillStyle = C.muted;
    ctx.fillText("TRACE RING", tx + 12, py + 62);
    const recent = vm.trace.slice(-8).reverse();
    for (let i = 0; i < recent.length; i++) {
      const e = recent[i];
      ctx.fillStyle = e.op === "HOST" && !vm.hostAllow ? C.fault : C.ink;
      ctx.fillText(`@${String(e.ip).padStart(2, "0")} ${e.op} ${e.arg} sp=${e.sp}`, tx + 12, py + 82 + i * 18);
    }
    if (!vm.ok) {
      ctx.fillStyle = C.fault;
      ctx.fillText(`FAULT: ${vm.err}`, tx + 12, py + ph - 18);
    }
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawTensor();
    else if (mode === 1) drawBpe();
    else if (mode === 2) drawAnn();
    else drawVm();
    ctx.font = MONO_SM;
    ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   edges=${edges}   hash=${hex32(wasm.get_hash())}   imports=${importCount}`, 16, H - 10);
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    window.addEventListener("resize", resize);
    for (let i = 0; i < 4; i++) $(`mode-${i}`).addEventListener("click", () => dispatch("mode", i));
    for (const k of ["square", "chamfered", "rounded"]) {
      $(`btn-edge-${k}`).addEventListener("click", () => setEdges(k));
    }
    $("btn-motion").addEventListener("click", () => setReducedMotion(!reducedMotion));
    $("btn-run").addEventListener("click", () => dispatch("toggle_run"));
    $("btn-step").addEventListener("click", () => dispatch("step", 0.04));
    $("btn-reset").addEventListener("click", () => dispatch("reset"));

    const bind = (id, key) => $(id).addEventListener("input", (e) => setParam(key, Number(e.target.value)));
    const bindSel = (id, key) => $(id).addEventListener("change", (e) => setParam(key, Number(e.target.value)));

    bindSel("ctl-t-op", "t_op");
    bind("ctl-t-m", "t_m");
    bind("ctl-t-ka", "t_ka");
    bind("ctl-t-kb", "t_kb");
    bind("ctl-t-n", "t_n");
    bind("ctl-t-temp", "t_temp");
    bind("ctl-t-pos", "t_pos");
    $("btn-t-step").addEventListener("click", () => dispatch("t_step"));
    $("btn-t-nan").addEventListener("click", () => dispatch("t_nan"));
    $("btn-t-mismatch").addEventListener("click", () => dispatch("t_mismatch"));

    bindSel("ctl-b-pre", "b_preset");
    bind("ctl-b-maxm", "b_maxm");
    $("btn-b-enc").addEventListener("click", () => dispatch("b_enc"));
    $("btn-b-spec").addEventListener("click", () => dispatch("b_spec"));

    bindSel("ctl-a-dim", "a_dim");
    bindSel("ctl-a-metric", "a_metric");
    bind("ctl-a-np", "a_nprobe");
    bind("ctl-a-k", "a_topk");
    bindSel("ctl-a-qpre", "a_qpre");
    bind("ctl-a-qx", "a_qx");
    bind("ctl-a-qy", "a_qy");

    bindSel("ctl-v-prog", "v_prog");
    bind("ctl-v-fuel", "v_fuel");
    bind("ctl-v-n", "v_n");
    $("btn-v-step").addEventListener("click", () => dispatch("v_step"));
    $("btn-v-run").addEventListener("click", () => dispatch("v_run"));
    $("btn-v-reset").addEventListener("click", () => dispatch("v_reset"));
    $("btn-v-host").addEventListener("click", () => dispatch("v_host"));

    $("mcp-send").addEventListener("click", () => callMcp($("mcp-in").value));
    $("mcp-init").addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
    $("mcp-list").addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.04, Math.max(0.008, (ts - lastTs) / 1000)) : 1 / 60;
    lastTs = ts;
    if (wasm) {
      if (!reducedMotion) wasm.step_studio(dt);
      render();
      if ((Math.round(tel()[TEL.FRAME]) % 8) === 0) syncDom();
    }
    requestAnimationFrame(frame);
  }

  async function boot() {
    resize();
    bindEvents();
    const qs = new URLSearchParams(window.location.search);
    const qEdges = qs.get("edges");
    if (qEdges) setEdges(qEdges);
    if (qs.get("reduced") === "1") setReducedMotion(true);
    try {
      const resp = await fetch("ai_sandbox_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      attachWasm(bytes);
      if (reducedMotion) wasm.set_run(0);
      const urlMode = qs.get("mode");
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
