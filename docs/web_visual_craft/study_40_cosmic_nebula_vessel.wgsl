// SPDX-License-Identifier: MIT
// Study 40 — Cosmic Nebula Vessel (CD-40): dark translucent sculpted humanoid vessel
// filled with curl-warped JWST volumetric nebulae, twin counter-rotating spiral galaxies,
// C1-smooth metaball-normal glass musculature, wild asymmetric cosmic hair curls,
// tattered ionization plumes, and instanced micro diffraction stars.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct FragOut {
  @location(0) color: vec4<f32>,
  @location(1) mask: f32,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

const LOOP_T: f32 = 4.8;

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / max(k, 1e-5);
  return min(a, b) - h * h * k * 0.25;
}

fn smax(a: f32, b: f32, k: f32) -> f32 {
  return -smin(-a, -b, k);
}

fn sd_round_cone(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, r1: f32, r2: f32) -> f32 {
  let ba = b - a;
  let l2 = max(dot(ba, ba), 1e-8);
  let rr = r1 - r2;
  let a2 = l2 - rr * rr;
  let il2 = 1.0 / l2;
  let pa = p - a;
  let y = dot(pa, ba);
  let z = y - l2;
  let x_v = pa * l2 - ba * y;
  let x2 = dot(x_v, x_v);
  let y2 = y * y * l2;
  let z2 = z * z * l2;
  let k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) {
    return sqrt(x2 + z2) * il2 - r2;
  }
  if (sign(y) * a2 * y2 < k) {
    return sqrt(x2 + y2) * il2 - r1;
  }
  return (sqrt(max(x2 * a2 * il2, 0.0)) + y * rr) * il2 - r1;
}

fn sd_ellipse_approx(p: vec2<f32>, c: vec2<f32>, r: vec2<f32>) -> f32 {
  let q = (p - c) / r;
  let k0 = length(q);
  let k1 = length(q / r);
  return k0 * (k0 - 1.0) / max(k1, 1e-5);
}

fn seg_dist_sq(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  let d = pa - ba * h;
  return dot(d, d);
}

fn fbm3_oct3(p_in: vec3<f32>) -> f32 {
  var q = p_in;
  var acc = 0.0;
  var amp = 0.54;
  var nrm = 0.0;
  for (var i = 0; i < 3; i = i + 1) {
    acc = acc + amp * bm_vnoise3(q);
    nrm = nrm + amp;
    q = vec3<f32>(
      q.x * 1.66 - q.z * 1.18 + 3.1,
      q.y * 2.02 + 1.7,
      q.x * 1.18 + q.z * 1.66 + 4.9
    );
    amp = amp * 0.50;
  }
  return acc / nrm;
}

fn fbm3_oct4(p_in: vec3<f32>) -> f32 {
  var q = p_in;
  var acc = 0.0;
  var amp = 0.54;
  var nrm = 0.0;
  for (var i = 0; i < 4; i = i + 1) {
    acc = acc + amp * bm_vnoise3(q);
    nrm = nrm + amp;
    q = vec3<f32>(
      q.x * 1.62 - q.z * 1.24 + 2.7,
      q.y * 2.07 + 5.3,
      q.x * 1.24 + q.z * 1.62 - 3.9
    );
    amp = amp * 0.50;
  }
  return acc / nrm;
}

// Isotropic billowing JWST stardust clouds (high-octave feathery wisps, zero black pit holes).
fn jwst_cloud(p: vec2<f32>, z_t: f32, scale: f32) -> vec2<f32> {
  let base = vec3<f32>(p * scale, z_t);
  let wx = fbm3_oct3(base * 0.72 + vec3<f32>(1.7, 9.2, 0.4)) - 0.5;
  let wy = fbm3_oct3(base * 0.72 + vec3<f32>(8.3, 2.8, 3.1)) - 0.5;
  let wp1 = base + vec3<f32>(wx * 1.45, wy * 1.45, 0.0);
  let wx2 = fbm3_oct3(wp1 * 1.55 + vec3<f32>(-3.4, 5.1, 2.2)) - 0.5;
  let wy2 = fbm3_oct3(wp1 * 1.55 + vec3<f32>(6.2, -4.3, -1.7)) - 0.5;
  let wp = wp1 + vec3<f32>(wx2 * 0.55, wy2 * 0.55, 0.0);

  let d_main = fbm3_oct4(wp);
  let d_fine = fbm3_oct3(wp * 2.55 + vec3<f32>(4.1, -2.7, 1.9));
  let d_micro = fbm3_oct3(wp * 4.20 + vec3<f32>(-2.9, 6.4, 0.7));
  let d_dust = fbm3_oct3(wp * 1.45 + vec3<f32>(-5.4, 3.8, -2.2));
  let wispy = pow(clamp((d_main - 0.28) * 1.85, 0.0, 1.0), 1.75);
  let sub_wisp = pow(clamp((d_fine - 0.30) * 1.80, 0.0, 1.0), 1.90) * 0.42;
  let dust_grain = 0.72 + 0.58 * d_micro;
  let dust_cut = 1.0 - 0.42 * smoothstep(0.54, 0.88, d_dust);
  let dens = clamp((wispy * dust_grain + sub_wisp) * dust_cut * 1.18, 0.0, 1.0);
  let knot = pow(clamp(dens * (0.52 + 0.88 * d_fine), 0.0, 1.0), 2.35);
  return vec2<f32>(dens, knot);
}

fn plume_env(r: f32, n_fray: f32) -> f32 {
  let rf = max(r + (n_fray - 0.45) * 0.36, 0.0);
  return exp(-rf * rf * 2.95) * smoothstep(1.38, 0.24, rf);
}

