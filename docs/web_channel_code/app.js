// SPDX-License-Identifier: MIT
import {
  OPTICAL_PRESETS,
  SpringOrbitCamera,
  bindOpticalControls,
  createOpticalQuadProgram,
  packStageUniforms,
} from "../shared/optical_stage.js";
import { TactileAudioEngine } from "../shared/tactile_audio.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);

const OFF = {
  SNAP: 256,
  LDPC_SYND_T: 3400 * 4,
  LDPC_LLR_T: 3416 * 4,
  LDPC_POST_LLR: 3432 * 4,
  LDPC_CHAN_LLR: 3456 * 4,
  LDPC_CHK_SAT: 3480 * 4,
  POLAR_Z: 3500 * 4,
  POLAR_INFO_MASK: 3532 * 4,
  POLAR_PM: 3564 * 4,
  POLAR_HIST: 3572 * 4,
  TURBO_EXIT_X: 3588 * 4,
  TURBO_EXIT_Y: 3604 * 4,
  TURBO_TRAJ_IA: 3620 * 4,
  TURBO_TRAJ_IE: 3636 * 4,
  TURBO_APP_LLR: 3652 * 4,
  LT_RIPPLE: 3688 * 4,
  LT_PMF: 3720 * 4,
  LT_SYM_STATE: 3736 * 4,
};

const STAGES = ["ldpc_bp", "polar_ca_scl", "turbo_exit_bcjr", "fountain_lt_raptor"];
const LDPC_ALGOS = ["SPA", "NMS", "OMS", "LAYERED"];
const TURBO_ALGOS = ["LOG-MAP", "MAX-LOG"];

const G = {
  STAGE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12,
  LDPC_EBN0: 16, LDPC_ALGO: 17, LDPC_ALPHA: 18,
  POLAR_EBN0: 19, POLAR_LIST: 20, POLAR_RATE: 21,
  TURBO_EBN0: 22, TURBO_ALGO: 23, TURBO_SCALE: 24,
  LT_OVERHEAD: 25, LT_SOLITON_C: 26, LT_PRECODE: 27,
  LDPC_INIT_SYND: 32, LDPC_FINAL_SYND: 33, LDPC_ITERS: 34, LDPC_BER: 35, LDPC_RAW_BER: 36, LDPC_MEAN_LLR: 37, LDPC_CONVERGED: 38, LDPC_RATE: 39,
  POLAR_GOOD: 40, POLAR_BAD: 41, POLAR_FRAC: 42, POLAR_SC_PM: 43, POLAR_SCL_PM: 44, POLAR_SC_ERR: 45, POLAR_SCL_ERR: 46, POLAR_CRC_OK: 47,
  TURBO_IA: 48, TURBO_IE: 49, TURBO_BER: 50, TURBO_RAW_BER: 51, TURBO_ITERS: 52, TURBO_TUNNEL: 53, TURBO_MEAN_LLR: 54, TURBO_CONVERGED: 55,
  LT_PEEL_RECOV: 56, LT_INACT_RECOV: 57, LT_OVERHEAD_ACT: 58, LT_MAX_RIPPLE: 59, LT_INACT_CNT: 60, LT_EXP_DEG: 61, LT_DROPLETS: 62, LT_SUCCESS: 63,
};

const STAGE_PRESETS = [
  OPTICAL_PRESETS.obsidianAmber,
  OPTICAL_PRESETS.cryoPrism,
  OPTICAL_PRESETS.voidGold,
  OPTICAL_PRESETS.biolumCyan,
];

const STAGE_CAMS = [
  { yaw: 0.48, pitch: 0.42, dist: 5.35, target: [0.0, -0.04, 0.0] },
  { yaw: 0.28, pitch: 0.28, dist: 5.65, target: [0.16, 0.08, 0.0] },
  { yaw: -0.86, pitch: 0.54, dist: 5.45, target: [0.02, -0.18, 0.02] },
  { yaw: 0.54, pitch: 0.36, dist: 5.55, target: [0.0, -0.02, 0.0] },
];

