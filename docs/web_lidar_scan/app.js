const STAGE_W = 1280;
const STAGE_H = 620;
const MAX_POINTS = 65536;
const POINT_STRIDE_BYTES = 32;
const UNIFORM_FLOATS = 48;
const UNIFORM_BYTES = UNIFORM_FLOATS * 4;

const PALETTE_NAMES = [
  "DEPTH CYAN",
  "PHOSPHOR",
  "THERMAL",
  "CRIMSON ALERT",
];

// ============================================================================
// WEBAUDIO ENGINE: 905NM LASER HUM + 360° SONAR PING ECHO + HEARTBEAT + DRONE
// ============================================================================
class LidarAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.master = null;
    this.droneFilter = null;
    this.galvoOsc = null;
    this.galvoOsc2 = null;
    this.galvoGain = null;
    this.galvoPan = null;
    this.lastHeartbeatUp = false;
  }

  ensureContext() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 4.5;
    this.master.connect(comp);
    comp.connect(this.ctx.destination);

    // 1. Subterranean chamber sub-drone bed (38.9 Hz / 58.3 Hz / 77.8 Hz)
    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = "lowpass";
    this.droneFilter.frequency.value = 135;
    this.droneFilter.Q.value = 2.6;
    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.16;

    [
      { f: 38.89, type: "sawtooth", g: 0.34 },
      { f: 58.27, type: "triangle", g: 0.24 },
      { f: 77.78, type: "sine", g: 0.28 },
    ].forEach((d) => {
      const osc = this.ctx.createOscillator();
      osc.type = d.type;
      osc.frequency.value = d.f;
      const g = this.ctx.createGain();
      g.gain.value = d.g;
      osc.connect(g);
      g.connect(this.droneFilter);
      osc.start();
    });
    this.droneFilter.connect(droneGain);
    droneGain.connect(this.master);

    // 2. 905nm galvanometer laser mirror sweep hum (stereo panned with sweep_angle)
    this.galvoGain = this.ctx.createGain();
    this.galvoGain.gain.value = 0.028;
    this.galvoPan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;

    this.galvoOsc = this.ctx.createOscillator();
    this.galvoOsc.type = "sine";
    this.galvoOsc.frequency.value = 440;
    const g1 = this.ctx.createGain();
    g1.gain.value = 0.65;
    this.galvoOsc.connect(g1);
    g1.connect(this.galvoGain);
    this.galvoOsc.start();

    this.galvoOsc2 = this.ctx.createOscillator();
    this.galvoOsc2.type = "triangle";
    this.galvoOsc2.frequency.value = 880;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.22;
    this.galvoOsc2.connect(g2);
    g2.connect(this.galvoGain);
    this.galvoOsc2.start();

    if (this.galvoPan) {
      this.galvoGain.connect(this.galvoPan);
      this.galvoPan.connect(this.master);
    } else {
      this.galvoGain.connect(this.master);
    }
    return true;
  }

  async setEnabled(on) {
    if (on) {
      if (!this.ensureContext()) return false;
      if (this.ctx.state === "suspended") await this.ctx.resume();
      this.enabled = true;
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(0.82, t, 0.04);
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

  triggerKeycap(pitch = 1.0) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1650 * pitch, t0);
    osc.frequency.exponentialRampToValueAtTime(320 * pitch, t0 + 0.022);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.22, t0 + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.028);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + 0.032);
  }

  triggerSonarPing(anomalyAlert, overdrive) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const baseHz = overdrive ? 1520 : 1280 + anomalyAlert * 180;

    // Primary 905nm acoustic-coupled sonar pulse + concrete-chamber multi-tap echoes
    const taps = [
      { delay: 0.000, hz: baseHz, amp: 0.34, decay: 0.42, pan: 0.0 },
      { delay: 0.185, hz: baseHz * 0.996, amp: 0.15, decay: 0.36, pan: -0.58 },
      { delay: 0.215, hz: baseHz * 1.004, amp: 0.14, decay: 0.36, pan: 0.58 },
      { delay: 0.470, hz: baseHz * 0.985, amp: 0.08, decay: 0.48, pan: -0.35 },
      { delay: 0.520, hz: baseHz * 1.012, amp: 0.07, decay: 0.48, pan: 0.35 },
    ];
    for (const tap of taps) {
      const ts = t0 + tap.delay;
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(tap.hz * 1.06, ts);
      osc.frequency.exponentialRampToValueAtTime(tap.hz, ts + 0.06);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, ts);
      g.gain.linearRampToValueAtTime(tap.amp, ts + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, ts + tap.decay);
      if (this.ctx.createStereoPanner) {
        const pan = this.ctx.createStereoPanner();
        pan.pan.value = tap.pan;
        osc.connect(g);
        g.connect(pan);
        pan.connect(this.master);
      } else {
        osc.connect(g);
        g.connect(this.master);
      }
      osc.start(ts);
      osc.stop(ts + tap.decay + 0.03);
    }

    // Dissonant tritone bio-anomaly backscatter echo when Entity 09-E is illuminated
    if (anomalyAlert > 0.22 || overdrive) {
      const ts = t0 + 0.31;
      const strength = Math.min(1.0, anomalyAlert * 0.85 + (overdrive ? 0.35 : 0.0));
      [0.707, 1.414].forEach((ratio, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = baseHz * ratio;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, ts);
        g.gain.linearRampToValueAtTime((idx === 0 ? 0.14 : 0.07) * strength, ts + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, ts + 0.62);
        osc.connect(g);
        g.connect(this.master);
        osc.start(ts);
        osc.stop(ts + 0.66);
      });
    }
  }

  triggerHeartbeat(intensity) {
    if (!this.enabled || !this.ctx || intensity < 0.15) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(66, t0);
    osc.frequency.exponentialRampToValueAtTime(34, t0 + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.28 * Math.min(1.0, intensity), t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.18);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + 0.20);
  }

  updateContinuous(galvoPan, galvoActive, anomalyAlert, overdrive, heartbeatVal) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const pitch = 420 + 95 * (0.5 + 0.5 * Math.cos(galvoPan * 2.2)) + (overdrive ? 120 : 0);
    this.galvoOsc.frequency.setTargetAtTime(pitch, t, 0.03);
    this.galvoOsc2.frequency.setTargetAtTime(pitch * 2.0, t, 0.03);
    this.galvoGain.gain.setTargetAtTime(0.028 * galvoActive * (overdrive ? 1.45 : 1.0), t, 0.04);
    if (this.galvoPan) {
      this.galvoPan.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, galvoPan * 0.72)), t, 0.03);
    }
    this.droneFilter.frequency.setTargetAtTime(125 + anomalyAlert * 120 + (overdrive ? 140 : 0), t, 0.08);

    const hbUp = heartbeatVal > 0.45;
    if (hbUp && !this.lastHeartbeatUp) {
      this.triggerHeartbeat(anomalyAlert + (overdrive ? 0.35 : 0.0));
    }
    this.lastHeartbeatUp = hbUp;
  }
}

