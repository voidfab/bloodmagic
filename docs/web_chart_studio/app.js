const THEME_NAMES = ["INDUSTRIAL", "PAPER LIGHT", "TERMINAL MINT"];
const RAMP_NAMES = ["OXIDE", "VIRIDIS", "ICE-AMBER"];
const MODE_NAMES = ["4-PANE", "STREAM", "OHLC", "LATENCY", "THERMAL"];
const BAR_LABELS = ["INGEST", "PARSE", "ROUTER", "EMBED", "INFER", "TTS", "ENCODE", "FLUSH"];

const PAD_QUAD = { l: 0.095, r: 0.965, t: 0.155, b: 0.865, gap: 5, hdr: 29 };
const PAD_SOLO = { l: 0.068, r: 0.972, t: 0.105, b: 0.895, gap: 7, hdr: 36 };

const { palette } = StudioUI;
const PALETTES = [
  {
    bg: palette.bed, card: palette.face, plotBg: palette.bed, headerBg: palette.face,
    border: palette.rule, grid: palette.rule, text: palette.ink, muted: palette.muted,
    req: palette.signal, gpu: palette.info, tok: palette.ok, ema: palette.secondary,
    bull: palette.ok, bear: palette.fault, cross: palette.secondary,
    tipBg: palette.raised, tipBorder: palette.edge, light: false
  },
  {
    // 1: Paper Light
    bg: "#e2e9f2", card: "#f7fafd", plotBg: "#eff4fa", headerBg: "#eaf0f7",
    border: "#bbcce0", grid: "#d2ddea", text: "#0f1d2e", muted: "#4b6584",
    req: "#0284c7", gpu: "#d97706", tok: "#7c3aed", ema: "#0f1d2e",
    bull: "#059669", bear: "#e11d48", cross: "#2e4a6b",
    tipBg: "rgba(252, 254, 255, 0.95)", tipBorder: "#8ca8c7", light: true
  },
  {
    // 2: Terminal Mint
    bg: "#050a08", card: "#08120e", plotBg: "#050d0a", headerBg: "#0b1813",
    border: "#1b3e30", grid: "#112a20", text: "#d7faec", muted: "#68a38c",
    req: "#2ee6a6", gpu: "#fbbf24", tok: "#38bdf8", ema: "#d9f99d",
    bull: "#2ee6a6", bear: "#fb7185", cross: "#8af2c9",
    tipBg: "rgba(6, 17, 13, 0.94)", tipBorder: "#29604a", light: false
  }
];

const RAMP_STOPS = [
  // 0: Oxide. Preserve Magma in the alternate palettes.
  [[10, 13, 15], [56, 63, 65], [136, 74, 53], [255, 113, 61], [251, 234, 194]],
  // 1: Viridis
  [[68, 1, 84], [65, 68, 135], [42, 120, 142], [68, 173, 117], [253, 231, 37]],
  // 2: Ice-Amber
  [[9, 19, 42], [17, 83, 141], [56, 198, 224], [247, 190, 66], [254, 243, 209]]
];
const MAGMA = [[5, 4, 22], [72, 20, 113], [182, 55, 121], [250, 134, 57], [253, 244, 181]];
function rampStops(theme, id) {
  return theme !== 0 && id === 0 ? MAGMA : RAMP_STOPS[id];
}
function rampName(theme, id) {
  return theme !== 0 && id === 0 ? "MAGMA" : RAMP_NAMES[id];
}

function sampleRampRGB(t, stops) {
  const u = Math.max(0, Math.min(1, t)) * 4;
  const i = Math.min(3, Math.floor(u));
  const f = u - i;
  const a = stops[i], b = stops[i + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f)
  ];
}

function fmtTick(v, step) {
  if (!Number.isFinite(v)) return "0";
  if (Math.abs(step) >= 1) return Math.round(v).toString();
  if (Math.abs(step) >= 0.1) return v.toFixed(1);
  return v.toFixed(2);
}

const app = {
  wasm: null,
  mem: null,
  views: null,
  wasmKB: "17.4",
  backend: "WEBGPU",
  gpu: null,
  ctx2d: null,
  ovCtx: null,
  gpuCanvas: null,
  ovCanvas: null,
  heatImg: null,
  heatOff: null,
  dpr: 1,
  viewW: 1280,
  viewH: 720,
  dragging: false,
  dragLastX: 0,
  lastTs: 0,
  fpsFrames: 0,
  fpsAccum: 0,
  fps: 60,
  lastTheme: -1,
  lastFocus: -1,
  lastRamp: -1,
  lastLive: -1,
  // 16 chart scalars, geometry vec4, 13 palette colors and five ramp stops.
  uniformData: new Float32Array(16 + (1 + 13 + 5) * 4)
};

function updateBadge() {
  const el = document.getElementById("tech-badge");
  if (el) el.textContent = `BLOOD WASM (${app.wasmKB} KB) · ${app.backend} · ${app.fps} FPS`;
}

function resizeCanvases() {
  const stage = document.getElementById("stage");
  const rect = stage.getBoundingClientRect();
  const w = Math.max(64, Math.round(rect.width));
  const h = Math.max(64, Math.round(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  app.dpr = dpr;
  app.viewW = w;
  app.viewH = h;
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (app.gpuCanvas.width !== pw || app.gpuCanvas.height !== ph) {
    app.gpuCanvas.width = pw;
    app.gpuCanvas.height = ph;
    app.ovCanvas.width = pw;
    app.ovCanvas.height = ph;
  }
}

async function initWebGPU(canvas) {
  if (!navigator.gpu) return null;
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    const context = canvas.getContext("webgpu");
    if (!context) return null;
    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: "opaque" });

    const wgsl = await (await fetch("./charts.wgsl")).text();
    const module = device.createShaderModule({ code: wgsl });
    const info = await module.getCompilationInfo();
    if (info.messages.some((m) => m.type === "error")) {
      console.warn("WGSL compile error:", info.messages);
      return null;
    }

    const pipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: { module, entryPoint: "vs_main" },
      fragment: { module, entryPoint: "fs_main", targets: [{ format }] },
      primitive: { topology: "triangle-list" }
    });

    const mkBuf = (size, usage) => device.createBuffer({ size, usage });
    const uniformBuf = mkBuf(app.uniformData.byteLength, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    const streamBuf  = mkBuf(256 * 16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const candleBuf  = mkBuf(64 * 32, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const barBuf     = mkBuf(24 * 16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const heatBuf    = mkBuf(512 * 4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const tickBuf    = mkBuf(64 * 4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);

    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: { buffer: streamBuf } },
        { binding: 2, resource: { buffer: candleBuf } },
        { binding: 3, resource: { buffer: barBuf } },
        { binding: 4, resource: { buffer: heatBuf } },
        { binding: 5, resource: { buffer: tickBuf } }
      ]
    });

    return {
      device, context, pipeline, bindGroup,
      uniformBuf, streamBuf, candleBuf, barBuf, heatBuf, tickBuf
    };
  } catch (err) {
    console.warn("WebGPU unavailable, using Canvas2D fallback:", err);
    return null;
  }
}

