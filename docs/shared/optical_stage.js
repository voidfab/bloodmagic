// SPDX-License-Identifier: MIT
// BloodMagic Shared WebGL2 Optical Stage Runtime (pairs with libs/ui/bm_optical_stage)
// Exact 12xvec4 (48xf32) StageUniforms ABI, spring-damped 3D camera, sculpt drag,
// reusable GLSL ES 3.00 optical prelude (ACES, Fresnel glass, chromatic dispersion, glow, grain).

export const OPTICAL_GLSL_PRELUDE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec4 u_stage[12];

vec3 stage_eye()      { return u_stage[0].xyz; }
float stage_fov()     { return u_stage[0].w; }
vec3 stage_right()    { return u_stage[1].xyz; }
float stage_aspect()  { return u_stage[1].w; }
vec3 stage_up()       { return u_stage[2].xyz; }
float stage_time()    { return u_stage[2].w; }
vec3 stage_fwd()      { return u_stage[3].xyz; }
float stage_idx()     { return u_stage[3].w; }
vec2 stage_sculpt()   { return u_stage[4].xy; }
vec2 stage_res()      { return u_stage[4].zw; }
vec3 stage_key_dir()  { return normalize(u_stage[5].xyz); }
float stage_exposure(){ return u_stage[5].w; }
vec3 stage_rim_dir()  { return normalize(u_stage[6].xyz); }
float stage_bloom()   { return u_stage[6].w; }
vec3 stage_mist_col() { return u_stage[7].xyz; }
float stage_mist_den(){ return u_stage[7].w; }
vec3 stage_accent()   { return u_stage[8].xyz; }
float stage_grain()   { return u_stage[8].w; }
vec3 stage_accent2()  { return u_stage[9].xyz; }
float stage_vignette(){ return u_stage[9].w; }
vec3 stage_ok_col()   { return u_stage[10].xyz; }
float stage_ior()     { return u_stage[10].w; }
vec4 stage_extra()    { return u_stage[11]; }

