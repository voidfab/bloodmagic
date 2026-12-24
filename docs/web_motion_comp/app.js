(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["compositor", "kinetic", "optical_flow", "scopes"];
  const MODE_TITLES = ["Compositor", "Kinetic Type", "Optical Flow", "Video Scopes"];
  const BLENDS = ["Over", "Multiply", "Screen", "Overlay", "Add", "SoftLight", "Diff"];
  const KT_PRESETS = ["RiseFade", "PopSpring", "WaveCascade", "Typewriter", "TrackExpand", "PathOrbit"];
  const KT_TEXT = "BLOOD MAGIC!";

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
    blend: 0, c_blend: 0,
    chroma_thr: 1, key_thr: 1, c_key: 1,
    spill_supp: 2, spill: 2, c_spill: 2,
    glow_rad: 3, glow: 3, c_glow: 3,
    opacity: 4, c_opacity: 4,
    kt_preset: 5, preset: 5,
    kt_stagger: 6, stagger: 6,
    kt_stiff: 7, stiffness: 7,
    kt_damp: 8, damping: 8,
    kt_x1: 9, kt_y1: 10, kt_x2: 11, kt_y2: 12,
    reduced_motion: 13, kt_reduced: 13,
    kt_prog: 14,
    of_speed: 15, speed: 15,
    of_shake: 16, shake: 16,
    of_smooth: 17, smooth: 17,
    of_hthr: 18, harris_thr: 18,
    sc_lift: 19, lift: 19,
    sc_gamma: 20, gamma: 20,
    sc_gain: 21, gain: 21,
    sc_sat: 22, sat: 22,
    sc_lift_x: 23, sc_lift_y: 24,
    sc_gain_x: 25, sc_gain_y: 26,
    false_color: 27, sc_false: 27,
    sc_gamma_x: 28, sc_gamma_y: 29,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    C_BLEND: 4, C_KEY: 5, C_SPILL: 6, C_GLOW: 7, C_OPACITY: 8,
    C_KEYED_PCT: 9, C_SPILL_DEL: 10, C_AVG_LUMA: 11, C_PEAK_GLOW: 12,
    KT_PRESET: 16, KT_STAGGER: 17, KT_STIFF: 18, KT_DAMP: 19,
    KT_X1: 20, KT_Y1: 21, KT_X2: 22, KT_Y2: 23,
    KT_REDUCED: 24, KT_PROG: 25, KT_OVERSHOOT: 26,
    OF_SPEED: 30, OF_SHAKE: 31, OF_SMOOTH: 32, OF_HTHR: 33,
    OF_CORNERS: 34, OF_INLIERS: 35, OF_EST_DX: 36, OF_EST_DY: 37,
    OF_CAM_X: 38, OF_CAM_Y: 39, OF_STAB_DX: 40, OF_STAB_DY: 41, OF_MEAN_MAG: 42,
    SC_LIFT: 44, SC_GAMMA: 45, SC_GAIN: 46, SC_SAT: 47,
    SC_LIFT_X: 48, SC_LIFT_Y: 49, SC_GAIN_X: 50, SC_GAIN_Y: 51,
    SC_FALSE: 52, SC_UNDER: 53, SC_OVER: 54, SC_CHROMA_IL: 55,
    SC_LEGAL_PCT: 56, SC_AVG_IRE: 57, SC_MAX_IRE: 58, SC_MIN_IRE: 59,
    MCP_CMDS: 60, MCP_CODE: 61, MCP_OP: 62, CLICKS: 63,
    SC_GAMMA_X: 64, SC_GAMMA_Y: 65,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across all 4 Motion & Comp engines.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (compositor|kinetic|optical_flow|scopes or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "toggle_reduced_motion", description: "Toggle reduced_motion mode for kinetic typography.", inputSchema: { type: "object", properties: {} } },
    { name: "toggle_false_color", description: "Toggle false-color IRE exposure overlay in video scopes.", inputSchema: { type: "object", properties: {} } },
    { name: "reset_grade", description: "Reset Lift/Gamma/Gain wheels and Saturation to neutral.", inputSchema: { type: "object", properties: {} } },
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
  let dragWheel = -1;

  const MONO = '11px "JetBrains Mono", ui-monospace, monospace';
  const MONO_SM = '10px "JetBrains Mono", ui-monospace, monospace';
  const DISPLAY = '600 13px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif';

  function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 72); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }
  function unpackCss(c) { return `rgb(${(c >>> 16) & 255},${(c >>> 8) & 255},${c & 255})`; }

  function writeBytes(ptr, str, maxLen) {
    const out = new Uint8Array(memory.buffer, ptr, maxLen);
    const n = Math.min(maxLen, str.length);
    for (let i = 0; i < n; i++) out[i] = str.charCodeAt(i) & 0x7f;
    return n;
  }

  function readComp() {
    const t = tel();
    const blend = Math.round(t[TEL.C_BLEND]);
    return {
      blend,
      blendName: BLENDS[blend] || "Over",
      chromaThr: +t[TEL.C_KEY].toFixed(2),
      spillSupp: +t[TEL.C_SPILL].toFixed(2),
      glowRad: Math.round(t[TEL.C_GLOW]),
      opacity: +t[TEL.C_OPACITY].toFixed(2),
      keyedPct: +t[TEL.C_KEYED_PCT].toFixed(1),
      spillDelta: +t[TEL.C_SPILL_DEL].toFixed(3),
      avgLuma: +t[TEL.C_AVG_LUMA].toFixed(3),
      peakGlow: +t[TEL.C_PEAK_GLOW].toFixed(3),
      pixels: Array.from(new Uint32Array(memory.buffer, wasm.get_comp_out_ptr(), 192)),
      alpha: Array.from(new Float32Array(memory.buffer, wasm.get_comp_alpha_ptr(), 192), (v) => +v.toFixed(3)),
    };
  }

  function readKinetic() {
    const t = tel();
    const preset = Math.round(t[TEL.KT_PRESET]);
    return {
      preset,
      presetName: KT_PRESETS[preset] || "RiseFade",
      stagger: +t[TEL.KT_STAGGER].toFixed(2),
      stiffness: +t[TEL.KT_STIFF].toFixed(0),
      damping: +t[TEL.KT_DAMP].toFixed(0),
      x1: +t[TEL.KT_X1].toFixed(2),
      y1: +t[TEL.KT_Y1].toFixed(2),
      x2: +t[TEL.KT_X2].toFixed(2),
      y2: +t[TEL.KT_Y2].toFixed(2),
      reducedMotion: t[TEL.KT_REDUCED] > 0.5,
      progress: +t[TEL.KT_PROG].toFixed(3),
      overshootPct: +t[TEL.KT_OVERSHOOT].toFixed(1),
      dx: Array.from(new Float32Array(memory.buffer, wasm.get_kt_dx_ptr(), 12), (v) => +v.toFixed(2)),
      dy: Array.from(new Float32Array(memory.buffer, wasm.get_kt_dy_ptr(), 12), (v) => +v.toFixed(2)),
      scale: Array.from(new Float32Array(memory.buffer, wasm.get_kt_scale_ptr(), 12), (v) => +v.toFixed(3)),
      alpha: Array.from(new Float32Array(memory.buffer, wasm.get_kt_alpha_ptr(), 12), (v) => +v.toFixed(3)),
      rot: Array.from(new Float32Array(memory.buffer, wasm.get_kt_rot_ptr(), 12), (v) => +v.toFixed(3)),
      track: Array.from(new Float32Array(memory.buffer, wasm.get_kt_track_ptr(), 12), (v) => +v.toFixed(2)),
      curve: Array.from(new Float32Array(memory.buffer, wasm.get_kt_curve_ptr(), 32), (v) => +v.toFixed(3)),
      spring: Array.from(new Float32Array(memory.buffer, wasm.get_kt_spring_ptr(), 32), (v) => +v.toFixed(3)),
    };
  }

  function readFlow() {
    const t = tel();
    return {
      speed: +t[TEL.OF_SPEED].toFixed(2),
      shake: +t[TEL.OF_SHAKE].toFixed(2),
      smooth: +t[TEL.OF_SMOOTH].toFixed(2),
      harrisThr: +t[TEL.OF_HTHR].toFixed(2),
      corners: Math.round(t[TEL.OF_CORNERS]),
      inliers: Math.round(t[TEL.OF_INLIERS]),
      estDx: +t[TEL.OF_EST_DX].toFixed(2),
      estDy: +t[TEL.OF_EST_DY].toFixed(2),
      camX: +t[TEL.OF_CAM_X].toFixed(2),
      camY: +t[TEL.OF_CAM_Y].toFixed(2),
      stabDx: +t[TEL.OF_STAB_DX].toFixed(2),
      stabDy: +t[TEL.OF_STAB_DY].toFixed(2),
      meanMag: +t[TEL.OF_MEAN_MAG].toFixed(2),
      curr: Array.from(new Float32Array(memory.buffer, wasm.get_of_curr_ptr(), 192), (v) => +v.toFixed(3)),
      harris: Array.from(new Float32Array(memory.buffer, wasm.get_of_harris_ptr(), 192), (v) => +v.toFixed(3)),
      vx: Array.from(new Float32Array(memory.buffer, wasm.get_of_vx_ptr(), 48), (v) => +v.toFixed(2)),
      vy: Array.from(new Float32Array(memory.buffer, wasm.get_of_vy_ptr(), 48), (v) => +v.toFixed(2)),
      inlierMask: Array.from(new Uint32Array(memory.buffer, wasm.get_of_inlier_ptr(), 48)),
    };
  }

  function readScopes() {
    const t = tel();
    return {
      lift: +t[TEL.SC_LIFT].toFixed(2),
      gamma: +t[TEL.SC_GAMMA].toFixed(2),
      gain: +t[TEL.SC_GAIN].toFixed(2),
      sat: +t[TEL.SC_SAT].toFixed(2),
      liftX: +t[TEL.SC_LIFT_X].toFixed(2),
      liftY: +t[TEL.SC_LIFT_Y].toFixed(2),
      gammaX: +t[TEL.SC_GAMMA_X].toFixed(2),
      gammaY: +t[TEL.SC_GAMMA_Y].toFixed(2),
      gainX: +t[TEL.SC_GAIN_X].toFixed(2),
      gainY: +t[TEL.SC_GAIN_Y].toFixed(2),
      falseColor: t[TEL.SC_FALSE] > 0.5,
      underCount: Math.round(t[TEL.SC_UNDER]),
      overCount: Math.round(t[TEL.SC_OVER]),
      chromaIllegal: Math.round(t[TEL.SC_CHROMA_IL]),
      legalPct: +t[TEL.SC_LEGAL_PCT].toFixed(1),
      avgIre: +t[TEL.SC_AVG_IRE].toFixed(1),
      maxIre: +t[TEL.SC_MAX_IRE].toFixed(1),
      minIre: +t[TEL.SC_MIN_IRE].toFixed(1),
      pixels: Array.from(new Uint32Array(memory.buffer, wasm.get_sc_out_ptr(), 192)),
      waveform: Array.from(new Uint32Array(memory.buffer, wasm.get_sc_wf_ptr(), 256)),
      paradeR: Array.from(new Uint32Array(memory.buffer, wasm.get_sc_par_r_ptr(), 192)),
      paradeG: Array.from(new Uint32Array(memory.buffer, wasm.get_sc_par_g_ptr(), 192)),
      paradeB: Array.from(new Uint32Array(memory.buffer, wasm.get_sc_par_b_ptr(), 192)),
      vectorscope: Array.from(new Uint32Array(memory.buffer, wasm.get_sc_vec_ptr(), 256)),
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "compositor",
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
      compositor: readComp(),
      kinetic: readKinetic(),
      flow: readFlow(),
      scopes: readScopes(),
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
    else if (action === "reset") wasm.init_studio(4401);
    else if (action === "blend") wasm.set_param(0, Number(payload) || 0);
    else if (action === "kt_preset") wasm.set_param(5, Number(payload) || 0);
    else if (action === "reduced_motion") wasm.toggle_reduced();
    else if (action === "false_color") wasm.toggle_false_color();
    else if (action === "reset_grade") wasm.reset_grade();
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "motion_comp_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "toggle_reduced_motion") {
        wasm.toggle_reduced();
        result = { content: [{ type: "text", text: JSON.stringify(readKinetic()) }] };
      } else if (name === "toggle_false_color") {
        wasm.toggle_false_color();
        result = { content: [{ type: "text", text: JSON.stringify(readScopes()) }] };
      } else if (name === "reset_grade") {
        wasm.reset_grade();
        result = { content: [{ type: "text", text: JSON.stringify(readScopes()) }] };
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

    const bl = Math.round(t[TEL.C_BLEND]);
    setText("k0-v", `${t[TEL.C_KEYED_PCT].toFixed(0)}% / ${BLENDS[bl]}`);
    const kp = Math.round(t[TEL.KT_PRESET]);
    setText("k1-v", `${KT_PRESETS[kp]} / +${t[TEL.KT_OVERSHOOT].toFixed(0)}%`);
    setText("k2-v", `${Math.round(t[TEL.OF_CORNERS])} / ${Math.round(t[TEL.OF_INLIERS])}`);
    setText("k3-v", `${t[TEL.SC_LEGAL_PCT].toFixed(0)}% / ${t[TEL.SC_AVG_IRE].toFixed(0)} IRE`);

    for (let i = 0; i < 7; i++) toggleClass(`btn-b${i}`, "active", i === bl);
    setText("v-c-key", t[TEL.C_KEY].toFixed(2)); setVal("ctl-c-key", t[TEL.C_KEY]);
    setText("v-c-spill", t[TEL.C_SPILL].toFixed(2)); setVal("ctl-c-spill", t[TEL.C_SPILL]);
    setText("v-c-glow", String(Math.round(t[TEL.C_GLOW]))); setVal("ctl-c-glow", t[TEL.C_GLOW]);
    setText("v-c-op", t[TEL.C_OPACITY].toFixed(2)); setVal("ctl-c-op", t[TEL.C_OPACITY]);

    for (let i = 0; i < 6; i++) toggleClass(`btn-kt${i}`, "active", i === kp);
    const redOn = t[TEL.KT_REDUCED] > 0.5;
    setText("btn-kt-red", `reduced_motion: ${redOn ? "ON" : "OFF"}`);
    toggleClass("btn-kt-red", "ok", redOn);
    setText("v-kt-stag", t[TEL.KT_STAGGER].toFixed(2)); setVal("ctl-kt-stag", t[TEL.KT_STAGGER]);
    setText("v-kt-stiff", String(Math.round(t[TEL.KT_STIFF]))); setVal("ctl-kt-stiff", t[TEL.KT_STIFF]);
    setText("v-kt-damp", String(Math.round(t[TEL.KT_DAMP]))); setVal("ctl-kt-damp", t[TEL.KT_DAMP]);
    setText("v-kt-y1", t[TEL.KT_Y1].toFixed(2)); setVal("ctl-kt-y1", t[TEL.KT_Y1]);
    setText("v-kt-x2", t[TEL.KT_X2].toFixed(2)); setVal("ctl-kt-x2", t[TEL.KT_X2]);

    setText("v-of-spd", t[TEL.OF_SPEED].toFixed(2)); setVal("ctl-of-spd", t[TEL.OF_SPEED]);
    setText("v-of-shk", t[TEL.OF_SHAKE].toFixed(2)); setVal("ctl-of-shk", t[TEL.OF_SHAKE]);
    setText("v-of-sm", t[TEL.OF_SMOOTH].toFixed(2)); setVal("ctl-of-sm", t[TEL.OF_SMOOTH]);
    setText("v-of-hthr", t[TEL.OF_HTHR].toFixed(2)); setVal("ctl-of-hthr", t[TEL.OF_HTHR]);

    const fcOn = t[TEL.SC_FALSE] > 0.5;
    setText("btn-sc-fc", `False-Color IRE: ${fcOn ? "ON" : "OFF"}`);
    toggleClass("btn-sc-fc", "fault", fcOn);
    setText("v-sc-lift", t[TEL.SC_LIFT].toFixed(2)); setVal("ctl-sc-lift", t[TEL.SC_LIFT]);
    setText("v-sc-gam", t[TEL.SC_GAMMA].toFixed(2)); setVal("ctl-sc-gam", t[TEL.SC_GAMMA]);
    setText("v-sc-gain", t[TEL.SC_GAIN].toFixed(2)); setVal("ctl-sc-gain", t[TEL.SC_GAIN]);
    setText("v-sc-sat", t[TEL.SC_SAT].toFixed(2)); setVal("ctl-sc-sat", t[TEL.SC_SAT]);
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
    wasm.init_studio(4401);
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

  function drawComp() {
    const c = readComp();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`COMPOSITOR  ·  BLEND ${c.blendName.toUpperCase()}  ·  KEY ${c.keyedPct.toFixed(1)}%  ·  GLOW R=${c.glowRad}`, 16, 26);
    ctx.fillStyle = C.ok; ctx.font = MONO_SM;
    ctx.fillText(`chroma_thr=${c.chromaThr.toFixed(2)}   spill_supp=${c.spillSupp.toFixed(2)}   spill_delta=${c.spillDelta.toFixed(3)}   avg_luma=${c.avgLuma.toFixed(3)}   peak_glow=${c.peakGlow.toFixed(3)}`, 16, 44);

    const lx = 16, ly = 58, lw = Math.floor((W - 44) * 0.62), lh = H - ly - 32;
    ctx.fillStyle = C.face; ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(lx + 0.5, ly + 0.5, lw - 1, lh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("COMPOSITE OUTPUT PLATE (16x12 PURE BLOOD WASM BUFFER)", lx + 12, ly + 18);

    const px = lx + 12, py = ly + 28, pw = lw - 24, ph = lh - 40;
    const cw = pw / 16, ch = ph / 12;
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 16; x++) {
        ctx.fillStyle = unpackCss(c.pixels[y * 16 + x]);
        ctx.fillRect(px + x * cw, py + y * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    for (let x = 0; x <= 16; x++) { ctx.beginPath(); ctx.moveTo(px + x * cw, py); ctx.lineTo(px + x * cw, py + ph); ctx.stroke(); }
    for (let y = 0; y <= 12; y++) { ctx.beginPath(); ctx.moveTo(px, py + y * ch); ctx.lineTo(px + pw, py + y * ch); ctx.stroke(); }

    const rx = lx + lw + 12, rw = W - rx - 16, mh = Math.floor((lh - 10) * 0.6);
    ctx.fillStyle = C.face; ctx.fillRect(rx, ly, rw, mh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(rx + 0.5, ly + 0.5, rw - 1, mh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("CHROMA KEY ALPHA MATTE", rx + 12, ly + 18);
    const mx = rx + 12, my = ly + 28, mw = rw - 24, mgh = mh - 40;
    const mcw = mw / 16, mch = mgh / 12;
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 16; x++) {
        const g = Math.round(c.alpha[y * 16 + x] * 255);
        ctx.fillStyle = `rgb(${g},${g},${g})`;
        ctx.fillRect(mx + x * mcw, my + y * mch, Math.ceil(mcw), Math.ceil(mch));
      }
    }

    const sy = ly + mh + 10, sh = lh - mh - 10;
    ctx.fillStyle = C.face; ctx.fillRect(rx, sy, rw, sh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(rx + 0.5, sy + 0.5, rw - 1, sh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("BLEND PIPELINE STACK", rx + 12, sy + 18);
    const rows = [
      ["01", "CHROMA KEY", `${c.keyedPct.toFixed(1)}% removed`, C.ok],
      ["02", "SPILL CLAMP", `${(c.spillSupp * 100).toFixed(0)}% strength`, C.warn],
      ["03", `BLEND: ${c.blendName.toUpperCase()}`, `alpha ${(c.opacity * 100).toFixed(0)}%`, C.signal],
      ["04", "LUMA GLOW", `r=${c.glowRad} pk=${c.peakGlow.toFixed(2)}`, C.info],
    ];
    for (let i = 0; i < 4; i++) {
      const ry = sy + 32 + i * Math.max(22, (sh - 40) / 4);
      ctx.fillStyle = rows[i][3]; ctx.fillText(rows[i][0], rx + 12, ry + 10);
      ctx.fillStyle = C.ink; ctx.fillText(rows[i][1], rx + 36, ry + 10);
      ctx.fillStyle = C.muted; ctx.fillText(rows[i][2], rx + rw - 108, ry + 10);
    }
  }

  function drawKinetic() {
    const k = readKinetic();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`KINETIC TYPE  ·  ${k.presetName.toUpperCase()}  ·  t=${(k.progress * 100).toFixed(0)}%  ·  OVERSHOOT +${k.overshootPct.toFixed(1)}%`, 16, 26);
    ctx.fillStyle = k.reducedMotion ? C.ok : C.signal; ctx.font = MONO_SM;
    ctx.fillText(`reduced_motion=${k.reducedMotion ? "ON" : "OFF"}   stagger=${k.stagger.toFixed(2)}s   spring=(k=${k.stiffness}, c=${k.damping})   bezier=(${k.x1}, ${k.y1}, ${k.x2}, ${k.y2})`, 16, 44);

    // Glyph stage
    const x = 16, y = 58, w = W - 32, hTop = Math.floor((H - 100) * 0.56);
    ctx.fillStyle = C.face; ctx.fillRect(x, y, w, hTop);
    ctx.strokeStyle = C.rule; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, hTop - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("LIVE GLYPH TRANSFORM STAGE (12 GLYPHS · PER-GLYPH DX/DY/SCALE/ROT/ALPHA)", x + 12, y + 18);

    const baseY = y + hTop * 0.56;
    ctx.strokeStyle = "#222629";
    ctx.beginPath(); ctx.moveTo(x + 24, baseY); ctx.lineTo(x + w - 24, baseY); ctx.stroke();

    const stepX = Math.min(54, (w - 80) / 12);
    const startX = x + w * 0.5 - stepX * 5.5;
    for (let i = 0; i < 12; i++) {
      const ch = KT_TEXT[i] || " ";
      const gx = startX + i * stepX + k.dx[i] + k.track[i] * (i - 5.5) * 0.25;
      const gy = baseY + k.dy[i];
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(k.rot[i]);
      ctx.scale(k.scale[i], k.scale[i]);
      ctx.globalAlpha = Math.max(0.05, Math.min(1, k.alpha[i]));
      ctx.fillStyle = ch === "!" ? C.signal : (i < 5 ? C.ink : C.info);
      ctx.font = '600 42px "IBM Plex Sans Condensed", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    // Bottom curves: Bezier & Spring
    const by = y + hTop + 10, bh = H - by - 32;
    const cw = Math.floor((w - 12) * 0.5);
    const drawCurve = (bx, title, arr, color, maxY, minY) => {
      ctx.fillStyle = C.face; ctx.fillRect(bx, by, cw, bh);
      ctx.strokeStyle = C.rule; ctx.strokeRect(bx + 0.5, by + 0.5, cw - 1, bh - 1);
      ctx.fillStyle = C.muted; ctx.font = MONO_SM;
      ctx.fillText(title, bx + 12, by + 18);
      const gx = bx + 20, gy = by + 32, gw = cw - 40, gh = bh - 48;
      ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
      const mapY = (v) => gy + gh - ((v - minY) / (maxY - minY)) * gh;
      ctx.strokeStyle = "#2b3035";
      ctx.beginPath(); ctx.moveTo(gx, mapY(1)); ctx.lineTo(gx + gw, mapY(1)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(gx, mapY(0)); ctx.lineTo(gx + gw, mapY(0)); ctx.stroke();
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 32; i++) {
        const px = gx + (i / 31) * gw;
        const py = mapY(arr[i]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      const headX = gx + k.progress * gw;
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(headX, gy); ctx.lineTo(headX, gy + gh); ctx.stroke();
    };
    drawCurve(x, `CUBIC-BEZIER (${k.x1}, ${k.y1}, ${k.x2}, ${k.y2})`, k.curve, C.signal, 1.35, -0.2);
    drawCurve(x + cw + 12, `SPRING STEP RESPONSE (k=${k.stiffness}, c=${k.damping})`, k.spring, C.ok, 1.65, -0.1);
  }

  function drawFlow() {
    const f = readFlow();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`OPTICAL FLOW  ·  ${f.corners} CORNERS  ·  RANSAC ${f.inliers}/48 INLIERS  ·  EST (${f.estDx.toFixed(1)}, ${f.estDy.toFixed(1)})`, 16, 26);
    ctx.fillStyle = C.info; ctx.font = MONO_SM;
    ctx.fillText(`mean_mag=${f.meanMag.toFixed(2)}px   cam_ema=(${f.camX.toFixed(2)}, ${f.camY.toFixed(2)})   stab_delta=(${f.stabDx.toFixed(2)}, ${f.stabDy.toFixed(2)})`, 16, 44);

    const lx = 16, ly = 58, lw = Math.floor((W - 44) * 0.62), lh = H - ly - 32;
    ctx.fillStyle = C.face; ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(lx + 0.5, ly + 0.5, lw - 1, lh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("FRAME + BLOCK-MATCH VECTORS (OK=INLIER, AMBER=OUTLIER)", lx + 12, ly + 18);

    const px = lx + 12, py = ly + 28, pw = lw - 24, ph = lh - 40;
    const cw = pw / 16, ch = ph / 12;
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 16; x++) {
        const lum = Math.round(Math.max(0, Math.min(1, f.curr[y * 16 + x])) * 210);
        const hc = f.harris[y * 16 + x];
        const r = Math.min(255, lum + (hc >= f.harrisThr ? 95 : 0));
        ctx.fillStyle = `rgb(${r},${lum},${Math.round(lum * 1.04)})`;
        ctx.fillRect(px + x * cw, py + y * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }
    // Flow vectors on 8x6 grid
    const bw = pw / 8, bh = ph / 6;
    for (let by = 0; by < 6; by++) {
      for (let bx = 0; bx < 8; bx++) {
        const idx = by * 8 + bx;
        const cx = px + (bx + 0.5) * bw;
        const cy = py + (by + 0.5) * bh;
        const vx = f.vx[idx], vy = f.vy[idx];
        const isIn = f.inlierMask[idx] === 1;
        ctx.strokeStyle = isIn ? C.ok : C.warn;
        ctx.lineWidth = isIn ? 1.8 : 1.3;
        const ex = cx + vx * (cw * 0.65);
        const ey = cy + vy * (ch * 0.65);
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.fillStyle = isIn ? C.ok : C.signal;
        ctx.fillRect(ex - 2, ey - 2, 4, 4);
      }
    }
    ctx.lineWidth = 1;

    // Right column: Harris heatmap + RANSAC stabilizer card
    const rx = lx + lw + 12, rw = W - rx - 16, hh = Math.floor((lh - 10) * 0.55);
    ctx.fillStyle = C.face; ctx.fillRect(rx, ly, rw, hh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(rx + 0.5, ly + 0.5, rw - 1, hh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`HARRIS CORNER MAP (THR ${f.harrisThr.toFixed(2)})`, rx + 12, ly + 18);
    const hx = rx + 12, hy = ly + 28, hw = rw - 24, hgh = hh - 40;
    const hcw = hw / 16, hch = hgh / 12;
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 16; x++) {
        const rv = f.harris[y * 16 + x];
        if (rv >= f.harrisThr) ctx.fillStyle = C.signal;
        else {
          const g = Math.round(rv * 500);
          ctx.fillStyle = `rgb(${Math.min(180, g)},${Math.min(120, Math.round(g * 0.7))},${Math.min(80, Math.round(g * 0.4))})`;
        }
        ctx.fillRect(hx + x * hcw, hy + y * hch, Math.ceil(hcw), Math.ceil(hch));
      }
    }

    const sy = ly + hh + 10, sh = lh - hh - 10;
    ctx.fillStyle = C.face; ctx.fillRect(rx, sy, rw, sh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(rx + 0.5, sy + 0.5, rw - 1, sh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("RANSAC SHIFT & STABILIZER DELTA", rx + 12, sy + 18);
    const scx = rx + rw * 0.5, scy = sy + sh * 0.55;
    const rad = Math.min(rw, sh) * 0.30;
    ctx.strokeStyle = C.rule;
    ctx.beginPath(); ctx.arc(scx, scy, rad, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(scx - rad, scy); ctx.lineTo(scx + rad, scy);
    ctx.moveTo(scx, scy - rad); ctx.lineTo(scx, scy + rad);
    ctx.stroke();
    // Raw shift vector
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(scx, scy); ctx.lineTo(scx + f.estDx * rad * 0.45, scy + f.estDy * rad * 0.45); ctx.stroke();
    // Stabilized delta vector
    ctx.strokeStyle = C.ok; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(scx, scy); ctx.lineTo(scx + f.stabDx * rad * 0.45, scy + f.stabDy * rad * 0.45); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = C.signal; ctx.fillText(`RAW (${f.estDx.toFixed(1)},${f.estDy.toFixed(1)})`, rx + 12, sy + sh - 12);
    ctx.fillStyle = C.ok; ctx.fillText(`Δ (${f.stabDx.toFixed(2)},${f.stabDy.toFixed(2)})`, rx + rw - 108, sy + sh - 12);
  }

  function wheelRects() {
    const x = 16, y = 58 + Math.floor((H - 98) * 0.52) + 10;
    const w = W - 32, h = H - y - 32;
    const ww = Math.floor((w - 12) * 0.55);
    const cell = ww / 3;
    const r = Math.min(cell * 0.34, (h - 52) * 0.42);
    return [0, 1, 2].map((i) => ({ cx: x + cell * (i + 0.5), cy: y + h * 0.56, r, boxX: x, boxY: y, boxW: ww, boxH: h }));
  }

  function drawScopes() {
    const s = readScopes();
    const legalOk = s.overCount === 0 && s.underCount === 0 && s.chromaIllegal === 0;
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`VIDEO SCOPES  ·  ${s.falseColor ? "FALSE-COLOR IRE" : "GRADED PLATE"}  ·  LEGAL ${s.legalPct.toFixed(1)}%  ·  AVG ${s.avgIre.toFixed(1)} IRE`, 16, 26);
    ctx.fillStyle = legalOk ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(`under=${s.underCount}   over=${s.overCount}   chroma_illegal=${s.chromaIllegal}   min=${s.minIre.toFixed(0)}IRE   max=${s.maxIre.toFixed(0)}IRE`, 16, 44);

    // Top row: Graded plate + Luma Waveform + RGB Parade
    const x = 16, y = 58, w = W - 32, th = Math.floor((H - 98) * 0.52);
    const pw = Math.floor((w - 20) * 0.36);
    const wfw = Math.floor((w - 20) * 0.32);
    const parw = w - 20 - pw - wfw;

    // Graded / false-color plate
    ctx.fillStyle = C.face; ctx.fillRect(x, y, pw, th);
    ctx.strokeStyle = C.rule; ctx.strokeRect(x + 0.5, y + 0.5, pw - 1, th - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(s.falseColor ? "FALSE-COLOR IRE MONITOR" : "GRADED OUTPUT PLATE", x + 10, y + 17);
    const gx = x + 10, gy = y + 26, gw = pw - 20, gh = th - 36;
    const cw = gw / 16, ch = gh / 12;
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 16; c++) {
        ctx.fillStyle = unpackCss(s.pixels[r * 16 + c]);
        ctx.fillRect(gx + c * cw, gy + r * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }

    // Luma waveform
    const wx = x + pw + 10;
    ctx.fillStyle = C.face; ctx.fillRect(wx, y, wfw, th);
    ctx.strokeStyle = C.rule; ctx.strokeRect(wx + 0.5, y + 0.5, wfw - 1, th - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("LUMA WAVEFORM (0..100 IRE)", wx + 10, y + 17);
    const wgx = wx + 10, wgy = y + 26, wgw = wfw - 20, wgh = th - 36;
    ctx.fillStyle = C.bed; ctx.fillRect(wgx, wgy, wgw, wgh);
    const wcw = wgw / 16, wch = wgh / 16;
    for (let r = 0; r < 16; r++) {
      for (let c = 0; c < 16; c++) {
        const cnt = s.waveform[r * 16 + c];
        if (cnt > 0) {
          const a = Math.min(1, 0.25 + cnt * 0.28);
          ctx.fillStyle = r >= 15 ? `rgba(255,129,118,${a})` : `rgba(155,216,178,${a})`;
          ctx.fillRect(wgx + c * wcw, wgy + (15 - r) * wch, Math.max(2, wcw - 1), Math.max(2, wch - 1));
        }
      }
    }

    // RGB Parade
    const rx = wx + wfw + 10;
    ctx.fillStyle = C.face; ctx.fillRect(rx, y, parw, th);
    ctx.strokeStyle = C.rule; ctx.strokeRect(rx + 0.5, y + 0.5, parw - 1, th - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("RGB PARADE", rx + 10, y + 17);
    const rgx = rx + 10, rgy = y + 26, rgw = parw - 20, rgh = th - 36;
    ctx.fillStyle = C.bed; ctx.fillRect(rgx, rgy, rgw, rgh);
    const segW = rgw / 3;
    const drawPar = (arr, col, ox) => {
      const pcw = (segW - 4) / 16, pch = rgh / 12;
      for (let r = 0; r < 12; r++) {
        for (let c = 0; c < 16; c++) {
          const cnt = arr[r * 16 + c];
          if (cnt > 0) {
            ctx.fillStyle = col;
            ctx.globalAlpha = Math.min(1, 0.28 + cnt * 0.3);
            ctx.fillRect(rgx + ox + c * pcw, rgy + (11 - r) * pch, Math.max(1.5, pcw), Math.max(2, pch));
          }
        }
      }
      ctx.globalAlpha = 1;
    };
    drawPar(s.paradeR, "#ff8176", 0);
    drawPar(s.paradeG, "#9bd8b2", segW);
    drawPar(s.paradeB, "#9ccbdb", segW * 2);

    // Bottom row: Lift/Gamma/Gain wheels + CbCr Vectorscope
    const ws = wheelRects();
    const b = ws[0];
    ctx.fillStyle = C.face; ctx.fillRect(b.boxX, b.boxY, b.boxW, b.boxH);
    ctx.strokeStyle = C.rule; ctx.strokeRect(b.boxX + 0.5, b.boxY + 0.5, b.boxW - 1, b.boxH - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("LIFT / GAMMA / GAIN COLOR WHEELS (DRAG TO TINT)", b.boxX + 12, b.boxY + 18);
    const wInfo = [
      ["LIFT", s.liftX / 0.3, s.liftY / 0.3, s.lift.toFixed(2)],
      ["GAMMA", s.gammaX / 0.45, s.gammaY / 0.45, s.gamma.toFixed(2)],
      ["GAIN", s.gainX / 0.35, s.gainY / 0.35, s.gain.toFixed(2)],
    ];
    for (let i = 0; i < 3; i++) {
      const w0 = ws[i];
      ctx.fillStyle = C.bed;
      ctx.beginPath(); ctx.arc(w0.cx, w0.cy, w0.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = C.edge; ctx.stroke();
      ctx.strokeStyle = "#222629";
      ctx.beginPath();
      ctx.moveTo(w0.cx - w0.r, w0.cy); ctx.lineTo(w0.cx + w0.r, w0.cy);
      ctx.moveTo(w0.cx, w0.cy - w0.r); ctx.lineTo(w0.cx, w0.cy + w0.r);
      ctx.stroke();
      const px0 = w0.cx + wInfo[i][1] * (w0.r * 0.78);
      const py0 = w0.cy - wInfo[i][2] * (w0.r * 0.78);
      ctx.strokeStyle = C.signal;
      ctx.beginPath(); ctx.moveTo(w0.cx, w0.cy); ctx.lineTo(px0, py0); ctx.stroke();
      ctx.fillStyle = C.ink;
      ctx.fillRect(px0 - 4, py0 - 4, 8, 8);
      ctx.fillStyle = C.muted; ctx.font = MONO_SM; ctx.textAlign = "center";
      ctx.fillText(`${wInfo[i][0]} ${wInfo[i][3]}`, w0.cx, w0.cy + w0.r + 16);
    }
    ctx.textAlign = "left";

    // CbCr Vectorscope
    const vx = b.boxX + b.boxW + 12, vw = w - b.boxW - 12, vy = b.boxY, vh = b.boxH;
    ctx.fillStyle = C.face; ctx.fillRect(vx, vy, vw, vh);
    ctx.strokeStyle = s.chromaIllegal > 0 ? C.warn : C.rule;
    ctx.strokeRect(vx + 0.5, vy + 0.5, vw - 1, vh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`CbCr VECTORSCOPE  ·  SAT ${s.sat.toFixed(2)}`, vx + 12, vy + 18);
    const vcx = vx + vw * 0.5, vcy = vy + vh * 0.55;
    const vr = Math.min(vw, vh) * 0.34;
    ctx.strokeStyle = "#262b2f";
    ctx.beginPath(); ctx.arc(vcx, vcy, vr, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#3a4046";
    ctx.beginPath(); ctx.arc(vcx, vcy, vr * 0.72, 0, Math.PI * 2); ctx.stroke();
    for (let r = 0; r < 16; r++) {
      for (let c = 0; c < 16; c++) {
        const cnt = s.vectorscope[r * 16 + c];
        if (cnt > 0) {
          const dx = ((c / 15) - 0.5) * 2 * vr;
          const dy = ((r / 15) - 0.5) * 2 * vr;
          const d = Math.hypot(dx, dy);
          ctx.fillStyle = d > vr * 0.72 ? C.fault : C.signal;
          ctx.globalAlpha = Math.min(1, 0.3 + cnt * 0.28);
          ctx.fillRect(vcx + dx - 3, vcy + dy - 3, 6, 6);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = legalOk ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(legalOk ? "REC.709 LEGAL PASS" : `WARN: ${s.overCount} OVER / ${s.chromaIllegal} CHROMA`, vx + 12, vy + vh - 10);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawComp();
    else if (mode === 1) drawKinetic();
    else if (mode === 2) drawFlow();
    else drawScopes();
    ctx.font = MONO_SM;
    ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   hash=${hex32(wasm.get_hash())}   imports=${importCount}`, 16, H - 10);
  }

  function updateWheelFromEvent(e) {
    if (!wasm || !stage || dragWheel < 0) return;
    const rect = stage.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const w0 = wheelRects()[dragWheel];
    const nx = Math.max(-1, Math.min(1, (x - w0.cx) / (w0.r * 0.78)));
    const ny = Math.max(-1, Math.min(1, -(y - w0.cy) / (w0.r * 0.78)));
    if (dragWheel === 0) { setParam("sc_lift_x", nx * 0.3); setParam("sc_lift_y", ny * 0.3); }
    else if (dragWheel === 1) { setParam("sc_gamma_x", nx * 0.45); setParam("sc_gamma_y", ny * 0.45); }
    else { setParam("sc_gain_x", nx * 0.35); setParam("sc_gain_y", ny * 0.35); }
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    window.addEventListener("resize", resize);
    for (let i = 0; i < 4; i++) $(`mode-${i}`).addEventListener("click", () => dispatch("mode", i));
    $("btn-run").addEventListener("click", () => dispatch("toggle_run"));
    $("btn-step").addEventListener("click", () => dispatch("step", 0.04));
    $("btn-reset").addEventListener("click", () => dispatch("reset"));

    const bind = (id, key) => $(id).addEventListener("input", (e) => setParam(key, Number(e.target.value)));
    for (let i = 0; i < 7; i++) $(`btn-b${i}`).addEventListener("click", () => dispatch("blend", i));
    bind("ctl-c-key", "chroma_thr"); bind("ctl-c-spill", "spill_supp");
    bind("ctl-c-glow", "glow_rad"); bind("ctl-c-op", "opacity");

    for (let i = 0; i < 6; i++) $(`btn-kt${i}`).addEventListener("click", () => dispatch("kt_preset", i));
    $("btn-kt-red").addEventListener("click", () => dispatch("reduced_motion"));
    bind("ctl-kt-stag", "kt_stagger"); bind("ctl-kt-stiff", "kt_stiff");
    bind("ctl-kt-damp", "kt_damp"); bind("ctl-kt-y1", "kt_y1"); bind("ctl-kt-x2", "kt_x2");

    bind("ctl-of-spd", "of_speed"); bind("ctl-of-shk", "of_shake");
    bind("ctl-of-sm", "of_smooth"); bind("ctl-of-hthr", "of_hthr");

    $("btn-sc-fc").addEventListener("click", () => dispatch("false_color"));
    $("btn-sc-rst").addEventListener("click", () => dispatch("reset_grade"));
    bind("ctl-sc-lift", "sc_lift"); bind("ctl-sc-gam", "sc_gamma");
    bind("ctl-sc-gain", "sc_gain"); bind("ctl-sc-sat", "sc_sat");

    stage.addEventListener("pointerdown", (e) => {
      if (wasm && wasm.get_mode() === 3) {
        const rect = stage.getBoundingClientRect();
        const x = e.clientX - rect.left, y = e.clientY - rect.top;
        const ws = wheelRects();
        for (let i = 0; i < 3; i++) {
          if (Math.hypot(x - ws[i].cx, y - ws[i].cy) <= ws[i].r * 1.1) {
            dragWheel = i;
            updateWheelFromEvent(e);
            break;
          }
        }
      }
    });
    window.addEventListener("pointermove", updateWheelFromEvent);
    window.addEventListener("pointerup", () => { dragWheel = -1; });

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
      const resp = await fetch("motion_comp_studio.wasm");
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
