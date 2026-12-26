// SPDX-License-Identifier: MIT
// Studio #87 — Compression & Wavelet Codec 3D Optical Instrument (WebGL2 GLSL ES 3.00 + Zero-Import Blood WASM)
import {
  OPTICAL_PRESETS,
  SpringOrbitCamera,
  bindOpticalControls,
  createOpticalQuadProgram,
  packStageUniforms,
} from "../shared/optical_stage.js";
import { TactileAudioEngine } from "../shared/tactile_audio.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);

const IMG_W = 48;
const IMG_H = 32;

const OFF = {
  SNAP: 256,
  FB_L: 320 * 4,
  FB_R: 1856 * 4,
  LZ_MODES: 3400 * 4,
  LZ_TOKS: 3440 * 4,
  LZ_SRC: 18432,
  ANS_SYM: 4800 * 4,
  ANS_TANS: 4864 * 4,
  ANS_CURVE: 5120 * 4,
  BWT_SA: 5800 * 4,
  BWT_L: 5864 * 4,
  BWT_MTF: 5928 * 4,
  BWT_STAGES: 5992 * 4,
  BWT_SRC: 24576,
  BWT_ROTS: 24832,
  WAV_RD: 12744 * 4,
  WAV_SUB: 12800 * 4,
};

const MODES = ["lz77_dp", "ans_entropy", "bwt_mtf_rle0", "wavelet_codec"];
const LZ_CORPORA = ["JSON", "CODE", "RLE", "TELEMETRY"];
const LZ_PARSERS = ["GREEDY", "LAZY", "OPTIMAL DP", "DICT + DP"];
const ANS_MODELS = ["Skewed Binary", "Geometric-8", "Bi-State 4", "Telemetry Tail"];
const BWT_CORPORA = ["FIBONACCI", "PROSE", "DNA", "JSON"];
const WAV_FILTERS = ["CDF 5/3", "CDF 9/7"];
const WAV_SCENES = ["Zone Plate", "Step Bars", "Radial Terrain", "Chirp Grid"];

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12, LZ_SRC_LEN: 14, BWT_SRC_LEN: 15,
  LZ_CORPUS: 16, LZ_PARSER: 17, ANS_SKEW: 18, ANS_MARKOV: 19, ANS_MODEL: 20,
  BWT_CORPUS: 21, WAV_BPP: 22, WAV_FILTER: 23, WAV_LOSSLESS: 24, WAV_SCENE: 25,
  LZ_RAW_B: 32, LZ_OUT_B: 33, LZ_RATIO: 34, LZ_MATCHES: 35, LZ_LITS: 36, LZ_AVG_LEN: 37, LZ_DICT_HITS: 38, LZ_TOKS: 39,
  ANS_HX: 40, ANS_RANS: 41, ANS_TANS: 42, ANS_HUFF: 43, ANS_ORD1: 44, ANS_GAIN: 45, ANS_OVERHEAD: 46, ANS_STATES: 47,
  BWT_PIDX: 48, BWT_RUNS: 49, BWT_ZERO_PCT: 50, BWT_RLE_SYMS: 51, BWT_RAW_ENT: 52, BWT_MTF_ENT: 53, BWT_RLE_ENT: 54, BWT_RT_OK: 55,
  WAV_PSNR: 56, WAV_SSIM: 57, WAV_MSE: 58, WAV_NZ: 59, WAV_EFF_BPP: 60, WAV_MAX_ERR: 61, WAV_QSTEP: 62, WAV_LEVELS: 63,
};

const STAGE_CAMERA = [
  { yaw: 0.50, pitch: 0.44, dist: 5.50, target: [0.0, 0.08, 0.0] },
  { yaw: 0.52, pitch: 0.25, dist: 5.45, target: [0.0, 0.16, 0.0] },
  { yaw: 0.36, pitch: 0.27, dist: 5.55, target: [0.0, 0.14, 0.0] },
  { yaw: 0.62, pitch: 0.38, dist: 5.85, target: [0.0, 0.16, 0.0] },
];

const STAGE_PRESETS = [
  { ...OPTICAL_PRESETS.obsidianAmber, exposure: 1.06, bloom: 0.58 },
  { ...OPTICAL_PRESETS.cryoPrism, exposure: 1.04, bloom: 0.52 },
  { ...OPTICAL_PRESETS.biolumCyan, exposure: 1.02, bloom: 0.50 },
  { ...OPTICAL_PRESETS.voidGold, exposure: 1.08, bloom: 0.56 },
];

const STAGE_HINTS = [
  "ORBIT · SCROLL ZOOM · SHIFT+DRAG PARSER/CORPUS · 1–4",
  "ORBIT · SCROLL ZOOM · SHIFT+DRAG SKEW p(A) / ρ · 1–4",
  "ORBIT · SCROLL ZOOM · SHIFT+DRAG BWT CORPUS · 1–4",
  "ORBIT · SCROLL ZOOM · SHIFT+DRAG BPP / FILTER · 1–4",
];