fn sd_arm_and_hand(p_in: vec2<f32>, side: f32) -> vec2<f32> {
  let p = vec2<f32>(p_in.x * -side, p_in.y - select(0.0, 0.002, side > 0.0));
  let deltoid = sd_round_cone(p, vec2<f32>(-0.098, 0.238), vec2<f32>(-0.116, 0.200), 0.032, 0.027);
  let upper = sd_round_cone(p, vec2<f32>(-0.112, 0.214), vec2<f32>(-0.178, 0.136), 0.026, 0.0195);
  let bicep = sd_ellipse_approx(p, vec2<f32>(-0.145, 0.180), vec2<f32>(0.022, 0.033));
  let elbow_sw = sd_round_cone(p, vec2<f32>(-0.176, 0.138), vec2<f32>(-0.205, 0.108), 0.0195, 0.018);
  let fore = sd_round_cone(p, vec2<f32>(-0.202, 0.110), vec2<f32>(-0.249, 0.071), 0.0170, 0.0102);

  var d_arm = smin(deltoid, upper, 0.015);
  d_arm = smin(d_arm, bicep, 0.010);
  d_arm = smin(d_arm, elbow_sw, 0.011);
  d_arm = smin(d_arm, fore, 0.009);

  let palm = sd_round_cone(p, vec2<f32>(-0.252, 0.070), vec2<f32>(-0.275, 0.064), 0.0116, 0.0145);
  let thumb0 = sd_round_cone(p, vec2<f32>(-0.257, 0.078), vec2<f32>(-0.264, 0.095), 0.0055, 0.0043);
  let thumb1 = sd_round_cone(p, vec2<f32>(-0.264, 0.095), vec2<f32>(-0.271, 0.104), 0.0041, 0.0028);
  let idx0 = sd_round_cone(p, vec2<f32>(-0.275, 0.072), vec2<f32>(-0.296, 0.079), 0.0041, 0.0032);
  let idx1 = sd_round_cone(p, vec2<f32>(-0.296, 0.079), vec2<f32>(-0.310, 0.080), 0.0031, 0.0021);
  let mid0 = sd_round_cone(p, vec2<f32>(-0.278, 0.064), vec2<f32>(-0.300, 0.063), 0.0042, 0.0032);
  let mid1 = sd_round_cone(p, vec2<f32>(-0.300, 0.063), vec2<f32>(-0.314, 0.060), 0.0031, 0.0021);
  let rng0 = sd_round_cone(p, vec2<f32>(-0.276, 0.056), vec2<f32>(-0.295, 0.051), 0.0038, 0.0029);
  let rng1 = sd_round_cone(p, vec2<f32>(-0.295, 0.051), vec2<f32>(-0.307, 0.046), 0.0028, 0.0019);
  let pnk0 = sd_round_cone(p, vec2<f32>(-0.271, 0.049), vec2<f32>(-0.285, 0.042), 0.0034, 0.0025);
  let pnk1 = sd_round_cone(p, vec2<f32>(-0.285, 0.042), vec2<f32>(-0.295, 0.036), 0.0024, 0.0017);

  var d_hand = smin(palm, min(thumb0, thumb1), 0.0045);
  d_hand = smin(d_hand, min(idx0, idx1), 0.003);
  d_hand = smin(d_hand, min(mid0, mid1), 0.003);
  d_hand = smin(d_hand, min(rng0, rng1), 0.003);
  d_hand = smin(d_hand, min(pnk0, pnk1), 0.003);

  return vec2<f32>(smin(d_arm, d_hand, 0.008), d_hand);
}

struct BodySdf {
  d_all: f32,
  d_head: f32,
  d_torso: f32,
  d_fg_leg: f32,
  d_bg_leg: f32,
  d_arms: f32,
  d_hands: f32,
};

fn eval_body_sdf(p: vec2<f32>) -> BodySdf {
  var b: BodySdf;

  let cranium = sd_ellipse_approx(p, vec2<f32>(0.0, 0.352), vec2<f32>(0.038, 0.046));
  let jaw_l = sd_round_cone(p, vec2<f32>(-0.026, 0.339), vec2<f32>(0.0, 0.304), 0.013, 0.009);
  let jaw_r = sd_round_cone(p, vec2<f32>( 0.026, 0.339), vec2<f32>(0.0, 0.304), 0.013, 0.009);
  let d_head = smin(cranium, min(jaw_l, jaw_r), 0.011);

  let neck = sd_round_cone(p, vec2<f32>(0.0, 0.312), vec2<f32>(0.0, 0.256), 0.020, 0.026);
  let trap_l = sd_round_cone(p, vec2<f32>(-0.016, 0.285), vec2<f32>(-0.090, 0.246), 0.014, 0.022);
  let trap_r = sd_round_cone(p, vec2<f32>( 0.016, 0.285), vec2<f32>( 0.090, 0.246), 0.014, 0.022);

  // Balanced athletic V-taper (broad chest -> trim waist -> sleek tapered hips)
  let u_chest = sd_round_cone(p, vec2<f32>(0.0, 0.236), vec2<f32>(0.0, 0.175), 0.072, 0.067);
  let pec_l = sd_ellipse_approx(p, vec2<f32>(-0.048, 0.214), vec2<f32>(0.046, 0.036));
  let pec_r = sd_ellipse_approx(p, vec2<f32>( 0.048, 0.214), vec2<f32>(0.046, 0.036));
  let ribs = sd_round_cone(p, vec2<f32>(0.0, 0.175), vec2<f32>(0.0, 0.088), 0.067, 0.060);
  let waist = sd_round_cone(p, vec2<f32>(0.0, 0.088), vec2<f32>(0.0, 0.018), 0.060, 0.062);
  let pelvis = sd_ellipse_approx(p, vec2<f32>(0.0, -0.018), vec2<f32>(0.062, 0.055));
  let hip_l = sd_round_cone(p, vec2<f32>(-0.042, 0.022), vec2<f32>(-0.044, -0.048), 0.022, 0.033);
  let hip_r = sd_round_cone(p, vec2<f32>( 0.041, 0.022), vec2<f32>( 0.042, -0.048), 0.021, 0.032);
  let groin = sd_round_cone(p, vec2<f32>(0.0, -0.008), vec2<f32>(0.0, -0.062), 0.036, 0.017);

  var d_torso = smin(neck, min(trap_l, trap_r), 0.018);
  d_torso = smin(d_torso, u_chest, 0.022);
  d_torso = smin(d_torso, min(pec_l, pec_r), 0.020);
  d_torso = smin(d_torso, ribs, 0.018);
  d_torso = smin(d_torso, waist, 0.022);
  d_torso = smin(d_torso, pelvis, 0.024);
  d_torso = smin(d_torso, min(hip_l, hip_r), 0.018);
  d_torso = smin(d_torso, groin, 0.014);

  let arm_l = sd_arm_and_hand(p, -1.0);
  let arm_r = sd_arm_and_hand(p,  1.0);
  let d_arms = min(arm_l.x, arm_r.x);
  let d_hands = min(arm_l.y, arm_r.y);

  // Foreground leg (viewer LEFT)
  let fg_thigh = sd_round_cone(p, vec2<f32>(-0.041, -0.022), vec2<f32>(-0.039, -0.224), 0.042, 0.0235);
  let fg_quad = sd_ellipse_approx(p, vec2<f32>(-0.048, -0.106), vec2<f32>(0.026, 0.070));
  let fg_knee = sd_ellipse_approx(p, vec2<f32>(-0.038, -0.228), vec2<f32>(0.022, 0.026));
  let fg_calf = sd_round_cone(p, vec2<f32>(-0.038, -0.232), vec2<f32>(-0.023, -0.402), 0.023, 0.0135);
  let fg_gastroc = sd_ellipse_approx(p, vec2<f32>(-0.042, -0.285), vec2<f32>(0.022, 0.050));
  let fg_foot = sd_round_cone(p, vec2<f32>(-0.023, -0.400), vec2<f32>(-0.027, -0.448), 0.014, 0.0175);
  let fg_toes = sd_ellipse_approx(p, vec2<f32>(-0.028, -0.456), vec2<f32>(0.017, 0.011));

  var d_fg = smin(fg_thigh, fg_quad, 0.020);
  d_fg = smin(d_fg, fg_knee, 0.013);
  d_fg = smin(d_fg, fg_calf, 0.014);
  d_fg = smin(d_fg, fg_gastroc, 0.015);
  d_fg = smin(d_fg, fg_foot, 0.010);
  d_fg = smin(d_fg, fg_toes, 0.008);

  // Trailing rear leg (viewer RIGHT)
  let bg_thigh = sd_round_cone(p, vec2<f32>(0.038, -0.022), vec2<f32>(0.028, -0.222), 0.039, 0.022);
  let bg_quad = sd_ellipse_approx(p, vec2<f32>(0.044, -0.102), vec2<f32>(0.024, 0.066));
  let bg_knee = sd_ellipse_approx(p, vec2<f32>(0.028, -0.224), vec2<f32>(0.020, 0.024));
  let bg_calf = sd_round_cone(p, vec2<f32>(0.028, -0.228), vec2<f32>(0.007, -0.370), 0.021, 0.012);
  let bg_gastroc = sd_ellipse_approx(p, vec2<f32>(0.031, -0.278), vec2<f32>(0.020, 0.045));
  let bg_foot = sd_round_cone(p, vec2<f32>(0.007, -0.368), vec2<f32>(0.008, -0.408), 0.0125, 0.014);

  var d_bg = smin(bg_thigh, bg_quad, 0.018);
  d_bg = smin(d_bg, bg_knee, 0.012);
  d_bg = smin(d_bg, bg_calf, 0.013);
  d_bg = smin(d_bg, bg_gastroc, 0.014);
  d_bg = smin(d_bg, bg_foot, 0.009);

  var d_all = smin(d_torso, d_head, 0.010);
  d_all = smin(d_all, d_arms, 0.014);
  d_all = smin(d_all, d_fg, 0.014);
  d_all = smin(d_all, d_bg, 0.014);

  let thigh_gap = sd_round_cone(p, vec2<f32>(-0.005, -0.092), vec2<f32>(-0.005, -0.220), 0.0045, 0.0095);
  let calf_gap = sd_round_cone(p, vec2<f32>(-0.005, -0.240), vec2<f32>(-0.006, -0.372), 0.0085, 0.0055);
  d_all = smax(d_all, -thigh_gap, 0.009);
  d_all = smax(d_all, -calf_gap, 0.008);

  b.d_all = d_all;
  b.d_head = d_head;
  b.d_torso = d_torso;
  b.d_fg_leg = d_fg;
  b.d_bg_leg = d_bg;
  b.d_arms = d_arms;
  b.d_hands = d_hands;
  return b;
}

