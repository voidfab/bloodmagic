// SPDX-License-Identifier: MIT
// Sparse PDE · 3D WebGL2 Optical Instrument (lib-first over ../shared/{optical_stage,lumen_hud,tactile_audio})
// Preserves full zero-import web_sparse_pde.wasm ABI & window.__bloodmagic contract.

import {
  OPTICAL_PRESETS,
  SpringOrbitCamera,
  packStageUniforms,
  createOpticalQuadProgram,
  bindOpticalControls,
} from "../shared/optical_stage.js";
import { TactileAudioEngine } from "../shared/tactile_audio.js";

const IMG_W = 48;
const IMG_H = 32;

const OFF = {
  SNAP: 256,
  FB_L: 320 * 4,
  FB_R: 1856 * 4,
  CSR_SPY_PRE: 3400 * 4,
  CSR_SPY_POST: 3432 * 4,
  CSR_PERM: 3464 * 4,
  KRY_CURVES: 3520 * 4,
  SPEC_FIEDLER: 3720 * 4,
  SPEC_HEAT: 3744 * 4,
  SPEC_ENERGY: 3768 * 4,
  SPEC_NEDGE: 3792 * 4,
  SPEC_EDGES: 3793 * 4,
  MG_HIST: 3900 * 4,
  MG_SOL_SLICE: 3936 * 4,
  MG_EXACT_SLICE: 3970 * 4,
};

const MODES = ["csr_rcm", "krylov_cg_gmres", "spectral_graph", "multigrid_pde"];
const MESH_SHORT = ["5-PT", "9-PT", "TRUSS", "BANDED"];
const PDE_SHORT = ["POISSON", "HELMHOLTZ", "ANISO"];

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12,
  CSR_MESH: 16, CSR_SCRAMBLE: 17, KRY_ANISO: 18, KRY_PECLET: 19,
  SPEC_TIME: 20, SPEC_COUPLING: 21, MG_PDE: 22, MG_CYCLES: 23,
  CSR_N: 32, CSR_NNZ: 33, CSR_BW_PRE: 34, CSR_BW_POST: 35, CSR_BW_DROP: 36, CSR_PROF_DROP: 37, CSR_IC0_ERR: 38, CSR_ILU0_RES: 39,
  KRY_IT_CG: 40, KRY_IT_JPCG: 41, KRY_IT_ICPCG: 42, KRY_IT_GMRES: 43, KRY_RES_CG: 44, KRY_RES_ICPCG: 45, KRY_RES_GMRES: 46, KRY_SPEEDUP: 47,
  SPEC_LAM2: 48, SPEC_COND: 49, SPEC_CHEEG_LO: 50, SPEC_CHEEG_HI: 51, SPEC_E0: 52, SPEC_ET: 53, SPEC_MONO_OK: 54, SPEC_CUT_W: 55,
  MG_RHO: 56, MG_RES_MG: 57, MG_RES_RBGS: 58, MG_GAIN: 59, MG_ERR_H: 60, MG_ERR_2H: 61, MG_ORDER: 62, MG_LEVELS: 63,
};

const STAGE_CAM = [
  { yaw: 0.56, pitch: 0.34, dist: 5.05, target: [0.0, 0.02, 0.0],  preset: OPTICAL_PRESETS.obsidianAmber, hint: "DRAG ORBIT · SHIFT+DRAG COLLAPSE/SCRAMBLE · V MESH · 1–4" },
  { yaw: 0.66, pitch: 0.52, dist: 5.45, target: [0.0, -0.14, 0.0], preset: OPTICAL_PRESETS.cryoPrism,     hint: "DRAG ORBIT · SHIFT+DRAG ANISOTROPY / PECLET · 1–4" },
  { yaw: 0.44, pitch: 0.28, dist: 5.30, target: [0.0, -0.02, 0.0], preset: OPTICAL_PRESETS.voidGold,      hint: "DRAG ORBIT · SHIFT+DRAG HEAT TIME / COUPLING · 1–4" },
  { yaw: 0.64, pitch: 0.38, dist: 5.55, target: [0.0, 0.10, 0.0],  preset: OPTICAL_PRESETS.biolumCyan,    hint: "DRAG ORBIT · SHIFT+DRAG V-CYCLES / PDE · V OPERATOR · 1–4" },
];

