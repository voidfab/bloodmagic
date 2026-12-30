// SPDX-License-Identifier: MIT
// Study 48 — obsidian_halo_sage (CD-48, hdr-stdlib v5).
// Sculpted monochrome obsidian-stone sage meditating beneath a counter-rotating filigree eclipse halo.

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

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

const HALO_C: vec2<f32> = vec2<f32>(0.0614, -0.4563);
const CORONA_C: vec2<f32> = vec2<f32>(0.032, -0.448);
const HALO_R_OUT: f32 = 0.382;
const HALO_R_IN: f32 = 0.324;
const FACE_C: vec2<f32> = vec2<f32>(-0.008, -0.188);
// Once in a round the figure takes one deep breath and holds it.
const ROUND: f32 = 36.0;
const RISE: f32 = 0.030; // how far the head lifts

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(p.x * c - p.y * s, p.x * s + p.y * c);
}

fn sd_ellipse_approx(p: vec2<f32>, r: vec2<f32>) -> f32 {
  let k0 = length(p / r);
  let k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-6);
}

fn pinpoint_grid(p: vec2<f32>, scale: f32, thresh: f32, sharpness: f32, t: f32, seed: vec2<f32>) -> f32 {
  let q = p * scale + seed;
  let cell = floor(q);
  let f = fract(q);
  let h = bm_hash22(cell + seed * 3.17);
  let h2 = bm_hash21(cell * 1.73 + seed * 5.91);
  if (h2 < thresh) {
    return 0.0;
  }
  let center = vec2<f32>(0.14) + h * 0.72;
  let d = length(f - center);
  let sz = 0.42 + 0.94 * bm_pow_safe(fract(h2 * 17.3), 2.1);
  let core = exp(-bm_sq(d * sharpness / sz));
  let tw = 0.68 + 0.32 * sin(t * (1.8 + 2.7 * h.x) + h2 * BM_TAU * 4.0);
  let mag = 0.22 + 1.44 * bm_pow_safe(smoothstep(thresh, 1.0, h2), 1.5);
  return core * tw * mag;
}

fn fold_ridge(dist_to_crest: f32, width: f32, amp: f32) -> vec3<f32> {
  let u_x = dist_to_crest / max(width, 1e-4);
  let h = exp(-bm_sq(u_x)) * amp;
  let slope = -2.0 * u_x * h / max(width, 1e-4);
  let trough = 1.0 - 0.54 * exp(-bm_sq((abs(u_x) - 1.35) / 0.60));
  return vec3<f32>(h, trough, slope);
}

// How full the breath is, 0 to 1: in from 13 s, held from 18 to 23 s, out until 29.5 s.
fn breath_at(second: f32) -> f32 {
  return smoothstep(13.0, 18.0, second) * (1.0 - smoothstep(23.0, 29.5, second));
}

// Seconds gained since a: none before it, one each second after b, and a soft start between them.
fn ramp_time(a: f32, b: f32, second: f32) -> f32 {
  let x = clamp((second - a) / (b - a), 0.0, 1.0);
  return (b - a) * (x * x * x - 0.5 * x * x * x * x) + max(second - b, 0.0);
}

// The clock of the halo. It stands still while the breath is held, and goes on from where it stopped.
fn halo_clock(t: f32) -> f32 {
  let rounds = floor(t / ROUND);
  let second = t - ROUND * rounds;
  let lost = ramp_time(16.0, 18.5, second) - ramp_time(22.5, 25.5, second);
  let lost_each = (16.0 + 18.5) * -0.5 + (22.5 + 25.5) * 0.5;
  return t - rounds * lost_each - lost;
}

