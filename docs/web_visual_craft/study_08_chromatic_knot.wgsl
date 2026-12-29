// SPDX-License-Identifier: MIT
// Study 08 — Chromatic Caustic Knot (v2: single 4D Clifford torus knot sampled uniformly + temporal spectral dispersion).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=spin, p1=split, p2=gain, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;
// One turn, in seconds. Rows of bright beads cross black as it turns: any faster and they flash.
const LOOP_S: f32 = 6.40;
// The most the speed dial adds, for the same reason.
const FASTEST: f32 = 1.20;
// How long a bead's light is gathered, in seconds. Each is a short stroke along its own way, so a row of them that
// runs over a spot lights it once and not bead by bead.
const SHUTTER: f32 = 0.050;

// Coprime torus knot integers (p, q): one closed continuous curve on the Clifford torus T^2 in S^3.
const KNOT_P: f32 = 9.0;
const KNOT_Q: f32 = 5.0;

// Uniform curve samples per spectral channel & number of dispersed spectral channels.
const N_SAMPLES: u32 = 1600u;
const N_BANDS: u32 = 7u;

// Gothic-occult spectral palette: arterial blood-crimson -> oxblood ember -> relic amber -> moonlit bone -> spectral jade -> glacial cyan -> twilight amethyst.
// Band 0 keeps strictly zero G/B to hold deep velvety blood-crimson under AgX; channel weights sum to incandescent antique bone-white at caustics.
fn band_rgb(b: u32) -> vec3<f32> {
  var c = vec3<f32>(0.48, 0.02, 1.00);
  if (b == 0u) { c = vec3<f32>(1.00, 0.00, 0.00); }
  else if (b == 1u) { c = vec3<f32>(0.98, 0.12, 0.00); }
  else if (b == 2u) { c = vec3<f32>(0.92, 0.45, 0.01); }
  else if (b == 3u) { c = vec3<f32>(0.46, 0.52, 0.49); }
  else if (b == 4u) { c = vec3<f32>(0.02, 0.80, 0.66); }
  else if (b == 5u) { c = vec3<f32>(0.01, 0.46, 1.00); }
  // Exact per-channel sums (R:3.87, G:2.37, B:3.16) -> warm antique bone-white (1.00, 0.94, 0.90).
  return c * vec3<f32>(1.00 / 3.87, 0.94 / 2.37, 0.90 / 3.16);
}

fn rot_xy(v: vec4<f32>, a: f32) -> vec4<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec4<f32>(v.x * c - v.y * s, v.x * s + v.y * c, v.z, v.w);
}

fn rot_xz(v: vec4<f32>, a: f32) -> vec4<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec4<f32>(v.x * c - v.z * s, v.y, v.x * s + v.z * c, v.w);
}

fn rot_xw(v: vec4<f32>, a: f32) -> vec4<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec4<f32>(v.x * c - v.w * s, v.y, v.z, v.x * s + v.w * c);
}

fn rot_yw(v: vec4<f32>, a: f32) -> vec4<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec4<f32>(v.x, v.y * c - v.w * s, v.z, v.y * s + v.w * c);
}

fn rot_zw(v: vec4<f32>, a: f32) -> vec4<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec4<f32>(v.x, v.y, v.z * c - v.w * s, v.z * s + v.w * c);
}

// Single pure 4D Clifford Torus (p, q) knot rotated in SO(4) and stereographically projected S^3 -> R^3.
// alpha = 1.06 rad + d_pole = 1.33 balances a nearly 1:1 round sphere around a razor-tight horizontal waist (w -> -sa).
// Uniform theta steps naturally separate into crisp jewel beads where |dP/dtheta| surges (w -> +sa)
// and pile up additively into blazing incandescent bone-white caustic ribbons across the inner braid.
fn eval_knot(theta: f32, t: f32, spin: f32) -> vec4<f32> {
  let omega = (TAU / LOOP_S) * (min(spin, 1.0) + (FASTEST - 1.0) * max(spin - 1.0, 0.0) / 1.5);
  let wt = omega * t;

  // Seamless periodic flow along the knot: advances exactly 64 sample slots over LOOP_S.
  let th = theta + (64.0 / f32(N_SAMPLES)) * wt;

  // Torus radii on unit S^3 (alpha = 1.06 rad: ca = 0.4889, sa = 0.8723).
  let ca = 0.4889;
  let sa = 0.8723;
  var q4 = vec4<f32>(
    sa * sin(KNOT_Q * th),
    ca * cos(KNOT_P * th),
    ca * sin(KNOT_P * th),
    sa * cos(KNOT_Q * th)
  );

  // Smooth SO(4) tumble using exact integer harmonics of omega so t=LOOP_S closes seamlessly onto t=0.0s.
  // At t=0 the throat sits horizontally symmetric across y=0; tumbling through XW/YW/ZW unfolds caustics into beads.
  let a_xw = 0.24 * sin(wt);
  let a_yw = 0.16 * sin(wt);
  let a_zw = 0.26 * (1.0 - cos(wt));
  let a_xz = 0.10 + wt;
  let a_xy = -0.06 + 0.14 * sin(wt);

  q4 = rot_xw(q4, a_xw);
  q4 = rot_yw(q4, a_yw);
  q4 = rot_zw(q4, a_zw);
  q4 = rot_xz(q4, a_xz);
  q4 = rot_xy(q4, a_xy);

  // Stereographic projection S^3 -> R^3 from pole (0, 0, 0, d_pole).
  let d_pole = 1.33;
  let den = max(d_pole - q4.w, 0.28);
  let p3 = q4.xyz / den;

  return vec4<f32>(p3, q4.w);
}

