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
    SQL_TOKS: 3400 * 4,
    SQL_AST: 3656 * 4,
    OPT_HIST: 3912 * 4,
    OPT_DP_COST: 3960 * 4,
    OPT_DP_CARD: 4024 * 4,
    OPT_DP_SPLIT: 4088 * 4,
    OPT_PLAN: 4152 * 4,
    MVCC_VER: 4300 * 4,
    MVCC_MAT: 4428 * 4,
    MVCC_TXN: 4444 * 4,
    MVCC_EV: 4476 * 4,
    VEC_DATA: 4600 * 4,
    VEC_SEL: 5624 * 4,
    VEC_MASK: 6648 * 4,
    VEC_CODECS: 7672 * 4,
    VEC_CHUNKS: 7704 * 4,
    SQL_SRC: 32768,
  };

  const MODES = ["sql_parse", "system_r_dp", "mvcc_ssi", "columnar_vec"];
  const SQL_NAMES = ["STAR-JOIN", "RECURSIVE CTE", "WINDOW RANK", "INVALID COL ERR"];
  const ISO_NAMES = ["READ COMMITTED", "SNAPSHOT (SI)", "SERIALIZABLE SSI"];
  const SCHED_NAMES = ["Write Skew (Doctors)", "Phantom Read", "Write-Write Conflict", "Read-Only Safe"];
  const CODEC_NAMES = ["RLE", "Dictionary", "DeltaBitPack", "Hybrid Auto"];
  const REL_NAMES = ["orders", "customers", "regions", "products", "suppliers", "channels"];
  const AST_KINDS = ["", "Query", "WithCTE", "Select", "From/Join", "Where", "Group/Order", "WindowOver", "AggCall", "BinOp", "ColRef", "TypeErr"];
  const TYPE_NAMES = ["ERR", "INT", "FLOAT", "TEXT", "BOOL"];
  const EDGE_LABELS = ["·", "WW", "WR", "RW", "RW!"];
  const OP_LABELS = ["BEGIN", "READ", "WRITE", "SCAN", "COMMIT", "ABORT"];

  const G = {
    MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
    SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12, SQL_SRC_LEN: 14,
    SQL_PRESET: 16, OPT_SEL: 17, OPT_SKEW: 18, OPT_RELS: 19,
    MVCC_ISO: 20, MVCC_SCHED: 21, VEC_THRESH: 22, VEC_CODEC: 23, VEC_DIST: 24,
    SQL_TOKENS: 32, SQL_NODES: 33, SQL_DEPTH: 34, SQL_ERRORS: 35, SQL_ERR_COL: 36, SQL_TABLES: 37, SQL_COLS: 38, SQL_JOINS: 39,
    OPT_NAIVE: 40, OPT_DP: 41, OPT_SPEEDUP: 42, OPT_STATES: 43, OPT_EST_ROWS: 44, OPT_HIST_SEL: 45, OPT_HJ_CNT: 46, OPT_NL_CNT: 47,
    MVCC_TXNS: 48, MVCC_COMM: 49, MVCC_ABORT: 50, MVCC_RW: 51, MVCC_DANG: 52, MVCC_VERS: 53, MVCC_ANOM: 54, MVCC_SIREAD: 55,
    VEC_ROWS: 56, VEC_SEL: 57, VEC_SEL_PCT: 58, VEC_RAW_B: 59, VEC_COMP_B: 60, VEC_RATIO: 61, VEC_AUX: 62, VEC_SUM: 63,
  };

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
  };
  const MONO = '10px "JetBrains Mono", ui-monospace, monospace';
  const MONO_B = '600 10.5px "JetBrains Mono", ui-monospace, monospace';

  let wasm = null, memory = null;
  let basePtr = 0, snapPtr = 0, sqlPtr = 0;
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
  const readSql = () => readUtf8(sqlPtr, gU32()[G.SQL_SRC_LEN]);
  const setText = (id, t) => { const e = $(id); if (e) e.textContent = t; };
  const setVal = (id, v) => { const e = $(id); if (e && String(e.value) !== String(v)) e.value = v; };
  const toggleCls = (id, c, on) => { const e = $(id); if (e) e.classList.toggle(c, Boolean(on)); };

  function maskLabel(mask) {
    const out = [];
    for (let i = 0; i < 6; i++) if ((mask >> i) & 1) out.push(REL_NAMES[i].slice(0, 3).toUpperCase());
    return out.join("⋈") || "?";
  }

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
        sql_tokens: u[G.SQL_TOKENS],
        sql_nodes: u[G.SQL_NODES],
        sql_errors: u[G.SQL_ERRORS],
        dp_states: u[G.OPT_STATES],
        opt_speedup: Number(f[G.OPT_SPEEDUP].toFixed(2)),
        mvcc_aborted: u[G.MVCC_ABORT],
        mvcc_anomaly: u[G.MVCC_ANOM],
        vec_selected: u[G.VEC_SEL],
        vec_ratio: Number(f[G.VEC_RATIO].toFixed(2)),
        slab_kib: u[G.SLAB_KIB],
      },
    };
  }

  function syncDom() {
    const u = gU32(), f = gF32();
    const mode = u[G.MODE], sqlP = u[G.SQL_PRESET], rels = u[G.OPT_RELS];
    const iso = u[G.MVCC_ISO], sched = u[G.MVCC_SCHED], codec = u[G.VEC_CODEC], dist = u[G.VEC_DIST];
    const slab = u[G.SLAB_KIB], fps = f[G.RENDER_FPS];

    setText("b-hash", hex32(u[G.HASH]));
    setText("b-slab", `${slab} KiB · ${u[G.HEAP_ALLOCS]} allocs`);
    setText("ctl-sub", "mode=" + MODES[mode]);
    for (let i = 0; i < 4; i++) {
      toggleCls("mode-" + i, "active", i === mode);
      const t = $("mode-" + i); if (t) t.setAttribute("aria-selected", String(i === mode));
      toggleCls("btn-sql-" + i, "active", i === sqlP);
      toggleCls("btn-cod-" + i, "active", i === codec);
    }
    for (let i = 0; i < 3; i++) toggleCls("btn-iso-" + i, "active", i === iso);
    setText("btn-run", u[G.RUN] ? "Pause" : "Run");

    setVal("ctl-sel", f[G.OPT_SEL].toFixed(2));
    setVal("ctl-skew", f[G.OPT_SKEW].toFixed(2));
    setVal("ctl-rels", rels);
    setVal("ctl-sched", sched);
    setVal("ctl-thresh", Math.round(f[G.VEC_THRESH]));
    setVal("ctl-dist", dist);

    setText("v-sql", SQL_NAMES[sqlP]);
    setText("v-sel", f[G.OPT_SEL].toFixed(2));
    setText("v-skew", f[G.OPT_SKEW].toFixed(2));
    setText("v-rels", `${rels} RELS (${u[G.OPT_STATES]} STATES)`);
    setText("v-iso", ISO_NAMES[iso]);
    setText("v-thresh", String(Math.round(f[G.VEC_THRESH])));
    setText("v-codec", CODEC_NAMES[codec].toUpperCase());

    const banner = $("mode-banner");
    if (banner) {
      let cls = "info-banner";
      if (mode === 0) {
        cls = u[G.SQL_ERRORS] > 0 ? "fault-banner" : "ok-banner";
        setText("banner-text", u[G.SQL_ERRORS] > 0
          ? `SQL TYPE-CHECK ERROR — ${u[G.SQL_ERRORS]} unresolved column(s) starting at col ${u[G.SQL_ERR_COL]} (${u[G.SQL_TOKENS]} tokens, ${u[G.SQL_NODES]} AST nodes)`
          : `SQL PARSE + TYPE-CHECK OK — ${SQL_NAMES[sqlP]} · ${u[G.SQL_TOKENS]} tokens · ${u[G.SQL_NODES]} AST nodes (depth ${u[G.SQL_DEPTH]}) · ${u[G.SQL_TABLES]} tables · ${u[G.SQL_COLS]} cols`);
        setText("banner-right", u[G.SQL_ERRORS] > 0 ? `${u[G.SQL_ERRORS]} ERR @ COL ${u[G.SQL_ERR_COL]}` : `0 ERRORS · DEPTH ${u[G.SQL_DEPTH]}`);
      } else if (mode === 1) {
        cls = "ok-banner";
        setText("banner-text", `SYSTEM-R DP OPTIMIZER — ${rels} relations (${u[G.OPT_STATES]} subset states) · Naive ${Math.round(f[G.OPT_NAIVE])} vs DP ${Math.round(f[G.OPT_DP])} (${f[G.OPT_SPEEDUP].toFixed(2)}× speedup) · Hist sel ${(f[G.OPT_HIST_SEL] * 100).toFixed(1)}%`);
        setText("banner-right", `${f[G.OPT_SPEEDUP].toFixed(2)}× SPEEDUP`);
      } else if (mode === 2) {
        cls = u[G.MVCC_ANOM] ? "fault-banner" : "ok-banner";
        setText("banner-text", `MVCC + SSI — ${ISO_NAMES[iso]} on ${SCHED_NAMES[sched]} · ${u[G.MVCC_COMM]} commit / ${u[G.MVCC_ABORT]} abort · ${u[G.MVCC_RW]} rw-edges (${u[G.MVCC_DANG]} dangerous) · ${u[G.MVCC_ANOM] ? "ANOMALY OCCURRED" : "SERIALIZABLE SAFE"}`);
        setText("banner-right", u[G.MVCC_ANOM] ? "ANOMALY DETECTED" : "SAFE · 0 ANOMALIES");
      } else {
        cls = "";
        setText("banner-text", `VECTORIZED COLUMNAR (1024 ROWS) — Filter val > ${Math.round(f[G.VEC_THRESH])}: ${u[G.VEC_SEL]}/1024 (${f[G.VEC_SEL_PCT].toFixed(1)}%) · ${CODEC_NAMES[codec]} ${u[G.VEC_COMP_B]}B / 4096B (${f[G.VEC_RATIO].toFixed(2)}×) · SUM=${u[G.VEC_SUM]}`);
        setText("banner-right", `${CODEC_NAMES[codec].toUpperCase()} ${f[G.VEC_RATIO].toFixed(2)}×`);
      }
      banner.className = "status-banner" + (cls ? " " + cls : "");
    }

    if (mode === 0) {
      setText("k0-k", "SQL Tokens & AST"); setText("k0-v", `${u[G.SQL_TOKENS]} toks · ${u[G.SQL_NODES]} nodes`);
      setText("k1-k", "Schema Bindings"); setText("k1-v", `${u[G.SQL_TABLES]} tbls · ${u[G.SQL_COLS]} cols · ${u[G.SQL_JOINS]} ops`);
      setText("k2-k", "Type-Check Status"); setText("k2-v", u[G.SQL_ERRORS] ? `${u[G.SQL_ERRORS]} err (col ${u[G.SQL_ERR_COL]})` : `OK · depth ${u[G.SQL_DEPTH]}`);
    } else if (mode === 1) {
      setText("k0-k", "Naive vs DP Cost"); setText("k0-v", `${Math.round(f[G.OPT_NAIVE])} → ${Math.round(f[G.OPT_DP])}`);
      setText("k1-k", "DP Speedup & States"); setText("k1-v", `${f[G.OPT_SPEEDUP].toFixed(2)}× · ${u[G.OPT_STATES]} states`);
      setText("k2-k", "Histogram & Ops"); setText("k2-v", `sel ${(f[G.OPT_HIST_SEL] * 100).toFixed(1)}% · ${u[G.OPT_HJ_CNT]} HJ / ${u[G.OPT_NL_CNT]} NL`);
    } else if (mode === 2) {
      setText("k0-k", "Transactions"); setText("k0-v", `${u[G.MVCC_COMM]} commit · ${u[G.MVCC_ABORT]} abort`);
      setText("k1-k", "Conflict Graph"); setText("k1-v", `${u[G.MVCC_RW]} rw · ${u[G.MVCC_DANG]} dangerous`);
      setText("k2-k", "MVCC & SIREAD"); setText("k2-v", `${u[G.MVCC_VERS]} vers · ${u[G.MVCC_SIREAD]} locks · ${u[G.MVCC_ANOM] ? "ANOMALY" : "SAFE"}`);
    } else {
      setText("k0-k", "Selection Vector"); setText("k0-v", `${u[G.VEC_SEL]}/1024 (${f[G.VEC_SEL_PCT].toFixed(1)}%)`);
      setText("k1-k", "Codec Compression"); setText("k1-v", `${u[G.VEC_COMP_B]}B / 4096B (${f[G.VEC_RATIO].toFixed(2)}×)`);
      setText("k2-k", "Masked SUM Agg"); setText("k2-v", `SUM=${u[G.VEC_SUM]} · aux=${u[G.VEC_AUX]}`);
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

  function drawSqlStage(x, y, w, h) {
    const u = gU32();
    const sql = readSql();
    const toks = new Uint32Array(memory.buffer, basePtr + OFF.SQL_TOKS, 64 * 4);
    const ast = new Uint32Array(memory.buffer, basePtr + OFF.SQL_AST, 32 * 8);
    const ntok = Math.min(64, u[G.SQL_TOKENS]);
    const nn = Math.min(32, u[G.SQL_NODES]);
    const gap = 8, topH = 88, botH = h - topH - gap;

    // Top SQL Token Stream box
    box(x, y, w, topH, `SQL LEXER STREAM // ${SQL_NAMES[u[G.SQL_PRESET]]}`, `${ntok} TOKENS`);
    let cx = x + 10, cy = y + 36;
    ctx.font = MONO;
    for (let i = 0; i < ntok; i++) {
      const k = toks[i * 4], st = toks[i * 4 + 1], ln = toks[i * 4 + 2];
      const txt = sql.slice(st, st + ln);
      const tw = ctx.measureText(txt).width + 8;
      if (cx + tw > x + w - 12) { cx = x + 10; cy += 21; }
      if (cy > y + topH - 6) break;
      ctx.fillStyle = k === 6 ? "#351412" : C.bed;
      ctx.fillRect(cx, cy - 11, tw, 16);
      ctx.strokeStyle = k === 6 ? C.fault : (k === 1 ? C.signal : C.rule);
      ctx.strokeRect(cx + 0.5, cy - 10.5, tw - 1, 15);
      ctx.fillStyle = k === 1 ? C.signal : (k === 2 ? C.ok : (k === 3 ? C.warn : (k === 4 ? C.info : (k === 6 ? C.fault : C.muted))));
      ctx.fillText(txt, cx + 4, cy);
      cx += tw + 4;
    }

    // Bottom split: Left Pratt AST + Type-Check, Right Token/AST Heatmaps + Catalog
    const by = y + topH + gap;
    const lw = Math.floor(w * 0.60), rw = w - lw - gap;
    box(x, by, lw, botH, "PRATT AST & SCHEMA TYPE-CHECKER", u[G.SQL_ERRORS] ? `${u[G.SQL_ERRORS]} TYPE ERR` : "TYPED OK");
    const rowH = 17, maxRows = Math.floor((botH - 30) / rowH);
    for (let i = 0; i < Math.min(nn, maxRows); i++) {
      const o = i * 8;
      const nk = ast[o], ti = ast[o + 2], tid = ast[o + 3], err = ast[o + 4], dp = ast[o + 5], a0 = ast[o + 6];
      const ry = by + 33 + i * rowH;
      const ind = x + 12 + dp * 18;
      if (i > 0) {
        ctx.strokeStyle = C.rule;
        ctx.beginPath(); ctx.moveTo(ind - 10, ry - 4); ctx.lineTo(ind - 2, ry - 4); ctx.stroke();
      }
      const tst = toks[ti * 4 + 1], tln = toks[ti * 4 + 2];
      const lex = ti < ntok ? sql.slice(tst, tst + tln) : "";
      ctx.fillStyle = err ? C.fault : (dp === 0 ? C.signal : (dp === 1 ? C.info : C.ok));
      ctx.font = MONO_B;
      ctx.fillText(`${AST_KINDS[nk] || "Node"}`, ind, ry);
      ctx.font = MONO;
      ctx.fillStyle = err ? C.fault : C.ink;
      ctx.fillText(`"${lex}"`, ind + 88, ry);
      ctx.fillStyle = err ? C.fault : C.warn;
      const badge = err ? `ERR: unknown col @${a0 + 1}` : (nk === 9 ? `prec=${a0} : ${TYPE_NAMES[tid]}` : `: ${TYPE_NAMES[tid]}`);
      ctx.fillText(badge, x + lw - 165, ry);
    }

    const rx = x + lw + gap;
    const topR = Math.floor(botH * 0.52), botR = botH - topR - gap;
    box(rx, by, rw, topR, "TOKEN / AST MATRIX HEATMAPS", "48×32 SLAB");
    const hw = Math.floor((rw - 24) / 2), hh = topR - 34;
    blitFb(OFF.FB_L, rx + 8, by + 26, hw, hh);
    blitFb(OFF.FB_R, rx + 16 + hw, by + 26, rw - 24 - hw, hh);

    const by2 = by + topR + gap;
    box(rx, by2, rw, botR, "EMBEDDED CATALOG SCHEMA", `${u[G.SQL_TABLES]} BOUND`);
    const lines = [
      "orders    (id:INT, cid:INT, amount:FLOAT)",
      "customers (id:INT, rid:INT, name:TEXT)",
      "regions   (id:INT, name:TEXT)",
      "nodes/tree(id:INT, parent_id:INT, depth:INT)",
      "employees (emp_id:INT, dept:TEXT, salary:FLOAT, active:INT)",
    ];
    ctx.font = MONO;
    lines.forEach((ln, idx) => {
      const ly = by2 + 34 + idx * 17;
      if (ly < by2 + botR - 6) {
        ctx.fillStyle = idx < 3 ? C.ink : C.sec;
        ctx.fillText(ln, rx + 10, ly);
      }
    });
  }

  function drawOptStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const hist = new Float32Array(memory.buffer, basePtr + OFF.OPT_HIST, 32);
    const planU = new Uint32Array(memory.buffer, basePtr + OFF.OPT_PLAN, 56);
    const planF = new Float32Array(memory.buffer, basePtr + OFF.OPT_PLAN, 56);
    const gap = 8, topH = Math.floor(h * 0.56), botH = h - topH - gap;
    const pw = Math.floor((w - gap) / 2), pw2 = w - pw - gap;

    // Top-Left: 16-bucket Zipf Histogram Selectivity
    box(x, y, pw, topH, "16-BUCKET ZIPF HISTOGRAM SELECTIVITY", `EST ${(f[G.OPT_HIST_SEL] * 100).toFixed(1)}%`);
    const gx = x + 14, gy = y + 28, gw = pw - 28, gh = topH - 48;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    let maxH = 0.01;
    for (let i = 0; i < 16; i++) maxH = Math.max(maxH, hist[i]);
    const bw = gw / 16;
    for (let i = 0; i < 16; i++) {
      const hAll = (hist[i] / maxH) * (gh - 12);
      const hFlt = (hist[16 + i] / maxH) * (gh - 12);
      const bx = gx + i * bw + 3;
      ctx.fillStyle = "#2b3136"; ctx.fillRect(bx, gy + gh - hAll, bw - 6, hAll);
      ctx.fillStyle = C.signal; ctx.fillRect(bx, gy + gh - hFlt, bw - 6, hFlt);
    }
    const cutX = gx + f[G.OPT_SEL] * gw;
    ctx.strokeStyle = C.warn; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cutX, gy); ctx.lineTo(cutX, gy + gh); ctx.stroke();
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText(`Selectivity slider=${f[G.OPT_SEL].toFixed(2)} · Zipf skew=${f[G.OPT_SKEW].toFixed(2)} · Est rows=${Math.round(f[G.OPT_EST_ROWS])}`, gx, y + topH - 6);

    // Top-Right: Optimal System-R DP Join Plan Tree
    const rx = x + pw + gap;
    box(rx, y, pw2, topH, `OPTIMAL SYSTEM-R DP PLAN (${u[G.OPT_RELS]} RELS)`, `${u[G.OPT_STATES]} STATES`);
    const mLabels = ["SEQ SCAN", "IDX SCAN", "HASH JOIN", "NESTED LOOP"];
    const mCols = [C.info, C.ok, C.signal, C.warn];
    for (let i = 0; i < 7; i++) {
      const o = i * 8;
      const mask = planU[o];
      if (!mask) break;
      const meth = planU[o + 3], cost = planF[o + 4], rows = planF[o + 5];
      const ry = y + 34 + i * 28;
      if (ry + 22 > y + topH - 4) break;
      ctx.fillStyle = C.bed; ctx.fillRect(rx + 10, ry - 11, pw2 - 20, 22);
      ctx.strokeStyle = i === 0 ? C.signal : C.rule;
      ctx.strokeRect(rx + 10.5, ry - 10.5, pw2 - 21, 21);
      ctx.fillStyle = mCols[meth] || C.ink; ctx.font = MONO_B;
      ctx.fillText(mLabels[meth] || "OP", rx + 16, ry + 3);
      ctx.fillStyle = C.ink; ctx.font = MONO;
      ctx.fillText(maskLabel(mask), rx + 104, ry + 3);
      ctx.fillStyle = C.muted; ctx.textAlign = "right";
      ctx.fillText(`rows=${Math.round(rows)} · cost=${Math.round(cost)}`, rx + pw2 - 16, ry + 3);
      ctx.textAlign = "left";
    }

    // Bottom-Left: Naive vs DP Cost Bar Comparison
    const by = y + topH + gap;
    box(x, by, pw, botH, "NAIVE LEFT-DEEP vs SYSTEM-R DP COST", `${f[G.OPT_SPEEDUP].toFixed(2)}× FASTER`);
    const naiveC = Math.max(1, f[G.OPT_NAIVE]), dpC = Math.max(1, f[G.OPT_DP]);
    const maxC = Math.max(naiveC, dpC);
    const barW = pw - 140;
    const drawBar = (label, val, rowY, col) => {
      ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.fillText(label, x + 12, rowY + 15);
      ctx.fillStyle = C.bed; ctx.fillRect(x + 120, rowY, barW, 22);
      ctx.strokeStyle = C.rule; ctx.strokeRect(x + 120.5, rowY + 0.5, barW - 1, 21);
      ctx.fillStyle = col; ctx.fillRect(x + 121, rowY + 1, Math.max(4, (val / maxC) * (barW - 2)), 20);
      ctx.fillStyle = C.ink; ctx.font = MONO; ctx.textAlign = "right";
      ctx.fillText(String(Math.round(val)), x + pw - 16, rowY + 15);
      ctx.textAlign = "left";
    };
    drawBar("NAIVE ORDER", naiveC, by + 34, C.fault);
    drawBar("SYSTEM-R DP", dpC, by + 68, C.ok);
    ctx.fillStyle = C.signal; ctx.font = MONO_B;
    ctx.fillText(`Speedup: ${f[G.OPT_SPEEDUP].toFixed(2)}× · Hash Joins: ${u[G.OPT_HJ_CNT]} · Nested Loops: ${u[G.OPT_NL_CNT]}`, x + 12, by + botH - 14);

    // Bottom-Right: DP Subset Cost Lattice Framebuffer
    box(rx, by, pw2, botH, "DP SUBSET LATTICE COST SURFACE (2^N - 1)", "LIVE SLAB");
    blitFb(OFF.FB_R, rx + 8, by + 26, pw2 - 16, botH - 34);
  }

  function drawMvccStage(x, y, w, h) {
    const u = gU32();
    const vers = new Uint32Array(memory.buffer, basePtr + OFF.MVCC_VER, 16 * 8);
    const mat = new Uint32Array(memory.buffer, basePtr + OFF.MVCC_MAT, 16);
    const txns = new Uint32Array(memory.buffer, basePtr + OFF.MVCC_TXN, 32);
    const evs = new Uint32Array(memory.buffer, basePtr + OFF.MVCC_EV, 16 * 6);
    const gap = 8, topH = Math.floor(h * 0.56), botH = h - topH - gap;
    const lw = Math.floor(w * 0.55), rw = w - lw - gap;

    // Top-Left: MVCC Version Chains
    box(x, y, lw, topH, `MVCC TUPLE VERSION CHAINS (${u[G.MVCC_VERS]} VERSIONS)`, ISO_NAMES[u[G.MVCC_ISO]]);
    const nver = Math.min(8, u[G.MVCC_VERS]);
    for (let i = 0; i < nver; i++) {
      const o = i * 8;
      const key = vers[o], ver = vers[o + 1], ctxId = vers[o + 2], bts = vers[o + 4], ets = vers[o + 5], val = vers[o + 6], st = vers[o + 7];
      const ry = y + 32 + i * 44;
      if (ry + 36 > y + topH - 4) break;
      ctx.fillStyle = C.bed; ctx.fillRect(x + 12, ry, lw - 24, 36);
      ctx.strokeStyle = st === 2 ? C.fault : (ver === 0 ? C.info : C.ok);
      ctx.strokeRect(x + 12.5, ry + 0.5, lw - 25, 35);
      ctx.fillStyle = C.signal; ctx.font = MONO_B;
      ctx.fillText(`KEY K${key} · v${ver}`, x + 20, ry + 15);
      ctx.fillStyle = C.ink; ctx.font = MONO;
      ctx.fillText(`val=${val} · created=T${ctxId} · ts=[${bts}, ${ets >= 99 ? "∞" : ets})`, x + 122, ry + 15);
      ctx.fillStyle = st === 2 ? C.fault : C.ok;
      ctx.fillText(st === 2 ? "ABORTED (SSI/FCW ROLLBACK)" : "COMMITTED VISIBLE VERSION", x + 20, ry + 29);
    }

    // Top-Right: Live 4x4 Conflict-Edge Matrix
    const rx = x + lw + gap;
    box(rx, y, rw, topH, "LIVE 4×4 CONFLICT-EDGE MATRIX", `${u[G.MVCC_RW]} RW · ${u[G.MVCC_DANG]} DANG`);
    const cellS = Math.min(44, Math.floor((Math.min(rw - 48, topH - 54)) / 4));
    const mx0 = rx + 42, my0 = y + 42;
    ctx.font = MONO_B;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = C.muted; ctx.textAlign = "center";
      ctx.fillText(`T${i}`, mx0 + i * cellS + cellS / 2, my0 - 8);
      ctx.fillText(`T${i}`, mx0 - 16, my0 + i * cellS + cellS / 2 + 4);
    }
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const ek = mat[r * 4 + c];
        const cx0 = mx0 + c * cellS, cy0 = my0 + r * cellS;
        ctx.fillStyle = ek === 4 ? "#421614" : (ek === 3 ? "#332912" : (ek === 2 ? "#13291b" : (ek === 1 ? "#3a1b10" : C.bed)));
        ctx.fillRect(cx0, cy0, cellS - 2, cellS - 2);
        ctx.strokeStyle = ek === 4 ? C.fault : (ek === 1 ? C.signal : C.rule);
        ctx.strokeRect(cx0 + 0.5, cy0 + 0.5, cellS - 3, cellS - 3);
        ctx.fillStyle = ek === 4 ? C.fault : (ek === 3 ? C.warn : (ek === 2 ? C.ok : (ek === 1 ? C.signal : C.muted)));
        ctx.fillText(EDGE_LABELS[ek] || "·", cx0 + (cellS - 2) / 2, cy0 + (cellS - 2) / 2 + 4);
      }
    }
    ctx.textAlign = "left";
    const txX = mx0 + 4 * cellS + 16;
    for (let t = 0; t < 4; t++) {
      const o = t * 8;
      const st = txns[o + 3], sts = txns[o + 1], cts = txns[o + 2];
      const ty = my0 + t * 38 + 14;
      ctx.fillStyle = st === 2 ? C.fault : C.ok; ctx.font = MONO_B;
      ctx.fillText(`T${t} ${st === 2 ? "ABORT" : "COMMIT"}`, txX, ty);
      ctx.fillStyle = C.muted; ctx.font = MONO;
      ctx.fillText(`snap=${sts} cts=${cts}`, txX, ty + 14);
    }

    // Bottom: Interleaved Schedule Events
    const by = y + topH + gap;
    box(x, by, w, botH, `INTERLEAVED SCHEDULE // ${SCHED_NAMES[u[G.MVCC_SCHED]]}`, u[G.MVCC_ANOM] ? "ANOMALY" : "SERIALIZABLE");
    const stepW = Math.floor((w - 24 - 5 * 6) / 6);
    for (let i = 0; i < 6; i++) {
      const o = i * 6;
      const stp = evs[o], tx = evs[o + 1], op = evs[o + 2], key = evs[o + 3], val = evs[o + 4], flg = evs[o + 5];
      const bx = x + 12 + i * (stepW + 6), bby = by + 28, bh = botH - 38;
      ctx.fillStyle = C.bed; ctx.fillRect(bx, bby, stepW, bh);
      ctx.strokeStyle = flg === 2 ? C.fault : (flg === 3 ? C.warn : (flg === 1 ? C.signal : C.rule));
      ctx.strokeRect(bx + 0.5, bby + 0.5, stepW - 1, bh - 1);
      ctx.fillStyle = C.muted; ctx.font = MONO; ctx.fillText(`STEP ${stp}`, bx + 8, bby + 16);
      ctx.fillStyle = op === 5 ? C.fault : (op === 4 ? C.ok : C.signal); ctx.font = MONO_B;
      ctx.fillText(`T${tx} · ${OP_LABELS[op] || "OP"}`, bx + 8, bby + 36);
      ctx.fillStyle = C.ink; ctx.font = MONO;
      ctx.fillText(`key=K${key} val=${val}`, bx + 8, bby + 54);
      ctx.fillStyle = flg === 2 ? C.fault : (flg === 3 ? C.warn : C.info);
      ctx.fillText(flg === 2 ? "SSI/FCW ABORT" : (flg === 3 ? "ANOMALY COMMIT" : (flg === 1 ? "CONFLICT EDGE" : "OK")), bx + 8, bby + 74);
    }
  }

  function drawVecStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const codecsU = new Uint32Array(memory.buffer, basePtr + OFF.VEC_CODECS, 32);
    const codecsF = new Float32Array(memory.buffer, basePtr + OFF.VEC_CODECS, 32);
    const gap = 8, topH = Math.floor(h * 0.62), botH = h - topH - gap;
    const pw = Math.floor((w - gap) / 2), pw2 = w - pw - gap;
    const iy = y + 26, ih = topH - 34;

    box(x, y, pw, topH, `1024-ROW SELECTION MASK (val > ${Math.round(f[G.VEC_THRESH])}) + DENSITY`, `${u[G.VEC_SEL]}/1024 (${f[G.VEC_SEL_PCT].toFixed(1)}%)`);
    blitFb(OFF.FB_L, x + 8, iy, pw - 16, ih);

    const rx = x + pw + gap;
    box(rx, y, pw2, topH, `32-CHUNK CODEC BYTE DENSITY (${CODEC_NAMES[u[G.VEC_CODEC]].toUpperCase()})`, `${u[G.VEC_COMP_B]}B / 4096B`);
    blitFb(OFF.FB_R, rx + 8, iy, pw2 - 16, ih);

    const by = y + topH + gap;
    box(x, by, w, botH, "COLUMNAR CODEC BENCHMARK (1024 × u32 = 4096B RAW)", `MASKED SUM = ${u[G.VEC_SUM]}`);
    const cw = Math.floor((w - 24 - 3 * 8) / 4);
    const auxLabels = ["Runs", "Dict Card", "Max Bits", "Chunks"];
    for (let i = 0; i < 4; i++) {
      const o = i * 8;
      const bytes = codecsU[o], ratio = codecsF[o + 1], aux = codecsU[o + 2], saved = codecsF[o + 4], active = codecsU[o + 5];
      const bx = x + 12 + i * (cw + 8), bby = by + 26, bh = botH - 34;
      ctx.fillStyle = active ? "#221410" : C.bed; ctx.fillRect(bx, bby, cw, bh);
      ctx.strokeStyle = active ? C.signal : C.rule; ctx.strokeRect(bx + 0.5, bby + 0.5, cw - 1, bh - 1);
      ctx.fillStyle = active ? C.signal : C.ink; ctx.font = MONO_B;
      ctx.fillText(CODEC_NAMES[i].toUpperCase(), bx + 8, bby + 16);
      ctx.fillStyle = C.ok; ctx.textAlign = "right";
      ctx.fillText(`${ratio.toFixed(2)}×`, bx + cw - 8, bby + 16);
      ctx.textAlign = "left";
      ctx.fillStyle = C.ink; ctx.font = MONO;
      ctx.fillText(`${bytes} B (${saved.toFixed(1)}% saved)`, bx + 8, bby + 36);
      ctx.fillStyle = C.info;
      ctx.fillText(`${auxLabels[i]}: ${aux}`, bx + 8, bby + 53);
      const frac = Math.min(1, bytes / 4096);
      ctx.fillStyle = C.raised; ctx.fillRect(bx + 8, bby + bh - 16, cw - 16, 8);
      ctx.fillStyle = active ? C.signal : C.ok; ctx.fillRect(bx + 8, bby + bh - 16, Math.max(3, (cw - 16) * frac), 8);
    }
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
    ctx.fillText(`DB ENGINE STUDIO #86 (WAVE EG) // ${MODES[mode].toUpperCase()} · ZERO-IMPORT BLOOD WASM`, pad + 24, pad + 16);
    ctx.fillStyle = C.ok; ctx.font = MONO; ctx.textAlign = "right";
    ctx.fillText(`SLAB 64 KiB · 0 ALLOCS · FRAME #${u[G.FRAME]}`, pad + tw - 10, pad + 16);
    ctx.textAlign = "left";

    if (mode === 0) drawSqlStage(tx, ty, tw, th);
    else if (mode === 1) drawOptStage(tx, ty, tw, th);
    else if (mode === 2) drawMvccStage(tx, ty, tw, th);
    else drawVecStage(tx, ty, tw, th);

    const fy = H - pad - footH;
    ctx.fillStyle = C.face; ctx.fillRect(pad, fy, tw, footH);
    ctx.strokeStyle = C.rule; ctx.strokeRect(pad + 0.5, fy + 0.5, tw - 1, footH - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO;
    ctx.fillText("WAVE EG · bm_sql_parse · bm_rel_plan · bm_mvcc_txn · bm_columnar_vec", pad + 10, fy + 16);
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
      return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_db_engine", version: "0.1.0" }, capabilities: { tools: {} } } };
    }
    if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      return { jsonrpc: "2.0", id, result: { tools: [
        { name: "get_state", description: "Return deterministic Studio #86 Database Engine snapshot and telemetry." },
        { name: "set_mode", description: "Set stage (0=SQL Parse, 1=System-R DP, 2=MVCC+SSI, 3=Columnar+Codecs)." },
        { name: "set_sql_preset", description: "Set SQL query preset (0=Star-Join, 1=Recursive CTE, 2=Window Rank, 3=Invalid Col Err)." },
        { name: "set_opt_selectivity", description: "Set optimizer filter selectivity (0.02..1.00)." },
        { name: "set_opt_skew", description: "Set optimizer Zipfian skew (0.00..2.00)." },
        { name: "set_opt_rels", description: "Set DP join relation count (3..6)." },
        { name: "set_mvcc_iso", description: "Set MVCC isolation (0=Read Committed, 1=Snapshot Isolation, 2=Serializable SSI)." },
        { name: "set_mvcc_sched", description: "Set concurrency schedule (0=Write Skew, 1=Phantom, 2=Write-Write, 3=RO Safe)." },
        { name: "set_vec_thresh", description: "Set vectorized filter threshold (0..1000)." },
        { name: "set_vec_codec", description: "Set columnar codec (0=RLE, 1=Dictionary, 2=DeltaBitPack, 3=Hybrid)." },
        { name: "set_vec_dist", description: "Set 1024-row batch distribution (0..3)." },
        { name: "set_param", description: "Set parameter pid (0..9) to val." },
      ] } };
    }
    if (method === "tools/call") {
      const p = req.params || {}; const a = p.arguments || {};
      if (p.name === "set_mode") wasm.set_mode(Number(a.mode || 0));
      else if (p.name === "set_sql_preset") wasm.set_param(1, Number(a.preset || 0));
      else if (p.name === "set_opt_selectivity") wasm.set_param(2, Number(a.selectivity ?? 0.25));
      else if (p.name === "set_opt_skew") wasm.set_param(3, Number(a.skew ?? 0.80));
      else if (p.name === "set_opt_rels") wasm.set_param(4, Number(a.rels ?? 5));
      else if (p.name === "set_mvcc_iso") wasm.set_param(5, Number(a.iso ?? 2));
      else if (p.name === "set_mvcc_sched") wasm.set_param(6, Number(a.sched ?? 0));
      else if (p.name === "set_vec_thresh") wasm.set_param(7, Number(a.thresh ?? 420));
      else if (p.name === "set_vec_codec") wasm.set_param(8, Number(a.codec ?? 0));
      else if (p.name === "set_vec_dist") wasm.set_param(9, Number(a.dist ?? 0));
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
      $("btn-sql-" + i).addEventListener("click", () => { wasm.set_param(1, i); wasm.set_mode(0); refresh(); });
      $("btn-cod-" + i).addEventListener("click", () => { wasm.set_param(8, i); wasm.set_mode(3); refresh(); });
    }
    for (let i = 0; i < 3; i++) {
      $("btn-iso-" + i).addEventListener("click", () => { wasm.set_param(5, i); wasm.set_mode(2); refresh(); });
    }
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
      wasm.init_studio(8600);
      wasm.set_mode(mode);
      if (reducedMotion) wasm.set_run(0);
      refresh();
    });

    $("ctl-sel").addEventListener("input", (e) => { wasm.set_param(2, Number(e.target.value)); wasm.set_mode(1); refresh(); });
    $("ctl-skew").addEventListener("input", (e) => { wasm.set_param(3, Number(e.target.value)); wasm.set_mode(1); refresh(); });
    $("ctl-rels").addEventListener("input", (e) => { wasm.set_param(4, Number(e.target.value)); wasm.set_mode(1); refresh(); });
    $("ctl-sched").addEventListener("change", (e) => { wasm.set_param(6, Number(e.target.value)); wasm.set_mode(2); refresh(); });
    $("ctl-thresh").addEventListener("input", (e) => { wasm.set_param(7, Number(e.target.value)); wasm.set_mode(3); refresh(); });
    $("ctl-dist").addEventListener("change", (e) => { wasm.set_param(9, Number(e.target.value)); wasm.set_mode(3); refresh(); });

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
      const resp = await fetch("./web_db_engine.wasm");
      if (!resp.ok) throw new Error("HTTP " + resp.status + " fetching web_db_engine.wasm");
      const buf = await resp.arrayBuffer();
      wasmBytes = buf.byteLength;
      const mod = new WebAssembly.Module(buf);
      importCount = WebAssembly.Module.imports(mod).length;
      const { instance } = await WebAssembly.instantiate(buf, {});
      wasm = instance.exports;
      memory = wasm.memory;
      exportCount = Object.keys(wasm).length;
      wasm.init_studio(8600);
      basePtr = wasm.get_base_ptr();
      snapPtr = wasm.get_snap_ptr();
      sqlPtr = wasm.get_sql_ptr();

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
        set_sql_preset: (p) => { const r = wasm.set_param(1, Number(p)); refresh(); return r; },
        set_opt_selectivity: (v) => { const r = wasm.set_param(2, Number(v)); refresh(); return r; },
        set_opt_skew: (v) => { const r = wasm.set_param(3, Number(v)); refresh(); return r; },
        set_opt_rels: (v) => { const r = wasm.set_param(4, Number(v)); refresh(); return r; },
        set_mvcc_iso: (v) => { const r = wasm.set_param(5, Number(v)); refresh(); return r; },
        set_mvcc_sched: (v) => { const r = wasm.set_param(6, Number(v)); refresh(); return r; },
        set_vec_thresh: (v) => { const r = wasm.set_param(7, Number(v)); refresh(); return r; },
        set_vec_codec: (v) => { const r = wasm.set_param(8, Number(v)); refresh(); return r; },
        set_vec_dist: (v) => { const r = wasm.set_param(9, Number(v)); refresh(); return r; },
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