fn eval_halo(p: vec2<f32>, t: f32, detail: f32, breath: f32) -> vec2<f32> {
  let dp = p - HALO_C;
  let r = length(dp);
  if (r > HALO_R_OUT + 0.028) {
    return vec2<f32>(0.0, 0.0);
  }

  var lum = 0.0;
  var bloom = 0.0;
  let ang = atan2(dp.y, dp.x);
  let rot_a = t * 0.095;
  let rot_b = -t * 0.068;
  let pulse = 0.92 + 0.14 * sin(t * 1.45);

  if (r > HALO_R_OUT) {
    lum = lum + exp(-(r - HALO_R_OUT) * 165.0) * 0.036 * pulse;
  }

  // Delicate weathered antique-iron concentric filigree rings aligned to r in [0.324 .. 0.382]
  if (r >= HALO_R_IN - 0.008 && r <= HALO_R_OUT + 0.007) {
    let ang_w = ang + rot_a;
    let ang_c = ang + rot_b;
    let g_mod = 0.36 + 0.78 * bm_vnoise(vec2<f32>(cos(ang_w) * 26.0, sin(ang_w) * 26.0) * detail + vec2<f32>(r * 130.0, 1.3));
    let fine_n = 0.45 + 0.55 * bm_vnoise(vec2<f32>(cos(ang_c) * 62.0, sin(ang_c) * 62.0) + vec2<f32>(r * 190.0, -3.7));
    let sweep = 0.80 + 0.30 * pow(0.5 + 0.5 * cos(ang * 2.0 - t * 0.90), 3.0);

    let r_o1 = exp(-bm_sq((r - 0.380) / 0.0014));
    let r_o2 = exp(-bm_sq((r - 0.365) / 0.0012));
    let r_m1 = exp(-bm_sq((r - 0.352) / 0.0013));
    let r_i1 = exp(-bm_sq((r - 0.339) / 0.0012));
    let r_i2 = exp(-bm_sq((r - 0.328) / 0.0014));

    let ch_outer = smoothstep(0.366, 0.368, r) * (1.0 - smoothstep(0.376, 0.379, r));
    let ch1 = smoothstep(0.353, 0.355, r) * (1.0 - smoothstep(0.364, 0.366, r));
    let ch2 = smoothstep(0.330, 0.332, r) * (1.0 - smoothstep(0.350, 0.352, r));

    let w_a = abs(r - (0.358 + 0.0040 * sin(ang_w * 52.0 + fine_n * 2.6)));
    let w_b = abs(r - (0.358 - 0.0040 * sin(ang_w * 52.0 + 0.9 + g_mod * 1.4)));
    let filigree = (exp(-bm_sq(w_a / 0.0010)) + exp(-bm_sq(w_b / 0.0010))) * ch1 * 0.34 * g_mod;

    let bead_ang = fract(ang_c * (148.0 / BM_TAU)) - 0.5;
    let bead_r = (r - 0.343) / 0.0046;
    let beads = exp(-bm_sq(length(vec2<f32>(bead_ang * 2.0, bead_r)) / 0.34)) * ch2 * 0.42 * fine_n;

    let scroll_ang = fract(ang_w * (76.0 / BM_TAU)) - 0.5;
    let scroll_r = (r - 0.372) / 0.0036;
    let outer_dots = exp(-bm_sq(length(vec2<f32>(scroll_ang * 1.9, scroll_r)) / 0.30)) * ch_outer * 0.14;

    let tick_m = ch2 * bm_aa_box_periodic(ang_c * (124.0 / BM_TAU), 0.10, 0.22) * 0.14 * g_mod;

    let r_dust = pinpoint_grid(vec2<f32>(ang_w * 2.4, r * 7.2), 58.0, 0.65, 8.8, t * 1.15, vec2<f32>(5.3, 1.9))
      * smoothstep(HALO_R_IN - 0.002, HALO_R_IN + 0.003, r) * (1.0 - smoothstep(HALO_R_OUT - 0.002, HALO_R_OUT + 0.003, r));

    let ring_raw = (r_o1 * 0.40 + r_o2 * 0.22 + r_m1 * 0.30 + r_i1 * 0.20 + r_i2 * 0.32) * g_mod
      + filigree * 0.72 + beads * 0.68 + outer_dots + tick_m * 0.70 + r_dust * 0.78;
    let upper_w = (0.58 + 0.42 * clamp(-dp.y / HALO_R_OUT, 0.0, 1.0)) * sweep;
    lum = lum + ring_raw * upper_w;
    bloom = bloom + clamp(r_dust * 0.38 + r_o1 * 0.06, 0.0, 0.52);
  }

  // Interior eclipse starfield + silky dense radial crown needles
  if (r < HALO_R_IN + 0.002) {
    let void_m = 1.0 - smoothstep(HALO_R_IN - 0.002, HALO_R_IN + 0.002, r);
    // The breath draws the stars in towards the empty face.
    let nearer = 1.0 + 0.30 * breath;
    let drawn = dp + (p - FACE_C) * (nearer - 1.0);
    let sp1 = rot2(drawn, rot_a * 0.46);
    let sp2 = rot2(drawn, rot_b * 0.36);
    let s_big = pinpoint_grid(sp1, 24.0, 0.79, 13.4 / nearer, t * 1.25, vec2<f32>(2.1, 7.4));
    let s_med = pinpoint_grid(sp2, 48.0, 0.68, 10.4 / nearer, t * 1.35, vec2<f32>(11.9, 3.3));
    let s_fin = pinpoint_grid(sp1, 96.0, 0.57, 7.8 / nearer, t * 0.95, vec2<f32>(24.7, 15.1));
    let s_mic = pinpoint_grid(sp2, 160.0, 0.54, 6.6 / nearer, t * 0.85, vec2<f32>(8.2, 31.4));
    let stars = (s_big * 1.56 + s_med * 0.82 + s_fin * 0.42 + s_mic * 0.24) * void_m;
    lum = lum + stars;
    bloom = bloom + clamp(s_big * 0.70 + s_med * 0.18, 0.0, 1.0) * void_m;

    let cp = p - CORONA_C + vec2<f32>(0.0, RISE * 0.92 * breath);
    let cr = length(cp);
    if (cr < 0.29) {
      let ca = atan2(cp.y, cp.x);
      let up_w = 0.06 + 0.94 * bm_pow_safe(smoothstep(0.42, -0.78, cp.y / max(cr, 1e-4)), 1.35);
      let len_var = 0.42 + 0.78 * bm_vnoise(vec2<f32>(cos(ca) * 24.0, sin(ca) * 24.0) + vec2<f32>(3.1, -4.4));
      let ray_fall = exp(-max(cr - 0.056, 0.0) * (26.5 / len_var)) * smoothstep(0.040, 0.082, cr);
      let h1 = bm_vnoise(vec2<f32>(cos(ca) * 56.0, sin(ca) * 56.0) + vec2<f32>(1.3, 6.2));
      let h2 = bm_vnoise(vec2<f32>(cos(ca) * 140.0, sin(ca) * 140.0) + vec2<f32>(-4.7, 2.9));
      let h3 = bm_vnoise(vec2<f32>(cos(ca) * 224.0, sin(ca) * 224.0) + vec2<f32>(7.2, -8.3));
      let needle = bm_pow_safe(h1, 2.6) * 0.46 + bm_pow_safe(h2, 3.4) * 0.84 + bm_pow_safe(h3, 4.0) * 0.60;
      let shimmer = 0.72 + 0.32 * bm_streak_ridge3(vec3<f32>(cos(ca) * 10.0, sin(ca) * 10.0, cr * 14.0 - t * 0.95));
      let rays = needle * ray_fall * up_w * shimmer * 1.12 * pulse;
      let aura = exp(-bm_sq(cr / 0.114) * 2.35) * (0.28 + 0.72 * up_w) * pulse;
      let cor_dust = pinpoint_grid(cp, 78.0, 0.52, 8.8, t * 1.2, vec2<f32>(19.4, 2.6)) * exp(-cr * 9.5);
      let c_tot = (rays + aura * 0.76 + cor_dust * 0.64) * void_m;
      lum = lum + c_tot;
      bloom = bloom + clamp(aura * 0.70 + rays * 0.36 + cor_dust * 0.30, 0.0, 1.0) * void_m;
    }
  }

  return vec2<f32>(lum, clamp(bloom, 0.0, 1.0));
}

// Sculpted stone upturned meditation palm with articulated thumb and tapered fingers.
fn sd_meditation_hand(p: vec2<f32>, wrist: vec2<f32>, scale: f32, flip_thumb: f32) -> vec4<f32> {
  let hp = (p - wrist) / scale;
  let palm = bm_sd_taper_qbez(hp, vec2<f32>(0.018, 0.002), vec2<f32>(-0.048, 0.020), vec2<f32>(-0.112, 0.008), 0.022, 0.015).x;
  let heel = sd_ellipse_approx(hp - vec2<f32>(-0.042, 0.012), vec2<f32>(0.046, 0.016));
  var d = bm_smin_poly(palm, heel, 0.016);
  let f1 = bm_sd_taper_qbez(hp, vec2<f32>(-0.098, 0.007), vec2<f32>(-0.142, -0.003), vec2<f32>(-0.155, -0.030), 0.0084, 0.0042).x;
  let f2 = bm_sd_taper_qbez(hp, vec2<f32>(-0.092, 0.000), vec2<f32>(-0.128, -0.016), vec2<f32>(-0.136, -0.042), 0.0078, 0.0040).x;
  let f3 = bm_sd_taper_qbez(hp, vec2<f32>(-0.082, -0.007), vec2<f32>(-0.108, -0.022), vec2<f32>(-0.112, -0.040), 0.0070, 0.0036).x;
  let th_tip = vec2<f32>(-0.056 - 0.012 * flip_thumb, -0.056);
  let th = bm_sd_taper_qbez(hp, vec2<f32>(-0.028, -0.003), vec2<f32>(-0.024, -0.034), th_tip, 0.0108, 0.0048).x;
  d = bm_smin_poly(d, f1, 0.008);
  d = bm_smin_poly(d, f2, 0.008);
  d = bm_smin_poly(d, f3, 0.007);
  d = bm_smin_poly(d, th, 0.010);
  // Upward-facing palm rim vs shadowed underside
  let top_h = smoothstep(0.028, -0.042, hp.y);
  let rim_e = exp(-bm_sq((d + 0.0025) / 0.0048)) * smoothstep(0.012, -0.032, hp.y);
  let wrist_fade = smoothstep(-0.026, 0.018, hp.x);
  return vec4<f32>(d * scale, top_h, rim_e, wrist_fade);
}

