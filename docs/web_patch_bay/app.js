const STAGE_W = 1280;
const STAGE_H = 580;
const MAX_JACKS = 24;
const JACK_SLOTS = 32;
const MAX_CABLES = 8;
const NODES_PER_CABLE = 16;
const TOTAL_NODES = MAX_CABLES * NODES_PER_CABLE;
const SCOPE_SAMPLES = 128;

const JACK_LABELS = [
  "OSC-A", "OSC-B", "LFO-1", "LFO-2", "NOISE", "ANOM-93",
  "FLT-IN", "FLT-OUT", "RM-CAR", "RM-OUT",
  "MOD-IN", "MOD-OUT", "DLY-IN", "DLY-OUT",
  "AMP-IN", "AMP-OUT", "BUS-A", "BUS-B",
  "SPKR-L", "SPKR-R", "LOCK-1", "LOCK-2", "SCOPE", "EXCH-93",
];

const CABLE_COLORS_2D = [
  { base: "#1d2027", hi: "#424856", pulse: "#ffa438" }, // BakeliteBlack
  { base: "#6c161b", hi: "#b8362c", pulse: "#ff9b30" }, // OxbloodCloth
  { base: "#9a4f22", hi: "#f09b52", pulse: "#ffba42" }, // CopperBraid
  { base: "#14596f", hi: "#38c8e8", pulse: "#42f5ff" }, // CryoCyan
  { base: "#9e560b", hi: "#f2a428", pulse: "#ffd14a" }, // HazardAmber
];

const ACCENT_HEX = ["#ff9e29", "#2ef08a", "#3de0ff", "#ff3329"];

const INDUSTRIAL_LEADS = ["#c5cbcb", "#ff8176", "#ff713d", "#9ccbdb", "#f6cb73"];
const STATUS_INKS = ["#ff713d", "#9bd8b2", "#9ccbdb", "#ff8176"];

function matrixLabels(ctx, jacks, tel) {
  const { ink, muted, secondary, signal, fault } = StudioUI.palette;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = ink;
  ctx.font = '600 23px "IBM Plex Sans Condensed", sans-serif';
  ctx.fillText("PATCH MATRIX", 34, 40);
  ctx.font = '400 11px "JetBrains Mono", monospace';
  ctx.fillStyle = muted;
  ctx.fillText("MERIDIAN    /    24 TRS JACKS", 34, 70);
  function reading(x, title, val, color = ink) {
    ctx.fillStyle = muted;
    ctx.font = '400 11px "JetBrains Mono", monospace';
    ctx.fillText(title, x, 33);
    ctx.fillStyle = color;
    ctx.font = '600 24px "IBM Plex Sans Condensed", sans-serif';
    ctx.fillText(val, x, 66);
  }
  reading(328, "ROUTES", tel.activeRoutes + " / " + MAX_CABLES);
  reading(494, "CARRIER", tel.carrierHz.toFixed(1) + " HZ");
  reading(664, "BUS OUTPUT", Math.round(Math.min(tel.busLevel, 1) * 100) + "%", tel.overloadArmed ? fault : ink);
  ctx.fillStyle = ink;
  ctx.font = '600 15px "IBM Plex Sans Condensed", sans-serif';
  ctx.fillText("01   /   SIGNAL GENERATORS", 36, 136);
  ctx.fillText("02   /   MODULATION MATRIX", 366, 136);
  ctx.fillText("03   /   CONTAINMENT BUS", 960, 136);
  ctx.textAlign = "center";
  ctx.font = '400 12px "JetBrains Mono", monospace';
  for (let i = 0; i < MAX_JACKS; i++) {
    const x = jacks[i * 8], y = jacks[i * 8 + 1] - 34;
    ctx.fillStyle = "rgba(14,16,18,.85)";
    ctx.fillRect(x - 29, y - 8, 58, 16);
    ctx.fillStyle = tel.hoveredJack === i ? signal : jacks[i * 8 + 7] ? ink : secondary;
    ctx.fillText(JACK_LABELS[i], x, y);
  }
}

