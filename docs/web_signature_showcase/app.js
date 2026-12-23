const THEMES = ["obsidian", "paper", "nord"];
const NODE_NAMES = ["TIME LFO", "CURL MOD", "IOR MIXER", "PRISM OPTICS", "CHROMATIC DISP", "VIEWPORT"];
const NODE_CAT_COL = ["#38bdf8", "#60a5fa", "#34d399", "#a78bfa", "#f472b6", "#fbbf24"];
const EDGES = [[0,1],[0,2],[1,2],[1,3],[2,3],[2,4],[3,4],[4,5],[3,5]];
const TRACK_NAMES = ["IOR CURVE", "DISPERSION", "LENS ANGLE", "SPECTRUM RAMP"];
const TRACK_COLS = ["#38bdf8", "#f472b6", "#34d399", "#fbbf24"];
const PLUGINS = [
  { bit: 0, name: "OpticsPlugin v1.4.0", caps: "WIDGET | SHADER | THEME" },
  { bit: 1, name: "SignalGraphPlugin v1.2.0", caps: "WIDGET | DATA | CMD" },
  { bit: 2, name: "TimelinePlugin v1.3.0", caps: "WIDGET | SEQ | CMD" },
  { bit: 3, name: "TelemetryPlugin v1.1.0", caps: "WIDGET | HUD | PASS" },
];
const COMMANDS = [
  { title: "Optics: Jump to Peak Dispersion (6.2s)", kbd: "Cmd+F", run: (ex) => ex.scrub_to(6.2) },
  { title: "Theme: Obsidian Prism", kbd: "1", run: (ex, ui) => ui.setTheme(0) },
  { title: "Theme: Paper Optics (Daylight)", kbd: "2", run: (ex, ui) => ui.setTheme(1) },
  { title: "Theme: Nord Glass", kbd: "3", run: (ex, ui) => ui.setTheme(2) },
  { title: "Plugin: Toggle OpticsPlugin", kbd: "Opt", run: (ex, ui) => ui.togglePlugin(0) },
  { title: "Plugin: Toggle SignalGraphPlugin", kbd: "DAG", run: (ex, ui) => ui.togglePlugin(1) },
  { title: "Plugin: Toggle TelemetryPlugin", kbd: "Cmd+P", run: (ex, ui) => ui.togglePlugin(3) },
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
  ctx.fillStyle = isPaper ? "#f2f6fc" : (st.theme === 2 ? "#141d2b" : "#070b15");
  ctx.fillRect(0, 0, w, h);

  // Luminous radial studio glows
  const g1 = ctx.createRadialGradient(w * 0.32, h * 0.36, 10, w * 0.32, h * 0.36, w * 0.42);
  g1.addColorStop(0, `hsla(${st.hue}, 88%, ${isPaper ? 68 : 55}%, ${isPaper ? 0.32 : 0.44})`);
  g1.addColorStop(1, "transparent");
  ctx.fillStyle = g1; ctx.fillRect(0, 0, w, h);

  const g2 = ctx.createRadialGradient(w * 0.70, h * 0.62, 10, w * 0.70, h * 0.62, w * 0.45);
  g2.addColorStop(0, `hsla(${(st.hue + 120) % 360}, 86%, ${isPaper ? 66 : 54}%, ${isPaper ? 0.28 : 0.38})`);
  g2.addColorStop(1, "transparent");
  ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h);

  // Optical precision grid
  ctx.strokeStyle = isPaper ? "rgba(37,99,235,0.12)" : "rgba(120,180,255,0.14)";
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

  // Diagonal spectral beam
  const bg = ctx.createLinearGradient(0, h * 0.75, w, h * 0.25);
  bg.addColorStop(0, `hsla(${st.hue}, 92%, 60%, 0.75)`);
  bg.addColorStop(0.5, `hsla(${(st.hue + 95) % 360}, 92%, 62%, 0.85)`);
  bg.addColorStop(1, `hsla(${(st.hue + 200) % 360}, 92%, 60%, 0.75)`);
  ctx.strokeStyle = bg; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(0, h * 0.72); ctx.lineTo(w, h * 0.28); ctx.stroke();

  // Central liquid glass refractive prism + Snell RGB chromatic edge splitting
  ctx.save();
  ctx.translate(w * 0.53, h * 0.50);
  ctx.rotate(st.angle * Math.PI / 180);
  const rw = Math.min(w, h) * 0.34;
  const rh = Math.min(w, h) * 0.24;
  const split = st.disp * 78;
  if (st.plugins & 1) {
    for (const [dx, col] of [[-split, "rgba(255,70,110,0.45)"], [0, "rgba(180,240,255,0.22)"], [split, "rgba(60,160,255,0.45)"]]) {
      ctx.beginPath(); ctx.roundRect(-rw + dx, -rh, rw * 2, rh * 2, 34);
      ctx.fillStyle = col; ctx.fill();
    }
    ctx.beginPath(); ctx.roundRect(-rw, -rh, rw * 2, rh * 2, 34);
    ctx.strokeStyle = isPaper ? "rgba(37,99,235,0.75)" : "rgba(220,245,255,0.85)";
    ctx.lineWidth = 2.4; ctx.stroke();
  } else {
    ctx.beginPath(); ctx.roundRect(-rw, -rh, rw * 2, rh * 2, 34);
    ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 2; ctx.stroke();
  }
  // Reticle
  ctx.beginPath(); ctx.arc(0, 0, 32 + 12 * st.morph, 0, Math.PI * 2);
  ctx.strokeStyle = isPaper ? "#2563eb" : "#7dd3fc"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
}