const FRAGMENT_BODY = `
uniform vec4 u_dataA[8];
uniform vec4 u_dataB[8];
uniform vec4 u_dataC[8];
uniform vec4 u_metrics;

float fetch32(vec4 a[8], int idx) {
  int i = clamp(idx, 0, 31);
  vec4 v = a[i >> 2];
  int c = i & 3;
  return (c == 0) ? v.x : ((c == 1) ? v.y : ((c == 2) ? v.z : v.w));
}

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float sd_round_box(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

float sd_hex_prism(vec3 p, vec2 h) {
  const vec3 k = vec3(-0.8660254, 0.5, 0.57735027);
  vec3 q = abs(p);
  q.xz -= 2.0 * min(dot(k.xy, q.xz), 0.0) * k.xy;
  vec2 d = vec2(
    length(q.xz - vec2(clamp(q.x, -k.z * h.x, k.z * h.x), h.x)) * sign(q.z - h.x),
    q.y - h.y
  );
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}

float sd_tri_prism(vec3 p, vec2 h) {
  vec3 q = abs(p);
  return max(q.z - h.y, max(q.x * 0.8660254 + p.y * 0.5, -p.y) - h.x * 0.5);
}

float sd_octa(vec3 p, float s) {
  vec3 q = abs(p);
  float m = q.x + q.y + q.z - s;
  vec3 r;
  if (3.0 * q.x < m) r = q.xyz;
  else if (3.0 * q.y < m) r = q.yzx;
  else if (3.0 * q.z < m) r = q.zxy;
  else return m * 0.57735027;
  float k = clamp(0.5 * (r.z - r.y + s), 0.0, s);
  return length(vec3(r.x, r.y - s + k, r.z - k));
}

vec3 ray_seg(vec3 ro, vec3 rd, vec3 a, vec3 b) {
  vec3 v = b - a;
  vec3 w = ro - a;
  float b1 = dot(rd, v);
  float c1 = dot(v, v);
  float d1 = dot(rd, w);
  float e1 = dot(v, w);
  float D = max(c1 - b1 * b1, 1e-6);
  float tc = clamp((e1 - b1 * d1) / D, 0.0, 1.0);
  vec3 pt = a + v * tc;
  float sc = max(0.0, dot(pt - ro, rd));
  return vec3(length((ro + rd * sc) - pt), tc, sc);
}

// Smooth filtered evaluation of the live 16-sample WASM EXIT curve
float exit_sample(int idx) {
  int i0 = clamp(idx - 1, 0, 15);
  int i1 = clamp(idx, 0, 15);
  int i2 = clamp(idx + 1, 0, 15);
  return 0.25 * fetch32(u_dataB, i0) + 0.50 * fetch32(u_dataB, i1) + 0.25 * fetch32(u_dataB, i2);
}

float exit_eval(float u) {
  float uc = clamp(u, 0.0, 1.0);
  float f = uc * 15.0;
  int i0 = int(floor(f));
  int i1 = min(15, i0 + 1);
  float s = smoothstep(0.0, 1.0, fract(f));
  float raw = mix(exit_sample(i0), exit_sample(i1), s);
  // Subtle S-curve shaping driven by live tunnel openness so walls never self-clip
  float openBias = clamp(u_metrics.w * 0.22 + 0.08, 0.03, 0.28);
  float smoothCurve = clamp(mix(raw, pow(uc, 0.62) * (1.0 - openBias) + openBias, 0.42), 0.03, 0.99);
  return max(smoothCurve, uc + 0.045 * sin(uc * 3.1415926));
}

vec3 ldpc_var_pos(int i, float t) {
  float a = float(i) * (6.2831853 / 24.0) + t * 0.06;
  float llr = fetch32(u_dataA, i);
  float mag = clamp(abs(llr) / 18.0, 0.0, 1.0);
  float r = 2.02 + 0.12 * sin(float(i) * 1.0472 + t * 0.8);
  float y = 0.24 + 0.26 * (mag - 0.35) + 0.07 * cos(float(i) * 0.5236 - t * 1.0);
  return vec3(cos(a) * r, y, sin(a) * r);
}

vec3 ldpc_chk_pos(int c, float t) {
  float a = float(c) * (6.2831853 / 12.0) + 0.2618 - t * 0.045;
  float sat = fetch32(u_dataB, c);
  float r = 1.08;
  float y = -0.36 + 0.08 * (1.0 - sat) * sin(t * 4.5 + float(c));
  return vec3(cos(a) * r, y, sin(a) * r);
}

vec3 map_ldpc(vec3 p, float t) {
  vec3 res = vec3(p.y + 1.56, 1.0, 0.0);

  // Hovering dark obsidian hexagonal plinth (clean solid bevel, zero moire)
  float hover = 0.028 * sin(t * 1.1);
  vec3 pp = p - vec3(0.0, -1.16 + hover, 0.0);
  float plinth = sd_hex_prism(pp, vec2(2.38, 0.14)) - 0.045;
  float deckStep = sd_hex_prism(pp - vec3(0.0, 0.13, 0.0), vec2(1.56, 0.04)) - 0.02;
  plinth = min(plinth, deckStep);
  if (plinth < res.x) res = vec3(plinth, 2.0, 0.0);

  // Precision inlaid luminous ring on plinth
  float bezel = sd_torus(pp - vec3(0.0, 0.185, 0.0), vec2(1.94, 0.014));
  if (bezel < res.x) res = vec3(bezel, 6.0, clamp(u_metrics.x, 0.0, 1.0));

  // Central syndrome containment glass rings + faceted crystal energy core
  vec3 cp = p - vec3(0.0, 0.06 + hover * 1.6, 0.0);
  vec3 tp = cp;
  tp.xy = rot2(t * 0.42) * tp.xy;
  tp.yz = rot2(0.58 + 0.10 * sin(t * 0.7)) * tp.yz;
  float ring = sd_torus(tp, vec2(0.56, 0.032));
  vec3 tp2 = cp;
  tp2.yz = rot2(-t * 0.32 + 1.05) * tp2.yz;
  tp2.xz = rot2(0.42) * tp2.xz;
  ring = min(ring, sd_torus(tp2, vec2(0.46, 0.018)));
  if (ring < res.x) res = vec3(ring, 3.0, 0.9);

  float syndFrac = clamp(u_metrics.x, 0.0, 1.0);
  vec3 coreP = cp;
  coreP.xz = rot2(t * 0.55) * coreP.xz;
  coreP.xy = rot2(t * 0.35) * coreP.xy;
  float core = mix(sd_octa(coreP, 0.36), sd_sphere(coreP, 0.28), 0.35) - 0.025;
  if (core < res.x) res = vec3(core, 6.0, syndFrac);

  // Outer 24 variable node glossy spheres
  float rXZ = length(p.xz);
  if (rXZ > 1.50 && rXZ < 2.65 && abs(p.y - 0.24) < 0.72) {
    float bestD = 1e5;
    float bestAux = 0.0;
    for (int i = 0; i < 24; i++) {
      vec3 vp = ldpc_var_pos(i, t);
      float llr = fetch32(u_dataA, i);
      float rad = 0.10 + 0.042 * clamp(abs(llr) / 20.0, 0.0, 1.0);
      float d = sd_sphere(p - vp, rad);
      if (d < bestD) {
        bestD = d;
        bestAux = clamp(llr / 16.0, -1.0, 1.0);
      }
    }
    if (bestD < res.x) res = vec3(bestD, 4.0, bestAux);
  }

  // Inner 12 parity check chamfered glass cubes
  if (rXZ > 0.68 && rXZ < 1.52 && abs(p.y + 0.36) < 0.48) {
    float bestD = 1e5;
    float bestSat = 1.0;
    for (int c = 0; c < 12; c++) {
      vec3 cpos = ldpc_chk_pos(c, t);
      vec3 q = p - cpos;
      float ang = float(c) * (6.2831853 / 12.0) - t * 0.045;
      q.xz = rot2(-ang) * q.xz;
      q.xy = rot2(0.32 * sin(t + float(c))) * q.xy;
      float d = sd_round_box(q, vec3(0.09, 0.09, 0.09), 0.022);
      if (d < bestD) {
        bestD = d;
        bestSat = fetch32(u_dataB, c);
      }
    }
    if (bestD < res.x) res = vec3(bestD, 5.0, bestSat);
  }
  return res;
}

vec3 map_polar(vec3 p, float t) {
  vec3 res = vec3(p.y + 1.52, 1.0, 0.0);

  // Sleek obsidian optical pedestal
  float base = sd_hex_prism(p - vec3(0.0, -1.38, 0.0), vec2(2.75, 0.09)) - 0.035;
  if (base < res.x) res = vec3(base, 2.0, 0.0);

  // Sculpted refractive Arikan triangular crystal prism (sharp apex ridge facing viewer)
  vec3 q = p - vec3(-0.34, 0.06 + 0.03 * sin(t * 1.1), 0.0);
  q.xz = rot2(-0.48 + 0.12 * sin(t * 0.4)) * q.xz;
  q.yz = rot2(0.14 * cos(t * 0.5)) * q.yz;
  float prism = sd_tri_prism(q.xzy, vec2(0.86, 0.78)) - 0.025;
  if (prism < res.x) res = vec3(prism, 3.0, 1.0);

  // Dual precision brushed-obsidian gimbal rings framing the prism
  vec3 gp = p - vec3(-0.32, 0.08, 0.0);
  gp.yz = rot2(1.12 + 0.10 * sin(t * 0.5)) * gp.yz;
  gp.xz = rot2(t * 0.18) * gp.xz;
  float gim = sd_torus(gp, vec2(1.24, 0.020));
  if (gim < res.x) res = vec3(gim, 2.0, 0.5);

  // Sleek golden CRC-8 collector aperture ring at output focus (+2.22, 0.18, 0)
  vec3 rp = p - vec3(2.22, 0.18, 0.0);
  rp.xy = rot2(1.5708) * rp.xy;
  float crcOk = u_metrics.z;
  float collOuter = sd_torus(rp, vec2(0.76, 0.026));
  if (collOuter < res.x) res = vec3(collOuter, 2.0, 0.8);
  float collInner = sd_torus(rp, vec2(0.70, 0.012));
  if (collInner < res.x) res = vec3(collInner, 6.0, 1.0 - crcOk * 0.85);

  // 32 polarized channel crystal shards fanned on right side
  if (p.x > 0.55 && p.x < 2.65 && abs(p.y) < 1.35 && abs(p.z) < 2.1) {
    float bestD = 1e5;
    float bestInfo = 0.0;
    for (int i = 0; i < 32; i++) {
      float u = (float(i) / 31.0) * 2.0 - 1.0;
      float zVal = clamp(fetch32(u_dataA, i), 0.0, 1.0);
      float isInfo = fetch32(u_dataB, i);
      float angZ = u * 0.86;
      float yOff = mix(0.66, -0.58, zVal) + 0.05 * sin(t * 1.7 + float(i) * 0.5);
      vec3 sp = vec3(0.48 + cos(angZ) * 1.48, yOff, sin(angZ) * 1.68);
      vec3 dvec = p - sp;
      dvec.xz = rot2(t * 0.6 + float(i)) * dvec.xz;
      float d = sd_octa(dvec, mix(0.058, 0.082, isInfo));
      if (d < bestD) {
        bestD = d;
        bestInfo = isInfo;
      }
    }
    if (bestD < res.x) res = vec3(bestD, 5.0, bestInfo);
  }
  return res;
}

vec3 map_turbo(vec3 p, float t) {
  vec3 res = vec3(p.y + 1.48, 1.0, 0.0);

  // Calibrated dark obsidian square EXIT plinth
  float deck = sd_round_box(p - vec3(0.0, -1.28, 0.0), vec3(1.88, 0.14, 1.88), 0.04);
  if (deck < res.x) res = vec3(deck, 2.0, 0.0);

  // Smooth curved frosted-glass EXIT tunnel walls T1(I_A) and mirror T2^-1(I_E)
  if (abs(p.x) < 1.72 && abs(p.z) < 1.72 && p.y > -1.18 && p.y < 1.35) {
    float uX = clamp((p.x + 1.46) / 2.92, 0.0, 1.0);
    float uZ = clamp((p.z + 1.46) / 2.92, 0.0, 1.0);

    // Wall 1: warm amber-copper frosted glass along T1(I_A)
    float zC1 = -1.46 + 2.92 * exit_eval(uX);
    float dzdx = (exit_eval(uX + 0.02) - exit_eval(uX - 0.02)) / 0.04;
    float grad1 = inversesqrt(1.0 + dzdx * dzdx);
    float h1 = 0.56 + 0.54 * uX;
    float d1Lat = (abs(p.z - zC1) * grad1) - 0.032;
    float d1Y = abs(p.y - (-1.12 + h1 * 0.5)) - h1 * 0.5;
    float d1B = abs(p.x) - 1.48;
    float wall1 = max(max(d1Lat, d1Y), d1B);
    if (wall1 < res.x) res = vec3(wall1, 7.0, uX);

    // Wall 2: electric cobalt-cyan frosted glass along mirror T2^-1(I_E)
    float xC2 = -1.46 + 2.92 * exit_eval(uZ);
    float dxdz = (exit_eval(uZ + 0.02) - exit_eval(uZ - 0.02)) / 0.04;
    float grad2 = inversesqrt(1.0 + dxdz * dxdz);
    float h2 = 0.56 + 0.54 * uZ;
    float d2Lat = (abs(p.x - xC2) * grad2) - 0.032;
    float d2Y = abs(p.y - (-1.12 + h2 * 0.5)) - h2 * 0.5;
    float d2B = abs(p.z) - 1.48;
    float wall2 = max(max(d2Lat, d2Y), d2B);
    if (wall2 < res.x) res = vec3(wall2, 8.0, uZ);
  }

  // Radiant convergence apex crystal at (I_A=1, I_E=1) -> (+1.46, +0.34, +1.46)
  vec3 bp = p - vec3(1.46, 0.34 + 0.05 * sin(t * 2.0), 1.46);
  bp.xz = rot2(t * 0.85) * bp.xz;
  float beacon = sd_octa(bp, 0.21);
  if (beacon < res.x) res = vec3(beacon, 6.0, clamp(u_metrics.w, 0.0, 1.0));

  // Slender recessed perimeter APP |LLR| optical bars along plinth rim
  if (abs(p.x) < 1.80 && p.z > 1.62 && p.z < 1.84 && p.y > -1.16 && p.y < -0.58) {
    float fx = (p.x + 1.48) / 2.96 * 15.0;
    int idx = clamp(int(floor(fx + 0.5)), 0, 15);
    float cx = -1.48 + (float(idx) / 15.0) * 2.96;
    float mag = clamp(abs(fetch32(u_dataA, idx)) / 32.0, 0.12, 1.0);
    float ph = 0.08 + mag * 0.34;
    float pil = sd_round_box(p - vec3(cx, -1.12 + ph * 0.5, 1.73), vec3(0.022, ph * 0.5, 0.022), 0.008);
    if (pil < res.x) res = vec3(pil, 5.0, mag);
  }
  return res;
}

vec3 map_fountain(vec3 p, float t) {
  vec3 res = vec3(p.y + 1.52, 1.0, 0.0);

  // Precision dark obsidian circular ripple basin rim
  float basin = sd_torus(p - vec3(0.0, -1.45, 0.0), vec2(2.28, 0.055));
  if (basin < res.x) res = vec3(basin, 2.0, 0.0);

  // Suspended 6x4 refractive GF(2) crystal lattice (K=24 symbols) at y ~ -0.30
  if (abs(p.x) < 2.25 && abs(p.z) < 1.65 && abs(p.y + 0.28) < 0.58) {
    float bestD = 1e5;
    float bestSt = 0.0;
    for (int s = 0; s < 24; s++) {
      int gx = s - (s / 6) * 6;
      int gz = s / 6;
      float st = fetch32(u_dataA, s);
      float x0 = (float(gx) - 2.5) * 0.68;
      float z0 = (float(gz) - 1.5) * 0.68;
      float y0 = -0.28 + 0.07 * sin(t * 1.5 + float(gx) * 0.7 + float(gz) * 0.9) + (st > 0.5 ? 0.07 : -0.05);
      vec3 q = p - vec3(x0, y0, z0);
      q.xz = rot2(t * (st > 1.5 ? 0.85 : 0.35) + float(s) * 0.4) * q.xz;
      float sz = (st > 0.5) ? 0.19 : 0.13;
      float d = sd_octa(q, sz) - 0.012;
      if (d < bestD) {
        bestD = d;
        bestSt = st;
      }
    }
    if (bestD < res.x) res = vec3(bestD, 5.0, bestSt);
  }

  // Delicate luminous Soliton jewel droplets raining through the erasure veil
  if (length(p.xz) < 2.25 && p.y > -0.50 && p.y < 2.45) {
    float bestD = 1e5;
    float bestDeg = 0.0;
    float rateBoost = 0.7 + clamp(u_metrics.z, 0.0, 0.5) * 1.6;
    for (int k = 0; k < 12; k++) {
      float fk = float(k);
      float phase = fract(fk * 0.371 + t * (0.34 + 0.05 * mod(fk, 3.0)) * rateBoost);
      float yDrop = mix(2.35, -0.38, phase);
      float ang = fk * 2.39996 + floor(fk * 0.371 + t * (0.34 + 0.05 * mod(fk, 3.0)) * rateBoost) * 1.3;
      float rad = 0.35 + 1.55 * fract(sin(fk * 12.9898) * 43758.5453);
      vec3 dp = vec3(cos(ang) * rad, yDrop, sin(ang) * rad);
      float d = sd_capsule(p, dp + vec3(0.0, 0.06, 0.0), dp - vec3(0.0, 0.04, 0.0), 0.024);
      if (d < bestD) {
        bestD = d;
        bestDeg = mod(fk, 3.0) * 0.5;
      }
    }
    if (bestD < res.x) res = vec3(bestD, 6.0, bestDeg);
  }
  return res;
}

vec3 map_scene(vec3 p) {
  int st = int(stage_idx() + 0.5);
  float t = stage_time();
  if (st == 0) return map_ldpc(p, t);
  if (st == 1) return map_polar(p, t);
  if (st == 2) return map_turbo(p, t);
  return map_fountain(p, t);
}

vec3 calc_normal(vec3 p) {
  const vec2 e = vec2(0.0018, -0.0018);
  return normalize(
    e.xyy * map_scene(p + e.xyy).x +
    e.yyx * map_scene(p + e.yyx).x +
    e.yxy * map_scene(p + e.yxy).x +
    e.xxx * map_scene(p + e.xxx).x
  );
}

float calc_ao(vec3 p, vec3 n) {
  float occ = 0.0, sca = 1.0;
  for (int i = 1; i <= 4; i++) {
    float h = 0.05 + 0.13 * float(i);
    float d = map_scene(p + n * h).x;
    occ += (h - d) * sca;
    sca *= 0.65;
  }
  return clamp(1.0 - 2.0 * occ, 0.12, 1.0);
}

// Deep obsidian velvet studio cyclorama with subtle atmospheric key aura
vec3 backdrop(vec3 rd) {
  vec3 mist = stage_mist_col() * 0.22;
  float y = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 zenith = vec3(0.0018, 0.0028, 0.0060);
  vec3 horizon = mist + vec3(0.0045, 0.0075, 0.0145);
  vec3 bg = mix(horizon, zenith, pow(y, 0.58));
  float centerAura = exp(-abs(rd.y + 0.04) * 5.2) * 0.016;
  bg += mix(stage_accent2(), stage_accent(), 0.45) * centerAura;
  float rim = pow(max(dot(rd, stage_rim_dir()), 0.0), 16.0);
  bg += stage_accent2() * rim * 0.045;
  return bg;
}

vec3 stage_optics(vec3 ro, vec3 rd, float hitT) {
  int st = int(stage_idx() + 0.5);
  float t = stage_time();
  vec3 glow = vec3(0.0);

  if (st == 0) {
    vec3 corePos = vec3(0.0, 0.06 + 0.045 * sin(t * 1.1), 0.0);
    // Volumetric halo around central syndrome core
    vec3 coreRay = ray_seg(ro, rd, corePos, corePos + vec3(0.0, 0.001, 0.0));
    if (coreRay.z < hitT + 0.5) {
      vec3 cCol = mix(stage_ok_col(), vec3(1.0, 0.34, 0.08), clamp(u_metrics.x, 0.0, 1.0));
      glow += cCol * volumetric_glow(coreRay.x, 0.24, 2.3) * 0.65;
    }

    // Girth-6 QC-LDPC bipartite LLR filaments connecting 24 VNs to 12 CNs
    for (int i = 0; i < 24; i++) {
      vec3 vp = ldpc_var_pos(i, t);
      int c1 = (i * 5 + 1) % 12;
      int c2 = (i * 7 + 4) % 12;
      vec3 cp1 = ldpc_chk_pos(c1, t);
      float llr = fetch32(u_dataA, i);
      float conf = clamp(abs(llr) / 16.0, 0.18, 1.0);
      float sat1 = fetch32(u_dataB, c1);
      vec3 col = mix(vec3(1.0, 0.32, 0.10), mix(stage_accent2(), stage_ok_col(), conf), sat1);

      vec3 rs = ray_seg(ro, rd, vp, cp1);
      if (rs.z < hitT) {
        float pulse = 0.52 + 0.48 * sin(rs.y * 12.0 - t * 4.5 + float(i));
        glow += col * volumetric_glow(rs.x, 0.012, 2.0) * (0.36 + 0.55 * conf) * pulse;
      }
      if ((i & 1) == 0) {
        vec3 cp2 = ldpc_chk_pos(c2, t);
        vec3 rs2 = ray_seg(ro, rd, vp, cp2);
        if (rs2.z < hitT) {
          float pulse2 = 0.5 + 0.5 * cos(rs2.y * 10.0 + t * 3.8 + float(i));
          glow += mix(stage_accent(), stage_accent2(), 0.55) * volumetric_glow(rs2.x, 0.009, 2.1) * 0.28 * pulse2;
        }
      }
    }
    // Check-to-core syndrome spokes
    for (int c = 0; c < 12; c++) {
      vec3 cp = ldpc_chk_pos(c, t);
      float sat = fetch32(u_dataB, c);
      vec3 rs = ray_seg(ro, rd, cp, corePos);
      if (rs.z < hitT) {
        vec3 col = mix(vec3(1.0, 0.28, 0.08), stage_ok_col(), sat);
        float p = 0.58 + 0.42 * sin(rs.y * 8.0 - t * 5.0 + float(c));
        glow += col * volumetric_glow(rs.x, 0.014, 1.95) * mix(0.82, 0.32, sat) * p;
      }
    }
  } else if (st == 1) {
    // Incoming coherent channel laser shaft into Arikan prism + internal caustic core
    vec3 beamInA = vec3(-3.8, 0.08, 0.0);
    vec3 beamInB = vec3(-0.08, 0.08, 0.0);
    vec3 rIn = ray_seg(ro, rd, beamInA, beamInB);
    if (rIn.z < hitT + 1.2) {
      float wave = 0.82 + 0.18 * sin(rIn.y * 28.0 - t * 7.0);
      glow += vec3(0.84, 0.96, 1.0) * volumetric_glow(rIn.x, 0.028, 1.85) * 1.45 * wave;
      glow += stage_accent() * volumetric_glow(rIn.x, 0.095, 2.2) * 0.52;
    }

    // 32 refracted polarized output beams from prism core to channel crystal shards
    vec3 exitOrigin = vec3(-0.08, 0.08, 0.0);
    for (int i = 0; i < 32; i++) {
      float u = (float(i) / 31.0) * 2.0 - 1.0;
      float zVal = clamp(fetch32(u_dataA, i), 0.0, 1.0);
      float isInfo = fetch32(u_dataB, i);
      float angZ = u * 0.86;
      float yOff = mix(0.66, -0.58, zVal) + 0.05 * sin(t * 1.7 + float(i) * 0.5);
      vec3 target = vec3(0.48 + cos(angZ) * 1.48, yOff, sin(angZ) * 1.68);
      vec3 rs = ray_seg(ro, rd, exitOrigin, target);
      if (rs.z < hitT + 0.8) {
        vec3 col = mix(vec3(0.18, 0.78, 1.0), vec3(1.0, 0.68, 0.16), isInfo);
        float sh = 0.68 + 0.32 * sin(rs.y * 14.0 - t * 5.2 + float(i));
        glow += col * volumetric_glow(rs.x, mix(0.008, 0.014, isInfo), 2.0) * mix(0.32, 0.68, isInfo) * sh;
      }
    }

    // Silk-smooth 14-segment CA-SCL competing light arcs arching over the prism
    int listSz = clamp(int(u_metrics.w + 0.5), 1, 8);
    float crcOk = u_metrics.z;
    for (int pIdx = 0; pIdx < 8; pIdx++) {
      if (pIdx >= listSz) break;
      float pm = fetch32(u_dataC, pIdx);
      float spread = (float(pIdx) - 0.5 * float(listSz - 1)) * 0.24;
      float archH = 1.12 + 0.15 * float(pIdx) + clamp(pm * 0.04, 0.0, 0.32);
      vec3 prev = vec3(-1.35, 0.12, spread * 0.35);
      vec3 arcCol = (pIdx == 0)
        ? mix(vec3(1.0, 0.62, 0.16), stage_ok_col(), crcOk)
        : mix(vec3(0.26, 0.84, 1.0), vec3(0.76, 0.36, 1.0), float(pIdx) / 7.0);
      for (int seg = 1; seg <= 14; seg++) {
        float s = float(seg) / 14.0;
        float x = mix(-1.35, 2.22, s);
        float y = mix(0.12, 0.18, s) + sin(s * 3.1415926) * archH;
        float z = spread * sin(s * 3.1415926) * 1.45 + 0.05 * sin(t * 2.4 + float(pIdx) + s * 6.0);
        vec3 nxt = vec3(x, y, z);
        vec3 rs = ray_seg(ro, rd, prev, nxt);
        if (rs.z < hitT) {
          float pkt = 0.65 + 0.35 * sin((s + rs.y / 14.0) * 18.0 - t * 6.0 - float(pIdx));
          float w = (pIdx == 0) ? 0.017 : 0.010;
          float amp = (pIdx == 0) ? 1.05 : 0.38;
          glow += arcCol * volumetric_glow(rs.x, w, 1.95) * amp * pkt;
        }
        prev = nxt;
      }
    }
  } else if (st == 2) {
    // True monotonic orthogonal molten-gold BCJR iterative staircase inside the EXIT tunnel
    vec3 prev = vec3(-1.46, -0.96, -1.46);
    int steps = clamp(int(u_metrics.z + 0.5), 4, 12);
    float curX = 0.0, curZ = 0.0;
    for (int k = 0; k < 12; k++) {
      if (k >= steps) break;
      float ia = clamp(fetch32(u_dataC, k * 2), 0.0, 1.0);
      float ie = clamp(fetch32(u_dataC, k * 2 + 1), 0.0, 1.0);
      float targetX = ((k & 1) == 0) ? max(curX, ia) : max(curX, ie);
      float targetZ = ((k & 1) == 0) ? max(curZ, ie) : max(curZ, ia);
      // Keep climbing smoothly even if early half-iter saturates
      curX = targetX;
      curZ = targetZ;
      float y = -0.96 + (float(k + 1) / float(steps)) * 1.15;
      vec3 nxt = vec3(-1.46 + 2.92 * curX, y, -1.46 + 2.92 * curZ);
      vec3 rs = ray_seg(ro, rd, prev, nxt);
      if (rs.z < hitT + 0.6) {
        float pkt = 0.68 + 0.32 * sin(rs.y * 10.0 - t * 6.0 + float(k) * 1.2);
        vec3 col = mix(vec3(1.0, 0.48, 0.08), vec3(1.0, 0.88, 0.38), float(k) / float(steps));
        glow += col * volumetric_glow(rs.x, 0.024, 1.82) * 1.35 * pkt;
      }
      prev = nxt;
    }
    // Luminous bevel rails along top of both smooth frosted-glass EXIT walls
    for (int i = 0; i < 16; i++) {
      float u0 = float(i) / 16.0;
      float u1 = float(i + 1) / 16.0;
      vec3 a1 = vec3(-1.46 + 2.92 * u0, -1.12 + 0.56 + 0.54 * u0, -1.46 + 2.92 * exit_eval(u0));
      vec3 b1 = vec3(-1.46 + 2.92 * u1, -1.12 + 0.56 + 0.54 * u1, -1.46 + 2.92 * exit_eval(u1));
      vec3 r1 = ray_seg(ro, rd, a1, b1);
      if (r1.z < hitT + 0.3) glow += vec3(1.0, 0.62, 0.16) * volumetric_glow(r1.x, 0.015, 1.95) * 0.78;

      vec3 a2 = vec3(-1.46 + 2.92 * exit_eval(u0), -1.12 + 0.56 + 0.54 * u0, -1.46 + 2.92 * u0);
      vec3 b2 = vec3(-1.46 + 2.92 * exit_eval(u1), -1.12 + 0.56 + 0.54 * u1, -1.46 + 2.92 * u1);
      vec3 r2 = ray_seg(ro, rd, a2, b2);
      if (r2.z < hitT + 0.3) glow += vec3(0.30, 0.68, 1.0) * volumetric_glow(r2.x, 0.015, 1.95) * 0.78;
    }
  } else {
    // Stage 3: Gossamer translucent holographic erasure veil plane (analytic ray-plane intersection!)
    if (abs(rd.y) > 0.02) {
      float tVeil = (1.08 - ro.y) / rd.y;
      if (tVeil > 0.1 && tVeil < hitT) {
        vec3 vp = ro + rd * tVeil;
        float r = length(vp.xz);
        if (r < 2.38) {
          float edge = smoothstep(2.38, 1.85, r);
          float rimRing = exp(-abs(r - 2.26) * 18.0);
          float waves = 0.5 + 0.5 * sin(r * 9.0 - t * 3.4);
          float meshX = smoothstep(0.06, 0.0, abs(fract(vp.x * 1.4) - 0.5));
          float meshZ = smoothstep(0.06, 0.0, abs(fract(vp.z * 1.4) - 0.5));
          float grid = max(meshX, meshZ) * 0.25;
          vec3 irid = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + r * 2.4 - t * 1.4);
          vec3 veilCol = mix(stage_ok_col(), irid, 0.45);
          float sheen = (0.09 + 0.18 * pow(waves, 3.0) + grid) * edge + rimRing * 0.95;
          glow += veilCol * sheen * 0.78;
        }
      }
    }

    // Luminous Soliton droplet plasma comet streaks raining through the erasure veil
    float rateBoost = 0.7 + clamp(u_metrics.z, 0.0, 0.5) * 1.6;
    for (int k = 0; k < 12; k++) {
      float fk = float(k);
      float phase = fract(fk * 0.371 + t * (0.34 + 0.05 * mod(fk, 3.0)) * rateBoost);
      float yDrop = mix(2.35, -0.38, phase);
      float ang = fk * 2.39996 + floor(fk * 0.371 + t * (0.34 + 0.05 * mod(fk, 3.0)) * rateBoost) * 1.3;
      float rad = 0.35 + 1.55 * fract(sin(fk * 12.9898) * 43758.5453);
      vec3 head = vec3(cos(ang) * rad, yDrop, sin(ang) * rad);
      vec3 tail = head + vec3(0.0, 0.72, 0.0);
      vec3 rs = ray_seg(ro, rd, head, tail);
      if (rs.z < hitT) {
        vec3 col = (mod(fk, 3.0) < 0.5) ? stage_accent() : ((mod(fk, 3.0) < 1.5) ? stage_accent2() : stage_ok_col());
        float fade = (1.0 - rs.y) * smoothstep(0.0, 0.12, phase) * (1.0 - smoothstep(0.88, 1.0, phase));
        glow += col * volumetric_glow(rs.x, 0.015, 1.88) * 1.25 * fade;
      }
    }

    // Glowing XOR crystal lattice links (both X and Z struts across the 6x4 GF(2) lattice)
    for (int gz = 0; gz < 4; gz++) {
      for (int gx = 0; gx < 6; gx++) {
        int s0 = gz * 6 + gx;
        float st0 = fetch32(u_dataA, s0);
        float y0 = -0.28 + 0.07 * sin(t * 1.5 + float(gx) * 0.7 + float(gz) * 0.9) + (st0 > 0.5 ? 0.07 : -0.05);
        vec3 p0 = vec3((float(gx) - 2.5) * 0.68, y0, (float(gz) - 1.5) * 0.68);
        if (gx < 5) {
          float st1 = fetch32(u_dataA, s0 + 1);
          float y1 = -0.28 + 0.07 * sin(t * 1.5 + float(gx + 1) * 0.7 + float(gz) * 0.9) + (st1 > 0.5 ? 0.07 : -0.05);
          vec3 p1 = vec3((float(gx + 1) - 2.5) * 0.68, y1, (float(gz) - 1.5) * 0.68);
          vec3 rs = ray_seg(ro, rd, p0, p1);
          if (rs.z < hitT) {
            float linkOn = step(0.5, st0) * step(0.5, st1);
            vec3 col = mix(vec3(0.45, 0.14, 0.18), mix(stage_accent(), stage_accent2(), step(1.5, max(st0, st1))), linkOn);
            glow += col * volumetric_glow(rs.x, 0.009, 2.05) * mix(0.16, 0.52, linkOn);
          }
        }
        if (gz < 3) {
          float st2 = fetch32(u_dataA, s0 + 6);
          float y2 = -0.28 + 0.07 * sin(t * 1.5 + float(gx) * 0.7 + float(gz + 1) * 0.9) + (st2 > 0.5 ? 0.07 : -0.05);
          vec3 p2 = vec3((float(gx) - 2.5) * 0.68, y2, (float(gz + 1) - 1.5) * 0.68);
          vec3 rs = ray_seg(ro, rd, p0, p2);
          if (rs.z < hitT) {
            float linkOn = step(0.5, st0) * step(0.5, st2);
            vec3 col = mix(vec3(0.45, 0.14, 0.18), mix(stage_accent(), stage_accent2(), step(1.5, max(st0, st2))), linkOn);
            glow += col * volumetric_glow(rs.x, 0.009, 2.05) * mix(0.16, 0.48, linkOn);
          }
        }
      }
    }
  }
  return glow * stage_bloom();
}

vec3 shade_hit(vec3 p, vec3 n, vec3 rd, float mat, float aux, float distT) {
  vec3 keyL = stage_key_dir();
  vec3 rimL = stage_rim_dir();
  vec3 v = -rd;
  float ndl = max(dot(n, keyL), 0.0);
  float ndr = max(dot(n, rimL), 0.0);
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  vec3 hKey = normalize(keyL + v);
  float spec = pow(max(dot(n, hKey), 0.0), 56.0);
  float specTight = pow(max(dot(n, hKey), 0.0), 160.0);
  float fr = schlick_fresnel(ndv, 0.04);
  float ao = calc_ao(p, n);
  float t = stage_time();
  int st = int(stage_idx() + 0.5);

  vec3 col = vec3(0.0);

  if (mat < 1.5) {
    // Deep jet-obsidian mirror floor with crisp micro-grid & localized optical caustics
    vec2 g = abs(fract(p.xz * 0.65 - 0.5) - 0.5) / 0.018;
    float grid = 1.0 - clamp(min(g.x, g.y), 0.0, 1.0);
    float rad = length(p.xz);
    float fade = exp(-rad * 0.30);
    vec3 base = vec3(0.0035, 0.0045, 0.0075);
    col = base * (0.4 + 0.6 * ndl) * ao;
    col += mix(stage_accent2(), stage_accent(), 0.45) * grid * 0.045 * fade;

    if (st == 3) {
      float rip = pow(0.5 + 0.5 * sin(rad * 7.5 - t * 3.4), 10.0) * exp(-rad * 0.44);
      col += stage_accent() * rip * (0.28 + 0.52 * clamp(u_metrics.y, 0.0, 1.0));
    } else if (st == 0) {
      float ring = exp(-abs(rad - 2.02) * 5.5) * 0.14 + exp(-rad * 1.2) * 0.22;
      col += mix(stage_ok_col(), stage_accent(), u_metrics.x) * ring;
    } else if (st == 1) {
      float fan = exp(-abs(p.z) * 1.4) * smoothstep(-1.5, 2.2, p.x) * 0.16;
      col += mix(stage_accent(), vec3(1.0, 0.66, 0.18), smoothstep(-0.3, 1.4, p.x)) * fan * fade;
    } else {
      float diag = exp(-abs(p.x - p.z) * 4.5) * 0.12 * fade;
      col += stage_accent() * diag;
    }

    vec3 refl = reflect(rd, n);
    col += backdrop(refl) * fr * 0.65;
  } else if (mat < 2.5) {
    // Dark smoked brushed obsidian architectural plinth
    vec3 base = vec3(0.009, 0.011, 0.017);
    col = base * (0.35 + 0.95 * ndl) * ao;
    col += vec3(0.45, 0.58, 0.78) * spec * 0.32 + vec3(1.0, 0.92, 0.80) * specTight * 0.65;
    col += mix(stage_accent(), stage_accent2(), 0.5) * fr * 0.32;
    if (st == 2 && abs(n.y) > 0.7) {
      vec2 uvDeck = (p.xz + 1.46) / 2.92;
      if (uvDeck.x > 0.0 && uvDeck.x < 1.0 && uvDeck.y > 0.0 && uvDeck.y < 1.0) {
        vec2 cg = abs(fract(uvDeck * 5.0 - 0.5) - 0.5) / 0.022;
        float cgLine = 1.0 - clamp(min(cg.x, cg.y), 0.0, 1.0);
        float diag = smoothstep(0.018, 0.0, abs(uvDeck.x - uvDeck.y));
        col += vec3(0.22, 0.38, 0.62) * cgLine * 0.18 + stage_accent() * diag * 0.42;
      }
    }
  } else if (mat < 3.5) {
    // True translucent crystal glass prism / containment rings (refracted sky + chromatic Fresnel + caustic)
    vec3 refrDir = refract(rd, n, 1.0 / stage_ior());
    vec3 reflDir = reflect(rd, n);
    vec3 tint = (st == 1) ? vec3(0.24, 0.72, 1.0) : vec3(0.32, 0.78, 1.0);
    vec3 interior = backdrop(refrDir) * 2.2 + tint * (0.045 + 0.07 * ndl);
    vec3 reflection = backdrop(reflDir) * 1.5 + chromatic_glass(n, rd, tint, stage_ior()) * 0.52;
    col = mix(interior, reflection, clamp(fr * 1.4 + 0.14, 0.0, 0.92));
    col += vec3(1.0, 0.98, 0.94) * specTight * 2.1;
    col += mix(stage_accent(), stage_accent2(), 0.55) * pow(1.0 - ndv, 2.8) * 1.15;
    if (st == 1) {
      // Crisp spectral dispersion across the angled crystal facets + bright internal beam caustic
      float facetDisp = sin(p.y * 6.0 + p.x * 4.5 + p.z * 3.0 - t * 1.6) * 0.5 + 0.5;
      vec3 specCol = mix(vec3(0.12, 0.84, 1.0), vec3(1.0, 0.64, 0.14), facetDisp);
      col += specCol * pow(1.0 - ndv, 2.2) * 0.95;
      float beamCore = exp(-abs(p.y - 0.06) * 9.0) * exp(-abs(p.z) * 4.5);
      col += vec3(1.0, 0.92, 0.76) * beamCore * 1.15;
    }
  } else if (mat < 4.5) {
    // LDPC variable nodes: dark glossy obsidian-glass spheres with vibrant internal emissive core
    float conf = abs(aux);
    vec3 nodeCol = mix(vec3(1.0, 0.28, 0.08), mix(stage_accent2(), stage_ok_col(), clamp(aux * 0.5 + 0.5, 0.0, 1.0)), smoothstep(0.08, 0.55, conf));
    col = nodeCol * (0.08 + 0.38 * ndl) * ao;
    col += nodeCol * (0.18 + 0.95 * pow(1.0 - ndv, 1.8)) * (0.45 + 0.65 * conf);
    col += nodeCol * pow(ndv, 3.0) * 0.45 * conf;
    col += vec3(1.0, 0.97, 0.92) * specTight * 1.6;
  } else if (mat < 5.5) {
    // Check cubes / Polar channel shards / Fountain GF(2) crystals / Turbo APP bars
    vec3 cCol;
    float emit = 0.6;
    if (st == 0) {
      cCol = mix(vec3(1.0, 0.26, 0.08), stage_ok_col(), aux);
      emit = mix(1.15, 0.62, aux);
    } else if (st == 1) {
      cCol = mix(vec3(0.18, 0.80, 1.0), vec3(1.0, 0.72, 0.16), aux);
      emit = mix(0.55, 1.15, aux);
    } else if (st == 2) {
      cCol = mix(vec3(0.28, 0.65, 1.0), vec3(1.0, 0.72, 0.22), aux);
      emit = 0.65;
    } else {
      if (aux < 0.5) {
        cCol = vec3(0.65, 0.12, 0.18);
        emit = 0.28;
      } else if (aux < 1.5) {
        cCol = stage_accent();
        emit = 0.92;
      } else {
        cCol = stage_accent2();
        emit = 1.18;
      }
    }
    col = cCol * (0.08 + 0.34 * ndl) * ao;
    col += chromatic_glass(n, rd, cCol, stage_ior()) * 0.35;
    col += cCol * emit * (0.22 + 0.85 * pow(1.0 - ndv, 1.55));
    col += vec3(1.0, 0.97, 0.92) * specTight * 1.5;
  } else if (mat < 6.5) {
    // Faceted emissive energy core / convergence beacon / Soliton jewel droplet
    vec3 eCol;
    if (st == 0) eCol = mix(stage_ok_col(), vec3(1.0, 0.32, 0.06), aux);
    else if (st == 1) eCol = mix(stage_ok_col(), vec3(1.0, 0.56, 0.14), aux);
    else if (st == 2) eCol = mix(vec3(1.0, 0.74, 0.20), stage_ok_col(), aux);
    else eCol = (aux < 0.25) ? stage_accent() : ((aux < 0.75) ? stage_accent2() : stage_ok_col());
    col = eCol * (0.45 + 1.15 * pow(1.0 - ndv, 1.2) + 0.55 * ndl) + vec3(1.0, 0.94, 0.82) * specTight * 1.4;
  } else {
    // Translucent smoked frosted-glass EXIT tunnel walls (7 = copper-amber, 8 = cobalt-sapphire)
    vec3 tint = (mat < 7.5) ? vec3(1.0, 0.56, 0.14) : vec3(0.22, 0.64, 1.0);
    vec3 refrCol = backdrop(refract(rd, n, 1.0 / 1.42)) * 1.8;
    float edgeGlow = pow(1.0 - ndv, 2.2);
    float topBand = smoothstep(-0.35, 0.05, p.y);
    col = mix(refrCol + tint * 0.065, tint * 0.42 + chromatic_glass(n, rd, tint, 1.45) * 0.45, clamp(fr * 1.3 + 0.18, 0.0, 0.88));
    col += tint * (0.12 + 0.85 * edgeGlow + 0.25 * topBand);
    col += vec3(1.0, 0.96, 0.90) * specTight * 1.1;
  }

  col += stage_accent2() * pow(ndr, 3.5) * fr * 0.28;
  float fog = 1.0 - exp(-distT * distT * stage_mist_den() * 0.11);
  col = mix(col, backdrop(rd), clamp(fog, 0.0, 0.88));
  return col;
}

void main() {
  vec3 ro = stage_eye();
  vec3 rd = stage_ray_dir(v_uv);

  float t = 0.0;
  float hitMat = -1.0;
  float hitAux = 0.0;
  float minD = 1e5;

  int stNow = int(stage_idx() + 0.5);
  float stepK = (stNow == 2) ? 0.55 : 0.72;
  for (int i = 0; i < 104; i++) {
    vec3 p = ro + rd * t;
    vec3 h = map_scene(p);
    minD = min(minD, h.x);
    if (h.x < 0.0015) {
      hitMat = h.y;
      hitAux = h.z;
      break;
    }
    t += min(h.x * stepK, 0.38);
    if (t > 24.0) break;
  }

  vec3 hdr = backdrop(rd);
  float hitT = (hitMat > 0.0) ? t : 24.0;
  if (hitMat > 0.0) {
    vec3 p = ro + rd * t;
    vec3 n = calc_normal(p);
    hdr = shade_hit(p, n, rd, hitMat, hitAux, t);
  }

  hdr += mix(stage_accent(), stage_accent2(), 0.5) * exp(-minD * 22.0) * 0.042 * stage_bloom();
  hdr += stage_optics(ro, rd, hitT);

  fragColor = vec4(optical_finish(hdr, v_uv, stage_time()), 1.0);
}
`;

