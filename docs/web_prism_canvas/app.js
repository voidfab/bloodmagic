(() => {
  "use strict";

  const { palette } = StudioUI;
  const THEMES = [
    {
      name: "Industrial", light: false, bg: palette.bed, surf: palette.face, elev: palette.raised,
      bord: palette.rule, bordS: palette.edge, fg: palette.ink, fg2: palette.secondary,
      muted: palette.muted, acc: palette.signal, ok: palette.ok, warn: palette.warn,
      danger: palette.fault, info: palette.info
    },
    { name: "Paper Daylight", light: true,  bg: "#f5f3ee", surf: "#fffdf8", elev: "#ece8df", bord: "rgba(30,41,59,0.14)",  bordS: "rgba(30,41,59,0.30)",  fg: "#141821", fg2: "#475166", muted: "#6b758a", acc: "#0f62fe", ok: "#0e7a53", warn: "#b45309", danger: "#c81e1e", info: "#4f46e5" },
    { name: "Swiss Editorial", light: true, bg: "#f4f4f1", surf: "#ffffff", elev: "#eaeae4", bord: "rgba(17,17,17,0.14)",  bordS: "rgba(17,17,17,0.36)",  fg: "#111111", fg2: "#3f3f46", muted: "#66666d", acc: "#e11d48", ok: "#047857", warn: "#b45309", danger: "#be123c", info: "#1d4ed8" },
    { name: "High Contrast", light: false,  bg: "#000000", surf: "#0a0d12", elev: "#141a24", bord: "rgba(255,255,255,0.35)", bordS: "rgba(255,255,255,0.75)", fg: "#ffffff", fg2: "#e2e8f0", muted: "#cbd5e1", acc: "#38bdf8", ok: "#4ade80", warn: "#facc15", danger: "#fb7185", info: "#a5b4fc" },
  ];

  const TREE_NODES = [
    { name: "prism-workspace", depth: 0, dir: true },
    { name: "canvas", depth: 1, dir: true },
    { name: "camera_lod.blood", depth: 2, dir: false, sel: true },
    { name: "snap_guides.blood", depth: 2, dir: false },
    { name: "soa_arena.blood", depth: 2, dir: false },
    { name: "docs", depth: 1, dir: true },
    { name: "spec.md", depth: 2, dir: false },
    { name: "md_stream.blood", depth: 2, dir: false },
    { name: "signals", depth: 1, dir: true },
    { name: "dag_engine.blood", depth: 2, dir: false },
    { name: "sig_budget.blood", depth: 2, dir: false },
    { name: "telemetry.blood", depth: 2, dir: false },
    { name: "overlays", depth: 1, dir: true },
    { name: "toast_sheet.blood", depth: 2, dir: false },
    { name: "devtools.blood", depth: 2, dir: false },
    { name: "a11y_audit.blood", depth: 2, dir: false },
    { name: "effects.blood", depth: 2, dir: false },
    { name: "web_prism", depth: 1, dir: true },
    { name: "prism_wasm.blood", depth: 2, dir: false },
    { name: "sig_bridge.js", depth: 2, dir: false },
  ];

  const MD_LINES = [
    "# Prism Spatial Engine",
    "Pure-Blood workspace uniting 10 libraries",
    "over Metal + freestanding WASM.",
    "- Zero-alloc steady-state frame loop",
    "- Smart snap guides & 8-handle select",
    "- Glitch-free bm_signals DAG flush",
    "let out = ren.dispatch(ws) // < 0.5ms GPU",
  ];

  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d");
  const treeListEl = document.getElementById("treeList");
  const treeCountEl = document.getElementById("treeCount");
  const filterEl = document.getElementById("treeFilter");
  const themeSel = document.getElementById("themeSel");
  const pillWcag = document.getElementById("pillWcag");
  const pillDag = document.getElementById("pillDag");
  const btnMotion = document.getElementById("btnMotion");
  const btnStream = document.getElementById("btnStream");
  const btnToast = document.getElementById("btnToast");
  const btnDevtools = document.getElementById("btnDevtools");
  const hudEl = document.getElementById("hud");
  const toastsEl = document.getElementById("toasts");
  const hBlocks = document.getElementById("hBlocks");
  const hSum = document.getElementById("hSum");

  let wasm = null;
  let mem = null;
  let base = 0;
  let activeTree = "camera_lod.blood";
  let dragMode = null;
  let lastX = 0;
  let lastY = 0;
  let lastT = performance.now();
  let reduceMotion = false;
  let contrast = 0;
  const btnTree = document.getElementById("btnTree");
  const outliner = document.getElementById("outliner");

  const dv = () => new DataView(mem.buffer, base, 1024);
  const ri = (off) => dv().getInt32(off, true);
  const rf = (off) => dv().getFloat32(off, true);

  function applyThemeCss(tid) {
    const t = THEMES[tid] || THEMES[0];
    const r = document.documentElement.style;
    r.colorScheme = t.light ? "light" : "dark";
    contrast = StudioUI.contrast(StudioUI.rgb(t.fg), StudioUI.rgb(t.bg));
    pillWcag.textContent = `WCAG ${contrast.toFixed(2)}:1`;
    r.setProperty("--bg", t.bg);
    r.setProperty("--surf", t.surf);
    r.setProperty("--elev", t.elev);
    r.setProperty("--bord", t.bord);
    r.setProperty("--bord-s", t.bordS);
    r.setProperty("--fg", t.fg);
    r.setProperty("--fg2", t.fg2);
    r.setProperty("--muted", t.muted);
    r.setProperty("--acc", t.acc);
    r.setProperty("--ok", t.ok);
    r.setProperty("--warn", t.warn);
    r.setProperty("--danger", t.danger);
    r.setProperty("--info", t.info);
  }

  function renderTree() {
    const q = filterEl.value.trim().toLowerCase();
    const visible = q ? TREE_NODES.filter((n) => n.name.toLowerCase().includes(q) || n.dir && n.depth === 0) : TREE_NODES;
    treeCountEl.textContent = `${visible.length}/${TREE_NODES.length}`;
    if (wasm) wasm.prism_set_tree_visible(visible.length);
    treeListEl.innerHTML = "";
    for (const n of visible) {
      const row = document.createElement("button");
      row.className = "tree-row" + (n.dir ? " dir" : "") + (n.name === activeTree ? " sel" : "");
      row.style.paddingLeft = `${8 + n.depth * 14}px`;
      row.innerHTML = n.dir ? `<span>▾</span><span>${n.name}</span>` : `<span class="dot"></span><span>${n.name}</span>`;
      row.onclick = () => {
        activeTree = n.name;
        renderTree();
        treeListEl.children[visible.indexOf(n)]?.focus({preventScroll: true});
      };
      treeListEl.appendChild(row);
    }
  }

  function renderToasts() {
    const cnt = ri(20);
    if (toastsEl.childElementCount === Math.min(cnt, 4)) {
      const bar = toastsEl.querySelector(".bar > i");
      if (bar) bar.style.width = `${Math.round(rf(260) * 100)}%`;
      return;
    }
    toastsEl.replaceChildren();
    const labels = [
      ["Streaming SPEC.MD", "bm_toast_sheet // progress", ""],
      ["Signals Flushed: 0 allocs", "ReactiveGraph // derived ok", "ok"],
      ["ReducedMotion Snapshot", "bm_anim // instant snap", "warn"],
      ["WASM Engine Ready", "0 imports · linear slab", "ok"],
    ];
    for (let i = 0; i < Math.min(cnt, 4); i++) {
      const tb = 256 + i * 16;
      const prog = rf(tb + 4);
      const [title, sub, cls] = labels[i];
      const div = document.createElement("div");
      div.className = "toast " + cls;
      div.innerHTML = `<b>${title}</b><small>${sub}</small>` + (i === 0 ? `<div class="bar"><i style="width:${Math.round(prog * 100)}%"></i></div>` : "");
      toastsEl.appendChild(div);
    }
  }

  function drawPanel(x, y, w, h, r, fill, stroke, lw = 1) {
    ctx.beginPath();
    StudioUI.panelPath(ctx, x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke && lw > 0) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }

  // The module limits zoom to 0.45–3. Scale its viewport for compact screens.
  let scale = 1;
  function fitCanvas(firstPanel = false) {
    const width = canvas.clientWidth;
    const height = Math.max(1, canvas.clientHeight - 54);
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (let i = 0; i < (firstPanel ? 1 : 5); i++) {
      const cb = 128 + 20 * i;
      const x = rf(cb), y = rf(cb + 4);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + rf(cb + 8));
      bottom = Math.max(bottom, y + rf(cb + 12));
    }
    const desired = Math.max(.05, Math.min(1.15, (width - 46) / (right - left), (height - 46) / (bottom - top)));
    scale = Math.min(1, desired / .45);
    wasm.prism_zoom(desired / (scale * rf(48)));
    const z = rf(48);
    const x = (left + right - width / (z * scale)) / 2;
    const y = firstPanel ? top - 20 / (z * scale) : (top + bottom - height / (z * scale)) / 2;
    wasm.prism_pan((rf(40) - x) * z, (rf(44) - y) * z);
  }

  function zoomAt(factor, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
    if (!wasm) return;
    const before = rf(48);
    wasm.prism_zoom(factor);
    const offset = (rf(48) / before - 1) / scale;
    wasm.prism_pan(x * offset, y * offset);
  }

  function drawFrame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    if (wasm) wasm.prism_step(dt);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(1, Math.floor(rect.width));
    const ch = Math.max(1, Math.floor(rect.height));
    if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
      canvas.width = cw * dpr;
      canvas.height = ch * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const tid = ri(0);
    const t = THEMES[tid] || THEMES[0];
    const camX = rf(40);
    const camY = rf(44);
    const zoom = rf(48) * scale;
    const sel = ri(12);
    const dtAnim = rf(72);
    const mdStep = ri(16);
    const mdBlocks = ri(64);
    const snapX = ri(24);
    const snapY = ri(28);
    const gx = rf(32);
    const gy = rf(36);

    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, cw, ch);

    // Infinite LOD dot grid
    const step = 32 * zoom;
    const ox = ((-camX * zoom) % step + step) % step;
    const oy = ((-camY * zoom) % step + step) % step;
    ctx.fillStyle = t.bordS;
    ctx.globalAlpha = .58;
    for (let x = ox; x < cw; x += step) {
      for (let y = oy; y < ch; y += step) ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
    }
    ctx.globalAlpha = 1;

    // Cards
    const titles = [
      "SPEC.MD // BM_MARKDOWN",
      "TELEMETRY // BM_CHARTS",
      "SIGNAL DAG // BM_SIGNALS",
      "A11Y // BM_A11Y + EFFECTS",
      "FRAME PIPELINE // BM_ANIM",
    ];
    const w2sX = (wx) => (wx - camX) * zoom;
    const w2sY = (wy) => (wy - camY) * zoom;

    for (let i = 0; i < 5; i++) {
      const cb = 128 + i * 20;
      const x = w2sX(rf(cb));
      const y = w2sY(rf(cb + 4));
      const w = rf(cb + 8) * zoom;
      const h = rf(cb + 12) * zoom;
      const isSel = i === sel;

      ctx.save();
      ctx.shadowColor = t.light ? "rgba(0,0,0,0.09)" : "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      drawPanel(x, y, w, h, 10 * zoom, t.surf, isSel ? t.acc : t.bord, isSel ? 1.2 : 1);
      ctx.restore();

      ctx.strokeStyle = t.bord;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y + 30 * zoom);
      ctx.lineTo(x + w, y + 30 * zoom);
      ctx.stroke();

      ctx.fillStyle = isSel ? t.acc : t.bordS;
      ctx.fillRect(x + 12 * zoom, y + 12 * zoom, 6 * zoom, 6 * zoom);
      ctx.fillStyle = t.fg;
      ctx.font = `600 ${14 * zoom}px "IBM Plex Sans Condensed", sans-serif`;
      ctx.fillText(titles[i], x + 26 * zoom, y + 19 * zoom);

      if (i === 0) {
        const showLines = Math.min(MD_LINES.length, mdStep + 1);
        for (let li = 0; li < showLines; li++) {
          ctx.fillStyle = li === 0 ? t.fg : li === showLines - 1 && li === 6 ? t.ok : t.fg2;
          ctx.font = li === 0 ? `600 ${17 * zoom}px "IBM Plex Sans Condensed", sans-serif` : `${11 * zoom}px JetBrains Mono, monospace`;
          ctx.fillText(MD_LINES[li], x + 18 * zoom, y + (62 + li * 26) * zoom);
        }
        ctx.fillStyle = t.muted;
        ctx.font = `${10 * zoom}px JetBrains Mono, monospace`;
        ctx.fillText(`blocks=${mdBlocks}  chunk=${mdStep}/6`, x + 18 * zoom, y + h - 14 * zoom);
      } else if (i === 1) {
        ctx.strokeStyle = t.bord;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let row = 0; row < 4; row++) {
          const sy = y + (48 + row * 25) * zoom;
          ctx.moveTo(x + 18 * zoom, sy);
          ctx.lineTo(x + w - 18 * zoom, sy);
        }
        ctx.stroke();
        ctx.strokeStyle = t.acc;
        ctx.lineWidth = 1.5 * zoom;
        ctx.beginPath();
        for (let s = 0; s < 32; s++) {
          const val = rf(384 + s * 4);
          const sx = x + 18 * zoom + (s / 31) * (w - 36 * zoom);
          const sy = y + 115 * zoom - ((val - 0.9) / 0.8) * 58 * zoom;
          if (s === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        const bars = [0.6, 0.45, 0.9, 0.35, 0.72, 0.55];
        bars.forEach((bv, bi) => {
          const bx = x + 24 * zoom + bi * ((w - 48 * zoom) / 6);
          const bh = bv * 76 * zoom;
          drawPanel(bx, y + h - 22 * zoom - bh, 18 * zoom, bh, 2, bi === 2 ? t.acc : t.fg2);
          drawPanel(bx + 22 * zoom, y + h - 22 * zoom - bh * 0.65, 16 * zoom, bh * 0.65, 2, t.bordS);
        });
      } else if (i === 2) {
        const nodes = [
          [x + 18 * zoom, y + 48 * zoom, `tree_vis: ${ri(56)}`, t.fg2],
          [x + 18 * zoom, y + 104 * zoom, `md_blks: ${mdBlocks}`, t.fg2],
          [x + 190 * zoom, y + 76 * zoom, `active_sum: ${ri(60)}`, t.info],
          [x + 356 * zoom, y + 76 * zoom, `HUD PASS`, t.ok],
        ];
        ctx.strokeStyle = t.bordS; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + 148 * zoom, y + 66 * zoom); ctx.lineTo(x + 190 * zoom, y + 92 * zoom);
        ctx.moveTo(x + 148 * zoom, y + 122 * zoom); ctx.lineTo(x + 190 * zoom, y + 98 * zoom);
        ctx.moveTo(x + 324 * zoom, y + 94 * zoom); ctx.lineTo(x + 356 * zoom, y + 94 * zoom);
        ctx.stroke();
        for (const [nx, ny, lbl, col] of nodes) {
          drawPanel(nx, ny, 128 * zoom, 36 * zoom, 6, t.elev, t.bord, 1);
          ctx.fillStyle = col;
          ctx.font = `700 ${10 * zoom}px JetBrains Mono, monospace`;
          ctx.fillText(lbl, nx + 10 * zoom, ny + 22 * zoom);
        }
      } else if (i === 3) {
        const pct = Math.min(1, contrast / 21);
        drawPanel(x + 18 * zoom, y + 54 * zoom, w - 36 * zoom, 10 * zoom, 5, t.elev);
        drawPanel(x + 18 * zoom, y + 54 * zoom, (w - 36 * zoom) * pct, 10 * zoom, 5, t.ok);
        ctx.fillStyle = t.fg2;
        ctx.font = `${11 * zoom}px JetBrains Mono, monospace`;
        ctx.fillText(`WCAG Primary Contrast ${contrast.toFixed(2)}:1  (${contrast >= 7 ? "AAA" : contrast >= 4.5 ? "AA" : "LOW"})`, x + 18 * zoom, y + 92 * zoom);
      } else if (i === 4) {
        const stgs = ["BM_TREE", "SIGNALS", "SNAP", "BM_MD", "WASM"];
        const sw = (w - 72 * zoom) / 5;
        stgs.forEach((s, si) => {
          const sx = x + 16 * zoom + si * (sw + 10 * zoom);
          drawPanel(sx, y + 38 * zoom, sw, 22 * zoom, 5, t.elev, t.bord, 1);
          ctx.fillStyle = si === 4 ? t.acc : t.fg2;
          ctx.font = `700 ${10 * zoom}px JetBrains Mono, monospace`;
          ctx.fillText(s, sx + 10 * zoom, y + 53 * zoom);
        });
      }

      if (isSel) {
        const pts = [[x, y], [x + w / 2, y], [x + w, y], [x + w, y + h / 2], [x + w, y + h], [x + w / 2, y + h], [x, y + h], [x, y + h / 2]];
        for (const [hx, hy] of pts) {
          drawPanel(hx - 3, hy - 3, 6, 6, 1, t.bg, t.acc, 1);
        }
      }
    }

    // Smart snap guides
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = t.acc;
    ctx.globalAlpha = .48;
    ctx.lineWidth = 1.2;
    if (snapX) { const sx = w2sX(gx); ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, ch); ctx.stroke(); }
    if (snapY) { const sy = w2sY(gy); ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(cw, sy); ctx.stroke(); }
    ctx.restore();
    // Inspector: margin, padding and content.
    // DevTools overlay (spring-animated!)
    if (dtAnim > 0.01) {
      const sb = 128 + sel * 20;
      const sx = w2sX(rf(sb));
      const sy = w2sY(rf(sb + 4));
      const sw = rf(sb + 8) * zoom;
      const sh = rf(sb + 12) * zoom;
      ctx.save();
      ctx.globalAlpha = Math.min(dtAnim, 1);
      ctx.setLineDash([5, 4]);
      drawPanel(sx - 14, sy - 14, sw + 28, sh + 28, 4, t.warn + "26", t.warn, 1.2);
      ctx.setLineDash([]);
      drawPanel(sx + 8, sy + 8, sw - 16, sh - 16, 4, t.ok + "26", t.ok, 1);
      if (sw > 44 && sh > 44) drawPanel(sx + 22, sy + 22, sw - 44, sh - 44, 4, t.info + "26", t.info, 1);

      const dx = cw - 304 * dtAnim;
      drawPanel(dx, 16, 288, ch - 32, 10, t.surf, t.bordS, 1);
      ctx.fillStyle = t.fg;
      ctx.font = '600 15px "IBM Plex Sans Condensed", sans-serif';
      ctx.fillText("BM_DEVTOOLS // CMD+SHIFT+I", dx + 14, 38);
      ctx.fillStyle = t.ok;
      ctx.font = "12px JetBrains Mono, monospace";
      ctx.fillText(`${contrast >= 4.5 ? "PASS" : "FAIL"}  Contrast ${contrast.toFixed(2)}:1`, dx + 14, 72);
      ctx.fillText("PASS  Zero focus cycles", dx + 14, 92);
      ctx.fillText("PASS  0 WASM imports", dx + 14, 112);
      ctx.restore();
    }

    pillDag.textContent = `DAG ${ri(52)} eval`;
    hBlocks.textContent = `${mdBlocks}`;
    hSum.textContent = `${ri(60)}`;
    hudEl.textContent = `CAM (${Math.round(camX)},${Math.round(camY)})  Z ${zoom.toFixed(2)}x  SNAP: ${(snapX || snapY) ? "ON" : "OFF"}`;
    renderToasts();

    requestAnimationFrame(drawFrame);
  }

  function hitCard(px, py) {
    const camX = rf(40), camY = rf(44), zoom = rf(48) * scale;
    const wx = camX + px / zoom;
    const wy = camY + py / zoom;
    for (let i = 4; i >= 0; i--) {
      const cb = 128 + i * 20;
      const x = rf(cb), y = rf(cb + 4), w = rf(cb + 8), h = rf(cb + 12);
      if (wx >= x && wx <= x + w && wy >= y && wy <= y + h) return i;
    }
    return -1;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!wasm || !e.isPrimary) return;
    setTreeOpen(false);
    canvas.setPointerCapture(e.pointerId);
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const hit = hitCard(px, py);
    lastX = e.clientX; lastY = e.clientY;
    if (hit >= 0) {
      wasm.prism_select_card(hit);
      dragMode = { kind: "card", idx: hit };
    } else {
      dragMode = { kind: "pan" };
    }
  });
  window.addEventListener("pointermove", (e) => {
    if (!e.isPrimary || !dragMode || !wasm) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    if (dragMode.kind === "card") {
      const z = rf(48) * scale;
      wasm.prism_move_card(dragMode.idx, dx / z, dy / z);
    } else {
      wasm.prism_pan(dx / scale, dy / scale);
    }
  });
  canvas.addEventListener("lostpointercapture", () => { dragMode = null; });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (!wasm) return;
    zoomAt(e.deltaY < 0 ? 1.08 : 0.92, e.offsetX, e.offsetY);
  }, { passive: false });

  themeSel.addEventListener("change", () => {
    const tid = parseInt(themeSel.value, 10) || 0;
    applyThemeCss(tid);
    if (wasm) wasm.prism_set_theme(tid);
    syncMotion();
  });
  filterEl.addEventListener("input", renderTree);
  btnStream.addEventListener("click", () => { if (wasm) wasm.prism_stream_md(); });
  btnToast.addEventListener("click", () => { if (wasm) wasm.prism_spawn_toast(Math.floor(Math.random() * 3)); });
  btnDevtools.addEventListener("click", () => {
    if (!wasm) return;
    const open = wasm.prism_toggle_devtools();
    btnDevtools.classList.toggle("active", open === 1);
  });
  function syncMotion() {
    const forced = StudioUI.reduced || themeSel.value === "3";
    const reduced = forced || reduceMotion;
    if (wasm) wasm.prism_set_reduced_motion(Number(reduced));
    btnMotion.textContent = reduced ? "Reduced" : "Motion";
    btnMotion.disabled = forced;
    btnMotion.setAttribute("aria-pressed", String(reduced));
    btnMotion.classList.toggle("active", reduced);
  }
  function setTreeOpen(open) {
    outliner.classList.toggle("open", open);
    btnTree.setAttribute("aria-expanded", String(open));
    if (open) filterEl.focus();
  }
  btnTree.onclick = () => setTreeOpen(!outliner.classList.contains("open"));
  btnMotion.onclick = () => { reduceMotion = !reduceMotion; syncMotion(); };
  window.addEventListener("studio-motion", syncMotion);
  document.getElementById("zoomIn").onclick = () => zoomAt(1.25);
  document.getElementById("zoomOut").onclick = () => zoomAt(.8);
  document.getElementById("fit").onclick = () => { if (wasm) fitCanvas(); };
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && outliner.classList.contains("open")) {
      setTreeOpen(false);
      btnTree.focus();
    }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "i") {
      e.preventDefault();
      btnDevtools.click();
    }
  });

  async function boot() {
    await StudioUI.loadFonts();
    const resp = await fetch("prism_canvas.wasm");
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    wasm = instance.exports;
    mem = wasm.memory;
    base = wasm.get_state_ptr();
    wasm.prism_init();
    applyThemeCss(0);
    renderTree();
    syncMotion();
    fitCanvas(canvas.clientWidth < 660);
    requestAnimationFrame(drawFrame);
  }
  boot();
})();
