// SPDX-License-Identifier: MIT
// Studio #84 — Sim & Reliability 3D Optical Instrument (WebGL2 GLSL ES 3.00 + Zero-Import Blood WASM)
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
  DES_QLEN: 3400 * 4,
  DES_UTIL_T: 3448 * 4,
  DES_HIST: 3496 * 4,
  DES_FEL: 3512 * 4,
  QN_X: 3528 * 4,
  QN_R: 3560 * 4,
  QN_ST_UTIL: 3592 * 4,
  QN_ST_QLEN: 3596 * 4,
  QN_ST_DEM: 3600 * 4,
  QN_ERL_B: 3604 * 4,
  QN_ERL_C: 3620 * 4,
  PN_PI: 3636 * 4,
  PN_PLACES: 3668 * 4,
  PN_CUR_TOK: 3674 * 4,
  PN_SSA_HIST: 3680 * 4,
  FT_BIRN: 3732 * 4,
  FT_FV: 3738 * 4,
  FT_PROBS: 3744 * 4,
  FT_MCS: 3750 * 4,
  FT_WEIB_R: 3766 * 4,
  FT_WEIB_H: 3798 * 4,
  FT_MKV_A: 3830 * 4,
};

const STAGES = ["des_kernel", "queueing_net", "gspn_ctmc", "fault_tree_reliability"];
const STATIONS = ["API GW", "APP WORK", "PRIMARY DB", "CACHE"];
const EVENTS = ["E0:Grid", "E1:Gen", "E2:Ctrl", "E3:ChilA", "E4:ChilB", "E5:ChilC"];

const G = {
  STAGE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12,
  DES_LAMBDA: 16, DES_MU: 17, DES_SERVERS: 18,
  QN_POP: 19, QN_THINK: 20, QN_DB_SCALE: 21,
  PN_ARRIVE: 22, PN_SERVE: 23, PN_FAIL: 24,
  FT_BASE_P: 25, FT_BETA: 26, FT_REPAIR: 27,
  DES_UTIL: 32, DES_L: 33, DES_W: 34, DES_LITTLE_ERR: 35, DES_FEL_MAX: 36, DES_COMPLETED: 37, DES_P95_WAIT: 38, DES_EFF_LAMBDA: 39,
  QN_X: 40, QN_R: 41, QN_ASYMP_X: 42, QN_BOTTLENECK: 43, QN_ERLANG_B: 44, QN_ERLANG_C: 45, QN_SLA_SERVERS: 46, QN_JACKSON_L: 47,
  PN_STATES: 48, PN_DEADLOCKS: 49, PN_THROUGHPUT: 50, PN_MEAN_TOK: 51, PN_UTIL: 52, PN_RESIDUAL: 53, PN_SSA_FIRES: 54, PN_P_INV_OK: 55,
  FT_TOP_PROB: 56, FT_MCS_COUNT: 57, FT_MIN_CUT: 58, FT_MAX_BIRNBAUM: 59, FT_CRIT_EVENT: 60, FT_WEIBULL_MTTF: 61, FT_MARKOV_AVAIL: 62, FT_WEIBULL_R2: 63,
};

const STAGE_CAMERA = [
  { yaw: 0.62, pitch: 0.30, dist: 5.35, target: [0.0, 0.14, 0.0] },
  { yaw: 0.56, pitch: 0.42, dist: 6.25, target: [0.0, 0.06, 0.02] },
  { yaw: 0.36, pitch: 0.48, dist: 6.10, target: [0.0, 0.04, 0.0] },
  { yaw: 0.54, pitch: 0.28, dist: 5.95, target: [0.0, 0.22, 0.0] },
];

const STAGE_PRESETS = [
  OPTICAL_PRESETS.obsidianAmber,
  OPTICAL_PRESETS.cryoPrism,
  OPTICAL_PRESETS.biolumCyan,
  OPTICAL_PRESETS.voidGold,
];

const STAGE_HINTS = [
  "ORBIT · SCROLL ZOOM · SHIFT+DRAG λ/μ · 1–4",
  "ORBIT · SCROLL ZOOM · SHIFT+DRAG N / DB · 1–4",
  "ORBIT · SCROLL ZOOM · SHIFT+DRAG λ / γ · 1–4",
  "ORBIT · SCROLL ZOOM · SHIFT+DRAG p / β · 1–4",
];