const FRAGMENT_BODY = `
uniform vec4 u_t0;
uniform vec4 u_t1;
uniform vec4 u_arrA[4];
uniform vec4 u_arrB[4];
uniform sampler2D u_fbL;
uniform sampler2D u_fbR;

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

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float sd_round_box(vec3 p, vec3 b, float r) {
  return sd_box(p, b - vec3(r)) - r;
}

float sd_cylinder(vec3 p, float r, float h) {
  vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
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

float sd_quad_arc(vec3 p, vec3 a, vec3 b, vec3 ctrl, float rad) {
  vec3 lo = min(min(a, b), ctrl) - vec3(rad + 0.12);
  vec3 hi = max(max(a, b), ctrl) + vec3(rad + 0.12);
  vec3 q = max(max(lo - p, p - hi), 0.0);
  float bb = length(q);
  if (bb > 0.22) return bb + 0.05;
  float d = 1e5;
  vec3 prev = a;
  for (int i = 1; i <= 12; i++) {
    float t = float(i) / 12.0;
    float it = 1.0 - t;
    vec3 cur = it * it * a + 2.0 * it * t * ctrl + t * t * b;
    d = min(d, sd_capsule(p, prev, cur, rad));
    prev = cur;
  }
  return d;
}

// ============================================================================
// STAGE 0 — LZ77 OPTIMAL: Hovering Obsidian Ring of Glass Byte Prisms +
// Glowing Optimal-DP Backreference Laser Arcs
// ============================================================================
vec4 map_lz_solid(vec3 p, float t) {
  float ratio = clamp(u_t0.x, 1.0, 6.0);
  float parserIdx = floor(u_t0.w + 0.5);
  float d = p.y + 1.24;
  float mat = 1.0, em = 0.0, cmix = 0.0;

  // Hovering jet-black obsidian annular ring chassis beneath the 16 byte prisms
  vec3 ringP = p - vec3(0.0, -0.36, 0.0);
  float obsRing = max(abs(length(ringP.xz) - 1.66) - 0.24, abs(ringP.y) - 0.068) - 0.014;
  if (obsRing < d) { d = obsRing; mat = 4.0; em = 0.18; cmix = 0.10; }
  float rimOuter = sd_torus(ringP - vec3(0.0, 0.072, 0.0), vec2(1.90, 0.011));
  if (rimOuter < d) { d = rimOuter; mat = 3.0; em = 1.15; cmix = 0.04; }
  float rimInner = sd_torus(ringP - vec3(0.0, 0.072, 0.0), vec2(1.42, 0.011));
  if (rimInner < d) { d = rimInner; mat = 3.0; em = 1.05; cmix = 0.90; }

  // Polar-folded 16 Inner Glowing Byte-Span Cores (10x faster than looping 16x!)
  float rXZ = length(p.xz);
  if (abs(rXZ - 1.66) < 0.45 && p.y > -0.55 && p.y < 0.75) {
    float spin = t * 0.10;
    float ang = mod(atan(p.z, p.x) - spin + 6.2831853, 6.2831853);
    float sector = 0.3926991;
    int idx = int(mod(floor(ang / sector + 0.5), 16.0));
    float a = float(idx) * sector + spin;
    float tokKind = arrA(idx);
    float bob = 0.024 * sin(t * 2.2 + float(idx) * 0.65);
    float coreH = (tokKind > 1.5) ? 0.52 : (tokKind > 0.5 ? 0.42 : 0.22);
    vec3 pp = p - vec3(cos(a) * 1.66, -0.24 + coreH * 0.5 + bob, sin(a) * 1.66);
    pp.xz = rot2(-a) * pp.xz;
    float fil = sd_round_box(pp, vec3(0.036, coreH * 0.40, 0.048), 0.012);
    if (fil < d) {
      d = fil;
      mat = 3.0;
      em = (tokKind > 1.5) ? 1.85 : (tokKind > 0.5 ? 1.55 : 0.72);
      cmix = (tokKind > 1.5) ? 0.48 : (tokKind > 0.5 ? 0.03 : 0.92);
    }
    float collar = sd_torus(pp + vec3(0.0, coreH * 0.50, 0.0), vec2(0.112, 0.008));
    if (collar < d) {
      d = collar;
      mat = 3.0;
      em = (tokKind > 0.5) ? 1.05 : 0.50;
      cmix = (tokKind > 1.5) ? 0.48 : (tokKind > 0.5 ? 0.06 : 0.88);
    }
  }

  // 5 Silky-Smooth Optimal-DP Backreference Laser Arcs vaulting across the ring
  for (int m = 0; m < 5; m++) {
    float srcSlot = arrB(m * 2);
    float dstSlot = arrB(m * 2 + 1);
    float a0 = srcSlot * 0.3926991 + t * 0.10;
    float a1 = dstSlot * 0.3926991 + t * 0.10;
    vec3 p0 = vec3(cos(a0) * 1.66, 0.24, sin(a0) * 1.66);
    vec3 p1 = vec3(cos(a1) * 1.66, 0.24, sin(a1) * 1.66);
    float span = length(p1 - p0);
    vec3 ctrl = mix(p0, p1, 0.5) * 0.38 + vec3(0.0, 0.78 + span * 0.24 + float(m) * 0.09, 0.0);
    bool isDict = (m == 4 && parserIdx > 2.5);
    float arcD = sd_quad_arc(p, p0, p1, ctrl, isDict ? 0.017 : 0.013);
    if (arcD < d) {
      d = arcD;
      mat = 3.0;
      em = isDict ? 1.95 : 1.55;
      cmix = isDict ? 0.48 : (0.02 + float(m) * 0.04);
    }
    float u = fract(t * (0.48 + 0.08 * float(m)) + float(m) * 0.21);
    float iu = 1.0 - u;
    vec3 pkt = iu * iu * p0 + 2.0 * iu * u * ctrl + u * u * p1;
    float orb = sd_sphere(p - pkt, 0.048);
    if (orb < d) {
      d = orb;
      mat = 3.0;
      em = 2.4;
      cmix = isDict ? 0.48 : 0.02;
    }
  }

  // Central Optimal-DP Solver Beacon + 4 Parser Benchmark Rings (Greedy..Dict+DP)
  vec3 cp = p - vec3(0.0, 0.12 + 0.035 * sin(t * 1.5), 0.0);
  float coreOrb = sd_sphere(cp, 0.14 + 0.015 * sin(t * 4.2));
  if (coreOrb < d) { d = coreOrb; mat = 3.0; em = 2.05; cmix = 0.03; }
  for (int k = 0; k < 4; k++) {
    float frac = clamp(arrB(10 + k), 0.25, 1.0);
    bool act = abs(float(k) - parserIdx) < 0.25;
    vec3 rp = cp - vec3(0.0, -0.34 + float(k) * 0.22, 0.0);
    rp.xz = rot2(t * (0.4 + 0.18 * float(k))) * rp.xz;
    float pr = sd_torus(rp, vec2(0.32 + frac * 0.36, act ? 0.017 : 0.009));
    if (pr < d) {
      d = pr;
      mat = 3.0;
      em = act ? 1.75 : 0.65;
      cmix = (k == 3) ? 0.48 : (act ? 0.03 : 0.90);
    }
  }
  float axis = sd_capsule(p, vec3(0.0, -0.96, 0.0), vec3(0.0, 0.62 + ratio * 0.10, 0.0), 0.010);
  if (axis < d) { d = axis; mat = 3.0; em = 0.95; cmix = 0.88; }

  return vec4(d, mat, em, cmix);
}

vec4 map_lz_glass(vec3 p, float t) {
  float d = 1e5;
  float em = 0.0, cmix = 0.12;
  float rXZ = length(p.xz);
  if (abs(rXZ - 1.66) < 0.45 && p.y > -0.55 && p.y < 0.78) {
    float spin = t * 0.10;
    float ang = mod(atan(p.z, p.x) - spin + 6.2831853, 6.2831853);
    float sector = 0.3926991;
    int idx = int(mod(floor(ang / sector + 0.5), 16.0));
    float a = float(idx) * sector + spin;
    float tokKind = arrA(idx);
    float bob = 0.024 * sin(t * 2.2 + float(idx) * 0.65);
    float h = (tokKind > 1.5) ? 0.58 : (tokKind > 0.5 ? 0.47 : 0.26);
    vec3 pp = p - vec3(cos(a) * 1.66, -0.24 + h * 0.5 + bob, sin(a) * 1.66);
    pp.xz = rot2(-a) * pp.xz;
    float prism = sd_round_box(pp, vec3(0.115, h * 0.52, 0.135), 0.022);
    if (prism < d) {
      d = prism;
      em = (tokKind > 0.5) ? 0.45 : 0.22;
      cmix = (tokKind > 1.5) ? 0.48 : (tokKind > 0.5 ? 0.05 : 0.90);
    }
  } else {
    d = min(d, max(abs(rXZ - 1.66) - 0.32, abs(p.y - 0.05) - 0.55));
  }
  vec3 cp = p - vec3(0.0, 0.12 + 0.035 * sin(t * 1.5), 0.0);
  cp.xz = rot2(t * 0.42) * cp.xz;
  float coreOct = sd_octahedron(cp, 0.32);
  if (coreOct < d) { d = coreOct; em = 0.48; cmix = 0.06; }
  return vec4(d, 2.0, em, cmix);
}

// ============================================================================
// STAGE 1 — rANS ENTROPY: Translucent Stacked Refractive Probability Lenses
// glowing inside a Crystal Cylinder beneath the Shannon H(X) Ring
// ============================================================================
vec4 map_ans_solid(vec3 p, float t) {
  float hx = clamp(u_t0.x, 0.15, 2.6);
  float rans = clamp(u_t0.y, 0.15, 2.6);
  float huff = clamp(u_t0.z, 0.50, 3.0);
  float skew = clamp(u_t1.x, 0.50, 0.97);
  float d = p.y + 1.24;
  float mat = 1.0, em = 0.0, cmix = 0.0;

  // Machined Obsidian Pedestal Base & Precision Top Collar of Crystal Cylinder
  float basePed = sd_cylinder(p - vec3(0.0, -1.06, 0.0), 1.04, 0.16) - 0.025;
  if (basePed < d) { d = basePed; mat = 4.0; em = 0.16; cmix = 0.12; }
  float baseGlow = sd_torus(p - vec3(0.0, -0.89, 0.0), vec2(0.96, 0.013));
  if (baseGlow < d) { d = baseGlow; mat = 3.0; em = 1.35; cmix = 0.06; }
  float crownBezel = sd_torus(p - vec3(0.0, 1.02, 0.0), vec2(0.94, 0.026));
  if (crownBezel < d) { d = crownBezel; mat = 4.0; em = 0.22; cmix = 0.14; }
  float crownGlow = sd_torus(p - vec3(0.0, 1.05, 0.0), vec2(0.94, 0.010));
  if (crownGlow < d) { d = crownGlow; mat = 3.0; em = 1.25; cmix = 0.08; }

  // Central Coherent rANS Renormalization Plasma Spire
  float axisPulse = 0.032 + 0.010 * sin(t * 4.2 - p.y * 5.5);
  float beam = sd_capsule(p, vec3(0.0, -0.88, 0.0), vec3(0.0, 1.48, 0.0), axisPulse);
  if (beam < d) { d = beam; mat = 3.0; em = 1.75; cmix = 0.04; }

  // 5 Crisp Luminous Probability Lens Rim Rings & Focal Cores inside the Cylinder
  float yCursor = -0.68;
  for (int i = 0; i < 5; i++) {
    float prob = clamp(arrA(i), 0.025, 0.96);
    float bandH = 0.12 + prob * 0.88;
    float ly = yCursor + bandH * 0.5;
    yCursor += bandH + 0.10;
    if (ly > 0.88) break;

    float lensR = 0.54 + 0.22 * sqrt(prob);
    float cm = (i == 0) ? 0.04 : (i == 1 ? 0.46 : (i == 2 ? 0.68 : 0.94));
    float rim = sd_torus(p - vec3(0.0, ly, 0.0), vec2(lensR, 0.014 + 0.008 * prob));
    if (rim < d) { d = rim; mat = 3.0; em = 1.25 + 0.95 * prob; cmix = cm; }
    float coreR = sd_torus(p - vec3(0.0, ly, 0.0), vec2(0.16 + 0.08 * prob, 0.008));
    if (coreR < d) { d = coreR; mat = 3.0; em = 1.40; cmix = cm; }
  }

  // Crowning Shannon H(X) Limit Ring (Emerald) + rANS Ring (Cyan) + Huffman Gap Ring (Coral-Amber)
  float hxY = 1.32 + 0.04 * sin(t * 1.4);
  float hxRad = 0.72 + clamp(hx * 0.26, 0.06, 0.62);
  float shannonRing = sd_torus(p - vec3(0.0, hxY, 0.0), vec2(hxRad, 0.018));
  if (shannonRing < d) { d = shannonRing; mat = 3.0; em = 1.95; cmix = 0.50; }

  float ransRad = 0.72 + clamp(rans * 0.26, 0.06, 0.62) + 0.03;
  float ransRing = sd_torus(p - vec3(0.0, hxY - 0.11, 0.0), vec2(ransRad, 0.012));
  if (ransRing < d) { d = ransRing; mat = 3.0; em = 1.55; cmix = 0.04; }

  float huffRad = 0.72 + clamp(huff * 0.26, 0.08, 0.80);
  vec3 hp = p - vec3(0.0, hxY + 0.15, 0.0);
  hp.xy = rot2(0.10 * sin(t * 1.1)) * hp.xy;
  float huffRing = sd_torus(hp, vec2(huffRad, 0.016));
  if (huffRing < d) { d = huffRing; mat = 3.0; em = 1.85; cmix = 0.98; }

  // Polar-folded 16 Outer 64-State tANS Orbital Needles
  float track = sd_torus(p - vec3(0.0, -0.78, 0.0), vec2(1.94, 0.014));
  if (track < d) { d = track; mat = 4.0; em = 0.18; cmix = 0.12; }
  float rXZ = length(p.xz);
  if (abs(rXZ - 1.94) < 0.28 && p.y > -0.90 && p.y < 0.60) {
    float spin = -t * 0.12;
    float ang = mod(atan(p.z, p.x) - spin + 6.2831853, 6.2831853);
    float sector = 0.3926991;
    int sIdx = int(mod(floor(ang / sector + 0.5), 16.0));
    float sa = float(sIdx) * sector + spin;
    float nb = clamp(arrB(sIdx), 0.0, 6.0);
    float nh = 0.14 + nb * 0.16;
    vec3 np = p - vec3(cos(sa) * 1.94, -0.78 + nh * 0.5, sin(sa) * 1.94);
    float needle = sd_capsule(np, vec3(0.0, -nh * 0.5, 0.0), vec3(0.0, nh * 0.5, 0.0), 0.020);
    if (needle < d) {
      d = needle;
      mat = 3.0;
      em = 0.90 + nb * 0.26;
      cmix = (nb > 2.5) ? 0.96 : (nb > 0.5 ? 0.06 : 0.50);
    }
  }

  // Orbiting renormalization photons inside the cylinder
  for (int k = 0; k < 4; k++) {
    float pa = t * (1.8 + skew * 1.2) + float(k) * 1.570796;
    float py = -0.55 + fract(t * 0.24 + float(k) * 0.25) * 1.45;
    vec3 pp = vec3(cos(pa) * 0.42, py, sin(pa) * 0.42);
    float orb = sd_sphere(p - pp, 0.036);
    if (orb < d) { d = orb; mat = 3.0; em = 2.15; cmix = (k == 0) ? 0.50 : 0.04; }
  }

  return vec4(d, mat, em, cmix);
}

vec4 map_ans_glass(vec3 p, float t) {
  float d = 1e5;
  float em = 0.0, cmix = 0.08;

  // Ultra-clean single-surface crystal cylinder wall (exact Lipschitz SDF, no inner dark clipping!)
  vec3 cp = p - vec3(0.0, 0.07, 0.0);
  float cylWall = max(abs(length(cp.xz) - 0.92) - 0.015, abs(cp.y) - 0.94);
  if (cylWall < d) { d = cylWall; em = 0.24; cmix = 0.06; }

  // 5 Lipschitz-Exact Beveled Optical Disc Lenses stacked inside the cylinder
  float yCursor = -0.68;
  for (int i = 0; i < 5; i++) {
    float prob = clamp(arrA(i), 0.025, 0.96);
    float bandH = 0.12 + prob * 0.88;
    float ly = yCursor + bandH * 0.5;
    yCursor += bandH + 0.10;
    if (ly > 0.88) break;

    float lensR = 0.52 + 0.22 * sqrt(prob);
    float lensH = 0.032 + 0.046 * prob;
    vec3 lp = p - vec3(0.0, ly, 0.0);
    float lens = sd_cylinder(lp, lensR, lensH) - 0.018;
    if (lens < d) {
      d = lens;
      em = 0.36 + 0.35 * prob;
      cmix = (i == 0) ? 0.04 : (i == 1 ? 0.46 : (i == 2 ? 0.68 : 0.94));
    }
  }

  return vec4(d, 2.0, em, cmix);
}

// ============================================================================
// STAGE 2 — BWT / MTF: 3D Spiral of Sorted BWT Rotation Ribbons collapsing
// into a Serene Blazing Emerald-Gold MTF/RLE0 Beam
// ============================================================================
vec4 map_bwt_solid(vec3 p, float t) {
  float zeroPct = clamp(u_t0.y / 100.0, 0.05, 0.98);
  float rleRatio = clamp(u_t0.w, 1.0, 6.0);
  float d = p.y + 1.24;
  float mat = 1.0, em = 0.0, cmix = 0.0;

  // Sleek Jet-Black Obsidian Focusing Aperture Base (cleanly below hovering spiral)
  float base = sd_torus(p - vec3(0.0, -1.14, 0.0), vec2(1.54, 0.055));
  if (base < d) { d = base; mat = 4.0; em = 0.16; cmix = 0.12; }
  float baseRim = sd_torus(p - vec3(0.0, -1.08, 0.0), vec2(1.54, 0.011));
  if (baseRim < d) { d = baseRim; mat = 3.0; em = 1.05; cmix = 0.08; }

  // Serene Blazing Emerald-Gold MTF / RLE-0 Central Coherent Beam
  float beamRad = 0.068 + 0.032 * zeroPct + 0.010 * sin(p.y * 6.0 - t * 3.2);
  float coreBeam = sd_capsule(p, vec3(0.0, -1.10, 0.0), vec3(0.0, 1.62, 0.0), beamRad);
  if (coreBeam < d) {
    d = coreBeam;
    mat = 3.0;
    em = 1.65 + 0.45 * zeroPct;
    cmix = 0.18 + 0.24 * (0.5 + 0.5 * sin(p.y * 2.0 - t * 1.4)); // lush emerald <-> gold
  }

  // Ascending Warm-Gold Zero-Burst Photonic Ripples riding up the MTF/RLE0 beam
  for (int k = 0; k < 5; k++) {
    float u = fract(t * 0.26 + float(k) * 0.20);
    float ry = mix(-0.92, 1.46, u);
    float taper = sin(u * 3.14159265);
    float pulseR = sd_torus(p - vec3(0.0, ry, 0.0), vec2(0.24 + 0.06 * taper, 0.012 * taper + 0.003));
    if (pulseR < d) {
      d = pulseR;
      mat = 3.0;
      em = 1.75 * taper;
      cmix = 0.54;
    }
  }

  // 4 Entropy-Collapse Funnel Rings (Raw -> BWT -> MTF -> Bijective RLE-0)
  for (int s = 0; s < 4; s++) {
    float entNorm = clamp(arrB(s), 0.14, 1.0);
    float fy = -0.78 + float(s) * 0.72;
    float fr = 0.42 + entNorm * 1.38;
    float ring = sd_torus(p - vec3(0.0, fy, 0.0), vec2(fr, 0.012));
    if (ring < d) {
      d = ring;
      mat = 3.0;
      em = (s == 3) ? 1.75 : (0.90 + float(s) * 0.22);
      cmix = (s == 3) ? 0.52 : (s == 2 ? 0.26 : (s == 1 ? 0.06 : 0.90));
    }
  }

  // 3D Conical Spiral of Sorted BWT Rotation Ribbons (cleanly elevated above base)
  float yh = clamp((p.y + 0.80) / 2.22, 0.0, 1.0);
  float env = smoothstep(0.0, 0.09, yh) * smoothstep(1.0, 0.88, yh);
  float coneR = mix(1.82, 0.36, pow(yh, 0.86));
  float theta = atan(p.z, p.x);
  float spin = t * 0.38;
  float twist = yh * 3.2 * 6.2831853 - spin;

  // Primary sweeping BWT rotation ribbon edge filament (emerald -> gold as entropy collapses)
  float da1 = atan(sin(theta - twist), cos(theta - twist));
  vec2 rib1 = vec2(length(p.xz) - coneR, da1 * coneR * 0.22);
  float dRib1 = max(abs(rib1.x) - (0.048 * env + 0.006), abs(rib1.y) - (0.010 * env + 0.003));
  dRib1 = max(dRib1, max(-0.80 - p.y, p.y - 1.42));
  if (dRib1 < d) {
    d = dRib1;
    mat = 3.0;
    em = (0.95 + 0.75 * yh) * env;
    cmix = mix(0.04, 0.52, yh);
  }

  // Secondary counter-phase BWT rotation ribbon (cyan-amber -> gold)
  float da2 = atan(sin(theta - (twist + 3.14159265)), cos(theta - (twist + 3.14159265)));
  vec2 rib2 = vec2(length(p.xz) - coneR * 0.93, da2 * coneR * 0.22);
  float dRib2 = max(abs(rib2.x) - (0.036 * env + 0.005), abs(rib2.y) - (0.009 * env + 0.003));
  dRib2 = max(dRib2, max(-0.80 - p.y, p.y - 1.42));
  if (dRib2 < d) {
    d = dRib2;
    mat = 3.0;
    em = (0.85 + 0.65 * yh) * env;
    cmix = mix(0.94, 0.48, yh);
  }

  // 16 Discrete Sorted Rotation Vanes riding the collapsing spiral (clean Lipschitz SDF, zero clipping!)
  for (int i = 0; i < 16; i++) {
    float u = (float(i) + 0.5) / 16.0;
    float vy = mix(-0.70, 1.32, u);
    float mtfRank = arrA(i);
    float isZero = step(mtfRank, 0.05);
    float vr = mix(1.80, 0.38, pow(u, 0.86));
    float va = u * 3.2 * 6.2831853 - spin;
    vec3 vp = p - vec3(cos(va) * vr, vy, sin(va) * vr);
    vp.xz = rot2(-va) * vp.xz;
    float lenX = mix(0.20, 0.11, u) + (1.0 - isZero) * 0.05;
    float vane = sd_round_box(vp, vec3(lenX, 0.014, 0.042), 0.006);
    if (vane < d) {
      d = vane;
      mat = 3.0;
      em = isZero > 0.5 ? (1.18 + 0.20 * min(4.0, rleRatio)) : 1.10;
      cmix = isZero > 0.5 ? mix(0.10, 0.50, u) : 0.96;
    }
  }

  return vec4(d, mat, em, cmix);
}

vec4 map_bwt_glass(vec3 p, float t) {
  float d = 1e5;
  float em = 0.0, cmix = 0.28;
  // Sleek refractive crystal waveguide sheathing the emerald-gold MTF/RLE0 beam
  vec3 cp = p - vec3(0.0, 0.24, 0.0);
  float sheath = max(abs(length(cp.xz) - 0.22) - 0.014, abs(cp.y) - 1.32);
  if (sheath < d) { d = sheath; em = 0.36; cmix = 0.32; }

  float crown = sd_octahedron(p - vec3(0.0, 1.66, 0.0), 0.19);
  if (crown < d) { d = crown; em = 0.52; cmix = 0.54; }
  return vec4(d, 2.0, em, cmix);
}

// ============================================================================
// STAGE 3 — WAVELET 2D: 4-Tier Nested Translucent Mallat 2D CDF 5/3 & 9/7
// Glass Subband Slabs hovering over a Shimmering Reconstructed Wave Surface
// ============================================================================
float sample_recon_height(vec2 xz) {
  vec2 uv = clamp(xz / vec2(3.30, 2.24) + 0.5, 0.02, 0.98);
  vec2 tx = vec2(1.0 / 48.0, 1.0 / 32.0);
  vec2 fuv = vec2(uv.x, 1.0 - uv.y);
  // 5-tap smooth kernel eliminates 48x32 pixel staircasing for liquid-smooth wave ridges
  vec3 c0 = texture(u_fbR, fuv).rgb;
  vec3 c1 = texture(u_fbR, fuv + vec2(tx.x, 0.0)).rgb;
  vec3 c2 = texture(u_fbR, fuv - vec2(tx.x, 0.0)).rgb;
  vec3 c3 = texture(u_fbR, fuv + vec2(0.0, tx.y)).rgb;
  vec3 c4 = texture(u_fbR, fuv - vec2(0.0, tx.y)).rgb;
  vec3 avg = c0 * 0.4 + (c1 + c2 + c3 + c4) * 0.15;
  return dot(avg, vec3(0.299, 0.587, 0.114));
}

vec4 map_wav_solid(vec3 p, float t) {
  float psnr = clamp(u_t0.x, 10.0, 60.0);
  float lossless = u_t1.y;
  float d = p.y + 1.24;
  float mat = 1.0, em = 0.0, cmix = 0.0;

  // Shimmering Reconstructed 3D Wave Surface driven LIVE by WASM u_fbR (cleanly below L1 slab)
  float hSample = sample_recon_height(p.xz);
  float shimmer = 0.018 * sin(p.x * 5.0 - t * 1.5) * cos(p.z * 4.6 + t * 1.1);
  float waveY = -1.04 + hSample * 0.42 + shimmer;
  float baseBox = sd_round_box(p - vec3(0.0, -1.02, 0.0), vec3(1.68, 0.42, 1.14), 0.045);
  float terrain = max(baseBox, (p.y - waveY) * 0.52);
  if (terrain < d) { d = terrain; mat = 5.0; em = 0.45; cmix = hSample; }

  // Glowing perimeter frame around the reconstructed wave surface
  vec2 qf = abs(p.xz) - vec2(1.70, 1.16);
  float frameDist = abs(max(qf.x, qf.y));
  float baseFrame = length(vec2(frameDist, p.y + 1.16)) - 0.012;
  if (baseFrame < d) { d = baseFrame; mat = 3.0; em = 1.35; cmix = lossless > 0.5 ? 0.50 : 0.05; }

  // 4-Tier Nested Mallat Subband Glowing Rim Frames + Quadrant Crosshairs (L1 -> L2 -> L3 -> LL3)
  float slabY[4];
  slabY[0] = -0.06;
  slabY[1] = 0.42;
  slabY[2] = 0.88;
  slabY[3] = 1.34;

  vec2 slabHalf[4];
  slabHalf[0] = vec2(1.56, 1.04); // L1 Detail 48x32
  slabHalf[1] = vec2(1.12, 0.75); // L2 Detail 24x16
  slabHalf[2] = vec2(0.74, 0.50); // L3 Detail 12x8
  slabHalf[3] = vec2(0.42, 0.28); // LL3 DC Core 6x4

  for (int lvl = 0; lvl < 4; lvl++) {
    float en = clamp(arrA(3 - lvl), 0.15, 1.25);
    float bob = 0.018 * sin(t * 1.4 + float(lvl) * 1.1);
    float y = slabY[lvl] + bob;
    vec2 h = slabHalf[lvl];
    // Distinct tier palette: L1 Sapphire-Blue -> L2 Cyan -> L3 Emerald -> LL3 Molten Gold
    float cm = (lvl == 3) ? 0.04 : (lvl == 2 ? 0.48 : (lvl == 1 ? 0.78 : 0.96));

    vec2 qp = abs(p.xz) - h;
    float edge2 = length(max(qp, 0.0)) + min(max(qp.x, qp.y), 0.0);
    float rim = length(vec2(abs(edge2), p.y - y)) - 0.012;
    if (rim < d) { d = rim; mat = 3.0; em = 1.15 + en * 0.85; cmix = cm; }

    if (lvl < 3) {
      float divX = sd_capsule(p, vec3(0.0, y, -h.y), vec3(0.0, y, h.y), 0.007);
      float divZ = sd_capsule(p, vec3(-h.x, y, 0.0), vec3(h.x, y, 0.0), 0.007);
      float divD = min(divX, divZ);
      if (divD < d) { d = divD; mat = 3.0; em = 0.95 + en * 0.55; cmix = cm; }
    } else {
      float dcOrb = sd_sphere(p - vec3(0.0, y + 0.14, 0.0), 0.080 + 0.012 * sin(t * 3.2));
      if (dcOrb < d) { d = dcOrb; mat = 3.0; em = 2.15; cmix = lossless > 0.5 ? 0.50 : 0.04; }
    }
  }

  // 4 Delicate Golden Projection Rails linking nested pyramid corners down to the reconstructed surface
  for (int c = 0; c < 4; c++) {
    float sx = (c == 0 || c == 3) ? -1.0 : 1.0;
    float sz = (c < 2) ? -1.0 : 1.0;
    vec3 botC = vec3(sx * 1.56, -0.78, sz * 1.04);
    vec3 topC = vec3(sx * 0.42, 1.34, sz * 0.28);
    float rail = sd_capsule(p, botC, topC, 0.006);
    if (rail < d) { d = rail; mat = 3.0; em = 0.75 + (psnr / 60.0) * 0.45; cmix = 0.08; }
  }

  return vec4(d, mat, em, cmix);
}

vec4 map_wav_glass(vec3 p, float t) {
  float d = 1e5;
  float em = 0.0, cmix = 0.0;
  float slabY[4];
  slabY[0] = -0.06;
  slabY[1] = 0.42;
  slabY[2] = 0.88;
  slabY[3] = 1.34;

  vec2 slabHalf[4];
  slabHalf[0] = vec2(1.56, 1.04);
  slabHalf[1] = vec2(1.12, 0.75);
  slabHalf[2] = vec2(0.74, 0.50);
  slabHalf[3] = vec2(0.42, 0.28);

  for (int lvl = 0; lvl < 4; lvl++) {
    float bob = 0.018 * sin(t * 1.4 + float(lvl) * 1.1);
    float y = slabY[lvl] + bob;
    vec2 h = slabHalf[lvl];
    float slab = sd_round_box(p - vec3(0.0, y, 0.0), vec3(h.x, 0.026, h.y), 0.010);
    if (slab < d) {
      d = slab;
      em = 0.24 + float(lvl) * 0.10;
      cmix = float(lvl) / 3.0;
    }
  }
  return vec4(d, 2.0, em, cmix);
}

vec4 map_solid(vec3 p, float t, int st) {
  if (st == 0) return map_lz_solid(p, t);
  if (st == 1) return map_ans_solid(p, t);
  if (st == 2) return map_bwt_solid(p, t);
  return map_wav_solid(p, t);
}

vec4 map_glass(vec3 p, float t, int st) {
  if (st == 0) return map_lz_glass(p, t);
  if (st == 1) return map_ans_glass(p, t);
  if (st == 2) return map_bwt_glass(p, t);
  return map_wav_glass(p, t);
}

vec3 calc_normal_solid(vec3 p, float t, int st, float eps) {
  vec2 e = vec2(eps, -eps);
  return normalize(
    e.xyy * map_solid(p + e.xyy, t, st).x +
    e.yyx * map_solid(p + e.yyx, t, st).x +
    e.yxy * map_solid(p + e.yxy, t, st).x +
    e.xxx * map_solid(p + e.xxx, t, st).x
  );
}

vec3 calc_normal_glass(vec3 p, float t, int st) {
  vec2 e = vec2(0.0024, -0.0024);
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
  float x = clamp(cmix, 0.0, 1.0);
  if (st == 0) {
    if (x < 0.5) return mix(c1, ok, x * 2.0);
    return mix(ok, c2, (x - 0.5) * 2.0);
  }
  if (st == 1) {
    if (x < 0.5) return mix(c1, ok, x * 2.0);
    return mix(ok, c2, (x - 0.5) * 2.0);
  }
  if (st == 2) {
    vec3 emCol = vec3(0.14, 0.94, 0.58);
    vec3 gold = vec3(1.0, 0.74, 0.16);
    if (x < 0.5) return mix(emCol, gold, x * 2.0);
    return mix(gold, c2, (x - 0.5) * 2.0);
  }
  if (x < 0.5) return mix(c1, ok, x * 2.0);
  return mix(ok, c2, (x - 0.5) * 2.0);
}

vec3 backdrop_color(vec3 rd, int st) {
  float hor = exp(-abs(rd.y + 0.02) * 7.2);
  float zen = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 base = mix(stage_mist_col() * 0.25, vec3(0.002, 0.003, 0.007), zen);
  vec3 glowA = stage_accent() * (0.044 * hor * (0.3 + 0.7 * clamp(dot(rd, stage_key_dir()), 0.0, 1.0)));
  vec3 glowB = stage_accent2() * (0.034 * hor * (0.3 + 0.7 * clamp(dot(rd, stage_rim_dir()), 0.0, 1.0)));
  return base + glowA + glowB;
}

vec3 shade_floor(vec3 p, vec3 rd, float t, int st) {
  float r = length(p.xz);
  float ring = smoothstep(0.012, 0.0, abs(fract(r * 0.92 - t * 0.035) - 0.5));
  float spokes = smoothstep(0.012, 0.0, abs(sin(atan(p.z, p.x) * 8.0))) * smoothstep(4.6, 1.0, r) * 0.28;
  float c1 = sin(r * 6.2 - t * 1.6) * 0.5 + 0.5;
  float c2 = cos(p.x * 3.3 - p.z * 3.1 + t * 0.85) * 0.5 + 0.5;
  float caust = pow(c1 * c2, 3.0) * exp(-r * 0.58);

  vec3 n = normalize(vec3(0.0, 1.0, 0.0) + 0.006 * vec3(sin(p.x * 4.0 + t), 0.0, cos(p.z * 4.0 - t)));
  float fres = schlick_fresnel(clamp(dot(n, -rd), 0.0, 1.0), 0.04);

  vec3 col = vec3(0.003, 0.004, 0.008);
  vec3 ringTint = mix(stage_accent(), stage_accent2(), 0.5 + 0.5 * sin(r * 0.85 - t * 0.3));
  col += ringTint * (ring * 0.068 + spokes * 0.040) * exp(-r * 0.16);
  col += mix(stage_accent(), stage_ok_col(), 0.45) * caust * 0.18;

  float pool = exp(-r * r * 0.25);
  vec3 reflDir = reflect(rd, n);
  col += mix(stage_accent(), stage_accent2(), 0.48) * pool * (0.08 + 0.16 * fres);
  col += backdrop_color(reflDir, st) * fres * 0.42;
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

  int glassCount = 0;
  vec3 glassPos0 = vec3(0.0), glassPos1 = vec3(0.0);
  vec4 glassInfo0 = vec4(0.0), glassInfo1 = vec4(0.0);
  float glassDist0 = 1e4, glassDist1 = 1e4;

  vec3 glowAccum = vec3(0.0);

  for (int i = 0; i < 88; i++) {
    vec3 p = ro + rd * td;
    vec4 sRes = map_solid(p, t, st);
    float dStep = sRes.x;

    if (sRes.y > 2.5 && sRes.y < 3.5) {
      float g = volumetric_glow(sRes.x, 0.038, 2.15) * sRes.z * 0.015;
      glowAccum += emissive_palette(sRes.w, st) * g;
    }

    if (glassCount < 2) {
      vec4 gRes = map_glass(p, t, st);
      if (gRes.x < 0.0025) {
        if (glassCount == 0) {
          glassPos0 = p;
          glassInfo0 = gRes;
          glassDist0 = td;
        } else {
          glassPos1 = p;
          glassInfo1 = gRes;
          glassDist1 = td;
        }
        glassCount++;
        td += (st == 3) ? 0.26 : 0.095;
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
      vec3 n = calc_normal_solid(p, t, st, 0.0022);
      float coreHot = pow(clamp(dot(n, -rd), 0.0, 1.0), 1.6);
      vec3 tint = emissive_palette(hit.w, st);
      surf = tint * (0.68 + hit.z * 0.92) + vec3(1.0, 0.96, 0.88) * (coreHot * hit.z * 0.24);
    } else if (hit.y < 4.5) {
      // Deep jet-black mirror volcanic obsidian with recessed luminous micro-grooves
      vec3 n = calc_normal_solid(p, t, st, 0.0022);
      float ndl = max(dot(n, key), 0.0);
      float fres = schlick_fresnel(clamp(dot(n, -rd), 0.0, 1.0), 0.05);
      vec3 hKey = normalize(key - rd);
      vec3 hRim = normalize(rim - rd);
      float specK = pow(max(dot(n, hKey), 0.0), 110.0);
      float specR = pow(max(dot(n, hRim), 0.0), 48.0);
      float groove = smoothstep(0.018, 0.0, abs(fract(length(p.xz) * 7.5) - 0.5));
      vec3 base = vec3(0.004, 0.006, 0.011);
      surf = base * (0.30 + 0.85 * ndl) + vec3(0.75, 0.88, 1.0) * specK * 0.95;
      surf += backdrop_color(reflect(rd, n), st) * fres * 0.42;
      surf += stage_accent() * (fres * 0.22 + groove * 0.14) + stage_accent2() * (specR * 0.28);
    } else {
      // Stage 3 Shimmering Reconstructed 3D Wave Surface (liquid midnight-obsidian + gold/cyan ridge caustics)
      vec3 n = calc_normal_solid(p, t, st, 0.012);
      float ndl = max(dot(n, key), 0.0);
      float ndv = clamp(dot(n, -rd), 0.0, 1.0);
      float fres = schlick_fresnel(ndv, 0.06);
      vec3 hKey = normalize(key - rd);
      float specK = pow(max(dot(n, hKey), 0.0), 72.0);
      vec2 wuv = clamp(p.xz / vec2(3.30, 2.24) + 0.5, 0.02, 0.98);
      float lum = sample_recon_height(p.xz);
      float iso = smoothstep(0.032, 0.0, abs(fract(p.y * 14.0) - 0.5));
      float grid = max(smoothstep(0.018, 0.0, abs(fract(wuv.x * 12.0) - 0.5)), smoothstep(0.018, 0.0, abs(fract(wuv.y * 8.0) - 0.5)));

      vec3 ridgeTint = mix(vec3(0.10, 0.24, 0.52), stage_accent(), smoothstep(0.15, 0.92, lum));
      surf = vec3(0.006, 0.009, 0.018) * (0.35 + 0.95 * ndl) + ridgeTint * (0.14 + 0.62 * lum * lum);
      surf += mix(stage_accent2(), stage_accent(), lum) * (iso * 0.55 + grid * 0.10);
      surf += vec3(1.0, 0.92, 0.76) * specK * 1.15 + backdrop_color(reflect(rd, n), st) * fres * 0.55;
    }

    float fog = 1.0 - exp(-td * td * stage_mist_den() * 0.10);
    hdr = mix(surf, bg, clamp(fog, 0.0, 0.80));
  }

  // Back-to-front crystal-clear smoked-glass optical refraction (layer 1 then layer 0)
  for (int layer = 1; layer >= 0; layer--) {
    if (layer >= glassCount) continue;
    vec3 gPos = (layer == 0) ? glassPos0 : glassPos1;
    vec4 gInfo = (layer == 0) ? glassInfo0 : glassInfo1;
    float gDist = (layer == 0) ? glassDist0 : glassDist1;
    if (didHit && gDist >= td) continue;

    vec3 gn = calc_normal_glass(gPos, t, st);
    float ndv = clamp(dot(gn, -rd), 0.0, 1.0);
    float fres = schlick_fresnel(ndv, 0.045);
    vec3 hKey = normalize(key - rd);
    vec3 hRim = normalize(rim - rd);
    float specK = pow(max(dot(gn, hKey), 0.0), 128.0);
    float specR = pow(max(dot(gn, hRim), 0.0), 48.0);
    vec3 gTint = emissive_palette(gInfo.w, st);

    // Stage 3 Mallat Glass Slabs: crystal-clear smoked glass with holographic luminous wavelet coefficients!
    vec3 subbandGlow = vec3(0.0);
    if (st == 3) {
      int lvl = int(floor(gInfo.w * 3.0 + 0.5));
      float cmTier = (lvl == 3) ? 0.04 : (lvl == 2 ? 0.48 : (lvl == 1 ? 0.78 : 0.96));
      gTint = emissive_palette(cmTier, st);
      vec2 hs = (lvl == 0) ? vec2(1.56, 1.04) : (lvl == 1 ? vec2(1.12, 0.75) : (lvl == 2 ? vec2(0.74, 0.50) : vec2(0.42, 0.28)));
      vec2 suv = clamp(gPos.xz / (hs * 2.0) + 0.5, 0.01, 0.99);
      float qScale = (lvl == 0) ? 1.0 : (lvl == 1 ? 0.5 : (lvl == 2 ? 0.25 : 0.125));
      vec3 pyr = texture(u_fbL, vec2(suv.x * qScale, (1.0 - suv.y) * qScale)).rgb;
      float pLum = dot(pyr, vec3(0.3, 0.59, 0.11));
      float coeff = smoothstep(0.26, 0.88, pLum);
      // Crisp holographic grid etching + glowing active wavelet coefficients ONLY (clear smoked glass elsewhere!)
      float subGrid = max(smoothstep(0.022, 0.0, abs(fract(suv.x * 8.0) - 0.5)), smoothstep(0.022, 0.0, abs(fract(suv.y * 6.0) - 0.5)));
      subbandGlow = gTint * (coeff * 0.42 + subGrid * 0.06);
    }

    // Ultra-clear optical transmission in the interior, strong chromatic Fresnel on grazing edges
    vec3 transmit = (st == 3) ? mix(vec3(0.68, 0.74, 0.82), vec3(0.92, 0.94, 0.97), ndv) : mix(vec3(0.58, 0.65, 0.74), vec3(0.88, 0.92, 0.96), ndv);
    vec3 dispRim = chromatic_glass(gn, rd, gTint, stage_ior()) * ((st == 3 ? 0.08 : 0.14) + 0.58 * fres);
    vec3 envRefl = backdrop_color(reflect(rd, gn), st);
    float edgeGlow = pow(1.0 - ndv, 3.6);

    vec3 glassCol = hdr * transmit + dispRim * 0.30 + envRefl * fres * (st == 3 ? 0.34 : 0.58) + subbandGlow;
    glassCol += vec3(1.0, 0.98, 0.95) * specK * (st == 3 ? 1.15 : 1.65);
    glassCol += gTint * (edgeGlow * (0.34 + gInfo.z * 0.46) + specR * 0.38);
    float gFog = 1.0 - exp(-gDist * gDist * stage_mist_den() * 0.08);
    hdr = mix(glassCol, bg, clamp(gFog, 0.0, 0.55));
  }

  hdr += glowAccum * stage_bloom();

  if (stage_extra().x > 0.5) {
    vec2 sc = stage_sculpt();
    float sdRet = length((v_uv - sc) * vec2(stage_aspect(), 1.0));
    float ring = smoothstep(0.010, 0.0, abs(sdRet - 0.034));
    hdr += stage_accent() * (ring * 0.85 + volumetric_glow(sdRet, 0.022, 2.0) * 0.28);
  }

  fragColor = vec4(optical_finish(hdr, v_uv, t), 1.0);
}
`;