// ============================================================================
// GLSL ES 3.00 Fragment Shader Body (appended to OPTICAL_GLSL_PRELUDE)
// ============================================================================
const FRAGMENT_BODY = `
uniform sampler2D u_spy_tex;
uniform sampler2D u_fb_l;
uniform sampler2D u_fb_r;
uniform sampler2D u_krylov_tex;
uniform vec4 u_metrics;
uniform vec4 u_spec_nodes[24];
uniform vec4 u_spec_edges[48];
uniform vec4 u_mg_hist[6];

const float PI = 3.14159265359;

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

// Closest distance from ray (ro, rd) to 3D segment (a, b): returns vec3(dist, rayT, segT)
vec3 ray_seg_dist(vec3 ro, vec3 rd, vec3 a, vec3 b) {
  vec3 v = b - a;
  vec3 w = ro - a;
  float b0 = dot(rd, v);
  float c0 = dot(v, v);
  float d0 = dot(rd, w);
  float e0 = dot(v, w);
  float D = max(c0 - b0 * b0, 1e-6);
  float tc = clamp((e0 - b0 * d0) / D, 0.0, 1.0);
  vec3 q = a + v * tc;
  float sc = max(0.0, dot(q - ro, rd));
  return vec3(length((ro + rd * sc) - q), sc, tc);
}

float ray_sphere_dist(vec3 ro, vec3 rd, vec3 c, out float tHit) {
  vec3 oc = c - ro;
  tHit = max(0.0, dot(oc, rd));
  return length(oc - rd * tHit);
}

// True deep velvety obsidian studio void (calibrated for linear -> ACES -> gamma 2.2)
vec3 studio_backdrop(vec3 rd, int st) {
  float y = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 nadir  = vec3(0.0014, 0.0018, 0.0032);
  vec3 zenith = vec3(0.0035, 0.0055, 0.0110);
  vec3 col = mix(nadir, zenith, smoothstep(0.05, 0.92, y));

  float horizon = exp(-abs(rd.y + 0.04) * 5.6);
  vec3 hTint = (st == 0) ? vec3(0.022, 0.009, 0.004)
             : (st == 1) ? vec3(0.004, 0.015, 0.026)
             : (st == 2) ? vec3(0.020, 0.012, 0.004)
                         : vec3(0.003, 0.018, 0.016);
  col += hTint * horizon;

  float keyH = pow(max(dot(rd, stage_key_dir()), 0.0), 14.0);
  float rimH = pow(max(dot(rd, stage_rim_dir()), 0.0), 12.0);
  col += stage_accent() * keyH * 0.028 + stage_accent2() * rimH * 0.022;
  return col;
}

// Brushed obsidian mirror floor plane with etched polar reticle and subtle caustic pool
vec3 floor_reflection(vec3 ro, vec3 rd, float floorY, int st, float tMax) {
  if (rd.y >= -0.002) return vec3(0.0);
  float t = (floorY - ro.y) / rd.y;
  if (t <= 0.0 || t > tMax) return vec3(0.0);
  vec3 p = ro + rd * t;
  float r = length(p.xz);
  float fade = exp(-r * r * 0.11);

  float rings = smoothstep(0.482, 0.498, abs(fract(r * 0.65) - 0.5));
  float crossG = smoothstep(0.016, 0.0, min(abs(p.x), abs(p.z))) * smoothstep(3.0, 0.3, r);
  float grid = max(rings * 0.55, crossG * 0.32);

  float caustic = exp(-r * r * 0.68);
  vec3 poolCol = (st == 0) ? mix(stage_accent(), stage_ok_col(), 0.55)
               : (st == 1) ? mix(stage_accent(), stage_ok_col(), 0.5)
               : (st == 2) ? mix(vec3(0.18, 0.52, 1.0), vec3(1.0, 0.58, 0.16), smoothstep(-1.1, 1.1, p.x))
                           : mix(vec3(0.12, 0.85, 0.72), vec3(0.95, 0.62, 0.20), 0.35 + 0.35 * sin(r * 2.8 - stage_time() * 1.2));

  vec3 base = vec3(0.0016, 0.0022, 0.0038) + poolCol * caustic * 0.048;
  base += mix(stage_accent2(), vec3(0.5, 0.65, 0.85), 0.5) * grid * 0.045;
  return base * fade;
}

// ============================================================================
// STAGE 0: CSR / RCM REFRACTIVE MATRIX CRYSTAL
// ============================================================================
vec3 csr_local(vec3 p) {
  float bob = 0.045 * sin(stage_time() * 0.9);
  vec3 q = p - vec3(0.0, bob + 0.04, 0.0);
  q.yz = rot2(-0.18) * q.yz;
  return q;
}

vec2 map_stage0(vec3 p) {
  vec3 q = csr_local(p);
  // Chamfered crystal wafer housing
  float dSlab = sd_box(q, vec3(1.16, 1.16, 0.15)) - 0.04;
  // Sleek precision titanium gimbal rings framing the crystal
  vec3 rq = q;
  rq.xy = rot2(stage_time() * 0.10) * rq.xy;
  float dRing1 = sd_torus(rq.xzy, vec2(1.56, 0.011));
  vec3 rq2 = q;
  rq2.xz = rot2(0.82 + stage_time() * 0.07) * rq2.xz;
  float dRing2 = sd_torus(rq2.xzy, vec2(1.65, 0.007));

  vec2 res = vec2(dSlab, 1.0);
  if (dRing1 < res.x) res = vec2(dRing1, 3.0);
  if (dRing2 < res.x) res = vec2(dRing2, 3.5);
  return res;
}

// Evaluate razor-sharp 32x32 sparse matrix crystal plane at local z = zPlane
vec3 sample_csr_plane(vec3 roL, vec3 rdL, float zPlane, float collapse, float bwPre, float bwPost, float time, float weight) {
  if (abs(rdL.z) < 0.001) return vec3(0.0);
  float t = (zPlane - roL.z) / rdL.z;
  if (t <= 0.0) return vec3(0.0);
  vec3 q = roL + rdL * t;
  vec2 uv = q.xy / 2.26 + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec3(0.0);

  vec2 muv = vec2(uv.x, 1.0 - uv.y);
  vec2 cellF = fract(muv * 32.0) - 0.5;
  float cellR = length(cellF);
  vec4 spy = texture(u_spy_tex, (floor(muv * 32.0) + 0.5) / 32.0);
  float diagDist = abs(muv.x - muv.y);

  vec3 acc = vec3(0.0);
  // Subtle micro-etched 32x32 crystal grid lines
  float gLine = smoothstep(0.455, 0.495, max(abs(cellF.x), abs(cellF.y)));
  acc += vec3(0.03, 0.07, 0.12) * gLine * 0.35;

  // Inner RCM diagonal bandwidth ribbon tint
  float curBw = mix(bwPre, bwPost, collapse);
  float inBand = smoothstep(curBw * 0.96, curBw * 0.88, diagDist);
  acc += mix(vec3(0.06, 0.015, 0.004), vec3(0.008, 0.048, 0.042), collapse) * inBand;

  // Razor-sharp bandwidth caliper edge rails
  float bandEdge = exp(-abs(diagDist - curBw * 0.92) * 95.0);
  vec3 sheathCol = mix(vec3(1.15, 0.36, 0.10), vec3(0.22, 1.05, 0.82), collapse);
  acc += sheathCol * bandEdge * 0.95;

  // Pre-RCM scattered nonzeros (fiery amber-coral crystal jewels)
  float preW = spy.r * (0.28 + 0.72 * (1.0 - collapse));
  if (preW > 0.05) {
    float core = smoothstep(0.38, 0.08, cellR);
    float halo = exp(-cellR * cellR * 8.0) * 0.45;
    float pulse = 0.80 + 0.20 * sin(time * 2.5 + spy.a * 12.0);
    acc += vec3(1.55, 0.38, 0.10) * (core * 1.15 + halo) * preW * pulse;
  }

  // Post-RCM collapsed narrow diagonal band nonzeros (incandescent gold diagonal + emerald-cyan off-diag)
  float postW = spy.g * (0.30 + 0.70 * collapse);
  if (postW > 0.05) {
    float isDiag = smoothstep(0.025, 0.0, diagDist);
    float core = smoothstep(0.40, 0.06, cellR);
    float halo = exp(-cellR * cellR * 7.0) * 0.55;
    vec3 jCol = mix(vec3(0.16, 1.12, 0.82), vec3(1.65, 1.10, 0.38), isDiag);
    float shimmer = 0.86 + 0.14 * sin(time * 3.0 - (muv.x + muv.y) * 14.0);
    acc += jCol * (core * 1.55 + halo) * postW * shimmer;
  }

  // Fine incandescent diagonal spine axis
  float spine = exp(-diagDist * 110.0);
  acc += vec3(1.10, 0.85, 0.42) * spine * (0.25 + 0.45 * collapse);

  // Outer crystal bezel inner-glow frame
  float frame = smoothstep(0.482, 0.50, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
  acc += vec3(0.32, 0.72, 1.0) * frame * 0.65;
  return acc * weight;
}

vec3 shade_stage0(vec3 ro, vec3 rd) {
  float t = 0.0;
  float hitM = -1.0;
  float collapse = stage_extra().x;
  float bwPre = max(0.15, u_metrics.x);
  float bwPost = max(0.07, u_metrics.y);
  float time = stage_time();

  for (int i = 0; i < 84; i++) {
    vec3 p = ro + rd * t;
    vec2 h = map_stage0(p);
    if (h.x < 0.0018) { hitM = h.y; break; }
    t += h.x * 0.85;
    if (t > 16.0) break;
  }

  vec3 col = studio_backdrop(rd, 0);
  col += floor_reflection(ro, rd, -1.52, 0, hitM > 0.0 ? t : 16.0);

  // Analytical layered optical crystal planes inside slab (zero volumetric smearing, true parallax depth!)
  vec3 roL = csr_local(ro);
  vec3 rdL = rd;
  rdL.yz = rot2(-0.18) * rdL.yz;
  vec3 interior = vec3(0.0);
  interior += sample_csr_plane(roL, rdL,  0.00, collapse, bwPre, bwPost, time, 1.00);
  interior += sample_csr_plane(roL, rdL, -0.06, collapse, bwPre, bwPost, time, 0.24) * vec3(0.75, 0.92, 1.15);
  interior += sample_csr_plane(roL, rdL,  0.06, collapse, bwPre, bwPost, time, 0.16) * vec3(1.15, 0.88, 0.72);

  if (hitM > 0.0) {
    vec3 p = ro + rd * t;
    vec2 e = vec2(0.0018, 0.0);
    vec3 n = normalize(vec3(
      map_stage0(p + e.xyy).x - map_stage0(p - e.xyy).x,
      map_stage0(p + e.yxy).x - map_stage0(p - e.yxy).x,
      map_stage0(p + e.yyx).x - map_stage0(p - e.yyx).x
    ));
    vec3 kDir = stage_key_dir();
    vec3 rDir = stage_rim_dir();
    float ndl = max(dot(n, kDir), 0.0);
    float ndr = max(dot(n, rDir), 0.0);
    float spec = pow(max(dot(reflect(-kDir, n), -rd), 0.0), 72.0);
    float spec2 = pow(max(dot(reflect(-rDir, n), -rd), 0.0), 36.0);
    float ndv = clamp(dot(n, -rd), 0.0, 1.0);
    float fr = schlick_fresnel(ndv, 0.05);

    if (hitM < 1.5) {
      // Smoked-obsidian optical crystal housing: dark transparent face, blazing chromatic bevel edges
      vec3 glass = chromatic_glass(n, rd, vec3(0.22, 0.56, 0.92), stage_ior());
      vec3 envRefl = studio_backdrop(reflect(rd, n), 0) * 1.4;
      vec3 rimBevel = glass * (0.35 + 1.45 * fr) + envRefl * fr + vec3(1.0, 0.88, 0.72) * spec * 1.35 + stage_accent2() * spec2 * 0.55;
      // Dark optical substrate lets the glowing interior jewels shine with huge contrast
      vec3 substrate = vec3(0.006, 0.010, 0.018);
      col = mix(col, substrate, 0.78) + interior * (0.95 + 0.12 * stage_bloom()) + rimBevel * (0.14 + 0.82 * fr);
    } else {
      // Dark brushed titanium gimbal caliper rings with warm amber rim catchlight
      vec3 metal = vec3(0.032, 0.042, 0.058) * (0.35 + 1.1 * ndl)
                 + stage_accent() * ndr * 0.28
                 + vec3(1.0, 0.86, 0.68) * spec * 1.6
                 + stage_accent2() * fr * 0.48;
      col = metal;
    }
  } else {
    col += interior * 0.15;
  }

  return col;
}

// ============================================================================
// STAGE 1: KRYLOV ORBIT — DARK OBSIDIAN QUADRATIC VALLEY & SOLVER FILAMENTS
// ============================================================================
float valley_height(vec2 xz) {
  float aniso = clamp(u_metrics.x, 1.0, 50.0);
  float peclet = clamp(u_metrics.y, 0.0, 10.0);
  float ratio = mix(1.3, 4.4, (aniso - 1.0) / 49.0);
  float ang = 0.34 + peclet * 0.055;
  vec2 q = rot2(ang) * xz;
  float quad = 0.29 * (ratio * 0.40 * q.x * q.x + 0.58 * q.y * q.y);
  vec2 fbUv = clamp(xz / 4.2 + 0.5, 0.0, 1.0);
  float wave = (texture(u_fb_l, fbUv).r - 0.45) * 0.045 * smoothstep(0.0, 2.0, peclet);
  return -0.84 + min(1.48, quad) + wave;
}

vec2 map_stage1(vec3 p) {
  float h = valley_height(p.xz);
  float dSurf = (p.y - h) * 0.60;
  float r = length(p.xz);
  float dRim = max(r - 2.05, -p.y - 1.06);
  float dBowl = max(dSurf, dRim);
  float dUnder = -0.98 - p.y + 0.11 * r * r;
  dBowl = max(dBowl, dUnder);

  float dPearl = sd_sphere(p - vec3(0.0, -0.75, 0.0), 0.105);
  float dHalo = sd_torus(p - vec3(0.0, -0.68, 0.0), vec2(0.32, 0.011));

  vec2 res = vec2(dBowl, 1.0);
  if (dPearl < res.x) res = vec2(dPearl, 2.0);
  if (dHalo < res.x) res = vec2(dHalo, 3.0);
  return res;
}

vec3 krylov_point(int s, float u) {
  float aniso = clamp(u_metrics.x, 1.0, 50.0);
  float peclet = clamp(u_metrics.y, 0.0, 10.0);
  float rowY = (float(s) + 0.5) / 4.0;
  float resN = texture(u_krylov_tex, vec2(u, rowY)).r;
  float rad = mix(0.03, 1.82, pow(clamp(resN, 0.0, 1.0), 0.72));

  float baseAng = float(s) * 1.570796 + 0.48;
  float twist = 0.0;
  if (s == 0) {
    float zig = sin(u * 28.0) * (0.34 + 0.24 * (aniso / 50.0)) * resN;
    twist = baseAng + u * 1.35 + zig;
  } else if (s == 1) {
    twist = baseAng + u * 2.05 + sin(u * 14.0) * 0.14 * resN;
  } else if (s == 2) {
    twist = baseAng + u * 0.90;
  } else {
    twist = baseAng - u * (2.6 + peclet * 0.22);
  }
  vec2 xz = vec2(cos(twist), sin(twist)) * rad;
  float y = valley_height(xz) + 0.075 + 0.20 * resN + float(s) * 0.014;
  return vec3(xz.x, y, xz.y);
}

vec3 shade_stage1(vec3 ro, vec3 rd) {
  float t = 0.0;
  float hitM = -1.0;
  for (int i = 0; i < 92; i++) {
    vec3 p = ro + rd * t;
    vec2 h = map_stage1(p);
    if (h.x < 0.0018) { hitM = h.y; break; }
    t += h.x * 0.85;
    if (t > 16.0) break;
  }
  float tMax = hitM > 0.0 ? t : 16.0;
  vec3 col = studio_backdrop(rd, 1);
  col += floor_reflection(ro, rd, -1.48, 1, tMax);

  if (hitM > 0.0) {
    vec3 p = ro + rd * t;
    vec2 e = vec2(0.002, 0.0);
    vec3 n = normalize(vec3(
      map_stage1(p + e.xyy).x - map_stage1(p - e.xyy).x,
      map_stage1(p + e.yxy).x - map_stage1(p - e.yxy).x,
      map_stage1(p + e.yyx).x - map_stage1(p - e.yyx).x
    ));
    vec3 kDir = stage_key_dir();
    vec3 rDir = stage_rim_dir();
    float ndl = max(dot(n, kDir), 0.0);
    float ndr = max(dot(n, rDir), 0.0);
    float spec = pow(max(dot(reflect(-kDir, n), -rd), 0.0), 80.0);
    float spec2 = pow(max(dot(reflect(-rDir, n), -rd), 0.0), 36.0);
    float fr = schlick_fresnel(clamp(dot(n, -rd), 0.0, 1.0), 0.04);

    if (hitM < 1.5) {
      // TRUE POLISHED VOLCANIC BLACK OBSIDIAN QUADRATIC BOWL!
      vec3 obs = vec3(0.0032, 0.0046, 0.0078) * (0.4 + 1.1 * ndl)
               + vec3(0.006, 0.018, 0.036) * ndr * 0.7;
      obs += studio_backdrop(reflect(rd, n), 1) * fr * 0.9;
      obs += vec3(0.55, 0.85, 1.0) * spec * 0.85 + vec3(0.28, 0.62, 0.95) * spec2 * 0.25;

      // Delicate glowing topographic iso-energy contours etched into the black obsidian
      float r = length(p.xz);
      float topMask = smoothstep(0.15, 0.55, n.y) * smoothstep(2.04, 1.88, r);
      float elev = p.y + 0.84;
      float minorC = smoothstep(0.460, 0.496, abs(fract(elev * 7.5) - 0.5));
      float majorC = smoothstep(0.468, 0.498, abs(fract(elev * 1.875) - 0.5));
      // Radial polar compass spokes
      float ang = atan(p.z, p.x);
      float spokes = smoothstep(0.484, 0.498, abs(fract(ang / (PI * 0.25)) - 0.5)) * smoothstep(0.32, 0.55, r);
      obs += vec3(0.08, 0.38, 0.68) * minorC * 0.32 * topMask;
      obs += vec3(0.24, 0.88, 1.15) * majorC * 0.72 * topMask;
      obs += vec3(0.08, 0.32, 0.52) * spokes * 0.28 * topMask;

      // Subtle glowing caustic pool from the center 1e-10 singularity pearl
      float centerGlow = exp(-r * r * 2.1) * topMask;
      obs += vec3(0.04, 0.32, 0.26) * centerGlow;

      // Crisp chamfered cyan-steel rim accent on the obsidian lip
      float lip = smoothstep(1.94, 2.04, r) * smoothstep(0.05, 0.65, n.y);
      obs += vec3(0.22, 0.78, 1.15) * lip * (0.45 + 0.85 * fr);
      col = obs;
    } else if (hitM < 2.5) {
      // Incandescent emerald-white 1e-10 minimum pearl
      col = vec3(0.18, 1.15, 0.82) * (0.65 + 0.9 * fr) + vec3(1.1, 1.4, 1.2) * spec * 1.2;
    } else {
      // Hovering 1e-10 tolerance ring
      col = vec3(0.16, 0.92, 0.70) * (0.55 + 0.9 * fr) + vec3(0.9) * spec;
    }
  }

  // Analytical volumetric Krylov solver filaments (4 real WASM convergence curves!)
  float time = stage_time();
  vec3 filGlow = vec3(0.0);
  vec3 sCols[4];
  sCols[0] = vec3(1.55, 0.22, 0.14); // Unpreconditioned CG (vivid crimson-coral zigzag)
  sCols[1] = vec3(1.48, 0.82, 0.14); // Jacobi-PCG (molten amber-gold)
  sCols[2] = vec3(0.14, 1.45, 0.85); // IC(0)-PCG (neon emerald geodesic plunge)
  sCols[3] = vec3(0.22, 0.78, 1.55); // GMRES+ILU(0) (electric cryo-sapphire spiral)

  const int SEGS = 24;
  for (int s = 0; s < 4; s++) {
    vec3 prevP = krylov_point(s, 0.0);
    for (int k = 1; k <= SEGS; k++) {
      float u = float(k) / float(SEGS);
      vec3 curP = krylov_point(s, u);
      vec3 rs = ray_seg_dist(ro, rd, prevP, curP);
      if (rs.y < tMax + 0.25) {
        float occ = smoothstep(tMax + 0.10, tMax - 0.06, rs.y);
        float core = exp(-rs.x * rs.x * 2600.0);
        float halo = exp(-rs.x * 24.0) * 0.18;
        float uSeg = mix(float(k - 1) / float(SEGS), u, rs.z);
        float pulse = 0.62 + 1.35 * exp(-pow(fract(uSeg - time * (0.34 + float(s) * 0.05)) * 5.0, 2.0));
        filGlow += sCols[s] * (core * 1.45 + halo) * pulse * mix(0.25, 1.0, occ);
      }
      prevP = curP;
    }
    float tSeed;
    float dSeed = ray_sphere_dist(ro, rd, krylov_point(s, 0.0), tSeed);
    if (tSeed < tMax + 0.2) {
      filGlow += sCols[s] * (exp(-dSeed * dSeed * 560.0) * 1.5 + exp(-dSeed * 14.0) * 0.26);
    }
  }

  float tCore;
  float dCore = ray_sphere_dist(ro, rd, vec3(0.0, -0.75, 0.0), tCore);
  if (tCore < tMax + 0.30) {
    filGlow += vec3(0.18, 1.15, 0.85) * exp(-dCore * 6.5) * 0.42;
  }

  return col + filGlow * (0.88 + 0.18 * stage_bloom());
}

// ============================================================================
// STAGE 2: FIEDLER HEAT — LEVITATING 3D SPECTRAL GRAPH & AMBER BISECTION PLANE
// ============================================================================
vec2 map_stage2(vec3 p) {
  float dMin = 1e5;
  float mat = -1.0;
  for (int i = 0; i < 24; i++) {
    vec4 nd = u_spec_nodes[i];
    float rad = 0.084 + 0.022 * clamp(abs(nd.w), 0.0, 1.0);
    float d = sd_sphere(p - nd.xyz, rad);
    if (d < dMin) {
      dMin = d;
      mat = 10.0 + float(i);
    }
  }
  float dRing = sd_torus(p - vec3(0.0, -1.08, 0.0), vec2(1.48, 0.011));
  if (dRing < dMin) { dMin = dRing; mat = 2.0; }
  return vec2(dMin, mat);
}

vec3 heat_palette(float hNorm, float side) {
  // Rich sapphire-cobalt vs burnished solar-amber crystal cores driven by live Heat Kernel
  vec3 coolDark = vec3(0.04, 0.24, 0.72);
  vec3 coolHot  = vec3(0.24, 0.92, 1.35);
  vec3 warmDark = vec3(0.68, 0.24, 0.05);
  vec3 warmHot  = vec3(1.52, 0.92, 0.24);
  return (side < 0.5)
    ? mix(coolDark, coolHot, clamp(hNorm, 0.0, 1.0))
    : mix(warmDark, warmHot, clamp(hNorm, 0.0, 1.0));
}

vec3 shade_stage2(vec3 ro, vec3 rd) {
  float t = 0.0;
  float hitM = -1.0;
  for (int i = 0; i < 76; i++) {
    vec3 p = ro + rd * t;
    vec2 h = map_stage2(p);
    if (h.x < 0.002) { hitM = h.y; break; }
    t += h.x * 0.9;
    if (t > 16.0) break;
  }
  float tMax = hitM > 0.0 ? t : 16.0;
  vec3 col = studio_backdrop(rd, 2);
  col += floor_reflection(ro, rd, -1.48, 2, tMax);

  if (hitM > 0.0) {
    vec3 p = ro + rd * t;
    vec2 e = vec2(0.002, 0.0);
    vec3 n = normalize(vec3(
      map_stage2(p + e.xyy).x - map_stage2(p - e.xyy).x,
      map_stage2(p + e.yxy).x - map_stage2(p - e.yxy).x,
      map_stage2(p + e.yyx).x - map_stage2(p - e.yyx).x
    ));
    vec3 kDir = stage_key_dir();
    float ndl = max(dot(n, kDir), 0.0);
    float spec = pow(max(dot(reflect(-kDir, n), -rd), 0.0), 64.0);
    float fr = schlick_fresnel(clamp(dot(n, -rd), 0.0, 1.0), 0.05);

    if (hitM >= 9.5) {
      int idx = clamp(int(hitM - 10.0 + 0.5), 0, 23);
      vec4 nd = u_spec_nodes[idx];
      float side = step(0.0, nd.x);
      float hNorm = clamp((nd.w + 1.1) / 2.2, 0.0, 1.0);
      vec3 jewelCol = heat_palette(hNorm, side);
      // Deep refractive glass sphere with glowing inner core & crisp specular glint
      vec3 core = jewelCol * (0.22 + 0.72 * ndl);
      vec3 rim  = chromatic_glass(n, rd, jewelCol, 1.54) * (0.35 + 1.15 * fr);
      col = core + rim + vec3(1.0, 0.96, 0.88) * spec * 1.45;
    } else {
      float eRatio = clamp(stage_extra().x, 0.05, 1.0);
      float ang = atan(p.z, p.x);
      float ticks = smoothstep(0.42, 0.49, abs(fract(ang * 12.0 / PI) - 0.5));
      vec3 rCol = mix(vec3(0.14, 0.62, 1.05), vec3(1.35, 0.72, 0.16), eRatio);
      col = rCol * (0.28 + 0.9 * fr + 0.45 * ticks) + vec3(1.0) * spec;
    }
  }

  float time = stage_time();
  float specT = u_metrics.z;
  vec3 edgeGlow = vec3(0.0);
  for (int i = 0; i < 48; i++) {
    vec4 ed = u_spec_edges[i];
    if (ed.w < 0.5) break;
    int a = clamp(int(ed.x + 0.5), 0, 23);
    int b = clamp(int(ed.y + 0.5), 0, 23);
    float isCut = ed.z;
    vec3 pa = u_spec_nodes[a].xyz;
    vec3 pb = u_spec_nodes[b].xyz;
    vec3 rs = ray_seg_dist(ro, rd, pa, pb);
    if (rs.y < tMax + 0.15) {
      float occ = smoothstep(tMax + 0.08, tMax - 0.06, rs.y);
      if (isCut > 0.5) {
        // Vivid molten-amber Fiedler cut filaments with heat transfer pulses
        float core = exp(-rs.x * rs.x * 2600.0);
        float halo = exp(-rs.x * 24.0) * 0.22;
        float flow = 0.65 + 1.10 * exp(-pow(fract(rs.z - time * 0.55 - specT * 0.12) * 4.5, 2.0));
        edgeGlow += vec3(1.55, 0.62, 0.12) * (core * 1.35 + halo) * flow * mix(0.25, 1.0, occ);
      } else {
        // Sleek crystalline intra-community optical threads
        float core = exp(-rs.x * rs.x * 5200.0);
        float halo = exp(-rs.x * 46.0) * 0.055;
        vec3 bCol = (pa.x < 0.0) ? vec3(0.18, 0.62, 1.25) : vec3(1.25, 0.68, 0.20);
        edgeGlow += bCol * (core * 0.68 + halo) * mix(0.2, 0.9, occ);
      }
    }
  }

  // Subtle volumetric node halos (crisp, never muddy)
  for (int i = 0; i < 24; i++) {
    vec4 nd = u_spec_nodes[i];
    float tN;
    float dN = ray_sphere_dist(ro, rd, nd.xyz, tN);
    if (tN < tMax + 0.25) {
      float side = step(0.0, nd.x);
      float hNorm = clamp((nd.w + 1.1) / 2.2, 0.0, 1.0);
      vec3 cN = heat_palette(hNorm, side);
      edgeGlow += cN * exp(-dN * 13.0) * (0.09 + 0.11 * hNorm);
    }
  }

  // Analytical Glowing Amber Fiedler Bisection Plane (x = 0) with Chebyshev Heat-Kernel Ripples
  if (abs(rd.x) > 0.0005) {
    float tp = -ro.x / rd.x;
    if (tp > 0.0 && tp < tMax) {
      vec3 hp = ro + rd * tp;
      float r = length(hp.yz - vec2(0.04, 0.0));
      float discR = 1.46;
      if (r < discR + 0.14) {
        float mask = smoothstep(discR + 0.03, discR - 0.03, r);
        float rim  = exp(-abs(r - discR) * 48.0);
        float lam2 = max(0.05, u_metrics.x);
        float wave = 0.5 + 0.5 * sin(r * (15.0 + lam2 * 8.0) - time * 2.2 - specT * 1.4);
        float ripple = pow(wave, 3.5) * exp(-r * 0.85);
        float radialGrid = smoothstep(0.478, 0.498, abs(fract(r * 4.0) - 0.5)) * 0.35;
        float ndv = abs(rd.x);
        float fres = schlick_fresnel(ndv, 0.08);

        vec3 amberGlass = mix(vec3(1.15, 0.46, 0.08), vec3(1.60, 0.96, 0.28), ripple);
        float alpha = mask * (0.06 + 0.22 * fres + 0.22 * ripple + radialGrid * 0.14);
        col = mix(col, col + amberGlass * (0.42 + 0.95 * ripple + 0.50 * fres), clamp(alpha, 0.0, 0.68));
        col += vec3(1.65, 0.82, 0.20) * rim * 1.25;
        // Cheeger bound emerald-cyan telemetry ring inscribed on the Fiedler disc
        float cheegArc = exp(-abs(r - (0.50 + clamp(u_metrics.y, 0.0, 0.8) * 0.75)) * 68.0) * mask;
        col += vec3(0.28, 1.15, 0.92) * cheegArc * 0.85;
      }
    }
  }

  return col + edgeGlow * (0.85 + 0.16 * stage_bloom());
}

// ============================================================================
// STAGE 3: MULTIGRID PDE — 5-TIER GLASS PYRAMID OVER 3D POISSON WAVE MEMBRANE
// ============================================================================
float pde_membrane_h(vec2 xz) {
  vec2 uv = clamp(xz / 3.4 + 0.5, 0.0, 1.0);
  vec2 texel = vec2(1.0 / 48.0, 1.0 / 32.0);
  vec3 c0 = texture(u_fb_l, uv).rgb;
  vec3 c1 = texture(u_fb_l, uv + vec2(texel.x, 0.0)).rgb;
  vec3 c2 = texture(u_fb_l, uv - vec2(texel.x, 0.0)).rgb;
  vec3 c3 = texture(u_fb_l, uv + vec2(0.0, texel.y)).rgb;
  vec3 c4 = texture(u_fb_l, uv - vec2(0.0, texel.y)).rgb;
  vec3 avg = (c0 * 2.0 + c1 + c2 + c3 + c4) / 6.0;
  float lum = dot(avg, vec3(0.32, 0.52, 0.16)) - 0.38;

  float pdeKind = u_metrics.y;
  float t = stage_time();
  float env = smoothstep(1.74, 1.02, max(abs(xz.x), abs(xz.y)));
  float harmonic = (pdeKind < 0.5)
    ? (sin(xz.x * 2.15 + 0.3) * cos(xz.y * 2.15 - 0.2) * 0.24 + 0.14 * cos(length(xz) * 2.4 - t * 1.1))
    : (pdeKind < 1.5)
      ? sin(length(xz) * 4.8 - t * 1.8) * 0.22
      : sin(xz.x * 3.8) * cos(xz.y * 1.25) * 0.24;
  float shimmer = 0.03 * sin(xz.x * 5.2 + t * 1.8) * cos(xz.y * 5.2 - t * 1.4);
  return -0.84 + (lum * 0.52 + harmonic + shimmer) * env;
}

vec2 map_stage3(vec3 p) {
  // 1) Lower 3D Poisson / Helmholtz / Anisotropic potential wave membrane
  float mh = pde_membrane_h(p.xz);
  float dMem = max(abs(p.y - mh) - 0.028, max(abs(p.x) - 1.66, abs(p.z) - 1.66)) * 0.58;
  vec2 res = vec2(dMem, 1.0);

  // 2) Floating 5-tier geometric multigrid glass pyramid (levels 33, 17, 9, 5, 3)
  float t = stage_time();
  float bob = 0.028 * sin(t * 1.1);
  for (int lv = 0; lv < 5; lv++) {
    float flv = float(lv);
    float yPos = -0.14 + flv * 0.30 + bob * (1.0 + flv * 0.14);
    float halfW = mix(1.16, 0.26, flv / 4.0);
    vec3 q = p - vec3(0.0, yPos, 0.0);
    float dWafer = sd_box(q, vec3(halfW, 0.022, halfW)) - 0.010;
    if (dWafer < res.x) {
      res = vec2(dWafer, 2.0 + flv);
    }
  }

  // 3) Coarse-grid apex crystal (3x3 exact solve jewel)
  float dApex = sd_sphere(p - vec3(0.0, 1.28 + bob * 1.55, 0.0), 0.088);
  if (dApex < res.x) res = vec2(dApex, 8.0);
  return res;
}

vec3 shade_stage3(vec3 ro, vec3 rd) {
  float t = 0.0;
  float hitM = -1.0;
  float time = stage_time();
  float vPhase = fract(time * 0.36);
  float activeLvl = abs(vPhase * 2.0 - 1.0) * 4.0;

  vec3 accGlass = vec3(0.0);
  float glassOcc = 0.0;

  for (int i = 0; i < 96; i++) {
    vec3 p = ro + rd * t;
    vec2 h = map_stage3(p);
    if (h.x < 0.0018) {
      if (h.y >= 1.5 && h.y < 7.5 && glassOcc < 0.78) {
        // Crystal-clear dark optical glass wafer with crisp etched multigrid mesh & glowing beveled rim!
        float lv = floor(h.y - 2.0 + 0.5);
        float halfW = mix(1.16, 0.26, lv / 4.0);
        vec2 e = vec2(0.002, 0.0);
        vec3 n = normalize(vec3(
          map_stage3(p + e.xyy).x - map_stage3(p - e.xyy).x,
          map_stage3(p + e.yxy).x - map_stage3(p - e.yxy).x,
          map_stage3(p + e.yyx).x - map_stage3(p - e.yyx).x
        ));
        float ndv = clamp(dot(n, -rd), 0.0, 1.0);
        float fr = schlick_fresnel(ndv, 0.06);
        float spec = pow(max(dot(reflect(-stage_key_dir(), n), -rd), 0.0), 72.0);

        float cells = exp2(5.0 - lv);
        vec2 guv = (p.xz / (halfW * 2.0) + 0.5) * cells;
        vec2 gf = abs(fract(guv) - 0.5);
        float gridLine = smoothstep(0.445, 0.495, max(gf.x, gf.y)) * smoothstep(0.4, 0.9, abs(n.y));
        float border = smoothstep(halfW - 0.042, halfW - 0.006, max(abs(p.x), abs(p.z)));
        float sideEdge = 1.0 - smoothstep(0.25, 0.75, abs(n.y));

        float vWave = exp(-pow(lv - activeLvl, 2.0) * 1.5);
        vec3 tierCol = mix(vec3(0.14, 0.95, 0.84), vec3(1.42, 0.76, 0.18), lv / 4.0);

        // Dark translucent interior so all 5 tiers read clearly without blowing out to white!
        vec3 waferBody = vec3(0.008, 0.022, 0.036) + tierCol * (0.04 + 0.18 * fr);
        vec3 waferEmit = tierCol * (gridLine * (0.28 + 0.62 * vWave) + max(border, sideEdge) * (0.58 + 0.85 * vWave))
                       + vec3(0.85, 0.98, 1.0) * spec * 0.95;

        float a = clamp(0.14 + fr * 0.24 + gridLine * 0.20 + max(border, sideEdge) * 0.42, 0.0, 0.65);
        accGlass += (1.0 - glassOcc) * (waferBody * a + waferEmit * (0.45 + 0.55 * a));
        glassOcc += (1.0 - glassOcc) * a * 0.34;
        t += 0.062;
        continue;
      }
      hitM = h.y;
      break;
    }
    t += h.x * 0.84;
    if (t > 16.5) break;
  }

  float tMax = hitM > 0.0 ? t : 16.5;
  vec3 col = studio_backdrop(rd, 3);
  col += floor_reflection(ro, rd, -1.54, 3, tMax);

  if (hitM > 0.0) {
    vec3 p = ro + rd * t;
    vec2 e = vec2(0.003, 0.0);
    vec3 n = normalize(vec3(
      map_stage3(p + e.xyy).x - map_stage3(p - e.xyy).x,
      map_stage3(p + e.yxy).x - map_stage3(p - e.yxy).x,
      map_stage3(p + e.yyx).x - map_stage3(p - e.yyx).x
    ));
    vec3 kDir = stage_key_dir();
    vec3 rDir = stage_rim_dir();
    float ndl = max(dot(n, kDir), 0.0);
    float ndr = max(dot(n, rDir), 0.0);
    float spec = pow(max(dot(reflect(-kDir, n), -rd), 0.0), 68.0);
    float fr = schlick_fresnel(clamp(dot(n, -rd), 0.0, 1.0), 0.05);

    if (hitM < 1.5) {
      // Shimmering Abyssal 3D Poisson / Helmholtz Potential Wave Membrane!
      vec2 uv = clamp(p.xz / 3.4 + 0.5, 0.0, 1.0);
      vec3 solCol = texture(u_fb_l, uv).rgb;
      vec3 resCol = texture(u_fb_r, uv).rgb;
      float hVal = clamp((p.y + 0.84) * 3.1, -1.0, 1.0);

      vec3 trough = vec3(0.004, 0.015, 0.044);
      vec3 mid    = vec3(0.016, 0.16, 0.25);
      vec3 crest  = vec3(0.10, 0.62, 0.54);
      vec3 memCol = mix(trough, mid, smoothstep(-0.7, 0.15, hVal));
      memCol = mix(memCol, crest, smoothstep(0.15, 0.95, hVal));
      memCol = mix(memCol, solCol * 0.24 + vec3(0.01, 0.07, 0.10), 0.30);

      // Luminous potential contour isolines & fine 33x33 grid mesh
      float iso = smoothstep(0.455, 0.496, abs(fract((p.y + 0.84) * 10.0) - 0.5));
      vec2 mGrid = abs(fract(uv * 32.0) - 0.5);
      float fineG = smoothstep(0.455, 0.495, max(mGrid.x, mGrid.y));
      float rimB  = smoothstep(1.56, 1.66, max(abs(p.x), abs(p.z)));

      vec3 surf = memCol * (0.34 + 1.15 * ndl) + vec3(0.04, 0.18, 0.34) * ndr * 0.65;
      surf += studio_backdrop(reflect(rd, n), 3) * fr * 1.4;
      surf += vec3(0.65, 1.0, 0.94) * spec * 1.15;
      surf += vec3(0.24, 1.15, 0.92) * iso * 0.65;
      surf += vec3(0.08, 0.32, 0.42) * fineG * 0.24;
      surf += vec3(0.95, 0.48, 0.12) * dot(resCol, vec3(0.33)) * 0.08;
      surf += vec3(0.22, 1.05, 0.88) * rimB * 0.85;
      col = surf;
    } else {
      // Apex 3x3 coarse-solve radiant gold jewel
      col = vec3(1.52, 0.88, 0.24) * (0.55 + 0.95 * fr) + vec3(1.4, 1.25, 0.9) * spec * 1.2;
    }
  }

  col = col * (1.0 - glassOcc * 0.45) + accGlass;

  // Sleek volumetric V-cycle restriction (amber) / prolongation (cyan) corner transfer beams
  vec3 beamGlow = vec3(0.0);
  float bob = 0.028 * sin(time * 1.1);
  vec3 apex = vec3(0.0, 1.28 + bob * 1.55, 0.0);
  for (int c = 0; c < 4; c++) {
    vec2 sgn = vec2((c & 1) == 0 ? -1.0 : 1.0, (c & 2) == 0 ? -1.0 : 1.0);
    vec3 baseCorner = vec3(sgn.x * 1.16, -0.14 + bob, sgn.y * 1.16);
    vec3 memCorner  = vec3(sgn.x * 1.44, -0.82, sgn.y * 1.44);
    vec3 rs1 = ray_seg_dist(ro, rd, baseCorner, apex);
    vec3 rs2 = ray_seg_dist(ro, rd, memCorner, baseCorner);

    float pulseUp = exp(-pow(fract(rs1.z - time * 0.55) * 5.0, 2.0));
    float pulseDn = exp(-pow(fract(1.0 - rs1.z - time * 0.55) * 5.0, 2.0));
    vec3 bCol = mix(vec3(0.16, 1.05, 0.86), vec3(1.45, 0.78, 0.18), pulseUp / max(0.01, pulseUp + pulseDn));
    beamGlow += bCol * (exp(-rs1.x * rs1.x * 3600.0) * (0.38 + 0.95 * (pulseUp + pulseDn)) + exp(-rs1.x * 32.0) * 0.055);
    beamGlow += vec3(0.18, 0.88, 0.78) * (exp(-rs2.x * rs2.x * 3800.0) * 0.36 + exp(-rs2.x * 34.0) * 0.045);
  }

  // Subtle central prolongation optical axis
  vec3 rsAxis = ray_seg_dist(ro, rd, vec3(0.0, -0.76, 0.0), apex);
  float spineP = 0.5 + 0.5 * sin(rsAxis.z * 14.0 - time * 3.2);
  beamGlow += mix(vec3(0.16, 0.95, 0.82), vec3(1.38, 0.80, 0.24), rsAxis.z) * (exp(-rsAxis.x * rsAxis.x * 2600.0) * (0.35 + 0.50 * spineP) + exp(-rsAxis.x * 22.0) * 0.075);

  return col + beamGlow * (0.85 + 0.16 * stage_bloom());
}

void main() {
  vec3 ro = stage_eye();
  vec3 rd = stage_ray_dir(v_uv);
  int st = int(stage_idx() + 0.5);

  vec3 hdr;
  if (st == 0)      hdr = shade_stage0(ro, rd);
  else if (st == 1) hdr = shade_stage1(ro, rd);
  else if (st == 2) hdr = shade_stage2(ro, rd);
  else              hdr = shade_stage3(ro, rd);

  fragColor = vec4(optical_finish(hdr, v_uv, stage_time()), 1.0);
}
`;