let wasm = null;
let memory = null;
let basePtr = 0;
let snapPtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;

let canvas = null;
let gl = null;
let glProg = null;
let ctx2d = null;
let uDataALoc = null;
let uDataBLoc = null;
let uDataCLoc = null;
let uMetricsLoc = null;

const stageBuf = new Float32Array(48);
const dataABuf = new Float32Array(32);
const dataBBuf = new Float32Array(32);
const dataCBuf = new Float32Array(32);
const metricsBuf = new Float32Array(4);

const cam = new SpringOrbitCamera(STAGE_CAMS[0]);
const audio = new TactileAudioEngine();

let sculptMode = false;
let isDragging = false;
let sculptU = 0.45;
let sculptV = 0.5;
let reducedMotion = false;
let simTime = 0;
let lastTs = 0;
let activeStage = 0;
let lastHudSyncMs = 0;

const gU32 = () => new Uint32Array(memory.buffer, basePtr, 64);
const gF32 = () => new Float32Array(memory.buffer, basePtr, 64);
const hex32 = (v) => "0x" + (v >>> 0).toString(16).padStart(8, "0");
const readUtf8 = (ptr, len) =>
  len ? new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, ptr, len)) : "";
const readSnap = () => (wasm && memory ? readUtf8(snapPtr, gU32()[G.SNAP_LEN]) || "{}" : '{"loading":true}');
const setText = (id, t) => { const e = $(id); if (e) e.textContent = t; };

