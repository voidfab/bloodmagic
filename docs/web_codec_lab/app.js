(() => {
  "use strict";

  const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const stage = $("stage");
  const ctx = stage && stage.getContext ? stage.getContext("2d") : null;

  const IMG_W = 48, IMG_H = 32;
  const OFF = {
    SNAP: 256,
    FB_L: 320 * 4,
    FB_R: 1856 * 4,
    LZ_MODES: 3400 * 4,
    LZ_TOKS: 3440 * 4,
    LZ_SRC: 18432,
    ANS_SYM: 4800 * 4,
    ANS_TANS: 4864 * 4,
    ANS_CURVE: 5120 * 4,
    BWT_SA: 5800 * 4,
    BWT_L: 5864 * 4,
    BWT_MTF: 5928 * 4,
    BWT_STAGES: 5992 * 4,
    BWT_SRC: 24576,
    BWT_ROTS: 24832,
    WAV_RD: 12744 * 4,
    WAV_SUB: 12800 * 4,
  };

  const MODES = ["lz77_dp", "ans_entropy", "bwt_mtf_rle0", "wavelet_codec"];
  const LZ_CORPORA = ["JSON", "CODE", "RLE", "TELEMETRY"];
  const LZ_PARSERS = ["GREEDY", "LAZY", "OPTIMAL DP", "DICT + DP"];
  const ANS_MODELS = ["Skewed Binary", "Geometric-8", "Bi-State 4", "Telemetry Tail"];
  const BWT_CORPORA = ["FIBONACCI", "PROSE", "DNA", "JSON"];
  const WAV_FILTERS = ["CDF 5/3", "CDF 9/7"];
  const WAV_SCENES = ["Zone Plate", "Step Bars", "Radial Terrain", "Chirp Grid"];

  const G = {
    MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
    SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12, LZ_SRC_LEN: 14, BWT_SRC_LEN: 15,
    LZ_CORPUS: 16, LZ_PARSER: 17, ANS_SKEW: 18, ANS_MARKOV: 19, ANS_MODEL: 20,
    BWT_CORPUS: 21, WAV_BPP: 22, WAV_FILTER: 23, WAV_LOSSLESS: 24, WAV_SCENE: 25,
    LZ_RAW_B: 32, LZ_OUT_B: 33, LZ_RATIO: 34, LZ_MATCHES: 35, LZ_LITS: 36, LZ_AVG_LEN: 37, LZ_DICT_HITS: 38, LZ_TOKS: 39,
    ANS_HX: 40, ANS_RANS: 41, ANS_TANS: 42, ANS_HUFF: 43, ANS_ORD1: 44, ANS_GAIN: 45, ANS_OVERHEAD: 46, ANS_STATES: 47,
    BWT_PIDX: 48, BWT_RUNS: 49, BWT_ZERO_PCT: 50, BWT_RLE_SYMS: 51, BWT_RAW_ENT: 52, BWT_MTF_ENT: 53, BWT_RLE_ENT: 54, BWT_RT_OK: 55,
    WAV_PSNR: 56, WAV_SSIM: 57, WAV_MSE: 58, WAV_NZ: 59, WAV_EFF_BPP: 60, WAV_MAX_ERR: 61, WAV_QSTEP: 62, WAV_LEVELS: 63,
  };

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
  };
  const MONO = '10px "JetBrains Mono", ui-monospace, monospace';
  const MONO_B = '600 10.5px "JetBrains Mono", ui-monospace, monospace';

  let wasm = null, memory = null;
  let basePtr = 0, snapPtr = 0, lzPtr = 0, bwtPtr = 0;
  let wasmBytes = 0, importCount = 0, exportCount = 0;
  let W = 960, H = 600, dpr = 1, lastTs = 0, reducedMotion = false;

  const offCanvas = document.createElement("canvas");
  offCanvas.width = IMG_W; offCanvas.height = IMG_H;
  const offCtx = offCanvas.getContext("2d");

  const gU32 = () => new Uint32Array(memory.buffer, basePtr, 64);
  const gF32 = () => new Float32Array(memory.buffer, basePtr, 64);
  const hex32 = (v) => "0x" + (v >>> 0).toString(16).padStart(8, "0");
  const readUtf8 = (ptr, len) => len ? new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, ptr, len)) : "";
  const readSnap = () => readUtf8(snapPtr, gU32()[G.SNAP_LEN]) || "{}";
  const setText = (id, t) => { const e = $(id); if (e) e.textContent = t; };
  const setVal = (id, v) => { const e = $(id); if (e && String(e.value) !== String(v)) e.value = v; };
  const toggleCls = (id, c, on) => { const e = $(id); if (e) e.classList.toggle(c, Boolean(on)); };

  function buildState() {
    const snap = JSON.parse(readSnap());
    const u = gU32(), f = gF32();
    return {
      ...snap,
      hash: hex32(wasm.get_hash()),
      imports: importCount,
      exports: exportCount,
      wasm_bytes: wasmBytes,
      telemetry: {
        lz_out_b: u[G.LZ_OUT_B],
        lz_ratio: Number(f[G.LZ_RATIO].toFixed(2)),
        ans_hx: Number(f[G.ANS_HX].toFixed(3)),
        ans_tans: Number(f[G.ANS_TANS].toFixed(3)),
        ans_huff: Number(f[G.ANS_HUFF].toFixed(3)),
        ans_overhead: Number(f[G.ANS_OVERHEAD].toFixed(4)),
        bwt_runs: u[G.BWT_RUNS],
        bwt_zero_pct: Number(f[G.BWT_ZERO_PCT].toFixed(1)),
        bwt_rt_ok: u[G.BWT_RT_OK],
        wav_psnr: Number(f[G.WAV_PSNR].toFixed(2)),
        wav_ssim: Number(f[G.WAV_SSIM].toFixed(4)),
        wav_max_err: u[G.WAV_MAX_ERR],
        slab_kib: u[G.SLAB_KIB],
      },
    };
  }

  function syncDom() {
    const u = gU32(), f = gF32();
    const mode = u[G.MODE], lzc = u[G.LZ_CORPUS], lzp = u[G.LZ_PARSER];
    const ansM = u[G.ANS_MODEL], bwtc = u[G.BWT_CORPUS];
    const wfilt = u[G.WAV_FILTER], wll = u[G.WAV_LOSSLESS], wsc = u[G.WAV_SCENE];
    const slab = u[G.SLAB_KIB], fps = f[G.RENDER_FPS];

    setText("b-hash", hex32(u[G.HASH]));
    setText("b-slab", `${slab} KiB · ${u[G.HEAP_ALLOCS]} allocs`);
    setText("ctl-sub", "mode=" + MODES[mode]);
    for (let i = 0; i < 4; i++) {
      toggleCls("mode-" + i, "active", i === mode);
      const t = $("mode-" + i); if (t) t.setAttribute("aria-selected", String(i === mode));
      toggleCls("btn-lzc-" + i, "active", i === lzc);
      toggleCls("btn-lzp-" + i, "active", i === lzp);
      toggleCls("btn-bwt-" + i, "active", i === bwtc);
    }
    toggleCls("btn-wf-0", "active", wfilt === 0 && !wll);
    toggleCls("btn-wf-1", "active", wfilt === 1 && !wll);
    toggleCls("btn-wll", "active", wll !== 0);
    setText("btn-run", u[G.RUN] ? "Pause" : "Run");

    setVal("ctl-skew", f[G.ANS_SKEW].toFixed(2));
    setVal("ctl-markov", f[G.ANS_MARKOV].toFixed(2));
    setVal("ctl-ans-model", ansM);
    setVal("ctl-bpp", f[G.WAV_BPP].toFixed(2));
    setVal("ctl-wav-scene", wsc);

    setText("v-lz-corpus", LZ_CORPORA[lzc]);
    setText("v-lz-parser", LZ_PARSERS[lzp]);
    setText("v-skew", Math.round(f[G.ANS_SKEW] * 100) + "%");
    setText("v-markov", f[G.ANS_MARKOV].toFixed(2));
    setText("v-bwt-corpus", BWT_CORPORA[bwtc]);
    setText("v-bpp", wll ? "LOSSLESS" : `${f[G.WAV_BPP].toFixed(2)} BPP`);
    setText("v-wav-filt", wll ? "CDF 5/3 · LOSSLESS" : `${WAV_FILTERS[wfilt]} · LOSSY`);

    const banner = $("mode-banner");
    if (banner) {
      let cls = "info-banner";
      if (mode === 0) {
        cls = "ok-banner";
        setText("banner-text", `LZ77 + DP — ${LZ_CORPORA[lzc]} via ${LZ_PARSERS[lzp]} · ${u[G.LZ_RAW_B]}B → ${u[G.LZ_OUT_B]}B (${f[G.LZ_RATIO].toFixed(2)}×) · ${u[G.LZ_MATCHES]} matches (avg ${f[G.LZ_AVG_LEN].toFixed(1)}B) · ${u[G.LZ_DICT_HITS]} dict hits`);
        setText("banner-right", `${f[G.LZ_RATIO].toFixed(2)}× · ${u[G.LZ_OUT_B]}B`);
      } else if (mode === 1) {
        cls = f[G.ANS_OVERHEAD] < 0.05 ? "ok-banner" : "warn-banner";
        setText("banner-text", `rANS / tANS — Skew ${Math.round(f[G.ANS_SKEW] * 100)}% (${ANS_MODELS[ansM]}) · H(X)=${f[G.ANS_HX].toFixed(3)} · rANS=${f[G.ANS_RANS].toFixed(3)} · tANS=${f[G.ANS_TANS].toFixed(3)} (+${f[G.ANS_OVERHEAD].toFixed(3)}) vs Huff=${f[G.ANS_HUFF].toFixed(3)} b/sym`);
        setText("banner-right", `OVERHEAD +${f[G.ANS_OVERHEAD].toFixed(3)} < 0.05`);
      } else if (mode === 2) {
        cls = u[G.BWT_RT_OK] ? "ok-banner" : "fault-banner";
        setText("banner-text", `BWT + MTF + RLE0 — ${BWT_CORPORA[bwtc]} · ${u[G.BWT_RUNS]} BWT runs (pidx=${u[G.BWT_PIDX]}) · MTF zeros=${f[G.BWT_ZERO_PCT].toFixed(1)}% · Entropy ${f[G.BWT_RAW_ENT].toFixed(2)} → ${f[G.BWT_MTF_ENT].toFixed(2)} → ${f[G.BWT_RLE_ENT].toFixed(2)} b/B`);
        setText("banner-right", u[G.BWT_RT_OK] ? "INVERSE BWT EXACT" : "RT ERR");
      } else {
        cls = wll ? "ok-banner" : "";
        setText("banner-text", `CDF ${wll ? "5/3 LOSSLESS" : WAV_FILTERS[wfilt]} 3-LEVEL WAVELET — ${WAV_SCENES[wsc]} @ ${wll ? "LOSSLESS" : f[G.WAV_BPP].toFixed(2) + " bpp"} · PSNR=${f[G.WAV_PSNR].toFixed(2)} dB · SSIM=${f[G.WAV_SSIM].toFixed(4)} · NZ=${u[G.WAV_NZ]}/1536 · MaxErr=${u[G.WAV_MAX_ERR]}`);
        setText("banner-right", wll ? "MAX ERR = 0 (EXACT)" : `${f[G.WAV_PSNR].toFixed(1)} dB · SSIM ${f[G.WAV_SSIM].toFixed(3)}`);
      }
      banner.className = "status-banner" + (cls ? " " + cls : "");
    }

    if (mode === 0) {
      setText("k0-k", "LZ77 Output & Ratio"); setText("k0-v", `${u[G.LZ_OUT_B]}B / ${u[G.LZ_RAW_B]}B (${f[G.LZ_RATIO].toFixed(2)}×)`);
      setText("k1-k", "Matches & Literals"); setText("k1-v", `${u[G.LZ_MATCHES]} matches · ${u[G.LZ_LITS]} lits`);
      setText("k2-k", "Avg Len & Dict Hits"); setText("k2-v", `${f[G.LZ_AVG_LEN].toFixed(2)}B avg · ${u[G.LZ_DICT_HITS]} dict`);
    } else if (mode === 1) {
      setText("k0-k", "H(X) vs rANS / tANS"); setText("k0-v", `${f[G.ANS_HX].toFixed(3)} / ${f[G.ANS_RANS].toFixed(3)} / ${f[G.ANS_TANS].toFixed(3)}`);
      setText("k1-k", "Huffman vs ANS Gap"); setText("k1-v", `${f[G.ANS_HUFF].toFixed(3)} (+${(f[G.ANS_HUFF] - f[G.ANS_TANS]).toFixed(3)} b)`);
      setText("k2-k", "Order-1 Markov Gain"); setText("k2-v", `${f[G.ANS_ORD1].toFixed(3)} b (-${f[G.ANS_GAIN].toFixed(3)} gain)`);
    } else if (mode === 2) {
      setText("k0-k", "BWT Clustering"); setText("k0-v", `${u[G.BWT_RUNS]} runs · pidx=${u[G.BWT_PIDX]}`);
      setText("k1-k", "MTF Zero Density"); setText("k1-v", `${f[G.BWT_ZERO_PCT].toFixed(1)}% zeros · ${u[G.BWT_RLE_SYMS]} RLE`);
      setText("k2-k", "Entropy Collapse"); setText("k2-v", `${f[G.BWT_RAW_ENT].toFixed(2)} → ${f[G.BWT_RLE_ENT].toFixed(2)} b/B`);
    } else {
      setText("k0-k", "PSNR & SSIM"); setText("k0-v", `${f[G.WAV_PSNR].toFixed(2)} dB · ${f[G.WAV_SSIM].toFixed(4)}`);
      setText("k1-k", "Kept Wavelet Coeffs"); setText("k1-v", `${u[G.WAV_NZ]}/1536 (${(u[G.WAV_NZ] * 100 / 1536).toFixed(1)}%)`);
      setText("k2-k", "Bitrate & Max Err"); setText("k2-v", `${f[G.WAV_EFF_BPP].toFixed(2)} bpp · err≤${u[G.WAV_MAX_ERR]}`);
    }
    setText("k3-k", "Static Slab & FPS");
    setText("k3-v", `${slab} KiB (0 alloc) · ${fps.toFixed(1)} FPS`);
  }

  function box(x, y, w, h, title, right) {
    ctx.fillStyle = C.face; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = C.rule; ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.fillStyle = C.raised; ctx.fillRect(x + 1, y + 1, w - 2, 19);
    ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.textAlign = "left";
    ctx.fillText(title, x + 8, y + 14);
    if (right) {
      ctx.fillStyle = C.signal; ctx.font = MONO; ctx.textAlign = "right";
      ctx.fillText(right, x + w - 8, y + 14);
      ctx.textAlign = "left";
    }
  }

  function blitFb(offBytes, x, y, w, h) {
    const view = new Uint8ClampedArray(memory.buffer, basePtr + offBytes, IMG_W * IMG_H * 4);
    const img = new ImageData(new Uint8ClampedArray(view), IMG_W, IMG_H);
    offCtx.putImageData(img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offCanvas, x, y, w, h);
    ctx.restore();
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function drawLzStage(x, y, w, h) {
    const u = gU32();
    const modesU = new Uint32Array(memory.buffer, basePtr + OFF.LZ_MODES, 32);
    const modesF = new Float32Array(memory.buffer, basePtr + OFF.LZ_MODES, 32);
    const toks = new Uint32Array(memory.buffer, basePtr + OFF.LZ_TOKS, 96 * 4);
    const rawStr = readUtf8(lzPtr + 64, u[G.LZ_SRC_LEN]);
    const ntok = Math.min(96, u[G.LZ_TOKS]);
    const activeParser = u[G.LZ_PARSER];
    const gap = 8, topH = 104, midH = Math.floor((h - topH - gap * 2) * 0.54), botH = h - topH - midH - gap * 2;

    // Top: Live Token Stream pills (Literals vs Window Matches vs Pre-Trained Dict Matches)
    box(x, y, w, topH, `LZ77 SLIDING-WINDOW TOKEN STREAM // ${LZ_CORPORA[u[G.LZ_CORPUS]]} · ${LZ_PARSERS[activeParser]}`, `${ntok} TOKENS`);
    let cx = x + 10, cy = y + 36;
    ctx.font = MONO;
    for (let i = 0; i < ntok; i++) {
      const k = toks[i * 4], pos = toks[i * 4 + 1], len = toks[i * 4 + 2], dist = toks[i * 4 + 3];
      const txt = k === 0
        ? (rawStr.slice(pos, pos + 1).replace(/\n/g, "\\n") || "·")
        : `${k === 2 ? "D" : "M"}<${dist},${len}>`;
      const tw = ctx.measureText(txt).width + 8;
      if (cx + tw > x + w - 12) { cx = x + 10; cy += 20; }
      if (cy > y + topH - 6) break;
      ctx.fillStyle = k === 2 ? "#11281c" : (k === 1 ? "#2b160f" : C.bed);
      ctx.fillRect(cx, cy - 11, tw, 15);
      ctx.strokeStyle = k === 2 ? C.ok : (k === 1 ? C.signal : C.rule);
      ctx.strokeRect(cx + 0.5, cy - 10.5, tw - 1, 14);
      ctx.fillStyle = k === 2 ? C.ok : (k === 1 ? C.signal : C.sec);
      ctx.fillText(txt, cx + 4, cy);
      cx += tw + 4;
    }

    // Middle: Left = Sliding-Window Token Slab FB_L, Right = Match Distance/Length Scatter FB_R
    const my = y + topH + gap;
    const lw = Math.floor((w - gap) * 0.55), rw = w - lw - gap;
    box(x, my, lw, midH, "BYTE-SPAN COVERAGE MAP (LIT / WINDOW / DICT)", "48×32 SLAB");
    blitFb(OFF.FB_L, x + 8, my + 26, lw - 16, midH - 34);

    const rx = x + lw + gap;
    box(rx, my, rw, midH, "MATCH DISTANCE × LENGTH HEAT + MODE BARS", "LIVE SLAB");
    blitFb(OFF.FB_R, rx + 8, my + 26, rw - 16, midH - 34);

    // Bottom: 4-Parser Comparison Cards (Greedy vs Lazy vs OptimalDp vs Dict+DP)
    const by = my + midH + gap;
    box(x, by, w, botH, `PARSER BENCHMARK (${u[G.LZ_RAW_B]}B RAW INPUT + 64B DOMAIN DICT)`, "LOWER BYTES = BETTER");
    const cw = Math.floor((w - 24 - 3 * 8) / 4);
    for (let i = 0; i < 4; i++) {
      const o = i * 8;
      const ob = modesU[o], mat = modesU[o + 1], lits = modesU[o + 2], avgL = modesF[o + 3], rat = modesF[o + 4], sav = modesF[o + 5], dh = modesU[o + 7];
      const bx = x + 12 + i * (cw + 8), bby = by + 26, bh = botH - 34;
      const act = i === activeParser;
      ctx.fillStyle = act ? "#221410" : C.bed; ctx.fillRect(bx, bby, cw, bh);
      ctx.strokeStyle = act ? C.signal : C.rule; ctx.strokeRect(bx + 0.5, bby + 0.5, cw - 1, bh - 1);
      ctx.fillStyle = act ? C.signal : C.ink; ctx.font = MONO_B;
      ctx.fillText(LZ_PARSERS[i], bx + 8, bby + 16);
      ctx.fillStyle = C.ok; ctx.textAlign = "right";
      ctx.fillText(`${rat.toFixed(2)}×`, bx + cw - 8, bby + 16);
      ctx.textAlign = "left";
      ctx.fillStyle = C.ink; ctx.font = MONO;
      ctx.fillText(`${ob}B (${sav.toFixed(1)}% saved)`, bx + 8, bby + 34);
      ctx.fillStyle = C.info;
      ctx.fillText(`M=${mat} L=${lits} avg=${avgL.toFixed(1)}B${i === 3 ? " d=" + dh : ""}`, bx + 8, bby + 50);
      const frac = Math.min(1, ob / Math.max(1, u[G.LZ_RAW_B]));
      ctx.fillStyle = C.raised; ctx.fillRect(bx + 8, bby + bh - 14, cw - 16, 7);
      ctx.fillStyle = i === 3 ? C.ok : (act ? C.signal : C.info);
      ctx.fillRect(bx + 8, bby + bh - 14, Math.max(3, (cw - 16) * frac), 7);
    }
  }

  function drawAnsStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const curve = new Float32Array(memory.buffer, basePtr + OFF.ANS_CURVE, 60);
    const symsU = new Uint32Array(memory.buffer, basePtr + OFF.ANS_SYM, 64);
    const symsF = new Float32Array(memory.buffer, basePtr + OFF.ANS_SYM, 64);
    const tans = new Uint32Array(memory.buffer, basePtr + OFF.ANS_TANS, 64 * 4);
    const gap = 8, topH = Math.floor(h * 0.56), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.54), rw = w - lw - gap;

    // Top-Left: Skew 50%..97% Rate Curves (Huffman vs tANS vs rANS vs H(X) vs Order-1)
    box(x, y, lw, topH, `ENTROPY RATE vs SKEW (50%–97%) // ${ANS_MODELS[u[G.ANS_MODEL]]}`, `tANS +${f[G.ANS_OVERHEAD].toFixed(3)} b/sym`);
    const gx = x + 38, gy = y + 30, gw = lw - 52, gh = topH - 58;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    let maxY = 1.2;
    for (let i = 0; i < 10; i++) maxY = Math.max(maxY, curve[i * 6 + 4] + 0.15);
    const plotSeries = (fieldIdx, col, dash) => {
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 2;
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const px = gx + (i / 9) * gw;
        const py = gy + gh - (curve[i * 6 + fieldIdx] / maxY) * (gh - 8) - 4;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke(); ctx.restore();
    };
    plotSeries(4, C.fault, null);
    plotSeries(3, C.signal, null);
    plotSeries(1, C.info, [4, 3]);
    plotSeries(5, C.ok, null);
    const curX = gx + ((f[G.ANS_SKEW] - 0.50) / 0.47) * gw;
    ctx.strokeStyle = C.warn; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(curX, gy); ctx.lineTo(curX, gy + gh); ctx.stroke();
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText(`${maxY.toFixed(1)}b`, x + 6, gy + 10);
    ctx.fillText("0.0b", x + 6, gy + gh);
    ctx.fillText("50%", gx, y + topH - 12);
    ctx.fillText("75%", gx + gw * 0.52, y + topH - 12);
    ctx.fillText("97%", gx + gw - 20, y + topH - 12);
    ctx.fillStyle = C.fault; ctx.fillText("■ Huff", gx + 48, y + topH - 12);
    ctx.fillStyle = C.signal; ctx.fillText("■ rANS/tANS", gx + 96, y + topH - 12);
    ctx.fillStyle = C.info; ctx.fillText("┄ H(X)", gx + 174, y + topH - 12);
    ctx.fillStyle = C.ok; ctx.fillText("■ Ord-1", gx + 224, y + topH - 12);

    // Top-Right: Live 64-State tANS Transition Matrix (8x8 table)
    const rx = x + lw + gap;
    box(rx, y, rw, topH, "LIVE 64-STATE tANS (FSE) TRANSITION TABLE", "64 STATES · SPREAD +43");
    const cellW = Math.floor((rw - 24) / 8), cellH = Math.floor((topH - 42) / 8);
    const pal = [C.signal, C.ok, C.info, C.warn, "#d89be8", "#ff9d76", "#88c0d0", "#a3be8c"];
    for (let s = 0; s < 64; s++) {
      const sym = tans[s * 4 + 1], nb = tans[s * 4 + 2];
      const cx0 = rx + 12 + (s % 8) * cellW, cy0 = y + 28 + Math.floor(s / 8) * cellH;
      ctx.fillStyle = C.bed; ctx.fillRect(cx0, cy0, cellW - 2, cellH - 2);
      ctx.strokeStyle = pal[sym % 8]; ctx.strokeRect(cx0 + 0.5, cy0 + 0.5, cellW - 3, cellH - 3);
      ctx.fillStyle = pal[sym % 8]; ctx.font = MONO_B;
      ctx.fillText(String.fromCharCode(65 + sym), cx0 + 4, cy0 + 12);
      ctx.fillStyle = C.muted; ctx.font = MONO;
      ctx.fillText(`${nb}b`, cx0 + cellW - 18, cy0 + 12);
    }

    // Bottom-Left: Rate Breakdown Bars + Order-1 Markov Gain
    const by = y + topH + gap;
    box(x, by, lw, botH, "CODER RATE BREAKDOWN & ORDER-1 MARKOV GAIN", `GAIN -${f[G.ANS_GAIN].toFixed(3)} b/sym`);
    const rows = [
      ["SHANNON H(X)", f[G.ANS_HX], C.info],
      ["32-BIT rANS", f[G.ANS_RANS], C.signal],
      ["64-ST tANS", f[G.ANS_TANS], C.warn],
      ["HUFFMAN", f[G.ANS_HUFF], C.fault],
      ["ORDER-1 ANS", f[G.ANS_ORD1], C.ok],
    ];
    const maxB = Math.max(1.0, f[G.ANS_HUFF] * 1.05);
    const barW = lw - 185;
    rows.forEach((r, idx) => {
      const ry = by + 28 + idx * 24;
      if (ry + 16 > by + botH - 4) return;
      ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.fillText(r[0], x + 10, ry + 12);
      ctx.fillStyle = C.bed; ctx.fillRect(x + 102, ry, barW, 16);
      ctx.strokeStyle = C.rule; ctx.strokeRect(x + 102.5, ry + 0.5, barW - 1, 15);
      ctx.fillStyle = r[2]; ctx.fillRect(x + 103, ry + 1, Math.max(3, (r[1] / maxB) * (barW - 2)), 14);
      ctx.fillStyle = C.ink; ctx.font = MONO; ctx.textAlign = "right";
      ctx.fillText(`${r[1].toFixed(3)} b`, x + lw - 10, ry + 12);
      ctx.textAlign = "left";
    });

    // Bottom-Right: Symbol Distribution + Slab Framebuffer
    box(rx, by, rw, botH, "SYMBOL FREQUENCIES (M=64/4096) + SLAB FB", `${u[G.ANS_STATES]} STATES`);
    const fbW = Math.floor(rw * 0.44);
    blitFb(OFF.FB_L, rx + rw - fbW - 8, by + 26, fbW, botH - 34);
    ctx.font = MONO;
    for (let i = 0; i < 8; i++) {
      const o = i * 8;
      if (!symsU[o + 7]) break;
      const ry = by + 34 + i * 16;
      if (ry > by + botH - 6) break;
      ctx.fillStyle = pal[i % 8];
      ctx.fillText(`${String.fromCharCode(symsU[o + 6])} p=${(symsF[o + 2] * 100).toFixed(1)}% f=${symsU[o]} h=${symsU[o + 3]}b`, rx + 10, ry);
    }
  }

  function drawBwtStage(x, y, w, h) {
    const u = gU32();
    const stagesU = new Uint32Array(memory.buffer, basePtr + OFF.BWT_STAGES, 16);
    const stagesF = new Float32Array(memory.buffer, basePtr + OFF.BWT_STAGES, 16);
    const n = u[G.BWT_SRC_LEN];
    const bwtL = readUtf8(bwtPtr + 64, n);
    const gap = 8, topH = Math.floor(h * 0.60), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.48), rw = w - lw - gap;

    // Top-Left: Sorted BWT Suffix Rotations (Top 12) + Highlighted Last Column L
    box(x, y, lw, topH, `BWT SUFFIX-ROTATION CLUSTERING // ${BWT_CORPORA[u[G.BWT_CORPUS]]}`, `PIDX=${u[G.BWT_PIDX]} · ${u[G.BWT_RUNS]} RUNS`);
    ctx.font = MONO;
    const maxR = Math.min(12, Math.floor((topH - 48) / 17));
    for (let i = 0; i < maxR; i++) {
      const rot = readUtf8(basePtr + OFF.BWT_ROTS + i * 16, 16);
      const lch = bwtL[i] || " ";
      const ry = y + 36 + i * 17;
      ctx.fillStyle = i === u[G.BWT_PIDX] ? C.signal : C.muted;
      ctx.fillText(String(i).padStart(2, "0"), x + 10, ry);
      ctx.fillStyle = C.ink;
      ctx.fillText(rot, x + 32, ry);
      ctx.fillStyle = C.rule;
      ctx.fillText("│ L=", x + 152, ry);
      ctx.fillStyle = i > 0 && lch === bwtL[i - 1] ? C.ok : C.signal;
      ctx.font = MONO_B;
      ctx.fillText(lch, x + 184, ry);
      ctx.font = MONO;
    }
    ctx.fillStyle = C.info;
    ctx.fillText("L: " + bwtL.slice(0, 44), x + 10, y + topH - 10);

    // Top-Right: Two 48x32 Slab Framebuffers (Rotation Matrix + MTF Zero-Density Heatmap)
    const rx = x + lw + gap;
    const rTop = Math.floor((topH - gap) / 2), rBot = topH - rTop - gap;
    box(rx, y, rw, rTop, "BWT ROTATION MATRIX + L-COLUMN CLUSTERING", "48×32 SLAB");
    blitFb(OFF.FB_L, rx + 8, y + 24, rw - 16, rTop - 30);

    box(rx, y + rTop + gap, rw, rBot, "MTF ZERO-DENSITY HEATMAP (GREEN = ZERO BURST)", `${stagesF[10].toFixed(2)} b/B`);
    blitFb(OFF.FB_R, rx + 8, y + rTop + gap + 24, rw - 16, rBot - 30);

    // Bottom: 4-Stage Entropy Collapse Pipeline (Raw -> BWT -> MTF -> RLE-0)
    const by = y + topH + gap;
    box(x, by, w, botH, "STAGE-BY-STAGE ENTROPY COLLAPSE PIPELINE (RAW → BWT → MTF → BIJECTIVE RLE-0)", u[G.BWT_RT_OK] ? "LF-MAP INVERSE VERIFIED" : "VERIFY ERR");
    const stNames = ["01 RAW INPUT", "02 BWT (L-COL)", "03 MTF RANKS", "04 BIJECTIVE RLE-0"];
    const stCols = [C.muted, C.info, C.warn, C.ok];
    const cw = Math.floor((w - 24 - 3 * 8) / 4);
    const rawEnt = Math.max(0.2, stagesF[2]);
    for (let i = 0; i < 4; i++) {
      const o = i * 4;
      const len = stagesU[o], aux = stagesU[o + 1], ent = stagesF[o + 2], rat = stagesF[o + 3];
      const bx = x + 12 + i * (cw + 8), bby = by + 26, bh = botH - 34;
      ctx.fillStyle = C.bed; ctx.fillRect(bx, bby, cw, bh);
      ctx.strokeStyle = stCols[i]; ctx.strokeRect(bx + 0.5, bby + 0.5, cw - 1, bh - 1);
      ctx.fillStyle = stCols[i]; ctx.font = MONO_B;
      ctx.fillText(stNames[i], bx + 8, bby + 16);
      ctx.fillStyle = C.ink; ctx.font = MONO;
      ctx.fillText(`${ent.toFixed(2)} bits/byte`, bx + 8, bby + 36);
      ctx.fillStyle = C.sec;
      const meta = i === 0 ? `len=${len}B` : (i === 1 ? `runs=${aux} (${rat.toFixed(1)}×)` : (i === 2 ? `zeros=${aux}/${len}` : `syms=${len} (${rat.toFixed(1)}×)`));
      ctx.fillText(meta, bx + 8, bby + 53);
      const frac = Math.min(1, ent / rawEnt);
      ctx.fillStyle = C.raised; ctx.fillRect(bx + 8, bby + bh - 15, cw - 16, 7);
      ctx.fillStyle = stCols[i]; ctx.fillRect(bx + 8, bby + bh - 15, Math.max(3, (cw - 16) * frac), 7);
    }
  }

  function drawWavStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const rd = new Float32Array(memory.buffer, basePtr + OFF.WAV_RD, 32);
    const subF = new Float32Array(memory.buffer, basePtr + OFF.WAV_SUB, 16);
    const subU = new Uint32Array(memory.buffer, basePtr + OFF.WAV_SUB, 16);
    const gap = 8, topH = Math.floor(h * 0.56), botH = h - topH - gap;
    const pw = Math.floor((w - gap) / 2), pw2 = w - pw - gap;

    // Top-Left: 2D 3-Level Wavelet Subband Pyramid (FB_L)
    box(x, y, pw, topH, `2D 3-LEVEL WAVELET PYRAMID (${u[G.WAV_LOSSLESS] ? "CDF 5/3" : WAV_FILTERS[u[G.WAV_FILTER]]})`, "LL3 + HL/LH/HH 1..3");
    blitFb(OFF.FB_L, x + 8, y + 26, pw - 16, topH - 34);

    // Top-Right: Progressive Reconstructed 48x32 Image (FB_R)
    const rx = x + pw + gap;
    box(rx, y, pw2, topH, `PROGRESSIVE RECONSTRUCTION @ ${u[G.WAV_LOSSLESS] ? "LOSSLESS" : f[G.WAV_BPP].toFixed(2) + " BPP"}`, `PSNR ${f[G.WAV_PSNR].toFixed(1)} dB`);
    blitFb(OFF.FB_R, rx + 8, y + 26, pw2 - 16, topH - 34);

    // Bottom-Left: Live PSNR & SSIM Rate-Distortion Curve (0.25..4.00 bpp)
    const by = y + topH + gap;
    box(x, by, pw, botH, "RATE-DISTORTION CURVE (PSNR dB & SSIM vs BPP)", `SSIM ${f[G.WAV_SSIM].toFixed(4)}`);
    const gx = x + 38, gy = by + 28, gw = pw - 52, gh = botH - 52;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    const mapX = (bpp) => gx + ((bpp - 0.25) / 3.75) * gw;
    const mapP = (psnr) => gy + gh - (Math.min(60, Math.max(10, psnr)) - 10) / 50 * (gh - 8) - 4;
    const mapS = (ssim) => gy + gh - Math.min(1, Math.max(0.3, ssim) - 0.3) / 0.7 * (gh - 8) - 4;

    ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const px = mapX(rd[i * 4]), py = mapP(rd[i * 4 + 1]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = C.ok; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const px = mapX(rd[i * 4]), py = mapS(rd[i * 4 + 2]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

    if (!u[G.WAV_LOSSLESS]) {
      const mx = mapX(f[G.WAV_BPP]);
      ctx.strokeStyle = C.warn; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(mx, gy); ctx.lineTo(mx, gy + gh); ctx.stroke();
      ctx.fillStyle = C.signal; ctx.fillRect(mx - 3, mapP(f[G.WAV_PSNR]) - 3, 6, 6);
      ctx.fillStyle = C.ok; ctx.fillRect(mx - 3, mapS(f[G.WAV_SSIM]) - 3, 6, 6);
    }
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText("60dB", x + 4, gy + 10);
    ctx.fillText("10dB", x + 4, gy + gh);
    ctx.fillText("0.25", gx, by + botH - 8);
    ctx.fillText("2.0", gx + gw * 0.45, by + botH - 8);
    ctx.fillText("4.0 bpp", gx + gw - 42, by + botH - 8);
    ctx.fillStyle = C.signal; ctx.fillText("■ PSNR", gx + 48, by + botH - 8);
    ctx.fillStyle = C.ok; ctx.fillText("■ SSIM", gx + 104, by + botH - 8);

    // Bottom-Right: Subband Energy Distribution + Lifting Telemetry
    box(rx, by, pw2, botH, "3-LEVEL SUBBAND ENERGY & QUANTIZER TELEMETRY", `Q=${f[G.WAV_QSTEP].toFixed(1)}`);
    const sbNames = ["LL3 (6×4 DC)", "L3 DETAIL (12×8)", "L2 DETAIL (24×16)", "L1 DETAIL (48×32)"];
    const sbCols = [C.info, C.ok, C.warn, C.signal];
    let maxE = 1.0;
    for (let i = 0; i < 4; i++) maxE = Math.max(maxE, subF[i * 4]);
    const barW = pw2 - 195;
    for (let i = 0; i < 4; i++) {
      const ry = by + 30 + i * 26;
      const en = subF[i * 4], cnt = subU[i * 4 + 1];
      ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.fillText(sbNames[i], rx + 10, ry + 12);
      ctx.fillStyle = C.bed; ctx.fillRect(rx + 132, ry, barW, 16);
      ctx.strokeStyle = C.rule; ctx.strokeRect(rx + 132.5, ry + 0.5, barW - 1, 15);
      ctx.fillStyle = sbCols[i]; ctx.fillRect(rx + 133, ry + 1, Math.max(3, (en / maxE) * (barW - 2)), 14);
      ctx.fillStyle = C.muted; ctx.font = MONO; ctx.textAlign = "right";
      ctx.fillText(`${en.toFixed(1)} (${cnt})`, rx + pw2 - 10, ry + 12);
      ctx.textAlign = "left";
    }
    ctx.fillStyle = C.info; ctx.font = MONO;
    ctx.fillText(`MSE=${f[G.WAV_MSE].toFixed(2)} · NZ=${u[G.WAV_NZ]}/1536 · MaxErr=${u[G.WAV_MAX_ERR]}`, rx + 10, by + botH - 12);
  }

  function renderStage() {
    if (!ctx || !memory) return;
    const u = gU32();
    const mode = u[G.MODE];
    ctx.save(); ctx.scale(dpr, dpr);
    ctx.fillStyle = C.bed; ctx.fillRect(0, 0, W, H);
    const pad = 10, headH = 24, footH = 24;
    const tx = pad, ty = pad + headH + 6, tw = W - pad * 2, th = H - pad * 2 - headH - footH - 12;

    ctx.fillStyle = C.raised; ctx.fillRect(pad, pad, tw, headH);
    ctx.strokeStyle = C.rule; ctx.lineWidth = 1;
    ctx.strokeRect(pad + 0.5, pad + 0.5, tw - 1, headH - 1);
    ctx.fillStyle = C.signal; ctx.fillRect(pad + 8, pad + 8, 8, 8);
    ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.textAlign = "left";
    ctx.fillText(`CODEC LAB STUDIO #87 (WAVE EI) // ${MODES[mode].toUpperCase()} · ZERO-IMPORT BLOOD WASM`, pad + 24, pad + 16);
    ctx.fillStyle = C.ok; ctx.font = MONO; ctx.textAlign = "right";
    ctx.fillText(`SLAB 64 KiB · 0 ALLOCS · FRAME #${u[G.FRAME]}`, pad + tw - 10, pad + 16);
    ctx.textAlign = "left";

    if (mode === 0) drawLzStage(tx, ty, tw, th);
    else if (mode === 1) drawAnsStage(tx, ty, tw, th);
    else if (mode === 2) drawBwtStage(tx, ty, tw, th);
    else drawWavStage(tx, ty, tw, th);

    const fy = H - pad - footH;
    ctx.fillStyle = C.face; ctx.fillRect(pad, fy, tw, footH);
    ctx.strokeStyle = C.rule; ctx.strokeRect(pad + 0.5, fy + 0.5, tw - 1, footH - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO;
    ctx.fillText("WAVE EI · bm_lz_match · bm_ans_entropy · bm_bwt_mtf · bm_wavelet_codec", pad + 10, fy + 16);
    ctx.fillStyle = C.signal; ctx.textAlign = "right";
    ctx.fillText(`HASH ${hex32(u[G.HASH])}`, pad + tw - 10, fy + 16);
    ctx.restore();
  }

  function resize() {
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(640, Math.floor(r.width));
    H = Math.max(400, Math.floor(r.height));
    stage.width = Math.floor(W * dpr);
    stage.height = Math.floor(H * dpr);
    renderStage();
  }

  function refresh() { syncDom(); renderStage(); }

  function mcpCall(req) {
    const id = req && req.id !== undefined ? req.id : 1;
    const method = req && req.method ? req.method : "";
    if (method === "initialize") {
      wasm.mcp_exec(1, 0, 0);
      return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_codec_lab", version: "0.1.0" }, capabilities: { tools: {} } } };
    }
    if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      return { jsonrpc: "2.0", id, result: { tools: [
        { name: "get_state", description: "Return deterministic Studio #87 Codec Workbench snapshot and telemetry." },
        { name: "set_mode", description: "Set stage (0=LZ77+DP, 1=rANS/tANS, 2=BWT+MTF+RLE0, 3=CDF 5/3+9/7 Wavelet)." },
        { name: "set_lz_corpus", description: "Set LZ77 corpus (0=JSON, 1=Code, 2=RLE, 3=Telemetry)." },
        { name: "set_lz_parser", description: "Set LZ77 parser (0=Greedy, 1=Lazy, 2=OptimalDp, 3=Dict+DP)." },
        { name: "set_ans_skew", description: "Set ANS primary skew probability (0.50..0.97)." },
        { name: "set_ans_markov", description: "Set Order-1 Markov correlation (0.00..0.95)." },
        { name: "set_ans_model", description: "Set ANS source model (0..3)." },
        { name: "set_bwt_corpus", description: "Set BWT corpus (0=Fibonacci, 1=Prose, 2=DNA, 3=JSON)." },
        { name: "set_wav_bpp", description: "Set wavelet bitrate (0.25..4.00 bpp)." },
        { name: "set_wav_filter", description: "Set wavelet lifting filter (0=CDF 5/3, 1=CDF 9/7)." },
        { name: "set_wav_lossless", description: "Toggle lossless CDF 5/3 mode (0 or 1)." },
        { name: "set_wav_scene", description: "Set 48x32 wavelet test signal (0..3)." },
        { name: "set_param", description: "Set parameter pid (0..10) to val." },
      ] } };
    }
    if (method === "tools/call") {
      const p = req.params || {}; const a = p.arguments || {};
      if (p.name === "set_mode") wasm.set_mode(Number(a.mode || 0));
      else if (p.name === "set_lz_corpus") wasm.set_param(1, Number(a.corpus || 0));
      else if (p.name === "set_lz_parser") wasm.set_param(2, Number(a.parser || 0));
      else if (p.name === "set_ans_skew") wasm.set_param(3, Number(a.skew ?? 0.86));
      else if (p.name === "set_ans_markov") wasm.set_param(4, Number(a.markov ?? 0.65));
      else if (p.name === "set_ans_model") wasm.set_param(5, Number(a.model || 0));
      else if (p.name === "set_bwt_corpus") wasm.set_param(6, Number(a.corpus || 0));
      else if (p.name === "set_wav_bpp") { wasm.set_param(9, 0); wasm.set_param(7, Number(a.bpp ?? 1.0)); }
      else if (p.name === "set_wav_filter") { wasm.set_param(9, 0); wasm.set_param(8, Number(a.filter || 0)); }
      else if (p.name === "set_wav_lossless") wasm.set_param(9, Number(a.lossless ? 1 : 0));
      else if (p.name === "set_wav_scene") wasm.set_param(10, Number(a.scene || 0));
      else if (p.name === "set_param") wasm.set_param(Number(a.pid || 0), Number(a.val || 0));
      else wasm.mcp_exec(6, 0, 0);
      refresh();
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
    }
    return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
  }

  function wireUi() {
    for (let i = 0; i < 4; i++) {
      $("mode-" + i).addEventListener("click", () => { wasm.set_mode(i); refresh(); });
      $("btn-lzc-" + i).addEventListener("click", () => { wasm.set_param(1, i); wasm.set_mode(0); refresh(); });
      $("btn-lzp-" + i).addEventListener("click", () => { wasm.set_param(2, i); wasm.set_mode(0); refresh(); });
      $("btn-bwt-" + i).addEventListener("click", () => { wasm.set_param(6, i); wasm.set_mode(2); refresh(); });
    }
    $("btn-wf-0").addEventListener("click", () => { wasm.set_param(9, 0); wasm.set_param(8, 0); wasm.set_mode(3); refresh(); });
    $("btn-wf-1").addEventListener("click", () => { wasm.set_param(9, 0); wasm.set_param(8, 1); wasm.set_mode(3); refresh(); });
    $("btn-wll").addEventListener("click", () => {
      const next = gU32()[G.WAV_LOSSLESS] ? 0 : 1;
      wasm.set_param(8, 0); wasm.set_param(9, next); wasm.set_mode(3); refresh();
    });
    ["square", "chamfered", "rounded"].forEach((e) => {
      $("btn-edge-" + e).addEventListener("click", () => {
        document.documentElement.dataset.edges = e;
        ["square", "chamfered", "rounded"].forEach((k) => toggleCls("btn-edge-" + k, "active", k === e));
      });
    });
    $("btn-motion").addEventListener("click", () => { setMotion(!reducedMotion); refresh(); });
    $("btn-run").addEventListener("click", () => { wasm.set_run(gU32()[G.RUN] ? 0 : 1); refresh(); });
    $("btn-step").addEventListener("click", () => { wasm.step_once(0.04); wasm.set_run(0); refresh(); });
    $("btn-reset").addEventListener("click", () => {
      const mode = gU32()[G.MODE];
      wasm.init_studio(8700);
      wasm.set_mode(mode);
      if (reducedMotion) wasm.set_run(0);
      refresh();
    });

    $("ctl-skew").addEventListener("input", (e) => { wasm.set_param(3, Number(e.target.value)); wasm.set_mode(1); refresh(); });
    $("ctl-markov").addEventListener("input", (e) => { wasm.set_param(4, Number(e.target.value)); wasm.set_mode(1); refresh(); });
    $("ctl-ans-model").addEventListener("change", (e) => { wasm.set_param(5, Number(e.target.value)); wasm.set_mode(1); refresh(); });
    $("ctl-bpp").addEventListener("input", (e) => { wasm.set_param(9, 0); wasm.set_param(7, Number(e.target.value)); wasm.set_mode(3); refresh(); });
    $("ctl-wav-scene").addEventListener("change", (e) => { wasm.set_param(10, Number(e.target.value)); wasm.set_mode(3); refresh(); });

    $("mcp-init").addEventListener("click", () => setText("mcp-out", JSON.stringify(mcpCall({ jsonrpc: "2.0", id: 1, method: "initialize" }), null, 2)));
    $("mcp-list").addEventListener("click", () => setText("mcp-out", JSON.stringify(mcpCall({ jsonrpc: "2.0", id: 2, method: "tools/list" }), null, 2)));
    $("mcp-send").addEventListener("click", () => {
      try { setText("mcp-out", JSON.stringify(mcpCall(JSON.parse($("mcp-in").value)), null, 2)); }
      catch (err) { setText("mcp-out", "Parse error: " + String(err)); }
    });
  }

  function tick(ts) {
    if (wasm && lastTs) {
      const dt = Math.min(0.05, Math.max(0.008, (ts - lastTs) / 1000));
      wasm.step_studio(dt);
      if (gU32()[G.RUN]) refresh();
      else setText("b-hash", hex32(wasm.get_hash()));
    }
    lastTs = ts;
    requestAnimationFrame(tick);
  }

  function setMotion(reduced) {
    reducedMotion = reduced;
    document.documentElement.dataset.reducedMotion = String(reduced);
    setText("btn-motion", reduced ? "Motion: Reduced" : "Motion: Live");
    if (reduced && wasm) wasm.set_run(0);
  }

  async function boot() {
    try {
      const resp = await fetch("./web_codec_lab.wasm");
      if (!resp.ok) throw new Error("HTTP " + resp.status + " fetching web_codec_lab.wasm");
      const buf = await resp.arrayBuffer();
      wasmBytes = buf.byteLength;
      const mod = new WebAssembly.Module(buf);
      importCount = WebAssembly.Module.imports(mod).length;
      const { instance } = await WebAssembly.instantiate(buf, {});
      wasm = instance.exports;
      memory = wasm.memory;
      exportCount = Object.keys(wasm).length;
      wasm.init_studio(8700);
      basePtr = wasm.get_base_ptr();
      snapPtr = wasm.get_snap_ptr();
      lzPtr = wasm.get_lz_ptr();
      bwtPtr = wasm.get_bwt_ptr();

      const query = new URLSearchParams(location.search);
      const mode = Number(query.get("mode"));
      if (Number.isInteger(mode) && mode >= 0 && mode < MODES.length) wasm.set_mode(mode);
      setMotion(query.has("reduced") ? query.get("reduced") === "1" : matchMedia("(prefers-reduced-motion: reduce)").matches);

      setText("b-imports", String(importCount));
      setText("b-bytes", (wasmBytes / 1024).toFixed(1) + " KB");
      setText("b-exports", String(exportCount));

      window.__bloodmagic = {
        call: mcpCall,
        getState: buildState,
        snapshot: buildState,
        set_mode: (m) => { const r = wasm.set_mode(Number(m)); refresh(); return r; },
        set_lz_corpus: (c) => { const r = wasm.set_param(1, Number(c)); refresh(); return r; },
        set_lz_parser: (p) => { const r = wasm.set_param(2, Number(p)); refresh(); return r; },
        set_ans_skew: (v) => { const r = wasm.set_param(3, Number(v)); refresh(); return r; },
        set_ans_markov: (v) => { const r = wasm.set_param(4, Number(v)); refresh(); return r; },
        set_ans_model: (v) => { const r = wasm.set_param(5, Number(v)); refresh(); return r; },
        set_bwt_corpus: (c) => { const r = wasm.set_param(6, Number(c)); refresh(); return r; },
        set_wav_bpp: (v) => { wasm.set_param(9, 0); const r = wasm.set_param(7, Number(v)); refresh(); return r; },
        set_wav_filter: (v) => { wasm.set_param(9, 0); const r = wasm.set_param(8, Number(v)); refresh(); return r; },
        set_wav_lossless: (v) => { const r = wasm.set_param(9, Number(v ? 1 : 0)); refresh(); return r; },
        set_wav_scene: (v) => { const r = wasm.set_param(10, Number(v)); refresh(); return r; },
        set_run: (r) => { const v = wasm.set_run(Number(r)); refresh(); return v; },
        set_param: (pid, val) => { const v = wasm.set_param(Number(pid), Number(val)); refresh(); return v; },
        mcp_exec: (op, arg, val) => { const v = wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)); refresh(); return v; },
        exports: wasm,
      };

      wireUi();
      window.addEventListener("resize", resize);
      resize();
      refresh();
      setText("mcp-out", JSON.stringify(buildState(), null, 2));
      requestAnimationFrame(tick);
    } catch (err) {
      const e = $("err");
      if (e) { e.style.display = "block"; e.textContent = "Boot failure: " + String(err); }
      setText("mcp-out", "Boot error: " + String(err));
    }
  }

  boot();
})();