async function boot() {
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
  document.getElementById("optics-meta").textContent = gpu ? "WebGPU // SNELL RGB" : "Canvas2D // SNELL RGB";

  const ui = {
    setTheme(i) {
      ex.set_theme(i);
      document.documentElement.dataset.theme = THEMES[i];
      document.querySelectorAll("#theme-bar button[data-theme]").forEach((b) =>
        b.classList.toggle("active", Number(b.dataset.theme) === i)
      );
    },
    togglePlugin(bit) {
      const m = ex.toggle_plugin(bit);
      document.querySelectorAll("#plugin-bar button").forEach((b) =>
        b.classList.toggle("active", Boolean((m >> Number(b.dataset.plug)) & 1))
      );
      document.getElementById("tel-hud").style.display = (m & 8) ? "block" : "none";
      renderPalette();
    },
    togglePlay() {
      const p = ex.toggle_play();
      document.getElementById("btn-play").textContent = p ? "Pause" : "Play";
    },
  };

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
    matches.slice(0, 6).forEach((c, idx) => {
      const d = document.createElement("div");
      d.className = "cmd-item" + (idx === 0 ? " sel" : "");
      d.innerHTML = `<span>${c.title}</span><span class="mono">${c.kbd}</span>`;
      d.onclick = () => { c.run(ex, ui); closePalette(); };
      cmdList.appendChild(d);
    });
    const pm = u32[2];
    manList.innerHTML = PLUGINS.map((p) => {
      const on = Boolean((pm >> p.bit) & 1);
      return `<div class="m-row"><div><strong>${p.name}</strong><div style="font-size:10px;opacity:0.7">${p.caps}</div></div><span class="mono" style="color:${on ? "var(--ok)" : "var(--muted)"}">${on ? "LIVE" : "OFF"}</span></div>`;
    }).join("");
  }
  function openPalette() { modal.classList.add("open"); pInput.value = ""; renderPalette(); pInput.focus(); }
  function closePalette() { modal.classList.remove("open"); }
  document.getElementById("btn-palette").addEventListener("click", openPalette);
  modal.addEventListener("click", (e) => { if (e.target === modal) closePalette(); });
  pInput.addEventListener("input", renderPalette);
  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); modal.classList.contains("open") ? closePalette() : openPalette(); }
    else if (e.key === "Escape") closePalette();
    else if (e.key === " " && !modal.classList.contains("open")) { e.preventDefault(); ui.togglePlay(); }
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
  });
  dagCanvas.addEventListener("pointerup", () => { dragNode = -1; });

  // Interactive Timeline scrubbing + keyframe diamond dragging
  let scrubbing = false, dragKf = -1;
  const HDR_W = 164;
  tlCanvas.addEventListener("pointerdown", (e) => {
    const r = tlCanvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (x < HDR_W) return;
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
    ex.scrub_to(((x - HDR_W) / laneW) * dur);
  });
  tlCanvas.addEventListener("pointermove", (e) => {
    const r = tlCanvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const laneW = r.width - HDR_W - 10, dur = f32[10];
    if (dragKf >= 0) {
      const trk = Math.round(kfsF[dragKf * 8]);
      const rh = (r.height - 22) / 4;
      const nt = Math.max(0, Math.min(dur, ((x - HDR_W) / laneW) * dur));
      const nv = Math.max(0.04, Math.min(0.98, 1 - (y - (22 + trk * rh + 8)) / Math.max(rh - 16, 8)));
      ex.move_keyframe(dragKf, nt, nv);
    } else if (scrubbing) {
      ex.scrub_to(((x - HDR_W) / laneW) * dur);
    }
  });
  tlCanvas.addEventListener("pointerup", () => { scrubbing = false; dragKf = -1; });

  function syncSize(c) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(c.clientWidth * dpr));
    const h = Math.max(1, Math.floor(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return { w, h, dpr };
  }

  let lastTs = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    ex.step_studio(dt);

    const st = {
      theme: u32[1], plugins: u32[2], time: f32[8], ph: f32[9], dur: f32[10],
      ior: f32[13], disp: f32[14], angle: f32[15], hue: f32[16], morph: f32[17],
      etaR: f32[18], etaG: f32[19], etaB: f32[20], f0: f32[21], bw: f32[22], bd: f32[23],
    };

    const mm = String(Math.floor(st.ph / 60)).padStart(2, "0");
    const ss = String(Math.floor(st.ph % 60)).padStart(2, "0");
    const ff = String(Math.floor((st.ph * 60) % 60)).padStart(2, "0");
    document.getElementById("hdr-readout").textContent = `${mm}:${ss}:${ff} | IOR ${st.ior.toFixed(2)} | DISP ${st.disp.toFixed(3)}`;
    document.getElementById("snell-badge").textContent = `SNELL RGB eta=(${st.etaR.toFixed(2)}, ${st.etaG.toFixed(2)}, ${st.etaB.toFixed(2)})  F0=${st.f0.toFixed(3)}`;
    document.getElementById("hud-val").textContent = `IOR ${st.ior.toFixed(2)}`;

    // 1. Render Live Optics Viewport (WebGPU or Canvas2D fallback)
    const osz = syncSize(opticsCanvas);
    if (gpu) {
      gpu.uArr.set([
        osz.w, osz.h, st.time, st.theme,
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
    const hctx = hudCanvas.getContext("2d");
    hctx.clearRect(0, 0, 192, 42);
    const head = u32[24] % 64;
    for (const [off, col] of [[0, "#38bdf8"], [64, "#f472b6"]]) {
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
    const isPaper = st.theme === 1;
    dctx.save(); dctx.scale(dsz.dpr, dsz.dpr);
    const dw = dsz.w / dsz.dpr, dh = dsz.h / dsz.dpr;
    dctx.fillStyle = isPaper ? "#f7f9fc" : (st.theme === 2 ? "#1e2636" : "#0b101d");
    dctx.fillRect(0, 0, dw, dh);
    const sx = dw / 572, sy = dh / 320;
    // Dot grid
    dctx.fillStyle = isPaper ? "rgba(100,116,139,0.28)" : "rgba(100,130,180,0.22)";
    for (let x = 16; x < dw; x += 20) for (let y = 16; y < dh; y += 20) dctx.fillRect(x, y, 1.5, 1.5);
    // Cubic Bezier edges + animated data packets
    const dagOn = Boolean(st.plugins & 2);
    EDGES.forEach(([a, b], ei) => {
      const ba = a * 8, bb = b * 8;
      const x0 = (nodesF[ba] + nodesF[ba+2]) * sx, y0 = (nodesF[ba+1] + nodesF[ba+3] * 0.55) * sy;
      const x3 = nodesF[bb] * sx, y3 = (nodesF[bb+1] + nodesF[bb+3] * 0.55) * sy;
      const dx = Math.max(40, Math.abs(x3 - x0) * 0.48);
      dctx.beginPath(); dctx.moveTo(x0, y0); dctx.bezierCurveTo(x0 + dx, y0, x3 - dx, y3, x3, y3);
      dctx.strokeStyle = NODE_CAT_COL[a]; dctx.globalAlpha = dagOn ? 0.85 : 0.25; dctx.lineWidth = 2.1; dctx.stroke();
      if (dagOn) {
        const pt = (st.time * (0.45 + 0.25 * nodesF[ba+6]) + ei * 0.19) % 1;
        const u = 1 - pt;
        const px = u*u*u*x0 + 3*u*u*pt*(x0+dx) + 3*u*pt*pt*(x3-dx) + pt*pt*pt*x3;
        const py = u*u*u*y0 + 3*u*u*pt*y0 + 3*u*pt*pt*y3 + pt*pt*pt*y3;
        dctx.beginPath(); dctx.arc(px, py, 3.8, 0, Math.PI * 2);
        dctx.fillStyle = "#ffffff"; dctx.globalAlpha = 0.95; dctx.fill();
      }
    });
    dctx.globalAlpha = 1;
    // 6 Node cards
    for (let i = 0; i < 6; i++) {
      const b = i * 8;
      const x = nodesF[b] * sx, y = nodesF[b+1] * sy, w = nodesF[b+2] * sx, h = nodesF[b+3] * sy;
      const sel = nodesF[b+5] > 0.5, val = nodesF[b+6];
      const nc = NODE_CAT_COL[i];
      dctx.beginPath(); dctx.roundRect(x, y, w, h, 8);
      dctx.fillStyle = isPaper ? "#ffffff" : (st.theme === 2 ? "#283246" : "#131c30");
      dctx.fill();
      dctx.strokeStyle = sel ? nc : (isPaper ? "rgba(15,23,42,0.18)" : "rgba(148,184,255,0.22)");
      dctx.lineWidth = sel ? 2 : 1; dctx.stroke();
      dctx.fillStyle = nc; dctx.fillRect(x + 1, y + 1, w - 2, 3.5);
      dctx.fillStyle = isPaper ? "#0f172a" : "#eff5ff"; dctx.font = "700 10.5px Menlo, monospace";
      dctx.fillText(NODE_NAMES[i], x + 8, y + 18);
      dctx.fillStyle = isPaper ? "#475569" : "#9cb2d4"; dctx.font = "10px Menlo, monospace";
      dctx.fillText(`SIG ${val.toFixed(2)}`, x + 8, y + 34);
      // Signal meter bar
      dctx.fillStyle = isPaper ? "#e2e8f0" : "#0a0f1c";
      dctx.fillRect(x + 8, y + h - 13, w - 16, 5);
      dctx.fillStyle = nc; dctx.fillRect(x + 8, y + h - 13, Math.max(4, (w - 16) * val), 5);
    }
    dctx.restore();

    // 4. Render Live Multi-Track Keyframe Sequencer (bm_timeline)
    const tsz = syncSize(tlCanvas);
    const tctx = tlCanvas.getContext("2d");
    tctx.save(); tctx.scale(tsz.dpr, tsz.dpr);
    const tw = tsz.w / tsz.dpr, th = tsz.h / tsz.dpr;
    tctx.fillStyle = isPaper ? "#ffffff" : (st.theme === 2 ? "#232c3d" : "#0f1524");
    tctx.fillRect(0, 0, tw, th);
    const laneW = tw - HDR_W - 10, rh = (th - 22) / 4;
    // Ruler
    tctx.fillStyle = isPaper ? "#e4ebf5" : (st.theme === 2 ? "#2c374c" : "#161f34");
    tctx.fillRect(0, 0, tw, 22);
    tctx.fillStyle = isPaper ? "#64748b" : "#8899b4"; tctx.font = "10px Menlo, monospace";
    for (let s = 0; s <= 16; s += 2) {
      const rx = HDR_W + (s / 16) * laneW;
      tctx.fillText(`00:${String(s).padStart(2, "0")}`, rx + 2, 14);
    }
    // 4 Tracks
    const liveVals = [`${st.ior.toFixed(2)} nD`, `${st.disp.toFixed(3)} dN`, `${st.angle.toFixed(1)} deg`, `${Math.round(st.hue)} deg`];
    for (let ti = 0; ti < 4; ti++) {
      const ry = 22 + ti * rh;
      tctx.fillStyle = (ti % 2 === 0) ? (isPaper ? "#fafbfd" : "rgba(255,255,255,0.015)") : (isPaper ? "#f1f5f9" : "rgba(0,0,0,0.12)");
      tctx.fillRect(HDR_W, ry, laneW + 10, rh);
      tctx.fillStyle = TRACK_COLS[ti]; tctx.fillRect(0, ry, 4, rh);
      tctx.fillStyle = isPaper ? "#0f172a" : "#eff5ff"; tctx.font = "700 10.5px Menlo, monospace";
      tctx.fillText(TRACK_NAMES[ti], 10, ry + 16);
      tctx.fillStyle = TRACK_COLS[ti]; tctx.font = "10px Menlo, monospace";
      tctx.fillText(liveVals[ti], 10, ry + 30);

      if (ti === 3) {
        const rg = tctx.createLinearGradient(HDR_W, 0, HDR_W + laneW, 0);
        for (let i = 0; i <= 6; i++) rg.addColorStop(i / 6, `hsl(${(curvesF[3 * 128 + Math.min(127, Math.floor(i * 21))] * 360) % 360}, 85%, 56%)`);
        tctx.fillStyle = rg; tctx.fillRect(HDR_W + 2, ry + 8, laneW - 4, rh - 16);
      } else {
        tctx.beginPath();
        for (let si = 0; si < 128; si++) {
          const x = HDR_W + (si / 127) * laneW;
          const y = ry + 8 + (1 - curvesF[ti * 128 + si]) * (rh - 16);
          si === 0 ? tctx.moveTo(x, y) : tctx.lineTo(x, y);
        }
        tctx.strokeStyle = TRACK_COLS[ti]; tctx.lineWidth = 2.0; tctx.stroke();
      }
      // Keyframe diamonds
      for (let k = 0; k < u32[6]; k++) {
        const b = k * 8;
        if (Math.round(kfsF[b]) !== ti) continue;
        const kx = HDR_W + (kfsF[b+1] / st.dur) * laneW;
        const ky = ti === 3 ? ry + rh * 0.5 : ry + 8 + (1 - kfsF[b+2]) * (rh - 16);
        const sel = kfsF[b+3] > 0.5;
        tctx.save(); tctx.translate(kx, ky); tctx.rotate(Math.PI / 4);
        tctx.fillStyle = sel ? "#fef08a" : TRACK_COLS[ti];
        const sz = sel ? 6.5 : 5;
        tctx.fillRect(-sz/2, -sz/2, sz, sz);
        tctx.restore();
      }
    }
    // Glowing playhead
    const phX = HDR_W + (st.ph / st.dur) * laneW;
    tctx.strokeStyle = "#f43f5e"; tctx.lineWidth = 2;
    tctx.beginPath(); tctx.moveTo(phX, 0); tctx.lineTo(phX, th); tctx.stroke();
    tctx.restore();

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
boot();
