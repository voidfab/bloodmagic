// SPDX-License-Identifier: MIT
// Studio #86 — Database Engine 3D Optical Instrument (WebGL2 GLSL ES 3.00 + Zero-Import Blood WASM)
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
  SQL_TOKS: 3400 * 4,
  SQL_AST: 3656 * 4,
  OPT_HIST: 3912 * 4,
  OPT_DP_COST: 3960 * 4,
  OPT_DP_CARD: 4024 * 4,
  OPT_DP_SPLIT: 4088 * 4,
  OPT_PLAN: 4152 * 4,
  MVCC_VER: 4300 * 4,
  MVCC_MAT: 4428 * 4,
  MVCC_TXN: 4444 * 4,
  MVCC_EV: 4476 * 4,
  VEC_DATA: 4600 * 4,
  VEC_SEL: 5624 * 4,
  VEC_MASK: 6648 * 4,
  VEC_CODECS: 7672 * 4,
  VEC_CHUNKS: 7704 * 4,
  SQL_SRC: 32768,
};

const MODES = ["sql_parse", "system_r_dp", "mvcc_ssi", "columnar_vec"];
const SQL_NAMES = ["STAR-JOIN", "RECURSIVE CTE", "WINDOW RANK", "INVALID COL"];
const ISO_NAMES = ["READ COMM", "SNAPSHOT SI", "SERIAL SSI"];
const SCHED_NAMES = ["WRITE SKEW", "PHANTOM", "LOST UPDATE", "RO SAFE"];
const CODEC_NAMES = ["RLE", "DICT", "DELTA-BP", "HYBRID"];

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12, SQL_SRC_LEN: 14,
  SQL_PRESET: 16, OPT_SEL: 17, OPT_SKEW: 18, OPT_RELS: 19,
  MVCC_ISO: 20, MVCC_SCHED: 21, VEC_THRESH: 22, VEC_CODEC: 23, VEC_DIST: 24,
  SQL_TOKENS: 32, SQL_NODES: 33, SQL_DEPTH: 34, SQL_ERRORS: 35, SQL_ERR_COL: 36, SQL_TABLES: 37, SQL_COLS: 38, SQL_JOINS: 39,
  OPT_NAIVE: 40, OPT_DP: 41, OPT_SPEEDUP: 42, OPT_STATES: 43, OPT_EST_ROWS: 44, OPT_HIST_SEL: 45, OPT_HJ_CNT: 46, OPT_NL_CNT: 47,
  MVCC_TXNS: 48, MVCC_COMM: 49, MVCC_ABORT: 50, MVCC_RW: 51, MVCC_DANG: 52, MVCC_VERS: 53, MVCC_ANOM: 54, MVCC_SIREAD: 55,
  VEC_ROWS: 56, VEC_SEL: 57, VEC_SEL_PCT: 58, VEC_RAW_B: 59, VEC_COMP_B: 60, VEC_RATIO: 61, VEC_AUX: 62, VEC_SUM: 63,
};

const STAGE_CAMERA = [
  { yaw: 0.54, pitch: 0.31, dist: 6.25, target: [0.0, 0.08, 0.0] },
  { yaw: 0.62, pitch: 0.35, dist: 7.05, target: [0.0, 0.02, 0.0] },
  { yaw: 0.44, pitch: 0.52, dist: 6.10, target: [0.0, -0.04, 0.0] },
  { yaw: 0.00, pitch: 0.33, dist: 6.40, target: [0.0, 0.02, 0.0] },
];

const STAGE_PRESETS = [
  OPTICAL_PRESETS.cryoPrism,
  OPTICAL_PRESETS.voidGold,
  OPTICAL_PRESETS.obsidianAmber,
  OPTICAL_PRESETS.biolumCyan,
];

