(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["timeline", "springs", "render", "captions"];
  const MODE_TITLES = ["TIMELINE & TIMECODE", "SPRINGS & CHOREOGRAPHY", "PROGRAMMATIC FRAME RASTER", "KARAOKE CAPTIONS"];
  const RATES = ["29.97 DF", "60fps NDF", "24fps NDF", "59.94 DF"];
  const EASES = ["Linear", "EaseIn", "EaseOut", "EaseInOut", "Hold"];
  const OORS = ["Clamp", "FreezeFrame", "Loop"];
  const REGIMES = ["Underdamped", "CriticallyDamped", "Overdamped"];
  const ORIGINS = ["FromStart", "FromEnd", "FromCenter", "FromEdges", "GoldenSpiral"];
  const BLENDS = ["Normal", "Multiply", "Screen", "Overlay", "Add"];
  const SHAPES = ["Composite (5 cmds)", "FillChamferRect", "FillRoundedRect", "StrokeRing", "CapsuleLine"];
  const PHASES = ["Pending", "Entering", "Active", "Exiting", "Done"];
  const CLIP_NAMES = ["v0_hero_ramp", "v0_broll_xfade", "v1_precomp_title", "a0_score_stem", "c0_lower_third", "v0_outro_plate"];
  const TRACK_TAGS = ["V0", "V1", "A0", "C0"];

  const CUE_TEXTS = [
    ["Frame", "accurate", "SMPTE", "timecode", "drives", "every", "cut."],
    ["Nested", "precomps", "stay", "guarded", "against", "any", "infinite", "cycles."],
    ["Analytical", "SDF", "primitives", "composite", "with", "deterministic", "FNV-1a", "frame", "hashes."],
    ["Broadcast", "42-CPL", "captions", "stack", "without", "box", "overlap."],
  ];

  const OFF = {
    T_CLIPS: 1024, T_REMAP: 1152, T_LAYERS: 1408, T_TC: 1600,
    S_POS: 3072, S_VEL: 3328, S_PATH_X: 3584, S_PATH_Y: 3776,
    S_STG_DEL: 3968, S_STG_PRG: 4032, S_SHK_X: 4096, S_SHK_Y: 4224,
    C_CUES: 8192, C_WORDS: 8448, C_BOXES: 9216,
  };

  const G = {
    MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5, MCP_CMDS: 6, MCP_CODE: 7,
    T_PRESET: 16, T_RATE: 17, T_PLAYHEAD: 18, T_EASE: 19, T_SPD_START: 20, T_SPD_END: 21,
    T_OOR: 22, T_CYCLE_INJ: 23, T_CYCLE_ERR: 24, T_NEST_DEPTH: 25, T_ACTIVE_CNT: 26,
    T_SRC_FRAME: 27, T_EDL_EVENTS: 28, T_EDL_WARPS: 29, T_OTIO_CLIPS: 30, T_OTIO_GAPS: 31,
    T_RIPPLE_OFF: 32, T_EVALS: 33,
    S_PRESET: 40, S_STIFF: 41, S_DAMP: 42, S_MASS: 43, S_ORIGIN: 44, S_TRAUMA: 45, S_SCRUB_T: 46,
    S_REGIME: 47, S_ZETA: 48, S_W0: 49, S_SETTLE_S: 50, S_OVERSHOOT: 51, S_CUR_POS: 52, S_CUR_VEL: 53,
    S_PATH_LEN: 54, S_PATH_ANG: 55, S_SHK_DX: 56, S_SHK_DY: 57, S_SHK_ROT: 58, S_STG_TOTAL: 59, S_EVALS: 60,
    R_PRESET: 64, R_BLEND: 65, R_SHAPE: 66, R_CHAMFER: 67, R_RADIUS: 68, R_RING_W: 69, R_OPACITY: 70,
    R_PHASE: 71, R_GRADIENT: 72, R_CMDS: 73, R_TOUCHED: 74, R_FNV_LO: 75, R_FNV_HI: 76, R_DETERM_OK: 77, R_EVALS: 78,
    C_PRESET: 88, C_FMT: 89, C_TIME_MS: 90, C_MAX_CPL: 91, C_MAX_LINES: 92, C_MAX_CPS: 93, C_WRAP_EN: 94,
    C_CONFORM: 95, C_SHIFT_MS: 96, C_CUE_CNT: 97, C_WORD_CNT: 98, C_ACTIVE_BOXES: 99, C_ACTIVE_CUE: 100,
    C_ACTIVE_WORD: 101, C_CPS_WARNS: 102, C_OVERLAPS: 103, C_MAX_LINE_LEN: 104, C_EVALS: 105,
  };

  const PARAM_IDS = {
    timeline_preset: 0, timeline_rate: 1, timeline_frame: 2, timeline_ease: 3,
    timeline_speed_start: 4, timeline_speed_end: 5, timeline_oor: 6, timeline_cycle_inject: 7,
    spring_preset: 10, spring_stiffness: 11, spring_damping: 12, spring_mass: 13,
    spring_origin: 14, spring_trauma: 15, spring_scrub_t: 16,
    render_preset: 20, render_blend: 21, render_shape: 22, render_chamfer: 23,
    render_radius: 24, render_ring_w: 25, render_opacity: 26, render_phase: 27, render_gradient: 28,
    caption_preset: 30, caption_format: 31, caption_time_ms: 32, caption_max_cpl: 33,
    caption_max_lines: 34, caption_max_cps: 35, caption_wrap_en: 36, caption_conform: 37,
  };

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic Film Render Studio snapshot across all 4 cinema modules.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (timeline|springs|render|captions or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "timeline_action", description: "Run timeline action (1=+1f, 2=-1f, 3=jump_df, 4=toggle_cycle, 5=ripple, 6=toggle_df_60).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "spring_action", description: "Run spring action (1=underdamped, 2=critical, 3=overdamped, 4=trauma, 5=cycle_stagger, 6=replay).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "render_action", description: "Run frame render action (1=cycle_blend, 2=cycle_sdf, 3=verify_fnv1a, 4=nudge_phase, 5=toggle_grad).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "captions_action", description: "Run captions action (1=toggle_fmt, 2=toggle_wrap, 3=step_250ms, 4=overlap_peak, 5=conform, 6=shift).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
    { name: "step", description: "Advance studio clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
    { name: "reset", description: "Reset studio to seed defaults.", inputSchema: { type: "object", properties: {} } },
  ];

  let wasm = null;
  let memory = null;
  let basePtr = 0;
  let fbPtr = 0;
  let fbW = 160;
  let fbH = 100;
  let fbCanvas = null;
  let fbCtx = null;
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
  function hex64(hi, lo) { return "0x" + (hi >>> 0).toString(16).padStart(8, "0") + (lo >>> 0).toString(16).padStart(8, "0"); }
  function pad2(n) { return String(n).padStart(2, "0"); }
  function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
  function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
  function f32(off, n) { return Array.from(new Float32Array(memory.buffer, basePtr + off, n)); }
  function u32(off, n) { return Array.from(new Uint32Array(memory.buffer, basePtr + off, n)); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

  function readTimeline() {
    const g = gU32();
    const tc = u32(OFF.T_TC, 8);
    const sep = tc[4] ? ";" : ":";
    const timecode = `${pad2(tc[0])}:${pad2(tc[1])}:${pad2(tc[2])}${sep}${pad2(tc[3])}`;
    const rawClips = u32(OFF.T_CLIPS, 24);
    const clips = [];
    for (let i = 0; i < 6; i++) {
      const flg = rawClips[i * 4 + 3];
      clips.push({
        id: i + 1, name: CLIP_NAMES[i], track: TRACK_TAGS[flg & 3],
        start: rawClips[i * 4], dur: rawClips[i * 4 + 1], srcIn: rawClips[i * 4 + 2],
        isPrecomp: ((flg >> 7) & 1) === 1,
      });
    }
    const actCnt = g[G.T_ACTIVE_CNT];
    const rawLay = u32(OFF.T_LAYERS, 32);
    const activeLayers = [];
    for (let i = 0; i < actCnt; i++) {
      const meta = rawLay[i * 4 + 3];
      activeLayers.push({
        clipId: rawLay[i * 4], srcFrame: rawLay[i * 4 + 1],
        opacity: +(rawLay[i * 4 + 2] / 1000).toFixed(2),
        track: TRACK_TAGS[meta & 3], nestDepth: (meta >> 4) & 15, isPrecomp: ((meta >> 12) & 1) === 1,
      });
    }
    return {
      preset: g[G.T_PRESET], rateId: g[G.T_RATE], rateName: RATES[g[G.T_RATE]] || RATES[0],
      dropFrame: tc[4] !== 0, playhead: g[G.T_PLAYHEAD], timecode,
      timeUs: tc[6] + tc[7] * 4294967296,
      easeId: g[G.T_EASE], easeName: EASES[g[G.T_EASE]] || "EaseInOut",
      speedStart: +(g[G.T_SPD_START] / 1000).toFixed(2),
      speedEnd: +(g[G.T_SPD_END] / 1000).toFixed(2),
      oorId: g[G.T_OOR], oorName: OORS[g[G.T_OOR]] || "Clamp",
      cycleInjected: g[G.T_CYCLE_INJ] !== 0,
      cycleGuarded: g[G.T_CYCLE_ERR] !== 0,
      nestDepth: g[G.T_NEST_DEPTH], heroSrcFrame: g[G.T_SRC_FRAME],
      edlEvents: g[G.T_EDL_EVENTS], edlWarps: g[G.T_EDL_WARPS],
      otioClips: g[G.T_OTIO_CLIPS], otioGaps: g[G.T_OTIO_GAPS],
      rippleOffset: g[G.T_RIPPLE_OFF],
      remapCurve: f32(OFF.T_REMAP, 64), clips, activeLayers, evals: g[G.T_EVALS],
    };
  }

  function readSprings() {
    const g = gU32(); const f = gF32();
    return {
      preset: g[G.S_PRESET], stiffness: +f[G.S_STIFF].toFixed(1), damping: +f[G.S_DAMP].toFixed(2),
      mass: +f[G.S_MASS].toFixed(2), originId: g[G.S_ORIGIN], originName: ORIGINS[g[G.S_ORIGIN]] || "GoldenSpiral",
      trauma: +f[G.S_TRAUMA].toFixed(2), scrubT: +f[G.S_SCRUB_T].toFixed(3),
      regimeId: g[G.S_REGIME], regimeName: REGIMES[g[G.S_REGIME]] || "Underdamped",
      zeta: +f[G.S_ZETA].toFixed(3), w0: +f[G.S_W0].toFixed(2),
      settleSec: +f[G.S_SETTLE_S].toFixed(2), peakOvershootPct: +(f[G.S_OVERSHOOT] * 100).toFixed(1),
      curPos: +f[G.S_CUR_POS].toFixed(3), curVel: +f[G.S_CUR_VEL].toFixed(3),
      pathLenPx: +f[G.S_PATH_LEN].toFixed(1), pathAngleDeg: +f[G.S_PATH_ANG].toFixed(1),
      shakeDx: +f[G.S_SHK_DX].toFixed(2), shakeDy: +f[G.S_SHK_DY].toFixed(2), shakeRotDeg: +f[G.S_SHK_ROT].toFixed(2),
      staggerTotalSec: +f[G.S_STG_TOTAL].toFixed(2),
      posCurve: f32(OFF.S_POS, 64), velCurve: f32(OFF.S_VEL, 64),
      pathX: f32(OFF.S_PATH_X, 48), pathY: f32(OFF.S_PATH_Y, 48),
      staggerDelays: f32(OFF.S_STG_DEL, 12), staggerProgs: f32(OFF.S_STG_PRG, 12),
      shakeX: f32(OFF.S_SHK_X, 32), shakeY: f32(OFF.S_SHK_Y, 32),
      evals: g[G.S_EVALS],
    };
  }

  function readRender() {
    const g = gU32(); const f = gF32();
    return {
      preset: g[G.R_PRESET], blendId: g[G.R_BLEND], blendName: BLENDS[g[G.R_BLEND]] || "Normal",
      shapeId: g[G.R_SHAPE], shapeName: SHAPES[g[G.R_SHAPE]] || SHAPES[0],
      chamferPx: g[G.R_CHAMFER], radiusPx: g[G.R_RADIUS], ringStrokePx: g[G.R_RING_W],
      opacity: +f[G.R_OPACITY].toFixed(2), phaseDeg: g[G.R_PHASE], gradient: g[G.R_GRADIENT] !== 0,
      width: fbW, height: fbH, commandsExecuted: g[G.R_CMDS], pixelsTouched: g[G.R_TOUCHED],
      fnv1aHash64: hex64(g[G.R_FNV_HI], g[G.R_FNV_LO]),
      deterministicVerified: g[G.R_DETERM_OK] !== 0,
      evals: g[G.R_EVALS],
    };
  }

  function readCaptions() {
    const g = gU32();
    const rawCues = u32(OFF.C_CUES, 32);
    const cues = [];
    for (let i = 0; i < g[G.C_CUE_CNT]; i++) {
      const flg = rawCues[i * 8 + 7];
      cues.push({
        index: i, startMs: rawCues[i * 8], endMs: rawCues[i * 8 + 1], chars: rawCues[i * 8 + 2],
        wordOffset: rawCues[i * 8 + 3], wordCount: rawCues[i * 8 + 4],
        align: ["start", "center", "end"][rawCues[i * 8 + 5]] || "center",
        linePct: rawCues[i * 8 + 6], topAnchored: (flg & 1) !== 0,
        cpsWarning: ((flg >> 1) & 1) !== 0, truncated: ((flg >> 2) & 1) !== 0,
        phase: PHASES[(flg >> 4) & 7] || "Pending",
        lines: (flg >> 8) & 15, maxLineLen: (flg >> 12) & 255,
        words: CUE_TEXTS[i] || [],
      });
    }
    const rawWords = u32(OFF.C_WORDS, 31 * 4);
    const words = [];
    for (let i = 0; i < 31; i++) {
      const cueIdx = rawWords[i * 4 + 2];
      const packed = rawWords[i * 4 + 3];
      const wOff = cues[cueIdx] ? cues[cueIdx].wordOffset : 0;
      const text = (CUE_TEXTS[cueIdx] && CUE_TEXTS[cueIdx][i - wOff]) || `w${i}`;
      words.push({
        index: i, text, cueIdx, startMs: rawWords[i * 4], endMs: rawWords[i * 4 + 1],
        progress: +((packed & 65535) / 1000).toFixed(2), active: ((packed >> 16) & 1) === 1,
      });
    }
    const rawBox = f32(OFF.C_BOXES, 6 * 8);
    const boxes = [];
    for (let i = 0; i < g[G.C_ACTIVE_BOXES]; i++) {
      const flg = Math.round(rawBox[i * 8 + 7]);
      boxes.push({
        cueIndex: Math.round(rawBox[i * 8]), x: +rawBox[i * 8 + 1].toFixed(1), y: +rawBox[i * 8 + 2].toFixed(1),
        w: +rawBox[i * 8 + 3].toFixed(1), h: +rawBox[i * 8 + 4].toFixed(1),
        cps: +rawBox[i * 8 + 5].toFixed(1), lines: Math.round(rawBox[i * 8 + 6]),
        topAnchored: (flg & 1) !== 0, cpsWarning: ((flg >> 1) & 1) !== 0, truncated: ((flg >> 2) & 1) !== 0,
      });
    }
    const activeWordObj = g[G.C_ACTIVE_WORD] < words.length ? words[g[G.C_ACTIVE_WORD]] : null;
    return {
      preset: g[G.C_PRESET], format: g[G.C_FMT] === 0 ? "WebVTT" : "SRT",
      timeMs: g[G.C_TIME_MS], maxCpl: g[G.C_MAX_CPL], maxLines: g[G.C_MAX_LINES],
      maxCps: g[G.C_MAX_CPS], wrapEnabled: g[G.C_WRAP_EN] !== 0,
      conform25: g[G.C_CONFORM] !== 0, shiftMs: g[G.C_SHIFT_MS],
      cueCount: g[G.C_CUE_CNT], wordCount: g[G.C_WORD_CNT],
      activeBoxCount: g[G.C_ACTIVE_BOXES], activeCue: g[G.C_ACTIVE_CUE],
      activeWordIndex: g[G.C_ACTIVE_WORD], activeWordText: activeWordObj ? activeWordObj.text : "--",
      cpsWarnings: g[G.C_CPS_WARNS], overlaps: g[G.C_OVERLAPS], maxLineLen: g[G.C_MAX_LINE_LEN],
      cues, words, boxes, evals: g[G.C_EVALS],
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const g = gU32(); const f = gF32();
    const mode = wasm.get_mode();
    return {
      ready: true, studio: "film_render_studio", milestone: 63,
      mode, modeName: MODES[mode] || "timeline",
      frame: g[G.FRAME], running: g[G.RUN] !== 0, time: +f[G.TIME].toFixed(3),
      hash: hex32(wasm.get_hash()), edges, reducedMotion,
      imports: importCount, exports: exportCount, wasmBytes,
      mcpCommands: g[G.MCP_CMDS], mcpCode: g[G.MCP_CODE],
      timeline: readTimeline(), springs: readSprings(), render: readRender(), captions: readCaptions(),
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
    if (domain === "timeline") wasm.timeline_action(act, arg || 0);
    else if (domain === "springs") wasm.spring_action(act, arg || 0);
    else if (domain === "render") wasm.render_action(act, arg || 0);
    else if (domain === "captions") wasm.captions_action(act, arg || 0);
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
    else if (action === "reset") wasm.init_studio(6300);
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "film_render_studio", version: "1.0.0" }, capabilities: { tools: {} } };
    } else if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      result = { tools: TOOLS };
    } else if (method === "tools/call") {
      const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
      if (name === "get_state") { wasm.mcp_exec(6, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_mode") { const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase()); wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_param") { const pid = resolveParamId(a.id); const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value)); result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] }; }
      else if (name === "timeline_action") { wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readTimeline()) }] }; }
      else if (name === "spring_action") { wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readSprings()) }] }; }
      else if (name === "render_action") { wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readRender()) }] }; }
      else if (name === "captions_action") { wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readCaptions()) }] }; }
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

    const tl = readTimeline(); const sp = readSprings(); const rd = readRender(); const cp = readCaptions();
    setText("k0-v", `${tl.timecode} · ${tl.rateName} · src=${tl.heroSrcFrame}`);
    setText("k1-v", `${sp.regimeName} · ζ=${sp.zeta} · settle=${sp.settleSec}s`);
    setText("k2-v", `${rd.blendName} · ${rd.fnv1aHash64.slice(0, 10)}… · ${rd.pixelsTouched}px`);
    setText("k3-v", `${cp.format} · word="${cp.activeWordText}" · ov=${cp.overlaps}`);

    // Mode 0
    setVal("ctl-t-preset", String(g[G.T_PRESET]));
    setVal("ctl-t-rate", String(g[G.T_RATE]));
    setVal("ctl-t-frame", String(g[G.T_PLAYHEAD])); setText("v-t-frame", `${g[G.T_PLAYHEAD]} (${tl.timecode})`);
    setVal("ctl-t-ease", String(g[G.T_EASE]));
    setVal("ctl-t-oor", String(g[G.T_OOR]));
    setVal("ctl-t-s0", String(g[G.T_SPD_START])); setText("v-t-s0", `${tl.speedStart.toFixed(2)}x`);
    setVal("ctl-t-s1", String(g[G.T_SPD_END])); setText("v-t-s1", `${tl.speedEnd.toFixed(2)}x`);
    setText("btn-t-cycle", `Cycle Guard: ${tl.cycleGuarded ? "TRIPPED" : "CLEAN"}`);
    toggleClass("btn-t-cycle", "fault", tl.cycleGuarded);

    // Mode 1
    setVal("ctl-s-preset", String(g[G.S_PRESET]));
    setVal("ctl-s-origin", String(g[G.S_ORIGIN]));
    setVal("ctl-s-k", String(Math.round(f[G.S_STIFF]))); setText("v-s-k", String(Math.round(f[G.S_STIFF])));
    setVal("ctl-s-c", String(f[G.S_DAMP].toFixed(1))); setText("v-s-c", f[G.S_DAMP].toFixed(1));
    setVal("ctl-s-m", String(f[G.S_MASS].toFixed(1))); setText("v-s-m", f[G.S_MASS].toFixed(1));
    setVal("ctl-s-tr", String(f[G.S_TRAUMA].toFixed(2))); setText("v-s-tr", f[G.S_TRAUMA].toFixed(2));
    setVal("ctl-s-t", String(f[G.S_SCRUB_T].toFixed(2))); setText("v-s-t", `${f[G.S_SCRUB_T].toFixed(2)} s`);

    // Mode 2
    setVal("ctl-r-preset", String(g[G.R_PRESET]));
    setVal("ctl-r-blend", String(g[G.R_BLEND]));
    setVal("ctl-r-shape", String(g[G.R_SHAPE]));
    setVal("ctl-r-ch", String(g[G.R_CHAMFER])); setText("v-r-ch", `${g[G.R_CHAMFER]} px`);
    setVal("ctl-r-rad", String(g[G.R_RADIUS])); setText("v-r-rad", `${g[G.R_RADIUS]} px`);
    setVal("ctl-r-rw", String(g[G.R_RING_W])); setText("v-r-rw", `${g[G.R_RING_W]} px`);
    setVal("ctl-r-op", String(f[G.R_OPACITY].toFixed(2))); setText("v-r-op", f[G.R_OPACITY].toFixed(2));
    setVal("ctl-r-ph", String(g[G.R_PHASE])); setText("v-r-ph", `${g[G.R_PHASE]}°`);
    setText("btn-r-grad", `Gradient: ${rd.gradient ? "ON" : "OFF"}`); toggleClass("btn-r-grad", "warn", rd.gradient);

    // Mode 3
    setVal("ctl-c-preset", String(g[G.C_PRESET]));
    setVal("ctl-c-fmt", String(g[G.C_FMT]));
    setVal("ctl-c-ms", String(g[G.C_TIME_MS])); setText("v-c-ms", `${g[G.C_TIME_MS]} ms`);
    setVal("ctl-c-cpl", String(g[G.C_MAX_CPL])); setText("v-c-cpl", String(g[G.C_MAX_CPL]));
    setVal("ctl-c-lines", String(g[G.C_MAX_LINES])); setText("v-c-lines", String(g[G.C_MAX_LINES]));
    setVal("ctl-c-cps", String(g[G.C_MAX_CPS])); setText("v-c-cps", `${g[G.C_MAX_CPS]} cps`);
    setText("btn-c-wrap", `42-CPL Wrap: ${cp.wrapEnabled ? "ON" : "OFF"}`); toggleClass("btn-c-wrap", "ok", cp.wrapEnabled);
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
    fbPtr = wasm.get_fb_ptr();
    fbW = wasm.get_fb_width();
    fbH = wasm.get_fb_height();
    if (typeof document !== "undefined") {
      fbCanvas = document.createElement("canvas");
      fbCanvas.width = fbW; fbCanvas.height = fbH;
      fbCtx = fbCanvas.getContext("2d");
    }
    wasm.init_studio(6300);
    return { importCount, exportCount, wasmBytes, fbW, fbH, exports: exportsList.map((e) => e.name) };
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

  function drawTimeline() {
    const t = readTimeline();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`TIMELINE & TIMECODE (bm_film_timeline)  ·  ${t.timecode} (${t.rateName})  ·  FRAME=${t.playhead}  ·  SRC=${t.heroSrcFrame}`, 16, 26);
    ctx.fillStyle = t.cycleGuarded ? C.fault : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`precomp_guard=${t.cycleGuarded ? "CYCLIC_PRECOMP_BLOCKED (root->pc_a->pc_b->pc_a)" : `OK (depth=${t.nestDepth})`}  EDL=${t.edlEvents}ev/${t.edlWarps}M2  OTIO=${t.otioClips}clips/${t.otioGaps}gaps`, 16, 44);

    // Top: Multi-Track NLE Timeline
    const ty = 56, th = Math.floor((H - 126) * 0.48);
    panel(16, ty, W - 32, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`MULTI-TRACK COMPOSITION (V0 / V1 Precomp / A0 / C0 · ripple=+${t.rippleOffset}f · OOR=${t.oorName})`, 28, ty + 18);
    const tx0 = 74, tw = W - 106, maxF = 360 + t.rippleOffset;
    const laneH = (th - 42) / 4;
    for (let l = 0; l < 4; l++) {
      const ly = ty + 28 + l * laneH;
      ctx.fillStyle = "#131619"; ctx.fillRect(tx0, ly, tw, laneH - 6);
      ctx.strokeStyle = "#20252a"; ctx.strokeRect(tx0, ly, tw, laneH - 6);
      ctx.fillStyle = C.muted; ctx.fillText(TRACK_TAGS[l], 28, ly + laneH * 0.55);
    }
    const trkCols = [C.signal, C.info, C.ok, C.warn];
    t.clips.forEach((cl) => {
      const lane = TRACK_TAGS.indexOf(cl.track);
      const ly = ty + 30 + lane * laneH;
      const cx = tx0 + (cl.start / maxF) * tw;
      const cw = Math.max(8, (cl.dur / maxF) * tw);
      ctx.fillStyle = cl.isPrecomp && t.cycleGuarded ? "rgba(255,129,118,0.28)" : "rgba(255,113,61,0.16)";
      ctx.fillRect(cx, ly, cw, laneH - 10);
      ctx.strokeStyle = cl.isPrecomp && t.cycleGuarded ? C.fault : trkCols[lane];
      ctx.strokeRect(cx, ly, cw, laneH - 10);
      ctx.fillStyle = C.ink; ctx.fillText(`${cl.name} [${cl.start}..${cl.start + cl.dur}]`, cx + 5, ly + (laneH - 10) * 0.62);
    });
    const phX = tx0 + ((t.playhead % maxF) / maxF) * tw;
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(phX, ty + 24); ctx.lineTo(phX, ty + th - 8); ctx.stroke(); ctx.lineWidth = 1;

    // Bottom Left: Speed-Ramp Source-Frame Curve
    const by = ty + th + 8, bh = H - by - 26, lw = Math.floor((W - 40) * 0.54);
    panel(16, by, lw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`SPEED-RAMP INTEGRAL (${t.easeName}: ${t.speedStart}x -> ${t.speedEnd}x · monotonic source sampling)`, 28, by + 18);
    const gx = 30, gy = by + 28, gw = lw - 28, gh = bh - 44;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    const maxV = Math.max(120, t.remapCurve[63] || 120);
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath();
    t.remapCurve.forEach((v, i) => {
      const px = gx + (i / 63) * gw, py = gy + gh - (v / maxV) * (gh - 8);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = C.sec; ctx.fillText(`t_us=${t.timeUs}  hero_src_frame=${t.heroSrcFrame}  max_remap=${(t.remapCurve[63] || 0).toFixed(1)}f`, gx, by + bh - 8);

    // Bottom Right: Active FrameEvalPlan & CMX EDL / OTIO Metrics
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, by, rw, bh, C.face, t.cycleGuarded ? C.fault : C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("FRAMEEVALPLAN · PRECOMP STACK · CMX EDL / OTIO", rx + 12, by + 18);
    t.activeLayers.slice(0, 5).forEach((lay, i) => {
      const y = by + 36 + i * 18;
      ctx.fillStyle = lay.isPrecomp ? C.info : C.ok;
      ctx.fillText(`${lay.track} clip#${lay.clipId} src=${lay.srcFrame} op=${lay.opacity} depth=${lay.nestDepth}`, rx + 12, y);
    });
    ctx.fillStyle = t.cycleGuarded ? C.fault : C.info;
    ctx.fillText(t.cycleGuarded ? "ERR: CyclicPrecomp { chain: root->pc_a->pc_b->pc_a }" : `CMX 3600 EDL: ${t.edlEvents} events · M2 warps=${t.edlWarps} · OTIO gaps=${t.otioGaps}`, rx + 12, by + bh - 12);
  }

  function drawSprings() {
    const s = readSprings();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`SPRINGS & CHOREOGRAPHY (bm_motion_spring)  ·  ${s.regimeName.toUpperCase()}  ·  ζ=${s.zeta}  ·  SETTLE=${s.settleSec}s  ·  OVERSHOOT=${s.peakOvershootPct}%`, 16, 26);
    ctx.fillStyle = C.ok; ctx.font = MONO_SM;
    ctx.fillText(`k=${s.stiffness}  c=${s.damping}  m=${s.mass}  ω0=${s.w0}  pos(t)=${s.curPos}  vel(t)=${s.curVel}  stagger=${s.originName} (${s.staggerTotalSec}s)`, 16, 44);

    // Top Left: Closed-Form Spring Position & Velocity
    const ty = 56, th = Math.floor((H - 126) * 0.50), lw = Math.floor((W - 40) * 0.54);
    panel(16, ty, lw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("CLOSED-FORM DAMPED HARMONIC SPRING (orange=position, cyan=target 1.0, yellow=cursor)", 28, ty + 18);
    const gx = 28, gy = ty + 28, gw = lw - 24, gh = th - 40;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    const yTarget = gy + gh * 0.38;
    ctx.strokeStyle = "#2b424c"; ctx.beginPath(); ctx.moveTo(gx, yTarget); ctx.lineTo(gx + gw, yTarget); ctx.stroke();
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath();
    s.posCurve.forEach((p, i) => {
      const px = gx + (i / 63) * gw, py = gy + gh - (p / 1.55) * (gh - 8);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke(); ctx.lineWidth = 1;
    const cx = gx + (s.scrubT / 2.0) * gw, cy = gy + gh - (s.curPos / 1.55) * (gh - 8);
    ctx.fillStyle = C.warn; ctx.fillRect(cx - 3, cy - 3, 6, 6);

    // Top Right: Centripetal Catmull-Rom 2D Path
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, ty, rw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`CATMULL-ROM 2D PATH (len=${s.pathLenPx}px · θ=${s.pathAngleDeg}°)`, rx + 12, ty + 18);
    const px0 = rx + 14, py0 = ty + 28, pw = rw - 28, ph = th - 40;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(px0, py0, pw, ph);
    ctx.strokeStyle = C.info; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 48; i++) {
      const x = px0 + s.pathX[i] * pw, y = py0 + s.pathY[i] * ph;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.lineWidth = 1;
    const pIdx = Math.min(47, Math.floor((s.scrubT / 2.0) * 47));
    ctx.fillStyle = C.signal; ctx.fillRect(px0 + s.pathX[pIdx] * pw - 4, py0 + s.pathY[pIdx] * ph - 4, 8, 8);

    // Bottom Left: Stagger Choreography Bars
    const by = ty + th + 8, bh = H - by - 26;
    panel(16, by, lw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`STAGGER CHOREOGRAPHY (${s.originName.toUpperCase()} · 12 ITEMS)`, 28, by + 18);
    const bw = (lw - 32) / 12, bmax = bh - 44;
    for (let i = 0; i < 12; i++) {
      const x = 28 + i * bw, h = Math.max(4, s.staggerProgs[i] * bmax);
      ctx.fillStyle = "#181d22"; ctx.fillRect(x + 2, by + 28, bw - 5, bmax);
      ctx.fillStyle = s.originName === "GoldenSpiral" ? C.signal : C.ok;
      ctx.fillRect(x + 2, by + 28 + bmax - h, bw - 5, h);
    }

    // Bottom Right: Trauma Camera Shake
    panel(rx, by, rw, bh, C.face, s.trauma > 0.7 ? C.warn : C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`TRAUMA CAMERA SHAKE (dx=${s.shakeDx} dy=${s.shakeDy} rot=${s.shakeRotDeg}°)`, rx + 12, by + 18);
    const sx0 = rx + 14, sy0 = by + 28, sw = rw - 28, sh = bh - 40;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(sx0, sy0, sw, sh);
    ctx.strokeStyle = C.warn; ctx.beginPath();
    s.shakeX.forEach((v, i) => {
      const x = sx0 + (i / 31) * sw, y = sy0 + sh * 0.5 - (v / 18) * (sh * 0.45);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.strokeStyle = C.fault; ctx.beginPath();
    s.shakeY.forEach((v, i) => {
      const x = sx0 + (i / 31) * sw, y = sy0 + sh * 0.5 - (v / 14) * (sh * 0.45);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  function drawRender() {
    const r = readRender();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`PROGRAMMATIC FRAME RASTER (bm_frame_render)  ·  ${r.width}×${r.height} RGBA8 IN WASM  ·  BLEND=${r.blendName.toUpperCase()}`, 16, 26);
    ctx.fillStyle = r.deterministicVerified ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`FNV-1a(64)=${r.fnv1aHash64}  cmds=${r.commandsExecuted}  pixels_touched=${r.pixelsTouched}  det_check=${r.deterministicVerified ? "PASS" : "FAIL"}`, 16, 44);

    // Left: Blit LIVE RGBA8 FrameBuffer directly from WASM linear memory!
    const ty = 56, th = H - 84, lw = Math.floor((W - 40) * 0.62);
    panel(16, ty, lw, th, C.face, C.signal);
    if (fbCanvas && fbCtx && memory) {
      const rgba = new Uint8ClampedArray(memory.buffer, fbPtr, fbW * fbH * 4);
      const imgData = new ImageData(new Uint8ClampedArray(rgba), fbW, fbH);
      fbCtx.putImageData(imgData, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(fbCanvas, 24, ty + 26, lw - 16, th - 36);
      ctx.imageSmoothingEnabled = true;
    }
    ctx.fillStyle = C.muted; ctx.fillText(`LIVE WASM RGBA8 LINEAR MEMORY BLIT (${fbW}×${fbH} @ ptr=0x${fbPtr.toString(16)})`, 26, ty + 18);

    // Right: RenderReceipt & Primitive Telemetry
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, ty, rw, th, C.face, C.rule);
    ctx.fillStyle = C.info; ctx.fillText("RENDERRECEIPT & DECLARATIVE FRAMESCENE", rx + 12, ty + 20);
    const lines = [
      `resolution    : ${r.width} x ${r.height} RGBA8`,
      `blend_mode    : BlendMode.${r.blendName}`,
      `active_op     : ${r.shapeName}`,
      `chamfer_px    : ${r.chamferPx} px`,
      `rounded_rad   : ${r.radiusPx} px`,
      `ring_stroke   : ${r.ringStrokePx} px`,
      `opacity       : ${r.opacity}`,
      `overlay_phase : ${r.phaseDeg} deg`,
      `paint_source  : ${r.gradient ? "LinearGradient" : "Solid"}`,
      `commands_exec : ${r.commandsExecuted}`,
      `pixels_touched: ${r.pixelsTouched}`,
      `fnv1a_hash_64 : ${r.fnv1aHash64}`,
      `determinism   : ${r.deterministicVerified ? "BIT-EXACT MATCH" : "MISMATCH"}`,
    ];
    lines.forEach((ln, i) => {
      ctx.fillStyle = ln.includes("fnv1a") ? C.signal : ln.includes("BIT-EXACT") ? C.ok : C.sec;
      ctx.fillText(ln, rx + 12, ty + 44 + i * 20);
    });
  }

  function drawCaptions() {
    const cp = readCaptions();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`KARAOKE CAPTIONS (bm_subtitle_caption)  ·  ${cp.format}  ·  t=${cp.timeMs}ms  ·  ACTIVE="${cp.activeWordText}"`, 16, 26);
    ctx.fillStyle = cp.overlaps === 0 ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`boxes=${cp.activeBoxCount}  overlaps=${cp.overlaps}  cps_warnings=${cp.cpsWarnings} (>${cp.maxCps}cps)  wrap=${cp.wrapEnabled ? `${cp.maxCpl}CPL` : "OFF"}  max_line=${cp.maxLineLen}ch`, 16, 44);

    // Top: 16:9 Broadcast Safe-Area Frame with Collision-Free Stacked Boxes
    const ty = 56, th = Math.floor((H - 126) * 0.56);
    panel(16, ty, W - 32, th, C.face, C.rule);
    const fx = 28, fy = ty + 26, fw = W - 56, fh = th - 36;
    ctx.fillStyle = "#080a0c"; ctx.fillRect(fx, fy, fw, fh);
    ctx.strokeStyle = "#2b3238"; ctx.setLineDash([4, 4]);
    ctx.strokeRect(fx + fw * 0.1, fy + fh * 0.05, fw * 0.8, fh * 0.9);
    ctx.setLineDash([]);
    ctx.fillStyle = C.muted; ctx.fillText(`1920×1080 SAFE-AREA PREVIEW (10% X / 5% Y MARGIN · COLLISION-FREE STACKING)`, 28, ty + 18);

    cp.boxes.forEach((bx) => {
      const rx = fx + (bx.x / 1920) * fw, ry = fy + (bx.y / 1080) * fh;
      const rw = (bx.w / 1920) * fw, rh = Math.max(24, (bx.h / 1080) * fh);
      ctx.fillStyle = bx.cpsWarning ? "rgba(255,129,118,0.22)" : "rgba(14,16,18,0.92)";
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = bx.cpsWarning ? C.fault : C.ok;
      ctx.strokeRect(rx, ry, rw, rh);
      const cueWords = cp.words.filter((w) => w.cueIdx === bx.cueIndex);
      let curX = rx + 8;
      cueWords.forEach((w) => {
        ctx.fillStyle = w.active ? C.signal : w.progress >= 1 ? C.ink : C.muted;
        const txt = w.text + " ";
        if (curX + ctx.measureText(txt).width < rx + rw - 4) {
          ctx.fillText(txt, curX, ry + rh * 0.64);
          curX += ctx.measureText(txt).width;
        }
      });
      ctx.fillStyle = bx.cpsWarning ? C.fault : C.info;
      ctx.fillText(`${bx.cps} cps${bx.cpsWarning ? "!" : ""}`, rx + rw + 6, ry + rh * 0.64);
    });

    // Bottom: Cue & CPS Reading-Speed Audit Table
    const by = ty + th + 8, bh = H - by - 26;
    panel(16, by, W - 32, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`CUE TIMELINE & CPS READING-SPEED AUDIT (conform25=${cp.conform25} · shift=+${cp.shiftMs}ms)`, 28, by + 18);
    cp.cues.forEach((cue, i) => {
      const y = by + 36 + i * 24;
      const col = cue.phase === "Active" ? C.signal : cue.phase === "Entering" || cue.phase === "Exiting" ? C.warn : C.muted;
      ctx.fillStyle = col; ctx.fillText(`[${cue.phase.padEnd(8, " ")}]`, 28, y);
      ctx.fillStyle = C.ink; ctx.fillText(`cue#${i + 1} ${cue.startMs}..${cue.endMs}ms  lines=${cue.lines}  max=${cue.maxLineLen}ch  "${cue.words.join(" ").slice(0, 44)}"`, 108, y);
      ctx.fillStyle = cue.cpsWarning ? C.fault : C.ok;
      ctx.fillText(cue.cpsWarning ? "CPS WARN" : "CPS OK", W - 110, y);
    });
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawTimeline();
    else if (mode === 1) drawSprings();
    else if (mode === 2) drawRender();
    else drawCaptions();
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
    bindSel("ctl-t-preset", "timeline_preset"); bindSel("ctl-t-rate", "timeline_rate");
    bind("ctl-t-frame", "timeline_frame"); bindSel("ctl-t-ease", "timeline_ease");
    bindSel("ctl-t-oor", "timeline_oor"); bind("ctl-t-s0", "timeline_speed_start"); bind("ctl-t-s1", "timeline_speed_end");
    $("btn-t-rate").addEventListener("click", () => runAction("timeline", 6, 0));
    $("btn-t-df").addEventListener("click", () => runAction("timeline", 3, 0));
    $("btn-t-prev").addEventListener("click", () => runAction("timeline", 2, 0));
    $("btn-t-next").addEventListener("click", () => runAction("timeline", 1, 1));
    $("btn-t-cycle").addEventListener("click", () => runAction("timeline", 4, 0));
    $("btn-t-ripple").addEventListener("click", () => runAction("timeline", 5, 0));

    // Mode 1
    bindSel("ctl-s-preset", "spring_preset"); bindSel("ctl-s-origin", "spring_origin");
    bind("ctl-s-k", "spring_stiffness"); bind("ctl-s-c", "spring_damping");
    bind("ctl-s-m", "spring_mass"); bind("ctl-s-tr", "spring_trauma"); bind("ctl-s-t", "spring_scrub_t");
    $("btn-s-under").addEventListener("click", () => runAction("springs", 1, 0));
    $("btn-s-crit").addEventListener("click", () => runAction("springs", 2, 0));
    $("btn-s-over").addEventListener("click", () => runAction("springs", 3, 0));
    $("btn-s-shake").addEventListener("click", () => runAction("springs", 4, 0));
    $("btn-s-orig").addEventListener("click", () => runAction("springs", 5, 0));
    $("btn-s-replay").addEventListener("click", () => runAction("springs", 6, 0));

    // Mode 2
    bindSel("ctl-r-preset", "render_preset"); bindSel("ctl-r-blend", "render_blend");
    bindSel("ctl-r-shape", "render_shape"); bind("ctl-r-ch", "render_chamfer");
    bind("ctl-r-rad", "render_radius"); bind("ctl-r-rw", "render_ring_w");
    bind("ctl-r-op", "render_opacity"); bind("ctl-r-ph", "render_phase");
    $("btn-r-blend").addEventListener("click", () => runAction("render", 1, 0));
    $("btn-r-shape").addEventListener("click", () => runAction("render", 2, 0));
    $("btn-r-det").addEventListener("click", () => runAction("render", 3, 0));
    $("btn-r-grad").addEventListener("click", () => runAction("render", 5, 0));

    // Mode 3
    bindSel("ctl-c-preset", "caption_preset"); bindSel("ctl-c-fmt", "caption_format");
    bind("ctl-c-ms", "caption_time_ms"); bind("ctl-c-cpl", "caption_max_cpl");
    bind("ctl-c-lines", "caption_max_lines"); bind("ctl-c-cps", "caption_max_cps");
    $("btn-c-wrap").addEventListener("click", () => runAction("captions", 2, 0));
    $("btn-c-fmt").addEventListener("click", () => runAction("captions", 1, 0));
    $("btn-c-stack").addEventListener("click", () => runAction("captions", 4, 0));
    $("btn-c-step").addEventListener("click", () => runAction("captions", 3, 0));
    $("btn-c-conf").addEventListener("click", () => runAction("captions", 5, 0));
    $("btn-c-shift").addEventListener("click", () => runAction("captions", 6, 0));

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
      const resp = await fetch("film_render_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      attachWasm(await resp.arrayBuffer());
      const urlMode = qs.get("mode");
      if (urlMode !== null && /^[0-3]$/.test(urlMode)) wasm.set_mode(Number(urlMode));
      if (reducedMotion) wasm.set_run(0);
      setText("b-imports", String(importCount));
      setText("b-bytes", `${(wasmBytes / 1024).toFixed(1)} KB`);
      setText("b-exports", String(exportCount));
      setText("b-fb", `${fbW}x${fbH}`);
      syncDom();
      const out = $("mcp-out");
      if (out) out.textContent = JSON.stringify({ ready: true, protocolVersion: "2024-11-05", studio: "film_render_studio", tools: TOOLS.map((x) => x.name) }, null, 2);
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) { el.style.display = "block"; el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`; }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
