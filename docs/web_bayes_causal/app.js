// SPDX-License-Identifier: MIT
// Bayes & Causal — Full-Bleed WebGL2 GLSL ES 3.00 3D Optical Instrument
// Built lib-first on ../shared/{optical_stage.js, lumen_hud.css, tactile_audio.js}
// Powered by zero-import freestanding Blood WASM (./web_bayes_causal.wasm)

import {
  OPTICAL_PRESETS,
  SpringOrbitCamera,
  packStageUniforms,
  createOpticalQuadProgram,
  bindOpticalControls,
} from "../shared/optical_stage.js";
import { TactileAudioEngine } from "../shared/tactile_audio.js";

const OFF = {
  KF_TRUE: 3400 * 4,
  KF_EKF: 3448 * 4,
  KF_UKF: 3496 * 4,
  KF_RTS: 3544 * 4,
  PF_CLOUD: 3592 * 4,
  CP_SERIES: 3688 * 4,
  CP_LO: 3736 * 4,
  CP_HI: 3784 * 4,
  CP_RL: 3832 * 4,
  CP_CUTS: 3880 * 4,
  HMC_PTS: 3888 * 4,
  HMC_DH: 4016 * 4,
  HMC_CHAINS: 4048 * 4,
  DAG_INFO: 4056 * 4,
  DAG_EDGES: 4064 * 4,
};

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12,
  KF_NOISE: 16, KF_NONLIN: 17, CP_HAZARD: 18, CP_PENALTY: 19,
  HMC_EPS: 20, HMC_TARGET: 21, DAG_GRAPH: 22, DAG_CONF: 23, DAG_COND: 24,
  KF_EKF_RMSE: 32, KF_UKF_RMSE: 33, KF_RTS_RMSE: 34, KF_RTS_GAIN: 35,
  KF_PF_ESS: 36, KF_PF_RESAMPLES: 37, KF_PF_BIMODAL: 38, KF_UKF_GAIN: 39,
  CP_BOCPD_PEAK: 40, CP_PELT_COUNT: 41, CP_PELT_COST: 42, CP_PELT_PRUNED: 43,
  CP_CONF_COV: 44, CP_CONF_WIDTH: 45, CP_HW_RMSE: 46, CP_MAX_RL: 47,
  HMC_DH_MEAN: 48, HMC_ACCEPT: 49, HMC_ESS_GRAD: 50, RWMH_ESS_GRAD: 51,
  HMC_GAIN: 52, HMC_RHAT: 53, HMC_DIV: 54, HMC_TREE_AVG: 55,
  DAG_DSEP: 56, DAG_TRUE_ATE: 57, DAG_NAIVE_ATE: 58, DAG_BD_ATE: 59,
  DAG_IPW_ATE: 60, DAG_AIPW_ATE: 61, DAG_BD_VALID: 62, DAG_PARADOX: 63,
};

const MODES = ["ukf_pf_rts", "bocpd_pelt", "hmc_nuts", "causal_dag"];
const GRAPHS = ["CHAIN", "FORK", "COLLIDER", "M-BIAS", "SIMPSON", "FRONTDOOR"];
const GRAPH_NODES = [
  ["X", "Y", "M"],
  ["X", "Y", "Z"],
  ["X", "Y", "C"],
  ["X", "Y", "M", "U1", "U2"],
  ["X", "Y", "Z"],
  ["X", "Y", "M", "U"],
];

const DAG_3D_LAYOUTS = [
  [[-1.55, 0.12, 0.12], [1.55, 0.12, -0.12], [0.0, 0.44, -0.18]],
  [[-1.48, -0.05, 0.28], [1.48, -0.05, -0.20], [0.0, 1.05, -0.15]],
  [[-1.45, 0.78, 0.18], [1.45, 0.78, -0.18], [0.0, -0.22, 0.10]],
  [[-1.55, -0.10, 0.25], [1.55, -0.10, -0.20], [0.0, 0.22, 0.08], [-1.05, 1.08, -0.25], [1.05, 1.08, -0.25]],
  [[-1.48, -0.06, 0.24], [1.48, -0.06, -0.18], [0.0, 1.06, -0.12]],
  [[-1.62, -0.08, 0.22], [1.62, -0.08, -0.18], [0.0, -0.02, 0.24], [0.0, 1.12, -0.22]],
];

const STAGE_CAM = [
  { yaw: 0.62, pitch: 0.50, dist: 6.15, target: [0.0, -0.10, 0.0], preset: OPTICAL_PRESETS.cryoPrism, hint: "DRAG ORBIT · SHIFT+DRAG NOISE/TURN · SCROLL ZOOM · 1–4" },
  { yaw: 0.42, pitch: 0.44, dist: 6.05, target: [0.0, 0.02, 0.0], preset: OPTICAL_PRESETS.obsidianAmber, hint: "DRAG ORBIT · SHIFT+DRAG HAZARD/PELT β · SCROLL ZOOM · 1–4" },
  { yaw: 0.46, pitch: 0.54, dist: 5.75, target: [0.0, -0.06, 0.0], preset: OPTICAL_PRESETS.voidGold, hint: "DRAG ORBIT · SHIFT+DRAG LEAPFROG ε · V TARGET · 1–4" },
  { yaw: 0.16, pitch: 0.28, dist: 5.85, target: [0.0, 0.04, 0.0], preset: OPTICAL_PRESETS.biolumCyan, hint: "DRAG ORBIT · SHIFT+DRAG CONFOUNDING γ · V GRAPH · Z COND · 1–4" },
];