const FRAGMENT_BODY = `
uniform vec4 u_t0;
uniform vec4 u_t1;
uniform vec4 u_arrA[4];
uniform vec4 u_arrB[4];

float pick4(vec4 v, int c) {
  if (c == 0) return v.x;
  if (c == 1) return v.y;
  if (c == 2) return v.z;
  return v.w;
}

float arrA(int i) {
  int k = clamp(i, 0, 15);
  int g = k / 4;
  int c = k - g * 4;
  if (g == 0) return pick4(u_arrA[0], c);
  if (g == 1) return pick4(u_arrA[1], c);
  if (g == 2) return pick4(u_arrA[2], c);
  return pick4(u_arrA[3], c);
}

float arrB(int i) {
  int k = clamp(i, 0, 15);
  int g = k / 4;
  int c = k - g * 4;
  if (g == 0) return pick4(u_arrB[0], c);
  if (g == 1) return pick4(u_arrB[1], c);
  if (g == 2) return pick4(u_arrB[2], c);
  return pick4(u_arrB[3], c);
}

float sampleArrB(float u) {
  float f = clamp(u, 0.0, 1.0) * 15.0;
  int i0 = int(floor(f));
  int i1 = min(15, i0 + 1);
  return mix(arrB(i0), arrB(i1), fract(f));
}

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float sd_octahedron(vec3 p, float s) {
  p = abs(p);
  float m = p.x + p.y + p.z - s;
  vec3 q;
  if (3.0 * p.x < m) q = p.xyz;
  else if (3.0 * p.y < m) q = p.yzx;
  else if (3.0 * p.z < m) q = p.zxy;
  else return m * 0.57735027;
  float k = clamp(0.5 * (q.z - q.y + s), 0.0, s);
  return length(vec3(q.x, q.y - s + k, q.z - k));
}

float sd_round_box(vec3 p, vec3 b, float r) {
  return sd_box(p, b - vec3(r)) - r;
}

float sd_hex_prism(vec3 p, vec2 h) {
  const vec3 k = vec3(-0.8660254, 0.5, 0.57735027);
  p = abs(p);
  p.xz -= 2.0 * min(dot(k.xy, p.xz), 0.0) * k.xy;
  vec2 d = vec2(
    length(p.xz - vec2(clamp(p.x, -k.z * h.x, k.z * h.x), h.x)) * sign(p.z - h.x),
    p.y - h.y
  );
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}

float sd_quad_arc(vec3 p, vec3 a, vec3 b, vec3 ctrl, float rad) {
  float d = 1e5;
  vec3 prev = a;
  for (int i = 1; i <= 5; i++) {
    float t = float(i) * 0.2;
    float it = 1.0 - t;
    vec3 cur = it * it * a + 2.0 * it * t * ctrl + t * t * b;
    d = min(d, sd_capsule(p, prev, cur, rad));
    prev = cur;
  }
  return d;
}

// ============================================================================
// SOLID & EMISSIVE FIELD (mat: 1=obsidian floor, 3=emissive plasma, 4=obsidian ridge/frame)
// ============================================================================

vec4 map_des_solid(vec3 p, float t) {
  float util = clamp(u_t0.x, 0.05, 1.15);
  float meanL = clamp(u_t0.y, 0.2, 10.0);
  float servers = clamp(u_t0.z, 1.0, 4.0);
  float d = p.y + 1.25;
  float mat = 1.0, em = 0.0, cmix = 0.0;

  // Obsidian pedestal base ring & precision inner ring
  float ped = sd_torus(p - vec3(0.0, -1.21, 0.0), vec2(1.36, 0.04));
  if (ped < d) { d = ped; mat = 4.0; em = 0.15; cmix = 0.12; }
  float pedGlow = sd_torus(p - vec3(0.0, -1.17, 0.0), vec2(1.36, 0.012));
  if (pedGlow < d) { d = pedGlow; mat = 3.0; em = 1.15; cmix = 0.08; }

  // 3 Pulsing plasma server core filaments (visible INSIDE the transparent crystal shells)
  for (int i = 0; i < 3; i++) {
    float ang = float(i) * 2.0943951 + t * 0.14;
    vec3 cp = p - vec3(cos(ang) * 0.72, -0.34, sin(ang) * 0.72);
    float srvOn = (float(i) < servers) ? 1.0 : 0.25;
    float pulse = 0.5 + 0.5 * sin(t * (2.8 + util * 3.0) + float(i) * 2.1);
    float coreH = 0.56 + 0.24 * util * srvOn + 0.06 * pulse * srvOn;

    // Inner blazing filament + base/crown collars
    float inner = sd_capsule(cp, vec3(0.0, -coreH + 0.10, 0.0), vec3(0.0, coreH - 0.10, 0.0), 0.055 + 0.024 * pulse * srvOn);
    if (inner < d) { d = inner; mat = 3.0; em = (1.6 + 1.5 * util) * srvOn; cmix = srvOn > 0.5 ? 0.06 : 0.88; }
    float capR = sd_torus(cp - vec3(0.0, coreH + 0.04, 0.0), vec2(0.24, 0.015));
    if (capR < d) { d = capR; mat = 3.0; em = 1.05 * srvOn; cmix = 0.85; }
    float botR = sd_torus(cp - vec3(0.0, -coreH - 0.04, 0.0), vec2(0.25, 0.016));
    if (botR < d) { d = botR; mat = 3.0; em = 0.85 * srvOn; cmix = 0.12; }
  }

  // Central chronometer plasma spindle core
  float spActive = servers >= 3.5 ? 1.35 : 0.90;
  float spCore = sd_capsule(p, vec3(0.0, -1.08, 0.0), vec3(0.0, 1.48, 0.0), 0.030 + 0.010 * sin(t * 4.2 + p.y * 6.0));
  if (spCore < d) { d = spCore; mat = 3.0; em = 1.85 * spActive; cmix = 0.16; }

  // Double-stranded 3D Chronometric FEL Helix spiraling smoothly into the server triad
  float yh = clamp((p.y + 0.88) / 2.38, 0.0, 1.0);
  float taper = smoothstep(0.0, 0.08, yh) * smoothstep(1.0, 0.90, yh);
  float rHelix = mix(0.95, 1.78, yh);
  float turns = 3.1;
  float theta = atan(p.z, p.x);
  float spin = t * (0.72 + 0.65 * util);

  float ang1 = yh * turns * 6.2831853 - spin;
  float da1 = atan(sin(theta - ang1), cos(theta - ang1));
  vec2 hx1 = vec2(length(p.xz) - rHelix, da1 * rHelix * 0.21);
  float dHelix1 = length(hx1) - (0.022 * taper + 0.004);
  dHelix1 = max(dHelix1, max(-0.88 - p.y, p.y - 1.50));
  if (dHelix1 < d) { d = dHelix1; mat = 3.0; em = 1.55 * taper; cmix = 0.05; }

  float ang2 = ang1 + 3.14159265;
  float da2 = atan(sin(theta - ang2), cos(theta - ang2));
  vec2 hx2 = vec2(length(p.xz) - rHelix, da2 * rHelix * 0.21);
  float dHelix2 = length(hx2) - (0.018 * taper + 0.004);
  dHelix2 = max(dHelix2, max(-0.88 - p.y, p.y - 1.50));
  if (dHelix2 < d) { d = dHelix2; mat = 3.0; em = 1.45 * taper; cmix = 0.94; }

  // Discrete live FEL event orbs riding the helix (from WASM DES_FEL)
  for (int i = 0; i < 6; i++) {
    float dtVal = clamp(arrA(i * 2), 0.0, 3.2);
    float kind = arrA(i * 2 + 1);
    float u = fract(dtVal * 0.28 + float(i) * 0.16 - t * 0.12);
    float ey = mix(-0.74, 1.38, u);
    float er = mix(0.95, 1.78, u);
    float eang = u * turns * 6.2831853 - spin + (kind > 1.5 ? 0.0 : 3.14159265);
    vec3 ep = vec3(cos(eang) * er, ey, sin(eang) * er);
    float orb = sd_sphere(p - ep, 0.078 + 0.020 * sin(t * 5.0 + float(i)));
    if (orb < d) { d = orb; mat = 3.0; em = 2.4; cmix = (kind > 1.5) ? 0.03 : 0.97; }
  }

  // Seamless periodic L(t) telemetry wave ring encircling base
  float foldU = abs(theta) / 3.14159265; // symmetric 0..1 -> zero wrap seam!
  float qSample = clamp(sampleArrB(foldU) / max(3.5, meanL * 1.45), 0.0, 1.0);
  vec3 rp = vec3(p.x, p.y - (-0.90 + qSample * 0.28), p.z);
  float waveRing = sd_torus(rp, vec2(1.98, 0.018));
  if (waveRing < d) { d = waveRing; mat = 3.0; em = 1.15; cmix = 0.78; }

  return vec4(d, mat, em, cmix);
}

vec4 map_des_glass(vec3 p, float t) {
  float util = clamp(u_t0.x, 0.05, 1.15);
  float servers = clamp(u_t0.z, 1.0, 4.0);
  float d = 1e5;
  float em = 0.0, cmix = 0.2;

  for (int i = 0; i < 3; i++) {
    float ang = float(i) * 2.0943951 + t * 0.14;
    vec3 cp = p - vec3(cos(ang) * 0.72, -0.34, sin(ang) * 0.72);
    cp.xz = rot2(-ang) * cp.xz;
    float srvOn = (float(i) < servers) ? 1.0 : 0.25;
    float pulse = 0.5 + 0.5 * sin(t * (2.8 + util * 3.0) + float(i) * 2.1);
    float coreH = 0.56 + 0.24 * util * srvOn + 0.06 * pulse * srvOn;
    float shell = sd_hex_prism(cp, vec2(0.24, coreH)) - 0.018;
    if (shell < d) { d = shell; em = 0.45 * srvOn; cmix = srvOn > 0.5 ? 0.12 : 0.85; }
  }
  float spGlass = sd_capsule(p, vec3(0.0, -1.14, 0.0), vec3(0.0, 1.54, 0.0), 0.105);
  if (spGlass < d) { d = spGlass; em = 0.35; cmix = 0.55; }
  return vec4(d, 2.0, em, cmix);
}

vec4 map_queue_solid(vec3 p, float t) {
  float mvaX = clamp(u_t0.x, 0.1, 3.0);
  float bnIdx = floor(u_t0.z + 0.5);
  float erlC = clamp(u_t0.w, 0.0, 1.0);
  float d = p.y + 1.25;
  float mat = 1.0, em = 0.0, cmix = 0.0;

  // Glossy dark-obsidian MVA / Erlang sculpted surface ridge
  vec2 qxz = clamp(p.xz / vec2(2.40, 1.52), -1.0, 1.0);
  float curveX = sampleArrB(qxz.x * 0.5 + 0.5);
  float ridgeZ = exp(-2.3 * qxz.y * qxz.y) * (0.30 + 0.42 * curveX + 0.18 * erlC);
  float ripple = 0.028 * sin(p.x * 3.6 - t * 1.4) * cos(p.z * 3.0 + t * 0.9);
  float surfY = -0.96 + ridgeZ + ripple;
  float slab = max(sd_round_box(p - vec3(0.0, -1.06, 0.0), vec3(2.40, 0.42, 1.52), 0.07), p.y - surfY);
  if (slab < d) { d = slab; mat = 4.0; em = 0.25; cmix = 0.08; }

  // 5th central Ingress / Think core at rear apex
  vec3 ingPos = vec3(0.0, 0.22, -0.92);
  vec3 ip = p - ingPos;
  ip.xz = rot2(t * 0.35) * ip.xz;
  float ingCore = sd_capsule(ip, vec3(0.0, -0.42, 0.0), vec3(0.0, 0.42, 0.0), 0.068);
  if (ingCore < d) { d = ingCore; mat = 3.0; em = 1.85; cmix = 0.08; }
  float ingHalo = sd_torus(ip - vec3(0.0, 0.50, 0.0), vec2(0.24, 0.015));
  if (ingHalo < d) { d = ingHalo; mat = 3.0; em = 1.4; cmix = 0.12; }

  // 4 Jackson station glowing cores & routing arcs along front arc
  vec3 stPos[4];
  stPos[0] = vec3(-1.68, 0.0, 0.26);
  stPos[1] = vec3(-0.58, 0.0, 0.62);
  stPos[2] = vec3(0.58, 0.0, 0.62);
  stPos[3] = vec3(1.68, 0.0, 0.26);

  for (int i = 0; i < 4; i++) {
    float stU = clamp(arrA(i), 0.08, 1.0);
    float stL = clamp(arrA(4 + i) * 0.14, 0.0, 0.85);
    bool isBn = abs(float(i) - bnIdx) < 0.25;
    float h = 0.36 + stU * 0.68 + stL * 0.28;
    float bob = 0.025 * sin(t * 2.1 + float(i) * 1.4);
    vec3 sp = p - (stPos[i] + vec3(0.0, h * 0.5 - 0.42 + bob, 0.0));

    // Inner incandescent plasma load bar (visible inside transparent crystal prism)
    float core = sd_round_box(sp, vec3(0.095, max(0.08, h * 0.44), 0.095), 0.022);
    if (core < d) { d = core; mat = 3.0; em = isBn ? 2.55 : 1.45; cmix = isBn ? 0.96 : 0.06; }

    // Precision glowing base collar
    float bRing = sd_torus(sp + vec3(0.0, h * 0.52, 0.0), vec2(0.27, 0.014));
    if (bRing < d) { d = bRing; mat = 3.0; em = isBn ? 1.9 : 0.95; cmix = isBn ? 0.94 : 0.10; }

    // Bottleneck pulsing dual containment rings
    if (isBn) {
      vec3 bp = sp - vec3(0.0, h * 0.56 + 0.10, 0.0);
      bp.xz = rot2(t * 1.2) * bp.xz;
      bp.xy = rot2(0.32 * sin(t * 1.6)) * bp.xy;
      float halo = sd_torus(bp, vec2(0.42, 0.020));
      if (halo < d) { d = halo; mat = 3.0; em = 2.6; cmix = 0.98; }
      vec3 bp2 = sp - vec3(0.0, 0.05, 0.0);
      float waist = sd_torus(bp2, vec2(0.38, 0.013));
      if (waist < d) { d = waist; mat = 3.0; em = 1.65; cmix = 0.95; }
    }

    // Parabolic luminous routing arc from Ingress to Station i
    vec3 a = ingPos + vec3(0.0, 0.44, 0.0);
    vec3 b = stPos[i] + vec3(0.0, h - 0.42 + bob + 0.14, 0.0);
    vec3 ctrl = mix(a, b, 0.5) + vec3(0.0, 0.82 + (isBn ? 0.30 : 0.0), 0.0);
    float arcD = sd_quad_arc(p, a, b, ctrl, isBn ? 0.022 : 0.013);
    if (arcD < d) { d = arcD; mat = 3.0; em = isBn ? 2.2 : 1.15; cmix = isBn ? 0.95 : 0.08; }

    // Traveling glowing packet
    float pt = fract(t * (0.44 + mvaX * 0.25) + float(i) * 0.24);
    float ipt = 1.0 - pt;
    vec3 pkt = ipt * ipt * a + 2.0 * ipt * pt * ctrl + pt * pt * b;
    float pktD = sd_sphere(p - pkt, isBn ? 0.070 : 0.048);
    if (pktD < d) { d = pktD; mat = 3.0; em = 2.8; cmix = isBn ? 0.99 : 0.18; }
  }

  return vec4(d, mat, em, cmix);
}

vec4 map_queue_glass(vec3 p, float t) {
  float bnIdx = floor(u_t0.z + 0.5);
  float d = 1e5;
  float em = 0.0, cmix = 0.1;

  // Ingress faceted hex crystal
  vec3 ingPos = vec3(0.0, 0.22, -0.92);
  vec3 ip = p - ingPos;
  ip.xz = rot2(t * 0.35) * ip.xz;
  float ingShell = sd_hex_prism(ip, vec2(0.26, 0.52)) - 0.022;
  if (ingShell < d) { d = ingShell; em = 0.4; cmix = 0.12; }

  vec3 stPos[4];
  stPos[0] = vec3(-1.68, 0.0, 0.26);
  stPos[1] = vec3(-0.58, 0.0, 0.62);
  stPos[2] = vec3(0.58, 0.0, 0.62);
  stPos[3] = vec3(1.68, 0.0, 0.26);

  for (int i = 0; i < 4; i++) {
    float stU = clamp(arrA(i), 0.08, 1.0);
    float stL = clamp(arrA(4 + i) * 0.14, 0.0, 0.85);
    bool isBn = abs(float(i) - bnIdx) < 0.25;
    float h = 0.36 + stU * 0.68 + stL * 0.28;
    float bob = 0.025 * sin(t * 2.1 + float(i) * 1.4);
    vec3 sp = p - (stPos[i] + vec3(0.0, h * 0.5 - 0.42 + bob, 0.0));
    float prism = sd_round_box(sp, vec3(0.25, h * 0.54, 0.25), 0.032);
    if (prism < d) { d = prism; em = isBn ? 0.72 : 0.32; cmix = isBn ? 0.95 : 0.10; }
  }
  return vec4(d, 2.0, em, cmix);
}

vec4 map_gspn_solid(vec3 p, float t) {
  float util = clamp(u_t0.z, 0.05, 1.0);
  float d = p.y + 1.25;
  float mat = 1.0, em = 0.0, cmix = 0.0;

  // 5 Petri-net places: levitating luminous token orbs + halos + arcs
  for (int i = 0; i < 5; i++) {
    float ang = float(i) * 1.256637 + 0.314159;
    float bob = 0.05 * sin(t * 1.6 + float(i) * 1.3);
    vec3 center = vec3(cos(ang) * 1.28, 0.08 + bob, sin(ang) * 1.28);
    vec3 lp = p - center;
    bool isFail = (i == 4);
    float tokCount = arrA(12 + min(i, 3));
    if (isFail) tokCount = u_t1.x;
    float meanPl = arrB(10 + i);
    float energy = clamp(tokCount * 0.48 + meanPl * 0.30, 0.14, 1.6);

    // Crisp luminous rim halo & under-ring
    float rimGlow = sd_torus(lp - vec3(0.0, 0.04, 0.0), vec2(0.37, 0.014));
    if (rimGlow < d) { d = rimGlow; mat = 3.0; em = 0.95 + 0.45 * energy; cmix = isFail ? 0.95 : 0.08; }
    float baseHalo = sd_torus(lp + vec3(0.0, 0.18, 0.0), vec2(0.24, 0.012));
    if (baseHalo < d) { d = baseHalo; mat = 3.0; em = 0.75 * energy; cmix = isFail ? 0.92 : 0.32; }

    // Levitating token orbs
    int nOrbs = int(clamp(floor(tokCount + 0.5), 0.0, 3.0));
    if (nOrbs == 0 && meanPl > 0.22) nOrbs = 1;
    for (int k = 0; k < 3; k++) {
      if (k >= nOrbs) break;
      float oang = t * (1.5 + 0.35 * float(i)) + float(k) * 2.0943951;
      float orad = (nOrbs == 1) ? 0.0 : 0.14;
      vec3 op = lp - vec3(cos(oang) * orad, 0.16 + 0.05 * sin(t * 2.8 + float(k) * 2.0 + float(i)), sin(oang) * orad);
      float orb = sd_sphere(op, 0.084 + 0.014 * sin(t * 4.0 + float(k)));
      if (orb < d) { d = orb; mat = 3.0; em = 2.4; cmix = isFail ? 0.98 : 0.05; }
    }

    // Gossamer arc from T1* to place
    vec3 arcA = vec3(0.0, 0.42, 0.0);
    vec3 arcB = center + vec3(0.0, 0.06, 0.0);
    vec3 ctrl = mix(arcA, arcB, 0.5) + vec3(0.0, 0.26, 0.0);
    float wire = sd_quad_arc(p, arcA, arcB, ctrl, 0.011);
    if (wire < d) { d = wire; mat = 3.0; em = 1.05; cmix = isFail ? 0.92 : 0.38; }
  }

  // Central Immediate-Transition T1* & Glowing Inhibitor Rings
  vec3 tp = p - vec3(0.0, 0.42, 0.0);
  vec3 tp1 = tp;
  tp1.xz = rot2(t * 0.9) * tp1.xz;
  tp1.xy = rot2(0.55) * tp1.xy;
  float inhibRing = sd_torus(tp1, vec2(0.54, 0.022));
  if (inhibRing < d) { d = inhibRing; mat = 3.0; em = 2.15; cmix = 0.88; }

  vec3 tp2 = tp;
  tp2.yz = rot2(-t * 1.1) * tp2.yz;
  float inhibRing2 = sd_torus(tp2, vec2(0.37, 0.015));
  if (inhibRing2 < d) { d = inhibRing2; mat = 3.0; em = 1.65; cmix = 0.18; }

  float coreSpark = sd_sphere(tp, 0.085 + 0.025 * util);
  if (coreSpark < d) { d = coreSpark; mat = 3.0; em = 2.6; cmix = 0.82; }

  // Orbital CTMC Steady-State Ring (12 tangible states pi[0..11])
  float orbitTrack = sd_torus(p - vec3(0.0, -0.34, 0.0), vec2(2.30, 0.018));
  if (orbitTrack < d) { d = orbitTrack; mat = 4.0; em = 0.25; cmix = 0.15; }
  float orbitGlow = sd_torus(p - vec3(0.0, -0.32, 0.0), vec2(2.30, 0.008));
  if (orbitGlow < d) { d = orbitGlow; mat = 3.0; em = 1.15; cmix = 0.28; }

  for (int s = 0; s < 12; s++) {
    float sa = float(s) * 0.5235988 + t * 0.08;
    float piVal = clamp(arrA(s), 0.0, 0.65);
    float ph = 0.08 + piVal * 2.25;
    vec3 pp = p - vec3(cos(sa) * 2.30, -0.34 + ph * 0.5, sin(sa) * 2.30);
    pp.xz = rot2(-sa) * pp.xz;
    float bar = sd_round_box(pp, vec3(0.036, ph * 0.5, 0.072), 0.012);
    if (bar < d) {
      d = bar;
      mat = 3.0;
      em = 0.85 + piVal * 4.2;
      cmix = (s == 0) ? 0.04 : (s <= 5 ? 0.36 : 0.94);
    }
  }

  return vec4(d, mat, em, cmix);
}

vec4 map_gspn_glass(vec3 p, float t) {
  float util = clamp(u_t0.z, 0.05, 1.0);
  float d = 1e5;
  float em = 0.0, cmix = 0.2;

  for (int i = 0; i < 5; i++) {
    float ang = float(i) * 1.256637 + 0.314159;
    float bob = 0.05 * sin(t * 1.6 + float(i) * 1.3);
    vec3 lp = p - vec3(cos(ang) * 1.28, 0.08 + bob, sin(ang) * 1.28);
    bool isFail = (i == 4);
    float rim = sd_torus(lp, vec2(0.36, 0.046));
    float dish = max(sd_sphere(lp + vec3(0.0, 0.09, 0.0), 0.35), lp.y - 0.01);
    float chalice = smin(rim, dish, 0.05);
    if (chalice < d) { d = chalice; em = 0.38; cmix = isFail ? 0.94 : 0.14; }
  }
  vec3 tp = p - vec3(0.0, 0.42, 0.0);
  tp.xz = rot2(t * 0.9) * tp.xz;
  tp.xy = rot2(0.55) * tp.xy;
  float coreOct = sd_octahedron(tp, 0.25 + 0.03 * util);
  if (coreOct < d) { d = coreOct; em = 0.55; cmix = 0.78; }

  return vec4(d, 2.0, em, cmix);
}

vec4 map_fault_solid(vec3 p, float t) {
  float topProb = clamp(u_t0.x, 0.01, 1.0);
  float critEv = floor(u_t0.z + 0.5);
  float activeMask = u_t1.w;
  float d = p.y + 1.25;
  float mat = 1.0, em = 0.0, cmix = 0.0;

  vec3 fp = p - vec3(0.0, 0.32 + 0.045 * sin(t * 1.15), 0.0);
  vec3 fpR = fp;
  fpR.xz = rot2(t * 0.16) * fpR.xz;

  // Precision glowing wireframe edges of the overarching bridge Fault-Tree crystal
  vec3 topV = vec3(0.0, 1.38, 0.0);
  vec3 botV = vec3(0.0, -1.22, 0.0);
  vec3 eq[4];
  eq[0] = vec3(1.52, 0.04, 0.0);
  eq[1] = vec3(0.0, 0.04, 1.52);
  eq[2] = vec3(-1.52, 0.04, 0.0);
  eq[3] = vec3(0.0, 0.04, -1.52);
  for (int i = 0; i < 4; i++) {
    int nxt = (i == 3) ? 0 : (i + 1);
    float e1 = sd_capsule(fpR, topV, eq[i], 0.010);
    float e2 = sd_capsule(fpR, botV, eq[i], 0.010);
    float e3 = sd_capsule(fpR, eq[i], eq[nxt], 0.010);
    float ef = min(e1, min(e2, e3));
    if (ef < d) { d = ef; mat = 3.0; em = 0.65; cmix = 0.78; }
  }

  // Top OR Apex Molten Core
  vec3 topPos = vec3(0.0, 1.08, 0.0);
  float apexCore = sd_sphere(fpR - topPos, 0.145 + 0.04 * topProb + 0.018 * sin(t * 4.5));
  if (apexCore < d) { d = apexCore; mat = 3.0; em = 2.4 + 1.8 * topProb; cmix = 0.02; }
  float apexRing = sd_torus(fpR - topPos, vec2(0.26, 0.014));
  if (apexRing < d) { d = apexRing; mat = 3.0; em = 1.6; cmix = 0.06; }

  // 3 Gate Nodes (AND PWR, AND CTRL, 2/3 COOL)
  vec3 gates[3];
  gates[0] = vec3(-0.72, 0.34, 0.28);
  gates[1] = vec3(0.0, 0.40, -0.56);
  gates[2] = vec3(0.72, 0.34, 0.28);

  for (int g = 0; g < 3; g++) {
    bool gHot = (g == 0 && (mod(floor(activeMask), 2.0) > 0.5)) ||
                (g == 1 && (mod(floor(activeMask / 4.0), 2.0) > 0.5)) ||
                (g == 2 && (mod(floor(activeMask / 8.0), 2.0) > 0.5));
    float gd = sd_round_box(fpR - gates[g], vec3(0.14, 0.11, 0.14), 0.03);
    if (gd < d) { d = gd; mat = 3.0; em = gHot ? 2.4 : 0.85; cmix = gHot ? 0.03 : 0.76; }
    float cTop = sd_capsule(fpR, topPos, gates[g], gHot ? 0.024 : 0.013);
    if (cTop < d) { d = cTop; mat = 3.0; em = gHot ? 2.5 : 0.78; cmix = gHot ? 0.02 : 0.76; }
  }

  // 6 Basic Event Nodes (E0..E5) with Active Minimal Cut Sets glowing Molten Orange
  vec3 evs[6];
  evs[0] = vec3(-0.56, -0.44, -0.22); // E0:Grid (shared bridge!)
  evs[1] = vec3(-1.02, -0.44, 0.42);  // E1:Gen
  evs[2] = vec3(0.04, -0.44, -0.82);  // E2:Ctrl
  evs[3] = vec3(0.42, -0.44, 0.68);   // E3:ChilA
  evs[4] = vec3(1.02, -0.44, 0.38);   // E4:ChilB
  evs[5] = vec3(0.84, -0.44, -0.26);  // E5:ChilC

  for (int i = 0; i < 6; i++) {
    float bit = mod(floor(activeMask / exp2(float(i))), 2.0);
    bool inMcs = bit > 0.5;
    bool isCrit = abs(float(i) - critEv) < 0.25;
    float birn = clamp(arrA(i), 0.05, 1.0);
    float rad = 0.105 + birn * 0.075 + (inMcs ? 0.024 * sin(t * 5.2 + float(i)) : 0.0);
    float nd = sd_sphere(fpR - evs[i], rad);
    if (nd < d) {
      d = nd;
      mat = 3.0;
      em = inMcs ? 3.1 : (isCrit ? 1.95 : 0.80);
      cmix = inMcs ? 0.01 : (isCrit ? 0.14 : 0.80);
    }
    int parentG = (i == 1) ? 0 : (i == 2 ? 1 : (i >= 3 ? 2 : 0));
    float c1 = sd_capsule(fpR, evs[i], gates[parentG], inMcs ? 0.024 : 0.011);
    if (c1 < d) { d = c1; mat = 3.0; em = inMcs ? 2.6 : 0.65; cmix = inMcs ? 0.02 : 0.78; }
    if (i == 0) {
      float cBridge = sd_capsule(fpR, evs[0], gates[1], inMcs ? 0.025 : 0.014);
      if (cBridge < d) { d = cBridge; mat = 3.0; em = inMcs ? 2.7 : 0.90; cmix = inMcs ? 0.02 : 0.42; }
    }
  }

  // Sweeping Weibull Survival Ribbon R(t) & Markov Availability Halo A(t)
  float ang = atan(p.z, p.x);
  float arcU = clamp((ang + 2.35) / 4.70, 0.0, 1.0);
  if (abs(ang) < 2.38) {
    float wbIdx = arcU * 7.0;
    int wi0 = int(floor(wbIdx));
    int wi1 = min(7, wi0 + 1);
    float wbVal = mix(arrB(wi0), arrB(wi1), fract(wbIdx));
    float mkVal = mix(arrB(8 + wi0), arrB(8 + wi1), fract(wbIdx));
    float endTaper = smoothstep(2.34, 2.02, abs(ang));

    float wbY = -0.82 + wbVal * 1.48;
    vec2 rib = vec2(length(p.xz) - 2.32, p.y - wbY);
    float ribbon = max(abs(rib.x) - 0.014, abs(rib.y) - 0.075 * endTaper);
    ribbon = max(ribbon, abs(ang) - 2.32);
    if (ribbon < d) { d = ribbon; mat = 3.0; em = 1.45 * endTaper; cmix = 0.88; }

    float mkY = -0.78 + mkVal * 1.56;
    float mkRing = length(vec2(length(p.xz) - 2.40, p.y - mkY)) - (0.019 * endTaper + 0.003);
    mkRing = max(mkRing, abs(ang) - 2.32);
    if (mkRing < d) { d = mkRing; mat = 3.0; em = 1.65 * endTaper; cmix = 0.44; }
  }

  return vec4(d, mat, em, cmix);
}

vec4 map_fault_glass(vec3 p, float t) {
  float topProb = clamp(u_t0.x, 0.01, 1.0);
  vec3 fp = p - vec3(0.0, 0.32 + 0.045 * sin(t * 1.15), 0.0);
  vec3 fpR = fp;
  fpR.xz = rot2(t * 0.16) * fpR.xz;
  // Transparent smoked-glass octahedral prism enclosing the glowing Fault Tree
  float outerPrism = sd_octahedron(fpR * vec3(0.92, 0.80, 0.92), 1.44);
  return vec4(outerPrism, 2.0, 0.35 + 0.35 * topProb, 0.72);
}

vec4 map_solid(vec3 p, float t, int st) {
  if (st == 0) return map_des_solid(p, t);
  if (st == 1) return map_queue_solid(p, t);
  if (st == 2) return map_gspn_solid(p, t);
  return map_fault_solid(p, t);
}

vec4 map_glass(vec3 p, float t, int st) {
  if (st == 0) return map_des_glass(p, t);
  if (st == 1) return map_queue_glass(p, t);
  if (st == 2) return map_gspn_glass(p, t);
  return map_fault_glass(p, t);
}

vec3 calc_normal_solid(vec3 p, float t, int st) {
  vec2 e = vec2(0.0022, -0.0022);
  return normalize(
    e.xyy * map_solid(p + e.xyy, t, st).x +
    e.yyx * map_solid(p + e.yyx, t, st).x +
    e.yxy * map_solid(p + e.yxy, t, st).x +
    e.xxx * map_solid(p + e.xxx, t, st).x
  );
}

vec3 calc_normal_glass(vec3 p, float t, int st) {
  vec2 e = vec2(0.0025, -0.0025);
  return normalize(
    e.xyy * map_glass(p + e.xyy, t, st).x +
    e.yyx * map_glass(p + e.yyx, t, st).x +
    e.yxy * map_glass(p + e.yxy, t, st).x +
    e.xxx * map_glass(p + e.xxx, t, st).x
  );
}

vec3 emissive_palette(float cmix, int st) {
  vec3 c1 = stage_accent();
  vec3 c2 = stage_accent2();
  vec3 ok = stage_ok_col();
  if (st == 0) return mix(c1, c2, clamp(cmix, 0.0, 1.0));
  if (st == 1) return mix(c1, c2, clamp(cmix, 0.0, 1.0));
  if (st == 2) {
    if (cmix < 0.5) return mix(c1, ok, cmix * 2.0);
    return mix(ok, c2, (cmix - 0.5) * 2.0);
  }
  vec3 molten = vec3(1.0, 0.30, 0.04);
  if (cmix < 0.45) return mix(molten, ok, cmix / 0.45);
  return mix(ok, c2, (cmix - 0.45) / 0.55);
}

vec3 backdrop_color(vec3 rd, int st) {
  float hor = exp(-abs(rd.y + 0.02) * 7.5);
  float zen = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 base = mix(stage_mist_col() * 0.22, vec3(0.002, 0.003, 0.007), zen);
  vec3 glowA = stage_accent() * (0.045 * hor * (0.3 + 0.7 * clamp(dot(rd, stage_key_dir()), 0.0, 1.0)));
  vec3 glowB = stage_accent2() * (0.035 * hor * (0.3 + 0.7 * clamp(dot(rd, stage_rim_dir()), 0.0, 1.0)));
  return base + glowA + glowB;
}

vec3 shade_floor(vec3 p, vec3 rd, float t, int st) {
  float r = length(p.xz);
  // Razor-thin concentric optical interferometry rings on mirror obsidian
  float ring = smoothstep(0.012, 0.0, abs(fract(r * 0.95 - t * 0.04) - 0.5));
  float spokes = smoothstep(0.012, 0.0, abs(sin(atan(p.z, p.x) * 6.0))) * smoothstep(4.5, 1.0, r) * 0.35;
  // Smooth organic caustic shimmer directly beneath the hero sculpture
  float c1 = sin(r * 6.5 - t * 1.8) * 0.5 + 0.5;
  float c2 = cos(p.x * 3.4 - p.z * 3.1 + t * 0.9) * 0.5 + 0.5;
  float caust = pow(c1 * c2, 3.2) * exp(-r * 0.62);

  vec3 n = normalize(vec3(0.0, 1.0, 0.0) + 0.007 * vec3(sin(p.x * 4.0 + t), 0.0, cos(p.z * 4.0 - t)));
  float fres = schlick_fresnel(clamp(dot(n, -rd), 0.0, 1.0), 0.04);

  vec3 col = vec3(0.003, 0.004, 0.008);
  vec3 ringTint = mix(stage_accent(), stage_accent2(), 0.5 + 0.5 * sin(r * 0.9 - t * 0.35));
  col += ringTint * (ring * 0.075 + spokes * 0.045) * exp(-r * 0.16);
  col += mix(stage_accent(), stage_accent2(), 0.35) * caust * 0.24;

  // Smooth soft planar reflection pool under the luminous sculpture
  float pool = exp(-r * r * 0.28);
  vec3 reflDir = reflect(rd, n);
  col += mix(stage_accent(), stage_accent2(), 0.5) * pool * (0.09 + 0.18 * fres);
  col += backdrop_color(reflDir, st) * fres * 0.45;
  return col;
}

void main() {
  int st = int(floor(stage_idx() + 0.5));
  float t = stage_time();
  vec3 ro = stage_eye();
  vec3 rd = stage_ray_dir(v_uv);

  float td = 0.0;
  vec4 hit = vec4(1e4, 0.0, 0.0, 0.0);
  bool didHit = false;

  bool hitGlass = false;
  vec3 glassPos = vec3(0.0);
  vec4 glassInfo = vec4(0.0);
  float glassDist = 1e4;

  vec3 glowAccum = vec3(0.0);

  for (int i = 0; i < 92; i++) {
    vec3 p = ro + rd * td;
    vec4 sRes = map_solid(p, t, st);
    float dStep = sRes.x;

    // Accumulate luminous bloom from emissive filaments, orbs, arcs & MCS
    if (sRes.y > 2.5 && sRes.y < 3.5) {
      float g = volumetric_glow(sRes.x, 0.055, 1.95) * sRes.z * 0.026;
      glowAccum += emissive_palette(sRes.w, st) * g;
    }

    // Record first refractive glass intersection WITHOUT stopping the ray!
    if (!hitGlass) {
      vec4 gRes = map_glass(p, t, st);
      if (gRes.x < 0.0025) {
        hitGlass = true;
        glassPos = p;
        glassInfo = gRes;
        glassDist = td;
        td += 0.045;
        continue;
      }
      dStep = min(dStep, gRes.x);
    }

    if (sRes.x < 0.0018) {
      hit = sRes;
      didHit = true;
      break;
    }
    td += clamp(dStep * 0.82, 0.012, 0.44);
    if (td > 18.0) break;
  }

  vec3 bg = backdrop_color(rd, st);
  vec3 hdr = bg;
  vec3 key = stage_key_dir();
  vec3 rim = stage_rim_dir();

  if (didHit) {
    vec3 p = ro + rd * td;
    vec3 surf = vec3(0.0);

    if (hit.y < 1.5) {
      surf = shade_floor(p, rd, t, st);
    } else if (hit.y < 3.5) {
      vec3 n = calc_normal_solid(p, t, st);
      float coreHot = pow(clamp(dot(n, -rd), 0.0, 1.0), 1.5);
      vec3 tint = emissive_palette(hit.w, st);
      surf = tint * (0.72 + hit.z * 1.25) + vec3(1.0, 0.96, 0.88) * (coreHot * hit.z * 0.52);
    } else {
      // Sculpted jet-black mirror volcanic obsidian ridge with razor-thin glowing contour lines
      vec3 n = calc_normal_solid(p, t, st);
      float ndl = max(dot(n, key), 0.0);
      float fres = schlick_fresnel(clamp(dot(n, -rd), 0.0, 1.0), 0.06);
      vec3 hKey = normalize(key - rd);
      vec3 hRim = normalize(rim - rd);
      float specK = pow(max(dot(n, hKey), 0.0), 96.0);
      float specR = pow(max(dot(n, hRim), 0.0), 40.0);

      // Razor-thin luminous topographic contour lines + crisp architectural micro-grid
      float iso = smoothstep(0.032, 0.0, abs(fract(p.y * 8.5) - 0.5));
      float gridX = smoothstep(0.018, 0.0, abs(fract(p.x * 1.8) - 0.5));
      float gridZ = smoothstep(0.018, 0.0, abs(fract(p.z * 1.8) - 0.5));
      float grid = max(gridX, gridZ);

      vec3 base = vec3(0.006, 0.009, 0.015);
      surf = base * (0.35 + 1.1 * ndl) + vec3(0.70, 0.88, 1.0) * specK * 1.35;
      surf += backdrop_color(reflect(rd, n), st) * fres * 0.85;
      surf += stage_accent() * (iso * 0.95 + grid * 0.16 + fres * 0.35);
      surf += stage_accent2() * (specR * 0.42);
    }

    float fog = 1.0 - exp(-td * td * stage_mist_den() * 0.12);
    hdr = mix(surf, bg, clamp(fog, 0.0, 0.85));
  }

  // Composite TRUE transparent smoked-glass optical refraction & chromatic Fresnel over interior!
  if (hitGlass && (!didHit || glassDist < td)) {
    vec3 gn = calc_normal_glass(glassPos, t, st);
    float ndv = clamp(dot(gn, -rd), 0.0, 1.0);
    float fres = schlick_fresnel(ndv, 0.06);
    vec3 hKey = normalize(key - rd);
    vec3 hRim = normalize(rim - rd);
    float specK = pow(max(dot(gn, hKey), 0.0), 120.0);
    float specR = pow(max(dot(gn, hRim), 0.0), 42.0);
    vec3 gTint = emissive_palette(glassInfo.w, st);

    // Smoked glass lets luminous interior shine right through while tinting softly
    vec3 transmit = mix(vec3(0.42, 0.50, 0.60), vec3(0.76, 0.84, 0.92), ndv);
    vec3 dispRim = chromatic_glass(gn, rd, gTint, stage_ior()) * (0.28 + 0.72 * fres);
    vec3 envRefl = backdrop_color(reflect(rd, gn), st);
    float edgeGlow = pow(1.0 - ndv, 3.2);

    vec3 glassCol = hdr * transmit + dispRim * 0.48 + envRefl * fres * 0.95;
    glassCol += vec3(1.0, 0.98, 0.94) * specK * 2.4;
    glassCol += gTint * (edgeGlow * (0.55 + glassInfo.z * 0.75) + specR * 0.75);
    float gFog = 1.0 - exp(-glassDist * glassDist * stage_mist_den() * 0.10);
    hdr = mix(glassCol, bg, clamp(gFog, 0.0, 0.65));
  }

  // Add volumetric optical bloom + subtle sculpt reticle aura when sculpting
  hdr += glowAccum * stage_bloom();
  if (stage_extra().x > 0.5) {
    vec2 sc = stage_sculpt();
    float sdRet = length((v_uv - sc) * vec2(stage_aspect(), 1.0));
    float ring = smoothstep(0.010, 0.0, abs(sdRet - 0.034));
    hdr += stage_accent() * (ring * 0.90 + volumetric_glow(sdRet, 0.022, 2.0) * 0.32);
  }

  fragColor = vec4(optical_finish(hdr, v_uv, t), 1.0);
}
`;