// ============================================================================
// Runtime State & DOM Handles
// ============================================================================
const canvas = document.getElementById("stage");
const modeButtons = Array.from(document.querySelectorAll(".mode-btn"));
const btnVariant = document.getElementById("btn-variant");
const btnSculpt = document.getElementById("btn-sculpt");
const btnAudio = document.getElementById("btn-audio");
const btnRun = document.getElementById("btn-run");
const btnReset = document.getElementById("btn-reset");
const hudBottom = document.getElementById("hud-bottom");
const hudHint = document.getElementById("hud-hint");
const errBanner = document.getElementById("err-banner");

const setText = (id, t) => {
  const el = document.getElementById(id);
  if (el) el.textContent = t;
};

const cam = new SpringOrbitCamera(STAGE_CAM[0]);
const audio = new TactileAudioEngine();
const stageUniformBuf = new Float32Array(48);

let wasm = null;
let memory = null;
let basePtr = 0;
let snapPtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let renderer = null;

const state = {
  mode: 0,
  sculptMode: false,
  sculptU: 0.72,
  sculptV: 0.5,
  userSculptedCsr: false,
  reducedMotion: false,
  timeS: 0,
  dragging: false,
  lastInteractMs: 0,
};

const gU32 = () => new Uint32Array(memory.buffer, basePtr, 64);
const gF32 = () => new Float32Array(memory.buffer, basePtr, 64);
const hex32 = (v) => "0x" + (v >>> 0).toString(16).padStart(8, "0");
const readUtf8 = (ptr, len) => (len ? new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, ptr, len)) : "");
const readSnap = () => (memory ? readUtf8(snapPtr, gU32()[G.SNAP_LEN]) || "{}" : "{}");

