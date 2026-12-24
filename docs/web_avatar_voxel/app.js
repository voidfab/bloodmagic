(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["voxel", "avatar", "shader"];
  const MODE_TITLES = [
    "Voxel GI Raycaster",
    "Avatar Gaze & Expression Director",
    "Shader Graph Node Preview",
  ];
  const MODE_BADGES = [
    "16×16×16 · DDA 80×60",
    "16 Springs · 6×6 Rig",
    "96×96 Sphere · Live WGSL",
  ];
  const VPRESETS = ["arch_hall", "lantern_court", "vault_spire"];
  const EMOTIONS = ["neutral", "happy", "curious", "focused", "surprised", "sleepy"];
  const VISEMES = ["rest", "A", "E", "O", "U", "FV"];
  const RAMPS = ["aero", "ember", "biolume", "opal"];
  const RAMP_STOPS = {
    aero: ["vec3(0.04,0.09,0.16)", "vec3(0.24,0.60,0.72)", "vec3(0.68,0.94,1.00)"],
    ember: ["vec3(0.09,0.05,0.06)", "vec3(0.85,0.36,0.16)", "vec3(1.00,0.86,0.48)"],
    biolume: ["vec3(0.03,0.10,0.11)", "vec3(0.20,0.72,0.56)", "vec3(0.66,1.00,0.82)"],
    opal: ["vec3(0.07,0.06,0.18)", "vec3(0.36,0.66,0.88)", "vec3(0.92,0.76,0.98)"],
  };

  const VW = 80;
  const VH = 60;
  const SW = 96;
  const SH = 96;

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, PASS: 3, FAIL: 4,
    VYAW: 5, VPITCH: 6, VDIST: 7, VGI: 8, VAO: 9, VFLICK: 10, VPRESET: 11, VHIT: 12, VCNT: 13, VLUX: 14,
    AEMO: 15, AVIS: 16, AGTX: 17, AGTY: 18, ASK: 19, ASD: 20, AABLINK: 21, AALIPS: 22, ABLINKC: 23,
    SFPOW: 24, SFAMT: 25, SNSC: 26, SNAMT: 27, SNSPD: 28, SRAMP: 29, SBIAS: 30, SLYAW: 31, SLPIT: 32,
    SFPEAK: 33, SNAVG: 34, CLICKS: 35,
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
  let lastPx = 0;
  let lastPy = 0;
  let mcpVisible = false;

  const voxOff = typeof document !== "undefined" && document.createElement ? document.createElement("canvas") : null;
  if (voxOff) { voxOff.width = VW; voxOff.height = VH; }
  const voxOffCtx = voxOff && voxOff.getContext ? voxOff.getContext("2d") : null;
  let voxImg = null;

  const shOff = typeof document !== "undefined" && document.createElement ? document.createElement("canvas") : null;
  if (shOff) { shOff.width = SW; shOff.height = SH; }
  const shOffCtx = shOff && shOff.getContext ? shOff.getContext("2d") : null;
  let shImg = null;

  function hexHash(h) {
    return "0x" + (h >>> 0).toString(16).padStart(8, "0");
  }

  function tel() {
    return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 36);
  }

  function avWeights() {
    return new Float32Array(memory.buffer, wasm.get_avatar_wt_ptr(), 32);
  }

  function parseMode(m) {
    if (typeof m === "number" && Number.isFinite(m)) {
      const n = m | 0;
      return n >= 0 && n <= 2 ? n : -1;
    }
    const s = String(m || "").trim().toLowerCase();
    if (s === "0" || s === "voxel" || s === "gi" || s === "dda" || s === "#mode-voxel" || s === "mode-voxel") return 0;
    if (s === "1" || s === "avatar" || s === "gaze" || s === "face" || s === "#mode-avatar" || s === "mode-avatar") return 1;
    if (s === "2" || s === "shader" || s === "graph" || s === "wgsl" || s === "#mode-shader" || s === "mode-shader") return 2;
    return -1;
  }

  function buildWgsl(t) {
    const rampName = RAMPS[Math.round(t[TEL.SRAMP]) % 4] || "aero";
    const stops = RAMP_STOPS[rampName];
    const fpow = t[TEL.SFPOW].toFixed(2);
    const famt = t[TEL.SFAMT].toFixed(2);
    const nsc = t[TEL.SNSC].toFixed(2);
    const namt = t[TEL.SNAMT].toFixed(2);
    const nspd = t[TEL.SNSPD].toFixed(2);
    const bias = t[TEL.SBIAS].toFixed(2);
    return [
      `// Generated from Shader Graph (${rampName})`,
      `fn eval_surface(n: vec3<f32>, v: vec3<f32>, l: vec3<f32>, t: f32) -> vec3<f32> {`,
      `  let fbm = fbm3(n * ${nsc} + vec3(t * ${nspd}, -t * ${(t[TEL.SNSPD] * 0.5).toFixed(2)}, 0.0));`,
      `  let fres = pow(1.0 - max(dot(n, v), 0.0), ${fpow}) * ${famt};`,
      `  let drive = clamp(max(dot(n, l), 0.0) * 0.56 + (fbm - 0.5) * ${namt} + fres * 0.62 + (${bias}) + 0.14, 0.0, 1.0);`,
      `  let c0 = ${stops[0]};`,
      `  let c1 = ${stops[1]};`,
      `  let c2 = ${stops[2]};`,
      `  let base = select(mix(c1, c2, (drive - 0.55) / 0.45), mix(c0, c1, drive / 0.55), drive < 0.55);`,
      `  return base + vec3(fres * 0.48);`,
      `}`,
    ].join("\n");
  }

  function buildSnapshot() {
    const t = tel();
    const av = avWeights();
    const mode = wasm.get_mode();
    const emoIdx = Math.round(t[TEL.AEMO]) % EMOTIONS.length;
    const visIdx = Math.round(t[TEL.AVIS]) % VISEMES.length;
    const vpIdx = Math.round(t[TEL.VPRESET]) % VPRESETS.length;
    const srIdx = Math.round(t[TEL.SRAMP]) % RAMPS.length;
    return {
      version: "1.0",
      app: "avatar_voxel_studio",
      mode: MODES[mode],
      modeIndex: mode,
      running: t[TEL.RUN] > 0.5,
      frame: Math.round(t[TEL.FRAME]),
      hash: hexHash(wasm.get_hash()),
      asserts: { pass: Math.round(t[TEL.PASS]), fail: Math.round(t[TEL.FAIL]) },
      voxel: {
        preset: VPRESETS[vpIdx],
        presetIndex: vpIdx,
        yaw: Number(t[TEL.VYAW].toFixed(3)),
        pitch: Number(t[TEL.VPITCH].toFixed(3)),
        dist: Number(t[TEL.VDIST].toFixed(2)),
        gi: Number(t[TEL.VGI].toFixed(2)),
        ao: Number(t[TEL.VAO].toFixed(2)),
        flicker: t[TEL.VFLICK] > 0.5,
        hitRate: Number(t[TEL.VHIT].toFixed(3)),
        voxelCount: Math.round(t[TEL.VCNT]),
        meanLux: Number(t[TEL.VLUX].toFixed(3)),
      },
      avatar: {
        emotion: EMOTIONS[emoIdx],
        emotionIndex: emoIdx,
        viseme: VISEMES[visIdx],
        visemeIndex: visIdx,
        gazeTarget: [Number(t[TEL.AGTX].toFixed(3)), Number(t[TEL.AGTY].toFixed(3))],
        headPose: [Number(av[0].toFixed(3)), Number(av[2].toFixed(3)), Number(av[4].toFixed(3))],
        blink: Number(av[10].toFixed(3)),
        blinkCount: Math.round(t[TEL.ABLINKC]),
        jawOpen: Number(av[20].toFixed(3)),
        stiffness: Number(t[TEL.ASK].toFixed(1)),
        damping: Number(t[TEL.ASD].toFixed(1)),
        autoBlink: t[TEL.AABLINK] > 0.5,
        autoLips: t[TEL.AALIPS] > 0.5,
      },
      shader: {
        ramp: RAMPS[srIdx],
        rampIndex: srIdx,
        fresnelPow: Number(t[TEL.SFPOW].toFixed(2)),
        fresnelAmt: Number(t[TEL.SFAMT].toFixed(2)),
        noiseScale: Number(t[TEL.SNSC].toFixed(2)),
        noiseAmt: Number(t[TEL.SNAMT].toFixed(2)),
        noiseSpeed: Number(t[TEL.SNSPD].toFixed(2)),
        rampBias: Number(t[TEL.SBIAS].toFixed(2)),
        lightAngle: [Number(t[TEL.SLYAW].toFixed(2)), Number(t[TEL.SLPIT].toFixed(2))],
        fresnelPeak: Number(t[TEL.SFPEAK].toFixed(3)),
        noiseAvg: Number(t[TEL.SNAVG].toFixed(3)),
      },
    };
  }

  function formatCompact(s) {
    const snap = s || buildSnapshot();
    const lines = [`APP avatar_voxel_studio mode=${snap.mode} run=${snap.running ? 1 : 0} hash=${snap.hash}`];
    if (snap.modeIndex === 0) {
      lines.push(`VOXEL preset=${snap.voxel.preset} yaw=${snap.voxel.yaw} pitch=${snap.voxel.pitch} dist=${snap.voxel.dist} gi=${snap.voxel.gi} ao=${snap.voxel.ao}`);
      lines.push(`VOXEL hit=${snap.voxel.hitRate} count=${snap.voxel.voxelCount} lux=${snap.voxel.meanLux} flick=${snap.voxel.flicker ? 1 : 0}`);
    } else if (snap.modeIndex === 1) {
      lines.push(`AVATAR emo=${snap.avatar.emotion} vis=${snap.avatar.viseme} gaze=(${snap.avatar.gazeTarget.join(",")}) blink=${snap.avatar.blink}`);
      lines.push(`AVATAR head=(${snap.avatar.headPose.join(",")}) k=${snap.avatar.stiffness} d=${snap.avatar.damping} autoBlink=${snap.avatar.autoBlink ? 1 : 0}`);
    } else {
      lines.push(`SHADER ramp=${snap.shader.ramp} fPow=${snap.shader.fresnelPow} fAmt=${snap.shader.fresnelAmt} nScale=${snap.shader.noiseScale} nAmt=${snap.shader.noiseAmt}`);
      lines.push(`SHADER nSpd=${snap.shader.noiseSpeed} bias=${snap.shader.rampBias} fPeak=${snap.shader.fresnelPeak} nAvg=${snap.shader.noiseAvg}`);
    }
    return lines.join("\n");
  }

  function mcpTools() {
    return {
      protocolVersion: "2025-03-26",
      server: "bloodmagic-avatar-voxel",
      app: "avatar_voxel_studio",
      tools: [
        { name: "bloodmagic_snapshot", description: "Return JSON snapshot of Voxel GI, Avatar Gaze, and Shader Graph", inputSchema: { type: "object", properties: {} } },
        { name: "bloodmagic_navigate", description: "Switch mode: voxel (0), avatar (1), shader (2)", inputSchema: { type: "object", properties: { mode: { type: "string", enum: MODES } }, required: ["mode"] } },
        { name: "bloodmagic_click", description: "Click preset, emotion, viseme, ramp, or action button", inputSchema: { type: "object", properties: { sel: { type: "string" } }, required: ["sel"] } },
        { name: "bloodmagic_set_value", description: "Set slider, gaze, orbit, or shader graph parameter", inputSchema: { type: "object", properties: { sel: { type: "string" }, val: {} }, required: ["sel", "val"] } },
        { name: "bloodmagic_assert_state", description: "Assert mode, emotion, viseme, preset, parameter, or hash", inputSchema: { type: "object", properties: { sel: { type: "string" }, expected: {} }, required: ["sel", "expected"] } },
      ],
    };
  }

  function lookupPath(obj, path) {
    const parts = String(path || "").replace(/^#/, "").split(".");
    let cur = obj;
    for (const p of parts) {
      if (cur == null || !(p in cur)) return undefined;
      cur = cur[p];
    }
    return cur;
  }

  const api = {
    version: "1.0",
    app: "avatar_voxel_studio",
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
      const raw = String(sel || "").trim();
      const s = raw.toLowerCase();
      const mIdx = parseMode(s);
      if (mIdx >= 0) return api.navigate(mIdx);

      if (s === "btn-run" || s === "#btn-run" || s === "run" || s === "pause") {
        wasm.set_running(tel()[TEL.RUN] > 0.5 ? 0 : 1);
        syncDom();
        return { ok: true, status: "OK", running: tel()[TEL.RUN] > 0.5 };
      }
      if (s === "btn-reset" || s === "#btn-reset" || s === "reset") {
        wasm.init_studio(31001);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (s === "btn-mcp" || s === "#btn-mcp") {
        mcpVisible = !mcpVisible;
        syncDom();
        return { ok: true, status: "OK", mcpVisible };
      }
      if (/^#?vp-[0-2]$/.test(s)) {
        const idx = Number(s.slice(-1));
        wasm.voxel_set_param(6, idx);
        syncDom();
        return { ok: true, status: "OK", preset: VPRESETS[idx], hash: hexHash(wasm.get_hash()) };
      }
      if (s === "vox-flick" || s === "#vox-flick") {
        wasm.voxel_set_param(5, tel()[TEL.VFLICK] > 0.5 ? 0 : 1);
        syncDom();
        return { ok: true, status: "OK", flicker: tel()[TEL.VFLICK] > 0.5 };
      }
      if (s === "vox-reset" || s === "#vox-reset") {
        wasm.voxel_set_param(7, 1);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      const emoIdx = EMOTIONS.indexOf(s.replace(/^#?emo-/, ""));
      if (/^#?emo-[0-5]$/.test(s) || (emoIdx >= 0 && (s.includes("emo") || EMOTIONS.includes(s)))) {
        const idx = /^#?emo-[0-5]$/.test(s) ? Number(s.slice(-1)) : emoIdx;
        wasm.avatar_set_emotion(idx);
        syncDom();
        return { ok: true, status: "OK", emotion: EMOTIONS[idx], hash: hexHash(wasm.get_hash()) };
      }
      const visIdx = VISEMES.map((v) => v.toLowerCase()).indexOf(s.replace(/^#?vis-/, ""));
      if (/^#?vis-[0-5]$/.test(s) || (visIdx >= 0 && s.startsWith("vis"))) {
        const idx = /^#?vis-[0-5]$/.test(s) ? Number(s.slice(-1)) : visIdx;
        wasm.avatar_set_viseme(idx);
        syncDom();
        return { ok: true, status: "OK", viseme: VISEMES[idx], hash: hexHash(wasm.get_hash()) };
      }
      if (s === "av-autoblink" || s === "#av-autoblink") {
        wasm.avatar_set_param(2, tel()[TEL.AABLINK] > 0.5 ? 0 : 1);
        syncDom();
        return { ok: true, status: "OK", autoBlink: tel()[TEL.AABLINK] > 0.5 };
      }
      if (s === "av-autolips" || s === "#av-autolips") {
        wasm.avatar_set_param(3, tel()[TEL.AALIPS] > 0.5 ? 0 : 1);
        syncDom();
        return { ok: true, status: "OK", autoLips: tel()[TEL.AALIPS] > 0.5 };
      }
      if (s === "av-blink" || s === "#av-blink" || s === "blink") {
        wasm.avatar_set_param(4, 1);
        syncDom();
        return { ok: true, status: "OK", blinkCount: Math.round(tel()[TEL.ABLINKC]) };
      }
      if (s === "av-reset" || s === "#av-reset") {
        wasm.avatar_set_param(5, 1);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      const srIdx = RAMPS.indexOf(s.replace(/^#?sr-/, ""));
      if (/^#?sr-[0-3]$/.test(s) || (srIdx >= 0 && (s.includes("sr-") || RAMPS.includes(s)))) {
        const idx = /^#?sr-[0-3]$/.test(s) ? Number(s.slice(-1)) : srIdx;
        wasm.shader_set_param(5, idx);
        syncDom();
        return { ok: true, status: "OK", ramp: RAMPS[idx], hash: hexHash(wasm.get_hash()) };
      }
      if (s === "sh-reset" || s === "#sh-reset") {
        wasm.shader_set_param(9, 1);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      return { ok: false, status: "ERR_UNKNOWN_SEL", sel: raw };
    },
    setValue(sel, val) {
      const k = String(sel || "").trim().toLowerCase().replace(/^#/, "");
      const num = Number(val);
      if (k === "mode") return api.navigate(val);
      if (k === "vox-yaw" || k === "voxel.yaw") { wasm.voxel_set_param(0, num); syncDom(); return { ok: true, status: "OK", yaw: Number(tel()[TEL.VYAW].toFixed(3)) }; }
      if (k === "vox-pitch" || k === "voxel.pitch") { wasm.voxel_set_param(1, num); syncDom(); return { ok: true, status: "OK", pitch: Number(tel()[TEL.VPITCH].toFixed(3)) }; }
      if (k === "vox-dist" || k === "voxel.dist") { wasm.voxel_set_param(2, num); syncDom(); return { ok: true, status: "OK", dist: Number(tel()[TEL.VDIST].toFixed(2)) }; }
      if (k === "vox-gi" || k === "voxel.gi") { wasm.voxel_set_param(3, num); syncDom(); return { ok: true, status: "OK", gi: Number(tel()[TEL.VGI].toFixed(2)) }; }
      if (k === "vox-ao" || k === "voxel.ao") { wasm.voxel_set_param(4, num); syncDom(); return { ok: true, status: "OK", ao: Number(tel()[TEL.VAO].toFixed(2)) }; }
      if (k === "vox-flick" || k === "voxel.flicker") { wasm.voxel_set_param(5, val ? 1 : 0); syncDom(); return { ok: true, status: "OK", flicker: tel()[TEL.VFLICK] > 0.5 }; }
      if (k === "voxel.preset") { wasm.voxel_set_param(6, num); syncDom(); return { ok: true, status: "OK", preset: VPRESETS[Math.round(tel()[TEL.VPRESET]) % 3] }; }
      if (k === "avatar.gaze" && Array.isArray(val) && val.length >= 2) { wasm.avatar_set_gaze(Number(val[0]), Number(val[1])); syncDom(); return { ok: true, status: "OK", gaze: [Number(tel()[TEL.AGTX].toFixed(3)), Number(tel()[TEL.AGTY].toFixed(3))] }; }
      if (k === "avatar.emotion") { const idx = typeof val === "string" ? Math.max(0, EMOTIONS.indexOf(val.toLowerCase())) : num; wasm.avatar_set_emotion(idx); syncDom(); return { ok: true, status: "OK", emotion: EMOTIONS[Math.round(tel()[TEL.AEMO]) % 6] }; }
      if (k === "avatar.viseme") { const idx = typeof val === "string" ? Math.max(0, VISEMES.map((v) => v.toLowerCase()).indexOf(val.toLowerCase())) : num; wasm.avatar_set_viseme(idx); syncDom(); return { ok: true, status: "OK", viseme: VISEMES[Math.round(tel()[TEL.AVIS]) % 6] }; }
      if (k === "av-k" || k === "avatar.stiffness") { wasm.avatar_set_param(0, num); syncDom(); return { ok: true, status: "OK", stiffness: Number(tel()[TEL.ASK].toFixed(1)) }; }
      if (k === "av-d" || k === "avatar.damping") { wasm.avatar_set_param(1, num); syncDom(); return { ok: true, status: "OK", damping: Number(tel()[TEL.ASD].toFixed(1)) }; }
      if (k === "sh-fpow" || k === "shader.fresnelpow") { wasm.shader_set_param(0, num); syncDom(); return { ok: true, status: "OK", fresnelPow: Number(tel()[TEL.SFPOW].toFixed(2)) }; }
      if (k === "sh-famt" || k === "shader.fresnelamt") { wasm.shader_set_param(1, num); syncDom(); return { ok: true, status: "OK", fresnelAmt: Number(tel()[TEL.SFAMT].toFixed(2)) }; }
      if (k === "sh-nsc" || k === "shader.noisescale") { wasm.shader_set_param(2, num); syncDom(); return { ok: true, status: "OK", noiseScale: Number(tel()[TEL.SNSC].toFixed(2)) }; }
      if (k === "sh-namt" || k === "shader.noiseamt") { wasm.shader_set_param(3, num); syncDom(); return { ok: true, status: "OK", noiseAmt: Number(tel()[TEL.SNAMT].toFixed(2)) }; }
      if (k === "sh-nspd" || k === "shader.noisespeed") { wasm.shader_set_param(4, num); syncDom(); return { ok: true, status: "OK", noiseSpeed: Number(tel()[TEL.SNSPD].toFixed(2)) }; }
      if (k === "shader.ramp") { const idx = typeof val === "string" ? Math.max(0, RAMPS.indexOf(val.toLowerCase())) : num; wasm.shader_set_param(5, idx); syncDom(); return { ok: true, status: "OK", ramp: RAMPS[Math.round(tel()[TEL.SRAMP]) % 4] }; }
      if (k === "sh-bias" || k === "shader.rampbias") { wasm.shader_set_param(6, num); syncDom(); return { ok: true, status: "OK", rampBias: Number(tel()[TEL.SBIAS].toFixed(2)) }; }
      return { ok: false, status: "ERR_UNKNOWN_TARGET", sel };
    },
    assertState(sel, expected) {
      const snap = buildSnapshot();
      const s = String(sel || "").trim();
      let actual = lookupPath(snap, s);
      if (actual === undefined && s === "mode") actual = snap.mode;
      if (actual === undefined && s === "hash") actual = snap.hash;
      const ok = typeof expected === "number" && typeof actual === "number"
        ? Math.abs(actual - expected) <= 0.05
        : actual === expected;
      wasm.record_assert(ok ? 1 : 0);
      syncDom();
      return { ok, status: ok ? "PASS" : "FAIL", sel: s, expected, actual };
    },
    mcpTools,
  };

  if (typeof window !== "undefined") window.__bloodmagic = api;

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

  function syncDom() {
    if (!wasm) return;
    const t = tel();
    const av = avWeights();
    const mode = wasm.get_mode();
    const h = hexHash(wasm.get_hash());

    setText("b-hash", h);
    setText("m3-v", h);
    setText("panel-title", MODE_TITLES[mode]);
    setText("panel-badge", MODE_BADGES[mode]);
    setText("btn-run", t[TEL.RUN] > 0.5 ? "Pause" : "Resume");
    toggleClass("btn-run", "active", t[TEL.RUN] > 0.5);

    MODES.forEach((m, i) => {
      toggleClass(`mode-${m}`, "active", i === mode);
      toggleClass(`panel-${m}`, "active", i === mode);
      const tab = $(`mode-${m}`);
      if (tab && tab.setAttribute) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
    });

    const vpIdx = Math.round(t[TEL.VPRESET]) % 3;
    for (let i = 0; i < 3; i++) toggleClass(`vp-${i}`, "active", i === vpIdx);
    setVal("vox-yaw", t[TEL.VYAW].toFixed(2));
    setText("val-vyaw", `${t[TEL.VYAW].toFixed(2)} rad`);
    setVal("vox-pitch", t[TEL.VPITCH].toFixed(2));
    setText("val-vpitch", `${t[TEL.VPITCH].toFixed(2)} rad`);
    setVal("vox-dist", t[TEL.VDIST].toFixed(1));
    setText("val-vdist", t[TEL.VDIST].toFixed(1));
    setVal("vox-gi", t[TEL.VGI].toFixed(2));
    setText("val-vgi", t[TEL.VGI].toFixed(2));
    setVal("vox-ao", t[TEL.VAO].toFixed(2));
    setText("val-vao", t[TEL.VAO].toFixed(2));
    const flickOn = t[TEL.VFLICK] > 0.5;
    setText("vox-flick", `Lantern Flicker: ${flickOn ? "ON" : "OFF"}`);
    toggleClass("vox-flick", "active", flickOn);

    const emoIdx = Math.round(t[TEL.AEMO]) % 6;
    const visIdx = Math.round(t[TEL.AVIS]) % 6;
    for (let i = 0; i < 6; i++) {
      toggleClass(`emo-${i}`, "active", i === emoIdx);
      toggleClass(`vis-${i}`, "active", i === visIdx);
    }
    setVal("av-k", Math.round(t[TEL.ASK]));
    setText("val-ask", `${Math.round(t[TEL.ASK])}`);
    setVal("av-d", t[TEL.ASD].toFixed(1));
    setText("val-asd", t[TEL.ASD].toFixed(1));
    setText("av-autoblink", `Auto Blink: ${t[TEL.AABLINK] > 0.5 ? "ON" : "OFF"}`);
    toggleClass("av-autoblink", "active", t[TEL.AABLINK] > 0.5);
    setText("av-autolips", `Auto Lips: ${t[TEL.AALIPS] > 0.5 ? "ON" : "OFF"}`);
    toggleClass("av-autolips", "active", t[TEL.AALIPS] > 0.5);

    const srIdx = Math.round(t[TEL.SRAMP]) % 4;
    for (let i = 0; i < 4; i++) toggleClass(`sr-${i}`, "active", i === srIdx);
    setVal("sh-fpow", t[TEL.SFPOW].toFixed(1));
    setText("val-sfpow", t[TEL.SFPOW].toFixed(2));
    setVal("sh-famt", t[TEL.SFAMT].toFixed(2));
    setText("val-sfamt", t[TEL.SFAMT].toFixed(2));
    setVal("sh-nsc", t[TEL.SNSC].toFixed(1));
    setText("val-snsc", t[TEL.SNSC].toFixed(1));
    setVal("sh-namt", t[TEL.SNAMT].toFixed(2));
    setText("val-snamt", t[TEL.SNAMT].toFixed(2));
    setVal("sh-nspd", t[TEL.SNSPD].toFixed(2));
    setText("val-snspd", t[TEL.SNSPD].toFixed(2));
    setVal("sh-bias", t[TEL.SBIAS].toFixed(2));
    setText("val-sbias", t[TEL.SBIAS].toFixed(2));
    setText("wgsl-out", buildWgsl(t));

    if (mode === 0) {
      setText("stage-hint", "Drag on canvas to orbit the 16×16×16 Amanatides-Woo DDA emissive voxel room; scroll to zoom.");
      setText("m0-k", "Ray Hit Rate");
      setText("m0-v", `${(t[TEL.VHIT] * 100).toFixed(1)}%`);
      setText("m1-k", "Active Voxels");
      setText("m1-v", String(Math.round(t[TEL.VCNT])));
      setText("m2-k", "Mean GI Lux");
      setText("m2-v", t[TEL.VLUX].toFixed(2));
    } else if (mode === 1) {
      setText("stage-hint", "Move mouse across the canvas to steer head & eye gaze; click to blink.");
      setText("m0-k", "Emotion");
      setText("m0-v", EMOTIONS[emoIdx]);
      setText("m1-k", "Viseme");
      setText("m1-v", VISEMES[visIdx]);
      setText("m2-k", "Blink / Jaw");
      setText("m2-v", `${av[10].toFixed(2)} / ${av[20].toFixed(2)}`);
    } else {
      setText("stage-hint", "Drag on canvas to rotate the key light around the procedural shader preview sphere.");
      setText("m0-k", "Fresnel Peak");
      setText("m0-v", t[TEL.SFPEAK].toFixed(2));
      setText("m1-k", "Noise Avg");
      setText("m1-v", t[TEL.SNAVG].toFixed(2));
      setText("m2-k", "ColorRamp");
      setText("m2-v", RAMPS[srIdx]);
    }

    const snap = buildSnapshot();
    setText("snapshot-out", formatCompact(snap));
    setText("snap-status", `P:${snap.asserts.pass} F:${snap.asserts.fail}`);
    const mcpEl = $("mcp-out");
    if (mcpEl) {
      mcpEl.style.display = mcpVisible ? "block" : "none";
      if (mcpVisible) mcpEl.textContent = JSON.stringify(mcpTools(), null, 2);
    }
  }

  function resize() {
    if (!stage || !ctx) return;
    const rect = stage.parentElement.getBoundingClientRect();
    W = Math.max(320, Math.round(rect.width));
    H = Math.max(240, Math.round(rect.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function renderVoxel() {
    if (!voxOffCtx) return;
    const pixels = new Uint8ClampedArray(memory.buffer, wasm.get_voxel_rgba_ptr(), VW * VH * 4);
    if (!voxImg) voxImg = voxOffCtx.createImageData(VW, VH);
    voxImg.data.set(pixels);
    voxOffCtx.putImageData(voxImg, 0, 0);

    ctx.fillStyle = "#070a10";
    ctx.fillRect(0, 0, W, H);
    const scale = Math.min(W / VW, H / VH);
    const dw = Math.round(VW * scale);
    const dh = Math.round(VH * scale);
    const dx = Math.round((W - dw) * 0.5);
    const dy = Math.round((H - dh) * 0.5);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(voxOff, dx, dy, dw, dh);
    ctx.strokeStyle = "rgba(82, 178, 207, 0.22)";
    ctx.lineWidth = 1;
    ctx.strokeRect(dx + 0.5, dy + 0.5, dw - 1, dh - 1);
    ctx.restore();

    const t = tel();
    ctx.save();
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "rgba(232, 241, 246, 0.80)";
    ctx.fillText(`DDA 80×60 · ${VPRESETS[Math.round(t[TEL.VPRESET]) % 3].toUpperCase()}`, dx + 12, dy + 22);
    ctx.fillStyle = "rgba(142, 167, 184, 0.78)";
    ctx.fillText(`yaw ${t[TEL.VYAW].toFixed(2)}  pitch ${t[TEL.VPITCH].toFixed(2)}  dist ${t[TEL.VDIST].toFixed(1)}  GI ${t[TEL.VGI].toFixed(2)}`, dx + 12, dy + dh - 12);
    ctx.restore();
  }

  function renderAvatar() {
    const t = tel();
    const av = avWeights();
    const yaw = av[0];
    const pitch = av[2];
    const roll = av[4];
    const gx = av[6];
    const gy = av[8];
    const blink = Math.max(0, Math.min(1, av[10]));
    const smile = av[12];
    const browL = av[14];
    const browR = av[16];
    const fur = av[18];
    const jaw = Math.max(0, Math.min(1.1, av[20]));
    const rnd = Math.max(0, Math.min(1.1, av[22]));
    const wide = av[24];
    const blush = Math.max(0, Math.min(1, av[26]));
    const ear = av[28];
    const tuck = Math.max(0, Math.min(1, av[30]));

    const bg = ctx.createRadialGradient(W * 0.5, H * 0.44, 24, W * 0.5, H * 0.5, Math.max(W, H) * 0.65);
    bg.addColorStop(0, "#102033");
    bg.addColorStop(0.55, "#090f19");
    bg.addColorStop(1, "#06090f");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle concentric Aero tracking rings
    const cx = W * 0.5;
    const cy = H * 0.52;
    const r = Math.min(W, H) * 0.255;
    ctx.save();
    ctx.strokeStyle = "rgba(82, 178, 207, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.66, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Gaze target reticle
    const tx = cx + t[TEL.AGTX] * r * 1.5;
    const ty = cy - t[TEL.AGTY] * r * 1.1;
    ctx.strokeStyle = "rgba(94, 199, 157, 0.52)";
    ctx.beginPath();
    ctx.arc(tx, ty, 7, 0, Math.PI * 2);
    ctx.moveTo(tx - 12, ty); ctx.lineTo(tx - 4, ty);
    ctx.moveTo(tx + 4, ty); ctx.lineTo(tx + 12, ty);
    ctx.moveTo(tx, ty - 12); ctx.lineTo(tx, ty - 4);
    ctx.moveTo(tx, ty + 4); ctx.lineTo(tx, ty + 12);
    ctx.stroke();
    ctx.restore();

    // Neck & shoulder silhouette
    ctx.save();
    ctx.translate(cx + yaw * 18, cy + pitch * 8);
    ctx.fillStyle = "#0e1726";
    ctx.strokeStyle = "rgba(82, 178, 207, 0.26)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, r * 1.75);
    ctx.quadraticCurveTo(-r * 0.72, r * 1.05, -r * 0.24, r * 0.92);
    ctx.lineTo(r * 0.24, r * 0.92);
    ctx.quadraticCurveTo(r * 0.72, r * 1.05, r * 0.95, r * 1.75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Head transform
    const hx = cx + yaw * 44;
    const hy = cy - pitch * 26;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(roll * 0.55);

    // Stylized geometric / Aero ear fins
    const drawEar = (side) => {
      ctx.save();
      const s = side;
      const tilt = s * (0.28 - ear * 0.22);
      ctx.translate(s * r * 0.66 - yaw * 12, -r * 0.62);
      ctx.rotate(tilt);
      const eg = ctx.createLinearGradient(0, -r * 0.85, 0, r * 0.2);
      eg.addColorStop(0, "#1c334a");
      eg.addColorStop(1, "#0d1624");
      ctx.fillStyle = eg;
      ctx.strokeStyle = "rgba(110, 210, 236, 0.52)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-s * r * 0.24, r * 0.20);
      ctx.quadraticCurveTo(s * r * 0.14, -r * 0.78, s * r * 0.34, -r * 0.82);
      ctx.quadraticCurveTo(s * r * 0.42, -r * 0.18, s * r * 0.22, r * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = `rgba(82, 178, 207, ${0.22 + Math.max(0, ear) * 0.35})`;
      ctx.beginPath();
      ctx.moveTo(-s * r * 0.08, r * 0.10);
      ctx.lineTo(s * r * 0.22, -r * 0.56);
      ctx.lineTo(s * r * 0.16, r * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawEar(-1);
    drawEar(1);

    // Outer halo glow
    const halo = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r * 1.28);
    halo.addColorStop(0, "rgba(82, 178, 207, 0.20)");
    halo.addColorStop(1, "rgba(82, 178, 207, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.28, 0, Math.PI * 2);
    ctx.fill();

    // Head shell
    const fg = ctx.createRadialGradient(-r * 0.22 + yaw * 14, -r * 0.28 - pitch * 10, r * 0.12, 0, 0, r * 1.15);
    fg.addColorStop(0, "#1d3147");
    fg.addColorStop(0.56, "#111c2d");
    fg.addColorStop(1, "#090f18");
    ctx.fillStyle = fg;
    ctx.strokeStyle = "rgba(160, 224, 244, 0.42)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.94, r * 1.02, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner glass visor arc
    ctx.strokeStyle = "rgba(82, 178, 207, 0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(yaw * 10, -r * 0.08 - pitch * 8, r * 0.80, r * 0.72, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // Face feature anchor shifted with 2.5D parallax
    const fx = yaw * 34;
    const fy = -pitch * 22;
    ctx.translate(fx, fy);

    // Cheek glow
    if (blush > 0.04) {
      for (const s of [-1, 1]) {
        const cg = ctx.createRadialGradient(s * r * 0.46, r * 0.18, 2, s * r * 0.46, r * 0.18, r * 0.24);
        cg.addColorStop(0, `rgba(217, 108, 123, ${blush * 0.48})`);
        cg.addColorStop(1, "rgba(217, 108, 123, 0)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(s * r * 0.46, r * 0.18, r * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Eyes
    const drawEye = (side) => {
      const ex = side * r * 0.34;
      const ey = -r * 0.10;
      const ew = r * 0.19;
      const openScale = Math.max(0.06, 1.0 - blink * 0.94);
      const eh = r * 0.21 * openScale;

      ctx.save();
      ctx.translate(ex, ey);

      ctx.fillStyle = "#060b12";
      ctx.strokeStyle = "rgba(110, 214, 240, 0.72)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, ew, eh, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (openScale > 0.18) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, 0, ew - 2, eh - 1.5, 0, 0, Math.PI * 2);
        ctx.clip();

        const px = gx * ew * 0.36;
        const py = -gy * r * 0.08;
        const ig = ctx.createRadialGradient(px, py, 2, px, py, ew * 0.62);
        ig.addColorStop(0, "#d4f8ff");
        ig.addColorStop(0.38, "#52b2cf");
        ig.addColorStop(0.75, "#1f5f78");
        ig.addColorStop(1, "#09212e");
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.arc(px, py, ew * 0.58, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#04080e";
        ctx.beginPath();
        ctx.arc(px, py, ew * 0.25, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.beginPath();
        ctx.arc(px - ew * 0.2, py - r * 0.06, ew * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(130,235,255,0.75)";
        ctx.beginPath();
        ctx.arc(px + ew * 0.22, py + r * 0.05, ew * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // Eyebrow
      const browLift = (side < 0 ? browL : browR) * r * 0.14;
      const tilt = side * fur * r * 0.09;
      ctx.save();
      ctx.strokeStyle = "#8ce2f7";
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - ew * 0.95, ey - r * 0.30 - browLift + (side < 0 ? 0 : -tilt));
      ctx.quadraticCurveTo(ex, ey - r * 0.36 - browLift - Math.abs(browLift) * 0.25, ex + ew * 0.95, ey - r * 0.30 - browLift + (side < 0 ? tilt : 0));
      ctx.stroke();
      ctx.restore();
    };
    drawEye(-1);
    drawEye(1);

    // Subtle geometric nose
    ctx.fillStyle = "rgba(130, 214, 236, 0.72)";
    ctx.beginPath();
    ctx.moveTo(-5, r * 0.14);
    ctx.lineTo(5, r * 0.14);
    ctx.lineTo(0, r * 0.22);
    ctx.closePath();
    ctx.fill();

    // Expressive viseme mouth
    const my = r * 0.44;
    const mw = r * (0.24 + wide * 0.14 - rnd * 0.11);
    const mh = r * (0.02 + jaw * 0.19 + rnd * 0.04);
    const mCurve = smile * r * 0.14;
    ctx.save();
    if (jaw > 0.12 && tuck < 0.5) {
      ctx.fillStyle = "#08121d";
      ctx.strokeStyle = "#76d7f2";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-mw, my - mCurve * 0.3);
      ctx.quadraticCurveTo(0, my - mh * 0.55 + mCurve * 0.2, mw, my - mCurve * 0.3);
      ctx.quadraticCurveTo(0, my + mh * 1.45 + mCurve * 0.7, -mw, my - mCurve * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(217, 108, 123, 0.65)";
      ctx.beginPath();
      ctx.ellipse(0, my + mh * 0.68, mw * 0.48, Math.max(2, mh * 0.26), 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = "#76d7f2";
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-mw, my - mCurve * 0.3);
      ctx.quadraticCurveTo(0, my + mCurve + (tuck > 0.5 ? r * 0.04 : 0), mw, my - mCurve * 0.3);
      ctx.stroke();
      if (tuck > 0.5) {
        ctx.strokeStyle = "rgba(232, 246, 252, 0.75)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-mw * 0.45, my + 2);
        ctx.lineTo(mw * 0.45, my + 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.restore();

    ctx.save();
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "rgba(232, 241, 246, 0.80)";
    ctx.fillText(`EMO: ${EMOTIONS[Math.round(t[TEL.AEMO]) % 6].toUpperCase()} · VISEME: ${VISEMES[Math.round(t[TEL.AVIS]) % 6]}`, 14, 24);
    ctx.fillStyle = "rgba(142, 167, 184, 0.78)";
    ctx.fillText(`yaw ${yaw.toFixed(2)}  pitch ${pitch.toFixed(2)}  gaze (${gx.toFixed(2)}, ${gy.toFixed(2)})  blink ${blink.toFixed(2)}`, 14, H - 14);
    ctx.restore();
  }

  function renderShader() {
    if (!shOffCtx) return;
    const pixels = new Uint8ClampedArray(memory.buffer, wasm.get_shader_rgba_ptr(), SW * SH * 4);
    if (!shImg) shImg = shOffCtx.createImageData(SW, SH);
    shImg.data.set(pixels);
    shOffCtx.putImageData(shImg, 0, 0);

    ctx.fillStyle = "#070a10";
    ctx.fillRect(0, 0, W, H);

    // Subtle blueprint grid
    ctx.save();
    ctx.strokeStyle = "rgba(82, 178, 207, 0.06)";
    ctx.lineWidth = 1;
    const step = 36;
    for (let x = 0; x < W; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.restore();

    const size = Math.min(W * 0.78, H * 0.86);
    const dx = Math.round((W - size) * 0.5);
    const dy = Math.round((H - size) * 0.5);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(shOff, dx, dy, size, size);
    ctx.restore();

    const t = tel();
    const lx = W * 0.5 + Math.cos(t[TEL.SLPIT]) * Math.sin(t[TEL.SLYAW]) * size * 0.48;
    const ly = H * 0.5 - Math.sin(t[TEL.SLPIT]) * size * 0.48;
    ctx.save();
    ctx.fillStyle = "rgba(232, 248, 255, 0.92)";
    ctx.strokeStyle = "rgba(82, 178, 207, 0.8)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(lx, ly, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "rgba(232, 241, 246, 0.82)";
    ctx.fillText(`RAMP: ${RAMPS[Math.round(t[TEL.SRAMP]) % 4].toUpperCase()} · 96×96 WASM SPHERE`, 14, 24);
    ctx.fillStyle = "rgba(142, 167, 184, 0.78)";
    ctx.fillText(`fresnel pow=${t[TEL.SFPOW].toFixed(2)} amt=${t[TEL.SFAMT].toFixed(2)}  noise scale=${t[TEL.SNSC].toFixed(1)} amt=${t[TEL.SNAMT].toFixed(2)}`, 14, H - 14);
    ctx.restore();
  }

  function render() {
    if (!ctx || !wasm) return;
    const mode = wasm.get_mode();
    if (mode === 0) renderVoxel();
    else if (mode === 1) renderAvatar();
    else renderShader();
  }

  function pointerToNorm(e) {
    const r = stage.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height)));
    return [x * 2 - 1, 1 - y * 2, e.clientX - r.left, e.clientY - r.top];
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    window.addEventListener("resize", resize);

    MODES.forEach((m, i) => {
      const el = $(`mode-${m}`);
      if (el) el.addEventListener("click", () => api.navigate(i));
    });
    $("btn-run").addEventListener("click", () => api.click("btn-run"));
    $("btn-mcp").addEventListener("click", () => api.click("btn-mcp"));
    $("btn-reset").addEventListener("click", () => api.click("btn-reset"));

    // Mode 0
    for (let i = 0; i < 3; i++) {
      $(`vp-${i}`).addEventListener("click", () => { wasm.voxel_set_param(6, i); syncDom(); });
    }
    $("vox-yaw").addEventListener("input", (e) => { wasm.voxel_set_param(0, Number(e.target.value)); syncDom(); });
    $("vox-pitch").addEventListener("input", (e) => { wasm.voxel_set_param(1, Number(e.target.value)); syncDom(); });
    $("vox-dist").addEventListener("input", (e) => { wasm.voxel_set_param(2, Number(e.target.value)); syncDom(); });
    $("vox-gi").addEventListener("input", (e) => { wasm.voxel_set_param(3, Number(e.target.value)); syncDom(); });
    $("vox-ao").addEventListener("input", (e) => { wasm.voxel_set_param(4, Number(e.target.value)); syncDom(); });
    $("vox-flick").addEventListener("click", () => api.click("vox-flick"));
    $("vox-reset").addEventListener("click", () => api.click("vox-reset"));

    // Mode 1
    for (let i = 0; i < 6; i++) {
      $(`emo-${i}`).addEventListener("click", () => { wasm.avatar_set_emotion(i); syncDom(); });
      $(`vis-${i}`).addEventListener("click", () => { wasm.avatar_set_viseme(i); syncDom(); });
    }
    $("av-k").addEventListener("input", (e) => { wasm.avatar_set_param(0, Number(e.target.value)); syncDom(); });
    $("av-d").addEventListener("input", (e) => { wasm.avatar_set_param(1, Number(e.target.value)); syncDom(); });
    $("av-autoblink").addEventListener("click", () => api.click("av-autoblink"));
    $("av-autolips").addEventListener("click", () => api.click("av-autolips"));
    $("av-blink").addEventListener("click", () => api.click("av-blink"));
    $("av-reset").addEventListener("click", () => api.click("av-reset"));

    // Mode 2
    for (let i = 0; i < 4; i++) {
      $(`sr-${i}`).addEventListener("click", () => { wasm.shader_set_param(5, i); syncDom(); });
    }
    $("sh-fpow").addEventListener("input", (e) => { wasm.shader_set_param(0, Number(e.target.value)); syncDom(); });
    $("sh-famt").addEventListener("input", (e) => { wasm.shader_set_param(1, Number(e.target.value)); syncDom(); });
    $("sh-nsc").addEventListener("input", (e) => { wasm.shader_set_param(2, Number(e.target.value)); syncDom(); });
    $("sh-namt").addEventListener("input", (e) => { wasm.shader_set_param(3, Number(e.target.value)); syncDom(); });
    $("sh-nspd").addEventListener("input", (e) => { wasm.shader_set_param(4, Number(e.target.value)); syncDom(); });
    $("sh-bias").addEventListener("input", (e) => { wasm.shader_set_param(6, Number(e.target.value)); syncDom(); });
    $("sh-reset").addEventListener("click", () => api.click("sh-reset"));

    stage.addEventListener("pointerdown", (e) => {
      const [nx, ny, px, py] = pointerToNorm(e);
      dragging = true;
      lastPx = px;
      lastPy = py;
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
      const mode = wasm.get_mode();
      if (mode === 1) {
        wasm.avatar_set_gaze(nx, ny);
        wasm.avatar_set_param(4, 1);
        syncDom();
      } else if (mode === 2) {
        wasm.shader_set_param(7, nx * 1.4);
        wasm.shader_set_param(8, ny * 0.9);
        syncDom();
      }
    });
    stage.addEventListener("pointermove", (e) => {
      const [nx, ny, px, py] = pointerToNorm(e);
      const mode = wasm.get_mode();
      if (mode === 1) {
        wasm.avatar_set_gaze(nx, ny);
      } else if (dragging && mode === 0) {
        wasm.voxel_orbit(px - lastPx, py - lastPy);
        lastPx = px;
        lastPy = py;
        syncDom();
      } else if (dragging && mode === 2) {
        wasm.shader_set_param(7, nx * 1.4);
        wasm.shader_set_param(8, ny * 0.9);
        syncDom();
      }
    });
    stage.addEventListener("pointerup", (e) => {
      dragging = false;
      try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
    });
    stage.addEventListener("wheel", (e) => {
      if (wasm && wasm.get_mode() === 0) {
        e.preventDefault();
        wasm.voxel_set_param(2, tel()[TEL.VDIST] + e.deltaY * 0.012);
        syncDom();
      }
    }, { passive: false });
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.04, Math.max(0.004, (ts - lastTs) / 1000)) : 1 / 60;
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
      const resp = await fetch("avatar_voxel_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      wasmBytes = bytes.byteLength;
      const mod = await WebAssembly.compile(bytes);
      importCount = WebAssembly.Module.imports(mod).length;
      exportCount = WebAssembly.Module.exports(mod).length;
      const inst = await WebAssembly.instantiate(mod, {});
      wasm = inst.exports;
      memory = wasm.memory;
      wasm.init_studio(31001);
      setText("b-imports", String(importCount));
      setText("b-bytes", `${(wasmBytes / 1024).toFixed(1)} KB`);
      setText("b-exports", String(exportCount));
      syncDom();
      requestAnimationFrame(frame);
    } catch (err) {
      const el = $("err");
      if (el) {
        el.style.display = "block";
        el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`;
      }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") {
    boot();
  }
})();