// State
let wasm = null;
let memory = null;
let basePtr = 0;
let snapPtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let reducedMotion = false;
let sculptMode = false;
let sculptActive = false;
let sculptU = 0.5;
let sculptV = 0.5;
let stageIdx = 0;
let rendererKind = "boot";
let gl = null;
let optical = null;
let ctx2d = null;
let lastTs = 0;
let simTime = 0;
let hudTick = 0;

const stageBuf = new Float32Array(48);
const uArrA = new Float32Array(16);
const uArrB = new Float32Array(16);
const cam = new SpringOrbitCamera(STAGE_CAMERA[0]);
const audio = new TactileAudioEngine();

const canvas = $("stage");
const gU32 = () => new Uint32Array(memory.buffer, basePtr, 64);
const gF32 = () => new Float32Array(memory.buffer, basePtr, 64);
const hex32 = (v) => "0x" + (v >>> 0).toString(16).padStart(8, "0");
const readUtf8 = (ptr, len) => (len ? new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, ptr, len)) : "");
const readSnap = () => (wasm && memory ? readUtf8(snapPtr, gU32()[G.SNAP_LEN]) || "{}" : "{}");
const setText = (id, t) => { const el = $(id); if (el) el.textContent = t; };

function buildState() {
  if (!wasm || !memory) {
    return {
      loading: true,
      stage: stageIdx,
      frame: 0,
      running: false,
      renderer: rendererKind,
      imports: importCount,
      exports: exportCount,
      wasm_bytes: wasmBytes,
    };
  }
  const snap = JSON.parse(readSnap());
  const u = gU32();
  const f = gF32();
  return {
    ...snap,
    stage: wasm.get_stage(),
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    renderer: rendererKind,
    telemetry: {
      des_util: Number(wasm.get_des_util().toFixed(4)),
      des_l: Number(wasm.get_des_l().toFixed(4)),
      des_w: Number(wasm.get_des_w().toFixed(4)),
      des_little_err: Number(wasm.get_des_little_err().toFixed(5)),
      des_fel_max: wasm.get_des_fel_max(),
      des_completed: wasm.get_des_completed(),
      des_p95_wait: Number(f[G.DES_P95_WAIT].toFixed(3)),
      mva_x: Number(wasm.get_mva_throughput().toFixed(4)),
      mva_r: Number(wasm.get_mva_response().toFixed(4)),
      mva_bottleneck: STATIONS[wasm.get_mva_bottleneck()],
      erlang_b: Number(wasm.get_erlang_b().toFixed(4)),
      erlang_c: Number(wasm.get_erlang_c().toFixed(4)),
      sla_servers: wasm.get_sla_servers(),
      jackson_l: Number(f[G.QN_JACKSON_L].toFixed(3)),
      gspn_states: wasm.get_gspn_states(),
      gspn_mean_tokens: Number(wasm.get_gspn_mean_tokens().toFixed(4)),
      gspn_throughput: Number(wasm.get_gspn_throughput().toFixed(4)),
      gspn_residual: Number(wasm.get_gspn_residual().toExponential(2)),
      gspn_p_inv_ok: u[G.PN_P_INV_OK],
      ft_top_prob: Number(wasm.get_ft_top_prob().toFixed(5)),
      ft_mcs_count: wasm.get_ft_mcs_count(),
      ft_birnbaum_e0: Number(wasm.get_ft_birnbaum(0).toFixed(4)),
      ft_weibull_mttf: Number(wasm.get_ft_weibull_mttf().toFixed(2)),
      ft_markov_avail: Number(wasm.get_ft_markov_avail().toFixed(5)),
      slab_kib: u[G.SLAB_KIB],
    },
  };
}