// ============================================================================
// WEBGPU DUAL-PASS COMPUTE + HDR GAUSSIAN SPLAT + ACES RESOLVE RENDERER
// ============================================================================
class WebGpuLidarRenderer {
  constructor(device, context, format, hdrTexture, uniformBuf, pointsBuf, pipes, bindGroups) {
    this.backendName = "WEBGPU COMPUTE";
    this.device = device;
    this.context = context;
    this.format = format;
    this.hdrTexture = hdrTexture;
    this.uniformBuf = uniformBuf;
    this.pointsBuf = pointsBuf;
    this.pipes = pipes;
    this.bindGroups = bindGroups;
  }

  static async create(canvas, wgslSource) {
    if (!navigator.gpu) return null;
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    device.addEventListener("uncapturederror", (ev) => {
      console.error("WebGPU uncaptured error:", ev.error);
    });

    const module = device.createShaderModule({ label: "lidar_wgsl", code: wgslSource });
    const info = await module.getCompilationInfo();
    const errors = info.messages.filter((m) => m.type === "error");
    if (errors.length > 0) {
      throw new Error("WGSL compile error: " + errors.map((e) => `L${e.lineNum}: ${e.message}`).join(" | "));
    }

    const context = canvas.getContext("webgpu");
    if (!context) return null;
    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: "opaque" });

    const uniformBuf = device.createBuffer({
      label: "lidar_uniforms",
      size: UNIFORM_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const pointsBuf = device.createBuffer({
      label: "lidar_points_65536",
      size: MAX_POINTS * POINT_STRIDE_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });

    const hdrTexture = device.createTexture({
      label: "lidar_hdr_splat",
      size: [STAGE_W, STAGE_H, 1],
      format: "rgba16float",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const hdrView = hdrTexture.createView();

    // Explicit bind group layouts so storage RW (compute), storage RO (vertex), and texture (resolve) never clash
    const bglCompute = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
      ],
    });
    const bglSplat = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
        { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: "read-only-storage" } },
      ],
    });
    const bglResolve = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "unfilterable-float" } },
      ],
    });

    const pipeAge = device.createComputePipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [bglCompute] }),
      compute: { module, entryPoint: "lidar_age_points" },
    });
    const pipeSweep = device.createComputePipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [bglCompute] }),
      compute: { module, entryPoint: "lidar_scan_sweep" },
    });

    const pipeSplat = device.createRenderPipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [bglSplat] }),
      vertex: { module, entryPoint: "vs_splat" },
      fragment: {
        module,
        entryPoint: "fs_splat",
        targets: [{
          format: "rgba16float",
          blend: {
            color: { srcFactor: "one", dstFactor: "one", operation: "add" },
            alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
          },
        }],
      },
      primitive: { topology: "triangle-list" },
    });

    const pipeResolve = device.createRenderPipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [bglResolve] }),
      vertex: { module, entryPoint: "vs_resolve" },
      fragment: {
        module,
        entryPoint: "fs_resolve",
        targets: [{ format }],
      },
      primitive: { topology: "triangle-list" },
    });

    const bgCompute = device.createBindGroup({
      layout: bglCompute,
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: { buffer: pointsBuf } },
      ],
    });
    const bgSplat = device.createBindGroup({
      layout: bglSplat,
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: { buffer: pointsBuf } },
      ],
    });
    const bgResolve = device.createBindGroup({
      layout: bglResolve,
      entries: [
        { binding: 0, resource: { buffer: uniformBuf } },
        { binding: 1, resource: hdrView },
      ],
    });

    return new WebGpuLidarRenderer(
      device,
      context,
      format,
      hdrTexture,
      uniformBuf,
      pointsBuf,
      { age: pipeAge, sweep: pipeSweep, splat: pipeSplat, resolve: pipeResolve },
      { compute: bgCompute, splat: bgSplat, resolve: bgResolve }
    );
  }

  render(uniformsF32, advance, scanOnly = false) {
    this.device.queue.writeBuffer(this.uniformBuf, 0, uniformsF32.buffer, uniformsF32.byteOffset, UNIFORM_BYTES);

    const rays = Math.max(1, Math.min(4096, Math.round(uniformsF32[18])));
    const enc = this.device.createCommandEncoder();

    // 1. Compute Pass: age 65,536 points + volumetric SDF raymarch sweep
    if (advance) {
      const cp = enc.beginComputePass();
      cp.setBindGroup(0, this.bindGroups.compute);
      cp.setPipeline(this.pipes.age);
      cp.dispatchWorkgroups(MAX_POINTS / 256);
      cp.setPipeline(this.pipes.sweep);
      cp.dispatchWorkgroups(Math.ceil(rays / 64));
      cp.end();
    }
    if (scanOnly) {
      this.device.queue.submit([enc.finish()]);
      return;
    }

    // 2. Render Pass A: 65,536-point additive HDR Gaussian splat
    const rpSplat = enc.beginRenderPass({
      colorAttachments: [{
        view: this.hdrTexture.createView(),
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: "clear",
        storeOp: "store",
      }],
    });
    rpSplat.setPipeline(this.pipes.splat);
    rpSplat.setBindGroup(0, this.bindGroups.splat);
    rpSplat.draw(6, MAX_POINTS, 0, 0);
    rpSplat.end();

    // 3. Render Pass B: Volumetric 905nm laser curtain + halo + ACES resolve
    const swapView = this.context.getCurrentTexture().createView();
    const rpResolve = enc.beginRenderPass({
      colorAttachments: [{
        view: swapView,
        clearValue: { r: 0.004, g: 0.008, b: 0.012, a: 1 },
        loadOp: "clear",
        storeOp: "store",
      }],
    });
    rpResolve.setPipeline(this.pipes.resolve);
    rpResolve.setBindGroup(0, this.bindGroups.resolve);
    rpResolve.draw(3, 1, 0, 0);
    rpResolve.end();

    this.device.queue.submit([enc.finish()]);
  }
}

