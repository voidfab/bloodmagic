// SPDX-License-Identifier: MIT
// Study 39 — prismatic_drift_form (CD-39):
// Wind-sheared ethereal human silhouette emerging from velvety matte charcoal-obsidian void,
// shearing strictly down-right (~43 deg) via causal directional wake convolution into feathery
// icy-white gossamer fibers, blush-rose chest core, and vivid spectral thin-film prism shards.
// Pipeline:
//   1) fs_smoke (half-res): matte filmic charcoal-obsidian void + subtle slate atmospheric drift
//   2) fs_main  (full-res MRT rgba16float + r8unorm bloom mask): sculpted dark-core SDF figure,
//      causal 7-tap wind-wake convolution, wind-dissolved skeletal left hand, broken silk ribbons,
//      high-contrast spectral fracture shards
//   3) vs_prism/fs_prism (full-res MRT instanced quads): razor-sharp prismatic flecks & light needles

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var u_samp: sampler;
@group(0) @binding(2) var smoke_tex: texture_2d<f32>;

struct PrismShard {
  // anchor_uv.xy, dir_angle_offset, speed_cycles (integer for seamless loop)
  a: vec4<f32>,
  // len_p, wid_p, phase_01, hue_base
  b: vec4<f32>,
  // drift_dist, intensity, bloom_w, kind (0=prism shard, 1=white light needle, 2=micro fleck)
  c: vec4<f32>,
};

@group(0) @binding(3) var<storage, read> shards: array<PrismShard>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct FragOut {
  @location(0) color: vec4<f32>,
  @location(1) bloom_mask: f32,
};

struct PrismVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) quad: vec2<f32>,
  @location(1) shard_info: vec4<f32>, // hue_base, intensity, bloom_w, kind
  @location(2) extra: vec4<f32>,      // env_alpha, disp_shift, seed, aspect
};

const REF_ASPECT: f32 = 0.56269;
const LOOP_T: f32 = 4.8;
const SHEAR_ANG: f32 = 0.742; // ~42.5 deg downward-right in isotropic space

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / max(k, 1e-5);
  return min(a, b) - h * h * k * 0.25;
}

fn rot2(a: f32) -> mat2x2<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat2x2<f32>(vec2<f32>(c, s), vec2<f32>(-s, c));
}

fn uv_to_p(uv_pt: vec2<f32>) -> vec2<f32> {
  return (uv_pt - vec2<f32>(0.5)) * vec2<f32>(REF_ASPECT, 1.0);
}

fn sd_segment_taper(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, ra: f32, rb: f32) -> vec2<f32> {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-7), 0.0, 1.0);
  let r = mix(ra, rb, h);
  return vec2<f32>(length(pa - ba * h) - r, h);
}

fn sd_ellipse_rot(p: vec2<f32>, ctr: vec2<f32>, rad: vec2<f32>, ang: f32) -> f32 {
  let q = rot2(-ang) * (p - ctr);
  let k0 = length(q / rad);
  let k1 = length(q / (rad * rad));
  return select(0.0, k0 * (k0 - 1.0) / max(k1, 1e-6), k0 > 1e-6);
}

// High-saturation CIE-inspired prism dispersion ramp tuned for AgX Punchy.
// Weighted so scarlet, coral-amber, emerald, ice-cyan, and hot rose-magenta all shine vividly.
fn spectral_prism(x_in: f32) -> vec3<f32> {
  let x = fract(x_in);
  let c0 = vec3<f32>(1.00, 0.04, 0.04); // deep scarlet-crimson
  let c1 = vec3<f32>(1.00, 0.36, 0.02); // molten amber-orange
  let c2 = vec3<f32>(0.88, 0.96, 0.06); // luminous gold-lime
  let c3 = vec3<f32>(0.04, 0.95, 0.44); // jewel emerald
  let c4 = vec3<f32>(0.04, 0.86, 1.00); // blazing ice cyan
  let c5 = vec3<f32>(0.42, 0.16, 1.00); // electric violet
  let c6 = vec3<f32>(1.00, 0.06, 0.54); // hot rose magenta
  if (x < 0.18) { return mix(c0, c1, x / 0.18); }
  if (x < 0.28) { return mix(c1, c2, (x - 0.18) / 0.10); }
  if (x < 0.44) { return mix(c2, c3, (x - 0.28) / 0.16); }
  if (x < 0.62) { return mix(c3, c4, (x - 0.44) / 0.18); }
  if (x < 0.76) { return mix(c4, c5, (x - 0.62) / 0.14); }
  if (x < 0.90) { return mix(c5, c6, (x - 0.76) / 0.14); }
  return mix(c6, c0, (x - 0.90) / 0.10);
}

// Axis-locked anisotropic ridged noise — every octave stays strictly aligned with wind shear.
fn streak_ridge3(q_in: vec3<f32>) -> f32 {
  var q = q_in;
  var acc = 0.0;
  var amp = 0.56;
  var norm = 0.0;
  for (var i = 0; i < 3; i = i + 1) {
    let n = bm_vnoise3(q) * 2.0 - 1.0;
    let r = 1.0 - abs(n);
    acc = acc + amp * r * r;
    norm = norm + amp;
    q = vec3<f32>(q.x * 1.95 + 3.7, q.y * 2.18 + 9.3, q.z * 1.65 + 2.1);
    amp = amp * 0.48;
  }
  return acc / max(norm, 1e-5);
}