// C1-smooth Gaussian metaball heightfield — eliminates SDF medial-axis seam creases on limbs!
fn eval_relief_height(p: vec2<f32>) -> f32 {
  var h = 0.0;
  // Torso core volume
  h = h + 0.56 * exp(-seg_dist_sq(p, vec2<f32>(0.0, 0.230), vec2<f32>(0.0, -0.015)) / (0.068 * 0.068));
  // Shoulders & neck
  h = h + 0.34 * exp(-seg_dist_sq(p, vec2<f32>(-0.096, 0.238), vec2<f32>(0.096, 0.238)) / (0.036 * 0.036));
  h = h + 0.28 * exp(-seg_dist_sq(p, vec2<f32>(0.0, 0.305), vec2<f32>(0.0, 0.252)) / (0.025 * 0.025));
  // Left & right arms
  h = h + 0.28 * exp(-seg_dist_sq(p, vec2<f32>(-0.108, 0.218), vec2<f32>(-0.180, 0.135)) / (0.026 * 0.026));
  h = h + 0.22 * exp(-seg_dist_sq(p, vec2<f32>(-0.180, 0.135), vec2<f32>(-0.252, 0.070)) / (0.018 * 0.018));
  h = h + 0.28 * exp(-seg_dist_sq(p, vec2<f32>( 0.108, 0.220), vec2<f32>( 0.180, 0.137)) / (0.026 * 0.026));
  h = h + 0.22 * exp(-seg_dist_sq(p, vec2<f32>( 0.180, 0.137), vec2<f32>( 0.252, 0.072)) / (0.018 * 0.018));
  // Foreground & trailing legs
  h = h + 0.44 * exp(-seg_dist_sq(p, vec2<f32>(-0.043, -0.025), vec2<f32>(-0.039, -0.225)) / (0.036 * 0.036));
  h = h + 0.32 * exp(-seg_dist_sq(p, vec2<f32>(-0.039, -0.232), vec2<f32>(-0.024, -0.415)) / (0.023 * 0.023));
  h = h + 0.36 * exp(-seg_dist_sq(p, vec2<f32>( 0.039, -0.025), vec2<f32>( 0.028, -0.222)) / (0.034 * 0.034));
  h = h + 0.26 * exp(-seg_dist_sq(p, vec2<f32>( 0.028, -0.228), vec2<f32>( 0.007, -0.382)) / (0.021 * 0.021));

  // Collarbones
  h = h + 0.11 * exp(-seg_dist_sq(p, vec2<f32>(-0.012, 0.252), vec2<f32>(-0.088, 0.258)) / (0.012 * 0.012));
  h = h + 0.11 * exp(-seg_dist_sq(p, vec2<f32>( 0.012, 0.252), vec2<f32>( 0.088, 0.258)) / (0.012 * 0.012));

  // Broad sculpted pectorals & soft inferior fold
  let pl = (p - vec2<f32>(-0.040, 0.208)) / vec2<f32>(0.040, 0.030);
  let pr = (p - vec2<f32>( 0.040, 0.208)) / vec2<f32>(0.040, 0.030);
  h = h + 0.20 * (exp(-dot(pl, pl)) + exp(-dot(pr, pr)));
  let pec_cut = exp(-bm_sq((p.y - 0.171 - 0.007 * cos(p.x * 28.0)) / 0.011)) * smoothstep(0.088, 0.045, abs(p.x));
  h = h - 0.09 * pec_cut;

  // Soft sculpted core / linea alba
  let ab_env = smoothstep(0.056, 0.024, abs(p.x)) * smoothstep(-0.015, 0.028, p.y) * smoothstep(0.165, 0.125, p.y);
  let linea = exp(-bm_sq(p.x / 0.011)) * ab_env;
  let ab_soft = (0.5 + 0.5 * cos((p.y - 0.032) * 124.0)) * smoothstep(0.042, 0.014, abs(p.x)) * ab_env;
  h = h - 0.05 * linea + 0.042 * ab_soft * (1.0 - linea);

  // Foreground kneecap plane & shadowed hollow face recess
  let kf = (p - vec2<f32>(-0.038, -0.228)) / vec2<f32>(0.021, 0.025);
  h = h + 0.16 * exp(-dot(kf, kf));
  let fm = (p - vec2<f32>(0.0, 0.340)) / vec2<f32>(0.028, 0.035);
  h = h - 0.32 * exp(-dot(fm, fm));

  return h;
}

