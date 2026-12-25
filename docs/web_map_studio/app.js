import {Galaxy} from "./galaxy.js";
import {Globe} from "./globe.js";
import {SurveyControl} from "./control.js";
import {FieldSurvey} from "./field.js";
(() => {
  "use strict";
  const colors = StudioUI.palette;

  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const ctx = stage.getContext("2d", { willReadFrequently: false });
  const miniCanvas = $("hilbert-mini");
  const mctx = miniCanvas.getContext("2d");

  const offscreen = document.createElement("canvas");
  const octx = offscreen.getContext("2d");

  const MODE_META = [
    {
      name: "TOPO & CONTOURS",
      desc: "Hypsometric bathymetry + elevation DEM with Horn 3×3 hillshade and contour crossing detection running inside freestanding Blood WASM.",
      ramp: "linear-gradient(90deg,#08172e 0%,#1f5c80 34%,#3d8ca0 36%,#2e633d 42%,#8a824a 64%,#94694a 80%,#f2f7fc 100%)",
      ticks: ["ABYSS", "SEA 0.36", "ALPINE"],
    },
    {
      name: "NORMAL / HILLSHADE",
      desc: "Finite-difference Horn surface normals (RGB tangent space) and directional Lambert lighting with live sun azimuth & elevation.",
      ramp: "linear-gradient(90deg,#121822 0%,#5f7d99 35%,#d8d3c8 70%,#ff9848 100%)",
      ticks: ["SHADOW", "NEUTRAL", "LIT / STEEP"],
    },
    {
      name: "SATELLITE MULTISPECTRAL",
      desc: "Synthetic reflectance bands (Red/Green/Blue/NIR/Thermal) with NDVI vegetation index, thermal IR ramp, and radar SAR backscatter.",
      ramp: "linear-gradient(90deg,#0a1438 0%,#6b5c47 28%,#ada057 48%,#3d9e38 74%,#0f6624 100%)",
      ticks: ["WATER", "BARREN", "CANOPY"],
    },
    {
      name: "ORTHOGRAPHIC GLOBE",
      desc: "Ray-sphere orthographic projection with yaw/tilt rotation, atmospheric limb scatter, terminator lighting, and PMTiles Hilbert quadtree IDs.",
      ramp: "linear-gradient(90deg,#081a3d 0%,#1c578f 38%,#296136 52%,#b8a894 82%,#dcebf8 100%)",
      ticks: ["DEEP", "COAST", "POLAR ICE"],
    },
    {
      name: "SPIRAL GALAXY + A*",
      desc: "Barred 4-arm spiral galaxy with blackbody spectral ramp, 8 Voronoi territory sectors, 20 star hubs, and live A* hyperlane pathfinding.",
      ramp: "linear-gradient(90deg,#ff8052 0%,#ffc78f 28%,#fff5e6 55%,#bdd6ff 80%,#8ab3ff 100%)",
      ticks: ["M 3100K", "G 5800K", "O 36000K"],
    },
  ];

  const TEL = {
    CONTOUR_CELLS: 0,
    ELEV_MIN: 1,
    ELEV_MAX: 2,
    MEAN_NDVI: 3,
    TILE_Z: 4,
    TILE_X: 5,
    TILE_Y: 6,
    TILE_ID_LO: 7,
    TILE_ID_HI: 8,
    STAR_COUNT: 9,
    HUB_COUNT: 10,
    EDGE_COUNT: 11,
    ROUTE_LEN: 12,
    ROUTE_COST: 13,
    LAND_PCT: 14,
    MEAN_TEMP: 15,
  };

  let wasm = null;
  let survey = null, control = null;
  const charts=new Map();
  let chart=null;
  function atlasMode(){return state.mode===3||state.mode===4;}
  function activateChart(){
    const View=state.mode===3?Globe:state.mode===4?Galaxy:null;
    if(!wasm || chart?.constructor===View)return;
    chart?.show(false);
    chart=null;
    if(View){
      if(!charts.has(View))charts.set(View,new View(wasm));
      chart=charts.get(View);
      chart.show(true);
    }
  }
  function fieldActive() {
    return state.mode === 6 || state.mode === 5 || (state.mode <= 2 && $("scene").value !== "island");
  }
  let memory = null;
  let gridSize = 96;
  let imageData = null;
  let wasmBytes = 0;
  let importCount = 0;
  let exportCount = 0;

  const state = {
    mode: StudioUI.initialMode(7),
    seed: 1337,
    sunAz: 315,
    sunEl: 42,
    contourStep: 0.06,
    showContours: 1,
    normalStyle: 0,
    satBand: 0,
    clon: -40,
    clat: 24,
    tilt: 0,
    yaw: 0,
    globeZoom: 0.92,
    tileZ: 4,
    autoSpin: !StudioUI.reduced,
    panX: 0,
    panY: 0,
    viewZoom: 1.0,
    showVoronoi: true,
    showLanes: true,
    galYaw: 0.0,
    galTilt: 0.55,
    routeFrom: 2,
    routeTo: 17,
    pickStage: 0,
    hoverText: "",
    dirty: true,
  };

  let W = 1280;
  let H = 800;
  let dpr = 1;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragLastX = 0;
  let dragLastY = 0;
  let dragMoved = 0;
  let lastTs = 0;
  let fpsAccum = 0;
  let fpsFrames = 0;
  let fpsShown = 60;
  let hubScreenPts = [];

  const BEACONS = [
    { name: "LON", lon: -0.1, lat: 51.5 },
    { name: "NYC", lon: -74.0, lat: 40.7 },
    { name: "TYO", lon: 139.7, lat: 35.7 },
    { name: "SYD", lon: 151.2, lat: -33.9 },
    { name: "RIO", lon: -43.2, lat: -22.9 },
    { name: "REK", lon: -21.9, lat: 64.1 },
    { name: "CPT", lon: 18.4, lat: -33.9 },
    { name: "SGP", lon: 103.8, lat: 1.3 },
  ];

  function resize() {
    const rect = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(320, Math.round(rect.width));
    H = Math.max(240, Math.round(rect.height));
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function updateUI() {
    const external=$("scene").value==="local" && survey?.sources.local;
    if(external && !external.values && state.mode<=1)state.mode=2;
    if(external?.values && state.mode===2 && !external.overlay)state.mode=0;
    document.querySelectorAll(".mode-btn").forEach((b) => {
      b.disabled=!!(external && !external.values && Number(b.dataset.mode)<=1);
      const selected=Number(b.dataset.mode) === state.mode;
      b.classList.toggle("active", selected);
      b.setAttribute("aria-pressed",String(selected));
    });
    document.querySelectorAll(".seed-btn").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.seed) === state.seed);
    });
    document.querySelectorAll(".nstyle-btn").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.nstyle) === state.normalStyle);
    });
    document.querySelectorAll(".band-btn").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.band) === state.satBand);
    });

    const field=fieldActive(),reference=state.mode===6,mapping=field&&!reference;
    activateChart();
    $("simulation").hidden=field||atlasMode();
    $("field").hidden=$("field-footer").hidden=!mapping;
    $("control").hidden=$("control-footer").hidden=!reference;
    $("export-btn").hidden=!field&&!atlasMode();
    $("open-height-check").hidden=!reference;
    $("scene").hidden=state.mode>2;
    $("bdg-wasm").parentElement.classList.toggle("hidden",field);
    if(survey && (survey.active!==mapping || (mapping && (survey.mode!==state.mode ||
      (state.mode!==5 && survey.sources.current!==survey.sources.selected)))))survey.show(mapping,state.mode);
    if(control && control.active!==reference)control.show(reference);
    if(field || atlasMode())return;
    resize();
    const isSun = state.mode <= 3;
    $("grp-az").classList.toggle("hidden", !isSun);
    $("grp-el").classList.toggle("hidden", !isSun);
    $("grp-contour").classList.toggle("hidden", state.mode !== 0);
    $("btn-contours").classList.toggle("hidden", state.mode !== 0);
    $("grp-normal").classList.toggle("hidden", state.mode !== 1);
    $("grp-sat").classList.toggle("hidden", state.mode !== 2);
    $("grp-globe").classList.toggle("hidden", state.mode !== 3);
    $("grp-galaxy").classList.toggle("hidden", state.mode !== 4);

    $("btn-contours").classList.toggle("active", !!state.showContours);
    $("btn-contours").textContent = state.showContours ? "LINES ON" : "LINES OFF";
    $("btn-spin").classList.toggle("active", state.autoSpin);
    $("btn-voronoi").classList.toggle("active", state.showVoronoi);
    $("btn-lanes").classList.toggle("active", state.showLanes);

    $("val-az").textContent = `${Math.round(state.sunAz)}°`;
    $("val-el").textContent = `${Math.round(state.sunEl)}°`;
    $("val-contour").textContent = state.contourStep.toFixed(2);
    $("val-tilt").textContent = `${Math.round(state.tilt)}°`;
    $("val-yaw").textContent = `${Math.round(state.yaw)}°`;
    $("val-z").textContent = `z${state.tileZ}`;

    const meta = MODE_META[state.mode];
    $("mode-desc").textContent = meta.desc;
    $("legend-ramp").style.background = meta.ramp;
    $("leg-lo").textContent = meta.ticks[0];
    $("leg-mid").textContent = meta.ticks[1];
    $("leg-hi").textContent = meta.ticks[2];
    $("tel-seed").textContent = String(state.seed);
  }

  function syncWasmAndRender() {
    if (!wasm || fieldActive() || atlasMode()) return;
    wasm.set_sun(state.sunAz, state.sunEl);
    wasm.set_contour_step(state.contourStep);
    wasm.set_show_contours(state.showContours);
    wasm.set_normal_style(state.normalStyle);
    wasm.set_sat_band(state.satBand);
    wasm.set_globe_view(state.clon, state.clat, state.tilt, state.yaw, state.globeZoom);
    wasm.set_tile_zoom(state.tileZ);
    wasm.set_mode(state.mode);
    state.dirty = false;
    updateTelemetry();
    drawHilbertInset();
  }

  function copyRgbaToOffscreen() {
    const ptr = wasm.get_rgba_ptr();
    const len = gridSize * gridSize * 4;
    const view = new Uint8ClampedArray(memory.buffer, ptr, len);
    if (!imageData || imageData.width !== gridSize) {
      offscreen.width = gridSize;
      offscreen.height = gridSize;
      imageData = octx.createImageData(gridSize, gridSize);
    }
    imageData.data.set(view);
    octx.putImageData(imageData, 0, 0);
  }

  function updateTelemetry() {
    if (!wasm) return;
    const ptr = wasm.get_telemetry_ptr();
    const u32 = new Uint32Array(memory.buffer, ptr, 16);
    const f32 = new Float32Array(memory.buffer, ptr, 16);

    const tileLo = u32[TEL.TILE_ID_LO] >>> 0;
    const tileHi = u32[TEL.TILE_ID_HI] >>> 0;
    const tileId = (BigInt(tileHi) << 32n) | BigInt(tileLo);
    const z = u32[TEL.TILE_Z];
    const tx = u32[TEL.TILE_X];
    const ty = u32[TEL.TILE_Y];

    $("tel-land").textContent = `${f32[TEL.LAND_PCT].toFixed(1)}%`;
    $("tel-contours").textContent = String(u32[TEL.CONTOUR_CELLS]);
    $("tel-ndvi").textContent = f32[TEL.MEAN_NDVI].toFixed(3);
    $("tel-zxy").textContent = `${z}/${tx}/${ty}`;
    $("tel-hilbert").textContent = tileId.toString();
    $("tel-stars").textContent = String(u32[TEL.STAR_COUNT]);
    $("tel-hops").textContent = `${u32[TEL.ROUTE_LEN]} hubs`;
    $("tel-cost").textContent = `${f32[TEL.ROUTE_COST].toFixed(1)} kly`;
  }

  function drawHilbertInset() {
    const w = miniCanvas.width;
    const h = miniCanvas.height;
    mctx.fillStyle = colors.bed;
    mctx.fillRect(0, 0, w, h);

    if (!wasm) return;

    if (state.mode === 3) {
      $("inset-title").textContent = "PMTiles Hilbert Quadtree";
      const ptr = wasm.get_tile_ptr();
      const t = new Uint32Array(memory.buffer, ptr, 5);
      const dispZ = Math.min(3, Math.max(1, state.tileZ));
      const n = 1 << dispZ;
      const cell = Math.min((w - 20) / n, (h - 20) / n);
      const ox = (w - cell * n) * 0.5;
      const oy = (h - cell * n) * 0.5;

      // Order cells by Hilbert index returned by Blood WASM
      const pts = [];
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const id = wasm.hilbert_tile_id(dispZ, x, y);
          pts.push({ x, y, id });
        }
      }
      pts.sort((a, b) => a.id - b.id);

      mctx.strokeStyle = "rgba(82, 219, 255, 0.20)";
      mctx.lineWidth = 1;
      for (let i = 0; i <= n; i++) {
        mctx.beginPath();
        mctx.moveTo(ox + i * cell, oy);
        mctx.lineTo(ox + i * cell, oy + n * cell);
        mctx.stroke();
        mctx.beginPath();
        mctx.moveTo(ox, oy + i * cell);
        mctx.lineTo(ox + n * cell, oy + i * cell);
        mctx.stroke();
      }
      mctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const cx = ox + (pts[i].x + 0.5) * cell;
        const cy = oy + (pts[i].y + 0.5) * cell;
        if (i === 0) mctx.moveTo(cx, cy);
        else mctx.lineTo(cx, cy);
      }
      mctx.strokeStyle = colors.info;
      mctx.lineWidth = 1.6;
      mctx.stroke();

      // Highlight active center tile
      const hx = Math.floor((t[1] / Math.max(1, 1 << t[0])) * n);
      const hy = Math.floor((t[2] / Math.max(1, 1 << t[0])) * n);
      mctx.fillStyle = "rgba(255, 120, 31, 0.45)";
      mctx.fillRect(ox + hx * cell + 1, oy + hy * cell + 1, cell - 2, cell - 2);
      mctx.strokeStyle = colors.signal;
      mctx.strokeRect(ox + hx * cell + 1, oy + hy * cell + 1, cell - 2, cell - 2);
      // Restore active tile result for telemetry
      wasm.tile_from_lonlat(state.clon, state.clat, state.tileZ);
    } else if (state.mode === 4) {
      $("inset-title").textContent = "A* Hyperlane Profile";
      const rLen = wasm.get_route_len();
      const rPtr = wasm.get_route_ptr();
      const rIds = new Uint32Array(memory.buffer, rPtr, rLen);
      const hxPtr = wasm.get_hub_x_ptr();
      const hzPtr = wasm.get_hub_z_ptr();
      const hx = new Float32Array(memory.buffer, hxPtr, wasm.get_hub_count());
      const hz = new Float32Array(memory.buffer, hzPtr, wasm.get_hub_count());

      mctx.fillStyle = colors.muted;
      mctx.font = "10px JetBrains Mono, monospace";
      mctx.fillText(`PATH: H${state.routeFrom} → H${state.routeTo} (${rLen} hops)`, 12, 18);
      if (rLen > 0) {
        let str = "";
        for (let i = 0; i < rLen; i++) str += (i ? " › " : "") + `H${rIds[i]}`;
        mctx.fillStyle = colors.signal;
        mctx.fillText(str.slice(0, 34), 12, 34);
        if (str.length > 34) mctx.fillText(str.slice(34, 68), 12, 48);
      }
      // Mini star-map cross section
      const pad = 16;
      const sx = (v) => pad + ((v + 52) / 104) * (w - pad * 2);
      const sy = (v) => 56 + ((v + 52) / 104) * (h - 64);
      mctx.strokeStyle = "rgba(82,219,255,0.22)";
      mctx.strokeRect(pad, 56, w - pad * 2, h - 64);
      if (rLen > 1) {
        mctx.beginPath();
        for (let i = 0; i < rLen; i++) {
          const id = rIds[i];
          if (i === 0) mctx.moveTo(sx(hx[id]), sy(hz[id]));
          else mctx.lineTo(sx(hx[id]), sy(hz[id]));
        }
        mctx.strokeStyle = colors.signal;
        mctx.lineWidth = 2;
        mctx.stroke();
      }
      for (let i = 0; i < hx.length; i++) {
        mctx.fillStyle = (i === state.routeFrom || i === state.routeTo) ? colors.ok : "rgba(82,219,255,0.55)";
        mctx.beginPath();
        mctx.arc(sx(hx[i]), sy(hz[i]), (i === state.routeFrom || i === state.routeTo) ? 3.5 : 1.8, 0, Math.PI * 2);
        mctx.fill();
      }
    } else {
      $("inset-title").textContent = "DEM Elevation Cross-Section";
      const elevPtr = wasm.get_elev_ptr();
      const elev = new Float32Array(memory.buffer, elevPtr, gridSize * gridSize);
      const midY = Math.floor(gridSize / 2);
      const seaY = h - 18 - 0.36 * (h - 34);

      mctx.strokeStyle = "rgba(82, 219, 255, 0.25)";
      mctx.setLineDash([3, 3]);
      mctx.beginPath();
      mctx.moveTo(8, seaY);
      mctx.lineTo(w - 8, seaY);
      mctx.stroke();
      mctx.setLineDash([]);

      mctx.beginPath();
      mctx.moveTo(8, h - 18);
      for (let x = 0; x < gridSize; x++) {
        const px = 8 + (x / (gridSize - 1)) * (w - 16);
        const py = h - 18 - elev[midY * gridSize + x] * (h - 34);
        mctx.lineTo(px, py);
      }
      mctx.lineTo(w - 8, h - 18);
      mctx.closePath();
      const grad = mctx.createLinearGradient(0, 14, 0, h - 18);
      grad.addColorStop(0, "rgba(82,219,255,0.45)");
      grad.addColorStop(1, "rgba(82,219,255,0.05)");
      mctx.fillStyle = grad;
      mctx.fill();

      mctx.beginPath();
      for (let x = 0; x < gridSize; x++) {
        const px = 8 + (x / (gridSize - 1)) * (w - 16);
        const py = h - 18 - elev[midY * gridSize + x] * (h - 34);
        if (x === 0) mctx.moveTo(px, py);
        else mctx.lineTo(px, py);
      }
      mctx.strokeStyle = colors.info;
      mctx.lineWidth = 1.6;
      mctx.stroke();

      mctx.fillStyle = colors.muted;
      mctx.font = "9.5px JetBrains Mono, monospace";
      mctx.fillText("SLICE y=50%", 10, 14);
      mctx.fillText("SEA 0.36", w - 58, seaY - 4);
    }
  }

  function drawBackgroundGrid() {
    ctx.fillStyle = colors.bed;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = colors.rule + "6c";
    ctx.lineWidth = 1;
    const step = 48;
    for (let x = (state.panX % step + step) % step; x < W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = (state.panY % step + step) % step; y < H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  }

  function drawCompass(cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = "rgba(148,163,184,0.28)";
    ctx.fillStyle = "rgba(7,9,14,0.72)";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const az = (state.sunAz * Math.PI) / 180;
    const sx = Math.sin(az) * (r - 6);
    const sy = -Math.cos(az) * (r - 6);
    ctx.strokeStyle = colors.signal;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.fillStyle = colors.signal;
    ctx.beginPath();
    ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colors.muted;
    ctx.font = "9px JetBrains Mono, monospace";
    ctx.textAlign = "center";
    ctx.fillText("N", 0, -r - 4);
    ctx.restore();
  }

  function drawRasterMode() {
    copyRgbaToOffscreen();
    const size = Math.min(W, H) * 0.88 * state.viewZoom;
    const dx = (W - size) * 0.5 + state.panX;
    const dy = (H - size) * 0.5 + state.panY;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(offscreen, dx, dy, size, size);

    // Cartographic border + tick marks
    ctx.strokeStyle = "rgba(82, 219, 255, 0.35)";
    ctx.lineWidth = 1.25;
    ctx.strokeRect(dx, dy, size, size);

    ctx.strokeStyle = "rgba(82, 219, 255, 0.12)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gx = dx + (size * i) / 4;
      const gy = dy + (size * i) / 4;
      ctx.beginPath(); ctx.moveTo(gx, dy); ctx.lineTo(gx, dy + size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(dx, gy); ctx.lineTo(dx + size, gy); ctx.stroke();
    }
    ctx.restore();

    drawCompass(W - 44, 44, 22);
    ctx.fillStyle = "rgba(237,242,255,0.82)";
    ctx.font = "600 11px JetBrains Mono, monospace";
    const sub = state.mode === 1 ? ["LAMBERT", "NORMAL RGB", "SLOPE", "RELIEF+N"][state.normalStyle]
      : state.mode === 2 ? ["RGB", "NDVI", "THERMAL IR", "SAR"][state.satBand]
      : `STEP ${state.contourStep.toFixed(2)}`;
    ctx.fillText(`${MODE_META[state.mode].name} · ${sub}`, 16, 24);
  }

  function drawGlobeMode() {
    copyRgbaToOffscreen();
    const size = Math.min(W, H) * 0.92;
    const dx = (W - size) * 0.5;
    const dy = (H - size) * 0.5;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreen, dx, dy, size, size);

    // Project reference city beacons via Blood WASM globe_project
    const pPtr = wasm.get_proj_ptr();
    const pf = new Float32Array(memory.buffer, pPtr, 4);
    const pu = new Uint32Array(memory.buffer, pPtr, 4);

    ctx.font = "600 10px JetBrains Mono, monospace";
    for (let i = 0; i < BEACONS.length; i++) {
      const b = BEACONS[i];
      const vis = wasm.globe_project(b.lon, b.lat, state.clon, state.clat, state.tilt, state.yaw, state.globeZoom);
      if (vis && pu[3]) {
        const sx = dx + (pf[0] * 0.5 + 0.5) * size;
        const sy = dy + (0.5 - pf[1] * 0.5) * size;
        ctx.fillStyle = colors.signal;
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(7,9,14,0.85)";
        ctx.lineWidth = 2;
        ctx.strokeText(b.name, sx + 6, sy + 3);
        ctx.fillStyle = colors.ink;
        ctx.fillText(b.name, sx + 6, sy + 3);
      }
    }

    // Center reticle showing active PMTiles tile lookup
    const cx = W * 0.5;
    const cy = H * 0.5;
    ctx.strokeStyle = "rgba(82, 219, 255, 0.72)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy); ctx.lineTo(cx - 3, cy);
    ctx.moveTo(cx + 3, cy); ctx.lineTo(cx + 10, cy);
    ctx.moveTo(cx, cy - 10); ctx.lineTo(cx, cy - 3);
    ctx.moveTo(cx, cy + 3); ctx.lineTo(cx, cy + 10);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "rgba(237,242,255,0.82)";
    ctx.font = "600 11px JetBrains Mono, monospace";
    ctx.fillText(`ORTHOGRAPHIC GLOBE · LON ${state.clon.toFixed(1)}° LAT ${state.clat.toFixed(1)}° · z${state.tileZ}`, 16, 24);
  }

  function projectGal(x, y, z, scale, cx, cy) {
    const cyaw = Math.cos(state.galYaw);
    const syaw = Math.sin(state.galYaw);
    const ctilt = Math.cos(state.galTilt);
    const stilt = Math.sin(state.galTilt);
    const rx = x * cyaw - z * syaw;
    const rz = x * syaw + z * cyaw;
    const ry = y * ctilt - rz * stilt;
    const depth = y * stilt + rz * ctilt + 135;
    const persp = 130 / Math.max(24, depth);
    return {
      x: cx + rx * scale * persp,
      y: cy + ry * scale * persp,
      p: persp,
    };
  }

  function drawGalaxyMode() {
    const cx = W * 0.5 + state.panX;
    const cy = H * 0.5 + state.panY;
    const scale = (Math.min(W, H) / 118) * state.viewZoom;

    // Optional Voronoi territory backdrop straight from Blood WASM
    if (state.showVoronoi) {
      copyRgbaToOffscreen();
      const s = 104 * scale;
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.translate(cx, cy);
      ctx.scale(1, Math.max(0.32, Math.abs(Math.sin(state.galTilt))));
      ctx.rotate(state.galYaw);
      ctx.drawImage(offscreen, -s * 0.5, -s * 0.5, s, s);
      ctx.restore();
    }

    const starCount = wasm.get_star_count();
    const sx = new Float32Array(memory.buffer, wasm.get_star_x_ptr(), starCount);
    const sy = new Float32Array(memory.buffer, wasm.get_star_y_ptr(), starCount);
    const sz = new Float32Array(memory.buffer, wasm.get_star_z_ptr(), starCount);
    const ss = new Float32Array(memory.buffer, wasm.get_star_size_ptr(), starCount);
    const sc = new Uint32Array(memory.buffer, wasm.get_star_rgba_ptr(), starCount);

    // Galactic core glow
    const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, 44 * state.viewZoom);
    core.addColorStop(0, "rgba(255, 232, 194, 0.50)");
    core.addColorStop(0.45, "rgba(255, 168, 92, 0.14)");
    core.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, 44 * state.viewZoom, 0, Math.PI * 2);
    ctx.fill();

    // Draw barred spiral stars
    for (let i = 0; i < starCount; i++) {
      const p = projectGal(sx[i], sy[i], sz[i], scale, cx, cy);
      const col = sc[i];
      const r = col & 255;
      const g = (col >> 8) & 255;
      const b = (col >> 16) & 255;
      const rad = Math.max(0.8, ss[i] * p.p * 0.95);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(p.x - rad * 0.5, p.y - rad * 0.5, rad, rad);
    }

    const hubCount = wasm.get_hub_count();
    const hx = new Float32Array(memory.buffer, wasm.get_hub_x_ptr(), hubCount);
    const hz = new Float32Array(memory.buffer, wasm.get_hub_z_ptr(), hubCount);
    const hSec = new Uint32Array(memory.buffer, wasm.get_hub_sec_ptr(), hubCount);
    const secCol = new Uint32Array(memory.buffer, wasm.get_sec_rgba_ptr(), wasm.get_sector_count());

    hubScreenPts = [];
    for (let i = 0; i < hubCount; i++) {
      hubScreenPts.push(projectGal(hx[i], 0, hz[i], scale, cx, cy));
    }

    // Hyperlanes
    if (state.showLanes) {
      const ec = wasm.get_edge_count();
      const ea = new Uint32Array(memory.buffer, wasm.get_edge_a_ptr(), ec);
      const eb = new Uint32Array(memory.buffer, wasm.get_edge_b_ptr(), ec);
      ctx.strokeStyle = "rgba(82, 219, 255, 0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < ec; i++) {
        const pa = hubScreenPts[ea[i]];
        const pb = hubScreenPts[eb[i]];
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
      }
      ctx.stroke();
    }

    // Highlight A* shortest-path route
    const rLen = wasm.get_route_len();
    const rIds = new Uint32Array(memory.buffer, wasm.get_route_ptr(), rLen);
    if (rLen > 1) {
      ctx.save();
      ctx.strokeStyle = colors.signal;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < rLen; i++) {
        const p = hubScreenPts[rIds[i]];
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Hubs
    ctx.font = "600 9.5px JetBrains Mono, monospace";
    for (let i = 0; i < hubCount; i++) {
      const p = hubScreenPts[i];
      const scVal = secCol[hSec[i] % secCol.length];
      const isEnd = i === state.routeFrom || i === state.routeTo;
      ctx.fillStyle = isEnd ? colors.ok : `rgb(${scVal & 255},${(scVal >> 8) & 255},${(scVal >> 16) & 255})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isEnd ? 5.2 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      if (isEnd) {
        ctx.strokeStyle = colors.bed;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.fillStyle = isEnd ? colors.ok : "rgba(237,242,255,0.72)";
      ctx.fillText(`H${i}`, p.x + 6, p.y + 3);
    }

    ctx.fillStyle = "rgba(237,242,255,0.82)";
    ctx.font = "600 11px JetBrains Mono, monospace";
    ctx.fillText(`BARRED SPIRAL · ${starCount} STARS · 8 VORONOI SECTORS · A* H${state.routeFrom}→H${state.routeTo}`, 16, 24);
  }

  let framePending=false;
  function scheduleFrame(){
    if(framePending || fieldActive() || atlasMode())return;
    framePending=true;
    requestAnimationFrame(frame);
  }
  function frame(ts) {
    framePending=false;
    if(fieldActive() || atlasMode()){ lastTs=0; return; }
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) * 0.001));
    lastTs = ts;

    fpsAccum += dt;
    fpsFrames++;
    if (fpsAccum >= 0.4) {
      fpsShown = Math.round(fpsFrames / fpsAccum);
      $("bdg-fps").textContent = `${fpsShown} fps`;
      $("tel-fps").textContent = String(fpsShown);
      fpsAccum = 0;
      fpsFrames = 0;
    }

    if (wasm) {
      if (state.mode === 3 && state.autoSpin && !dragging) {
        state.clon += dt * 11.5;
        if (state.clon > 180) state.clon -= 360;
        state.dirty = true;
      }
      if (state.mode === 4 && !dragging && !StudioUI.reduced) {
        state.galYaw += dt * 0.08;
      }
      if (state.dirty) syncWasmAndRender();

      drawBackgroundGrid();
      if (state.mode === 3) drawGlobeMode();
      else if (state.mode === 4) drawGalaxyMode();
      else drawRasterMode();

      $("hud-pill").innerHTML = state.hoverText || `<b>${MODE_META[state.mode].name}</b> · drag to pan/rotate · scroll to zoom`;
    }
    scheduleFrame();
  }

  function bindEvents() {
    window.addEventListener("resize", resize);
    window.addEventListener("studio-motion", () => {
      if (StudioUI.reduced) { state.autoSpin = false; updateUI(); }
    });

    $("scene").onchange=()=>{
      if($("scene").value==="rim" && !survey?.sources.rim){
        $("scene").value=survey?.active?survey.sources.name:"island";
        survey?.sources.openRim(state.mode);
        return;
      }
      state.dirty=true;
      updateUI();
      if(!fieldActive())scheduleFrame();
    };
    document.querySelectorAll(".mode-btn").forEach((b) => {
      b.addEventListener("click", () => {
        if(Number(b.dataset.mode)===2 && $("scene").value==="local" && survey?.sources.local?.values && !survey.sources.local.overlay){
          survey.sources.open(true);return;
        }
        const wasField=fieldActive()||atlasMode();
        state.mode = Number(b.dataset.mode);
        if (wasField && !fieldActive()) scheduleFrame();
        state.panX = 0;
        state.panY = 0;
        state.viewZoom = 1.0;
        state.dirty = true;
        updateUI();
      });
    });

    document.querySelectorAll(".seed-btn").forEach((b) => {
      b.addEventListener("click", () => {
        state.seed = Number(b.dataset.seed);
        if (wasm) wasm.set_seed(state.seed);
        state.dirty = true;
        updateUI();
      });
    });

    $("btn-rand-seed").addEventListener("click", () => {
      state.seed = Math.floor(100 + Math.random() * 9800);
      if (wasm) wasm.set_seed(state.seed);
      state.dirty = true;
      updateUI();
    });

    $("btn-reset").addEventListener("click", () => {
      if(chart){chart.reset();return;}
      if (state.mode===6) { control?.reset(); return; }
      if (fieldActive()) { survey?.reset(); return; }
      Object.assign(state, {
        sunAz: 315, sunEl: 42, contourStep: 0.06, showContours: 1,
        normalStyle: 0, satBand: 0, clon: -40, clat: 24, tilt: 0, yaw: 0,
        globeZoom: 0.92, tileZ: 4, panX: 0, panY: 0, viewZoom: 1.0,
        galYaw: 0, galTilt: 0.55, routeFrom: 2, routeTo: 17,
      });
      $("sl-az").value = "315";
      $("sl-el").value = "42";
      $("sl-contour").value = "0.06";
      $("sl-tilt").value = "0";
      $("sl-yaw").value = "0";
      $("sl-z").value = "4";
      if (wasm) wasm.compute_hyperlane_route(2, 17);
      state.dirty = true;
      updateUI();
    });

    $("sl-az").addEventListener("input", (e) => { state.sunAz = Number(e.target.value); state.dirty = true; updateUI(); });
    $("sl-el").addEventListener("input", (e) => { state.sunEl = Number(e.target.value); state.dirty = true; updateUI(); });
    $("sl-contour").addEventListener("input", (e) => { state.contourStep = Number(e.target.value); state.dirty = true; updateUI(); });
    $("btn-contours").addEventListener("click", () => { state.showContours = state.showContours ? 0 : 1; state.dirty = true; updateUI(); });

    document.querySelectorAll(".nstyle-btn").forEach((b) => {
      b.addEventListener("click", () => { state.normalStyle = Number(b.dataset.nstyle); state.dirty = true; updateUI(); });
    });
    document.querySelectorAll(".band-btn").forEach((b) => {
      b.addEventListener("click", () => { state.satBand = Number(b.dataset.band); state.dirty = true; updateUI(); });
    });

    $("sl-tilt").addEventListener("input", (e) => { state.tilt = Number(e.target.value); state.dirty = true; updateUI(); });
    $("sl-yaw").addEventListener("input", (e) => { state.yaw = Number(e.target.value); state.dirty = true; updateUI(); });
    $("sl-z").addEventListener("input", (e) => { state.tileZ = Number(e.target.value); state.dirty = true; updateUI(); });
    $("btn-spin").addEventListener("click", () => { state.autoSpin = !state.autoSpin; updateUI(); });

    $("btn-voronoi").addEventListener("click", () => { state.showVoronoi = !state.showVoronoi; updateUI(); });
    $("btn-lanes").addEventListener("click", () => { state.showLanes = !state.showLanes; updateUI(); });
    $("btn-reroute").addEventListener("click", () => {
      const a = Math.floor(Math.random() * 20);
      let b = Math.floor(Math.random() * 20);
      if (b === a) b = (a + 7) % 20;
      state.routeFrom = a;
      state.routeTo = b;
      if (wasm) wasm.compute_hyperlane_route(a, b);
      updateTelemetry();
      drawHilbertInset();
    });

    stage.addEventListener("pointerdown", (e) => {
      dragging = true;
      dragStartX = dragLastX = e.clientX;
      dragStartY = dragLastY = e.clientY;
      dragMoved = 0;
      stage.setPointerCapture(e.pointerId);
    });

    stage.addEventListener("pointermove", (e) => {
      const rect = stage.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      if (dragging) {
        const dx = e.clientX - dragLastX;
        const dy = e.clientY - dragLastY;
        dragLastX = e.clientX;
        dragLastY = e.clientY;
        dragMoved += Math.abs(dx) + Math.abs(dy);

        if (state.mode === 3) {
          state.clon -= dx * 0.38;
          state.clat = Math.max(-85, Math.min(85, state.clat + dy * 0.32));
          state.dirty = true;
        } else if (state.mode === 4) {
          state.galYaw += dx * 0.006;
          state.galTilt = Math.max(0.12, Math.min(1.45, state.galTilt + dy * 0.005));
        } else {
          state.panX += dx;
          state.panY += dy;
        }
        return;
      }

      if (!wasm) return;
      if (state.mode <= 2) {
        const size = Math.min(W, H) * 0.88 * state.viewZoom;
        const left = (W - size) * 0.5 + state.panX;
        const top = (H - size) * 0.5 + state.panY;
        const u = (mx - left) / size;
        const v = (my - top) / size;
        if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
          const ev = wasm.sample_elev_at(u, v);
          state.hoverText = `<b>DEM</b> uv(${u.toFixed(2)}, ${v.toFixed(2)}) · elev <b>${ev.toFixed(3)}</b>`;
        } else {
          state.hoverText = "";
        }
      } else if (state.mode === 3) {
        const size = Math.min(W, H) * 0.92;
        const px = ((mx - (W - size) * 0.5) / size) * 2 - 1;
        const py = 1 - ((my - (H - size) * 0.5) / size) * 2;
        const ok = wasm.globe_inverse(px, py, state.clon, state.clat, state.tilt, state.yaw, state.globeZoom);
        if (ok) {
          const pf = new Float32Array(memory.buffer, wasm.get_proj_ptr(), 8);
          state.hoverText = `<b>GLOBE</b> lon <b>${pf[4].toFixed(1)}°</b> lat <b>${pf[5].toFixed(1)}°</b>`;
        } else {
          state.hoverText = "";
        }
      } else {
        state.hoverText = `<b>GALAXY</b> click two hubs to compute A* route · H${state.routeFrom} → H${state.routeTo}`;
      }
    });

    stage.addEventListener("pointerup", (e) => {
      if (!dragging) return;
      dragging = false;
      try { stage.releasePointerCapture(e.pointerId); } catch (_) {}

      // Click in galaxy mode picks closest hub for live A* routing
      if (state.mode === 4 && dragMoved < 8 && wasm && hubScreenPts.length) {
        const rect = stage.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        let best = -1;
        let bestD = 26;
        for (let i = 0; i < hubScreenPts.length; i++) {
          const d = Math.hypot(hubScreenPts[i].x - mx, hubScreenPts[i].y - my);
          if (d < bestD) { bestD = d; best = i; }
        }
        if (best >= 0) {
          if (state.pickStage === 0) {
            state.routeFrom = best;
            state.pickStage = 1;
            $("route-hint").textContent = `Origin H${best} — click target hub`;
          } else {
            state.routeTo = best;
            state.pickStage = 0;
            $("route-hint").textContent = `Click hubs to plot route`;
          }
          wasm.compute_hyperlane_route(state.routeFrom, state.routeTo);
          updateTelemetry();
          drawHilbertInset();
        }
      }
    });

    stage.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      if (state.mode === 3) {
        state.globeZoom = Math.max(0.5, Math.min(2.0, state.globeZoom * factor));
        state.dirty = true;
      } else {
        state.viewZoom = Math.max(0.6, Math.min(3.5, state.viewZoom * factor));
      }
    }, { passive: false });

    window.addEventListener("keydown", (e) => {
      if (e.metaKey || e.altKey || e.ctrlKey || e.target.matches("input,select,textarea") || document.querySelector("dialog[open]"))return;
      if (e.key >= "1" && e.key <= "7") {
        document.querySelector('.mode-btn[data-mode="' + (Number(e.key)-1) + '"]').click();
      } else if (e.key === "r" || e.key === "R") {
        $("btn-reset").click();
      }
    });
  }

  async function boot() {
    await StudioUI.loadFonts();
    resize();
    bindEvents();
    updateUI();

    try {
      const resp = await fetch("map_atlas_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      wasmBytes = bytes.byteLength;

      const mod = await WebAssembly.compile(bytes);
      importCount = WebAssembly.Module.imports(mod).length;
      exportCount = WebAssembly.Module.exports(mod).length;

      const inst = await WebAssembly.instantiate(mod, {});
      wasm = inst.exports;
      memory = wasm.memory;
      gridSize = wasm.get_grid_size();

      wasm.init_atlas(state.seed);
      survey=new FieldSurvey(wasm,mod,(scene,mode)=>{
        $("scene").value=scene;
        state.mode=mode;
        state.dirty=true;
        updateUI();
      });
      control=new SurveyControl(survey);
      const fieldExport=$("export-btn").onclick;
      $("export-btn").onclick=()=>chart?chart.exportDialog():fieldExport();
      $("scene").disabled=false;
      const scene=new URLSearchParams(location.search).get("scene");
      if(state.mode<=2 && scene==="rim"){
        // Skip the regional archives on a direct link. Closing the loader
        // before it succeeds should still open a usable regional survey.
        $("data-dialog").addEventListener("close",updateUI,{once:true});
        survey.sources.openRim(state.mode);
      } else {
        if(scene==="island")$("scene").value="island";
        updateUI();
      }
      syncWasmAndRender();

      $("bdg-wasm").textContent = `${(wasmBytes / 1024).toFixed(1)} KB · ${importCount} imports`;
      $("bdg-wasm").classList.toggle("warn", importCount !== 0);
      $("bdg-exports").textContent = `${exportCount} exports`;
      $("tel-size").textContent = `${wasmBytes.toLocaleString()} B`;
      $("tel-imps").textContent = String(importCount);
      $("tel-exps").textContent = String(exportCount);
      $("tel-grid").textContent = `${gridSize}×${gridSize}`;
      scheduleFrame();
    } catch (err) {
      $("bdg-wasm").textContent = `WASM error: ${err.message}`;
      $("bdg-wasm").classList.remove("ok");
      $("bdg-wasm").classList.add("warn");
      $("map-notice").textContent="Could not load the map. " + err.message;
      $("map-notice").hidden=false;
      console.error(err);
    }
  }

  const MAP_MODES = ["topo", "normal", "satellite", "globe", "galaxy", "lidar", "control"];
  function bmSnapshot() {
    const controls = Array.from(document.querySelectorAll("button, input, select")).map((el, i) => ({
      ref: `@e${i + 1}`,
      id: el.id || null,
      tag: el.tagName.toLowerCase(),
      label: (el.textContent || el.getAttribute("aria-label") || el.id || "").trim().slice(0, 32),
      value: el.matches("input,select") ? el.value : (el.classList.contains("active") ? 1 : 0),
      active: el.classList.contains("active"),
    }));
    return {
      version: "1.0",
      app: "map_atlas_studio",
      mode: state.mode,
      route: MAP_MODES[state.mode] || String(state.mode),
      seed: state.seed,
      wasmLoaded: Boolean(wasm),
      survey: state.mode===6 ? control?.snapshot() : fieldActive() ? survey?.snapshot() : null,
      atlas: chart?.snapshot() ?? null,
      telemetry: {
        land: ($("tel-land") && $("tel-land").textContent) || "",
        contours: ($("tel-contours") && $("tel-contours").textContent) || "",
        tile: state.mode===6 ? $("control-key").textContent : fieldActive() ? $("tile-detail").textContent : chart?.snapshot().tile ?? $("tel-zxy").textContent,
        stars: ($("tel-stars") && $("tel-stars").textContent) || "",
        hops: ($("tel-hops") && $("tel-hops").textContent) || "",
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
    app: "map_atlas_studio",
    snapshot: bmSnapshot,
    compact() {
      const s = bmSnapshot();
      return [`APP ${s.app} route=${s.route} seed=${s.seed}`, ...s.controls.slice(0, 24).map((c) => `${c.ref} ${c.tag} "${c.label}" val=${c.value}${c.active ? " [ON]" : ""}`)].join("\n");
    },
    click(sel) {
      const el = bmResolve(sel);
      if (!el) return { ok: false, status: "ERR_NOT_FOUND" };
      el.click();
      return { ok: true, status: "OK", route: MAP_MODES[state.mode] || String(state.mode) };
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
      const slug=String(mode || "").toLowerCase();
      const idx = typeof mode === "number" ? mode : ({terrain:0,analysis:1,imagery:2}[slug] ?? MAP_MODES.indexOf(slug));
      const btn = document.querySelector(`.mode-btn[data-mode="${idx >= 0 ? idx : mode}"]`);
      if (!btn) return { ok: false, status: "ERR_BAD_ROUTE" };
      btn.click();
      return { ok: true, status: "OK", mode: state.mode, route: MAP_MODES[state.mode] };
    },
    assertState(sel, expected) {
      if (sel === "route" || sel === "mode") {
        const ok = String(state.mode) === String(expected) || MAP_MODES[state.mode] === String(expected).toLowerCase();
        return { ok, actual: MAP_MODES[state.mode], expected };
      }
      if (sel === "seed") return { ok: String(state.seed) === String(expected), actual: state.seed, expected };
      const el = bmResolve(sel);
      if (!el) return { ok: false, status: "ERR_NOT_FOUND" };
      const actual = el.matches("input,select") ? el.value : (el.classList.contains("active") ? 1 : 0);
      return { ok: String(actual) === String(expected), actual, expected };
    },
    mcpTools() {
      return { app: "map_atlas_studio", tools: ["snapshot", "click", "setValue", "navigate", "assertState"] };
    },
  };

  boot();
})();