// State
let wasm = null;
let memory = null;
let basePtr = 0;
let snapPtr = 0;
let lzPtr = 0;
let bwtPtr = 0;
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
let texFbL = null;
let texFbR = null;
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
      mode: stageIdx,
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
    mode: u[G.MODE],
    frame: u[G.FRAME],
    running: Boolean(u[G.RUN]),
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    renderer: rendererKind,
    telemetry: {
      lz_out_b: u[G.LZ_OUT_B],
      lz_ratio: Number(f[G.LZ_RATIO].toFixed(2)),
      ans_hx: Number(f[G.ANS_HX].toFixed(3)),
      ans_tans: Number(f[G.ANS_TANS].toFixed(3)),
      ans_huff: Number(f[G.ANS_HUFF].toFixed(3)),
      ans_overhead: Number(f[G.ANS_OVERHEAD].toFixed(4)),
      bwt_runs: u[G.BWT_RUNS],
      bwt_zero_pct: Number(f[G.BWT_ZERO_PCT].toFixed(1)),
      bwt_rt_ok: u[G.BWT_RT_OK],
      wav_psnr: Number(f[G.WAV_PSNR].toFixed(2)),
      wav_ssim: Number(f[G.WAV_SSIM].toFixed(4)),
      wav_max_err: u[G.WAV_MAX_ERR],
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
        serverInfo: { name: "web_codec_lab", version: "0.2.0" },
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
          { name: "get_state", description: "Return deterministic Studio #87 Codec Workbench snapshot and telemetry." },
          { name: "set_mode", description: "Set stage (0=LZ77+DP, 1=rANS/tANS, 2=BWT+MTF+RLE0, 3=CDF 5/3+9/7 Wavelet)." },
          { name: "set_lz_corpus", description: "Set LZ77 corpus (0=JSON, 1=Code, 2=RLE, 3=Telemetry)." },
          { name: "set_lz_parser", description: "Set LZ77 parser (0=Greedy, 1=Lazy, 2=OptimalDp, 3=Dict+DP)." },
          { name: "set_ans_skew", description: "Set ANS primary skew probability (0.50..0.97)." },
          { name: "set_ans_markov", description: "Set Order-1 Markov correlation (0.00..0.95)." },
          { name: "set_ans_model", description: "Set ANS source model (0..3)." },
          { name: "set_bwt_corpus", description: "Set BWT corpus (0=Fibonacci, 1=Prose, 2=DNA, 3=JSON)." },
          { name: "set_wav_bpp", description: "Set wavelet bitrate (0.25..4.00 bpp)." },
          { name: "set_wav_filter", description: "Set wavelet lifting filter (0=CDF 5/3, 1=CDF 9/7)." },
          { name: "set_wav_lossless", description: "Toggle lossless CDF 5/3 mode (0 or 1)." },
          { name: "set_wav_scene", description: "Set 48x32 wavelet test signal (0..3)." },
          { name: "set_param", description: "Set parameter pid (0..10) to val." },
        ],
      },
    };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_mode") selectStage(Number(a.mode || 0), false);
    else if (p.name === "set_lz_corpus") { wasm.set_param(1, Number(a.corpus || 0)); refresh(); }
    else if (p.name === "set_lz_parser") { wasm.set_param(2, Number(a.parser || 0)); refresh(); }
    else if (p.name === "set_ans_skew") { wasm.set_param(3, Number(a.skew ?? 0.86)); refresh(); }
    else if (p.name === "set_ans_markov") { wasm.set_param(4, Number(a.markov ?? 0.65)); refresh(); }
    else if (p.name === "set_ans_model") { wasm.set_param(5, Number(a.model || 0)); refresh(); }
    else if (p.name === "set_bwt_corpus") { wasm.set_param(6, Number(a.corpus || 0)); refresh(); }
    else if (p.name === "set_wav_bpp") { wasm.set_param(9, 0); wasm.set_param(7, Number(a.bpp ?? 1.0)); refresh(); }
    else if (p.name === "set_wav_filter") { wasm.set_param(9, 0); wasm.set_param(8, Number(a.filter || 0)); refresh(); }
    else if (p.name === "set_wav_lossless") { wasm.set_param(9, Number(a.lossless ? 1 : 0)); refresh(); }
    else if (p.name === "set_wav_scene") { wasm.set_param(10, Number(a.scene || 0)); refresh(); }
    else if (p.name === "set_param") { wasm.set_param(Number(a.pid || 0), Number(a.val || 0)); refresh(); }
    else { wasm.mcp_exec(6, 0, 0); refresh(); }
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