fn streak_fbm3(q_in: vec3<f32>) -> f32 {
  var q = q_in;
  var acc = 0.0;
  var amp = 0.54;
  var norm = 0.0;
  for (var i = 0; i < 3; i = i + 1) {
    acc = acc + amp * bm_vnoise3(q);
    norm = norm + amp;
    q = vec3<f32>(q.x * 1.88 + 5.1, q.y * 2.12 + 11.4, q.z * 1.55 + 1.9);
    amp = amp * 0.46;
  }
  return acc / max(norm, 1e-5);
}

fn cyclic_streak(s_uv: vec2<f32>, freq: vec2<f32>, phase01: f32, travel: f32, z_off: f32) -> f32 {
  let p0 = fract(phase01);
  let p1 = fract(phase01 + 0.5);
  let w0 = 1.0 - abs(p0 * 2.0 - 1.0);
  let q0 = vec3<f32>((s_uv.x - p0 * travel) * freq.x, s_uv.y * freq.y, z_off + sin(p0 * BM_TAU) * 0.10);
  let q1 = vec3<f32>((s_uv.x - p1 * travel) * freq.x, s_uv.y * freq.y, z_off + 13.7 + sin(p1 * BM_TAU) * 0.10);
  return mix(streak_ridge3(q1), streak_ridge3(q0), w0);
}

fn cyclic_fbm(s_uv: vec2<f32>, freq: vec2<f32>, phase01: f32, travel: f32, z_off: f32) -> f32 {
  let p0 = fract(phase01);
  let p1 = fract(phase01 + 0.5);
  let w0 = 1.0 - abs(p0 * 2.0 - 1.0);
  let q0 = vec3<f32>((s_uv.x - p0 * travel) * freq.x, s_uv.y * freq.y, z_off + cos(p0 * BM_TAU) * 0.10);
  let q1 = vec3<f32>((s_uv.x - p1 * travel) * freq.x, s_uv.y * freq.y, z_off + 9.3 + cos(p1 * BM_TAU) * 0.10);
  return mix(streak_fbm3(q1), streak_fbm3(q0), w0);
}

// Fast silhouette SDF for causal up-left wind-wake taps (head + torso + legs, no hand fingers).
fn eval_wake_core(p: vec2<f32>, sh_off: vec2<f32>, breath: f32, head_nod: f32) -> vec3<f32> {
  let head_ctr = uv_to_p(vec2<f32>(0.496, 0.148)) + sh_off * 1.1;
  let d_h = sd_ellipse_rot(p, head_ctr + vec2<f32>(0.002, -0.005), vec2<f32>(0.045, 0.056), 0.34 + head_nod);
  let d_clav = sd_segment_taper(
    p,
    uv_to_p(vec2<f32>(0.215, 0.282)) + sh_off * 0.9 + vec2<f32>(-breath * 0.4, -breath * 0.2),
    uv_to_p(vec2<f32>(0.585, 0.276)) + sh_off * 0.9 + vec2<f32>(breath * 0.5, 0.0),
    0.036,
    0.048
  ).x;
  let d_rib = sd_ellipse_rot(p, uv_to_p(vec2<f32>(0.430, 0.375)) + sh_off * 0.7, vec2<f32>(0.078 + breath, 0.112), 0.36);
  let d_waist = sd_segment_taper(
    p,
    uv_to_p(vec2<f32>(0.445, 0.445)) + sh_off * 0.55,
    uv_to_p(vec2<f32>(0.595, 0.680)) + sh_off * 0.25,
    0.068,
    0.070
  ).x;
  let d_leg = sd_segment_taper(
    p,
    uv_to_p(vec2<f32>(0.580, 0.640)) + sh_off * 0.22,
    uv_to_p(vec2<f32>(0.775, 0.960)),
    0.066,
    0.034
  ).x;
  let d_torso = smin(smin(d_clav, d_rib, 0.040), d_waist, 0.044);
  return vec3<f32>(d_h, d_torso, d_leg);
}

struct FigSdf {
  d_head: f32,
  d_neck: f32,
  d_body: f32,
  d_arm: f32,
  d_hand: f32,
  d_legs: f32,
  d_all: f32,
  head_ctr: vec2<f32>,
};

