// DataGrid 100K — Pure Blood WASM Virtualized Grid & Tree-Table Studio
// Zero external dependencies, zero CDN links, zero build step.

const COL_COUNT = 8;
const COL_STRIDE = 64;
const ROW_STRIDE = 128;
const HDR_H = 34;
const ROW_H = 28;
const VSCROLL_W = 12;
const HSCROLL_H = 10;

const REGIONS = [
  "us-east-1", "us-west-2", "eu-cent-1", "eu-west-1",
  "ap-east-1", "ap-sout-1", "ca-cent-1", "sa-east-1"
];

const STATUS_LABELS = ["HEALTHY", "DEGRADED", "CRITICAL", "DRAINING"];
const TIER_TAGS = ["CLU", "REG", "POD", "WRK"];

const THEMES = [
  {
    name: "OBSIDIAN GRID",
    scheme: "dark",
    css: {
      bg: "#090d14", chrome: "#0e1420", chromeHi: "#151e30",
      border: "#223047", borderHi: "#38bdf8", text: "#e6edf7",
      muted: "#7f92b0", accent: "#38bdf8", emerald: "#22e695",
      amber: "#f59e0b", crimson: "#f43f5e", drain: "#94a3b8"
    },
    bg: "#090d14",
    rowEven: "#090d14",
    rowOdd: "#0c121c",
    rowHover: "#131d2e",
    rowSel: "rgba(56, 189, 248, 0.16)",
    rowActive: "rgba(56, 189, 248, 0.24)",
    hdrBg: "#0f1624",
    hdrSortedBg: "#132036",
    pinnedBg: "#0b1019",
    pinnedOdd: "#0e1522",
    gridLine: "#1a2538",
    hdrLine: "#283954",
    text: "#e6edf7",
    textMuted: "#7f92b0",
    textDim: "#566885",
    accent: "#38bdf8",
    treeLine: "#314666",
    barTrack: "#182336",
    statusFg: ["#22e695", "#f59e0b", "#fb7185", "#94a3b8"],
    statusBg: [
      "rgba(34, 230, 149, 0.12)",
      "rgba(245, 158, 11, 0.14)",
      "rgba(244, 63, 94, 0.16)",
      "rgba(148, 163, 184, 0.13)"
    ],
    statusBorder: [
      "rgba(34, 230, 149, 0.45)",
      "rgba(245, 158, 11, 0.50)",
      "rgba(244, 63, 94, 0.55)",
      "rgba(148, 163, 184, 0.40)"
    ],
    shadow: "rgba(0, 0, 0, 0.55)"
  },
  {
    name: "PAPER LEDGER",
    scheme: "light",
    css: {
      bg: "#f6f3ec", chrome: "#ece7dc", chromeHi: "#e2dbd0",
      border: "#cdc3b2", borderHi: "#1d4ed8", text: "#1a2230",
      muted: "#5c687a", accent: "#1d4ed8", emerald: "#047857",
      amber: "#b45309", crimson: "#be123c", drain: "#475569"
    },
    bg: "#f6f3ec",
    rowEven: "#f6f3ec",
    rowOdd: "#f0ece2",
    rowHover: "#e6dfd2",
    rowSel: "rgba(29, 78, 216, 0.12)",
    rowActive: "rgba(29, 78, 216, 0.20)",
    hdrBg: "#e9e3d7",
    hdrSortedBg: "#dde4f3",
    pinnedBg: "#f2eee6",
    pinnedOdd: "#ebe5d9",
    gridLine: "#dcd3c3",
    hdrLine: "#c2b7a3",
    text: "#1a2230",
    textMuted: "#5c687a",
    textDim: "#7f8b9c",
    accent: "#1d4ed8",
    treeLine: "#a79d8b",
    barTrack: "#ddd5c7",
    statusFg: ["#047857", "#b45309", "#be123c", "#475569"],
    statusBg: [
      "rgba(4, 120, 87, 0.10)",
      "rgba(180, 83, 9, 0.11)",
      "rgba(190, 18, 60, 0.11)",
      "rgba(71, 85, 105, 0.10)"
    ],
    statusBorder: [
      "rgba(4, 120, 87, 0.40)",
      "rgba(180, 83, 9, 0.42)",
      "rgba(190, 18, 60, 0.45)",
      "rgba(71, 85, 105, 0.36)"
    ],
    shadow: "rgba(26, 34, 48, 0.16)"
  },
  {
    name: "SWISS MONO",
    scheme: "dark",
    css: {
      bg: "#080808", chrome: "#101010", chromeHi: "#191919",
      border: "#2e2e2e", borderHi: "#ef4444", text: "#f4f4f4",
      muted: "#8c8c8c", accent: "#ef4444", emerald: "#d4d4d4",
      amber: "#f59e0b", crimson: "#ef4444", drain: "#737373"
    },
    bg: "#080808",
    rowEven: "#080808",
    rowOdd: "#0e0e0e",
    rowHover: "#181818",
    rowSel: "rgba(239, 68, 68, 0.15)",
    rowActive: "rgba(239, 68, 68, 0.24)",
    hdrBg: "#121212",
    hdrSortedBg: "#1e1212",
    pinnedBg: "#0b0b0b",
    pinnedOdd: "#101010",
    gridLine: "#222222",
    hdrLine: "#3b3b3b",
    text: "#f4f4f4",
    textMuted: "#969696",
    textDim: "#626262",
    accent: "#ef4444",
    treeLine: "#474747",
    barTrack: "#222222",
    statusFg: ["#e5e5e5", "#f59e0b", "#ef4444", "#8a8a8a"],
    statusBg: [
      "rgba(229, 229, 229, 0.09)",
      "rgba(245, 158, 11, 0.13)",
      "rgba(239, 68, 68, 0.18)",
      "rgba(138, 138, 138, 0.12)"
    ],
    statusBorder: [
      "rgba(229, 229, 229, 0.35)",
      "rgba(245, 158, 11, 0.48)",
      "rgba(239, 68, 68, 0.62)",
      "rgba(138, 138, 138, 0.38)"
    ],
    shadow: "rgba(0, 0, 0, 0.72)"
  }
];

