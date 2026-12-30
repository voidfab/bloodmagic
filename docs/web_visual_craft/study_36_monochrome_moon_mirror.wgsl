// SPDX-License-Identifier: MIT
// Study 36 — Monochrome Moon Mirror (woodcut ink engraving, MRT bloom mask, band-limited GGX ripples).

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
  @location(1) bloom_mask: f32,
};

const Y_HOR: f32 = 0.573;
const FIG_TOP: f32 = 0.193;
const LOOP_OMEGA: f32 = 1.30899694; // BM_TAU / 4.8s seamless reel cadence
// Seven turns of the ripples. The figure in the water bows once in it.
const ROUND: f32 = 33.6;
const OBS_INK: vec3<f32> = vec3<f32>(0.00018, 0.00018, 0.00022);
const BONE_WHITE: vec3<f32> = vec3<f32>(1.000, 0.995, 0.984);
const MOON_WHITE: vec3<f32> = vec3<f32>(1.000, 0.997, 0.990);
const SILVER_COOL: vec3<f32> = vec3<f32>(0.945, 0.962, 0.992);

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

// Fine engraved woodcut cross-stipple screen (fwidth-free analytic antialiasing, zero moire buzz).
fn fine_engraving(pt: vec2<f32>, freq: f32, duty_in: f32, px: f32) -> f32 {
  let d = clamp(duty_in, 0.0, 1.0);
  let r0 = vec2<f32>(0.70710678 * (pt.x + pt.y), 0.70710678 * (pt.x - pt.y));
  let j = (bm_vnoise(pt * 140.0) - 0.5) * 0.24;
  let fw = max(px * freq * 1.15, 0.34);
  let a = bm_aa_box_periodic(r0.x * freq + j, fw, d);
  let b = bm_aa_box_periodic(r0.y * freq - j * 0.9, fw, d);
  let micro_grain = bm_hash21(floor(pt * freq * 0.95));
  let stip = clamp(a * b * 0.65 + (a + b) * 0.175 + (micro_grain - 0.5) * 0.18, 0.0, 1.0);
  let blend = smoothstep(0.60, 1.15, fw);
  return mix(stip, d * (0.85 + 0.30 * micro_grain), blend);
}

fn sd_branch(pt: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, r0: f32, r1: f32) -> vec2<f32> {
  let res = bm_sd_qbezier(pt, a, b, c);
  let rad = mix(r0, r1, bm_pow_safe(res.y, 0.85));
  return vec2<f32>(res.x - rad, res.y);
}

fn ink_qstroke(pt: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, w0: f32, w1: f32, aa: f32) -> f32 {
  let res = bm_sd_qbezier(pt, a, b, c);
  let w = mix(w0, w1, res.y);
  let end_taper = smoothstep(0.0, 0.06, res.y) * smoothstep(1.0, 0.93, res.y);
  return (1.0 - smoothstep(w - aa * 0.55, w + aa * 0.65, res.x)) * (0.25 + 0.75 * end_taper);
}

fn figure_half_width(y: f32, side_s: f32) -> f32 {
  let hy = y - FIG_TOP;
  if (hy <= 0.0) { return 0.0; }
  // Sculpted gothic hood crown rising clearly beneath the moon
  let dome_t = clamp(hy / 0.044, 0.0, 1.0);
  let crown_w = 0.0305 * sqrt(max(1.0 - bm_sq(1.0 - dome_t), 0.0));
  // Soft rounded hood cowl flaring gently into sculptural human shoulders (zero sharp corner pinch!)
  let cowl_up = smoothstep(0.024, 0.058, hy);
  let cowl_pt = exp(-bm_sq((hy - 0.056) / 0.024)) * 0.0085;
  let sh_t = smoothstep(0.042, 0.106, hy);
  let sh_ease = 0.5 - 0.5 * cos(sh_t * BM_PI);
  let sh_base = mix(crown_w + cowl_pt * cowl_up, 0.0625, sh_ease);
  // Nearly vertical monumental cloak shaft (subtle widen from 0.0625 to 0.088)
  let shaft_t = clamp((hy - 0.090) / 0.262, 0.0, 1.0);
  let shaft_w = 0.0625 + 0.0260 * bm_pow_safe(shaft_t, 1.24);
  let cloth_wob = (sin(hy * 27.0 + side_s * 1.9) * 0.0016 + sin(hy * 51.0 - side_s * 1.1) * 0.0007) * shaft_t;
  let main_w = mix(sh_base, shaft_w + cloth_wob, smoothstep(0.088, 0.125, hy));
  // Dramatic pooled cloth puddle hem flaring sideways onto shoreline bank
  let hem_in = smoothstep(0.342, 0.371, hy);
  let lobe_s = select(0.042, 0.037, side_s > 0.0);
  let ruffle = 0.0080 * sin(hy * 255.0 + side_s * 1.8) * (1.0 - smoothstep(0.369, 0.379, hy));
  let hem_flare = hem_in * (lobe_s + 0.008 * sin((hy - 0.342) * 108.0 + side_s * 0.9)) + ruffle * hem_in;
  let top_cut = 1.0 - smoothstep(0.374, 0.381, hy);
  return (main_w + hem_flare) * top_cut;
}