function buildState() {
  if (!wasm || !memory) {
    return {
      loading: true,
      mode: MODES[state.mode],
      stage: state.mode,
      renderer: renderer ? renderer.kind : "booting",
    };
  }
  const snap = JSON.parse(readSnap());
  const u = gU32();
  const f = gF32();
  return {
    ...snap,
    stage: u[G.MODE],
    renderer: renderer ? renderer.kind : "none",
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    telemetry: {
      csr_bw_pre: u[G.CSR_BW_PRE],
      csr_bw_post: u[G.CSR_BW_POST],
      csr_bw_drop: Number(f[G.CSR_BW_DROP].toFixed(2)),
      csr_ic0_err: Number(f[G.CSR_IC0_ERR].toFixed(4)),
      csr_ilu0_res: Number(f[G.CSR_ILU0_RES].toFixed(4)),
      kry_it_cg: u[G.KRY_IT_CG],
      kry_it_jpcg: u[G.KRY_IT_JPCG],
      kry_it_icpcg: u[G.KRY_IT_ICPCG],
      kry_it_gmres: u[G.KRY_IT_GMRES],
      kry_res_icpcg: Number(f[G.KRY_RES_ICPCG].toFixed(2)),
      kry_res_gmres: Number(f[G.KRY_RES_GMRES].toFixed(2)),
      spec_lam2: Number(f[G.SPEC_LAM2].toFixed(4)),
      spec_cond: Number(f[G.SPEC_COND].toFixed(4)),
      spec_cheeg_lo: Number(f[G.SPEC_CHEEG_LO].toFixed(4)),
      spec_cheeg_hi: Number(f[G.SPEC_CHEEG_HI].toFixed(4)),
      spec_mono_ok: u[G.SPEC_MONO_OK],
      mg_rho: Number(f[G.MG_RHO].toFixed(4)),
      mg_gain: Number(f[G.MG_GAIN].toFixed(1)),
      mg_order: Number(f[G.MG_ORDER].toFixed(3)),
      slab_kib: u[G.SLAB_KIB],
    },
  };
}

