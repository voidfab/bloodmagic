(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["core", "kit", "media", "client"];
  const MODE_TITLES = ["REACH CORE", "CONFORMANCE KIT", "REACH MEDIA", "CLIENT RACE"];
  const ROLES = ["client", "brain", "agent_signer"];
  const ATTEST_POLS = ["off", "sensitive", "required"];
  const ALPNS = [
    "reach/ws/1", "reach/relay/1", "reach/quic/1", "reach/tcp/1",
    "reach/acp/1", "reach/voice/1", "reach/avatar/1", "reach/blobs/1",
    "reach/hop/1", "reach/door/1", "reach/brain/1", "reach/delegate/1", "reach/mcp/1",
  ];
  const CLOSE_NAMES = {
    0: "Ok", 4001: "Unpaired", 4002: "RoleDenied", 4003: "Revoked", 4004: "AttestRequired",
    4005: "ServiceDenied", 4006: "HopPeerDenied", 4007: "DatagramCap", 4008: "InvalidFrame", 4009: "DelegationExpired",
  };
  const HINT_WORDS = ["lan", "relay", "door", "hop"];
  const SUITE_NAMES = [
    "check_echo", "check_unpaired_denied", "check_role_denied", "check_revoked_denied",
    "check_attest_required", "check_datagram_cap", "check_fault_recovery",
  ];
  const SAMPLE_RATES = [44100, 48000, 96000];
  const ROUTE_SPECS = [
    { id: "r0-lan", route_word: "lan", label: "LAN Direct QUIC" },
    { id: "r1-ws", route_word: "ws", label: "Local WebSocket" },
    { id: "r2-relay", route_word: "relay", label: "Edge Relay" },
    { id: "r3-door", route_word: "door", label: "Wake Door Relay" },
  ];
  const ATTEMPT_STATES = ["Pending", "Connecting", "TransportOpen", "ExchangeVerified", "Failed", "TimedOut", "Cancelled"];

  const OFF = {
    ALPN_STATE: 1024, GATE_CODES: 1152,
    SUITE_PASS: 2048, SUITE_CODE: 2112, PKT_STATE: 2240, PKT_LAT: 2560,
    RTP_SEQ: 4096, RTP_JIT: 4224, RTP_WAV: 4352, VID_CHUNK: 4480,
    RACE_ST: 6144, RACE_LAUNCH: 6160, RACE_OPEN: 6176, RACE_DONE: 6192, BACKOFF_MS: 6208, MEM_SLOTS: 6240,
  };

  const T = {
    MODE: 0, FRAME: 1, RUN: 3, TIME: 5, FRAMING_ONLY: 6, MCP_CMDS: 7, MCP_CODE: 8,
    C_PRESET: 16, C_ROLE: 17, C_ALPN: 18, C_ATTEST_POL: 19, C_ATTESTED: 20, C_PAIRED: 21, C_REVOKED: 22,
    C_DOOR_ALONE: 23, C_DGRAM_BYTES: 24, C_DELEG_EXP: 25,
    C_CLOSE_CODE: 26, C_ADMITTED: 27, C_GRANT_MASK: 28, C_DELEG_MASK: 29, C_DOOR_VALID: 30,
    C_MCP_REFUSED: 31, C_PATH_RTT: 32, C_PATH_MTU: 33, C_HINT_WORD: 34, C_EVALS: 35,
    K_PRESET: 40, K_LOSS: 41, K_DUP: 42, K_REORDER: 43, K_OUTAGE: 44, K_RATE_CAP: 45, K_REVOKE_TEST: 46, K_BUG: 47,
    K_PASSED: 48, K_FAILED: 49, K_SENT: 50, K_DELIV: 51, K_DROP_LOSS: 52, K_DUP_CNT: 53,
    K_REORD_CNT: 54, K_DROP_OUT: 55, K_RATE_LIM: 56, K_ECHO_OK: 57, K_REV_CODE: 58, K_EVALS: 59,
    M_PRESET: 64, M_ENC: 65, M_RATE_IDX: 66, M_CH: 67, M_PTIME: 68, M_SEQ0: 69, M_JIT_MS: 70, M_VID_KB: 71, M_VID_LOSS: 72, M_PTP_SEC: 73,
    M_PKT_B: 74, M_WRAPS: 75, M_JIT_TICKS: 76, M_RX_LOSS: 77, M_VID_CHUNKS: 78, M_VID_RX: 79, M_VID_DONE: 80,
    M_RTP_AUD: 81, M_RTP_VID: 82, M_DELTA_NS: 83, M_KBPS: 84, M_EVALS: 85,
    R_PRESET: 88, R_STAGGER: 89, R_LAN_RTT: 90, R_REL_RTT: 91, R_LAN_FAIL: 92, R_TTL_S: 93, R_AGE_S: 94, R_BO_BASE: 95, R_BO_JIT: 96,
    R_WIN_IDX: 97, R_WIN_MS: 98, R_CANCEL_CNT: 99, R_MEM_HIT: 100, R_MEM_VALID: 101, R_NEXT_BO: 102, R_STABLE_RST: 103, R_HINT_CNT: 104, R_EVALS: 105,
  };

  const PARAM_IDS = {
    core_preset: 0, core_role: 1, core_alpn: 2, core_attest_pol: 3, core_attested: 4,
    core_paired: 5, core_revoked: 6, core_door_alone: 7, core_dgram: 8, core_deleg_exp: 9,
    kit_preset: 10, kit_loss: 11, kit_dup: 12, kit_reorder: 13, kit_outage: 14,
    kit_rate_cap: 15, kit_revoke: 16, kit_bug: 17,
    media_preset: 20, media_enc: 21, media_rate: 22, media_ch: 23, media_ptime: 24,
    media_seq0: 25, media_jit: 26, media_vid_kb: 27, media_vid_loss: 28, media_ptp_sec: 29,
    client_preset: 30, client_stagger: 31, client_lan_rtt: 32, client_rel_rtt: 33,
    client_lan_fail: 34, client_ttl: 35, client_age: 36, client_bo_base: 37, client_bo_jit: 38,
  };

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic Reach Mesh snapshot with framing_only:true and strictly redacted hints.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (core|kit|media|client or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "eval_core", description: "Evaluate 13-ALPN grant matrix, AcceptGate 4001..4009 close codes, stand-alone Door, and redacted Hint.", inputSchema: { type: "object", properties: {} } },
    { name: "eval_kit", description: "Evaluate 7/7 ConformanceSuite, seeded FaultChannel, and MemCarrier echo/revocation.", inputSchema: { type: "object", properties: {} } },
    { name: "eval_media", description: "Evaluate AES67 L24/L16 RTP framing, mod-65536 wrap, RFC 3550 jitter, video reassembly, and PTP/SDP.", inputSchema: { type: "object", properties: {} } },
    { name: "eval_client", description: "Evaluate staggered ConnectRace ExchangeVerified winner, RouteMemory LRU, jittered backoff, and redacted hints.", inputSchema: { type: "object", properties: {} } },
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

  function readCore() {
    const t = tel();
    const role = Math.round(t[T.C_ROLE]);
    const alpn = Math.round(t[T.C_ALPN]);
    const pol = Math.round(t[T.C_ATTEST_POL]);
    const closeCode = Math.round(t[T.C_CLOSE_CODE]);
    const hintWord = HINT_WORDS[Math.round(t[T.C_HINT_WORD])] || "lan";
    const flags = u32(OFF.ALPN_STATE, 13);
    const alpnMatrix = ALPNS.map((name, idx) => ({
      name,
      roleAllowed: (flags[idx] & 1) !== 0,
      granted: (flags[idx] & 2) !== 0,
      sensitive: (flags[idx] & 4) !== 0,
      nonDelegable: (flags[idx] & 8) !== 0,
      delegable: (flags[idx] & 16) !== 0,
      selected: (flags[idx] & 32) !== 0,
      admitted: (flags[idx] & 64) !== 0,
    }));
    return {
      framing_only: t[T.FRAMING_ONLY] > 0.5,
      preset: Math.round(t[T.C_PRESET]),
      role, roleName: ROLES[role] || "client",
      alpn, alpnName: ALPNS[alpn] || "reach/voice/1",
      attestPolicy: pol, attestPolicyName: ATTEST_POLS[pol] || "sensitive",
      attested: t[T.C_ATTESTED] > 0.5,
      paired: t[T.C_PAIRED] > 0.5,
      revoked: t[T.C_REVOKED] > 0.5,
      doorStandAlone: t[T.C_DOOR_ALONE] > 0.5,
      doorValid: t[T.C_DOOR_VALID] > 0.5,
      mcpDirectRefused: t[T.C_MCP_REFUSED] > 0.5,
      dgramBytes: Math.round(t[T.C_DGRAM_BYTES]),
      delegationExpired: t[T.C_DELEG_EXP] > 0.5,
      closeCode, closeName: CLOSE_NAMES[closeCode] || "Unknown",
      admitted: t[T.C_ADMITTED] > 0.5,
      grantMaskHex: "0x" + (Math.round(t[T.C_GRANT_MASK]) >>> 0).toString(16).padStart(4, "0"),
      delegMaskHex: "0x" + (Math.round(t[T.C_DELEG_MASK]) >>> 0).toString(16).padStart(4, "0"),
      hint: { route_word: hintWord, redacted: true },
      pathReport: {
        framing_only: true,
        display_redacted: `${hintWord}:${hintWord} rtt_ms=${Math.round(t[T.C_PATH_RTT])} mtu=${Math.round(t[T.C_PATH_MTU])}`,
        rttMs: Math.round(t[T.C_PATH_RTT]),
        mtuBytes: Math.round(t[T.C_PATH_MTU]),
      },
      alpnMatrix,
      gateProbes: u32(OFF.GATE_CODES, 10),
      evals: Math.round(t[T.C_EVALS]),
    };
  }

  function readKit() {
    const t = tel();
    const passArr = u32(OFF.SUITE_PASS, 7);
    const codeArr = u32(OFF.SUITE_CODE, 7);
    const rules = SUITE_NAMES.map((name, i) => ({
      name, passed: passArr[i] > 0, closeCode: codeArr[i], closeName: CLOSE_NAMES[codeArr[i]] || "Ok",
    }));
    return {
      preset: Math.round(t[T.K_PRESET]),
      lossPct: Math.round(t[T.K_LOSS]),
      dupPct: Math.round(t[T.K_DUP]),
      reorderPct: Math.round(t[T.K_REORDER]),
      outage: t[T.K_OUTAGE] > 0.5,
      rateCap: Math.round(t[T.K_RATE_CAP]),
      revokeTest: t[T.K_REVOKE_TEST] > 0.5,
      carrierBug: Math.round(t[T.K_BUG]),
      passed: Math.round(t[T.K_PASSED]),
      failed: Math.round(t[T.K_FAILED]),
      allPassed: Math.round(t[T.K_PASSED]) === 7,
      sent: Math.round(t[T.K_SENT]),
      delivered: Math.round(t[T.K_DELIV]),
      droppedLoss: Math.round(t[T.K_DROP_LOSS]),
      duplicated: Math.round(t[T.K_DUP_CNT]),
      reordered: Math.round(t[T.K_REORD_CNT]),
      droppedOutage: Math.round(t[T.K_DROP_OUT]),
      rateLimited: Math.round(t[T.K_RATE_LIM]),
      echoOk: t[T.K_ECHO_OK] > 0.5,
      revokeCloseCode: Math.round(t[T.K_REV_CODE]),
      rules,
      pktStates: u32(OFF.PKT_STATE, 64),
      pktLatMs: f32(OFF.PKT_LAT, 64),
      evals: Math.round(t[T.K_EVALS]),
    };
  }

  function readMedia() {
    const t = tel();
    const enc = Math.round(t[T.M_ENC]);
    const encLabel = enc === 0 ? "L24" : "L16";
    const rateIdx = Math.round(t[T.M_RATE_IDX]);
    const sampleRate = SAMPLE_RATES[rateIdx] || 48000;
    const channels = Math.round(t[T.M_CH]);
    const ptimeMs = Math.round(t[T.M_PTIME]);
    const ptpSec = Math.round(t[T.M_PTP_SEC]);
    const sdpLines = [
      `m=audio 5004 RTP/AVP 97`,
      `a=rtpmap:97 ${encLabel}/${sampleRate}/${channels}`,
      `a=ptime:${ptimeMs}`,
      `a=ts-refclk:ptp=IEEE1588-2008:00-1D-C1-FF-FE-00-00-01:0`,
      `a=mediaclk:direct=0`,
    ];
    return {
      preset: Math.round(t[T.M_PRESET]),
      encoding: enc, encodingLabel: encLabel,
      sampleRateIdx: rateIdx, sampleRate, channels, ptimeMs,
      seqStart: Math.round(t[T.M_SEQ0]),
      jitterMsIn: +t[T.M_JIT_MS].toFixed(1),
      vidKb: Math.round(t[T.M_VID_KB]),
      vidLossIn: Math.round(t[T.M_VID_LOSS]),
      ptpSec,
      pktBytes: Math.round(t[T.M_PKT_B]),
      seqWraps: Math.round(t[T.M_WRAPS]),
      jitterTicks: Math.round(t[T.M_JIT_TICKS]),
      rxLoss: Math.round(t[T.M_RX_LOSS]),
      vidChunks: Math.round(t[T.M_VID_CHUNKS]),
      vidRx: Math.round(t[T.M_VID_RX]),
      vidComplete: t[T.M_VID_DONE] > 0.5,
      rtpTsAudio: Math.round(t[T.M_RTP_AUD]) >>> 0,
      rtpTsVideo: Math.round(t[T.M_RTP_VID]) >>> 0,
      deltaNs: Math.round(t[T.M_DELTA_NS]),
      bitrateKbps: +t[T.M_KBPS].toFixed(1),
      sdpLines,
      rtpSeqs: u32(OFF.RTP_SEQ, 32),
      rtpJitter: f32(OFF.RTP_JIT, 32),
      rtpWave: f32(OFF.RTP_WAV, 32),
      vidChunkStates: u32(OFF.VID_CHUNK, 16),
      evals: Math.round(t[T.M_EVALS]),
    };
  }

  function readClient() {
    const t = tel();
    const stArr = u32(OFF.RACE_ST, 4);
    const laArr = f32(OFF.RACE_LAUNCH, 4);
    const opArr = f32(OFF.RACE_OPEN, 4);
    const dnArr = f32(OFF.RACE_DONE, 4);
    const memRaw = u32(OFF.MEM_SLOTS, 4);
    const winIdx = Math.round(t[T.R_WIN_IDX]);
    const attempts = ROUTE_SPECS.map((spec, i) => ({
      id: spec.id, route_word: spec.route_word, label: spec.label,
      stateCode: stArr[i], state: ATTEMPT_STATES[stArr[i]] || "Cancelled",
      launchMs: +laArr[i].toFixed(1), openMs: +opArr[i].toFixed(1), doneMs: +dnArr[i].toFixed(1),
    }));
    const memorySlots = memRaw.map((raw, i) => ({
      slot: i,
      route_word: (ROUTE_SPECS[raw & 3] || ROUTE_SPECS[0]).route_word,
      valid: ((raw >> 8) & 1) === 1,
      ageSec: (raw >> 16) & 65535,
    }));
    const discoveryHints = ROUTE_SPECS.map((s) => ({
      route_word: s.route_word,
      redacted: true,
      fallback_only: true,
    }));
    return {
      preset: Math.round(t[T.R_PRESET]),
      staggerMs: Math.round(t[T.R_STAGGER]),
      lanRttMs: Math.round(t[T.R_LAN_RTT]),
      relayRttMs: Math.round(t[T.R_REL_RTT]),
      lanFail: t[T.R_LAN_FAIL] > 0.5,
      memTtlSec: Math.round(t[T.R_TTL_S]),
      memAgeSec: Math.round(t[T.R_AGE_S]),
      backoffBaseMs: Math.round(t[T.R_BO_BASE]),
      backoffJitterPct: Math.round(t[T.R_BO_JIT]),
      winnerIdx: winIdx,
      winnerRouteWord: winIdx < 4 ? ROUTE_SPECS[winIdx].route_word : "none",
      winnerState: winIdx < 4 ? "ExchangeVerified" : "AllFailed",
      winnerMs: +t[T.R_WIN_MS].toFixed(1),
      cancelledCount: Math.round(t[T.R_CANCEL_CNT]),
      memHit: t[T.R_MEM_HIT] > 0.5,
      memValidCount: Math.round(t[T.R_MEM_VALID]),
      nextBackoffMs: +t[T.R_NEXT_BO].toFixed(1),
      stableReset: t[T.R_STABLE_RST] > 0.5,
      attempts,
      memorySlots,
      backoffCurveMs: f32(OFF.BACKOFF_MS, 8).map((v) => +v.toFixed(1)),
      discoveryHints,
      evals: Math.round(t[T.R_EVALS]),
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      framing_only: true,
      studio: "reach_mesh_studio",
      milestone: 60,
      mode, modeName: MODES[mode] || "core",
      frame: Math.round(t[T.FRAME]), running: t[T.RUN] > 0.5, time: +t[T.TIME].toFixed(3),
      hash: hex32(wasm.get_hash()), edges, reducedMotion,
      imports: importCount, exports: exportCount, wasmBytes,
      mcpCommands: Math.round(t[T.MCP_CMDS]), mcpCode: Math.round(t[T.MCP_CODE]),
      core: readCore(), kit: readKit(), media: readMedia(), client: readClient(),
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
    else if (action === "reset") wasm.init_studio(6000);
    else if (action === "c_paired") wasm.set_param(5, t[T.C_PAIRED] > 0.5 ? 0 : 1);
    else if (action === "c_revoked") wasm.set_param(6, t[T.C_REVOKED] > 0.5 ? 0 : 1);
    else if (action === "c_attested") wasm.set_param(4, t[T.C_ATTESTED] > 0.5 ? 0 : 1);
    else if (action === "c_door") wasm.set_param(7, t[T.C_DOOR_ALONE] > 0.5 ? 0 : 1);
    else if (action === "c_delexp") wasm.set_param(9, t[T.C_DELEG_EXP] > 0.5 ? 0 : 1);
    else if (action === "k_outage") wasm.set_param(14, t[T.K_OUTAGE] > 0.5 ? 0 : 1);
    else if (action === "k_revoke") wasm.set_param(16, t[T.K_REVOKE_TEST] > 0.5 ? 0 : 1);
    else if (action === "k_clean") wasm.set_param(17, 0);
    else if (action === "r_fail") wasm.set_param(34, t[T.R_LAN_FAIL] > 0.5 ? 0 : 1);
    else if (action === "r_warm") wasm.set_param(36, 30);
    else if (action === "r_exp") wasm.set_param(36, 540);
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "reach_mesh_studio", version: "1.0.0" }, capabilities: { tools: {} } };
    } else if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      result = { tools: TOOLS };
    } else if (method === "tools/call") {
      const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
      if (name === "get_state") { wasm.mcp_exec(6, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_mode") { const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase()); wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_param") { const pid = resolveParamId(a.id); const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value)); result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] }; }
      else if (name === "eval_core") { wasm.mcp_exec(8, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readCore()) }] }; }
      else if (name === "eval_kit") { wasm.mcp_exec(9, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readKit()) }] }; }
      else if (name === "eval_media") { wasm.mcp_exec(10, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readMedia()) }] }; }
      else if (name === "eval_client") { wasm.mcp_exec(11, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readClient()) }] }; }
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

    const cc = Math.round(t[T.C_CLOSE_CODE]);
    setText("k0-v", `${cc === 0 ? "ADMIT (0)" : `CLOSE ${cc}`} · ${ROLES[Math.round(t[T.C_ROLE])]} · framing_only`);
    setText("k1-v", `suite=${Math.round(t[T.K_PASSED])}/7 · deliv=${Math.round(t[T.K_DELIV])} · rev=${Math.round(t[T.K_REV_CODE])}`);
    const enc = Math.round(t[T.M_ENC]) === 0 ? "L24" : "L16";
    setText("k2-v", `${enc}/${SAMPLE_RATES[Math.round(t[T.M_RATE_IDX])] / 1000}k · wrap=${Math.round(t[T.M_WRAPS])} · J=${Math.round(t[T.M_JIT_TICKS])}t`);
    const wi = Math.round(t[T.R_WIN_IDX]);
    setText("k3-v", `win=${wi < 4 ? ROUTE_SPECS[wi].route_word : "none"} (${t[T.R_WIN_MS].toFixed(0)}ms) · mem=${t[T.R_MEM_HIT] > 0.5 ? "HIT" : "MISS"}`);

    // Mode 0 controls
    setVal("ctl-c-preset", String(Math.round(t[T.C_PRESET])));
    setVal("ctl-c-role", String(Math.round(t[T.C_ROLE])));
    setVal("ctl-c-alpn", String(Math.round(t[T.C_ALPN])));
    setVal("ctl-c-attest-pol", String(Math.round(t[T.C_ATTEST_POL])));
    setVal("ctl-c-dgram", String(Math.round(t[T.C_DGRAM_BYTES]))); setText("v-c-dgram", `${Math.round(t[T.C_DGRAM_BYTES])} B`);
    const paired = t[T.C_PAIRED] > 0.5; setText("btn-c-paired", `Paired: ${paired ? "ON" : "OFF"}`); toggleClass("btn-c-paired", "ok", paired); toggleClass("btn-c-paired", "fault", !paired);
    const revoked = t[T.C_REVOKED] > 0.5; setText("btn-c-revoked", `Revoked: ${revoked ? "ON" : "OFF"}`); toggleClass("btn-c-revoked", "fault", revoked);
    const attested = t[T.C_ATTESTED] > 0.5; setText("btn-c-attested", `Attested: ${attested ? "ON" : "OFF"}`); toggleClass("btn-c-attested", "ok", attested); toggleClass("btn-c-attested", "warn", !attested);
    const doorAlone = t[T.C_DOOR_ALONE] > 0.5; setText("btn-c-door", `Door: ${doorAlone ? "Alone" : "Combined"}`); toggleClass("btn-c-door", "ok", doorAlone); toggleClass("btn-c-door", "fault", !doorAlone);
    const delExp = t[T.C_DELEG_EXP] > 0.5; setText("btn-c-delexp", `DelegExp: ${delExp ? "ON" : "OFF"}`); toggleClass("btn-c-delexp", "warn", delExp);

    // Mode 1 controls
    setVal("ctl-k-preset", String(Math.round(t[T.K_PRESET])));
    setVal("ctl-k-bug", String(Math.round(t[T.K_BUG])));
    setVal("ctl-k-loss", String(Math.round(t[T.K_LOSS]))); setText("v-k-loss", `${Math.round(t[T.K_LOSS])}%`);
    setVal("ctl-k-dup", String(Math.round(t[T.K_DUP]))); setText("v-k-dup", `${Math.round(t[T.K_DUP])}%`);
    setVal("ctl-k-reord", String(Math.round(t[T.K_REORDER]))); setText("v-k-reord", `${Math.round(t[T.K_REORDER])}%`);
    setVal("ctl-k-rate", String(Math.round(t[T.K_RATE_CAP]))); setText("v-k-rate", `${Math.round(t[T.K_RATE_CAP])}/64`);
    const outOn = t[T.K_OUTAGE] > 0.5; setText("btn-k-outage", `Outage: ${outOn ? "ON" : "OFF"}`); toggleClass("btn-k-outage", "fault", outOn);
    const revOn = t[T.K_REVOKE_TEST] > 0.5; setText("btn-k-revoke", `Revoke Probe: ${revOn ? "4003" : "OFF"}`); toggleClass("btn-k-revoke", "warn", revOn);

    // Mode 2 controls
    setVal("ctl-m-preset", String(Math.round(t[T.M_PRESET])));
    setVal("ctl-m-enc", String(Math.round(t[T.M_ENC])));
    setVal("ctl-m-rate", String(Math.round(t[T.M_RATE_IDX])));
    setVal("ctl-m-ch", String(Math.round(t[T.M_CH]))); setText("v-m-ch", String(Math.round(t[T.M_CH])));
    setVal("ctl-m-seq0", String(Math.round(t[T.M_SEQ0]))); setText("v-m-seq0", String(Math.round(t[T.M_SEQ0])));
    setVal("ctl-m-jit", t[T.M_JIT_MS].toFixed(1)); setText("v-m-jit", t[T.M_JIT_MS].toFixed(1));
    setVal("ctl-m-vkb", String(Math.round(t[T.M_VID_KB]))); setText("v-m-vkb", `${Math.round(t[T.M_VID_KB])} KB`);
    setVal("ctl-m-vloss", String(Math.round(t[T.M_VID_LOSS]))); setText("v-m-vloss", String(Math.round(t[T.M_VID_LOSS])));
    setVal("ctl-m-ptime", String(Math.round(t[T.M_PTIME]))); setText("v-m-ptime", `${Math.round(t[T.M_PTIME])} ms`);
    setVal("ctl-m-ptp", String(Math.round(t[T.M_PTP_SEC]))); setText("v-m-ptp", `${Math.round(t[T.M_PTP_SEC])} s`);

    // Mode 3 controls
    setVal("ctl-r-preset", String(Math.round(t[T.R_PRESET])));
    setVal("ctl-r-stag", String(Math.round(t[T.R_STAGGER]))); setText("v-r-stag", `${Math.round(t[T.R_STAGGER])} ms`);
    setVal("ctl-r-lan", String(Math.round(t[T.R_LAN_RTT]))); setText("v-r-lan", `${Math.round(t[T.R_LAN_RTT])} ms`);
    setVal("ctl-r-rel", String(Math.round(t[T.R_REL_RTT]))); setText("v-r-rel", `${Math.round(t[T.R_REL_RTT])} ms`);
    setVal("ctl-r-ttl", String(Math.round(t[T.R_TTL_S]))); setText("v-r-ttl", `${Math.round(t[T.R_TTL_S])} s`);
    setVal("ctl-r-age", String(Math.round(t[T.R_AGE_S]))); setText("v-r-age", `${Math.round(t[T.R_AGE_S])} s`);
    setVal("ctl-r-bo", String(Math.round(t[T.R_BO_BASE]))); setText("v-r-bo", `${Math.round(t[T.R_BO_BASE])} ms`);
    setVal("ctl-r-jit", String(Math.round(t[T.R_BO_JIT]))); setText("v-r-jit", `${Math.round(t[T.R_BO_JIT])}%`);
    const lanFail = t[T.R_LAN_FAIL] > 0.5; setText("btn-r-fail", `LAN Fault: ${lanFail ? "ON" : "OFF"}`); toggleClass("btn-r-fail", "fault", lanFail);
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
    wasm.init_studio(6000);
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

  function drawCore() {
    const c = readCore();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`REACH CORE ("framing_only":true)  ·  ROLE=${c.roleName.toUpperCase()}  ·  ${c.alpnName.toUpperCase()}  ·  GATE=${c.closeCode} (${c.closeName})`, 16, 26);
    ctx.fillStyle = c.admitted ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`grants=${c.grantMaskHex}  deleg=${c.delegMaskHex}  attest=${c.attestPolicyName}(${c.attested ? "yes" : "no"})  door=${c.doorValid ? "STAND-ALONE OK" : "VIOLATION"}  hint=${c.hint.route_word} [REDACTED]`, 16, 44);

    // Left: 13-ALPN reach/<word>/1 Grant Matrix
    const ty = 56, lh = H - 82, lw = Math.floor((W - 40) * 0.58);
    panel(16, ty, lw, lh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("13-ALPN GRANT MATRIX (reach/<word>/1 · ROLE / GRANT / SENS / NO-DEL / DELEG)", 28, ty + 18);
    const rowH = Math.floor((lh - 34) / 13);
    c.alpnMatrix.forEach((row, i) => {
      const y = ty + 28 + i * rowH;
      if (row.selected) {
        ctx.fillStyle = row.admitted ? "rgba(155,216,178,0.14)" : "rgba(255,129,118,0.16)";
        ctx.fillRect(22, y - 2, lw - 12, rowH - 2);
      }
      ctx.fillStyle = row.selected ? C.ink : C.sec;
      ctx.fillText(row.name.padEnd(18, " "), 28, y + rowH * 0.65);
      const pills = [
        ["ROLE", row.roleAllowed, C.info],
        ["GRANT", row.granted, C.ok],
        ["SENS", row.sensitive, C.warn],
        ["NO-DEL", row.nonDelegable, C.fault],
        ["DELEG", row.delegable, C.signal],
      ];
      pills.forEach(([lbl, on, col], j) => {
        const px = 166 + j * Math.min(64, (lw - 180) / 5);
        ctx.fillStyle = on ? col : "#20252a";
        ctx.fillRect(px, y + 2, 48, Math.max(12, rowH - 8));
        ctx.fillStyle = on ? "#090b0c" : "#566066";
        ctx.fillText(lbl, px + 5, y + rowH * 0.65);
      });
    });

    // Top Right: AcceptGate Close Codes 0 & 4001..4009
    const rx = 24 + lw, rw = W - rx - 16, rth = Math.floor(lh * 0.58);
    panel(rx, ty, rw, rth, C.face, c.admitted ? C.ok : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText("ACCEPTGATE CLOSE CODES (0 / 4001..4009)", rx + 12, ty + 18);
    const codes = [0, 4001, 4002, 4003, 4004, 4005, 4006, 4007, 4008, 4009];
    const ch = Math.floor((rth - 30) / 10);
    codes.forEach((code, i) => {
      const y = ty + 28 + i * ch;
      const active = c.closeCode === code;
      if (active) {
        ctx.fillStyle = code === 0 ? "rgba(155,216,178,0.22)" : "rgba(255,129,118,0.22)";
        ctx.fillRect(rx + 8, y - 1, rw - 16, ch - 2);
      }
      ctx.fillStyle = active ? (code === 0 ? C.ok : C.fault) : C.muted;
      ctx.fillText(`${String(code).padStart(4, " ")}  ${CLOSE_NAMES[code]}`, rx + 14, y + ch * 0.68);
    });

    // Bottom Right: Framing-Only & Redacted Hint/PathReport Card
    const by = ty + rth + 8, bh = lh - rth - 8;
    panel(rx, by, rw, bh, C.face, C.warn);
    ctx.fillStyle = C.warn; ctx.fillText('WIRE CONTRACT ("framing_only":true) & REDACTED HINT', rx + 12, by + 18);
    const info = [
      ["framing_only", "true (carrier-neutral wire contract)", C.warn],
      ["Door rule", c.doorStandAlone ? "Stand-alone Door OK" : "REJECTED: DoorMustStandAlone", c.doorValid ? C.ok : C.fault],
      ["MCP rule", c.mcpDirectRefused ? "Direct MCP refused (delegated only)" : "Delegated MCP policy active", C.info],
      ["Hint", `route_word="${c.hint.route_word}" · redacted=true`, C.ok],
      ["PathReport", c.pathReport.display_redacted, C.sec],
    ];
    info.forEach(([k, v, col], i) => {
      const y = by + 38 + i * Math.min(24, (bh - 42) / 5);
      ctx.fillStyle = C.muted; ctx.fillText(k, rx + 12, y);
      ctx.fillStyle = col; ctx.fillText(v, rx + 96, y);
    });
  }

  function drawKit() {
    const k = readKit();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`CONFORMANCE KIT  ·  SUITE ${k.passed}/7 ${k.allPassed ? "PASS" : "FAULT"}  ·  SENT=${k.sent} DELIV=${k.delivered}  ·  REVOKE=${k.revokeCloseCode}`, 16, 26);
    ctx.fillStyle = k.allPassed ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`loss=${k.droppedLoss}  dup=${k.duplicated}  reord=${k.reordered}  outage=${k.droppedOutage}  rate_lim=${k.rateLimited}  MemCarrier echo=${k.echoOk ? "OK" : "ERR"}`, 16, 44);

    // Top: 64-Packet Seeded FaultChannel Strip
    const ty = 56, th = Math.floor((H - 126) * 0.48);
    panel(16, ty, W - 32, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("SEEDED FAULTCHANNEL 64-PACKET TRACE (green=ok, red=loss, cyan=dup, amber=reorder, purple=outage, gray=rate-limit)", 28, ty + 18);
    const gx = 28, gy = ty + 28, gw = W - 56, gh = th - 46;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    const cols = [C.ok, C.fault, C.info, C.warn, "#c78dff", "#687175"];
    const bw = gw / 64;
    for (let i = 0; i < 64; i++) {
      const st = k.pktStates[i];
      const lat = k.pktLatMs[i];
      const h = st === 1 || st === 4 || st === 5 ? gh * 0.18 : Math.max(8, (lat / 48) * (gh - 8));
      ctx.fillStyle = cols[st] || C.ok;
      ctx.fillRect(gx + i * bw + 1, gy + gh - h, Math.max(3, bw - 2), h);
    }
    ctx.fillStyle = C.muted;
    ctx.fillText("pkt 0", gx, gy + gh + 12);
    ctx.fillText(`rate_cap=${k.rateCap}`, gx + gw * 0.45, gy + gh + 12);
    ctx.fillText("pkt 63", gx + gw - 36, gy + gh + 12);

    // Bottom Left: 7/7 ConformanceSuite Scorecard
    const by = ty + th + 8, bh = H - by - 26, lw = Math.floor((W - 40) * 0.56);
    panel(16, by, lw, bh, C.face, k.allPassed ? C.ok : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText(`CONFORMANCESUITE (${k.passed}/7 RULES)`, 28, by + 18);
    const rh = Math.min(26, (bh - 32) / 7);
    k.rules.forEach((rule, i) => {
      const y = by + 34 + i * rh;
      ctx.fillStyle = rule.passed ? C.ok : C.fault;
      ctx.fillText(rule.passed ? "[PASS]" : "[FAIL]", 28, y);
      ctx.fillStyle = C.ink; ctx.fillText(rule.name, 78, y);
      ctx.fillStyle = C.muted; ctx.fillText(`code=${rule.closeCode} (${rule.closeName})`, lw - 140, y);
    });

    // Bottom Right: MemCarrier & Fault Counters
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("MEMCARRIER & FAULT COUNTERS (bm_reach_kit)", rx + 12, by + 18);
    const rows = [
      ["MemCarrier Echo", k.echoOk ? "PASS (0 corruption)" : "FAIL", C.ok],
      ["Peer Revocation", k.revokeTest ? `DENIED (${k.revokeCloseCode} Revoked)` : "Active (0 Ok)", k.revokeTest ? C.warn : C.ok],
      ["Delivered / Sent", `${k.delivered} / ${k.sent} (incl. +${k.duplicated} dup)`, C.info],
      ["Dropped (Loss/Out)", `${k.droppedLoss} loss · ${k.droppedOutage} outage`, k.droppedLoss + k.droppedOutage > 0 ? C.fault : C.ok],
      ["Reordered / Rate", `${k.reordered} reord · ${k.rateLimited} rate-limited`, C.warn],
    ];
    rows.forEach(([lbl, val, col], i) => {
      const y = by + 38 + i * Math.min(28, (bh - 42) / 5);
      ctx.fillStyle = C.muted; ctx.fillText(lbl, rx + 12, y);
      ctx.fillStyle = col; ctx.fillText(val, rx + 132, y);
    });
  }

  function drawMedia() {
    const m = readMedia();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`REACH MEDIA  ·  AES67 ${m.encodingLabel}/${m.sampleRate}/${m.channels} (${m.bitrateKbps} kbps)  ·  SEQ WRAPS=${m.seqWraps}  ·  JIT=${m.jitterTicks} ticks`, 16, 26);
    ctx.fillStyle = m.vidComplete ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(`RTP pkt=${m.pktBytes}B (12B hdr)  video=${m.vidRx}/${m.vidChunks} chunks (${m.vidComplete ? "COMPLETE" : "INCOMPLETE"})  PTP->RTP aud=${m.rtpTsAudio} vid=${m.rtpTsVideo}`, 16, 44);

    // Top Left: RFC 3550 §A.8 Jitter & Mod-65536 Sequence Wrap
    const ty = 56, th = Math.floor((H - 126) * 0.5), lw = Math.floor((W - 40) * 0.54);
    panel(16, ty, lw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`RFC 3550 §A.8 JITTER TRACE & MOD-65536 WRAP (${m.rtpSeqs[0]} → ${m.rtpSeqs[31]})`, 28, ty + 18);
    const gx = 28, gy = ty + 28, gw = lw - 24, gh = th - 46;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    const maxJ = Math.max(10, ...m.rtpJitter);
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 32; i++) {
      const x = gx + (i / 31) * gw, y = gy + gh - (m.rtpJitter[i] / maxJ) * (gh - 8);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.lineWidth = 1;
    // Mark wrap crossing
    for (let i = 1; i < 32; i++) {
      if (m.rtpSeqs[i] < m.rtpSeqs[i - 1]) {
        const wx = gx + (i / 31) * gw;
        ctx.strokeStyle = C.warn; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(wx, gy); ctx.lineTo(wx, gy + gh); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = C.warn; ctx.fillText("65535→0 WRAP", Math.min(gx + gw - 80, wx + 4), gy + 14);
      }
    }
    ctx.fillStyle = C.muted;
    ctx.fillText(`seq=${m.rtpSeqs[0]}`, gx, gy + gh + 12);
    ctx.fillText(`J_q4>>4 = ${m.jitterTicks} ticks`, gx + gw - 110, gy + gh + 12);

    // Top Right: AES67 PCM Waveform Preview
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, ty, rw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`AES67 ${m.encodingLabel} PCM FRAME (${m.pktBytes}B · Δt=${(m.deltaNs / 1e6).toFixed(2)}ms)`, rx + 12, ty + 18);
    const wx0 = rx + 16, wy0 = ty + 28, ww = rw - 32, wh = th - 46;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(wx0, wy0, ww, wh);
    const midY = wy0 + wh * 0.5;
    ctx.strokeStyle = "#2b3238"; ctx.beginPath(); ctx.moveTo(wx0, midY); ctx.lineTo(wx0 + ww, midY); ctx.stroke();
    ctx.strokeStyle = C.ok; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 32; i++) {
      const x = wx0 + (i / 31) * ww, y = midY - m.rtpWave[i] * (wh * 0.42);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.lineWidth = 1;

    // Bottom Left: Chunked Video Reassembly Grid
    const by = ty + th + 8, bh = H - by - 26;
    panel(16, by, lw, bh, C.face, m.vidComplete ? C.ok : C.warn);
    ctx.fillStyle = C.muted; ctx.fillText(`CHUNKED VIDEO REASSEMBLER (16B hdr · ${m.vidRx}/${m.vidChunks} chunks · ${m.vidComplete ? "ASSEMBLED" : "WAITING"})`, 28, by + 18);
    const cw = (lw - 32) / 8, ch = Math.min(36, (bh - 42) / 2);
    for (let i = 0; i < 16; i++) {
      const col = i % 8, row = Math.floor(i / 8);
      const x = 28 + col * cw, y = by + 30 + row * (ch + 6);
      const active = i < m.vidChunks;
      const st = m.vidChunkStates[i];
      ctx.fillStyle = !active ? "#121518" : st === 1 ? "rgba(155,216,178,0.28)" : st === 2 ? "rgba(156,203,219,0.28)" : "rgba(255,129,118,0.28)";
      ctx.fillRect(x + 2, y, cw - 6, ch);
      ctx.strokeStyle = !active ? "#22272c" : st === 0 ? C.fault : st === 2 ? C.info : C.ok;
      ctx.strokeRect(x + 2, y, cw - 6, ch);
      ctx.fillStyle = !active ? "#485258" : C.ink;
      ctx.fillText(active ? `#${i}${st === 2 ? "O" : st === 0 ? "X" : ""}` : "--", x + 8, y + ch * 0.62);
    }

    // Bottom Right: PTP-to-RTP & Canonical AES67 SDP Lines
    panel(rx, by, rw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("PTP-TO-RTP CLOCK & AES67 SDP LINES (bm_reach_media)", rx + 12, by + 18);
    m.sdpLines.forEach((line, i) => {
      ctx.fillStyle = i === 0 ? C.signal : i === 3 ? C.warn : C.info;
      ctx.fillText(line, rx + 12, by + 38 + i * Math.min(22, (bh - 68) / 5));
    });
    ctx.fillStyle = C.ok;
    ctx.fillText(`ptp=${m.ptpSec}s → rtp_aud=${m.rtpTsAudio} · rtp_90k=${m.rtpTsVideo}`, rx + 12, by + bh - 12);
  }

  function drawClient() {
    const r = readClient();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`CLIENT RACE  ·  WINNER=${r.winnerRouteWord.toUpperCase()} (${r.winnerState} @ ${r.winnerMs}ms)  ·  CANCELLED=${r.cancelledCount}  ·  MEM=${r.memHit ? "HIT" : "MISS"}`, 16, 26);
    ctx.fillStyle = r.memHit ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(`stagger=${r.staggerMs}ms  RouteMemory valid=${r.memValidCount}/4 (TTL=${r.memTtlSec}s age=${r.memAgeSec}s)  next_backoff=${r.nextBackoffMs}ms  hints=REDACTED`, 16, 44);

    // Top: Staggered ConnectRace Waterfall
    const ty = 56, th = Math.floor((H - 126) * 0.52);
    panel(16, ty, W - 32, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("STAGGERED CONNECTRACE WATERFALL (gray=stagger, cyan=TransportOpen, green=ExchangeVerified winner, red=Fail/Timeout)", 28, ty + 18);
    const gx = 148, gy = ty + 30, gw = W - 180, gh = th - 44;
    const maxMs = Math.max(220, ...r.attempts.map((a) => a.doneMs + 20));
    const rh = gh / 4;
    r.attempts.forEach((a, i) => {
      const y = gy + i * rh;
      const xLaunch = gx + (a.launchMs / maxMs) * gw;
      const xOpen = gx + (a.openMs / maxMs) * gw;
      const xDone = gx + (a.doneMs / maxMs) * gw;
      ctx.fillStyle = a.state === "ExchangeVerified" ? C.ok : C.sec;
      ctx.fillText(`${a.id} (${a.route_word})`, 28, y + rh * 0.56);
      // Stagger bar
      ctx.fillStyle = "#22272c"; ctx.fillRect(gx, y + 6, Math.max(2, xLaunch - gx), rh - 14);
      // Connecting -> TransportOpen
      ctx.fillStyle = a.state === "Failed" || a.state === "TimedOut" ? C.fault : C.info;
      ctx.fillRect(xLaunch, y + 6, Math.max(4, xOpen - xLaunch), rh - 14);
      // Exchange verification segment
      ctx.fillStyle = a.state === "ExchangeVerified" ? C.ok : a.state === "Cancelled" ? "#485258" : C.fault;
      ctx.fillRect(xOpen, y + 6, Math.max(4, xDone - xOpen), rh - 14);
      ctx.fillStyle = a.state === "ExchangeVerified" ? C.ok : C.muted;
      ctx.fillText(`${a.state} (${a.doneMs}ms)`, Math.min(gx + gw - 145, xDone + 6), y + rh * 0.56);
    });

    // Bottom Left: Jittered Exponential Backoff Curve
    const by = ty + th + 8, bh = H - by - 26, lw = Math.floor((W - 40) * 0.5);
    panel(16, by, lw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`JITTERED BACKOFF (base=${r.backoffBaseMs}ms ±${r.backoffJitterPct}% · stable_reset=${r.stableReset ? "ARMED" : "HOLD"})`, 28, by + 18);
    const bx = 28, bY = by + 28, bw = lw - 24, bH = bh - 44;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(bx, bY, bw, bH);
    const maxB = Math.max(500, ...r.backoffCurveMs);
    const colW = bw / 8;
    r.backoffCurveMs.forEach((ms, i) => {
      const h = Math.max(4, (ms / maxB) * (bH - 12));
      ctx.fillStyle = i === 0 ? C.signal : C.info;
      ctx.fillRect(bx + i * colW + 4, bY + bH - h, colW - 8, h);
      ctx.fillStyle = C.muted;
      ctx.fillText(`#${i}`, bx + i * colW + 8, bY + bH + 12);
    });

    // Bottom Right: RouteMemory LRU & Redacted Discovery Hints
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("ROUTEMEMORY LRU & REDACTED DISCOVERY HINTS (bm_reach_client)", rx + 12, by + 18);
    r.memorySlots.forEach((slot, i) => {
      const y = by + 38 + i * Math.min(26, (bh - 42) / 5);
      const hint = r.discoveryHints[i];
      ctx.fillStyle = slot.valid ? C.ok : C.fault;
      ctx.fillText(`LRU[${slot.slot}] ${slot.route_word.padEnd(6, " ")} ${slot.valid ? "VALID" : "EXPIRED"} (${slot.ageSec}s)`, rx + 12, y);
      ctx.fillStyle = C.info;
      ctx.fillText(`hint=${hint.route_word} [redacted=${hint.redacted}]`, rx + Math.max(195, rw * 0.52), y);
    });
    ctx.fillStyle = C.warn;
    ctx.fillText("Redaction invariant: RouteHint/MatchedHint print route_word ONLY (fallback_only:true).", rx + 12, by + bh - 12);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawCore();
    else if (mode === 1) drawKit();
    else if (mode === 2) drawMedia();
    else drawClient();
    ctx.font = MONO_SM; ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   edges=${edges}   framing_only=true   hash=${hex32(wasm.get_hash())}   imports=${importCount}`, 16, H - 10);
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

    bindSel("ctl-c-preset", "core_preset"); bindSel("ctl-c-role", "core_role");
    bindSel("ctl-c-alpn", "core_alpn"); bindSel("ctl-c-attest-pol", "core_attest_pol");
    bind("ctl-c-dgram", "core_dgram");
    $("btn-c-paired").addEventListener("click", () => dispatch("c_paired"));
    $("btn-c-revoked").addEventListener("click", () => dispatch("c_revoked"));
    $("btn-c-attested").addEventListener("click", () => dispatch("c_attested"));
    $("btn-c-door").addEventListener("click", () => dispatch("c_door"));
    $("btn-c-delexp").addEventListener("click", () => dispatch("c_delexp"));

    bindSel("ctl-k-preset", "kit_preset"); bindSel("ctl-k-bug", "kit_bug");
    bind("ctl-k-loss", "kit_loss"); bind("ctl-k-dup", "kit_dup");
    bind("ctl-k-reord", "kit_reorder"); bind("ctl-k-rate", "kit_rate_cap");
    $("btn-k-outage").addEventListener("click", () => dispatch("k_outage"));
    $("btn-k-revoke").addEventListener("click", () => dispatch("k_revoke"));
    $("btn-k-clean").addEventListener("click", () => dispatch("k_clean"));

    bindSel("ctl-m-preset", "media_preset"); bindSel("ctl-m-enc", "media_enc"); bindSel("ctl-m-rate", "media_rate");
    bind("ctl-m-ch", "media_ch"); bind("ctl-m-seq0", "media_seq0"); bind("ctl-m-jit", "media_jit");
    bind("ctl-m-vkb", "media_vid_kb"); bind("ctl-m-vloss", "media_vid_loss");
    bind("ctl-m-ptime", "media_ptime"); bind("ctl-m-ptp", "media_ptp_sec");

    bindSel("ctl-r-preset", "client_preset");
    bind("ctl-r-stag", "client_stagger"); bind("ctl-r-lan", "client_lan_rtt"); bind("ctl-r-rel", "client_rel_rtt");
    bind("ctl-r-ttl", "client_ttl"); bind("ctl-r-age", "client_age");
    bind("ctl-r-bo", "client_bo_base"); bind("ctl-r-jit", "client_bo_jit");
    $("btn-r-fail").addEventListener("click", () => dispatch("r_fail"));
    $("btn-r-warm").addEventListener("click", () => dispatch("r_warm"));
    $("btn-r-exp").addEventListener("click", () => dispatch("r_exp"));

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
      const resp = await fetch("reach_mesh_studio.wasm");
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
      if (out) out.textContent = JSON.stringify({ ready: true, framing_only: true, protocolVersion: "2024-11-05", studio: "reach_mesh_studio", tools: TOOLS.map((x) => x.name) }, null, 2);
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) { el.style.display = "block"; el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`; }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