const FRAGMENT_BODY = `
uniform vec4 u_metrics[4];
uniform vec4 u_bufA[16];
uniform vec4 u_bufB[16];
uniform vec4 u_bufC[16];

const float PI = 3.14159265359;

vec3 ray_seg_dist(vec3 ro, vec3 rd, vec3 a, vec3 b) {
  vec3 u = rd;
  vec3 v = b - a;
  vec3 w = ro - a;
  float a0 = dot(u, u);
  float b0 = dot(u, v);
  float c0 = dot(v, v);
  float d0 = dot(u, w);
  float e0 = dot(v, w);
  float D = max(a0 * c0 - b0 * b0, 1e-6);
  float tc = clamp((a0 * e0 - b0 * d0) / D, 0.0, 1.0);
  vec3 q = a + v * tc;
  float sc = max(0.0, dot(q - ro, rd));
  return vec3(length((ro + rd * sc) - q), sc, tc);
}

vec2 ray_pt_dist(vec3 ro, vec3 rd, vec3 pt) {
  float t = max(0.0, dot(pt - ro, rd));
  return vec2(length((ro + rd * t) - pt), t);
}

float sd_cylinder_round(vec3 p, float r, float h, float bev) {
  vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r - bev, h - bev);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - bev;
}

float sd_octa(vec3 p, float s) {
  p = abs(p);
  return (p.x + p.y + p.z - s) * 0.57735027;
}

vec3 chamber_env(vec3 rd, int st) {
  float y = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 bot = vec3(0.0018, 0.0024, 0.0045);
  vec3 top = st == 0 ? vec3(0.004, 0.011, 0.022)
           : st == 1 ? vec3(0.012, 0.006, 0.012)
           : st == 2 ? vec3(0.011, 0.007, 0.018)
                     : vec3(0.003, 0.012, 0.016);
  vec3 col = mix(bot, top, smoothstep(0.05, 0.95, y));
  float horiz = exp(-abs(rd.y + 0.05) * 7.5);
  vec3 neb = mix(stage_accent(), stage_accent2(), 0.5);
  col += neb * horiz * 0.026;
  float keyH = pow(max(dot(rd, stage_key_dir()), 0.0), 28.0);
  float rimH = pow(max(dot(rd, stage_rim_dir()), 0.0), 18.0);
  col += vec3(1.0, 0.80, 0.55) * keyH * 0.09 + stage_accent2() * rimH * 0.06;
  return col;
}

// =========================================================================
// STAGE 0: UKF / SIR-PF / RTS — RADAR PLINTH + FRESNEL ELLIPSOID + GOLD RTS
// =========================================================================
vec3 kf_lift(vec2 p, float idx01, float scaleY) {
  float arc = sin(idx01 * PI);
  return vec3(p.x, -0.44 + scaleY * (0.24 + 0.52 * arc) + 0.06 * sin(p.x * 1.5 + p.y), p.y);
}

vec2 map_s0(vec3 p) {
  float dPlinth = sd_cylinder_round(p - vec3(0.0, -0.74, 0.0), 2.08, 0.11, 0.032);
  float dRim = sd_torus(p - vec3(0.0, -0.628, 0.0), vec2(2.05, 0.018));
  float dSubRim = sd_torus(p - vec3(0.0, -0.84, 0.0), vec2(2.08, 0.012));
  float dCore = sd_cylinder_round(p - vec3(0.0, -0.54, 0.0), 0.085, 0.10, 0.018);
  float dTip = sd_sphere(p - vec3(0.0, -0.40, 0.0), 0.048);
  vec2 res = vec2(dPlinth, 1.0);
  if (dRim < res.x) res = vec2(dRim, 2.0);
  if (dSubRim < res.x) res = vec2(dSubRim, 2.5);
  if (dCore < res.x) res = vec2(dCore, 3.0);
  if (dTip < res.x) res = vec2(dTip, 4.0);
  return res;
}

vec3 norm_s0(vec3 p) {
  vec2 e = vec2(0.0022, -0.0022);
  return normalize(e.xyy * map_s0(p + e.xyy).x + e.yyx * map_s0(p + e.yyx).x +
                   e.yxy * map_s0(p + e.yxy).x + e.xxx * map_s0(p + e.xxx).x);
}

vec3 render_stage0(vec3 ro, vec3 rd, float time_s) {
  vec3 col = chamber_env(rd, 0);
  float maxT = 18.0;

  // Subtle deep abyss reflection plane below plinth
  if (rd.y < -0.01) {
    float tf = (-0.86 - ro.y) / rd.y;
    if (tf > 0.1 && tf < 18.0) {
      vec3 pf = ro + rd * tf;
      float r = length(pf.xz);
      float halo = exp(-abs(r - 2.08) * 3.8) * 0.18;
      col += vec3(0.14, 0.65, 0.92) * halo * exp(-tf * 0.08);
    }
  }

  float t = 0.0;
  float hitM = -1.0;
  for (int i = 0; i < 68; i++) {
    vec3 p = ro + rd * t;
    vec2 h = map_s0(p);
    if (h.x < 0.0018) { hitM = h.y; break; }
    t += h.x * 0.92;
    if (t > maxT) break;
  }

  if (hitM > 0.0) {
    maxT = t;
    vec3 p = ro + rd * t;
    vec3 n = norm_s0(p);
    float ndl = max(dot(n, stage_key_dir()), 0.0);
    float ndr = max(dot(n, stage_rim_dir()), 0.0);
    float ndv = max(dot(n, -rd), 0.0);
    float fr = schlick_fresnel(ndv, 0.05);
    vec3 refl = chamber_env(reflect(rd, n), 0);
    vec3 spec = vec3(0.95, 0.98, 1.0) * pow(max(dot(reflect(rd, n), stage_key_dir()), 0.0), 64.0) * 0.65;

    if (hitM < 1.5) {
      float r = length(p.xz);
      float ang = atan(p.z, p.x);
      vec3 base = vec3(0.005, 0.009, 0.016);
      if (n.y > 0.72) {
        float rings = smoothstep(0.016, 0.0, abs(fract(r / 0.52 + 0.5) - 0.5) * 0.52) * step(r, 1.98);
        float ticks = smoothstep(0.011, 0.0, abs(fract(ang / (PI / 6.0) + 0.5) - 0.5) * r) * step(0.24, r) * step(r, 1.96);
        float sweepA = fract((ang + time_s * 0.85) / (2.0 * PI));
        float sweep = exp(-sweepA * 7.5) * step(r, 2.00);
        float sweepEdge = smoothstep(0.014, 0.0, sweepA) * step(r, 2.00);
        vec3 cyan = vec3(0.14, 0.86, 1.0);
        vec3 gold = vec3(1.0, 0.62, 0.14);
        base += cyan * (rings * 0.58 + ticks * 0.18 + sweep * 0.22) + gold * sweepEdge * 1.15;
      }
      col = base * (0.65 + 0.65 * ndl) + refl * fr * 1.3 + spec * 0.45 + vec3(0.16, 0.82, 1.0) * ndr * fr * 0.35;
    } else if (hitM < 2.8) {
      vec3 rimCol = (hitM < 2.2) ? vec3(0.20, 0.86, 1.0) : vec3(1.0, 0.55, 0.12);
      col = rimCol * (0.45 + 0.85 * ndl) + refl * 0.6 + spec * 0.8;
    } else if (hitM < 3.5) {
      col = vec3(0.03, 0.05, 0.08) * (0.4 + ndl) + refl * fr + spec * 0.6;
    } else {
      col = vec3(1.0, 0.62, 0.16) * (2.2 + 0.5 * sin(time_s * 3.0)) + vec3(0.4, 0.94, 1.0) * fr;
    }
    col = mix(col, stage_mist_col() * 0.25, 1.0 - exp(-t * stage_mist_den() * 0.55));
  }

  vec2 bDist = ray_pt_dist(ro, rd, vec3(0.0, -0.40, 0.0));
  if (bDist.y < maxT + 0.15) {
    col += vec3(1.0, 0.58, 0.14) * volumetric_glow(bDist.x, 0.045, 2.3) * 0.95;
  }

  // Live WASM Trajectories: Molten-Gold RTS Smoother, Cryo-Cyan UKF, Crimson EKF Drift
  vec3 prevRts = kf_lift(u_bufA[0].xy, 0.0, 1.0);
  vec3 prevUkf = kf_lift(u_bufA[0].zw, 0.0, 0.86);
  vec3 prevEkf = kf_lift(u_bufB[0].xy, 0.0, 0.68);
  float pulsePos = fract(time_s * 0.28);

  for (int i = 1; i < 16; i++) {
    float f = float(i) / 15.0;
    vec3 curRts = kf_lift(u_bufA[i].xy, f, 1.0);
    vec3 curUkf = kf_lift(u_bufA[i].zw, f, 0.86);
    vec4 ekPair = u_bufB[i >> 1];
    vec2 ekXY = ((i & 1) == 0) ? ekPair.xy : ekPair.zw;
    vec3 curEkf = kf_lift(ekXY, f, 0.68);

    // Molten-gold RTS smoother curve
    vec3 dR = ray_seg_dist(ro, rd, prevRts, curRts);
    if (dR.y < maxT + 0.08) {
      float segU = (float(i - 1) + dR.z) / 15.0;
      float pulse = exp(-pow(abs(segU - pulsePos) * 7.5, 2.0));
      float core = volumetric_glow(dR.x, 0.013, 2.55);
      float halo = volumetric_glow(dR.x, 0.068, 2.05);
      vec3 goldCore = mix(vec3(1.0, 0.44, 0.04), vec3(1.0, 0.88, 0.36), clamp(core * 0.85 + pulse, 0.0, 1.0));
      col += goldCore * (core * 1.45 + pulse * core * 1.65) + vec3(1.0, 0.42, 0.05) * halo * 0.28;
    }

    // Cryo-cyan UKF track
    vec3 dU = ray_seg_dist(ro, rd, prevUkf, curUkf);
    if (dU.y < maxT + 0.08) {
      float core = volumetric_glow(dU.x, 0.009, 2.55);
      float halo = volumetric_glow(dU.x, 0.040, 2.15);
      col += vec3(0.14, 0.90, 1.0) * (core * 0.88 + halo * 0.16);
    }

    // Crimson-coral EKF drift ghost
    vec3 dE = ray_seg_dist(ro, rd, prevEkf, curEkf);
    if (dE.y < maxT + 0.08) {
      col += vec3(1.0, 0.24, 0.30) * volumetric_glow(dE.x, 0.007, 2.6) * 0.58;
    }

    if ((i & 3) == 0) {
      vec3 baseP = vec3(curRts.x, -0.63, curRts.z);
      vec3 dT = ray_seg_dist(ro, rd, baseP, curRts);
      if (dT.y < maxT + 0.04) {
        col += vec3(1.0, 0.58, 0.14) * volumetric_glow(dT.x, 0.005, 2.7) * 0.30;
      }
    }

    prevRts = curRts;
    prevUkf = curUkf;
    prevEkf = curEkf;
  }

  // Translucent Fresnel UKF Covariance Ellipsoid centered cleanly on live UKF head
  vec3 ellC = kf_lift(u_bufA[10].zw, 10.0 / 15.0, 0.92) + vec3(0.0, 0.12, 0.0);
  float ukfRmse = clamp(u_metrics[0].y, 0.12, 1.5);
  float kfNoise = clamp(u_metrics[0].x, 0.05, 1.5);
  vec3 ellRad = vec3(0.28 + ukfRmse * 0.28, 0.22 + kfNoise * 0.18, 0.34 + ukfRmse * 0.32);
  vec3 oc = (ro - ellC) / ellRad;
  vec3 rdE = rd / ellRad;
  float A = dot(rdE, rdE);
  float B = dot(oc, rdE);
  float C = dot(oc, oc) - 1.0;
  float disc = B * B - A * C;
  if (disc > 0.0) {
    float sq = sqrt(disc);
    float t0 = (-B - sq) / A;
    float t1 = (-B + sq) / A;
    if (t1 > 0.05 && t0 < maxT) {
      float tf = max(t0, 0.05);
      vec3 pf = ro + rd * tf;
      vec3 nf = normalize((pf - ellC) / (ellRad * ellRad));
      vec3 pb = ro + rd * min(t1, maxT);
      vec3 nb = normalize((pb - ellC) / (ellRad * ellRad));
      float thickness = clamp((min(t1, maxT) - tf) * 0.85, 0.0, 1.5);

      vec3 glassFront = chromatic_glass(nf, rd, vec3(0.16, 0.88, 1.0), stage_ior());
      vec3 glassBack = chromatic_glass(-nb, rd, vec3(1.0, 0.56, 0.14), stage_ior());
      vec3 locF = (pf - ellC) / ellRad;
      float latLine = smoothstep(0.036, 0.0, abs(fract(locF.y * 2.5) - 0.5));
      float lonLine = smoothstep(0.036, 0.0, abs(fract(atan(locF.z, locF.x) / (PI * 0.5) + time_s * 0.12) - 0.5));
      float ndv = clamp(dot(nf, -rd), 0.0, 1.0);
      float fres = schlick_fresnel(ndv, 0.06);
      vec3 spec = vec3(1.0, 0.94, 0.85) * pow(max(dot(reflect(rd, nf), stage_key_dir()), 0.0), 64.0) * 1.45;

      col = mix(col, col * vec3(0.75, 0.90, 1.08) + glassBack * 0.30, 0.28 * clamp(thickness, 0.2, 1.0));
      col += glassFront * (0.28 + 1.15 * fres) + spec + vec3(0.32, 0.96, 1.0) * (latLine + lonLine) * (0.18 + 0.44 * fres);
    }
  }

  for (int s = 0; s < 6; s++) {
    vec3 dir = s == 0 ? vec3(1,0,0) : s == 1 ? vec3(-1,0,0) : s == 2 ? vec3(0,1,0) : s == 3 ? vec3(0,-1,0) : s == 4 ? vec3(0,0,1) : vec3(0,0,-1);
    vec3 sp = ellC + dir * ellRad * 1.04;
    vec2 sd = ray_pt_dist(ro, rd, sp);
    if (sd.y < maxT + 0.2) {
      col += vec3(0.55, 0.98, 1.0) * volumetric_glow(sd.x, 0.018, 2.6) * 1.25;
    }
  }

  // Twinkling SIR-PF Particle Constellation (32 live WASM particles with bimodal sparkle)
  for (int i = 0; i < 16; i++) {
    vec4 pair = u_bufC[i];
    for (int k = 0; k < 2; k++) {
      float idx = float(i * 2 + k);
      float xv = (k == 0) ? pair.x : pair.z;
      float wv = (k == 0) ? pair.y : pair.w;
      float ang = idx * 2.39996 + time_s * 0.12;
      float rad = 0.45 + 1.25 * (0.35 + 0.65 * abs(xv));
      vec3 pp = vec3(cos(ang) * rad, 0.42 + wv * 0.72 + 0.14 * sin(time_s * 1.8 + idx * 1.3), sin(ang) * rad * 0.82);
      vec2 pd = ray_pt_dist(ro, rd, pp);
      if (pd.y < maxT + 0.2) {
        float tw = 0.55 + 0.45 * sin(time_s * 4.5 + idx * 2.9);
        float core = volumetric_glow(pd.x, 0.010 + wv * 0.012, 2.85);
        float aura = volumetric_glow(pd.x, 0.048 + wv * 0.024, 2.15);
        vec3 pCol = (xv >= 0.0 || ((i + k) & 1) == 0 && wv > 0.55) ? vec3(1.0, 0.66, 0.18) : vec3(0.24, 0.90, 1.0);
        col += mix(pCol, vec3(1.0, 0.98, 0.92), core) * core * (1.2 + 0.9 * wv) * tw + pCol * aura * 0.26 * tw;
      }
    }
  }

  return col;
}

// =========================================================================
// STAGE 1: BOCPD / PELT — OBSIDIAN WAVEFIELD + AMBER LASER CURTAINS + CONFORMAL RIBBON
// =========================================================================
vec4 sample_cp(float u01) {
  float s = clamp(u01, 0.0, 1.0) * 31.0;
  int i0 = int(floor(s));
  int i1 = min(31, i0 + 1);
  float f = fract(s);
  f = f * f * (3.0 - 2.0 * f);
  vec4 a = (i0 < 16) ? u_bufA[i0] : u_bufC[i0 - 16];
  vec4 b = (i1 < 16) ? u_bufA[i1] : u_bufC[i1 - 16];
  return mix(a, b, f);
}

float cp_wave_h(vec2 xz, float time_s) {
  float u01 = clamp((xz.x + 2.20) / 4.40, 0.0, 1.0);
  vec4 d = sample_cp(u01);
  float ser = d.x;
  float rl = d.w;
  float zN = clamp((xz.y + 1.32) / 2.64, 0.0, 1.0);
  float ridgeRL = rl * 0.95 * exp(-pow((zN - 0.34) * 2.35, 2.0));
  float ridgeSer = (0.34 + ser * 0.56) * exp(-pow((zN - 0.70) * 2.45, 2.0));
  float ripple = 0.038 * sin(xz.x * 5.2 - time_s * 1.4) * cos(xz.y * 4.6);
  float edgeFade = smoothstep(1.34, 1.08, abs(xz.y)) * smoothstep(2.24, 1.98, abs(xz.x));
  return -0.68 + (ridgeRL + ridgeSer + ripple) * edgeFade;
}

float map_s1(vec3 p, float time_s) {
  float boxB = sd_box(p - vec3(0.0, -0.35, 0.0), vec3(2.22, 0.65, 1.34));
  float h = cp_wave_h(p.xz, time_s);
  float surf = (p.y - h) * 0.68;
  float slab = max(boxB, surf);
  float base = sd_box(p - vec3(0.0, -0.82, 0.0), vec3(2.30, 0.14, 1.42)) - 0.022;
  return min(slab, base);
}

vec3 norm_s1(vec3 p, float time_s) {
  vec2 e = vec2(0.004, -0.004);
  return normalize(e.xyy * map_s1(p + e.xyy, time_s) + e.yyx * map_s1(p + e.yyx, time_s) +
                   e.yxy * map_s1(p + e.yxy, time_s) + e.xxx * map_s1(p + e.xxx, time_s));
}

vec3 render_stage1(vec3 ro, vec3 rd, float time_s) {
  vec3 col = chamber_env(rd, 1);
  float maxT = 18.0;

  float t = 0.0;
  bool hit = false;
  for (int i = 0; i < 82; i++) {
    vec3 p = ro + rd * t;
    float d = map_s1(p, time_s);
    if (d < 0.0020) { hit = true; break; }
    t += d * 0.85;
    if (t > maxT) break;
  }

  int nCuts = int(u_metrics[0].x + 0.5);

  if (hit) {
    maxT = t;
    vec3 p = ro + rd * t;
    vec3 n = norm_s1(p, time_s);
    float ndl = max(dot(n, stage_key_dir()), 0.0);
    float ndr = max(dot(n, stage_rim_dir()), 0.0);
    float ndv = max(dot(n, -rd), 0.0);
    float fr = schlick_fresnel(ndv, 0.07);
    vec3 refl = chamber_env(reflect(rd, n), 1);

    float contour = smoothstep(0.036, 0.0, abs(fract((p.y + 0.72) * 6.5) - 0.5));
    float gridZ = smoothstep(0.018, 0.0, abs(fract(p.z * 2.2) - 0.5)) * 0.25;
    vec3 obsidian = vec3(0.006, 0.008, 0.014) * (0.5 + 0.9 * ndl) + refl * fr * 1.4;
    vec3 spec = vec3(1.0, 0.76, 0.48) * pow(max(dot(reflect(rd, n), stage_key_dir()), 0.0), 64.0) * 1.15;
    vec3 vein = mix(vec3(0.14, 0.84, 1.0), vec3(1.0, 0.50, 0.12), smoothstep(-0.35, 0.30, p.y));
    obsidian += vein * (contour * 0.44 + gridZ * 0.16) + vec3(1.0, 0.42, 0.10) * ndr * fr * 0.48;

    for (int k = 0; k < 6; k++) {
      if (k >= nCuts) break;
      float xc = (k < 4) ? u_bufB[0][k] : u_bufB[1][k - 4];
      float dx = abs(p.x - xc);
      obsidian += vec3(1.0, 0.44, 0.06) * exp(-dx * 12.0) * 1.25;
    }
    col = mix(obsidian + spec, stage_mist_col() * 0.25, 1.0 - exp(-t * stage_mist_den() * 0.5));
  }

  // Floating Conformal Prediction Ribbon (smooth cyan glass band + white-gold observed spline)
  if (abs(rd.z) > 1e-4) {
    float tz = (0.14 - ro.z) / rd.z;
    if (tz > 0.1 && tz < maxT) {
      vec3 pr = ro + rd * tz;
      if (abs(pr.x) < 2.20) {
        float u01 = (pr.x + 2.20) / 4.40;
        vec4 d = sample_cp(u01);
        float ySer = 0.52 + d.x * 0.44;
        float yLo  = 0.52 + d.y * 0.44;
        float yHi  = 0.52 + d.z * 0.44;
        if (pr.y >= yLo - 0.035 && pr.y <= yHi + 0.035) {
          float inside = smoothstep(yLo - 0.015, yLo + 0.015, pr.y) * smoothstep(yHi + 0.015, yHi - 0.015, pr.y);
          float edges = exp(-abs(pr.y - yLo) * 48.0) + exp(-abs(pr.y - yHi) * 48.0);
          float serLine = exp(-abs(pr.y - ySer) * 58.0);
          float scan = 0.78 + 0.22 * sin(pr.x * 28.0 - time_s * 3.0);
          col += vec3(0.14, 0.88, 1.0) * (inside * 0.16 * scan + edges * 0.85);
          col += vec3(1.0, 0.94, 0.74) * serLine * 1.65;
        }
      }
    }
  }

  // Glowing Amber PELT Exact-DP Laser Curtains slicing through the obsidian wavefield
  if (abs(rd.x) > 1e-4) {
    for (int k = 0; k < 6; k++) {
      if (k >= nCuts) break;
      float xc = (k < 4) ? u_bufB[0][k] : u_bufB[1][k - 4];
      float tx = (xc - ro.x) / rd.x;
      if (tx > 0.1 && tx < maxT + 0.08) {
        vec3 pc = ro + rd * tx;
        if (abs(pc.z) < 1.36 && pc.y > -0.78 && pc.y < 1.34) {
          float wh = cp_wave_h(pc.xz, time_s);
          float above = smoothstep(wh - 0.08, wh + 0.04, pc.y);
          float seam = exp(-abs(pc.y - wh) * 18.0);
          float topBar = exp(-abs(pc.y - 1.30) * 32.0);
          float zFade = smoothstep(1.36, 1.14, abs(pc.z));
          float beamScan = 0.65 + 0.35 * sin(pc.z * 24.0 + time_s * 4.0 + float(k));
          float edgeRim = smoothstep(1.20, 1.35, abs(pc.z));
          vec3 amber = mix(vec3(1.0, 0.34, 0.04), vec3(1.0, 0.86, 0.36), clamp(seam + topBar, 0.0, 1.0));
          col += amber * zFade * (above * (0.20 * beamScan + edgeRim * 0.55) + seam * 1.75 + topBar * 1.05);
        }
      }
    }
    float xPeak = u_metrics[0].y;
    float tp = (xPeak - ro.x) / rd.x;
    if (tp > 0.1 && tp < maxT + 0.05) {
      vec3 pp = ro + rd * tp;
      if (abs(pp.z) < 1.34 && pp.y > -0.68 && pp.y < 1.22) {
        float wh = cp_wave_h(pp.xz, time_s);
        float seam = exp(-abs(pp.y - wh) * 20.0);
        float zFade = smoothstep(1.34, 1.05, abs(pp.z));
        col += vec3(0.22, 0.96, 0.86) * zFade * (0.08 + seam * 0.85);
      }
    }
  }

  return col;
}

// =========================================================================
// STAGE 2: HMC / NUTS — REFRACTIVE SMOKED-GLASS BANANA VALLEY + FIERY LEAPFROG ORBITS
// =========================================================================
float hmc_potential(vec2 xz, float targetMode) {
  if (targetMode < 0.5) {
    float u = xz.x * 1.08;
    float v = xz.y * 1.12 - 0.52 * (u * u - 1.18);
    return 0.16 * u * u + 0.82 * v * v;
  }
  float u = (xz.x + xz.y) * 0.7071;
  float v = (xz.y - xz.x) * 0.7071;
  return 0.14 * u * u + 1.75 * v * v;
}

float hmc_surface_y(vec2 xz, float targetMode) {
  float e = hmc_potential(xz, targetMode);
  return -0.78 + 1.32 * (1.0 - exp(-e * 0.78));
}

float map_s2(vec3 p, float targetMode) {
  float h = hmc_surface_y(p.xz, targetMode);
  float shell = abs(p.y - h) - 0.032;
  float disc = length(p.xz) - 2.18;
  float bowl = max(shell * 0.65, disc);
  float rim = sd_torus(p - vec3(0.0, 0.50, 0.0), vec2(2.18, 0.018));
  return min(bowl, rim);
}

vec3 norm_s2(vec3 p, float targetMode) {
  vec2 e = vec2(0.0030, -0.0030);
  return normalize(e.xyy * map_s2(p + e.xyy, targetMode) + e.yyx * map_s2(p + e.yyx, targetMode) +
                   e.yxy * map_s2(p + e.yxy, targetMode) + e.xxx * map_s2(p + e.xxx, targetMode));
}

vec3 hmc_pt3(int idx, float targetMode) {
  vec4 pair = u_bufA[idx >> 1];
  vec2 q = ((idx & 1) == 0) ? pair.xy : pair.zw;
  vec2 xz = vec2(clamp(q.x * 0.68, -1.95, 1.95), clamp((q.y - 0.45) * 0.68, -1.95, 1.95));
  float y = hmc_surface_y(xz, targetMode) + 0.10;
  return vec3(xz.x, y, xz.y);
}

vec3 hmc_orbit_pt(float s01, float lane, float targetMode, float eps, float time_s) {
  float ang = s01 * 2.0 * PI + time_s * (0.42 + 0.12 * lane);
  vec2 xz;
  if (targetMode < 0.5) {
    float u = 1.62 * sin(ang);
    float osc = (0.16 + 0.45 * eps) * cos(ang * (2.0 + lane));
    float v = 0.52 * (u * u - 1.18) + osc;
    xz = vec2(u / 1.08, v / 1.12);
  } else {
    float u = 1.68 * sin(ang);
    float v = (0.20 + 0.40 * eps) * cos(ang * (2.0 + lane));
    xz = vec2((u - v) * 0.7071, (u + v) * 0.7071);
  }
  float r = length(xz);
  if (r > 1.95) xz *= 1.95 / r;
  return vec3(xz.x, hmc_surface_y(xz, targetMode) + 0.095 + 0.03 * lane, xz.y);
}

vec3 render_stage2(vec3 ro, vec3 rd, float time_s) {
  vec3 col = chamber_env(rd, 2);
  float targetMode = u_metrics[0].x;
  float hmcEps = clamp(u_metrics[0].y, 0.04, 0.55);
  float divCount = u_metrics[0].w;
  float maxT = 18.0;

  // Deep reflective obsidian caustic floor beneath the smoked-glass valley
  if (rd.y < -0.01) {
    float tf = (-1.04 - ro.y) / rd.y;
    if (tf > 0.1 && tf < 18.0) {
      vec3 pf = ro + rd * tf;
      float r = length(pf.xz);
      float e = hmc_potential(pf.xz, targetMode);
      float caustic = exp(-e * 1.55) * smoothstep(2.5, 0.4, r);
      float grid = smoothstep(0.018, 0.0, abs(fract(pf.x * 1.5) - 0.5)) + smoothstep(0.018, 0.0, abs(fract(pf.z * 1.5) - 0.5));
      vec3 fl = vec3(0.004, 0.005, 0.011)
              + vec3(1.0, 0.45, 0.08) * caustic * 0.28
              + vec3(0.24, 0.40, 0.85) * grid * 0.055 * smoothstep(3.2, 0.6, r);
      col = mix(col, fl, exp(-tf * 0.08));
    }
  }

  float t = 0.0;
  bool hit = false;
  for (int i = 0; i < 84; i++) {
    vec3 p = ro + rd * t;
    float d = map_s2(p, targetMode);
    if (d < 0.0020) { hit = true; break; }
    t += d * 0.82;
    if (t > maxT) break;
  }

  if (hit) {
    maxT = t;
    vec3 p = ro + rd * t;
    vec3 n = norm_s2(p, targetMode);
    if (dot(n, rd) > 0.0) n = -n;
    float ndl = max(dot(n, stage_key_dir()), 0.0);
    float ndv = clamp(dot(n, -rd), 0.0, 1.0);
    float fr = schlick_fresnel(ndv, 0.05);
    float e = hmc_potential(p.xz, targetMode);

    // True dark refractive smoked-glass with luminous gold iso-potential contours
    vec3 smokeTint = mix(vec3(0.06, 0.11, 0.26), vec3(0.32, 0.18, 0.09), smoothstep(0.0, 2.4, e));
    vec3 glass = chromatic_glass(n, rd, smokeTint, stage_ior());
    vec3 refl = chamber_env(reflect(rd, n), 2);
    float iso = smoothstep(0.036, 0.0, abs(fract(e * 1.15) - 0.5)) * smoothstep(5.0, 0.15, e);
    float troughGlow = exp(-e * 2.1);
    vec3 spec = vec3(1.0, 0.86, 0.62) * pow(max(dot(reflect(rd, n), stage_key_dir()), 0.0), 72.0) * 1.5;

    vec3 surfCol = glass * (0.45 + 0.75 * ndl) + refl * fr * 1.4 + spec
                 + vec3(1.0, 0.68, 0.22) * iso * 0.55
                 + vec3(1.0, 0.36, 0.06) * troughGlow * 0.32;
    col = mix(col * vec3(0.68, 0.72, 0.86), surfCol, 0.26 + 0.64 * fr);
  }

  // Fiery Symplectic Leapfrog Hamiltonian Orbits sweeping smoothly inside the banana canyon
  vec3 prev0 = hmc_orbit_pt(0.0, 0.0, targetMode, hmcEps, time_s);
  vec3 prev1 = hmc_orbit_pt(0.0, 1.0, targetMode, hmcEps, time_s);
  float cometU = fract(time_s * 0.32);

  for (int i = 1; i <= 24; i++) {
    float f = float(i) / 24.0;
    vec3 cur0 = hmc_orbit_pt(f, 0.0, targetMode, hmcEps, time_s);
    vec3 cur1 = hmc_orbit_pt(f, 1.0, targetMode, hmcEps, time_s);
    float dh = u_bufB[(i & 15) >> 2][i & 3];

    vec3 d0 = ray_seg_dist(ro, rd, prev0, cur0);
    if (d0.y < maxT + 1.8) {
      float occ = (d0.y < maxT + 0.06) ? 1.0 : 0.62;
      float segU = (float(i - 1) + d0.z) / 24.0;
      float comet = exp(-pow(min(abs(segU - cometU), 1.0 - abs(segU - cometU)) * 7.0, 2.0));
      float core = volumetric_glow(d0.x, 0.015, 2.45);
      float halo = volumetric_glow(d0.x, 0.075, 2.0);
      vec3 fireCol = (dh > 0.65 || divCount > 2.0)
        ? mix(vec3(1.0, 0.30, 0.08), vec3(1.0, 0.12, 0.36), clamp(dh * 0.5, 0.0, 1.0))
        : mix(vec3(1.0, 0.36, 0.04), vec3(1.0, 0.90, 0.44), clamp(core * 0.75 + comet, 0.0, 1.0));
      col += fireCol * occ * (core * 1.65 + comet * core * 2.1) + vec3(1.0, 0.36, 0.05) * occ * halo * 0.32;
    }

    vec3 d1 = ray_seg_dist(ro, rd, prev1, cur1);
    if (d1.y < maxT + 1.8) {
      float occ = (d1.y < maxT + 0.06) ? 1.0 : 0.55;
      float core = volumetric_glow(d1.x, 0.009, 2.55);
      col += vec3(0.32, 0.78, 1.0) * occ * core * 0.65;
    }

    prev0 = cur0;
    prev1 = cur1;
  }

  // Real live WASM HMC posterior sample orbs glowing along the curved energy trough
  for (int i = 0; i < 32; i++) {
    vec3 pt = hmc_pt3(i, targetMode);
    vec2 pd = ray_pt_dist(ro, rd, pt);
    if (pd.y < maxT + 1.8) {
      float occ = (pd.y < maxT + 0.08) ? 1.0 : 0.52;
      float tw = 0.75 + 0.25 * sin(time_s * 3.8 + float(i) * 2.1);
      float core = volumetric_glow(pd.x, 0.014, 2.7);
      float aura = volumetric_glow(pd.x, 0.052, 2.1);
      vec3 orbCol = (i < 16) ? vec3(1.0, 0.72, 0.22) : vec3(0.36, 0.84, 1.0);
      col += (mix(orbCol, vec3(1.0, 0.96, 0.85), core) * core * 1.15 + orbCol * aura * 0.22) * occ * tw;
    }
  }

  return col;
}

// =========================================================================
// STAGE 3: PEARL do(X) — FLOATING CRYSTAL CAUSAL DAG + SEVERED CONFOUNDER + AIPW BRIDGE
// =========================================================================
vec2 map_s3(vec3 p, float time_s, int nNodes) {
  float dMin = 1e5;
  float mat = -1.0;

  for (int i = 0; i < 5; i++) {
    if (i >= nNodes) break;
    vec4 nd = u_bufA[i];
    vec3 c = nd.xyz + vec3(0.0, 0.06 * sin(time_s * 1.4 + float(i) * 1.7), 0.0);
    vec3 q = p - c;
    float a = time_s * 0.35 + float(i) * 0.9;
    float ca = cos(a), sa = sin(a);
    q.xz = mat2(ca, -sa, sa, ca) * q.xz;
    float r = (i < 2) ? 0.31 : 0.26;
    // Crisp faceted diamond crystal
    float crystal = max(sd_octa(q, r * 1.48), sd_sphere(q, r * 1.08));
    if (crystal < dMin) { dMin = crystal; mat = float(i); }

    // Intervention do(X) halo ring around X (i==0), or Conditioned Z lock ring
    if (i == 0 || nd.w >= 9.5) {
      vec3 qr = p - c;
      float ra = time_s * 0.5 + float(i);
      qr.yz = mat2(cos(0.45), -sin(0.45), sin(0.45), cos(0.45)) * qr.yz;
      float tr = sd_torus(qr, vec2(r * 1.46, 0.018));
      if (tr < dMin) { dMin = tr; mat = (nd.w >= 9.5) ? 20.0 : 21.0; }
    }
  }

  // 5 Glowing 3D ATE Prism Columns along front stage (True, Naive, Backdoor, IPW, AIPW)
  for (int b = 0; b < 5; b++) {
    float val = (b < 4) ? u_bufA[14][b] : u_bufA[15].x;
    float hBar = clamp(abs(val) * 0.22, 0.08, 0.56);
    float sgn = (val >= 0.0) ? 1.0 : -1.0;
    vec3 bp = vec3(-1.12 + float(b) * 0.56, -0.88 + sgn * hBar * 0.5, 1.18);
    float db = sd_box(p - bp, vec3(0.095, hBar * 0.5, 0.095)) - 0.014;
    if (db < dMin) { dMin = db; mat = 30.0 + float(b); }
  }

  return vec2(dMin, mat);
}

vec3 norm_s3(vec3 p, float time_s, int nNodes) {
  vec2 e = vec2(0.0022, -0.0022);
  return normalize(e.xyy * map_s3(p + e.xyy, time_s, nNodes).x + e.yyx * map_s3(p + e.yyx, time_s, nNodes).x +
                   e.yxy * map_s3(p + e.yxy, time_s, nNodes).x + e.xxx * map_s3(p + e.xxx, time_s, nNodes).x);
}

vec3 dag_node_pos(int idx, float time_s) {
  vec4 nd = u_bufA[idx];
  return nd.xyz + vec3(0.0, 0.06 * sin(time_s * 1.4 + float(idx) * 1.7), 0.0);
}

vec3 render_stage3(vec3 ro, vec3 rd, float time_s) {
  vec3 col = chamber_env(rd, 3);
  int nNodes = int(u_metrics[0].x + 0.5);
  int nEdges = int(u_metrics[0].y + 0.5);
  float paradox = u_metrics[0].w;
  float maxT = 18.0;

  // Semi-transparent obsidian glass zero-plane (reveals negative Simpson Naive prism piercing underneath!)
  float floorT = 18.0;
  vec3 floorCol = vec3(0.0);
  if (rd.y < -0.005) {
    float tf = (-0.88 - ro.y) / rd.y;
    if (tf > 0.1 && tf < 18.0) {
      floorT = tf;
      vec3 pf = ro + rd * tf;
      float r = length(pf.xz);
      float rings = smoothstep(0.016, 0.0, abs(fract(r * 0.85) - 0.5)) * smoothstep(3.8, 0.5, r);
      float grid = smoothstep(0.014, 0.0, abs(fract(pf.x) - 0.5)) + smoothstep(0.014, 0.0, abs(fract(pf.z) - 0.5));
      floorCol = vec3(0.004, 0.009, 0.014)
               + vec3(0.18, 0.92, 0.70) * rings * 0.20
               + vec3(0.16, 0.60, 0.84) * grid * 0.05 * smoothstep(3.8, 0.4, r);
      float bridgeRefl = exp(-pow(pf.z * 1.35, 2.0)) * smoothstep(1.9, 0.2, abs(pf.x));
      floorCol += mix(vec3(0.16, 0.94, 0.64), vec3(1.0, 0.68, 0.16), (pf.x + 1.6) / 3.2) * bridgeRefl * 0.24;
      // Glowing crimson ring around Naive Simpson prism at x=-0.56, z=1.18 when paradox active
      if (paradox > 0.5) {
        float dPar = length(pf.xz - vec2(-0.56, 1.18));
        floorCol += vec3(1.0, 0.18, 0.24) * exp(-abs(dPar - 0.18) * 16.0) * 1.2;
      }
      col = mix(col, floorCol, exp(-tf * 0.07) * 0.78);
    }
  }

  float t = 0.0;
  float hitM = -1.0;
  for (int i = 0; i < 76; i++) {
    vec3 p = ro + rd * t;
    vec2 h = map_s3(p, time_s, nNodes);
    if (h.x < 0.0018) { hitM = h.y; break; }
    t += h.x * 0.86;
    if (t > maxT) break;
  }

  if (hitM >= 0.0) {
    maxT = t;
    vec3 p = ro + rd * t;
    vec3 n = norm_s3(p, time_s, nNodes);
    float ndl = max(dot(n, stage_key_dir()), 0.0);
    float ndr = max(dot(n, stage_rim_dir()), 0.0);
    float ndv = clamp(dot(n, -rd), 0.0, 1.0);
    float fr = schlick_fresnel(ndv, 0.08);
    vec3 refl = chamber_env(reflect(rd, n), 3);
    vec3 spec = vec3(1.0, 0.98, 0.92) * pow(max(dot(reflect(rd, n), stage_key_dir()), 0.0), 96.0) * 2.2;
    vec3 rimSpec = vec3(0.55, 0.95, 1.0) * pow(max(dot(reflect(rd, n), stage_rim_dir()), 0.0), 32.0) * 0.85;

    if (hitM < 10.0) {
      int idx = int(hitM + 0.5);
      vec3 deepTint = (idx == 0) ? vec3(0.06, 0.42, 0.34)
                    : (idx == 1) ? vec3(0.46, 0.28, 0.05)
                                 : vec3(0.12, 0.22, 0.48);
      vec3 hiTint = (idx == 0) ? vec3(0.18, 1.0, 0.74)
                  : (idx == 1) ? vec3(1.0, 0.76, 0.18)
                               : vec3(0.38, 0.68, 1.0);
      vec3 glass = chromatic_glass(n, rd, deepTint, 1.68);
      vec3 nc = dag_node_pos(idx, time_s);
      float coreSpark = exp(-length(p - nc) * 6.5);
      vec3 crystalCol = glass * (0.45 + 0.75 * ndl) + refl * fr * 1.4 + hiTint * (fr * 0.95 + ndr * 0.35 + coreSpark * 1.35) + spec + rimSpec;
      col = mix(col * 0.45, crystalCol, 0.76 + 0.22 * fr);
    } else if (hitM < 25.0) {
      vec3 rCol = (hitM < 20.5) ? vec3(1.0, 0.36, 0.12) : vec3(0.22, 1.0, 0.74);
      col = rCol * (1.2 + 0.8 * ndl) + spec * 0.8;
    } else {
      int b = int(hitM - 30.0 + 0.5);
      vec3 bCol = (b == 0) ? vec3(0.18, 0.86, 1.0)
                : (b == 1) ? ((paradox > 0.5) ? vec3(1.0, 0.16, 0.24) : vec3(1.0, 0.56, 0.16))
                : (b == 2) ? vec3(0.18, 0.92, 0.60)
                : (b == 3) ? vec3(1.0, 0.72, 0.18)
                           : vec3(0.34, 1.0, 0.54);
      vec3 glass = chromatic_glass(n, rd, bCol * 0.35, 1.52);
      float underFloor = (t > floorT) ? 0.58 : 1.0;
      float capGlow = smoothstep(0.65, 0.98, abs(n.y)) * 0.75;
      vec3 pCol = glass * (0.55 + 0.75 * ndl) + bCol * (0.28 + fr * 0.95 + capGlow) + spec * 0.9;
      col = mix(col * 0.35, pCol, 0.84 * underFloor);
    }
  }

  // Jewel pinpoint core glow & soft atmospheric halo on each crystal node
  for (int i = 0; i < 5; i++) {
    if (i >= nNodes) break;
    vec3 nc = dag_node_pos(i, time_s);
    vec2 nd = ray_pt_dist(ro, rd, nc);
    if (nd.y < maxT + 0.45) {
      vec3 glowCol = (i == 0) ? vec3(0.16, 0.98, 0.72)
                   : (i == 1) ? vec3(1.0, 0.72, 0.16)
                              : vec3(0.32, 0.64, 1.0);
      col += glowCol * (volumetric_glow(nd.x, 0.045, 2.5) * 0.65 + volumetric_glow(nd.x, 0.18, 2.2) * 0.30);
    }
  }

  // Causal DAG Edges + Laser-Severed Confounder Edge (do(X) surgical slice!)
  for (int e = 0; e < 8; e++) {
    if (e >= nEdges) break;
    vec4 ed = u_bufA[6 + e];
    int ia = int(ed.x + 0.5);
    int ib = int(ed.y + 0.5);
    float kind = ed.z;
    vec3 pa = dag_node_pos(ia, time_s);
    vec3 pb = dag_node_pos(ib, time_s);

    if (kind > 0.5 && kind < 1.5) {
      vec3 cutPt = mix(pa, pb, 0.52);
      vec3 stubA = mix(pa, pb, 0.44);
      vec3 stubB = mix(pa, pb, 0.60);

      vec3 dTop = ray_seg_dist(ro, rd, pa, stubA);
      if (dTop.y < maxT + 0.3) {
        col += vec3(0.48, 0.42, 1.0) * volumetric_glow(dTop.x, 0.016, 2.4) * 1.15;
      }
      vec3 dBot = ray_seg_dist(ro, rd, stubB, pb);
      if (dBot.y < maxT + 0.3) {
        float flicker = 0.32 + 0.28 * sin(time_s * 14.0);
        col += vec3(1.0, 0.18, 0.26) * volumetric_glow(dBot.x, 0.012, 2.5) * flicker;
      }

      // Surgical crimson-gold laser blade & shockwave sparks slicing Z -> X
      vec3 edgeDir = normalize(pb - pa);
      vec3 slashDir = normalize(cross(edgeDir, vec3(0.0, 0.18, 1.0)));
      vec3 dSlash = ray_seg_dist(ro, rd, cutPt - slashDir * 0.54, cutPt + slashDir * 0.54);
      if (dSlash.y < maxT + 0.5) {
        float core = volumetric_glow(dSlash.x, 0.014, 2.35);
        float halo = volumetric_glow(dSlash.x, 0.095, 2.0);
        col += mix(vec3(1.0, 0.14, 0.20), vec3(1.0, 0.94, 0.68), core) * core * 2.5 + vec3(1.0, 0.18, 0.24) * halo * 0.62;
      }
      vec2 spk = ray_pt_dist(ro, rd, cutPt);
      if (spk.y < maxT + 0.5) {
        col += vec3(1.0, 0.56, 0.22) * volumetric_glow(spk.x, 0.062, 2.3) * (1.25 + 0.35 * sin(time_s * 9.0));
      }
    } else if (kind < 1.5) {
      vec3 dE = ray_seg_dist(ro, rd, pa, pb);
      if (dE.y < maxT + 0.3) {
        float pulse = exp(-pow(fract(dE.z - time_s * 0.45) * 4.5, 2.0));
        float core = volumetric_glow(dE.x, 0.013, 2.45);
        float halo = volumetric_glow(dE.x, 0.052, 2.1);
        col += vec3(0.28, 0.78, 1.0) * (core * 1.05 + pulse * core * 1.2 + halo * 0.18);
      }
    }
  }

  // Radiant Emerald-Gold AIPW Causal Bridge arching from X to Y
  vec3 pX = dag_node_pos(0, time_s);
  vec3 pY = dag_node_pos(1, time_s);
  float aipwMag = clamp(abs(u_bufA[15].x), 0.35, 2.5);
  float archH = 0.36 + 0.14 * aipwMag;
  vec3 bPrev = pX;
  for (int s = 1; s <= 12; s++) {
    float f = float(s) / 12.0;
    vec3 bCur = mix(pX, pY, f) + vec3(0.0, -sin(f * PI) * archH, 0.16 * sin(f * PI));
    vec3 dB = ray_seg_dist(ro, rd, bPrev, bCur);
    if (dB.y < maxT + 0.4) {
      float segU = (float(s - 1) + dB.z) / 12.0;
      float stream = 0.55 + 0.45 * sin(segU * 14.0 - time_s * 4.8);
      float pulse = exp(-pow(fract(segU - time_s * 0.42) * 5.0, 2.0));
      float core = volumetric_glow(dB.x, 0.018, 2.4);
      float halo = volumetric_glow(dB.x, 0.092, 2.0);
      vec3 bridgeCol = mix(vec3(0.14, 0.96, 0.64), vec3(1.0, 0.72, 0.14), segU);
      vec3 hotCol = mix(bridgeCol, vec3(1.0, 0.98, 0.82), clamp(core * 0.7 + pulse * 0.6, 0.0, 1.0));
      col += hotCol * core * (1.45 + 0.85 * stream + pulse * 1.6) + bridgeCol * halo * 0.34;
    }
    bPrev = bCur;
  }

  return col;
}

void main() {
  vec3 ro = stage_eye();
  vec3 rd = stage_ray_dir(v_uv);
  float time_s = stage_time();
  int st = int(stage_idx() + 0.5);

  vec3 hdr = (st == 0) ? render_stage0(ro, rd, time_s)
           : (st == 1) ? render_stage1(ro, rd, time_s)
           : (st == 2) ? render_stage2(ro, rd, time_s)
                       : render_stage3(ro, rd, time_s);

  fragColor = vec4(optical_finish(hdr, v_uv, time_s), 1.0);
}
`;

