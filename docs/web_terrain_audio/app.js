(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["terrain", "bvh", "audio", "flex"];
  const MODE_LABELS = ["Terrain Erosion", "BVH Raycast", "Audio Graph", "Flexbox Playground"];
  const WAVE_NAMES = ["Sine", "Saw", "Square", "Triangle"];
  const JUST_NAMES = ["flex-start", "center", "flex-end", "space-between", "space-around"];
  const ALIGN_NAMES = ["flex-start", "center", "flex-end", "stretch"];

  const PARAM_IDS = {
    rain: 0, rainfall: 0,
    talus: 1,
    snow: 2, snow_line: 2,
    yaw: 3,
    pitch: 4,
    ray_el: 5, rayel: 5,
    freq: 6, frequency: 6,
    cutoff: 7, filter_cutoff: 7,
    res: 8, resonance: 8,
    waveform: 9, wf: 9,
    atk: 10, attack: 10,
    dec: 11, decay: 11,
    sus: 12, sustain: 12,
    rel: 13, release: 13,
    flex_dir: 14, dir: 14,
    flex_wrap: 15, wrap: 15,
    flex_just: 16, justify: 16,
    flex_align: 17, align: 17,
    flex_gap: 18, gap: 18,
    flex_cnt: 19, items: 19,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    RAIN: 4, TALUS: 5, SNOW_LINE: 6, YAW: 7, PITCH: 8, RAY_EL: 9,
    FREQ: 10, CUTOFF: 11, RES: 12, WF: 13, ATK: 14, DEC: 15, SUS: 16, REL: 17,
    F_DIR: 18, F_WRAP: 19, F_JUST: 20, F_ALIGN: 21, F_GAP: 22, F_CNT: 23,
    ERODE_STEPS: 24, TERR_AVG: 25, SLOPE_MAX: 26, SNOW_FRAC: 27, FLOW_SUM: 28, SED_MOVED: 29,
    BVH_NODES: 30, BVH_HITS: 31, BVH_AABB: 32, BVH_TRIS_T: 33, BVH_NEAR_T: 34,
    AUDIO_RMS: 35, AUDIO_PEAK: 36, AUDIO_ENV: 37,
    FLEX_LINES: 38, FLEX_USED: 39, FLEX_OVER: 40,
    MCP_CMDS: 41, MCP_CODE: 42, MCP_OP: 43, CLICKS: 44,
  };

  let wasm = null;
  let memory = null;
  let wasmBytes = 0;
  let importCount = 0;
  let exportCount = 0;
  let TS = 16;
  let TRI_N = 16;
  let RAY_N = 16;
  let WAVE_N = 64;
  let ENV_N = 32;
  let W = 960;
  let H = 600;
  let dpr = 1;
  let lastTs = 0;
  let dragging = false;
  let lastPx = 0;
  let lastPy = 0;

  let audioCtx = null;
  let audioOsc = null;
  let audioFilter = null;
  let audioGain = null;
  let audioPlaying = false;

  function hexHash(h) {
    return "0x" + (h >>> 0).toString(16).padStart(8, "0");
  }

  function tel() {
    return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 48);
  }

  function setText(id, text) {
    const el = $(id);
    if (el) el.textContent = text;
  }

  function setVal(id, v) {
    const el = $(id);
    if (el && String(el.value) !== String(v)) el.value = v;
  }

  function toggleClass(id, cls, on) {
    const el = $(id);
    if (el && el.classList) el.classList.toggle(cls, Boolean(on));
  }

  function readFlexRects() {
    const cnt = wasm.get_flex_count();
    const buf = new Float32Array(memory.buffer, wasm.get_flex_ptr(), cnt * 6);
    const out = [];
    for (let i = 0; i < cnt; i++) {
      const o = i * 6;
      out.push({
        id: i,
        x: Number(buf[o].toFixed(1)),
        y: Number(buf[o + 1].toFixed(1)),
        w: Number(buf[o + 2].toFixed(1)),
        h: Number(buf[o + 3].toFixed(1)),
        line: Math.round(buf[o + 4]),
        grow: Number(buf[o + 5].toFixed(1)),
      });
    }
    return out;
  }

  const TOOLS = [
    { name: "set_param", description: "Update simulation param (rain, talus, snow_line, yaw, pitch, ray_el, freq, cutoff, res, wf, atk, dec, sus, rel, flex_dir, flex_wrap, flex_just, flex_align, flex_gap, flex_cnt)", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "set_mode", description: "Switch view mode (0..3 or terrain/bvh/audio/flex)", inputSchema: { type: "object", properties: { mode: { type: ["number", "string"] } }, required: ["mode"] } },
    { name: "erode", description: "Run hydraulic + thermal erosion iterations on heightfield", inputSchema: { type: "object", properties: { iters: { type: "number" } } } },
    { name: "step", description: "Advance simulation time by dt seconds", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
    { name: "get_state", description: "Return deterministic simulation snapshot, flex rects, and FNV-1a hash", inputSchema: { type: "object", properties: {} } },
    { name: "reset", description: "Reset studio state to default seed", inputSchema: { type: "object", properties: {} } },
  ];

  function buildSnapshot() {
    const t = tel();
    const mode = wasm.get_mode();
    return {
      studio: "terrain_audio_studio",
      protocolVersion: "2024-11-05",
      imports: importCount,
      exports: exportCount,
      wasmBytes,
      mode,
      modeName: MODES[mode] || "terrain",
      frame: Math.round(t[TEL.FRAME]),
      running: t[TEL.RUN] > 0.5,
      time: Number(t[TEL.TIME].toFixed(3)),
      hash: hexHash(wasm.get_hash()),
      terrain: {
        size: TS,
        erosionSteps: Math.round(t[TEL.ERODE_STEPS]),
        avgHeight: Number(t[TEL.TERR_AVG].toFixed(3)),
        maxSlope: Number(t[TEL.SLOPE_MAX].toFixed(3)),
        snowFrac: Number(t[TEL.SNOW_FRAC].toFixed(3)),
        flowSum: Number(t[TEL.FLOW_SUM].toFixed(2)),
        sedimentMoved: Number(t[TEL.SED_MOVED].toFixed(3)),
      },
      bvh: {
        nodes: Math.round(t[TEL.BVH_NODES]),
        tris: TRI_N,
        rays: RAY_N,
        hits: Math.round(t[TEL.BVH_HITS]),
        aabbTests: Math.round(t[TEL.BVH_AABB]),
        triTests: Math.round(t[TEL.BVH_TRIS_T]),
        nearestT: Number(t[TEL.BVH_NEAR_T].toFixed(3)),
      },
      audio: {
        waveform: WAVE_NAMES[Math.round(t[TEL.WF])] || "Saw",
        freq: Math.round(t[TEL.FREQ]),
        cutoff: Math.round(t[TEL.CUTOFF]),
        res: Number(t[TEL.RES].toFixed(2)),
        rms: Number(t[TEL.AUDIO_RMS].toFixed(3)),
        peak: Number(t[TEL.AUDIO_PEAK].toFixed(3)),
        env: Number(t[TEL.AUDIO_ENV].toFixed(3)),
        playing: audioPlaying,
      },
      flex: {
        direction: t[TEL.F_DIR] > 0.5 ? "column" : "row",
        wrap: t[TEL.F_WRAP] > 0.5 ? "wrap" : "nowrap",
        justify: JUST_NAMES[Math.round(t[TEL.F_JUST])] || "flex-start",
        align: ALIGN_NAMES[Math.round(t[TEL.F_ALIGN])] || "center",
        gap: Math.round(t[TEL.F_GAP]),
        lines: Math.round(t[TEL.FLEX_LINES]),
        usedMain: Number(t[TEL.FLEX_USED].toFixed(1)),
        overflow: Number(t[TEL.FLEX_OVER].toFixed(1)),
        rects: readFlexRects(),
      },
      mcp: {
        cmds: Math.round(t[TEL.MCP_CMDS]),
        lastCode: Math.round(t[TEL.MCP_CODE]),
        lastOp: Math.round(t[TEL.MCP_OP]),
      },
    };
  }

  function resolveParamId(key) {
    if (typeof key === "number" && Number.isFinite(key)) return key | 0;
    const s = String(key || "").trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(PARAM_IDS, s) ? PARAM_IDS[s] : -1;
  }

  function resolveMode(m) {
    if (typeof m === "number" && Number.isFinite(m)) {
      const n = m | 0;
      return n >= 0 && n <= 3 ? n : -1;
    }
    const s = String(m || "").trim().toLowerCase();
    const idx = MODES.indexOf(s);
    if (idx >= 0) return idx;
    const num = Number(s);
    return Number.isInteger(num) && num >= 0 && num <= 3 ? num : -1;
  }

  function writeMcpBuf(text) {
    const enc = new TextEncoder().encode(String(text || ""));
    const cap = 1024;
    const n = Math.min(enc.length, cap);
    const dst = new Uint8Array(memory.buffer, wasm.get_mcp_buf_ptr(), cap);
    dst.set(enc.subarray(0, n));
    return n;
  }

  function handleMcp(input) {
    let req;
    const raw = typeof input === "string" ? input : JSON.stringify(input || {});
    try {
      req = typeof input === "string" ? JSON.parse(input) : input;
    } catch (_) {
      const n = writeMcpBuf(raw);
      const code = wasm.mcp_parse_buf(n);
      syncDom();
      return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error", wasmCode: code } };
    }
    const id = req && req.id !== undefined ? req.id : null;
    const method = req && typeof req.method === "string" ? req.method : "";
    const n = writeMcpBuf(raw);
    const wasmCode = wasm.mcp_parse_buf(n);

    if (method === "initialize") {
      wasm.mcp_exec(1, 0, 0);
      syncDom();
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "terrain_audio_studio", version: "1.0.0", wasmCode },
        },
      };
    }
    if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      syncDom();
      return { jsonrpc: "2.0", id, result: { tools: TOOLS, wasmCode } };
    }
    if (method === "tools/call") {
      const params = (req && req.params) || {};
      const name = String(params.name || "");
      const args = params.arguments || {};
      if (name === "set_param") {
        const pid = resolveParamId(args.id);
        const val = Number(args.value);
        const c = wasm.mcp_exec(3, pid >= 0 ? pid : 99, Number.isFinite(val) ? val : 0);
        syncAudioNodes();
        syncDom();
        return c === 200
          ? { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } }
          : { jsonrpc: "2.0", id, error: { code: -32602, message: "Unknown param", wasmCode: c } };
      }
      if (name === "set_mode") {
        const m = resolveMode(args.mode);
        if (m < 0) {
          syncDom();
          return { jsonrpc: "2.0", id, error: { code: -32602, message: "Invalid mode", wasmCode: 400 } };
        }
        const c = wasm.mcp_exec(7, m, 0);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "erode") {
        const iters = Number(args.iters);
        const c = wasm.mcp_exec(8, 0, Number.isFinite(iters) && iters > 0 ? iters : 4);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "step") {
        const dt = Number(args.dt);
        const c = wasm.mcp_exec(4, 0, Number.isFinite(dt) ? dt : 0.05);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "reset") {
        const c = wasm.mcp_exec(5, 0, 0);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "get_state") {
        const c = wasm.mcp_exec(6, 0, 0);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      const c = wasm.mcp_exec(99, 0, 0);
      syncDom();
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}`, wasmCode: c } };
    }
    syncDom();
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}`, wasmCode } };
  }

  function syncAudioNodes() {
    if (!audioPlaying || !audioCtx || !wasm) return;
    const t = tel();
    const now = audioCtx.currentTime;
    const wfTypes = ["sine", "sawtooth", "square", "triangle"];
    audioOsc.type = wfTypes[Math.round(t[TEL.WF]) % 4] || "sawtooth";
    audioOsc.frequency.setTargetAtTime(t[TEL.FREQ], now, 0.02);
    audioFilter.frequency.setTargetAtTime(t[TEL.CUTOFF], now, 0.02);
    audioFilter.Q.setTargetAtTime(0.6 + t[TEL.RES] * 14, now, 0.02);
    audioGain.gain.setTargetAtTime(0.14 * Math.max(0.08, t[TEL.AUDIO_ENV]), now, 0.03);
  }

  function toggleWebAudio() {
    if (!wasm || typeof window === "undefined") return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioPlaying) {
      if (!audioCtx) {
        audioCtx = new AC();
        audioOsc = audioCtx.createOscillator();
        audioFilter = audioCtx.createBiquadFilter();
        audioFilter.type = "lowpass";
        audioGain = audioCtx.createGain();
        audioGain.gain.value = 0.0;
        audioOsc.connect(audioFilter);
        audioFilter.connect(audioGain);
        audioGain.connect(audioCtx.destination);
        audioOsc.start();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      audioPlaying = true;
      syncAudioNodes();
    } else {
      audioPlaying = false;
      if (audioGain && audioCtx) audioGain.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.02);
    }
    syncDom();
  }

  const api = {
    version: "1.0.0",
    protocolVersion: "2024-11-05",
    snapshot() { return wasm ? buildSnapshot() : { ok: false, status: "NOT_READY" }; },
    listTools() { return TOOLS.slice(); },
    setParam(key, val) {
      if (!wasm) return { ok: false, status: "NOT_READY" };
      const id = resolveParamId(key);
      if (id < 0) return { ok: false, status: "ERR_UNKNOWN_PARAM", key };
      wasm.set_param(id, Number(val));
      syncAudioNodes();
      syncDom();
      return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()), snapshot: buildSnapshot() };
    },
    dispatch(action, payload) {
      if (!wasm) return { ok: false, status: "NOT_READY" };
      const a = String(action || "").trim().toLowerCase();
      if (a === "mode" || a === "navigate") {
        const m = resolveMode(payload);
        if (m < 0) return { ok: false, status: "ERR_MODE", payload };
        wasm.set_mode(m);
        syncDom();
        return { ok: true, status: "OK", mode: m, modeName: MODES[m], hash: hexHash(wasm.get_hash()) };
      }
      if (a === "run" || a === "pause" || a === "toggle_run") {
        const next = a === "run" ? 1 : a === "pause" ? 0 : (tel()[TEL.RUN] > 0.5 ? 0 : 1);
        wasm.set_running(next);
        syncDom();
        return { ok: true, status: "OK", running: Boolean(next) };
      }
      if (a === "erode") {
        const n = Number(payload && payload.iters !== undefined ? payload.iters : payload);
        wasm.erode_step(Number.isFinite(n) && n > 0 ? Math.round(n) : 4);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()), steps: Math.round(tel()[TEL.ERODE_STEPS]) };
      }
      if (a === "trigger_note") {
        const f = Number(payload);
        wasm.trigger_note(Number.isFinite(f) ? f : 0);
        syncAudioNodes();
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "rebuild_bvh") {
        wasm.rebuild_bvh();
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "step") {
        const dt = Number(payload && payload.dt !== undefined ? payload.dt : payload);
        wasm.mcp_exec(4, 0, Number.isFinite(dt) && dt > 0 ? dt : 0.05);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()), frame: Math.round(tel()[TEL.FRAME]) };
      }
      if (a === "reset") {
        wasm.init_studio(33001);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "orbit" && payload) {
        wasm.orbit(Number(payload.dx) || 0, Number(payload.dy) || 0);
        syncDom();
        return { ok: true, status: "OK", yaw: Number(tel()[TEL.YAW].toFixed(3)), pitch: Number(tel()[TEL.PITCH].toFixed(3)) };
      }
      if (a === "set_param" && payload) return api.setParam(payload.id, payload.value);
      return { ok: false, status: "ERR_UNKNOWN_ACTION", action };
    },
    callMcp(req) {
      if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "WASM not ready" } };
      const resp = handleMcp(req);
      const out = $("mcp-out");
      if (out) out.textContent = JSON.stringify(resp, null, 2);
      return resp;
    },
  };

  if (typeof window !== "undefined") window.__bloodmagic = api;

  function syncDom() {
    if (!wasm) return;
    const t = tel();
    const mode = wasm.get_mode();
    setText("b-hash", hexHash(wasm.get_hash()));
    setText("mode-badge", MODE_LABELS[mode] || MODE_LABELS[0]);
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      toggleClass(`grp-${i}`, "active", i === mode);
      const tab = $(`mode-${i}`);
      if (tab && tab.setAttribute) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
    }
    const running = t[TEL.RUN] > 0.5;
    setText("btn-run", running ? "Pause" : "Resume");
    toggleClass("btn-run", "active", running);
    setText("btn-audio-play", audioPlaying ? "Stop WebAudio" : "Play WebAudio");
    toggleClass("btn-audio-play", "accent", !audioPlaying);

    setText("val-rain", t[TEL.RAIN].toFixed(2)); setVal("ctl-rain", t[TEL.RAIN]);
    setText("val-talus", t[TEL.TALUS].toFixed(2)); setVal("ctl-talus", t[TEL.TALUS]);
    setText("val-snow", t[TEL.SNOW_LINE].toFixed(2)); setVal("ctl-snow", t[TEL.SNOW_LINE]);
    setText("val-rayel", `${t[TEL.RAY_EL].toFixed(2)} rad`); setVal("ctl-rayel", t[TEL.RAY_EL]);
    setText("val-yaw", `${t[TEL.YAW].toFixed(2)} rad`); setVal("ctl-yaw", t[TEL.YAW]);
    setText("val-pitch", `${t[TEL.PITCH].toFixed(2)} rad`); setVal("ctl-pitch", t[TEL.PITCH]);

    const wf = Math.round(t[TEL.WF]) % 4;
    setText("val-wf", WAVE_NAMES[wf]); setVal("ctl-wf", wf);
    setText("val-freq", `${Math.round(t[TEL.FREQ])} Hz`); setVal("ctl-freq", Math.round(t[TEL.FREQ]));
    setText("val-cutoff", `${Math.round(t[TEL.CUTOFF])} Hz`); setVal("ctl-cutoff", Math.round(t[TEL.CUTOFF]));
    setText("val-res", t[TEL.RES].toFixed(2)); setVal("ctl-res", t[TEL.RES]);
    setText("val-atk", `${t[TEL.ATK].toFixed(2)} s`); setVal("ctl-atk", t[TEL.ATK]);
    setText("val-dec", `${t[TEL.DEC].toFixed(2)} s`); setVal("ctl-dec", t[TEL.DEC]);
    setText("val-sus", t[TEL.SUS].toFixed(2)); setVal("ctl-sus", t[TEL.SUS]);
    setText("val-rel", `${t[TEL.REL].toFixed(2)} s`); setVal("ctl-rel", t[TEL.REL]);

    const fd = t[TEL.F_DIR] > 0.5 ? 1 : 0;
    const fw = t[TEL.F_WRAP] > 0.5 ? 1 : 0;
    const fj = Math.round(t[TEL.F_JUST]);
    const fa = Math.round(t[TEL.F_ALIGN]);
    setText("val-fdir", fd ? "column" : "row"); setVal("ctl-fdir", fd);
    setText("val-fwrap", fw ? "wrap" : "nowrap"); setVal("ctl-fwrap", fw);
    setText("val-fjust", JUST_NAMES[fj] || "flex-start"); setVal("ctl-fjust", fj);
    setText("val-falign", ALIGN_NAMES[fa] || "center"); setVal("ctl-falign", fa);
    setText("val-fgap", `${Math.round(t[TEL.F_GAP])} px`); setVal("ctl-fgap", Math.round(t[TEL.F_GAP]));
    setText("val-fcnt", String(Math.round(t[TEL.F_CNT]))); setVal("ctl-fcnt", Math.round(t[TEL.F_CNT]));

    setText("m0-v", `${t[TEL.TERR_AVG].toFixed(2)} / ${(t[TEL.SNOW_FRAC] * 100).toFixed(1)}%`);
    setText("m1-v", `${Math.round(t[TEL.BVH_HITS])}/${RAY_N} · ${Math.round(t[TEL.BVH_AABB])}`);
    setText("m2-v", `${t[TEL.AUDIO_RMS].toFixed(2)} / ${t[TEL.AUDIO_ENV].toFixed(2)}`);
    setText("m3-v", `${Math.round(t[TEL.FLEX_LINES])} / ${Math.round(t[TEL.FLEX_USED])} px`);
    setText("mcp-status", `CODE ${Math.round(t[TEL.MCP_CODE])}`);
  }

  function resize() {
    if (!stage || !stage.parentElement) return;
    const rect = stage.parentElement.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(320, Math.round(rect.width));
    H = Math.max(240, Math.round(rect.height));
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function project3(wx, wy, wz, yaw, pitch, scale) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const rx = wx * cy + wz * sy;
    const rz0 = -wx * sy + wz * cy;
    const ry = wy * cp - rz0 * sp;
    const rz = wy * sp + rz0 * cp + 12.5;
    const inv = 1 / Math.max(2.0, rz);
    return { x: W * 0.5 + rx * inv * scale, y: H * 0.58 - ry * inv * scale, z: rz };
  }

  function drawBg() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#070c14");
    g.addColorStop(1, "#0b1320");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(82, 178, 207, 0.06)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  }

  function drawTerrain() {
    const t = tel();
    const yaw = t[TEL.YAW], pitch = t[TEL.PITCH];
    const scale = Math.min(W, H) * 1.42;
    const cells = new Float32Array(memory.buffer, wasm.get_terrain_ptr(), TS * TS * 4);
    const grid = [];
    for (let gz = 0; gz < TS; gz++) {
      const row = [];
      for (let gx = 0; gx < TS; gx++) {
        const o = (gz * TS + gx) * 4;
        const h = cells[o], slope = cells[o + 1], snow = cells[o + 2], flow = cells[o + 3];
        const wx = (gx / (TS - 1) - 0.5) * 8.4;
        const wz = (gz / (TS - 1) - 0.5) * 8.4;
        const p = project3(wx, h * 3.1 - 0.9, wz, yaw, pitch, scale);
        row.push({ ...p, h, slope, snow, flow });
      }
      grid.push(row);
    }

    const quads = [];
    for (let gz = 0; gz < TS - 1; gz++) {
      for (let gx = 0; gx < TS - 1; gx++) {
        const a = grid[gz][gx], b = grid[gz][gx + 1], c = grid[gz + 1][gx + 1], d = grid[gz + 1][gx];
        quads.push({
          a, b, c, d,
          z: (a.z + b.z + c.z + d.z) * 0.25,
          h: (a.h + b.h + c.h + d.h) * 0.25,
          slope: (a.slope + b.slope + c.slope + d.slope) * 0.25,
          snow: (a.snow + b.snow + c.snow + d.snow) * 0.25,
          flow: (a.flow + b.flow + c.flow + d.flow) * 0.25,
        });
      }
    }
    quads.sort((u, v) => v.z - u.z);
    for (let i = 0; i < quads.length; i++) {
      const q = quads[i];
      let r = 18 + q.h * 52 + q.slope * 42;
      let g = 34 + q.h * 74 + q.flow * 58;
      let b = 46 + q.h * 84 + q.flow * 110;
      if (q.snow > 0.1) {
        const s = Math.min(1, q.snow * 1.15);
        r = r * (1 - s) + 216 * s;
        g = g * (1 - s) + 236 * s;
        b = b * (1 - s) + 245 * s;
      }
      ctx.fillStyle = `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},0.90)`;
      ctx.strokeStyle = q.flow > 0.45 ? "rgba(82, 198, 232, 0.58)" : "rgba(140, 205, 225, 0.18)";
      ctx.lineWidth = q.flow > 0.45 ? 1.1 : 0.6;
      ctx.beginPath();
      ctx.moveTo(q.a.x, q.a.y); ctx.lineTo(q.b.x, q.b.y); ctx.lineTo(q.c.x, q.c.y); ctx.lineTo(q.d.x, q.d.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawBvh() {
    const t = tel();
    const yaw = t[TEL.YAW], pitch = t[TEL.PITCH];
    const scale = Math.min(W, H) * 1.32;
    const tris = new Float32Array(memory.buffer, wasm.get_bvh_tris_ptr(), TRI_N * 9);
    const nCnt = wasm.get_bvh_node_count();
    const nodes = new Float32Array(memory.buffer, wasm.get_bvh_nodes_ptr(), nCnt * 8);
    const rays = new Float32Array(memory.buffer, wasm.get_bvh_rays_ptr(), RAY_N * 10);

    // Draw BVH internal AABBs (levels 0..6) subtly
    const edges = [[0,1],[1,3],[3,2],[2,0],[4,5],[5,7],[7,6],[6,4],[0,4],[1,5],[2,6],[3,7]];
    for (let i = 0; i < Math.min(15, nCnt); i++) {
      const o = i * 8;
      const mnx = nodes[o], mny = nodes[o + 1] - 0.9, mnz = nodes[o + 2];
      const mxx = nodes[o + 3], mxy = nodes[o + 4] - 0.9, mxz = nodes[o + 5];
      const corners = [
        project3(mnx, mny, mnz, yaw, pitch, scale), project3(mxx, mny, mnz, yaw, pitch, scale),
        project3(mnx, mxy, mnz, yaw, pitch, scale), project3(mxx, mxy, mnz, yaw, pitch, scale),
        project3(mnx, mny, mxz, yaw, pitch, scale), project3(mxx, mny, mxz, yaw, pitch, scale),
        project3(mnx, mxy, mxz, yaw, pitch, scale), project3(mxx, mxy, mxz, yaw, pitch, scale),
      ];
      ctx.strokeStyle = i === 0 ? "rgba(82, 178, 207, 0.55)" : "rgba(94, 199, 157, 0.22)";
      ctx.lineWidth = i === 0 ? 1.2 : 0.7;
      for (let e = 0; e < edges.length; e++) {
        const a = corners[edges[e][0]], b = corners[edges[e][1]];
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }

    // Triangles
    for (let i = 0; i < TRI_N; i++) {
      const o = i * 9;
      const a = project3(tris[o], tris[o + 1] - 0.9, tris[o + 2], yaw, pitch, scale);
      const b = project3(tris[o + 3], tris[o + 4] - 0.9, tris[o + 5], yaw, pitch, scale);
      const c = project3(tris[o + 6], tris[o + 7] - 0.9, tris[o + 8], yaw, pitch, scale);
      ctx.fillStyle = "rgba(42, 92, 118, 0.42)";
      ctx.strokeStyle = "rgba(140, 215, 238, 0.42)";
      ctx.lineWidth = 0.85;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    // Probe rays + hit points
    for (let i = 0; i < RAY_N; i++) {
      const o = i * 10;
      const ox = rays[o], oy = rays[o + 1], oz = rays[o + 2];
      const dx = rays[o + 3], dy = rays[o + 4], dz = rays[o + 5];
      const ht = rays[o + 6];
      const dist = ht > 0 ? ht : 11.0;
      const ex = ox + dx * dist, ey = oy + dy * dist, ez = oz + dz * dist;
      const p0 = project3(ox, oy - 0.9, oz, yaw, pitch, scale);
      const p1 = project3(ex, ey - 0.9, ez, yaw, pitch, scale);
      ctx.strokeStyle = ht > 0 ? "rgba(217, 155, 82, 0.82)" : "rgba(142, 167, 184, 0.30)";
      ctx.lineWidth = ht > 0 ? 1.4 : 0.8;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      if (ht > 0) {
        ctx.fillStyle = "#5ec79d";
        ctx.beginPath(); ctx.arc(p1.x, p1.y, 4.0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawAudio() {
    const t = tel();
    const wave = new Float32Array(memory.buffer, wasm.get_audio_wave_ptr(), WAVE_N * 2);
    const env = new Float32Array(memory.buffer, wasm.get_audio_env_ptr(), ENV_N);
    const pad = 28;
    const topH = Math.round(H * 0.48);
    const envY = topH + 34;
    const envH = H - envY - 46;

    // Waveform frame
    ctx.strokeStyle = "rgba(140, 205, 225, 0.16)";
    ctx.strokeRect(pad, 44, W - pad * 2, topH - 44);
    const midY = 44 + (topH - 44) * 0.5;
    ctx.beginPath(); ctx.moveTo(pad, midY); ctx.lineTo(W - pad, midY); ctx.stroke();

    // Raw osc trace
    ctx.strokeStyle = "rgba(142, 167, 184, 0.42)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < WAVE_N; i++) {
      const x = pad + (i / (WAVE_N - 1)) * (W - pad * 2);
      const y = midY - wave[i * 2] * (topH - 64) * 0.42;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Filtered trace
    ctx.strokeStyle = "#52b2cf";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < WAVE_N; i++) {
      const x = pad + (i / (WAVE_N - 1)) * (W - pad * 2);
      const y = midY - wave[i * 2 + 1] * (topH - 64) * 0.42;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // ADSR Envelope curve
    ctx.strokeStyle = "rgba(140, 205, 225, 0.16)";
    ctx.strokeRect(pad, envY, W - pad * 2, envH);
    ctx.fillStyle = "rgba(94, 199, 157, 0.14)";
    ctx.strokeStyle = "#5ec79d";
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(pad, envY + envH);
    for (let i = 0; i < ENV_N; i++) {
      const x = pad + (i / (ENV_N - 1)) * (W - pad * 2);
      const y = envY + envH - env[i] * (envH - 12) - 4;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W - pad, envY + envH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Live meters
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "rgba(232, 241, 246, 0.80)";
    ctx.fillText(`OSC: ${WAVE_NAMES[Math.round(t[TEL.WF])]} ${Math.round(t[TEL.FREQ])} Hz  ·  SVF LP ${Math.round(t[TEL.CUTOFF])} Hz (Q=${t[TEL.RES].toFixed(2)})  ·  WEBAUDIO: ${audioPlaying ? "ON" : "IDLE"}`, pad, 36);
    ctx.fillText(`ADSR ENVELOPE  ·  RMS ${t[TEL.AUDIO_RMS].toFixed(3)}  ·  PEAK ${t[TEL.AUDIO_PEAK].toFixed(3)}  ·  ENV ${t[TEL.AUDIO_ENV].toFixed(3)}`, pad, envY - 8);
  }

  function drawFlex() {
    const t = tel();
    const rects = readFlexRects();
    const cW = 560, cH = 280;
    const scale = Math.min((W - 64) / cW, (H - 110) / cH);
    const ox = (W - cW * scale) * 0.5;
    const oy = (H - cH * scale) * 0.5 + 8;

    // Outer flex container
    ctx.fillStyle = "rgba(10, 17, 28, 0.90)";
    ctx.strokeStyle = "rgba(82, 178, 207, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.fillRect(ox, oy, cW * scale, cH * scale);
    ctx.strokeRect(ox, oy, cW * scale, cH * scale);

    const palette = ["#3c99b8", "#5ec79d", "#d99b52", "#7d8fe6", "#d96c7b", "#52b2cf", "#8fd19e", "#c99ee6"];
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      const x = ox + r.x * scale;
      const y = oy + r.y * scale;
      const w = r.w * scale;
      const h = r.h * scale;
      const col = palette[i % palette.length];
      ctx.fillStyle = col + "38";
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = "#e8f1f6";
      ctx.fillText(`#${r.id} L${r.line}`, x + 6, y + 16);
      ctx.fillStyle = "rgba(232,241,246,0.70)";
      ctx.fillText(`${Math.round(r.w)}×${Math.round(r.h)}`, x + 6, y + 30);
    }

    ctx.fillStyle = "rgba(232, 241, 246, 0.84)";
    ctx.fillText(
      `container: ${cW}×${cH}  dir=${t[TEL.F_DIR] > 0.5 ? "col" : "row"}  wrap=${t[TEL.F_WRAP] > 0.5 ? "wrap" : "nowrap"}  justify=${JUST_NAMES[Math.round(t[TEL.F_JUST])]}  align=${ALIGN_NAMES[Math.round(t[TEL.F_ALIGN])]}  gap=${Math.round(t[TEL.F_GAP])}`,
      ox, oy - 12
    );
  }

  function render() {
    if (!ctx || !wasm) return;
    const mode = wasm.get_mode();
    drawBg();
    if (mode === 0) drawTerrain();
    else if (mode === 1) drawBvh();
    else if (mode === 2) drawAudio();
    else drawFlex();

    const t = tel();
    ctx.save();
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "rgba(142, 167, 184, 0.80)";
    ctx.fillText(
      `mode=${MODES[mode]}  erode=${Math.round(t[TEL.ERODE_STEPS])}  bvh=${Math.round(t[TEL.BVH_HITS])}/${RAY_N} (${Math.round(t[TEL.BVH_AABB])} aabb, ${Math.round(t[TEL.BVH_TRIS_T])} tri)  hash=${hexHash(wasm.get_hash())}`,
      14, H - 12
    );
    ctx.restore();
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    window.addEventListener("resize", resize);
    for (let i = 0; i < 4; i++) {
      $(`mode-${i}`).addEventListener("click", () => api.dispatch("mode", i));
    }
    $("btn-run").addEventListener("click", () => api.dispatch("toggle_run"));
    $("btn-erode").addEventListener("click", () => api.dispatch("erode", 4));
    $("btn-erode-1").addEventListener("click", () => api.dispatch("erode", 1));
    $("btn-erode-8").addEventListener("click", () => api.dispatch("erode", 8));
    $("btn-bvh-rebuild").addEventListener("click", () => api.dispatch("rebuild_bvh"));
    $("btn-step").addEventListener("click", () => api.dispatch("step", 0.08));
    $("btn-reset").addEventListener("click", () => api.dispatch("reset"));
    $("btn-audio-play").addEventListener("click", toggleWebAudio);
    $("btn-audio-trig").addEventListener("click", () => api.dispatch("trigger_note", 0));

    const bind = (elId, key) => {
      $(elId).addEventListener("input", (e) => api.setParam(key, Number(e.target.value)));
    };
    bind("ctl-rain", "rain");
    bind("ctl-talus", "talus");
    bind("ctl-snow", "snow_line");
    bind("ctl-rayel", "ray_el");
    bind("ctl-yaw", "yaw");
    bind("ctl-pitch", "pitch");
    bind("ctl-wf", "wf");
    bind("ctl-freq", "freq");
    bind("ctl-cutoff", "cutoff");
    bind("ctl-res", "res");
    bind("ctl-atk", "atk");
    bind("ctl-dec", "dec");
    bind("ctl-sus", "sus");
    bind("ctl-rel", "rel");
    bind("ctl-fdir", "flex_dir");
    bind("ctl-fwrap", "flex_wrap");
    bind("ctl-fjust", "flex_just");
    bind("ctl-falign", "flex_align");
    bind("ctl-fgap", "flex_gap");
    bind("ctl-fcnt", "flex_cnt");

    $("mcp-send").addEventListener("click", () => api.callMcp($("mcp-in").value));
    $("mcp-init").addEventListener("click", () => api.callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
    $("mcp-list").addEventListener("click", () => api.callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));

    stage.addEventListener("pointerdown", (e) => {
      dragging = true;
      lastPx = e.clientX;
      lastPy = e.clientY;
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    });
    stage.addEventListener("pointermove", (e) => {
      if (!dragging || !wasm) return;
      wasm.orbit(e.clientX - lastPx, e.clientY - lastPy);
      lastPx = e.clientX;
      lastPy = e.clientY;
      syncDom();
    });
    stage.addEventListener("pointerup", (e) => {
      dragging = false;
      try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
    });
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.04, Math.max(0.004, (ts - lastTs) / 1000)) : 1 / 60;
    lastTs = ts;
    if (wasm) {
      wasm.step_studio(dt);
      syncAudioNodes();
      render();
      if ((Math.round(tel()[TEL.FRAME]) % 8) === 0) syncDom();
    }
    requestAnimationFrame(frame);
  }

  async function boot() {
    resize();
    bindEvents();
    try {
      const resp = await fetch("terrain_audio_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      wasmBytes = bytes.byteLength;
      const mod = await WebAssembly.compile(bytes);
      importCount = WebAssembly.Module.imports(mod).length;
      exportCount = WebAssembly.Module.exports(mod).length;
      const inst = await WebAssembly.instantiate(mod, {});
      wasm = inst.exports;
      memory = wasm.memory;
      wasm.init_studio(33001);
      TS = wasm.get_terrain_size();
      TRI_N = wasm.get_bvh_tri_count();
      RAY_N = wasm.get_bvh_ray_count();
      WAVE_N = wasm.get_audio_wave_len();
      ENV_N = wasm.get_audio_env_len();
      setText("b-imports", String(importCount));
      setText("b-bytes", `${(wasmBytes / 1024).toFixed(1)} KB`);
      setText("b-exports", String(exportCount));
      syncDom();
      const out = $("mcp-out");
      if (out) out.textContent = JSON.stringify({ ready: true, protocolVersion: "2024-11-05", tools: TOOLS.map((x) => x.name) }, null, 2);
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) {
        el.style.display = "block";
        el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`;
      }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