fn eval_figure(p: vec2<f32>, cyc: f32) -> FigSdf {
  let sway_x = sin(cyc) * 0.0036;
  let sway_y = cos(cyc) * 0.0020;
  let breath = sin(cyc) * 0.0026;
  let head_nod = sin(cyc + 0.35) * 0.015;
  let hand_sway = vec2<f32>(sin(cyc + 0.85) * 0.0026, cos(cyc + 0.85) * 0.0018);
  let sh_off = vec2<f32>(sway_x, sway_y);

  // Tilted dark-faced head cranium & jaw
  let head_ctr = uv_to_p(vec2<f32>(0.496, 0.148)) + sh_off * 1.1;
  let d_cranium = sd_ellipse_rot(p, head_ctr + vec2<f32>(0.002, -0.006), vec2<f32>(0.046, 0.058), 0.35 + head_nod);
  let d_jaw = sd_ellipse_rot(p, head_ctr + vec2<f32>(-0.009, 0.022), vec2<f32>(0.033, 0.039), 0.24 + head_nod);
  let d_head = smin(d_cranium, d_jaw, 0.020);

  let d_neck = sd_segment_taper(
    p,
    uv_to_p(vec2<f32>(0.486, 0.205)) + sh_off,
    uv_to_p(vec2<f32>(0.456, 0.262)) + sh_off * 0.85,
    0.022,
    0.032
  ).x;

  let l_sh = uv_to_p(vec2<f32>(0.205, 0.282)) + sh_off * 0.9 + vec2<f32>(-breath * 0.5, -breath * 0.3);
  let r_sh = uv_to_p(vec2<f32>(0.585, 0.276)) + sh_off * 0.9 + vec2<f32>(breath * 0.6, 0.0);
  let d_clav = sd_segment_taper(p, l_sh, r_sh, 0.036, 0.048).x;
  let d_rib = sd_ellipse_rot(p, uv_to_p(vec2<f32>(0.430, 0.375)) + sh_off * 0.7, vec2<f32>(0.080 + breath, 0.114), 0.36);
  let d_waist = sd_segment_taper(
    p,
    uv_to_p(vec2<f32>(0.440, 0.445)) + sh_off * 0.55,
    uv_to_p(vec2<f32>(0.585, 0.675)) + sh_off * 0.25,
    0.072,
    0.076
  ).x;
  let d_body = smin(smin(smin(d_clav, d_rib, 0.044), d_waist, 0.046), d_neck, 0.030);

  let d_leg_l = sd_segment_taper(
    p,
    uv_to_p(vec2<f32>(0.535, 0.650)) + sh_off * 0.22,
    uv_to_p(vec2<f32>(0.685, 0.985)),
    0.052,
    0.026
  ).x;
  let d_leg_r = sd_segment_taper(
    p,
    uv_to_p(vec2<f32>(0.655, 0.640)) + sh_off * 0.22,
    uv_to_p(vec2<f32>(0.855, 0.985)),
    0.048,
    0.024
  ).x;
  let d_legs = smin(d_leg_l, d_leg_r, 0.024);

  // Hanging left arm tucked gracefully closer to torso (matching ref stance!)
  let l_elbow = uv_to_p(vec2<f32>(0.132, 0.448)) + sh_off * 0.65 + hand_sway * 0.5;
  let l_wrist = uv_to_p(vec2<f32>(0.194, 0.592)) + sh_off * 0.45 + hand_sway;
  let d_uarm = sd_segment_taper(p, uv_to_p(vec2<f32>(0.172, 0.312)) + sh_off * 0.85, l_elbow, 0.027, 0.019).x;
  let d_farm = sd_segment_taper(p, l_elbow, l_wrist, 0.018, 0.010).x;
  let d_arm = smin(d_uarm, d_farm, 0.016);

  // Delicate narrow skeletal hand — organic tapered palm & thin curved fingers (NO cartoonish outlines!)
  let palm_knuck = l_wrist + vec2<f32>(0.022, 0.036);
  var d_hand = sd_segment_taper(p, l_wrist, palm_knuck, 0.0068, 0.0085).x;
  // Thumb (gentle curve right-down)
  let th_a = l_wrist + vec2<f32>(0.012, 0.014);
  let th_b = l_wrist + vec2<f32>(0.032, 0.032);
  let th_c = l_wrist + vec2<f32>(0.046, 0.056);
  d_hand = min(d_hand, smin(sd_segment_taper(p, th_a, th_b, 0.0028, 0.0020).x, sd_segment_taper(p, th_b, th_c, 0.0020, 0.0010).x, 0.0015));
  // Index
  let ix_a = palm_knuck + vec2<f32>(0.009, -0.002);
  let ix_b = palm_knuck + vec2<f32>(0.026, 0.026);
  let ix_c = palm_knuck + vec2<f32>(0.039, 0.052);
  d_hand = min(d_hand, smin(sd_segment_taper(p, ix_a, ix_b, 0.0024, 0.0017).x, sd_segment_taper(p, ix_b, ix_c, 0.0017, 0.0009).x, 0.0012));
  // Middle
  let md_a = palm_knuck + vec2<f32>(0.002, 0.002);
  let md_b = palm_knuck + vec2<f32>(0.016, 0.036);
  let md_c = palm_knuck + vec2<f32>(0.029, 0.068);
  d_hand = min(d_hand, smin(sd_segment_taper(p, md_a, md_b, 0.0024, 0.0017).x, sd_segment_taper(p, md_b, md_c, 0.0017, 0.0009).x, 0.0012));
  // Ring
  let rg_a = palm_knuck + vec2<f32>(-0.005, 0.003);
  let rg_b = palm_knuck + vec2<f32>(0.007, 0.033);
  let rg_c = palm_knuck + vec2<f32>(0.018, 0.061);
  d_hand = min(d_hand, smin(sd_segment_taper(p, rg_a, rg_b, 0.0021, 0.0015).x, sd_segment_taper(p, rg_b, rg_c, 0.0015, 0.0008).x, 0.0012));
  // Pinky
  let pk_a = palm_knuck + vec2<f32>(-0.012, -0.001);
  let pk_b = palm_knuck + vec2<f32>(-0.004, 0.025);
  let pk_c = palm_knuck + vec2<f32>(0.003, 0.047);
  d_hand = min(d_hand, smin(sd_segment_taper(p, pk_a, pk_b, 0.0018, 0.0013).x, sd_segment_taper(p, pk_b, pk_c, 0.0013, 0.0007).x, 0.0010));

  let d_all = min(min(smin(d_body, d_legs, 0.040), d_head), min(d_arm, d_hand));

  var out: FigSdf;
  out.d_head = d_head;
  out.d_neck = d_neck;
  out.d_body = d_body;
  out.d_arm = d_arm;
  out.d_hand = d_hand;
  out.d_legs = d_legs;
  out.d_all = d_all;
  out.head_ctr = head_ctr;
  return out;
}