// =========================================================================
// DOM & Runtime State
// =========================================================================
const canvas = document.getElementById("stage");
const modeBtns = Array.from(document.querySelectorAll(".mode-btn"));
const btnVariant = document.getElementById("btn-variant");
const btnCond = document.getElementById("btn-cond");
const btnSculpt = document.getElementById("btn-sculpt");
const btnAudio = document.getElementById("btn-audio");
const btnPause = document.getElementById("btn-pause");
const btnReset = document.getElementById("btn-reset");
const hudBottom = document.getElementById("hud-bottom");
const hudHint = document.getElementById("hud-hint");
const errToast = document.getElementById("err-toast");

const setText = (id, t) => { const e = document.getElementById(id); if (e) e.textContent = t; };
const hex32 = (v) => "0x" + (v >>> 0).toString(16).padStart(8, "0");

const audio = new TactileAudioEngine();
const cam = new SpringOrbitCamera(STAGE_CAM[0]);

let wasm = null;
let memory = null;
let basePtr = 0;
let snapPtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;

const state = {
  stage: 0,
  paused: false,
  reducedMotion: false,
  sculptMode: false,
  sculptU: 0.5,
  sculptV: 0.5,
  dragging: false,
  timeS: 1.65,
  rendererKind: "initializing",
};