function mcpCall(req) {
  const id = req && req.id !== undefined ? req.id : 1;
  const method = req && req.method ? req.method : "";
  if (!wasm) return { jsonrpc: "2.0", id, result: { loading: true } };
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        serverInfo: { name: "web_sim_reliability", version: "0.2.0" },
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
          { name: "get_state", description: "Return deterministic Studio #84 Sim & Reliability snapshot and telemetry." },
          { name: "set_stage", description: "Set stage (0=DES Helix, 1=Queue Reactor, 2=GSPN Sanctuary, 3=Fault Prism)." },
          { name: "set_param", description: "Set parameter pid (0..12) to val." },
          { name: "reset", description: "Reset parameters to deterministic seed defaults." },
        ],
      },
    };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_stage") selectStage(Number(a.stage || 0), false);
    else if (p.name === "set_param") { wasm.set_param(Number(a.pid || 0), Number(a.val || 0)); syncHud(); }
    else if (p.name === "reset") { wasm.reset(); cam.transitionTo(STAGE_CAMERA[stageIdx]); syncHud(); }
    else wasm.mcp_exec(6, 0, 0);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

function registerBridge() {
  window.__bloodmagic = {
    call: mcpCall,
    getState: buildState,
    snapshot: buildState,
    set_stage: (s) => selectStage(Number(s), false),
    set_mode: (s) => selectStage(Number(s), false),
    set_param: (pid, val) => { if (!wasm) return 0; const r = wasm.set_param(Number(pid), Number(val)); syncHud(); return r; },
    set_run: (r) => { if (!wasm) return 0; const v = wasm.set_run(Number(r)); syncHud(); return v; },
    reset: () => {
      if (!wasm) return 0;
      const v = wasm.reset();
      if (reducedMotion) wasm.set_run(0);
      cam.transitionTo(STAGE_CAMERA[stageIdx]);
      syncHud();
      return v;
    },
    mcp_exec: (op, arg, val) => { if (!wasm) return 0; const v = wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)); syncHud(); return v; },
    set_camera: (preset) => { cam.transitionTo(preset || STAGE_CAMERA[stageIdx]); },
    get_renderer: () => rendererKind,
    get exports() { return wasm; },
  };
}

