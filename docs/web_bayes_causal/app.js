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
    KF_TRUE: 3400 * 4,
    KF_EKF: 3448 * 4,
    KF_UKF: 3496 * 4,
    KF_RTS: 3544 * 4,
    PF_CLOUD: 3592 * 4,
    CP_SERIES: 3688 * 4,
    CP_LO: 3736 * 4,
    CP_HI: 3784 * 4,
    CP_RL: 3832 * 4,
    CP_CUTS: 3880 * 4,
    HMC_PTS: 3888 * 4,
    HMC_DH: 4016 * 4,
    HMC_CHAINS: 4048 * 4,
    DAG_INFO: 4056 * 4,
    DAG_EDGES: 4064 * 4,
  };

  const MODES = ["ukf_pf_rts", "bocpd_pelt", "hmc_nuts", "causal_dag"];
  const TARGETS = ["ROSENBROCK BANANA", "CORRELATED GAUSSIAN (ρ=0.94)"];
  const GRAPHS = ["CHAIN", "FORK", "COLLIDER", "M-BIAS", "SIMPSON", "FRONTDOOR"];
  const GRAPH_NODES = [
    ["X", "Y", "M"],
    ["X", "Y", "Z"],
    ["X", "Y", "C"],
    ["X", "Y", "M", "U1", "U2"],
    ["X", "Y", "Z"],
    ["X", "Y", "M", "U"],
  ];

  const G = {
    MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
    SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12,
    KF_NOISE: 16, KF_NONLIN: 17, CP_HAZARD: 18, CP_PENALTY: 19,
    HMC_EPS: 20, HMC_TARGET: 21, DAG_GRAPH: 22, DAG_CONF: 23, DAG_COND: 24,
    KF_EKF_RMSE: 32, KF_UKF_RMSE: 33, KF_RTS_RMSE: 34, KF_RTS_GAIN: 35, KF_PF_ESS: 36, KF_PF_RESAMPLES: 37, KF_PF_BIMODAL: 38, KF_UKF_GAIN: 39,
    CP_BOCPD_PEAK: 40, CP_PELT_COUNT: 41, CP_PELT_COST: 42, CP_PELT_PRUNED: 43, CP_CONF_COV: 44, CP_CONF_WIDTH: 45, CP_HW_RMSE: 46, CP_MAX_RL: 47,
    HMC_DH_MEAN: 48, HMC_ACCEPT: 49, HMC_ESS_GRAD: 50, RWMH_ESS_GRAD: 51, HMC_GAIN: 52, HMC_RHAT: 53, HMC_DIV: 54, HMC_TREE_AVG: 55,
    DAG_DSEP: 56, DAG_TRUE_ATE: 57, DAG_NAIVE_ATE: 58, DAG_BD_ATE: 59, DAG_IPW_ATE: 60, DAG_AIPW_ATE: 61, DAG_BD_VALID: 62, DAG_PARADOX: 63,
  };

  const C = {
    bed: "#050607", face: "#0e1012", raised: "#1b1e21", ink: "#f3f2eb",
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

  function formatCondSet(graph, mask) {
    const names = GRAPH_NODES[graph] || ["X", "Y", "Z"];
    const picked = [];
    for (let i = 2; i < names.length; i++) if ((mask >>> i) & 1) picked.push(names[i]);
    return picked.length ? `Z = {${picked.join(", ")}}` : "Z = ∅";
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
        kf_ekf_rmse: Number(f[G.KF_EKF_RMSE].toFixed(4)),
        kf_ukf_rmse: Number(f[G.KF_UKF_RMSE].toFixed(4)),
        kf_rts_rmse: Number(f[G.KF_RTS_RMSE].toFixed(4)),
        kf_rts_gain: Number(f[G.KF_RTS_GAIN].toFixed(2)),
        kf_pf_ess: Number(f[G.KF_PF_ESS].toFixed(2)),
        kf_pf_resamples: u[G.KF_PF_RESAMPLES],
        cp_bocpd_peak: u[G.CP_BOCPD_PEAK],
        cp_pelt_count: u[G.CP_PELT_COUNT],
        cp_pelt_pruned: u[G.CP_PELT_PRUNED],
        cp_conf_cov: Number(f[G.CP_CONF_COV].toFixed(3)),
        cp_conf_width: Number(f[G.CP_CONF_WIDTH].toFixed(3)),
        cp_hw_rmse: Number(f[G.CP_HW_RMSE].toFixed(3)),
        hmc_dh_mean: Number(f[G.HMC_DH_MEAN].toFixed(4)),
        hmc_accept: Number(f[G.HMC_ACCEPT].toFixed(3)),
        hmc_ess_grad: Number(f[G.HMC_ESS_GRAD].toFixed(4)),
        rwmh_ess_grad: Number(f[G.RWMH_ESS_GRAD].toFixed(4)),
        hmc_gain: Number(f[G.HMC_GAIN].toFixed(2)),
        hmc_rhat: Number(f[G.HMC_RHAT].toFixed(4)),
        hmc_div: u[G.HMC_DIV],
        dag_graph: GRAPHS[u[G.DAG_GRAPH]],
        dag_dsep: u[G.DAG_DSEP],
        dag_bd_valid: u[G.DAG_BD_VALID],
        dag_paradox: u[G.DAG_PARADOX],
        dag_true_ate: Number(f[G.DAG_TRUE_ATE].toFixed(3)),
        dag_naive_ate: Number(f[G.DAG_NAIVE_ATE].toFixed(3)),
        dag_bd_ate: Number(f[G.DAG_BD_ATE].toFixed(3)),
        dag_ipw_ate: Number(f[G.DAG_IPW_ATE].toFixed(3)),
        dag_aipw_ate: Number(f[G.DAG_AIPW_ATE].toFixed(3)),
        slab_kib: u[G.SLAB_KIB],
      },
    };
  }

  function syncDom() {
    const u = gU32(), f = gF32();
    const mode = u[G.MODE], tgt = u[G.HMC_TARGET], dag = u[G.DAG_GRAPH], cond = u[G.DAG_COND];
    const slab = u[G.SLAB_KIB], fps = f[G.RENDER_FPS];

    setText("b-hash", hex32(u[G.HASH]));
    setText("b-slab", `${slab} KiB · ${u[G.HEAP_ALLOCS]} allocs`);
    setText("ctl-sub", "mode=" + MODES[mode]);
    for (let i = 0; i < 4; i++) {
      toggleCls("mode-" + i, "active", i === mode);
      const t = $("mode-" + i); if (t) t.setAttribute("aria-selected", String(i === mode));
    }
    for (let i = 0; i < 2; i++) toggleCls("btn-hmc-" + i, "active", i === tgt);
    for (let i = 0; i < 6; i++) toggleCls("btn-dag-" + i, "active", i === dag);
    toggleCls("btn-cond-clear", "active", cond === 0);
    toggleCls("btn-cond-2", "active", Boolean(cond & 4));
    toggleCls("btn-cond-3", "active", Boolean(cond & 8));
    toggleCls("btn-cond-4", "active", Boolean(cond & 16));
    setText("btn-run", u[G.RUN] ? "Pause" : "Run");

    setVal("ctl-kf-noise", f[G.KF_NOISE].toFixed(2));
    setVal("ctl-kf-nonlin", f[G.KF_NONLIN].toFixed(2));
    setVal("ctl-cp-haz", f[G.CP_HAZARD].toFixed(3));
    setVal("ctl-cp-pen", f[G.CP_PENALTY].toFixed(1));
    setVal("ctl-hmc-eps", f[G.HMC_EPS].toFixed(2));
    setVal("ctl-dag-conf", f[G.DAG_CONF].toFixed(2));

    setText("v-kf-noise", f[G.KF_NOISE].toFixed(2));
    setText("v-kf-nonlin", f[G.KF_NONLIN].toFixed(2));
    setText("v-cp-haz", f[G.CP_HAZARD].toFixed(3));
    setText("v-cp-pen", f[G.CP_PENALTY].toFixed(1));
    setText("v-hmc-tgt", tgt === 0 ? "BANANA" : "CORR GAUSS");
    setText("v-hmc-eps", f[G.HMC_EPS].toFixed(2));
    setText("v-dag-graph", GRAPHS[dag]);
    setText("v-dag-conf", f[G.DAG_CONF].toFixed(2));
    setText("v-dag-cond", formatCondSet(dag, cond));

    const banner = $("mode-banner");
    if (banner) {
      let cls = "ok-banner";
      if (mode === 0) {
        cls = f[G.KF_RTS_GAIN] > 2.0 ? "ok-banner" : "info-banner";
        setText("banner-text", `UKF / SIR-PF / RTS — Polar σ=${f[G.KF_NOISE].toFixed(2)} · EKF RMSE=${f[G.KF_EKF_RMSE].toFixed(3)} · UKF RMSE=${f[G.KF_UKF_RMSE].toFixed(3)} · RTS Gain=${f[G.KF_RTS_GAIN].toFixed(2)}× · Kitagawa SIR-PF ESS=${f[G.KF_PF_ESS].toFixed(1)}/48 (${u[G.KF_PF_RESAMPLES]} resamples)`);
        setText("banner-right", `RTS ${f[G.KF_RTS_GAIN].toFixed(2)}× MSE DROP`);
      } else if (mode === 1) {
        cls = f[G.CP_CONF_COV] >= 0.90 ? "ok-banner" : "warn-banner";
        setText("banner-text", `BOCPD / PELT — Hazard=${f[G.CP_HAZARD].toFixed(3)} · BOCPD Peak t=${u[G.CP_BOCPD_PEAK]} · Exact PELT=${u[G.CP_PELT_COUNT]} cuts (${u[G.CP_PELT_PRUNED]} pruned) · Holt-Winters Conformal Cov=${(f[G.CP_CONF_COV] * 100).toFixed(1)}% (q=±${f[G.CP_CONF_WIDTH].toFixed(2)})`);
        setText("banner-right", `COV ${(f[G.CP_CONF_COV] * 100).toFixed(1)}% ≥ 90%`);
      } else if (mode === 2) {
        cls = u[G.HMC_DIV] === 0 && f[G.HMC_RHAT] < 1.15 ? "ok-banner" : (u[G.HMC_DIV] > 5 ? "fault-banner" : "warn-banner");
        setText("banner-text", `HMC / NUTS — ${TARGETS[tgt]} · ε=${f[G.HMC_EPS].toFixed(2)} · |ΔH|=${f[G.HMC_DH_MEAN].toFixed(3)} · Accept=${(f[G.HMC_ACCEPT] * 100).toFixed(1)}% · ESS/grad=${f[G.HMC_ESS_GRAD].toFixed(3)} (${f[G.HMC_GAIN].toFixed(1)}× vs RWMH) · Split-R̂=${f[G.HMC_RHAT].toFixed(3)}`);
        setText("banner-right", `R̂=${f[G.HMC_RHAT].toFixed(3)} · DIV=${u[G.HMC_DIV]}`);
      } else {
        cls = u[G.DAG_PARADOX] ? "warn-banner" : (u[G.DAG_BD_VALID] ? "ok-banner" : "info-banner");
        const sepStr = u[G.DAG_DSEP] ? "D-SEPARATED" : "D-CONNECTED";
        setText("banner-text", `PEARL CAUSAL DAG — ${GRAPHS[dag]} (${formatCondSet(dag, cond)}) · Bayes-Ball: ${sepStr} · True=${f[G.DAG_TRUE_ATE].toFixed(2)} · Naive=${f[G.DAG_NAIVE_ATE].toFixed(2)} · Backdoor=${f[G.DAG_BD_ATE].toFixed(2)} · IPW=${f[G.DAG_IPW_ATE].toFixed(2)} · AIPW=${f[G.DAG_AIPW_ATE].toFixed(2)}`);
        setText("banner-right", u[G.DAG_PARADOX] ? "SIMPSON REVERSAL!" : sepStr);
      }
      banner.className = "status-banner " + cls;
    }

    if (mode === 0) {
      setText("k0-k", "UKF vs EKF RMSE"); setText("k0-v", `${f[G.KF_UKF_RMSE].toFixed(3)} vs ${f[G.KF_EKF_RMSE].toFixed(3)}`);
      setText("k1-k", "RTS MSE Reduction"); setText("k1-v", `${f[G.KF_RTS_GAIN].toFixed(2)}× (RTS=${f[G.KF_RTS_RMSE].toFixed(3)})`);
      setText("k2-k", "SIR-PF ESS / Cloud"); setText("k2-v", `ESS=${f[G.KF_PF_ESS].toFixed(1)}/48 · ${u[G.KF_PF_RESAMPLES]} resamp`);
    } else if (mode === 1) {
      setText("k0-k", "BOCPD Peak & RL"); setText("k0-v", `peak t=${u[G.CP_BOCPD_PEAK]} · RL=${f[G.CP_MAX_RL].toFixed(0)}`);
      setText("k1-k", "Exact PELT Cuts"); setText("k1-v", `${u[G.CP_PELT_COUNT]} cuts · ${u[G.CP_PELT_PRUNED]} pruned`);
      setText("k2-k", "Conformal Band"); setText("k2-v", `${(f[G.CP_CONF_COV] * 100).toFixed(1)}% · ±${f[G.CP_CONF_WIDTH].toFixed(2)}`);
    } else if (mode === 2) {
      setText("k0-k", "Symplectic |ΔH|"); setText("k0-v", `${f[G.HMC_DH_MEAN].toFixed(3)} · acc ${(f[G.HMC_ACCEPT] * 100).toFixed(0)}%`);
      setText("k1-k", "ESS/grad vs RWMH"); setText("k1-v", `${f[G.HMC_ESS_GRAD].toFixed(3)} (${f[G.HMC_GAIN].toFixed(1)}×)`);
      setText("k2-k", "4-Chain Split-R̂"); setText("k2-v", `R̂=${f[G.HMC_RHAT].toFixed(3)} · ${u[G.HMC_DIV]} div`);
    } else {
      setText("k0-k", "Bayes-Ball & BD"); setText("k0-v", `${u[G.DAG_DSEP] ? "d-sep" : "d-conn"} · BD ${u[G.DAG_BD_VALID] ? "OK" : "NO"}`);
      setText("k1-k", "Naive vs True ATE"); setText("k1-v", `${f[G.DAG_NAIVE_ATE].toFixed(2)} vs ${f[G.DAG_TRUE_ATE].toFixed(2)}`);
      setText("k2-k", "Backdoor/IPW/AIPW"); setText("k2-v", `${f[G.DAG_BD_ATE].toFixed(2)} / ${f[G.DAG_IPW_ATE].toFixed(2)} / ${f[G.DAG_AIPW_ATE].toFixed(2)}`);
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

  function drawKfStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const tr = new Float32Array(memory.buffer, basePtr + OFF.KF_TRUE, 48);
    const ekf = new Float32Array(memory.buffer, basePtr + OFF.KF_EKF, 48);
    const ukf = new Float32Array(memory.buffer, basePtr + OFF.KF_UKF, 48);
    const rts = new Float32Array(memory.buffer, basePtr + OFF.KF_RTS, 48);
    const pf = new Float32Array(memory.buffer, basePtr + OFF.PF_CLOUD, 96);
    const gap = 8, topH = Math.floor(h * 0.58), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.56), rw = w - lw - gap;

    box(x, y, lw, topH, `POLAR RADAR TRACKING // UKF vs EKF vs RTS (σ=${f[G.KF_NOISE].toFixed(2)})`, `RTS ${f[G.KF_RTS_GAIN].toFixed(2)}× MSE DROP`);
    const gx = x + 12, gy = y + 26, gw = lw - 24, gh = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    const mx = (vx) => gx + ((vx + 4.0) / 8.0) * gw;
    const my = (vy) => gy + ((3.0 - vy) / 6.0) * gh;
    // Radar range rings around (0,0)
    ctx.strokeStyle = "#1c2226"; ctx.lineWidth = 1;
    [1.0, 2.0, 3.0].forEach((rad) => {
      ctx.beginPath(); ctx.ellipse(mx(0), my(0), (rad / 8.0) * gw, (rad / 6.0) * gh, 0, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.fillStyle = C.signal; ctx.beginPath(); ctx.arc(mx(0), my(0), 4, 0, Math.PI * 2); ctx.fill();
    const drawPoly = (arr, col, lw0, dash) => {
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw0; if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const px = mx(arr[i * 2]), py = my(arr[i * 2 + 1]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke(); ctx.restore();
    };
    drawPoly(tr, C.info, 2.0, [4, 3]);
    drawPoly(ekf, C.fault, 1.8, null);
    drawPoly(ukf, C.ok, 2.2, null);
    drawPoly(rts, C.warn, 1.8, null);
    ctx.font = MONO;
    ctx.fillStyle = C.info; ctx.fillText("┄ True", gx + 4, y + topH - 6);
    ctx.fillStyle = C.fault; ctx.fillText("■ EKF", gx + 62, y + topH - 6);
    ctx.fillStyle = C.ok; ctx.fillText("■ UKF", gx + 114, y + topH - 6);
    ctx.fillStyle = C.warn; ctx.fillText("■ RTS Smoother", gx + 166, y + topH - 6);
    ctx.fillStyle = C.signal; ctx.fillText("● Radar (0,0)", gx + gw - 94, y + topH - 6);

    const rx = x + lw + gap;
    box(rx, y, rw, topH, "KITAGAWA-GORDON BIMODAL SIR-PF CLOUD (N=48)", `ESS=${f[G.KF_PF_ESS].toFixed(1)}`);
    const px0 = rx + 12, py0 = y + 26, pw0 = rw - 24, ph0 = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(px0, py0, pw0, ph0);
    ctx.strokeStyle = C.rule; ctx.strokeRect(px0 + 0.5, py0 + 0.5, pw0 - 1, ph0 - 1);
    const zx = px0 + pw0 * 0.5;
    ctx.strokeStyle = C.rule; ctx.beginPath(); ctx.moveTo(zx, py0); ctx.lineTo(zx, py0 + ph0); ctx.stroke();
    let maxW = 0.04;
    for (let i = 0; i < 48; i++) maxW = Math.max(maxW, pf[i * 2 + 1]);
    for (let i = 0; i < 48; i++) {
      const xv = pf[i * 2], wv = pf[i * 2 + 1];
      const sx = px0 + Math.max(2, Math.min(pw0 - 2, ((xv + 22) / 44) * pw0));
      const sh = (wv / maxW) * (ph0 - 14);
      ctx.strokeStyle = xv >= 0 ? C.signal : C.info;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(sx, py0 + ph0 - 2); ctx.lineTo(sx, py0 + ph0 - 2 - sh); ctx.stroke();
    }
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText("-22", px0 + 2, y + topH - 6); ctx.fillText("x=0", zx - 10, y + topH - 6); ctx.fillText("+22", px0 + pw0 - 24, y + topH - 6);
    ctx.fillStyle = C.ok; ctx.fillText(`resamples=${u[G.KF_PF_RESAMPLES]}`, px0 + 50, y + topH - 6);

    const by = y + topH + gap;
    box(x, by, lw, botH, "FILTER RMSE & RTS BACKWARD SMOOTHER METRICS", `UKF/EKF ${f[G.KF_UKF_GAIN].toFixed(2)}×`);
    const rows = [
      ["EKF POLAR RMSE", f[G.KF_EKF_RMSE], 2.0, C.fault, f[G.KF_EKF_RMSE].toFixed(3)],
      ["UKF POLAR RMSE", f[G.KF_UKF_RMSE], 2.0, C.ok, f[G.KF_UKF_RMSE].toFixed(3)],
      ["RTS SMOOTH RMSE", f[G.KF_RTS_RMSE], 2.0, C.warn, `${f[G.KF_RTS_RMSE].toFixed(3)} (${f[G.KF_RTS_GAIN].toFixed(2)}×)`],
      ["SIR-PF MEAN ESS", f[G.KF_PF_ESS], 48.0, C.info, `${f[G.KF_PF_ESS].toFixed(1)} / 48`],
    ];
    const barW = lw - 245;
    rows.forEach((r, idx) => {
      const ry = by + 28 + idx * 24;
      if (ry + 16 > by + botH - 4) return;
      ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.fillText(r[0], x + 10, ry + 12);
      ctx.fillStyle = C.bed; ctx.fillRect(x + 132, ry, barW, 15);
      ctx.strokeStyle = C.rule; ctx.strokeRect(x + 132.5, ry + 0.5, barW - 1, 14);
      ctx.fillStyle = r[3]; ctx.fillRect(x + 133, ry + 1, Math.max(4, Math.min(1, r[1] / r[2]) * (barW - 2)), 13);
      ctx.fillStyle = C.ink; ctx.font = MONO; ctx.textAlign = "right";
      ctx.fillText(r[4], x + lw - 10, ry + 12); ctx.textAlign = "left";
    });

    box(rx, by, rw, botH, "48×32 SLAB FBs (RADAR TRACK / PF DENSITY)", "LINEAR MEM");
    const fw = Math.floor((rw - 24) / 2);
    blitFb(OFF.FB_L, rx + 8, by + 26, fw, botH - 34);
    blitFb(OFF.FB_R, rx + 16 + fw, by + 26, fw, botH - 34);
  }

  function drawCpStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const ser = new Float32Array(memory.buffer, basePtr + OFF.CP_SERIES, 48);
    const lo = new Float32Array(memory.buffer, basePtr + OFF.CP_LO, 48);
    const hi = new Float32Array(memory.buffer, basePtr + OFF.CP_HI, 48);
    const rl = new Float32Array(memory.buffer, basePtr + OFF.CP_RL, 48);
    const cuts = new Uint32Array(memory.buffer, basePtr + OFF.CP_CUTS, 8);
    const nCuts = u[G.CP_PELT_COUNT];
    const gap = 8, topH = Math.floor(h * 0.54), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.56), rw = w - lw - gap;

    box(x, y, lw, topH, `HOLT-WINTERS + CONFORMAL BAND & EXACT PELT CUTS (β=${f[G.CP_PENALTY].toFixed(1)})`, `COV ${(f[G.CP_CONF_COV] * 100).toFixed(1)}%`);
    const gx = x + 36, gy = y + 26, gw = lw - 48, gh = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    const mapX = (i) => gx + (i / 47) * gw;
    const mapY = (v) => gy + ((6.5 - v) / 11.5) * gh;
    // Conformal band polygon
    ctx.fillStyle = "rgba(156, 203, 219, 0.16)";
    ctx.beginPath();
    for (let i = 0; i < 48; i++) { const px = mapX(i), py = mapY(hi[i]); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    for (let i = 47; i >= 0; i--) ctx.lineTo(mapX(i), mapY(lo[i]));
    ctx.closePath(); ctx.fill();
    // Exact PELT vertical cutpoints
    for (let k = 0; k < nCuts && k < 8; k++) {
      const c = cuts[k]; if (c >= 48) continue;
      const cx = mapX(c);
      ctx.save(); ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(cx, gy); ctx.lineTo(cx, gy + gh); ctx.stroke(); ctx.restore();
      ctx.fillStyle = C.signal; ctx.font = MONO_B; ctx.fillText(`t=${c}`, cx + 3, gy + 12);
    }
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 48; i++) { const px = mapX(i), py = mapY(ser[i]); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.stroke();
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText("+6", x + 10, gy + 10); ctx.fillText("-5", x + 10, gy + gh);
    ctx.fillStyle = C.ink; ctx.fillText("■ Series y_t", gx + 4, y + topH - 6);
    ctx.fillStyle = C.info; ctx.fillText("■ Conformal ≥90%", gx + 94, y + topH - 6);
    ctx.fillStyle = C.signal; ctx.fillText(`┄ PELT (${nCuts} cuts)`, gx + 216, y + topH - 6);

    const rx = x + lw + gap;
    box(rx, y, rw, topH, `ADAMS-MACKAY BOCPD RUN-LENGTH POSTERIOR (h=${f[G.CP_HAZARD].toFixed(3)})`, `PEAK t=${u[G.CP_BOCPD_PEAK]}`);
    blitFb(OFF.FB_L, rx + 8, y + 26, rw - 16, topH - 34);

    const by = y + topH + gap;
    box(x, by, lw, botH, "EXPECTED RUN LENGTH E[r_t] & PELT EXACT PRUNING", `${u[G.CP_PELT_PRUNED]} PRUNED`);
    const ex = x + 36, ey = by + 26, ew = lw - 48, eh = botH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(ex, ey, ew, eh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(ex + 0.5, ey + 0.5, ew - 1, eh - 1);
    ctx.strokeStyle = C.ok; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 48; i++) {
      const px = ex + (i / 47) * ew, py = ey + eh - (Math.min(32, rl[i]) / 32) * (eh - 8) - 4;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText("32", x + 12, ey + 10); ctx.fillText("0", x + 16, ey + eh);
    ctx.fillStyle = C.ok; ctx.fillText(`E[r_t] sawtooth · Cost=${f[G.CP_PELT_COST].toFixed(1)} · HW RMSE=${f[G.CP_HW_RMSE].toFixed(2)}`, ex + 4, by + botH - 6);

    box(rx, by, rw, botH, "48×32 SLAB CONFORMAL & PELT RASTER (FB_R)", "LINEAR MEM");
    blitFb(OFF.FB_R, rx + 8, by + 26, rw - 16, botH - 34);
  }

  function drawHmcStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const pts = new Float32Array(memory.buffer, basePtr + OFF.HMC_PTS, 128);
    const dh = new Float32Array(memory.buffer, basePtr + OFF.HMC_DH, 32);
    const ch = new Float32Array(memory.buffer, basePtr + OFF.HMC_CHAINS, 8);
    const gap = 8, topH = Math.floor(h * 0.58), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.55), rw = w - lw - gap;

    box(x, y, lw, topH, `SYMPLECTIC LEAPFROG HMC // ${TARGETS[u[G.HMC_TARGET]]}`, `ε=${f[G.HMC_EPS].toFixed(2)} · ACC ${(f[G.HMC_ACCEPT] * 100).toFixed(0)}%`);
    const gx = x + 8, gy = y + 26, gw = lw - 16, gh = topH - 34;
    blitFb(OFF.FB_L, gx, gy, gw, gh);
    // Overlay trajectory segments & sample points cleanly
    const mx = (q0) => gx + ((q0 + 3.0) / 6.0) * gw;
    const my = (q1) => gy + ((3.2 - q1) / 5.2) * gh;
    ctx.strokeStyle = "rgba(255, 113, 61, 0.45)"; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const px = mx(pts[i * 2]), py = my(pts[i * 2 + 1]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    for (let i = 0; i < 64; i++) {
      ctx.fillStyle = i < 16 ? C.signal : C.ink;
      ctx.beginPath(); ctx.arc(mx(pts[i * 2]), my(pts[i * 2 + 1]), i < 16 ? 2.8 : 2.0, 0, Math.PI * 2); ctx.fill();
    }

    const rx = x + lw + gap;
    box(rx, y, rw, topH, `HAMILTONIAN ENERGY ERROR |ΔH| (MEAN=${f[G.HMC_DH_MEAN].toFixed(3)})`, `DIV=${u[G.HMC_DIV]}`);
    const dx = rx + 36, dy = y + 26, dw = rw - 48, dhH = topH - 46;
    ctx.fillStyle = C.bed; ctx.fillRect(dx, dy, dw, dhH);
    ctx.strokeStyle = C.rule; ctx.strokeRect(dx + 0.5, dy + 0.5, dw - 1, dhH - 1);
    let maxD = 0.5;
    for (let i = 0; i < 32; i++) maxD = Math.max(maxD, dh[i]);
    const bw = Math.max(3, dw / 32 - 2);
    for (let i = 0; i < 32; i++) {
      const bh = (dh[i] / maxD) * (dhH - 8);
      ctx.fillStyle = dh[i] < 0.35 ? C.ok : (dh[i] < 1.5 ? C.warn : C.fault);
      ctx.fillRect(dx + 2 + i * (dw / 32), dy + dhH - 2 - bh, bw, bh);
    }
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText(maxD.toFixed(1), rx + 6, dy + 10); ctx.fillText("0.0", rx + 10, dy + dhH);
    ctx.fillStyle = C.ok; ctx.fillText(`Avg NUTS steps = ${f[G.HMC_TREE_AVG].toFixed(1)} · 4 chains × 40 draws`, dx + 4, y + topH - 6);

    const by = y + topH + gap;
    box(x, by, lw, botH, `ESS/GRADIENT (HMC vs RWMH) & 4-CHAIN SPLIT-R̂ = ${f[G.HMC_RHAT].toFixed(3)}`, `${f[G.HMC_GAIN].toFixed(2)}× GAIN`);
    const rows = [
      ["HMC ESS / GRAD", f[G.HMC_ESS_GRAD], Math.max(0.25, f[G.HMC_ESS_GRAD] * 1.15), C.ok, f[G.HMC_ESS_GRAD].toFixed(4)],
      ["RWMH ESS / GRAD", f[G.RWMH_ESS_GRAD], Math.max(0.25, f[G.HMC_ESS_GRAD] * 1.15), C.fault, f[G.RWMH_ESS_GRAD].toFixed(4)],
      ["4-CHAIN SPLIT-R̂", Math.min(2.0, f[G.HMC_RHAT]), 2.0, f[G.HMC_RHAT] < 1.12 ? C.ok : C.warn, `R̂=${f[G.HMC_RHAT].toFixed(3)}`],
    ];
    const barW = lw - 245;
    rows.forEach((r, idx) => {
      const ry = by + 26 + idx * 24;
      if (ry + 16 > by + botH - 4) return;
      ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.fillText(r[0], x + 10, ry + 12);
      ctx.fillStyle = C.bed; ctx.fillRect(x + 126, ry, barW, 15);
      ctx.strokeStyle = C.rule; ctx.strokeRect(x + 126.5, ry + 0.5, barW - 1, 14);
      ctx.fillStyle = r[3]; ctx.fillRect(x + 127, ry + 1, Math.max(4, Math.min(1, r[1] / r[2]) * (barW - 2)), 13);
      ctx.fillStyle = C.ink; ctx.font = MONO; ctx.textAlign = "right";
      ctx.fillText(r[4], x + lw - 10, ry + 12); ctx.textAlign = "left";
    });
    ctx.font = MONO; ctx.fillStyle = C.info;
    ctx.fillText(`Chain means: [${ch[0].toFixed(2)}, ${ch[1].toFixed(2)}, ${ch[2].toFixed(2)}, ${ch[3].toFixed(2)}]`, x + 10, by + botH - 10);

    box(rx, by, rw, botH, "48×32 SLAB |ΔH| CONSERVATION (FB_R)", "LINEAR MEM");
    blitFb(OFF.FB_R, rx + 8, by + 26, rw - 16, botH - 34);
  }

  function drawDagStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const info = new Uint32Array(memory.buffer, basePtr + OFF.DAG_INFO, 8);
    const edges = new Uint32Array(memory.buffer, basePtr + OFF.DAG_EDGES, 16);
    const dag = u[G.DAG_GRAPH], nNodes = info[0], nEdges = info[1], zMask = info[5];
    const names = GRAPH_NODES[dag] || ["X", "Y", "Z"];
    const gap = 8, topH = Math.floor(h * 0.56), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.52), rw = w - lw - gap;

    const sepBadge = u[G.DAG_DSEP] ? "X ⊥ Y | Z (D-SEP)" : "X ̸⊥ Y | Z (D-CONN)";
    box(x, y, lw, topH, `PEARL CAUSAL DAG // ${GRAPHS[dag]} (${formatCondSet(dag, zMask)})`, sepBadge);
    const gx = x + 12, gy = y + 26, gw = lw - 24, gh = topH - 44;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    const layouts = [
      [[0.18, 0.54], [0.82, 0.54], [0.50, 0.54]],
      [[0.18, 0.72], [0.82, 0.72], [0.50, 0.24]],
      [[0.18, 0.28], [0.82, 0.28], [0.50, 0.74]],
      [[0.20, 0.76], [0.80, 0.76], [0.50, 0.52], [0.22, 0.22], [0.78, 0.22]],
      [[0.18, 0.72], [0.82, 0.72], [0.50, 0.24]],
      [[0.16, 0.74], [0.84, 0.74], [0.50, 0.74], [0.50, 0.22]],
    ][dag];
    const pts = layouts.map(([px, py]) => [gx + px * gw, gy + py * gh]);
    for (let e = 0; e < nEdges; e++) {
      const pk = edges[e], a = (pk >>> 8) & 255, b = pk & 255;
      const [x1, y1] = pts[a], [x2, y2] = pts[b];
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const r = 18;
      const sx = x1 + Math.cos(ang) * r, sy = y1 + Math.sin(ang) * r;
      const ex = x2 - Math.cos(ang) * r, ey = y2 - Math.sin(ang) * r;
      ctx.strokeStyle = (a === 0 && b === 1) ? C.signal : C.info;
      ctx.lineWidth = (a === 0 && b === 1) ? 2.4 : 1.8;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - Math.cos(ang - 0.35) * 9, ey - Math.sin(ang - 0.35) * 9);
      ctx.lineTo(ex - Math.cos(ang + 0.35) * 9, ey - Math.sin(ang + 0.35) * 9);
      ctx.closePath(); ctx.fill();
    }
    for (let i = 0; i < nNodes; i++) {
      const [nx, ny] = pts[i];
      const isCond = Boolean((zMask >>> i) & 1);
      ctx.fillStyle = isCond ? "#281711" : C.raised;
      ctx.strokeStyle = isCond ? C.signal : (i === 0 ? C.ok : (i === 1 ? C.warn : C.info));
      ctx.lineWidth = isCond ? 2.5 : 1.8;
      ctx.beginPath(); ctx.arc(nx, ny, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.textAlign = "center";
      ctx.fillText(names[i], nx, ny + 4);
    }
    ctx.textAlign = "left";
    ctx.font = MONO; ctx.fillStyle = u[G.DAG_BD_VALID] ? C.ok : C.warn;
    ctx.fillText(`Backdoor Criterion: ${u[G.DAG_BD_VALID] ? "VALID ADJUSTMENT SET ✓" : "BLOCKED / INVALID — ADJUST Z"}`, gx + 4, y + topH - 5);

    const rx = x + lw + gap;
    box(rx, y, rw, topH, `SIMPSON'S PARADOX // NAIVE vs BACKDOOR / IPW / AIPW (γ=${f[G.DAG_CONF].toFixed(2)})`, u[G.DAG_PARADOX] ? "SIGN FLIP!" : `TRUE=${f[G.DAG_TRUE_ATE].toFixed(2)}`);
    const bx = rx + 12, by0 = y + 30, bw0 = rw - 24;
    const zeroX = bx + 110 + (bw0 - 170) * 0.5;
    const scale = (bw0 - 170) / 8.0;
    ctx.strokeStyle = C.edge; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(zeroX, by0 - 4); ctx.lineTo(zeroX, y + topH - 22); ctx.stroke();
    const trueX = zeroX + f[G.DAG_TRUE_ATE] * scale;
    ctx.save(); ctx.strokeStyle = C.info; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(trueX, by0 - 4); ctx.lineTo(trueX, y + topH - 22); ctx.stroke(); ctx.restore();
    const bars = [
      ["TRUE do(X)", f[G.DAG_TRUE_ATE], C.info],
      ["NAIVE OBS", f[G.DAG_NAIVE_ATE], u[G.DAG_PARADOX] ? C.fault : C.warn],
      ["BACKDOOR", f[G.DAG_BD_ATE], C.ok],
      ["HAJEK IPW", f[G.DAG_IPW_ATE], C.warn],
      ["DR AIPW", f[G.DAG_AIPW_ATE], C.signal],
    ];
    bars.forEach(([lbl, val, col], idx) => {
      const ry = by0 + idx * 32;
      if (ry + 20 > y + topH - 12) return;
      ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.fillText(lbl, bx, ry + 14);
      const ex = zeroX + Math.max(-3.8, Math.min(3.8, val)) * scale;
      const x0 = Math.min(zeroX, ex), ww = Math.max(3, Math.abs(ex - zeroX));
      ctx.fillStyle = col; ctx.fillRect(x0, ry + 2, ww, 16);
      ctx.fillStyle = C.ink; ctx.font = MONO; ctx.textAlign = "right";
      ctx.fillText((val >= 0 ? "+" : "") + val.toFixed(2), rx + rw - 10, ry + 14);
      ctx.textAlign = "left";
    });
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText("0.0", zeroX - 8, y + topH - 6);
    ctx.fillStyle = C.info; ctx.fillText("┄ True ATE", trueX + 4, y + topH - 6);

    const by = y + topH + gap;
    box(x, by, lw, botH, "CAUSAL IDENTIFICATION & ESTIMATOR SUMMARY", `N=160 · 4 STRATA`);
    ctx.font = MONO; ctx.fillStyle = C.ink;
    ctx.fillText(`Graph: ${GRAPHS[dag]} · Query: X ⊥ Y | ${formatCondSet(dag, zMask)} -> ${u[G.DAG_DSEP] ? "D-SEPARATED" : "D-CONNECTED"}`, x + 10, by + 40);
    ctx.fillStyle = u[G.DAG_PARADOX] ? C.fault : C.ok;
    ctx.fillText(`Naive Observational Diff: ${(f[G.DAG_NAIVE_ATE] >= 0 ? "+" : "") + f[G.DAG_NAIVE_ATE].toFixed(3)} ${u[G.DAG_PARADOX] ? "(SIMPSON SIGN REVERSAL!)" : ""}`, x + 10, by + 62);
    ctx.fillStyle = C.ok;
    ctx.fillText(`Backdoor=${f[G.DAG_BD_ATE].toFixed(3)} · IPW=${f[G.DAG_IPW_ATE].toFixed(3)} · AIPW=${f[G.DAG_AIPW_ATE].toFixed(3)} (True=${f[G.DAG_TRUE_ATE].toFixed(3)})`, x + 10, by + 84);
    ctx.fillStyle = C.muted;
    ctx.fillText("Tip: Toggle Conditioning Set Z buttons to test Chain / Fork / Collider / M-Bias.", x + 10, by + 106);

    box(rx, by, rw, botH, "48×32 SLAB FBs (STRATA SCATTER / ATE BARS)", "LINEAR MEM");
    const fw = Math.floor((rw - 24) / 2);
    blitFb(OFF.FB_L, rx + 8, by + 26, fw, botH - 34);
    blitFb(OFF.FB_R, rx + 16 + fw, by + 26, fw, botH - 34);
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
    ctx.fillText(`BAYES & CAUSAL STUDIO #83 (WAVE EM) // ${MODES[mode].toUpperCase()} · ZERO-IMPORT BLOOD WASM`, pad + 24, pad + 16);
    ctx.fillStyle = C.ok; ctx.font = MONO; ctx.textAlign = "right";
    ctx.fillText(`SLAB 64 KiB · 0 ALLOCS · FRAME #${u[G.FRAME]}`, pad + tw - 10, pad + 16);
    ctx.textAlign = "left";

    if (mode === 0) drawKfStage(tx, ty, tw, th);
    else if (mode === 1) drawCpStage(tx, ty, tw, th);
    else if (mode === 2) drawHmcStage(tx, ty, tw, th);
    else drawDagStage(tx, ty, tw, th);

    const fy = H - pad - footH;
    ctx.fillStyle = C.face; ctx.fillRect(pad, fy, tw, footH);
    ctx.strokeStyle = C.rule; ctx.strokeRect(pad + 0.5, fy + 0.5, tw - 1, footH - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO;
    ctx.fillText("WAVE EM · bm_kalman_pf · bm_changepoint · bm_mcmc_hmc · bm_causal_dag", pad + 10, fy + 16);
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
      return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_bayes_causal", version: "0.1.0" }, capabilities: { tools: {} } } };
    }
    if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      return { jsonrpc: "2.0", id, result: { tools: [
        { name: "get_state", description: "Return deterministic Studio #83 Bayes & Causal snapshot and telemetry." },
        { name: "set_mode", description: "Set stage (0=UKF/SIR-PF/RTS, 1=BOCPD/PELT, 2=HMC/NUTS, 3=Pearl Causal DAG)." },
        { name: "set_kf_noise", description: "Set polar measurement noise sigma (0.05..1.50)." },
        { name: "set_kf_nonlin", description: "Set maneuver turn nonlinearity (0.20..2.00)." },
        { name: "set_cp_hazard", description: "Set BOCPD hazard rate (0.005..0.150)." },
        { name: "set_cp_penalty", description: "Set exact PELT penalty beta (2.0..28.0)." },
        { name: "set_hmc_eps", description: "Set HMC symplectic leapfrog step size epsilon (0.04..0.55)." },
        { name: "set_hmc_target", description: "Set HMC target (0=Rosenbrock Banana, 1=Correlated Gaussian)." },
        { name: "set_dag_graph", description: "Set Pearl DAG (0=Chain, 1=Fork, 2=Collider, 3=M-Bias, 4=Simpson, 5=Frontdoor)." },
        { name: "set_dag_conf", description: "Set confounding strength gamma (0.0..3.0)." },
        { name: "set_dag_cond", description: "Set Bayes-Ball conditioning bitmask Z (0..31)." },
        { name: "set_param", description: "Set parameter pid (0..9) to val." },
      ] } };
    }
    if (method === "tools/call") {
      const p = req.params || {}; const a = p.arguments || {};
      if (p.name === "set_mode") wasm.set_mode(Number(a.mode || 0));
      else if (p.name === "set_kf_noise") wasm.set_param(1, Number(a.noise ?? 0.35));
      else if (p.name === "set_kf_nonlin") wasm.set_param(2, Number(a.nonlin ?? 1.0));
      else if (p.name === "set_cp_hazard") wasm.set_param(3, Number(a.hazard ?? 0.03));
      else if (p.name === "set_cp_penalty") wasm.set_param(4, Number(a.penalty ?? 10.0));
      else if (p.name === "set_hmc_eps") wasm.set_param(5, Number(a.eps ?? 0.18));
      else if (p.name === "set_hmc_target") wasm.set_param(6, Number(a.target || 0));
      else if (p.name === "set_dag_graph") wasm.set_param(7, Number(a.graph ?? 4));
      else if (p.name === "set_dag_conf") wasm.set_param(8, Number(a.conf ?? 1.8));
      else if (p.name === "set_dag_cond") wasm.set_param(9, Number(a.cond || 0));
      else if (p.name === "set_param") wasm.set_param(Number(a.pid || 0), Number(a.val || 0));
      else wasm.mcp_exec(6, 0, 0);
      refresh();
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
    }
    return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
  }

  function toggleCondBit(bit) {
    const cur = gU32()[G.DAG_COND];
    wasm.set_param(9, cur ^ bit);
    wasm.set_mode(3);
    refresh();
  }

  function wireUi() {
    for (let i = 0; i < 4; i++) $("mode-" + i).addEventListener("click", () => { wasm.set_mode(i); refresh(); });
    for (let i = 0; i < 2; i++) $("btn-hmc-" + i).addEventListener("click", () => { wasm.set_param(6, i); wasm.set_mode(2); refresh(); });
    for (let i = 0; i < 6; i++) $("btn-dag-" + i).addEventListener("click", () => { wasm.set_param(7, i); wasm.set_mode(3); refresh(); });
    $("btn-cond-clear").addEventListener("click", () => { wasm.set_param(9, 0); wasm.set_mode(3); refresh(); });
    $("btn-cond-2").addEventListener("click", () => toggleCondBit(4));
    $("btn-cond-3").addEventListener("click", () => toggleCondBit(8));
    $("btn-cond-4").addEventListener("click", () => toggleCondBit(16));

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
      wasm.init_studio(8300);
      wasm.set_mode(mode);
      if (reducedMotion) wasm.set_run(0);
      refresh();
    });

    $("ctl-kf-noise").addEventListener("input", (e) => { wasm.set_param(1, Number(e.target.value)); wasm.set_mode(0); refresh(); });
    $("ctl-kf-nonlin").addEventListener("input", (e) => { wasm.set_param(2, Number(e.target.value)); wasm.set_mode(0); refresh(); });
    $("ctl-cp-haz").addEventListener("input", (e) => { wasm.set_param(3, Number(e.target.value)); wasm.set_mode(1); refresh(); });
    $("ctl-cp-pen").addEventListener("input", (e) => { wasm.set_param(4, Number(e.target.value)); wasm.set_mode(1); refresh(); });
    $("ctl-hmc-eps").addEventListener("input", (e) => { wasm.set_param(5, Number(e.target.value)); wasm.set_mode(2); refresh(); });
    $("ctl-dag-conf").addEventListener("input", (e) => { wasm.set_param(8, Number(e.target.value)); wasm.set_mode(3); refresh(); });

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
      const resp = await fetch("./web_bayes_causal.wasm");
      if (!resp.ok) throw new Error("HTTP " + resp.status + " fetching web_bayes_causal.wasm");
      const buf = await resp.arrayBuffer();
      wasmBytes = buf.byteLength;
      const mod = new WebAssembly.Module(buf);
      importCount = WebAssembly.Module.imports(mod).length;
      const { instance } = await WebAssembly.instantiate(buf, {});
      wasm = instance.exports;
      memory = wasm.memory;
      exportCount = Object.keys(wasm).length;
      wasm.init_studio(8300);
      basePtr = wasm.get_base_ptr();
      snapPtr = wasm.get_snap_ptr();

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
        set_kf_noise: (v) => { const r = wasm.set_param(1, Number(v)); refresh(); return r; },
        set_kf_nonlin: (v) => { const r = wasm.set_param(2, Number(v)); refresh(); return r; },
        set_cp_hazard: (v) => { const r = wasm.set_param(3, Number(v)); refresh(); return r; },
        set_cp_penalty: (v) => { const r = wasm.set_param(4, Number(v)); refresh(); return r; },
        set_hmc_eps: (v) => { const r = wasm.set_param(5, Number(v)); refresh(); return r; },
        set_hmc_target: (v) => { const r = wasm.set_param(6, Number(v)); refresh(); return r; },
        set_dag_graph: (v) => { const r = wasm.set_param(7, Number(v)); refresh(); return r; },
        set_dag_conf: (v) => { const r = wasm.set_param(8, Number(v)); refresh(); return r; },
        set_dag_cond: (v) => { const r = wasm.set_param(9, Number(v)); refresh(); return r; },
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
