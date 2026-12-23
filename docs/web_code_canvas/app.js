// Code Canvas 100K — Freestanding Blood 0.0.19 WASM + WebGPU/Canvas2D Virtualized Editor
// Zero external dependencies, zero CDN links, zero build step.

const ROW_STRIDE = 400;
const MINIMAP_BINS = 128;
const MINIMAP_W = 92;
const TOP_PAD_PX = 10;
const TEXT_PAD_X = 14;

const THEMES = [
  {
    name: "OBSIDIAN CODE",
    scheme: "dark",
    css: {
      bg: "#0b0f17", chrome: "#0f1521", chromeHi: "#161f30",
      border: "#233047", borderHi: "#38bdf8", text: "#e6edf7",
      muted: "#8294b0", accent: "#38bdf8", emerald: "#22e695",
      amber: "#f59e0b", crimson: "#f43f5e"
    },
    bgRgb: [0.043, 0.059, 0.090],
    gridRgb: [0.145, 0.205, 0.310],
    accentRgb: [0.220, 0.741, 0.973],
    errRgb: [0.957, 0.247, 0.369],
    warnRgb: [0.961, 0.620, 0.043],
    matchRgb: [0.133, 0.902, 0.584],
    gutterBg: "rgba(13, 19, 31, 0.94)",
    gutterLine: "#1f2b40",
    gutterNum: "#556887",
    gutterNumActive: "#38bdf8",
    activeLineBg: "rgba(56, 189, 248, 0.08)",
    selBg: "rgba(56, 189, 248, 0.26)",
    matchBg: "rgba(245, 158, 11, 0.24)",
    matchActiveBg: "rgba(34, 230, 149, 0.34)",
    matchActiveBorder: "#22e695",
    caretColor: "#22e695",
    caretGlow: "rgba(34, 230, 149, 0.55)",
    badgeBg: { 7: "rgba(244, 63, 94, 0.20)", 8: "rgba(245, 158, 11, 0.20)", 9: "rgba(34, 230, 149, 0.16)" },
    tokens: [
      "#e2ebf8", // 0 Plain
      "#38bdf8", // 1 Keyword
      "#c084fc", // 2 TypeName
      "#4ade80", // 3 StringLit
      "#fbbf24", // 4 NumberLit
      "#64748b", // 5 Comment
      "#94a3b8", // 6 Operator
      "#fb7185", // 7 ErrorTag
      "#fbbf24", // 8 WarnTag
      "#34d399", // 9 InfoTag
      "#ffffff"  // 10 MatchHighlight
    ]
  },
  {
    name: "PAPER EDITORIAL",
    scheme: "light",
    css: {
      bg: "#f7f4ee", chrome: "#eee9df", chromeHi: "#e4ddd0",
      border: "#cfc5b4", borderHi: "#1d4ed8", text: "#1c2431",
      muted: "#5f6b7d", accent: "#1d4ed8", emerald: "#047857",
      amber: "#b45309", crimson: "#be123c"
    },
    bgRgb: [0.969, 0.957, 0.933],
    gridRgb: [0.800, 0.765, 0.706],
    accentRgb: [0.114, 0.306, 0.847],
    errRgb: [0.745, 0.071, 0.235],
    warnRgb: [0.706, 0.325, 0.035],
    matchRgb: [0.016, 0.471, 0.341],
    gutterBg: "rgba(238, 233, 223, 0.94)",
    gutterLine: "#d2c8b8",
    gutterNum: "#8792a2",
    gutterNumActive: "#1d4ed8",
    activeLineBg: "rgba(29, 78, 216, 0.075)",
    selBg: "rgba(29, 78, 216, 0.18)",
    matchBg: "rgba(217, 119, 6, 0.22)",
    matchActiveBg: "rgba(4, 120, 87, 0.24)",
    matchActiveBorder: "#047857",
    caretColor: "#1d4ed8",
    caretGlow: "rgba(29, 78, 216, 0.35)",
    badgeBg: { 7: "rgba(190, 18, 60, 0.12)", 8: "rgba(180, 83, 9, 0.13)", 9: "rgba(4, 120, 87, 0.12)" },
    tokens: [
      "#1c2431", // 0 Plain
      "#1d4ed8", // 1 Keyword
      "#0f766e", // 2 TypeName
      "#15803d", // 3 StringLit
      "#b45309", // 4 NumberLit
      "#788292", // 5 Comment
      "#475569", // 6 Operator
      "#be123c", // 7 ErrorTag
      "#b45309", // 8 WarnTag
      "#047857", // 9 InfoTag
      "#0f172a"  // 10 MatchHighlight
    ]
  },
  {
    name: "AMBER TERMINAL",
    scheme: "dark",
    css: {
      bg: "#0e0a05", chrome: "#161008", chromeHi: "#21170b",
      border: "#3f2b14", borderHi: "#ffb347", text: "#ffdfb0",
      muted: "#a9824f", accent: "#ffb347", emerald: "#ffd166",
      amber: "#ff9f1c", crimson: "#ff5c5c"
    },
    bgRgb: [0.055, 0.039, 0.020],
    gridRgb: [0.247, 0.169, 0.078],
    accentRgb: [1.000, 0.702, 0.278],
    errRgb: [1.000, 0.361, 0.361],
    warnRgb: [1.000, 0.624, 0.110],
    matchRgb: [1.000, 0.851, 0.400],
    gutterBg: "rgba(20, 14, 7, 0.94)",
    gutterLine: "#362410",
    gutterNum: "#7a5b32",
    gutterNumActive: "#ffb347",
    activeLineBg: "rgba(255, 179, 71, 0.09)",
    selBg: "rgba(255, 179, 71, 0.26)",
    matchBg: "rgba(255, 159, 28, 0.24)",
    matchActiveBg: "rgba(255, 209, 102, 0.36)",
    matchActiveBorder: "#ffd166",
    caretColor: "#ffb347",
    caretGlow: "rgba(255, 179, 71, 0.65)",
    badgeBg: { 7: "rgba(255, 92, 92, 0.22)", 8: "rgba(255, 159, 28, 0.22)", 9: "rgba(255, 209, 102, 0.16)" },
    tokens: [
      "#ffdfb0", // 0 Plain
      "#ffb347", // 1 Keyword
      "#ffe082", // 2 TypeName
      "#f6c177", // 3 StringLit
      "#ff9f1c", // 4 NumberLit
      "#8c683a", // 5 Comment
      "#c99755", // 6 Operator
      "#ff6b6b", // 7 ErrorTag
      "#ffb347", // 8 WarnTag
      "#ffd166", // 9 InfoTag
      "#ffffff"  // 10 MatchHighlight
    ]
  }
];

