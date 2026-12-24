(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const ctx = stage.getContext("2d");
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const ROUTES = ["overview", "controls", "inspector"];
  const ROUTE_LABELS = ["Overview", "Controls", "Inspector"];
  const ROLES = ["unknown", "tab", "button", "toggle", "slider", "textbox"];
  const CMD_NAMES = ["snapshot", "click", "type", "set_value", "navigate", "assert_state", "reset"];
  const STATUS_NAMES = ["OK", "ERR_NOT_FOUND", "ERR_ASSERT_FAIL", "ERR_BAD_CMD", "ERR_BAD_ROLE"];
  const LABELS = [
    "",
    "Overview",
    "Controls",
    "Inspector",
    "Toggle Run",
    "Live Stream",
    "Guard Mode",
    "Signal Gain",
    "Poll Rate Hz",
    "Threshold",
    "Agent Prompt",
    "Pulse Sample",
    "BBox Overlay",
    "Verify Hash",
    "Reset Studio",
  ];

  const FLAG_VISIBLE = 1;
  const FLAG_FOCUSED = 4;
  const FLAG_ACTIVE = 8;

  const TEL = {
    ROUTE: 0,
    FOCUS: 1,
    FRAME: 2,
    ELEM_COUNT: 3,
    VISIBLE: 4,
    CLICKS: 5,
    TRACE_LEN: 6,
    PASS: 7,
    FAIL: 8,
    GAIN: 9,
    RATE: 10,
    THRESH: 11,
    STREAM: 12,
    GUARD: 13,
    OVERLAY: 14,
    RUNNING: 15,
    TEXT_LEN: 16,
    ENERGY: 17,
    LATENCY_MS: 18,
    LAST_STATUS: 19,
  };

  let wasm = null;
  let memory = null;
  let elemCount = 14;
  let elemStride = 12;
  let traceStride = 8;
  let waveLen = 64;
  let wasmBytes = 0;
  let importCount = 0;
  let exportCount = 0;

  let W = 960;
  let H = 600;
  let dpr = 1;
  let showOverlay = true;
  let dragSliderId = 0;
  let lastTs = 0;
  let replaying = false;
  let mcpVisible = false;
  let recordedOps = [];

  function setStatus(msg, isErr) {
    const el = $("status-line");
    el.textContent = msg;
    el.className = isErr ? "err" : "ok";
  }

  function hexHash(h) {
    return "0x" + (h >>> 0).toString(16).padStart(8, "0");
  }

  function parseTargetId(target) {
    if (typeof target === "number" && Number.isFinite(target)) return target | 0;
    const s = String(target || "").trim().toLowerCase();
    if (s === "route") return 0;
    if (s === "hash") return 100;
    if (s === "focus") return 101;
    const m = s.match(/^@?e(\d+)$/);
    if (m) return Number(m[1]);
    for (let i = 1; i <= elemCount; i++) {
      if (LABELS[i].toLowerCase() === s) return i;
    }
    return -1;
  }

  function parseRoute(route) {
    if (typeof route === "number" && Number.isFinite(route)) {
      return Math.max(0, Math.min(2, route | 0));
    }
    const s = String(route || "").trim().toLowerCase();
    const idx = ROUTES.indexOf(s);
    if (idx >= 0) return idx;
    if (s === "@e1" || s === "e1") return 0;
    if (s === "@e2" || s === "e2") return 1;
    if (s === "@e3" || s === "e3") return 2;
    const n = Number(s);
    if (Number.isFinite(n)) return Math.max(0, Math.min(2, n | 0));
    return -1;
  }

  function readText() {
    const ptr = wasm.get_text_ptr();
    const len = wasm.get_text_len();
    return decoder.decode(new Uint8Array(memory.buffer, ptr, len));
  }

  function readElements() {
    const ptr = wasm.get_elem_ptr();
    const u32 = new Uint32Array(memory.buffer, ptr, elemCount * elemStride);
    const f32 = new Float32Array(memory.buffer, ptr, elemCount * elemStride);
    const out = [];
    for (let i = 0; i < elemCount; i++) {
      const b = i * elemStride;
      const id = u32[b + 0];
      const roleCode = u32[b + 1];
      const routeCode = u32[b + 2];
      const flags = u32[b + 10];
      const labelCode = u32[b + 11];
      const el = {
        ref: `@e${id}`,
        id,
        role: ROLES[roleCode] || "unknown",
        route: routeCode === 99 ? "global" : (ROUTES[routeCode] || "unknown"),
        label: LABELS[labelCode] || `elem-${id}`,
        bounds: {
          x: Number(f32[b + 3].toFixed(3)),
          y: Number(f32[b + 4].toFixed(3)),
          w: Number(f32[b + 5].toFixed(3)),
          h: Number(f32[b + 6].toFixed(3)),
        },
        value: roleCode === 5 ? readText() : Number(f32[b + 7].toFixed(2)),
        min: Number(f32[b + 8].toFixed(2)),
        max: Number(f32[b + 9].toFixed(2)),
        visible: (flags & FLAG_VISIBLE) !== 0,
        focused: (flags & FLAG_FOCUSED) !== 0,
        active: (flags & FLAG_ACTIVE) !== 0,
      };
      out.push(el);
    }
    return out;
  }

  function readTel() {
    return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 24);
  }

  function readWave() {
    return new Float32Array(memory.buffer, wasm.get_wave_ptr(), waveLen);
  }

  function readTrace() {
    const len = wasm.get_trace_len();
    const head = wasm.get_trace_head();
    const ptr = wasm.get_trace_ptr();
    const cap = 32;
    const u32 = new Uint32Array(memory.buffer, ptr, cap * traceStride);
    const f32 = new Float32Array(memory.buffer, ptr, cap * traceStride);
    const rows = [];
    const start = (head - len + cap) % cap;
    for (let i = 0; i < len; i++) {
      const slot = (start + i) % cap;
      const b = slot * traceStride;
      const opCode = u32[b + 1];
      const stCode = u32[b + 5];
      rows.push({
        seq: u32[b + 0],
        cmd: CMD_NAMES[opCode] || `op_${opCode}`,
        target: u32[b + 2] > 0 && u32[b + 2] <= elemCount ? `@e${u32[b + 2]}` : (u32[b + 2] === 100 ? "hash" : (u32[b + 2] === 101 ? "focus" : "route")),
        arg: Number(f32[b + 3].toFixed(2)),
        route: ROUTES[u32[b + 4]] || String(u32[b + 4]),
        status: STATUS_NAMES[stCode] || `ERR_${stCode}`,
        ok: stCode === 0,
        hash: hexHash(u32[b + 6]),
        aux: u32[b + 7],
      });
    }
    return rows;
  }

  function buildSnapshot() {
    const tel = readTel();
    const route = wasm.get_route();
    const focus = wasm.get_focus();
    const hash = hexHash(wasm.get_hash());
    const elements = readElements();
    return {
      version: "1.0",
      app: "agent_driver_studio",
      route: ROUTES[route],
      focus: focus > 0 ? `@e${focus}` : null,
      hash,
      frame: Math.round(tel[TEL.FRAME]),
      running: tel[TEL.RUNNING] > 0.5,
      text: readText(),
      metrics: {
        visible: Math.round(tel[TEL.VISIBLE]),
        total: elemCount,
        clicks: Math.round(tel[TEL.CLICKS]),
        traceLen: Math.round(tel[TEL.TRACE_LEN]),
        assertPass: Math.round(tel[TEL.PASS]),
        assertFail: Math.round(tel[TEL.FAIL]),
        latencyMs: Number(tel[TEL.LATENCY_MS].toFixed(2)),
      },
      elements,
    };
  }

  function formatCompact(snap) {
    const s = snap || buildSnapshot();
    const lines = [
      `APP ${s.app} route=${s.route} focus=${s.focus || "none"} hash=${s.hash} run=${s.running ? 1 : 0}`,
    ];
    for (const el of s.elements) {
      if (!el.visible) continue;
      const fl = `${el.focused ? " [FOCUS]" : ""}${el.active ? " [ON]" : ""}`;
      const val = typeof el.value === "string" ? `"${el.value}"` : el.value;
      lines.push(`${el.ref} ${el.role} "${el.label}" val=${val}${fl}`);
    }
    return lines.join("\n");
  }

  function mcpTools() {
    return {
      protocolVersion: "2025-03-26",
      server: "bloodmagic-agent-driver",
      app: "agent_driver_studio",
      tools: [
        { name: "bloodmagic_snapshot", description: "Return compact semantic @e* element tree and FNV-1a state hash", inputSchema: { type: "object", properties: {} } },
        { name: "bloodmagic_click", description: "Click an element by @eN ref or label", inputSchema: { type: "object", properties: { target: { type: "string" } }, required: ["target"] } },
        { name: "bloodmagic_type", description: "Type text into a textbox (@e10)", inputSchema: { type: "object", properties: { target: { type: "string" }, text: { type: "string" } }, required: ["target", "text"] } },
        { name: "bloodmagic_set_value", description: "Set slider or toggle value", inputSchema: { type: "object", properties: { target: { type: "string" }, value: { type: "number" } }, required: ["target", "value"] } },
        { name: "bloodmagic_navigate", description: "Navigate to overview, controls, or inspector", inputSchema: { type: "object", properties: { route: { type: "string", enum: ROUTES } }, required: ["route"] } },
        { name: "bloodmagic_assert_state", description: "Assert route, focus, hash, or element value", inputSchema: { type: "object", properties: { target: { type: "string" }, expected: {} }, required: ["target", "expected"] } },
        { name: "bloodmagic_trace", description: "Read recorded WASM driver trace ring buffer", inputSchema: { type: "object", properties: {} } },
      ],
    };
  }

  function recordOp(cmdObj) {
    if (replaying) return;
    recordedOps.push(cmdObj);
    if (recordedOps.length > 32) recordedOps.shift();
  }

  const api = {
    version: "1.0",
    app: "agent_driver_studio",
    snapshot() {
      wasm.cmd_snapshot();
      const s = buildSnapshot();
      syncDom();
      return s;
    },
    compact() {
      return formatCompact(buildSnapshot());
    },
    query(sel) {
      const id = parseTargetId(sel);
      const els = readElements();
      if (id >= 1 && id <= elemCount) return els[id - 1] || null;
      const s = String(sel || "").trim().toLowerCase();
      return els.find((e) => e.label.toLowerCase().includes(s) || e.role === s) || null;
    },
    click(target) {
      const id = parseTargetId(target);
      const st = wasm.cmd_click(id > 0 ? id : 0);
      if (id === 12 && st === 0) {
        const el12 = readElements()[11];
        showOverlay = el12.value > 0.5;
      }
      recordOp({ cmd: "click", target: id > 0 ? `@e${id}` : String(target) });
      syncDom();
      return { ok: st === 0, status: STATUS_NAMES[st] || st, hash: hexHash(wasm.get_hash()), route: ROUTES[wasm.get_route()] };
    },
    type(target, text) {
      const id = parseTargetId(target);
      const bytes = encoder.encode(String(text || "")).slice(0, 63);
      const bufPtr = wasm.get_cmd_buf_ptr();
      new Uint8Array(memory.buffer, bufPtr, 64).set(bytes);
      const st = wasm.cmd_type_from_buf(id > 0 ? id : 0, bytes.length);
      if (st === 0) $("text-e10").value = readText();
      recordOp({ cmd: "type", target: id > 0 ? `@e${id}` : String(target), text: String(text || "") });
      syncDom();
      return { ok: st === 0, status: STATUS_NAMES[st] || st, text: readText(), hash: hexHash(wasm.get_hash()) };
    },
    setValue(target, val) {
      const id = parseTargetId(target);
      const num = Number(val);
      const st = wasm.cmd_set_value(id > 0 ? id : 0, Number.isFinite(num) ? num : 0);
      if (id === 12 && st === 0) {
        const el12 = readElements()[11];
        showOverlay = el12.value > 0.5;
      }
      recordOp({ cmd: "set_value", target: id > 0 ? `@e${id}` : String(target), value: Number.isFinite(num) ? num : 0 });
      syncDom();
      return { ok: st === 0, status: STATUS_NAMES[st] || st, value: id >= 1 && id <= elemCount ? readElements()[id - 1].value : null, hash: hexHash(wasm.get_hash()) };
    },
    navigate(route) {
      const r = parseRoute(route);
      if (r < 0) return { ok: false, status: "ERR_BAD_ROUTE", route: ROUTES[wasm.get_route()] };
      const st = wasm.cmd_navigate(r);
      recordOp({ cmd: "navigate", route: ROUTES[r] });
      syncDom();
      return { ok: st === 0, status: STATUS_NAMES[st] || st, route: ROUTES[wasm.get_route()], hash: hexHash(wasm.get_hash()) };
    },
    assertState(sel, expected) {
      const id = parseTargetId(sel);
      let expNum = 0;
      let exact = 0;
      if (id === 0) {
        const r = parseRoute(expected);
        expNum = r >= 0 ? r : -1;
        exact = r >= 0 ? r : 99;
      } else if (id === 100) {
        const parsed = typeof expected === "string" ? parseInt(expected, expected.startsWith("0x") ? 16 : 10) : Number(expected);
        exact = parsed >>> 0;
      } else if (id === 101) {
        const f = parseTargetId(expected);
        expNum = f;
        exact = f > 0 ? f : 0;
      } else if (typeof expected === "boolean") {
        expNum = expected ? 1 : 0;
      } else {
        expNum = Number(expected);
      }
      const st = wasm.cmd_assert_state(id >= 0 ? id : 999, Number.isFinite(expNum) ? expNum : 0, exact >>> 0);
      recordOp({ cmd: "assert_state", target: sel, expected });
      syncDom();
      return { ok: st === 0, status: STATUS_NAMES[st] || st, hash: hexHash(wasm.get_hash()), route: ROUTES[wasm.get_route()] };
    },
    reset() {
      const st = wasm.cmd_reset();
      showOverlay = true;
      $("text-e10").value = readText();
      recordOp({ cmd: "reset" });
      syncDom();
      return { ok: st === 0, status: STATUS_NAMES[st] || st, hash: hexHash(wasm.get_hash()) };
    },
    exec(cmd) {
      const c = typeof cmd === "string" ? JSON.parse(cmd) : cmd;
      if (!c || typeof c !== "object") return { ok: false, status: "ERR_BAD_CMD" };
      const op = String(c.cmd || c.op || "").toLowerCase();
      if (op === "snapshot") return api.snapshot();
      if (op === "click") return api.click(c.target);
      if (op === "type") return api.type(c.target, c.text ?? c.value ?? "");
      if (op === "set_value" || op === "setvalue") return api.setValue(c.target, c.value ?? c.val);
      if (op === "navigate" || op === "nav") return api.navigate(c.route ?? c.target ?? c.value);
      if (op === "assert_state" || op === "assert") return api.assertState(c.target ?? c.sel, c.expected ?? c.value);
      if (op === "reset") return api.reset();
      const st = wasm.cmd_dispatch(99, 0, 0, 0);
      syncDom();
      return { ok: false, status: STATUS_NAMES[st] || "ERR_BAD_CMD" };
    },
    trace() {
      return readTrace();
    },
    mcpTools,
  };

  window.__bloodmagic = api;

  function syncDom() {
    if (!wasm) return;
    const snap = buildSnapshot();
    const r = wasm.get_route();
    $("b-hash").textContent = snap.hash;
    $("m-hash").textContent = snap.hash;
    $("m-trace").textContent = `${snap.metrics.traceLen} / 32`;
    $("m-assert").textContent = `${snap.metrics.assertPass} pass / ${snap.metrics.assertFail} fail`;
    $("m-lat").textContent = `${snap.metrics.latencyMs.toFixed(2)} ms`;
    $("st-route").textContent = ROUTE_LABELS[r];
    $("st-focus").textContent = snap.focus || "none";
    $("st-vis").textContent = String(snap.metrics.visible);
    $("snap-count").textContent = `${snap.metrics.visible} visible`;
    $("text-len-label").textContent = `${snap.text.length} / 63 B`;
    $("snapshot-out").textContent = formatCompact(snap);

    document.querySelectorAll(".tab[data-route]").forEach((btn) => {
      const active = Number(btn.dataset.route) === r;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    $("btn-overlay").classList.toggle("active", showOverlay);
    $("btn-overlay").textContent = showOverlay ? "@e* Overlay ON" : "@e* Overlay OFF";

    const rows = readTrace();
    const traceEl = $("trace-list");
    traceEl.innerHTML = "";
    const recent = rows.slice(-16).reverse();
    for (const row of recent) {
      const div = document.createElement("div");
      div.className = "trace-row";
      div.innerHTML = `<span class="seq">#${row.seq}</span><span class="op">${row.cmd}</span><span>${row.target}</span><span>${row.route} · ${row.arg}</span><span class="${row.ok ? "ok" : "err"}">${row.ok ? "OK" : "ERR"}</span>`;
      traceEl.appendChild(div);
    }
  }

  function resize() {
    const rect = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(320, Math.round(rect.width));
    H = Math.max(220, Math.round(rect.height));
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function roundRect(x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawGlassBox(x, y, w, h, active, focused) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    if (active) {
      grad.addColorStop(0, "rgba(82, 178, 207, 0.28)");
      grad.addColorStop(1, "rgba(28, 72, 92, 0.34)");
    } else {
      grad.addColorStop(0, "rgba(24, 34, 52, 0.78)");
      grad.addColorStop(1, "rgba(11, 16, 26, 0.88)");
    }
    roundRect(x, y, w, h, 9);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = focused ? 2 : 1;
    ctx.strokeStyle = focused ? "#6dd0ec" : (active ? "rgba(82,178,207,0.55)" : "rgba(168,214,232,0.16)");
    ctx.stroke();

    // 1px refractive top bevel highlight
    ctx.beginPath();
    ctx.moveTo(x + 9, y + 1);
    ctx.lineTo(x + w - 9, y + 1);
    ctx.strokeStyle = "rgba(210, 240, 252, 0.16)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function render() {
    if (!wasm) return;
    const tel = readTel();
    const els = readElements();
    const route = wasm.get_route();
    const wave = readWave();

    // Smoked abyssal backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0c1320");
    bg.addColorStop(0.55, "#070b12");
    bg.addColorStop(1, "#05080d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle deep-sea refractive grid
    ctx.strokeStyle = "rgba(82, 178, 207, 0.05)";
    ctx.lineWidth = 1;
    for (let gx = 40; gx < W; gx += 48) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, H);
      ctx.stroke();
    }
    for (let gy = 40; gy < H; gy += 48) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(W, gy);
      ctx.stroke();
    }

    // Header bar indicator badge on right
    const badgeX = W * 0.77;
    const badgeY = H * 0.05;
    const badgeW = W * 0.19;
    const badgeH = H * 0.085;
    drawGlassBox(badgeX, badgeY, badgeW, badgeH, tel[TEL.RUNNING] > 0.5, false);
    ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = tel[TEL.RUNNING] > 0.5 ? "#5ec79d" : "#d99b52";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tel[TEL.RUNNING] > 0.5 ? "WASM LIVE" : "PAUSED", badgeX + badgeW * 0.5, badgeY + badgeH * 0.5);

    // Main content surface card
    const cx = W * 0.04;
    const cy = H * 0.175;
    const cw = W * 0.92;
    const ch = H * 0.535;
    if (route === 0) {
      drawGlassBox(cx, cy, cw, ch, false, false);
      ctx.textAlign = "left";
      ctx.font = "700 13px ui-sans-serif, system-ui, sans-serif";
      ctx.fillStyle = "#e8f1f6";
      ctx.fillText("Overview · Live Signal Telemetry", cx + 18, cy + 24);
      ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = "#8ca4b5";
      ctx.fillText(`energy=${tel[TEL.ENERGY].toFixed(3)}  gain=${Math.round(tel[TEL.GAIN])}  rate=${Math.round(tel[TEL.RATE])}Hz  thresh=${Math.round(tel[TEL.THRESH])}`, cx + 18, cy + 46);

      // Waveform chart driven by WASM OFF_WAVE
      const px = cx + 18;
      const py = cy + 68;
      const pw = cw - 36;
      const ph = ch - 92;
      roundRect(px, py, pw, ph, 7);
      ctx.fillStyle = "rgba(4, 7, 12, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(168,214,232,0.12)";
      ctx.stroke();

      // Threshold horizontal dashed line
      const thY = py + ph * (1 - tel[TEL.THRESH] / 100);
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "rgba(217, 155, 82, 0.65)";
      ctx.beginPath();
      ctx.moveTo(px + 2, thY);
      ctx.lineTo(px + pw - 2, thY);
      ctx.stroke();
      ctx.restore();

      // Signal curve
      ctx.beginPath();
      for (let i = 0; i < waveLen; i++) {
        const vx = px + (i / (waveLen - 1)) * pw;
        const vy = py + ph * (1 - wave[i]);
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.strokeStyle = "#52b2cf";
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Area glow fill
      ctx.lineTo(px + pw, py + ph);
      ctx.lineTo(px, py + ph);
      ctx.closePath();
      const fg = ctx.createLinearGradient(0, py, 0, py + ph);
      fg.addColorStop(0, "rgba(82, 178, 207, 0.25)");
      fg.addColorStop(1, "rgba(82, 178, 207, 0.0)");
      ctx.fillStyle = fg;
      ctx.fill();
    } else if (route === 1) {
      // Controls page subtitle
      ctx.textAlign = "left";
      ctx.font = "700 13px ui-sans-serif, system-ui, sans-serif";
      ctx.fillStyle = "#e8f1f6";
      ctx.fillText("Controls · Semantic Sliders & Text Input", W * 0.04, H * 0.195);

      // Live readout card on right of sliders
      const rx = W * 0.64;
      const ry = H * 0.24;
      const rw = W * 0.32;
      const rh = H * 0.43;
      drawGlassBox(rx, ry, rw, rh, false, false);
      ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = "#587082";
      ctx.fillText("LIVE DRIVER STATE", rx + 14, ry + 22);
      ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = "#52b2cf";
      ctx.fillText(`Gain:   ${Math.round(tel[TEL.GAIN])}%`, rx + 14, ry + 54);
      ctx.fillText(`Rate:   ${Math.round(tel[TEL.RATE])} Hz`, rx + 14, ry + 80);
      ctx.fillText(`Thresh: ${Math.round(tel[TEL.THRESH])}%`, rx + 14, ry + 106);
      ctx.fillStyle = "#5ec79d";
      ctx.fillText(`Prompt: "${readText().slice(0, 14)}"`, rx + 14, ry + 138);
      ctx.fillStyle = "#8ca4b5";
      ctx.fillText(`Hash: ${hexHash(wasm.get_hash())}`, rx + 14, ry + 168);
    } else {
      // Inspector page: semantic element matrix + hash
      drawGlassBox(cx, cy, cw, ch, false, false);
      ctx.textAlign = "left";
      ctx.font = "700 13px ui-sans-serif, system-ui, sans-serif";
      ctx.fillStyle = "#e8f1f6";
      ctx.fillText(`Inspector · Semantic Matrix (${hexHash(wasm.get_hash())})`, cx + 18, cy + 24);
      ctx.font = "600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = "#587082";
      ctx.fillText("REF   ROLE     ROUTE      LABEL            VALUE", cx + 18, cy + 48);
      const stepY = Math.min(20, (ch - 68) / Math.max(1, els.length));
      for (let i = 0; i < els.length; i++) {
        const e = els[i];
        const y = cy + 66 + i * stepY;
        ctx.fillStyle = e.focused ? "#6dd0ec" : (e.visible ? "#c8e3ed" : "#4b6070");
        const valStr = typeof e.value === "string" ? `"${e.value.slice(0, 12)}"` : String(e.value);
        const line = `${e.ref.padEnd(5)} ${e.role.padEnd(8)} ${e.route.padEnd(10)} ${e.label.padEnd(16)} ${valStr}`;
        ctx.fillText(line, cx + 18, y);
      }
    }

    // Draw all visible semantic elements
    for (const el of els) {
      if (!el.visible) continue;
      const x = el.bounds.x * W;
      const y = el.bounds.y * H;
      const w = el.bounds.w * W;
      const h = el.bounds.h * H;
      drawGlassBox(x, y, w, h, el.active, el.focused);

      if (el.role === "slider") {
        const norm = (Number(el.value) - el.min) / Math.max(1e-5, el.max - el.min);
        ctx.textAlign = "left";
        ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = "#c8e3ed";
        ctx.fillText(`${el.label}`, x + 12, y + h * 0.34);
        ctx.textAlign = "right";
        ctx.fillStyle = "#52b2cf";
        ctx.fillText(`${Math.round(el.value)}`, x + w - 12, y + h * 0.34);

        const tx = x + 12;
        const ty = y + h * 0.68;
        const tw = w - 24;
        ctx.fillStyle = "rgba(6, 10, 16, 0.85)";
        roundRect(tx, ty - 4, tw, 8, 4);
        ctx.fill();
        ctx.fillStyle = "#3c99b8";
        roundRect(tx, ty - 4, Math.max(8, tw * norm), 8, 4);
        ctx.fill();
        const kx = tx + tw * norm;
        ctx.beginPath();
        ctx.arc(kx, ty, 7, 0, Math.PI * 2);
        ctx.fillStyle = "#e8f6fb";
        ctx.fill();
        ctx.strokeStyle = "#3c99b8";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (el.role === "textbox") {
        ctx.textAlign = "left";
        ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = "#6e8899";
        ctx.fillText(`${el.label}`, x + 12, y + 16);
        ctx.font = "600 13px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = "#e8f6fb";
        ctx.fillText(`> ${readText()}_`, x + 12, y + h * 0.64);
      } else if (el.role === "toggle") {
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font = "600 12px ui-sans-serif, system-ui, sans-serif";
        ctx.fillStyle = el.active ? "#e8f6fb" : "#8ca4b5";
        ctx.fillText(el.label, x + 14, y + h * 0.5);
        const pillW = 38;
        const pillH = 20;
        const px = x + w - pillW - 12;
        const py = y + (h - pillH) * 0.5;
        roundRect(px, py, pillW, pillH, 10);
        ctx.fillStyle = el.active ? "#3c99b8" : "rgba(30, 42, 58, 0.9)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(el.active ? px + pillW - 10 : px + 10, py + 10, 7, 0, Math.PI * 2);
        ctx.fillStyle = "#e8f6fb";
        ctx.fill();
      } else {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "600 12px ui-sans-serif, system-ui, sans-serif";
        ctx.fillStyle = el.active ? "#f0fbff" : "#b8d0de";
        ctx.fillText(el.label, x + w * 0.5, y + h * 0.5);
      }

      // Live @e* bounding-box overlay
      if (showOverlay) {
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = el.focused ? "#5ec79d" : "rgba(82, 178, 207, 0.72)";
        ctx.lineWidth = el.focused ? 1.8 : 1;
        ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        ctx.restore();

        const chip = el.ref;
        ctx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, monospace";
        const cw2 = Math.max(26, ctx.measureText(chip).width + 8);
        roundRect(x + 4, y - 9, cw2, 16, 4);
        ctx.fillStyle = el.focused ? "#5ec79d" : "#3c99b8";
        ctx.fill();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#061018";
        ctx.fillText(chip, x + 4 + cw2 * 0.5, y - 1);
      }
    }
  }

  function canvasCoords(e) {
    const r = stage.getBoundingClientRect();
    return {
      nx: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      ny: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    };
  }

  function applySliderPointer(id, nx) {
    const el = readElements()[id - 1];
    if (!el || el.role !== "slider") return;
    const t = Math.max(0, Math.min(1, (nx - el.bounds.x - 0.012) / Math.max(0.05, el.bounds.w - 0.024)));
    const val = el.min + t * (el.max - el.min);
    api.setValue(id, Math.round(val));
  }

  function runNdjson() {
    const raw = $("ndjson-in").value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    let okCount = 0;
    let errCount = 0;
    let lastMsg = "";
    for (const line of raw) {
      try {
        const res = api.exec(line);
        if (res && res.ok === false) {
          errCount++;
          lastMsg = `FAIL ${line} -> ${res.status}`;
        } else {
          okCount++;
          lastMsg = `OK (${okCount}/${raw.length})`;
        }
      } catch (err) {
        errCount++;
        lastMsg = `Parse error: ${err.message}`;
      }
    }
    setStatus(`NDJSON: ${okCount} ok, ${errCount} err · ${lastMsg}`, errCount > 0);
  }

  async function runTour() {
    setStatus("Running automated 3-page tour...", false);
    const seq = [
      { cmd: "navigate", route: "overview" },
      { cmd: "click", target: "@e5" },
      { cmd: "click", target: "@e5" },
      { cmd: "navigate", route: "controls" },
      { cmd: "set_value", target: "@e7", value: 88 },
      { cmd: "set_value", target: "@e8", value: 96 },
      { cmd: "type", target: "@e10", text: "tour-pass" },
      { cmd: "click", target: "@e11" },
      { cmd: "navigate", route: "inspector" },
      { cmd: "click", target: "@e13" },
      { cmd: "assert_state", target: "route", expected: "inspector" },
    ];
    for (const step of seq) {
      api.exec(step);
      await new Promise((r) => setTimeout(r, 170));
    }
    setStatus(`Tour complete · route=${ROUTES[wasm.get_route()]} hash=${hexHash(wasm.get_hash())}`, false);
  }

  async function replayTrace() {
    if (!recordedOps.length) {
      setStatus("No recorded driver commands to replay yet.", true);
      return;
    }
    const copy = recordedOps.slice();
    replaying = true;
    wasm.cmd_reset();
    showOverlay = true;
    $("text-e10").value = readText();
    syncDom();
    setStatus(`Replaying ${copy.length} recorded ops...`, false);
    for (const op of copy) {
      api.exec(op);
      await new Promise((r) => setTimeout(r, 150));
    }
    replaying = false;
    setStatus(`Replayed ${copy.length} ops · hash=${hexHash(wasm.get_hash())}`, false);
  }

  function toggleMcp(forceShow) {
    mcpVisible = typeof forceShow === "boolean" ? forceShow : !mcpVisible;
    const out = $("mcp-out");
    out.style.display = mcpVisible ? "block" : "none";
    if (mcpVisible) {
      out.textContent = JSON.stringify(mcpTools(), null, 2);
      setStatus("Exported MCP tools schema (7 tools).", false);
    }
  }

  function bindEvents() {
    window.addEventListener("resize", resize);

    document.querySelectorAll(".tab[data-route]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const res = api.navigate(Number(btn.dataset.route));
        setStatus(`navigate(${res.route}) -> ${res.status}`, !res.ok);
      });
    });

    $("btn-overlay").addEventListener("click", () => {
      showOverlay = !showOverlay;
      wasm.cmd_set_value(12, showOverlay ? 1 : 0);
      syncDom();
      setStatus(`@e* bounding-box overlay ${showOverlay ? "enabled" : "disabled"}`, false);
    });
    $("btn-tour").addEventListener("click", runTour);
    $("btn-click-e3").addEventListener("click", () => {
      const res = api.click("@e3");
      setStatus(`click("@e3") -> ${res.status} (route=${res.route})`, !res.ok);
    });
    $("btn-assert").addEventListener("click", () => {
      const curRoute = ROUTES[wasm.get_route()];
      const res = api.assertState("route", curRoute);
      setStatus(`assertState("route", "${curRoute}") -> ${res.status}`, !res.ok);
    });
    $("btn-mcp").addEventListener("click", () => toggleMcp(true));
    $("btn-show-mcp").addEventListener("click", () => toggleMcp());
    $("btn-reset").addEventListener("click", () => {
      const res = api.reset();
      setStatus(`reset() -> ${res.status} hash=${res.hash}`, !res.ok);
    });
    $("btn-send-text").addEventListener("click", () => {
      const res = api.type("@e10", $("text-e10").value);
      setStatus(`type("@e10", "${res.text}") -> ${res.status}`, !res.ok);
    });
    $("btn-run-ndjson").addEventListener("click", runNdjson);
    $("btn-replay").addEventListener("click", replayTrace);

    stage.addEventListener("pointerdown", (e) => {
      if (!wasm) return;
      const { nx, ny } = canvasCoords(e);
      const hit = wasm.hit_test(nx, ny);
      if (hit > 0) {
        const el = readElements()[hit - 1];
        if (el.role === "slider") {
          dragSliderId = hit;
          stage.setPointerCapture(e.pointerId);
          applySliderPointer(hit, nx);
          setStatus(`setValue("${el.ref}", ${readElements()[hit - 1].value})`, false);
        } else if (el.role === "textbox") {
          wasm.set_focus(hit);
          $("text-e10").focus();
          syncDom();
        } else {
          const res = api.click(hit);
          setStatus(`click("${el.ref}") -> ${res.status}`, !res.ok);
        }
      }
    });
    stage.addEventListener("pointermove", (e) => {
      if (!dragSliderId || !wasm) return;
      const { nx } = canvasCoords(e);
      applySliderPointer(dragSliderId, nx);
    });
    stage.addEventListener("pointerup", (e) => {
      if (dragSliderId) {
        dragSliderId = 0;
        try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
      }
    });
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.08, Math.max(0.004, (ts - lastTs) / 1000)) : 1 / 60;
    lastTs = ts;
    if (wasm) {
      wasm.step_studio(dt);
      render();
      if ((Math.round(readTel()[TEL.FRAME]) % 20) === 0) {
        $("b-hash").textContent = hexHash(wasm.get_hash());
        $("m-hash").textContent = hexHash(wasm.get_hash());
      }
    }
    requestAnimationFrame(frame);
  }

  async function boot() {
    resize();
    bindEvents();
    try {
      const resp = await fetch("agent_driver_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      wasmBytes = bytes.byteLength;
      const mod = await WebAssembly.compile(bytes);
      importCount = WebAssembly.Module.imports(mod).length;
      exportCount = WebAssembly.Module.exports(mod).length;
      const inst = await WebAssembly.instantiate(mod, {});
      wasm = inst.exports;
      memory = wasm.memory;
      elemCount = wasm.get_elem_count();
      elemStride = wasm.get_elem_stride();
      traceStride = wasm.get_trace_stride();
      waveLen = wasm.get_wave_len();

      wasm.init_studio(28001);
      $("b-imports").textContent = String(importCount);
      $("b-bytes").textContent = `${(wasmBytes / 1024).toFixed(1)} KB`;
      $("b-exports").textContent = String(exportCount);
      $("text-e10").value = readText();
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