fn figure_hem_bottom(x_rel: f32) -> f32 {
  let ax = abs(x_rel);
  let ripple = 0.0024 * cos(x_rel * 74.0) + 0.0014 * sin(x_rel * 155.0 + 0.6);
  let curl_up = smoothstep(0.088, 0.130, ax) * 0.0042;
  return 0.5705 - curl_up + ripple;
}

fn sd_hood_cavity(q: vec2<f32>) -> f32 {
  // Iconic wide gothic arched diamond hood opening (deep brow peak, full cheeks, crisp chin V)
  let top_y = 0.230;
  let bot_y = 0.289;
  let outside_y = max(top_y - q.y, q.y - bot_y);
  let ay = clamp((q.y - top_y) / (bot_y - top_y), 0.0, 1.0);
  let arch_up = bm_pow_safe(ay, 0.78);
  let arch_dn = bm_pow_safe(max(1.0 - ay, 0.0), 0.46);
  let w_prof = 0.0272 * (1.76 * arch_up * arch_dn) * (0.88 + 0.26 * smoothstep(0.38, 0.80, ay));
  let chin_pinch = 1.0 - 0.14 * smoothstep(0.80, 1.0, ay);
  let w = max(w_prof * chin_pinch, 0.0);
  if (outside_y > 0.0) {
    return length(vec2<f32>(max(abs(q.x) - 0.0005, 0.0), outside_y));
  }
  return abs(q.x) - w;
}

fn cloak_ridge_shade(xn: f32, h: f32) -> f32 {
  // Subtle sculpted 3D linen cylinder luminance modulation flanking major ink folds
  let a = abs(sin((xn + 0.04) * 9.8));
  let b = abs(sin((xn - 0.09) * 16.5));
  let env = smoothstep(0.18, 0.36, h) * (1.0 - smoothstep(0.90, 0.96, h));
  return mix(1.0, 0.88 + 0.12 * (bm_pow_safe(a, 0.45) * 0.65 + bm_pow_safe(b, 0.55) * 0.35), env);
}

// How far the figure in the water has bowed at this second of the round, 0 to 1.
fn bow_at(t: f32) -> f32 {
  return smoothstep(14.0, 18.6, t) * (1.0 - smoothstep(28.2, 33.2, t));
}

// How far a height of the upright figure comes down in a bow: the crown a little, the brow most, the shoulders not at all.
fn bow_drop(y: f32) -> f32 {
  return mix(0.060, 0.080, smoothstep(0.193, 0.230, y)) * (1.0 - smoothstep(0.262, 0.420, y));
}

// The point of the upright figure that a bow moves to q. The head also leans to one side.
fn before_bow(q: vec2<f32>, bow: f32) -> vec2<f32> {
  if (bow <= 0.0 || q.y > 0.420) { return q; }
  var y = q.y;
  for (var i = 0; i < 24; i = i + 1) { y = q.y - bow * bow_drop(y); }
  // The top of the hood turns towards the viewer and looks broader.
  let x = q.x - bow * 0.024 * smoothstep(0.415, 0.31, q.y);
  return vec2<f32>(x / (1.0 + bow * 0.42 * smoothstep(0.390, 0.330, q.y)), y);
}

// Noise that drifts upward. Late in the round it gives way to the noise that the round begins with;
// the sum keeps its contrast.
fn round_noise(at: vec2<f32>, speed: f32, t: f32) -> f32 {
  let moved = t * LOOP_OMEGA * speed;
  let first = bm_vnoise(vec2<f32>(at.x, at.y - moved));
  let w = smoothstep(ROUND - 7.0, ROUND - 0.2, t);
  if (w <= 0.0) { return first; }
  let next = bm_vnoise(vec2<f32>(at.x, at.y - moved + speed * ROUND * LOOP_OMEGA));
  return 0.5 + ((first - 0.5) * (1.0 - w) + (next - 0.5) * w) / sqrt(w * w + (1.0 - w) * (1.0 - w));
}

// Bars drift by a whole number in a round.
fn round_drift(speed: f32, t: f32) -> f32 {
  let all = speed * ROUND * LOOP_OMEGA;
  return t * LOOP_OMEGA * speed + (round(all) - all) * smoothstep(ROUND - 12.0, ROUND - 0.2, t);
}