const decoder = new TextDecoder();
const encoder = new TextEncoder();

const dom = {
  stage: document.getElementById("stage"),
  canvas: document.getElementById("grid-canvas"),
  themeLabel: document.getElementById("theme-label"),
  wasmBadge: document.getElementById("wasm-badge"),
  btnTab0: document.getElementById("btn-tab-0"),
  btnTab1: document.getElementById("btn-tab-1"),
  btnTheme: document.getElementById("btn-theme"),
  btnJumpMid: document.getElementById("btn-jump-mid"),
  filterInput: document.getElementById("filter-input"),
  btnClearFilter: document.getElementById("btn-clear-filter"),
  sevBtns: Array.from(document.querySelectorAll(".sev-btn")),
  filterMeta: document.getElementById("filter-meta"),
  vTrack: document.getElementById("vscroll-track"),
  vThumb: document.getElementById("vscroll-thumb"),
  hTrack: document.getElementById("hscroll-track"),
  hThumb: document.getElementById("hscroll-thumb"),
  scrubHud: document.getElementById("scrub-hud"),
  stRows: document.getElementById("st-rows"),
  stWindow: document.getElementById("st-window"),
  stSel: document.getElementById("st-sel"),
  stSort: document.getElementById("st-sort"),
  stActive: document.getElementById("st-active")
};

const ctx = dom.canvas.getContext("2d", { alpha: false });

const state = {
  ex: null,
  mem: null,
  wasmKB: "21.8",
  dpr: Math.min(window.devicePixelRatio || 1, 2),
  viewW: 1200,
  viewH: 640,
  hoverDivider: -1,
  hoverHeader: -1,
  resizingCol: -1,
  resizeStartX: 0,
  vDragging: false,
  vDragOffset: 0,
  hDragging: false,
  hDragOffset: 0,
  lastTime: performance.now(),
  fpsFrames: 0,
  fpsAcc: 0,
  fpsDisplay: 60,
  lastActiveLabel: "nd-000000-edge"
};

function fmtInt(n) {
  return Math.round(n).toLocaleString("en-US");
}

function applyThemeCss(themeIdx) {
  const t = THEMES[themeIdx % THEMES.length];
  const root = document.documentElement;
  root.style.colorScheme = t.scheme;
  root.style.setProperty("--bg", t.css.bg);
  root.style.setProperty("--chrome", t.css.chrome);
  root.style.setProperty("--chrome-hi", t.css.chromeHi);
  root.style.setProperty("--border", t.css.border);
  root.style.setProperty("--border-hi", t.css.borderHi);
  root.style.setProperty("--text", t.css.text);
  root.style.setProperty("--muted", t.css.muted);
  root.style.setProperty("--accent", t.css.accent);
  root.style.setProperty("--emerald", t.css.emerald);
  root.style.setProperty("--amber", t.css.amber);
  root.style.setProperty("--crimson", t.css.crimson);
  root.style.setProperty("--drain", t.css.drain);
  dom.themeLabel.textContent = t.name;
}

function readStats() {
  return new Float32Array(state.mem.buffer, state.ex.get_stats_ptr(), 32);
}

function readCols() {
  const cols = [];
  const basePtr = state.ex.get_cols_ptr();
  for (let c = 0; c < COL_COUNT; c++) {
    const base = basePtr + c * COL_STRIDE;
    const fv = new Float32Array(state.mem.buffer, base, 4);
    const uv = new Uint32Array(state.mem.buffer, base, 9);
    const tlen = uv[8];
    const title = decoder.decode(new Uint8Array(state.mem.buffer, base + 36, tlen));
    cols.push({
      idx: c,
      width: fv[0],
      minWidth: fv[1],
      maxWidth: fv[2],
      autofitWidth: fv[3],
      align: uv[4],
      kind: uv[5],
      sortable: (uv[6] & 1) !== 0,
      pinned: (uv[6] & 2) !== 0,
      sortDir: uv[7],
      title
    });
  }
  return cols;
}

function readRow(slot) {
  const base = state.ex.get_rows_ptr() + slot * ROW_STRIDE;
  const uv = new Uint32Array(state.mem.buffer, base, 4);
  const fv = new Float32Array(state.mem.buffer, base, 24);
  const flags = uv[2];
  const labelLen = (flags >>> 24) & 0xff;
  const label = decoder.decode(new Uint8Array(state.mem.buffer, base + 96, labelLen));
  return {
    visIdx: uv[0],
    rowId: uv[1],
    selected: (flags & 1) !== 0,
    active: (flags & 2) !== 0,
    isTree: (flags & 4) !== 0,
    hasChildren: (flags & 8) !== 0,
    expanded: (flags & 16) !== 0,
    isLastSibling: (flags & 32) !== 0,
    depth: (flags >>> 8) & 0xf,
    status: (flags >>> 12) & 0xf,
    regionIdx: (flags >>> 16) & 0xf,
    roleIdx: (flags >>> 20) & 0xf,
    branchMask: uv[3],
    cpuPct: fv[4],
    p99Ms: fv[5],
    rpsK: fv[6],
    memGb: fv[7],
    spark: fv.subarray(8, 24),
    label
  };
}

