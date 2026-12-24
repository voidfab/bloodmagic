(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["fluid", "texture", "sheet", "regex"];
  const MODE_TITLES = [
    "Fluid 3D Controls",
    "Proc Tex Controls",
    "Sheet DAG Controls",
    "Regex NFA Controls",
  ];
  const TX_PATS = ["Worley", "Hex", "Warp", "Carbon"];
  const TX_VIEWS = ["Height", "Sobel Nrm", "Split View"];
  const SH_PRESETS = ["Budget", "Kinematics", "Cycle Guard"];
  const SH_OPS = ["CONST", "ADD", "SUB", "MUL", "DIV", "SUM", "AVG", "MAX", "REF"];
  const SH_ERRS = ["OK", "#CYCLE!", "#DIV/0!", "#REF!"];
  const RX_PRESETS = [
    { pat: "(foo|bar)+", txt: "zzfoobarbaz" },
    { pat: "bm_..+", txt: "ok bm_fluid" },
    { pat: "(a|b)*abb", txt: "xabababbz" },
    { pat: "(a+)+b", txt: "aaaaaaaaaaaaaaaa" },
  ];
  const RX_OPS = ["MATCH", "LIT", "ANY", "SPLIT"];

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
    fl_buoy: 0, buoyancy: 0,
    fl_vort: 1, vorticity: 1,
    fl_diss: 2, dissipation: 2,
    fl_wind: 3, wind: 3,
    fl_ex: 4,
    fl_ey: 5,
    tx_pat: 6, pattern: 6,
    tx_scale: 7, scale: 7,
    tx_norm: 8, strength: 8,
    tx_seed: 9, seed: 9,
    tx_view: 10, view: 10,
    sh_preset: 11,
    sh_cycle: 12, cycle: 12,
    sh_sel: 13,
    sh_val: 14,
    rx_preset: 15,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    FL_BUOY: 4, FL_VORT: 5, FL_DISS: 6, FL_WIND: 7, FL_EX: 8, FL_EY: 9,
    FL_TOTAL_D: 10, FL_MAX_V: 11, FL_MAX_W: 12, FL_DIV_RMS: 13,
    TX_PAT: 16, TX_SCALE: 17, TX_NORM: 18, TX_SEED: 19, TX_VIEW: 20,
    TX_PX: 21, TX_PY: 22, TX_MIN_H: 23, TX_MAX_H: 24, TX_AVG_H: 25,
    TX_SEAM: 26, TX_SH: 27, TX_SNX: 28, TX_SNY: 29, TX_SNZ: 30,
    SH_PRESET: 32, SH_CYCLE: 33, SH_SEL: 34, SH_ECNT: 35, SH_HAS_CYC: 36,
    SH_OK_CNT: 37, SH_ERR_CNT: 38, SH_MAX_DEP: 39, SH_STEPS: 40,
    RX_PRESET: 44, RX_PAT_LEN: 45, RX_TXT_LEN: 46, RX_ST_CNT: 47,
    RX_MATCHED: 48, RX_M_START: 49, RX_M_END: 50, RX_OPS: 51,
    RX_PEAK: 52, RX_ERR: 53,
    MCP_CMDS: 56, MCP_CODE: 57, MCP_OP: 58, CLICKS: 59,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across all 4 engines.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (fluid|texture|sheet|regex or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "fl_emit", description: "Move smoke emitter to normalized (nx, ny) and step plume.", inputSchema: { type: "object", properties: { nx: { type: "number" }, ny: { type: "number" } }, required: ["nx", "ny"] } },
    { name: "tx_probe", description: "Probe procedural tile height and Sobel normal at (u, v).", inputSchema: { type: "object", properties: { u: { type: "number" }, v: { type: "number" } }, required: ["u", "v"] } },
    { name: "sh_set_cell", description: "Set spreadsheet cell literal value and recompute DAG.", inputSchema: { type: "object", properties: { id: { type: "number" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "rx_run", description: "Compile regex pattern and match input text with linear-time NFA.", inputSchema: { type: "object", properties: { pattern: { type: "string" }, text: { type: "string" } }, required: ["pattern", "text"] } },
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
  let dragging = false;

  const MONO = '11px "JetBrains Mono", ui-monospace, monospace';
  const MONO_SM = '10px "JetBrains Mono", ui-monospace, monospace';
  const DISPLAY = '600 13px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif';

  function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 64); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }
  function cellName(id) { return String.fromCharCode(65 + (id % 4)) + String(Math.floor(id / 4) + 1); }

  function writeBytes(ptr, str, maxLen) {
    const out = new Uint8Array(memory.buffer, ptr, maxLen);
    const n = Math.min(maxLen, str.length);
    for (let i = 0; i < n; i++) out[i] = str.charCodeAt(i) & 0x7f;
    return n;
  }

  function readAscii(ptr, len) {
    const buf = new Uint8Array(memory.buffer, ptr, len);
    let s = "";
    for (let i = 0; i < len; i++) s += String.fromCharCode(buf[i]);
    return s;
  }

  function readFluid() {
    const t = tel();
    return {
      width: 16,
      height: 16,
      buoyancy: +t[TEL.FL_BUOY].toFixed(2),
      vorticity: +t[TEL.FL_VORT].toFixed(2),
      dissipation: +t[TEL.FL_DISS].toFixed(3),
      wind: +t[TEL.FL_WIND].toFixed(2),
      emitterX: +t[TEL.FL_EX].toFixed(2),
      emitterY: +t[TEL.FL_EY].toFixed(2),
      totalDensity: +t[TEL.FL_TOTAL_D].toFixed(2),
      maxVelocity: +t[TEL.FL_MAX_V].toFixed(2),
      maxVorticity: +t[TEL.FL_MAX_W].toFixed(2),
      divRms: +t[TEL.FL_DIV_RMS].toFixed(3),
    };
  }

  function readTex() {
    const t = tel();
    const pat = Math.round(t[TEL.TX_PAT]);
    const view = Math.round(t[TEL.TX_VIEW]);
    return {
      size: 32,
      pattern: pat,
      patternName: TX_PATS[pat] || "Worley",
      scale: +t[TEL.TX_SCALE].toFixed(1),
      normalStrength: +t[TEL.TX_NORM].toFixed(1),
      seed: Math.round(t[TEL.TX_SEED]),
      view,
      viewName: TX_VIEWS[view] || "Split View",
      probeU: +t[TEL.TX_PX].toFixed(2),
      probeV: +t[TEL.TX_PY].toFixed(2),
      minH: +t[TEL.TX_MIN_H].toFixed(3),
      maxH: +t[TEL.TX_MAX_H].toFixed(3),
      avgH: +t[TEL.TX_AVG_H].toFixed(3),
      seamDelta: +t[TEL.TX_SEAM].toFixed(3),
      sampleHeight: +t[TEL.TX_SH].toFixed(3),
      sampleNormal: [+t[TEL.TX_SNX].toFixed(3), +t[TEL.TX_SNY].toFixed(3), +t[TEL.TX_SNZ].toFixed(3)],
    };
  }

  function formulaText(op, a, b) {
    if (op === 0) return "CONST";
    if (op === 1) return `=${cellName(a)}+${cellName(b)}`;
    if (op === 2) return `=${cellName(a)}-${cellName(b)}`;
    if (op === 3) return `=${cellName(a)}*${cellName(b)}`;
    if (op === 4) return `=${cellName(a)}/${cellName(b)}`;
    if (op === 5) return `=SUM(${cellName(a)}:${cellName(b)})`;
    if (op === 6) return `=AVG(${cellName(a)}:${cellName(b)})`;
    if (op === 7) return `=MAX(${cellName(a)},${cellName(b)})`;
    if (op === 8) return `=${cellName(a)}`;
    return "?";
  }

  function readSheet() {
    const t = tel();
    const opBuf = new Uint32Array(memory.buffer, wasm.get_sh_op_ptr(), 64);
    const valBuf = new Float32Array(memory.buffer, wasm.get_sh_val_ptr(), 16);
    const errBuf = new Uint32Array(memory.buffer, wasm.get_sh_err_ptr(), 16);
    const depBuf = new Uint32Array(memory.buffer, wasm.get_sh_depth_ptr(), 16);
    const ec = Math.round(t[TEL.SH_ECNT]);
    const eBuf = new Uint32Array(memory.buffer, wasm.get_sh_edges_ptr(), ec * 2);
    const cells = [];
    for (let i = 0; i < 16; i++) {
      const op = opBuf[i * 4];
      const a = opBuf[i * 4 + 1];
      const b = opBuf[i * 4 + 2];
      cells.push({
        id: i,
        name: cellName(i),
        op: SH_OPS[op] || "?",
        formula: formulaText(op, a, b),
        value: +valBuf[i].toFixed(2),
        err: errBuf[i],
        errCode: SH_ERRS[errBuf[i]] || "ERR",
        depth: depBuf[i],
      });
    }
    const edges = [];
    for (let e = 0; e < ec; e++) edges.push([eBuf[e * 2], eBuf[e * 2 + 1]]);
    const pr = Math.round(t[TEL.SH_PRESET]);
    return {
      preset: pr,
      presetName: SH_PRESETS[pr] || "Budget",
      injectCycle: t[TEL.SH_CYCLE] > 0.5,
      selected: Math.round(t[TEL.SH_SEL]),
      hasCycle: t[TEL.SH_HAS_CYC] > 0.5,
      okCount: Math.round(t[TEL.SH_OK_CNT]),
      errCount: Math.round(t[TEL.SH_ERR_CNT]),
      maxDepth: Math.round(t[TEL.SH_MAX_DEP]),
      evalSteps: Math.round(t[TEL.SH_STEPS]),
      edgeCount: ec,
      cells,
      edges,
    };
  }

  function readRegex() {
    const t = tel();
    const plen = Math.round(t[TEL.RX_PAT_LEN]);
    const tlen = Math.round(t[TEL.RX_TXT_LEN]);
    const sc = Math.round(t[TEL.RX_ST_CNT]);
    const opBuf = new Uint32Array(memory.buffer, wasm.get_rx_op_ptr(), sc);
    const chBuf = new Uint32Array(memory.buffer, wasm.get_rx_ch_ptr(), sc);
    const o1Buf = new Uint32Array(memory.buffer, wasm.get_rx_out1_ptr(), sc);
    const o2Buf = new Uint32Array(memory.buffer, wasm.get_rx_out2_ptr(), sc);
    const loBuf = new Uint32Array(memory.buffer, wasm.get_rx_tr_lo_ptr(), tlen + 1);
    const hiBuf = new Uint32Array(memory.buffer, wasm.get_rx_tr_hi_ptr(), tlen + 1);
    const states = [];
    for (let i = 0; i < sc; i++) {
      states.push({
        id: i,
        op: RX_OPS[opBuf[i]] || "?",
        ch: opBuf[i] === 1 ? String.fromCharCode(chBuf[i]) : null,
        out1: o1Buf[i] === 65535 ? null : o1Buf[i],
        out2: o2Buf[i] === 65535 ? null : o2Buf[i],
      });
    }
    const trace = [];
    for (let p = 0; p <= tlen; p++) trace.push([loBuf[p] >>> 0, hiBuf[p] >>> 0]);
    const matched = t[TEL.RX_MATCHED] > 0.5;
    const ms = Math.round(t[TEL.RX_M_START]);
    const me = Math.round(t[TEL.RX_M_END]);
    const txt = readAscii(wasm.get_rx_txt_ptr(), tlen);
    return {
      preset: Math.round(t[TEL.RX_PRESET]),
      pattern: readAscii(wasm.get_rx_pat_ptr(), plen),
      text: txt,
      stateCount: sc,
      matched,
      matchStart: ms,
      matchEnd: me,
      matchedText: matched ? txt.slice(ms, me) : "",
      totalOps: Math.round(t[TEL.RX_OPS]),
      peakActive: Math.round(t[TEL.RX_PEAK]),
      error: Math.round(t[TEL.RX_ERR]),
      states,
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
      modeName: MODES[mode] || "fluid",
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
      fluid: readFluid(),
      texture: readTex(),
      sheet: readSheet(),
      regex: readRegex(),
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

  function runCustomRegex(pat, txt) {
    const plen = writeBytes(wasm.get_rx_pat_ptr(), String(pat || ""), 64);
    const tlen = writeBytes(wasm.get_rx_txt_ptr(), String(txt || ""), 64);
    wasm.rx_run(plen, tlen);
  }

  function dispatch(action, payload) {
    if (!wasm) return null;
    const t = tel();
    if (action === "mode") wasm.set_mode(Number(payload) || 0);
    else if (action === "toggle_run") wasm.set_run(t[TEL.RUN] > 0.5 ? 0 : 1);
    else if (action === "run") wasm.set_run(payload ? 1 : 0);
    else if (action === "step") wasm.step_studio(Number(payload) || 0.04);
    else if (action === "reset") wasm.init_studio(1337);
    else if (action === "fl_emit") {
      const p = Array.isArray(payload) ? payload : [0.5, 0.2];
      wasm.fl_emit(Number(p[0]), Number(p[1]));
    } else if (action === "tx_pat") wasm.set_param(6, Number(payload) || 0);
    else if (action === "tx_view") wasm.set_param(10, Number(payload) || 0);
    else if (action === "tx_probe") {
      const p = Array.isArray(payload) ? payload : [0.5, 0.5];
      wasm.tx_probe(Number(p[0]), Number(p[1]));
    } else if (action === "sh_preset") wasm.set_param(11, Number(payload) || 0);
    else if (action === "sh_cycle") wasm.set_param(12, t[TEL.SH_CYCLE] > 0.5 ? 0 : 1);
    else if (action === "sh_sel") wasm.set_param(13, Number(payload) || 0);
    else if (action === "sh_set") {
      const id = Array.isArray(payload) ? Number(payload[0]) : Math.round(t[TEL.SH_SEL]);
      const val = Array.isArray(payload) ? Number(payload[1]) : Number(payload);
      wasm.sh_set_cell(id, val);
    } else if (action === "rx_preset") {
      const p = Number(payload) || 0;
      wasm.rx_preset(p);
      const pr = RX_PRESETS[p % 4];
      setVal("ctl-rx-pat", pr.pat);
      setVal("ctl-rx-txt", pr.txt);
    } else if (action === "rx_run") {
      const p = payload && typeof payload === "object" ? payload : {};
      runCustomRegex(p.pattern, p.text);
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "fluid_sheet_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "fl_emit") {
        wasm.fl_emit(Number(a.nx ?? 0.5), Number(a.ny ?? 0.2));
        result = { content: [{ type: "text", text: JSON.stringify(readFluid()) }] };
      } else if (name === "tx_probe") {
        wasm.tx_probe(Number(a.u ?? 0.5), Number(a.v ?? 0.5));
        result = { content: [{ type: "text", text: JSON.stringify(readTex()) }] };
      } else if (name === "sh_set_cell") {
        wasm.sh_set_cell(Number(a.id ?? 0), Number(a.value ?? 0));
        result = { content: [{ type: "text", text: JSON.stringify(readSheet()) }] };
      } else if (name === "rx_run") {
        runCustomRegex(a.pattern, a.text);
        result = { content: [{ type: "text", text: JSON.stringify(readRegex()) }] };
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

    setText("k0-v", `${t[TEL.FL_TOTAL_D].toFixed(1)} / ${t[TEL.FL_MAX_W].toFixed(1)}`);
    setText("k1-v", `${t[TEL.TX_SEAM].toFixed(2)} / ${t[TEL.TX_SNZ].toFixed(2)}`);
    setText("k2-v", `${Math.round(t[TEL.SH_OK_CNT])}/16 ${t[TEL.SH_HAS_CYC] > 0.5 ? "CYC" : "OK"}`);
    setText("k3-v", `${Math.round(t[TEL.RX_ST_CNT])}st / ${Math.round(t[TEL.RX_OPS])}op`);

    setText("v-fl-buoy", t[TEL.FL_BUOY].toFixed(2)); setVal("ctl-fl-buoy", t[TEL.FL_BUOY]);
    setText("v-fl-vort", t[TEL.FL_VORT].toFixed(2)); setVal("ctl-fl-vort", t[TEL.FL_VORT]);
    setText("v-fl-diss", t[TEL.FL_DISS].toFixed(3)); setVal("ctl-fl-diss", t[TEL.FL_DISS]);
    setText("v-fl-wind", t[TEL.FL_WIND].toFixed(2)); setVal("ctl-fl-wind", t[TEL.FL_WIND]);

    const txPat = Math.round(t[TEL.TX_PAT]);
    const txView = Math.round(t[TEL.TX_VIEW]);
    for (let i = 0; i < 4; i++) toggleClass(`btn-tx-p${i}`, "active", i === txPat);
    for (let i = 0; i < 3; i++) toggleClass(`btn-tx-v${i}`, "active", i === txView);
    setText("v-tx-scale", t[TEL.TX_SCALE].toFixed(1)); setVal("ctl-tx-scale", t[TEL.TX_SCALE]);
    setText("v-tx-norm", t[TEL.TX_NORM].toFixed(1)); setVal("ctl-tx-norm", t[TEL.TX_NORM]);
    setText("v-tx-seed", String(Math.round(t[TEL.TX_SEED]))); setVal("ctl-tx-seed", Math.round(t[TEL.TX_SEED]));

    const shPr = Math.round(t[TEL.SH_PRESET]);
    const shSel = Math.round(t[TEL.SH_SEL]);
    for (let i = 0; i < 3; i++) toggleClass(`btn-sh-p${i}`, "active", i === shPr);
    const cycOn = t[TEL.SH_CYCLE] > 0.5;
    setText("btn-sh-cyc", `Inject Cycle: ${cycOn ? "ON" : "OFF"}`);
    toggleClass("btn-sh-cyc", "fault", cycOn);
    setText("v-sh-sel", cellName(shSel));
    for (let i = 0; i < 16; i++) toggleClass(`btn-sh-c${i}`, "active", i === shSel);

    const rxPr = Math.round(t[TEL.RX_PRESET]);
    for (let i = 0; i < 4; i++) toggleClass(`btn-rx-p${i}`, "active", i === rxPr);
    setText("v-rx-plen", `${Math.round(t[TEL.RX_PAT_LEN])}B`);
    setText("v-rx-tlen", `${Math.round(t[TEL.RX_TXT_LEN])}B`);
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
    wasm.init_studio(1337);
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
    const step = 32;
    ctx.beginPath();
    for (let x = 0; x < W; x += step) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (let y = 0; y < H; y += step) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.stroke();
  }

  function fluidBox() {
    const padX = 24, top = 58, bot = 36;
    const side = Math.min(W - padX * 2 - 220, H - top - bot);
    const sz = Math.max(220, side);
    return { x: padX, y: top, w: sz, h: sz, rx: padX + sz + 18, rw: Math.max(170, W - (padX + sz + 18) - 24) };
  }

  function drawFluid() {
    const fl = readFluid();
    const b = fluidBox();
    const dens = new Float32Array(memory.buffer, wasm.get_fl_dens_ptr(), 256);
    const vx = new Float32Array(memory.buffer, wasm.get_fl_vx_ptr(), 256);
    const vy = new Float32Array(memory.buffer, wasm.get_fl_vy_ptr(), 256);
    const vort = new Float32Array(memory.buffer, wasm.get_fl_vort_ptr(), 256);

    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`FLUID 3D SLICE (16x16)  ·  BUOY ${fl.buoyancy.toFixed(1)}  VORT ${fl.vorticity.toFixed(1)}  WIND ${fl.wind.toFixed(2)}`, 16, 26);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`mass=${fl.totalDensity.toFixed(2)}   max_vel=${fl.maxVelocity.toFixed(2)}   max_curl=${fl.maxVorticity.toFixed(2)}   div_rms=${fl.divRms.toFixed(3)}`, 16, 44);

    const cw = b.w / 16, ch = b.h / 16;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const i = y * 16 + x;
        const d = Math.min(1, dens[i] / 2.2);
        const w = Math.min(1, Math.abs(vort[i]) / 2.5);
        const r = Math.min(255, Math.round(9 + d * 246 + w * 40));
        const g = Math.min(255, Math.round(11 + d * 102 + d * d * 78));
        const bl = Math.min(255, Math.round(14 + d * 45 + w * 50));
        ctx.fillStyle = `rgb(${r},${g},${bl})`;
        ctx.fillRect(b.x + x * cw, b.y + (15 - y) * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);

    // Velocity vectors + curl highlights
    for (let y = 1; y < 15; y++) {
      for (let x = 1; x < 15; x++) {
        const i = y * 16 + x;
        const cx = b.x + (x + 0.5) * cw;
        const cy = b.y + (15.5 - y) * ch;
        const ux = vx[i], uy = vy[i];
        const mag = Math.hypot(ux, uy);
        if (mag > 0.25) {
          const sc = Math.min(cw * 0.65, mag * 2.1);
          ctx.strokeStyle = mag > 4 ? C.warn : "rgba(243,242,235,0.45)";
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + (ux / mag) * sc, cy - (uy / mag) * sc);
          ctx.stroke();
        }
        if (Math.abs(vort[i]) > 1.2) {
          ctx.strokeStyle = vort[i] > 0 ? C.info : C.signal;
          ctx.strokeRect(cx - 3, cy - 3, 6, 6);
        }
      }
    }

    // Emitter crosshair
    const ex = b.x + fl.emitterX * b.w;
    const ey = b.y + (1 - fl.emitterY) * b.h;
    ctx.strokeStyle = C.signal; ctx.lineWidth = 1.5;
    ctx.strokeRect(ex - 7, ey - 7, 14, 14);
    ctx.lineWidth = 1;

    // Telemetry card on right
    ctx.fillStyle = C.face;
    ctx.fillRect(b.rx, b.y, b.rw, b.h);
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(b.rx + 0.5, b.y + 0.5, b.rw - 1, b.h - 1);
    ctx.fillStyle = C.ink; ctx.font = MONO;
    ctx.fillText("SOLVER PIPELINE", b.rx + 12, b.y + 22);
    const lines = [
      ["GRID", "16x16 slice"],
      ["STEP", "Buoy -> Vort -> Div"],
      ["PROJ", "Jacobi x8"],
      ["ADVECT", "Semi-Lagrangian"],
      ["MASS", fl.totalDensity.toFixed(2)],
      ["|V| MAX", fl.maxVelocity.toFixed(2)],
      ["|CURL|", fl.maxVorticity.toFixed(2)],
      ["DIV RMS", fl.divRms.toFixed(3)],
      ["EMIT X", fl.emitterX.toFixed(2)],
      ["EMIT Y", fl.emitterY.toFixed(2)],
    ];
    for (let i = 0; i < lines.length; i++) {
      const ly = b.y + 48 + i * 24;
      ctx.fillStyle = C.muted; ctx.font = MONO_SM;
      ctx.fillText(lines[i][0], b.rx + 12, ly);
      ctx.fillStyle = i >= 4 && i <= 7 ? C.signal : C.ink;
      ctx.fillText(lines[i][1], b.rx + 88, ly);
    }
  }

  function texBox() {
    const padX = 24, top = 58, bot = 36;
    const sz = Math.max(220, Math.min(W - padX * 2 - 230, H - top - bot));
    return { x: padX, y: top, w: sz, h: sz, rx: padX + sz + 18, rw: Math.max(180, W - (padX + sz + 18) - 24) };
  }

  function drawTex() {
    const tx = readTex();
    const b = texBox();
    const hBuf = new Float32Array(memory.buffer, wasm.get_tx_h_ptr(), 1024);
    const nBuf = new Uint32Array(memory.buffer, wasm.get_tx_n_ptr(), 1024);

    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`PROCEDURAL TILE (32x32)  ·  ${tx.patternName.toUpperCase()}  ·  ${tx.viewName.toUpperCase()}  ·  SEED ${tx.seed}`, 16, 26);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`scale=${tx.scale.toFixed(1)}   sobel=${tx.normalStrength.toFixed(1)}   avg_h=${tx.avgH.toFixed(3)}   seam_delta=${tx.seamDelta.toFixed(3)}`, 16, 44);

    const cw = b.w / 32, ch = b.h / 32;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const i = y * 32 + x;
        const showNrm = tx.view === 1 || (tx.view === 2 && x >= 16);
        if (showNrm) {
          const pk = nBuf[i];
          ctx.fillStyle = `rgb(${(pk >> 16) & 255},${(pk >> 8) & 255},${pk & 255})`;
        } else {
          const v = Math.max(0, Math.min(255, Math.round(hBuf[i] * 255)));
          ctx.fillStyle = `rgb(${v},${v},${Math.min(255, Math.round(v * 0.96))})`;
        }
        ctx.fillRect(b.x + x * cw, b.y + y * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }
    if (tx.view === 2) {
      ctx.strokeStyle = C.signal; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(b.x + b.w / 2, b.y); ctx.lineTo(b.x + b.w / 2, b.y + b.h); ctx.stroke();
      ctx.lineWidth = 1;
    }
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);

    // Probe reticle
    const px = b.x + tx.probeU * b.w;
    const py = b.y + tx.probeV * b.h;
    ctx.strokeStyle = C.signal; ctx.lineWidth = 1.5;
    ctx.strokeRect(px - 6, py - 6, 12, 12);
    ctx.lineWidth = 1;

    // Right readout + normal compass
    ctx.fillStyle = C.face;
    ctx.fillRect(b.rx, b.y, b.rw, b.h);
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(b.rx + 0.5, b.y + 0.5, b.rw - 1, b.h - 1);
    ctx.fillStyle = C.ink; ctx.font = MONO;
    ctx.fillText("SOBEL NORMAL PROBE", b.rx + 12, b.y + 22);
    const lines = [
      ["UV", `(${tx.probeU.toFixed(2)}, ${tx.probeV.toFixed(2)})`],
      ["HEIGHT", tx.sampleHeight.toFixed(3)],
      ["NORM X", tx.sampleNormal[0].toFixed(3)],
      ["NORM Y", tx.sampleNormal[1].toFixed(3)],
      ["NORM Z", tx.sampleNormal[2].toFixed(3)],
      ["MIN H", tx.minH.toFixed(3)],
      ["MAX H", tx.maxH.toFixed(3)],
      ["SEAM Δ", tx.seamDelta.toFixed(3)],
    ];
    for (let i = 0; i < lines.length; i++) {
      const ly = b.y + 48 + i * 22;
      ctx.fillStyle = C.muted; ctx.font = MONO_SM;
      ctx.fillText(lines[i][0], b.rx + 12, ly);
      ctx.fillStyle = i >= 2 && i <= 4 ? C.info : C.ink;
      ctx.fillText(lines[i][1], b.rx + 78, ly);
    }
    const cx = b.rx + b.rw / 2, cy = b.y + b.h - 70, rad = 42;
    ctx.strokeStyle = C.edge;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + tx.sampleNormal[0] * rad, cy + tx.sampleNormal[1] * rad); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("N XY VECTOR", cx - 34, cy + rad + 16);
  }

  function sheetBox() {
    return { x: 24, y: 66, w: W - 48, h: H - 116 };
  }

  function drawSheet() {
    const sh = readSheet();
    const b = sheetBox();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`REACTIVE SHEET DAG (4x4)  ·  ${sh.presetName.toUpperCase()}  ·  ${sh.hasCycle ? "CYCLE GUARD ACTIVE" : "TOPO VALID"}`, 16, 26);
    ctx.fillStyle = sh.hasCycle ? C.fault : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`edges=${sh.edgeCount}   ok=${sh.okCount}/16   err=${sh.errCount}   max_depth=${sh.maxDepth}   eval_steps=${sh.evalSteps}`, 16, 44);

    const gw = (b.w - 30) / 4;
    const gh = (b.h - 30) / 4;
    const centers = [];
    for (let i = 0; i < 16; i++) {
      const r = Math.floor(i / 4), c = i % 4;
      const cx = b.x + c * (gw + 10);
      const cy = b.y + r * (gh + 10);
      centers.push([cx + gw / 2, cy + gh / 2]);
    }

    // Dependency edges behind cells
    for (const [s, d] of sh.edges) {
      if (!centers[s] || !centers[d]) continue;
      const errEdge = sh.cells[d].err === 1 && sh.cells[s].err === 1;
      ctx.strokeStyle = errEdge ? "rgba(255,129,118,0.65)" : "rgba(156,203,219,0.22)";
      ctx.lineWidth = errEdge ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(centers[s][0], centers[s][1]);
      ctx.lineTo(centers[d][0], centers[d][1]);
      ctx.stroke();
    }
    ctx.lineWidth = 1;

    for (let i = 0; i < 16; i++) {
      const cell = sh.cells[i];
      const r = Math.floor(i / 4), c = i % 4;
      const cx = b.x + c * (gw + 10);
      const cy = b.y + r * (gh + 10);
      const sel = i === sh.selected;
      ctx.fillStyle = cell.err === 1 ? "#2b1312" : cell.err === 2 ? "#291d10" : sel ? "#251914" : C.face;
      ctx.fillRect(cx, cy, gw, gh);
      ctx.strokeStyle = sel ? C.signal : cell.err ? C.fault : C.rule;
      ctx.lineWidth = sel ? 2 : 1;
      ctx.strokeRect(cx + 0.5, cy + 0.5, gw - 1, gh - 1);
      ctx.lineWidth = 1;

      ctx.fillStyle = C.signal; ctx.font = MONO_SM;
      ctx.fillText(cell.name, cx + 8, cy + 16);
      ctx.fillStyle = C.muted;
      ctx.fillText(`d${cell.depth}`, cx + gw - 24, cy + 16);

      ctx.fillStyle = cell.err ? C.fault : C.ink;
      ctx.font = '600 18px "JetBrains Mono", monospace';
      ctx.fillText(cell.err ? cell.errCode : String(cell.value), cx + 8, cy + gh / 2 + 6);

      ctx.fillStyle = C.info; ctx.font = MONO_SM;
      ctx.fillText(cell.formula, cx + 8, cy + gh - 10);
    }
  }

  function drawRegex() {
    const rx = readRegex();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`THOMPSON LINEAR-TIME NFA  ·  /${rx.pattern}/  ·  ${rx.matched ? "MATCH" : "NO MATCH"}`, 16, 26);
    ctx.fillStyle = rx.error ? C.fault : rx.matched ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(`states=${rx.stateCount}   ops=${rx.totalOps}   peak_active=${rx.peakActive}   span=[${rx.matchStart}..${rx.matchEnd})   ${rx.error ? "ERR=" + rx.error : "match=\"" + rx.matchedText + "\""}`, 16, 44);

    // Input text tape
    const tx = 24, ty = 62, tw = W - 48;
    const cellW = Math.min(36, Math.max(16, Math.floor(tw / Math.max(1, rx.text.length))));
    ctx.fillStyle = C.face;
    ctx.fillRect(tx, ty, tw, 46);
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(tx + 0.5, ty + 0.5, tw - 1, 45);
    for (let i = 0; i < rx.text.length; i++) {
      const inMatch = rx.matched && i >= rx.matchStart && i < rx.matchEnd;
      const cx = tx + 10 + i * cellW;
      ctx.fillStyle = inMatch ? "#2b1c14" : C.raised;
      ctx.fillRect(cx, ty + 8, cellW - 2, 30);
      ctx.strokeStyle = inMatch ? C.signal : C.rule;
      ctx.strokeRect(cx + 0.5, ty + 8.5, cellW - 3, 29);
      ctx.fillStyle = inMatch ? C.signal : C.ink;
      ctx.font = MONO;
      ctx.fillText(rx.text[i], cx + Math.max(3, cellW / 2 - 4), ty + 27);
    }

    // Active-state bitset heatmap trace (rows = states, cols = positions)
    const hy = 122, hh = H - hy - 42;
    ctx.fillStyle = C.face;
    ctx.fillRect(tx, hy, tw, hh);
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(tx + 0.5, hy + 0.5, tw - 1, hh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`NFA BITSET TRACE (${rx.stateCount} STATES x ${rx.trace.length} STEPS)  ·  ORANGE=ACTIVE  GREEN=MATCH`, tx + 10, hy + 18);

    const plotX = tx + 88, plotY = hy + 28;
    const plotW = tw - 102, plotH = hh - 40;
    const sc = Math.max(1, rx.stateCount);
    const tc = Math.max(1, rx.trace.length);
    const bw = plotW / tc, bh = plotH / sc;

    for (let s = 0; s < rx.stateCount; s++) {
      const st = rx.states[s];
      const ry = plotY + s * bh;
      if (bh >= 8) {
        ctx.fillStyle = st.op === "MATCH" ? C.ok : st.op === "SPLIT" ? C.warn : C.sec;
        ctx.font = '9px "JetBrains Mono", monospace';
        const lbl = st.op === "LIT" ? `s${s}:'${st.ch}'` : `s${s}:${st.op}`;
        ctx.fillText(lbl, tx + 10, ry + bh * 0.72);
      }
      for (let p = 0; p < rx.trace.length; p++) {
        const pair = rx.trace[p];
        const on = s < 32 ? ((pair[0] >>> s) & 1) !== 0 : ((pair[1] >>> (s - 32)) & 1) !== 0;
        ctx.fillStyle = on ? (st.op === "MATCH" ? C.ok : C.signal) : (st.op === "SPLIT" ? "#16191c" : "#0b0d0f");
        ctx.fillRect(plotX + p * bw, ry, Math.max(1, bw - 1), Math.max(1, bh - 1));
      }
    }
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawFluid();
    else if (mode === 1) drawTex();
    else if (mode === 2) drawSheet();
    else drawRegex();
    ctx.font = MONO_SM;
    ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   hash=${hex32(wasm.get_hash())}   imports=${importCount}`, 16, H - 12);
  }

  function handlePointer(e) {
    const rect = stage.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const m = wasm.get_mode();
    if (m === 0) {
      const b = fluidBox();
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        wasm.fl_emit((x - b.x) / b.w, 1 - (y - b.y) / b.h);
        syncDom(); render();
      }
    } else if (m === 1) {
      const b = texBox();
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        wasm.tx_probe((x - b.x) / b.w, (y - b.y) / b.h);
        syncDom(); render();
      }
    } else if (m === 2 && e.type === "pointerdown") {
      const b = sheetBox();
      const gw = (b.w - 30) / 4, gh = (b.h - 30) / 4;
      const col = Math.floor((x - b.x) / (gw + 10));
      const row = Math.floor((y - b.y) / (gh + 10));
      if (col >= 0 && col < 4 && row >= 0 && row < 4) {
        const cid = row * 4 + col;
        dispatch("sh_sel", cid);
        const valBuf = new Float32Array(memory.buffer, wasm.get_sh_val_ptr(), 16);
        setVal("ctl-sh-val", valBuf[cid]);
      }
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
    bind("ctl-fl-buoy", "fl_buoy"); bind("ctl-fl-vort", "fl_vort");
    bind("ctl-fl-diss", "fl_diss"); bind("ctl-fl-wind", "fl_wind");

    for (let i = 0; i < 4; i++) $(`btn-tx-p${i}`).addEventListener("click", () => dispatch("tx_pat", i));
    for (let i = 0; i < 3; i++) $(`btn-tx-v${i}`).addEventListener("click", () => dispatch("tx_view", i));
    bind("ctl-tx-scale", "tx_scale"); bind("ctl-tx-norm", "tx_norm"); bind("ctl-tx-seed", "tx_seed");

    for (let i = 0; i < 3; i++) $(`btn-sh-p${i}`).addEventListener("click", () => dispatch("sh_preset", i));
    $("btn-sh-cyc").addEventListener("click", () => dispatch("sh_cycle"));
    const grid = $("sh-cell-btns");
    if (grid) {
      for (let i = 0; i < 16; i++) {
        const btn = document.createElement("button");
        btn.className = "btn small";
        btn.id = `btn-sh-c${i}`;
        btn.textContent = cellName(i);
        btn.addEventListener("click", () => {
          dispatch("sh_sel", i);
          const valBuf = new Float32Array(memory.buffer, wasm.get_sh_val_ptr(), 16);
          setVal("ctl-sh-val", valBuf[i]);
        });
        grid.appendChild(btn);
      }
    }
    $("btn-sh-apply").addEventListener("click", () => dispatch("sh_set", Number($("ctl-sh-val").value)));

    for (let i = 0; i < 4; i++) $(`btn-rx-p${i}`).addEventListener("click", () => dispatch("rx_preset", i));
    $("btn-rx-run").addEventListener("click", () => dispatch("rx_run", { pattern: $("ctl-rx-pat").value, text: $("ctl-rx-txt").value }));

    stage.addEventListener("pointerdown", (e) => { dragging = true; handlePointer(e); });
    window.addEventListener("pointermove", (e) => { if (dragging && wasm && wasm.get_mode() < 2) handlePointer(e); });
    window.addEventListener("pointerup", () => { dragging = false; });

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
      if ((Math.round(tel()[TEL.FRAME]) % 10) === 0) syncDom();
    }
    requestAnimationFrame(frame);
  }

  async function boot() {
    resize();
    bindEvents();
    try {
      const resp = await fetch("fluid_sheet_studio.wasm");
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
