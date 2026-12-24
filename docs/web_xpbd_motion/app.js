(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const ctx = stage.getContext("2d");

  const MODES = ["cloth", "motion", "gs"];
  const MODE_TITLES = [
    "XPBD Cloth & Sphere Collider",
    "Motion State Machine",
    "Gray-Scott Reaction-Diffusion",
  ];
  const CRENDERS = ["wire", "lit", "hybrid"];
  const CPINS = ["2corner", "3point", "topedge"];
  const MSTATES = ["idle", "walk", "run", "jump", "dash"];
  const MLABELS = ["Idle", "Walk", "Run", "Jump", "Dash"];
  const GS_PRESETS = ["coral", "mitosis", "worms", "solitons"];
  const GS_LABELS = ["Coral", "Mitosis", "Worms", "Solitons"];

  const CW = 12;
  const CH = 10;
  const GW = 64;
  const GH = 48;

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, PASS: 3, FAIL: 4,
    CWIND: 5, CCOMP: 6, CGRAV: 7, CPIN: 8, CRENDER: 9, CAUTO: 10,
    CSX: 11, CSY: 12, CSZ: 13, CSR: 14, CYAW: 15, CSTRETCH: 16, CHITS: 17,
    SP_SX: 18, SP_SY: 19, SP_SR: 20, SP_Z: 21,
    MSTATE: 22, MPREV: 23, MGROUND: 24, MSPRINT: 25, MSPEED: 26, MBLEND: 27, MPROG: 28, MTRANS: 29,
    GS_PRESET: 30, GS_F: 31, GS_K: 32, GS_BRAD: 33, GS_STEPS: 34, GS_ERASE: 35, GS_AVG_V: 36, GS_MAX_V: 37, GS_TICK: 38,
    CLICKS: 39,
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
  let hoverX = -1;
  let hoverY = -1;
  let mcpVisible = false;

  const gsOff = typeof document !== "undefined" && document.createElement ? document.createElement("canvas") : null;
  if (gsOff) { gsOff.width = GW; gsOff.height = GH; }
  const gsOffCtx = gsOff && gsOff.getContext ? gsOff.getContext("2d") : null;
  let gsImg = null;

  function hexHash(h) {
    return "0x" + (h >>> 0).toString(16).padStart(8, "0");
  }

  function tel() {
    return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 40);
  }

  function parseMode(m) {
    if (typeof m === "number" && Number.isFinite(m)) {
      const n = m | 0;
      return n >= 0 && n <= 2 ? n : -1;
    }
    const s = String(m || "").trim().toLowerCase();
    if (s === "0" || s === "cloth" || s === "xpbd" || s === "#mode-cloth" || s === "mode-cloth") return 0;
    if (s === "1" || s === "motion" || s === "fsm" || s === "state" || s === "#mode-motion" || s === "mode-motion") return 1;
    if (s === "2" || s === "gs" || s === "grayscott" || s === "gray-scott" || s === "rd" || s === "#mode-gs" || s === "mode-gs") return 2;
    return -1;
  }

  function buildSnapshot() {
    const t = tel();
    const mode = wasm.get_mode();
    const wt = new Float32Array(memory.buffer, wasm.get_weights_ptr(), 5);
    const weights = {};
    for (let i = 0; i < 5; i++) weights[MSTATES[i]] = Number(wt[i].toFixed(3));
    return {
      version: "1.0",
      app: "xpbd_motion_studio",
      mode: MODES[mode],
      modeIndex: mode,
      running: t[TEL.RUN] > 0.5,
      frame: Math.round(t[TEL.FRAME]),
      hash: hexHash(wasm.get_hash()),
      asserts: { pass: Math.round(t[TEL.PASS]), fail: Math.round(t[TEL.FAIL]) },
      cloth: {
        render: CRENDERS[Math.round(t[TEL.CRENDER])] || "hybrid",
        pin: CPINS[Math.round(t[TEL.CPIN])] || "2corner",
        wind: Number(t[TEL.CWIND].toFixed(2)),
        compliance: Number(t[TEL.CCOMP].toFixed(4)),
        gravity: Number(t[TEL.CGRAV].toFixed(2)),
        yaw: Number(t[TEL.CYAW].toFixed(2)),
        autoSphere: t[TEL.CAUTO] > 0.5,
        sphere: [
          Number(t[TEL.CSX].toFixed(3)),
          Number(t[TEL.CSY].toFixed(3)),
          Number(t[TEL.CSZ].toFixed(3)),
          Number(t[TEL.CSR].toFixed(2)),
        ],
        maxStretch: Number(t[TEL.CSTRETCH].toFixed(4)),
        hits: Math.round(t[TEL.CHITS]),
      },
      motion: {
        state: MSTATES[Math.round(t[TEL.MSTATE])] || "idle",
        stateIndex: Math.round(t[TEL.MSTATE]),
        prevState: MSTATES[Math.round(t[TEL.MPREV])] || "idle",
        grounded: t[TEL.MGROUND] > 0.5,
        sprint: t[TEL.MSPRINT] > 0.5,
        speed: Number(t[TEL.MSPEED].toFixed(2)),
        blendTime: Number(t[TEL.MBLEND].toFixed(2)),
        progress: Number(t[TEL.MPROG].toFixed(2)),
        transitions: Math.round(t[TEL.MTRANS]),
        weights,
      },
      gs: {
        preset: GS_PRESETS[Math.round(t[TEL.GS_PRESET])] || "coral",
        presetIndex: Math.round(t[TEL.GS_PRESET]),
        feed: Number(t[TEL.GS_F].toFixed(4)),
        kill: Number(t[TEL.GS_K].toFixed(4)),
        brushRadius: Number(t[TEL.GS_BRAD].toFixed(2)),
        substeps: Math.round(t[TEL.GS_STEPS]),
        erase: t[TEL.GS_ERASE] > 0.5,
        avgV: Number(t[TEL.GS_AVG_V].toFixed(4)),
        maxV: Number(t[TEL.GS_MAX_V].toFixed(4)),
        ticks: Math.round(t[TEL.GS_TICK]),
      },
    };
  }

  function formatCompact(s) {
    const snap = s || buildSnapshot();
    const lines = [`APP xpbd_motion_studio mode=${snap.mode} run=${snap.running ? 1 : 0} hash=${snap.hash}`];
    if (snap.modeIndex === 0) {
      lines.push(`CLOTH render=${snap.cloth.render} pin=${snap.cloth.pin} wind=${snap.cloth.wind} comp=${snap.cloth.compliance} grav=${snap.cloth.gravity}`);
      lines.push(`CLOTH stretch=${snap.cloth.maxStretch} hits=${snap.cloth.hits} sphere=(${snap.cloth.sphere.join(",")})`);
    } else if (snap.modeIndex === 1) {
      lines.push(`MOTION state=${snap.motion.state} prev=${snap.motion.prevState} trans=${snap.motion.transitions} prog=${snap.motion.progress}`);
      lines.push(`MOTION grounded=${snap.motion.grounded ? 1 : 0} sprint=${snap.motion.sprint ? 1 : 0} speed=${snap.motion.speed} blend=${snap.motion.blendTime}`);
    } else {
      lines.push(`GS preset=${snap.gs.preset} F=${snap.gs.feed} k=${snap.gs.kill} steps=${snap.gs.substeps} ticks=${snap.gs.ticks}`);
      lines.push(`GS avgV=${snap.gs.avgV} maxV=${snap.gs.maxV} brush=${snap.gs.brushRadius} erase=${snap.gs.erase ? 1 : 0}`);
    }
    return lines.join("\n");
  }

  function mcpTools() {
    return {
      protocolVersion: "2025-03-26",
      server: "bloodmagic-xpbd-motion",
      app: "xpbd_motion_studio",
      tools: [
        { name: "bloodmagic_snapshot", description: "Return JSON state snapshot of XPBD Cloth, Motion FSM, and Gray-Scott PDE", inputSchema: { type: "object", properties: {} } },
        { name: "bloodmagic_navigate", description: "Switch mode: cloth (0), motion (1), gs (2)", inputSchema: { type: "object", properties: { mode: { type: "string", enum: MODES } }, required: ["mode"] } },
        { name: "bloodmagic_click", description: "Click button, preset, pin mode, render mode, or trigger", inputSchema: { type: "object", properties: { sel: { type: "string" } }, required: ["sel"] } },
        { name: "bloodmagic_set_value", description: "Set slider, bool, or simulation parameter", inputSchema: { type: "object", properties: { sel: { type: "string" }, val: {} }, required: ["sel", "val"] } },
        { name: "bloodmagic_assert_state", description: "Assert mode, state, preset, parameter, or hash", inputSchema: { type: "object", properties: { sel: { type: "string" }, expected: {} }, required: ["sel", "expected"] } },
      ],
    };
  }

  function resolveEl(sel) {
    const raw = String(sel || "").trim();
    if (!raw) return null;
    if (raw.startsWith("#")) return document.querySelector(raw);
    return document.getElementById(raw) || document.querySelector(raw);
  }

  const api = {
    version: "1.0",
    app: "xpbd_motion_studio",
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
      const pIdx = GS_PRESETS.indexOf(s.replace(/^#?gsp-/, ""));
      if (pIdx >= 0 && (s.includes("gsp") || GS_PRESETS.includes(s))) {
        wasm.gs_set_preset(pIdx);
        syncDom();
        return { ok: true, status: "OK", preset: GS_PRESETS[pIdx], hash: hexHash(wasm.get_hash()) };
      }
      if (s === "jump" || s === "#m-trig-jump" || s === "m-trig-jump") {
        wasm.motion_trigger(0);
        syncDom();
        return { ok: true, status: "OK", trigger: "jump", hash: hexHash(wasm.get_hash()) };
      }
      if (s === "dash" || s === "#m-trig-dash" || s === "m-trig-dash") {
        wasm.motion_trigger(1);
        syncDom();
        return { ok: true, status: "OK", trigger: "dash", hash: hexHash(wasm.get_hash()) };
      }
      const el = resolveEl(sel);
      if (el && typeof el.click === "function") {
        el.click();
        return { ok: true, status: "OK", clicked: el.id || sel, hash: hexHash(wasm.get_hash()) };
      }
      return { ok: false, status: "ERR_NOT_FOUND", target: sel };
    },
    setValue(sel, val) {
      const s = String(sel || "").trim().toLowerCase().replace(/^#/, "");
      const num = Number(val);
      const boolV = val === true || val === 1 || val === "1" || val === "true" || val === "on" ? 1 : 0;
      if (s === "mode") return api.navigate(val);
      if (s === "cloth-wind" || s === "wind") wasm.cloth_set_param(0, num);
      else if (s === "cloth-comp" || s === "compliance") wasm.cloth_set_param(1, num);
      else if (s === "cloth-grav" || s === "gravity") wasm.cloth_set_param(2, num);
      else if (s === "cloth-pin" || s === "pin") {
        const pi = CPINS.indexOf(String(val).toLowerCase());
        wasm.cloth_set_param(3, pi >= 0 ? pi : num);
      } else if (s === "cloth-yaw" || s === "yaw") wasm.cloth_set_param(4, num);
      else if (s === "cloth-auto" || s === "autosphere") wasm.cloth_set_param(5, boolV);
      else if (s === "cloth-render" || s === "render") {
        const ri = CRENDERS.indexOf(String(val).toLowerCase());
        wasm.cloth_set_param(6, ri >= 0 ? ri : num);
      } else if (s === "grounded" || s === "m-grounded") wasm.motion_set_bool(0, boolV);
      else if (s === "sprint" || s === "m-sprint") wasm.motion_set_bool(1, boolV);
      else if (s === "speed" || s === "m-speed") wasm.motion_set_num(0, num);
      else if (s === "blend" || s === "blendtime" || s === "m-blend") wasm.motion_set_num(1, num);
      else if (s === "preset" || s === "gs-preset") {
        const gi = GS_PRESETS.indexOf(String(val).toLowerCase());
        wasm.gs_set_preset(gi >= 0 ? gi : (num | 0));
      } else if (s === "gs-feed" || s === "feed" || s === "f") wasm.gs_set_param(0, num);
      else if (s === "gs-kill" || s === "kill" || s === "k") wasm.gs_set_param(1, num);
      else if (s === "gs-brad" || s === "brushradius") wasm.gs_set_param(2, num);
      else if (s === "gs-steps" || s === "substeps") wasm.gs_set_param(3, num);
      else if (s === "gs-erase" || s === "erase") wasm.gs_set_param(4, boolV);
      else {
        const el = resolveEl(sel);
        if (!el) return { ok: false, status: "ERR_NOT_FOUND", target: sel };
        el.value = String(val);
        if (typeof el.dispatchEvent === "function") el.dispatchEvent(new Event("input", { bubbles: true }));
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
      else if (s === "state") { actual = snap.motion.state; pass = actual === String(expected).toLowerCase() || snap.motion.stateIndex === Number(expected); }
      else if (s === "grounded") { actual = snap.motion.grounded; pass = actual === Boolean(expected); }
      else if (s === "sprint") { actual = snap.motion.sprint; pass = actual === Boolean(expected); }
      else if (s === "speed") { actual = snap.motion.speed; pass = Math.abs(actual - Number(expected)) <= 0.03; }
      else if (s === "preset") { actual = snap.gs.preset; pass = actual === String(expected).toLowerCase() || snap.gs.presetIndex === Number(expected); }
      else if (s === "wind") { actual = snap.cloth.wind; pass = Math.abs(actual - Number(expected)) <= 0.04; }
      else if (s === "render") { actual = snap.cloth.render; pass = actual === String(expected).toLowerCase(); }
      else if (s === "pin") { actual = snap.cloth.pin; pass = actual === String(expected).toLowerCase(); }
      else if (s === "running") { actual = snap.running; pass = actual === Boolean(expected); }
      else if (s === "avgv") { actual = snap.gs.avgV; pass = actual >= Number(expected); }
      else return { ok: false, status: "ERR_UNKNOWN_KEY", key: sel };
      wasm.record_assert(pass ? 1 : 0);
      syncDom();
      return { ok: pass, status: pass ? "OK" : "ERR_ASSERT_FAIL", actual, expected, hash: hexHash(wasm.get_hash()) };
    },
    mcpTools,
  };

  window.__bloodmagic = api;

  function setText(id, val) { const el = $(id); if (el) el.textContent = val; }
  function setVal(id, val) { const el = $(id); if (el) el.value = val; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, on); }

  function syncDom() {
    if (!wasm) return;
    const snap = buildSnapshot();
    const m = snap.modeIndex;
    setText("b-hash", snap.hash);
    setText("m3-v", snap.hash);
    setText("panel-title", MODE_TITLES[m]);

    document.querySelectorAll(".tab[data-mode]").forEach((btn) => {
      const act = Number(btn.dataset.mode) === m;
      btn.classList.toggle("active", act);
      if (btn.setAttribute) btn.setAttribute("aria-selected", act ? "true" : "false");
    });
    toggleClass("panel-cloth", "active", m === 0);
    toggleClass("panel-motion", "active", m === 1);
    toggleClass("panel-gs", "active", m === 2);

    setText("btn-run", snap.running ? "Pause" : "Resume");
    toggleClass("btn-run", "active", snap.running);

    if (m === 0) {
      setText("stage-hint", "Drag on canvas to move the glass sphere collider through the XPBD cloth.");
      setText("panel-badge", "12×10 · 416 constraints");
      setText("m0-k", "Max Stretch"); setText("m0-v", `${(snap.cloth.maxStretch * 100).toFixed(1)}%`);
      setText("m1-k", "Sphere Hits"); setText("m1-v", String(snap.cloth.hits));
      setText("m2-k", "Wind Force"); setText("m2-v", snap.cloth.wind.toFixed(2));
    } else if (m === 1) {
      setText("stage-hint", "Toggle Bools, slide speed/blendTime, or fire Jump/Dash Triggers to drive crossfade weights.");
      setText("panel-badge", `${snap.motion.state.toUpperCase()} · ${snap.motion.transitions} trans`);
      setText("m0-k", "Active State"); setText("m0-v", MLABELS[snap.motion.stateIndex]);
      setText("m1-k", "Transitions"); setText("m1-v", String(snap.motion.transitions));
      setText("m2-k", "Blend Prog"); setText("m2-v", `${Math.round(snap.motion.progress * 100)}%`);
    } else {
      setText("stage-hint", "Click or drag on the abyssal field to paint chemical V · switch presets to morph.");
      setText("panel-badge", `${GS_LABELS[snap.gs.presetIndex]} · 64×48`);
      setText("m0-k", "Mean V"); setText("m0-v", snap.gs.avgV.toFixed(4));
      setText("m1-k", "Peak V"); setText("m1-v", snap.gs.maxV.toFixed(3));
      setText("m2-k", "PDE Ticks"); setText("m2-v", String(snap.gs.ticks));
    }

    const rIdx = CRENDERS.indexOf(snap.cloth.render);
    const pIdx = CPINS.indexOf(snap.cloth.pin);
    document.querySelectorAll("[data-crender]").forEach((b) => b.classList.toggle("active", Number(b.dataset.crender) === rIdx));
    document.querySelectorAll("[data-cpin]").forEach((b) => b.classList.toggle("active", Number(b.dataset.cpin) === pIdx));
    setVal("cloth-wind", snap.cloth.wind); setText("val-cwind", snap.cloth.wind.toFixed(2));
    setVal("cloth-comp", snap.cloth.compliance); setText("val-ccomp", snap.cloth.compliance.toFixed(4));
    setVal("cloth-grav", snap.cloth.gravity); setText("val-cgrav", snap.cloth.gravity.toFixed(2));
    setVal("cloth-yaw", snap.cloth.yaw); setText("val-cyaw", `${snap.cloth.yaw.toFixed(2)} rad`);
    setText("cloth-auto", `Auto-Orbit Sphere: ${snap.cloth.autoSphere ? "ON" : "OFF"}`);
    toggleClass("cloth-auto", "active", snap.cloth.autoSphere);

    setText("m-grounded", `Bool: grounded = ${snap.motion.grounded}`);
    toggleClass("m-grounded", "active", snap.motion.grounded);
    setText("m-sprint", `Bool: sprint = ${snap.motion.sprint}`);
    toggleClass("m-sprint", "active", snap.motion.sprint);
    setVal("m-speed", snap.motion.speed); setText("val-mspeed", snap.motion.speed.toFixed(2));
    setVal("m-blend", snap.motion.blendTime); setText("val-mblend", `${snap.motion.blendTime.toFixed(2)} s`);
    for (let i = 0; i < 5; i++) {
      const w = snap.motion.weights[MSTATES[i]] || 0;
      const bar = $(`sb-${i}`);
      if (bar) {
        bar.style.width = `${Math.round(w * 100)}%`;
        bar.classList.toggle("active", i === snap.motion.stateIndex);
      }
      setText(`sv-${i}`, w.toFixed(2));
    }

    document.querySelectorAll("[data-gsp]").forEach((b) => b.classList.toggle("active", Number(b.dataset.gsp) === snap.gs.presetIndex));
    setVal("gs-feed", snap.gs.feed); setText("val-gsf", snap.gs.feed.toFixed(4));
    setVal("gs-kill", snap.gs.kill); setText("val-gsk", snap.gs.kill.toFixed(4));
    setVal("gs-brad", snap.gs.brushRadius); setText("val-gsrad", snap.gs.brushRadius.toFixed(2));
    setVal("gs-steps", snap.gs.substeps); setText("val-gssteps", String(snap.gs.substeps));
    setText("gs-mode-brush", `Brush: ${snap.gs.erase ? "Erase V" : "Seed V"}`);
    toggleClass("gs-mode-brush", "active", !snap.gs.erase);

    setText("snapshot-out", formatCompact(snap));
    setText("snap-status", `P:${snap.asserts.pass} F:${snap.asserts.fail}`);
  }

  function resize() {
    if (!stage.getBoundingClientRect) return;
    const rect = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(320, Math.round(rect.width));
    H = Math.max(240, Math.round(rect.height));
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
    if (ctx && ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawBackdrop() {
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.44, 16, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#101b2c");
    bg.addColorStop(0.55, "#080d16");
    bg.addColorStop(1, "#05070c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(82, 178, 207, 0.05)";
    ctx.lineWidth = 1;
    const step = 44;
    for (let x = (W % step) * 0.5; x < W; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = (H % step) * 0.5; y < H; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
  }

  function drawSphere(sx, sy, sr) {
    const g = ctx.createRadialGradient(sx - sr * 0.34, sy - sr * 0.36, sr * 0.08, sx, sy, sr);
    g.addColorStop(0, "rgba(210, 248, 255, 0.85)");
    g.addColorStop(0.28, "rgba(82, 178, 207, 0.72)");
    g.addColorStop(0.75, "rgba(20, 48, 68, 0.88)");
    g.addColorStop(1, "rgba(7, 14, 24, 0.94)");
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "rgba(130, 224, 248, 0.65)";
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(sx - sr * 0.3, sy - sr * 0.35, sr * 0.28, sr * 0.14, -0.65, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(235, 252, 255, 0.42)";
    ctx.fill();
  }

  function renderCloth() {
    const t = tel();
    const pos = new Float32Array(memory.buffer, wasm.get_cloth_pos_ptr(), CW * CH * 4);
    const proj = new Float32Array(memory.buffer, wasm.get_cloth_proj_ptr(), CW * CH * 4);
    const rmode = Math.round(t[TEL.CRENDER]);
    const scale = Math.min(W, H) * 0.48;
    const cx = W * 0.5;
    const cy = H * 0.48;

    const spX = cx + t[TEL.SP_SX] * scale;
    const spY = cy - t[TEL.SP_SY] * scale;
    const spR = Math.max(10, t[TEL.SP_SR] * scale);
    const spZ = t[TEL.SP_Z];

    // Floor shadow ellipse
    ctx.fillStyle = "rgba(2, 6, 12, 0.52)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 0.72 * scale, 0.65 * scale, 0.1 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Build painter-sorted draw list of quads + sphere
    const items = [{ kind: 1, z: spZ }];
    for (let y = 0; y < CH - 1; y++) {
      for (let x = 0; x < CW - 1; x++) {
        const i0 = y * CW + x;
        const i1 = i0 + 1;
        const i2 = i0 + CW + 1;
        const i3 = i0 + CW;
        const z = (proj[i0 * 4 + 2] + proj[i1 * 4 + 2] + proj[i2 * 4 + 2] + proj[i3 * 4 + 2]) * 0.25;
        items.push({ kind: 0, z, i0, i1, i2, i3, x, y });
      }
    }
    items.sort((a, b) => b.z - a.z);

    for (let k = 0; k < items.length; k++) {
      const it = items[k];
      if (it.kind === 1) {
        drawSphere(spX, spY, spR);
        continue;
      }
      const { i0, i1, i2, i3, x, y } = it;
      const sx0 = cx + proj[i0 * 4] * scale, sy0 = cy - proj[i0 * 4 + 1] * scale;
      const sx1 = cx + proj[i1 * 4] * scale, sy1 = cy - proj[i1 * 4 + 1] * scale;
      const sx2 = cx + proj[i2 * 4] * scale, sy2 = cy - proj[i2 * 4 + 1] * scale;
      const sx3 = cx + proj[i3 * 4] * scale, sy3 = cy - proj[i3 * 4 + 1] * scale;

      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.lineTo(sx1, sy1);
      ctx.lineTo(sx2, sy2);
      ctx.lineTo(sx3, sy3);
      ctx.closePath();

      if (rmode === 1 || rmode === 2) {
        const ux = pos[i1 * 4] - pos[i0 * 4], uy = pos[i1 * 4 + 1] - pos[i0 * 4 + 1], uz = pos[i1 * 4 + 2] - pos[i0 * 4 + 2];
        const vx = pos[i3 * 4] - pos[i0 * 4], vy = pos[i3 * 4 + 1] - pos[i0 * 4 + 1], vz = pos[i3 * 4 + 2] - pos[i0 * 4 + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        const dot = Math.abs(nx * 0.35 + ny * 0.45 + nz * 0.82);
        const checker = (x + y) & 1;
        const lit = 0.24 + dot * 0.72;
        const r = Math.round((checker ? 24 : 38) + lit * 56);
        const g = Math.round((checker ? 76 : 98) + lit * 102);
        const b = Math.round((checker ? 104 : 124) + lit * 110);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${rmode === 1 ? 0.94 : 0.78})`;
        ctx.fill();
      }
      if (rmode === 0 || rmode === 2) {
        ctx.strokeStyle = rmode === 0 ? "rgba(104, 212, 240, 0.82)" : "rgba(196, 244, 255, 0.22)";
        ctx.lineWidth = rmode === 0 ? 1.25 : 0.8;
        ctx.stroke();
      }
    }

    // Top support bar & pinned anchor rivets
    for (let x = 0; x < CW; x++) {
      if (proj[x * 4 + 3] <= 0.001) {
        const px = cx + proj[x * 4] * scale;
        const py = cy - proj[x * 4 + 1] * scale;
        ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fillStyle = "#0e1b28"; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = "#5ec79d"; ctx.stroke();
        ctx.beginPath(); ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = "#d9fff0"; ctx.fill();
      }
    }
  }

  function renderMotion() {
    const t = tel();
    const pose = new Float32Array(memory.buffer, wasm.get_pose_ptr(), 12 * 2);
    const trail = new Float32Array(memory.buffer, wasm.get_trail_ptr(), 12 * 2);
    const wt = new Float32Array(memory.buffer, wasm.get_weights_ptr(), 5);
    const active = Math.round(t[TEL.MSTATE]);
    const prev = Math.round(t[TEL.MPREV]);

    const charX = W * 0.29;
    const charY = H * 0.56;
    const scale = Math.min(W * 0.5, H) * 0.62;
    const toS = (x, y) => [charX + x * scale, charY - y * scale];

    // Treadmill floor grid
    const floorY = charY + 0.48 * scale;
    const spd = t[TEL.MSPEED];
    const scroll = (t[TEL.FRAME] * (1 + spd * 8)) % 40;
    ctx.strokeStyle = "rgba(82, 178, 207, 0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(28, floorY); ctx.lineTo(W * 0.54, floorY); ctx.stroke();
    ctx.strokeStyle = "rgba(82, 178, 207, 0.14)";
    ctx.lineWidth = 1;
    for (let x = 28 + 40 - scroll; x < W * 0.54; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, floorY); ctx.lineTo(x - 16, floorY + 22); ctx.stroke();
    }

    // Motion chest trail
    ctx.lineCap = "round";
    for (let i = 0; i < 11; i++) {
      const [x0, y0] = toS(trail[i * 2], trail[i * 2 + 1]);
      const [x1, y1] = toS(trail[(i + 1) * 2], trail[(i + 1) * 2 + 1]);
      const f = 1 - i / 11;
      ctx.strokeStyle = active === 4 ? `rgba(94,199,157,${(f * 0.72).toFixed(2)})` : `rgba(82,178,207,${(f * 0.45).toFixed(2)})`;
      ctx.lineWidth = 2 + f * 5;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }

    // Scarf ribbon
    const [chx, chy] = toS(pose[2], pose[3]);
    const [scx, scy] = toS(pose[22], pose[23]);
    ctx.strokeStyle = "#5ec79d";
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(chx, chy); ctx.lineTo(scx, scy); ctx.stroke();

    // Limbs
    const bones = [
      [0, 1, 10, "#3c99b8"], [1, 2, 5, "#66cae6"],
      [1, 3, 7, "#316e87"], [3, 4, 6, "#52b2cf"],
      [1, 5, 7, "#3c99b8"], [5, 6, 6, "#88e0f6"],
      [0, 7, 8, "#316e87"], [7, 8, 7, "#52b2cf"],
      [0, 9, 8, "#3c99b8"], [9, 10, 7, "#88e0f6"],
    ];
    for (let i = 0; i < bones.length; i++) {
      const [a, b, lw, col] = bones[i];
      const [ax, ay] = toS(pose[a * 2], pose[a * 2 + 1]);
      const [bx, by] = toS(pose[b * 2], pose[b * 2 + 1]);
      ctx.strokeStyle = "rgba(5, 10, 18, 0.78)";
      ctx.lineWidth = lw + 4;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    }

    // Head visor + joint rivets
    const [hx, hy] = toS(pose[4], pose[5]);
    ctx.beginPath(); ctx.arc(hx, hy, 18, 0, Math.PI * 2);
    ctx.fillStyle = "#122436"; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = active === 4 ? "#5ec79d" : "#66cae6"; ctx.stroke();
    ctx.beginPath(); ctx.roundRect(hx + 2, hy - 5, 13, 7, 3);
    ctx.fillStyle = "#baf4ff"; ctx.fill();

    for (let j = 0; j < 11; j++) {
      if (j === 2) continue;
      const [jx, jy] = toS(pose[j * 2], pose[j * 2 + 1]);
      ctx.beginPath(); ctx.arc(jx, jy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#e4f9ff"; ctx.fill();
    }

    // State badge under floor
    ctx.font = "700 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#5ec79d";
    ctx.fillText(`STATE: ${MLABELS[active].toUpperCase()}`, 32, floorY + 42);
    ctx.fillStyle = "#8ea7b8";
    ctx.fillText(`PREV: ${MLABELS[prev].toUpperCase()}  ·  PROG: ${Math.round(t[TEL.MPROG] * 100)}%`, 32, floorY + 60);

    // Right side: Live Motion State Graph
    const gx = W * 0.56;
    const gw = W * 0.40;
    const gy = 34;
    const gh = H - 68;
    ctx.fillStyle = "rgba(6, 10, 16, 0.72)";
    ctx.strokeStyle = "rgba(170, 218, 236, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(gx, gy, gw, gh, 12); ctx.fill(); ctx.stroke();

    ctx.font = "600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#7693a6";
    ctx.fillText("MOTION STATE GRAPH · CROSSFADE WEIGHTS", gx + 14, gy + 22);

    const nodes = [
      [gx + gw * 0.24, gy + gh * 0.28],
      [gx + gw * 0.74, gy + gh * 0.28],
      [gx + gw * 0.74, gy + gh * 0.58],
      [gx + gw * 0.24, gy + gh * 0.72],
      [gx + gw * 0.49, gy + gh * 0.86],
    ];
    const edges = [[0, 1], [1, 2], [0, 3], [1, 3], [2, 3], [1, 4], [2, 4], [0, 2]];
    for (let e = 0; e < edges.length; e++) {
      const [u, v] = edges[e];
      const hot = (u === prev && v === active) || (v === prev && u === active);
      ctx.strokeStyle = hot ? "#5ec79d" : "rgba(82, 178, 207, 0.24)";
      ctx.lineWidth = hot ? 2.6 : 1.2;
      ctx.beginPath(); ctx.moveTo(nodes[u][0], nodes[u][1]); ctx.lineTo(nodes[v][0], nodes[v][1]); ctx.stroke();
    }

    for (let i = 0; i < 5; i++) {
      const [nx, ny] = nodes[i];
      const w = wt[i];
      const isAct = i === active;
      const bw = 96;
      const bh = 42;
      ctx.fillStyle = isAct ? "rgba(32, 86, 102, 0.88)" : "rgba(14, 22, 34, 0.92)";
      ctx.strokeStyle = isAct ? "#5ec79d" : (w > 0.02 ? "#52b2cf" : "rgba(170,218,236,0.22)");
      ctx.lineWidth = isAct ? 2 : 1;
      ctx.beginPath(); ctx.roundRect(nx - bw * 0.5, ny - bh * 0.5, bw, bh, 9); ctx.fill(); ctx.stroke();

      ctx.fillStyle = isAct ? "#eafff7" : "#c6dde8";
      ctx.font = "700 11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(MLABELS[i], nx - bw * 0.5 + 10, ny - 2);
      ctx.fillStyle = isAct ? "#7de3bf" : "#8ea7b8";
      ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(w.toFixed(2), nx + bw * 0.5 - 32, ny - 2);

      // Weight bar inside node
      ctx.fillStyle = "rgba(5, 9, 14, 0.85)";
      ctx.fillRect(nx - bw * 0.5 + 10, ny + 8, bw - 20, 5);
      ctx.fillStyle = isAct ? "#5ec79d" : "#52b2cf";
      ctx.fillRect(nx - bw * 0.5 + 10, ny + 8, (bw - 20) * Math.min(1, w), 5);
    }
  }

  function renderGS() {
    const t = tel();
    if (gsOffCtx && ctx.drawImage) {
      const rgba = new Uint8ClampedArray(memory.buffer, wasm.get_gs_rgba_ptr(), GW * GH * 4);
      if (!gsImg) gsImg = gsOffCtx.createImageData(GW, GH);
      gsImg.data.set(rgba);
      gsOffCtx.putImageData(gsImg, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(gsOff, 0, 0, W, H);
    }

    // Subtle Dark Aero frame vignette + preset HUD
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.34, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(4, 7, 12, 0.55)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "rgba(6, 10, 16, 0.68)";
    ctx.beginPath(); ctx.roundRect(14, 14, 286, 26, 7); ctx.fill();
    ctx.strokeStyle = "rgba(82, 178, 207, 0.3)";
    ctx.stroke();
    ctx.fillStyle = "#cdeef8";
    ctx.fillText(`GRAY-SCOTT  ${GS_LABELS[Math.round(t[TEL.GS_PRESET])].toUpperCase()}  F=${t[TEL.GS_F].toFixed(4)}  k=${t[TEL.GS_K].toFixed(4)}`, 24, 31);

    if (hoverX >= 0 && hoverY >= 0) {
      const rPx = t[TEL.GS_BRAD] * H;
      ctx.beginPath();
      ctx.arc(hoverX, hoverY, rPx, 0, Math.PI * 2);
      ctx.strokeStyle = t[TEL.GS_ERASE] > 0.5 ? "rgba(217, 108, 123, 0.85)" : "rgba(140, 232, 250, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function render() {
    if (!wasm || !ctx) return;
    drawBackdrop();
    const m = wasm.get_mode();
    if (m === 0) renderCloth();
    else if (m === 1) renderMotion();
    else renderGS();
  }

  function pointerToCanvas(e) {
    const r = stage.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function handlePointer(e) {
    if (!wasm) return;
    const [px, py] = pointerToCanvas(e);
    hoverX = px;
    hoverY = py;
    const m = wasm.get_mode();
    if (m === 0) {
      const scale = Math.min(W, H) * 0.48;
      const sx = (px - W * 0.5) / scale;
      const sy = (H * 0.48 - py) / scale;
      const t = tel();
      wasm.cloth_set_sphere(sx, sy, 0.24, t[TEL.CSR]);
    } else if (m === 2) {
      const t = tel();
      wasm.gs_brush(px / W, py / H, t[TEL.GS_BRAD], e.shiftKey ? 1 : Math.round(t[TEL.GS_ERASE]));
    }
  }

  function bindEvents() {
    window.addEventListener("resize", resize);
    document.querySelectorAll(".tab[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => api.navigate(Number(btn.dataset.mode)));
    });
    $("btn-run").addEventListener("click", () => {
      wasm.set_running(tel()[TEL.RUN] > 0.5 ? 0 : 1);
      syncDom();
    });
    $("btn-mcp").addEventListener("click", () => {
      mcpVisible = !mcpVisible;
      const out = $("mcp-out");
      out.style.display = mcpVisible ? "block" : "none";
      if (mcpVisible) out.textContent = JSON.stringify(mcpTools(), null, 2);
    });
    $("btn-reset").addEventListener("click", () => {
      wasm.init_studio(30001);
      syncDom();
    });

    // Mode 0
    document.querySelectorAll("[data-crender]").forEach((b) => {
      b.addEventListener("click", () => { wasm.cloth_set_param(6, Number(b.dataset.crender)); syncDom(); });
    });
    document.querySelectorAll("[data-cpin]").forEach((b) => {
      b.addEventListener("click", () => { wasm.cloth_set_param(3, Number(b.dataset.cpin)); syncDom(); });
    });
    $("cloth-wind").addEventListener("input", (e) => { wasm.cloth_set_param(0, Number(e.target.value)); syncDom(); });
    $("cloth-comp").addEventListener("input", (e) => { wasm.cloth_set_param(1, Number(e.target.value)); syncDom(); });
    $("cloth-grav").addEventListener("input", (e) => { wasm.cloth_set_param(2, Number(e.target.value)); syncDom(); });
    $("cloth-yaw").addEventListener("input", (e) => { wasm.cloth_set_param(4, Number(e.target.value)); syncDom(); });
    $("cloth-auto").addEventListener("click", () => { wasm.cloth_set_param(5, tel()[TEL.CAUTO] > 0.5 ? 0 : 1); syncDom(); });
    $("cloth-drop").addEventListener("click", () => { wasm.cloth_set_param(7, 1); syncDom(); });

    // Mode 1
    $("m-grounded").addEventListener("click", () => { wasm.motion_set_bool(0, tel()[TEL.MGROUND] > 0.5 ? 0 : 1); syncDom(); });
    $("m-sprint").addEventListener("click", () => { wasm.motion_set_bool(1, tel()[TEL.MSPRINT] > 0.5 ? 0 : 1); syncDom(); });
    $("m-speed").addEventListener("input", (e) => { wasm.motion_set_num(0, Number(e.target.value)); syncDom(); });
    $("m-blend").addEventListener("input", (e) => { wasm.motion_set_num(1, Number(e.target.value)); syncDom(); });
    $("m-trig-jump").addEventListener("click", () => { wasm.motion_trigger(0); syncDom(); });
    $("m-trig-dash").addEventListener("click", () => { wasm.motion_trigger(1); syncDom(); });

    // Mode 2
    document.querySelectorAll("[data-gsp]").forEach((b) => {
      b.addEventListener("click", () => { wasm.gs_set_preset(Number(b.dataset.gsp)); syncDom(); });
    });
    $("gs-feed").addEventListener("input", (e) => { wasm.gs_set_param(0, Number(e.target.value)); syncDom(); });
    $("gs-kill").addEventListener("input", (e) => { wasm.gs_set_param(1, Number(e.target.value)); syncDom(); });
    $("gs-brad").addEventListener("input", (e) => { wasm.gs_set_param(2, Number(e.target.value)); syncDom(); });
    $("gs-steps").addEventListener("input", (e) => { wasm.gs_set_param(3, Number(e.target.value)); syncDom(); });
    $("gs-mode-brush").addEventListener("click", () => { wasm.gs_set_param(4, tel()[TEL.GS_ERASE] > 0.5 ? 0 : 1); syncDom(); });
    $("gs-reseed").addEventListener("click", () => { wasm.gs_set_param(5, 1); syncDom(); });

    stage.addEventListener("pointerdown", (e) => {
      dragging = true;
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
      handlePointer(e);
      syncDom();
    });
    stage.addEventListener("pointermove", (e) => {
      const [px, py] = pointerToCanvas(e);
      hoverX = px;
      hoverY = py;
      if (dragging) handlePointer(e);
    });
    stage.addEventListener("pointerup", (e) => {
      dragging = false;
      try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
    });
    stage.addEventListener("pointerleave", () => { hoverX = -1; hoverY = -1; });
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
      const resp = await fetch("xpbd_motion_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      wasmBytes = bytes.byteLength;
      const mod = await WebAssembly.compile(bytes);
      importCount = WebAssembly.Module.imports(mod).length;
      exportCount = WebAssembly.Module.exports(mod).length;
      const inst = await WebAssembly.instantiate(mod, {});
      wasm = inst.exports;
      memory = wasm.memory;
      wasm.init_studio(30001);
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

  boot();
})();
