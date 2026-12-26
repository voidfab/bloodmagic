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
    CSR_SPY_PRE: 3400 * 4,
    CSR_SPY_POST: 3432 * 4,
    CSR_PERM: 3464 * 4,
    KRY_CURVES: 3520 * 4,
    SPEC_FIEDLER: 3720 * 4,
    SPEC_HEAT: 3744 * 4,
    SPEC_ENERGY: 3768 * 4,
    SPEC_NEDGE: 3792 * 4,
    SPEC_EDGES: 3793 * 4,
    MG_HIST: 3900 * 4,
    MG_SOL_SLICE: 3936 * 4,
    MG_EXACT_SLICE: 3970 * 4,
  };

  const MODES = ["csr_rcm", "krylov_cg_gmres", "spectral_graph", "multigrid_pde"];
  const MESHES = ["4×8 5-PT GRID", "4×8 9-PT FEM", "2×16 TRUSS", "BANDED CHORDS"];
  const PDES = ["POISSON (-Δu=f)", "HELMHOLTZ (-Δu-k²u=f)", "ANISOTROPIC (-12u_xx-u_yy=f)"];

  const G = {
    MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
    SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12,
    CSR_MESH: 16, CSR_SCRAMBLE: 17, KRY_ANISO: 18, KRY_PECLET: 19,
    SPEC_TIME: 20, SPEC_COUPLING: 21, MG_PDE: 22, MG_CYCLES: 23,
    CSR_N: 32, CSR_NNZ: 33, CSR_BW_PRE: 34, CSR_BW_POST: 35, CSR_BW_DROP: 36, CSR_PROF_DROP: 37, CSR_IC0_ERR: 38, CSR_ILU0_RES: 39,
    KRY_IT_CG: 40, KRY_IT_JPCG: 41, KRY_IT_ICPCG: 42, KRY_IT_GMRES: 43, KRY_RES_CG: 44, KRY_RES_ICPCG: 45, KRY_RES_GMRES: 46, KRY_SPEEDUP: 47,
    SPEC_LAM2: 48, SPEC_COND: 49, SPEC_CHEEG_LO: 50, SPEC_CHEEG_HI: 51, SPEC_E0: 52, SPEC_ET: 53, SPEC_MONO_OK: 54, SPEC_CUT_W: 55,
    MG_RHO: 56, MG_RES_MG: 57, MG_RES_RBGS: 58, MG_GAIN: 59, MG_ERR_H: 60, MG_ERR_2H: 61, MG_ORDER: 62, MG_LEVELS: 63,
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
        csr_bw_pre: u[G.CSR_BW_PRE],
        csr_bw_post: u[G.CSR_BW_POST],
        csr_bw_drop: Number(f[G.CSR_BW_DROP].toFixed(2)),
        csr_ic0_err: Number(f[G.CSR_IC0_ERR].toFixed(4)),
        csr_ilu0_res: Number(f[G.CSR_ILU0_RES].toFixed(4)),
        kry_it_cg: u[G.KRY_IT_CG],
        kry_it_jpcg: u[G.KRY_IT_JPCG],
        kry_it_icpcg: u[G.KRY_IT_ICPCG],
        kry_it_gmres: u[G.KRY_IT_GMRES],
        kry_res_icpcg: Number(f[G.KRY_RES_ICPCG].toFixed(2)),
        kry_res_gmres: Number(f[G.KRY_RES_GMRES].toFixed(2)),
        spec_lam2: Number(f[G.SPEC_LAM2].toFixed(4)),
        spec_cond: Number(f[G.SPEC_COND].toFixed(4)),
        spec_cheeg_lo: Number(f[G.SPEC_CHEEG_LO].toFixed(4)),
        spec_cheeg_hi: Number(f[G.SPEC_CHEEG_HI].toFixed(4)),
        spec_mono_ok: u[G.SPEC_MONO_OK],
        mg_rho: Number(f[G.MG_RHO].toFixed(4)),
        mg_gain: Number(f[G.MG_GAIN].toFixed(1)),
        mg_order: Number(f[G.MG_ORDER].toFixed(3)),
        slab_kib: u[G.SLAB_KIB],
      },
    };
  }

  function syncDom() {
    const u = gU32(), f = gF32();
    const mode = u[G.MODE], mesh = u[G.CSR_MESH], pde = u[G.MG_PDE], cyc = u[G.MG_CYCLES];
    const slab = u[G.SLAB_KIB], fps = f[G.RENDER_FPS];

    setText("b-hash", hex32(u[G.HASH]));
    setText("b-slab", `${slab} KiB · ${u[G.HEAP_ALLOCS]} allocs`);
    setText("ctl-sub", "mode=" + MODES[mode]);
    for (let i = 0; i < 4; i++) {
      toggleCls("mode-" + i, "active", i === mode);
      const t = $("mode-" + i); if (t) t.setAttribute("aria-selected", String(i === mode));
      toggleCls("btn-mesh-" + i, "active", i === mesh);
    }
    for (let i = 0; i < 3; i++) toggleCls("btn-pde-" + i, "active", i === pde);
    setText("btn-run", u[G.RUN] ? "Pause" : "Run");

    setVal("ctl-scramble", f[G.CSR_SCRAMBLE].toFixed(2));
    setVal("ctl-aniso", f[G.KRY_ANISO].toFixed(1));
    setVal("ctl-peclet", f[G.KRY_PECLET].toFixed(1));
    setVal("ctl-spec-t", f[G.SPEC_TIME].toFixed(2));
    setVal("ctl-spec-c", f[G.SPEC_COUPLING].toFixed(2));
    setVal("ctl-mg-cyc", cyc);

    setText("v-csr-mesh", MESHES[mesh]);
    setText("v-scramble", Math.round(f[G.CSR_SCRAMBLE] * 100) + "%");
    setText("v-aniso", f[G.KRY_ANISO].toFixed(1));
    setText("v-peclet", f[G.KRY_PECLET].toFixed(1));
    setText("v-spec-t", f[G.SPEC_TIME].toFixed(2));
    setText("v-spec-c", f[G.SPEC_COUPLING].toFixed(2));
    setText("v-mg-pde", ["POISSON", "HELMHOLTZ", "ANISOTROPIC"][pde]);
    setText("v-mg-cyc", `${cyc} CYCLES`);

    const banner = $("mode-banner");
    if (banner) {
      let cls = "ok-banner";
      if (mode === 0) {
        cls = f[G.CSR_BW_DROP] >= 3.0 ? "ok-banner" : "info-banner";
        setText("banner-text", `CSR + RCM — ${MESHES[mesh]} (${u[G.CSR_N]}×${u[G.CSR_N]}, nnz=${u[G.CSR_NNZ]}) · Bandwidth ${u[G.CSR_BW_PRE]} → ${u[G.CSR_BW_POST]} (${f[G.CSR_BW_DROP].toFixed(2)}× drop) · IC(0)=${f[G.CSR_IC0_ERR].toFixed(3)} · ILU(0)=${f[G.CSR_ILU0_RES].toFixed(3)}`);
        setText("banner-right", `${f[G.CSR_BW_DROP].toFixed(2)}× BW DROP`);
      } else if (mode === 1) {
        cls = f[G.KRY_RES_ICPCG] <= -10.0 && f[G.KRY_RES_GMRES] <= -10.0 ? "ok-banner" : "warn-banner";
        setText("banner-text", `KRYLOV CG / GMRES — α=${f[G.KRY_ANISO].toFixed(1)}, Pe=${f[G.KRY_PECLET].toFixed(1)} · CG=${u[G.KRY_IT_CG]}it · J-PCG=${u[G.KRY_IT_JPCG]}it · IC(0)-PCG=${u[G.KRY_IT_ICPCG]}it (10^${f[G.KRY_RES_ICPCG].toFixed(1)}) · GMRES+ILU(0)=${u[G.KRY_IT_GMRES]}it (10^${f[G.KRY_RES_GMRES].toFixed(1)})`);
        setText("banner-right", `TOL ≤ 1e-10 · ${f[G.KRY_SPEEDUP].toFixed(1)}× SPEEDUP`);
      } else if (mode === 2) {
        cls = u[G.SPEC_MONO_OK] ? "ok-banner" : "fault-banner";
        setText("banner-text", `SPECTRAL GRAPH — λ₂=${f[G.SPEC_LAM2].toFixed(4)} · Cheeger ${f[G.SPEC_CHEEG_LO].toFixed(4)} ≤ h(S)=${f[G.SPEC_COND].toFixed(4)} ≤ ${f[G.SPEC_CHEEG_HI].toFixed(4)} · Heat Kernel E(${f[G.SPEC_TIME].toFixed(1)})=${f[G.SPEC_ET].toFixed(3)} / ${f[G.SPEC_E0].toFixed(3)}`);
        setText("banner-right", u[G.SPEC_MONO_OK] ? "MONOTONIC DECAY OK" : "DECAY ERR");
      } else {
        cls = f[G.MG_RHO] < 0.15 ? "ok-banner" : "warn-banner";
        setText("banner-text", `MULTIGRID PDE — ${PDES[pde]} · ${cyc} V-cycles (5 levels 33→3) · ρ=${f[G.MG_RHO].toFixed(4)} (<0.15) · ${f[G.MG_GAIN] >= 10000 ? ">10,000" : f[G.MG_GAIN].toFixed(0)}× over RBGS · O(h^${f[G.MG_ORDER].toFixed(2)})`);
        setText("banner-right", `ρ=${f[G.MG_RHO].toFixed(3)} · O(h^${f[G.MG_ORDER].toFixed(2)})`);
      }
      banner.className = "status-banner " + cls;
    }

    if (mode === 0) {
      setText("k0-k", "RCM Bandwidth Drop"); setText("k0-v", `${u[G.CSR_BW_PRE]} → ${u[G.CSR_BW_POST]} (${f[G.CSR_BW_DROP].toFixed(2)}×)`);
      setText("k1-k", "Profile & Nonzeros"); setText("k1-v", `${f[G.CSR_PROF_DROP].toFixed(2)}× prof · ${u[G.CSR_NNZ]} nnz`);
      setText("k2-k", "IC(0) & ILU(0) Res"); setText("k2-v", `${f[G.CSR_IC0_ERR].toFixed(3)} / ${f[G.CSR_ILU0_RES].toFixed(3)}`);
    } else if (mode === 1) {
      setText("k0-k", "CG vs Jacobi-PCG"); setText("k0-v", `${u[G.KRY_IT_CG]} it vs ${u[G.KRY_IT_JPCG]} it`);
      setText("k1-k", "IC(0)-PCG (SPD)"); setText("k1-v", `${u[G.KRY_IT_ICPCG]} it (10^${f[G.KRY_RES_ICPCG].toFixed(1)})`);
      setText("k2-k", "GMRES+ILU(0) (CD)"); setText("k2-v", `${u[G.KRY_IT_GMRES]} it (10^${f[G.KRY_RES_GMRES].toFixed(1)})`);
    } else if (mode === 2) {
      setText("k0-k", "Fiedler λ₂ & h(S)"); setText("k0-v", `λ₂=${f[G.SPEC_LAM2].toFixed(4)} · h=${f[G.SPEC_COND].toFixed(4)}`);
      setText("k1-k", "Cheeger Bounds"); setText("k1-v", `[${f[G.SPEC_CHEEG_LO].toFixed(4)}, ${f[G.SPEC_CHEEG_HI].toFixed(4)}]`);
      setText("k2-k", "Dirichlet Energy"); setText("k2-v", `${f[G.SPEC_E0].toFixed(3)} → ${f[G.SPEC_ET].toFixed(3)}`);
    } else {
      setText("k0-k", "V-Cycle Factor ρ"); setText("k0-v", `ρ=${f[G.MG_RHO].toFixed(4)} (< 0.15)`);
      setText("k1-k", "Gain vs Plain RBGS"); setText("k1-v", `${f[G.MG_GAIN] >= 10000 ? ">10,000×" : f[G.MG_GAIN].toFixed(0) + "×"} (10^${f[G.MG_RES_MG].toFixed(1)})`);
      setText("k2-k", "Discretization Order"); setText("k2-v", `O(h^${f[G.MG_ORDER].toFixed(2)}) · e=${f[G.MG_ERR_H].toExponential(1)}`);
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

  function drawSpyGrid(maskArr, bw, x, y, size, accentCol, bandCol) {
    const cell = size / 32;
    ctx.fillStyle = C.bed; ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = C.rule; ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
    for (let r = 0; r < 32; r++) {
      const m = maskArr[r] >>> 0;
      for (let c = 0; c < 32; c++) {
        const d = Math.abs(r - c);
        if (d <= bw) {
          ctx.fillStyle = bandCol;
          ctx.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
        }
        if ((m >>> c) & 1) {
          ctx.fillStyle = r === c ? C.ink : accentCol;
          ctx.fillRect(x + c * cell + 0.5, y + r * cell + 0.5, Math.max(1.5, cell - 1), Math.max(1.5, cell - 1));
        }
      }
    }
  }

  function drawCsrStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const pre = new Uint32Array(memory.buffer, basePtr + OFF.CSR_SPY_PRE, 32);
    const post = new Uint32Array(memory.buffer, basePtr + OFF.CSR_SPY_POST, 32);
    const gap = 8, topH = Math.floor(h * 0.64), botH = h - topH - gap;
    const pw = Math.floor((w - gap) / 2), pw2 = w - pw - gap;

    box(x, y, pw, topH, `CSR SPARSITY SPY // BEFORE RCM (${MESHES[u[G.CSR_MESH]]})`, `BW = ${u[G.CSR_BW_PRE]}`);
    const s1 = Math.min(pw - 24, topH - 36);
    drawSpyGrid(pre, u[G.CSR_BW_PRE], x + Math.floor((pw - s1) / 2), y + 26 + Math.floor((topH - 34 - s1) / 2), s1, C.signal, "#1d1310");

    const rx = x + pw + gap;
    box(rx, y, pw2, topH, "CSR SPARSITY SPY // AFTER REVERSE CUTHILL-MCKEE", `BW = ${u[G.CSR_BW_POST]} (${f[G.CSR_BW_DROP].toFixed(2)}×)`);
    const s2 = Math.min(pw2 - 24, topH - 36);
    drawSpyGrid(post, u[G.CSR_BW_POST], rx + Math.floor((pw2 - s2) / 2), y + 26 + Math.floor((topH - 34 - s2) / 2), s2, C.ok, "#102016");

    const by = y + topH + gap;
    const blw = Math.floor((w - gap) * 0.58), brw = w - blw - gap;
    box(x, by, blw, botH, "RCM ENVELOPE & IC(0) / ILU(0) PRECONDITIONER METRICS", `NNZ=${u[G.CSR_NNZ]}`);
    const rows = [
      ["PRE-RCM BANDWIDTH", u[G.CSR_BW_PRE], 32, C.signal, `${u[G.CSR_BW_PRE]} cols`],
      ["POST-RCM BANDWIDTH", u[G.CSR_BW_POST], 32, C.ok, `${u[G.CSR_BW_POST]} cols (${f[G.CSR_BW_DROP].toFixed(2)}×)`],
      ["IC(0) 1-STEP RES", f[G.CSR_IC0_ERR], 0.5, C.info, `${f[G.CSR_IC0_ERR].toFixed(4)}`],
      ["ILU(0) 1-STEP RES", f[G.CSR_ILU0_RES], 0.5, C.warn, `${f[G.CSR_ILU0_RES].toFixed(4)}`],
    ];
    const barW = blw - 235;
    rows.forEach((r, idx) => {
      const ry = by + 28 + idx * 24;
      if (ry + 16 > by + botH - 4) return;
      ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.fillText(r[0], x + 10, ry + 12);
      ctx.fillStyle = C.bed; ctx.fillRect(x + 142, ry, barW, 15);
      ctx.strokeStyle = C.rule; ctx.strokeRect(x + 142.5, ry + 0.5, barW - 1, 14);
      ctx.fillStyle = r[3]; ctx.fillRect(x + 143, ry + 1, Math.max(3, Math.min(1, r[1] / r[2]) * (barW - 2)), 13);
      ctx.fillStyle = C.ink; ctx.font = MONO; ctx.textAlign = "right";
      ctx.fillText(r[4], x + blw - 10, ry + 12); ctx.textAlign = "left";
    });

    const brx = x + blw + gap;
    box(brx, by, brw, botH, "48×32 SLAB FRAMEBUFFERS (PRE / POST)", "LINEAR MEM");
    const fw = Math.floor((brw - 24) / 2);
    blitFb(OFF.FB_L, brx + 8, by + 26, fw, botH - 34);
    blitFb(OFF.FB_R, brx + 16 + fw, by + 26, fw, botH - 34);
  }

  function drawKrylovStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const curves = new Float32Array(memory.buffer, basePtr + OFF.KRY_CURVES, 192);
    const gap = 8, topH = Math.floor(h * 0.60), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.62), rw = w - lw - gap;

    box(x, y, lw, topH, `LOG10 RESIDUAL CONVERGENCE // α=${f[G.KRY_ANISO].toFixed(1)} · Pe=${f[G.KRY_PECLET].toFixed(1)}`, "TARGET ≤ 1e-10");
    const gx = x + 42, gy = y + 28, gw = lw - 54, gh = topH - 54;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);

    const mapY = (lv) => gy + (Math.min(12, Math.max(0, -lv)) / 12) * (gh - 8) + 4;
    const y10 = mapY(-10);
    ctx.save(); ctx.strokeStyle = C.ok; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(gx, y10); ctx.lineTo(gx + gw, y10); ctx.stroke(); ctx.restore();

    const series = [
      [0, C.fault, "CG"],
      [1, C.warn, "Jacobi-PCG"],
      [2, C.ok, "IC(0)-PCG"],
      [3, C.signal, "GMRES+ILU(0)"],
    ];
    series.forEach(([s, col]) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
      for (let k = 0; k < 48; k++) {
        const px = gx + (k / 47) * gw;
        const py = mapY(curves[s * 48 + k]);
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    });
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText("1e0", x + 8, gy + 10);
    ctx.fillText("1e-6", x + 6, mapY(-6) + 3);
    ctx.fillStyle = C.ok; ctx.fillText("1e-10", x + 4, y10 + 3);
    ctx.fillStyle = C.muted; ctx.fillText("0 it", gx, y + topH - 10); ctx.fillText("47 it", gx + gw - 28, y + topH - 10);
    ctx.fillStyle = C.fault; ctx.fillText("■ CG", gx + 48, y + topH - 10);
    ctx.fillStyle = C.warn; ctx.fillText("■ J-PCG", gx + 92, y + topH - 10);
    ctx.fillStyle = C.ok; ctx.fillText("■ IC(0)-PCG", gx + 154, y + topH - 10);
    ctx.fillStyle = C.signal; ctx.fillText("■ GMRES+ILU(0)", gx + 232, y + topH - 10);

    const rx = x + lw + gap;
    box(rx, y, rw, topH, "2D CONVECTION-DIFFUSION FIELD (FB_L)", `Pe=${f[G.KRY_PECLET].toFixed(1)}`);
    blitFb(OFF.FB_L, rx + 8, y + 26, rw - 16, topH - 34);

    const by = y + topH + gap;
    box(x, by, lw, botH, "ITERATIONS TO 1e-10 COMPARISON (LOWER = FASTER)", `${f[G.KRY_SPEEDUP].toFixed(2)}× IC(0) SPEEDUP`);
    const rows = [
      ["UNPRECOND CG", u[G.KRY_IT_CG], C.fault, `10^${f[G.KRY_RES_CG].toFixed(1)}`],
      ["JACOBI-PCG", u[G.KRY_IT_JPCG], C.warn, `${u[G.KRY_IT_JPCG]} it`],
      ["IC(0)-PCG", u[G.KRY_IT_ICPCG], C.ok, `${u[G.KRY_IT_ICPCG]} it (10^${f[G.KRY_RES_ICPCG].toFixed(1)})`],
      ["GMRES + ILU(0)", u[G.KRY_IT_GMRES], C.signal, `${u[G.KRY_IT_GMRES]} it (10^${f[G.KRY_RES_GMRES].toFixed(1)})`],
    ];
    const barW = lw - 245;
    rows.forEach((r, idx) => {
      const ry = by + 28 + idx * 24;
      if (ry + 16 > by + botH - 4) return;
      ctx.fillStyle = C.ink; ctx.font = MONO_B; ctx.fillText(r[0], x + 10, ry + 12);
      ctx.fillStyle = C.bed; ctx.fillRect(x + 120, ry, barW, 15);
      ctx.strokeStyle = C.rule; ctx.strokeRect(x + 120.5, ry + 0.5, barW - 1, 14);
      ctx.fillStyle = r[2]; ctx.fillRect(x + 121, ry + 1, Math.max(4, (r[1] / 47) * (barW - 2)), 13);
      ctx.fillStyle = C.ink; ctx.font = MONO; ctx.textAlign = "right";
      ctx.fillText(r[3], x + lw - 10, ry + 12); ctx.textAlign = "left";
    });

    box(rx, by, rw, botH, "CONVERGENCE RASTER SLAB (FB_R)", "48×32 SLAB");
    blitFb(OFF.FB_R, rx + 8, by + 26, rw - 16, botH - 34);
  }

  function drawSpectralStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const fied = new Float32Array(memory.buffer, basePtr + OFF.SPEC_FIEDLER, 24);
    const heat = new Float32Array(memory.buffer, basePtr + OFF.SPEC_HEAT, 24);
    const ener = new Float32Array(memory.buffer, basePtr + OFF.SPEC_ENERGY, 24);
    const nedge = new Uint32Array(memory.buffer, basePtr + OFF.SPEC_NEDGE, 1)[0];
    const edges = new Uint32Array(memory.buffer, basePtr + OFF.SPEC_EDGES, Math.min(96, nedge));
    const gap = 8, topH = Math.floor(h * 0.58), botH = h - topH - gap;
    const lw = Math.floor((w - gap) * 0.56), rw = w - lw - gap;

    box(x, y, lw, topH, `FIEDLER v2 GRAPH BISECTION & HEAT KERNEL e^{-tL}x (t=${f[G.SPEC_TIME].toFixed(2)})`, `λ₂=${f[G.SPEC_LAM2].toFixed(4)}`);
    const pos = [];
    const gy = y + 26, gh = topH - 34;
    for (let k = 0; k < 24; k++) {
      const ang = (k % 12) * (Math.PI * 2 / 12);
      const cx = x + (k < 12 ? lw * 0.27 : lw * 0.73) + Math.cos(ang) * (lw * 0.17);
      const cy = gy + gh * 0.5 + Math.sin(ang) * (gh * 0.36);
      pos.push([cx, cy]);
    }
    for (let e = 0; e < edges.length; e++) {
      const pk = edges[e];
      const a = (pk >>> 16) & 255, b = (pk >>> 8) & 255, cut = pk & 1;
      ctx.strokeStyle = cut ? C.signal : "#2a3136";
      ctx.lineWidth = cut ? 2.2 : 1;
      ctx.beginPath(); ctx.moveTo(pos[a][0], pos[a][1]); ctx.lineTo(pos[b][0], pos[b][1]); ctx.stroke();
    }
    for (let k = 0; k < 24; k++) {
      const hv = Math.max(0, Math.min(1, (heat[k] + 1.2) / 2.6));
      const r = Math.round(30 + hv * 225), g = Math.round(60 + hv * 110), bl = Math.round(180 - hv * 130);
      ctx.fillStyle = `rgb(${r},${g},${bl})`;
      ctx.beginPath(); ctx.arc(pos[k][0], pos[k][1], 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = fied[k] >= 0 ? C.signal : C.info;
      ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = C.bed; ctx.font = MONO_B; ctx.textAlign = "center";
      ctx.fillText(fied[k] >= 0 ? "+" : "-", pos[k][0], pos[k][1] + 3.5);
    }
    ctx.textAlign = "left";

    const rx = x + lw + gap;
    box(rx, y, rw, topH, "MONOTONIC DIRICHLET ENERGY DECAY E(t) = uᵀLu", u[G.SPEC_MONO_OK] ? "MONOTONE ✓" : "ERR");
    const ex = rx + 40, ey = y + 28, ew = rw - 52, eh = topH - 54;
    ctx.fillStyle = C.bed; ctx.fillRect(ex, ey, ew, eh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(ex + 0.5, ey + 0.5, ew - 1, eh - 1);
    const eMax = Math.max(0.1, ener[0] * 1.05);
    ctx.strokeStyle = C.ok; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const px = ex + (i / 23) * ew;
      const py = ey + eh - (ener[i] / eMax) * (eh - 10) - 5;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    const tx = ex + (f[G.SPEC_TIME] / 8.0) * ew;
    ctx.strokeStyle = C.signal; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(tx, ey); ctx.lineTo(tx, ey + eh); ctx.stroke();
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText(eMax.toFixed(2), rx + 6, ey + 10);
    ctx.fillText("0.00", rx + 6, ey + eh);
    ctx.fillText("t=0", ex, y + topH - 10);
    ctx.fillText("t=8", ex + ew - 20, y + topH - 10);
    ctx.fillStyle = C.signal; ctx.fillText(`E(${f[G.SPEC_TIME].toFixed(1)})=${f[G.SPEC_ET].toFixed(3)}`, ex + 50, y + topH - 10);

    const by = y + topH + gap;
    box(x, by, lw, botH, "CHEEGER INEQUALITY BOUNDS (λ₂/2 ≤ h(S) ≤ √(2λ₂))", `COUPLING=${f[G.SPEC_COUPLING].toFixed(2)}`);
    const lo = f[G.SPEC_CHEEG_LO], cond = f[G.SPEC_COND], hi = f[G.SPEC_CHEEG_HI];
    const maxC = Math.max(0.2, hi * 1.15);
    const cx0 = x + 16, cw0 = lw - 32, cy0 = by + 44;
    ctx.fillStyle = C.bed; ctx.fillRect(cx0, cy0, cw0, 22);
    ctx.strokeStyle = C.rule; ctx.strokeRect(cx0 + 0.5, cy0 + 0.5, cw0 - 1, 21);
    const xLo = cx0 + (lo / maxC) * cw0, xHi = cx0 + (hi / maxC) * cw0, xC = cx0 + (cond / maxC) * cw0;
    ctx.fillStyle = "#162d20"; ctx.fillRect(xLo, cy0 + 1, Math.max(2, xHi - xLo), 20);
    ctx.strokeStyle = C.ok; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(xLo, cy0 - 4); ctx.lineTo(xLo, cy0 + 26); ctx.moveTo(xHi, cy0 - 4); ctx.lineTo(xHi, cy0 + 26); ctx.stroke();
    ctx.fillStyle = C.signal; ctx.fillRect(xC - 3, cy0 - 4, 6, 30);
    ctx.font = MONO; ctx.fillStyle = C.ink;
    ctx.fillText(`λ₂/2 = ${lo.toFixed(4)}   ≤   h(S) = ${cond.toFixed(4)}   ≤   √(2λ₂) = ${hi.toFixed(4)}`, x + 16, by + 98);
    ctx.fillStyle = C.info;
    ctx.fillText(`Cut Weight = ${f[G.SPEC_CUT_W].toFixed(3)} · 24 Nodes · 2 Communities · Deflated Power Iter`, x + 16, by + 118);

    box(rx, by, rw, botH, "48×32 SLAB FBs (FIEDLER v2 / HEAT u(t))", "LINEAR MEM");
    const fw = Math.floor((rw - 24) / 2);
    blitFb(OFF.FB_L, rx + 8, by + 26, fw, botH - 34);
    blitFb(OFF.FB_R, rx + 16 + fw, by + 26, fw, botH - 34);
  }

  function drawMgStage(x, y, w, h) {
    const u = gU32(), f = gF32();
    const hist = new Float32Array(memory.buffer, basePtr + OFF.MG_HIST, 24);
    const sol = new Float32Array(memory.buffer, basePtr + OFF.MG_SOL_SLICE, 33);
    const exa = new Float32Array(memory.buffer, basePtr + OFF.MG_EXACT_SLICE, 33);
    const gap = 8, topH = Math.floor(h * 0.56), botH = h - topH - gap;
    const pw = Math.floor((w - gap) / 2), pw2 = w - pw - gap;

    box(x, y, pw, topH, `2D MULTIGRID SOLUTION // ${PDES[u[G.MG_PDE]]}`, `33×33 · 5 LEVELS`);
    blitFb(OFF.FB_L, x + 8, y + 26, pw - 16, topH - 34);

    const rx = x + pw + gap;
    box(rx, y, pw2, topH, `V-CYCLE LOG-RESIDUAL FIELD (${u[G.MG_CYCLES]} CYCLES)`, `ρ = ${f[G.MG_RHO].toFixed(4)}`);
    blitFb(OFF.FB_R, rx + 8, y + 26, pw2 - 16, topH - 34);

    const by = y + topH + gap;
    box(x, by, pw, botH, "V-CYCLE vs PLAIN RBGS LOG10 RESIDUAL", `${f[G.MG_GAIN] >= 10000 ? ">10,000×" : f[G.MG_GAIN].toFixed(0) + "×"} GAIN`);
    const gx = x + 40, gy = by + 28, gw = pw - 52, gh = botH - 52;
    ctx.fillStyle = C.bed; ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    const mapY = (lv) => gy + (Math.min(12, Math.max(0, -lv)) / 12) * (gh - 8) + 4;
    const cyc = u[G.MG_CYCLES];
    ctx.strokeStyle = C.fault; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i <= cyc; i++) {
      const px = gx + (i / 10) * gw, py = mapY(hist[12 + i]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.strokeStyle = C.ok; ctx.lineWidth = 2.2; ctx.beginPath();
    for (let i = 0; i <= cyc; i++) {
      const px = gx + (i / 10) * gw, py = mapY(hist[i]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.font = MONO; ctx.fillStyle = C.muted;
    ctx.fillText("1e0", x + 6, gy + 10); ctx.fillText("1e-12", x + 2, gy + gh);
    ctx.fillStyle = C.ok; ctx.fillText("■ V-Cycle MG", gx + 8, by + botH - 8);
    ctx.fillStyle = C.fault; ctx.fillText("■ Plain RBGS", gx + 104, by + botH - 8);
    ctx.fillStyle = C.signal; ctx.fillText(`ρ=${f[G.MG_RHO].toFixed(4)}`, gx + gw - 62, by + botH - 8);

    box(rx, by, pw2, botH, `MID-ROW SLICE u(x,0.5) vs EXACT u* · O(h^${f[G.MG_ORDER].toFixed(2)})`, `e_h=${f[G.MG_ERR_H].toExponential(1)}`);
    const sx = rx + 36, sy = by + 28, sw = pw2 - 48, sh = botH - 52;
    ctx.fillStyle = C.bed; ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeStyle = C.rule; ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);
    let maxU = 0.2;
    for (let i = 0; i < 33; i++) maxU = Math.max(maxU, Math.abs(sol[i]), Math.abs(exa[i]));
    const mapU = (v) => sy + sh * 0.5 - (v / (maxU * 1.15)) * (sh * 0.44);
    ctx.save(); ctx.strokeStyle = C.info; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i < 33; i++) {
      const px = sx + (i / 32) * sw, py = mapU(exa[i]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.restore();
    ctx.strokeStyle = C.signal; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 33; i++) {
      const px = sx + (i / 32) * sw, py = mapU(sol[i]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.font = MONO; ctx.fillStyle = C.signal; ctx.fillText("■ MG u_h", sx + 8, by + botH - 8);
    ctx.fillStyle = C.info; ctx.fillText("┄ Exact u*", sx + 78, by + botH - 8);
    ctx.fillStyle = C.ok; ctx.fillText(`e_2h/e_h = ${(f[G.MG_ERR_2H] / Math.max(f[G.MG_ERR_H], 1e-9)).toFixed(2)}×`, sx + sw - 122, by + botH - 8);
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
    ctx.fillText(`SPARSE PDE STUDIO #82 (WAVE EK) // ${MODES[mode].toUpperCase()} · ZERO-IMPORT BLOOD WASM`, pad + 24, pad + 16);
    ctx.fillStyle = C.ok; ctx.font = MONO; ctx.textAlign = "right";
    ctx.fillText(`SLAB 64 KiB · 0 ALLOCS · FRAME #${u[G.FRAME]}`, pad + tw - 10, pad + 16);
    ctx.textAlign = "left";

    if (mode === 0) drawCsrStage(tx, ty, tw, th);
    else if (mode === 1) drawKrylovStage(tx, ty, tw, th);
    else if (mode === 2) drawSpectralStage(tx, ty, tw, th);
    else drawMgStage(tx, ty, tw, th);

    const fy = H - pad - footH;
    ctx.fillStyle = C.face; ctx.fillRect(pad, fy, tw, footH);
    ctx.strokeStyle = C.rule; ctx.strokeRect(pad + 0.5, fy + 0.5, tw - 1, footH - 1);
    ctx.fillStyle = C.muted; ctx.font = MONO;
    ctx.fillText("WAVE EK · bm_sparse_csr · bm_krylov_solve · bm_spectral_graph · bm_multigrid_pde", pad + 10, fy + 16);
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
      return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_sparse_pde", version: "0.1.0" }, capabilities: { tools: {} } } };
    }
    if (method === "tools/list") {
      wasm.mcp_exec(2, 0, 0);
      return { jsonrpc: "2.0", id, result: { tools: [
        { name: "get_state", description: "Return deterministic Studio #82 Sparse PDE snapshot and telemetry." },
        { name: "set_mode", description: "Set stage (0=CSR+RCM, 1=Krylov CG/GMRES, 2=Spectral Graph, 3=Multigrid PDE)." },
        { name: "set_csr_mesh", description: "Set CSR mesh topology (0=4x8 Grid, 1=9-pt FEM, 2=2x16 Truss, 3=Banded)." },
        { name: "set_csr_scramble", description: "Set CSR node scramble intensity (0.0..1.0)." },
        { name: "set_kry_aniso", description: "Set Krylov anisotropy ratio (1.0..50.0)." },
        { name: "set_kry_peclet", description: "Set Krylov Peclet advection number (0.0..10.0)." },
        { name: "set_spec_time", description: "Set Heat-Kernel diffusion time t (0.0..8.0)." },
        { name: "set_spec_coupling", description: "Set Spectral community coupling weight (0.02..0.50)." },
        { name: "set_mg_pde", description: "Set Multigrid PDE operator (0=Poisson, 1=Helmholtz, 2=Anisotropic)." },
        { name: "set_mg_cycles", description: "Set Multigrid V-cycle count (1..10)." },
        { name: "set_param", description: "Set parameter pid (0..8) to val." },
      ] } };
    }
    if (method === "tools/call") {
      const p = req.params || {}; const a = p.arguments || {};
      if (p.name === "set_mode") wasm.set_mode(Number(a.mode || 0));
      else if (p.name === "set_csr_mesh") wasm.set_param(1, Number(a.mesh || 0));
      else if (p.name === "set_csr_scramble") wasm.set_param(2, Number(a.scramble ?? 1.0));
      else if (p.name === "set_kry_aniso") wasm.set_param(3, Number(a.aniso ?? 12.0));
      else if (p.name === "set_kry_peclet") wasm.set_param(4, Number(a.peclet ?? 2.5));
      else if (p.name === "set_spec_time") wasm.set_param(5, Number(a.time ?? 1.5));
      else if (p.name === "set_spec_coupling") wasm.set_param(6, Number(a.coupling ?? 0.08));
      else if (p.name === "set_mg_pde") wasm.set_param(7, Number(a.pde || 0));
      else if (p.name === "set_mg_cycles") wasm.set_param(8, Number(a.cycles ?? 5));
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
      $("btn-mesh-" + i).addEventListener("click", () => { wasm.set_param(1, i); wasm.set_mode(0); refresh(); });
    }
    for (let i = 0; i < 3; i++) {
      $("btn-pde-" + i).addEventListener("click", () => { wasm.set_param(7, i); wasm.set_mode(3); refresh(); });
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
      wasm.init_studio(8200);
      wasm.set_mode(mode);
      if (reducedMotion) wasm.set_run(0);
      refresh();
    });

    $("ctl-scramble").addEventListener("input", (e) => { wasm.set_param(2, Number(e.target.value)); wasm.set_mode(0); refresh(); });
    $("ctl-aniso").addEventListener("input", (e) => { wasm.set_param(3, Number(e.target.value)); wasm.set_mode(1); refresh(); });
    $("ctl-peclet").addEventListener("input", (e) => { wasm.set_param(4, Number(e.target.value)); wasm.set_mode(1); refresh(); });
    $("ctl-spec-t").addEventListener("input", (e) => { wasm.set_param(5, Number(e.target.value)); wasm.set_mode(2); refresh(); });
    $("ctl-spec-c").addEventListener("input", (e) => { wasm.set_param(6, Number(e.target.value)); wasm.set_mode(2); refresh(); });
    $("ctl-mg-cyc").addEventListener("input", (e) => { wasm.set_param(8, Number(e.target.value)); wasm.set_mode(3); refresh(); });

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
      const resp = await fetch("./web_sparse_pde.wasm");
      if (!resp.ok) throw new Error("HTTP " + resp.status + " fetching web_sparse_pde.wasm");
      const buf = await resp.arrayBuffer();
      wasmBytes = buf.byteLength;
      const mod = new WebAssembly.Module(buf);
      importCount = WebAssembly.Module.imports(mod).length;
      const { instance } = await WebAssembly.instantiate(buf, {});
      wasm = instance.exports;
      memory = wasm.memory;
      exportCount = Object.keys(wasm).length;
      wasm.init_studio(8200);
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
        set_csr_mesh: (v) => { const r = wasm.set_param(1, Number(v)); refresh(); return r; },
        set_csr_scramble: (v) => { const r = wasm.set_param(2, Number(v)); refresh(); return r; },
        set_kry_aniso: (v) => { const r = wasm.set_param(3, Number(v)); refresh(); return r; },
        set_kry_peclet: (v) => { const r = wasm.set_param(4, Number(v)); refresh(); return r; },
        set_spec_time: (v) => { const r = wasm.set_param(5, Number(v)); refresh(); return r; },
        set_spec_coupling: (v) => { const r = wasm.set_param(6, Number(v)); refresh(); return r; },
        set_mg_pde: (v) => { const r = wasm.set_param(7, Number(v)); refresh(); return r; },
        set_mg_cycles: (v) => { const r = wasm.set_param(8, Number(v)); refresh(); return r; },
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