// ============================================================================
// WebGL2 Renderer (lib-first via createOpticalQuadProgram)
// ============================================================================
function createTex(gl, filter) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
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

  const prog = createOpticalQuadProgram(gl, FRAGMENT_BODY);
  const loc = {
    spy: prog.uniform("u_spy_tex"),
    fbL: prog.uniform("u_fb_l"),
    fbR: prog.uniform("u_fb_r"),
    kry: prog.uniform("u_krylov_tex"),
    metrics: prog.uniform("u_metrics"),
    specNodes: prog.uniform("u_spec_nodes[0]"),
    specEdges: prog.uniform("u_spec_edges[0]"),
    mgHist: prog.uniform("u_mg_hist[0]"),
  };

  const spyTex = createTex(gl, gl.NEAREST);
  const fbLTex = createTex(gl, gl.LINEAR);
  const fbRTex = createTex(gl, gl.LINEAR);
  const kryTex = createTex(gl, gl.LINEAR);

  const spyBytes = new Uint8Array(32 * 32 * 4);
  const kryBytes = new Uint8Array(48 * 4 * 4);
  const specNodesBuf = new Float32Array(24 * 4);
  const specEdgesBuf = new Float32Array(48 * 4);
  const mgHistBuf = new Float32Array(24);

  // Initialize textures to clean zeros
  gl.bindTexture(gl.TEXTURE_2D, spyTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 32, 32, 0, gl.RGBA, gl.UNSIGNED_BYTE, spyBytes);
  gl.bindTexture(gl.TEXTURE_2D, kryTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 48, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, kryBytes);
  const blankFb = new Uint8Array(IMG_W * IMG_H * 4);
  gl.bindTexture(gl.TEXTURE_2D, fbLTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, IMG_W, IMG_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, blankFb);
  gl.bindTexture(gl.TEXTURE_2D, fbRTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, IMG_W, IMG_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, blankFb);

  function syncWasmTextures() {
    if (!memory) return;
    const u = gU32();
    const f = gF32();

    // 1. Upload 32x32 CSR pre/post spy texture
    const pre = new Uint32Array(memory.buffer, basePtr + OFF.CSR_SPY_PRE, 32);
    const post = new Uint32Array(memory.buffer, basePtr + OFF.CSR_SPY_POST, 32);
    const perm = new Uint32Array(memory.buffer, basePtr + OFF.CSR_PERM, 32);
    for (let r = 0; r < 32; r++) {
      const mPre = pre[r] >>> 0;
      const mPost = post[r] >>> 0;
      const pPhase = ((perm[r] || r) * 8) & 255;
      for (let c = 0; c < 32; c++) {
        const idx = (r * 32 + c) * 4;
        spyBytes[idx] = ((mPre >>> c) & 1) ? 255 : 0;
        spyBytes[idx + 1] = ((mPost >>> c) & 1) ? 255 : 0;
        spyBytes[idx + 2] = Math.min(255, Math.abs(r - c) * 8);
        spyBytes[idx + 3] = pPhase;
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, spyTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 32, 32, gl.RGBA, gl.UNSIGNED_BYTE, spyBytes);

    // 2. Upload 48x32 WASM framebuffers FB_L & FB_R
    const fbL = new Uint8Array(memory.buffer, basePtr + OFF.FB_L, IMG_W * IMG_H * 4);
    const fbR = new Uint8Array(memory.buffer, basePtr + OFF.FB_R, IMG_W * IMG_H * 4);
    gl.bindTexture(gl.TEXTURE_2D, fbLTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, IMG_W, IMG_H, gl.RGBA, gl.UNSIGNED_BYTE, fbL);
    gl.bindTexture(gl.TEXTURE_2D, fbRTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, IMG_W, IMG_H, gl.RGBA, gl.UNSIGNED_BYTE, fbR);

    // 3. Upload 48x4 Krylov convergence texture (normalize log10 residual [-12..0] -> [0..255])
    const curves = new Float32Array(memory.buffer, basePtr + OFF.KRY_CURVES, 192);
    for (let s = 0; s < 4; s++) {
      for (let k = 0; k < 48; k++) {
        const lv = curves[s * 48 + k];
        const norm = Math.max(0, Math.min(1, (lv + 12.0) / 12.0));
        const byte = Math.round(norm * 255);
        const o = (s * 48 + k) * 4;
        kryBytes[o] = byte;
        kryBytes[o + 1] = byte;
        kryBytes[o + 2] = byte;
        kryBytes[o + 3] = 255;
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, kryTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 48, 4, gl.RGBA, gl.UNSIGNED_BYTE, kryBytes);

    // 4. Pack 24 3D Spectral Graph nodes from live Fiedler v2 & Heat Kernel u(t)
    const fied = new Float32Array(memory.buffer, basePtr + OFF.SPEC_FIEDLER, 24);
    const heat = new Float32Array(memory.buffer, basePtr + OFF.SPEC_HEAT, 24);
    const tOrbit = state.timeS * 0.22;
    for (let k = 0; k < 24; k++) {
      const fv = fied[k];
      const side = fv >= 0 ? 1.0 : -1.0;
      const localIdx = k % 12;
      const phi = (localIdx / 12) * Math.PI * 2 + (side > 0 ? 0.25 : -0.25) + tOrbit * 0.35 * side;
      const layer = (localIdx % 3) - 1.0;
      const x = side * (0.62 + Math.min(0.85, Math.abs(fv) * 2.4) + 0.26 * Math.cos(phi));
      const y = 0.08 + layer * 0.44 + 0.32 * Math.sin(phi * 1.5);
      const z = 0.72 * Math.sin(phi) + 0.22 * Math.cos(phi * 2.0);
      specNodesBuf[k * 4] = x;
      specNodesBuf[k * 4 + 1] = y;
      specNodesBuf[k * 4 + 2] = z;
      specNodesBuf[k * 4 + 3] = heat[k];
    }

    // 5. Pack up to 48 graph edges (prioritizing ALL Fiedler cut edges first!)
    const nedge = Math.min(96, new Uint32Array(memory.buffer, basePtr + OFF.SPEC_NEDGE, 1)[0]);
    const rawEdges = new Uint32Array(memory.buffer, basePtr + OFF.SPEC_EDGES, nedge);
    specEdgesBuf.fill(0);
    let outIdx = 0;
    for (let pass = 0; pass < 2 && outIdx < 48; pass++) {
      for (let e = 0; e < nedge && outIdx < 48; e++) {
        const pk = rawEdges[e];
        const cut = pk & 1;
        if ((pass === 0 && cut === 1) || (pass === 1 && cut === 0)) {
          specEdgesBuf[outIdx * 4] = (pk >>> 16) & 255;
          specEdgesBuf[outIdx * 4 + 1] = (pk >>> 8) & 255;
          specEdgesBuf[outIdx * 4 + 2] = cut;
          specEdgesBuf[outIdx * 4 + 3] = 1.0;
          outIdx++;
        }
      }
    }

    // 6. Multigrid history
    const hist = new Float32Array(memory.buffer, basePtr + OFF.MG_HIST, 24);
    mgHistBuf.set(hist);

    // Stage-specific metrics vec4
    const mode = u[G.MODE];
    gl.useProgram(prog.program);
    if (mode === 0) {
      gl.uniform4f(loc.metrics, u[G.CSR_BW_PRE] / 32.0, u[G.CSR_BW_POST] / 32.0, f[G.CSR_BW_DROP], f[G.CSR_SCRAMBLE]);
    } else if (mode === 1) {
      gl.uniform4f(loc.metrics, f[G.KRY_ANISO], f[G.KRY_PECLET], u[G.KRY_IT_ICPCG] / 48.0, u[G.KRY_IT_GMRES] / 48.0);
    } else if (mode === 2) {
      gl.uniform4f(loc.metrics, f[G.SPEC_LAM2], f[G.SPEC_COND], f[G.SPEC_TIME], f[G.SPEC_COUPLING]);
    } else {
      gl.uniform4f(loc.metrics, f[G.MG_RHO], u[G.MG_PDE], u[G.MG_CYCLES], f[G.MG_ORDER]);
    }
    gl.uniform4fv(loc.specNodes, specNodesBuf);
    gl.uniform4fv(loc.specEdges, specEdgesBuf);
    gl.uniform4fv(loc.mgHist, mgHistBuf);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.round(cvs.clientWidth * dpr));
    const h = Math.max(1, Math.round(cvs.clientHeight * dpr));
    if (cvs.width !== w || cvs.height !== h) {
      cvs.width = w;
      cvs.height = h;
    }
    gl.viewport(0, 0, w, h);
    return [w, h];
  }

  return {
    kind: "webgl2",
    render(basis) {
      const [w, h] = resize();
      syncWasmTextures();

      const u = memory ? gU32() : null;
      const f = memory ? gF32() : null;
      const mode = u ? u[G.MODE] : state.mode;
      const preset = STAGE_CAM[mode].preset;

      // Extra telemetry vec4 passed into OPTICAL_GLSL_PRELUDE's stage_extra()
      let extra = [0.75, 0, 0, 0];
      if (u && f) {
        if (mode === 0) {
          const autoCollapse = state.userSculptedCsr
            ? state.sculptU
            : 0.55 + 0.45 * Math.sin(state.timeS * 0.55 + 0.65);
          extra = [autoCollapse, u[G.CSR_NNZ] / 256.0, f[G.CSR_IC0_ERR], f[G.CSR_ILU0_RES]];
        } else if (mode === 1) {
          extra = [f[G.KRY_SPEEDUP], f[G.KRY_RES_ICPCG], f[G.KRY_RES_GMRES], u[G.KRY_IT_CG] / 48.0];
        } else if (mode === 2) {
          const eRatio = f[G.SPEC_E0] > 1e-6 ? f[G.SPEC_ET] / f[G.SPEC_E0] : 1.0;
          extra = [eRatio, f[G.SPEC_CHEEG_LO], f[G.SPEC_CHEEG_HI], f[G.SPEC_CUT_W]];
        } else {
          extra = [f[G.MG_GAIN], f[G.MG_RES_MG], f[G.MG_ERR_H], u[G.MG_LEVELS]];
        }
      }

      packStageUniforms(stageUniformBuf, basis, cam, preset, {
        width: w,
        height: h,
        timeS: state.timeS,
        stageIdx: mode,
        sculptU: state.sculptU,
        sculptV: state.sculptV,
        extra,
      });

      gl.useProgram(prog.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, spyTex); gl.uniform1i(loc.spy, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fbLTex); gl.uniform1i(loc.fbL, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, fbRTex); gl.uniform1i(loc.fbR, 2);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, kryTex); gl.uniform1i(loc.kry, 3);
      prog.draw(stageUniformBuf);
    },
  };
}