function buildState() {
  if (!wasm || !memory) {
    return { loading: true, stage: activeStage, running: false, frame: 0 };
  }
  const snap = JSON.parse(readSnap());
  const u = gU32();
  const f = gF32();
  return {
    ...snap,
    stage: wasm.get_stage(),
    running: Boolean(u[G.RUN]),
    frame: u[G.FRAME],
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    renderer: glProg ? "webgl2" : "canvas2d",
    telemetry: {
      ldpc_init_syndrome: wasm.get_ldpc_init_syndrome(),
      ldpc_syndrome: wasm.get_ldpc_syndrome(),
      ldpc_iters: wasm.get_ldpc_iters(),
      ldpc_ber: Number(wasm.get_ldpc_ber().toFixed(4)),
      ldpc_raw_ber: Number(f[G.LDPC_RAW_BER].toFixed(4)),
      ldpc_mean_llr: Number(wasm.get_ldpc_mean_llr().toFixed(3)),
      polar_good: wasm.get_polar_good_count(),
      polar_bad: wasm.get_polar_bad_count(),
      polar_frac: Number(wasm.get_polar_polarized_frac().toFixed(4)),
      polar_sc_pm: Number(wasm.get_polar_sc_pm().toFixed(3)),
      polar_scl_pm: Number(wasm.get_polar_scl_pm().toFixed(3)),
      polar_sc_errors: wasm.get_polar_sc_errors(),
      polar_scl_errors: wasm.get_polar_scl_errors(),
      polar_crc_ok: u[G.POLAR_CRC_OK],
      turbo_ia: Number(wasm.get_turbo_ia().toFixed(4)),
      turbo_ie: Number(wasm.get_turbo_ie().toFixed(4)),
      turbo_ber: Number(wasm.get_turbo_ber().toFixed(4)),
      turbo_iters: wasm.get_turbo_iters(),
      turbo_tunnel_gap: Number(wasm.get_turbo_tunnel_gap().toFixed(4)),
      lt_peeled: wasm.get_lt_peeled_recovered(),
      lt_inact_recov: wasm.get_lt_inact_recovered(),
      lt_inactivated: wasm.get_lt_inactivated(),
      lt_overhead: Number(wasm.get_lt_overhead().toFixed(4)),
      lt_max_ripple: wasm.get_lt_max_ripple(),
      lt_exp_degree: Number(wasm.get_lt_exp_degree().toFixed(3)),
      slab_kib: u[G.SLAB_KIB],
    },
  };
}

