(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["combined", "ocean", "clouds", "arch"];
  const MODE_LABELS = ["Twilight Abyss", "Ocean FFT Field", "Volumetric Clouds", "Sculptural Arch"];
  const PARAM_IDS = {
    wind: 0, wind_speed: 0,
    swell: 1,
    cloud: 2, cloud_cov: 2, coverage: 2,
    ray: 3, godray: 3, godray_scatter: 3, scatter: 3,
    subdiv: 4, mesh_subdiv: 4,
    yaw: 5,
    pitch: 6,
    sun_el: 7, sun_elev: 7,
    sun_az: 8, sun_azim: 8,
    hg: 9, hg_g: 9, anisotropy: 9,
  };
  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    WIND: 4, SWELL: 5, CLOUD: 6, RAY: 7, SUBDIV: 8,
    YAW: 9, PITCH: 10, SUN_EL: 11, SUN_AZ: 12, HG_G: 13,
    WAVE_RMS: 14, WAVE_MAX: 15, FOAM_FRAC: 16, CLOUD_TAU: 17, SCATTER_PK: 18,
    ARCH_VERTS: 19, ARCH_TRIS: 20, ARCH_RINGS: 21, ARCH_AREA: 22,
    MCP_CMDS: 23, MCP_CODE: 24, MCP_OP: 25, CLICKS: 26,
  };

  let wasm = null;
  let memory = null;
  let wasmBytes = 0;
  let importCount = 0;
  let exportCount = 0;
  let OW = 20;
  let OH = 20;
  let CW = 28;
  let CH = 12;
  let SEGS = 8;
  let W = 960;
  let H = 600;
  let dpr = 1;
  let lastTs = 0;
  let dragging = false;
  let lastPx = 0;
  let lastPy = 0;

  function hexHash(h) {
    return "0x" + (h >>> 0).toString(16).padStart(8, "0");
  }

  function tel() {
    return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 28);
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

  const TOOLS = [
    { name: "set_param", description: "Update simulation parameter (wind, swell, cloud, ray, subdiv, yaw, pitch, sun_el, sun_az, hg)", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "set_mode", description: "Switch view mode (0..3 or combined/ocean/clouds/arch)", inputSchema: { type: "object", properties: { mode: { type: ["number", "string"] } }, required: ["mode"] } },
    { name: "step", description: "Advance simulation time by dt seconds", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
    { name: "get_state", description: "Return deterministic simulation snapshot and FNV-1a hash", inputSchema: { type: "object", properties: {} } },
    { name: "reset", description: "Reset studio state to default seed", inputSchema: { type: "object", properties: {} } },
  ];

  function buildSnapshot() {
    const t = tel();
    const mode = wasm.get_mode();
    return {
      studio: "ocean_vol_studio",
      protocolVersion: "2024-11-05",
      imports: importCount,
      exports: exportCount,
      wasmBytes,
      mode,
      modeName: MODES[mode] || "combined",
      frame: Math.round(t[TEL.FRAME]),
      running: t[TEL.RUN] > 0.5,
      time: Number(t[TEL.TIME].toFixed(3)),
      hash: hexHash(wasm.get_hash()),
      params: {
        wind: Number(t[TEL.WIND].toFixed(2)),
        swell: Number(t[TEL.SWELL].toFixed(2)),
        cloud: Number(t[TEL.CLOUD].toFixed(2)),
        ray: Number(t[TEL.RAY].toFixed(2)),
        subdiv: Math.round(t[TEL.SUBDIV]),
        yaw: Number(t[TEL.YAW].toFixed(3)),
        pitch: Number(t[TEL.PITCH].toFixed(3)),
        sunEl: Number(t[TEL.SUN_EL].toFixed(3)),
        sunAz: Number(t[TEL.SUN_AZ].toFixed(3)),
        hg: Number(t[TEL.HG_G].toFixed(2)),
      },
      metrics: {
        waveRms: Number(t[TEL.WAVE_RMS].toFixed(3)),
        waveMax: Number(t[TEL.WAVE_MAX].toFixed(3)),
        foamFrac: Number(t[TEL.FOAM_FRAC].toFixed(3)),
        cloudTau: Number(t[TEL.CLOUD_TAU].toFixed(3)),
        scatterPeak: Number(t[TEL.SCATTER_PK].toFixed(3)),
        archVerts: Math.round(t[TEL.ARCH_VERTS]),
        archTris: Math.round(t[TEL.ARCH_TRIS]),
        archRings: Math.round(t[TEL.ARCH_RINGS]),
        archArea: Number(t[TEL.ARCH_AREA].toFixed(2)),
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
    } catch (e) {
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
          serverInfo: { name: "ocean_vol_studio", version: "1.0.0", wasmCode },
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
      syncDom();
      return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()), params: buildSnapshot().params };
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
      if (a === "step") {
        const dt = Number(payload && payload.dt !== undefined ? payload.dt : payload);
        wasm.mcp_exec(4, 0, Number.isFinite(dt) && dt > 0 ? dt : 0.05);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()), frame: Math.round(tel()[TEL.FRAME]) };
      }
      if (a === "reset") {
        wasm.init_studio(32001);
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
      const tab = $(`mode-${i}`);
      if (tab && tab.setAttribute) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
    }
    const running = t[TEL.RUN] > 0.5;
    setText("btn-run", running ? "Pause" : "Resume");
    toggleClass("btn-run", "active", running);

    setText("val-wind", `${t[TEL.WIND].toFixed(1)} m/s`); setVal("ctl-wind", t[TEL.WIND]);
    setText("val-swell", `${t[TEL.SWELL].toFixed(2)} m`); setVal("ctl-swell", t[TEL.SWELL]);
    setText("val-cloud", t[TEL.CLOUD].toFixed(2)); setVal("ctl-cloud", t[TEL.CLOUD]);
    setText("val-ray", t[TEL.RAY].toFixed(2)); setVal("ctl-ray", t[TEL.RAY]);
    setText("val-subdiv", `${Math.round(t[TEL.SUBDIV])} rings`); setVal("ctl-subdiv", Math.round(t[TEL.SUBDIV]));
    setText("val-hg", t[TEL.HG_G].toFixed(2)); setVal("ctl-hg", t[TEL.HG_G]);
    setText("val-sunel", `${t[TEL.SUN_EL].toFixed(2)} rad`); setVal("ctl-sunel", t[TEL.SUN_EL]);
    setText("val-sunaz", `${t[TEL.SUN_AZ].toFixed(2)} rad`); setVal("ctl-sunaz", t[TEL.SUN_AZ]);

    setText("m0-v", `${t[TEL.WAVE_RMS].toFixed(2)} / ${t[TEL.WAVE_MAX].toFixed(2)} m`);
    setText("m1-v", `${(t[TEL.FOAM_FRAC] * 100).toFixed(1)}%`);
    setText("m2-v", `${t[TEL.CLOUD_TAU].toFixed(2)} / ${t[TEL.SCATTER_PK].toFixed(2)}`);
    setText("m3-v", `${Math.round(t[TEL.ARCH_VERTS])} / ${Math.round(t[TEL.ARCH_TRIS])}`);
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

  function drawSkyAndClouds(horizonY, mode) {
    const t = tel();
    const sunEl = t[TEL.SUN_EL];
    const sunAz = t[TEL.SUN_AZ];
    const yaw = t[TEL.YAW];
    const sunX = W * (0.5 + (sunAz - yaw * 0.45) * 0.36);
    const sunY = horizonY * (1.0 - sunEl * 1.45);

    const skyH = mode === 2 ? H : horizonY + 8;
    const grad = ctx.createLinearGradient(0, 0, 0, skyH);
    grad.addColorStop(0, "#050910");
    grad.addColorStop(0.56, "#0c1826");
    grad.addColorStop(0.86, "#173044");
    grad.addColorStop(1, "#26485d");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, skyH);

    // Twilight solar bloom
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, W * 0.46);
    sunGlow.addColorStop(0, "rgba(255, 224, 178, 0.72)");
    sunGlow.addColorStop(0.14, "rgba(182, 212, 224, 0.36)");
    sunGlow.addColorStop(0.42, "rgba(60, 153, 184, 0.16)");
    sunGlow.addColorStop(1, "rgba(10, 18, 28, 0)");
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, W, skyH);

    // Volumetric cloud field from WASM
    const clouds = new Float32Array(memory.buffer, wasm.get_cloud_ptr(), CW * CH * 3);
    const cw = W / CW;
    const ch = skyH / CH;
    for (let cy = 0; cy < CH; cy++) {
      for (let cx = 0; cx < CW; cx++) {
        const bi = (cy * CW + cx) * 3;
        const dens = clouds[bi];
        const beam = clouds[bi + 2];
        if (dens > 0.04) {
          const px = cx * cw;
          const py = cy * ch;
          const lit = Math.min(1, beam * 0.72);
          const r = Math.round(18 + lit * 165);
          const g = Math.round(32 + lit * 184);
          const b = Math.round(48 + lit * 172);
          ctx.fillStyle = `rgba(${r},${g},${b},${Math.min(0.68, dens * 0.62)})`;
          ctx.beginPath();
          ctx.ellipse(px + cw * 0.5, py + ch * 0.5, cw * 0.92, ch * 0.88, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Forward-scattered crepuscular god-rays driven by HG scatter buffer
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const raySampleRow = Math.floor(CH * 0.62);
    for (let cx = 0; cx < CW; cx += 2) {
      const bi = (raySampleRow * CW + cx) * 3;
      const beam = clouds[bi + 2];
      if (beam > 0.08) {
        const bx = ((cx + 0.5) / CW) * W;
        const dx = bx - sunX;
        const dy = horizonY - sunY;
        const alpha = Math.min(0.26, beam * 0.14);
        const rg = ctx.createLinearGradient(sunX, sunY, bx + dx * 0.35, horizonY + dy * 0.45);
        rg.addColorStop(0, `rgba(194, 232, 245, ${alpha})`);
        rg.addColorStop(0.6, `rgba(82, 178, 207, ${alpha * 0.55})`);
        rg.addColorStop(1, "rgba(60, 153, 184, 0)");
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(sunX - 5, sunY);
        ctx.lineTo(sunX + 5, sunY);
        ctx.lineTo(bx + dx * 0.35 + cw * 1.4, horizonY + dy * 0.45);
        ctx.lineTo(bx + dx * 0.35 - cw * 1.4, horizonY + dy * 0.45);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawOcean(horizonY, mode) {
    const t = tel();
    const ocean = new Float32Array(memory.buffer, wasm.get_ocean_ptr(), OW * OH * 4);
    const yaw = t[TEL.YAW];
    const pitch = t[TEL.PITCH];
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);

    if (mode !== 1) {
      const baseGrad = ctx.createLinearGradient(0, horizonY, 0, H);
      baseGrad.addColorStop(0, "#122a3a");
      baseGrad.addColorStop(0.45, "#091522");
      baseGrad.addColorStop(1, "#050910");
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, horizonY, W, H - horizonY);
    } else {
      ctx.fillStyle = "#060b12";
      ctx.fillRect(0, 0, W, H);
    }

    const proj = (gx, gz) => {
      const bi = (gz * OW + gx) * 4;
      const h = ocean[bi];
      const dx = ocean[bi + 1];
      const dz = ocean[bi + 2];
      const foam = ocean[bi + 3];
      const wx = (gx / (OW - 1) - 0.5) * 30 + dx;
      const wz = (gz / (OH - 1) - 0.5) * 24 + dz;
      const wy = h - 2.3;
      const rx = wx * cy + wz * sy;
      const rz0 = -wx * sy + wz * cy;
      const ry = wy * cp - rz0 * sp;
      const rz = wy * sp + rz0 * cp + 19.5;
      const inv = 1 / Math.max(2.0, rz);
      const scale = Math.min(W, H) * (mode === 1 ? 1.15 : 1.38);
      return {
        x: W * 0.5 + rx * inv * scale,
        y: (mode === 1 ? H * 0.56 : horizonY + (H - horizonY) * 0.14) - ry * inv * scale,
        h,
        foam,
        z: rz,
      };
    };

    const grid = [];
    for (let gz = 0; gz < OH; gz++) {
      const row = [];
      for (let gx = 0; gx < OW; gx++) row.push(proj(gx, gz));
      grid.push(row);
    }

    for (let gz = 0; gz < OH - 1; gz++) {
      for (let gx = 0; gx < OW - 1; gx++) {
        const p0 = grid[gz][gx];
        const p1 = grid[gz][gx + 1];
        const p2 = grid[gz + 1][gx + 1];
        const p3 = grid[gz + 1][gx];
        const avgH = (p0.h + p1.h + p2.h + p3.h) * 0.25;
        const avgF = (p0.foam + p1.foam + p2.foam + p3.foam) * 0.25;
        const crest = Math.max(0, Math.min(1, avgH * 0.28 + 0.42));
        const r = Math.round(6 + crest * 42 + avgF * 142);
        const g = Math.round(22 + crest * 92 + avgF * 142);
        const b = Math.round(38 + crest * 116 + avgF * 112);

        ctx.fillStyle = mode === 1 ? `rgba(${r},${g},${b},0.65)` : `rgba(${r},${g},${b},0.88)`;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.closePath();
        ctx.fill();

        if (mode === 1 || avgF > 0.16) {
          ctx.strokeStyle = avgF > 0.16
            ? `rgba(196, 240, 250, ${Math.min(0.85, avgF * 0.9)})`
            : "rgba(82, 178, 207, 0.26)";
          ctx.lineWidth = avgF > 0.24 ? 1.25 : 0.7;
          ctx.stroke();
        }
      }
    }
  }

  function drawArch(horizonY, mode) {
    const rings = wasm.get_arch_ring_count();
    const vcnt = wasm.get_arch_vert_count();
    const verts = new Float32Array(memory.buffer, wasm.get_verts_ptr(), vcnt * 4);
    const scale = Math.min(W, H) * (mode === 3 ? 0.92 : 0.76);
    const cx = W * 0.5;
    const cy = mode === 3 ? H * 0.56 : horizonY + 12;

    const pt = (r, s) => {
      const i = (r * SEGS + (s % SEGS)) * 4;
      return {
        x: cx + verts[i] * scale,
        y: cy - verts[i + 1] * scale,
        z: verts[i + 2],
        shade: verts[i + 3],
      };
    };

    const quads = [];
    for (let r = 0; r < rings - 1; r++) {
      for (let s = 0; s < SEGS; s++) {
        const a = pt(r, s);
        const b = pt(r, s + 1);
        const c = pt(r + 1, s + 1);
        const d = pt(r + 1, s);
        quads.push({
          a, b, c, d,
          depth: (a.z + b.z + c.z + d.z) * 0.25,
          shade: (a.shade + b.shade + c.shade + d.shade) * 0.25,
        });
      }
    }
    quads.sort((u, v) => v.depth - u.depth);

    for (let i = 0; i < quads.length; i++) {
      const q = quads[i];
      const sh = Math.max(0, Math.min(1.2, q.shade));
      const r = Math.round(14 + sh * 76);
      const g = Math.round(30 + sh * 116);
      const b = Math.round(44 + sh * 134);
      ctx.fillStyle = mode === 3 ? `rgba(${r},${g},${b},0.64)` : `rgba(${r},${g},${b},0.84)`;
      ctx.strokeStyle = mode === 3 ? "rgba(130, 218, 240, 0.55)" : "rgba(140, 205, 225, 0.24)";
      ctx.lineWidth = mode === 3 ? 1.0 : 0.7;
      ctx.beginPath();
      ctx.moveTo(q.a.x, q.a.y);
      ctx.lineTo(q.b.x, q.b.y);
      ctx.lineTo(q.c.x, q.c.y);
      ctx.lineTo(q.d.x, q.d.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function render() {
    if (!ctx || !wasm) return;
    const mode = wasm.get_mode();
    const horizonY = Math.round(H * 0.44);
    ctx.clearRect(0, 0, W, H);
    if (mode === 0) {
      drawSkyAndClouds(horizonY, 0);
      drawOcean(horizonY, 0);
      drawArch(horizonY, 0);
    } else if (mode === 1) {
      drawOcean(horizonY, 1);
    } else if (mode === 2) {
      drawSkyAndClouds(horizonY, 2);
    } else {
      ctx.fillStyle = "#070b12";
      ctx.fillRect(0, 0, W, H);
      drawArch(horizonY, 3);
    }

    const t = tel();
    ctx.save();
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "rgba(232, 241, 246, 0.84)";
    ctx.fillText(`MODE: ${MODE_LABELS[mode].toUpperCase()} · WIND ${t[TEL.WIND].toFixed(1)} m/s · SWELL ${t[TEL.SWELL].toFixed(2)} m`, 14, 24);
    ctx.fillStyle = "rgba(142, 167, 184, 0.78)";
    ctx.fillText(`rms=${t[TEL.WAVE_RMS].toFixed(2)}m  foam=${(t[TEL.FOAM_FRAC] * 100).toFixed(1)}%  tau=${t[TEL.CLOUD_TAU].toFixed(2)}  arch=${Math.round(t[TEL.ARCH_VERTS])}v/${Math.round(t[TEL.ARCH_TRIS])}t`, 14, H - 14);
    ctx.restore();
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    window.addEventListener("resize", resize);
    for (let i = 0; i < 4; i++) {
      $(`mode-${i}`).addEventListener("click", () => api.dispatch("mode", i));
    }
    $("btn-run").addEventListener("click", () => api.dispatch("toggle_run"));
    $("btn-step").addEventListener("click", () => api.dispatch("step", 0.12));
    $("btn-reset").addEventListener("click", () => api.dispatch("reset"));

    const bindSlider = (elId, key) => {
      $(elId).addEventListener("input", (e) => api.setParam(key, Number(e.target.value)));
    };
    bindSlider("ctl-wind", "wind");
    bindSlider("ctl-swell", "swell");
    bindSlider("ctl-cloud", "cloud");
    bindSlider("ctl-ray", "ray");
    bindSlider("ctl-subdiv", "subdiv");
    bindSlider("ctl-hg", "hg");
    bindSlider("ctl-sunel", "sun_el");
    bindSlider("ctl-sunaz", "sun_az");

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
    stage.addEventListener("wheel", (e) => {
      if (!wasm) return;
      e.preventDefault();
      wasm.set_param(1, tel()[TEL.SWELL] - e.deltaY * 0.002);
      syncDom();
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
      const resp = await fetch("ocean_vol_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      wasmBytes = bytes.byteLength;
      const mod = await WebAssembly.compile(bytes);
      importCount = WebAssembly.Module.imports(mod).length;
      exportCount = WebAssembly.Module.exports(mod).length;
      const inst = await WebAssembly.instantiate(mod, {});
      wasm = inst.exports;
      memory = wasm.memory;
      wasm.init_studio(32001);
      OW = wasm.get_ocean_w();
      OH = wasm.get_ocean_h();
      CW = wasm.get_cloud_w();
      CH = wasm.get_cloud_h();
      SEGS = wasm.get_arch_seg_count();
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