const BACKDROP_WGSL = /* wgsl */ `
struct Uniforms {
  viewport: vec2<f32>,
  caret: vec2<f32>,
  scroll_info: vec4<f32>, // ratio, thumb_h_ratio, gutter_w, minimap_w
  time_theme: vec4<f32>,  // time_s, theme_id, is_logs, row_h
  bg_col: vec4<f32>,
  grid_col: vec4<f32>,
  accent_col: vec4<f32>,
  err_col: vec4<f32>,
  warn_col: vec4<f32>,
  match_col: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> minimap: array<vec4<f32>>;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VSOut {
  var p = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -3.0),
    vec2<f32>( 3.0,  1.0),
    vec2<f32>(-1.0,  1.0)
  );
  var out: VSOut;
  out.pos = vec4<f32>(p[vid], 0.0, 1.0);
  out.uv = vec2<f32>((p[vid].x + 1.0) * 0.5, (1.0 - p[vid].y) * 0.5);
  return out;
}

@fragment
fn fs_main(in: VSOut) -> @location(0) vec4<f32> {
  let px = in.uv * u.viewport;
  var col = u.bg_col.rgb;

  let mm_x = u.viewport.x - u.scroll_info.w;
  if (px.x < mm_x) {
    // Subtle precision dot-grid + caret radial energy
    let g = fract(px / 22.0) - vec2<f32>(0.5);
    let dot_a = smoothstep(0.08, 0.02, length(g)) * 0.22;
    col = mix(col, u.grid_col.rgb, dot_a);

    let d_caret = length((px - u.caret) * vec2<f32>(0.55, 1.35));
    let glow = exp(-d_caret * 0.0085) * select(0.11, 0.05, u.time_theme.y > 0.5 && u.time_theme.y < 1.5);
    col = mix(col, u.accent_col.rgb, clamp(glow, 0.0, 0.22));
  } else {
    // GPU-rendered 128-bin minimap with density, severity & search match ticks
    let local_x = (px.x - mm_x) / max(u.scroll_info.w, 1.0);
    let bin_f = clamp(in.uv.y * 128.0, 0.0, 127.999);
    let bin = u32(bin_f);
    let m = minimap[bin]; // density, err, warn, match

    col = mix(col, u.grid_col.rgb, 0.16);
    if (px.x - mm_x < 1.2) {
      return vec4<f32>(u.grid_col.rgb, 1.0);
    }

    // Code/log density bar
    let bar_w = 0.08 + m.x * 0.62;
    if (local_x > 0.08 && local_x < bar_w) {
      let stripe = step(0.28, fract(bin_f));
      col = mix(col, u.grid_col.rgb * 1.45, 0.42 * stripe);
    }
    // Severity & match edge ticks
    if (local_x > 0.72 && local_x < 0.85) {
      if (m.y > 0.01) {
        col = mix(col, u.err_col.rgb, clamp(0.45 + m.y * 1.8, 0.0, 1.0));
      } else if (m.z > 0.01) {
        col = mix(col, u.warn_col.rgb, clamp(0.35 + m.z * 1.4, 0.0, 1.0));
      }
    }
    if (local_x > 0.86 && m.w > 0.01) {
      col = mix(col, u.match_col.rgb, clamp(0.65 + m.w, 0.0, 1.0));
    }

    // Active viewport scrubber thumb
    let thumb_h = clamp(u.scroll_info.y, 0.032, 1.0);
    let thumb_y0 = u.scroll_info.x * (1.0 - thumb_h);
    let thumb_y1 = thumb_y0 + thumb_h;
    if (in.uv.y >= thumb_y0 && in.uv.y <= thumb_y1) {
      col = mix(col, u.accent_col.rgb, 0.16);
      let edge_y = min(abs(in.uv.y - thumb_y0), abs(in.uv.y - thumb_y1)) * u.viewport.y;
      if (edge_y < 1.4 || local_x < 0.04) {
        col = mix(col, u.accent_col.rgb, 0.85);
      }
    }
  }
  return vec4<f32>(col, 1.0);
}
`;