const STAGE_HINTS = [
  "ORBIT · SCROLL ZOOM · SHIFT+DRAG QUERY / DEPTH · 1–4",
  "ORBIT · SCROLL ZOOM · SHIFT+DRAG SEL / SKEW · 1–4",
  "ORBIT · SCROLL ZOOM · SHIFT+DRAG SCHED / ISO · 1–4",
  "ORBIT · SCROLL ZOOM · SHIFT+DRAG THRESH / CODEC · 1–4",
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

float sd_cyl(vec3 p, float r, float h) {
  vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}

float sd_quad_arc(vec3 p, vec3 a, vec3 b, vec3 ctrl, float rad) {
  float d = 1e5;
  vec3 prev = a;
  for (int i = 1; i <= 4; i++) {
    float f = float(i) * 0.25;
    float it = 1.0 - f;
    vec3 cur = it * it * a + 2.0 * it * f * ctrl + f * f * b;
    d = min(d, sd_capsule(p, prev, cur, rad));
    prev = cur;
  }
  return d;
}

// ============================================================================
// STAGE 0: SQL AST — Frosted-glass AST prisms + luminous cyan/gold parse filaments
// ============================================================================

vec3 sql_clause_pos(int i, float t) {
  float ang = float(i) * 2.0943951 + 0.35 + t * 0.14;
  return vec3(cos(ang) * 1.10, 0.36 + 0.04 * sin(t * 1.7 + float(i) * 2.1), sin(ang) * 1.10);
}

vec3 sql_leaf_pos(int i, float t) {
  float ang = float(i) * 1.0471975 + 0.12 + t * 0.14;
  return vec3(cos(ang) * 1.62, -0.30 + 0.045 * sin(t * 2.0 + float(i) * 1.3), sin(ang) * 1.62);
}

vec4 map_sql_solid(vec3 p, float t) {
  float nTok = clamp(u_t0.x, 4.0, 64.0);
  float nErr = u_t0.w;
  float preset = u_t1.x;
  float d = p.y + 1.24;
  float mat = 1.0, em = 0.0, cmix = 0.0;

  // Sculpted mirror-dark obsidian circular plinth
  float plinth = sd_cyl(p - vec3(0.0, -1.16, 0.0), 2.16, 0.10) - 0.024;
  if (plinth < d) { d = plinth; mat = 4.0; em = 0.14; cmix = 0.04; }
  float plinthStep = sd_cyl(p - vec3(0.0, -1.04, 0.0), 1.40, 0.05) - 0.014;
  if (plinthStep < d) { d = plinthStep; mat = 4.0; em = 0.18; cmix = 0.06; }

  // Etched cyan & gold concentric parse rings inlaid on plinth
  float rOuter = sd_torus(p - vec3(0.0, -1.03, 0.0), vec2(1.98, 0.013));
  if (rOuter < d) { d = rOuter; mat = 3.0; em = 1.30; cmix = 0.04; }
  float rInner = sd_torus(p - vec3(0.0, -0.97, 0.0), vec2(1.33, 0.013));
  if (rInner < d) { d = rInner; mat = 3.0; em = 1.45; cmix = 0.90; }

  // Polar-folded 16 live SQL lexer token beacons on the outer plinth ring (O(1)!)
  float rXZ = length(p.xz);
  if (abs(rXZ - 1.98) < 0.28 && p.y > -1.18 && p.y < -0.58) {
    float rawA = atan(p.z, p.x) + t * 0.08;
    float sector = 0.3926991;
    float idxF = mod(floor(rawA / sector + 0.5), 16.0);
    int ti = int(idxF);
    float ta = floor(rawA / sector + 0.5) * sector - t * 0.08;
    float tokKind = arrB(ti);
    float bh = 0.07 + tokKind * 0.21 + 0.02 * sin(t * 3.0 + idxF);
    vec3 bp = p - vec3(cos(ta) * 1.98, -1.02 + bh * 0.5, sin(ta) * 1.98);
    bp.xz = rot2(-ta) * bp.xz;
    float bar = sd_round_box(bp, vec3(0.024, bh * 0.5, 0.042), 0.008);
    if (bar < d) {
      d = bar; mat = 3.0;
      bool isErrTok = (nErr > 0.5 && ti == 11);
      em = isErrTok ? 2.9 : (0.95 + tokKind * 1.15);
      cmix = isErrTok ? 0.99 : (tokKind > 0.55 ? 0.88 : 0.05);
    }
  }

  // Root Query Apex Core + Orbital Binding Ring
  vec3 rootPos = vec3(0.0, 1.16 + 0.04 * sin(t * 1.35), 0.0);
  vec3 rp = p - rootPos;
  rp.xz = rot2(t * 0.45) * rp.xz;
  float rootCore = sd_octahedron(rp, 0.165 + 0.015 * sin(t * 3.8));
  if (rootCore < d) { d = rootCore; mat = 3.0; em = 2.5; cmix = 0.88; }

  vec3 orp = p - rootPos;
  orp.xz = rot2(-t * 0.52) * orp.xz;
  orp.xy = rot2(0.42) * orp.xy;
  float rootHalo = sd_torus(orp, vec2(0.44, 0.014));
  if (rootHalo < d) { d = rootHalo; mat = 3.0; em = 1.65; cmix = 0.05; }

  // 3 Level-1 Clause Prism Cores + Luminous Parse Filaments from Root
  for (int i = 0; i < 3; i++) {
    vec3 cPos = sql_clause_pos(i, t);
    float nodeW = clamp(arrA(i), 0.25, 1.0);
    float cH = 0.20 + nodeW * 0.15;
    vec3 cp = p - cPos;
    cp.xz = rot2(-float(i) * 2.0943951 - t * 0.22) * cp.xz;

    float core = sd_capsule(cp, vec3(0.0, -cH * 0.65, 0.0), vec3(0.0, cH * 0.65, 0.0), 0.055);
    if (core < d) { d = core; mat = 3.0; em = 2.1; cmix = (i == 1) ? 0.90 : 0.06; }
    float collarT = sd_torus(cp - vec3(0.0, cH + 0.02, 0.0), vec2(0.22, 0.011));
    if (collarT < d) { d = collarT; mat = 3.0; em = 1.35; cmix = 0.88; }
    float collarB = sd_torus(cp + vec3(0.0, cH + 0.02, 0.0), vec2(0.22, 0.011));
    if (collarB < d) { d = collarB; mat = 3.0; em = 1.15; cmix = 0.08; }

    vec3 ctrl = mix(rootPos, cPos, 0.5) + vec3(0.0, 0.30, 0.0);
    float fil = sd_quad_arc(p, rootPos + vec3(0.0, -0.18, 0.0), cPos + vec3(0.0, cH + 0.03, 0.0), ctrl, 0.015);
    if (fil < d) { d = fil; mat = 3.0; em = 1.75; cmix = (i == 1) ? 0.88 : 0.06; }

    float st = fract(t * (0.42 + nTok * 0.004) + float(i) * 0.33);
    float ist = 1.0 - st;
    vec3 spk = ist * ist * (cPos + vec3(0.0, cH, 0.0)) + 2.0 * ist * st * ctrl + st * st * rootPos;
    float spkD = sd_sphere(p - spk, 0.052);
    if (spkD < d) { d = spkD; mat = 3.0; em = 2.8; cmix = 0.92; }
  }

  // 6 Level-2 Leaf / Column-Ref Prism Cores + Filaments
  for (int i = 0; i < 6; i++) {
    vec3 lPos = sql_leaf_pos(i, t);
    int parentIdx = i / 2;
    vec3 pPos = sql_clause_pos(parentIdx, t);
    bool isErr = (nErr > 0.5 && i == 4);
    float leafW = clamp(arrA(4 + i), 0.2, 1.0);
    float lH = 0.15 + leafW * 0.11;
    vec3 lp = p - lPos;
    lp.xz = rot2(t * 0.5 + float(i)) * lp.xz;

    float lCore = sd_octahedron(lp, 0.09 + 0.024 * leafW + (isErr ? 0.022 * sin(t * 7.0) : 0.0));
    if (lCore < d) { d = lCore; mat = 3.0; em = isErr ? 3.2 : 1.75; cmix = isErr ? 0.99 : (mod(float(i), 2.0) < 0.5 ? 0.06 : 0.86); }

    vec3 ctrl = mix(pPos, lPos, 0.5) + vec3(0.0, 0.15, 0.0);
    float fil = sd_quad_arc(p, pPos + vec3(0.0, -0.22, 0.0), lPos + vec3(0.0, lH + 0.02, 0.0), ctrl, isErr ? 0.020 : 0.011);
    if (fil < d) { d = fil; mat = 3.0; em = isErr ? 2.5 : 1.25; cmix = isErr ? 0.99 : 0.10; }

    float tether = sd_capsule(p, lPos + vec3(0.0, -lH - 0.04, 0.0), vec3(lPos.x, -1.03, lPos.z), 0.008);
    if (tether < d) { d = tether; mat = 3.0; em = 0.65 + 0.2 * preset; cmix = isErr ? 0.96 : 0.08; }
  }

  return vec4(d, mat, em, cmix);
}

vec4 map_sql_glass(vec3 p, float t) {
  float nErr = u_t0.w;
  float d = 1e5;
  float em = 0.0, cmix = 0.12;

  vec3 rootPos = vec3(0.0, 1.16 + 0.04 * sin(t * 1.35), 0.0);
  vec3 rp = p - rootPos;
  rp.xz = rot2(-t * 0.25) * rp.xz;
  float rootG = sd_hex_prism(rp, vec2(0.30, 0.28)) - 0.024;
  if (rootG < d) { d = rootG; em = 0.52; cmix = 0.88; }

  for (int i = 0; i < 3; i++) {
    vec3 cPos = sql_clause_pos(i, t);
    float nodeW = clamp(arrA(i), 0.25, 1.0);
    float cH = 0.22 + nodeW * 0.15;
    vec3 cp = p - cPos;
    cp.xz = rot2(-float(i) * 2.0943951 - t * 0.22) * cp.xz;
    float shell = sd_hex_prism(cp, vec2(0.24, cH)) - 0.020;
    if (shell < d) { d = shell; em = 0.42; cmix = (i == 1) ? 0.88 : 0.08; }
  }

  for (int i = 0; i < 6; i++) {
    vec3 lPos = sql_leaf_pos(i, t);
    bool isErr = (nErr > 0.5 && i == 4);
    float leafW = clamp(arrA(4 + i), 0.2, 1.0);
    float lH = 0.16 + leafW * 0.11;
    vec3 lp = p - lPos;
    lp.xz = rot2(t * 0.22 + float(i) * 0.7) * lp.xz;
    float shell = sd_round_box(lp, vec3(0.18, lH, 0.18), 0.028);
    if (shell < d) { d = shell; em = isErr ? 0.85 : 0.36; cmix = isErr ? 0.99 : 0.10; }
  }

  return vec4(d, 2.0, em, cmix);
}

// ============================================================================
// STAGE 1: DP PLANNER — 3D System-R Bitmask Hasse Hypercube + Obsidian Cost Valley
// ============================================================================

vec3 hasse_node(int lvl, int idx, float spin) {
  vec3 v = vec3(0.0);
  if (lvl == 0) {
    float a = float(idx) * 1.5707963 + 0.3926991;
    v = vec3(cos(a) * 1.32, -0.14, sin(a) * 1.32);
  } else if (lvl == 1) {
    float a = float(idx) * 1.0471975 + 0.18;
    v = vec3(cos(a) * 1.10, 0.38, sin(a) * 1.10);
  } else if (lvl == 2) {
    float a = float(idx) * 1.5707963 + 0.7853981;
    v = vec3(cos(a) * 0.74, 0.90, sin(a) * 0.74);
  } else {
    v = vec3(0.0, 1.40, 0.0);
  }
  v.xz = rot2(spin) * v.xz;
  return v;
}

vec4 map_dp_solid(vec3 p, float t) {
  float sel = clamp(u_t0.x, 0.02, 1.0);
  float skew = clamp(u_t0.y, 0.0, 2.0);
  float speedup = clamp(u_t0.z, 1.0, 30.0);
  // Guarantee an unbroken connected molten-gold optimal plan chain: opt0 -> opt1 -> opt2 -> apex!
  float optIdx0 = floor(u_t1.x + 0.5);
  float optIdx1 = optIdx0;
  float optIdx2 = mod(optIdx1, 4.0);
  float d = p.y + 1.26;
  float mat = 1.0, em = 0.0, cmix = 0.0;

  // Continuous sculpted volcanic obsidian Cost Valley (no shelf clipping!)
  vec2 vxz = clamp(p.xz / vec2(2.38, 1.72), -1.0, 1.0);
  float hBucket = sampleArrB(vxz.x * 0.5 + 0.5);
  float valleyWall = pow(abs(vxz.y), 1.65) * (0.44 + 0.24 * skew) + hBucket * 0.30;
  float canyon = -0.18 * exp(-3.5 * vxz.y * vxz.y);
  float wave = 0.018 * sin(p.x * 3.1 - t * 1.1) * cos(p.z * 2.8 + t * 0.8);
  float surfY = -0.96 + valleyWall + canyon + wave;
  float slab = max(sd_round_box(p - vec3(0.0, -0.78, 0.0), vec3(2.38, 0.86, 1.72), 0.09), p.y - surfY);
  if (slab < d) { d = slab; mat = 4.0; em = 0.26; cmix = 0.06; }

  // Selectivity cut-plane luminous beam gliding across the obsidian valley
  float cutX = mix(-2.12, 2.12, sel);
  float cutLine = sd_capsule(p, vec3(cutX, -0.72, -1.56), vec3(cutX, -0.72, 1.56), 0.015);
  if (cutLine < d) { d = cutLine; mat = 3.0; em = 1.65; cmix = 0.86; }

  float spin = t * 0.14;
  vec3 apex = hasse_node(3, 0, spin);

  // Apex Full-Join Molten-Gold Crown Core + Gyro Rings
  float apexCore = sd_octahedron(p - apex, 0.165 + 0.02 * sin(t * 4.0));
  if (apexCore < d) { d = apexCore; mat = 3.0; em = 2.9; cmix = 0.02; }
  vec3 ap = p - apex;
  ap.xz = rot2(-t * 0.9) * ap.xz;
  ap.xy = rot2(0.45) * ap.xy;
  float apexRing = sd_torus(ap, vec2(0.36, 0.015));
  if (apexRing < d) { d = apexRing; mat = 3.0; em = 2.2; cmix = 0.04; }

  // Level 0 (4 base relation nodes) & edges up to Level 1
  for (int i = 0; i < 4; i++) {
    vec3 n0 = hasse_node(0, i, spin);
    bool isOpt = abs(float(i) - optIdx0) < 0.25;
    float cNorm = clamp(arrA(i), 0.1, 1.0);
    float core = sd_sphere(p - n0, isOpt ? 0.115 : 0.065);
    if (core < d) { d = core; mat = 3.0; em = isOpt ? 2.75 : 0.90; cmix = isOpt ? 0.02 : 0.86; }
    if (isOpt) {
      float ring = sd_torus(p - n0, vec2(0.24, 0.013));
      if (ring < d) { d = ring; mat = 3.0; em = 2.05; cmix = 0.04; }
    }

    for (int k = 0; k < 2; k++) {
      int j = int(mod(float(i + k), 6.0));
      vec3 n1 = hasse_node(1, j, spin);
      bool edgeOpt = isOpt && (abs(float(j) - optIdx1) < 0.25);
      float ed = sd_capsule(p, n0, n1, edgeOpt ? 0.028 : 0.009);
      if (ed < d) { d = ed; mat = 3.0; em = edgeOpt ? 2.85 : (0.50 + 0.25 * cNorm); cmix = edgeOpt ? 0.02 : 0.88; }
    }
  }

  // Level 1 (6 pairwise bitmask nodes) & edges up to Level 2
  for (int i = 0; i < 6; i++) {
    vec3 n1 = hasse_node(1, i, spin);
    bool isOpt = abs(float(i) - optIdx1) < 0.25;
    float core = sd_sphere(p - n1, isOpt ? 0.12 : 0.060);
    if (core < d) { d = core; mat = 3.0; em = isOpt ? 2.85 : 0.82; cmix = isOpt ? 0.02 : 0.88; }
    if (isOpt) {
      float ring = sd_torus(p - n1, vec2(0.25, 0.014));
      if (ring < d) { d = ring; mat = 3.0; em = 2.15; cmix = 0.04; }
    }

    int j0 = int(mod(float(i), 4.0));
    int j1 = int(mod(float(i + 1), 4.0));
    vec3 m0 = hasse_node(2, j0, spin);
    vec3 m1 = hasse_node(2, j1, spin);
    bool e0Opt = isOpt && (abs(float(j0) - optIdx2) < 0.25);
    bool e1Opt = isOpt && (abs(float(j1) - optIdx2) < 0.25);
    float d0 = sd_capsule(p, n1, m0, e0Opt ? 0.030 : 0.009);
    if (d0 < d) { d = d0; mat = 3.0; em = e0Opt ? 2.95 : 0.48; cmix = e0Opt ? 0.01 : 0.88; }
    float d1 = sd_capsule(p, n1, m1, e1Opt ? 0.030 : 0.009);
    if (d1 < d) { d = d1; mat = 3.0; em = e1Opt ? 2.95 : 0.48; cmix = e1Opt ? 0.01 : 0.88; }
  }

  // Level 2 (4 three-way join nodes) & edges up to Apex
  for (int i = 0; i < 4; i++) {
    vec3 n2 = hasse_node(2, i, spin);
    bool isOpt = abs(float(i) - optIdx2) < 0.25;
    float core = sd_sphere(p - n2, isOpt ? 0.125 : 0.064);
    if (core < d) { d = core; mat = 3.0; em = isOpt ? 3.0 : 0.88; cmix = isOpt ? 0.01 : 0.86; }
    if (isOpt) {
      float ring = sd_torus(p - n2, vec2(0.26, 0.014));
      if (ring < d) { d = ring; mat = 3.0; em = 2.25; cmix = 0.04; }
    }
    float ed = sd_capsule(p, n2, apex, isOpt ? 0.032 : 0.010);
    if (ed < d) { d = ed; mat = 3.0; em = isOpt ? 3.1 : 0.55; cmix = isOpt ? 0.01 : 0.88; }
  }

  // Molten-gold energy pulse racing up the unbroken winning System-R optimal plan path!
  vec3 pA = hasse_node(0, int(optIdx0), spin);
  vec3 pB = hasse_node(1, int(optIdx1), spin);
  vec3 pC = hasse_node(2, int(optIdx2), spin);
  float ph = fract(t * (0.45 + min(0.55, speedup * 0.04))) * 3.0;
  vec3 pulsePos = (ph < 1.0) ? mix(pA, pB, ph) : ((ph < 2.0) ? mix(pB, pC, ph - 1.0) : mix(pC, apex, ph - 2.0));
  float pulseOrb = sd_sphere(p - pulsePos, 0.090);
  if (pulseOrb < d) { d = pulseOrb; mat = 3.0; em = 3.5; cmix = 0.01; }

  return vec4(d, mat, em, cmix);
}

vec4 map_dp_glass(vec3 p, float t) {
  float optIdx0 = floor(u_t1.x + 0.5);
  float optIdx1 = optIdx0;
  float optIdx2 = mod(optIdx1, 4.0);
  float spin = t * 0.14;
  float d = 1e5;
  float em = 0.0, cmix = 0.82;

  vec3 apex = hasse_node(3, 0, spin);
  vec3 ap = p - apex;
  ap.xz = rot2(-spin * 2.0) * ap.xz;
  float ag = sd_octahedron(ap, 0.32);
  if (ag < d) { d = ag; em = 0.68; cmix = 0.04; }

  for (int i = 0; i < 4; i++) {
    vec3 n0 = hasse_node(0, i, spin);
    bool isOpt = abs(float(i) - optIdx0) < 0.25;
    vec3 lp = p - n0;
    lp.xz = rot2(-spin) * lp.xz;
    float g = sd_round_box(lp, vec3(0.17, 0.14, 0.17), 0.025);
    if (g < d) { d = g; em = isOpt ? 0.65 : 0.26; cmix = isOpt ? 0.05 : 0.86; }
  }
  for (int i = 0; i < 6; i++) {
    vec3 n1 = hasse_node(1, i, spin);
    bool isOpt = abs(float(i) - optIdx1) < 0.25;
    vec3 lp = p - n1;
    lp.xz = rot2(spin * 1.4) * lp.xz;
    float g = sd_octahedron(lp, isOpt ? 0.23 : 0.16);
    if (g < d) { d = g; em = isOpt ? 0.72 : 0.24; cmix = isOpt ? 0.04 : 0.88; }
  }
  for (int i = 0; i < 4; i++) {
    vec3 n2 = hasse_node(2, i, spin);
    bool isOpt = abs(float(i) - optIdx2) < 0.25;
    vec3 lp = p - n2;
    lp.xz = rot2(-spin * 1.6) * lp.xz;
    float g = sd_hex_prism(lp, vec2(isOpt ? 0.19 : 0.14, 0.14)) - 0.018;
    if (g < d) { d = g; em = isOpt ? 0.75 : 0.26; cmix = isOpt ? 0.04 : 0.86; }
  }
  return vec4(d, 2.0, em, cmix);
}

// ============================================================================
// STAGE 2: MVCC / SSI — Parallel Glass Timelines + Versioned Pearls + SSI Laser
// ============================================================================

vec3 mvcc_rail_origin(int i) {
  float z = (float(i) - 1.5) * 0.94;
  float y = -0.22 + float(i) * 0.15;
  return vec3(0.0, y, z);
}

vec4 map_mvcc_solid(vec3 p, float t) {
  float nAbort = u_t0.y;
  float nDang = u_t0.z;
  float nAnom = u_t0.w;
  float nRw = u_t1.x;
  float iso = u_t1.y;
  float d = p.y + 1.24;
  float mat = 1.0, em = 0.0, cmix = 0.0;

  // Sculpted obsidian ledger plinth & epoch bars framed neatly beneath the 4 timelines
  float ledger = sd_round_box(p - vec3(0.0, -1.18, 0.0), vec3(2.34, 0.07, 1.66), 0.04);
  if (ledger < d) { d = ledger; mat = 4.0; em = 0.14; cmix = 0.06; }
  for (int e = 0; e < 3; e++) {
    float ex = -1.42 + float(e) * 1.42;
    float strip = sd_capsule(p, vec3(ex, -1.10, -1.56), vec3(ex, -1.10, 1.56), 0.009);
    if (strip < d) { d = strip; mat = 3.0; em = 0.88; cmix = 0.92; }
  }

  // 4 Parallel Transaction Timeline Core Fibers
  for (int i = 0; i < 4; i++) {
    vec3 o = mvcc_rail_origin(i);
    bool aborted = arrB(i) > 0.5;
    float pulse = 0.5 + 0.5 * sin(t * 2.6 + float(i) * 1.4);
    float core = sd_capsule(p, o + vec3(-2.08, 0.0, 0.0), o + vec3(2.08, 0.0, 0.0), 0.022 + 0.005 * pulse);
    if (core < d) {
      d = core; mat = 3.0;
      em = aborted ? 2.35 : 1.35;
      cmix = aborted ? 0.02 : (i == 0 ? 0.48 : 0.90);
    }
    vec3 epL = p - (o + vec3(-2.08, 0.0, 0.0));
    float capL = sd_torus(epL.yxz, vec2(0.14, 0.011));
    if (capL < d) { d = capL; mat = 3.0; em = 1.25; cmix = 0.90; }
    vec3 epR = p - (o + vec3(2.08, 0.0, 0.0));
    float capR = sd_torus(epR.yxz, vec2(0.14, 0.013));
    if (capR < d) { d = capR; mat = 3.0; em = aborted ? 2.4 : 1.55; cmix = aborted ? 0.02 : 0.48; }
  }

  // 8 Versioned Crystal Pearl Cores anchored along their transaction rails (from MVCC_VER)
  for (int i = 0; i < 8; i++) {
    int txnId = int(clamp(floor(arrB(4 + i) + 0.5), 0.0, 3.0));
    float tsNorm = clamp(arrB(12 + (i / 2)), 0.08, 0.92);
    float px = mix(-1.68, 1.68, fract(tsNorm + float(i) * 0.13));
    vec3 o = mvcc_rail_origin(txnId);
    vec3 pearlPos = o + vec3(px, 0.21 + 0.03 * sin(t * 2.4 + float(i) * 1.7), 0.0);
    bool vAborted = (arrB(txnId) > 0.5) && (i >= 4);

    float core = sd_sphere(p - pearlPos, 0.095 + 0.014 * sin(t * 4.2 + float(i)));
    if (core < d) {
      d = core; mat = 3.0;
      em = vAborted ? 2.85 : 2.10;
      cmix = vAborted ? 0.01 : (mod(float(i), 2.0) < 0.5 ? 0.48 : 0.92);
    }
    float stem = sd_capsule(p, o + vec3(px, 0.0, 0.0), pearlPos, 0.010);
    if (stem < d) { d = stem; mat = 3.0; em = 1.15; cmix = vAborted ? 0.04 : 0.85; }
  }

  // Surgical Crimson-Amber SSI Conflict Laser & Write-Skew Blocking Shield (elevated centerpiece!)
  bool hasConflict = (nRw > 0.5) || (nDang > 0.5) || (nAbort > 0.5) || (nAnom > 0.5);
  if (hasConflict) {
    int rA = int(clamp(floor(arrA(0) + 0.5), 0.0, 3.0));
    int cA = int(clamp(floor(arrA(1) + 0.5), 0.0, 3.0));
    int rB = int(clamp(floor(arrA(2) + 0.5), 0.0, 3.0));
    int cB = int(clamp(floor(arrA(3) + 0.5), 0.0, 3.0));
    if (rA == cA) { rA = 0; cA = 2; }
    if (rB == cB) { rB = 1; cB = 3; }

    vec3 a0 = mvcc_rail_origin(rA) + vec3(-1.18, 0.34, 0.0);
    vec3 b0 = mvcc_rail_origin(cA) + vec3(1.18, 0.34, 0.0);
    vec3 a1 = mvcc_rail_origin(rB) + vec3(-0.78, 0.28, 0.0);
    vec3 b1 = mvcc_rail_origin(cB) + vec3(0.96, 0.28, 0.0);

    // Primary razor-sharp surgical crimson-amber SSI laser beam slicing diagonally across timelines
    float laserPulse = 0.028 + 0.008 * sin(t * 9.0);
    float beam1 = sd_capsule(p, a0, b0, laserPulse);
    if (beam1 < d) { d = beam1; mat = 3.0; em = 3.9; cmix = 0.005; }
    // Vertical anchor beams dropping from laser endpoints down to the conflicting transaction rails
    float dropA = sd_capsule(p, mvcc_rail_origin(rA) + vec3(-1.18, 0.0, 0.0), a0, 0.015);
    float dropB = sd_capsule(p, mvcc_rail_origin(cA) + vec3(1.18, 0.0, 0.0), b0, 0.015);
    float drops = min(dropA, dropB);
    if (drops < d) { d = drops; mat = 3.0; em = 2.6; cmix = 0.02; }

    // Secondary rw-antidependency counter-arc forming the dangerous Write-Skew cycle
    vec3 ctrl = mix(a1, b1, 0.5) + vec3(0.0, 0.78, 0.0);
    float beam2 = sd_quad_arc(p, a1, b1, ctrl, 0.018);
    if (beam2 < d) { d = beam2; mat = 3.0; em = (nDang > 0.5 || iso > 1.5) ? 3.2 : 2.2; cmix = 0.04; }

    // Surgical SSI Blocking Shield Rings locking onto the laser midpoint!
    vec3 mid = mix(a0, b0, 0.5) + vec3(0.0, 0.16, 0.0);
    vec3 mp = p - mid;
    mp.xz = rot2(t * 1.4) * mp.xz;
    mp.xy = rot2(0.55) * mp.xy;
    float shieldR = sd_torus(mp, vec2(0.46, 0.024));
    if (shieldR < d) { d = shieldR; mat = 3.0; em = (iso > 1.5) ? 3.5 : 2.3; cmix = (iso > 1.5) ? 0.01 : 0.12; }

    vec3 mp2 = p - mid;
    mp2.yz = rot2(-t * 1.8) * mp2.yz;
    float shieldR2 = sd_torus(mp2, vec2(0.28, 0.015));
    if (shieldR2 < d) { d = shieldR2; mat = 3.0; em = 3.0; cmix = 0.06; }

    float spark = sd_octahedron(mp, 0.125 + 0.018 * sin(t * 8.0));
    if (spark < d) { d = spark; mat = 3.0; em = 3.8; cmix = 0.01; }
  } else {
    vec3 hp = p - vec3(0.0, 0.04, 0.0);
    hp.xz = rot2(t * 0.35) * hp.xz;
    float safeRing = sd_torus(hp, vec2(1.85, 0.018));
    if (safeRing < d) { d = safeRing; mat = 3.0; em = 2.0; cmix = 0.48; }
  }

  return vec4(d, mat, em, cmix);
}

vec4 map_mvcc_glass(vec3 p, float t) {
  float d = 1e5;
  float em = 0.0, cmix = 0.88;

  for (int i = 0; i < 4; i++) {
    vec3 o = mvcc_rail_origin(i);
    bool aborted = arrB(i) > 0.5;
    float rail = sd_round_box(p - o, vec3(2.12, 0.086, 0.135), 0.032);
    if (rail < d) { d = rail; em = aborted ? 0.58 : 0.36; cmix = aborted ? 0.05 : 0.88; }
  }

  for (int i = 0; i < 8; i++) {
    int txnId = int(clamp(floor(arrB(4 + i) + 0.5), 0.0, 3.0));
    float tsNorm = clamp(arrB(12 + (i / 2)), 0.08, 0.92);
    float px = mix(-1.68, 1.68, fract(tsNorm + float(i) * 0.13));
    vec3 o = mvcc_rail_origin(txnId);
    vec3 pearlPos = o + vec3(px, 0.21 + 0.03 * sin(t * 2.4 + float(i) * 1.7), 0.0);
    float shell = sd_sphere(p - pearlPos, 0.175);
    if (shell < d) { d = shell; em = 0.46; cmix = (arrB(txnId) > 0.5 && i >= 4) ? 0.04 : 0.52; }
  }

  return vec4(d, 2.0, em, cmix);
}

// ============================================================================
// STAGE 3: VECTORIZED — Polar-Folded Glass Columnar SIMD Shafts + Golden Crystal
// ============================================================================

vec4 map_vec_solid(vec3 p, float t) {
  float selPct = clamp(u_t0.x, 0.0, 1.0);
  float ratio = clamp(u_t0.y, 1.0, 16.0);
  float thresh = clamp(u_t0.z, 0.0, 1.0);
  float codec = floor(u_t0.w + 0.5);
  float d = p.y + 1.24;
  float mat = 1.0, em = 0.0, cmix = 0.0;

  // Obsidian Circular Compression Anvil Plinth
  float anvil = sd_cyl(p - vec3(0.0, -1.16, 0.0), 2.26, 0.10) - 0.025;
  if (anvil < d) { d = anvil; mat = 4.0; em = 0.16; cmix = 0.06; }
  float well = sd_torus(p - vec3(0.0, -1.04, 0.0), vec2(0.86, 0.018));
  if (well < d) { d = well; mat = 3.0; em = 1.95; cmix = 0.94; }
  float outerTrack = sd_torus(p - vec3(0.0, -1.04, 0.0), vec2(1.80, 0.013));
  if (outerTrack < d) { d = outerTrack; mat = 3.0; em = 1.20; cmix = 0.06; }

  // Horizontal SIMD Selection Threshold Laser Ring cutting across all 16 columnar shafts
  float cutY = mix(-0.76, 0.86, thresh);
  float cutRing = sd_torus(p - vec3(0.0, cutY, 0.0), vec2(1.80, 0.015));
  if (cutRing < d) { d = cutRing; mat = 3.0; em = 1.85; cmix = 0.44; }

  // Polar-folded 16 Vertical Columnar SIMD Light-Wave Cores (O(1) fast!)
  float rXZ = length(p.xz);
  // Measure angle relative to -Z (back center = 0, front +Z = +-pi) so 280-deg cathedral opens toward camera!
  float relA = atan(p.x, -p.z);
  float arcHalf = 2.24;
  float stepA = (arcHalf * 2.0) / 15.0;
  float slotF = clamp(floor((relA + arcHalf) / stepA + 0.5), 0.0, 15.0);
  int slotI = int(slotF);
  float slotA = -arcHalf + slotF * stepA;
  vec3 shaftBase = vec3(sin(slotA) * 1.80, 0.0, -cos(slotA) * 1.80);
  float density = clamp(arrA(slotI), 0.12, 1.0);
  float colH = 0.48 + density * 0.68;

  if (abs(rXZ - 1.80) < 0.42 && abs(relA) < arcHalf + 0.28) {
    float wave = 0.5 + 0.5 * sin(t * 3.8 - slotF * 0.55 + p.y * 5.2);
    vec3 sp = p - shaftBase;
    float core = sd_capsule(sp, vec3(0.0, -0.80, 0.0), vec3(0.0, -0.80 + colH * 1.48, 0.0), 0.048 + 0.018 * wave * density);
    if (core < d) {
      d = core; mat = 3.0;
      em = 1.25 + density * 1.80 + wave * 0.65;
      cmix = (p.y > cutY) ? 0.04 : 0.44;
    }
    float capRing = sd_torus(sp - vec3(0.0, -0.80 + colH * 1.48 + 0.04, 0.0), vec2(0.145, 0.010));
    if (capRing < d) { d = capRing; mat = 3.0; em = 1.35; cmix = 0.06; }
  }

  // Polar-folded 6 Converging Golden Compression Filaments into the Central Crystal (O(1) fast!)
  if (rXZ < 2.05 && p.y > -0.15 && p.y < 1.38 && abs(relA) < arcHalf + 0.25) {
    float fStep = (arcHalf * 2.0) / 5.0;
    float fIdx = clamp(floor((relA + arcHalf) / fStep + 0.5), 0.0, 5.0);
    float fA = -arcHalf + fIdx * fStep;
    int fSlot = int(clamp(floor(fIdx * 3.0 + 0.5), 0.0, 15.0));
    float fDens = clamp(arrA(fSlot), 0.12, 1.0);
    float fTopY = -0.80 + (0.48 + fDens * 0.68) * 1.48;
    vec3 a = vec3(sin(fA) * 1.80, fTopY, -cos(fA) * 1.80);
    vec3 b = vec3(0.0, 0.22, 0.0);
    vec3 ctrl = mix(a, b, 0.5) + vec3(0.0, 0.46, 0.0);
    float arc = sd_quad_arc(p, a, b, ctrl, 0.013);
    if (arc < d) { d = arc; mat = 3.0; em = 1.60; cmix = 0.92; }

    float st = fract(t * (0.52 + selPct * 0.35) + fIdx * 0.17);
    float ist = 1.0 - st;
    vec3 spk = ist * ist * a + 2.0 * ist * st * ctrl + st * st * b;
    float spkD = sd_sphere(p - spk, 0.048);
    if (spkD < d) { d = spkD; mat = 3.0; em = 2.85; cmix = 0.96; }
  }

  // Central Dense Golden RLE / Dictionary / DeltaBitPack Compression Crystal Core
  vec3 cPos = vec3(0.0, 0.18 + 0.04 * sin(t * 1.6), 0.0);
  vec3 cp = p - cPos;
  cp.xz = rot2(t * 0.42) * cp.xz;
  float compScale = mix(0.48, 0.34, clamp((ratio - 1.0) / 14.0, 0.0, 1.0));

  float coreGem = sd_octahedron(cp * vec3(1.0, 0.72, 1.0), compScale * 0.78);
  if (coreGem < d) { d = coreGem; mat = 3.0; em = 2.45; cmix = 0.98; }

  for (int k = 0; k < 3; k++) {
    float ky = (float(k) - 1.0) * (codec < 0.5 ? 0.24 : 0.18);
    vec3 kp = p - (cPos + vec3(0.0, ky, 0.0));
    kp.xz = rot2(t * (0.75 + 0.25 * float(k)) * (k == 1 ? -1.0 : 1.0)) * kp.xz;
    if (codec > 0.5 && codec < 1.5) kp.xy = rot2(0.55 * float(k)) * kp.xy;
    float rRad = 0.58 - abs(float(k) - 1.0) * 0.12;
    float ring = sd_torus(kp, vec2(rRad, 0.018));
    if (ring < d) { d = ring; mat = 3.0; em = 2.35; cmix = 0.96; }
  }

  // 4 Codec Benchmark Golden Micro-Crystals orbiting the focal well
  for (int c = 0; c < 4; c++) {
    float ca = float(c) * 1.5707963 + t * 0.36;
    float cRatio = clamp(arrB(c), 0.15, 1.0);
    bool isActive = abs(float(c) - codec) < 0.25;
    vec3 mp = p - vec3(cos(ca) * 0.86, -0.58 + 0.16 * cRatio + 0.03 * sin(t * 2.5 + float(c)), sin(ca) * 0.86);
    mp.xz = rot2(-ca) * mp.xz;
    float gem = sd_octahedron(mp, isActive ? 0.145 : 0.092);
    if (gem < d) { d = gem; mat = 3.0; em = isActive ? 3.0 : 1.55; cmix = isActive ? 0.98 : 0.10; }
  }

  return vec4(d, mat, em, cmix);
}

vec4 map_vec_glass(vec3 p, float t) {
  float ratio = clamp(u_t0.y, 1.0, 16.0);
  float d = 1e5;
  float em = 0.0, cmix = 0.10;

  // Polar-folded 16 Hovering Vertical Frosted-Glass Columnar SIMD Shafts (O(1) fast!)
  float rXZ = length(p.xz);
  float relA = atan(p.x, -p.z);
  float arcHalf = 2.24;
  float stepA = (arcHalf * 2.0) / 15.0;
  float slotF = clamp(floor((relA + arcHalf) / stepA + 0.5), 0.0, 15.0);
  int slotI = int(slotF);
  float slotA = -arcHalf + slotF * stepA;
  float density = clamp(arrA(slotI), 0.12, 1.0);
  float colH = 0.56 + density * 0.58;
  vec3 sp = p - vec3(sin(slotA) * 1.80, -0.80 + colH * 0.78, -cos(slotA) * 1.80);
  sp.xz = rot2(slotA) * sp.xz;
  float shaft = sd_hex_prism(sp, vec2(0.14, colH * 0.78)) - 0.016;
  shaft = max(shaft, abs(rXZ - 1.80) - 0.24) * 0.76;
  if (shaft < d) { d = shaft; em = 0.36 + 0.28 * density; cmix = 0.06; }

  // Central Faceted Golden Crystal Housing
  vec3 cPos = vec3(0.0, 0.18 + 0.04 * sin(t * 1.6), 0.0);
  vec3 cp = p - cPos;
  cp.xz = rot2(-t * 0.28) * cp.xz;
  float compScale = mix(0.70, 0.52, clamp((ratio - 1.0) / 14.0, 0.0, 1.0));
  float outerGem = sd_octahedron(cp * vec3(1.0, 0.72, 1.0), compScale);
  if (outerGem < d) { d = outerGem; em = 0.78; cmix = 0.96; }

  return vec4(d, 2.0, em, cmix);
}

// ============================================================================
// DISPATCH & SHADING
// ============================================================================

vec4 map_solid(vec3 p, float t, int st) {
  if (st == 0) return map_sql_solid(p, t);
  if (st == 1) return map_dp_solid(p, t);
  if (st == 2) return map_mvcc_solid(p, t);
  return map_vec_solid(p, t);
}

vec4 map_glass(vec3 p, float t, int st) {
  if (st == 0) return map_sql_glass(p, t);
  if (st == 1) return map_dp_glass(p, t);
  if (st == 2) return map_mvcc_glass(p, t);
  return map_vec_glass(p, t);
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
  if (st == 0) {
    // Stage 0: Electric cyan (0.0) -> molten gold (0.88) -> surgical crimson error (0.99)
    vec3 gold = vec3(1.0, 0.76, 0.24);
    vec3 crimson = vec3(1.0, 0.22, 0.16);
    if (cmix > 0.94) return mix(gold, crimson, (cmix - 0.94) / 0.06);
    return mix(c1, gold, clamp(cmix / 0.92, 0.0, 1.0));
  }
  if (st == 1) {
    // Stage 1: Molten gold optimal plan (0.0) -> celestial indigo-cyan lattice (1.0)
    vec3 molten = vec3(1.0, 0.66, 0.14);
    return mix(molten, c2, clamp(cmix, 0.0, 1.0));
  }
  if (st == 2) {
    // Stage 2: Surgical crimson-amber SSI laser (0.0) -> emerald commit (0.48) -> ice cyan timeline (0.95)
    vec3 laser = vec3(1.0, 0.12, 0.06);
    if (cmix < 0.48) return mix(laser, ok, cmix / 0.48);
    return mix(ok, c2, (cmix - 0.48) / 0.52);
  }
  // Stage 3: Biolum cyan-emerald SIMD shafts (0.0..0.45) -> dense golden RLE/Dict crystals (0.95)
  vec3 gold = vec3(1.0, 0.64, 0.09);
  if (cmix < 0.5) return mix(c1, ok, cmix * 2.0);
  return mix(ok, gold, (cmix - 0.5) * 2.0);
}

vec3 backdrop_color(vec3 rd, int st) {
  float hor = exp(-abs(rd.y + 0.02) * 7.2);
  float zen = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 base = mix(stage_mist_col() * 0.24, vec3(0.002, 0.003, 0.007), zen);
  vec3 glowA = stage_accent() * (0.048 * hor * (0.3 + 0.7 * clamp(dot(rd, stage_key_dir()), 0.0, 1.0)));
  vec3 glowB = stage_accent2() * (0.036 * hor * (0.3 + 0.7 * clamp(dot(rd, stage_rim_dir()), 0.0, 1.0)));
  return base + glowA + glowB;
}

vec3 shade_floor(vec3 p, vec3 rd, float t, int st) {
  float r = length(p.xz);
  float ring = smoothstep(0.011, 0.0, abs(fract(r * 0.90 - t * 0.035) - 0.5));
  float spokes = smoothstep(0.011, 0.0, abs(sin(atan(p.z, p.x) * 8.0))) * smoothstep(5.0, 1.2, r) * 0.32;
  float c1 = sin(r * 6.0 - t * 1.6) * 0.5 + 0.5;
  float c2 = cos(p.x * 3.2 - p.z * 3.0 + t * 0.8) * 0.5 + 0.5;
  float caust = pow(c1 * c2, 3.0) * exp(-r * 0.55);

  vec3 n = normalize(vec3(0.0, 1.0, 0.0) + 0.006 * vec3(sin(p.x * 3.8 + t), 0.0, cos(p.z * 3.8 - t)));
  float fres = schlick_fresnel(clamp(dot(n, -rd), 0.0, 1.0), 0.04);

  vec3 col = vec3(0.003, 0.004, 0.008);
  vec3 ringTint = mix(stage_accent(), stage_accent2(), 0.5 + 0.5 * sin(r * 0.85 - t * 0.3));
  col += ringTint * (ring * 0.075 + spokes * 0.04) * exp(-r * 0.16);
  col += mix(stage_accent(), stage_accent2(), 0.4) * caust * 0.24;

  float pool = exp(-r * r * 0.25);
  col += mix(stage_accent(), stage_accent2(), 0.45) * pool * (0.08 + 0.18 * fres);
  col += backdrop_color(reflect(rd, n), st) * fres * 0.48;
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

  for (int i = 0; i < 74; i++) {
    vec3 p = ro + rd * td;
    vec4 sRes = map_solid(p, t, st);
    float dStep = sRes.x;

    if (sRes.y > 2.5 && sRes.y < 3.5) {
      float g = volumetric_glow(sRes.x, 0.052, 1.95) * sRes.z * 0.024;
      glowAccum += emissive_palette(sRes.w, st) * g;
    }

    if (!hitGlass) {
      vec4 gRes = map_glass(p, t, st);
      if (gRes.x < 0.0028) {
        hitGlass = true;
        glassPos = p;
        glassInfo = gRes;
        glassDist = td;
        td += 0.046;
        continue;
      }
      dStep = min(dStep, gRes.x);
    }

    if (sRes.x < 0.0020) {
      hit = sRes;
      didHit = true;
      break;
    }
    td += clamp(dStep * 0.86, 0.014, 0.48);
    if (td > 17.5) break;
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
      float coreHot = pow(clamp(dot(n, -rd), 0.0, 1.0), 1.45);
      vec3 tint = emissive_palette(hit.w, st);
      surf = tint * (0.72 + hit.z * 1.22) + vec3(1.0, 0.96, 0.88) * (coreHot * hit.z * 0.50);
    } else {
      vec3 n = calc_normal_solid(p, t, st);
      float ndl = max(dot(n, key), 0.0);
      float fres = schlick_fresnel(clamp(dot(n, -rd), 0.0, 1.0), 0.06);
      vec3 hKey = normalize(key - rd);
      vec3 hRim = normalize(rim - rd);
      float specK = pow(max(dot(n, hKey), 0.0), 96.0);
      float specR = pow(max(dot(n, hRim), 0.0), 42.0);

      float iso = smoothstep(0.030, 0.0, abs(fract(p.y * 8.5) - 0.5));
      float gridX = smoothstep(0.018, 0.0, abs(fract(p.x * 1.8) - 0.5));
      float gridZ = smoothstep(0.018, 0.0, abs(fract(p.z * 1.8) - 0.5));
      float grid = max(gridX, gridZ);

      vec3 base = vec3(0.005, 0.007, 0.013);
      surf = base * (0.35 + 1.05 * ndl) + vec3(0.76, 0.90, 1.0) * specK * 1.15;
      surf += backdrop_color(reflect(rd, n), st) * fres * 0.72;
      vec3 ridgeTint = (st == 0) ? stage_accent() : ((st == 1) ? vec3(1.0, 0.72, 0.22) : stage_accent());
      surf += ridgeTint * (iso * (st == 1 ? 0.88 : 0.22) + grid * 0.14 + fres * 0.24);
      surf += (st == 0 ? stage_accent() : stage_accent2()) * (specR * 0.22);
    }

    float fog = 1.0 - exp(-td * td * stage_mist_den() * 0.11);
    hdr = mix(surf, bg, clamp(fog, 0.0, 0.85));
  }

  if (hitGlass && (!didHit || glassDist < td)) {
    vec3 gn = calc_normal_glass(glassPos, t, st);
    float ndv = clamp(dot(gn, -rd), 0.0, 1.0);
    float fres = schlick_fresnel(ndv, 0.06);
    vec3 hKey = normalize(key - rd);
    vec3 hRim = normalize(rim - rd);
    float specK = pow(max(dot(gn, hKey), 0.0), 120.0);
    float specR = pow(max(dot(gn, hRim), 0.0), 42.0);
    vec3 gTint = emissive_palette(glassInfo.w, st);

    vec3 transmit = mix(vec3(0.42, 0.50, 0.62), vec3(0.76, 0.84, 0.92), ndv);
    vec3 dispRim = chromatic_glass(gn, rd, gTint, stage_ior()) * (0.28 + 0.72 * fres);
    vec3 envRefl = backdrop_color(reflect(rd, gn), st);
    float edgeGlow = pow(1.0 - ndv, 3.0);

    vec3 glassCol = hdr * transmit + dispRim * 0.50 + envRefl * fres * 0.95;
    glassCol += vec3(1.0, 0.98, 0.94) * specK * 2.4;
    glassCol += gTint * (edgeGlow * (0.58 + glassInfo.z * 0.76) + specR * 0.78);
    float gFog = 1.0 - exp(-glassDist * glassDist * stage_mist_den() * 0.10);
    hdr = mix(glassCol, bg, clamp(gFog, 0.0, 0.65));
  }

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

// Runtime State
let wasm = null;
let memory = null;
let basePtr = 0;
let snapPtr = 0;
let sqlPtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let reducedMotion = false;
let sculptMode = false;
let sculptActive = false;
let sculptU = 0.5;
let sculptV = 0.5;
let modeIdx = 0;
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
      mode: modeIdx,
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
      sql_tokens: u[G.SQL_TOKENS],
      sql_nodes: u[G.SQL_NODES],
      sql_errors: u[G.SQL_ERRORS],
      dp_states: u[G.OPT_STATES],
      opt_speedup: Number(f[G.OPT_SPEEDUP].toFixed(2)),
      mvcc_aborted: u[G.MVCC_ABORT],
      mvcc_anomaly: u[G.MVCC_ANOM],
      vec_selected: u[G.VEC_SEL],
      vec_ratio: Number(f[G.VEC_RATIO].toFixed(2)),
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
        serverInfo: { name: "web_db_engine", version: "0.2.0" },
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
          { name: "get_state", description: "Return deterministic Studio #86 Database Engine snapshot and telemetry." },
          { name: "set_mode", description: "Set stage (0=SQL Parse, 1=System-R DP, 2=MVCC+SSI, 3=Columnar+Codecs)." },
          { name: "set_sql_preset", description: "Set SQL query preset (0=Star-Join, 1=Recursive CTE, 2=Window Rank, 3=Invalid Col Err)." },
          { name: "set_opt_selectivity", description: "Set optimizer filter selectivity (0.02..1.00)." },
          { name: "set_opt_skew", description: "Set optimizer Zipfian skew (0.00..2.00)." },
          { name: "set_opt_rels", description: "Set DP join relation count (3..6)." },
          { name: "set_mvcc_iso", description: "Set MVCC isolation (0=Read Committed, 1=Snapshot Isolation, 2=Serializable SSI)." },
          { name: "set_mvcc_sched", description: "Set concurrency schedule (0=Write Skew, 1=Phantom, 2=Write-Write, 3=RO Safe)." },
          { name: "set_vec_thresh", description: "Set vectorized filter threshold (0..1000)." },
          { name: "set_vec_codec", description: "Set columnar codec (0=RLE, 1=Dictionary, 2=DeltaBitPack, 3=Hybrid)." },
          { name: "set_vec_dist", description: "Set 1024-row batch distribution (0..3)." },
          { name: "set_param", description: "Set parameter pid (0..9) to val." },
        ],
      },
    };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_mode") selectMode(Number(a.mode || 0), false);
    else if (p.name === "set_sql_preset") { wasm.set_param(1, Number(a.preset || 0)); syncHud(); }
    else if (p.name === "set_opt_selectivity") { wasm.set_param(2, Number(a.selectivity ?? 0.25)); syncHud(); }
    else if (p.name === "set_opt_skew") { wasm.set_param(3, Number(a.skew ?? 0.80)); syncHud(); }
    else if (p.name === "set_opt_rels") { wasm.set_param(4, Number(a.rels ?? 5)); syncHud(); }
    else if (p.name === "set_mvcc_iso") { wasm.set_param(5, Number(a.iso ?? 2)); syncHud(); }
    else if (p.name === "set_mvcc_sched") { wasm.set_param(6, Number(a.sched ?? 0)); syncHud(); }
    else if (p.name === "set_vec_thresh") { wasm.set_param(7, Number(a.thresh ?? 420)); syncHud(); }
    else if (p.name === "set_vec_codec") { wasm.set_param(8, Number(a.codec ?? 0)); syncHud(); }
    else if (p.name === "set_vec_dist") { wasm.set_param(9, Number(a.dist ?? 0)); syncHud(); }
    else if (p.name === "set_param") { wasm.set_param(Number(a.pid || 0), Number(a.val || 0)); syncHud(); }
    else wasm.mcp_exec(6, 0, 0);
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