function registerBridge() {
  window.__bloodmagic = {
    call: mcpCall,
    getState: buildState,
    snapshot: buildState,
    set_mode: (m) => selectStage(Number(m), false),
    set_lz_corpus: (c) => { if (!wasm) return 0; const r = wasm.set_param(1, Number(c)); refresh(); return r; },
    set_lz_parser: (p) => { if (!wasm) return 0; const r = wasm.set_param(2, Number(p)); refresh(); return r; },
    set_ans_skew: (v) => { if (!wasm) return 0; const r = wasm.set_param(3, Number(v)); refresh(); return r; },
    set_ans_markov: (v) => { if (!wasm) return 0; const r = wasm.set_param(4, Number(v)); refresh(); return r; },
    set_ans_model: (v) => { if (!wasm) return 0; const r = wasm.set_param(5, Number(v)); refresh(); return r; },
    set_bwt_corpus: (c) => { if (!wasm) return 0; const r = wasm.set_param(6, Number(c)); refresh(); return r; },
    set_wav_bpp: (v) => { if (!wasm) return 0; wasm.set_param(9, 0); const r = wasm.set_param(7, Number(v)); refresh(); return r; },
    set_wav_filter: (v) => { if (!wasm) return 0; wasm.set_param(9, 0); const r = wasm.set_param(8, Number(v)); refresh(); return r; },
    set_wav_lossless: (v) => { if (!wasm) return 0; const r = wasm.set_param(9, Number(v ? 1 : 0)); refresh(); return r; },
    set_wav_scene: (v) => { if (!wasm) return 0; const r = wasm.set_param(10, Number(v)); refresh(); return r; },
    set_run: (r) => { if (!wasm) return 0; const v = wasm.set_run(Number(r)); refresh(); return v; },
    set_param: (pid, val) => { if (!wasm) return 0; const v = wasm.set_param(Number(pid), Number(val)); refresh(); return v; },
    mcp_exec: (op, arg, val) => { if (!wasm) return 0; const v = wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)); refresh(); return v; },
    set_camera: (preset) => { cam.transitionTo(preset || STAGE_CAMERA[stageIdx]); },
    get_renderer: () => rendererKind,
    get exports() { return wasm; },
  };
}

