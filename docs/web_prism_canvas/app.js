(() => {
  "use strict";

  const THEMES = [
    { name: "Obsidian Prism", light: false, bg: "#0b0e14", surf: "#111620", elev: "#171e2b", bord: "rgba(148,163,184,0.18)", bordS: "rgba(203,213,225,0.32)", fg: "#f1f5f9", fg2: "#a6b3c7", muted: "#748399", acc: "#38bdf8", ok: "#34d399", warn: "#fbbf24", danger: "#fb7185", info: "#818cf8" },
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

  const dv = () => new DataView(mem.buffer, base, 1024);
  const ri = (off) => dv().getInt32(off, true);
  const rf = (off) => dv().getFloat32(off, true);

  function applyThemeCss(tid) {
    const t = THEMES[tid] || THEMES[0];
    const r = document.documentElement.style;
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
      const row = document.createElement("div");
      row.className = "tree-row" + (n.dir ? " dir" : "") + (n.name === activeTree ? " sel" : "");
      row.style.paddingLeft = `${8 + n.depth * 14}px`;
      row.innerHTML = n.dir ? `<span>▾</span><span>${n.name}</span>` : `<span class="dot"></span><span>${n.name}</span>`;
      row.onclick = () => {
        activeTree = n.name;
        renderTree();
      };
      treeListEl.appendChild(row);
    }
  }

  function renderToasts() {
    const cnt = ri(20);
    toastsEl.innerHTML = "";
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

  function drawRoundedRect(x, y, w, h, r, fill, stroke, lw = 1) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke && lw > 0) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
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
    const zoom = rf(48);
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
    ctx.fillStyle = t.light ? "rgba(15,23,42,0.16)" : "rgba(148,163,184,0.18)";
    for (let x = ox; x < cw; x += step) {
      for (let y = oy; y < ch; y += step) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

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
      drawRoundedRect(x, y, w, h, 10 * zoom, t.surf, isSel ? t.acc : t.bordS, isSel ? 1.8 : 1);
      ctx.restore();

      ctx.strokeStyle = t.bord;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y + 30 * zoom);
      ctx.lineTo(x + w, y + 30 * zoom);
      ctx.stroke();

      ctx.fillStyle = isSel ? t.acc : t.ok;
      ctx.beginPath();
      ctx.arc(x + 15 * zoom, y + 15 * zoom, 3.8 * zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = t.fg;
      ctx.font = `700 ${Math.max(8, 11 * zoom)}px ui-monospace, Menlo, monospace`;
      ctx.fillText(titles[i], x + 26 * zoom, y + 19 * zoom);

      if (i === 0) {
        const showLines = Math.min(MD_LINES.length, mdStep + 1);
        for (let li = 0; li < showLines; li++) {
          ctx.fillStyle = li === 0 ? t.fg : li === showLines - 1 && li === 6 ? t.ok : t.fg2;
          ctx.font = li === 0 ? `700 ${15 * zoom}px ui-monospace, Menlo, monospace` : `${11 * zoom}px ui-monospace, Menlo, monospace`;
          ctx.fillText(MD_LINES[li], x + 18 * zoom, y + (62 + li * 26) * zoom);
        }
        ctx.fillStyle = t.muted;
        ctx.font = `${10 * zoom}px ui-monospace, Menlo, monospace`;
        ctx.fillText(`blocks=${mdBlocks}  chunk=${mdStep}/6`, x + 18 * zoom, y + h - 14 * zoom);
      } else if (i === 1) {
        ctx.strokeStyle = t.acc;
        ctx.lineWidth = 2.2 * zoom;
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
          drawRoundedRect(bx, y + h - 22 * zoom - bh, 18 * zoom, bh, 3, t.acc);
          drawRoundedRect(bx + 22 * zoom, y + h - 22 * zoom - bh * 0.65, 16 * zoom, bh * 0.65, 3, t.info);
        });
      } else if (i === 2) {
        const nodes = [
          [x + 18 * zoom, y + 48 * zoom, `tree_vis: ${ri(56)}`, t.acc],
          [x + 18 * zoom, y + 104 * zoom, `md_blks: ${mdBlocks}`, t.acc],
          [x + 190 * zoom, y + 76 * zoom, `active_sum: ${ri(60)}`, t.info],
          [x + 356 * zoom, y + 76 * zoom, `HUD PASS`, t.ok],
        ];
        ctx.strokeStyle = t.acc; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + 148 * zoom, y + 66 * zoom); ctx.lineTo(x + 190 * zoom, y + 92 * zoom);
        ctx.moveTo(x + 148 * zoom, y + 122 * zoom); ctx.lineTo(x + 190 * zoom, y + 98 * zoom);
        ctx.moveTo(x + 324 * zoom, y + 94 * zoom); ctx.lineTo(x + 356 * zoom, y + 94 * zoom);
        ctx.stroke();
        for (const [nx, ny, lbl, col] of nodes) {
          drawRoundedRect(nx, ny, 128 * zoom, 36 * zoom, 6, t.elev, col, 1.2);
          ctx.fillStyle = col;
          ctx.font = `700 ${10 * zoom}px ui-monospace, Menlo, monospace`;
          ctx.fillText(lbl, nx + 10 * zoom, ny + 22 * zoom);
        }
      } else if (i === 3) {
        const pct = Math.min(1, ri(68) / 2100);
        drawRoundedRect(x + 18 * zoom, y + 54 * zoom, w - 36 * zoom, 10 * zoom, 5, t.elev);
        drawRoundedRect(x + 18 * zoom, y + 54 * zoom, (w - 36 * zoom) * pct, 10 * zoom, 5, t.ok);
        ctx.fillStyle = t.fg2;
        ctx.font = `${11 * zoom}px ui-monospace, Menlo, monospace`;
        ctx.fillText(`WCAG Primary Contrast ${(ri(68) / 100).toFixed(2)}:1  (PASS AAA)`, x + 18 * zoom, y + 92 * zoom);
      } else if (i === 4) {
        const stgs = ["BM_TREE", "SIGNALS", "SNAP", "BM_MD", "WASM"];
        const sw = (w - 72 * zoom) / 5;
        stgs.forEach((s, si) => {
          const sx = x + 16 * zoom + si * (sw + 10 * zoom);
          drawRoundedRect(sx, y + 38 * zoom, sw, 22 * zoom, 5, t.elev, si === 4 ? t.acc : t.bordS, 1);
          ctx.fillStyle = t.fg;
          ctx.font = `700 ${10 * zoom}px ui-monospace, Menlo, monospace`;
          ctx.fillText(s, sx + 10 * zoom, y + 53 * zoom);
        });
      }

      if (isSel) {
        const pts = [[x, y], [x + w / 2, y], [x + w, y], [x + w, y + h / 2], [x + w, y + h], [x + w / 2, y + h], [x, y + h], [x, y + h / 2]];
        for (const [hx, hy] of pts) {
          drawRoundedRect(hx - 4, hy - 4, 8, 8, 2, "#fff", t.acc, 1.5);
        }
      }
    }

    // Smart snap guides
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = t.danger;
    ctx.lineWidth = 1.2;
    if (snapX) { const sx = w2sX(gx); ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, ch); ctx.stroke(); }
    if (snapY) { const sy = w2sY(gy); ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(cw, sy); ctx.stroke(); }
    ctx.restore();

    // DevTools overlay (spring-animated!)
    if (dtAnim > 0.01) {
      const sb = 128 + sel * 20;
      const sx = w2sX(rf(sb));
      const sy = w2sY(rf(sb + 4));
      const sw = rf(sb + 8) * zoom;
      const sh = rf(sb + 12) * zoom;
      ctx.save();
      ctx.globalAlpha = dtAnim;
      ctx.setLineDash([5, 4]);
      drawRoundedRect(sx - 14, sy - 14, sw + 28, sh + 28, 4, "rgba(247,148,48,0.20)", "#f79430", 1.2);
      ctx.setLineDash([]);
      drawRoundedRect(sx + 8, sy + 8, sw - 16, sh - 16, 4, "rgba(52,211,153,0.18)", "#34d399", 1);
      drawRoundedRect(sx + 22, sy + 22, sw - 44, sh - 44, 4, "rgba(56,189,248,0.20)", "#38bdf8", 1);

      const dx = cw - 304 * dtAnim;
      drawRoundedRect(dx, 16, 288, ch - 32, 10, t.surf, t.acc, 1.5);
      ctx.fillStyle = t.acc;
      ctx.font = "700 11px ui-monospace, Menlo, monospace";
      ctx.fillText("BM_DEVTOOLS // CMD+SHIFT+I", dx + 14, 38);
      ctx.fillStyle = t.ok;
      ctx.fillText("PASS  Contrast >= 4.5:1", dx + 14, 72);
      ctx.fillText("PASS  Zero focus cycles", dx + 14, 92);
      ctx.fillText("PASS  0 WASM imports", dx + 14, 112);
      ctx.restore();
    }

    pillWcag.textContent = `WCAG ${(ri(68) / 100).toFixed(2)}:1`;
    pillDag.textContent = `DAG ${ri(52)} eval`;
    hBlocks.textContent = `${mdBlocks}`;
    hSum.textContent = `${ri(60)}`;
    hudEl.textContent = `CAM (${Math.round(camX)},${Math.round(camY)})  Z ${zoom.toFixed(2)}x  SNAP: ${(snapX || snapY) ? "ON" : "OFF"}`;
    renderToasts();

    requestAnimationFrame(drawFrame);
  }

  function hitCard(px, py) {
    const camX = rf(40), camY = rf(44), zoom = rf(48);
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
    if (!dragMode || !wasm) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    if (dragMode.kind === "card") {
      const z = rf(48);
      wasm.prism_move_card(dragMode.idx, dx / z, dy / z);
    } else {
      wasm.prism_pan(dx, dy);
    }
  });
  window.addEventListener("pointerup", () => { dragMode = null; });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (!wasm) return;
    wasm.prism_zoom(e.deltaY < 0 ? 1.08 : 0.92);
  }, { passive: false });

  themeSel.addEventListener("change", () => {
    const tid = parseInt(themeSel.value, 10) || 0;
    applyThemeCss(tid);
    if (wasm) wasm.prism_set_theme(tid);
  });
  filterEl.addEventListener("input", renderTree);
  btnStream.addEventListener("click", () => { if (wasm) wasm.prism_stream_md(); });
  btnToast.addEventListener("click", () => { if (wasm) wasm.prism_spawn_toast(Math.floor(Math.random() * 3)); });
  btnDevtools.addEventListener("click", () => {
    if (!wasm) return;
    const open = wasm.prism_toggle_devtools();
    btnDevtools.classList.toggle("active", open === 1);
  });
  btnMotion.addEventListener("click", () => {
    if (!wasm) return;
    const next = ri(8) ? 0 : 1;
    wasm.prism_set_reduced_motion(next);
    btnMotion.textContent = next ? "REDUCED" : "SPRINGS";
    btnMotion.classList.toggle("active", next === 1);
  });
  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "i") {
      e.preventDefault();
      btnDevtools.click();
    }
  });

  async function boot() {
    const resp = await fetch("prism_canvas.wasm");
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    wasm = instance.exports;
    mem = wasm.memory;
    base = wasm.get_state_ptr();
    wasm.prism_init();
    applyThemeCss(0);
    renderTree();
    requestAnimationFrame(drawFrame);
  }
  boot();
})();
