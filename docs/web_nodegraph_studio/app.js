const NODE_META = [
  { title: "AUDIO INPUT",    tag: "GAIN -2.4 DB" },
  { title: "FFT ANALYZER",   tag: "2048 PT HANN" },
  { title: "TIME CLOCK",     tag: "120.0 BPM" },
  { title: "CURL FIELD",     tag: "OCT 3 · 1.4X" },
  { title: "VORONOI SHADER", tag: "CELL F2-F1" },
  { title: "COLOR GRADE",    tag: "ACES FILMIC" },
  { title: "BLOOM PASS",     tag: "THRESH 0.72" },
  { title: "FINAL OUTPUT",   tag: "60 HZ · HDR" },
  { title: "SIGNAL PROBE",   tag: "LIVE SCOPE" }
];

const PORT_LABELS = [
  "AUDIO", "RMS",
  "AUDIO", "BASS", "FLUX",
  "PHASE", "BEAT",
  "PHASE", "RMS", "FLOW",
  "FLOW", "BEAT", "ALBEDO",
  "ALBEDO", "FLUX", "GRADED",
  "ALBEDO", "BASS", "GLOW",
  "GRADED", "GLOW", "AUDIO",
  "FLUX", "FLOW"
];

const THEME_NAMES = ["OBSIDIAN GRAPH", "BLUEPRINT LIGHT", "NORD STUDIO"];
const REJECT_MSGS = [
  "",
  "PORT TYPE MISMATCH — INCOMPATIBLE SIGNAL",
  "DAG CYCLE REJECTED — ACYCLIC GRAPH ENFORCED",
  "DUPLICATE WIRE — ALREADY CONNECTED",
  "SAME PORT DIRECTION — CONNECT OUT TO IN"
];

const MAX_NODES = 64;
const MAX_PORTS = 128;
const MAX_EDGES = 128;

function portHex(ptype, theme) {
  const light = theme === 1;
  const darkSet = ["#fabd3d", "#3dd6fa", "#38e694", "#bd75fa", "#fa618f", "#dbeaff"];
  const lightSet = ["#db850f", "#0a8fc7", "#0f9e5c", "#7a3dd1", "#d12e5c", "#385cc2"];
  return (light ? lightSet : darkSet)[ptype % 6];
}

function catHex(cat, theme) {
  if (theme === 1) return ["#149466", "#0f80bd", "#d17a14", "#7a42c7", "#c73866", "#296bd1"][cat % 6];
  if (theme === 2) return ["#8fbd8a", "#87bfd1", "#ebcc8c", "#b58fad", "#d18770", "#80a1c2"][cat % 6];
  return ["#29d18a", "#2ec2f0", "#f2ad33", "#ad6bfa", "#f55c85", "#529efa"][cat % 6];
}

const app = {
  wasm: null,
  mem: null,
  wasmKB: "27.0",
  backend: "WEBGPU",
  gpu: null,
  ctx2d: null,
  ovCtx: null,
  gpuCanvas: null,
  ovCanvas: null,
  dpr: 1,
  viewW: 1280,
  viewH: 720,
  spaceHeld: false,
  spacePanUsed: false,
  panActive: false,
  panLastX: 0,
  panLastY: 0,
  lastTs: 0,
  fpsFrames: 0,
  fpsAccum: 0,
  fps: 60,
  lastTheme: -1,
  uniformData: new Float32Array(36)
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
  if (app.wasm) app.wasm.set_viewport(w, h);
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

    const wgsl = await (await fetch("./nodegraph.wgsl")).text();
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

    const uniformBuf = device.createBuffer({
      size: 36 * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    const nodesBuf = device.createBuffer({
      size: MAX_NODES * 12 * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    });
    const portsBuf = device.createBuffer({
      size: MAX_PORTS * 8 * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    });
    const edgesBuf = device.createBuffer({
      size: MAX_EDGES * 12 * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    });

    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: { buffer: nodesBuf } },
        { binding: 2, resource: { buffer: portsBuf } },
        { binding: 3, resource: { buffer: edgesBuf } }
      ]
    });

    return { device, context, pipeline, uniformBuf, nodesBuf, portsBuf, edgesBuf, bindGroup };
  } catch (err) {
    console.warn("WebGPU unavailable, using Canvas 2D fallback:", err);
    return null;
  }
}

