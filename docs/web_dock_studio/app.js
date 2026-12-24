// Dock Studio — Pure Blood WASM Binary Split-Tree Window Manager
// Zero external dependencies, zero CDN links, zero build step.

const TAB_BAR_H = 30;
const ZONE_LABELS = ["", "MERGE TAB", "SPLIT LEFT", "SPLIT RIGHT", "SPLIT TOP", "SPLIT BOTTOM"];

const { palette } = StudioUI;
const THEMES = [
  {
    name: "INDUSTRIAL",
    isLight: false,
    css: StudioUI.chrome,
    bg: palette.bed, paneBg: palette.bed, paneActive: palette.face,
    tabStrip: palette.face, tabActive: palette.raised, tabHover: palette.raised,
    border: palette.rule, borderHi: palette.edge,
    textHi: palette.ink, textDim: palette.secondary, textMuted: palette.muted,
    accent: palette.signal, amber: palette.warn, emerald: palette.ok, purple: palette.info, rose: palette.fault,
    gutter: palette.face, chrome: palette.face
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
  root.colorScheme = t.isLight ? "light" : "dark";
  root.setProperty("--bg", t.css.bg);
  root.setProperty("--chrome", t.css.chrome);
  root.setProperty("--chrome-hi", t.css.chromeHi);
  root.setProperty("--border", t.css.border);
  root.setProperty("--text", t.css.text);
  root.setProperty("--dim", t.css.dim);
  root.setProperty("--accent", t.css.accent);
  root.setProperty("--emerald", t.css.emerald);
  root.setProperty("--amber", t.css.amber);
  btnTheme.textContent = `${t.name}   T`;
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
  StudioUI.panelPath(ctx, x, y, Math.max(0, w), Math.max(0, h), r);
}

// Orthographic view of the vented rotor. Z is the distance from the face in
// units of the outside radius. Keep the light fixed as the part turns.
function drawRotor(x, y, w, h, theme, time) {
  const r = Math.min(w * 0.43, (h - 20) * 0.5);
  if (r < 14) return;
  const tau = Math.PI * 2;
  const theta = time * 0.32 + Math.PI * 1.16;
  const slope = 0.69;
  const depth = Math.sqrt(1 - slope * slope);
  const cx = x + w / 2, cy = y + h / 2;
  ctx.fillStyle = theme.paneBg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = theme.border;
  ctx.globalAlpha = 0.46;
  for (let i = -Math.floor(w / 96); i <= w / 96; i++) {
    ctx.fillRect(Math.floor(cx) + i * 48, y, 1, h);
  }
  for (let i = -Math.floor(h / 96); i <= h / 96; i++) {
    ctx.fillRect(x, Math.floor(cy) + i * 48, w, 1);
  }
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(cx, cy - r * 0.05);
  ctx.rotate(-0.49);
  ctx.scale(r, r);

  function metal(...colors) {
    const grad = ctx.createLinearGradient(-1, -0.22, 1, 0.17);
    colors.forEach((color, i) => grad.addColorStop(i / (colors.length - 1), color));
    return grad;
  }
  function ring(radius, z, fill, stroke, lineWidth = 0.005) {
    ctx.beginPath();
    ctx.ellipse(0, -z * depth, radius, radius * slope, 0, 0, tau);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }
  function vertex(radius, angle, z) {
    ctx.lineTo(radius * Math.cos(angle), radius * Math.sin(angle) * slope - z * depth);
  }
  const rim = metal("#93948f", "#e0dfd6", "#878b89", "#515652", "#a1a5a1", "#757872");
  const wall = metal("#444844", "#868884", "#2a2c2a", "#141616", "#565958", "#222523");
  const groove = "#1b1e1e";
  // Turned rim, circumferential grooves and scale.
  ring(0.99, -0.195, "#101112");
  ring(1, -0.147, wall, "#333633");
  ring(1, -0.102, wall, groove);
  ring(1, -0.068, wall, "#777a76");
  ring(1, 0, rim, "#cecec4");
  ring(0.975, 0, rim, "#464946");
  ctx.beginPath();
  for (let i = 0; i < 120; i++) {
    const a = theta + i * tau / 120;
    ctx.moveTo(0.97 * Math.cos(a), 0.97 * Math.sin(a) * slope);
    vertex(i % 5 ? 0.951 : 0.925, a, 0);
  }
  ctx.lineWidth = 0.006;
  ctx.strokeStyle = groove;
  ctx.stroke();
  ring(0.91, 0, rim, "#52554e");
  ring(0.886, 0, wall, "#deded2");
  ring(0.853, -0.016, rim, groove);
  ring(0.799, -0.016, groove, "#c7c7bc");
  // Index strip spans the top of the rim.
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) vertex(0.998, theta + i * 0.019, 0);
  for (let i = 8; i >= 0; i--) vertex(0.81, theta + i * 0.019, 0);
  ctx.closePath();
  ctx.fillStyle = theme.accent;
  ctx.fill();

  // Slotted ventilation channel. Each fin has an exposed side and a bevel.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0.016 * depth, 0.798, 0.798 * slope, 0, 0, tau);
  ctx.clip();
  ring(0.799, -0.016, wall);
  ring(0.805, -0.14, "#0a0c0b");
  for (let i = 0; i < 24; i++) {
    const a = theta + i * tau / 24;
    const b = a + 0.13;
    const side = Math.cos(a) > 0 ? 0.093 : 0;
    ctx.beginPath();
    vertex(0.41, a + side, -0.14);
    vertex(0.81, b + side, -0.14);
    vertex(0.81, b + side, -0.043);
    vertex(0.41, a + side, -0.043);
    ctx.fillStyle = Math.cos(a) > 0 ? "#363935" : "#222523";
    ctx.fill();
    ctx.beginPath();
    vertex(0.41, a, -0.043);
    vertex(0.81, b, -0.043);
    vertex(0.81, b + 0.093, -0.043);
    vertex(0.41, a + 0.093, -0.043);
    ctx.closePath();
    ctx.fillStyle = wall;
    ctx.fill();
    ctx.strokeStyle = "#777b76";
    ctx.lineWidth = 0.004;
    ctx.stroke();
  }
  ctx.restore();
  ring(0.468, -0.091, wall);
  ring(0.468, 0.067, rim, "#b2b5b1");
  ring(0.432, 0.067, wall, groove);
  ring(0.374, 0.09, wall, "#8b8e88");
  ring(0.29, 0.11, rim, groove);
  ring(0.236, 0.11, wall, "#dfded4");
  ring(0.16, 0.11, "#0e1110", "#aaada5", 0.01);
  ctx.restore();

  ctx.fillStyle = theme.textDim;
  ctx.font = '400 11px "JetBrains Mono", monospace';
  ctx.fillText("ROTOR   /   01", x + 12, y + 17);
  if (h > 116) ctx.fillText(w > 214 ? "ORTHOGRAPHIC   /   24 SLOTS" : "24 SLOTS", x + 12, y + h - 16);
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
  ctx.font = '11.5px JetBrains Mono, monospace';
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
        ctx.fillStyle = theme.accent + '20';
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
        ctx.fillRect(bx + bw - 16, ry + 8, 4, 4);
      }
    });
  } else if (k === 1) {
    ctx.fillStyle = theme.gutter;
    ctx.fillRect(bx, by, 38, bh);
    ctx.fillStyle = theme.border;
    ctx.fillRect(bx + 37, by, 1, bh);

    const lines = [
      { c: theme.textMuted, t: "// Rotor profile in local coordinates" },
      { c: theme.textHi, t: "fn rotor(p: vec3f) -> f32 {" },
      { c: theme.purple, t: "    let r = length(p.xy);" },
      { c: theme.purple, t: "    let a = atan2(p.y, p.x);" },
      { c: theme.amber, t: "    let step = 6.283185 / 24.0;" },
      { c: theme.textDim, t: "    let fin = a - step * round(a / step);" },
      { c: theme.textHi, t: "    let slot = abs(fin) - 0.047;", active: true },
      { c: theme.purple, t: "    let rim = abs(r - 0.9) - 0.10;" },
      { c: theme.purple, t: "    let hub = abs(r - 0.3) - 0.14;" },
      { c: theme.textDim, t: "    let vane = max(slot, abs(r - 0.62) - 0.2);" },
      { c: theme.amber, t: "    let d = min(min(hub, rim), vane);" },
      { c: theme.emerald, t: "    return max(d, abs(p.z) - 0.08);" },
      { c: theme.textHi, t: "}" }
    ];
    lines.forEach((ln, i) => {
      const ry = by + 10 + i * 19;
      if (ry > by + bh) return;
      if (ln.active) {
        ctx.fillStyle = theme.accent + "18";
        ctx.fillRect(bx + 38, ry - 8, bw - 38, 19);
      }
      ctx.fillStyle = ln.active ? theme.accent : theme.textMuted;
      ctx.fillText(String(i + 1).padStart(2, " "), bx + 11, ry + 1);
      ctx.fillStyle = ln.c;
      ctx.fillText(ln.t, bx + 48, ry + 1);
      if (ln.active && (StudioUI.reduced || Math.sin(timeS * 6.0) > -0.1)) {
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
    drawRotor(bx, by, bw, bh, theme, timeS);
  } else if (k === 4) {
    const items = [
      { hdr: true, lbl: "DOCKING ENGINE" },
      { lbl: "MIN PANE   140", val: 0.52, col: theme.accent },
      { lbl: "SPRING K    18", val: 0.74, col: theme.accent },
      { lbl: "AUTO PRUNE  ON", val: 0.92, col: theme.emerald },
      { lbl: "ZERO ALLOC  ON", val: 0.96, col: theme.emerald },
      { hdr: true, lbl: "ROTOR PROFILE" },
      { lbl: "SLOTS       24", val: 0.50, col: theme.purple },
      { lbl: "RADIUS    1.00", val: 1, col: theme.textDim },
      { lbl: "HUB       0.44", val: 0.44, col: theme.amber }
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
    ctx.fillStyle = theme.paneActive;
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

// Blood keeps a minimum logical width of 480. On a compact viewport use
// its pane zoom to show one workspace at a time without discarding the tree.
const compact = matchMedia("(max-width: 780px)");
const paneSelector = document.getElementById("paneSelector");
let compactEntry = compact.matches;
let compactZoom = false;
let scaleX = 1;
let scaleY = 1;

function updatePaneMenu(st, leaves, tabs) {
  if (st.zoomedLeaf < 0) {
    const options = leaves.map(l => [l.nodeIdx, tabs[l.tabStart + l.activeLocal]?.title || "Empty"]);
    const key = JSON.stringify(options);
    if (paneSelector.dataset.panes !== key) {
      paneSelector.replaceChildren(new Option("Overview", "-1"),
        ...options.map(([id, label]) => new Option(label, id)));
      paneSelector.dataset.panes = key;
    }
    if (compactEntry) {
      const preview = leaves.find(l => l.activeKind === 3);
      if (preview) ex.toggle_zoom_pane(preview.nodeIdx);
    }
  }
  compactEntry = false;
  compactZoom = st.zoomedLeaf >= 0;
  paneSelector.value = String(st.zoomedLeaf);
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

  scaleX = cw / st.viewW;
  scaleY = ch / st.viewH;
  ctx.setTransform(dpr * scaleX, 0, 0, dpr * scaleY, 0, 0);
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, st.viewW, st.viewH);

  const leaves = readLeaves(st.leafCount);
  const tabs = readTabs(st.tabCount);
  const splits = readSplits(st.splitCount);
  if (compact.matches) updatePaneMenu(st, leaves, tabs);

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
      } else {
        ctx.fillStyle = tMod ? theme.amber : theme.textMuted;
        ctx.fillRect(dx - 2, dy - 2, 4, 4);
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(tb.x + 18, tb.y, Math.max(10, tb.w - (tPin ? 24 : 38)), tb.h);
      ctx.clip();
      ctx.font = '600 13px "IBM Plex Sans Condensed", sans-serif';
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
      ctx.font = '600 10.5px JetBrains Mono, monospace';
      ctx.textBaseline = "middle";
      if (lf.w >= 630) ctx.fillText("MAXIMIZED · [Z]", lf.x + lf.w - 135, zy);
    }

    const time = StudioUI.reduced ? 0 : st.timeS;
    if (isZoomed && scaleX < 1) {
      ctx.save();
      ctx.scale(1 / scaleX, 1);
      drawPaneContent({ ...lf, w: cw }, theme, time);
      ctx.restore();
    } else {
      drawPaneContent(lf, theme, time);
    }

    ctx.strokeStyle = (isActLeaf || isZoomed) ? theme.borderHi : theme.border;
    ctx.lineWidth = (isActLeaf || isZoomed) ? 1.2 : 1;
    ctx.strokeRect(lf.x + 0.5, lf.y + 0.5, lf.w - 1, lf.h - 1);
  }

  for (const sp of splits) {
    const isHov = (sp.flags & 1) !== 0;
    const isRes = (sp.flags & 2) !== 0;
    ctx.fillStyle = isRes ? theme.accent : (isHov ? theme.borderHi : theme.bg);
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
      ctx.globalAlpha = StudioUI.reduced ? 1 : st.dragAlpha;
      roundRect(st.prevX, st.prevY, st.prevW, st.prevH, 8);
      ctx.fillStyle = theme.accent + "24";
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
      ctx.font = '700 10.5px JetBrains Mono, monospace';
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
    const gx = Math.max(1, Math.min(cw - gw - 1, st.dragPx - gw * 0.5));
    // Offset the floating tab so all drop targets remain visible.
    const gy = Math.min(ch - gh - 27, Math.max(41, st.dragPy + 56));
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
    ctx.fillRect(gx + 11, gy + 12, 6, 6);
    ctx.fillStyle = theme.textHi;
    ctx.font = '600 11px JetBrains Mono, monospace';
    ctx.textBaseline = "middle";
    ctx.fillText(dg.title, gx + 25, gy + gh * 0.5 + 0.5);
  }

  btnZoom.classList.toggle("active", st.zoomedLeaf >= 0);
  btnZoom.textContent = st.zoomedLeaf >= 0 ? "Restore   Z" : "Zoom   Z";
  btnSave.classList.toggle("saved", st.presetSaved);
  sbLeft.textContent = st.zoomedLeaf >= 0
    ? `ZOOMED PANE · ${st.tabCount} ${st.tabCount === 1 ? "TAB" : "TABS"}`
    : (st.dragActive
        ? `DRAGGING -> ${ZONE_LABELS[st.dragZone] || "MOVE OVER PANE"}`
        : `${st.leafCount} PANES · ${st.splitCount} SPLITS · ${st.tabCount} TABS`);
  sbRight.textContent = `${Math.round(fpsSmooth)} FPS · ${(wasmBytesLen / 1024).toFixed(1)} KB WASM · 0 IMPORTS`;

  requestAnimationFrame(render);
}

async function boot() {
  await StudioUI.loadFonts();
  const resp = await fetch("./dock_studio.wasm");
  const buf = await resp.arrayBuffer();
  wasmBytesLen = buf.byteLength;
  const mod = await WebAssembly.compile(buf);
  const inst = await WebAssembly.instantiate(mod, {});
  ex = inst.exports;
  mem = ex.memory;

  wasmBadge.textContent = `${(wasmBytesLen / 1024).toFixed(1)} KB · 0 IMPORTS`;
  ex.init_dock(window.innerWidth, window.innerHeight);
  paneSelector.addEventListener("change", () => {
    if (readStats().zoomedLeaf >= 0) ex.toggle_zoom_pane(-1);
    if (paneSelector.value !== "-1") ex.toggle_zoom_pane(Number(paneSelector.value));
  });
  compact.addEventListener("change", () => {
    compactEntry = compact.matches;
    if (!compactEntry && compactZoom && readStats().zoomedLeaf >= 0) ex.toggle_zoom_pane(-1);
    compactZoom = false;
  });

  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId);
    ex.pointer_down(e.clientX / scaleX, e.clientY / scaleY);
  });
  canvas.addEventListener("pointermove", e => {
    ex.pointer_move(e.clientX / scaleX, e.clientY / scaleY);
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
