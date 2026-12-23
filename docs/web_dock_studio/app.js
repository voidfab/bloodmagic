// Dock Studio — Pure Blood WASM Binary Split-Tree Window Manager
// Zero external dependencies, zero CDN links, zero build step.

const TAB_BAR_H = 30;
const ZONE_LABELS = ["", "MERGE TAB", "SPLIT LEFT", "SPLIT RIGHT", "SPLIT TOP", "SPLIT BOTTOM"];

const THEMES = [
  {
    name: "OBSIDIAN IDE",
    isLight: false,
    css: {
      bg: "#090c12", chrome: "#0d121c", chromeHi: "#151e30",
      border: "#1e2a3f", text: "#e8f0fc", dim: "#7c8fa8",
      accent: "#38bdf8", emerald: "#22e695", amber: "#f59e0b"
    },
    bg: "#090c12", paneBg: "#0e131e", paneActive: "#111724",
    tabStrip: "#0a0e16", tabActive: "#151e2f", tabHover: "#121a29",
    border: "#1e2a3f", borderHi: "#38bdf8",
    textHi: "#e8f0fc", textDim: "#8499b8", textMuted: "#516582",
    accent: "#38bdf8", amber: "#f59e0b", emerald: "#22e695", purple: "#a78bfa", rose: "#fb7185",
    gutter: "#0b101a", chrome: "#0d121c"
  },
  {
    name: "PAPER STUDIO",
    isLight: true,
    css: {
      bg: "#d8d2c6", chrome: "#e9e3d7", chromeHi: "#dcd5c7",
      border: "#c6bdae", text: "#192232", dim: "#5d697d",
      accent: "#2563eb", emerald: "#059669", amber: "#d97706"
    },
    bg: "#d8d2c6", paneBg: "#f7f4ed", paneActive: "#fcfaf5",
    tabStrip: "#e5dfd3", tabActive: "#f9f6ef", tabHover: "#eee8dc",
    border: "#c6bdae", borderHi: "#2563eb",
    textHi: "#192232", textDim: "#5d697d", textMuted: "#848d9d",
    accent: "#2563eb", amber: "#d97706", emerald: "#059669", purple: "#7c3aed", rose: "#e11d48",
    gutter: "#f0ebe1", chrome: "#e9e3d7"
  },
  {
    name: "NORD WORKSTATION",
    isLight: false,
    css: {
      bg: "#1d232f", chrome: "#242b39", chromeHi: "#2e3748",
      border: "#3b465b", text: "#eceff4", dim: "#96a5be",
      accent: "#88c0d0", emerald: "#a3be8c", amber: "#ebcb8b"
    },
    bg: "#1d232f", paneBg: "#28303f", paneActive: "#2c3546",
    tabStrip: "#212734", tabActive: "#30394b", tabHover: "#2a3242",
    border: "#3b465b", borderHi: "#88c0d0",
    textHi: "#eceff4", textDim: "#96a5be", textMuted: "#6c7b94",
    accent: "#88c0d0", amber: "#ebcb8b", emerald: "#a3be8c", purple: "#b48ead", rose: "#bf616a",
    gutter: "#232a38", chrome: "#242b39"
  }
];

const decoder = new TextDecoder();
const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");

const btnNewTab = document.getElementById("btnNewTab");
const btnPin = document.getElementById("btnPin");
const btnDirty = document.getElementById("btnDirty");
const btnZoom = document.getElementById("btnZoom");
const btnSave = document.getElementById("btnSave");
const btnLoad = document.getElementById("btnLoad");
const btnReset = document.getElementById("btnReset");
const btnTheme = document.getElementById("btnTheme");
const wasmBadge = document.getElementById("wasmBadge");
const sbLeft = document.getElementById("sbLeft");
const sbRight = document.getElementById("sbRight");

let ex = null;
let mem = null;
let wasmBytesLen = 0;
let lastThemeId = -1;
let lastTs = performance.now();
let fpsSmooth = 60;