const decoder = new TextDecoder();
const encoder = new TextEncoder();

const dom = {
  stage: document.getElementById("stage"),
  gpuCanvas: document.getElementById("gpu-canvas"),
  textCanvas: document.getElementById("text-canvas"),
  themeLabel: document.getElementById("theme-label"),
  techBadge: document.getElementById("tech-badge"),
  btnTabCode: document.getElementById("btn-tab-code"),
  btnTabLogs: document.getElementById("btn-tab-logs"),
  btnTheme: document.getElementById("btn-theme"),
  btnFind: document.getElementById("btn-find"),
  btnAutoScroll: document.getElementById("btn-autoscroll"),
  btnUndo: document.getElementById("btn-undo"),
  btnRedo: document.getElementById("btn-redo"),
  findBar: document.getElementById("find-bar"),
  findInput: document.getElementById("find-input"),
  findCount: document.getElementById("find-count"),
  btnPrevMatch: document.getElementById("btn-prev-match"),
  btnNextMatch: document.getElementById("btn-next-match"),
  btnCloseFind: document.getElementById("btn-close-find"),
  minimapTip: document.getElementById("minimap-tip"),
  stMode: document.getElementById("st-mode"),
  stLn: document.getElementById("st-ln"),
  stCol: document.getElementById("st-col"),
  stLines: document.getElementById("st-lines"),
  stErr: document.getElementById("st-err"),
  stWarn: document.getElementById("st-warn"),
  stBackend: document.getElementById("st-backend"),
  stInput: document.getElementById("st-input")
};

let ex = null;
let mem = null;
let wasmKB = "46.3";
let gpu = null;
let backendName = "CANVAS2D";
let draggingSelect = false;
let draggingMinimap = false;
let editFocus = true;
let lastFrameMs = performance.now();
let fpsEma = 60;
let lastHudMs = 0;

const f32 = (ptr, len) => new Float32Array(mem.buffer, ptr, len);
const u32 = (ptr, len) => new Uint32Array(mem.buffer, ptr, len);
const u8 = (ptr, len) => new Uint8Array(mem.buffer, ptr, len);

function applyCssTheme(themeIdx) {
  const th = THEMES[themeIdx] || THEMES[0];
  const r = document.documentElement.style;
  r.colorScheme = th.scheme;
  r.setProperty("--bg", th.css.bg);
  r.setProperty("--chrome", th.css.chrome);
  r.setProperty("--chrome-hi", th.css.chromeHi);
  r.setProperty("--border", th.css.border);
  r.setProperty("--border-hi", th.css.borderHi);
  r.setProperty("--text", th.css.text);
  r.setProperty("--muted", th.css.muted);
  r.setProperty("--accent", th.css.accent);
  r.setProperty("--emerald", th.css.emerald);
  r.setProperty("--amber", th.css.amber);
  r.setProperty("--crimson", th.css.crimson);
  dom.themeLabel.textContent = `// ${th.name}`;
}