// ============================================================================
// AUTOMATIC CANVAS2D 3D POINT-CLOUD FALLBACK (IF WEBGPU IS UNAVAILABLE)
// ============================================================================
class Canvas2DLidarFallback {
  constructor(canvas) {
    this.backendName = "CANVAS2D 3D";
    this.ctx = canvas.getContext("2d");
    this.budget = 8192;
    this.px = new Float32Array(this.budget);
    this.py = new Float32Array(this.budget);
    this.pz = new Float32Array(this.budget);
    this.age = new Float32Array(this.budget);
    this.cls = new Uint8Array(this.budget);
    this.inten = new Float32Array(this.budget);
    this.head = 0;
  }

  sdfScene(x, y, z, u) {
    const dShell = -Math.max(Math.abs(x) - 10.5, Math.abs(y - 3.2) - 3.2, Math.abs(z) - 13.5);
    const pzRep = ((Math.abs(z) + 2.5) % 5.0) - 2.5;
    const dx = Math.abs(Math.abs(x) - 3.25) - 0.65;
    const dz = Math.abs(pzRep) - 0.65;
    const dCol = Math.max(Math.max(dx, dz), Math.max(Math.abs(z) - 9.8, 0.0));
    let bestD = Math.min(dShell, dCol);
    let bestCls = 0;

    // Entity 09-E simplified bounding humanoid SDF
    const ax = x - u[24];
    const ay = y - u[25];
    const az = z - u[26];
    const dBody = Math.hypot(ax, Math.max(0, Math.abs(ay - 1.35) - 1.15), az) - 0.34;
    if (dBody < bestD) {
      bestD = dBody;
      bestCls = 2;
    }
    return [bestD, bestCls];
  }