fn project_pt(p3: vec3<f32>) -> vec3<f32> {
  let cam_z = 3.35;
  let zz = p3.z + cam_z;
  let persp = cam_z / max(zz, 0.55);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let fit = 0.378 * min_d;
  let nx = (p3.x * persp * fit) / (0.5 * res.x);
  let ny = (p3.y * persp * fit) / (0.5 * res.y);
  return vec3<f32>(nx, ny, zz);
}

struct SplatOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) color: vec3<f32>,
  @location(2) energy: f32,
  @location(3) coc: f32,
  @location(4) @interpolate(flat) half_len: f32,
};

@vertex
fn vs_knot(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> SplatOut {
  let si = iid % N_SAMPLES;
  let bi = iid / N_SAMPLES;

  let t = u.u0.x;
  let spin = clamp(u.u1.x, 0.0, 2.5);
  let split = clamp(u.u1.y, 0.0, 2.5);
  let gain = clamp(u.u1.z, 0.3, 2.0);

  let lam = (f32(bi) / f32(N_BANDS - 1u)) * 2.0 - 1.0;
  let theta = (f32(si) / f32(N_SAMPLES)) * TAU;

  // Pure temporal spectral dispersion on the exact same curve function.
  let dt_disp = lam * split * 0.062 * LOOP_S / 4.80;
  let k_cur = eval_knot(theta, t + dt_disp, spin);
  let pr = project_pt(k_cur.xyz);

  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let sc = min_d / 1080.0;

  // Optical depth-of-field favoring the near hemisphere so sweeping beads sparkle razor crisp.
  let focal_z = 2.60;
  let depth_norm = smoothstep(4.65, 2.05, pr.z);
  let defocus = clamp(abs(pr.z - focal_z) / 1.55, 0.0, 1.0);
  let coc = pow(defocus, 1.25);

  var qx = 0.0;
  var qy = 0.0;
  if (vid == 0u) { qx = -1.0; qy = -1.0; }
  else if (vid == 1u) { qx =  1.0; qy = -1.0; }
  else if (vid == 2u) { qx = -1.0; qy =  1.0; }
  else if (vid == 3u) { qx = -1.0; qy =  1.0; }
  else if (vid == 4u) { qx =  1.0; qy = -1.0; }
  else { qx =  1.0; qy =  1.0; }

  // Cut-jewel optical bokeh radius scaled smoothly with perspective + circle of confusion.
  let base_rad = 5.0 + 5.2 * coc + 2.0 * depth_norm;
  let rad = base_rad * sc;
  let from_px = project_pt(eval_knot(theta, t + dt_disp - 0.5 * SHUTTER, spin).xyz).xy * 0.5 * res;
  let to_px = project_pt(eval_knot(theta, t + dt_disp + 0.5 * SHUTTER, spin).xyz).xy * 0.5 * res;
  let way = to_px - from_px;
  let len = length(way);
  let along = select(vec2<f32>(1.0, 0.0), way / max(len, 1e-4), len > 1e-3);
  let half_len = 0.5 * len / rad;
  let local = vec2<f32>(qx * (1.0 + half_len), qy);
  let px = pr.xy * 0.5 * res + (along * local.x + vec2<f32>(-along.y, along.x) * local.y) * rad;
  let ndc = px / (0.5 * res);

  // Constant emitted flux per uniform sample dtheta so additive overlap generates true incandescent caustics,
  // modulated only by photographic depth falloff & inverse-area CoC energy conservation.
  let area_norm = pow(5.0 / base_rad, 1.32);
  let veil = 0.16 + 0.84 * pow(depth_norm, 1.58);
  // The same light, spread over the length of the stroke.
  let energy = 8.40 * area_norm * veil * gain / (1.0 + 4.0 * half_len);

  var out: SplatOut;
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.local = local;
  out.half_len = half_len;
  out.color = band_rgb(bi);
  out.energy = energy;
  out.coc = coc;
  return out;
}

@fragment
fn fs_knot(in: SplatOut) -> @location(0) vec4<f32> {
  let off = vec2<f32>(max(abs(in.local.x) - in.half_len, 0.0), in.local.y);
  let r2 = dot(off, off);
  if (r2 > 1.0) { discard; }
  let r = sqrt(r2);

  // Near focal plane: blazing crisp optical core + delicate refractive sheath.
  let crisp = exp(-r2 * 23.0) * 1.55 + exp(-r2 * 5.8) * 0.25;
  // Far defocused bokeh: velvety circular disc with delicate diffraction rim.
  let soft = exp(-r2 * 4.2) * 0.50 + exp(-pow((r - 0.58) / 0.19, 2.0)) * 0.15;

  let profile = mix(crisp, soft, smoothstep(0.08, 0.90, in.coc));
  let val = profile * in.energy;

  return vec4<f32>(in.color * val, val);
}