const stageBuf = new Float32Array(48);
const metricsBuf = new Float32Array(16);
const bufA = new Float32Array(64);
const bufB = new Float32Array(64);
const bufC = new Float32Array(64);

const gU32 = () => new Uint32Array(memory.buffer, basePtr, 64);
const gF32 = () => new Float32Array(memory.buffer, basePtr, 64);
const readUtf8 = (ptr, len) => (len ? new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, ptr, len)) : "");
const readSnap = () => (wasm && memory ? (readUtf8(snapPtr, gU32()[G.SNAP_LEN]) || "{}") : "{}");

function formatCondSet(graph, mask) {
  const names = GRAPH_NODES[graph] || ["X", "Y", "Z"];
  const picked = [];
  for (let i = 2; i < names.length; i++) if ((mask >>> i) & 1) picked.push(names[i]);
  return picked.length ? `Z={${picked.join(",")}}` : "Z=∅";
}

function buildState() {
  if (!wasm || !memory) {
    return { loading: true, mode: state.stage, running: false, frame: 0, renderer: state.rendererKind };
  }
  const snap = JSON.parse(readSnap());
  const u = gU32(), f = gF32();
  return {
    ...snap,
    stage: u[G.MODE],
    running: Boolean(u[G.RUN]),
    frame: u[G.FRAME],
    renderer: state.rendererKind,
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    telemetry: {
      kf_ekf_rmse: Number(f[G.KF_EKF_RMSE].toFixed(4)),
      kf_ukf_rmse: Number(f[G.KF_UKF_RMSE].toFixed(4)),
      kf_rts_rmse: Number(f[G.KF_RTS_RMSE].toFixed(4)),
      kf_rts_gain: Number(f[G.KF_RTS_GAIN].toFixed(2)),
      kf_pf_ess: Number(f[G.KF_PF_ESS].toFixed(2)),
      kf_pf_resamples: u[G.KF_PF_RESAMPLES],
      cp_bocpd_peak: u[G.CP_BOCPD_PEAK],
      cp_pelt_count: u[G.CP_PELT_COUNT],
      cp_pelt_pruned: u[G.CP_PELT_PRUNED],
      cp_conf_cov: Number(f[G.CP_CONF_COV].toFixed(3)),
      cp_conf_width: Number(f[G.CP_CONF_WIDTH].toFixed(3)),
      cp_hw_rmse: Number(f[G.CP_HW_RMSE].toFixed(3)),
      hmc_dh_mean: Number(f[G.HMC_DH_MEAN].toFixed(4)),
      hmc_accept: Number(f[G.HMC_ACCEPT].toFixed(3)),
      hmc_ess_grad: Number(f[G.HMC_ESS_GRAD].toFixed(4)),
      rwmh_ess_grad: Number(f[G.RWMH_ESS_GRAD].toFixed(4)),
      hmc_gain: Number(f[G.HMC_GAIN].toFixed(2)),
      hmc_rhat: Number(f[G.HMC_RHAT].toFixed(4)),
      hmc_div: u[G.HMC_DIV],
      dag_graph: GRAPHS[u[G.DAG_GRAPH]],
      dag_dsep: u[G.DAG_DSEP],
      dag_bd_valid: u[G.DAG_BD_VALID],
      dag_paradox: u[G.DAG_PARADOX],
      dag_true_ate: Number(f[G.DAG_TRUE_ATE].toFixed(3)),
      dag_naive_ate: Number(f[G.DAG_NAIVE_ATE].toFixed(3)),
      dag_bd_ate: Number(f[G.DAG_BD_ATE].toFixed(3)),
      dag_ipw_ate: Number(f[G.DAG_IPW_ATE].toFixed(3)),
      dag_aipw_ate: Number(f[G.DAG_AIPW_ATE].toFixed(3)),
      slab_kib: u[G.SLAB_KIB],
    },
  };
}