function registerBridge() {
  const paramCall = (pid, val) => {
    if (!wasm) return 0;
    const r = wasm.set_param(pid, Number(val));
    syncHud();
    return r;
  };
  window.__bloodmagic = {
    call: mcpCall,
    getState: buildState,
    snapshot: buildState,
    set_mode: (m) => selectMode(Number(m), false),
    set_stage: (m) => selectMode(Number(m), false),
    set_sql_preset: (p) => paramCall(1, p),
    set_opt_selectivity: (v) => paramCall(2, v),
    set_opt_skew: (v) => paramCall(3, v),
    set_opt_rels: (v) => paramCall(4, v),
    set_mvcc_iso: (v) => paramCall(5, v),
    set_mvcc_sched: (v) => paramCall(6, v),
    set_vec_thresh: (v) => paramCall(7, v),
    set_vec_codec: (v) => paramCall(8, v),
    set_vec_dist: (v) => paramCall(9, v),
    set_run: (r) => { if (!wasm) return 0; const v = wasm.set_run(Number(r)); syncHud(); return v; },
    set_param: (pid, val) => paramCall(Number(pid), val),
    mcp_exec: (op, arg, val) => { if (!wasm) return 0; const v = wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)); syncHud(); return v; },
    set_camera: (preset) => { cam.transitionTo(preset || STAGE_CAMERA[modeIdx]); },
    get_renderer: () => rendererKind,
    get exports() { return wasm; },
  };
}