// Preserve the WASM's logical coordinates while reserving enough room for
// axis ticks on narrow screens. Both renderers consume the same bounds.
function chartPadding(focus, width) {
  const pad = focus ? PAD_SOLO : PAD_QUAD;
  const paneW = focus ? width : width / 2;
  if (paneW > 900) return pad;
  return { ...pad, l: Math.max(pad.l, Math.min(0.19, 42 / paneW)),
    r: Math.min(pad.r, 1 - Math.min(0.15, 31 / paneW)) };
}

function getPaneRects(focus, viewW, viewH) {
  const pad = chartPadding(focus, viewW);
  const list = [];
  if (focus === 0) {
    const hw = viewW * 0.5, hh = viewH * 0.5;
    for (let i = 0; i < 4; i++) {
      const col = i % 2, row = Math.floor(i / 2);
      const x = col * hw, y = row * hh;
      list.push({
        id: i + 1,
        x, y, w: hw, h: hh,
        cx: x + pad.gap, cy: y + pad.gap, cw: hw - pad.gap * 2, ch: hh - pad.gap * 2,
        hdr: pad.hdr,
        px: x + pad.l * hw, py: y + pad.t * hh,
        pw: (pad.r - pad.l) * hw, ph: (pad.b - pad.t) * hh
      });
    }
  } else {
    list.push({
      id: focus,
      x: 0, y: 0, w: viewW, h: viewH,
      cx: pad.gap, cy: pad.gap, cw: viewW - pad.gap * 2, ch: viewH - pad.gap * 2,
      hdr: pad.hdr,
      px: pad.l * viewW, py: pad.t * viewH,
      pw: (pad.r - pad.l) * viewW, ph: (pad.b - pad.t) * viewH
    });
  }
  return list;
}

function renderWebGPU() {
  const g = app.gpu;
  const v = app.views;
  const hv = v.hover;
  const u = app.uniformData;
  u[0]  = app.viewW;
  u[1]  = app.viewH;
  u[2]  = app.dpr;
  u[3]  = hv[22]; // time_s
  u[4]  = hv[18]; // theme
  u[5]  = hv[19]; // focus_pane
  u[6]  = hv[21]; // ramp_id
  u[7]  = hv[20]; // live
  u[8]  = hv[12]; // x_min
  u[9]  = hv[13]; // x_max
  u[10] = hv[0];  // hover_active
  u[11] = hv[1];  // hover_pane
  u[12] = hv[2];  // hover_u
  u[13] = hv[3];  // hover_v
  u[14] = hv[4];  // hover_idx
  u[15] = hv[5];  // hover_sub
  u[16] = ["square", "chamfered", "rounded"].indexOf(StudioUI.edges);
  u[17] = Number(StudioUI.reduced);
  const pad = chartPadding(hv[19], app.viewW);
  u[18] = pad.l;
  u[19] = pad.r;
  const theme = Math.round(hv[18]), ramp = Math.round(hv[21]);
  if (theme !== app.lastTheme || ramp !== app.lastRamp) {
    const pal = PALETTES[theme];
    // Matches get_palette in charts.wgsl.
    const colors = [pal.bg, pal.card, pal.plotBg, pal.headerBg, pal.border, pal.grid,
      pal.req, pal.gpu, pal.tok, pal.ema, pal.bull, pal.bear, pal.cross];
    colors.forEach((hex, i) => u.set(StudioUI.rgb(hex), 20 + i * 4));
    rampStops(theme, ramp).forEach((color, i) => u.set(color.map(c => c / 255), 72 + i * 4));
  }

  const q = g.device.queue;
  q.writeBuffer(g.uniformBuf, 0, u);
  q.writeBuffer(g.streamBuf, 0, v.stream);
  q.writeBuffer(g.candleBuf, 0, v.candles);
  q.writeBuffer(g.barBuf, 0, v.bars);
  q.writeBuffer(g.heatBuf, 0, v.heat);
  q.writeBuffer(g.tickBuf, 0, v.ticks);

  const enc = g.device.createCommandEncoder();
  const pass = enc.beginRenderPass({
    colorAttachments: [{
      view: g.context.getCurrentTexture().createView(),
      loadOp: "clear",
      storeOp: "store",
      clearValue: { r: 0.027, g: 0.039, b: 0.063, a: 1 }
    }]
  });
  pass.setPipeline(g.pipeline);
  pass.setBindGroup(0, g.bindGroup);
  pass.draw(3);
  pass.end();
  q.submit([enc.finish()]);
}

// The sign of a series in the legend, in the same pattern as in the chart.
function swatch(ctx, x, y, color, kind) {
  ctx.fillStyle = ctx.strokeStyle = color;
  if (kind === "hollow") { ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y - 2.5, 6, 5); return; }
  if (kind === "hatch") { hatch(ctx, x, y - 3, 7, 6, color, 3); return; }
  if (kind === "solid") { ctx.fillRect(x, y - 3, 7, 6); return; }
  const [weight, dash] = kind;
  ctx.lineWidth = weight;
  ctx.setLineDash(dash);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 8, y); ctx.stroke();
  ctx.setLineDash([]);
}