function packStageData() {
  if (!wasm || !memory) return;
  const u = gU32();
  const f = gF32();
  const st = wasm.get_stage();
  dataABuf.fill(0);
  dataBBuf.fill(0);
  dataCBuf.fill(0);

  if (st === 0) {
    const postL = new Float32Array(memory.buffer, basePtr + OFF.LDPC_POST_LLR, 24);
    const chkSat = new Uint32Array(memory.buffer, basePtr + OFF.LDPC_CHK_SAT, 12);
    const syndT = new Float32Array(memory.buffer, basePtr + OFF.LDPC_SYND_T, 16);
    for (let i = 0; i < 24; i++) dataABuf[i] = postL[i];
    for (let c = 0; c < 12; c++) dataBBuf[c] = chkSat[c] ? 1.0 : 0.0;
    for (let k = 0; k < 16; k++) dataCBuf[k] = syndT[k] / 12.0;
    metricsBuf[0] = Math.min(1.0, wasm.get_ldpc_syndrome() / 12.0);
    metricsBuf[1] = wasm.get_ldpc_mean_llr() / 24.0;
    metricsBuf[2] = f[G.LDPC_EBN0] / 5.5;
    metricsBuf[3] = wasm.get_ldpc_ber();
  } else if (st === 1) {
    const zArr = new Float32Array(memory.buffer, basePtr + OFF.POLAR_Z, 32);
    const infoM = new Uint32Array(memory.buffer, basePtr + OFF.POLAR_INFO_MASK, 32);
    const pms = new Float32Array(memory.buffer, basePtr + OFF.POLAR_PM, 8);
    for (let i = 0; i < 32; i++) {
      dataABuf[i] = zArr[i];
      dataBBuf[i] = infoM[i] ? 1.0 : 0.0;
    }
    for (let p = 0; p < 8; p++) dataCBuf[p] = pms[p];
    metricsBuf[0] = wasm.get_polar_polarized_frac();
    metricsBuf[1] = (f[G.POLAR_EBN0] + 1.5) / 6.0;
    metricsBuf[2] = u[G.POLAR_CRC_OK] ? 1.0 : 0.0;
    metricsBuf[3] = u[G.POLAR_LIST];
  } else if (st === 2) {
    const appL = new Float32Array(memory.buffer, basePtr + OFF.TURBO_APP_LLR, 32);
    const exY = new Float32Array(memory.buffer, basePtr + OFF.TURBO_EXIT_Y, 16);
    const trA = new Float32Array(memory.buffer, basePtr + OFF.TURBO_TRAJ_IA, 16);
    const trE = new Float32Array(memory.buffer, basePtr + OFF.TURBO_TRAJ_IE, 16);
    for (let i = 0; i < 32; i++) dataABuf[i] = appL[i];
    for (let i = 0; i < 16; i++) dataBBuf[i] = exY[i];
    for (let k = 0; k < 12; k++) {
      dataCBuf[k * 2] = trA[k];
      dataCBuf[k * 2 + 1] = trE[k];
    }
    metricsBuf[0] = wasm.get_turbo_ia();
    metricsBuf[1] = wasm.get_turbo_ie();
    metricsBuf[2] = Math.min(12, Math.max(2, wasm.get_turbo_iters() * 2));
    metricsBuf[3] = wasm.get_turbo_ber() === 0 ? 1.0 : Math.max(0.0, wasm.get_turbo_tunnel_gap() * 3.0);
  } else {
    const symSt = new Uint32Array(memory.buffer, basePtr + OFF.LT_SYM_STATE, 24);
    const rip = new Float32Array(memory.buffer, basePtr + OFF.LT_RIPPLE, 32);
    const pmf = new Float32Array(memory.buffer, basePtr + OFF.LT_PMF, 16);
    for (let s = 0; s < 24; s++) dataABuf[s] = symSt[s];
    for (let i = 0; i < 16; i++) {
      dataBBuf[i] = rip[i * 2];
      dataCBuf[i] = pmf[i];
    }
    metricsBuf[0] = wasm.get_lt_inact_recovered() / 24.0;
    metricsBuf[1] = Math.min(1.0, wasm.get_lt_max_ripple() / 12.0);
    metricsBuf[2] = f[G.LT_OVERHEAD];
    metricsBuf[3] = wasm.get_lt_exp_degree() / 8.0;
  }
}