function matrixSurface(ctx, jacks, scope, tel) {
  const { bed, face, raised, rule, edge, fault, ok } = StudioUI.palette;
  ctx.fillStyle = bed;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  ctx.fillStyle = face;
  ctx.fillRect(0, 0, STAGE_W, 107);
  ctx.fillStyle = rule;
  ctx.fillRect(0, 107, STAGE_W, 1);
  for (const x of [303, 469, 639]) ctx.fillRect(x, 25, 1, 55);
  for (const [x, width] of [[20, 316], [350, 580], [944, 316]]) {
    ctx.save();
    ctx.beginPath();
    StudioUI.panelPath(ctx, x, 120, width, 446, 9);
    ctx.clip();
    ctx.fillStyle = face;
    ctx.fillRect(x, 120, width, 446);
    ctx.fillStyle = raised;
    ctx.fillRect(x, 120, width, 30);
    ctx.strokeStyle = rule;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.beginPath();
  StudioUI.panelPath(ctx, 860, 18, 396, 72, 9);
  ctx.clip();
  ctx.fillStyle = bed;
  ctx.fill();
  ctx.fillStyle = rule;
  for (let i = 0; i <= 12; i++) ctx.fillRect(860 + 33 * i, 18, 1, 72);
  for (let i = 0; i <= 4; i++) ctx.fillRect(860, 18 + 18 * i, 396, 1);
  ctx.beginPath();
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = tel.overloadArmed ? fault : ok;
  for (let i = 0; i < SCOPE_SAMPLES; i++) {
    ctx.lineTo(860 + i * 396 / (SCOPE_SAMPLES - 1), 54 - scope[i] * 29);
  }
  ctx.stroke();
  ctx.restore();
  for (let i = 0; i < MAX_JACKS; i++) {
    const x = jacks[i * 8], y = jacks[i * 8 + 1];
    ctx.fillStyle = edge;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      ctx.lineTo(x + Math.cos(a) * 17, y + Math.sin(a) * 17);
    }
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fillStyle = bed;
    ctx.fill();
    ctx.strokeStyle = rule;
    ctx.lineWidth = 3;
    ctx.stroke();
    if (i === tel.hoveredJack) {
      ctx.beginPath();
      ctx.arc(x, y, 20, 0, Math.PI * 2);
      ctx.strokeStyle = StudioUI.palette.focus;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    const accent = STATUS_INKS[Math.round(jacks[i * 8 + 6]) % 4];
    ctx.fillStyle = jacks[i * 8 + 7] ? (tel.overloadArmed ? fault : accent) : rule;
    ctx.fillRect(x + 20, y - 18, 5, 5);
  }
}

function buildSilkscreenCanvas(jacksF32, telemetry) {
  const c = document.createElement("canvas");
  c.width = STAGE_W;
  c.height = STAGE_H;
  drawSilkscreen(c.getContext("2d"), jacksF32, telemetry);
  return c;
}

function drawSilkscreen(ctx, jacksF32, tel) {
  if (tel.industrial) return matrixLabels(ctx, jacksF32, tel);
  const ov = tel.overloadArmed || tel.overloadLevel > 0.45;

  // 1. Engraved Meridian Patch Matrix brass plaque
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = '700 28px "Cinzel", "Optima", "Georgia", serif';
  ctx.fillStyle = ov ? "#ffbfa6" : "#e5cb94";
  ctx.fillText("MERIDIAN PATCH MATRIX", 44, 52);

  ctx.fillStyle = ov ? "rgba(255, 110, 84, 0.55)" : "rgba(218, 178, 108, 0.45)";
  ctx.fillRect(44, 70, 424, 1.5);

  ctx.font = '600 10.5px "JetBrains Mono", "SF Mono", ui-monospace, monospace';
  ctx.fillStyle = ov ? "#df8f7d" : "#a8987c";
  ctx.fillText("MODEL 1968 // VERLET CATENARY SWITCHBOARD ENGINE", 44, 86);

  // 2. Center VFD Telemetry Readout (x=492..830, y=20..100)
  ctx.textAlign = "center";
  ctx.font = '700 17px "JetBrains Mono", "SF Mono", ui-monospace, monospace';
  ctx.fillStyle = ov ? "#ff5244" : "#3cf5cc";
  const banner = ov ? "OVERLOAD // ARC SURGE" : "EXCHANGE-093 // LIVE";
  ctx.fillText(banner, 661, 41);

  ctx.textAlign = "left";
  ctx.font = '600 9.5px "JetBrains Mono", "SF Mono", ui-monospace, monospace';
  ctx.fillStyle = ov ? "#b8766c" : "#6ea396";
  ctx.fillText("ROUTES", 508, 70);
  ctx.fillText("CARRIER", 604, 70);
  ctx.fillText("IMPEDANCE", 714, 70);

  ctx.font = '700 12.5px "JetBrains Mono", "SF Mono", ui-monospace, monospace';
  const routesStr = `${String(tel.activeRoutes).padStart(2, "0")}/08`;
  const hzStr = `${tel.carrierHz.toFixed(1)} HZ`;
  const impStr = ov ? "042 OHM // ARC" : "600 OHM";
  ctx.fillStyle = ov ? "#ff6852" : "#3df2a4";
  ctx.fillText(routesStr, 508, 86);
  ctx.fillStyle = ov ? "#ff9b52" : "#f5ae48";
  ctx.fillText(hzStr, 604, 86);
  ctx.fillStyle = ov ? "#ff5244" : "#3be6ba";
  ctx.fillText(impStr, 714, 86);

  // 3. CRT Oscilloscope etched corner caption
  ctx.textAlign = "left";
  ctx.font = '600 9.5px "JetBrains Mono", "SF Mono", ui-monospace, monospace';
  ctx.fillStyle = ov ? "rgba(255, 130, 112, 0.85)" : "rgba(110, 232, 185, 0.85)";
  ctx.fillText("CRT SCOPE // BUS OUT", 858, 32);
  ctx.textAlign = "right";
  ctx.fillStyle = ov ? "rgba(255, 145, 120, 0.78)" : "rgba(135, 224, 195, 0.78)";
  ctx.fillText(tel.fpsLabel || "WEBGPU · 60 HZ", 1246, 32);

  // 4. Three Bay Headers
  ctx.textAlign = "left";
  ctx.font = '700 11px "JetBrains Mono", "SF Mono", ui-monospace, monospace';
  ctx.fillStyle = ov ? "#df9e8e" : "#b8ab92";
  ctx.fillText("01 // SIGNAL GENERATORS", 38, 136);
  ctx.fillText("02 // MODULATION MATRIX", 368, 136);
  ctx.fillText("03 // CONTAINMENT BUS", 962, 136);

  ctx.textAlign = "right";
  ctx.font = '600 10px "JetBrains Mono", "SF Mono", ui-monospace, monospace';
  ctx.fillStyle = ov ? "#b87868" : "#8c816f";
  ctx.fillText("IN -> PROC -> OUT · 24 TRS JACKS", 912, 136);

  // 5. All 24 Jack Engraved Label Plates (cy - 34)
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '700 10.5px "JetBrains Mono", "SF Mono", ui-monospace, monospace';
  for (let i = 0; i < MAX_JACKS; i++) {
    const x = jacksF32[i * 8 + 0];
    const y = jacksF32[i * 8 + 1];
    const role = jacksF32[i * 8 + 2];
    const isOut = role < 0.5 || role > 2.5;
    ctx.fillStyle = isOut ? "#f2d699" : "#d6dce4";
    ctx.fillText(JACK_LABELS[i], x, y - 34);
  }
}

class PatchBayAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.noiseBuf = null;
    this.master = null;
    this.carrierOsc = null;
    this.modOsc = null;
    this.modGain = null;
    this.subOsc = null;
    this.synthGain = null;
    this.synthFilter = null;
    this.noiseGain = null;
    this.humGain = null;
    this.shaper = null;
  }

  makeDriveCurve(amount) {
    const n = 256;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * amount);
    }
    return curve;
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
    comp.ratio.value = 6;
    this.master.connect(comp);
    comp.connect(this.ctx.destination);

    // Pre-generate 1.0s white noise for brass plug spring-leaf snaps & NOISE/ANOM-93 routing
    const sr = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, sr, sr);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // Live modular FM synth voice driven by active Blood WASM patch routes
    this.synthFilter = this.ctx.createBiquadFilter();
    this.synthFilter.type = "lowpass";
    this.synthFilter.frequency.value = 900;
    this.synthFilter.Q.value = 3.2;

    this.shaper = this.ctx.createWaveShaper();
    this.shaper.curve = this.makeDriveCurve(2.2);

    this.synthGain = this.ctx.createGain();
    this.synthGain.gain.value = 0.0;

    this.carrierOsc = this.ctx.createOscillator();
    this.carrierOsc.type = "triangle";
    this.carrierOsc.frequency.value = 248;

    this.subOsc = this.ctx.createOscillator();
    this.subOsc.type = "sine";
    this.subOsc.frequency.value = 124;
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.45;

    this.modOsc = this.ctx.createOscillator();
    this.modOsc.type = "sine";
    this.modOsc.frequency.value = 6.2;

    this.modGain = this.ctx.createGain();
    this.modGain.gain.value = 40;

    this.modOsc.connect(this.modGain);
    this.modGain.connect(this.carrierOsc.frequency);
    this.carrierOsc.connect(this.synthFilter);
    this.subOsc.connect(subGain);
    subGain.connect(this.synthFilter);

    // Filtered noise layer for NOISE / ANOM-93 patches
    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this.noiseBuf;
    nSrc.loop = true;
    const nBp = this.ctx.createBiquadFilter();
    nBp.type = "bandpass";
    nBp.frequency.value = 1250;
    nBp.Q.value = 2.8;
    this.noiseGain = this.ctx.createGain();
    this.noiseGain.gain.value = 0.0;
    nSrc.connect(nBp);
    nBp.connect(this.noiseGain);
    this.noiseGain.connect(this.synthFilter);

    this.synthFilter.connect(this.shaper);
    this.shaper.connect(this.synthGain);
    this.synthGain.connect(this.master);

    // Quiet 60 Hz 1968 switchboard transformer hum bed
    const hum = this.ctx.createOscillator();
    hum.type = "sine";
    hum.frequency.value = 60;
    this.humGain = this.ctx.createGain();
    this.humGain.gain.value = 0.04;
    hum.connect(this.humGain);
    this.humGain.connect(this.master);

    this.carrierOsc.start();
    this.subOsc.start();
    this.modOsc.start();
    nSrc.start();
    hum.start();
    return true;
  }

  async setEnabled(on) {
    if (on) {
      if (!this.ensureContext()) return false;
      if (this.ctx.state === "suspended") await this.ctx.resume();
      this.enabled = true;
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(0.75, t, 0.04);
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

  updateSynth(tel) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const active = tel.activeRoutes > 0 && tel.busLevel > 0.02;
    const ov = tel.overloadLevel;
    // Musical sub-octave carrier scaling so 496 Hz sounds warm & analog
    const baseHz = Math.max(65, Math.min(880, tel.domFreq * 0.5));
    this.carrierOsc.frequency.setTargetAtTime(baseHz, t, 0.05);
    this.subOsc.frequency.setTargetAtTime(baseHz * 0.5, t, 0.05);
    this.modOsc.frequency.setTargetAtTime(4.5 + tel.modDepth * 16.0 + ov * 24.0, t, 0.06);
    this.modGain.gain.setTargetAtTime(active ? (12 + tel.modDepth * 115 + ov * 190) : 0, t, 0.06);
    this.synthFilter.frequency.setTargetAtTime(380 + tel.busLevel * 1250 + ov * 1900, t, 0.06);
    this.synthGain.gain.setTargetAtTime(active ? (0.045 + tel.busLevel * 0.095 + ov * 0.065) : 0.0, t, 0.07);
    this.noiseGain.gain.setTargetAtTime(active ? (tel.noiseLevel * 0.065 + ov * 0.055) : 0.0, t, 0.06);
    this.humGain.gain.setTargetAtTime(0.032 + ov * 0.06, t, 0.08);
  }

  triggerClack(pan, kind) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.value = 0.85;
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-0.9, Math.min(0.9, pan));
      out.connect(p);
      p.connect(this.master);
    } else {
      out.connect(this.master);
    }

    if (kind === 1 || kind === 2) {
      // Metallic 1/4" TRS brass jack CLACK (plug-in = 1, pull-out = 2)
      const isPlug = kind === 1;
      const pitch = isPlug ? (0.94 + Math.random() * 0.12) : (1.14 + Math.random() * 0.14);

      // Bronze faceplate thud
      const thud = this.ctx.createOscillator();
      const thudG = this.ctx.createGain();
      thud.type = "triangle";
      thud.frequency.setValueAtTime((isPlug ? 240 : 320) * pitch, t0);
      thud.frequency.exponentialRampToValueAtTime(88 * pitch, t0 + 0.055);
      thudG.gain.setValueAtTime(isPlug ? 0.55 : 0.30, t0);
      thudG.gain.exponentialRampToValueAtTime(0.001, t0 + 0.075);
      thud.connect(thudG);
      thudG.connect(out);
      thud.start(t0);
      thud.stop(t0 + 0.085);

      // Machined brass sleeve & spring contact leaf metallic ring
      const ring = this.ctx.createOscillator();
      const ringG = this.ctx.createGain();
      ring.type = "sine";
      ring.frequency.setValueAtTime(1680 * pitch, t0);
      ringG.gain.setValueAtTime(0.32, t0);
      ringG.gain.exponentialRampToValueAtTime(0.001, t0 + 0.045);
      ring.connect(ringG);
      ringG.connect(out);
      ring.start(t0);
      ring.stop(t0 + 0.055);

      const ring2 = this.ctx.createOscillator();
      const ring2G = this.ctx.createGain();
      ring2.type = "sine";
      ring2.frequency.setValueAtTime(3420 * pitch, t0);
      ring2G.gain.setValueAtTime(0.22, t0);
      ring2G.gain.exponentialRampToValueAtTime(0.001, t0 + 0.028);
      ring2.connect(ring2G);
      ring2G.connect(out);
      ring2.start(t0);
      ring2.stop(t0 + 0.035);

      // Crisp contact leaf noise snap
      const ns = this.ctx.createBufferSource();
      ns.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = isPlug ? 2600 : 3400;
      bp.Q.value = 1.8;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.45, t0);
      ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.022);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      ns.start(t0);
      ns.stop(t0 + 0.03);
    } else if (kind === 3) {
      // Seismic table shake thump + braided cord slap
      const thump = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thump.type = "sine";
      thump.frequency.setValueAtTime(98, t0);
      thump.frequency.exponentialRampToValueAtTime(36, t0 + 0.18);
      tg.gain.setValueAtTime(0.65, t0);
      tg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      thump.connect(tg);
      tg.connect(out);
      thump.start(t0);
      thump.stop(t0 + 0.24);
    } else if (kind === 4) {
      // Overload HV relay breaker snap + electric arc zap
      const zap = this.ctx.createBufferSource();
      zap.buffer = this.noiseBuf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 1600;
      const zg = this.ctx.createGain();
      zg.gain.setValueAtTime(0.55, t0);
      zg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      zap.connect(hp);
      hp.connect(zg);
      zg.connect(out);
      zap.start(t0);
      zap.stop(t0 + 0.16);
    }
  }
}