function selectMode(idx, withAudio = true) {
  const m = Math.max(0, Math.min(3, Math.floor(Number(idx) || 0)));
  modeIdx = m;
  const r = wasm ? wasm.set_mode(m) : m;
  cam.transitionTo(STAGE_CAMERA[m]);
  for (let i = 0; i < 4; i++) {
    const btn = $("mode-" + i);
    if (!btn) continue;
    const on = i === m;
    btn.classList.toggle("is-active", on);
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", String(on));
    btn.setAttribute("aria-current", String(on));
    btn.setAttribute("tabindex", on ? "0" : "-1");
  }
  setText("hud-hint", STAGE_HINTS[m]);
  if (withAudio) audio.modeSwell(m);
  syncHud();
  return r;
}

function applySculpt(u, v) {
  sculptU = u;
  sculptV = v;
  if (!wasm) return;
  if (modeIdx === 0) {
    wasm.set_param(1, Math.min(3, Math.floor(u * 4)));
    wasm.set_param(2, Number((0.04 + v * 0.92).toFixed(2)));
  } else if (modeIdx === 1) {
    wasm.set_param(2, Number((0.04 + u * 0.94).toFixed(2)));
    wasm.set_param(3, Number((v * 2.0).toFixed(2)));
    wasm.set_param(4, Math.min(6, 3 + Math.floor(v * 3.99)));
  } else if (modeIdx === 2) {
    wasm.set_param(6, Math.min(3, Math.floor(u * 4)));
    wasm.set_param(5, Math.min(2, Math.floor(v * 3)));
  } else {
    wasm.set_param(7, Math.round(u * 960));
    wasm.set_param(8, Math.min(3, Math.floor(v * 4)));
  }
  audio.sculptPing(u, 0.4 + v * 0.6);
  syncHud();
}