function syncHud() {
  if (!wasm || !memory) return;
  const u = gU32();
  const f = gF32();
  const st = wasm.get_stage();
  activeStage = st;

  for (let i = 0; i < 4; i++) {
    const btn = $("stage-" + i);
    if (!btn) continue;
    const on = i === st;
    btn.classList.toggle("is-active", on);
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", String(on));
    btn.setAttribute("tabindex", on ? "0" : "-1");
  }

  const runBtn = $("btn-run");
  if (runBtn) {
    const running = Boolean(u[G.RUN]);
    runBtn.textContent = running ? "PAUSE" : "RUN";
    runBtn.classList.toggle("is-on", !running);
  }

  const sculptBtn = $("btn-sculpt");
  if (sculptBtn) {
    sculptBtn.textContent = sculptMode ? "SCULPT" : "ORBIT";
    sculptBtn.classList.toggle("is-on", sculptMode);
  }
  if (canvas) canvas.classList.toggle("is-sculpt", sculptMode);

  const audioBtn = $("btn-audio");
  if (audioBtn) {
    audioBtn.textContent = audio.enabled ? "AUDIO ON" : "AUDIO";
    audioBtn.classList.toggle("is-on", audio.enabled);
  }

  if (st === 0) {
    const syn = wasm.get_ldpc_syndrome();
    setText("m0-k", "SYND");
    setText("m0-v", `${wasm.get_ldpc_init_syndrome()}→${syn}/12 · ${LDPC_ALGOS[u[G.LDPC_ALGO] % 4]}`);
    setText("m1-k", "BER");
    setText("m1-v", `${wasm.get_ldpc_ber().toFixed(3)} · |L|=${wasm.get_ldpc_mean_llr().toFixed(1)}`);
    setText("m2-k", "Eb/N0");
    setText("m2-v", `${f[G.LDPC_EBN0].toFixed(2)} dB · α=${f[G.LDPC_ALPHA].toFixed(2)}`);
  } else if (st === 1) {
    setText("m0-k", "POLAR");
    setText("m0-v", `${(wasm.get_polar_polarized_frac() * 100).toFixed(0)}% · ${wasm.get_polar_good_count()}G/${wasm.get_polar_bad_count()}F`);
    setText("m1-k", "CA-SCL");
    setText("m1-v", `L=${u[G.POLAR_LIST]} · PM ${wasm.get_polar_scl_pm().toFixed(1)} · ${u[G.POLAR_CRC_OK] ? "CRC ✓" : "MISS"}`);
    setText("m2-k", "Es/N0");
    setText("m2-v", `${f[G.POLAR_EBN0].toFixed(2)} dB · R=${f[G.POLAR_RATE].toFixed(2)}`);
  } else if (st === 2) {
    const gap = wasm.get_turbo_tunnel_gap();
    setText("m0-k", "EXIT");
    setText("m0-v", `I_A ${wasm.get_turbo_ia().toFixed(2)}→I_E ${wasm.get_turbo_ie().toFixed(2)} · ${TURBO_ALGOS[u[G.TURBO_ALGO] % 2]}`);
    setText("m1-k", "TUNNEL");
    setText("m1-v", `${gap >= 0 ? "+" : ""}${gap.toFixed(3)} · BER ${wasm.get_turbo_ber().toFixed(3)}`);
    setText("m2-k", "Eb/N0");
    setText("m2-v", `${f[G.TURBO_EBN0].toFixed(2)} dB · s=${f[G.TURBO_SCALE].toFixed(2)}`);
  } else {
    setText("m0-k", "RANK");
    setText("m0-v", `${wasm.get_lt_inact_recovered()}/24 · BP ${wasm.get_lt_peeled_recovered()} + GE ${wasm.get_lt_inactivated()}`);
    setText("m1-k", "RIPPLE");
    setText("m1-v", `pk ${wasm.get_lt_max_ripple()} · E[d]=${wasm.get_lt_exp_degree().toFixed(2)}`);
    setText("m2-k", "OVH");
    setText("m2-v", `+${Math.round(f[G.LT_OVERHEAD] * 100)}% · c=${f[G.LT_SOLITON_C].toFixed(2)}`);
  }
  setText("m3-k", "WASM");
  setText("m3-v", `${importCount} IMP · ${(wasmBytes / 1024).toFixed(1)} KB · ${hex32(wasm.get_hash()).slice(0, 6)}`);
}