function resizeCanvas() {
  const rect = dom.stage.getBoundingClientRect();
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.viewW = Math.max(320, Math.floor(rect.width - VSCROLL_W));
  state.viewH = Math.max(160, Math.floor(rect.height - HSCROLL_H));
  dom.canvas.width = Math.floor(rect.width * state.dpr);
  dom.canvas.height = Math.floor(rect.height * state.dpr);
  if (state.ex) {
    state.ex.set_viewport(state.viewW, state.viewH);
  }
}

function hitTestDivider(px, py, cols, scrollX) {
  if (py < 0 || py > HDR_H) return -1;
  const pEdge = cols[0].width;
  if (Math.abs(px - pEdge) <= 6) return 0;
  let acc = pEdge;
  for (let c = 1; c < cols.length; c++) {
    acc += cols[c].width;
    const sx = acc - scrollX;
    if (sx > pEdge + 4 && Math.abs(px - sx) <= 6) return c;
  }
  return -1;
}

function hitTestHeaderCol(px, py, cols, scrollX) {
  if (py < 0 || py > HDR_H) return -1;
  const pW = cols[0].width;
  if (px < pW) return 0;
  const vx = px + scrollX;
  let acc = pW;
  for (let c = 1; c < cols.length; c++) {
    const w = cols[c].width;
    if (vx >= acc && vx < acc + w) return c;
    acc += w;
  }
  return -1;
}

function syncChrome(st, cols) {
  const tab = Math.round(st[0]);
  const total = Math.round(st[2]);
  const first = Math.round(st[3]);
  const vis = Math.round(st[4]);
  const sortCol = Math.round(st[10]);
  const sortDir = Math.round(st[11]);
  const sev = Math.round(st[12]);
  const selCnt = Math.round(st[14]);
  const maxRows = tab === 1 ? Math.round(st[27]) : 100000;

  dom.btnTab0.classList.toggle("is-active", tab === 0);
  dom.btnTab1.classList.toggle("is-active", tab === 1);
  for (const btn of dom.sevBtns) {
    btn.classList.toggle("is-active", Number(btn.dataset.sev) === sev);
  }

  dom.filterMeta.innerHTML = `MATCHING <strong>${fmtInt(total)}</strong> / ${fmtInt(maxRows)}`;
  dom.stRows.textContent = fmtInt(total);
  const lastVis = vis > 0 ? first + vis - 1 : 0;
  dom.stWindow.textContent = vis > 0 ? `#${fmtInt(first)}\u2013#${fmtInt(lastVis)}` : "EMPTY";
  dom.stSel.textContent = fmtInt(selCnt);

  if (sortDir === 0) {
    dom.stSort.textContent = "NATURAL";
  } else {
    const arrow = sortDir === 1 ? "\u25B2" : "\u25BC";
    dom.stSort.textContent = `${cols[sortCol].title} ${arrow}`;
  }
  dom.stActive.textContent = state.lastActiveLabel;

  // Vertical scrollbar thumb
  const vTrackH = dom.vTrack.clientHeight || 1;
  const maxY = st[7];
  const ratio = st[23];
  if (maxY <= 0) {
    dom.vThumb.style.height = `${vTrackH}px`;
    dom.vThumb.style.top = "0px";
  } else {
    const gridH = st[22];
    const contentH = total * ROW_H;
    const thumbH = Math.max(28, Math.min(vTrackH, (gridH / Math.max(contentH, 1)) * vTrackH));
    const top = ratio * (vTrackH - thumbH);
    dom.vThumb.style.height = `${thumbH.toFixed(1)}px`;
    dom.vThumb.style.top = `${top.toFixed(1)}px`;
  }

  // Horizontal scrollbar thumb
  const hTrackW = dom.hTrack.clientWidth || 1;
  const maxX = st[8];
  const scrollX = st[6];
  const totalW = st[17];
  if (maxX <= 0) {
    dom.hThumb.style.width = `${hTrackW}px`;
    dom.hThumb.style.left = "0px";
  } else {
    const thumbW = Math.max(40, Math.min(hTrackW, (state.viewW / Math.max(totalW, 1)) * hTrackW));
    const left = (scrollX / maxX) * (hTrackW - thumbW);
    dom.hThumb.style.width = `${thumbW.toFixed(1)}px`;
    dom.hThumb.style.left = `${left.toFixed(1)}px`;
  }
}

