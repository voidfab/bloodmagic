(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["nurbs", "vector", "sketch", "mesh"];
  const MODE_TITLES = ["NURBS Surf", "Vector Path", "Sketch CAD", "Mesh IO"];
  const N_SHAPES = ["Dome", "Saddle"];
  const N_SHADES = ["Zebra", "Gaussian K", "Matte"];
  const V_BOOLS = ["Union", "Intersect", "Difference", "Xor"];
  const V_JOINS = ["Miter", "Bevel", "Round"];
  const S_PRESETS = ["Bracket", "Triangle"];
  const M_FMTS = ["OBJ", "STL-bin", "STL-ASCII", "PLY", "SVG"];
  const M_SOLIDS = ["Box", "Octahedron"];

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
    n_shape: 0, shape: 0,
    n_shade: 1, shade: 1,
    n_yaw: 2, yaw: 2,
    n_pitch: 3, pitch: 3,
    n_dens: 4, dens: 4, density: 4,
    n_weight: 5, weight: 5,
    v_bool: 6, bool_op: 6,
    v_offset: 7, offset: 7,
    v_join: 8, join: 8,
    v_shift_x: 9, shift_x: 9,
    s_preset: 10, sketch_preset: 10,
    s_dist: 11, dist: 11, distance: 11,
    s_rad: 12, radius: 12, rad: 12,
    s_iters: 13, iters: 13,
    m_fmt: 14, format: 14,
    m_solid: 15, solid: 15,
    m_scale: 16, scale: 16,
    m_audit_fail: 17, audit_fail: 17,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    N_SHAPE: 4, N_SHADE: 5, N_YAW: 6, N_PITCH: 7, N_DENS: 8, N_WEIGHT: 9,
    N_VERTS: 10, N_TRIS: 11, N_K_MIN: 12, N_K_MAX: 13, N_K_AVG: 14, N_AREA: 15,
    V_BOOL: 16, V_OFFSET: 17, V_JOIN: 18, V_SHIFT_X: 19,
    V_AREA_BOOL: 20, V_AREA_OFF: 21, V_PERIM_OFF: 22, V_JOIN_VERTS: 23, V_AREA_A: 24, V_AREA_B: 25,
    S_PRESET: 28, S_DIST: 29, S_RAD: 30, S_ITERS: 31, S_SOLVED_IT: 32, S_DOF: 33, S_RES: 34, S_CONV: 35,
    M_FMT: 36, M_SOLID: 37, M_SCALE: 38, M_AUDIT_FAIL: 39,
    M_VERTS: 40, M_TRIS: 41, M_EDGES: 42, M_VOL: 43, M_AREA: 44, M_FMT_BYTES: 45, M_GUARD_OK: 46, M_EULER: 47,
    MCP_CMDS: 48, MCP_CODE: 49, MCP_OP: 50, CLICKS: 51,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across all 4 CAD/NURBS engines.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (nurbs|vector|sketch|mesh or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "toggle_audit_fail", description: "Toggle overflow-guard stress audit (100M triangles vs safe manifold).", inputSchema: { type: "object", properties: {} } },
    { name: "step", description: "Advance NURBS turntable orbit by dt seconds.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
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
  let dragStart = null;

  const MONO_SM = '10px "JetBrains Mono", ui-monospace, monospace';
  const DISPLAY = '600 13px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif';

  function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 56); }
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

  function readNurbs() {
    const t = tel();
    const shape = Math.round(t[TEL.N_SHAPE]);
    const shade = Math.round(t[TEL.N_SHADE]);
    const dens = Math.round(t[TEL.N_DENS]);
    const n = dens * dens;
    return {
      shape, shapeName: N_SHAPES[shape] || "Dome",
      shade, shadeName: N_SHADES[shade] || "Zebra",
      yaw: +t[TEL.N_YAW].toFixed(3),
      pitch: +t[TEL.N_PITCH].toFixed(3),
      dens,
      weight: +t[TEL.N_WEIGHT].toFixed(2),
      verts: Math.round(t[TEL.N_VERTS]),
      tris: Math.round(t[TEL.N_TRIS]),
      kMin: +t[TEL.N_K_MIN].toFixed(3),
      kMax: +t[TEL.N_K_MAX].toFixed(3),
      kAvg: +t[TEL.N_K_AVG].toFixed(3),
      area: +t[TEL.N_AREA].toFixed(3),
      px: Array.from(new Float32Array(memory.buffer, wasm.get_n_px_ptr(), n)),
      py: Array.from(new Float32Array(memory.buffer, wasm.get_n_py_ptr(), n)),
      pz: Array.from(new Float32Array(memory.buffer, wasm.get_n_pz_ptr(), n)),
      k: Array.from(new Float32Array(memory.buffer, wasm.get_n_k_ptr(), n)),
      colors: Array.from(new Uint32Array(memory.buffer, wasm.get_n_shade_ptr(), n)),
    };
  }

  function readVector() {
    const t = tel();
    const boolOp = Math.round(t[TEL.V_BOOL]);
    const join = Math.round(t[TEL.V_JOIN]);
    const jv = Math.round(t[TEL.V_JOIN_VERTS]);
    return {
      boolOp, boolName: V_BOOLS[boolOp] || "Union",
      offset: +t[TEL.V_OFFSET].toFixed(2),
      join, joinName: V_JOINS[join] || "Miter",
      shiftX: +t[TEL.V_SHIFT_X].toFixed(2),
      areaBool: +t[TEL.V_AREA_BOOL].toFixed(3),
      areaOffset: +t[TEL.V_AREA_OFF].toFixed(3),
      perimOffset: +t[TEL.V_PERIM_OFF].toFixed(3),
      joinVerts: jv,
      areaA: +t[TEL.V_AREA_A].toFixed(3),
      areaB: +t[TEL.V_AREA_B].toFixed(3),
      ax: Array.from(new Float32Array(memory.buffer, wasm.get_v_ax_ptr(), 8)),
      ay: Array.from(new Float32Array(memory.buffer, wasm.get_v_ay_ptr(), 8)),
      bx: Array.from(new Float32Array(memory.buffer, wasm.get_v_bx_ptr(), 8)),
      by: Array.from(new Float32Array(memory.buffer, wasm.get_v_by_ptr(), 8)),
      ox: Array.from(new Float32Array(memory.buffer, wasm.get_v_ox_ptr(), jv)),
      oy: Array.from(new Float32Array(memory.buffer, wasm.get_v_oy_ptr(), jv)),
      mask: Array.from(new Uint8Array(memory.buffer, wasm.get_v_mask_ptr(), 1024)),
    };
  }

  function readSketch() {
    const t = tel();
    const preset = Math.round(t[TEL.S_PRESET]);
    return {
      preset, presetName: S_PRESETS[preset] || "Bracket",
      dist: +t[TEL.S_DIST].toFixed(2),
      rad: +t[TEL.S_RAD].toFixed(2),
      maxIters: Math.round(t[TEL.S_ITERS]),
      solvedIters: Math.round(t[TEL.S_SOLVED_IT]),
      dof: Math.round(t[TEL.S_DOF]),
      residual: +t[TEL.S_RES].toFixed(6),
      converged: t[TEL.S_CONV] > 0.5,
      px: Array.from(new Float32Array(memory.buffer, wasm.get_s_px_ptr(), 4)),
      py: Array.from(new Float32Array(memory.buffer, wasm.get_s_py_ptr(), 4)),
      hist: Array.from(new Float32Array(memory.buffer, wasm.get_s_hist_ptr(), 16)),
    };
  }

  function readMesh() {
    const t = tel();
    const fmt = Math.round(t[TEL.M_FMT]);
    const solid = Math.round(t[TEL.M_SOLID]);
    const nv = Math.round(t[TEL.M_VERTS]);
    const nf = Math.round(t[TEL.M_TRIS]);
    return {
      fmt, fmtName: M_FMTS[fmt] || "OBJ",
      solid, solidName: M_SOLIDS[solid] || "Box",
      scale: +t[TEL.M_SCALE].toFixed(2),
      auditFail: t[TEL.M_AUDIT_FAIL] > 0.5,
      verts: nv,
      tris: nf,
      edges: Math.round(t[TEL.M_EDGES]),
      volume: +t[TEL.M_VOL].toFixed(4),
      area: +t[TEL.M_AREA].toFixed(4),
      fmtBytes: Math.round(t[TEL.M_FMT_BYTES]),
      guardOk: t[TEL.M_GUARD_OK] > 0.5,
      euler: Math.round(t[TEL.M_EULER]),
      allBytes: Array.from(new Uint32Array(memory.buffer, wasm.get_m_bytes_ptr(), 5)),
      vx: Array.from(new Float32Array(memory.buffer, wasm.get_m_vx_ptr(), nv)),
      vy: Array.from(new Float32Array(memory.buffer, wasm.get_m_vy_ptr(), nv)),
      vz: Array.from(new Float32Array(memory.buffer, wasm.get_m_vz_ptr(), nv)),
      f0: Array.from(new Uint32Array(memory.buffer, wasm.get_m_f0_ptr(), nf)),
      f1: Array.from(new Uint32Array(memory.buffer, wasm.get_m_f1_ptr(), nf)),
      f2: Array.from(new Uint32Array(memory.buffer, wasm.get_m_f2_ptr(), nf)),
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "nurbs",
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
      nurbs: readNurbs(),
      vector: readVector(),
      sketch: readSketch(),
      mesh: readMesh(),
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
    else if (action === "reset") wasm.init_studio(4501);
    else if (action === "n_shape") wasm.set_param(0, Number(payload) || 0);
    else if (action === "n_shade") wasm.set_param(1, Number(payload) || 0);
    else if (action === "v_bool") wasm.set_param(6, Number(payload) || 0);
    else if (action === "v_join") wasm.set_param(8, Number(payload) || 0);
    else if (action === "s_preset") wasm.set_param(10, Number(payload) || 0);
    else if (action === "m_fmt") wasm.set_param(14, Number(payload) || 0);
    else if (action === "m_solid") wasm.set_param(15, Number(payload) || 0);
    else if (action === "audit_fail") wasm.toggle_audit_fail();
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "cad_nurbs_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "toggle_audit_fail") {
        wasm.toggle_audit_fail();
        result = { content: [{ type: "text", text: JSON.stringify(readMesh()) }] };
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

    const ns = Math.round(t[TEL.N_SHAPE]);
    const nd = Math.round(t[TEL.N_SHADE]);
    setText("k0-v", `${N_SHAPES[ns]} / K=${t[TEL.N_K_AVG].toFixed(2)}`);
    const vb = Math.round(t[TEL.V_BOOL]);
    const vj = Math.round(t[TEL.V_JOIN]);
    setText("k1-v", `${V_BOOLS[vb]} / ${t[TEL.V_AREA_BOOL].toFixed(3)}`);
    const sp = Math.round(t[TEL.S_PRESET]);
    setText("k2-v", `${Math.round(t[TEL.S_SOLVED_IT])} it / DOF=${Math.round(t[TEL.S_DOF])}`);
    const mf = Math.round(t[TEL.M_FMT]);
    const ms = Math.round(t[TEL.M_SOLID]);
    const guardOk = t[TEL.M_GUARD_OK] > 0.5;
    setText("k3-v", `${M_FMTS[mf]} / ${guardOk ? "PASS" : "TRIP"}`);

    for (let i = 0; i < 2; i++) toggleClass(`btn-nsh${i}`, "active", i === ns);
    for (let i = 0; i < 3; i++) toggleClass(`btn-nsd${i}`, "active", i === nd);
    const wy = ((t[TEL.N_YAW] + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    setText("v-n-yaw", wy.toFixed(2)); setVal("ctl-n-yaw", wy.toFixed(2));
    setText("v-n-pitch", t[TEL.N_PITCH].toFixed(2)); setVal("ctl-n-pitch", t[TEL.N_PITCH]);
    setText("v-n-dens", String(Math.round(t[TEL.N_DENS]))); setVal("ctl-n-dens", t[TEL.N_DENS]);
    setText("v-n-wt", t[TEL.N_WEIGHT].toFixed(2)); setVal("ctl-n-wt", t[TEL.N_WEIGHT]);

    for (let i = 0; i < 4; i++) toggleClass(`btn-vb${i}`, "active", i === vb);
    for (let i = 0; i < 3; i++) toggleClass(`btn-vj${i}`, "active", i === vj);
    setText("v-v-off", t[TEL.V_OFFSET].toFixed(2)); setVal("ctl-v-off", t[TEL.V_OFFSET]);
    setText("v-v-sx", t[TEL.V_SHIFT_X].toFixed(2)); setVal("ctl-v-sx", t[TEL.V_SHIFT_X]);

    for (let i = 0; i < 2; i++) toggleClass(`btn-sp${i}`, "active", i === sp);
    setText("v-s-dist", t[TEL.S_DIST].toFixed(2)); setVal("ctl-s-dist", t[TEL.S_DIST]);
    setText("v-s-rad", t[TEL.S_RAD].toFixed(2)); setVal("ctl-s-rad", t[TEL.S_RAD]);
    setText("v-s-it", String(Math.round(t[TEL.S_ITERS]))); setVal("ctl-s-it", t[TEL.S_ITERS]);

    for (let i = 0; i < 5; i++) toggleClass(`btn-mf${i}`, "active", i === mf);
    for (let i = 0; i < 2; i++) toggleClass(`btn-ms${i}`, "active", i === ms);
    const failOn = t[TEL.M_AUDIT_FAIL] > 0.5;
    setText("btn-m-aud", `Audit: ${failOn ? "OVERFLOW" : "SAFE"}`);
    toggleClass("btn-m-aud", "ok", !failOn);
    toggleClass("btn-m-aud", "fault", failOn);
    setText("v-m-sc", t[TEL.M_SCALE].toFixed(2)); setVal("ctl-m-sc", t[TEL.M_SCALE]);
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
    wasm.init_studio(4501);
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

  function drawNurbs() {
    const n = readNurbs();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`NURBS SURFACE  ·  ${n.shapeName.toUpperCase()}  ·  ${n.shadeName.toUpperCase()}  ·  ${n.dens}x${n.dens} (${n.tris} TRIS)`, 16, 26);
    ctx.fillStyle = C.info; ctx.font = MONO_SM;
    ctx.fillText(`K_avg=${n.kAvg.toFixed(3)}   K_min=${n.kMin.toFixed(3)}   K_max=${n.kMax.toFixed(3)}   area=${n.area.toFixed(3)}   w=${n.weight.toFixed(2)}`, 16, 44);

    const vx = 16, vy = 58, vw = W - 32, vh = H - vy - 32;
    ctx.fillStyle = C.face; ctx.fillRect(vx, vy, vw, vh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(vx + 0.5, vy + 0.5, vw - 1, vh - 1);

    const cx = vx + vw * 0.5, cy = vy + vh * 0.52;
    const sc = Math.min(vw, vh) * 0.37;
    const d = n.dens;
    const quads = [];
    for (let r = 0; r < d - 1; r++) {
      for (let c = 0; c < d - 1; c++) {
        const i0 = r * d + c, i1 = i0 + 1, i2 = i0 + d + 1, i3 = i0 + d;
        const avgZ = (n.pz[i0] + n.pz[i1] + n.pz[i2] + n.pz[i3]) * 0.25;
        quads.push({ i0, i1, i2, i3, z: avgZ, col: n.colors[i0] });
      }
    }
    quads.sort((a, b) => a.z - b.z);
    for (let q = 0; q < quads.length; q++) {
      const f = quads[q];
      ctx.fillStyle = unpackCss(f.col);
      ctx.strokeStyle = n.shade === 0 ? "rgba(255,113,61,0.16)" : "rgba(5,6,7,0.45)";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(cx + n.px[f.i0] * sc, cy - n.py[f.i0] * sc);
      ctx.lineTo(cx + n.px[f.i1] * sc, cy - n.py[f.i1] * sc);
      ctx.lineTo(cx + n.px[f.i2] * sc, cy - n.py[f.i2] * sc);
      ctx.lineTo(cx + n.px[f.i3] * sc, cy - n.py[f.i3] * sc);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`YAW ${n.yaw.toFixed(2)}  PITCH ${n.pitch.toFixed(2)}  VERTS ${n.verts}  DRAG TO ORBIT`, vx + 12, vy + vh - 12);
    if (n.shade === 1) {
      ctx.fillStyle = C.info; ctx.fillText("K<0 HYPERBOLIC", vx + vw - 220, vy + 20);
      ctx.fillStyle = C.signal; ctx.fillText("K>0 ELLIPTIC", vx + vw - 104, vy + 20);
    }
  }

  function drawVector() {
    const v = readVector();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`VECTOR PATH  ·  ${v.boolName.toUpperCase()}  ·  JOIN ${v.joinName.toUpperCase()}  ·  OFF ${v.offset.toFixed(2)}`, 16, 26);
    ctx.fillStyle = C.ok; ctx.font = MONO_SM;
    ctx.fillText(`area_bool=${v.areaBool.toFixed(3)}   area_A=${v.areaA.toFixed(3)}   area_B=${v.areaB.toFixed(3)}   area_off=${v.areaOffset.toFixed(3)}   perim_off=${v.perimOffset.toFixed(3)}   join_verts=${v.joinVerts}`, 16, 44);

    const lx = 16, ly = 58, lw = Math.floor((W - 44) * 0.64), lh = H - ly - 32;
    ctx.fillStyle = C.face; ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(lx + 0.5, ly + 0.5, lw - 1, lh - 1);

    const cx = lx + lw * 0.5, cy = ly + lh * 0.5;
    const sc = Math.min(lw, lh) * 0.39;
    const toX = (x) => cx + x * sc;
    const toY = (y) => cy - y * sc;

    // 32x32 Boolean occupancy mask
    const cellW = (2.4 / 32) * sc;
    for (let gy = 0; gy < 32; gy++) {
      for (let gx = 0; gx < 32; gx++) {
        const code = v.mask[gy * 32 + gx];
        if (code & 4) {
          ctx.fillStyle = "rgba(255,113,61,0.38)";
          const wx = -1.2 + (gx / 32) * 2.4;
          const wy = -1.2 + ((gy + 1) / 32) * 2.4;
          ctx.fillRect(toX(wx), toY(wy), Math.ceil(cellW), Math.ceil(cellW));
        }
      }
    }

    const strokePoly = (xs, ys, col, lw0, dash) => {
      if (xs.length < 2) return;
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = lw0;
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      for (let i = 0; i < xs.length; i++) {
        if (i === 0) ctx.moveTo(toX(xs[i]), toY(ys[i]));
        else ctx.lineTo(toX(xs[i]), toY(ys[i]));
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    };
    strokePoly(v.ax, v.ay, C.ink, 1.8, null);
    strokePoly(v.bx, v.by, C.info, 1.8, [6, 4]);
    strokePoly(v.ox, v.oy, C.signal, 2.0, null);
    for (let i = 0; i < v.ox.length; i++) {
      ctx.fillStyle = C.warn;
      ctx.fillRect(toX(v.ox[i]) - 2, toY(v.oy[i]) - 2, 4, 4);
    }

    // Right inspector panel
    const rx = lx + lw + 12, rw = W - rx - 16;
    ctx.fillStyle = C.face; ctx.fillRect(rx, ly, rw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(rx + 0.5, ly + 0.5, rw - 1, lh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("EXACT GEOMETRY AUDIT", rx + 12, ly + 22);
    const rows = [
      ["OP", v.boolName.toUpperCase(), C.signal],
      ["JOIN STYLE", v.joinName.toUpperCase(), C.warn],
      ["OFFSET", `${v.offset.toFixed(2)} u`, C.ink],
      ["AREA BOOL", v.areaBool.toFixed(4), C.ok],
      ["AREA A", v.areaA.toFixed(4), C.ink],
      ["AREA B", v.areaB.toFixed(4), C.info],
      ["AREA OFFSET", v.areaOffset.toFixed(4), C.signal],
      ["PERIMETER", v.perimOffset.toFixed(4), C.sec],
      ["JOIN VERTS", String(v.joinVerts), C.warn],
    ];
    for (let i = 0; i < rows.length; i++) {
      const ry = ly + 52 + i * 32;
      ctx.fillStyle = C.muted; ctx.fillText(rows[i][0], rx + 12, ry);
      ctx.fillStyle = rows[i][2]; ctx.fillText(rows[i][1], rx + rw - 92, ry);
      ctx.strokeStyle = "#1b1e21";
      ctx.beginPath(); ctx.moveTo(rx + 12, ry + 10); ctx.lineTo(rx + rw - 12, ry + 10); ctx.stroke();
    }
  }

  function drawSketch() {
    const s = readSketch();
    const ok = s.converged;
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`SKETCH CAD  ·  ${s.presetName.toUpperCase()}  ·  ${s.solvedIters}/${s.maxIters} ITERS  ·  DOF=${s.dof}`, 16, 26);
    ctx.fillStyle = ok ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(`residual=${s.residual.toFixed(6)}   L=${s.dist.toFixed(2)}   R=${s.rad.toFixed(2)}   status=${ok ? "CONVERGED" : "UNCONVERGED"}`, 16, 44);

    const lx = 16, ly = 58, lw = Math.floor((W - 44) * 0.62), lh = H - ly - 32;
    ctx.fillStyle = C.face; ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(lx + 0.5, ly + 0.5, lw - 1, lh - 1);

    const cx = lx + lw * 0.5, cy = ly + lh * 0.54;
    const sc = Math.min(lw, lh) * 0.62;
    const tx = (x) => cx + x * sc;
    const ty = (y) => cy - y * sc;

    // Reference axes
    ctx.strokeStyle = "#1e2226";
    ctx.beginPath();
    ctx.moveTo(lx + 16, ty(s.py[0])); ctx.lineTo(lx + lw - 16, ty(s.py[0]));
    ctx.moveTo(tx(s.px[0]), ly + 16); ctx.lineTo(tx(s.px[0]), ly + lh - 16);
    ctx.stroke();

    // Solved segments
    ctx.strokeStyle = ok ? C.signal : C.warn;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx(s.px[0]), ty(s.py[0]));
    ctx.lineTo(tx(s.px[1]), ty(s.py[1]));
    ctx.lineTo(tx(s.px[2]), ty(s.py[2]));
    if (s.preset === 0) {
      ctx.lineTo(tx(s.px[3]), ty(s.py[3]));
      ctx.closePath();
    } else {
      ctx.closePath();
    }
    ctx.stroke();
    ctx.lineWidth = 1;

    // Points & labels
    const names = s.preset === 0 ? ["P0 (FIX)", "P1", "P2", "P3"] : ["P0 (FIX)", "P1", "P2", "MID"];
    const pts = s.preset === 0 ? 4 : 3;
    for (let i = 0; i < pts; i++) {
      const px = tx(s.px[i]), py = ty(s.py[i]);
      ctx.fillStyle = i === 0 ? C.ok : C.ink;
      ctx.fillRect(px - 5, py - 5, 10, 10);
      ctx.fillStyle = C.sec; ctx.font = MONO_SM;
      ctx.fillText(`${names[i]} (${s.px[i].toFixed(2)},${s.py[i].toFixed(2)})`, px + 8, py - 8);
    }

    // Dimension callouts
    ctx.fillStyle = C.info;
    ctx.fillText(`L=${s.dist.toFixed(2)}`, (tx(s.px[0]) + tx(s.px[1])) * 0.5 - 18, ty(s.py[0]) + 18);
    ctx.fillText(`R=${s.rad.toFixed(2)}`, tx(s.px[1]) + 10, (ty(s.py[1]) + ty(s.py[2])) * 0.5);

    // Right: Gauss-Newton residual convergence plot
    const rx = lx + lw + 12, rw = W - rx - 16;
    ctx.fillStyle = C.face; ctx.fillRect(rx, ly, rw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(rx + 0.5, ly + 0.5, rw - 1, lh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("GAUSS-NEWTON CONVERGENCE (LOG10 ||r||)", rx + 12, ly + 22);

    const gx = rx + 24, gy = ly + 40, gw = rw - 42, gh = lh - 108;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "#262a2e";
    for (let k = 0; k <= 4; k++) {
      const yy = gy + (k / 4) * gh;
      ctx.beginPath(); ctx.moveTo(gx, yy); ctx.lineTo(gx + gw, yy); ctx.stroke();
    }
    const cnt = Math.max(1, s.solvedIters);
    ctx.strokeStyle = ok ? C.ok : C.signal;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < cnt; i++) {
      const lv = Math.max(-5, Math.min(0.5, Math.log10(Math.max(1e-6, s.hist[i]))));
      const px = gx + (cnt === 1 ? gw * 0.5 : (i / (cnt - 1)) * gw);
      const py = gy + ((0.5 - lv) / 5.5) * gh;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.lineWidth = 1;
    for (let i = 0; i < cnt; i++) {
      const lv = Math.max(-5, Math.min(0.5, Math.log10(Math.max(1e-6, s.hist[i]))));
      const px = gx + (cnt === 1 ? gw * 0.5 : (i / (cnt - 1)) * gw);
      const py = gy + ((0.5 - lv) / 5.5) * gh;
      ctx.fillStyle = C.ink;
      ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
    }
    ctx.fillStyle = ok ? C.ok : C.warn;
    ctx.fillText(`DOF=${s.dof}   ITERS=${s.solvedIters}   ||r||=${s.residual.toFixed(6)}`, rx + 12, ly + lh - 18);
  }

  function drawMesh() {
    const m = readMesh();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`MESH IO  ·  ${m.solidName.toUpperCase()}  ·  ${m.fmtName}  ·  ${m.fmtBytes} BYTES`, 16, 26);
    ctx.fillStyle = m.guardOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`V=${m.verts}   E=${m.edges}   F=${m.tris}   Euler=${m.euler}   vol=${m.volume.toFixed(4)}   area=${m.area.toFixed(4)}   guard=${m.guardOk ? "PASS" : "OVERFLOW_BLOCKED"}`, 16, 44);

    const lx = 16, ly = 58, lw = Math.floor((W - 44) * 0.56), lh = H - ly - 32;
    ctx.fillStyle = C.face; ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = m.guardOk ? C.rule : C.fault;
    ctx.strokeRect(lx + 0.5, ly + 0.5, lw - 1, lh - 1);

    const cx = lx + lw * 0.5, cy = ly + lh * 0.52;
    const sc = Math.min(lw, lh) * 0.25;
    const ang = tel()[TEL.TIME] * 0.6 + 0.55;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const cp = Math.cos(0.45), sp = Math.sin(0.45);
    const proj = (i) => {
      const x = m.vx[i], y = m.vy[i], z = m.vz[i];
      const rx = x * ca + z * sa;
      const rz = -x * sa + z * ca;
      const ry = y * cp - rz * sp;
      const pz = y * sp + rz * cp;
      const p = 3.6 / (4.4 - pz * 0.5);
      return [cx + rx * sc * p, cy - ry * sc * p, pz];
    };
    const faces = [];
    for (let i = 0; i < m.tris; i++) {
      const p0 = proj(m.f0[i]), p1 = proj(m.f1[i]), p2 = proj(m.f2[i]);
      faces.push({ p0, p1, p2, z: (p0[2] + p1[2] + p2[2]) / 3 });
    }
    faces.sort((a, b) => a.z - b.z);
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      const shade = Math.max(0.18, Math.min(0.85, 0.45 + f.z * 0.22));
      ctx.fillStyle = m.guardOk
        ? `rgba(${Math.round(shade * 48)},${Math.round(shade * 58)},${Math.round(shade * 64)},0.82)`
        : `rgba(${Math.round(shade * 140)},${Math.round(shade * 42)},${Math.round(shade * 42)},0.75)`;
      ctx.strokeStyle = m.guardOk ? C.signal : C.fault;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(f.p0[0], f.p0[1]);
      ctx.lineTo(f.p1[0], f.p1[1]);
      ctx.lineTo(f.p2[0], f.p2[1]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`WATERTIGHT MANIFOLD · V-E+F = ${m.euler}`, lx + 12, ly + lh - 12);

    // Right: Interchange format byte table + preview
    const rx = lx + lw + 12, rw = W - rx - 16;
    ctx.fillStyle = C.face; ctx.fillRect(rx, ly, rw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(rx + 0.5, ly + 0.5, rw - 1, lh - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("FORMAT INTERCHANGE BYTES", rx + 12, ly + 22);
    const maxB = Math.max(...m.allBytes, 1);
    for (let i = 0; i < 5; i++) {
      const ry = ly + 46 + i * 32;
      const sel = i === m.fmt;
      ctx.fillStyle = sel ? C.signal : C.sec;
      ctx.fillText(M_FMTS[i], rx + 12, ry);
      const bx = rx + 82, bw = Math.max(40, rw - 150);
      ctx.fillStyle = C.bed; ctx.fillRect(bx, ry - 9, bw, 11);
      ctx.fillStyle = sel ? C.signal : C.edge;
      ctx.fillRect(bx, ry - 9, Math.max(3, (m.allBytes[i] / maxB) * bw), 11);
      ctx.fillStyle = sel ? C.ink : C.muted;
      ctx.fillText(`${m.allBytes[i]}B`, rx + rw - 60, ry);
    }

    const py = ly + 220;
    ctx.strokeStyle = C.rule;
    ctx.beginPath(); ctx.moveTo(rx + 12, py - 10); ctx.lineTo(rx + rw - 12, py - 10); ctx.stroke();
    ctx.fillStyle = m.guardOk ? C.ok : C.fault;
    ctx.fillText(m.guardOk ? "OVERFLOW GUARD: PASS (u64 <= 0xFFFFFFFF)" : "OVERFLOW GUARD: BLOCKED (100M TRIS > 2M)", rx + 12, py + 8);
    ctx.fillStyle = C.info;
    const snippets = [
      [`# OBJ (${m.solidName})`, `v ${m.vx[0].toFixed(3)} ${m.vy[0].toFixed(3)} ${m.vz[0].toFixed(3)}`, `f ${m.f0[0] + 1} ${m.f1[0] + 1} ${m.f2[0] + 1}`],
      [`# STL-bin (80B hdr + u32 ${m.tris})`, `size = 84 + 50*${m.tris} = ${m.allBytes[1]}B`, `checked_u64 = ${m.guardOk ? "SAFE" : "OVERFLOW"}`],
      [`solid cad_nurbs_${m.solidName.toLowerCase()}`, `  facet normal 0.0 0.0 1.0`, `    vertex ${m.vx[0].toFixed(3)} ${m.vy[0].toFixed(3)} ${m.vz[0].toFixed(3)}`],
      [`ply / format ascii 1.0`, `element vertex ${m.verts}`, `element face ${m.tris}`],
      [`<svg viewBox="-1 -1 2 2">`, `  <polygon points="..." />`, `  <!-- ${m.tris} projected facets -->`],
    ];
    const sn = snippets[m.fmt];
    for (let i = 0; i < sn.length; i++) ctx.fillText(sn[i], rx + 12, py + 32 + i * 18);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawNurbs();
    else if (mode === 1) drawVector();
    else if (mode === 2) drawSketch();
    else drawMesh();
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
    for (let i = 0; i < 2; i++) $(`btn-nsh${i}`).addEventListener("click", () => dispatch("n_shape", i));
    for (let i = 0; i < 3; i++) $(`btn-nsd${i}`).addEventListener("click", () => dispatch("n_shade", i));
    bind("ctl-n-yaw", "n_yaw"); bind("ctl-n-pitch", "n_pitch");
    bind("ctl-n-dens", "n_dens"); bind("ctl-n-wt", "n_weight");

    for (let i = 0; i < 4; i++) $(`btn-vb${i}`).addEventListener("click", () => dispatch("v_bool", i));
    for (let i = 0; i < 3; i++) $(`btn-vj${i}`).addEventListener("click", () => dispatch("v_join", i));
    bind("ctl-v-off", "v_offset"); bind("ctl-v-sx", "v_shift_x");

    for (let i = 0; i < 2; i++) $(`btn-sp${i}`).addEventListener("click", () => dispatch("s_preset", i));
    bind("ctl-s-dist", "s_dist"); bind("ctl-s-rad", "s_rad"); bind("ctl-s-it", "s_iters");

    for (let i = 0; i < 5; i++) $(`btn-mf${i}`).addEventListener("click", () => dispatch("m_fmt", i));
    for (let i = 0; i < 2; i++) $(`btn-ms${i}`).addEventListener("click", () => dispatch("m_solid", i));
    $("btn-m-aud").addEventListener("click", () => dispatch("audit_fail"));
    bind("ctl-m-sc", "m_scale");

    stage.addEventListener("pointerdown", (e) => {
      if (wasm && wasm.get_mode() === 0) {
        dragStart = { x: e.clientX, y: e.clientY, yaw: tel()[TEL.N_YAW], pitch: tel()[TEL.N_PITCH] };
      }
    });
    window.addEventListener("pointermove", (e) => {
      if (!dragStart || !wasm) return;
      const dx = (e.clientX - dragStart.x) * 0.01;
      const dy = (e.clientY - dragStart.y) * 0.008;
      wasm.set_param(2, dragStart.yaw + dx);
      wasm.set_param(3, dragStart.pitch + dy);
      syncDom();
      render();
    });
    window.addEventListener("pointerup", () => { dragStart = null; });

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
      const resp = await fetch("cad_nurbs_studio.wasm");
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