function syncHud() {
  if (!wasm || !memory) return;
  const u = gU32();
  const f = gF32();
  const m = u[G.MODE];
  const run = Boolean(u[G.RUN]);
  const runBtn = $("btn-run");
  if (runBtn) {
    runBtn.textContent = run ? "Pause" : "Run";
    runBtn.classList.toggle("is-on", run);
  }

  const m2El = $("m2-v");
  if (m2El) m2El.classList.remove("danger", "ok", "cyan", "accent");

  if (m === 0) {
    setText("m0-k", "SQL");
    setText("m0-v", `${SQL_NAMES[u[G.SQL_PRESET]]} · ${u[G.SQL_TOKENS]} TOK`);
    setText("m1-k", "AST");
    setText("m1-v", `${u[G.SQL_NODES]} NODES · D${u[G.SQL_DEPTH]}`);
    setText("m2-k", "CHECK");
    setText("m2-v", u[G.SQL_ERRORS] ? `${u[G.SQL_ERRORS]} ERR @C${u[G.SQL_ERR_COL]}` : `OK · ${u[G.SQL_TABLES]} TBL`);
    if (m2El) m2El.classList.add(u[G.SQL_ERRORS] ? "danger" : "ok");
  } else if (m === 1) {
    setText("m0-k", "DP");
    setText("m0-v", `${Math.round(f[G.OPT_NAIVE])}→${Math.round(f[G.OPT_DP])} (${f[G.OPT_SPEEDUP].toFixed(1)}×)`);
    setText("m1-k", "LATTICE");
    setText("m1-v", `${u[G.OPT_RELS]} RELS · ${u[G.OPT_STATES]} ST`);
    setText("m2-k", "HIST");
    setText("m2-v", `SEL ${(f[G.OPT_HIST_SEL] * 100).toFixed(0)}% · ${u[G.OPT_HJ_CNT]}HJ`);
    if (m2El) m2El.classList.add("ok");
  } else if (m === 2) {
    setText("m0-k", ISO_NAMES[u[G.MVCC_ISO]]);
    setText("m0-v", SCHED_NAMES[u[G.MVCC_SCHED]]);
    setText("m1-k", "SSI");
    setText("m1-v", `${u[G.MVCC_RW]} RW · ${u[G.MVCC_DANG]} DANG`);
    setText("m2-k", "STATE");
    setText("m2-v", u[G.MVCC_ANOM] ? "ANOMALY" : `${u[G.MVCC_COMM]}C/${u[G.MVCC_ABORT]}A SAFE`);
    if (m2El) m2El.classList.add(u[G.MVCC_ANOM] ? "danger" : "ok");
  } else {
    setText("m0-k", "SIMD");
    setText("m0-v", `${u[G.VEC_SEL]}/1024 (${f[G.VEC_SEL_PCT].toFixed(0)}%)`);
    setText("m1-k", CODEC_NAMES[u[G.VEC_CODEC]]);
    setText("m1-v", `${u[G.VEC_COMP_B]}B · ${f[G.VEC_RATIO].toFixed(2)}×`);
    setText("m2-k", "SUM");
    setText("m2-v", `${u[G.VEC_SUM]} · T>${Math.round(f[G.VEC_THRESH])}`);
    if (m2El) m2El.classList.add("ok");
  }

  setText("m3-k", "WASM");
  setText("m3-v", `${importCount} IMP · ${(wasmBytes / 1024).toFixed(1)}KB`);
}

