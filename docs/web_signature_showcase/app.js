const THEMES = ["industrial", "paper", "nord"];
const palettes = [
  StudioUI.palette,
  {bed:"#f5f7fa", face:"#fff", raised:"#eff3f7", rule:"#d2d9e1", edge:"#657489",
   ink:"#0e1825", muted:"#465771", secondary:"#324561", signal:"#2446bd",
   info:"#155487", ok:"#216b47", warn:"#855708", fault:"#b43151"},
  {bed:"#1b2230", face:"#232c3d", raised:"#2c374c", rule:"#3c4960", edge:"#788ea9",
   ink:"#eceff4", muted:"#a4b2ca", secondary:"#d7dfed", signal:"#88c0d0",
   info:"#8fbcbb", ok:"#a3be8c", warn:"#ebcb8b", fault:"#d694b8"}
];
const display = '600 13px "IBM Plex Sans Condensed", sans-serif';
const displaySmall = '600 11px "IBM Plex Sans Condensed", sans-serif';
const data = '400 11px "JetBrains Mono", monospace';
const smallData = '400 10px "JetBrains Mono", monospace';
const headerWidth = width => width < 570 ? 98 : 152;
const edgeIndex = ["square", "chamfered", "rounded"].indexOf(StudioUI.edges);

const NODE_NAMES = ["TIME LFO", "CURL MOD", "IOR MIXER", "PRISM OPTICS", "CHROMATIC DISP", "VIEWPORT"];
const EDGES = [[0,1],[0,2],[1,2],[1,3],[2,3],[2,4],[3,4],[4,5],[3,5]];
const TRACK_NAMES = ["IOR CURVE", "DISPERSION", "LENS ANGLE", "SPECTRUM RAMP"];
const PLUGINS = [
  { bit: 0, name: "OpticsPlugin v1.4.0", caps: "WIDGET | SHADER | THEME" },
  { bit: 1, name: "SignalGraphPlugin v1.2.0", caps: "WIDGET | DATA | CMD" },
  { bit: 2, name: "TimelinePlugin v1.3.0", caps: "WIDGET | SEQ | CMD" },
  { bit: 3, name: "TelemetryPlugin v1.1.0", caps: "WIDGET | HUD | PASS" },
];
const COMMANDS = [
  { title: "Optics: Jump to Peak Dispersion (6.2s)", kbd: "6.2 s", run: (ex) => ex.scrub_to(6.2) },
  { title: "Theme: Industrial", kbd: "1", run: (ex, ui) => ui.setTheme(0) },
  { title: "Theme: Paper Optics (Daylight)", kbd: "2", run: (ex, ui) => ui.setTheme(1) },
  { title: "Theme: Nord Glass", kbd: "3", run: (ex, ui) => ui.setTheme(2) },
  { title: "Plugin: Toggle OpticsPlugin", kbd: "Opt", run: (ex, ui) => ui.togglePlugin(0) },
  { title: "Plugin: Toggle SignalGraphPlugin", kbd: "DAG", run: (ex, ui) => ui.togglePlugin(1) },
  { title: "Plugin: Toggle TelemetryPlugin", kbd: "HUD", run: (ex, ui) => ui.togglePlugin(3) },
  { title: "Plugin: Toggle TimelinePlugin", kbd: "SEQ", run: (ex, ui) => ui.togglePlugin(2) },
  { title: "Timeline: Toggle Playback", kbd: "Space", run: (ex, ui) => ui.togglePlay() },
];

async function initWebGPU(canvas, wgslCode) {
  if (!navigator.gpu) return null;
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  const ctx = canvas.getContext("webgpu");
  const format = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format, alphaMode: "opaque" });
  const mod = device.createShaderModule({ code: wgslCode });
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module: mod, entryPoint: "vs_main" },
    fragment: { module: mod, entryPoint: "fs_main", targets: [{ format }] },
    primitive: { topology: "triangle-list" },
  });
  const uBuf = device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uBuf } }],
  });
  return { device, ctx, pipeline, uBuf, bindGroup, uArr: new Float32Array(16) };
}

