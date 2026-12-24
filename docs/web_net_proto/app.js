(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["http_ws", "dns_wire", "pcap_bpf", "net_sim"];
  const MODE_TITLES = ["HTTP & WS", "DNS Wire", "PCAP & BPF", "Net Sim"];
  const HTTP_ERRS = [
    "OK", "InvalidSyntax", "InvalidMethod", "InvalidTarget", "InvalidVersion",
    "HeaderInjection", "SmugglingDetected", "InvalidHeaderValue", "Truncated", "TooManyHeaders",
  ];
  const HTTP_FRAMING = ["none", "Content-Length", "chunked"];
  const WS_OPS = { 0: "CONT", 1: "TEXT", 2: "BIN", 3: "RSV3", 8: "CLOSE", 9: "PING", 10: "PONG" };
  const WS_ERRS = ["OK", "WsReservedOpcode", "WsReservedBits", "WsFragmentedControl", "WsControlTooLarge"];
  const DNS_QTYPES = ["A(1)", "AAAA(28)", "TXT(16)", "SRV(33)", "CNAME(5)"];
  const DNS_PTR_MODES = ["none", "valid_backref", "self_loop", "mutual_cycle", "forward_ptr", "hop_overflow"];
  const DNS_ERRS = [
    "OK", "Truncated", "LabelTooLong", "NameTooLong", "EmptyLabel",
    "PointerLoop", "ForwardPointer", "TooManyPointerHops", "InvalidCompressionOffset",
  ];
  const BPF_FILTERS = ["all", "udp", "tcp", "icmp", "port 53", "port 443", "tcp and syn", "ipv6 or vlan"];
  const IP_PROTOS = { 1: "ICMP", 6: "TCP", 17: "UDP" };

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
    h_preset: 0, http_preset: 0,
    ws_op: 1, ws_opcode: 1,
    ws_fin: 2,
    ws_mask: 3,
    ws_len: 4,
    ws_rsv: 5,
    d_preset: 6, dns_preset: 6,
    d_qtype: 7, qtype: 7,
    d_rd: 8, rd: 8,
    d_ad: 9, ad: 9,
    d_edns: 10, edns: 10,
    d_txid: 11, txid: 11,
    d_ptr: 12, ptr_mode: 12,
    p_filter: 13, bpf_filter: 13, filter: 13,
    p_min_len: 14, min_len: 14,
    p_port: 15, port: 15,
    s_rtt: 16, base_rtt: 16,
    s_jitter: 17, jitter: 17,
    s_loss: 18, loss_pct: 18,
    s_burst: 19, burst: 19,
    s_qcap: 20, qcap: 20,
    s_rate: 21, rate: 21,
    s_rtx: 22, rtx_en: 22,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    H_PRESET: 4, H_ERR: 5, H_MLEN: 6, H_PLEN: 7, H_VLEN: 8, H_HDRS: 9,
    H_FRAMING: 10, H_CL: 11, H_BODY_OFF: 12, H_BODY_LEN: 13,
    H_WS_OP: 14, H_WS_FIN: 15, H_WS_MASK: 16, H_WS_LEN: 17, H_WS_RSV: 18, H_WS_HDR: 19, H_WS_ERR: 20,
    D_PRESET: 22, D_QTYPE: 23, D_RD: 24, D_AD: 25, D_EDNS: 26, D_TXID: 27, D_PTR: 28,
    D_WIRE_LEN: 29, D_LABELS: 30, D_HOPS: 31, D_ERR: 32, D_FLAGS: 33, D_NAME_LEN: 34,
    P_FILTER: 36, P_MIN_LEN: 37, P_PORT: 38, P_MATCHED: 39, P_BYTES: 40, P_MBYTES: 41,
    P_IPV4: 42, P_IPV6: 43, P_VLAN: 44, P_TCP: 45, P_UDP: 46, P_ICMP: 47, P_BAD_IHL: 48,
    S_RTT: 50, S_JIT: 51, S_LOSS: 52, S_BURST: 53, S_QCAP: 54, S_RATE: 55, S_RTX_EN: 56,
    S_SENT: 57, S_DELIV: 58, S_DROP: 59, S_QDROP: 60, S_RTX: 61, S_QDEPTH: 62,
    S_LAST_LAT: 63, S_AVG_LAT: 64, S_SRTT: 65, S_RTTVAR: 66, S_RTO: 67, S_CH_BAD: 68, S_HEAD: 69, S_P95: 70,
    MCP_CMDS: 71, MCP_CODE: 72, MCP_OP: 73, CLICKS: 74,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across HTTP/WS, DNS Wire, PCAP/BPF, and Net Sim.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (http_ws|dns_wire|pcap_bpf|net_sim or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "sim_tick", description: "Advance the deterministic link simulator by N ticks (1..32).", inputSchema: { type: "object", properties: { ticks: { type: "number" } } } },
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
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 76); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function readAscii(ptr, len) {
    if (!len) return "";
    const bytes = new Uint8Array(memory.buffer, ptr, len);
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return s;
  }

  function writeBytes(ptr, str, maxLen) {
    const out = new Uint8Array(memory.buffer, ptr, maxLen);
    const n = Math.min(maxLen, str.length);
    for (let i = 0; i < n; i++) out[i] = str.charCodeAt(i) & 0x7f;
    return n;
  }

  function fmtIpv4(u) {
    return `${(u >>> 24) & 255}.${(u >>> 16) & 255}.${(u >>> 8) & 255}.${u & 255}`;
  }

  function readHttp() {
    const t = tel();
    const err = Math.round(t[TEL.H_ERR]);
    const wsErr = Math.round(t[TEL.H_WS_ERR]);
    const wsOp = Math.round(t[TEL.H_WS_OP]);
    const wsHdrLen = Math.round(t[TEL.H_WS_HDR]);
    const wsBytes = Array.from(new Uint8Array(memory.buffer, wasm.get_ws_buf_ptr(), wsHdrLen));
    return {
      presetId: Math.round(t[TEL.H_PRESET]),
      errCode: err,
      err: HTTP_ERRS[err] || "Unknown",
      ok: err === 0,
      method: readAscii(wasm.get_http_method_ptr(), Math.round(t[TEL.H_MLEN])),
      path: readAscii(wasm.get_http_path_ptr(), Math.round(t[TEL.H_PLEN])),
      version: readAscii(wasm.get_http_ver_ptr(), Math.round(t[TEL.H_VLEN])),
      headers: Math.round(t[TEL.H_HDRS]),
      framing: HTTP_FRAMING[Math.round(t[TEL.H_FRAMING])] || "none",
      contentLength: Math.round(t[TEL.H_CL]),
      bodyOffset: Math.round(t[TEL.H_BODY_OFF]),
      bodyLen: Math.round(t[TEL.H_BODY_LEN]),
      crc: hex32(wasm.get_h_crc()),
      ws: {
        opcode: wsOp,
        opcodeName: WS_OPS[wsOp] || `0x${wsOp.toString(16)}`,
        fin: t[TEL.H_WS_FIN] > 0.5,
        masked: t[TEL.H_WS_MASK] > 0.5,
        rsv: Math.round(t[TEL.H_WS_RSV]),
        payloadLen: Math.round(t[TEL.H_WS_LEN]),
        headerLen: wsHdrLen,
        headerHex: wsBytes.map((b) => b.toString(16).padStart(2, "0")).join(" "),
        errCode: wsErr,
        err: WS_ERRS[wsErr] || "Unknown",
        ok: wsErr === 0,
      },
    };
  }

  function readDns() {
    const t = tel();
    const err = Math.round(t[TEL.D_ERR]);
    const wireLen = Math.round(t[TEL.D_WIRE_LEN]);
    const wire = Array.from(new Uint8Array(memory.buffer, wasm.get_dns_wire_ptr(), wireLen));
    const ptrMode = Math.round(t[TEL.D_PTR]);
    return {
      presetId: Math.round(t[TEL.D_PRESET]),
      name: readAscii(wasm.get_dns_name_ptr(), Math.round(t[TEL.D_NAME_LEN])),
      qtype: DNS_QTYPES[Math.round(t[TEL.D_QTYPE])] || "A(1)",
      rd: t[TEL.D_RD] > 0.5,
      ad: t[TEL.D_AD] > 0.5,
      edns: t[TEL.D_EDNS] > 0.5,
      txid: hex32(Math.round(t[TEL.D_TXID])).slice(6),
      flags: "0x" + Math.round(t[TEL.D_FLAGS]).toString(16).padStart(4, "0"),
      ptrModeId: ptrMode,
      ptrMode: DNS_PTR_MODES[ptrMode] || "none",
      wireLen,
      labels: Math.round(t[TEL.D_LABELS]),
      ptrHops: Math.round(t[TEL.D_HOPS]),
      errCode: err,
      err: DNS_ERRS[err] || "Unknown",
      ok: err === 0,
      crc: hex32(wasm.get_d_crc()),
      wireHex: wire.slice(0, 64).map((b) => b.toString(16).padStart(2, "0")).join(" "),
    };
  }

  function readPcap() {
    const t = tel();
    const raw = new Uint32Array(memory.buffer, wasm.get_pcap_pkts_ptr(), 16 * 6);
    const match = new Uint32Array(memory.buffer, wasm.get_pcap_match_ptr(), 16);
    const packets = [];
    for (let i = 0; i < 16; i++) {
      const b = i * 6;
      const eth = raw[b];
      const proto = raw[b + 1];
      const sip = raw[b + 2];
      const dip = raw[b + 3];
      const ports = raw[b + 4];
      const meta = raw[b + 5];
      const len = meta & 0xffff;
      const flags = (meta >>> 16) & 0xff;
      const ihl = (meta >>> 24) & 0xf;
      packets.push({
        index: i,
        eth: eth === 0x0800 ? "IPv4" : eth === 0x86dd ? "IPv6" : eth === 0x8100 ? "VLAN" : "OTHER",
        proto: IP_PROTOS[proto] || String(proto),
        src: eth === 0x86dd ? "fd00::1" : fmtIpv4(sip),
        dst: eth === 0x86dd ? "fd00::2" : fmtIpv4(dip),
        srcPort: ports >>> 16,
        dstPort: ports & 0xffff,
        len,
        flags,
        ihl,
        status: match[i] === 2 ? "BAD_IHL" : match[i] === 1 ? "MATCH" : "SKIP",
      });
    }
    const filterId = Math.round(t[TEL.P_FILTER]);
    return {
      filterId,
      filter: BPF_FILTERS[filterId] || "all",
      minLen: Math.round(t[TEL.P_MIN_LEN]),
      portOverride: Math.round(t[TEL.P_PORT]),
      total: 16,
      matched: Math.round(t[TEL.P_MATCHED]),
      totalBytes: Math.round(t[TEL.P_BYTES]),
      matchedBytes: Math.round(t[TEL.P_MBYTES]),
      ipv4: Math.round(t[TEL.P_IPV4]),
      ipv6: Math.round(t[TEL.P_IPV6]),
      vlan: Math.round(t[TEL.P_VLAN]),
      tcp: Math.round(t[TEL.P_TCP]),
      udp: Math.round(t[TEL.P_UDP]),
      icmp: Math.round(t[TEL.P_ICMP]),
      badIhl: Math.round(t[TEL.P_BAD_IHL]),
      crc: hex32(wasm.get_p_crc()),
      packets,
    };
  }

  function readSim() {
    const t = tel();
    const hist = Array.from(new Float32Array(memory.buffer, wasm.get_sim_hist_ptr(), 32));
    const ev = Array.from(new Uint32Array(memory.buffer, wasm.get_sim_ev_ptr(), 32));
    return {
      baseRtt: Math.round(t[TEL.S_RTT]),
      jitter: Math.round(t[TEL.S_JIT]),
      lossPct: Math.round(t[TEL.S_LOSS]),
      burstModel: t[TEL.S_BURST] > 0.5 ? "gilbert_elliott" : "uniform",
      qcap: Math.round(t[TEL.S_QCAP]),
      offerRate: Math.round(t[TEL.S_RATE]),
      rtxEnabled: t[TEL.S_RTX_EN] > 0.5,
      sent: Math.round(t[TEL.S_SENT]),
      delivered: Math.round(t[TEL.S_DELIV]),
      dropped: Math.round(t[TEL.S_DROP]),
      queueDrops: Math.round(t[TEL.S_QDROP]),
      retransmits: Math.round(t[TEL.S_RTX]),
      queueDepth: Math.round(t[TEL.S_QDEPTH]),
      lastLat: Math.round(t[TEL.S_LAST_LAT]),
      avgLat: Math.round(t[TEL.S_AVG_LAT]),
      p95Lat: Math.round(t[TEL.S_P95]),
      srtt: Math.round(t[TEL.S_SRTT]),
      rttvar: Math.round(t[TEL.S_RTTVAR]),
      rto: Math.round(t[TEL.S_RTO]),
      channelBad: t[TEL.S_CH_BAD] > 0.5,
      head: Math.round(t[TEL.S_HEAD]),
      crc: hex32(wasm.get_s_crc()),
      hist,
      events: ev,
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "http_ws",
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
      http: readHttp(),
      dns: readDns(),
      pcap: readPcap(),
      sim: readSim(),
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
    else if (action === "reset") wasm.init_studio(5001);
    else if (action === "ws_fin") wasm.set_param(2, t[TEL.H_WS_FIN] > 0.5 ? 0 : 1);
    else if (action === "ws_mask") wasm.set_param(3, t[TEL.H_WS_MASK] > 0.5 ? 0 : 1);
    else if (action === "ws_rsv") wasm.set_param(5, t[TEL.H_WS_RSV] > 0.5 ? 0 : 1);
    else if (action === "d_rd") wasm.set_param(8, t[TEL.D_RD] > 0.5 ? 0 : 1);
    else if (action === "d_ad") wasm.set_param(9, t[TEL.D_AD] > 0.5 ? 0 : 1);
    else if (action === "d_edns") wasm.set_param(10, t[TEL.D_EDNS] > 0.5 ? 0 : 1);
    else if (action === "s_burst") wasm.set_param(19, t[TEL.S_BURST] > 0.5 ? 0 : 1);
    else if (action === "s_rtx") wasm.set_param(22, t[TEL.S_RTX_EN] > 0.5 ? 0 : 1);
    else if (action === "s_tick") wasm.sim_tick(Number(payload) || 10);
    else if (action === "s_clear") wasm.sim_clear();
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "net_proto_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "sim_tick") {
        wasm.mcp_exec(8, Number(a.ticks || 1), 0);
        result = { content: [{ type: "text", text: JSON.stringify(readSim()) }] };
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

    const hErr = Math.round(t[TEL.H_ERR]);
    const wsErr = Math.round(t[TEL.H_WS_ERR]);
    const dErr = Math.round(t[TEL.D_ERR]);
    setText("k0-v", `${HTTP_ERRS[hErr]} / WS:${wsErr === 0 ? "OK" : "ERR"}`);
    setText("k1-v", `${Math.round(t[TEL.D_WIRE_LEN])}B / ${DNS_ERRS[dErr]}`);
    setText("k2-v", `${Math.round(t[TEL.P_MATCHED])}/16 / ${Math.round(t[TEL.P_MBYTES])}B`);
    setText("k3-v", `RTT ${Math.round(t[TEL.S_LAST_LAT])}ms / q=${Math.round(t[TEL.S_QDEPTH])}`);

    setVal("ctl-h-preset", Math.round(t[TEL.H_PRESET]));
    setVal("ctl-ws-op", Math.round(t[TEL.H_WS_OP]));
    setText("v-ws-len", String(Math.round(t[TEL.H_WS_LEN]))); setVal("ctl-ws-len", Math.round(t[TEL.H_WS_LEN]));
    const fin = t[TEL.H_WS_FIN] > 0.5;
    setText("btn-ws-fin", `FIN: ${fin ? 1 : 0}`);
    toggleClass("btn-ws-fin", "ok", fin); toggleClass("btn-ws-fin", "warn", !fin);
    const mask = t[TEL.H_WS_MASK] > 0.5;
    setText("btn-ws-mask", `MASK: ${mask ? 1 : 0}`);
    toggleClass("btn-ws-mask", "ok", mask); toggleClass("btn-ws-mask", "warn", !mask);
    const rsv = Math.round(t[TEL.H_WS_RSV]);
    setText("btn-ws-rsv", `RSV: ${rsv}`);
    toggleClass("btn-ws-rsv", "ok", rsv === 0); toggleClass("btn-ws-rsv", "fault", rsv !== 0);

    setVal("ctl-d-preset", Math.round(t[TEL.D_PRESET]));
    setVal("ctl-d-qtype", Math.round(t[TEL.D_QTYPE]));
    setVal("ctl-d-ptr", Math.round(t[TEL.D_PTR]));
    const rd = t[TEL.D_RD] > 0.5;
    setText("btn-d-rd", `RD: ${rd ? 1 : 0}`); toggleClass("btn-d-rd", "ok", rd);
    const ad = t[TEL.D_AD] > 0.5;
    setText("btn-d-ad", `AD: ${ad ? 1 : 0}`); toggleClass("btn-d-ad", "ok", ad);
    const edns = t[TEL.D_EDNS] > 0.5;
    setText("btn-d-edns", `EDNS0: ${edns ? "ON" : "OFF"}`); toggleClass("btn-d-edns", "ok", edns);

    setVal("ctl-p-filter", Math.round(t[TEL.P_FILTER]));
    setText("v-p-min", String(Math.round(t[TEL.P_MIN_LEN]))); setVal("ctl-p-min", Math.round(t[TEL.P_MIN_LEN]));
    setVal("ctl-p-port", Math.round(t[TEL.P_PORT]));

    setText("v-s-rtt", String(Math.round(t[TEL.S_RTT]))); setVal("ctl-s-rtt", Math.round(t[TEL.S_RTT]));
    setText("v-s-jit", String(Math.round(t[TEL.S_JIT]))); setVal("ctl-s-jit", Math.round(t[TEL.S_JIT]));
    setText("v-s-loss", String(Math.round(t[TEL.S_LOSS]))); setVal("ctl-s-loss", Math.round(t[TEL.S_LOSS]));
    setText("v-s-qcap", String(Math.round(t[TEL.S_QCAP]))); setVal("ctl-s-qcap", Math.round(t[TEL.S_QCAP]));
    setText("v-s-rate", String(Math.round(t[TEL.S_RATE]))); setVal("ctl-s-rate", Math.round(t[TEL.S_RATE]));
    const burst = t[TEL.S_BURST] > 0.5;
    setText("btn-s-burst", `Model: ${burst ? "Gilbert-Elliott" : "Uniform"}`);
    toggleClass("btn-s-burst", "warn", burst); toggleClass("btn-s-burst", "ok", !burst);
    const rtx = t[TEL.S_RTX_EN] > 0.5;
    setText("btn-s-rtx", `RTX/RTO: ${rtx ? "ON" : "OFF"}`);
    toggleClass("btn-s-rtx", "ok", rtx); toggleClass("btn-s-rtx", "fault", !rtx);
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
    wasm.init_studio(5001);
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

  function drawHttp() {
    const h = readHttp();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`HTTP/1.1 & WS  ·  ${h.ok ? "VALID FRAMING" : "GUARD REJECTED: " + h.err}  ·  ${h.framing.toUpperCase()}`, 16, 26);
    ctx.fillStyle = h.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`headers=${h.headers}   content_length=${h.contentLength}   body_off=${h.bodyOffset}   body_len=${h.bodyLen}   crc32c=${h.crc}`, 16, 44);

    const px = 16, py = 62, pw = W - 32;
    panel(px, py, pw, 126, C.face, h.ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("RFC 9112 REQUEST LINE & GUARD VERDICT", px + 14, py + 20);
    ctx.fillStyle = h.ok ? C.signal : C.fault;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(`${h.method || "?"}  ${h.path || "(invalid)"}  ${h.version || "?"}`, px + 14, py + 48);

    const pills = [
      { lbl: "STATUS", val: h.err, ok: h.ok },
      { lbl: "FRAMING", val: h.framing, ok: true },
      { lbl: "HEADERS", val: String(h.headers), ok: true },
      { lbl: "BODY", val: `${h.bodyLen} B`, ok: true },
    ];
    const bw = (pw - 28 - 24) / 4;
    for (let i = 0; i < pills.length; i++) {
      const bx = px + 14 + i * (bw + 8);
      panel(bx, py + 66, bw, 44, C.bg, pills[i].ok ? C.rule : C.fault);
      ctx.fillStyle = C.muted; ctx.font = MONO_SM;
      ctx.fillText(pills[i].lbl, bx + 10, py + 82);
      ctx.fillStyle = pills[i].ok ? C.ink : C.fault;
      ctx.fillText(pills[i].val, bx + 10, py + 99);
    }

    const wy = py + 142, wh = H - wy - 36;
    panel(px, wy, pw, wh, C.face, h.ws.ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`RFC 6455 WEBSOCKET FRAME HEADER  (${h.ws.headerLen} B WIRE)  ·  ${h.ws.err}`, px + 14, wy + 20);
    ctx.fillStyle = h.ws.ok ? C.info : C.fault;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText(`HEX: ${h.ws.headerHex}   OPCODE=${h.ws.opcodeName}   FIN=${h.ws.fin ? 1 : 0}   MASK=${h.ws.masked ? 1 : 0}   LEN=${h.ws.payloadLen}B`, px + 14, wy + 46);

    const bits = [
      { n: "FIN", v: h.ws.fin ? "1" : "0", w: 1, c: C.ok },
      { n: "RSV", v: String(h.ws.rsv), w: 1.4, c: h.ws.rsv ? C.fault : C.muted },
      { n: "OPCODE", v: `${h.ws.opcodeName} (${h.ws.opcode})`, w: 2.2, c: h.ws.ok ? C.signal : C.fault },
      { n: "MASK", v: h.ws.masked ? "1" : "0", w: 1, c: C.info },
      { n: "LEN", v: `${h.ws.payloadLen}B`, w: 2.4, c: C.ink },
    ];
    const totalW = bits.reduce((a, b) => a + b.w, 0);
    let cx = px + 14;
    const availW = pw - 28;
    const bh = Math.min(76, Math.max(46, wh - 92));
    for (const seg of bits) {
      const sw = (seg.w / totalW) * availW - 4;
      panel(cx, wy + 64, sw, bh, C.raised, seg.c);
      ctx.fillStyle = C.muted; ctx.font = MONO_SM;
      ctx.fillText(seg.n, cx + 8, wy + 82);
      ctx.fillStyle = seg.c; ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText(seg.v, cx + 8, wy + 64 + bh * 0.68);
      cx += sw + 4;
    }
  }

  function drawDns() {
    const d = readDns();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`DNS WIRE  ·  ${d.name}  ·  ${d.qtype}  ·  ${d.ok ? "VALID" : d.err}`, 16, 26);
    ctx.fillStyle = d.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`txid=0x${d.txid}   flags=${d.flags} (RD=${d.rd ? 1 : 0} AD=${d.ad ? 1 : 0})   labels=${d.labels}   wire=${d.wireLen}B   hops=${d.ptrHops}/16   crc=${d.crc}`, 16, 44);

    const px = 16, py = 62, pw = W - 32;
    panel(px, py, pw, 98, C.face, d.ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("RFC 1035 HEADER (12 B) + QNAME LABELS + EDNS0 OPT", px + 14, py + 20);
    const fields = [
      ["TXID", "0x" + d.txid],
      ["FLAGS", d.flags],
      ["QDCOUNT", "1"],
      ["ARCOUNT", d.edns ? "1 (OPT)" : "0"],
      ["PTR TEST", d.ptrMode],
      ["GUARD", d.err],
    ];
    const fw = (pw - 28 - 40) / 6;
    for (let i = 0; i < fields.length; i++) {
      const fx = px + 14 + i * (fw + 8);
      const isBad = i === 5 && !d.ok;
      panel(fx, py + 34, fw, 48, C.bg, isBad ? C.fault : C.rule);
      ctx.fillStyle = C.muted; ctx.fillText(fields[i][0], fx + 8, py + 52);
      ctx.fillStyle = isBad ? C.fault : i === 4 && d.ptrModeId > 1 ? C.warn : C.ink;
      ctx.fillText(fields[i][1], fx + 8, py + 70);
    }

    const hy = py + 114, hh = H - hy - 36;
    panel(px, hy, pw, hh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`WIRE HEX DUMP (FIRST 64 OF ${d.wireLen} BYTES)  ·  HEADER=ORANGE  LABELS=CYAN  PTR=AMBER/RED`, px + 14, hy + 20);
    const bytes = d.wireHex.split(" ").filter(Boolean);
    const cols = 16;
    const cw = (pw - 28) / cols;
    const rh = Math.min(34, Math.max(22, (hh - 54) / 4));
    for (let i = 0; i < bytes.length; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = px + 14 + c * cw;
      const y = hy + 34 + r * (rh + 4);
      const val = parseInt(bytes[i], 16);
      const isHdr = i < 12;
      const isPtr = i >= 12 && (val & 0xc0) === 0xc0;
      const stroke = isPtr ? (d.ok ? C.warn : C.fault) : isHdr ? C.signal : "#2a3136";
      panel(x, y, cw - 3, rh, isHdr ? "#20140f" : isPtr ? "#261b12" : C.raised, stroke);
      ctx.fillStyle = isHdr ? C.signal : isPtr ? (d.ok ? C.warn : C.fault) : C.info;
      ctx.fillText(bytes[i], x + 6, y + rh * 0.65);
    }
    if (!d.ok) {
      panel(px + 14, hy + hh - 46, pw - 28, 34, "rgba(38,18,17,0.92)", C.fault);
      ctx.fillStyle = C.fault; ctx.font = '600 11.5px "JetBrains Mono", monospace';
      ctx.fillText(`DNS GUARD REJECTED: ${d.err}  (pointer_hops=${d.ptrHops}, max=16, mode=${d.ptrMode})`, px + 26, hy + hh - 24);
    }
  }

  function drawPcap() {
    const p = readPcap();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`PCAP & BPF  ·  FILTER "${p.filter}"  ·  ${p.matched}/${p.total} MATCHED (${p.matchedBytes}/${p.totalBytes} B)`, 16, 26);
    ctx.fillStyle = C.info; ctx.font = MONO_SM;
    ctx.fillText(`IPv4=${p.ipv4}  IPv6=${p.ipv6}  VLAN=${p.vlan}   TCP=${p.tcp}  UDP=${p.udp}  ICMP=${p.icmp}   bad_ihl=${p.badIhl}   crc32c=${p.crc}`, 16, 44);

    const px = 16, py = 60, pw = W - 32, ph = H - py - 32;
    panel(px, py, pw, ph, C.face, C.rule);
    panel(px + 1, py + 1, pw - 2, 24, C.raised, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("#   ETH   PROTO  SRC:PORT              DST:PORT              LEN   IHL  STATUS", px + 12, py + 17);

    const rowH = Math.min(26, (ph - 32) / 16);
    for (let i = 0; i < p.packets.length; i++) {
      const k = p.packets[i];
      const ry = py + 28 + i * rowH;
      if (k.status === "MATCH") {
        ctx.fillStyle = "rgba(155,216,178,0.11)";
        ctx.fillRect(px + 4, ry, pw - 8, rowH - 2);
      } else if (k.status === "BAD_IHL") {
        ctx.fillStyle = "rgba(255,129,118,0.16)";
        ctx.fillRect(px + 4, ry, pw - 8, rowH - 2);
      }
      ctx.fillStyle = k.status === "BAD_IHL" ? C.fault : k.status === "MATCH" ? C.ok : C.muted;
      const srcStr = `${k.src}:${k.srcPort}`.padEnd(21, " ");
      const dstStr = `${k.dst}:${k.dstPort}`.padEnd(21, " ");
      ctx.fillText(
        `${String(k.index).padStart(2, " ")}  ${k.eth.padEnd(5, " ")} ${k.proto.padEnd(6, " ")} ${srcStr} ${dstStr} ${String(k.len).padStart(4, " ")}B  ${k.ihl}    ${k.status}`,
        px + 12,
        ry + rowH * 0.68
      );
    }
  }

  function drawSim() {
    const s = readSim();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`NET SIM  ·  ${s.burstModel.toUpperCase()}  ·  RTT ${s.lastLat}ms (AVG ${s.avgLat}ms, P95 ${s.p95Lat}ms)  ·  ${s.channelBad ? "BURST LOSS" : "CHANNEL OK"}`, 16, 26);
    ctx.fillStyle = s.channelBad ? C.fault : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`sent=${s.sent}  deliv=${s.delivered}  drop=${s.dropped}  qdrop=${s.queueDrops}  rtx=${s.retransmits}  srtt=${s.srtt}ms  rttvar=${s.rttvar}ms  rto=${s.rto}ms`, 16, 44);

    const px = 16, py = 62, pw = W - 32;
    const gh = Math.floor((H - py - 38) * 0.66);
    panel(px, py, pw, gh, C.face, s.channelBad ? C.fault : C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("PACKET LATENCY & LOSS RING (32 SAMPLES)  ·  CYAN=OK  AMBER=RTX  RED=DROP", px + 14, py + 20);

    const maxLat = Math.max(80, ...s.hist);
    const bx = px + 16, bw = (pw - 32) / 32;
    const baseY = py + gh - 22;
    const usableH = Math.max(40, gh - 58);
    for (let i = 0; i < 32; i++) {
      const idx = (s.head + i) % 32;
      const lat = s.hist[idx];
      const ev = s.events[idx];
      const bh = ev === 1 ? usableH * 0.12 : Math.max(2, (lat / maxLat) * usableH);
      ctx.fillStyle = ev === 1 ? C.fault : ev === 2 ? C.warn : C.info;
      ctx.fillRect(bx + i * bw + 2, baseY - bh, Math.max(3, bw - 4), bh);
    }

    const qy = py + gh + 10, qh = H - qy - 34;
    panel(px, qy, pw, qh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`LINK QUEUE OCCUPANCY  (${s.queueDepth}/${s.qcap} SLOTS)  ·  CRC32C ${s.crc}`, px + 14, qy + 20);
    const sx = px + 16, sw = (pw - 32) / s.qcap;
    const sh = Math.max(24, qh - 52);
    for (let i = 0; i < s.qcap; i++) {
      const occ = i < s.queueDepth;
      panel(sx + i * sw + 2, qy + 34, Math.max(8, sw - 4), sh, occ ? (s.queueDepth >= s.qcap - 1 ? C.fault : C.signal) : C.raised, occ ? C.ink : C.rule);
    }
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawHttp();
    else if (mode === 1) drawDns();
    else if (mode === 2) drawPcap();
    else drawSim();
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

    bindSel("ctl-h-preset", "h_preset");
    bindSel("ctl-ws-op", "ws_op");
    bind("ctl-ws-len", "ws_len");
    $("btn-ws-fin").addEventListener("click", () => dispatch("ws_fin"));
    $("btn-ws-mask").addEventListener("click", () => dispatch("ws_mask"));
    $("btn-ws-rsv").addEventListener("click", () => dispatch("ws_rsv"));

    bindSel("ctl-d-preset", "d_preset");
    bindSel("ctl-d-qtype", "d_qtype");
    bindSel("ctl-d-ptr", "d_ptr");
    $("btn-d-rd").addEventListener("click", () => dispatch("d_rd"));
    $("btn-d-ad").addEventListener("click", () => dispatch("d_ad"));
    $("btn-d-edns").addEventListener("click", () => dispatch("d_edns"));

    bindSel("ctl-p-filter", "p_filter");
    bind("ctl-p-min", "p_min_len");
    bind("ctl-p-port", "p_port");

    bind("ctl-s-rtt", "s_rtt");
    bind("ctl-s-jit", "s_jitter");
    bind("ctl-s-loss", "s_loss");
    bind("ctl-s-qcap", "s_qcap");
    bind("ctl-s-rate", "s_rate");
    $("btn-s-burst").addEventListener("click", () => dispatch("s_burst"));
    $("btn-s-rtx").addEventListener("click", () => dispatch("s_rtx"));
    $("btn-s-burst10").addEventListener("click", () => dispatch("s_tick", 10));
    $("btn-s-clear").addEventListener("click", () => dispatch("s_clear"));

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
      const resp = await fetch("net_proto_studio.wasm");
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