async function initWebGPU(canvas) {
  if (!navigator.gpu) return null;
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    const ctx = canvas.getContext("webgpu");
    if (!ctx) return null;
    const format = navigator.gpu.getPreferredCanvasFormat();
    ctx.configure({ device, format, alphaMode: "opaque" });

    const shader = device.createShaderModule({ code: BACKDROP_WGSL });
    const pipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: { module: shader, entryPoint: "vs_main" },
      fragment: { module: shader, entryPoint: "fs_main", targets: [{ format }] },
      primitive: { topology: "triangle-list" }
    });

    const uniformBuf = device.createBuffer({
      size: 160, // 40 f32
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    const minimapBuf = device.createBuffer({
      size: MINIMAP_BINS * 16,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    });
    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: { buffer: minimapBuf } }
      ]
    });
    return { device, ctx, pipeline, uniformBuf, minimapBuf, bindGroup, uniformData: new Float32Array(40) };
  } catch {
    return null;
  }
}

function renderBackdropFallback(ctx, w, h, stats, caret, minimap, th) {
  ctx.fillStyle = th.css.bg;
  ctx.fillRect(0, 0, w, h);

  const mmX = w - MINIMAP_W;
  // Subtle caret ambient aura
  const gr = ctx.createRadialGradient(caret[2], caret[3] + 11, 2, caret[2], caret[3] + 11, 180);
  gr.addColorStop(0, th.scheme === "light" ? "rgba(29,78,216,0.06)" : "rgba(56,189,248,0.10)");
  gr.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, mmX, h);

  // Minimap background & separator
  ctx.fillStyle = th.gutterBg;
  ctx.fillRect(mmX, 0, MINIMAP_W, h);
  ctx.fillStyle = th.gutterLine;
  ctx.fillRect(mmX, 0, 1, h);

  const binH = h / MINIMAP_BINS;
  for (let b = 0; b < MINIMAP_BINS; b++) {
    const dens = minimap[b * 4 + 0];
    const err = minimap[b * 4 + 1];
    const warn = minimap[b * 4 + 2];
    const match = minimap[b * 4 + 3];
    const y = b * binH;
    const bh = Math.max(1.2, binH - 0.8);
    if (dens > 0.02) {
      ctx.fillStyle = th.gutterLine;
      ctx.fillRect(mmX + 7, y, Math.max(4, dens * (MINIMAP_W - 30)), bh);
    }
    if (err > 0.01) {
      ctx.fillStyle = th.css.crimson;
      ctx.fillRect(mmX + MINIMAP_W - 22, y, 9, Math.max(1.8, bh));
    } else if (warn > 0.01) {
      ctx.fillStyle = th.css.amber;
      ctx.fillRect(mmX + MINIMAP_W - 22, y, 7, Math.max(1.5, bh));
    }
    if (match > 0.01) {
      ctx.fillStyle = th.css.emerald;
      ctx.fillRect(mmX + MINIMAP_W - 10, y, 8, Math.max(2, bh));
    }
  }

  // Minimap viewport thumb
  const maxScroll = Math.max(1, stats[7]);
  const ratio = Math.max(0, Math.min(1, stats[5] / maxScroll));
  const thumbH = Math.max(22, Math.min(h, (stats[9] / (stats[2] * stats[10] + TOP_PAD_PX * 2)) * h));
  const thumbY = ratio * (h - thumbH);
  ctx.fillStyle = th.activeLineBg;
  ctx.fillRect(mmX + 1, thumbY, MINIMAP_W - 2, thumbH);
  ctx.strokeStyle = th.css.accent;
  ctx.lineWidth = 1;
  ctx.strokeRect(mmX + 1.5, thumbY + 0.5, MINIMAP_W - 3, thumbH - 1);
}

