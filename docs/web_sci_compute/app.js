(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["stats", "linalg", "opt", "ode"];
  const MODE_TITLES = ["STATS & PROB", "DENSE LINALG", "OPT & LP", "ODE & SYMPLECTIC"];
  const DIST_NAMES = ["Normal(0,1)", "Student-t", "Chi-Square"];
  const LA_PRESETS = ["SPD Well-Cond", "Hilbert 4x4", "Asymmetric", "Rank-3 Singular"];
  const OPT_SOLVERS = ["BFGS", "Nelder-Mead"];
  const LP_STATUS = ["Optimal", "Infeasible", "Unbounded"];
  const PH_NAMES = ["Van der Pol", "Lorenz (x-z)"];

  const OFF = {
    ST_X: 1024, ST_PDF: 1280, ST_CDF: 1536, ST_OX: 1792, ST_OY: 1856, ST_A: 1920, ST_B: 1984, ST_BOOT: 2048, ST_HIST: 2304,
    LA_A: 4096, LA_B: 4160, LA_X: 4176, LA_L: 4224, LA_Q: 4288, LA_R: 4352, LA_EIG: 4416, LA_S: 4432, LA_PINV: 4480,
    OP_PX: 8192, OP_PY: 8448, OP_PF: 8704, OP_PGDX: 8960, OP_PGDY: 9024,
    OD_KX: 12288, OD_KY: 12544, OD_KRX: 12800, OD_KRY: 13056, OD_EV: 13312, OD_ER: 13568,
    OD_PHX: 13824, OD_PHY: 14336, OD_ST_EX: 14848, OD_ST_EE: 14944, OD_ST_BE: 15040, OD_ST_TR: 15136, OD_EVT_X: 15232,
  };

  const T = {
    MODE: 0, FRAME: 1, RUN: 3, TIME: 5, MCP_CMDS: 7, MCP_CODE: 8,
    S_PRESET: 16, S_DIST: 17, S_DF: 18, S_SLOPE: 19, S_NOISE: 20, S_DELTA: 21,
    S_OLS_B1: 22, S_OLS_B0: 23, S_OLS_R2: 24, S_OLS_RMSE: 25,
    S_T_STAT: 26, S_T_DF: 27, S_T_PVAL: 28, S_KS_D: 29, S_KS_PVAL: 30,
    S_BOOT_MEAN: 31, S_BOOT_LO: 32, S_BOOT_HI: 33, S_BOOT_SE: 34, S_EVALS: 35,
    L_PRESET: 40, L_DIAG: 41, L_SKEW: 42, L_TOL: 43, L_DET: 44, L_LU_OK: 45, L_LU_RES: 46,
    L_CHOL_OK: 47, L_QR_ORTH: 48, L_QR_REC: 49, L_COND2: 50, L_RANK: 51, L_PINV_ERR: 52, L_TRACE: 53, L_EVALS: 54,
    O_PRESET: 60, O_SOLVER: 61, O_X0: 62, O_Y0: 63, O_BOX: 64, O_BRENT_A: 65, O_LP_C0: 66, O_LP_C1: 67, O_LP_INFEAS: 68,
    O_OPT_ITERS: 69, O_OPT_FX: 70, O_OPT_X: 71, O_OPT_Y: 72, O_OPT_CONV: 73,
    O_PGD_X: 74, O_PGD_Y: 75, O_PGD_F: 76, O_ROOT_X: 77, O_ROOT_FX: 78, O_ROOT_IT: 79,
    O_LP_STAT: 80, O_LP_X: 81, O_LP_Y: 82, O_LP_Z: 83, O_LP_PIV: 84, O_EVALS: 85,
    D_PRESET: 90, D_ECC: 91, D_DT: 92, D_PHSYS: 93, D_VDP_MU: 94, D_LAM: 95, D_ZETA: 96,
    D_KEP_E0: 97, D_DE_VER: 98, D_DE_RK: 99, D_DL_VER: 100, D_EE_STAB: 101, D_BE_ERR: 102, D_TR_ERR: 103,
    D_EVT_T: 104, D_EVT_V: 105, D_EVT_OK: 106, D_EVALS: 107,
  };

  const PARAM_IDS = {
    stats_preset: 0, stats_dist: 1, stats_df: 2, stats_slope: 3, stats_noise: 4, stats_delta: 5,
    linalg_preset: 10, linalg_diag: 11, linalg_skew: 12, linalg_tol: 13,
    opt_preset: 20, opt_solver: 21, opt_x0: 22, opt_y0: 23, opt_box: 24, opt_brent_a: 25, opt_lp_c0: 26, opt_lp_c1: 27, opt_lp_infeas: 28,
    ode_preset: 30, ode_ecc: 31, ode_dt: 32, ode_phsys: 33, ode_mu: 34, ode_lam: 35, ode_zeta: 36,
  };

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across Stats & Prob, Dense LinAlg, Opt & LP, and ODE & Symplectic.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (stats|linalg|opt|ode or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "eval_stats", description: "Evaluate Normal/t/Chi2 curves, OLS regression, Welch t-test/KS, and bootstrap CI.", inputSchema: { type: "object", properties: {} } },
    { name: "eval_linalg", description: "Evaluate 4x4 LU, Cholesky, QR, symmetric Eig, SVD singular values, pinv, and cond2.", inputSchema: { type: "object", properties: {} } },
    { name: "eval_opt", description: "Evaluate BFGS/Nelder-Mead Rosenbrock, PGD box, Brent root, and 2-phase Simplex LP.", inputSchema: { type: "object", properties: {} } },
    { name: "eval_ode", description: "Evaluate Velocity-Verlet/RK4 Kepler orbit, VdP/Lorenz phase portrait, stiff Dahlquist, and event detection.", inputSchema: { type: "object", properties: {} } },
    { name: "step", description: "Advance studio frame clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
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
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 112); }
  function f32(off, n) { return Array.from(new Float32Array(memory.buffer, basePtr + off, n)); }
  function u32(off, n) { return Array.from(new Uint32Array(memory.buffer, basePtr + off, n)); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function readStats() {
    const t = tel();
    const dist = Math.round(t[T.S_DIST]);
    return {
      preset: Math.round(t[T.S_PRESET]),
      dist, distName: DIST_NAMES[dist] || "Normal",
      df: +t[T.S_DF].toFixed(1),
      slopeIn: +t[T.S_SLOPE].toFixed(2),
      noiseIn: +t[T.S_NOISE].toFixed(2),
      deltaIn: +t[T.S_DELTA].toFixed(2),
      olsSlope: +t[T.S_OLS_B1].toFixed(3),
      olsIntercept: +t[T.S_OLS_B0].toFixed(3),
      olsR2: +t[T.S_OLS_R2].toFixed(4),
      olsRmse: +t[T.S_OLS_RMSE].toFixed(4),
      welchT: +t[T.S_T_STAT].toFixed(3),
      welchDf: +t[T.S_T_DF].toFixed(2),
      welchP: +t[T.S_T_PVAL].toFixed(4),
      ksD: +t[T.S_KS_D].toFixed(4),
      ksP: +t[T.S_KS_PVAL].toFixed(4),
      bootMean: +t[T.S_BOOT_MEAN].toFixed(3),
      bootLo: +t[T.S_BOOT_LO].toFixed(3),
      bootHi: +t[T.S_BOOT_HI].toFixed(3),
      bootSe: +t[T.S_BOOT_SE].toFixed(4),
      curveX: f32(OFF.ST_X, 64),
      curvePdf: f32(OFF.ST_PDF, 64),
      curveCdf: f32(OFF.ST_CDF, 64),
      olsX: f32(OFF.ST_OX, 16),
      olsY: f32(OFF.ST_OY, 16),
      bootHist: u32(OFF.ST_HIST, 16),
      evals: Math.round(t[T.S_EVALS]),
    };
  }

  function readLinalg() {
    const t = tel();
    const preset = Math.round(t[T.L_PRESET]);
    return {
      preset, presetName: LA_PRESETS[preset] || "SPD",
      diagShift: +t[T.L_DIAG].toFixed(2),
      skew: +t[T.L_SKEW].toFixed(2),
      pinvTol: +t[T.L_TOL].toFixed(4),
      det: +t[T.L_DET].toFixed(4),
      trace: +t[T.L_TRACE].toFixed(3),
      luOk: t[T.L_LU_OK] > 0.5,
      luResidual: +t[T.L_LU_RES].toFixed(6),
      cholOk: t[T.L_CHOL_OK] > 0.5,
      qrOrthErr: +t[T.L_QR_ORTH].toFixed(6),
      qrRecErr: +t[T.L_QR_REC].toFixed(6),
      cond2: +t[T.L_COND2].toFixed(2),
      rank: Math.round(t[T.L_RANK]),
      pinvErr: +t[T.L_PINV_ERR].toFixed(5),
      matA: f32(OFF.LA_A, 16),
      vecX: f32(OFF.LA_X, 4),
      matL: f32(OFF.LA_L, 16),
      eigVals: f32(OFF.LA_EIG, 4),
      singularValues: f32(OFF.LA_S, 4),
      matPinv: f32(OFF.LA_PINV, 16),
      evals: Math.round(t[T.L_EVALS]),
    };
  }

  function readOpt() {
    const t = tel();
    const solver = Math.round(t[T.O_SOLVER]);
    const iters = Math.min(63, Math.round(t[T.O_OPT_ITERS]));
    const lpStat = Math.round(t[T.O_LP_STAT]);
    return {
      preset: Math.round(t[T.O_PRESET]),
      solver, solverName: OPT_SOLVERS[solver] || "BFGS",
      x0: +t[T.O_X0].toFixed(2), y0: +t[T.O_Y0].toFixed(2),
      boxRadius: +t[T.O_BOX].toFixed(2),
      brentA: +t[T.O_BRENT_A].toFixed(2),
      lpC0: +t[T.O_LP_C0].toFixed(2), lpC1: +t[T.O_LP_C1].toFixed(2),
      lpInfeasFlag: t[T.O_LP_INFEAS] > 0.5,
      iters, converged: t[T.O_OPT_CONV] > 0.5,
      optFx: +t[T.O_OPT_FX].toFixed(5),
      optX: +t[T.O_OPT_X].toFixed(4), optY: +t[T.O_OPT_Y].toFixed(4),
      pathX: f32(OFF.OP_PX, iters + 1),
      pathY: f32(OFF.OP_PY, iters + 1),
      pathF: f32(OFF.OP_PF, iters + 1),
      pgdX: +t[T.O_PGD_X].toFixed(3), pgdY: +t[T.O_PGD_Y].toFixed(3), pgdF: +t[T.O_PGD_F].toFixed(4),
      pgdPathX: f32(OFF.OP_PGDX, 16), pgdPathY: f32(OFF.OP_PGDY, 16),
      rootX: +t[T.O_ROOT_X].toFixed(5), rootFx: +t[T.O_ROOT_FX].toFixed(6), rootIters: Math.round(t[T.O_ROOT_IT]),
      lpStatusCode: lpStat, lpStatus: LP_STATUS[lpStat] || "Optimal",
      lpX: +t[T.O_LP_X].toFixed(3), lpY: +t[T.O_LP_Y].toFixed(3), lpZ: +t[T.O_LP_Z].toFixed(3), lpPivots: Math.round(t[T.O_LP_PIV]),
      evals: Math.round(t[T.O_EVALS]),
    };
  }

  function readOde() {
    const t = tel();
    const phsys = Math.round(t[T.D_PHSYS]);
    return {
      preset: Math.round(t[T.D_PRESET]),
      ecc: +t[T.D_ECC].toFixed(2),
      dt: +t[T.D_DT].toFixed(3),
      phaseSys: phsys, phaseSysName: PH_NAMES[phsys] || "Van der Pol",
      vdpMu: +t[T.D_VDP_MU].toFixed(2),
      stiffLam: +t[T.D_LAM].toFixed(1),
      eventZeta: +t[T.D_ZETA].toFixed(2),
      keplerE0: +t[T.D_KEP_E0].toFixed(4),
      verletMaxDE: +t[T.D_DE_VER].toFixed(5),
      rk4MaxDE: +t[T.D_DE_RK].toFixed(5),
      verletMaxDL: +t[T.D_DL_VER].toFixed(5),
      explicitStable: t[T.D_EE_STAB] > 0.5,
      hLam: +(t[T.D_DT] * t[T.D_LAM]).toFixed(2),
      beMaxErr: +t[T.D_BE_ERR].toFixed(4),
      trapMaxErr: +t[T.D_TR_ERR].toFixed(4),
      eventT: +t[T.D_EVT_T].toFixed(4),
      eventV: +t[T.D_EVT_V].toFixed(4),
      eventFound: t[T.D_EVT_OK] > 0.5,
      kepVx: f32(OFF.OD_KX, 64), kepVy: f32(OFF.OD_KY, 64),
      kepRx: f32(OFF.OD_KRX, 64), kepRy: f32(OFF.OD_KRY, 64),
      driftVerlet: f32(OFF.OD_EV, 64), driftRk4: f32(OFF.OD_ER, 64),
      phaseX: f32(OFF.OD_PHX, 128), phaseY: f32(OFF.OD_PHY, 128),
      stiffExact: f32(OFF.OD_ST_EX, 24), stiffEE: f32(OFF.OD_ST_EE, 24),
      stiffBE: f32(OFF.OD_ST_BE, 24), stiffTR: f32(OFF.OD_ST_TR, 24),
      eventWave: f32(OFF.OD_EVT_X, 32),
      evals: Math.round(t[T.D_EVALS]),
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true, mode, modeName: MODES[mode] || "stats",
      frame: Math.round(t[T.FRAME]), running: t[T.RUN] > 0.5, time: +t[T.TIME].toFixed(3),
      hash: hex32(wasm.get_hash()), edges, reducedMotion,
      imports: importCount, exports: exportCount, wasmBytes,
      mcpCommands: Math.round(t[T.MCP_CMDS]), mcpCode: Math.round(t[T.MCP_CODE]),
      stats: readStats(), linalg: readLinalg(), opt: readOpt(), ode: readOde(),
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

  function dispatch(action, payload) {
    if (!wasm) return null;
    const t = tel();
    if (action === "mode") wasm.set_mode(Number(payload) || 0);
    else if (action === "toggle_run") wasm.set_run(t[T.RUN] > 0.5 ? 0 : 1);
    else if (action === "run") wasm.set_run(payload ? 1 : 0);
    else if (action === "step") wasm.step_studio(Number(payload) || 0.02);
    else if (action === "reset") wasm.init_studio(5900);
    else if (action === "s_sig") wasm.set_param(5, 1.8);
    else if (action === "s_null") wasm.set_param(5, 0.0);
    else if (action === "s_chi") wasm.set_param(1, 2);
    else if (action === "l_spd") wasm.set_param(10, 0);
    else if (action === "l_hilb") wasm.set_param(10, 1);
    else if (action === "l_sing") wasm.set_param(10, 3);
    else if (action === "o_bfgs") wasm.set_param(21, 0);
    else if (action === "o_nm") wasm.set_param(21, 1);
    else if (action === "o_inf") wasm.set_param(28, t[T.O_LP_INFEAS] > 0.5 ? 0 : 1);
    else if (action === "d_vdp") wasm.set_param(33, 0);
    else if (action === "d_lor") wasm.set_param(33, 1);
    else if (action === "d_stiff") wasm.set_param(30, 2);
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "sci_compute_studio", version: "1.0.0" }, capabilities: { tools: {} } };
    } else if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      result = { tools: TOOLS };
    } else if (method === "tools/call") {
      const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
      if (name === "get_state") { wasm.mcp_exec(6, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_mode") { const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase()); wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_param") { const pid = resolveParamId(a.id); const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value)); result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] }; }
      else if (name === "eval_stats") { wasm.mcp_exec(8, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readStats()) }] }; }
      else if (name === "eval_linalg") { wasm.mcp_exec(9, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readLinalg()) }] }; }
      else if (name === "eval_opt") { wasm.mcp_exec(10, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readOpt()) }] }; }
      else if (name === "eval_ode") { wasm.mcp_exec(11, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readOde()) }] }; }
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
    const t = tel();
    const mode = wasm.get_mode();
    setText("b-hash", hex32(wasm.get_hash()));
    setText("btn-run", t[T.RUN] > 0.5 ? "Pause" : "Play");
    setText("ctl-sub", `mode=${MODES[mode]}`);
    const titleEl = $("ctl-title");
    if (titleEl && titleEl.firstChild) titleEl.firstChild.nodeValue = `${MODE_TITLES[mode]} `;
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      const tab = $(`mode-${i}`); if (tab) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
      toggleClass(`grp-${i}`, "hidden", i !== mode);
    }

    setText("k0-v", `R²=${t[T.S_OLS_R2].toFixed(3)} · t=${t[T.S_T_STAT].toFixed(2)} (p=${t[T.S_T_PVAL].toFixed(3)})`);
    setText("k1-v", `rank=${Math.round(t[T.L_RANK])} · κ₂=${t[T.L_COND2].toFixed(1)} · ${t[T.L_CHOL_OK] > 0.5 ? "SPD" : "NO-CHOL"}`);
    setText("k2-v", `f*=${t[T.O_OPT_FX].toFixed(4)} · LP ${t[T.O_LP_STAT] > 0.5 ? "INFEAS" : "z=" + t[T.O_LP_Z].toFixed(1)}`);
    setText("k3-v", `ΔE_V=${t[T.D_DE_VER].toFixed(4)} · t_evt=${t[T.D_EVT_T].toFixed(2)}s`);

    setVal("ctl-s-preset", String(Math.round(t[T.S_PRESET])));
    setVal("ctl-s-dist", String(Math.round(t[T.S_DIST])));
    setVal("ctl-s-df", String(Math.round(t[T.S_DF]))); setText("v-s-df", t[T.S_DF].toFixed(1));
    setVal("ctl-s-slope", t[T.S_SLOPE].toFixed(1)); setText("v-s-slope", t[T.S_SLOPE].toFixed(2));
    setVal("ctl-s-noise", t[T.S_NOISE].toFixed(2)); setText("v-s-noise", t[T.S_NOISE].toFixed(2));
    setVal("ctl-s-delta", t[T.S_DELTA].toFixed(1)); setText("v-s-delta", t[T.S_DELTA].toFixed(2));

    setVal("ctl-l-preset", String(Math.round(t[T.L_PRESET])));
    setVal("ctl-l-diag", t[T.L_DIAG].toFixed(2)); setText("v-l-diag", t[T.L_DIAG].toFixed(2));
    setVal("ctl-l-skew", t[T.L_SKEW].toFixed(2)); setText("v-l-skew", t[T.L_SKEW].toFixed(2));
    setVal("ctl-l-tol", t[T.L_TOL].toFixed(3)); setText("v-l-tol", t[T.L_TOL].toFixed(3));

    setVal("ctl-o-preset", String(Math.round(t[T.O_PRESET])));
    setVal("ctl-o-solver", String(Math.round(t[T.O_SOLVER])));
    setVal("ctl-o-x0", t[T.O_X0].toFixed(1)); setText("v-o-x0", t[T.O_X0].toFixed(2));
    setVal("ctl-o-y0", t[T.O_Y0].toFixed(1)); setText("v-o-y0", t[T.O_Y0].toFixed(2));
    setVal("ctl-o-box", t[T.O_BOX].toFixed(1)); setText("v-o-box", t[T.O_BOX].toFixed(2));
    setVal("ctl-o-ba", t[T.O_BRENT_A].toFixed(1)); setText("v-o-ba", t[T.O_BRENT_A].toFixed(1));
    setVal("ctl-o-c0", t[T.O_LP_C0].toFixed(1)); setText("v-o-c0", t[T.O_LP_C0].toFixed(1));
    setVal("ctl-o-c1", t[T.O_LP_C1].toFixed(1)); setText("v-o-c1", t[T.O_LP_C1].toFixed(1));
    const infOn = t[T.O_LP_INFEAS] > 0.5;
    setText("btn-o-inf", `LP: ${infOn ? "INFEASIBLE" : "Feasible"}`); toggleClass("btn-o-inf", "fault", infOn);

    setVal("ctl-d-preset", String(Math.round(t[T.D_PRESET])));
    setVal("ctl-d-phsys", String(Math.round(t[T.D_PHSYS])));
    setVal("ctl-d-ecc", t[T.D_ECC].toFixed(2)); setText("v-d-ecc", t[T.D_ECC].toFixed(2));
    setVal("ctl-d-dt", t[T.D_DT].toFixed(2)); setText("v-d-dt", t[T.D_DT].toFixed(2));
    setVal("ctl-d-mu", t[T.D_VDP_MU].toFixed(1)); setText("v-d-mu", t[T.D_VDP_MU].toFixed(2));
    setVal("ctl-d-lam", String(Math.round(t[T.D_LAM]))); setText("v-d-lam", String(Math.round(t[T.D_LAM])));
    setVal("ctl-d-zeta", t[T.D_ZETA].toFixed(2)); setText("v-d-zeta", t[T.D_ZETA].toFixed(2));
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
    wasm.init_studio(5900);
    return { importCount, exportCount, wasmBytes, exports: exportsList.map((e) => e.name) };
  }

  const api = {
    snapshot, setMode, step, dispatch, setParam,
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

  function drawStats() {
    const s = readStats();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`STATS & PROB  ·  ${s.distName.toUpperCase()} (df=${s.df})  ·  OLS R²=${s.olsR2}  ·  WELCH t=${s.welchT} (p=${s.welchP})`, 16, 26);
    ctx.fillStyle = s.welchP < 0.05 ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(`KS D=${s.ksD} (p=${s.ksP})  Bootstrap 95% CI=[${s.bootLo}, ${s.bootHi}] (mean=${s.bootMean}, se=${s.bootSe})  OLS y=${s.olsIntercept}+${s.olsSlope}x`, 16, 44);

    // Top Left: PDF & CDF Curves
    const ty = 56, th = Math.floor((H - 126) * 0.52), lw = Math.floor((W - 40) * 0.55);
    panel(16, ty, lw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`${s.distName.toUpperCase()} PDF (orange) & CDF (cyan) · 64 pts`, 28, ty + 18);
    const gx = 32, gy = ty + 28, gw = lw - 32, gh = th - 46;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    let maxP = 0.05;
    for (let i = 0; i < 64; i++) maxP = Math.max(maxP, s.curvePdf[i]);
    ctx.strokeStyle = C.info; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let i = 0; i < 64; i++) {
      const x = gx + (i / 63) * gw, y = gy + gh - Math.min(1, s.curveCdf[i]) * (gh - 4);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 64; i++) {
      const x = gx + (i / 63) * gw, y = gy + gh - (s.curvePdf[i] / maxP) * (gh - 6);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = C.muted;
    ctx.fillText(s.dist === 2 ? "x=0" : "x=-4", gx, gy + gh + 12);
    ctx.fillText(s.dist === 2 ? "x=20" : "x=+4", gx + gw - 28, gy + gh + 12);

    // Top Right: OLS Scatter + Fit
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, ty, rw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`OLS REGRESSION (n=16 · R²=${s.olsR2} · RMSE=${s.olsRmse})`, rx + 12, ty + 18);
    const ox = rx + 16, oy = ty + 28, ow = rw - 32, oh = th - 46;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(ox, oy, ow, oh);
    let ymin = -4, ymax = 4;
    for (let i = 0; i < 16; i++) { ymin = Math.min(ymin, s.olsY[i] - 0.5); ymax = Math.max(ymax, s.olsY[i] + 0.5); }
    const mapOx = (v) => ox + ((v + 2.2) / 4.4) * ow;
    const mapOy = (v) => oy + oh - ((v - ymin) / Math.max(1e-3, ymax - ymin)) * oh;
    ctx.strokeStyle = C.ok; ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(mapOx(-2), mapOy(s.olsIntercept - 2 * s.olsSlope));
    ctx.lineTo(mapOx(2), mapOy(s.olsIntercept + 2 * s.olsSlope));
    ctx.stroke(); ctx.lineWidth = 1;
    for (let i = 0; i < 16; i++) {
      const px = mapOx(s.olsX[i]), py = mapOy(s.olsY[i]);
      const fy = mapOy(s.olsIntercept + s.olsSlope * s.olsX[i]);
      ctx.strokeStyle = "#485258"; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, fy); ctx.stroke();
      ctx.fillStyle = C.signal; ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
    }

    // Bottom Left: Bootstrap 95% CI Histogram
    const by = ty + th + 8, bh = H - by - 26;
    panel(16, by, lw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`BOOTSTRAP MEAN DISTRIBUTION (B=64 · 95% CI [${s.bootLo}, ${s.bootHi}])`, 28, by + 18);
    const hx = 28, hy = by + 28, hw = lw - 24, hh = bh - 44;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(hx, hy, hw, hh);
    const maxH = Math.max(1, ...s.bootHist);
    const bw = hw / 16;
    for (let i = 0; i < 16; i++) {
      const barH = (s.bootHist[i] / maxH) * (hh - 6);
      ctx.fillStyle = i >= 1 && i <= 14 ? C.ok : C.warn;
      ctx.fillRect(hx + i * bw + 1, hy + hh - barH, Math.max(3, bw - 3), barH);
    }
    ctx.fillStyle = C.muted; ctx.fillText(`lo=${s.bootLo}`, hx, hy + hh + 12);
    ctx.fillText(`mean=${s.bootMean}`, hx + hw * 0.42, hy + hh + 12);
    ctx.fillText(`hi=${s.bootHi}`, hx + hw - 52, hy + hh + 12);

    // Bottom Right: Hypothesis Test Summary Cards
    panel(rx, by, rw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("INFERENCE RECEIPT (bm_stats_prob)", rx + 12, by + 18);
    const rows = [
      ["Welch t-stat", `${s.welchT} (df=${s.welchDf})`, C.ink],
      ["Welch p-val", `${s.welchP} ${s.welchP < 0.05 ? "[SIG]" : "[NULL]"}`, s.welchP < 0.05 ? C.ok : C.warn],
      ["KS 2-Sample", `D=${s.ksD} (p=${s.ksP})`, s.ksP < 0.05 ? C.ok : C.info],
      ["Bootstrap SE", `${s.bootSe} (B=64)`, C.info],
      ["OLS Slope", `b1=${s.olsSlope} (true=${s.slopeIn})`, C.signal],
    ];
    rows.forEach(([k, v, col], i) => {
      const y = by + 38 + i * Math.min(28, (bh - 42) / 5);
      ctx.fillStyle = C.muted; ctx.fillText(k, rx + 12, y);
      ctx.fillStyle = col; ctx.fillText(v, rx + 112, y);
    });
  }

  function drawMat4(x, y, w, h, title, vals, accentCol) {
    panel(x, y, w, h, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM; ctx.fillText(title, x + 10, y + 17);
    const gx = x + 10, gy = y + 25, cw = (w - 20) / 4, ch = (h - 33) / 4;
    let maxA = 0.2;
    for (let i = 0; i < 16; i++) maxA = Math.max(maxA, Math.abs(vals[i]));
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const v = vals[r * 4 + c];
        const a = Math.min(0.65, (Math.abs(v) / maxA) * 0.55);
        ctx.fillStyle = v >= 0 ? `rgba(155,216,178,${a.toFixed(2)})` : `rgba(255,113,61,${a.toFixed(2)})`;
        ctx.fillRect(gx + c * cw + 1, gy + r * ch + 1, cw - 2, ch - 2);
        ctx.strokeStyle = "#22282d"; ctx.strokeRect(gx + c * cw + 1, gy + r * ch + 1, cw - 2, ch - 2);
        ctx.fillStyle = Math.abs(v) < 1e-4 ? C.muted : C.ink;
        ctx.fillText(v.toFixed(2), gx + c * cw + 6, gy + r * ch + ch * 0.64);
      }
    }
    ctx.fillStyle = accentCol; ctx.fillRect(x, y, w, 2);
  }

  function drawLinalg() {
    const l = readLinalg();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`DENSE LINALG 4×4  ·  ${l.presetName.toUpperCase()}  ·  RANK=${l.rank}/4  ·  cond2=${l.cond2}`, 16, 26);
    ctx.fillStyle = l.cholOk ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(`det=${l.det}  tr=${l.trace}  LU=${l.luOk ? "OK" : "SING"} (res=${l.luResidual})  Chol=${l.cholOk ? "SPD_OK" : "REJECT"}  QR_orth=${l.qrOrthErr}  pinv_err=${l.pinvErr}`, 16, 44);

    const ty = 56, th = Math.floor((H - 126) * 0.52), mw = Math.floor((W - 40) * 0.5);
    drawMat4(16, ty, mw, th, `MATRIX A (diag=${l.diagShift}, skew=${l.skew})`, l.matA, C.signal);
    drawMat4(24 + mw, ty, W - 40 - mw, th, `MOORE-PENROSE pinv(A) (tol=${l.pinvTol}, err=${l.pinvErr})`, l.matPinv, C.info);

    const by = ty + th + 8, bh = H - by - 26;
    // Bottom Left: SVD Singular Values & Symmetric Eigenvalues Bar Chart
    panel(16, by, mw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("SVD SINGULAR VALUES σᵢ (orange) & SYMMETRIC EIGENVALUES λᵢ (cyan)", 28, by + 18);
    const maxS = Math.max(1.0, ...l.singularValues, ...l.eigVals.map(Math.abs));
    for (let i = 0; i < 4; i++) {
      const y = by + 36 + i * Math.min(36, (bh - 42) / 4);
      const sv = l.singularValues[i], ev = l.eigVals[i];
      ctx.fillStyle = C.sec; ctx.fillText(`σ${i}=${sv.toFixed(3)}`, 28, y + 9);
      ctx.fillStyle = sv > l.pinvTol ? C.signal : C.fault;
      ctx.fillRect(108, y, Math.max(2, (sv / maxS) * (mw - 210)), 10);
      ctx.fillStyle = C.info; ctx.fillText(`λ${i}=${ev.toFixed(2)}`, mw - 84, y + 9);
    }

    // Bottom Right: LU / Cholesky / QR Verification Panel
    const rx = 24 + mw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, l.luOk ? C.rule : C.warn);
    ctx.fillStyle = C.muted; ctx.fillText("FACTORIZATION DIAGNOSTICS (bm_linalg_dense)", rx + 12, by + 18);
    const items = [
      ["LU Solve Ax=b", l.luOk ? `x=[${l.vecX.map((v) => v.toFixed(2)).join(", ")}]` : "SINGULAR PIVOT", l.luOk ? C.ok : C.fault],
      ["LU Residual", `||Ax-b||₂ = ${l.luResidual}`, l.luResidual < 1e-3 ? C.ok : C.warn],
      ["Cholesky L·Lᵀ", l.cholOk ? `SPD PASS (L00=${l.matL[0].toFixed(2)}, L33=${l.matL[15].toFixed(2)})` : "REJECTED (non-SPD)", l.cholOk ? C.ok : C.warn],
      ["QR MGS", `||QᵀQ-I||=${l.qrOrthErr}  ||QR-A||=${l.qrRecErr}`, C.info],
      ["Condition κ₂", `σ₀/σ₃ = ${l.cond2}  rank=${l.rank}/4`, l.cond2 < 100 ? C.ok : C.fault],
    ];
    items.forEach(([k, v, col], i) => {
      const y = by + 38 + i * Math.min(28, (bh - 42) / 5);
      ctx.fillStyle = C.muted; ctx.fillText(k, rx + 12, y);
      ctx.fillStyle = col; ctx.fillText(v, rx + 114, y);
    });
  }

  function drawOpt() {
    const o = readOpt();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`OPT & LP  ·  ${o.solverName.toUpperCase()} ROSENBROCK (${o.iters} it)  ·  LP=${o.lpStatus.toUpperCase()} (z=${o.lpZ})`, 16, 26);
    ctx.fillStyle = o.converged ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(`x*=(${o.optX},${o.optY}) f*=${o.optFx}  PGD=(${o.pgdX},${o.pgdY})  Brent root=${o.rootX} (f=${o.rootFx}, ${o.rootIters}it)  LP=(${o.lpX},${o.lpY})`, 16, 44);

    // Top Left: Rosenbrock Trajectory in [-2, 2] x [-1, 2.5]
    const ty = 56, th = Math.floor((H - 126) * 0.56), lw = Math.floor((W - 40) * 0.55);
    panel(16, ty, lw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`ROSENBROCK VALLEY f(x,y)=(1-x)²+100(y-x²)² · ${o.solverName} PATH`, 28, ty + 18);
    const gx = 28, gy = ty + 28, gw = lw - 24, gh = th - 42;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    const mapRx = (x) => gx + ((x + 2.0) / 4.0) * gw;
    const mapRy = (y) => gy + gh - ((y + 1.0) / 3.5) * gh;
    // Draw banana valley parabola y = x^2
    ctx.strokeStyle = "#2b3338"; ctx.setLineDash([4, 3]); ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const xv = -1.6 + (i / 40) * 3.2, yv = xv * xv;
      const px = mapRx(xv), py = mapRy(yv);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.setLineDash([]);
    // Target minimum (1, 1)
    ctx.fillStyle = C.ok; ctx.beginPath(); ctx.arc(mapRx(1), mapRy(1), 5, 0, Math.PI * 2); ctx.fill();
    // Solver path
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < o.pathX.length; i++) {
      const px = mapRx(o.pathX[i]), py = mapRy(o.pathY[i]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = C.warn; ctx.beginPath(); ctx.arc(mapRx(o.x0), mapRy(o.y0), 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.info; ctx.beginPath(); ctx.arc(mapRx(o.optX), mapRy(o.optY), 4, 0, Math.PI * 2); ctx.fill();

    // Top Right: 2-Phase Simplex LP Feasible Polygon
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, ty, rw, th, C.face, o.lpStatusCode === 0 ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText(`2-PHASE SIMPLEX LP (max ${o.lpC0}x+${o.lpC1}y · ${o.lpStatus})`, rx + 12, ty + 18);
    const lx = rx + 24, ly = ty + 28, lW = rw - 40, lH = th - 44;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(lx, ly, lW, lH);
    const mapLx = (v) => lx + (v / 6.5) * lW;
    const mapLy = (v) => ly + lH - (v / 6.5) * lH;
    if (o.lpStatusCode === 0) {
      const poly = [[0, 0], [5, 0], [4, 2], [2, 4], [0, 5]];
      ctx.fillStyle = "rgba(155,216,178,0.16)"; ctx.strokeStyle = C.ok; ctx.beginPath();
      poly.forEach(([px, py], i) => { if (i === 0) ctx.moveTo(mapLx(px), mapLy(py)); else ctx.lineTo(mapLx(px), mapLy(py)); });
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.signal; ctx.beginPath(); ctx.arc(mapLx(o.lpX), mapLy(o.lpY), 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.ink; ctx.fillText(`opt=(${o.lpX},${o.lpY}) z=${o.lpZ}`, lx + 8, ly + 16);
    } else {
      ctx.fillStyle = C.fault; ctx.fillText("PHASE 1 CERTIFIED INFEASIBLE (x+y<=6 & x+y>=8)", lx + 8, ly + lH * 0.5);
    }

    // Bottom Left: PGD Box-Constrained Trajectory
    const by = ty + th + 8, bh = H - by - 26;
    panel(16, by, lw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`PGD BOX PROJECTION (|x|,|y| <= ${o.boxRadius} · target=(1.8,-1.4))`, 28, by + 18);
    const bx = 28, bY = by + 28, bw = lw - 24, bH = bh - 40;
    const mapBx = (v) => bx + ((v + 2.6) / 5.2) * bw;
    const mapBy = (v) => bY + bH - ((v + 2.6) / 5.2) * bH;
    ctx.strokeStyle = C.info; ctx.strokeRect(mapBx(-o.boxRadius), mapBy(o.boxRadius), mapBx(o.boxRadius) - mapBx(-o.boxRadius), mapBy(-o.boxRadius) - mapBy(o.boxRadius));
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < o.pgdPathX.length; i++) {
      const px = mapBx(o.pgdPathX[i]), py = mapBy(o.pgdPathY[i]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = C.ok; ctx.beginPath(); ctx.arc(mapBx(o.pgdX), mapBy(o.pgdY), 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.warn; ctx.beginPath(); ctx.arc(mapBx(1.8), mapBy(-1.4), 3.5, 0, Math.PI * 2); ctx.fill();

    // Bottom Right: Brent Root + Solver Summary
    panel(rx, by, rw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("BRENT ROOT & CONVERGENCE (bm_opt_solver)", rx + 12, by + 18);
    const rows = [
      ["Rosenbrock", `${o.converged ? "CONVERGED" : "ITERATING"} f*=${o.optFx}`, o.converged ? C.ok : C.warn],
      ["PGD Box", `x*=(${o.pgdX}, ${o.pgdY}) f=${o.pgdF}`, C.info],
      ["Brent g(x)=0", `x³-${o.brentA}x-1=0 → r=${o.rootX}`, C.ok],
      ["Brent |g(r)|", `${Math.abs(o.rootFx).toExponential(1)} (${o.rootIters} iters)`, C.sec],
      ["Simplex LP", `${o.lpStatus} · ${o.lpPivots} pivots · z=${o.lpZ}`, o.lpStatusCode === 0 ? C.ok : C.fault],
    ];
    rows.forEach(([k, v, col], i) => {
      const y = by + 38 + i * Math.min(26, (bh - 42) / 5);
      ctx.fillStyle = C.muted; ctx.fillText(k, rx + 12, y);
      ctx.fillStyle = col; ctx.fillText(v, rx + 102, y);
    });
  }

  function drawOde() {
    const d = readOde();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`ODE & SYMPLECTIC  ·  KEPLER e=${d.ecc} dt=${d.dt}  ·  ${d.phaseSysName.toUpperCase()}  ·  STIFF hλ=${d.hLam}`, 16, 26);
    ctx.fillStyle = d.explicitStable ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(`Verlet max|ΔE|=${d.verletMaxDE} (|ΔL|=${d.verletMaxDL})  RK4 max|ΔE|=${d.rk4MaxDE}  EE=${d.explicitStable ? "STABLE" : "BLOWUP"}  BE_err=${d.beMaxErr}  Event t=${d.eventT}s`, 16, 44);

    // Top Left: Kepler Orbit (Verlet green vs RK4 orange)
    const ty = 56, th = Math.floor((H - 126) * 0.54), lw = Math.floor((W - 40) * 0.5);
    panel(16, ty, lw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`KEPLER ORBIT: VELOCITY-VERLET (green) vs RK4 (orange) · E₀=${d.keplerE0}`, 28, ty + 18);
    const cx = 16 + lw * 0.58, cy = ty + th * 0.54, sc = Math.min(lw, th) * 0.27;
    ctx.fillStyle = C.warn; ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.signal; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i < 64; i++) { const x = cx + d.kepRx[i] * sc, y = cy - d.kepRy[i] * sc; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    ctx.strokeStyle = C.ok; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 64; i++) { const x = cx + d.kepVx[i] * sc, y = cy - d.kepVy[i] * sc; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke(); ctx.lineWidth = 1;

    // Top Right: Phase Portrait (Van der Pol or Lorenz)
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, ty, rw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`${d.phaseSysName.toUpperCase()} PHASE PORTRAIT (128 RK4 pts)`, rx + 12, ty + 18);
    const px0 = rx + 16, py0 = ty + 28, pw = rw - 32, ph = th - 40;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(px0, py0, pw, ph);
    let minX = d.phaseX[0], maxX = d.phaseX[0], minY = d.phaseY[0], maxY = d.phaseY[0];
    for (let i = 1; i < 128; i++) {
      minX = Math.min(minX, d.phaseX[i]); maxX = Math.max(maxX, d.phaseX[i]);
      minY = Math.min(minY, d.phaseY[i]); maxY = Math.max(maxY, d.phaseY[i]);
    }
    const sx = Math.max(1e-3, maxX - minX), sy = Math.max(1e-3, maxY - minY);
    ctx.strokeStyle = C.info; ctx.lineWidth = 1.8; ctx.beginPath();
    for (let i = 0; i < 128; i++) {
      const x = px0 + ((d.phaseX[i] - minX) / sx) * (pw - 8) + 4;
      const y = py0 + ph - ((d.phaseY[i] - minY) / sy) * (ph - 8) - 4;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.lineWidth = 1;

    // Bottom Left: Stiff Dahlquist Comparison (Exact, BE, Trap, EE)
    const by = ty + th + 8, bh = H - by - 26;
    panel(16, by, lw, bh, C.face, d.explicitStable ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText(`STIFF DAHLQUIST y'=-${d.stiffLam}y (hλ=${d.hLam} · EE=${d.explicitStable ? "OK" : "UNSTABLE"}, BE=A-STABLE)`, 28, by + 18);
    const sx0 = 28, sy0 = by + 28, sw = lw - 24, sh = bh - 42;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(sx0, sy0, sw, sh);
    const mapSy = (v) => sy0 + sh * 0.72 - Math.max(-1.5, Math.min(1.5, v)) * (sh * 0.42);
    const drawCurve = (arr, col, width) => {
      ctx.strokeStyle = col; ctx.lineWidth = width; ctx.beginPath();
      for (let i = 0; i < 24; i++) { const x = sx0 + (i / 23) * sw, y = mapSy(arr[i]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.stroke();
    };
    drawCurve(d.stiffEE, C.fault, 1.4);
    drawCurve(d.stiffTR, C.info, 1.5);
    drawCurve(d.stiffBE, C.ok, 2.0);
    drawCurve(d.stiffExact, C.warn, 1.2);
    ctx.lineWidth = 1;

    // Bottom Right: Event Zero-Crossing Waveform & Metrics
    panel(rx, by, rw, bh, C.face, d.eventFound ? C.ok : C.warn);
    ctx.fillStyle = C.muted; ctx.fillText(`ZERO-CROSSING EVENT (ζ=${d.eventZeta} · t*=${d.eventT}s, v*=${d.eventV})`, rx + 12, by + 18);
    const ex0 = rx + 16, ey0 = by + 28, ew = rw - 32, eh = bh - 46;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(ex0, ey0, ew, eh);
    const zy = ey0 + eh * 0.5;
    ctx.strokeStyle = "#3a4248"; ctx.beginPath(); ctx.moveTo(ex0, zy); ctx.lineTo(ex0 + ew, zy); ctx.stroke();
    ctx.strokeStyle = C.ok; ctx.lineWidth = 1.8; ctx.beginPath();
    for (let i = 0; i < 32; i++) {
      const x = ex0 + (i / 31) * ew, y = zy - d.eventWave[i] * (eh * 0.42);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.lineWidth = 1;
    if (d.eventFound) {
      const mx = ex0 + Math.min(1, d.eventT / (31 * 0.08)) * ew;
      ctx.fillStyle = C.signal; ctx.beginPath(); ctx.arc(mx, zy, 5, 0, Math.PI * 2); ctx.fill();
    }
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawStats();
    else if (mode === 1) drawLinalg();
    else if (mode === 2) drawOpt();
    else drawOde();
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

    bindSel("ctl-s-preset", "stats_preset"); bindSel("ctl-s-dist", "stats_dist");
    bind("ctl-s-df", "stats_df"); bind("ctl-s-slope", "stats_slope");
    bind("ctl-s-noise", "stats_noise"); bind("ctl-s-delta", "stats_delta");
    $("btn-s-sig").addEventListener("click", () => dispatch("s_sig"));
    $("btn-s-null").addEventListener("click", () => dispatch("s_null"));
    $("btn-s-chi").addEventListener("click", () => dispatch("s_chi"));

    bindSel("ctl-l-preset", "linalg_preset");
    bind("ctl-l-diag", "linalg_diag"); bind("ctl-l-skew", "linalg_skew"); bind("ctl-l-tol", "linalg_tol");
    $("btn-l-spd").addEventListener("click", () => dispatch("l_spd"));
    $("btn-l-hilb").addEventListener("click", () => dispatch("l_hilb"));
    $("btn-l-sing").addEventListener("click", () => dispatch("l_sing"));

    bindSel("ctl-o-preset", "opt_preset"); bindSel("ctl-o-solver", "opt_solver");
    bind("ctl-o-x0", "opt_x0"); bind("ctl-o-y0", "opt_y0");
    bind("ctl-o-box", "opt_box"); bind("ctl-o-ba", "opt_brent_a");
    bind("ctl-o-c0", "opt_lp_c0"); bind("ctl-o-c1", "opt_lp_c1");
    $("btn-o-bfgs").addEventListener("click", () => dispatch("o_bfgs"));
    $("btn-o-nm").addEventListener("click", () => dispatch("o_nm"));
    $("btn-o-inf").addEventListener("click", () => dispatch("o_inf"));

    bindSel("ctl-d-preset", "ode_preset"); bindSel("ctl-d-phsys", "ode_phsys");
    bind("ctl-d-ecc", "ode_ecc"); bind("ctl-d-dt", "ode_dt");
    bind("ctl-d-mu", "ode_mu"); bind("ctl-d-lam", "ode_lam"); bind("ctl-d-zeta", "ode_zeta");
    $("btn-d-vdp").addEventListener("click", () => dispatch("d_vdp"));
    $("btn-d-lor").addEventListener("click", () => dispatch("d_lor"));
    $("btn-d-stiff").addEventListener("click", () => dispatch("d_stiff"));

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
      if ((Math.round(tel()[T.FRAME]) % 8) === 0) syncDom();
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
      const resp = await fetch("sci_compute_studio.wasm");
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
      if (out) out.textContent = JSON.stringify({ ready: true, protocolVersion: "2024-11-05", studio: "sci_compute_studio", tools: TOOLS.map((x) => x.name) }, null, 2);
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) { el.style.display = "block"; el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`; }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