class PatchBayWebGpuRenderer {
  constructor(canvas, device, context, pipeline, bindGroup, buffers, labelCanvas, labelTex) {
    this.canvas = canvas;
    this.device = device;
    this.context = context;
    this.pipeline = pipeline;
    this.bindGroup = bindGroup;
    this.buffers = buffers;
    this.labelCanvas = labelCanvas;
    this.labelCtx = labelCanvas.getContext("2d");
    this.labelTex = labelTex;
    this.uniformData = new Float32Array(16);
    this.lastLabelKey = "";
    this.backendName = "WEBGPU";
  }

  static async create(canvas, jacksF32, tel, wgslSource) {
    if (!navigator.gpu) return null;
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    const shaderModule = device.createShaderModule({ code: wgslSource });
    const info = await shaderModule.getCompilationInfo();
    const errs = info.messages.filter((m) => m.type === "error");
    if (errs.length > 0) {
      console.error("WGSL compilation errors:", errs);
      return null;
    }

    const context = canvas.getContext("webgpu");
    if (!context) return null;

    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: "opaque" });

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
      size: 16 * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const jacksBuf = device.createBuffer({
      size: JACK_SLOTS * 8 * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    const cablesBuf = device.createBuffer({
      size: MAX_CABLES * 12 * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    const nodesBuf = device.createBuffer({
      size: TOTAL_NODES * 4 * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    const scopeBuf = device.createBuffer({
      size: SCOPE_SAMPLES * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });

    const labelCanvas = buildSilkscreenCanvas(jacksF32, tel);
    const labelTex = device.createTexture({
      size: [STAGE_W, STAGE_H, 1],
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    device.queue.copyExternalImageToTexture(
      { source: labelCanvas },
      { texture: labelTex },
      [STAGE_W, STAGE_H]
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
        { binding: 1, resource: { buffer: jacksBuf } },
        { binding: 2, resource: { buffer: cablesBuf } },
        { binding: 3, resource: { buffer: nodesBuf } },
        { binding: 4, resource: { buffer: scopeBuf } },
        { binding: 5, resource: labelTex.createView() },
        { binding: 6, resource: sampler },
      ],
    });

    return new PatchBayWebGpuRenderer(
      canvas,
      device,
      context,
      pipeline,
      bindGroup,
      { uniformBuf, jacksBuf, cablesBuf, nodesBuf, scopeBuf },
      labelCanvas,
      labelTex
    );
  }

  render(jacksF32, cablesF32, nodesF32, scopeF32, tel, light) {
    const labelKey = tel.industrial
      ? `I|${tel.activeRoutes}|${tel.carrierHz.toFixed(1)}|${tel.overloadArmed}|${tel.hoveredJack}|${Math.round(tel.busLevel * 100)}|${tel.jackMask}`
      : `${tel.activeRoutes}|${tel.carrierHz.toFixed(1)}|${tel.overloadArmed ? 1 : 0}|${tel.fpsLabel}`;
    if (labelKey !== this.lastLabelKey) {
      this.lastLabelKey = labelKey;
      this.labelCtx.clearRect(0, 0, STAGE_W, STAGE_H);
      drawSilkscreen(this.labelCtx, jacksF32, tel);
      this.device.queue.copyExternalImageToTexture(
        { source: this.labelCanvas },
        { texture: this.labelTex },
        [STAGE_W, STAGE_H]
      );
    }

    const u = this.uniformData;
    u[0] = STAGE_W;
    u[1] = STAGE_H;
    u[2] = tel.timeS;
    u[3] = light.x;
    u[4] = light.y;
    u[5] = 410.0;
    u[6] = 0.72;
    u[7] = MAX_JACKS;
    u[8] = MAX_CABLES;
    u[9] = tel.overloadLevel;
    u[10] = tel.seismicEnergy;
    u[11] = tel.hoveredJack;
    u[12] = tel.busLevel;
    u[13] = tel.dragging ? 1.0 : 0.0;
    u[14] = tel.industrial ? { square: 1, chamfered: 2, rounded: 3 }[StudioUI.edges] : 0;
    u[15] = tel.carrierHz;

    this.device.queue.writeBuffer(this.buffers.uniformBuf, 0, u);
    this.device.queue.writeBuffer(this.buffers.jacksBuf, 0, jacksF32);
    this.device.queue.writeBuffer(this.buffers.cablesBuf, 0, cablesF32);
    this.device.queue.writeBuffer(this.buffers.nodesBuf, 0, nodesF32);
    this.device.queue.writeBuffer(this.buffers.scopeBuf, 0, scopeF32);

    const enc = this.device.createCommandEncoder();
    const pass = enc.beginRenderPass({
      colorAttachments: [
        {
          view: this.context.getCurrentTexture().createView(),
          loadOp: "clear",
          clearValue: { r: 0.05, g: 0.045, b: 0.04, a: 1 },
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

// Cubic through the same 16 Verlet samples as the GPU spline.
function traceCord(ctx, nodes, base, shadow) {
  const coord = (i, axis) => {
    const k = (base + Math.max(0, Math.min(NODES_PER_CABLE - 1, i))) * 4;
    const offset = shadow ? (axis === 1 ? 4 + nodes[k + 2] * 0.28 : 4) : 0;
    return nodes[k + axis] + offset;
  };
  ctx.beginPath();
  ctx.moveTo(coord(0, 0), coord(0, 1));
  for (let i = 0; i < NODES_PER_CABLE - 1; i++) {
    const x = coord(i, 0), y = coord(i, 1);
    const nx = coord(i + 1, 0), ny = coord(i + 1, 1);
    ctx.bezierCurveTo(x + (nx - coord(i - 1, 0)) / 6, y + (ny - coord(i - 1, 1)) / 6,
      nx - (coord(i + 2, 0) - x) / 6, ny - (coord(i + 2, 1) - y) / 6, nx, ny);
  }
}

class PatchBayCanvas2DRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.backendName = "CANVAS2D";
  }

  render(jacksF32, cablesF32, nodesF32, scopeF32, tel, light) {
    const ctx = this.ctx;
    const ov = tel.overloadLevel;

    if (tel.industrial) {
      matrixSurface(ctx, jacksF32, scopeF32, tel);
    } else {
      // 1. Brushed bronze faceplate
      const g = ctx.createRadialGradient(light.x, light.y, 40, STAGE_W * 0.5, STAGE_H * 0.5, 860);
      g.addColorStop(0, ov > 0.45 ? "#4a241f" : "#3a3126");
      g.addColorStop(1, ov > 0.45 ? "#1c0e0d" : "#151310");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);

      // Bays
      const bays = [
        [20, 12, 1240, 96],
        [20, 120, 316, 446],
        [350, 120, 580, 446],
        [944, 120, 316, 446],
      ];
      for (const [bx, by, bw, bh] of bays) {
        ctx.fillStyle = "rgba(18, 16, 15, 0.72)";
        ctx.strokeStyle = ov > 0.45 ? "#8b362b" : "#62533c";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 5);
        ctx.fill();
        ctx.stroke();
      }

      // VFD & CRT scope box
      ctx.fillStyle = ov > 0.45 ? "#1b0807" : "#071713";
      ctx.fillRect(492, 20, 338, 80);
      ctx.fillRect(846, 20, 412, 80);

      // Live CRT trace
      ctx.save();
      ctx.strokeStyle = ov > 0.45 ? "#ff3b2c" : "#2ef5a8";
      ctx.lineWidth = 2.2;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      for (let i = 0; i < SCOPE_SAMPLES; i++) {
        const x = 850 + (i / (SCOPE_SAMPLES - 1)) * 404;
        const y = 60 - scopeF32[i] * 28;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // 24 TRS Jacks
      for (let i = 0; i < MAX_JACKS; i++) {
        const x = jacksF32[i * 8 + 0];
        const y = jacksF32[i * 8 + 1];
        const led = jacksF32[i * 8 + 3];
        const acc = Math.round(jacksF32[i * 8 + 6]) % 4;
        // Label plate
        ctx.fillStyle = "#221d17";
        ctx.fillRect(x - 38, y - 43, 76, 19);
        // Hex nut
        ctx.fillStyle = "#b89048";
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + Math.PI / 6;
          const hx = x + Math.cos(a) * 18;
          const hy = y + Math.sin(a) * 18;
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.fill();
        // Bore
        ctx.fillStyle = "#08090c";
        ctx.beginPath();
        ctx.arc(x, y, 8.5, 0, Math.PI * 2);
        ctx.fill();
        // LED
        ctx.save();
        const lcol = ov > 0.45 ? "#ff3329" : ACCENT_HEX[acc];
        ctx.fillStyle = lcol;
        ctx.globalAlpha = 0.25 + 0.75 * led;
        ctx.shadowColor = lcol;
        ctx.shadowBlur = 10 * led;
        ctx.beginPath();
        ctx.arc(x + 23.5, y - 17.5, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Silkscreen labels
      drawSilkscreen(ctx, jacksF32, tel);
    }

    // Hanging cables (shadows + body + plugs)
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let c = 0; c < MAX_CABLES; c++) {
      if (cablesF32[c * 12 + 0] < 0.5) continue;
      const base = c * NODES_PER_CABLE;
      const st = Math.round(cablesF32[c * 12 + 1]) % 5;
      const pal = CABLE_COLORS_2D[st];
      const lead = INDUSTRIAL_LEADS[st];

      // Drop shadow
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.lineWidth = tel.industrial ? 8 : 12;
      traceCord(ctx, nodesF32, base, true);
      ctx.stroke();

      // Braided cord body
      ctx.strokeStyle = tel.industrial ? lead + "aa" : ov > 0.45 ? "#d93526" : pal.base;
      ctx.lineWidth = tel.industrial ? 7.4 : 10.5;
      traceCord(ctx, nodesF32, base, false);
      ctx.stroke();

      ctx.strokeStyle = tel.industrial ? lead : ov > 0.45 ? "#ffb499" : pal.hi;
      ctx.lineWidth = tel.industrial ? 2.5 : 3.2;
      ctx.stroke();

      // Brass plugs
      for (const idx of [base, base + NODES_PER_CABLE - 1]) {
        const px = nodesF32[idx * 4 + 0];
        const py = nodesF32[idx * 4 + 1];
        ctx.fillStyle = tel.industrial ? "#303539" : "#d9ae58";
        ctx.beginPath();
        ctx.arc(px, py, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = tel.industrial ? lead : pal.hi;
        ctx.beginPath();
        ctx.arc(px, py, 6.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (tel.industrial) matrixLabels(ctx, jacksF32, tel);
  }
}

async function main() {
  await StudioUI.loadFonts();
  const canvas = document.getElementById("patchbay-canvas");
  const finish = document.getElementById("btn-finish");
  let industrial = new URLSearchParams(location.search).get("theme") !== "classic";
  function setFinish(value) {
    industrial = value;
    document.documentElement.dataset.finish = value ? "industrial" : "classic";
    finish.textContent = value ? "Industrial" : "1968";
    finish.title = value ? "Use the 1968 brass switchboard" : "Use the industrial switchboard";
    finish.setAttribute("aria-pressed", String(value));
  }
  setFinish(industrial);
  finish.addEventListener("click", () => setFinish(!industrial));
  const statusBadge = document.getElementById("status-badge");
  const telemetryEl = document.getElementById("telemetry-readout");
  const btnPatchA = document.getElementById("btn-patch-a");
  const btnPatchB = document.getElementById("btn-patch-b");
  const btnUnplug = document.getElementById("btn-unplug");
  const btnShake = document.getElementById("btn-shake");
  const btnOverload = document.getElementById("btn-overload");
  const btnAudio = document.getElementById("btn-audio");
  const sliderHz = document.getElementById("carrier-slider");
  const hzValEl = document.getElementById("carrier-val");

  // 1. Fetch & instantiate zero-import Blood WASM module + WGSL shader in parallel
  const [wasmRes, wgslRes] = await Promise.all([
    fetch("./patch_bay.wasm"),
    fetch("./patchbay.wgsl"),
  ]);
  const [wasmBytes, wgslSource] = await Promise.all([
    wasmRes.arrayBuffer(),
    wgslRes.text(),
  ]);
  const wasmKb = (wasmBytes.byteLength / 1024).toFixed(1);
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const ex = instance.exports;
  ex.init_bay();

  // Zero-copy linear memory views directly into Blood's static BSS slab
  const memBuf = ex.memory.buffer;
  const jacksF32 = new Float32Array(memBuf, ex.get_jacks_ptr(), JACK_SLOTS * 8);
  const cablesF32 = new Float32Array(memBuf, ex.get_cables_ptr(), MAX_CABLES * 12);
  const nodesF32 = new Float32Array(memBuf, ex.get_nodes_ptr(), TOTAL_NODES * 4);
  const scopeF32 = new Float32Array(memBuf, ex.get_scope_ptr(), SCOPE_SAMPLES);
  const evU32 = new Uint32Array(memBuf, ex.get_clack_events(), 32);
  const evF32 = new Float32Array(memBuf, ex.get_clack_events(), 32);

  function readTelemetry(fpsLabel) {
    const rawHov = evU32[3];
    let jackMask = 0;
    for (let i = 0; i < MAX_JACKS; i++) if (jacksF32[i * 8 + 7]) jackMask |= 1 << i;
    return {
      totalClacks: evU32[1],
      industrial, jackMask,
      activeRoutes: evU32[2],
      hoveredJack: rawHov >= MAX_JACKS ? -1 : rawHov,
      dragging: evU32[4] !== 0,
      overloadArmed: evU32[5] !== 0,
      overloadLevel: evF32[6],
      seismicEnergy: evF32[7],
      busLevel: evF32[8],
      carrierHz: evF32[9],
      modDepth: evF32[10],
      noiseLevel: evF32[11],
      domFreq: evF32[12],
      timeS: evF32[13],
      presetId: Math.round(evF32[14]),
      dragCable: evU32[15],
      fpsLabel,
    };
  }

  const audio = new PatchBayAudioEngine();
  let lastClackSeq = evU32[1];

  function drainClacks() {
    const curSeq = evU32[1];
    if (curSeq <= lastClackSeq) return;
    const start = Math.max(lastClackSeq, curSeq - 6);
    for (let s = start; s < curSeq; s++) {
      const slot = s % 6;
      const pan = evF32[16 + slot * 2];
      const kind = Math.round(evF32[16 + slot * 2 + 1]);
      audio.triggerClack(pan, kind);
    }
    lastClackSeq = curSeq;
  }

  // 2. Initialize WebGPU renderer (automatic Canvas2D fallback)
  let renderer = await PatchBayWebGpuRenderer.create(canvas, jacksF32, readTelemetry("WEBGPU · 60 HZ"), wgslSource);
  if (!renderer) {
    renderer = new PatchBayCanvas2DRenderer(canvas);
  }

  // Expose debug handle for automated verification
  window.__patchbay = {
    ex,
    backend: renderer.backendName,
    wasmBytes: wasmBytes.byteLength,
    getTelemetry: () => readTelemetry(""),
  };

  function syncButtons() {
    const tel = readTelemetry("");
    btnPatchA.classList.toggle("is-active", tel.presetId === 0);
    btnPatchB.classList.toggle("is-active", tel.presetId === 1);
    btnUnplug.classList.toggle("is-active", tel.activeRoutes === 0);
    btnOverload.classList.toggle("is-armed", tel.overloadArmed);
    btnOverload.setAttribute("aria-pressed", tel.overloadArmed ? "true" : "false");
    sliderHz.value = String(Math.round(tel.carrierHz));
    hzValEl.textContent = `${tel.carrierHz.toFixed(1)} HZ`;
  }

  let settle = true;
  btnPatchA.addEventListener("click", () => { ex.trigger_preset(0); settle = true; drainClacks(); syncButtons(); });
  btnPatchB.addEventListener("click", () => { ex.trigger_preset(1); settle = true; drainClacks(); syncButtons(); });
  btnUnplug.addEventListener("click", () => { ex.trigger_preset(2); drainClacks(); syncButtons(); });
  btnShake.addEventListener("click", () => { ex.trigger_shake(); drainClacks(); });
  btnOverload.addEventListener("click", () => { ex.toggle_overload(); drainClacks(); syncButtons(); });
  sliderHz.addEventListener("input", () => {
    const hz = Number(sliderHz.value);
    ex.set_carrier_hz(hz);
    hzValEl.textContent = `${hz.toFixed(1)} HZ`;
  });
  btnAudio.addEventListener("click", async () => {
    const on = await audio.setEnabled(!audio.enabled);
    btnAudio.textContent = on ? "Audio on" : "Audio off";
    btnAudio.setAttribute("aria-pressed", String(on));
    btnAudio.classList.toggle("is-active", on);
  });

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key === "1") btnPatchA.click();
    else if (e.key === "2") btnPatchB.click();
    else if (e.key === "3") btnUnplug.click();
    else if (e.key === "4" || (e.key === " " && e.target.tagName !== "BUTTON")) {
      e.preventDefault();
      btnShake.click();
    }
    else if (e.key === "t" || e.key === "T") finish.click();
    else if (e.key === "o" || e.key === "O") btnOverload.click();
    else if (e.key === "m" || e.key === "M") btnAudio.click();
    else if (e.key === "q" || e.key === "Q") {
      const hz = Math.min(1200, evF32[9] + 25);
      ex.set_carrier_hz(hz);
      syncButtons();
      requestTick();
    } else if (e.key === "a" || e.key === "A") {
      const hz = Math.max(110, evF32[9] - 25);
      ex.set_carrier_hz(hz);
      syncButtons();
      requestTick();
    }
  });

  // Interactive mouse & touch drag-and-drop patching + live overhead studio lamp tracking
  const light = { x: 640, y: 185, targetX: 640, targetY: 185 };

  function normPos(e) {
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return [nx, ny];
  }

  const viewport = canvas.parentElement;
  const detail = document.getElementById("btn-detail");
  const position = document.getElementById("board-view");
  const compact = matchMedia("(max-width: 1020px)");
  let panning = null, drag = null, slide = 0;
  function setDetail(enabled) {
    viewport.classList.toggle("detail", enabled);
    position.hidden = !enabled;
    detail.setAttribute("aria-pressed", String(enabled));
    detail.textContent = enabled ? "Fit" : "Detail";
    viewport.scrollLeft = 0;
    if (enabled) updateSpan();
    position.value = "0";
  }
  function updateSpan() {
    position.style.setProperty("--span", (100 * viewport.clientWidth / viewport.scrollWidth) + "%");
  }
  new ResizeObserver(updateSpan).observe(viewport);
  detail.addEventListener("click", () => setDetail(position.hidden));
  compact.addEventListener("change", () => setDetail(false));
  position.addEventListener("input", () => {
    viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) * Number(position.value) / 1000;
  });
  viewport.addEventListener("scroll", () => {
    position.value = String(Math.round(1000 * viewport.scrollLeft / Math.max(1, viewport.scrollWidth - viewport.clientWidth)));
  });

  // Pan the board on empty space. Edge scrolling keeps a cord attached to
  // the finger when the destination jack is outside the magnified viewport.
  function edgeScroll() {
    slide = 0;
    if (!drag || position.hidden) return;
    const box = viewport.getBoundingClientRect();
    const dx = drag.clientX < box.left + 32 ? -1 : drag.clientX > box.right - 32 ? 1 : 0;
    if (!dx) return;
    const before = viewport.scrollLeft;
    viewport.scrollLeft += dx * 7;
    if (viewport.scrollLeft !== before) {
      ex.pointer_move(...normPos(drag));
      requestTick();
      slide = requestAnimationFrame(edgeScroll);
    }
  }

  canvas.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    if (ex.pointer_down(...normPos(e))) {
      drag = e;
      canvas.style.cursor = "grabbing";
      drainClacks();
      syncButtons();
    } else if (!position.hidden) {
      e.preventDefault();
      panning = { x: e.clientX, offset: viewport.scrollLeft };
    }
  });

  canvas.addEventListener("pointermove", e => {
    if (!e.isPrimary) return;
    if (panning) {
      e.preventDefault();
      viewport.scrollLeft = panning.offset + panning.x - e.clientX;
      return;
    }
    if (drag) {
      drag = e;
      if (!slide && !position.hidden) slide = requestAnimationFrame(edgeScroll);
    }
    const [nx, ny] = normPos(e);
    light.targetX = nx * STAGE_W;
    light.targetY = ny * STAGE_H * 0.72 + 40;
    ex.pointer_move(nx, ny);
    const hovering = evU32[3] < MAX_JACKS;
    canvas.style.cursor = drag ? "grabbing" : hovering || panning ? "grab" : "default";
  });

  function finishDrag(e) {
    if (!e.isPrimary) return;
    if (panning) e.preventDefault();
    panning = null;
    if (!drag) return;
    cancelAnimationFrame(slide);
    slide = 0;
    drag = null;
    ex.pointer_up(...normPos(e));
    settle = true;
    canvas.style.cursor = "default";
    drainClacks();
    syncButtons();
  }
  canvas.addEventListener("pointerup", finishDrag);
  canvas.addEventListener("pointercancel", finishDrag);

  syncButtons();

  // 3. 60 FPS Render Loop
  let lastT = performance.now();
  let fpsAccum = 0;
  let fpsFrames = 0;
  let fpsDisplay = 60;
  let lastHudUpdate = 0;

  function frame(now, paused, advance) {
    const dtMs = paused ? (advance ? 1000 / 60 : 0) : Math.min(33.3, Math.max(1.0, now - lastT));
    lastT = now;

    if (settle && paused) {
      // Find the resting cable shape before drawing a changed patch.
      for (let i = 0; i < 50; i++) ex.step_bay(1000 / 60);
    }
    settle = false;
    if (advance) ex.step_bay(dtMs);
    drainClacks();

    const lamp = paused ? (advance ? 1 : 0) : 1 - Math.exp(-dtMs * 0.01);
    light.x += (light.targetX - light.x) * lamp;
    light.y += (light.targetY - light.y) * lamp;

    if (!paused) {
      fpsAccum += dtMs;
      fpsFrames++;
    }
    if (fpsAccum >= 400) {
      fpsDisplay = Math.round((fpsFrames * 1000) / fpsAccum);
      fpsAccum = 0;
      fpsFrames = 0;
    }

    const tel = readTelemetry(`${renderer.backendName} · ${paused ? "PAUSED" : fpsDisplay + " HZ"}`);
    audio.updateSynth(tel);
    renderer.render(jacksF32, cablesF32, nodesF32, scopeF32, tel, light);

    if (paused || now - lastHudUpdate > 140) {
      lastHudUpdate = now;
      statusBadge.textContent = `BLOOD WASM (${wasmKb} KB) · ${renderer.backendName} · ${paused ? "PAUSED" : fpsDisplay + " FPS"}`;
      const modeTxt = tel.overloadArmed ? "OVERLOAD SURGE" : tel.activeRoutes > 0 ? "LIVE ROUTING" : "STANDBY";
      telemetryEl.textContent = `JACKS: 24 · ROUTES: ${String(tel.activeRoutes).padStart(2, "0")}/08 · CARRIER: ${tel.carrierHz.toFixed(1)} HZ · CLACKS: ${tel.totalClacks} · STATUS: ${modeTxt}`;
    }
  }

  const requestTick = StudioUI.simulation(canvas, document.getElementById("btn-play"),
    document.getElementById("btn-step"), frame);
}

main().catch((err) => {
  console.error(err);
  const b = document.getElementById("status-badge");
  if (b) b.textContent = `INIT ERROR: ${err.message}`;
});