function selectStage(idx, withAudio = true) {
  const s = Math.max(0, Math.min(3, Math.floor(Number(idx) || 0)));
  stageIdx = s;
  const r = wasm ? wasm.set_mode(s) : s;
  cam.transitionTo(STAGE_CAMERA[s]);
  for (let i = 0; i < 4; i++) {
    const btn = $("mode-" + i);
    if (!btn) continue;
    const on = i === s;
    btn.classList.toggle("is-active", on);
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-current", String(on));
    btn.setAttribute("aria-selected", String(on));
    btn.setAttribute("tabindex", on ? "0" : "-1");
  }
  setText("hud-hint", STAGE_HINTS[s]);
  if (withAudio) audio.modeSwell(s);
  refresh();
  return r;
}

function applySculpt(u, v) {
  sculptU = u;
  sculptV = v;
  if (!wasm) return;
  if (stageIdx === 0) {
    wasm.set_param(2, Math.min(3, Math.floor(u * 4)));
    wasm.set_param(1, Math.min(3, Math.floor(v * 4)));
  } else if (stageIdx === 1) {
    wasm.set_param(3, Number((0.50 + u * 0.47).toFixed(2)));
    wasm.set_param(4, Number((v * 0.95).toFixed(2)));
  } else if (stageIdx === 2) {
    wasm.set_param(6, Math.min(3, Math.floor(u * 4)));
  } else {
    if (v > 0.86) {
      wasm.set_param(8, 0);
      wasm.set_param(9, 1);
    } else {
      wasm.set_param(9, 0);
      wasm.set_param(7, Number((0.25 + u * 3.75).toFixed(2)));
      wasm.set_param(8, v > 0.43 ? 1 : 0);
      wasm.set_param(10, Math.min(3, Math.floor((v / 0.86) * 4)));
    }
  }
  audio.sculptPing(u, 0.35 + v * 0.65);
  refresh();
}

