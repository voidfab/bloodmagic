// SPDX-License-Identifier: MIT
import { FULL_VS, SCENE_FS, POST_FS } from "./shaders.js";
import { createHarmonicSynth } from "./audio.js";

const STAGE_META = [
  { scrub: "WALL OFFSET", yaw: 0.82, pitch: 0.42, zoom: 4.65 },
  { scrub: "QUERY ORBIT", yaw: 0.62, pitch: 0.28, zoom: 5.05 },
  { scrub: "CUT BUDGET",  yaw: 0.72, pitch: 0.34, zoom: 4.75 },
  { scrub: "FLOW DEMAND", yaw: 0.22, pitch: 0.24, zoom: 4.85 },
];

const canvas = document.getElementById("viewport");
const modeButtons = Array.from(document.querySelectorAll(".mode-pill"));
const btnSculpt = document.getElementById("btn-sculpt");
const sculptLabel = document.getElementById("sculpt-label");
const btnAudio = document.getElementById("btn-audio");
const btnPause = document.getElementById("btn-pause");
const pausePath = document.getElementById("pause-path");
const btnReset = document.getElementById("btn-reset");
const scrubInput = document.getElementById("scrub-u");
const scrubTag = document.getElementById("scrub-label");
const scrubVal = document.getElementById("scrub-val");
const readoutEl = document.getElementById("readout-text");

const synth = createHarmonicSynth();

const state = {
  stage: 0,
  paused: false,
  sculptMode: false,
  sculptU: 0.0,
  sculptV: 0.0,
  time: 0.0,
  cam: {
    yaw: STAGE_META[0].yaw,
    pitch: STAGE_META[0].pitch,
    zoom: STAGE_META[0].zoom,
    tYaw: STAGE_META[0].yaw,
    tPitch: STAGE_META[0].pitch,
    tZoom: STAGE_META[0].zoom,
  },
  dragging: false,
  dragSculpt: false,
  lastX: 0,
  lastY: 0,
  lastInteract: 0,
};

let wasm = null;
let memF32 = null;
let ptrs = {};

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(s) || "Shader compile error");
  }
  return s;
}

function createProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) || "Program link error");
  }
  return prog;
}