// Returns vec4(coverage, hdr_val, bloom_mask, cav_cov)
fn eval_figure(q: vec2<f32>, t: f32, px: f32, is_refl: bool) -> vec4<f32> {
  if (q.y < FIG_TOP - 0.006 || q.y > 0.576) { return vec4<f32>(0.0); }
  let h = clamp((q.y - FIG_TOP) / (0.571 - FIG_TOP), 0.0, 1.0);
  let sway = sin(t * LOOP_OMEGA - h * 3.8) * 0.0020 * bm_pow_safe(h, 1.75);
  let xr = q.x - sway;
  let side_s = select(-1.0, 1.0, xr >= 0.0);
  let hw = figure_half_width(q.y, side_s);
  let bot_y = figure_hem_bottom(xr);
  let d_side = abs(xr) - hw;
  let d_top = FIG_TOP - q.y;
  let d_bot = q.y - bot_y;
  let sd_body = max(max(d_side, d_top), d_bot);
  let aa = select(px * 0.85, px * 0.95, is_refl);
  let cov = 1.0 - smoothstep(-aa, aa, sd_body);
  if (cov <= 0.001) { return vec4<f32>(0.0); }

  let fq = vec2<f32>(xr, q.y);
  let cav_sd = sd_hood_cavity(fq);
  let cav_cov = 1.0 - smoothstep(-aa * 0.8, aa * 0.8, cav_sd);
  // Crisp thin black overhanging brow contour lip around face opening
  let cav_rim = (1.0 - smoothstep(-aa * 0.5, 0.0012, abs(cav_sd - 0.0002))) * (1.0 - cav_cov);

  // Explicit calligraphic Bezier woodcut drapery creases (vertical zone guards keep frame time crisp)
  let sw = sin(t * LOOP_OMEGA - 2.2) * 0.0015;
  var ink = cav_rim * 0.92;
  if (q.y < 0.312) {
    ink = max(ink, ink_qstroke(fq, vec2<f32>(-0.023, 0.214), vec2<f32>(-0.044, 0.250), vec2<f32>(-0.036, 0.265), 0.00078, 0.00058, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(-0.036, 0.265), vec2<f32>(-0.017, 0.279), vec2<f32>(0.000, 0.296), 0.00068, 0.00084, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(0.023, 0.214), vec2<f32>(0.044, 0.250), vec2<f32>(0.036, 0.265), 0.00078, 0.00058, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(0.036, 0.265), vec2<f32>(0.017, 0.279), vec2<f32>(0.000, 0.296), 0.00068, 0.00084, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(-0.028, 0.228), vec2<f32>(-0.032, 0.252), vec2<f32>(-0.017, 0.276), 0.00046, 0.00034, aa) * 0.65);
    ink = max(ink, ink_qstroke(fq, vec2<f32>(0.028, 0.228), vec2<f32>(0.032, 0.252), vec2<f32>(0.017, 0.276), 0.00046, 0.00034, aa) * 0.65);
  }
  if (q.y > 0.262) {
    ink = max(ink, ink_qstroke(fq, vec2<f32>(-0.056, 0.268), vec2<f32>(-0.062, 0.415), vec2<f32>(-0.078 + sw, 0.548), 0.00055, 0.00095, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(-0.044, 0.276), vec2<f32>(-0.047, 0.422), vec2<f32>(-0.058 + sw, 0.556), 0.00078, 0.00105, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(-0.032, 0.294), vec2<f32>(-0.033, 0.430), vec2<f32>(-0.036 + sw, 0.548), 0.00045, 0.00075, aa) * 0.85);
    ink = max(ink, ink_qstroke(fq, vec2<f32>(-0.014, 0.304), vec2<f32>(-0.019, 0.438), vec2<f32>(-0.015 + sw, 0.562), 0.00062, 0.00088, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(-0.004, 0.302), vec2<f32>(-0.005, 0.382), vec2<f32>(-0.007 + sw * 0.5, 0.448), 0.00040, 0.00025, aa) * 0.72);
    ink = max(ink, ink_qstroke(fq, vec2<f32>(0.007, 0.304), vec2<f32>(0.009, 0.425), vec2<f32>(0.005 + sw, 0.554), 0.00048, 0.00078, aa) * 0.88);
    ink = max(ink, ink_qstroke(fq, vec2<f32>(0.019, 0.296), vec2<f32>(0.024, 0.442), vec2<f32>(0.028 + sw, 0.560), 0.00070, 0.00095, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(0.038, 0.280), vec2<f32>(0.044, 0.424), vec2<f32>(0.052 + sw, 0.558), 0.00082, 0.00105, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(0.052, 0.270), vec2<f32>(0.062, 0.412), vec2<f32>(0.074 + sw, 0.546), 0.00050, 0.00082, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(-0.001, 0.312), vec2<f32>(-0.002, 0.340), vec2<f32>(-0.004, 0.368), 0.00034, 0.00018, aa) * 0.65);
    ink = max(ink, ink_qstroke(fq, vec2<f32>(0.031, 0.300), vec2<f32>(0.033, 0.365), vec2<f32>(0.035, 0.412), 0.00034, 0.00020, aa) * 0.58);
    ink = max(ink, ink_qstroke(fq, vec2<f32>(-0.024, 0.348), vec2<f32>(-0.026, 0.418), vec2<f32>(-0.028, 0.478), 0.00036, 0.00022, aa) * 0.62);
  }

  // Crumpled pooled hem ink strokes anchoring fabric onto shoreline bank
  if (h > 0.88) {
    ink = max(ink, ink_qstroke(fq, vec2<f32>(-0.118, 0.559), vec2<f32>(-0.088, 0.548), vec2<f32>(-0.060, 0.562), 0.00062, 0.00048, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(-0.095, 0.567), vec2<f32>(-0.062, 0.558), vec2<f32>(-0.028, 0.568), 0.00058, 0.00042, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(-0.036, 0.565), vec2<f32>(-0.002, 0.554), vec2<f32>(0.032, 0.567), 0.00055, 0.00042, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(0.056, 0.562), vec2<f32>(0.086, 0.548), vec2<f32>(0.114, 0.560), 0.00060, 0.00046, aa));
    ink = max(ink, ink_qstroke(fq, vec2<f32>(0.034, 0.567), vec2<f32>(0.068, 0.558), vec2<f32>(0.096, 0.567), 0.00054, 0.00040, aa));
    // Dark ambient contact shadow crease along bottom hem resting on mossy shore
    let bot_ao = smoothstep(bot_y - 0.0022, bot_y - 0.0002, q.y);
    ink = max(ink, bot_ao * 0.72);
  }

  // Stark bone-ivory HDR luminance sculpted softly by cylinder ridge & hood backlight
  let xn = clamp(xr / max(hw, 0.015), -1.0, 1.0);
  let ridge = cloak_ridge_shade(xn, h);
  let hood_lift = exp(-bm_sq(h / 0.22)) * 1.15;
  let rim_back = exp(-max(-sd_body, 0.0) * 260.0) * (1.0 - smoothstep(0.28, 0.56, h));
  let cloth_hdr = (6.4 * ridge + hood_lift + rim_back * 1.6);

  // Subtle dark halftone shade strictly inside deep upper cowl wing shadow
  let cowl_sh = exp(-bm_sq((xr - sign(xr) * 0.025) / 0.012) - bm_sq((q.y - 0.264) / 0.014)) * 0.14;
  let lit_hdr = mix(cloth_hdr * (1.0 - cowl_sh), 0.0004, clamp(ink, 0.0, 1.0));
  let final_hdr = mix(lit_hdr, 0.00012, cav_cov);

  // Subtle delicate bloom mask strictly along backlit hood crown & upper rim (pure black stays 0.0)
  let bloom_m = clamp((rim_back * 0.44 + hood_lift * 0.12) * (1.0 - ink) * (1.0 - cav_cov), 0.0, 0.54);
  return vec4<f32>(cov, final_hdr, bloom_m, cav_cov);
}