function selectStage(idx, withAudio = true) {
  const s = Math.max(0, Math.min(3, Math.floor(Number(idx) || 0)));
  stageIdx = s;
  const r = wasm ? wasm.set_stage(s) : s;
  cam.transitionTo(STAGE_CAMERA[s]);
  for (let i = 0; i < 4; i++) {
    const btn = $("stage-" + i);
    if (!btn) continue;
    const on = i === s;
    btn.classList.toggle("is-active", on);
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", String(on));
    btn.setAttribute("tabindex", on ? "0" : "-1");
  }
  setText("hud-hint", STAGE_HINTS[s]);
  if (withAudio) audio.modeSwell(s);
  syncHud();
  return r;
}

function applySculpt(u, v) {
  sculptU = u;
  sculptV = v;
  if (!wasm) return;
  if (stageIdx === 0) {
    wasm.set_param(1, Number((0.45 + u * 3.10).toFixed(2)));
    wasm.set_param(2, Number((0.55 + v * 1.90).toFixed(2)));
  } else if (stageIdx === 1) {
    wasm.set_param(4, Math.round(1 + u * 31));
    wasm.set_param(6, Number((0.45 + v * 1.90).toFixed(2)));
  } else if (stageIdx === 2) {
    wasm.set_param(7, Number((0.40 + u * 3.50).toFixed(2)));
    wasm.set_param(9, Number((0.05 + v * 1.40).toFixed(2)));
  } else {
    wasm.set_param(10, Number((0.02 + u * 0.42).toFixed(3)));
    wasm.set_param(11, Number((0.65 + v * 2.50).toFixed(2)));
  }
  audio.sculptPing(u, 0.4 + v * 0.6);
  syncHud();
}