  scan(u) {
    const dt = u[3];
    const halfLife = Math.max(u[16], 1.0);
    if (u[23] > 0.5) {
      this.inten.fill(0);
      this.head = 0;
    } else {
      for (let i = 0; i < this.budget; i++) {
        if (this.inten[i] > 0) {
          this.age[i] += dt;
          if (this.age[i] > halfLife * 5) this.inten[i] = 0;
        }
      }
    }

    const rays = 240;
    const mode = Math.round(u[10]);
    const rox = u[20], roy = u[21], roz = u[22];
    for (let i = 0; i < rays; i++) {
      const frac = (i + Math.random()) / rays;
      let yaw, pitch;
      if (mode === 0) {
        yaw = u[7] + Math.sin(u[13]) * 0.92 + (Math.random() - 0.5) * 0.06;
        pitch = -0.52 + frac * 1.04;
      } else {
        yaw = u[7] + (Math.random() - 0.5) * 2.2;
        pitch = -0.55 + frac * 1.12;
      }
      const dx = Math.sin(yaw) * Math.cos(pitch);
      const dy = Math.sin(pitch);
      const dz = Math.cos(yaw) * Math.cos(pitch);
      let t = 0.4;
      for (let s = 0; s < 32; s++) {
        const [d, cls] = this.sdfScene(rox + dx * t, roy + dy * t, roz + dz * t, u);
        if (d < 0.06) {
          const slot = this.head;
          this.head = (this.head + 1) % this.budget;
          this.px[slot] = rox + dx * t;
          this.py[slot] = roy + dy * t;
          this.pz[slot] = roz + dz * t;
          this.age[slot] = 0;
          this.cls[slot] = cls;
          this.inten[slot] = 1.0;
          break;
        }
        t += Math.max(d * 0.9, 0.12);
        if (t > 24) break;
      }
    }
  }

  render(u, advance, scanOnly = false) {
    if (advance) this.scan(u);
    if (scanOnly) return;
    const halfLife = Math.max(u[16], 1.0);
    const ctx = this.ctx;
    ctx.fillStyle = "#04080d";
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    const cy = Math.cos(u[7]), sy = Math.sin(u[7]);
    const cp = Math.cos(u[8]), sp = Math.sin(u[8]);
    const fx = sy * cp, fy = sp, fz = cy * cp;
    const rLen = Math.hypot(fz, fx) || 1;
    const rx = fz / rLen, rz = -fx / rLen;
    const ux = fy * rz, uy = fz * rx - fx * rz, uz = -fy * rx;
    const tanH = Math.tan(u[9] * 0.5);
    const aspect = STAGE_W / STAGE_H;

    for (let i = 0; i < this.budget; i++) {
      if (this.inten[i] <= 0) continue;
      const decay = Math.exp(-this.age[i] * 0.693 / halfLife);
      if (decay < 0.04) continue;
      const ddx = this.px[i] - u[4];
      const ddy = this.py[i] - u[5];
      const ddz = this.pz[i] - u[6];
      const depth = ddx * fx + ddy * fy + ddz * fz;
      if (depth < 0.3 || depth > 28) continue;
      const nx = (ddx * rx + ddz * rz) / (depth * tanH * aspect);
      const ny = (ddx * ux + ddy * uy + ddz * uz) / (depth * tanH);
      if (Math.abs(nx) > 1.02 || Math.abs(ny) > 1.02) continue;
      const sx = (0.5 + 0.5 * nx) * STAGE_W;
      const syPx = (0.5 - 0.5 * ny) * STAGE_H;
      const isAnom = this.cls[i] === 2;
      ctx.fillStyle = isAnom
        ? `rgba(255,44,88,${(decay * 0.95).toFixed(2)})`
        : `rgba(36,238,212,${(decay * 0.8).toFixed(2)})`;
      const sz = isAnom ? 3.2 : 2.2;
      ctx.fillRect(sx, syPx, sz, sz);
    }
  }
}

