(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["csg", "nav", "svg", "lut"];
  const MODE_LABELS = ["CSG Booleans", "NavMesh A* + Funnel", "SVG Path Flattener", "3D LUT + CDL"];
  const CSG_OPS = ["Union", "Subtract", "Intersect"];
  const CSG_SHAPES = ["Box", "Octahedron"];
  const SVG_NAMES = ["Aero Shield", "S-Wave Ribbon", "Curved Star Emblem", "Figure-8 Lissajous"];
  const SVG_D = [
    "M 0,-0.82 Q 0.56,-0.78 0.72,-0.42 C 0.76,0.14 0.42,0.56 0,0.86 C -0.42,0.56 -0.76,0.14 -0.72,-0.42 Q -0.56,-0.78 0,-0.82 Z",
    "M -0.88,0 C -0.48,-0.86 -0.10,0.86 0.28,-0.18 C 0.54,-0.78 0.78,0.54 0.88,0.12 L 0.88,0.34 C 0.58,0.84 0.20,-0.58 -0.18,0.46 C -0.46,0.90 -0.72,-0.48 -0.88,0 Z",
    "M 0,-0.86 Q 0.16,-0.24 0.82,-0.26 Q 0.26,0.12 0.52,0.76 Q 0,0.34 -0.52,0.76 Q -0.26,0.12 -0.82,-0.26 Q -0.16,-0.24 0,-0.86 Z",
    "M 0,0 C 0.42,-0.76 0.92,-0.42 0.88,0 C 0.84,0.42 0.42,0.76 0,0 C -0.42,-0.76 -0.92,-0.42 -0.88,0 C -0.84,0.42 -0.42,0.76 0,0 Z",
  ];
  const LUT_NAMES = ["DarkAeroAbyssal", "TealAmber", "NoirMono", "Identity"];

  const PARAM_IDS = {
    csg_op: 0, op: 0,
    csg_shape: 1, shape: 1,
    csg_bx: 2, bx: 2,
    csg_by: 3, by: 3,
    csg_bz: 4, bz: 4,
    csg_asize: 5, asize: 5,
    csg_bsize: 6, bsize: 6,
    svg_preset: 7,
    svg_tol: 8, tol: 8,
    svg_rot: 9, rot: 9,
    svg_scale: 10, scale: 10,
    svg_tx: 11, tx: 11,
    svg_ty: 12, ty: 12,
    lut_preset: 13,
    slope: 14, cdl_slope: 14,
    offset: 15, cdl_offset: 15,
    power: 16, cdl_power: 16,
    sat: 17, cdl_sat: 17,
    probe_r: 18, pr: 18,
    probe_g: 19, pg: 19,
    probe_b: 20, pb: 20,
  };

  const TEL = {
    MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
    CSG_OP: 4, CSG_SHAPE: 5, CSG_BX: 6, CSG_BY: 7, CSG_BZ: 8, CSG_ASIZE: 9, CSG_BSIZE: 10,
    CSG_VOL: 11, CSG_VOL_A: 12, CSG_VOL_B: 13, CSG_TRIS: 14, CSG_CX: 15, CSG_CY: 16, CSG_CZ: 17, CSG_OVL: 18,
    NAV_RAW_LEN: 19, NAV_FUN_LEN: 20, NAV_EXPLORED: 21, NAV_BLOCKED: 22, NAV_RAW_DIST: 23, NAV_FUN_DIST: 24,
    NAV_SX: 25, NAV_SY: 26, NAV_GX: 27, NAV_GY: 28,
    SVG_PRESET: 29, SVG_TOL: 30, SVG_ROT: 31, SVG_SCALE: 32, SVG_TX: 33, SVG_TY: 34,
    SVG_CNT: 35, SVG_SEGS: 36, SVG_MINX: 37, SVG_MINY: 38, SVG_MAXX: 39, SVG_MAXY: 40, SVG_PERIM: 41,
    LUT_PRESET: 42, CDL_SLOPE: 43, CDL_OFFSET: 44, CDL_POWER: 45, CDL_SAT: 46,
    LUT_LUMA: 47, LUT_SHIFT: 48, LUT_CLIP_HI: 49, LUT_CLIP_LO: 50,
    PROBE_R: 51, PROBE_G: 52, PROBE_B: 53, OUT_R: 54, OUT_G: 55, OUT_B: 56,
    MCP_CMDS: 57, MCP_CODE: 58, MCP_OP: 59, CLICKS: 60,
  };

  let wasm = null;
  let memory = null;
  let wasmBytes = 0;
  let importCount = 0;
  let exportCount = 0;
  let NW = 12;
  let NH = 12;
  let LUT_N = 16;
  let W = 960;
  let H = 600;
  let dpr = 1;
  let lastTs = 0;
  let navRect = { x: 0, y: 0, s: 1 };

  function hexHash(h) {
    return "0x" + (h >>> 0).toString(16).padStart(8, "0");
  }
  function tel() {
    return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 64);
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
  function rgbCss(r, g, b) {
    return `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
  }

  function readNavPoints(ptr, len) {
    if (!len) return [];
    const buf = new Float32Array(memory.buffer, ptr, len * 2);
    const out = [];
    for (let i = 0; i < len; i++) {
      out.push([Number(buf[i * 2].toFixed(2)), Number(buf[i * 2 + 1].toFixed(2))]);
    }
    return out;
  }

  function readSvgPoints() {
    const n = wasm.get_svg_pt_count();
    if (!n) return [];
    const buf = new Float32Array(memory.buffer, wasm.get_svg_pts_ptr(), n * 2);
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push([Number(buf[i * 2].toFixed(3)), Number(buf[i * 2 + 1].toFixed(3))]);
    }
    return out;
  }

  function readLutSwatches(ptr) {
    const buf = new Float32Array(memory.buffer, ptr, LUT_N * 3);
    const out = [];
    for (let i = 0; i < LUT_N; i++) {
      const o = i * 3;
      out.push([Number(buf[o].toFixed(3)), Number(buf[o + 1].toFixed(3)), Number(buf[o + 2].toFixed(3))]);
    }
    return out;
  }

  const TOOLS = [
    { name: "set_param", description: "Update param (csg_op, csg_shape, csg_bx/by/bz, csg_asize/bsize, svg_preset, svg_tol, svg_rot, svg_scale, svg_tx/ty, lut_preset, slope, offset, power, sat, probe_r/g/b)", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "set_mode", description: "Switch mode (0..3 or csg/nav/svg/lut)", inputSchema: { type: "object", properties: { mode: { type: ["number", "string"] } }, required: ["mode"] } },
    { name: "toggle_cell", description: "Toggle a 12x12 NavMesh obstacle cell (gx, gy) and re-run A* + Simple Stupid Funnel", inputSchema: { type: "object", properties: { gx: { type: "number" }, gy: { type: "number" } }, required: ["gx", "gy"] } },
    { name: "step", description: "Advance studio clock by dt seconds", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
    { name: "get_state", description: "Return deterministic snapshot of CSG, NavMesh, SVG, 3D LUT, and FNV-1a hash", inputSchema: { type: "object", properties: {} } },
    { name: "reset", description: "Reset studio to default seed", inputSchema: { type: "object", properties: {} } },
  ];

  function buildSnapshot() {
    const t = tel();
    const mode = wasm.get_mode();
    const csgBuf = new Float32Array(memory.buffer, wasm.get_csg_ptr(), 32);
    return {
      studio: "csg_nav_studio",
      protocolVersion: "2024-11-05",
      imports: importCount,
      exports: exportCount,
      wasmBytes,
      mode,
      modeName: MODES[mode] || "csg",
      frame: Math.round(t[TEL.FRAME]),
      running: t[TEL.RUN] > 0.5,
      time: Number(t[TEL.TIME].toFixed(3)),
      hash: hexHash(wasm.get_hash()),
      csg: {
        op: CSG_OPS[Math.round(t[TEL.CSG_OP])] || "Subtract",
        shape: CSG_SHAPES[Math.round(t[TEL.CSG_SHAPE])] || "Octahedron",
        volume: Number(t[TEL.CSG_VOL].toFixed(3)),
        volumeA: Number(t[TEL.CSG_VOL_A].toFixed(3)),
        volumeB: Number(t[TEL.CSG_VOL_B].toFixed(3)),
        triCount: Math.round(t[TEL.CSG_TRIS]),
        centroid: [Number(t[TEL.CSG_CX].toFixed(3)), Number(t[TEL.CSG_CY].toFixed(3)), Number(t[TEL.CSG_CZ].toFixed(3))],
        hasOverlap: t[TEL.CSG_OVL] > 0.5,
        overlapBbox: t[TEL.CSG_OVL] > 0.5
          ? [csgBuf[12], csgBuf[13], csgBuf[14], csgBuf[15], csgBuf[16], csgBuf[17]].map((v) => Number(v.toFixed(3)))
          : null,
      },
      nav: {
        width: NW,
        height: NH,
        blocked: Math.round(t[TEL.NAV_BLOCKED]),
        explored: Math.round(t[TEL.NAV_EXPLORED]),
        rawLen: Math.round(t[TEL.NAV_RAW_LEN]),
        funnelLen: Math.round(t[TEL.NAV_FUN_LEN]),
        rawDist: Number(t[TEL.NAV_RAW_DIST].toFixed(3)),
        funnelDist: Number(t[TEL.NAV_FUN_DIST].toFixed(3)),
        waypoints: readNavPoints(wasm.get_nav_funnel_ptr(), wasm.get_nav_funnel_len()),
      },
      svg: {
        preset: SVG_NAMES[Math.round(t[TEL.SVG_PRESET])] || "Aero Shield",
        tol: Number(t[TEL.SVG_TOL].toFixed(3)),
        vertCount: Math.round(t[TEL.SVG_CNT]),
        segments: Math.round(t[TEL.SVG_SEGS]),
        perimeter: Number(t[TEL.SVG_PERIM].toFixed(3)),
        bbox: [t[TEL.SVG_MINX], t[TEL.SVG_MINY], t[TEL.SVG_MAXX], t[TEL.SVG_MAXY]].map((v) => Number(v.toFixed(3))),
        verticesSample: readSvgPoints().slice(0, 6),
      },
      lut: {
        preset: LUT_NAMES[Math.round(t[TEL.LUT_PRESET])] || "DarkAeroAbyssal",
        slope: Number(t[TEL.CDL_SLOPE].toFixed(2)),
        offset: Number(t[TEL.CDL_OFFSET].toFixed(2)),
        power: Number(t[TEL.CDL_POWER].toFixed(2)),
        sat: Number(t[TEL.CDL_SAT].toFixed(2)),
        avgLuma: Number(t[TEL.LUT_LUMA].toFixed(3)),
        meanShift: Number(t[TEL.LUT_SHIFT].toFixed(3)),
        clipHi: Math.round(t[TEL.LUT_CLIP_HI]),
        clipLo: Math.round(t[TEL.LUT_CLIP_LO]),
        probeIn: [t[TEL.PROBE_R], t[TEL.PROBE_G], t[TEL.PROBE_B]].map((v) => Number(v.toFixed(3))),
        probeOut: [t[TEL.OUT_R], t[TEL.OUT_G], t[TEL.OUT_B]].map((v) => Number(v.toFixed(3))),
        srcSample: readLutSwatches(wasm.get_lut_src_ptr()).slice(0, 4),
        dstSample: readLutSwatches(wasm.get_lut_dst_ptr()).slice(0, 4),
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
      const code = wasm.mcp_parse_buf(writeMcpBuf(raw));
      syncDom();
      return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error", wasmCode: code } };
    }
    const id = req && req.id !== undefined ? req.id : null;
    const method = req && typeof req.method === "string" ? req.method : "";
    const wasmCode = wasm.mcp_parse_buf(writeMcpBuf(raw));

    if (method === "initialize") {
      wasm.mcp_exec(1, 0, 0);
      syncDom();
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "csg_nav_studio", version: "1.0.0", wasmCode },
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
        if (m < 0) return { jsonrpc: "2.0", id, error: { code: -32602, message: "Invalid mode", wasmCode: 400 } };
        const c = wasm.mcp_exec(7, m, 0);
        syncDom();
        return { jsonrpc: "2.0", id, result: { wasmCode: c, snapshot: buildSnapshot() } };
      }
      if (name === "toggle_cell") {
        const gx = Math.max(0, Math.min(NW - 1, Number(args.gx) | 0));
        const gy = Math.max(0, Math.min(NH - 1, Number(args.gy) | 0));
        const c = wasm.mcp_exec(8, gx, gy);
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
    snapshot() {
      return wasm ? buildSnapshot() : null;
    },
    listTools() {
      return TOOLS.slice();
    },
    setParam(key, value) {
      if (!wasm) return { ok: false, status: "ERR_NOT_READY" };
      const pid = resolveParamId(key);
      if (pid < 0) return { ok: false, status: "ERR_UNKNOWN_PARAM", key };
      const num = Number(value);
      if (!Number.isFinite(num)) return { ok: false, status: "ERR_INVALID_VALUE", key };
      wasm.set_param(pid, num);
      syncDom();
      return { ok: true, status: "OK", id: pid, value: num, hash: hexHash(wasm.get_hash()) };
    },
    dispatch(action, payload) {
      if (!wasm) return { ok: false, status: "ERR_NOT_READY" };
      const a = String(action || "").trim().toLowerCase();
      if (a === "mode" || a === "set_mode") {
        const m = resolveMode(payload);
        if (m < 0) return { ok: false, status: "ERR_INVALID_MODE" };
        wasm.set_mode(m);
        syncDom();
        return { ok: true, status: "OK", mode: m, modeName: MODES[m], hash: hexHash(wasm.get_hash()) };
      }
      if (a === "toggle_run") {
        wasm.set_running(tel()[TEL.RUN] > 0.5 ? 0 : 1);
        syncDom();
        return { ok: true, status: "OK", running: tel()[TEL.RUN] > 0.5 };
      }
      if (a === "toggle_cell" && payload) {
        wasm.nav_toggle_cell(Number(payload.gx) | 0, Number(payload.gy) | 0);
        syncDom();
        return { ok: true, status: "OK", rawLen: wasm.get_nav_raw_len(), funnelLen: wasm.get_nav_funnel_len(), hash: hexHash(wasm.get_hash()) };
      }
      if (a === "nav_clear") {
        wasm.nav_clear();
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "nav_reset_walls") {
        wasm.nav_reset_walls();
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "csg_op") {
        wasm.csg_set_op(Number(payload) | 0);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "csg_shape") {
        wasm.csg_set_shape(Number(payload) | 0);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "svg_preset") {
        wasm.svg_set_preset(Number(payload) | 0);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "lut_preset") {
        wasm.lut_set_preset(Number(payload) | 0);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
      }
      if (a === "step") {
        const dt = Number(payload && payload.dt !== undefined ? payload.dt : payload);
        wasm.mcp_exec(4, 0, Number.isFinite(dt) && dt > 0 ? dt : 0.05);
        syncDom();
        return { ok: true, status: "OK", frame: Math.round(tel()[TEL.FRAME]), hash: hexHash(wasm.get_hash()) };
      }
      if (a === "reset") {
        wasm.init_studio(34001);
        syncDom();
        return { ok: true, status: "OK", hash: hexHash(wasm.get_hash()) };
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
  if (typeof module !== "undefined" && module.exports) module.exports = { api, attachWasm };

  function attachWasm(bytes) {
    wasmBytes = bytes.byteLength;
    const mod = new WebAssembly.Module(bytes);
    importCount = WebAssembly.Module.imports(mod).length;
    exportCount = WebAssembly.Module.exports(mod).length;
    const inst = new WebAssembly.Instance(mod, {});
    wasm = inst.exports;
    memory = wasm.memory;
    wasm.init_studio(34001);
    NW = wasm.get_nav_width();
    NH = wasm.get_nav_height();
    LUT_N = wasm.get_lut_count();
    return api;
  }

  function syncDom() {
    if (!wasm || typeof document === "undefined") return;
    const t = tel();
    const mode = wasm.get_mode();
    setText("b-hash", hexHash(wasm.get_hash()));
    setText("mode-badge", MODE_LABELS[mode] || MODE_LABELS[0]);
    setText("grp-label", MODE_LABELS[mode] || MODE_LABELS[0]);
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      toggleClass(`grp-${i}`, "active", i === mode);
      const tab = $(`mode-${i}`);
      if (tab && tab.setAttribute) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
    }
    const hints = [
      "Toggle Union / Subtract / Intersect or adjust Solid B offsets",
      "Click any interior 12×12 cell to toggle obstacles and recompute A* + Funnel",
      "Slide Flatness Tolerance to watch adaptive De Casteljau vertex count adapt",
      "Compare 3D LUT trilinear interpolation + ASC CDL across 16 swatches & live probe",
    ];
    setText("stage-hint", hints[mode] || hints[0]);
    const running = t[TEL.RUN] > 0.5;
    setText("btn-run", running ? "Pause" : "Resume");
    toggleClass("btn-run", "active", running);

    const op = Math.round(t[TEL.CSG_OP]) % 3;
    const shp = Math.round(t[TEL.CSG_SHAPE]) % 2;
    setText("val-csg-op", CSG_OPS[op]);
    setText("val-csg-shape", CSG_SHAPES[shp]);
    for (let i = 0; i < 3; i++) toggleClass(`btn-csg-${i}`, "active", i === op);
    for (let i = 0; i < 2; i++) toggleClass(`btn-shp-${i}`, "active", i === shp);
    setText("val-bx", t[TEL.CSG_BX].toFixed(2)); setVal("ctl-bx", t[TEL.CSG_BX]);
    setText("val-by", t[TEL.CSG_BY].toFixed(2)); setVal("ctl-by", t[TEL.CSG_BY]);
    setText("val-bz", t[TEL.CSG_BZ].toFixed(2)); setVal("ctl-bz", t[TEL.CSG_BZ]);
    setText("val-asize", t[TEL.CSG_ASIZE].toFixed(2)); setVal("ctl-asize", t[TEL.CSG_ASIZE]);
    setText("val-bsize", t[TEL.CSG_BSIZE].toFixed(2)); setVal("ctl-bsize", t[TEL.CSG_BSIZE]);

    setText("val-nav-obs", `${Math.round(t[TEL.NAV_BLOCKED])} blocked`);
    const wp = readNavPoints(wasm.get_nav_funnel_ptr(), wasm.get_nav_funnel_len());
    setText(
      "nav-summary",
      `Raw A*: ${Math.round(t[TEL.NAV_RAW_LEN])} cells (${t[TEL.NAV_RAW_DIST].toFixed(2)} u)\n` +
      `Funnel: ${Math.round(t[TEL.NAV_FUN_LEN])} pts (${t[TEL.NAV_FUN_DIST].toFixed(2)} u)\n` +
      `Saved:  ${Math.max(0, t[TEL.NAV_RAW_DIST] - t[TEL.NAV_FUN_DIST]).toFixed(2)} u · Explored ${Math.round(t[TEL.NAV_EXPLORED])}\n` +
      `First:  ${wp.slice(0, 4).map((p) => `(${p[0]},${p[1]})`).join(" -> ")}`
    );

    const sp = Math.round(t[TEL.SVG_PRESET]) % 4;
    setText("val-svg-preset", SVG_NAMES[sp]); setVal("ctl-svg-preset", sp);
    setText("val-svg-tol", t[TEL.SVG_TOL].toFixed(3)); setVal("ctl-svg-tol", t[TEL.SVG_TOL]);
    setText("val-svg-rot", t[TEL.SVG_ROT].toFixed(2)); setVal("ctl-svg-rot", t[TEL.SVG_ROT]);
    setText("val-svg-scale", t[TEL.SVG_SCALE].toFixed(2)); setVal("ctl-svg-scale", t[TEL.SVG_SCALE]);
    setText("val-svg-tx", t[TEL.SVG_TX].toFixed(2)); setVal("ctl-svg-tx", t[TEL.SVG_TX]);
    setText("val-svg-ty", t[TEL.SVG_TY].toFixed(2)); setVal("ctl-svg-ty", t[TEL.SVG_TY]);
    setText("svg-path-d", SVG_D[sp]);

    const lp = Math.round(t[TEL.LUT_PRESET]) % 4;
    setText("val-lut-preset", LUT_NAMES[lp]); setVal("ctl-lut-preset", lp);
    setText("val-slope", t[TEL.CDL_SLOPE].toFixed(2)); setVal("ctl-slope", t[TEL.CDL_SLOPE]);
    setText("val-offset", t[TEL.CDL_OFFSET].toFixed(2)); setVal("ctl-offset", t[TEL.CDL_OFFSET]);
    setText("val-power", t[TEL.CDL_POWER].toFixed(2)); setVal("ctl-power", t[TEL.CDL_POWER]);
    setText("val-sat", t[TEL.CDL_SAT].toFixed(2)); setVal("ctl-sat", t[TEL.CDL_SAT]);
    setText("val-pr", t[TEL.PROBE_R].toFixed(2)); setVal("ctl-pr", t[TEL.PROBE_R]);
    setText("val-pg", t[TEL.PROBE_G].toFixed(2)); setVal("ctl-pg", t[TEL.PROBE_G]);
    setText("val-pb", t[TEL.PROBE_B].toFixed(2)); setVal("ctl-pb", t[TEL.PROBE_B]);

    if (mode === 0) {
      setText("mk-0", "CSG Volume"); setText("mv-0", `${t[TEL.CSG_VOL].toFixed(3)} u³`);
      setText("mk-1", "Triangles"); setText("mv-1", `${Math.round(t[TEL.CSG_TRIS])}`);
      setText("mk-2", "Centroid"); setText("mv-2", `${t[TEL.CSG_CX].toFixed(2)}, ${t[TEL.CSG_CY].toFixed(2)}, ${t[TEL.CSG_CZ].toFixed(2)}`);
      setText("mk-3", "Overlap"); setText("mv-3", t[TEL.CSG_OVL] > 0.5 ? "YES" : "NONE");
    } else if (mode === 1) {
      setText("mk-0", "Raw A* Dist"); setText("mv-0", `${t[TEL.NAV_RAW_DIST].toFixed(2)} u`);
      setText("mk-1", "Funnel Dist"); setText("mv-1", `${t[TEL.NAV_FUN_DIST].toFixed(2)} u`);
      setText("mk-2", "Waypoints"); setText("mv-2", `${Math.round(t[TEL.NAV_FUN_LEN])} / ${Math.round(t[TEL.NAV_RAW_LEN])}`);
      setText("mk-3", "Explored"); setText("mv-3", `${Math.round(t[TEL.NAV_EXPLORED])} cells`);
    } else if (mode === 2) {
      setText("mk-0", "Flattened Verts"); setText("mv-0", `${Math.round(t[TEL.SVG_CNT])}`);
      setText("mk-1", "Segments"); setText("mv-1", `${Math.round(t[TEL.SVG_SEGS])}`);
      setText("mk-2", "Perimeter"); setText("mv-2", `${t[TEL.SVG_PERIM].toFixed(3)}`);
      setText("mk-3", "BBox Span"); setText("mv-3", `${(t[TEL.SVG_MAXX] - t[TEL.SVG_MINX]).toFixed(2)} × ${(t[TEL.SVG_MAXY] - t[TEL.SVG_MINY]).toFixed(2)}`);
    } else {
      setText("mk-0", "Mean Luma"); setText("mv-0", t[TEL.LUT_LUMA].toFixed(3));
      setText("mk-1", "Mean ΔRGB"); setText("mv-1", t[TEL.LUT_SHIFT].toFixed(3));
      setText("mk-2", "Clip Hi / Lo"); setText("mv-2", `${Math.round(t[TEL.LUT_CLIP_HI])} / ${Math.round(t[TEL.LUT_CLIP_LO])}`);
      setText("mk-3", "Probe Out"); setText("mv-3", `${t[TEL.OUT_R].toFixed(2)}, ${t[TEL.OUT_G].toFixed(2)}, ${t[TEL.OUT_B].toFixed(2)}`);
    }
  }

  function resize() {
    if (!stage || typeof window === "undefined") return;
    const rect = stage.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(320, Math.floor(rect.width));
    H = Math.max(240, Math.floor(rect.height));
    stage.width = Math.floor(W * dpr);
    stage.height = Math.floor(H * dpr);
  }

  function drawBg() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0b1220");
    g.addColorStop(1, "#06090f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.05)";
    ctx.lineWidth = 1;
    for (let x = 40; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 40; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  }

  function projIso(x, y, z, yaw) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const rx = x * cy - z * sy;
    const rz = x * sy + z * cy;
    const s = Math.min(W, H) * 0.20;
    return [W * 0.5 + rx * s, H * 0.50 - y * s + rz * s * 0.42];
  }

  function drawBoxWire(x0, y0, z0, x1, y1, z1, yaw, stroke, fill, dash) {
    const c = [
      projIso(x0, y0, z0, yaw), projIso(x1, y0, z0, yaw), projIso(x1, y1, z0, yaw), projIso(x0, y1, z0, yaw),
      projIso(x0, y0, z1, yaw), projIso(x1, y0, z1, yaw), projIso(x1, y1, z1, yaw), projIso(x0, y1, z1, yaw),
    ];
    const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
    ctx.save();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(c[0][0], c[0][1]); ctx.lineTo(c[1][0], c[1][1]); ctx.lineTo(c[2][0], c[2][1]); ctx.lineTo(c[3][0], c[3][1]);
      ctx.closePath(); ctx.fill();
    }
    if (dash) ctx.setLineDash(dash);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const [a, b] of edges) { ctx.moveTo(c[a][0], c[a][1]); ctx.lineTo(c[b][0], c[b][1]); }
    ctx.stroke();
    ctx.restore();
  }

  function drawOctWire(bx, by, bz, s, yaw, stroke) {
    const r = s * 1.45;
    const v = [
      projIso(bx + r, by, bz, yaw), projIso(bx - r, by, bz, yaw),
      projIso(bx, by + r, bz, yaw), projIso(bx, by - r, bz, yaw),
      projIso(bx, by, bz + r, yaw), projIso(bx, by, bz - r, yaw),
    ];
    const e = [[0,2],[0,3],[0,4],[0,5],[1,2],[1,3],[1,4],[1,5],[2,4],[4,3],[3,5],[5,2]];
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (const [a, b] of e) { ctx.moveTo(v[a][0], v[a][1]); ctx.lineTo(v[b][0], v[b][1]); }
    ctx.stroke();
    ctx.restore();
  }

  function drawCsg() {
    const t = tel();
    const b = new Float32Array(memory.buffer, wasm.get_csg_ptr(), 32);
    const yaw = 0.48 + t[TEL.TIME] * 0.25;
    const op = Math.round(t[TEL.CSG_OP]) % 3;
    const shp = Math.round(t[TEL.CSG_SHAPE]) % 2;

    drawBoxWire(b[0], b[1], b[2], b[3], b[4], b[5], yaw, "#52b2cf", "rgba(60, 153, 184, 0.08)");
    if (shp === 0) {
      drawBoxWire(b[6], b[7], b[8], b[9], b[10], b[11], yaw, "#d99b52", "rgba(217, 155, 82, 0.09)");
    } else {
      drawOctWire(b[28], b[29], b[30], b[31], yaw, "#d99b52");
    }
    if (b[18] > 0.5) {
      drawBoxWire(b[12], b[13], b[14], b[15], b[16], b[17], yaw, "#5ec79d", "rgba(94, 199, 157, 0.14)", [5, 4]);
    }
    const cp = projIso(b[19], b[20], b[21], yaw);
    ctx.fillStyle = "#5ec79d";
    ctx.beginPath(); ctx.arc(cp[0], cp[1], 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#e8f1f6"; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#e8f1f6";
    ctx.fillText(`OP: ${CSG_OPS[op]}  |  A=Box (${b[22].toFixed(2)} u³)  B=${CSG_SHAPES[shp]} (${b[23].toFixed(2)} u³)  Result=${b[24].toFixed(3)} u³  Tris=${Math.round(b[25])}`, 18, 28);
    ctx.fillStyle = "#8ea7b8";
    ctx.fillText(`Centroid: (${b[19].toFixed(3)}, ${b[20].toFixed(3)}, ${b[21].toFixed(3)})`, 18, 48);
  }

  function drawNav() {
    const t = tel();
    const pad = 42;
    const size = Math.min(W - pad * 2, H - pad * 2 - 14);
    const cell = size / NW;
    const ox = (W - size) * 0.5;
    const oy = (H - size) * 0.5 - 6;
    navRect = { x: ox, y: oy, s: cell };

    const grid = new Uint32Array(memory.buffer, wasm.get_nav_grid_ptr(), NW * NH);
    for (let y = 0; y < NH; y++) {
      for (let x = 0; x < NW; x++) {
        const blk = grid[y * NW + x] !== 0;
        const px = ox + x * cell;
        const py = oy + y * cell;
        ctx.fillStyle = blk ? "rgba(217, 108, 123, 0.34)" : "rgba(16, 26, 40, 0.72)";
        ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
        ctx.strokeStyle = blk ? "rgba(217, 108, 123, 0.65)" : "rgba(140, 205, 225, 0.14)";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 1, py + 1, cell - 2, cell - 2);
      }
    }

    const rawLen = wasm.get_nav_raw_len();
    if (rawLen > 1) {
      const rb = new Float32Array(memory.buffer, wasm.get_nav_raw_ptr(), rawLen * 2);
      ctx.save();
      ctx.strokeStyle = "rgba(82, 178, 207, 0.58)";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (let i = 0; i < rawLen; i++) {
        const px = ox + rb[i * 2] * cell;
        const py = oy + rb[i * 2 + 1] * cell;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    const funLen = wasm.get_nav_funnel_len();
    if (funLen > 1) {
      const fb = new Float32Array(memory.buffer, wasm.get_nav_funnel_ptr(), funLen * 2);
      ctx.save();
      ctx.strokeStyle = "#5ec79d";
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < funLen; i++) {
        const px = ox + fb[i * 2] * cell;
        const py = oy + fb[i * 2 + 1] * cell;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      for (let i = 0; i < funLen; i++) {
        const px = ox + fb[i * 2] * cell;
        const py = oy + fb[i * 2 + 1] * cell;
        ctx.fillStyle = i === 0 ? "#52b2cf" : i === funLen - 1 ? "#d99b52" : "#5ec79d";
        ctx.beginPath(); ctx.arc(px, py, i === 0 || i === funLen - 1 ? 7 : 4.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else {
      ctx.fillStyle = "#d96c7b";
      ctx.font = "bold 14px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText("PATH BLOCKED — click an obstacle cell to reopen corridor", ox, oy - 12);
    }

    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#8ea7b8";
    ctx.fillText(`Cyan dashed = A* (${t[TEL.NAV_RAW_DIST].toFixed(2)} u)  ·  Mint solid = Simple Stupid Funnel (${t[TEL.NAV_FUN_DIST].toFixed(2)} u)`, 18, 24);
  }

  function drawSvg() {
    const t = tel();
    const n = wasm.get_svg_pt_count();
    const pts = new Float32Array(memory.buffer, wasm.get_svg_pts_ptr(), n * 2);
    const scale = Math.min(W, H) * 0.36;
    const cx = W * 0.5;
    const cy = H * 0.50;

    // tight bbox
    const bx0 = cx + t[TEL.SVG_MINX] * scale;
    const by0 = cy + t[TEL.SVG_MINY] * scale;
    const bx1 = cx + t[TEL.SVG_MAXX] * scale;
    const by1 = cy + t[TEL.SVG_MAXY] * scale;
    ctx.save();
    ctx.strokeStyle = "rgba(217, 155, 82, 0.72)";
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx0, by0, bx1 - bx0, by1 - by0);
    ctx.restore();

    if (n > 1) {
      ctx.save();
      ctx.strokeStyle = "#52b2cf";
      ctx.lineWidth = 2.4;
      ctx.fillStyle = "rgba(60, 153, 184, 0.14)";
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const px = cx + pts[i * 2] * scale;
        const py = cy + pts[i * 2 + 1] * scale;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#5ec79d";
      for (let i = 0; i < n; i++) {
        const px = cx + pts[i * 2] * scale;
        const py = cy + pts[i * 2 + 1] * scale;
        ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#e8f1f6";
    ctx.fillText(`Preset: ${SVG_NAMES[Math.round(t[TEL.SVG_PRESET]) % 4]}  |  tol=${t[TEL.SVG_TOL].toFixed(3)}  verts=${n}  perim=${t[TEL.SVG_PERIM].toFixed(3)}`, 18, 28);
  }

  function drawLut() {
    const t = tel();
    const src = new Float32Array(memory.buffer, wasm.get_lut_src_ptr(), LUT_N * 3);
    const dst = new Float32Array(memory.buffer, wasm.get_lut_dst_ptr(), LUT_N * 3);
    const cube = new Float32Array(memory.buffer, wasm.get_lut_cube_ptr(), 64 * 3);

    const cols = 4;
    const swW = (W * 0.56 - 36) / cols;
    const swH = (H - 130) / 4;
    for (let i = 0; i < LUT_N; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const x = 22 + c * (swW + 8);
      const y = 62 + r * (swH + 8);
      const o = i * 3;
      ctx.fillStyle = rgbCss(src[o], src[o + 1], src[o + 2]);
      ctx.fillRect(x, y, swW * 0.5, swH);
      ctx.fillStyle = rgbCss(dst[o], dst[o + 1], dst[o + 2]);
      ctx.fillRect(x + swW * 0.5, y, swW * 0.5, swH);
      ctx.strokeStyle = "rgba(140, 205, 225, 0.25)";
      ctx.strokeRect(x, y, swW, swH);
    }

    // Live Probe Card
    const px = W * 0.62;
    const pw = W - px - 24;
    ctx.fillStyle = "rgba(13, 19, 30, 0.85)";
    ctx.fillRect(px, 62, pw, 148);
    ctx.strokeStyle = "rgba(140, 205, 225, 0.22)";
    ctx.strokeRect(px, 62, pw, 148);
    ctx.fillStyle = rgbCss(t[TEL.PROBE_R], t[TEL.PROBE_G], t[TEL.PROBE_B]);
    ctx.fillRect(px + 14, 86, pw * 0.43, 86);
    ctx.fillStyle = rgbCss(t[TEL.OUT_R], t[TEL.OUT_G], t[TEL.OUT_B]);
    ctx.fillRect(px + pw * 0.50 + 2, 86, pw * 0.43, 86);
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#e8f1f6";
    ctx.fillText("LIVE PROBE (IN -> GRADED)", px + 14, 79);
    ctx.fillStyle = "#8ea7b8";
    ctx.fillText(`in (${t[TEL.PROBE_R].toFixed(2)}, ${t[TEL.PROBE_G].toFixed(2)}, ${t[TEL.PROBE_B].toFixed(2)}) -> (${t[TEL.OUT_R].toFixed(2)}, ${t[TEL.OUT_G].toFixed(2)}, ${t[TEL.OUT_B].toFixed(2)})`, px + 14, 194);

    // 4x4 LUT cube slice (blue = 0.67)
    const sliceY = 236;
    const cell = Math.min(pw / 4.4, (H - sliceY - 56) / 4);
    ctx.fillStyle = "#e8f1f6";
    ctx.fillText("3D LUT 4×4 SLICE (B=0.67)", px + 2, sliceY - 8);
    for (let ig = 0; ig < 4; ig++) {
      for (let ir = 0; ir < 4; ir++) {
        const idx = (2 * 16 + ig * 4 + ir) * 3;
        ctx.fillStyle = rgbCss(cube[idx], cube[idx + 1], cube[idx + 2]);
        ctx.fillRect(px + ir * (cell + 4), sliceY + (3 - ig) * (cell + 4), cell, cell);
      }
    }

    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#e8f1f6";
    ctx.fillText(`LUT: ${LUT_NAMES[Math.round(t[TEL.LUT_PRESET]) % 4]}  |  CDL slope=${t[TEL.CDL_SLOPE].toFixed(2)} off=${t[TEL.CDL_OFFSET].toFixed(2)} pow=${t[TEL.CDL_POWER].toFixed(2)} sat=${t[TEL.CDL_SAT].toFixed(2)}`, 22, 30);
    ctx.fillStyle = "#8ea7b8";
    ctx.fillText("Left half = Source RGB   ·   Right half = Graded RGB", 22, 48);
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBg();
    const mode = wasm.get_mode();
    if (mode === 0) drawCsg();
    else if (mode === 1) drawNav();
    else if (mode === 2) drawSvg();
    else drawLut();

    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "rgba(142, 167, 184, 0.80)";
    ctx.fillText(`mode=${MODES[mode]}  hash=${hexHash(wasm.get_hash())}`, 14, H - 12);
  }

  function bindEvents() {
    if (!stage || typeof document === "undefined") return;
    window.addEventListener("resize", resize);
    for (let i = 0; i < 4; i++) $(`mode-${i}`).addEventListener("click", () => api.dispatch("mode", i));
    $("btn-run").addEventListener("click", () => api.dispatch("toggle_run"));
    $("btn-step").addEventListener("click", () => api.dispatch("step", 0.08));
    $("btn-reset").addEventListener("click", () => api.dispatch("reset"));

    for (let i = 0; i < 3; i++) $(`btn-csg-${i}`).addEventListener("click", () => api.dispatch("csg_op", i));
    for (let i = 0; i < 2; i++) $(`btn-shp-${i}`).addEventListener("click", () => api.dispatch("csg_shape", i));
    $("btn-nav-reset").addEventListener("click", () => api.dispatch("nav_reset_walls"));
    $("btn-nav-clear").addEventListener("click", () => api.dispatch("nav_clear"));

    const bind = (id, key) => $(id).addEventListener("input", (e) => api.setParam(key, Number(e.target.value)));
    bind("ctl-bx", "csg_bx"); bind("ctl-by", "csg_by"); bind("ctl-bz", "csg_bz");
    bind("ctl-asize", "csg_asize"); bind("ctl-bsize", "csg_bsize");
    bind("ctl-svg-preset", "svg_preset"); bind("ctl-svg-tol", "svg_tol");
    bind("ctl-svg-rot", "svg_rot"); bind("ctl-svg-scale", "svg_scale");
    bind("ctl-svg-tx", "svg_tx"); bind("ctl-svg-ty", "svg_ty");
    bind("ctl-lut-preset", "lut_preset"); bind("ctl-slope", "slope");
    bind("ctl-offset", "offset"); bind("ctl-power", "power"); bind("ctl-sat", "sat");
    bind("ctl-pr", "probe_r"); bind("ctl-pg", "probe_g"); bind("ctl-pb", "probe_b");

    $("mcp-send").addEventListener("click", () => api.callMcp($("mcp-in").value));
    $("mcp-init").addEventListener("click", () => api.callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
    $("mcp-list").addEventListener("click", () => api.callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));

    stage.addEventListener("pointerdown", (e) => {
      if (!wasm || wasm.get_mode() !== 1) return;
      const r = stage.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const gx = Math.floor((x - navRect.x) / navRect.s);
      const gy = Math.floor((y - navRect.y) / navRect.s);
      if (gx >= 0 && gx < NW && gy >= 0 && gy < NH) {
        api.dispatch("toggle_cell", { gx, gy });
      }
    });
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.04, Math.max(0.004, (ts - lastTs) / 1000)) : 1 / 60;
    lastTs = ts;
    if (wasm) {
      wasm.step_studio(dt);
      render();
      if ((Math.round(tel()[TEL.FRAME]) % 16) === 0) syncDom();
    }
    requestAnimationFrame(frame);
  }

  async function boot() {
    resize();
    bindEvents();
    try {
      const resp = await fetch("csg_nav_studio.wasm");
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
      if (el) {
        el.style.display = "block";
        el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`;
      }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function") boot();
})();