function selectStage(idx, silent = false) {
  const s = Math.max(0, Math.min(3, Number(idx) || 0));
  if (wasm) wasm.set_stage(s);
  activeStage = s;
  cam.transitionTo(STAGE_CAMS[s]);
  if (!silent) audio.modeSwell(s);
  syncHud();
}

function applySculpt(u, v) {
  sculptU = u;
  sculptV = v;
  if (!wasm) return;
  const st = wasm.get_stage();
  if (st === 0) {
    wasm.set_param(1, +(u * 5.5).toFixed(2));
    wasm.set_param(3, +(0.5 + v * 0.5).toFixed(2));
  } else if (st === 1) {
    wasm.set_param(4, +(-1.5 + u * 6.0).toFixed(2));
    wasm.set_param(6, +(0.38 + v * 0.37).toFixed(2));
  } else if (st === 2) {
    wasm.set_param(7, +(-0.5 + u * 4.5).toFixed(2));
    wasm.set_param(9, +(0.5 + v * 0.5).toFixed(2));
  } else {
    wasm.set_param(10, +(u * 0.5).toFixed(2));
    wasm.set_param(11, +(0.03 + v * 0.27).toFixed(2));
  }
  audio.sculptPing(u, 0.35 + 0.65 * v);
  syncHud();
}

function renderFallback2D(w, h, timeS) {
  if (!ctx2d) return;
  const g = ctx2d.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  g.addColorStop(0, "#121a28");
  g.addColorStop(1, "#06080c");
  ctx2d.fillStyle = g;
  ctx2d.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.52;
  const r = Math.min(w, h) * 0.28;
  ctx2d.save();
  ctx2d.globalCompositeOperation = "lighter";

  if (activeStage === 0) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + timeS * 0.15;
      const vx = cx + Math.cos(a) * r;
      const vy = cy + Math.sin(a) * r * 0.65;
      const cIdx = (i * 5 + 1) % 12;
      const ca = (cIdx / 12) * Math.PI * 2 - timeS * 0.1;
      const kx = cx + Math.cos(ca) * r * 0.52;
      const ky = cy + Math.sin(ca) * r * 0.34;
      const sat = dataBBuf[cIdx] > 0.5;
      ctx2d.strokeStyle = sat ? "rgba(68,229,160,0.34)" : "rgba(255,94,26,0.48)";
      ctx2d.lineWidth = 1.5;
      ctx2d.beginPath();
      ctx2d.moveTo(vx, vy);
      ctx2d.lineTo(kx, ky);
      ctx2d.stroke();
      ctx2d.fillStyle = dataABuf[i] >= 0 ? "#44e5a0" : "#ff5e1a";
      ctx2d.beginPath();
      ctx2d.arc(vx, vy, 5, 0, Math.PI * 2);
      ctx2d.fill();
    }
  } else if (activeStage === 1) {
    ctx2d.strokeStyle = "rgba(180,235,255,0.75)";
    ctx2d.lineWidth = 3;
    ctx2d.beginPath();
    ctx2d.moveTo(cx - r * 1.3, cy);
    ctx2d.lineTo(cx - r * 0.18, cy);
    ctx2d.stroke();
    for (let i = 0; i < 32; i++) {
      const isInfo = dataBBuf[i] > 0.5;
      const ang = ((i / 31) - 0.5) * 1.1;
      ctx2d.strokeStyle = isInfo ? "rgba(255,190,85,0.52)" : "rgba(77,226,255,0.36)";
      ctx2d.lineWidth = isInfo ? 2.2 : 1.2;
      ctx2d.beginPath();
      ctx2d.moveTo(cx, cy);
      ctx2d.lineTo(cx + Math.cos(ang) * r * 1.25, cy + Math.sin(ang) * r * 1.1);
      ctx2d.stroke();
    }
  } else if (activeStage === 2) {
    const sz = r * 1.45;
    const x0 = cx - sz * 0.5;
    const y0 = cy + sz * 0.48;
    ctx2d.strokeStyle = "rgba(255,174,64,0.75)";
    ctx2d.lineWidth = 2.5;
    ctx2d.beginPath();
    for (let i = 0; i < 16; i++) {
      const px = x0 + (i / 15) * sz;
      const py = y0 - dataBBuf[i] * sz;
      if (i === 0) ctx2d.moveTo(px, py); else ctx2d.lineTo(px, py);
    }
    ctx2d.stroke();
    ctx2d.strokeStyle = "rgba(96,170,255,0.75)";
    ctx2d.beginPath();
    for (let i = 0; i < 16; i++) {
      const px = x0 + dataBBuf[i] * sz;
      const py = y0 - (i / 15) * sz;
      if (i === 0) ctx2d.moveTo(px, py); else ctx2d.lineTo(px, py);
    }
    ctx2d.stroke();
  } else {
    for (let s = 0; s < 24; s++) {
      const gx = s % 6;
      const gz = Math.floor(s / 6);
      const sx = cx + (gx - 2.5) * (r * 0.36);
      const sy = cy + (gz - 1.5) * (r * 0.28);
      const st = dataABuf[s];
      ctx2d.fillStyle = st === 1 ? "#44e5a0" : (st === 2 ? "#ffbe55" : "#ff5e4d");
      ctx2d.beginPath();
      ctx2d.arc(sx, sy, st > 0 ? 7 : 4, 0, Math.PI * 2);
      ctx2d.fill();
    }
  }
  ctx2d.restore();
}

