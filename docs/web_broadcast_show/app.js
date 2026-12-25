(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["isobmff", "mpeg_ts", "dash_hls", "osc_dmx"];
  const MODE_TITLES = ["ISOBMFF / CMAF", "MPEG-2 TS", "HLS / DASH ABR", "OSC / DMX / sACN"];
  const MP4_ERRS = ["None", "MdatSizeMismatch", "NonMonotonicTfdt", "TruncatedHeader"];
  const TS_FAULTS = ["Clean", "CC_Drop", "CC_Dup", "PMT_CRC_Corrupt"];
  const ABR_PROFILES = ["Stable (6.2M)", "Congestion Dip", "Ramp (0.7->9.6M)", "Jitter"];
  const ABR_REASONS = ["Startup", "BolaStepUp", "BolaStepDown", "ThroughputCapped", "PanicStepDown", "HysteresisDeferred", "Hold"];
  const ABR_RUNGS = [400, 1200, 2800, 5000, 8500];
  const OSC_CUES = ["/fixture/*/dimmer", "/fixture/{1,3,5,..}/dimmer", "/fixture/[1-8]/wash", "/fixture/[9-16]/beam"];
  const XF_CURVES = ["Linear", "EqualPower", "SCurve"];
  const SACN_WINNERS = ["None", "Source A", "Source B", "Equal HTP Merge"];
  const SACN_OUTCOMES = ["Accepted", "DroppedOutOfOrder", "SourceTerminated"];
  const FRAMING_DISCLAIMER = "Wire framing & show-control patch solver only; caller supplies network transport and security.";

  const OFF = {
    M_BOXES: 1024, M_SAMPLES: 1792, M_WIRE: 16384,
    TS_PKTS: 2560, TS_PTS: 3072, TS_WIRE: 18432,
    A_BW: 4096, A_EST: 4224, A_BUF: 4352, A_RUNG: 4480, A_REASON: 4608,
    O_DMX_A: 5120, O_DMX_B: 5184, O_DMX_XFD: 5248, O_DMX_S2: 5312, O_DMX_ARB: 5376,
    O_MATCH: 5632, O_ARTNET: 22528, O_SACN: 23296,
  };

  const G = {
    MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5, MCP_CMDS: 6, MCP_CODE: 7,
    M_PRESET: 16, M_TIMESCALE: 17, M_FRAG_SEQ: 18, M_SEEK_PTS: 19, M_MDAT_FAULT: 20, M_TFDT_FAULT: 21,
    M_SAMPLE_CNT: 22, M_BOX_CNT: 23, M_MAX_DEPTH: 24, M_WIRE_LEN: 25, M_TRUN_BYTES: 26, M_MDAT_BYTES: 27,
    M_AUDIT_OK: 28, M_COV_OK: 29, M_PAIR_OK: 30, M_TFDT_OK: 31, M_MDAT_OK: 32, M_ERR_KIND: 33,
    M_SEEK_HIT: 34, M_SEEK_IDX: 35, M_SEEK_PTS_OUT: 36, M_SEEK_OFF: 37, M_SEEK_SYNC: 38, M_EVALS: 39,
    TS_PRESET: 40, TS_PTS_LO: 41, TS_PTS_HI: 42, TS_PTS_STEP: 43, TS_FAULT: 44, TS_PKT_CNT: 45,
    TS_PAT_CRC: 46, TS_PAT_OK: 47, TS_PMT_CRC: 48, TS_PMT_OK: 49, TS_PTS_ENC_OK: 50, TS_PTS_WRAP_CNT: 51,
    TS_PTS_DELTA: 52, TS_SYNC_ERRS: 53, TS_LOSS_EV: 54, TS_LOST_PKTS: 55, TS_DUP_PKTS: 56, TS_DECODE_ERRS: 57,
    TS_NULL_PKTS: 58, TS_PCR_BASE: 59, TS_AUDIT_OK: 60, TS_PTS_DEC_LO: 61, TS_PTS_DEC_HI: 62, TS_EVALS: 63,
    A_PROFILE: 64, A_STEP: 65, A_CONV_DIR: 66, A_XXE_INJ: 67, A_SAFETY: 68, A_GAMMA_P: 69,
    A_CUR_RUNG: 70, A_CUR_KBPS: 71, A_FAST_MBPS: 72, A_SLOW_MBPS: 73, A_EST_MBPS: 74, A_BUF_S: 75,
    A_REASON: 76, A_SWITCHES: 77, A_REBUFS: 78, A_QOE: 79, A_BOLA_RUNG: 80, A_TPCAP_RUNG: 81,
    A_XXE_BLOCKED: 82, A_PARITY_OK: 83, A_CONV_RUNGS: 84, A_AVG_KBPS: 85, A_EVALS: 86,
    O_PRESET: 88, O_CUE: 89, O_XFADE: 90, O_CURVE: 91, O_PRIO_A: 92, O_PRIO_B: 93,
    O_SEQ_A: 94, O_SEQ_B: 95, O_OOO_INJ: 96, O_TERM_A: 97, O_UNIVERSE: 98, O_MASTER: 99,
    O_MATCH_CNT: 100, O_ACTIVE_CH: 101, O_CHECKSUM: 102, O_WIN_PRIO: 103, O_WINNER: 104, O_OUTCOME: 105,
    O_ART_LEN: 106, O_SACN_LEN: 107, O_FRAMING_ONLY: 108, O_CID_REDACTED: 109, O_OSC_ROUTED: 110, O_EVALS: 111,
  };

  const PARAM_IDS = {
    mp4_preset: 0, mp4_timescale: 1, mp4_frag_seq: 2, mp4_seek_pts: 3, mp4_mdat_fault: 4, mp4_tfdt_fault: 5,
    ts_preset: 10, ts_pts_step: 11, ts_fault: 12, ts_pts_brink_off: 13,
    abr_profile: 20, abr_step: 21, abr_conv_dir: 22, abr_xxe_inject: 23, abr_safety: 24, abr_gamma_p: 25,
    osc_preset: 30, osc_cue: 31, osc_xfade: 32, osc_curve: 33, osc_prio_a: 34, osc_prio_b: 35, osc_master: 36, osc_term_a: 37,
  };

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic Broadcast & Show-Control Studio snapshot across all 4 Wave CP modules.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (isobmff|mpeg_ts|dash_hls|osc_dmx or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "isobmff_action", description: "Run ISOBMFF action (1=toggle_mdat_fault, 2=seek_next, 3=seek_prev, 4=next_frag, 5=toggle_tfdt_fault, 6=clear).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "mpegts_action", description: "Run MPEG-2 TS action (1=step_pts, 2=jump_rollover, 3=cc_drop, 4=cc_dup, 5=crc_corrupt, 6=clean).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "dashhls_action", description: "Run HLS/DASH ABR action (1=step_abr, 2=cycle_profile, 3=flip_hls_mpd, 4=toggle_xxe, 5=dip_peak, 6=reset_step).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "oscdmx_action", description: "Run OSC/DMX/sACN action (1=fire_glob_cue, 2=pulse_xfade, 3=cycle_sacn_arb, 4=ooo_seq, 5=toggle_term_a, 6=blackout).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "step", description: "Advance studio clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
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
  function hexBytes(off, n) {
    const arr = new Uint8Array(memory.buffer, basePtr + off, n);
    let out = "";
    for (let i = 0; i < arr.length; i++) out += (i ? " " : "") + arr[i].toString(16).padStart(2, "0");
    return out;
  }
  function fourccStr(v) {
    return String.fromCharCode((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  }
  function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
  function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
  function f32(off, n) { return Array.from(new Float32Array(memory.buffer, basePtr + off, n)); }
  function u32(off, n) { return Array.from(new Uint32Array(memory.buffer, basePtr + off, n)); }
  function u8(off, n) { return Array.from(new Uint8Array(memory.buffer, basePtr + off, n)); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function readIsobmff() {
    const g = gU32();
    const boxCount = g[G.M_BOX_CNT];
    const rawBoxes = u32(OFF.M_BOXES, Math.min(24, boxCount) * 8);
    const boxes = [];
    for (let i = 0; i < Math.min(24, boxCount); i++) {
      boxes.push({
        type: fourccStr(rawBoxes[i * 8]), offset: rawBoxes[i * 8 + 1], size: rawBoxes[i * 8 + 2],
        depth: rawBoxes[i * 8 + 3], parent: rawBoxes[i * 8 + 4], payloadSize: rawBoxes[i * 8 + 6],
        container: rawBoxes[i * 8 + 7] !== 0,
      });
    }
    const scnt = g[G.M_SAMPLE_CNT];
    const rawS = u32(OFF.M_SAMPLES, scnt * 6);
    const samples = [];
    for (let i = 0; i < scnt; i++) {
      samples.push({
        index: i, dts: rawS[i * 6], pts: rawS[i * 6 + 1], duration: rawS[i * 6 + 2],
        byteOffset: rawS[i * 6 + 3], byteSize: rawS[i * 6 + 4], isSync: rawS[i * 6 + 5] !== 0,
      });
    }
    return {
      preset: g[G.M_PRESET], timescale: g[G.M_TIMESCALE], fragSeq: g[G.M_FRAG_SEQ],
      seekTargetPts: g[G.M_SEEK_PTS], mdatFault: g[G.M_MDAT_FAULT] !== 0, tfdtFault: g[G.M_TFDT_FAULT] !== 0,
      sampleCount: scnt, boxCount, maxDepth: g[G.M_MAX_DEPTH], wireBytes: g[G.M_WIRE_LEN],
      trunBytes: g[G.M_TRUN_BYTES], mdatBytes: g[G.M_MDAT_BYTES],
      auditOk: g[G.M_AUDIT_OK] !== 0, boxCoverageOk: g[G.M_COV_OK] !== 0,
      structurePairingOk: g[G.M_PAIR_OK] !== 0, monotonicTfdtOk: g[G.M_TFDT_OK] !== 0,
      trunMdatMatchOk: g[G.M_MDAT_OK] !== 0, errorKind: MP4_ERRS[g[G.M_ERR_KIND]] || "None",
      seekHit: g[G.M_SEEK_HIT] !== 0, seekIndex: g[G.M_SEEK_IDX], seekPts: g[G.M_SEEK_PTS_OUT],
      seekOffset: g[G.M_SEEK_OFF], seekSync: g[G.M_SEEK_SYNC] !== 0,
      wireHeadHex: hexBytes(OFF.M_WIRE, 16), boxes, samples, evals: g[G.M_EVALS],
    };
  }

  function readMpegTs() {
    const g = gU32();
    const pts = g[G.TS_PTS_LO] + g[G.TS_PTS_HI] * 4294967296;
    const ptsDec = g[G.TS_PTS_DEC_LO] + g[G.TS_PTS_DEC_HI] * 4294967296;
    const deltaSigned = (g[G.TS_PTS_DELTA] | 0);
    const rawPkts = u32(OFF.TS_PKTS, 12 * 6);
    const packets = [];
    for (let i = 0; i < 12; i++) {
      const flg = rawPkts[i * 6 + 2];
      packets.push({
        index: i, pid: rawPkts[i * 6], pidHex: "0x" + rawPkts[i * 6].toString(16).padStart(4, "0"),
        cc: rawPkts[i * 6 + 1], pusi: (flg & 1) !== 0, afc: (flg >> 1) & 3,
        payloadLen: rawPkts[i * 6 + 3], status: ["OK", "CC_DROP", "CC_DUP", "CRC_ERR"][rawPkts[i * 6 + 4]] || "OK",
      });
    }
    const rawPts = u32(OFF.TS_PTS, 12 * 4);
    const ptsSeries = [];
    for (let i = 0; i < 12; i++) {
      ptsSeries.push({
        pts: rawPts[i * 4] + rawPts[i * 4 + 1] * 4294967296,
        delta: (rawPts[i * 4 + 2] | 0), wrapped: rawPts[i * 4 + 3] !== 0,
      });
    }
    return {
      preset: g[G.TS_PRESET], pts, ptsDecoded: ptsDec, ptsStep: g[G.TS_PTS_STEP],
      ptsEncodeOk: g[G.TS_PTS_ENC_OK] !== 0, ptsDelta: deltaSigned, ptsRollovers: g[G.TS_PTS_WRAP_CNT],
      faultId: g[G.TS_FAULT], faultName: TS_FAULTS[g[G.TS_FAULT]] || "Clean",
      packetCount: g[G.TS_PKT_CNT], patCrc32: hex32(g[G.TS_PAT_CRC]), patCrcOk: g[G.TS_PAT_OK] !== 0,
      pmtCrc32: hex32(g[G.TS_PMT_CRC]), pmtCrcOk: g[G.TS_PMT_OK] !== 0,
      syncErrors: g[G.TS_SYNC_ERRS], lossEvents: g[G.TS_LOSS_EV], lostPackets: g[G.TS_LOST_PKTS],
      duplicatePackets: g[G.TS_DUP_PKTS], decodeErrors: g[G.TS_DECODE_ERRS], nullPackets: g[G.TS_NULL_PKTS],
      auditOk: g[G.TS_AUDIT_OK] !== 0, pkt0HeadHex: hexBytes(OFF.TS_WIRE, 12),
      packets, ptsSeries, evals: g[G.TS_EVALS],
    };
  }

  function readDashHls() {
    const g = gU32(); const f = gF32();
    return {
      profileId: g[G.A_PROFILE], profileName: ABR_PROFILES[g[G.A_PROFILE]] || ABR_PROFILES[0],
      step: g[G.A_STEP], convDir: g[G.A_CONV_DIR] === 0 ? "HLS -> DASH MPD-lite" : "DASH MPD-lite -> HLS",
      xxeInjected: g[G.A_XXE_INJ] !== 0, xxeBlocked: g[G.A_XXE_BLOCKED] !== 0,
      manifestParityOk: g[G.A_PARITY_OK] !== 0, convertedRungs: g[G.A_CONV_RUNGS],
      safetyFactor: +f[G.A_SAFETY].toFixed(2), bolaGammaP: +f[G.A_GAMMA_P].toFixed(2),
      currentRung: g[G.A_CUR_RUNG], currentKbps: g[G.A_CUR_KBPS], avgKbps: g[G.A_AVG_KBPS],
      ewmaFastMbps: +f[G.A_FAST_MBPS].toFixed(2), ewmaSlowMbps: +f[G.A_SLOW_MBPS].toFixed(2),
      estMbps: +f[G.A_EST_MBPS].toFixed(2), bufferSec: +f[G.A_BUF_S].toFixed(2),
      reasonId: g[G.A_REASON], reasonName: ABR_REASONS[g[G.A_REASON]] || "Hold",
      switches: g[G.A_SWITCHES], rebuffers: g[G.A_REBUFS], qoe: +f[G.A_QOE].toFixed(2),
      bolaTargetRung: g[G.A_BOLA_RUNG], tpCapRung: g[G.A_TPCAP_RUNG],
      bwTrace: f32(OFF.A_BW, 32), estTrace: f32(OFF.A_EST, 32), bufTrace: f32(OFF.A_BUF, 32),
      rungTrace: u32(OFF.A_RUNG, 32), reasonTrace: u32(OFF.A_REASON, 32), evals: g[G.A_EVALS],
    };
  }

  function readOscDmx() {
    const g = gU32(); const f = gF32();
    return {
      framing_only: g[G.O_FRAMING_ONLY] !== 0,
      disclaimer: FRAMING_DISCLAIMER,
      cid_redacted: g[G.O_CID_REDACTED] !== 0,
      source_redacted: true,
      preset: g[G.O_PRESET], cueId: g[G.O_CUE], cuePattern: OSC_CUES[g[G.O_CUE]] || OSC_CUES[0],
      xfade: +f[G.O_XFADE].toFixed(2), curveId: g[G.O_CURVE], curveName: XF_CURVES[g[G.O_CURVE]] || "EqualPower",
      prioA: g[G.O_PRIO_A], prioB: g[G.O_PRIO_B], seqA: g[G.O_SEQ_A], seqB: g[G.O_SEQ_B],
      oooInjected: g[G.O_OOO_INJ] !== 0, srcATerminated: g[G.O_TERM_A] !== 0,
      universe: g[G.O_UNIVERSE], masterDimmer: g[G.O_MASTER],
      matchedFixtures: g[G.O_MATCH_CNT], activeChannels: g[G.O_ACTIVE_CH],
      universeChecksumHex: hex32(g[G.O_CHECKSUM]),
      winningPriority: g[G.O_WIN_PRIO], winnerName: SACN_WINNERS[g[G.O_WINNER]] || "None",
      outcomeName: SACN_OUTCOMES[g[G.O_OUTCOME]] || "Accepted",
      artnetBytes: g[G.O_ART_LEN], sacnBytes: g[G.O_SACN_LEN],
      artnetHeadHex: hexBytes(OFF.O_ARTNET, 18), sacnHeadHex: hexBytes(OFF.O_SACN, 22),
      oscRouted: g[G.O_OSC_ROUTED],
      fixtureMatches: u32(OFF.O_MATCH, 16), dmxArb: u8(OFF.O_DMX_ARB, 64), evals: g[G.O_EVALS],
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const g = gU32(); const f = gF32();
    const mode = wasm.get_mode();
    return {
      ready: true, studio: "broadcast_show_studio", milestone: 64,
      mode, modeName: MODES[mode] || "isobmff",
      frame: g[G.FRAME], running: g[G.RUN] !== 0, time: +f[G.TIME].toFixed(3),
      hash: hex32(wasm.get_hash()), edges, reducedMotion,
      imports: importCount, exports: exportCount, wasmBytes,
      mcpCommands: g[G.MCP_CMDS], mcpCode: g[G.MCP_CODE],
      isobmff: readIsobmff(), mpeg_ts: readMpegTs(), dash_hls: readDashHls(), osc_dmx: readOscDmx(),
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

  function runAction(domain, act, arg) {
    if (!wasm) return null;
    if (domain === "isobmff") wasm.isobmff_action(act, arg || 0);
    else if (domain === "mpeg_ts") wasm.mpegts_action(act, arg || 0);
    else if (domain === "dash_hls") wasm.dashhls_action(act, arg || 0);
    else if (domain === "osc_dmx") wasm.oscdmx_action(act, arg || 0);
    syncDom(); render();
    return snapshot();
  }

  function dispatch(action, payload) {
    if (!wasm) return null;
    const g = gU32();
    if (action === "mode") wasm.set_mode(Number(payload) || 0);
    else if (action === "toggle_run") wasm.set_run(g[G.RUN] !== 0 ? 0 : 1);
    else if (action === "run") wasm.set_run(payload ? 1 : 0);
    else if (action === "step") wasm.step_studio(Number(payload) || 0.02);
    else if (action === "reset") wasm.init_studio(6400);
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "broadcast_show_studio", version: "1.0.0" }, capabilities: { tools: {} } };
    } else if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      result = { tools: TOOLS };
    } else if (method === "tools/call") {
      const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
      if (name === "get_state") { wasm.mcp_exec(6, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_mode") { const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase()); wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_param") { const pid = resolveParamId(a.id); const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value)); result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] }; }
      else if (name === "isobmff_action") { wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readIsobmff()) }] }; }
      else if (name === "mpegts_action") { wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readMpegTs()) }] }; }
      else if (name === "dashhls_action") { wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readDashHls()) }] }; }
      else if (name === "oscdmx_action") { wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readOscDmx()) }] }; }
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
    const g = gU32(); const f = gF32();
    const mode = wasm.get_mode();
    setText("b-hash", hex32(wasm.get_hash()));
    setText("btn-run", g[G.RUN] !== 0 ? "Pause" : "Play");
    setText("ctl-sub", `mode=${MODES[mode]}`);
    const titleEl = $("ctl-title");
    if (titleEl && titleEl.firstChild) titleEl.firstChild.nodeValue = `${MODE_TITLES[mode]} `;
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      const tab = $(`mode-${i}`); if (tab) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
      toggleClass(`grp-${i}`, "hidden", i !== mode);
    }

    const mp = readIsobmff(); const ts = readMpegTs(); const ab = readDashHls(); const oc = readOscDmx();
    setText("k0-v", `${mp.auditOk ? "OK" : mp.errorKind} · ${mp.boxCount} boxes · ${mp.wireBytes}B`);
    setText("k1-v", `${ts.auditOk ? "OK" : ts.faultName} · PTS=${ts.pts} · wraps=${ts.ptsRollovers}`);
    setText("k2-v", `R${ab.currentRung} ${ab.currentKbps}k · ${ab.reasonName} · XXE=${ab.xxeBlocked ? "BLOCK" : "OK"}`);
    setText("k3-v", `${oc.winnerName} (p${oc.winningPriority}) · framing_only=true`);

    // Mode 0
    setVal("ctl-m-preset", String(mp.preset));
    setVal("ctl-m-ts", String(mp.timescale));
    setVal("ctl-m-pts", String(mp.seekTargetPts)); setText("v-m-pts", `${mp.seekTargetPts} ticks`);
    setVal("ctl-m-seq", String(mp.fragSeq)); setText("v-m-seq", `#${mp.fragSeq}`);
    setText("btn-m-mdat", `mdat Mismatch: ${mp.mdatFault ? "INJECTED" : "OFF"}`);
    toggleClass("btn-m-mdat", "fault", mp.mdatFault);
    setText("btn-m-tfdt", `tfdt Fault: ${mp.tfdtFault ? "INJECTED" : "OFF"}`);

    // Mode 1
    setVal("ctl-ts-preset", String(ts.preset));
    setVal("ctl-ts-step", ts.ptsStep === 3600 ? "1" : ts.ptsStep === 9000 ? "2" : "0");
    setVal("ctl-ts-fault", String(ts.faultId));

    // Mode 2
    setVal("ctl-a-prof", String(ab.profileId));
    setVal("ctl-a-dir", String(g[G.A_CONV_DIR]));
    setVal("ctl-a-step", String(ab.step)); setText("v-a-step", `${ab.step} / 32`);
    setVal("ctl-a-safe", f[G.A_SAFETY].toFixed(2)); setText("v-a-safe", f[G.A_SAFETY].toFixed(2));
    setVal("ctl-a-gp", f[G.A_GAMMA_P].toFixed(1)); setText("v-a-gp", f[G.A_GAMMA_P].toFixed(2));
    setText("btn-a-xxe", `XXE <!DOCTYPE Guard: ${ab.xxeBlocked ? "BLOCKED" : "CLEAN"}`);
    toggleClass("btn-a-xxe", "fault", ab.xxeBlocked);

    // Mode 3
    setVal("ctl-o-preset", String(oc.preset));
    setVal("ctl-o-cue", String(oc.cueId));
    setVal("ctl-o-curve", String(oc.curveId));
    setVal("ctl-o-xf", f[G.O_XFADE].toFixed(2)); setText("v-o-xf", f[G.O_XFADE].toFixed(2));
    setVal("ctl-o-pa", String(oc.prioA)); setText("v-o-pa", String(oc.prioA));
    setVal("ctl-o-pb", String(oc.prioB)); setText("v-o-pb", String(oc.prioB));
    setVal("ctl-o-mst", String(oc.masterDimmer)); setText("v-o-mst", String(oc.masterDimmer));
    setText("btn-o-term", `Term Src A: ${oc.srcATerminated ? "ON (0x40)" : "OFF"}`);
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
    wasm.init_studio(6400);
    return { importCount, exportCount, wasmBytes, exports: exportsList.map((e) => e.name) };
  }

  const api = {
    snapshot, setMode, step, dispatch, setParam, runAction,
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

  function drawIsobmff() {
    const m = readIsobmff();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`ISOBMFF / CMAF (bm_mp4_isobmff)  ·  SEQ=#${m.fragSeq}  ·  ${m.timescale}Hz  ·  ${m.wireBytes} WIRE BYTES`, 16, 26);
    ctx.fillStyle = m.auditOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`audit=${m.auditOk ? "PASS" : `REJECT (${m.errorKind})`}  trun=${m.trunBytes}B  mdat=${m.mdatBytes}B  cov=${m.boxCoverageOk}  tfdt=${m.monotonicTfdtOk}  wire[0..15]=${m.wireHeadHex}`, 16, 44);

    // Left: Parsed ISOBMFF Box Tree
    const ty = 56, th = H - 84, lw = Math.floor((W - 40) * 0.50);
    panel(16, ty, lw, th, C.face, m.auditOk ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText(`PARSED BOX TREE (${m.boxCount} NODES · MAX DEPTH=${m.maxDepth})`, 28, ty + 18);
    m.boxes.slice(0, 16).forEach((bx, i) => {
      const y = ty + 35 + i * 21;
      const indent = bx.depth * 16;
      const isBad = bx.type === "mdat" && !m.trunMdatMatchOk;
      ctx.fillStyle = isBad ? "rgba(255,129,118,0.22)" : bx.container ? "#161b20" : "#111417";
      ctx.fillRect(28 + indent, y - 12, lw - 24 - indent, 17);
      ctx.strokeStyle = isBad ? C.fault : bx.container ? C.info : C.rule;
      ctx.strokeRect(28 + indent, y - 12, lw - 24 - indent, 17);
      ctx.fillStyle = isBad ? C.fault : bx.type === "trun" || bx.type === "mdat" ? C.signal : C.ink;
      ctx.fillText(`${bx.type}  off=${bx.offset}  size=${bx.size}B  pay=${bx.payloadSize}B${isBad ? "  !=TRUN!" : ""}`, 34 + indent, y);
    });

    // Right Top: Sample Timeline & PTS Seek Inspector
    const rx = 24 + lw, rw = W - rx - 16, rth = Math.floor(th * 0.56);
    panel(rx, ty, rw, rth, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`SAMPLE SEEK (target_pts=${m.seekTargetPts} · ${m.seekHit ? `HIT #${m.seekIndex} @ off=${m.seekOffset}B` : "OUT OF FRAGMENT"})`, rx + 12, ty + 18);
    m.samples.forEach((s, i) => {
      const y = ty + 36 + i * 22;
      const hit = m.seekHit && m.seekIndex === i;
      ctx.fillStyle = hit ? "rgba(255,113,61,0.24)" : "#121518";
      ctx.fillRect(rx + 12, y - 12, rw - 24, 18);
      ctx.strokeStyle = hit ? C.signal : s.isSync ? C.ok : C.rule;
      ctx.strokeRect(rx + 12, y - 12, rw - 24, 18);
      ctx.fillStyle = hit ? C.signal : C.sec;
      ctx.fillText(`#${i} dts=${s.dts} pts=${s.pts} dur=${s.duration} sz=${s.byteSize}B ${s.isSync ? "IDR" : "DEP"}`, rx + 18, y);
    });

    // Right Bottom: Fail-Closed Structural Audit Card
    const rby = ty + rth + 8, rbh = th - rth - 8;
    panel(rx, rby, rw, rbh, C.face, m.auditOk ? C.ok : C.fault);
    ctx.fillStyle = m.auditOk ? C.ok : C.fault;
    ctx.fillText(`VERIFY_MP4_BYTES AUDIT: ${m.auditOk ? "PASS (ALL INVARIANTS)" : `FAIL-CLOSED: ${m.errorKind}`}`, rx + 12, rby + 20);
    const checks = [
      ["box_coverage_ok", m.boxCoverageOk],
      ["structure_pairing_ok (ftyp+moov / moof+mdat)", m.structurePairingOk],
      ["monotonic_tfdt_ok", m.monotonicTfdtOk],
      ["trun_mdat_match_ok (" + m.trunBytes + "B vs " + m.mdatBytes + "B)", m.trunMdatMatchOk],
    ];
    checks.forEach(([label, ok], i) => {
      ctx.fillStyle = ok ? C.ok : C.fault;
      ctx.fillText(`[${ok ? "PASS" : "FAIL"}] ${label}`, rx + 12, rby + 42 + i * 20);
    });
  }

  function drawMpegTs() {
    const t = readMpegTs();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`MPEG-2 TS (bm_mpeg_ts)  ·  12×188B STREAM  ·  33-BIT PTS=${t.pts}  ·  Δ=${t.ptsDelta}`, 16, 26);
    ctx.fillStyle = t.auditOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`audit=${t.auditOk ? "CLEAN" : t.faultName}  PAT_CRC=${t.patCrc32}(${t.patCrcOk ? "OK" : "BAD"})  PMT_CRC=${t.pmtCrc32}(${t.pmtCrcOk ? "OK" : "BAD"})  loss=${t.lostPackets}  dup=${t.duplicatePackets}`, 16, 44);

    // Top: 12-Packet 188B Transport Stream Strip
    const ty = 56, th = Math.floor((H - 126) * 0.48);
    panel(16, ty, W - 32, th, C.face, t.auditOk ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText(`188-BYTE TRANSPORT PACKETS (0x47 SYNC · PAT 0x0000 · PMT 0x1000 · VIDEO 0x0100 · AUDIO 0x0101 · NULL 0x1FFF)`, 28, ty + 18);
    const pw = (W - 60) / 12;
    t.packets.forEach((pk, i) => {
      const x = 28 + i * pw, y = ty + 30, bh = th - 46;
      const isBad = pk.status !== "OK";
      const col = isBad ? C.fault : pk.pid === 0 ? C.info : pk.pid === 0x1000 ? C.warn : pk.pid === 0x0100 ? C.signal : pk.pid === 0x1fff ? C.muted : C.ok;
      ctx.fillStyle = isBad ? "rgba(255,129,118,0.22)" : "#12161a";
      ctx.fillRect(x + 2, y, pw - 5, bh);
      ctx.strokeStyle = col;
      ctx.strokeRect(x + 2, y, pw - 5, bh);
      ctx.fillStyle = col;
      ctx.fillText(`#${i}`, x + 6, y + 15);
      ctx.fillStyle = C.ink;
      ctx.fillText(pk.pidHex, x + 6, y + 32);
      ctx.fillStyle = C.sec;
      ctx.fillText(`CC:${pk.cc}`, x + 6, y + 48);
      ctx.fillText(pk.pusi ? "PUSI" : "CONT", x + 6, y + 64);
      ctx.fillStyle = isBad ? C.fault : C.ok;
      ctx.fillText(pk.status, x + 6, y + 82);
    });

    // Bottom Left: 33-Bit PTS Rollover Trajectory (2^33 - 1 -> 0)
    const by = ty + th + 8, bh = H - by - 26, lw = Math.floor((W - 40) * 0.56);
    panel(16, by, lw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`33-BIT PTS TRAJECTORY ACROSS 2^33 - 1 (8589934591 → 0) · ROLLOVERS=${t.ptsRollovers}`, 28, by + 18);
    const gx = 30, gy = by + 28, gw = lw - 28, gh = bh - 44;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    const MAX33 = 8589934591;
    t.ptsSeries.forEach((pt, i) => {
      const px = gx + (i / 11) * (gw - 16) + 8;
      const norm = pt.pts / MAX33;
      const py = gy + gh - 8 - norm * (gh - 20);
      ctx.fillStyle = pt.wrapped ? C.warn : C.signal;
      ctx.fillRect(px - 4, py - 4, 8, 8);
      if (pt.wrapped) {
        ctx.fillStyle = C.warn;
        ctx.fillText("WRAP→0", px - 18, gy + 16);
      }
    });
    ctx.fillStyle = C.sec;
    ctx.fillText(`pts_wire_roundtrip=${t.ptsEncodeOk ? "PASS" : "FAIL"}  decoded=${t.ptsDecoded}  wrap_safe_delta=+${t.ptsDelta}`, gx, by + bh - 8);

    // Bottom Right: Stream Audit Summary
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, t.auditOk ? C.ok : C.fault);
    ctx.fillStyle = C.info; ctx.fillText("TS STREAM AUDIT & CRC-32 RECEIPT", rx + 12, by + 18);
    const rows = [
      `PAT CRC-32 (0x04C11DB7): ${t.patCrc32} [${t.patCrcOk ? "PASS" : "FAIL"}]`,
      `PMT CRC-32 (0x04C11DB7): ${t.pmtCrc32} [${t.pmtCrcOk ? "PASS" : "FAIL"}]`,
      `sync_errors=${t.syncErrors}  decode_errors=${t.decodeErrors}`,
      `loss_events=${t.lossEvents}  lost_packets=${t.lostPackets}`,
      `duplicate_packets=${t.duplicatePackets}  null_packets=${t.nullPackets}`,
      `pkt0[0..11]=${t.pkt0HeadHex}`,
    ];
    rows.forEach((ln, i) => {
      ctx.fillStyle = ln.includes("FAIL") || (i === 3 && t.lostPackets > 0) || (i === 4 && t.duplicatePackets > 0) ? C.fault : C.sec;
      ctx.fillText(ln, rx + 12, by + 38 + i * 20);
    });
  }

  function drawDashHls() {
    const a = readDashHls();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`HLS / DASH ABR (bm_dash_hls)  ·  ${a.profileName.toUpperCase()}  ·  RUNG ${a.currentRung} (${a.currentKbps} kbps)  ·  ${a.reasonName}`, 16, 26);
    ctx.fillStyle = a.xxeBlocked ? C.fault : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`ewma_est=${a.estMbps}M (fast=${a.ewmaFastMbps}M slow=${a.ewmaSlowMbps}M)  buf=${a.bufferSec}s  sw=${a.switches}  reb=${a.rebuffers}  QoE=${a.qoe}  XXE=${a.xxeBlocked ? "XmlUnsafeDoctype BLOCKED" : "SAFE"}`, 16, 44);

    // Top: Bandwidth / Harmonic EWMA / Selected Bitrate Ladder Plot
    const ty = 56, th = Math.floor((H - 126) * 0.54);
    panel(16, ty, W - 32, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`BOLA + DUAL-WINDOW HARMONIC EWMA (gray=true BW, cyan=EWMA est, orange=selected rung bitrate, step=${a.step}/32)`, 28, ty + 18);
    const gx = 32, gy = ty + 28, gw = W - 64, gh = th - 40;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    const maxM = 10.5;
    const plotLine = (vals, col, lw2) => {
      ctx.strokeStyle = col; ctx.lineWidth = lw2; ctx.beginPath();
      vals.forEach((v, i) => {
        const px = gx + (i / 31) * gw, py = gy + gh - (Math.min(maxM, v) / maxM) * (gh - 8);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke(); ctx.lineWidth = 1;
    };
    plotLine(a.bwTrace, "#687175", 1.5);
    plotLine(a.estTrace, C.info, 2);
    plotLine(a.rungTrace.map((r) => ABR_RUNGS[r] / 1000), C.signal, 2.5);
    const curX = gx + ((a.step - 1) / 31) * gw;
    ctx.strokeStyle = C.warn; ctx.beginPath(); ctx.moveTo(curX, gy); ctx.lineTo(curX, gy + gh); ctx.stroke();

    // Bottom Left: Buffer Level & Panic Threshold
    const by = ty + th + 8, bh = H - by - 26, lw = Math.floor((W - 40) * 0.50);
    panel(16, by, lw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`PLAYBACK BUFFER (s) · PANIC THRESHOLD = 3.0s · BOLA=${a.bolaTargetRung} TPCAP=${a.tpCapRung}`, 28, by + 18);
    const bx = 28, bgy = by + 28, bgw = lw - 24, bgh = bh - 40;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(bx, bgy, bgw, bgh);
    const yPanic = bgy + bgh - (3.0 / 32.0) * (bgh - 6);
    ctx.strokeStyle = C.fault; ctx.beginPath(); ctx.moveTo(bx, yPanic); ctx.lineTo(bx + bgw, yPanic); ctx.stroke();
    ctx.strokeStyle = C.ok; ctx.lineWidth = 2; ctx.beginPath();
    a.bufTrace.forEach((v, i) => {
      const px = bx + (i / 31) * bgw, py = bgy + bgh - (Math.min(32, v) / 32) * (bgh - 6);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke(); ctx.lineWidth = 1;

    // Bottom Right: HLS <-> DASH MPD-lite Conversion & <!DOCTYPE XXE Guard
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, a.xxeBlocked ? C.fault : C.ok);
    ctx.fillStyle = C.info; ctx.fillText(`MANIFEST BRIDGE (${a.convDir}) & XXE GUARD`, rx + 12, by + 18);
    const lines = [
      `ladder_rungs  : [400k, 1200k, 2800k, 5000k, 8500k] (${a.convertedRungs} rungs)`,
      `manifest_mode : ${a.convDir}`,
      `parity_check  : ${a.manifestParityOk ? "PASS (5/5 rungs exact)" : "REJECTED (XXE blocked)"}`,
      `xml_input     : ${a.xxeInjected ? "<!DOCTYPE mpd [<!ENTITY xxe ...>]>" : "<MPD type=\"static\" minBufferTime=\"PT2S\">"}`,
      `xxe_guard     : ${a.xxeBlocked ? "ERR: XmlUnsafeDoctype (FAIL-CLOSED)" : "OK (no DOCTYPE/ENTITY)"}`,
      `session_avg   : ${a.avgKbps} kbps · switches=${a.switches} · rebufs=${a.rebuffers}`,
    ];
    lines.forEach((ln, i) => {
      ctx.fillStyle = ln.includes("XmlUnsafeDoctype") || ln.includes("<!DOCTYPE") ? C.fault : ln.includes("PASS") ? C.ok : C.sec;
      ctx.fillText(ln, rx + 12, by + 38 + i * 19);
    });
  }

  function drawOscDmx() {
    const o = readOscDmx();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`OSC / DMX512 / ART-NET 4 / sACN (bm_osc_dmx)  ·  ${o.cuePattern}  ·  WINNER: ${o.winnerName.toUpperCase()} (P=${o.winningPriority})`, 16, 26);
    ctx.fillStyle = C.warn; ctx.font = MONO_SM;
    ctx.fillText(`FRAMING-ONLY / CALLER TRANSPORT · "framing_only":${o.framing_only} · "cid_redacted":${o.cid_redacted} · "source_redacted":true · outcome=${o.outcomeName}`, 16, 44);

    // Top: 16 Fixtures DMX512 Universe RGB+Dimmer Grid (64 channels)
    const ty = 56, th = Math.floor((H - 126) * 0.52);
    panel(16, ty, W - 32, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`DMX512 UNIVERSE #${o.universe} · 16 RGBD FIXTURES (64 CH · curve=${o.curveName} · xfade=${o.xfade} · matched=${o.matchedFixtures}/16 · checksum=${o.universeChecksumHex})`, 28, ty + 18);
    const fw = (W - 60) / 16;
    for (let i = 0; i < 16; i++) {
      const dim = o.dmxArb[i * 4], r = o.dmxArb[i * 4 + 1], g = o.dmxArb[i * 4 + 2], b = o.dmxArb[i * 4 + 3];
      const matched = o.fixtureMatches[i] !== 0;
      const x = 28 + i * fw, y = ty + 30, bh = th - 58;
      const fillH = Math.max(4, (dim / 255) * bh);
      ctx.fillStyle = "#121518"; ctx.fillRect(x + 2, y, fw - 5, bh);
      ctx.fillStyle = `rgb(${Math.round((r * dim) / 255)},${Math.round((g * dim) / 255)},${Math.round((b * dim) / 255)})`;
      ctx.fillRect(x + 2, y + bh - fillH, fw - 5, fillH);
      ctx.strokeStyle = matched ? C.signal : C.rule;
      ctx.strokeRect(x + 2, y, fw - 5, bh);
      ctx.fillStyle = matched ? C.ink : C.muted;
      ctx.fillText(`F${i + 1}`, x + 5, y + bh + 13);
    }

    // Bottom Left: Dual-Source sACN Priority & Sequence Arbiter
    const by = ty + th + 8, bh = H - by - 26, lw = Math.floor((W - 40) * 0.48);
    panel(16, by, lw, bh, C.face, o.outcomeName !== "Accepted" ? C.warn : C.rule);
    ctx.fillStyle = C.info; ctx.fillText("ANSI E1.31 sACN PRIORITY & SEQUENCE ARBITER", 28, by + 18);
    const aLines = [
      `Source A (Console) : prio=${o.prioA} seq=${o.seqA} ${o.srcATerminated ? "[TERMINATED 0x40]" : "[ACTIVE]"} [CID REDACTED]`,
      `Source B (Backup)  : prio=${o.prioB} seq=${o.seqB} [ACTIVE] [CID REDACTED]`,
      `Arbitration Winner : ${o.winnerName} (winning_priority=${o.winningPriority})`,
      `Ingest Outcome     : ${o.outcomeName}${o.oooInjected ? " (E1.31 §6.7.2 delta in -19..0)" : ""}`,
      `Active Channels    : ${o.activeChannels} / 64 · master=${o.masterDimmer} · osc_routed=${o.oscRouted}`,
    ];
    aLines.forEach((ln, i) => {
      ctx.fillStyle = ln.includes("TERMINATED") || ln.includes("DroppedOutOfOrder") ? C.fault : ln.includes("Winner") ? C.ok : C.sec;
      ctx.fillText(ln, 28, by + 38 + i * 20);
    });

    // Bottom Right: Art-Net 4 & sACN Wire Framing Inspector (Redacted)
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, C.warn);
    ctx.fillStyle = C.warn; ctx.fillText(`WIRE FRAMING INSPECTOR ("framing_only":true · REDACTED)`, rx + 12, by + 18);
    const wLines = [
      `Art-Net 4 (${o.artnetBytes}B) : OpOutput 0x5000 · ProtVer 14 · Univ ${o.universe}`,
      `  hdr[0..17]: ${o.artnetHeadHex}`,
      `sACN E1.31 (${o.sacnBytes}B): Preamble 0x0010 · ASC-E1.17 · StartCode 0x00`,
      `  hdr[0..21]: ${o.sacnHeadHex}`,
      `Snapshot JSON : {"framing_only":true,"cid_redacted":true,"source_redacted":true}`,
    ];
    wLines.forEach((ln, i) => {
      ctx.fillStyle = i === 4 ? C.ok : C.sec;
      ctx.fillText(ln, rx + 12, by + 38 + i * 20);
    });
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawIsobmff();
    else if (mode === 1) drawMpegTs();
    else if (mode === 2) drawDashHls();
    else drawOscDmx();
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

    // Mode 0
    bindSel("ctl-m-preset", "mp4_preset"); bindSel("ctl-m-ts", "mp4_timescale");
    bind("ctl-m-pts", "mp4_seek_pts"); bind("ctl-m-seq", "mp4_frag_seq");
    $("btn-m-mdat").addEventListener("click", () => runAction("isobmff", 1, 0));
    $("btn-m-next").addEventListener("click", () => runAction("isobmff", 2, 0));
    $("btn-m-prev").addEventListener("click", () => runAction("isobmff", 3, 0));
    $("btn-m-frag").addEventListener("click", () => runAction("isobmff", 4, 0));
    $("btn-m-tfdt").addEventListener("click", () => runAction("isobmff", 5, 0));
    $("btn-m-clean").addEventListener("click", () => runAction("isobmff", 6, 0));

    // Mode 1
    bindSel("ctl-ts-preset", "ts_preset"); bindSel("ctl-ts-step", "ts_pts_step"); bindSel("ctl-ts-fault", "ts_fault");
    $("btn-ts-step").addEventListener("click", () => runAction("mpeg_ts", 1, 0));
    $("btn-ts-brink").addEventListener("click", () => runAction("mpeg_ts", 2, 0));
    $("btn-ts-drop").addEventListener("click", () => runAction("mpeg_ts", 3, 0));
    $("btn-ts-dup").addEventListener("click", () => runAction("mpeg_ts", 4, 0));
    $("btn-ts-crc").addEventListener("click", () => runAction("mpeg_ts", 5, 0));
    $("btn-ts-clean").addEventListener("click", () => runAction("mpeg_ts", 6, 0));

    // Mode 2
    bindSel("ctl-a-prof", "abr_profile"); bindSel("ctl-a-dir", "abr_conv_dir");
    bind("ctl-a-step", "abr_step"); bind("ctl-a-safe", "abr_safety"); bind("ctl-a-gp", "abr_gamma_p");
    $("btn-a-step").addEventListener("click", () => runAction("dash_hls", 1, 0));
    $("btn-a-prof").addEventListener("click", () => runAction("dash_hls", 2, 0));
    $("btn-a-conv").addEventListener("click", () => runAction("dash_hls", 3, 0));
    $("btn-a-xxe").addEventListener("click", () => runAction("dash_hls", 4, 0));
    $("btn-a-dip").addEventListener("click", () => runAction("dash_hls", 5, 0));
    $("btn-a-rst").addEventListener("click", () => runAction("dash_hls", 6, 0));

    // Mode 3
    bindSel("ctl-o-preset", "osc_preset"); bindSel("ctl-o-cue", "osc_cue"); bindSel("ctl-o-curve", "osc_curve");
    bind("ctl-o-xf", "osc_xfade"); bind("ctl-o-pa", "osc_prio_a"); bind("ctl-o-pb", "osc_prio_b"); bind("ctl-o-mst", "osc_master");
    $("btn-o-cue").addEventListener("click", () => runAction("osc_dmx", 1, 0));
    $("btn-o-xf").addEventListener("click", () => runAction("osc_dmx", 2, 0));
    $("btn-o-arb").addEventListener("click", () => runAction("osc_dmx", 3, 0));
    $("btn-o-ooo").addEventListener("click", () => runAction("osc_dmx", 4, 0));
    $("btn-o-term").addEventListener("click", () => runAction("osc_dmx", 5, 0));
    $("btn-o-blk").addEventListener("click", () => runAction("osc_dmx", 6, 0));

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
      if ((gU32()[G.FRAME] % 6) === 0) syncDom();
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
      const resp = await fetch("broadcast_show_studio.wasm");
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
      if (out) out.textContent = JSON.stringify({ ready: true, protocolVersion: "2024-11-05", studio: "broadcast_show_studio", tools: TOOLS.map((x) => x.name) }, null, 2);
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) { el.style.display = "block"; el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`; }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
