(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["multiview", "ingest", "sensor", "discovery"];
  const MODE_TITLES = [
    "Multiview Controls",
    "Stream Ingest Controls",
    "Sensor Bus Controls",
    "Discovery Controls",
  ];
  const TALLY_NAMES = ["OFF", "PREVIEW", "PROGRAM", "FAULT"];
  const PROTO_NAMES = ["NDI", "SRT", "SRTLA", "HLS", "RTSP", "WebRTC", "MP4", "MKV", "MOV", "UNKNOWN"];
  const LINK_NAMES = ["L0 FIBER", "L1 5G-A", "L2 LTE-B", "L3 SAT"];
  const DV_KINDS = ["CAMERA", "NDI-DEV", "UPNP", "DB-CONN", "RF-NODE", "RELAY"];
  const IN_PRESETS = [
    "srtla://op:s3cr3t@198.51.100.12:5000?token=tok99&lat=120",
    "rtsp://cam:pw@192.0.2.10:554/live?pass=xyz",
    "https://feed.example/ch1.m3u8?token=ab12",
    "ndi://deck-a.example/cam1",
  ];
  const SB_PRESETS = ["rf/+/rssi", "rf/#", "iot/+/temp", "#"];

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

  const TALLY_COLORS = [C.rule, C.ok, C.signal, C.fault];

  const PARAM_IDS = {
    mv_layout: 0, layout: 0,
    mv_sel: 1,
    mv_fps: 2, fps: 2,
    mv_drop: 3, drop: 3,
    in_w0: 4, w0: 4,
    in_w1: 5, w1: 5,
    in_w2: 6, w2: 6,
    in_w3: 7, w3: 7,
    sb_thresh: 8, threshold: 8,
    sb_alpha: 9, alpha: 9,
    dv_sel: 10,
    dv_ttl: 11, ttl: 11,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    MV_LAYOUT: 4, MV_SEL: 5, MV_FPS_TGT: 6, MV_DROP_PCT: 7,
    MV_TOT_FRAMES: 8, MV_TOT_DROPS: 9, MV_PGM_IDX: 10, MV_PRV_IDX: 11, MV_FAULT_CNT: 12,
    IN_PROTO: 16, IN_RAW_LEN: 17, IN_RED_LEN: 18, IN_RED_CNT: 19,
    IN_FAIL_MASK: 20, IN_JIT_CUR: 21, IN_JIT_AVG: 22, IN_JIT_MAX: 23,
    IN_ACT_LINKS: 24, IN_TOT_WT: 25, IN_PRESET: 26, IN_JIT_HEAD: 27,
    SB_PAT_LEN: 32, SB_MATCH_CNT: 33, SB_ALERT_CNT: 34, SB_THRESH: 35,
    SB_ALPHA: 36, SB_MSG_CNT: 37, SB_CUR_EMA: 38, SB_CUR_MIN: 39,
    SB_CUR_MAX: 40, SB_PRESET: 41, SB_HHEAD: 42,
    DV_CNT: 44, DV_ONLINE: 45, DV_EXPIRED: 46, DV_SEL: 47,
    DV_DEF_TTL: 48, DV_SWEEP_CNT: 49, DV_RED_TOT: 50,
    MCP_CMDS: 56, MCP_CODE: 57, MCP_OP: 58, CLICKS: 59,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across all 4 SIGINT engines.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (multiview|ingest|sensor|discovery or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "mv_cycle_tally", description: "Cycle tally state (Off/Preview/Program/Fault) for multiview slot.", inputSchema: { type: "object", properties: { slot: { type: "number" } }, required: ["slot"] } },
    { name: "in_set_uri", description: "Classify protocol and redact credentials for a stream URI.", inputSchema: { type: "object", properties: { uri: { type: "string" } }, required: ["uri"] } },
    { name: "in_toggle_link", description: "Toggle SRTLA bonding link up/fail state (0..3).", inputSchema: { type: "object", properties: { link: { type: "number" } }, required: ["link"] } },
    { name: "sb_set_pattern", description: "Set MQTT-style topic wildcard filter (+/#).", inputSchema: { type: "object", properties: { pattern: { type: "string" } }, required: ["pattern"] } },
    { name: "dv_toggle_health", description: "Toggle/revive discovery device health slot (0..5).", inputSchema: { type: "object", properties: { index: { type: "number" } }, required: ["index"] } },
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

  const MONO = '11px "JetBrains Mono", ui-monospace, monospace';
  const MONO_SM = '10px "JetBrains Mono", ui-monospace, monospace';
  const DISPLAY = '600 13px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif';

  function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 64); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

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

  function readMultiview() {
    const t = tel();
    const layout = Math.round(t[TEL.MV_LAYOUT]);
    const active = layout === 0 ? 4 : 6;
    const tallyBuf = new Uint32Array(memory.buffer, wasm.get_mv_tally_ptr(), 6);
    const rectBuf = new Float32Array(memory.buffer, wasm.get_mv_rect_ptr(), 24);
    const fpsBuf = new Float32Array(memory.buffer, wasm.get_mv_fps_ptr(), 6);
    const dropBuf = new Uint32Array(memory.buffer, wasm.get_mv_drops_ptr(), 6);
    const rgbBuf = new Uint32Array(memory.buffer, wasm.get_mv_rgb_ptr(), 24);
    const slots = [];
    for (let i = 0; i < 6; i++) {
      slots.push({
        id: i,
        visible: i < active,
        tally: tallyBuf[i],
        tallyName: TALLY_NAMES[tallyBuf[i]] || "OFF",
        rect: [
          +rectBuf[i * 4].toFixed(3),
          +rectBuf[i * 4 + 1].toFixed(3),
          +rectBuf[i * 4 + 2].toFixed(3),
          +rectBuf[i * 4 + 3].toFixed(3),
        ],
        fps: +fpsBuf[i].toFixed(1),
        drops: dropBuf[i],
      });
    }
    const bars = [];
    for (let i = 0; i < 8; i++) bars.push([rgbBuf[i * 3], rgbBuf[i * 3 + 1], rgbBuf[i * 3 + 2]]);
    return {
      layout,
      layoutName: layout === 0 ? "2x2" : "1+5",
      selected: Math.round(t[TEL.MV_SEL]),
      targetFps: +t[TEL.MV_FPS_TGT].toFixed(1),
      dropPct: +t[TEL.MV_DROP_PCT].toFixed(2),
      totalFrames: Math.round(t[TEL.MV_TOT_FRAMES]),
      totalDrops: Math.round(t[TEL.MV_TOT_DROPS]),
      pgmIndex: Math.round(t[TEL.MV_PGM_IDX]),
      prvIndex: Math.round(t[TEL.MV_PRV_IDX]),
      faultCount: Math.round(t[TEL.MV_FAULT_CNT]),
      slots,
      bars,
    };
  }

  function readIngest() {
    const t = tel();
    const proto = Math.round(t[TEL.IN_PROTO]);
    const rlen = Math.round(t[TEL.IN_RAW_LEN]);
    const redLen = Math.round(t[TEL.IN_RED_LEN]);
    const wtBuf = new Float32Array(memory.buffer, wasm.get_in_wt_ptr(), 4);
    const effBuf = new Float32Array(memory.buffer, wasm.get_in_eff_ptr(), 4);
    const upBuf = new Uint32Array(memory.buffer, wasm.get_in_up_ptr(), 4);
    const rttBuf = new Float32Array(memory.buffer, wasm.get_in_rtt_ptr(), 4);
    const jitBuf = new Float32Array(memory.buffer, wasm.get_in_jit_ptr(), 32);
    const head = Math.round(t[TEL.IN_JIT_HEAD]) % 32;
    const links = [];
    for (let i = 0; i < 4; i++) {
      links.push({
        id: i,
        name: LINK_NAMES[i],
        up: upBuf[i] === 1,
        weight: +wtBuf[i].toFixed(1),
        share: +effBuf[i].toFixed(3),
        rttMs: +rttBuf[i].toFixed(1),
      });
    }
    const jitterHistory = [];
    for (let i = 0; i < 32; i++) jitterHistory.push(+jitBuf[(head + i) % 32].toFixed(2));
    return {
      preset: Math.round(t[TEL.IN_PRESET]),
      proto,
      protoName: PROTO_NAMES[proto] || "UNKNOWN",
      rawUri: readAscii(wasm.get_in_raw_ptr(), rlen),
      redactedUri: readAscii(wasm.get_in_red_ptr(), redLen),
      redactionCount: Math.round(t[TEL.IN_RED_CNT]),
      activeLinks: Math.round(t[TEL.IN_ACT_LINKS]),
      totalWeight: +t[TEL.IN_TOT_WT].toFixed(1),
      jitterCur: +t[TEL.IN_JIT_CUR].toFixed(2),
      jitterAvg: +t[TEL.IN_JIT_AVG].toFixed(2),
      jitterMax: +t[TEL.IN_JIT_MAX].toFixed(2),
      links,
      jitterHistory,
    };
  }

  function readSensor() {
    const t = tel();
    const plen = Math.round(t[TEL.SB_PAT_LEN]);
    const tBase = wasm.get_sb_topics_ptr();
    const tlenBuf = new Uint32Array(memory.buffer, wasm.get_sb_tlen_ptr(), 6);
    const mBuf = new Uint32Array(memory.buffer, wasm.get_sb_match_ptr(), 6);
    const vBuf = new Float32Array(memory.buffer, wasm.get_sb_val_ptr(), 6);
    const eBuf = new Float32Array(memory.buffer, wasm.get_sb_ema_ptr(), 6);
    const mnBuf = new Float32Array(memory.buffer, wasm.get_sb_min_ptr(), 6);
    const mxBuf = new Float32Array(memory.buffer, wasm.get_sb_max_ptr(), 6);
    const aBuf = new Uint32Array(memory.buffer, wasm.get_sb_alerts_ptr(), 6);
    const hBuf = new Float32Array(memory.buffer, wasm.get_sb_hist_ptr(), 96);
    const head = Math.round(t[TEL.SB_HHEAD]) % 16;
    const topics = [];
    for (let i = 0; i < 6; i++) {
      const hist = [];
      for (let h = 0; h < 16; h++) hist.push(+hBuf[i * 16 + ((head + h) % 16)].toFixed(1));
      topics.push({
        id: i,
        topic: readAscii(tBase + i * 48, tlenBuf[i]),
        matched: mBuf[i] === 1,
        value: +vBuf[i].toFixed(1),
        ema: +eBuf[i].toFixed(1),
        min: +mnBuf[i].toFixed(1),
        max: +mxBuf[i].toFixed(1),
        alerts: aBuf[i],
        hist,
      });
    }
    return {
      preset: Math.round(t[TEL.SB_PRESET]),
      pattern: readAscii(wasm.get_sb_pat_ptr(), plen),
      matchCount: Math.round(t[TEL.SB_MATCH_CNT]),
      alertCount: Math.round(t[TEL.SB_ALERT_CNT]),
      threshold: +t[TEL.SB_THRESH].toFixed(1),
      alpha: +t[TEL.SB_ALPHA].toFixed(2),
      messageCount: Math.round(t[TEL.SB_MSG_CNT]),
      meanEma: +t[TEL.SB_CUR_EMA].toFixed(2),
      minVal: +t[TEL.SB_CUR_MIN].toFixed(1),
      maxVal: +t[TEL.SB_CUR_MAX].toFixed(1),
      topics,
    };
  }

  function readDiscovery() {
    const t = tel();
    const kindBuf = new Uint32Array(memory.buffer, wasm.get_dv_kind_ptr(), 6);
    const upBuf = new Uint32Array(memory.buffer, wasm.get_dv_up_ptr(), 6);
    const ttlBuf = new Float32Array(memory.buffer, wasm.get_dv_ttl_ptr(), 6);
    const sLenBuf = new Uint32Array(memory.buffer, wasm.get_dv_san_len_ptr(), 6);
    const protoBuf = new Uint32Array(memory.buffer, wasm.get_dv_proto_ptr(), 6);
    const redBuf = new Uint32Array(memory.buffer, wasm.get_dv_red_cnt_ptr(), 6);
    const nLenBuf = new Uint32Array(memory.buffer, wasm.get_dv_nlen_ptr(), 6);
    const nBase = wasm.get_dv_name_ptr();
    const sBase = wasm.get_dv_san_uri_ptr();
    const devices = [];
    for (let i = 0; i < 6; i++) {
      const ttl = +ttlBuf[i].toFixed(1);
      devices.push({
        id: i,
        name: readAscii(nBase + i * 24, nLenBuf[i]),
        kind: DV_KINDS[kindBuf[i]] || "DEVICE",
        protoName: PROTO_NAMES[protoBuf[i]] || "UNKNOWN",
        online: upBuf[i] === 1 && ttl > 0,
        expired: ttl <= 0,
        ttl,
        redactions: redBuf[i],
        sanitizedUri: readAscii(sBase + i * 80, sLenBuf[i]),
      });
    }
    return {
      count: Math.round(t[TEL.DV_CNT]),
      onlineCount: Math.round(t[TEL.DV_ONLINE]),
      expiredCount: Math.round(t[TEL.DV_EXPIRED]),
      selected: Math.round(t[TEL.DV_SEL]),
      defaultTtl: +t[TEL.DV_DEF_TTL].toFixed(0),
      sweepCount: Math.round(t[TEL.DV_SWEEP_CNT]),
      totalRedactions: Math.round(t[TEL.DV_RED_TOT]),
      devices,
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "multiview",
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
      multiview: readMultiview(),
      ingest: readIngest(),
      sensor: readSensor(),
      discovery: readDiscovery(),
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

  function applyCustomUri(uri) {
    const n = writeBytes(wasm.get_in_raw_ptr(), String(uri || ""), 128);
    wasm.in_set_uri(n);
  }

  function applyCustomPattern(pat) {
    const n = writeBytes(wasm.get_sb_pat_ptr(), String(pat || ""), 64);
    wasm.sb_set_pattern(n);
  }

  function dispatch(action, payload) {
    if (!wasm) return null;
    const t = tel();
    if (action === "mode") wasm.set_mode(Number(payload) || 0);
    else if (action === "toggle_run") wasm.set_run(t[TEL.RUN] > 0.5 ? 0 : 1);
    else if (action === "run") wasm.set_run(payload ? 1 : 0);
    else if (action === "step") wasm.step_studio(Number(payload) || 0.04);
    else if (action === "reset") wasm.init_studio(4101);
    else if (action === "mv_layout") wasm.set_param(0, Number(payload) || 0);
    else if (action === "mv_cycle") wasm.mv_cycle_tally(Number(payload) || 0);
    else if (action === "in_preset") {
      const p = Number(payload) || 0;
      wasm.in_load_uri_preset(p);
      setVal("ctl-in-uri", IN_PRESETS[p % 4]);
    } else if (action === "in_uri") applyCustomUri(payload);
    else if (action === "in_toggle_link") wasm.in_toggle_link(Number(payload) || 0);
    else if (action === "sb_preset") {
      const p = Number(payload) || 0;
      wasm.sb_set_pat_preset(p);
      setVal("ctl-sb-pat", SB_PRESETS[p % 4]);
    } else if (action === "sb_pattern") applyCustomPattern(payload);
    else if (action === "sb_spike") {
      const idx = Array.isArray(payload) ? Number(payload[0]) : 0;
      const val = Array.isArray(payload) ? Number(payload[1]) : (Number(payload) || 92);
      wasm.sb_inject_value(idx, val);
    } else if (action === "dv_toggle") wasm.dv_toggle_health(Number(payload) || 0);
    else if (action === "dv_renew") wasm.dv_renew_all();
    else if (action === "dv_sweep") wasm.dv_expire_sweep(Number(payload) || 10);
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "sigint_feed_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "mv_cycle_tally") {
        wasm.mv_cycle_tally(Number(a.slot ?? 0));
        result = { content: [{ type: "text", text: JSON.stringify(readMultiview()) }] };
      } else if (name === "in_set_uri") {
        applyCustomUri(a.uri);
        result = { content: [{ type: "text", text: JSON.stringify(readIngest()) }] };
      } else if (name === "in_toggle_link") {
        wasm.in_toggle_link(Number(a.link ?? 0));
        result = { content: [{ type: "text", text: JSON.stringify(readIngest()) }] };
      } else if (name === "sb_set_pattern") {
        applyCustomPattern(a.pattern);
        result = { content: [{ type: "text", text: JSON.stringify(readSensor()) }] };
      } else if (name === "dv_toggle_health") {
        wasm.dv_toggle_health(Number(a.index ?? 0));
        result = { content: [{ type: "text", text: JSON.stringify(readDiscovery()) }] };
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

    setText("k0-v", `${Math.round(t[TEL.MV_FAULT_CNT])} flt / ${Math.round(t[TEL.MV_TOT_DROPS])} drp`);
    const pn = PROTO_NAMES[Math.round(t[TEL.IN_PROTO])] || "UNKNOWN";
    setText("k1-v", `${pn} / ${Math.round(t[TEL.IN_RED_CNT])} red`);
    setText("k2-v", `${Math.round(t[TEL.SB_MATCH_CNT])}/6 / ${Math.round(t[TEL.SB_ALERT_CNT])} alr`);
    setText("k3-v", `${Math.round(t[TEL.DV_ONLINE])}/6 / ${Math.round(t[TEL.DV_EXPIRED])} exp`);

    const lay = Math.round(t[TEL.MV_LAYOUT]);
    toggleClass("btn-mv-l0", "active", lay === 0);
    toggleClass("btn-mv-l1", "active", lay === 1);
    setText("v-mv-fps", t[TEL.MV_FPS_TGT].toFixed(1)); setVal("ctl-mv-fps", t[TEL.MV_FPS_TGT]);
    setText("v-mv-drop", t[TEL.MV_DROP_PCT].toFixed(1)); setVal("ctl-mv-drop", t[TEL.MV_DROP_PCT]);
    const tallyBuf = new Uint32Array(memory.buffer, wasm.get_mv_tally_ptr(), 6);
    for (let i = 0; i < 6; i++) {
      const btn = $(`btn-mv-t${i}`);
      if (btn) {
        btn.textContent = `S${i}: ${TALLY_NAMES[tallyBuf[i]]}`;
        btn.classList.toggle("active", tallyBuf[i] === 2);
        btn.classList.toggle("ok", tallyBuf[i] === 1);
        btn.classList.toggle("fault", tallyBuf[i] === 3);
      }
    }

    const inPr = Math.round(t[TEL.IN_PRESET]);
    for (let i = 0; i < 4; i++) toggleClass(`btn-in-p${i}`, "active", i === inPr);
    setText("v-in-proto", pn);
    const upBuf = new Uint32Array(memory.buffer, wasm.get_in_up_ptr(), 4);
    const wtBuf = new Float32Array(memory.buffer, wasm.get_in_wt_ptr(), 4);
    for (let i = 0; i < 4; i++) {
      const lb = $(`btn-in-lk${i}`);
      if (lb) {
        lb.textContent = `${LINK_NAMES[i]}: ${upBuf[i] ? "UP" : "FAIL"}`;
        lb.classList.toggle("ok", upBuf[i] === 1);
        lb.classList.toggle("fault", upBuf[i] === 0);
      }
      setText(`v-in-w${i}`, wtBuf[i].toFixed(1));
      setVal(`ctl-in-w${i}`, wtBuf[i]);
    }

    const sbPr = Math.round(t[TEL.SB_PRESET]);
    for (let i = 0; i < 4; i++) toggleClass(`btn-sb-p${i}`, "active", i === sbPr);
    setText("v-sb-match", `${Math.round(t[TEL.SB_MATCH_CNT])}/6`);
    setText("v-sb-thr", String(Math.round(t[TEL.SB_THRESH]))); setVal("ctl-sb-thr", t[TEL.SB_THRESH]);
    setText("v-sb-alpha", t[TEL.SB_ALPHA].toFixed(2)); setVal("ctl-sb-alpha", t[TEL.SB_ALPHA]);

    setText("v-dv-ttl", String(Math.round(t[TEL.DV_DEF_TTL]))); setVal("ctl-dv-ttl", t[TEL.DV_DEF_TTL]);
    const dvUp = new Uint32Array(memory.buffer, wasm.get_dv_up_ptr(), 6);
    const dvTtl = new Float32Array(memory.buffer, wasm.get_dv_ttl_ptr(), 6);
    const dvNlen = new Uint32Array(memory.buffer, wasm.get_dv_nlen_ptr(), 6);
    const dvNBase = wasm.get_dv_name_ptr();
    for (let i = 0; i < 6; i++) {
      const db = $(`btn-dv-d${i}`);
      if (db) {
        const nm = readAscii(dvNBase + i * 24, dvNlen[i]);
        const ok = dvUp[i] === 1 && dvTtl[i] > 0;
        db.textContent = `${nm}: ${dvTtl[i] <= 0 ? "EXP" : ok ? "UP" : "OFF"}`;
        db.classList.toggle("ok", ok);
        db.classList.toggle("fault", !ok);
      }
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
    wasm.init_studio(4101);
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

  function mvArea() { return { x: 16, y: 54, w: W - 32, h: H - 84 }; }

  function drawMultiview() {
    const mv = readMultiview();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`MULTIVIEW MATRIX  ·  LAYOUT ${mv.layoutName}  ·  BT.709 YUV->RGB BARS  ·  TGT ${mv.targetFps.toFixed(0)} FPS`, 16, 26);
    ctx.fillStyle = mv.faultCount > 0 ? C.fault : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`pgm=S${mv.pgmIndex < 6 ? mv.pgmIndex : "-"}   prv=S${mv.prvIndex < 6 ? mv.prvIndex : "-"}   faults=${mv.faultCount}   frames=${mv.totalFrames}   drops=${mv.totalDrops}`, 16, 44);

    const a = mvArea();
    for (const s of mv.slots) {
      if (!s.visible) continue;
      const x = a.x + s.rect[0] * a.w;
      const y = a.y + s.rect[1] * a.h;
      const w = s.rect[2] * a.w;
      const h = s.rect[3] * a.h;

      ctx.fillStyle = C.face;
      ctx.fillRect(x, y, w, h);

      // Draw BT.709 color bars inside pane
      const pad = 6;
      const bx = x + pad, by = y + 24, bw = Math.max(10, w - pad * 2), bh = Math.max(10, h - 50);
      const barW = bw / 8;
      for (let i = 0; i < 8; i++) {
        const [r, g, b] = mv.bars[i];
        const dim = s.tally === 3 ? 0.35 : s.tally === 0 ? 0.6 : 1.0;
        ctx.fillStyle = `rgb(${Math.round(r * dim)},${Math.round(g * dim)},${Math.round(b * dim)})`;
        ctx.fillRect(bx + i * barW, by, Math.ceil(barW), bh);
      }
      if (s.tally === 3) {
        ctx.fillStyle = "rgba(43,19,18,0.55)";
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = C.fault; ctx.font = MONO;
        ctx.fillText("SIGNAL FAULT", bx + 8, by + bh / 2 + 4);
      }

      // Tally border
      const col = TALLY_COLORS[s.tally] || C.rule;
      ctx.strokeStyle = col;
      ctx.lineWidth = s.tally === 2 || s.tally === 3 ? 2.5 : 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.lineWidth = 1;

      // Top bar & bottom telemetry
      ctx.fillStyle = col; ctx.font = MONO_SM;
      ctx.fillText(`S${s.id} [${s.tallyName}]`, x + 8, y + 16);
      ctx.fillStyle = C.ink;
      ctx.fillText(`${s.fps.toFixed(1)} fps  drp=${s.drops}`, x + 8, y + h - 8);
    }
  }

  function drawIngest() {
    const ing = readIngest();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`STREAM INGEST  ·  PROTO ${ing.protoName}  ·  SRTLA ${ing.activeLinks}/4 LINKS  ·  JIT ${ing.jitterCur.toFixed(1)}ms`, 16, 26);
    ctx.fillStyle = ing.redactionCount > 0 ? C.signal : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`redactions=${ing.redactionCount}   total_wt=${ing.totalWeight.toFixed(1)}   jit_avg=${ing.jitterAvg.toFixed(1)}ms   jit_max=${ing.jitterMax.toFixed(1)}ms`, 16, 44);

    // URI panel
    const ux = 16, uy = 58, uw = W - 32;
    ctx.fillStyle = C.face;
    ctx.fillRect(ux, uy, uw, 86);
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(ux + 0.5, uy + 0.5, uw - 1, 85);

    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("CLASSIFIED PROTOCOL", ux + 12, uy + 20);
    ctx.fillStyle = C.signal; ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText(ing.protoName, ux + 12, uy + 42);

    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText("SANITIZED URI (USER:PASS@ & TOKEN=/PASS=/KEY= REDACTED)", ux + 130, uy + 20);
    ctx.fillStyle = C.ok; ctx.font = MONO;
    ctx.fillText(ing.redactedUri.slice(0, 82), ux + 130, uy + 42);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`RAW LEN: ${ing.rawUri.length}B   SAN LEN: ${ing.redactedUri.length}B   MATCHES REDACTED: ${ing.redactionCount}`, ux + 130, uy + 66);

    // SRTLA multi-link bonding panel
    const lx = 16, ly = 158, lw = Math.floor((W - 44) * 0.56), lh = H - ly - 32;
    ctx.fillStyle = C.face; ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(lx + 0.5, ly + 0.5, lw - 1, lh - 1);
    ctx.fillStyle = C.ink; ctx.font = MONO_SM;
    ctx.fillText("SRTLA MULTI-LINK BONDING (CLICK BAR TO TOGGLE)", lx + 12, ly + 20);

    const rowH = Math.max(36, Math.floor((lh - 44) / 4));
    for (let i = 0; i < 4; i++) {
      const lk = ing.links[i];
      const ry = ly + 36 + i * rowH;
      const barX = lx + 100, barW = lw - 190;
      ctx.fillStyle = lk.up ? C.ink : C.fault; ctx.font = MONO_SM;
      ctx.fillText(`${lk.name}`, lx + 12, ry + 18);
      ctx.fillStyle = C.raised;
      ctx.fillRect(barX, ry + 4, barW, 20);
      ctx.fillStyle = lk.up ? (i === 0 ? C.signal : C.info) : C.fault;
      ctx.fillRect(barX, ry + 4, Math.max(0, Math.round(barW * lk.share)), 20);
      ctx.strokeStyle = lk.up ? C.rule : C.fault;
      ctx.strokeRect(barX + 0.5, ry + 4.5, barW - 1, 19);
      ctx.fillStyle = C.ink; ctx.font = MONO_SM;
      ctx.fillText(`${(lk.share * 100).toFixed(0)}%  ${lk.up ? lk.rttMs.toFixed(0) + "ms" : "FAIL"}`, barX + barW + 8, ry + 18);
    }

    // Jitter history sparkline
    const jx = lx + lw + 12, jw = W - jx - 16;
    ctx.fillStyle = C.face; ctx.fillRect(jx, ly, jw, lh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(jx + 0.5, ly + 0.5, jw - 1, lh - 1);
    ctx.fillStyle = C.ink; ctx.font = MONO_SM;
    ctx.fillText("JITTER TRACKER (ms)", jx + 12, ly + 20);

    const gx = jx + 12, gy = ly + 36, gw = jw - 24, gh = lh - 64;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    ctx.strokeStyle = C.signal; ctx.lineWidth = 1.7;
    ctx.beginPath();
    for (let i = 0; i < ing.jitterHistory.length; i++) {
      const px = gx + (i / 31) * gw;
      const py = gy + gh - Math.min(1, ing.jitterHistory[i] / 100) * gh;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`cur=${ing.jitterCur.toFixed(1)}  avg=${ing.jitterAvg.toFixed(1)}  max=${ing.jitterMax.toFixed(1)}`, jx + 12, ly + lh - 10);
  }

  function drawSensor() {
    const sb = readSensor();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`SENSOR BUS  ·  FILTER "${sb.pattern}"  ·  MATCH ${sb.matchCount}/6  ·  ALERTS ${sb.alertCount}`, 16, 26);
    ctx.fillStyle = sb.alertCount > 0 ? C.warn : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`mean_ema=${sb.meanEma.toFixed(1)}   range=[${sb.minVal.toFixed(1)}..${sb.maxVal.toFixed(1)}]   thr=${sb.threshold.toFixed(0)}   alpha=${sb.alpha.toFixed(2)}   msgs=${sb.messageCount}`, 16, 44);

    const x = 16, y = 58, w = W - 32, h = H - 88;
    const rowH = Math.floor(h / 6);
    for (let i = 0; i < 6; i++) {
      const tp = sb.topics[i];
      const ry = y + i * rowH;
      const bh = rowH - 6;
      ctx.fillStyle = tp.matched ? C.face : "#090a0c";
      ctx.fillRect(x, ry, w, bh);
      ctx.strokeStyle = tp.matched ? (tp.value >= sb.threshold ? C.fault : C.signal) : C.rule;
      ctx.strokeRect(x + 0.5, ry + 0.5, w - 1, bh - 1);

      ctx.fillStyle = tp.matched ? C.ok : C.muted; ctx.font = MONO_SM;
      ctx.fillText(tp.matched ? "MATCH" : "SKIP ", x + 10, ry + 18);
      ctx.fillStyle = tp.matched ? C.ink : C.muted; ctx.font = MONO;
      ctx.fillText(tp.topic, x + 58, ry + 18);
      ctx.fillStyle = C.info; ctx.font = MONO_SM;
      ctx.fillText(`val=${tp.value.toFixed(1)} ema=${tp.ema.toFixed(1)} [${tp.min.toFixed(0)}..${tp.max.toFixed(0)}] alr=${tp.alerts}`, x + 10, ry + bh - 8);

      // Mini sparkline
      const sx = x + Math.max(260, Math.floor(w * 0.48)), sw = w - (sx - x) - 14, sy = ry + 6, sh = bh - 12;
      ctx.fillStyle = C.bed; ctx.fillRect(sx, sy, sw, sh);
      const ty = sy + sh - Math.min(1, sb.threshold / 120) * sh;
      ctx.strokeStyle = "rgba(255,129,118,0.45)";
      ctx.beginPath(); ctx.moveTo(sx, ty); ctx.lineTo(sx + sw, ty); ctx.stroke();
      ctx.strokeStyle = tp.matched ? C.signal : C.edge;
      ctx.beginPath();
      for (let k = 0; k < tp.hist.length; k++) {
        const px = sx + (k / 15) * sw;
        const py = sy + sh - Math.min(1, tp.hist[k] / 120) * sh;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  function dvCardArea() { return { x: 16, y: 58, w: W - 32, h: H - 88 }; }

  function drawDiscovery() {
    const dv = readDiscovery();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`DISCOVERY REGISTRY  ·  ${dv.onlineCount}/6 ONLINE  ·  ${dv.expiredCount} EXPIRED  ·  ${dv.totalRedactions} URI REDACTIONS`, 16, 26);
    ctx.fillStyle = dv.expiredCount > 0 ? C.fault : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`default_ttl=${dv.defaultTtl}s   sweeps=${dv.sweepCount}   click any device card to toggle health or revive expired TTL`, 16, 44);

    const a = dvCardArea();
    const cols = 2, rows = 3, gap = 10;
    const cw = (a.w - gap) / cols;
    const ch = (a.h - gap * 2) / rows;
    for (let i = 0; i < 6; i++) {
      const d = dv.devices[i];
      const r = Math.floor(i / cols), c = i % cols;
      const cx = a.x + c * (cw + gap), cy = a.y + r * (ch + gap);
      ctx.fillStyle = d.expired ? "#261211" : d.online ? C.face : "#101214";
      ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = d.expired ? C.fault : d.online ? C.ok : C.edge;
      ctx.lineWidth = i === dv.selected ? 2 : 1;
      ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
      ctx.lineWidth = 1;

      ctx.fillStyle = C.ink; ctx.font = '600 14px "JetBrains Mono", monospace';
      ctx.fillText(`${d.name}  ·  ${d.kind}`, cx + 12, cy + 24);
      ctx.fillStyle = d.expired ? C.fault : d.online ? C.ok : C.warn; ctx.font = MONO_SM;
      ctx.fillText(d.expired ? "EXPIRED" : d.online ? "ONLINE" : "OFFLINE", cx + cw - 68, cy + 24);

      ctx.fillStyle = C.signal; ctx.font = MONO_SM;
      ctx.fillText(`PROTO: ${d.protoName}   REDACT: ${d.redactions}`, cx + 12, cy + 44);
      ctx.fillStyle = C.info; ctx.font = MONO_SM;
      ctx.fillText(d.sanitizedUri, cx + 12, cy + 64);

      // TTL bar
      const bx = cx + 12, by = cy + ch - 22, bw = cw - 86;
      const pct = Math.max(0, Math.min(1, d.ttl / Math.max(1, dv.defaultTtl)));
      ctx.fillStyle = C.bed; ctx.fillRect(bx, by, bw, 10);
      ctx.fillStyle = d.expired ? C.fault : pct < 0.3 ? C.warn : C.ok;
      ctx.fillRect(bx, by, Math.round(bw * pct), 10);
      ctx.strokeStyle = C.rule; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, 9);
      ctx.fillStyle = C.muted; ctx.font = MONO_SM;
      ctx.fillText(`${d.ttl.toFixed(1)}s`, bx + bw + 8, by + 9);
    }
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawMultiview();
    else if (mode === 1) drawIngest();
    else if (mode === 2) drawSensor();
    else drawDiscovery();
    ctx.font = MONO_SM;
    ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   hash=${hex32(wasm.get_hash())}   imports=${importCount}`, 16, H - 10);
  }

  function handleCanvasClick(e) {
    if (!wasm || !stage) return;
    const rect = stage.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const m = wasm.get_mode();
    if (m === 0) {
      const a = mvArea();
      const mv = readMultiview();
      for (const s of mv.slots) {
        if (!s.visible) continue;
        const sx = a.x + s.rect[0] * a.w, sy = a.y + s.rect[1] * a.h;
        const sw = s.rect[2] * a.w, sh = s.rect[3] * a.h;
        if (x >= sx && x <= sx + sw && y >= sy && y <= sy + sh) {
          dispatch("mv_cycle", s.id);
          return;
        }
      }
    } else if (m === 1) {
      const lx = 16, ly = 158, lw = Math.floor((W - 44) * 0.56), lh = H - ly - 32;
      if (x >= lx && x <= lx + lw && y >= ly + 36 && y <= ly + lh) {
        const rowH = Math.max(36, Math.floor((lh - 44) / 4));
        const idx = Math.floor((y - (ly + 36)) / rowH);
        if (idx >= 0 && idx < 4) dispatch("in_toggle_link", idx);
      }
    } else if (m === 3) {
      const a = dvCardArea();
      const gap = 10, cw = (a.w - gap) / 2, ch = (a.h - gap * 2) / 3;
      const col = Math.floor((x - a.x) / (cw + gap));
      const row = Math.floor((y - a.y) / (ch + gap));
      if (col >= 0 && col < 2 && row >= 0 && row < 3) dispatch("dv_toggle", row * 2 + col);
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
    $("btn-mv-l0").addEventListener("click", () => dispatch("mv_layout", 0));
    $("btn-mv-l1").addEventListener("click", () => dispatch("mv_layout", 1));
    bind("ctl-mv-fps", "mv_fps"); bind("ctl-mv-drop", "mv_drop");
    const mvGrid = $("mv-tally-btns");
    if (mvGrid) {
      for (let i = 0; i < 6; i++) {
        const b = document.createElement("button");
        b.className = "btn small"; b.id = `btn-mv-t${i}`; b.textContent = `S${i}`;
        b.addEventListener("click", () => dispatch("mv_cycle", i));
        mvGrid.appendChild(b);
      }
    }

    for (let i = 0; i < 4; i++) $(`btn-in-p${i}`).addEventListener("click", () => dispatch("in_preset", i));
    $("btn-in-apply").addEventListener("click", () => dispatch("in_uri", $("ctl-in-uri").value));
    const lkGrid = $("in-link-btns");
    if (lkGrid) {
      for (let i = 0; i < 4; i++) {
        const b = document.createElement("button");
        b.className = "btn small ok"; b.id = `btn-in-lk${i}`; b.textContent = `${LINK_NAMES[i]}: UP`;
        b.addEventListener("click", () => dispatch("in_toggle_link", i));
        lkGrid.appendChild(b);
      }
    }
    for (let i = 0; i < 4; i++) bind(`ctl-in-w${i}`, `in_w${i}`);

    for (let i = 0; i < 4; i++) $(`btn-sb-p${i}`).addEventListener("click", () => dispatch("sb_preset", i));
    $("btn-sb-apply").addEventListener("click", () => dispatch("sb_pattern", $("ctl-sb-pat").value));
    $("btn-sb-spike").addEventListener("click", () => dispatch("sb_spike", [0, 92]));
    bind("ctl-sb-thr", "sb_thresh"); bind("ctl-sb-alpha", "sb_alpha");

    $("btn-dv-renew").addEventListener("click", () => dispatch("dv_renew"));
    $("btn-dv-sweep").addEventListener("click", () => dispatch("dv_sweep", 10));
    bind("ctl-dv-ttl", "dv_ttl");
    const dvGrid = $("dv-health-btns");
    if (dvGrid) {
      for (let i = 0; i < 6; i++) {
        const b = document.createElement("button");
        b.className = "btn small"; b.id = `btn-dv-d${i}`; b.textContent = `D${i}`;
        b.addEventListener("click", () => dispatch("dv_toggle", i));
        dvGrid.appendChild(b);
      }
    }

    stage.addEventListener("pointerdown", handleCanvasClick);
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
      const resp = await fetch("sigint_feed_studio.wasm");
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