// ============================================================================
// Clean Canvas2D Fallback (if WebGL2 unavailable)
// ============================================================================
function initFallback2D(cvs) {
  const ctx = cvs.getContext("2d");
  return {
    kind: "canvas2d",
    render(basis) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(cvs.clientWidth * dpr));
      const h = Math.max(1, Math.round(cvs.clientHeight * dpr));
      if (cvs.width !== w || cvs.height !== h) { cvs.width = w; cvs.height = h; }
      ctx.fillStyle = "#06080c";
      ctx.fillRect(0, 0, w, h);
      if (!memory) return;
      const u = gU32();
      const mode = u[G.MODE];
      const proj = (x, y, z) => {
        const dx = x - basis.eye[0], dy = y - basis.eye[1], dz = z - basis.eye[2];
        const cx = dx * basis.right[0] + dy * basis.right[1] + dz * basis.right[2];
        const cy = dx * basis.up[0] + dy * basis.up[1] + dz * basis.up[2];
        const cz = dx * basis.fwd[0] + dy * basis.fwd[1] + dz * basis.fwd[2];
        const s = (h * 0.65) / Math.max(0.4, cz);
        return [w * 0.5 + cx * s, h * 0.5 - cy * s];
      };
      if (mode === 0) {
        const post = new Uint32Array(memory.buffer, basePtr + OFF.CSR_SPY_POST, 32);
        const sz = Math.min(w, h) * 0.55;
        const ox = (w - sz) * 0.5, oy = (h - sz) * 0.5;
        const c = sz / 32;
        ctx.strokeStyle = "rgba(77,226,255,0.28)";
        ctx.strokeRect(ox, oy, sz, sz);
        for (let r = 0; r < 32; r++) {
          const m = post[r] >>> 0;
          for (let col = 0; col < 32; col++) {
            if ((m >>> col) & 1) {
              ctx.fillStyle = r === col ? "#ffbe55" : "#44e5a0";
              ctx.fillRect(ox + col * c, oy + r * c, Math.max(2, c - 1), Math.max(2, c - 1));
            }
          }
        }
      } else if (mode === 1) {
        const curves = new Float32Array(memory.buffer, basePtr + OFF.KRY_CURVES, 192);
        const cols = ["#ff5a47", "#ffbe55", "#44e5a0", "#4de2ff"];
        for (let s = 0; s < 4; s++) {
          ctx.strokeStyle = cols[s];
          ctx.lineWidth = 2 * dpr;
          ctx.beginPath();
          for (let k = 0; k < 48; k++) {
            const rn = Math.max(0, Math.min(1, (curves[s * 48 + k] + 12) / 12));
            const a = s * 1.57 + (k / 47) * 2.2;
            const [px, py] = proj(Math.cos(a) * rn * 1.8, -0.5 + rn * 0.9, Math.sin(a) * rn * 1.8);
            if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      } else if (mode === 2) {
        const fied = new Float32Array(memory.buffer, basePtr + OFF.SPEC_FIEDLER, 24);
        for (let k = 0; k < 24; k++) {
          const side = fied[k] >= 0 ? 1 : -1;
          const a = (k % 12) * Math.PI * 2 / 12;
          const [px, py] = proj(side * (0.9 + 0.3 * Math.cos(a)), 0.5 * Math.sin(a), 0.7 * Math.cos(a));
          ctx.fillStyle = side > 0 ? "#ffbe55" : "#4de2ff";
          ctx.beginPath(); ctx.arc(px, py, 6 * dpr, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        for (let lv = 0; lv < 5; lv++) {
          const hw = 1.2 - lv * 0.22;
          const y = -0.3 + lv * 0.3;
          const pts = [[-hw, y, -hw], [hw, y, -hw], [hw, y, hw], [-hw, y, hw]].map((q) => proj(q[0], q[1], q[2]));
          ctx.strokeStyle = lv === 4 ? "#ffbe55" : "#44e5a0";
          ctx.lineWidth = 1.6 * dpr;
          ctx.beginPath();
          pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
          ctx.closePath();
          ctx.stroke();
        }
      }
    },
  };
}

// ============================================================================
// HUD Synchronization & Controls
// ============================================================================
function syncHud() {
  const u = memory ? gU32() : null;
  const f = memory ? gF32() : null;
  const mode = u ? u[G.MODE] : state.mode;
  state.mode = mode;

  document.body.dataset.stage = String(mode);
  for (const btn of modeButtons) {
    const active = Number(btn.dataset.mode) === mode;
    btn.setAttribute("aria-current", String(active));
    btn.classList.toggle("is-active", active);
    btn.classList.toggle("active", active);
  }
  if (hudHint) hudHint.textContent = STAGE_CAM[mode].hint;

  if (!u || !f) return;

  const running = Boolean(u[G.RUN]);
  btnRun.textContent = running ? "PAUSE" : "PLAY";
  btnRun.setAttribute("aria-pressed", String(!running));
  btnRun.classList.toggle("is-on", !running);

  if (mode === 0) {
    btnVariant.textContent = `MESH: ${MESH_SHORT[u[G.CSR_MESH]]}`;
    setText("m0-k", "RCM BANDWIDTH");
    setText("m0-v", `${u[G.CSR_BW_PRE]}→${u[G.CSR_BW_POST]} (${f[G.CSR_BW_DROP].toFixed(2)}×)`);
    setText("m1-k", "IC(0) / ILU(0)");
    setText("m1-v", `${f[G.CSR_IC0_ERR].toFixed(3)} · ${f[G.CSR_ILU0_RES].toFixed(3)}`);
  } else if (mode === 1) {
    btnVariant.textContent = `α=${f[G.KRY_ANISO].toFixed(0)} · Pe=${f[G.KRY_PECLET].toFixed(1)}`;
    setText("m0-k", "IC(0)-PCG");
    setText("m0-v", `${u[G.KRY_IT_ICPCG]}it (1e${f[G.KRY_RES_ICPCG].toFixed(0)})`);
    setText("m1-k", "GMRES+ILU(0)");
    setText("m1-v", `${u[G.KRY_IT_GMRES]}it · ${f[G.KRY_SPEEDUP].toFixed(1)}×`);
  } else if (mode === 2) {
    btnVariant.textContent = `t=${f[G.SPEC_TIME].toFixed(1)} · c=${f[G.SPEC_COUPLING].toFixed(2)}`;
    setText("m0-k", "FIEDLER λ₂");
    setText("m0-v", `${f[G.SPEC_LAM2].toFixed(4)} · h=${f[G.SPEC_COND].toFixed(3)}`);
    setText("m1-k", "HEAT ENERGY");
    setText("m1-v", `${f[G.SPEC_E0].toFixed(2)}→${f[G.SPEC_ET].toFixed(2)}`);
  } else {
    btnVariant.textContent = `PDE: ${PDE_SHORT[u[G.MG_PDE]]}`;
    setText("m0-k", "V-CYCLE ρ");
    setText("m0-v", `${f[G.MG_RHO].toFixed(4)} (${u[G.MG_CYCLES]} CYC)`);
    setText("m1-k", "GAIN / ORDER");
    setText("m1-v", `${f[G.MG_GAIN] >= 10000 ? ">10k×" : f[G.MG_GAIN].toFixed(0) + "×"} · O(h^${f[G.MG_ORDER].toFixed(2)})`);
  }
  setText("m2-k", "SLAB");
  setText("m2-v", `${u[G.SLAB_KIB]} KiB · ${u[G.HEAP_ALLOCS]} ALLOC`);
  setText("m3-k", "HASH");
  setText("m3-v", hex32(u[G.HASH]));
}

function selectMode(idx, fromUser = false) {
  const m = ((Number(idx) % 4) + 4) % 4;
  state.mode = m;
  state.userSculptedCsr = false;
  cam.transitionTo(STAGE_CAM[m]);
  if (wasm) wasm.set_mode(m);
  syncHud();
  if (fromUser) audio.modeSwell(m);
}

function handleSculpt(u, v) {
  state.sculptU = u;
  state.sculptV = v;
  state.lastInteractMs = performance.now();
  if (!wasm) return;
  const m = state.mode;
  if (m === 0) {
    state.userSculptedCsr = true;
    wasm.set_param(2, Number(Math.max(0, Math.min(1, v)).toFixed(2)));
  } else if (m === 1) {
    wasm.set_param(3, Math.round(1 + u * 49));
    wasm.set_param(4, Number((v * 10).toFixed(1)));
  } else if (m === 2) {
    wasm.set_param(5, Number((u * 8).toFixed(2)));
    wasm.set_param(6, Number((0.02 + v * 0.48).toFixed(2)));
  } else {
    wasm.set_param(8, Math.max(1, Math.min(10, Math.round(1 + u * 9))));
    wasm.set_param(7, v < 0.33 ? 0 : v < 0.66 ? 1 : 2);
  }
  syncHud();
  audio.sculptPing(u, 0.35 + v * 0.65);
}

function setSculptMode(on) {
  state.sculptMode = Boolean(on);
  canvas.classList.toggle("is-sculpt", state.sculptMode);
  btnSculpt.textContent = state.sculptMode ? "SCULPT" : "ORBIT";
  btnSculpt.setAttribute("aria-pressed", String(state.sculptMode));
  btnSculpt.classList.toggle("is-on", state.sculptMode);
}

function setReducedMotion(reduced) {
  state.reducedMotion = Boolean(reduced);
  document.documentElement.dataset.reducedMotion = String(state.reducedMotion);
  if (state.reducedMotion && wasm) wasm.set_run(0);
}

function cycleVariant() {
  if (!wasm) return;
  const u = gU32();
  const f = gF32();
  const m = u[G.MODE];
  if (m === 0) {
    wasm.set_param(1, (u[G.CSR_MESH] + 1) % 4);
  } else if (m === 1) {
    const nextA = f[G.KRY_ANISO] > 35 ? 4.0 : f[G.KRY_ANISO] + 12.0;
    wasm.set_param(3, nextA);
  } else if (m === 2) {
    const nextT = f[G.SPEC_TIME] > 6.5 ? 0.5 : f[G.SPEC_TIME] + 1.5;
    wasm.set_param(5, Number(nextT.toFixed(1)));
  } else {
    wasm.set_param(7, (u[G.MG_PDE] + 1) % 3);
  }
  syncHud();
  audio.chime(0.75, 0.15);
}

function resetStage() {
  if (wasm) {
    const m = gU32()[G.MODE];
    wasm.init_studio(8200);
    wasm.set_mode(m);
    if (state.reducedMotion) wasm.set_run(0);
  }
  state.userSculptedCsr = false;
  cam.transitionTo(STAGE_CAM[state.mode]);
  syncHud();
  audio.chime(0.9, 0.0);
}

function mcpCall(req) {
  const id = req && req.id !== undefined ? req.id : 1;
  const method = req && req.method ? req.method : "";
  if (!wasm) {
    return { jsonrpc: "2.0", id, error: { code: -32000, message: "WASM initializing" } };
  }
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        serverInfo: { name: "web_sparse_pde", version: "0.2.0" },
        capabilities: { tools: {} },
      },
    };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return {
      jsonrpc: "2.0",
      id,
      result: {
        tools: [
          { name: "get_state", description: "Return deterministic Studio #82 Sparse PDE snapshot and telemetry." },
          { name: "set_mode", description: "Set stage (0=CSR+RCM, 1=Krylov CG/GMRES, 2=Spectral Graph, 3=Multigrid PDE)." },
          { name: "set_csr_mesh", description: "Set CSR mesh topology (0=4x8 Grid, 1=9-pt FEM, 2=2x16 Truss, 3=Banded)." },
          { name: "set_csr_scramble", description: "Set CSR node scramble intensity (0.0..1.0)." },
          { name: "set_kry_aniso", description: "Set Krylov anisotropy ratio (1.0..50.0)." },
          { name: "set_kry_peclet", description: "Set Krylov Peclet advection number (0.0..10.0)." },
          { name: "set_spec_time", description: "Set Heat-Kernel diffusion time t (0.0..8.0)." },
          { name: "set_spec_coupling", description: "Set Spectral community coupling weight (0.02..0.50)." },
          { name: "set_mg_pde", description: "Set Multigrid PDE operator (0=Poisson, 1=Helmholtz, 2=Anisotropic)." },
          { name: "set_mg_cycles", description: "Set Multigrid V-cycle count (1..10)." },
          { name: "set_param", description: "Set parameter pid (0..8) to val." },
        ],
      },
    };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_mode") selectMode(Number(a.mode || 0));
    else if (p.name === "set_csr_mesh") wasm.set_param(1, Number(a.mesh || 0));
    else if (p.name === "set_csr_scramble") wasm.set_param(2, Number(a.scramble ?? 1.0));
    else if (p.name === "set_kry_aniso") wasm.set_param(3, Number(a.aniso ?? 12.0));
    else if (p.name === "set_kry_peclet") wasm.set_param(4, Number(a.peclet ?? 2.5));
    else if (p.name === "set_spec_time") wasm.set_param(5, Number(a.time ?? 1.5));
    else if (p.name === "set_spec_coupling") wasm.set_param(6, Number(a.coupling ?? 0.08));
    else if (p.name === "set_mg_pde") wasm.set_param(7, Number(a.pde || 0));
    else if (p.name === "set_mg_cycles") wasm.set_param(8, Number(a.cycles ?? 5));
    else if (p.name === "set_param") wasm.set_param(Number(a.pid || 0), Number(a.val || 0));
    else wasm.mcp_exec(6, 0, 0);
    syncHud();
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

function wireControls() {
  bindOpticalControls(canvas, cam, {
    onSculpt: handleSculpt,
    isSculptMode: () => state.sculptMode,
    onDragState: (dragging) => {
      state.dragging = dragging;
      state.lastInteractMs = performance.now();
      if (hudBottom) hudBottom.classList.toggle("is-dimmed", dragging);
    },
  });

  for (const btn of modeButtons) {
    btn.addEventListener("click", () => selectMode(Number(btn.dataset.mode), true));
  }
  btnVariant.addEventListener("click", cycleVariant);
  btnSculpt.addEventListener("click", () => setSculptMode(!state.sculptMode));
  btnAudio.addEventListener("click", () => {
    const on = audio.toggle();
    btnAudio.setAttribute("aria-pressed", String(on));
    btnAudio.classList.toggle("is-on", on);
    btnAudio.textContent = on ? "SOUND ON" : "SOUND";
  });
  btnRun.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_run(gU32()[G.RUN] ? 0 : 1);
    syncHud();
  });
  btnReset.addEventListener("click", resetStage);

  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key === "1") selectMode(0, true);
    else if (e.key === "2") selectMode(1, true);
    else if (e.key === "3") selectMode(2, true);
    else if (e.key === "4") selectMode(3, true);
    else if (e.key === " ") {
      e.preventDefault();
      if (wasm) { wasm.set_run(gU32()[G.RUN] ? 0 : 1); syncHud(); }
    } else if (e.key === "r" || e.key === "R") resetStage();
    else if (e.key === "s" || e.key === "S") setSculptMode(!state.sculptMode);
    else if (e.key === "v" || e.key === "V") cycleVariant();
    else if (e.key === "m" || e.key === "M") btnAudio.click();
  });
}