function drawOpticsCanvas2D(ctx, w, h, st) {
  const isPaper = st.theme === 1;
  ctx.fillStyle = palettes[st.theme].bed;
  ctx.fillRect(0, 0, w, h);

  // Keep the industrial bench dark around the spectral beam.
  const g1 = ctx.createRadialGradient(w * 0.32, h * 0.36, 10, w * 0.32, h * 0.36, w * 0.42);
  g1.addColorStop(0, `hsla(${st.hue}, 88%, ${isPaper ? 68 : 55}%, ${isPaper ? 0.32 : st.theme ? 0.44 : 0.09})`);
  g1.addColorStop(1, "transparent");
  ctx.fillStyle = g1; ctx.fillRect(0, 0, w, h);

  const g2 = ctx.createRadialGradient(w * 0.70, h * 0.62, 10, w * 0.70, h * 0.62, w * 0.45);
  g2.addColorStop(0, `hsla(${(st.hue + 120) % 360}, 86%, ${isPaper ? 66 : 54}%, ${isPaper ? 0.28 : st.theme ? 0.38 : 0.08})`);
  g2.addColorStop(1, "transparent");
  ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h);

  // Optical precision grid
  ctx.strokeStyle = palettes[st.theme].rule;
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

  // Diagonal spectral beam
  const bg = ctx.createLinearGradient(0, h * 0.75, w, h * 0.25);
  bg.addColorStop(0, `hsla(${st.hue}, 92%, 60%, 0.75)`);
  bg.addColorStop(0.5, `hsla(${(st.hue + 95) % 360}, 92%, 62%, 0.85)`);
  bg.addColorStop(1, `hsla(${(st.hue + 200) % 360}, 92%, 60%, 0.75)`);
  ctx.strokeStyle = bg; ctx.lineWidth = st.theme ? 10 : 3;
  ctx.beginPath(); ctx.moveTo(0, h * 0.72); ctx.lineTo(w, h * 0.28); ctx.stroke();

  // Canvas fallback. Split the edge strokes and magnify the grid inside
  // the clear aperture when the hardware refraction shader is unavailable.
  const scale = Math.min(w / 680, h / 380);
  const split = st.disp * 70 * scale;
  function lens(x, y, angle, rw, rh, radius) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (st.plugins & 1) {
      for (const [dx, col] of [[-split, "#ff957a99"], [split, "#7fb6ea99"]]) {
        ctx.beginPath();
        StudioUI.panelPath(ctx, -rw + dx, -rh, rw*2, rh*2, radius);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5 * scale;
        ctx.stroke();
      }
      ctx.beginPath();
      StudioUI.panelPath(ctx, -rw, -rh, rw*2, rh*2, radius);
      ctx.clip();
      ctx.save();
      ctx.rotate(-angle);
      const mag = 1 + (st.ior - 1) * .25;
      ctx.drawImage(ctx.canvas, -x*mag, -y*mag, w*mag, h*mag);
      ctx.restore();
      ctx.fillStyle = isPaper ? "#ffffff38" : "#e5eff613";
      ctx.fill();
      const rim = ctx.createLinearGradient(-rw, -rh, rw, rh);
      rim.addColorStop(0, "#ffffffda");
      rim.addColorStop(.25, "#9ccbdb55");
      rim.addColorStop(.65, "#8199a12e");
      rim.addColorStop(1, "#ffffffaf");
      ctx.strokeStyle = rim;
      ctx.lineWidth = 22 * scale;
      ctx.stroke();
    }
    ctx.beginPath();
    StudioUI.panelPath(ctx, -rw, -rh, rw*2, rh*2, radius);
    ctx.strokeStyle = isPaper ? "#254881" : "#e2f1f2";
    ctx.lineWidth = 2 * scale;
    ctx.stroke();
    ctx.restore();
  }
  if (st.plugins & 1) lens(w*.2, h*.24, 0, 68*scale, 30*scale, 22*scale);
  lens(w*.53, h*.5, st.angle * Math.PI / 180, 111*scale, 76*scale, 32*scale);
  ctx.save();
  ctx.beginPath();
  ctx.arc(w*.53, h*.5, (32 + 12 * st.morph)*scale, 0, Math.PI * 2);
  ctx.strokeStyle = isPaper ? "#2563eb" : "#c5cbcb"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
}