function syncHud() {
  if (!wasm || !memory) return;
  const u = gU32();
  const f = gF32();
  const mode = u[G.MODE];
  const run = Boolean(u[G.RUN]);
  const runBtn = $("btn-run");
  if (runBtn) {
    runBtn.textContent = run ? "Pause" : "Run";
    runBtn.classList.toggle("is-on", run);
  }

  if (mode === 0) {
    setText("m0-k", LZ_CORPORA[u[G.LZ_CORPUS]] || "LZ77");
    setText("m0-v", `${u[G.LZ_OUT_B]}B / ${u[G.LZ_RAW_B]}B (${f[G.LZ_RATIO].toFixed(2)}×)`);
    setText("m1-k", "MATCHES");
    setText("m1-v", `${u[G.LZ_MATCHES]}M · ${u[G.LZ_LITS]}L · ${u[G.LZ_DICT_HITS]}D`);
    setText("m2-k", "PARSER");
    setText("m2-v", `${LZ_PARSERS[u[G.LZ_PARSER]] || "DP"} · ${f[G.LZ_AVG_LEN].toFixed(1)}B`);
  } else if (mode === 1) {
    setText("m0-k", `p(A)=${Math.round(f[G.ANS_SKEW] * 100)}%`);
    setText("m0-v", `H=${f[G.ANS_HX].toFixed(3)} · rANS=${f[G.ANS_RANS].toFixed(3)}`);
    setText("m1-k", "tANS GAP");
    setText("m1-v", `+${f[G.ANS_OVERHEAD].toFixed(3)} vs HUFF ${f[G.ANS_HUFF].toFixed(3)}`);
    setText("m2-k", "ORD-1");
    setText("m2-v", `${f[G.ANS_ORD1].toFixed(3)}b (-${f[G.ANS_GAIN].toFixed(3)})`);
  } else if (mode === 2) {
    setText("m0-k", BWT_CORPORA[u[G.BWT_CORPUS]] || "BWT");
    setText("m0-v", `${u[G.BWT_RUNS]} RUNS · PIDX=${u[G.BWT_PIDX]}`);
    setText("m1-k", "MTF ZERO");
    setText("m1-v", `${f[G.BWT_ZERO_PCT].toFixed(1)}% · ${u[G.BWT_RLE_SYMS]} RLE`);
    setText("m2-k", "ENTROPY");
    setText("m2-v", `${f[G.BWT_RAW_ENT].toFixed(2)}→${f[G.BWT_RLE_ENT].toFixed(2)} b/B${u[G.BWT_RT_OK] ? " · EXACT" : ""}`);
  } else {
    const wll = u[G.WAV_LOSSLESS];
    const filt = wll ? "5/3 LOSSLESS" : WAV_FILTERS[u[G.WAV_FILTER]];
    setText("m0-k", filt);
    setText("m0-v", `${f[G.WAV_PSNR].toFixed(1)}dB · SSIM ${f[G.WAV_SSIM].toFixed(3)}`);
    setText("m1-k", "COEFFS");
    setText("m1-v", `${u[G.WAV_NZ]}/1536 (${(u[G.WAV_NZ] * 100 / 1536).toFixed(0)}%)`);
    setText("m2-k", "RATE");
    setText("m2-v", wll ? "EXACT · ERR=0" : `${f[G.WAV_BPP].toFixed(2)} BPP · ERR≤${u[G.WAV_MAX_ERR]}`);
  }

  setText("m3-k", "WASM");
  setText("m3-v", `${importCount} IMP · ${(wasmBytes / 1024).toFixed(1)}KB`);
}