function syncHud() {
  if (!wasm || !memory) return;
  const u = gU32();
  const f = gF32();
  const st = wasm.get_stage();
  const run = Boolean(u[G.RUN]);
  const runBtn = $("btn-run");
  if (runBtn) {
    runBtn.textContent = run ? "Pause" : "Run";
    runBtn.classList.toggle("is-on", run);
  }

  if (st === 0) {
    setText("m0-k", `M/M/${u[G.DES_SERVERS]} ρ`);
    setText("m0-v", `${(wasm.get_des_util() * 100).toFixed(1)}% · L=${wasm.get_des_l().toFixed(2)}`);
    setText("m1-k", "LITTLE");
    setText("m1-v", `${(wasm.get_des_little_err() * 100).toFixed(2)}% · W=${wasm.get_des_w().toFixed(2)}`);
    setText("m2-k", "FEL");
    setText("m2-v", `PK=${wasm.get_des_fel_max()} · P95=${f[G.DES_P95_WAIT].toFixed(2)}s`);
  } else if (st === 1) {
    const bn = wasm.get_mva_bottleneck();
    setText("m0-k", `MVA N=${u[G.QN_POP]}`);
    setText("m0-v", `X=${wasm.get_mva_throughput().toFixed(2)} · R=${wasm.get_mva_response().toFixed(2)}`);
    setText("m1-k", "BOTTLENECK");
    setText("m1-v", STATIONS[bn] || "DB");
    setText("m2-k", "ERLANG");
    setText("m2-v", `B=${wasm.get_erlang_b().toFixed(2)} C=${wasm.get_erlang_c().toFixed(2)} · c=${wasm.get_sla_servers()}`);
  } else if (st === 2) {
    setText("m0-k", "CTMC");
    setText("m0-v", `${wasm.get_gspn_states()} ST · E[Q]=${wasm.get_gspn_mean_tokens().toFixed(2)}`);
    setText("m1-k", "P-INV");
    setText("m1-v", `${u[G.PN_P_INV_OK] ? "VALID" : "ERR"} · X=${wasm.get_gspn_throughput().toFixed(2)}`);
    setText("m2-k", "RESID");
    setText("m2-v", `${wasm.get_gspn_residual().toExponential(1)} · ${u[G.PN_SSA_FIRES]}`);
  } else {
    const crit = u[G.FT_CRIT_EVENT];
    setText("m0-k", "P(TOP)");
    setText("m0-v", `${(wasm.get_ft_top_prob() * 100).toFixed(1)}% · ${wasm.get_ft_mcs_count()} MCS`);
    setText("m1-k", "AVAIL");
    setText("m1-v", `${(wasm.get_ft_markov_avail() * 100).toFixed(1)}% · MTTF ${wasm.get_ft_weibull_mttf().toFixed(0)}`);
    setText("m2-k", "CRIT");
    setText("m2-v", `${EVENTS[crit] || "E0"} (${f[G.FT_MAX_BIRNBAUM].toFixed(2)})`);
  }

  setText("m3-k", "WASM");
  setText("m3-v", `${importCount} IMP · ${(wasmBytes / 1024).toFixed(1)}KB`);
}

