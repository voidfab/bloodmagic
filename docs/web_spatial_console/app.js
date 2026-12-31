// SPDX-License-Identifier: MIT
import { createSpatialPanelStage } from "../components/spatial-panel-stage.js";

const STAGE_Y_OFFSET = 0.36;
const PANEL_DPR = 1.5;
const CAM_ANIM_INTERVAL_MS = 32;
const SPARK_CAP = 16;
const PRIMARY_SWIPE_STEP_PX = 1;
const PRIMARY_FADE_MS = 220;
const LOG_SEARCH_RECT = { x: 616, y: 16, w: 328, h: 42 };

const PANEL_BG = ["#080b0f", "#0a0d11", "#0a0d11", "#050607", "#080a0d"];

const PALETTE = {
  bg: "#07090b",
  panel: "#0b0e12",
  panelAlt: "#0f1318",
  line: "#1d242d",
  lineStrong: "#2f3a47",
  ink: "#eaeff3",
  muted: "#8c97a4",
  dim: "#5d6773",
  accent: "#ff713d",
  accentSoft: "rgba(255, 113, 61, 0.16)",
  nominal: "#4cd69a",
  degraded: "#f0b34c",
  critical: "#ff5a36",
  isolated: "#6ea3d1",
  program: "#e9eef2",
};

const FONT_DISPLAY = '"IBM Plex Sans Condensed", sans-serif';
const FONT_UI = '"Inter", -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

const PANEL_SPECS = [
  {
    id: 0,
    name: "blueprint",
    title: "Blueprint",
    logicalW: 1024,
    logicalH: 640,
    bezelM: 0.015,
    yaw: 0,
    pos: [0, STAGE_Y_OFFSET, 0],
    geom: { kind: "cylindrical", radiusM: 1.80, arcRad: 0.68, heightM: 0.86, concave: true },
  },
  {
    id: 1,
    name: "schematic",
    title: "Schematic",
    logicalW: 960,
    logicalH: 640,
    bezelM: 0.015,
    yaw: -0.68,
    pos: [0, STAGE_Y_OFFSET, 0],
    geom: { kind: "cylindrical", radiusM: 1.80, arcRad: 0.56, heightM: 0.82, concave: true },
  },
  {
    id: 2,
    name: "health",
    title: "Health",
    logicalW: 960,
    logicalH: 640,
    bezelM: 0.015,
    yaw: 0.68,
    pos: [0, STAGE_Y_OFFSET, 0],
    geom: { kind: "cylindrical", radiusM: 1.80, arcRad: 0.56, heightM: 0.82, concave: true },
  },
  {
    id: 3,
    name: "cameras",
    title: "Cameras",
    logicalW: 1024,
    logicalH: 576,
    bezelM: 0.015,
    yaw: 0,
    pos: [0, 0.78 + STAGE_Y_OFFSET, 0],
    geom: { kind: "cylindrical", radiusM: 1.80, arcRad: 0.72, heightM: 0.56, concave: true },
  },
  {
    id: 4,
    name: "logs",
    title: "Logs",
    logicalW: 960,
    logicalH: 440,
    bezelM: 0.015,
    yaw: -1.28,
    pos: [1.648, -0.18 + STAGE_Y_OFFSET, -0.493],
    geom: { kind: "planar", widthM: 0.92, heightM: 0.42 },
  },
];

// Dependency conduits mirrored from bm_security_console_app.entity_dependents.
const BLUEPRINT_EDGES = [
  [0, 1], [0, 2], [1, 4], [2, 5], [3, 1], [4, 2], [4, 5],
];

const OVERVIEW_CAM = {
  eye: [0.20, 0.56, 1.62],
  target: [0.24, 0.44, -1.55],
  fov: 1.03,
  glare: 0.65,
};

function makeModelMatrix(pos, yaw) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return new Float32Array([
    c, 0, -s, 0,
    0, 1, 0, 0,
    s, 0, c, 0,
    pos[0], pos[1], pos[2], 1,
  ]);
}

function perspective(fovRad, aspect, near, far) {
  const f = 1 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, far * nf, -1,
    0, 0, far * near * nf, 0,
  ]);
}

function lookAt(eye, target, up = [0, 1, 0]) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl; zy /= zl; zz /= zl;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  let xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl; xy /= xl; xz /= xl;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

function mulMat4(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = sum;
    }
  }
  return out;
}

function cameraRay(ndcX, ndcY, eye, target, fov, aspect) {
  let fx = target[0] - eye[0];
  let fy = target[1] - eye[1];
  let fz = target[2] - eye[2];
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;
  const upRef = Math.abs(fy) > 0.99 ? [0, 0, 1] : [0, 1, 0];
  let rx = fy * upRef[2] - fz * upRef[1];
  let ry = fz * upRef[0] - fx * upRef[2];
  let rz = fx * upRef[1] - fy * upRef[0];
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; ry /= rl; rz /= rl;
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;
  const halfH = Math.tan(fov * 0.5);
  const sx = ndcX * aspect * halfH;
  const sy = ndcY * halfH;
  let dx = fx + rx * sx + ux * sy;
  let dy = fy + ry * sx + uy * sy;
  let dz = fz + rz * sx + uz * sy;
  const dl = Math.hypot(dx, dy, dz) || 1;
  return { origin: [eye[0], eye[1], eye[2]], dir: [dx / dl, dy / dl, dz / dl] };
}

function raycastPanel(origin, dir, spec) {
  const tx = origin[0] - spec.pos[0];
  const ty = origin[1] - spec.pos[1];
  const tz = origin[2] - spec.pos[2];
  const c = Math.cos(-spec.yaw);
  const s = Math.sin(-spec.yaw);
  const ox = c * tx + s * tz;
  const oy = ty;
  const oz = -s * tx + c * tz;
  const dx = c * dir[0] + s * dir[2];
  const dy = dir[1];
  const dz = -s * dir[0] + c * dir[2];

  if (spec.geom.kind === "cylindrical") {
    const r = spec.geom.radiusM;
    const halfArc = spec.geom.arcRad * 0.5;
    const halfH = spec.geom.heightM * 0.5;
    const a = dx * dx + dz * dz;
    if (a < 1e-8) return null;
    const b = 2 * (ox * dx + oz * dz);
    const cc = ox * ox + oz * oz - r * r;
    const disc = b * b - 4 * a * cc;
    if (disc < 0) return null;
    const sq = Math.sqrt(disc);
    const t0 = (-b - sq) / (2 * a);
    const t1 = (-b + sq) / (2 * a);
    for (const t of [t0, t1]) {
      if (t <= 0.05) continue;
      const hx = ox + dx * t;
      const hy = oy + dy * t;
      const hz = oz + dz * t;
      if (Math.abs(hy) > halfH) continue;
      const ang = Math.atan2(hx, -hz);
      if (Math.abs(ang) > halfArc) continue;
      const u = (ang + halfArc) / spec.geom.arcRad;
      const v = 0.5 - hy / spec.geom.heightM;
      return { panelId: spec.id, t, u, v, lx: u * spec.logicalW, ly: v * spec.logicalH };
    }
    return null;
  }

  if (dz >= -1e-6) return null;
  const t = -oz / dz;
  if (t <= 0.05) return null;
  const hx = ox + dx * t;
  const hy = oy + dy * t;
  const hw = spec.geom.widthM * 0.5;
  const hh = spec.geom.heightM * 0.5;
  if (Math.abs(hx) > hw || Math.abs(hy) > hh) return null;
  const u = 0.5 + hx / spec.geom.widthM;
  const v = 0.5 - hy / spec.geom.heightM;
  return { panelId: spec.id, t, u, v, lx: u * spec.logicalW, ly: v * spec.logicalH };
}

function raycastAllPanels(origin, dir) {
  let best = null;
  for (const spec of PANEL_SPECS) {
    const hit = raycastPanel(origin, dir, spec);
    if (hit && (!best || hit.t < best.t)) best = hit;
  }
  return best;
}

function statusColor(status) {
  if (status === "Critical") return PALETTE.critical;
  if (status === "Degraded") return PALETTE.degraded;
  if (status === "Isolated") return PALETTE.isolated;
  return PALETTE.nominal;
}

function statusFill(status) {
  if (status === "Critical") return "rgba(255, 90, 54, 0.16)";
  if (status === "Degraded") return "rgba(240, 179, 76, 0.14)";
  if (status === "Isolated") return "rgba(110, 163, 209, 0.14)";
  return "rgba(76, 214, 154, 0.12)";
}