// Pass 0 (half-res): velvety gallery-print matte charcoal-obsidian void with subtle slate lift upper-right.
@fragment
fn fs_smoke(in: VsOut) -> @location(0) vec4<f32> {
  let uv = in.uv;
  let t = u.u0.x * max(u.u1.x, 0.0);
  let phase01 = t / LOOP_T;
  let p = (uv - vec2<f32>(0.5)) * vec2<f32>(REF_ASPECT, 1.0);
  let s_uv = rot2(-SHEAR_ANG) * p;

  let haze_a = cyclic_fbm(s_uv, vec2<f32>(2.2, 4.2), phase01, 0.35, 1.3);
  let haze_b = cyclic_fbm(s_uv + vec2<f32>(0.15, -0.07), vec2<f32>(3.8, 7.6), phase01, 0.65, 4.9);

  // Calibrated for AgX Punchy (maps to matte archival charcoal #101113 bottom-left -> #1d2024 upper-right)
  let lower_left = smoothstep(0.05, 0.68, (0.48 - uv.x) + (uv.y - 0.42) * 0.85);
  let upper_right = smoothstep(0.28, 0.96, uv.x * 0.72 + (0.72 - uv.y) * 0.38);
  let right_puff_d = sd_segment_taper(p, uv_to_p(vec2<f32>(0.48, 0.28)), uv_to_p(vec2<f32>(0.99, 0.62)), 0.068, 0.145).x;
  let right_puff = exp(-max(right_puff_d, 0.0) * 11.5) * (0.50 + 0.50 * haze_b);

  let deep_obs = vec3<f32>(0.0108, 0.0114, 0.0126);
  let char_mid = vec3<f32>(0.0175, 0.0185, 0.0205);
  let char_hi  = vec3<f32>(0.0275, 0.0298, 0.0335);

  var bg = mix(char_mid, deep_obs, lower_left * 0.86);
  bg = mix(bg, char_hi, upper_right * 0.48 * (0.68 + 0.32 * haze_a));
  bg = bg + vec3<f32>(0.016, 0.018, 0.022) * right_puff * (0.45 + 0.55 * haze_a);

  return vec4<f32>(bg, 1.0);
}

