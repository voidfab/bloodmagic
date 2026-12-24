(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["shadow", "emblem", "doc", "seq"];
  const MODE_TITLES = ["Shadow Cascade Controls", "SDF Emblem Controls", "Rich Block Controls", "Sequencer & Arp Controls"];
  const EMBLEM_PRESETS = ["Hex Core", "Twin Blade", "Orbital Ring"];
  const DOC_PRESETS = ["Tech Spec", "Release Notes", "XSS Audit"];
  const BLK_NAMES = ["H1", "P", "TASK", "CODE", "QUOTE", "LIST"];
  const MARK_NAMES = ["", "Bold", "Italic", "Code"];
  const ARP_NAMES = ["Up", "Down", "PingPong", "Random"];
  const CHORD_NAMES = ["Min9", "Maj7", "Sus4", "Dim7"];
  const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

  const PARAM_IDS = {
    sh_lambda: 0, lambda: 0,
    sh_near: 1, near: 1,
    sh_far: 2, far: 2,
    sh_res: 3, map_res: 3,
    sh_light_sz: 4, light_size: 4,
    sh_blocker: 5, blocker: 5,
    sh_recv: 6, receiver: 6,
    sh_bias: 7, bias: 7,
    sh_var: 8, variance: 8,
    sh_lbr: 9, lbr: 9,
    sh_azim: 10, azimuth: 10,
    sh_rot: 11, rot: 11,
    sdf_preset: 12, emblem: 12,
    sdf_outline: 13, outline: 13,
    sdf_bevel: 14, bevel: 14,
    sdf_glow: 15, glow: 15,
    sdf_contour: 16, contour: 16,
    sdf_angle: 17, sheen_angle: 17,
    sdf_power: 18, sheen_power: 18,
    sdf_round: 19, round: 19,
    doc_preset: 20,
    seq_bpm: 21, bpm: 21,
    seq_swing: 22, swing: 22,
    seq_gate: 23, gate: 23,
    seq_arp_en: 24, arp: 24,
    seq_pattern: 25, pattern: 25,
    seq_oct: 26, octaves: 26,
    seq_chord: 27, chord: 27,
    seq_play: 28, play: 28,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    SH_LAMBDA: 4, SH_NEAR: 5, SH_FAR: 6, SH_RES: 7, SH_LIGHT_SZ: 8,
    SH_BLOCKER: 9, SH_RECV: 10, SH_BIAS: 11, SH_VAR: 12, SH_LBR: 13,
    SH_AZIM: 14, SH_PENUMBRA: 15, SH_PCF: 16, SH_PCSS: 17, SH_VSM: 18,
    SH_BLOCKERS: 19, SH_ROT_EN: 20, SH_TEXEL0: 21,
    SDF_PRESET: 22, SDF_OUTLINE: 23, SDF_BEVEL: 24, SDF_GLOW: 25,
    SDF_CONTOUR: 26, SDF_SHEEN_ANG: 27, SDF_SHEEN_PWR: 28, SDF_INSIDE: 29,
    SDF_EDGE: 30, SDF_PEAK: 31, SDF_CONTOUR_CNT: 32, SDF_ROUND: 33,
    DOC_PRESET: 34, DOC_SEL: 35, DOC_BLKS: 36, DOC_MARKS: 37,
    DOC_CHECKED: 38, DOC_TASKS: 39, DOC_MD_BYTES: 40, DOC_HTML_BYTES: 41,
    DOC_ESCAPED: 42, DOC_WORDS: 43,
    SEQ_PLAY: 44, SEQ_BPM: 45, SEQ_SWING: 46, SEQ_GATE: 47,
    SEQ_ARP_EN: 48, SEQ_ARP_PAT: 49, SEQ_OCT: 50, SEQ_CHORD: 51,
    SEQ_STEP: 52, SEQ_ARP_IDX: 53, SEQ_ARP_LEN: 54, SEQ_ON_CNT: 55,
    SEQ_OFF_CNT: 56, SEQ_LAST_NOTE: 57, SEQ_LAST_VEL: 58, SEQ_LAST_HZ: 59,
    MCP_CMDS: 60, MCP_CODE: 61, MCP_OP: 62, CLICKS: 63,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic simulation snapshot across all 4 engines.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch studio tab (shadow|emblem|doc|seq or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set a studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "doc_toggle_check", description: "Toggle a checklist task block.", inputSchema: { type: "object", properties: { block: { type: "number" } }, required: ["block"] } },
    { name: "doc_toggle_mark", description: "Toggle Bold(1)/Italic(2)/Code(3) mark on a block.", inputSchema: { type: "object", properties: { block: { type: "number" }, kind: { type: "number" } }, required: ["block", "kind"] } },
    { name: "doc_add_block", description: "Append a structured block (0..5).", inputSchema: { type: "object", properties: { type: { type: "number" } } } },
    { name: "seq_toggle_step", description: "Toggle active flag on step 0..15.", inputSchema: { type: "object", properties: { step: { type: "number" } }, required: ["step"] } },
    { name: "seq_trigger", description: "Trigger one sequencer/arpeggiator step immediately.", inputSchema: { type: "object", properties: {} } },
    { name: "step", description: "Advance simulation by dt seconds.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
    { name: "reset", description: "Reset simulation to seed defaults.", inputSchema: { type: "object", properties: {} } },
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
  let audioCtx = null;
  let audioOn = false;
  let lastPlayedOnCount = 0;

  function hexHash(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
  function midiName(n) { const v = Math.max(0, Math.min(127, n | 0)); return NOTE_NAMES[v % 12] + (Math.floor(v / 12) - 1); }
  function escHtml(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 64); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function playNote(hz, vel, durS) {
    if (!audioOn || !audioCtx || typeof window === "undefined") return;
    try {
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(Math.max(40, Math.min(4000, hz)), now);
      const peak = Math.max(0.01, Math.min(0.22, (vel / 127) * 0.18));
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.06, Math.min(0.45, durS)));
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + Math.max(0.08, Math.min(0.48, durS + 0.02)));
    } catch (_) { /* ignore audio errors in headless environments */ }
  }

  function unlockAudio(enable) {
    if (typeof window === "undefined") return false;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { audioOn = false; return false; }
    if (enable) {
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended" && audioCtx.resume) audioCtx.resume();
      audioOn = true;
    } else {
      audioOn = false;
    }
    setText("btn-audio", audioOn ? "Audio: On" : "Audio: Off");
    toggleClass("btn-audio", "active", audioOn);
    return audioOn;
  }

  function readShadow() {
    const t = tel();
    const sp = new Float32Array(memory.buffer, wasm.get_sh_splits_ptr(), 16);
    const pr = new Float32Array(memory.buffer, wasm.get_sh_prof_ptr(), 128);
    const tp = new Float32Array(memory.buffer, wasm.get_sh_taps_ptr(), 64);
    const cascades = [];
    for (let i = 0; i < 4; i++) {
      const o = i * 4;
      cascades.push({ index: i, near: +sp[o].toFixed(2), far: +sp[o + 1].toFixed(2), ortho: +sp[o + 2].toFixed(2), texel: +sp[o + 3].toFixed(4) });
    }
    const profile = [];
    for (let i = 0; i < 32; i++) {
      const o = i * 4;
      profile.push({ dist: +pr[o].toFixed(2), pcf: +pr[o + 1].toFixed(3), pcss: +pr[o + 2].toFixed(3), vsm: +pr[o + 3].toFixed(3) });
    }
    const taps = [];
    for (let i = 0; i < 16; i++) {
      const o = i * 4;
      taps.push({ x: tp[o], y: tp[o + 1], depth: +tp[o + 2].toFixed(2), lit: tp[o + 3] > 0.5 });
    }
    return {
      lambda: +t[TEL.SH_LAMBDA].toFixed(2),
      near: +t[TEL.SH_NEAR].toFixed(2),
      far: +t[TEL.SH_FAR].toFixed(1),
      mapRes: Math.round(t[TEL.SH_RES]),
      lightSize: +t[TEL.SH_LIGHT_SZ].toFixed(2),
      blocker: +t[TEL.SH_BLOCKER].toFixed(2),
      receiver: +t[TEL.SH_RECV].toFixed(2),
      bias: +t[TEL.SH_BIAS].toFixed(4),
      variance: +t[TEL.SH_VAR].toFixed(3),
      lbr: +t[TEL.SH_LBR].toFixed(2),
      azimuth: +t[TEL.SH_AZIM].toFixed(1),
      rotatePoisson: t[TEL.SH_ROT_EN] > 0.5,
      penumbra: +t[TEL.SH_PENUMBRA].toFixed(3),
      pcf: +t[TEL.SH_PCF].toFixed(3),
      pcss: +t[TEL.SH_PCSS].toFixed(3),
      vsmChebyshev: +t[TEL.SH_VSM].toFixed(3),
      blockerCount: Math.round(t[TEL.SH_BLOCKERS]),
      texel0: +t[TEL.SH_TEXEL0].toFixed(4),
      cascades, profile, taps,
    };
  }

  function readEmblem() {
    const t = tel();
    const g = new Float32Array(memory.buffer, wasm.get_sdf_grid_ptr(), 24 * 24 * 4);
    const preset = Math.round(t[TEL.SDF_PRESET]);
    return {
      preset,
      presetName: EMBLEM_PRESETS[preset] || "Hex Core",
      outline: +t[TEL.SDF_OUTLINE].toFixed(3),
      bevel: +t[TEL.SDF_BEVEL].toFixed(2),
      glow: +t[TEL.SDF_GLOW].toFixed(2),
      contourFreq: +t[TEL.SDF_CONTOUR].toFixed(1),
      sheenAngle: +t[TEL.SDF_SHEEN_ANG].toFixed(1),
      sheenPower: +t[TEL.SDF_SHEEN_PWR].toFixed(1),
      round: +t[TEL.SDF_ROUND].toFixed(2),
      insideCells: Math.round(t[TEL.SDF_INSIDE]),
      edgeCells: Math.round(t[TEL.SDF_EDGE]),
      peakSheen: +t[TEL.SDF_PEAK].toFixed(3),
      contourCells: Math.round(t[TEL.SDF_CONTOUR_CNT]),
      grid: g,
    };
  }

  function readDoc() {
    const stats = new Uint32Array(memory.buffer, wasm.get_doc_stats_ptr(), 16);
    const nb = stats[0];
    const nm = stats[1];
    const blkBuf = new Uint32Array(memory.buffer, wasm.get_doc_blocks_ptr(), nb * 4);
    const mkBuf = new Uint32Array(memory.buffer, wasm.get_doc_marks_ptr(), nm * 4);
    const txtBytes = new Uint8Array(memory.buffer, wasm.get_doc_text_ptr(), 1024);
    const dec = new TextDecoder();
    const marks = [];
    for (let i = 0; i < nm; i++) {
      const o = i * 4;
      marks.push({ block: mkBuf[o], start: mkBuf[o + 1], end: mkBuf[o + 2], kind: mkBuf[o + 3], kindName: MARK_NAMES[mkBuf[o + 3]] || "?" });
    }
    const blocks = [];
    const mdLines = [];
    const htmlLines = [];
    for (let i = 0; i < nb; i++) {
      const o = i * 4;
      const type = blkBuf[o], flag = blkBuf[o + 1], off = blkBuf[o + 2], len = blkBuf[o + 3];
      const text = dec.decode(txtBytes.subarray(off, off + len));
      const bMarks = marks.filter((m) => m.block === i);
      blocks.push({ index: i, type, typeName: BLK_NAMES[type] || "P", flag, checked: type === 2 && flag !== 0, text, marks: bMarks });
      const safe = escHtml(text);
      if (type === 0) { mdLines.push(`# ${text}`); htmlLines.push(`<h1>${safe}</h1>`); }
      else if (type === 1) { mdLines.push(text); htmlLines.push(`<p>${safe}</p>`); }
      else if (type === 2) { mdLines.push(`- [${flag ? "x" : " "}] ${text}`); htmlLines.push(`<li class="${flag ? "done" : "todo"}"><input type="checkbox"${flag ? " checked" : ""}>${safe}</li>`); }
      else if (type === 3) { mdLines.push("```\n" + text + "\n```"); htmlLines.push(`<pre><code>${safe}</code></pre>`); }
      else if (type === 4) { mdLines.push(`> ${text}`); htmlLines.push(`<blockquote>${safe}</blockquote>`); }
      else { mdLines.push(`- ${text}`); htmlLines.push(`<li>${safe}</li>`); }
    }
    const preset = Math.round(tel()[TEL.DOC_PRESET]);
    return {
      preset, presetName: DOC_PRESETS[preset] || "Tech Spec",
      blockCount: nb, markCount: nm, checkedCount: stats[2], taskCount: stats[3],
      mdBytes: stats[4], htmlBytes: stats[5], escapedChars: stats[6], wordCount: stats[7],
      boldCount: stats[10], italicCount: stats[11], inlineCodeCount: stats[12],
      blocks, marks, mdPreview: mdLines, htmlPreview: htmlLines,
    };
  }

  function readSeq() {
    const meta = new Uint32Array(memory.buffer, wasm.get_seq_meta_ptr(), 16);
    const stBuf = new Uint32Array(memory.buffer, wasm.get_seq_steps_ptr(), 64);
    const arBuf = new Uint32Array(memory.buffer, wasm.get_seq_arp_ptr(), 64);
    const evCnt = meta[4];
    const evBuf = new Uint32Array(memory.buffer, wasm.get_seq_events_ptr(), evCnt * 4);
    const steps = [];
    for (let i = 0; i < 16; i++) {
      const o = i * 4;
      steps.push({ index: i, active: stBuf[o] !== 0, note: stBuf[o + 1], noteName: midiName(stBuf[o + 1]), vel: stBuf[o + 2], gate: stBuf[o + 3] });
    }
    const arpLen = meta[2];
    const arp = [];
    for (let i = 0; i < arpLen; i++) {
      const o = i * 4;
      arp.push({ index: i, note: arBuf[o], noteName: midiName(arBuf[o]), oct: arBuf[o + 1], chordIdx: arBuf[o + 2] });
    }
    const events = [];
    for (let i = 0; i < evCnt; i++) {
      const o = i * 4;
      events.push({ kind: evBuf[o] === 1 ? "ON" : "OFF", note: evBuf[o + 1], noteName: midiName(evBuf[o + 1]), vel: evBuf[o + 2], step: evBuf[o + 3] });
    }
    const chord = Math.round(tel()[TEL.SEQ_CHORD]);
    return {
      playing: meta[10] !== 0,
      bpm: +(meta[12] / 10).toFixed(1),
      swing: meta[13],
      gate: meta[14],
      octaves: meta[15],
      arpEnabled: tel()[TEL.SEQ_ARP_EN] > 0.5,
      pattern: meta[11],
      patternName: ARP_NAMES[meta[11]] || "PingPong",
      chord, chordName: CHORD_NAMES[chord] || "Min9",
      curStep: meta[0], arpIdx: meta[1], arpLen, arpDir: meta[3],
      eventCount: evCnt, notesOn: meta[5], notesOff: meta[6],
      lastNote: meta[7], lastNoteName: midiName(meta[7]), lastVel: meta[8], lastHz: +(meta[9] / 10).toFixed(1),
      steps, arp, events,
    };
  }

  function buildSnapshot() {
    const t = tel();
    const mode = wasm.get_mode();
    const emb = readEmblem();
    return {
      studio: "shadow_midi_studio",
      wasmBytes, imports: importCount, exports: exportCount,
      hash: hexHash(wasm.get_hash()),
      mode, modeName: MODES[mode],
      running: t[TEL.RUN] > 0.5,
      frame: Math.round(t[TEL.FRAME]),
      time: +t[TEL.TIME].toFixed(3),
      shadow: readShadow(),
      emblem: {
        preset: emb.preset, presetName: emb.presetName, outline: emb.outline, bevel: emb.bevel,
        glow: emb.glow, contourFreq: emb.contourFreq, sheenAngle: emb.sheenAngle, sheenPower: emb.sheenPower,
        round: emb.round, insideCells: emb.insideCells, edgeCells: emb.edgeCells, peakSheen: emb.peakSheen, contourCells: emb.contourCells,
      },
      doc: readDoc(),
      seq: readSeq(),
      mcp: { cmds: Math.round(t[TEL.MCP_CMDS]), lastCode: Math.round(t[TEL.MCP_CODE]), lastOp: Math.round(t[TEL.MCP_OP]) },
    };
  }

  function resolveParamId(key) {
    if (typeof key === "number" && Number.isFinite(key)) return key | 0;
    const s = String(key || "").trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(PARAM_IDS, s) ? PARAM_IDS[s] : -1;
  }
  function resolveMode(m) {
    if (typeof m === "number" && Number.isFinite(m)) return m >= 0 && m <= 3 ? m | 0 : -1;
    const s = String(m || "").trim().toLowerCase();
    const idx = MODES.indexOf(s);
    if (idx >= 0) return idx;
    const num = Number(s);
    return Number.isInteger(num) && num >= 0 && num <= 3 ? num : -1;
  }

  function writeMcpBuf(text) {
    const enc = new TextEncoder().encode(String(text || ""));
    const n = Math.min(enc.length, 1024);
    const dst = new Uint8Array(memory.buffer, wasm.get_mcp_buf_ptr(), 1024);
    dst.set(enc.subarray(0, n));
    return n;
  }

  function handleMcp(input) {
    let req;
    const raw = typeof input === "string" ? input : JSON.stringify(input || {});
    try { req = typeof input === "string" ? JSON.parse(input) : input; }
    catch (_) {
      const code = wasm.mcp_parse_buf(writeMcpBuf(raw));
      syncDom();
      return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error", wasmCode: code } };
    }
    const id = req && req.id !== undefined ? req.id : null;
    const method = req && typeof req.method === "string" ? req.method : "";
    const wasmCode = wasm.mcp_parse_buf(writeMcpBuf(raw));

    if (method === "initialize") {
      wasm.mcp_exec(1, 0, 0); syncDom();
      return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "shadow_midi_studio", version: "1.0.0", wasmCode } } };
    }
    if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0); syncDom();
      return { jsonrpc: "2.0", id, result: { tools: TOOLS, wasmCode } };
    }
    if (method === "tools/call") {
      const params = (req && req.params) || {};
      const name = String(params.name || "");
      const args = params.arguments || {};
      if (name === "set_param") {
        const pid = resolveParamId(args.id);
        const val = Number(args.value);
        const c = wasm.mcp_exec(3, pid >= 0 ? pid : 99, Number.isFinite(val) ? val : 0); syncDom();
        return c === 200 ? { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } } : { jsonrpc: "2.0", id, error: { code: -32602, message: "Unknown param", wasmCode: c } };
      }
      if (name === "set_mode") {
        const m = resolveMode(args.mode);
        if (m < 0) return { jsonrpc: "2.0", id, error: { code: -32602, message: "Invalid mode", wasmCode: 400 } };
        const c = wasm.mcp_exec(7, m, 0); syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "doc_toggle_check") { wasm.doc_toggle_check(Number(args.block) | 0); const c = wasm.mcp_exec(6, 0, 0); syncDom(); return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } }; }
      if (name === "doc_toggle_mark") { wasm.doc_toggle_mark(Number(args.block) | 0, Number(args.kind) | 0); const c = wasm.mcp_exec(6, 0, 0); syncDom(); return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } }; }
      if (name === "doc_add_block") { wasm.doc_add_block(Number(args.type) | 0); const c = wasm.mcp_exec(6, 0, 0); syncDom(); return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } }; }
      if (name === "seq_toggle_step") { wasm.seq_toggle_step(Number(args.step) | 0); const c = wasm.mcp_exec(6, 0, 0); syncDom(); return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } }; }
      if (name === "seq_trigger") { const c = wasm.mcp_exec(8, 0, 0); syncDom(); return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } }; }
      if (name === "step") { const c = wasm.mcp_exec(4, 0, Number.isFinite(Number(args.dt)) ? Number(args.dt) : 0.04); syncDom(); return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } }; }
      if (name === "reset") { const c = wasm.mcp_exec(5, 0, 0); syncDom(); return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } }; }
      if (name === "get_state") { const c = wasm.mcp_exec(6, 0, 0); syncDom(); return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } }; }
      const c = wasm.mcp_exec(99, 0, 0); syncDom();
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}`, wasmCode: c } };
    }
    syncDom();
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}`, wasmCode } };
  }

  const api = {
    snapshot() { return wasm ? buildSnapshot() : null; },
    listTools() { return TOOLS.slice(); },
    setParam(key, value) {
      if (!wasm) return { ok: false, status: "ERR_NOT_READY" };
      const pid = resolveParamId(key);
      if (pid < 0) return { ok: false, status: "ERR_UNKNOWN_PARAM", key };
      const num = Number(value);
      if (!Number.isFinite(num)) return { ok: false, status: "ERR_INVALID_VALUE", key };
      wasm.set_param(pid, num); syncDom();
      return { ok: true, status: "OK", id: pid, value: num, hash: hexHash(wasm.get_hash()) };
    },
    dispatch(action, payload) {
      if (!wasm) return { ok: false, status: "ERR_NOT_READY" };
      const a = String(action || "").trim().toLowerCase();
      if (a === "mode" || a === "set_mode") {
        const m = resolveMode(payload);
        if (m < 0) return { ok: false, status: "ERR_INVALID_MODE" };
        wasm.set_mode(m); syncDom();
        return { ok: true, status: "OK", mode: m, modeName: MODES[m], hash: hexHash(wasm.get_hash()) };
      }
      if (a === "toggle_run") { wasm.set_running(tel()[TEL.RUN] > 0.5 ? 0 : 1); syncDom(); return { ok: true, status: "OK", running: tel()[TEL.RUN] > 0.5 }; }
      if (a === "step") { wasm.step_studio(Number.isFinite(Number(payload)) ? Number(payload) : 0.04); syncDom(); return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) }; }
      if (a === "reset") { wasm.init_studio(42); lastPlayedOnCount = 0; syncDom(); return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) }; }
      if (a === "doc_toggle_check") { const ch = wasm.doc_toggle_check(Number(payload) | 0); syncDom(); return { ok: true, status: "OK", checked: ch, hash: hexHash(wasm.get_hash()) }; }
      if (a === "doc_toggle_mark") {
        const blk = payload && typeof payload === "object" ? payload.block : 1;
        const kind = payload && typeof payload === "object" ? payload.kind : Number(payload);
        const nm = wasm.doc_toggle_mark(Number(blk) | 0, Number(kind) | 0); syncDom();
        return { ok: true, status: "OK", marks: nm, hash: hexHash(wasm.get_hash()) };
      }
      if (a === "doc_add_block") { const nb = wasm.doc_add_block(Number(payload) | 0); syncDom(); return { ok: true, status: "OK", blocks: nb, hash: hexHash(wasm.get_hash()) }; }
      if (a === "doc_preset") { const hb = wasm.doc_set_preset(Number(payload) | 0); syncDom(); return { ok: true, status: "OK", htmlBytes: hb, hash: hexHash(wasm.get_hash()) }; }
      if (a === "seq_toggle_step") { const v = wasm.seq_toggle_step(Number(payload) | 0); syncDom(); return { ok: true, status: "OK", active: v !== 0, hash: hexHash(wasm.get_hash()) }; }
      if (a === "seq_set_note") {
        const st = payload && payload.step !== undefined ? payload.step : 0;
        const nt = payload && payload.note !== undefined ? payload.note : 60;
        const res = wasm.seq_set_step_note(Number(st) | 0, Number(nt) | 0); syncDom();
        return { ok: true, status: "OK", note: res, hash: hexHash(wasm.get_hash()) };
      }
      if (a === "seq_step") {
        const note = wasm.seq_step_once();
        const t = tel();
        if (audioOn) playNote(t[TEL.SEQ_LAST_HZ], t[TEL.SEQ_LAST_VEL], 0.18);
        syncDom();
        return { ok: true, status: "OK", note, noteName: midiName(note), hash: hexHash(wasm.get_hash()) };
      }
      if (a === "seq_toggle_play") {
        const next = tel()[TEL.SEQ_PLAY] > 0.5 ? 0 : 1;
        wasm.set_param(28, next); syncDom();
        return { ok: true, status: "OK", playing: next !== 0 };
      }
      if (a === "audio_toggle") { return { ok: true, status: "OK", audio: unlockAudio(!audioOn) }; }
      return { ok: false, status: "ERR_UNKNOWN_ACTION", action: a };
    },
    callMcp(input) {
      if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "Not ready" } };
      const res = handleMcp(input);
      const out = $("mcp-out");
      if (out) out.textContent = JSON.stringify(res, null, 2);
      return res;
    },
  };

  if (typeof window !== "undefined") window.__bloodmagic = api;
  if (typeof globalThis !== "undefined") globalThis.__bloodmagic_attach = attachWasm;

  function attachWasm(bytes) {
    const mod = new WebAssembly.Module(bytes);
    importCount = WebAssembly.Module.imports(mod).length;
    exportCount = WebAssembly.Module.exports(mod).length;
    wasmBytes = bytes.byteLength;
    const inst = new WebAssembly.Instance(mod, {});
    wasm = inst.exports;
    memory = wasm.memory;
    wasm.init_studio(42);
    lastPlayedOnCount = Math.round(tel()[TEL.SEQ_ON_CNT]);
    return api;
  }

  function resize() {
    if (!stage || typeof window === "undefined") return;
    const r = stage.getBoundingClientRect();
    W = Math.max(320, Math.round(r.width));
    H = Math.max(240, Math.round(r.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
  }

  function buildStepPads() {
    const grid = $("step-grid");
    if (!grid || grid.children.length > 0) return;
    for (let i = 0; i < 16; i++) {
      const btn = document.createElement("button");
      btn.className = "step-pad";
      btn.id = `pad-${i}`;
      btn.textContent = String(i + 1);
      btn.addEventListener("click", () => api.dispatch("seq_toggle_step", i));
      grid.appendChild(btn);
    }
  }

  function syncDom() {
    if (!wasm || typeof document === "undefined") return;
    const t = tel();
    const mode = wasm.get_mode();
    setText("b-hash", hexHash(wasm.get_hash()));
    setText("ctl-title", MODE_TITLES[mode]);
    setText("ctl-sub", `mode=${MODES[mode]}`);
    setText("btn-run", t[TEL.RUN] > 0.5 ? "Pause" : "Run");
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      toggleClass(`grp-${i}`, "hidden", i !== mode);
    }

    setText("k0-v", `${t[TEL.SH_PCSS].toFixed(2)} / ${t[TEL.SH_VSM].toFixed(2)}`);
    setText("k1-v", `${Math.round(t[TEL.SDF_INSIDE])} / ${t[TEL.SDF_PEAK].toFixed(2)}`);
    setText("k2-v", `${Math.round(t[TEL.DOC_MD_BYTES])}B / ${Math.round(t[TEL.DOC_HTML_BYTES])}B`);
    setText("k3-v", `S${Math.round(t[TEL.SEQ_STEP]) + 1} · ${midiName(t[TEL.SEQ_LAST_NOTE])}`);

    setText("v-sh-lam", t[TEL.SH_LAMBDA].toFixed(2)); setVal("ctl-sh-lam", t[TEL.SH_LAMBDA].toFixed(2));
    setText("v-sh-res", String(Math.round(t[TEL.SH_RES]))); setVal("ctl-sh-res", Math.round(t[TEL.SH_RES]));
    setText("v-sh-ls", t[TEL.SH_LIGHT_SZ].toFixed(2)); setVal("ctl-sh-ls", t[TEL.SH_LIGHT_SZ].toFixed(2));
    setText("v-sh-blk", t[TEL.SH_BLOCKER].toFixed(1)); setVal("ctl-sh-blk", t[TEL.SH_BLOCKER].toFixed(1));
    setText("v-sh-rcv", t[TEL.SH_RECV].toFixed(1)); setVal("ctl-sh-rcv", t[TEL.SH_RECV].toFixed(1));
    setText("v-sh-var", t[TEL.SH_VAR].toFixed(2)); setVal("ctl-sh-var", t[TEL.SH_VAR].toFixed(2));
    setText("v-sh-lbr", t[TEL.SH_LBR].toFixed(2)); setVal("ctl-sh-lbr", t[TEL.SH_LBR].toFixed(2));
    setText("v-sh-az", String(Math.round(t[TEL.SH_AZIM]))); setVal("ctl-sh-az", Math.round(t[TEL.SH_AZIM]));
    setText("btn-sh-rot", t[TEL.SH_ROT_EN] > 0.5 ? "Poisson Rotate: ON" : "Poisson Rotate: OFF");
    toggleClass("btn-sh-rot", "active", t[TEL.SH_ROT_EN] > 0.5);

    const ep = Math.round(t[TEL.SDF_PRESET]);
    for (let i = 0; i < 3; i++) toggleClass(`btn-ep-${i}`, "active", i === ep);
    setText("v-sdf-out", t[TEL.SDF_OUTLINE].toFixed(3)); setVal("ctl-sdf-out", t[TEL.SDF_OUTLINE].toFixed(3));
    setText("v-sdf-bev", t[TEL.SDF_BEVEL].toFixed(2)); setVal("ctl-sdf-bev", t[TEL.SDF_BEVEL].toFixed(2));
    setText("v-sdf-gl", t[TEL.SDF_GLOW].toFixed(2)); setVal("ctl-sdf-gl", t[TEL.SDF_GLOW].toFixed(2));
    setText("v-sdf-cf", String(Math.round(t[TEL.SDF_CONTOUR]))); setVal("ctl-sdf-cf", Math.round(t[TEL.SDF_CONTOUR]));
    setText("v-sdf-rnd", t[TEL.SDF_ROUND].toFixed(2)); setVal("ctl-sdf-rnd", t[TEL.SDF_ROUND].toFixed(2));
    setText("v-sdf-ang", String(Math.round(t[TEL.SDF_SHEEN_ANG]))); setVal("ctl-sdf-ang", Math.round(t[TEL.SDF_SHEEN_ANG]));
    setText("v-sdf-pwr", String(Math.round(t[TEL.SDF_SHEEN_PWR]))); setVal("ctl-sdf-pwr", Math.round(t[TEL.SDF_SHEEN_PWR]));

    const dp = Math.round(t[TEL.DOC_PRESET]);
    for (let i = 0; i < 3; i++) toggleClass(`btn-dp-${i}`, "active", i === dp);

    const pat = Math.round(t[TEL.SEQ_ARP_PAT]), ch = Math.round(t[TEL.SEQ_CHORD]);
    for (let i = 0; i < 4; i++) { toggleClass(`btn-ap-${i}`, "active", i === pat); toggleClass(`btn-ch-${i}`, "active", i === ch); }
    setText("btn-seq-play", t[TEL.SEQ_PLAY] > 0.5 ? "Stop Seq" : "Play Seq");
    toggleClass("btn-seq-play", "active", t[TEL.SEQ_PLAY] > 0.5);
    setText("btn-arp-en", t[TEL.SEQ_ARP_EN] > 0.5 ? "Arp: ON" : "Arp: OFF");
    toggleClass("btn-arp-en", "active", t[TEL.SEQ_ARP_EN] > 0.5);
    setText("v-seq-bpm", String(Math.round(t[TEL.SEQ_BPM]))); setVal("ctl-seq-bpm", Math.round(t[TEL.SEQ_BPM]));
    setText("v-seq-sw", String(Math.round(t[TEL.SEQ_SWING]))); setVal("ctl-seq-sw", Math.round(t[TEL.SEQ_SWING]));
    setText("v-seq-gt", String(Math.round(t[TEL.SEQ_GATE]))); setVal("ctl-seq-gt", Math.round(t[TEL.SEQ_GATE]));
    setText("v-seq-oc", String(Math.round(t[TEL.SEQ_OCT]))); setVal("ctl-seq-oc", Math.round(t[TEL.SEQ_OCT]));

    const stBuf = new Uint32Array(memory.buffer, wasm.get_seq_steps_ptr(), 64);
    const curStep = Math.round(t[TEL.SEQ_STEP]);
    for (let i = 0; i < 16; i++) {
      toggleClass(`pad-${i}`, "on", stBuf[i * 4] !== 0);
      toggleClass(`pad-${i}`, "now", i === curStep);
    }
  }

  function drawBg() {
    ctx.fillStyle = "#070b12";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.055)";
    ctx.lineWidth = 1;
    for (let x = 36; x < W; x += 36) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 36; y < H; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  }

  function drawShadow() {
    const sh = readShadow();
    // Left-top: 4 CSM/PSSM Cascade Splits
    const fx = 24, fy = 66, fw = W * 0.56 - 30, fh = H * 0.48 - 52;
    ctx.fillStyle = "rgba(11, 16, 26, 0.88)"; ctx.fillRect(fx, fy, fw, fh);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.22)"; ctx.strokeRect(fx, fy, fw, fh);
    ctx.fillStyle = "#52b2cf"; ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`CSM/PSSM 4-Cascade Splits (lambda=${sh.lambda}, res=${sh.mapRes})`, fx + 12, fy + 22);

    const colors = ["#5ec79d", "#52b2cf", "#9e86e8", "#d99b52"];
    const barY = fy + 44, barH = fh - 74;
    for (let i = 0; i < 4; i++) {
      const c = sh.cascades[i];
      const x0 = fx + 16 + (c.near / sh.far) * (fw - 32);
      const x1 = fx + 16 + (c.far / sh.far) * (fw - 32);
      const bw = Math.max(10, x1 - x0);
      const rowH = barH / 4 - 6;
      const ry = barY + i * (barH / 4);
      ctx.fillStyle = colors[i] + "38"; ctx.fillRect(x0, ry, bw, rowH);
      ctx.strokeStyle = colors[i]; ctx.strokeRect(x0, ry, bw, rowH);
      ctx.fillStyle = "#e8f1f6"; ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(`C${i}: ${c.near}..${c.far}m  ortho=${c.ortho}  texel=${c.texel}m`, fx + 16, ry + rowH * 0.65);
    }

    // Right-top: 16-tap Poisson PCF/PCSS Disc
    const px = W * 0.56 + 10, py = 66, pw = W * 0.44 - 34, ph = H * 0.48 - 52;
    ctx.fillStyle = "rgba(11, 16, 26, 0.88)"; ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.22)"; ctx.strokeRect(px, py, pw, ph);
    ctx.fillStyle = "#52b2cf"; ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`16-Tap Poisson PCSS Disc (pen=${sh.penumbra})`, px + 12, py + 22);

    const cx = px + pw * 0.5, cy = py + ph * 0.56;
    const rad = Math.min(pw, ph) * 0.34;
    ctx.strokeStyle = "rgba(217, 108, 123, 0.45)";
    ctx.beginPath(); ctx.arc(cx, cy, rad * 0.56, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(82, 178, 207, 0.42)"; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(cx, cy, rad * Math.min(1.05, 0.35 + sh.penumbra * 0.34), 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < sh.taps.length; i++) {
      const tp = sh.taps[i];
      const tx = cx + tp.x * rad * 0.82;
      const ty = cy + tp.y * rad * 0.82;
      ctx.fillStyle = tp.lit ? "#5ec79d" : "#d99b52";
      ctx.beginPath(); ctx.arc(tx, ty, 4.4, 0, Math.PI * 2); ctx.fill();
    }

    // Bottom: PCF vs PCSS vs VSM Chebyshev distance profile
    const gx = 24, gy = H * 0.48 + 30, gw = W - 48, gh = H - gy - 36;
    ctx.fillStyle = "rgba(11, 16, 26, 0.88)"; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.22)"; ctx.strokeRect(gx, gy, gw, gh);
    const plot = (key, col) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.beginPath();
      for (let i = 0; i < sh.profile.length; i++) {
        const x = gx + 14 + (i / (sh.profile.length - 1)) * (gw - 28);
        const y = gy + gh - 18 - sh.profile[i][key] * (gh - 52);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.lineWidth = 1;
    };
    plot("pcf", "#52b2cf"); plot("pcss", "#5ec79d"); plot("vsm", "#d99b52");
    ctx.fillStyle = "#e8f1f6"; ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Shadow Visibility Profile  ·  Cyan=PCF(${sh.pcf})  Mint=PCSS(${sh.pcss})  Amber=VSM Chebyshev(${sh.vsmChebyshev})  blockers=${sh.blockerCount}/16`, gx + 14, gy + 20);

    ctx.fillStyle = "#e8f1f6"; ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`CSM/PSSM Soft Shadows  |  penumbra=${sh.penumbra}  pcf=${sh.pcf}  pcss=${sh.pcss}  vsm=${sh.vsmChebyshev}  az=${sh.azimuth}°`, 16, 28);
    ctx.fillStyle = "#8ea7b8"; ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`texel0=${sh.texel0}m  bias=${sh.bias}  var=${sh.variance}  LBR=${sh.lbr}  rotate=${sh.rotatePoisson ? "ON" : "OFF"}`, 16, 46);
  }

  function drawEmblem() {
    const emb = readEmblem();
    const n = 24;
    const size = Math.min(W * 0.54, H - 108);
    const ox = 28, oy = 68;
    const cell = size / n;

    ctx.fillStyle = "rgba(8, 12, 20, 0.96)";
    ctx.fillRect(ox - 4, oy - 4, size + 8, size + 8);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const o = (y * n + x) * 4;
        const d = emb.grid[o], shade = emb.grid[o + 1], glow = emb.grid[o + 2], mask = emb.grid[o + 3];
        let r = 8, g = 14, b = 22;
        if (d <= 0) {
          const s = Math.min(1.3, shade);
          r = Math.min(255, Math.round(30 + s * 135));
          g = Math.min(255, Math.round(88 + s * 145));
          b = Math.min(255, Math.round(122 + s * 130));
        } else {
          const gl = Math.min(1.2, glow);
          r = Math.min(255, Math.round(8 + gl * 62));
          g = Math.min(255, Math.round(14 + gl * 150));
          b = Math.min(255, Math.round(24 + gl * 185));
        }
        if (mask > 1.5) { r = 218; g = 248; b = 255; }
        else if (mask > 0.5) { r = Math.min(255, r + 52); g = Math.min(255, g + 80); b = Math.min(255, b + 96); }
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
      }
    }
    ctx.strokeStyle = "rgba(140, 205, 225, 0.28)";
    ctx.strokeRect(ox - 4, oy - 4, size + 8, size + 8);

    // Right readout panel
    const rx = ox + size + 24, ry = 68, rw = W - rx - 24, rh = size;
    ctx.fillStyle = "rgba(11, 16, 26, 0.88)"; ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.22)"; ctx.strokeRect(rx, ry, rw, rh);
    ctx.fillStyle = "#52b2cf"; ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`SDF Evaluator Telemetry`, rx + 14, ry + 24);
    ctx.fillStyle = "#e8f1f6"; ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    const lines = [
      `preset      : ${emb.presetName}`,
      `outlineW    : ${emb.outline}`,
      `bevelW      : ${emb.bevel}`,
      `glowSpread  : ${emb.glow}`,
      `contourFreq : ${emb.contourFreq}`,
      `roundness   : ${emb.round}`,
      `sheenAngle  : ${emb.sheenAngle}°`,
      `sheenPower  : ${emb.sheenPower}`,
      `insideCells : ${emb.insideCells} / 576`,
      `edgeCells   : ${emb.edgeCells}`,
      `contourHits : ${emb.contourCells}`,
      `peakSheen   : ${emb.peakSheen}`,
    ];
    for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], rx + 14, ry + 50 + i * 20);

    // Center row SDF slice chart
    const sy = ry + rh - 102, sh = 82;
    ctx.fillStyle = "rgba(7, 10, 16, 0.85)"; ctx.fillRect(rx + 12, sy, rw - 24, sh);
    ctx.strokeStyle = "#5ec79d"; ctx.lineWidth = 2; ctx.beginPath();
    for (let x = 0; x < n; x++) {
      const d = emb.grid[(12 * n + x) * 4];
      const px = rx + 18 + (x / (n - 1)) * (rw - 36);
      const py = sy + sh * 0.52 + Math.max(-0.6, Math.min(0.6, d)) * 58;
      if (x === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = "#8ea7b8"; ctx.font = "9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("centerline signed distance d(x,0)", rx + 18, sy + 14);

    ctx.fillStyle = "#e8f1f6"; ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`SDF Logo/Emblem FX  |  ${emb.presetName}  inside=${emb.insideCells}  edge=${emb.edgeCells}  peak=${emb.peakSheen}`, 16, 28);
    ctx.fillStyle = "#8ea7b8"; ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`24×24 pure-Blood SDF grid · metallic bevel normal lighting · multi-stop glow · iso-contours`, 16, 46);
  }

  function drawDoc() {
    const doc = readDoc();
    const lx = 24, ly = 66, lw = W * 0.52 - 30, lh = H - 102;
    ctx.fillStyle = "rgba(11, 16, 26, 0.88)"; ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.22)"; ctx.strokeRect(lx, ly, lw, lh);
    ctx.fillStyle = "#52b2cf"; ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Structured Block AST (${doc.blockCount} blocks · ${doc.markCount} marks)`, lx + 12, ly + 22);

    const rh = Math.min(34, (lh - 46) / Math.max(1, doc.blocks.length));
    for (let i = 0; i < doc.blocks.length; i++) {
      const b = doc.blocks[i];
      const by = ly + 34 + i * rh;
      ctx.fillStyle = i % 2 === 0 ? "rgba(18, 26, 40, 0.72)" : "rgba(12, 18, 28, 0.62)";
      ctx.fillRect(lx + 10, by, lw - 20, rh - 4);
      ctx.strokeStyle = b.type === 2 && b.checked ? "rgba(94, 199, 157, 0.45)" : "rgba(140, 205, 225, 0.14)";
      ctx.strokeRect(lx + 10, by, lw - 20, rh - 4);
      ctx.fillStyle = b.type === 0 ? "#52b2cf" : b.type === 2 ? "#5ec79d" : b.type === 3 ? "#d99b52" : "#8ea7b8";
      ctx.font = "bold 10px ui-monospace, SFMono-Regular, Menlo, monospace";
      const tag = b.type === 2 ? (b.checked ? "[x]" : "[ ]") : b.typeName;
      ctx.fillText(`${i}:${tag}`, lx + 18, by + rh * 0.58);
      ctx.fillStyle = "#e8f1f6"; ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(b.text, lx + 72, by + rh * 0.58);
      if (b.marks.length > 0) {
        const ms = b.marks.map((m) => m.kindName[0]).join(",");
        ctx.fillStyle = "#9e86e8"; ctx.font = "bold 10px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillText(`[${ms}]`, lx + lw - 68, by + rh * 0.58);
      }
    }

    // Right: Safe Markdown & Escaped HTML Preview
    const rx = W * 0.52 + 8, ry = 66, rw = W * 0.48 - 32, rhBox = (H - 114) / 2;
    const drawPane = (py, title, lines, col) => {
      ctx.fillStyle = "rgba(11, 16, 26, 0.90)"; ctx.fillRect(rx, py, rw, rhBox);
      ctx.strokeStyle = "rgba(140, 205, 225, 0.22)"; ctx.strokeRect(rx, py, rw, rhBox);
      ctx.fillStyle = col; ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(title, rx + 12, py + 20);
      ctx.fillStyle = "#b7d3e0"; ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
      const maxL = Math.min(lines.length, Math.floor((rhBox - 34) / 16));
      for (let i = 0; i < maxL; i++) ctx.fillText(lines[i].slice(0, 56), rx + 12, py + 38 + i * 16);
    };
    drawPane(ry, `Safe Markdown (${doc.mdBytes} bytes)`, doc.mdPreview, "#5ec79d");
    drawPane(ry + rhBox + 12, `Safe Escaped HTML (${doc.htmlBytes} bytes · ${doc.escapedChars} esc)`, doc.htmlPreview, "#d99b52");

    ctx.fillStyle = "#e8f1f6"; ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Rich Block Editor  |  ${doc.presetName}  tasks=${doc.checkedCount}/${doc.taskCount}  words=${doc.wordCount}  escaped=${doc.escapedChars}`, 16, 28);
    ctx.fillStyle = "#8ea7b8"; ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Inline marks: B=${doc.boldCount}  I=${doc.italicCount}  Code=${doc.inlineCodeCount}  ·  & < > " escaped to HTML entities in WASM`, 16, 46);
  }

  function drawSeq() {
    const seq = readSeq();
    // Top: 16-step sequencer grid
    const gx = 24, gy = 68, gw = W - 48, gh = 148;
    ctx.fillStyle = "rgba(11, 16, 26, 0.88)"; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.22)"; ctx.strokeRect(gx, gy, gw, gh);
    ctx.fillStyle = "#52b2cf"; ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`16-Step Pattern Grid  ·  ${seq.bpm} BPM  swing=${seq.swing}%  gate=${seq.gate}%  (click pads to toggle)`, gx + 12, gy + 20);

    const pw = (gw - 24) / 16;
    for (let i = 0; i < 16; i++) {
      const s = seq.steps[i];
      const px = gx + 12 + i * pw, py = gy + 32, bh = gh - 50;
      const isNow = i === seq.curStep;
      ctx.fillStyle = s.active ? (isNow ? "rgba(94, 199, 157, 0.42)" : "rgba(60, 153, 184, 0.30)") : "rgba(14, 20, 32, 0.82)";
      ctx.fillRect(px + 2, py, pw - 4, bh);
      if (s.active) {
        const vh = (s.vel / 127) * (bh - 28);
        ctx.fillStyle = isNow ? "#5ec79d" : "#52b2cf";
        ctx.fillRect(px + 6, py + bh - 18 - vh, pw - 12, vh);
      }
      ctx.strokeStyle = isNow ? "#5ec79d" : (s.active ? "rgba(82, 178, 207, 0.55)" : "rgba(140, 205, 225, 0.16)");
      ctx.lineWidth = isNow ? 2.2 : 1;
      ctx.strokeRect(px + 2, py, pw - 4, bh);
      ctx.lineWidth = 1;
      ctx.fillStyle = isNow ? "#e9f9fe" : "#8ea7b8";
      ctx.font = "9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(s.noteName, px + 6, py + bh - 5);
    }

    // Middle: Arpeggiator sequence
    const ax = 24, ay = gy + gh + 12, aw = W - 48, ah = 84;
    ctx.fillStyle = "rgba(11, 16, 26, 0.88)"; ctx.fillRect(ax, ay, aw, ah);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.22)"; ctx.strokeRect(ax, ay, aw, ah);
    ctx.fillStyle = "#9e86e8"; ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Arpeggiator (${seq.arpEnabled ? "ON" : "BYPASS"}): ${seq.patternName} · ${seq.chordName} · ${seq.octaves} oct · len=${seq.arpLen}`, ax + 12, ay + 20);
    const awPill = Math.max(38, (aw - 32) / Math.max(1, seq.arp.length));
    for (let i = 0; i < seq.arp.length; i++) {
      const a = seq.arp[i];
      const px = ax + 12 + i * awPill, py = ay + 34;
      const cur = i === seq.arpIdx;
      ctx.fillStyle = cur ? "rgba(158, 134, 232, 0.42)" : "rgba(19, 26, 40, 0.86)";
      ctx.fillRect(px + 2, py, awPill - 4, 34);
      ctx.strokeStyle = cur ? "#9e86e8" : "rgba(140, 205, 225, 0.18)";
      ctx.strokeRect(px + 2, py, awPill - 4, 34);
      ctx.fillStyle = cur ? "#ffffff" : "#9ed9ec";
      ctx.font = "bold 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(a.noteName, px + 8, py + 21);
    }

    // Bottom: Live MIDI Event Ring
    const ex = 24, ey = ay + ah + 12, ew = W - 48, eh = H - ey - 32;
    ctx.fillStyle = "rgba(11, 16, 26, 0.90)"; ctx.fillRect(ex, ey, ew, eh);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.22)"; ctx.strokeRect(ex, ey, ew, eh);
    ctx.fillStyle = "#5ec79d"; ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Live MIDI Events (${seq.notesOn} ON / ${seq.notesOff} OFF · last=${seq.lastNoteName} ${seq.lastHz} Hz)`, ex + 12, ey + 20);
    const show = Math.min(seq.events.length, 16);
    const start = Math.max(0, seq.events.length - show);
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    for (let i = 0; i < show; i++) {
      const ev = seq.events[start + i];
      const col = i < 8 ? 0 : 1;
      const row = i % 8;
      ctx.fillStyle = ev.kind === "ON" ? "#5ec79d" : "#d99b52";
      ctx.fillText(`${ev.kind.padEnd(3)} ${ev.noteName.padEnd(3)} (m=${ev.note}) vel=${String(ev.vel).padStart(3)} @S${ev.step + 1}`, ex + 14 + col * (ew * 0.48), ey + 40 + row * 17);
    }

    ctx.fillStyle = "#e8f1f6"; ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`16-Step MIDI Sequencer & Arp  |  ${seq.patternName}  ${seq.chordName}  ${seq.bpm} BPM  step=${seq.curStep + 1}/16`, 16, 28);
    ctx.fillStyle = "#8ea7b8"; ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`lastNote=${seq.lastNoteName} (${seq.lastHz} Hz)  vel=${seq.lastVel}  ·  Audio=${audioOn ? "ON" : "OFF (click button to unlock)"}`, 16, 46);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawShadow();
    else if (mode === 1) drawEmblem();
    else if (mode === 2) drawDoc();
    else drawSeq();
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "rgba(142, 167, 184, 0.80)";
    ctx.fillText(`mode=${MODES[mode]}  hash=${hexHash(wasm.get_hash())}`, 14, H - 12);
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    buildStepPads();
    window.addEventListener("resize", resize);
    for (let i = 0; i < 4; i++) $(`mode-${i}`).addEventListener("click", () => api.dispatch("mode", i));
    $("btn-run").addEventListener("click", () => api.dispatch("toggle_run"));
    $("btn-step").addEventListener("click", () => api.dispatch("step", 0.04));
    $("btn-reset").addEventListener("click", () => api.dispatch("reset"));

    const bind = (id, key) => $(id).addEventListener("input", (e) => api.setParam(key, Number(e.target.value)));
    bind("ctl-sh-lam", "sh_lambda"); bind("ctl-sh-res", "sh_res"); bind("ctl-sh-ls", "sh_light_sz");
    bind("ctl-sh-blk", "sh_blocker"); bind("ctl-sh-rcv", "sh_recv"); bind("ctl-sh-var", "sh_var");
    bind("ctl-sh-lbr", "sh_lbr"); bind("ctl-sh-az", "sh_azim");
    $("btn-sh-rot").addEventListener("click", () => api.setParam("sh_rot", tel()[TEL.SH_ROT_EN] > 0.5 ? 0 : 1));
    $("btn-sh-soft").addEventListener("click", () => { api.setParam("sh_light_sz", 5.8); api.setParam("sh_var", 0.92); });
    $("btn-sh-sharp").addEventListener("click", () => { api.setParam("sh_light_sz", 0.5); api.setParam("sh_var", 0.04); });

    for (let i = 0; i < 3; i++) $(`btn-ep-${i}`).addEventListener("click", () => api.setParam("sdf_preset", i));
    bind("ctl-sdf-out", "sdf_outline"); bind("ctl-sdf-bev", "sdf_bevel"); bind("ctl-sdf-gl", "sdf_glow");
    bind("ctl-sdf-cf", "sdf_contour"); bind("ctl-sdf-rnd", "sdf_round"); bind("ctl-sdf-ang", "sdf_angle"); bind("ctl-sdf-pwr", "sdf_power");

    for (let i = 0; i < 3; i++) $(`btn-dp-${i}`).addEventListener("click", () => api.dispatch("doc_preset", i));
    $("btn-dc-2").addEventListener("click", () => api.dispatch("doc_toggle_check", 2));
    $("btn-dc-3").addEventListener("click", () => api.dispatch("doc_toggle_check", 3));
    $("btn-dc-6").addEventListener("click", () => api.dispatch("doc_toggle_check", 6));
    for (let k = 1; k <= 3; k++) $(`btn-dm-${k}`).addEventListener("click", () => api.dispatch("doc_toggle_mark", { block: 1, kind: k }));
    for (let t = 1; t <= 3; t++) $(`btn-da-${t}`).addEventListener("click", () => api.dispatch("doc_add_block", t));

    $("btn-seq-play").addEventListener("click", () => api.dispatch("seq_toggle_play"));
    $("btn-seq-step").addEventListener("click", () => api.dispatch("seq_step"));
    $("btn-audio").addEventListener("click", () => api.dispatch("audio_toggle"));
    for (let i = 0; i < 4; i++) {
      $(`btn-ap-${i}`).addEventListener("click", () => api.setParam("seq_pattern", i));
      $(`btn-ch-${i}`).addEventListener("click", () => api.setParam("seq_chord", i));
    }
    $("btn-arp-en").addEventListener("click", () => api.setParam("seq_arp_en", tel()[TEL.SEQ_ARP_EN] > 0.5 ? 0 : 1));
    bind("ctl-seq-bpm", "seq_bpm"); bind("ctl-seq-sw", "seq_swing"); bind("ctl-seq-gt", "seq_gate"); bind("ctl-seq-oc", "seq_oct");

    stage.addEventListener("click", (e) => {
      if (!wasm || wasm.get_mode() !== 3) return;
      const r = stage.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (y >= 100 && y <= 200 && x >= 36 && x <= W - 36) {
        const idx = Math.floor(((x - 36) / (W - 72)) * 16);
        if (idx >= 0 && idx < 16) api.dispatch("seq_toggle_step", idx);
      }
    });

    $("mcp-send").addEventListener("click", () => api.callMcp($("mcp-in").value));
    $("mcp-init").addEventListener("click", () => api.callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
    $("mcp-list").addEventListener("click", () => api.callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.04, Math.max(0.004, (ts - lastTs) / 1000)) : 1 / 60;
    lastTs = ts;
    if (wasm) {
      wasm.step_studio(dt);
      const t = tel();
      const onCnt = Math.round(t[TEL.SEQ_ON_CNT]);
      if (audioOn && wasm.get_mode() === 3 && onCnt > lastPlayedOnCount) {
        playNote(t[TEL.SEQ_LAST_HZ], t[TEL.SEQ_LAST_VEL], (15 / Math.max(60, t[TEL.SEQ_BPM])) * (t[TEL.SEQ_GATE] / 100));
      }
      lastPlayedOnCount = onCnt;
      render();
      if ((Math.round(t[TEL.FRAME]) % 8) === 0) syncDom();
    }
    requestAnimationFrame(frame);
  }

  async function boot() {
    resize();
    bindEvents();
    try {
      const resp = await fetch("shadow_midi_studio.wasm");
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