function packWasmUniforms() {
  if (!wasm || !memory) return;
  const u = gU32(), f = gF32();
  const mode = u[G.MODE];
  metricsBuf.fill(0);
  bufA.fill(0);
  bufB.fill(0);
  bufC.fill(0);

  if (mode === 0) {
    const tr = new Float32Array(memory.buffer, basePtr + OFF.KF_TRUE, 48);
    const ekf = new Float32Array(memory.buffer, basePtr + OFF.KF_EKF, 48);
    const ukf = new Float32Array(memory.buffer, basePtr + OFF.KF_UKF, 48);
    const rts = new Float32Array(memory.buffer, basePtr + OFF.KF_RTS, 48);
    const pf = new Float32Array(memory.buffer, basePtr + OFF.PF_CLOUD, 96);

    metricsBuf[0] = f[G.KF_NOISE];
    metricsBuf[1] = f[G.KF_UKF_RMSE];
    metricsBuf[2] = f[G.KF_RTS_GAIN];
    metricsBuf[3] = f[G.KF_PF_ESS];

    for (let i = 0; i < 16; i++) {
      const idx = Math.min(23, Math.round((i / 15) * 23));
      const sx = 1.48 / 4.0, sy = 1.24 / 3.0;
      bufA[i * 4 + 0] = rts[idx * 2] * sx;
      bufA[i * 4 + 1] = rts[idx * 2 + 1] * sy;
      bufA[i * 4 + 2] = ukf[idx * 2] * sx;
      bufA[i * 4 + 3] = ukf[idx * 2 + 1] * sy;

      bufB[(i >> 1) * 4 + (i & 1) * 2 + 0] = ekf[idx * 2] * sx;
      bufB[(i >> 1) * 4 + (i & 1) * 2 + 1] = ekf[idx * 2 + 1] * sy;
      bufB[32 + (i >> 1) * 4 + (i & 1) * 2 + 0] = tr[idx * 2] * sx;
      bufB[32 + (i >> 1) * 4 + (i & 1) * 2 + 1] = tr[idx * 2 + 1] * sy;
    }

    let maxW = 0.04;
    for (let i = 0; i < 48; i++) maxW = Math.max(maxW, pf[i * 2 + 1]);
    for (let i = 0; i < 32; i++) {
      const pIdx = Math.min(47, Math.floor((i / 32) * 48));
      bufC[i * 2 + 0] = Math.max(-1, Math.min(1, pf[pIdx * 2] / 22.0));
      bufC[i * 2 + 1] = Math.min(1, pf[pIdx * 2 + 1] / maxW);
    }
  } else if (mode === 1) {
    const ser = new Float32Array(memory.buffer, basePtr + OFF.CP_SERIES, 48);
    const lo = new Float32Array(memory.buffer, basePtr + OFF.CP_LO, 48);
    const hi = new Float32Array(memory.buffer, basePtr + OFF.CP_HI, 48);
    const rl = new Float32Array(memory.buffer, basePtr + OFF.CP_RL, 48);
    const cuts = new Uint32Array(memory.buffer, basePtr + OFF.CP_CUTS, 8);
    const nCuts = Math.min(6, u[G.CP_PELT_COUNT]);

    metricsBuf[0] = nCuts;
    metricsBuf[1] = -2.25 + (Math.min(47, u[G.CP_BOCPD_PEAK]) / 47.0) * 4.50;
    metricsBuf[2] = f[G.CP_CONF_COV];
    metricsBuf[3] = f[G.CP_HAZARD];

    for (let k = 0; k < nCuts; k++) {
      const c = Math.min(47, cuts[k]);
      bufB[k] = -2.25 + (c / 47.0) * 4.50;
    }

    for (let i = 0; i < 32; i++) {
      const tIdx = Math.min(47, Math.round((i / 31) * 47));
      const dst = i < 16 ? bufA : bufC;
      const off = (i < 16 ? i : i - 16) * 4;
      dst[off + 0] = Math.max(-1.2, Math.min(1.4, ser[tIdx] / 5.2));
      dst[off + 1] = Math.max(-1.2, Math.min(1.4, lo[tIdx] / 5.2));
      dst[off + 2] = Math.max(-1.2, Math.min(1.4, hi[tIdx] / 5.2));
      dst[off + 3] = Math.min(1.0, rl[tIdx] / 26.0);
    }
  } else if (mode === 2) {
    const pts = new Float32Array(memory.buffer, basePtr + OFF.HMC_PTS, 128);
    const dh = new Float32Array(memory.buffer, basePtr + OFF.HMC_DH, 32);
    const ch = new Float32Array(memory.buffer, basePtr + OFF.HMC_CHAINS, 8);

    metricsBuf[0] = u[G.HMC_TARGET];
    metricsBuf[1] = f[G.HMC_EPS];
    metricsBuf[2] = f[G.HMC_RHAT];
    metricsBuf[3] = u[G.HMC_DIV];

    for (let i = 0; i < 32; i++) {
      bufA[i * 2 + 0] = pts[i * 2 + 0];
      bufA[i * 2 + 1] = pts[i * 2 + 1];
    }
    for (let i = 0; i < 32; i++) bufB[i] = dh[i];
    for (let i = 0; i < 8; i++) bufB[32 + i] = ch[i];
  } else {
    const info = new Uint32Array(memory.buffer, basePtr + OFF.DAG_INFO, 8);
    const edges = new Uint32Array(memory.buffer, basePtr + OFF.DAG_EDGES, 16);
    const dag = Math.min(5, u[G.DAG_GRAPH]);
    const nNodes = Math.min(5, info[0]);
    const nEdges = Math.min(8, info[1]);
    const zMask = info[5];
    const layout = DAG_3D_LAYOUTS[dag];

    metricsBuf[0] = nNodes;
    metricsBuf[1] = nEdges;
    metricsBuf[2] = u[G.DAG_DSEP];
    metricsBuf[3] = u[G.DAG_PARADOX];

    for (let i = 0; i < nNodes; i++) {
      const p = layout[i] || [0, 0, 0];
      const isCond = Boolean((zMask >>> i) & 1);
      bufA[i * 4 + 0] = p[0];
      bufA[i * 4 + 1] = p[1];
      bufA[i * 4 + 2] = p[2];
      bufA[i * 4 + 3] = i + (isCond ? 10.0 : 0.0);
    }

    for (let e = 0; e < nEdges; e++) {
      const pk = edges[e];
      const a = (pk >>> 8) & 255;
      const b = pk & 255;
      // Confounder incoming edge into X (b === 0) is laser-severed by do(X)!
      // Direct X -> Y edge is replaced/elevated by the emerald-gold AIPW bridge!
      const kind = (b === 0) ? 1.0 : ((a === 0 && b === 1) ? 2.0 : 0.0);
      bufA[(6 + e) * 4 + 0] = a;
      bufA[(6 + e) * 4 + 1] = b;
      bufA[(6 + e) * 4 + 2] = kind;
      bufA[(6 + e) * 4 + 3] = f[G.DAG_CONF];
    }

    // ATE comparison bars packed at bufA[14..15]
    bufA[14 * 4 + 0] = f[G.DAG_TRUE_ATE];
    bufA[14 * 4 + 1] = f[G.DAG_NAIVE_ATE];
    bufA[14 * 4 + 2] = f[G.DAG_BD_ATE];
    bufA[14 * 4 + 3] = f[G.DAG_IPW_ATE];
    bufA[15 * 4 + 0] = f[G.DAG_AIPW_ATE];
    bufA[15 * 4 + 1] = f[G.DAG_CONF];
    bufA[15 * 4 + 2] = u[G.DAG_BD_VALID];
    bufA[15 * 4 + 3] = u[G.DAG_PARADOX];
  }
}