function formatUptime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function formatTimeMs(ms) {
  const t = Math.max(0, Math.floor(ms));
  const s = Math.floor(t / 1000) % 60;
  const m = Math.floor(t / 60000) % 60;
  const h = Math.floor(t / 3600000) % 24;
  const f = t % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(f).padStart(3, "0")}`;
}

function hitRect(x, y, rx, ry, rw, rh) {
  return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh;
}

function roundRect(ctx, x, y, w, h, r = 4) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function makeOffscreen(spec) {
  const c = document.createElement("canvas");
  c.width = Math.round(spec.logicalW * PANEL_DPR);
  c.height = Math.round(spec.logicalH * PANEL_DPR);
  const ctx = c.getContext("2d", { alpha: false });
  ctx.setTransform(PANEL_DPR, 0, 0, PANEL_DPR, 0, 0);
  return { canvas: c, ctx };
}

function makeGrainCanvas() {
  const c = document.createElement("canvas");
  c.width = 160;
  c.height = 96;
  const g = c.getContext("2d");
  const img = g.createImageData(160, 96);
  let seed = 0x51a7c3;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = (seed >>> 24) & 255;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 18;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function drawCornerTicks(ctx, x, y, w, h, len = 10, color = PALETTE.lineStrong) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
  ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
  ctx.moveTo(x, y + h - len); ctx.lineTo(x, y + h); ctx.lineTo(x + len, y + h);
  ctx.moveTo(x + w - len, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - len);
  ctx.stroke();
}

function drawBlueprintPanel(ctx, snap, hoverHit) {
  const W = 1024, H = 640;
  ctx.fillStyle = "#080b0f";
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural drafting grid
  ctx.strokeStyle = "rgba(140, 165, 190, 0.055)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 32) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
  for (let y = 0; y <= H; y += 32) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
  ctx.stroke();

  ctx.strokeStyle = "rgba(140, 165, 190, 0.11)";
  ctx.beginPath();
  for (let x = 0; x <= W; x += 128) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
  for (let y = 0; y <= H; y += 128) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
  ctx.stroke();

  // Isometric structural floorplate slab centered behind the nodes
  const zoom = snap.blueprint.zoom || 1;
  const cx = 512 + (snap.blueprint.pan_x || 0);
  const cy = 352 + (snap.blueprint.pan_y || 0);
  const sx = 248 * zoom;
  const sy = 124 * zoom;
  const slabPts = [
    [cx, cy - sy],
    [cx + sx * 1.18, cy],
    [cx, cy + sy * 1.18],
    [cx - sx * 1.18, cy],
  ];

  // Lower deck shadow slab
  ctx.fillStyle = "rgba(18, 25, 34, 0.65)";
  ctx.beginPath();
  ctx.moveTo(slabPts[0][0], slabPts[0][1] + 22);
  for (let i = 1; i < 4; i++) ctx.lineTo(slabPts[i][0], slabPts[i][1] + 22);
  ctx.closePath();
  ctx.fill();

  // Primary floorplate
  const grad = ctx.createLinearGradient(cx - sx, cy - sy, cx + sx, cy + sy);
  grad.addColorStop(0, "rgba(32, 46, 62, 0.82)");
  grad.addColorStop(1, "rgba(14, 20, 28, 0.92)");
  ctx.fillStyle = grad;
  ctx.strokeStyle = "rgba(165, 198, 224, 0.42)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(slabPts[0][0], slabPts[0][1]);
  for (let i = 1; i < 4; i++) ctx.lineTo(slabPts[i][0], slabPts[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle internal sector dividers
  ctx.strokeStyle = "rgba(130, 165, 195, 0.14)";
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 6]);
  for (const frac of [0.33, 0.66]) {
    ctx.beginPath();
    ctx.moveTo(slabPts[0][0] + (slabPts[3][0] - slabPts[0][0]) * frac, slabPts[0][1] + (slabPts[3][1] - slabPts[0][1]) * frac);
    ctx.lineTo(slabPts[1][0] + (slabPts[2][0] - slabPts[1][0]) * frac, slabPts[1][1] + (slabPts[2][1] - slabPts[1][1]) * frac);
    ctx.moveTo(slabPts[0][0] + (slabPts[1][0] - slabPts[0][0]) * frac, slabPts[0][1] + (slabPts[1][1] - slabPts[0][1]) * frac);
    ctx.lineTo(slabPts[3][0] + (slabPts[2][0] - slabPts[3][0]) * frac, slabPts[3][1] + (slabPts[2][1] - slabPts[3][1]) * frac);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Secondary upper exploded frame when exploded > 0.02
  const ex = snap.blueprint.explode_t || 0;
  if (ex > 0.02) {
    const lift = 68 * ex * zoom;
    ctx.strokeStyle = `rgba(255, 113, 61, ${0.22 + 0.25 * ex})`;
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(slabPts[0][0], slabPts[0][1] - lift);
    for (let i = 1; i < 4; i++) ctx.lineTo(slabPts[i][0], slabPts[i][1] - lift);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [px, py] of slabPts) {
      ctx.strokeStyle = "rgba(255, 113, 61, 0.22)";
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - lift); ctx.stroke();
    }
  }

  // Faint rack silhouettes
  const racks = [
    [cx - 88 * zoom, cy + 44 * zoom],
    [cx - 48 * zoom, cy + 64 * zoom],
    [cx + 62 * zoom, cy - 34 * zoom],
    [cx + 104 * zoom, cy - 14 * zoom],
  ];
  for (const [rx, ry] of racks) {
    ctx.fillStyle = "rgba(38, 52, 68, 0.45)";
    ctx.strokeStyle = "rgba(130, 165, 195, 0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx, ry - 18 * zoom);
    ctx.lineTo(rx + 18 * zoom, ry - 9 * zoom);
    ctx.lineTo(rx + 18 * zoom, ry + 14 * zoom);
    ctx.lineTo(rx, ry + 23 * zoom);
    ctx.lineTo(rx - 18 * zoom, ry + 14 * zoom);
    ctx.lineTo(rx - 18 * zoom, ry - 9 * zoom);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Signal / power conduits between entity nodes
  const nodes = snap.blueprint.nodes;
  const selIdx = snap.selected.idx;
  for (const [a, b] of BLUEPRINT_EDGES) {
    const na = nodes[a], nb = nodes[b];
    if (!na || !nb) continue;
    const isSel = a === selIdx || b === selIdx;
    ctx.strokeStyle = isSel ? "rgba(255, 113, 61, 0.85)" : "rgba(120, 155, 185, 0.34)";
    ctx.lineWidth = isSel ? 2.4 : 1.3;
    ctx.beginPath();
    const mx = (na.x + nb.x) * 0.5;
    ctx.moveTo(na.x, na.y);
    ctx.lineTo(mx, na.y);
    ctx.lineTo(mx, nb.y);
    ctx.lineTo(nb.x, nb.y);
    ctx.stroke();
    if (isSel) {
      ctx.fillStyle = PALETTE.accent;
      ctx.beginPath();
      ctx.arc(mx, (na.y + nb.y) * 0.5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Label offsets to prevent any overlapping callout tags
  const labelOffsets = [
    [-116, -68], // DOOR-B2
    [34, 42],    // RELAY-04
    [32, -56],   // VAULT-01
    [-124, 52],  // CAM-NORTH
    [30, -34],   // PWR-BUS-A
    [-116, -42], // AIRLOCK-3
  ];

  // Draw 6 interactive isometric entity nodes
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const col = statusColor(n.status);
    const hovered = hoverHit?.panelId === 0 && Math.hypot(hoverHit.lx - n.x, hoverHit.ly - n.y) <= 58;
    const drop = (24 + ex * 48) * zoom;

    // Elevation stem down to floor plane
    ctx.strokeStyle = n.selected ? "rgba(255, 113, 61, 0.55)" : "rgba(140, 165, 190, 0.25)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(n.x, n.y + 10); ctx.lineTo(n.x, n.y + drop); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = n.selected ? "rgba(255, 113, 61, 0.5)" : "rgba(140, 165, 190, 0.3)";
    ctx.beginPath(); ctx.ellipse(n.x, n.y + drop, 10 * zoom, 4.5 * zoom, 0, 0, Math.PI * 2); ctx.fill();

    // Selection reticle ring
    if (n.selected || hovered) {
      ctx.strokeStyle = n.selected ? PALETTE.accent : "rgba(234, 239, 243, 0.65)";
      ctx.lineWidth = n.selected ? 2.4 : 1.5;
      ctx.beginPath(); ctx.arc(n.x, n.y, n.selected ? 31 : 27, 0, Math.PI * 2); ctx.stroke();
      if (n.selected) {
        ctx.strokeStyle = "rgba(255, 113, 61, 0.28)";
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(n.x, n.y, 35, 0, Math.PI * 2); ctx.stroke();
        for (let k = 0; k < 4; k++) {
          const a = k * (Math.PI * 0.5) + Math.PI * 0.25;
          ctx.strokeStyle = PALETTE.accent;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(n.x + Math.cos(a) * 26, n.y + Math.sin(a) * 26);
          ctx.lineTo(n.x + Math.cos(a) * 39, n.y + Math.sin(a) * 39);
          ctx.stroke();
        }
      }
    }

    // Isometric cube node glyph
    const r = n.selected ? 18 : 15;
    const h = r * 0.58;
    ctx.beginPath();
    ctx.moveTo(n.x, n.y - r * 0.85);
    ctx.lineTo(n.x + r, n.y - r * 0.25);
    ctx.lineTo(n.x, n.y + r * 0.35);
    ctx.lineTo(n.x - r, n.y - r * 0.25);
    ctx.closePath();
    ctx.fillStyle = n.selected ? col : `${col}cc`;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(n.x - r, n.y - r * 0.25);
    ctx.lineTo(n.x, n.y + r * 0.35);
    ctx.lineTo(n.x, n.y + r * 0.35 + h);
    ctx.lineTo(n.x - r, n.y - r * 0.25 + h);
    ctx.closePath();
    ctx.fillStyle = "#171f28";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(n.x + r, n.y - r * 0.25);
    ctx.lineTo(n.x, n.y + r * 0.35);
    ctx.lineTo(n.x, n.y + r * 0.35 + h);
    ctx.lineTo(n.x + r, n.y - r * 0.25 + h);
    ctx.closePath();
    ctx.fillStyle = "#0f151c";
    ctx.fill();

    ctx.strokeStyle = n.selected ? PALETTE.ink : "rgba(234,239,243,0.4)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(n.x, n.y - r * 0.85);
    ctx.lineTo(n.x + r, n.y - r * 0.25);
    ctx.lineTo(n.x + r, n.y - r * 0.25 + h);
    ctx.lineTo(n.x, n.y + r * 0.35 + h);
    ctx.lineTo(n.x - r, n.y - r * 0.25 + h);
    ctx.lineTo(n.x - r, n.y - r * 0.25);
    ctx.closePath();
    ctx.stroke();

    // Callout leader + crisp entity tag
    const [ox, oy] = labelOffsets[i] || [26, -34];
    const tagW = 148, tagH = 38;
    const tx = Math.max(16, Math.min(W - tagW - 16, n.x + ox));
    const ty = Math.max(88, Math.min(H - 98, n.y + oy));
    ctx.strokeStyle = n.selected ? "rgba(255, 113, 61, 0.85)" : "rgba(155, 180, 205, 0.45)";
    ctx.lineWidth = n.selected ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.moveTo(n.x + (ox < 0 ? -16 : 16), n.y - 4);
    ctx.lineTo(tx + (ox < 0 ? tagW : 0), ty + tagH * 0.5);
    ctx.stroke();

    roundRect(ctx, tx, ty, tagW, tagH, 3);
    ctx.fillStyle = n.selected ? "rgba(38, 20, 14, 0.96)" : "rgba(12, 17, 23, 0.94)";
    ctx.fill();
    ctx.strokeStyle = n.selected ? PALETTE.accent : "rgba(145, 172, 196, 0.36)";
    ctx.lineWidth = n.selected ? 2.0 : 1.2;
    ctx.stroke();

    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(tx + 14, ty + tagH * 0.5, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `600 15px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(n.id, tx + 26, ty + tagH * 0.5 + 0.5);
  }

  // Header strip
  ctx.fillStyle = "rgba(8, 11, 15, 0.88)";
  ctx.fillRect(0, 0, W, 76);
  ctx.fillStyle = PALETTE.line;
  ctx.fillRect(0, 76, W, 1);

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 12px ${FONT_MONO}`;
  ctx.fillText("SECTOR B2 · ISOMETRIC FLOORPLATE", 26, 28);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `600 28px ${FONT_DISPLAY}`;
  ctx.fillText("FACILITY BLUEPRINT", 26, 58);

  // Explode toggle button at exact WASM rect (824, 20, 180, 44)
  const expHover = hoverHit?.panelId === 0 && hitRect(hoverHit.lx, hoverHit.ly, 824, 20, 180, 44);
  roundRect(ctx, 824, 20, 180, 44, 4);
  ctx.fillStyle = snap.blueprint.exploded
    ? "rgba(255, 113, 61, 0.22)"
    : expHover ? "rgba(255, 255, 255, 0.08)" : "rgba(18, 22, 28, 0.92)";
  ctx.fill();
  ctx.strokeStyle = snap.blueprint.exploded ? PALETTE.accent : expHover ? PALETTE.ink : PALETTE.lineStrong;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = snap.blueprint.exploded ? PALETTE.accent : PALETTE.ink;
  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(snap.blueprint.exploded ? "EXPLODED: ON" : "EXPLODE VIEW", 824 + 90, 42);

  // Footer strip
  ctx.fillStyle = "rgba(8, 11, 15, 0.86)";
  ctx.fillRect(0, H - 48, W, 48);
  ctx.fillStyle = PALETTE.line;
  ctx.fillRect(0, H - 48, W, 1);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.fillText(`SELECTED  ${snap.selected.id}`, 26, H - 24);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 12px ${FONT_MONO}`;
  ctx.fillText(`·  ${snap.selected.zone}  ·  ZOOM ${Math.round(zoom * 100)}%`, 216, H - 24);

  ctx.textAlign = "right";
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText("CLICK NODE TO CROSS-FILTER  ·  SCROLL ZOOM", W - 26, H - 24);

  drawCornerTicks(ctx, 10, 10, W - 20, H - 20, 14, "rgba(255, 255, 255, 0.16)");
}