// Pass 1 (full-res MRT): causal wind-sheared ghostly human form with pure clean matte void outside wake.
@fragment
fn fs_main(in: VsOut) -> FragOut {
  let uv = in.uv;
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let t = u.u0.x * max(u.u1.x, 0.0);
  let phase01 = t / LOOP_T;
  let cyc = phase01 * BM_TAU;

  let p = (uv - vec2<f32>(0.5)) * vec2<f32>(aspect, 1.0);
  let bg = textureSampleLevel(smoke_tex, u_samp, uv, 0.0).rgb;

  let sway = vec2<f32>(sin(cyc) * 0.0036, cos(cyc) * 0.0020);
  let breath = sin(cyc) * 0.0026;
  let head_nod = sin(cyc + 0.35) * 0.015;
  let fig = eval_figure(p, cyc);

  // Subtle organic angle splay (upper crest ~41 deg, lower wake ~47 deg)
  let splay_ang = SHEAR_ANG + (uv.y - 0.34) * 0.095;
  let s_uv = rot2(-splay_ang) * p;
  let shear_v = vec2<f32>(cos(splay_ang), sin(splay_ang));

  // Gentle organic waviness & lane breakup so fibers read as smoky drifting light mist (not ruled metal plate).
  let perp_wobble = (cyclic_fbm(s_uv, vec2<f32>(2.3, 5.0), phase01, 0.35, 2.7) - 0.5) * 0.0046;
  let sw = vec2<f32>(s_uv.x, s_uv.y + perp_wobble);

  let lane_jitter = cyclic_fbm(sw, vec2<f32>(1.8, 22.0), phase01, 0.25, 19.1) * 0.072;
  let sw_br = vec2<f32>(sw.x + lane_jitter, sw.y);

  // Multi-scale spatial mist patches break uniform sheets into luminous gusts & smoky dark pockets!
  let mist_patch_lo = cyclic_fbm(p * vec2<f32>(1.0, 1.0), vec2<f32>(5.2, 5.8), phase01, 0.28, 31.4);
  let mist_patch_hi = cyclic_fbm(sw, vec2<f32>(4.6, 11.5), phase01, 0.55, 42.1);
  let mist_gust = mix(0.18, 1.08, smoothstep(0.26, 0.78, mist_patch_lo * 0.58 + mist_patch_hi * 0.42));
  let smoky_pocket = smoothstep(0.24, 0.76, mist_patch_hi);

  let fib_broad = cyclic_fbm(sw, vec2<f32>(2.4, 15.5), phase01, 0.60, 0.7);
  let fib_med   = cyclic_streak(sw_br, vec2<f32>(5.4, 42.0), phase01, 1.25, 3.3);
  let fib_fine  = cyclic_streak(sw_br + vec2<f32>(0.02, 0.003), vec2<f32>(8.2, 92.0), phase01, 1.75, 8.2);
  let fib_silk  = (smoothstep(0.30, 0.88, fib_med) * 0.58 + smoothstep(0.48, 0.96, fib_fine) * 0.52) * mist_gust;
  let fib_needle = pow(clamp(fib_fine, 0.0, 1.0), 4.8) * smoothstep(0.36, 0.84, mist_patch_lo * 0.5 + fib_med * 0.5);

  // CAUSAL 12-TAP LINEAR UP-LEFT WAKE CONVOLUTION (step < shoulder radius -> ZERO scalloped bumps!):
  var wake_head = 0.0;
  var wake_torso = 0.0;
  var wake_leg = 0.0;
  let max_wake = 0.30;
  for (var k = 0; k < 12; k = k + 1) {
    let f = f32(k) / 11.0;
    let dist_k = f * max_wake;
    let wt = eval_wake_core(p - shear_v * dist_k, sway, breath, head_nod);
    let decay_h = exp(-f * 5.2);
    let decay_t = exp(-f * 1.48);
    let decay_l = exp(-f * 2.15);
    let cov_h = 1.0 - smoothstep(-0.008, 0.020, wt.x);
    let cov_t = 1.0 - smoothstep(-0.010, 0.026, wt.y);
    let cov_l = 1.0 - smoothstep(-0.008, 0.024, wt.z);
    wake_head  = max(wake_head,  cov_h * decay_h);
    wake_torso = max(wake_torso, cov_t * decay_t);
    wake_leg   = max(wake_leg,   cov_l * decay_l);
  }
  // Feather outer wake edges using smoky gusts + silk streaks so silhouettes dissolve like drifting vapor!
  let edge_feather = (0.28 + 0.72 * smoothstep(0.20, 0.84, fib_med * 0.50 + fib_broad * 0.50)) * mix(0.45, 1.05, smoky_pocket);
  let bot_dissolve = 1.0 - smoothstep(0.76, 1.00, uv.y) * 0.72;
  let wake_all = clamp(max(wake_torso, wake_leg * 0.84), 0.0, 1.0) * bot_dissolve;

  // Tight anatomical interior masks
  let head_in = 1.0 - smoothstep(-0.004, 0.012, fig.d_head);
  let neck_in = 1.0 - smoothstep(-0.004, 0.016, fig.d_neck);
  let body_in = 1.0 - smoothstep(-0.014, 0.022, min(fig.d_body, fig.d_legs));
  let arm_in  = 1.0 - smoothstep(-0.004, 0.012, fig.d_arm);
  let hand_in = 1.0 - smoothstep(-0.001, 0.0028, fig.d_hand);

  // Dark velvety silhouette core + translucent smoky charcoal-blue body veil (eliminates abrupt black trench!)
  let dark_core = vec3<f32>(0.0110, 0.0116, 0.0128);
  let dark_smoke = vec3<f32>(0.036, 0.042, 0.056) * (0.42 + 0.58 * fib_broad) * mix(0.72, 1.18, smoky_pocket);

  var col = bg;
  col = mix(col, dark_core, head_in * 0.84);
  col = mix(col, mix(dark_core * 1.1, dark_smoke * 0.85, 0.45), neck_in * 0.65);
  col = mix(col, mix(dark_core * 1.25, dark_smoke, smoothstep(0.18, 0.68, uv.x + 0.16 - uv.y * 0.28)), body_in * 0.68 * bot_dissolve);
  col = mix(col, dark_core * 1.18, arm_in * 0.78);
  col = mix(col, dark_core * 1.12, hand_in * 0.55);

  // Soft wispy charcoal-blue / faint iridescent bridge filling the gap between hanging left arm, lower torso & legs
  let bridge_d = sd_segment_taper(p, uv_to_p(vec2<f32>(0.21, 0.42)), uv_to_p(vec2<f32>(0.64, 0.86)), 0.068, 0.088).x;
  let bridge_mist = exp(-max(bridge_d, 0.0) * 18.0) * (0.36 + 0.64 * fib_broad) * mix(0.55, 1.10, smoky_pocket) * bot_dissolve;
  let bridge_tint = mix(vec3<f32>(0.032, 0.040, 0.058), vec3<f32>(0.062, 0.044, 0.072), smoothstep(0.42, 0.72, mist_patch_lo));
  col = col + bridge_tint * (bridge_mist * 1.15);
  col = col + mix(vec3<f32>(0.055, 0.085, 0.120), vec3<f32>(0.110, 0.055, 0.095), fib_med) * (bridge_mist * fib_med * 0.36);

  // ---- Zone 1: Haunting Head Crown Crest (smoothly wrapped around skull, zero sharp cap notch!) ----
  let hl = p - fig.head_ctr;
  let crown_top = smoothstep(0.024, -0.042, hl.y + hl.x * 0.22 + (fib_broad - 0.5) * 0.012);
  let crown_curve = smoothstep(-0.046, -0.002, hl.x + hl.y * 0.18);
  let crown_env = (head_in * crown_top + wake_head * edge_feather * smoothstep(0.018, -0.044, hl.y) * 0.78) * crown_curve;
  let head_face_mask = smoothstep(-0.002, 0.036, hl.y - hl.x * 0.22) * head_in;
  let head_rim = exp(-abs(fig.d_head) * 130.0) * (1.0 - smoothstep(0.003, 0.016, fig.d_head));
  let head_crest = crown_env * (0.42 + 0.76 * fib_silk + 0.65 * fib_needle) * (1.0 - head_face_mask * 0.80);
  // Soft pearlescent cyan-slate halo gently fading tilted skull into atmospheric mist
  let crown_halo = exp(-length((hl - vec2<f32>(0.004, -0.032)) * vec2<f32>(0.95, 1.25)) * 22.0) * 0.34;
  let neck_smoke = neck_in * smoothstep(0.18, 0.28, uv.y) * (0.35 + 0.65 * fib_broad) * 0.26;

  // ---- Zone 2: Softly Curved Left Shoulder & Translucent Pearlescent Slate-Rose Chest Core ----
  let lsh_edge = smoothstep(0.17, 0.25, uv.x) * (1.0 - smoothstep(0.45, 0.58, uv.x));
  // Gentle curved clavicle dipping softly down-left into deltoid (eliminates flat horizontal plateau!)
  let lsh_d = sd_segment_taper(p, uv_to_p(vec2<f32>(0.228, 0.292)), uv_to_p(vec2<f32>(0.450, 0.278)), 0.020, 0.038).x;
  let lsh_crest = exp(-max(lsh_d, 0.0) * 36.0) * lsh_edge * mix(0.42, 1.0, smoky_pocket) * (0.40 + 0.76 * fib_silk + 0.58 * fib_needle);

  let chest_d = sd_segment_taper(p, uv_to_p(vec2<f32>(0.265, 0.292)), uv_to_p(vec2<f32>(0.640, 0.420)), 0.048, 0.068).x;
  let chest_core = exp(-max(chest_d, 0.0) * 20.0) * wake_torso;

  // ---- Zone 3: Smoky Feathery Right Wing / Arm Mist (broken into luminous gusts, NOT white barcode!) ----
  let right_feather = wake_torso * edge_feather * smoothstep(0.42, 0.62, uv.x);
  let wing_gust = (0.20 + 0.80 * smoothstep(0.24, 0.84, mist_patch_lo * 0.45 + fib_broad * 0.35 + fib_med * 0.20));
  let wing_env = right_feather * wing_gust * smoothstep(0.20, 0.30, uv.y);

  // Soft trailing haze behind waist/hips/legs merging seamlessly with lower-left body bridge
  let trail_env = wake_leg * edge_feather * smoothstep(0.36, 0.68, uv.x) * (0.26 + 0.74 * fib_broad) * bot_dissolve * 0.78;

  // Subtle translucent slate interior attenuation (softened from 0.72 -> 0.34 to avoid abrupt dark trench!)
  let torso_dark_pocket = body_in * smoothstep(0.38, 0.56, uv.y) * smoothstep(0.72, 0.38, uv.x);

  // Calibrated peak energy (~0.58x cd5 on broad sheet) so vivid prism shards shine straight through chest & shoulder!
  let mist_raw =
    chest_core * (0.34 + 0.68 * fib_silk + 0.22 * fib_broad * mist_gust) +
    lsh_crest * 0.76 +
    wing_env * (0.32 + 0.78 * fib_silk + 0.32 * fib_needle) +
    trail_env * (0.22 + 0.48 * fib_silk);
  let mist_final = (head_crest + mist_raw * (1.0 - torso_dark_pocket * 0.34)) * (1.0 - head_face_mask * 0.82);

  // Color temperature: translucent pearlescent slate-rose chest, icy-cyan smoky outer wing, velvety soft peaks
  let rose_heart = exp(-pow(length((uv - vec2<f32>(0.475, 0.362)) * vec2<f32>(2.7, 3.8)), 2.0) * 1.7);
  let wing_cyan = smoothstep(0.50, 0.92, uv.x) * (0.48 + 0.52 * smoothstep(0.26, 0.66, uv.y));
  let chest_slate_cut = chest_core * smoothstep(0.30, 0.48, uv.y) * (1.0 - smoky_pocket * 0.45);
  var mist_col = vec3<f32>(0.72, 0.80, 0.94);
  mist_col = mix(mist_col, vec3<f32>(0.48, 0.54, 0.70), chest_slate_cut * 0.42);
  mist_col = mix(mist_col, vec3<f32>(1.14, 0.38, 0.78), rose_heart * 0.74);
  mist_col = mix(mist_col, vec3<f32>(0.42, 0.82, 1.18), wing_cyan * 0.62 + crown_top * head_in * 0.36);
  mist_col = mix(mist_col, vec3<f32>(0.98, 0.97, 1.00), smoothstep(0.78, 1.75, mist_final));

  col = col + mist_col * (mist_final * 0.50);
  col = col + vec3<f32>(0.54, 0.82, 1.08) * crown_halo + vec3<f32>(0.34, 0.36, 0.44) * neck_smoke;

  // Delicate silky optical needle highlights gated strictly by luminous mist gusts (no uniform scratch sheet!)
  let needle_zone = clamp(head_crest * 0.92 + lsh_crest * 0.80 + chest_core * 0.68 + wing_env * 1.12, 0.0, 1.35);
  let white_needles = fib_needle * needle_zone * (1.0 - head_face_mask * 0.88);
  col = col + vec3<f32>(1.65, 1.74, 1.92) * white_needles;

  // ---- Ghostly Wind-Dissolved Left Arm & Fragile Skeletal Hand (NO solid cartoon outlines!) ----
  let arm_shear_mask = 0.28 + 0.72 * smoothstep(0.30, 0.88, fib_med * 0.62 + fib_fine * 0.58);
  let arm_rim = exp(-abs(fig.d_arm) * 205.0) * (1.0 - smoothstep(0.001, 0.008, fig.d_arm));
  let hand_bones = exp(-max(fig.d_hand, 0.0) * 340.0) * (0.40 + 0.60 * smoothstep(0.30, 0.90, fib_fine * 0.68 + fib_med * 0.48));
  let arm_sheen = arm_rim * arm_shear_mask * smoothstep(0.28, 0.60, uv.y);
  let hand_hue = spectral_prism(fract(uv.y * 8.2 + uv.x * 4.8 + fib_broad * 0.75));
  col = col + mix(vec3<f32>(0.72, 0.90, 1.08), hand_hue, 0.44) * (arm_sheen * 0.56 + hand_bones * 0.92);
  col = col + vec3<f32>(1.04, 1.06, 1.12) * hand_bones * smoothstep(0.46, 0.92, fib_fine) * 0.72;

  // Tightly hugged diagonal fibers peeling off lower-left arm & wrist (keeps left margin clean!)
  let larm_d = sd_segment_taper(p, uv_to_p(vec2<f32>(0.142, 0.37)), uv_to_p(vec2<f32>(0.222, 0.55)), 0.011, 0.020).x;
  let larm_wisps = exp(-max(larm_d, 0.0) * 58.0) * smoothstep(0.56, 0.96, fib_fine) * 0.30;
  col = col + vec3<f32>(0.86, 0.92, 1.02) * larm_wisps;

  // ---- Signature Layer: Vivid Spectral Prism Fracture Shards (sparkling through chest, shoulder, arm & bridged leg!) ----
  let sw_frac = vec2<f32>(sw.x + lane_jitter * 1.15, sw.y);
  let frac_a = cyclic_streak(sw_frac + vec2<f32>(0.09, -0.02), vec2<f32>(8.6, 52.0), phase01, 1.25, 14.2);
  let frac_b = cyclic_streak(sw_frac + vec2<f32>(-0.06, 0.05), vec2<f32>(13.5, 86.0), phase01, 1.80, 22.8);
  let pocket_cut = smoothstep(0.48, 0.82, cyclic_fbm(sw, vec2<f32>(9.0, 21.0), phase01, 0.55, 6.5));
  let shard_sharp = pow(clamp(frac_a * 0.54 + frac_b * 0.64, 0.0, 1.0), 5.6) * pocket_cut;

  // Boost chest core, upper-right shoulder & lower-left hip bridge so jewel shards unify the entire figure!
  let z_head_prism = (head_rim * smoothstep(-0.008, 0.036, hl.x) * 1.48 +
                      head_in * smoothstep(0.000, 0.038, hl.x) * 1.38) * (1.0 - smoothstep(-0.048, -0.014, -hl.y) * 0.22);
  let z_chest_prism = (exp(-max(chest_d, 0.0) * 22.0) * 1.95 + lsh_crest * 0.92) * wake_torso;
  let z_rsh_prism = exp(-max(sd_segment_taper(p, uv_to_p(vec2<f32>(0.54, 0.30)), uv_to_p(vec2<f32>(0.84, 0.48)), 0.042, 0.052).x, 0.0) * 24.0) * 1.15 * wake_torso;
  let z_arm_prism = (exp(-abs(fig.d_arm) * 82.0) * 1.25 + arm_in * 0.96) * smoothstep(0.32, 0.58, uv.y);
  let z_hand_prism = exp(-max(fig.d_hand, 0.0) * 185.0) * 1.08;
  let z_bridge_prism = bridge_mist * 1.18;
  let z_thigh_prism = exp(-max(sd_segment_taper(p, uv_to_p(vec2<f32>(0.34, 0.45)), uv_to_p(vec2<f32>(0.68, 0.92)), 0.052, 0.062).x, 0.0) * 24.0) * 1.80 * bot_dissolve;
  let z_right_leg = exp(-max(sd_segment_taper(p, uv_to_p(vec2<f32>(0.64, 0.56)), uv_to_p(vec2<f32>(0.88, 0.90)), 0.032, 0.042).x, 0.0) * 30.0) * 0.96 * bot_dissolve;
  let shard_zone = clamp(z_head_prism + z_chest_prism + z_rsh_prism + z_arm_prism + z_hand_prism + z_bridge_prism + z_thigh_prism + z_right_leg, 0.0, 2.15);

  let disp_wave = sin(sw.x * 14.0 - cyc * 2.0) * 0.07;
  let hue_n = cyclic_fbm(sw * 1.3, vec2<f32>(7.2, 20.0), phase01, 0.5, 17.5) - 0.5;
  let hue_split = (frac_a - frac_b) * 0.50;
  let thigh_bias = smoothstep(0.46, 0.78, uv.y) * smoothstep(0.74, 0.40, uv.x);
  let hue_upper = fract(0.60 + hue_n * 2.35 + hue_split + disp_wave);
  let thigh_accent = smoothstep(0.64, 0.86, cyclic_fbm(sw, vec2<f32>(5.5, 15.0), phase01, 0.4, 29.1));
  let hue_thigh = mix(
    fract(0.01 + hue_n * 0.36 + hue_split * 0.25),
    fract(0.44 + hue_n * 0.22),
    thigh_accent * 0.72
  );
  let hue_mix = mix(hue_upper, hue_thigh, thigh_bias * 0.84);

  let prism_rgb = spectral_prism(hue_mix);
  let shard_emit = shard_sharp * shard_zone;

  col = col + prism_rgb * (shard_emit * 5.6);
  col = col + vec3<f32>(1.28, 1.30, 1.36) * pow(clamp(shard_emit, 0.0, 1.0), 2.1) * 1.05;

  // Delicate tiny magenta/crimson flecks on left jaw/neck edge
  let jaw_fleck = head_rim * smoothstep(0.004, 0.026, hl.y) * smoothstep(0.015, -0.022, hl.x) *
                  pow(clamp(frac_b, 0.0, 1.0), 7.5) * pocket_cut;
  col = col + vec3<f32>(2.8, 0.14, 1.25) * jaw_fleck * 2.2;

  // Subtle dark filmic dither grain
  let bn_n = bm_hash21(floor(in.pos.xy) + vec2<f32>(fract(t * 7.3) * 13.0, 0.0)) - 0.5;
  col = max(col + vec3<f32>(bn_n * 0.0010), vec3<f32>(0.0));

  // Selective bloom mask (r8unorm): velvety matte charcoal background stays pure 0.0!
  let bloom_white = smoothstep(0.58, 1.65, mist_final + white_needles * 1.05 + crown_halo * 1.15);
  let bloom_prism = smoothstep(0.20, 0.88, shard_emit);
  let bloom_mask = clamp(bloom_white * 0.84 + bloom_prism * 0.90 + head_crest * 0.34, 0.0, 1.0);

  var out: FragOut;
  out.color = vec4<f32>(col, 1.0);
  out.bloom_mask = bloom_mask;
  return out;
}