// ============================================================================
// MAIN BOOTSTRAP — ZERO-COPY BLOOD WASM LINEAR MEMORY -> WEBGPU LOOP
// ============================================================================
function fmtSigned(v) {
  const s = v >= 0 ? "+" : "-";
  return `${s}${Math.abs(v).toFixed(1)}`;
}

async function boot() {
  await StudioUI.loadFonts();
  const canvas = document.getElementById("lidar-canvas");
  const badgeEl = document.getElementById("status-badge");
  const opticalEl = document.getElementById("optical-readout");
  const brandPip = document.getElementById("brand-pip");
  const visorTitle = document.getElementById("visor-title");
  const hud1 = document.getElementById("hud-line-1");
  const hud2 = document.getElementById("hud-line-2");
  const hud3 = document.getElementById("hud-line-3");
  const bayPos = document.getElementById("bay-pos");
  const bayAnom = document.getElementById("bay-anom");
  const palBtn = document.getElementById("btn-palette");
  const audioBtn = document.getElementById("btn-audio");
  const overdriveBtn = document.getElementById("btn-overdrive");
  const modeButtons = [
    document.getElementById("btn-mode-0"),
    document.getElementById("btn-mode-1"),
    document.getElementById("btn-mode-2"),
    document.getElementById("btn-mode-3"),
  ];

  // 1. Fetch & instantiate real Blood-compiled 0-import WASM binary
  const wasmResp = await fetch("./lidar_scan.wasm");
  if (!wasmResp.ok) throw new Error(`Failed to fetch lidar_scan.wasm: ${wasmResp.status}`);
  const wasmBytes = await wasmResp.arrayBuffer();
  const wasmKB = (wasmBytes.byteLength / 1024).toFixed(1);
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const wasm = instance.exports;
  if (typeof wasm.__wasm_call_ctors === "function") wasm.__wasm_call_ctors();
  wasm.init_lidar();

  const uniformsPtr = wasm.get_uniforms_ptr() >>> 0;

  // 2. Initialize WebGPU dual-pass compute + render pipeline (with automatic Canvas2D fallback)
  let renderer = null;
  try {
    const wgslResp = await fetch("./lidar.wgsl");
    if (wgslResp.ok) {
      const wgslSource = await wgslResp.text();
      renderer = await WebGpuLidarRenderer.create(canvas, wgslSource);
    }
  } catch (err) {
    console.warn("WebGPU unavailable, activating Canvas2D 3D fallback:", err);
  }
  if (!renderer) {
    renderer = new Canvas2DLidarFallback(canvas);
  }
  // Warm up the CPU and GPU together. Each fan tick writes a different
  // slice of the point buffer. Defer presentation until the room is visible.
  if (StudioUI.reduced) {
    const u = new Float32Array(wasm.memory.buffer, uniformsPtr, UNIFORM_FLOATS);
    for (let i = 0; i < 47; i++) {
      wasm.step_lidar(32);
      renderer.render(u, true, true);
    }
  }

  const audio = new LidarAudioEngine();
  let currentPalette = 0;
  let overdriveOn = false;
  let lastPingCount = wasm.get_ping_events() >>> 0;

  function syncUi(uiMode, palId, isOverdrive) {
    currentPalette = palId % 4;
    overdriveOn = isOverdrive;
    modeButtons.forEach((btn, idx) => {
      if (!btn) return;
      btn.classList.toggle("is-active", idx === uiMode);
    });
    if (palBtn) {
      palBtn.innerHTML = `<span class="pip"></span>PALETTE: ${PALETTE_NAMES[currentPalette]}`;
      palBtn.classList.toggle("is-active", currentPalette !== 0);
    }
    if (overdriveBtn) {
      overdriveBtn.classList.toggle("is-armed", isOverdrive);
      overdriveBtn.setAttribute("aria-pressed", isOverdrive ? "true" : "false");
    }
    brandPip?.classList.toggle("is-breach", isOverdrive);
    visorTitle?.classList.toggle("is-breach", isOverdrive);
    if (visorTitle) {
      visorTitle.textContent = isOverdrive ? "BREACH // 905NM" : "LIDAR-905 // S-04";
    }
  }

  function selectMode(modeId) {
    audio.triggerKeycap(0.95 + modeId * 0.06);
    requestTick();
    if (modeId === 3) {
      wasm.trigger_clear();
      syncUi(0, currentPalette, overdriveOn);
      return;
    }
    wasm.set_mode(modeId);
    const u = new Float32Array(wasm.memory.buffer, uniformsPtr, UNIFORM_FLOATS);
    syncUi(Math.round(u[40]), Math.round(u[11]), u[39] > 0.5);
  }

  function cyclePalette() {
    const nextPal = (currentPalette + 1) % 4;
    wasm.set_palette(nextPal);
    requestTick();
    audio.triggerKeycap(1.12);
    const u = new Float32Array(wasm.memory.buffer, uniformsPtr, UNIFORM_FLOATS);
    syncUi(Math.round(u[40]), Math.round(u[11]), u[39] > 0.5);
  }

  function toggleOverdrive() {
    const armed = (wasm.toggle_overdrive() >>> 0) === 1;
    requestTick();
    audio.triggerKeycap(armed ? 0.72 : 1.05);
    const u = new Float32Array(wasm.memory.buffer, uniformsPtr, UNIFORM_FLOATS);
    syncUi(Math.round(u[40]), Math.round(u[11]), armed);
  }

  modeButtons.forEach((btn, idx) => {
    btn?.addEventListener("click", () => selectMode(idx));
  });
  palBtn?.addEventListener("click", cyclePalette);
  overdriveBtn?.addEventListener("click", toggleOverdrive);

  audioBtn?.addEventListener("click", async () => {
    const on = await audio.setEnabled(!audio.enabled);
    audioBtn.classList.toggle("is-active", on);
    audioBtn.innerHTML = `<span class="pip"></span>${on ? "AUDIO ON" : "AUDIO OFF"}`;
    if (on) audio.triggerKeycap(1.15);
  });

  // Pointer drag-orbit across the 3D subterranean chamber
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  canvas.addEventListener("pointerdown", (ev) => {
    dragging = true;
    lastX = ev.clientX;
    lastY = ev.clientY;
    canvas.classList.add("is-dragging");
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (!dragging) return;
    const dx = ev.clientX - lastX;
    const dy = ev.clientY - lastY;
    lastX = ev.clientX;
    lastY = ev.clientY;
    wasm.orbit_camera(dx * 0.0045, -dy * 0.0038);
  });
  const endDrag = () => {
    dragging = false;
    canvas.classList.remove("is-dragging");
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  // Keyboard WASD walk + hotkeys [1-4], [P], [G], [M]
  const keys = new Set();
  window.addEventListener("keydown", (ev) => {
    const k = ev.key.toLowerCase();
    keys.add(k);
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) requestTick();
    if (k === "1") selectMode(0);
    else if (k === "2") selectMode(1);
    else if (k === "3") selectMode(2);
    else if (k === "4") selectMode(3);
    else if (k === "p") cyclePalette();
    else if (k === "g") toggleOverdrive();
    else if (k === "m") audioBtn?.click();
  });
  window.addEventListener("keyup", (ev) => keys.delete(ev.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());

  syncUi(0, 0, false);

  // Live inspection hook for automated verification
  window.__BLOOD_LIDAR__ = {
    wasmKB: Number(wasmKB),
    backend: renderer.backendName,
    selectMode,
    cyclePalette,
    toggleOverdrive,
    orbit: (dyaw, dpitch) => wasm.orbit_camera(dyaw, dpitch),
    walk: (fwd, strafe) => wasm.move_camera(fwd, strafe),
    getStats: () => ({
      activePoints: wasm.get_active_points() >>> 0,
      pingEvents: wasm.get_ping_events() >>> 0,
      anomalyDist: Number(wasm.get_anomaly_dist().toFixed(2)),
      anomalyBearing: Number(wasm.get_anomaly_bearing().toFixed(1)),
      overdrive: overdriveOn,
      palette: PALETTE_NAMES[currentPalette],
    }),
  };

  let lastTs = performance.now();
  let fpsAccum = 0;
  let fpsFrames = 0;
  let fps = 60;
  let uiTick = 0;

  function frame(now, paused, advance) {
    const dtMs = paused ? (advance ? 1000 / 60 : 0) : Math.min(Math.max(now - lastTs, 1.0), 40.0);
    lastTs = now;

    // Continuous WASD walk inside the subterranean pillar hall
    const walkSpeed = 3.4 * (dtMs * 0.001);
    let fwd = 0;
    let strafe = 0;
    if (keys.has("w") || keys.has("arrowup")) fwd += walkSpeed;
    if (keys.has("s") || keys.has("arrowdown")) fwd -= walkSpeed;
    if (keys.has("d") || keys.has("arrowright")) strafe += walkSpeed;
    if (keys.has("a") || keys.has("arrowleft")) strafe -= walkSpeed;
    if (fwd !== 0 || strafe !== 0) {
      wasm.move_camera(fwd, strafe);
    }

    // 1. Step pure Blood WASM 3D LIDAR engine
    if (advance) wasm.step_lidar(dtMs);

    // 2. Zero-copy Float32Array view directly over Blood WASM linear memory
    const u = new Float32Array(wasm.memory.buffer, uniformsPtr, UNIFORM_FLOATS);

    // 3. Trigger WebAudio sonar pings & continuous laser hum / proximity heartbeat
    const pingCount = Math.round(u[38]);
    if (pingCount !== lastPingCount) {
      lastPingCount = pingCount;
      audio.triggerSonarPing(u[35], u[39] > 0.5);
    }
    audio.updateContinuous(u[41], u[42], u[35], u[39] > 0.5, u[44]);

    // 4. Dispatch WebGPU dual-pass compute + HDR splat + ACES resolve
    renderer.render(u, advance);

    // 5. Update FPS & HUD telemetry readouts
    if (!paused) {
      fpsAccum += dtMs;
      fpsFrames++;
    }
    if (fpsAccum >= 400) {
      fps = Math.round((fpsFrames * 1000) / fpsAccum);
      fpsAccum = 0;
      fpsFrames = 0;
    }

    uiTick = (uiTick + 1) % 6;
    if (paused || uiTick === 0) {
      const pts = Math.round(u[37]);
      const dist = u[32];
      const brg = Math.round(u[33]) % 360;
      const brgStr = String(brg).padStart(3, "0");
      const crit = u[36] > 0.5;
      const over = u[39] > 0.5;
      const statusWord = over || crit ? "BREACH" : dist < 9.5 ? "CONTACT" : "SCANNING";

      if (badgeEl) {
        badgeEl.textContent = `BLOOD WASM (${wasmKB} KB) · ${renderer.backendName} · ${paused ? "PAUSED" : fps + " FPS"}`;
      }
      if (opticalEl) {
        opticalEl.textContent = `OPTICAL: 0.00 LUX // LIDAR: ${statusWord}`;
        opticalEl.classList.toggle("is-breach", over || crit);
        opticalEl.classList.toggle("is-contact", !over && !crit && dist < 9.5);
      }
      if (hud1) {
        hud1.textContent = `LAMBDA 905 NM · ${String(pts).padStart(5, "0")} / 65536 PTS`;
      }
      if (hud2) {
        hud2.textContent = `CAM X ${fmtSigned(u[4])} Y ${fmtSigned(u[5])} Z ${fmtSigned(u[6])} · FOV 64 DEG`;
      }
      if (hud3) {
        hud3.textContent = `ANOMALY ${statusWord} · ${dist.toFixed(1)}M · BRG ${brgStr}°`;
      }
      if (bayPos) {
        bayPos.textContent = `X ${fmtSigned(u[4])} Y ${fmtSigned(u[5])} Z ${fmtSigned(u[6])} · ${pts} PTS`;
      }
      if (bayAnom) {
        bayAnom.textContent = `DIST ${dist.toFixed(1)} M · BRG ${brgStr} DEG · ${statusWord}`;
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