function drawSchematicPanel(ctx, snap, hoverHit) {
  const W = 960, H = 640;
  const sel = snap.selected;
  const stCol = statusColor(sel.status);

  ctx.fillStyle = "#0a0d11";
  ctx.fillRect(0, 0, W, H);

  // Subtle dot matrix
  ctx.fillStyle = "rgba(160, 180, 200, 0.08)";
  for (let y = 96; y < 470; y += 28) {
    for (let x = 28; x < W - 20; x += 28) {
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }

  // Header
  ctx.fillStyle = PALETTE.panelAlt;
  ctx.fillRect(0, 0, W, 92);
  ctx.fillStyle = PALETTE.line;
  ctx.fillRect(0, 92, W, 1);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 12px ${FONT_MONO}`;
  ctx.fillText(`COMPONENT SCHEMATIC  ·  ${sel.zone.toUpperCase()}`, 28, 30);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `600 34px ${FONT_DISPLAY}`;
  ctx.fillText(sel.id, 28, 69);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 18px ${FONT_UI}`;
  ctx.fillText(sel.label, 198, 66);

  // Status pill top-right
  roundRect(ctx, W - 186, 26, 158, 40, 4);
  ctx.fillStyle = statusFill(sel.status);
  ctx.fill();
  ctx.strokeStyle = stCol;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = stCol;
  ctx.font = `600 14px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(sel.status.toUpperCase(), W - 107, 46);

  // Main schematic diagram frame
  roundRect(ctx, 28, 114, W - 56, 336, 4);
  ctx.fillStyle = "rgba(8, 11, 15, 0.72)";
  ctx.fill();
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Left vertical power busbar
  const railX = 112;
  ctx.strokeStyle = sel.isolated ? PALETTE.isolated : PALETTE.accent;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(railX, 148); ctx.lineTo(railX, 412); ctx.stroke();
  ctx.fillStyle = sel.isolated ? PALETTE.isolated : PALETTE.accent;
  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.fillText(sel.power_rail, railX, 134);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `400 11px ${FONT_MONO}`;
  ctx.fillText("SUPPLY BUS", railX, 430);

  // Series breaker symbol between busbar and controller
  const brkY = 236;
  ctx.strokeStyle = sel.isolated ? PALETTE.isolated : stCol;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(railX, brkY);
  ctx.lineTo(222, brkY);
  ctx.moveTo(318, brkY);
  ctx.lineTo(400, brkY);
  ctx.stroke();

  // Breaker housing
  roundRect(ctx, 206, brkY - 46, 128, 92, 4);
  ctx.fillStyle = sel.isolated ? "rgba(110, 163, 209, 0.12)" : "rgba(255, 113, 61, 0.08)";
  ctx.fill();
  ctx.strokeStyle = sel.isolated ? PALETTE.isolated : PALETTE.lineStrong;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Breaker contact blade (open when isolated!)
  ctx.strokeStyle = sel.isolated ? PALETTE.isolated : PALETTE.nominal;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(226, brkY);
  if (sel.isolated) {
    ctx.lineTo(304, brkY - 30);
  } else {
    ctx.lineTo(314, brkY);
  }
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath(); ctx.arc(224, brkY, 5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(316, brkY, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = sel.isolated ? PALETTE.isolated : PALETTE.muted;
  ctx.font = `600 12px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.fillText(sel.isolated ? "OPEN · ISOL" : "BREAKER CB1", 270, brkY + 30);

  // Return ground / signal rail to module
  ctx.strokeStyle = "rgba(140, 165, 190, 0.45)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(railX, 336);
  ctx.lineTo(400, 336);
  ctx.stroke();
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 12px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.fillText(sel.signal_rail, 260, 358);

  // Central Controller IC Module
  const icX = 400, icY = 156, icW = 266, icH = 248;
  roundRect(ctx, icX, icY, icW, icH, 6);
  ctx.fillStyle = "#10151b";
  ctx.fill();
  ctx.strokeStyle = stCol;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header band inside IC
  ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
  ctx.fillRect(icX + 1, icY + 1, icW - 2, 46);
  ctx.fillStyle = PALETTE.line;
  ctx.fillRect(icX, icY + 47, icW, 1);
  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `600 22px ${FONT_DISPLAY}`;
  ctx.fillText(sel.id, icX + 18, icY + 25);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `400 11px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.fillText(`CTRL-${sel.idx}`, icX + icW - 16, icY + 25);

  // Load bar inside IC
  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 12px ${FONT_MONO}`;
  ctx.fillText("LOAD", icX + 18, icY + 86);
  ctx.textAlign = "right";
  ctx.fillStyle = PALETTE.ink;
  ctx.fillText(`${Math.round(sel.load_pct)}%`, icX + icW - 18, icY + 86);
  roundRect(ctx, icX + 18, icY + 100, icW - 36, 12, 2);
  ctx.fillStyle = "#1a222c";
  ctx.fill();
  roundRect(ctx, icX + 18, icY + 100, Math.max(0, (icW - 36) * Math.min(1, sel.load_pct / 100)), 12, 2);
  ctx.fillStyle = sel.isolated ? PALETTE.isolated : sel.load_pct > 75 ? PALETTE.critical : sel.load_pct > 55 ? PALETTE.degraded : PALETTE.nominal;
  ctx.fill();

  // Internal relay & thermal status readout
  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 12px ${FONT_MONO}`;
  ctx.fillText("TEMP", icX + 18, icY + 148);
  ctx.textAlign = "right";
  ctx.fillStyle = sel.temp_c > 48 ? PALETTE.critical : PALETTE.ink;
  ctx.font = `600 16px ${FONT_MONO}`;
  ctx.fillText(`${sel.temp_c.toFixed(1)} °C`, icX + icW - 18, icY + 148);

  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 12px ${FONT_MONO}`;
  ctx.fillText("ALERT", icX + 18, icY + 186);
  ctx.textAlign = "right";
  ctx.fillStyle = sel.alert_acked ? PALETTE.nominal : PALETTE.accent;
  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.fillText(sel.alert_acked ? "ACKED" : "ACTIVE", icX + icW - 18, icY + 186);

  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 12px ${FONT_MONO}`;
  ctx.fillText("UPTIME", icX + 18, icY + 220);
  ctx.textAlign = "right";
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `500 13px ${FONT_MONO}`;
  ctx.fillText(formatUptime(sel.uptime_s), icX + icW - 18, icY + 220);

  // 4 Signal Pins right side
  const pinNames = ["P1  PWR_OK", "P2  LATCH", "P3  SENSE", "P4  LINK"];
  for (let i = 0; i < 4; i++) {
    const py = icY + 46 + i * 52;
    const pstate = sel.pins[i] || "LOW";
    const pcol = pstate === "FAULT" ? PALETTE.critical
      : pstate === "HIGH" ? PALETTE.nominal
      : pstate === "ISOL" ? PALETTE.isolated
      : pstate === "HI-Z" ? PALETTE.degraded
      : PALETTE.muted;
    ctx.strokeStyle = pcol;
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(icX + icW, py); ctx.lineTo(748, py); ctx.stroke();
    ctx.fillStyle = pcol;
    ctx.beginPath(); ctx.arc(icX + icW, py, 4.5, 0, Math.PI * 2); ctx.fill();

    roundRect(ctx, 748, py - 18, 152, 36, 3);
    ctx.fillStyle = "#0e1318";
    ctx.fill();
    ctx.strokeStyle = pcol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 11px ${FONT_MONO}`;
    ctx.fillText(pinNames[i], 758, py + 1);
    ctx.textAlign = "right";
    ctx.fillStyle = pcol;
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.fillText(pstate, 890, py + 1);
  }

  // Bottom Telemetry Metric Cards
  const cards = [
    ["VOLTAGE", `${sel.voltage_v.toFixed(1)} V`, sel.isolated ? PALETTE.isolated : PALETTE.ink],
    ["CURRENT", `${sel.current_a.toFixed(1)} A`, sel.isolated ? PALETTE.isolated : PALETTE.ink],
    ["LATENCY", `${sel.latency_ms.toFixed(1)} ms`, sel.latency_ms > 35 ? PALETTE.critical : sel.latency_ms > 15 ? PALETTE.degraded : PALETTE.nominal],
    ["THERMAL", `${sel.temp_c.toFixed(1)} °C`, sel.temp_c > 48 ? PALETTE.critical : PALETTE.ink],
  ];
  for (let i = 0; i < cards.length; i++) {
    const cx = 28 + i * 164;
    roundRect(ctx, cx, 476, 152, 116, 4);
    ctx.fillStyle = PALETTE.panelAlt;
    ctx.fill();
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 11px ${FONT_MONO}`;
    ctx.fillText(cards[i][0], cx + 16, 506);
    ctx.fillStyle = cards[i][2];
    ctx.font = `600 28px ${FONT_DISPLAY}`;
    ctx.fillText(cards[i][1], cx + 16, 558);
  }

  // Isolate Breaker button at exact WASM rect (700, 528, 224, 64)
  const isoHover = hoverHit?.panelId === 1 && hitRect(hoverHit.lx, hoverHit.ly, 700, 528, 224, 64);
  roundRect(ctx, 700, 528, 224, 64, 4);
  ctx.fillStyle = sel.isolated
    ? "rgba(110, 163, 209, 0.22)"
    : isoHover ? "rgba(255, 113, 61, 0.28)" : "rgba(255, 113, 61, 0.14)";
  ctx.fill();
  ctx.strokeStyle = sel.isolated ? PALETTE.isolated : PALETTE.accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = sel.isolated ? PALETTE.isolated : PALETTE.ink;
  ctx.font = `600 15px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(sel.isolated ? "RESTORE BREAKER" : "ISOLATE BREAKER", 700 + 112, 560);

  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `400 11px ${FONT_MONO}`;
  ctx.fillText("BREAKER INTERLOCK  ·  CB1", 924, 514);

  drawCornerTicks(ctx, 10, 10, W - 20, H - 20, 14, "rgba(255, 255, 255, 0.14)");
}

function drawHealthPanel(ctx, snap, sparkHistory, hoverHit) {
  const W = 960, H = 640;
  ctx.fillStyle = "#0a0d11";
  ctx.fillRect(0, 0, W, H);

  // Header
  ctx.fillStyle = PALETTE.panelAlt;
  ctx.fillRect(0, 0, W, 68);
  ctx.fillStyle = PALETTE.line;
  ctx.fillRect(0, 68, W, 1);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `600 28px ${FONT_DISPLAY}`;
  ctx.fillText("HEALTH MATRIX", 26, 36);

  // Summary counts right-aligned
  const chips = [
    [`${snap.health.nominal} NOM`, PALETTE.nominal],
    [`${snap.health.degraded} DEG`, PALETTE.degraded],
    [`${snap.health.critical} CRIT`, PALETTE.critical],
    [`${snap.health.isolated} ISOL`, PALETTE.isolated],
  ];
  let cx = W - 26;
  ctx.font = `600 12px ${FONT_MONO}`;
  for (let i = chips.length - 1; i >= 0; i--) {
    const [label, col] = chips[i];
    const cw = 78;
    cx -= cw;
    roundRect(ctx, cx, 19, cw, 30, 3);
    ctx.fillStyle = "rgba(10, 14, 18, 0.9)";
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.textAlign = "center";
    ctx.fillText(label, cx + cw * 0.5, 34.5);
    cx -= 8;
  }

  // Column labels
  ctx.font = `500 11px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.dim;
  ctx.textAlign = "left";
  ctx.fillText("ENTITY", 44, 82);
  ctx.fillText("STATUS", 232, 82);
  ctx.fillText("LOAD", 394, 82);
  ctx.fillText("TEMP", 548, 82);
  ctx.fillText("TREND", 638, 82);
  ctx.fillText("UPTIME", 812, 82);

  // 6 clickable entity rows at exact WASM coords (x=24, y=92+i*68, w=912, h=64)
  const ents = snap.health.entities;
  for (let i = 0; i < ents.length; i++) {
    const e = ents[i];
    const ry = 92 + i * 68;
    const isSel = i === snap.selected.idx;
    const hovered = hoverHit?.panelId === 2 && hitRect(hoverHit.lx, hoverHit.ly, 24, ry, 912, 64);
    const col = statusColor(e.status);

    roundRect(ctx, 24, ry, 912, 64, 4);
    ctx.fillStyle = isSel
      ? "rgba(255, 113, 61, 0.13)"
      : hovered ? "rgba(255, 255, 255, 0.05)" : i % 2 === 0 ? "rgba(15, 19, 24, 0.85)" : "rgba(11, 14, 18, 0.85)";
    ctx.fill();
    ctx.strokeStyle = isSel ? PALETTE.accent : hovered ? PALETTE.lineStrong : PALETTE.line;
    ctx.lineWidth = isSel ? 1.8 : 1;
    ctx.stroke();

    if (isSel) {
      ctx.fillStyle = PALETTE.accent;
      ctx.fillRect(24, ry + 1, 5, 62);
    }

    // Entity ID
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `600 18px ${FONT_MONO}`;
    ctx.fillText(e.id, 44, ry + 26);
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `400 11px ${FONT_MONO}`;
    ctx.fillText(e.isolated ? "BREAKER OPEN" : e.acked ? "ACKED" : "UNACKED", 44, ry + 48);

    // Status Pill
    roundRect(ctx, 232, ry + 18, 126, 28, 3);
    ctx.fillStyle = statusFill(e.status);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText(e.status.toUpperCase(), 295, ry + 32.5);

    // Load bar + value
    const bx = 394, bw = 128;
    roundRect(ctx, bx, ry + 26, bw, 10, 2);
    ctx.fillStyle = "#1a222c";
    ctx.fill();
    roundRect(ctx, bx, ry + 26, Math.max(0, bw * Math.min(1, e.load_pct / 100)), 10, 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.textAlign = "left";
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 11px ${FONT_MONO}`;
    ctx.fillText(`${Math.round(e.load_pct)}%`, bx, ry + 49);

    // Temp
    ctx.fillStyle = e.temp_c > 48 ? PALETTE.critical : PALETTE.ink;
    ctx.font = `500 15px ${FONT_MONO}`;
    ctx.fillText(`${e.temp_c.toFixed(1)}°`, 548, ry + 33);

    // Sparkline
    const sp = sparkHistory[i];
    const sx = 638, sy = ry + 14, sw = 148, sh = 36;
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(sx, sy, sw, sh);
    {
      // The newest reading is at the right. Until there are enough, the left stays empty.
      const pxAt = (k) => sx + ((SPARK_CAP - sp.length + k) / (SPARK_CAP - 1)) * sw;
      let lo = Math.min(...sp) - 1.5;
      let hi = Math.max(...sp) + 1.5;
      if (hi - lo < 4) { lo -= 2; hi += 2; }
      ctx.beginPath();
      for (let k = 0; k < sp.length; k++) {
        const px = pxAt(k);
        const py = sy + sh - ((sp[k] - lo) / (hi - lo)) * sh;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.lineTo(sx + sw, sy + sh);
      ctx.lineTo(pxAt(0), sy + sh);
      ctx.closePath();
      ctx.fillStyle = statusFill(e.status);
      ctx.fill();
      const lastY = sy + sh - ((sp[sp.length - 1] - lo) / (hi - lo)) * sh;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(sx + sw, lastY, 3, 0, Math.PI * 2); ctx.fill();
    }

    // Uptime
    ctx.textAlign = "left";
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 14px ${FONT_MONO}`;
    ctx.fillText(formatUptime(e.uptime_s), 812, ry + 33);

    // Unacked dot
    if (!e.isolated && !e.acked && (e.status === "Critical" || e.status === "Degraded")) {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(918, ry + 32, 5.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Footer
  ctx.fillStyle = PALETTE.panelAlt;
  ctx.fillRect(0, 514, W, H - 514);
  ctx.fillStyle = PALETTE.line;
  ctx.fillRect(0, 514, W, 1);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = snap.health.unacked > 0 ? PALETTE.critical : PALETTE.nominal;
  ctx.font = `600 18px ${FONT_MONO}`;
  ctx.fillText(`${snap.health.unacked} UNACKED ALERTS`, 28, 566);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 13px ${FONT_MONO}`;
  ctx.fillText(`ACTIVE: ${snap.selected.id}  ·  CLICK ROW TO SELECT`, 28, 592);

  // Ack Alert button at exact WASM rect (704, 540, 220, 58)
  const canAck = !snap.selected.alert_acked && !snap.selected.isolated;
  const ackHover = hoverHit?.panelId === 2 && hitRect(hoverHit.lx, hoverHit.ly, 704, 540, 220, 58);
  roundRect(ctx, 704, 540, 220, 58, 4);
  ctx.fillStyle = canAck
    ? ackHover ? "rgba(255, 113, 61, 0.30)" : "rgba(255, 113, 61, 0.16)"
    : "rgba(255, 255, 255, 0.03)";
  ctx.fill();
  ctx.strokeStyle = canAck ? PALETTE.accent : PALETTE.line;
  ctx.lineWidth = canAck ? 2 : 1;
  ctx.stroke();
  ctx.fillStyle = canAck ? PALETTE.ink : PALETTE.dim;
  ctx.font = `600 15px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(canAck ? "ACK ALERT" : "ACKNOWLEDGED", 704 + 110, 569);

  drawCornerTicks(ctx, 10, 10, W - 20, H - 20, 14, "rgba(255, 255, 255, 0.14)");
}

function drawCorridorFeed(ctx, x, y, w, h, t, alertOn) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, "#141a21");
  g.addColorStop(0.50, "#242c35");
  g.addColorStop(1, "#0d1116");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  const vx = x + w * 0.5 + Math.sin(t * 0.25) * 3;
  const vy = y + h * 0.49;

  // Lit floor walkway reflection trapezoid
  const fg = ctx.createLinearGradient(vx, vy + h * 0.06, vx, y + h);
  fg.addColorStop(0, alertOn ? "rgba(255, 92, 56, 0.24)" : "rgba(180, 205, 225, 0.16)");
  fg.addColorStop(1, "rgba(12, 16, 20, 0.1)");
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(vx - w * 0.09, vy + h * 0.09);
  ctx.lineTo(vx + w * 0.09, vy + h * 0.09);
  ctx.lineTo(vx + w * 0.34, y + h);
  ctx.lineTo(vx - w * 0.34, y + h);
  ctx.closePath();
  ctx.fill();

  // Perspective bulkhead ribs + overhead ceiling luminaires
  for (let i = 1; i <= 7; i++) {
    const k = Math.pow(i / 7, 1.38);
    const rw = w * 0.98 * k;
    const rh = h * 0.94 * k;
    ctx.strokeStyle = `rgba(195, 210, 226, ${0.14 + 0.22 * k})`;
    ctx.lineWidth = 1.4 + k * 1.1;
    ctx.strokeRect(vx - rw * 0.5, vy - rh * 0.5, rw, rh);
    const isStrobe = alertOn && (i === 2 || i === 4);
    ctx.fillStyle = isStrobe
      ? `rgba(255, 92, 52, ${0.65 + 0.35 * Math.sin(t * 7)})`
      : `rgba(225, 236, 246, ${0.32 + 0.38 * (1 - k * 0.35)})`;
    ctx.fillRect(vx - rw * 0.18, vy - rh * 0.47, rw * 0.36, 3.5 + k * 2.5);
  }

  // Perspective corner lines + safety floor lane ticks
  ctx.strokeStyle = "rgba(185, 200, 215, 0.28)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(vx - w * 0.09, vy - h * 0.09);
  ctx.moveTo(x + w, y); ctx.lineTo(vx + w * 0.09, vy - h * 0.09);
  ctx.moveTo(x, y + h); ctx.lineTo(vx - w * 0.09, vy + h * 0.09);
  ctx.moveTo(x + w, y + h); ctx.lineTo(vx + w * 0.09, vy + h * 0.09);
  ctx.stroke();

  // Armored blast door B2 with stencil markings & beacon
  const dw = w * 0.18, dh = h * 0.30;
  ctx.fillStyle = "#2b333d";
  ctx.fillRect(vx - dw * 0.5, vy - dh * 0.46, dw, dh);
  ctx.strokeStyle = alertOn ? PALETTE.critical : "rgba(220, 232, 242, 0.65)";
  ctx.lineWidth = 2.2;
  ctx.strokeRect(vx - dw * 0.5, vy - dh * 0.46, dw, dh);
  ctx.fillStyle = "#12171d";
  ctx.fillRect(vx - dw * 0.32, vy - dh * 0.32, dw * 0.64, dh * 0.22);
  ctx.fillStyle = alertOn ? PALETTE.critical : "rgba(210, 224, 236, 0.72)";
  ctx.font = `600 ${Math.max(10, Math.round(dw * 0.22))}px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("B2", vx, vy + dh * 0.14);

  // Subtle beacon lamp above door
  const p = alertOn ? 0.55 + 0.45 * Math.sin(t * 6.5) : 0.4;
  ctx.fillStyle = alertOn ? `rgba(255, 86, 48, ${0.85 * p})` : "rgba(76, 214, 154, 0.6)";
  ctx.fillRect(vx - dw * 0.16, vy - dh * 0.54, dw * 0.32, Math.max(4, h * 0.018));

  // Subtle alert wash on door when critical
  if (alertOn) {
    const rg = ctx.createRadialGradient(vx, vy - dh * 0.38, 4, vx, vy - dh * 0.3, w * 0.36);
    rg.addColorStop(0, `rgba(255, 92, 52, ${0.42 * p})`);
    rg.addColorStop(0.5, `rgba(255, 72, 36, ${0.14 * p})`);
    rg.addColorStop(1, "rgba(255, 86, 48, 0)");
    ctx.fillStyle = rg;
    ctx.fillRect(x, y, w, h);
  }
}

function drawPerimeterFeed(ctx, x, y, w, h, t) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, "#09130f");
  g.addColorStop(0.55, "#11241c");
  g.addColorStop(1, "#08120e");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  // Horizon tarmac & mist band
  const hz = y + h * 0.6;
  ctx.fillStyle = "rgba(110, 210, 155, 0.08)";
  ctx.fillRect(x, hz - 12 + Math.sin(t * 0.7) * 4, w, 24);

  // Sweeping spotlight beam
  const bx = x + w * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(t * 0.55)));
  const bg = ctx.createLinearGradient(bx, y + h * 0.1, bx, hz + h * 0.25);
  bg.addColorStop(0, "rgba(165, 245, 195, 0.03)");
  bg.addColorStop(1, "rgba(165, 245, 195, 0.22)");
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(bx - 16, y + h * 0.08);
  ctx.lineTo(bx + 16, y + h * 0.08);
  ctx.lineTo(bx + w * 0.2, y + h);
  ctx.lineTo(bx - w * 0.2, y + h);
  ctx.closePath();
  ctx.fill();

  // Bollard lights
  for (let i = 0; i < 6; i++) {
    const px = x + w * (0.1 + i * 0.16);
    ctx.fillStyle = "rgba(190, 250, 210, 0.65)";
    ctx.fillRect(px - 2, hz - 14, 4, 3);
    ctx.fillStyle = "rgba(40, 85, 62, 0.55)";
    ctx.fillRect(px - 1.5, hz - 11, 3, 18);
  }

  // Chain-link diamond fence foreground
  ctx.strokeStyle = "rgba(130, 215, 165, 0.16)";
  ctx.lineWidth = 1;
  const step = 20;
  ctx.beginPath();
  for (let i = -h; i < w + h; i += step) {
    ctx.moveTo(x + i, y + h * 0.2); ctx.lineTo(x + i + h * 0.8, y + h);
    ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + h * 0.8, y + h * 0.2);
  }
  ctx.stroke();

  // Top rail
  ctx.strokeStyle = "rgba(165, 235, 190, 0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y + h * 0.2); ctx.lineTo(x + w, y + h * 0.2); ctx.stroke();
}