function renderWebGPU(w, h, dpr, stats, caret, minimap, th) {
  const maxScroll = Math.max(1, stats[7]);
  const ratio = Math.max(0, Math.min(1, stats[5] / maxScroll));
  const thumbHRatio = Math.max(0.032, Math.min(1, stats[9] / (stats[2] * stats[10] + TOP_PAD_PX * 2)));

  const ud = gpu.uniformData;
  ud[0] = w * dpr; ud[1] = h * dpr;
  ud[2] = caret[2] * dpr; ud[3] = (caret[3] + stats[10] * 0.5) * dpr;
  ud[4] = ratio; ud[5] = thumbHRatio; ud[6] = stats[12] * dpr; ud[7] = MINIMAP_W * dpr;
  ud[8] = stats[19]; ud[9] = stats[1]; ud[10] = stats[0]; ud[11] = stats[10] * dpr;
  ud[12] = th.bgRgb[0]; ud[13] = th.bgRgb[1]; ud[14] = th.bgRgb[2]; ud[15] = 1;
  ud[16] = th.gridRgb[0]; ud[17] = th.gridRgb[1]; ud[18] = th.gridRgb[2]; ud[19] = 1;
  ud[20] = th.accentRgb[0]; ud[21] = th.accentRgb[1]; ud[22] = th.accentRgb[2]; ud[23] = 1;
  ud[24] = th.errRgb[0]; ud[25] = th.errRgb[1]; ud[26] = th.errRgb[2]; ud[27] = 1;
  ud[28] = th.warnRgb[0]; ud[29] = th.warnRgb[1]; ud[30] = th.warnRgb[2]; ud[31] = 1;
  ud[32] = th.matchRgb[0]; ud[33] = th.matchRgb[1]; ud[34] = th.matchRgb[2]; ud[35] = 1;

  gpu.device.queue.writeBuffer(gpu.uniformBuf, 0, ud);
  gpu.device.queue.writeBuffer(gpu.minimapBuf, 0, minimap);

  const enc = gpu.device.createCommandEncoder();
  const pass = enc.beginRenderPass({
    colorAttachments: [{
      view: gpu.ctx.getCurrentTexture().createView(),
      loadOp: "clear",
      storeOp: "store",
      clearValue: { r: th.bgRgb[0], g: th.bgRgb[1], b: th.bgRgb[2], a: 1 }
    }]
  });
  pass.setPipeline(gpu.pipeline);
  pass.setBindGroup(0, gpu.bindGroup);
  pass.draw(3, 1, 0, 0);
  pass.end();
  gpu.device.queue.submit([enc.finish()]);
}

function renderEditorText(ctx, w, h, stats, caret, th) {
  ctx.clearRect(0, 0, w, h);

  const rowH = stats[10];
  const charW = stats[11];
  const gutterW = stats[12];
  const scrollY = stats[5];
  const visCount = ex.get_visible_row_count();
  const rowsPtr = ex.get_viewport_rows_ptr();
  const editorW = w - MINIMAP_W;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, editorW, h);
  ctx.clip();

  // Gutter panel
  ctx.fillStyle = th.gutterBg;
  ctx.fillRect(0, 0, gutterW, h);
  ctx.fillStyle = th.gutterLine;
  ctx.fillRect(gutterW, 0, 1, h);

  ctx.font = `13.5px "SF Mono", ui-monospace, "Cascadia Mono", Menlo, Monaco, Consolas, monospace`;
  ctx.textBaseline = "middle";

  const textX0 = gutterW + TEXT_PAD_X;
  const caretLine = Math.round(caret[0]);

  for (let r = 0; r < visCount; r++) {
    const base = rowsPtr + r * ROW_STRIDE;
    const hdr = u32(base, 4);
    const lineIdx = hdr[0];
    const len = hdr[1];
    const rowFlags = hdr[3];
    const y = TOP_PAD_PX + lineIdx * rowH - scrollY;
    if (y + rowH < -4 || y > h + 4) continue;

    // Active line band
    if ((rowFlags & 1) !== 0 || lineIdx === caretLine) {
      ctx.fillStyle = th.activeLineBg;
      ctx.fillRect(gutterW + 1, y, editorW - gutterW - 1, rowH);
      ctx.fillStyle = th.css.accent;
      ctx.fillRect(0, y, 2.5, rowH);
    }

    // Gutter line number
    ctx.textAlign = "right";
    ctx.fillStyle = lineIdx === caretLine ? th.gutterNumActive : th.gutterNum;
    ctx.fillText(String(lineIdx + 1), gutterW - 10, y + rowH * 0.52);

    if (len === 0) continue;

    const chars = u8(base + 16, len);
    const toks = u8(base + 144, len);
    const flags = u8(base + 272, len);

    // Background passes: selection, search matches, severity badges
    let i = 0;
    while (i < len) {
      const fl = flags[i];
      if (fl === 0) { i++; continue; }
      let j = i + 1;
      while (j < len && flags[j] === fl && toks[j] === toks[i]) j++;
      const rx = textX0 + i * charW;
      const rw = (j - i) * charW;
      if ((fl & 8) !== 0 && th.badgeBg[toks[i]]) {
        ctx.fillStyle = th.badgeBg[toks[i]];
        ctx.fillRect(rx - 2, y + 2.5, rw + 4, rowH - 5);
      }
      if ((fl & 1) !== 0) {
        ctx.fillStyle = th.selBg;
        ctx.fillRect(rx, y + 1, rw, rowH - 2);
      }
      if ((fl & 2) !== 0) {
        ctx.fillStyle = th.matchActiveBg;
        ctx.fillRect(rx - 1, y + 2, rw + 2, rowH - 4);
        ctx.strokeStyle = th.matchActiveBorder;
        ctx.lineWidth = 1;
        ctx.strokeRect(rx - 0.5, y + 2.5, rw + 1, rowH - 5);
      } else if ((fl & 4) !== 0) {
        ctx.fillStyle = th.matchBg;
        ctx.fillRect(rx, y + 2.5, rw, rowH - 5);
      }
      i = j;
    }

    // Tokenized text runs (grouped by TokenKind for minimal fillText calls)
    ctx.textAlign = "left";
    const lineStr = decoder.decode(chars);
    let c = 0;
    while (c < len) {
      const tk = toks[c];
      let end = c + 1;
      while (end < len && toks[end] === tk) end++;
      const seg = lineStr.slice(c, end);
      ctx.fillStyle = th.tokens[tk] || th.tokens[0];
      if (tk === 7 || tk === 8 || tk === 9 || tk === 1) {
        ctx.font = `600 13.5px "SF Mono", ui-monospace, "Cascadia Mono", Menlo, Monaco, Consolas, monospace`;
      } else {
        ctx.font = `400 13.5px "SF Mono", ui-monospace, "Cascadia Mono", Menlo, Monaco, Consolas, monospace`;
      }
      ctx.fillText(seg, textX0 + c * charW, y + rowH * 0.52);
      c = end;
    }
  }

  // Smooth spring caret (drawn with subtle bloom)
  const cx = caret[2];
  const cy = caret[3];
  const alpha = caret[6];
  if (cy >= -rowH && cy <= h + rowH) {
    ctx.save();
    ctx.globalAlpha = editFocus ? alpha : alpha * 0.45;
    ctx.shadowColor = th.caretGlow;
    ctx.shadowBlur = 10;
    ctx.fillStyle = th.caretColor;
    ctx.fillRect(Math.round(cx), cy + 2, 2.2, rowH - 4);
    ctx.restore();
  }

  ctx.restore();
}