fn eval_trees(p: vec2<f32>, t: f32, px: f32, aspect: f32) -> vec2<f32> {
  let he = aspect * 0.5;
  let sway = sin(t * LOOP_OMEGA) * 0.0012 * (1.0 - smoothstep(0.0, 0.34, p.y));
  let q = vec2<f32>(p.x + sway, p.y);
  let qa = vec2<f32>(p.x + sway * 1.5, p.y);

  // Wide framing trunks hugging upper corners closely like the stark woodcut reference
  let lt1 = sd_branch(q, vec2<f32>(-he - 0.008, 0.338), vec2<f32>(-he + 0.026, 0.235), vec2<f32>(-he + 0.052, 0.125), 0.0128, 0.0084);
  let lt2 = sd_branch(q, vec2<f32>(-he + 0.051, 0.130), vec2<f32>(-he + 0.068, 0.062), vec2<f32>(-he + 0.056, -0.015), 0.0085, 0.0062);
  let lb1 = sd_branch(qa, vec2<f32>(-he + 0.044, 0.168), vec2<f32>(-he + 0.088, 0.118), vec2<f32>(-he + 0.132, 0.072), 0.0040, 0.0009);
  let lb2 = sd_branch(qa, vec2<f32>(-he + 0.056, 0.118), vec2<f32>(-he + 0.028, 0.076), vec2<f32>(-he - 0.008, 0.036), 0.0038, 0.0011);
  let lb3 = sd_branch(qa, vec2<f32>(-he + 0.064, 0.076), vec2<f32>(-he + 0.100, 0.048), vec2<f32>(-he + 0.134, 0.028), 0.0024, 0.0007);
  let lb4 = sd_branch(qa, vec2<f32>(-he + 0.038, 0.195), vec2<f32>(-he + 0.016, 0.148), vec2<f32>(-he - 0.008, 0.116), 0.0030, 0.0008);
  let lb5 = sd_branch(qa, vec2<f32>(-he + 0.082, 0.125), vec2<f32>(-he + 0.108, 0.104), vec2<f32>(-he + 0.122, 0.086), 0.0016, 0.0006);

  let rt1 = sd_branch(q, vec2<f32>(he + 0.010, 0.395), vec2<f32>(he - 0.022, 0.275), vec2<f32>(he - 0.048, 0.148), 0.0130, 0.0084);
  let rt2 = sd_branch(q, vec2<f32>(he - 0.047, 0.154), vec2<f32>(he - 0.066, 0.072), vec2<f32>(he - 0.056, -0.015), 0.0085, 0.0062);
  let rb1 = sd_branch(qa, vec2<f32>(he - 0.042, 0.180), vec2<f32>(he - 0.084, 0.128), vec2<f32>(he - 0.126, 0.080), 0.0040, 0.0009);
  let rb2 = sd_branch(qa, vec2<f32>(he - 0.054, 0.122), vec2<f32>(he - 0.026, 0.078), vec2<f32>(he + 0.010, 0.040), 0.0038, 0.0011);
  let rb3 = sd_branch(qa, vec2<f32>(he - 0.062, 0.080), vec2<f32>(he - 0.098, 0.050), vec2<f32>(he - 0.132, 0.026), 0.0024, 0.0007);
  let rb4 = sd_branch(qa, vec2<f32>(he - 0.032, 0.268), vec2<f32>(he - 0.012, 0.214), vec2<f32>(he + 0.008, 0.172), 0.0030, 0.0009);
  let rb5 = sd_branch(qa, vec2<f32>(he - 0.076, 0.132), vec2<f32>(he - 0.100, 0.110), vec2<f32>(he - 0.116, 0.092), 0.0016, 0.0006);

  let d_left = min(min(min(lt1.x, lt2.x), min(lb1.x, lb2.x)), min(min(lb3.x, lb4.x), lb5.x));
  let d_right = min(min(min(rt1.x, rt2.x), min(rb1.x, rb2.x)), min(min(rb3.x, rb4.x), rb5.x));
  let d_all = min(d_left, d_right);
  let cov = 1.0 - smoothstep(-px * 0.85, px * 0.85, d_all);
  if (cov <= 0.001) { return vec2<f32>(0.0); }

  let inner_rim = select(smoothstep(-0.009, 0.005, -(p.x - (-he + 0.068))), smoothstep(-0.009, 0.005, p.x - (he - 0.062)), p.x > 0.0);
  let outline = smoothstep(-px * 1.45, -px * 0.2, d_all);
  let bark = bm_fbm4(vec2<f32>(p.x * 85.0, p.y * 22.0));
  let duty = mix(0.30, 0.56, inner_rim) * (0.78 + 0.40 * bark);
  let stip = fine_engraving(p, 410.0, duty, px);
  let shade = mix(0.055, 0.27, stip) * (1.0 - outline * 0.88);
  return vec2<f32>(cov, shade);
}

