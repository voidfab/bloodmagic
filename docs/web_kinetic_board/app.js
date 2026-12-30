const WHEEL = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:-/.><!#?+*";
const STAGE_W = 1280;
const STAGE_H = 560;
const BOARD_ROWS = 6;
const BOARD_COLS = 24;
const ATLAS_COLS = 8;
const ATLAS_ROWS = 6;
const TILE_W = 64;
const TILE_H = 96;
const ATLAS_W = ATLAS_COLS * TILE_W;
const ATLAS_H = ATLAS_ROWS * TILE_H;

const LAYOUT = {
  boardX: 64,
  boardY: 36,
  boardW: 1152,
  boardH: 344,
  vfdX: 32,
  vfdY: 422,
  vfdW: 796,
  vfdH: 108,
  nixieX: 856,
  nixieY: 416,
  nixieW: 392,
  nixieH: 118,
};

const PALETTES_2D = [
  { card: "#181b21", cardHi: "#232831", ink: "#ebe7d8" },
  { card: "#c87b12", cardHi: "#df9220", ink: "#12100d" },
  { card: "#a8181f", cardHi: "#c2242c", ink: "#f7f3ed" },
  { card: "#136536", cardHi: "#1b7c44", ink: "#edf6ec" },
  { card: "#bfb399", cardHi: "#cfc3aa", ink: "#141418" },
];

const VFD_SEGS = [
  [-0.68, -0.84,  0.68, -0.84],
  [ 0.72, -0.78,  0.72, -0.07],
  [ 0.72,  0.07,  0.72,  0.78],
  [-0.68,  0.84,  0.68,  0.84],
  [-0.72,  0.07, -0.72,  0.78],
  [-0.72, -0.78, -0.72, -0.07],
  [-0.64,  0.00, -0.08,  0.00],
  [ 0.08,  0.00,  0.64,  0.00],
  [-0.56, -0.68, -0.10, -0.12],
  [ 0.00, -0.74,  0.00, -0.09],
  [ 0.56, -0.68,  0.10, -0.12],
  [-0.56,  0.68, -0.10,  0.12],
  [ 0.00,  0.09,  0.00,  0.74],
  [ 0.56,  0.68,  0.10,  0.12],
];

function buildGlyphAtlasCanvas() {
  const c = document.createElement("canvas");
  c.width = ATLAS_W;
  c.height = ATLAS_H;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, ATLAS_W, ATLAS_H);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '700 74px "DIN Condensed", "Bahnschrift", "Oswald", "Arial Narrow", "Roboto Condensed", sans-serif';
  for (let i = 1; i < 48; i++) {
    const ch = WHEEL[i];
    const tx = (i % ATLAS_COLS) * TILE_W;
    const ty = Math.floor(i / ATLAS_COLS) * TILE_H;
    ctx.save();
    ctx.beginPath();
    ctx.rect(tx, ty, TILE_W, TILE_H);
    ctx.clip();
    ctx.translate(tx + TILE_W * 0.5, ty + TILE_H * 0.53);
    ctx.scale(0.86, 1.02);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  }
  return c;
}

// Starts the browser's audio service in the background, so the first sound does not wait for it. It asks nobody, and
// the list is not used.
navigator.mediaDevices?.enumerateDevices?.().catch(() => {});

class FlapAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.noiseBuf = null;
    this.master = null;
    this.droneFilter = null;
    this.droneGain = null;
    this.alarmNextT = 0;
  }

  ensureContext() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 5;
    this.master.connect(comp);
    comp.connect(this.ctx.destination);

    // Pre-generate 0.5s white noise buffer for dry molded PVC flap snaps
    const sr = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, Math.floor(sr * 0.5), sr);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // Subterranean bunker sub-drone bed (41 Hz / 61.5 Hz / 82.4 Hz)
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.14;
    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = "lowpass";
    this.droneFilter.frequency.value = 140;
    this.droneFilter.Q.value = 2.4;

    const freqs = [41.2, 61.7, 82.41];
    const types = ["sawtooth", "triangle", "sine"];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = types[idx];
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.value = idx === 0 ? 0.36 : idx === 1 ? 0.24 : 0.28;
      osc.connect(g);
      g.connect(this.droneFilter);
      osc.start();
    });

    // Subtle corridor air hiss
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noiseBuf;
    wind.loop = true;
    const wbp = this.ctx.createBiquadFilter();
    wbp.type = "bandpass";
    wbp.frequency.value = 290;
    wbp.Q.value = 1.6;
    const wg = this.ctx.createGain();
    wg.gain.value = 0.045;
    wind.connect(wbp);
    wbp.connect(wg);
    wg.connect(this.droneFilter);
    wind.start();

    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.master);
    return true;
  }

  async setEnabled(on) {
    if (on) {
      if (!this.ensureContext()) return false;
      if (this.ctx.state === "suspended") await this.ctx.resume();
      this.enabled = true;
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(0.85, t, 0.04);
    } else {
      this.enabled = false;
      if (this.ctx && this.master) {
        const t = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setTargetAtTime(0.0, t, 0.04);
      }
    }
    return this.enabled;
  }

  triggerClack(pan, pitch, gainScale, delaySec = 0) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime + delaySec;
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    const out = this.ctx.createGain();
    out.gain.value = gainScale;
    if (panner) {
      panner.pan.value = Math.max(-0.92, Math.min(0.92, pan));
      out.connect(panner);
      panner.connect(this.master);
    } else {
      out.connect(this.master);
    }

    // 1. Dry PVC card crack transient (bandpass noise)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 2400 * pitch;
    bp.Q.value = 1.4;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t0);
    ng.gain.linearRampToValueAtTime(0.55, t0 + 0.0012);
    ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.022);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    src.start(t0, Math.random() * 0.25, 0.032);

    // 2. Crisp PVC card-on-card slap harmonic + steel cabinet body knock
    const slap = this.ctx.createOscillator();
    slap.type = "triangle";
    slap.frequency.setValueAtTime(1780 * pitch, t0);
    slap.frequency.exponentialRampToValueAtTime(760 * pitch, t0 + 0.016);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t0);
    sg.gain.linearRampToValueAtTime(0.28, t0 + 0.001);
    sg.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.018);
    slap.connect(sg);
    sg.connect(out);
    slap.start(t0);
    slap.stop(t0 + 0.022);

    const body = this.ctx.createOscillator();
    body.type = "sine";
    body.frequency.setValueAtTime(345 * pitch, t0);
    body.frequency.exponentialRampToValueAtTime(185 * pitch, t0 + 0.030);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.0001, t0);
    bg.gain.linearRampToValueAtTime(0.22, t0 + 0.0015);
    bg.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.032);
    body.connect(bg);
    bg.connect(out);
    body.start(t0);
    body.stop(t0 + 0.036);

    // 3. Authentic 8.5 ms micro-bounce secondary tap
    const t1 = t0 + 0.0085;
    const b2 = this.ctx.createOscillator();
    b2.type = "triangle";
    b2.frequency.setValueAtTime(2120 * pitch, t1);
    const b2g = this.ctx.createGain();
    b2g.gain.setValueAtTime(0.0001, t1);
    b2g.gain.linearRampToValueAtTime(0.11, t1 + 0.0008);
    b2g.gain.exponentialRampToValueAtTime(0.0008, t1 + 0.011);
    b2.connect(b2g);
    b2g.connect(out);
    b2.start(t1);
    b2.stop(t1 + 0.014);
  }

  triggerRelayTick() {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "square";
    osc.frequency.value = 2840;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.065, t0 + 0.0006);
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.011);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + 0.013);
  }

  triggerKeycap(pitch = 1.0) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(260 * pitch, t0);
    osc.frequency.exponentialRampToValueAtTime(92 * pitch, t0 + 0.035);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.32, t0 + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.04);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + 0.045);
  }

  updateAtmosphere(alertMix, alarmActive) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const targetCutoff = 135 + alertMix * 420;
    this.droneFilter.frequency.setTargetAtTime(targetCutoff, t, 0.12);
    this.droneGain.gain.setTargetAtTime(0.12 + alertMix * 0.14, t, 0.12);

    if (alarmActive && t >= this.alarmNextT) {
      this.alarmNextT = t + 0.92;
      const horn = this.ctx.createOscillator();
      horn.type = "sawtooth";
      horn.frequency.setValueAtTime(268, t);
      horn.frequency.linearRampToValueAtTime(218, t + 0.36);
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 680;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.025);
      g.gain.setValueAtTime(0.10, t + 0.32);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.40);
      horn.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      horn.start(t);
      horn.stop(t + 0.42);
    }
  }
}

class WebGpuRenderer {
  constructor(canvas, device, context, format, pipeline, bindGroup, buffers, uniformData) {
    this.canvas = canvas;
    this.device = device;
    this.context = context;
    this.format = format;
    this.pipeline = pipeline;
    this.bindGroup = bindGroup;
    this.buffers = buffers;
    this.uniformData = uniformData;
    this.backendName = "WEBGPU";
  }