// Crisp barred/logarithmic spiral galaxy with dark inter-arm dust lanes.
fn eval_spiral_galaxy(
  p: vec2<f32>,
  center: vec2<f32>,
  radius: f32,
  rot_angle: f32,
  inclination: f32,
  spin: f32,
  arms: f32,
  tightness: f32,
  z_t: f32,
  core_col: vec3<f32>,
  inner_col: vec3<f32>,
  outer_col: vec3<f32>,
  accent_col: vec3<f32>
) -> vec4<f32> {
  var q = p - center;
  let ca = cos(rot_angle);
  let sa = sin(rot_angle);
  q = vec2<f32>(q.x * ca - q.y * sa, (q.x * sa + q.y * ca) / max(inclination, 0.25));
  let qn = q / radius;
  let r = length(qn);
  if (r > 1.75) {
    return vec4<f32>(0.0);
  }
  let env = exp(-r * r * 1.95) * smoothstep(1.75, 0.65, r);
  let ang = atan2(qn.y, qn.x);
  let log_r = log(max(r, 0.014));

  let n_warp = (fbm3_oct3(vec3<f32>(qn * 3.1, z_t * 0.5)) - 0.5) * 1.45;
  let n_dust = fbm3_oct3(vec3<f32>(qn * 5.2 + vec2<f32>(3.2, -1.9), z_t * 0.4));
  let n_clump = fbm3_oct3(vec3<f32>(qn * 7.5 - vec2<f32>(1.4, 4.7), z_t * 0.6));

  let sp_phase = ang * arms + tightness * log_r - spin + n_warp;
  let primary_arm = pow(0.5 + 0.5 * cos(sp_phase), 3.6);
  let secondary_arm = pow(0.5 + 0.5 * cos(sp_phase * 2.0 + 1.45 + n_warp * 0.8), 4.6) * 0.68;
  let arm_energy = (primary_arm + secondary_arm) * (0.45 + 1.15 * n_clump);
  let dust_lane = 1.0 - 0.72 * smoothstep(0.45, 0.78, n_dust) * smoothstep(0.08, 0.40, r);

  let disk_glow = exp(-r * 3.2) * 0.40;
  let core_hot = exp(-r * r * 28.0);
  let core_pin = exp(-r * r * 135.0);
  let arm_mask = clamp(arm_energy * env * dust_lane, 0.0, 1.45);

  let col_arm = mix(inner_col, outer_col, smoothstep(0.16, 0.88, r));
  let col_spur = mix(col_arm, accent_col, smoothstep(0.35, 1.02, r) * (0.35 + 0.65 * n_dust));
  let rgb = core_col * (core_pin * 3.8 + core_hot * 1.32)
          + inner_col * (disk_glow * (0.55 + 0.65 * n_clump) * dust_lane)
          + col_spur * (arm_mask * 1.55);

  let alpha = clamp(core_hot * 1.1 + disk_glow * 0.52 + arm_mask * 0.90, 0.0, 1.0);
  return vec4<f32>(rgb, alpha);
}