function uploadWasmTextures() {
  if (!gl || !memory || !texFbL || !texFbR) return;
  const viewL = new Uint8Array(memory.buffer, basePtr + OFF.FB_L, IMG_W * IMG_H * 4);
  const viewR = new Uint8Array(memory.buffer, basePtr + OFF.FB_R, IMG_W * IMG_H * 4);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texFbL);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, IMG_W, IMG_H, gl.RGBA, gl.UNSIGNED_BYTE, viewL);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, texFbR);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, IMG_W, IMG_H, gl.RGBA, gl.UNSIGNED_BYTE, viewR);
}

function packTelemetryUniforms() {
  uArrA.fill(0);
  uArrB.fill(0);
  let t0 = [0, 0, 0, 0];
  let t1 = [0, 0, 0, 0];
  if (!wasm || !memory) return { t0, t1 };

  const u = gU32();
  const f = gF32();
  const mode = u[G.MODE];

  if (mode === 0) {
    const modesU = new Uint32Array(memory.buffer, basePtr + OFF.LZ_MODES, 32);
    const toks = new Uint32Array(memory.buffer, basePtr + OFF.LZ_TOKS, 96 * 4);
    const ntok = Math.min(96, u[G.LZ_TOKS]);
    const rawB = Math.max(1, u[G.LZ_RAW_B]);
    t0 = [f[G.LZ_RATIO], u[G.LZ_MATCHES], u[G.LZ_DICT_HITS], u[G.LZ_PARSER]];
    t1 = [u[G.LZ_OUT_B], rawB, f[G.LZ_AVG_LEN], u[G.LZ_CORPUS]];

    // Bucket token kinds onto the 16 ring prisms & extract top 5 backreference arcs
    let arcIdx = 0;
    for (let i = 0; i < 16; i++) uArrA[i] = 0;
    for (let i = 0; i < ntok; i++) {
      const k = toks[i * 4];
      const pos = toks[i * 4 + 1];
      const len = toks[i * 4 + 2];
      const dist = toks[i * 4 + 3];
      const slot = Math.min(15, Math.floor((pos / rawB) * 16));
      if (k > uArrA[slot]) uArrA[slot] = k;
      if (k >= 1 && arcIdx < 5 && len >= 3) {
        const backPos = k === 2 ? (pos + 64) % rawB : Math.max(0, pos - dist);
        let srcSlot = Math.min(15, Math.floor((backPos / rawB) * 16));
        if (srcSlot === slot) srcSlot = (slot + 5 + arcIdx * 2) % 16;
        uArrB[arcIdx * 2] = slot;
        uArrB[arcIdx * 2 + 1] = srcSlot;
        arcIdx++;
      }
    }
    while (arcIdx < 5) {
      uArrB[arcIdx * 2] = (arcIdx * 3 + 2) % 16;
      uArrB[arcIdx * 2 + 1] = (arcIdx * 3 + 9) % 16;
      arcIdx++;
    }
    for (let k = 0; k < 4; k++) {
      uArrB[10 + k] = Math.min(1.0, modesU[k * 8] / rawB);
    }
  } else if (mode === 1) {
    const symsU = new Uint32Array(memory.buffer, basePtr + OFF.ANS_SYM, 64);
    const symsF = new Float32Array(memory.buffer, basePtr + OFF.ANS_SYM, 64);
    const tans = new Uint32Array(memory.buffer, basePtr + OFF.ANS_TANS, 64 * 4);
    t0 = [f[G.ANS_HX], f[G.ANS_RANS], f[G.ANS_HUFF], f[G.ANS_ORD1]];
    t1 = [f[G.ANS_SKEW], f[G.ANS_MARKOV], f[G.ANS_OVERHEAD], u[G.ANS_MODEL]];
    for (let i = 0; i < 8; i++) {
      const active = symsU[i * 8 + 7];
      uArrA[i] = active ? symsF[i * 8 + 2] : 0.0;
    }
    for (let s = 0; s < 16; s++) {
      uArrB[s] = tans[s * 4 * 4 + 2]; // nb bits from sampled 64-state tANS table
    }
  } else if (mode === 2) {
    const mtf = new Uint32Array(memory.buffer, basePtr + OFF.BWT_MTF, 64);
    const stF = new Float32Array(memory.buffer, basePtr + OFF.BWT_STAGES, 16);
    const n = Math.max(1, Math.min(64, u[G.BWT_SRC_LEN]));
    const rawEnt = Math.max(0.25, stF[2]);
    t0 = [u[G.BWT_RUNS], f[G.BWT_ZERO_PCT], f[G.BWT_RAW_ENT], stF[15] || 2.0];
    t1 = [u[G.BWT_PIDX], u[G.BWT_RLE_SYMS], f[G.BWT_RLE_ENT], u[G.BWT_RT_OK]];
    for (let i = 0; i < 16; i++) {
      const idx = Math.min(n - 1, Math.floor((i / 16) * n));
      uArrA[i] = mtf[idx];
    }
    for (let s = 0; s < 4; s++) {
      uArrB[s] = Math.min(1.0, stF[s * 4 + 2] / rawEnt);
    }
  } else {
    const subF = new Float32Array(memory.buffer, basePtr + OFF.WAV_SUB, 16);
    let maxE = 1.0;
    for (let i = 0; i < 4; i++) maxE = Math.max(maxE, subF[i * 4]);
    t0 = [f[G.WAV_PSNR], f[G.WAV_SSIM], f[G.WAV_BPP], u[G.WAV_NZ] / 1536.0];
    t1 = [u[G.WAV_FILTER], u[G.WAV_LOSSLESS], u[G.WAV_MAX_ERR], u[G.WAV_SCENE]];
    for (let i = 0; i < 4; i++) {
      uArrA[i] = subF[i * 4] / maxE;
    }
  }
  return { t0, t1 };
}

