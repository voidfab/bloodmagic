(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const MODES = ["cv", "qr", "pdf", "color"];
  const MODE_TITLES = ["IMAGE CV", "QR & BARCODE", "MINI PDF", "COLOR SCIENCE"];
  const CV_SCENES = ["Geometric Shapes", "Checker + Ring", "Low-Contrast Haze", "PCB Fiducials"];
  const CV_VIEWS = ["Source Gray", "Canny + FAST-9", "Otsu + Morph", "Components", "Hist Equalized"];
  const CV_MORPHS = ["None", "Erode", "Dilate", "Open", "Close"];
  const QR_ECS = ["L", "M", "Q", "H"];
  const QR_ERRS = ["OK", "InvalidFormatInfo", "ReedSolomonUncorrectable", "PayloadTooLong"];
  const PDF_ERRS = ["OK", "InvalidPdfHeader", "MissingEof", "InvalidXref", "XrefOffsetMismatch"];
  const PDF_TAMPERS = ["Clean", "CorruptHeader", "XrefShift+3B", "StripEOF", "BadXrefFlag"];
  const PDF_FONTS = ["/F1 Helvetica", "/F2 Helvetica-Bold", "/F3 Courier", "/F4 Courier-Bold"];
  const PDF_KINDS = ["Free", "Catalog", "Pages", "Font /F1", "Font /F2", "Font /F3", "Font /F4", "Page", "Contents", "Info"];
  const CL_SPACES = ["Display P3", "Rec.2020"];
  const CL_TMOPS = ["Reinhard", "ACES Fitted", "Hable Filmic", "AgX Lite"];
  const COMP_PAL = ["#ff713d", "#9bd8b2", "#9ccbdb", "#f6cb73", "#d49bff", "#ff8176", "#7be3c8", "#ffa96b"];

  const OFF = {
    TEL: 512,
    CV_SRC: 1024, CV_OUT: 2048, CV_EDGE: 3072, CV_BIN: 4096, CV_LBL: 5120, CV_COMP: 9216, CV_CORN: 9728, CV_HIST: 10240, CV_HEQ: 11264,
    QR_IN: 30464, QR_MOD: 30976, QR_DEC: 34816, QR_PEN: 34944, EAN_DIG: 35488, EAN_MOD: 35520, C128_IN: 35648, C128_MOD: 35712,
    PDF_BUF: 36224, PDF_XREF: 44416, PDF_TXT: 44928, PDF_TITLE: 46464,
    CLR_CURVE: 46528, CLR_SWATCH: 47552,
  };

  const T = {
    MODE: 0, FRAME: 1, RUN: 3, TIME: 5, MCP_CMDS: 7, MCP_CODE: 8,
    CV_SCENE: 16, CV_VIEW: 17, CV_BLUR: 18, CV_EQ: 19, CV_MORPH: 20, CV_CLO: 21, CV_CHI: 22, CV_FTH: 23, CV_CONN: 24,
    CV_OTSU: 25, CV_BVAR: 26, CV_EDGES: 27, CV_FG: 28, CV_COMPS: 29, CV_CORNS: 30, CV_MEAN: 31, CV_STD: 32, CV_EVALS: 34,
    QR_PRESET: 40, QR_EC: 41, QR_INJ_ERR: 42, QR_FMT_FL: 43, QR_MASK_OVR: 44, QR_VER: 45, QR_SIZE: 46, QR_MASK: 47, QR_PEN: 48,
    QR_IN_LEN: 49, QR_DEC_OK: 50, QR_DEC_EC: 51, QR_RS_COR: 52, QR_RS_MAX: 53, QR_FMT_ERR: 54, QR_DEC_LEN: 55,
    EAN_OK: 57, EAN_CHK: 58, C128_OK: 59, C128_CHK: 60, C128_MODS: 61, C128_LEN: 62, QR_EVALS: 63,
    PDF_PRESET: 68, PDF_PAGE: 69, PDF_TAMPER: 70, PDF_ACCENT: 71, PDF_FONT: 72, PDF_BYTES: 73, PDF_OBJS: 74, PDF_XREF_OFF: 75,
    PDF_OK: 76, PDF_ERR: 77, PDF_FAIL_OBJ: 78, PDF_TXT_LEN: 79, PDF_TXT_N: 80, PDF_OPS_N: 81, PDF_WPT: 82, PDF_HPT: 83, PDF_TLEN: 84, PDF_EVALS: 86,
    CL_PRESET: 88, CL_SPACE: 89, CL_TMOP: 90, CL_HUE: 91, CL_SAT: 92, CL_EXP: 93, CL_FG_L: 94, CL_BG_L: 95,
    CL_INGAMUT: 96, CL_OKL: 97, CL_OKC_IN: 98, CL_OKC_MAP: 99, CL_DE2000: 100, CL_DE_CLIP: 101,
    CL_WCAG: 102, CL_AA: 103, CL_AAA: 104, CL_APCA: 105, CL_TM_PEAK: 106, CL_EVALS: 107,
  };

  const PARAM_IDS = {
    cv_scene: 0, cv_view: 1, cv_blur: 2, cv_eq: 3, cv_morph: 4, cv_conn: 5, cv_clo: 6, cv_chi: 7, cv_fth: 8,
    qr_preset: 10, qr_ec: 11, qr_mask_ovr: 12, qr_inj_err: 13, qr_fmt_fl: 14,
    pdf_preset: 20, pdf_page: 21, pdf_tamper: 22, pdf_accent: 23, pdf_font: 24,
    cl_preset: 30, cl_space: 31, cl_tmop: 32, cl_hue: 33, cl_sat: 34, cl_exp: 35, cl_fg_l: 36, cl_bg_l: 37,
    mode: 98, run: 99,
  };

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
  };

  const TOOLS = [
    { name: "get_state", description: "Return deterministic snapshot across Image CV, QR & Barcode, Mini PDF-1.4, and Color Science.", inputSchema: { type: "object", properties: {} } },
    { name: "set_mode", description: "Switch active mode (cv|qr|pdf|color or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
    { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
    { name: "eval_cv", description: "Run Canny edges, Otsu threshold, morphology, connected components, FAST-9 corners, and histogram eq.", inputSchema: { type: "object", properties: {} } },
    { name: "eval_qr", description: "Encode & RS/BCH-verify ISO/IEC 18004 V1-V4 QR matrix plus EAN-13 and Code-128B barcodes.", inputSchema: { type: "object", properties: { qr_text: { type: "string" }, ean13: { type: "string" }, code128: { type: "string" } } } },
    { name: "eval_pdf", description: "Emit %PDF-1.4 document, verify exact xref byte offsets, extract Tj text, and run tamper guards.", inputSchema: { type: "object", properties: { title: { type: "string" } } } },
    { name: "eval_color", description: "Run P3/Rec.2020->sRGB OKLCH gamut mapping, 4 HDR filmic tone-mappers, DeltaE2000, WCAG 2.1, and APCA Lc.", inputSchema: { type: "object", properties: {} } },
    { name: "step", description: "Advance studio frame clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
    { name: "reset", description: "Reset studio to seed defaults.", inputSchema: { type: "object", properties: {} } },
  ];

  let wasm = null;
  let memory = null;
  let basePtr = 0;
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
  function tel() { return new Float32Array(memory.buffer, basePtr + OFF.TEL, 112); }
  function getModeRaw() { return Math.round(tel()[T.MODE]) & 3; }
  function getHashRaw() { return new Uint32Array(memory.buffer, basePtr + 16, 1)[0]; }
  function f32(off, n) { return Array.from(new Float32Array(memory.buffer, basePtr + off, n)); }
  function u32(off, n) { return Array.from(new Uint32Array(memory.buffer, basePtr + off, n)); }
  function u8(off, n) { return Array.from(new Uint8Array(memory.buffer, basePtr + off, n)); }
  function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
  function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }
  function rgbCss(r, g, b) {
    const c = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
    return `rgb(${c(r)}, ${c(g)}, ${c(b)})`;
  }

  function writeAscii(off, str, maxLen) {
    const out = new Uint8Array(memory.buffer, basePtr + off, maxLen);
    const s = String(str || "");
    const n = Math.min(maxLen, s.length);
    for (let i = 0; i < maxLen; i++) out[i] = i < n ? (s.charCodeAt(i) & 0x7f) : 0;
    return n;
  }
  function readAscii(off, len) {
    const b = new Uint8Array(memory.buffer, basePtr + off, len);
    let s = "";
    for (let i = 0; i < len && b[i] !== 0; i++) s += String.fromCharCode(b[i]);
    return s;
  }

  function readCv() {
    const t = tel();
    const ncomp = Math.min(16, Math.round(t[T.CV_COMPS]));
    const cRaw = u32(OFF.CV_COMP, ncomp * 8);
    const components = [];
    for (let i = 0; i < ncomp; i++) {
      const b = i * 8;
      components.push({ label: cRaw[b], area: cRaw[b + 1], minX: cRaw[b + 2], minY: cRaw[b + 3], maxX: cRaw[b + 4], maxY: cRaw[b + 5], cx: +(cRaw[b + 6] * 0.1).toFixed(1), cy: +(cRaw[b + 7] * 0.1).toFixed(1) });
    }
    const ncorn = Math.min(32, Math.round(t[T.CV_CORNS]));
    const kRaw = u32(OFF.CV_CORN, ncorn * 4);
    const corners = [];
    for (let i = 0; i < ncorn; i++) corners.push({ x: kRaw[i * 4], y: kRaw[i * 4 + 1], score: kRaw[i * 4 + 2] });
    const scene = Math.round(t[T.CV_SCENE]);
    const view = Math.round(t[T.CV_VIEW]);
    const morph = Math.round(t[T.CV_MORPH]);
    return {
      scene, sceneName: CV_SCENES[scene] || "Shapes",
      view, viewName: CV_VIEWS[view] || "Canny",
      blur: Math.round(t[T.CV_BLUR]),
      histEq: t[T.CV_EQ] > 0.5,
      morph, morphName: CV_MORPHS[morph] || "None",
      connectivity: t[T.CV_CONN] > 0.5 ? 8 : 4,
      cannyLow: Math.round(t[T.CV_CLO]), cannyHigh: Math.round(t[T.CV_CHI]),
      fastThresh: Math.round(t[T.CV_FTH]),
      otsuThreshold: Math.round(t[T.CV_OTSU]),
      otsuVariance: +t[T.CV_BVAR].toFixed(1),
      edgePixels: Math.round(t[T.CV_EDGES]),
      foregroundPixels: Math.round(t[T.CV_FG]),
      componentCount: ncomp, components,
      cornerCount: ncorn, corners,
      mean: +t[T.CV_MEAN].toFixed(1), stdDev: +t[T.CV_STD].toFixed(1),
      evals: Math.round(t[T.CV_EVALS]),
    };
  }

  function readQr() {
    const t = tel();
    const ver = Math.round(t[T.QR_VER]);
    const sz = Math.round(t[T.QR_SIZE]);
    const ec = Math.round(t[T.QR_EC]);
    const inLen = Math.min(78, Math.round(t[T.QR_IN_LEN]));
    const decLen = Math.min(78, Math.round(t[T.QR_DEC_LEN]));
    const c128Len = Math.min(32, Math.round(t[T.C128_LEN]));
    const c128Mods = Math.min(512, Math.round(t[T.C128_MODS]));
    const decEc = Math.round(t[T.QR_DEC_EC]);
    return {
      preset: Math.round(t[T.QR_PRESET]),
      version: ver, size: sz,
      ecIndex: ec, ecLevel: QR_ECS[ec] || "M",
      mask: Math.round(t[T.QR_MASK]), maskOverride: Math.round(t[T.QR_MASK_OVR]),
      penalty: Math.round(t[T.QR_PEN]),
      maskPenalties: u32(OFF.QR_PEN, 8),
      payload: readAscii(OFF.QR_IN, inLen),
      decodedPayload: readAscii(OFF.QR_DEC, decLen),
      decodeOk: t[T.QR_DEC_OK] > 0.5,
      decodeError: QR_ERRS[decEc] || "Error",
      injectedErrors: Math.round(t[T.QR_INJ_ERR]),
      rsCorrected: Math.round(t[T.QR_RS_COR]),
      rsMaxPerBlock: Math.round(t[T.QR_RS_MAX]),
      formatFlips: Math.round(t[T.QR_FMT_FL]),
      formatBitErrors: Math.round(t[T.QR_FMT_ERR]),
      ean13: readAscii(OFF.EAN_DIG, 13),
      ean13Ok: t[T.EAN_OK] > 0.5,
      ean13CheckDigit: Math.round(t[T.EAN_CHK]),
      code128Text: readAscii(OFF.C128_IN, c128Len),
      code128Ok: t[T.C128_OK] > 0.5,
      code128Checksum: Math.round(t[T.C128_CHK]),
      code128Modules: c128Mods,
      evals: Math.round(t[T.QR_EVALS]),
    };
  }

  function readPdf() {
    const t = tel();
    const nObjs = Math.min(10, Math.round(t[T.PDF_OBJS]));
    const xRaw = u32(OFF.PDF_XREF, nObjs * 4);
    const xref = [];
    for (let i = 0; i < nObjs; i++) {
      xref.push({ obj: i, kind: PDF_KINDS[i] || `Obj ${i}`, offset: xRaw[i * 4 + 1], ok: i === 0 ? true : xRaw[i * 4 + 2] === 1 });
    }
    const err = Math.round(t[T.PDF_ERR]);
    const tlen = Math.min(48, Math.round(t[T.PDF_TLEN]));
    const txtLen = Math.min(512, Math.round(t[T.PDF_TXT_LEN]));
    const bytesLen = Math.min(8192, Math.round(t[T.PDF_BYTES]));
    return {
      preset: Math.round(t[T.PDF_PRESET]),
      pageIndex: Math.round(t[T.PDF_PAGE]),
      pageFormat: t[T.PDF_PAGE] > 0.5 ? "Letter" : "A4",
      widthPt: +t[T.PDF_WPT].toFixed(2), heightPt: +t[T.PDF_HPT].toFixed(2),
      tamper: Math.round(t[T.PDF_TAMPER]), tamperName: PDF_TAMPERS[Math.round(t[T.PDF_TAMPER])] || "Clean",
      accent: Math.round(t[T.PDF_ACCENT]),
      font: Math.round(t[T.PDF_FONT]), fontName: PDF_FONTS[Math.round(t[T.PDF_FONT])] || "/F2",
      title: readAscii(OFF.PDF_TITLE, tlen),
      byteLength: bytesLen,
      objectCount: nObjs,
      xrefOffset: Math.round(t[T.PDF_XREF_OFF]),
      verifiedOk: t[T.PDF_OK] > 0.5,
      errorCode: err, errorName: PDF_ERRS[err] || "Error",
      failObject: Math.round(t[T.PDF_FAIL_OBJ]),
      extractedRuns: Math.round(t[T.PDF_TXT_N]),
      extractedText: readAscii(OFF.PDF_TXT, txtLen),
      headerPreview: readAscii(OFF.PDF_BUF, Math.min(16, bytesLen)).replace(/[^\x20-\x7e]/g, "."),
      xref,
      evals: Math.round(t[T.PDF_EVALS]),
    };
  }

  function readColor() {
    const t = tel();
    const sw = f32(OFF.CLR_SWATCH, 24);
    const sp = Math.round(t[T.CL_SPACE]);
    const tm = Math.round(t[T.CL_TMOP]);
    return {
      preset: Math.round(t[T.CL_PRESET]),
      space: sp, spaceName: CL_SPACES[sp] || "Display P3",
      toneMapOp: tm, toneMapName: CL_TMOPS[tm] || "ACES Fitted",
      hueDeg: Math.round(t[T.CL_HUE]),
      chromaPushPct: Math.round(t[T.CL_SAT]),
      exposureEv: +((t[T.CL_EXP] - 40) * 0.1).toFixed(1),
      exposureMul: +sw[13].toFixed(2),
      inSrgbGamut: t[T.CL_INGAMUT] > 0.5,
      oklchL: +t[T.CL_OKL].toFixed(3),
      oklchCIn: +t[T.CL_OKC_IN].toFixed(3),
      oklchCMapped: +t[T.CL_OKC_MAP].toFixed(3),
      deltaE2000Mapped: +t[T.CL_DE2000].toFixed(2),
      deltaE2000Clipped: +t[T.CL_DE_CLIP].toFixed(2),
      clipSrgb: [sw[0], sw[1], sw[2]],
      mappedSrgb: [sw[3], sw[4], sw[5]],
      srcXy: [+sw[6].toFixed(4), +sw[7].toFixed(4)],
      mappedXy: [+sw[8].toFixed(4), +sw[9].toFixed(4)],
      srcLab: [+sw[10].toFixed(1), +sw[11].toFixed(1), +sw[12].toFixed(1)],
      toneMapPeak4x: +t[T.CL_TM_PEAK].toFixed(3),
      fgLightness: Math.round(t[T.CL_FG_L]),
      bgLightness: Math.round(t[T.CL_BG_L]),
      fgSrgb: [sw[16], sw[17], sw[18]],
      bgSrgb: [sw[19], sw[20], sw[21]],
      wcagRatio: +t[T.CL_WCAG].toFixed(2),
      wcagAA: t[T.CL_AA] > 0.5,
      wcagAAA: t[T.CL_AAA] > 0.5,
      apcaLc: +t[T.CL_APCA].toFixed(1),
      evals: Math.round(t[T.CL_EVALS]),
    };
  }

  function snapshot() {
    if (!wasm) return { ready: false };
    const t = tel();
    const mode = getModeRaw();
    return {
      ready: true, mode, modeName: MODES[mode] || "cv",
      frame: Math.round(t[T.FRAME]), running: t[T.RUN] > 0.5, time: +t[T.TIME].toFixed(3),
      hash: hex32(getHashRaw()), edges, reducedMotion,
      imports: importCount, exports: exportCount, wasmBytes,
      mcpCommands: Math.round(t[T.MCP_CMDS]), mcpCode: Math.round(t[T.MCP_CODE]),
      cv: readCv(), qr: readQr(), pdf: readPdf(), color: readColor(),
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
    if (reducedMotion && wasm) wasm.set_param(99, 0);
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

  function evalQr(qrText, ean13, code128) {
    if (!wasm) return null;
    let qn = 0, cn = 0;
    if (typeof qrText === "string" && qrText.length > 0) qn = writeAscii(OFF.QR_IN, qrText, 78);
    if (typeof ean13 === "string" && ean13.length >= 12) writeAscii(OFF.EAN_DIG, ean13.replace(/[^0-9]/g, "").padEnd(12, "0"), 13);
    if (typeof code128 === "string" && code128.length > 0) cn = writeAscii(OFF.C128_IN, code128, 32);
    wasm.mcp_exec(9, qn, cn);
    syncDom(); render();
    return readQr();
  }

  function evalPdf(title) {
    if (!wasm) return null;
    const tn = typeof title === "string" && title.length > 0 ? writeAscii(OFF.PDF_TITLE, title, 48) : 0;
    wasm.mcp_exec(10, tn, 0);
    syncDom(); render();
    return readPdf();
  }

  function setMode(m) {
    if (!wasm) return 0;
    const idx = typeof m === "number" ? m : MODES.indexOf(String(m || "").toLowerCase());
    wasm.set_param(98, idx < 0 ? 0 : (idx & 3));
    syncDom(); render();
    return getModeRaw();
  }

  function step(dt) {
    if (!wasm) return 0;
    const h = wasm.step_studio(Number(dt) || 0.02);
    syncDom(); render();
    return h;
  }

  function downloadPdf() {
    if (!wasm || typeof Blob === "undefined" || typeof document === "undefined") return;
    const len = Math.min(8192, Math.round(tel()[T.PDF_BYTES]));
    const bytes = new Uint8Array(memory.buffer, basePtr + OFF.PDF_BUF, len).slice();
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url; a.download = "vision_doc_studio.pdf"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function dispatch(action, payload) {
    if (!wasm) return null;
    const t = tel();
    if (action === "mode") wasm.set_param(98, Number(payload) || 0);
    else if (action === "toggle_run") wasm.set_param(99, t[T.RUN] > 0.5 ? 0 : 1);
    else if (action === "run") wasm.set_param(99, payload ? 1 : 0);
    else if (action === "step") wasm.step_studio(Number(payload) || 0.02);
    else if (action === "reset") wasm.init_studio(5800);
    else if (action === "cv_eq") wasm.set_param(3, t[T.CV_EQ] > 0.5 ? 0 : 1);
    else if (action === "cv_conn") wasm.set_param(5, t[T.CV_CONN] > 0.5 ? 0 : 1);
    else if (action === "cv_haze") wasm.set_param(0, 2);
    else if (action === "qr_rec") { wasm.set_param(11, 2); wasm.set_param(13, 6); wasm.set_param(14, 2); }
    else if (action === "qr_over") { wasm.set_param(11, 0); wasm.set_param(13, 10); wasm.set_param(14, 0); }
    else if (action === "qr_bch") { wasm.set_param(13, 0); wasm.set_param(14, 4); }
    else if (action === "pdf_clean") wasm.set_param(22, 0);
    else if (action === "pdf_xref") wasm.set_param(22, 2);
    else if (action === "pdf_hdr") wasm.set_param(22, 1);
    else if (action === "cl_p3") wasm.set_param(30, 0);
    else if (action === "cl_2020") wasm.set_param(30, 1);
    else if (action === "cl_swap") {
      const fg = Math.round(t[T.CL_FG_L]), bg = Math.round(t[T.CL_BG_L]);
      wasm.set_param(36, bg); wasm.set_param(37, fg);
    }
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
      result = { protocolVersion: "2024-11-05", serverInfo: { name: "vision_doc_studio", version: "1.0.0" }, capabilities: { tools: {} } };
    } else if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      result = { tools: TOOLS };
    } else if (method === "tools/call") {
      const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
      if (name === "get_state") { wasm.mcp_exec(6, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_mode") { const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase()); wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
      else if (name === "set_param") { const pid = resolveParamId(a.id); const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value)); result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] }; }
      else if (name === "eval_cv") { wasm.mcp_exec(8, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readCv()) }] }; }
      else if (name === "eval_qr") { evalQr(a.qr_text, a.ean13, a.code128); result = { content: [{ type: "text", text: JSON.stringify(readQr()) }] }; }
      else if (name === "eval_pdf") { evalPdf(a.title); result = { content: [{ type: "text", text: JSON.stringify(readPdf()) }] }; }
      else if (name === "eval_color") { wasm.mcp_exec(11, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(readColor()) }] }; }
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
    const t = tel();
    const mode = getModeRaw();
    setText("b-hash", hex32(getHashRaw()));
    setText("btn-run", t[T.RUN] > 0.5 ? "Pause" : "Play");
    setText("ctl-sub", `mode=${MODES[mode]}`);
    const titleEl = $("ctl-title");
    if (titleEl && titleEl.firstChild) titleEl.firstChild.nodeValue = `${MODE_TITLES[mode]} `;
    for (let i = 0; i < 4; i++) {
      toggleClass(`mode-${i}`, "active", i === mode);
      const tab = $(`mode-${i}`); if (tab) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
      toggleClass(`grp-${i}`, "hidden", i !== mode);
    }

    setText("k0-v", `Otsu=${Math.round(t[T.CV_OTSU])} · ${Math.round(t[T.CV_EDGES])}e · ${Math.round(t[T.CV_CORNS])} FAST`);
    setText("k1-v", `V${Math.round(t[T.QR_VER])}-${QR_ECS[Math.round(t[T.QR_EC])]} ${t[T.QR_DEC_OK] > 0.5 ? "RS OK" : "ERR"} · EAN:${Math.round(t[T.EAN_CHK])}`);
    setText("k2-v", `${Math.round(t[T.PDF_BYTES])}B · ${t[T.PDF_OK] > 0.5 ? "XREF OK" : PDF_ERRS[Math.round(t[T.PDF_ERR])]}`);
    setText("k3-v", `dE=${t[T.CL_DE2000].toFixed(1)} · WCAG ${t[T.CL_WCAG].toFixed(1)} · Lc ${t[T.CL_APCA].toFixed(0)}`);

    setVal("ctl-cv-scene", String(Math.round(t[T.CV_SCENE])));
    setVal("ctl-cv-view", String(Math.round(t[T.CV_VIEW])));
    setVal("ctl-cv-morph", String(Math.round(t[T.CV_MORPH])));
    setVal("ctl-cv-blur", String(Math.round(t[T.CV_BLUR])));
    setVal("ctl-cv-clo", String(Math.round(t[T.CV_CLO]))); setText("v-cv-clo", String(Math.round(t[T.CV_CLO])));
    setVal("ctl-cv-chi", String(Math.round(t[T.CV_CHI]))); setText("v-cv-chi", String(Math.round(t[T.CV_CHI])));
    setVal("ctl-cv-fth", String(Math.round(t[T.CV_FTH]))); setText("v-cv-fth", String(Math.round(t[T.CV_FTH])));
    const eqOn = t[T.CV_EQ] > 0.5;
    setText("btn-cv-eq", `Hist Eq: ${eqOn ? "ON" : "OFF"}`); toggleClass("btn-cv-eq", "ok", eqOn);
    setText("btn-cv-conn", `Conn: ${t[T.CV_CONN] > 0.5 ? "8-Way" : "4-Way"}`);

    setVal("ctl-qr-preset", String(Math.round(t[T.QR_PRESET])));
    setVal("ctl-qr-ec", String(Math.round(t[T.QR_EC])));
    setVal("ctl-qr-err", String(Math.round(t[T.QR_INJ_ERR]))); setText("v-qr-err", String(Math.round(t[T.QR_INJ_ERR])));
    setVal("ctl-qr-fl", String(Math.round(t[T.QR_FMT_FL]))); setText("v-qr-fl", String(Math.round(t[T.QR_FMT_FL])));
    const mov = Math.round(t[T.QR_MASK_OVR]);
    setVal("ctl-qr-mask", String(mov)); setText("v-qr-mask", mov < 0 ? `Auto (${Math.round(t[T.QR_MASK])})` : String(mov));

    setVal("ctl-pdf-preset", String(Math.round(t[T.PDF_PRESET])));
    setVal("ctl-pdf-tamper", String(Math.round(t[T.PDF_TAMPER])));
    setVal("ctl-pdf-page", String(Math.round(t[T.PDF_PAGE])));
    setVal("ctl-pdf-font", String(Math.round(t[T.PDF_FONT])));

    setVal("ctl-cl-preset", String(Math.round(t[T.CL_PRESET])));
    setVal("ctl-cl-space", String(Math.round(t[T.CL_SPACE])));
    setVal("ctl-cl-tmop", String(Math.round(t[T.CL_TMOP])));
    setVal("ctl-cl-hue", String(Math.round(t[T.CL_HUE]))); setText("v-cl-hue", String(Math.round(t[T.CL_HUE])));
    setVal("ctl-cl-sat", String(Math.round(t[T.CL_SAT]))); setText("v-cl-sat", String(Math.round(t[T.CL_SAT])));
    setVal("ctl-cl-exp", String(Math.round(t[T.CL_EXP]))); setText("v-cl-exp", ((t[T.CL_EXP] - 40) * 0.1).toFixed(1));
    setVal("ctl-cl-fgl", String(Math.round(t[T.CL_FG_L]))); setText("v-cl-fgl", String(Math.round(t[T.CL_FG_L])));
    setVal("ctl-cl-bgl", String(Math.round(t[T.CL_BG_L]))); setText("v-cl-bgl", String(Math.round(t[T.CL_BG_L])));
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
    wasm.init_studio(5800);
    return { importCount, exportCount, wasmBytes, exports: exportsList.map((e) => e.name) };
  }

  const api = {
    snapshot, setMode, step, dispatch, setParam, evalQr, evalPdf,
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

  function drawCv() {
    const cv = readCv();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`IMAGE CV  ·  ${cv.sceneName.toUpperCase()}  ·  VIEW=${cv.viewName.toUpperCase()}  ·  MORPH=${cv.morphName.toUpperCase()}`, 16, 26);
    ctx.fillStyle = C.ok; ctx.font = MONO_SM;
    ctx.fillText(`Otsu=${cv.otsuThreshold} (var=${cv.otsuVariance})  Canny=${cv.edgePixels}px [${cv.cannyLow}/${cv.cannyHigh}]  Comps=${cv.componentCount} (${cv.connectivity}-conn)  FAST-9=${cv.cornerCount}  mean=${cv.mean} σ=${cv.stdDev}`, 16, 44);

    // Left: 32x32 Image Inspector
    const iy = 56, ih = H - 84, side = Math.min(ih - 28, Math.floor((W - 44) * 0.48));
    panel(16, iy, side + 20, ih, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`32x32 BUFFER · ${cv.viewName.toUpperCase()}`, 26, iy + 18);
    const px0 = 26, py0 = iy + 26, cell = Math.floor(side / 32);
    const src = u8(OFF.CV_SRC, 1024), out = u8(OFF.CV_OUT, 1024), edg = u8(OFF.CV_EDGE, 1024), bin = u8(OFF.CV_BIN, 1024), lbl = u32(OFF.CV_LBL, 1024);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const idx = y * 32 + x;
        if (cv.view === 0) { const v = src[idx]; ctx.fillStyle = `rgb(${v},${v},${v})`; }
        else if (cv.view === 4) { const v = out[idx]; ctx.fillStyle = `rgb(${v},${v},${v})`; }
        else if (cv.view === 2) { ctx.fillStyle = bin[idx] ? "#e8efe9" : "#0b0d0f"; }
        else if (cv.view === 3) { const l = lbl[idx]; ctx.fillStyle = l === 0 ? "#0a0c0e" : COMP_PAL[(l - 1) % COMP_PAL.length]; }
        else {
          const v = Math.floor(out[idx] * 0.45);
          ctx.fillStyle = edg[idx] ? C.signal : `rgb(${v},${v},${v})`;
        }
        ctx.fillRect(px0 + x * cell, py0 + y * cell, cell, cell);
      }
    }
    ctx.strokeStyle = C.border || C.rule; ctx.strokeRect(px0, py0, cell * 32, cell * 32);
    // Overlay component bboxes (view 3) or FAST-9 corners (view 1)
    if (cv.view === 3) {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
      cv.components.forEach((c) => {
        ctx.strokeRect(px0 + c.minX * cell, py0 + c.minY * cell, (c.maxX - c.minX + 1) * cell, (c.maxY - c.minY + 1) * cell);
        ctx.fillStyle = "#050607"; ctx.fillRect(px0 + c.cx * cell - 2, py0 + c.cy * cell - 2, 4, 4);
      });
      ctx.lineWidth = 1;
    } else if (cv.view === 1) {
      ctx.strokeStyle = C.ok; ctx.lineWidth = 1.4;
      cv.corners.forEach((pt) => {
        const cx = px0 + (pt.x + 0.5) * cell, cy = py0 + (pt.y + 0.5) * cell;
        ctx.beginPath(); ctx.arc(cx, cy, Math.max(3, cell * 0.45), 0, Math.PI * 2); ctx.stroke();
      });
      ctx.lineWidth = 1;
    }

    // Right Top: Raw vs Equalized Histogram + Otsu threshold line
    const rx = 16 + side + 28, rw = W - rx - 16, hh = Math.floor(ih * 0.48);
    panel(rx, iy, rw, hh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`INTENSITY HISTOGRAM (0..255) · OTSU T=${cv.otsuThreshold}`, rx + 12, iy + 18);
    const gx = rx + 12, gy = iy + 28, gw = rw - 24, gh = hh - 42;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    const hRaw = u32(OFF.CV_HIST, 256), hEq = u32(OFF.CV_HEQ, 256);
    const bins = 64, bw = gw / bins;
    let maxB = 1;
    const bRaw = new Array(bins).fill(0), bEq = new Array(bins).fill(0);
    for (let i = 0; i < 256; i++) { const b = i >> 2; bRaw[b] += hRaw[i]; bEq[b] += hEq[i]; }
    for (let i = 0; i < bins; i++) maxB = Math.max(maxB, bRaw[i], bEq[i]);
    for (let i = 0; i < bins; i++) {
      const hr = (bRaw[i] / maxB) * (gh - 4), he = (bEq[i] / maxB) * (gh - 4);
      ctx.fillStyle = "rgba(156, 203, 219, 0.35)"; ctx.fillRect(gx + i * bw, gy + gh - hr, Math.max(1, bw - 1), hr);
      if (cv.histEq) { ctx.fillStyle = "rgba(155, 216, 178, 0.75)"; ctx.fillRect(gx + i * bw + 1, gy + gh - he, Math.max(1, bw - 2), he); }
    }
    const tx = gx + (cv.otsuThreshold / 255) * gw;
    ctx.strokeStyle = C.signal; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(tx, gy); ctx.lineTo(tx, gy + gh); ctx.stroke(); ctx.lineWidth = 1;

    // Right Bottom: Connected Components & FAST-9 Summary Table
    const by = iy + hh + 8, bh = iy + ih - by;
    panel(rx, by, rw, bh, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`COMPONENTS (${cv.componentCount}) & FAST-9 CORNERS (${cv.cornerCount})`, rx + 12, by + 18);
    cv.components.slice(0, 6).forEach((c, i) => {
      const y = by + 34 + i * 21;
      ctx.fillStyle = COMP_PAL[i % COMP_PAL.length]; ctx.fillRect(rx + 12, y - 9, 8, 10);
      ctx.fillStyle = C.ink; ctx.fillText(`#${c.label} area=${c.area}px  ctr=(${c.cx},${c.cy})  box=[${c.minX},${c.minY}..${c.maxX},${c.maxY}]`, rx + 26, y);
    });
  }

  function drawQr() {
    const q = readQr();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`QR V${q.version}-${q.ecLevel} (${q.size}x${q.size}, MASK=${q.mask})  ·  ${q.decodeOk ? "RS+BCH VERIFIED" : "ERROR: " + q.decodeError}`, 16, 26);
    ctx.fillStyle = q.decodeOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`payload="${q.payload.slice(0, 38)}"  RS_cor=${q.rsCorrected}/${q.rsMaxPerBlock}max (inj=${q.injectedErrors})  BCH_err=${q.formatBitErrors}/3  penalty=${q.penalty}`, 16, 44);

    // Left: Real Scannable QR Matrix with 4-module Quiet Zone
    const qy = 56, qh = H - 84, boxS = Math.min(qh, Math.floor((W - 44) * 0.48));
    panel(16, qy, boxS, qh, C.face, q.decodeOk ? C.ok : C.fault);
    const totalMods = q.size + 8; // 4-module white quiet zone on all 4 sides
    const modPx = Math.max(3, Math.floor((boxS - 28) / totalMods));
    const drawS = modPx * totalMods;
    const ox = 16 + Math.floor((boxS - drawS) / 2), oy = qy + 24;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(ox, oy, drawS, drawS);
    const mods = u8(OFF.QR_MOD, q.size * q.size);
    ctx.fillStyle = "#000000";
    for (let r = 0; r < q.size; r++) {
      for (let c = 0; c < q.size; c++) {
        if (mods[r * q.size + c] & 1) ctx.fillRect(ox + (c + 4) * modPx, oy + (r + 4) * modPx, modPx, modPx);
      }
    }
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`ISO/IEC 18004 SCANNABLE MATRIX (4-mod quiet zone)`, 26, qy + 16);
    ctx.fillStyle = q.decodeOk ? C.ok : C.fault;
    ctx.fillText(q.decodeOk ? `DECODED: "${q.decodedPayload.slice(0, 34)}"` : `DECODE FAILED: ${q.decodeError}`, 26, qy + qh - 12);

    // Right Top: 8-Mask Penalty Evaluation Bar Chart
    const rx = 24 + boxS, rw = W - rx - 16, ph = 152;
    panel(rx, qy, rw, ph, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`MASK PENALTY SCORES (0..7) · CHOSEN MASK #${q.mask} (${q.penalty})`, rx + 12, qy + 18);
    const maxP = Math.max(100, ...q.maskPenalties);
    const bw = (rw - 36) / 8;
    q.maskPenalties.forEach((p, i) => {
      const barH = Math.max(4, (p / maxP) * (ph - 58));
      const x = rx + 18 + i * bw, y = qy + ph - 24 - barH;
      ctx.fillStyle = i === q.mask ? C.signal : "#37424a";
      ctx.fillRect(x + 4, y, bw - 8, barH);
      ctx.fillStyle = i === q.mask ? C.ink : C.muted;
      ctx.fillText(`M${i}`, x + 8, qy + ph - 10);
      ctx.fillText(String(p), x + 5, y - 4);
    });

    // Right Middle: EAN-13 (95 modules)
    const ey = qy + ph + 8, eh = Math.floor((qh - ph - 16) / 2);
    panel(rx, ey, rw, eh, C.face, q.ean13Ok ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`EAN-13 (95 MODULES) · ${q.ean13} · CHECK=${q.ean13CheckDigit} (${q.ean13Ok ? "VALID" : "ERR"})`, rx + 12, ey + 18);
    const em = u8(OFF.EAN_MOD, 95);
    const ebW = Math.floor((rw - 36) / 107), ex0 = rx + 18 + ebW * 6, eby = ey + 28, ebh = eh - 44;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(rx + 14, eby - 4, rw - 28, ebh + 8);
    ctx.fillStyle = "#000000";
    for (let i = 0; i < 95; i++) if (em[i]) ctx.fillRect(ex0 + i * ebW, eby, Math.max(1, ebW), ebh);

    // Right Bottom: Code-128 Subset B
    const cy = ey + eh + 8, ch = qy + qh - cy;
    panel(rx, cy, rw, ch, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`CODE-128B (${q.code128Modules} MODS) · "${q.code128Text}" · MOD-103=${q.code128Checksum}`, rx + 12, cy + 18);
    const cm = u8(OFF.C128_MOD, q.code128Modules);
    const cbW = (rw - 44) / Math.max(1, q.code128Modules), cx0 = rx + 22, cby = cy + 28, cbh = ch - 44;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(rx + 14, cby - 4, rw - 28, cbh + 8);
    ctx.fillStyle = "#000000";
    for (let i = 0; i < q.code128Modules; i++) if (cm[i]) ctx.fillRect(cx0 + i * cbW, cby, Math.max(1, cbW + 0.15), cbh);
  }

  function drawPdf() {
    const p = readPdf();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`MINI PDF-1.4  ·  ${p.pageFormat} (${p.widthPt}x${p.heightPt}pt)  ·  ${p.byteLength}B  ·  ${p.verifiedOk ? "XREF VERIFIED" : "GUARD: " + p.errorName}`, 16, 26);
    ctx.fillStyle = p.verifiedOk ? C.ok : C.fault; ctx.font = MONO_SM;
    ctx.fillText(`hdr="${p.headerPreview.slice(0, 10)}"  objs=${p.objectCount}  startxref=${p.xrefOffset}  tamper=${p.tamperName}  Tj_runs=${p.extractedRuns}${p.failObject ? "  fail_obj=" + p.failObject : ""}`, 16, 44);

    // Left: Scaled Vector PDF Page Preview
    const py = 56, ph = H - 84, lw = Math.floor((W - 40) * 0.44);
    panel(16, py, lw, ph, C.face, p.verifiedOk ? C.rule : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`VECTOR PAGE PREVIEW (${p.fontName})`, 26, py + 18);
    const sc = Math.min((lw - 32) / p.widthPt, (ph - 36) / p.heightPt);
    const pw = p.widthPt * sc, pgh = p.heightPt * sc;
    const px = 16 + (lw - pw) * 0.5, pgy = py + 24;
    const tx = (x) => px + x * sc, ty = (y) => pgy + (p.heightPt - y) * sc;
    const acCol = p.accent === 0 ? C.signal : p.accent === 1 ? C.info : C.ok;
    ctx.fillStyle = "#faf9f5"; ctx.fillRect(px, pgy, pw, pgh);
    ctx.strokeStyle = C.edge; ctx.strokeRect(px, pgy, pw, pgh);
    // Render exact emitted content stream primitives
    ctx.fillStyle = "#101215"; ctx.fillRect(tx(42), ty(772), 510 * sc, 92 * sc);
    ctx.fillStyle = acCol; ctx.fillRect(tx(42), ty(772), 510 * sc, 4 * sc);
    ctx.fillStyle = "#f3f2eb"; ctx.font = `600 ${Math.max(9, Math.round(19 * sc))}px "IBM Plex Sans Condensed", sans-serif`;
    ctx.fillText(p.title.slice(0, 28), tx(60), ty(732));
    ctx.fillStyle = "#9da7aa"; ctx.font = `${Math.max(7, Math.round(11 * sc))}px "JetBrains Mono", monospace`;
    ctx.fillText("XREF-VERIFIED PDF-1.4", tx(60), ty(704));
    ctx.strokeStyle = "#303539"; ctx.strokeRect(tx(42), ty(650), 510 * sc, 230 * sc);
    const pts = [[70, 460], [160, 545], [250, 515], [345, 610], [440, 570], [520, 628]];
    ctx.strokeStyle = acCol; ctx.lineWidth = 2; ctx.beginPath();
    pts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(tx(x), ty(y)); else ctx.lineTo(tx(x), ty(y)); });
    ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = "#1a1e22"; ctx.fillRect(tx(42), ty(395), 510 * sc, 85 * sc);
    ctx.fillStyle = "#f3f2eb"; ctx.font = `600 ${Math.max(8, Math.round(12 * sc))}px "JetBrains Mono", monospace`;
    ctx.fillText("VECTOR + XREF GUARD", tx(56), ty(355));

    // Right Top: Exact Byte-Offset Xref Verification Table
    const rx = 24 + lw, rw = W - rx - 16, xh = Math.floor(ph * 0.62);
    panel(rx, py, rw, xh, C.face, p.verifiedOk ? C.ok : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`XREF TABLE (20-BYTE ENTRIES · startxref=${p.xrefOffset})`, rx + 12, py + 18);
    const rowH = Math.min(23, (xh - 30) / Math.max(1, p.xref.length));
    p.xref.forEach((e, i) => {
      const y = py + 26 + i * rowH;
      const fail = !e.ok || (p.failObject === e.obj && e.obj > 0);
      panel(rx + 10, y, rw - 20, rowH - 2, fail ? "#2c1413" : C.raised, fail ? C.fault : C.rule);
      ctx.fillStyle = C.info; ctx.fillText(`obj ${e.obj}`, rx + 18, y + (rowH - 2) * 0.72);
      ctx.fillStyle = C.ink; ctx.fillText(e.kind, rx + 72, y + (rowH - 2) * 0.72);
      ctx.fillStyle = C.sec; ctx.fillText(String(e.offset).padStart(10, "0"), rx + 165, y + (rowH - 2) * 0.72);
      ctx.fillStyle = fail ? C.fault : C.ok; ctx.fillText(e.obj === 0 ? "FREE f" : fail ? "MISMATCH" : "EXACT n", rx + rw - 88, y + (rowH - 2) * 0.72);
    });

    // Right Bottom: Extracted (...) Tj Text Stream
    const ty0 = py + xh + 8, th = py + ph - ty0;
    panel(rx, ty0, rw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`EXTRACTED TEXT STREAM (${p.extractedRuns} Tj RUNS)`, rx + 12, ty0 + 18);
    p.extractedText.split("\n").slice(0, 5).forEach((ln, i) => {
      ctx.fillStyle = i === 0 ? C.ok : C.ink; ctx.fillText(`> ${ln}`, rx + 14, ty0 + 38 + i * 18);
    });
  }

  function drawColor() {
    const cl = readColor();
    ctx.fillStyle = C.ink; ctx.font = DISPLAY;
    ctx.fillText(`COLOR SCIENCE  ·  ${cl.spaceName.toUpperCase()} → sRGB OKLCH  ·  TM=${cl.toneMapName.toUpperCase()} (${cl.exposureEv >= 0 ? "+" : ""}${cl.exposureEv} EV)`, 16, 26);
    ctx.fillStyle = cl.wcagAA ? C.ok : C.warn; ctx.font = MONO_SM;
    ctx.fillText(`OKLCH=(L:${cl.oklchL}, C:${cl.oklchCIn}→${cl.oklchCMapped})  ΔE2000=${cl.deltaE2000Mapped} (clip=${cl.deltaE2000Clipped})  WCAG=${cl.wcagRatio}:1 (${cl.wcagAAA ? "AAA" : cl.wcagAA ? "AA" : "FAIL"})  APCA Lc=${cl.apcaLc}`, 16, 44);

    // Top Left: OKLCH Gamut Mapping Swatches + CIE xy Gamut Triangle
    const ty = 56, th = Math.floor((H - 92) * 0.52), lw = Math.floor((W - 40) * 0.52);
    panel(16, ty, lw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`GAMUT MAP (${cl.spaceName} → sRGB) · ${cl.inSrgbGamut ? "IN GAMUT" : "OUT-OF-GAMUT CHROMA SEARCH"}`, 28, ty + 18);
    const swW = Math.floor((lw - 180) * 0.48), swH = th - 76;
    ctx.fillStyle = rgbCss(...cl.clipSrgb); ctx.fillRect(28, ty + 28, swW, swH);
    ctx.strokeStyle = C.rule; ctx.strokeRect(28, ty + 28, swW, swH);
    ctx.fillStyle = C.sec; ctx.fillText(`Naive Clip (ΔE ${cl.deltaE2000Clipped})`, 28, ty + swH + 44);
    ctx.fillStyle = rgbCss(...cl.mappedSrgb); ctx.fillRect(36 + swW, ty + 28, swW, swH);
    ctx.strokeStyle = C.ok; ctx.strokeRect(36 + swW, ty + 28, swW, swH);
    ctx.fillStyle = C.ok; ctx.fillText(`OKLCH Map (ΔE ${cl.deltaE2000Mapped})`, 36 + swW, ty + swH + 44);
    ctx.fillStyle = C.muted; ctx.fillText(`Lab=(${cl.srcLab.join(", ")})  C: ${cl.oklchCIn}→${cl.oklchCMapped}`, 28, ty + th - 10);

    // Mini CIE 1931 xy diagram inside right side of Top Left panel
    const cx0 = lw - 122, cy0 = ty + 28, cs = Math.min(126, th - 44);
    ctx.fillStyle = C.bed; ctx.fillRect(cx0, cy0, cs, cs); ctx.strokeStyle = "#22282d"; ctx.strokeRect(cx0, cy0, cs, cs);
    const mx = (x) => cx0 + (x / 0.8) * cs, my = (y) => cy0 + cs - (y / 0.9) * cs;
    const tri = (pts, col) => {
      ctx.strokeStyle = col; ctx.beginPath();
      pts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(mx(x), my(y)); else ctx.lineTo(mx(x), my(y)); });
      ctx.closePath(); ctx.stroke();
    };
    tri([[0.708, 0.292], [0.170, 0.797], [0.131, 0.046]], "#505d66"); // Rec.2020
    tri([[0.680, 0.320], [0.265, 0.690], [0.150, 0.060]], C.info);    // P3
    tri([[0.640, 0.330], [0.300, 0.600], [0.150, 0.060]], C.ok);      // sRGB
    ctx.strokeStyle = C.signal; ctx.beginPath(); ctx.moveTo(mx(cl.srcXy[0]), my(cl.srcXy[1])); ctx.lineTo(mx(cl.mappedXy[0]), my(cl.mappedXy[1])); ctx.stroke();
    ctx.fillStyle = C.signal; ctx.beginPath(); ctx.arc(mx(cl.srcXy[0]), my(cl.srcXy[1]), 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.ok; ctx.beginPath(); ctx.arc(mx(cl.mappedXy[0]), my(cl.mappedXy[1]), 3.5, 0, Math.PI * 2); ctx.fill();

    // Top Right: 4 HDR Filmic Tone-Mappers Curve Comparison
    const rx = 24 + lw, rw = W - rx - 16;
    panel(rx, ty, rw, th, C.face, C.rule);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`4 HDR FILMIC TONE-MAPPERS (0..12x · active=${cl.toneMapName})`, rx + 12, ty + 18);
    const gx = rx + 16, gy = ty + 28, gw = rw - 32, gh = th - 54;
    ctx.strokeStyle = "#1f2428"; ctx.strokeRect(gx, gy, gw, gh);
    const curves = f32(OFF.CLR_CURVE, 256);
    const tmCols = [C.muted, C.signal, C.info, C.ok];
    for (let op = 0; op < 4; op++) {
      ctx.strokeStyle = tmCols[op]; ctx.lineWidth = op === cl.toneMapOp ? 2.5 : 1.1; ctx.beginPath();
      for (let i = 0; i < 64; i++) {
        const x = gx + (i / 63) * gw, y = gy + gh - Math.max(0, Math.min(1, curves[op * 64 + i])) * (gh - 4);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    CL_TMOPS.forEach((nm, i) => {
      ctx.fillStyle = tmCols[i]; ctx.fillText(`${i === cl.toneMapOp ? "*" : ""}${nm.split(" ")[0]}`, gx + i * (gw / 4), ty + th - 10);
    });

    // Bottom: WCAG 2.1 + APCA-W3 Live Contrast Specimen & Report
    const by = ty + th + 8, bh = H - by - 26;
    panel(16, by, W - 32, bh, C.face, cl.wcagAA ? C.ok : C.fault);
    ctx.fillStyle = C.muted; ctx.font = MONO_SM;
    ctx.fillText(`WCAG 2.1 + APCA-W3 (0.0.98G-4g) PERCEPTUAL CONTRAST SPECIMEN`, 28, by + 18);
    const spW = Math.floor((W - 64) * 0.52);
    ctx.fillStyle = rgbCss(...cl.bgSrgb); ctx.fillRect(28, by + 28, spW, bh - 42);
    ctx.strokeStyle = C.rule; ctx.strokeRect(28, by + 28, spW, bh - 42);
    ctx.fillStyle = rgbCss(...cl.fgSrgb);
    ctx.font = '600 22px "IBM Plex Sans Condensed", sans-serif';
    ctx.fillText("PostIndustrial Contrast Specimen AaBb 0123", 42, by + 64);
    ctx.font = '12px "JetBrains Mono", monospace';
    ctx.fillText(`FG L=${cl.fgLightness}% on BG L=${cl.bgLightness}% · Polarity: ${cl.apcaLc >= 0 ? "Dark-on-Light (+Lc)" : "Light-on-Dark (-Lc)"}`, 42, by + 92);

    const mx0 = 42 + spW, mw = W - mx0 - 26;
    const rows = [
      ["WCAG 2.1 Ratio", `${cl.wcagRatio} : 1`, cl.wcagAA ? C.ok : C.fault],
      ["WCAG AA / AAA", `${cl.wcagAA ? "AA PASS" : "AA FAIL"}  ·  ${cl.wcagAAA ? "AAA PASS" : "AAA FAIL"}`, cl.wcagAAA ? C.ok : cl.wcagAA ? C.warn : C.fault],
      ["APCA Lc", `${cl.apcaLc >= 0 ? "+" : ""}${cl.apcaLc} Lc  (|Lc| ${Math.abs(cl.apcaLc) >= 60 ? "BODY OK" : Math.abs(cl.apcaLc) >= 45 ? "LARGE OK" : "LOW"})`, Math.abs(cl.apcaLc) >= 60 ? C.ok : C.warn],
      ["HDR 4x Output", `${cl.toneMapName}: ${cl.toneMapPeak4x}`, C.info],
    ];
    rows.forEach(([k, v, col], i) => {
      const y = by + 44 + i * Math.min(28, (bh - 46) / 4);
      ctx.fillStyle = C.muted; ctx.fillText(k, mx0, y);
      ctx.fillStyle = col; ctx.fillText(v, mx0 + Math.min(130, mw * 0.42), y);
    });
  }

  function render() {
    if (!ctx || !wasm) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGridBg();
    const mode = getModeRaw();
    if (mode === 0) drawCv();
    else if (mode === 1) drawQr();
    else if (mode === 2) drawPdf();
    else drawColor();
    ctx.font = MONO_SM; ctx.fillStyle = C.muted;
    ctx.fillText(`mode=${MODES[mode]}   edges=${edges}   hash=${hex32(getHashRaw())}   imports=${importCount}`, 16, H - 10);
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

    bindSel("ctl-cv-scene", "cv_scene"); bindSel("ctl-cv-view", "cv_view");
    bindSel("ctl-cv-morph", "cv_morph"); bindSel("ctl-cv-blur", "cv_blur");
    bind("ctl-cv-clo", "cv_clo"); bind("ctl-cv-chi", "cv_chi"); bind("ctl-cv-fth", "cv_fth");
    $("btn-cv-eq").addEventListener("click", () => dispatch("cv_eq"));
    $("btn-cv-conn").addEventListener("click", () => dispatch("cv_conn"));
    $("btn-cv-haze").addEventListener("click", () => dispatch("cv_haze"));

    bindSel("ctl-qr-preset", "qr_preset"); bindSel("ctl-qr-ec", "qr_ec");
    bind("ctl-qr-err", "qr_inj_err"); bind("ctl-qr-fl", "qr_fmt_fl"); bind("ctl-qr-mask", "qr_mask_ovr");
    $("btn-qr-apply").addEventListener("click", () => evalQr($("ctl-qr-text").value, $("ctl-ean").value, $("ctl-c128").value));
    $("ctl-ean").addEventListener("change", () => evalQr($("ctl-qr-text").value, $("ctl-ean").value, $("ctl-c128").value));
    $("ctl-c128").addEventListener("change", () => evalQr($("ctl-qr-text").value, $("ctl-ean").value, $("ctl-c128").value));
    $("btn-qr-rec").addEventListener("click", () => dispatch("qr_rec"));
    $("btn-qr-over").addEventListener("click", () => dispatch("qr_over"));
    $("btn-qr-bch").addEventListener("click", () => dispatch("qr_bch"));

    bindSel("ctl-pdf-preset", "pdf_preset"); bindSel("ctl-pdf-tamper", "pdf_tamper");
    bindSel("ctl-pdf-page", "pdf_page"); bindSel("ctl-pdf-font", "pdf_font");
    $("btn-pdf-apply").addEventListener("click", () => evalPdf($("ctl-pdf-title").value));
    $("btn-pdf-clean").addEventListener("click", () => dispatch("pdf_clean"));
    $("btn-pdf-xref").addEventListener("click", () => dispatch("pdf_xref"));
    $("btn-pdf-hdr").addEventListener("click", () => dispatch("pdf_hdr"));
    $("btn-pdf-dl").addEventListener("click", downloadPdf);

    bindSel("ctl-cl-preset", "cl_preset"); bindSel("ctl-cl-space", "cl_space"); bindSel("ctl-cl-tmop", "cl_tmop");
    bind("ctl-cl-hue", "cl_hue"); bind("ctl-cl-sat", "cl_sat"); bind("ctl-cl-exp", "cl_exp");
    bind("ctl-cl-fgl", "cl_fg_l"); bind("ctl-cl-bgl", "cl_bg_l");
    $("btn-cl-p3").addEventListener("click", () => dispatch("cl_p3"));
    $("btn-cl-2020").addEventListener("click", () => dispatch("cl_2020"));
    $("btn-cl-swap").addEventListener("click", () => dispatch("cl_swap"));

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
      if ((Math.round(tel()[T.FRAME]) % 8) === 0) syncDom();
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
      const resp = await fetch("vision_doc_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      attachWasm(await resp.arrayBuffer());
      const urlMode = qs.get("mode");
      if (urlMode !== null && /^[0-3]$/.test(urlMode)) wasm.set_param(98, Number(urlMode));
      if (reducedMotion) wasm.set_param(99, 0);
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