fn eval_canopy(p: vec2<f32>, t: f32, px: f32, aspect: f32) -> vec2<f32> {
  if (p.y > 0.165) { return vec2<f32>(0.0); }
  let he = aspect * 0.5;
  let ax = abs(p.x);
  let sway = sin(t * LOOP_OMEGA * 2.0 + p.x * 18.0) * 0.0010;
  let q = vec2<f32>(ax, p.y + sway);
  let side_id = select(0.0, 23.7, p.x > 0.0);

  // Airy scalloped leaf sprig clusters hugging upper branches, keeping central sky pure & open
  let c1 = exp(-bm_sq((q.x - (he - 0.025)) / 0.068) - bm_sq((q.y - 0.028) / 0.058));
  let c2 = exp(-bm_sq((q.x - (he - 0.095)) / 0.048) - bm_sq((q.y - 0.052) / 0.046));
  let c3 = exp(-bm_sq((q.x - (he - 0.052)) / 0.042) - bm_sq((q.y - 0.098) / 0.036));
  let c4 = exp(-bm_sq((q.x - (he - 0.132)) / 0.034) - bm_sq((q.y - 0.020) / 0.032));
  let env = max(max(c1, c2 * 0.92), max(c3 * 0.82, c4 * 0.72));
  if (env < 0.16) { return vec2<f32>(0.0); }

  // Perforated lacy leaf cutouts so pure black sky & stars gleam through the twigs
  let lace = bm_fbm4(vec2<f32>(q.x * 38.0 + side_id, q.y * 42.0));
  let leaf_s = bm_vnoise(vec2<f32>(q.x * 135.0 - side_id, q.y * 135.0));
  let field = env * (0.36 + 0.90 * lace + 0.34 * leaf_s) - 0.20 * smoothstep(0.07, 0.15, q.y);
  let cov = smoothstep(0.54, 0.61, field);
  if (cov <= 0.001) { return vec2<f32>(0.0); }

  let moon_face = smoothstep(0.26, 0.11, ax);
  let edge_rim = smoothstep(0.60, 0.49, field);
  let stip = fine_engraving(p, 420.0, mix(0.26, 0.54, max(edge_rim * 0.65, moon_face * 0.75)), px);
  return vec2<f32>(cov, mix(0.035, 0.21, stip));
}

