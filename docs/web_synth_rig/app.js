(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const ctx = stage.getContext("2d");

  const MODES = ["ik", "synth", "lsystem"];
  const MODE_TITLES = ["FABRIK IK + Spring Tail", "PolyBLEP Synth + FFT Spectrum", "3D L-System Growth"];
  const WAVES = ["saw", "square", "triangle", "supersaw"];
  const PRESETS = ["conifer", "willow", "coral", "lightning"];
  const PRESET_LABELS = ["Conifer", "Willow", "Coral", "Lightning"];

  const TEL = {
    MODE: 0, FRAME: 1, RUNNING: 2, PASS: 3, FAIL: 4,
    IK_TX: 5, IK_TY: 6, IK_CONE: 7, IK_WIND: 8, IK_DRIFT: 9, IK_ERR: 10, IK_CLAMP: 11, IK_AUTO: 12,
    SWAVE: 13, SFREQ: 14, SCUTOFF: 15, SRES: 16, SDETUNE: 17, SPEAK: 18, SRMS: 19,
    LS_PRESET: 20, LS_DEPTH: 21, LS_ANGLE: 22, LS_SEGS: 23, LS_GROWTH: 24, LS_YAW: 25, LS_PITCH: 26, LS_ZOOM: 27, LS_AUTO: 28, LS_TIPS: 29,
    CLICKS: 30, SAUDIO: 31,
  };

  let wasm = null;
  let memory = null;
  let wasmBytes = 0;
  let importCount = 0;
  let exportCount = 0;
  let W = 960;
  let H = 600;
  let dpr = 1;
  let lastTs = 0;
  let dragging = false;
  let dragLastX = 0;
  let dragLastY = 0;
  let mcpVisible = false;

  // WebAudio preview strictly gated by explicit user click
  let audioCtx = null;
  let audioGain = null;
  let audioSrc = null;
  let audioOn = false;

  function hexHash(h) {
    return "0x" + (h >>> 0).toString(16).padStart(8, "0");
  }

  function tel() {
    return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 32);
  }

  function parseMode(m) {
    if (typeof m === "number" && Number.isFinite(m)) {
      const n = m | 0;
      return n >= 0 && n <= 2 ? n : -1;
    }
    const s = String(m || "").trim().toLowerCase();
    if (s === "0" || s === "ik" || s === "fabrik" || s === "puppet" || s === "#mode-ik" || s === "mode-ik") return 0;
    if (s === "1" || s === "synth" || s === "polyblep" || s === "fft" || s === "#mode-synth" || s === "mode-synth") return 1;
    if (s === "2" || s === "lsystem" || s === "l-system" || s === "tree" || s === "#mode-lsystem" || s === "mode-lsystem") return 2;
    return -1;
  }

  function buildSnapshot() {
    const t = tel();
    const mode = wasm.get_mode();
    const hash = hexHash(wasm.get_hash());
    return {
      version: "1.0",
      app: "synth_rig_studio",
      mode: MODES[mode],
      modeIndex: mode,
      running: t[TEL.RUNNING] > 0.5,
      frame: Math.round(t[TEL.FRAME]),
      hash,
      asserts: { pass: Math.round(t[TEL.PASS]), fail: Math.round(t[TEL.FAIL]) },
      ik: {
        tx: Number(t[TEL.IK_TX].toFixed(3)),
        ty: Number(t[TEL.IK_TY].toFixed(3)),
        coneDeg: Number(t[TEL.IK_CONE].toFixed(1)),
        wind: Number(t[TEL.IK_WIND].toFixed(2)),
        drift: Number(t[TEL.IK_DRIFT].toFixed(6)),
        error: Number(t[TEL.IK_ERR].toFixed(4)),
        clamped: Math.round(t[TEL.IK_CLAMP]),
        auto: t[TEL.IK_AUTO] > 0.5,
      },
      synth: {
        wave: WAVES[Math.round(t[TEL.SWAVE])] || "saw",
        waveIndex: Math.round(t[TEL.SWAVE]),
        freqHz: Math.round(t[TEL.SFREQ]),
        cutoffHz: Math.round(t[TEL.SCUTOFF]),
        resonance: Number(t[TEL.SRES].toFixed(2)),
        detune: Number(t[TEL.SDETUNE].toFixed(2)),
        peakBin: Math.round(t[TEL.SPEAK]),
        rms: Number(t[TEL.SRMS].toFixed(4)),
        audioPreview: audioOn,
      },
      lsystem: {
        preset: PRESETS[Math.round(t[TEL.LS_PRESET])] || "conifer",
        presetIndex: Math.round(t[TEL.LS_PRESET]),
        depth: Math.round(t[TEL.LS_DEPTH]),
        angleDeg: Math.round(t[TEL.LS_ANGLE]),
        segments: Math.round(t[TEL.LS_SEGS]),
        tips: Math.round(t[TEL.LS_TIPS]),
        growth: Number(t[TEL.LS_GROWTH].toFixed(2)),
        yaw: Number(t[TEL.LS_YAW].toFixed(2)),
        pitch: Number(t[TEL.LS_PITCH].toFixed(2)),
        zoom: Number(t[TEL.LS_ZOOM].toFixed(2)),
        autoOrbit: t[TEL.LS_AUTO] > 0.5,
      },
    };
  }

  function formatCompact(s) {
    const snap = s || buildSnapshot();
    const lines = [
      `APP synth_rig_studio mode=${snap.mode} run=${snap.running ? 1 : 0} hash=${snap.hash}`,
    ];
    if (snap.modeIndex === 0) {
      lines.push(`IK target=(${snap.ik.tx},${snap.ik.ty}) cone=${snap.ik.coneDeg}deg wind=${snap.ik.wind} auto=${snap.ik.auto ? 1 : 0}`);
      lines.push(`IK drift=${snap.ik.drift} err=${snap.ik.error} clamps=${snap.ik.clamped}`);
    } else if (snap.modeIndex === 1) {
      lines.push(`SYNTH wave=${snap.synth.wave} freq=${snap.synth.freqHz}Hz cutoff=${snap.synth.cutoffHz}Hz res=${snap.synth.resonance} det=${snap.synth.detune}`);
      lines.push(`FFT peakBin=${snap.synth.peakBin} rms=${snap.synth.rms} audio=${snap.synth.audioPreview ? 1 : 0}`);
    } else {
      lines.push(`LSYS preset=${snap.lsystem.preset} depth=${snap.lsystem.depth} angle=${snap.lsystem.angleDeg}deg zoom=${snap.lsystem.zoom}`);
      lines.push(`LSYS segs=${snap.lsystem.segments} tips=${snap.lsystem.tips} growth=${snap.lsystem.growth} orbit=${snap.lsystem.autoOrbit ? 1 : 0}`);
    }
    return lines.join("\n");
  }

  function mcpTools() {
    return {
      protocolVersion: "2025-03-26",
      server: "bloodmagic-synth-rig",
      app: "synth_rig_studio",
      tools: [
        { name: "bloodmagic_snapshot", description: "Return JSON state snapshot of IK, Synth, and L-System engines", inputSchema: { type: "object", properties: {} } },
        { name: "bloodmagic_navigate", description: "Switch active mode: ik (0), synth (1), lsystem (2)", inputSchema: { type: "object", properties: { mode: { type: "string", enum: MODES } }, required: ["mode"] } },
        { name: "bloodmagic_click", description: "Click control button or mode/wave/preset selector", inputSchema: { type: "object", properties: { sel: { type: "string" } }, required: ["sel"] } },
        { name: "bloodmagic_set_value", description: "Set parameter slider or toggle value", inputSchema: { type: "object", properties: { sel: { type: "string" }, val: {} }, required: ["sel", "val"] } },
        { name: "bloodmagic_assert_state", description: "Assert mode, synth/ik/lsystem parameter, or hash", inputSchema: { type: "object", properties: { sel: { type: "string" }, expected: {} }, required: ["sel", "expected"] } },
      ],
    };
  }

  function stopAudio() {
    if (audioSrc) {
      try { audioSrc.stop(); audioSrc.disconnect(); } catch (_) {}
      audioSrc = null;
    }
    audioOn = false;
    if (wasm) wasm.synth_set_param(4, 0);
    const btn = $("btn-audio");
    if (btn) {
      btn.textContent = "Audio Preview: OFF";
      btn.classList.remove("audio-on");
      btn.classList.add("accent");
    }
  }

  function refreshAudioBuffer() {
    if (!audioOn || !audioCtx || !wasm) return;
    const n = 2048;
    const count = wasm.synth_render_audio(n, audioCtx.sampleRate);
    const samples = new Float32Array(memory.buffer, wasm.get_audio_ptr(), count);
    const buf = audioCtx.createBuffer(1, count, audioCtx.sampleRate);
    buf.getChannelData(0).set(samples);
    const next = audioCtx.createBufferSource();
    next.buffer = buf;
    next.loop = true;
    next.connect(audioGain);
    next.start();
    if (audioSrc) {
      try { audioSrc.stop(); audioSrc.disconnect(); } catch (_) {}
    }
    audioSrc = next;
  }

  async function toggleAudioFromUserClick() {
    if (audioOn) {
      stopAudio();
      syncDom();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      $("snap-status").textContent = "NO WEBAUDIO";
      return;
    }
    if (!audioCtx) {
      audioCtx = new AC();
      audioGain = audioCtx.createGain();
      audioGain.gain.value = 0.24;
      audioGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended") {
      try { await audioCtx.resume(); } catch (_) {}
    }
    audioOn = true;
    wasm.synth_set_param(4, 1);
    const btn = $("btn-audio");
    btn.textContent = "Audio Preview: ON";
    btn.classList.remove("accent");
    btn.classList.add("audio-on");
    refreshAudioBuffer();
    syncDom();
  }

  function resolveEl(sel) {
    const raw = String(sel || "").trim();
    if (!raw) return null;
    if (raw.startsWith("#")) return document.querySelector(raw);
    return document.getElementById(raw) || document.querySelector(raw);
  }

  const api = {
    version: "1.0",
    app: "synth_rig_studio",
    snapshot() {
      const s = buildSnapshot();
      syncDom();
      return s;
    },
    compact() {
      return formatCompact(buildSnapshot());
    },
    navigate(mode) {
      const idx = parseMode(mode);
      if (idx < 0) return { ok: false, status: "ERR_BAD_MODE", mode: MODES[wasm.get_mode()] };
      wasm.set_mode(idx);
      syncDom();
      return { ok: true, status: "OK", mode: MODES[idx], hash: hexHash(wasm.get_hash()) };
    },
    click(sel) {
      const s = String(sel || "").trim().toLowerCase();
      const mIdx = parseMode(s);
      if (mIdx >= 0) return api.navigate(mIdx);
      const wIdx = WAVES.indexOf(s.replace(/^#?wave-/, ""));
      if (wIdx >= 0 && (s.includes("wave") || WAVES.includes(s))) {
        wasm.synth_set_wave(wIdx);
        refreshAudioBuffer();
        syncDom();
        return { ok: true, status: "OK", wave: WAVES[wIdx], hash: hexHash(wasm.get_hash()) };
      }
      const pIdx = PRESETS.indexOf(s.replace(/^#?preset-/, ""));
      if (pIdx >= 0 && (s.includes("preset") || PRESETS.includes(s))) {
        wasm.ls_set_preset(pIdx);
        syncDom();
        return { ok: true, status: "OK", preset: PRESETS[pIdx], hash: hexHash(wasm.get_hash()) };
      }
      const el = resolveEl(sel);
      if (el) {
        el.click();
        return { ok: true, status: "OK", clicked: el.id || sel, hash: hexHash(wasm.get_hash()) };
      }
      return { ok: false, status: "ERR_NOT_FOUND", target: sel };
    },
    setValue(sel, val) {
      const s = String(sel || "").trim().toLowerCase().replace(/^#/, "");
      const num = Number(val);
      if (s === "mode") return api.navigate(val);
      if (s === "ik-cone" || s === "cone") { wasm.ik_set_param(0, num); }
      else if (s === "ik-wind" || s === "wind") { wasm.ik_set_param(1, num); }
      else if (s === "ik-auto" || s === "auto") { wasm.ik_set_param(2, val ? 1 : 0); }
      else if (s === "wave" || s === "synth-wave") {
        const wi = WAVES.indexOf(String(val).toLowerCase());
        wasm.synth_set_wave(wi >= 0 ? wi : (num | 0));
        refreshAudioBuffer();
      } else if (s === "synth-freq" || s === "freq") { wasm.synth_set_param(0, num); refreshAudioBuffer(); }
      else if (s === "synth-cutoff" || s === "cutoff") { wasm.synth_set_param(1, num); refreshAudioBuffer(); }
      else if (s === "synth-res" || s === "res" || s === "resonance") { wasm.synth_set_param(2, num); refreshAudioBuffer(); }
      else if (s === "synth-detune" || s === "detune") { wasm.synth_set_param(3, num); refreshAudioBuffer(); }
      else if (s === "preset" || s === "ls-preset") {
        const pi = PRESETS.indexOf(String(val).toLowerCase());
        wasm.ls_set_preset(pi >= 0 ? pi : (num | 0));
      } else if (s === "ls-depth" || s === "depth") { wasm.ls_set_param(0, num); }
      else if (s === "ls-angle" || s === "angle") { wasm.ls_set_param(1, num); }
      else if (s === "ls-yaw" || s === "yaw") { wasm.ls_set_param(2, num); }
      else if (s === "ls-pitch" || s === "pitch") { wasm.ls_set_param(3, num); }
      else if (s === "ls-zoom" || s === "zoom") { wasm.ls_set_param(4, num); }
      else if (s === "ls-auto" || s === "orbit") { wasm.ls_set_param(5, val ? 1 : 0); }
      else if (s === "ls-growth" || s === "growth") { wasm.ls_set_param(6, num); }
      else {
        const el = resolveEl(sel);
        if (!el) return { ok: false, status: "ERR_NOT_FOUND", target: sel };
        el.value = String(val);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
      syncDom();
      return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
    },
    assertState(sel, expected) {
      const snap = buildSnapshot();
      const s = String(sel || "").trim().toLowerCase().replace(/^#/, "");
      let actual;
      let pass = false;
      if (s === "mode") { actual = snap.mode; pass = actual === MODES[parseMode(expected)] || snap.modeIndex === Number(expected); }
      else if (s === "hash") { actual = snap.hash; pass = actual.toLowerCase() === String(expected).toLowerCase(); }
      else if (s === "wave") { actual = snap.synth.wave; pass = actual === String(expected).toLowerCase() || snap.synth.waveIndex === Number(expected); }
      else if (s === "preset") { actual = snap.lsystem.preset; pass = actual === String(expected).toLowerCase() || snap.lsystem.presetIndex === Number(expected); }
      else if (s === "depth") { actual = snap.lsystem.depth; pass = actual === Number(expected); }
      else if (s === "angle") { actual = snap.lsystem.angleDeg; pass = Math.abs(actual - Number(expected)) <= 1; }
      else if (s === "cutoff") { actual = snap.synth.cutoffHz; pass = Math.abs(actual - Number(expected)) <= 15; }
      else if (s === "res" || s === "resonance") { actual = snap.synth.resonance; pass = Math.abs(actual - Number(expected)) <= 0.03; }
      else if (s === "freq") { actual = snap.synth.freqHz; pass = Math.abs(actual - Number(expected)) <= 2; }
      else if (s === "cone") { actual = snap.ik.coneDeg; pass = Math.abs(actual - Number(expected)) <= 1; }
      else if (s === "wind") { actual = snap.ik.wind; pass = Math.abs(actual - Number(expected)) <= 0.03; }
      else if (s === "segments" || s === "segs") { actual = snap.lsystem.segments; pass = actual >= Number(expected); }
      else if (s === "running") { actual = snap.running; pass = actual === Boolean(expected); }
      else return { ok: false, status: "ERR_UNKNOWN_KEY", key: sel };
      wasm.record_assert(pass ? 1 : 0);
      syncDom();
      return { ok: pass, status: pass ? "OK" : "ERR_ASSERT_FAIL", actual, expected, hash: hexHash(wasm.get_hash()) };
    },
    mcpTools,
  };

  window.__bloodmagic = api;

  function syncDom() {
    if (!wasm) return;
    const snap = buildSnapshot();
    const m = snap.modeIndex;
    $("b-hash").textContent = snap.hash;
    $("m3-v").textContent = snap.hash;
    $("panel-title").textContent = MODE_TITLES[m];

    document.querySelectorAll(".tab[data-mode]").forEach((btn) => {
      const act = Number(btn.dataset.mode) === m;
      btn.classList.toggle("active", act);
      btn.setAttribute("aria-selected", act ? "true" : "false");
    });
    $("panel-ik").classList.toggle("active", m === 0);
    $("panel-synth").classList.toggle("active", m === 1);
    $("panel-lsystem").classList.toggle("active", m === 2);

    $("btn-run").textContent = snap.running ? "Pause" : "Resume";
    $("btn-run").classList.toggle("active", snap.running);

    if (m === 0) {
      $("stage-hint").textContent = "Drag anywhere on canvas to pull the IK target orb & Verlet scarf.";
      $("panel-badge").textContent = "7 joints · 10 tail";
      $("m0-k").textContent = "Bone Drift"; $("m0-v").textContent = snap.ik.drift.toFixed(5);
      $("m1-k").textContent = "End Error"; $("m1-v").textContent = snap.ik.error.toFixed(4);
      $("m2-k").textContent = "Cone Clamps"; $("m2-v").textContent = String(snap.ik.clamped);
    } else if (m === 1) {
      $("stage-hint").textContent = "PolyBLEP + resonant SVF oscilloscope (top) and 128-pt radix-2 FFT spectrum (bottom).";
      $("panel-badge").textContent = `${snap.synth.wave.toUpperCase()} · ${snap.synth.freqHz} Hz`;
      $("m0-k").textContent = "Peak Bin"; $("m0-v").textContent = `#${snap.synth.peakBin}`;
      $("m1-k").textContent = "RMS Level"; $("m1-v").textContent = snap.synth.rms.toFixed(3);
      $("m2-k").textContent = "Cutoff / Q"; $("m2-v").textContent = `${snap.synth.cutoffHz}Hz · ${snap.synth.resonance}`;
    } else {
      $("stage-hint").textContent = "Drag on canvas to orbit 3D camera · scroll wheel to zoom.";
      $("panel-badge").textContent = `${PRESET_LABELS[snap.lsystem.presetIndex]} · d=${snap.lsystem.depth}`;
      $("m0-k").textContent = "Segments"; $("m0-v").textContent = String(snap.lsystem.segments);
      $("m1-k").textContent = "Branch Tips"; $("m1-v").textContent = String(snap.lsystem.tips);
      $("m2-k").textContent = "Growth"; $("m2-v").textContent = `${Math.round(snap.lsystem.growth * 100)}%`;
    }

    $("ik-cone").value = snap.ik.coneDeg; $("val-cone").textContent = `${Math.round(snap.ik.coneDeg)}°`;
    $("ik-wind").value = snap.ik.wind; $("val-wind").textContent = snap.ik.wind.toFixed(2);
    $("ik-auto").textContent = `Auto-Orbit Target: ${snap.ik.auto ? "ON" : "OFF"}`;
    $("ik-auto").classList.toggle("active", snap.ik.auto);

    document.querySelectorAll("[data-wave]").forEach((b) => b.classList.toggle("active", Number(b.dataset.wave) === snap.synth.waveIndex));
    $("synth-freq").value = snap.synth.freqHz; $("val-freq").textContent = `${snap.synth.freqHz} Hz`;
    $("synth-cutoff").value = snap.synth.cutoffHz; $("val-cutoff").textContent = `${snap.synth.cutoffHz} Hz`;
    $("synth-res").value = snap.synth.resonance; $("val-res").textContent = snap.synth.resonance.toFixed(2);
    $("synth-detune").value = snap.synth.detune; $("val-detune").textContent = snap.synth.detune.toFixed(2);

    document.querySelectorAll("[data-preset]").forEach((b) => b.classList.toggle("active", Number(b.dataset.preset) === snap.lsystem.presetIndex));
    $("ls-depth").value = snap.lsystem.depth; $("val-depth").textContent = String(snap.lsystem.depth);
    $("ls-angle").value = snap.lsystem.angleDeg; $("val-angle").textContent = `${snap.lsystem.angleDeg}°`;
    $("ls-growth").value = snap.lsystem.growth; $("val-growth").textContent = `${Math.round(snap.lsystem.growth * 100)}%`;
    $("ls-zoom").value = snap.lsystem.zoom; $("val-zoom").textContent = `${snap.lsystem.zoom.toFixed(2)}×`;
    $("ls-auto").textContent = `Auto-Orbit: ${snap.lsystem.autoOrbit ? "ON" : "OFF"}`;
    $("ls-auto").classList.toggle("active", snap.lsystem.autoOrbit);

    $("snapshot-out").textContent = formatCompact(snap);
    $("snap-status").textContent = `P:${snap.asserts.pass} F:${snap.asserts.fail}`;
  }

  function resize() {
    const rect = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(320, Math.round(rect.width));
    H = Math.max(240, Math.round(rect.height));
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function worldToScreen(wx, wy) {
    const scale = Math.min(W, H) * 0.48;
    return [W * 0.5 + wx * scale, H * 0.52 - wy * scale];
  }

  function screenToWorld(sx, sy) {
    const scale = Math.min(W, H) * 0.48;
    return [(sx - W * 0.5) / scale, (H * 0.52 - sy) / scale];
  }

  function drawBackdrop() {
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.46, 12, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#101b2c");
    bg.addColorStop(0.55, "#080d16");
    bg.addColorStop(1, "#05070c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(82, 178, 207, 0.055)";
    ctx.lineWidth = 1;
    const step = 44;
    for (let x = (W % step) * 0.5; x < W; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = (H % step) * 0.5; y < H; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
  }

  function renderIK() {
    const t = tel();
    const joints = new Float32Array(memory.buffer, wasm.get_ik_joints_ptr(), 7 * 4);
    const tail = new Float32Array(memory.buffer, wasm.get_ik_tail_ptr(), 10 * 4);
    const scale = Math.min(W, H) * 0.48;

    // Ground platform & reach envelope
    const [rx, ry] = worldToScreen(0, -0.58);
    ctx.save();
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = "rgba(82, 178, 207, 0.16)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(rx, ry, 1.02 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const floorGrad = ctx.createLinearGradient(rx - 140, ry, rx + 140, ry);
    floorGrad.addColorStop(0, "rgba(82,178,207,0)");
    floorGrad.addColorStop(0.5, "rgba(82,178,207,0.45)");
    floorGrad.addColorStop(1, "rgba(82,178,207,0)");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(rx - 160, ry + 10, 320, 2);

    // Secondary Verlet spring scarf/tail
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 0; i < 9; i++) {
      const [x0, y0] = worldToScreen(tail[i * 4], tail[i * 4 + 1]);
      const [x1, y1] = worldToScreen(tail[(i + 1) * 4], tail[(i + 1) * 4 + 1]);
      const f = 1 - i / 9;
      ctx.strokeStyle = `rgba(94, 199, 157, ${(0.22 + f * 0.62).toFixed(2)})`;
      ctx.lineWidth = 2.5 + f * 7;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = `rgba(180, 245, 224, ${(0.18 + f * 0.4).toFixed(2)})`;
      ctx.lineWidth = 1 + f * 2;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.restore();

    // Target tether line
    const [tx, ty] = worldToScreen(t[TEL.IK_TX], t[TEL.IK_TY]);
    const [ex, ey] = worldToScreen(joints[24], joints[25]);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "rgba(82, 178, 207, 0.35)";
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.restore();

    // Bones (smoked glass + slate-cyan highlight)
    ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const [x0, y0] = worldToScreen(joints[i * 4], joints[i * 4 + 1]);
      const [x1, y1] = worldToScreen(joints[(i + 1) * 4], joints[(i + 1) * 4 + 1]);
      const thick = 16 - i * 1.4;
      ctx.strokeStyle = "rgba(6, 12, 20, 0.85)";
      ctx.lineWidth = thick + 4;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();

      const bg = ctx.createLinearGradient(x0, y0, x1, y1);
      bg.addColorStop(0, "#243b4d");
      bg.addColorStop(0.5, "#3c99b8");
      bg.addColorStop(1, "#6bcce8");
      ctx.strokeStyle = bg;
      ctx.lineWidth = thick;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();

      ctx.strokeStyle = "rgba(220, 248, 255, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }

    // Joint rivets
    for (let i = 0; i < 7; i++) {
      const [jx, jy] = worldToScreen(joints[i * 4], joints[i * 4 + 1]);
      const rad = i === 0 ? 10 : (i === 5 ? 11 : 6.5 - i * 0.25);
      ctx.beginPath(); ctx.arc(jx, jy, rad, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? "#182838" : "#0e1926";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = i === 5 ? "#5ec79d" : "#52b2cf";
      ctx.stroke();
      ctx.beginPath(); ctx.arc(jx, jy, rad * 0.38, 0, Math.PI * 2);
      ctx.fillStyle = "#d9f6ff";
      ctx.fill();
    }

    // Draggable target orb
    const orbG = ctx.createRadialGradient(tx, ty, 2, tx, ty, 34);
    orbG.addColorStop(0, "rgba(110, 218, 245, 0.65)");
    orbG.addColorStop(0.45, "rgba(60, 153, 184, 0.20)");
    orbG.addColorStop(1, "rgba(60, 153, 184, 0)");
    ctx.fillStyle = orbG;
    ctx.beginPath(); ctx.arc(tx, ty, 34, 0, Math.PI * 2); ctx.fill();

    ctx.beginPath(); ctx.arc(tx, ty, 11, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(82, 178, 207, 0.28)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#8ce2f7";
    ctx.stroke();
    ctx.beginPath(); ctx.arc(tx, ty, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = "#eefcff";
    ctx.fill();
  }

  function renderSynth() {
    const t = tel();
    const wave = new Float32Array(memory.buffer, wasm.get_wave_ptr(), 128);
    const spec = new Float32Array(memory.buffer, wasm.get_spec_ptr(), 64);

    const pad = 26;
    const w = W - pad * 2;
    const topH = (H - pad * 3) * 0.48;
    const botY = pad * 2 + topH;
    const botH = (H - pad * 3) * 0.52;

    // Upper card: Waveform oscilloscope
    ctx.fillStyle = "rgba(6, 10, 16, 0.72)";
    ctx.strokeStyle = "rgba(168, 214, 232, 0.14)";
    ctx.lineWidth = 1;
    ctx.fillRect(pad, pad, w, topH);
    ctx.strokeRect(pad, pad, w, topH);

    const midY = pad + topH * 0.5;
    ctx.strokeStyle = "rgba(82, 178, 207, 0.16)";
    ctx.beginPath(); ctx.moveTo(pad, midY); ctx.lineTo(pad + w, midY); ctx.stroke();

    ctx.font = "600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#7693a6";
    ctx.fillText(`POLYBLEP + SVF OSCILLOSCOPE  ·  ${WAVES[Math.round(t[TEL.SWAVE])].toUpperCase()}  ·  ${Math.round(t[TEL.SFREQ])} Hz`, pad + 12, pad + 18);

    ctx.beginPath();
    for (let i = 0; i < 128; i++) {
      const px = pad + 8 + (i / 127) * (w - 16);
      const py = midY - wave[i] * (topH * 0.39);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = "#52b2cf";
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Soft glow under stroke
    ctx.strokeStyle = "rgba(160, 234, 252, 0.55)";
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Lower card: FFT magnitude spectrum
    ctx.fillStyle = "rgba(6, 10, 16, 0.72)";
    ctx.strokeStyle = "rgba(168, 214, 232, 0.14)";
    ctx.fillRect(pad, botY, w, botH);
    ctx.strokeRect(pad, botY, w, botH);

    ctx.fillStyle = "#7693a6";
    ctx.fillText(`RADIX-2 FFT SPECTRUM (128-PT HANN)  ·  PEAK BIN #${Math.round(t[TEL.SPEAK])}  ·  RMS ${t[TEL.SRMS].toFixed(3)}`, pad + 12, botY + 18);

    const plotX = pad + 12;
    const plotY = botY + 28;
    const plotW = w - 24;
    const plotH = botH - 44;
    const barW = plotW / 64;
    const peakBin = Math.round(t[TEL.SPEAK]);

    for (let b = 0; b < 64; b++) {
      const m = Math.max(0.02, Math.min(1, spec[b]));
      const bh = m * plotH;
      const bx = plotX + b * barW + 1;
      const by = plotY + plotH - bh;
      const g = ctx.createLinearGradient(0, by, 0, plotY + plotH);
      if (b === peakBin) {
        g.addColorStop(0, "#7de3bf");
        g.addColorStop(1, "rgba(60, 153, 184, 0.25)");
      } else {
        g.addColorStop(0, "#66cae6");
        g.addColorStop(1, "rgba(32, 78, 98, 0.22)");
      }
      ctx.fillStyle = g;
      ctx.fillRect(bx, by, Math.max(2, barW - 2.2), bh);
    }

    // Cutoff vertical guide line (relative to Nyquist 2048 Hz of analysis buffer)
    const cutNorm = Math.min(1, t[TEL.SCUTOFF] / 2048);
    const cutX = plotX + cutNorm * plotW;
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "rgba(217, 155, 82, 0.85)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cutX, plotY); ctx.lineTo(cutX, plotY + plotH); ctx.stroke();
    ctx.fillStyle = "#d99b52";
    ctx.fillText(`CUTOFF ${Math.round(t[TEL.SCUTOFF])}Hz`, Math.min(plotX + plotW - 110, Math.max(plotX, cutX + 5)), plotY + 12);
    ctx.restore();
  }

  function renderLSystem() {
    const t = tel();
    const preset = Math.round(t[TEL.LS_PRESET]);
    const total = wasm.get_ls_seg_count();
    const growth = t[TEL.LS_GROWTH];
    const limit = Math.max(1, Math.min(total, Math.round(total * growth)));
    const proj = new Float32Array(memory.buffer, wasm.get_ls_proj_ptr(), total * 6);
    const scale = Math.min(W, H) * 0.45;
    const cx = W * 0.5;
    const cy = H * 0.52;

    // Subtle ground ellipse for 3D grounding
    ctx.strokeStyle = "rgba(82, 178, 207, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 0.62 * scale, 0.62 * scale, 0.12 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Sort active segments back-to-front by zavg
    const order = new Array(limit);
    for (let i = 0; i < limit; i++) order[i] = i;
    order.sort((a, b) => proj[b * 6 + 4] - proj[a * 6 + 4]);

    ctx.lineCap = "round";
    for (let k = 0; k < limit; k++) {
      const i = order[k];
      const b = i * 6;
      const sx0 = cx + proj[b + 0] * scale;
      const sy0 = cy - proj[b + 1] * scale;
      const sx1 = cx + proj[b + 2] * scale;
      const sy1 = cy - proj[b + 3] * scale;
      const zavg = proj[b + 4];
      const dk = proj[b + 5];
      const kind = dk >= 16 ? 1 : 0;
      const depth = kind ? dk - 16 : dk;
      const fog = Math.max(0.28, Math.min(1.0, 1.35 - zavg * 0.28));

      let color = "#52b2cf";
      let lw = Math.max(1.1, 6.2 - depth * 1.15);
      if (preset === 0) {
        color = kind ? `rgba(88, 198, 168, ${fog.toFixed(2)})` : `rgba(116, 134, 152, ${fog.toFixed(2)})`;
      } else if (preset === 1) {
        color = kind ? `rgba(118, 214, 188, ${(fog * 0.9).toFixed(2)})` : `rgba(130, 120, 108, ${fog.toFixed(2)})`;
        if (kind) lw = Math.max(1.0, 3.2 - depth * 0.4);
      } else if (preset === 2) {
        color = kind ? `rgba(82, 198, 224, ${fog.toFixed(2)})` : `rgba(104, 124, 196, ${fog.toFixed(2)})`;
      } else {
        color = kind ? `rgba(114, 194, 248, ${(fog * 0.92).toFixed(2)})` : `rgba(226, 248, 255, ${fog.toFixed(2)})`;
        lw = kind ? Math.max(1.0, 2.8 - depth * 0.35) : Math.max(1.6, 5.2 - depth * 0.65);
      }

      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(sx1, sy1); ctx.stroke();

      if (depth >= 3 && (preset === 0 || preset === 2 || preset === 3)) {
        ctx.fillStyle = preset === 3 ? "rgba(220,248,255,0.65)" : "rgba(110,224,240,0.45)";
        ctx.beginPath(); ctx.arc(sx1, sy1, preset === 3 ? 2.1 : 1.7, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function render() {
    if (!wasm) return;
    drawBackdrop();
    const m = wasm.get_mode();
    if (m === 0) renderIK();
    else if (m === 1) renderSynth();
    else renderLSystem();
  }

  function bindEvents() {
    window.addEventListener("resize", resize);

    document.querySelectorAll(".tab[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => api.navigate(Number(btn.dataset.mode)));
    });
    $("btn-run").addEventListener("click", () => {
      const r = tel()[TEL.RUNNING] > 0.5 ? 0 : 1;
      wasm.set_running(r);
      syncDom();
    });
    $("btn-mcp").addEventListener("click", () => {
      mcpVisible = !mcpVisible;
      const out = $("mcp-out");
      out.style.display = mcpVisible ? "block" : "none";
      if (mcpVisible) out.textContent = JSON.stringify(mcpTools(), null, 2);
    });
    $("btn-reset").addEventListener("click", () => {
      stopAudio();
      wasm.init_studio(29001);
      syncDom();
    });

    // Mode 0 controls
    $("ik-cone").addEventListener("input", (e) => { wasm.ik_set_param(0, Number(e.target.value)); syncDom(); });
    $("ik-wind").addEventListener("input", (e) => { wasm.ik_set_param(1, Number(e.target.value)); syncDom(); });
    $("ik-auto").addEventListener("click", () => {
      wasm.ik_set_param(2, tel()[TEL.IK_AUTO] > 0.5 ? 0 : 1);
      syncDom();
    });
    $("ik-center").addEventListener("click", () => {
      wasm.ik_set_target(0.0, 0.34, 1);
      syncDom();
    });

    // Mode 1 controls
    document.querySelectorAll("[data-wave]").forEach((b) => {
      b.addEventListener("click", () => {
        wasm.synth_set_wave(Number(b.dataset.wave));
        refreshAudioBuffer();
        syncDom();
      });
    });
    $("synth-freq").addEventListener("input", (e) => { wasm.synth_set_param(0, Number(e.target.value)); refreshAudioBuffer(); syncDom(); });
    $("synth-cutoff").addEventListener("input", (e) => { wasm.synth_set_param(1, Number(e.target.value)); refreshAudioBuffer(); syncDom(); });
    $("synth-res").addEventListener("input", (e) => { wasm.synth_set_param(2, Number(e.target.value)); refreshAudioBuffer(); syncDom(); });
    $("synth-detune").addEventListener("input", (e) => { wasm.synth_set_param(3, Number(e.target.value)); refreshAudioBuffer(); syncDom(); });
    $("btn-audio").addEventListener("click", toggleAudioFromUserClick);

    // Mode 2 controls
    document.querySelectorAll("[data-preset]").forEach((b) => {
      b.addEventListener("click", () => { wasm.ls_set_preset(Number(b.dataset.preset)); syncDom(); });
    });
    $("ls-depth").addEventListener("input", (e) => { wasm.ls_set_param(0, Number(e.target.value)); syncDom(); });
    $("ls-angle").addEventListener("input", (e) => { wasm.ls_set_param(1, Number(e.target.value)); syncDom(); });
    $("ls-growth").addEventListener("input", (e) => { wasm.ls_set_param(6, Number(e.target.value)); syncDom(); });
    $("ls-zoom").addEventListener("input", (e) => { wasm.ls_set_param(4, Number(e.target.value)); syncDom(); });
    $("ls-auto").addEventListener("click", () => {
      wasm.ls_set_param(5, tel()[TEL.LS_AUTO] > 0.5 ? 0 : 1);
      syncDom();
    });
    $("ls-regrow").addEventListener("click", () => { wasm.ls_regrow(); syncDom(); });

    // Canvas direct interaction: IK target drag / L-System 3D orbit
    stage.addEventListener("pointerdown", (e) => {
      if (!wasm) return;
      dragging = true;
      dragLastX = e.clientX;
      dragLastY = e.clientY;
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
      if (wasm.get_mode() === 0) {
        const r = stage.getBoundingClientRect();
        const [wx, wy] = screenToWorld(e.clientX - r.left, e.clientY - r.top);
        wasm.ik_set_target(wx, wy, 1);
        syncDom();
      }
    });
    stage.addEventListener("pointermove", (e) => {
      if (!dragging || !wasm) return;
      const m = wasm.get_mode();
      if (m === 0) {
        const r = stage.getBoundingClientRect();
        const [wx, wy] = screenToWorld(e.clientX - r.left, e.clientY - r.top);
        wasm.ik_set_target(wx, wy, 1);
      } else if (m === 2) {
        const dx = e.clientX - dragLastX;
        const dy = e.clientY - dragLastY;
        const t = tel();
        wasm.ls_set_param(2, t[TEL.LS_YAW] + dx * 0.011);
        wasm.ls_set_param(3, t[TEL.LS_PITCH] + dy * 0.008);
      }
      dragLastX = e.clientX;
      dragLastY = e.clientY;
    });
    stage.addEventListener("pointerup", (e) => {
      dragging = false;
      try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
    });
    stage.addEventListener("wheel", (e) => {
      if (!wasm || wasm.get_mode() !== 2) return;
      e.preventDefault();
      const z = tel()[TEL.LS_ZOOM] * (e.deltaY > 0 ? 0.92 : 1.08);
      wasm.ls_set_param(4, z);
      syncDom();
    }, { passive: false });
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000)) : 1 / 60;
    lastTs = ts;
    if (wasm) {
      wasm.step_studio(dt);
      render();
      if ((Math.round(tel()[TEL.FRAME]) % 12) === 0) {
        syncDom();
      }
    }
    requestAnimationFrame(frame);
  }

  async function boot() {
    resize();
    bindEvents();
    try {
      const resp = await fetch("synth_rig_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      wasmBytes = bytes.byteLength;
      const mod = await WebAssembly.compile(bytes);
      importCount = WebAssembly.Module.imports(mod).length;
      exportCount = WebAssembly.Module.exports(mod).length;
      const inst = await WebAssembly.instantiate(mod, {});
      wasm = inst.exports;
      memory = wasm.memory;

      wasm.init_studio(29001);
      $("b-imports").textContent = String(importCount);
      $("b-bytes").textContent = `${(wasmBytes / 1024).toFixed(1)} KB`;
      $("b-exports").textContent = String(exportCount);
      syncDom();
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      el.style.display = "block";
      el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`;
    }
  }

  boot();
})();