function createWasmTex(glCtx) {
  const tex = glCtx.createTexture();
  glCtx.bindTexture(glCtx.TEXTURE_2D, tex);
  glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_MIN_FILTER, glCtx.LINEAR);
  glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_MAG_FILTER, glCtx.LINEAR);
  glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_WRAP_S, glCtx.CLAMP_TO_EDGE);
  glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_WRAP_T, glCtx.CLAMP_TO_EDGE);
  glCtx.texImage2D(glCtx.TEXTURE_2D, 0, glCtx.RGBA, IMG_W, IMG_H, 0, glCtx.RGBA, glCtx.UNSIGNED_BYTE, new Uint8Array(IMG_W * IMG_H * 4));
  return tex;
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
      optical.uFbL = optical.uniform("u_fbL");
      optical.uFbR = optical.uniform("u_fbR");
      texFbL = createWasmTex(gl);
      texFbR = createWasmTex(gl);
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
  for (let i = 0; i < 4; i++) {
    ctx2d.globalAlpha = 0.2 + i * 0.2;
    ctx2d.beginPath();
    ctx2d.ellipse(cx, cy, rad * (0.45 + i * 0.24), rad * (0.22 + i * 0.14), timeS * 0.14 * (i + 1), 0, Math.PI * 2);
    ctx2d.stroke();
  }
  ctx2d.globalAlpha = 1;
}

function renderFrame(dt) {
  const autoDrift = reducedMotion || sculptActive ? 0.0 : 0.045;
  const basis = cam.step(dt, simTime, autoDrift);
  const { t0, t1 } = packTelemetryUniforms();

  if (gl && optical) {
    uploadWasmTextures();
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
    gl.uniform1i(optical.uFbL, 0);
    gl.uniform1i(optical.uFbR, 1);
    optical.draw(stageBuf);
  } else {
    renderFallback2D(simTime);
  }
}

function refresh() {
  syncHud();
  renderFrame(0.016);
}

function wireControls() {
  for (let i = 0; i < 4; i++) {
    const btn = $("mode-" + i);
    if (!btn) continue;
    btn.addEventListener("click", () => selectStage(i, true));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); selectStage((i + 1) % 4, true); $("mode-" + ((i + 1) % 4))?.focus(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); selectStage((i + 3) % 4, true); $("mode-" + ((i + 3) % 4))?.focus(); }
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
      const m = stageIdx;
      wasm.init_studio(8700);
      wasm.set_mode(m);
      if (reducedMotion) wasm.set_run(0);
    }
    cam.transitionTo(STAGE_CAMERA[stageIdx]);
    audio.chime(0.95, 0);
    refresh();
  });

  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key >= "1" && e.key <= "4") selectStage(Number(e.key) - 1, true);
    else if (e.key === " ") {
      e.preventDefault();
      if (wasm && memory) { wasm.set_run(gU32()[G.RUN] ? 0 : 1); syncHud(); }
    } else if (e.key === "r" || e.key === "R") {
      if (wasm) {
        const m = stageIdx;
        wasm.init_studio(8700);
        wasm.set_mode(m);
        if (reducedMotion) wasm.set_run(0);
      }
      cam.transitionTo(STAGE_CAMERA[stageIdx]);
      refresh();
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
    wasm.step_studio(dt);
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
    const resp = await fetch("./web_codec_lab.wasm");
    if (!resp.ok) throw new Error("HTTP " + resp.status + " fetching web_codec_lab.wasm");
    const buf = await resp.arrayBuffer();
    wasmBytes = buf.byteLength;
    const mod = new WebAssembly.Module(buf);
    importCount = WebAssembly.Module.imports(mod).length;
    const { instance } = await WebAssembly.instantiate(buf, {});
    wasm = instance.exports;
    memory = wasm.memory;
    exportCount = Object.keys(wasm).length;
    wasm.init_studio(8700);
    basePtr = wasm.get_base_ptr();
    snapPtr = wasm.get_snap_ptr();
    lzPtr = wasm.get_lz_ptr();
    bwtPtr = wasm.get_bwt_ptr();

    const query = new URLSearchParams(location.search);
    const qRaw = query.has("mode") ? query.get("mode") : query.get("stage");
    const qMode = qRaw !== null ? Number(qRaw) : 0;
    reducedMotion = query.has("reduced")
      ? query.get("reduced") === "1"
      : matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
    if (reducedMotion) wasm.set_run(0);

    selectStage(Number.isInteger(qMode) && qMode >= 0 && qMode < MODES.length ? qMode : 0, false);
    wasm.step_once(0.04);
    refresh();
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