async function boot() {
  await StudioUI.loadFonts();
  const [wasmBytes, wgslCode] = await Promise.all([
    fetch("./signature_showcase.wasm").then((r) => r.arrayBuffer()),
    fetch("./signature.wgsl").then((r) => r.text()),
  ]);
  document.getElementById("wasm-size").textContent = `${(wasmBytes.byteLength / 1024).toFixed(1)} KB`;

  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const ex = instance.exports;
  ex.init_studio();
  const BASE = ex.get_state_ptr();
  const u32 = new Uint32Array(ex.memory.buffer, BASE, 64);
  const f32 = new Float32Array(ex.memory.buffer, BASE, 64);
  const nodesF = new Float32Array(ex.memory.buffer, BASE + 256, 48);
  const curvesF = new Float32Array(ex.memory.buffer, BASE + 512, 512);
  const kfsF = new Float32Array(ex.memory.buffer, BASE + 2560, 192);
  const ringF = new Float32Array(ex.memory.buffer, BASE + 3584, 128);

  const opticsCanvas = document.getElementById("optics-canvas");
  const dagCanvas = document.getElementById("dag-canvas");
  const tlCanvas = document.getElementById("tl-canvas");
  const hudCanvas = document.getElementById("hud-canvas");
  const gpu = await initWebGPU(opticsCanvas, wgslCode);
  const optics2d = gpu ? null : opticsCanvas.getContext("2d");
  document.getElementById("gpu-backend").textContent = gpu ? "WebGPU (signature.wgsl)" : "Canvas2D Optics Fallback";
  document.getElementById("optics-meta").textContent = gpu ? "WebGPU // SNELL RGB" : "Canvas2D // PREVIEW";

  let pending = false;
  function invalidate() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(frame);
    }
  }
  function pressed(button, value) {
    button.classList.toggle("active", value);
    button.setAttribute("aria-pressed", String(value));
  }
  function syncControls() {
    document.querySelectorAll("#theme-bar [data-theme]").forEach(b =>
      pressed(b, Number(b.dataset.theme) === u32[1]));
    const mask = u32[2];
    document.querySelectorAll("#plugin-bar button").forEach(b =>
      pressed(b, Boolean(mask & (1 << Number(b.dataset.plug)))));
    document.getElementById("tel-hud").style.display = mask & 8 ? "block" : "none";
    document.getElementById("dag-meta").textContent = mask & 2 ? "6 nodes · drag to move" : "Graph offline";
    document.getElementById("tl-meta").textContent = mask & 4 ? "Scrub or drag keyframes" : "Timeline offline";
  }
  const ui = {
    setTheme(i) {
      ex.set_theme(i);
      document.documentElement.dataset.theme = THEMES[i];
      syncControls();
      invalidate();
    },
    togglePlugin(bit) {
      ex.toggle_plugin(bit);
      syncControls();
      invalidate();
    },
    togglePlay() {
      const p = ex.toggle_play();
      document.getElementById("btn-play").textContent = p ? "Pause" : "Play";
      invalidate();
    },
  };
  syncControls();
  function reduceMotion() {
    if (StudioUI.reduced && u32[3]) ui.togglePlay();
    invalidate();
  }
  window.addEventListener("resize", invalidate);
  window.addEventListener("studio-motion", reduceMotion);

  document.querySelectorAll("#theme-bar button[data-theme]").forEach((b) =>
    b.addEventListener("click", () => ui.setTheme(Number(b.dataset.theme)))
  );
  document.querySelectorAll("#plugin-bar button").forEach((b) =>
    b.addEventListener("click", () => ui.togglePlugin(Number(b.dataset.plug)))
  );
  document.getElementById("btn-play").addEventListener("click", () => ui.togglePlay());

  // Command Palette (Cmd+K)
  const modal = document.getElementById("palette-modal");
  const pInput = document.getElementById("palette-input");
  const cmdList = document.getElementById("cmd-list");
  const manList = document.getElementById("manifest-list");
  function renderPalette() {
    const q = pInput.value.trim().toLowerCase();
    const matches = COMMANDS.filter((c) => !q || c.title.toLowerCase().includes(q));
    cmdList.innerHTML = "";
    matches.forEach(c => {
      const d = document.createElement("button");
      d.className = "cmd-item";
      d.innerHTML = `<span>${c.title}</span><span class="mono">${c.kbd}</span>`;
      d.onclick = () => { c.run(ex, ui); closePalette(); invalidate(); };
      cmdList.appendChild(d);
    });
    const pm = u32[2];
    manList.innerHTML = PLUGINS.map((p) => {
      const on = Boolean((pm >> p.bit) & 1);
      return `<div class="m-row"><div><strong>${p.name}</strong><div style="font-size:10px;opacity:0.7">${p.caps}</div></div><span class="mono" style="color:${on ? "var(--ok)" : "var(--muted)"}">${on ? "LIVE" : "OFF"}</span></div>`;
    }).join("");
  }
  function openPalette() { pInput.value = ""; renderPalette(); modal.showModal(); }
  function closePalette() { modal.close(); }
  document.getElementById("btn-palette").addEventListener("click", openPalette);
  modal.addEventListener("click", (e) => { if (e.target === modal) closePalette(); });
  pInput.addEventListener("input", renderPalette);
  pInput.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); cmdList.firstElementChild?.click(); }
    if (e.key === "ArrowDown") { e.preventDefault(); cmdList.firstElementChild?.focus(); }
  });
  cmdList.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? e.target.nextElementSibling : e.target.previousElementSibling;
      (next || pInput).focus();
    }
  });
  window.addEventListener("keydown", e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      modal.open ? closePalette() : openPalette();
    } else if (!modal.open && !e.altKey && !e.ctrlKey && !e.metaKey) {
      if (/^[1-3]$/.test(e.key)) ui.setTheme(Number(e.key) - 1);
      if (e.key === " " && e.target === document.body) {
        e.preventDefault();
        ui.togglePlay();
      }
    }
  });

  // Interactive Signal DAG dragging
  let dragNode = -1, dragOffX = 0, dragOffY = 0;
  dagCanvas.addEventListener("pointerdown", (e) => {
    const r = dagCanvas.getBoundingClientRect();
    const sx = 572 / r.width, sy = 320 / r.height;
    const gx = (e.clientX - r.left) * sx, gy = (e.clientY - r.top) * sy;
    for (let i = 5; i >= 0; i--) {
      const b = i * 8;
      if (gx >= nodesF[b] && gx <= nodesF[b] + nodesF[b+2] && gy >= nodesF[b+1] && gy <= nodesF[b+1] + nodesF[b+3]) {
        dragNode = i; dragOffX = gx - nodesF[b]; dragOffY = gy - nodesF[b+1];
        dagCanvas.setPointerCapture(e.pointerId);
        break;
      }
    }
  });
  dagCanvas.addEventListener("pointermove", (e) => {
    if (dragNode < 0) return;
    const r = dagCanvas.getBoundingClientRect();
    const gx = (e.clientX - r.left) * (572 / r.width) - dragOffX;
    const gy = (e.clientY - r.top) * (320 / r.height) - dragOffY;
    ex.drag_node(dragNode, gx, gy);
    invalidate();
  });
  dagCanvas.addEventListener("lostpointercapture", () => { dragNode = -1; });

  // Interactive Timeline scrubbing + keyframe diamond dragging
  let scrubbing = false, dragKf = -1;
  tlCanvas.addEventListener("pointerdown", (e) => {
    const r = tlCanvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const HDR_W = headerWidth(r.width);
    if (x < HDR_W - 9) return;
    const laneW = r.width - HDR_W - 10;
    const dur = f32[10];
    // Hit test keyframe diamonds first
    const rh = (r.height - 22) / 4;
    for (let k = 0; k < u32[6]; k++) {
      const b = k * 8;
      const trk = Math.round(kfsF[b]);
      const kx = HDR_W + (kfsF[b+1] / dur) * laneW;
      const ky = 22 + trk * rh + (trk === 3 ? rh * 0.5 : 8 + (1 - kfsF[b+2]) * (rh - 16));
      if (Math.hypot(x - kx, y - ky) < 11) {
        dragKf = k; tlCanvas.setPointerCapture(e.pointerId); return;
      }
    }
    scrubbing = true;
    tlCanvas.setPointerCapture(e.pointerId);
    ex.scrub_to(Math.max(0, Math.min(1, (x - HDR_W) / laneW)) * dur);
    invalidate();
  });
  tlCanvas.addEventListener("pointermove", (e) => {
    const r = tlCanvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const HDR_W = headerWidth(r.width);
    const laneW = r.width - HDR_W - 10, dur = f32[10];
    if (dragKf >= 0) {
      const trk = Math.round(kfsF[dragKf * 8]);
      const rh = (r.height - 22) / 4;
      const nt = Math.max(0, Math.min(dur, ((x - HDR_W) / laneW) * dur));
      const nv = Math.max(0.04, Math.min(0.98, 1 - (y - (22 + trk * rh + 8)) / Math.max(rh - 16, 8)));
      ex.move_keyframe(dragKf, nt, nv);
      invalidate();
    } else if (scrubbing) {
      ex.scrub_to(Math.max(0, Math.min(1, (x - HDR_W) / laneW)) * dur);
      invalidate();
    }
  });
  tlCanvas.addEventListener("lostpointercapture", () => { scrubbing = false; dragKf = -1; });

  function syncSize(c) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(c.clientWidth * dpr));
    const h = Math.max(1, Math.floor(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return { w, h, dpr };
  }

  let lastTs = 0;
  function frame(now) {
    pending = false;
    if (u32[3]) {
      ex.step_studio(lastTs ? Math.min(.05, (now - lastTs)/1000) : 1/60);
      lastTs = now;
    } else {
      lastTs = 0;
    }

    const st = {
      theme: u32[1], plugins: u32[2], time: f32[8], ph: f32[9], dur: f32[10],
      ior: f32[13], disp: f32[14], angle: f32[15], hue: f32[16], morph: f32[17],
      etaR: f32[18], etaG: f32[19], etaB: f32[20], f0: f32[21], bw: f32[22], bd: f32[23],
    };

    const mm = String(Math.floor(st.ph / 60)).padStart(2, "0");
    const ss = String(Math.floor(st.ph % 60)).padStart(2, "0");
    const ff = String(Math.floor((st.ph * 60) % 60)).padStart(2, "0");
    document.getElementById("hdr-readout").textContent = `${mm}:${ss}:${ff}  /  IOR ${st.ior.toFixed(2)}  /  DISP ${st.disp.toFixed(3)}`;
    document.getElementById("snell-badge").textContent = `SNELL RGB eta=(${st.etaR.toFixed(2)}, ${st.etaG.toFixed(2)}, ${st.etaB.toFixed(2)})  F0=${st.f0.toFixed(3)}`;
    document.getElementById("hud-val").textContent = `IOR ${st.ior.toFixed(2)}`;

    // 1. Render Live Optics Viewport (WebGPU or Canvas2D fallback)
    const osz = syncSize(opticsCanvas);
    if (gpu) {
      gpu.uArr.set([
        osz.w, osz.h, st.time, st.theme + 3 * edgeIndex,
        st.ior, st.disp, st.angle * Math.PI / 180, st.hue,
        st.morph, st.etaR, st.etaG, st.etaB,
        st.f0, st.bw, st.bd, (st.plugins & 1) ? 1 : 0,
      ]);
      gpu.device.queue.writeBuffer(gpu.uBuf, 0, gpu.uArr);
      const enc = gpu.device.createCommandEncoder();
      const pass = enc.beginRenderPass({
        colorAttachments: [{ view: gpu.ctx.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
      });
      pass.setPipeline(gpu.pipeline);
      pass.setBindGroup(0, gpu.bindGroup);
      pass.draw(3);
      pass.end();
      gpu.device.queue.submit([enc.finish()]);
    } else if (optics2d) {
      drawOpticsCanvas2D(optics2d, osz.w, osz.h, st);
    }

    // 2. Render bm_charts Telemetry Sparkline HUD
    const hsz = syncSize(hudCanvas);
    const hctx = hudCanvas.getContext("2d");
    hctx.setTransform(hsz.w / 192, 0, 0, hsz.h / 42, 0, 0);
    hctx.clearRect(0, 0, 192, 42);
    const head = u32[24] % 64;
    for (const [off, col] of [[0, palettes[st.theme].info], [64, palettes[st.theme].fault]]) {
      hctx.beginPath(); hctx.strokeStyle = col; hctx.lineWidth = 1.6;
      for (let i = 0; i < 64; i++) {
        const v = ringF[off + ((head + i) % 64)];
        const x = (i / 63) * 192, y = 39 - v * 34;
        i === 0 ? hctx.moveTo(x, y) : hctx.lineTo(x, y);
      }
      hctx.stroke();
    }

    // 3. Render Live Signal DAG (bm_nodegraph)
    const dsz = syncSize(dagCanvas);
    const dctx = dagCanvas.getContext("2d");
    const p = palettes[st.theme];
    dctx.save();
    dctx.scale(dsz.dpr, dsz.dpr);
    const dw = dsz.w / dsz.dpr, dh = dsz.h / dsz.dpr;
    const sx = dw / 572, sy = dh / 320;
    const compact = dw < 480;
    dctx.fillStyle = p.bed;
    dctx.fillRect(0, 0, dw, dh);
    StudioUI.plotGrid(dctx, dw, dh, dw / 10);

    const dagOn = Boolean(st.plugins & 2);
    const colors = [p.info, p.ok, p.secondary, p.warn, p.fault, p.signal];
    const sockets = [];
    EDGES.forEach(([a, b], ei) => {
      const ba = a * 8, bb = b * 8;
      // Vertically stacked modules share a short patch cord. Cross-column
      // connections have separate sockets on the two instrument faces.
      const vertical = Math.floor(a / 2) === Math.floor(b / 2);
      const x0 = (nodesF[ba] + nodesF[ba+2] * (vertical ? .5 : 1)) * sx;
      const y0 = (nodesF[ba+1] + nodesF[ba+3] * (vertical ? 1 : b % 2 ? .72 : .48)) * sy;
      const x3 = (nodesF[bb] + nodesF[bb+2] * (vertical ? .5 : 0)) * sx;
      const y3 = (nodesF[bb+1] + nodesF[bb+3] * (vertical ? 0 : a % 2 ? .72 : .48)) * sy;
      const dx = vertical ? 0 : Math.max(12, Math.abs(x3 - x0) * .60);
      const dy = vertical ? Math.max(12, Math.abs(y3 - y0) * .5) : 0;
      dctx.beginPath();
      dctx.moveTo(x0, y0);
      dctx.bezierCurveTo(x0 + dx, y0 + dy, x3 - dx, y3 - dy, x3, y3);
      dctx.strokeStyle = colors[a];
      dctx.globalAlpha = dagOn ? .80 : .25;
      dctx.lineWidth = 1.25;
      dctx.stroke();
      sockets.push([x0, y0, colors[a]], [x3, y3, colors[a]]);
      if (dagOn && !StudioUI.reduced) {
        const t = (st.time * (.28 + .16 * nodesF[ba+6]) + ei * .19) % 1;
        const u = 1 - t;
        const px = u*u*u*x0 + 3*u*u*t*(x0+dx) + 3*u*t*t*(x3-dx) + t*t*t*x3;
        const py = u*u*u*y0 + 3*u*u*t*(y0+dy) + 3*u*t*t*(y3-dy) + t*t*t*y3;
        dctx.beginPath();
        dctx.arc(px, py, 1.7, 0, Math.PI * 2);
        dctx.fillStyle = p.ink;
        dctx.fill();
      }
    });
    dctx.globalAlpha = 1;

    for (let i = 0; i < 6; i++) {
      const b = i * 8;
      const x = Math.round(nodesF[b] * sx) + .5, y = Math.round(nodesF[b+1] * sy) + .5;
      const w = Math.floor(nodesF[b+2] * sx), h = Math.floor(nodesF[b+3] * sy);
      const selected = nodesF[b+5] > .5, val = nodesF[b+6];
      const pad = compact ? 6 : 10;
      const titleH = Math.round(Math.min(28, h * .34));
      dctx.beginPath();
      StudioUI.panelPath(dctx, x, y, w, h, 7);
      dctx.save();
      dctx.clip();
      const face = dctx.createLinearGradient(x, y, x, y+h);
      face.addColorStop(0, p.raised);
      face.addColorStop(1, p.face);
      dctx.fillStyle = face;
      dctx.fillRect(x-1, y-1, w+2, h+2);
      dctx.fillStyle = p.rule;
      dctx.fillRect(x, y+titleH, w, 1);
      dctx.restore();
      dctx.strokeStyle = selected ? p.edge : p.rule;
      dctx.lineWidth = 1;
      dctx.stroke();
      dctx.fillStyle = p.ink;
      dctx.textBaseline = "middle";
      dctx.font = compact ? displaySmall : display;
      dctx.fillText(NODE_NAMES[i], x+pad, y+titleH/2, w-pad*2-9);
      dctx.fillStyle = colors[i];
      dctx.fillRect(x+w-pad-4, y+titleH/2-2, 4, 4);
      dctx.fillStyle = p.muted;
      dctx.font = compact ? smallData : data;
      dctx.fillText(`SIG ${val.toFixed(2)}`, x+pad, y+titleH+(h-titleH-10)/2);
      dctx.fillStyle = p.rule;
      dctx.fillRect(x+pad, y+h-10, w-2*pad, 3);
      dctx.fillStyle = colors[i];
      dctx.fillRect(x+pad, y+h-10, Math.max(2, (w-2*pad)*val), 3);
    }
    for (const [x, y, color] of sockets) {
      dctx.beginPath();
      dctx.arc(x, y, compact ? 2.2 : 3, 0, Math.PI*2);
      dctx.fillStyle = color;
      dctx.fill();
    }
    dctx.restore();

    // 4. Render Live Multi-Track Keyframe Sequencer (bm_timeline)
    const tsz = syncSize(tlCanvas);
    const tctx = tlCanvas.getContext("2d");
    tctx.save();
    tctx.scale(tsz.dpr, tsz.dpr);
    const tw = tsz.w / tsz.dpr, th = tsz.h / tsz.dpr;
    const HDR_W = headerWidth(tw);
    const laneW = tw - HDR_W - 10, rh = (th - 22) / 4;
    const trackColors = [p.info, p.fault, p.ok, p.secondary];
    tctx.fillStyle = p.bed;
    tctx.fillRect(0, 0, tw, th);
    tctx.fillStyle = p.face;
    tctx.fillRect(0, 0, tw, 22);
    tctx.fillRect(0, 22, HDR_W, th - 22);
    tctx.font = smallData;
    const tick = laneW < 260 ? 8 : laneW < 660 ? 4 : 2;
    for (let s = 0; s <= st.dur; s += tick) {
      const rx = HDR_W + (s / st.dur) * laneW;
      tctx.fillStyle = p.rule;
      tctx.fillRect(Math.floor(rx), 18, 1, 4);
      tctx.fillStyle = p.muted;
      tctx.textAlign = s === st.dur ? "right" : "left";
      tctx.fillText(`00:${String(s).padStart(2, "0")}`, rx, 13);
      tctx.fillStyle = p.rule;
      tctx.globalAlpha = .5;
      tctx.fillRect(Math.floor(rx), 22, 1, th-22);
      tctx.globalAlpha = 1;
    }
    tctx.textAlign = "left";
    const liveVals = [`${st.ior.toFixed(2)} nD`, `${st.disp.toFixed(3)} dN`, `${st.angle.toFixed(1)}°`, `${Math.round(st.hue)}°`];
    for (let ti = 0; ti < 4; ti++) {
      const ry = 22 + ti * rh;
      tctx.fillStyle = p.rule;
      tctx.fillRect(0, Math.round(ry), tw, 1);
      tctx.fillStyle = p.ink;
      tctx.font = tw < 570 ? displaySmall : display;
      tctx.fillText(TRACK_NAMES[ti], 10, ry + rh/2 - 2);
      tctx.fillStyle = trackColors[ti];
      tctx.font = data;
      tctx.fillText(liveVals[ti], 10, ry + rh/2 + 13);
      if (ti === 3) {
        const rg = tctx.createLinearGradient(HDR_W, 0, HDR_W + laneW, 0);
        for (let i = 0; i < 128; i++) {
          rg.addColorStop(i/127, `hsl(${curvesF[384+i] * 360}, 52%, 58%)`);
        }
        tctx.fillStyle = rg;
        tctx.fillRect(HDR_W, ry + rh/2 - 5, laneW, 10);
      } else {
        tctx.beginPath();
        for (let si = 0; si < 128; si++) {
          const x = HDR_W + (si / 127) * laneW;
          const y = ry + 8 + (1 - curvesF[ti * 128 + si]) * (rh - 16);
          si === 0 ? tctx.moveTo(x, y) : tctx.lineTo(x, y);
        }
        tctx.strokeStyle = trackColors[ti];
        tctx.lineWidth = 1.5;
        tctx.stroke();
      }
      for (let k = 0; k < u32[6]; k++) {
        const b = k * 8;
        if (Math.round(kfsF[b]) !== ti) continue;
        const kx = HDR_W + (kfsF[b+1] / st.dur) * laneW;
        const ky = ti === 3 ? ry + rh * 0.5 : ry + 8 + (1 - kfsF[b+2]) * (rh - 16);
        const sel = kfsF[b+3] > 0.5;
        tctx.save();
        tctx.translate(kx, ky);
        tctx.rotate(Math.PI / 4);
        tctx.fillStyle = sel ? p.signal : trackColors[ti];
        const sz = sel ? 7 : 5;
        tctx.fillRect(-sz/2, -sz/2, sz, sz);
        tctx.strokeStyle = p.bed;
        tctx.lineWidth = 1;
        tctx.strokeRect(-sz/2, -sz/2, sz, sz);
        tctx.restore();
      }
    }
    const phX = HDR_W + (st.ph / st.dur) * laneW;
    tctx.fillStyle = p.signal;
    tctx.fillRect(phX, 19, 1.5, th - 19);
    tctx.fillRect(phX - 3, 16, 7.5, 4);
    tctx.restore();

    if (u32[3]) invalidate();
  }
  reduceMotion();
}
boot();