function syncHud() {
  if (!wasm || !memory) return;
  const u = gU32(), f = gF32();
  const mode = u[G.MODE];
  state.stage = mode;
  document.body.dataset.stage = String(mode);

  for (const btn of modeBtns) {
    const active = Number(btn.dataset.mode) === mode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-current", active ? "true" : "false");
  }

  hudHint.textContent = STAGE_CAM[mode].hint;
  btnPause.textContent = state.paused ? "PLAY" : "PAUSE";
  btnPause.classList.toggle("is-on", state.paused);
  btnPause.setAttribute("aria-pressed", String(state.paused));

  if (mode === 2) {
    btnVariant.hidden = false;
    btnVariant.textContent = u[G.HMC_TARGET] === 0 ? "BANANA" : "GAUSS ρ=.94";
    btnCond.hidden = true;
  } else if (mode === 3) {
    btnVariant.hidden = false;
    btnVariant.textContent = GRAPHS[u[G.DAG_GRAPH]];
    btnCond.hidden = false;
    btnCond.textContent = formatCondSet(u[G.DAG_GRAPH], u[G.DAG_COND]);
    btnCond.classList.toggle("is-on", u[G.DAG_COND] !== 0);
  } else {
    btnVariant.hidden = true;
    btnCond.hidden = true;
  }

  if (mode === 0) {
    setText("m0-k", "UKF/EKF"); setText("m0-v", `${f[G.KF_UKF_RMSE].toFixed(2)} / ${f[G.KF_EKF_RMSE].toFixed(2)}`);
    setText("m1-k", "RTS DROP"); setText("m1-v", `${f[G.KF_RTS_GAIN].toFixed(2)}×`);
    setText("m2-k", "SIR ESS"); setText("m2-v", `${f[G.KF_PF_ESS].toFixed(1)}/48`);
  } else if (mode === 1) {
    setText("m0-k", "PELT CUTS"); setText("m0-v", `${u[G.CP_PELT_COUNT]} (${u[G.CP_PELT_PRUNED]} prun)`);
    setText("m1-k", "BOCPD PEAK"); setText("m1-v", `t=${u[G.CP_BOCPD_PEAK]}`);
    setText("m2-k", "CONFORMAL"); setText("m2-v", `${(f[G.CP_CONF_COV] * 100).toFixed(1)}%`);
  } else if (mode === 2) {
    setText("m0-k", "HMC |ΔH|"); setText("m0-v", `${f[G.HMC_DH_MEAN].toFixed(3)} · ε=${f[G.HMC_EPS].toFixed(2)}`);
    setText("m1-k", "ESS GAIN"); setText("m1-v", `${f[G.HMC_GAIN].toFixed(1)}× RWMH`);
    setText("m2-k", "SPLIT-R̂"); setText("m2-v", `${f[G.HMC_RHAT].toFixed(3)} · ${u[G.HMC_DIV]}d`);
  } else {
    const sign = (v) => (v >= 0 ? "+" : "") + v.toFixed(2);
    setText("m0-k", "NAIVE OBS"); setText("m0-v", `${sign(f[G.DAG_NAIVE_ATE])}${u[G.DAG_PARADOX] ? " ⚠" : ""}`);
    setText("m1-k", "DR AIPW"); setText("m1-v", `${sign(f[G.DAG_AIPW_ATE])} (T ${sign(f[G.DAG_TRUE_ATE])})`);
    setText("m2-k", "BAYES-BALL"); setText("m2-v", u[G.DAG_DSEP] ? "D-SEP" : "D-CONN");
  }
  setText("m3-k", "SLAB");
  setText("m3-v", `${u[G.SLAB_KIB]} KiB · ${u[G.HEAP_ALLOCS]} ALLOC`);
}