@fragment
fn fs_main(in: VsOut) -> FragOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let px = 1.0 / min_d;
  let aspect = res / min_d;
  let raw_p = vec2<f32>((in.uv.x - 0.5) * aspect.x, (0.5 - in.uv.y) * aspect.y);

  let t = u.u0.x * max(u.u1.x, 0.0);
  let phase = t * (BM_TAU / LOOP_T);
  let bob = sin(phase) * 0.0038;
  let z_drift = 0.22 * sin(phase);
  let z_drift_c = 0.22 * cos(phase);
  let cam_sway = sin(phase) * 0.008;

  let p = raw_p - vec2<f32>(0.0, bob);

  // Pure obsidian void base (zero watermark in bottom-right corner!)
  let void_bg = vec3<f32>(0.00012, 0.00014, 0.00034);
  var col = void_bg;
  var bloom_m = 0.0;

  if (abs(p.x) > 0.44 || p.y < -0.49 || p.y > 0.49) {
    var fo: FragOut;
    fo.color = vec4<f32>(void_bg, 1.0);
    fo.mask = 0.0;
    return fo;
  }

  // Deep JWST cosmic palette tuned for velvet contrast under AgX Look 1 Punchy
  let c_obsidian = vec3<f32>(0.0010, 0.0014, 0.0072);
  let c_indigo   = vec3<f32>(0.0052, 0.0075, 0.0480);
  let c_sapphire = vec3<f32>(0.0140, 0.0750, 0.4900);
  let c_cyan     = vec3<f32>(0.0360, 0.4500, 0.9400);
  let c_ice      = vec3<f32>(0.4200, 0.8600, 1.4800);
  let c_violet   = vec3<f32>(0.2100, 0.0320, 0.5200);
  let c_magenta  = vec3<f32>(0.6800, 0.0480, 0.3200);
  let c_copper   = vec3<f32>(0.8800, 0.1600, 0.0120);
  let c_amber    = vec3<f32>(1.5600, 0.5800, 0.0680);
  let c_gold     = vec3<f32>(2.9500, 1.9200, 0.5600);
  let c_ivory    = vec3<f32>(5.0000, 4.4500, 3.2500);

  let body = eval_body_sdf(p);
  let d = body.d_all;
  let aa = max(px * 1.35, 0.0010);
  let body_mask = 1.0 - smoothstep(-aa, aa * 1.4, d);

  let is_bg_leg = smoothstep(-aa, aa, body.d_fg_leg - body.d_bg_leg)
                * smoothstep(0.03, -0.02, body.d_bg_leg)
                * smoothstep(-0.04, -0.10, p.y);
  let leg_depth_shade = mix(1.0, 0.44, is_bg_leg);

  // ------------------------------------------------------------------
  // 1. WILD ASYMMETRIC COSMIC HAIR CURLS
  // ------------------------------------------------------------------
  let head_c = vec2<f32>(0.002, 0.382);
  let hp = p - head_c;
  let hr = length(hp / vec2<f32>(0.140, 0.088));
  if (hr < 1.38 && p.y > 0.262) {
    let base_hair = vec3<f32>(hp * 22.0, 1.3 + z_drift);
    let qx = fbm3_oct3(base_hair + vec3<f32>(2.3, 6.1, 0.2)) - 0.5;
    let qy = fbm3_oct3(base_hair + vec3<f32>(7.4, -3.2, 1.9)) - 0.5;
    let perp = vec2<f32>(-hp.y, hp.x) * inverseSqrt(max(dot(hp, hp), 1e-4));
    let hair_p = hp + vec2<f32>(qx, qy) * 0.052 + perp * (0.022 * exp(-hr * 1.4));
    let hc1 = jwst_cloud(hair_p, 0.8 + z_drift, 27.0);
    let hc2 = jwst_cloud(hair_p + vec2<f32>(-0.032, 0.020), 2.7 + z_drift_c, 42.0);

    let lobe_top = exp(-dot((p - vec2<f32>(-0.004, 0.418)) / vec2<f32>(0.080, 0.044), (p - vec2<f32>(-0.004, 0.418)) / vec2<f32>(0.080, 0.044)));
    let lobe_l   = exp(-dot((p - vec2<f32>(-0.078, 0.376)) / vec2<f32>(0.064, 0.040), (p - vec2<f32>(-0.078, 0.376)) / vec2<f32>(0.064, 0.040)));
    let lobe_r   = exp(-dot((p - vec2<f32>( 0.076, 0.396)) / vec2<f32>(0.062, 0.044), (p - vec2<f32>( 0.076, 0.396)) / vec2<f32>(0.062, 0.044)));
    let lobe_low = exp(-dot((p - vec2<f32>(-0.058, 0.334)) / vec2<f32>(0.038, 0.026), (p - vec2<f32>(-0.058, 0.334)) / vec2<f32>(0.038, 0.026)))
                 + exp(-dot((p - vec2<f32>( 0.060, 0.336)) / vec2<f32>(0.040, 0.026), (p - vec2<f32>( 0.060, 0.336)) / vec2<f32>(0.040, 0.026)));
    let face_cut = 1.0 - 0.94 * exp(-dot((p - vec2<f32>(0.0, 0.336)) / vec2<f32>(0.026, 0.032), (p - vec2<f32>(0.0, 0.336)) / vec2<f32>(0.026, 0.032)));
    let env_h = clamp(lobe_top * 1.10 + lobe_l * 1.02 + lobe_r * 0.92 + lobe_low * 0.65, 0.0, 1.25)
              * smoothstep(1.36, 0.25, hr + (hc1.x - 0.45) * 0.34)
              * face_cut;

    let strand = pow(clamp(hc1.x * 0.72 + hc2.x * 0.78, 0.0, 1.0), 1.35) * env_h;
    let h_side = smoothstep(-0.08, 0.08, hp.x);
    let h_top = smoothstep(0.35, 0.42, p.y);
    var h_col = mix(c_magenta * 0.78, c_violet * 0.85, h_side);
    h_col = mix(h_col, mix(c_cyan * 0.72, c_sapphire * 0.95, h_side), h_top * 0.80);
    h_col = h_col + c_ice * (hc2.y * env_h * 0.56);
    col = col + h_col * (strand * 0.98);
    bloom_m = max(bloom_m, clamp(hc2.y * env_h * 0.28, 0.0, 0.42));
  }

  // ------------------------------------------------------------------
  // 2. DARK COSMIC TRANSLUCENT VESSEL (deep velvet glass + C1 normals!)
  // ------------------------------------------------------------------
  if (body_mask > 0.001) {
    let eps = 0.0045;
    let h_c = eval_relief_height(p);
    let h_x = eval_relief_height(p + vec2<f32>(eps, 0.0));
    let h_y = eval_relief_height(p + vec2<f32>(0.0, eps));
    let n = bm_safe_norm(vec3<f32>((h_c - h_x) / eps * 0.16, (h_c - h_y) / eps * 0.16, 1.0));
    let v_dir = vec3<f32>(0.0, 0.0, 1.0);
    let ndv = clamp(n.z, 0.0, 1.0);
    let fres = pow(1.0 - ndv, 3.2);
    let fres_sharp = pow(1.0 - ndv, 5.8);

    let p_in = p - n.xy * 0.022 + vec2<f32>(cam_sway * (1.0 - ndv * 0.45), 0.0);

    // Rich dark-space gas contrast inside the vessel
    let g_base = jwst_cloud(p_in, 0.4 + z_drift, 12.5);
    let g_mid  = jwst_cloud(p_in + vec2<f32>(0.055, -0.042), 1.9 + z_drift_c, 20.5);
    let g_warm = jwst_cloud(p_in - vec2<f32>(0.028, 0.075), 3.4 - z_drift, 18.5);
    let gas_dark = smoothstep(0.14, 0.72, g_base.x + g_mid.x * 0.55);

    var body_col = mix(c_obsidian, c_indigo * 1.10, gas_dark * 0.85);
    body_col = body_col + c_sapphire * (g_base.x * g_base.x * 0.42);

    // Noise-modulated anatomical nebula zones (NO smooth airbrushed round balls!)
    let left_cool = smoothstep(0.08, -0.13, p.x);
    let chest_l_cyan = exp(-dot((p - vec2<f32>(-0.048, 0.195)) / vec2<f32>(0.070, 0.062), (p - vec2<f32>(-0.048, 0.195)) / vec2<f32>(0.070, 0.062)));
    let abs_ember = exp(-dot((p - vec2<f32>(-0.006, 0.088)) / vec2<f32>(0.040, 0.056), (p - vec2<f32>(-0.006, 0.088)) / vec2<f32>(0.040, 0.056)));
    let td = p - vec2<f32>(-0.046, -0.130);
    let td_rot = vec2<f32>(td.x * 0.84 - td.y * 0.54, td.x * 0.54 + td.y * 0.84);
    let fg_thigh_fire = exp(-dot(td_rot / vec2<f32>(0.036, 0.086), td_rot / vec2<f32>(0.036, 0.086)));
    let fg_knee_gem = exp(-dot((p - vec2<f32>(-0.038, -0.228)) / vec2<f32>(0.021, 0.027), (p - vec2<f32>(-0.038, -0.228)) / vec2<f32>(0.021, 0.027)));
    let hip_cyan_zone = exp(-dot((p - vec2<f32>(0.036, -0.052)) / vec2<f32>(0.046, 0.044), (p - vec2<f32>(0.036, -0.052)) / vec2<f32>(0.046, 0.044)));
    let sh_l_cyan = exp(-dot((p - vec2<f32>(-0.095, 0.236)) / vec2<f32>(0.046, 0.040), (p - vec2<f32>(-0.095, 0.236)) / vec2<f32>(0.046, 0.040)));
    let sh_r_fire = exp(-dot((p - vec2<f32>( 0.092, 0.242)) / vec2<f32>(0.048, 0.040), (p - vec2<f32>( 0.092, 0.242)) / vec2<f32>(0.048, 0.040)));
    let l_bicep_cyan = exp(-dot((p - vec2<f32>(-0.155, 0.165)) / vec2<f32>(0.052, 0.046), (p - vec2<f32>(-0.155, 0.165)) / vec2<f32>(0.052, 0.046)));
    let r_fore_cyan = exp(-dot((p - vec2<f32>(0.212, 0.115)) / vec2<f32>(0.044, 0.034), (p - vec2<f32>(0.212, 0.115)) / vec2<f32>(0.044, 0.034)));
    let shin_violet = exp(-dot((p - vec2<f32>(-0.028, -0.320)) / vec2<f32>(0.036, 0.070), (p - vec2<f32>(-0.028, -0.320)) / vec2<f32>(0.036, 0.070)));

    body_col = body_col + mix(c_violet * 0.34, c_cyan * 0.42, left_cool) * (g_mid.x * g_mid.x * 0.85);
    body_col = body_col + c_magenta * (smoothstep(0.01, 0.16, p.x) * g_mid.x * 0.30 + shin_violet * g_base.x * 0.48);
    body_col = body_col + c_cyan * (
      sh_l_cyan * g_mid.x * 0.92 +
      chest_l_cyan * g_base.x * 0.56 +
      l_bicep_cyan * g_base.x * 0.62 +
      r_fore_cyan * g_mid.x * 0.72 +
      hip_cyan_zone * g_base.x * 1.15
    );
    body_col = body_col + mix(c_copper, c_amber, g_warm.x) * (
      sh_r_fire * g_warm.x * 1.18 +
      abs_ember * g_warm.x * 0.58 +
      fg_thigh_fire * (0.14 + 1.38 * g_warm.x)
    );
    body_col = body_col + mix(c_magenta * 0.85, c_amber * 0.92, g_warm.x) * fg_knee_gem * (0.20 + 0.82 * g_mid.y);

    // Subtle chiaroscuro anatomical lighting with silky C1 metaball normals
    let l_cyan = bm_safe_norm(vec3<f32>(-0.72, 0.50, 0.48));
    let l_warm = bm_safe_norm(vec3<f32>( 0.72, 0.52, 0.45));
    let l_chest = bm_safe_norm(vec3<f32>(0.0 - p.x, 0.20 - p.y, 0.18));
    let diff_l = pow(max(dot(n, l_cyan), 0.0), 2.8);
    let diff_r = pow(max(dot(n, l_warm), 0.0), 3.0);
    let chest_prox = exp(-dot(p - vec2<f32>(0.0, 0.20), p - vec2<f32>(0.0, 0.20)) * 38.0);
    let diff_c = max(dot(n, l_chest), 0.0) * chest_prox;

    let h_l = bm_safe_norm(l_cyan + v_dir);
    let h_r = bm_safe_norm(l_warm + v_dir);
    let spec_l = pow(max(dot(n, h_l), 0.0), 62.0);
    let spec_r = pow(max(dot(n, h_r), 0.0), 58.0);

    let rim_col = mix(
      mix(c_cyan * 0.50, c_violet * 0.42, smoothstep(-0.08, 0.14, p.x)),
      c_amber * 0.62,
      clamp(sh_r_fire + fg_thigh_fire * 0.85, 0.0, 1.0)
    );
    let rim_mod = 0.28 + 0.72 * gas_dark;
    body_col = body_col * (0.48 + 0.68 * clamp(h_c, 0.0, 1.05));
    body_col = body_col + c_cyan * (diff_l * 0.12 + spec_l * 0.26);
    body_col = body_col + c_amber * (diff_r * 0.095 + spec_r * 0.20) + c_gold * diff_c * 0.18;
    body_col = body_col + rim_col * (fres * 0.28 + fres_sharp * 0.50) * rim_mod;

    // Warm golden amber nestled inside dark translucent cupped palms (crisp splayed fingers!)
    let palm_l_d = length(p - vec2<f32>(-0.264, 0.068));
    let palm_r_d = length(p - vec2<f32>( 0.264, 0.070));
    let palm_glow = exp(-palm_l_d * palm_l_d * 4200.0) + exp(-palm_r_d * palm_r_d * 4200.0);
    body_col = body_col + c_amber * palm_glow * 0.58 + c_gold * (exp(-palm_l_d * palm_l_d * 18000.0) + exp(-palm_r_d * palm_r_d * 18000.0)) * 0.42;

    // Eerie pitch-dark obsidian shadowed face recess beneath crown galaxy
    let face_m = (p - vec2<f32>(0.0, 0.336)) / vec2<f32>(0.026, 0.033);
    let face_core = smoothstep(0.16, 0.82, exp(-dot(face_m, face_m)));
    body_col = mix(body_col, c_obsidian + c_indigo * fres_sharp * 0.40 + c_violet * fres * 0.08, face_core * 0.96);

    // Subtle cool micro-glint on top instep of foreground floating foot before dissolving into void
    let instep = exp(-dot((p - vec2<f32>(-0.026, -0.426)) / vec2<f32>(0.018, 0.018), (p - vec2<f32>(-0.026, -0.426)) / vec2<f32>(0.018, 0.018)));
    body_col = body_col + c_sapphire * instep * 0.16 * g_base.x;

    let skull_dissolve = smoothstep(0.388, 0.352, p.y);
    let foot_fade = smoothstep(-0.478, -0.370, p.y);
    let hand_edge = smoothstep(0.002, -0.005, body.d_hands);
    body_col = body_col * leg_depth_shade * mix(0.20, 1.0, foot_fade);

    let edge_soft = smoothstep(aa * 1.4, -0.005, d) * mix(0.84, 1.0, g_base.x);
    let body_alpha = clamp(body_mask * (0.46 + 0.54 * edge_soft) * skull_dissolve * mix(0.28, 1.0, foot_fade) * (1.0 - 0.10 * (1.0 - hand_edge)), 0.0, 0.98);
    // Deepen midtone shadows inside the glass vessel so stars, nebulae & spiral cores dazzle
    body_col = pow(max(body_col, vec3<f32>(0.0)), vec3<f32>(1.12)) * 0.78;
    col = mix(col, body_col, body_alpha);

    let inner_energy = g_mid.y * (sh_l_cyan + hip_cyan_zone) * 0.48 + g_warm.y * (fg_thigh_fire + sh_r_fire) * 0.56 + palm_glow * 0.30;
    bloom_m = max(bloom_m, clamp(body_alpha * inner_energy, 0.0, 0.56));
  }

  // ------------------------------------------------------------------
  // 3. TORN JWST FILAMENTARY NEBULA PLUMES (high-frequency feathery stardust!)
  // ------------------------------------------------------------------
  var plume_col = vec3<f32>(0.0);
  var plume_bloom = 0.0;
  let body_dim = mix(1.0, 0.62, body_mask);

  let ls_v = p - vec2<f32>(-0.120, 0.252);
  let ls_r = length(ls_v / vec2<f32>(0.128, 0.066));
  if (ls_r < 1.55) {
    let w = jwst_cloud(p, 1.1 + z_drift, 26.5);
    let env = plume_env(ls_r, w.x);
    let knot = exp(-dot(p - vec2<f32>(-0.094, 0.258), p - vec2<f32>(-0.094, 0.258)) * 2400.0) * (0.45 + 1.40 * w.x);
    plume_col = plume_col + mix(c_sapphire, c_cyan, w.x) * (w.x * env * 0.94 * body_dim) + c_ice * (knot * 0.92 + w.y * env * 0.38);
    plume_bloom = max(plume_bloom, knot * 0.62 + w.y * env * 0.32);
  }

  let rs_v = p - vec2<f32>(0.118, 0.262);
  let rs_r = length(rs_v / vec2<f32>(0.120, 0.080));
  if (rs_r < 1.55) {
    let w = jwst_cloud(p, 2.6 - z_drift, 27.0);
    let env = plume_env(rs_r, w.x);
    let knot = exp(-dot(p - vec2<f32>(0.088, 0.260), p - vec2<f32>(0.088, 0.260)) * 2300.0) * (0.45 + 1.40 * w.x);
    let pc = mix(c_magenta * 0.55 + c_copper * 0.78, c_amber, smoothstep(0.22, 0.88, w.x)) * (w.x * env * 0.98 * body_dim)
           + c_gold * (knot * 1.02 + w.y * env * 0.48);
    plume_col = plume_col + pc;
    plume_bloom = max(plume_bloom, knot * 0.68 + w.y * env * 0.38);
  }

  let le_v = p - vec2<f32>(-0.182, 0.168);
  let le_r = length(le_v / vec2<f32>(0.074, 0.056));
  if (le_r < 1.55) {
    let w = jwst_cloud(p, 3.3 + z_drift_c, 28.0);
    let env = plume_env(le_r, w.x);
    plume_col = plume_col + mix(c_violet, c_magenta, w.x) * (w.x * env * 0.78 * body_dim);
    plume_bloom = max(plume_bloom, w.y * env * 0.20);
  }

  let re_v = p - vec2<f32>(0.198, 0.142);
  let re_r = length(re_v / vec2<f32>(0.082, 0.058));
  if (re_r < 1.55) {
    let w = jwst_cloud(p, 4.1 + z_drift, 27.0);
    let env = plume_env(re_r, w.x);
    let knot = exp(-dot(p - vec2<f32>(0.212, 0.125), p - vec2<f32>(0.212, 0.125)) * 2600.0) * (0.42 + 1.38 * w.x);
    let col_mix = mix(c_magenta, c_cyan, smoothstep(0.06, -0.05, p.y - 0.155));
    plume_col = plume_col + col_mix * (w.x * env * 0.80 * body_dim) + c_ice * knot * 0.82;
    plume_bloom = max(plume_bloom, knot * 0.50 + w.y * env * 0.28);
  }

  // Signature blazing amber-copper diagonal slash across & off viewer-LEFT thigh (feathery stardust!)
  let lt_c = vec2<f32>(-0.086, -0.102);
  let lt_d = p - lt_c;
  let ca_t = cos(0.56);
  let sa_t = sin(0.56);
  let lt_rot = vec2<f32>(lt_d.x * ca_t - lt_d.y * sa_t, lt_d.x * sa_t + lt_d.y * ca_t);
  let lt_r = length(lt_rot / vec2<f32>(0.122, 0.056));
  if (lt_r < 1.55) {
    let w = jwst_cloud(p, 5.2 + z_drift, 28.0);
    let env = plume_env(lt_r, w.x);
    let hot = exp(-dot(p - vec2<f32>(-0.054, -0.122), p - vec2<f32>(-0.054, -0.122)) * 880.0) * (0.38 + 1.40 * w.x);
    let pc = mix(c_copper * 0.95, c_amber, smoothstep(0.24, 0.88, w.x + hot * 0.26)) * (w.x * env * 0.96)
           + c_gold * (w.y * env * 0.46 + hot * 0.44);
    plume_col = plume_col + pc;
    plume_bloom = max(plume_bloom, w.y * env * 0.36 + hot * 0.26);
  }

  let rh_v = p - vec2<f32>(0.092, -0.072);
  let rh_r = length(rh_v / vec2<f32>(0.118, 0.068));
  if (rh_r < 1.55) {
    let w = jwst_cloud(p, 6.0 - z_drift_c, 27.0);
    let env = plume_env(rh_r, w.x);
    let knot = exp(-dot(p - vec2<f32>(0.046, -0.048), p - vec2<f32>(0.046, -0.048)) * 1850.0) * (0.44 + 1.40 * w.x);
    let far_m = smoothstep(0.05, 0.16, p.x);
    let pc = mix(c_cyan, c_magenta, far_m) * (w.x * env * 0.90 * body_dim) + c_ice * knot * 0.84;
    plume_col = plume_col + pc;
    plume_bloom = max(plume_bloom, knot * 0.54 + w.y * env * 0.30);
  }

  let lc_v = p - vec2<f32>(-0.078, -0.258);
  let lc_r = length(lc_v / vec2<f32>(0.054, 0.088));
  if (lc_r < 1.55) {
    let w = jwst_cloud(p, 7.4 + z_drift, 28.5);
    let env = plume_env(lc_r, w.x);
    plume_col = plume_col + mix(c_violet, c_magenta * 0.85, w.x) * (w.x * env * 0.68 * body_dim);
    plume_bloom = max(plume_bloom, w.y * env * 0.14);
  }

  let fl_r = length((p - vec2<f32>(-0.326, 0.066)) / vec2<f32>(0.036, 0.018));
  let fr_r = length((p - vec2<f32>( 0.326, 0.068)) / vec2<f32>(0.036, 0.018));
  if (min(fl_r, fr_r) < 1.45) {
    let we = jwst_cloud(p, 8.2 + z_drift, 32.0);
    plume_col = plume_col + c_amber * (plume_env(fl_r, we.x) + plume_env(fr_r, we.x)) * we.x * 0.26;
  }

  let edge_fade = smoothstep(0.43, 0.32, abs(p.x)) * smoothstep(0.48, 0.39, abs(p.y));
  col = col + plume_col * edge_fade;
  bloom_m = max(bloom_m, plume_bloom * edge_fade);

  // ------------------------------------------------------------------
  // 4. TWIN COUNTER-ROTATING SPIRAL GALAXIES (Crown + Sternum)
  // ------------------------------------------------------------------
  let head_gal = eval_spiral_galaxy(
    p,
    vec2<f32>(0.002, 0.382),
    0.058,
    0.20,
    0.78,
    phase * 1.0,
    2.0,
    3.85,
    z_drift,
    vec3<f32>(5.4, 5.2, 5.6),
    c_gold * 0.88 + c_ice * 0.30,
    c_cyan * 0.94 + c_violet * 0.40,
    c_magenta * 0.85
  );
  col = col + head_gal.rgb;
  bloom_m = max(bloom_m, head_gal.a * 0.95);

  let chest_gal = eval_spiral_galaxy(
    p,
    vec2<f32>(0.001, 0.200),
    0.068,
    -0.16,
    0.66,
    -phase * 1.0,
    2.0,
    4.10,
    z_drift_c + 1.5,
    vec3<f32>(5.6, 4.9, 3.6),
    c_gold * 1.08,
    c_amber * 0.82 + c_cyan * 0.34,
    c_sapphire * 0.72
  );
  col = col + chest_gal.rgb * (0.22 + 0.78 * body_mask);
  bloom_m = max(bloom_m, chest_gal.a * (0.22 + 0.78 * body_mask));

  let pl_d = length(p - vec2<f32>(-0.264, 0.068));
  let pr_d = length(p - vec2<f32>( 0.264, 0.070));
  let palm_sp = exp(-pl_d * pl_d * 20000.0) + exp(-pr_d * pr_d * 20000.0);
  col = col + c_ivory * palm_sp * 0.48;
  bloom_m = max(bloom_m, clamp(palm_sp * 0.72, 0.0, 0.82));

  var fo: FragOut;
  fo.color = vec4<f32>(max(col, vec3<f32>(0.0)), 1.0);
  fo.mask = clamp(bloom_m, 0.0, 1.0);
  return fo;
}

