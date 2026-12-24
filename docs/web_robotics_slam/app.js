(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["pid", "astar", "ik", "slam"];
  const MODE_TITLES = ["PID / MPC", "A* GRID", "6-DOF IK", "2D SLAM"];
  const P_ERRS = ["OK", "InvalidDt", "NaNInput"];
  const A_ERRS = ["OK", "Unreachable", "OutOfBounds", "StartGoalBlocked"];
  const K_ERRS = ["OK", "JointLimitClamped", "UnreachableTarget", "SingularDamped"];
  const S_ERRS = ["OK", "LoopResidualHigh", "IcpMismatch"];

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
    p_sp: 0, sp: 0, setpoint: 0,
    p_kp: 1, kp: 1,
    p_ki: 2, ki: 2,
    p_kd: 3, kd: 3,
    p_umax: 4, umax: 4,
    p_dt: 5, dt: 5,
    p_noise: 6, noise: 6,
    p_kf: 7, kf: 7, kalman: 7,
    p_aw: 8, aw: 8, anti_windup: 8,
    p_nan: 9, inject_nan: 9,
    a_diag: 10, diag: 10,
    a_corner: 11, corner_guard: 11,
    a_smooth: 12, los_smooth: 12,
    a_sx: 13, a_sy: 14, a_gx: 15, a_gy: 16,
    a_preset: 17, grid_preset: 17,
    k_tx: 20, tx: 20,
    k_ty: 21, ty: 21,
    k_tz: 22, tz: 22,
    k_lam: 23, lambda: 23,
    k_gain: 24, gain: 24,
    k_lim: 25, limits: 25,
    k_yaw: 26, yaw: 26,
    k_preset: 27, ik_preset: 27,
    s_drift: 30, drift: 30,
    s_loop: 31, loop_closure: 31,
    s_weight: 32, weight: 32,
    s_iters: 33, iters: 33,
    s_icpth: 34, icp_thresh: 34,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    P_SP: 4, P_KP: 5, P_KI: 6, P_KD: 7, P_UMAX: 8, P_DT: 9, P_NOISE: 10,
    P_KF: 11, P_AW: 12, P_NAN: 13, P_X: 14, P_EST: 15, P_KG: 16, P_U: 17,
    P_SAT: 18, P_OVER: 19, P_RMSE: 20, P_ERR: 21, P_CNT: 22, P_AWC: 23,
    A_DIAG: 28, A_CORN: 29, A_SM: 30, A_SX: 31, A_SY: 32, A_GX: 33, A_GY: 34,
    A_PRE: 35, A_EXP: 36, A_PLEN: 37, A_SLEN: 38, A_COST: 39, A_ERR: 40, A_OBS: 41, A_CG: 42,
    K_LAM: 48, K_GAIN: 49, K_LIM: 50, K_YAW: 51, K_PRE: 52, K_DIST: 53,
    K_CLAMPS: 54, K_CMASK: 55, K_ITERS: 56, K_DET: 57, K_ERR: 58, K_TCNT: 59,
    K_EX: 60, K_EY: 61, K_EZ: 62, K_TX: 63, K_TY: 64, K_TZ: 65,
    S_DRIFT: 72, S_LOOP: 73, S_W: 74, S_IT: 75, S_TH: 76, S_DBEF: 77,
    S_DAFT: 78, S_RES: 79, S_RMSE: 80, S_PASS: 81, S_OCC: 82, S_FREE: 83, S_ERR: 84,
    MCP_CMDS: 88, MCP_CODE: 89, MCP_OP: 90, CLICKS: 91,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across PID/MPC, A* Grid, 6-DOF IK, and 2D SLAM.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (pid|astar|ik|slam or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "grid_toggle", description: "Toggle occupancy obstacle cell (x,y) on the 12x8 A* grid.", inputSchema: { type: "object", properties: { x: { type: "number" }, y: { type: "number" } }, required: ["x", "y"] } },
    { name: "ik_step", description: "Run one damped least-squares 6-DOF IK step.", inputSchema: { type: "object", properties: {} } },
    { name: "slam_relax", description: "Run one pose-graph relaxation pass, or reset poses.", inputSchema: { type: "object", properties: { action: { type: "string" } } } },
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
  let lastGridBox = null;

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

  function readPid() {
    const t = tel();
    const err = Math.round(t[TEL.P_ERR]);
    const cnt = Math.round(t[TEL.P_CNT]);
    const sp = Array.from(new Float32Array(memory.buffer, wasm.get_pid_sp_ptr(), cnt));
    const x = Array.from(new Float32Array(memory.buffer, wasm.get_pid_x_ptr(), cnt));
    const z = Array.from(new Float32Array(memory.buffer, wasm.get_pid_z_ptr(), cnt));
    const est = Array.from(new Float32Array(memory.buffer, wasm.get_pid_est_ptr(), cnt));
    const u = Array.from(new Float32Array(memory.buffer, wasm.get_pid_u_ptr(), cnt));
    return {
      sp: +t[TEL.P_SP].toFixed(2),
      kp: +t[TEL.P_KP].toFixed(2),
      ki: +t[TEL.P_KI].toFixed(2),
      kd: +t[TEL.P_KD].toFixed(2),
      umax: +t[TEL.P_UMAX].toFixed(2),
      dt: +t[TEL.P_DT].toFixed(3),
      noise: +t[TEL.P_NOISE].toFixed(2),
      kalmanOn: t[TEL.P_KF] > 0.5,
      antiWindupOn: t[TEL.P_AW] > 0.5,
      injectNan: t[TEL.P_NAN] > 0.5,
      x: +t[TEL.P_X].toFixed(3),
      est: +t[TEL.P_EST].toFixed(3),
      kGain: +t[TEL.P_KG].toFixed(3),
      u: +t[TEL.P_U].toFixed(3),
      satCount: Math.round(t[TEL.P_SAT]),
      awClamps: Math.round(t[TEL.P_AWC]),
      overshootPct: +t[TEL.P_OVER].toFixed(1),
      rmse: +t[TEL.P_RMSE].toFixed(3),
      samples: cnt,
      errCode: err,
      err: P_ERRS[err] || "Unknown",
      ok: err === 0,
      hist: { sp, x, z, est, u },
    };
  }

  function readAstar() {
    const t = tel();
    const err = Math.round(t[TEL.A_ERR]);
    const plen = Math.round(t[TEL.A_PLEN]);
    const slen = Math.round(t[TEL.A_SLEN]);
    const grid = Array.from(new Uint8Array(memory.buffer, wasm.get_grid_ptr(), 96));
    const closed = Array.from(new Uint8Array(memory.buffer, wasm.get_grid_closed_ptr(), 96));
    const path = Array.from(new Uint32Array(memory.buffer, wasm.get_grid_path_ptr(), plen));
    const smooth = Array.from(new Uint32Array(memory.buffer, wasm.get_grid_smooth_ptr(), slen));
    return {
      width: 12,
      height: 8,
      diag: t[TEL.A_DIAG] > 0.5,
      cornerGuard: t[TEL.A_CORN] > 0.5,
      losSmooth: t[TEL.A_SM] > 0.5,
      start: [Math.round(t[TEL.A_SX]), Math.round(t[TEL.A_SY])],
      goal: [Math.round(t[TEL.A_GX]), Math.round(t[TEL.A_GY])],
      preset: Math.round(t[TEL.A_PRE]),
      expanded: Math.round(t[TEL.A_EXP]),
      obstacles: Math.round(t[TEL.A_OBS]),
      cornerGuards: Math.round(t[TEL.A_CG]),
      pathLen: plen,
      smoothLen: slen,
      cost: +t[TEL.A_COST].toFixed(2),
      errCode: err,
      err: A_ERRS[err] || "Unknown",
      ok: err === 0,
      grid,
      closed,
      path,
      smooth,
    };
  }

  function readIk() {
    const t = tel();
    const err = Math.round(t[TEL.K_ERR]);
    const q = Array.from(new Float32Array(memory.buffer, wasm.get_ik_q_ptr(), 6)).map((v) => +v.toFixed(3));
    const posRaw = new Float32Array(memory.buffer, wasm.get_ik_pos_ptr(), 21);
    const joints = [];
    for (let i = 0; i < 7; i++) joints.push([posRaw[i * 3], posRaw[i * 3 + 1], posRaw[i * 3 + 2]]);
    const trCnt = Math.round(t[TEL.K_TCNT]);
    const trRaw = new Float32Array(memory.buffer, wasm.get_ik_trail_ptr(), 48);
    const trail = [];
    for (let i = 0; i < trCnt; i++) trail.push([trRaw[i * 3], trRaw[i * 3 + 1], trRaw[i * 3 + 2]]);
    return {
      lambda: +t[TEL.K_LAM].toFixed(2),
      gain: +t[TEL.K_GAIN].toFixed(2),
      limitsOn: t[TEL.K_LIM] > 0.5,
      yaw: +t[TEL.K_YAW].toFixed(2),
      preset: Math.round(t[TEL.K_PRE]),
      dist: +t[TEL.K_DIST].toFixed(3),
      clamps: Math.round(t[TEL.K_CLAMPS]),
      clampMask: Math.round(t[TEL.K_CMASK]),
      iters: Math.round(t[TEL.K_ITERS]),
      det: +t[TEL.K_DET].toFixed(4),
      ee: [+t[TEL.K_EX].toFixed(3), +t[TEL.K_EY].toFixed(3), +t[TEL.K_EZ].toFixed(3)],
      target: [+t[TEL.K_TX].toFixed(2), +t[TEL.K_TY].toFixed(2), +t[TEL.K_TZ].toFixed(2)],
      errCode: err,
      err: K_ERRS[err] || "Unknown",
      ok: err === 0,
      q,
      joints,
      trail,
    };
  }

  function readSlam() {
    const t = tel();
    const err = Math.round(t[TEL.S_ERR]);
    const gtRaw = new Float32Array(memory.buffer, wasm.get_slam_gt_ptr(), 48);
    const odRaw = new Float32Array(memory.buffer, wasm.get_slam_odom_ptr(), 48);
    const opRaw = new Float32Array(memory.buffer, wasm.get_slam_opt_ptr(), 48);
    const lmRaw = new Float32Array(memory.buffer, wasm.get_slam_lm_ptr(), 16);
    const grid = Array.from(new Float32Array(memory.buffer, wasm.get_slam_grid_ptr(), 256));
    const gt = [], odom = [], opt = [], landmarks = [];
    for (let i = 0; i < 16; i++) {
      gt.push([gtRaw[i * 3], gtRaw[i * 3 + 1], gtRaw[i * 3 + 2]]);
      odom.push([odRaw[i * 3], odRaw[i * 3 + 1], odRaw[i * 3 + 2]]);
      opt.push([opRaw[i * 3], opRaw[i * 3 + 1], opRaw[i * 3 + 2]]);
    }
    for (let i = 0; i < 8; i++) landmarks.push([lmRaw[i * 2], lmRaw[i * 2 + 1]]);
    return {
      drift: +t[TEL.S_DRIFT].toFixed(2),
      loopClosure: t[TEL.S_LOOP] > 0.5,
      weight: +t[TEL.S_W].toFixed(2),
      iters: Math.round(t[TEL.S_IT]),
      icpThresh: +t[TEL.S_TH].toFixed(2),
      driftBefore: +t[TEL.S_DBEF].toFixed(3),
      driftAfter: +t[TEL.S_DAFT].toFixed(3),
      loopResidual: +t[TEL.S_RES].toFixed(3),
      icpRmse: +t[TEL.S_RMSE].toFixed(3),
      passes: Math.round(t[TEL.S_PASS]),
      occCells: Math.round(t[TEL.S_OCC]),
      freeCells: Math.round(t[TEL.S_FREE]),
      errCode: err,
      err: S_ERRS[err] || "Unknown",
      ok: err === 0,
      gt,
      odom,
      opt,
      landmarks,
      grid,
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "pid",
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
      pid: readPid(),
      astar: readAstar(),
      ik: readIk(),
      slam: readSlam(),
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

  function dispatch(action, payload) {
    if (!wasm) return null;
    const t = tel();
    if (action === "mode") wasm.set_mode(Number(payload) || 0);
    else if (action === "toggle_run") wasm.set_run(t[TEL.RUN] > 0.5 ? 0 : 1);
    else if (action === "run") wasm.set_run(payload ? 1 : 0);
    else if (action === "step") wasm.step_studio(Number(payload) || 0.04);
    else if (action === "reset") wasm.init_studio(5301);
    else if (action === "p_kf") wasm.set_param(7, t[TEL.P_KF] > 0.5 ? 0 : 1);
    else if (action === "p_aw") wasm.set_param(8, t[TEL.P_AW] > 0.5 ? 0 : 1);
    else if (action === "p_nan") wasm.set_param(9, t[TEL.P_NAN] > 0.5 ? 0 : 1);
    else if (action === "p_run") wasm.pid_run_all();
    else if (action === "a_diag") wasm.set_param(10, t[TEL.A_DIAG] > 0.5 ? 0 : 1);
    else if (action === "a_corner") wasm.set_param(11, t[TEL.A_CORN] > 0.5 ? 0 : 1);
    else if (action === "a_smooth") wasm.set_param(12, t[TEL.A_SM] > 0.5 ? 0 : 1);
    else if (action === "a_oob") wasm.grid_toggle(-1, 0);
    else if (action === "a_solve") wasm.grid_solve();
    else if (action === "k_step") wasm.ik_step();
    else if (action === "k_solve") wasm.ik_solve();
    else if (action === "k_lim") wasm.set_param(25, t[TEL.K_LIM] > 0.5 ? 0 : 1);
    else if (action === "s_loop") wasm.set_param(31, t[TEL.S_LOOP] > 0.5 ? 0 : 1);
    else if (action === "s_relax") wasm.slam_relax_step();
    else if (action === "s_reset") wasm.slam_reset();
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "robotics_slam_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "grid_toggle") {
        const gx = Math.round(Number(a.x));
        const gy = Math.round(Number(a.y));
        const rc = wasm.grid_toggle(gx, gy);
        result = { content: [{ type: "text", text: JSON.stringify({ rc, astar: readAstar() }) }] };
      } else if (name === "ik_step") {
        wasm.ik_step();
        result = { content: [{ type: "text", text: JSON.stringify(readIk()) }] };
      } else if (name === "slam_relax") {
        const act = a.action === "reset" ? 2 : a.action === "rebuild" ? 1 : 0;
        wasm.mcp_exec(9, act, 0);
        result = { content: [{ type: "text", text: JSON.stringify(readSlam()) }] };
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

    setText("k0-v", `x=${t[TEL.P_X].toFixed(2)} ${P_ERRS[Math.round(t[TEL.P_ERR])]}`);
    setText("k1-v", `${Math.round(t[TEL.A_SLEN])}/${Math.round(t[TEL.A_PLEN])} wp ${A_ERRS[Math.round(t[TEL.A_ERR])]}`);
    setText("k2-v", `d=${t[TEL.K_DIST].toFixed(2)} ${K_ERRS[Math.round(t[TEL.K_ERR])]}`);
    setText("k3-v", `${t[TEL.S_DBEF].toFixed(2)}→${t[TEL.S_DAFT].toFixed(2)}m`);

    setText("v-p-sp", t[TEL.P_SP].toFixed(2)); setVal("ctl-p-sp", t[TEL.P_SP].toFixed(1));
    setText("v-p-kp", t[TEL.P_KP].toFixed(1)); setVal("ctl-p-kp", t[TEL.P_KP].toFixed(1));
    setText("v-p-ki", t[TEL.P_KI].toFixed(1)); setVal("ctl-p-ki", t[TEL.P_KI].toFixed(1));
    setText("v-p-kd", t[TEL.P_KD].toFixed(1)); setVal("ctl-p-kd", t[TEL.P_KD].toFixed(1));
    setText("v-p-umax", t[TEL.P_UMAX].toFixed(1)); setVal("ctl-p-umax", t[TEL.P_UMAX].toFixed(1));
    setText("v-p-noise", t[TEL.P_NOISE].toFixed(2)); setVal("ctl-p-noise", t[TEL.P_NOISE].toFixed(2));
    setText("v-p-dt", t[TEL.P_DT].toFixed(2)); setVal("ctl-p-dt", t[TEL.P_DT].toFixed(2));
    const kfOn = t[TEL.P_KF] > 0.5;
    setText("btn-p-kf", `Kalman: ${kfOn ? "ON" : "OFF"}`); toggleClass("btn-p-kf", "ok", kfOn);
    const awOn = t[TEL.P_AW] > 0.5;
    setText("btn-p-aw", `Anti-Windup: ${awOn ? "ON" : "OFF"}`); toggleClass("btn-p-aw", "ok", awOn);
    setText("btn-p-nan", t[TEL.P_NAN] > 0.5 ? "Clear NaN" : "Inject NaN");

    setVal("ctl-a-pre", Math.round(t[TEL.A_PRE]));
    const dOn = t[TEL.A_DIAG] > 0.5;
    setText("btn-a-diag", `8-Way: ${dOn ? "ON" : "OFF"}`); toggleClass("btn-a-diag", "ok", dOn);
    const cOn = t[TEL.A_CORN] > 0.5;
    setText("btn-a-corner", `Corner Guard: ${cOn ? "ON" : "OFF"}`); toggleClass("btn-a-corner", "ok", cOn);
    const smOn = t[TEL.A_SM] > 0.5;
    setText("btn-a-smooth", `LOS Smooth: ${smOn ? "ON" : "OFF"}`); toggleClass("btn-a-smooth", "ok", smOn);

    setVal("ctl-k-pre", Math.round(t[TEL.K_PRE]));
    setText("v-k-tx", t[TEL.K_TX].toFixed(2)); setVal("ctl-k-tx", t[TEL.K_TX].toFixed(2));
    setText("v-k-ty", t[TEL.K_TY].toFixed(2)); setVal("ctl-k-ty", t[TEL.K_TY].toFixed(2));
    setText("v-k-tz", t[TEL.K_TZ].toFixed(2)); setVal("ctl-k-tz", t[TEL.K_TZ].toFixed(2));
    setText("v-k-lam", t[TEL.K_LAM].toFixed(2)); setVal("ctl-k-lam", t[TEL.K_LAM].toFixed(2));
    setText("v-k-yaw", t[TEL.K_YAW].toFixed(2)); setVal("ctl-k-yaw", t[TEL.K_YAW].toFixed(2));
    const limOn = t[TEL.K_LIM] > 0.5;
    setText("btn-k-lim", `Limits: ${limOn ? "ON" : "OFF"}`); toggleClass("btn-k-lim", "ok", limOn);

    setText("v-s-drift", t[TEL.S_DRIFT].toFixed(2)); setVal("ctl-s-drift", t[TEL.S_DRIFT].toFixed(2));
    setText("v-s-w", t[TEL.S_W].toFixed(1)); setVal("ctl-s-w", t[TEL.S_W].toFixed(1));
    setText("v-s-it", String(Math.round(t[TEL.S_IT]))); setVal("ctl-s-it", Math.round(t[TEL.S_IT]));
    setText("v-s-th", t[TEL.S_TH].toFixed(2)); setVal("ctl-s-th", t[TEL.S_TH].toFixed(2));
    const lOn = t[TEL.S_LOOP] > 0.5;
    setText("btn-s-loop", `Loop Closure: ${lOn ? "ON" : "OFF"}`); toggleClass("btn-s-loop", "ok", lOn);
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
    wasm.init_studio(5301);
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
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = stroke; ctx.stroke();
  }

  function drawGridBg() {
    ctx.fillStyle = C.bed; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#121518"; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < W; x += 32) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (let y = 0; y < H; y += 32) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.stroke();
  }

  function plotSeries(arr, x, y, w, h, ymin, ymax, col, lw) {
    if (!arr.length) return;
    ctx.strokeStyle = col; ctx.lineWidth = lw || 1.5;
    ctx.beginPath();
    for (let i = 0; i < arr.length; i++) {
      const px = x + (i / Math.max(1, arr.length - 1)) * w;
      const py = y + h - ((arr[i] - ymin) / (ymax - ymin)) * h;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.lineWidth = 1;
  }

  function drawPid() {
    const p = readPid();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`PID / MPC  ·  ${p.ok ? "CONVERGED/ACTIVE" : "GUARD: " + p.err}  ·  K_GAIN=${p.kGain}`, 16, 26);
    ctx.fillStyle = p.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`x=${p.x}  est=${p.est}  u=${p.u}/${p.umax}  sat=${p.satCount}  awClamp=${p.awClamps}  over=${p.overshootPct}%  rmse=${p.rmse}`, 16, 44);

    const px = 16, py = 60, pw = W - 32, th = Math.floor((H - py - 46) * 0.6);
    panel(px, py, pw, th, C.face, p.ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("STATE RESPONSE  (DASH=SP · DOT=NOISY Z · BLUE=KALMAN · ORANGE=TRUE X)", px + 12, py + 18);
    const gx = px + 14, gy = py + 28, gw = pw - 28, gh = th - 40;
    const y0 = gy + gh * 0.5;
    ctx.strokeStyle = "#24292e"; ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx + gw, y0); ctx.stroke();
    ctx.setLineDash([4, 4]); plotSeries(p.hist.sp, gx, gy, gw, gh, -2.5, 2.5, C.muted, 1.2); ctx.setLineDash([]);
    for (let i = 0; i < p.hist.z.length; i++) {
      const dx = gx + (i / Math.max(1, p.hist.z.length - 1)) * gw;
      const dy = gy + gh - ((p.hist.z[i] + 2.5) / 5.0) * gh;
      ctx.fillStyle = "rgba(246,203,115,0.65)"; ctx.fillRect(dx - 1.5, dy - 1.5, 3, 3);
    }
    plotSeries(p.hist.est, gx, gy, gw, gh, -2.5, 2.5, C.info, 1.5);
    plotSeries(p.hist.x, gx, gy, gw, gh, -2.5, 2.5, C.signal, 2.2);

    const uy = py + th + 10, uh = H - uy - 30;
    panel(px, uy, pw, uh, C.face, p.satCount > 0 ? C.warn : C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`CONSTRAINED CONTROL EFFORT  |u| ≤ ${p.umax}  (SATURATIONS=${p.satCount})`, px + 12, uy + 18);
    const ugx = px + 14, ugy = uy + 26, ugw = pw - 28, ugh = uh - 36;
    const uLim = Math.max(p.umax * 1.25, 2);
    ctx.strokeStyle = C.fault; ctx.setLineDash([3, 3]);
    const yp = ugy + ugh - ((p.umax + uLim) / (2 * uLim)) * ugh;
    const yn = ugy + ugh - ((-p.umax + uLim) / (2 * uLim)) * ugh;
    ctx.beginPath(); ctx.moveTo(ugx, yp); ctx.lineTo(ugx + ugw, yp); ctx.moveTo(ugx, yn); ctx.lineTo(ugx + ugw, yn); ctx.stroke();
    ctx.setLineDash([]);
    plotSeries(p.hist.u, ugx, ugy, ugw, ugh, -uLim, uLim, C.ok, 2);
  }

  function drawAstar() {
    const a = readAstar();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`A* OCCUPANCY GRID  ·  ${a.diag ? "8-WAY" : "4-WAY"}  ·  ${a.ok ? "PATH OK" : "GUARD: " + a.err}`, 16, 26);
    ctx.fillStyle = a.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`expanded=${a.expanded}  raw=${a.pathLen}  smooth=${a.smoothLen}  cost=${a.cost}  obstacles=${a.obstacles}  cornerGuards=${a.cornerGuards}`, 16, 44);

    const px = 16, py = 60, pw = W - 32, ph = H - py - 34;
    panel(px, py, pw, ph, C.face, a.ok ? C.rule : C.fault);
    const cw = Math.floor((pw - 32) / 12);
    const ch = Math.floor((ph - 32) / 8);
    const ox = px + Math.floor((pw - cw * 12) * 0.5);
    const oy = py + Math.floor((ph - ch * 8) * 0.5);
    lastGridBox = { ox, oy, cw, ch };

    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 12; x++) {
        const idx = y * 12 + x;
        const cx = ox + x * cw, cy = oy + y * ch;
        const isStart = x === a.start[0] && y === a.start[1];
        const isGoal = x === a.goal[0] && y === a.goal[1];
        const fill = a.grid[idx] ? "#3a3f45" : isStart ? "#153221" : isGoal ? "#3b1c12" : a.closed[idx] ? "#142026" : C.raised;
        ctx.fillStyle = fill; ctx.fillRect(cx + 1, cy + 1, cw - 2, ch - 2);
        ctx.strokeStyle = isStart ? C.ok : isGoal ? C.signal : "#262b30"; ctx.strokeRect(cx + 1, cy + 1, cw - 2, ch - 2);
        if (isStart || isGoal) {
          ctx.fillStyle = isStart ? C.ok : C.signal; ctx.font = '600 12px "JetBrains Mono", monospace';
          ctx.fillText(isStart ? "S" : "G", cx + cw * 0.4, cy + ch * 0.58);
        }
      }
    }
    const cellCtr = (id) => [ox + ((id % 12) + 0.5) * cw, oy + (Math.floor(id / 12) + 0.5) * ch];
    if (a.path.length > 1) {
      ctx.strokeStyle = C.info; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
      ctx.beginPath();
      a.path.forEach((id, i) => { const [x, y] = cellCtr(id); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (a.smooth.length > 1) {
      ctx.strokeStyle = C.signal; ctx.lineWidth = 3;
      ctx.beginPath();
      a.smooth.forEach((id, i) => { const [x, y] = cellCtr(id); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke();
      for (const id of a.smooth) {
        const [x, y] = cellCtr(id);
        ctx.fillStyle = C.warn; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.lineWidth = 1;
  }

  function proj3(p, yaw, cx, cy, sc) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const rx = p[0] * c - p[2] * s;
    const rz = p[0] * s + p[2] * c;
    const tilt = 0.32;
    const ry = p[1] - rz * tilt;
    const persp = 1.0 / (1.0 + rz * 0.14);
    return [cx + rx * sc * persp, cy - ry * sc * persp];
  }

  function drawIk() {
    const k = readIk();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`6-DOF DLS IK  ·  ${k.ok ? "TRACKING" : "GUARD: " + k.err}  ·  DIST=${k.dist}m`, 16, 26);
    ctx.fillStyle = k.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`λ=${k.lambda}  det=${k.det}  clamps=${k.clamps}  iters=${k.iters}  ee=(${k.ee.join(",")})  tgt=(${k.target.join(",")})`, 16, 44);

    const px = 16, py = 60, pw = Math.floor((W - 44) * 0.68), ph = H - py - 34;
    panel(px, py, pw, ph, C.face, k.ok ? C.rule : C.fault);
    const cx = px + pw * 0.48, cy = py + ph * 0.78, sc = Math.min(pw, ph) * 0.25;

    // Ground grid
    ctx.strokeStyle = "#22272c";
    for (let g = -3; g <= 3; g++) {
      const a = proj3([g, 0, -3], k.yaw, cx, cy, sc), b = proj3([g, 0, 3], k.yaw, cx, cy, sc);
      const c = proj3([-3, 0, g], k.yaw, cx, cy, sc), d = proj3([3, 0, g], k.yaw, cx, cy, sc);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.stroke();
    }
    // Trail
    if (k.trail.length > 1) {
      ctx.fillStyle = "rgba(156,203,219,0.55)";
      for (const pt of k.trail) {
        const [tx, ty] = proj3(pt, k.yaw, cx, cy, sc);
        ctx.fillRect(tx - 2, ty - 2, 4, 4);
      }
    }
    // Arm links
    const pts = k.joints.map((p) => proj3(p, k.yaw, cx, cy, sc));
    for (let i = 0; i < pts.length - 1; i++) {
      ctx.strokeStyle = i % 2 === 0 ? C.ink : C.info;
      ctx.lineWidth = Math.max(3, 8 - i);
      ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[i + 1][0], pts[i + 1][1]); ctx.stroke();
    }
    for (let i = 0; i < pts.length; i++) {
      const clamped = (k.clampMask & (1 << i)) !== 0;
      ctx.fillStyle = i === pts.length - 1 ? C.signal : clamped ? C.fault : C.ok;
      ctx.beginPath(); ctx.arc(pts[i][0], pts[i][1], i === pts.length - 1 ? 6 : 5, 0, Math.PI * 2); ctx.fill();
    }
    // Target crosshair
    const tg = proj3(k.target, k.yaw, cx, cy, sc);
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(tg[0], tg[1], 10, 0, Math.PI * 2);
    ctx.moveTo(tg[0] - 14, tg[1]); ctx.lineTo(tg[0] + 14, tg[1]);
    ctx.moveTo(tg[0], tg[1] - 14); ctx.lineTo(tg[0], tg[1] + 14); ctx.stroke();
    ctx.lineWidth = 1;

    // Joint readouts
    const rx = px + pw + 12, rw = W - rx - 16;
    panel(rx, py, rw, ph, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("JOINT ANGLES (RAD)", rx + 12, py + 22);
    for (let i = 0; i < 6; i++) {
      const ry = py + 44 + i * 32;
      const cl = (k.clampMask & (1 << i)) !== 0;
      ctx.fillStyle = cl ? C.fault : C.ink;
      ctx.fillText(`J${i}: ${k.q[i].toFixed(3)} ${cl ? "[CLAMP]" : ""}`, rx + 12, ry);
      ctx.fillStyle = "#191d20"; ctx.fillRect(rx + 12, ry + 6, rw - 24, 6);
      const frac = Math.max(0, Math.min(1, (k.q[i] + 2.6) / 5.2));
      ctx.fillStyle = cl ? C.fault : C.ok;
      ctx.fillRect(rx + 12, ry + 6, (rw - 24) * frac, 6);
    }
    ctx.fillStyle = C.muted;
    ctx.fillText(`ERR: ${k.err}`, rx + 12, py + ph - 18);
  }

  function drawSlam() {
    const s = readSlam();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`2D POSE-GRAPH SLAM  ·  LOOP=${s.loopClosure ? "ON" : "OFF"}  ·  ${s.ok ? "MAP OK" : "GUARD: " + s.err}`, 16, 26);
    ctx.fillStyle = s.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`drift ${s.driftBefore}→${s.driftAfter}m  loopRes=${s.loopResidual}m  ICP_RMSE=${s.icpRmse}/${s.icpThresh}  occ=${s.occCells}  free=${s.freeCells}  passes=${s.passes}`, 16, 44);

    const px = 16, py = 60, pw = Math.floor((W - 44) * 0.64), ph = H - py - 34;
    panel(px, py, pw, ph, C.face, s.ok ? C.rule : C.fault);
    const sx = (v) => px + pw * 0.5 + v * (pw / 8.5);
    const sy = (v) => py + ph * 0.5 - v * (ph / 8.5);

    // 16x16 log-odds grid
    const gw = pw / 16, gh = ph / 16;
    for (let gy = 0; gy < 16; gy++) {
      for (let gx = 0; gx < 16; gx++) {
        const lo = s.grid[gy * 16 + gx];
        if (Math.abs(lo) < 0.05) continue;
        const wx = -4 + (gx + 0.5) * 0.5, wy = -4 + (gy + 0.5) * 0.5;
        ctx.fillStyle = lo > 0 ? `rgba(255,113,61,${Math.min(0.6, lo * 0.16)})` : `rgba(155,216,178,${Math.min(0.28, -lo * 0.08)})`;
        ctx.fillRect(sx(wx) - gw * 0.45, sy(wy) - gh * 0.45, gw * 0.9, gh * 0.9);
      }
    }
    const drawPath = (pts, col, dash) => {
      ctx.strokeStyle = col; ctx.lineWidth = dash ? 1.5 : 2.5;
      ctx.setLineDash(dash ? [4, 4] : []);
      ctx.beginPath();
      pts.forEach((p, i) => { const x = sx(p[0]), y = sy(p[1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke(); ctx.setLineDash([]);
    };
    drawPath(s.gt, C.muted, true);
    drawPath(s.odom, C.fault, true);
    drawPath(s.opt, C.ok, false);
    if (s.loopClosure) {
      ctx.strokeStyle = C.signal; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx(s.opt[15][0]), sy(s.opt[15][1])); ctx.lineTo(sx(s.opt[0][0]), sy(s.opt[0][1])); ctx.stroke();
    }
    for (const lm of s.landmarks) {
      ctx.fillStyle = C.warn; ctx.fillRect(sx(lm[0]) - 4, sy(lm[1]) - 4, 8, 8);
    }
    ctx.lineWidth = 1;

    // Metrics card
    const rx = px + pw + 12, rw = W - rx - 16;
    panel(rx, py, rw, ph, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("SLAM CONVERGENCE", rx + 12, py + 22);
    const lines = [
      ["ODOM DRIFT", `${s.driftBefore} m`, C.fault],
      ["OPT DRIFT", `${s.driftAfter} m`, C.ok],
      ["LOOP RESID", `${s.loopResidual} m`, s.loopResidual > 0.6 ? C.warn : C.ok],
      ["ICP RMSE", `${s.icpRmse} m`, s.icpRmse > s.icpThresh ? C.fault : C.ok],
      ["OCC CELLS", `${s.occCells} / 256`, C.signal],
      ["FREE CELLS", `${s.freeCells} / 256`, C.info],
      ["RELAX PASSES", `${s.passes}`, C.ink],
    ];
    lines.forEach(([k, v, col], i) => {
      const ry = py + 48 + i * 32;
      ctx.fillStyle = C.muted; ctx.fillText(k, rx + 12, ry);
      ctx.fillStyle = col; ctx.fillText(v, rx + 12, ry + 14);
    });
    ctx.fillStyle = C.muted;
    ctx.fillText("DASH=GT  RED=ODOM  GRN=OPT", rx + 12, py + ph - 18);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawPid();
    else if (mode === 1) drawAstar();
    else if (mode === 2) drawIk();
    else drawSlam();
    ctx.font = MONO_SM; ctx.fillStyle = C.muted;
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

    stage.addEventListener("click", (e) => {
      if (!wasm || wasm.get_mode() !== 1 || !lastGridBox) return;
      const rect = stage.getBoundingClientRect();
      const x = Math.floor((e.clientX - rect.left - lastGridBox.ox) / lastGridBox.cw);
      const y = Math.floor((e.clientY - rect.top - lastGridBox.oy) / lastGridBox.ch);
      wasm.grid_toggle(x, y);
      syncDom(); render();
    });

    const bind = (id, key) => $(id).addEventListener("input", (e) => setParam(key, Number(e.target.value)));
    const bindSel = (id, key) => $(id).addEventListener("change", (e) => setParam(key, Number(e.target.value)));

    bind("ctl-p-sp", "p_sp");
    bind("ctl-p-kp", "p_kp");
    bind("ctl-p-ki", "p_ki");
    bind("ctl-p-kd", "p_kd");
    bind("ctl-p-umax", "p_umax");
    bind("ctl-p-noise", "p_noise");
    bind("ctl-p-dt", "p_dt");
    $("btn-p-kf").addEventListener("click", () => dispatch("p_kf"));
    $("btn-p-aw").addEventListener("click", () => dispatch("p_aw"));
    $("btn-p-nan").addEventListener("click", () => dispatch("p_nan"));
    $("btn-p-run").addEventListener("click", () => dispatch("p_run"));

    bindSel("ctl-a-pre", "a_preset");
    $("btn-a-diag").addEventListener("click", () => dispatch("a_diag"));
    $("btn-a-corner").addEventListener("click", () => dispatch("a_corner"));
    $("btn-a-smooth").addEventListener("click", () => dispatch("a_smooth"));
    $("btn-a-oob").addEventListener("click", () => dispatch("a_oob"));
    $("btn-a-solve").addEventListener("click", () => dispatch("a_solve"));

    bindSel("ctl-k-pre", "k_preset");
    bind("ctl-k-tx", "k_tx");
    bind("ctl-k-ty", "k_ty");
    bind("ctl-k-tz", "k_tz");
    bind("ctl-k-lam", "k_lam");
    bind("ctl-k-yaw", "k_yaw");
    $("btn-k-step").addEventListener("click", () => dispatch("k_step"));
    $("btn-k-solve").addEventListener("click", () => dispatch("k_solve"));
    $("btn-k-lim").addEventListener("click", () => dispatch("k_lim"));

    bind("ctl-s-drift", "s_drift");
    bind("ctl-s-w", "s_weight");
    bind("ctl-s-it", "s_iters");
    bind("ctl-s-th", "s_icpth");
    $("btn-s-loop").addEventListener("click", () => dispatch("s_loop"));
    $("btn-s-relax").addEventListener("click", () => dispatch("s_relax"));
    $("btn-s-reset").addEventListener("click", () => dispatch("s_reset"));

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
      const resp = await fetch("robotics_slam_studio.wasm");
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