// Install safe pre-WASM driver immediately so early probes never read uninitialized memory
window.__bloodmagic = {
  call: mcpCall,
  getState: buildState,
  snapshot: buildState,
  set_mode: (m) => { selectMode(m); return state.mode; },
  set_csr_mesh: (v) => { const r = wasm ? wasm.set_param(1, Number(v)) : 0; syncHud(); return r; },
  set_csr_scramble: (v) => { const r = wasm ? wasm.set_param(2, Number(v)) : 0; syncHud(); return r; },
  set_kry_aniso: (v) => { const r = wasm ? wasm.set_param(3, Number(v)) : 0; syncHud(); return r; },
  set_kry_peclet: (v) => { const r = wasm ? wasm.set_param(4, Number(v)) : 0; syncHud(); return r; },
  set_spec_time: (v) => { const r = wasm ? wasm.set_param(5, Number(v)) : 0; syncHud(); return r; },
  set_spec_coupling: (v) => { const r = wasm ? wasm.set_param(6, Number(v)) : 0; syncHud(); return r; },
  set_mg_pde: (v) => { const r = wasm ? wasm.set_param(7, Number(v)) : 0; syncHud(); return r; },
  set_mg_cycles: (v) => { const r = wasm ? wasm.set_param(8, Number(v)) : 0; syncHud(); return r; },
  set_run: (r) => { const v = wasm ? wasm.set_run(Number(r)) : 0; syncHud(); return v; },
  set_param: (pid, val) => { const v = wasm ? wasm.set_param(Number(pid), Number(val)) : 0; syncHud(); return v; },
  mcp_exec: (op, arg, val) => { const v = wasm ? wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)) : 0; syncHud(); return v; },
  get exports() { return wasm; },
};

