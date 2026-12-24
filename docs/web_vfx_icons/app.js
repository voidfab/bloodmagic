(() => {
  "use strict";
  const colors = StudioUI.palette;

  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const ctx = stage.getContext("2d");

  const offMat = document.createElement("canvas");
  const offMatCtx = offMat.getContext("2d");
  let matImg = null;

  const offIcon = document.createElement("canvas");
  const offIconCtx = offIcon.getContext("2d");

  const TEL = {
    MODE: 0,
    FRAME: 1,
    P_ACTIVE: 2,
    P_AVG_SPD: 3,
    P_MAX_SPD: 4,
    P_ENERGY: 5,
    P_BOUNCES: 6,
    RIBBON_LEN: 7,
    MAT_ID: 8,
    MAT_VIEW: 9,
    MAT_AVG_R: 10,
    MAT_AVG_H: 11,
    PUCK_X: 12,
    PUCK_Y: 13,
    PUCK_VX: 14,
    PUCK_VY: 15,
    PUCK_SPD: 16,
    PUCK_PROJ_X: 17,
    PUCK_PROJ_Y: 18,
    PUCK_TX: 19,
    PUCK_TY: 20,
    PUCK_DETENT: 21,
    PUCK_OVERSCROLL: 22,
    PUCK_ENERGY: 23,
    PUCK_DRAG: 24,
    ICON_ID: 25,
    ICON_SIZE: 26,
    ICON_STROKE: 27,
    ICON_FILL: 28,
    ICON_EDGE: 29,
    ICON_ACTIVE: 30,
  };

  const MAT_NAMES = ["Brushed Metal", "Wood", "Ceramic Tile", "Concrete", "Basalt", "Anodized Carbon"];
  const VIEW_NAMES = ["Lit PBR", "Albedo", "Normal", "Roughness"];
  const ICON_NAMES = ["Spark", "Compass", "Bolt", "Sliders", "Layers", "Search", "Shield", "Target"];
  const MODE_LABELS = ["0 · VFX", "1 · PBR", "2 · Spring", "3 · Icons"];
  const RIBBON_COLORS = [
    [82, 219, 255],
    [167, 139, 250],
    [255, 132, 56],
  ];

  const state = {
    wasm: null,
    mem: null,
    bytes: 0,
    imports: 0,
    exports: 0,
    matRes: 96,
    mode: 0,
    // Mode 0
    pCount: 384,
    swirl: 1.15,
    curl: 0.52,
    grav: 0.34,
    attrOn: false,
    attrX: 0.5,
    attrY: 0.42,
    // Mode 1
    matId: 0,
    matView: 0,
    matScale: 1.0,
    matTile: 2,
    lightYaw: 0.72,
    lightPitch: 0.78,
    // Mode 2
    stiff: 180,
    damp: 0.72,
    rubber: 0.55,
    preset: 0,
    rawDragX: 0,
    rawDragY: 0,
    // Mode 3
    iconId: 0,
    iconSize: 48,
    iconStroke: 0.075,
    iconAa: 1.0,
    iconStripCache: {},
    iconStripDirty: true,
    // Interaction & timing
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    moved: false,
    lastMoveTs: 0,
    lastTs: 0,
    fpsSmooth: 60,
    frame: 0,
  };

  const f32 = (ptr, len) => new Float32Array(state.mem.buffer, ptr, len);
  const u8 = (ptr, len) => new Uint8ClampedArray(state.mem.buffer, ptr, len);

  function showError(msg) {
    const el = $("err");
    el.textContent = msg;
    el.style.display = "block";
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (stage.width !== w || stage.height !== h) {
      stage.width = w;
      stage.height = h;
    }
  }

  function normPos(ev) {
    const rect = stage.getBoundingClientRect();
    const nx = (ev.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (ev.clientY - rect.top) / Math.max(1, rect.height);
    return [nx, ny];
  }

  function boardToPx(nx, ny, W, H) {
    const sx = W * 0.42;
    const sy = H * 0.42;
    return [W * 0.5 + nx * sx, H * 0.5 + ny * sy];
  }

  function pxToBoard(ev) {
    const rect = stage.getBoundingClientRect();
    const x = (ev.clientX - rect.left) / Math.max(1, rect.width);
    const y = (ev.clientY - rect.top) / Math.max(1, rect.height);
    return [(x - 0.5) / 0.42, (y - 0.5) / 0.42];
  }

  function setMode(m) {
    state.mode = m;
    state.dragging = false;
    state.attrOn = false;
    state.wasm.set_vfx_attractor(0, state.attrX, state.attrY);
    state.wasm.set_mode(m);
    if (m === 3) state.iconStripDirty = true;

    document.querySelectorAll(".tab").forEach((b) => {
      const act = Number(b.dataset.mode) === m;
      b.classList.toggle("active", act);
      b.setAttribute("aria-selected", act ? "true" : "false");
    });
    for (let i = 0; i < 4; i++) {
      $("ctrl-" + i).classList.toggle("hidden", i !== m);
    }

    const hints = [
      "Hold & drag to steer the swirl attractor · click to burst particles",
      "Drag anywhere on the tile to orbit the PBR light angle in real time",
      "Drag the puck past the dashed boundary to feel rubber-band resistance & flick to snap",
      "Switch icons, resolutions (16/24/48/96 px), stroke width & AA softness",
    ];
    const titles = [
      "Particle & Ribbon VFX",
      "Procedural PBR Material Lab",
      "Gesture Rubber-Band & Spring",
      "Analytical SDF Vector Icons",
    ];
    const telTitles = [
      "Particle & Ribbon Telemetry",
      "Material Telemetry",
      "Spring & Detent Telemetry",
      "SDF Raster Telemetry",
    ];
    const notes = [
      "Pure-Blood 512-slot particle pool + 3×48 ribbon trail ring buffers inside static BSS slab. Combines vortex swirl, divergence-free trig curl field, gravity & damped bounce plane at y=0.88.",
      "96×96 periodic tileable noise & weave generator caching height, albedo, metallic and roughness. Light drag re-shades GGX specular, Schlick Fresnel & tangent normals straight from WASM.",
      "2-substep damped harmonic spring with UIScrollView-style rubber-band overscroll curve and exponential momentum projection (x + v·τ) snapping to the nearest preset detent.",
      "Pure-Blood analytical 2D SDF R8 coverage rasterizer (0–255 bytes) with exact pixel-center sampling at 16/24/48/96 px, configurable stroke width & AA width, shown magnified and 1:1.",
    ];
    $("mode-hint").textContent = hints[m];
    $("sim-title").textContent = titles[m];
    $("tel-title").textContent = telTitles[m];
    $("side-note").textContent = notes[m];
    $("t-mode").textContent = MODE_LABELS[m];
    stage.style.cursor = m === 1 || m === 2 ? "grab" : m === 3 ? "default" : "crosshair";
  }

  function syncVfx() {
    state.wasm.set_vfx_params(state.pCount, state.swirl, state.curl, state.grav);
  }

  function syncMat(regen) {
    state.wasm.set_material(state.matId, state.matView, state.matScale);
    if (!regen) state.wasm.set_material_light(state.lightYaw, state.lightPitch);
  }

  function syncSpring() {
    state.wasm.set_spring_params(state.stiff, state.damp, state.rubber, state.preset);
  }

  function syncIcon() {
    state.wasm.set_icon_params(state.iconId, state.iconSize, state.iconStroke, state.iconAa);
    state.iconStripDirty = true;
  }

  function rebuildIconStrip() {
    const sizes = [16, 24, 48, 96];
    const cache = {};
    const ptr = state.wasm.get_icon_r8_ptr();
    for (const sz of sizes) {
      state.wasm.set_icon_params(state.iconId, sz, state.iconStroke, state.iconAa);
      const src = u8(ptr, sz * sz);
      const copy = new Uint8ClampedArray(src.length);
      copy.set(src);
      cache[sz] = copy;
    }
    state.wasm.set_icon_params(state.iconId, state.iconSize, state.iconStroke, state.iconAa);
    state.iconStripCache = cache;
    state.iconStripDirty = false;
  }

  // ==================== RENDERERS ====================

  function drawVfx(tel) {
    const W = stage.width;
    const H = stage.height;
    const floorY = H * 0.88;

    const bg = ctx.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, colors.face);
    bg.addColorStop(0.65, colors.bed);
    bg.addColorStop(1, "#030405");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle floor plane + sheen
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, H);
    floorGrad.addColorStop(0, "rgba(156,203,219,0.12)");
    floorGrad.addColorStop(0.25, colors.raised + "99");
    floorGrad.addColorStop(1, colors.bed);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, W, H - floorY);
    ctx.strokeStyle = "rgba(156,203,219,0.36)";
    ctx.lineWidth = Math.max(1, W * 0.0014);
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(W, floorY);
    ctx.stroke();

    // Attractor halo
    const t = state.frame * 0.016;
    const ax = (state.attrOn ? state.attrX : 0.5 + 0.24 * Math.cos(t * 0.85)) * W;
    const ay = (state.attrOn ? state.attrY : 0.42 + 0.18 * Math.sin(t * 1.13)) * H;
    const halo = ctx.createRadialGradient(ax, ay, 0, ax, ay, Math.min(W, H) * 0.18);
    halo.addColorStop(0, state.attrOn ? "rgba(255,113,61,0.22)" : "rgba(156,203,219,0.12)");
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
    if (state.attrOn) {
      ctx.strokeStyle = "rgba(255,113,61,0.72)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ax, ay, 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Glowing ribbon trails
    const rib = f32(state.wasm.get_ribbons_ptr(), 3 * 48 * 4);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let tr = 0; tr < 3; tr++) {
      const [cr, cg, cb] = RIBBON_COLORS[tr];
      for (let j = 0; j < 47; j++) {
        const i0 = (tr * 48 + j) * 4;
        const i1 = (tr * 48 + j + 1) * 4;
        const x0 = rib[i0] * W;
        const y0 = rib[i0 + 1] * H;
        const x1 = rib[i1] * W;
        const y1 = rib[i1 + 1] * H;
        const age = rib[i0 + 3];
        const fade = Math.max(0, 1 - age);
        const w = (1.5 + rib[i0 + 2] * 9.5) * fade * (W / 900);
        ctx.strokeStyle = `rgba(${cr},${cg},${cb},${(fade * 0.24).toFixed(3)})`;
        ctx.lineWidth = w * 2.2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.strokeStyle = `rgba(${Math.min(255, cr + 70)},${Math.min(255, cg + 70)},${Math.min(255, cb + 70)},${(fade * 0.72).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, w * 0.55);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
    }

    // Particle pool
    const count = Math.min(512, Math.round(tel[TEL.P_ACTIVE]) || state.pCount);
    const pts = f32(state.wasm.get_particles_ptr(), count * 8);
    const scale = W / 920;
    for (let i = 0; i < count; i++) {
      const o = i * 8;
      const x = pts[o] * W;
      const y = pts[o + 1] * H;
      const vx = pts[o + 2];
      const vy = pts[o + 3];
      const life = pts[o + 4];
      const maxl = Math.max(0.01, pts[o + 5]);
      const sz = pts[o + 6] * scale;
      const hue = 175 + pts[o + 7] * 145;
      const alpha = Math.min(1, (life / maxl) * 1.45) * 0.88;
      const spd = Math.hypot(vx, vy);
      const streak = Math.min(26 * scale, spd * 22 * scale);

      ctx.strokeStyle = `hsla(${hue.toFixed(0)},95%,${(60 + Math.min(25, spd * 20)).toFixed(0)}%,${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(1.1, sz);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - vx * streak * 0.7, y - vy * streak * 0.7);
      ctx.stroke();

      // Subtle bounce plane reflection
      if (y > floorY - H * 0.16) {
        const ry = floorY + (floorY - y) * 0.55;
        const ra = alpha * 0.22 * (1 - (floorY - y) / (H * 0.16));
        if (ra > 0.02 && ry < H) {
          ctx.fillStyle = `hsla(${hue.toFixed(0)},90%,68%,${ra.toFixed(3)})`;
          ctx.fillRect(x - sz * 0.5, ry, sz * 1.1, sz * 0.9);
        }
      }
    }
    ctx.restore();
    $("sim-sub").textContent = `${count} particles · 3 ribbons`;
  }

  function drawMaterial() {
    const W = stage.width;
    const H = stage.height;
    const res = state.matRes;
    if (offMat.width !== res || offMat.height !== res) {
      offMat.width = res;
      offMat.height = res;
    }
    matImg.data.set(u8(state.wasm.get_mat_rgba_ptr(), res * res * 4));
    offMatCtx.putImageData(matImg, 0, 0);

    ctx.fillStyle = colors.bed;
    ctx.fillRect(0, 0, W, H);

    const n = state.matTile;
    const pad = Math.round(Math.min(W, H) * 0.06);
    const size = Math.min(W - pad * 2, H - pad * 2);
    const ox = Math.round((W - size) * 0.5);
    const oy = Math.round((H - size) * 0.5);
    const cell = size / n;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        ctx.drawImage(offMat, ox + c * cell, oy + r * cell, cell + 0.5, cell + 0.5);
      }
    }

    // Tile seam guide & frame
    ctx.strokeStyle = "rgba(156,203,219,0.45)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ox, oy, size, size);
    if (n > 1) {
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.setLineDash([4, 4]);
      for (let i = 1; i < n; i++) {
        ctx.beginPath();
        ctx.moveTo(ox + i * cell, oy);
        ctx.lineTo(ox + i * cell, oy + size);
        ctx.moveTo(ox, oy + i * cell);
        ctx.lineTo(ox + size, oy + i * cell);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Light direction gizmo (top-right)
    const gx = W - pad - 34;
    const gy = pad + 34;
    const gr = 24;
    ctx.fillStyle = "rgba(6,8,13,0.78)";
    ctx.strokeStyle = "rgba(157,167,170,0.34)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const cp = Math.cos(state.lightPitch);
    const lx = gx + Math.cos(state.lightYaw) * cp * gr * 0.85;
    const ly = gy + Math.sin(state.lightYaw) * cp * gr * 0.85;
    ctx.strokeStyle = "rgba(250,204,21,0.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    ctx.fillStyle = "#f6cb73";
    ctx.beginPath();
    ctx.arc(lx, ly, 4, 0, Math.PI * 2);
    ctx.fill();

    $("sim-sub").textContent = `${MAT_NAMES[state.matId]} · ${VIEW_NAMES[state.matView]} · ${n}×${n}`;
  }

  function drawSpring(tel) {
    const W = stage.width;
    const H = stage.height;

    ctx.fillStyle = colors.bed;
    ctx.fillRect(0, 0, W, H);

    StudioUI.plotGrid(ctx, W, H, W / 14);
    const unit = Math.max(0.65, Math.min(W, H) / 520);

    // Rubber-band boundary box
    const [bx0, by0] = boardToPx(-0.72, -0.62, W, H);
    const [bx1, by1] = boardToPx(0.72, 0.62, W, H);
    ctx.strokeStyle = colors.edge;
    ctx.lineWidth = Math.max(1, unit);
    ctx.setLineDash([6 * unit, 5 * unit]);
    ctx.strokeRect(bx0, by0, bx1 - bx0, by1 - by0);
    ctx.setLineDash([]);

    // Detents
    const dCount = state.wasm.get_detent_count();
    const dets = f32(state.wasm.get_detents_ptr(), dCount * 2);
    const activeIdx = Math.round(tel[TEL.PUCK_DETENT]);
    for (let i = 0; i < dCount; i++) {
      const [dx, dy] = boardToPx(dets[i * 2], dets[i * 2 + 1], W, H);
      const act = i === activeIdx;
      const r = (act ? 15 : 10) * unit;
      ctx.strokeStyle = act ? colors.signal : colors.edge;
      ctx.fillStyle = act ? colors.signal + "18" : colors.face;
      ctx.lineWidth = Math.max(1, unit);
      ctx.beginPath();
      StudioUI.panelPath(ctx, dx - r, dy - r, 2 * r, 2 * r, r * .46);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(dx - r * .5, dy);
      ctx.lineTo(dx + r * .5, dy);
      ctx.moveTo(dx, dy - r * .5);
      ctx.lineTo(dx, dy + r * .5);
      ctx.stroke();
    }

    // Trail from WASM ring buffer
    const trail = f32(state.wasm.get_trail_ptr(), 48 * 4);
    const head = state.wasm.get_trail_head();
    ctx.lineCap = "round";
    for (let k = 0; k < 47; k++) {
      const i0 = (head + k) % 48;
      const i1 = (head + k + 1) % 48;
      if (trail[i0 * 4 + 3] <= 0 && trail[i1 * 4 + 3] <= 0) continue;
      if (Math.abs(trail[i1 * 4] - trail[i0 * 4]) > 0.6) continue;
      const [x0, y0] = boardToPx(trail[i0 * 4], trail[i0 * 4 + 1], W, H);
      const [x1, y1] = boardToPx(trail[i1 * 4], trail[i1 * 4 + 1], W, H);
      const a = ((k + 1) / 48) * 0.52;
      ctx.strokeStyle = `rgba(255,113,61,${a.toFixed(3)})`;
      ctx.lineWidth = (1 + (k / 48) * 2) * unit;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    const px = tel[TEL.PUCK_X];
    const py = tel[TEL.PUCK_Y];
    const tx = tel[TEL.PUCK_TX];
    const ty = tel[TEL.PUCK_TY];
    const projX = tel[TEL.PUCK_PROJ_X];
    const projY = tel[TEL.PUCK_PROJ_Y];
    const [cx, cy] = boardToPx(px, py, W, H);
    const [trx, try_] = boardToPx(tx, ty, W, H);
    const [prx, pry] = boardToPx(projX, projY, W, H);

    // Spring tether to snapped detent
    ctx.strokeStyle = colors.signal;
    ctx.lineWidth = Math.max(1, unit);
    ctx.beginPath();
    ctx.moveTo(trx, try_);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    // Overscroll raw cursor tether
    if (state.dragging && tel[TEL.PUCK_OVERSCROLL] > 0.005) {
      const [rx, ry] = boardToPx(state.rawDragX, state.rawDragY, W, H);
      ctx.strokeStyle = "rgba(255,113,61,0.75)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(rx, ry);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(255,113,61,0.5)";
      ctx.beginPath();
      ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Exponential momentum projection vector
    if (tel[TEL.PUCK_SPD] > 0.04) {
      ctx.strokeStyle = "rgba(155,216,178,0.8)";
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(prx, pry);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(155,216,178,0.9)";
      ctx.beginPath();
      ctx.arc(prx, pry, 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    // A thin rim, a machined face and a positive grip indicator.
    const pr = Math.max(16, Math.min(W, H) * 0.052);
    ctx.fillStyle = colors.inverse;
    ctx.beginPath();
    ctx.arc(cx, cy, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = state.dragging ? colors.signal : colors.muted;
    ctx.lineWidth = Math.max(unit, 1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, pr - 4 * unit, 0, Math.PI * 2);
    const finish = ctx.createLinearGradient(cx, cy - pr, cx, cy + pr);
    finish.addColorStop(0, state.dragging ? colors.focus : colors.ink);
    finish.addColorStop(1, state.dragging ? colors.signal : colors.secondary);
    ctx.fillStyle = finish;
    ctx.fill();
    ctx.fillStyle = colors.inverse;
    ctx.font = `600 ${Math.round(pr * .62)}px IBM Plex Sans Condensed, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`D${activeIdx}`, cx, cy);

    $("sim-sub").textContent = `detent #${activeIdx} · ${tel[TEL.PUCK_SPD].toFixed(2)} u/s`;
  }

  function blitR8(buf, sz, x, y, drawSz, fgRgb) {
    if (offIcon.width !== sz || offIcon.height !== sz) {
      offIcon.width = sz;
      offIcon.height = sz;
    }
    const img = offIconCtx.createImageData(sz, sz);
    const d = img.data;
    const [r, g, b] = fgRgb;
    for (let i = 0; i < sz * sz; i++) {
      const o = i * 4;
      d[o] = r;
      d[o + 1] = g;
      d[o + 2] = b;
      d[o + 3] = buf[i];
    }
    offIconCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offIcon, x, y, drawSz, drawSz);
  }

  function drawIcons(tel) {
    if (state.iconStripDirty) rebuildIconStrip();
    const W = stage.width;
    const H = stage.height;
    ctx.fillStyle = colors.bed;
    ctx.fillRect(0, 0, W, H);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const compact = W < 640 * dpr;
    const pad = Math.round(Math.min(W, H) * (compact ? .04 : .06));
    const fontPx = Math.round((compact ? 10 : 12) * dpr);
    const gridSz = Math.floor(Math.min(H - pad * 2 - 2 * fontPx, W * (compact ? .48 : .56)));
    const gx = pad;
    const gy = Math.round((H - gridSz) * 0.5 + fontPx);

    // Zoomed R8 Pixel-Grid Inspector
    const sz = state.iconSize;
    const buf = u8(state.wasm.get_icon_r8_ptr(), sz * sz);
    const cell = gridSz / sz;
    ctx.fillStyle = colors.face;
    ctx.fillRect(gx, gy, gridSz, gridSz);
    for (let r = 0; r < sz; r++) {
      for (let c = 0; c < sz; c++) {
        const a = buf[r * sz + c];
        if (a > 0) {
          const af = a / 255;
          ctx.fillStyle = `rgba(243,242,235,${af.toFixed(3)})`;
          ctx.fillRect(gx + c * cell, gy + r * cell, Math.ceil(cell), Math.ceil(cell));
        }
      }
    }
    if (sz <= 48) {
      ctx.strokeStyle = colors.edge + "66";
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      for (let i = 0; i <= sz; i++) {
        const p = i * cell;
        ctx.moveTo(gx + p, gy);
        ctx.lineTo(gx + p, gy + gridSz);
        ctx.moveTo(gx, gy + p);
        ctx.lineTo(gx + gridSz, gy + p);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = colors.edge;
    ctx.lineWidth = 1;
    ctx.strokeRect(gx, gy, gridSz, gridSz);

    ctx.fillStyle = colors.muted;
    ctx.font = `400 ${fontPx}px JetBrains Mono, monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(compact ? `R8 · ${sz}×${sz}` : `R8 COVERAGE INSPECTOR · ${sz}×${sz} (${sz * sz} B)`, gx, gy - 7);

    // Compare against both polarities. Fit larger sizes on narrow screens.
    const rx = gx + gridSz + pad;
    const rw = W - rx - pad;
    const sizes = [16, 24, 48, 96];
    const gap = Math.round(pad / 2);
    const rowH = Math.floor((gridSz - gap * 3) / 4);
    const fitted = rowH - 8 < 96 * dpr;
    const labelW = Math.round(fontPx * 3.5);
    ctx.fillStyle = colors.muted;
    ctx.fillText(fitted ? "DARK / LIGHT" : "1:1 DARK / LIGHT STRIP", rx, gy - 7);

    sizes.forEach((s, idx) => {
      const y = gy + idx * (rowH + gap);
      ctx.fillStyle = colors.face;
      ctx.strokeStyle = s === sz ? colors.signal : colors.rule;
      ctx.lineWidth = s === sz ? 1.5 : 1;
      ctx.fillRect(rx, y, rw, rowH);
      ctx.strokeRect(rx, y, rw, rowH);

      // Light swatch on right half
      const swW = Math.round((rw - labelW) / 2);
      ctx.fillStyle = colors.ink;
      ctx.fillRect(rx + rw - swW, y + 1, swW - 1, rowH - 2);

      const dsz = Math.max(1, Math.min(s * dpr, rowH - 8, swW - 6));
      const data = state.iconStripCache[s];
      if (data) {
        blitR8(data, s, rx + labelW + Math.round((swW - dsz) * .5), y + Math.round((rowH - dsz) * .5), dsz, [243, 242, 235]);
        blitR8(data, s, rx + rw - swW + Math.round((swW - dsz) * 0.5), y + Math.round((rowH - dsz) * 0.5), dsz, [9, 11, 12]);
      }

      ctx.fillStyle = s === sz ? colors.signal : colors.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(compact ? `${s}` : `${s}px`, rx + Math.round(fontPx / 2), y + rowH / 2);
    });

    $("sim-sub").textContent = `${ICON_NAMES[state.iconId]} · ${sz}×${sz} R8`;
  }

  function updateTelemetry(tel, paused) {
    $("t-frame").textContent = String(state.frame);
    const fps = paused ? "0" : String(Math.round(state.fpsSmooth));
    $("t-fps").textContent = fps;
    $("b-fps").textContent = fps;

    let rows = [];
    if (state.mode === 0) {
      rows = [
        ["Active Particles", Math.round(tel[TEL.P_ACTIVE]), "cyan"],
        ["Ribbon Nodes", Math.round(tel[TEL.RIBBON_LEN]), "violet"],
        ["Avg Speed", tel[TEL.P_AVG_SPD].toFixed(3), ""],
        ["Max Speed", tel[TEL.P_MAX_SPD].toFixed(3), "orange"],
        ["Kinetic Energy", tel[TEL.P_ENERGY].toFixed(1), "mint"],
        ["Plane Bounces", Math.round(tel[TEL.P_BOUNCES]), ""],
      ];
    } else if (state.mode === 1) {
      rows = [
        ["Material", MAT_NAMES[Math.round(tel[TEL.MAT_ID])], "cyan"],
        ["View Channel", VIEW_NAMES[Math.round(tel[TEL.MAT_VIEW])], "violet"],
        ["Resolution", `${state.matRes}×${state.matRes}`, ""],
        ["Avg Roughness", tel[TEL.MAT_AVG_R].toFixed(3), ""],
        ["Avg Height", tel[TEL.MAT_AVG_H].toFixed(3), "mint"],
        ["Light Yaw/Pitch", `${state.lightYaw.toFixed(2)} / ${state.lightPitch.toFixed(2)}`, "orange"],
      ];
    } else if (state.mode === 2) {
      rows = [
        ["Puck Pos", `${tel[TEL.PUCK_X].toFixed(2)}, ${tel[TEL.PUCK_Y].toFixed(2)}`, "cyan"],
        ["Velocity", `${tel[TEL.PUCK_VX].toFixed(2)}, ${tel[TEL.PUCK_VY].toFixed(2)}`, "violet"],
        ["Speed", `${tel[TEL.PUCK_SPD].toFixed(2)} u/s`, "mint"],
        ["Projected", `${tel[TEL.PUCK_PROJ_X].toFixed(2)}, ${tel[TEL.PUCK_PROJ_Y].toFixed(2)}`, ""],
        ["Snap Detent", `#${Math.round(tel[TEL.PUCK_DETENT])}`, "cyan"],
        ["Overscroll", tel[TEL.PUCK_OVERSCROLL].toFixed(3), "orange"],
        ["Spring Energy", tel[TEL.PUCK_ENERGY].toFixed(2), ""],
      ];
    } else {
      rows = [
        ["Icon", ICON_NAMES[Math.round(tel[TEL.ICON_ID])], "cyan"],
        ["Raster Size", `${Math.round(tel[TEL.ICON_SIZE])}×${Math.round(tel[TEL.ICON_SIZE])} R8`, "violet"],
        ["Stroke Width", tel[TEL.ICON_STROKE].toFixed(3), ""],
        ["Coverage Fill", `${tel[TEL.ICON_FILL].toFixed(1)}%`, "mint"],
        ["AA Edge Pixels", Math.round(tel[TEL.ICON_EDGE]), "orange"],
        ["Active Pixels", Math.round(tel[TEL.ICON_ACTIVE]), ""],
      ];
    }
    $("tel-rows").innerHTML = rows
      .map(([k, v, cls]) => `<span class="k">${k}</span><span class="v ${cls}">${v}</span>`)
      .join("");
  }

  function frame(ts, paused, advance) {
    const dt = state.lastTs && !paused ? Math.min(0.05, Math.max(0.004, (ts - state.lastTs) / 1000)) : 1 / 60;
    if (state.lastTs) state.fpsSmooth = state.fpsSmooth * 0.9 + (1 / dt) * 0.1;
    state.lastTs = paused ? 0 : ts;

    if (advance) state.frame = state.wasm.step_studio(dt);
    const tel = f32(state.wasm.get_tel_ptr(), 32);

    if (state.mode === 0) drawVfx(tel);
    else if (state.mode === 1) drawMaterial();
    else if (state.mode === 2) drawSpring(tel);
    else drawIcons(tel);

    if (paused || state.frame % 3 === 0) updateTelemetry(tel, paused);
  }

  function bindEvents() {
    window.addEventListener("resize", resizeCanvas);
    document.querySelectorAll(".tab").forEach((btn) =>
      btn.addEventListener("click", () => setMode(Number(btn.dataset.mode)))
    );

    stage.addEventListener("pointerdown", (ev) => {
      stage.setPointerCapture(ev.pointerId);
      state.dragging = true;
      state.moved = false;
      state.dragStartX = ev.clientX;
      state.dragStartY = ev.clientY;
      state.lastMoveTs = performance.now();
      if (state.mode === 0) {
        const [nx, ny] = normPos(ev);
        state.attrOn = true;
        state.attrX = nx;
        state.attrY = ny;
        state.wasm.set_vfx_attractor(1, nx, ny);
      } else if (state.mode === 1) {
        stage.style.cursor = "grabbing";
      } else if (state.mode === 2) {
        const [bx, by] = pxToBoard(ev);
        state.rawDragX = bx;
        state.rawDragY = by;
        stage.style.cursor = "grabbing";
        state.wasm.puck_down(bx, by);
      }
    });

    stage.addEventListener("pointermove", (ev) => {
      if (!state.dragging) return;
      const dx = ev.clientX - state.dragStartX;
      const dy = ev.clientY - state.dragStartY;
      if (Math.hypot(dx, dy) > 4) state.moved = true;
      if (state.mode === 0) {
        const [nx, ny] = normPos(ev);
        state.attrX = nx;
        state.attrY = ny;
        state.wasm.set_vfx_attractor(1, nx, ny);
      } else if (state.mode === 1) {
        const [nx, ny] = normPos(ev);
        state.lightYaw = (nx - 0.5) * Math.PI * 2;
        state.lightPitch = Math.max(0.16, Math.min(1.48, 1.48 - ny * 1.25));
        state.wasm.set_material_light(state.lightYaw, state.lightPitch);
      } else if (state.mode === 2) {
        const now = performance.now();
        const dt = Math.max(0.008, (now - state.lastMoveTs) / 1000);
        state.lastMoveTs = now;
        const [bx, by] = pxToBoard(ev);
        state.rawDragX = bx;
        state.rawDragY = by;
        state.wasm.puck_move(bx, by, dt);
      }
    });

    const endDrag = (ev) => {
      if (!state.dragging) return;
      state.dragging = false;
      if (state.mode === 0) {
        const [nx, ny] = normPos(ev);
        state.attrOn = false;
        state.wasm.set_vfx_attractor(0, nx, ny);
        if (!state.moved) state.wasm.vfx_burst(nx, ny);
      } else if (state.mode === 1) {
        stage.style.cursor = "grab";
      } else if (state.mode === 2) {
        stage.style.cursor = "grab";
        state.wasm.puck_up();
      }
    };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);

    // Mode 0 controls
    $("v-count").addEventListener("input", (e) => {
      state.pCount = Number(e.target.value);
      $("v-count-val").textContent = String(state.pCount);
      syncVfx();
    });
    $("v-swirl").addEventListener("input", (e) => {
      state.swirl = Number(e.target.value);
      $("v-swirl-val").textContent = state.swirl.toFixed(2);
      syncVfx();
    });
    $("v-curl").addEventListener("input", (e) => {
      state.curl = Number(e.target.value);
      $("v-curl-val").textContent = state.curl.toFixed(2);
      syncVfx();
    });
    $("v-grav").addEventListener("input", (e) => {
      state.grav = Number(e.target.value);
      $("v-grav-val").textContent = state.grav.toFixed(2);
      syncVfx();
    });
    $("v-burst").addEventListener("click", () => state.wasm.vfx_burst(0.5, 0.44));
    $("v-reset").addEventListener("click", () => state.wasm.reset_vfx());

    // Mode 1 controls
    $("mat-buttons").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-mat]");
      if (!b) return;
      state.matId = Number(b.dataset.mat);
      document.querySelectorAll("#mat-buttons .btn").forEach((x) => x.classList.toggle("active", x === b));
      syncMat(true);
    });
    $("view-buttons").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-view]");
      if (!b) return;
      state.matView = Number(b.dataset.view);
      document.querySelectorAll("#view-buttons .btn").forEach((x) => x.classList.toggle("active", x === b));
      syncMat(false);
    });
    $("tile-buttons").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-tile]");
      if (!b) return;
      state.matTile = Number(b.dataset.tile);
      document.querySelectorAll("#tile-buttons .btn").forEach((x) => x.classList.toggle("active", x === b));
    });
    $("m-scale").addEventListener("input", (e) => {
      state.matScale = Number(e.target.value);
      $("m-scale-val").textContent = state.matScale.toFixed(1) + "×";
      syncMat(true);
    });

    // Mode 2 controls
    $("s-stiff").addEventListener("input", (e) => {
      state.stiff = Number(e.target.value);
      $("s-stiff-val").textContent = String(state.stiff);
      syncSpring();
    });
    $("s-damp").addEventListener("input", (e) => {
      state.damp = Number(e.target.value);
      $("s-damp-val").textContent = state.damp.toFixed(2);
      syncSpring();
    });
    $("s-rub").addEventListener("input", (e) => {
      state.rubber = Number(e.target.value);
      $("s-rub-val").textContent = state.rubber.toFixed(2);
      syncSpring();
    });
    $("s-preset").addEventListener("change", (e) => {
      state.preset = Number(e.target.value);
      syncSpring();
    });
    $("s-flick-ne").addEventListener("click", () => state.wasm.puck_impulse(3.2, -2.8));
    $("s-flick-sw").addEventListener("click", () => state.wasm.puck_impulse(-3.2, 2.8));
    $("s-center").addEventListener("click", () => {
      state.wasm.puck_down(0, 0);
      state.wasm.puck_up();
    });

    // Mode 3 controls
    $("icon-buttons").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-icon]");
      if (!b) return;
      state.iconId = Number(b.dataset.icon);
      document.querySelectorAll("#icon-buttons .btn").forEach((x) => x.classList.toggle("active", x === b));
      syncIcon();
    });
    $("size-buttons").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-sz]");
      if (!b) return;
      state.iconSize = Number(b.dataset.sz);
      document.querySelectorAll("#size-buttons .btn").forEach((x) => x.classList.toggle("active", x === b));
      syncIcon();
    });
    $("i-stroke").addEventListener("input", (e) => {
      state.iconStroke = Number(e.target.value);
      $("i-stroke-val").textContent = state.iconStroke.toFixed(3);
      syncIcon();
    });
    $("i-aa").addEventListener("input", (e) => {
      state.iconAa = Number(e.target.value);
      $("i-aa-val").textContent = state.iconAa.toFixed(1) + "px";
      syncIcon();
    });
  }

  async function boot() {
    await StudioUI.loadFonts();
    try {
      const resp = await fetch("vfx_icons_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status} loading vfx_icons_studio.wasm`);
      const buf = await resp.arrayBuffer();
      const mod = await WebAssembly.compile(buf);
      const imports = WebAssembly.Module.imports(mod);
      const exports = WebAssembly.Module.exports(mod);
      const inst = await WebAssembly.instantiate(mod, {});

      state.wasm = inst.exports;
      state.mem = inst.exports.memory;
      state.bytes = buf.byteLength;
      state.imports = imports.length;
      state.exports = exports.length;

      state.wasm.init_studio(27019);
      state.matRes = state.wasm.get_mat_res();
      matImg = offMatCtx.createImageData(state.matRes, state.matRes);

      const kb = (state.bytes / 1024).toFixed(1) + " KB";
      $("b-imports").textContent = String(state.imports);
      $("b-bytes").textContent = kb;
      $("b-exports").textContent = String(state.exports);
      $("t-imports").textContent = String(state.imports);
      $("t-bytes").textContent = `${state.bytes.toLocaleString()} B (${kb})`;
      $("t-exports").textContent = String(state.exports);

      resizeCanvas();
      bindEvents();
      setMode(StudioUI.initialMode(4));
      if (StudioUI.reduced) {
        for (let i = 0; i < 48; i++) state.frame = state.wasm.step_studio(1 / 60);
      }
      updateTelemetry(f32(state.wasm.get_tel_ptr(), 32), StudioUI.reduced);
      StudioUI.simulation(stage, $("sim-play"), $("sim-step"), frame);
    } catch (err) {
      showError("Failed to boot Blood WASM studio: " + (err && err.message ? err.message : String(err)));
    }
  }

  const VFX_MODES = ["vfx", "pbr", "spring", "icons"];
  function bmSnapshot() {
    const controls = Array.from(document.querySelectorAll("button, input, select")).map((el, i) => ({
      ref: `@e${i + 1}`,
      id: el.id || null,
      tag: el.tagName.toLowerCase(),
      label: (el.textContent || el.getAttribute("aria-label") || el.id || "").trim().slice(0, 32),
      value: el.tagName === "INPUT" || el.tagName === "SELECT" ? el.value : (el.classList.contains("active") ? 1 : 0),
      active: el.classList.contains("active"),
    }));
    return {
      version: "1.0",
      app: "vfx_icons_studio",
      mode: state.mode,
      route: VFX_MODES[state.mode] || String(state.mode),
      wasmLoaded: Boolean(state.wasm),
      telemetry: {
        mode: ($("t-mode") && $("t-mode").textContent) || "",
        frame: ($("t-frame") && $("t-frame").textContent) || "",
        fps: ($("t-fps") && $("t-fps").textContent) || "",
      },
      controls,
    };
  }
  function bmResolve(sel) {
    if (!sel) return null;
    const s = String(sel).trim();
    const em = s.match(/^@?e(\d+)$/i);
    if (em) return document.querySelectorAll("button, input, select")[Number(em[1]) - 1] || null;
    return document.querySelector(s) || document.getElementById(s.replace(/^#/, ""));
  }
  window.__bloodmagic = {
    version: "1.0",
    app: "vfx_icons_studio",
    snapshot: bmSnapshot,
    compact() {
      const s = bmSnapshot();
      return [`APP ${s.app} route=${s.route} frame=${s.telemetry.frame}`, ...s.controls.slice(0, 24).map((c) => `${c.ref} ${c.tag} "${c.label}" val=${c.value}${c.active ? " [ON]" : ""}`)].join("\n");
    },
    click(sel) {
      const el = bmResolve(sel);
      if (!el) return { ok: false, status: "ERR_NOT_FOUND" };
      el.click();
      return { ok: true, status: "OK", route: VFX_MODES[state.mode] || String(state.mode) };
    },
    setValue(sel, val) {
      const el = bmResolve(sel);
      if (!el) return { ok: false, status: "ERR_NOT_FOUND" };
      el.value = String(val);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return { ok: true, status: "OK", value: el.value };
    },
    navigate(mode) {
      const idx = typeof mode === "number" ? mode : VFX_MODES.indexOf(String(mode || "").toLowerCase());
      const btn = document.querySelector(`.tab[data-mode="${idx >= 0 ? idx : mode}"]`);
      if (!btn) return { ok: false, status: "ERR_BAD_ROUTE" };
      btn.click();
      return { ok: true, status: "OK", mode: state.mode, route: VFX_MODES[state.mode] };
    },
    assertState(sel, expected) {
      if (sel === "route" || sel === "mode") {
        const ok = String(state.mode) === String(expected) || VFX_MODES[state.mode] === String(expected).toLowerCase();
        return { ok, actual: VFX_MODES[state.mode], expected };
      }
      const el = bmResolve(sel);
      if (!el) return { ok: false, status: "ERR_NOT_FOUND" };
      const actual = el.tagName === "INPUT" || el.tagName === "SELECT" ? el.value : (el.classList.contains("active") ? 1 : 0);
      return { ok: String(actual) === String(expected), actual, expected };
    },
    mcpTools() {
      return { app: "vfx_icons_studio", tools: ["snapshot", "click", "setValue", "navigate", "assertState"] };
    },
  };

  boot();
})();
