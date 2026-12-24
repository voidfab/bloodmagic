(() => {
  "use strict";

  const OFF_SUMMARY = 0;
  const OFF_TRACKS = 256;
  const OFF_CLIPS = 1280;
  const OFF_KFS = 3328;
  const OFF_CURVE_LUT = 8960;

  const W = 1280;
  const H = 672;
  const PREVIEW_H = 148;
  const RULER_Y = 148;
  const RULER_H = 38;
  const TRACKS_Y = 186;
  const TRACKS_H = 458;
  const HEADER_W = 236;
  const VIEW_X = 236;
  const VIEW_W = 1044;

  const TRACK_NAMES = [
    "Camera Zoom", "Light Glow", "Grade Ramp",
    "Synth Stem", "FX Triggers", "M3 GPU Trace"
  ];
  const TRACK_KINDS = ["CURVE", "CURVE", "COLOR", "AUDIO", "EVENT", "TRACE"];
  const CLIP_LABELS = [
    "DOLLY IN", "ORBIT SWEEP", "PULL BACK",
    "KEY BLOOM", "RIM PULSE",
    "CYAN -> MAGENTA", "AMBER -> VIOLET",
    "ARP INTRO.WAV", "SUB DROP.WAV", "TAIL REVERB",
    "SYNC FLASH", "BEAT STROBE", "FINALE CUE",
    "JFA SDF 0.38ms", "UI COMP 0.54ms", "BEZIER 0.42ms", "BLIT 0.24ms"
  ];
  const PRESET_NAMES = ["LINEAR", "EASE-IO", "EXPO", "STEP"];
  const SNAP_NAMES = ["Snap frame", "Snap beat", "Snap key", "Snap off"];
  const THEME_KEYS = ["obsidian", "paper", "nord"];
  const THEME_NAMES = ["Industrial", "Paper", "Nord"];

  const { palette } = StudioUI;
  const industrialTracks = [palette.info, palette.warn, "#cf9d99", palette.ok, "#c4b7d7", "#94c5c9"];
  const PALETTES = [
    {
      bgCanvas: palette.bed, bgPanel: palette.face, bgLaneA: palette.face, bgLaneB: palette.bed,
      bgHeader: palette.raised, bgElevated: palette.raised, borderSubtle: palette.rule,
      borderStrong: palette.edge, textPrimary: palette.ink, textSecondary: palette.secondary,
      textMuted: palette.muted, accent: palette.signal, playhead: palette.signal, loopCyan: palette.info,
      muteAmber: palette.warn, soloCyan: palette.ok, lockRed: palette.fault, stageBg: palette.bed, light: false
    },
    {
      bgCanvas: "#F3F5F9", bgPanel: "#FFFFFF", bgLaneA: "#FAFBFD", bgLaneB: "#F1F4F9",
      bgHeader: "#E9EEF6", bgElevated: "#E1E8F3", borderSubtle: "rgba(15,23,42,0.12)",
      borderStrong: "rgba(15,23,42,0.25)", textPrimary: "#0F172A", textSecondary: "#475569",
      textMuted: "#64748B", accent: "#2563EB", playhead: "#E11D48", loopCyan: "#0891B2",
      muteAmber: "#D97706", soloCyan: "#0284C7", lockRed: "#DC2626", stageBg: "#EEF2F8", light: true
    },
    {
      bgCanvas: "#1E2430", bgPanel: "#242B38", bgLaneA: "#283040", bgLaneB: "#232A37",
      bgHeader: "#2E3748", bgElevated: "#374256", borderSubtle: "rgba(216,222,233,0.13)",
      borderStrong: "rgba(136,192,208,0.34)", textPrimary: "#ECEFF4", textSecondary: "#C5D0E0",
      textMuted: "#8393AC", accent: "#88C0D0", playhead: "#EBCB8B", loopCyan: "#8FBCBB",
      muteAmber: "#D08770", soloCyan: "#88C0D0", lockRed: "#BF616A", stageBg: "#1A202B", light: false
    }
  ];

  const canvas = document.getElementById("studioCanvas");
  const ctx = canvas.getContext("2d");
  const badge = document.getElementById("wasmBadge");
  const smpteEl = document.getElementById("smpteReadout");
  const btnPlay = document.getElementById("btnPlay");
  const btnLoop = document.getElementById("btnLoop");
  const btnRate = document.getElementById("btnRate");
  const btnSnap = document.getElementById("btnSnap");
  const btnTheme = document.getElementById("btnTheme");
  const btnPreset = document.getElementById("btnPreset");

  let ex = null;
  let mem = null;
  let BASE = 0;
  let audioCtx = null;

  const drag = { mode: "none", idx: -1, anchorX: 0, origA: 0, origB: 0, origC: 0, origD: 0 };

  function clickBeep(freq = 640, dur = 0.025) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.035, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      osc.connect(g).connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch (_) {}
  }

  const u32View = (off, len) => new Uint32Array(mem.buffer, BASE + off, len);
  const f32View = (off, len) => new Float32Array(mem.buffer, BASE + off, len);

  function hexStr(h) {
    return "#" + (h >>> 0).toString(16).padStart(6, "0");
  }

  function readState() {
    const su = u32View(OFF_SUMMARY, 48);
    const sf = f32View(OFF_SUMMARY, 48);
    const expRaw = su[11] | 0;
    const selKf = su[13] | 0;
    const trkCnt = Math.min(su[6], 6);
    const clpCnt = su[7];
    const kfCnt = su[8];

    const tu = u32View(OFF_TRACKS, 16 * 16);
    const tf = f32View(OFF_TRACKS, 16 * 16);
    const tracks = [];
    for (let i = 0; i < trkCnt; i++) {
      const b = i * 16;
      tracks.push({
        id: tu[b], kind: tu[b + 1], color: su[1] === 0 ? industrialTracks[i] : hexStr(tu[b + 2]),
        flags: tu[b + 3], evalNorm: tf[b + 7], evalScaled: tf[b + 8],
        name: TRACK_NAMES[i] || `Track ${i}`
      });
    }

    const cu = u32View(OFF_CLIPS, clpCnt * 8);
    const cf = f32View(OFF_CLIPS, clpCnt * 8);
    const clips = [];
    for (let i = 0; i < clpCnt; i++) {
      const b = i * 8;
      clips.push({
        idx: i, trackId: cu[b], flags: cu[b + 2],
        color: su[1] === 0 ? industrialTracks[cu[b]] || palette.muted : hexStr(cu[b + 1]),
        start: cf[b + 4], dur: cf[b + 5], ma: cf[b + 6], mb: cf[b + 7],
        label: CLIP_LABELS[i] || `CLIP ${i + 1}`
      });
    }

    const ku = u32View(OFF_KFS, kfCnt * 8);
    const kf = f32View(OFF_KFS, kfCnt * 8);
    const kfs = [];
    for (let i = 0; i < kfCnt; i++) {
      const b = i * 8;
      kfs.push({
        idx: i, trackId: ku[b], flags: ku[b + 1],
        t: kf[b + 2], v: kf[b + 3],
        c1x: kf[b + 4], c1y: kf[b + 5], c2x: kf[b + 6], c2y: kf[b + 7],
        preset: (ku[b + 1] >> 2) & 3
      });
    }

    const lut = f32View(OFF_CURVE_LUT, 256);

    return {
      theme: su[1], playing: su[2] !== 0, loopOn: su[3] !== 0, snap: su[4],
      fps: su[5], trkCnt, clpCnt, kfCnt, undoCur: su[9], undoLen: su[10],
      expTrk: expRaw, selTrk: su[12], selKf, playhead: sf[16], duration: sf[17],
      pps: sf[18], scroll: sf[19], loopIn: sf[20], loopOut: sf[21], rate: sf[22],
      smpteM: su[24], smpteS: su[25], smpteF: su[26], totFrm: su[27],
      evals: [sf[28], sf[29], sf[30], sf[31], sf[32], sf[33]],
      rampRGB: [sf[40], sf[41], sf[42]],
      tracks, clips, kfs, lut
    };
  }

  function trackBand(st, ti) {
    let y = TRACKS_Y;
    for (let i = 0; i < st.trkCnt; i++) {
      const h = st.expTrk < 0 ? (TRACKS_H / st.trkCnt)
        : (i === st.expTrk ? 188 : (TRACKS_H - 188) / Math.max(1, st.trkCnt - 1));
      if (i === ti) return { y, h };
      y += h;
    }
    return { y: TRACKS_Y, h: 0 };
  }

  const timeToX = (st, t) => VIEW_X + (t - st.scroll) * st.pps;
  const xToTime = (st, x) => st.scroll + (x - VIEW_X) / st.pps;
  const valToY = (band, v) => band.y + 16 + (1 - Math.max(0, Math.min(1, v))) * Math.max(24, band.h - 32);
  const yToVal = (band, y) => Math.max(0, Math.min(1, 1 - (y - (band.y + 16)) / Math.max(24, band.h - 32)));

  function findNextKf(st, ki) {
    const base = st.kfs[ki];
    if (!base) return -1;
    let best = -1, bestT = 1e9;
    for (const k of st.kfs) {
      if ((k.flags & 2) === 0 || k.idx === ki || k.trackId !== base.trackId) continue;
      if (k.t > base.t && k.t < bestT) { bestT = k.t; best = k.idx; }
    }
    return best;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    StudioUI.panelPath(ctx, x, y, w, h, r);
  }

  function syncToolbar(st) {
    if (document.documentElement.dataset.theme !== THEME_KEYS[st.theme]) {
      document.documentElement.dataset.theme = THEME_KEYS[st.theme];
    }
    const mm = String(st.smpteM).padStart(2, "0");
    const ss = String(st.smpteS).padStart(2, "0");
    const ff = String(st.smpteF).padStart(2, "0");
    const timecode = `${mm}:${ss}:${ff}`;
    if (smpteEl.firstChild?.nodeValue !== timecode) smpteEl.innerHTML = `${timecode}<span>F${st.totFrm}</span>`;
    btnPlay.textContent = st.playing ? "Pause" : "Play";
    btnPlay.classList.toggle("active-play", st.playing);
    btnLoop.classList.toggle("active-loop", st.loopOn);
    btnRate.textContent = `${st.rate.toFixed(2)}x`;
    btnSnap.textContent = SNAP_NAMES[st.snap];
    btnTheme.textContent = THEME_NAMES[st.theme];
    const sk = st.selKf >= 0 ? st.kfs[st.selKf] : null;
    btnPreset.textContent = sk ? PRESET_NAMES[sk.preset] : "Ease";
  }

  function renderFrame() {
    const st = readState();
    const pal = PALETTES[st.theme];
    syncToolbar(st);

    // Backing pixels follow the displayed size. Blood keeps the motion and
    // pointer model in 1280 x 672 logical coordinates.
    const scale = canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1) / W;
    if (canvas.width !== Math.round(W * scale)) {
      canvas.width = Math.round(W * scale);
      canvas.height = Math.round(H * scale);
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = pal.bgCanvas;
    ctx.fillRect(0, 0, W, H);

    // 1. UPPER PREVIEW MONITOR CARDS (4 cards)
    const cards = [
      { x: 14, w: 336, title: "LIVE MOTION STAGE" },
      { x: 362, w: 306, title: "EVALUATED CHANNELS" },
      { x: 680, w: 294, title: "CUBIC BEZIER INSPECTOR" },
      { x: 986, w: 280, title: "TIMELINE SCOPE & LOOP" }
    ];
    for (const c of cards) {
      roundRect(c.x, 8, c.w, 132, 9);
      ctx.fillStyle = pal.bgPanel;
      ctx.fill();
      ctx.strokeStyle = pal.borderSubtle;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = pal.textSecondary;
      ctx.font = '600 14px "IBM Plex Sans Condensed", sans-serif';
      ctx.fillText(c.title, c.x + 12, 24);
      ctx.beginPath();
      ctx.moveTo(c.x + 10, 31); ctx.lineTo(c.x + c.w - 10, 31);
      ctx.strokeStyle = pal.borderSubtle; ctx.stroke();
    }

    // Card 0: Live Motion Stage
    roundRect(24, 38, 316, 94, 6);
    ctx.fillStyle = pal.stageBg;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = pal.borderSubtle;
    ctx.lineWidth = 0.7;
    for (let gx = 46; gx < 340; gx += 22) { ctx.beginPath(); ctx.moveTo(gx, 38); ctx.lineTo(gx, 132); ctx.stroke(); }
    for (let gy = 58; gy < 132; gy += 22) { ctx.beginPath(); ctx.moveTo(24, gy); ctx.lineTo(340, gy); ctx.stroke(); }
    const [rr, rg, rb] = st.rampRGB;
    const rampRgbStr = `rgb(${Math.round(rr * 255)},${Math.round(rg * 255)},${Math.round(rb * 255)})`;
    const ox = 182 + Math.sin(st.playhead * 1.45) * (54 + 26 * st.evals[0]);
    const oy = 85 + Math.cos(st.playhead * 1.9) * (15 + 11 * st.evals[1]);
    const rad = 11 + 14 * st.evals[0] + 4 * st.evals[3];
    if (st.theme === 0) {
      const gap = 5 + rad + st.evals[3] * 7;
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = pal.textSecondary;
      ctx.beginPath();
      ctx.arc(ox, oy, gap, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ox - gap - 9, oy); ctx.lineTo(ox - gap + 7, oy);
      ctx.moveTo(ox + gap - 7, oy); ctx.lineTo(ox + gap + 9, oy);
      ctx.moveTo(ox, oy - gap - 9); ctx.lineTo(ox, oy - gap + 7);
      ctx.moveTo(ox, oy + gap - 7); ctx.lineTo(ox, oy + gap + 9);
      ctx.strokeStyle = pal.accent;
      ctx.stroke();
      ctx.fillStyle = rampRgbStr;
      ctx.fillRect(ox - 4, oy - 4, 8, 8);
    } else {
      const grd = ctx.createRadialGradient(ox, oy, 2, ox, oy, rad * (2.2 + st.evals[1]));
      grd.addColorStop(0, rampRgbStr);
      grd.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = pal.light ? 0.35 : 0.6;
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(ox, oy, rad * (2.2 + st.evals[1]), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(ox, oy, rad + 6 + 7 * st.evals[3], 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = rampRgbStr;
      ctx.beginPath(); ctx.arc(ox, oy, rad, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Card 1: Evaluated Channels
    ctx.font = "11px JetBrains Mono, monospace";
    for (let i = 0; i < st.trkCnt; i++) {
      const tr = st.tracks[i];
      const aud = (tr.flags & 16) !== 0;
      const my = 40 + i * 16;
      ctx.fillStyle = aud ? pal.textPrimary : pal.textMuted;
      ctx.fillText(tr.name.slice(0, 12), 374, my + 9);
      roundRect(470, my + 2, 134, 8, 3);
      ctx.fillStyle = pal.bgElevated; ctx.fill();
      roundRect(470, my + 2, Math.max(3, 134 * tr.evalNorm), 8, 3);
      ctx.fillStyle = i === 2 ? rampRgbStr : tr.color;
      ctx.globalAlpha = aud ? 0.92 : 0.22;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = aud ? pal.textPrimary : pal.muteAmber;
      ctx.fillText(aud ? tr.evalScaled.toFixed(2) : "MUTE", 612, my + 9);
    }

    // Card 2: Active Bezier Inspector
    const sk = st.selKf >= 0 ? st.kfs[st.selKf] : st.kfs[0];
    roundRect(692, 38, 102, 92, 6);
    ctx.fillStyle = pal.stageBg; ctx.fill();
    ctx.strokeStyle = pal.borderSubtle; ctx.stroke();
    if (sk) {
      const bx = 702, by = 48, bw = 82, bh = 72;
      const p0 = [bx, by + bh], p1 = [bx + bw, by];
      const h1 = [bx + sk.c1x * bw, by + (1 - sk.c1y) * bh];
      const h2 = [bx + sk.c2x * bw, by + (1 - sk.c2y) * bh];
      ctx.strokeStyle = pal.muteAmber; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(h1[0], h1[1]); ctx.stroke();
      ctx.strokeStyle = pal.loopCyan;
      ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(h2[0], h2[1]); ctx.stroke();
      ctx.strokeStyle = pal.accent; ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let s = 0; s <= 24; s++) {
        const fx = s / 24;
        const fy = sk.preset === 3 ? (fx >= 1 ? 1 : 0) : ex.eval_bezier(fx, sk.c1x, sk.c1y, sk.c2x, sk.c2y);
        const px = bx + fx * bw, py = by + (1 - fy) * bh;
        if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.fillStyle = pal.muteAmber; ctx.beginPath(); ctx.arc(h1[0], h1[1], 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.loopCyan; ctx.beginPath(); ctx.arc(h2[0], h2[1], 3.5, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = pal.accent; ctx.font = "bold 11px JetBrains Mono, monospace";
      ctx.fillText(`PRESET: ${PRESET_NAMES[sk.preset]}`, 806, 52);
      ctx.fillStyle = pal.muteAmber; ctx.font = "11px JetBrains Mono, monospace";
      ctx.fillText(`C1: ${sk.c1x.toFixed(2)}, ${sk.c1y.toFixed(2)}`, 806, 72);
      ctx.fillStyle = pal.loopCyan;
      ctx.fillText(`C2: ${sk.c2x.toFixed(2)}, ${sk.c2y.toFixed(2)}`, 806, 90);
      ctx.fillStyle = pal.textPrimary;
      ctx.fillText(`T=${sk.t.toFixed(2)}s V=${sk.v.toFixed(2)}`, 806, 110);
      ctx.fillStyle = pal.textMuted; ctx.font = "10px JetBrains Mono, monospace";
      ctx.fillText("KEYS [1-4] PRESET", 806, 127);
    }

    // Card 3: Overview Minimap & Loop Range
    const mx0 = 998, my0 = 40, mw0 = 256, mh0 = 64;
    roundRect(mx0, my0, mw0, mh0, 5);
    ctx.fillStyle = pal.stageBg; ctx.fill();
    if (st.loopOn) {
      const lx0 = mx0 + (st.loopIn / st.duration) * mw0;
      const lx1 = mx0 + (st.loopOut / st.duration) * mw0;
      ctx.fillStyle = pal.loopCyan; ctx.globalAlpha = 0.16;
      ctx.fillRect(lx0, my0, lx1 - lx0, mh0); ctx.globalAlpha = 1;
    }
    for (const cl of st.clips) {
      if ((cl.flags & 2) === 0 || cl.trackId >= 6) continue;
      ctx.fillStyle = cl.color;
      ctx.fillRect(mx0 + (cl.start / st.duration) * mw0, my0 + 4 + cl.trackId * 9.5, (cl.dur / st.duration) * mw0, 6.5);
    }
    const vx0 = mx0 + (st.scroll / st.duration) * mw0;
    const vx1 = mx0 + Math.min(1, (st.scroll + VIEW_W / st.pps) / st.duration) * mw0;
    ctx.strokeStyle = pal.textPrimary; ctx.lineWidth = 1.2;
    ctx.strokeRect(vx0, my0 + 1, Math.max(8, vx1 - vx0), mh0 - 2);
    const mpx = mx0 + (st.playhead / st.duration) * mw0;
    ctx.strokeStyle = pal.playhead; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(mpx, my0); ctx.lineTo(mpx, my0 + mh0); ctx.stroke();
    ctx.fillStyle = pal.loopCyan; ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillText(`LOOP ${st.loopIn.toFixed(1)}s..${st.loopOut.toFixed(1)}s  UNDO ${st.undoCur}/${st.undoLen}`, 998, 124);

    // 2. ZOOMABLE TIMECODE RULER
    ctx.fillStyle = pal.bgHeader;
    ctx.fillRect(0, RULER_Y, HEADER_W, RULER_H);
    ctx.fillStyle = pal.bgPanel;
    ctx.fillRect(VIEW_X, RULER_Y, VIEW_W, RULER_H);

    ctx.fillStyle = pal.textPrimary; ctx.font = "bold 11px JetBrains Mono, monospace";
    ctx.fillText("TRACKS", 14, RULER_Y + 23);
    ctx.fillStyle = pal.textMuted;
    ctx.fillText("M", 124, RULER_Y + 23);
    ctx.fillText("S", 154, RULER_Y + 23);
    ctx.fillText("L", 184, RULER_Y + 23);
    ctx.fillText("CRV", 208, RULER_Y + 23);

    ctx.save();
    ctx.beginPath(); ctx.rect(VIEW_X, RULER_Y, VIEW_W, RULER_H); ctx.clip();
    const linX = timeToX(st, st.loopIn);
    const loutX = timeToX(st, st.loopOut);
    if (st.loopOn) {
      ctx.fillStyle = pal.loopCyan; ctx.globalAlpha = 0.26;
      ctx.fillRect(linX, RULER_Y + 2, loutX - linX, 11);
      ctx.globalAlpha = 1;
      roundRect(linX - 1, RULER_Y + 2, 8, 12, 2); ctx.fill();
      roundRect(loutX - 7, RULER_Y + 2, 8, 12, 2); ctx.fill();
    }
    const stepS = st.pps >= 150 ? 0.5 : (st.pps >= 70 ? 1.0 : 2.0);
    const firstT = Math.floor(st.scroll / stepS) * stepS;
    ctx.font = "10.5px JetBrains Mono, monospace";
    for (let t = firstT; t <= st.duration + 0.01; t += stepS) {
      const tx = timeToX(st, t);
      if (tx < VIEW_X - 20 || tx > W + 20) continue;
      ctx.strokeStyle = pal.borderStrong; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(tx, TRACKS_Y - 12); ctx.lineTo(tx, TRACKS_Y); ctx.stroke();
      const mm = String(Math.floor(t / 60)).padStart(2, "0");
      const ss = String(Math.floor(t) % 60).padStart(2, "0");
      const sub = stepS < 1 ? (t % 1 >= 0.4 ? ".5" : ".0") : "";
      ctx.fillStyle = pal.textSecondary;
      ctx.fillText(`${mm}:${ss}${sub}`, tx + 4, RULER_Y + 27);
      for (let q = 1; q < 4; q++) {
        const qx = timeToX(st, t + stepS * q * 0.25);
        ctx.strokeStyle = pal.borderSubtle;
        ctx.beginPath(); ctx.moveTo(qx, TRACKS_Y - 6); ctx.lineTo(qx, TRACKS_Y); ctx.stroke();
      }
    }
    ctx.restore();

    // 3. MULTI-TRACK SEQUENCER BODY
    for (let ti = 0; ti < st.trkCnt; ti++) {
      const tr = st.tracks[ti];
      const band = trackBand(st, ti);
      const muted = (tr.flags & 1) !== 0;
      const solo = (tr.flags & 2) !== 0;
      const locked = (tr.flags & 4) !== 0;
      const expanded = (tr.flags & 8) !== 0;
      const audible = (tr.flags & 16) !== 0;

      // Left Track Header
      ctx.fillStyle = ti === st.selTrk ? pal.bgElevated : pal.bgHeader;
      ctx.fillRect(0, band.y, HEADER_W, band.h);
      ctx.fillStyle = tr.color;
      ctx.globalAlpha = audible ? 1 : 0.28;
      ctx.fillRect(0, band.y, 5, band.h);
      ctx.globalAlpha = 1;

      ctx.fillStyle = audible ? pal.textPrimary : pal.textMuted;
      ctx.font = "600 12px Inter, sans-serif";
      ctx.fillText(tr.name, 14, band.y + 19);
      ctx.fillStyle = tr.color;
      ctx.font = "bold 10px JetBrains Mono, monospace";
      ctx.fillText(TRACK_KINDS[ti], 14, band.y + band.h - 11);

      const by = band.y + band.h - 24;
      const btns = [
        { x: 117, lbl: "M", on: muted, col: pal.muteAmber },
        { x: 147, lbl: "S", on: solo, col: pal.soloCyan },
        { x: 177, lbl: "L", on: locked, col: pal.lockRed },
        { x: 207, lbl: "~", on: expanded, col: pal.accent }
      ];
      for (const b of btns) {
        roundRect(b.x, by, 23, 18, 4);
        ctx.fillStyle = b.on ? b.col : pal.bgPanel;
        ctx.fill();
        ctx.strokeStyle = pal.borderSubtle; ctx.stroke();
        ctx.fillStyle = b.on ? (pal.light ? "#FFF" : "#0B0E14") : pal.textSecondary;
        ctx.font = "bold 11px JetBrains Mono, monospace";
        ctx.fillText(b.lbl, b.x + 8, by + 13);
      }

      // Track Lane Viewport
      ctx.save();
      ctx.beginPath(); ctx.rect(VIEW_X, band.y, VIEW_W, band.h); ctx.clip();
      ctx.fillStyle = expanded ? pal.stageBg : (ti % 2 === 0 ? pal.bgLaneA : pal.bgLaneB);
      ctx.fillRect(VIEW_X, band.y, VIEW_W, band.h);

      // Vertical gridlines
      ctx.strokeStyle = pal.borderSubtle; ctx.lineWidth = 0.8;
      for (let t = firstT; t <= st.duration + 0.01; t += stepS) {
        const tx = timeToX(st, t);
        ctx.beginPath(); ctx.moveTo(tx, band.y); ctx.lineTo(tx, band.y + band.h); ctx.stroke();
      }

      // Loop zone tint
      if (st.loopOn) {
        ctx.fillStyle = pal.loopCyan; ctx.globalAlpha = 0.055;
        ctx.fillRect(linX, band.y, loutX - linX, band.h);
        ctx.globalAlpha = 1;
      }

      if (expanded) {
        // Horizontal value gridlines
        for (let g = 0; g <= 4; g++) {
          const gy = valToY(band, g * 0.25);
          ctx.strokeStyle = pal.borderSubtle;
          ctx.beginPath(); ctx.moveTo(VIEW_X, gy); ctx.lineTo(W, gy); ctx.stroke();
        }
        ctx.fillStyle = pal.accent; ctx.font = "bold 10.5px JetBrains Mono, monospace";
        ctx.fillText("1.00  BEZIER CURVE EDITOR (DRAG DIAMONDS & TANGENTS, SHIFT+CLICK TO INSERT)", VIEW_X + 10, band.y + 14);
        ctx.fillStyle = pal.textMuted; ctx.font = "10px JetBrains Mono, monospace";
        ctx.fillText("0.00", VIEW_X + 10, band.y + band.h - 6);

        // Blood supplies the sampled Bezier curve and draggable tangents.
        ctx.beginPath();
        const yBase = valToY(band, 0);
        for (let s = 0; s < 256; s++) {
          const px = VIEW_X + (s / 255) * VIEW_W;
          const py = valToY(band, st.lut[s]);
          if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.lineTo(W, yBase); ctx.lineTo(VIEW_X, yBase); ctx.closePath();
        const cg = ctx.createLinearGradient(0, band.y + 16, 0, yBase);
        cg.addColorStop(0, tr.color + "38");
        cg.addColorStop(1, tr.color + "04");
        ctx.fillStyle = cg; ctx.fill();

        ctx.beginPath();
        for (let s = 0; s < 256; s++) {
          const px = VIEW_X + (s / 255) * VIEW_W;
          const py = valToY(band, st.lut[s]);
          if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = tr.color;
        ctx.lineWidth = 2.6;
        ctx.shadowColor = tr.color;
        ctx.shadowBlur = st.theme === 0 ? 0 : 8;
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Tangent levers & handles for selected keyframe
        if (st.selKf >= 0 && st.kfs[st.selKf] && st.kfs[st.selKf].trackId === ti) {
          const k0 = st.kfs[st.selKf];
          const nxt = findNextKf(st, st.selKf);
          if (nxt >= 0) {
            const k1 = st.kfs[nxt];
            const x0 = timeToX(st, k0.t), y0 = valToY(band, k0.v);
            const x1 = timeToX(st, k1.t), y1 = valToY(band, k1.v);
            const h1x = x0 + (x1 - x0) * k0.c1x, h1y = y0 + (y1 - y0) * k0.c1y;
            const h2x = x0 + (x1 - x0) * k0.c2x, h2y = y0 + (y1 - y0) * k0.c2y;
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = pal.muteAmber; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(h1x, h1y); ctx.stroke();
            ctx.strokeStyle = pal.loopCyan;
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(h2x, h2y); ctx.stroke();
            ctx.setLineDash([]);
            for (const [hx, hy, hc] of [[h1x, h1y, pal.muteAmber], [h2x, h2y, pal.loopCyan]]) {
              ctx.fillStyle = hc; ctx.beginPath(); ctx.arc(hx, hy, 5.5, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = "#FFF"; ctx.beginPath(); ctx.arc(hx, hy, 2.2, 0, Math.PI * 2); ctx.fill();
            }
          }
        }

        // Diamond keyframes
        for (const k of st.kfs) {
          if ((k.flags & 2) === 0 || k.trackId !== ti) continue;
          const kx = timeToX(st, k.t), ky = valToY(band, k.v);
          const sel = (k.flags & 1) !== 0;
          const r = sel ? 8 : 6;
          ctx.save();
          ctx.translate(kx, ky);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = sel ? pal.muteAmber : tr.color;
          ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = st.theme === 0 ? 0 : sel ? 10 : 5;
          ctx.fillRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
          ctx.shadowBlur = 0;
          ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 1.3;
          ctx.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
          ctx.restore();
        }
      } else {
        // Compact Track Clips
        const cy = band.y + 6, ch = Math.max(18, band.h - 12);
        for (const cl of st.clips) {
          if ((cl.flags & 2) === 0 || cl.trackId !== ti) continue;
          const cx0 = timeToX(st, cl.start);
          const cx1 = timeToX(st, cl.start + cl.dur);
          const cw = Math.max(8, cx1 - cx0);
          if (cx1 < VIEW_X || cx0 > W) continue;
          const sel = (cl.flags & 1) !== 0;
          ctx.globalAlpha = audible ? 0.94 : 0.34;
          roundRect(cx0, cy, cw, ch, 6);
        ctx.fillStyle = cl.color + (st.theme === 0 ? "25" : pal.light ? "30" : "38");
          ctx.fill();
          ctx.fillStyle = cl.color;
        ctx.fillRect(cx0 + 4, cy, Math.max(2, cw - 8), 2);

          // Embedded visuals
          if (tr.kind === 1) {
            const rgd = ctx.createLinearGradient(cx0, 0, cx1, 0);
          rgd.addColorStop(0, "#22D3EE"); rgd.addColorStop(0.5, "#A855F7"); rgd.addColorStop(1, "#F59E0B");
          if (st.theme === 0) ctx.globalAlpha *= 0.7;
            ctx.fillStyle = rgd;
            ctx.fillRect(cx0 + 5, cy + 19, Math.max(2, cw - 10), Math.max(6, ch - 25));
          ctx.globalAlpha = audible ? 0.94 : 0.34;
          } else if (tr.kind === 2) {
            ctx.fillStyle = cl.color;
            const mid = cy + ch * 0.62, amp = ch * 0.30;
            for (let wx = cx0 + 4; wx < cx1 - 4; wx += 3) {
              const bt = xToTime(st, wx) - cl.start;
              const env = 0.3 + 0.7 * Math.abs(Math.sin(bt * cl.mb * Math.PI));
              const h = amp * cl.ma * env * (0.4 + 0.6 * Math.abs(Math.sin(bt * 23.7)));
              ctx.fillRect(wx, mid - h, 1.8, h * 2);
            }
          } else if (tr.kind === 3) {
            ctx.fillStyle = "#FFFFFF";
            for (let et = 0; et <= cl.dur; et += 0.5) {
              const px = timeToX(st, cl.start + et);
              ctx.beginPath(); ctx.arc(px, cy + ch * 0.66, 3.2, 0, Math.PI * 2); ctx.fill();
            }
          } else if (tr.kind === 4) {
            ctx.fillStyle = pal.bgPanel;
            ctx.fillRect(cx0 + 8, cy + ch - 10, Math.max(4, cw - 16), 5);
            ctx.fillStyle = cl.color;
            ctx.fillRect(cx0 + 8, cy + ch - 10, Math.max(4, (cw - 16) * cl.mb), 5);
          }

          roundRect(cx0, cy, cw, ch, 6);
        ctx.strokeStyle = sel ? pal.textPrimary : st.theme === 0 ? cl.color + "88" : cl.color;
          ctx.lineWidth = sel ? 1.8 : 1.0;
          ctx.stroke();

          if (cw > 36) {
          ctx.fillStyle = pal.textPrimary;
            ctx.font = "bold 10.5px JetBrains Mono, monospace";
          const tx = Math.max(cx0 + 7, VIEW_X + 6);
          if (cx1 - tx > 19) ctx.fillText(cl.label, tx, cy + 15, cx1 - tx - 5);
          }
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();

      ctx.strokeStyle = pal.borderSubtle; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, band.y + band.h); ctx.lineTo(W, band.y + band.h); ctx.stroke();
    }

    // Splitter lines
    ctx.strokeStyle = pal.borderStrong; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(VIEW_X, RULER_Y); ctx.lineTo(VIEW_X, TRACKS_Y + TRACKS_H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, RULER_Y); ctx.lineTo(W, RULER_Y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, TRACKS_Y); ctx.lineTo(W, TRACKS_Y); ctx.stroke();

    // 4. GLOWING PLAYHEAD NEEDLE
    const phX = timeToX(st, st.playhead);
    if (phX >= VIEW_X && phX <= W) {
      ctx.save();
      ctx.strokeStyle = pal.playhead;
      ctx.lineWidth = 2;
      ctx.shadowColor = pal.playhead;
      ctx.shadowBlur = st.theme === 0 ? 0 : 10;
      ctx.beginPath(); ctx.moveTo(phX, RULER_Y); ctx.lineTo(phX, TRACKS_Y + TRACKS_H); ctx.stroke();
      ctx.translate(phX, RULER_Y + 21);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = pal.playhead;
      ctx.fillRect(-5.5, -5.5, 11, 11);
      ctx.strokeStyle = "#FFF"; ctx.lineWidth = 1.2;
      ctx.strokeRect(-5.5, -5.5, 11, 11);
      ctx.restore();
    }
  }

  function canvasXY(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!ex) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = canvasXY(e);
    const st = readState();
    drag.mode = "none"; drag.idx = -1; drag.anchorX = x;

    // Ruler: loop handles or playhead
    if (y >= RULER_Y && y < TRACKS_Y && x >= VIEW_X) {
      if (Math.abs(x - timeToX(st, st.loopIn)) <= 10 && y <= RULER_Y + 18) {
        drag.mode = "loopIn"; clickBeep(780); return;
      }
      if (Math.abs(x - timeToX(st, st.loopOut)) <= 10 && y <= RULER_Y + 18) {
        drag.mode = "loopOut"; clickBeep(820); return;
      }
      ex.scrub_to(xToTime(st, x));
      drag.mode = "playhead";
      clickBeep(520);
      return;
    }

    // Track Header M/S/L/~ buttons
    if (y >= TRACKS_Y && x < HEADER_W) {
      for (let ti = 0; ti < st.trkCnt; ti++) {
        const b = trackBand(st, ti);
        if (y >= b.y && y < b.y + b.h) {
          const by = b.y + b.h - 24;
          if (y >= by - 4 && y <= by + 22) {
            if (x >= 117 && x < 141) { ex.toggle_track_flag(ti, 0); clickBeep(440); return; }
            if (x >= 147 && x < 171) { ex.toggle_track_flag(ti, 1); clickBeep(660); return; }
            if (x >= 177 && x < 201) { ex.toggle_track_flag(ti, 2); clickBeep(360); return; }
            if (x >= 207 && x < 231) { ex.toggle_track_flag(ti, 3); clickBeep(580); return; }
          }
          return;
        }
      }
    }

    // Sequencer Lanes
    if (y >= TRACKS_Y && x >= VIEW_X) {
      if (st.expTrk >= 0) {
        const eb = trackBand(st, st.expTrk);
        if (y >= eb.y && y < eb.y + eb.h) {
          // Tangent handles
          if (st.selKf >= 0 && st.kfs[st.selKf] && st.kfs[st.selKf].trackId === st.expTrk) {
            const k0 = st.kfs[st.selKf];
            const nxt = findNextKf(st, st.selKf);
            if (nxt >= 0) {
              const k1 = st.kfs[nxt];
              const x0 = timeToX(st, k0.t), y0 = valToY(eb, k0.v);
              const x1 = timeToX(st, k1.t), y1 = valToY(eb, k1.v);
              const h1x = x0 + (x1 - x0) * k0.c1x, h1y = y0 + (y1 - y0) * k0.c1y;
              const h2x = x0 + (x1 - x0) * k0.c2x, h2y = y0 + (y1 - y0) * k0.c2y;
              if (Math.hypot(x - h1x, y - h1y) <= 12) {
                drag.mode = "h1"; drag.idx = st.selKf;
                drag.origA = k0.c1x; drag.origB = k0.c1y; drag.origC = k0.c2x; drag.origD = k0.c2y;
                return;
              }
              if (Math.hypot(x - h2x, y - h2y) <= 12) {
                drag.mode = "h2"; drag.idx = st.selKf;
                drag.origA = k0.c1x; drag.origB = k0.c1y; drag.origC = k0.c2x; drag.origD = k0.c2y;
                return;
              }
            }
          }
          // Diamond keyframes
          for (const k of st.kfs) {
            if ((k.flags & 2) === 0 || k.trackId !== st.expTrk) continue;
            if (Math.hypot(x - timeToX(st, k.t), y - valToY(eb, k.v)) <= 12) {
              ex.select_keyframe(k.idx);
              drag.mode = "kf"; drag.idx = k.idx; drag.origA = k.t; drag.origB = k.v;
              clickBeep(720);
              return;
            }
          }
          if (e.shiftKey) {
            ex.insert_keyframe(st.expTrk, xToTime(st, x), yToVal(eb, y), 1);
            clickBeep(880);
            return;
          }
        }
      }
      // Clips & trim edges
      for (let ti = 0; ti < st.trkCnt; ti++) {
        if (ti === st.expTrk) continue;
        const b = trackBand(st, ti);
        if (y < b.y || y >= b.y + b.h) continue;
        for (const cl of st.clips) {
          if ((cl.flags & 2) === 0 || cl.trackId !== ti) continue;
          const cx0 = timeToX(st, cl.start), cx1 = timeToX(st, cl.start + cl.dur);
          if (x >= cx0 && x <= cx1) {
            ex.select_clip(cl.idx, e.shiftKey ? 1 : 0);
            drag.idx = cl.idx; drag.origA = cl.start; drag.origB = cl.dur;
            drag.mode = (x - cx0 <= 10) ? "trimL" : ((cx1 - x <= 10) ? "trimR" : "clip");
            clickBeep(600);
            return;
          }
        }
      }
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!ex || drag.mode === "none") return;
    const { x, y } = canvasXY(e);
    const st = readState();
    if (drag.mode === "playhead") ex.scrub_to(xToTime(st, x));
    else if (drag.mode === "loopIn") ex.set_loop_in(xToTime(st, x));
    else if (drag.mode === "loopOut") ex.set_loop_out(xToTime(st, x));
    else if (drag.mode === "clip") ex.move_clip(drag.idx, drag.origA + (x - drag.anchorX) / st.pps, 0);
    else if (drag.mode === "trimL") ex.trim_clip_left(drag.idx, xToTime(st, x), 0);
    else if (drag.mode === "trimR") ex.trim_clip_right(drag.idx, xToTime(st, x), 0);
    else if (drag.mode === "kf") {
      const b = trackBand(st, st.kfs[drag.idx].trackId);
      ex.move_keyframe(drag.idx, xToTime(st, x), yToVal(b, y), 0);
    } else if (drag.mode === "h1" || drag.mode === "h2") {
      const k0 = st.kfs[drag.idx];
      const nxt = findNextKf(st, drag.idx);
      if (nxt >= 0) {
        const k1 = st.kfs[nxt];
        const b = trackBand(st, k0.trackId);
        const x0 = timeToX(st, k0.t), y0 = valToY(b, k0.v);
        const x1 = timeToX(st, k1.t), y1 = valToY(b, k1.v);
        const dx = Math.max(8, x1 - x0);
        const dy = Math.abs(y1 - y0) < 8 ? -40 : (y1 - y0);
        if (drag.mode === "h1") {
          ex.set_keyframe_handles(drag.idx, (x - x0) / dx, (y - y0) / dy, k0.c2x, k0.c2y, 0);
        } else {
          ex.set_keyframe_handles(drag.idx, k0.c1x, k0.c1y, (x - x0) / dx, (y - y0) / dy, 0);
        }
      }
    }
  });

  canvas.addEventListener("pointerup", () => {
    if (!ex || drag.mode === "none") return;
    const st = readState();
    if ((drag.mode === "clip" || drag.mode === "trimL" || drag.mode === "trimR") && drag.idx >= 0) {
      const c = st.clips[drag.idx];
      if (Math.abs(c.start - drag.origA) > 1e-4 || Math.abs(c.dur - drag.origB) > 1e-4) {
        ex.commit_undo(1, drag.idx, drag.origA, drag.origB, 0, 0, c.start, c.dur, 0, 0);
      }
    } else if (drag.mode === "kf" && drag.idx >= 0) {
      const k = st.kfs[drag.idx];
      if (Math.abs(k.t - drag.origA) > 1e-4 || Math.abs(k.v - drag.origB) > 1e-4) {
        ex.commit_undo(2, drag.idx, drag.origA, drag.origB, 0, 0, k.t, k.v, 0, 0);
      }
    } else if ((drag.mode === "h1" || drag.mode === "h2") && drag.idx >= 0) {
      const k = st.kfs[drag.idx];
      ex.commit_undo(3, drag.idx, drag.origA, drag.origB, drag.origC, drag.origD, k.c1x, k.c1y, k.c2x, k.c2y);
    }
    drag.mode = "none";
    drag.idx = -1;
  });

  canvas.addEventListener("wheel", (e) => {
    if (!ex) return;
    e.preventDefault();
    const { x } = canvasXY(e);
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
      const frac = Math.max(0, Math.min(1, (x - VIEW_X) / VIEW_W));
      ex.zoom_at(e.deltaY < 0 ? 1.12 : 0.89, frac);
    } else {
      ex.pan_by_sec(e.deltaX * 0.008);
    }
  }, { passive: false });

  // Toolbar bindings
  document.getElementById("btnStop").onclick = () => { ex.stop_transport(); clickBeep(420); };
  btnPlay.onclick = () => { ex.toggle_play(); clickBeep(680); };
  btnLoop.onclick = () => { ex.toggle_loop(); clickBeep(760); };
  btnRate.onclick = () => { ex.cycle_rate(); clickBeep(620); };
  btnSnap.onclick = () => { ex.cycle_snap(); clickBeep(540); };
  document.getElementById("btnZoomIn").onclick = () => { ex.zoom_at(1.25, 0.45); clickBeep(740); };
  document.getElementById("btnZoomOut").onclick = () => { ex.zoom_at(0.8, 0.45); clickBeep(500); };
  document.getElementById("btnUndo").onclick = () => { ex.undo(); clickBeep(460); };
  document.getElementById("btnRedo").onclick = () => { ex.redo(); clickBeep(640); };
  btnPreset.onclick = () => {
    const st = readState();
    if (st.selKf >= 0) ex.apply_bezier_preset(st.selKf, (st.kfs[st.selKf].preset + 1) & 3);
    clickBeep(780);
  };
  btnTheme.onclick = () => { ex.cycle_theme(); clickBeep(820); };

  window.addEventListener("keydown", (e) => {
    if (!ex) return;
    if (e.code === "Space") { e.preventDefault(); ex.toggle_play(); clickBeep(680); }
    else if (e.key === "l" || e.key === "L") { ex.toggle_loop(); clickBeep(760); }
    else if (e.key === "t" || e.key === "T") { ex.cycle_theme(); clickBeep(820); }
    else if (e.key === "s" || e.key === "S") { ex.cycle_snap(); clickBeep(540); }
    else if (e.key === "e" || e.key === "E") {
      const st = readState(); ex.toggle_track_flag(st.selTrk, 3); clickBeep(600);
    }
    else if ((e.metaKey || e.ctrlKey) && (e.key === "z" || e.key === "Z")) {
      e.preventDefault();
      if (e.shiftKey) ex.redo(); else ex.undo();
    }
    else if (e.key === "z" || e.key === "Z") ex.zoom_at(1.22, 0.45);
    else if (e.key === "x" || e.key === "X") ex.zoom_at(0.82, 0.45);
    else if (e.key === "u" || e.key === "U") ex.undo();
    else if (e.key === "y" || e.key === "Y") ex.redo();
    else if (e.key >= "1" && e.key <= "4") {
      const st = readState();
      if (st.selKf >= 0) ex.apply_bezier_preset(st.selKf, Number(e.key) - 1);
    }
  });

  async function boot() {
    await StudioUI.loadFonts();
    const resp = await fetch("timeline_studio.wasm");
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    ex = instance.exports;
    mem = ex.memory;
    ex.init_timeline();
    BASE = ex.get_state_ptr();
    if (StudioUI.reduced && readState().playing) ex.toggle_play();
    badge.textContent = `BLOOD WASM READY // ${(bytes.byteLength / 1024).toFixed(1)} KB // 0 IMPORTS`;

    let last = performance.now();
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ex.step_timeline(dt);
      renderFrame();
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  boot().catch((err) => {
    badge.textContent = `WASM ERROR: ${err.message}`;
  });
})();