function resize() {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(320, Math.floor(window.innerWidth * dpr));
  const h = Math.max(240, Math.floor(window.innerHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  if (gl) gl.viewport(0, 0, w, h);
}

function renderFrame(dt) {
  if (!canvas) return;
  const drift = reducedMotion || isDragging ? 0.0 : 0.045;
  const basis = cam.step(dt, simTime, drift);
  packStageData();

  if (gl && glProg) {
    const preset = STAGE_PRESETS[activeStage] || STAGE_PRESETS[0];
    packStageUniforms(stageBuf, basis, cam, preset, {
      width: canvas.width,
      height: canvas.height,
      timeS: simTime,
      stageIdx: activeStage,
      sculptU,
      sculptV,
      extra: [metricsBuf[0], metricsBuf[1], metricsBuf[2], metricsBuf[3]],
    });
    gl.useProgram(glProg.program);
    gl.uniform4fv(uDataALoc, dataABuf);
    gl.uniform4fv(uDataBLoc, dataBBuf);
    gl.uniform4fv(uDataCLoc, dataCBuf);
    gl.uniform4fv(uMetricsLoc, metricsBuf);
    glProg.draw(stageBuf);
  } else {
    renderFallback2D(canvas.width, canvas.height, simTime);
  }
}

function mcpCall(req) {
  const id = req && req.id !== undefined ? req.id : 1;
  const method = req && req.method ? req.method : "";
  if (method === "initialize") {
    if (wasm) wasm.mcp_exec(1, 0, 0);
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        serverInfo: { name: "web_channel_code", version: "0.2.0" },
        capabilities: { tools: {} },
      },
    };
  }
  if (method === "tools/list") {
    if (wasm) wasm.mcp_exec(2, 0, 0);
    return {
      jsonrpc: "2.0",
      id,
      result: {
        tools: [
          { name: "get_state", description: "Return deterministic Studio #85 Channel Coding snapshot and telemetry." },
          { name: "set_stage", description: "Set stage (0=LDPC BP, 1=Polar CA-SCL, 2=Turbo EXIT/BCJR, 3=Fountain LT/Raptor)." },
          { name: "set_param", description: "Set parameter pid (0..12) to val." },
          { name: "reset", description: "Reset parameters to deterministic seed defaults." },
        ],
      },
    };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (wasm) {
      if (p.name === "set_stage") selectStage(Number(a.stage || 0), true);
      else if (p.name === "set_param") { wasm.set_param(Number(a.pid || 0), Number(a.val || 0)); syncHud(); }
      else if (p.name === "reset") { wasm.reset(); syncHud(); }
      else wasm.mcp_exec(6, 0, 0);
    }
    return {
      jsonrpc: "2.0",
      id,
      result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] },
    };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

function wireControls() {
  for (let i = 0; i < 4; i++) {
    const btn = $("stage-" + i);
    if (!btn) continue;
    btn.addEventListener("click", () => selectStage(i));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = (i + 1) % 4;
        selectStage(next);
        $("stage-" + next)?.focus();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prev = (i + 3) % 4;
        selectStage(prev);
        $("stage-" + prev)?.focus();
      }
    });
  }

  $("btn-sculpt")?.addEventListener("click", () => {
    sculptMode = !sculptMode;
    audio.chime(sculptMode ? 0.72 : 0.42, 0.0);
    syncHud();
  });

  $("btn-run")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_run(gU32()[G.RUN] ? 0 : 1);
    audio.chime(gU32()[G.RUN] ? 0.85 : 0.30, 0.0);
    syncHud();
  });

  $("btn-reset")?.addEventListener("click", () => {
    if (wasm) {
      wasm.reset();
      if (reducedMotion) wasm.set_run(0);
    }
    cam.transitionTo(STAGE_CAMS[activeStage]);
    audio.chime(0.65, 0.0);
    syncHud();
  });

  $("btn-audio")?.addEventListener("click", () => {
    audio.toggle();
    syncHud();
  });

  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key >= "1" && e.key <= "4") selectStage(Number(e.key) - 1);
    else if (e.key === " ") {
      e.preventDefault();
      $("btn-run")?.click();
    } else if (e.key === "r" || e.key === "R") {
      $("btn-reset")?.click();
    } else if (e.key === "s" || e.key === "S") {
      $("btn-sculpt")?.click();
    } else if (e.key === "m" || e.key === "M") {
      $("btn-audio")?.click();
    }
  });

  bindOpticalControls(canvas, cam, {
    isSculptMode: () => sculptMode,
    onSculpt: (u, v) => applySculpt(u, v),
    onDragState: (dragging) => {
      isDragging = dragging;
      $("hud-bottom")?.classList.toggle("is-dimmed", dragging);
    },
  });
}

function tick(ts) {
  const dt = lastTs ? Math.min(0.05, Math.max(0.008, (ts - lastTs) / 1000)) : 0.016;
  lastTs = ts;
  if (wasm) {
    wasm.step(dt);
    if (!reducedMotion && gU32()[G.RUN]) simTime += dt;
    if (ts - lastHudSyncMs > 180) {
      lastHudSyncMs = ts;
      syncHud();
    }
  }
  renderFrame(dt);
  requestAnimationFrame(tick);
}

function initRenderer() {
  canvas = $("stage");
  if (!canvas) return;
  try {
    gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (gl) {
      glProg = createOpticalQuadProgram(gl, FRAGMENT_BODY);
      uDataALoc = glProg.uniform("u_dataA[0]");
      uDataBLoc = glProg.uniform("u_dataB[0]");
      uDataCLoc = glProg.uniform("u_dataC[0]");
      uMetricsLoc = glProg.uniform("u_metrics");
    }
  } catch (err) {
    console.warn("WebGL2 optical fallback:", err);
    gl = null;
    glProg = null;
  }
  if (!glProg) ctx2d = canvas.getContext("2d");
}

async function boot() {
  initRenderer();
  resize();
  window.addEventListener("resize", resize);

  window.__bloodmagic = {
    call: mcpCall,
    getState: buildState,
    snapshot: buildState,
    set_stage: (s) => { selectStage(s, true); return wasm ? wasm.get_stage() : activeStage; },
    set_mode: (s) => { selectStage(s, true); return wasm ? wasm.get_stage() : activeStage; },
    set_param: (pid, val) => { const r = wasm ? wasm.set_param(Number(pid), Number(val)) : 0; syncHud(); return r; },
    set_run: (r) => { const v = wasm ? wasm.set_run(Number(r)) : 0; syncHud(); return v; },
    reset: () => { const v = wasm ? wasm.reset() : 0; cam.transitionTo(STAGE_CAMS[activeStage]); syncHud(); return v; },
    mcp_exec: (op, arg, val) => { const v = wasm ? wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)) : 0; syncHud(); return v; },
    exports: null,
  };

  try {
    const resp = await fetch("./channel_code.wasm");
    if (!resp.ok) throw new Error("HTTP " + resp.status + " fetching channel_code.wasm");
    const buf = await resp.arrayBuffer();
    wasmBytes = buf.byteLength;
    const mod = new WebAssembly.Module(buf);
    importCount = WebAssembly.Module.imports(mod).length;
    const { instance } = await WebAssembly.instantiate(buf, {});
    wasm = instance.exports;
    memory = wasm.memory;
    exportCount = Object.keys(wasm).length;
    wasm.init(8500);
    basePtr = wasm.get_base_ptr();
    snapPtr = wasm.get_snap_ptr();
    window.__bloodmagic.exports = wasm;

    const query = new URLSearchParams(location.search);
    const rawStage = query.has("stage") ? query.get("stage") : query.get("mode");
    const qStage = rawStage !== null ? Number(rawStage) : 0;
    if (Number.isInteger(qStage) && qStage >= 0 && qStage < STAGES.length) {
      wasm.set_stage(qStage);
      activeStage = qStage;
      cam.yaw = cam.tYaw = STAGE_CAMS[qStage].yaw;
      cam.pitch = cam.tPitch = STAGE_CAMS[qStage].pitch;
      cam.dist = cam.tDist = STAGE_CAMS[qStage].dist;
      cam.target = [...STAGE_CAMS[qStage].target];
      cam.tTarget = [...STAGE_CAMS[qStage].target];
    }

    reducedMotion = query.has("reduced")
      ? query.get("reduced") === "1"
      : matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
    if (reducedMotion) wasm.set_run(0);

    wireControls();
    syncHud();
    renderFrame(0.016);
    requestAnimationFrame(tick);
  } catch (err) {
    const el = $("boot-err");
    if (el) {
      el.style.display = "block";
      el.textContent = "Boot failure: " + String(err);
    }
  }
}

boot();