async function boot() {
  const query = new URLSearchParams(window.location.search);
  const rawMode = query.get("mode");
  const initMode = rawMode !== null ? Number.parseInt(rawMode, 10) : 0;
  const startMode = Number.isInteger(initMode) && initMode >= 0 && initMode < MODES.length ? initMode : 0;
  const reduced = query.has("reduced")
    ? query.get("reduced") === "1"
    : window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  state.mode = startMode;
  cam.yaw = cam.tYaw = STAGE_CAM[startMode].yaw;
  cam.pitch = cam.tPitch = STAGE_CAM[startMode].pitch;
  cam.dist = cam.tDist = STAGE_CAM[startMode].dist;
  cam.target = [...STAGE_CAM[startMode].target];
  cam.tTarget = [...STAGE_CAM[startMode].target];
  syncHud();

  renderer = initWebGL2(canvas) || initFallback2D(canvas);
  wireControls();

  const resp = await fetch("./web_sparse_pde.wasm");
  if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching web_sparse_pde.wasm`);
  const buf = await resp.arrayBuffer();
  wasmBytes = buf.byteLength;
  const mod = new WebAssembly.Module(buf);
  importCount = WebAssembly.Module.imports(mod).length;
  const { instance } = await WebAssembly.instantiate(buf, {});
  wasm = instance.exports;
  memory = wasm.memory;
  exportCount = Object.keys(wasm).length;

  wasm.init_studio(8200);
  basePtr = wasm.get_base_ptr();
  snapPtr = wasm.get_snap_ptr();
  wasm.set_mode(startMode);
  setReducedMotion(reduced);
  syncHud();

  let prevTs = performance.now();
  let hudTick = 0;

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.004, (now - prevTs) * 0.001));
    prevTs = now;

    const running = Boolean(gU32()[G.RUN]);
    if (running && !state.reducedMotion) {
      state.timeS += dt;
      wasm.step_studio(dt);
    }

    const drift = (!running || state.reducedMotion || state.dragging || now - state.lastInteractMs < 1800) ? 0.0 : 0.095;
    const basis = cam.step(dt, state.timeS, drift);
    renderer.render(basis);

    hudTick++;
    if (hudTick >= 6) {
      hudTick = 0;
      syncHud();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  if (errBanner) {
    errBanner.hidden = false;
    errBanner.textContent = `Boot failure: ${err.message || String(err)}`;
  }
  console.error(err);
});
