(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const ctx = stage.getContext("2d");

  const off = document.createElement("canvas");
  const offCtx = off.getContext("2d");
  let fluidImg = null;
  let sdfImg = null;

  const TEL = {
    MODE: 0,
    FRAME: 1,
    FLUID_DIV: 2,
    FLUID_KE: 3,
    FLUID_MAX_VEL: 4,
    FLUID_DYE_SUM: 5,
    SDF_AVG_STEPS: 6,
    SDF_MAX_STEPS: 7,
    SDF_HIT_RATIO: 8,
    SDF_BLEND: 9,
    SDF_TWIST: 10,
    GRID_COLS: 11,
    GRID_ROWS: 12,
    GRID_ITEMS: 13,
    GRID_HOLES: 14,
    GRID_EFF: 15,
    GRID_FREE_PX: 16,
    GRID_HEIGHT: 17,
    GRID_DENSE: 18,
    GRID_RTL: 19,
  };

  const GRID_COLORS = [
    ["#52dbff", "rgba(82,219,255,0.16)"],
    ["#ff781f", "rgba(255,120,31,0.16)"],
    ["#a78bfa", "rgba(167,139,250,0.16)"],
    ["#6bff9e", "rgba(107,255,158,0.15)"],
    ["#fb7185", "rgba(251,113,133,0.15)"],
    ["#facc15", "rgba(250,204,21,0.14)"],
  ];

  const state = {
    wasm: null,
    mem: null,
    bytes: 0,
    imports: 0,
    exports: 0,
    fluidN: 64,
    sdfW: 128,
    sdfH: 96,
    mode: 0,
    vorticity: 28,
    viscosity: 0.00018,
    autoSwirl: true,
    yaw: 0.62,
    pitch: 0.34,
    zoom: 2.75,
    blend: 0.38,
    twist: 0.68,
    autoSpin: true,
    gridW: 620,
    gridGap: 12,
    gridDense: true,
    gridRtl: false,
    gridPreset: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    hueIdx: 0,
    fpsSmooth: 60,
    lastTs: 0,
    rafId: 0,
    gridDirty: true,
  };

  const f32 = (ptr, len) => new Float32Array(state.mem.buffer, ptr, len);
  const u8 = (ptr, len) => new Uint8ClampedArray(state.mem.buffer, ptr, len);

  function showError(msg) {
    const el = $("err");
    el.textContent = msg;
    el.style.display = "block";
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = stage.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width * dpr));
    const h = Math.max(240, Math.round(rect.height * dpr));
    if (stage.width !== w || stage.height !== h) {
      stage.width = w;
      stage.height = h;
      state.gridDirty = true;
    }
  }

  function setMode(m) {
    state.mode = m;
    state.wasm.set_mode(m);
    document.querySelectorAll(".tab").forEach((btn) => {
      const active = Number(btn.dataset.mode) === m;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    for (let i = 0; i < 3; i++) {
      $("ctrl-" + i).classList.toggle("hidden", i !== m);
    }
    const hints = [
      "Drag across the canvas to inject iridescent dye & velocity",
      "Drag to orbit the 3D CSG sculpture · scroll wheel to zoom",
      "Adjust width, gap, preset, Dense & RTL to inspect live track packing",
    ];
    const titles = ["Stable Fluids Solver", "CSG 3D SDF Raymarch", "2D CSS Grid Solver"];
    const noteTitles = ["Kernel Notes", "Raymarch Pipeline", "Solved Item Rects"];
    const notes = [
      "64×64 Eulerian grid · curl vorticity confinement · optional Gauss-Seidel viscosity · dual Jacobi pressure projection · semi-Lagrangian advection · iridescent velocity shading.",
      "128×96 sphere tracer · smooth-min twisted box, tilted torus & gyroid core · tetrahedral normals · 10-tap soft shadow · 5-tap AO · bounding-sphere early-out.",
      "Iterative minmax()/fr track freezing · 2D occupancy bin-packer (sparse vs dense backfill) · RTL mirroring · exact pixel rects streamed straight from WASM linear memory.",
    ];
    $("mode-hint").textContent = hints[m];
    $("sim-title").textContent = titles[m];
    $("side-note-title").textContent = noteTitles[m];
    $("side-note").textContent = notes[m];
    $("rect-wrap").classList.toggle("hidden", m !== 2);
    state.gridDirty = true;
    stage.style.cursor = m === 1 ? "grab" : m === 2 ? "default" : "crosshair";
  }

  function syncFluid() {
    state.wasm.set_fluid_params(state.vorticity, state.viscosity, state.autoSwirl ? 1 : 0);
  }

  function syncSdf() {
    state.wasm.set_sdf_params(
      state.yaw,
      state.pitch,
      state.zoom,
      state.blend,
      state.twist,
      state.autoSpin ? 1 : 0
    );
  }

  function syncGrid() {
    state.wasm.set_grid_params(
      state.gridW,
      state.gridGap,
      state.gridDense ? 1 : 0,
      state.gridRtl ? 1 : 0,
      state.gridPreset
    );
    state.gridDirty = true;
  }

  function drawRaster(ptr, w, h, imgRef) {
    if (off.width !== w || off.height !== h) {
      off.width = w;
      off.height = h;
    }
    const src = u8(ptr, w * h * 4);
    imgRef.data.set(src);
    offCtx.putImageData(imgRef, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#05070c";
    ctx.fillRect(0, 0, stage.width, stage.height);
    ctx.drawImage(off, 0, 0, stage.width, stage.height);
  }

  function drawGrid(tel) {
    const W = stage.width;
    const H = stage.height;
    const cols = Math.round(tel[TEL.GRID_COLS]);
    const rows = Math.round(tel[TEL.GRID_ROWS]);
    const items = Math.round(tel[TEL.GRID_ITEMS]);
    const totalH = Math.max(120, tel[TEL.GRID_HEIGHT]);
    const cw = state.gridW;

    ctx.fillStyle = "#06080f";
    ctx.fillRect(0, 0, W, H);

    // Subtle blueprint dots
    ctx.fillStyle = "rgba(148,163,184,0.08)";
    const step = Math.max(18, Math.round(W / 38));
    for (let y = step; y < H; y += step) {
      for (let x = step; x < W; x += step) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    const padX = Math.round(W * 0.06);
    const padTop = Math.round(H * 0.13);
    const padBot = Math.round(H * 0.07);
    const scale = Math.min((W - padX * 2) / cw, (H - padTop - padBot) / totalH);
    const drawW = cw * scale;
    const drawH = totalH * scale;
    const ox = (W - drawW) * 0.5;
    const oy = padTop;

    const fontPx = Math.max(10, Math.round(Math.min(W, H) * 0.017));
    ctx.font = `600 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;

    // Container frame & width ruler
    ctx.strokeStyle = "rgba(82,219,255,0.45)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ox, oy, drawW, drawH);

    // Top ruler line
    const ry = oy - fontPx * 1.9;
    ctx.strokeStyle = "rgba(148,163,184,0.45)";
    ctx.beginPath();
    ctx.moveTo(ox, ry);
    ctx.lineTo(ox + drawW, ry);
    ctx.moveTo(ox, ry - 5);
    ctx.lineTo(ox, ry + 5);
    ctx.moveTo(ox + drawW, ry - 5);
    ctx.lineTo(ox + drawW, ry + 5);
    ctx.stroke();

    const dirLabel = state.gridRtl ? "← RTL" : "LTR →";
    const rulerTxt = `${cw}px · ${cols} cols · gap ${state.gridGap}px · ${state.gridDense ? "DENSE" : "SPARSE"} · ${dirLabel}`;
    ctx.fillStyle = "#52dbff";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(rulerTxt, ox + drawW * 0.5, ry - 4);

    // Column tracks
    const tracks = f32(state.wasm.get_grid_tracks_ptr(), cols * 6);
    const rowData = f32(state.wasm.get_grid_rows_ptr(), rows * 2);
    for (let c = 0; c < cols; c++) {
      const tx = ox + tracks[c * 6] * scale;
      const tw = tracks[c * 6 + 1] * scale;
      const minPx = tracks[c * 6 + 2];
      const fr = tracks[c * 6 + 3];
      const locked = tracks[c * 6 + 4] > 0.5;
      ctx.fillStyle = locked ? "rgba(255,120,31,0.06)" : "rgba(82,219,255,0.045)";
      ctx.fillRect(tx, oy, tw, drawH);
      ctx.strokeStyle = locked ? "rgba(255,120,31,0.28)" : "rgba(148,163,184,0.16)";
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(tx, oy, tw, drawH);
      ctx.setLineDash([]);
      if (tw > fontPx * 3.8) {
        ctx.fillStyle = locked ? "#ff781f" : "#93a1b8";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText(
          `${Math.round(tracks[c * 6 + 1])}px`,
          tx + tw * 0.5,
          oy - 4
        );
        ctx.fillStyle = "rgba(148,163,184,0.65)";
        ctx.font = `500 ${Math.max(9, fontPx - 2)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(locked ? `min(${minPx})` : `${fr.toFixed(1)}fr`, tx + tw * 0.5, oy + drawH + fontPx + 2);
        ctx.font = `600 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      }
    }

    // Subtle dashed hole cells (mark empty grid slots visually)
    const rects = f32(state.wasm.get_grid_rects_ptr(), items * 6);
    const occ = new Uint8Array(cols * rows);
    for (let i = 0; i < items; i++) {
      const x = rects[i * 6];
      const y = rects[i * 6 + 1];
      const w = rects[i * 6 + 2];
      const h = rects[i * 6 + 3];
      const c0 = Math.round(rects[i * 6 + 4]);
      const r0 = Math.round(rects[i * 6 + 5]);
      // Mark covered track cells via center overlap
      for (let rr = 0; rr < rows; rr++) {
        const ry0 = rowData[rr * 2];
        const rh = rowData[rr * 2 + 1];
        const rMid = ry0 + rh * 0.5;
        if (rMid < y - 0.5 || rMid > y + h + 0.5) continue;
        for (let cc = 0; cc < cols; cc++) {
          const cx0 = tracks[cc * 6];
          const cw0 = tracks[cc * 6 + 1];
          const cMid = cx0 + cw0 * 0.5;
          if (cMid >= x - 0.5 && cMid <= x + w + 0.5) occ[rr * cols + cc] = 1;
        }
      }
      void c0;
      void r0;
    }

    for (let rr = 0; rr < rows; rr++) {
      for (let cc = 0; cc < cols; cc++) {
        if (occ[rr * cols + cc] === 0) {
          const hx = ox + tracks[cc * 6] * scale;
          const hw = tracks[cc * 6 + 1] * scale;
          const hy = oy + rowData[rr * 2] * scale;
          const hh = rowData[rr * 2 + 1] * scale;
          ctx.fillStyle = "rgba(251,113,133,0.06)";
          ctx.fillRect(hx + 1, hy + 1, Math.max(0, hw - 2), Math.max(0, hh - 2));
          ctx.strokeStyle = "rgba(251,113,133,0.34)";
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(hx + 1, hy + 1, Math.max(0, hw - 2), Math.max(0, hh - 2));
          ctx.setLineDash([]);
          if (hw > 34 && hh > 20) {
            ctx.fillStyle = "rgba(251,113,133,0.65)";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("HOLE", hx + hw * 0.5, hy + hh * 0.5);
          }
        }
      }
    }

    // Placed item cards
    const tableRows = [];
    for (let i = 0; i < items; i++) {
      const x = rects[i * 6];
      const y = rects[i * 6 + 1];
      const w = rects[i * 6 + 2];
      const h = rects[i * 6 + 3];
      const c0 = Math.round(rects[i * 6 + 4]);
      const r0 = Math.round(rects[i * 6 + 5]);
      const [stroke, fill] = GRID_COLORS[i % GRID_COLORS.length];

      const dx = ox + x * scale;
      const dy = oy + y * scale;
      const dw = w * scale;
      const dh = h * scale;

      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(dx, dy, dw, dh, Math.min(8, Math.max(3, 6 * scale)));
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (dw > 30 && dh > 22) {
        ctx.fillStyle = "#edf2ff";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(`#${i + 1}`, dx + 8, dy + 6);
        if (dw > 66 && dh > 38) {
          ctx.fillStyle = "rgba(237,242,255,0.72)";
          ctx.font = `500 ${Math.max(9, fontPx - 2)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.fillText(`${Math.round(w)}×${Math.round(h)}px`, dx + 8, dy + 8 + fontPx);
          ctx.font = `600 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        }
      }

      tableRows.push(
        `<tr><td style="color:${stroke}">#${i + 1}</td><td>${Math.round(x)}</td><td>${Math.round(y)}</td><td>${Math.round(w)}</td><td>${Math.round(h)}</td><td>${c0},${r0}</td></tr>`
      );
    }

    if (state.gridDirty) {
      $("rect-body").innerHTML = tableRows.join("");
      state.gridDirty = false;
    }
  }

  function updateTelemetry(tel) {
    $("tel-frame").textContent = "F" + Math.round(tel[TEL.FRAME]);
    const fpsStr = state.fpsSmooth.toFixed(0);
    $("b-fps").textContent = fpsStr;
    $("t-fps").textContent = fpsStr + " fps";

    const kv = $("sim-kv");
    const meter = $("sim-meter");
    if (state.mode === 0) {
      const div = tel[TEL.FLUID_DIV];
      const ke = tel[TEL.FLUID_KE];
      const maxV = tel[TEL.FLUID_MAX_VEL];
      const dye = tel[TEL.FLUID_DYE_SUM];
      $("ov-mode").innerHTML = `<b>FLUID</b> ${state.fluidN}×${state.fluidN}`;
      $("ov-stat").innerHTML = `DIV <b>${div.toFixed(3)}</b> · KE <b>${ke.toFixed(0)}</b>`;
      kv.innerHTML =
        `<span class="k">Divergence RMS</span><span class="v mint">${div.toFixed(4)}</span>` +
        `<span class="k">Kinetic Energy</span><span class="v cyan">${ke.toFixed(1)}</span>` +
        `<span class="k">Max Velocity</span><span class="v orange">${maxV.toFixed(2)}</span>` +
        `<span class="k">Total Dye</span><span class="v violet">${dye.toFixed(1)}</span>` +
        `<span class="k">Vorticity / Visc</span><span class="v">${state.vorticity} / ${state.viscosity.toFixed(5)}</span>`;
      meter.style.width = Math.min(100, (ke / 24000) * 100).toFixed(1) + "%";
    } else if (state.mode === 1) {
      const avgS = tel[TEL.SDF_AVG_STEPS];
      const maxS = tel[TEL.SDF_MAX_STEPS];
      const hit = tel[TEL.SDF_HIT_RATIO] * 100;
      $("ov-mode").innerHTML = `<b>CSG SDF</b> ${state.sdfW}×${state.sdfH}`;
      $("ov-stat").innerHTML = `STEPS <b>${avgS.toFixed(1)}</b> · HIT <b>${hit.toFixed(1)}%</b>`;
      kv.innerHTML =
        `<span class="k">Avg Ray Steps</span><span class="v cyan">${avgS.toFixed(2)}</span>` +
        `<span class="k">Max Ray Steps</span><span class="v orange">${maxS.toFixed(0)}</span>` +
        `<span class="k">Surface Hit %</span><span class="v mint">${hit.toFixed(1)}%</span>` +
        `<span class="k">Smooth Blend k</span><span class="v violet">${state.blend.toFixed(2)}</span>` +
        `<span class="k">Twist / Zoom</span><span class="v">${state.twist.toFixed(2)} / ${state.zoom.toFixed(2)}</span>`;
      meter.style.width = Math.min(100, (avgS / 42) * 100).toFixed(1) + "%";
    } else {
      const cols = Math.round(tel[TEL.GRID_COLS]);
      const rows = Math.round(tel[TEL.GRID_ROWS]);
      const holes = Math.round(tel[TEL.GRID_HOLES]);
      const eff = tel[TEL.GRID_EFF];
      const freePx = tel[TEL.GRID_FREE_PX];
      const totalH = tel[TEL.GRID_HEIGHT];
      $("ov-mode").innerHTML = `<b>GRID 2D</b> ${cols}×${rows}`;
      $("ov-stat").innerHTML = `HOLES <b>${holes}</b> · PACK <b>${eff.toFixed(0)}%</b>`;
      kv.innerHTML =
        `<span class="k">Tracks (Cols × Rows)</span><span class="v cyan">${cols} × ${rows}</span>` +
        `<span class="k">Empty Holes</span><span class="v ${holes === 0 ? "mint" : "orange"}">${holes}</span>` +
        `<span class="k">Pack Efficiency</span><span class="v mint">${eff.toFixed(1)}%</span>` +
        `<span class="k">Free Space</span><span class="v">${freePx.toFixed(1)} px</span>` +
        `<span class="k">Solved Height</span><span class="v violet">${Math.round(totalH)} px</span>` +
        `<span class="k">Flow / Dir</span><span class="v">${state.gridDense ? "dense" : "sparse"} / ${state.gridRtl ? "rtl" : "ltr"}</span>`;
      meter.style.width = Math.min(100, eff).toFixed(1) + "%";
    }
  }

  function frame(ts) {
    if (!state.lastTs) state.lastTs = ts;
    const rawDt = (ts - state.lastTs) / 1000;
    state.lastTs = ts;
    const dt = Math.min(0.04, Math.max(0.004, rawDt));
    if (rawDt > 0.001) {
      state.fpsSmooth = state.fpsSmooth * 0.9 + (1 / rawDt) * 0.1;
    }

    if (state.mode !== 2) {
      state.wasm.step_studio(dt);
    } else if (state.gridDirty) {
      state.wasm.step_studio(dt);
    }

    if (state.mode === 1 && state.autoSpin) {
      state.yaw += dt * 0.55;
    }

    const tel = f32(state.wasm.get_tel_ptr(), 20);
    if (state.mode === 0) {
      drawRaster(state.wasm.get_fluid_rgba_ptr(), state.fluidN, state.fluidN, fluidImg);
    } else if (state.mode === 1) {
      drawRaster(state.wasm.get_sdf_rgba_ptr(), state.sdfW, state.sdfH, sdfImg);
    } else {
      drawGrid(tel);
    }

    updateTelemetry(tel);
    state.rafId = requestAnimationFrame(frame);
  }

  function pointerPos(ev) {
    const r = stage.getBoundingClientRect();
    return {
      nx: Math.max(0, Math.min(1, (ev.clientX - r.left) / Math.max(1, r.width))),
      ny: Math.max(0, Math.min(1, (ev.clientY - r.top) / Math.max(1, r.height))),
    };
  }

  function bindEvents() {
    window.addEventListener("resize", resizeCanvas);

    document.querySelectorAll(".tab").forEach((btn) => {
      btn.addEventListener("click", () => setMode(Number(btn.dataset.mode)));
    });

    stage.addEventListener("pointerdown", (ev) => {
      const p = pointerPos(ev);
      state.dragging = true;
      state.lastX = p.nx;
      state.lastY = p.ny;
      stage.setPointerCapture(ev.pointerId);
      if (state.mode === 0) {
        state.hueIdx = (state.hueIdx + 1) % 6;
        state.wasm.fluid_splat(p.nx, p.ny, 0, -24, 4.4, state.hueIdx);
      } else if (state.mode === 1) {
        stage.style.cursor = "grabbing";
        state.autoSpin = false;
        $("s-spin").classList.remove("active");
        syncSdf();
      }
    });

    stage.addEventListener("pointermove", (ev) => {
      if (!state.dragging) return;
      const p = pointerPos(ev);
      const dx = p.nx - state.lastX;
      const dy = p.ny - state.lastY;
      state.lastX = p.nx;
      state.lastY = p.ny;
      if (state.mode === 0) {
        state.wasm.fluid_splat(
          p.nx,
          p.ny,
          dx * 900,
          dy * 900,
          4.2,
          state.hueIdx
        );
      } else if (state.mode === 1) {
        state.yaw += dx * 4.2;
        state.pitch = Math.max(-1.12, Math.min(1.12, state.pitch + dy * 3.0));
        syncSdf();
      }
    });

    const endDrag = () => {
      state.dragging = false;
      if (state.mode === 1) stage.style.cursor = "grab";
    };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);

    stage.addEventListener("wheel", (ev) => {
      if (state.mode !== 1) return;
      ev.preventDefault();
      state.zoom = Math.max(2.1, Math.min(5.2, state.zoom + ev.deltaY * 0.002));
      $("s-zoom").value = state.zoom.toFixed(2);
      $("s-zoom-val").textContent = state.zoom.toFixed(2);
      syncSdf();
    }, { passive: false });

    // Mode 0 controls
    $("f-vort").addEventListener("input", (e) => {
      state.vorticity = Number(e.target.value);
      $("f-vort-val").textContent = state.vorticity;
      syncFluid();
    });
    $("f-visc").addEventListener("input", (e) => {
      state.viscosity = Number(e.target.value);
      $("f-visc-val").textContent = state.viscosity.toFixed(5);
      syncFluid();
    });
    $("f-swirl").addEventListener("click", (e) => {
      state.autoSwirl = !state.autoSwirl;
      e.target.classList.toggle("active", state.autoSwirl);
      syncFluid();
    });
    $("f-burst").addEventListener("click", () => state.wasm.fluid_burst());
    $("f-reset").addEventListener("click", () => state.wasm.reset_fluid());

    // Mode 1 controls
    $("s-blend").addEventListener("input", (e) => {
      state.blend = Number(e.target.value);
      $("s-blend-val").textContent = state.blend.toFixed(2);
      syncSdf();
    });
    $("s-twist").addEventListener("input", (e) => {
      state.twist = Number(e.target.value);
      $("s-twist-val").textContent = state.twist.toFixed(2);
      syncSdf();
    });
    $("s-zoom").addEventListener("input", (e) => {
      state.zoom = Number(e.target.value);
      $("s-zoom-val").textContent = state.zoom.toFixed(2);
      syncSdf();
    });
    $("s-spin").addEventListener("click", (e) => {
      state.autoSpin = !state.autoSpin;
      e.target.classList.toggle("active", state.autoSpin);
      syncSdf();
    });
    $("s-reset").addEventListener("click", () => {
      state.yaw = 0.62;
      state.pitch = 0.34;
      state.zoom = 2.75;
      state.blend = 0.38;
      state.twist = 0.68;
      state.autoSpin = true;
      $("s-blend").value = "0.38";
      $("s-blend-val").textContent = "0.38";
      $("s-twist").value = "0.68";
      $("s-twist-val").textContent = "0.68";
      $("s-zoom").value = "2.75";
      $("s-zoom-val").textContent = "2.75";
      $("s-spin").classList.add("active");
      syncSdf();
    });

    // Mode 2 controls
    $("g-width").addEventListener("input", (e) => {
      state.gridW = Number(e.target.value);
      $("g-width-val").textContent = state.gridW + "px";
      syncGrid();
    });
    $("g-gap").addEventListener("input", (e) => {
      state.gridGap = Number(e.target.value);
      $("g-gap-val").textContent = state.gridGap + "px";
      syncGrid();
    });
    $("g-preset").addEventListener("change", (e) => {
      state.gridPreset = Number(e.target.value);
      syncGrid();
    });
    $("g-dense").addEventListener("click", (e) => {
      state.gridDense = !state.gridDense;
      e.target.classList.toggle("active", state.gridDense);
      syncGrid();
    });
    $("g-rtl").addEventListener("click", (e) => {
      state.gridRtl = !state.gridRtl;
      e.target.classList.toggle("active", state.gridRtl);
      syncGrid();
    });
  }

  async function boot() {
    try {
      const resp = await fetch("fluid_sdf_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status} loading fluid_sdf_studio.wasm`);
      const buf = await resp.arrayBuffer();
      const mod = await WebAssembly.compile(buf);
      const imports = WebAssembly.Module.imports(mod);
      const exports = WebAssembly.Module.exports(mod);
      const inst = await WebAssembly.instantiate(mod, {});

      state.wasm = inst.exports;
      state.mem = inst.exports.memory;
      state.bytes = buf.byteLength;
      state.imports = imports.length;
      state.exports = exports.length;

      state.wasm.init_studio(42);
      state.fluidN = state.wasm.get_fluid_n();
      state.sdfW = state.wasm.get_sdf_w();
      state.sdfH = state.wasm.get_sdf_h();
      fluidImg = offCtx.createImageData(state.fluidN, state.fluidN);
      sdfImg = offCtx.createImageData(state.sdfW, state.sdfH);

      syncFluid();
      syncSdf();
      syncGrid();

      const kb = (state.bytes / 1024).toFixed(1) + " KB";
      $("b-imports").textContent = String(state.imports);
      $("b-bytes").textContent = kb;
      $("b-exports").textContent = String(state.exports);
      $("t-imports").textContent = String(state.imports);
      $("t-bytes").textContent = `${state.bytes.toLocaleString()} B (${kb})`;
      $("t-exports").textContent = String(state.exports);

      resizeCanvas();
      bindEvents();
      setMode(0);
      state.rafId = requestAnimationFrame(frame);
    } catch (err) {
      showError("Failed to boot Blood WASM studio: " + (err && err.message ? err.message : String(err)));
    }
  }

  const FLUID_MODES = ["fluid", "sdf", "grid"];
  function bmSnapshot() {
    const controls = Array.from(document.querySelectorAll("button, input, select")).map((el, i) => ({
      ref: `@e${i + 1}`,
      id: el.id || null,
      tag: el.tagName.toLowerCase(),
      label: (el.textContent || el.getAttribute("aria-label") || el.id || "").trim().slice(0, 32),
      value: el.tagName === "INPUT" || el.tagName === "SELECT" ? el.value : (el.classList.contains("active") ? 1 : 0),
      active: el.classList.contains("active"),
    }));
    return {
      version: "1.0",
      app: "fluid_sdf_studio",
      mode: state.mode,
      route: FLUID_MODES[state.mode] || String(state.mode),
      wasmLoaded: Boolean(state.wasm),
      telemetry: {
        mode: ($("ov-mode") && $("ov-mode").textContent) || "",
        stat: ($("ov-stat") && $("ov-stat").textContent) || "",
        frame: ($("tel-frame") && $("tel-frame").textContent) || "",
      },
      controls,
    };
  }
  function bmResolve(sel) {
    if (!sel) return null;
    const s = String(sel).trim();
    const em = s.match(/^@?e(\d+)$/i);
    if (em) return document.querySelectorAll("button, input, select")[Number(em[1]) - 1] || null;
    return document.querySelector(s) || document.getElementById(s.replace(/^#/, ""));
  }
  window.__bloodmagic = {
    version: "1.0",
    app: "fluid_sdf_studio",
    snapshot: bmSnapshot,
    compact() {
      const s = bmSnapshot();
      return [`APP ${s.app} route=${s.route} frame=${s.telemetry.frame}`, ...s.controls.slice(0, 24).map((c) => `${c.ref} ${c.tag} "${c.label}" val=${c.value}${c.active ? " [ON]" : ""}`)].join("\n");
    },
    click(sel) {
      const el = bmResolve(sel);
      if (!el) return { ok: false, status: "ERR_NOT_FOUND" };
      el.click();
      return { ok: true, status: "OK", route: FLUID_MODES[state.mode] || String(state.mode) };
    },
    setValue(sel, val) {
      const el = bmResolve(sel);
      if (!el) return { ok: false, status: "ERR_NOT_FOUND" };
      el.value = String(val);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return { ok: true, status: "OK", value: el.value };
    },
    navigate(mode) {
      const idx = typeof mode === "number" ? mode : FLUID_MODES.indexOf(String(mode || "").toLowerCase());
      const btn = document.querySelector(`.tab[data-mode="${idx >= 0 ? idx : mode}"]`);
      if (!btn) return { ok: false, status: "ERR_BAD_ROUTE" };
      btn.click();
      return { ok: true, status: "OK", mode: state.mode, route: FLUID_MODES[state.mode] };
    },
    assertState(sel, expected) {
      if (sel === "route" || sel === "mode") {
        const ok = String(state.mode) === String(expected) || FLUID_MODES[state.mode] === String(expected).toLowerCase();
        return { ok, actual: FLUID_MODES[state.mode], expected };
      }
      const el = bmResolve(sel);
      if (!el) return { ok: false, status: "ERR_NOT_FOUND" };
      const actual = el.tagName === "INPUT" || el.tagName === "SELECT" ? el.value : (el.classList.contains("active") ? 1 : 0);
      return { ok: String(actual) === String(expected), actual, expected };
    },
    mcpTools() {
      return { app: "fluid_sdf_studio", tools: ["snapshot", "click", "setValue", "navigate", "assertState"] };
    },
  };

  boot();
})();