// Pass 2 (instanced full-res MRT): razor-sharp crystalline prism shards & wind-blown light needles.
@vertex
fn vs_prism(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> PrismVsOut {
  var out: PrismVsOut;
  let sh = shards[iid];
  let corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0)
  );
  let q = corners[vid % 6u];

  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let t = u.u0.x * max(u.u1.x, 0.0);
  let phase01 = t / LOOP_T;
  let cyc = phase01 * BM_TAU;

  let life = fract(sh.b.z + phase01 * max(sh.a.w, 1.0));
  let env = sin(life * BM_PI);
  let env_alpha = env * env;

  let ang = SHEAR_ANG + sh.a.z + (sh.a.y - 0.34) * 0.095 + sin(cyc + sh.b.z * BM_TAU) * 0.012;
  let dir = vec2<f32>(cos(ang), sin(ang));
  let perp = vec2<f32>(-dir.y, dir.x);

  let sway = vec2<f32>(sin(cyc) * 0.0034, cos(cyc) * 0.0020) * (1.0 - smoothstep(0.42, 0.85, sh.a.y));
  let base_p = (sh.a.xy - vec2<f32>(0.5)) * vec2<f32>(aspect, 1.0) + sway;
  let drift = (life - 0.5) * sh.c.x;
  let ctr_p = base_p + dir * drift;

  let pulse = 0.86 + 0.28 * sin(cyc * 2.0 + sh.b.w * BM_TAU);
  let half_len = sh.b.x * (0.80 + 0.22 * env) * (0.92 + 0.08 * pulse);
  let half_wid = sh.b.y * (0.88 + 0.12 * pulse);

  let wp = ctr_p + dir * (q.x * half_len) + perp * (q.y * half_wid);
  let uv = wp / vec2<f32>(aspect, 1.0) + vec2<f32>(0.5);
  out.pos = vec4<f32>(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0);
  out.quad = q;
  out.shard_info = vec4<f32>(sh.b.w, sh.c.y * pulse, sh.c.z, sh.c.w);
  out.extra = vec4<f32>(env_alpha, fract(sh.b.z * 3.7 + phase01), sh.b.z, aspect);
  return out;
}