function renderWebGPU(cam, wire, marq, stats, nCnt, pCnt, eCnt, nPtr, pPtr, ePtr) {
  const g = app.gpu;
  const u = app.uniformData;
  u[0] = app.gpuCanvas.width;
  u[1] = app.gpuCanvas.height;
  u[2] = app.dpr;
  u[3] = stats[1];

  u[4] = cam[0];
  u[5] = cam[1];
  u[6] = cam[2];
  u[7] = stats[0];

  u[8] = nCnt;
  u[9] = pCnt;
  u[10] = eCnt;
  u[11] = stats[14];

  u[12] = wire[0];
  u[13] = wire[1];
  u[14] = wire[2];
  u[15] = wire[3];

  u[16] = wire[4];
  u[17] = wire[5];
  u[18] = wire[6];
  u[19] = 0;

  u[20] = marq[0];
  u[21] = marq[1];
  u[22] = marq[2];
  u[23] = marq[3];

  u[24] = marq[4];
  u[25] = 0;
  u[26] = 0;
  u[27] = 0;

  u[28] = cam[8];
  u[29] = cam[9];
  u[30] = cam[10];
  u[31] = cam[11];

  u[32] = cam[12];
  u[33] = cam[13];
  u[34] = cam[14];
  u[35] = cam[15];

  // Zero-copy upload straight from Blood WASM linear memory
  g.device.queue.writeBuffer(g.uniformBuf, 0, u);
  if (nCnt > 0) g.device.queue.writeBuffer(g.nodesBuf, 0, app.mem.buffer, nPtr, nCnt * 12 * 4);
  if (pCnt > 0) g.device.queue.writeBuffer(g.portsBuf, 0, app.mem.buffer, pPtr, pCnt * 8 * 4);
  if (eCnt > 0) g.device.queue.writeBuffer(g.edgesBuf, 0, app.mem.buffer, ePtr, eCnt * 12 * 4);

  const enc = g.device.createCommandEncoder();
  const pass = enc.beginRenderPass({
    colorAttachments: [{
      view: g.context.getCurrentTexture().createView(),
      loadOp: "clear",
      storeOp: "store",
      clearValue: { r: 0.04, g: 0.05, b: 0.08, a: 1 }
    }]
  });
  pass.setPipeline(g.pipeline);
  pass.setBindGroup(0, g.bindGroup);
  pass.draw(3, 1, 0, 0);
  pass.end();
  g.device.queue.submit([enc.finish()]);
}

