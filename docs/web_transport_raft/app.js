(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["raft", "quic", "tls", "rtp"];
  const MODE_TITLES = ["RAFT", "QUIC", "TLS 1.3 (FRAMING ONLY)", "SDP & RTP"];
  const ROLES = ["FOLLOWER", "CANDIDATE", "LEADER"];
  const RAFT_EVS = ["-", "START_ELECT", "ELECTED", "QUORUM_FAIL", "APPEND", "COMMIT", "NO_LEADER", "STEP_DOWN", "PARTITION", "HEAL"];
  const QUIC_HDRS = ["Initial", "0-RTT", "Handshake", "Short 1-RTT"];
  const QUIC_FRAMES = ["STREAM", "ACK", "CONNECTION_CLOSE"];
  const QUIC_ERRS = ["OK", "VarintOverflow", "CidTooLong", "InvalidAckRange", "ShortHeaderScid", "TruncatedVarint"];
  const QUIC_VI_LABELS = ["37", "15293", "494878333", "151288809941952652", "63", "16384", "2^62 (overflow)"];
  const TLS_MSGS = ["ClientHello", "ServerHello", "ApplicationData", "Alert"];
  const TLS_SNIS = ["studio.bloodmagic.dev", "api.voidfab.io", "evil.local\\r\\nHost:x", "bad\\0host", "127.0.0.1", "(empty)"];
  const TLS_DOWNS = ["none", "TLS 1.2 (DOWNGRD\\x01)", "TLS 1.1 (DOWNGRD\\x00)"];
  const TLS_CIPHERS = ["TLS_AES_128_GCM_SHA256", "TLS_AES_256_GCM_SHA384", "TLS_CHACHA20_POLY1305_SHA256", "TLS_RSA_AES128_CBC_SHA"];
  const TLS_ALPNS = ["h3", "h2", "http/1.1", "mismatch"];
  const TLS_ERRS = [
    "OK", "RecordOverflow", "SniControlChar", "SniIpLiteral", "SniEmpty",
    "DowngradeTls12", "DowngradeTls11", "LegacyCipherRejected", "AlpnMismatch",
  ];
  const RTP_CLKS = [8000, 48000, 90000];
  const RTP_CODECS = ["PCMU/8000", "opus/48000/2", "H264/90000"];
  const RTP_ERRS = ["OK", "BadVersion", "BadPadding", "SsrcCollision", "SeqOutOfOrder", "BadCsrc"];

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
    rf_sel: 0, raft_sel: 0,
    rf_pmask: 1, pmask: 1, partition_mask: 1,
    rf_split: 2, split_fault: 2,
    q_vi: 10, varint_preset: 10,
    q_hdr: 11, hdr_type: 11,
    q_dcid: 12, dcid_len: 12,
    q_scid: 13, scid_len: 13,
    q_pn: 14, pkt_num: 14,
    q_ftype: 15, frame_type: 15,
    q_sid: 16, stream_id: 16,
    q_soff: 17, stream_off: 17,
    q_slen: 18, stream_len: 18,
    q_sfin: 19, stream_fin: 19,
    q_ackl: 20, ack_largest: 20,
    q_ackr: 21, ack_range: 21,
    q_ccerr: 22, cc_err: 22,
    t_msg: 30, tls_msg: 30,
    t_sni: 31, sni_preset: 31,
    t_down: 32, downgrade: 32,
    t_cipher: 33, cipher: 33,
    t_alpn: 34, alpn: 34,
    t_reclen: 35, rec_len: 35,
    r_ver: 40, rtp_version: 40,
    r_pad: 41, padding: 41,
    r_padlen: 42, pad_len: 42,
    r_pt: 43, pt: 43,
    r_cc: 44, csrc_count: 44,
    r_plen: 45, payload_len: 45,
    r_collide: 46, ssrc_collide: 46,
    r_jit: 47, jitter_ms: 47,
    r_clk: 48, clock_idx: 48,
    r_mark: 49, marker: 49,
    r_seq: 50, seq: 50,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    RF_PMASK: 4, RF_TICK: 5, RF_RPCS: 6, RF_TERM: 7, RF_LDR: 8, RF_CMIT: 9,
    RF_SAFE: 10, RF_VIOL: 11, RF_SPLIT: 12, RF_EV_HEAD: 13, RF_EV_CNT: 14, RF_VOTES: 15, RF_SEL: 16,
    Q_VIPRE: 20, Q_VI_LEN: 21, Q_VI_OK: 22, Q_VI_PFX: 23, Q_HDR: 24, Q_DCID: 25, Q_SCID: 26,
    Q_PN: 27, Q_FTYPE: 28, Q_SID: 29, Q_SOFF: 30, Q_SLEN: 31, Q_SFIN: 32, Q_ACK_L: 33, Q_ACK_R: 34,
    Q_CC_ERR: 35, Q_WLEN: 36, Q_ERR: 37, Q_VI_HI: 38, Q_VI_LO: 39,
    T_MSG: 44, T_SNI_PRE: 45, T_SNI_LEN: 46, T_DOWN: 47, T_CIPHER: 48, T_ALPN: 49,
    T_RECLEN: 50, T_WLEN: 51, T_ERR: 52, T_CTYPE: 53,
    P_VER: 58, P_PAD: 59, P_PADLEN: 60, P_PT: 61, P_CC: 62, P_PLEN: 63, P_SEQ: 64, P_TS: 65,
    P_SSRC_A: 66, P_SSRC_B: 67, P_COLLIDE: 68, P_JIT_IN: 69, P_CLK: 70, P_ROLL: 71, P_PKTS: 72,
    P_JITTER: 73, P_LAST_D: 74, P_HDRLEN: 75, P_WLEN: 76, P_ERR: 77, P_HEAD: 78, P_MARK: 79,
    MCP_CMDS: 82, MCP_CODE: 83, MCP_OP: 84, CLICKS: 85,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across Raft, QUIC, TLS 1.3 (framing only), and SDP/RTP.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (raft|quic|tls|rtp or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "raft_action", description: "Run Raft action: step|elect|append|partition|heal|split_fault.", inputSchema: { type: "object", properties: { action: { type: "string" }, arg: { type: "number" } }, required: ["action"] } },
    { name: "rtp_step", description: "Inject N RTP packets (1..32) to observe jitter & seq rollover.", inputSchema: { type: "object", properties: { count: { type: "number" } } } },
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

  function writeBytes(ptr, str, maxLen) {
    const out = new Uint8Array(memory.buffer, ptr, maxLen);
    const n = Math.min(maxLen, str.length);
    for (let i = 0; i < n; i++) out[i] = str.charCodeAt(i) & 0x7f;
    return n;
  }

  function readHex(ptr, len) {
    if (!len) return "";
    const bytes = new Uint8Array(memory.buffer, ptr, len);
    let out = "";
    for (let i = 0; i < bytes.length; i++) {
      if (i) out += " ";
      out += bytes[i].toString(16).padStart(2, "0");
    }
    return out;
  }

  function readRaft() {
    const t = tel();
    const roles = new Uint32Array(memory.buffer, wasm.get_raft_role_ptr(), 5);
    const terms = new Uint32Array(memory.buffer, wasm.get_raft_term_ptr(), 5);
    const votes = new Uint32Array(memory.buffer, wasm.get_raft_vote_ptr(), 5);
    const llens = new Uint32Array(memory.buffer, wasm.get_raft_llen_ptr(), 5);
    const cmits = new Uint32Array(memory.buffer, wasm.get_raft_cmit_ptr(), 5);
    const logs = new Uint32Array(memory.buffer, wasm.get_raft_logs_ptr(), 40);
    const evRaw = new Uint32Array(memory.buffer, wasm.get_raft_ev_ptr(), 64);
    const pmask = Math.round(t[TEL.RF_PMASK]);
    const nodes = [];
    for (let i = 0; i < 5; i++) {
      const log = [];
      for (let j = 0; j < llens[i]; j++) log.push(logs[i * 8 + j]);
      nodes.push({
        id: i,
        roleId: roles[i],
        role: ROLES[roles[i]] || "FOLLOWER",
        term: terms[i],
        votedFor: votes[i] === 5 ? null : votes[i],
        logLen: llens[i],
        commitIdx: cmits[i],
        partition: ((pmask >>> i) & 1) ? "B" : "A",
        logTerms: log,
      });
    }
    const evCnt = Math.round(t[TEL.RF_EV_CNT]);
    const evHead = Math.round(t[TEL.RF_EV_HEAD]);
    const events = [];
    for (let i = 0; i < evCnt; i++) {
      const idx = (evHead - evCnt + i + 16) % 16;
      const b = idx * 4;
      events.push({ kind: RAFT_EVS[evRaw[b]] || String(evRaw[b]), term: evRaw[b + 1], src: evRaw[b + 2], info: evRaw[b + 3] });
    }
    const ldr = Math.round(t[TEL.RF_LDR]);
    return {
      tick: Math.round(t[TEL.RF_TICK]),
      rpcs: Math.round(t[TEL.RF_RPCS]),
      maxTerm: Math.round(t[TEL.RF_TERM]),
      leader: ldr < 5 ? ldr : null,
      maxCommit: Math.round(t[TEL.RF_CMIT]),
      partitionMask: pmask,
      electionSafetyOk: t[TEL.RF_SAFE] > 0.5,
      violationTerm: Math.round(t[TEL.RF_VIOL]),
      splitBrainFault: t[TEL.RF_SPLIT] > 0.5,
      votesLast: Math.round(t[TEL.RF_VOTES]),
      selectedNode: Math.round(t[TEL.RF_SEL]),
      crc: hex32(wasm.get_rf_crc()),
      nodes,
      events,
    };
  }

  function readQuic() {
    const t = tel();
    const err = Math.round(t[TEL.Q_ERR]);
    const viPre = Math.round(t[TEL.Q_VIPRE]);
    const viLen = Math.round(t[TEL.Q_VI_LEN]);
    const wLen = Math.round(t[TEL.Q_WLEN]);
    const hdrId = Math.round(t[TEL.Q_HDR]);
    const ftId = Math.round(t[TEL.Q_FTYPE]);
    return {
      varintPreset: viPre,
      varintValue: QUIC_VI_LABELS[viPre] || "?",
      varintLen: viLen,
      varintPrefix: Math.round(t[TEL.Q_VI_PFX]).toString(2).padStart(2, "0"),
      varintOk: t[TEL.Q_VI_OK] > 0.5,
      varintHex: readHex(wasm.get_quic_vi_ptr(), viLen),
      headerTypeId: hdrId,
      headerType: QUIC_HDRS[hdrId] || "Initial",
      isLong: hdrId !== 3,
      dcidLen: Math.round(t[TEL.Q_DCID]),
      scidLen: Math.round(t[TEL.Q_SCID]),
      packetNumber: Math.round(t[TEL.Q_PN]),
      frameTypeId: ftId,
      frameType: QUIC_FRAMES[ftId] || "STREAM",
      streamId: Math.round(t[TEL.Q_SID]),
      streamOff: Math.round(t[TEL.Q_SOFF]),
      streamLen: Math.round(t[TEL.Q_SLEN]),
      streamFin: t[TEL.Q_SFIN] > 0.5,
      ackLargest: Math.round(t[TEL.Q_ACK_L]),
      ackFirstRange: Math.round(t[TEL.Q_ACK_R]),
      ccErr: Math.round(t[TEL.Q_CC_ERR]),
      wireLen: wLen,
      wireHex: readHex(wasm.get_quic_wire_ptr(), Math.min(64, wLen)),
      errCode: err,
      err: QUIC_ERRS[err] || "Unknown",
      ok: err === 0,
      crc: hex32(wasm.get_q_crc()),
    };
  }

  function readTls() {
    const t = tel();
    const err = Math.round(t[TEL.T_ERR]);
    const msgId = Math.round(t[TEL.T_MSG]);
    const sniId = Math.round(t[TEL.T_SNI_PRE]);
    const downId = Math.round(t[TEL.T_DOWN]);
    const cId = Math.round(t[TEL.T_CIPHER]);
    const aId = Math.round(t[TEL.T_ALPN]);
    const wLen = Math.round(t[TEL.T_WLEN]);
    return {
      framingOnly: true,
      cryptoEnabled: false,
      msgTypeId: msgId,
      msgType: TLS_MSGS[msgId] || "ClientHello",
      contentType: "0x" + Math.round(t[TEL.T_CTYPE]).toString(16),
      sniPreset: sniId,
      sni: TLS_SNIS[sniId] || "",
      sniLen: Math.round(t[TEL.T_SNI_LEN]),
      downgradeId: downId,
      downgrade: TLS_DOWNS[downId] || "none",
      cipherId: cId,
      cipher: TLS_CIPHERS[cId] || "",
      alpnId: aId,
      alpn: TLS_ALPNS[aId] || "h3",
      recordLen: Math.round(t[TEL.T_RECLEN]),
      wireLen: wLen,
      wireHex: readHex(wasm.get_tls_wire_ptr(), Math.min(64, wLen)),
      errCode: err,
      err: TLS_ERRS[err] || "Unknown",
      ok: err === 0,
      crc: hex32(wasm.get_t_crc()),
    };
  }

  function readRtp() {
    const t = tel();
    const err = Math.round(t[TEL.P_ERR]);
    const clkId = Math.round(t[TEL.P_CLK]);
    const wLen = Math.round(t[TEL.P_WLEN]);
    const jhist = Array.from(new Float32Array(memory.buffer, wasm.get_rtp_jhist_ptr(), 16));
    const shist = Array.from(new Uint32Array(memory.buffer, wasm.get_rtp_shist_ptr(), 16));
    const dhist = Array.from(new Float32Array(memory.buffer, wasm.get_rtp_dhist_ptr(), 16));
    return {
      version: Math.round(t[TEL.P_VER]),
      padding: t[TEL.P_PAD] > 0.5,
      padLen: Math.round(t[TEL.P_PADLEN]),
      marker: t[TEL.P_MARK] > 0.5,
      payloadType: Math.round(t[TEL.P_PT]),
      csrcCount: Math.round(t[TEL.P_CC]),
      headerLen: Math.round(t[TEL.P_HDRLEN]),
      payloadLen: Math.round(t[TEL.P_PLEN]),
      seq: Math.round(t[TEL.P_SEQ]),
      timestamp: t[TEL.P_TS] >>> 0,
      ssrcA: hex32(t[TEL.P_SSRC_A] >>> 0),
      ssrcB: hex32(t[TEL.P_SSRC_B] >>> 0),
      collisionInjected: t[TEL.P_COLLIDE] > 0.5,
      jitterInputMs: Math.round(t[TEL.P_JIT_IN]),
      clockIdx: clkId,
      clockHz: RTP_CLKS[clkId] || 48000,
      codec: RTP_CODECS[clkId] || "opus/48000/2",
      rollovers: Math.round(t[TEL.P_ROLL]),
      packets: Math.round(t[TEL.P_PKTS]),
      jitterMs: +t[TEL.P_JITTER].toFixed(3),
      lastDeltaMs: +t[TEL.P_LAST_D].toFixed(2),
      head: Math.round(t[TEL.P_HEAD]),
      wireLen: wLen,
      wireHex: readHex(wasm.get_rtp_wire_ptr(), Math.min(32, wLen)),
      errCode: err,
      err: RTP_ERRS[err] || "Unknown",
      ok: err === 0,
      crc: hex32(wasm.get_p_crc()),
      jitterHist: jhist,
      seqHist: shist,
      deltaHist: dhist,
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "raft",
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
      raft: readRaft(),
      quic: readQuic(),
      tls: readTls(),
      rtp: readRtp(),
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
    else if (action === "reset") wasm.init_studio(5101);
    else if (action === "rf_step") wasm.raft_step();
    else if (action === "rf_elect") wasm.raft_elect(Math.round(t[TEL.RF_SEL]));
    else if (action === "rf_append") wasm.raft_append();
    else if (action === "rf_partition") wasm.raft_partition(payload !== undefined ? Number(payload) : 24);
    else if (action === "rf_heal") wasm.raft_heal();
    else if (action === "rf_fault") wasm.set_param(2, t[TEL.RF_SPLIT] > 0.5 ? 0 : 1);
    else if (action === "q_fin") wasm.set_param(19, t[TEL.Q_SFIN] > 0.5 ? 0 : 1);
    else if (action === "r_pad") wasm.set_param(41, t[TEL.P_PAD] > 0.5 ? 0 : 1);
    else if (action === "r_mark") wasm.set_param(49, t[TEL.P_MARK] > 0.5 ? 0 : 1);
    else if (action === "r_col") wasm.set_param(46, t[TEL.P_COLLIDE] > 0.5 ? 0 : 1);
    else if (action === "r_pkt") wasm.rtp_step(Number(payload) || 10);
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
    const len = writeBytes(wasm.get_mcp_buf_ptr(), rawStr, 1024);
    const parseCode = wasm.mcp_parse_buf(len);
    const id = req.id === undefined ? null : req.id;
    const method = req.method || "";
    let result;
    if (method === "initialize") {
      wasm.mcp_exec(1, 0, 0);
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "transport_raft_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "raft_action") {
        const map = { step: 0, elect: 1, append: 2, partition: 3, heal: 4, split_fault: 5 };
        const actId = Object.prototype.hasOwnProperty.call(map, a.action) ? map[a.action] : 99;
        wasm.mcp_exec(8, actId, Number(a.arg || 0));
        result = { content: [{ type: "text", text: JSON.stringify(readRaft()) }] };
      } else if (name === "rtp_step") {
        wasm.mcp_exec(9, Number(a.count || 1), 0);
        result = { content: [{ type: "text", text: JSON.stringify(readRtp()) }] };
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

    const rfLdr = Math.round(t[TEL.RF_LDR]);
    const rfSafe = t[TEL.RF_SAFE] > 0.5;
    setText("k0-v", `T${Math.round(t[TEL.RF_TERM])} L:${rfLdr < 5 ? "N" + rfLdr : "-"} ${rfSafe ? "SAFE" : "VIOL"}`);
    setText("k1-v", `${Math.round(t[TEL.Q_VI_LEN])}B / ${QUIC_ERRS[Math.round(t[TEL.Q_ERR])]}`);
    setText("k2-v", `${TLS_ERRS[Math.round(t[TEL.T_ERR])]} / ${Math.round(t[TEL.T_RECLEN])}B`);
    setText("k3-v", `J=${t[TEL.P_JITTER].toFixed(1)}ms #${Math.round(t[TEL.P_SEQ])}`);

    setVal("ctl-rf-sel", Math.round(t[TEL.RF_SEL]));
    const splitOn = t[TEL.RF_SPLIT] > 0.5;
    setText("btn-rf-fault", splitOn ? "Clear Split-Brain" : "Inject Split-Brain");

    setVal("ctl-q-vi", Math.round(t[TEL.Q_VIPRE]));
    setVal("ctl-q-hdr", Math.round(t[TEL.Q_HDR]));
    setText("v-q-dcid", String(Math.round(t[TEL.Q_DCID]))); setVal("ctl-q-dcid", Math.round(t[TEL.Q_DCID]));
    setText("v-q-scid", String(Math.round(t[TEL.Q_SCID]))); setVal("ctl-q-scid", Math.round(t[TEL.Q_SCID]));
    setVal("ctl-q-ftype", Math.round(t[TEL.Q_FTYPE]));
    setText("v-q-ackl", String(Math.round(t[TEL.Q_ACK_L]))); setVal("ctl-q-ackl", Math.round(t[TEL.Q_ACK_L]));
    setText("v-q-ackr", String(Math.round(t[TEL.Q_ACK_R]))); setVal("ctl-q-ackr", Math.round(t[TEL.Q_ACK_R]));
    const qFin = t[TEL.Q_SFIN] > 0.5;
    setText("btn-q-fin", `STREAM FIN: ${qFin ? 1 : 0}`);
    toggleClass("btn-q-fin", "ok", qFin);

    setVal("ctl-t-msg", Math.round(t[TEL.T_MSG]));
    setVal("ctl-t-sni", Math.round(t[TEL.T_SNI_PRE]));
    setVal("ctl-t-down", Math.round(t[TEL.T_DOWN]));
    setVal("ctl-t-cipher", Math.round(t[TEL.T_CIPHER]));
    setVal("ctl-t-alpn", Math.round(t[TEL.T_ALPN]));
    setText("v-t-len", String(Math.round(t[TEL.T_RECLEN]))); setVal("ctl-t-len", Math.round(t[TEL.T_RECLEN]));

    setText("v-r-ver", String(Math.round(t[TEL.P_VER]))); setVal("ctl-r-ver", Math.round(t[TEL.P_VER]));
    setText("v-r-cc", String(Math.round(t[TEL.P_CC]))); setVal("ctl-r-cc", Math.round(t[TEL.P_CC]));
    setText("v-r-plen", String(Math.round(t[TEL.P_PLEN]))); setVal("ctl-r-plen", Math.round(t[TEL.P_PLEN]));
    setText("v-r-padlen", String(Math.round(t[TEL.P_PADLEN]))); setVal("ctl-r-padlen", Math.round(t[TEL.P_PADLEN]));
    setText("v-r-jit", String(Math.round(t[TEL.P_JIT_IN]))); setVal("ctl-r-jit", Math.round(t[TEL.P_JIT_IN]));
    setVal("ctl-r-clk", Math.round(t[TEL.P_CLK]));
    const rPad = t[TEL.P_PAD] > 0.5;
    setText("btn-r-pad", `PAD: ${rPad ? 1 : 0}`); toggleClass("btn-r-pad", "warn", rPad); toggleClass("btn-r-pad", "ok", !rPad);
    const rMark = t[TEL.P_MARK] > 0.5;
    setText("btn-r-mark", `M: ${rMark ? 1 : 0}`); toggleClass("btn-r-mark", "ok", rMark);
    const rCol = t[TEL.P_COLLIDE] > 0.5;
    setText("btn-r-col", `SSRC: ${rCol ? "COLLISION" : "Unique"}`);
    toggleClass("btn-r-col", "fault", rCol); toggleClass("btn-r-col", "ok", !rCol);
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
    wasm.init_studio(5101);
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

  function drawHexGrid(px, py, pw, hh, hexStr, hiCount, hiColor, altStart, altColor) {
    const bytes = hexStr.split(" ").filter(Boolean);
    const cols = 16;
    const cw = (pw - 28) / cols;
    const rh = Math.min(34, Math.max(22, (hh - 50) / 4));
    for (let i = 0; i < bytes.length; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = px + 14 + c * cw;
      const y = py + 34 + r * (rh + 4);
      const isHi = i < hiCount;
      const isAlt = altStart >= 0 && i >= altStart;
      const stroke = isHi ? hiColor : isAlt ? altColor : "#2a3136";
      const fill = isHi ? "#20140f" : isAlt ? "#121c22" : C.raised;
      panel(x, y, cw - 3, rh, fill, stroke);
      ctx.fillStyle = isHi ? hiColor : isAlt ? altColor : C.info;
      ctx.font = MONO_SM;
      ctx.fillText(bytes[i], x + 6, y + rh * 0.65);
    }
  }

  function drawRaft() {
    const rf = readRaft();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`RAFT 5-NODE CLUSTER  ·  TERM ${rf.maxTerm}  ·  ${rf.electionSafetyOk ? "ELECTION SAFETY OK" : "VIOLATION T" + rf.violationTerm}`, 16, 26);
    ctx.fillStyle = rf.electionSafetyOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`leader=${rf.leader !== null ? "N" + rf.leader : "NONE"}   commit=${rf.maxCommit}   rpcs=${rf.rpcs}   tick=${rf.tick}   partition=0x${rf.partitionMask.toString(16)}   crc=${rf.crc}`, 16, 44);

    const px = 16, py = 60, pw = W - 32;
    const gh = Math.floor((H - py - 38) * 0.66);
    panel(px, py, pw, gh, C.face, rf.electionSafetyOk ? C.rule : C.fault);

    const cx = px + pw * 0.5, cy = py + gh * 0.52;
    const rx = Math.min(pw * 0.34, 210), ry = Math.min(gh * 0.34, 108);
    const pos = [];
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      pos.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    for (let i = 0; i < 5; i++) {
      for (let j = i + 1; j < 5; j++) {
        const same = rf.nodes[i].partition === rf.nodes[j].partition;
        ctx.beginPath();
        ctx.setLineDash(same ? [] : [4, 5]);
        ctx.strokeStyle = same ? "#303a40" : C.fault;
        ctx.moveTo(pos[i][0], pos[i][1]);
        ctx.lineTo(pos[j][0], pos[j][1]);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    for (let i = 0; i < 5; i++) {
      const n = rf.nodes[i];
      const nw = 112, nh = 68;
      const nx = pos[i][0] - nw / 2, ny = pos[i][1] - nh / 2;
      const col = n.role === "LEADER" ? C.signal : n.role === "CANDIDATE" ? C.warn : C.info;
      panel(nx, ny, nw, nh, n.partition === "B" ? "#231614" : C.raised, col);
      ctx.fillStyle = col; ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillText(`N${i} [${n.partition}] ${n.role.slice(0, 4)}`, nx + 8, ny + 18);
      ctx.fillStyle = C.ink; ctx.font = MONO_SM;
      ctx.fillText(`T${n.term}  log=${n.logLen}  c=${n.commitIdx}`, nx + 8, ny + 35);
      // Mini log slots
      for (let k = 0; k < 8; k++) {
        const lx = nx + 8 + k * 12;
        const filled = k < n.logLen;
        const committed = k < n.commitIdx;
        ctx.fillStyle = committed ? C.ok : filled ? C.warn : "#24292e";
        ctx.fillRect(lx, ny + 45, 9, 12);
      }
    }

    const ey = py + gh + 10, eh = H - ey - 34;
    panel(px, ey, pw, eh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`RECENT RPC & SAFETY EVENTS (${rf.events.length})`, px + 14, ey + 18);
    const recent = rf.events.slice(-4).reverse();
    for (let i = 0; i < recent.length; i++) {
      const e = recent[i];
      ctx.fillStyle = e.kind === "PARTITION" || e.kind === "QUORUM_FAIL" ? C.fault : e.kind === "ELECTED" || e.kind === "COMMIT" ? C.ok : C.ink;
      ctx.fillText(`T${e.term}  ${e.kind.padEnd(12, " ")} src=${e.src < 5 ? "N" + e.src : "-"}  info=${e.info}`, px + 14, ey + 36 + i * 16);
    }
  }

  function drawQuic() {
    const q = readQuic();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`QUIC RFC 9000  ·  ${q.headerType.toUpperCase()} / ${q.frameType}  ·  ${q.ok ? "VALID" : "REJECT: " + q.err}`, 16, 26);
    ctx.fillStyle = q.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`dcid=${q.dcidLen}B  scid=${q.scidLen}B  pn=${q.packetNumber}  wire=${q.wireLen}B  crc=${q.crc}`, 16, 44);

    const px = 16, py = 60, pw = W - 32;
    panel(px, py, pw, 108, C.face, q.varintOk ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("RFC 9000 VARIABLE-LENGTH INTEGER ENCODER (PREFIX 00/01/10/11 · MAX 2^62-1)", px + 14, py + 20);
    const boxes = [
      ["VALUE", q.varintValue],
      ["WIDTH", q.varintOk ? `${q.varintLen} B` : "OVERFLOW"],
      ["PREFIX", q.varintOk ? `0b${q.varintPrefix}` : "ERR"],
      ["HEX", q.varintHex || "(rejected)"],
      ["FRAME", q.frameType],
      ["GUARD", q.err],
    ];
    const fw = (pw - 28 - 40) / 6;
    for (let i = 0; i < boxes.length; i++) {
      const fx = px + 14 + i * (fw + 8);
      const bad = (i === 5 && !q.ok) || (i === 1 && !q.varintOk);
      panel(fx, py + 34, fw, 56, C.bed, bad ? C.fault : C.rule);
      ctx.fillStyle = C.muted; ctx.fillText(boxes[i][0], fx + 8, py + 52);
      ctx.fillStyle = bad ? C.fault : i === 3 ? C.signal : C.ink;
      ctx.fillText(boxes[i][1].slice(0, 18), fx + 8, py + 72);
    }

    const hy = py + 122, hh = H - hy - 34;
    panel(px, hy, pw, hh, C.face, q.ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`PACKET WIRE BYTES (${q.wireLen}B)  ·  HEADER=ORANGE  FRAME=CYAN`, px + 14, hy + 20);
    drawHexGrid(px, hy, pw, hh, q.wireHex, q.isLong ? 7 + q.dcidLen : 1 + q.dcidLen, C.signal, -1, C.info);
  }

  function drawTls() {
    const tls = readTls();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`TLS 1.3 FRAMING ONLY (NO CRYPTO)  ·  ${tls.msgType}  ·  ${tls.ok ? "VALID" : "REJECT: " + tls.err}`, 16, 26);
    ctx.fillStyle = tls.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`ctype=${tls.contentType}  rec_len=${tls.recordLen}/16384  alpn=${tls.alpn}  downgrade=${tls.downgrade}  crc=${tls.crc}`, 16, 44);

    const px = 16, py = 60, pw = W - 32;
    panel(px, py, pw, 108, C.face, tls.ok ? C.rule : C.fault);
    ctx.fillStyle = C.warn; ctx.font = MONO_SM;
    ctx.fillText("DISCLAIMER: RECORD-LAYER FRAMING & METADATA CHECK ONLY — NO CIPHER, KEY EXCHANGE, OR AUTH", px + 14, py + 20);
    const boxes = [
      ["SNI", tls.sni],
      ["CIPHER", tls.cipher.slice(0, 18)],
      ["ALPN", tls.alpn],
      ["RECORD LEN", `${tls.recordLen} B`],
      ["SENTINEL", tls.downgradeId === 0 ? "NONE" : "DETECTED"],
      ["GUARD", tls.err],
    ];
    const fw = (pw - 28 - 40) / 6;
    for (let i = 0; i < boxes.length; i++) {
      const fx = px + 14 + i * (fw + 8);
      const bad = i === 5 && !tls.ok;
      panel(fx, py + 34, fw, 56, C.bed, bad ? C.fault : C.rule);
      ctx.fillStyle = C.muted; ctx.fillText(boxes[i][0], fx + 8, py + 52);
      ctx.fillStyle = bad ? C.fault : i === 4 && tls.downgradeId > 0 ? C.warn : C.ink;
      ctx.fillText(boxes[i][1].slice(0, 18), fx + 8, py + 72);
    }

    const hy = py + 122, hh = H - hy - 34;
    panel(px, hy, pw, hh, C.face, tls.ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`TLS 1.3 RECORD WIRE PREVIEW (${tls.wireLen}B)  ·  5B RECORD HDR=ORANGE  RANDOM/EXTS=CYAN`, px + 14, hy + 20);
    drawHexGrid(px, hy, pw, hh, tls.wireHex, 5, C.signal, 35, C.warn);
  }

  function drawRtp() {
    const r = readRtp();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`SDP & RTP v${r.version}  ·  ${r.codec}  ·  ${r.ok ? "VALID" : "REJECT: " + r.err}`, 16, 26);
    ctx.fillStyle = r.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`seq=${r.seq}  rollovers=${r.rollovers}  ts=${r.timestamp}  ssrc=${r.ssrcA} vs ${r.ssrcB}  J=${r.jitterMs}ms  hdr=${r.headerLen}B`, 16, 44);

    const px = 16, py = 60, pw = W - 32;
    const gh = Math.floor((H - py - 38) * 0.56);
    panel(px, py, pw, gh, C.face, r.ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`RFC 3550 INTERARRIVAL JITTER RING (16 PKTS)  ·  J += (|D| - J) / 16  ·  LAST D=${r.lastDeltaMs}ms`, px + 14, py + 20);

    const maxJ = Math.max(20, ...r.jitterHist);
    const bx = px + 16, bw = (pw - 32) / 16;
    const baseY = py + gh - 24;
    const usableH = Math.max(40, gh - 62);
    for (let i = 0; i < 16; i++) {
      const idx = (r.head + i) % 16;
      const jv = r.jitterHist[idx];
      const bh = Math.max(3, (jv / maxJ) * usableH);
      ctx.fillStyle = r.ok ? C.info : C.fault;
      ctx.fillRect(bx + i * bw + 3, baseY - bh, Math.max(6, bw - 6), bh);
      ctx.fillStyle = C.muted;
      ctx.fillText(String(r.seqHist[idx] % 1000).padStart(3, "0"), bx + i * bw + 4, py + gh - 8);
    }

    const hy = py + gh + 10, hh = H - hy - 34;
    panel(px, hy, pw, hh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`RTP HEADER WIRE (${r.wireLen}B)  ·  m=audio 5004 RTP/AVP ${r.payloadType}  a=rtpmap:${r.payloadType} ${r.codec}  crc=${r.crc}`, px + 14, hy + 20);
    drawHexGrid(px, hy, pw, hh, r.wireHex, 12, C.signal, 12, C.info);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawRaft();
    else if (mode === 1) drawQuic();
    else if (mode === 2) drawTls();
    else drawRtp();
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

    bindSel("ctl-rf-sel", "rf_sel");
    $("btn-rf-step").addEventListener("click", () => dispatch("rf_step"));
    $("btn-rf-elect").addEventListener("click", () => dispatch("rf_elect"));
    $("btn-rf-append").addEventListener("click", () => dispatch("rf_append"));
    $("btn-rf-part").addEventListener("click", () => dispatch("rf_partition", 24));
    $("btn-rf-heal").addEventListener("click", () => dispatch("rf_heal"));
    $("btn-rf-fault").addEventListener("click", () => dispatch("rf_fault"));

    bindSel("ctl-q-vi", "q_vi");
    bindSel("ctl-q-hdr", "q_hdr");
    bind("ctl-q-dcid", "q_dcid");
    bind("ctl-q-scid", "q_scid");
    bindSel("ctl-q-ftype", "q_ftype");
    bind("ctl-q-ackl", "q_ackl");
    bind("ctl-q-ackr", "q_ackr");
    $("btn-q-fin").addEventListener("click", () => dispatch("q_fin"));

    bindSel("ctl-t-msg", "t_msg");
    bindSel("ctl-t-sni", "t_sni");
    bindSel("ctl-t-down", "t_down");
    bindSel("ctl-t-cipher", "t_cipher");
    bindSel("ctl-t-alpn", "t_alpn");
    bind("ctl-t-len", "t_reclen");

    bind("ctl-r-ver", "r_ver");
    bind("ctl-r-cc", "r_cc");
    bind("ctl-r-plen", "r_plen");
    bind("ctl-r-padlen", "r_padlen");
    bind("ctl-r-jit", "r_jit");
    bindSel("ctl-r-clk", "r_clk");
    $("btn-r-pad").addEventListener("click", () => dispatch("r_pad"));
    $("btn-r-mark").addEventListener("click", () => dispatch("r_mark"));
    $("btn-r-col").addEventListener("click", () => dispatch("r_col"));
    $("btn-r-pkt").addEventListener("click", () => dispatch("r_pkt", 10));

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
      const resp = await fetch("transport_raft_studio.wasm");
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