function drawVaultThermalFeed(ctx, x, y, w, h, t) {
  const cx = x + w * 0.5;
  const cy = y + h * 0.52;
  const r = Math.min(w, h) * 0.34;
  const bg = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, Math.max(w, h) * 0.62);
  bg.addColorStop(0, "#e8844c");
  bg.addColorStop(0.28, "#8c3723");
  bg.addColorStop(0.6, "#273750");
  bg.addColorStop(1, "#0b1018");
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  // Vault circular door ring + animated locking bolts
  ctx.strokeStyle = "rgba(255, 198, 138, 0.65)";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();

  ctx.strokeStyle = "rgba(255, 148, 86, 0.42)";
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2); ctx.stroke();

  const spin = t * 0.18;
  for (let i = 0; i < 8; i++) {
    const a = spin + i * (Math.PI / 4);
    ctx.strokeStyle = "rgba(255, 218, 175, 0.75)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.76, cy + Math.sin(a) * r * 0.76);
    ctx.lineTo(cx + Math.cos(a) * r * 1.02, cy + Math.sin(a) * r * 1.02);
    ctx.stroke();
  }

  // Handwheel spokes
  ctx.strokeStyle = "rgba(255, 232, 200, 0.7)";
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = -spin * 1.4 + i * (Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * r * 0.34, cy - Math.sin(a) * r * 0.34);
    ctx.lineTo(cx + Math.cos(a) * r * 0.34, cy + Math.sin(a) * r * 0.34);
    ctx.stroke();
  }

  // Thermal isotherm rings
  ctx.strokeStyle = "rgba(255, 180, 110, 0.2)";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  const pr = r * (1.18 + 0.08 * Math.sin(t * 2.2));
  ctx.beginPath(); ctx.arc(cx, cy, pr, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
}

function drawRackAisleFeed(ctx, x, y, w, h, t) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, "#0b1118");
  g.addColorStop(0.5, "#111a24");
  g.addColorStop(1, "#070b10");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  const vx = x + w * 0.5;
  const vy = y + h * 0.46;

  // Floor reflection rails
  ctx.strokeStyle = "rgba(110, 163, 209, 0.22)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.22, y + h); ctx.lineTo(vx - 20, vy + 24);
  ctx.moveTo(x + w * 0.78, y + h); ctx.lineTo(vx + 20, vy + 24);
  ctx.stroke();

  // Rack bays left & right with blinking telemetry LEDs
  for (let side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const k = 0.2 + i * 0.14;
      const rx = vx + side * (w * 0.07 + w * 0.36 * k);
      const ry = vy - h * 0.34 * k;
      const rw = 10 + 38 * k;
      const rh = 34 + 140 * k;
      ctx.fillStyle = "#16202b";
      ctx.strokeStyle = "rgba(130, 165, 195, 0.28)";
      ctx.lineWidth = 1;
      ctx.fillRect(rx - rw * 0.5, ry, rw, rh);
      ctx.strokeRect(rx - rw * 0.5, ry, rw, rh);
      for (let row = 0; row < 6; row++) {
        const ly = ry + 8 + row * (rh - 16) / 6;
        const blink = Math.sin(t * (2.5 + row * 0.7) + i * 1.9 + side) > 0.1;
        ctx.fillStyle = blink
          ? (row === 1 && i === 3 ? PALETTE.accent : "rgba(76, 214, 154, 0.85)")
          : "rgba(90, 110, 130, 0.35)";
        ctx.fillRect(rx - rw * 0.3, ly, Math.max(2, rw * 0.14), 2.5);
        ctx.fillStyle = "rgba(110, 163, 209, 0.45)";
        ctx.fillRect(rx + rw * 0.05, ly, Math.max(2, rw * 0.22), 2);
      }
    }
  }

  // Horizontal IR scan sweep
  const sy = y + ((t * 42) % h);
  ctx.fillStyle = "rgba(110, 163, 209, 0.12)";
  ctx.fillRect(x, sy - 6, w, 12);
}