function syncHud(stats, caret, now) {
  const tab = Math.round(stats[0]);
  const totalLines = Math.round(stats[2]);
  const matchCount = Math.round(stats[14]);
  const activeMatch = Math.round(stats[15]);
  const undoDepth = Math.round(stats[16]);
  const redoDepth = Math.round(stats[17]);
  const autoScroll = stats[18] > 0.5;

  dom.btnTabCode.classList.toggle("is-active", tab === 0);
  dom.btnTabLogs.classList.toggle("is-active", tab === 1);
  dom.btnAutoScroll.classList.toggle("is-active", autoScroll);
  dom.btnUndo.disabled = tab !== 0 || undoDepth === 0;
  dom.btnRedo.disabled = tab !== 0 || redoDepth === 0;

  dom.stMode.textContent = tab === 0 ? "BLOOD + WGSL" : "100K TELEMETRY";
  dom.stLn.textContent = (Math.round(caret[0]) + 1).toLocaleString();
  dom.stCol.textContent = String(Math.round(caret[1]) + 1);
  dom.stLines.textContent = totalLines.toLocaleString();
  dom.stErr.textContent = Math.round(stats[20]).toLocaleString();
  dom.stWarn.textContent = Math.round(stats[21]).toLocaleString();
  dom.stBackend.textContent = backendName;
  dom.stInput.textContent = tab === 1 ? "NAV" : (editFocus ? "EDIT" : "CMD");

  if (dom.findBar.classList.contains("open")) {
    if (dom.findInput.value.length === 0) {
      dom.findCount.textContent = "0 matches";
    } else if (matchCount === 0) {
      dom.findCount.textContent = "0 matches";
    } else {
      dom.findCount.textContent = `${activeMatch + 1} / ${matchCount.toLocaleString()}`;
    }
  }

  if (now - lastHudMs > 220) {
    lastHudMs = now;
    const fps = Math.max(1, Math.min(120, Math.round(fpsEma)));
    dom.techBadge.textContent = `BLOOD WASM (${wasmKB} KB) \u00B7 100K VIRTUALIZED \u00B7 ${fps} FPS`;
  }
}

function openFindBar() {
  dom.findBar.classList.add("open");
  dom.btnFind.classList.add("is-active");
  dom.findInput.focus();
  dom.findInput.select();
}

function closeFindBar() {
  dom.findBar.classList.remove("open");
  dom.btnFind.classList.remove("is-active");
  dom.stage.focus();
}

function runFindQuery(q) {
  const bytes = encoder.encode(q).slice(0, 63);
  u8(ex.set_search_buf_ptr(), 64).set(bytes);
  ex.apply_search(bytes.length);
}