function renderCanvas2D(cam, nodes, ports, edges, wire, marq, stats, nCnt, pCnt, eCnt) {
  const ctx = app.ctx2d;
  const w = app.viewW;
  const h = app.viewH;
  const theme = Math.round(stats[0]);
  const isLight = theme === 1;
  const isNord = theme === 2;
  const cx = cam[0], cy = cam[1], z = Math.max(cam[2], 0.05);
  const t = stats[1];

  ctx.save();
  ctx.scale(app.dpr, app.dpr);
  ctx.fillStyle = isLight ? "#eef4fa" : isNord ? "#222938" : "#0b0f18";
  ctx.fillRect(0, 0, w, h);

  // World-space transform
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.scale(z, z);
  ctx.translate(-cx, -cy);

  // Dot grid
  const step = 24;
  const x0 = Math.floor((cx - w * 0.5 / z) / step) * step;
  const x1 = cx + w * 0.5 / z;
  const y0 = Math.floor((cy - h * 0.5 / z) / step) * step;
  const y1 = cy + h * 0.5 / z;
  ctx.fillStyle = isLight ? "rgba(90,120,160,0.38)" : "rgba(95,130,175,0.28)";
  if (z > 0.35) {
    for (let gx = x0; gx <= x1; gx += step) {
      for (let gy = y0; gy <= y1; gy += step) {
        const maj = (gx % 120 === 0 && gy % 120 === 0);
        const r = maj ? 2.1 / z : 1.1 / z;
        ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
      }
    }
  }

  // Edges + packets
  for (let i = 0; i < eCnt; i++) {
    const b = i * 12;
    const p0x = edges[b], p0y = edges[b + 1], p1x = edges[b + 2], p1y = edges[b + 3];
    const p2x = edges[b + 4], p2y = edges[b + 5], p3x = edges[b + 6], p3y = edges[b + 7];
    const ptype = Math.round(edges[b + 8]);
    const phase = edges[b + 9];
    const fl = Math.round(edges[b + 11]);
    const col = portHex(ptype, theme);
    ctx.strokeStyle = col;
    ctx.lineWidth = (fl & 1) ? 3.5 : (fl & 2) ? 2.8 : 2.2;
    ctx.beginPath();
    ctx.moveTo(p0x, p0y);
    ctx.bezierCurveTo(p1x, p1y, p2x, p2y, p3x, p3y);
    ctx.stroke();

    const u = phase, inv = 1 - u;
    const px = inv * inv * inv * p0x + 3 * inv * inv * u * p1x + 3 * inv * u * u * p2x + u * u * u * p3x;
    const py = inv * inv * inv * p0y + 3 * inv * inv * u * p1y + 3 * inv * u * u * p2y + u * u * u * p3y;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nodes
  for (let i = 0; i < nCnt; i++) {
    const b = i * 12;
    const fl = Math.round(nodes[b + 5]);
    if ((fl & 1) === 0) continue;
    const nx = nodes[b], ny = nodes[b + 1], nw = nodes[b + 2], nh = nodes[b + 3];
    const cat = Math.round(nodes[b + 4]);
    const sel = (fl & 2) !== 0;
    const cCol = catHex(cat, theme);

    ctx.fillStyle = isLight ? "#f8fbff" : isNord ? "#2c3445" : "#151c29";
    ctx.strokeStyle = sel ? "#38bdf8" : (isLight ? "#b4c6dc" : "#2b3b54");
    ctx.lineWidth = sel ? 2 : 1.2;
    ctx.beginPath();
    ctx.roundRect(nx, ny, nw, nh, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = cCol;
    ctx.fillRect(nx + 1, ny + 1, nw - 2, 3);

    // Param bars
    const p0 = Math.max(0.08, Math.min(0.96, nodes[b + 6] + 0.08 * Math.sin(t * 2.8 + i * 1.1)));
    ctx.fillStyle = isLight ? "#d6e2f0" : "#0c111b";
    ctx.fillRect(nx + 14, ny + nh - 22, nw - 28, 5);
    ctx.fillStyle = cCol;
    ctx.fillRect(nx + 14, ny + nh - 22, (nw - 28) * p0, 5);
  }

  // Ports
  for (let i = 0; i < pCnt; i++) {
    const b = i * 8;
    const fl = Math.round(ports[b + 3]);
    if ((fl & 1) === 0) continue;
    const px = ports[b], py = ports[b + 1];
    const ptype = Math.round(ports[b + 2]);
    const col = portHex(ptype, theme);
    ctx.fillStyle = isLight ? "#f5f8fc" : "#0b0f18";
    ctx.beginPath();
    ctx.arc(px, py, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (fl & 2) {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(px, py, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Drag preview wire
  if (wire[0] > 0.5) {
    const p0x = wire[2], p0y = wire[3], p3x = wire[4], p3y = wire[5];
    const handle = Math.min(260, Math.max(48, Math.max(Math.abs(p3x - p0x) * 0.48, 52) + Math.abs(p3y - p0y) * 0.1));
    ctx.strokeStyle = portHex(Math.round(wire[6]), theme);
    ctx.lineWidth = wire[1] > 0.5 ? 3 : 2.2;
    if (wire[1] < 0.5) ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(p0x, p0y);
    ctx.bezierCurveTo(p0x + handle, p0y, p3x - handle, p3y, p3x, p3y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Marquee
  if (marq[0] > 0.5) {
    const rx = Math.min(marq[1], marq[3]);
    const ry = Math.min(marq[2], marq[4]);
    const rw = Math.abs(marq[3] - marq[1]);
    const rh = Math.abs(marq[4] - marq[2]);
    ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.4 / z;
    ctx.setLineDash([6 / z, 4 / z]);
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.setLineDash([]);
  }

  ctx.restore();

  // Minimap
  const mx = cam[8], my = cam[9], mw = cam[10], mh = cam[11];
  ctx.fillStyle = isLight ? "rgba(244,248,252,0.92)" : "rgba(13,18,28,0.9)";
  ctx.strokeStyle = isLight ? "#adc0d6" : "#3a506e";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 6);
  ctx.fill();
  ctx.stroke();

  const wx = cam[12], wy = cam[13], ww = Math.max(cam[14], 1), wh = Math.max(cam[15], 1);
  for (let i = 0; i < nCnt; i++) {
    const b = i * 12;
    if ((Math.round(nodes[b + 5]) & 1) === 0) continue;
    const rx = mx + ((nodes[b] - wx) / ww) * mw;
    const ry = my + ((nodes[b + 1] - wy) / wh) * mh;
    const rw = (nodes[b + 2] / ww) * mw;
    const rh = (nodes[b + 3] / wh) * mh;
    ctx.fillStyle = catHex(Math.round(nodes[b + 4]), theme);
    ctx.fillRect(rx, ry, Math.max(3, rw), Math.max(2, rh));
  }
  const vrx = mx + ((cx - w * 0.5 / z - wx) / ww) * mw;
  const vry = my + ((cy - h * 0.5 / z - wy) / wh) * mh;
  ctx.strokeStyle = isLight ? "#0284c7" : "#38bdf8";
  ctx.strokeRect(vrx, vry, (w / z / ww) * mw, (h / z / wh) * mh);

  ctx.restore();
}

function renderTypographyOverlay(cam, nodes, ports, stats, nCnt, pCnt) {
  const ctx = app.ovCtx;
  const w = app.viewW;
  const h = app.viewH;
  const theme = Math.round(stats[0]);
  const isLight = theme === 1;
  const cx = cam[0], cy = cam[1], z = Math.max(cam[2], 0.05);

  ctx.save();
  ctx.setTransform(app.dpr, 0, 0, app.dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const worldToScreen = (wx, wy) => [
    (wx - cx) * z + w * 0.5,
    (wy - cy) * z + h * 0.5
  ];

  // Draw crisp node titles, parameter tags & port labels scaled cleanly to zoom
  if (z >= 0.36) {
    const alpha = Math.min(1, (z - 0.36) / 0.22);
    ctx.globalAlpha = alpha;
    const titlePx = Math.max(8, Math.min(20, 10.5 * z));
    const tagPx = Math.max(7, Math.min(16, 8.5 * z));
    const portPx = Math.max(7, Math.min(16, 8.8 * z));

    for (let i = 0; i < nCnt; i++) {
      const b = i * 12;
      const fl = Math.round(nodes[b + 5]);
      if ((fl & 1) === 0) continue;
      const nx = nodes[b], ny = nodes[b + 1], nw = nodes[b + 2], nh = nodes[b + 3];
      const [sx, sy] = worldToScreen(nx, ny);
      const sw = nw * z;
      const sh = nh * z;
      if (sx + sw < -20 || sx > w + 20 || sy + sh < -20 || sy > h + 20) continue;

      const meta = NODE_META[i] || { title: `NODE ${i + 1}`, tag: "" };
      ctx.font = `700 ${titlePx.toFixed(1)}px "JetBrains Mono", "SF Mono", ui-monospace, monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = isLight ? "#0f1d2e" : "#eaf2fc";
      ctx.fillText(meta.title, sx + 10 * z, sy + 15.5 * z);

      if (meta.tag && z >= 0.52) {
        ctx.font = `600 ${tagPx.toFixed(1)}px "JetBrains Mono", "SF Mono", ui-monospace, monospace`;
        ctx.fillStyle = isLight ? "#4a6482" : "#7e95b5";
        ctx.fillText(meta.tag, sx + 14 * z, sy + (nh - 31) * z);
      }
    }

    if (z >= 0.48) {
      ctx.font = `600 ${portPx.toFixed(1)}px "JetBrains Mono", "SF Mono", ui-monospace, monospace`;
      ctx.textBaseline = "middle";
      for (let i = 0; i < pCnt; i++) {
        const b = i * 8;
        const fl = Math.round(ports[b + 3]);
        if ((fl & 1) === 0) continue;
        const px = ports[b], py = ports[b + 1];
        const isOut = (fl & 16) !== 0;
        const isSnap = (fl & 8) !== 0;
        const [sx, sy] = worldToScreen(px, py);
        if (sx < -40 || sx > w + 40 || sy < -20 || sy > h + 20) continue;
        const lbl = PORT_LABELS[i] || `P${i}`;
        ctx.textAlign = isOut ? "right" : "left";
        ctx.fillStyle = isSnap ? "#ffffff" : (isLight ? "#2a415e" : "#b8cae0");
        ctx.fillText(lbl, sx + (isOut ? -11 : 11) * z, sy);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Minimap header label
  const mx = cam[8], my = cam[9];
  ctx.font = "700 9px \"JetBrains Mono\", ui-monospace, monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = isLight ? "rgba(30,52,80,0.72)" : "rgba(170,198,230,0.72)";
  ctx.fillText("MINIMAP · PAN", mx + 8, my + 6);

  ctx.restore();
}

function syncHud(cam, stats) {
  const theme = Math.round(stats[0]);
  if (theme !== app.lastTheme) {
    app.lastTheme = theme;
    document.documentElement.dataset.theme = String(theme);
    const tl = document.getElementById("theme-label");
    if (tl) tl.textContent = `// ${THEME_NAMES[theme] || "OBSIDIAN GRAPH"}`;
  }

  document.getElementById("st-nodes").textContent = String(Math.round(stats[2]));
  document.getElementById("st-edges").textContent = String(Math.round(stats[4]));
  document.getElementById("st-sel").textContent = String(Math.round(stats[5]));
  document.getElementById("st-zoom").textContent = `${Math.round(cam[2] * 100)}%`;
  document.getElementById("st-undo").textContent = `${Math.round(stats[6])}/${Math.round(stats[7])}`;

  const demoBtn = document.getElementById("btn-demo");
  if (demoBtn) demoBtn.classList.toggle("is-active", stats[8] > 0.5);

  const toast = document.getElementById("reject-toast");
  const reason = Math.round(stats[13]);
  const flash = stats[14];
  if (toast) {
    if (flash > 0.08 && reason > 0 && REJECT_MSGS[reason]) {
      toast.textContent = REJECT_MSGS[reason];
      toast.classList.add("visible");
    } else {
      toast.classList.remove("visible");
    }
  }
}

function frame(ts) {
  if (!app.lastTs) app.lastTs = ts;
  const dtMs = Math.min(50, Math.max(1, ts - app.lastTs));
  app.lastTs = ts;

  app.fpsFrames++;
  app.fpsAccum += dtMs;
  if (app.fpsAccum >= 500) {
    app.fps = Math.round((app.fpsFrames * 1000) / app.fpsAccum);
    app.fpsFrames = 0;
    app.fpsAccum = 0;
    updateBadge();
  }

  const ex = app.wasm;
  ex.step_graph(dtMs);

  const nCnt = ex.get_node_count();
  const pCnt = ex.get_port_count();
  const eCnt = ex.get_edge_count();
  const nPtr = ex.get_nodes_ptr();
  const pPtr = ex.get_ports_ptr();
  const ePtr = ex.get_edges_ptr();

  const cam = new Float32Array(app.mem.buffer, ex.get_camera_ptr(), 16);
  const wire = new Float32Array(app.mem.buffer, ex.get_drag_wire_ptr(), 8);
  const marq = new Float32Array(app.mem.buffer, ex.get_marquee_ptr(), 8);
  const stats = new Float32Array(app.mem.buffer, ex.get_stats_ptr(), 16);
  const nodes = new Float32Array(app.mem.buffer, nPtr, nCnt * 12);
  const ports = new Float32Array(app.mem.buffer, pPtr, pCnt * 8);

  if (app.gpu) {
    renderWebGPU(cam, wire, marq, stats, nCnt, pCnt, eCnt, nPtr, pPtr, ePtr);
  } else if (app.ctx2d) {
    const edges = new Float32Array(app.mem.buffer, ePtr, Math.max(eCnt, 1) * 12);
    renderCanvas2D(cam, nodes, ports, edges, wire, marq, stats, nCnt, pCnt, eCnt);
  }

  renderTypographyOverlay(cam, nodes, ports, stats, nCnt, pCnt);
  syncHud(cam, stats);

  requestAnimationFrame(frame);
}

function bindControls() {
  const canvas = app.gpuCanvas;
  const relPos = (ev) => {
    const r = canvas.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top];
  };

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const [sx, sy] = relPos(ev);
    if (ev.button === 1 || (ev.button === 0 && app.spaceHeld)) {
      app.panActive = true;
      app.spacePanUsed = app.spaceHeld;
      app.panLastX = sx;
      app.panLastY = sy;
      canvas.style.cursor = "grabbing";
      return;
    }
    if (ev.button !== 0) return;
    const mode = app.wasm.pointer_down(sx, sy, ev.shiftKey ? 1 : 0);
    canvas.style.cursor = (mode === 1 || mode === 5) ? "grabbing" : mode === 3 ? "crosshair" : "default";
  });

  canvas.addEventListener("pointermove", (ev) => {
    const [sx, sy] = relPos(ev);
    if (app.panActive) {
      app.wasm.pan_canvas(sx - app.panLastX, sy - app.panLastY);
      app.panLastX = sx;
      app.panLastY = sy;
      return;
    }
    app.wasm.pointer_move(sx, sy);
  });

  const endPointer = (ev) => {
    const [sx, sy] = relPos(ev);
    if (app.panActive) {
      app.panActive = false;
      canvas.style.cursor = app.spaceHeld ? "grab" : "default";
      return;
    }
    app.wasm.pointer_up(sx, sy);
    canvas.style.cursor = app.spaceHeld ? "grab" : "default";
  };
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);

  canvas.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const [sx, sy] = relPos(ev);
    app.wasm.wheel_zoom(sx, sy, ev.deltaY);
  }, { passive: false });

  document.getElementById("btn-theme").addEventListener("click", () => app.wasm.cycle_theme());
  document.getElementById("btn-fit").addEventListener("click", () => app.wasm.fit_all());
  document.getElementById("btn-undo").addEventListener("click", () => app.wasm.undo());
  document.getElementById("btn-redo").addEventListener("click", () => app.wasm.redo());
  document.getElementById("btn-delete").addEventListener("click", () => app.wasm.delete_selected());
  document.getElementById("btn-demo").addEventListener("click", () => app.wasm.toggle_demo());

  window.addEventListener("keydown", (ev) => {
    if (ev.target && (ev.target.tagName === "INPUT" || ev.target.tagName === "TEXTAREA")) return;
    const k = ev.key.toLowerCase();
    if (ev.code === "Space") {
      ev.preventDefault();
      if (!app.spaceHeld) {
        app.spaceHeld = true;
        app.spacePanUsed = false;
        canvas.style.cursor = "grab";
      }
      return;
    }
    if ((ev.metaKey || ev.ctrlKey) && k === "z") {
      ev.preventDefault();
      if (ev.shiftKey) app.wasm.redo(); else app.wasm.undo();
      return;
    }
    if (k === "t") { ev.preventDefault(); app.wasm.cycle_theme(); }
    else if (k === "f") { ev.preventDefault(); app.wasm.fit_all(); }
    else if (k === "z") { ev.preventDefault(); app.wasm.undo(); }
    else if (k === "y") { ev.preventDefault(); app.wasm.redo(); }
    else if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); app.wasm.delete_selected(); }
  });

  window.addEventListener("keyup", (ev) => {
    if (ev.code === "Space") {
      const wasPan = app.spacePanUsed;
      app.spaceHeld = false;
      app.spacePanUsed = false;
      canvas.style.cursor = "default";
      if (!wasPan) app.wasm.toggle_demo();
    }
  });

  window.addEventListener("resize", resizeCanvases);
}

async function boot() {
  app.gpuCanvas = document.getElementById("gpu-canvas");
  app.ovCanvas = document.getElementById("overlay-canvas");
  app.ovCtx = app.ovCanvas.getContext("2d");

  const resp = await fetch("./nodegraph_studio.wasm");
  const buf = await resp.arrayBuffer();
  app.wasmKB = (buf.byteLength / 1024).toFixed(1);
  const { instance } = await WebAssembly.instantiate(buf, {});
  app.wasm = instance.exports;
  app.mem = instance.exports.memory;
  app.wasm.init_graph();

  resizeCanvases();
  app.wasm.fit_all();

  app.gpu = await initWebGPU(app.gpuCanvas);
  if (!app.gpu) {
    app.backend = "CANVAS 2D";
    app.ctx2d = app.gpuCanvas.getContext("2d");
  }
  updateBadge();
  bindControls();
  requestAnimationFrame(frame);
}

boot();
