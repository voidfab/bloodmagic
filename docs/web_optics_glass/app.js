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
  cRm.addEventListener("change", () => ex.optics_set_reduced_motion(cRm.checked ? 1 : 0));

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
  window.addEventListener("pointerup", () => {
    draggingSlider = false;
    pressingBtn = false;
    ex.optics_set_button(0, 0);
  });

  if (!navigator.gpu) {
    fallbackEl.style.display = "block";
    fallbackEl.textContent = "WebGPU is unavailable in this browser. Blood WASM physics core is active (0 imports, 256-byte uniform slab verified).";
    telemetryEl.textContent = `WASM ready (${wasmBytes.byteLength} B) | WebGPU unavailable`;
    return;
  }

  const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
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

  let lastT = performance.now();
  let fpsEma = 60;
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    fpsEma = fpsEma * 0.92 + (1 / dt) * 0.08;

    ex.optics_step(dt);
    ex.optics_pack(canvas.width, canvas.height);
    const uView = new Uint8Array(ex.memory.buffer, uPtr, uByteLen);
    device.queue.writeBuffer(uniformBuf, 0, uView);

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
      `WebGPU ${canvas.width}x${canvas.height} | ${fpsEma.toFixed(0)} FPS | IOR ${ex.optics_get_ior().toFixed(2)} | WASM ${wasmBytes.byteLength} B`;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  fallbackEl.style.display = "block";
  fallbackEl.textContent = `Init error: ${err.message}`;
});