vec3 stage_ray_dir(vec2 uv) {
  vec2 ndc = uv * 2.0 - 1.0;
  float t = tan(stage_fov() * 0.5);
  return normalize(stage_fwd() + stage_right() * (ndc.x * stage_aspect() * t) + stage_up() * (ndc.y * t));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 aces_tonemap(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float schlick_fresnel(float cosTheta, float f0) {
  return f0 + (1.0 - f0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

vec3 chromatic_glass(vec3 n, vec3 rd, vec3 tint, float ior) {
  float ndv = clamp(dot(n, -rd), 0.0, 1.0);
  float f0 = pow((1.0 - ior) / (1.0 + ior), 2.0);
  float fr = schlick_fresnel(ndv, max(0.04, f0));
  vec3 prism = vec3(
    pow(1.0 - ndv, 2.6) * 1.15,
    pow(1.0 - ndv, 3.2) * 0.95,
    pow(1.0 - ndv, 2.0) * 1.35
  );
  return mix(tint * 0.22, tint * 0.9 + prism * 0.65, fr);
}

float sd_sphere(vec3 p, float r) { return length(p) - r; }

float sd_capsule(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(1e-6, dot(ba, ba)), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

float sd_box(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sd_torus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / max(1e-5, k);
  return min(a, b) - h * h * k * 0.25;
}

float volumetric_glow(float dist, float radius, float power) {
  return pow(radius / (abs(dist) + radius), power);
}

vec3 optical_finish(vec3 hdr, vec2 uv, float time_s) {
  vec2 c = uv - 0.5;
  float vig = 1.0 - stage_vignette() * dot(c, c) * 2.2;
  vec3 col = aces_tonemap(hdr * stage_exposure() * clamp(vig, 0.25, 1.0));
  col = pow(col, vec3(1.0 / 2.2));
  float g = (hash12(uv * stage_res() + fract(time_s * 17.3) * 120.0) - 0.5) * stage_grain();
  return clamp(col + g, 0.0, 1.0);
}
`;

export const OPTICAL_PRESETS = {
  obsidianAmber: {
    keyDir: [0.55, 0.78, 0.30], rimDir: [-0.62, 0.42, -0.66],
    mistCol: [0.025, 0.032, 0.048], mistDen: 0.055,
    accent: [1.0, 0.37, 0.10], accent2: [0.30, 0.89, 1.0], okCol: [0.27, 0.90, 0.63],
    exposure: 1.18, bloom: 0.95, grain: 0.022, vignette: 0.42, ior: 1.48
  },
  cryoPrism: {
    keyDir: [0.42, 0.84, 0.34], rimDir: [-0.70, 0.35, -0.62],
    mistCol: [0.018, 0.036, 0.058], mistDen: 0.052,
    accent: [0.30, 0.89, 1.0], accent2: [1.0, 0.44, 0.28], okCol: [0.45, 0.95, 0.78],
    exposure: 1.22, bloom: 1.05, grain: 0.020, vignette: 0.40, ior: 1.52
  },
  voidGold: {
    keyDir: [0.60, 0.72, 0.35], rimDir: [-0.55, 0.50, -0.66],
    mistCol: [0.030, 0.028, 0.042], mistDen: 0.058,
    accent: [1.0, 0.68, 0.22], accent2: [0.48, 0.64, 1.0], okCol: [0.32, 0.92, 0.66],
    exposure: 1.20, bloom: 1.0, grain: 0.022, vignette: 0.44, ior: 1.50
  },
  biolumCyan: {
    keyDir: [0.48, 0.80, 0.36], rimDir: [-0.64, 0.44, -0.63],
    mistCol: [0.016, 0.032, 0.044], mistDen: 0.050,
    accent: [0.28, 0.94, 0.72], accent2: [1.0, 0.56, 0.16], okCol: [0.34, 0.88, 1.0],
    exposure: 1.18, bloom: 1.02, grain: 0.020, vignette: 0.40, ior: 1.46
  }
};

export class SpringOrbitCamera {
  constructor(opts = {}) {
    this.yaw = this.tYaw = opts.yaw ?? 0.62;
    this.pitch = this.tPitch = opts.pitch ?? 0.42;
    this.dist = this.tDist = opts.dist ?? 5.4;
    this.target = [...(opts.target ?? [0, 0, 0])];
    this.tTarget = [...this.target];
    this.fov = opts.fov ?? 0.78;
    this.vYaw = 0; this.vPitch = 0; this.vDist = 0;
  }

  transitionTo(preset) {
    if (preset.yaw != null) this.tYaw = preset.yaw;
    if (preset.pitch != null) this.tPitch = Math.max(-1.35, Math.min(1.35, preset.pitch));
    if (preset.dist != null) this.tDist = Math.max(2.0, Math.min(14.0, preset.dist));
    if (preset.target) this.tTarget = [...preset.target];
  }

  orbitDrag(dx, dy) {
    this.tYaw -= dx * 0.0065;
    this.tPitch = Math.max(-1.35, Math.min(1.35, this.tPitch + dy * 0.0055));
  }

  zoom(delta) {
    this.tDist = Math.max(2.1, Math.min(13.5, this.tDist * (1.0 + delta * 0.0011)));
  }

  step(dt, timeS, autoDrift = 0.045) {
    const h = Math.min(0.05, Math.max(0.001, dt));
    const k = 1.0 - Math.exp(-9.0 * h);
    this.tYaw += autoDrift * h;
    this.yaw += (this.tYaw - this.yaw) * k;
    this.pitch += (this.tPitch - this.pitch) * k;
    this.dist += (this.tDist - this.dist) * k;
    for (let i = 0; i < 3; i++) this.target[i] += (this.tTarget[i] - this.target[i]) * k;

    const breatheY = 0.035 * Math.sin(timeS * 0.75);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const eye = [
      this.target[0] + this.dist * cp * sy,
      this.target[1] + this.dist * sp + breatheY,
      this.target[2] + this.dist * cp * cy
    ];
    const fwd = norm3([this.target[0] - eye[0], this.target[1] - eye[1], this.target[2] - eye[2]]);
    const right = norm3(cross3(fwd, [0, 1, 0]));
    const up = cross3(right, fwd);
    return { eye, right, up, fwd };
  }
}

function cross3(a, b) {
  return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
}
function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0]/l, v[1]/l, v[2]/l];
}

export function packStageUniforms(out, basis, cam, preset, { width, height, timeS, stageIdx, sculptU, sculptV, extra = [0, 0, 0, 0] }) {
  const aspect = width / Math.max(1, height);
  out.set([
    basis.eye[0], basis.eye[1], basis.eye[2], cam.fov,
    basis.right[0], basis.right[1], basis.right[2], aspect,
    basis.up[0], basis.up[1], basis.up[2], timeS,
    basis.fwd[0], basis.fwd[1], basis.fwd[2], stageIdx,
    sculptU, sculptV, width, height,
    preset.keyDir[0], preset.keyDir[1], preset.keyDir[2], preset.exposure,
    preset.rimDir[0], preset.rimDir[1], preset.rimDir[2], preset.bloom,
    preset.mistCol[0], preset.mistCol[1], preset.mistCol[2], preset.mistDen,
    preset.accent[0], preset.accent[1], preset.accent[2], preset.grain,
    preset.accent2[0], preset.accent2[1], preset.accent2[2], preset.vignette,
    preset.okCol[0], preset.okCol[1], preset.okCol[2], preset.ior,
    extra[0], extra[1], extra[2], extra[3]
  ]);
  return out;
}

const FULLSCREEN_VS = `#version 300 es
out vec2 v_uv;
void main() {
  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  v_uv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

export function createOpticalQuadProgram(gl, fragmentBodyGlsl) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, FULLSCREEN_VS);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, OPTICAL_GLSL_PRELUDE + "\n" + fragmentBodyGlsl);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error("OpticalStage link failed: " + gl.getProgramInfoLog(prog));
  }
  const vao = gl.createVertexArray();
  return {
    program: prog,
    vao,
    uStage: gl.getUniformLocation(prog, "u_stage[0]"),
    uniform(name) { return gl.getUniformLocation(prog, name); },
    draw(stageBuf) {
      gl.useProgram(prog);
      gl.uniform4fv(this.uStage, stageBuf);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };
}

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error("OpticalStage shader failed: " + gl.getShaderInfoLog(sh));
  }
  return sh;
}

export function bindOpticalControls(canvas, cam, { onSculpt, onDragState, isSculptMode }) {
  let dragging = false, sculpting = false, lx = 0, ly = 0;
  canvas.addEventListener("pointerdown", (e) => {
    dragging = true;
    sculpting = e.shiftKey || (isSculptMode && isSculptMode());
    lx = e.clientX; ly = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("is-dragging");
    if (onDragState) onDragState(true, sculpting);
    if (sculpting && onSculpt) {
      const r = canvas.getBoundingClientRect();
      onSculpt((e.clientX - r.left) / Math.max(1, r.width), 1.0 - (e.clientY - r.top) / Math.max(1, r.height));
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    if (sculpting && onSculpt) {
      const r = canvas.getBoundingClientRect();
      onSculpt(
        Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))),
        Math.max(0, Math.min(1, 1.0 - (e.clientY - r.top) / Math.max(1, r.height)))
      );
    } else {
      cam.orbitDrag(e.clientX - lx, e.clientY - ly);
    }
    lx = e.clientX; ly = e.clientY;
  });
  const end = () => {
    if (!dragging) return;
    dragging = false; sculpting = false;
    canvas.classList.remove("is-dragging");
    if (onDragState) onDragState(false, false);
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); cam.zoom(e.deltaY); }, { passive: false });
}