function drawCellText(text, x, y, w, align, color, bold = false) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? "700 " : "500 "}11.5px "SF Mono", ui-monospace, Menlo, Consolas, monospace`;
  ctx.textBaseline = "middle";
  const pad = 10;
  if (align === 2) {
    ctx.textAlign = "right";
    ctx.fillText(text, x + w - pad, y);
  } else if (align === 1) {
    ctx.textAlign = "center";
    ctx.fillText(text, x + w * 0.5, y);
  } else {
    ctx.textAlign = "left";
    ctx.fillText(text, x + pad, y);
  }
}

function drawStatusBadge(statusIdx, x, y, w, theme) {
  const label = STATUS_LABELS[statusIdx] || "HEALTHY";
  const bw = Math.min(w - 18, 92);
  const bh = 18;
  const bx = Math.round(x + (w - bw) * 0.5) + 0.5;
  const by = Math.round(y - bh * 0.5) + 0.5;

  ctx.fillStyle = theme.statusBg[statusIdx];
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = theme.statusBorder[statusIdx];
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, bw, bh);

  // Leading square status pip
  ctx.fillStyle = theme.statusFg[statusIdx];
  ctx.fillRect(bx + 6, by + 6, 5, 5);

  ctx.font = `700 9.5px "SF Mono", ui-monospace, Menlo, Consolas, monospace`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, bx + 15, y + 0.5);
}

function drawCpuBar(cpuPct, x, y, w, theme) {
  const pad = 10;
  const textW = 46;
  const barX = x + pad;
  const barW = Math.max(24, w - pad * 2 - textW - 8);
  const barH = 7;
  const barY = Math.round(y - barH * 0.5);

  ctx.fillStyle = theme.barTrack;
  ctx.fillRect(barX, barY, barW, barH);

  const frac = Math.max(0, Math.min(1, cpuPct / 100));
  const fillCol = cpuPct >= 85 ? theme.statusFg[2]
    : cpuPct >= 65 ? theme.statusFg[1]
    : theme.statusFg[0];
  ctx.fillStyle = fillCol;
  ctx.fillRect(barX, barY, Math.max(2, Math.round(barW * frac)), barH);

  // Crisp subtle 1px notch at 80% threshold
  const t80 = Math.round(barX + barW * 0.8);
  ctx.fillStyle = theme.hdrLine;
  ctx.fillRect(t80, barY - 1, 1, barH + 2);

  drawCellText(`${cpuPct.toFixed(1)}%`, x, y, w, 2, cpuPct >= 85 ? theme.statusFg[2] : theme.text, cpuPct >= 85);
}

function drawSparkline(samples, statusIdx, x, y, w, theme) {
  const padX = 12;
  const sw = Math.max(36, w - padX * 2);
  const sh = 18;
  const sx = x + padX;
  const sy = y - sh * 0.5;
  const col = theme.statusFg[statusIdx];

  // Baseline grid rule
  ctx.strokeStyle = theme.gridLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(sx, Math.round(sy + sh * 0.5) + 0.5);
  ctx.lineTo(sx + sw, Math.round(sy + sh * 0.5) + 0.5);
  ctx.stroke();

  const step = sw / (samples.length - 1);

  // Translucent area fill
  ctx.beginPath();
  for (let i = 0; i < samples.length; i++) {
    const px = sx + i * step;
    const py = sy + (1 - samples[i]) * sh;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.lineTo(sx + sw, sy + sh);
  ctx.lineTo(sx, sy + sh);
  ctx.closePath();
  ctx.fillStyle = theme.statusBg[statusIdx];
  ctx.fill();

  // Crisp telemetry line
  ctx.beginPath();
  for (let i = 0; i < samples.length; i++) {
    const px = sx + i * step;
    const py = sy + (1 - samples[i]) * sh;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Live tail marker
  const lastY = sy + (1 - samples[samples.length - 1]) * sh;
  ctx.fillStyle = col;
  ctx.fillRect(sx + sw - 2, lastY - 2, 4, 4);
}

function drawNodeIdCell(row, x, rowTop, w, theme) {
  const cy = rowTop + ROW_H * 0.5;

  if (!row.isTree) {
    // 100K flat fleet node id: highlight role suffix subtly
    ctx.font = `600 11.5px "SF Mono", ui-monospace, Menlo, Consolas, monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const dash = row.label.lastIndexOf("-");
    if (dash > 0) {
      const prefix = row.label.slice(0, dash + 1);
      const role = row.label.slice(dash + 1);
      ctx.fillStyle = theme.text;
      ctx.fillText(prefix, x + 12, cy);
      const pw = ctx.measureText(prefix).width;
      ctx.fillStyle = theme.accent;
      ctx.fillText(role, x + 12 + pw, cy);
    } else {
      ctx.fillStyle = theme.text;
      ctx.fillText(row.label, x + 12, cy);
    }
    return;
  }

  // Hierarchical Tree-Table branch guide lines + chevron + tier tag
  const basePad = 12;
  const indentStep = 18;
  const d = row.depth;

  ctx.strokeStyle = theme.treeLine;
  ctx.lineWidth = 1;

  // Ancestor vertical continuation lines
  for (let lvl = 1; lvl < d; lvl++) {
    if ((row.branchMask & (1 << lvl)) !== 0) {
      const gx = Math.round(x + basePad + (lvl - 1) * indentStep + 6) + 0.5;
      ctx.beginPath();
      ctx.moveTo(gx, rowTop);
      ctx.lineTo(gx, rowTop + ROW_H);
      ctx.stroke();
    }
  }

  // Current level L or T branch connector
  if (d > 0) {
    const gx = Math.round(x + basePad + (d - 1) * indentStep + 6) + 0.5;
    const midY = Math.round(cy) + 0.5;
    ctx.beginPath();
    ctx.moveTo(gx, rowTop);
    ctx.lineTo(gx, row.isLastSibling ? midY : rowTop + ROW_H);
    ctx.moveTo(gx, midY);
    ctx.lineTo(gx + 10, midY);
    ctx.stroke();
  }

  const nodeX = x + basePad + d * indentStep;

  // Clickable chevron for parent nodes
  if (row.hasChildren) {
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    if (row.expanded) {
      ctx.moveTo(nodeX + 1, cy - 3);
      ctx.lineTo(nodeX + 10, cy - 3);
      ctx.lineTo(nodeX + 5.5, cy + 3.5);
    } else {
      ctx.moveTo(nodeX + 3, cy - 4.5);
      ctx.lineTo(nodeX + 9.5, cy);
      ctx.lineTo(nodeX + 3, cy + 4.5);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = theme.statusFg[row.status];
    ctx.fillRect(nodeX + 3, cy - 2, 4, 4);
  }

  // Subtle depth tier tag
  const tag = TIER_TAGS[d] || "WRK";
  ctx.font = `700 8.5px "SF Mono", ui-monospace, Menlo, Consolas, monospace`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = theme.textDim;
  ctx.fillText(tag, nodeX + 14, cy + 0.5);

  // Node label
  ctx.font = `${d <= 1 ? "700 " : "500 "}11.5px "SF Mono", ui-monospace, Menlo, Consolas, monospace`;
  ctx.fillStyle = d === 0 ? theme.accent : theme.text;
  ctx.fillText(row.label, nodeX + 36, cy);
}