function packTelemetryUniforms(timeS) {
  uArrA.fill(0);
  uArrB.fill(0);
  let t0 = [0, 0, 0, 0];
  let t1 = [0, 0, 0, 0];
  if (!wasm || !memory) return { t0, t1 };

  const u = gU32();
  const f = gF32();
  const st = wasm.get_stage();

  if (st === 0) {
    const fel = new Float32Array(memory.buffer, basePtr + OFF.DES_FEL, 16);
    const qlen = new Float32Array(memory.buffer, basePtr + OFF.DES_QLEN, 48);
    t0 = [wasm.get_des_util(), wasm.get_des_l(), u[G.DES_SERVERS], wasm.get_des_w()];
    t1 = [wasm.get_des_little_err(), wasm.get_des_fel_max(), f[G.DES_P95_WAIT], f[G.DES_LAMBDA]];
    for (let i = 0; i < 16; i++) uArrA[i] = fel[i];
    for (let i = 0; i < 16; i++) uArrB[i] = qlen[i * 3];
  } else if (st === 1) {
    const stU = new Float32Array(memory.buffer, basePtr + OFF.QN_ST_UTIL, 4);
    const stL = new Float32Array(memory.buffer, basePtr + OFF.QN_ST_QLEN, 4);
    const stD = new Float32Array(memory.buffer, basePtr + OFF.QN_ST_DEM, 4);
    const xCur = new Float32Array(memory.buffer, basePtr + OFF.QN_X, 32);
    const asymp = Math.max(0.25, f[G.QN_ASYMP_X]);
    t0 = [wasm.get_mva_throughput(), wasm.get_mva_response(), wasm.get_mva_bottleneck(), wasm.get_erlang_c()];
    t1 = [u[G.QN_POP], f[G.QN_DB_SCALE], wasm.get_erlang_b(), wasm.get_sla_servers()];
    for (let i = 0; i < 4; i++) {
      uArrA[i] = stU[i];
      uArrA[4 + i] = stL[i];
      uArrA[8 + i] = stD[i];
    }
    for (let i = 0; i < 16; i++) uArrB[i] = Math.min(1.2, xCur[i * 2] / asymp);
  } else if (st === 2) {
    const pi = new Float32Array(memory.buffer, basePtr + OFF.PN_PI, 12);
    const places = new Float32Array(memory.buffer, basePtr + OFF.PN_PLACES, 6);
    const tok = new Uint32Array(memory.buffer, basePtr + OFF.PN_CUR_TOK, 6);
    const ssa = new Float32Array(memory.buffer, basePtr + OFF.PN_SSA_HIST, 48);
    t0 = [wasm.get_gspn_states(), wasm.get_gspn_mean_tokens(), f[G.PN_UTIL], wasm.get_gspn_throughput()];
    t1 = [tok[5], u[G.PN_P_INV_OK], f[G.PN_FAIL], u[G.PN_SSA_FIRES]];
    for (let i = 0; i < 12; i++) uArrA[i] = pi[i];
    for (let i = 0; i < 4; i++) uArrA[12 + i] = tok[i];
    for (let i = 0; i < 10; i++) uArrB[i] = ssa[i * 4];
    for (let i = 0; i < 5; i++) uArrB[10 + i] = places[i === 4 ? 5 : i];
  } else {
    const birn = new Float32Array(memory.buffer, basePtr + OFF.FT_BIRN, 6);
    const fv = new Float32Array(memory.buffer, basePtr + OFF.FT_FV, 6);
    const mcs = new Uint32Array(memory.buffer, basePtr + OFF.FT_MCS, 16);
    const wbR = new Float32Array(memory.buffer, basePtr + OFF.FT_WEIB_R, 32);
    const mkA = new Float32Array(memory.buffer, basePtr + OFF.FT_MKV_A, 32);
    const nMcs = Math.max(1, wasm.get_ft_mcs_count());
    const activeIdx = Math.floor(timeS * 0.45) % nMcs;
    const activeMask = mcs[activeIdx] || 1;
    t0 = [wasm.get_ft_top_prob(), nMcs, u[G.FT_CRIT_EVENT], wasm.get_ft_markov_avail()];
    t1 = [wasm.get_ft_weibull_mttf(), f[G.FT_BETA], f[G.FT_BASE_P], activeMask];
    for (let i = 0; i < 6; i++) {
      uArrA[i] = birn[i];
      uArrA[6 + i] = fv[i];
    }
    for (let i = 0; i < 8; i++) {
      uArrB[i] = wbR[i * 4];
      uArrB[8 + i] = mkA[i * 4];
    }
  }
  return { t0, t1 };
}