@fragment
fn fs_prism(in: PrismVsOut) -> FragOut {
  let q = in.quad;
  let hue_base = in.shard_info.x;
  let intensity = in.shard_info.y;
  let bloom_w = in.shard_info.z;
  let kind = in.shard_info.w;
  let env_alpha = in.extra.x;
  let disp_shift = in.extra.y;
  let seed = in.extra.z;

  let u_x = abs(q.x);
  let u_y = abs(q.y);
  let wobble = (bm_vnoise(vec2<f32>(q.x * 4.2 + seed * 19.0, seed * 7.3)) - 0.5) * 0.34;
  let taper = max(1.0 - pow(u_x, 1.5), 0.0);
  let d_shape = (u_y + abs(wobble * 0.22)) / max(taper, 0.001);

  let core = exp(-d_shape * d_shape * 5.6) * (1.0 - smoothstep(0.64, 1.0, u_x));
  let spine = exp(-d_shape * d_shape * 24.0) * (1.0 - smoothstep(0.40, 0.92, u_x));

  var col = vec3<f32>(0.0);
  var alpha = 0.0;

  if (kind < 0.5) {
    let split = q.x * 0.14 + q.y * 0.12 + disp_shift * 0.06;
    let rgb = spectral_prism(hue_base + split);
    col = rgb * (core * intensity * 2.1) + vec3<f32>(1.15, 1.20, 1.30) * (spine * intensity * 0.85);
    alpha = clamp(core * env_alpha, 0.0, 1.0);
  } else if (kind < 1.5) {
    let tip_tint = mix(vec3<f32>(0.74, 0.90, 1.06), vec3<f32>(1.10, 0.62, 0.90), clamp(q.x * 0.5 + 0.5, 0.0, 1.0));
    col = mix(tip_tint, vec3<f32>(1.45, 1.48, 1.56), spine) * (core * intensity * 1.25);
    alpha = clamp(core * env_alpha * 0.86, 0.0, 1.0);
  } else {
    let rgb = spectral_prism(hue_base + q.x * 0.20);
    let spark = exp(-(u_x * u_x * 8.0 + u_y * u_y * 8.0));
    col = rgb * (spark * intensity * 2.6) + vec3<f32>(1.30) * pow(spark, 3.0) * intensity * 0.9;
    alpha = clamp(spark * env_alpha, 0.0, 1.0);
  }

  var out: FragOut;
  out.color = vec4<f32>(col * env_alpha, alpha * 0.85);
  out.bloom_mask = clamp(alpha * bloom_w * 0.92, 0.0, 1.0);
  return out;
}
