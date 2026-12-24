(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["sh", "graph", "hotkey", "packet"];
  const MODE_TITLES = [
    "SH Probe Controls",
    "Graph Layout Controls",
    "Hotkey Router Controls",
    "Packet Inspector Controls",
  ];
  const GR_PRESETS = ["Pipeline DAG", "Mesh Cluster", "Tree Fanout"];
  const HK_SCOPES = ["global", "editor", "modal"];
  const HK_KEYS = ["Esc", "g", "Ctrl+K", "Ctrl+S", "Enter", "Space", "/", "?", "j", "k", "Ctrl+P", "Tab"];
  const HK_ACTS = [
    "NONE", "CMD_PALETTE", "QUICK_OPEN", "HELP", "SAVE", "KEYMAP_CHORD",
    "JUMP_TOP_CHORD", "SEARCH", "MOVE_DOWN", "MOVE_UP", "MODAL_CLOSE",
    "MODAL_CONFIRM", "CYCLE_FOCUS", "CONFLICT_DUP",
  ];
  const HK_STATS = ["OK", "WAIT", "UNHANDLED", "CONFLICT", "TIMEOUT"];
  const PK_PRESETS = ["ProbeTelemetry", "GraphDelta", "ChordEvent"];
  const PK_MAP_LABELS = ["HDR", "TAG", "LEN", "VAL", "CRC", "ERR"];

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
    sh_az: 0, azimuth: 0,
    sh_el: 1, elevation: 1,
    sh_int: 2, intensity: 2,
    sh_bar: 3, barrier: 3,
    sh_bias: 4, bias: 4,
    sh_px: 5, px: 5,
    sh_py: 6, py: 6,
    gr_layout: 7, layout: 7,
    gr_preset: 8,
    gr_theta: 9, theta: 9,
    gr_rep: 10, repulsion: 10,
    gr_spr: 11, spring: 11,
    hk_scope: 12, scope: 12,
    hk_conflict: 13, conflict: 13,
    pk_preset: 14,
    pk_corrupt: 15, corrupt: 15,
    pk_flip: 16, flip: 16,
    pk_zz: 17, zigzag: 17,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    SH_AZ: 4, SH_EL: 5, SH_INT: 6, SH_BAR: 7, SH_BIAS: 8, SH_PX: 9, SH_PY: 10,
    SH_LEAK: 11, SH_SR: 12, SH_SG: 13, SH_SB: 14, SH_OCC: 15,
    GR_LAYOUT: 16, GR_PRESET: 17, GR_THETA: 18, GR_REP: 19, GR_SPR: 20,
    GR_ENERGY: 21, GR_CROSS: 22, GR_VISITS: 23, GR_ECNT: 24, QT_CNT: 25,
    HK_SCOPE: 26, HK_PEND: 27, HK_LAST_ACT: 28, HK_LAST_SC: 29, HK_LAST_KEY: 30,
    HK_CONFLICTS: 31, HK_DISP: 32, HK_SHADOW: 33, HK_INJ_CONF: 34,
    HK_LOG_CNT: 35, HK_BCNT: 36, HK_LAST_STAT: 37,
    PK_PRESET: 38, PK_CORRUPT: 39, PK_FLIP: 40, PK_LEN: 41, PK_VALID: 42,
    PK_FOK: 43, PK_ZZ: 44, PK_LEB_LEN: 45, PK_STATUS: 46,
    MCP_CMDS: 48, MCP_CODE: 49, MCP_OP: 50, CLICKS: 51,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across all 4 engines.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (sh|graph|hotkey|packet or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "sh_sample", description: "Sample L2 SH irradiance probe grid at (px, py).", inputSchema: { type: "object", properties: { px: { type: "number" }, py: { type: "number" } }, required: ["px", "py"] } },
    { name: "gr_reset", description: "Reset graph preset (0=Pipeline,1=Mesh,2=Tree).", inputSchema: { type: "object", properties: { preset: { type: "number" } } } },
    { name: "hk_send", description: "Dispatch key code (0..11) through scoped modal hotkey router.", inputSchema: { type: "object", properties: { key: { type: "number" } }, required: ["key"] } },
    { name: "pk_encode", description: "Encode/decode TLV/LEB128/ZigZag/CRC32C packet with optional bit flip.", inputSchema: { type: "object", properties: { preset: { type: "number" }, corrupt: { type: "number" }, flip_bit: { type: "number" } } } },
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
  let draggingSh = false;

  const MONO = '11px "JetBrains Mono", ui-monospace, monospace';
  const MONO_SM = '10px "JetBrains Mono", ui-monospace, monospace';
  const DISPLAY = '600 13px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif';

  function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 64); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function readSh() {
    const t = tel();
    const pos = new Float32Array(memory.buffer, wasm.get_sh_pos_ptr(), 32);
    const coeff = new Float32Array(memory.buffer, wasm.get_sh_coeff_ptr(), 144);
    const meta = new Float32Array(memory.buffer, wasm.get_sh_meta_ptr(), 64);
    const mom = new Float32Array(memory.buffer, wasm.get_sh_mom_ptr(), 48);
    const sample = new Float32Array(memory.buffer, wasm.get_sh_sample_ptr(), 32);
    const probes = [];
    for (let i = 0; i < 16; i++) {
      const c = [];
      for (let k = 0; k < 9; k++) c.push(+coeff[i * 9 + k].toFixed(3));
      probes.push({
        id: i,
        x: +pos[i * 2].toFixed(2),
        y: +pos[i * 2 + 1].toFixed(2),
        r: +meta[i * 4].toFixed(3),
        g: +meta[i * 4 + 1].toFixed(3),
        b: +meta[i * 4 + 2].toFixed(3),
        chebW: +meta[i * 4 + 3].toFixed(3),
        mu: +mom[i * 3].toFixed(3),
        mu2: +mom[i * 3 + 1].toFixed(3),
        visible: mom[i * 3 + 2] > 0.5,
        weight: +sample[16 + i].toFixed(3),
        sh: c,
      });
    }
    const sampleCoeffs = [];
    for (let k = 0; k < 9; k++) sampleCoeffs.push(+sample[k].toFixed(3));
    return {
      azimuth: +t[TEL.SH_AZ].toFixed(1),
      elevation: +t[TEL.SH_EL].toFixed(1),
      intensity: +t[TEL.SH_INT].toFixed(2),
      barrier: t[TEL.SH_BAR] > 0.5,
      bias: +t[TEL.SH_BIAS].toFixed(2),
      px: +t[TEL.SH_PX].toFixed(2),
      py: +t[TEL.SH_PY].toFixed(2),
      leakScore: +t[TEL.SH_LEAK].toFixed(3),
      shadowedPct: +t[TEL.SH_OCC].toFixed(1),
      sampleRgb: [+t[TEL.SH_SR].toFixed(3), +t[TEL.SH_SG].toFixed(3), +t[TEL.SH_SB].toFixed(3)],
      sampleCoeffs,
      probes,
    };
  }

  function readGraph() {
    const t = tel();
    const pos = new Float32Array(memory.buffer, wasm.get_gr_pos_ptr(), 56);
    const meta = new Uint32Array(memory.buffer, wasm.get_gr_meta_ptr(), 56);
    const ec = Math.round(t[TEL.GR_ECNT]);
    const ebuf = new Uint32Array(memory.buffer, wasm.get_gr_edges_ptr(), ec * 2);
    const qcnt = Math.round(t[TEL.QT_CNT]);
    const qt = new Float32Array(memory.buffer, wasm.get_gr_qt_ptr(), qcnt * 6);
    const nodes = [];
    for (let i = 0; i < 14; i++) {
      nodes.push({
        id: i,
        x: +pos[i * 4].toFixed(3),
        y: +pos[i * 4 + 1].toFixed(3),
        vx: +pos[i * 4 + 2].toFixed(3),
        vy: +pos[i * 4 + 3].toFixed(3),
        rank: meta[i * 4],
        degree: meta[i * 4 + 1],
        group: meta[i * 4 + 3],
      });
    }
    const edges = [];
    for (let e = 0; e < ec; e++) edges.push([ebuf[e * 2], ebuf[e * 2 + 1]]);
    const cells = [];
    for (let q = 0; q < qcnt; q++) {
      cells.push({
        cx: qt[q * 6], cy: qt[q * 6 + 1], half: qt[q * 6 + 2], mass: qt[q * 6 + 3],
      });
    }
    const preset = Math.round(t[TEL.GR_PRESET]);
    return {
      layout: Math.round(t[TEL.GR_LAYOUT]) === 0 ? "force" : "dag",
      preset,
      presetName: GR_PRESETS[preset] || "Pipeline DAG",
      theta: +t[TEL.GR_THETA].toFixed(2),
      repulsion: +t[TEL.GR_REP].toFixed(2),
      spring: +t[TEL.GR_SPR].toFixed(2),
      energy: +t[TEL.GR_ENERGY].toFixed(3),
      crossings: Math.round(t[TEL.GR_CROSS]),
      bhVisits: Math.round(t[TEL.GR_VISITS]),
      qtNodes: qcnt,
      nodes,
      edges,
      cells,
    };
  }

  function readHotkey() {
    const t = tel();
    const bcnt = Math.round(t[TEL.HK_BCNT]);
    const bind = new Uint32Array(memory.buffer, wasm.get_hk_bind_ptr(), 64);
    const act = new Uint32Array(memory.buffer, wasm.get_hk_act_ptr(), 16);
    const conf = new Uint32Array(memory.buffer, wasm.get_hk_conf_ptr(), 16);
    const lcnt = Math.round(t[TEL.HK_LOG_CNT]);
    const logBuf = new Uint32Array(memory.buffer, wasm.get_hk_log_ptr(), 64);
    const bindings = [];
    for (let i = 0; i < bcnt; i++) {
      const sc = bind[i * 4];
      const slen = bind[i * 4 + 1];
      const k1 = bind[i * 4 + 2];
      const k2 = bind[i * 4 + 3];
      bindings.push({
        scope: HK_SCOPES[sc] || "?",
        seq: slen === 2 ? `${HK_KEYS[k1]} ${HK_KEYS[k2]}` : (HK_KEYS[k1] || "?"),
        action: HK_ACTS[act[i]] || "?",
        flag: conf[i], // 0=ok, 1=conflict, 2=shadow
      });
    }
    const log = [];
    for (let i = 0; i < lcnt; i++) {
      const k = logBuf[i * 4];
      const sc = logBuf[i * 4 + 1];
      const a = logBuf[i * 4 + 2];
      const st = logBuf[i * 4 + 3];
      log.push({
        key: HK_KEYS[k] || "?",
        scope: HK_SCOPES[sc] || "?",
        action: HK_ACTS[a] || "NONE",
        status: HK_STATS[st] || "OK",
      });
    }
    const pend = Math.round(t[TEL.HK_PEND]);
    const lastSc = Math.round(t[TEL.HK_LAST_SC]);
    return {
      scope: HK_SCOPES[Math.round(t[TEL.HK_SCOPE])] || "editor",
      scopeId: Math.round(t[TEL.HK_SCOPE]),
      pending: pend === 1 ? "g" : pend === 2 ? "Ctrl+K" : null,
      lastAction: HK_ACTS[Math.round(t[TEL.HK_LAST_ACT])] || "NONE",
      lastScope: lastSc === 255 ? null : (HK_SCOPES[lastSc] || null),
      lastKey: HK_KEYS[Math.round(t[TEL.HK_LAST_KEY])] || "Esc",
      lastStatus: HK_STATS[Math.round(t[TEL.HK_LAST_STAT])] || "OK",
      conflicts: Math.round(t[TEL.HK_CONFLICTS]),
      shadows: Math.round(t[TEL.HK_SHADOW]),
      dispatched: Math.round(t[TEL.HK_DISP]),
      injectConflict: t[TEL.HK_INJ_CONF] > 0.5,
      bindings,
      log,
    };
  }

  function readPacket() {
    const t = tel();
    const len = Math.round(t[TEL.PK_LEN]);
    const tx = Array.from(new Uint8Array(memory.buffer, wasm.get_pk_tx_ptr(), len));
    const rx = Array.from(new Uint8Array(memory.buffer, wasm.get_pk_rx_ptr(), len));
    const map = Array.from(new Uint8Array(memory.buffer, wasm.get_pk_map_ptr(), len));
    const dec = new Int32Array(memory.buffer, wasm.get_pk_dec_ptr(), 16);
    const fields = [];
    for (let f = 0; f < 4; f++) {
      fields.push({
        tag: dec[f * 4],
        type: dec[f * 4 + 1] === 1 ? "svarint(ZZ)" : "uvarint(LEB)",
        raw: dec[f * 4 + 2] >>> 0,
        value: dec[f * 4 + 3],
      });
    }
    const preset = Math.round(t[TEL.PK_PRESET]);
    return {
      preset,
      presetName: PK_PRESETS[preset] || "ProbeTelemetry",
      corrupt: t[TEL.PK_CORRUPT] > 0.5,
      flipBit: Math.round(t[TEL.PK_FLIP]),
      length: len,
      crcTx: hex32(wasm.get_pk_crc_tx()),
      crcRx: hex32(wasm.get_pk_crc_rx()),
      valid: t[TEL.PK_VALID] > 0.5,
      fieldsOk: Math.round(t[TEL.PK_FOK]),
      zzInput: Math.round(t[TEL.PK_ZZ]),
      lebBytes: Math.round(t[TEL.PK_LEB_LEN]),
      status: Math.round(t[TEL.PK_STATUS]),
      tx, rx, map, fields,
    };
  }

  function snapshot() {
    const t = tel();
    const mode = wasm.get_mode();
    return {
      mode,
      modeName: MODES[mode] || "sh",
      frame: Math.round(t[TEL.FRAME]),
      running: t[TEL.RUN] > 0.5,
      time: +t[TEL.TIME].toFixed(3),
      hash: hex32(wasm.get_hash()),
      imports: importCount,
      exports: exportCount,
      wasmBytes,
      clicks: Math.round(t[TEL.CLICKS]),
      mcpCommands: Math.round(t[TEL.MCP_CMDS]),
      mcpCode: Math.round(t[TEL.MCP_CODE]),
      sh: readSh(),
      graph: readGraph(),
      hotkey: readHotkey(),
      packet: readPacket(),
    };
  }

  function syncDom() {
    if (!wasm || typeof document === "undefined") return;
    const s = snapshot();
    setText("b-hash", s.hash);
    setText("ctl-title", MODE_TITLES[s.mode]);
    setText("ctl-sub", `mode=${s.modeName}`);
    setText("btn-run", s.running ? "Pause" : "Resume");
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", s.mode === i);
      const tab = $(`mode-${i}`);
      if (tab) tab.setAttribute("aria-selected", s.mode === i ? "true" : "false");
      toggleClass(`grp-${i}`, "hidden", s.mode !== i);
    }
    setText("k0-v", `${s.sh.leakScore.toFixed(2)} / ${s.sh.shadowedPct.toFixed(0)}%`);
    setText("k1-v", `${s.graph.crossings} / ${s.graph.energy.toFixed(2)}`);
    setText("k2-v", `${s.hotkey.conflicts} (${s.hotkey.shadows} shd)`);
    setText("k3-v", s.packet.valid ? "OK" : "REJECTED");
    const k3 = $("k3-v");
    if (k3) k3.style.color = s.packet.valid ? C.ok : C.fault;
    const k2 = $("k2-v");
    if (k2) k2.style.color = s.hotkey.conflicts > 0 ? C.fault : C.ink;

    // SH controls
    setText("btn-sh-bar", s.sh.barrier ? "Barrier: ON" : "Barrier: OFF");
    toggleClass("btn-sh-bar", "active", s.sh.barrier);
    setVal("ctl-sh-az", Math.round(s.sh.azimuth)); setText("v-sh-az", String(Math.round(s.sh.azimuth)));
    setVal("ctl-sh-el", Math.round(s.sh.elevation)); setText("v-sh-el", String(Math.round(s.sh.elevation)));
    setVal("ctl-sh-int", s.sh.intensity); setText("v-sh-int", s.sh.intensity.toFixed(2));
    setVal("ctl-sh-bias", s.sh.bias); setText("v-sh-bias", s.sh.bias.toFixed(2));

    // Graph controls
    toggleClass("btn-gr-l0", "active", s.graph.layout === "force");
    toggleClass("btn-gr-l1", "active", s.graph.layout === "dag");
    for (let i = 0; i < 3; i++) toggleClass(`btn-gr-p${i}`, "active", s.graph.preset === i);
    setVal("ctl-gr-th", s.graph.theta); setText("v-gr-th", s.graph.theta.toFixed(2));
    setVal("ctl-gr-rep", s.graph.repulsion); setText("v-gr-rep", s.graph.repulsion.toFixed(2));
    setVal("ctl-gr-spr", s.graph.spring); setText("v-gr-spr", s.graph.spring.toFixed(2));

    // Hotkey controls
    for (let i = 0; i < 3; i++) toggleClass(`btn-hk-s${i}`, "active", s.hotkey.scopeId === i);
    setText("btn-hk-conf", s.hotkey.injectConflict ? "Inject Conflict: ON" : "Inject Conflict: OFF");
    toggleClass("btn-hk-conf", "fault", s.hotkey.injectConflict);

    // Packet controls
    for (let i = 0; i < 3; i++) toggleClass(`btn-pk-p${i}`, "active", s.packet.preset === i);
    setText("btn-pk-cor", s.packet.corrupt ? "Corrupt Bit: ON" : "Corrupt Bit: OFF");
    toggleClass("btn-pk-cor", "fault", s.packet.corrupt);
    toggleClass("btn-pk-cor", "ok", !s.packet.corrupt);
    setVal("ctl-pk-flip", s.packet.flipBit); setText("v-pk-flip", String(s.packet.flipBit));
    setVal("ctl-pk-zz", s.packet.zzInput); setText("v-pk-zz", String(s.packet.zzInput));
  }

  function resolveParamId(id) {
    if (typeof id === "number" && Number.isFinite(id)) return id | 0;
    const key = String(id || "").trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(PARAM_IDS, key) ? PARAM_IDS[key] : -1;
  }

  function setParam(id, value) {
    const pid = resolveParamId(id);
    if (pid < 0) return { ok: false, error: `Unknown param: ${id}` };
    const ok = wasm.set_param(pid, Number(value)) === 1;
    syncDom();
    render();
    return { ok, param: id, value: Number(value), hash: hex32(wasm.get_hash()) };
  }

  function dispatch(action, arg) {
    const a = String(action || "").trim().toLowerCase();
    if (a === "mode" || a === "set_mode") {
      const idx = typeof arg === "number" ? arg : MODES.indexOf(String(arg || "").toLowerCase());
      wasm.set_mode(idx < 0 ? 0 : idx);
    } else if (a === "toggle_run") {
      wasm.set_run(tel()[TEL.RUN] > 0.5 ? 0 : 1);
    } else if (a === "run") {
      wasm.set_run(arg ? 1 : 0);
    } else if (a === "step") {
      wasm.step_studio(Number(arg || 0.04));
    } else if (a === "reset") {
      wasm.init_studio(1337);
    } else if (a === "sh_barrier") {
      wasm.set_param(3, arg === undefined ? (tel()[TEL.SH_BAR] > 0.5 ? 0 : 1) : (arg ? 1 : 0));
    } else if (a === "sh_sample") {
      const px = Array.isArray(arg) ? arg[0] : (arg && arg.px !== undefined ? arg.px : 0);
      const py = Array.isArray(arg) ? arg[1] : (arg && arg.py !== undefined ? arg.py : 0);
      wasm.sh_sample(Number(px), Number(py));
    } else if (a === "gr_layout") {
      wasm.set_param(7, Number(arg || 0));
    } else if (a === "gr_preset" || a === "gr_reset") {
      wasm.gr_reset(Number(arg || 0));
    } else if (a === "gr_step") {
      wasm.gr_step(Number(arg || 0.04));
    } else if (a === "hk_scope") {
      wasm.set_param(12, Number(arg || 0));
    } else if (a === "hk_send") {
      wasm.hk_send(Number(arg || 0));
    } else if (a === "hk_conflict") {
      wasm.set_param(13, arg === undefined ? (tel()[TEL.HK_INJ_CONF] > 0.5 ? 0 : 1) : (arg ? 1 : 0));
    } else if (a === "hk_reset") {
      wasm.hk_reset();
    } else if (a === "pk_preset") {
      wasm.set_param(14, Number(arg || 0));
    } else if (a === "pk_corrupt") {
      wasm.set_param(15, arg === undefined ? (tel()[TEL.PK_CORRUPT] > 0.5 ? 0 : 1) : (arg ? 1 : 0));
    } else if (a === "pk_encode") {
      const o = arg || {};
      wasm.pk_encode(Number(o.preset ?? tel()[TEL.PK_PRESET]), Number(o.corrupt ?? tel()[TEL.PK_CORRUPT]), Number(o.flip_bit ?? tel()[TEL.PK_FLIP]));
    } else {
      return { ok: false, error: `Unknown action: ${action}` };
    }
    syncDom();
    render();
    return snapshot();
  }

  function writeMcpBuf(text) {
    const enc = new TextEncoder();
    const raw = enc.encode(String(text || ""));
    const cap = Math.min(raw.length, 1024);
    const dst = new Uint8Array(memory.buffer, wasm.get_mcp_buf_ptr(), cap);
    dst.set(raw.subarray(0, cap));
    return cap;
  }

  function callMcp(input) {
    let req;
    let rawText;
    if (typeof input === "string") {
      rawText = input;
      try { req = JSON.parse(input); } catch (e) {
        return { jsonrpc: "2.0", id: null, error: { code: -32700, message: String(e.message || e) } };
      }
    } else {
      req = input || {};
      rawText = JSON.stringify(req);
    }
    const len = writeMcpBuf(rawText);
    const parseCode = wasm.mcp_parse_buf(len);
    const id = req.id === undefined ? null : req.id;
    const method = req.method || "";
    let result;
    if (method === "initialize") {
      wasm.mcp_exec(1, 0, 0);
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "probe_graph_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "sh_sample") {
        wasm.sh_sample(Number(a.px || 0), Number(a.py || 0));
        result = { content: [{ type: "text", text: JSON.stringify(readSh()) }] };
      } else if (name === "gr_reset") {
        wasm.gr_reset(Number(a.preset || 0));
        result = { content: [{ type: "text", text: JSON.stringify(readGraph()) }] };
      } else if (name === "hk_send") {
        wasm.mcp_exec(8, Number(a.key || 0), 0);
        result = { content: [{ type: "text", text: JSON.stringify(readHotkey()) }] };
      } else if (name === "pk_encode") {
        wasm.pk_encode(Number(a.preset || 0), Number(a.corrupt || 0), Number(a.flip_bit ?? 43));
        result = { content: [{ type: "text", text: JSON.stringify(readPacket()) }] };
      } else if (name === "step") {
        wasm.mcp_exec(4, 0, Number(a.dt || 0.04));
        result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
      } else if (name === "reset") {
        wasm.mcp_exec(5, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
      } else {
        wasm.mcp_exec(99, 0, 0);
        const respErr = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } };
        const out = $("mcp-out"); if (out) out.textContent = JSON.stringify(respErr, null, 2);
        return respErr;
      }
    } else {
      const respErr = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}`, parseCode } };
      const out = $("mcp-out"); if (out) out.textContent = JSON.stringify(respErr, null, 2);
      return respErr;
    }
    syncDom();
    render();
    const resp = { jsonrpc: "2.0", id, result };
    const out = $("mcp-out");
    if (out) out.textContent = JSON.stringify(resp, null, 2);
    return resp;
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

  if (typeof globalThis !== "undefined") {
    globalThis.__bloodmagic = api;
  }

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

  function shBounds() {
    const padX = 28;
    const top = 62;
    const rightW = Math.min(250, W * 0.28);
    const areaW = Math.max(200, W - padX * 2 - rightW - 14);
    const areaH = Math.max(200, H - top - 40);
    return { x: padX, y: top, w: areaW, h: areaH, rx: padX + areaW + 14, rw: rightW };
  }

  function worldToSh(wx, wy, b) {
    return [b.x + ((wx + 2.0) / 4.0) * b.w, b.y + ((2.0 - wy) / 4.0) * b.h];
  }

  function drawSh() {
    const sh = readSh();
    const b = shBounds();

    // Header strip
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`L2 9-COEFF SH IRRADIANCE GRID  ·  AZ ${sh.azimuth.toFixed(0)}°  EL ${sh.elevation.toFixed(0)}°  BARRIER ${sh.barrier ? "ON" : "OFF"}`, 16, 26);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`leak_avg=${sh.leakScore.toFixed(3)}   shadowed=${sh.shadowedPct.toFixed(0)}%   cheb_bias=${sh.bias.toFixed(2)}   receiver=(${sh.px.toFixed(2)}, ${sh.py.toFixed(2)})`, 16, 44);

    // Arena frame
    ctx.fillStyle = C.face;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);

    // Soft irradiance field tiles from nearest weighted probes
    const [sx, sy] = worldToSh(sh.px, sh.py, b);

    // Rays from probes to receiver weighted by Chebyshev visibility
    for (const p of sh.probes) {
      const [px, py] = worldToSh(p.x, p.y, b);
      ctx.strokeStyle = p.chebW > 0.35
        ? `rgba(255, 113, 61, ${Math.min(0.85, 0.14 + p.chebW * 0.55).toFixed(2)})`
        : `rgba(156, 203, 219, ${(0.06 + p.chebW * 0.25).toFixed(2)})`;
      ctx.lineWidth = p.chebW > 0.5 ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }

    // Leak barrier wall at x=0, y in [-1.05, 1.05]
    const [bx0, by0] = worldToSh(0, 1.05, b);
    const [, by1] = worldToSh(0, -1.05, b);
    if (sh.barrier) {
      ctx.fillStyle = C.raised;
      ctx.fillRect(bx0 - 5, by0, 10, by1 - by0);
      ctx.strokeStyle = C.signal;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx0 - 5, by0, 10, by1 - by0);
      ctx.fillStyle = C.signal; ctx.font = MONO_SM;
      ctx.fillText("OCCLUDER", bx0 - 25, by0 - 7);
    } else {
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = C.edge;
      ctx.beginPath(); ctx.moveTo(bx0, by0); ctx.lineTo(bx0, by1); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Light direction arrow in arena corner
    const azR = sh.azimuth * Math.PI / 180;
    const lx = b.x + b.w - 38;
    const ly = b.y + 38;
    ctx.strokeStyle = C.warn; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(lx, ly, 22, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + Math.cos(azR) * 20, ly - Math.sin(azR) * 20); ctx.stroke();
    ctx.fillStyle = C.warn; ctx.font = MONO_SM; ctx.fillText("SUN", lx - 10, ly + 33);

    // Draw 16 SH probes
    for (const p of sh.probes) {
      const [px, py] = worldToSh(p.x, p.y, b);
      const r = Math.min(255, Math.round(p.r * 210));
      const g = Math.min(255, Math.round(p.g * 210));
      const bl = Math.min(255, Math.round(p.b * 210));
      ctx.fillStyle = `rgb(${r},${g},${bl})`;
      ctx.fillRect(px - 10, py - 10, 20, 20);
      ctx.strokeStyle = p.visible ? C.ok : C.edge;
      ctx.lineWidth = 1;
      ctx.strokeRect(px - 10.5, py - 10.5, 21, 21);
      ctx.fillStyle = C.muted; ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText(`w=${p.chebW.toFixed(2)}`, px - 15, py + 20);
    }

    // Receiver sample crosshair
    const sr = Math.min(255, Math.round(sh.sampleRgb[0] * 220));
    const sg = Math.min(255, Math.round(sh.sampleRgb[1] * 220));
    const sb = Math.min(255, Math.round(sh.sampleRgb[2] * 220));
    ctx.fillStyle = `rgb(${sr},${sg},${sb})`;
    ctx.fillRect(sx - 7, sy - 7, 14, 14);
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2;
    ctx.strokeRect(sx - 11, sy - 11, 22, 22);
    ctx.lineWidth = 1;

    // Side panel: 9 L2 SH coefficients bar chart
    ctx.fillStyle = C.face;
    ctx.fillRect(b.rx, b.y, b.rw, b.h);
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(b.rx + 0.5, b.y + 0.5, b.rw - 1, b.h - 1);
    ctx.fillStyle = C.ink; ctx.font = MONO;
    ctx.fillText("L2 SH COEFFS (BLENDED)", b.rx + 12, b.y + 22);

    const names = ["Y00", "Y1-1", "Y10", "Y11", "Y2-2", "Y2-1", "Y20", "Y21", "Y22"];
    const midX = b.rx + b.rw * 0.56;
    const scale = b.rw * 0.34;
    for (let k = 0; k < 9; k++) {
      const y = b.y + 46 + k * ((b.h - 110) / 9);
      const v = sh.sampleCoeffs[k];
      ctx.fillStyle = C.muted; ctx.font = MONO_SM;
      ctx.fillText(names[k], b.rx + 10, y + 9);
      ctx.strokeStyle = C.rule;
      ctx.beginPath(); ctx.moveTo(midX, y); ctx.lineTo(midX, y + 12); ctx.stroke();
      const bw = Math.max(-scale, Math.min(scale, v * scale * 1.4));
      ctx.fillStyle = bw >= 0 ? C.signal : C.info;
      if (bw >= 0) ctx.fillRect(midX, y + 1, bw, 10);
      else ctx.fillRect(midX + bw, y + 1, -bw, 10);
      ctx.fillStyle = C.ink; ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText(v.toFixed(2), b.rx + b.rw - 36, y + 9);
    }

    // Receiver swatch footer
    ctx.fillStyle = `rgb(${sr},${sg},${sb})`;
    ctx.fillRect(b.rx + 12, b.y + b.h - 46, 32, 32);
    ctx.strokeStyle = C.edge;
    ctx.strokeRect(b.rx + 12, b.y + b.h - 46, 32, 32);
    ctx.fillStyle = C.ink; ctx.font = MONO_SM;
    ctx.fillText(`RGB (${sh.sampleRgb.map((x) => x.toFixed(2)).join(", ")})`, b.rx + 52, b.y + b.h - 32);
    ctx.fillStyle = C.muted;
    ctx.fillText(`Chebyshev weighted`, b.rx + 52, b.y + b.h - 17);
  }

  function drawGraph() {
    const gr = readGraph();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`GRAPH LAYOUT  ·  ${gr.layout.toUpperCase()}  ·  ${gr.presetName.toUpperCase()}`, 16, 26);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`nodes=${gr.nodes.length}   edges=${gr.edges.length}   crossings=${gr.crossings}   energy=${gr.energy.toFixed(3)}   qt_cells=${gr.qtNodes}   bh_visits=${gr.bhVisits}`, 16, 44);

    const padX = 24, padY = 62, aw = W - 48, ah = H - 102;
    ctx.fillStyle = C.face;
    ctx.fillRect(padX, padY, aw, ah);
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(padX + 0.5, padY + 0.5, aw - 1, ah - 1);

    const mapP = (x, y) => [padX + ((x + 3.4) / 6.8) * aw, padY + ((2.35 - y) / 4.7) * ah];

    // Quadtree cells in Force mode
    if (gr.layout === "force") {
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = "rgba(156, 203, 219, 0.22)";
      for (const c of gr.cells) {
        const [x0, y0] = mapP(c.cx - c.half, c.cy + c.half);
        const [x1, y1] = mapP(c.cx + c.half, c.cy - c.half);
        ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      }
      ctx.setLineDash([]);
    } else {
      // Rank lanes in DAG mode
      const maxRk = Math.max(1, ...gr.nodes.map((n) => n.rank));
      ctx.strokeStyle = "#1f2429";
      for (let r = 0; r <= maxRk; r++) {
        const tx = -2.35 + r * (4.7 / maxRk);
        const [lx] = mapP(tx, 0);
        ctx.beginPath(); ctx.moveTo(lx, padY + 18); ctx.lineTo(lx, padY + ah - 10); ctx.stroke();
        ctx.fillStyle = C.muted; ctx.font = MONO_SM;
        ctx.fillText(`R${r}`, lx - 7, padY + 14);
      }
    }

    // Edges
    ctx.strokeStyle = C.edge; ctx.lineWidth = 1.25;
    for (const [s, d] of gr.edges) {
      const a = gr.nodes[s], b = gr.nodes[d];
      const [x0, y0] = mapP(a.x, a.y);
      const [x1, y1] = mapP(b.x, b.y);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      // Directional tick near target
      const dx = x1 - x0, dy = y1 - y0;
      const len = Math.max(1, Math.hypot(dx, dy));
      const ux = dx / len, uy = dy / len;
      const ax = x1 - ux * 15, ay = y1 - uy * 15;
      ctx.fillStyle = C.signal;
      ctx.fillRect(ax - 2, ay - 2, 4, 4);
    }

    // Nodes (PostIndustrial square nodes)
    const grpColors = [C.signal, C.info, C.ok, C.warn];
    for (const n of gr.nodes) {
      const [nx, ny] = mapP(n.x, n.y);
      const col = grpColors[n.group % 4];
      ctx.fillStyle = C.raised;
      ctx.fillRect(nx - 13, ny - 13, 26, 26);
      ctx.strokeStyle = col; ctx.lineWidth = 1.5;
      ctx.strokeRect(nx - 13, ny - 13, 26, 26);
      ctx.fillStyle = C.ink; ctx.font = MONO_SM;
      ctx.fillText(String(n.id).padStart(2, "0"), nx - 6, ny + 4);
    }
    ctx.lineWidth = 1;
  }

  function drawHotkey() {
    const hk = readHotkey();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`SCOPED MODAL HOTKEY ROUTER  ·  ACTIVE=${hk.scope.toUpperCase()}  ·  PENDING=${hk.pending || "NONE"}`, 16, 26);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`chain: global -> editor -> modal   conflicts=${hk.conflicts}   shadows=${hk.shadows}   dispatched=${hk.dispatched}   last=${hk.lastAction} [${hk.lastStatus}]`, 16, 44);

    // Scope stack diagram on top left
    const bx = 22, by = 62, lw = Math.floor((W - 60) * 0.56);
    const scopes = ["global", "editor", "modal"];
    const sw = Math.floor((lw - 16) / 3);
    for (let i = 0; i < 3; i++) {
      const active = i <= hk.scopeId;
      const top = i === hk.scopeId;
      const x = bx + i * (sw + 8);
      ctx.fillStyle = top ? "#241612" : C.face;
      ctx.fillRect(x, by, sw, 42);
      ctx.strokeStyle = top ? C.signal : active ? C.ok : C.rule;
      ctx.lineWidth = top ? 2 : 1;
      ctx.strokeRect(x + 0.5, by + 0.5, sw - 1, 41);
      ctx.fillStyle = active ? C.ink : C.muted; ctx.font = MONO;
      ctx.fillText(`${i}: ${scopes[i].toUpperCase()}`, x + 10, by + 20);
      ctx.fillStyle = top ? C.signal : active ? C.ok : C.muted; ctx.font = MONO_SM;
      ctx.fillText(top ? "TOP SCOPE" : active ? "FALLBACK" : "INACTIVE", x + 10, by + 34);
    }
    ctx.lineWidth = 1;

    // Bindings table
    const ty = by + 56, th = H - ty - 38;
    ctx.fillStyle = C.face;
    ctx.fillRect(bx, ty, lw, th);
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(bx + 0.5, ty + 0.5, lw - 1, th - 1);
    ctx.fillStyle = C.signal; ctx.font = MONO_SM;
    ctx.fillText("SCOPE", bx + 10, ty + 18);
    ctx.fillText("CHORD / KEY", bx + 84, ty + 18);
    ctx.fillText("ACTION", bx + 206, ty + 18);
    ctx.fillText("STATE", bx + lw - 76, ty + 18);
    ctx.strokeStyle = C.rule;
    ctx.beginPath(); ctx.moveTo(bx, ty + 24); ctx.lineTo(bx + lw, ty + 24); ctx.stroke();

    const rowH = Math.min(22, (th - 30) / Math.max(1, hk.bindings.length));
    for (let i = 0; i < hk.bindings.length; i++) {
      const bd = hk.bindings[i];
      const ry = ty + 30 + i * rowH;
      if (bd.flag === 1) {
        ctx.fillStyle = "rgba(255, 129, 118, 0.14)";
        ctx.fillRect(bx + 1, ry - 10, lw - 2, rowH - 1);
      }
      ctx.fillStyle = C.sec; ctx.font = MONO_SM;
      ctx.fillText(bd.scope, bx + 10, ry + 3);
      ctx.fillStyle = C.ink;
      ctx.fillText(bd.seq, bx + 84, ry + 3);
      ctx.fillStyle = C.info;
      ctx.fillText(bd.action, bx + 206, ry + 3);
      ctx.fillStyle = bd.flag === 1 ? C.fault : bd.flag === 2 ? C.warn : C.ok;
      ctx.fillText(bd.flag === 1 ? "CONFLICT" : bd.flag === 2 ? "SHADOW" : "OK", bx + lw - 76, ry + 3);
    }

    // Dispatch trace log on right
    const rx = bx + lw + 14, rw = W - rx - 22;
    ctx.fillStyle = C.face;
    ctx.fillRect(rx, by, rw, H - by - 38);
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(rx + 0.5, by + 0.5, rw - 1, H - by - 39);
    ctx.fillStyle = C.ink; ctx.font = MONO;
    ctx.fillText(`DISPATCH LOG (${hk.log.length})`, rx + 10, by + 20);
    ctx.strokeStyle = C.rule;
    ctx.beginPath(); ctx.moveTo(rx, by + 28); ctx.lineTo(rx + rw, by + 28); ctx.stroke();

    const maxRows = Math.floor((H - by - 80) / 18);
    const start = Math.max(0, hk.log.length - maxRows);
    for (let i = start; i < hk.log.length; i++) {
      const e = hk.log[i];
      const ry = by + 46 + (i - start) * 18;
      ctx.fillStyle = e.status === "CONFLICT" ? C.fault : e.status === "WAIT" ? C.warn : e.status === "UNHANDLED" ? C.muted : C.ok;
      ctx.font = MONO_SM;
      ctx.fillText(`${e.status.padEnd(7)} ${e.key.padEnd(6)} ${e.scope.slice(0, 3)} → ${e.action}`, rx + 10, ry);
    }
  }

  function drawPacket() {
    const pk = readPacket();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`BINARY TLV / LEB128 / ZIGZAG / CRC32C  ·  ${pk.presetName.toUpperCase()}  ·  ${pk.valid ? "ACCEPTED" : "CRC REJECTED"}`, 16, 26);
    ctx.fillStyle = pk.valid ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`len=${pk.length}B   crc_tx=${pk.crcTx}   crc_rx=${pk.crcRx}   fields_ok=${pk.fieldsOk}/4   leb_bytes=${pk.lebBytes}   corrupt=${pk.corrupt ? "BIT " + pk.flipBit : "OFF"}`, 16, 44);

    // Byte matrix
    const px = 22, py = 62, pw = W - 44, ph = 200;
    ctx.fillStyle = C.face;
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = pk.valid ? C.rule : C.fault;
    ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("WIRE BYTES (RX BUFFER)  ·  HDR=muted  TAG=info  VAL=signal  CRC=warn  FLIPPED=fault", px + 10, py + 18);

    const cols = Math.min(12, Math.max(8, Math.floor((pw - 24) / 68)));
    const cw = Math.floor((pw - 24 - (cols - 1) * 4) / cols);
    const ch = 40;
    const tagColors = [C.edge, C.info, C.muted, C.signal, C.warn, C.fault];
    for (let i = 0; i < pk.length; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const bx = px + 12 + c * (cw + 4);
      const by = py + 30 + r * (ch + 6);
      const tag = pk.map[i] || 0;
      const col = tagColors[tag] || C.rule;
      const mutated = pk.rx[i] !== pk.tx[i];
      ctx.fillStyle = mutated ? "#361413" : C.raised;
      ctx.fillRect(bx, by, cw, ch);
      ctx.strokeStyle = mutated ? C.fault : col;
      ctx.lineWidth = mutated ? 2 : 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, cw - 1, ch - 1);
      ctx.fillStyle = C.ink; ctx.font = MONO;
      ctx.fillText(pk.rx[i].toString(16).toUpperCase().padStart(2, "0"), bx + 7, by + 17);
      ctx.fillStyle = mutated ? C.fault : col; ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText(`${String(i).padStart(2, "0")} ${PK_MAP_LABELS[tag] || "DAT"}`, bx + 7, by + 32);
    }
    ctx.lineWidth = 1;

    // Decoded TLV fields panel
    const dy = py + ph + 14, dh = H - dy - 38;
    ctx.fillStyle = C.face;
    ctx.fillRect(px, dy, pw, dh);
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(px + 0.5, dy + 0.5, pw - 1, dh - 1);
    ctx.fillStyle = C.ink; ctx.font = MONO;
    ctx.fillText(pk.valid ? "DECODED TLV PAYLOAD" : "DECODE ABORTED — CASTAGNOLI CRC32C MISMATCH (422)", px + 12, dy + 22);

    if (pk.valid) {
      for (let f = 0; f < pk.fields.length; f++) {
        const fl = pk.fields[f];
        const fy = dy + 48 + f * 30;
        ctx.fillStyle = C.raised;
        ctx.fillRect(px + 12, fy - 14, pw - 24, 24);
        ctx.strokeStyle = C.rule;
        ctx.strokeRect(px + 12, fy - 14, pw - 24, 24);
        ctx.fillStyle = C.info; ctx.font = MONO_SM;
        ctx.fillText(`TAG ${fl.tag}`, px + 22, fy + 2);
        ctx.fillStyle = C.muted;
        ctx.fillText(fl.type, px + 92, fy + 2);
        ctx.fillStyle = C.warn;
        ctx.fillText(`wire=${fl.raw}`, px + 210, fy + 2);
        ctx.fillStyle = C.ok;
        ctx.fillText(`decoded=${fl.value}`, px + 360, fy + 2);
      }
    } else {
      ctx.fillStyle = C.fault; ctx.font = MONO;
      ctx.fillText(`TX CRC32C: ${pk.crcTx}   !=   RX CRC32C: ${pk.crcRx}`, px + 12, dy + 56);
      ctx.fillStyle = C.muted; ctx.font = MONO_SM;
      ctx.fillText("Receiver rejected corrupted frame before parsing TLV fields. Toggle 'Corrupt Bit' OFF to verify clean decode.", px + 12, dy + 82);
    }
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawSh();
    else if (mode === 1) drawGraph();
    else if (mode === 2) drawHotkey();
    else drawPacket();
    ctx.font = MONO_SM;
    ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   hash=${hex32(wasm.get_hash())}   imports=${importCount}`, 16, H - 12);
  }

  function pointerToSh(e) {
    const rect = stage.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const b = shBounds();
    const wx = ((x - b.x) / b.w) * 4.0 - 2.0;
    const wy = 2.0 - ((y - b.y) / b.h) * 4.0;
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      wasm.sh_sample(Math.max(-1.5, Math.min(1.5, wx)), Math.max(-1.5, Math.min(1.5, wy)));
      syncDom();
      render();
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
    $("btn-sh-bar").addEventListener("click", () => dispatch("sh_barrier"));
    $("btn-sh-s0").addEventListener("click", () => dispatch("sh_sample", [-0.85, 0.2]));
    $("btn-sh-s1").addEventListener("click", () => dispatch("sh_sample", [0.95, 0.2]));
    bind("ctl-sh-az", "sh_az"); bind("ctl-sh-el", "sh_el"); bind("ctl-sh-int", "sh_int"); bind("ctl-sh-bias", "sh_bias");

    stage.addEventListener("pointerdown", (e) => { if (wasm.get_mode() === 0) { draggingSh = true; pointerToSh(e); } });
    window.addEventListener("pointermove", (e) => { if (draggingSh && wasm.get_mode() === 0) pointerToSh(e); });
    window.addEventListener("pointerup", () => { draggingSh = false; });

    $("btn-gr-l0").addEventListener("click", () => dispatch("gr_layout", 0));
    $("btn-gr-l1").addEventListener("click", () => dispatch("gr_layout", 1));
    for (let i = 0; i < 3; i++) $(`btn-gr-p${i}`).addEventListener("click", () => dispatch("gr_preset", i));
    bind("ctl-gr-th", "gr_theta"); bind("ctl-gr-rep", "gr_rep"); bind("ctl-gr-spr", "gr_spr");

    for (let i = 0; i < 3; i++) $(`btn-hk-s${i}`).addEventListener("click", () => dispatch("hk_scope", i));
    $("btn-hk-conf").addEventListener("click", () => dispatch("hk_conflict"));
    $("btn-hk-rst").addEventListener("click", () => dispatch("hk_reset"));
    $("btn-hk-gg").addEventListener("click", () => { dispatch("hk_send", 1); dispatch("hk_send", 1); });
    $("btn-hk-ks").addEventListener("click", () => { dispatch("hk_send", 2); dispatch("hk_send", 3); });
    for (let i = 0; i < 12; i++) $(`btn-key-${i}`).addEventListener("click", () => dispatch("hk_send", i));

    for (let i = 0; i < 3; i++) $(`btn-pk-p${i}`).addEventListener("click", () => dispatch("pk_preset", i));
    $("btn-pk-cor").addEventListener("click", () => dispatch("pk_corrupt"));
    $("btn-pk-rnd").addEventListener("click", () => setParam("pk_flip", (Math.round(tel()[TEL.PK_FLIP]) + 17) % 200));
    bind("ctl-pk-flip", "pk_flip"); bind("ctl-pk-zz", "pk_zz");

    $("mcp-send").addEventListener("click", () => callMcp($("mcp-in").value));
    $("mcp-init").addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
    $("mcp-list").addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));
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
      const resp = await fetch("probe_graph_studio.wasm");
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
