// SPDX-License-Identifier: MIT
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
    DES_QLEN: 3400 * 4,
    DES_UTIL_T: 3448 * 4,
    DES_HIST: 3496 * 4,
    DES_FEL: 3512 * 4,
    QN_X: 3528 * 4,
    QN_R: 3560 * 4,
    QN_ST_UTIL: 3592 * 4,
    QN_ST_QLEN: 3596 * 4,
    QN_ST_DEM: 3600 * 4,
    QN_ERL_B: 3604 * 4,
    QN_ERL_C: 3620 * 4,
    PN_PI: 3636 * 4,
    PN_PLACES: 3668 * 4,
    PN_CUR_TOK: 3674 * 4,
    PN_SSA_HIST: 3680 * 4,
    PN_LAST_TR: 3728 * 4,
    FT_BIRN: 3732 * 4,
    FT_FV: 3738 * 4,
    FT_PROBS: 3744 * 4,
    FT_MCS: 3750 * 4,
    FT_WEIB_R: 3766 * 4,
    FT_WEIB_H: 3798 * 4,
    FT_MKV_A: 3830 * 4,
  };

  const STAGES = ["des_kernel", "queueing_net", "gspn_ctmc", "fault_tree_reliability"];
  const STATIONS = ["API GW", "APP WORK", "PRIMARY DB", "CACHE"];
  const EVENTS = ["E0:Grid", "E1:Gen", "E2:Ctrl", "E3:ChilA", "E4:ChilB", "E5:ChilC"];
  const PLACES = ["P0:Slots", "P1:Queue", "P2:Idle", "P3:Busy", "P4:Disp*", "P5:Fail"];

  const G = {
    STAGE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
    SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12,
    DES_LAMBDA: 16, DES_MU: 17, DES_SERVERS: 18,
    QN_POP: 19, QN_THINK: 20, QN_DB_SCALE: 21,
    PN_ARRIVE: 22, PN_SERVE: 23, PN_FAIL: 24,
    FT_BASE_P: 25, FT_BETA: 26, FT_REPAIR: 27,
    DES_UTIL: 32, DES_L: 33, DES_W: 34, DES_LITTLE_ERR: 35, DES_FEL_MAX: 36, DES_COMPLETED: 37, DES_P95_WAIT: 38, DES_EFF_LAMBDA: 39,
    QN_X: 40, QN_R: 41, QN_ASYMP_X: 42, QN_BOTTLENECK: 43, QN_ERLANG_B: 44, QN_ERLANG_C: 45, QN_SLA_SERVERS: 46, QN_JACKSON_L: 47,
    PN_STATES: 48, PN_DEADLOCKS: 49, PN_THROUGHPUT: 50, PN_MEAN_TOK: 51, PN_UTIL: 52, PN_RESIDUAL: 53, PN_SSA_FIRES: 54, PN_P_INV_OK: 55,
    FT_TOP_PROB: 56, FT_MCS_COUNT: 57, FT_MIN_CUT: 58, FT_MAX_BIRNBAUM: 59, FT_CRIT_EVENT: 60, FT_WEIBULL_MTTF: 61, FT_MARKOV_AVAIL: 62, FT_WEIBULL_R2: 63,
  };

  const C = {
    bed: "#0D0F12", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
    sec: "#c5cbcb", muted: "#9da7aa", rule: "#303539", edge: "#687175",
    signal: "#ff713d", ok: "#9bd8b2", warn: "#f6cb73", fault: "#ff8176", info: "#9ccbdb",
  };
  const MONO = '10px "JetBrains Mono", ui-monospace, monospace';
  const MONO_B = '600 10.5px "JetBrains Mono", ui-monospace, monospace';

  let wasm = null, memory = null;
  let basePtr = 0, snapPtr = 0;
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

  function fmtCut(mask) {
    const out = [];
    for (let i = 0; i < 6; i++) if ((mask >>> i) & 1) out.push("E" + i);
    return "{" + out.join(",") + "}";
  }

  function buildState() {
    const snap = JSON.parse(readSnap());
    const u = gU32(), f = gF32();
    return {
      ...snap,
      stage: wasm.get_stage(),
      hash: hex32(wasm.get_hash()),
      imports: importCount,
      exports: exportCount,
      wasm_bytes: wasmBytes,
      telemetry: {
        des_util: Number(wasm.get_des_util().toFixed(4)),
        des_l: Number(wasm.get_des_l().toFixed(4)),
        des_w: Number(wasm.get_des_w().toFixed(4)),
        des_little_err: Number(wasm.get_des_little_err().toFixed(5)),
        des_fel_max: wasm.get_des_fel_max(),
        des_completed: wasm.get_des_completed(),
        des_p95_wait: Number(f[G.DES_P95_WAIT].toFixed(3)),
        mva_x: Number(wasm.get_mva_throughput().toFixed(4)),
        mva_r: Number(wasm.get_mva_response().toFixed(4)),
        mva_bottleneck: STATIONS[wasm.get_mva_bottleneck()],
        erlang_b: Number(wasm.get_erlang_b().toFixed(4)),
        erlang_c: Number(wasm.get_erlang_c().toFixed(4)),
        sla_servers: wasm.get_sla_servers(),
        jackson_l: Number(f[G.QN_JACKSON_L].toFixed(3)),
        gspn_states: wasm.get_gspn_states(),
        gspn_mean_tokens: Number(wasm.get_gspn_mean_tokens().toFixed(4)),
        gspn_throughput: Number(wasm.get_gspn_throughput().toFixed(4)),
        gspn_residual: Number(wasm.get_gspn_residual().toExponential(2)),
        gspn_p_inv_ok: u[G.PN_P_INV_OK],
        ft_top_prob: Number(wasm.get_ft_top_prob().toFixed(5)),
        ft_mcs_count: wasm.get_ft_mcs_count(),
        ft_birnbaum_e0: Number(wasm.get_ft_birnbaum(0).toFixed(4)),
        ft_weibull_mttf: Number(wasm.get_ft_weibull_mttf().toFixed(2)),
        ft_markov_avail: Number(wasm.get_ft_markov_avail().toFixed(5)),
        slab_kib: u[G.SLAB_KIB],
      },
    };
  }

  function syncDom() {
    const u = gU32(), f = gF32();
    const st = wasm.get_stage();
    const srv = u[G.DES_SERVERS];
    const slab = u[G.SLAB_KIB], fps = f[G.RENDER_FPS];

    setText("b-hash", hex32(wasm.get_hash()));
    setText("b-slab", `${slab} KiB · ${u[G.HEAP_ALLOCS]} allocs`);
    setText("ctl-sub", "stage=" + STAGES[st]);
    for (let i = 0; i < 4; i++) {
      toggleCls("stage-" + i, "active", i === st);
      const t = $("stage-" + i); if (t) t.setAttribute("aria-selected", String(i === st));
    }
    for (let c = 1; c <= 4; c++) toggleCls("btn-srv-" + c, "active", c === srv);
    setText("btn-run", u[G.RUN] ? "Pause" : "Run");

    setVal("ctl-des-lam", f[G.DES_LAMBDA].toFixed(2));
    setVal("ctl-des-mu", f[G.DES_MU].toFixed(2));
    setVal("ctl-qn-pop", String(u[G.QN_POP]));
    setVal("ctl-qn-z", f[G.QN_THINK].toFixed(2));
    setVal("ctl-qn-db", f[G.QN_DB_SCALE].toFixed(2));
    setVal("ctl-pn-arr", f[G.PN_ARRIVE].toFixed(2));
    setVal("ctl-pn-srv", f[G.PN_SERVE].toFixed(2));
    setVal("ctl-pn-fail", f[G.PN_FAIL].toFixed(2));
    setVal("ctl-ft-p", f[G.FT_BASE_P].toFixed(2));
    setVal("ctl-ft-beta", f[G.FT_BETA].toFixed(2));
    setVal("ctl-ft-rep", f[G.FT_REPAIR].toFixed(2));

    setText("v-des-lam", f[G.DES_LAMBDA].toFixed(2));
    setText("v-des-mu", f[G.DES_MU].toFixed(2));
    setText("v-des-srv", `c = ${srv}`);
    setText("v-qn-pop", String(u[G.QN_POP]));
    setText("v-qn-z", f[G.QN_THINK].toFixed(2));
    setText("v-qn-db", f[G.QN_DB_SCALE].toFixed(2) + "×");
    setText("v-pn-arr", f[G.PN_ARRIVE].toFixed(2));
    setText("v-pn-srv", f[G.PN_SERVE].toFixed(2));
    setText("v-pn-fail", f[G.PN_FAIL].toFixed(2));
    setText("v-ft-p", f[G.FT_BASE_P].toFixed(2));
    setText("v-ft-beta", f[G.FT_BETA].toFixed(2));
    setText("v-ft-rep", f[G.FT_REPAIR].toFixed(2));

    const banner = $("stage-banner");
    if (banner) {
      let cls = "ok-banner";
      if (st === 0) {
        const util = wasm.get_des_util();
        cls = util > 0.92 ? "warn-banner" : "ok-banner";
        setText("banner-text", `DES KERNEL — M/M/${srv} (λ=${f[G.DES_LAMBDA].toFixed(2)}, μ=${f[G.DES_MU].toFixed(2)}) · ρ=${(util * 100).toFixed(1)}% · L=${wasm.get_des_l().toFixed(2)} · W=${wasm.get_des_w().toFixed(2)} · Little Err=${(wasm.get_des_little_err() * 100).toFixed(2)}% · FEL peak=${wasm.get_des_fel_max()}`);
        setText("banner-right", `LITTLE ERR ${(wasm.get_des_little_err() * 100).toFixed(2)}%`);
      } else if (st === 1) {
        const bn = wasm.get_mva_bottleneck();
        cls = bn === 2 ? "info-banner" : "ok-banner";
        setText("banner-text", `QUEUEING NET — MVA N=${u[G.QN_POP]} Z=${f[G.QN_THINK].toFixed(2)} · X(N)=${wasm.get_mva_throughput().toFixed(3)} (max ${f[G.QN_ASYMP_X].toFixed(2)}) · R(N)=${wasm.get_mva_response().toFixed(2)} · Bottleneck=${STATIONS[bn]} · Erlang-B=${wasm.get_erlang_b().toFixed(3)} · Erlang-C=${wasm.get_erlang_c().toFixed(3)} · SLA c=${wasm.get_sla_servers()}`);
        setText("banner-right", `BN: ${STATIONS[bn]}`);
      } else if (st === 2) {
        cls = u[G.PN_P_INV_OK] ? "ok-banner" : "fault-banner";
        setText("banner-text", `GSPN / CTMC — ${wasm.get_gspn_states()} tangible states · 0 deadlocks · P-Invariants=${u[G.PN_P_INV_OK] ? "PRESERVED" : "BROKEN"} · E[Queue]=${wasm.get_gspn_mean_tokens().toFixed(2)} · Tput=${wasm.get_gspn_throughput().toFixed(3)} · ||πQ||₁=${wasm.get_gspn_residual().toExponential(1)}`);
        setText("banner-right", `${wasm.get_gspn_states()} CTMC STATES`);
      } else {
        const avail = wasm.get_ft_markov_avail();
        cls = avail >= 0.95 ? "ok-banner" : (avail >= 0.85 ? "warn-banner" : "fault-banner");
        const crit = u[G.FT_CRIT_EVENT];
        setText("banner-text", `FAULT TREE & RELIABILITY — Exact P(Top)=${(wasm.get_ft_top_prob() * 100).toFixed(2)}% · ${wasm.get_ft_mcs_count()} MCS (min ${u[G.FT_MIN_CUT]}) · Top Birnbaum=${EVENTS[crit]} (${f[G.FT_MAX_BIRNBAUM].toFixed(3)}) · Weibull MTTF=${wasm.get_ft_weibull_mttf().toFixed(1)} (R²=${f[G.FT_WEIBULL_R2].toFixed(3)}) · 2-of-3 Avail=${(avail * 100).toFixed(2)}%`);
        setText("banner-right", `AVAIL ${(avail * 100).toFixed(2)}%`);
      }
      banner.className = "status-banner " + cls;
    }

    if (st === 0) {
      setText("k0-k", "DES Util & Mean L"); setText("k0-v", `ρ=${(wasm.get_des_util() * 100).toFixed(1)}% · L=${wasm.get_des_l().toFixed(2)}`);
      setText("k1-k", "Little's Law & W"); setText("k1-v", `W=${wasm.get_des_w().toFixed(2)} · err ${(wasm.get_des_little_err() * 100).toFixed(2)}%`);
      setText("k2-k", "FEL Peak & P95 Wait"); setText("k2-v", `FEL=${wasm.get_des_fel_max()} · P95=${f[G.DES_P95_WAIT].toFixed(2)} (${wasm.get_des_completed()})`);
    } else if (st === 1) {
      setText("k0-k", "MVA X(N) & Bound"); setText("k0-v", `${wasm.get_mva_throughput().toFixed(3)} / ${f[G.QN_ASYMP_X].toFixed(2)} max`);
      setText("k1-k", "MVA R(N) & Bottleneck"); setText("k1-v", `R=${wasm.get_mva_response().toFixed(2)} · ${STATIONS[wasm.get_mva_bottleneck()]}`);
      setText("k2-k", "Erlang-B/C & SLA c"); setText("k2-v", `B=${wasm.get_erlang_b().toFixed(2)} C=${wasm.get_erlang_c().toFixed(2)} · c=${wasm.get_sla_servers()}`);
    } else if (st === 2) {
      setText("k0-k", "CTMC States & Residual"); setText("k0-v", `${wasm.get_gspn_states()} states · ${wasm.get_gspn_residual().toExponential(1)}`);
      setText("k1-k", "E[Queue] & Tput"); setText("k1-v", `${wasm.get_gspn_mean_tokens().toFixed(2)} tok · X=${wasm.get_gspn_throughput().toFixed(2)}`);
      setText("k2-k", "P-Invariants & SSA"); setText("k2-v", `${u[G.PN_P_INV_OK] ? "VALID ✓" : "ERR"} · ${u[G.PN_SSA_FIRES]} fires`);
    } else {
      setText("k0-k", "Exact P(Top) & MCS"); setText("k0-v", `${(wasm.get_ft_top_prob() * 100).toFixed(2)}% · ${wasm.get_ft_mcs_count()} MCS`);
      setText("k1-k", "Top Birnbaum Imp"); setText("k1-v", `${EVENTS[u[G.FT_CRIT_EVENT]]} (${f[G.FT_MAX_BIRNBAUM].toFixed(3)})`);
      setText("k2-k", "Weibull & Markov A"); setText("k2-v", `MTTF=${wasm.get_ft_weibull_mttf().toFixed(1)} · A=${(wasm.get_ft_markov_avail() * 100).toFixed(2)}%`);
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

  function drawDesStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const qlen = new Float32Array(memory.buffer, basePtr + OFF.DES_QLEN, 48);
    const utilT = new Float32Array(memory.buffer, basePtr + OFF.DES_UTIL_T, 48);
    const hist = new Float32Array(memory.buffer, basePtr + OFF.DES_HIST, 16);
    const fel = new Float32Array(memory.buffer, basePtr + OFF.DES_FEL, 16);
    const gap = 8, topH = Math.floor(h * 0.56), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.58), rw = w - lw - gap;

    box(x, y, lw, topH, `M/M/${u[G.DES_SERVERS]} QUEUE TRAJECTORY L(t) & UTILIZATION ρ(t)`, `LITTLE ERR ${(wasm.get_des_little_err() * 100).toFixed(2)}%`);
    const gx = x + 36, gy = y + 26, gw = lw - 48, gh = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    let maxQ = 8.0;
    for (let i = 0; i < 48; i++) maxQ = Math.max(maxQ, qlen[i] * 1.15);
    const mx = (i) => gx + (i / 47) * gw;
    const myQ = (v) => gy + gh - (Math.min(maxQ, v) / maxQ) * (gh - 8) - 4;
    const myU = (v) => gy + gh - Math.min(1.0, v) * (gh - 8) - 4;
    // Area under L(t)
    ctx.fillStyle = "rgba(255, 113, 61, 0.14)";
    ctx.beginPath();
    ctx.moveTo(mx(0), gy + gh);
    for (let i = 0; i < 48; i++) ctx.lineTo(mx(i), myQ(qlen[i]));
    ctx.lineTo(mx(47), gy + gh);
    ctx.closePath(); ctx.fill();
    // L(t) polyline
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 48; i++) { if (i === 0) ctx.moveTo(mx(i), myQ(qlen[i])); else ctx.lineTo(mx(i), myQ(qlen[i])); }
    ctx.stroke();
    // Running rho(t)
    ctx.strokeStyle = C.ok; ctx.lineWidth = 1.8; ctx.beginPath();
    for (let i = 0; i < 48; i++) { if (i === 0) ctx.moveTo(mx(i), myU(utilT[i])); else ctx.lineTo(mx(i), myU(utilT[i])); }
    ctx.stroke();
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText(maxQ.toFixed(0), x + 8, gy + 10); ctx.fillText("0", x + 16, gy + gh);
    ctx.fillStyle = C.signal; ctx.fillText(`■ In-System L(t) [avg ${wasm.get_des_l().toFixed(2)}]`, gx + 4, y + topH - 6);
    ctx.fillStyle = C.ok; ctx.fillText(`■ Utilization ρ(t) [${(wasm.get_des_util() * 100).toFixed(1)}%]`, gx + 204, y + topH - 6);

    const rx = x + lw + gap;
    box(rx, y, rw, topH, "WAITING TIME HISTOGRAM & P95 MARKER", `P95=${f[G.DES_P95_WAIT].toFixed(2)}s`);
    const hx = rx + 12, hy = y + 26, hw = rw - 24, hh = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(hx, hy, hw, hh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(hx + 0.5, hy + 0.5, hw - 1, hh - 1);
    let maxH = 1.0;
    for (let i = 0; i < 16; i++) maxH = Math.max(maxH, hist[i]);
    const bw = hw / 16;
    for (let i = 0; i < 16; i++) {
      const bh = (hist[i] / maxH) * (hh - 10);
      ctx.fillStyle = i < 4 ? C.ok : (i < 10 ? C.info : C.warn);
      ctx.fillRect(hx + i * bw + 2, hy + hh - 2 - bh, Math.max(3, bw - 4), bh);
    }
    const p95x = hx + Math.min(0.98, f[G.DES_P95_WAIT] / 4.0) * hw;
    ctx.save(); ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(p95x, hy); ctx.lineTo(p95x, hy + hh); ctx.stroke(); ctx.restore();
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText("0.0s", hx + 2, y + topH - 6); ctx.fillText("2.0s", hx + hw * 0.47, y + topH - 6); ctx.fillText("4.0s+", hx + hw - 32, y + topH - 6);

    const by = y + topH + gap;
    box(x, by, lw, botH, "BINARY MIN-HEAP FUTURE EVENT LIST (FEL) & LITTLE'S LAW", `PEAK=${wasm.get_des_fel_max()}`);
    ctx.font = MONO;
    ctx.fillStyle = C.ink;
    ctx.fillText(`Little's Law: L = ${wasm.get_des_l().toFixed(3)}   vs   λ_eff · W = ${(f[G.DES_EFF_LAMBDA] * wasm.get_des_w()).toFixed(3)}   (rel err ${(wasm.get_des_little_err() * 100).toFixed(3)}%)`, x + 10, by + 36);
    ctx.fillStyle = C.muted;
    ctx.fillText("ACTIVE MIN-HEAP FEL SNAPSHOT (Δt FROM CLOCK):", x + 10, by + 56);
    for (let i = 0; i < 6; i++) {
      const dt = fel[i * 2], kind = Math.round(fel[i * 2 + 1]);
      if (kind === 0) continue;
      const cx = x + 10 + (i % 3) * Math.floor((lw - 20) / 3);
      const cy = by + 76 + Math.floor(i / 3) * 24;
      ctx.fillStyle = kind === 1 ? "#101b22" : "#281711";
      ctx.fillRect(cx, cy - 12, Math.floor((lw - 32) / 3), 18);
      ctx.strokeStyle = kind === 1 ? C.info : C.signal;
      ctx.strokeRect(cx + 0.5, cy - 11.5, Math.floor((lw - 32) / 3) - 1, 17);
      ctx.fillStyle = kind === 1 ? C.info : C.signal;
      ctx.fillText(`#${i} ${kind === 1 ? "ARR" : "DEP"} +${dt.toFixed(2)}s`, cx + 6, cy + 1);
    }

    box(rx, by, rw, botH, "48×32 SLAB FBs (L(t) HEAT / ρ(t) TRACE)", "LINEAR MEM");
    const fw = Math.floor((rw - 24) / 2);
    blitFb(OFF.FB_L, rx + 8, by + 26, fw, botH - 34);
    blitFb(OFF.FB_R, rx + 16 + fw, by + 26, fw, botH - 34);
  }

  function drawQnStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const xCur = new Float32Array(memory.buffer, basePtr + OFF.QN_X, 32);
    const rCur = new Float32Array(memory.buffer, basePtr + OFF.QN_R, 32);
    const stU = new Float32Array(memory.buffer, basePtr + OFF.QN_ST_UTIL, 4);
    const stL = new Float32Array(memory.buffer, basePtr + OFF.QN_ST_QLEN, 4);
    const stD = new Float32Array(memory.buffer, basePtr + OFF.QN_ST_DEM, 4);
    const erlB = new Float32Array(memory.buffer, basePtr + OFF.QN_ERL_B, 16);
    const erlC = new Float32Array(memory.buffer, basePtr + OFF.QN_ERL_C, 16);
    const pop = u[G.QN_POP], bn = wasm.get_mva_bottleneck(), asymp = f[G.QN_ASYMP_X];
    const gap = 8, topH = Math.floor(h * 0.56), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.56), rw = w - lw - gap;

    box(x, y, lw, topH, `EXACT REISER-LAVENBERG MVA // X(N) & R(N) (N=${pop})`, `X_MAX=${asymp.toFixed(2)}`);
    const gx = x + 36, gy = y + 26, gw = lw - 48, gh = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    const maxY = asymp * 1.18;
    const maxR = Math.max(4.0, rCur[31] * 1.1);
    const mx = (n) => gx + ((n - 1) / 31) * gw;
    const myX = (v) => gy + gh - (v / maxY) * (gh - 10) - 5;
    const myR = (v) => gy + gh - (v / maxR) * (gh - 10) - 5;
    // Asymptotic bound dashed line
    const ay = myX(asymp);
    ctx.save(); ctx.strokeStyle = C.warn; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(gx, ay); ctx.lineTo(gx + gw, ay); ctx.stroke(); ctx.restore();
    // X(n)
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2.2; ctx.beginPath();
    for (let i = 0; i < 32; i++) { if (i === 0) ctx.moveTo(mx(i + 1), myX(xCur[i])); else ctx.lineTo(mx(i + 1), myX(xCur[i])); }
    ctx.stroke();
    // R(n)
    ctx.strokeStyle = C.info; ctx.lineWidth = 1.8; ctx.beginPath();
    for (let i = 0; i < 32; i++) { if (i === 0) ctx.moveTo(mx(i + 1), myR(rCur[i])); else ctx.lineTo(mx(i + 1), myR(rCur[i])); }
    ctx.stroke();
    // Selected population cursor
    const cx = mx(pop);
    ctx.strokeStyle = C.ok; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(cx, gy); ctx.lineTo(cx, gy + gh); ctx.stroke();
    ctx.fillStyle = C.signal; ctx.beginPath(); ctx.arc(cx, myX(xCur[pop - 1]), 4, 0, Math.PI * 2); ctx.fill();
    ctx.font = MONO; ctx.fillStyle = C.signal; ctx.fillText(`■ X(N)=${wasm.get_mva_throughput().toFixed(2)}`, gx + 4, y + topH - 6);
    ctx.fillStyle = C.info; ctx.fillText(`■ R(N)=${wasm.get_mva_response().toFixed(2)}`, gx + 102, y + topH - 6);
    ctx.fillStyle = C.warn; ctx.fillText(`┄ 1/D_max=${asymp.toFixed(2)}`, gx + 198, y + topH - 6);

    const rx = x + lw + gap;
    box(rx, y, rw, topH, "4-STATION UTILIZATION & BOTTLENECK", `BN: ${STATIONS[bn]}`);
    const barW = rw - 195;
    for (let k = 0; k < 4; k++) {
      const ry = y + 34 + k * 42;
      if (ry + 24 > y + topH - 6) break;
      const isBn = k === bn;
      ctx.fillStyle = isBn ? C.signal : C.ink; ctx.font = MONO_B;
      ctx.fillText(STATIONS[k], rx + 10, ry + 12);
      ctx.fillStyle = C.muted; ctx.font = MONO;
      ctx.fillText(`D=${stD[k].toFixed(2)} L=${stL[k].toFixed(2)}`, rx + 10, ry + 26);
      ctx.fillStyle = C.bed; ctx.fillRect(rx + 104, ry + 2, barW, 18);
      ctx.strokeStyle = isBn ? C.signal : C.rule; ctx.strokeRect(rx + 104.5, ry + 2.5, barW - 1, 17);
      ctx.fillStyle = isBn ? C.signal : C.info;
      ctx.fillRect(rx + 105, ry + 3, Math.max(4, Math.min(1, stU[k]) * (barW - 2)), 16);
      ctx.fillStyle = C.ink; ctx.textAlign = "right";
      ctx.fillText((stU[k] * 100).toFixed(1) + "%", rx + rw - 10, ry + 15);
      ctx.textAlign = "left";
    }

    const by = y + topH + gap;
    box(x, by, lw, botH, `ERLANG-B / ERLANG-C CURVES (c=4) · SLA c=${wasm.get_sla_servers()} · JACKSON L=${f[G.QN_JACKSON_L].toFixed(2)}`, `C=${wasm.get_erlang_c().toFixed(2)}`);
    const ex = x + 36, ey = by + 26, ew = lw - 48, eh = botH - 44;
    ctx.fillStyle = C.bed; ctx.fillRect(ex, ey, ew, eh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(ex + 0.5, ey + 0.5, ew - 1, eh - 1);
    const drawCur = (arr, col) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const px = ex + (i / 15) * ew, py = ey + eh - Math.min(1, arr[i]) * (eh - 8) - 4;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    drawCur(erlB, C.ok);
    drawCur(erlC, C.signal);
    ctx.font = MONO; ctx.fillStyle = C.ok; ctx.fillText(`■ Erlang-B (${wasm.get_erlang_b().toFixed(3)})`, ex + 4, by + botH - 5);
    ctx.fillStyle = C.signal; ctx.fillText(`■ Erlang-C (${wasm.get_erlang_c().toFixed(3)})`, ex + 148, by + botH - 5);

    box(rx, by, rw, botH, "48×32 SLAB FBs (MVA CURVE / UTIL BARS)", "LINEAR MEM");
    const fw = Math.floor((rw - 24) / 2);
    blitFb(OFF.FB_L, rx + 8, by + 26, fw, botH - 34);
    blitFb(OFF.FB_R, rx + 16 + fw, by + 26, fw, botH - 34);
  }

  function drawPnStage(x, y, w, h) {
    const u = gU32();
    const pi = new Float32Array(memory.buffer, basePtr + OFF.PN_PI, 12);
    const ePl = new Float32Array(memory.buffer, basePtr + OFF.PN_PLACES, 6);
    const tok = new Uint32Array(memory.buffer, basePtr + OFF.PN_CUR_TOK, 6);
    const ssa = new Float32Array(memory.buffer, basePtr + OFF.PN_SSA_HIST, 48);
    const gap = 8, topH = Math.floor(h * 0.56), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.55), rw = w - lw - gap;

    box(x, y, lw, topH, "FAULT-TOLERANT GSPN (6 PLACES · IMMEDIATE DISPATCH T1)", u[G.PN_P_INV_OK] ? "P-INV VALID ✓" : "P-INV ERR");
    const gx = x + 12, gy = y + 26, gw = lw - 24, gh = topH - 44;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    // 5 visible tangible places + 1 vanishing indicator
    const pos = [
      [0.14, 0.28], [0.46, 0.28], [0.18, 0.72], [0.54, 0.72], [0.34, 0.50], [0.84, 0.72],
    ];
    const pts = pos.map(([px, py]) => [gx + px * gw, gy + py * gh]);
    const arcs = [[0, 1], [1, 4], [2, 4], [4, 3], [3, 0], [3, 2], [3, 5], [2, 5], [5, 2]];
    arcs.forEach(([a, b]) => {
      const [x1, y1] = pts[a], [x2, y2] = pts[b];
      const ang = Math.atan2(y2 - y1, x2 - x1), r = 18;
      const sx = x1 + Math.cos(ang) * r, sy = y1 + Math.sin(ang) * r;
      const ex = x2 - Math.cos(ang) * r, ey = y2 - Math.sin(ang) * r;
      ctx.strokeStyle = (a === 4 || b === 4) ? C.warn : (b === 5 ? C.fault : C.info);
      ctx.lineWidth = (a === 4 || b === 4) ? 2.0 : 1.5;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath(); ctx.moveTo(ex, ey);
      ctx.lineTo(ex - Math.cos(ang - 0.35) * 8, ey - Math.sin(ang - 0.35) * 8);
      ctx.lineTo(ex - Math.cos(ang + 0.35) * 8, ey - Math.sin(ang + 0.35) * 8);
      ctx.closePath(); ctx.fill();
    });
    for (let i = 0; i < 6; i++) {
      const [px, py] = pts[i];
      if (i === 4) {
        ctx.fillStyle = "#262010"; ctx.strokeStyle = C.warn; ctx.lineWidth = 2;
        ctx.fillRect(px - 18, py - 10, 36, 20); ctx.strokeRect(px - 18, py - 10, 36, 20);
        ctx.fillStyle = C.warn; ctx.font = MONO_B; ctx.textAlign = "center";
        ctx.fillText("T1*", px, py + 4);
      } else {
        const active = tok[i] > 0;
        ctx.fillStyle = active ? (i === 5 ? "#261211" : "#102016") : C.raised;
        ctx.strokeStyle = i === 5 ? (active ? C.fault : C.rule) : (active ? C.ok : C.info);
        ctx.lineWidth = active ? 2.2 : 1.5;
        ctx.beginPath(); ctx.arc(px, py, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.textAlign = "center";
        ctx.fillText(String(tok[i]), px, py + 4);
        ctx.fillStyle = C.muted; ctx.font = MONO;
        ctx.fillText(`${PLACES[i]} (${ePl[i].toFixed(1)})`, px, py + 30);
      }
    }
    ctx.textAlign = "left";
    ctx.font = MONO; ctx.fillStyle = C.ok;
    ctx.fillText(`P-Inv: P0+P1+P3=${tok[0] + tok[1] + tok[3]} (=5) · P2+P3+P5=${tok[2] + tok[3] + tok[5]} (=1)`, gx + 4, y + topH - 5);

    const rx = x + lw + gap;
    box(rx, y, rw, topH, `CTMC STEADY-STATE π (12 TANGIBLE STATES)`, `||πQ||₁=${wasm.get_gspn_residual().toExponential(1)}`);
    const cx = rx + 12, cy = y + 26, cw = rw - 24, ch = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(cx, cy, cw, ch);
    ctx.strokeStyle = C.rule; ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
    let maxP = 0.08;
    for (let s = 0; s < 12; s++) maxP = Math.max(maxP, pi[s]);
    const bw = cw / 12;
    for (let s = 0; s < 12; s++) {
      const bh = (pi[s] / maxP) * (ch - 14);
      ctx.fillStyle = s === 0 ? C.ok : (s <= 5 ? C.info : C.fault);
      ctx.fillRect(cx + s * bw + 3, cy + ch - 2 - bh, Math.max(4, bw - 6), bh);
      ctx.fillStyle = C.muted; ctx.font = MONO; ctx.textAlign = "center";
      ctx.fillText("s" + s, cx + s * bw + bw * 0.5, y + topH - 6);
    }
    ctx.textAlign = "left";

    const by = y + topH + gap;
    box(x, by, lw, botH, `GILLESPIE SSA LIVE WORK-IN-PROCESS TRAJECTORY`, `FIRES=${u[G.PN_SSA_FIRES]}`);
    const sx = x + 30, sy = by + 26, sw = lw - 42, sh = botH - 42;
    ctx.fillStyle = C.bed; ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 48; i++) {
      const px = sx + (i / 47) * sw, py = sy + sh - (ssa[i] / 5.5) * (sh - 8) - 4;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText("5", x + 12, sy + 10); ctx.fillText("0", x + 12, sy + sh);
    ctx.fillStyle = C.info; ctx.fillText(`Steady-State E[Queue]=${wasm.get_gspn_mean_tokens().toFixed(2)} · Busy=${(gF32()[G.PN_UTIL] * 100).toFixed(1)}% · Tput=${wasm.get_gspn_throughput().toFixed(2)}`, sx + 4, by + botH - 5);

    box(rx, by, rw, botH, "48×32 SLAB FBs (CTMC π / SSA TRACE)", "LINEAR MEM");
    const fw = Math.floor((rw - 24) / 2);
    blitFb(OFF.FB_L, rx + 8, by + 26, fw, botH - 34);
    blitFb(OFF.FB_R, rx + 16 + fw, by + 26, fw, botH - 34);
  }

  function drawFtStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const birn = new Float32Array(memory.buffer, basePtr + OFF.FT_BIRN, 6);
    const fv = new Float32Array(memory.buffer, basePtr + OFF.FT_FV, 6);
    const mcs = new Uint32Array(memory.buffer, basePtr + OFF.FT_MCS, 16);
    const wbR = new Float32Array(memory.buffer, basePtr + OFF.FT_WEIB_R, 32);
    const mkA = new Float32Array(memory.buffer, basePtr + OFF.FT_MKV_A, 32);
    const nMcs = wasm.get_ft_mcs_count(), crit = u[G.FT_CRIT_EVENT];
    const gap = 8, topH = Math.floor(h * 0.56), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.54), rw = w - lw - gap;

    box(x, y, lw, topH, `COHERENT FAULT TREE DAG (SHARED E0 · ${nMcs} EXACT MCS)`, `P(TOP)=${(wasm.get_ft_top_prob() * 100).toFixed(2)}%`);
    const gx = x + 12, gy = y + 26, gw = lw - 24, gh = topH - 44;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    const pt = (rx0, ry0) => [gx + rx0 * gw, gy + ry0 * gh];
    const topP = pt(0.50, 0.14);
    const gates = [
      { p: pt(0.18, 0.44), lbl: "AND", sub: "PWR" },
      { p: pt(0.45, 0.44), lbl: "AND", sub: "CTRL" },
      { p: pt(0.78, 0.44), lbl: "2/3", sub: "COOL" },
    ];
    const evs = [
      pt(0.14, 0.80), pt(0.30, 0.80), pt(0.46, 0.80),
      pt(0.64, 0.80), pt(0.78, 0.80), pt(0.91, 0.80),
    ];
    const link = (a, b, col) => {
      ctx.strokeStyle = col; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    };
    gates.forEach((g) => link(topP, g.p, C.signal));
    link(gates[0].p, evs[0], C.warn); link(gates[0].p, evs[1], C.info);
    link(gates[1].p, evs[0], C.warn); link(gates[1].p, evs[2], C.info);
    link(gates[2].p, evs[3], C.info); link(gates[2].p, evs[4], C.info); link(gates[2].p, evs[5], C.info);

    const drawGate = (p, lbl, col) => {
      ctx.fillStyle = C.raised; ctx.strokeStyle = col; ctx.lineWidth = 1.8;
      ctx.fillRect(p[0] - 24, p[1] - 11, 48, 22); ctx.strokeRect(p[0] - 24, p[1] - 11, 48, 22);
      ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.textAlign = "center";
      ctx.fillText(lbl, p[0], p[1] + 4);
    };
    drawGate(topP, "TOP OR", C.signal);
    gates.forEach((g) => drawGate(g.p, g.lbl, C.info));
    for (let i = 0; i < 6; i++) {
      const p = evs[i];
      ctx.fillStyle = i === crit ? "#281711" : C.raised;
      ctx.strokeStyle = i === crit ? C.signal : (i === 0 ? C.warn : C.ok);
      ctx.lineWidth = i === crit ? 2.2 : 1.5;
      ctx.beginPath(); ctx.arc(p[0], p[1], 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.textAlign = "center";
      ctx.fillText("E" + i, p[0], p[1] + 4);
    }
    ctx.textAlign = "left";
    let mcsStr = "MCS: ";
    for (let k = 0; k < nMcs && k < 6; k++) mcsStr += fmtCut(mcs[k]) + " ";
    ctx.font = MONO; ctx.fillStyle = C.warn; ctx.fillText(mcsStr, gx + 4, y + topH - 5);

    const rx = x + lw + gap;
    box(rx, y, rw, topH, "BIRNBAUM & FUSSELL-VESELY IMPORTANCE", `CRIT: ${EVENTS[crit]}`);
    const maxB = Math.max(0.05, f[G.FT_MAX_BIRNBAUM]);
    const barW = rw - 170;
    for (let i = 0; i < 6; i++) {
      const ry = y + 30 + i * 28;
      if (ry + 18 > y + topH - 6) break;
      ctx.fillStyle = i === crit ? C.signal : C.ink; ctx.font = MONO_B;
      ctx.fillText(EVENTS[i], rx + 10, ry + 13);
      ctx.fillStyle = C.bed; ctx.fillRect(rx + 80, ry + 2, barW, 14);
      ctx.strokeStyle = C.rule; ctx.strokeRect(rx + 80.5, ry + 2.5, barW - 1, 13);
      ctx.fillStyle = i === crit ? C.signal : C.info;
      ctx.fillRect(rx + 81, ry + 3, Math.max(3, (birn[i] / maxB) * (barW - 2)), 12);
      ctx.fillStyle = C.ink; ctx.font = MONO; ctx.textAlign = "right";
      ctx.fillText(`${birn[i].toFixed(2)} / ${fv[i].toFixed(2)}`, rx + rw - 8, ry + 13);
      ctx.textAlign = "left";
    }

    const by = y + topH + gap;
    box(x, by, lw, botH, `WEIBULL R(t) (β=${f[G.FT_BETA].toFixed(2)} MTTF=${wasm.get_ft_weibull_mttf().toFixed(1)}) & 2-OF-3 MARKOV A(t)`, `A_SS=${(wasm.get_ft_markov_avail() * 100).toFixed(2)}%`);
    const wx = x + 34, wy = by + 26, ww = lw - 46, wh = botH - 44;
    ctx.fillStyle = C.bed; ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(wx + 0.5, wy + 0.5, ww - 1, wh - 1);
    const drawCurve = (arr, col) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i < 32; i++) {
        const px = wx + (i / 31) * ww, py = wy + wh - Math.min(1, arr[i]) * (wh - 8) - 4;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    drawCurve(wbR, C.info);
    drawCurve(mkA, C.ok);
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText("1.0", x + 8, wy + 10); ctx.fillText("0.0", x + 8, wy + wh);
    ctx.fillStyle = C.info; ctx.fillText(`■ Weibull R(t) (R²=${f[G.FT_WEIBULL_R2].toFixed(3)})`, wx + 4, by + botH - 5);
    ctx.fillStyle = C.ok; ctx.fillText(`■ Markov 2-of-3 A(t)`, wx + 196, by + botH - 5);

    box(rx, by, rw, botH, "48×32 SLAB FBs (BIRNBAUM / SURVIVAL)", "LINEAR MEM");
    const fw = Math.floor((rw - 24) / 2);
    blitFb(OFF.FB_L, rx + 8, by + 26, fw, botH - 34);
    blitFb(OFF.FB_R, rx + 16 + fw, by + 26, fw, botH - 34);
  }

  function renderStage() {
    if (!ctx || !memory) return;
    const u = gU32();
    const st = wasm.get_stage();
    ctx.save(); ctx.scale(dpr, dpr);
    ctx.fillStyle = C.bed; ctx.fillRect(0, 0, W, H);
    const pad = 10, headH = 24, footH = 24;
    const tx = pad, ty = pad + headH + 6, tw = W - pad * 2, th = H - pad * 2 - headH - footH - 12;

    ctx.fillStyle = C.raised; ctx.fillRect(pad, pad, tw, headH);
    ctx.strokeStyle = C.rule; ctx.lineWidth = 1;
    ctx.strokeRect(pad + 0.5, pad + 0.5, tw - 1, headH - 1);
    ctx.fillStyle = C.signal; ctx.fillRect(pad + 8, pad + 8, 8, 8);
    ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.textAlign = "left";
    ctx.fillText(`SIM & RELIABILITY STUDIO #84 (WAVE EO) // ${STAGES[st].toUpperCase()} · ZERO-IMPORT BLOOD WASM`, pad + 24, pad + 16);
    ctx.fillStyle = C.ok; ctx.font = MONO; ctx.textAlign = "right";
    ctx.fillText(`SLAB 64 KiB · 0 ALLOCS · FRAME #${u[G.FRAME]}`, pad + tw - 10, pad + 16);
    ctx.textAlign = "left";

    if (st === 0) drawDesStage(tx, ty, tw, th);
    else if (st === 1) drawQnStage(tx, ty, tw, th);
    else if (st === 2) drawPnStage(tx, ty, tw, th);
    else drawFtStage(tx, ty, tw, th);

    const fy = H - pad - footH;
    ctx.fillStyle = C.face; ctx.fillRect(pad, fy, tw, footH);
    ctx.strokeStyle = C.rule; ctx.strokeRect(pad + 0.5, fy + 0.5, tw - 1, footH - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO;
    ctx.fillText("WAVE EO · bm_des_sim · bm_queue_net · bm_petri_net · bm_reliability_ft", pad + 10, fy + 16);
    ctx.fillStyle = C.signal; ctx.textAlign = "right";
    ctx.fillText(`HASH ${hex32(wasm.get_hash())}`, pad + tw - 10, fy + 16);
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
      return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_sim_reliability", version: "0.1.0" }, capabilities: { tools: {} } } };
    }
    if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      return { jsonrpc: "2.0", id, result: { tools: [
        { name: "get_state", description: "Return deterministic Studio #84 Sim & Reliability snapshot and telemetry." },
        { name: "set_stage", description: "Set stage (0=DES Kernel, 1=Queueing Net, 2=GSPN/CTMC, 3=Fault Tree & Reliability)." },
        { name: "set_param", description: "Set parameter pid (0..12) to val." },
        { name: "reset", description: "Reset parameters to deterministic seed defaults." },
      ] } };
    }
    if (method === "tools/call") {
      const p = req.params || {}; const a = p.arguments || {};
      if (p.name === "set_stage") wasm.set_stage(Number(a.stage || 0));
      else if (p.name === "set_param") wasm.set_param(Number(a.pid || 0), Number(a.val || 0));
      else if (p.name === "reset") wasm.reset();
      else wasm.mcp_exec(6, 0, 0);
      refresh();
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
    }
    return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
  }

  function wireUi() {
    for (let i = 0; i < 4; i++) $("stage-" + i).addEventListener("click", () => { wasm.set_stage(i); refresh(); });
    for (let c = 1; c <= 4; c++) $("btn-srv-" + c).addEventListener("click", () => { wasm.set_param(3, c); wasm.set_stage(0); refresh(); });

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
      wasm.reset();
      if (reducedMotion) wasm.set_run(0);
      refresh();
    });

    const bindRange = (id, pid, st) => {
      const el = $(id);
      if (el) el.addEventListener("input", (e) => { wasm.set_param(pid, Number(e.target.value)); wasm.set_stage(st); refresh(); });
    };
    bindRange("ctl-des-lam", 1, 0);
    bindRange("ctl-des-mu", 2, 0);
    bindRange("ctl-qn-pop", 4, 1);
    bindRange("ctl-qn-z", 5, 1);
    bindRange("ctl-qn-db", 6, 1);
    bindRange("ctl-pn-arr", 7, 2);
    bindRange("ctl-pn-srv", 8, 2);
    bindRange("ctl-pn-fail", 9, 2);
    bindRange("ctl-ft-p", 10, 3);
    bindRange("ctl-ft-beta", 11, 3);
    bindRange("ctl-ft-rep", 12, 3);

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
      wasm.step(dt);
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
      const resp = await fetch("./sim_reliability.wasm");
      if (!resp.ok) throw new Error("HTTP " + resp.status + " fetching sim_reliability.wasm");
      const buf = await resp.arrayBuffer();
      wasmBytes = buf.byteLength;
      const mod = new WebAssembly.Module(buf);
      importCount = WebAssembly.Module.imports(mod).length;
      const { instance } = await WebAssembly.instantiate(buf, {});
      wasm = instance.exports;
      memory = wasm.memory;
      exportCount = Object.keys(wasm).length;
      wasm.init(8400);
      basePtr = wasm.get_base_ptr();
      snapPtr = wasm.get_snap_ptr();

      const query = new URLSearchParams(location.search);
      const qStage = query.has("stage") ? Number(query.get("stage")) : Number(query.get("mode"));
      if (Number.isInteger(qStage) && qStage >= 0 && qStage < STAGES.length) wasm.set_stage(qStage);
      setMotion(query.has("reduced") ? query.get("reduced") === "1" : matchMedia("(prefers-reduced-motion: reduce)").matches);

      setText("b-imports", String(importCount));
      setText("b-bytes", (wasmBytes / 1024).toFixed(1) + " KB");
      setText("b-exports", String(exportCount));

      window.__bloodmagic = {
        call: mcpCall,
        getState: buildState,
        snapshot: buildState,
        set_stage: (s) => { const r = wasm.set_stage(Number(s)); refresh(); return r; },
        set_mode: (s) => { const r = wasm.set_stage(Number(s)); refresh(); return r; },
        set_param: (pid, val) => { const r = wasm.set_param(Number(pid), Number(val)); refresh(); return r; },
        set_run: (r) => { const v = wasm.set_run(Number(r)); refresh(); return v; },
        reset: () => { const v = wasm.reset(); refresh(); return v; },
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