function selectStage(idx, silent = false) {
  const m = ((idx % 4) + 4) % 4;
  state.stage = m;
  cam.transitionTo(STAGE_CAM[m]);
  if (wasm) {
    wasm.set_mode(m);
    packWasmUniforms();
    syncHud();
  }
  if (!silent) audio.modeSwell(m);
}

function applySculpt(u, v) {
  state.sculptU = Math.max(0, Math.min(1, u));
  state.sculptV = Math.max(0, Math.min(1, v));
  if (!wasm) return;
  const m = state.stage;
  if (m === 0) {
    wasm.set_param(1, 0.05 + state.sculptU * 1.45);
    wasm.set_param(2, 0.20 + state.sculptV * 1.80);
  } else if (m === 1) {
    wasm.set_param(3, 0.005 + state.sculptU * 0.145);
    wasm.set_param(4, 2.0 + state.sculptV * 26.0);
  } else if (m === 2) {
    wasm.set_param(5, 0.04 + state.sculptU * 0.51);
  } else {
    wasm.set_param(8, state.sculptU * 3.0);
  }
  packWasmUniforms();
  syncHud();
  audio.sculptPing(state.sculptU, 0.4 + 0.5 * state.sculptV);
}

function setPaused(p) {
  state.paused = Boolean(p);
  if (wasm) wasm.set_run(state.paused ? 0 : 1);
  syncHud();
}

function setSculptMode(on) {
  state.sculptMode = Boolean(on);
  canvas.classList.toggle("is-sculpt", state.sculptMode);
  btnSculpt.classList.toggle("is-on", state.sculptMode);
  btnSculpt.setAttribute("aria-pressed", String(state.sculptMode));
  btnSculpt.textContent = state.sculptMode ? "SCULPT" : "ORBIT";
}

// =========================================================================
// WebGL2 Renderer (lib-first on OpticalStage) + Clean Canvas2D Fallback
// =========================================================================
function initWebGL2() {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  if (!gl) return null;

  const prog = createOpticalQuadProgram(gl, FRAGMENT_BODY);
  const uMetrics = prog.uniform("u_metrics[0]");
  const uBufA = prog.uniform("u_bufA[0]");
  const uBufB = prog.uniform("u_bufB[0]");
  const uBufC = prog.uniform("u_bufC[0]");

  return {
    kind: "webgl2",
    render(basis, w, h) {
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      packStageUniforms(stageBuf, basis, cam, STAGE_CAM[state.stage].preset, {
        width: w,
        height: h,
        timeS: state.timeS,
        stageIdx: state.stage,
        sculptU: state.sculptU,
        sculptV: state.sculptV,
      });
      gl.useProgram(prog.program);
      gl.uniform4fv(uMetrics, metricsBuf);
      gl.uniform4fv(uBufA, bufA);
      gl.uniform4fv(uBufB, bufB);
      gl.uniform4fv(uBufC, bufC);
      prog.draw(stageBuf);
    },
  };
}

