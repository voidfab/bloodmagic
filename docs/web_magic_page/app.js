(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const sctx = stage.getContext("2d", { willReadFrequently: false });

  // Two offscreen buffers at identical layout geometry for zero-shift circular wavefront reveal
  const plainBuf = document.createElement("canvas");
  const litBuf = document.createElement("canvas");
  const postBuf = document.createElement("canvas");
  const pctx = plainBuf.getContext("2d");
  const lctx = litBuf.getContext("2d");
  const postCtx = postBuf.getContext("2d");

  const LOOK_NAMES = ["LIT", "BONE", "HALFTONE", "CRT", "ASCII"];
  const FORM_NAMES = ["GRID", "SPHERE", "NUMERAL", "RING"];
  const PAGE_NAMES = ["PULSE", "SKY", "FLEET", "SIGNAL"];
  const FEED_LOOKS = ["RAW", "MONO", "GRID", "THERM"];
  const CUE_NAMES = ["BOOT", "ARM + SPHERE", "LOOK DIAL", "SKY + LIFT", "HEX 1→7", "FEED SWAP", "SIGNAL + RISE", "LANDING"];
  const ASCII_RAMP = " .:-=+*#%@";

  const p = StudioUI.palette;
  const WORLDS = [
    {
      id: "industrial",
      label: "INDUSTRIAL BENCH",
      brandL: "INDUSTRIAL",
      liveP: "Live", liveL: "LIVE",
      armP: "Arm", armL: "ARM [A]",
      machines: ["beryl", "cinder", "flint", "quartz", "slate"],
      legs: ["ingest", "parse", "route", "render", "present"],
      rings: ["Cycle", "Response", "Paint", "Events", "Heat"],
      targets: ["VESSEL A", "RELAY B", "DRONE C"],
      feeds: ["NORTH", "QUAY", "GATE", "ARRAY", "YARD", "ROOF", "WEST"],
      tabs: [
        { eyebrow: "SYSTEM PULSE", titleL: "BENCH IS STEADY", sub: "4 of 5 nodes answering · last frame 6.2 ms ago" },
        { eyebrow: "EXTERIOR · FIVE DAYS", titleL: "CLEAR RIDGE AHEAD", sub: "light breeze · dry air from the west" },
        { eyebrow: "CLUSTER FLEET", titleL: "FIVE NODES, ONE CLOCK", sub: "router responds in 38 ms on the edge node" },
        { eyebrow: "FRAME SIGNAL", titleL: "EVERY CYCLE MEASURED", sub: "each stage traced against its budget" },
      ],
      plain: {
        paper: p.bed, card: p.face, hair: p.rule, ink: p.ink,
        soft: p.muted, link: p.info, accent: p.info, accent2: p.signal,
        ok: p.ok, sea: "#19282e", land: "#303638", land2: "#505653",
        contour: p.secondary, water: p.info, zone: p.warn, shadow: "rgba(0,0,0,.6)",
      },
      lit: {
        paper: "#090a0b", card: "#171a1c", hair: "#424749", ink: p.ink,
        soft: "#b4bdbc", link: p.focus, accent: p.signal, accent2: p.focus,
        ok: p.ok, sea: "#172126", land: "#2c2823", land2: "#54463b",
        contour: p.focus, water: p.info, zone: p.warn, fringeA: p.signal, fringeB: p.ink,
        violet: p.info, alarm: p.fault, shadow: "rgba(0,0,0,.62)",
      },
    },
    {
      id: "foundry",
      label: "FOUNDRY BAY",
      brandL: "FOUNDRY",
      liveP: "Active", liveL: "ACTIVE",
      armP: "Latch", armL: "LATCH [A]",
      machines: ["anvils", "bellows", "crucible", "derrick", "kiln"],
      legs: ["intake", "smelt", "temper", "stamp", "cool"],
      rings: ["Cycle", "Response", "Paint", "Events", "Heat"],
      targets: ["BARGE", "SKIFF", "TUG"],
      feeds: ["QUAY", "LOCK", "KILN", "GATE", "MOLE", "CRANE", "BERTH"],
      tabs: [
        { eyebrow: "FOUNDRY FLOOR", titleL: "FURNACE IS BALANCED", sub: "4 of 5 bays running · last pour 4.8 s ago" },
        { eyebrow: "HARBOR · FIVE DAYS", titleL: "WARM FRONT ARRIVING", sub: "steady tide · low cloud over the quay" },
        { eyebrow: "HARBOR FLEET", titleL: "FIVE BAYS, ONE LINE", sub: "pressure controller holds within 0.4 kPa" },
        { eyebrow: "THERMAL SIGNAL", titleL: "EVERY DEGREE TRACKED", sub: "sensor legs plotted against tolerance" },
      ],
      plain: {
        paper: "#EFECE4", card: "#FAF8F4", hair: "#CFC9BE", ink: "#231F1B",
        soft: "#574F46", link: "#1E5C63", accent: "#1E5C63", accent2: "#A83814",
        ok: "#22613A", sea: "#DDE6E9", land: "#EDE4D3", land2: "#D4BE9B",
        contour: "#6E4926", water: "#2B617A", zone: "#8A4E00", shadow: "rgba(35,31,27,0.09)",
      },
      lit: {
        paper: "#110E0B", card: "#1A1510", hair: "#312921", ink: "#F7EFE2",
        soft: "#9B8D7D", link: "#4ECDC4", accent: "#4ECDC4", accent2: "#FFB347",
        ok: "#7BE39A", sea: "#0D1C26", land: "#241E17", land2: "#3B3126",
        contour: "#E89872", water: "#4ECDC4", zone: "#FFC04D", fringeA: "#FF5C5C", fringeB: "#4ECDC4",
        violet: "#E89872", alarm: "#FF5C5C", shadow: "rgba(0,0,0,0.58)",
      },
    },
  ];

  // Global indices matching bm_magic_wasm.blood
  const G = {
    INIT: 0, TIME: 1, WORLD: 2, RNG: 3,
    ARM_TARGET: 4, ARM_ACTIVE: 5, ARM_OX: 6, ARM_OY: 7, ARM_PROG: 8, ARM_RADIUS: 9, ARM_REVERSALS: 10,
    PAGE_TARGET: 12, PAGE_POS: 13, PAGE_VEL: 14, PAGE_DRAG: 15,
    LOOK_IDX: 16, DIAL_OPEN: 17, DIAL_POSE: 18, DIAL_NEEDLE: 19,
    LIFT_TARGET: 21, LIFT_MIX: 22, INSPECT_TARGET: 23, INSPECT_MIX: 24,
    PTR_X: 25, PTR_Y: 26, RET_X: 27, RET_Y: 28, RET_LOCK: 29,
    SWARM_FORM: 30, SWARM_DIGIT: 31, SWARM_MORPH: 32,
    AUTOPLAY: 33, CUE_T: 34, CUE_PHASE: 35, FOCUS_IDX: 36,
    HEX_OPEN: 37, FEED_LOOK: 39, HIST_TARGET: 40, HIST_LIFT: 41,
    ROUTE_LEN: 42, SWEEP_ANGLE: 43, FOOT_ANGLE: 44, BEAT: 46, IRIS_BREATH: 47, FEED_MAIN: 48,
  };

  let wasm = null;
  let wasmBytes = 0;
  let importCount = 0;
  let dpr = 1;
  let W = 1280;
  let H = 800;
  let lastTs = 0;
  let fpsAccum = 0;
  let fpsFrames = 0;
  let globals;
  let dragging = false;
  let dragLastX = 0;
  let dragMoved = 0;
  const hitZones = { tabs: [], arm: null, swarm: null, map: null, hex: null, feeds: [], rise: null, dial: null };
  const compact = matchMedia("(max-width: 800px)");
  let layout;

  // Each page draws in its existing design units. Stack the groups at
  // phone widths and apply their transforms before painting any labels.
  function placeCard(ctx, x, y, w, h) {
    const { page, base } = layout;
    ctx.setTransform(base);
    if (compact.matches) {
      const group = (left, top, width, row, start = 14, span = 612) => {
        const zoom = span / width;
        ctx.translate(start - left * zoom, row - top * zoom);
        ctx.scale(zoom, zoom);
      };
      if (x === 32 && y < 392) group(32, 92, 600, 80);
      else if (page < 2 && x === 32) group(32, 392, 600, 1020);
      else if (page < 2 || y === 92) group(656, 92, 752, 386);
      else if (page === 2) {
        if (w === 612) group(x, y, w, y);
        else group(x, y, w, x === 32 ? 978 : 1172);
      } else if (x === 32) group(x, y, w, 634);
      else group(888, 392, 520, 986);
    }
    if (layout.current && document.activeElement === stage) layout.frames.push(screenRect(ctx, x, y, w, h));
  }

  // The pointer and focus bracket must follow the same transforms on
  // both skins, including when swiping a panel past a viewport edge.
  function screenRect(ctx, x, y, w, h) {
    const m = ctx.getTransform();
    return {
      x: (m.a * x + m.e) / dpr, y: (m.d * y + m.f) / dpr,
      w: w * m.a / dpr, h: h * m.d / dpr
    };
  }
  // Reusable small layout helper
  const BW = 1440;
  const BH = 900;

  function resize() {
    const rect = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, Math.round(rect.width));
    H = Math.max(1, Math.round(rect.height));
    const pw = Math.round(W * dpr);
    const ph = Math.round(H * dpr);
    if (stage.width !== pw || stage.height !== ph) {
      stage.width = pw;
      stage.height = ph;
      plainBuf.width = pw;
      plainBuf.height = ph;
      litBuf.width = pw;
      litBuf.height = ph;
    }
    const postW = Math.max(180, Math.round(W * 0.25));
    const postH = Math.max(120, Math.round(H * 0.25));
    if (postBuf.width !== postW || postBuf.height !== postH) {
      postBuf.width = postW;
      postBuf.height = postH;
    }
  }

  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    StudioUI.panelPath(ctx, x, y, w, h, r);
  }

  function drawCard(ctx, x, y, w, h, pal, isLit, elev = 0, ptrX = 0.5, ptrY = 0.5, tilt = 0) {
    placeCard(ctx, x, y, w, h);
    const dx = tilt * (ptrX - 0.5) * elev * 22;
    const dy = tilt * (ptrY - 0.5) * elev * 18 - tilt * elev * 14;
    ctx.save();
    ctx.translate(dx, dy);
    if (elev > 0 && tilt > 0.01) {
      ctx.shadowColor = pal.shadow;
      ctx.shadowBlur = 12 + elev * 28 * tilt;
      ctx.shadowOffsetX = -dx * 0.55;
      ctx.shadowOffsetY = 8 + elev * 14 * tilt;
    }
    rrect(ctx, x, y, w, h, 14);
    ctx.fillStyle = pal.card;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = pal.hair;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle top rim sheen on lifted or lit glass slabs
    if (isLit) {
      const g = ctx.createLinearGradient(x, y, x, y + Math.min(h, 48));
      g.addColorStop(0, "rgba(255,255,255,0.035)");
      g.addColorStop(1, "rgba(255,255,255,0.0)");
      rrect(ctx, x + 1, y + 1, w - 2, Math.min(h - 2, 48), 13);
      ctx.fillStyle = g;
      ctx.fill();
    }
    ctx.restore();
    return { x: x + dx, y: y + dy, w, h };
  }

  function hexPoly(ctx, cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawSkinScene(ctx, isLit, snap) {
    const world = WORLDS[snap.world];
    const pal = isLit ? world.lit : world.plain;
    const small = compact.matches;
    const width = small ? 640 : BW, height = small ? 1560 : BH;
    const scale = Math.min(W / width, H / height);
    const ox = (W - width * scale) / 2;
    const oy = (H - height * scale) / 2;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Full bleed backdrop
    ctx.fillStyle = pal.paper;
    ctx.fillRect(0, 0, W, H);

    // Subtle drafting grid on lit skin or dot-matrix grain on plain paper
    if (isLit) {
      const bg = ctx.createRadialGradient(W * 0.5, H * 0.32, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      bg.addColorStop(0, pal.accent2 + "08");
      bg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    // Header chrome (fixed position across both skins -> zero layout shift!)
    ctx.fillStyle = pal.card;
    ctx.fillRect(0, 0, width, 64);
    ctx.strokeStyle = pal.hair;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(width, 64);
    ctx.stroke();

    // Brand and live status
    ctx.fillStyle = pal.ink;
    ctx.beginPath();
    for (const x of [22, 36]) {
      ctx.moveTo(x+10, 20);
      ctx.lineTo(x+21, 20);
      ctx.lineTo(x+11, 44);
      ctx.lineTo(x, 44);
      ctx.closePath();
    }
    ctx.fill();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = "600 21px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText(world.brandL, 72, 32, 102);
    if (!small) {
      ctx.fillStyle = pal.ok;
      ctx.fillRect(216, 29, 6, 6);
      ctx.fillStyle = pal.soft;
      ctx.font = "400 12px JetBrains Mono, monospace";
      ctx.fillText(isLit ? world.liveL : world.liveP, 232, 32);
    }

    const tabWidth = small ? 76 : 94;
    hitZones.tabs = [];
    for (let i = 0; i < 4; i++) {
      const tx = (small ? 183 : 540) + i * tabWidth;
      const selected = Math.abs(snap.pagePos - i) < 0.5;
      ctx.fillStyle = selected ? pal.ink : pal.soft;
      ctx.font = "600 17px IBM Plex Sans Condensed, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(PAGE_NAMES[i], tx+tabWidth/2, 32);
      hitZones.tabs.push(screenRect(ctx, tx, 0, tabWidth, 64));
    }
    ctx.fillStyle = pal.accent2;
    ctx.fillRect((small ? 183 : 540) + snap.pagePos * tabWidth + 8, 61, tabWidth-16, 3);

    const armW = small ? 118 : 172, armH = 36;
    const armX = width - armW - (small ? 14 : 32), armY = 14;
    hitZones.arm = screenRect(ctx, armX, armY, armW, armH);
    rrect(ctx, armX, armY, armW, armH, 7);
    ctx.fillStyle = isLit ? pal.accent2 : pal.ink;
    ctx.fill();
    ctx.fillStyle = pal.paper;
    ctx.font = "600 16px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isLit ? world.armL : world.armP, armX + armW/2, 32);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 65, width, small ? height - 65 : 802);
    ctx.clip();
    const frames = [];
    hitZones.swarm = hitZones.map = hitZones.hex = hitZones.rise = null;
    hitZones.feeds = [];
    for (let p = 0; p < 4; p++) {
      const offset = (p - snap.pagePos) * width;
      if (Math.abs(offset) >= width) continue;
      ctx.save();
      ctx.translate(offset, 0);
      layout = { page: p, base: ctx.getTransform(), current: p === Math.round(snap.pagePos), frames };
      if (p === 0) drawPagePulse(ctx, world, pal, isLit, snap);
      else if (p === 1) drawPageSky(ctx, world, pal, isLit, snap);
      else if (p === 2) drawPageFleet(ctx, world, pal, isLit, snap);
      else drawPageSignal(ctx, world, pal, isLit, snap);
      ctx.restore();
    }
    ctx.restore();

    if (frames.length && stage === document.activeElement) {
      const fb = frames[snap.focusIdx % frames.length];
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = pal.accent2;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(fb.x - 3, fb.y - 3, fb.w + 6, fb.h + 6);
      ctx.restore();
    }
    if (small) { ctx.restore(); return; }

    // Footer chrome
    ctx.fillStyle = pal.card;
    ctx.fillRect(0, 868, BW, 32);
    ctx.strokeStyle = pal.hair;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 868);
    ctx.lineTo(BW, 868);
    ctx.stroke();
    ctx.fillStyle = pal.soft;
    ctx.font = "400 11px JetBrains Mono, monospace";
    ctx.textAlign = "left";
    ctx.fillText("1-4 pages · A arm wavefront · L look dial · T tilt · I inspect · G swarm · O cue play · R reset", 32, 884.5);
    ctx.textAlign = "right";
    const curTab = Math.round(snap.pagePos);
    ctx.fillText(`${PAGE_NAMES[Math.max(0, Math.min(3, curTab))]} · beat ${snap.beat} · ${LOOK_NAMES[snap.lookIdx]} · ${world.label}`, BW - 32, 884.5);

    ctx.restore();
  }

  function drawHero(ctx, world, pal, isLit, snap, tabIdx) {
    const t = world.tabs[tabIdx];
    const tilt = snap.liftMix;
    drawCard(ctx, 32, 92, 600, 196, pal, isLit, 0.7, snap.ptrX, snap.ptrY, tilt);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.accent;
    ctx.font = "400 13px JetBrains Mono, monospace";
    ctx.fillText("// " + t.eyebrow, 58, 126);
    ctx.fillStyle = pal.ink;
    ctx.font = "600 42px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText(t.titleL, 58, 174, 548);
    ctx.fillStyle = pal.soft;
    ctx.font = "500 17px Inter, sans-serif";
    ctx.fillText(t.sub, 58, 212, 548);

    // Status strip
    ctx.fillStyle = isLit ? pal.accent + "10" : pal.hair + "66";
    rrect(ctx, 58, 236, 548, 30, 7);
    ctx.fill();
    ctx.fillStyle = pal.soft;
    ctx.font = "400 13px JetBrains Mono, monospace";
    ctx.fillText(`${isLit ? "LIT" : snap.world ? "PAPER" : "GRAPHITE"}   /   REVERSALS ${snap.reversals}   /   SWARM ${snap.finite} / 2000`, 72, 251.5);
  }

  function drawMagicStrip(ctx, pal, isLit, snap) {
    drawCard(ctx, 32, 304, 600, 72, pal, isLit, 0.4, snap.ptrX, snap.ptrY, snap.liftMix);
    const items = [
      ["WAVE", `${(snap.armProg * 100).toFixed(0)}%`],
      ["LOOK", LOOK_NAMES[snap.lookIdx]],
      ["FORM", FORM_NAMES[snap.swarmForm]],
      ["LIFT", snap.liftMix > 0.5 ? "3-PLANE" : "FLAT"],
      ["INSPECT", snap.inspectMix > 0.5 ? "LOCKED" : "IDLE"],
    ];
    for (let i = 0; i < 5; i++) {
      const ix = 52 + i * 116;
      ctx.textAlign = "left";
      ctx.fillStyle = pal.soft;
      ctx.font = "400 13px JetBrains Mono, monospace";
      ctx.fillText(items[i][0], ix, 329);
      ctx.fillStyle = i === 0 && snap.armActive ? pal.accent2 : pal.ink;
      ctx.font = "400 16px JetBrains Mono, monospace";
      ctx.fillText(items[i][1], ix, 352);
    }
  }

  function drawStatCard(ctx, x, y, w, h, label, value, unit, sub, pal, isLit, snap, color) {
    drawCard(ctx, x, y, w, h, pal, isLit, 0.9, snap.ptrX, snap.ptrY, snap.liftMix);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.font = "600 18px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText(label, x + 22, y + 30);
    ctx.fillStyle = pal.ink;
    ctx.font = "600 44px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText(value, x + 22, y + 76);
    const vw = ctx.measureText(value).width;
    ctx.fillStyle = pal.soft;
    ctx.font = "400 16px JetBrains Mono, monospace";
    ctx.fillText(unit, x + 28 + vw, y + 84);
    ctx.fillStyle = color || pal.soft;
    ctx.font = "400 13px JetBrains Mono, monospace";
    ctx.fillText(sub, x + 22, y + 110);
  }

  function drawPagePulse(ctx, world, pal, isLit, snap) {
    drawHero(ctx, world, pal, isLit, snap, 0);
    drawMagicStrip(ctx, pal, isLit, snap);

    drawStatCard(ctx, 656, 92, 240, 136, "EVENTS / MIN", Math.round(snap.eventsMin).toString(), "/m", "live reading band", pal, isLit, snap, pal.accent);
    drawStatCard(ctx, 912, 92, 240, 136, "FIRST AUDIO", Math.round(snap.firstAudio).toString(), "ms", "budget <= 260 ms", pal, isLit, snap, pal.accent2);
    drawStatCard(ctx, 1168, 92, 240, 136, "UPTIME", snap.uptime.toFixed(2), "%", "zero drops · 60 Hz", pal, isLit, snap, pal.ok);

    // Live ReadingBand sparkline (72 WASM samples)
    drawCard(ctx, 656, 244, 752, 232, pal, isLit, 0.5, snap.ptrX, snap.ptrY, snap.liftMix);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.font = "600 18px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText("READING BAND · 72 SAMPLES", 680, 274);
    ctx.textAlign = "right";
    ctx.fillStyle = pal.accent;
    ctx.fillText(`FRAME ${snap.frameMs.toFixed(1)} ms`, 1384, 274);

    const sx0 = 682, sy0 = 300, sw = 700, sh = 148;
    // Grid rules
    ctx.strokeStyle = pal.hair;
    ctx.lineWidth = 1;
    for (let g = 0; g <= 3; g++) {
      const gy = sy0 + (sh / 3) * g;
      ctx.beginPath();
      ctx.moveTo(sx0, gy);
      ctx.lineTo(sx0 + sw, gy);
      ctx.stroke();
    }
    ctx.beginPath();
    for (let i = 0; i < 72; i++) {
      const v = snap.spark[i];
      const px = sx0 + (i / 71) * sw;
      const py = sy0 + sh - v * sh;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = isLit ? 2.4 : 2;
    ctx.stroke();

    ctx.lineTo(sx0 + sw, sy0 + sh);
    ctx.lineTo(sx0, sy0 + sh);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, sy0, 0, sy0 + sh);
    fill.addColorStop(0, pal.accent + (isLit ? "55" : "28"));
    fill.addColorStop(1, pal.accent + "00");
    ctx.fillStyle = fill;
    ctx.fill();

    // WireRoute pulses panel
    drawCard(ctx, 32, 392, 600, 204, pal, isLit, 0.4, snap.ptrX, snap.ptrY, snap.liftMix);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.font = "600 17px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText("WIRE ROUTE · SIGNAL BUSES & LIVE PULSES", 56, 422);

    const busY = [466, 512, 558];
    const busCol = [pal.ok, pal.accent2, pal.accent];
    for (let b = 0; b < 3; b++) {
      ctx.strokeStyle = pal.hair;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, busY[b]);
      ctx.bezierCurveTo(220, busY[b] - 24 + b * 16, 400, busY[b] + 24 - b * 16, 598, busY[b]);
      ctx.stroke();
      ctx.fillStyle = pal.soft;
      ctx.font = "400 13px JetBrains Mono, monospace";
      ctx.fillText(world.legs[b].toUpperCase(), 64, busY[b] - 12);
    }
    for (let i = 0; i < 8; i++) {
      const p = snap.wires[i * 4];
      const lane = Math.floor(snap.wires[i * 4 + 2]) % 3;
      const y0 = busY[lane];
      const cy1 = y0 - 24 + lane * 16;
      const cy2 = y0 + 24 - lane * 16;
      const u = 1 - p;
      const bx = u*u*u*64 + 3*u*u*p*220 + 3*u*p*p*400 + p*p*p*598;
      const by = u*u*u*y0 + 3*u*u*p*cy1 + 3*u*p*p*cy2 + p*p*p*y0;
      ctx.fillStyle = busCol[lane];
      ctx.beginPath();
      ctx.arc(bx, by, isLit ? 5.2 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (isLit) {
        ctx.fillStyle = busCol[lane] + "44";
        ctx.beginPath();
        ctx.arc(bx, by, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5-ring RingInstrument + woven breathing Iris
    drawCard(ctx, 656, 492, 752, 360, pal, isLit, 0.8, snap.ptrX, snap.ptrY, snap.liftMix);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.font = "600 18px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText("RING INSTRUMENT · 5-AXIS + WOVEN IRIS", 680, 522);

    const cx = 920, cy = 676;
    const ringColors = [pal.accent, pal.ok, pal.accent2, isLit ? pal.violet : pal.ink, pal.soft];
    for (let r = 0; r < 5; r++) {
      const val = snap.rings[r * 4];
      const rad = 128 - r * 17;
      ctx.strokeStyle = pal.hair;
      ctx.lineWidth = 9;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, rad, -Math.PI * 0.78, Math.PI * 0.78);
      ctx.stroke();

      const endA = -Math.PI * 0.78 + Math.PI * 1.56 * val;
      ctx.strokeStyle = ringColors[r];
      ctx.lineWidth = isLit ? 9 : 8;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, -Math.PI * 0.78, endA);
      ctx.stroke();
    }

    // Woven breathing Iris aperture inside center of rings
    const breath = snap.irisBreath;
    const irisR = 36 + breath * 10;
    const blades = 12;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(snap.time * 0.25);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = isLit ? 1.5 : 1.1;
    ctx.globalAlpha = isLit ? 0.85 : 0.55;
    for (let b = 0; b < blades; b++) {
      const a = (b / blades) * Math.PI * 2;
      const a2 = a + 0.95 + breath * 0.35;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * irisR, Math.sin(a) * irisR);
      ctx.lineTo(Math.cos(a2) * (irisR * 0.55), Math.sin(a2) * (irisR * 0.55));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(0, 0, 5 + breath * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Ring legend on right side
    for (let r = 0; r < 5; r++) {
      const ly = 576 + r * 44;
      const val = snap.rings[r * 4];
      ctx.fillStyle = ringColors[r];
      rrect(ctx, 1106, ly - 5, 10, 10, 3);
      ctx.fill();
      ctx.textAlign = "left";
      ctx.fillStyle = pal.soft;
      ctx.font = "400 17px JetBrains Mono, monospace";
      ctx.fillText(world.rings[r].toUpperCase(), 1126, ly + 0.5);
      ctx.textAlign = "right";
      ctx.fillStyle = pal.ink;
      ctx.font = "400 17px JetBrains Mono, monospace";
      ctx.fillText(`${Math.round(val * 100)}%`, 1372, ly + 0.5);
    }

    // 2,000-dot Lossless Swarm panel
    drawCard(ctx, 32, 612, 600, 240, pal, isLit, 0.7, snap.ptrX, snap.ptrY, snap.liftMix);
    if (layout.current) hitZones.swarm = screenRect(ctx, 32, 612, 600, 240);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.font = "600 17px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText(`SWARM · 2,000 DOTS · ${FORM_NAMES[snap.swarmForm]} (CLICK TO MORPH)`, 56, 640);

    const swX = 56, swY = 654, swW = 552, swH = 182;
    const baseCol = isLit ? pal.accent : pal.ink;
    const altCol = isLit ? pal.accent2 : pal.accent;
    for (let i = 0; i < 2000; i++) {
      const px = swX + snap.swarmX[i] * swW;
      const py = swY + snap.swarmY[i] * swH;
      const pz = snap.swarmZ[i];
      const d = 1.15 + Math.max(0, pz + 0.6) * 0.95;
      ctx.globalAlpha = isLit ? (0.42 + Math.max(0, pz + 0.6) * 0.36) : 0.68;
      ctx.fillStyle = (i & 7) === 0 ? altCol : baseCol;
      ctx.fillRect(px - d * 0.5, py - d * 0.5, d, d);
    }
    ctx.globalAlpha = 1;
  }

  function drawPageSky(ctx, world, pal, isLit, snap) {
    drawHero(ctx, world, pal, isLit, snap, 1);
    drawMagicStrip(ctx, pal, isLit, snap);

    drawStatCard(ctx, 656, 92, 368, 136, "WIND", snap.wind.toFixed(1), "kt", "west-southwest steady", pal, isLit, snap, pal.accent);
    drawStatCard(ctx, 1040, 92, 368, 136, "RAIN", snap.rain.toFixed(1), "mm/h", "barometer rising", pal, isLit, snap, pal.accent2);

    // 5-day cards with LayerTilt 3-depth perspective & GlassSlab opal sheen
    const days = ["MON", "TUE", "WED", "THU", "FRI"];
    const tops = [19, 21, 18, 22, 20];
    const lows = [11, 12, 10, 13, 12];
    const sheenPos = (snap.time * 0.45) % 1.4 - 0.2;
    for (let d = 0; d < 5; d++) {
      const elev = 0.25 + d * 0.22;
      const box = drawCard(ctx, 656 + d * 152, 244, 144, 300, pal, isLit, elev, snap.ptrX, snap.ptrY, snap.liftMix);
      // GlassSlab opal sheen strip
      if (snap.liftMix > 0.08 || isLit) {
        ctx.save();
        rrect(ctx, box.x, box.y, box.w, box.h, 14);
        ctx.clip();
        const og = ctx.createLinearGradient(
          box.x + (sheenPos - 0.25) * box.w, box.y,
          box.x + (sheenPos + 0.25) * box.w, box.y + box.h
        );
        const alpha = 0.08 + snap.liftMix * 0.14;
        og.addColorStop(0, "rgba(255,255,255,0)");
        og.addColorStop(0.45, `rgba(223,237,242,${alpha})`);
        og.addColorStop(0.55, `rgba(255,170,114,${alpha})`);
        og.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = og;
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.restore();
      }
      ctx.textAlign = "center";
      ctx.fillStyle = pal.soft;
      ctx.font = "600 19px IBM Plex Sans Condensed, sans-serif";
      ctx.fillText(days[d], box.x + 72, box.y + 32);

      // Vertical bar meter
      const barH = 148 * ((tops[d] - 8) / 16);
      ctx.fillStyle = pal.hair;
      rrect(ctx, box.x + 58, box.y + 70, 28, 152, 8);
      ctx.fill();
      const bg = ctx.createLinearGradient(0, box.y + 222 - barH, 0, box.y + 222);
      bg.addColorStop(0, pal.accent2);
      bg.addColorStop(1, pal.accent);
      ctx.fillStyle = bg;
      rrect(ctx, box.x + 58, box.y + 222 - barH, 28, barH, 8);
      ctx.fill();

      ctx.fillStyle = pal.ink;
      ctx.font = "600 28px IBM Plex Sans Condensed, sans-serif";
      ctx.fillText(`${tops[d]}°`, box.x + 72, box.y + 258);
      ctx.fillStyle = pal.soft;
      ctx.font = "400 16px JetBrains Mono, monospace";
      ctx.fillText(`low ${lows[d]}°`, box.x + 72, box.y + 280);
    }

    // 24x7 Heatmap matrix
    drawCard(ctx, 32, 392, 600, 460, pal, isLit, 0.45, snap.ptrX, snap.ptrY, snap.liftMix);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.font = "600 17px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText("THERMAL CADENCE · 24 × 7 GLASS SLAB", 56, 424);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 24; c++) {
        const v = 0.5 + 0.48 * Math.sin(c * 0.34 + r * 0.9 + snap.time * 0.6) * Math.cos(r * 0.6 + c * 0.14);
        const cx = 56 + c * 23;
        const cy = 456 + r * 52;
        ctx.fillStyle = (isLit ? pal.accent : pal.accent2) +
          Math.round((.10 + v * .86) * 255).toString(16).padStart(2, "0");
        rrect(ctx, cx, cy, 18, 42, 4);
        ctx.fill();
      }
    }

    // 48h curve
    drawCard(ctx, 656, 560, 752, 292, pal, isLit, 0.65, snap.ptrX, snap.ptrY, snap.liftMix);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.font = "600 18px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText("48H TEMPERATURE & OPAL HORIZON", 680, 592);
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const px = 682 + (i / 48) * 700;
      const py = 740 - Math.sin(i * 0.24 + snap.time * 0.5) * 62 - Math.cos(i * 0.11) * 28;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = pal.accent2;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }

  function drawPageFleet(ctx, world, pal, isLit, snap) {
    drawHero(ctx, world, pal, isLit, snap, 2);
    drawMagicStrip(ctx, pal, isLit, snap);

    // HexSplit 1->7 interactive panel
    const hexCard = drawCard(ctx, 656, 92, 752, 284, pal, isLit, 0.7, snap.ptrX, snap.ptrY, snap.liftMix);
    if (layout.current) hitZones.hex = screenRect(ctx, 656, 92, 752, 284);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.font = "600 18px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText(`HEX SPLIT 1→7 · ${snap.hexOpen ? "EXPANDED" : "PACKED"} (CLICK TO TOGGLE)`, 680, 122);
    const hcx = hexCard.x + 250, hcy = hexCard.y + 158;
    const hR = 40;
    for (let i = 6; i >= 0; i--) {
      const dx = snap.hex[i * 4];
      const dy = snap.hex[i * 4 + 1];
      const prog = snap.hex[i * 4 + 2];
      const sc = snap.hex[i * 4 + 3];
      const px = hcx + dx * hR * 1.92;
      const py = hcy + dy * hR * 1.92;
      hexPoly(ctx, px, py, hR * sc);
      ctx.fillStyle = i === 0 ? pal.accent + (isLit ? "44" : "30") : pal.card;
      ctx.fill();
      ctx.strokeStyle = i === 0 || prog > 0.2 ? pal.accent : pal.hair;
      ctx.lineWidth = i === 0 ? 2.2 : 1.4;
      ctx.stroke();
      ctx.fillStyle = pal.ink;
      ctx.font = "600 15px IBM Plex Sans Condensed, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(i === 0 ? "CORE" : `H${i}`, px, py + 1);
    }
    ctx.textAlign = "left";
    ctx.fillStyle = pal.ink;
    ctx.font = "400 18px JetBrains Mono, monospace";
    ctx.fillText(snap.hexOpen ? "7 axial cells online" : "1 core hex seated", 1100, 198);
    ctx.fillStyle = pal.soft;
    ctx.font = "400 16px JetBrains Mono, monospace";
    ctx.fillText("ring-one stagger: 22 ms", 1100, 224);
    ctx.fillText(`A* route waypoints: ${snap.routeLen}`, 1100, 248);

    // 5 host status strips
    for (let h = 0; h < 5; h++) {
      const row = compact.matches;
      const hx = row ? 14 : 32 + h * 278, hy = row ? 634 + h * 68 : 392;
      const load = Math.max(.1, Math.min(.95, .3 + h * .12 + Math.sin(snap.time * 1.1 + h) * .1));
      const temp = (44 + h * 3 + Math.sin(snap.time * .4 + h) * 2).toFixed(1);
      drawCard(ctx, hx, hy, row ? 612 : 262, row ? 56 : 168, pal, isLit, .35, snap.ptrX, snap.ptrY, snap.liftMix);
      ctx.textAlign = "left";
      ctx.fillStyle = pal.ok;
      ctx.fillRect(hx + 20, hy + (row ? 24 : 29), 7, 7);
      ctx.fillStyle = pal.ink;
      ctx.font = "600 19px IBM Plex Sans Condensed, sans-serif";
      ctx.fillText(world.machines[h].toUpperCase(), hx + 38, hy + (row ? 28 : 33), row ? 92 : 202);
      ctx.fillStyle = pal.soft;
      ctx.font = row ? "400 17px JetBrains Mono, monospace" : "400 14px JetBrains Mono, monospace";
      ctx.fillText(`load ${load.toFixed(2)}`, hx + (row ? 148 : 22), hy + (row ? 28 : 70));
      ctx.fillText(`temp ${temp} °C`, hx + (row ? 460 : 22), hy + (row ? 28 : 132));
      const x = hx + (row ? 260 : 22), y = hy + (row ? 23 : 88), w = row ? 172 : 218;
      ctx.fillStyle = pal.hair;
      rrect(ctx, x, y, w, 10, 5);
      ctx.fill();
      ctx.fillStyle = load > .78 ? pal.accent2 : pal.accent;
      rrect(ctx, x, y, w * load, 10, 5);
      ctx.fill();
    }

    // Meridian Island Bathymetry Map (32x20 WASM terrain grid + isolines + zones + A* route + targets + footprint)
    const mx = 32, my = 576, mw = 912, mh = 272;
    drawCard(ctx, mx, my, mw, mh, pal, isLit, 0.3, snap.ptrX, snap.ptrY, snap.liftMix);
    if (layout.current) hitZones.map = screenRect(ctx, mx+12, my+28, mw-24, mh-38);
    const gW = 32, gH = 20;
    const cw = (mw - 24) / gW, ch = (mh - 38) / gH;
    const gx0 = mx + 12, gy0 = my + 28;
    for (let j = 0; j < gH; j++) {
      for (let i = 0; i < gW; i++) {
        const elev = snap.terrain[j * gW + i];
        let col;
        if (elev <= -0.35) col = isLit || !snap.world ? "#061019" : "#C9DCE8";
        else if (elev <= 0.0) col = pal.sea;
        else if (elev <= 0.25) col = pal.land;
        else col = pal.land2;
        ctx.fillStyle = col;
        ctx.fillRect(gx0 + i * cw, gy0 + j * ch, cw + 0.6, ch + 0.6);

        // 20m / 100m isoline contour edges
        const eR = i < gW - 1 ? snap.terrain[j * gW + i + 1] : elev;
        const eD = j < gH - 1 ? snap.terrain[(j + 1) * gW + i] : elev;
        if ((elev <= 0 && eR > 0) || (elev > 0 && eR <= 0) || (elev <= 0.25 && eR > 0.25) || (elev > 0.25 && eR <= 0.25)) {
          ctx.strokeStyle = elev <= 0 || eR <= 0 ? pal.contour : pal.soft;
          ctx.lineWidth = elev <= 0 || eR <= 0 ? 1.5 : 0.9;
          ctx.beginPath();
          ctx.moveTo(gx0 + (i + 1) * cw, gy0 + j * ch);
          ctx.lineTo(gx0 + (i + 1) * cw, gy0 + (j + 1) * ch);
          ctx.stroke();
        }
        if ((elev <= 0 && eD > 0) || (elev > 0 && eD <= 0) || (elev <= 0.25 && eD > 0.25) || (elev > 0.25 && eD <= 0.25)) {
          ctx.strokeStyle = elev <= 0 || eD <= 0 ? pal.contour : pal.soft;
          ctx.lineWidth = elev <= 0 || eD <= 0 ? 1.5 : 0.9;
          ctx.beginPath();
          ctx.moveTo(gx0 + i * cw, gy0 + (j + 1) * ch);
          ctx.lineTo(gx0 + (i + 1) * cw, gy0 + (j + 1) * ch);
          ctx.stroke();
        }
      }
    }

    // Diagonal-hatched restricted zone
    ctx.save();
    rrect(ctx, gx0 + 180, gy0 + 48, 128, 72, 6);
    ctx.clip();
    ctx.strokeStyle = pal.zone + "88";
    ctx.lineWidth = 1.2;
    for (let k = -80; k < 220; k += 10) {
      ctx.beginPath();
      ctx.moveTo(gx0 + 180 + k, gy0 + 48);
      ctx.lineTo(gx0 + 180 + k - 60, gy0 + 120);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = pal.zone;
    ctx.lineWidth = 1.2;
    rrect(ctx, gx0 + 180, gy0 + 48, 128, 72, 6);
    ctx.stroke();

    // Rotating sensor Footprint wedge
    const fpx = gx0 + (mw - 24) * 0.52, fpy = gy0 + (mh - 38) * 0.48;
    ctx.fillStyle = pal.accent + (isLit ? "28" : "20");
    ctx.beginPath();
    ctx.moveTo(fpx, fpy);
    ctx.arc(fpx, fpy, 106, snap.footAngle - 0.34, snap.footAngle + 0.34);
    ctx.closePath();
    ctx.fill();

    // Real WASM A* Route polyline
    if (snap.routeLen > 1) {
      ctx.save();
      ctx.strokeStyle = isLit ? pal.accent : pal.accent2;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      for (let i = 0; i < snap.routeLen; i++) {
        const rx = gx0 + snap.route[i * 2] * (mw - 24);
        const ry = gy0 + snap.route[i * 2 + 1] * (mh - 38);
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Moving vessel Targets
    for (let t = 0; t < 3; t++) {
      const tx = gx0 + snap.targets[t * 8] * (mw - 24);
      const ty = gy0 + snap.targets[t * 8 + 1] * (mh - 38);
      const alert = snap.targets[t * 8 + 6] > 0.5;
      ctx.fillStyle = alert ? pal.accent2 : pal.ok;
      ctx.beginPath();
      ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.ink;
      ctx.font = "400 13px JetBrains Mono, monospace";
      ctx.textAlign = "left";
      ctx.fillText(world.targets[t], tx + 9, ty + 3);
    }

    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.font = "400 16px JetBrains Mono, monospace";
    ctx.fillText("MERIDIAN ISLAND · BATHYMETRY · PLOT ROUTE", mx + 16, my + 18);

    // Swappable 1+6 FeedWall
    const fx = 960, fy = 576, fw = 448, fh = 272;
    drawCard(ctx, fx, fy, fw, fh, pal, isLit, 0.4, snap.ptrX, snap.ptrY, snap.liftMix);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.font = "400 12px JetBrains Mono, monospace";
    ctx.fillText(`FEED WALL 1+6 · ${FEED_LOOKS[snap.feedLook]} · TAP MAIN TO CYCLE`, fx + 14, fy + 18);

    const innerX = fx + 12, innerY = fy + 28, innerW = fw - 24, innerH = fh - 40;
    for (let tile = 0; tile < 7; tile++) {
      const rx = innerX + snap.feedPos[tile * 4] * innerW;
      const ry = innerY + snap.feedPos[tile * 4 + 1] * innerH;
      const rw = snap.feedPos[tile * 4 + 2] * innerW;
      const rh = snap.feedPos[tile * 4 + 3] * innerH;
      const slot = snap.feedOrder.indexOf(tile);
      if (layout.current) {
        hitZones.feeds.push({ slot, ...screenRect(ctx, rx, ry, rw, rh) });
      }
      rrect(ctx, rx, ry, rw, rh, 6);
      if (snap.feedLook === 3) {
        const tg = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
        tg.addColorStop(0, "#240d3a");
        tg.addColorStop(0.5, "#b33939");
        tg.addColorStop(1, "#ffda79");
        ctx.fillStyle = tg;
      } else if (snap.feedLook === 1) {
        ctx.fillStyle = isLit || !snap.world ? "#22262a" : "#d8dadf";
      } else {
        ctx.fillStyle = tile === snap.feedOrder[0] ? pal.accent + "19" : pal.paper;
      }
      ctx.fill();
      ctx.strokeStyle = tile === snap.feedOrder[0] ? pal.accent : pal.hair;
      ctx.lineWidth = tile === snap.feedOrder[0] ? 1.8 : 1;
      ctx.stroke();

      // Draw different cross-sections of the 32 × 20 terrain field. The
      // selected feed retains its sampling window when it changes slots.
      ctx.save();
      ctx.clip();
      const step = rw > 120 || snap.feedLook === 2 ? 1 : 3;
      for (let row = 0; row < 20; row += step) {
        const sample = (row + 3 * tile) % 20;
        ctx.beginPath();
        for (let col = 0; col < 32; col++) {
          const elevation = snap.terrain[sample * 32 + col];
          const x = rx + rw * (.05 + col * .9 / 31);
          const y = ry + rh * (.43 + row * .024 - elevation * .26);
          if (col === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.lineWidth = 1;
        ctx.strokeStyle = snap.feedLook === 3 ? "#ffffff99" : snap.feedLook === 1 ? pal.soft :
          row === 9 ? pal.accent2 : pal.accent + "99";
        ctx.stroke();
      }
      ctx.restore();
      // Animated scan stripe inside feed tile
      const scanY = ry + ((snap.time * (22 + tile * 5)) % Math.max(10, rh));
      ctx.strokeStyle = pal.accent + "44";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rx + 2, scanY);
      ctx.lineTo(rx + rw - 2, scanY);
      ctx.stroke();

      ctx.fillStyle = snap.feedLook === 3 ? "#fff" : pal.ink;
      ctx.font = tile === snap.feedOrder[0] ? "600 15px IBM Plex Sans Condensed, sans-serif" : "600 12px IBM Plex Sans Condensed, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(world.feeds[tile], rx + 7, ry + 14);
    }
  }

  function drawPageSignal(ctx, world, pal, isLit, snap) {
    drawHero(ctx, world, pal, isLit, snap, 3);
    drawMagicStrip(ctx, pal, isLit, snap);

    // Sweep panel top-right
    drawCard(ctx, 656, 92, 752, 284, pal, isLit, 0.5, snap.ptrX, snap.ptrY, snap.liftMix);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.font = "600 18px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText("STAGE BUDGETS · MILLISECOND TRACE", 680, 122);
    const budgets = [220, 380, 260, 300, 16];
    for (let i = 0; i < 5; i++) {
      const ly = 152 + i * 42;
      const used = budgets[i] * (0.58 + 0.25 * Math.sin(snap.time * 0.9 + i * 1.4));
      ctx.fillStyle = pal.ink;
      ctx.font = "600 18px IBM Plex Sans Condensed, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(world.legs[i].toUpperCase(), 680, ly + 10);
      ctx.fillStyle = pal.hair;
      rrect(ctx, 790, ly, 450, 16, 6);
      ctx.fill();
      ctx.fillStyle = i === 4 ? pal.ok : pal.accent;
      rrect(ctx, 790, ly, 450 * Math.min(1, used / budgets[i]), 16, 6);
      ctx.fill();
      ctx.textAlign = "right";
      ctx.fillStyle = pal.soft;
      ctx.fillText(`${used.toFixed(1)} / ${budgets[i]} ms`, 1384, ly + 10, 132);
    }

    // TrackPlot Radar sweep + leader-line callouts
    drawCard(ctx, 32, 392, 840, 460, pal, isLit, 0.4, snap.ptrX, snap.ptrY, snap.liftMix);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.font = "600 18px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText("TRACK PLOT · RADAR SWEEP & LEADER-LINE CALLOUTS", 56, 422);

    const rcx = 452, rcy = 632, rMax = 192;
    for (let k = 1; k <= 4; k++) {
      ctx.strokeStyle = pal.hair;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(rcx, rcy, (rMax / 4) * k, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(rcx - rMax, rcy); ctx.lineTo(rcx + rMax, rcy);
    ctx.moveTo(rcx, rcy - rMax); ctx.lineTo(rcx, rcy + rMax);
    ctx.stroke();

    // Sweep phosphor wedge
    const sa = snap.sweepAngle;
    for (let s = 0; s < 14; s++) {
      const a0 = sa - s * 0.045;
      ctx.fillStyle = pal.accent;
      ctx.globalAlpha = (1 - s / 14) * (isLit ? 0.14 : 0.08);
      ctx.beginPath();
      ctx.moveTo(rcx, rcy);
      ctx.arc(rcx, rcy, rMax, a0 - 0.048, a0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + Math.cos(sa) * rMax, rcy + Math.sin(sa) * rMax);
    ctx.stroke();

    // Blips + leader-line callouts
    const labels = ["TRK-01", "TRK-02", "TRK-03"];
    for (let b = 0; b < 3; b++) {
      const ang = snap.radar[b * 6];
      const rad = snap.radar[b * 6 + 1] * rMax;
      const inten = snap.radar[b * 6 + 3];
      const bx = rcx + Math.cos(ang) * rad;
      const by = rcy + Math.sin(ang) * rad;
      const lx = bx + (bx >= rcx ? 42 : -92);
      const ly = by + (by >= rcy ? 24 : -26);

      ctx.fillStyle = pal.accent2;
      ctx.globalAlpha = 0.28 + inten * 0.72;
      ctx.beginPath();
      ctx.arc(bx, by, 5 + inten * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.strokeStyle = pal.soft;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(lx + (bx >= rcx ? -4 : 56), ly);
      ctx.lineTo(lx + (bx >= rcx ? 52 : 0), ly);
      ctx.stroke();
      ctx.fillStyle = pal.ink;
      ctx.font = "400 14px JetBrains Mono, monospace";
      ctx.textAlign = "left";
      ctx.fillText(`${labels[b]} · ${Math.round(rad * 0.5)}m`, lx, ly - 5);
    }

    // RiseChart 48-min x 6-band lifted ridgeline
    const hBox = drawCard(ctx, 888, 392, 520, 300, pal, isLit, 0.75, snap.ptrX, snap.ptrY, snap.liftMix);
    if (layout.current) hitZones.rise = screenRect(ctx, hBox.x, hBox.y, hBox.w, hBox.h);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.font = "600 15px IBM Plex Sans Condensed, sans-serif";
    ctx.fillText(`RISE CHART · 48-MIN RIDGELINE (${snap.histLift > 0.5 ? "LIFTED" : "FLAT"})`, hBox.x + 20, hBox.y + 28);

    const lift = snap.histLift;
    const bandCols = [pal.accent, pal.ok, pal.accent2, isLit ? pal.violet : pal.soft, pal.accent, pal.ok];
    for (let b = 5; b >= 0; b--) {
      const baseY = hBox.y + 266 - b * (8 + lift * 24);
      const offX = b * lift * 10;
      ctx.beginPath();
      for (let m = 0; m < 48; m++) {
        const v = snap.rise[m * 6 + b];
        const px = hBox.x + 22 + offX + (m / 47) * (472 - lift * 52);
        const py = baseY - v * (48 + lift * 44);
        if (m === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = bandCols[b];
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.lineTo(hBox.x + 22 + offX + (472 - lift * 52), baseY);
      ctx.lineTo(hBox.x + 22 + offX, baseY);
      ctx.closePath();
      ctx.fillStyle = isLit ? pal.card + "dd" : pal.card + "cc";
      ctx.fill();
    }

    drawStatCard(ctx, 888, 708, 520, 144, "PAINT LATENCY", snap.frameMs.toFixed(2), "ms", "120 Hz budget headroom: 2.1×", pal, isLit, snap, pal.ok);
  }

  function drawFanDial(ctx, snap) {
    const open = snap.dialPose;
    if (open <= 0.02) { hitZones.dial = null; return; }
    const cx = W * 0.5;
    const cy = H - 14;
    const r = Math.min(W, H) * (compact.matches ? .41 : .24) * (0.45 + 0.55 * open);
    hitZones.dial = { cx, cy, r };

    const world = WORLDS[snap.world];
    const pal = snap.armProg > 0.5 ? world.lit : world.plain;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.globalAlpha = Math.min(1, open * 1.15);

    // Lower half-disc backdrop (spanning PI -> 0 upward inside viewport)
    ctx.beginPath();
    ctx.arc(cx, cy, r + 14, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = pal.card + "f4";
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    // 5 sectors for LIT / BONE / HALFTONE / CRT / ASCII
    for (let i = 0; i < 5; i++) {
      const a0 = Math.PI + (i * Math.PI) / 5;
      const a1 = a0 + Math.PI / 5;
      const am = (a0 + a1) * 0.5;
      const active = i === snap.lookIdx;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1, false);
      ctx.closePath();
      ctx.fillStyle = active ? pal.accent + "38" : "transparent";
      ctx.fill();
      ctx.strokeStyle = pal.hair;
      ctx.lineWidth = 1;
      ctx.stroke();

      const lx = cx + Math.cos(am) * (r * 0.68);
      const ly = cy + Math.sin(am) * (r * 0.68);
      ctx.fillStyle = active ? pal.accent : pal.ink;
      ctx.font = "400 11px JetBrains Mono, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(LOOK_NAMES[i], lx, ly);
    }

    // Animated spring needle (WASM angle is in PI..0)
    const na = -snap.dialNeedle;
    ctx.strokeStyle = pal.accent2;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(na) * (r * 0.88), cy + Math.sin(na) * (r * 0.88));
    ctx.stroke();

    ctx.fillStyle = pal.accent2;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawInspectReticle(ctx, snap) {
    if (snap.inspectMix <= 0.02) return;
    const x = snap.retX * W;
    const y = snap.retY * H;
    const r = 46 - snap.retLock * 18;
    const world = WORLDS[snap.world];
    const pal = snap.armProg > 0.5 ? world.lit : world.plain;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.globalAlpha = snap.inspectMix;
    ctx.strokeStyle = pal.accent2;
    ctx.lineWidth = 1.8;

    // 7-piece reticle (4 corner arcs + 2 cross ticks + lock dot)
    for (let i = 0; i < 4; i++) {
      const a0 = i * Math.PI * 0.5 + 0.18 + snap.time * (1 - snap.retLock);
      ctx.beginPath();
      ctx.arc(x, y, r, a0, a0 + 0.9);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x - r - 12, y); ctx.lineTo(x - r + 6, y);
    ctx.moveTo(x + r - 6, y); ctx.lineTo(x + r + 12, y);
    ctx.stroke();
    ctx.fillStyle = pal.accent2;
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Callout tag
    const tx = x + (x > W * 0.72 ? -168 : 42);
    const ty = y + (y > H * 0.82 ? -42 : 16);
    rrect(ctx, tx, ty, 146, 40, 6);
    ctx.fillStyle = "rgba(4,5,9,0.88)";
    ctx.fill();
    ctx.strokeStyle = pal.accent2;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#EDF2FF";
    ctx.font = "400 10px JetBrains Mono, monospace";
    ctx.textAlign = "left";
    ctx.fillText(`LOCK ${Math.round(snap.retLock * 100)}% · ${Math.round(snap.ptrX * 1440)},${Math.round(snap.ptrY * 900)}`, tx + 8, ty + 15);
    ctx.fillStyle = pal.accent;
    ctx.fillText(`${PAGE_NAMES[Math.round(snap.pagePos)]} · ${LOOK_NAMES[snap.lookIdx]}`, tx + 8, ty + 30);
    ctx.restore();
  }

  function applyLookPostProcess(lookIdx, isLit) {
    if (lookIdx === 0) return; // LIT native
    const pw = stage.width;
    const ph = stage.height;

    if (lookIdx === 1) {
      // BONE warm architectural etching tone
      sctx.save();
      sctx.globalCompositeOperation = "saturation";
      sctx.fillStyle = "#6b665c";
      sctx.fillRect(0, 0, pw, ph);
      sctx.globalCompositeOperation = "multiply";
      sctx.fillStyle = isLit ? "rgba(218,210,196,0.9)" : "rgba(244,238,224,0.92)";
      sctx.fillRect(0, 0, pw, ph);
      sctx.restore();
    } else if (lookIdx === 2) {
      // HALFTONE dot screen sampled from low-res frame
      const sw = postBuf.width, sh = postBuf.height;
      postCtx.drawImage(stage, 0, 0, sw, sh);
      const img = postCtx.getImageData(0, 0, sw, sh).data;
      const step = Math.max(6, Math.round(9 * dpr));
      sctx.save();
      sctx.fillStyle = isLit ? "#06080d" : "#f4efe6";
      sctx.fillRect(0, 0, pw, ph);
      sctx.fillStyle = isLit ? "#52dbff" : "#1d2026";
      for (let y = 0; y < ph; y += step) {
        const sy = Math.min(sh - 1, Math.floor((y / ph) * sh));
        for (let x = 0; x < pw; x += step) {
          const sx = Math.min(sw - 1, Math.floor((x / pw) * sw));
          const idx = (sy * sw + sx) * 4;
          const lum = (img[idx] * 0.299 + img[idx + 1] * 0.587 + img[idx + 2] * 0.114) / 255;
          const tone = isLit ? lum : 1 - lum;
          const r = tone * step * 0.52;
          if (r > 0.7) {
            sctx.beginPath();
            sctx.arc(x + step * 0.5, y + step * 0.5, r, 0, Math.PI * 2);
            sctx.fill();
          }
        }
      }
      sctx.restore();
    } else if (lookIdx === 3) {
      // CRT phosphor scanlines + vignette + subtle aberration glow
      sctx.save();
      sctx.fillStyle = "rgba(0,0,0,0.28)";
      const gap = Math.max(2, Math.round(3 * dpr));
      for (let y = 0; y < ph; y += gap * 2) {
        sctx.fillRect(0, y, pw, gap);
      }
      const vg = sctx.createRadialGradient(pw * 0.5, ph * 0.5, pw * 0.28, pw * 0.5, ph * 0.5, pw * 0.62);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,0.52)");
      sctx.fillStyle = vg;
      sctx.fillRect(0, 0, pw, ph);
      sctx.restore();
    } else if (lookIdx === 4) {
      // ASCII luminance glyph mosaic
      const sw = postBuf.width, sh = postBuf.height;
      postCtx.drawImage(stage, 0, 0, sw, sh);
      const img = postCtx.getImageData(0, 0, sw, sh).data;
      const cw = Math.max(7, Math.round(9 * dpr));
      const ch = Math.max(10, Math.round(13 * dpr));
      sctx.save();
      sctx.fillStyle = isLit ? "#030709" : "#f2efe9";
      sctx.fillRect(0, 0, pw, ph);
      sctx.font = `700 ${Math.round(ch * 0.92)}px JetBrains Mono, monospace`;
      sctx.textBaseline = "top";
      sctx.fillStyle = isLit ? "#6bff9e" : "#1a1f26";
      for (let y = 0; y < ph; y += ch) {
        const sy = Math.min(sh - 1, Math.floor((y / ph) * sh));
        for (let x = 0; x < pw; x += cw) {
          const sx = Math.min(sw - 1, Math.floor((x / pw) * sw));
          const idx = (sy * sw + sx) * 4;
          const lum = (img[idx] * 0.299 + img[idx + 1] * 0.587 + img[idx + 2] * 0.114) / 255;
          const t = isLit ? lum : 1 - lum;
          const ci = Math.min(ASCII_RAMP.length - 1, Math.max(0, Math.floor(t * ASCII_RAMP.length)));
          const chStr = ASCII_RAMP[ci];
          if (chStr !== " ") sctx.fillText(chStr, x, y);
        }
      }
      sctx.restore();
    }
  }

  function readSnapshot() {
    const f32 = new Float32Array(wasm.memory.buffer);
    const u32 = new Uint32Array(wasm.memory.buffer);
    const gb = wasm.get_globals_ptr() >>> 2;
    const tb = wasm.get_telemetry_ptr() >>> 2;
    return {
      time: f32[gb + G.TIME],
      world: u32[gb + G.WORLD] % 2,
      armTarget: u32[gb + G.ARM_TARGET],
      armActive: u32[gb + G.ARM_ACTIVE],
      armOx: f32[gb + G.ARM_OX],
      armOy: f32[gb + G.ARM_OY],
      armProg: f32[gb + G.ARM_PROG],
      armRadius: f32[gb + G.ARM_RADIUS],
      reversals: u32[gb + G.ARM_REVERSALS],
      pageTarget: u32[gb + G.PAGE_TARGET],
      pagePos: f32[gb + G.PAGE_POS],
      lookIdx: u32[gb + G.LOOK_IDX] % 5,
      dialOpen: u32[gb + G.DIAL_OPEN],
      dialPose: f32[gb + G.DIAL_POSE],
      dialNeedle: f32[gb + G.DIAL_NEEDLE],
      liftTarget: u32[gb + G.LIFT_TARGET],
      liftMix: f32[gb + G.LIFT_MIX],
      inspectTarget: u32[gb + G.INSPECT_TARGET],
      inspectMix: f32[gb + G.INSPECT_MIX],
      ptrX: f32[gb + G.PTR_X],
      ptrY: f32[gb + G.PTR_Y],
      retX: f32[gb + G.RET_X],
      retY: f32[gb + G.RET_Y],
      retLock: f32[gb + G.RET_LOCK],
      swarmForm: u32[gb + G.SWARM_FORM] % 4,
      autoplay: u32[gb + G.AUTOPLAY],
      cueT: f32[gb + G.CUE_T],
      cuePhase: u32[gb + G.CUE_PHASE] % 8,
      focusIdx: u32[gb + G.FOCUS_IDX] % 8,
      hexOpen: u32[gb + G.HEX_OPEN],
      feedLook: u32[gb + G.FEED_LOOK] % 4,
      histLift: f32[gb + G.HIST_LIFT],
      histTarget: u32[gb + G.HIST_TARGET],
      routeLen: u32[gb + G.ROUTE_LEN],
      sweepAngle: f32[gb + G.SWEEP_ANGLE],
      footAngle: f32[gb + G.FOOT_ANGLE],
      beat: u32[gb + G.BEAT],
      irisBreath: f32[gb + G.IRIS_BREATH],
      eventsMin: f32[tb + 0],
      firstAudio: f32[tb + 1],
      uptime: f32[tb + 2],
      wind: f32[tb + 3],
      rain: f32[tb + 4],
      frameMs: f32[tb + 7],
      finite: wasm.get_swarm_finite_count(),
      rings: f32.subarray(wasm.get_rings_ptr() >>> 2, (wasm.get_rings_ptr() >>> 2) + 20),
      spark: f32.subarray(wasm.get_spark_ptr() >>> 2, (wasm.get_spark_ptr() >>> 2) + 72),
      wires: f32.subarray(wasm.get_wires_ptr() >>> 2, (wasm.get_wires_ptr() >>> 2) + 32),
      targets: f32.subarray(wasm.get_targets_ptr() >>> 2, (wasm.get_targets_ptr() >>> 2) + 24),
      hex: f32.subarray(wasm.get_hex_ptr() >>> 2, (wasm.get_hex_ptr() >>> 2) + 28),
      feedOrder: Array.from(u32.subarray(wasm.get_feed_order_ptr() >>> 2, (wasm.get_feed_order_ptr() >>> 2) + 7)),
      feedPos: f32.subarray(wasm.get_feed_pos_ptr() >>> 2, (wasm.get_feed_pos_ptr() >>> 2) + 28),
      radar: f32.subarray(wasm.get_radar_ptr() >>> 2, (wasm.get_radar_ptr() >>> 2) + 18),
      route: f32.subarray(wasm.get_route_ptr() >>> 2, (wasm.get_route_ptr() >>> 2) + 128),
      rise: f32.subarray(wasm.get_rise_ptr() >>> 2, (wasm.get_rise_ptr() >>> 2) + 288),
      terrain: f32.subarray(wasm.get_terrain_ptr() >>> 2, (wasm.get_terrain_ptr() >>> 2) + 640),
      swarmX: f32.subarray(wasm.get_swarm_x_ptr() >>> 2, (wasm.get_swarm_x_ptr() >>> 2) + 2000),
      swarmY: f32.subarray(wasm.get_swarm_y_ptr() >>> 2, (wasm.get_swarm_y_ptr() >>> 2) + 2000),
      swarmZ: f32.subarray(wasm.get_swarm_z_ptr() >>> 2, (wasm.get_swarm_z_ptr() >>> 2) + 2000),
    };
  }

  function press(button, on) {
    if (button.classList.contains("active") !== on) button.classList.toggle("active", on);
    if (button.getAttribute("aria-pressed") !== String(on)) button.setAttribute("aria-pressed", String(on));
  }
  function syncUI(snap) {
    const world = WORLDS[snap.world];
    const root = document.documentElement.dataset;
    if (root.world !== world.id) root.world = world.id;
    const skin = snap.armTarget ? "lit" : "plain";
    if (root.skin !== skin) root.skin = skin;
    press($("btn-arm"), !!snap.armTarget);
    press($("btn-look"), !!snap.lookIdx);
    press($("btn-dial"), !!snap.dialOpen);
    press($("btn-lift"), !!snap.liftTarget);
    press($("btn-inspect"), !!snap.inspectTarget);
    press($("btn-play"), !!snap.autoplay);
    press($("btn-hex"), !!snap.hexOpen);
    press($("btn-rise"), !!snap.histTarget);
    stage.classList.toggle("inspect", !!snap.inspectTarget);
    document.querySelectorAll(".page-btn").forEach(btn => press(btn, Number(btn.dataset.page) === snap.pageTarget));

    // Update the label without replacing its shortcut or disturbing focus.
    function label(id, value) {
      const node = $(id).firstChild;
      if (node.nodeValue !== value) node.nodeValue = value;
    }
    label("btn-look", (compact.matches ? "" : "LOOK ") + LOOK_NAMES[snap.lookIdx] + " ");
    label("btn-form", (compact.matches ? "" : "FORM ") + FORM_NAMES[snap.swarmForm] + " ");
    label("btn-play", snap.autoplay ? "STOP " : "PLAY ");
    label("btn-world", compact.matches ? world.brandL : world.label);
    label("bdg-state", `${snap.armTarget ? "LIT" : snap.world ? "PAPER" : "GRAPHITE"} · ${PAGE_NAMES[snap.pageTarget]} · ${LOOK_NAMES[snap.lookIdx]}`);
    label("cue-label", `CUE ${snap.cueT.toFixed(1).padStart(4, "0")} / 40.0s · ${CUE_NAMES[snap.cuePhase]}`);
    $("cue-fill").style.width = `${(snap.cueT / 40) * 100}%`;
  }

  function renderFrame(snap) {
    const world = WORLDS[snap.world];
    const pw = stage.width;
    const ph = stage.height;

    // 1. Render only needed skins
    if (snap.armProg <= 0.001) {
      drawSkinScene(pctx, false, snap);
      sctx.drawImage(plainBuf, 0, 0);
    } else if (snap.armProg >= 0.999) {
      drawSkinScene(lctx, true, snap);
      sctx.drawImage(litBuf, 0, 0);
    } else {
      drawSkinScene(pctx, false, snap);
      drawSkinScene(lctx, true, snap);
      sctx.drawImage(plainBuf, 0, 0);

      // Circular wavefront clip revealing LIT skin with ZERO layout shift
      const ox = snap.armOx * pw;
      const oy = snap.armOy * ph;
      const rad = snap.armRadius * Math.hypot(pw, ph);
      sctx.save();
      sctx.beginPath();
      sctx.arc(ox, oy, rad, 0, Math.PI * 2);
      sctx.clip();
      sctx.drawImage(litBuf, 0, 0);
      sctx.restore();

      // Luminous chromatic fringe wavefront ring right along the sweep boundary
      sctx.save();
      sctx.beginPath();
      sctx.arc(ox, oy, rad, 0, Math.PI * 2);
      sctx.strokeStyle = world.lit.fringeB;
      sctx.lineWidth = 4.5 * dpr;
      sctx.globalAlpha = 0.85;
      sctx.stroke();

      sctx.beginPath();
      sctx.arc(ox, oy, Math.max(1, rad + 6 * dpr), 0, Math.PI * 2);
      sctx.strokeStyle = world.lit.fringeA;
      sctx.lineWidth = 2.4 * dpr;
      sctx.globalAlpha = 0.55;
      sctx.stroke();

      sctx.beginPath();
      sctx.arc(ox, oy, Math.max(1, rad - 2 * dpr), 0, Math.PI * 2);
      sctx.strokeStyle = "#FFFFFF";
      sctx.lineWidth = 1.6 * dpr;
      sctx.globalAlpha = 0.9;
      sctx.stroke();
      sctx.restore();
    }

    // 2. Real-time LOOK post-processing (LIT / BONE / HALFTONE / CRT / ASCII)
    applyLookPostProcess(snap.lookIdx, snap.armProg > 0.5);

    // 3. Overlays above post-pass for razor-sharp chrome legibility
    drawFanDial(sctx, snap);
    drawInspectReticle(sctx, snap);
  }

  let pending = false, settle = false;
  function requestFrame(finish = false) {
    settle ||= finish;
    if (!pending) {
      pending = true;
      requestAnimationFrame(frame);
    }
  }
  function frame(ts) {
    pending = false;
    const paused = StudioUI.reduced && !globals[G.AUTOPLAY];
    if (paused) {
      lastTs = 0;
      $("bdg-fps").textContent = "Still";
      // Resolve transitions inside WASM before displaying a single still.
      if (settle) {
        for (let i = 0; i < 26; ++i) wasm.step_magic(0.05);
      } else if (dragging || globals[G.INSPECT_TARGET]) {
        wasm.step_magic(0.05);
      }
    } else {
      const dt = lastTs ? Math.min(.05, Math.max(.001, (ts - lastTs) * .001)) : 1/60;
      lastTs = ts;
      fpsAccum += dt;
      fpsFrames++;
      if (fpsAccum >= .45) {
        $("bdg-fps").textContent = Math.round(fpsFrames / fpsAccum) + " fps";
        fpsAccum = 0;
        fpsFrames = 0;
      }
      wasm.step_magic(dt);
    }
    settle = false;
    const snap = readSnapshot();
    renderFrame(snap);
    syncUI(snap);
    if (!paused) requestFrame();
  }

  function hit(box, x, y) {
    return box && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
  }

  function bindEvents() {
    window.addEventListener("resize", () => { resize(); requestFrame(); });
    window.addEventListener("studio-motion", () => {
      if (StudioUI.reduced && globals[G.AUTOPLAY]) wasm.toggle_autoplay();
      requestFrame(true);
    });
    document.addEventListener("click", e => {
      if (e.target.closest("button, #cue-track")) requestFrame(true);
    });
    stage.addEventListener("focus", () => requestFrame());
    stage.addEventListener("blur", () => requestFrame());
    stage.addEventListener("lostpointercapture", () => {
      if (dragging) { wasm.drag_page(0, 0); dragging = false; requestFrame(true); }
    });
    $("btn-dial").addEventListener("click", () => wasm.toggle_dial());
    $("btn-arm").addEventListener("click", () => wasm.trigger_arm(0.88, 0.05));
    document.querySelectorAll(".page-btn").forEach((btn) => {
      btn.addEventListener("click", () => wasm.set_page(Number(btn.dataset.page)));
    });
    $("btn-look").addEventListener("click", () => wasm.cycle_look());
    $("btn-lift").addEventListener("click", () => wasm.toggle_lift());
    $("btn-inspect").addEventListener("click", () => wasm.toggle_inspect());
    $("btn-form").addEventListener("click", () => wasm.cycle_swarm_form());
    $("btn-play").addEventListener("click", () => wasm.toggle_autoplay());
    $("btn-hex").addEventListener("click", () => { wasm.set_page(2); wasm.toggle_hex_split(); });
    $("btn-feed").addEventListener("click", () => { wasm.set_page(2); wasm.swap_feed(1 + (Math.floor(performance.now()) % 6)); });
    $("btn-rise").addEventListener("click", () => { wasm.set_page(3); wasm.toggle_history_lift(); });
    $("btn-world").addEventListener("click", () => wasm.toggle_world());
    $("btn-reset").addEventListener("click", () => wasm.reset_magic());

    $("cue-track").addEventListener("click", (ev) => {
      const r = ev.currentTarget.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
      wasm.seek_cue(frac * 40);
    });
    document.querySelectorAll("[data-cue]").forEach((btn) => {
      btn.addEventListener("click", () => wasm.seek_cue(Number(btn.dataset.cue)));
    });

    stage.addEventListener("pointerdown", (ev) => {
      const r = stage.getBoundingClientRect();
      const x = ev.clientX - r.left;
      const y = ev.clientY - r.top;

      // FanDial click selection
      if (hitZones.dial) {
        const dx = x - hitZones.dial.cx;
        const dy = y - hitZones.dial.cy;
        const dist = Math.hypot(dx, dy);
        if (dy <= 10 && dist <= hitZones.dial.r + 16) {
          let ang = Math.atan2(-dy, dx);
          ang = Math.max(0, Math.min(Math.PI, ang));
          const idx = Math.min(4, Math.max(0, Math.floor(((Math.PI - ang) / Math.PI) * 5)));
          wasm.set_look(idx);
          requestFrame(true);
          return;
        }
      }
      dragging = true;
      dragLastX = x;
      dragMoved = 0;
      stage.setPointerCapture(ev.pointerId);
    });

    stage.addEventListener("pointermove", (ev) => {
      const r = stage.getBoundingClientRect();
      const x = ev.clientX - r.left;
      const y = ev.clientY - r.top;
      wasm.set_pointer(x / r.width, y / r.height);
      if (dragging || globals[G.INSPECT_TARGET]) requestFrame();
      if (dragging) {
        const dx = x - dragLastX;
        dragMoved += Math.abs(dx);
        dragLastX = x;
        if (dragMoved > 8) wasm.drag_page(-dx / (r.width * 0.72), 1);
      }
    });

    stage.addEventListener("pointerup", (ev) => {
      if (!dragging) return;
      dragging = false;
      requestFrame(true);
      const r = stage.getBoundingClientRect();
      const x = ev.clientX - r.left;
      const y = ev.clientY - r.top;
      if (dragMoved > 8) {
        wasm.drag_page(0, 0);
        return;
      }
      // Click actions inside canvas
      const tab = hitZones.tabs.findIndex(box => hit(box, x, y));
      if (tab >= 0) {
        wasm.set_page(tab);
      } else if (hit(hitZones.arm, x, y)) {
        wasm.trigger_arm(x / r.width, y / r.height);
      } else if (hit(hitZones.swarm, x, y)) {
        wasm.cycle_swarm_form();
      } else if (hit(hitZones.hex, x, y)) {
        wasm.toggle_hex_split();
      } else if (hit(hitZones.map, x, y)) {
        const gx = Math.max(0, Math.min(31, Math.floor(((x - hitZones.map.x) / hitZones.map.w) * 32)));
        const gy = Math.max(0, Math.min(19, Math.floor(((y - hitZones.map.y) / hitZones.map.h) * 20)));
        wasm.compute_route(gx, gy);
      } else if (hit(hitZones.rise, x, y)) {
        wasm.toggle_history_lift();
      } else {
        for (const f of hitZones.feeds) {
          if (hit(f, x, y)) {
            if (f.slot === 0) wasm.cycle_feed_look();
            else wasm.swap_feed(f.slot);
            return;
          }
        }
        // A press on the unoccupied stage emits a pulse.
        wasm.fire_wire_pulse();
      }
    });

    window.addEventListener("keydown", (ev) => {
      if (ev.ctrlKey || ev.altKey || ev.metaKey || ev.target.matches("input, select, textarea, [contenteditable]")) return;
      const k = ev.key.toLowerCase();
      if (k === "a") wasm.trigger_arm(0.88, 0.05);
      else if (k === "1") wasm.set_page(0);
      else if (k === "2") wasm.set_page(1);
      else if (k === "3") wasm.set_page(2);
      else if (k === "4") wasm.set_page(3);
      else if (k === "l") wasm.cycle_look();
      else if (k === "t") wasm.toggle_lift();
      else if (k === "i") wasm.toggle_inspect();
      else if (k === "g") wasm.cycle_swarm_form();
      else if (k === "o") wasm.toggle_autoplay();
      else if (k === "r") wasm.reset_magic();
      else if (ev.key === "ArrowRight" && ev.target === stage) { ev.preventDefault(); wasm.step_focus(1); }
      else if (ev.key === "ArrowLeft" && ev.target === stage) { ev.preventDefault(); wasm.step_focus(-1); }
      else if (ev.key === "Escape" && globals[G.DIAL_OPEN]) wasm.toggle_dial();
      else return;
      requestFrame(true);
    });
  }

  async function boot() {
    await StudioUI.loadFonts();
    resize();
    const res = await fetch("magic_page.wasm");
    const buf = await res.arrayBuffer();
    wasmBytes = buf.byteLength;
    const mod = await WebAssembly.compile(buf);
    importCount = WebAssembly.Module.imports(mod).length;
    const inst = await WebAssembly.instantiate(mod, {});
    wasm = inst.exports;
    wasm.init_magic(0);
    const page = StudioUI.initialMode(4);
    if (page) wasm.set_page(page);
    globals = new Uint32Array(wasm.memory.buffer, wasm.get_globals_ptr(), 50);
    $("bdg-wasm").textContent = `${(wasmBytes / 1024).toFixed(1)} KB · ${importCount} imports`;
    bindEvents();
    requestFrame(true);
  }

  boot().catch((err) => {
    $("bdg-wasm").textContent = "wasm error";
    console.error(err);
  });
})();
