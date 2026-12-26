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
    LDPC_SYND_T: 3400 * 4,
    LDPC_LLR_T: 3416 * 4,
    LDPC_POST_LLR: 3432 * 4,
    LDPC_CHAN_LLR: 3456 * 4,
    LDPC_CHK_SAT: 3480 * 4,
    POLAR_Z: 3500 * 4,
    POLAR_INFO_MASK: 3532 * 4,
    POLAR_PM: 3564 * 4,
    POLAR_HIST: 3572 * 4,
    TURBO_EXIT_X: 3588 * 4,
    TURBO_EXIT_Y: 3604 * 4,
    TURBO_TRAJ_IA: 3620 * 4,
    TURBO_TRAJ_IE: 3636 * 4,
    TURBO_APP_LLR: 3652 * 4,
    LT_RIPPLE: 3688 * 4,
    LT_PMF: 3720 * 4,
    LT_SYM_STATE: 3736 * 4,
    LT_DROP_DEG: 3760 * 4,
  };

  const STAGES = ["ldpc_bp", "polar_ca_scl", "turbo_exit_bcjr", "fountain_lt_raptor"];
  const LDPC_ALGOS = ["SPA", "NMS", "OMS", "Layered-MS"];
  const TURBO_ALGOS = ["Log-MAP", "Max-Log-MAP"];

  const G = {
    STAGE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
    SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12,
    LDPC_EBN0: 16, LDPC_ALGO: 17, LDPC_ALPHA: 18,
    POLAR_EBN0: 19, POLAR_LIST: 20, POLAR_RATE: 21,
    TURBO_EBN0: 22, TURBO_ALGO: 23, TURBO_SCALE: 24,
    LT_OVERHEAD: 25, LT_SOLITON_C: 26, LT_PRECODE: 27,
    LDPC_INIT_SYND: 32, LDPC_FINAL_SYND: 33, LDPC_ITERS: 34, LDPC_BER: 35, LDPC_RAW_BER: 36, LDPC_MEAN_LLR: 37, LDPC_CONVERGED: 38, LDPC_RATE: 39,
    POLAR_GOOD: 40, POLAR_BAD: 41, POLAR_FRAC: 42, POLAR_SC_PM: 43, POLAR_SCL_PM: 44, POLAR_SC_ERR: 45, POLAR_SCL_ERR: 46, POLAR_CRC_OK: 47,
    TURBO_IA: 48, TURBO_IE: 49, TURBO_BER: 50, TURBO_RAW_BER: 51, TURBO_ITERS: 52, TURBO_TUNNEL: 53, TURBO_MEAN_LLR: 54, TURBO_CONVERGED: 55,
    LT_PEEL_RECOV: 56, LT_INACT_RECOV: 57, LT_OVERHEAD_ACT: 58, LT_MAX_RIPPLE: 59, LT_INACT_CNT: 60, LT_EXP_DEG: 61, LT_DROPLETS: 62, LT_SUCCESS: 63,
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
        ldpc_init_syndrome: wasm.get_ldpc_init_syndrome(),
        ldpc_syndrome: wasm.get_ldpc_syndrome(),
        ldpc_iters: wasm.get_ldpc_iters(),
        ldpc_ber: Number(wasm.get_ldpc_ber().toFixed(4)),
        ldpc_raw_ber: Number(f[G.LDPC_RAW_BER].toFixed(4)),
        ldpc_mean_llr: Number(wasm.get_ldpc_mean_llr().toFixed(3)),
        polar_good: wasm.get_polar_good_count(),
        polar_bad: wasm.get_polar_bad_count(),
        polar_frac: Number(wasm.get_polar_polarized_frac().toFixed(4)),
        polar_sc_pm: Number(wasm.get_polar_sc_pm().toFixed(3)),
        polar_scl_pm: Number(wasm.get_polar_scl_pm().toFixed(3)),
        polar_sc_errors: wasm.get_polar_sc_errors(),
        polar_scl_errors: wasm.get_polar_scl_errors(),
        polar_crc_ok: u[G.POLAR_CRC_OK],
        turbo_ia: Number(wasm.get_turbo_ia().toFixed(4)),
        turbo_ie: Number(wasm.get_turbo_ie().toFixed(4)),
        turbo_ber: Number(wasm.get_turbo_ber().toFixed(4)),
        turbo_iters: wasm.get_turbo_iters(),
        turbo_tunnel_gap: Number(wasm.get_turbo_tunnel_gap().toFixed(4)),
        lt_peeled: wasm.get_lt_peeled_recovered(),
        lt_inact_recov: wasm.get_lt_inact_recovered(),
        lt_inactivated: wasm.get_lt_inactivated(),
        lt_overhead: Number(wasm.get_lt_overhead().toFixed(4)),
        lt_max_ripple: wasm.get_lt_max_ripple(),
        lt_exp_degree: Number(wasm.get_lt_exp_degree().toFixed(3)),
        slab_kib: u[G.SLAB_KIB],
      },
    };
  }

  function syncDom() {
    const u = gU32(), f = gF32();
    const st = wasm.get_stage();
    const lAlg = u[G.LDPC_ALGO] % 4;
    const pList = u[G.POLAR_LIST];
    const tAlg = u[G.TURBO_ALGO] % 2;
    const slab = u[G.SLAB_KIB], fps = f[G.RENDER_FPS];

    setText("b-hash", hex32(wasm.get_hash()));
    setText("b-slab", `${slab} KiB · ${u[G.HEAP_ALLOCS]} allocs`);
    setText("ctl-sub", "stage=" + STAGES[st]);
    for (let i = 0; i < 4; i++) {
      toggleCls("stage-" + i, "active", i === st);
      const t = $("stage-" + i); if (t) t.setAttribute("aria-selected", String(i === st));
    }
    for (let a = 0; a < 4; a++) toggleCls("btn-ldpc-" + a, "active", a === lAlg);
    [1, 2, 4, 8].forEach((l) => toggleCls("btn-plist-" + l, "active", l === pList));
    for (let a = 0; a < 2; a++) toggleCls("btn-talgo-" + a, "active", a === tAlg);
    setText("btn-run", u[G.RUN] ? "Pause" : "Run");

    setVal("ctl-ldpc-snr", f[G.LDPC_EBN0].toFixed(2));
    setVal("ctl-ldpc-alpha", f[G.LDPC_ALPHA].toFixed(2));
    setVal("ctl-polar-snr", f[G.POLAR_EBN0].toFixed(2));
    setVal("ctl-polar-rate", f[G.POLAR_RATE].toFixed(2));
    setVal("ctl-turbo-snr", f[G.TURBO_EBN0].toFixed(2));
    setVal("ctl-turbo-scale", f[G.TURBO_SCALE].toFixed(2));
    setVal("ctl-lt-ovh", f[G.LT_OVERHEAD].toFixed(2));
    setVal("ctl-lt-c", f[G.LT_SOLITON_C].toFixed(2));
    setVal("ctl-lt-pre", String(u[G.LT_PRECODE]));

    setText("v-ldpc-snr", f[G.LDPC_EBN0].toFixed(2));
    setText("v-ldpc-alpha", f[G.LDPC_ALPHA].toFixed(2));
    setText("v-ldpc-algo", LDPC_ALGOS[lAlg]);
    setText("v-polar-snr", f[G.POLAR_EBN0].toFixed(2));
    setText("v-polar-rate", f[G.POLAR_RATE].toFixed(2));
    setText("v-polar-list", `L = ${pList}`);
    setText("v-turbo-snr", f[G.TURBO_EBN0].toFixed(2));
    setText("v-turbo-scale", f[G.TURBO_SCALE].toFixed(2));
    setText("v-turbo-algo", TURBO_ALGOS[tAlg]);
    setText("v-lt-ovh", `${Math.round(f[G.LT_OVERHEAD] * 100)}%`);
    setText("v-lt-c", f[G.LT_SOLITON_C].toFixed(2));
    setText("v-lt-pre", u[G.LT_PRECODE] === 0 ? "S = 0 (LT)" : `S = ${u[G.LT_PRECODE]}`);

    const banner = $("stage-banner");
    if (banner) {
      let cls = "ok-banner";
      if (st === 0) {
        const syn = wasm.get_ldpc_syndrome();
        cls = syn === 0 ? "ok-banner" : (syn <= 3 ? "warn-banner" : "fault-banner");
        setText("banner-text", `LDPC BP (${LDPC_ALGOS[lAlg]}) — Eb/N0=${f[G.LDPC_EBN0].toFixed(1)} dB · Syndrome ${wasm.get_ldpc_init_syndrome()}→${syn}/12 in ${wasm.get_ldpc_iters()} iters · BER=${wasm.get_ldpc_ber().toFixed(3)} (raw ${f[G.LDPC_RAW_BER].toFixed(3)}) · Mean |LLR|=${wasm.get_ldpc_mean_llr().toFixed(2)}`);
        setText("banner-right", syn === 0 ? "CONVERGED · SYND 0" : `SYNDROME ${syn}/12`);
      } else if (st === 1) {
        const crc = u[G.POLAR_CRC_OK];
        cls = crc ? "ok-banner" : (wasm.get_polar_scl_errors() <= 2 ? "warn-banner" : "fault-banner");
        setText("banner-text", `POLAR CA-SCL (N=32, L=${pList}) — Es/N0=${f[G.POLAR_EBN0].toFixed(1)} dB · Polarized=${(wasm.get_polar_polarized_frac() * 100).toFixed(1)}% (${wasm.get_polar_good_count()} good / ${wasm.get_polar_bad_count()} bad) · SC PM=${wasm.get_polar_sc_pm().toFixed(2)} (${wasm.get_polar_sc_errors()} err) vs SCL PM=${wasm.get_polar_scl_pm().toFixed(2)} (${wasm.get_polar_scl_errors()} err)`);
        setText("banner-right", crc ? "CRC-8 PASS ✓" : "CRC-8 MISS");
      } else if (st === 2) {
        const gap = wasm.get_turbo_tunnel_gap();
        cls = wasm.get_turbo_ber() === 0 ? "ok-banner" : (gap > 0 ? "info-banner" : "warn-banner");
        setText("banner-text", `TURBO EXIT / BCJR (${TURBO_ALGOS[tAlg]}) — Eb/N0=${f[G.TURBO_EBN0].toFixed(1)} dB · I_A=${wasm.get_turbo_ia().toFixed(3)} → I_E=${wasm.get_turbo_ie().toFixed(3)} · Tunnel Gap=${gap >= 0 ? "+" : ""}${gap.toFixed(3)} · BER=${wasm.get_turbo_ber().toFixed(3)} (raw ${f[G.TURBO_RAW_BER].toFixed(3)}) in ${wasm.get_turbo_iters()} iters`);
        setText("banner-right", gap > 0 ? "TUNNEL OPEN" : "TUNNEL PINCHED");
      } else {
        const rec = wasm.get_lt_inact_recovered();
        cls = rec === 24 ? "ok-banner" : (rec >= 18 ? "warn-banner" : "fault-banner");
        setText("banner-text", `FOUNTAIN LT / RAPTOR-LITE (K=24, S=${u[G.LT_PRECODE]}) — ${u[G.LT_DROPLETS]} droplets (+${(wasm.get_lt_overhead() * 100).toFixed(1)}% ovh) · Peeled=${wasm.get_lt_peeled_recovered()}/24 → Inactivation=${rec}/24 (+${wasm.get_lt_inactivated()} GE) · Peak Ripple=${wasm.get_lt_max_ripple()} · E[deg]=${wasm.get_lt_exp_degree().toFixed(2)}`);
        setText("banner-right", rec === 24 ? "24/24 RECOVERED ✓" : `${rec}/24 RANK`);
      }
      banner.className = "status-banner " + cls;
    }

    if (st === 0) {
      setText("k0-k", "Syndrome & Iters"); setText("k0-v", `${wasm.get_ldpc_init_syndrome()}→${wasm.get_ldpc_syndrome()}/12 · ${wasm.get_ldpc_iters()} it`);
      setText("k1-k", "Decoded vs Raw BER"); setText("k1-v", `${wasm.get_ldpc_ber().toFixed(3)} vs ${f[G.LDPC_RAW_BER].toFixed(3)}`);
      setText("k2-k", "Mean |LLR| & Algo"); setText("k2-v", `${wasm.get_ldpc_mean_llr().toFixed(2)} · ${LDPC_ALGOS[lAlg]}`);
    } else if (st === 1) {
      setText("k0-k", "Polarization (N=32)"); setText("k0-v", `${wasm.get_polar_good_count()} good / ${wasm.get_polar_bad_count()} bad (${(wasm.get_polar_polarized_frac() * 100).toFixed(0)}%)`);
      setText("k1-k", "SC vs CA-SCL PM"); setText("k1-v", `${wasm.get_polar_sc_pm().toFixed(2)} vs ${wasm.get_polar_scl_pm().toFixed(2)}`);
      setText("k2-k", "SC vs SCL Err & CRC"); setText("k2-v", `${wasm.get_polar_sc_errors()} vs ${wasm.get_polar_scl_errors()} · ${u[G.POLAR_CRC_OK] ? "CRC ✓" : "CRC ✗"}`);
    } else if (st === 2) {
      setText("k0-k", "EXIT I_A → I_E"); setText("k0-v", `${wasm.get_turbo_ia().toFixed(3)} → ${wasm.get_turbo_ie().toFixed(3)}`);
      setText("k1-k", "Turbo BER & Iters"); setText("k1-v", `${wasm.get_turbo_ber().toFixed(3)} · ${wasm.get_turbo_iters()} iters`);
      setText("k2-k", "Tunnel Gap & |LLR|"); setText("k2-v", `${wasm.get_turbo_tunnel_gap().toFixed(3)} · ${f[G.TURBO_MEAN_LLR].toFixed(1)}`);
    } else {
      setText("k0-k", "Peeled vs Inact"); setText("k0-v", `${wasm.get_lt_peeled_recovered()}/24 → ${wasm.get_lt_inact_recovered()}/24 (+${wasm.get_lt_inactivated()})`);
      setText("k1-k", "Overhead & Droplets"); setText("k1-v", `+${(wasm.get_lt_overhead() * 100).toFixed(1)}% · ${u[G.LT_DROPLETS]} rx`);
      setText("k2-k", "Ripple & E[Degree]"); setText("k2-v", `peak ${wasm.get_lt_max_ripple()} · E[d]=${wasm.get_lt_exp_degree().toFixed(2)}`);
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

  function drawLdpcStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const syndT = new Float32Array(memory.buffer, basePtr + OFF.LDPC_SYND_T, 16);
    const llrT = new Float32Array(memory.buffer, basePtr + OFF.LDPC_LLR_T, 16);
    const postL = new Float32Array(memory.buffer, basePtr + OFF.LDPC_POST_LLR, 24);
    const chanL = new Float32Array(memory.buffer, basePtr + OFF.LDPC_CHAN_LLR, 24);
    const chkSat = new Uint32Array(memory.buffer, basePtr + OFF.LDPC_CHK_SAT, 12);
    const gap = 8, topH = Math.floor(h * 0.56), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.58), rw = w - lw - gap;

    box(x, y, lw, topH, `QC-LDPC(24,12) VARIABLE NODE POSTERIOR vs CHANNEL LLRs`, `${LDPC_ALGOS[u[G.LDPC_ALGO] % 4]} · Eb/N0=${f[G.LDPC_EBN0].toFixed(1)}dB`);
    const gx = x + 36, gy = y + 26, gw = lw - 48, gh = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    const midY = gy + gh * 0.58;
    ctx.strokeStyle = C.edge; ctx.beginPath(); ctx.moveTo(gx, midY); ctx.lineTo(gx + gw, midY); ctx.stroke();
    const bw = gw / 24;
    for (let v = 0; v < 24; v++) {
      const lv = Math.max(-24, Math.min(24, postL[v]));
      const cv = Math.max(-24, Math.min(24, chanL[v]));
      const ph = (lv / 26) * (gh * 0.52);
      const ch = (cv / 26) * (gh * 0.52);
      // Channel LLR ghost bar
      ctx.fillStyle = "rgba(156, 203, 219, 0.28)";
      ctx.fillRect(gx + v * bw + 2, ch >= 0 ? midY - ch : midY, Math.max(4, bw - 4), Math.abs(ch));
      // Posterior LLR solid bar
      ctx.fillStyle = lv >= 0 ? C.ok : C.fault;
      ctx.fillRect(gx + v * bw + 4, ph >= 0 ? midY - ph : midY, Math.max(3, bw - 8), Math.abs(ph));
    }
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText("+24", x + 8, gy + 10); ctx.fillText("0", x + 18, midY + 3); ctx.fillText("-16", x + 8, gy + gh - 2);
    ctx.fillStyle = C.ok; ctx.fillText("■ Decoded Posterior LLR (v0..v23)", gx + 4, y + topH - 6);
    ctx.fillStyle = C.info; ctx.fillText("■ Channel LLR (AWGN)", gx + 230, y + topH - 6);

    const rx = x + lw + gap;
    box(rx, y, rw, topH, "SYNDROME & MEAN |LLR| CONVERGENCE", `SYND ${wasm.get_ldpc_init_syndrome()}→${wasm.get_ldpc_syndrome()}`);
    const sx = rx + 30, sy = y + 26, sw = rw - 42, sh = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);
    const mx = (i) => sx + (i / 15) * sw;
    const myS = (v) => sy + sh - (Math.min(12, v) / 12) * (sh - 10) - 5;
    const myL = (v) => sy + sh - (Math.min(28, v) / 28) * (sh - 10) - 5;
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2.2; ctx.beginPath();
    for (let i = 0; i < 16; i++) { if (i === 0) ctx.moveTo(mx(i), myS(syndT[i])); else ctx.lineTo(mx(i), myS(syndT[i])); }
    ctx.stroke();
    ctx.strokeStyle = C.info; ctx.lineWidth = 1.8; ctx.beginPath();
    for (let i = 0; i < 16; i++) { if (i === 0) ctx.moveTo(mx(i), myL(llrT[i])); else ctx.lineTo(mx(i), myL(llrT[i])); }
    ctx.stroke();
    ctx.font = MONO; ctx.fillStyle = C.muted; ctx.fillText("12", rx + 10, sy + 10); ctx.fillText("0", rx + 14, sy + sh);
    ctx.fillStyle = C.signal; ctx.fillText("■ Syndrome Wt", sx + 4, y + topH - 6);
    ctx.fillStyle = C.info; ctx.fillText("■ Mean |LLR|", sx + 108, y + topH - 6);

    const by = y + topH + gap;
    box(x, by, lw, botH, "TANNER GRAPH PARITY CHECK NODES (M=12, GIRTH 6, 0 FOUR-CYCLES)", `${wasm.get_ldpc_syndrome() === 0 ? "ALL SATISFIED ✓" : wasm.get_ldpc_syndrome() + " UNSAT"}`);
    const cw = Math.floor((lw - 28) / 12);
    for (let c = 0; c < 12; c++) {
      const cx = x + 14 + c * cw, cy = by + 34;
      const sat = chkSat[c] === 1;
      ctx.fillStyle = sat ? "#102016" : "#261211";
      ctx.strokeStyle = sat ? C.ok : C.fault;
      ctx.lineWidth = 1.6;
      ctx.fillRect(cx + 2, cy, Math.max(18, cw - 6), 34);
      ctx.strokeRect(cx + 2.5, cy + 0.5, Math.max(18, cw - 6) - 1, 33);
      ctx.fillStyle = sat ? C.ok : C.fault;
      ctx.font = MONO_B; ctx.textAlign = "center";
      ctx.fillText("C" + c, cx + 2 + Math.max(18, cw - 6) * 0.5, cy + 14);
      ctx.font = MONO;
      ctx.fillText(sat ? "0" : "1", cx + 2 + Math.max(18, cw - 6) * 0.5, cy + 28);
    }
    ctx.textAlign = "left";
    ctx.font = MONO; ctx.fillStyle = C.sec;
    ctx.fillText(`Base 3×6 QC (Z=4, 60 edges) · Raw BER=${f[G.LDPC_RAW_BER].toFixed(3)} → Decoded BER=${wasm.get_ldpc_ber().toFixed(3)} · Mean |LLR|=${wasm.get_ldpc_mean_llr().toFixed(2)}`, x + 14, by + botH - 14);

    box(rx, by, rw, botH, "48×32 SLAB FBs (LLR BARS / SYNDROME)", "LINEAR MEM");
    const fw = Math.floor((rw - 24) / 2);
    blitFb(OFF.FB_L, rx + 8, by + 26, fw, botH - 34);
    blitFb(OFF.FB_R, rx + 16 + fw, by + 26, fw, botH - 34);
  }

  function drawPolarStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const zArr = new Float32Array(memory.buffer, basePtr + OFF.POLAR_Z, 32);
    const infoM = new Uint32Array(memory.buffer, basePtr + OFF.POLAR_INFO_MASK, 32);
    const pms = new Float32Array(memory.buffer, basePtr + OFF.POLAR_PM, 8);
    const hist = new Float32Array(memory.buffer, basePtr + OFF.POLAR_HIST, 10);
    const listSz = u[G.POLAR_LIST];
    const gap = 8, topH = Math.floor(h * 0.56), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.58), rw = w - lw - gap;

    box(x, y, lw, topH, `ARIKAN BHATTACHARYYA POLARIZATION Z_i (N=32 · Es/N0=${f[G.POLAR_EBN0].toFixed(1)}dB)`, `POLARIZED ${(wasm.get_polar_polarized_frac() * 100).toFixed(0)}%`);
    const gx = x + 32, gy = y + 26, gw = lw - 44, gh = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    const bw = gw / 32;
    for (let i = 0; i < 32; i++) {
      const zv = Math.max(0.01, Math.min(1.0, zArr[i]));
      const bh = zv * (gh - 8);
      ctx.fillStyle = infoM[i] ? C.ok : C.signal;
      ctx.fillRect(gx + i * bw + 2, gy + gh - 2 - bh, Math.max(4, bw - 4), bh);
    }
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText("1.0", x + 6, gy + 10); ctx.fillText("0.0", x + 6, gy + gh);
    ctx.fillStyle = C.ok; ctx.fillText(`■ Info+CRC-8 Set (${wasm.get_polar_good_count()} Z<0.05)`, gx + 4, y + topH - 6);
    ctx.fillStyle = C.signal; ctx.fillText(`■ Frozen Set (${wasm.get_polar_bad_count()} Z>0.95)`, gx + 216, y + topH - 6);

    const rx = x + lw + gap;
    box(rx, y, rw, topH, `CA-SCL SURVIVING PATH METRICS (L=${listSz})`, u[G.POLAR_CRC_OK] ? "CRC-8 PASS ✓" : "CRC-8 MISS");
    const px = rx + 12, py = y + 26, pw = rw - 24, ph = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
    let maxPm = Math.max(2.0, wasm.get_polar_sc_pm() * 1.15);
    for (let p = 0; p < listSz; p++) maxPm = Math.max(maxPm, pms[p] * 1.15);
    const pbw = pw / Math.max(4, listSz);
    for (let p = 0; p < listSz; p++) {
      const bh = Math.max(4, (pms[p] / maxPm) * (ph - 18));
      ctx.fillStyle = p === 0 ? C.ok : C.info;
      ctx.fillRect(px + p * pbw + 6, py + ph - 4 - bh, Math.max(8, pbw - 12), bh);
      ctx.fillStyle = C.ink; ctx.font = MONO; ctx.textAlign = "center";
      ctx.fillText(`P${p}`, px + p * pbw + pbw * 0.5, y + topH - 6);
      ctx.fillStyle = C.sec;
      ctx.fillText(pms[p].toFixed(1), px + p * pbw + pbw * 0.5, py + ph - 8 - bh);
    }
    ctx.textAlign = "left";

    const by = y + topH + gap;
    box(x, by, lw, botH, "10-BIN POLARIZATION HISTOGRAM & SC vs CA-SCL COMPARISON", `SC ${wasm.get_polar_sc_errors()} vs SCL ${wasm.get_polar_scl_errors()} ERR`);
    const hx = x + 14, hy = by + 26, hw = lw - 28, hh = botH - 54;
    ctx.fillStyle = C.bed; ctx.fillRect(hx, hy, hw, hh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(hx + 0.5, hy + 0.5, hw - 1, hh - 1);
    let maxH = 4;
    for (let b0 = 0; b0 < 10; b0++) maxH = Math.max(maxH, hist[b0]);
    const hbw = hw / 10;
    for (let b0 = 0; b0 < 10; b0++) {
      const bh = (hist[b0] / maxH) * (hh - 8);
      ctx.fillStyle = b0 === 0 ? C.ok : (b0 === 9 ? C.signal : C.warn);
      ctx.fillRect(hx + b0 * hbw + 4, hy + hh - 2 - bh, Math.max(6, hbw - 8), bh);
    }
    ctx.font = MONO; ctx.fillStyle = C.sec;
    ctx.fillText(`SC (L=1): PM=${wasm.get_polar_sc_pm().toFixed(2)}, err=${wasm.get_polar_sc_errors()}   |   CA-SCL (L=${listSz}): PM=${wasm.get_polar_scl_pm().toFixed(2)}, err=${wasm.get_polar_scl_errors()}, CRC-8=${u[G.POLAR_CRC_OK] ? "PASS" : "FAIL"}`, hx + 2, by + botH - 8);

    box(rx, by, rw, botH, "48×32 SLAB FBs (Z_i SPECTRUM / PATH PMs)", "LINEAR MEM");
    const fw = Math.floor((rw - 24) / 2);
    blitFb(OFF.FB_L, rx + 8, by + 26, fw, botH - 34);
    blitFb(OFF.FB_R, rx + 16 + fw, by + 26, fw, botH - 34);
  }

  function drawTurboStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const exX = new Float32Array(memory.buffer, basePtr + OFF.TURBO_EXIT_X, 16);
    const exY = new Float32Array(memory.buffer, basePtr + OFF.TURBO_EXIT_Y, 16);
    const trA = new Float32Array(memory.buffer, basePtr + OFF.TURBO_TRAJ_IA, 16);
    const trE = new Float32Array(memory.buffer, basePtr + OFF.TURBO_TRAJ_IE, 16);
    const appL = new Float32Array(memory.buffer, basePtr + OFF.TURBO_APP_LLR, 32);
    const gap = 8, topH = Math.floor(h * 0.58), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.55), rw = w - lw - gap;

    box(x, y, lw, topH, `TURBO EXIT CHART — BCJR T₁(I_A) vs T₂⁻¹(I_E) & STAIRCASE`, `GAP=${wasm.get_turbo_tunnel_gap().toFixed(3)}`);
    const ex = x + 36, ey = y + 26, ew = lw - 48, eh = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(ex, ey, ew, eh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(ex + 0.5, ey + 0.5, ew - 1, eh - 1);
    const px = (v) => ex + Math.max(0, Math.min(1, v)) * ew;
    const py = (v) => ey + eh - Math.max(0, Math.min(1, v)) * eh;
    // Diagonal reference
    ctx.save(); ctx.strokeStyle = C.rule; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(px(0), py(0)); ctx.lineTo(px(1), py(1)); ctx.stroke(); ctx.restore();
    // Curve T1(I_A)
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2.2; ctx.beginPath();
    for (let i = 0; i < 16; i++) { if (i === 0) ctx.moveTo(px(exX[i]), py(exY[i])); else ctx.lineTo(px(exX[i]), py(exY[i])); }
    ctx.stroke();
    // Mirror Curve T2^-1(I_A)
    ctx.strokeStyle = C.info; ctx.lineWidth = 2.0; ctx.beginPath();
    for (let i = 0; i < 16; i++) { if (i === 0) ctx.moveTo(px(exY[i]), py(exX[i])); else ctx.lineTo(px(exY[i]), py(exX[i])); }
    ctx.stroke();
    // Live staircase trajectory
    const nHalf = Math.min(12, wasm.get_turbo_iters() * 2);
    ctx.strokeStyle = C.ok; ctx.lineWidth = 1.8; ctx.beginPath();
    ctx.moveTo(px(0), py(0));
    for (let k = 0; k < nHalf; k++) {
      if ((k & 1) === 0) {
        ctx.lineTo(px(trA[k]), py(trE[k]));
      } else {
        ctx.lineTo(px(trE[k]), py(trA[k]));
      }
    }
    ctx.stroke();
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText("1.0", x + 8, ey + 10); ctx.fillText("0.0", x + 8, ey + eh);
    ctx.fillStyle = C.signal; ctx.fillText("■ T₁(I_A)", ex + 4, y + topH - 6);
    ctx.fillStyle = C.info; ctx.fillText("■ T₂⁻¹(I_E)", ex + 74, y + topH - 6);
    ctx.fillStyle = C.ok; ctx.fillText(`■ Trajectory (${wasm.get_turbo_iters()} it)`, ex + 158, y + topH - 6);

    const rx = x + lw + gap;
    box(rx, y, rw, topH, `K=32 POSTERIOR APP |LLR| SPECTRUM`, `BER=${wasm.get_turbo_ber().toFixed(3)}`);
    const ax = rx + 12, ay = y + 26, aw = rw - 24, ah = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(ax, ay, aw, ah);
    ctx.strokeStyle = C.rule; ctx.strokeRect(ax + 0.5, ay + 0.5, aw - 1, ah - 1);
    const abw = aw / 32;
    for (let i = 0; i < 32; i++) {
      const mag = Math.min(36, Math.abs(appL[i]));
      const bh = Math.max(2, (mag / 38) * (ah - 8));
      ctx.fillStyle = appL[i] >= 0 ? C.ok : C.info;
      ctx.fillRect(ax + i * abw + 1, ay + ah - 2 - bh, Math.max(3, abw - 2), bh);
    }
    ctx.font = MONO; ctx.fillStyle = C.sec;
    ctx.fillText(`4-State RSC (7,5)₈ · QPP π(i)=(5i+8i²) mod 32 · Mean |L|=${f[G.TURBO_MEAN_LLR].toFixed(1)}`, ax + 2, y + topH - 6);

    const by = y + topH + gap;
    box(x, by, lw, botH, `HALF-ITERATION MUTUAL INFORMATION TRACE (${TURBO_ALGOS[u[G.TURBO_ALGO] % 2]})`, `I_E=${wasm.get_turbo_ie().toFixed(3)}`);
    const tx = x + 32, ty = by + 26, tw = lw - 44, th = botH - 44;
    ctx.fillStyle = C.bed; ctx.fillRect(tx, ty, tw, th);
    ctx.strokeStyle = C.rule; ctx.strokeRect(tx + 0.5, ty + 0.5, tw - 1, th - 1);
    const drawTr = (arr, col) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const cx = tx + (i / 11) * tw, cy = ty + th - Math.max(0, Math.min(1, arr[i])) * (th - 8) - 4;
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    };
    drawTr(trA, C.warn);
    drawTr(trE, C.ok);
    ctx.font = MONO; ctx.fillStyle = C.warn; ctx.fillText(`■ I_A (${wasm.get_turbo_ia().toFixed(3)})`, tx + 4, by + botH - 5);
    ctx.fillStyle = C.ok; ctx.fillText(`■ I_E (${wasm.get_turbo_ie().toFixed(3)}) · Raw BER=${f[G.TURBO_RAW_BER].toFixed(3)}`, tx + 104, by + botH - 5);

    box(rx, by, rw, botH, "48×32 SLAB FBs (EXIT CHART / APP LLRs)", "LINEAR MEM");
    const fw = Math.floor((rw - 24) / 2);
    blitFb(OFF.FB_L, rx + 8, by + 26, fw, botH - 34);
    blitFb(OFF.FB_R, rx + 16 + fw, by + 26, fw, botH - 34);
  }

  function drawLtStage(x, y, w, h) {
    const u = gU32();
    const rip = new Float32Array(memory.buffer, basePtr + OFF.LT_RIPPLE, 32);
    const pmf = new Float32Array(memory.buffer, basePtr + OFF.LT_PMF, 16);
    const symSt = new Uint32Array(memory.buffer, basePtr + OFF.LT_SYM_STATE, 24);
    const gap = 8, topH = Math.floor(h * 0.56), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.56), rw = w - lw - gap;

    box(x, y, lw, topH, `BP PEELING RIPPLE TRAJECTORY (${u[G.LT_DROPLETS]} DROPLETS · S=${u[G.LT_PRECODE]} PRECODE)`, `PEAK RIPPLE=${wasm.get_lt_max_ripple()}`);
    const gx = x + 32, gy = y + 26, gw = lw - 44, gh = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    const maxR = Math.max(6, wasm.get_lt_max_ripple() + 1);
    const rbw = gw / 32;
    for (let i = 0; i < 32; i++) {
      const bh = (rip[i] / maxR) * (gh - 8);
      ctx.fillStyle = rip[i] > 0 ? C.signal : C.raised;
      ctx.fillRect(gx + i * rbw + 2, gy + gh - 2 - bh, Math.max(4, rbw - 4), Math.max(2, bh));
    }
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText(String(maxR), x + 8, gy + 10); ctx.fillText("0", x + 14, gy + gh);
    ctx.fillStyle = C.signal; ctx.fillText(`■ Active Ripple Size per Peeling Step · Overhead +${(wasm.get_lt_overhead() * 100).toFixed(1)}%`, gx + 4, y + topH - 6);

    const rx = x + lw + gap;
    box(rx, y, rw, topH, `ROBUST SOLITON DEGREE PMF (E[d]=${wasm.get_lt_exp_degree().toFixed(2)})`, `c=${gF32()[G.LT_SOLITON_C].toFixed(2)}`);
    const px = rx + 14, py = y + 26, pw = rw - 28, ph = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
    let maxP = 0.25;
    for (let d = 0; d < 16; d++) maxP = Math.max(maxP, pmf[d] * 1.15);
    const dbw = pw / 16;
    for (let d = 0; d < 16; d++) {
      const bh = (pmf[d] / maxP) * (ph - 10);
      ctx.fillStyle = d === 0 ? C.ok : (d === 1 ? C.signal : C.info);
      ctx.fillRect(px + d * dbw + 2, py + ph - 2 - bh, Math.max(4, dbw - 4), bh);
      if ((d % 2) === 0) {
        ctx.fillStyle = C.muted; ctx.font = MONO; ctx.textAlign = "center";
        ctx.fillText("d" + (d + 1), px + d * dbw + dbw * 0.5, y + topH - 6);
      }
    }
    ctx.textAlign = "left";

    const by = y + topH + gap;
    box(x, by, lw, botH, `K=24 SOURCE SYMBOL RECOVERY: PEELED (${wasm.get_lt_peeled_recovered()}) vs INACTIVATION GE (+${wasm.get_lt_inactivated()})`, `${wasm.get_lt_inact_recovered()}/24 RECOVERED`);
    const cols = 12, cw = Math.floor((lw - 28) / cols), ch = 28;
    for (let s = 0; s < 24; s++) {
      const cx = x + 14 + (s % cols) * cw;
      const cy = by + 28 + Math.floor(s / cols) * (ch + 6);
      const st = symSt[s];
      ctx.fillStyle = st === 1 ? "#102016" : (st === 2 ? "#101b22" : "#261211");
      ctx.strokeStyle = st === 1 ? C.ok : (st === 2 ? C.info : C.fault);
      ctx.lineWidth = 1.5;
      ctx.fillRect(cx + 2, cy, Math.max(18, cw - 6), ch);
      ctx.strokeRect(cx + 2.5, cy + 0.5, Math.max(18, cw - 6) - 1, ch - 1);
      ctx.fillStyle = st === 1 ? C.ok : (st === 2 ? C.info : C.fault);
      ctx.font = MONO_B; ctx.textAlign = "center";
      ctx.fillText("S" + s, cx + 2 + Math.max(18, cw - 6) * 0.5, cy + 12);
      ctx.font = MONO;
      ctx.fillText(st === 1 ? "BP" : (st === 2 ? "GE" : "--"), cx + 2 + Math.max(18, cw - 6) * 0.5, cy + 23);
    }
    ctx.textAlign = "left";
    ctx.font = MONO;
    ctx.fillStyle = C.ok; ctx.fillText("■ BP Peeled", x + 16, by + botH - 8);
    ctx.fillStyle = C.info; ctx.fillText("■ GF(2) Inactivation", x + 106, by + botH - 8);
    ctx.fillStyle = C.fault; ctx.fillText("■ Unrecovered", x + 244, by + botH - 8);

    box(rx, by, rw, botH, "48×32 SLAB FBs (RIPPLE / SYMBOL MAP)", "LINEAR MEM");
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
    ctx.fillText(`CHANNEL CODING STUDIO #85 (WAVE EQ) // ${STAGES[st].toUpperCase()} · ZERO-IMPORT BLOOD WASM`, pad + 24, pad + 16);
    ctx.fillStyle = C.ok; ctx.font = MONO; ctx.textAlign = "right";
    ctx.fillText(`SLAB 64 KiB · 0 ALLOCS · FRAME #${u[G.FRAME]}`, pad + tw - 10, pad + 16);
    ctx.textAlign = "left";

    if (st === 0) drawLdpcStage(tx, ty, tw, th);
    else if (st === 1) drawPolarStage(tx, ty, tw, th);
    else if (st === 2) drawTurboStage(tx, ty, tw, th);
    else drawLtStage(tx, ty, tw, th);

    const fy = H - pad - footH;
    ctx.fillStyle = C.face; ctx.fillRect(pad, fy, tw, footH);
    ctx.strokeStyle = C.rule; ctx.strokeRect(pad + 0.5, fy + 0.5, tw - 1, footH - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO;
    ctx.fillText("WAVE EQ · bm_ldpc_bp · bm_polar_code · bm_turbo_bcjr · bm_rateless_lt", pad + 10, fy + 16);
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
      return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_channel_code", version: "0.1.0" }, capabilities: { tools: {} } } };
    }
    if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      return { jsonrpc: "2.0", id, result: { tools: [
        { name: "get_state", description: "Return deterministic Studio #85 Channel Coding snapshot and telemetry." },
        { name: "set_stage", description: "Set stage (0=LDPC BP, 1=Polar CA-SCL, 2=Turbo EXIT/BCJR, 3=Fountain LT/Raptor)." },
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
    for (let a = 0; a < 4; a++) $("btn-ldpc-" + a).addEventListener("click", () => { wasm.set_param(2, a); wasm.set_stage(0); refresh(); });
    [1, 2, 4, 8].forEach((l) => $("btn-plist-" + l).addEventListener("click", () => { wasm.set_param(5, l); wasm.set_stage(1); refresh(); }));
    for (let a = 0; a < 2; a++) $("btn-talgo-" + a).addEventListener("click", () => { wasm.set_param(8, a); wasm.set_stage(2); refresh(); });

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
    bindRange("ctl-ldpc-snr", 1, 0);
    bindRange("ctl-ldpc-alpha", 3, 0);
    bindRange("ctl-polar-snr", 4, 1);
    bindRange("ctl-polar-rate", 6, 1);
    bindRange("ctl-turbo-snr", 7, 2);
    bindRange("ctl-turbo-scale", 9, 2);
    bindRange("ctl-lt-ovh", 10, 3);
    bindRange("ctl-lt-c", 11, 3);
    bindRange("ctl-lt-pre", 12, 3);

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
      const resp = await fetch("./channel_code.wasm");
      if (!resp.ok) throw new Error("HTTP " + resp.status + " fetching channel_code.wasm");
      const buf = await resp.arrayBuffer();
      wasmBytes = buf.byteLength;
      const mod = new WebAssembly.Module(buf);
      importCount = WebAssembly.Module.imports(mod).length;
      const { instance } = await WebAssembly.instantiate(buf, {});
      wasm = instance.exports;
      memory = wasm.memory;
      exportCount = Object.keys(wasm).length;
      wasm.init(8500);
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