function packTelemetryUniforms() {
  uArrA.fill(0);
  uArrB.fill(0);
  let t0 = [0, 0, 0, 0];
  let t1 = [0, 0, 0, 0];
  if (!wasm || !memory) return { t0, t1 };

  const u = gU32();
  const f = gF32();
  const m = u[G.MODE];

  if (m === 0) {
    const toks = new Uint32Array(memory.buffer, basePtr + OFF.SQL_TOKS, 64 * 4);
    const ast = new Uint32Array(memory.buffer, basePtr + OFF.SQL_AST, 32 * 8);
    const nTok = Math.max(1, Math.min(64, u[G.SQL_TOKENS]));
    const nNod = Math.max(1, Math.min(32, u[G.SQL_NODES]));
    t0 = [nTok, nNod, u[G.SQL_DEPTH], u[G.SQL_ERRORS]];
    t1 = [u[G.SQL_PRESET], u[G.SQL_TABLES], u[G.SQL_COLS], u[G.SQL_JOINS]];
    for (let i = 0; i < 16; i++) {
      const ni = i % nNod;
      const nk = ast[ni * 8];
      const dp = ast[ni * 8 + 5];
      uArrA[i] = Math.min(1.0, 0.25 + (nk % 6) * 0.12 + dp * 0.08);
      const ti = Math.floor((i * nTok) / 16);
      const tk = toks[ti * 4];
      uArrB[i] = Math.min(1.0, 0.18 + (tk / 6.0) * 0.82);
    }
  } else if (m === 1) {
    const hist = new Float32Array(memory.buffer, basePtr + OFF.OPT_HIST, 32);
    const dpCost = new Float32Array(memory.buffer, basePtr + OFF.OPT_DP_COST, 64);
    const planU = new Uint32Array(memory.buffer, basePtr + OFF.OPT_PLAN, 56);
    let maxH = 0.01;
    for (let i = 0; i < 16; i++) maxH = Math.max(maxH, hist[i]);
    for (let i = 0; i < 16; i++) uArrB[i] = Math.min(1.0, hist[i] / maxH);
    let maxC = 1.0;
    for (let i = 1; i < 16; i++) maxC = Math.max(maxC, dpCost[i] || 0);
    for (let i = 0; i < 16; i++) uArrA[i] = Math.min(1.0, (dpCost[i + 1] || 0) / maxC);
    const rootMask = planU[0] || 15;
    const opt0 = (planU[8] || 1) % 4;
    const opt1 = (planU[16] || 3) % 6;
    const opt2 = (rootMask + u[G.OPT_RELS]) % 4;
    t0 = [f[G.OPT_SEL], f[G.OPT_SKEW], f[G.OPT_SPEEDUP], u[G.OPT_RELS]];
    t1 = [opt0, opt1, opt2, f[G.OPT_HIST_SEL]];
  } else if (m === 2) {
    const vers = new Uint32Array(memory.buffer, basePtr + OFF.MVCC_VER, 16 * 8);
    const mat = new Uint32Array(memory.buffer, basePtr + OFF.MVCC_MAT, 16);
    const txns = new Uint32Array(memory.buffer, basePtr + OFF.MVCC_TXN, 32);
    t0 = [u[G.MVCC_COMM], u[G.MVCC_ABORT], u[G.MVCC_DANG], u[G.MVCC_ANOM]];
    t1 = [u[G.MVCC_RW], u[G.MVCC_ISO], u[G.MVCC_SCHED], u[G.MVCC_VERS]];
    let pairCount = 0;
    uArrA[0] = 0; uArrA[1] = 1; uArrA[2] = 1; uArrA[3] = 2;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (r !== c && mat[r * 4 + c] > 0) {
          if (pairCount === 0) { uArrA[0] = r; uArrA[1] = c; pairCount = 1; }
          else if (pairCount === 1) { uArrA[2] = r; uArrA[3] = c; pairCount = 2; }
        }
      }
    }
    for (let i = 0; i < 4; i++) uArrB[i] = txns[i * 8 + 3] === 2 ? 1.0 : 0.0;
    const nVer = Math.max(1, Math.min(8, u[G.MVCC_VERS]));
    for (let i = 0; i < 8; i++) {
      const vi = i % nVer;
      uArrB[4 + i] = vers[vi * 8 + 2] % 4;
    }
    for (let i = 0; i < 4; i++) {
      const sts = txns[i * 8 + 1] || (i + 1);
      uArrB[12 + i] = Math.min(0.92, 0.12 + (sts % 12) * 0.07);
    }
  } else {
    const mask = new Uint32Array(memory.buffer, basePtr + OFF.VEC_MASK, 1024);
    const data = new Uint32Array(memory.buffer, basePtr + OFF.VEC_DATA, 1024);
    const codecsF = new Float32Array(memory.buffer, basePtr + OFF.VEC_CODECS, 32);
    t0 = [f[G.VEC_SEL_PCT] / 100.0, f[G.VEC_RATIO], f[G.VEC_THRESH] / 1000.0, u[G.VEC_CODEC]];
    t1 = [u[G.VEC_SEL], u[G.VEC_COMP_B], u[G.VEC_DIST], u[G.VEC_SUM]];
    for (let c = 0; c < 16; c++) {
      let hit = 0;
      let valSum = 0;
      const base = c * 64;
      for (let k = 0; k < 64; k++) {
        if (mask[base + k]) hit++;
        valSum += data[base + k] & 1023;
      }
      uArrA[c] = Math.min(1.0, 0.12 + (hit / 64.0) * 0.68 + (valSum / 65536.0) * 0.25);
    }
    for (let i = 0; i < 4; i++) {
      uArrB[i] = Math.min(1.0, (codecsF[i * 8 + 1] || 1.0) / 8.0);
    }
  }
  return { t0, t1 };
}