struct SageHit {
  alpha: f32,
  lum: f32,
  bloom: f32,
  dust_m: f32,
};

// Single-pass sculptural drapery & fine charcoal material evaluation.
fn eval_sage(p: vec2<f32>, t: f32, detail: f32, full: f32) -> SageHit {
  var hit: SageHit;
  hit.alpha = 0.0;
  hit.lum = 0.0;
  hit.bloom = 0.0;
  hit.dust_m = 0.0;

  if (p.y < -0.50 - RISE || p.x < -0.52 || p.x > 0.52) {
    return hit;
  }

  let breath = sin(t * 1.15) * 0.0032;
  // A full breath lifts head and shoulders and widens chest and back; knees and hands stay where they are.
  let lift = breath * (1.0 - full) - RISE * full;
  let wide = 1.0 + 0.060 * full * exp(-bm_sq((p.y - 0.02) / 0.22));
  let pb = vec2<f32>(0.17 + (p.x - 0.17) / wide, p.y - lift * smoothstep(0.68, -0.35, p.y));
  let aa = 0.0034;

  var a_acc = 0.0;
  var n_acc = vec3<f32>(0.0, 0.0, 1.0);
  var dir_acc = vec2<f32>(0.0, 1.0);
  var freq_acc = 7.0;
  var crease_acc = 1.05;
  var fold_w_acc = 0.30;
  var brush_sc_acc = 54.0;
  var grain_sc_acc = 195.0;
  var grain_mix_acc = 0.34;
  var alb_acc = 0.0;
  var rim_acc = 0.22;
  var add_lum = 0.0;
  var amb_acc = 0.016;
  var bloom_acc = 0.0;
  var dust_acc = 0.0;

  // 1) GROUND DRAPED CLOTH (wide undulating horizontal pool anchoring crossed knees)
  if (p.y > 0.66) {
    let w_n = bm_vnoise(vec2<f32>(p.x * 7.5, 2.3));
    let f_top = 0.728 + 0.016 * (w_n - 0.5) - 0.032 * smoothstep(0.08, -0.46, p.x) - 0.024 * smoothstep(0.24, 0.48, p.x);
    let fm = smoothstep(f_top - 0.022, f_top + 0.024, p.y);
    if (fm > 0.001) {
      let f1 = fold_ridge(p.y - (0.768 + 0.015 * sin(p.x * 6.5 + 0.3)), 0.022, 0.56);
      let f2 = fold_ridge(p.y - (0.816 - 0.014 * cos(p.x * 8.2)), 0.023, 0.62);
      let f3 = fold_ridge(p.y - (0.858 + 0.010 * sin(p.x * 11.0 + 1.1)), 0.020, 0.40);
      let fade_bot = 1.0 - smoothstep(0.835, 0.892, p.y);
      let mid_dip = 0.56 + 0.44 * smoothstep(0.06, 0.30, abs(p.x + 0.04));
      let alb_f = (0.11 + 0.34 * clamp(f1.x + f2.x + f3.x, 0.0, 1.0)) * mix(0.34, 1.0, f1.y) * mix(0.40, 1.0, f2.y) * fade_bot * mid_dip;
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(0.08 * (w_n - 0.5), -0.52 + (f1.z + f2.z + f3.z) * 0.024, 0.84)), fm);
      dir_acc = mix(dir_acc, vec2<f32>(0.98, 0.14), fm);
      freq_acc = mix(freq_acc, 7.2, fm);
      crease_acc = mix(crease_acc, 1.05, fm);
      fold_w_acc = mix(fold_w_acc, 0.30, fm);
      brush_sc_acc = mix(brush_sc_acc, 52.0, fm);
      grain_sc_acc = mix(grain_sc_acc, 195.0, fm);
      grain_mix_acc = mix(grain_mix_acc, 0.38, fm);
      alb_acc = mix(alb_acc, alb_f, fm);
      rim_acc = mix(rim_acc, 0.16, fm);
      amb_acc = mix(amb_acc, 0.008, fm);
      a_acc = max(a_acc, fm);
      dust_acc = max(dust_acc, fm * (0.44 + 0.56 * fade_bot));
    }
  }

  // 2) BACK CAPE & TORSO (tucked cleanly behind right lotus knee at lower front!)
  let cape_spine = bm_sd_taper_qbez(pb, vec2<f32>(0.18, -0.23), vec2<f32>(0.35, 0.04), vec2<f32>(0.40, 0.62), 0.124, 0.098).x;
  let torso_core = bm_sd_taper_qbez(pb, vec2<f32>(0.10, -0.20), vec2<f32>(0.21, 0.12), vec2<f32>(0.18, 0.50), 0.136, 0.155).x;
  let cape_flap = bm_sd_taper_qbez(pb, vec2<f32>(0.29, -0.09), vec2<f32>(0.38, 0.20), vec2<f32>(0.41, 0.66), 0.068, 0.040).x;
  let torso_raw = bm_smin_poly(bm_smin_poly(cape_spine, torso_core, 0.052), cape_flap, 0.036);
  let chest_left = 0.012 - 0.040 * smoothstep(0.18, 0.52, pb.y) + 0.022 * smoothstep(-0.22, -0.02, pb.y);
  let body_d = bm_smax_poly(bm_smax_poly(torso_raw, chest_left - pb.x, 0.028), pb.y - 0.68, 0.045);
  let body_m = 1.0 - smoothstep(-aa, aa, body_d);
  if (body_m > 0.001) {
    let qx = clamp((pb.x - 0.16) / 0.28, -1.0, 1.0);
    let nw = bm_vnoise(pb * 7.5) * 0.026;
    let l1_d = pb.y - (-0.06 + 0.54 * (pb.x - 0.18) - nw);
    let l2_d = pb.y - (0.10 + 0.62 * (pb.x - 0.22) + nw);
    let l3_d = pb.y - (0.28 + 0.48 * (pb.x - 0.25) - nw);
    let t1 = fold_ridge(l1_d, 0.022, 0.84);
    let t2 = fold_ridge(l2_d, 0.024, 0.70);
    let t3 = fold_ridge(l3_d, 0.024, 0.56);
    let cf1 = fold_ridge(pb.x - (0.31 + 0.16 * (pb.y + 0.06) + nw), 0.038, 0.70);
    let cf2 = fold_ridge(pb.x - (0.22 + 0.14 * (pb.y - 0.06) - nw), 0.042, 0.58);
    let sh_shelf = 0.56 + 1.28 * exp(-bm_sq((pb.x - 0.265) / 0.13) - bm_sq((pb.y + 0.085) / 0.12));
    let chest_ao = 0.22 + 0.78 * smoothstep(0.01, 0.15, pb.x) * smoothstep(-0.14, 0.06, pb.y);
    let back_ao = 1.0 - 0.58 * smoothstep(0.35, 0.44, pb.x) * smoothstep(0.08, 0.58, pb.y);
    let bot_tuck = 1.0 - 0.52 * smoothstep(0.50, 0.68, pb.y);
    let over_ao = mix(0.44, 1.0, t1.y) * mix(0.50, 1.0, t2.y) * mix(0.54, 1.0, t3.y);
    let alb_b = clamp((0.26 + 0.32 * (t1.x + t2.x * 0.8 + t3.x * 0.6) + 0.22 * (cf1.x + cf2.x)) * sh_shelf * chest_ao * back_ao * bot_tuck * over_ao * mix(0.52, 1.0, cf1.y), 0.03, 1.40);
    n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(qx * 0.46 + (cf1.z + cf2.z) * 0.016, -0.52 + (t1.z + t2.z + t3.z) * 0.020, 0.70)), body_m);
    dir_acc = mix(dir_acc, vec2<f32>(0.26, 0.96), body_m);
    freq_acc = mix(freq_acc, 6.6, body_m);
    crease_acc = mix(crease_acc, 1.10, body_m);
    fold_w_acc = mix(fold_w_acc, 0.30, body_m);
    brush_sc_acc = mix(brush_sc_acc, 58.0, body_m);
    grain_sc_acc = mix(grain_sc_acc, 208.0, body_m);
    grain_mix_acc = mix(grain_mix_acc, 0.36, body_m);
    alb_acc = mix(alb_acc, alb_b, body_m);
    rim_acc = mix(rim_acc, 0.28, body_m);
    amb_acc = mix(amb_acc, 0.010, body_m);
    a_acc = max(a_acc, body_m);
    dust_acc = max(dust_acc, body_m * 0.92);
  }

  // 3) CROSSED LOTUS KNEES (drawn in front of lower torso hem so both domes sculpt cleanly!)
  if (pb.y > 0.47) {
    let kl_c = vec2<f32>(-0.242, 0.618);
    let kl_r = vec2<f32>(0.214, 0.108);
    let kl_d = sd_ellipse_approx(pb - kl_c, kl_r);
    let kr_c = vec2<f32>(0.118, 0.624);
    let kr_r = vec2<f32>(0.242, 0.118);
    let kr_d = sd_ellipse_approx(pb - kr_c, kr_r);
    let legs_d = bm_smin_poly(kl_d, kr_d, 0.042);
    let legs_m = 1.0 - smoothstep(-0.005, 0.006, legs_d);
    if (legs_m > 0.001) {
      let is_r = smoothstep(-0.10, 0.02, pb.x);
      let lc = mix(kl_c, kr_c, is_r);
      let lr = mix(kl_r, kr_r, is_r);
      let qn = clamp((pb - lc) / lr, vec2<f32>(-1.0), vec2<f32>(1.0));
      let nz = sqrt(max(1.0 - dot(qn * 0.85, qn * 0.85), 0.10));
      let nw = 0.08 * (bm_vnoise(pb * 10.5) - 0.5);
      let c1 = fold_ridge(qn.y + 0.34 * qn.x + 0.14 + nw, 0.28, 0.60);
      let c2 = fold_ridge(qn.y - 0.22 * qn.x - 0.22 - nw, 0.26, 0.54);
      let c3 = fold_ridge(qn.y + 0.10 * qn.x + 0.54, 0.24, 0.42);
      let center_tuck = 1.0 - 0.70 * exp(-bm_sq((pb.x + 0.068) / 0.056)) * smoothstep(0.54, 0.74, pb.y);
      let under_hand_ao = 1.0 - 0.44 * exp(-bm_sq((pb.x + 0.24) / 0.115) - bm_sq((pb.y - 0.515) / 0.036))
        - 0.36 * exp(-bm_sq((pb.x - 0.02) / 0.105) - bm_sq((pb.y - 0.525) / 0.036));
      let bot_ao = 1.0 - 0.58 * smoothstep(0.68, 0.78, pb.y);
      let knee_top = 0.50 + 0.74 * smoothstep(0.70, 0.52, pb.y);
      let alb_l = clamp((0.30 + 0.38 * (c1.x + c2.x * 0.8 + c3.x * 0.5)) * knee_top * mix(0.46, 1.0, c1.y) * mix(0.52, 1.0, c2.y) * center_tuck * under_hand_ao * bot_ao, 0.04, 1.12);
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(qn.x * 0.64, qn.y * 0.78 - 0.34 + (c1.z + c2.z + c3.z) * 0.12, nz)), legs_m);
      dir_acc = mix(dir_acc, mix(vec2<f32>(-0.84, 0.54), vec2<f32>(0.84, 0.54), is_r), legs_m);
      freq_acc = mix(freq_acc, 6.4, legs_m);
      crease_acc = mix(crease_acc, 1.05, legs_m);
      fold_w_acc = mix(fold_w_acc, 0.30, legs_m);
      brush_sc_acc = mix(brush_sc_acc, 58.0, legs_m);
      grain_sc_acc = mix(grain_sc_acc, 205.0, legs_m);
      grain_mix_acc = mix(grain_mix_acc, 0.36, legs_m);
      alb_acc = mix(alb_acc, alb_l, legs_m);
      rim_acc = mix(rim_acc, 0.24, legs_m);
      amb_acc = mix(amb_acc, 0.012, legs_m);
      a_acc = max(a_acc, legs_m);
      dust_acc = max(dust_acc, legs_m * 0.90);
    }
  }

  // 4) FAR (viewer-left) FOREARM & SLEEVE
  if (pb.y > 0.22 && pb.y < 0.50 && pb.x < 0.08) {
    let arm_l = bm_sd_taper_qbez(pb, vec2<f32>(0.025, 0.258), vec2<f32>(-0.088, 0.354), vec2<f32>(-0.200, 0.436), 0.052, 0.028);
    let arm_lm = 1.0 - smoothstep(-aa, aa, arm_l.x);
    if (arm_lm > 0.001) {
      let across = arm_l.z;
      let cyl_z = sqrt(max(1.0 - across * across, 0.12));
      let up_fade = smoothstep(0.62, -0.82, across);
      let cuff = fold_ridge(arm_l.y - 0.84, 0.042, 0.54);
      let cuff2 = fold_ridge(arm_l.y - 0.92, 0.036, 0.48);
      let alb_al = (0.14 + 0.62 * up_fade + 0.22 * (cuff.x + cuff2.x)) * (0.46 + 0.54 * smoothstep(0.04, 0.32, arm_l.y)) * (0.58 + 0.42 * cyl_z) * mix(0.60, 1.0, cuff.y);
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(-0.36, -across * 0.84 - 0.34, cyl_z)), arm_lm);
      dir_acc = mix(dir_acc, vec2<f32>(-0.68, 0.73), arm_lm);
      freq_acc = mix(freq_acc, 8.2, arm_lm);
      crease_acc = mix(crease_acc, 0.95, arm_lm);
      fold_w_acc = mix(fold_w_acc, 0.26, arm_lm);
      brush_sc_acc = mix(brush_sc_acc, 60.0, arm_lm);
      grain_sc_acc = mix(grain_sc_acc, 210.0, arm_lm);
      grain_mix_acc = mix(grain_mix_acc, 0.34, arm_lm);
      alb_acc = mix(alb_acc, alb_al, arm_lm);
      rim_acc = mix(rim_acc, 0.26, arm_lm);
      amb_acc = mix(amb_acc, 0.014, arm_lm);
      a_acc = max(a_acc, arm_lm);
      dust_acc = max(dust_acc, arm_lm * 0.76);
    }
  }

  // 5) NARROW GRACEFUL CENTRAL STOLE (tucked BETWEEN knees — reveals BOTH sculpted knee domes!)
  if (pb.y > -0.04 && pb.y < 0.77 && pb.x > -0.32 && pb.x < 0.14) {
    let dr_main = bm_sd_taper_qbez(pb, vec2<f32>(0.068, -0.01), vec2<f32>(0.020, 0.30), vec2<f32>(-0.102, 0.73), 0.050, 0.056);
    let dr_splay = bm_sd_taper_qbez(pb, vec2<f32>(0.016, 0.18), vec2<f32>(-0.046, 0.45), vec2<f32>(-0.228, 0.74), 0.024, 0.038);
    let dr_d = bm_smin_poly(dr_main.x, dr_splay.x, 0.026);
    let hem_fade = 1.0 - smoothstep(0.66, 0.76, pb.y);
    let dr_m = (1.0 - smoothstep(-0.005, 0.006, dr_d)) * hem_fade;
    if (dr_m > 0.001) {
      let nw = 0.10 * (bm_vnoise(pb * 11.0) - 0.5);
      let df1 = fold_ridge(dr_main.z - (-0.48 + nw), 0.26, 0.80);
      let df2 = fold_ridge(dr_main.z - (0.06 - nw), 0.24, 0.82);
      let df3 = fold_ridge(dr_main.z - (0.58 + nw), 0.24, 0.64);
      let top_ao = smoothstep(-0.03, 0.22, pb.y);
      let side_ao = smoothstep(0.98, 0.28, abs(dr_main.z));
      let alb_dr = clamp((0.12 + 0.48 * (df1.x + df2.x * 0.85 + df3.x * 0.65)) * mix(0.34, 1.0, df1.y) * mix(0.40, 1.0, df2.y) * (0.24 + 0.76 * top_ao) * (0.50 + 0.50 * side_ao), 0.02, 1.04);
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(-0.34 + (df1.z + df2.z + df3.z) * 0.12, -0.38, 0.78)), dr_m);
      dir_acc = mix(dir_acc, vec2<f32>(-0.28, 0.96), dr_m);
      freq_acc = mix(freq_acc, 7.6, dr_m);
      crease_acc = mix(crease_acc, 1.15, dr_m);
      fold_w_acc = mix(fold_w_acc, 0.30, dr_m);
      brush_sc_acc = mix(brush_sc_acc, 60.0, dr_m);
      grain_sc_acc = mix(grain_sc_acc, 205.0, dr_m);
      grain_mix_acc = mix(grain_mix_acc, 0.36, dr_m);
      alb_acc = mix(alb_acc, alb_dr, dr_m);
      rim_acc = mix(rim_acc, 0.22, dr_m);
      amb_acc = mix(amb_acc, 0.010, dr_m);
      a_acc = max(a_acc, dr_m);
      dust_acc = max(dust_acc, dr_m * 0.86);
    }
  }

  // 6) NEAR (viewer-right) DRAPED SLEEVE + SOFT ELBOW FOLDS + WRIST CUFF WRAPS
  if (pb.y > -0.02 && pb.y < 0.50 && pb.x > 0.05) {
    let sleeve_r = bm_sd_taper_qbez(pb, vec2<f32>(0.288, 0.04), vec2<f32>(0.264, 0.245), vec2<f32>(0.106, 0.432), 0.094, 0.040);
    let arm_rm = 1.0 - smoothstep(-aa, aa, sleeve_r.x);
    if (arm_rm > 0.001) {
      let across = sleeve_r.z;
      let cyl_z = sqrt(max(1.0 - across * across, 0.12));
      let nw = 0.030 * (bm_vnoise(pb * 12.0) - 0.5);
      let el1 = fold_ridge(sleeve_r.y - (0.34 + nw), 0.088, 0.56);
      let el2 = fold_ridge(sleeve_r.y - (0.54 - nw), 0.080, 0.60);
      let el3 = fold_ridge(sleeve_r.y - (0.70 + nw), 0.068, 0.50);
      let cf1 = fold_ridge(sleeve_r.y - 0.84, 0.026, 0.68);
      let cf2 = fold_ridge(sleeve_r.y - 0.90, 0.024, 0.66);
      let cf3 = fold_ridge(sleeve_r.y - 0.96, 0.024, 0.64);
      let fold_sum = el1.x + el2.x + el3.x + cf1.x + cf2.x + cf3.x;
      let f_slope = (el1.z + el2.z + el3.z) * 0.012 + (cf1.z + cf2.z + cf3.z) * 0.010;
      let up_rim = smoothstep(0.42, -0.82, across);
      let cuff_ao = mix(0.56, 1.0, el1.y) * mix(0.58, 1.0, el2.y) * mix(0.52, 1.0, cf1.y) * mix(0.56, 1.0, cf2.y);
      let edge_ao = 0.34 + 0.66 * smoothstep(0.96, 0.26, abs(across));
      let alb_ar = clamp((0.18 + 0.56 * up_rim + 0.26 * fold_sum) * cuff_ao * edge_ao, 0.03, 1.16);
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(0.22 + across * 0.58, -0.46 - across * 0.46 + f_slope, cyl_z)), arm_rm);
      dir_acc = mix(dir_acc, vec2<f32>(-0.44, 0.90), arm_rm);
      freq_acc = mix(freq_acc, 6.8, arm_rm);
      crease_acc = mix(crease_acc, 0.95, arm_rm);
      fold_w_acc = mix(fold_w_acc, 0.25, arm_rm);
      brush_sc_acc = mix(brush_sc_acc, 60.0, arm_rm);
      grain_sc_acc = mix(grain_sc_acc, 208.0, arm_rm);
      grain_mix_acc = mix(grain_mix_acc, 0.36, arm_rm);
      alb_acc = mix(alb_acc, alb_ar, arm_rm);
      rim_acc = mix(rim_acc, 0.26, arm_rm);
      amb_acc = mix(amb_acc, 0.012, arm_rm);
      a_acc = max(a_acc, arm_rm);
      dust_acc = max(dust_acc, arm_rm * 0.84);
    }
  }

  // Sculpted stone upturned hands seamlessly emerging from wrapped cuffs
  if (pb.y > 0.35 && pb.y < 0.50 && pb.x < -0.14) {
    let hl_res = sd_meditation_hand(pb, vec2<f32>(-0.194, 0.436), 0.98, 0.0);
    let hl_m = 1.0 - smoothstep(-0.0022, 0.0022, hl_res.x);
    if (hl_m > 0.001) {
      let al_h = (0.10 + 0.34 * hl_res.y + 0.24 * hl_res.z) * (0.68 + 0.32 * (1.0 - hl_res.w));
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(-0.22, -0.58 * hl_res.y - 0.14, 0.78)), hl_m);
      dir_acc = mix(dir_acc, vec2<f32>(0.94, 0.34), hl_m);
      freq_acc = mix(freq_acc, 18.0, hl_m);
      crease_acc = mix(crease_acc, 0.32, hl_m);
      fold_w_acc = mix(fold_w_acc, 0.14, hl_m);
      brush_sc_acc = mix(brush_sc_acc, 66.0, hl_m);
      grain_sc_acc = mix(grain_sc_acc, 210.0, hl_m);
      grain_mix_acc = mix(grain_mix_acc, 0.40, hl_m);
      alb_acc = mix(alb_acc, al_h, hl_m);
      rim_acc = mix(rim_acc, 0.24, hl_m);
      amb_acc = mix(amb_acc, 0.016, hl_m);
      a_acc = max(a_acc, hl_m);
      bloom_acc = max(bloom_acc, hl_m * hl_res.z * 0.12);
    }
  }
  if (pb.y > 0.36 && pb.y < 0.51 && pb.x > -0.10 && pb.x < 0.15) {
    let hr_res = sd_meditation_hand(pb, vec2<f32>(0.108, 0.436), 1.06, 1.0);
    let hr_m = 1.0 - smoothstep(-0.0022, 0.0022, hr_res.x);
    if (hr_m > 0.001) {
      let al_h = (0.10 + 0.36 * hr_res.y + 0.26 * hr_res.z) * (0.68 + 0.32 * (1.0 - hr_res.w));
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(-0.18, -0.60 * hr_res.y - 0.12, 0.78)), hr_m);
      dir_acc = mix(dir_acc, vec2<f32>(0.96, 0.28), hr_m);
      freq_acc = mix(freq_acc, 18.0, hr_m);
      crease_acc = mix(crease_acc, 0.32, hr_m);
      fold_w_acc = mix(fold_w_acc, 0.14, hr_m);
      brush_sc_acc = mix(brush_sc_acc, 66.0, hr_m);
      grain_sc_acc = mix(grain_sc_acc, 210.0, hr_m);
      grain_mix_acc = mix(grain_mix_acc, 0.40, hr_m);
      alb_acc = mix(alb_acc, al_h, hr_m);
      rim_acc = mix(rim_acc, 0.26, hr_m);
      amb_acc = mix(amb_acc, 0.016, hr_m);
      a_acc = max(a_acc, hr_m);
      bloom_acc = max(bloom_acc, hr_m * hr_res.z * 0.14);
    }
  }

  // 7) CONTINUOUS LAYERED COWL SHAWL (bridges smoothly from hood back to right shoulder, zero notch!)
  if (pb.y > -0.28 && pb.y < 0.16 && pb.x > -0.04 && pb.x < 0.37) {
    let sh_top = bm_sd_taper_qbez(pb, vec2<f32>(0.058, -0.105), vec2<f32>(0.148, -0.072), vec2<f32>(0.165, -0.238), 0.052, 0.058).x;
    let sh_mid = bm_sd_taper_qbez(pb, vec2<f32>(0.036, -0.034), vec2<f32>(0.172, 0.032), vec2<f32>(0.278, -0.132), 0.054, 0.060).x;
    let sh_bot = bm_sd_taper_qbez(pb, vec2<f32>(0.050, 0.022), vec2<f32>(0.194, 0.088), vec2<f32>(0.324, -0.038), 0.048, 0.056).x;
    let shawl_d = bm_smin_poly(bm_smin_poly(sh_top, sh_mid, 0.044), sh_bot, 0.040);
    let shawl_m = 1.0 - smoothstep(-0.008, 0.009, shawl_d);
    if (shawl_m > 0.001) {
      let r_c = length(pb - vec2<f32>(0.028, -0.245)) + 0.012 * (bm_vnoise(pb * 12.0) - 0.5);
      let sf1 = fold_ridge(r_c - 0.186, 0.022, 0.78);
      let sf2 = fold_ridge(r_c - 0.242, 0.024, 0.72);
      let sf3 = fold_ridge(r_c - 0.298, 0.024, 0.62);
      let under_hood = max(smoothstep(-0.15, 0.02, pb.y + 0.24 * (pb.x - 0.04)), smoothstep(0.11, 0.24, pb.x));
      let shoulder_glow = 0.76 + 0.58 * exp(-bm_sq((pb.x - 0.245) / 0.105) - bm_sq((pb.y + 0.075) / 0.095));
      let alb_s = clamp((0.18 + 0.42 * (sf1.x + sf2.x * 0.85 + sf3.x * 0.72)) * mix(0.42, 1.0, sf1.y) * mix(0.48, 1.0, sf2.y) * (0.28 + 0.72 * under_hood) * shoulder_glow, 0.04, 1.24);
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>((pb.x - 0.11) * 1.25, -0.56 + (sf1.z + sf2.z + sf3.z) * 0.018, 0.72)), shawl_m);
      dir_acc = mix(dir_acc, vec2<f32>(0.76, 0.65), shawl_m);
      freq_acc = mix(freq_acc, 6.2, shawl_m);
      crease_acc = mix(crease_acc, 0.90, shawl_m);
      fold_w_acc = mix(fold_w_acc, 0.24, shawl_m);
      brush_sc_acc = mix(brush_sc_acc, 60.0, shawl_m);
      grain_sc_acc = mix(grain_sc_acc, 208.0, shawl_m);
      grain_mix_acc = mix(grain_mix_acc, 0.36, shawl_m);
      alb_acc = mix(alb_acc, alb_s, shawl_m);
      rim_acc = mix(rim_acc, 0.26, shawl_m);
      amb_acc = mix(amb_acc, 0.012, shawl_m);
      a_acc = max(a_acc, shawl_m);
      dust_acc = max(dust_acc, shawl_m * 0.88);
    }
  }

  // 8) ROUNDED MONASTIC HOOD + SMOOTH RADIANT CROWN + FEATHERED FACE VOID
  var face_cav = 0.0;
  if (pb.y < -0.04 && pb.x > -0.18 && pb.x < 0.25) {
    let hood_dome = sd_ellipse_approx(rot2(pb - vec2<f32>(0.024, -0.352), -0.12), vec2<f32>(0.112, 0.132));
    let hood_beak = bm_sd_taper_qbez(pb, vec2<f32>(-0.020, -0.422), vec2<f32>(-0.094, -0.340), vec2<f32>(-0.124, -0.258), 0.052, 0.014).x;
    let hood_back = bm_sd_taper_qbez(pb, vec2<f32>(0.074, -0.412), vec2<f32>(0.146, -0.325), vec2<f32>(0.182, -0.185), 0.054, 0.050).x;
    let hood_cheek = bm_sd_taper_qbez(pb, vec2<f32>(0.068, -0.292), vec2<f32>(0.088, -0.195), vec2<f32>(0.032, -0.114), 0.044, 0.032).x;
    let hood_d = bm_smin_poly(bm_smin_poly(hood_dome, hood_beak, 0.044), bm_smin_poly(hood_back, hood_cheek, 0.038), 0.034);
    let hood_m = 1.0 - smoothstep(-aa, aa, hood_d);

    let face_a = sd_ellipse_approx(rot2(pb - vec2<f32>(-0.008, -0.188), 0.34), vec2<f32>(0.064, 0.088));
    let face_clip = bm_smax_poly(face_a, pb.y - (-0.098), 0.032);
    let face_void = 1.0 - smoothstep(-0.016, 0.020, face_clip);
    face_cav = face_void * smoothstep(-0.278, -0.228, pb.y);

    if (hood_m > 0.001) {
      let hq = (pb - vec2<f32>(0.024, -0.352)) / vec2<f32>(0.144, 0.156);
      let hz = sqrt(max(1.0 - min(dot(hq * 0.82, hq * 0.82), 0.90), 0.24));
      let hf1 = fold_ridge((pb.x - 0.02) * 0.72 + (pb.y + 0.30) * 0.69, 0.054, 0.32);
      let hf2 = fold_ridge((pb.x - 0.07) * 0.88 - (pb.y + 0.24) * 0.47, 0.044, 0.30);
      let n_hd = bm_safe_norm(vec3<f32>(hq.x * 0.46 + (hf1.z + hf2.z) * 0.009, hq.y * 0.44 - 0.36, hz));
      let crown_pulse = 0.94 + 0.14 * sin(t * 1.45);
      let crown_hot = exp(-bm_sq((pb.x - 0.026) / 0.092) - bm_sq((pb.y + 0.422) / 0.068)) * crown_pulse;
      let cheek_fade = 1.0 - 0.68 * smoothstep(-0.29, -0.14, pb.y) * (1.0 - 0.56 * smoothstep(0.08, 0.18, pb.x));
      let rim_lip = exp(-bm_sq(bm_sd_qbezier(pb, vec2<f32>(-0.126, -0.254), vec2<f32>(-0.058, -0.236), vec2<f32>(0.004, -0.224)).x / 0.010)) * 0.30;
      let alb_hd = clamp((0.26 + 0.90 * crown_hot + rim_lip) * mix(0.72, 1.0, hf1.y) * mix(0.78, 1.0, hf2.y) * cheek_fade, 0.06, 1.44);
      n_acc = mix(n_acc, n_hd, hood_m);
      dir_acc = mix(dir_acc, vec2<f32>(0.42, 0.91), hood_m);
      freq_acc = mix(freq_acc, 7.6, hood_m);
      crease_acc = mix(crease_acc, 0.60 * (1.0 - 0.72 * clamp(crown_hot, 0.0, 1.0)), hood_m);
      fold_w_acc = mix(fold_w_acc, 0.18 * (1.0 - 0.76 * clamp(crown_hot, 0.0, 1.0)), hood_m);
      brush_sc_acc = mix(brush_sc_acc, 64.0, hood_m);
      grain_sc_acc = mix(grain_sc_acc, 224.0, hood_m);
      grain_mix_acc = mix(grain_mix_acc, 0.25 * (1.0 - 0.52 * clamp(crown_hot, 0.0, 1.0)), hood_m);
      alb_acc = mix(alb_acc, alb_hd, hood_m);
      rim_acc = mix(rim_acc, 0.32, hood_m);
      amb_acc = mix(amb_acc, 0.014, hood_m);
      add_lum = mix(add_lum, crown_hot * 0.58, hood_m);
      a_acc = max(a_acc, hood_m);
      bloom_acc = max(bloom_acc, hood_m * clamp(crown_hot * 0.84, 0.0, 1.0) * (1.0 - face_void));
      dust_acc = max(dust_acc, hood_m * (1.0 - face_void) * 0.62);
    }
  }

  // Single-pass B4 v5 lighting + broad cloth folds + fine brushed weave + charcoal tooth
  var lum_out = 0.0;
  if (a_acc > 0.001) {
    let sweep_x = sin(t * 0.72) * 0.22;
    let l_top = bm_safe_norm(vec3<f32>(0.04 + sweep_x, -0.88, 0.46));
    let l_rim = bm_safe_norm(vec3<f32>(-0.48 + sweep_x * 0.5, -0.56, 0.67));
    let c_light_pos = vec3<f32>(0.032 + sin(t * 0.58) * 0.014, -0.448, 0.15);
    let l_pt_v = c_light_pos - vec3<f32>(pb.x, pb.y, 0.0);
    let l_pt_d = length(l_pt_v);
    let l_pt = l_pt_v / max(l_pt_d, 1e-4);
    let pt_pulse = 0.92 + 0.16 * sin(t * 1.45);
    let pt_atten = pt_pulse / (0.14 + 3.6 * l_pt_d * l_pt_d);

    let fold_n = bm_cloth_fold_normal(pb * 1.10, dir_acc, freq_acc * detail, crease_acc, t * 0.14);
    let n = bm_safe_norm(vec3<f32>(n_acc.xy + fold_n.xy * fold_w_acc, n_acc.z * mix(1.0, fold_n.z, 0.30)));
    let v_dir = vec3<f32>(0.0, 0.0, 1.0);
    let ndl = max(dot(n, l_top), 0.0);
    let ndr = max(dot(n, l_rim), 0.0);
    let ndpt = max(dot(n, l_pt), 0.0);
    let h_vec = bm_safe_norm(l_top + v_dir);
    let spec = bm_pow_safe(max(dot(n, h_vec), 0.0), 22.0) * 0.14;
    let sheen = bm_silk_sheen_brdf(n, v_dir, l_top, vec3<f32>(dir_acc.x, dir_acc.y, 0.20), 0.44) * rim_acc;

    // Fine directional woven drapery + subtle chiseled mineral tooth (zero zebra banding)
    let brush = bm_painterly_brush(pb, dir_acc, brush_sc_acc * detail, 0.56);
    let micro_chisel = bm_micro_pits2(pb, 112.0 * detail);
    let tex_ao = mix(0.84, 1.12, brush) * (1.0 - 0.10 * micro_chisel);
    let fold_ao = 0.68 + 0.32 * smoothstep(0.18, 0.92, fold_n.z);

    let raw_lit = max((amb_acc + 0.48 * ndl + 0.16 * ndr + 0.54 * ndpt * pt_atten + spec + sheen) * fold_ao * tex_ao * alb_acc, 0.0);
    let base_01 = clamp(raw_lit, 0.0, 1.0);
    let hdr_excess = max(raw_lit - 1.0, 0.0);
    let charcoal = bm_charcoal_grain(pb, base_01, grain_sc_acc * detail);
    let grained = mix(base_01, charcoal, grain_mix_acc) + hdr_excess;
    lum_out = grained * mix(0.56, 1.16, smoothstep(0.05, 0.34, grained)) + add_lum;
  }

  // Draped prayer bead strands (mala) curving down shadowed chest
  if (pb.x > -0.01 && pb.x < 0.22 && pb.y > -0.08 && pb.y < 0.30) {
    let b1 = bm_sd_qbezier(pb, vec2<f32>(0.044, -0.025), vec2<f32>(0.095, 0.215), vec2<f32>(0.184, 0.015));
    let b2 = bm_sd_qbezier(pb, vec2<f32>(0.032, 0.015), vec2<f32>(0.084, 0.278), vec2<f32>(0.168, 0.052));
    let b3 = bm_sd_qbezier(pb, vec2<f32>(0.054, -0.042), vec2<f32>(0.112, 0.160), vec2<f32>(0.194, -0.010));
    let bd1 = length(vec2<f32>(b1.x / 0.0068, (fract(b1.y * 28.0) - 0.5) * 2.0));
    let bd2 = length(vec2<f32>(b2.x / 0.0060, (fract(b2.y * 34.0) - 0.5) * 2.0));
    let bd3 = length(vec2<f32>(b3.x / 0.0054, (fract(b3.y * 30.0) - 0.5) * 2.0));
    let m1 = exp(-bm_sq(bd1 / 0.60)) * smoothstep(0.04, 0.12, b1.y) * smoothstep(0.96, 0.88, b1.y);
    let m2 = exp(-bm_sq(bd2 / 0.60)) * smoothstep(0.04, 0.12, b2.y) * smoothstep(0.96, 0.88, b2.y);
    let m3 = exp(-bm_sq(bd3 / 0.58)) * smoothstep(0.04, 0.12, b3.y) * smoothstep(0.96, 0.88, b3.y);
    let bm = clamp(max(max(m1, m2), m3), 0.0, 1.0);
    if (bm > 0.01) {
      let lum_bead = 0.08 + 0.56 * max(max(m1 * (1.0 - bd1 * 0.48), m2 * (1.0 - bd2 * 0.48)), m3 * (1.0 - bd3 * 0.48));
      lum_out = mix(lum_out, lum_bead, bm * 0.88);
      bloom_acc = max(bloom_acc, bm * 0.20);
    }
  }

  // Abyssal obsidian shadow strictly inside the cowl opening
  if (face_cav > 0.01) {
    lum_out = lum_out * (1.0 - face_cav);
    bloom_acc = bloom_acc * (1.0 - face_cav);
    dust_acc = dust_acc * (1.0 - face_cav);
    a_acc = max(a_acc, face_cav);
  }

  hit.alpha = a_acc;
  hit.lum = lum_out;
  hit.bloom = bloom_acc;
  hit.dust_m = dust_acc;
  return hit;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let p = (in.uv - vec2<f32>(0.5)) * (res / min_d);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let intensity = clamp(u.u1.y, 0.2, 2.5);
  let detail = clamp(u.u1.z, 0.3, 2.5);

  var lum = 0.0004;
  var bloom = 0.0;

  let full = breath_at(t - ROUND * floor(t / ROUND));
  let halo = eval_halo(p, halo_clock(t), detail, full);
  lum = lum + halo.x;
  bloom = max(bloom, halo.y);

  let sage = eval_sage(p, t, detail, full);
  if (sage.alpha > 0.001) {
    lum = mix(lum, sage.lum, sage.alpha);
    bloom = mix(bloom, sage.bloom, sage.alpha);
  }

  // Cascading cosmic ash / starlight motes over robes, shoulders, knees, and floor hem
  let floor_zone = exp(-bm_sq((p.y - 0.80) / 0.12)) * 0.72 * smoothstep(-0.52, -0.35, p.x) * (1.0 - smoothstep(0.35, 0.52, p.x));
  let dust_zone = max(sage.dust_m, floor_zone);
  if (dust_zone > 0.02) {
    let drift = vec2<f32>(sin(t * 0.42) * 0.010, -t * 0.036);
    let d_big = pinpoint_grid(p + drift, 22.0, 0.80, 13.0, t * 1.35, vec2<f32>(4.2, 13.5));
    let d_med = pinpoint_grid(p + drift * 0.72, 44.0, 0.66, 10.0, t * 1.15, vec2<f32>(17.8, 6.4));
    let d_fin = pinpoint_grid(p + drift * 0.45, 92.0, 0.56, 7.8, t * 0.90, vec2<f32>(9.3, 27.2));
    let specks = (d_big * 1.42 + d_med * 0.78 + d_fin * 0.40) * dust_zone;
    lum = lum + specks;
    bloom = max(bloom, clamp(d_big * 0.64 * dust_zone, 0.0, 0.90));
  }

  let stone_tint = mix(vec3<f32>(0.97, 0.98, 1.01), vec3<f32>(1.00, 1.00, 0.99), clamp(lum * 1.2, 0.0, 1.0));
  let col = stone_tint * (lum * intensity);
  let bloom_a = clamp(bloom * smoothstep(0.20, 0.80, lum), 0.0, 1.0);
  return vec4<f32>(col, bloom_a);
}
