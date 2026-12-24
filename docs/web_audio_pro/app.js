(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["input", "codecs", "lufs", "eq"];
  const MODE_TITLES = [
    "Input & Waveform Controls",
    "Codecs & Resample Controls",
    "LUFS & Meters Controls",
    "EQ & Spectral Controls",
  ];
  const FMT_NAMES = ["WAV", "BWF", "AIFF", "FLAC", "Opus", "MP3", "M4A"];
  const SR_LABELS = ["44.1→48k (160:147)", "48→96k (2:1)", "48→44.1k (147:160)", "96→48k (1:2)"];
  const TGT_NAMES = ["EBU R128", "STREAMING", "PODCAST"];
  const TGT_LUFS = [-23, -14, -16];
  const BAND_TYPES = ["LS", "PK", "PK", "PK", "PK", "HS"];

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
    preamp: 0, in_preamp: 0,
    gate_thr: 1, gate: 1,
    tone_mix: 2, mix: 2,
    noise_db: 3, noise: 3,
    codec_fmt: 4, fmt: 4,
    bit_depth: 5, bits: 5,
    dither: 6,
    src_idx: 7, src: 7,
    kaiser_beta: 8, beta: 8,
    width: 9,
    target: 10,
    inv_r: 11,
    eq_sel: 12,
    eq_gain: 13,
    eq_freq: 14,
    eq_q: 15,
    dn_str: 16,
    lim_ceil: 17,
    lim_rel: 18,
    tone_freq: 19,
    audition: 20,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    PREAMP: 4, GATE_THR: 5, TONE_MIX: 6, NOISE_DB: 7,
    GATE_GR: 8, VAD_PROB: 9, VAD_HEAD: 10, RING_FILL: 11,
    DRIFT_PPM: 12, PEAK_DB: 13, RMS_DB: 14, GATE_OPEN: 15,
    CD_FMT: 16, CD_BITS: 17, CD_DITHER: 18, CD_SRC_IDX: 19,
    CD_KBPS: 20, CD_RATIO: 21, CD_LOSSLESS: 22, CD_LAT_MS: 23,
    CD_SIZE_MB: 24, CD_SNR_TPDF: 25, CD_SNR_TRUNC: 26, CD_SFDR: 27,
    CD_STOP_DB: 28, CD_BETA: 29, CD_SR_IN: 30, CD_SR_OUT: 31,
    LU_M: 32, LU_S: 33, LU_I: 34, LU_TP: 35,
    LU_SPK: 36, LU_CORR: 37, LU_WIDTH: 38, LU_TARGET: 39,
    LU_INV_R: 40, LU_PASS_MASK: 41, TP_HEAD: 42,
    EQ_SEL: 44, DN_STR: 45, DN_GAIN_DB: 46, LIM_CEIL: 47,
    LIM_REL: 48, LIM_GR_CUR: 49, LIM_GR_MAX: 50, AUD_ON: 51,
    AUD_FREQ: 52, LIM_HEAD: 53, LIM_ENV_CUR: 54, CD_OVERHEAD: 55,
    MCP_CMDS: 56, MCP_CODE: 57, MCP_OP: 58, CLICKS: 59,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across all 4 Audio Pro engines.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (input|codecs|lufs|eq or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "eq_set_band", description: "Set RBJ parametric EQ band frequency, gain dB, and Q.", inputSchema: { type: "object", properties: { band: { type: "number" }, freq: { type: "number" }, gain_db: { type: "number" }, q: { type: "number" } }, required: ["band", "freq", "gain_db", "q"] } },
    { name: "eq_reset_flat", description: "Flatten all 6 RBJ EQ bands to 0 dB.", inputSchema: { type: "object", properties: {} } },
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

  let audioCtx = null;
  let audMaster = null;
  let audOsc = null;
  let audSub = null;
  let audFilters = [];
  let audComp = null;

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

  function readInput() {
    const t = tel();
    const minB = new Float32Array(memory.buffer, wasm.get_wf_min_ptr(), 64);
    const maxB = new Float32Array(memory.buffer, wasm.get_wf_max_ptr(), 64);
    const rmsB = new Float32Array(memory.buffer, wasm.get_wf_rms_ptr(), 64);
    const vadB = new Float32Array(memory.buffer, wasm.get_wf_vad_ptr(), 32);
    const vh = Math.round(t[TEL.VAD_HEAD]) % 32;
    const vadHist = [];
    for (let i = 0; i < 32; i++) vadHist.push(+vadB[(vh + i) % 32].toFixed(3));
    return {
      preampDb: +t[TEL.PREAMP].toFixed(1),
      gateThrDb: +t[TEL.GATE_THR].toFixed(1),
      gateGrDb: +t[TEL.GATE_GR].toFixed(2),
      gateOpen: t[TEL.GATE_OPEN] > 0.5,
      toneMix: +t[TEL.TONE_MIX].toFixed(2),
      toneFreq: Math.round(t[TEL.AUD_FREQ]),
      noiseDb: +t[TEL.NOISE_DB].toFixed(1),
      rmsDb: +t[TEL.RMS_DB].toFixed(2),
      peakDb: +t[TEL.PEAK_DB].toFixed(2),
      vadProb: +t[TEL.VAD_PROB].toFixed(3),
      ringFillPct: +t[TEL.RING_FILL].toFixed(1),
      driftPpm: +t[TEL.DRIFT_PPM].toFixed(2),
      wfMin: Array.from(minB, (v) => +v.toFixed(3)),
      wfMax: Array.from(maxB, (v) => +v.toFixed(3)),
      wfRms: Array.from(rmsB, (v) => +v.toFixed(3)),
      vadHist,
    };
  }

  function readCodecs() {
    const t = tel();
    const fmt = Math.round(t[TEL.CD_FMT]);
    const srIdx = Math.round(t[TEL.CD_SRC_IDX]);
    const sincB = new Float32Array(memory.buffer, wasm.get_sinc_ptr(), 33);
    const magB = new Float32Array(memory.buffer, wasm.get_sinc_mag_ptr(), 32);
    const dithB = new Float32Array(memory.buffer, wasm.get_dith_ptr(), 16);
    return {
      format: fmt,
      formatName: FMT_NAMES[fmt] || "WAV",
      bitDepth: Math.round(t[TEL.CD_BITS]),
      ditherTpdf: t[TEL.CD_DITHER] > 0.5,
      srcIndex: srIdx,
      srcLabel: SR_LABELS[srIdx] || SR_LABELS[0],
      srIn: Math.round(t[TEL.CD_SR_IN]),
      srOut: Math.round(t[TEL.CD_SR_OUT]),
      kbps: +t[TEL.CD_KBPS].toFixed(1),
      ratio: +t[TEL.CD_RATIO].toFixed(2),
      lossless: t[TEL.CD_LOSSLESS] > 0.5,
      latencyMs: +t[TEL.CD_LAT_MS].toFixed(1),
      size60sMb: +t[TEL.CD_SIZE_MB].toFixed(2),
      overheadBytes: Math.round(t[TEL.CD_OVERHEAD]),
      snrTpdfDb: +t[TEL.CD_SNR_TPDF].toFixed(2),
      snrTruncDb: +t[TEL.CD_SNR_TRUNC].toFixed(2),
      sfdrDb: +t[TEL.CD_SFDR].toFixed(2),
      kaiserBeta: +t[TEL.CD_BETA].toFixed(1),
      stopbandDb: +t[TEL.CD_STOP_DB].toFixed(1),
      sincKernel: Array.from(sincB, (v) => +v.toFixed(4)),
      sincMagDb: Array.from(magB, (v) => +v.toFixed(1)),
      ditherFloorDb: Array.from(dithB, (v) => +v.toFixed(1)),
    };
  }

  function readLufs() {
    const t = tel();
    const gl = new Float32Array(memory.buffer, wasm.get_gonio_l_ptr(), 48);
    const gr = new Float32Array(memory.buffer, wasm.get_gonio_r_ptr(), 48);
    const rta = new Float32Array(memory.buffer, wasm.get_rta_ptr(), 16);
    const rtaPk = new Float32Array(memory.buffer, wasm.get_rta_pk_ptr(), 16);
    const tpB = new Float32Array(memory.buffer, wasm.get_tp_os_ptr(), 64);
    const compB = new Uint32Array(memory.buffer, wasm.get_comp_ptr(), 12);
    const th = Math.round(t[TEL.TP_HEAD]) % 64;
    const tpTrace = [];
    for (let i = 0; i < 64; i++) tpTrace.push(+tpB[(th + i) % 64].toFixed(1));
    const compliance = [];
    for (let p = 0; p < 3; p++) {
      compliance.push({
        name: TGT_NAMES[p],
        targetLufs: TGT_LUFS[p],
        lufsOk: compB[p * 4] === 1,
        tpOk: compB[p * 4 + 1] === 1,
        pass: compB[p * 4 + 2] === 1,
        deltaLu: +((compB[p * 4 + 3] - 10000) / 100).toFixed(2),
      });
    }
    return {
      momentary: +t[TEL.LU_M].toFixed(2),
      shortTerm: +t[TEL.LU_S].toFixed(2),
      integrated: +t[TEL.LU_I].toFixed(2),
      truePeakDbtp: +t[TEL.LU_TP].toFixed(2),
      samplePeakDbfs: +t[TEL.LU_SPK].toFixed(2),
      correlation: +t[TEL.LU_CORR].toFixed(3),
      width: +t[TEL.LU_WIDTH].toFixed(2),
      invertR: t[TEL.LU_INV_R] > 0.5,
      target: Math.round(t[TEL.LU_TARGET]),
      passMask: Math.round(t[TEL.LU_PASS_MASK]),
      compliance,
      gonioL: Array.from(gl, (v) => +v.toFixed(3)),
      gonioR: Array.from(gr, (v) => +v.toFixed(3)),
      rtaDb: Array.from(rta, (v) => +v.toFixed(1)),
      rtaPeakDb: Array.from(rtaPk, (v) => +v.toFixed(1)),
      tpTrace,
    };
  }

  function readEq() {
    const t = tel();
    const fB = new Float32Array(memory.buffer, wasm.get_eq_freq_ptr(), 6);
    const gB = new Float32Array(memory.buffer, wasm.get_eq_gain_ptr(), 6);
    const qB = new Float32Array(memory.buffer, wasm.get_eq_q_ptr(), 6);
    const cB = new Float32Array(memory.buffer, wasm.get_eq_curve_ptr(), 64);
    const dnPre = new Float32Array(memory.buffer, wasm.get_dn_pre_ptr(), 16);
    const dnPost = new Float32Array(memory.buffer, wasm.get_dn_post_ptr(), 16);
    const dnRed = new Float32Array(memory.buffer, wasm.get_dn_red_ptr(), 16);
    const grB = new Float32Array(memory.buffer, wasm.get_lim_gr_ptr(), 48);
    const envB = new Float32Array(memory.buffer, wasm.get_lim_env_ptr(), 48);
    const lh = Math.round(t[TEL.LIM_HEAD]) % 48;
    const grTrace = [], envTrace = [];
    for (let i = 0; i < 48; i++) {
      grTrace.push(+grB[(lh + i) % 48].toFixed(2));
      envTrace.push(+envB[(lh + i) % 48].toFixed(2));
    }
    const bands = [];
    for (let i = 0; i < 6; i++) {
      bands.push({ id: i, type: BAND_TYPES[i], freq: Math.round(fB[i]), gainDb: +gB[i].toFixed(1), q: +qB[i].toFixed(2) });
    }
    return {
      selectedBand: Math.round(t[TEL.EQ_SEL]),
      bands,
      curveDb: Array.from(cB, (v) => +v.toFixed(2)),
      denoiseStrength: +t[TEL.DN_STR].toFixed(2),
      denoiseAvgDb: +t[TEL.DN_GAIN_DB].toFixed(2),
      dnPre: Array.from(dnPre, (v) => +v.toFixed(1)),
      dnPost: Array.from(dnPost, (v) => +v.toFixed(1)),
      dnRed: Array.from(dnRed, (v) => +v.toFixed(1)),
      limiterCeiling: +t[TEL.LIM_CEIL].toFixed(1),
      limiterReleaseMs: Math.round(t[TEL.LIM_REL]),
      limiterGrCur: +t[TEL.LIM_GR_CUR].toFixed(2),
      limiterGrMax: +t[TEL.LIM_GR_MAX].toFixed(2),
      limiterEnvCur: +t[TEL.LIM_ENV_CUR].toFixed(2),
      grTrace,
      envTrace,
      auditionOn: t[TEL.AUD_ON] > 0.5,
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = wasm.get_mode();
    return {
      ready: true,
      mode,
      modeName: MODES[mode] || "input",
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
      input: readInput(),
      codecs: readCodecs(),
      lufs: readLufs(),
      eq: readEq(),
    };
  }

  function syncWebAudio() {
    if (!audioCtx || !audMaster || !wasm) return;
    const t = tel();
    const now = audioCtx.currentTime;
    const gainLin = Math.min(0.45, Math.pow(10, (t[TEL.PREAMP] - 18) / 20));
    audMaster.gain.setTargetAtTime(t[TEL.AUD_ON] > 0.5 ? gainLin : 0.0, now, 0.03);
    if (audOsc) audOsc.frequency.setTargetAtTime(t[TEL.AUD_FREQ], now, 0.02);
    if (audSub) audSub.frequency.setTargetAtTime(t[TEL.AUD_FREQ] * 0.5, now, 0.02);
    const fB = new Float32Array(memory.buffer, wasm.get_eq_freq_ptr(), 6);
    const gB = new Float32Array(memory.buffer, wasm.get_eq_gain_ptr(), 6);
    const qB = new Float32Array(memory.buffer, wasm.get_eq_q_ptr(), 6);
    for (let i = 0; i < audFilters.length; i++) {
      audFilters[i].frequency.setTargetAtTime(fB[i], now, 0.02);
      audFilters[i].gain.setTargetAtTime(gB[i], now, 0.02);
      audFilters[i].Q.setTargetAtTime(qB[i], now, 0.02);
    }
    if (audComp) audComp.threshold.setTargetAtTime(t[TEL.LIM_CEIL], now, 0.02);
  }

  function toggleAudition() {
    if (!wasm) return false;
    const nextOn = tel()[TEL.AUD_ON] > 0.5 ? 0 : 1;
    if (nextOn === 1 && typeof window !== "undefined") {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && !audioCtx) {
        audioCtx = new AC();
        audOsc = audioCtx.createOscillator();
        audSub = audioCtx.createOscillator();
        audOsc.type = "triangle";
        audSub.type = "sine";
        const subGain = audioCtx.createGain();
        subGain.gain.value = 0.35;
        let chain = audioCtx.createGain();
        chain.gain.value = 0.5;
        audOsc.connect(chain);
        audSub.connect(subGain);
        subGain.connect(chain);
        audFilters = [];
        for (let i = 0; i < 6; i++) {
          const flt = audioCtx.createBiquadFilter();
          flt.type = i === 0 ? "lowshelf" : i === 5 ? "highshelf" : "peaking";
          chain.connect(flt);
          chain = flt;
          audFilters.push(flt);
        }
        audComp = audioCtx.createDynamicsCompressor();
        audComp.ratio.value = 12;
        audMaster = audioCtx.createGain();
        audMaster.gain.value = 0.0;
        chain.connect(audComp);
        audComp.connect(audMaster);
        audMaster.connect(audioCtx.destination);
        audOsc.start();
        audSub.start();
      }
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    }
    wasm.set_param(20, nextOn);
    syncWebAudio();
    syncDom();
    render();
    return nextOn === 1;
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
    syncWebAudio();
    syncDom();
    render();
    return ok;
  }

  function dispatch(action, payload) {
    if (!wasm) return null;
    const t = tel();
    if (action === "mode") wasm.set_mode(Number(payload) || 0);
    else if (action === "toggle_run") wasm.set_run(t[TEL.RUN] > 0.5 ? 0 : 1);
    else if (action === "run") wasm.set_run(payload ? 1 : 0);
    else if (action === "step") wasm.step_studio(Number(payload) || 0.04);
    else if (action === "reset") { wasm.init_studio(4201); syncWebAudio(); }
    else if (action === "toggle_dither") wasm.set_param(6, t[TEL.CD_DITHER] > 0.5 ? 0 : 1);
    else if (action === "toggle_inv_r") wasm.set_param(11, t[TEL.LU_INV_R] > 0.5 ? 0 : 1);
    else if (action === "eq_flat") { wasm.eq_reset_flat(); syncWebAudio(); }
    else if (action === "eq_band" && payload) {
      wasm.eq_set_band(Number(payload.band) || 0, Number(payload.freq) || 1000, Number(payload.gainDb) || 0, Number(payload.q) || 1);
      syncWebAudio();
    } else if (action === "audition") toggleAudition();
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "audio_pro_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
        syncWebAudio();
        result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] };
      } else if (name === "eq_set_band") {
        wasm.eq_set_band(Number(a.band ?? 0), Number(a.freq ?? 1000), Number(a.gain_db ?? 0), Number(a.q ?? 1));
        syncWebAudio();
        result = { content: [{ type: "text", text: JSON.stringify(readEq()) }] };
      } else if (name === "eq_reset_flat") {
        wasm.eq_reset_flat();
        syncWebAudio();
        result = { content: [{ type: "text", text: JSON.stringify(readEq()) }] };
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

    setText("k0-v", `${t[TEL.RMS_DB].toFixed(1)} dB / ${(t[TEL.VAD_PROB] * 100).toFixed(0)}%`);
    setText("k1-v", `${FMT_NAMES[Math.round(t[TEL.CD_FMT])]} / ${t[TEL.CD_STOP_DB].toFixed(0)} dB`);
    setText("k2-v", `${t[TEL.LU_I].toFixed(1)} LUFS / ${t[TEL.LU_TP].toFixed(1)} TP`);
    setText("k3-v", `-${t[TEL.LIM_GR_CUR].toFixed(1)} dB / -${t[TEL.DN_GAIN_DB].toFixed(1)} dB`);

    setText("v-preamp", t[TEL.PREAMP].toFixed(1)); setVal("ctl-preamp", t[TEL.PREAMP]);
    setText("v-gate", t[TEL.GATE_THR].toFixed(1)); setVal("ctl-gate", t[TEL.GATE_THR]);
    setText("v-mix", t[TEL.TONE_MIX].toFixed(2)); setVal("ctl-mix", t[TEL.TONE_MIX]);
    setText("v-noise", t[TEL.NOISE_DB].toFixed(1)); setVal("ctl-noise", t[TEL.NOISE_DB]);
    setText("v-tone", String(Math.round(t[TEL.AUD_FREQ]))); setVal("ctl-tone", t[TEL.AUD_FREQ]);

    const fmt = Math.round(t[TEL.CD_FMT]);
    for (let i = 0; i < 7; i++) toggleClass(`btn-fmt-${i}`, "active", i === fmt);
    const bits = Math.round(t[TEL.CD_BITS]);
    toggleClass("btn-bit-16", "active", bits === 16);
    toggleClass("btn-bit-24", "active", bits === 24);
    toggleClass("btn-bit-32", "active", bits === 32);
    const dithOn = t[TEL.CD_DITHER] > 0.5;
    setText("btn-dither", dithOn ? "TPDF: ON" : "TRUNCATE");
    toggleClass("btn-dither", "ok", dithOn);
    toggleClass("btn-dither", "fault", !dithOn);
    const srIdx = Math.round(t[TEL.CD_SRC_IDX]);
    for (let i = 0; i < 4; i++) toggleClass(`btn-sr-${i}`, "active", i === srIdx);
    setText("v-beta", t[TEL.CD_BETA].toFixed(1)); setVal("ctl-beta", t[TEL.CD_BETA]);

    const tgt = Math.round(t[TEL.LU_TARGET]);
    for (let i = 0; i < 3; i++) toggleClass(`btn-tgt-${i}`, "active", i === tgt);
    setText("v-width", t[TEL.LU_WIDTH].toFixed(2)); setVal("ctl-width", t[TEL.LU_WIDTH]);
    const invR = t[TEL.LU_INV_R] > 0.5;
    setText("btn-inv-r", invR ? "Phase Invert R: ON" : "Phase Invert R: OFF");
    toggleClass("btn-inv-r", "fault", invR);

    const sel = Math.round(t[TEL.EQ_SEL]);
    const fB = new Float32Array(memory.buffer, wasm.get_eq_freq_ptr(), 6);
    const gB = new Float32Array(memory.buffer, wasm.get_eq_gain_ptr(), 6);
    const qB = new Float32Array(memory.buffer, wasm.get_eq_q_ptr(), 6);
    for (let i = 0; i < 6; i++) {
      const b = $(`btn-eq-${i}`);
      if (b) {
        b.textContent = `B${i} ${BAND_TYPES[i]} ${Math.round(fB[i]) >= 1000 ? (fB[i] / 1000).toFixed(1) + "k" : Math.round(fB[i])}`;
        b.classList.toggle("active", i === sel);
      }
    }
    setText("v-eq-gain", gB[sel].toFixed(1)); setVal("ctl-eq-gain", gB[sel]);
    setText("v-eq-freq", String(Math.round(fB[sel]))); setVal("ctl-eq-freq", fB[sel]);
    setText("v-eq-q", qB[sel].toFixed(2)); setVal("ctl-eq-q", qB[sel]);
    setText("v-dn-str", t[TEL.DN_STR].toFixed(2)); setVal("ctl-dn-str", t[TEL.DN_STR]);
    setText("v-lim-ceil", t[TEL.LIM_CEIL].toFixed(1)); setVal("ctl-lim-ceil", t[TEL.LIM_CEIL]);
    setText("v-lim-rel", String(Math.round(t[TEL.LIM_REL]))); setVal("ctl-lim-rel", t[TEL.LIM_REL]);
    const audOn = t[TEL.AUD_ON] > 0.5;
    setText("btn-audition", audOn ? "Stop Audition" : "Audition Synth (Opt-In)");
    toggleClass("btn-audition", "ok", audOn);
    toggleClass("btn-audition", "accent", !audOn);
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
    wasm.init_studio(4201);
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

  function panelBox(x, y, w, h, title) {
    ctx.fillStyle = C.face;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (title) {
      ctx.fillStyle = C.muted; ctx.font = MONO_SM;
      ctx.fillText(title, x + 10, y + 17);
    }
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

  function drawInput() {
    const d = readInput();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`01 INPUT & WAVEFORM  ·  PREAMP ${d.preampDb >= 0 ? "+" : ""}${d.preampDb.toFixed(1)} dB  ·  GATE ${d.gateOpen ? "OPEN" : "ATTEN"}  ·  VAD ${(d.vadProb * 100).toFixed(0)}%`, 16, 26);
    ctx.fillStyle = d.gateOpen ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(`rms=${d.rmsDb.toFixed(1)} dBFS   peak=${d.peakDb.toFixed(1)} dBFS   gate_gr=${d.gateGrDb.toFixed(1)} dB   ring=${d.ringFillPct.toFixed(1)}%   drift=${d.driftPpm >= 0 ? "+" : ""}${d.driftPpm.toFixed(1)} ppm`, 16, 44);

    // Multi-res min/max/RMS waveform
    const wx = 16, wy = 56, ww = W - 32, wh = Math.floor((H - 102) * 0.58);
    panelBox(wx, wy, ww, wh, "MULTI-RES MIN / MAX / RMS WAVEFORM (64 BINS)");
    const gx = wx + 12, gy = wy + 26, gw = ww - 24, gh = wh - 36;
    const midY = gy + gh * 0.5;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule;
    ctx.beginPath(); ctx.moveTo(gx, midY); ctx.lineTo(gx + gw, midY); ctx.stroke();

    const thrY = (1 - Math.pow(10, d.gateThrDb / 20)) * gh * 0.5;
    ctx.strokeStyle = "rgba(246,203,115,0.45)";
    ctx.beginPath();
    ctx.moveTo(gx, midY - (gh * 0.5 - thrY)); ctx.lineTo(gx + gw, midY - (gh * 0.5 - thrY));
    ctx.moveTo(gx, midY + (gh * 0.5 - thrY)); ctx.lineTo(gx + gw, midY + (gh * 0.5 - thrY));
    ctx.stroke();

    const binW = gw / 64;
    for (let i = 0; i < 64; i++) {
      const bx = gx + i * binW;
      const yMax = midY - Math.max(-1, Math.min(1, d.wfMax[i])) * (gh * 0.46);
      const yMin = midY - Math.max(-1, Math.min(1, d.wfMin[i])) * (gh * 0.46);
      const yRms = Math.min(1, d.wfRms[i]) * (gh * 0.46);
      ctx.fillStyle = d.gateOpen ? "rgba(156,203,219,0.35)" : "rgba(157,167,170,0.22)";
      ctx.fillRect(bx + 1, yMax, Math.max(2, binW - 2), Math.max(2, yMin - yMax));
      ctx.fillStyle = d.gateOpen ? C.signal : C.warn;
      ctx.fillRect(bx + 1, midY - yRms, Math.max(2, binW - 2), Math.max(2, yRms * 2));
    }

    // Bottom split: VAD history + Ring/Gate telemetry
    const by = wy + wh + 10, bh = H - by - 26;
    const lw = Math.floor((ww - 10) * 0.54);
    panelBox(wx, by, lw, bh, "VAD SPEECH PROBABILITY TRACE (0..100%)");
    const vx = wx + 12, vy = by + 26, vw = lw - 24, vh = bh - 38;
    ctx.fillStyle = C.bed; ctx.fillRect(vx, vy, vw, vh);
    const t50 = vy + vh * 0.5;
    ctx.strokeStyle = "rgba(155,216,178,0.3)";
    ctx.beginPath(); ctx.moveTo(vx, t50); ctx.lineTo(vx + vw, t50); ctx.stroke();
    ctx.strokeStyle = C.ok; ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < d.vadHist.length; i++) {
      const px = vx + (i / 31) * vw;
      const py = vy + vh - d.vadHist[i] * vh;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = C.ink; ctx.font = MONO_SM;
    ctx.fillText(`P(speech)=${(d.vadProb * 100).toFixed(1)}%   mix=${(d.toneMix * 100).toFixed(0)}% tone`, vx + 6, vy + 14);

    const rx = wx + lw + 10, rw = ww - lw - 10;
    panelBox(rx, by, rw, bh, "RING BUFFER & NOISE GATE");
    const mx = rx + 12, mw = rw - 24;
    const drawMeter = (label, frac, valTxt, yPos, col) => {
      ctx.fillStyle = C.sec; ctx.font = MONO_SM;
      ctx.fillText(label, mx, yPos);
      ctx.fillStyle = C.ink;
      ctx.fillText(valTxt, mx + mw - 74, yPos);
      ctx.fillStyle = C.raised; ctx.fillRect(mx, yPos + 5, mw, 13);
      ctx.fillStyle = col; ctx.fillRect(mx, yPos + 5, Math.round(mw * Math.max(0, Math.min(1, frac))), 13);
      ctx.strokeStyle = C.rule; ctx.strokeRect(mx + 0.5, yPos + 5.5, mw - 1, 12);
    };
    drawMeter("RING FILL", d.ringFillPct / 100, `${d.ringFillPct.toFixed(1)}%`, by + 40, d.ringFillPct > 85 || d.ringFillPct < 20 ? C.fault : C.info);
    drawMeter("CLOCK DRIFT", (d.driftPpm + 30) / 60, `${d.driftPpm >= 0 ? "+" : ""}${d.driftPpm.toFixed(1)} ppm`, by + 76, Math.abs(d.driftPpm) > 16 ? C.warn : C.ok);
    drawMeter("GATE ATTEN", Math.abs(d.gateGrDb) / 36, `${d.gateGrDb.toFixed(1)} dB`, by + 112, d.gateOpen ? C.ok : C.signal);
  }

  function cdFmtArea() { return { x: 16, y: 56, w: W - 32, h: 112 }; }

  function drawCodecs() {
    const d = readCodecs();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`02 CODECS & RESAMPLE  ·  ${d.formatName} (${d.lossless ? "LOSSLESS" : "LOSSY"})  ·  ${d.bitDepth}-BIT ${d.ditherTpdf ? "TPDF" : "TRUNC"}  ·  ${d.srcLabel}`, 16, 26);
    ctx.fillStyle = C.info; ctx.font = MONO_SM;
    ctx.fillText(`kbps=${d.kbps.toFixed(0)}   ratio=${d.ratio.toFixed(2)}x   60s=${d.size60sMb.toFixed(2)} MB   lat=${d.latencyMs.toFixed(1)} ms   ovh=${d.overheadBytes}B   stop=${d.stopbandDb.toFixed(1)} dB`, 16, 44);

    // Format presets row
    const fa = cdFmtArea();
    panelBox(fa.x, fa.y, fa.w, fa.h, "CONTAINER FORMAT PRESETS (CLICK TO SELECT)");
    const gap = 6, cw = (fa.w - 24 - gap * 6) / 7;
    const estRates = [1, 1, 1, 0.56, 0.06, 0.09, 0.075];
    for (let i = 0; i < 7; i++) {
      const bx = fa.x + 12 + i * (cw + gap), by = fa.y + 28, bh = fa.h - 40;
      const act = i === d.format;
      ctx.fillStyle = act ? "#281711" : C.bed; ctx.fillRect(bx, by, cw, bh);
      ctx.strokeStyle = act ? C.signal : C.rule; ctx.strokeRect(bx + 0.5, by + 0.5, cw - 1, bh - 1);
      ctx.fillStyle = act ? C.signal : C.ink; ctx.font = MONO;
      ctx.fillText(FMT_NAMES[i], bx + 8, by + 18);
      ctx.fillStyle = i < 4 ? C.ok : C.warn; ctx.font = MONO_SM;
      ctx.fillText(i < 4 ? "LOSSLESS" : "LOSSY", bx + 8, by + 33);
      ctx.fillStyle = C.raised; ctx.fillRect(bx + 8, by + bh - 20, cw - 16, 10);
      ctx.fillStyle = act ? C.signal : C.info;
      ctx.fillRect(bx + 8, by + bh - 20, Math.round((cw - 16) * estRates[i]), 10);
    }

    // Middle/bottom split: Bit-depth TPDF vs Truncation + Kaiser Sinc Kernel/Response
    const by = fa.y + fa.h + 10, bh = H - by - 26;
    const lw = Math.floor((fa.w - 10) * 0.44);
    panelBox(fa.x, by, lw, bh, `BIT-DEPTH NOISE FLOOR (${d.bitDepth}-BIT ${d.ditherTpdf ? "TPDF" : "TRUNC"})`);
    ctx.fillStyle = C.sec; ctx.font = MONO_SM;
    ctx.fillText(`TPDF SNR:  ${d.snrTpdfDb.toFixed(1)} dB   SFDR: ${d.sfdrDb.toFixed(1)} dB`, fa.x + 12, by + 36);
    ctx.fillText(`TRUNC SNR: ${d.snrTruncDb.toFixed(1)} dB   Δ=${(d.snrTpdfDb - d.snrTruncDb).toFixed(1)} dB`, fa.x + 12, by + 51);
    const dx = fa.x + 12, dy = by + 62, dw = lw - 24, dh = bh - 76;
    ctx.fillStyle = C.bed; ctx.fillRect(dx, dy, dw, dh);
    const barW = dw / 16;
    for (let i = 0; i < 16; i++) {
      const n = (d.ditherFloorDb[i] + 195) / 170;
      const barH = Math.max(4, Math.min(1, n) * (dh - 8));
      const isSpur = !d.ditherTpdf && (i === 3 || i === 6 || i === 9 || i === 12);
      ctx.fillStyle = isSpur ? C.fault : C.ok;
      ctx.fillRect(dx + i * barW + 1, dy + dh - barH, Math.max(2, barW - 2), barH);
    }

    const rx = fa.x + lw + 10, rw = fa.w - lw - 10;
    panelBox(rx, by, rw, bh, `KAISER SINC SRC KERNEL (33 TAPS, β=${d.kaiserBeta.toFixed(1)}) & MAG dB`);
    const kx = rx + 12, kw = rw - 24, kh1 = Math.floor((bh - 48) * 0.48), kh2 = bh - 48 - kh1 - 10;
    // Impulse response
    ctx.fillStyle = C.bed; ctx.fillRect(kx, by + 26, kw, kh1);
    const kMid = by + 26 + kh1 * 0.65;
    ctx.strokeStyle = C.rule; ctx.beginPath(); ctx.moveTo(kx, kMid); ctx.lineTo(kx + kw, kMid); ctx.stroke();
    ctx.strokeStyle = C.info; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i < d.sincKernel.length; i++) {
      const px = kx + (i / 32) * kw;
      const py = kMid - d.sincKernel[i] * kh1 * 0.8;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.lineWidth = 1;
    // Magnitude response
    const my = by + 26 + kh1 + 10;
    ctx.fillStyle = C.bed; ctx.fillRect(kx, my, kw, kh2);
    ctx.strokeStyle = C.signal; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i < d.sincMagDb.length; i++) {
      const px = kx + (i / 31) * kw;
      const py = my + ((6 - d.sincMagDb[i]) / 116) * kh2;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`0..Nyquist  stop=${d.stopbandDb.toFixed(0)} dB`, kx + 6, my + kh2 - 6);
  }

  function luCompArea() { return { x: 16, y: 56, w: W - 32, h: 74 }; }

  function drawLufs() {
    const d = readLufs();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`03 LUFS & METERS  ·  BS.1770 M=${d.momentary.toFixed(1)}  S=${d.shortTerm.toFixed(1)}  I=${d.integrated.toFixed(1)} LUFS  ·  TP=${d.truePeakDbtp.toFixed(1)} dBTP`, 16, 26);
    ctx.fillStyle = d.truePeakDbtp > -1.0 ? C.fault : C.ok; ctx.font = MONO_SM;
    ctx.fillText(`sample_pk=${d.samplePeakDbfs.toFixed(1)} dBFS   4x_oversamp_tp=${d.truePeakDbtp.toFixed(1)} dBTP   corr=${d.correlation >= 0 ? "+" : ""}${d.correlation.toFixed(2)}   width=${d.width.toFixed(2)}   invR=${d.invertR ? "ON" : "OFF"}`, 16, 44);

    // Compliance cards
    const ca = luCompArea(), gap = 8, cw = (ca.w - gap * 2) / 3;
    for (let i = 0; i < 3; i++) {
      const cp = ca.x + i * (cw + gap), co = d.compliance[i];
      ctx.fillStyle = co.pass ? "#102016" : i === d.target ? "#281711" : C.face;
      ctx.fillRect(cp, ca.y, cw, ca.h);
      ctx.strokeStyle = i === d.target ? C.signal : co.pass ? C.ok : C.rule;
      ctx.strokeRect(cp + 0.5, ca.y + 0.5, cw - 1, ca.h - 1);
      ctx.fillStyle = C.ink; ctx.font = MONO;
      ctx.fillText(`${co.name} (${co.targetLufs} LUFS)`, cp + 10, ca.y + 21);
      ctx.fillStyle = co.pass ? C.ok : C.warn; ctx.font = MONO_SM;
      ctx.fillText(co.pass ? "COMPLIANT" : `DELTA ${co.deltaLu >= 0 ? "+" : ""}${co.deltaLu.toFixed(1)} LU`, cp + 10, ca.y + 40);
      ctx.fillStyle = co.tpOk ? C.ok : C.fault;
      ctx.fillText(`TP<=-1.0: ${co.tpOk ? "PASS" : "OVER"}   INT: ${co.lufsOk ? "PASS" : "MISS"}`, cp + 10, ca.y + 58);
    }

    // Bottom split: Left LUFS bars + Goniometer | Right 16-band RTA + TP trace
    const by = ca.y + ca.h + 10, bh = H - by - 26;
    const lw = Math.floor((ca.w - 10) * 0.44);
    panelBox(ca.x, by, lw, bh, "M / S / I LOUDNESS & M/S GONIOMETER");
    const bx = ca.x + 12, barH = bh - 62;
    const lVals = [
      ["M", d.momentary, C.info],
      ["S", d.shortTerm, C.warn],
      ["I", d.integrated, C.signal],
    ];
    for (let i = 0; i < 3; i++) {
      const mx = bx + i * 38;
      ctx.fillStyle = C.bed; ctx.fillRect(mx, by + 28, 28, barH);
      const frac = Math.max(0, Math.min(1, (lVals[i][1] + 60) / 60));
      const fh = Math.round(frac * barH);
      ctx.fillStyle = lVals[i][2]; ctx.fillRect(mx, by + 28 + barH - fh, 28, fh);
      ctx.strokeStyle = C.rule; ctx.strokeRect(mx + 0.5, by + 28.5, 27, barH - 1);
      ctx.fillStyle = C.ink; ctx.font = MONO_SM;
      ctx.fillText(lVals[i][0], mx + 10, by + 28 + barH + 14);
      ctx.fillText(lVals[i][1].toFixed(0), mx + 2, by + 28 + barH + 26);
    }

    // Goniometer
    const gx = bx + 126, gy = by + 28, gs = Math.min(lw - 150, bh - 62);
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gs, gs);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gs - 1, gs - 1);
    ctx.beginPath();
    ctx.moveTo(gx, gy + gs / 2); ctx.lineTo(gx + gs, gy + gs / 2);
    ctx.moveTo(gx + gs / 2, gy); ctx.lineTo(gx + gs / 2, gy + gs);
    ctx.stroke();
    ctx.strokeStyle = d.correlation < 0 ? C.fault : C.ok;
    ctx.beginPath();
    for (let i = 0; i < d.gonioL.length; i++) {
      const m = (d.gonioL[i] + d.gonioR[i]) * 0.5;
      const s = (d.gonioL[i] - d.gonioR[i]) * 0.5;
      const px = gx + gs * 0.5 - s * gs * 0.42;
      const py = gy + gs * 0.5 - m * gs * 0.42;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`corr=${d.correlation >= 0 ? "+" : ""}${d.correlation.toFixed(2)}`, gx, gy + gs + 14);
    ctx.fillStyle = d.correlation < 0 ? C.fault : C.ok;
    const cBarW = gs, cFrac = (d.correlation + 1) * 0.5;
    ctx.fillStyle = C.raised; ctx.fillRect(gx, gy + gs + 20, cBarW, 7);
    ctx.fillStyle = d.correlation < 0 ? C.fault : C.ok;
    ctx.fillRect(gx + Math.round(cFrac * cBarW) - 2, gy + gs + 18, 4, 11);

    // 16-band RTA + 4x True Peak trace
    const rx = ca.x + lw + 10, rw = ca.w - lw - 10;
    const rtaH = Math.floor(bh * 0.68);
    panelBox(rx, by, rw, rtaH, "16-BAND RTA (31.5 Hz .. 16 kHz) & PEAK HOLD");
    const ax = rx + 12, ay = by + 26, aw = rw - 24, ah = rtaH - 36;
    ctx.fillStyle = C.bed; ctx.fillRect(ax, ay, aw, ah);
    const bW = aw / 16;
    for (let i = 0; i < 16; i++) {
      const f = Math.max(0, Math.min(1, (d.rtaDb[i] + 60) / 60));
      const pf = Math.max(0, Math.min(1, (d.rtaPeakDb[i] + 60) / 60));
      ctx.fillStyle = d.rtaDb[i] > -6 ? C.signal : C.info;
      ctx.fillRect(ax + i * bW + 1, ay + ah - f * ah, Math.max(2, bW - 2), f * ah);
      ctx.fillStyle = C.warn;
      ctx.fillRect(ax + i * bW + 1, ay + ah - pf * ah - 2, Math.max(2, bW - 2), 2);
    }

    const ty = by + rtaH + 10, th = bh - rtaH - 10;
    panelBox(rx, ty, rw, th, "4× OVERSAMPLED TRUE PEAK TRACE (dBTP)");
    const tx = rx + 12, tw = rw - 24, tgy = ty + 24, tgh = th - 32;
    ctx.fillStyle = C.bed; ctx.fillRect(tx, tgy, tw, tgh);
    const ceilY = tgy + ((9 - -1) / 69) * tgh;
    ctx.strokeStyle = "rgba(255,129,118,0.55)";
    ctx.beginPath(); ctx.moveTo(tx, ceilY); ctx.lineTo(tx + tw, ceilY); ctx.stroke();
    ctx.strokeStyle = C.signal; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i < d.tpTrace.length; i++) {
      const px = tx + (i / 63) * tw;
      const py = tgy + Math.max(0, Math.min(1, (9 - d.tpTrace[i]) / 69)) * tgh;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.lineWidth = 1;
  }

  function eqArea() { return { x: 16, y: 56, w: W - 32, h: Math.floor((H - 102) * 0.56) }; }

  function drawEq() {
    const d = readEq();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`04 EQ & SPECTRAL  ·  6-BAND RBJ PARAMETRIC  ·  DENOISE -${d.denoiseAvgDb.toFixed(1)} dB  ·  LIMITER GR -${d.limiterGrCur.toFixed(1)} dB`, 16, 26);
    ctx.fillStyle = d.auditionOn ? C.ok : C.muted; ctx.font = MONO_SM;
    ctx.fillText(`ceil=${d.limiterCeiling.toFixed(1)} dBTP   rel=${d.limiterReleaseMs}ms   gr_max=-${d.limiterGrMax.toFixed(1)} dB   audition=${d.auditionOn ? "LIVE WEBAUDIO" : "OFF (OPT-IN)"}`, 16, 44);

    // 6-band RBJ magnitude curve
    const ea = eqArea();
    panelBox(ea.x, ea.y, ea.w, ea.h, "6-BAND RBJ PARAMETRIC EQ MAGNITUDE CURVE (20 Hz .. 20 kHz, CLICK NODE TO SELECT)");
    const gx = ea.x + 12, gy = ea.y + 26, gw = ea.w - 24, gh = ea.h - 36;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    const zY = gy + gh * 0.5;
    ctx.strokeStyle = C.rule;
    ctx.beginPath(); ctx.moveTo(gx, zY); ctx.lineTo(gx + gw, zY); ctx.stroke();
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2.0; ctx.beginPath();
    for (let i = 0; i < d.curveDb.length; i++) {
      const px = gx + (i / 63) * gw;
      const py = zY - Math.max(-24, Math.min(24, d.curveDb[i])) / 24 * (gh * 0.45);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.lineWidth = 1;
    // Band handle markers
    for (let i = 0; i < 6; i++) {
      const bd = d.bands[i];
      const normX = Math.log2(bd.freq / 20) / Math.log2(1000);
      const px = gx + Math.max(0, Math.min(1, normX)) * gw;
      const py = zY - Math.max(-18, Math.min(18, bd.gainDb)) / 24 * (gh * 0.45);
      const sel = i === d.selectedBand;
      ctx.fillStyle = sel ? C.signal : C.info;
      ctx.fillRect(px - (sel ? 5 : 4), py - (sel ? 5 : 4), sel ? 10 : 8, sel ? 10 : 8);
      ctx.fillStyle = C.ink; ctx.font = MONO_SM;
      ctx.fillText(`B${i}`, px - 6, py - 8);
    }

    // Bottom split: Spectral denoiser + Lookahead limiter GR
    const by = ea.y + ea.h + 10, bh = H - by - 26;
    const lw = Math.floor((ea.w - 10) * 0.5);
    panelBox(ea.x, by, lw, bh, `SPECTRAL DENOISER REDUCTION (${(d.denoiseStrength * 100).toFixed(0)}%, AVG -${d.denoiseAvgDb.toFixed(1)} dB)`);
    const sx = ea.x + 12, sy = by + 26, sw = lw - 24, sh = bh - 36;
    ctx.fillStyle = C.bed; ctx.fillRect(sx, sy, sw, sh);
    const bW = sw / 16;
    for (let i = 0; i < 16; i++) {
      const preF = Math.max(0, Math.min(1, (d.dnPre[i] + 70) / 70));
      const postF = Math.max(0, Math.min(1, (d.dnPost[i] + 70) / 70));
      ctx.fillStyle = "rgba(157,167,170,0.3)";
      ctx.fillRect(sx + i * bW + 1, sy + sh - preF * sh, Math.max(2, bW - 2), preF * sh);
      ctx.fillStyle = C.ok;
      ctx.fillRect(sx + i * bW + 1, sy + sh - postF * sh, Math.max(2, bW - 2), postF * sh);
    }

    const rx = ea.x + lw + 10, rw = ea.w - lw - 10;
    panelBox(rx, by, rw, bh, `LOOKAHEAD LIMITER GR TRACE (CEIL ${d.limiterCeiling.toFixed(1)} dBTP)`);
    const lx = rx + 12, ly = by + 26, lgw = rw - 24, lgh = bh - 36;
    ctx.fillStyle = C.bed; ctx.fillRect(lx, ly, lgw, lgh);
    ctx.strokeStyle = C.fault; ctx.lineWidth = 1.8; ctx.beginPath();
    for (let i = 0; i < d.grTrace.length; i++) {
      const px = lx + (i / 47) * lgw;
      const py = ly + (Math.min(24, Math.abs(d.grTrace[i])) / 24) * lgh;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`0 dB`, lx + 4, ly + 11);
    ctx.fillText(`-24 dB GR`, lx + 4, ly + lgh - 4);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawInput();
    else if (mode === 1) drawCodecs();
    else if (mode === 2) drawLufs();
    else drawEq();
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
    if (m === 1) {
      const fa = cdFmtArea();
      if (x >= fa.x + 12 && x <= fa.x + fa.w - 12 && y >= fa.y + 28 && y <= fa.y + fa.h - 12) {
        const idx = Math.floor(((x - (fa.x + 12)) / (fa.w - 24)) * 7);
        if (idx >= 0 && idx < 7) setParam("codec_fmt", idx);
      }
    } else if (m === 2) {
      const ca = luCompArea();
      if (x >= ca.x && x <= ca.x + ca.w && y >= ca.y && y <= ca.y + ca.h) {
        const idx = Math.floor(((x - ca.x) / ca.w) * 3);
        if (idx >= 0 && idx < 3) setParam("target", idx);
      }
    } else if (m === 3) {
      const ea = eqArea();
      if (x >= ea.x + 12 && x <= ea.x + ea.w - 12 && y >= ea.y + 26 && y <= ea.y + ea.h - 10) {
        const eq = readEq();
        const gw = ea.w - 24;
        let best = 0, bestDist = 1e9;
        for (let i = 0; i < 6; i++) {
          const px = ea.x + 12 + (Math.log2(eq.bands[i].freq / 20) / Math.log2(1000)) * gw;
          const dist = Math.abs(x - px);
          if (dist < bestDist) { bestDist = dist; best = i; }
        }
        setParam("eq_sel", best);
      }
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
    bind("ctl-preamp", "preamp");
    bind("ctl-gate", "gate_thr");
    bind("ctl-mix", "tone_mix");
    bind("ctl-noise", "noise_db");
    bind("ctl-tone", "tone_freq");

    for (let i = 0; i < 7; i++) $(`btn-fmt-${i}`).addEventListener("click", () => setParam("codec_fmt", i));
    $("btn-bit-16").addEventListener("click", () => setParam("bit_depth", 16));
    $("btn-bit-24").addEventListener("click", () => setParam("bit_depth", 24));
    $("btn-bit-32").addEventListener("click", () => setParam("bit_depth", 32));
    $("btn-dither").addEventListener("click", () => dispatch("toggle_dither"));
    for (let i = 0; i < 4; i++) $(`btn-sr-${i}`).addEventListener("click", () => setParam("src_idx", i));
    bind("ctl-beta", "kaiser_beta");

    for (let i = 0; i < 3; i++) $(`btn-tgt-${i}`).addEventListener("click", () => setParam("target", i));
    bind("ctl-width", "width");
    $("btn-inv-r").addEventListener("click", () => dispatch("toggle_inv_r"));

    const bandGrid = $("eq-band-btns");
    if (bandGrid) {
      for (let i = 0; i < 6; i++) {
        const b = document.createElement("button");
        b.className = "btn small"; b.id = `btn-eq-${i}`; b.textContent = `B${i}`;
        b.addEventListener("click", () => setParam("eq_sel", i));
        bandGrid.appendChild(b);
      }
    }
    bind("ctl-eq-gain", "eq_gain");
    bind("ctl-eq-freq", "eq_freq");
    bind("ctl-eq-q", "eq_q");
    bind("ctl-dn-str", "dn_str");
    bind("ctl-lim-ceil", "lim_ceil");
    bind("ctl-lim-rel", "lim_rel");
    $("btn-eq-flat").addEventListener("click", () => dispatch("eq_flat"));
    $("btn-audition").addEventListener("click", () => dispatch("audition"));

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
      const resp = await fetch("audio_pro_studio.wasm");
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