function applyThemeVars(themeId) {
  if (themeId === lastThemeId) return;
  lastThemeId = themeId;
  const t = THEMES[themeId % THEMES.length];
  const root = document.documentElement.style;
  root.setProperty("--bg", t.css.bg);
  root.setProperty("--chrome", t.css.chrome);
  root.setProperty("--chrome-hi", t.css.chromeHi);
  root.setProperty("--border", t.css.border);
  root.setProperty("--text", t.css.text);
  root.setProperty("--dim", t.css.dim);
  root.setProperty("--accent", t.css.accent);
  root.setProperty("--emerald", t.css.emerald);
  root.setProperty("--amber", t.css.amber);
  btnTheme.textContent = `[T] ${t.name}`;
}

function readStats() {
  const f = new Float32Array(mem.buffer, ex.get_stats_ptr(), 32);
  return {
    viewW: f[0], viewH: f[1], themeId: Math.round(f[2]),
    leafCount: Math.round(f[3]), splitCount: Math.round(f[4]), tabCount: Math.round(f[5]),
    activeLeaf: Math.round(f[6]), zoomedLeaf: Math.round(f[7]),
    dragActive: Math.round(f[8]) !== 0, dragTabId: Math.round(f[9]),
    dragZone: Math.round(f[10]), dragAlpha: f[11],
    dragPx: f[12], dragPy: f[13], dragTargetLeaf: Math.round(f[14]),
    hoverSplit: Math.round(f[15]), resizeSplit: Math.round(f[16]),
    hoverTab: Math.round(f[17]),
    prevX: f[18], prevY: f[19], prevW: f[20], prevH: f[21],
    presetSaved: Math.round(f[22]) !== 0, timeS: f[23],
    targetX: f[24], targetY: f[25], targetW: f[26], targetH: f[27]
  };
}

function readLeaves(count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const base = ex.get_leaves_ptr() + i * 48;
    const fv = new Float32Array(mem.buffer, base, 12);
    const uv = new Uint32Array(mem.buffer, base, 12);
    out.push({
      x: fv[0], y: fv[1], w: fv[2], h: fv[3],
      nodeIdx: uv[4], tabStart: uv[5], tabCount: uv[6],
      activeLocal: uv[7], activeKind: uv[8], flags: uv[9],
      tabW: fv[10], activeTabId: uv[11]
    });
  }
  return out;
}

function readTabs(count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const base = ex.get_tabs_ptr() + i * 64;
    const fv = new Float32Array(mem.buffer, base, 4);
    const uv = new Uint32Array(mem.buffer, base + 16, 4);
    const titleLen = Math.min(24, uv[3]);
    const title = decoder.decode(new Uint8Array(mem.buffer, base + 32, titleLen));
    out.push({
      x: fv[0], y: fv[1], w: fv[2], h: fv[3],
      id: uv[0], flags: uv[1], kind: uv[2], title
    });
  }
  return out;
}

function readSplits(count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const base = ex.get_splits_ptr() + i * 32;
    const fv = new Float32Array(mem.buffer, base, 8);
    const uv = new Uint32Array(mem.buffer, base + 16, 4);
    out.push({
      x: fv[0], y: fv[1], w: fv[2], h: fv[3],
      nodeIdx: uv[0], axis: uv[1], flags: uv[2], ratio: fv[7]
    });
  }
  return out;
}