function initFallback2D() {
  const ctx = canvas.getContext("2d");
  return {
    kind: "canvas2d",
    render(basis, w, h) {
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.fillStyle = "#06080c";
      ctx.fillRect(0, 0, w, h);
      const proj = (x, y, z) => {
        const dx = x - basis.eye[0], dy = y - basis.eye[1], dz = z - basis.eye[2];
        const cx = dx * basis.right[0] + dy * basis.right[1] + dz * basis.right[2];
        const cy = dx * basis.up[0] + dy * basis.up[1] + dz * basis.up[2];
        const cz = dx * basis.fwd[0] + dy * basis.fwd[1] + dz * basis.fwd[2];
        const s = (h * 0.65) / Math.max(0.4, cz);
        return [w * 0.5 + cx * s, h * 0.5 - cy * s];
      };
      ctx.lineWidth = 2.5;
      if (state.stage === 0) {
        ctx.strokeStyle = "#ffbe55";
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const [px, py] = proj(bufA[i * 4], -0.2 + 0.5 * Math.sin((i / 15) * Math.PI), bufA[i * 4 + 1]);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else if (state.stage === 1) {
        ctx.strokeStyle = "#4de2ff";
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const [px, py] = proj(-2.2 + (i / 15) * 4.4, 0.3 + bufA[i * 4] * 0.5, 0);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else if (state.stage === 2) {
        ctx.strokeStyle = "#ff8a3d";
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const [px, py] = proj(bufA[i * 2] * 0.65, -0.3, (bufA[i * 2 + 1] - 0.45) * 0.65);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else {
        const nNodes = Math.round(metricsBuf[0]);
        for (let i = 0; i < nNodes; i++) {
          const [px, py] = proj(bufA[i * 4], bufA[i * 4 + 1], bufA[i * 4 + 2]);
          ctx.fillStyle = i === 0 ? "#44e5a0" : i === 1 ? "#ffbe55" : "#4de2ff";
          ctx.beginPath();
          ctx.arc(px, py, 14, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
  };
}

// =========================================================================
// MCP Bridge (preserves exact existing Studio #83 JSON-RPC contract)
// =========================================================================
function mcpCall(req) {
  const id = req && req.id !== undefined ? req.id : 1;
  const method = req && req.method ? req.method : "";
  if (!wasm) return { jsonrpc: "2.0", id, error: { code: -32000, message: "WASM initializing" } };
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_bayes_causal", version: "0.2.0" }, capabilities: { tools: {} } } };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return {
      jsonrpc: "2.0", id, result: {
        tools: [
          { name: "get_state", description: "Return deterministic Studio #83 Bayes & Causal snapshot and telemetry." },
          { name: "set_mode", description: "Set stage (0=UKF/SIR-PF/RTS, 1=BOCPD/PELT, 2=HMC/NUTS, 3=Pearl Causal DAG)." },
          { name: "set_kf_noise", description: "Set polar measurement noise sigma (0.05..1.50)." },
          { name: "set_kf_nonlin", description: "Set maneuver turn nonlinearity (0.20..2.00)." },
          { name: "set_cp_hazard", description: "Set BOCPD hazard rate (0.005..0.150)." },
          { name: "set_cp_penalty", description: "Set exact PELT penalty beta (2.0..28.0)." },
          { name: "set_hmc_eps", description: "Set HMC symplectic leapfrog step size epsilon (0.04..0.55)." },
          { name: "set_hmc_target", description: "Set HMC target (0=Rosenbrock Banana, 1=Correlated Gaussian)." },
          { name: "set_dag_graph", description: "Set Pearl DAG (0=Chain, 1=Fork, 2=Collider, 3=M-Bias, 4=Simpson, 5=Frontdoor)." },
          { name: "set_dag_conf", description: "Set confounding strength gamma (0.0..3.0)." },
          { name: "set_dag_cond", description: "Set Bayes-Ball conditioning bitmask Z (0..31)." },
          { name: "set_param", description: "Set parameter pid (0..9) to val." },
        ],
      },
    };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_mode") selectStage(Number(a.mode || 0), true);
    else if (p.name === "set_kf_noise") wasm.set_param(1, Number(a.noise ?? 0.35));
    else if (p.name === "set_kf_nonlin") wasm.set_param(2, Number(a.nonlin ?? 1.0));
    else if (p.name === "set_cp_hazard") wasm.set_param(3, Number(a.hazard ?? 0.03));
    else if (p.name === "set_cp_penalty") wasm.set_param(4, Number(a.penalty ?? 10.0));
    else if (p.name === "set_hmc_eps") wasm.set_param(5, Number(a.eps ?? 0.15));
    else if (p.name === "set_hmc_target") wasm.set_param(6, Number(a.target || 0));
    else if (p.name === "set_dag_graph") wasm.set_param(7, Number(a.graph ?? 4));
    else if (p.name === "set_dag_conf") wasm.set_param(8, Number(a.conf ?? 1.8));
    else if (p.name === "set_dag_cond") wasm.set_param(9, Number(a.cond || 0));
    else if (p.name === "set_param") wasm.set_param(Number(a.pid || 0), Number(a.val || 0));
    else wasm.mcp_exec(6, 0, 0);
    packWasmUniforms();
    syncHud();
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

function wireControls() {
  bindOpticalControls(canvas, cam, {
    onSculpt: applySculpt,
    onDragState: (drag) => {
      state.dragging = drag;
      hudBottom.classList.toggle("is-dimmed", drag);
    },
    isSculptMode: () => state.sculptMode,
  });

  for (const btn of modeBtns) {
    btn.addEventListener("click", () => selectStage(Number(btn.dataset.mode)));
  }

  btnVariant.addEventListener("click", () => {
    if (!wasm) return;
    const u = gU32();
    if (state.stage === 2) {
      wasm.set_param(6, (u[G.HMC_TARGET] + 1) % 2);
    } else if (state.stage === 3) {
      wasm.set_param(7, (u[G.DAG_GRAPH] + 1) % 6);
    }
    packWasmUniforms();
    syncHud();
    audio.chime(0.75, 0.15);
  });

  btnCond.addEventListener("click", () => {
    if (!wasm || state.stage !== 3) return;
    const cur = gU32()[G.DAG_COND];
    wasm.set_param(9, cur === 0 ? 4 : 0);
    packWasmUniforms();
    syncHud();
    audio.chime(cur === 0 ? 0.9 : 0.5, -0.2);
  });

  btnSculpt.addEventListener("click", () => setSculptMode(!state.sculptMode));
  btnAudio.addEventListener("click", () => {
    const on = audio.toggle();
    btnAudio.classList.toggle("is-on", on);
    btnAudio.setAttribute("aria-pressed", String(on));
  });
  btnPause.addEventListener("click", () => setPaused(!state.paused));
  btnReset.addEventListener("click", () => {
    if (!wasm) return;
    const m = state.stage;
    wasm.init_studio(8300);
    wasm.set_mode(m);
    if (state.reducedMotion) wasm.set_run(0);
    cam.transitionTo(STAGE_CAM[m]);
    packWasmUniforms();
    syncHud();
    audio.chime(0.6, 0.0);
  });

  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key === "1") selectStage(0);
    else if (e.key === "2") selectStage(1);
    else if (e.key === "3") selectStage(2);
    else if (e.key === "4") selectStage(3);
    else if (e.key === " ") { e.preventDefault(); setPaused(!state.paused); }
    else if (e.key === "s" || e.key === "S") setSculptMode(!state.sculptMode);
    else if (e.key === "m" || e.key === "M") {
      const on = audio.toggle();
      btnAudio.classList.toggle("is-on", on);
      btnAudio.setAttribute("aria-pressed", String(on));
    }
    else if (e.key === "r" || e.key === "R") btnReset.click();
    else if (e.key === "v" || e.key === "V") { if (!btnVariant.hidden) btnVariant.click(); }
    else if (e.key === "z" || e.key === "Z") { if (!btnCond.hidden) btnCond.click(); }
  });
}

// Register early safe bridge so pre-WASM snapshot probes never throw
window.__bloodmagic = {
  call: mcpCall,
  getState: buildState,
  snapshot: buildState,
};

async function boot() {
  const renderer = initWebGL2() || initFallback2D();
  state.rendererKind = renderer.kind;
  wireControls();

  const resp = await fetch("./web_bayes_causal.wasm");
  if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching web_bayes_causal.wasm`);
  const buf = await resp.arrayBuffer();
  wasmBytes = buf.byteLength;
  const mod = new WebAssembly.Module(buf);
  importCount = WebAssembly.Module.imports(mod).length;
  const { instance } = await WebAssembly.instantiate(buf, {});
  wasm = instance.exports;
  memory = wasm.memory;
  exportCount = Object.keys(wasm).length;

  wasm.init_studio(8300);
  basePtr = wasm.get_base_ptr();
  snapPtr = wasm.get_snap_ptr();

  const params = new URLSearchParams(window.location.search);
  const initMode = Number.parseInt(params.get("mode") ?? "0", 10);
  const validMode = Number.isInteger(initMode) && initMode >= 0 && initMode < MODES.length ? initMode : 0;
  const reduced = params.has("reduced")
    ? params.get("reduced") === "1"
    : window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  state.reducedMotion = reduced;
  document.documentElement.dataset.reducedMotion = String(reduced);
  selectStage(validMode, true);
  // Snap camera immediately on boot for crisp framing
  cam.yaw = cam.tYaw;
  cam.pitch = cam.tPitch;
  cam.dist = cam.tDist;
  cam.target = [...cam.tTarget];
  if (reduced) setPaused(true);

  const refresh = () => { packWasmUniforms(); syncHud(); };
  window.__bloodmagic = {
    call: mcpCall,
    getState: buildState,
    snapshot: buildState,
    set_mode: (m) => { selectStage(Number(m), true); return wasm.get_hash(); },
    set_kf_noise: (v) => { const r = wasm.set_param(1, Number(v)); refresh(); return r; },
    set_kf_nonlin: (v) => { const r = wasm.set_param(2, Number(v)); refresh(); return r; },
    set_cp_hazard: (v) => { const r = wasm.set_param(3, Number(v)); refresh(); return r; },
    set_cp_penalty: (v) => { const r = wasm.set_param(4, Number(v)); refresh(); return r; },
    set_hmc_eps: (v) => { const r = wasm.set_param(5, Number(v)); refresh(); return r; },
    set_hmc_target: (v) => { const r = wasm.set_param(6, Number(v)); refresh(); return r; },
    set_dag_graph: (v) => { const r = wasm.set_param(7, Number(v)); refresh(); return r; },
    set_dag_conf: (v) => { const r = wasm.set_param(8, Number(v)); refresh(); return r; },
    set_dag_cond: (v) => { const r = wasm.set_param(9, Number(v)); refresh(); return r; },
    set_run: (r) => { setPaused(!Number(r)); return wasm.set_run(Number(r)); },
    set_param: (pid, val) => { const r = wasm.set_param(Number(pid), Number(val)); refresh(); return r; },
    mcp_exec: (op, arg, val) => { const r = wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)); refresh(); return r; },
    exports: wasm,
  };

  let prev = performance.now();
  let hudAccum = 0;

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.004, (now - prev) * 0.001));
    prev = now;

    if (!state.paused) {
      state.timeS += dt;
      wasm.step_studio(dt);
      packWasmUniforms();
      hudAccum += dt;
      if (hudAccum > 0.14) {
        hudAccum = 0;
        syncHud();
      }
    }

    const drift = (!state.paused && !state.dragging) ? 0.055 : 0.0;
    const basis = cam.step(dt, state.timeS, drift);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    renderer.render(basis, w, h);

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  errToast.hidden = false;
  errToast.textContent = "Boot error: " + String(err);
  console.error(err);
});