fn eval_shrubs_and_grass(p: vec2<f32>, t: f32, px: f32, aspect: f32) -> vec2<f32> {
  if (p.y < 0.395 || p.y > Y_HOR + 0.002) { return vec2<f32>(0.0); }
  let he = aspect * 0.5;
  let ax = abs(p.x);
  let side_id = select(0.0, 14.3, p.x > 0.0);

  // Billowing organic multi-lobed bush mounds rising gracefully toward outer frame borders
  let t_edge = clamp((ax - 0.072) / (he - 0.072), 0.0, 1.0);
  let base_curve = 0.556 - 0.095 * bm_pow_safe(t_edge, 1.05);
  let mound = 0.028 * sin(ax * 38.0 + side_id * 0.4) * smoothstep(0.075, 0.125, ax);
  let scallop = (bm_fbm4(vec2<f32>(p.x * 32.0 + side_id, p.y * 16.0)) - 0.5) * 0.034;
  let leaf_t = (bm_vnoise(vec2<f32>(p.x * 135.0, p.y * 120.0)) - 0.5) * 0.014;
  let bush_top = base_curve - mound * 0.45 + scallop + leaf_t;
  let bush_cov = smoothstep(bush_top - px * 0.9, bush_top + px * 0.9, p.y) * smoothstep(0.055, 0.095, ax);

  // Subtle lacy dark holes along upper bush crest
  let bush_hole = smoothstep(0.28, 0.55, bm_vnoise(vec2<f32>(p.x * 105.0, p.y * 105.0)));
  let top_zone = 1.0 - smoothstep(0.0, 0.018, p.y - bush_top);
  let bush_final = bush_cov * (1.0 - top_zone * (1.0 - bush_hole) * 0.65);

  // Grounding stippled shoreline moss bank spanning under figure hem
  let moss_top = 0.559 + (bm_vnoise(vec2<f32>(p.x * 78.0, 4.1)) - 0.5) * 0.004;
  let moss_cov = smoothstep(moss_top - px, moss_top + px, p.y);
  var cov = max(bush_final, moss_cov);
  var shade = 0.0;
  if (cov > 0.001) {
    let top_rim = smoothstep(0.025, 0.0, p.y - bush_top) * bush_final;
    let duty = mix(0.24, 0.48, top_rim * 0.72 + moss_cov * 0.28);
    let stip = fine_engraving(p, 405.0, duty, px);
    shade = mix(0.028, 0.19, stip);
    // Crisp dark ink bank edge kissing mirror water
    let bank_line = smoothstep(Y_HOR - 0.0025, Y_HOR, p.y);
    shade = shade * (1.0 - bank_line * 0.65);
  }

  // Arching delicate woodcut grass blades flanking both sides of the figure
  var blade_cov = 0.0;
  for (var i = 0; i < 24; i = i + 1) {
    let fi = f32(i);
    let sgn = select(-1.0, 1.0, i >= 12);
    let idx = f32(i % 12);
    let bx = sgn * (0.118 + idx * 0.0132 + (bm_hash21(vec2<f32>(fi, 3.3)) - 0.5) * 0.010);
    let bh = 0.024 + bm_hash21(vec2<f32>(fi, 8.7)) * 0.048;
    let lean = (bm_hash21(vec2<f32>(fi, 5.1)) - 0.48) * 0.040 - sgn * 0.008;
    let sway = sin(t * LOOP_OMEGA + fi * 0.85) * 0.0024;
    let a = vec2<f32>(bx, Y_HOR - 0.002);
    let b = vec2<f32>(bx + lean * 0.28 + sway * 0.3, Y_HOR - bh * 0.58);
    let c = vec2<f32>(bx + lean + sway, Y_HOR - bh);
    let bl = sd_branch(p, a, b, c, 0.00125, 0.00014);
    let bc = 1.0 - smoothstep(-px * 0.6, px * 0.6, bl.x);
    blade_cov = max(blade_cov, bc);
  }
  if (blade_cov > 0.001) {
    // Crisp dark ink outline around each pale grass blade so it reads effortlessly over stippled bush
    cov = max(cov, blade_cov);
    shade = mix(shade, 0.035 + 0.34 * smoothstep(Y_HOR - 0.004, Y_HOR - 0.042, p.y), blade_cov * 0.88);
  }
  return vec2<f32>(cov, shade);
}

fn eval_stars(p: vec2<f32>, t: f32, px: f32, is_refl: bool) -> f32 {
  var lum = 0.0;
  let stretch = select(1.0, 2.2, is_refl);
  let sp = vec2<f32>(p.x / stretch, p.y);

  // Tier 1: crisp pinpoint stars
  let g1 = 0.032;
  let id1 = floor(sp / g1);
  let h1 = bm_hash22(id1 + vec2<f32>(3.1, 7.7));
  if (h1.x > 0.56) {
    let ctr = (id1 + 0.16 + 0.68 * h1) * g1;
    let d = length(vec2<f32>((sp.x - ctr.x) * stretch, sp.y - ctr.y));
    let r = (0.00062 + 0.00048 * bm_hash21(id1 + 19.3)) * select(1.0, 0.80, is_refl);
    let eff = max(r, px * 0.54);
    let energy = bm_sq(r / eff);
    let tw = 0.82 + 0.18 * sin(t * LOOP_OMEGA * (1.0 + step(0.5, h1.y)) + h1.y * BM_TAU);
    lum = max(lum, (1.0 - smoothstep(eff * 0.15, eff * 1.15, d)) * energy * tw * 2.1);
  }
  // Tier 2: dense woodcut silver stipple powder
  let g2 = 0.0145;
  let id2 = floor(sp / g2);
  let h2 = bm_hash22(id2 + vec2<f32>(11.3, 4.9));
  if (h2.x > 0.52) {
    let ctr2 = (id2 + 0.18 + 0.64 * h2) * g2;
    let d2 = length(vec2<f32>((sp.x - ctr2.x) * stretch, sp.y - ctr2.y));
    let r2 = 0.00042 + 0.00032 * h2.y;
    let eff2 = max(r2, px * 0.52);
    let e2 = bm_sq(r2 / eff2);
    let tw2 = 0.86 + 0.14 * sin(t * LOOP_OMEGA + h2.y * BM_TAU * 2.0);
    lum = max(lum, (1.0 - smoothstep(eff2 * 0.10, eff2 * 1.15, d2)) * e2 * tw2 * 1.65);
  }
  // Tier 3: ultra-fine archival dust specks
  let g3 = 0.0092;
  let id3 = floor(sp / g3);
  let h3 = bm_hash21(id3 + vec2<f32>(29.1, 41.7));
  if (h3 > 0.72 && !is_refl) {
    let ctr3 = (id3 + vec2<f32>(bm_hash21(id3 + 1.1), bm_hash21(id3 + 5.7)) * 0.6 + 0.2) * g3;
    let d3 = length(sp - ctr3);
    let eff3 = max(0.00034, px * 0.52);
    lum = max(lum, (1.0 - smoothstep(0.0, eff3 * 1.2, d3)) * 0.95);
  }
  return lum;
}