function resizeCanvases() {
  const rect = dom.stage.getBoundingClientRect();
  const w = Math.max(240, Math.round(rect.width));
  const h = Math.max(160, Math.round(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  for (const cv of [dom.gpuCanvas, dom.textCanvas]) {
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
    }
  }
  if (ex) ex.set_viewport(w - MINIMAP_W, h);
}

function minimapScrub(clientY) {
  const rect = dom.stage.getBoundingClientRect();
  const y = Math.max(0, Math.min(rect.height, clientY - rect.top));
  const r = rect.height > 0 ? y / rect.height : 0;
  ex.scroll_to_ratio(r);
  const stats = f32(ex.get_stats_ptr(), 32);
  const ln = Math.min(Math.round(stats[2]), Math.max(1, Math.round(r * stats[2]) + 1));
  dom.minimapTip.textContent = `LINE #${ln.toLocaleString()}`;
  dom.minimapTip.style.top = `${Math.max(8, Math.min(rect.height - 28, y - 10))}px`;
  dom.minimapTip.classList.add("visible");
}

async function boot() {
  const resp = await fetch("./code_canvas.wasm");
  const wasmBytes = await resp.arrayBuffer();
  wasmKB = (wasmBytes.byteLength / 1024).toFixed(1);
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  ex = instance.exports;
  mem = ex.memory;
  ex.init_editor();

  resizeCanvases();
  gpu = await initWebGPU(dom.gpuCanvas);
  backendName = gpu ? "WEBGPU" : "CANVAS2D";
  applyCssTheme(0);

  // Measure actual monospace glyph advance so click-to-caret matches DPR font metrics
  const textCtx = dom.textCanvas.getContext("2d");
  const fallbackCtx = gpu ? null : dom.gpuCanvas.getContext("2d");

  // Wire toolbar buttons
  dom.btnTabCode.addEventListener("click", () => { ex.set_tab(0); editFocus = true; dom.stage.focus(); });
  dom.btnTabLogs.addEventListener("click", () => { ex.set_tab(1); dom.stage.focus(); });
  dom.btnTheme.addEventListener("click", () => { applyCssTheme(ex.cycle_theme()); dom.stage.focus(); });
  dom.btnFind.addEventListener("click", () => {
    if (dom.findBar.classList.contains("open")) closeFindBar();
    else openFindBar();
  });
  dom.btnAutoScroll.addEventListener("click", () => { ex.toggle_auto_scroll(); dom.stage.focus(); });
  dom.btnUndo.addEventListener("click", () => { ex.undo(); dom.stage.focus(); });
  dom.btnRedo.addEventListener("click", () => { ex.redo(); dom.stage.focus(); });

  // Find bar events
  dom.findInput.addEventListener("input", () => runFindQuery(dom.findInput.value));
  dom.findInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (e.shiftKey) ex.prev_match();
      else ex.next_match();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeFindBar();
    }
  });
  dom.btnNextMatch.addEventListener("click", () => ex.next_match());
  dom.btnPrevMatch.addEventListener("click", () => ex.prev_match());
  dom.btnCloseFind.addEventListener("click", closeFindBar);

  // Pointer & wheel interaction
  dom.textCanvas.addEventListener("pointerdown", (e) => {
    dom.stage.focus();
    const rect = dom.stage.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    dom.textCanvas.setPointerCapture(e.pointerId);
    if (px >= rect.width - MINIMAP_W) {
      draggingMinimap = true;
      minimapScrub(e.clientY);
    } else {
      draggingSelect = true;
      editFocus = true;
      ex.click_at(px, py, e.shiftKey ? 1 : 0);
    }
  });

  dom.textCanvas.addEventListener("pointermove", (e) => {
    const rect = dom.stage.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    if (draggingMinimap) {
      minimapScrub(e.clientY);
      return;
    }
    if (px >= rect.width - MINIMAP_W) {
      dom.textCanvas.style.cursor = "ns-resize";
      const r = Math.max(0, Math.min(1, py / Math.max(1, rect.height)));
      const stats = f32(ex.get_stats_ptr(), 32);
      const ln = Math.min(Math.round(stats[2]), Math.max(1, Math.round(r * stats[2]) + 1));
      dom.minimapTip.textContent = `LINE #${ln.toLocaleString()}`;
      dom.minimapTip.style.top = `${Math.max(8, Math.min(rect.height - 28, py - 10))}px`;
      dom.minimapTip.classList.add("visible");
    } else {
      dom.textCanvas.style.cursor = "text";
      dom.minimapTip.classList.remove("visible");
    }
    if (draggingSelect) {
      ex.drag_to(px, py);
    }
  });

  const endDrag = () => {
    draggingSelect = false;
    draggingMinimap = false;
    dom.minimapTip.classList.remove("visible");
  };
  dom.textCanvas.addEventListener("pointerup", endDrag);
  dom.textCanvas.addEventListener("pointercancel", endDrag);
  dom.textCanvas.addEventListener("pointerleave", () => {
    if (!draggingMinimap) dom.minimapTip.classList.remove("visible");
  });

  dom.stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    const scale = e.deltaMode === 1 ? 24 : (e.deltaMode === 2 ? 480 : 1.0);
    ex.scroll_by(e.deltaY * scale);
  }, { passive: false });

  // Keyboard editing + global IDE shortcuts
  window.addEventListener("keydown", (e) => {
    const meta = e.metaKey || e.ctrlKey;
    if (meta && e.key.toLowerCase() === "f") {
      e.preventDefault();
      openFindBar();
      return;
    }
    if (document.activeElement === dom.findInput) return;

    const stats = f32(ex.get_stats_ptr(), 32);
    const isCode = Math.round(stats[0]) === 0;

    if (meta && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) ex.redo();
      else ex.undo();
      return;
    }
    if (meta && e.key.toLowerCase() === "y") {
      e.preventDefault();
      ex.redo();
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      if (dom.findBar.classList.contains("open")) closeFindBar();
      else editFocus = !editFocus;
      return;
    }

    // Single-key showcase hotkeys active in 100K LOGS or when CMD mode (Esc) or Alt+key
    const hotkeysActive = !isCode || !editFocus || e.altKey;
    if (hotkeysActive && !meta) {
      const k = e.key.toLowerCase();
      if (k === "1") { e.preventDefault(); ex.set_tab(0); editFocus = true; return; }
      if (k === "2") { e.preventDefault(); ex.set_tab(1); return; }
      if (k === "t") { e.preventDefault(); applyCssTheme(ex.cycle_theme()); return; }
      if (k === "f") { e.preventDefault(); openFindBar(); return; }
      if (e.key === " ") { e.preventDefault(); ex.toggle_auto_scroll(); return; }
    }

    // Navigation keys work in both tabs
    const sh = e.shiftKey ? 1 : 0;
    if (e.key === "ArrowUp") { e.preventDefault(); ex.move_caret(-1, 0, sh); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); ex.move_caret(1, 0, sh); return; }
    if (e.key === "ArrowLeft") { e.preventDefault(); ex.move_caret(0, -1, sh); return; }
    if (e.key === "ArrowRight") { e.preventDefault(); ex.move_caret(0, 1, sh); return; }
    if (e.key === "PageUp") { e.preventDefault(); ex.scroll_by(-stats[9] * 0.85); return; }
    if (e.key === "PageDown") { e.preventDefault(); ex.scroll_by(stats[9] * 0.85); return; }
    if (e.key === "Home") { e.preventDefault(); ex.move_caret(0, -1000, sh); return; }
    if (e.key === "End") { e.preventDefault(); ex.move_caret(0, 1000, sh); return; }

    // Live typing in Tab 0 (CODE)
    if (isCode && editFocus && !meta && !e.altKey) {
      if (e.key === "Backspace") { e.preventDefault(); ex.backspace(); return; }
      if (e.key === "Enter") { e.preventDefault(); ex.newline(); return; }
      if (e.key === "Tab") {
        e.preventDefault();
        for (let s = 0; s < 4; s++) ex.insert_char(32);
        return;
      }
      if (e.key.length === 1) {
        const code = e.key.charCodeAt(0);
        if (code >= 32 && code <= 126) {
          e.preventDefault();
          ex.insert_char(code);
        }
      }
    }
  });

  window.addEventListener("resize", resizeCanvases);

  function frame(now) {
    const dtMs = Math.min(50, Math.max(1, now - lastFrameMs));
    lastFrameMs = now;
    fpsEma = fpsEma * 0.9 + (1000 / dtMs) * 0.1;

    ex.step_editor(dtMs);

    const rect = dom.stage.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width));
    const h = Math.max(160, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const stats = f32(ex.get_stats_ptr(), 32);
    const caret = f32(ex.get_caret_ptr(), 16);
    const minimap = f32(ex.get_minimap_ptr(), MINIMAP_BINS * 4);
    const th = THEMES[Math.round(stats[1])] || THEMES[0];

    if (gpu) {
      renderWebGPU(w, h, dpr, stats, caret, minimap, th);
    } else if (fallbackCtx) {
      fallbackCtx.save();
      fallbackCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderBackdropFallback(fallbackCtx, w, h, stats, caret, minimap, th);
      fallbackCtx.restore();
    }

    textCtx.save();
    textCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderEditorText(textCtx, w, h, stats, caret, th);
    textCtx.restore();

    syncHud(stats, caret, now);
    requestAnimationFrame(frame);
  }

  dom.stage.focus();
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  dom.techBadge.textContent = `INIT ERROR: ${err.message}`;
});
