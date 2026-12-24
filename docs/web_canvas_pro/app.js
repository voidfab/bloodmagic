(() => {
  "use strict";

  const NODE_STRIDE = 8;
  const CAM_OFF = {
    x: 0, y: 1, zoom: 2, vpW: 3, vpH: 4,
    major: 10, minor: 11, minorA: 12, lodLvl: 13,
    hasSel: 14, selX: 15, selY: 16, selW: 17, selH: 18,
    snapXOn: 19, snapXPos: 20, snapXFrom: 21, snapXTo: 22,
    snapYOn: 23, snapYPos: 24, snapYFrom: 25, snapYTo: 26,
    visCount: 27, totalCount: 28, selCount: 29,
  };

  const KIND_LABELS = ["CARD", "FRAME", "NOTE", "NODE"];
  const HANDLE_CURSORS = {
    11: "nwse-resize", 12: "ns-resize", 13: "nesw-resize", 14: "ew-resize",
    15: "nwse-resize", 16: "ns-resize", 17: "nesw-resize", 18: "ew-resize",
  };
  const p = StudioUI.palette;
  const NEW_COLORS = [p.secondary, p.info, p.ok, p.warn, p.fault, p.muted]
    .map(hex => parseInt(hex.slice(1) + "ff", 16));
  // The compiled presets use packed RGBA. Map their known colors at paint
  // time so custom colors and the undo history remain intact.
  const SWATCHES = new Map([
    [0x3b82f6ff, p.info], [0x60a5faff, p.secondary], [0x38bdf8ff, p.info],
    [0xfbbf24ff, p.warn], [0x10b981ff, p.ok], [0x34d399ff, p.ok],
    [0x2dd4bfff, p.ok], [0x818cf8ff, p.secondary], [0x8b5cf6ff, p.muted],
    [0xa78bfaff, p.muted], [0xf472b6ff, p.fault], [0xfb7185ff, p.fault],
    [0xf59e0bff, p.warn], [0xf97316ff, p.fault], [0xfb923cff, p.warn],
    [0xfde047ff, p.warn], [0x0ea5e9ff, p.info], [0x5b8affff, p.secondary]
  ]);

  const canvas = document.getElementById("viewport");
  const ctx = canvas.getContext("2d");
  const minimap = document.getElementById("minimap");
  const mctx = minimap.getContext("2d");

  const elBadge = document.getElementById("wasm-badge");
  const elVis = document.getElementById("t-vis");
  const elPct = document.getElementById("t-pct");
  const elZoom = document.getElementById("t-zoom");
  const elLod = document.getElementById("t-lod");
  const elSel = document.getElementById("t-sel");
  const elCur = document.getElementById("t-cur");
  const elSnapWrap = document.getElementById("t-snap-wrap");
  const elSnap = document.getElementById("t-snap");
  const elFps = document.getElementById("t-fps");
  const elMRatio = document.getElementById("m-ratio");

  const btnSelect = document.getElementById("btn-select");
  const btnPan = document.getElementById("btn-pan");
  const btnSnap = document.getElementById("btn-snap");
  const btnAdd = document.getElementById("btn-add");
  const btnDup = document.getElementById("btn-dup");
  const btnUndo = document.getElementById("btn-undo");
  const btnDel = document.getElementById("btn-del");
  const btnPreset0 = document.getElementById("btn-preset-0");
  const btnPreset1 = document.getElementById("btn-preset-1");
  const btnFit = document.getElementById("btn-fit");

  let wasm = null;
  let memBuf = null;
  let camF32 = null;
  let camU32 = null;
  let nodeF32 = null;
  let nodeU32 = null;
  let nodeI32 = null;

  let viewScale = 1;
  let dpr = 1;
  let vpW = window.innerWidth;
  let vpH = window.innerHeight;
  let tool = "select";
  let snapEnabled = true;
  let spaceHeld = false;
  let activePreset = 0;
  let colorCursor = 0;

  let interaction = null; // { kind: 'pan'|'drag'|'marquee', startX, startY, lastX, lastY, curX, curY, vx, vy, lastT, handle }
  let cursorSX = vpW * 0.5;
  let cursorSY = vpH * 0.5;
  let lastFrameT = performance.now();
  let fpsSmooth = 60;

  function refreshViews() {
    if (!wasm) return;
    if (wasm.memory.buffer !== memBuf) {
      memBuf = wasm.memory.buffer;
      const cPtr = wasm.get_camera_ptr();
      const nPtr = wasm.get_nodes_ptr();
      camF32 = new Float32Array(memBuf, cPtr, 48);
      camU32 = new Uint32Array(memBuf, cPtr, 48);
      nodeF32 = new Float32Array(memBuf, nPtr, 256 * NODE_STRIDE);
      nodeU32 = new Uint32Array(memBuf, nPtr, 256 * NODE_STRIDE);
      nodeI32 = new Int32Array(memBuf, nPtr, 256 * NODE_STRIDE);
    }
  }

  function resize() {
    // The WASM camera stops at 8% zoom. Keep all 240 stress nodes
    // reachable in Fit mode, then invert this scale for pointer input.
    viewScale = Math.min(1, window.innerWidth / 420);
    dpr = Math.min(window.devicePixelRatio || 1, 2) * viewScale;
    vpW = window.innerWidth / viewScale;
    vpH = window.innerHeight / viewScale;
    canvas.width = Math.round(vpW * dpr);
    canvas.height = Math.round(vpH * dpr);
    if (wasm) {
      wasm.set_viewport(vpW, vpH);
      refreshViews();
    }
  }

  function frameBoard() {
    if (vpW > 1230 && vpH > 750) return;
    const compact = vpW <= 610;
    const zoom = Math.max(.18, Math.min(.88,
      vpW / (compact ? 494 : 1460), (vpH - 205) / (compact ? 660 : 620)));
    wasm.zoom_at(vpW / 2, vpH / 2, zoom / camF32[CAM_OFF.zoom]);
    const cx = compact ? 200 : 150;
    wasm.pan_by((camF32[CAM_OFF.x] - cx) * zoom, camF32[CAM_OFF.y] * zoom + (compact ? 28 : 0));
  }

  function setTool(next) {
    tool = next;
    btnSelect.classList.toggle("active", tool === "select");
    btnPan.classList.toggle("active", tool === "pan");
    canvas.style.cursor = tool === "pan" ? "grab" : "default";
  }

  function panelPath(c, x, y, w, h, r) {
    c.beginPath();
    StudioUI.panelPath(c, x, y, w, h, r);
  }

  function w2s(wx, wy, cx, cy, z) {
    return [(wx - cx) * z + vpW * 0.5, (wy - cy) * z + vpH * 0.5];
  }

  function drawGrid(cx, cy, z, major, minor, minorAlpha) {
    const left = cx - (vpW * 0.5) / z;
    const right = cx + (vpW * 0.5) / z;
    const top = cy - (vpH * 0.5) / z;
    const bottom = cy + (vpH * 0.5) / z;

    ctx.lineWidth = 1;
    if (minor * z >= 10) {
      ctx.strokeStyle = p.rule;
      ctx.globalAlpha = minorAlpha * .32;
      ctx.beginPath();
      const sx0 = Math.floor(left / minor) * minor;
      for (let x = sx0; x <= right; x += minor) {
        const px = Math.round((x - cx) * z + vpW * 0.5) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, vpH);
      }
      const sy0 = Math.floor(top / minor) * minor;
      for (let y = sy0; y <= bottom; y += minor) {
        const py = Math.round((y - cy) * z + vpH * 0.5) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(vpW, py);
      }
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
    ctx.strokeStyle = p.rule + "aa";
    ctx.beginPath();
    const mx0 = Math.floor(left / major) * major;
    for (let x = mx0; x <= right; x += major) {
      const px = Math.round((x - cx) * z + vpW * 0.5) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, vpH);
    }
    const my0 = Math.floor(top / major) * major;
    for (let y = my0; y <= bottom; y += major) {
      const py = Math.round((y - cy) * z + vpH * 0.5) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(vpW, py);
    }
    ctx.stroke();

    // World origin crosshair
    const [ox, oy] = w2s(0, 0, cx, cy, z);
    ctx.strokeStyle = p.edge + "60";
    ctx.beginPath();
    ctx.moveTo(Math.round(ox) + 0.5, 0);
    ctx.lineTo(Math.round(ox) + 0.5, vpH);
    ctx.moveTo(0, Math.round(oy) + 0.5);
    ctx.lineTo(vpW, Math.round(oy) + 0.5);
    ctx.stroke();
  }

  function renderNodes(cx, cy, z, total) {
    const order = [];
    for (let i = 0; i < total; i++) {
      const b = i * NODE_STRIDE;
      if ((nodeU32[b + 7] & 1) === 0) continue; // Culled by Blood WASM!
      order.push(i);
    }
    order.sort((a, b) => nodeI32[a * NODE_STRIDE + 4] - nodeI32[b * NODE_STRIDE + 4]);

    for (const i of order) {
      const b = i * NODE_STRIDE;
      const wx = nodeF32[b];
      const wy = nodeF32[b + 1];
      const ww = nodeF32[b + 2];
      const wh = nodeF32[b + 3];
      const packed = nodeU32[b + 5];
      const id = packed & 0xffff;
      const kind = (packed >>> 16) & 0xff;
      const packedColor = nodeU32[b + 6];
      const color = SWATCHES.get(packedColor) || "#" + (packedColor >>> 8).toString(16).padStart(6, "0");
      const selected = (nodeU32[b + 7] & 2) !== 0;

      const sx = (wx - cx) * z + vpW * 0.5;
      const sy = (wy - cy) * z + vpH * 0.5;
      const sw = ww * z;
      const sh = wh * z;

      if (kind === 1) {
        panelPath(ctx, sx, sy, sw, sh, Math.min(12, 12 * z));
        ctx.fillStyle = p.face + "df";
        ctx.fill();
        ctx.lineWidth = selected ? 1.8 : 1;
        ctx.strokeStyle = selected ? p.signal : p.rule;
        ctx.stroke();
        if (sw > 62 && sh > 32) {
          ctx.fillStyle = color;
          ctx.font = `600 ${Math.max(10, Math.min(16, 16 * z))}px "IBM Plex Sans Condensed", sans-serif`;
          ctx.fillText(`FRAME #${id}`, sx + 10, sy + Math.max(14, 18 * Math.min(1, z)));
        }
      } else if (kind === 3) {
        ctx.beginPath();
        ctx.ellipse(sx + sw * 0.5, sy + sh * 0.5, sw * 0.5, sh * 0.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = color + "11";
        ctx.fill();
        ctx.lineWidth = selected ? 2 : 1.25;
        ctx.strokeStyle = selected ? p.signal : color + "aa";
        ctx.stroke();
        if (sw > 52 && sh > 28) {
          ctx.fillStyle = p.ink;
          ctx.font = `500 ${Math.max(10, Math.min(12, 11 * z))}px JetBrains Mono, monospace`;
          ctx.textAlign = "center";
          ctx.fillText(`#${id}`, sx + sw * 0.5, sy + sh * 0.5 + 4);
          ctx.textAlign = "left";
        }
      } else {
        panelPath(ctx, sx, sy, sw, sh, Math.min(10, 9 * z));
        ctx.fillStyle = kind === 2 ? color + "15" : p.raised;
        ctx.fill();
        ctx.lineWidth = selected ? 1.8 : 1;
        ctx.strokeStyle = selected ? p.signal : p.rule;
        ctx.stroke();

        if (sw > 66 && sh > 26) {
          ctx.fillStyle = color;
          ctx.fillRect(sx + sw - 14, sy + 9, 5, 5);
          ctx.fillStyle = p.ink;
          ctx.font = `600 ${Math.max(11, Math.min(15, 16 * z))}px "IBM Plex Sans Condensed", sans-serif`;
          ctx.fillText(`${KIND_LABELS[kind] || "CARD"} ${id}`, sx + 8, sy + Math.max(16, 22 * Math.min(1, z)), sw - 28);
          if (sh > 48) {
            ctx.fillStyle = p.muted;
            ctx.font = `400 ${Math.max(9, Math.min(11, 10 * z))}px JetBrains Mono, monospace`;
            ctx.fillText(`${Math.round(ww)}×${Math.round(wh)}`, sx + 8, sy + Math.max(30, 38 * Math.min(1, z)), sw - 16);
          }
        }
      }
    }
  }

  function renderSelectionAndGuides(cx, cy, z) {
    // Smart snap guides from WASM
    const sxOn = camU32[CAM_OFF.snapXOn] !== 0;
    const syOn = camU32[CAM_OFF.snapYOn] !== 0;
    if (sxOn || syOn) {
      ctx.save();
      ctx.strokeStyle = p.warn;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      if (sxOn) {
        const [gx] = w2s(camF32[CAM_OFF.snapXPos], 0, cx, cy, z);
        const [, gy0] = w2s(0, camF32[CAM_OFF.snapXFrom], cx, cy, z);
        const [, gy1] = w2s(0, camF32[CAM_OFF.snapXTo], cx, cy, z);
        ctx.beginPath();
        ctx.moveTo(Math.round(gx) + 0.5, gy0 - 18);
        ctx.lineTo(Math.round(gx) + 0.5, gy1 + 18);
        ctx.stroke();
      }
      if (syOn) {
        const [, gy] = w2s(0, camF32[CAM_OFF.snapYPos], cx, cy, z);
        const [gx0] = w2s(camF32[CAM_OFF.snapYFrom], 0, cx, cy, z);
        const [gx1] = w2s(camF32[CAM_OFF.snapYTo], 0, cx, cy, z);
        ctx.beginPath();
        ctx.moveTo(gx0 - 18, Math.round(gy) + 0.5);
        ctx.lineTo(gx1 + 18, Math.round(gy) + 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Multi-select union bbox + 8 transform handles
    if (camU32[CAM_OFF.hasSel] !== 0) {
      const [x, y] = w2s(camF32[CAM_OFF.selX], camF32[CAM_OFF.selY], cx, cy, z);
      const w = camF32[CAM_OFF.selW] * z;
      const h = camF32[CAM_OFF.selH] * z;
      ctx.fillStyle = p.signal + "0c";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = p.signal;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, h);

      const handles = [
        [x, y], [x + w * 0.5, y], [x + w, y], [x + w, y + h * 0.5],
        [x + w, y + h], [x + w * 0.5, y + h], [x, y + h], [x, y + h * 0.5],
      ];
      for (const [hx, hy] of handles) {
        ctx.fillStyle = p.bed;
        ctx.strokeStyle = p.signal;
        ctx.lineWidth = 1.5;
        ctx.fillRect(hx - 4, hy - 4, 8, 8);
        ctx.strokeRect(hx - 4, hy - 4, 8, 8);
      }

      const label = `${Math.round(camF32[CAM_OFF.selW])} × ${Math.round(camF32[CAM_OFF.selH])}`;
      ctx.font = "600 10px JetBrains Mono, monospace";
      const tw = ctx.measureText(label).width + 10;
      const lx = x + w * 0.5 - tw * 0.5;
      const ly = y + h + 8;
      panelPath(ctx, lx, ly, tw, 17, 4);
      ctx.fillStyle = p.signal;
      ctx.fill();
      ctx.fillStyle = p.inverse;
      ctx.fillText(label, lx + 5, ly + 12);
    }

    // Marquee selection box
    if (interaction && interaction.kind === "marquee") {
      const mx = Math.min(interaction.startX, interaction.curX);
      const my = Math.min(interaction.startY, interaction.curY);
      const mw = Math.abs(interaction.curX - interaction.startX);
      const mh = Math.abs(interaction.curY - interaction.startY);
      ctx.fillStyle = p.signal + "18";
      ctx.strokeStyle = p.signal;
      ctx.lineWidth = 1;
      ctx.fillRect(mx, my, mw, mh);
      ctx.strokeRect(mx, my, mw, mh);
    }
  }

  function renderMinimap(cx, cy, z, total) {
    const mw = minimap.width;
    const mh = minimap.height;
    mctx.clearRect(0, 0, mw, mh);
    if (total === 0) return;

    let minX = cx - (vpW * 0.5) / z;
    let maxX = cx + (vpW * 0.5) / z;
    let minY = cy - (vpH * 0.5) / z;
    let maxY = cy + (vpH * 0.5) / z;
    for (let i = 0; i < total; i++) {
      const b = i * NODE_STRIDE;
      minX = Math.min(minX, nodeF32[b]);
      minY = Math.min(minY, nodeF32[b + 1]);
      maxX = Math.max(maxX, nodeF32[b] + nodeF32[b + 2]);
      maxY = Math.max(maxY, nodeF32[b + 1] + nodeF32[b + 3]);
    }
    const pad = 120;
    minX -= pad; minY -= pad; maxX += pad; maxY += pad;
    const scale = Math.min((mw - 12) / (maxX - minX), (mh - 12) / (maxY - minY));
    const ox = (mw - (maxX - minX) * scale) * 0.5;
    const oy = (mh - (maxY - minY) * scale) * 0.5;

    for (let i = 0; i < total; i++) {
      const b = i * NODE_STRIDE;
      const vis = (nodeU32[b + 7] & 1) !== 0;
      const sel = (nodeU32[b + 7] & 2) !== 0;
      const x = ox + (nodeF32[b] - minX) * scale;
      const y = oy + (nodeF32[b + 1] - minY) * scale;
      const w = Math.max(2, nodeF32[b + 2] * scale);
      const h = Math.max(2, nodeF32[b + 3] * scale);
      mctx.fillStyle = sel ? p.signal : vis ? p.muted : p.rule;
      mctx.fillRect(x, y, w, h);
    }

    const vx = ox + (cx - (vpW * 0.5) / z - minX) * scale;
    const vy = oy + (cy - (vpH * 0.5) / z - minY) * scale;
    const vw = (vpW / z) * scale;
    const vh = (vpH / z) * scale;
    mctx.strokeStyle = p.ink;
    mctx.lineWidth = 2;
    mctx.strokeRect(vx, vy, vw, vh);
  }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameT) / 1000));
    lastFrameT = now;
    fpsSmooth = fpsSmooth * 0.9 + (1 / dt) * 0.1;

    if (wasm) {
      wasm.step_frame(dt);
      refreshViews();

      const cx = camF32[CAM_OFF.x];
      const cy = camF32[CAM_OFF.y];
      const z = camF32[CAM_OFF.zoom];
      const major = camF32[CAM_OFF.major];
      const minor = camF32[CAM_OFF.minor];
      const minorA = camF32[CAM_OFF.minorA];
      const vis = camU32[CAM_OFF.visCount];
      const total = camU32[CAM_OFF.totalCount];
      const sel = camU32[CAM_OFF.selCount];

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = p.bed;
      ctx.fillRect(0, 0, vpW, vpH);

      drawGrid(cx, cy, z, major, minor, minorA);
      renderNodes(cx, cy, z, total);
      renderSelectionAndGuides(cx, cy, z);
      ctx.restore();

      renderMinimap(cx, cy, z, total);

      const culledPct = total > 0 ? Math.round(((total - vis) / total) * 100) : 0;
      elVis.textContent = `${vis}/${total}`;
      elPct.textContent = `(${culledPct}% culled)`;
      elMRatio.textContent = `${vis}/${total}`;
      elZoom.textContent = `${Math.round(z * 100)}%`;
      elLod.textContent = major >= 1 ? `${major.toFixed(0)}u` : major.toFixed(2);
      elSel.textContent = `${sel}`;
      const wx = wasm.screen_to_world_x(cursorSX);
      const wy = wasm.screen_to_world_y(cursorSY);
      elCur.textContent = `${Math.round(wx)}, ${Math.round(wy)}`;
      const sxOn = camU32[CAM_OFF.snapXOn] !== 0;
      const syOn = camU32[CAM_OFF.snapYOn] !== 0;
      if (sxOn || syOn) {
        elSnapWrap.style.display = "inline";
        elSnap.textContent = sxOn && syOn ? "X+Y" : sxOn ? "X" : "Y";
      } else {
        elSnapWrap.style.display = "none";
      }
      elFps.textContent = `${Math.round(fpsSmooth)}`;
    }
    requestAnimationFrame(frame);
  }

  // Pointer & wheel interaction
  canvas.addEventListener("pointerdown", (e) => {
    if (!wasm) return;
    canvas.setPointerCapture(e.pointerId);
    const sx = e.clientX / viewScale;
    const sy = e.clientY / viewScale;
    cursorSX = sx;
    cursorSY = sy;
    const now = performance.now();

    if (tool === "pan" || spaceHeld || e.button === 1) {
      interaction = { kind: "pan", startX: sx, startY: sy, lastX: sx, lastY: sy, vx: 0, vy: 0, lastT: now };
      canvas.style.cursor = "grabbing";
      return;
    }
    const mode = wasm.begin_drag(sx, sy, e.shiftKey ? 1 : 0);
    refreshViews();
    if (mode > 0) {
      interaction = { kind: "drag", startX: sx, startY: sy, handle: mode };
      canvas.style.cursor = HANDLE_CURSORS[mode] || "move";
    } else {
      if (!e.shiftKey) wasm.clear_selection();
      interaction = { kind: "marquee", startX: sx, startY: sy, curX: sx, curY: sy };
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!wasm) return;
    const sx = e.clientX / viewScale;
    const sy = e.clientY / viewScale;
    cursorSX = sx;
    cursorSY = sy;
    if (!interaction) return;

    if (interaction.kind === "pan") {
      const dx = sx - interaction.lastX;
      const dy = sy - interaction.lastY;
      const now = performance.now();
      const dt = Math.max(0.004, (now - interaction.lastT) / 1000);
      interaction.vx = interaction.vx * 0.55 + (dx / dt) * 0.45;
      interaction.vy = interaction.vy * 0.55 + (dy / dt) * 0.45;
      interaction.lastX = sx;
      interaction.lastY = sy;
      interaction.lastT = now;
      wasm.pan_by(dx, dy);
    } else if (interaction.kind === "drag") {
      wasm.update_drag(sx, sy, snapEnabled ? 1 : 0);
    } else if (interaction.kind === "marquee") {
      interaction.curX = sx;
      interaction.curY = sy;
      wasm.marquee_select(interaction.startX, interaction.startY, sx, sy, e.shiftKey ? 1 : 0);
    }
    refreshViews();
  });

  function finishPointer(e) {
    if (!interaction || !wasm) return;
    if (interaction.kind === "pan") {
      if (StudioUI.reduced) wasm.pan_release(0, 0);
      else wasm.pan_release(interaction.vx, interaction.vy);
      canvas.style.cursor = tool === "pan" || spaceHeld ? "grab" : "default";
    } else if (interaction.kind === "drag") {
      wasm.end_drag();
      canvas.style.cursor = "default";
    }
    try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    interaction = null;
  }

  canvas.addEventListener("pointerup", finishPointer);
  canvas.addEventListener("pointercancel", finishPointer);

  canvas.addEventListener("wheel", (e) => {
    if (!wasm) return;
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * 0.0022);
    wasm.zoom_at(e.clientX / viewScale, e.clientY / viewScale, factor);
    refreshViews();
  }, { passive: false });

  // Toolbar buttons
  btnSelect.addEventListener("click", () => setTool("select"));
  btnPan.addEventListener("click", () => setTool("pan"));
  btnSnap.addEventListener("click", () => {
    snapEnabled = !snapEnabled;
    btnSnap.classList.toggle("active", snapEnabled);
  });
  btnAdd.addEventListener("click", () => {
    if (!wasm) return;
    const wx = wasm.screen_to_world_x(vpW * 0.5) - 90 + (colorCursor % 4) * 18;
    const wy = wasm.screen_to_world_y(vpH * 0.5) - 54 + (colorCursor % 3) * 18;
    wasm.add_node(wx, wy, 180, 108, colorCursor % 4 === 3 ? 3 : 0, NEW_COLORS[colorCursor % NEW_COLORS.length]);
    colorCursor++;
    refreshViews();
  });
  btnDup.addEventListener("click", () => { if (wasm) { wasm.duplicate_selected(); refreshViews(); } });
  btnUndo.addEventListener("click", () => { if (wasm) { wasm.undo(); refreshViews(); } });
  btnDel.addEventListener("click", () => { if (wasm) { wasm.delete_selected(); refreshViews(); } });
  btnFit.addEventListener("click", () => { if (wasm) { wasm.fit_all(); refreshViews(); } });
  document.getElementById("btn-out").onclick = () => wasm?.zoom_at(vpW / 2, vpH / 2, .8);
  document.getElementById("btn-in").onclick = () => wasm?.zoom_at(vpW / 2, vpH / 2, 1.25);

  function selectPreset(p) {
    if (!wasm) return;
    activePreset = p;
    btnPreset0.classList.toggle("active", p === 0);
    btnPreset1.classList.toggle("active", p === 1);
    wasm.load_preset(p);
    refreshViews();
    if (p === 0) frameBoard();
  }
  btnPreset0.addEventListener("click", () => selectPreset(0));
  btnPreset1.addEventListener("click", () => selectPreset(1));

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && !spaceHeld) {
      spaceHeld = true;
      canvas.style.cursor = "grab";
    } else if (e.key === "v" || e.key === "V") {
      setTool("select");
    } else if (e.key === "h" || e.key === "H") {
      setTool("pan");
    } else if (e.key === "s" || e.key === "S") {
      snapEnabled = !snapEnabled;
      btnSnap.classList.toggle("active", snapEnabled);
    } else if (e.key === "f" || e.key === "F") {
      if (wasm) wasm.fit_all();
    } else if (e.key === "n" || e.key === "N") {
      btnAdd.click();
    } else if (e.key === "p" || e.key === "P") {
      selectPreset(activePreset === 0 ? 1 : 0);
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (wasm) wasm.undo();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
      e.preventDefault();
      if (wasm) wasm.duplicate_selected();
    } else if (e.key === "Backspace" || e.key === "Delete") {
      if (wasm) wasm.delete_selected();
    }
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "Space") {
      spaceHeld = false;
      canvas.style.cursor = tool === "pan" ? "grab" : "default";
    }
  });
  window.addEventListener("resize", resize);

  async function boot() {
    await StudioUI.loadFonts();
    resize();
    const res = await fetch("canvas_pro.wasm");
    const bytes = await res.arrayBuffer();
    const kb = (bytes.byteLength / 1024).toFixed(1);
    const { instance } = await WebAssembly.instantiate(bytes, {});
    wasm = instance.exports;
    wasm.init_canvas(vpW, vpH);
    refreshViews();
    frameBoard();
    elBadge.textContent = `${kb} KB · 0 imports`;
    requestAnimationFrame(frame);
  }

  boot().catch((err) => {
    elBadge.textContent = "wasm error";
    elBadge.style.color = p.fault;
    console.error(err);
  });
})();
