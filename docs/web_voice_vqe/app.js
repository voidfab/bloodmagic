(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["aec", "mel", "ab", "routing"];
  const MODE_TITLES = [
    "AEC & Beamform",
    "Mel & Formant",
    "A/B & Quality",
    "Capture & Routing",
  ];
  const VOWELS = ["/a/ AH", "/i/ EE", "/u/ OO", "/e/ EH"];
  const AB_VIEWS = ["A/REF", "B/DEG", "SPLIT"];
  const RT_NODES = ["MIC", "AEC", "NS", "VAD", "ASR", "SPK"];
  const RT_STAGES = ["CAP", "AEC", "VAD", "ASR", "LLM", "TTS"];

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
    aec_mu: 0, mu: 0,
    aec_dtd_thr: 1, dtd_thr: 1,
    bf_doa: 2, doa: 2,
    bf_freq: 3, freq: 3,
    bf_mics: 4, mics: 4,
    mel_vowel: 5, vowel: 5,
    mel_f0: 6, f0: 6,
    mel_jit: 7, jitter: 7,
    mel_noise: 8,
    ab_noise: 9,
    ab_lag: 10, lag: 10,
    ab_clip: 11, clip: 11,
    ab_drop: 12,
    ab_view: 13,
    rt_s0: 14, rt_s1: 15, rt_s2: 16, rt_s3: 17, rt_s4: 18, rt_s5: 19,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    AEC_MU: 4, AEC_DTD_THR: 5, AEC_DT_ON: 6, AEC_DTD_ACT: 7, AEC_DTD_CNT: 8,
    AEC_ERLE: 9, AEC_MISALIGN: 10, AEC_HEAD: 11,
    BF_DOA: 12, BF_FREQ: 13, BF_MICS: 14, BF_PEAK_DEG: 15, BF_NULL_DB: 16,
    MEL_VOWEL: 20, MEL_F0_BASE: 21, MEL_JIT_AMT: 22, MEL_NOISE: 23, MEL_HEAD: 24,
    MEL_F0_CUR: 25, MEL_F1_CUR: 26, MEL_F2_CUR: 27, MEL_F3_CUR: 28,
    MEL_HNR: 29, MEL_JIT_PCT: 30,
    AB_NOISE: 32, AB_LAG_IN: 33, AB_CLIP: 34, AB_DROP: 35,
    AB_SNR: 36, AB_SISDR: 37, AB_LSD: 38, AB_MCD: 39,
    AB_EST_LAG: 40, AB_DEFECTS: 41, AB_VIEW: 42,
    RT_GUARD: 44, RT_LOOP: 45, RT_BLOCKED: 46, RT_EDGES: 47,
    RT_TOT_MS: 48, RT_BUD_MS: 49, RT_OVER: 50, RT_PRESET: 51, RT_LOOP_MASK: 52,
    MCP_CMDS: 56, MCP_CODE: 57, MCP_OP: 58, CLICKS: 59,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across all 4 Voice VQE engines.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (aec|mel|ab|routing or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "aec_toggle_dt", description: "Toggle near-end double-talk injection for DTD freeze test.", inputSchema: { type: "object", properties: {} } },
    { name: "mel_set_vowel", description: "Select vowel formant preset (0=/a/, 1=/i/, 2=/u/, 3=/e/).", inputSchema: { type: "object", properties: { vowel: { type: "number" } }, required: ["vowel"] } },
    { name: "ab_inject_defect", description: "Inject noise/dropout burst into A/B quality comparator.", inputSchema: { type: "object", properties: {} } },
    { name: "rt_toggle_patch", description: "Toggle patch matrix edge (src, dst) with DFS feedback-loop guard.", inputSchema: { type: "object", properties: { src: { type: "number" }, dst: { type: "number" } }, required: ["src", "dst"] } },
    { name: "rt_toggle_guard", description: "Enable or bypass feedback-loop guard.", inputSchema: { type: "object", properties: {} } },
    { name: "step", description: "Advance simulation by dt seconds.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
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

  const MONO = '11px "JetBrains Mono", ui-monospace, monospace';
  const MONO_SM = '10px "JetBrains Mono", ui-monospace, monospace';
  const DISPLAY = '600 13px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif';

  function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 64); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function writeBytes(ptr, str, maxLen) {
    const out = new Uint8Array(memory.buffer, ptr, maxLen);
    const n = Math.min(maxLen, str.length);
    for (let i = 0; i < n; i++) out[i] = str.charCodeAt(i) & 0x7f;
    return n;
  }

  function readAec() {
    const t = tel();
    const h = Array.from(new Float32Array(memory.buffer, wasm.get_aec_h_ptr(), 32), (v) => +v.toFixed(3));
    const w = Array.from(new Float32Array(memory.buffer, wasm.get_aec_w_ptr(), 32), (v) => +v.toFixed(3));
    const eBuf = new Float32Array(memory.buffer, wasm.get_aec_erle_ptr(), 32);
    const rBuf = new Float32Array(memory.buffer, wasm.get_aec_res_ptr(), 32);
    const head = Math.round(t[TEL.AEC_HEAD]) % 32;
    const erleHist = [];
    const resHist = [];
    for (let i = 0; i < 32; i++) {
      erleHist.push(+eBuf[(head + i) % 32].toFixed(2));
      resHist.push(+rBuf[(head + i) % 32].toFixed(3));
    }
    const polar = Array.from(new Float32Array(memory.buffer, wasm.get_bf_polar_ptr(), 36), (v) => +v.toFixed(3));
    return {
      mu: +t[TEL.AEC_MU].toFixed(2),
      dtdThresh: +t[TEL.AEC_DTD_THR].toFixed(1),
      doubleTalk: t[TEL.AEC_DT_ON] > 0.5,
      dtdActive: t[TEL.AEC_DTD_ACT] > 0.5,
      dtdHits: Math.round(t[TEL.AEC_DTD_CNT]),
      erleDb: +t[TEL.AEC_ERLE].toFixed(2),
      misalignDb: +t[TEL.AEC_MISALIGN].toFixed(2),
      doaDeg: +t[TEL.BF_DOA].toFixed(1),
      freqHz: +t[TEL.BF_FREQ].toFixed(0),
      mics: Math.round(t[TEL.BF_MICS]),
      peakDeg: +t[TEL.BF_PEAK_DEG].toFixed(1),
      nullDb: +t[TEL.BF_NULL_DB].toFixed(1),
      h, w, erleHist, resHist, polar,
    };
  }

  function readMel() {
    const t = tel();
    const head = Math.round(t[TEL.MEL_HEAD]) % 32;
    const mat = new Float32Array(memory.buffer, wasm.get_mel_mat_ptr(), 32 * 16);
    const f0Buf = new Float32Array(memory.buffer, wasm.get_trk_f0_ptr(), 32);
    const f1Buf = new Float32Array(memory.buffer, wasm.get_trk_f1_ptr(), 32);
    const f2Buf = new Float32Array(memory.buffer, wasm.get_trk_f2_ptr(), 32);
    const f3Buf = new Float32Array(memory.buffer, wasm.get_trk_f3_ptr(), 32);
    const cols = [];
    const f0 = [], f1 = [], f2 = [], f3 = [];
    for (let i = 0; i < 32; i++) {
      const idx = (head + i) % 32;
      const col = [];
      for (let b = 0; b < 16; b++) col.push(+mat[idx * 16 + b].toFixed(3));
      cols.push(col);
      f0.push(+f0Buf[idx].toFixed(1));
      f1.push(+f1Buf[idx].toFixed(0));
      f2.push(+f2Buf[idx].toFixed(0));
      f3.push(+f3Buf[idx].toFixed(0));
    }
    const vowel = Math.round(t[TEL.MEL_VOWEL]);
    return {
      vowel,
      vowelName: VOWELS[vowel] || "/a/",
      f0Base: +t[TEL.MEL_F0_BASE].toFixed(0),
      jitterAmt: +t[TEL.MEL_JIT_AMT].toFixed(1),
      noise: +t[TEL.MEL_NOISE].toFixed(2),
      f0Cur: +t[TEL.MEL_F0_CUR].toFixed(1),
      f1Cur: +t[TEL.MEL_F1_CUR].toFixed(0),
      f2Cur: +t[TEL.MEL_F2_CUR].toFixed(0),
      f3Cur: +t[TEL.MEL_F3_CUR].toFixed(0),
      hnrDb: +t[TEL.MEL_HNR].toFixed(2),
      jitterPct: +t[TEL.MEL_JIT_PCT].toFixed(2),
      cols, f0, f1, f2, f3,
    };
  }

  function readAb() {
    const t = tel();
    return {
      noise: +t[TEL.AB_NOISE].toFixed(2),
      lagIn: Math.round(t[TEL.AB_LAG_IN]),
      clip: +t[TEL.AB_CLIP].toFixed(2),
      drop: +t[TEL.AB_DROP].toFixed(2),
      snrDb: +t[TEL.AB_SNR].toFixed(2),
      sisdrDb: +t[TEL.AB_SISDR].toFixed(2),
      lsdDb: +t[TEL.AB_LSD].toFixed(2),
      mcdDb: +t[TEL.AB_MCD].toFixed(2),
      estLag: Math.round(t[TEL.AB_EST_LAG]),
      defects: Math.round(t[TEL.AB_DEFECTS]),
      view: Math.round(t[TEL.AB_VIEW]),
      viewName: AB_VIEWS[Math.round(t[TEL.AB_VIEW])] || "SPLIT",
      ref: Array.from(new Float32Array(memory.buffer, wasm.get_ab_ref_ptr(), 64), (v) => +v.toFixed(3)),
      deg: Array.from(new Float32Array(memory.buffer, wasm.get_ab_deg_ptr(), 64), (v) => +v.toFixed(3)),
      rspec: Array.from(new Float32Array(memory.buffer, wasm.get_ab_rspec_ptr(), 16), (v) => +v.toFixed(3)),
      dspec: Array.from(new Float32Array(memory.buffer, wasm.get_ab_dspec_ptr(), 16), (v) => +v.toFixed(3)),
    };
  }

  function readRouting() {
    const t = tel();
    const rows = Array.from(new Uint32Array(memory.buffer, wasm.get_rt_rows_ptr(), 6));
    const stageMs = Array.from(new Float32Array(memory.buffer, wasm.get_rt_stage_ptr(), 6), (v) => +v.toFixed(1));
    const budgetMs = Array.from(new Float32Array(memory.buffer, wasm.get_rt_budget_ptr(), 6), (v) => +v.toFixed(1));
    const matrix = rows.map((r) => [0, 1, 2, 3, 4, 5].map((c) => ((r >> c) & 1) === 1));
    const totalMs = +t[TEL.RT_TOT_MS].toFixed(1);
    const totalBudgetMs = +t[TEL.RT_BUD_MS].toFixed(1);
    return {
      guard: t[TEL.RT_GUARD] > 0.5,
      loopDetected: t[TEL.RT_LOOP] > 0.5,
      loopMask: Math.round(t[TEL.RT_LOOP_MASK]),
      blockedCount: Math.round(t[TEL.RT_BLOCKED]),
      edgeCount: Math.round(t[TEL.RT_EDGES]),
      totalMs,
      totalBudgetMs,
      marginMs: +(totalBudgetMs - totalMs).toFixed(1),
      overBudget: t[TEL.RT_OVER] > 0.5,
      preset: Math.round(t[TEL.RT_PRESET]),
      matrix,
      stages: RT_STAGES.map((name, i) => ({ name, ms: stageMs[i], budgetMs: budgetMs[i] })),
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "aec",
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
      aec: readAec(),
      mel: readMel(),
      ab: readAb(),
      routing: readRouting(),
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
    else if (action === "reset") wasm.init_studio(4301);
    else if (action === "aec_dt") wasm.aec_toggle_dt();
    else if (action === "aec_reset") wasm.aec_reset_filter();
    else if (action === "mel_vowel") wasm.mel_set_vowel(Number(payload) || 0);
    else if (action === "ab_view") wasm.set_param(13, Number(payload) || 0);
    else if (action === "ab_defect") wasm.ab_inject_defect();
    else if (action === "rt_guard") wasm.rt_toggle_guard();
    else if (action === "rt_preset") wasm.rt_load_preset(Number(payload) || 0);
    else if (action === "rt_toggle") {
      const s = Array.isArray(payload) ? Number(payload[0]) : 5;
      const d = Array.isArray(payload) ? Number(payload[1]) : 0;
      wasm.rt_toggle_patch(s, d);
    }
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "voice_vqe_lab", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "aec_toggle_dt") {
        wasm.aec_toggle_dt();
        result = { content: [{ type: "text", text: JSON.stringify(readAec()) }] };
      } else if (name === "mel_set_vowel") {
        wasm.mel_set_vowel(Number(a.vowel ?? 0));
        result = { content: [{ type: "text", text: JSON.stringify(readMel()) }] };
      } else if (name === "ab_inject_defect") {
        wasm.ab_inject_defect();
        result = { content: [{ type: "text", text: JSON.stringify(readAb()) }] };
      } else if (name === "rt_toggle_patch") {
        const allowed = wasm.rt_toggle_patch(Number(a.src ?? 5), Number(a.dst ?? 0)) === 1;
        result = { content: [{ type: "text", text: JSON.stringify({ allowed, routing: readRouting() }) }] };
      } else if (name === "rt_toggle_guard") {
        wasm.rt_toggle_guard();
        result = { content: [{ type: "text", text: JSON.stringify(readRouting()) }] };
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

    setText("k0-v", `${t[TEL.AEC_ERLE].toFixed(1)} dB / ${Math.round(t[TEL.AEC_DTD_CNT])} dtd`);
    setText("k1-v", `${t[TEL.MEL_F0_CUR].toFixed(0)}Hz / ${t[TEL.MEL_HNR].toFixed(1)}dB / ${t[TEL.MEL_JIT_PCT].toFixed(1)}%`);
    setText("k2-v", `${t[TEL.AB_SISDR].toFixed(1)} dB / ${Math.round(t[TEL.AB_DEFECTS])} def`);
    setText("k3-v", `${t[TEL.RT_TOT_MS].toFixed(0)}ms / ${t[TEL.RT_LOOP] > 0.5 ? "LOOP" : "SAFE"}`);

    const dtOn = t[TEL.AEC_DT_ON] > 0.5;
    setText("btn-aec-dt", `Double-Talk: ${dtOn ? "ON" : "OFF"}`);
    toggleClass("btn-aec-dt", "fault", dtOn);
    setText("v-aec-mu", t[TEL.AEC_MU].toFixed(2)); setVal("ctl-aec-mu", t[TEL.AEC_MU]);
    setText("v-aec-dtd", t[TEL.AEC_DTD_THR].toFixed(1)); setVal("ctl-aec-dtd", t[TEL.AEC_DTD_THR]);
    setText("v-bf-doa", String(Math.round(t[TEL.BF_DOA]))); setVal("ctl-bf-doa", t[TEL.BF_DOA]);
    setText("v-bf-freq", String(Math.round(t[TEL.BF_FREQ]))); setVal("ctl-bf-freq", t[TEL.BF_FREQ]);
    setText("v-bf-mics", String(Math.round(t[TEL.BF_MICS]))); setVal("ctl-bf-mics", t[TEL.BF_MICS]);

    const vw = Math.round(t[TEL.MEL_VOWEL]);
    for (let i = 0; i < 4; i++) toggleClass(`btn-mel-v${i}`, "active", i === vw);
    setText("v-mel-f0", String(Math.round(t[TEL.MEL_F0_BASE]))); setVal("ctl-mel-f0", t[TEL.MEL_F0_BASE]);
    setText("v-mel-jit", t[TEL.MEL_JIT_AMT].toFixed(1)); setVal("ctl-mel-jit", t[TEL.MEL_JIT_AMT]);
    setText("v-mel-nz", t[TEL.MEL_NOISE].toFixed(2)); setVal("ctl-mel-nz", t[TEL.MEL_NOISE]);

    const av = Math.round(t[TEL.AB_VIEW]);
    for (let i = 0; i < 3; i++) toggleClass(`btn-ab-v${i}`, "active", i === av);
    setText("v-ab-nz", t[TEL.AB_NOISE].toFixed(2)); setVal("ctl-ab-nz", t[TEL.AB_NOISE]);
    setText("v-ab-lag", String(Math.round(t[TEL.AB_LAG_IN]))); setVal("ctl-ab-lag", t[TEL.AB_LAG_IN]);
    setText("v-ab-clip", t[TEL.AB_CLIP].toFixed(2)); setVal("ctl-ab-clip", t[TEL.AB_CLIP]);
    setText("v-ab-drop", t[TEL.AB_DROP].toFixed(2)); setVal("ctl-ab-drop", t[TEL.AB_DROP]);

    const gOn = t[TEL.RT_GUARD] > 0.5;
    setText("btn-rt-guard", `Loop Guard: ${gOn ? "ON" : "OFF"}`);
    toggleClass("btn-rt-guard", "ok", gOn);
    toggleClass("btn-rt-guard", "fault", !gOn);
    const pr = Math.round(t[TEL.RT_PRESET]);
    for (let i = 0; i < 3; i++) toggleClass(`btn-rt-p${i}`, "active", i === pr);
    const st = new Float32Array(memory.buffer, wasm.get_rt_stage_ptr(), 6);
    for (const i of [0, 2, 3, 4, 5]) {
      setText(`v-rt-s${i}`, String(Math.round(st[i])));
      setVal(`ctl-rt-s${i}`, st[i]);
    }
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
    wasm.init_studio(4301);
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

  function polarCenter() {
    const lx = 16, lw = Math.floor((W - 44) * 0.55);
    const rx = lx + lw + 12, rw = W - rx - 16, ry = 58, rh = H - ry - 32;
    return { rx, ry, rw, rh, cx: rx + rw * 0.5, cy: ry + rh * 0.54, rad: Math.min(rw, rh) * 0.36 };
  }

  function drawAec() {
    const a = readAec();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`NLMS AEC & BEAMFORM  ·  ERLE ${a.erleDb.toFixed(1)} dB  ·  DOA ${a.doaDeg.toFixed(0)} DEG  ·  ${a.mics}-MIC ULA`, 16, 26);
    ctx.fillStyle = a.dtdActive ? C.fault : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`dtd=${a.dtdActive ? "FREEZE" : "ADAPT"}   dtd_hits=${a.dtdHits}   misalign=${a.misalignDb.toFixed(1)} dB   null=${a.nullDb.toFixed(1)} dB   peak=${a.peakDeg.toFixed(0)} deg`, 16, 44);

    const lx = 16, ly = 58, lw = Math.floor((W - 44) * 0.55), lh = H - ly - 32;
    const hTop = Math.floor(lh * 0.52);

    // NLMS filter taps panel
    ctx.fillStyle = C.face; ctx.fillRect(lx, ly, lw, hTop);
    ctx.strokeStyle = C.rule; ctx.strokeRect(lx + 0.5, ly + 0.5, lw - 1, hTop - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("ROOM IR h[k] (TEAL) vs ADAPTIVE w[k] (SIGNAL) — 32 TAPS", lx + 12, ly + 18);
    const gx = lx + 12, gy = ly + 30, gw = lw - 24, gh = hTop - 42;
    const midY = gy + gh * 0.5;
    ctx.strokeStyle = C.rule;
    ctx.beginPath(); ctx.moveTo(gx, midY); ctx.lineTo(gx + gw, midY); ctx.stroke();
    const bw = gw / 32;
    for (let k = 0; k < 32; k++) {
      const px = gx + k * bw;
      const hh = (a.h[k] / 0.85) * (gh * 0.46);
      const wh = (a.w[k] / 0.85) * (gh * 0.46);
      ctx.fillStyle = C.info;
      ctx.fillRect(px + 1, hh >= 0 ? midY - hh : midY, Math.max(2, bw * 0.42), Math.abs(hh));
      ctx.fillStyle = a.dtdActive ? C.warn : C.signal;
      ctx.fillRect(px + bw * 0.46, wh >= 0 ? midY - wh : midY, Math.max(2, bw * 0.42), Math.abs(wh));
    }

    // ERLE + residual history
    const ey = ly + hTop + 10, eh = lh - hTop - 10;
    ctx.fillStyle = C.face; ctx.fillRect(lx, ey, lw, eh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(lx + 0.5, ey + 0.5, lw - 1, eh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`ERLE TRACK (0..40 dB)  ·  RESIDUAL RMS (AMBER)`, lx + 12, ey + 18);
    const ex = lx + 12, epy = ey + 28, ew = lw - 24, eph = eh - 42;
    ctx.fillStyle = C.bed; ctx.fillRect(ex, epy, ew, eph);
    ctx.strokeStyle = C.ok; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 32; i++) {
      const px = ex + (i / 31) * ew;
      const py = epy + eph - Math.min(1, a.erleHist[i] / 40) * eph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.strokeStyle = C.warn; ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < 32; i++) {
      const px = ex + (i / 31) * ew;
      const py = epy + eph - Math.min(1, a.resHist[i] / 1.0) * eph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.lineWidth = 1;

    // Polar beam pattern
    const p = polarCenter();
    ctx.fillStyle = C.face; ctx.fillRect(p.rx, p.ry, p.rw, p.rh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(p.rx + 0.5, p.ry + 0.5, p.rw - 1, p.rh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`POLAR BEAM (${a.freqHz} Hz · CLICK TO STEER)`, p.rx + 12, p.ry + 18);

    for (const ring of [0.25, 0.5, 0.75, 1.0]) {
      ctx.strokeStyle = "#222629";
      ctx.beginPath(); ctx.arc(p.cx, p.cy, p.rad * ring, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = "#2a2f33";
    ctx.beginPath();
    ctx.moveTo(p.cx - p.rad, p.cy); ctx.lineTo(p.cx + p.rad, p.cy);
    ctx.moveTo(p.cx, p.cy - p.rad); ctx.lineTo(p.cx, p.cy + p.rad);
    ctx.stroke();

    // Lobe polygon
    ctx.fillStyle = "rgba(255,113,61,0.18)";
    ctx.strokeStyle = C.signal;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= 36; i++) {
      const deg = (i % 36) * 10;
      const rad = (deg - 90) * Math.PI / 180;
      const mag = a.polar[i % 36];
      const px = p.cx + Math.cos(rad) * p.rad * mag;
      const py = p.cy + Math.sin(rad) * p.rad * mag;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.fill();
    ctx.stroke();

    // Steered DOA vector
    const sRad = (a.doaDeg - 90) * Math.PI / 180;
    ctx.strokeStyle = C.ok; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.cx, p.cy);
    ctx.lineTo(p.cx + Math.cos(sRad) * p.rad * 1.08, p.cy + Math.sin(sRad) * p.rad * 1.08);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = C.ink; ctx.font = MONO_SM;
    ctx.fillText(`0°`, p.cx - 5, p.cy - p.rad - 6);
    ctx.fillText(`-90°`, p.cx - p.rad - 26, p.cy + 4);
    ctx.fillText(`+90°`, p.cx + p.rad + 5, p.cy + 4);
    ctx.fillStyle = C.ok;
    ctx.fillText(`DOA ${a.doaDeg.toFixed(0)}°  NULL -${a.nullDb.toFixed(1)} dB`, p.rx + 12, p.ry + p.rh - 12);
  }

  function melColor(v) {
    const t = Math.max(0, Math.min(1, v));
    if (t < 0.35) {
      const k = t / 0.35;
      return `rgb(${Math.round(5 + k * 43)},${Math.round(6 + k * 47)},${Math.round(7 + k * 50)})`;
    } else if (t < 0.72) {
      const k = (t - 0.35) / 0.37;
      return `rgb(${Math.round(48 + k * 207)},${Math.round(53 + k * 60)},${Math.round(57 + k * 4)})`;
    }
    const k = (t - 0.72) / 0.28;
    return `rgb(${Math.round(255 - k * 12)},${Math.round(113 + k * 129)},${Math.round(61 + k * 174)})`;
  }

  function drawMel() {
    const m = readMel();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`MEL SPECTROGRAM & FORMANTS  ·  ${m.vowelName}  ·  F0 ${m.f0Cur.toFixed(0)} Hz  ·  HNR ${m.hnrDb.toFixed(1)} dB`, 16, 26);
    ctx.fillStyle = C.info; ctx.font = MONO_SM;
    ctx.fillText(`F1=${m.f1Cur}Hz   F2=${m.f2Cur}Hz   F3=${m.f3Cur}Hz   jitter=${m.jitterPct.toFixed(2)}%   noise=${m.noise.toFixed(2)}`, 16, 44);

    const x = 16, y = 58, w = W - 32, hSpec = Math.floor((H - 98) * 0.56);
    ctx.fillStyle = C.face; ctx.fillRect(x, y, w, hSpec);
    ctx.strokeStyle = C.rule; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, hSpec - 1);
    const sx = x + 46, sy = y + 22, sw = w - 58, sh = hSpec - 32;
    const cw = sw / 32, ch = sh / 16;
    for (let c = 0; c < 32; c++) {
      for (let b = 0; b < 16; b++) {
        ctx.fillStyle = melColor(m.cols[c][b]);
        ctx.fillRect(sx + c * cw, sy + (15 - b) * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("16-BAND MEL SPECTROGRAM (100..3800 Hz)", x + 12, y + 15);
    ctx.fillText("3.8k", x + 10, sy + 10);
    ctx.fillText("1.0k", x + 10, sy + sh * 0.52);
    ctx.fillText("100", x + 14, sy + sh - 2);

    // Formant & F0 tracks
    const ty = y + hSpec + 10, th = H - ty - 32;
    ctx.fillStyle = C.face; ctx.fillRect(x, ty, w, th);
    ctx.strokeStyle = C.rule; ctx.strokeRect(x + 0.5, ty + 0.5, w - 1, th - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("TRACKS:  F0 (OK)  ·  F1 (SIGNAL)  ·  F2 (WARN)  ·  F3 (INFO)", x + 12, ty + 16);
    const gx = x + 46, gy = ty + 24, gw = w - 58, gh = th - 36;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    const plotTrack = (arr, color, maxHz) => {
      ctx.strokeStyle = color; ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 32; i++) {
        const px = gx + (i / 31) * gw;
        const py = gy + gh - Math.min(1, arr[i] / maxHz) * gh;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    plotTrack(m.f3, C.info, 3600);
    plotTrack(m.f2, C.warn, 3600);
    plotTrack(m.f1, C.signal, 3600);
    plotTrack(m.f0, C.ok, 600);
    ctx.lineWidth = 1;
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("3.6k", x + 10, gy + 10);
    ctx.fillText("1.8k", x + 10, gy + gh * 0.52);
    ctx.fillText("0 Hz", x + 10, gy + gh - 2);
  }

  function drawAb() {
    const ab = readAb();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`A/B QUALITY COMPARATOR  ·  VIEW ${ab.viewName}  ·  SNR ${ab.snrDb.toFixed(1)} dB  ·  SI-SDR ${ab.sisdrDb.toFixed(1)} dB`, 16, 26);
    ctx.fillStyle = ab.defects > 20 ? C.fault : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`lsd=${ab.lsdDb.toFixed(2)} dB   mcd=${ab.mcdDb.toFixed(2)} dB   est_lag=${ab.estLag} smp (in=${ab.lagIn})   defects=${ab.defects}`, 16, 44);

    // Waveforms
    const x = 16, y = 58, w = W - 32, hw = Math.floor((H - 98) * 0.5);
    ctx.fillStyle = C.face; ctx.fillRect(x, y, w, hw);
    ctx.strokeStyle = C.rule; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, hw - 1);
    const gx = x + 14, gy = y + 26, gw = w - 28, gh = hw - 38;
    const mid = gy + gh * 0.5;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "#262a2e";
    ctx.beginPath(); ctx.moveTo(gx, mid); ctx.lineTo(gx + gw, mid); ctx.stroke();

    const drawWave = (arr, col, startI, endI) => {
      ctx.strokeStyle = col; ctx.lineWidth = 1.7;
      ctx.beginPath();
      for (let i = startI; i < endI; i++) {
        const px = gx + (i / 63) * gw;
        const py = mid - arr[i] * (gh * 0.44);
        if (i === startI) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    if (ab.view === 0) drawWave(ab.ref, C.ok, 0, 64);
    else if (ab.view === 1) drawWave(ab.deg, C.signal, 0, 64);
    else {
      drawWave(ab.ref, C.ok, 0, 64);
      drawWave(ab.deg, C.signal, 0, 64);
    }
    ctx.lineWidth = 1;
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("WAVEFORM  ·  A/REF (OK) vs B/DEG (SIGNAL)", x + 12, y + 17);

    // Bottom split: Spectrum vs Metric cards
    const by = y + hw + 10, bh = H - by - 32;
    const sw = Math.floor((w - 12) * 0.58);
    ctx.fillStyle = C.face; ctx.fillRect(x, by, sw, bh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(x + 0.5, by + 0.5, sw - 1, bh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("LOG-SPECTRAL BINS (16 BANDS · REF vs DEG)", x + 12, by + 17);
    const bx = x + 12, bgy = by + 28, bgw = sw - 24, bgh = bh - 42;
    const bw = bgw / 16;
    for (let i = 0; i < 16; i++) {
      const rh = Math.min(1, ab.rspec[i] * 2.2) * bgh;
      const dh = Math.min(1, ab.dspec[i] * 2.2) * bgh;
      ctx.fillStyle = C.ok; ctx.fillRect(bx + i * bw + 1, bgy + bgh - rh, Math.max(2, bw * 0.4), rh);
      ctx.fillStyle = C.signal; ctx.fillRect(bx + i * bw + bw * 0.44, bgy + bgh - dh, Math.max(2, bw * 0.4), dh);
    }

    const mx = x + sw + 12, mw = w - sw - 12;
    const cards = [
      ["SNR (dB)", ab.snrDb.toFixed(2), ab.snrDb >= 15 ? C.ok : C.warn],
      ["SI-SDR (dB)", ab.sisdrDb.toFixed(2), ab.sisdrDb >= 12 ? C.ok : C.fault],
      ["LSD (dB)", ab.lsdDb.toFixed(2), ab.lsdDb <= 6 ? C.info : C.warn],
      ["MCD (dB)", ab.mcdDb.toFixed(2), ab.mcdDb <= 5 ? C.info : C.warn],
      ["EST LAG", `${ab.estLag} smp`, ab.estLag === ab.lagIn ? C.ok : C.warn],
      ["DEFECTS", String(ab.defects), ab.defects > 40 ? C.fault : C.ink],
    ];
    const cw = (mw - 8) / 2, ch = (bh - 16) / 3;
    for (let i = 0; i < 6; i++) {
      const r = Math.floor(i / 2), c = i % 2;
      const cx = mx + c * (cw + 8), cy = by + r * (ch + 8);
      ctx.fillStyle = C.face; ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = C.rule; ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
      ctx.fillStyle = C.muted; ctx.font = MONO_SM;
      ctx.fillText(cards[i][0], cx + 10, cy + 18);
      ctx.fillStyle = cards[i][2]; ctx.font = '600 18px "JetBrains Mono", monospace';
      ctx.fillText(cards[i][1], cx + 10, cy + ch - 14);
    }
  }

  function rtGridArea() {
    const lx = 16, ly = 58, lw = Math.floor((W - 44) * 0.48), lh = H - ly - 32;
    const gx = lx + 48, gy = ly + 46;
    const size = Math.min(lw - 64, lh - 76);
    const cell = Math.floor(size / 6);
    return { lx, ly, lw, lh, gx, gy, cell, size: cell * 6 };
  }

  function drawRouting() {
    const rt = readRouting();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`CAPTURE & ROUTING  ·  ${rt.edgeCount} EDGES  ·  TURN ${rt.totalMs.toFixed(0)}/${rt.totalBudgetMs.toFixed(0)} ms`, 16, 26);
    ctx.fillStyle = rt.loopDetected ? C.fault : (rt.overBudget ? C.warn : C.ok); ctx.font = MONO_SM;
    ctx.fillText(`guard=${rt.guard ? "ON" : "OFF"}   loop=${rt.loopDetected ? "DETECTED" : "NONE"}   blocked=${rt.blockedCount}   margin=${rt.marginMs.toFixed(0)} ms`, 16, 44);

    // 6x6 Patch Matrix
    const g = rtGridArea();
    ctx.fillStyle = C.face; ctx.fillRect(g.lx, g.ly, g.lw, g.lh);
    ctx.strokeStyle = rt.loopDetected ? C.fault : C.rule;
    ctx.strokeRect(g.lx + 0.5, g.ly + 0.5, g.lw - 1, g.lh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("6x6 PATCH MATRIX (ROW=SRC -> COL=DST)", g.lx + 12, g.ly + 18);

    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = ((rt.loopMask >> i) & 1) ? C.fault : C.ink;
      ctx.font = MONO_SM;
      ctx.fillText(RT_NODES[i], g.gx + i * g.cell + 6, g.gy - 8);
      ctx.fillText(RT_NODES[i], g.lx + 12, g.gy + i * g.cell + g.cell * 0.58);
    }
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        const cx = g.gx + c * g.cell, cy = g.gy + r * g.cell;
        const on = rt.matrix[r][c];
        const inLoop = on && ((rt.loopMask >> r) & 1) && ((rt.loopMask >> c) & 1);
        ctx.fillStyle = inLoop ? C.fault : (on ? C.signal : (r === c ? "#15181b" : C.bed));
        ctx.fillRect(cx + 2, cy + 2, g.cell - 4, g.cell - 4);
        ctx.strokeStyle = on ? C.ink : C.rule;
        ctx.strokeRect(cx + 2.5, cy + 2.5, g.cell - 5, g.cell - 5);
        if (on) {
          ctx.fillStyle = C.bed; ctx.font = MONO_SM;
          ctx.fillText("ON", cx + Math.max(4, g.cell * 0.25), cy + g.cell * 0.58);
        }
      }
    }
    ctx.fillStyle = rt.loopDetected ? C.fault : C.muted; ctx.font = MONO_SM;
    ctx.fillText(rt.loopDetected ? "FEEDBACK CYCLE ACTIVE (SPK->MIC)" : "CLICK CELL TO TOGGLE · TRY SPK->MIC", g.lx + 12, g.ly + g.lh - 12);

    // Latency Waterfall
    const rx = g.lx + g.lw + 12, rw = W - rx - 16, ry = g.ly, rh = g.lh;
    ctx.fillStyle = C.face; ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = rt.overBudget ? C.fault : C.rule;
    ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("VOICE-TURN LATENCY WATERFALL (ms)", rx + 12, ry + 18);

    const maxScale = Math.max(rt.totalBudgetMs * 1.15, rt.totalMs * 1.08, 460);
    const wx = rx + 52, ww = rw - 110, rowH = Math.floor((rh - 84) / 6);
    let acc = 0;
    for (let i = 0; i < 6; i++) {
      const s = rt.stages[i];
      const sy = ry + 34 + i * rowH;
      const sx = wx + (acc / maxScale) * ww;
      const sw = Math.max(4, (s.ms / maxScale) * ww);
      const over = s.ms > s.budgetMs;
      ctx.fillStyle = C.ink; ctx.font = MONO_SM;
      ctx.fillText(s.name, rx + 12, sy + 18);
      ctx.fillStyle = C.bed; ctx.fillRect(wx, sy + 4, ww, 20);
      ctx.fillStyle = over ? C.fault : (i >= 3 ? C.signal : C.info);
      ctx.fillRect(sx, sy + 4, sw, 20);
      ctx.strokeStyle = C.rule; ctx.strokeRect(wx + 0.5, sy + 4.5, ww - 1, 19);
      ctx.fillStyle = over ? C.fault : C.ink;
      ctx.fillText(`${s.ms.toFixed(0)}ms`, wx + ww + 8, sy + 18);
      acc += s.ms;
    }
    // Budget line
    const budX = wx + (rt.totalBudgetMs / maxScale) * ww;
    ctx.strokeStyle = C.warn; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(budX, ry + 30); ctx.lineTo(budX, ry + rh - 44); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = rt.overBudget ? C.fault : C.ok; ctx.font = MONO;
    ctx.fillText(`TOTAL ${rt.totalMs.toFixed(0)} ms  /  BUDGET ${rt.totalBudgetMs.toFixed(0)} ms  (${rt.marginMs >= 0 ? "+" : ""}${rt.marginMs.toFixed(0)} ms)`, rx + 12, ry + rh - 16);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawAec();
    else if (mode === 1) drawMel();
    else if (mode === 2) drawAb();
    else drawRouting();
    ctx.font = MONO_SM;
    ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   hash=${hex32(wasm.get_hash())}   imports=${importCount}`, 16, H - 10);
  }

  function handleCanvasClick(e) {
    if (!wasm || !stage) return;
    const rect = stage.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const m = wasm.get_mode();
    if (m === 0) {
      const p = polarCenter();
      if (x >= p.rx && x <= p.rx + p.rw && y >= p.ry && y <= p.ry + p.rh) {
        const ang = Math.atan2(y - p.cy, x - p.cx) * 180 / Math.PI + 90;
        const doa = Math.max(-90, Math.min(90, Math.round(ang > 180 ? ang - 360 : ang)));
        setParam("bf_doa", doa);
      }
    } else if (m === 3) {
      const g = rtGridArea();
      const c = Math.floor((x - g.gx) / g.cell);
      const r = Math.floor((y - g.gy) / g.cell);
      if (r >= 0 && r < 6 && c >= 0 && c < 6) dispatch("rt_toggle", [r, c]);
    }
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    window.addEventListener("resize", resize);
    for (let i = 0; i < 4; i++) $(`mode-${i}`).addEventListener("click", () => dispatch("mode", i));
    $("btn-run").addEventListener("click", () => dispatch("toggle_run"));
    $("btn-step").addEventListener("click", () => dispatch("step", 0.04));
    $("btn-reset").addEventListener("click", () => dispatch("reset"));

    const bind = (id, key) => $(id).addEventListener("input", (e) => setParam(key, Number(e.target.value)));
    $("btn-aec-dt").addEventListener("click", () => dispatch("aec_dt"));
    $("btn-aec-rst").addEventListener("click", () => dispatch("aec_reset"));
    bind("ctl-aec-mu", "aec_mu"); bind("ctl-aec-dtd", "aec_dtd_thr");
    bind("ctl-bf-doa", "bf_doa"); bind("ctl-bf-freq", "bf_freq"); bind("ctl-bf-mics", "bf_mics");

    for (let i = 0; i < 4; i++) $(`btn-mel-v${i}`).addEventListener("click", () => dispatch("mel_vowel", i));
    bind("ctl-mel-f0", "mel_f0"); bind("ctl-mel-jit", "mel_jit"); bind("ctl-mel-nz", "mel_noise");

    for (let i = 0; i < 3; i++) $(`btn-ab-v${i}`).addEventListener("click", () => dispatch("ab_view", i));
    $("btn-ab-def").addEventListener("click", () => dispatch("ab_defect"));
    bind("ctl-ab-nz", "ab_noise"); bind("ctl-ab-lag", "ab_lag");
    bind("ctl-ab-clip", "ab_clip"); bind("ctl-ab-drop", "ab_drop");

    $("btn-rt-guard").addEventListener("click", () => dispatch("rt_guard"));
    for (let i = 0; i < 3; i++) $(`btn-rt-p${i}`).addEventListener("click", () => dispatch("rt_preset", i));
    for (const i of [0, 2, 3, 4, 5]) bind(`ctl-rt-s${i}`, `rt_s${i}`);

    stage.addEventListener("pointerdown", handleCanvasClick);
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
      const resp = await fetch("voice_vqe_lab.wasm");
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
