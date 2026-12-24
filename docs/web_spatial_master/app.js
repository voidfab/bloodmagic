(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["hrtf", "dyn", "pitch", "granular"];
  const MODE_TITLES = ["SPATIAL HRTF", "MASTER DYN", "PITCH & TIME", "GRANULAR"];
  const H_ERRS = ["OK", "BadSampleRate", "NaNInput", "BadDistance"];
  const D_ERRS = ["OK", "InvertedBand", "NaNInput", "BadCeiling"];
  const P_ERRS = ["OK", "SemitoneOutOfRange", "NotPow2", "NaNInput"];
  const R_ERRS = ["OK", "EmptyBuffer", "VoiceCapExceeded", "NaNInput"];
  const WIN_NAMES = ["Hann", "Tukey", "Gaussian", "Triangle"];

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
    h_az: 0, az: 0, azimuth: 0,
    h_el: 1, el: 1, elevation: 1,
    h_dist: 2, dist: 2, distance: 2,
    h_sr: 3, sr: 3, sample_rate: 3,
    h_yaw: 4, yaw: 4,
    h_nan: 5,
    h_head: 6, head_radius: 6,
    h_ref: 7, ref_dist: 7,
    d_thr: 10, thr: 10, threshold: 10,
    d_ratio: 11, ratio: 11,
    d_knee: 12, knee: 12,
    d_makeup: 13, makeup: 13,
    d_ceil: 14, ceil: 14, ceiling: 14,
    d_width: 15, width: 15,
    d_blo: 16, band_lo: 16,
    d_bhi: 17, band_hi: 17,
    d_nan: 18,
    d_lim: 19, limiter: 19,
    p_freq: 20, freq: 20,
    p_semi: 21, semi: 21, semitones: 21,
    p_n: 22, fft_n: 22,
    p_sr: 23,
    p_win: 24, hann: 24,
    p_harm: 25, harm: 25,
    p_stretch: 26, stretch: 26,
    r_win: 30, win_shape: 30,
    r_dens: 31, density: 31,
    r_size: 32, grain_size: 32,
    r_spread: 33, spread: 33,
    r_cap: 34, voice_cap: 34,
    r_blen: 35, buf_len: 35,
    r_tukey: 36, tukey: 36,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    H_AZ: 4, H_EL: 5, H_DIST: 6, H_SR: 7, H_YAW: 8, H_NAN: 9, H_HEAD: 10, H_REF: 11,
    H_ITD_MS: 12, H_ITD_SAMP: 13, H_ILD_DB: 14, H_ATT_DB: 15, H_GL: 16, H_GR: 17,
    H_EIN: 18, H_EOUT: 19, H_EERR: 20, H_ERR: 21,
    D_THR: 24, D_RATIO: 25, D_KNEE: 26, D_MAKEUP: 27, D_CEIL: 28, D_WIDTH: 29,
    D_BLO: 30, D_BHI: 31, D_NAN: 32, D_LIM: 33, D_MAXGR: 34, D_PK_IN: 35,
    D_PK_OUT: 36, D_CLAMP: 37, D_CORR: 38, D_ERR: 39,
    P_FREQ: 44, P_SEMI: 45, P_N: 46, P_SR: 47, P_WIN: 48, P_HARM: 49, P_STRETCH: 50,
    P_RATIO: 51, P_FOUT: 52, P_PEAK_BIN: 53, P_FEST: 54, P_PEAK_DB: 55, P_ERR: 56,
    R_WIN: 60, R_DENS: 61, R_SIZE: 62, R_SPREAD: 63, R_CAP: 64, R_BLEN: 65, R_TUKEY: 66,
    R_ACTIVE: 67, R_DROPPED: 68, R_RMS: 69, R_MEAN_PAN: 70, R_SPAWNS: 71, R_ERR: 72,
    MCP_CMDS: 80, MCP_CODE: 81, MCP_OP: 82, CLICKS: 83,
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across Spatial HRTF, Master Dyn, Pitch & Time, and Granular.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (hrtf|dyn|pitch|granular or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "hrtf_eval", description: "Evaluate Woodworth ITD/ILD and FOA ACN/SN3D rotation energy.", inputSchema: { type: "object", properties: {} } },
    { name: "granular_step", description: "Advance deterministic grain cloud by dt seconds.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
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
    for (let i = 0; i < n; i++) out[i] = enc[i];
    return n;
  }

  function readHrtf() {
    const t = tel();
    const err = Math.round(t[TEL.H_ERR]);
    return {
      az: +t[TEL.H_AZ].toFixed(1),
      el: +t[TEL.H_EL].toFixed(1),
      dist: +t[TEL.H_DIST].toFixed(2),
      sr: Math.round(t[TEL.H_SR]),
      yaw: +t[TEL.H_YAW].toFixed(1),
      injectNan: t[TEL.H_NAN] > 0.5,
      headRadius: +t[TEL.H_HEAD].toFixed(4),
      refDist: +t[TEL.H_REF].toFixed(2),
      itdMs: +t[TEL.H_ITD_MS].toFixed(3),
      itdSamples: +t[TEL.H_ITD_SAMP].toFixed(2),
      ildDb: +t[TEL.H_ILD_DB].toFixed(2),
      attDb: +t[TEL.H_ATT_DB].toFixed(2),
      gainL: +t[TEL.H_GL].toFixed(3),
      gainR: +t[TEL.H_GR].toFixed(3),
      foaEnergyIn: +t[TEL.H_EIN].toFixed(4),
      foaEnergyOut: +t[TEL.H_EOUT].toFixed(4),
      foaEnergyErr: +t[TEL.H_EERR].toFixed(6),
      foaIn: Array.from(new Float32Array(memory.buffer, wasm.get_hrtf_foa_ptr(), 4)),
      foaRot: Array.from(new Float32Array(memory.buffer, wasm.get_hrtf_foar_ptr(), 4)),
      irL: Array.from(new Float32Array(memory.buffer, wasm.get_hrtf_l_ptr(), 64)),
      irR: Array.from(new Float32Array(memory.buffer, wasm.get_hrtf_r_ptr(), 64)),
      panProfile: Array.from(new Float32Array(memory.buffer, wasm.get_hrtf_pan_ptr(), 32)),
      errCode: err,
      err: H_ERRS[err] || "Unknown",
      ok: err === 0,
    };
  }

  function readDyn() {
    const t = tel();
    const err = Math.round(t[TEL.D_ERR]);
    return {
      threshDb: +t[TEL.D_THR].toFixed(1),
      ratio: +t[TEL.D_RATIO].toFixed(1),
      kneeDb: +t[TEL.D_KNEE].toFixed(1),
      makeupDb: +t[TEL.D_MAKEUP].toFixed(1),
      ceilDb: +t[TEL.D_CEIL].toFixed(1),
      width: +t[TEL.D_WIDTH].toFixed(2),
      bandLo: Math.round(t[TEL.D_BLO]),
      bandHi: Math.round(t[TEL.D_BHI]),
      injectNan: t[TEL.D_NAN] > 0.5,
      limiterOn: t[TEL.D_LIM] > 0.5,
      maxGrDb: +t[TEL.D_MAXGR].toFixed(2),
      peakInDb: +t[TEL.D_PK_IN].toFixed(2),
      peakOutDb: +t[TEL.D_PK_OUT].toFixed(2),
      clampedSamples: Math.round(t[TEL.D_CLAMP]),
      msCorrelation: +t[TEL.D_CORR].toFixed(3),
      curve: Array.from(new Float32Array(memory.buffer, wasm.get_dyn_crv_ptr(), 64)),
      inEnv: Array.from(new Float32Array(memory.buffer, wasm.get_dyn_in_ptr(), 64)),
      outEnv: Array.from(new Float32Array(memory.buffer, wasm.get_dyn_out_ptr(), 64)),
      gr: Array.from(new Float32Array(memory.buffer, wasm.get_dyn_gr_ptr(), 64)),
      errCode: err,
      err: D_ERRS[err] || "Unknown",
      ok: err === 0,
    };
  }

  function readPitch() {
    const t = tel();
    const err = Math.round(t[TEL.P_ERR]);
    const n = Math.round(t[TEL.P_N]);
    const bins = n === 16 || n === 32 || n === 64 ? n >> 1 : 0;
    return {
      freqHz: +t[TEL.P_FREQ].toFixed(1),
      semitones: +t[TEL.P_SEMI].toFixed(1),
      fftN: n,
      sr: Math.round(t[TEL.P_SR]),
      hannOn: t[TEL.P_WIN] > 0.5,
      harmMix: +t[TEL.P_HARM].toFixed(2),
      stretch: +t[TEL.P_STRETCH].toFixed(2),
      ratio: +t[TEL.P_RATIO].toFixed(4),
      outFreqHz: +t[TEL.P_FOUT].toFixed(1),
      peakBin: Math.round(t[TEL.P_PEAK_BIN]),
      estFreqHz: +t[TEL.P_FEST].toFixed(1),
      peakDb: +t[TEL.P_PEAK_DB].toFixed(2),
      sig: Array.from(new Float32Array(memory.buffer, wasm.get_pitch_sig_ptr(), 64)),
      mag: Array.from(new Float32Array(memory.buffer, wasm.get_pitch_mag_ptr(), bins || 32)),
      shifted: Array.from(new Float32Array(memory.buffer, wasm.get_pitch_shft_ptr(), bins || 32)),
      errCode: err,
      err: P_ERRS[err] || "Unknown",
      ok: err === 0,
    };
  }

  function readGranular() {
    const t = tel();
    const err = Math.round(t[TEL.R_ERR]);
    const winId = Math.round(t[TEL.R_WIN]) % 4;
    return {
      windowId: winId,
      windowName: WIN_NAMES[winId],
      density: +t[TEL.R_DENS].toFixed(1),
      sizeMs: +t[TEL.R_SIZE].toFixed(1),
      spread: +t[TEL.R_SPREAD].toFixed(2),
      voiceCap: Math.round(t[TEL.R_CAP]),
      bufLen: Math.round(t[TEL.R_BLEN]),
      tukeyAlpha: +t[TEL.R_TUKEY].toFixed(2),
      active: Math.round(t[TEL.R_ACTIVE]),
      dropped: Math.round(t[TEL.R_DROPPED]),
      rms: +t[TEL.R_RMS].toFixed(3),
      meanPan: +t[TEL.R_MEAN_PAN].toFixed(3),
      spawns: Math.round(t[TEL.R_SPAWNS]),
      win: Array.from(new Float32Array(memory.buffer, wasm.get_grain_win_ptr(), 64)),
      buf: Array.from(new Float32Array(memory.buffer, wasm.get_grain_buf_ptr(), 64)),
      pans: Array.from(new Float32Array(memory.buffer, wasm.get_grain_pan_ptr(), 24)),
      pos: Array.from(new Float32Array(memory.buffer, wasm.get_grain_pos_ptr(), 24)),
      amps: Array.from(new Float32Array(memory.buffer, wasm.get_grain_amp_ptr(), 24)),
      errCode: err,
      err: R_ERRS[err] || "Unknown",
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
      modeName: MODES[mode] || "hrtf",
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
      hrtf: readHrtf(),
      dyn: readDyn(),
      pitch: readPitch(),
      granular: readGranular(),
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
    else if (action === "reset") wasm.init_studio(5401);
    else if (action === "h_badsr") wasm.set_param(3, t[TEL.H_SR] < 8000 ? 48000 : 4000);
    else if (action === "h_nan") wasm.set_param(5, t[TEL.H_NAN] > 0.5 ? 0 : 1);
    else if (action === "h_eval") wasm.hrtf_eval();
    else if (action === "d_lim") wasm.set_param(19, t[TEL.D_LIM] > 0.5 ? 0 : 1);
    else if (action === "d_inv") {
      if (t[TEL.D_BLO] >= t[TEL.D_BHI]) { wasm.set_param(16, 120); wasm.set_param(17, 4000); }
      else { wasm.set_param(16, 5000); wasm.set_param(17, 1000); }
    }
    else if (action === "d_nan") wasm.set_param(18, t[TEL.D_NAN] > 0.5 ? 0 : 1);
    else if (action === "p_win") wasm.set_param(24, t[TEL.P_WIN] > 0.5 ? 0 : 1);
    else if (action === "p_oor") wasm.set_param(21, t[TEL.P_SEMI] > 24 ? 7 : 30);
    else if (action === "p_np2") wasm.set_param(22, Math.round(t[TEL.P_N]) === 48 ? 64 : 48);
    else if (action === "r_buf") wasm.set_param(35, Math.round(t[TEL.R_BLEN]) === 0 ? 64 : 0);
    else if (action === "r_captest") { wasm.set_param(31, 48); wasm.set_param(32, 200); wasm.set_param(34, 6); }
    else if (action === "r_step") wasm.granular_step(0.03);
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "spatial_master_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      } else if (name === "hrtf_eval") {
        const rc = wasm.mcp_exec(8, 0, 0);
        result = { content: [{ type: "text", text: JSON.stringify({ code: rc, hrtf: readHrtf() }) }] };
      } else if (name === "granular_step") {
        const rc = wasm.mcp_exec(9, 0, Number(a.dt || 0.03));
        result = { content: [{ type: "text", text: JSON.stringify({ code: rc, granular: readGranular() }) }] };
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

    setText("k0-v", `${t[TEL.H_ITD_MS].toFixed(2)}ms ${H_ERRS[Math.round(t[TEL.H_ERR])]}`);
    setText("k1-v", `GR=${t[TEL.D_MAXGR].toFixed(1)}dB ${D_ERRS[Math.round(t[TEL.D_ERR])]}`);
    setText("k2-v", `bin=${Math.round(t[TEL.P_PEAK_BIN])} ×${t[TEL.P_RATIO].toFixed(2)} ${P_ERRS[Math.round(t[TEL.P_ERR])]}`);
    setText("k3-v", `${Math.round(t[TEL.R_ACTIVE])}/${Math.round(t[TEL.R_CAP])} ${R_ERRS[Math.round(t[TEL.R_ERR])]}`);

    setText("v-h-az", String(Math.round(t[TEL.H_AZ]))); setVal("ctl-h-az", Math.round(t[TEL.H_AZ]));
    setText("v-h-el", String(Math.round(t[TEL.H_EL]))); setVal("ctl-h-el", Math.round(t[TEL.H_EL]));
    setText("v-h-dist", t[TEL.H_DIST].toFixed(2)); setVal("ctl-h-dist", t[TEL.H_DIST].toFixed(1));
    setText("v-h-sr", String(Math.round(t[TEL.H_SR])));
    setText("v-h-yaw", String(Math.round(t[TEL.H_YAW]))); setVal("ctl-h-yaw", Math.round(t[TEL.H_YAW]));
    setText("v-h-head", t[TEL.H_HEAD].toFixed(4)); setVal("ctl-h-head", t[TEL.H_HEAD].toFixed(4));
    setText("btn-h-nan", t[TEL.H_NAN] > 0.5 ? "Clear NaN" : "Inject NaN");
    setText("btn-h-badsr", t[TEL.H_SR] < 8000 ? "Restore 48k" : "Test Bad SR");

    setText("v-d-thr", t[TEL.D_THR].toFixed(1)); setVal("ctl-d-thr", Math.round(t[TEL.D_THR]));
    setText("v-d-ratio", t[TEL.D_RATIO].toFixed(1)); setVal("ctl-d-ratio", t[TEL.D_RATIO].toFixed(1));
    setText("v-d-knee", t[TEL.D_KNEE].toFixed(1)); setVal("ctl-d-knee", Math.round(t[TEL.D_KNEE]));
    setText("v-d-makeup", t[TEL.D_MAKEUP].toFixed(1)); setVal("ctl-d-makeup", t[TEL.D_MAKEUP].toFixed(1));
    setText("v-d-ceil", t[TEL.D_CEIL].toFixed(1)); setVal("ctl-d-ceil", t[TEL.D_CEIL].toFixed(1));
    setText("v-d-width", t[TEL.D_WIDTH].toFixed(2)); setVal("ctl-d-width", t[TEL.D_WIDTH].toFixed(2));
    setText("v-d-blo", String(Math.round(t[TEL.D_BLO]))); setVal("ctl-d-blo", Math.round(t[TEL.D_BLO]));
    setText("v-d-bhi", String(Math.round(t[TEL.D_BHI]))); setVal("ctl-d-bhi", Math.round(t[TEL.D_BHI]));
    const limOn = t[TEL.D_LIM] > 0.5;
    setText("btn-d-lim", `Limiter: ${limOn ? "ON" : "OFF"}`); toggleClass("btn-d-lim", "ok", limOn);
    setText("btn-d-inv", t[TEL.D_BLO] >= t[TEL.D_BHI] ? "Fix Band" : "Invert Band");
    setText("btn-d-nan", t[TEL.D_NAN] > 0.5 ? "Clear NaN" : "Inject NaN");

    setText("v-p-freq", String(Math.round(t[TEL.P_FREQ]))); setVal("ctl-p-freq", Math.round(t[TEL.P_FREQ]));
    setText("v-p-semi", t[TEL.P_SEMI].toFixed(1)); setVal("ctl-p-semi", Math.round(t[TEL.P_SEMI]));
    setVal("ctl-p-n", String(Math.round(t[TEL.P_N])));
    setText("v-p-harm", t[TEL.P_HARM].toFixed(2)); setVal("ctl-p-harm", t[TEL.P_HARM].toFixed(2));
    setText("v-p-stretch", t[TEL.P_STRETCH].toFixed(2)); setVal("ctl-p-stretch", t[TEL.P_STRETCH].toFixed(2));
    const hannOn = t[TEL.P_WIN] > 0.5;
    setText("btn-p-win", `Hann: ${hannOn ? "ON" : "OFF"}`); toggleClass("btn-p-win", "ok", hannOn);
    setText("btn-p-oor", t[TEL.P_SEMI] > 24 ? "Restore +7" : "Test +30 st");
    setText("btn-p-np2", Math.round(t[TEL.P_N]) === 48 ? "Restore N=64" : "Test N=48");

    setVal("ctl-r-win", String(Math.round(t[TEL.R_WIN]) % 4));
    setText("v-r-dens", String(Math.round(t[TEL.R_DENS]))); setVal("ctl-r-dens", Math.round(t[TEL.R_DENS]));
    setText("v-r-size", String(Math.round(t[TEL.R_SIZE]))); setVal("ctl-r-size", Math.round(t[TEL.R_SIZE]));
    setText("v-r-spread", t[TEL.R_SPREAD].toFixed(2)); setVal("ctl-r-spread", t[TEL.R_SPREAD].toFixed(2));
    setText("v-r-cap", String(Math.round(t[TEL.R_CAP]))); setVal("ctl-r-cap", Math.round(t[TEL.R_CAP]));
    setText("v-r-tukey", t[TEL.R_TUKEY].toFixed(2)); setVal("ctl-r-tukey", t[TEL.R_TUKEY].toFixed(2));
    const bufLen = Math.round(t[TEL.R_BLEN]);
    setText("btn-r-buf", bufLen === 0 ? "Buffer: EMPTY" : `Buffer: ${bufLen}`);
    toggleClass("btn-r-buf", "ok", bufLen > 0);
    toggleClass("btn-r-buf", "fault", bufLen === 0);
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
    wasm.init_studio(5401);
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

  function drawHrtf() {
    const h = readHrtf();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`SPATIAL HRTF  ·  WOODWORTH ITD/ILD + FOA ACN/SN3D  ·  ${h.ok ? "OK" : "GUARD: " + h.err}`, 16, 26);
    ctx.fillStyle = h.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`az=${h.az}°  el=${h.el}°  ITD=${h.itdMs}ms (${h.itdSamples} samp)  ILD=${h.ildDb}dB  att=${h.attDb}dB  E_err=${h.foaEnergyErr}`, 16, 44);

    // Polar radar
    const px = 16, py = 60, pw = Math.floor((W - 44) * 0.48), ph = H - py - 34;
    panel(px, py, pw, ph, C.face, h.ok ? C.rule : C.fault);
    const cx = px + pw * 0.5, cy = py + ph * 0.52;
    const rad = Math.min(pw, ph) * 0.36;
    ctx.strokeStyle = C.rule;
    for (const k of [0.35, 0.7, 1.0]) { ctx.beginPath(); ctx.arc(cx, cy, rad * k, 0, Math.PI * 2); ctx.stroke(); }
    // Energy profile
    ctx.fillStyle = "rgba(255,113,61,0.16)";
    ctx.strokeStyle = C.signal;
    ctx.beginPath();
    h.panProfile.forEach((v, i) => {
      const a = -Math.PI + (i / 32) * Math.PI * 2 - Math.PI / 2;
      const rr = rad * Math.min(1, v);
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Source dot
    const sa = (h.az + h.yaw) * Math.PI / 180 - Math.PI / 2;
    const sr = rad * Math.min(1, 0.25 + (h.dist / 16) * 0.75);
    const sx = cx + Math.cos(sa) * sr, sy = cy + Math.sin(sa) * sr;
    ctx.strokeStyle = C.info; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(sx, sy); ctx.stroke();
    ctx.fillStyle = C.signal; ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.fill();
    // Head
    ctx.fillStyle = C.raised; ctx.strokeStyle = C.edge;
    ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.muted; ctx.fillText("L", cx - 26, cy + 4); ctx.fillText("R", cx + 18, cy + 4);

    // Right column: L/R IR + FOA bars
    const rx = px + pw + 12, rw = W - rx - 16, rh1 = Math.floor(ph * 0.56);
    panel(rx, py, rw, rh1, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("BINAURAL IR PREVIEW (L=INFO, R=SIGNAL)", rx + 12, py + 20);
    const drawWave = (arr, col, yo) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
      arr.forEach((v, i) => {
        const x = rx + 12 + (i / 63) * (rw - 24);
        const y = yo - v * (rh1 * 0.16);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke(); ctx.lineWidth = 1;
    };
    drawWave(h.irL, C.info, py + rh1 * 0.42);
    drawWave(h.irR, C.signal, py + rh1 * 0.78);

    const ry2 = py + rh1 + 10, rh2 = ph - rh1 - 10;
    panel(rx, ry2, rw, rh2, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("FOA ACN/SN3D ROTATED (W Y Z X)", rx + 12, ry2 + 20);
    const labels = ["W", "Y", "Z", "X"];
    labels.forEach((lb, i) => {
      const y = ry2 + 38 + i * 26;
      const v0 = h.foaIn[i], v1 = h.foaRot[i];
      ctx.fillStyle = C.ink; ctx.fillText(`${lb}  in=${v0.toFixed(2)}  rot=${v1.toFixed(2)}`, rx + 12, y);
      const bx = rx + 185, bw = Math.max(40, rw - 205);
      ctx.fillStyle = C.raised; ctx.fillRect(bx, y - 8, bw, 8);
      ctx.fillStyle = C.ok;
      const frac = (v1 + 1) * 0.5;
      ctx.fillRect(bx, y - 8, bw * Math.max(0, Math.min(1, frac)), 8);
    });
  }

  function drawDyn() {
    const d = readDyn();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`MASTER DYN  ·  SOFT-KNEE + TRUE-PEAK + M/S  ·  ${d.ok ? "OK" : "GUARD: " + d.err}`, 16, 26);
    ctx.fillStyle = d.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`maxGR=${d.maxGrDb}dB  pk ${d.peakInDb}→${d.peakOutDb}dBTP  clamped=${d.clampedSamples}  M/S corr=${d.msCorrelation}  band=${d.bandLo}-${d.bandHi}Hz`, 16, 44);

    const px = 16, py = 60, pw = Math.floor((W - 44) * 0.48), ph = H - py - 34;
    panel(px, py, pw, ph, C.face, d.ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText("TRANSFER CURVE (-60..0 dB)", px + 12, py + 20);
    const gx = px + 26, gy = py + 32, gw = pw - 42, gh = ph - 52;
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx, gy, gw, gh);
    ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(gx, gy + gh); ctx.lineTo(gx + gw, gy); ctx.stroke(); ctx.setLineDash([]);
    // Ceiling line
    const cy = gy + gh - ((d.ceilDb + 60) / 60) * gh;
    ctx.strokeStyle = C.fault; ctx.beginPath(); ctx.moveTo(gx, cy); ctx.lineTo(gx + gw, cy); ctx.stroke();
    // Curve
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2.5; ctx.beginPath();
    d.curve.forEach((yv, i) => {
      const x = gx + (i / 63) * gw;
      const y = gy + gh - Math.max(0, Math.min(1, (yv + 60) / 60)) * gh;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.lineWidth = 1;

    const rx = px + pw + 12, rw = W - rx - 16;
    panel(rx, py, rw, ph, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText("PROGRAM ENVELOPE (IN=MUTED, OUT=OK, GR=SIGNAL)", rx + 12, py + 20);
    const ex = rx + 16, ey = py + 36, ew = rw - 32, eh = ph - 60;
    ctx.strokeStyle = C.rule; ctx.strokeRect(ex, ey, ew, eh);
    const plotEnv = (arr, col, scale) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
      arr.forEach((v, i) => {
        const x = ex + (i / 63) * ew;
        const y = ey + eh - Math.max(0, Math.min(1, v * scale)) * eh;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke(); ctx.lineWidth = 1;
    };
    plotEnv(d.inEnv, C.muted, 0.72);
    plotEnv(d.outEnv, C.ok, 0.72);
    plotEnv(d.gr, C.signal, 1 / 24);
  }

  function drawPitch() {
    const p = readPitch();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`PITCH & TIME  ·  HANN DFT PEAK DETECTOR  ·  ${p.ok ? "OK" : "GUARD: " + p.err}`, 16, 26);
    ctx.fillStyle = p.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`in=${p.freqHz}Hz  est=${p.estFreqHz}Hz (bin ${p.peakBin})  shift=${p.semitones}st (×${p.ratio})  out=${p.outFreqHz}Hz  N=${p.fftN}`, 16, 44);

    const px = 16, py = 60, pw = W - 32, ph1 = Math.floor((H - py - 46) * 0.58);
    panel(px, py, pw, ph1, C.face, p.ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText("DFT SPECTRUM (INFO=INPUT, SIGNAL=PITCH-SHIFTED)", px + 12, py + 20);
    const gx = px + 16, gy = py + 32, gw = pw - 32, gh = ph1 - 46;
    const nBins = p.mag.length || 32;
    const bw = Math.max(4, (gw / nBins) * 0.44);
    for (let k = 0; k < nBins; k++) {
      const bx = gx + (k / nBins) * gw;
      const hm = Math.min(1, p.mag[k] * 1.4) * gh;
      const hs = Math.min(1, p.shifted[k] * 1.4) * gh;
      ctx.fillStyle = k === p.peakBin ? C.ok : C.info;
      ctx.fillRect(bx, gy + gh - hm, bw, hm);
      ctx.fillStyle = C.signal;
      ctx.fillRect(bx + bw + 1, gy + gh - hs, bw, hs);
    }

    const py2 = py + ph1 + 12, ph2 = H - py2 - 34;
    panel(px, py2, pw, ph2, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`WINDOWED SIGNAL (HANN=${p.hannOn ? "ON" : "OFF"}, STRETCH=${p.stretch}×)`, px + 12, py2 + 20);
    ctx.strokeStyle = C.ok; ctx.lineWidth = 2; ctx.beginPath();
    p.sig.forEach((v, i) => {
      const x = px + 16 + (i / 63) * (pw - 32);
      const y = py2 + ph2 * 0.56 - v * (ph2 * 0.3);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.lineWidth = 1;
  }

  function drawGranular() {
    const r = readGranular();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`GRANULAR CLOUD  ·  ${r.windowName.toUpperCase()} WINDOW  ·  ${r.ok ? "OK" : "GUARD: " + r.err}`, 16, 26);
    ctx.fillStyle = r.ok ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`active=${r.active}/${r.voiceCap}  dropped=${r.dropped}  density=${r.density}/s  size=${r.sizeMs}ms  meanPan=${r.meanPan}  RMS=${r.rms}`, 16, 44);

    const px = 16, py = 60, pw = Math.floor((W - 44) * 0.56), ph = H - py - 34;
    panel(px, py, pw, ph, C.face, r.ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.fillText("GRAIN CLOUD (X=POS, Y=PAN L/R, SIZE=AMP)", px + 12, py + 20);
    const cx = px + 16, cy = py + 32, cw = pw - 32, ch = ph - 48;
    ctx.strokeStyle = C.rule; ctx.strokeRect(cx, cy, cw, ch);
    ctx.strokeStyle = "#1f2428"; ctx.beginPath(); ctx.moveTo(cx, cy + ch * 0.5); ctx.lineTo(cx + cw, cy + ch * 0.5); ctx.stroke();
    for (let i = 0; i < 24; i++) {
      const amp = r.amps[i];
      if (amp <= 0.01) continue;
      const gx = cx + r.pos[i] * cw;
      const gy = cy + (0.5 - r.pans[i] * 0.45) * ch;
      const rad = 4 + amp * 12;
      ctx.fillStyle = `rgba(255,113,61,${0.25 + amp * 0.65})`;
      ctx.beginPath(); ctx.arc(gx, gy, rad, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = C.ok; ctx.beginPath(); ctx.arc(gx, gy, rad, 0, Math.PI * 2); ctx.stroke();
    }

    const rx = px + pw + 12, rw = W - rx - 16;
    panel(rx, py, rw, ph, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.fillText(`ENVELOPE: ${r.windowName.toUpperCase()}`, rx + 12, py + 20);
    const wx = rx + 16, wy = py + 36, ww = rw - 32, wh = ph * 0.42;
    ctx.strokeStyle = C.rule; ctx.strokeRect(wx, wy, ww, wh);
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2.5; ctx.beginPath();
    r.win.forEach((v, i) => {
      const x = wx + (i / 63) * ww;
      const y = wy + wh - v * (wh - 8) - 4;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.lineWidth = 1;
    // Source buffer
    const bx = rx + 16, by = wy + wh + 26, bw = rw - 32, bh = ph - (wh + 82);
    ctx.fillStyle = C.muted; ctx.fillText(`SOURCE BUFFER (LEN=${r.bufLen})`, bx, by - 8);
    ctx.strokeStyle = C.rule; ctx.strokeRect(bx, by, bw, bh);
    if (r.bufLen > 0) {
      ctx.strokeStyle = C.info; ctx.lineWidth = 1.6; ctx.beginPath();
      r.buf.forEach((v, i) => {
        const x = bx + (i / 63) * bw;
        const y = by + bh * 0.5 - v * (bh * 0.36);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke(); ctx.lineWidth = 1;
    } else {
      ctx.fillStyle = C.fault; ctx.fillText("EMPTY BUFFER GUARD", bx + 12, by + bh * 0.5);
    }
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawHrtf();
    else if (mode === 1) drawDyn();
    else if (mode === 2) drawPitch();
    else drawGranular();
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

    bind("ctl-h-az", "h_az");
    bind("ctl-h-el", "h_el");
    bind("ctl-h-dist", "h_dist");
    bind("ctl-h-sr", "h_sr");
    bind("ctl-h-yaw", "h_yaw");
    bind("ctl-h-head", "h_head");
    $("btn-h-badsr").addEventListener("click", () => dispatch("h_badsr"));
    $("btn-h-nan").addEventListener("click", () => dispatch("h_nan"));
    $("btn-h-eval").addEventListener("click", () => dispatch("h_eval"));

    bind("ctl-d-thr", "d_thr");
    bind("ctl-d-ratio", "d_ratio");
    bind("ctl-d-knee", "d_knee");
    bind("ctl-d-makeup", "d_makeup");
    bind("ctl-d-ceil", "d_ceil");
    bind("ctl-d-width", "d_width");
    bind("ctl-d-blo", "d_blo");
    bind("ctl-d-bhi", "d_bhi");
    $("btn-d-lim").addEventListener("click", () => dispatch("d_lim"));
    $("btn-d-inv").addEventListener("click", () => dispatch("d_inv"));
    $("btn-d-nan").addEventListener("click", () => dispatch("d_nan"));

    bind("ctl-p-freq", "p_freq");
    bind("ctl-p-semi", "p_semi");
    bindSel("ctl-p-n", "p_n");
    bind("ctl-p-harm", "p_harm");
    bind("ctl-p-stretch", "p_stretch");
    $("btn-p-win").addEventListener("click", () => dispatch("p_win"));
    $("btn-p-oor").addEventListener("click", () => dispatch("p_oor"));
    $("btn-p-np2").addEventListener("click", () => dispatch("p_np2"));

    bindSel("ctl-r-win", "r_win");
    bind("ctl-r-dens", "r_dens");
    bind("ctl-r-size", "r_size");
    bind("ctl-r-spread", "r_spread");
    bind("ctl-r-cap", "r_cap");
    bind("ctl-r-tukey", "r_tukey");
    $("btn-r-buf").addEventListener("click", () => dispatch("r_buf"));
    $("btn-r-captest").addEventListener("click", () => dispatch("r_captest"));
    $("btn-r-step").addEventListener("click", () => dispatch("r_step"));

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
      const resp = await fetch("spatial_master_studio.wasm");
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