// =====================================================================
// PASS 2: INSTANCED STARFIELD, EMBERS, ORBITAL KNOTS & DIFFRACTION STARS
// =====================================================================
@group(0) @binding(1) var<storage, read> star_data: array<vec4<f32>>;

struct StarVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) col_int: vec4<f32>,
  @location(2) kind_tw: vec2<f32>,
};

@vertex
fn vs_stars(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> StarVsOut {
  let corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0),
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0,  1.0),
    vec2<f32>(-1.0,  1.0)
  );
  let c = corners[vid];
  let s0 = star_data[iid * 2u];
  let s1 = star_data[iid * 2u + 1u];

  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let aspect = res / min_d;
  let t = u.u0.x * max(u.u1.x, 0.0);
  let phase = t * (BM_TAU / LOOP_T);

  let kind = s0.w;
  var center = s0.xy;
  let tw_seed = fract(s0.w) * BM_TAU;
  var tw = 0.72 + 0.28 * sin(phase * 2.0 + tw_seed);
  if (kind >= 1.0 && kind < 2.0) {
    let drift = sin(phase + tw_seed) * 0.0040;
    center = center + vec2<f32>(cos(tw_seed), sin(tw_seed)) * drift + vec2<f32>(0.0, sin(phase) * 0.0038);
    tw = 0.65 + 0.35 * sin(phase * 3.0 + tw_seed * 2.0);
  } else if (kind >= 2.0 && kind < 3.0) {
    let hc = vec2<f32>(0.002, 0.382);
    let q = center - hc;
    let ang = phase * 0.50;
    let ca = cos(ang);
    let sa = sin(ang);
    center = hc + vec2<f32>(q.x * ca - q.y * sa, q.x * sa + q.y * ca) + vec2<f32>(0.0, sin(phase) * 0.0038);
  } else if (kind >= 3.0 && kind < 4.0) {
    let cc = vec2<f32>(0.001, 0.200);
    let q = center - cc;
    let ang = -phase * 0.50;
    let ca = cos(ang);
    let sa = sin(ang);
    center = cc + vec2<f32>(q.x * ca - q.y * sa * 1.45, (q.x * sa + q.y * ca) * 0.69) + vec2<f32>(0.0, sin(phase) * 0.0038);
  } else if (kind >= 4.0) {
    tw = 0.80 + 0.20 * sin(phase + tw_seed);
  } else {
    center.y = center.y + sin(phase) * 0.0032;
  }

  let world_p = center + c * s0.z;
  let ndc = vec2<f32>(world_p.x / aspect.x * 2.0, world_p.y / aspect.y * 2.0);

  var out: StarVsOut;
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.local = c;
  out.col_int = vec4<f32>(s1.rgb, s1.w * tw);
  out.kind_tw = vec2<f32>(kind, tw);
  return out;
}

@fragment
fn fs_stars(in: StarVsOut) -> FragOut {
  let q = in.local;
  let r = length(q);
  var alpha = 0.0;
  var core = 0.0;
  if (in.kind_tw.x >= 4.0) {
    let pin = exp(-r * r * 120.0);
    let halo = exp(-r * r * 18.0) * 0.18;
    let sx = exp(-abs(q.y) * 44.0) * exp(-abs(q.x) * 3.2);
    let sy = exp(-abs(q.x) * 44.0) * exp(-abs(q.y) * 3.2);
    alpha = clamp(pin + halo + (sx + sy) * 0.50, 0.0, 1.5);
    core = clamp(pin + (sx + sy) * 0.15, 0.0, 0.85);
  } else {
    let pin = exp(-r * r * 20.0);
    let crisp = exp(-r * r * 6.5) * 0.16;
    alpha = clamp(pin + crisp, 0.0, 1.15);
    core = clamp(pin * 0.85, 0.0, 0.85);
  }
  let intensity = in.col_int.w * alpha;
  var fo: FragOut;
  fo.color = vec4<f32>(in.col_int.rgb * intensity, 0.0);
  fo.mask = clamp(core * in.col_int.w * 0.24, 0.0, 0.68);
  return fo;
}