function initRenderer() {
  if (!canvas) return;
  try {
    gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
    if (gl) {
      optical = createOpticalQuadProgram(gl, FRAGMENT_BODY);
      optical.uT0 = optical.uniform("u_t0");
      optical.uT1 = optical.uniform("u_t1");
      optical.uArrA = optical.uniform("u_arrA[0]");
      optical.uArrB = optical.uniform("u_arrB[0]");
      rendererKind = "webgl2";
      return;
    }
  } catch (err) {
    gl = null;
    optical = null;
    console.warn("WebGL2 optical stage unavailable, falling back to Canvas2D:", err);
  }
  ctx2d = canvas.getContext("2d");
  rendererKind = "canvas2d";
}

function resizeCanvas() {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, gl ? 1.5 : 2.0);
  const w = Math.max(320, Math.floor(window.innerWidth * dpr));
  const h = Math.max(240, Math.floor(window.innerHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  if (gl) gl.viewport(0, 0, w, h);
}

function renderFallback2D(timeS) {
  if (!ctx2d || !canvas) return;
  const w = canvas.width;
  const h = canvas.height;
  const cx = w * 0.5;
  const cy = h * 0.52;
  const rad = Math.min(w, h) * 0.28;
  const grad = ctx2d.createRadialGradient(cx, cy, rad * 0.1, cx, cy, Math.max(w, h) * 0.72);
  grad.addColorStop(0, "#121a28");
  grad.addColorStop(1, "#05070b");
  ctx2d.fillStyle = grad;
  ctx2d.fillRect(0, 0, w, h);

  const colors = ["#ff5e1a", "#4de2ff", "#44e5a0", "#ffbe55"];
  const col = colors[stageIdx] || "#ff5e1a";
  ctx2d.strokeStyle = col;
  ctx2d.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx2d.globalAlpha = 0.22 + i * 0.22;
    ctx2d.beginPath();
    ctx2d.ellipse(cx, cy, rad * (0.55 + i * 0.28), rad * (0.28 + i * 0.16), timeS * 0.15 * (i + 1), 0, Math.PI * 2);
    ctx2d.stroke();
  }
  ctx2d.globalAlpha = 1;
}

function renderFrame(dt) {
  const autoDrift = reducedMotion || sculptActive ? 0.0 : 0.045;
  const basis = cam.step(dt, simTime, autoDrift);
  const { t0, t1 } = packTelemetryUniforms(simTime);

  if (gl && optical) {
    const preset = STAGE_PRESETS[stageIdx] || OPTICAL_PRESETS.obsidianAmber;
    const isRunning = wasm && memory ? gU32()[G.RUN] : 0;
    packStageUniforms(stageBuf, basis, cam, preset, {
      width: canvas.width,
      height: canvas.height,
      timeS: simTime,
      stageIdx,
      sculptU,
      sculptV,
      extra: [sculptActive ? 1.0 : 0.0, t0[0], 1.0, isRunning],
    });
    gl.useProgram(optical.program);
    gl.uniform4fv(optical.uT0, t0);
    gl.uniform4fv(optical.uT1, t1);
    gl.uniform4fv(optical.uArrA, uArrA);
    gl.uniform4fv(optical.uArrB, uArrB);
    optical.draw(stageBuf);
  } else {
    renderFallback2D(simTime);
  }
}

function wireControls() {
  for (let i = 0; i < 4; i++) {
    const btn = $("stage-" + i);
    if (!btn) continue;
    btn.addEventListener("click", () => selectStage(i, true));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); selectStage((i + 1) % 4, true); $("stage-" + ((i + 1) % 4))?.focus(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); selectStage((i + 3) % 4, true); $("stage-" + ((i + 3) % 4))?.focus(); }
    });
  }

  $("btn-sculpt")?.addEventListener("click", () => {
    sculptMode = !sculptMode;
    $("btn-sculpt")?.classList.toggle("is-on", sculptMode);
    canvas?.classList.toggle("is-sculpt", sculptMode);
    if (sculptMode) audio.chime(0.65, 0.2);
  });

  $("btn-sound")?.addEventListener("click", () => {
    const on = audio.toggle();
    $("btn-sound")?.classList.toggle("is-on", on);
  });

  $("btn-run")?.addEventListener("click", () => {
    if (!wasm || !memory) return;
    wasm.set_run(gU32()[G.RUN] ? 0 : 1);
    audio.chime(gU32()[G.RUN] ? 0.8 : 0.3, 0);
    syncHud();
  });

  $("btn-reset")?.addEventListener("click", () => {
    if (wasm) {
      wasm.reset();
      if (reducedMotion) wasm.set_run(0);
    }
    cam.transitionTo(STAGE_CAMERA[stageIdx]);
    audio.chime(0.95, 0);
    syncHud();
  });

  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key >= "1" && e.key <= "4") selectStage(Number(e.key) - 1, true);
    else if (e.key === " ") {
      e.preventDefault();
      if (wasm && memory) { wasm.set_run(gU32()[G.RUN] ? 0 : 1); syncHud(); }
    } else if (e.key === "r" || e.key === "R") {
      if (wasm) { wasm.reset(); if (reducedMotion) wasm.set_run(0); }
      cam.transitionTo(STAGE_CAMERA[stageIdx]);
      syncHud();
    } else if (e.key === "s" || e.key === "S") {
      sculptMode = !sculptMode;
      $("btn-sculpt")?.classList.toggle("is-on", sculptMode);
      canvas?.classList.toggle("is-sculpt", sculptMode);
    } else if (e.key === "m" || e.key === "M") {
      const on = audio.toggle();
      $("btn-sound")?.classList.toggle("is-on", on);
    }
  });

  bindOpticalControls(canvas, cam, {
    isSculptMode: () => sculptMode,
    onSculpt: (u, v) => applySculpt(u, v),
    onDragState: (dragging, sculpting) => {
      sculptActive = Boolean(dragging && sculpting);
      $("hud-bottom")?.classList.toggle("is-dimmed", dragging);
      canvas?.classList.toggle("is-sculpt", sculptMode || sculptActive);
    },
  });
}

function tick(ts) {
  const dt = lastTs ? Math.min(0.05, Math.max(0.008, (ts - lastTs) / 1000)) : 0.016;
  lastTs = ts;
  if (!reducedMotion) simTime += dt;
  if (wasm && memory) {
    wasm.step(dt);
    hudTick += dt;
    if (hudTick >= 0.12) {
      hudTick = 0;
      syncHud();
    }
  }
  renderFrame(dt);
  requestAnimationFrame(tick);
}

async function boot() {
  registerBridge();
  initRenderer();
  resizeCanvas();
  wireControls();
  window.addEventListener("resize", resizeCanvas);

  try {
    const resp = await fetch("./sim_reliability.wasm");
    if (!resp.ok) throw new Error("HTTP " + resp.status + " fetching sim_reliability.wasm");
    const buf = await resp.arrayBuffer();
    wasmBytes = buf.byteLength;
    const mod = new WebAssembly.Module(buf);
    importCount = WebAssembly.Module.imports(mod).length;
    const { instance } = await WebAssembly.instantiate(buf, {});
    wasm = instance.exports;
    memory = wasm.memory;
    exportCount = Object.keys(wasm).length;
    wasm.init(8400);
    basePtr = wasm.get_base_ptr();
    snapPtr = wasm.get_snap_ptr();

    const query = new URLSearchParams(location.search);
    const qRaw = query.has("stage") ? query.get("stage") : query.get("mode");
    const qStage = qRaw !== null ? Number(qRaw) : 0;
    reducedMotion = query.has("reduced")
      ? query.get("reduced") === "1"
      : matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
    if (reducedMotion) wasm.set_run(0);

    selectStage(Number.isInteger(qStage) && qStage >= 0 && qStage < STAGES.length ? qStage : 0, false);
    wasm.step_once(0.04);
    syncHud();
    renderFrame(0.016);
    requestAnimationFrame(tick);
  } catch (err) {
    const el = $("err");
    if (el) {
      el.textContent = "Boot failure: " + String(err);
      el.classList.add("is-visible");
    }
  }
}

boot();