  static async create(canvas, atlasCanvas, wgslSource) {
    if (!navigator.gpu) return null;
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    const context = canvas.getContext("webgpu");
    if (!context) return null;

    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: "opaque" });

    const shaderModule = device.createShaderModule({ code: wgslSource });
    const info = await shaderModule.getCompilationInfo();
    const errs = info.messages.filter((m) => m.type === "error");
    if (errs.length > 0) {
      console.error("WGSL compilation errors:", errs);
      return null;
    }

    const pipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: { module: shaderModule, entryPoint: "vs_main" },
      fragment: {
        module: shaderModule,
        entryPoint: "fs_main",
        targets: [{ format }],
      },
      primitive: { topology: "triangle-list" },
    });

    const uniformBuf = device.createBuffer({
      size: 32 * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const cellsBuf = device.createBuffer({
      size: 144 * 8 * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    const vfdBuf = device.createBuffer({
      size: 36 * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    const nixieBuf = device.createBuffer({
      size: 8 * 4 * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });

    const atlasTex = device.createTexture({
      size: [ATLAS_W, ATLAS_H, 1],
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    device.queue.copyExternalImageToTexture(
      { source: atlasCanvas },
      { texture: atlasTex },
      [ATLAS_W, ATLAS_H]
    );

    const sampler = device.createSampler({
      magFilter: "linear",
      minFilter: "linear",
      addressModeU: "clamp-to-edge",
      addressModeV: "clamp-to-edge",
    });

    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: { buffer: cellsBuf } },
        { binding: 2, resource: { buffer: vfdBuf } },
        { binding: 3, resource: { buffer: nixieBuf } },
        { binding: 4, resource: atlasTex.createView() },
        { binding: 5, resource: sampler },
      ],
    });

    return new WebGpuRenderer(
      canvas,
      device,
      context,
      format,
      pipeline,
      bindGroup,
      { uniformBuf, cellsBuf, vfdBuf, nixieBuf },
      new Float32Array(32)
    );
  }

  render(cellsF32, vfdU32, nixieF32, state) {
    const u = this.uniformData;
    u[0] = STAGE_W;
    u[1] = STAGE_H;
    u[2] = state.timeS;
    u[3] = state.alertMix;
    u[4] = LAYOUT.boardX;
    u[5] = LAYOUT.boardY;
    u[6] = LAYOUT.boardW;
    u[7] = LAYOUT.boardH;
    u[8] = BOARD_ROWS;
    u[9] = BOARD_COLS;
    u[10] = state.lightX;
    u[11] = state.lightY;
    u[12] = 440.0;
    u[13] = state.warmth;
    u[14] = LAYOUT.vfdX;
    u[15] = LAYOUT.vfdY;
    u[16] = LAYOUT.vfdW;
    u[17] = LAYOUT.vfdH;
    u[18] = 32.0;
    u[19] = 1.0;
    u[20] = LAYOUT.nixieX;
    u[21] = LAYOUT.nixieY;
    u[22] = LAYOUT.nixieW;
    u[23] = LAYOUT.nixieH;
    u[24] = 6.0;
    u[25] = 0.68;
    u[26] = 1.0;
    u[27] = state.vfdFlicker;
    u[28] = ATLAS_W;
    u[29] = ATLAS_H;
    u[30] = TILE_W;
    u[31] = TILE_H;

    this.device.queue.writeBuffer(this.buffers.uniformBuf, 0, u);
    this.device.queue.writeBuffer(this.buffers.cellsBuf, 0, cellsF32);
    this.device.queue.writeBuffer(this.buffers.vfdBuf, 0, vfdU32);
    this.device.queue.writeBuffer(this.buffers.nixieBuf, 0, nixieF32);

    const enc = this.device.createCommandEncoder();
    const pass = enc.beginRenderPass({
      colorAttachments: [
        {
          view: this.context.getCurrentTexture().createView(),
          loadOp: "clear",
          clearValue: { r: 0.04, g: 0.045, b: 0.055, a: 1 },
          storeOp: "store",
        },
      ],
    });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.bindGroup);
    pass.draw(3);
    pass.end();
    this.device.queue.submit([enc.finish()]);
  }
}

class Canvas2DFallbackRenderer {
  constructor(canvas, atlasCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.atlasCanvas = atlasCanvas;
    this.backendName = "CANVAS2D";
    // Pre-tint atlas variants for light ink and dark ink
    this.inkDark = this.makeTintedAtlas("#12110e");
    this.inkLight = this.makeTintedAtlas("#efeae0");
  }

  makeTintedAtlas(hex) {
    const c = document.createElement("canvas");
    c.width = ATLAS_W;
    c.height = ATLAS_H;
    const g = c.getContext("2d");
    g.drawImage(this.atlasCanvas, 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = hex;
    g.fillRect(0, 0, ATLAS_W, ATLAS_H);
    return c;
  }

  drawHalfGlyph(ctx, charIdx, colorId, x, y, w, h, topHalf) {
    if (charIdx <= 0 || charIdx >= 48) return;
    const tx = (charIdx % ATLAS_COLS) * TILE_W;
    const ty = Math.floor(charIdx / ATLAS_COLS) * TILE_H;
    const src = colorId === 1 || colorId === 4 ? this.inkDark : this.inkLight;
    const sy = topHalf ? ty : ty + TILE_H * 0.5;
    ctx.drawImage(src, tx, sy, TILE_W, TILE_H * 0.5, x, y, w, h);
  }

  render(cellsF32, vfdU32, nixieF32, state) {
    const ctx = this.ctx;
    // 1. Subterranean bunker steel wall
    const bgGrad = ctx.createRadialGradient(state.lightX, 90, 40, STAGE_W * 0.5, STAGE_H * 0.5, 860);
    const alertR = Math.round(state.alertMix * 42 * (0.6 + 0.4 * Math.sin(state.timeS * 6)));
    bgGrad.addColorStop(0, `rgb(${38 + alertR}, 40, 46)`);
    bgGrad.addColorStop(1, `rgb(${12 + Math.round(alertR * 0.4)}, 14, 18)`);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // 2. Heavy split-flap steel departure board chassis
    const fx = LAYOUT.boardX - 36;
    const fy = LAYOUT.boardY - 16;
    const fw = LAYOUT.boardW + 72;
    const fh = LAYOUT.boardH + 32;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.75)";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#171a20";
    ctx.beginPath();
    ctx.roundRect(fx, fy, fw, fh, 10);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "#323844";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(fx + 0.75, fy + 0.75, fw - 1.5, fh - 1.5, 10);
    ctx.stroke();

    // Inner recessed well
    ctx.fillStyle = "#08090c";
    ctx.beginPath();
    ctx.roundRect(LAYOUT.boardX - 8, LAYOUT.boardY - 6, LAYOUT.boardW + 16, LAYOUT.boardH + 12, 5);
    ctx.fill();

    // Corner rivets
    for (const rx of [fx + 14, fx + fw - 14]) {
      for (const ry of [fy + 12, fy + fh - 12]) {
        ctx.fillStyle = "#2b303a";
        ctx.beginPath();
        ctx.arc(rx, ry, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#5c6474";
        ctx.beginPath();
        ctx.arc(rx - 1, ry - 1, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const cellW = LAYOUT.boardW / BOARD_COLS;
    const cellH = LAYOUT.boardH / BOARD_ROWS;

    // Row operational LEDs
    for (let r = 0; r < BOARD_ROWS; r++) {
      const tailColor = Math.round(cellsF32[(r * BOARD_COLS + (BOARD_COLS - 1)) * 8 + 4]);
      const ledCol =
        tailColor === 2 || state.alertMix > 0.5
          ? "#ff2a2e"
          : tailColor === 1
          ? "#ff9f1f"
          : "#28f09e";
      const lx = LAYOUT.boardX - 19;
      const ly = LAYOUT.boardY + (r + 0.5) * cellH;
      ctx.save();
      ctx.shadowColor = ledCol;
      ctx.shadowBlur = 10;
      ctx.fillStyle = ledCol;
      ctx.beginPath();
      ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 144 perspective-hinged split-flap drums
    for (let r = 0; r < BOARD_ROWS; r++) {
      for (let c = 0; c < BOARD_COLS; c++) {
        const base = (r * BOARD_COLS + c) * 8;
        const curCh = Math.round(cellsF32[base]);
        const nxtCh = Math.round(cellsF32[base + 1]);
        const theta = cellsF32[base + 2];
        const curCol = Math.round(cellsF32[base + 4]) % 5;
        const nxtCol = Math.round(cellsF32[base + 5]) % 5;
        const isFlipping = theta > 0.015 && theta < Math.PI - 0.015;

        const cx = LAYOUT.boardX + (c + 0.5) * cellW;
        const cy = LAYOUT.boardY + (r + 0.5) * cellH;
        const hw = cellW * 0.435;
        const hh = cellH * 0.445;

        // Recessed drum bay
        ctx.fillStyle = "#060709";
        ctx.fillRect(cx - cellW * 0.47, cy - cellH * 0.47, cellW * 0.94, cellH * 0.94);

        const topCh = isFlipping ? nxtCh : curCh;
        const topCol = isFlipping ? nxtCol : curCol;
        const topPal = PALETTES_2D[topCol];
        const botPal = PALETTES_2D[curCol];

        // Upper static half
        ctx.fillStyle = topPal.cardHi;
        ctx.fillRect(cx - hw, cy - hh, hw * 2, hh - 1);
        this.drawHalfGlyph(ctx, topCh, topCol, cx - hw, cy - hh, hw * 2, hh - 1, true);

        // Lower static half
        ctx.fillStyle = botPal.card;
        ctx.fillRect(cx - hw, cy + 1, hw * 2, hh - 1);
        this.drawHalfGlyph(ctx, curCh, curCol, cx - hw, cy + 1, hw * 2, hh - 1, false);

        // Cast shadow onto lower half during flip
        if (isFlipping) {
          const shFrac = theta < Math.PI * 0.5 ? Math.sin(theta) : Math.sin(Math.PI - theta) * 0.65;
          ctx.fillStyle = `rgba(0,0,0,${(0.25 + 0.58 * shFrac).toFixed(2)})`;
          ctx.fillRect(cx - hw, cy + 1, hw * 2, (hh - 1) * Math.min(1, 0.25 + shFrac));
        }

        // Rotating 3D foreshortened flap leaf
        if (isFlipping) {
          if (theta < Math.PI * 0.5) {
            const scaleY = Math.cos(theta);
            const fh2 = Math.max(1, (hh - 1) * scaleY);
            const p = PALETTES_2D[curCol];
            ctx.fillStyle = p.cardHi;
            ctx.fillRect(cx - hw, cy - fh2, hw * 2, fh2);
            this.drawHalfGlyph(ctx, curCh, curCol, cx - hw, cy - fh2, hw * 2, fh2, true);
            ctx.fillStyle = `rgba(255,250,235,${(0.32 * Math.sin(theta)).toFixed(2)})`;
            ctx.fillRect(cx - hw, cy - fh2, hw * 2, 1.5);
          } else {
            const alpha = Math.PI - theta;
            const scaleY = Math.cos(alpha);
            const fh2 = Math.max(1, (hh - 1) * scaleY);
            const p = PALETTES_2D[nxtCol];
            ctx.fillStyle = p.card;
            ctx.fillRect(cx - hw, cy + 1, hw * 2, fh2);
            this.drawHalfGlyph(ctx, nxtCh, nxtCol, cx - hw, cy + 1, hw * 2, fh2, false);
            ctx.fillStyle = `rgba(255,250,235,${(0.28 * Math.sin(alpha)).toFixed(2)})`;
            ctx.fillRect(cx - hw, cy + 1 + fh2 - 1.5, hw * 2, 1.5);
          }
        }

        // Central matte-steel hinge bar & twin brass pivot pins
        ctx.fillStyle = "#08090c";
        ctx.fillRect(cx - hw - 1, cy - 1.2, hw * 2 + 2, 2.4);
        ctx.fillStyle = "#9c7c3e";
        ctx.fillRect(cx - hw - 1.2, cy - 2.0, 3.2, 4.0);
        ctx.fillRect(cx + hw - 2.0, cy - 2.0, 3.2, 4.0);
      }
    }

    // 3. 14-Segment Futaba VFD Phosphor Strip
    ctx.fillStyle = "#16191f";
    ctx.beginPath();
    ctx.roundRect(LAYOUT.vfdX - 8, LAYOUT.vfdY - 8, LAYOUT.vfdW + 16, LAYOUT.vfdH + 16, 8);
    ctx.fill();
    ctx.fillStyle = "#071314";
    ctx.beginPath();
    ctx.roundRect(LAYOUT.vfdX, LAYOUT.vfdY, LAYOUT.vfdW, LAYOUT.vfdH, 5);
    ctx.fill();

    const vfdPadX = 14;
    const vfdPadY = 18;
    const vfdInnerW = LAYOUT.vfdW - vfdPadX * 2;
    const vfdInnerH = LAYOUT.vfdH - vfdPadY * 2;
    const vfdCellW = vfdInnerW / 32;
    const isAlert = state.alertMix > 0.45;
    const vfdCol = isAlert ? "#ff4034" : "#22f8dc";

    ctx.lineCap = "round";
    for (let i = 0; i < 32; i++) {
      const mask = vfdU32[i];
      const cx = LAYOUT.vfdX + vfdPadX + (i + 0.5) * vfdCellW;
      const cy = LAYOUT.vfdY + vfdPadY + vfdInnerH * 0.5;
      const gw = vfdCellW * 0.36;
      const gh = vfdInnerH * 0.42;

      // Ghost unlit filaments
      ctx.strokeStyle = "rgba(32, 110, 102, 0.22)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let s = 0; s < 14; s++) {
        const [ax, ay, bx, by] = VFD_SEGS[s];
        ctx.moveTo(cx + ax * gw - ay * 1.4, cy + ay * gh);
        ctx.lineTo(cx + bx * gw - by * 1.4, cy + by * gh);
      }
      ctx.stroke();

      if (mask !== 0) {
        ctx.save();
        ctx.shadowColor = vfdCol;
        ctx.shadowBlur = 9;
        ctx.strokeStyle = vfdCol;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let s = 0; s < 14; s++) {
          if ((mask >> s) & 1) {
            const [ax, ay, bx, by] = VFD_SEGS[s];
            ctx.moveTo(cx + ax * gw - ay * 1.4, cy + ay * gh);
            ctx.lineTo(cx + bx * gw - by * 1.4, cy + by * gh);
          }
        }
        ctx.stroke();
        if ((mask >> 14) & 1) {
          ctx.fillStyle = vfdCol;
          ctx.beginPath();
          ctx.arc(cx, cy + gh * 0.78, 2.0, 0, Math.PI * 2);
          ctx.fill();
        }
        if ((mask >> 15) & 1) {
          ctx.fillStyle = vfdCol;
          ctx.beginPath();
          ctx.arc(cx, cy - gh * 0.34, 2.0, 0, Math.PI * 2);
          ctx.arc(cx, cy + gh * 0.34, 2.0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Subtle VFD diagonal wire mesh overlay
    ctx.strokeStyle = "rgba(0, 0, 0, 0.22)";
    ctx.lineWidth = 1;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(LAYOUT.vfdX, LAYOUT.vfdY, LAYOUT.vfdW, LAYOUT.vfdH, 5);
    ctx.clip();
    for (let x = -LAYOUT.vfdH; x < LAYOUT.vfdW + LAYOUT.vfdH; x += 6) {
      ctx.beginPath();
      ctx.moveTo(LAYOUT.vfdX + x, LAYOUT.vfdY);
      ctx.lineTo(LAYOUT.vfdX + x + LAYOUT.vfdH, LAYOUT.vfdY + LAYOUT.vfdH);
      ctx.stroke();
    }
    ctx.restore();

    // 4. 6 IN-18 Borosilicate Glass Nixie Tubes
    ctx.fillStyle = "#161416";
    ctx.beginPath();
    ctx.roundRect(LAYOUT.nixieX - 8, LAYOUT.nixieY - 8, LAYOUT.nixieW + 16, LAYOUT.nixieH + 16, 8);
    ctx.fill();
    ctx.fillStyle = "#08070a";
    ctx.beginPath();
    ctx.roundRect(LAYOUT.nixieX, LAYOUT.nixieY, LAYOUT.nixieW, LAYOUT.nixieH, 5);
    ctx.fill();

    const nPad = 10;
    const pitch = (LAYOUT.nixieW - nPad * 2) / 6;
    for (let t = 0; t < 6; t++) {
      const digit = Math.round(nixieF32[t * 4]);
      const flk = nixieF32[t * 4 + 2];
      const dec = nixieF32[t * 4 + 3] > 0.5;
      const tcx = LAYOUT.nixieX + nPad + (t + 0.5) * pitch;
      const tcy = LAYOUT.nixieY + LAYOUT.nixieH * 0.5;
      const rx = pitch * 0.41;
      const ry = LAYOUT.nixieH * 0.43;

      // Glass tube envelope
      const tg = ctx.createRadialGradient(tcx, tcy, 4, tcx, tcy, ry);
      tg.addColorStop(0, `rgba(180, 56, 8, ${(0.34 * flk).toFixed(2)})`);
      tg.addColorStop(1, "rgba(18, 11, 10, 0.96)");
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.roundRect(tcx - rx, tcy - ry, rx * 2, ry * 1.88, rx * 0.65);
      ctx.fill();
      ctx.strokeStyle = "rgba(180, 145, 120, 0.28)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Unlit background cathode ghost digit
      ctx.font = '400 54px "Courier New", ui-monospace, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(110, 52, 24, 0.25)";
      ctx.fillText(String((digit + 3) % 10), tcx + 2, tcy - 2);

      // Active glowing neon cathode numeral
      ctx.save();
      ctx.shadowColor = "#ff5a0a";
      ctx.shadowBlur = 18 * flk;
      ctx.fillStyle = `rgba(255, 198, 128, ${Math.min(1, 0.25 + 0.85 * flk).toFixed(2)})`;
      ctx.fillText(String(digit), tcx, tcy - 1);
      ctx.restore();

      if (dec) {
        ctx.save();
        ctx.shadowColor = "#ff5a0a";
        ctx.shadowBlur = 10;
        ctx.fillStyle = "#ffd9a0";
        ctx.beginPath();
        ctx.arc(tcx + rx * 0.62, tcy + ry * 0.44, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Ceramic socket base + brass trim
      ctx.fillStyle = "#191616";
      ctx.fillRect(tcx - rx * 0.92, tcy + ry - 12, rx * 1.84, 14);
      ctx.fillStyle = "#7a5824";
      ctx.fillRect(tcx - rx * 0.92, tcy + ry - 13, rx * 1.84, 2.2);
    }
  }
}

async function boot() {
  const canvas = document.getElementById("board-canvas");
  const badgeEl = document.getElementById("status-badge");
  const telemetryEl = document.getElementById("telemetry-readout");
  const sealBtn = document.getElementById("btn-seal");
  const audioBtn = document.getElementById("btn-audio");
  const speedSelect = document.getElementById("speed-select");
  const msgInput = document.getElementById("custom-msg");
  const colorSelect = document.getElementById("custom-color");
  const sendBtn = document.getElementById("btn-dispatch");
  const modeButtons = [
    document.getElementById("btn-mode-0"),
    document.getElementById("btn-mode-1"),
    document.getElementById("btn-mode-2"),
    document.getElementById("btn-mode-3"),
  ];

  // 1. Fetch & instantiate real Blood-compiled WebAssembly binary
  const [wasmResp] = await Promise.all([fetch("./kinetic_board.wasm"), StudioUI.loadFonts()]);
  if (!wasmResp.ok) throw new Error(`Failed to fetch kinetic_board.wasm: ${wasmResp.status}`);
  const wasmBytes = await wasmResp.arrayBuffer();
  const wasmKB = (wasmBytes.byteLength / 1024).toFixed(1);
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const wasm = instance.exports;
  if (typeof wasm.__wasm_call_ctors === "function") wasm.__wasm_call_ctors();
  wasm.init_board();

  const cellPtr = wasm.get_cell_ptr() >>> 0;
  const cellCount = wasm.get_cell_count() >>> 0;
  const vfdPtr = wasm.get_vfd_ptr() >>> 0;
  const nixiePtr = wasm.get_nixie_ptr() >>> 0;
  const telemPtr = wasm.get_clack_events() >>> 0;
  const customBufPtr = wasm.get_custom_buf_ptr() >>> 0;

  // Build shared condensed DIN split-flap glyph atlas
  const atlasCanvas = buildGlyphAtlasCanvas();

  // 2. Initialize WebGPU (with automatic high-craft Canvas2D fallback)
  let renderer = null;
  try {
    const wgslResp = await fetch("./splitflap.wgsl");
    if (wgslResp.ok) {
      const wgslSource = await wgslResp.text();
      renderer = await WebGpuRenderer.create(canvas, atlasCanvas, wgslSource);
    }
  } catch (err) {
    console.warn("WebGPU unavailable, activating Canvas2D fallback:", err);
  }
  if (!renderer) {
    renderer = new Canvas2DFallbackRenderer(canvas, atlasCanvas);
  }

  const audio = new FlapAudioEngine();
  const state = {
    timeS: 0,
    alertMix: 0,
    warmth: 0.34,
    vfdFlicker: 1.0,
    lightX: STAGE_W * 0.5,
    lightY: 165,
    targetLightX: STAGE_W * 0.5,
    targetLightY: 165,
    fps: 60,
  };

  function syncModeUi(modeId, sealArmed) {
    modeButtons.forEach((btn, idx) => {
      if (!btn) return;
      btn.classList.toggle("is-active", idx === modeId);
    });
    if (sealBtn) {
      sealBtn.classList.toggle("is-armed", sealArmed);
      sealBtn.setAttribute("aria-pressed", sealArmed ? "true" : "false");
    }
  }

  let resolveMessage = false;
  function triggerMode(modeId) {
    audio.triggerKeycap(modeId === 2 ? 0.85 : 1.02 + modeId * 0.04);
    wasm.trigger_mode(modeId);
    resolveMessage = true;
    requestTick();
    if (modeId < 3) syncModeUi(modeId, modeId === 2);
  }

  modeButtons.forEach((btn, idx) => {
    btn?.addEventListener("click", () => triggerMode(idx));
  });

  sealBtn?.addEventListener("click", () => {
    audio.triggerKeycap(0.78);
    const armed = (wasm.toggle_seal_gate() >>> 0) === 1;
    resolveMessage = true;
    syncModeUi(armed ? 2 : 0, armed);
  });

  audioBtn?.addEventListener("click", async () => {
    const on = await audio.setEnabled(!audio.enabled);
    audioBtn.classList.toggle("is-active", on);
    audioBtn.textContent = on ? "AUDIO: ON" : "AUDIO: OFF";
    if (on) audio.triggerKeycap(1.1);
  });

  speedSelect?.addEventListener("change", () => {
    const rate = parseFloat(speedSelect.value) || 1.85;
    wasm.set_flip_rate(rate);
    audio.triggerKeycap(1.18);
  });

  function dispatchCustomMessage() {
    const raw = (msgInput?.value || "").replace(/\|/g, "\n").slice(0, 200);
    if (!raw.trim()) return;
    const mem = new Uint8Array(wasm.memory.buffer, customBufPtr, 256);
    let len = 0;
    for (let i = 0; i < raw.length && len < 255; i++) {
      const code = raw.charCodeAt(i);
      mem[len++] = code < 128 ? code : 32;
    }
    const colorId = parseInt(colorSelect?.value || "1", 10) || 0;
    wasm.set_custom_text(len, colorId);
    resolveMessage = true;
    requestTick();
    audio.triggerKeycap(1.06);
    syncModeUi(-1, false);
  }

  sendBtn?.addEventListener("click", dispatchCustomMessage);
  msgInput?.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      dispatchCustomMessage();
    }
  });

  // Pointer aims overhead tungsten key light across the split-flap cabinet
  canvas.addEventListener("pointermove", (ev) => {
    const rect = canvas.getBoundingClientRect();
    const nx = (ev.clientX - rect.left) / Math.max(rect.width, 1);
    const ny = (ev.clientY - rect.top) / Math.max(rect.height, 1);
    state.targetLightX = 160 + nx * (STAGE_W - 320);
    state.targetLightY = 60 + ny * 260;
  });

  window.addEventListener("keydown", (ev) => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (ev.key === "1") triggerMode(0);
    else if (ev.key === "2") triggerMode(1);
    else if (ev.key === "3") triggerMode(2);
    else if (ev.key === "4") triggerMode(3);
    else if (ev.key.toLowerCase() === "g") sealBtn?.click();
    else if (ev.key.toLowerCase() === "m") audioBtn?.click();
  });

  syncModeUi(0, false);

  // Expose live inspection hook for automated verification
  window.__BLOOD_KINETIC__ = {
    wasmKB: Number(wasmKB),
    backend: renderer.backendName,
    cellCount,
    triggerMode,
    dispatchCustomMessage,
    getNixieVal: () => wasm.get_nixie_val() >>> 0,
    getTotalClacks: () => {
      const t = new Float32Array(wasm.memory.buffer, telemPtr, 32);
      return Math.round(t[9]);
    },
  };

  let lastTs = performance.now();
  let fpsAccum = 0;
  let fpsFrames = 0;
  let badgeTick = 0;

  function frame(now, paused, advance) {
    const dtMs = paused ? (advance ? 1000 / 60 : 0) : Math.min(Math.max(now - lastTs, 1.0), 40.0);
    lastTs = now;

    // Resolve the full message offscreen while paused. A drum may wait for
    // earlier rows, so allow the cascade to start before testing for idle.
    if (resolveMessage && paused) {
      const telemetry = new Float32Array(wasm.memory.buffer, telemPtr, 32);
      for (let i = 0; i < 320; i++) {
        wasm.step_board(32);
        if (i > 45 && telemetry[2] === 0) break;
      }
    }
    resolveMessage = false;
    const impacts = advance ? wasm.step_board(dtMs) >>> 0 : 0;

    // 2. Zero-copy typed array views directly over Blood WASM linear memory
    const buf = wasm.memory.buffer;
    const cellsF32 = new Float32Array(buf, cellPtr, cellCount * 8);
    const vfdU32 = new Uint32Array(buf, vfdPtr, 36);
    const nixieF32 = new Float32Array(buf, nixiePtr, 32);
    const telemF32 = new Float32Array(buf, telemPtr, 32);

    // 3. Trigger live stereo WebAudio split-flap clacks & Nixie relay ticks directly from Blood WASM
    if (audio.enabled) {
      if (impacts > 0) {
        const spawns = Math.min(impacts, 6);
        const gain = Math.min(0.85, 0.34 + 0.08 * impacts) / (1 + 0.25 * spawns);
        for (let s = 0; s < spawns; s++) {
          const pan = telemF32[16 + s];
          const pitch = telemF32[24 + s] || 1.0;
          audio.triggerClack(pan, pitch, gain, (s / spawns) * 0.013);
        }
      }
      if (advance && telemF32[13] > 0.5) audio.triggerRelayTick();
      audio.updateAtmosphere(telemF32[3], telemF32[14] > 0.5);
    }

    // 4. Render frame via WebGPU (or Canvas2D fallback)
    state.timeS = telemF32[12];
    state.alertMix = telemF32[3];
    state.warmth = telemF32[11];
    state.vfdFlicker = telemF32[10];
    const lamp = paused ? (advance ? 1 : 0) : 1 - Math.exp(-dtMs * 0.008);
    state.lightX += (state.targetLightX - state.lightX) * lamp;
    state.lightY += (state.targetLightY - state.lightY) * lamp;

    renderer.render(cellsF32, vfdU32, nixieF32, state);

    // 5. Update FPS & live Blood telemetry badge
    if (!paused) {
      fpsAccum += dtMs;
      fpsFrames++;
    }
    if (fpsAccum >= 400) {
      state.fps = Math.round((fpsFrames * 1000) / fpsAccum);
      fpsAccum = 0;
      fpsFrames = 0;
    }
    badgeTick = (badgeTick + 1) % 6;
    if (paused || badgeTick === 0) {
      const activeFlips = Math.round(telemF32[2]);
      const totalClacks = Math.round(telemF32[9]);
      const depthVal = (Math.round(telemF32[8]) / 10).toFixed(1).padStart(6, "0");
      if (badgeEl) {
        badgeEl.textContent = `BLOOD WASM (${wasmKB} KB) · ${renderer.backendName} · ${paused ? "PAUSED" : state.fps + " FPS"}`;
      }
      if (telemetryEl) {
        telemetryEl.textContent = `DRUMS: ${cellCount} · ACTIVE: ${String(activeFlips).padStart(3, "0")} · CLACKS: ${totalClacks} · DEPTH: ${depthVal}M`;
      }
    }
  }

  const requestTick = StudioUI.simulation(canvas, document.getElementById("btn-play"),
    document.getElementById("btn-step"), frame);
}

boot().catch((err) => {
  console.error(err);
  const badge = document.getElementById("status-badge");
  if (badge) badge.textContent = `INIT ERROR: ${err.message}`;
});