function drawCamerasPanel(ctx, snap, grainCanvas, timeS, hoverHit) {
  const W = 1024, H = 576;
  ctx.fillStyle = "#050607";
  ctx.fillRect(0, 0, W, H);

  const solo = snap.cameras.solo;
  const tiles = solo !== null && solo !== undefined
    ? [{ tile: solo, x: 8, y: 8, w: 1008, h: 560 }]
    : [
        { tile: 0, x: 8, y: 8, w: 500, h: 276 },
        { tile: 1, x: 516, y: 8, w: 500, h: 276 },
        { tile: 2, x: 8, y: 292, w: 500, h: 276 },
        { tile: 3, x: 516, y: 292, w: 500, h: 276 },
      ];

  const feedMeta = [
    { label: "CAM-B2", sub: "B2-ENTRY · IR" },
    { label: "CAM-PERIM", sub: "RING-EAST · NV" },
    { label: "CAM-VAULT", sub: "CORE-A · THERM" },
    { label: "CAM-BUS", sub: "SUBSTATION · SW" },
  ];

  const doorAlert = snap.health.entities[0] && snap.health.entities[0].status === "Critical" && !snap.health.entities[0].isolated && !snap.health.entities[0].acked;

  for (const tinfo of tiles) {
    const { tile, x, y, w, h } = tinfo;
    const tallyObj = snap.cameras.tallies[tile] || { label: feedMeta[tile].label, tally: "off" };
    const tally = tallyObj.tally;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    if (tile === 0) drawCorridorFeed(ctx, x, y, w, h, timeS, doorAlert);
    else if (tile === 1) drawPerimeterFeed(ctx, x, y, w, h, timeS);
    else if (tile === 2) drawVaultThermalFeed(ctx, x, y, w, h, timeS);
    else drawRackAisleFeed(ctx, x, y, w, h, timeS);

    // Subtle film/sensor grain
    ctx.drawImage(grainCanvas, ((timeS * 31) % 24) - 12 + x, ((timeS * 17) % 16) - 8 + y, w + 24, h + 16);

    // Subtle CCTV scanlines
    ctx.fillStyle = "rgba(0, 0, 0, 0.20)";
    for (let sy = y; sy < y + h; sy += 4) ctx.fillRect(x, sy, w, 1);

    // Corner vignette
    const vig = ctx.createRadialGradient(x + w * 0.5, y + h * 0.5, Math.min(w, h) * 0.25, x + w * 0.5, y + h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = vig;
    ctx.fillRect(x, y, w, h);

    // Camera overlay labels
    const scale = solo !== null ? 1.25 : 1.0;
    ctx.fillStyle = "rgba(6, 8, 10, 0.72)";
    ctx.fillRect(x + 12, y + 10, 210 * scale, 26 * scale);
    ctx.fillStyle = tally === "fault" ? PALETTE.critical : tally === "preview" ? PALETTE.degraded : PALETTE.nominal;
    ctx.beginPath(); ctx.arc(x + 24 * scale, y + (10 + 13 * scale), 4.2 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `600 ${Math.round(13 * scale)}px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(feedMeta[tile].label, x + 36 * scale, y + (10 + 13.5 * scale));
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 ${Math.round(10 * scale)}px ${FONT_MONO}`;
    ctx.fillText(feedMeta[tile].sub, x + 116 * scale, y + (10 + 13.5 * scale));

    // Bottom timestamp + REC indicator
    ctx.fillStyle = "rgba(6, 8, 10, 0.68)";
    ctx.fillRect(x + 12, y + h - 32 * scale, 168 * scale, 22 * scale);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `400 ${Math.round(11 * scale)}px ${FONT_MONO}`;
    ctx.fillText(formatTimeMs(snap.now_ms), x + 20 * scale, y + h - 20.5 * scale);

    ctx.fillStyle = Math.sin(timeS * 3.2) > -0.1 ? PALETTE.critical : "rgba(255,90,54,0.35)";
    ctx.beginPath(); ctx.arc(x + w - 58 * scale, y + 23 * scale, 4 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `600 ${Math.round(11 * scale)}px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.fillText("LIVE", x + w - 48 * scale, y + 23.5 * scale);

    if (tally === "fault") {
      ctx.fillStyle = "rgba(255, 90, 54, 0.90)";
      ctx.fillRect(x + w - 92 * scale, y + h - 32 * scale, 80 * scale, 22 * scale);
      ctx.fillStyle = "#08090a";
      ctx.font = `600 ${Math.round(11 * scale)}px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.fillText("FAULT", x + w - 52 * scale, y + h - 20.5 * scale);
    } else if (solo !== null) {
      ctx.fillStyle = "rgba(8, 10, 12, 0.80)";
      ctx.fillRect(x + w - 220, y + h - 36, 208, 26);
      ctx.strokeStyle = PALETTE.lineStrong;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + w - 220, y + h - 36, 208, 26);
      ctx.fillStyle = PALETTE.ink;
      ctx.font = `500 11px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.fillText("CLICK TO RETURN QUAD", x + w - 116, y + h - 22.5);
    }

    drawCornerTicks(ctx, x + 10, y + 10, w - 20, h - 20, 12, "rgba(255,255,255,0.28)");
    ctx.restore();

    // Tally border
    const hovered = hoverHit?.panelId === 3 && hitRect(hoverHit.lx, hoverHit.ly, x, y, w, h);
    let bcol = "#1f2731";
    let bw = 1.5;
    if (tally === "fault") {
      const pulse = 0.72 + 0.28 * Math.sin(timeS * 7.2);
      bcol = `rgba(255, 82, 42, ${pulse})`;
      bw = 4;
    } else if (tally === "preview") {
      bcol = PALETTE.degraded;
      bw = 3;
    } else if (tally === "program") {
      bcol = PALETTE.program;
      bw = 3;
    } else if (hovered) {
      bcol = "rgba(255, 255, 255, 0.5)";
      bw = 2;
    }
    ctx.strokeStyle = bcol;
    ctx.lineWidth = bw;
    ctx.strokeRect(x + bw * 0.5, y + bw * 0.5, w - bw, h - bw);
  }
}

function filterLogItems(items, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return items;
  return items.filter((it) => {
    const sev = String(it.sev || "").toLowerCase();
    const sevLabel = it.sev === "All" ? "info" : sev;
    return (
      String(it.entity || "").toLowerCase().includes(q) ||
      sevLabel.includes(q) ||
      sev.includes(q) ||
      String(it.msg || "").toLowerCase().includes(q)
    );
  });
}

function drawLogsPanel(ctx, snap, logScroll, hoverHit, logQuery = "", logSearchFocused = false) {
  const W = 960, H = 440;
  ctx.fillStyle = "#080a0d";
  ctx.fillRect(0, 0, W, H);

  // Header bar
  ctx.fillStyle = "#0e1217";
  ctx.fillRect(0, 0, W, 72);
  ctx.fillStyle = PALETTE.line;
  ctx.fillRect(0, 72, W, 1);

  // Filter tabs matching exact WASM rects
  const tabs = [
    { label: "ALL", active: snap.logs.filter === "All", x: 16, w: 120 },
    { label: "WARN", active: snap.logs.filter === "Warn", x: 148, w: 120 },
    { label: "CRIT", active: snap.logs.filter === "Crit", x: 280, w: 120 },
    { label: snap.logs.entity_scoped ? `SCOPE: ${snap.selected.id}` : "ALL ENTITIES", active: snap.logs.entity_scoped, x: 420, w: 180 },
  ];
  for (const tab of tabs) {
    const hovered = hoverHit?.panelId === 4 && hitRect(hoverHit.lx, hoverHit.ly, tab.x, 16, tab.w, 42);
    roundRect(ctx, tab.x, 16, tab.w, 42, 3);
    ctx.fillStyle = tab.active
      ? "rgba(255, 113, 61, 0.18)"
      : hovered ? "rgba(255, 255, 255, 0.06)" : "rgba(18, 22, 28, 0.9)";
    ctx.fill();
    ctx.strokeStyle = tab.active ? PALETTE.accent : hovered ? PALETTE.lineStrong : PALETTE.line;
    ctx.lineWidth = tab.active ? 1.6 : 1;
    ctx.stroke();
    ctx.fillStyle = tab.active ? PALETTE.accent : PALETTE.ink;
    ctx.font = `600 13px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tab.label, tab.x + tab.w * 0.5, 37.5);
  }

  const allItems = snap.logs.items;
  const trimmedQ = String(logQuery || "").trim();
  const items = filterLogItems(allItems, trimmedQ);

  // Canvas-mirrored search bar chrome (covered seamlessly by live DOM input in PrimaryFull).
  const sb = LOG_SEARCH_RECT;
  const sbHover = hoverHit?.panelId === 4 && hitRect(hoverHit.lx, hoverHit.ly, sb.x, sb.y, sb.w, sb.h);
  roundRect(ctx, sb.x, sb.y, sb.w, sb.h, 3);
  ctx.fillStyle = logSearchFocused ? "#131922" : "#10151c";
  ctx.fill();
  ctx.strokeStyle = logSearchFocused
    ? PALETTE.accent
    : trimmedQ ? "rgba(255, 113, 61, 0.52)" : sbHover ? PALETTE.lineStrong : "#26313d";
  ctx.lineWidth = logSearchFocused ? 1.6 : 1;
  ctx.stroke();

  roundRect(ctx, sb.x + 10, sb.y + 11, 18, 20, 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
  ctx.fill();
  ctx.strokeStyle = logSearchFocused ? "rgba(255, 113, 61, 0.55)" : "#2f3a47";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = logSearchFocused ? PALETTE.accent : PALETTE.muted;
  ctx.font = `500 11px ${FONT_MONO}`;
  ctx.fillText("/", sb.x + 19, sb.y + 21.5);

  const countLabel = trimmedQ ? `${items.length}/${allItems.length}` : `${allItems.length} EVT`;
  ctx.textAlign = "left";
  ctx.font = `400 13px ${FONT_MONO}`;
  ctx.fillStyle = trimmedQ ? PALETTE.ink : PALETTE.dim;
  ctx.fillText((trimmedQ ? logQuery : "Filter logs…").slice(0, 22), sb.x + 36, sb.y + 21.5);

  const badgeW = Math.max(54, countLabel.length * 8 + 14);
  const badgeX = sb.x + sb.w - 10 - badgeW - (trimmedQ ? 26 : 0);
  roundRect(ctx, badgeX, sb.y + 10, badgeW, 22, 2);
  ctx.fillStyle = trimmedQ ? "rgba(255, 113, 61, 0.14)" : "rgba(255, 255, 255, 0.04)";
  ctx.fill();
  ctx.strokeStyle = trimmedQ ? "rgba(255, 113, 61, 0.36)" : "rgba(255, 255, 255, 0.09)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = trimmedQ ? PALETTE.accent : PALETTE.muted;
  ctx.font = `500 11px ${FONT_MONO}`;
  ctx.fillText(countLabel, badgeX + badgeW * 0.5, sb.y + 21.5);

  if (trimmedQ) {
    const cx = sb.x + sb.w - 28;
    roundRect(ctx, cx, sb.y + 10, 20, 22, 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.stroke();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 13px ${FONT_MONO}`;
    ctx.fillText("×", cx + 10, sb.y + 21.5);
  }

  // Column labels
  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `500 11px ${FONT_MONO}`;
  ctx.fillText("SEQ", 24, 90);
  ctx.fillText("TIME", 88, 90);
  ctx.fillText("ENTITY", 204, 90);
  ctx.fillText("SEV", 336, 90);
  ctx.fillText("EVENT", 422, 90);

  if (!items.length) {
    ctx.textAlign = "center";
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `500 16px ${FONT_MONO}`;
    ctx.fillText(trimmedQ ? `NO EVENTS MATCH "${trimmedQ.toUpperCase().slice(0, 24)}"` : "NO MATCHING EVENTS", W * 0.5, 250);
  } else {
    const visible = 10;
    const maxOffset = Math.max(0, items.length - visible);
    const offset = Math.max(0, Math.min(maxOffset, logScroll));
    const end = items.length - offset;
    const start = Math.max(0, end - visible);
    let row = 0;
    for (let i = end - 1; i >= start; i--) {
      const it = items[i];
      const ry = 104 + row * 32;
      const isSel = it.entity === snap.selected.id;
      const sevCol = it.sev === "Crit" ? PALETTE.critical : it.sev === "Warn" ? PALETTE.degraded : PALETTE.muted;
      ctx.fillStyle = isSel
        ? "rgba(255, 113, 61, 0.09)"
        : row % 2 === 0 ? "rgba(255, 255, 255, 0.025)" : "transparent";
      ctx.fillRect(14, ry, W - 28, 30);

      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillStyle = PALETTE.dim;
      ctx.font = `400 13px ${FONT_MONO}`;
      ctx.fillText(String(it.seq).padStart(4, "0"), 24, ry + 15);
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(formatTimeMs(it.t).slice(0, 8), 88, ry + 15);
      ctx.fillStyle = isSel ? PALETTE.accent : PALETTE.ink;
      ctx.font = `600 13px ${FONT_MONO}`;
      ctx.fillText(it.entity, 204, ry + 15);

      roundRect(ctx, 332, ry + 5, 68, 20, 2);
      ctx.fillStyle = it.sev === "Crit" ? "rgba(255,90,54,0.18)" : it.sev === "Warn" ? "rgba(240,179,76,0.16)" : "rgba(140,151,164,0.12)";
      ctx.fill();
      ctx.fillStyle = sevCol;
      ctx.font = `600 11px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.fillText(it.sev === "All" ? "INFO" : it.sev.toUpperCase(), 366, ry + 15.5);

      ctx.textAlign = "left";
      ctx.fillStyle = PALETTE.ink;
      ctx.font = `400 14px ${FONT_MONO}`;
      ctx.fillText(it.msg, 422, ry + 15);
      row++;
    }
  }

  drawCornerTicks(ctx, 10, 10, W - 20, H - 20, 12, "rgba(255, 255, 255, 0.14)");
}

function drawPrimaryPanelBackdrop(ctx, panelId, viewW, viewH, pr) {
  const s = pr.scale;
  ctx.fillStyle = PANEL_BG[panelId] || "#080b0f";
  ctx.fillRect(0, 0, viewW, viewH);

  if (panelId === 0) {
    const step = 32 * s;
    const major = 128 * s;
    const ox = ((pr.x % step) + step) % step;
    const oy = ((pr.y % step) + step) % step;
    ctx.strokeStyle = "rgba(140, 165, 190, 0.055)";
    ctx.lineWidth = Math.max(1, s * 0.9);
    ctx.beginPath();
    for (let x = ox; x <= viewW; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, viewH); }
    for (let y = oy; y <= viewH; y += step) { ctx.moveTo(0, y); ctx.lineTo(viewW, y); }
    ctx.stroke();

    const mx = ((pr.x % major) + major) % major;
    const my = ((pr.y % major) + major) % major;
    ctx.strokeStyle = "rgba(140, 165, 190, 0.11)";
    ctx.beginPath();
    for (let x = mx; x <= viewW; x += major) { ctx.moveTo(x, 0); ctx.lineTo(x, viewH); }
    for (let y = my; y <= viewH; y += major) { ctx.moveTo(0, y); ctx.lineTo(viewW, y); }
    ctx.stroke();

    ctx.fillStyle = "rgba(8, 11, 15, 0.88)";
    ctx.fillRect(0, pr.y, viewW, 76 * s);
    ctx.fillStyle = "rgba(8, 11, 15, 0.86)";
    ctx.fillRect(0, pr.y + (640 - 48) * s, viewW, 48 * s);
    ctx.fillStyle = PALETTE.line;
    ctx.fillRect(0, pr.y + 76 * s, viewW, s);
    ctx.fillRect(0, pr.y + (640 - 48) * s, viewW, s);
  } else if (panelId === 1) {
    ctx.fillStyle = PALETTE.panelAlt;
    ctx.fillRect(0, pr.y, viewW, 92 * s);
    ctx.fillStyle = PALETTE.line;
    ctx.fillRect(0, pr.y + 92 * s, viewW, s);
  } else if (panelId === 2) {
    ctx.fillStyle = PALETTE.panelAlt;
    ctx.fillRect(0, pr.y, viewW, 68 * s);
    ctx.fillRect(0, pr.y + 514 * s, viewW, viewH - (pr.y + 514 * s));
    ctx.fillStyle = PALETTE.line;
    ctx.fillRect(0, pr.y + 68 * s, viewW, s);
    ctx.fillRect(0, pr.y + 514 * s, viewW, s);
  } else if (panelId === 4) {
    ctx.fillStyle = "#0e1217";
    ctx.fillRect(0, pr.y, viewW, 72 * s);
    ctx.fillStyle = PALETTE.line;
    ctx.fillRect(0, pr.y + 72 * s, viewW, s);
  }
}

function getPrimaryPanelRect(panelId, viewW, viewH) {
  const spec = PANEL_SPECS[panelId] || PANEL_SPECS[0];
  const scale = Math.min(viewW / spec.logicalW, viewH / spec.logicalH);
  const w = spec.logicalW * scale;
  const h = spec.logicalH * scale;
  return { x: (viewW - w) * 0.5, y: (viewH - h) * 0.5, w, h, scale, viewW, viewH };
}

function showFallback(reason) {
  const card = document.getElementById("webgpu-fallback");
  const p = document.getElementById("fallback-reason");
  if (p && reason) p.textContent = reason;
  if (card) card.hidden = false;
  document.getElementById("hud-dock")?.setAttribute("hidden", "");
}

function createWasmClient(instance) {
  const e = instance.exports;
  if (typeof e.__wasm_call_ctors === "function") e.__wasm_call_ctors();
  e.sc_init();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  function getSnapshot() {
    const outPtr = e.sc_out_ptr();
    const outCap = e.sc_out_cap();
    const n = e.sc_get_snapshot_json(outPtr, outCap);
    if (!n) throw new Error("Empty snapshot from spatial_console.wasm");
    return JSON.parse(decoder.decode(new Uint8Array(e.memory.buffer, outPtr, n)));
  }

  function dispatchAgentJson(payload) {
    const str = typeof payload === "string" ? payload : JSON.stringify(payload);
    const bytes = encoder.encode(str);
    if (bytes.length === 0 || bytes.length > e.sc_in_cap()) return false;
    const inPtr = e.sc_in_ptr();
    new Uint8Array(e.memory.buffer, inPtr, bytes.length).set(bytes);
    return e.sc_dispatch_agent_json(inPtr, bytes.length) === 1;
  }

  return {
    exports: e,
    getSnapshot,
    dispatchAgentJson,
    step: (dtMs) => e.sc_step(dtMs),
    key: (code, pressed = 1, mods = 0) => e.sc_key(code, pressed, mods) === 1,
    selectEntity: (idx) => e.sc_select_entity(idx) === 1,
    setMode: (mode, panelId) => e.sc_set_mode(mode, panelId) === 1,
    pointerMove: (nx, ny) => e.sc_pointer_move(nx, ny),
    pointerDown: (nx, ny) => e.sc_pointer_down(nx, ny),
    pointerUp: (nx, ny) => e.sc_pointer_up(nx, ny),
    scroll: (dx, dy) => e.sc_scroll(dx, dy),
    reset: () => e.sc_reset() === 1,
  };
}

async function boot() {
  const stageRoot = document.getElementById("stage-root");
  const canvas = document.getElementById("console-canvas");
  const primaryStage = document.getElementById("primary-stage");
  const primaryCanvas = document.getElementById("primary-canvas");
  const primaryCtx = primaryCanvas.getContext("2d", { alpha: false });
  if (!navigator.gpu) {
    showFallback("This browser does not expose WebGPU (navigator.gpu is unavailable).");
    return;
  }

  const [wasmRes, stage] = await Promise.all([
    fetch("./spatial_console.wasm").then((r) => {
      if (!r.ok) throw new Error(`Failed to fetch spatial_console.wasm (${r.status})`);
      return r.arrayBuffer();
    }),
    createSpatialPanelStage(canvas, {
      maxRepaintsPerFrame: 3,
      bloomStrength: 0.24,
      bloomThreshold: 0.85,
      exposure: 0.72,
    }),
  ]);

  if (!stage) {
    showFallback("Could not initialize a WebGPU graphics adapter for the 3D console stage.");
    return;
  }

  const { instance } = await WebAssembly.instantiate(wasmRes, {});
  const wasm = createWasmClient(instance);

  // Register all 5 panels matching exact transforms & geometry from spatial_console.wasm
  const surfaces = PANEL_SPECS.map((spec) => {
    stage.registerPanel({
      id: spec.id,
      logicalW: spec.logicalW,
      logicalH: spec.logicalH,
      dpr: PANEL_DPR,
      mipmapped: true,
      bezelM: spec.bezelM,
      geom: spec.geom,
      modelMatrix: makeModelMatrix(spec.pos, spec.yaw),
    });
    return makeOffscreen(spec);
  });

  const grainCanvas = makeGrainCanvas();

  // Advance 2 frames so PanelSurfacePool paints all 5 initial panels (cap 3/frame)
  wasm.step(16);
  wasm.step(16);

  let snap = wasm.getSnapshot();
  let lastPaints = [-1, -1, -1, -1, -1];
  let uploadCounts = [0, 0, 0, 0, 0];
  let lastCamAnimMs = 0;
  let forceAllRepaint = true;
  let logScroll = 0;
  let logQuery = "";
  let logSearchFocused = false;

  // Each line begins with the one reading there is.
  const sparkHistory = snap.health.entities.map((e) => [e.temp_c]);
  let lastSparkMs = snap.now_ms;

  // View state synced directly from WASM snap.mode: "primary" | "overview" (swivel 3D Arc) | "wasm" (bookmark/inspect)
  let viewMode = snap.mode === "primary" ? "primary" : snap.mode === "swivel" ? "overview" : "wasm";
  let overviewYaw = 0;
  let overviewPitch = 0;
  let arcTransitionUntilMs = 0;
  let primaryDirty = true;
  let gpuDirty = true;
  let lastPrimaryCamMs = 0;
  let lastPrimaryKey = "";
  let primaryCssW = 1280;
  let primaryCssH = 674;
  let primaryDpr = 1;

  // Smoothed displayed camera
  const dispCam = {
    eye: [...OVERVIEW_CAM.eye],
    target: [...OVERVIEW_CAM.target],
    fov: OVERVIEW_CAM.fov,
    glare: snap.camera.glare,
  };

  let hoverHit = null;
  let hoverDirtyPanel = -1;
  let lastHoverPanel = -1;
  let dragState = null;

  // Frame timing telemetry
  const frameTimes = [];
  let lastFrameTs = performance.now();
  let lastPerfUiTs = 0;
  let animHandle = 0;

  const ecDot = document.getElementById("ec-dot");
  const ecId = document.getElementById("ec-id");
  const arcTopLabel = document.getElementById("arc-top-label");
  const tlDot = document.getElementById("tl-alert-dot");
  const tlSector = document.getElementById("tl-sector");
  const inspectChip = document.getElementById("inspect-chip");
  const inspectChipLabel = document.getElementById("inspect-chip-label");
  const perfChip = document.getElementById("perf-chip");
  const liveStatus = document.getElementById("live-status");
  const dockButtons = Array.from(document.querySelectorAll(".dock-btn[data-bm]"));
  const prevBtn = document.getElementById("btn-prev");
  const nextBtn = document.getElementById("btn-next");
  const logSearchWrap = document.getElementById("log-search-wrap");
  const logSearchInput = document.getElementById("log-search-input");
  const logSearchCount = document.getElementById("log-search-count");
  const logSearchClear = document.getElementById("log-search-clear");

  function getAugmentedSnapshot() {
    const filtered = filterLogItems(snap.logs.items, logQuery);
    return {
      ...snap,
      logs: {
        ...snap.logs,
        query: logQuery,
        filtered_total: filtered.length,
      },
    };
  }

  function syncLogSearchUi() {
    if (!logSearchWrap || !logSearchInput) return;
    const sw = snap.swipe;
    const show = viewMode === "primary" && snap.primary_panel === 4 && !(sw && sw.active);
    logSearchWrap.hidden = !show;
    if (!show) {
      if (document.activeElement === logSearchInput) logSearchInput.blur();
      return;
    }
    const pr = getPrimaryPanelRect(4, primaryCssW, primaryCssH);
    const s = pr.scale;
    logSearchWrap.style.left = `${(pr.x + LOG_SEARCH_RECT.x * s).toFixed(1)}px`;
    logSearchWrap.style.top = `${(pr.y + LOG_SEARCH_RECT.y * s).toFixed(1)}px`;
    logSearchWrap.style.width = `${(LOG_SEARCH_RECT.w * s).toFixed(1)}px`;
    logSearchWrap.style.height = `${(LOG_SEARCH_RECT.h * s).toFixed(1)}px`;
    logSearchWrap.style.setProperty("--log-search-fs", `${Math.min(18, Math.max(12, Math.round(13 * s)))}px`);
    const trimmed = logQuery.trim();
    const filtered = filterLogItems(snap.logs.items, trimmed);
    logSearchWrap.classList.toggle("has-query", trimmed.length > 0);
    if (logSearchCount) {
      logSearchCount.textContent = trimmed ? `${filtered.length}/${snap.logs.items.length}` : `${snap.logs.items.length} EVT`;
    }
    if (logSearchClear) logSearchClear.hidden = logQuery.length === 0;
  }

  function setLogSearch(nextQuery, { focus = false, syncInput = true } = {}) {
    logQuery = String(nextQuery ?? "").slice(0, 128);
    logScroll = 0;
    if (syncInput && logSearchInput && logSearchInput.value !== logQuery) {
      logSearchInput.value = logQuery;
    }
    primaryDirty = true;
    gpuDirty = true;
    hoverDirtyPanel = 4;
    if (focus && (viewMode !== "primary" || snap.primary_panel !== 4)) {
      executeConsoleAction({ action: "primary", panel_id: 4 });
    }
    syncLogSearchUi();
    if (focus && logSearchInput) {
      logSearchInput.focus({ preventScroll: true });
    }
  }

  function syncViewModeFromSnap() {
    const nextMode = snap.mode === "primary" ? "primary" : snap.mode === "swivel" ? "overview" : "wasm";
    if (nextMode !== viewMode) {
      arcTransitionUntilMs = performance.now() + PRIMARY_FADE_MS;
      if (nextMode === "primary") {
        primaryDirty = true;
      } else {
        gpuDirty = true;
        forceAllRepaint = true;
      }
      viewMode = nextMode;
    }
  }

  function updateSize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.round(window.innerWidth * dpr));
    const h = Math.max(200, Math.round(window.innerHeight * dpr));
    stage.resize(w, h);
    const pRect = primaryStage.getBoundingClientRect();
    primaryCssW = Math.max(320, Math.round(pRect.width || window.innerWidth));
    primaryCssH = Math.max(200, Math.round(pRect.height || Math.max(200, window.innerHeight - 46)));
    primaryDpr = dpr;
    primaryCanvas.width = Math.round(primaryCssW * primaryDpr);
    primaryCanvas.height = Math.round(primaryCssH * primaryDpr);
    primaryDirty = true;
  }
  updateSize();
  window.addEventListener("resize", updateSize);

  function syncHud() {
    const sel = snap.selected;
    if (ecId) ecId.textContent = sel.id;
    if (ecDot) ecDot.className = `ec-dot ${sel.status.toLowerCase()}`;
    if (tlDot) {
      tlDot.className = snap.health.critical > 0 && snap.health.unacked > 0
        ? "tl-dot crit"
        : snap.health.degraded > 0 ? "tl-dot warn" : "tl-dot";
    }
    if (tlSector) tlSector.textContent = sel.zone;

    const isPrimary = viewMode === "primary";
    const isArc = !isPrimary;
    primaryStage.classList.toggle("is-hidden", isArc);
    stageRoot.classList.toggle("is-arc", isArc);
    if (arcTopLabel) {
      arcTopLabel.classList.toggle("is-visible", isArc);
      arcTopLabel.setAttribute("aria-hidden", isPrimary ? "true" : "false");
    }

    const activePid = isPrimary ? snap.primary_panel : snap.camera.active_panel;
    const activeBezelId = viewMode === "wasm" ? snap.camera.active_panel : snap.primary_panel;
    stage.setActivePanel(activeBezelId);
    const activeBm = viewMode === "overview" ? "overview" : String(activePid);
    const updated = snap.updated_panels || [0, 0, 0, 0, 0];
    for (const btn of dockButtons) {
      const bm = btn.dataset.bm;
      const on = bm === activeBm;
      btn.classList.toggle("active", on);
      if (bm === "overview") {
        btn.setAttribute("aria-pressed", on ? "true" : "false");
      } else {
        btn.setAttribute("aria-selected", on ? "true" : "false");
        const idx = Number(bm);
        btn.classList.toggle("has-update", (updated[idx] || 0) > 0);
      }
    }

    if (prevBtn) prevBtn.disabled = false;
    if (nextBtn) nextBtn.disabled = false;

    const inInspect = viewMode === "wasm" && snap.camera.mode === "inspect";
    if (inspectChip) {
      inspectChip.hidden = !inInspect;
      if (inInspect && inspectChipLabel) {
        inspectChipLabel.textContent = `Inspect · ${PANEL_SPECS[snap.camera.active_panel]?.title ?? ""}`;
      }
    }
    syncLogSearchUi();
  }

  function updateAlerts() {
    for (let id = 0; id < PANEL_SPECS.length; id++) stage.setPanelAlert(id, 0);
  }

  function renderPanelContent(ctx, id, timeS) {
    if (id === 0) drawBlueprintPanel(ctx, snap, hoverHit);
    else if (id === 1) drawSchematicPanel(ctx, snap, hoverHit);
    else if (id === 2) drawHealthPanel(ctx, snap, sparkHistory, hoverHit);
    else if (id === 3) drawCamerasPanel(ctx, snap, grainCanvas, timeS, hoverHit);
    else if (id === 4) drawLogsPanel(ctx, snap, logScroll, hoverHit, logQuery, logSearchFocused);
  }

  function drawPanel(id, timeS, immediate) {
    const { canvas: c, ctx } = surfaces[id];
    renderPanelContent(ctx, id, timeS);
    stage.uploadCanvasToPanel(id, c, { immediate });
    uploadCounts[id]++;
  }

  function drawPrimarySlice(id, offsetX, timeS) {
    const pr = getPrimaryPanelRect(id, primaryCssW, primaryCssH);
    primaryCtx.save();
    primaryCtx.beginPath();
    primaryCtx.rect(offsetX, 0, primaryCssW, primaryCssH);
    primaryCtx.clip();
    primaryCtx.translate(offsetX, 0);
    drawPrimaryPanelBackdrop(primaryCtx, id, primaryCssW, primaryCssH, pr);
    primaryCtx.translate(pr.x, pr.y);
    primaryCtx.scale(pr.scale, pr.scale);
    renderPanelContent(primaryCtx, id, timeS);
    primaryCtx.restore();
  }

  function renderPrimaryView(nowMs) {
    const timeS = nowMs * 0.001;
    const sw = snap.swipe;
    primaryCtx.setTransform(primaryDpr, 0, 0, primaryDpr, 0, 0);

    if (sw && sw.active) {
      const fromId = sw.from;
      const toId = sw.to;
      const prog = Math.max(0, Math.min(1, sw.progress));
      const dir = sw.dir < 0 ? -1 : 1;
      const fromX = -dir * prog * primaryCssW;
      const toX = dir * (1 - prog) * primaryCssW;
      drawPrimarySlice(fromId, fromX, timeS);
      drawPrimarySlice(toId, toX, timeS);

      const divX = dir > 0 ? toX : fromX;
      if (divX > 0 && divX < primaryCssW) {
        const sg = primaryCtx.createLinearGradient(divX - 18, 0, divX + 18, 0);
        sg.addColorStop(0, "rgba(0, 0, 0, 0)");
        sg.addColorStop(0.5, "rgba(0, 0, 0, 0.52)");
        sg.addColorStop(1, "rgba(0, 0, 0, 0)");
        primaryCtx.fillStyle = sg;
        primaryCtx.fillRect(divX - 18, 0, 36, primaryCssH);
        primaryCtx.fillStyle = "rgba(255, 113, 61, 0.34)";
        primaryCtx.fillRect(Math.round(divX), 0, 1, primaryCssH);
      }
      primaryDirty = false;
      return;
    }

    drawPrimarySlice(snap.primary_panel, 0, timeS);
    primaryDirty = false;
  }

  function flushDirtyPanels(nowMs, immediate = false) {
    if (snap.now_ms >= lastSparkMs + 500) {
      lastSparkMs = snap.now_ms;
      snap.health.entities.forEach((e, i) => {
        const arr = sparkHistory[i];
        arr.push(e.temp_c);
        if (arr.length > SPARK_CAP) arr.shift();
      });
      primaryDirty = true;
    }

    const timeS = nowMs * 0.001;
    const sw = snap.swipe;
    const needGpu = immediate || gpuDirty || viewMode !== "primary";
    const uploadImm = immediate || (forceAllRepaint && viewMode !== "primary");
    let anyWasmPaint = false;

    for (let id = 0; id < PANEL_SPECS.length; id++) {
      const p = snap.panels[id];
      const wasmPainted = p.paints !== lastPaints[id];
      if (wasmPainted) anyWasmPaint = true;
      if (needGpu) {
        if (id === 3) {
          if (forceAllRepaint || (nowMs - lastCamAnimMs >= CAM_ANIM_INTERVAL_MS)) {
            lastCamAnimMs = nowMs;
            lastPaints[id] = p.paints;
            drawPanel(id, timeS, uploadImm);
          }
        } else if (forceAllRepaint || wasmPainted || hoverDirtyPanel === id) {
          lastPaints[id] = p.paints;
          drawPanel(id, timeS, uploadImm);
        }
      } else if (wasmPainted) {
        lastPaints[id] = p.paints;
      }
    }

    if (needGpu) {
      gpuDirty = false;
      forceAllRepaint = false;
    }

    const activeCamVisible = snap.primary_panel === 3 || (sw && sw.active && (sw.from === 3 || sw.to === 3));
    const camTick = activeCamVisible && (nowMs - lastPrimaryCamMs >= CAM_ANIM_INTERVAL_MS);
    if (camTick) lastPrimaryCamMs = nowMs;

    const pKey = `${snap.primary_panel}|${sw?.active ? 1 : 0}|${sw?.from}|${sw?.to}|${sw?.progress?.toFixed(3)}|${snap.selected.idx}|${snap.selected.isolated ? 1 : 0}|${snap.selected.alert_acked ? 1 : 0}|${snap.blueprint.exploded ? 1 : 0}|${snap.blueprint.explode_t?.toFixed(3)}|${snap.blueprint.zoom?.toFixed(3)}|${snap.cameras.solo}|${snap.logs.filter}|${snap.logs.entity_scoped ? 1 : 0}|${snap.logs.total}|${logScroll}|${logQuery}|${logSearchFocused ? 1 : 0}|${hoverHit?.panelId ?? -1}`;
    if (pKey !== lastPrimaryKey || anyWasmPaint || hoverDirtyPanel >= 0) {
      lastPrimaryKey = pKey;
      primaryDirty = true;
    }

    if ((viewMode === "primary" || nowMs < arcTransitionUntilMs) && (immediate || primaryDirty || camTick || (sw && sw.active))) {
      renderPrimaryView(nowMs);
    }
    hoverDirtyPanel = -1;
  }

  function desiredCamera() {
    if (viewMode === "overview") {
      const dy = Math.sin(overviewYaw) * 0.35;
      const dx = Math.sin(overviewYaw) * 1.45;
      const dz = Math.cos(overviewYaw) * 1.45 - 1.45;
      return {
        eye: [OVERVIEW_CAM.eye[0] + dx, OVERVIEW_CAM.eye[1] + overviewPitch * 0.45, OVERVIEW_CAM.eye[2] + dz],
        target: [OVERVIEW_CAM.target[0] + dy, OVERVIEW_CAM.target[1] - overviewPitch * 0.35, OVERVIEW_CAM.target[2]],
        fov: OVERVIEW_CAM.fov,
        glare: OVERVIEW_CAM.glare,
      };
    }
    const c = snap.camera;
    if (c.mode === "inspect" && c.active_panel === 3) {
      const cy = 0.78 + STAGE_Y_OFFSET;
      const dist = Math.max(1.05, c.dist || 1.18);
      return {
        eye: [0, cy, -1.80 + dist],
        target: [0, cy, -1.80],
        fov: c.fov,
        glare: c.glare,
      };
    }
    return {
      eye: [c.eye[0], c.eye[1] + STAGE_Y_OFFSET, c.eye[2]],
      target: [c.target[0], c.target[1] + STAGE_Y_OFFSET, c.target[2]],
      fov: c.fov,
      glare: c.glare,
    };
  }

  function applyCameraStep(dtS, snapImmediate = false) {
    const goal = desiredCamera();
    const k = snapImmediate ? 1 : 1 - Math.exp(-9.5 * dtS);
    for (let i = 0; i < 3; i++) {
      dispCam.eye[i] += (goal.eye[i] - dispCam.eye[i]) * k;
      dispCam.target[i] += (goal.target[i] - dispCam.target[i]) * k;
    }
    dispCam.fov += (goal.fov - dispCam.fov) * k;
    dispCam.glare += (goal.glare - dispCam.glare) * k;
    if (viewMode === "primary" && performance.now() >= arcTransitionUntilMs) {
      dispCam.glare = 0;
    }

    const aspect = canvas.width / Math.max(1, canvas.height);
    const vp = mulMat4(perspective(dispCam.fov, aspect, 0.08, 32), lookAt(dispCam.eye, dispCam.target));
    stage.setCamera(vp, dispCam.eye, dispCam.glare);
  }

  function executeConsoleAction(actionObj) {
    if (!actionObj || typeof actionObj !== "object") return { accepted: false, code: "invalid_action" };
    const name = String(actionObj.action || "");
    if (name === "log_search") {
      const nextQ = typeof actionObj.query === "string"
        ? actionObj.query
        : actionObj.clear ? "" : "";
      setLogSearch(nextQ, { focus: Boolean(actionObj.focus), syncInput: true });
      return { accepted: true, code: "ok", snapshot: getAugmentedSnapshot() };
    }
    if (name === "overview") {
      if (snap.camera.mode === "inspect") wasm.dispatchAgentJson({ action: "exit_inspect" });
      wasm.setMode(0, snap.primary_panel);
      overviewYaw = 0;
      overviewPitch = 0;
      wasm.step(16);
      snap = wasm.getSnapshot();
      syncViewModeFromSnap();
      gpuDirty = true;
      forceAllRepaint = true;
      updateAlerts();
      syncHud();
      return { accepted: true, code: "ok", snapshot: getAugmentedSnapshot() };
    }
    let payload = actionObj;
    if (name === "pivot_panel") {
      payload = { action: "bookmark", panel_id: actionObj.panel_id };
    }
    const ok = wasm.dispatchAgentJson(payload);
    if (ok) {
      if (payload.action === "reset_console") {
        overviewYaw = 0;
        overviewPitch = 0;
        logScroll = 0;
        setLogSearch("", { focus: false, syncInput: true });
      }
      const isSwipe = payload.action === "swipe_next" || payload.action === "swipe_prev";
      if (!isSwipe) {
        // Step twice so EventDriven cross-panel fan-out paints within the same action call.
        wasm.step(16);
        wasm.step(16);
      }
      snap = wasm.getSnapshot();
      syncViewModeFromSnap();
      primaryDirty = true;
      if (viewMode !== "primary") {
        gpuDirty = true;
        forceAllRepaint = true;
      }
      updateAlerts();
      syncHud();
      if (liveStatus) {
        liveStatus.textContent = `${snap.selected.id} ${snap.selected.status}`;
      }
    }
    return { accepted: ok, code: ok ? "ok" : "rejected", snapshot: getAugmentedSnapshot() };
  }

  function handleCanvasClick(hit) {
    if (!hit) return;
    const { panelId, lx, ly } = hit;
    if (panelId === 0) {
      if (hitRect(lx, ly, 824, 20, 180, 44)) {
        executeConsoleAction({ action: "toggle_explode" });
        return;
      }
      let bestIdx = -1, bestD2 = 58 * 58 + 1;
      for (let i = 0; i < snap.blueprint.nodes.length; i++) {
        const n = snap.blueprint.nodes[i];
        const d2 = (lx - n.x) ** 2 + (ly - n.y) ** 2;
        if (d2 <= 58 * 58 && d2 < bestD2) { bestD2 = d2; bestIdx = i; }
      }
      if (bestIdx >= 0) {
        executeConsoleAction({ action: "select_entity", entity: snap.blueprint.nodes[bestIdx].id });
      }
    } else if (panelId === 1) {
      if (hitRect(lx, ly, 700, 528, 224, 64)) {
        executeConsoleAction({ action: "toggle_isolate" });
      }
    } else if (panelId === 2) {
      if (hitRect(lx, ly, 704, 540, 220, 58)) {
        executeConsoleAction({ action: "ack_alert" });
        return;
      }
      for (let i = 0; i < 6; i++) {
        if (hitRect(lx, ly, 24, 92 + i * 68, 912, 64)) {
          executeConsoleAction({ action: "select_entity", idx: i });
          return;
        }
      }
    } else if (panelId === 3) {
      if (snap.cameras.solo !== null && snap.cameras.solo !== undefined) {
        executeConsoleAction({ action: "solo_camera", tile: "quad" });
      } else {
        const tiles = [
          [0, 8, 8, 500, 276],
          [1, 516, 8, 500, 276],
          [2, 8, 292, 500, 276],
          [3, 516, 292, 500, 276],
        ];
        for (const [tile, tx, ty, tw, th] of tiles) {
          if (hitRect(lx, ly, tx, ty, tw, th)) {
            executeConsoleAction({ action: "solo_camera", tile });
            return;
          }
        }
      }
    } else if (panelId === 4) {
      if (hitRect(lx, ly, 16, 16, 120, 42)) executeConsoleAction({ action: "log_filter", severity: "all" });
      else if (hitRect(lx, ly, 148, 16, 120, 42)) executeConsoleAction({ action: "log_filter", severity: "warn" });
      else if (hitRect(lx, ly, 280, 16, 120, 42)) executeConsoleAction({ action: "log_filter", severity: "crit" });
      else if (hitRect(lx, ly, 420, 16, 180, 42)) executeConsoleAction({ action: "log_filter", entity_scoped: !snap.logs.entity_scoped });
      else if (hitRect(lx, ly, LOG_SEARCH_RECT.x, LOG_SEARCH_RECT.y, LOG_SEARCH_RECT.w, LOG_SEARCH_RECT.h)) {
        setLogSearch(logQuery, { focus: true, syncInput: true });
      }
    }
  }

  function pointerToNdc(ev) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = 1 - ((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2;
    return [nx, ny];
  }

  function updateHoverFromEvent(ev) {
    const [nx, ny] = pointerToNdc(ev);
    const aspect = canvas.width / Math.max(1, canvas.height);
    const ray = cameraRay(nx, ny, dispCam.eye, dispCam.target, dispCam.fov, aspect);
    const hit = raycastAllPanels(ray.origin, ray.dir);
    if (lastHoverPanel >= 0 && (!hit || hit.panelId !== lastHoverPanel)) {
      stage.setPanelHover(lastHoverPanel, -1, -1, 0);
      hoverDirtyPanel = lastHoverPanel;
    }
    if (hit) {
      stage.setPanelHover(hit.panelId, hit.u, hit.v, 1);
      if (lastHoverPanel !== hit.panelId || hoverHit?.lx !== hit.lx || hoverHit?.ly !== hit.ly) {
        hoverDirtyPanel = hit.panelId;
      }
      lastHoverPanel = hit.panelId;
      if (viewMode === "wasm") wasm.pointerMove(nx, ny);
    } else {
      lastHoverPanel = -1;
    }
    hoverHit = hit;
    return hit;
  }

  function primaryPointerToLocal(ev, panelId = snap.primary_panel) {
    const rect = primaryCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const pr = getPrimaryPanelRect(panelId, rect.width, rect.height);
    if (px < pr.x || px > pr.x + pr.w || py < pr.y || py > pr.y + pr.h) return null;
    const u = Math.max(0, Math.min(1, (px - pr.x) / pr.w));
    const v = Math.max(0, Math.min(1, (py - pr.y) / pr.h));
    const spec = PANEL_SPECS[panelId] || PANEL_SPECS[0];
    return { panelId, u, v, nx: u * 2 - 1, ny: 1 - v * 2, lx: u * spec.logicalW, ly: v * spec.logicalH };
  }

  function updatePrimaryHoverFromEvent(ev) {
    const hit = primaryPointerToLocal(ev);
    if (hit) {
      if (hoverHit?.panelId !== hit.panelId || Math.abs((hoverHit?.lx ?? -999) - hit.lx) > 0.5 || Math.abs((hoverHit?.ly ?? -999) - hit.ly) > 0.5) {
        hoverDirtyPanel = hit.panelId;
        primaryDirty = true;
      }
      hoverHit = hit;
      wasm.pointerMove(hit.nx, hit.ny);
    } else if (hoverHit) {
      hoverDirtyPanel = hoverHit.panelId;
      hoverHit = null;
      primaryDirty = true;
    }
    return hit;
  }

  function triggerPrimaryClick(hit) {
    if (!hit) return;
    wasm.pointerDown(hit.nx, hit.ny);
    wasm.pointerUp(hit.nx, hit.ny);
    wasm.step(16);
    wasm.step(16);
    snap = wasm.getSnapshot();
    syncViewModeFromSnap();
    primaryDirty = true;
    updateAlerts();
    syncHud();
    if (liveStatus) {
      liveStatus.textContent = `${snap.selected.id} ${snap.selected.status}`;
    }
  }

  primaryCanvas.addEventListener("pointermove", (ev) => {
    if (dragState && dragState.surface === "primary") {
      const dx = ev.clientX - dragState.x;
      const dy = ev.clientY - dragState.y;
      dragState.x = ev.clientX;
      dragState.y = ev.clientY;
      dragState.totalDx += dx;
      dragState.totalDy += dy;
      dragState.dist += Math.hypot(dx, dy);
      if (dragState.dist > 6) primaryCanvas.classList.add("dragging");
      if (!dragState.swiped && Math.abs(dragState.totalDx) > Math.abs(dragState.totalDy) * 1.15 && Math.abs(dx) > 0) {
        wasm.scroll(-dx * PRIMARY_SWIPE_STEP_PX, 0);
        const nextSnap = wasm.getSnapshot();
        if (nextSnap.primary_panel !== snap.primary_panel || (nextSnap.swipe && nextSnap.swipe.active)) {
          dragState.swiped = true;
        }
        snap = nextSnap;
        syncViewModeFromSnap();
        primaryDirty = true;
        syncHud();
      }
      return;
    }
    if (viewMode === "primary" && !(snap.swipe && snap.swipe.active)) {
      updatePrimaryHoverFromEvent(ev);
    }
  });

  primaryCanvas.addEventListener("pointerdown", (ev) => {
    primaryCanvas.focus({ preventScroll: true });
    dragState = { surface: "primary", x: ev.clientX, y: ev.clientY, totalDx: 0, totalDy: 0, dist: 0, swiped: false };
    primaryCanvas.setPointerCapture?.(ev.pointerId);
  });

  primaryCanvas.addEventListener("pointerup", (ev) => {
    primaryCanvas.releasePointerCapture?.(ev.pointerId);
    primaryCanvas.classList.remove("dragging");
    const wasClick = dragState && dragState.surface === "primary" && !dragState.swiped && dragState.dist <= 6;
    dragState = null;
    if (wasClick && viewMode === "primary") {
      const hit = updatePrimaryHoverFromEvent(ev);
      if (hit) triggerPrimaryClick(hit);
    }
  });

  primaryCanvas.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    if (viewMode !== "primary") return;
    if (Math.abs(ev.deltaX) > Math.abs(ev.deltaY) && Math.abs(ev.deltaX) > 2) {
      wasm.scroll(ev.deltaX, -ev.deltaY);
      snap = wasm.getSnapshot();
      syncViewModeFromSnap();
      primaryDirty = true;
      syncHud();
    } else if (snap.primary_panel === 4) {
      logScroll = Math.max(0, Math.min(12, logScroll + (ev.deltaY < 0 ? 1 : -1)));
      primaryDirty = true;
    } else if (snap.primary_panel === 0) {
      wasm.scroll(0, -ev.deltaY * 0.01);
      wasm.step(16);
      snap = wasm.getSnapshot();
      primaryDirty = true;
    }
  }, { passive: false });

  canvas.addEventListener("pointermove", (ev) => {
    if (dragState && dragState.surface === "arc") {
      const dx = ev.clientX - dragState.x;
      const dy = ev.clientY - dragState.y;
      dragState.dist += Math.hypot(dx, dy);
      dragState.x = ev.clientX;
      dragState.y = ev.clientY;
      if (dragState.dist > 5) {
        canvas.classList.add("dragging");
        if (viewMode === "overview") {
          overviewYaw = Math.max(-0.55, Math.min(0.55, overviewYaw - dx * 0.004));
          overviewPitch = Math.max(-0.35, Math.min(0.35, overviewPitch + dy * 0.004));
        } else if (snap.camera.mode !== "inspect") {
          const nextYaw = Math.max(-1.6, Math.min(1.6, snap.camera.yaw + dx * 0.004));
          const nextPitch = Math.max(-0.45, Math.min(0.55, snap.camera.pitch - dy * 0.004));
          wasm.dispatchAgentJson({ action: "swivel", yaw: nextYaw, pitch: nextPitch });
          snap = wasm.getSnapshot();
        }
      }
      return;
    }
    updateHoverFromEvent(ev);
  });

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.focus({ preventScroll: true });
    dragState = { surface: "arc", x: ev.clientX, y: ev.clientY, dist: 0 };
    canvas.setPointerCapture?.(ev.pointerId);
  });

  canvas.addEventListener("pointerup", (ev) => {
    canvas.releasePointerCapture?.(ev.pointerId);
    canvas.classList.remove("dragging");
    const wasClick = dragState && dragState.surface === "arc" && dragState.dist <= 6;
    dragState = null;
    if (wasClick) {
      const hit = updateHoverFromEvent(ev);
      if (hit) {
        if (viewMode === "overview") executeConsoleAction({ action: "primary", panel_id: hit.panelId });
        else handleCanvasClick(hit);
      }
    }
  });

  canvas.addEventListener("dblclick", (ev) => {
    const hit = updateHoverFromEvent(ev);
    if (hit) {
      executeConsoleAction({ action: "inspect_panel", panel_id: hit.panelId });
    }
  });

  canvas.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const hit = updateHoverFromEvent(ev);
    if (hit?.panelId === 0) {
      wasm.pointerMove(0, 0);
      wasm.scroll(ev.deltaX * 0.008, -ev.deltaY * 0.01);
      wasm.step(16);
      snap = wasm.getSnapshot();
    } else if (hit?.panelId === 4) {
      logScroll = Math.max(0, Math.min(12, logScroll + (ev.deltaY < 0 ? 1 : -1)));
      hoverDirtyPanel = 4;
    } else if (viewMode === "overview") {
      overviewYaw = Math.max(-0.55, Math.min(0.55, overviewYaw + (ev.deltaX + ev.deltaY * 0.2) * 0.0018));
    } else {
      const nextYaw = Math.max(-1.6, Math.min(1.6, snap.camera.yaw + ev.deltaX * 0.002));
      wasm.dispatchAgentJson({ action: "swivel", yaw: nextYaw, pitch: snap.camera.pitch });
      snap = wasm.getSnapshot();
    }
  }, { passive: false });

  function dispatchKeyToWasm(code, skipBurst = false) {
    wasm.key(code, 1, 0);
    if (!skipBurst) wasm.step(16);
    snap = wasm.getSnapshot();
    syncViewModeFromSnap();
    primaryDirty = true;
    if (viewMode !== "primary") {
      gpuDirty = true;
      forceAllRepaint = true;
    }
    updateAlerts();
    syncHud();
  }

  logSearchInput?.addEventListener("focus", () => {
    logSearchFocused = true;
    primaryDirty = true;
    syncLogSearchUi();
  });
  logSearchInput?.addEventListener("blur", () => {
    logSearchFocused = false;
    primaryDirty = true;
    syncLogSearchUi();
  });
  logSearchInput?.addEventListener("input", () => {
    setLogSearch(logSearchInput.value, { focus: false, syncInput: false });
  });
  logSearchInput?.addEventListener("keydown", (ev) => {
    if (ev.isComposing) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      logSearchInput.blur();
      primaryCanvas.focus({ preventScroll: true });
      return;
    }
    ev.stopPropagation();
  });
  logSearchClear?.addEventListener("click", () => {
    setLogSearch("", { focus: true, syncInput: true });
  });

  window.addEventListener("keydown", (ev) => {
    const target = ev.target;
    if (ev.isComposing || (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable))) return;
    if (ev.key === "/" && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      ev.preventDefault();
      if (viewMode !== "primary" || snap.primary_panel !== 4) {
        executeConsoleAction({ action: "primary", panel_id: 4 });
      }
      syncLogSearchUi();
      logSearchInput?.focus({ preventScroll: true });
      return;
    }
    if (ev.key === "ArrowLeft") {
      ev.preventDefault();
      if (viewMode === "primary") dispatchKeyToWasm(37, true);
      else executeConsoleAction({ action: "swipe_prev" });
    } else if (ev.key === "ArrowRight") {
      ev.preventDefault();
      if (viewMode === "primary") dispatchKeyToWasm(39, true);
      else executeConsoleAction({ action: "swipe_next" });
    } else if (ev.key === "0" || ev.key === "Home") {
      overviewYaw = 0;
      overviewPitch = 0;
      dispatchKeyToWasm(48, false);
    } else if (ev.key === "w" || ev.key === "W") {
      overviewYaw = 0;
      overviewPitch = 0;
      dispatchKeyToWasm(87, false);
    } else if (ev.key >= "1" && ev.key <= "5") {
      dispatchKeyToWasm(49 + Number(ev.key) - 1, false);
    } else if (ev.key === "f" || ev.key === "F") {
      const pid = hoverHit ? hoverHit.panelId : snap.camera.active_panel;
      executeConsoleAction({ action: "inspect_panel", panel_id: pid });
    } else if (ev.key === "Escape") {
      if (snap.camera.mode === "inspect") {
        executeConsoleAction({ action: "exit_inspect" });
      } else if (viewMode === "wasm") {
        executeConsoleAction({ action: "primary", panel_id: snap.camera.active_panel });
      } else if (viewMode === "overview") {
        executeConsoleAction({ action: "toggle_overview" });
      }
    } else if (ev.key === "Tab") {
      ev.preventDefault();
      executeConsoleAction({ action: "swipe_next" });
    } else if (ev.key === "e" || ev.key === "E") {
      executeConsoleAction({ action: "toggle_explode" });
    } else if (ev.key === "i" || ev.key === "I") {
      executeConsoleAction({ action: "toggle_isolate" });
    } else if (ev.key === "a" || ev.key === "A") {
      executeConsoleAction({ action: "ack_alert" });
    } else if (ev.key === "q" || ev.key === "Q") {
      executeConsoleAction({ action: "solo_camera", tile: "quad" });
    } else if (ev.key === "r" || ev.key === "R") {
      executeConsoleAction({ action: "reset_console" });
    } else if (ev.key === "l" || ev.key === "L") {
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      else canvas.requestPointerLock?.();
    }
  });

  // Wire slim bottom HUD dock buttons
  for (const btn of dockButtons) {
    btn.addEventListener("click", () => {
      const bm = btn.dataset.bm;
      if (bm === "overview") {
        overviewYaw = 0;
        overviewPitch = 0;
        executeConsoleAction({ action: "toggle_overview" });
      } else {
        executeConsoleAction({ action: "primary", panel_id: Number(bm) });
      }
    });
  }
  prevBtn?.addEventListener("click", () => executeConsoleAction({ action: "swipe_prev" }));
  nextBtn?.addEventListener("click", () => executeConsoleAction({ action: "swipe_next" }));

  // Wire universal agent-bridge with direct WASM action routing (11 existing + 4 Q70 actions)
  const consoleActions = new Set([
    "pivot_panel", "bookmark", "inspect_panel", "exit_inspect",
    "select_entity", "toggle_explode", "toggle_isolate", "ack_alert",
    "solo_camera", "log_filter", "log_search", "swivel", "reset_console", "overview",
    "primary", "swipe_next", "swipe_prev", "toggle_overview",
  ]);
  const api = {
    version: "1.0",
    dispatch: (actionObj) => executeConsoleAction(actionObj),
    getSnapshot: () => getAugmentedSnapshot(),
    getStats: () => ({
      stage: stage.getStats(),
      uploadCounts: [...uploadCounts],
      viewMode,
      mode: snap.mode,
      primaryPanel: snap.primary_panel,
      swipe: snap.swipe,
      updatedPanels: snap.updated_panels,
      glare: viewMode === "primary" && performance.now() >= arcTransitionUntilMs ? 0 : snap.camera.glare,
      logSearch: {
        query: logQuery,
        focused: logSearchFocused,
        filteredCount: filterLogItems(snap.logs.items, logQuery).length,
        totalCount: snap.logs.items.length,
      },
      avgFrameMs: frameTimes.length ? +(frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length).toFixed(2) : 0,
      avgFps: frameTimes.length ? +(1000 / Math.max(0.1, frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length)).toFixed(1) : 0,
      camera: { ...dispCam },
    }),
    projectPanelPoint: (panelId, lx, ly) => {
      const spec = PANEL_SPECS[panelId];
      if (!spec) return null;
      if (viewMode === "primary") {
        const rect = primaryCanvas.getBoundingClientRect();
        const pr = getPrimaryPanelRect(panelId, rect.width, rect.height);
        return {
          x: rect.left + pr.x + (lx / spec.logicalW) * pr.w,
          y: rect.top + pr.y + (ly / spec.logicalH) * pr.h,
        };
      }
      const u = lx / spec.logicalW;
      const v = ly / spec.logicalH;
      let lp;
      if (spec.geom.kind === "cylindrical") {
        const ang = -spec.geom.arcRad * 0.5 + spec.geom.arcRad * u;
        lp = [Math.sin(ang) * spec.geom.radiusM, (0.5 - v) * spec.geom.heightM, -Math.cos(ang) * spec.geom.radiusM];
      } else {
        lp = [(u - 0.5) * spec.geom.widthM, (0.5 - v) * spec.geom.heightM, 0];
      }
      const c = Math.cos(spec.yaw), s = Math.sin(spec.yaw);
      const wp = [spec.pos[0] + c * lp[0] + s * lp[2], spec.pos[1] + lp[1], spec.pos[2] - s * lp[0] + c * lp[2]];
      const aspect = canvas.width / Math.max(1, canvas.height);
      const vp = mulMat4(perspective(dispCam.fov, aspect, 0.08, 32), lookAt(dispCam.eye, dispCam.target));
      const clipX = vp[0] * wp[0] + vp[4] * wp[1] + vp[8] * wp[2] + vp[12];
      const clipY = vp[1] * wp[0] + vp[5] * wp[1] + vp[9] * wp[2] + vp[13];
      const clipW = vp[3] * wp[0] + vp[7] * wp[1] + vp[11] * wp[2] + vp[15];
      if (clipW <= 0.001) return null;
      const rect = canvas.getBoundingClientRect();
      return {
        x: rect.left + (clipX / clipW * 0.5 + 0.5) * rect.width,
        y: rect.top + (0.5 - clipY / clipW * 0.5) * rect.height,
      };
    },
    snapCameraImmediate: () => {
      applyCameraStep(1, true);
      stage.renderFrame({ timeS: performance.now() * 0.001 });
    },
    forceRepaint: () => {
      forceAllRepaint = true;
      gpuDirty = true;
      primaryDirty = true;
      flushDirtyPanels(performance.now(), true);
      stage.renderFrame({ timeS: performance.now() * 0.001 });
    },
  };
  window.__spatialConsole = api;

  if (window.__bmAgent) {
    const origDispatch = window.__bmAgent.dispatch.bind(window.__bmAgent);
    window.__bmAgent.consoleAction = (actionObj) => executeConsoleAction(actionObj);
    window.__bmAgent.logSearch = (query, opts) => setLogSearch(query, opts);
    window.__bmAgent.dispatch = (req) => {
      if (req && typeof req === "object" && consoleActions.has(req.action)) {
        const res = executeConsoleAction(req);
        return { accepted: res.accepted, error_code: res.accepted ? "" : res.code, state: res.snapshot };
      }
      return origDispatch(req);
    };
  }

  // Initial draw: prime both WebGPU 3D Arc stage and crisp full-window primary view
  updateAlerts();
  syncHud();
  flushDirtyPanels(performance.now(), true);
  applyCameraStep(1, true);
  stage.renderFrame({ timeS: 0.016 });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      forceAllRepaint = true;
      gpuDirty = true;
      primaryDirty = true;
      flushDirtyPanels(performance.now(), true);
    });
  }

  function frame(now) {
    const dtMs = Math.min(50, Math.max(0.5, now - lastFrameTs));
    lastFrameTs = now;
    frameTimes.push(dtMs);
    if (frameTimes.length > 60) frameTimes.shift();

    wasm.step(dtMs);
    snap = wasm.getSnapshot();
    syncViewModeFromSnap();
    updateAlerts();
    flushDirtyPanels(now, false);
    if (viewMode !== "primary" || now < arcTransitionUntilMs) {
      applyCameraStep(dtMs * 0.001, false);
      stage.renderFrame({ timeS: now * 0.001 });
    }

    if (now - lastPerfUiTs > 120) {
      lastPerfUiTs = now;
      const avgMs = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
      const fps = Math.round(1000 / Math.max(1, avgMs));
      if (perfChip) perfChip.textContent = `${fps} fps · ${avgMs.toFixed(1)} ms`;
      syncHud();
    }
    animHandle = requestAnimationFrame(frame);
  }
  animHandle = requestAnimationFrame(frame);

  window.addEventListener("beforeunload", () => {
    cancelAnimationFrame(animHandle);
    stage.destroy();
  });
}

boot().catch((err) => {
  showFallback(err?.message || "Failed to start Spatial Console.");
});
