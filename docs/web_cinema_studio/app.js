(() => {
  "use strict";
  const colors = StudioUI.palette;

  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const ctx = stage.getContext("2d");
  const ptMini = $("pt-mini");
  const ptMiniCtx = ptMini.getContext("2d");
  const beatsCanvas = $("tl-beats");
  const bctx = beatsCanvas.getContext("2d");
  const tlTrack = $("tl-track");
  const tlPlayhead = $("tl-playhead");

  const ptOff = document.createElement("canvas");
  const ptOffCtx = ptOff.getContext("2d");
  let ptImageData = null;

  const TEL = {
    FRAME: 0,
    TC_HH: 1,
    TC_MM: 2,
    TC_SS: 3,
    TC_FF: 4,
    SHOT: 5,
    SHOT_U: 6,
    TRANS_KIND: 7,
    TRANS_ALPHA: 8,
    CAM_MODE: 9,
    BAR: 10,
    BEAT_IN_BAR: 11,
    BEAT_PHASE: 12,
    BAR_PHASE: 13,
    ONSET_ENV: 14,
    COVERAGE: 15,
    GROUND_ERR: 16,
    KEY_FILL: 17,
    CONTRAST: 18,
    FOCUS_DIST: 19,
    COC_SPHERE: 20,
    COC_MONO: 21,
    FOV: 22,
    BBOX_X0: 23,
    BBOX_Y0: 24,
    BBOX_X1: 25,
    BBOX_Y1: 26,
    TRI_COUNT: 27,
    LINE_COUNT: 28,
    PT_SPP: 29,
    AUDIT_PASS: 30,
    FPS: 31,
  };

  const SHOTS = [
    { name: "S1 DOLLY", cam: "DOLLY", sub: "Wide low push-in — establishing monolith, sphere & torus" },
    { name: "S2 ORBIT", cam: "ORBIT", sub: "Smooth arc sweep — GGX specular highlights across 3-point rig" },
    { name: "S3 RACK FOCUS", cam: "RACK FOCUS", sub: "Thin-lens pull from foreground sphere to rear monolith" },
    { name: "S4 DUTCH ARC", cam: "ORBIT", sub: "Elevated crane arc tightening framing coverage onto torus" },
    { name: "S5 PULLBACK", cam: "DOLLY", sub: "Symmetrical pullback looping seamlessly to Shot 1" },
  ];

  const TRANS_NAMES = ["CUT", "CROSSFADE", "WIPE", "DIP TO BLACK"];
  const AUDIT_LABELS = ["Subtitle / Scrim", "Key Cyan / Panel", "Torus Amber / Stage", "Mint Badge / Card", "Dim Label / Bar"];

  let wasm = null;
  let memory = null;
  let ptSize = 64;
  let duration = 20.0;
  let wasmBytes = 0;
  let importCount = 0;
  let exportCount = 0;
  const decoder = new TextDecoder();

  const ui = {
    playing: !StudioUI.reduced,
    fps: 60,
    bpm: 120,
    keyAz: 38,
    keyEl: 44,
    fillRatio: 0.34,
    wireMode: 1,
    ptStage: StudioUI.initialMode(2) === 1,
    ptInspector: true,
    orbitYaw: 0,
    orbitPitch: 0,
    zoom: 1.0,
    srtOpen: false,
  };

  let W = 1280;
  let H = 800;
  let dpr = 1;
  let dragging = false;
  let dragX = 0;
  let dragY = 0;
  let scrubbing = false;
  let lastTs = 0;
  let fpsAccum = 0;
  let fpsFrames = 0;
  let lastSrt = "";
  let lastDrawnSpp = -1;

  function resize() {
    const rect = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(320, Math.round(rect.width));
    H = Math.max(240, Math.round(rect.height));
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBeatTicks();
  }

  function drawBeatTicks() {
    const r = tlTrack.getBoundingClientRect();
    const tw = Math.max(300, Math.round(r.width));
    beatsCanvas.width = tw;
    beatsCanvas.height = 44;
    bctx.clearRect(0, 0, tw, 44);
    const totalBeats = (duration * ui.bpm) / 60;
    for (let i = 0; i <= Math.floor(totalBeats); i++) {
      const x = (i / totalBeats) * tw;
      const isBar = i % 4 === 0;
      bctx.strokeStyle = isBar ? "rgba(255, 120, 31, 0.34)" : "rgba(82, 219, 255, 0.14)";
      bctx.lineWidth = isBar ? 1.5 : 1;
      bctx.beginPath();
      bctx.moveTo(x, isBar ? 0 : 28);
      bctx.lineTo(x, 44);
      bctx.stroke();
    }
  }

  function updateButtons() {
    $("btn-play").textContent = ui.playing ? "PAUSE " : "PLAY ";
    const kbd = document.createElement("kbd");
    kbd.textContent = "SPACE";
    $("btn-play").appendChild(kbd);
    $("btn-play").classList.toggle("active", ui.playing);

    document.querySelectorAll(".wire-btn").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.wire) === ui.wireMode);
    });
    document.querySelectorAll(".fps-btn").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.fps) === ui.fps);
    });
    $("btn-pt-stage").classList.toggle("active", ui.ptStage);
    $("btn-srt").classList.toggle("active", ui.srtOpen);
    $("srt-drawer").classList.toggle("hidden", !ui.srtOpen);

    $("val-bpm").textContent = String(ui.bpm);
    $("val-kaz").textContent = `${Math.round(ui.keyAz)}°`;
    $("val-kel").textContent = `${Math.round(ui.keyEl)}°`;
    $("val-fill").textContent = ui.fillRatio.toFixed(2);

    $("tab-pt").classList.toggle("active", ui.ptInspector);
    $("tab-oklch").classList.toggle("active", !ui.ptInspector);
    $("pane-pt").classList.toggle("hidden", !ui.ptInspector);
    $("pane-oklch").classList.toggle("hidden", ui.ptInspector);
  }

  function renderAuditTable() {
    if (!wasm) return;
    const rows = wasm.get_audit_rows();
    const ptr = wasm.get_audit_ptr();
    const f = new Float32Array(memory.buffer, ptr, rows * 8);
    const u = new Uint32Array(memory.buffer, ptr, rows * 8);
    const host = $("audit-table");
    host.innerHTML = "";
    let passCount = 0;
    for (let i = 0; i < rows; i++) {
      const o = i * 8;
      const L = f[o];
      const C = f[o + 1];
      const Hdeg = f[o + 2];
      const cr = f[o + 3];
      const aa = u[o + 4];
      const aaa = u[o + 5];
      const fg = u[o + 6];
      if (aa) passCount++;
      const r = fg & 255;
      const g = (fg >> 8) & 255;
      const b = (fg >> 16) & 255;

      const row = document.createElement("div");
      row.className = "audit-row";
      row.innerHTML = `
        <span class="swatch" style="background:rgb(${r},${g},${b});"></span>
        <div>
          <div style="color:var(--ink);font-weight:600;">${AUDIT_LABELS[i] || `Token ${i}`}</div>
          <div style="color:var(--ink-mute);">oklch(${L.toFixed(2)} ${C.toFixed(2)} ${Hdeg.toFixed(0)}°)</div>
        </div>
        <div style="text-align:right;">
          <div style="color:var(--ink);font-weight:700;">${cr.toFixed(1)}:1</div>
          <div class="audit-pass">${aaa ? "AAA" : aa ? "AA" : "FAIL"}</div>
        </div>
      `;
      host.appendChild(row);
    }
    $("oklch-summary").textContent = `${passCount}/${rows} AA`;
  }

  function refreshSrt() {
    if (!wasm) return;
    const len = wasm.get_srt_len();
    const ptr = wasm.get_srt_ptr();
    lastSrt = decoder.decode(new Uint8Array(memory.buffer, ptr, len));
    $("srt-pre").textContent = lastSrt;
  }

  function syncPtTexture(spp) {
    if (!wasm || spp === lastDrawnSpp) return;
    lastDrawnSpp = spp;
    const ptr = wasm.get_pt_rgba_ptr();
    const view = new Uint8ClampedArray(memory.buffer, ptr, ptSize * ptSize * 4);
    if (!ptImageData || ptImageData.width !== ptSize) {
      ptOff.width = ptSize;
      ptOff.height = ptSize;
      ptImageData = ptOffCtx.createImageData(ptSize, ptSize);
    }
    ptImageData.data.set(view);
    ptOffCtx.putImageData(ptImageData, 0, 0);
    ptMiniCtx.imageSmoothingEnabled = true;
    ptMiniCtx.drawImage(ptOff, 0, 0, ptMini.width, ptMini.height);
    $("pt-spp").textContent = `${spp} spp`;
  }

  function drawScene3D(u32, f32) {
    // Obsidian studio cyclorama gradient
    const bg = ctx.createRadialGradient(W * 0.52, H * 0.44, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#121a28");
    bg.addColorStop(0.55, "#090d16");
    bg.addColorStop(1, colors.bed);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle key light ambient wash aligned with azimuth
    const kazRad = (ui.keyAz * Math.PI) / 180;
    const glowX = W * (0.5 + Math.sin(kazRad) * 0.30);
    const glowY = H * (0.28 - Math.cos(kazRad) * 0.12);
    const env = f32[TEL.ONSET_ENV];
    const wash = ctx.createRadialGradient(glowX, glowY, 12, glowX, glowY, Math.max(W, H) * 0.48);
    wash.addColorStop(0, `rgba(255, 166, 92, ${0.14 + env * 0.05})`);
    wash.addColorStop(0.45, "rgba(82, 219, 255, 0.05)");
    wash.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, W, H);

    // Ground lines (floor grid + key ray)
    const lCnt = wasm.get_line_count();
    const lPtr = wasm.get_lines_ptr();
    const lf = new Float32Array(memory.buffer, lPtr, lCnt * 6);
    const lu = new Uint32Array(memory.buffer, lPtr, lCnt * 6);

    ctx.lineCap = "round";
    for (let i = 0; i < lCnt; i++) {
      const o = i * 6;
      const c = lu[o + 5];
      ctx.strokeStyle = `rgba(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255},${((c >>> 24) / 255).toFixed(2)})`;
      ctx.lineWidth = i === lCnt - 1 ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(lf[o] * W, lf[o + 1] * H);
      ctx.lineTo(lf[o + 2] * W, lf[o + 3] * H);
      ctx.stroke();
    }

    // Ground contact shadow ellipses from WASM bbox anchors
    const bp = new Float32Array(memory.buffer, wasm.get_bbox_ptr(), 12);
    const bu = new Uint32Array(memory.buffer, wasm.get_bbox_ptr(), 12);
    if (bu[3]) {
      const sx = bp[0] * W;
      const sy = bp[1] * H;
      const rx = Math.max(24, (165 / Math.max(1.5, bp[2])));
      const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, rx);
      g.addColorStop(0, "rgba(0, 0, 0, 0.62)");
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, rx * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (bu[7]) {
      const mx = bp[4] * W;
      const my = bp[5] * H;
      const rx = Math.max(22, (150 / Math.max(1.5, bp[6])));
      const g = ctx.createRadialGradient(mx, my, 2, mx, my, rx);
      g.addColorStop(0, "rgba(0, 0, 0, 0.56)");
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(mx, my, rx, rx * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Depth-sorted projected triangles from Blood WASM
    const tCnt = wasm.get_tri_count();
    const tPtr = wasm.get_tris_ptr();
    const tf = new Float32Array(memory.buffer, tPtr, tCnt * 10);
    const tu = new Uint32Array(memory.buffer, tPtr, tCnt * 10);
    const order = new Array(tCnt);
    for (let i = 0; i < tCnt; i++) order[i] = i;
    order.sort((a, b) => tf[b * 10 + 6] - tf[a * 10 + 6]);

    ctx.lineJoin = "round";
    for (let k = 0; k < tCnt; k++) {
      const i = order[k];
      const o = i * 10;
      const x0 = tf[o] * W, y0 = tf[o + 1] * H;
      const x1 = tf[o + 2] * W, y1 = tf[o + 3] * H;
      const x2 = tf[o + 4] * W, y2 = tf[o + 5] * H;
      const col = tu[o + 7];
      const r = col & 255;
      const g = (col >> 8) & 255;
      const b = (col >> 16) & 255;
      const objId = tu[o + 8];

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();

      if (ui.wireMode !== 2) {
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fill();
      }
      if (ui.wireMode === 0) {
        ctx.strokeStyle = `rgb(${r},${g},${b})`;
        ctx.lineWidth = 0.65;
        ctx.stroke();
      } else if (ui.wireMode === 1) {
        ctx.strokeStyle = objId === 2 ? "rgba(255,158,92,0.30)" : "rgba(82,219,255,0.22)";
        ctx.lineWidth = 0.65;
        ctx.stroke();
      } else {
        ctx.strokeStyle = objId === 2 ? colors.signal : objId === 3 ? colors.secondary : colors.info;
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }
    }

    // Key light indicator bulb
    if (bu[11]) {
      const lx = bp[8] * W;
      const ly = bp[9] * H;
      ctx.fillStyle = "#ffc75c";
      ctx.beginPath();
      ctx.arc(lx, ly, 4.5 + env * 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,199,92,0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(lx, ly, 10 + env * 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Safe-action framing reticle + hero bbox from WASM
    const bx0 = Math.max(0, Math.min(1, f32[TEL.BBOX_X0])) * W;
    const by0 = Math.max(0, Math.min(1, f32[TEL.BBOX_Y0])) * H;
    const bx1 = Math.max(0, Math.min(1, f32[TEL.BBOX_X1])) * W;
    const by1 = Math.max(0, Math.min(1, f32[TEL.BBOX_Y1])) * H;
    if (bx1 > bx0 && by1 > by0) {
      ctx.save();
      ctx.strokeStyle = colors.info + "77";
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1;
      ctx.strokeRect(bx0, by0, bx1 - bx0, by1 - by0);
      ctx.setLineDash([]);
      ctx.fillStyle = colors.info;
      ctx.font = "600 9.5px JetBrains Mono, monospace";
      ctx.fillText(`HERO ${f32[TEL.COVERAGE].toFixed(1)}%`, bx0 + 4, Math.max(12, by0 - 5));
      ctx.restore();
    }

    // Thin-lens Rack Focus CoC ring callouts on Shot 3
    if (u32[TEL.CAM_MODE] === 2) {
      const drawFocusTag = (x, y, coc, label) => {
        const rad = 14 + coc * 2.2;
        ctx.save();
        ctx.strokeStyle = coc < 1.8 ? "rgba(107,255,158,0.8)" : "rgba(255,120,31,0.55)";
        ctx.lineWidth = coc < 1.8 ? 1.8 : 1;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = coc < 1.8 ? colors.ok : colors.warn;
        ctx.font = "600 9.5px JetBrains Mono, monospace";
        ctx.fillText(`${label} CoC ${coc.toFixed(1)}`, x + rad + 6, y + 3);
        ctx.restore();
      };
      if (bu[3]) drawFocusTag(bp[0] * W, bp[1] * H - 36, f32[TEL.COC_SPHERE], "SPHERE");
      if (bu[7]) drawFocusTag(bp[4] * W, bp[5] * H - 64, f32[TEL.COC_MONO], "MONO");
    }

    // 10% broadcast action-safe corners
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 1;
    const mx = W * 0.05, my = H * 0.05, cl = 14;
    ctx.beginPath();
    ctx.moveTo(mx, my + cl); ctx.lineTo(mx, my); ctx.lineTo(mx + cl, my);
    ctx.moveTo(W - mx - cl, my); ctx.lineTo(W - mx, my); ctx.lineTo(W - mx, my + cl);
    ctx.moveTo(mx, H - my - cl); ctx.lineTo(mx, H - my); ctx.lineTo(mx + cl, H - my);
    ctx.moveTo(W - mx - cl, H - my); ctx.lineTo(W - mx, H - my); ctx.lineTo(W - mx, H - my - cl);
    ctx.stroke();
  }

  function drawTransitionsAndCaption(u32, f32) {
    const tKind = u32[TEL.TRANS_KIND];
    const alpha = f32[TEL.TRANS_ALPHA];
    if (alpha > 0.005) {
      if (tKind === 3) {
        // Dip to Black
        ctx.fillStyle = `rgba(4, 6, 11, ${Math.min(1, alpha)})`;
        ctx.fillRect(0, 0, W, H);
      } else if (tKind === 1) {
        // Crossfade veil
        ctx.fillStyle = `rgba(18, 28, 46, ${Math.min(0.85, alpha * 0.72)})`;
        ctx.fillRect(0, 0, W, H);
      } else if (tKind === 2) {
        // Directional Wipe curtain
        const wx = W * alpha;
        ctx.fillStyle = "rgba(6, 9, 15, 0.90)";
        ctx.fillRect(0, 0, wx, H);
        ctx.fillStyle = colors.info;
        ctx.fillRect(wx - 2, 0, 3, H);
      }
    }

    // Lower-third SRT subtitle cue card
    const shot = u32[TEL.SHOT];
    const info = SHOTS[shot] || SHOTS[0];
    ctx.save();
    ctx.font = "500 12px Inter, sans-serif";
    const lines = [""];
    for (const word of info.sub.split(" ")) {
      const last = lines.length - 1;
      const next = lines[last] ? lines[last] + " " + word : word;
      if (ctx.measureText(next).width > W - 52) lines.push(word);
      else lines[last] = next;
    }
    const tw = Math.max(...lines.map(line => ctx.measureText(line).width)) + 24;
    const tx = (W - tw) * 0.5;
    const th = 12 + 16 * lines.length;
    const ty = H - th - (W < 560 ? 12 : 44);
    ctx.fillStyle = colors.bed + "ed";
    ctx.strokeStyle = colors.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    StudioUI.panelPath(ctx, tx, ty, tw, th, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colors.ink;
    ctx.textAlign = "center";
    lines.forEach((line, i) => ctx.fillText(line, W * .5, ty + 18 + i * 16));
    ctx.restore();
  }

  function updateTelemetry(u32, f32) {
    const tcLen = wasm.get_tc_len();
    const tc = decoder.decode(new Uint8Array(memory.buffer, wasm.get_tc_ptr(), tcLen));
    const shot = u32[TEL.SHOT];
    const tNow = wasm.get_time();
    const env = f32[TEL.ONSET_ENV];

    $("tc-overlay").textContent = tc;
    $("tel-frame").textContent = `${u32[TEL.FRAME]} · ${tc}`;
    $("tel-beat").textContent = `${u32[TEL.BAR] + 1}.${u32[TEL.BEAT_IN_BAR] + 1} · ${Math.round(f32[TEL.BEAT_PHASE] * 100)}%`;
    $("env-meter").style.width = `${Math.round(env * 100)}%`;
    $("beat-dot").style.transform = `scale(${(0.75 + env * 0.65).toFixed(2)})`;
    $("beat-dot").style.opacity = `${(0.45 + env * 0.55).toFixed(2)}`;

    $("tel-cov").textContent = `${f32[TEL.COVERAGE].toFixed(1)}%`;
    $("tel-grd").textContent = `${f32[TEL.GROUND_ERR].toFixed(3)} m`;
    $("tel-kf").textContent = `${f32[TEL.KEY_FILL].toFixed(2)}:1`;
    $("tel-cr").textContent = `${f32[TEL.CONTRAST].toFixed(1)}:1`;
    $("tel-focus").textContent = `${f32[TEL.FOCUS_DIST].toFixed(1)}m · ${f32[TEL.FOV].toFixed(0)}°`;
    $("tel-coc").textContent = `${f32[TEL.COC_SPHERE].toFixed(1)} / ${f32[TEL.COC_MONO].toFixed(1)}`;

    $("tl-time-label").textContent = `${tNow.toFixed(2)}s / ${duration.toFixed(2)}s`;
    $("tl-trans-label").textContent = TRANS_NAMES[u32[TEL.TRANS_KIND]] || "CUT";
    tlPlayhead.style.left = `${(tNow / duration) * 100}%`;

    document.querySelectorAll(".shot-btn").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.shot) === shot);
    });
    document.querySelectorAll(".tl-shot").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.shot) === shot);
    });

    const meta = SHOTS[shot] || SHOTS[0];
    $("hud-pill").innerHTML = ui.ptStage
      ? `<b>CORNELL PT</b> · ${u32[TEL.PT_SPP]} spp · 64×64 progressive GI · press P to return`
      : `<b>${meta.name}</b> · ${meta.cam} · drag to orbit · scroll to zoom`;
  }

  function frame(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) * 0.001));
    lastTs = ts;

    fpsAccum += dt;
    fpsFrames++;
    if (fpsAccum >= 0.35) {
      const fps = Math.round(fpsFrames / fpsAccum);
      $("bdg-fps").textContent = `${fps} fps`;
      $("tel-fps").textContent = String(fps);
      fpsAccum = 0;
      fpsFrames = 0;
    }

    if (wasm) {
      wasm.step_studio(dt);
      const telPtr = wasm.get_tel_ptr();
      const u32 = new Uint32Array(memory.buffer, telPtr, 32);
      const f32 = new Float32Array(memory.buffer, telPtr, 32);

      syncPtTexture(u32[TEL.PT_SPP]);

      if (ui.ptStage) {
        ctx.fillStyle = colors.bed;
        ctx.fillRect(0, 0, W, H);
        const s = Math.min(W, H) * 0.90;
        const dx = (W - s) * 0.5;
        const dy = (H - s) * 0.5;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(ptOff, dx, dy, s, s);
        ctx.strokeStyle = "rgba(107, 255, 158, 0.38)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(dx, dy, s, s);
        ctx.fillStyle = colors.ok;
        ctx.font = "600 11px JetBrains Mono, monospace";
        ctx.fillText(`PROGRESSIVE CORNELL PATH TRACE · ${u32[TEL.PT_SPP]} SPP · BLOOD WASM`, 16, 24);
      } else {
        drawScene3D(u32, f32);
        drawTransitionsAndCaption(u32, f32);
      }
      updateTelemetry(u32, f32);
    }
    requestAnimationFrame(frame);
  }

  function scrubAtClientX(clientX) {
    if (!wasm) return;
    const rect = tlTrack.getBoundingClientRect();
    const u = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    wasm.set_time(u * duration);
  }

  function bindEvents() {
    window.addEventListener("resize", resize);
    window.addEventListener("studio-motion", () => {
      if (StudioUI.reduced && ui.playing) $("btn-play").click();
    });

    $("btn-play").addEventListener("click", () => {
      ui.playing = !ui.playing;
      if (wasm) wasm.set_playing(ui.playing ? 1 : 0);
      updateButtons();
    });

    document.querySelectorAll(".shot-btn").forEach((b) => {
      b.addEventListener("click", () => {
        if (!wasm) return;
        const shot = Number(b.dataset.shot);
        if (ui.playing) wasm.set_shot(shot);
        else wasm.set_time((shot + .5) * duration / SHOTS.length);
      });
    });

    document.querySelectorAll(".wire-btn").forEach((b) => {
      b.addEventListener("click", () => {
        ui.wireMode = Number(b.dataset.wire);
        if (wasm) wasm.set_wire_mode(ui.wireMode);
        updateButtons();
      });
    });

    $("btn-pt-stage").addEventListener("click", () => {
      ui.ptStage = !ui.ptStage;
      if (wasm) wasm.set_pathtrace_enabled(ui.ptStage || ui.ptInspector ? 1 : 0);
      updateButtons();
    });

    $("btn-pt-reset").addEventListener("click", () => {
      if (!wasm) return;
      wasm.pt_reset();
      lastDrawnSpp = -1;
      syncPtTexture(wasm.pt_step(1));
    });

    $("btn-srt").addEventListener("click", () => {
      ui.srtOpen = !ui.srtOpen;
      if (ui.srtOpen) refreshSrt();
      updateButtons();
    });

    $("btn-copy-srt").addEventListener("click", () => {
      if (!lastSrt) refreshSrt();
      if (navigator.clipboard) navigator.clipboard.writeText(lastSrt).catch(() => {});
    });

    $("btn-reset").addEventListener("click", () => {
      Object.assign(ui, {
        playing: !StudioUI.reduced, fps: 60, bpm: 120, keyAz: 38, keyEl: 44, fillRatio: 0.34,
        wireMode: 1, ptStage: false, orbitYaw: 0, orbitPitch: 0, zoom: 1.0,
      });
      $("sl-bpm").value = "120";
      $("sl-kaz").value = "38";
      $("sl-kel").value = "44";
      $("sl-fill").value = "34";
      if (wasm) {
        wasm.set_playing(Number(ui.playing));
        wasm.set_fps(60);
        wasm.set_bpm(120);
        wasm.set_orbit(0, 0, 1.0);
        wasm.set_key_light(38, 44, 0.34);
        wasm.set_shot(0);
        if (!ui.playing) wasm.set_time(1.6);
      }
      drawBeatTicks();
      updateButtons();
    });

    document.querySelectorAll(".fps-btn").forEach((b) => {
      b.addEventListener("click", () => {
        ui.fps = Number(b.dataset.fps);
        if (wasm) wasm.set_fps(ui.fps);
        updateButtons();
      });
    });

    $("sl-bpm").addEventListener("input", (e) => {
      ui.bpm = Number(e.target.value);
      if (wasm) wasm.set_bpm(ui.bpm);
      drawBeatTicks();
      updateButtons();
    });

    const pushLight = () => {
      if (wasm) wasm.set_key_light(ui.keyAz, ui.keyEl, ui.fillRatio);
      lastDrawnSpp = -1;
      updateButtons();
    };
    $("sl-kaz").addEventListener("input", (e) => { ui.keyAz = Number(e.target.value); pushLight(); });
    $("sl-kel").addEventListener("input", (e) => { ui.keyEl = Number(e.target.value); pushLight(); });
    $("sl-fill").addEventListener("input", (e) => { ui.fillRatio = Number(e.target.value) / 100; pushLight(); });

    $("tab-pt").addEventListener("click", () => {
      ui.ptInspector = true;
      if (wasm) wasm.set_pathtrace_enabled(1);
      updateButtons();
    });
    $("tab-oklch").addEventListener("click", () => {
      ui.ptInspector = false;
      if (wasm) wasm.set_pathtrace_enabled(ui.ptStage ? 1 : 0);
      renderAuditTable();
      updateButtons();
    });

    stage.addEventListener("pointerdown", (e) => {
      dragging = true;
      dragX = e.clientX;
      dragY = e.clientY;
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener("pointermove", (e) => {
      if (!dragging || !wasm) return;
      const dx = e.clientX - dragX;
      const dy = e.clientY - dragY;
      dragX = e.clientX;
      dragY = e.clientY;
      ui.orbitYaw += dx * 0.008;
      ui.orbitPitch = Math.max(-0.6, Math.min(0.9, ui.orbitPitch + dy * 0.006));
      wasm.set_orbit(ui.orbitYaw, ui.orbitPitch, ui.zoom);
    });
    stage.addEventListener("pointerup", (e) => {
      dragging = false;
      try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
    });
    stage.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (!wasm) return;
      ui.zoom = Math.max(0.6, Math.min(1.8, ui.zoom * (e.deltaY < 0 ? 0.93 : 1.07)));
      wasm.set_orbit(ui.orbitYaw, ui.orbitPitch, ui.zoom);
    }, { passive: false });

    tlTrack.addEventListener("pointerdown", (e) => {
      scrubbing = true;
      tlTrack.setPointerCapture(e.pointerId);
      scrubAtClientX(e.clientX);
    });
    tlTrack.addEventListener("pointermove", (e) => {
      if (scrubbing) scrubAtClientX(e.clientX);
    });
    tlTrack.addEventListener("pointerup", (e) => {
      scrubbing = false;
      try { tlTrack.releasePointerCapture(e.pointerId); } catch (_) {}
    });

    window.addEventListener("keydown", (e) => {
      if (e.code === "Space") {
        e.preventDefault();
        $("btn-play").click();
      } else if (e.key >= "1" && e.key <= "5") {
        document.querySelector(`.shot-btn[data-shot="${Number(e.key) - 1}"]`)?.click();
      } else if (e.key === "p" || e.key === "P") {
        $("btn-pt-stage").click();
      } else if (e.key === "c" || e.key === "C") {
        $("btn-srt").click();
      } else if (e.key === "r" || e.key === "R") {
        $("btn-reset").click();
      }
    });
  }

  async function boot() {
    await StudioUI.loadFonts();
    resize();
    bindEvents();
    updateButtons();

    try {
      const resp = await fetch("cinema_studio.wasm");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      wasmBytes = bytes.byteLength;

      const mod = await WebAssembly.compile(bytes);
      importCount = WebAssembly.Module.imports(mod).length;
      exportCount = WebAssembly.Module.exports(mod).length;

      const inst = await WebAssembly.instantiate(mod, {});
      wasm = inst.exports;
      memory = wasm.memory;
      ptSize = wasm.get_pt_size();
      duration = wasm.get_duration();

      wasm.init_studio(ui.fps, ui.bpm);
      if (!ui.playing) {
        wasm.set_playing(0);
        wasm.set_time(1.6);
      }
      wasm.set_pathtrace_enabled(1);
      renderAuditTable();
      refreshSrt();
      syncPtTexture(1);
      drawBeatTicks();

      $("bdg-wasm").textContent = `${(wasmBytes / 1024).toFixed(1)} KB · ${importCount} imports`;
      $("bdg-wasm").classList.toggle("warn", importCount !== 0 || wasmBytes > 32768);
      $("bdg-exports").textContent = `${exportCount} exports`;
      $("tel-size").textContent = `${wasmBytes.toLocaleString()} B`;
      $("tel-imps").textContent = String(importCount);
      $("tel-exps").textContent = String(exportCount);

      requestAnimationFrame(frame);
    } catch (err) {
      $("bdg-wasm").textContent = `WASM error: ${err.message}`;
      $("bdg-wasm").classList.remove("ok");
      $("bdg-wasm").classList.add("warn");
      console.error(err);
    }
  }

  const CINEMA_MODES = ["s1", "s2", "s3", "s4", "s5"];
  function bmShotIndex() {
    const active = document.querySelector(".shot-btn.active");
    return active ? Number(active.dataset.shot) : 0;
  }
  function bmSnapshot() {
    const controls = Array.from(document.querySelectorAll("button, input, select")).map((el, i) => ({
      ref: `@e${i + 1}`,
      id: el.id || null,
      tag: el.tagName.toLowerCase(),
      label: (el.textContent || el.getAttribute("aria-label") || el.id || "").trim().slice(0, 32),
      value: el.tagName === "INPUT" ? el.value : (el.classList.contains("active") ? 1 : 0),
      active: el.classList.contains("active"),
    }));
    const shot = bmShotIndex();
    return {
      version: "1.0",
      app: "cinema_studio",
      mode: shot,
      route: CINEMA_MODES[shot] || String(shot),
      playing: ui.playing,
      fps: ui.fps,
      bpm: ui.bpm,
      wasmLoaded: Boolean(wasm),
      telemetry: {
        tc: ($("tc-overlay") && $("tc-overlay").textContent) || "",
        coverage: ($("tel-cov") && $("tel-cov").textContent) || "",
        contrast: ($("tel-cr") && $("tel-cr").textContent) || "",
        spp: ($("pt-spp") && $("pt-spp").textContent) || "",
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
    app: "cinema_studio",
    snapshot: bmSnapshot,
    compact() {
      const s = bmSnapshot();
      return [`APP ${s.app} route=${s.route} playing=${s.playing ? 1 : 0} bpm=${s.bpm}`, ...s.controls.slice(0, 24).map((c) => `${c.ref} ${c.tag} "${c.label}" val=${c.value}${c.active ? " [ON]" : ""}`)].join("\n");
    },
    click(sel) {
      const el = bmResolve(sel);
      if (!el) return { ok: false, status: "ERR_NOT_FOUND" };
      el.click();
      return { ok: true, status: "OK", route: CINEMA_MODES[bmShotIndex()] };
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
      const s = String(mode || "").toLowerCase();
      const idx = typeof mode === "number" ? mode : CINEMA_MODES.findIndex((m) => s === m || s.startsWith(m));
      const btn = document.querySelector(`.shot-btn[data-shot="${idx >= 0 ? idx : mode}"]`);
      if (!btn) return { ok: false, status: "ERR_BAD_ROUTE" };
      btn.click();
      return { ok: true, status: "OK", mode: bmShotIndex(), route: CINEMA_MODES[bmShotIndex()] };
    },
    assertState(sel, expected) {
      const shot = bmShotIndex();
      if (sel === "route" || sel === "mode" || sel === "shot") {
        const ok = String(shot) === String(expected) || CINEMA_MODES[shot] === String(expected).toLowerCase();
        return { ok, actual: CINEMA_MODES[shot], expected };
      }
      if (sel === "playing") return { ok: Boolean(ui.playing) === Boolean(expected), actual: ui.playing, expected };
      const el = bmResolve(sel);
      if (!el) return { ok: false, status: "ERR_NOT_FOUND" };
      const actual = el.tagName === "INPUT" ? el.value : (el.classList.contains("active") ? 1 : 0);
      return { ok: String(actual) === String(expected), actual, expected };
    },
    mcpTools() {
      return { app: "cinema_studio", tools: ["snapshot", "click", "setValue", "navigate", "assertState"] };
    },
  };

  boot();
})();