function readDragTitle() {
  const base = ex.get_drag_ptr();
  const uv = new Uint32Array(mem.buffer, base, 2);
  const len = Math.min(24, uv[0]);
  const title = decoder.decode(new Uint8Array(mem.buffer, base + 8, len));
  return { title, flags: uv[1] };
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawPaneContent(lf, theme, timeS) {
  const bx = lf.x;
  const by = lf.y + TAB_BAR_H;
  const bw = lf.w;
  const bh = Math.max(1, lf.h - TAB_BAR_H);

  ctx.save();
  ctx.beginPath();
  ctx.rect(bx, by, bw, bh);
  ctx.clip();

  const k = lf.activeKind;
  ctx.font = '11.5px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.textBaseline = "middle";

  if (k === 0) {
    const rows = [
      { d: 0, txt: "WORKSPACE // BM_DOCK", hdr: true },
      { d: 1, txt: "▾ bm_dock/", folder: true },
      { d: 2, txt: "▾ src/", folder: true },
      { d: 3, txt: "dock.blood", mod: "emerald" },
      { d: 3, txt: "msl_dock.blood", mod: "amber" },
      { d: 3, txt: "renderer.blood" },
      { d: 2, txt: "▾ shaders/", folder: true },
      { d: 3, txt: "shader.wgsl", active: true, mod: "amber" },
      { d: 3, txt: "pipeline.bm" },
      { d: 3, txt: "dock_tests.blood", mod: "emerald" },
      { d: 2, txt: "package.blood" },
      { d: 2, txt: "workspace.blood" },
      { d: 2, txt: "dock_studio.wasm", ok: true }
    ];
    rows.forEach((r, i) => {
      const ry = by + 8 + i * 21;
      if (ry > by + bh) return;
      if (r.active) {
        ctx.fillStyle = theme.isLight ? "rgba(37,99,235,0.12)" : "rgba(56,189,248,0.14)";
        ctx.fillRect(bx, ry, bw, 20);
        ctx.fillStyle = theme.accent;
        ctx.fillRect(bx, ry, 2.5, 20);
      } else if (r.hdr) {
        ctx.fillStyle = theme.gutter;
        ctx.fillRect(bx, ry, bw, 20);
      }
      if (r.d >= 2) {
        ctx.fillStyle = theme.border;
        ctx.fillRect(bx + 14, ry, 1, 21);
      }
      ctx.fillStyle = r.hdr ? theme.accent : (r.ok ? theme.emerald : (r.active || r.folder ? theme.textHi : theme.textDim));
      ctx.fillText(r.txt, bx + 10 + r.d * 10, ry + 10);
      if (r.mod) {
        ctx.fillStyle = r.mod === "amber" ? theme.amber : theme.emerald;
        ctx.beginPath();
        ctx.arc(bx + bw - 14, ry + 10, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  } else if (k === 1) {
    ctx.fillStyle = theme.gutter;
    ctx.fillRect(bx, by, 38, bh);
    ctx.fillStyle = theme.border;
    ctx.fillRect(bx + 37, by, 1, bh);

    const lines = [
      { c: theme.textMuted, t: "// bm_dock GPU glass prism shader" },
      { c: theme.purple, t: "@group(0) @binding(0) var<uniform> u: Frame;" },
      { c: theme.accent, t: "struct DockHit { zone: u32, alpha: f32 };" },
      { c: theme.textDim, t: "" },
      { c: theme.amber, t: "@compute @workgroup_size(16, 16, 1)" },
      { c: theme.purple, t: "fn dock_glass_pass(@builtin(global_id) g: vec3u) {" },
      { c: theme.textHi, t: "  let uv = (vec2f(g.xy) + 0.5) / u.viewport;", active: true },
      { c: theme.accent, t: "  let d = sd_rounded_box(uv - u.box_c, u.ext, 8.0);" },
      { c: theme.emerald, t: "  let rim = smoothstep(2.4, 0.0, abs(d)) * u.glow;" },
      { c: theme.textHi, t: "  let fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.0);" },
      { c: theme.amber, t: "  let glass = mix(u.bg_rgb, u.accent_rgb, 0.22);" },
      { c: theme.textHi, t: "  let out_rgb = glass + rim * u.accent_rgb * 0.85;" },
      { c: theme.emerald, t: "  textureStore(stage_out, g.xy, vec4f(out_rgb, 1.0));" },
      { c: theme.purple, t: "}" },
      { c: theme.textMuted, t: "// Pure Blood binary split-tree: 0 heap allocs" }
    ];
    lines.forEach((ln, i) => {
      const ry = by + 10 + i * 19;
      if (ry > by + bh) return;
      if (ln.active) {
        ctx.fillStyle = theme.isLight ? "rgba(37,99,235,0.09)" : "rgba(56,189,248,0.11)";
        ctx.fillRect(bx + 38, ry - 8, bw - 38, 19);
      }
      ctx.fillStyle = ln.active ? theme.accent : theme.textMuted;
      ctx.fillText(String(i + 1).padStart(2, " "), bx + 11, ry + 1);
      ctx.fillStyle = ln.c;
      ctx.fillText(ln.t, bx + 48, ry + 1);
      if (ln.active && Math.sin(timeS * 6.0) > -0.1) {
        const cw = ctx.measureText(ln.t).width;
        ctx.fillStyle = theme.accent;
        ctx.fillRect(bx + 49 + cw, ry - 6, 2, 14);
      }
    });
  } else if (k === 2) {
    const stages = [
      ["01 JFA_SDF_ATLAS", "0.18ms", 0.24, theme.emerald],
      ["02 TREE_SOLVER", "0.04ms", 0.12, theme.emerald],
      ["03 PANE_COMPOSITE", "0.42ms", 0.68, theme.accent],
      ["04 GLASS_DROP_OVL", "0.11ms", 0.30, theme.purple],
      ["05 BLIT_RETINA_2X", "0.09ms", 0.20, theme.emerald],
      ["TOTAL GPU BUDGET", "0.84ms", 0.45, theme.accent]
    ];
    stages.forEach(([name, ms, pct, col], i) => {
      const ry = by + 12 + i * 32;
      if (ry > by + bh) return;
      roundRect(bx + 12, ry, bw - 24, 24, 4);
      ctx.fillStyle = theme.gutter;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.stroke();
      ctx.fillStyle = i === 5 ? theme.accent : theme.textHi;
      ctx.fillText(`${name}  ${ms}`, bx + 20, ry + 12);
      const barX = bx + Math.max(185, bw * 0.54);
      const barW = Math.max(20, bx + bw - barX - 22);
      ctx.fillStyle = theme.border;
      ctx.fillRect(barX, ry + 8, barW, 8);
      ctx.fillStyle = col;
      ctx.fillRect(barX, ry + 8, barW * pct, 8);
    });
  } else if (k === 3) {
    const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
    grad.addColorStop(0, "#090f1d");
    grad.addColorStop(1, "#132038");
    ctx.fillStyle = grad;
    ctx.fillRect(bx, by, bw, bh);

    const cx = bx + bw * 0.5;
    const cy = by + bh * 0.5;
    const rad = Math.min(bw, bh) * 0.26;

    ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
    ctx.lineWidth = 1;
    for (let i = -6; i <= 6; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 16, cy + bh * 0.14);
      ctx.lineTo(cx + i * 74, by + bh);
      ctx.stroke();
    }
    for (let r = 0; r < 5; r++) {
      const t = ((r + (timeS * 0.5) % 1) / 5);
      const gy = cy + bh * 0.14 + t * t * bh * 0.36;
      ctx.beginPath();
      ctx.moveTo(bx, gy);
      ctx.lineTo(bx + bw, gy);
      ctx.stroke();
    }

    const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad * 2.1);
    aura.addColorStop(0, "rgba(56, 189, 248, 0.32)");
    aura.addColorStop(0.5, "rgba(167, 139, 250, 0.14)");
    aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = aura;
    ctx.fillRect(bx, by, bw, bh);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rad * 1.42, rad * 0.52, Math.sin(timeS * 0.5) * 0.2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(timeS * 0.8);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const cg = ctx.createLinearGradient(-rad, -rad, rad, rad);
    cg.addColorStop(0, "#38bdf8");
    cg.addColorStop(0.5, "#a78bfa");
    cg.addColorStop(1, "#22e695");
    ctx.fillStyle = cg;
    ctx.globalAlpha = 0.78;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#e8f4ff";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "rgba(230,242,255,0.85)";
    ctx.fillText("3D VIEWPORT // LIVE WASM", bx + 10, by + 15);
    ctx.fillText("60 FPS · ZERO ALLOCS", bx + 10, by + bh - 14);
  } else if (k === 4) {
    const items = [
      { hdr: true, lbl: "DOCKING ENGINE" },
      { lbl: "MIN PANE   140", val: 0.52, col: theme.accent },
      { lbl: "SPRING K    18", val: 0.74, col: theme.accent },
      { lbl: "AUTO PRUNE  ON", val: 0.92, col: theme.emerald },
      { lbl: "ZERO ALLOC  ON", val: 0.96, col: theme.emerald },
      { hdr: true, lbl: "GLASS & OPTICS" },
      { lbl: "BLUR RAD  12.4", val: 0.64, col: theme.purple },
      { lbl: "SPECULAR  0.82", val: 0.82, col: theme.accent },
      { lbl: "EDGE ZONE  27%", val: 0.42, col: theme.amber }
    ];
    items.forEach((it, i) => {
      const ry = by + 8 + i * 26;
      if (ry > by + bh) return;
      if (it.hdr) {
        ctx.fillStyle = theme.gutter;
        ctx.fillRect(bx, ry, bw, 22);
        ctx.fillStyle = theme.accent;
        ctx.fillText(it.lbl, bx + 12, ry + 11);
      } else {
        ctx.fillStyle = theme.textDim;
        ctx.fillText(it.lbl, bx + 12, ry + 11);
        const sx = bx + Math.max(118, bw * 0.48);
        const sw = Math.max(24, bx + bw - sx - 14);
        roundRect(sx, ry + 7, sw, 8, 4);
        ctx.fillStyle = theme.border;
        ctx.fill();
        roundRect(sx, ry + 7, sw * it.val, 8, 4);
        ctx.fillStyle = it.col;
        ctx.fill();
        ctx.fillStyle = theme.textHi;
        ctx.beginPath();
        ctx.arc(sx + sw * it.val, ry + 11, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  } else if (k === 5) {
    const logs = [
      ["[OK]  ", theme.emerald, "bm_dock: binary split-tree solved (min_pane=140px)"],
      ["[WASM]", theme.accent, `dock_studio.wasm: ${(wasmBytesLen / 1024).toFixed(1)} KB · 0 imports · 0 traps`],
      ["[DOCK]", theme.purple, "5-zone magnetic docking compass active"],
      ["[INFO]", theme.emerald, "empty-leaf auto-prune & preset snapshot ready"],
      ["[WARN]", theme.amber, "shader.wgsl has unsaved edits (dirty dot)"],
      ["> ", theme.accent, "dock-studio --wasm --60fps"]
    ];
    logs.forEach(([tag, tc, msg], i) => {
      const ry = by + 16 + i * 20;
      if (ry > by + bh) return;
      ctx.fillStyle = tc;
      ctx.fillText(tag, bx + 10, ry);
      ctx.fillStyle = i === 5 ? theme.textHi : theme.textDim;
      ctx.fillText(msg, bx + 10 + ctx.measureText(tag).width + 4, ry);
    });
  } else {
    ctx.fillStyle = theme.textHi;
    ctx.fillText(`FRAME BUDGET  ${(1000 / Math.max(fpsSmooth, 1)).toFixed(1)}ms  |  0 WASM ALLOCS`, bx + 12, by + 16);
    const cx = bx + 12, cy = by + 30, cw = Math.max(30, bw - 24), ch = Math.max(24, bh - 42);
    ctx.fillStyle = theme.gutter;
    ctx.fillRect(cx, cy, cw, ch);
    ctx.strokeStyle = theme.emerald;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, cy + ch * 0.18);
    ctx.lineTo(cx + cw, cy + ch * 0.18);
    ctx.stroke();
    ctx.setLineDash([]);

    const nbars = 32;
    const step = cw / nbars;
    for (let i = 0; i < nbars; i++) {
      const ph = i * 0.42 + timeS * 2.4;
      const tot = (0.28 + 0.16 * Math.sin(ph) + 0.09 * Math.cos(ph * 2.3 + 0.7)) * ch;
      const h1 = tot * 0.55;
      const h2 = tot * 0.27;
      const h3 = tot * 0.18;
      const x = cx + i * step + step * 0.14;
      const w = Math.max(2, step * 0.72);
      ctx.fillStyle = theme.accent;
      ctx.fillRect(x, cy + ch - h1, w, h1);
      ctx.fillStyle = theme.purple;
      ctx.fillRect(x, cy + ch - h1 - h2, w, h2);
      ctx.fillStyle = theme.emerald;
      ctx.fillRect(x, cy + ch - h1 - h2 - h3, w, h3);
    }
  }
  ctx.restore();
}

function render(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
  lastTs = now;
  fpsSmooth = fpsSmooth * 0.92 + (1 / dt) * 0.08;

  ex.step_dock(dt);
  const st = readStats();
  applyThemeVars(st.themeId);
  const theme = THEMES[st.themeId % THEMES.length];

  const dpr = window.devicePixelRatio || 1;
  const cw = window.innerWidth;
  const ch = window.innerHeight;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ex.set_viewport(cw, ch);
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, cw, ch);

  const leaves = readLeaves(st.leafCount);
  const tabs = readTabs(st.tabCount);
  const splits = readSplits(st.splitCount);

  if (st.resizeSplit >= 0 || st.hoverSplit >= 0) {
    const sp = splits.find(s => s.nodeIdx === (st.resizeSplit >= 0 ? st.resizeSplit : st.hoverSplit));
    canvas.style.cursor = sp && sp.axis === 1 ? "row-resize" : "col-resize";
  } else if (st.dragActive) {
    canvas.style.cursor = "grabbing";
  } else {
    canvas.style.cursor = "default";
  }

  for (const lf of leaves) {
    const isActLeaf = (lf.flags & 1) !== 0;
    const isZoomed = (lf.flags & 2) !== 0;

    ctx.fillStyle = isActLeaf ? theme.paneActive : theme.paneBg;
    ctx.fillRect(lf.x, lf.y, lf.w, lf.h);

    ctx.fillStyle = theme.tabStrip;
    ctx.fillRect(lf.x, lf.y, lf.w, TAB_BAR_H);
    ctx.fillStyle = theme.border;
    ctx.fillRect(lf.x, lf.y + TAB_BAR_H - 1, lf.w, 1);

    for (let ti = lf.tabStart; ti < lf.tabStart + lf.tabCount && ti < tabs.length; ti++) {
      const tb = tabs[ti];
      const tAct = (tb.flags & 1) !== 0;
      const tPin = (tb.flags & 2) !== 0;
      const tMod = (tb.flags & 4) !== 0;
      const tHov = (tb.flags & 8) !== 0;
      const tDrg = (tb.flags & 16) !== 0;

      if (tAct) {
        ctx.fillStyle = theme.tabActive;
        ctx.fillRect(tb.x, tb.y, tb.w, tb.h);
        ctx.fillStyle = isActLeaf ? theme.accent : theme.border;
        ctx.fillRect(tb.x, tb.y, tb.w, 2.5);
      } else if (tHov) {
        ctx.fillStyle = theme.tabHover;
        ctx.fillRect(tb.x, tb.y, tb.w, tb.h);
      }
      if (tDrg) {
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(tb.x, tb.y, tb.w, tb.h);
      }
      ctx.fillStyle = theme.border;
      ctx.fillRect(tb.x + tb.w - 1, tb.y + 3, 1, tb.h - 6);

      const dx = tb.x + 11;
      const dy = tb.y + tb.h * 0.5;
      if (tPin) {
        ctx.fillStyle = theme.accent;
        ctx.beginPath();
        ctx.moveTo(dx, dy - 4); ctx.lineTo(dx + 4, dy);
        ctx.lineTo(dx, dy + 4); ctx.lineTo(dx - 4, dy);
        ctx.closePath(); ctx.fill();
      } else if (tMod) {
        ctx.fillStyle = theme.amber;
        ctx.beginPath();
        ctx.arc(dx, dy, 3.3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = theme.textMuted;
        ctx.beginPath();
        ctx.arc(dx, dy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(tb.x + 18, tb.y, Math.max(10, tb.w - (tPin ? 24 : 38)), tb.h);
      ctx.clip();
      ctx.font = (tAct ? "600 " : "500 ") + '11px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = tDrg ? theme.textMuted : (tAct ? theme.textHi : theme.textDim);
      ctx.textBaseline = "middle";
      ctx.fillText(tb.title, tb.x + 20, dy + 0.5);
      ctx.restore();

      if (!tPin && tb.w > 72) {
        const cx = tb.x + tb.w - 11;
        ctx.strokeStyle = (tAct || tHov) ? theme.textDim : theme.textMuted;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(cx - 3, dy - 3); ctx.lineTo(cx + 3, dy + 3);
        ctx.moveTo(cx - 3, dy + 3); ctx.lineTo(cx + 3, dy - 3);
        ctx.stroke();
      }
    }

    const zx = lf.x + lf.w - 16;
    const zy = lf.y + TAB_BAR_H * 0.5;
    ctx.strokeStyle = isZoomed ? theme.accent : theme.textDim;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(zx - 5, zy - 4.5, 10, 9);
    if (isZoomed) {
      ctx.fillStyle = theme.accent;
      ctx.fillRect(zx - 2.5, zy - 2, 5, 4);
      ctx.font = '600 10.5px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.textBaseline = "middle";
      ctx.fillText("MAXIMIZED · [Z]", lf.x + lf.w - 135, zy);
    }

    drawPaneContent(lf, theme, st.timeS);

    ctx.strokeStyle = (isActLeaf || isZoomed) ? theme.borderHi : theme.border;
    ctx.lineWidth = (isActLeaf || isZoomed) ? 1.2 : 1;
    ctx.strokeRect(lf.x + 0.5, lf.y + 0.5, lf.w - 1, lf.h - 1);
  }

  for (const sp of splits) {
    const isHov = (sp.flags & 1) !== 0;
    const isRes = (sp.flags & 2) !== 0;
    ctx.fillStyle = isRes ? theme.accent : (isHov ? "rgba(56,189,248,0.35)" : theme.bg);
    ctx.fillRect(sp.x, sp.y, sp.w, sp.h);
    const gx = sp.x + sp.w * 0.5;
    const gy = sp.y + sp.h * 0.5;
    ctx.fillStyle = (isRes || isHov) ? theme.accent : theme.border;
    if (sp.axis === 0) {
      roundRect(gx - 1.5, gy - 18, 3, 36, 1.5);
    } else {
      roundRect(gx - 18, gy - 1.5, 36, 3, 1.5);
    }
    ctx.fill();
  }

  if (st.dragActive) {
    if (st.dragZone !== 0 && st.prevW > 4 && st.prevH > 4 && st.dragAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = st.dragAlpha;
      roundRect(st.prevX, st.prevY, st.prevW, st.prevH, 8);
      ctx.fillStyle = theme.isLight ? "rgba(37, 99, 235, 0.18)" : "rgba(56, 189, 248, 0.20)";
      ctx.fill();
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2;
      ctx.stroke();

      const bx = st.prevX + st.prevW * 0.5;
      const by = st.prevY + 22;
      roundRect(bx - 56, by - 11, 112, 22, 6);
      ctx.fillStyle = theme.chrome;
      ctx.fill();
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = theme.accent;
      ctx.font = '700 10.5px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(ZONE_LABELS[st.dragZone] || "", bx, by + 0.5);
      ctx.textAlign = "left";
      ctx.restore();
    }

    if (st.targetW > 96 && st.targetH > 96) {
      const ccx = st.targetX + st.targetW * 0.5;
      const ccy = st.targetY + TAB_BAR_H + (st.targetH - TAB_BAR_H) * 0.5;
      const pods = [
        [0, 0, 1], [-34, 0, 2], [34, 0, 3], [0, -34, 4], [0, 34, 5]
      ];
      for (const [ox, oy, z] of pods) {
        const act = st.dragZone === z;
        roundRect(ccx + ox - 13, ccy + oy - 13, 26, 26, 5);
        ctx.fillStyle = act ? theme.accent : theme.chrome;
        ctx.globalAlpha = act ? 0.95 : 0.85;
        ctx.fill();
        ctx.strokeStyle = act ? "#ffffff" : theme.accent;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = act ? theme.bg : theme.accent;
        if (z === 1) ctx.fillRect(ccx + ox - 5, ccy + oy - 5, 10, 10);
        else if (z === 2) ctx.fillRect(ccx + ox - 7, ccy + oy - 6, 5, 12);
        else if (z === 3) ctx.fillRect(ccx + ox + 2, ccy + oy - 6, 5, 12);
        else if (z === 4) ctx.fillRect(ccx + ox - 6, ccy + oy - 7, 12, 5);
        else ctx.fillRect(ccx + ox - 6, ccy + oy + 2, 12, 5);
      }
      ctx.globalAlpha = 1;
    }

    const dg = readDragTitle();
    const gw = 152, gh = 30;
    const gx = st.dragPx - gw * 0.5;
    const gy = st.dragPy - gh * 0.5;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    roundRect(gx, gy, gw, gh, 6);
    ctx.fillStyle = theme.tabActive;
    ctx.fill();
    ctx.restore();
    roundRect(gx, gy, gw, gh, 6);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = (dg.flags & 4) ? theme.amber : theme.accent;
    ctx.beginPath();
    ctx.arc(gx + 14, gy + gh * 0.5, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.textHi;
    ctx.font = '600 11px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textBaseline = "middle";
    ctx.fillText(dg.title, gx + 25, gy + gh * 0.5 + 0.5);
  }

  btnZoom.classList.toggle("active", st.zoomedLeaf >= 0);
  btnZoom.textContent = st.zoomedLeaf >= 0 ? "[Z] RESTORE" : "[Z] ZOOM";
  btnSave.classList.toggle("saved", st.presetSaved);
  sbLeft.textContent = st.zoomedLeaf >= 0
    ? `ZOOMED PANE · ${st.tabCount} TABS`
    : (st.dragActive
        ? `DRAGGING -> ${ZONE_LABELS[st.dragZone] || "MOVE OVER PANE"}`
        : `${st.leafCount} PANES · ${st.splitCount} SPLITS · ${st.tabCount} TABS`);
  sbRight.textContent = `${Math.round(fpsSmooth)} FPS · ${(wasmBytesLen / 1024).toFixed(1)} KB WASM · 0 IMPORTS`;

  requestAnimationFrame(render);
}

async function boot() {
  const resp = await fetch("./dock_studio.wasm");
  const buf = await resp.arrayBuffer();
  wasmBytesLen = buf.byteLength;
  const mod = await WebAssembly.compile(buf);
  const inst = await WebAssembly.instantiate(mod, {});
  ex = inst.exports;
  mem = ex.memory;

  wasmBadge.textContent = `${(wasmBytesLen / 1024).toFixed(1)} KB · 0 IMPORTS`;
  ex.init_dock(window.innerWidth, window.innerHeight);

  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId);
    ex.pointer_down(e.clientX, e.clientY);
  });
  canvas.addEventListener("pointermove", e => {
    ex.pointer_move(e.clientX, e.clientY);
  });
  canvas.addEventListener("pointerup", () => {
    ex.pointer_up();
  });
  canvas.addEventListener("pointercancel", () => {
    ex.pointer_up();
  });

  btnNewTab.addEventListener("click", () => ex.open_new_tab());
  btnPin.addEventListener("click", () => ex.toggle_pin_active());
  btnDirty.addEventListener("click", () => ex.toggle_dirty_active());
  btnZoom.addEventListener("click", () => ex.toggle_zoom_pane(-1));
  btnSave.addEventListener("click", () => ex.save_preset_slot());
  btnLoad.addEventListener("click", () => ex.load_preset_slot());
  btnReset.addEventListener("click", () => ex.reset_layout());
  btnTheme.addEventListener("click", () => ex.cycle_theme());

  window.addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey) return;
    const k = e.key.toLowerCase();
    if (k === "t") ex.cycle_theme();
    else if (k === "z") ex.toggle_zoom_pane(-1);
    else if (k === "p") ex.toggle_pin_active();
    else if (k === "d") ex.toggle_dirty_active();
    else if (k === "n") ex.open_new_tab();
    else if (k === "s") ex.save_preset_slot();
    else if (k === "l") ex.load_preset_slot();
    else if (k === "r") ex.reset_layout();
  });

  window.addEventListener("resize", () => {
    ex.set_viewport(window.innerWidth, window.innerHeight);
  });

  requestAnimationFrame(render);
}

boot().catch(err => {
  wasmBadge.textContent = "WASM ERROR";
  console.error(err);
});