function drawHeaderCell(col, x, w, theme, isHovered, isDivHover) {
  ctx.fillStyle = col.sortDir !== 0 ? theme.hdrSortedBg : theme.hdrBg;
  ctx.fillRect(x, 0, w, HDR_H);

  if (isHovered && col.sortable) {
    ctx.fillStyle = theme.rowSel;
    ctx.fillRect(x, 0, w, HDR_H);
  }

  // Top accent strip on sorted column
  if (col.sortDir !== 0) {
    ctx.fillStyle = theme.accent;
    ctx.fillRect(x, 0, w, 2);
  }

  const arrow = col.sortDir === 1 ? " \u25B2" : col.sortDir === 2 ? " \u25BC" : "";
  const label = col.title + arrow;
  ctx.fillStyle = col.sortDir !== 0 ? theme.accent : theme.textMuted;
  ctx.font = `700 10px "SF Mono", ui-monospace, Menlo, Consolas, monospace`;
  ctx.textBaseline = "middle";
  const pad = 10;
  if (col.align === 2) {
    ctx.textAlign = "right";
    ctx.fillText(label, x + w - pad, HDR_H * 0.5 + 0.5);
  } else if (col.align === 1) {
    ctx.textAlign = "center";
    ctx.fillText(label, x + w * 0.5, HDR_H * 0.5 + 0.5);
  } else {
    ctx.textAlign = "left";
    ctx.fillText(label, x + pad, HDR_H * 0.5 + 0.5);
  }

  // Right column divider
  const rx = Math.round(x + w) - 0.5;
  ctx.strokeStyle = isDivHover ? theme.accent : theme.hdrLine;
  ctx.lineWidth = isDivHover ? 2 : 1;
  ctx.beginPath();
  ctx.moveTo(rx, 0);
  ctx.lineTo(rx, HDR_H);
  ctx.stroke();

  // Bottom header border
  ctx.strokeStyle = theme.hdrLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, HDR_H - 0.5);
  ctx.lineTo(x + w, HDR_H - 0.5);
  ctx.stroke();
}

