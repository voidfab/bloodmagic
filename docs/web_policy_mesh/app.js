(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["policy", "token", "rate", "circuit"];
  const MODE_TITLES = ["POLICY", "TOKEN CLAIMS", "RATE GOV", "CIRCUIT MESH"];
  const ROLES = ["guest", "viewer", "operator", "admin", "auditor"];
  const ENVS = ["dev", "staging", "prod"];
  const ACTIONS = ["mesh:read", "mesh:write", "policy:eval", "policy:delete", "secrets:read", "admin:rotate"];
  const DECISIONS = ["DEFAULT_DENY", "ALLOW", "EXPLICIT_DENY"];
  const RULE_NAMES = [
    "R0 ALLOW  {viewer+} mesh:read @internal",
    "R1 ALLOW  {op,admin} mesh:* @internal (mfa|!prod)",
    "R2 ALLOW  {op,adm,aud} policy:eval @internal",
    "R3 ALLOW  {admin} admin:* @10.20/16 & mfa",
    "R4 DENY   secrets:* | (prod & *:delete)",
    "R5 DENY   !cidr & !admin | 203.0.113/24 priv",
  ];
  const ALGS = ["ES256", "EdDSA", "RS256", "none", "HS256"];
  const AUDS = ["policy-mesh", "billing-api", "<missing>"];
  const SCOPES = ["mesh:read", "mesh:write", "policy:eval"];
  const T_ERRS = [
    "OK",
    "AlgNoneRejected",
    "AlgUnsupported",
    "TokenExpired",
    "NotYetValid",
    "WrongIssuer",
    "WrongAudience",
    "MissingScope",
    "MissingSignature",
  ];
  const R_ALGOS = ["TokenBucket", "LeakyBucket", "GCRA"];
  const R_ERRS = ["OK", "InvalidBurst", "InvalidRate", "InvalidCost", "OversizedCost"];
  const LB_NAMES = ["RoundRobin", "LeastInflight", "EwmaLatency"];
  const C_STATES = ["Closed", "Open", "HalfOpen"];
  const C_ERRS = ["OK", "AllBreakersOpen", "RetryBudgetExhausted"];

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
    p_role: 0, role: 0,
    p_action: 1, action: 1,
    p_ip0: 2, ip0: 2,
    p_ip1: 3, ip1: 3,
    p_ip2: 4, ip2: 4,
    p_ip3: 5, ip3: 5,
    p_mfa: 6, mfa: 6,
    p_env: 7, env: 7,
    p_deny_on: 8, deny_on: 8,
    p_cidr: 9, cidr: 9,
    t_alg: 10, alg: 10,
    t_now: 11, now: 11,
    t_exp: 12, exp: 12,
    t_nbf: 13, nbf: 13,
    t_skew: 14, skew: 14,
    t_iss_ok: 15, iss_ok: 15,
    t_aud: 16, aud: 16,
    t_scopes: 17, scopes: 17,
    t_req_sc: 18, req_scope: 18,
    t_sig_on: 19, sig_present: 19,
    r_algo: 20, algo: 20,
    r_rate: 21, rate: 21,
    r_burst: 22, burst: 22,
    r_cost: 23, cost: 23,
    r_dt_ms: 24, dt_ms: 24,
    r_auto: 25, auto: 25,
    c_lb: 30, lb: 30,
    c_fthr: 31, fail_threshold: 31,
    c_cool: 32, cooldown_ms: 32,
    c_hok: 33, half_open_ok: 33,
    c_rpct: 34, retry_pct: 34,
    c_rmin: 35, retry_min: 35,
    c_rmax: 36, retry_max: 36,
    c_f0: 40, c_f1: 41, c_f2: 42, c_f3: 43,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    P_ROLE: 4, P_ACTION: 5, P_IP0: 6, P_IP1: 7, P_IP2: 8, P_IP3: 9, P_MFA: 10, P_ENV: 11,
    P_DENY_ON: 12, P_CIDR: 13, P_DEC: 14, P_RULE: 15, P_ALLOW_H: 16, P_DENY_H: 17,
    P_CIDR_OK: 18, P_EVALS: 19, P_PAT_LEN: 20, P_ERR: 21,
    T_ALG: 24, T_NOW: 25, T_EXP: 26, T_NBF: 27, T_SKEW: 28, T_ISS_OK: 29, T_AUD: 30,
    T_SCOPES: 31, T_REQ_SC: 32, T_SIG_ON: 33, T_SIG_LEN: 34, T_VALID: 35, T_ERR: 36,
    T_EVALS: 37, T_TTL: 38,
    R_ALGO: 44, R_RATE: 45, R_BURST: 46, R_COST: 47, R_DT_MS: 48, R_AUTO: 49,
    R_TOKENS: 50, R_LEVEL: 51, R_NOW: 52, R_RETRY: 53, R_ALLOWED: 54, R_DENIED: 55,
    R_GUARDED: 56, R_LAST: 57, R_ERR: 58,
    C_LB: 64, C_FTHR: 65, C_COOL: 66, C_HOK: 67, C_RPCT: 68, C_RMIN: 69, C_RMAX: 70,
    C_TOT: 71, C_OK: 72, C_FAIL: 73, C_REJ: 74, C_RETR: 75, C_RBUD: 76, C_BHIT: 77,
    C_LAST_B: 78, C_LAST_R: 79, C_OPEN_N: 80, C_ERR: 81,
    MCP_CMDS: 88, MCP_CODE: 89, MCP_OP: 90,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across Policy, Token Claims (redacted), Rate Gov, and Circuit Mesh.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (policy|token|rate|circuit or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "eval_policy", description: "Evaluate RBAC/ABAC policy (optionally with custom action string).", inputSchema: { type: "object", properties: { action: { type: "string" } } } },
    { name: "eval_token", description: "Validate wire/claims only (NO cryptographic signature verification).", inputSchema: { type: "object", properties: {} } },
    { name: "rate_step", description: "Send a request through TokenBucket/LeakyBucket/GCRA governor.", inputSchema: { type: "object", properties: { dt_ms: { type: "number" } } } },
    { name: "circuit_step", description: "Dispatch a request through the 4-backend breaker mesh.", inputSchema: { type: "object", properties: { dt_ms: { type: "number" } } } },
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
    for (let i = 0; i < maxLen; i++) out[i] = i < n ? enc[i] : 0;
    return n;
  }

  function readAscii(ptr, len) {
    const bytes = new Uint8Array(memory.buffer, ptr, len);
    let s = "";
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i] === 0) break;
      s += String.fromCharCode(bytes[i]);
    }
    return s;
  }

  function readPolicy() {
    const t = tel();
    const dec = Math.round(t[TEL.P_DEC]);
    const rule = Math.round(t[TEL.P_RULE]);
    const patLen = Math.round(t[TEL.P_PAT_LEN]);
    const matchArr = Array.from(new Uint32Array(memory.buffer, wasm.get_policy_match_ptr(), 6));
    const bitArr = Array.from(new Uint32Array(memory.buffer, wasm.get_policy_bit_ptr(), 6));
    const hist = Array.from(new Uint32Array(memory.buffer, wasm.get_policy_hist_ptr(), 32));
    return {
      roleId: Math.round(t[TEL.P_ROLE]),
      role: ROLES[Math.round(t[TEL.P_ROLE])] || "guest",
      actionText: patLen > 0 ? readAscii(wasm.get_pat_ptr(), patLen) : (ACTIONS[Math.round(t[TEL.P_ACTION])] || "mesh:read"),
      ip: `${Math.round(t[TEL.P_IP0])}.${Math.round(t[TEL.P_IP1])}.${Math.round(t[TEL.P_IP2])}.${Math.round(t[TEL.P_IP3])}`,
      mfa: t[TEL.P_MFA] > 0.5,
      env: ENVS[Math.round(t[TEL.P_ENV])] || "prod",
      denyRuleOn: t[TEL.P_DENY_ON] > 0.5,
      cidrMode: Math.round(t[TEL.P_CIDR]),
      cidrOk: t[TEL.P_CIDR_OK] > 0.5,
      decisionCode: dec,
      decision: DECISIONS[dec] || "DEFAULT_DENY",
      winningRule: rule === 255 ? null : rule,
      allowHits: Math.round(t[TEL.P_ALLOW_H]),
      denyHits: Math.round(t[TEL.P_DENY_H]),
      evals: Math.round(t[TEL.P_EVALS]),
      trace: RULE_NAMES.map((name, i) => ({ rule: i, name, status: matchArr[i], bits: bitArr[i] })),
      history: hist,
    };
  }

  function readToken() {
    const t = tel();
    const err = Math.round(t[TEL.T_ERR]);
    const flags = Array.from(new Uint32Array(memory.buffer, wasm.get_token_flags_ptr(), 6));
    const sigPresent = t[TEL.T_SIG_ON] > 0.5;
    return {
      verificationMode: "wire-claims-only (NO crypto verification)",
      signatureVerified: false,
      signature: sigPresent ? readAscii(wasm.get_token_redact_ptr(), 16) || "[REDACTED]" : "<missing>",
      signatureLength: Math.round(t[TEL.T_SIG_LEN]),
      alg: ALGS[Math.round(t[TEL.T_ALG])] || "ES256",
      now: Math.round(t[TEL.T_NOW]),
      exp: Math.round(t[TEL.T_EXP]),
      nbf: Math.round(t[TEL.T_NBF]),
      skewSec: Math.round(t[TEL.T_SKEW]),
      ttlSec: Math.round(t[TEL.T_TTL]),
      issuerOk: t[TEL.T_ISS_OK] > 0.5,
      aud: AUDS[Math.round(t[TEL.T_AUD])] || "policy-mesh",
      scopesMask: Math.round(t[TEL.T_SCOPES]),
      requiredScope: SCOPES[Math.round(t[TEL.T_REQ_SC])] || "policy:eval",
      claimsValid: t[TEL.T_VALID] > 0.5,
      errCode: err,
      err: T_ERRS[err] || "Unknown",
      evals: Math.round(t[TEL.T_EVALS]),
      gates: {
        alg: flags[0] === 0,
        issuer: flags[1] === 0,
        audience: flags[2] === 0,
        exp: flags[3] === 0,
        nbf: flags[4] === 0,
        scope: flags[5] === 0,
      },
      ok: err === 0,
    };
  }

  function readRate() {
    const t = tel();
    const err = Math.round(t[TEL.R_ERR]);
    const algoId = Math.round(t[TEL.R_ALGO]) % 3;
    return {
      algoId,
      algo: R_ALGOS[algoId],
      rate: +t[TEL.R_RATE].toFixed(1),
      burst: +t[TEL.R_BURST].toFixed(1),
      cost: +t[TEL.R_COST].toFixed(1),
      dtMs: Math.round(t[TEL.R_DT_MS]),
      autoSend: t[TEL.R_AUTO] > 0.5,
      tokens: +t[TEL.R_TOKENS].toFixed(2),
      level: +t[TEL.R_LEVEL].toFixed(2),
      nowMs: Math.round(t[TEL.R_NOW]),
      retryAfterMs: Math.round(t[TEL.R_RETRY]),
      allowed: Math.round(t[TEL.R_ALLOWED]),
      denied: Math.round(t[TEL.R_DENIED]),
      guarded: Math.round(t[TEL.R_GUARDED]),
      lastOutcome: Math.round(t[TEL.R_LAST]),
      levels: Array.from(new Float32Array(memory.buffer, wasm.get_rate_level_ptr(), 64)),
      outcomes: Array.from(new Uint32Array(memory.buffer, wasm.get_rate_allow_ptr(), 64)),
      retries: Array.from(new Float32Array(memory.buffer, wasm.get_rate_retry_ptr(), 64)),
      errCode: err,
      err: R_ERRS[err] || "Unknown",
      ok: err === 0,
    };
  }

  function readCircuit() {
    const t = tel();
    const err = Math.round(t[TEL.C_ERR]);
    const st = new Uint32Array(memory.buffer, wasm.get_circuit_state_ptr(), 4);
    const fl = new Uint32Array(memory.buffer, wasm.get_circuit_fails_ptr(), 4);
    const sc = new Uint32Array(memory.buffer, wasm.get_circuit_succ_ptr(), 4);
    const op = new Float32Array(memory.buffer, wasm.get_circuit_open_ptr(), 4);
    const inf = new Uint32Array(memory.buffer, wasm.get_circuit_infl_ptr(), 4);
    const ew = new Float32Array(memory.buffer, wasm.get_circuit_ewma_ptr(), 4);
    const rq = new Uint32Array(memory.buffer, wasm.get_circuit_reqs_ptr(), 4);
    const er = new Uint32Array(memory.buffer, wasm.get_circuit_errs_ptr(), 4);
    const pr = new Uint32Array(memory.buffer, wasm.get_circuit_probe_ptr(), 4);
    const backends = [];
    for (let i = 0; i < 4; i++) {
      backends.push({
        id: i,
        stateId: st[i],
        state: C_STATES[st[i]] || "Closed",
        fails: fl[i],
        halfOpenSucc: sc[i],
        openRemainingMs: Math.round(op[i]),
        inflight: inf[i],
        ewmaMs: +ew[i].toFixed(1),
        reqs: rq[i],
        errs: er[i],
        faultInjected: pr[i] !== 0,
      });
    }
    return {
      lbId: Math.round(t[TEL.C_LB]) % 3,
      lb: LB_NAMES[Math.round(t[TEL.C_LB]) % 3],
      failThreshold: Math.round(t[TEL.C_FTHR]),
      cooldownMs: Math.round(t[TEL.C_COOL]),
      halfOpenOk: Math.round(t[TEL.C_HOK]),
      retryPct: Math.round(t[TEL.C_RPCT]),
      retryBudget: Math.round(t[TEL.C_RBUD]),
      retriesUsed: Math.round(t[TEL.C_RETR]),
      budgetHit: t[TEL.C_BHIT] > 0.5,
      total: Math.round(t[TEL.C_TOT]),
      okCount: Math.round(t[TEL.C_OK]),
      failCount: Math.round(t[TEL.C_FAIL]),
      rejectedCount: Math.round(t[TEL.C_REJ]),
      openCount: Math.round(t[TEL.C_OPEN_N]),
      lastBackend: Math.round(t[TEL.C_LAST_B]),
      lastResult: Math.round(t[TEL.C_LAST_R]),
      backends,
      history: Array.from(new Uint32Array(memory.buffer, wasm.get_circuit_hist_ptr(), 64)),
      errCode: err,
      err: C_ERRS[err] || "Unknown",
      ok: err === 0,
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "policy",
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
      policy: readPolicy(),
      token: readToken(),
      rate: readRate(),
      circuit: readCircuit(),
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

  function evalPolicyAction(pat) {
    if (!wasm) return null;
    const n = writeUtf8(wasm.get_pat_ptr(), String(pat || ""), 48);
    wasm.policy_eval_pat(n);
    syncDom();
    render();
    return readPolicy();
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
    const h = wasm.step_studio(Number(dt) || 0.02);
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
    else if (action === "step") wasm.step_studio(Number(payload) || 0.02);
    else if (action === "reset") wasm.init_studio(5500);
    else if (action === "p_mfa") wasm.set_param(6, t[TEL.P_MFA] > 0.5 ? 0 : 1);
    else if (action === "p_deny") wasm.set_param(8, t[TEL.P_DENY_ON] > 0.5 ? 0 : 1);
    else if (action === "p_ext") {
      wasm.set_param(2, 203); wasm.set_param(3, 0); wasm.set_param(4, 113); wasm.set_param(5, 9);
    }
    else if (action === "p_eval") wasm.policy_eval();
    else if (action === "t_iss") wasm.set_param(15, t[TEL.T_ISS_OK] > 0.5 ? 0 : 1);
    else if (action === "t_sig") wasm.set_param(19, t[TEL.T_SIG_ON] > 0.5 ? 0 : 1);
    else if (action === "t_algnone") wasm.set_param(10, Math.round(t[TEL.T_ALG]) === 3 ? 0 : 3);
    else if (action === "t_exp") wasm.set_param(11, t[TEL.T_NOW] > t[TEL.T_EXP] + t[TEL.T_SKEW] ? 1000 : 1400);
    else if (action === "r_auto") wasm.set_param(25, t[TEL.R_AUTO] > 0.5 ? 0 : 1);
    else if (action === "r_send") wasm.rate_send(-1);
    else if (action === "r_burst0") wasm.set_param(22, t[TEL.R_BURST] < 1 ? 10 : 0);
    else if (action === "r_over") { wasm.set_param(22, 10); wasm.set_param(23, 18); wasm.rate_send(-1); }
    else if (action === "c_send") wasm.circuit_send(120);
    else if (action === "c_fault") {
      const b = Number(payload) % 4;
      const pr = new Uint32Array(memory.buffer, wasm.get_circuit_probe_ptr(), 4);
      wasm.circuit_inject(b, pr[b] ? 0 : 1);
    }
    else if (action === "c_all") { for (let i = 0; i < 4; i++) wasm.circuit_inject(i, 1); }
    else if (action === "c_heal") { for (let i = 0; i < 4; i++) wasm.circuit_inject(i, 0); }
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "policy_mesh_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "eval_policy") {
        if (typeof a.action === "string") evalPolicyAction(a.action);
        const rc = wasm.mcp_exec(8, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify({ code: rc, policy: readPolicy() }) }] };
      } else if (name === "eval_token") {
        const rc = wasm.mcp_exec(9, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify({ code: rc, token: readToken() }) }] };
      } else if (name === "rate_step") {
        const rc = wasm.mcp_exec(10, 0, a.dt_ms === undefined ? -1 : Number(a.dt_ms));
        result = { content: [{ type: "text", text: JSON.stringify({ code: rc, rate: readRate() }) }] };
      } else if (name === "circuit_step") {
        const rc = wasm.mcp_exec(11, 0, a.dt_ms === undefined ? 120 : Number(a.dt_ms));
        result = { content: [{ type: "text", text: JSON.stringify({ code: rc, circuit: readCircuit() }) }] };
      } else if (name === "step") {
        wasm.mcp_exec(4, 0, Number(a.dt || 0.02));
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

    const dec = DECISIONS[Math.round(t[TEL.P_DEC])] || "DEFAULT_DENY";
    const wr = Math.round(t[TEL.P_RULE]);
    setText("k0-v", `${dec}${wr === 255 ? "" : " R" + wr}`);
    const te = T_ERRS[Math.round(t[TEL.T_ERR])] || "OK";
    setText("k1-v", `wire:${te}`);
    const re = R_ERRS[Math.round(t[TEL.R_ERR])] || "OK";
    setText("k2-v", `${R_ALGOS[Math.round(t[TEL.R_ALGO]) % 3].slice(0, 5)} rt=${Math.round(t[TEL.R_RETRY])}ms ${re === "OK" ? "" : re}`);
    setText("k3-v", `open=${Math.round(t[TEL.C_OPEN_N])}/4 r=${Math.round(t[TEL.C_RETR])}/${Math.round(t[TEL.C_RBUD])}`);

    setVal("ctl-p-role", String(Math.round(t[TEL.P_ROLE])));
    setVal("ctl-p-env", String(Math.round(t[TEL.P_ENV])));
    setVal("ctl-p-action", String(Math.round(t[TEL.P_ACTION])));
    setVal("ctl-p-cidr", String(Math.round(t[TEL.P_CIDR])));
    setVal("ctl-p-ip0", String(Math.round(t[TEL.P_IP0])));
    setVal("ctl-p-ip1", String(Math.round(t[TEL.P_IP1])));
    setText("v-p-ip", `${Math.round(t[TEL.P_IP0])}.${Math.round(t[TEL.P_IP1])}.${Math.round(t[TEL.P_IP2])}.${Math.round(t[TEL.P_IP3])}`);
    const mfaOn = t[TEL.P_MFA] > 0.5;
    setText("btn-p-mfa", `MFA: ${mfaOn ? "ON" : "OFF"}`); toggleClass("btn-p-mfa", "ok", mfaOn);
    const denyOn = t[TEL.P_DENY_ON] > 0.5;
    setText("btn-p-deny", `DenyRule: ${denyOn ? "ON" : "OFF"}`); toggleClass("btn-p-deny", "warn", denyOn);

    setVal("ctl-t-alg", String(Math.round(t[TEL.T_ALG])));
    setVal("ctl-t-aud", String(Math.round(t[TEL.T_AUD])));
    setVal("ctl-t-now", String(Math.round(t[TEL.T_NOW]))); setText("v-t-now", String(Math.round(t[TEL.T_NOW])));
    setVal("ctl-t-exp", String(Math.round(t[TEL.T_EXP]))); setText("v-t-exp", String(Math.round(t[TEL.T_EXP])));
    setVal("ctl-t-nbf", String(Math.round(t[TEL.T_NBF]))); setText("v-t-nbf", String(Math.round(t[TEL.T_NBF])));
    setVal("ctl-t-skew", String(Math.round(t[TEL.T_SKEW]))); setText("v-t-skew", String(Math.round(t[TEL.T_SKEW])));
    setVal("ctl-t-req", String(Math.round(t[TEL.T_REQ_SC])));
    setVal("ctl-t-sc", String(Math.round(t[TEL.T_SCOPES]))); setText("v-t-sc", String(Math.round(t[TEL.T_SCOPES])));
    const issOk = t[TEL.T_ISS_OK] > 0.5;
    setText("btn-t-iss", `Issuer: ${issOk ? "OK" : "BAD"}`); toggleClass("btn-t-iss", "ok", issOk); toggleClass("btn-t-iss", "fault", !issOk);
    const sigOn = t[TEL.T_SIG_ON] > 0.5;
    setText("btn-t-sig", `Sig Present: ${sigOn ? "YES" : "NO"}`); toggleClass("btn-t-sig", "ok", sigOn); toggleClass("btn-t-sig", "fault", !sigOn);

    setVal("ctl-r-algo", String(Math.round(t[TEL.R_ALGO])));
    setVal("ctl-r-rate", String(Math.round(t[TEL.R_RATE]))); setText("v-r-rate", t[TEL.R_RATE].toFixed(1));
    setVal("ctl-r-burst", String(Math.round(t[TEL.R_BURST]))); setText("v-r-burst", t[TEL.R_BURST].toFixed(1));
    setVal("ctl-r-cost", String(Math.round(t[TEL.R_COST]))); setText("v-r-cost", t[TEL.R_COST].toFixed(1));
    setVal("ctl-r-dt", String(Math.round(t[TEL.R_DT_MS]))); setText("v-r-dt", String(Math.round(t[TEL.R_DT_MS])));
    const rAuto = t[TEL.R_AUTO] > 0.5;
    setText("btn-r-auto", `Auto: ${rAuto ? "ON" : "OFF"}`); toggleClass("btn-r-auto", "ok", rAuto);

    setVal("ctl-c-lb", String(Math.round(t[TEL.C_LB])));
    setVal("ctl-c-fthr", String(Math.round(t[TEL.C_FTHR]))); setText("v-c-fthr", String(Math.round(t[TEL.C_FTHR])));
    setVal("ctl-c-cool", String(Math.round(t[TEL.C_COOL]))); setText("v-c-cool", String(Math.round(t[TEL.C_COOL])));
    setVal("ctl-c-hok", String(Math.round(t[TEL.C_HOK]))); setText("v-c-hok", String(Math.round(t[TEL.C_HOK])));
    setVal("ctl-c-rpct", String(Math.round(t[TEL.C_RPCT]))); setText("v-c-rpct", String(Math.round(t[TEL.C_RPCT])));
    const pr = new Uint32Array(memory.buffer, wasm.get_circuit_probe_ptr(), 4);
    for (let i = 0; i < 4; i++) {
      setText(`btn-c-f${i}`, `B${i}: ${pr[i] ? "FAULT" : "OK"}`);
      toggleClass(`btn-c-f${i}`, "fault", pr[i] !== 0);
      toggleClass(`btn-c-f${i}`, "ok", pr[i] === 0);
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
    wasm.init_studio(5500);
    return { importCount, exportCount, wasmBytes, exports: exportsList.map((e) => e.name) };
  }

  const api = {
    snapshot,
    setMode,
    step,
    dispatch,
    setParam,
    evalPolicyAction,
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

  function drawPolicy() {
    const p = readPolicy();
    const dCol = p.decisionCode === 1 ? C.ok : p.decisionCode === 2 ? C.fault : C.warn;
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`POLICY ENGINE  ·  EXPLICIT-DENY-WINS / DEFAULT-DENY  ·  ${p.decision}`, 16, 26);
    ctx.fillStyle = dCol; ctx.font = MONO_SM;
    ctx.fillText(`role=${p.role}  action=${p.actionText}  ip=${p.ip}  cidr=${p.cidrOk ? "OK" : "FAIL"}  env=${p.env}  mfa=${p.mfa ? "ON" : "OFF"}  rule=${p.winningRule === null ? "NONE" : "R" + p.winningRule}`, 16, 44);

    // Decision badge bar
    const bx = 16, by = 60, bw = W - 32, bh = 56;
    panel(bx, by, bw, bh, C.face, dCol);
    ctx.fillStyle = dCol; ctx.font = '600 22px "IBM Plex Sans Condensed", sans-serif';
    ctx.fillText(p.decision, bx + 16, by + 35);
    ctx.fillStyle = C.sec; ctx.font = MONO_SM;
    ctx.fillText(`allowHits=${p.allowHits}   denyHits=${p.denyHits}   evals=${p.evals}   winner=${p.winningRule === null ? "default-deny" : "Rule " + p.winningRule}`, bx + 200, by + 33);

    // Rule trace matrix
    const ty = by + bh + 12, th = H - ty - 102;
    panel(16, ty, bw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("RULE TRACE MATRIX (BITS: ROLE / ACT / CIDR / ABAC)", 28, ty + 20);
    const rowH = Math.max(30, Math.floor((th - 34) / 6));
    p.trace.forEach((r, i) => {
      const y = ty + 30 + i * rowH;
      const isWin = p.winningRule === i;
      const col = r.status === 1 ? C.ok : r.status === 2 ? C.fault : r.status === 3 ? C.warn : C.rule;
      panel(28, y, bw - 24, rowH - 5, isWin ? "#1d2226" : C.raised, isWin ? col : C.rule);
      ctx.fillStyle = isWin ? C.ink : C.sec; ctx.font = MONO_SM;
      ctx.fillText(r.name, 40, y + (rowH - 5) * 0.62);
      const tag = r.status === 1 ? "ALLOW" : r.status === 2 ? "DENY" : r.status === 3 ? "ABAC!" : "skip";
      ctx.fillStyle = col;
      ctx.fillText(tag, bw - 82, y + (rowH - 5) * 0.62);
      for (let b = 0; b < 4; b++) {
        const hit = (r.bits & (1 << b)) !== 0;
        ctx.fillStyle = hit ? C.info : "#252a2e";
        ctx.fillRect(bw - 178 + b * 22, y + 6, 16, rowH - 17);
      }
    });

    // History strip
    const hy = ty + th + 10, hh = H - hy - 28;
    panel(16, hy, bw, hh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("DECISION HISTORY (32)", 28, hy + 16);
    const cellW = (bw - 24) / 32;
    p.history.forEach((v, i) => {
      ctx.fillStyle = v === 1 ? C.ok : v === 2 ? C.fault : C.warn;
      ctx.fillRect(28 + i * cellW, hy + 24, Math.max(2, cellW - 2), Math.max(8, hh - 32));
    });
  }

  function drawToken() {
    const t = readToken();
    const okCol = t.ok ? C.ok : C.fault;
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`TOKEN CLAIMS  ·  WIRE/CLAIMS ONLY (NO CRYPTO)  ·  ${t.ok ? "CLAIMS OK" : t.err}`, 16, 26);
    ctx.fillStyle = okCol; ctx.font = MONO_SM;
    ctx.fillText(`alg=${t.alg}  aud=${t.aud}  ttl=${t.ttlSec}s  skew=±${t.skewSec}s  sig=${t.signature} (${t.signatureLength}B)  verified=false`, 16, 44);

    // Warning strip
    panel(16, 58, W - 32, 34, "#241e0f", C.warn);
    ctx.fillStyle = C.warn; ctx.font = MONO_SM;
    ctx.fillText("NOTICE: WIRE/CLAIMS VALIDATION ONLY — NO CRYPTOGRAPHIC VERIFICATION PERFORMED — SIGNATURE REDACTED", 28, 79);

    const gates = [
      ["ALG HEADER", t.alg, t.gates.alg],
      ["ISSUER (iss)", t.issuerOk ? "mesh-auth.local" : "untrusted", t.gates.issuer],
      ["AUDIENCE (aud)", t.aud, t.gates.audience],
      ["EXPIRY (exp+skew)", `exp=${t.exp} now=${t.now}`, t.gates.exp],
      ["NOT BEFORE (nbf-skew)", `nbf=${t.nbf} now=${t.now}`, t.gates.nbf],
      ["SCOPE CHECK", `${t.requiredScope} (mask=${t.scopesMask})`, t.gates.scope],
    ];
    const gx = 16, gy = 104, gw = W - 32, gh = H - gy - 126;
    const cols = 3, rows = 2;
    const cw = (gw - 16) / cols, ch = (gh - 10) / rows;
    gates.forEach((g, i) => {
      const x = gx + (i % cols) * (cw + 8);
      const y = gy + Math.floor(i / cols) * (ch + 10);
      const col = g[2] ? C.ok : C.fault;
      panel(x, y, cw, ch, C.face, col);
      ctx.fillStyle = C.muted; ctx.font = MONO_SM;
      ctx.fillText(g[0], x + 12, y + 24);
      ctx.fillStyle = C.ink; ctx.font = '600 16px "IBM Plex Sans Condensed", sans-serif';
      ctx.fillText(g[1], x + 12, y + 54);
      ctx.fillStyle = col; ctx.font = MONO_SM;
      ctx.fillText(g[2] ? "PASS" : "FAIL", x + 12, y + ch - 18);
    });

    // Validity timeline bar
    const ty = gy + gh + 14, th = H - ty - 28;
    panel(16, ty, gw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`VALIDITY WINDOW [nbf=${t.nbf} .. exp=${t.exp}] ± skew=${t.skewSec}s`, 28, ty + 18);
    const barX = 28, barW = gw - 56, barY = ty + 34, barH = 18;
    const lo = 800, hi = 1500;
    const mapX = (v) => barX + Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * barW;
    ctx.fillStyle = C.raised; ctx.fillRect(barX, barY, barW, barH);
    const x1 = mapX(t.nbf), x2 = mapX(t.exp);
    ctx.fillStyle = "rgba(155,216,178,0.28)";
    ctx.fillRect(x1, barY, Math.max(2, x2 - x1), barH);
    const xs1 = mapX(t.nbf - t.skewSec), xs2 = mapX(t.exp + t.skewSec);
    ctx.strokeStyle = C.warn; ctx.strokeRect(xs1, barY, Math.max(2, xs2 - xs1), barH);
    const xn = mapX(t.now);
    ctx.strokeStyle = t.ok ? C.ok : C.fault; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(xn, barY - 6); ctx.lineTo(xn, barY + barH + 6); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = C.sec; ctx.fillText(`now=${t.now}`, xn - 22, barY + barH + 20);
  }

  function drawRate() {
    const r = readRate();
    const col = r.ok ? C.ok : C.fault;
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`RATE GOVERNOR  ·  ${r.algo.toUpperCase()}  ·  ${r.ok ? "OK" : "GUARD: " + r.err}`, 16, 26);
    ctx.fillStyle = col; ctx.font = MONO_SM;
    ctx.fillText(`rate=${r.rate}/s  burst=${r.burst}  cost=${r.cost}  retry_after=${r.retryAfterMs}ms  allow=${r.allowed}  deny=${r.denied}  guard=${r.guarded}`, 16, 44);

    const px = 16, py = 60, pw = W - 32, ph = H - py - 102;
    panel(px, py, pw, ph, C.face, r.ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`${r.algo.toUpperCase()} NORMALIZED FILL / BACKLOG (64 STEPS)`, px + 12, py + 20);
    const gx = px + 18, gy = py + 34, gw = pw - 36, gh = ph - 52;
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx, gy, gw, gh);
    const bw = gw / 64;
    for (let i = 0; i < 64; i++) {
      const lv = Math.max(0, Math.min(1, r.levels[i]));
      const out = r.outcomes[i];
      const bh = Math.max(3, lv * gh);
      ctx.fillStyle = out === 1 ? C.ok : out === 2 ? C.warn : C.fault;
      ctx.fillRect(gx + i * bw + 1, gy + gh - bh, Math.max(2, bw - 2), bh);
    }

    const ry = py + ph + 12, rh = H - ry - 28;
    panel(16, ry, pw, rh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`RETRY_AFTER_MS TRACE  (last=${r.retryAfterMs}ms, tokens=${r.tokens}, level=${r.level})`, 28, ry + 18);
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath();
    const maxR = Math.max(200, ...r.retries);
    r.retries.forEach((v, i) => {
      const x = 28 + (i / 63) * (pw - 56);
      const y = ry + rh - 10 - (v / maxR) * (rh - 34);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.lineWidth = 1;
  }

  function drawCircuit() {
    const c = readCircuit();
    const col = c.ok ? C.ok : C.fault;
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`CIRCUIT MESH  ·  LB=${c.lb.toUpperCase()}  ·  ${c.ok ? "OK" : c.err}`, 16, 26);
    ctx.fillStyle = col; ctx.font = MONO_SM;
    ctx.fillText(`total=${c.total}  ok=${c.okCount}  fail=${c.failCount}  rej=${c.rejectedCount}  open=${c.openCount}/4  retries=${c.retriesUsed}/${c.retryBudget}`, 16, 44);

    const gx = 16, gy = 60, gw = W - 32, ch = Math.floor((H - gy - 122) * 0.56);
    const cw = (gw - 24) / 4;
    c.backends.forEach((b, i) => {
      const x = gx + i * (cw + 8);
      const stCol = b.stateId === 0 ? C.ok : b.stateId === 1 ? C.fault : C.warn;
      panel(x, gy, cw, ch, b.id === c.lastBackend ? "#171c20" : C.face, stCol);
      ctx.fillStyle = C.ink; ctx.font = DISPLAY;
      ctx.fillText(`BACKEND B${b.id}`, x + 12, gy + 24);
      ctx.fillStyle = stCol; ctx.font = MONO_SM;
      ctx.fillText(b.state.toUpperCase() + (b.faultInjected ? " [FAULT]" : ""), x + 12, gy + 44);
      ctx.fillStyle = C.sec;
      ctx.fillText(`ewma: ${b.ewmaMs} ms`, x + 12, gy + 72);
      ctx.fillText(`infl: ${b.inflight}`, x + 12, gy + 90);
      ctx.fillText(`reqs: ${b.reqs}  err: ${b.errs}`, x + 12, gy + 108);
      ctx.fillText(`fails: ${b.fails}/${c.failThreshold}`, x + 12, gy + 126);
      if (b.stateId === 1) {
        ctx.fillStyle = C.fault;
        ctx.fillText(`cool: ${b.openRemainingMs} ms`, x + 12, gy + 148);
      } else if (b.stateId === 2) {
        ctx.fillStyle = C.warn;
        ctx.fillText(`probe: ${b.halfOpenSucc}/${c.halfOpenOk}`, x + 12, gy + 148);
      }
      // EWMA bar
      const barY = gy + ch - 20;
      ctx.fillStyle = C.raised; ctx.fillRect(x + 12, barY, cw - 24, 8);
      ctx.fillStyle = stCol; ctx.fillRect(x + 12, barY, Math.min(1, b.ewmaMs / 120) * (cw - 24), 8);
    });

    // Dispatch history & retry budget
    const hy = gy + ch + 12, hh = H - hy - 28;
    panel(16, hy, gw, hh, C.face, c.budgetHit ? C.fault : C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`DISPATCH HISTORY (B0=OK, B1=INFO, B2=SIGNAL, B3=SEC, 98/99=FAIL/REJ, +100=RETRY)  ·  BUDGET ${c.retriesUsed}/${c.retryBudget}`, 28, hy + 20);
    const cellW = (gw - 24) / 64;
    c.history.forEach((v, i) => {
      const b = v >= 100 ? v - 100 : v;
      let fill = C.raised;
      if (v === 99 || v === 98) fill = C.fault;
      else if (b === 0) fill = C.ok;
      else if (b === 1) fill = C.info;
      else if (b === 2) fill = C.signal;
      else if (b === 3) fill = C.sec;
      ctx.fillStyle = fill;
      const top = v >= 100 ? hy + 34 : hy + 46;
      const ht = v >= 100 ? Math.max(12, hh - 46) : Math.max(10, hh - 58);
      ctx.fillRect(28 + i * cellW, top, Math.max(2, cellW - 2), ht);
    });
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawPolicy();
    else if (mode === 1) drawToken();
    else if (mode === 2) drawRate();
    else drawCircuit();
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
    $("btn-step").addEventListener("click", () => dispatch("step", 0.02));
    $("btn-reset").addEventListener("click", () => dispatch("reset"));

    const bind = (id, key) => $(id).addEventListener("input", (e) => setParam(key, Number(e.target.value)));
    const bindSel = (id, key) => $(id).addEventListener("change", (e) => setParam(key, Number(e.target.value)));

    bindSel("ctl-p-role", "p_role");
    bindSel("ctl-p-env", "p_env");
    bindSel("ctl-p-action", "p_action");
    bindSel("ctl-p-cidr", "p_cidr");
    bind("ctl-p-ip0", "p_ip0");
    bind("ctl-p-ip1", "p_ip1");
    $("btn-p-pat").addEventListener("click", () => evalPolicyAction($("ctl-p-pat").value));
    $("btn-p-mfa").addEventListener("click", () => dispatch("p_mfa"));
    $("btn-p-deny").addEventListener("click", () => dispatch("p_deny"));
    $("btn-p-ext").addEventListener("click", () => dispatch("p_ext"));
    $("btn-p-eval").addEventListener("click", () => dispatch("p_eval"));

    bindSel("ctl-t-alg", "t_alg");
    bindSel("ctl-t-aud", "t_aud");
    bind("ctl-t-now", "t_now");
    bind("ctl-t-exp", "t_exp");
    bind("ctl-t-nbf", "t_nbf");
    bind("ctl-t-skew", "t_skew");
    bindSel("ctl-t-req", "t_req_sc");
    bind("ctl-t-sc", "t_scopes");
    $("btn-t-iss").addEventListener("click", () => dispatch("t_iss"));
    $("btn-t-sig").addEventListener("click", () => dispatch("t_sig"));
    $("btn-t-algnone").addEventListener("click", () => dispatch("t_algnone"));
    $("btn-t-exp").addEventListener("click", () => dispatch("t_exp"));

    bindSel("ctl-r-algo", "r_algo");
    bind("ctl-r-rate", "r_rate");
    bind("ctl-r-burst", "r_burst");
    bind("ctl-r-cost", "r_cost");
    bind("ctl-r-dt", "r_dt_ms");
    $("btn-r-auto").addEventListener("click", () => dispatch("r_auto"));
    $("btn-r-send").addEventListener("click", () => dispatch("r_send"));
    $("btn-r-burst0").addEventListener("click", () => dispatch("r_burst0"));
    $("btn-r-over").addEventListener("click", () => dispatch("r_over"));

    bindSel("ctl-c-lb", "c_lb");
    bind("ctl-c-fthr", "c_fthr");
    bind("ctl-c-cool", "c_cool");
    bind("ctl-c-hok", "c_hok");
    bind("ctl-c-rpct", "c_rpct");
    for (let i = 0; i < 4; i++) $(`btn-c-f${i}`).addEventListener("click", () => dispatch("c_fault", i));
    $("btn-c-send").addEventListener("click", () => dispatch("c_send"));
    $("btn-c-all").addEventListener("click", () => dispatch("c_all"));
    $("btn-c-heal").addEventListener("click", () => dispatch("c_heal"));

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
      const resp = await fetch("policy_mesh_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      attachWasm(bytes);
      const urlMode = qs.get("mode");
      if (urlMode !== null && /^[0-3]$/.test(urlMode)) wasm.set_mode(Number(urlMode));
      if (reducedMotion) wasm.set_run(0);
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
