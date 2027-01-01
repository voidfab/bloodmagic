// SPDX-License-Identifier: MIT
// PostIndustrial Canvas 2D Spatial Audio & Mastering Scopes (60 FPS, zero shadowBlur)

import { PAL } from "./scopes.js";
import { freqToNote } from "./audio_io.js";

const FONT_MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
const FONT_COND = '"IBM Plex Sans Condensed", "Inter", system-ui, sans-serif';
const FONT_UI = '"Inter", system-ui, sans-serif';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const px = (v) => Math.round(v) + 0.5;
const deg2rad = (d) => (d * Math.PI) / 180;

const METER_STORE = new WeakMap();
function getMeterState(ctx) {
  let s = METER_STORE.get(ctx);
  if (!s) {
    s = {
      vals: new Float32Array([-48, -48, -48, -48, -48]),
      holds: new Float32Array([-48, -48, -48, -48, -48]),
      ages: new Float32Array(5),
      corr: 0.72,
    };
    METER_STORE.set(ctx, s);
  }
  return s;
}

function drawPanelFrame(ctx, x, y, w, h, title, badge, fault = false) {
  const rx = Math.round(x), ry = Math.round(y), rw = Math.round(w), rh = Math.round(h);
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = fault ? PAL.fault : PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

  const hh = 22;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(rx + 1, ry + 1, rw - 2, hh - 1);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(rx, ry + hh + 0.5);
  ctx.lineTo(rx + rw, ry + hh + 0.5);
  ctx.stroke();

  ctx.fillStyle = fault ? PAL.fault : PAL.signal;
  ctx.fillRect(rx + 1, ry + 1, 3, hh - 1);

  ctx.font = `600 10.5px ${FONT_COND}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, rx + 9, ry + hh * 0.5 + 0.5);

  if (badge) {
    ctx.font = `500 9.5px ${FONT_MONO}`;
    ctx.fillStyle = fault ? PAL.fault : (badge.color || PAL.muted);
    ctx.textAlign = "right";
    ctx.fillText(typeof badge === "string" ? badge : badge.text, rx + rw - 8, ry + hh * 0.5 + 0.5);
  }
  return { x: rx + 1, y: ry + hh + 1, w: rw - 2, h: Math.max(20, rh - hh - 2) };
}

function drawTag(ctx, x, y, text, color = PAL.ink, bg = PAL.bed, border = PAL.rule, align = "left") {
  ctx.font = `500 9.5px ${FONT_MONO}`;
  const tw = Math.ceil(ctx.measureText(text).width);
  const bw = tw + 8;
  const bh = 15;
  const bx = align === "right" ? x - bw : align === "center" ? x - bw * 0.5 : x;
  ctx.fillStyle = bg;
  ctx.fillRect(Math.round(bx), Math.round(y), bw, bh);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.strokeRect(px(bx), px(y), bw - 1, bh - 1);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, Math.round(bx) + bw * 0.5, Math.round(y) + bh * 0.5 + 0.5);
}

function drawCrosshairBox(ctx, rect, ptrX, ptrY, lines) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();

  ctx.strokeStyle = "rgba(104,113,117,0.65)";
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(px(ptrX), rect.y);
  ctx.lineTo(px(ptrX), rect.y + rect.h);
  ctx.moveTo(rect.x, px(ptrY));
  ctx.lineTo(rect.x + rect.w, px(ptrY));
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = PAL.signal;
  ctx.fillRect(Math.round(ptrX) - 2, Math.round(ptrY) - 2, 5, 5);

  ctx.font = `500 9.5px ${FONT_MONO}`;
  let maxW = 0;
  for (const l of lines) {
    const lw = ctx.measureText(l).width;
    if (lw > maxW) maxW = lw;
  }
  const bw = Math.ceil(maxW) + 14;
  const bh = lines.length * 13 + 9;
  const flipX = ptrX + bw + 14 > rect.x + rect.w;
  const bx = clamp(flipX ? ptrX - bw - 10 : ptrX + 10, rect.x + 4, rect.x + rect.w - bw - 4);
  const by = clamp(ptrY - bh - 8 < rect.y + 4 ? ptrY + 10 : ptrY - bh - 8, rect.y + 4, rect.y + rect.h - bh - 4);

  ctx.fillStyle = "rgba(5,6,7,0.94)";
  ctx.fillRect(Math.round(bx), Math.round(by), bw, bh);
  ctx.strokeStyle = PAL.edge;
  ctx.strokeRect(px(bx), px(by), bw - 1, bh - 1);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(Math.round(bx), Math.round(by), 2, bh);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  for (let i = 0; i < lines.length; i++) {
    ctx.fillStyle = i === 0 ? PAL.ink : PAL.secondary;
    ctx.fillText(lines[i], Math.round(bx) + 7, Math.round(by) + 5 + i * 13);
  }
  ctx.restore();
}

// ============================================================================
// MODE 0: 3D 7.1.4 SOUNDFIELD DOME + BINAURAL IR + FOA ACN/SN3D MATRIX
// ============================================================================
const SPEAKERS_714 = [
  { id: "C", az: 0, h: 0 },
  { id: "L", az: -30, h: 0 },
  { id: "R", az: 30, h: 0 },
  { id: "Ls", az: -90, h: 0 },
  { id: "Rs", az: 90, h: 0 },
  { id: "Lrs", az: -135, h: 0 },
  { id: "Rrs", az: 135, h: 0 },
  { id: "Ltf", az: -45, h: 1 },
  { id: "Rtf", az: 45, h: 1 },
  { id: "Ltr", az: -135, h: 1 },
  { id: "Rtr", az: 135, h: 1 },
];

export function drawHrtfDomeStage(ctx, w, h, state = {}) {
  const hr = state.hrtf || {};
  const t = Number.isFinite(state.time) ? state.time : 0;
  const az = Number.isFinite(hr.az) ? hr.az : 35;
  const el = Number.isFinite(hr.el) ? hr.el : 10;
  const dist = Number.isFinite(hr.dist) ? hr.dist : 2.0;
  const yaw = Number.isFinite(hr.yaw) ? hr.yaw : 0;
  const ok = hr.ok !== false;

  ctx.save();
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(0, 0, w, h);

  const gap = 8;
  const pad = 8;
  const leftW = Math.round((w - pad * 2 - gap) * 0.56);
  const rightX = pad + leftW + gap;
  const rightW = Math.max(180, w - rightX - pad);
  const fullH = Math.max(180, h - pad * 2);

  // LEFT: 7.1.4 SOUNDFIELD DOME + ELEVATION ARC
  const domeInner = drawPanelFrame(
    ctx, pad, pad, leftW, fullH,
    "SOUNDFIELD DOME · 7.1.4 + WOODWORTH HRTF",
    { text: ok ? `AZ ${az >= 0 ? "+" : ""}${az.toFixed(0)}° · EL ${el >= 0 ? "+" : ""}${el.toFixed(0)}° · ${dist.toFixed(1)}m` : `GUARD: ${hr.err}`, color: ok ? PAL.info : PAL.fault },
    !ok
  );

  const elevW = 46;
  const domeAreaW = domeInner.w - elevW - 6;
  const cx = domeInner.x + domeAreaW * 0.5;
  const cy = domeInner.y + domeInner.h * 0.51;
  const rad = Math.max(58, Math.min(domeAreaW, domeInner.h) * 0.405);

  // Subtle polar registration grid & concentric distance rings
  ctx.strokeStyle = "rgba(48,53,57,0.75)";
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i++) {
    const r = rad * (i / 4);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Elevation latitude projection ring for current elevation
  const elevCos = Math.cos(deg2rad(el));
  if (Math.abs(el) > 2) {
    ctx.strokeStyle = "rgba(156,203,219,0.22)";
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, rad * Math.max(0.14, elevCos), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Azimuth radial spokes every 30 deg
  ctx.strokeStyle = "rgba(48,53,57,0.45)";
  for (let a = 0; a < 360; a += 30) {
    const r0 = deg2rad(a - 90);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(r0) * 18, cy + Math.sin(r0) * 18);
    ctx.lineTo(cx + Math.cos(r0) * rad, cy + Math.sin(r0) * rad);
    ctx.stroke();
  }

  // Cardinal bearings
  ctx.font = `500 9px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("0° FRONT", cx, cy - rad - 13);
  ctx.fillText("180° REAR", cx, cy + rad + 13);
  ctx.textAlign = "right";
  ctx.fillText("-90° L", cx - rad - 7, cy);
  ctx.textAlign = "left";
  ctx.fillText("+90° R", cx + rad + 7, cy);

  // Distance ring ticks
  ctx.font = `400 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.edge;
  ctx.textAlign = "left";
  for (const [f, lbl] of [[0.5, "4m"], [0.75, "10m"], [1.0, "16m"]]) {
    ctx.fillText(lbl, cx + 4, cy - rad * f + 9);
  }

  // FOA panProfile radiation lobe
  const prof = hr.panProfile || [];
  if (prof.length >= 8) {
    ctx.beginPath();
    for (let i = 0; i < prof.length; i++) {
      const ang = -Math.PI + (i / prof.length) * Math.PI * 2 - Math.PI * 0.5;
      const rr = rad * clamp(prof[i], 0.05, 1.0);
      const x0 = cx + Math.cos(ang) * rr;
      const y0 = cy + Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(x0, y0);
      else ctx.lineTo(x0, y0);
    }
    ctx.closePath();
    ctx.fillStyle = ok ? "rgba(255,113,61,0.13)" : "rgba(255,129,118,0.16)";
    ctx.fill();
    ctx.strokeStyle = ok ? PAL.signal : PAL.fault;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  // 7.1.4 speaker array markers around the dome
  const activeAz = ((az + yaw + 540) % 360) - 180;
  for (const sp of SPEAKERS_714) {
    const spAng = deg2rad(sp.az - 90);
    const spRad = sp.h ? rad * 0.62 : rad;
    const sx = cx + Math.cos(spAng) * spRad;
    const sy = cy + Math.sin(spAng) * spRad;
    let dAng = Math.abs(activeAz - sp.az);
    if (dAng > 180) dAng = 360 - dAng;
    const elevMatch = sp.h ? clamp(el / 45, 0, 1) : clamp(1 - Math.abs(el) / 70, 0.25, 1);
    const hot = clamp(1 - dAng / 55, 0, 1) * elevMatch;

    ctx.fillStyle = hot > 0.45 ? PAL.signal : sp.h ? PAL.raised : PAL.face;
    ctx.strokeStyle = hot > 0.45 ? PAL.focus : sp.h ? PAL.info : PAL.edge;
    if (sp.h) {
      // Height speaker: crisp diamond
      ctx.beginPath();
      ctx.moveTo(sx, sy - 4.5);
      ctx.lineTo(sx + 4.5, sy);
      ctx.lineTo(sx, sy + 4.5);
      ctx.lineTo(sx - 4.5, sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(Math.round(sx) - 3.5, Math.round(sy) - 3.5, 7, 7);
      ctx.strokeRect(Math.round(sx) - 3.5, Math.round(sy) - 3.5, 7, 7);
    }

    // Speaker label offset radially
    const lx = cx + Math.cos(spAng) * (spRad + (sp.h ? 12 : 12));
    const ly = cy + Math.sin(spAng) * (spRad + (sp.h ? 12 : 12));
    if (sp.id !== "C" && sp.id !== "Ls" && sp.id !== "Rs") {
      ctx.font = `500 8px ${FONT_MONO}`;
      ctx.fillStyle = hot > 0.45 ? PAL.ink : PAL.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sp.id, lx, ly);
    }
  }

  // Sound source position (projected with elevation foreshortening)
  const srcAng = deg2rad(az + yaw - 90);
  const distNorm = clamp(0.18 + ((dist - 0.2) / 15.8) * 0.80, 0.18, 0.98);
  const projR = rad * distNorm * (0.45 + 0.55 * Math.max(0.15, elevCos));
  const srcX = cx + Math.cos(srcAng) * projR;
  const srcY = cy + Math.sin(srcAng) * projR;

  // Animated acoustic wavefront rings radiating from source
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rad + 2, 0, Math.PI * 2);
  ctx.clip();
  for (let wIdx = 0; wIdx < 3; wIdx++) {
    const phase = (t * 0.95 + wIdx / 3) % 1;
    const wr = 8 + phase * rad * 0.72;
    const alpha = (1 - phase) * 0.34;
    ctx.strokeStyle = ok ? `rgba(255,113,61,${alpha.toFixed(3)})` : `rgba(255,129,118,${alpha.toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(srcX, srcY, wr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Binaural listener head with L/R ears & yaw indicator
  const headR = 14;
  const yawRad = deg2rad(-yaw);
  const earLX = cx - Math.cos(yawRad) * headR;
  const earLY = cy - Math.sin(yawRad) * headR;
  const earRX = cx + Math.cos(yawRad) * headR;
  const earRY = cy + Math.sin(yawRad) * headR;

  // Acoustic ray paths to L & R ears showing ITD path differential
  ctx.strokeStyle = "rgba(156,203,219,0.68)";
  ctx.lineWidth = 1.1;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(srcX, srcY);
  ctx.lineTo(earLX, earLY);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255,113,61,0.78)";
  ctx.beginPath();
  ctx.moveTo(srcX, srcY);
  ctx.lineTo(earRX, earRY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Listener head geometry
  ctx.fillStyle = PAL.raised;
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx, cy, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Nose triangle indicating yaw orientation
  const noseAng = deg2rad(-yaw - 90);
  const nx = cx + Math.cos(noseAng) * (headR + 6);
  const ny = cy + Math.sin(noseAng) * (headR + 6);
  ctx.fillStyle = PAL.ink;
  ctx.beginPath();
  ctx.moveTo(nx, ny);
  ctx.lineTo(cx + Math.cos(noseAng - 0.35) * headR, cy + Math.sin(noseAng - 0.35) * headR);
  ctx.lineTo(cx + Math.cos(noseAng + 0.35) * headR, cy + Math.sin(noseAng + 0.35) * headR);
  ctx.closePath();
  ctx.fill();

  // L & R ear markers
  ctx.fillStyle = PAL.info;
  ctx.fillRect(Math.round(earLX) - 2.5, Math.round(earLY) - 2.5, 5, 5);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(Math.round(earRX) - 2.5, Math.round(earRY) - 2.5, 5, 5);

  // Source reticle
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(srcX, srcY, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = ok ? PAL.signal : PAL.fault;
  ctx.beginPath();
  ctx.arc(srcX, srcY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Source readout tag
  const itdStr = `${(hr.itdMs >= 0 ? "+" : "") + (hr.itdMs || 0).toFixed(2)}ms`;
  const ildStr = `${(hr.ildDb >= 0 ? "+" : "") + (hr.ildDb || 0).toFixed(1)}dB`;
  drawTag(ctx, domeInner.x + 8, domeInner.y + 7, `ITD ${itdStr} (${(hr.itdSamples || 0).toFixed(1)} smp)`, PAL.info, PAL.bed, PAL.rule);
  drawTag(ctx, domeInner.x + 8, domeInner.y + 26, `ILD ${ildStr} · ATT ${(hr.attDb || 0).toFixed(1)}dB`, PAL.signal, PAL.bed, PAL.rule);
  drawTag(ctx, domeInner.x + 8, domeInner.y + domeInner.h - 22, "DRAG DOME: AZ/DIST · DRAG RAIL: ELEV", PAL.muted, PAL.bed, PAL.rule);

  // Right-edge Elevation Vertical Rail inside Dome Panel
  const elevRect = {
    x: domeInner.x + domeInner.w - elevW,
    y: domeInner.y + 18,
    w: elevW - 6,
    h: domeInner.h - 36,
  };
  ctx.fillStyle = PAL.face;
  ctx.fillRect(elevRect.x, elevRect.y, elevRect.w, elevRect.h);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(elevRect.x), px(elevRect.y), elevRect.w - 1, elevRect.h - 1);

  ctx.font = `600 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText("ELEV", elevRect.x + elevRect.w * 0.5, elevRect.y - 4);

  const railX = elevRect.x + elevRect.w * 0.5;
  const railTop = elevRect.y + 10;
  const railBot = elevRect.y + elevRect.h - 10;
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(px(railX), railTop);
  ctx.lineTo(px(railX), railBot);
  ctx.stroke();

  for (const deg of [90, 45, 0, -45, -90]) {
    const ty = railTop + ((90 - deg) / 180) * (railBot - railTop);
    ctx.strokeStyle = deg === 0 ? PAL.edge : PAL.rule;
    ctx.beginPath();
    ctx.moveTo(elevRect.x + 4, px(ty));
    ctx.lineTo(elevRect.x + elevRect.w - 4, px(ty));
    ctx.stroke();
  }
  const elY = railTop + ((90 - clamp(el, -90, 90)) / 180) * (railBot - railTop);
  const midRailY = (railTop + railBot) * 0.5;
  ctx.fillStyle = PAL.info;
  ctx.fillRect(Math.round(railX) - 2, Math.min(midRailY, elY), 4, Math.max(2, Math.abs(elY - midRailY)));
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(elevRect.x + 4, Math.round(elY) - 3, elevRect.w - 8, 6);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(elevRect.x + 5, Math.round(elY) - 1, elevRect.w - 10, 2);

  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ink;
  ctx.textBaseline = "top";
  ctx.fillText(`${el >= 0 ? "+" : ""}${Math.round(el)}°`, railX, elevRect.y + elevRect.h + 3);

  // RIGHT TOP: DUAL BINAURAL IMPULSE RESPONSE SCOPE
  const topH = Math.round((fullH - gap) * 0.52);
  const irInner = drawPanelFrame(
    ctx, rightX, pad, rightW, topH,
    "BINAURAL IR · WOODWORTH HEAD-SHADOW",
    { text: `L ${((hr.gainL || 0) * 100).toFixed(0)}% · R ${((hr.gainR || 0) * 100).toFixed(0)}%`, color: PAL.secondary }
  );

  const irL = hr.irL || [];
  const irR = hr.irR || [];
  const drawLane = (arr, color, label, topFrac, botFrac) => {
    const ly = irInner.y + irInner.h * topFrac;
    const lh = irInner.h * (botFrac - topFrac);
    const midY = ly + lh * 0.55;
    ctx.strokeStyle = "rgba(48,53,57,0.7)";
    ctx.beginPath();
    ctx.moveTo(irInner.x + 8, px(midY));
    ctx.lineTo(irInner.x + irInner.w - 8, px(midY));
    ctx.stroke();

    let peakIdx = 0, peakVal = 0;
    if (arr.length > 1) {
      ctx.beginPath();
      for (let i = 0; i < arr.length; i++) {
        const v = arr[i];
        if (Math.abs(v) > peakVal) { peakVal = Math.abs(v); peakIdx = i; }
        const x0 = irInner.x + 10 + (i / (arr.length - 1)) * (irInner.w - 20);
        const y0 = midY - clamp(v, -1.2, 1.2) * (lh * 0.4);
        if (i === 0) ctx.moveTo(x0, y0);
        else ctx.lineTo(x0, y0);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.65;
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    const peakX = irInner.x + 10 + (peakIdx / Math.max(1, arr.length - 1)) * (irInner.w - 20);
    ctx.strokeStyle = color;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(px(peakX), ly + 3);
    ctx.lineTo(px(peakX), ly + lh - 3);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = `600 9px ${FONT_MONO}`;
    ctx.fillStyle = color;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(label, irInner.x + 8, ly + 4);
    return peakX;
  };

  const pLx = drawLane(irL, PAL.info, "L EAR · PINNA", 0.04, 0.48);
  const pRx = drawLane(irR, PAL.signal, "R EAR · PINNA", 0.52, 0.96);

  // Caliper bracket showing interaural sample lag between L and R IR peaks
  if (Math.abs(pRx - pLx) > 2) {
    const calY = irInner.y + irInner.h * 0.5;
    ctx.strokeStyle = PAL.warn;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pLx, calY - 4); ctx.lineTo(pLx, calY + 4);
    ctx.moveTo(pLx, calY); ctx.lineTo(pRx, calY);
    ctx.moveTo(pRx, calY - 4); ctx.lineTo(pRx, calY + 4);
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  // RIGHT BOTTOM: FOA ACN/SN3D SPHERICAL HARMONIC BUS
  const botY = pad + topH + gap;
  const botH = fullH - topH - gap;
  const eErr = hr.foaEnergyErr || 0;
  const foaInner = drawPanelFrame(
    ctx, rightX, botY, rightW, botH,
    "FOA ACN/SN3D · Z-ROTATION BUS",
    { text: `ΔE ${eErr.toExponential(1)} · ${eErr < 1e-3 ? "CONSERVED" : "DRIFT"}`, color: eErr < 1e-3 ? PAL.ok : PAL.warn }
  );

  const foaIn = hr.foaIn || [0.707, 0, 0, 0.707];
  const foaRot = hr.foaRot || [0.707, 0, 0, 0.707];
  const chLabels = [
    ["W", "OMNI (ACN 0)"],
    ["Y", "L–R  (ACN 1)"],
    ["Z", "UP   (ACN 2)"],
    ["X", "FWD  (ACN 3)"],
  ];
  const rowH = Math.max(24, (foaInner.h - 24) / 4);
  for (let i = 0; i < 4; i++) {
    const ry = foaInner.y + 8 + i * rowH;
    const vIn = clamp(foaIn[i] || 0, -1, 1);
    const vRot = clamp(foaRot[i] || 0, -1, 1);
    ctx.font = `600 10.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(chLabels[i][0], foaInner.x + 8, ry + rowH * 0.5);

    ctx.font = `400 8.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(chLabels[i][1], foaInner.x + 22, ry + rowH * 0.5);

    const barX = foaInner.x + 96;
    const barW = Math.max(54, foaInner.w - 172);
    const barY = ry + rowH * 0.5 - 5;
    const midX = barX + barW * 0.5;
    ctx.fillStyle = PAL.stage;
    ctx.fillRect(barX, barY, barW, 10);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(px(barX), px(barY), barW - 1, 9);

    // Input ghost marker
    const inX = midX + vIn * (barW * 0.48);
    ctx.fillStyle = "rgba(156,203,219,0.35)";
    ctx.fillRect(Math.min(midX, inX), barY + 1, Math.max(1.5, Math.abs(inX - midX)), 3);

    // Rotated output bar
    const rotX = midX + vRot * (barW * 0.48);
    ctx.fillStyle = i === 0 ? PAL.ok : PAL.signal;
    ctx.fillRect(Math.min(midX, rotX), barY + 4, Math.max(2, Math.abs(rotX - midX)), 5);

    // Zero center tick
    ctx.fillStyle = PAL.edge;
    ctx.fillRect(Math.round(midX), barY - 1, 1, 12);

    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "right";
    ctx.fillText(`${vRot >= 0 ? "+" : ""}${vRot.toFixed(2)}`, foaInner.x + foaInner.w - 8, ry + rowH * 0.5);
  }

  // Energy footer bar
  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText(
    `E_IN ${(hr.foaEnergyIn || 0).toFixed(4)} → E_OUT ${(hr.foaEnergyOut || 0).toFixed(4)} · SR ${hr.sr || 48000} Hz · HEAD ${((hr.headRadius || 0.0875) * 100).toFixed(2)} cm`,
    foaInner.x + 8, foaInner.y + foaInner.h - 4
  );

  ctx.restore();
  return {
    dome: { cx, cy, rad, rect: { x: domeInner.x, y: domeInner.y, w: domeAreaW, h: domeInner.h } },
    elevRect,
    railTop,
    railBot,
  };
}

// ============================================================================
// MODE 1: MASTER DYNAMICS · TRANSFER CURVE + GR PARADE + 3-BAND M/S MATRIX
// ============================================================================
export function drawMasterDynStage(ctx, w, h, state = {}) {
  const d = state.dyn || {};
  const t = Number.isFinite(state.time) ? state.time : 0;
  const ok = d.ok !== false;
  const thr = Number.isFinite(d.threshDb) ? d.threshDb : -18;
  const ratio = Number.isFinite(d.ratio) ? d.ratio : 4.0;
  const knee = Number.isFinite(d.kneeDb) ? d.kneeDb : 6.0;
  const ceil = Number.isFinite(d.ceilDb) ? d.ceilDb : -1.0;
  const width = Number.isFinite(d.width) ? d.width : 1.15;
  const corr = Number.isFinite(d.msCorrelation) ? d.msCorrelation : 0.78;
  const bLo = d.bandLo || 120;
  const bHi = d.bandHi || 4000;
  const bandInv = bLo >= bHi;

  ctx.save();
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(0, 0, w, h);

  const gap = 8;
  const pad = 8;
  const leftW = Math.round((w - pad * 2 - gap) * 0.45);
  const rightX = pad + leftW + gap;
  const rightW = Math.max(180, w - rightX - pad);
  const fullH = Math.max(180, h - pad * 2);

  // LEFT: SOFT-KNEE TRANSFER CURVE (-60..0 dB)
  const crvInner = drawPanelFrame(
    ctx, pad, pad, leftW, fullH,
    "TRANSFER FUNCTION · SOFT-KNEE + TP CEILING",
    { text: ok ? `${ratio.toFixed(1)}:1 · KNEE ${knee.toFixed(0)}dB` : `GUARD: ${d.err}`, color: ok ? PAL.signal : PAL.fault },
    !ok
  );

  const gx = crvInner.x + 36;
  const gy = crvInner.y + 14;
  const gw = Math.max(80, crvInner.w - 48);
  const gh = Math.max(80, crvInner.h - 42);
  const dbToX = (db) => gx + clamp((db + 60) / 60, 0, 1) * gw;
  const dbToY = (db) => gy + gh - clamp((db + 60) / 60, 0, 1) * gh;

  ctx.fillStyle = PAL.stage;
  ctx.fillRect(gx, gy, gw, gh);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(gx), px(gy), gw - 1, gh - 1);

  // Grid & axes
  ctx.font = `500 8.5px ${FONT_MONO}`;
  for (let db = -60; db <= 0; db += 12) {
    const x0 = dbToX(db);
    const y0 = dbToY(db);
    ctx.strokeStyle = db === 0 ? PAL.edge : "rgba(48,53,57,0.55)";
    ctx.beginPath();
    ctx.moveTo(px(x0), gy); ctx.lineTo(px(x0), gy + gh);
    ctx.moveTo(gx, px(y0)); ctx.lineTo(gx + gw, px(y0));
    ctx.stroke();

    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(String(db), gx - 5, y0);
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(String(db), x0, gy + gh + 5);
  }

  // Soft knee shaded vertical zone
  if (knee > 0.5) {
    const kx0 = dbToX(thr - knee * 0.5);
    const kx1 = dbToX(thr + knee * 0.5);
    ctx.fillStyle = "rgba(246,203,115,0.08)";
    ctx.fillRect(kx0, gy, Math.max(1, kx1 - kx0), gh);
  }

  // 1:1 unity reference
  ctx.strokeStyle = "rgba(157,167,170,0.45)";
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(gx, gy + gh);
  ctx.lineTo(gx + gw, gy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Threshold vertical line
  const thrX = dbToX(thr);
  ctx.strokeStyle = PAL.warn;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(px(thrX), gy);
  ctx.lineTo(px(thrX), gy + gh);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = PAL.warn;
  ctx.fillRect(Math.round(thrX) - 3, gy, 6, 4);

  // True-Peak Ceiling horizontal line
  const ceilY = dbToY(ceil);
  ctx.strokeStyle = d.limiterOn ? PAL.fault : PAL.muted;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.moveTo(gx, px(ceilY));
  ctx.lineTo(gx + gw, px(ceilY));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 1;

  // Transfer curve polyline from WASM
  const curve = d.curve || [];
  if (curve.length > 1) {
    ctx.beginPath();
    for (let i = 0; i < curve.length; i++) {
      const x0 = gx + (i / (curve.length - 1)) * gw;
      const y0 = dbToY(curve[i]);
      if (i === 0) ctx.moveTo(x0, y0);
      else ctx.lineTo(x0, y0);
    }
    ctx.strokeStyle = ok ? PAL.signal : PAL.fault;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.lineWidth = 1;

    // Animated operating point tracking envelope along transfer curve
    const idx = Math.floor((t * 14) % curve.length);
    const inEnv = d.inEnv || [];
    const envVal = inEnv.length ? clamp(inEnv[idx % inEnv.length], 0.01, 1.0) : 0.45;
    const inDb = clamp(20 * Math.log10(envVal), -58, -1);
    const ci = clamp(Math.round(((inDb + 60) / 60) * (curve.length - 1)), 0, curve.length - 1);
    const ox = dbToX(inDb);
    const oy = dbToY(curve[ci]);
    ctx.strokeStyle = "rgba(155,216,178,0.45)";
    ctx.beginPath();
    ctx.moveTo(ox, gy + gh); ctx.lineTo(ox, oy);
    ctx.moveTo(gx, oy); ctx.lineTo(ox, oy);
    ctx.stroke();
    ctx.fillStyle = PAL.ok;
    ctx.beginPath();
    ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PAL.ink;
    ctx.stroke();
  }

  drawTag(ctx, gx + 6, gy + 6, `THR ${thr.toFixed(0)}dB · MAKEUP ${d.makeupDb >= 0 ? "+" : ""}${(d.makeupDb || 0).toFixed(1)}dB`, PAL.warn, PAL.bed, PAL.rule);
  drawTag(ctx, gx + gw - 6, gy + 6, `CEIL ${ceil.toFixed(1)} dBTP ${d.limiterOn ? "ON" : "OFF"}`, d.limiterOn ? PAL.fault : PAL.muted, PAL.bed, d.limiterOn ? PAL.fault : PAL.rule, "right");

  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText("DRAG CURVE: X=THR · Y=CEIL", crvInner.x + crvInner.w - 8, crvInner.y + crvInner.h - 4);

  // RIGHT TOP: PROGRAM ENVELOPE & LOOKAHEAD GR PARADE
  const topH = Math.round((fullH - gap) * 0.58);
  const envInner = drawPanelFrame(
    ctx, rightX, pad, rightW, topH,
    "PROGRAM ENVELOPE & LOOKAHEAD GAIN REDUCTION",
    { text: `MAX GR ${(d.maxGrDb || 0).toFixed(1)}dB · CLAMPED ${d.clampedSamples || 0}`, color: (d.clampedSamples || 0) > 0 ? PAL.warn : PAL.ok }
  );

  const ex = envInner.x + 12;
  const ey = envInner.y + 12;
  const ew = Math.max(80, envInner.w - 24);
  const eh = Math.max(60, envInner.h - 32);
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(ex, ey, ew, eh);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(ex), px(ey), ew - 1, eh - 1);

  for (let i = 1; i < 4; i++) {
    const gy0 = ey + (eh * i) / 4;
    ctx.strokeStyle = "rgba(48,53,57,0.5)";
    ctx.beginPath();
    ctx.moveTo(ex, px(gy0));
    ctx.lineTo(ex + ew, px(gy0));
    ctx.stroke();
  }

  const inEnv = d.inEnv || [];
  const outEnv = d.outEnv || [];
  const grArr = d.gr || [];
  const nEnv = Math.max(inEnv.length, outEnv.length, grArr.length, 2);
  const scrollOff = Math.floor(t * 10) % nEnv;

  // Hanging top-down Gain Reduction curtain (signal orange)
  if (grArr.length > 1) {
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    for (let i = 0; i < grArr.length; i++) {
      const idx = (i + scrollOff) % grArr.length;
      const x0 = ex + (i / (grArr.length - 1)) * ew;
      const y0 = ey + clamp(grArr[idx] / 24, 0, 0.85) * eh;
      ctx.lineTo(x0, y0);
    }
    ctx.lineTo(ex + ew, ey);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,113,61,0.18)";
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < grArr.length; i++) {
      const idx = (i + scrollOff) % grArr.length;
      const x0 = ex + (i / (grArr.length - 1)) * ew;
      const y0 = ey + clamp(grArr[idx] / 24, 0, 0.85) * eh;
      if (i === 0) ctx.moveTo(x0, y0);
      else ctx.lineTo(x0, y0);
    }
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  // Raw Input & Mastered Output envelopes
  const drawEnvTrace = (arr, color, lw, fill) => {
    if (arr.length < 2) return;
    ctx.beginPath();
    for (let i = 0; i < arr.length; i++) {
      const idx = (i + scrollOff) % arr.length;
      const x0 = ex + (i / (arr.length - 1)) * ew;
      const y0 = ey + eh - clamp(arr[idx] * 0.78, 0, 0.96) * eh;
      if (i === 0) ctx.moveTo(x0, y0);
      else ctx.lineTo(x0, y0);
    }
    if (fill) {
      ctx.save();
      ctx.lineTo(ex + ew, ey + eh);
      ctx.lineTo(ex, ey + eh);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.stroke();
    ctx.lineWidth = 1;
  };
  drawEnvTrace(inEnv, PAL.muted, 1.25, null);
  drawEnvTrace(outEnv, PAL.ok, 1.85, "rgba(155,216,178,0.10)");

  // Legend row
  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.muted; ctx.fillText("IN ENV", ex + 4, ey + eh + 5);
  ctx.fillStyle = PAL.ok; ctx.fillText("OUT MASTER", ex + 58, ey + eh + 5);
  ctx.fillStyle = PAL.signal; ctx.fillText("GR CURTAIN", ex + 138, ey + eh + 5);
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "right";
  ctx.fillText(`PK ${(d.peakInDb || 0).toFixed(1)} → ${(d.peakOutDb || 0).toFixed(1)} dBTP`, ex + ew, ey + eh + 5);

  // RIGHT BOTTOM: 3-BAND CROSSOVER + M/S STEREO FIELD
  const botY = pad + topH + gap;
  const botH = fullH - topH - gap;
  const msInner = drawPanelFrame(
    ctx, rightX, botY, rightW, botH,
    "LR4 3-BAND CROSSOVER & M/S STEREO FIELD",
    { text: bandInv ? "INVERTED BAND FAULT" : `WIDTH ${(width * 100).toFixed(0)}% · CORR ${corr >= 0 ? "+" : ""}${corr.toFixed(2)}`, color: bandInv ? PAL.fault : PAL.info },
    bandInv
  );

  // Split bottom panel: Left 58% Crossover Log Bar, Right 42% M/S Phase Ellipse
  const xoW = Math.round(msInner.w * 0.58) - 10;
  const xoX = msInner.x + 10;
  const xoY = msInner.y + 12;
  const xoH = msInner.h - 24;

  const logMin = Math.log10(20), logMax = Math.log10(20000);
  const fToX = (hz) => xoX + clamp((Math.log10(Math.max(20, hz)) - logMin) / (logMax - logMin), 0, 1) * xoW;
  const xLo = fToX(bLo);
  const xHi = fToX(bHi);

  ctx.fillStyle = PAL.stage;
  ctx.fillRect(xoX, xoY, xoW, xoH - 16);
  ctx.strokeStyle = bandInv ? PAL.fault : PAL.rule;
  ctx.strokeRect(px(xoX), px(xoY), xoW - 1, xoH - 17);

  if (!bandInv) {
    ctx.fillStyle = "rgba(156,203,219,0.14)";
    ctx.fillRect(xoX + 1, xoY + 1, Math.max(0, xLo - xoX - 1), xoH - 18);
    ctx.fillStyle = "rgba(155,216,178,0.12)";
    ctx.fillRect(xLo, xoY + 1, Math.max(0, xHi - xLo), xoH - 18);
    ctx.fillStyle = "rgba(255,113,61,0.14)";
    ctx.fillRect(xHi, xoY + 1, Math.max(0, xoX + xoW - xHi - 1), xoH - 18);
  } else {
    ctx.fillStyle = "rgba(255,129,118,0.20)";
    ctx.fillRect(xoX + 1, xoY + 1, xoW - 2, xoH - 18);
  }

  // Crossover slope curves (illustrative LR4 24 dB/oct skirts)
  const topLineY = xoY + 24;
  const plotH = xoH - 22;
  ctx.strokeStyle = PAL.info; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(xoX + 2, topLineY); ctx.lineTo(Math.max(xoX + 4, xLo - 10), topLineY); ctx.lineTo(Math.min(xoX + xoW - 2, xLo + 18), xoY + plotH); ctx.stroke();
  ctx.strokeStyle = PAL.ok;
  ctx.beginPath(); ctx.moveTo(Math.max(xoX + 2, xLo - 14), xoY + plotH); ctx.lineTo(xLo + 6, topLineY); ctx.lineTo(Math.max(xLo + 8, xHi - 6), topLineY); ctx.lineTo(Math.min(xoX + xoW - 2, xHi + 14), xoY + plotH); ctx.stroke();
  ctx.strokeStyle = PAL.signal;
  ctx.beginPath(); ctx.moveTo(Math.max(xoX + 2, xHi - 18), xoY + plotH); ctx.lineTo(Math.min(xoX + xoW - 2, xHi + 10), topLineY); ctx.lineTo(xoX + xoW - 2, topLineY); ctx.stroke();
  ctx.lineWidth = 1;

  // Crossover split markers
  ctx.strokeStyle = PAL.ink;
  ctx.beginPath();
  ctx.moveTo(px(xLo), xoY + 18); ctx.lineTo(px(xLo), xoY + xoH - 16);
  ctx.moveTo(px(xHi), xoY + 18); ctx.lineTo(px(xHi), xoY + xoH - 16);
  ctx.stroke();

  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textBaseline = "top";
  for (const [hz, lbl] of [[20, "20"], [100, "100"], [1000, "1k"], [10000, "10k"]]) {
    ctx.textAlign = "center";
    ctx.fillText(lbl, fToX(hz), xoY + xoH - 13);
  }
  drawTag(ctx, xoX + 4, xoY + 3, `LO ${bLo}Hz · HI ${bHi}Hz`, bandInv ? PAL.fault : PAL.ink, PAL.bed, bandInv ? PAL.fault : PAL.rule);

  // Right 42%: M/S Stereo Width & Phase Lissajous
  const lissX = xoX + xoW + 12;
  const lissW = msInner.x + msInner.w - lissX - 10;
  const lcx = lissX + lissW * 0.5;
  const lcy = msInner.y + msInner.h * 0.5;
  const lrad = Math.max(22, Math.min(lissW, msInner.h - 20) * 0.42);

  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.arc(lcx, lcy, lrad, 0, Math.PI * 2);
  ctx.moveTo(lcx - lrad, lcy); ctx.lineTo(lcx + lrad, lcy);
  ctx.moveTo(lcx, lcy - lrad); ctx.lineTo(lcx, lcy + lrad);
  ctx.stroke();

  // Animated M/S vector petal scaled by width & correlation
  const sideGain = clamp(width * 0.55, 0.04, 1.05);
  const midGain = clamp(0.85 - Math.max(0, width - 1) * 0.25, 0.35, 0.95);
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const ph = (i / 64) * Math.PI * 2;
    const m = Math.sin(ph + t * 2.4) * midGain + 0.15 * Math.sin(ph * 3 - t * 1.5);
    const s = Math.sin(ph + (1 - corr) * 1.4 + t * 2.4) * sideGain;
    const px0 = lcx + s * lrad * 0.82;
    const py0 = lcy - m * lrad * 0.82;
    if (i === 0) ctx.moveTo(px0, py0);
    else ctx.lineTo(px0, py0);
  }
  ctx.strokeStyle = corr < 0 ? PAL.fault : PAL.info;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.lineWidth = 1;

  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("M", lcx, lcy - lrad - 6);
  ctx.fillText("S", lcx + lrad + 7, lcy);

  ctx.restore();
  return { curveRect: { x: gx, y: gy, w: gw, h: gh }, thrX, ceilY };
}

// ============================================================================
// MODE 2: PITCH & TIME · DUAL HANN DFT SPECTRUM + WINDOWED SIGNAL SCOPE
// ============================================================================
export function drawPitchTimeStage(ctx, w, h, state = {}) {
  const p = state.pitch || {};
  const ok = p.ok !== false;
  const mag = p.mag || [];
  const shifted = p.shifted || [];
  const sig = p.sig || [];
  const nBins = mag.length || 32;
  const sr = p.sr || 48000;
  const fftN = p.fftN || 64;
  const ptr = state.pointer;

  ctx.save();
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(0, 0, w, h);

  const gap = 8;
  const pad = 8;
  const fullW = w - pad * 2;
  const topH = Math.round((h - pad * 2 - gap) * 0.60);
  const botY = pad + topH + gap;
  const botH = Math.max(110, h - botY - pad);

  // TOP: DUAL-LAYER HANN DFT SPECTRUM
  const specInner = drawPanelFrame(
    ctx, pad, pad, fullW, topH,
    `REAL DFT SPECTRUM · N=${fftN} · ${p.hannOn ? "HANN WINDOW" : "RECTANGULAR"}`,
    { text: ok ? `${freqToNote(p.estFreqHz || p.freqHz || 448)} → ${freqToNote(p.outFreqHz || 671)} (${p.semitones >= 0 ? "+" : ""}${(p.semitones || 0).toFixed(1)} st)` : `GUARD: ${p.err}`, color: ok ? PAL.signal : PAL.fault },
    !ok
  );

  const gx = specInner.x + 42;
  const gy = specInner.y + 14;
  const gw = Math.max(120, specInner.w - 54);
  const gh = Math.max(80, specInner.h - 40);
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(gx, gy, gw, gh);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(gx), px(gy), gw - 1, gh - 1);

  // Horizontal magnitude grid
  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 4; i++) {
    const y0 = gy + (gh * i) / 4;
    ctx.strokeStyle = i === 4 ? PAL.edge : "rgba(48,53,57,0.55)";
    ctx.beginPath();
    ctx.moveTo(gx, px(y0)); ctx.lineTo(gx + gw, px(y0));
    ctx.stroke();
    const dbLbl = -i * 15;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`${dbLbl}dB`, gx - 5, y0);
  }

  // Paired spectrum bars: Info Cyan (Input) + Signal Orange (Pitch-Shifted)
  const slotW = gw / nBins;
  const barW = Math.max(3, slotW * 0.40);
  const peakBin = clamp(p.peakBin || 0, 0, nBins - 1);

  for (let k = 0; k < nBins; k++) {
    const bx = gx + k * slotW + slotW * 0.08;
    const mVal = clamp((mag[k] || 0) * 1.35, 0, 1);
    const sVal = clamp((shifted[k] || 0) * 1.35, 0, 1);
    const mh = mVal * (gh - 6);
    const sh = sVal * (gh - 6);

    ctx.fillStyle = k === peakBin ? PAL.ok : "rgba(156,203,219,0.78)";
    ctx.fillRect(Math.round(bx), Math.round(gy + gh - mh), Math.max(2, Math.floor(barW)), Math.round(mh));

    ctx.fillStyle = "rgba(255,113,61,0.88)";
    ctx.fillRect(Math.round(bx + barW + 1), Math.round(gy + gh - sh), Math.max(2, Math.floor(barW)), Math.round(sh));

    if (k === peakBin) {
      ctx.fillStyle = PAL.ink;
      ctx.fillRect(Math.round(bx), Math.round(gy + gh - mh) - 3, Math.max(2, Math.floor(barW)), 2);
    }

    if (k % Math.max(1, Math.floor(nBins / 8)) === 0) {
      ctx.font = `500 8.5px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(`b${k}`, bx + barW, gy + gh + 5);
    }
  }

  // Pitch shift vector callout
  const pkX = gx + (peakBin + 0.3) * slotW;
  const shBin = clamp(peakBin * (p.ratio || 1), 0, nBins - 1);
  const shX = gx + (shBin + 0.7) * slotW;
  if (ok && Math.abs(shX - pkX) > 6) {
    const arrowY = gy + 24;
    ctx.strokeStyle = PAL.focus;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pkX, arrowY);
    ctx.lineTo(shX, arrowY);
    const dir = shX > pkX ? 1 : -1;
    ctx.lineTo(shX - dir * 5, arrowY - 3.5);
    ctx.moveTo(shX, arrowY);
    ctx.lineTo(shX - dir * 5, arrowY + 3.5);
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  drawTag(ctx, gx + 8, gy + 6, `PEAK BIN ${peakBin} · ${(p.estFreqHz || 0).toFixed(1)}Hz (${(p.peakDb || 0).toFixed(1)}dB)`, PAL.ok, PAL.bed, PAL.rule);
  drawTag(ctx, gx + gw - 8, gy + 6, `RATIO ×${(p.ratio || 1).toFixed(3)} · OUT ${(p.outFreqHz || 0).toFixed(1)}Hz`, PAL.signal, PAL.bed, PAL.signal, "right");

  // Hover inspection crosshair on spectrum
  if (ptr && ptr.inside && ptr.x >= gx && ptr.x <= gx + gw && ptr.y >= gy && ptr.y <= gy + gh) {
    const k = clamp(Math.floor(((ptr.x - gx) / gw) * nBins), 0, nBins - 1);
    const binHz = (k * (sr / 16)) / Math.max(1, fftN);
    drawCrosshairBox(ctx, { x: gx, y: gy, w: gw, h: gh }, ptr.x, ptr.y, [
      `BIN #${k} · ~${binHz.toFixed(0)} Hz`,
      `IN MAG ${(mag[k] || 0).toFixed(3)} · SHIFT ${(shifted[k] || 0).toFixed(3)}`,
      `SHIFT ${p.semitones >= 0 ? "+" : ""}${(p.semitones || 0).toFixed(1)} st · STRETCH ${(p.stretch || 1).toFixed(2)}×`,
    ]);
  }

  // BOTTOM: WINDOWED SIGNAL & TIME-STRETCH PHASE SCOPE
  const sigInner = drawPanelFrame(
    ctx, pad, botY, fullW, botH,
    "WINDOWED TIME-DOMAIN & TIME-STRETCH PHASE",
    { text: `STRETCH ${(p.stretch || 1).toFixed(2)}× · HARM ${((p.harmMix || 0) * 100).toFixed(0)}%`, color: PAL.info }
  );

  const sx = sigInner.x + 14;
  const sy = sigInner.y + 10;
  const sw = Math.max(120, sigInner.w - 28);
  const sh = Math.max(48, sigInner.h - 24);
  const midY = sy + sh * 0.5;

  ctx.fillStyle = PAL.stage;
  ctx.fillRect(sx, sy, sw, sh);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(sx), px(sy), sw - 1, sh - 1);
  ctx.beginPath();
  ctx.moveTo(sx, px(midY)); ctx.lineTo(sx + sw, px(midY));
  ctx.stroke();

  // Hann window envelope guide
  if (p.hannOn) {
    ctx.strokeStyle = "rgba(156,203,219,0.35)";
    ctx.setLineDash([4, 3]);
    for (const sign of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i < 64; i++) {
        const env = 0.5 * (1 - Math.cos((2 * Math.PI * i) / 63));
        const x0 = sx + (i / 63) * sw;
        const y0 = midY + sign * env * (sh * 0.42);
        if (i === 0) ctx.moveTo(x0, y0);
        else ctx.lineTo(x0, y0);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // Signal waveform trace
  if (sig.length > 1) {
    ctx.beginPath();
    for (let i = 0; i < sig.length; i++) {
      const x0 = sx + (i / (sig.length - 1)) * sw;
      const y0 = midY - clamp(sig[i], -1.2, 1.2) * (sh * 0.39);
      if (i === 0) ctx.moveTo(x0, y0);
      else ctx.lineTo(x0, y0);
    }
    ctx.strokeStyle = ok ? PAL.ok : PAL.fault;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  // Time-stretch cadence markers along top edge
  const stretch = clamp(p.stretch || 1.0, 0.5, 2.0);
  const ticks = Math.max(4, Math.round(12 / stretch));
  ctx.strokeStyle = PAL.signal;
  for (let i = 1; i < ticks; i++) {
    const tx = sx + (i / ticks) * sw;
    ctx.beginPath();
    ctx.moveTo(px(tx), sy); ctx.lineTo(px(tx), sy + 6);
    ctx.moveTo(px(tx), sy + sh - 6); ctx.lineTo(px(tx), sy + sh);
    ctx.stroke();
  }

  ctx.restore();
  return { specRect: { x: gx, y: gy, w: gw, h: gh } };
}

// ============================================================================
// MODE 3: GRANULAR CLOUD · 2D SPATIAL PARTICLE STAGE + WINDOW SHAPER + BUFFER
// ============================================================================
export function drawGranularCloudStage(ctx, w, h, state = {}) {
  const r = state.granular || {};
  const t = Number.isFinite(state.time) ? state.time : 0;
  const ok = r.ok !== false;
  const active = r.active || 0;
  const cap = Math.max(1, r.voiceCap || 12);
  const dropped = r.dropped || 0;

  ctx.save();
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(0, 0, w, h);

  const gap = 8;
  const pad = 8;
  const leftW = Math.round((w - pad * 2 - gap) * 0.58);
  const rightX = pad + leftW + gap;
  const rightW = Math.max(180, w - rightX - pad);
  const fullH = Math.max(180, h - pad * 2);

  // LEFT: 2D SPATIAL GRANULAR CLOUD FIELD
  const cloudInner = drawPanelFrame(
    ctx, pad, pad, leftW, fullH,
    `GRANULAR CLOUD · ${(r.windowName || "HANN").toUpperCase()} SHIMMER`,
    { text: ok ? `ACTIVE ${active}/${cap} · DROPPED ${dropped}` : `GUARD: ${r.err}`, color: !ok ? PAL.fault : dropped > 0 ? PAL.warn : PAL.ok },
    !ok
  );

  const cx = cloudInner.x + 34;
  const cy = cloudInner.y + 12;
  const cw = Math.max(100, cloudInner.w - 46);
  const ch = Math.max(100, cloudInner.h - 46);

  ctx.fillStyle = PAL.stage;
  ctx.fillRect(cx, cy, cw, ch);
  ctx.strokeStyle = ok ? PAL.rule : PAL.fault;
  ctx.strokeRect(px(cx), px(cy), cw - 1, ch - 1);

  // Stereo Pan Guide Rails (L / C / R)
  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const [frac, lbl] of [[0.1, "L"], [0.3, "L50"], [0.5, "C"], [0.7, "R50"], [0.9, "R"]]) {
    const gy = cy + ch * frac;
    ctx.strokeStyle = lbl === "C" ? PAL.edge : "rgba(48,53,57,0.5)";
    ctx.setLineDash(lbl === "C" ? [4, 3] : []);
    ctx.beginPath();
    ctx.moveTo(cx, px(gy)); ctx.lineTo(cx + cw, px(gy));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = lbl === "C" ? PAL.ink : PAL.muted;
    ctx.fillText(lbl, cx - 6, gy);
  }

  // Spread corridor shading around Center
  const spreadH = clamp(r.spread || 0.75, 0, 1) * (ch * 0.42);
  ctx.fillStyle = "rgba(156,203,219,0.05)";
  ctx.fillRect(cx + 1, cy + ch * 0.5 - spreadH, cw - 2, spreadH * 2);

  // Playhead scanner sweep line
  const scanX = cx + ((t * 0.18) % 1) * cw;
  ctx.strokeStyle = "rgba(255,113,61,0.32)";
  ctx.beginPath();
  ctx.moveTo(px(scanX), cy); ctx.lineTo(px(scanX), cy + ch);
  ctx.stroke();

  // Render active grains as crisp PostIndustrial acoustic envelopes + nodes
  const pos = r.pos || [];
  const pans = r.pans || [];
  const amps = r.amps || [];
  for (let i = 0; i < 24; i++) {
    const amp = amps[i] || 0;
    if (amp <= 0.01) continue;
    const gx0 = cx + clamp(pos[i] || 0, 0.02, 0.98) * cw;
    const gy0 = cy + (0.5 - clamp(pans[i] || 0, -1, 1) * 0.42) * ch;
    const rad = 5 + amp * 16;

    // Outer acoustic envelope ring
    ctx.strokeStyle = `rgba(155,216,178,${clamp(0.25 + amp * 0.65, 0, 0.95).toFixed(2)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(gx0, gy0, rad, 0, Math.PI * 2);
    ctx.stroke();

    // Inner energy fill
    ctx.fillStyle = `rgba(255,113,61,${clamp(0.18 + amp * 0.52, 0, 0.8).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(gx0, gy0, rad * 0.65, 0, Math.PI * 2);
    ctx.fill();

    // Grain core diamond
    ctx.fillStyle = PAL.ink;
    ctx.fillRect(Math.round(gx0) - 1.5, Math.round(gy0) - 1.5, 3, 3);
  }
  ctx.lineWidth = 1;

  // Voice Pool Utilization Bar at bottom of cloud panel
  const barY = cy + ch + 10;
  const barH = 14;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(cx, barY, cw, barH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(cx), px(barY), cw - 1, barH - 1);
  const segW = (cw - 4) / cap;
  for (let v = 0; v < cap; v++) {
    const sx = cx + 2 + v * segW;
    ctx.fillStyle = v < active ? (v >= cap - 2 ? PAL.warn : PAL.signal) : PAL.bed;
    ctx.fillRect(sx + 1, barY + 3, Math.max(2, segW - 2), barH - 6);
  }
  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("POOL", cloudInner.x + 6, barY + barH * 0.5);

  drawTag(ctx, cx + 6, cy + 6, `DENS ${(r.density || 0).toFixed(0)}/s · SIZE ${(r.sizeMs || 0).toFixed(0)}ms · MEAN PAN ${(r.meanPan || 0).toFixed(2)}`, PAL.info, PAL.bed, PAL.rule);
  drawTag(ctx, cx + cw - 6, cy + 6, `RMS ${(r.rms || 0).toFixed(3)} · SPAWNS ${r.spawns || 0}`, PAL.ok, PAL.bed, PAL.rule, "right");

  // RIGHT TOP: GRAIN WINDOW ENVELOPE SHAPER
  const topH = Math.round((fullH - gap) * 0.52);
  const winInner = drawPanelFrame(
    ctx, rightX, pad, rightW, topH,
    `WINDOW ENVELOPE · ${(r.windowName || "HANN").toUpperCase()}`,
    { text: r.windowId === 1 ? `TUKEY α ${(r.tukeyAlpha || 0.5).toFixed(2)}` : `${(r.sizeMs || 65).toFixed(0)} ms`, color: PAL.signal }
  );

  const wx = winInner.x + 12;
  const wy = winInner.y + 12;
  const ww = Math.max(80, winInner.w - 24);
  const wh = Math.max(60, winInner.h - 26);
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(wx, wy, ww, wh);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(wx), px(wy), ww - 1, wh - 1);

  const win = r.win || [];
  if (win.length > 1) {
    ctx.beginPath();
    ctx.moveTo(wx, wy + wh);
    for (let i = 0; i < win.length; i++) {
      const x0 = wx + (i / (win.length - 1)) * ww;
      const y0 = wy + wh - clamp(win[i], 0, 1) * (wh - 12) - 4;
      ctx.lineTo(x0, y0);
    }
    ctx.lineTo(wx + ww, wy + wh);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,113,61,0.16)";
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < win.length; i++) {
      const x0 = wx + (i / (win.length - 1)) * ww;
      const y0 = wy + wh - clamp(win[i], 0, 1) * (wh - 12) - 4;
      if (i === 0) ctx.moveTo(x0, y0);
      else ctx.lineTo(x0, y0);
    }
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  // RIGHT BOTTOM: SOURCE AUDIO BUFFER & GUARD
  const botY = pad + topH + gap;
  const botH = fullH - topH - gap;
  const emptyBuf = (r.bufLen || 0) === 0;
  const bufInner = drawPanelFrame(
    ctx, rightX, botY, rightW, botH,
    "SOURCE GRAIN BUFFER",
    { text: emptyBuf ? "EMPTY BUFFER GUARD" : `LEN ${r.bufLen} SMP`, color: emptyBuf ? PAL.fault : PAL.info },
    emptyBuf
  );

  const bx = bufInner.x + 12;
  const by = bufInner.y + 12;
  const bw = Math.max(80, bufInner.w - 24);
  const bh = Math.max(48, bufInner.h - 24);
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = emptyBuf ? PAL.fault : PAL.rule;
  ctx.strokeRect(px(bx), px(by), bw - 1, bh - 1);

  const bmid = by + bh * 0.5;
  ctx.strokeStyle = "rgba(48,53,57,0.6)";
  ctx.beginPath();
  ctx.moveTo(bx, px(bmid)); ctx.lineTo(bx + bw, px(bmid));
  ctx.stroke();

  if (!emptyBuf && r.buf && r.buf.length > 1) {
    ctx.beginPath();
    for (let i = 0; i < r.buf.length; i++) {
      const x0 = bx + (i / (r.buf.length - 1)) * bw;
      const y0 = bmid - clamp(r.buf[i], -1.2, 1.2) * (bh * 0.38);
      if (i === 0) ctx.moveTo(x0, y0);
      else ctx.lineTo(x0, y0);
    }
    ctx.strokeStyle = PAL.info;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.lineWidth = 1;

    // Overlay active grain readhead ticks on buffer
    for (let i = 0; i < 24; i++) {
      if ((amps[i] || 0) <= 0.05) continue;
      const gx0 = bx + clamp(pos[i] || 0, 0, 1) * bw;
      ctx.fillStyle = PAL.signal;
      ctx.fillRect(Math.round(gx0), by + 2, 1.5, 6);
    }
  } else {
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.fillStyle = PAL.fault;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("EMPTY BUFFER GUARD ACTIVE", bx + bw * 0.5, bmid);
  }

  ctx.restore();
  return { cloudRect: { x: cx, y: cy, w: cw, h: ch } };
}

// ============================================================================
// PERSISTENT RIGHT-CONSOLE SPATIAL METERING BAY (L / R / M / S / BUS + CORR)
// ============================================================================
export function drawSpatialMeterBay(ctx, w, h, m = {}) {
  const st = getMeterState(ctx);
  const raw = [
    Number.isFinite(m.lDb) ? m.lDb : -14,
    Number.isFinite(m.rDb) ? m.rDb : -14,
    Number.isFinite(m.mDb) ? m.mDb : -12,
    Number.isFinite(m.sDb) ? m.sDb : -20,
    Number.isFinite(m.auxDb) ? m.auxDb : -6,
  ];
  const auxLabel = m.auxLabel || "TP";
  const auxInvert = Boolean(m.auxInvert);
  const corrTarget = Number.isFinite(m.corr) ? clamp(m.corr, -1, 1) : 0.75;
  st.corr += (corrTarget - st.corr) * 0.22;

  for (let i = 0; i < 5; i++) {
    const tgt = clamp(raw[i], -54, 0);
    const cur = st.vals[i];
    st.vals[i] = cur + (tgt - cur) * (tgt > cur ? 0.36 : 0.16);
    if (st.vals[i] >= st.holds[i]) {
      st.holds[i] = st.vals[i];
      st.ages[i] = 0;
    } else {
      st.ages[i] += 1;
      if (st.ages[i] > 32) st.holds[i] = Math.max(st.vals[i], st.holds[i] - 0.45);
    }
  }

  ctx.save();
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

  const hh = 20;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(1, 1, w - 2, hh - 1);
  ctx.beginPath();
  ctx.moveTo(0, hh + 0.5);
  ctx.lineTo(w, hh + 0.5);
  ctx.stroke();

  ctx.fillStyle = PAL.signal;
  ctx.fillRect(1, 1, 3, hh - 1);

  ctx.font = `600 10px ${FONT_COND}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("OUTPUT BUS METERS", 8, hh * 0.5 + 0.5);

  ctx.font = `500 9px ${FONT_MONO}`;
  ctx.fillStyle = m.fault ? PAL.fault : PAL.ok;
  ctx.textAlign = "right";
  ctx.fillText(m.statusText || "48 kHz · LOCK", w - 7, hh * 0.5 + 0.5);

  const scaleW = 24;
  const corrH = 22;
  const footH = 26;
  const topY = hh + 6;
  const meterH = Math.max(44, h - topY - footH - corrH - 4);
  const botY = topY + meterH;

  const dbMin = -54, dbMax = 0;
  const dbToY = (db) => topY + ((dbMax - clamp(db, dbMin, dbMax)) / (dbMax - dbMin)) * meterH;

  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const tick of [0, -12, -24, -42]) {
    const ty = dbToY(tick);
    ctx.strokeStyle = tick === 0 ? PAL.edge : "rgba(48,53,57,0.6)";
    ctx.beginPath();
    ctx.moveTo(scaleW - 2, px(ty));
    ctx.lineTo(w - 6, px(ty));
    ctx.stroke();
    ctx.fillStyle = PAL.muted;
    ctx.fillText(String(tick), scaleW - 4, ty);
  }

  const labels = ["L", "R", "M", "S", auxLabel];
  const availW = w - scaleW - 8;
  const gap = 5;
  const colW = Math.max(12, Math.floor((availW - gap * 4) / 5));
  const segStep = 4;
  const segCount = Math.floor(meterH / segStep);

  for (let i = 0; i < 5; i++) {
    const cx = scaleW + 2 + i * (colW + gap);
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(cx, topY, colW, meterH);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(px(cx), px(topY), colW - 1, meterH - 1);

    const val = st.vals[i];
    const hold = st.holds[i];

    if (i === 4 && auxInvert) {
      // Top-down Gain Reduction column
      const grNorm = clamp(-val / 24, 0, 1);
      const lit = Math.round(grNorm * segCount);
      for (let s = 0; s < lit; s++) {
        const sy = topY + 2 + s * segStep;
        ctx.fillStyle = s > segCount * 0.65 ? PAL.fault : PAL.signal;
        ctx.fillRect(cx + 2, sy, colW - 4, 2.5);
      }
    } else {
      for (let s = 0; s < segCount; s++) {
        const sy = botY - (s + 1) * segStep + 1;
        const segDb = dbMin + ((s + 0.5) / segCount) * (dbMax - dbMin);
        if (segDb > val) continue;
        const col = segDb > -2 ? PAL.fault : segDb > -9 ? PAL.warn : i < 2 ? PAL.ok : PAL.info;
        ctx.fillStyle = col;
        ctx.fillRect(cx + 2, sy, colW - 4, 2.5);
      }
      const hy = dbToY(hold);
      ctx.fillStyle = PAL.ink;
      ctx.fillRect(cx + 1, Math.round(hy) - 1, colW - 2, 2);
    }

    const centerX = cx + colW * 0.5;
    ctx.font = `600 9px ${FONT_COND}`;
    ctx.fillStyle = i === 4 ? PAL.signal : PAL.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(labels[i], centerX, botY + 3);

    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    const disp = raw[i] <= -53 ? "-∞" : (i === 4 && auxInvert ? `${Math.round(raw[i])}` : raw[i].toFixed(1));
    ctx.fillText(disp, centerX, botY + 14);
  }

  // Bottom Phase Correlation Bar (-1 .. 0 .. +1)
  const corrY = h - corrH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(1, corrY, w - 2, corrH - 1);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(0, px(corrY));
  ctx.lineTo(w, px(corrY));
  ctx.stroke();

  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("PHASE", 7, corrY + corrH * 0.5);

  const bx = 46;
  const bw = Math.max(40, w - 92);
  const by = corrY + 8;
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(bx, by, bw, 6);
  const midX = bx + bw * 0.5;
  const curX = bx + clamp((st.corr + 1) * 0.5, 0, 1) * bw;
  ctx.fillStyle = st.corr < 0 ? PAL.fault : st.corr < 0.25 ? PAL.warn : PAL.ok;
  ctx.fillRect(Math.min(midX, curX), by, Math.max(2, Math.abs(curX - midX)), 6);
  ctx.fillStyle = PAL.edge;
  ctx.fillRect(Math.round(midX), by - 1, 1, 8);

  ctx.fillStyle = st.corr < 0 ? PAL.fault : PAL.ink;
  ctx.textAlign = "right";
  ctx.fillText(`${st.corr >= 0 ? "+" : ""}${st.corr.toFixed(2)}`, w - 7, corrY + corrH * 0.5);

  ctx.restore();
}