function hatch(ctx, x, y, w, h, color, step) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.globalAlpha = 0.34; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1;
  ctx.lineWidth = step * 0.35;
  ctx.beginPath();
  for (let d = Math.floor((x + y) / step) * step; d < x + y + w + h; d += step) { ctx.moveTo(d - y, y); ctx.lineTo(d - y - h, y + h); }
  ctx.stroke();
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.restore();
}

function renderCanvas2DFallback() {
  const ctx = app.ctx2d;
  if (!ctx) return;
  const { stream, candles, bars, heat, hover: hv, ticks } = app.views;
  const theme = Math.round(hv[18]) % 3;
  const focus = Math.round(hv[19]);
  const ramp = Math.round(hv[21]) % 3;
  const pal = PALETTES[theme];
  const stops = rampStops(theme, ramp);
  const xmin = hv[12], xmax = hv[13], xspan = Math.max(0.001, xmax - xmin);

  ctx.save();
  ctx.scale(app.dpr, app.dpr);
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, app.viewW, app.viewH);

  const panes = getPaneRects(focus, app.viewW, app.viewH);
  for (const p of panes) {
    const isHov = hv[0] > 0.5 && Math.round(hv[1]) === p.id;
    ctx.save();
    ctx.beginPath();
    StudioUI.panelPath(ctx, p.cx + 0.5, p.cy + 0.5, p.cw - 1, p.ch - 1, 10);
    ctx.fillStyle = pal.card;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = pal.headerBg;
    ctx.fillRect(p.cx, p.cy, p.cw, p.hdr);
    ctx.restore();
    ctx.strokeStyle = theme && isHov ? pal.req : pal.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.cx, p.cy + p.hdr + 0.5);
    ctx.lineTo(p.cx + p.cw, p.cy + p.hdr + 0.5);
    ctx.stroke();

    ctx.fillStyle = pal.plotBg;
    ctx.fillRect(p.px, p.py, p.pw, p.ph);

    ctx.save();
    ctx.beginPath();
    ctx.rect(p.px, p.py, p.pw, p.ph);
    ctx.clip();

    if (p.id === 1) {
      const ymin = ticks[0], ymax = ticks[1], yspan = Math.max(0.001, ymax - ymin);
      const cnt = Math.min(8, Math.round(ticks[3]));
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      for (let i = 0; i < cnt; i++) {
        const y = p.py + (1 - (ticks[4 + i] - ymin) / yspan) * p.ph;
        ctx.beginPath(); ctx.moveTo(p.px, y); ctx.lineTo(p.px + p.pw, y); ctx.stroke();
      }
      const i0 = Math.max(0, Math.floor(xmin * 255) - 1);
      const i1 = Math.min(255, Math.ceil(xmax * 255) + 1);
      const toX = (idx) => p.px + ((idx / 255 - xmin) / xspan) * p.pw;
      const toY = (val) => p.py + (1 - (val - ymin) / yspan) * p.ph;

      // Area under REQ/S
      const grad = ctx.createLinearGradient(0, p.py, 0, p.py + p.ph);
      grad.addColorStop(0, pal.req + (theme === 0 ? "29" : "40"));
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.beginPath();
      ctx.moveTo(toX(i0), p.py + p.ph);
      for (let i = i0; i <= i1; i++) ctx.lineTo(toX(i), toY(stream[i * 4]));
      ctx.lineTo(toX(i1), p.py + p.ph);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      const series = [
        [2, pal.tok, 0.9, []],
        [1, pal.gpu, 1.9, []],
        [0, pal.req, 2.6, []],
        [3, pal.ema, 1.3, [5, 4]]
      ];
      for (const [off, col, lw, dash] of series) {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.setLineDash(dash);
        ctx.beginPath();
        for (let i = i0; i <= i1; i++) {
          const x = toX(i), y = toY(stream[i * 4 + off]);
          if (i === i0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      if (isHov) {
        const hx = p.px + hv[2] * p.pw, hy = p.py + hv[3] * p.ph;
        ctx.strokeStyle = pal.cross;
        ctx.globalAlpha = 0.55;
        ctx.beginPath(); ctx.moveTo(hx, p.py); ctx.lineTo(hx, p.py + p.ph); ctx.stroke();
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(p.px, hy); ctx.lineTo(p.px + p.pw, hy); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
    } else if (p.id === 2) {
      const ymin = ticks[16], ymax = ticks[17], yspan = Math.max(0.001, ymax - ymin);
      const vmax = Math.max(1, ticks[30]);
      const cnt = Math.min(8, Math.round(ticks[19]));
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      for (let i = 0; i < cnt; i++) {
        const y = p.py + (1 - (ticks[20 + i] - ymin) / yspan) * p.ph;
        ctx.beginPath(); ctx.moveTo(p.px, y); ctx.lineTo(p.px + p.pw, y); ctx.stroke();
      }
      const i0 = Math.max(0, Math.floor(xmin * 63) - 1);
      const i1 = Math.min(63, Math.ceil(xmax * 63) + 1);
      const sp = p.pw / Math.max(1, xspan * 63);
      const bw = Math.max(3, Math.min(26, sp * 0.68));
      const toX = (idx) => p.px + ((idx / 63 - xmin) / xspan) * p.pw;
      const toY = (val) => p.py + (1 - (val - ymin) / yspan) * p.ph;

      for (let i = i0; i <= i1; i++) {
        const b = i * 8;
        const [op, hi, lo, cl, vol, , , bull] = candles.subarray(b, b + 8);
        const cx = toX(i);
        const col = bull > 0.5 ? pal.bull : pal.bear;
        const vh = (vol / vmax) * (p.ph * 0.22);
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.24;
        if (bull > 0.5) ctx.globalAlpha = 0.06;
        ctx.fillRect(cx - bw * 0.5, p.py + p.ph - vh, bw, vh);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.36;
        if (bull > 0.5) ctx.strokeRect(cx - bw * 0.5 + 0.5, p.py + p.ph - vh + 0.5, bw - 1, vh);
        ctx.globalAlpha = 1;

        ctx.strokeStyle = col;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(cx, toY(hi)); ctx.lineTo(cx, toY(lo)); ctx.stroke();

        const yt = Math.min(toY(op), toY(cl));
        const bh = Math.max(2, Math.abs(toY(cl) - toY(op)));
        ctx.fillStyle = col;
        ctx.fillRect(cx - bw * 0.48, yt, bw * 0.96, bh);
        // Hollow when it rises.
        const rim = Math.max(0.7, Math.min(1.4, bw * 0.18));
        if (bull > 0.5 && bh > rim * 2) {
          ctx.fillStyle = pal.plotBg;
          ctx.fillRect(cx - bw * 0.48 + rim, yt + rim, bw * 0.96 - rim * 2, bh - rim * 2);
        }
      }

      // EMA-12
      ctx.strokeStyle = pal.gpu;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = i0; i <= i1; i++) {
        const x = toX(i), y = toY(candles[i * 8 + 5]);
        if (i === i0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();

      if (isHov) {
        const hx = p.px + hv[2] * p.pw, hy = p.py + hv[3] * p.ph;
        ctx.strokeStyle = pal.cross;
        ctx.globalAlpha = 0.5;
        ctx.beginPath(); ctx.moveTo(hx, p.py); ctx.lineTo(hx, p.py + p.ph); ctx.stroke();
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(p.px, hy); ctx.lineTo(p.px + p.pw, hy); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
    } else if (p.id === 3) {
      const ymin = ticks[32], ymax = ticks[33], yspan = Math.max(0.001, ymax - ymin);
      const cnt = Math.min(8, Math.round(ticks[35]));
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      for (let i = 0; i < cnt; i++) {
        const y = p.py + (1 - (ticks[36 + i] - ymin) / yspan) * p.ph;
        ctx.beginPath(); ctx.moveTo(p.px, y); ctx.lineTo(p.px + p.pw, y); ctx.stroke();
      }
      const catW = p.pw / 8;
      const cols = [pal.req, pal.gpu, theme === 0 ? pal.bull : pal.bear];
      for (let c = 0; c < 8; c++) {
        if (isHov && Math.round(hv[4]) === c) {
          ctx.fillStyle = pal.light ? "rgba(15,29,46,0.06)" : "rgba(255,255,255,0.05)";
          ctx.fillRect(p.px + c * catW, p.py, catW, p.ph);
        }
        const inner = catW * 0.80;
        const barW = inner / 3;
        for (let s = 0; s < 3; s++) {
          const idx = (c * 3 + s) * 4;
          const val = bars[idx], pk = bars[idx + 3];
          const bx = p.px + c * catW + catW * 0.10 + s * barW + barW * 0.10;
          const bw = barW * 0.80;
          const yTop = p.py + (1 - (val - ymin) / yspan) * p.ph;
          const yPk = p.py + (1 - (pk - ymin) / yspan) * p.ph;
          ctx.fillStyle = cols[s];
          const tall = p.py + p.ph - yTop;
          if (s === 0) ctx.fillRect(bx, yTop, bw, tall);
          else if (s === 1) hatch(ctx, bx, yTop, bw, tall, cols[s], 6);
          else {
            ctx.globalAlpha = 0.16; ctx.fillRect(bx, yTop, bw, tall); ctx.globalAlpha = 1;
            ctx.strokeStyle = cols[s]; ctx.lineWidth = 1.3; ctx.strokeRect(bx + 0.65, yTop + 0.65, bw - 1.3, tall);
          }
          if (pk > val + 0.6) {
            ctx.fillStyle = pal.ema;
            ctx.fillRect(bx, yPk - 1, bw, 2);
          }
        }
      }
    } else {
      // Upscale the bilinear color field and draw contours at screen resolution.
      if (!app.heatOff) {
        app.heatOff = document.createElement("canvas");
        app.heatOff.width = 96;
        app.heatOff.height = 48;
      }
      const octx = app.heatOff.getContext("2d");
      const img = app.heatImg ||= octx.createImageData(96, 48);
      const data = img.data;
      for (let y = 0; y < 48; y++) {
        const pv = (y + 0.5) / 48;
        const gy = Math.max(0, Math.min(15, pv * 16 - 0.5));
        const y0 = Math.floor(gy), y1 = Math.min(15, y0 + 1), fy = gy - y0;
        for (let x = 0; x < 96; x++) {
          const pu = (x + 0.5) / 96;
          const gx = Math.max(0, Math.min(31, pu * 32 - 0.5));
          const x0 = Math.floor(gx), x1 = Math.min(31, x0 + 1), fx = gx - x0;
          const d = (heat[y0 * 32 + x0] * (1 - fx) + heat[y0 * 32 + x1] * fx) * (1 - fy) +
                    (heat[y1 * 32 + x0] * (1 - fx) + heat[y1 * 32 + x1] * fx) * fy;
          const [r, g, b] = sampleRampRGB(d, stops);
          const o = (y * 96 + x) * 4;
          data[o] = r;
          data[o + 1] = g;
          data[o + 2] = b;
          data[o + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(app.heatOff, p.px, p.py, p.pw, p.ph);
      heatContours(ctx, p, heat, pal.bg);

      if (isHov) {
        const hx = p.px + hv[2] * p.pw, hy = p.py + hv[3] * p.ph;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(hx, hy, 8.5, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(hx, hy, 2, 0, Math.PI * 2); ctx.fillStyle = "#ffffff"; ctx.fill();
      }
    }

    ctx.restore();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(p.px + 0.5, p.py + 0.5, p.pw - 1, p.ph - 1);

    if (p.id === 4) {
      const rx = p.px + p.pw + 4;
      const rgrad = ctx.createLinearGradient(0, p.py + p.ph, 0, p.py);
      for (let s = 0; s <= 4; s++) {
        const [r, g, b] = sampleRampRGB(s / 4, stops);
        rgrad.addColorStop(s / 4, `rgb(${r},${g},${b})`);
      }
      ctx.fillStyle = rgrad;
      ctx.fillRect(rx, p.py, 9, p.ph);
    }
  }
  ctx.restore();
}

// Draw contour lines in CSS pixels independently of the offscreen raster.
// Connect crossings of adjacent cell edges, including clamped outer samples.
function heatContours(ctx, p, heat, gridColor) {
  const sx = p.pw / 32, sy = p.ph / 16;
  const value = (x, y) => heat[Math.min(15, Math.max(0, y)) * 32 + Math.min(31, Math.max(0, x))];
  ctx.save();
  ctx.translate(p.px, p.py);
  ctx.lineWidth = 1;
  ctx.strokeStyle = gridColor;
  ctx.globalAlpha = 0.14;
  ctx.beginPath();
  for (let x = 1; x < 32; x++) { ctx.moveTo(x * sx, 0); ctx.lineTo(x * sx, p.ph); }
  for (let y = 1; y < 16; y++) { ctx.moveTo(0, y * sy); ctx.lineTo(p.pw, y * sy); }
  ctx.stroke();
  ctx.globalAlpha = 0.42;
  ctx.strokeStyle = "#fffaf0";
  ctx.beginPath();
  let crossing = false;
  function point(x, y) {
    if (crossing) ctx.lineTo(x * sx, y * sy);
    else ctx.moveTo(x * sx, y * sy);
    crossing = !crossing;
  }
  for (let y = -1; y < 16; y++) {
    for (let x = -1; x < 32; x++) {
      const a = value(x, y), b = value(x + 1, y);
      const c = value(x + 1, y + 1), d = value(x, y + 1);
      const px = x + 0.5, py = y + 0.5;
      for (let k = 1; k <= 8; k++) {
        const t = k / 8;
        if ((a < t) !== (b < t)) point(px + (t - a) / (b - a), py);
        if ((b < t) !== (c < t)) point(px + 1, py + (t - b) / (c - b));
        if ((d < t) !== (c < t)) point(px + (t - d) / (c - d), py + 1);
        if ((a < t) !== (d < t)) point(px, py + (t - a) / (d - a));
      }
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawOverlay() {
  const ctx = app.ovCtx;
  if (!ctx) return;
  const { stream, candles, hover: hv, ticks } = app.views;
  const theme = Math.round(hv[18]) % 3;
  const focus = Math.round(hv[19]);
  const ramp = Math.round(hv[21]) % 3;
  const pal = PALETTES[theme];
  const xmin = hv[12], xmax = hv[13];

  ctx.save();
  ctx.scale(app.dpr, app.dpr);
  ctx.clearRect(0, 0, app.viewW, app.viewH);

  const panes = getPaneRects(focus, app.viewW, app.viewH);
  const fontMono = `"JetBrains Mono", "SF Mono", Menlo, ui-monospace, monospace`;

  for (const p of panes) {
    const isHov = hv[0] > 0.5 && Math.round(hv[1]) === p.id;
    const hy = p.cy + p.hdr * 0.5 + 1;

    // Pane title + live KPI readout in header bar
    ctx.font = `600 ${focus ? 17 : 15}px "IBM Plex Sans Condensed", sans-serif`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = pal.text;

    let title = "";
    let kpi = "";
    if (p.id === 1) {
      title = "01   STREAM TELEMETRY";
      const last = 255 * 4;
      kpi = `REQ ${stream[last].toFixed(1)}  GPU ${stream[last + 1].toFixed(0)}%  TOK ${stream[last + 2].toFixed(1)}  EMA ${stream[last + 3].toFixed(1)}`;
    } else if (p.id === 2) {
      title = "02   OHLC + VOLUME";
      const last = 63 * 8;
      const cl = candles[last + 3], op = candles[last], ema12 = candles[last + 5];
      const chg = cl - op;
      kpi = `LAST ${cl.toFixed(2)} (${chg >= 0 ? "+" : ""}${chg.toFixed(2)})  EMA12 ${ema12.toFixed(2)}`;
    } else if (p.id === 3) {
      title = "03   LATENCY PERCENTILES";
      kpi = `AVG  p50 ${ticks[45].toFixed(1)}  p95 ${ticks[46].toFixed(1)}  p99 ${ticks[47].toFixed(1)} ms`;
    } else {
      title = "04   THERMAL DENSITY";
      const peakC = 32 + ticks[59] * 58;
      const meanC = 32 + ticks[60] * 58;
      kpi = `PEAK ${peakC.toFixed(1)}°C  MEAN ${meanC.toFixed(1)}°C`;
    }
    ctx.fillText(title, p.cx + 13, hy, p.cw - 22);

    if (p.cw > 420) {
      ctx.font = `600 ${focus ? 10.5 : 9.5}px ${fontMono}`;
      ctx.textAlign = "right";
      ctx.fillStyle = isHov ? pal.req : pal.muted;
      ctx.fillText(kpi, p.cx + p.cw - 10, hy);
    }

    // Y-axis Wilkinson 1-2-5 numeric tick labels
    ctx.font = `500 ${focus ? 10 : 9.5}px ${fontMono}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = pal.muted;

    if (p.id <= 3) {
      const tb = (p.id - 1) * 16;
      const ymin = ticks[tb], ymax = ticks[tb + 1], step = ticks[tb + 2];
      const cnt = Math.min(8, Math.round(ticks[tb + 3]));
      const yspan = Math.max(0.001, ymax - ymin);
      for (let i = 0; i < cnt; i++) {
        const tv = ticks[tb + 4 + i];
        const y = p.py + (1 - (tv - ymin) / yspan) * p.ph;
        if (y < p.py - 4 || y > p.py + p.ph + 4) continue;
        const suffix = p.id === 3 ? "m" : "";
        ctx.fillText(fmtTick(tv, step) + suffix, p.px - 6, y);
      }
    } else {
      // Heatmap Y row ticks (R00..R15)
      for (let k = 0; k <= 4; k++) {
        const y = p.py + (k / 4) * p.ph;
        const row = Math.round((k / 4) * 15);
        ctx.fillText(`R${String(row).padStart(2, "0")}`, p.px - 6, y);
      }
      // Thermal ramp scale labels top/bottom
      ctx.textAlign = "left";
      ctx.font = `400 10px ${fontMono}`;
      ctx.fillStyle = pal.muted;
      ctx.fillText("90°", p.px + p.pw + 1, p.py - 8);
      ctx.fillText("32°", p.px + p.pw + 1, p.py + p.ph + 9);
    }

    // X-axis labels & legend row
    const xLabelY = p.py + p.ph + 12;
    ctx.font = `500 ${focus ? 10 : 9}px ${fontMono}`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = pal.muted;

    if (p.id === 1) {
      const divisions = p.pw < 245 ? 2 : p.pw < 380 ? 4 : 6;
      for (let k = 0; k <= divisions; k++) {
        const u = k / divisions;
        const idx = Math.round((xmin + u * (xmax - xmin)) * 255);
        const secAgo = ((255 - idx) * 0.05);
        ctx.textAlign = k === 0 ? "left" : k === divisions ? "right" : "center";
        ctx.fillText(secAgo < 0.05 ? "NOW" : `-${secAgo.toFixed(1)}s`, p.px + u * p.pw, xLabelY);
      }
      // Each line has its name where it ends.
      const at = Math.max(0, Math.min(255, xmax * 255)), i0 = Math.floor(at), i1 = Math.min(255, i0 + 1);
      const ends = [[0, "REQ", pal.req], [1, "GPU", pal.gpu], [2, "TOK", pal.tok], [3, "EMA", pal.ema]].map(([k, name, c]) => {
        const v = stream[i0 * 4 + k] + (stream[i1 * 4 + k] - stream[i0 * 4 + k]) * (at - i0);
        return { name, c, y: p.py + Math.max(0, Math.min(1, 1 - (v - ticks[0]) / Math.max(0.001, ticks[1] - ticks[0]))) * p.ph };
      }).sort((a, b) => a.y - b.y);
      ends.forEach((e, i) => { if (i) e.y = Math.max(e.y, ends[i - 1].y + 10); });
      for (let i = 3, low = p.py + p.ph; i >= 0; i--, low -= 10) ends[i].y = Math.min(ends[i].y, low);
      ctx.textAlign = "left";
      for (const e of ends) { ctx.fillStyle = e.c; ctx.fillText(e.name, p.px + p.pw + 5, e.y); }
      // Inline series legend bottom-left
      const ly = p.cy + p.ch - 9;
      const items = [
        [pal.req, "REQ/S", [4, []]], [pal.gpu, "GPUx100", [2, []]], [pal.tok, "TOK/S", [1, []]], [pal.ema, "EMA", [1.6, [3, 2]]]
      ];
      let lx = p.px;
      ctx.textAlign = "left";
      ctx.font = `400 10px ${fontMono}`;
      for (const [c, lbl, kind] of items) {
        if (lx + 47 > p.cx + p.cw) break;
        swatch(ctx, lx, ly, c, kind);
        ctx.fillStyle = pal.muted;
        ctx.fillText(lbl, lx + 10, ly);
        lx += 58;
      }
    } else if (p.id === 2) {
      for (let k = 0; k <= 4; k++) {
        const u = k / 4;
        const barIdx = Math.round((xmin + u * (xmax - xmin)) * 63);
        const seq = Math.round(candles[barIdx * 8 + 6]);
        ctx.textAlign = k === 0 ? "left" : k === 4 ? "right" : "center";
        ctx.fillText(`B${String(seq).padStart(3, "0")}`, p.px + u * p.pw, xLabelY);
      }
      const ly = p.cy + p.ch - 9;
      const items = [
        [pal.bull, "BULL", "hollow"], [pal.bear, "BEAR", "solid"], [pal.gpu, "EMA-12", [2, []]], [pal.muted, "VOL", "solid"]
      ];
      let lx = p.px;
      ctx.textAlign = "left";
      ctx.font = `400 10px ${fontMono}`;
      for (const [c, lbl, kind] of items) {
        if (lx + 47 > p.cx + p.cw) break;
        swatch(ctx, lx, ly, c, kind);
        ctx.fillStyle = pal.muted;
        ctx.fillText(lbl, lx + 10, ly);
        lx += 54;
      }
    } else if (p.id === 3) {
      const catW = p.pw / 8;
      ctx.textAlign = "center";
      for (let c = 0; c < 8; c++) {
        const lbl = p.pw < 220 ? BAR_LABELS[c][0] : p.pw < 340 ? BAR_LABELS[c].slice(0, 4) : BAR_LABELS[c];
        ctx.fillStyle = (isHov && Math.round(hv[4]) === c) ? pal.text : pal.muted;
        ctx.fillText(lbl, p.px + (c + 0.5) * catW, xLabelY);
      }
      const ly = p.cy + p.ch - 9;
      const items = [
        [pal.req, "P50", "solid"], [pal.gpu, "P95", "hatch"], [theme === 0 ? pal.bull : pal.bear, "P99", "hollow"], [pal.ema, "PEAK", [2, []]]
      ];
      let lx = p.px;
      ctx.textAlign = "left";
      ctx.font = `400 10px ${fontMono}`;
      for (const [c, lbl, kind] of items) {
        if (lx + 47 > p.cx + p.cw) break;
        swatch(ctx, lx, ly, c, kind);
        ctx.fillStyle = pal.muted;
        ctx.fillText(lbl, lx + 10, ly);
        lx += 48;
      }
    } else {
      for (let k = 0; k <= 4; k++) {
        const u = k / 4;
        const col = Math.round(u * 31);
        ctx.textAlign = k === 0 ? "left" : k === 4 ? "right" : "center";
        ctx.fillText(`C${String(col).padStart(2, "0")}`, p.px + u * p.pw, xLabelY);
      }
      const ly = p.cy + p.ch - 9;
      ctx.textAlign = "left";
      ctx.font = `400 10px ${fontMono}`;
      ctx.fillStyle = pal.muted;
      ctx.fillText(p.cw > 395 ? "BILINEAR PROBE  ·  8 CONTOURS  ·  [R] RAMP" : rampName(theme, ramp), p.px, ly);
    }

    // Magnetic crosshair tooltip card
    if (isHov) {
      const hx = p.px + hv[2] * p.pw;
      const hy = p.py + hv[3] * p.ph;
      const rows = [];
      let header = "";

      if (p.id === 1) {
        header = `SAMPLE #${Math.round(hv[10])} (IDX ${Math.round(hv[4])})`;
        rows.push(["REQ/S", hv[6].toFixed(2), pal.req]);
        rows.push(["GPUx100", `${hv[7].toFixed(1)}%`, pal.gpu]);
        rows.push(["TOK/S", hv[8].toFixed(2), pal.tok]);
        rows.push(["EMA", hv[9].toFixed(2), pal.ema]);
      } else if (p.id === 2) {
        const bull = hv[9] >= hv[6];
        header = `CANDLE B${String(Math.round(hv[5])).padStart(3, "0")} · ${bull ? "BULL" : "BEAR"}`;
        rows.push(["OPEN", hv[6].toFixed(2), pal.text]);
        rows.push(["HIGH", hv[7].toFixed(2), pal.bull]);
        rows.push(["LOW", hv[8].toFixed(2), pal.bear]);
        rows.push(["CLOSE", hv[9].toFixed(2), bull ? pal.bull : pal.bear]);
        rows.push(["EMA-12", hv[11].toFixed(2), pal.gpu]);
        rows.push(["VOL", hv[10].toFixed(1), pal.muted]);
      } else if (p.id === 3) {
        const cat = Math.min(7, Math.max(0, Math.round(hv[4])));
        header = `STAGE · ${BAR_LABELS[cat]}`;
        rows.push(["P50", `${hv[6].toFixed(2)} ms`, pal.req]);
        rows.push(["P95", `${hv[7].toFixed(2)} ms`, pal.gpu]);
        rows.push(["P99", `${hv[8].toFixed(2)} ms`, theme === 0 ? pal.bull : pal.bear]);
        rows.push(["PEAK", `${hv[9].toFixed(2)} ms`, pal.ema]);
      } else {
        header = `CELL C${String(Math.round(hv[4])).padStart(2, "0")} · R${String(Math.round(hv[5])).padStart(2, "0")}`;
        rows.push(["DENSITY", hv[6].toFixed(3), pal.req]);
        rows.push(["TEMP", `${hv[7].toFixed(1)} °C`, pal.gpu]);
        rows.push(["PEAK", `${(32 + hv[10] * 58).toFixed(1)} °C`, pal.bear]);
        rows.push(["MEAN", `${(32 + hv[11] * 58).toFixed(1)} °C`, pal.muted]);
      }

      const cardW = Math.min(166, p.cw - 6);
      const cardH = 26 + rows.length * 15 + 6;
      let tx = hx + 14;
      let ty = hy - cardH * 0.5;
      if (tx + cardW > p.px + p.pw - 4) tx = hx - cardW - 14;
      tx = Math.max(p.px + 4, Math.min(p.px + p.pw - cardW - 4, tx));
      ty = Math.max(p.py + 4, Math.min(p.py + p.ph - cardH - 4, ty));

      ctx.beginPath();
      StudioUI.panelPath(ctx, tx + 0.5, ty + 0.5, cardW - 1, cardH - 1, 6);
      ctx.fillStyle = pal.tipBg;
      ctx.fill();
      ctx.strokeStyle = pal.tipBorder;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = pal.req;
      ctx.fillRect(tx + 6, ty, cardW - 12, 2);

      ctx.font = `700 9.5px ${fontMono}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = pal.text;
      ctx.fillText(header, tx + 9, ty + 14);

      ctx.font = `600 9.5px ${fontMono}`;
      for (let i = 0; i < rows.length; i++) {
        const ry = ty + 30 + i * 15;
        ctx.textAlign = "left";
        ctx.fillStyle = pal.muted;
        ctx.fillText(rows[i][0], tx + 9, ry);
        ctx.textAlign = "right";
        ctx.fillStyle = rows[i][2];
        ctx.fillText(rows[i][1], tx + cardW - 9, ry);
      }
    }
  }

  ctx.restore();
}

function syncChrome() {
  const hv = app.views.hover;
  const theme = Math.round(hv[18]) % 3;
  const focus = Math.round(hv[19]);
  const ramp = Math.round(hv[21]) % 3;
  const live = hv[20] > 0.5 ? 1 : 0;

  if (theme !== app.lastTheme) {
    app.lastTheme = theme;
    document.documentElement.setAttribute("data-theme", String(theme));
    document.getElementById("brand-theme").textContent = THEME_NAMES[theme];
    app.lastRamp = -1;
  }
  if (focus !== app.lastFocus) {
    app.lastFocus = focus;
    for (let i = 0; i <= 4; i++) {
      const btn = document.getElementById(`btn-pane-${i}`);
      if (btn) btn.classList.toggle("is-active", i === focus);
    }
    document.getElementById("st-mode").textContent = MODE_NAMES[focus] || "4-PANE";
  }
  if (ramp !== app.lastRamp) {
    app.lastRamp = ramp;
    document.getElementById("lbl-ramp").textContent = rampName(theme, ramp);
    document.getElementById("st-ramp").textContent = rampName(theme, ramp);
  }
  if (live !== app.lastLive) {
    app.lastLive = live;
    const btn = document.getElementById("btn-live");
    if (btn) {
      btn.classList.toggle("is-active", !!live);
      btn.setAttribute("aria-pressed", String(!!live));
      document.getElementById("stream-state").textContent = live ? "Live" : "Paused";
    }
  }

  const span = Math.max(0.125, hv[13] - hv[12]);
  document.getElementById("st-zoom").textContent = `${(1 / span).toFixed(1)}x`;
  document.getElementById("st-seq").textContent = String(Math.round(hv[23]));

  const probeEl = document.getElementById("st-probe");
  if (hv[0] > 0.5) {
    const pid = Math.round(hv[1]);
    if (pid === 1) probeEl.textContent = `REQ ${hv[6].toFixed(1)} · EMA ${hv[9].toFixed(1)}`;
    else if (pid === 2) probeEl.textContent = `C ${hv[9].toFixed(2)} · VOL ${hv[10].toFixed(0)}`;
    else if (pid === 3) probeEl.textContent = `${BAR_LABELS[Math.round(hv[4])]} P99 ${hv[8].toFixed(1)}ms`;
    else probeEl.textContent = `D ${hv[6].toFixed(3)} · ${hv[7].toFixed(1)}°C`;
  } else {
    probeEl.textContent = "IDLE";
  }
}

function wireEvents() {
  const stage = document.getElementById("stage");

  const toNorm = (e) => {
    const r = stage.getBoundingClientRect();
    const x = (e.clientX - r.left) / Math.max(1, r.width);
    const focus = app.wasm.get_focus_pane();
    const pad = chartPadding(focus, app.viewW);
    const logical = focus ? PAD_SOLO : PAD_QUAD;
    const cols = focus ? 1 : 2;
    const col = Math.min(cols - 1, Math.floor(x * cols));
    const u = (x * cols - col - pad.l) / (pad.r - pad.l);
    const mapped = (col + logical.l + u * (logical.r - logical.l)) / cols;
    return [mapped, (e.clientY - r.top) / Math.max(1, r.height)];
  };

  stage.addEventListener("pointermove", (e) => {
    const [nx, ny] = toNorm(e);
    if (app.dragging) {
      const dx = nx - app.dragLastX;
      app.dragLastX = nx;
      app.wasm.drag_pan(dx);
    }
    app.wasm.set_pointer(nx, ny);
  });

  stage.addEventListener("pointerleave", () => {
    app.dragging = false;
    stage.classList.remove("is-dragging");
    app.wasm.set_pointer(-1, -1);
  });

  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const [nx, ny] = toNorm(e);
    app.dragging = true;
    app.dragLastX = nx;
    stage.classList.add("is-dragging");
    stage.setPointerCapture(e.pointerId);
    app.wasm.set_pointer(nx, ny);
  });

  stage.addEventListener("pointerup", (e) => {
    if (!app.dragging) return;
    app.dragging = false;
    stage.classList.remove("is-dragging");
    if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
  });

  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    const [nx, ny] = toNorm(e);
    app.wasm.set_pointer(nx, ny);
    app.wasm.wheel_zoom(nx, e.deltaY);
  }, { passive: false });

  stage.addEventListener("dblclick", (e) => {
    const [nx, ny] = toNorm(e);
    const cur = app.wasm.get_focus_pane();
    if (cur !== 0) {
      app.wasm.set_focus_pane(0);
    } else {
      const col = nx >= 0.5 ? 1 : 0;
      const row = ny >= 0.5 ? 1 : 0;
      app.wasm.set_focus_pane(row * 2 + col + 1);
    }
  });

  for (let i = 0; i <= 4; i++) {
    const btn = document.getElementById(`btn-pane-${i}`);
    if (btn) btn.addEventListener("click", () => app.wasm.set_focus_pane(i));
  }
  document.getElementById("btn-ramp").addEventListener("click", () => app.wasm.cycle_ramp());
  document.getElementById("btn-theme").addEventListener("click", () => app.wasm.cycle_theme());
  document.getElementById("btn-live").addEventListener("click", () => app.wasm.toggle_stream());

  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key >= "0" && e.key <= "4") {
      app.wasm.set_focus_pane(Number(e.key));
    } else if (e.key === "t" || e.key === "T") {
      app.wasm.cycle_theme();
    } else if (e.key === "r" || e.key === "R") {
      app.wasm.cycle_ramp();
    } else if (e.code === "Space") {
      e.preventDefault();
      app.wasm.toggle_stream();
    } else if (e.key === "Escape") {
      app.wasm.reset_view();
    }
  });

  window.addEventListener("resize", resizeCanvases);
}

function frame(ts) {
  const dt = app.lastTs ? Math.min(50, Math.max(1, ts - app.lastTs)) : 16.666;
  app.lastTs = ts;

  app.fpsFrames += 1;
  app.fpsAccum += dt;
  if (app.fpsAccum >= 500) {
    app.fps = Math.round((app.fpsFrames * 1000) / app.fpsAccum);
    app.fpsFrames = 0;
    app.fpsAccum = 0;
    updateBadge();
  }

  app.wasm.step_charts(dt);
  if (app.gpu) renderWebGPU();
  else renderCanvas2DFallback();
  drawOverlay();
  syncChrome();

  requestAnimationFrame(frame);
}

async function main() {
  app.gpuCanvas = document.getElementById("gpu-canvas");
  app.ovCanvas = document.getElementById("overlay-canvas");
  app.ovCtx = app.ovCanvas.getContext("2d");

  const [resp] = await Promise.all([fetch("./chart_studio.wasm"), StudioUI.loadFonts()]);
  const bytes = await resp.arrayBuffer();
  app.wasmKB = (bytes.byteLength / 1024).toFixed(1);

  const { instance } = await WebAssembly.instantiate(bytes, {});
  app.wasm = instance.exports;
  app.mem = app.wasm.memory;
  app.wasm.init_charts();

  app.views = {
    stream:  new Float32Array(app.mem.buffer, app.wasm.get_stream_ptr(), 256 * 4),
    candles: new Float32Array(app.mem.buffer, app.wasm.get_candles_ptr(), 64 * 8),
    bars:    new Float32Array(app.mem.buffer, app.wasm.get_bars_ptr(), 24 * 4),
    heat:    new Float32Array(app.mem.buffer, app.wasm.get_heatmap_ptr(), 32 * 16),
    hover:   new Float32Array(app.mem.buffer, app.wasm.get_hover_ptr(), 32),
    ticks:   new Float32Array(app.mem.buffer, app.wasm.get_ticks_ptr(), 64)
  };

  if (window.innerWidth < 760) app.wasm.set_focus_pane(1);
  if (StudioUI.reduced && app.views.hover[20]) app.wasm.toggle_stream();
  resizeCanvases();
  app.gpu = await initWebGPU(app.gpuCanvas);
  if (!app.gpu) {
    app.backend = "CANVAS2D";
    app.ctx2d = app.gpuCanvas.getContext("2d");
  }
  updateBadge();
  wireEvents();
  requestAnimationFrame(frame);
}

main().catch((err) => {
  console.error("ChartStudio boot error:", err);
  const b = document.getElementById("tech-badge");
  if (b) b.textContent = "BOOT ERROR — SEE CONSOLE";
});