function initRenderer() {
  if (!canvas) return;
  try {
    gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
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
  const maxDpr = gl ? (window.innerWidth > 1200 ? 1.25 : 1.5) : 2.0;
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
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
  grad.addColorStop(0, "#101a28");
  grad.addColorStop(1, "#05070b");
  ctx2d.fillStyle = grad;
  ctx2d.fillRect(0, 0, w, h);

  const colors = ["#4de2ff", "#ffbe55", "#ff5e1a", "#44e5a0"];
  const col = colors[modeIdx] || "#4de2ff";
  ctx2d.strokeStyle = col;
  ctx2d.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx2d.globalAlpha = 0.20 + i * 0.18;
    ctx2d.beginPath();
    ctx2d.ellipse(cx, cy, rad * (0.45 + i * 0.22), rad * (0.24 + i * 0.14), timeS * 0.14 * (i + 1), 0, Math.PI * 2);
    ctx2d.stroke();
  }
  ctx2d.globalAlpha = 1;
}

function renderFrame(dt) {
  const autoDrift = reducedMotion || sculptActive ? 0.0 : 0.042;
  const basis = cam.step(dt, simTime, autoDrift);
  const { t0, t1 } = packTelemetryUniforms();

  if (gl && optical) {
    const preset = STAGE_PRESETS[modeIdx] || OPTICAL_PRESETS.cryoPrism;
    const isRunning = wasm && memory ? gU32()[G.RUN] : 0;
    packStageUniforms(stageBuf, basis, cam, preset, {
      width: canvas.width,
      height: canvas.height,
      timeS: simTime,
      stageIdx: modeIdx,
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
    const btn = $("mode-" + i);
    if (!btn) continue;
    btn.addEventListener("click", () => selectMode(i, true));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const nxt = (i + 1) % 4;
        selectMode(nxt, true);
        $("mode-" + nxt)?.focus();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prv = (i + 3) % 4;
        selectMode(prv, true);
        $("mode-" + prv)?.focus();
      }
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
      wasm.init_studio(8600);
      wasm.set_mode(modeIdx);
      if (reducedMotion) wasm.set_run(0);
    }
    cam.transitionTo(STAGE_CAMERA[modeIdx]);
    audio.chime(0.95, 0);
    syncHud();
  });

  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key >= "1" && e.key <= "4") selectMode(Number(e.key) - 1, true);
    else if (e.key === " ") {
      e.preventDefault();
      if (wasm && memory) { wasm.set_run(gU32()[G.RUN] ? 0 : 1); syncHud(); }
    } else if (e.key === "r" || e.key === "R") {
      if (wasm) {
        wasm.init_studio(8600);
        wasm.set_mode(modeIdx);
        if (reducedMotion) wasm.set_run(0);
      }
      cam.transitionTo(STAGE_CAMERA[modeIdx]);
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
    const resp = await fetch("./web_db_engine.wasm");
    if (!resp.ok) throw new Error("HTTP " + resp.status + " fetching web_db_engine.wasm");
    const buf = await resp.arrayBuffer();
    wasmBytes = buf.byteLength;
    const mod = new WebAssembly.Module(buf);
    importCount = WebAssembly.Module.imports(mod).length;
    const { instance } = await WebAssembly.instantiate(buf, {});
    wasm = instance.exports;
    memory = wasm.memory;
    exportCount = Object.keys(wasm).length;
    wasm.init_studio(8600);
    basePtr = wasm.get_base_ptr();
    snapPtr = wasm.get_snap_ptr();
    sqlPtr = wasm.get_sql_ptr();

    const query = new URLSearchParams(location.search);
    const qRaw = query.has("mode") ? query.get("mode") : query.get("stage");
    const qMode = qRaw !== null ? Number(qRaw) : 0;
    reducedMotion = query.has("reduced")
      ? query.get("reduced") === "1"
      : matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
    if (reducedMotion) wasm.set_run(0);

    selectMode(Number.isInteger(qMode) && qMode >= 0 && qMode < MODES.length ? qMode : 0, false);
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