function initWebGL2(cvs) {
  const gl = cvs.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  if (!gl) return null;

  const sceneProg = createProgram(gl, FULL_VS, SCENE_FS);
  const postProg = createProgram(gl, FULL_VS, POST_FS);

  const uS = {};
  for (const name of [
    "uRes", "uTime", "uStage", "uSculpt",
    "uCamPos", "uCamRight", "uCamUp", "uCamFwd", "uFov",
    "uIpmPath", "uIpmWall", "uConeGeom", "uConeTraj",
    "uMipVerts", "uMipPlanes", "uMipLattice",
    "uFlowNodes", "uFlowEdges", "uFlowAssign",
  ]) {
    uS[name] = gl.getUniformLocation(sceneProg, name);
  }
  const uP = {
    uScene: gl.getUniformLocation(postProg, "uScene"),
    uRes: gl.getUniformLocation(postProg, "uRes"),
    uTime: gl.getUniformLocation(postProg, "uTime"),
  };

  const fbo = gl.createFramebuffer();
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  let fbW = 0, fbH = 0;
  function ensureSize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.round(cvs.clientWidth * dpr));
    const h = Math.max(1, Math.round(cvs.clientHeight * dpr));
    if (cvs.width !== w || cvs.height !== h) {
      cvs.width = w;
      cvs.height = h;
    }
    if (fbW !== w || fbH !== h) {
      fbW = w;
      fbH = h;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    return [w, h];
  }

  return {
    kind: "webgl2",
    render(camVecs) {
      const [w, h] = ensureSize();
      // Pass 1: 3D raymarched optical sculpture
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, w, h);
      gl.useProgram(sceneProg);
      gl.uniform2f(uS.uRes, w, h);
      gl.uniform1f(uS.uTime, state.time);
      gl.uniform1i(uS.uStage, state.stage);
      gl.uniform2f(uS.uSculpt, state.sculptU, state.sculptV);
      gl.uniform3fv(uS.uCamPos, camVecs.pos);
      gl.uniform3fv(uS.uCamRight, camVecs.right);
      gl.uniform3fv(uS.uCamUp, camVecs.up);
      gl.uniform3fv(uS.uCamFwd, camVecs.fwd);
      gl.uniform1f(uS.uFov, 0.78);

      if (memF32) {
        gl.uniform4fv(uS.uIpmPath, memF32.subarray(ptrs.ipmPath, ptrs.ipmPath + 64));
        gl.uniform4fv(uS.uIpmWall, memF32.subarray(ptrs.ipmWall, ptrs.ipmWall + 16));
        gl.uniform4fv(uS.uConeGeom, memF32.subarray(ptrs.coneGeom, ptrs.coneGeom + 16));
        gl.uniform4fv(uS.uConeTraj, memF32.subarray(ptrs.coneTraj, ptrs.coneTraj + 64));
        gl.uniform4fv(uS.uMipVerts, memF32.subarray(ptrs.mipVerts, ptrs.mipVerts + 16));
        gl.uniform4fv(uS.uMipPlanes, memF32.subarray(ptrs.mipPlanes, ptrs.mipPlanes + 32));
        gl.uniform4fv(uS.uMipLattice, memF32.subarray(ptrs.mipLattice, ptrs.mipLattice + 108));
        gl.uniform4fv(uS.uFlowNodes, memF32.subarray(ptrs.flowNodes, ptrs.flowNodes + 32));
        gl.uniform4fv(uS.uFlowEdges, memF32.subarray(ptrs.flowEdges, ptrs.flowEdges + 56));
        gl.uniform4fv(uS.uFlowAssign, memF32.subarray(ptrs.flowAssign, ptrs.flowAssign + 16));
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Pass 2: Optical bloom, chromatic aberration, ACES filmic tone map, grain
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.useProgram(postProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(uP.uScene, 0);
      gl.uniform2f(uP.uRes, w, h);
      gl.uniform1f(uP.uTime, state.time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

function initFallback2D(cvs) {
  const ctx = cvs.getContext("2d");
  return {
    kind: "canvas2d",
    render(camVecs) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(cvs.clientWidth * dpr));
      const h = Math.max(1, Math.round(cvs.clientHeight * dpr));
      if (cvs.width !== w || cvs.height !== h) { cvs.width = w; cvs.height = h; }
      ctx.fillStyle = "#07090d";
      ctx.fillRect(0, 0, w, h);
      if (!memF32) return;
      const proj = (x, y, z) => {
        const dx = x - camVecs.pos[0], dy = y - camVecs.pos[1], dz = z - camVecs.pos[2];
        const cx = dx * camVecs.right[0] + dy * camVecs.right[1] + dz * camVecs.right[2];
        const cy = dx * camVecs.up[0] + dy * camVecs.up[1] + dz * camVecs.up[2];
        const cz = dx * camVecs.fwd[0] + dy * camVecs.fwd[1] + dz * camVecs.fwd[2];
        const s = (h * 0.65) / Math.max(0.4, cz);
        return [w * 0.5 + cx * s, h * 0.5 - cy * s, cz];
      };
      ctx.lineWidth = 2 * dpr;
      if (state.stage === 0) {
        ctx.strokeStyle = "#f6b95c";
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const o = ptrs.ipmPath + i * 4;
          const [px, py] = proj(memF32[o], memF32[o + 1], memF32[o + 2]);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else if (state.stage === 1) {
        const g = ptrs.coneGeom;
        const q = proj(memF32[g], memF32[g + 1] - 0.68, memF32[g + 2]);
        const p = proj(memF32[g + 4], memF32[g + 5] - 0.68, memF32[g + 6]);
        const r = proj(memF32[g + 8], memF32[g + 9] - 0.68, memF32[g + 10]);
        const o = proj(0, -0.68, 0);
        ctx.strokeStyle = "#52e5ff"; ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
        ctx.strokeStyle = "#ff6b8a"; ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(r[0], r[1]); ctx.stroke();
        ctx.fillStyle = "#ff824a"; ctx.beginPath(); ctx.arc(q[0], q[1], 7 * dpr, 0, Math.PI * 2); ctx.fill();
      } else if (state.stage === 2) {
        for (let i = 0; i < 27; i++) {
          const o = ptrs.mipLattice + i * 4;
          const st = memF32[o + 3];
          const [px, py] = proj(memF32[o], memF32[o + 1], memF32[o + 2]);
          ctx.fillStyle = st > 2.5 ? "#38f2b8" : st > 0.5 ? "#72d8ff" : "rgba(150,170,210,0.28)";
          ctx.beginPath(); ctx.arc(px, py, (st > 2.5 ? 7 : 3.5) * dpr, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        for (let e = 0; e < 14; e++) {
          const eo = ptrs.flowEdges + e * 4;
          const u = Math.round(memF32[eo]), v = Math.round(memF32[eo + 1]), sat = memF32[eo + 2];
          const nu = ptrs.flowNodes + u * 4, nv = ptrs.flowNodes + v * 4;
          const pu = proj(memF32[nu], memF32[nu + 1], memF32[nu + 2]);
          const pv = proj(memF32[nv], memF32[nv + 1], memF32[nv + 2]);
          ctx.strokeStyle = sat > 0.6 ? "#ff9848" : sat > 0.05 ? "#38f2b8" : "rgba(120,150,210,0.2)";
          ctx.beginPath(); ctx.moveTo(pu[0], pu[1]); ctx.lineTo(pv[0], pv[1]); ctx.stroke();
        }
      }
    },
  };
}

function fmtSci(v) {
  if (!Number.isFinite(v)) return "0.0";
  const a = Math.abs(v);
  if (a === 0) return "0.0e+0";
  if (a < 0.01 || a >= 1000) return v.toExponential(1);
  return v.toFixed(3);
}

function updateReadout() {
  if (!wasm) return;
  const allocs = wasm.get_u32(10);
  if (state.stage === 0) {
    readoutEl.textContent = `DUALITY GAP ${fmtSci(wasm.get_ipm_gap())} · ITERS ${wasm.get_ipm_iters()} · OBJ ${wasm.get_ipm_obj().toFixed(3)} · ${allocs} ALLOCS`;
  } else if (state.stage === 1) {
    readoutEl.textContent = `MOREAU ORTH ${fmtSci(wasm.get_cone_orth())} · ADMM ${wasm.get_cone_iters()} IT · DIST ${wasm.get_cone_dist().toFixed(3)} · ${allocs} ALLOCS`;
  } else if (state.stage === 2) {
    readoutEl.textContent = `IP ${wasm.get_mip_incumbent().toFixed(2)} · LP ${wasm.get_mip_lp_obj().toFixed(2)} · CUTS ${wasm.get_mip_cuts()} · NODES ${wasm.get_mip_nodes()} · ${allocs} ALLOCS`;
  } else {
    readoutEl.textContent = `FLOW COST ${wasm.get_flow_cost().toFixed(2)} · ROUTED ${wasm.get_flow_total().toFixed(1)} · HUNGARIAN ${wasm.get_flow_assign_cost().toFixed(2)} · ${allocs} ALLOCS`;
  }
}

function setStage(idx) {
  state.stage = ((idx % 4) + 4) % 4;
  document.body.dataset.stage = String(state.stage);
  for (const btn of modeButtons) {
    btn.setAttribute("aria-current", String(Number(btn.dataset.stage) === state.stage));
  }
  const meta = STAGE_META[state.stage];
  state.cam.tYaw = meta.yaw;
  state.cam.tPitch = meta.pitch;
  state.cam.tZoom = meta.zoom;
  state.sculptU = 0.0;
  state.sculptV = 0.0;
  scrubInput.value = "0";
  scrubTag.textContent = meta.scrub;
  scrubVal.textContent = "+0.00";
  if (wasm) {
    wasm.set_stage(state.stage);
    wasm.set_sculpt(0.0, 0.0);
    updateReadout();
  }
  synth.onStageChange(state.stage);
}

function applySculpt(u, v) {
  state.sculptU = Math.max(-1, Math.min(1, u));
  state.sculptV = Math.max(-1, Math.min(1, v));
  scrubInput.value = state.sculptU.toFixed(3);
  scrubVal.textContent = (state.sculptU >= 0 ? "+" : "") + state.sculptU.toFixed(2);
  if (wasm) {
    wasm.set_sculpt(state.sculptU, state.sculptV);
    updateReadout();
  }
  synth.onSculpt(state.stage, state.sculptU, state.sculptV);
}

function setSculptMode(on) {
  state.sculptMode = !!on;
  document.body.dataset.sculpt = String(state.sculptMode);
  btnSculpt.setAttribute("aria-pressed", String(state.sculptMode));
  sculptLabel.textContent = state.sculptMode ? "SCULPT" : "ORBIT";
}

function setPaused(on) {
  state.paused = !!on;
  btnPause.setAttribute("aria-pressed", String(state.paused));
  pausePath.setAttribute("d", state.paused ? "M7 5l8 5-8 5z" : "M7 5v10M13 5v10");
  if (wasm) wasm.set_run(state.paused ? 0 : 1);
}

function resetAll() {
  if (wasm) wasm.reset();
  setStage(state.stage);
  setPaused(false);
}

// Camera orthonormal basis
function cameraVectors() {
  const cp = Math.cos(state.cam.pitch), sp = Math.sin(state.cam.pitch);
  const cy = Math.cos(state.cam.yaw), sy = Math.sin(state.cam.yaw);
  const pos = [state.cam.zoom * cp * sy, state.cam.zoom * sp + 0.06, state.cam.zoom * cp * cy];
  const target = state.stage === 0 ? [0.22, -0.06, 0.14]
               : state.stage === 1 ? [0.0, 0.14, 0.0]
               : [0.0, -0.02, 0.0];
  let fx = target[0] - pos[0], fy = target[1] - pos[1], fz = target[2] - pos[2];
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, ry = 0, rz = fx;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; rz /= rl;
  const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
  return { pos, fwd: [fx, fy, fz], right: [rx, ry, rz], up: [ux, uy, uz] };
}

// Pointer & wheel interaction
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  state.dragging = true;
  state.dragSculpt = state.sculptMode || e.shiftKey;
  state.lastX = e.clientX;
  state.lastY = e.clientY;
  state.lastInteract = performance.now();
});

canvas.addEventListener("pointermove", (e) => {
  if (!state.dragging) return;
  const dx = e.clientX - state.lastX;
  const dy = e.clientY - state.lastY;
  state.lastX = e.clientX;
  state.lastY = e.clientY;
  state.lastInteract = performance.now();
  if (state.dragSculpt || e.shiftKey) {
    applySculpt(state.sculptU + dx * 0.0062, state.sculptV - dy * 0.0062);
  } else {
    state.cam.tYaw -= dx * 0.0068;
    state.cam.tPitch = Math.max(-0.52, Math.min(1.12, state.cam.tPitch + dy * 0.0055));
  }
});

canvas.addEventListener("pointerup", (e) => {
  state.dragging = false;
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
});

canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  state.lastInteract = performance.now();
  state.cam.tZoom = Math.max(2.7, Math.min(7.2, state.cam.tZoom * (1 + e.deltaY * 0.0011)));
}, { passive: false });

// Controls
for (const btn of modeButtons) {
  btn.addEventListener("click", () => setStage(Number(btn.dataset.stage)));
}
btnSculpt.addEventListener("click", () => setSculptMode(!state.sculptMode));
btnAudio.addEventListener("click", () => {
  const on = synth.toggle();
  btnAudio.setAttribute("aria-pressed", String(on));
});
btnPause.addEventListener("click", () => setPaused(!state.paused));
btnReset.addEventListener("click", resetAll);
scrubInput.addEventListener("input", () => {
  state.lastInteract = performance.now();
  applySculpt(parseFloat(scrubInput.value), state.sculptV);
});

window.addEventListener("keydown", (e) => {
  if (e.target && e.target.tagName === "INPUT") return;
  if (e.key === "1") setStage(0);
  else if (e.key === "2") setStage(1);
  else if (e.key === "3") setStage(2);
  else if (e.key === "4") setStage(3);
  else if (e.key === " ") { e.preventDefault(); setPaused(!state.paused); }
  else if (e.key === "r" || e.key === "R") resetAll();
  else if (e.key === "s" || e.key === "S") setSculptMode(!state.sculptMode);
  else if (e.key === "m" || e.key === "M") {
    const on = synth.toggle();
    btnAudio.setAttribute("aria-pressed", String(on));
  }
});

async function boot() {
  const renderer = initWebGL2(canvas) || initFallback2D(canvas);
  const resp = await fetch("./manifold_opt.wasm");
  if (!resp.ok) throw new Error(`Failed to fetch manifold_opt.wasm (${resp.status})`);
  const bytes = await resp.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  wasm = instance.exports;
  wasm.init(9104);
  memF32 = new Float32Array(wasm.memory.buffer);
  ptrs = {
    ipmPath: wasm.get_buf_ptr(0) >> 2,
    ipmWall: wasm.get_buf_ptr(1) >> 2,
    coneGeom: wasm.get_buf_ptr(2) >> 2,
    coneTraj: wasm.get_buf_ptr(3) >> 2,
    mipVerts: wasm.get_buf_ptr(4) >> 2,
    mipPlanes: wasm.get_buf_ptr(5) >> 2,
    mipLattice: wasm.get_buf_ptr(6) >> 2,
    flowNodes: wasm.get_buf_ptr(7) >> 2,
    flowEdges: wasm.get_buf_ptr(8) >> 2,
    flowAssign: wasm.get_buf_ptr(9) >> 2,
  };

  const params = new URLSearchParams(window.location.search);
  const initMode = Number.parseInt(params.get("mode") ?? "0", 10);
  const reducedMotion = params.get("reduced") === "1";
  setStage(Number.isFinite(initMode) ? initMode : 0);
  if (reducedMotion) setPaused(true);
  window.__manifoldOpt = {
    setStage,
    applySculpt,
    setSculptMode,
    getRendererKind: () => renderer.kind,
    wasm,
  };
  window.__bloodmagic = {
    snapshot: () => ({
      stage: state.stage,
      renderer: renderer.kind,
      hash: wasm.get_hash(),
      readout: readoutEl.textContent,
    }),
  };

  let prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.004, (now - prev) * 0.001));
    prev = now;
    if (!state.paused) {
      state.time += dt;
      // Subtle serene ambient orbital drift when idle
      if (!state.dragging && now - state.lastInteract > 1800) {
        state.cam.tYaw += dt * 0.11;
      }
      wasm.step(dt);
    }
    const k = 1 - Math.exp(-dt * 9.5);
    state.cam.yaw += (state.cam.tYaw - state.cam.yaw) * k;
    state.cam.pitch += (state.cam.tPitch - state.cam.pitch) * k;
    state.cam.zoom += (state.cam.tZoom - state.cam.zoom) * k;

    renderer.render(cameraVectors());
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  readoutEl.textContent = `LOAD ERROR: ${err.message}`;
  console.error(err);
});