@fragment
fn fs_main(in: VsOut) -> FragOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let px = 1.0 / res.y;
  let p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y);
  let seconds = u.u0.x * max(u.u1.x, 0.0);
  let t = seconds - ROUND * floor(seconds / ROUND);

  var col = OBS_INK;
  var bloom_m = 0.0;

  if (p.y <= Y_HOR) {
    // Pure glass-obsidian sky populated by razor-fine stipple star powder
    let star_env = smoothstep(Y_HOR - 0.015, 0.42, p.y);
    let moon_ctr = vec2<f32>(0.0, 0.084);
    let moon_edge_perturb = (bm_vnoise(vec2<f32>(atan2(p.y - moon_ctr.y, p.x) * 11.0, 2.3)) - 0.5) * 0.00038;
    let moon_d = length(p - moon_ctr) - (0.0550 + moon_edge_perturb);
    let moon_clear = smoothstep(-0.001, 0.014, moon_d);
    let stars = eval_stars(p, t, px, false) * star_env * moon_clear;
    col = col + SILVER_COOL * stars;

    // Razor-tight silver edge aura keeping surrounding obsidian sky glass-pure black
    let tight_corona = exp(-max(moon_d, 0.0) * 105.0) * 0.11;
    col = col + MOON_WHITE * tight_corona;
    bloom_m = max(bloom_m, smoothstep(0.05, 0.11, tight_corona) * 0.26);

    let moon_cov = 1.0 - smoothstep(-px * 0.85, px * 0.85, moon_d);
    if (moon_cov > 0.001) {
      let mr = clamp(length(p - moon_ctr) / 0.0550, 0.0, 1.0);
      let maria = (bm_fbm4((p - moon_ctr) * 30.0 + vec2<f32>(1.7, 3.2)) - 0.5) * 0.040;
      let moon_hdr = 9.0 * (1.0 - 0.045 * bm_sq(mr) + maria);
      col = mix(col, MOON_WHITE * moon_hdr, moon_cov);
      bloom_m = max(bloom_m, moon_cov * 0.36);
    }

    // Framing sinuous woodcut trees & twigs
    let trees = eval_trees(p, t, px, aspect);
    if (trees.x > 0.001) {
      col = mix(col, BONE_WHITE * trees.y, trees.x);
      bloom_m = bloom_m * (1.0 - trees.x);
    }

    // Airy lacy canopy leaf sprig clusters
    let canopy = eval_canopy(p, t, px, aspect);
    if (canopy.x > 0.001) {
      col = mix(col, BONE_WHITE * canopy.y, canopy.x);
      bloom_m = bloom_m * (1.0 - canopy.x);
    }

    // Shoreline billowing shrubs, moss bank & arching grass blades
    let shore = eval_shrubs_and_grass(p, t, px, aspect);
    if (shore.x > 0.001) {
      col = mix(col, BONE_WHITE * shore.y, shore.x);
      bloom_m = bloom_m * (1.0 - shore.x);
    }

    // Hero hooded cloaked figure standing silently on shoreline
    let fig = eval_figure(p, t, px, false);
    if (fig.x > 0.001) {
      col = mix(col, BONE_WHITE * fig.y, fig.x);
      bloom_m = mix(bloom_m, fig.z, fig.x);
    }
  } else {
    // Obsidian mirror lake with crisp woodcut horizontal comb-ripple reflection
    let y_d = p.y - Y_HOR;
    let depth_n = clamp(y_d / (1.0 - Y_HOR), 0.0, 1.0);
    let w_t = t * LOOP_OMEGA;

    // Fine serrated horizontal water oscillation (calm straight mid-column, sharp comb fins at inverted hood!)
    let n_long = round_noise(vec2<f32>(p.x * 9.0, p.y * 18.0), 0.35, t) - 0.5;
    let n_serr = round_noise(vec2<f32>(p.x * 16.0, p.y * 135.0), 0.85, t) - 0.5;
    let w_fine = sin(p.y * 235.0 - w_t * 2.0 + n_long * 4.5);
    let w_mid = sin(p.y * 92.0 - w_t + sin(p.x * 18.0 + w_t) * 0.55);
    let w_comb = sin(p.y * 340.0 - w_t * 3.0 + n_serr * 5.2);

    // Subtle crisp wobble mid-body, dramatic serrated horizontal comb spikes near inverted hood bottom (y_d > 0.25)
    let bot_serr = smoothstep(0.22, 0.36, depth_n * (1.0 - Y_HOR));
    // The water is calmer round a bowed head, so that hood and opening can be made out.
    let bow = bow_at(t);
    let wob_amp = 0.0014 + 0.0022 * depth_n + 0.0115 * (1.0 - 0.72 * bow) * bm_pow_safe(bot_serr, 1.45);
    let dx_rip = (w_fine * 0.45 + w_comb * 0.55) * wob_amp;

    // Mirror vertical mapping: figure top (0.194) reflects down to ~0.952, inverted black void at ~0.88..0.92
    let y_src = Y_HOR - y_d * 0.99;
    let refl_scale_x = mix(1.02, 0.96, depth_n);
    let q_ref = vec2<f32>((p.x + dx_rip) / refl_scale_x, y_src);

    // Band-limited GGX moonlit sheen along grazing horizontal water wavelets
    let nw = bm_safe_norm(vec3<f32>(n_serr * 0.06, -0.20 + (w_mid * 0.35 + w_fine * 0.45) * 0.38, 0.93));
    let view_d = bm_safe_norm(vec3<f32>(0.0, 0.16, 0.98));
    let light_m = bm_safe_norm(vec3<f32>(0.0, 0.55, 0.83));
    let half_m = bm_safe_norm(view_d + light_m);
    let ggx = bm_ocean_ggx_bandlimited(0.135, dot(nw, view_d), dot(nw, half_m), px * 4.0);
    let glint = clamp(ggx * 0.20, 0.0, 1.0);

    // Sparse delicate reflected star flecks dotted across pure obsidian mirror water
    let water_stars = eval_stars(vec2<f32>(p.x + dx_rip * 0.4, p.y), t, px, true) * (0.45 + 0.55 * glint) * smoothstep(0.018, 0.09, y_d);
    col = col + SILVER_COOL * water_stars * 0.82;

    let r_fig = eval_figure(before_bow(q_ref, bow), t, px, true);
    if (r_fig.x > 0.001) {
      // Broken organic woodcut dash cuts (no ruled notebook lines!)
      let shore_br = smoothstep(0.24, 0.62, round_noise(vec2<f32>(p.x * 16.0, y_d * 85.0), 0.3, t));
      let shore_bars = mix(1.0, bm_aa_box_periodic(y_d * 190.0 - round_drift(0.48, t) + n_long * 0.48, px * 190.0 * 1.15, 0.52), 0.38 + 0.62 * shore_br);
      let mid_cuts_a = bm_aa_box_periodic(p.y * 102.0 - round_drift(0.32, t) + n_long * 1.55 + sin(p.x * 26.0 + w_t * 0.5 + BM_PI * smoothstep(ROUND - 12.0, ROUND - 0.2, t)) * 0.14, px * 102.0 * 1.15, 0.80);
      let dash_len = smoothstep(0.46, 0.72, round_noise(vec2<f32>(p.x * 17.0 + 1.3, p.y * 62.0), 0.28, t));
      let dash_len2 = smoothstep(0.42, 0.74, round_noise(vec2<f32>(p.x * 9.5 - 2.7, p.y * 125.0), 0.4, t));
      let mid_slice = mix(1.0, mid_cuts_a, max(dash_len, dash_len2 * 0.55));

      let bot_slice = bm_aa_box_periodic(p.y * 145.0 - round_drift(0.65, t) + n_serr * 0.85 + w_mid * 0.20, px * 145.0 * 1.15, 0.64);
      let top_m = 1.0 - smoothstep(0.008, 0.044, y_d);
      let bot_m = smoothstep(0.27, 0.35, y_d);

      var slice = mix(mid_slice, shore_bars, top_m);
      slice = mix(slice, bot_slice * (0.38 + 0.62 * mid_cuts_a), bot_m * (1.0 - 0.75 * bow));
      let void_slash = (1.0 - smoothstep(0.32, 0.60, sin(p.y * 285.0 - w_t * 2.0 + n_long * 4.2))) * r_fig.w * bot_m * (1.0 - bow);

      let refl_val = mix(r_fig.y * (0.94 + 0.18 * glint), 6.4, void_slash * 0.44);
      let refl_cov = max(r_fig.x * slice, void_slash * 0.38 * r_fig.x);
      col = mix(col, mix(BONE_WHITE, SILVER_COOL, 0.08 * depth_n) * refl_val, refl_cov);
      let glint_mask = smoothstep(0.26, 0.75, glint) * smoothstep(3.8, 6.8, refl_val);
      bloom_m = max(bloom_m, refl_cov * (0.12 + 0.34 * glint_mask) * (1.0 - r_fig.w));
    }

    // Broken undulating shoreline ripple streaks flanking the pooled hem just below horizon
    if (y_d < 0.044) {
      let sh_fade = exp(-y_d * 60.0);
      let flare_w = exp(-bm_sq(p.x / 0.175));
      let bar = bm_aa_box_periodic(y_d * 195.0 - round_drift(0.45, t) + n_long * 0.75, px * 195.0 * 1.15, 0.34);
      let break_n = smoothstep(0.40, 0.70, bm_vnoise(vec2<f32>(p.x * 19.0, y_d * 120.0)));
      let sh_glint = sh_fade * flare_w * bar * break_n;
      col = col + BONE_WHITE * sh_glint * 3.6;
      bloom_m = max(bloom_m, sh_glint * 0.22);
    }

    // Sparse broken organic ink wave pools in bottom-left & bottom-right corners
    let corner_x = smoothstep(0.115, 0.245, abs(p.x));
    let corner_y = smoothstep(0.895, 0.968, p.y);
    if (corner_x * corner_y > 0.01) {
      let c_bar = bm_aa_box_periodic(p.y * 122.0 + sin(p.x * 24.0 + w_t) * 0.42 - round_drift(0.24, t), px * 122.0 * 1.25, 0.20);
      let c_br = smoothstep(0.50, 0.76, round_noise(vec2<f32>(p.x * 18.0 + 3.0, p.y * 42.0), 0.2, t));
      let c_val = corner_x * corner_y * c_bar * c_br;
      col = col + SILVER_COOL * c_val * (0.62 + 0.32 * glint);
    }

    // Razor shoreline ink divide right at horizon
    let seam = exp(-y_d * 780.0);
    col = col * (1.0 - seam * 0.94);
  }

  col = clamp(max(col, OBS_INK * 0.5), vec3<f32>(0.0), vec3<f32>(24.0));
  return FragOut(vec4<f32>(col, 1.0), clamp(bloom_m, 0.0, 1.0));
}