function renderFrame(dtMs) {
  const ex = state.ex;
  ex.step_table(dtMs);

  const st = readStats();
  const theme = THEMES[Math.round(st[1]) % THEMES.length];
  const cols = readCols();
  const visCount = Math.round(st[4]);
  const scrollX = st[6];
  const offsetY = st[9];
  const pinnedW = cols[0].width;
  const hoverRow = Math.round(st[26]);
  const resizingCol = Math.round(st[18]);

  const canvasW = dom.canvas.width / state.dpr;
  const canvasH = dom.canvas.height / state.dpr;

  ctx.save();
  ctx.scale(state.dpr, state.dpr);

  // Clear backdrop
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Pre-read visible rows once
  const rows = [];
  for (let s = 0; s < visCount; s++) {
    const r = readRow(s);
    if (r.active) state.lastActiveLabel = r.label;
    rows.push(r);
  }

  // ---- 1. Scrollable Columns Body (cols 1..7) ----
  ctx.save();
  ctx.beginPath();
  ctx.rect(pinnedW, HDR_H, Math.max(0, state.viewW - pinnedW), Math.max(0, state.viewH - HDR_H));
  ctx.clip();

  for (let s = 0; s < visCount; s++) {
    const row = rows[s];
    const rowTop = HDR_H + s * ROW_H - offsetY;
    const cy = rowTop + ROW_H * 0.5;

    let bg = (row.visIdx & 1) ? theme.rowOdd : theme.rowEven;
    if (row.visIdx === hoverRow) bg = theme.rowHover;
    if (row.selected) bg = row.active ? theme.rowActive : theme.rowSel;
    ctx.fillStyle = bg;
    ctx.fillRect(pinnedW, rowTop, state.viewW - pinnedW, ROW_H);

    // Row bottom hairline
    ctx.fillStyle = theme.gridLine;
    ctx.fillRect(pinnedW, Math.round(rowTop + ROW_H) - 1, state.viewW - pinnedW, 1);

    let cx = pinnedW - scrollX;
    for (let c = 1; c < COL_COUNT; c++) {
      const col = cols[c];
      const cw = col.width;
      if (cx + cw >= pinnedW && cx <= state.viewW) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(cx, rowTop, cw, ROW_H);
        ctx.clip();

        if (c === 1) {
          drawCellText(REGIONS[row.regionIdx] || "us-east-1", cx, cy, cw, col.align, theme.textMuted);
        } else if (c === 2) {
          drawStatusBadge(row.status, cx, cy, cw, theme);
        } else if (c === 3) {
          drawCpuBar(row.cpuPct, cx, cy, cw, theme);
        } else if (c === 4) {
          const pCol = row.p99Ms >= 115 ? theme.statusFg[2]
            : row.p99Ms >= 47 ? theme.statusFg[1]
            : theme.text;
          drawCellText(`${row.p99Ms.toFixed(1)} ms`, cx, cy, cw, col.align, pCol, row.p99Ms >= 115);
        } else if (c === 5) {
          drawSparkline(row.spark, row.status, cx, cy, cw, theme);
        } else if (c === 6) {
          drawCellText(`${row.rpsK.toFixed(1)} k/s`, cx, cy, cw, col.align, theme.text);
        } else if (c === 7) {
          drawCellText(`${row.memGb.toFixed(1)} GB`, cx, cy, cw, col.align, theme.textMuted);
        }

        ctx.restore();
        // Subtle vertical column rule
        ctx.fillStyle = theme.gridLine;
        ctx.fillRect(Math.round(cx + cw) - 1, rowTop, 1, ROW_H);
      }
      cx += cw;
    }
  }
  ctx.restore();

  // ---- 2. Pinned Column 0 Body (`NODE ID` / Tree Hierarchy) ----
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, HDR_H, pinnedW, Math.max(0, state.viewH - HDR_H));
  ctx.clip();

  for (let s = 0; s < visCount; s++) {
    const row = rows[s];
    const rowTop = HDR_H + s * ROW_H - offsetY;

    let bg = (row.visIdx & 1) ? theme.pinnedOdd : theme.pinnedBg;
    if (row.visIdx === hoverRow) bg = theme.rowHover;
    if (row.selected) bg = row.active ? theme.rowActive : theme.rowSel;
    ctx.fillStyle = bg;
    ctx.fillRect(0, rowTop, pinnedW, ROW_H);

    // Active row left accent rail
    if (row.active) {
      ctx.fillStyle = theme.accent;
      ctx.fillRect(0, rowTop, 3, ROW_H);
    }

    drawNodeIdCell(row, 0, rowTop, pinnedW, theme);

    // Row bottom hairline
    ctx.fillStyle = theme.gridLine;
    ctx.fillRect(0, Math.round(rowTop + ROW_H) - 1, pinnedW, 1);
  }
  ctx.restore();

  // Pinned column right divider + horizontal scroll drop shadow
  ctx.fillStyle = theme.hdrLine;
  ctx.fillRect(Math.round(pinnedW) - 1, HDR_H, 1, state.viewH - HDR_H);
  if (scrollX > 0.5) {
    const grad = ctx.createLinearGradient(pinnedW, 0, pinnedW + 14, 0);
    grad.addColorStop(0, theme.shadow);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(pinnedW, HDR_H, 14, state.viewH - HDR_H);
  }

  // ---- 3. Scrollable Column Headers (cols 1..7) ----
  ctx.save();
  ctx.beginPath();
  ctx.rect(pinnedW, 0, Math.max(0, state.viewW - pinnedW), HDR_H);
  ctx.clip();
  let hx = pinnedW - scrollX;
  for (let c = 1; c < COL_COUNT; c++) {
    const col = cols[c];
    if (hx + col.width >= pinnedW && hx <= state.viewW) {
      drawHeaderCell(
        col, hx, col.width, theme,
        state.hoverHeader === c && state.hoverDivider < 0,
        state.hoverDivider === c || resizingCol === c
      );
    }
    hx += col.width;
  }
  ctx.restore();

  // ---- 4. Pinned Column 0 Header ----
  drawHeaderCell(
    cols[0], 0, pinnedW, theme,
    state.hoverHeader === 0 && state.hoverDivider < 0,
    state.hoverDivider === 0 || resizingCol === 0
  );

  // Active resize guide hairline full height
  if (resizingCol >= 0) {
    let rx = cols[0].width;
    if (resizingCol > 0) {
      for (let c = 1; c <= resizingCol; c++) rx += cols[c].width;
      rx -= scrollX;
    }
    ctx.fillStyle = theme.accent;
    ctx.fillRect(Math.round(rx) - 1, 0, 2, state.viewH);
  }

  // Empty filter state message
  if (visCount === 0) {
    ctx.fillStyle = theme.textMuted;
    ctx.font = `600 12px "SF Mono", ui-monospace, Menlo, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("NO MATCHING NODES — PRESS ESC TO CLEAR FILTER", state.viewW * 0.5, HDR_H + (state.viewH - HDR_H) * 0.45);
  }

  ctx.restore();

  syncChrome(st, cols);
}

function tick(now) {
  const dt = Math.min(50, Math.max(0, now - state.lastTime));
  state.lastTime = now;

  state.fpsFrames++;
  state.fpsAcc += dt;
  if (state.fpsAcc >= 500) {
    state.fpsDisplay = Math.round((state.fpsFrames * 1000) / state.fpsAcc);
    dom.wasmBadge.textContent = `BLOOD WASM (${state.wasmKB} KB) \u00B7 100K VIRTUALIZED \u00B7 ${state.fpsDisplay} FPS`;
    state.fpsFrames = 0;
    state.fpsAcc = 0;
  }

  renderFrame(dt);
  requestAnimationFrame(tick);
}

function bindEvents() {
  window.addEventListener("resize", resizeCanvas);

  dom.btnTab0.addEventListener("click", () => {
    state.ex.set_tab(0);
    dom.stage.focus();
  });
  dom.btnTab1.addEventListener("click", () => {
    state.ex.set_tab(1);
    dom.stage.focus();
  });
  dom.btnTheme.addEventListener("click", () => {
    const next = state.ex.cycle_theme();
    applyThemeCss(next);
  });
  dom.btnJumpMid.addEventListener("click", () => {
    if (Math.round(readStats()[0]) !== 0) state.ex.set_tab(0);
    state.ex.scroll_to_row(42810);
    state.ex.click_row(42810, 0, 0);
    dom.stage.focus();
  });

  // Live Quick-Filter input -> zero-copy WASM filter buffer
  function applyInputFilter() {
    const raw = dom.filterInput.value.slice(0, 48);
    const enc = encoder.encode(raw);
    const ptr = state.ex.set_filter_buf_ptr();
    new Uint8Array(state.mem.buffer, ptr, 48).set(enc);
    state.ex.apply_filter(enc.length);
  }
  dom.filterInput.addEventListener("input", applyInputFilter);
  dom.btnClearFilter.addEventListener("click", () => {
    dom.filterInput.value = "";
    applyInputFilter();
    state.ex.set_severity_filter(0);
    dom.stage.focus();
  });

  for (const btn of dom.sevBtns) {
    btn.addEventListener("click", () => {
      state.ex.set_severity_filter(Number(btn.dataset.sev));
      dom.stage.focus();
    });
  }

  // Wheel scrolling (vertical + horizontal)
  dom.canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    let dx = e.deltaX;
    let dy = e.deltaY;
    if (e.shiftKey && Math.abs(dx) < 1) {
      dx = dy;
      dy = 0;
    }
    state.ex.scroll_by(dx, dy);
  }, { passive: false });

  // Pointer hover, header sort, column divider drag, row select & tree chevron toggle
  dom.canvas.addEventListener("pointermove", (e) => {
    const rect = dom.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const st = readStats();
    const cols = readCols();
    const scrollX = st[6];

    if (state.resizingCol >= 0) {
      state.ex.drag_resize(e.clientX - state.resizeStartX);
      return;
    }

    const divCol = hitTestDivider(px, py, cols, scrollX);
    state.hoverDivider = divCol;
    state.hoverHeader = hitTestHeaderCol(px, py, cols, scrollX);

    if (divCol >= 0) {
      dom.canvas.style.cursor = "col-resize";
      state.ex.set_hover_row(-1);
    } else if (py >= 0 && py <= HDR_H && state.hoverHeader >= 0) {
      dom.canvas.style.cursor = cols[state.hoverHeader].sortable ? "pointer" : "default";
      state.ex.set_hover_row(-1);
    } else if (py > HDR_H && px < state.viewW) {
      dom.canvas.style.cursor = "default";
      const visRow = Math.floor((py - HDR_H + st[5]) / ROW_H);
      const total = Math.round(st[2]);
      state.ex.set_hover_row(visRow >= 0 && visRow < total ? visRow : -1);
    } else {
      dom.canvas.style.cursor = "default";
      state.ex.set_hover_row(-1);
    }
  });

  dom.canvas.addEventListener("pointerleave", () => {
    if (state.resizingCol < 0) {
      state.hoverDivider = -1;
      state.hoverHeader = -1;
      state.ex.set_hover_row(-1);
    }
  });

  dom.canvas.addEventListener("pointerdown", (e) => {
    dom.stage.focus();
    const rect = dom.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const st = readStats();
    const cols = readCols();
    const scrollX = st[6];

    // Divider drag
    const divCol = hitTestDivider(px, py, cols, scrollX);
    if (divCol >= 0) {
      e.preventDefault();
      state.resizingCol = divCol;
      state.resizeStartX = e.clientX;
      state.ex.start_resize(divCol);
      dom.canvas.setPointerCapture(e.pointerId);
      return;
    }

    // Header sort click
    const hCol = hitTestHeaderCol(px, py, cols, scrollX);
    if (hCol >= 0) {
      state.ex.click_header(hCol);
      return;
    }

    // Body row click
    if (py > HDR_H && px < state.viewW) {
      const visIdx = Math.floor((py - HDR_H + st[5]) / ROW_H);
      const total = Math.round(st[2]);
      if (visIdx >= 0 && visIdx < total) {
        // Check if clicking a Tree View chevron
        const first = Math.round(st[3]);
        const slot = visIdx - first;
        if (Math.round(st[0]) === 1 && slot >= 0 && slot < Math.round(st[4])) {
          const row = readRow(slot);
          const chevX = 12 + row.depth * 18;
          if (row.hasChildren && px >= chevX - 6 && px <= chevX + 18) {
            state.ex.toggle_tree_row(visIdx);
            return;
          }
        }
        state.ex.click_row(visIdx, e.shiftKey ? 1 : 0, (e.metaKey || e.ctrlKey) ? 1 : 0);
      }
    }
  });

  dom.canvas.addEventListener("pointerup", (e) => {
    if (state.resizingCol >= 0) {
      state.resizingCol = -1;
      state.ex.end_resize();
      if (dom.canvas.hasPointerCapture(e.pointerId)) {
        dom.canvas.releasePointerCapture(e.pointerId);
      }
    }
  });

  dom.canvas.addEventListener("dblclick", (e) => {
    const rect = dom.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const st = readStats();
    const cols = readCols();
    const divCol = hitTestDivider(px, py, cols, st[6]);
    if (divCol >= 0) {
      state.ex.autofit_col(divCol);
      return;
    }
    if (Math.round(st[0]) === 1 && py > HDR_H) {
      const visIdx = Math.floor((py - HDR_H + st[5]) / ROW_H);
      if (visIdx >= 0 && visIdx < Math.round(st[2])) {
        state.ex.toggle_tree_row(visIdx);
      }
    }
  });

  // Vertical 100K scrollbar scrubbing
  function scrubVertical(clientY) {
    const rect = dom.vTrack.getBoundingClientRect();
    const thumbH = dom.vThumb.getBoundingClientRect().height;
    const avail = Math.max(1, rect.height - thumbH);
    const ratio = Math.max(0, Math.min(1, (clientY - rect.top - state.vDragOffset) / avail));
    state.ex.scroll_to_ratio(ratio);
    const st = readStats();
    dom.scrubHud.textContent = `ROW #${fmtInt(st[3])} / ${fmtInt(st[2])}`;
    const hudTop = HDR_H + Math.max(8, Math.min(rect.height - 32, ratio * avail));
    dom.scrubHud.style.top = `${hudTop}px`;
    dom.scrubHud.classList.add("is-open");
  }

  dom.vTrack.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const thumbRect = dom.vThumb.getBoundingClientRect();
    if (e.target === dom.vThumb) {
      state.vDragOffset = e.clientY - thumbRect.top;
    } else {
      state.vDragOffset = thumbRect.height * 0.5;
    }
    state.vDragging = true;
    dom.vTrack.setPointerCapture(e.pointerId);
    scrubVertical(e.clientY);
  });

  dom.vTrack.addEventListener("pointermove", (e) => {
    if (state.vDragging) scrubVertical(e.clientY);
  });

  dom.vTrack.addEventListener("pointerup", (e) => {
    if (state.vDragging) {
      state.vDragging = false;
      dom.scrubHud.classList.remove("is-open");
      if (dom.vTrack.hasPointerCapture(e.pointerId)) {
        dom.vTrack.releasePointerCapture(e.pointerId);
      }
    }
  });

  // Horizontal scrollbar scrubbing
  function scrubHorizontal(clientX) {
    const rect = dom.hTrack.getBoundingClientRect();
    const thumbW = dom.hThumb.getBoundingClientRect().width;
    const avail = Math.max(1, rect.width - thumbW);
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left - state.hDragOffset) / avail));
    const st = readStats();
    const targetX = ratio * st[8];
    state.ex.scroll_by(targetX - st[6], 0);
  }

  dom.hTrack.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const thumbRect = dom.hThumb.getBoundingClientRect();
    state.hDragOffset = e.target === dom.hThumb ? e.clientX - thumbRect.left : thumbRect.width * 0.5;
    state.hDragging = true;
    dom.hTrack.setPointerCapture(e.pointerId);
    scrubHorizontal(e.clientX);
  });

  dom.hTrack.addEventListener("pointermove", (e) => {
    if (state.hDragging) scrubHorizontal(e.clientX);
  });

  dom.hTrack.addEventListener("pointerup", (e) => {
    if (state.hDragging) {
      state.hDragging = false;
      if (dom.hTrack.hasPointerCapture(e.pointerId)) {
        dom.hTrack.releasePointerCapture(e.pointerId);
      }
    }
  });

  // Keyboard navigation & studio shortcuts
  window.addEventListener("keydown", (e) => {
    const inFilter = document.activeElement === dom.filterInput;
    if (inFilter) {
      if (e.key === "Escape") {
        if (dom.filterInput.value) {
          dom.filterInput.value = "";
          applyInputFilter();
        }
        dom.stage.focus();
      } else if (e.key === "Enter" || e.key === "ArrowDown") {
        e.preventDefault();
        dom.stage.focus();
      }
      return;
    }

    if (e.key === "/" && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      dom.filterInput.focus();
      dom.filterInput.select();
      return;
    }
    if (e.key === "1") {
      state.ex.set_tab(0);
      return;
    }
    if (e.key === "2") {
      state.ex.set_tab(1);
      return;
    }
    if (e.key === "t" || e.key === "T") {
      const next = state.ex.cycle_theme();
      applyThemeCss(next);
      return;
    }

    const shiftBit = e.shiftKey ? 16 : 0;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      state.ex.key_nav(0 | shiftBit);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      state.ex.key_nav(1 | shiftBit);
    } else if (e.key === "PageUp") {
      e.preventDefault();
      state.ex.key_nav(2 | shiftBit);
    } else if (e.key === "PageDown") {
      e.preventDefault();
      state.ex.key_nav(3 | shiftBit);
    } else if (e.key === "Home") {
      e.preventDefault();
      state.ex.key_nav(4 | shiftBit);
    } else if (e.key === "End") {
      e.preventDefault();
      state.ex.key_nav(5 | shiftBit);
    } else if ((e.key === " " || e.key === "Enter") && Math.round(readStats()[0]) === 1) {
      e.preventDefault();
      const active = Math.round(readStats()[15]);
      state.ex.toggle_tree_row(active);
    }
  });
}

async function boot() {
  const resp = await fetch("./datagrid_studio.wasm");
  if (!resp.ok) throw new Error(`Failed to load datagrid_studio.wasm: ${resp.status}`);
  const bytes = await resp.arrayBuffer();
  state.wasmKB = (bytes.byteLength / 1024).toFixed(1);
  dom.wasmBadge.textContent = `BLOOD WASM (${state.wasmKB} KB) \u00B7 100K VIRTUALIZED \u00B7 60 FPS`;

  const { instance } = await WebAssembly.instantiate(bytes, {});
  state.ex = instance.exports;
  state.mem = instance.exports.memory;

  state.ex.init_table();
  applyThemeCss(0);
  resizeCanvas();
  bindEvents();
  dom.stage.focus();
  requestAnimationFrame(tick);
}

boot().catch((err) => {
  dom.wasmBadge.textContent = `WASM ERROR: ${err.message}`;
  console.error(err);
});
