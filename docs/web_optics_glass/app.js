const canvas = document.getElementById("stage");
const telemetryEl = document.getElementById("telemetry");
const fallbackEl = document.getElementById("fallback");

const rIor = document.getElementById("r-ior");
const rDisp = document.getElementById("r-disp");
const rDepth = document.getElementById("r-depth");
const rFrost = document.getElementById("r-frost");
const rBg = document.getElementById("r-bg");
const cPop = document.getElementById("c-pop");
const cRm = document.getElementById("c-rm");

const PRESETS = [
  { ior: 1.45, disp: 0.042, depth: 38, frost: 0.24 },
  { ior: 1.62, disp: 0.068, depth: 44, frost: 0.18 },
  { ior: 1.77, disp: 0.055, depth: 46, frost: 0.20 },
  { ior: 1.95, disp: 0.092, depth: 52, frost: 0.10 },
];

async function boot() {
  const [wasmBytes, wgslCode] = await Promise.all([
    fetch("./optics_glass.wasm").then((r) => r.arrayBuffer()),
    fetch("./bm_optics.wgsl").then((r) => r.text()),
  ]);

  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const ex = instance.exports;
  ex.optics_init();
  const finish = document.getElementById("finish");
  let userReduced = false;
  const syncMotion = () => {
    cRm.checked = userReduced || StudioUI.reduced;
    cRm.disabled = StudioUI.reduced;
    // Industrial reads the targets directly and applies critical damping
    // below. Leave the original spring response to the coastal preset.
    ex.optics_set_reduced_motion(Number(cRm.checked || finish.value === "industrial"));
  };
  syncMotion();
  window.addEventListener("studio-motion", syncMotion);
  finish.addEventListener("change", syncMotion);
  const uPtr = ex.optics_get_uniform_ptr();
  const uLen = ex.optics_get_uniform_len();
  const uByteLen = uLen * 4;

  const syncLabels = () => {
    document.getElementById("v-ior").textContent = Number(rIor.value).toFixed(2);
    document.getElementById("v-disp").textContent = Number(rDisp.value).toFixed(3);
    document.getElementById("v-depth").textContent = `${rDepth.value} px`;
    document.getElementById("v-frost").textContent = Number(rFrost.value).toFixed(2);
    document.getElementById("v-bg").textContent = Number(rBg.value).toFixed(2);
  };

  const pushOptics = () => {
    syncLabels();
    ex.optics_set_optics(
      Number(rIor.value),
      Number(rDisp.value),
      28.0,
      Number(rDepth.value),
      Number(rFrost.value),
      1.48
    );
  };

  for (const el of [rIor, rDisp, rDepth, rFrost]) el.addEventListener("input", pushOptics);
  rBg.addEventListener("input", () => {
    syncLabels();
    ex.optics_set_backdrop_mode(Number(rBg.value));
  });
  cPop.addEventListener("change", () => ex.optics_set_popover(cPop.checked ? 1 : 0));
  cRm.addEventListener("change", () => { userReduced = cRm.checked; syncMotion(); });

  const segButtons = [...document.querySelectorAll("button[data-seg]")];
  const selectSeg = (idx) => {
    ex.optics_set_segment(idx);
    segButtons.forEach((b, i) => b.classList.toggle("active", i === idx));
    const p = PRESETS[idx];
    rIor.value = String(p.ior);
    rDisp.value = String(p.disp);
    rDepth.value = String(p.depth);
    rFrost.value = String(p.frost);
    syncLabels();
  };
  segButtons.forEach((b) => b.addEventListener("click", () => selectSeg(Number(b.dataset.seg))));

  document.getElementById("btn-retarget").addEventListener("click", () => {
    if (cRm.checked) {
      ex.optics_set_slider(0.14);
      selectSeg(0);
      return;
    }
    ex.optics_set_slider(0.94);
    selectSeg(3);
    setTimeout(() => {
      ex.optics_set_slider(0.14);
      selectSeg(0);
    }, 110);
  });

  // Direct canvas hit-testing for glass button, elastic slider & 4-segment rail
  let draggingSlider = false;
  let pressingBtn = false;
  const normPos = (ev) => {
    const rect = canvas.getBoundingClientRect();
    return [
      Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width)),
      Math.min(1, Math.max(0, (ev.clientY - rect.top) / rect.height)),
    ];
  };
  const inBtn = (x, y) => Math.abs(x - 0.76) <= 0.14 && Math.abs(y - 0.37) <= 0.08;
  const inSlider = (x, y) => Math.abs(x - 0.50) <= 0.35 && Math.abs(y - 0.67) <= 0.065;
  const inSeg = (x, y) => Math.abs(x - 0.50) <= 0.32 && Math.abs(y - 0.83) <= 0.065;

  canvas.addEventListener("pointermove", (ev) => {
    const [x, y] = normPos(ev);
    ex.optics_set_pointer(x, y);
    if (draggingSlider) {
      ex.optics_set_slider((x - 0.16) / 0.68);
    }
    ex.optics_set_button(inBtn(x, y) ? 1 : 0, pressingBtn ? 1 : 0);
  });
  canvas.addEventListener("pointerdown", (ev) => {
    const [x, y] = normPos(ev);
    ex.optics_set_pointer(x, y);
    if (inSlider(x, y)) {
      draggingSlider = true;
      canvas.setPointerCapture(ev.pointerId);
      ex.optics_set_slider((x - 0.16) / 0.68);
    } else if (inBtn(x, y)) {
      pressingBtn = true;
      ex.optics_set_button(1, 1);
      cPop.checked = !cPop.checked;
      ex.optics_set_popover(cPop.checked ? 1 : 0);
    } else if (inSeg(x, y)) {
      const idx = Math.min(3, Math.max(0, Math.floor(((x - 0.18) / 0.64) * 4)));
      selectSeg(idx);
    }
  });
  function releasePointer() {
    draggingSlider = false;
    pressingBtn = false;
    ex.optics_set_button(0, 0);
  }
  window.addEventListener("pointerup", releasePointer);
  window.addEventListener("pointercancel", releasePointer);

  const signal = StudioUI.rgb(StudioUI.palette.signal);
  const mode = {square: 5, chamfered: 6, rounded: 4}[StudioUI.edges];
  // IOR, dispersion, light, button, slider, segment and popover springs.
  const springs = [4, 5, 16, 17, 24, 25, 32, 35, 40, 48, 49]
    .map(slot => ({slot, update: StudioUI.damped()}));
  let lastT = performance.now();
  let clock = 0;
  function sample(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    if (!cRm.checked) clock += dt;
    ex.optics_step(dt);
    ex.optics_pack(canvas.width, canvas.height);
    const u = new Float32Array(ex.memory.buffer, uPtr, uLen);
    // The prebuilt module supplies the original optical material. Set the
    // optional style word in the same layout as bm_optics.pack_uniforms.
    const industrial = finish.value === "industrial";
    for (const {slot, update} of springs) u[slot] = update(u[slot], dt, !industrial || cRm.checked);
    if (industrial) {
      u[33] = u[41] = 0; // Suppress the elastic thumb stretch.
      u.set(signal, 52);
      u[55] = 0.22;
      u[51] = Number(cRm.checked);
      u[58] = u[32] * 2 * Math.PI;
      u[62] = mode;
    }
    u[2] = clock;
    u[26] = (clock * .45) % 1;
    fpsEma = fpsEma * 0.92 + (1 / dt) * 0.08;
    return u;
  }
  let fpsEma = 60;

  // Basic preview for browsers without a WebGPU adapter. Keep the
  // interactive WASM geometry, including the same pointer hit regions.
  function geometryPreview() {
    const ctx = canvas.getContext("2d");
    const p = StudioUI.palette;
    const w = canvas.width, h = canvas.height;
    function panel(x, y, hw, hh, color, radius = 8) {
      ctx.beginPath();
      if (finish.value === "classic") ctx.roundRect(x - hw, y - hh, 2 * hw, 2 * hh, radius);
      else StudioUI.panelPath(ctx, x - hw, y - hh, 2 * hw, 2 * hh, radius);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = p.edge;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    function frame(now) {
      const u = sample(now);
      ctx.fillStyle = p.bed;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = p.rule;
      for (let x = 0; x < w; x += 48) ctx.fillRect(x, 0, 1, h);
      for (let y = 0; y < h; y += 48) ctx.fillRect(0, y, w, 1);
      const classic = finish.value === "classic";
      const accent = classic ? p.info : p.signal;
      ctx.globalAlpha = Math.min(1, Math.max(0, u[48]));
      panel(w*u[44], h*u[45], w*u[46], h*u[47], p.face, h*u[50]);
      ctx.fillStyle = p.ink;
      ctx.font = '600 40px "IBM Plex Sans Condensed", sans-serif';
      ctx.fillText("REFRACTIVE INDEX", w*.17, h*.30);
      ctx.fillStyle = accent;
      ctx.font = '600 72px "IBM Plex Sans Condensed", sans-serif';
      ctx.fillText(u[4].toFixed(3), w*.17, h*.42);
      ctx.globalAlpha = 1;
      panel(w*u[20], h*u[21], w*u[22], h*u[23], cPop.checked ? p.raised : p.face, h*u[27]);
      ctx.fillStyle = p.ink;
      ctx.font = '600 28px "IBM Plex Sans Condensed", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(cPop.checked ? "CLOSE" : "OPEN", w*u[20], h*u[21]+10);
      ctx.textAlign = "left";
      const thumb = (u[28] + u[30] * (2 * u[32] - 1)) * w;
      panel(w*u[28], h*u[29], w*u[30], h*u[31], p.raised, h*u[31]);
      panel(thumb, h*u[29], h*u[34], h*u[34], accent, h*u[34]);
      const seg = 2 * w * u[38] / u[42];
      panel(w*u[36], h*u[37], w*u[38], h*u[39], p.raised, h*u[43]);
      panel((u[36] - u[38])*w + (u[40]+.5)*seg, h*u[37], .46*seg, h*u[39]*.8, accent, h*u[43]);
      telemetryEl.textContent = `Canvas 2D　/　IOR ${u[4].toFixed(2)}`;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
  if (!adapter) {
    fallbackEl.style.display = "block";
    fallbackEl.textContent = "WebGPU is unavailable. The preview shows the control geometry without refraction.";
    return geometryPreview();
  }
  const device = await adapter.requestDevice();
  const ctx = canvas.getContext("webgpu");
  const format = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format, alphaMode: "opaque" });

  const shaderModule = device.createShaderModule({ code: wgslCode });
  const uniformBuf = device.createBuffer({
    size: uByteLen,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module: shaderModule, entryPoint: "vs_main" },
    fragment: { module: shaderModule, entryPoint: "fs_main", targets: [{ format }] },
    primitive: { topology: "triangle-list" },
  });

  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uniformBuf } }],
  });

  const frame = (now) => {
    const uniforms = sample(now);
    device.queue.writeBuffer(uniformBuf, 0, uniforms);

    const enc = device.createCommandEncoder();
    const pass = enc.beginRenderPass({
      colorAttachments: [{
        view: ctx.getCurrentTexture().createView(),
        loadOp: "clear",
        storeOp: "store",
        clearValue: { r: 0.02, g: 0.04, b: 0.08, a: 1.0 },
      }],
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3);
    pass.end();
    device.queue.submit([enc.finish()]);

    telemetryEl.textContent =
      `WebGPU ${canvas.width}x${canvas.height} | ${fpsEma.toFixed(0)} FPS | IOR ${uniforms[4].toFixed(2)} | WASM ${wasmBytes.byteLength} B`;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  fallbackEl.style.display = "block";
  fallbackEl.textContent = `Init error: ${err.message}`;
});
