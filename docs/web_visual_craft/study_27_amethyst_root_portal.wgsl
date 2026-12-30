// SPDX-License-Identifier: MIT
// Study 27 — Amethyst Root Portal (4x MSAA SDF sculpted trunk, cratered lunar orb, woven 3D briar cage, seam-free vortex rift).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

struct Seg {
  a: vec4<f32>, // p0.xyz, r0
  b: vec4<f32>, // p1.xyz, r1
  c: vec4<f32>, // u0, u1, seed, role (0=outer, 1=cage, 2=root_toe, 3=rear)
  d: vec4<f32>, // sway_w, ao_base, rim_boost, fork_lvl
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var<storage, read> segs: array<Seg>;

const CAM_Z: f32 = 2.40;
const ORB_C: vec3<f32> = vec3<f32>(0.0, 0.072, 0.0);
const ORB_R: f32 = 0.256;
const PORTAL_C: vec2<f32> = vec2<f32>(0.0, 0.056);
const GROUND_Y: f32 = -0.422;

fn depth_of(z_world: f32) -> f32 {
  return clamp(0.5 - z_world * 0.72, 0.01, 0.99);
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = clamp(0.5 + 0.5 * (b - a) / max(k, 1e-5), 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

fn hash21(p: vec2<f32>) -> f32 {
  let q = fract(p * vec2<f32>(123.34, 456.21));
  let s = q + dot(q, q + 45.32);
  return fract(s.x * s.y);
}

fn hash31(p: vec3<f32>) -> f32 {
  let q = fract(p * vec3<f32>(0.1031, 0.1030, 0.0973));
  let s = q + dot(q, q.yxz + 33.33);
  return fract((s.x + s.y) * s.z);
}

fn vnoise2(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2<f32>(1.0, 0.0));
  let c = hash21(i + vec2<f32>(0.0, 1.0));
  let d = hash21(i + vec2<f32>(1.0, 1.0));
  return mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
}

fn vnoise3(p: vec3<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (3.0 - 2.0 * f);
  let n000 = hash31(i);
  let n100 = hash31(i + vec3<f32>(1.0, 0.0, 0.0));
  let n010 = hash31(i + vec3<f32>(0.0, 1.0, 0.0));
  let n110 = hash31(i + vec3<f32>(1.0, 1.0, 0.0));
  let n001 = hash31(i + vec3<f32>(0.0, 0.0, 1.0));
  let n101 = hash31(i + vec3<f32>(1.0, 0.0, 1.0));
  let n011 = hash31(i + vec3<f32>(0.0, 1.0, 1.0));
  let n111 = hash31(i + vec3<f32>(1.0, 1.0, 1.0));
  let nx00 = mix(n000, n100, w.x);
  let nx10 = mix(n010, n110, w.x);
  let nx01 = mix(n001, n101, w.x);
  let nx11 = mix(n011, n111, w.x);
  return mix(mix(nx00, nx10, w.y), mix(nx01, nx11, w.y), w.z);
}

fn fbm2(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var v = 0.0;
  var a = 0.5;
  let rot = mat2x2<f32>(0.80, -0.60, 0.60, 0.80);
  for (var i = 0; i < 4; i++) {
    v += a * vnoise2(p);
    p = rot * p * 2.04 + vec2<f32>(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

fn fbm3(p_in: vec3<f32>) -> f32 {
  var p = p_in;
  var v = 0.0;
  var a = 0.5;
  for (var i = 0; i < 4; i++) {
    v += a * vnoise3(p);
    p = vec3<f32>(
      p.x * 1.56 - p.z * 1.24 + 9.1,
      p.y * 1.98 + 4.3,
      p.x * 1.24 + p.z * 1.56 + 13.7
    );
    a *= 0.5;
  }
  return v;
}

fn rot2(ang: f32) -> mat2x2<f32> {
  let c = cos(ang);
  let s = sin(ang);
  return mat2x2<f32>(c, -s, s, c);
}

fn cmul(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
  return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

fn sd_taper_cap(p: vec3<f32>, a: vec3<f32>, b: vec3<f32>, ra: f32, rb: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}

fn orb_height(n: vec3<f32>) -> f32 {
  // Craggy weathered basalt maria + sharp ridged fractures + subtle irregular rock pits.
  let maria = fbm3(n * 2.55 + vec3<f32>(1.4, -0.9, 2.2));
  let rock_a = fbm3(n * 5.8 + vec3<f32>(-2.1, 1.3, 0.7));
  let rock_b = fbm3(n * 13.5 + vec3<f32>(4.2, -3.1, 1.9));
  let warp = fbm3(n * 3.6 + vec3<f32>(0.5, 2.4, -1.7));
  let ridge_a = 1.0 - abs(fbm3(n * 4.9 + vec3<f32>(warp * 1.4, -warp * 0.8, 0.6)) * 2.0 - 1.0);
  let ridge_b = 1.0 - abs(rock_b * 2.0 - 1.0);
  let strata = smoothstep(0.28, 0.74, maria) * 0.58 + rock_a * 0.34;
  let pits = -smoothstep(0.72, 0.88, rock_a * 0.65 + rock_b * 0.35) * 0.32;
  return strata + pow(max(ridge_a, 0.0), 2.2) * 0.36 + ridge_b * 0.16 + pits;
}

// Seam-free swirling amethyst vortex portal: dark velvet void sliced by electric orchid-magenta arcs.
fn portal_energy(q: vec2<f32>, t: f32) -> vec3<f32> {
  let r = length(q);
  let rn = r / 0.195;
  let inv_r = 1.0 / max(r, 0.0025);
  let dir = q * inv_r;

  let log_r = log(max(r + 0.009, 0.005));
  let ang_swirl = -log_r * 3.65 - t * 0.55;
  let d_rot = rot2(ang_swirl) * dir;
  let p_tw = d_rot * (1.35 + rn * 3.9);

  let wx = fbm2(p_tw * 2.2 + vec2<f32>(t * 0.14, -t * 0.10));
  let wy = fbm2(p_tw * 2.2 + vec2<f32>(-t * 0.12 + 5.7, t * 0.16 + 2.3));
  let dw = rot2((wx - 0.5) * 1.25 + (wy - 0.5) * 0.78) * d_rot;

  // Complex-power spiral harmonics: zero atan2 discontinuity anywhere.
  let z2 = cmul(dw, dw);
  let z3 = cmul(z2, dw);
  let z4 = cmul(z2, z2);
  let z5 = cmul(z4, dw);
  let arm_a = 0.5 + 0.5 * z3.x;
  let arm_b = 0.5 + 0.5 * cmul(rot2(log_r * 1.9 + 1.15 - t * 0.25) * dir, dw).y;
  let arm_c = 0.5 + 0.5 * z5.y;

  let fine = fbm2(p_tw * 5.8 + vec2<f32>(wx * 2.5 - t * 0.20, wy * 2.5));
  let shard_n = fbm2(p_tw * 10.5 - vec2<f32>(t * 0.30, -t * 0.18));

  // Razor-thin blazing amethyst crescent fissures slicing out of deep velvet plum-black vortex troughs!
  let fil_a = pow(max(arm_a * 0.80 + fine * 0.42 - 0.31, 0.0), 4.6);
  let fil_b = pow(max(arm_b * 0.74 + shard_n * 0.48 - 0.33, 0.0), 5.1);
  let fil_c = pow(max(arm_c * 0.66 + shard_n * 0.50 - 0.39, 0.0), 5.6);

  let pulse = 0.92 + 0.08 * sin(t * 1.90);
  let radial_fade = exp(-pow(max(rn * 1.08, 0.0), 2.50));
  let ring_zone = exp(-pow(max((rn - 0.38) * 2.25, 0.0), 2.0));
  let sparks = smoothstep(0.68, 0.93, fbm2(p_tw * 14.5 + vec2<f32>(t * 0.20, 4.1)))
             * exp(-pow(max((rn - 0.58) * 2.40, 0.0), 2.0));
  let star_cell = floor(q * 124.0);
  let star_f = fract(q * 124.0) - vec2<f32>(0.5);
  let star_h = hash21(star_cell);
  let star_tw = 0.5 + 0.5 * sin(t * (2.6 + star_h * 4.5) + star_h * 42.0);
  let micro_star = step(0.958, star_h) * exp(-dot(star_f, star_f) * 34.0) * star_tw * smoothstep(0.03, 0.07, r) * radial_fade;

  let eye_pearl = exp(-r * r * 3500.0) * (1.10 + 0.12 * sin(t * 2.5));
  let eye_ring_1 = exp(-pow(max((r - 0.024) * 110.0, 0.0), 2.0)) * (0.35 + 0.65 * pow(max(arm_a, 0.0), 1.6));
  let eye_ring_2 = exp(-pow(max((r - 0.058) * 60.0, 0.0), 2.0)) * (0.18 + 0.82 * fil_a * 4.2);

  let swirl_fil = (fil_a * 3.5 + fil_b * 2.9 + fil_c * 2.1) * (0.40 + 0.85 * ring_zone) * radial_fade;
  let flecks = sparks * (0.48 + 1.05 * arm_a) * 2.8;

  // Jewel-saturated deep royal amethyst -> ultraviolet -> electric orchid -> white-lavender pearl.
  let c_plum = vec3<f32>(0.038, 0.002, 0.088);
  let c_violet = vec3<f32>(0.42, 0.020, 0.88);
  let c_orchid = vec3<f32>(1.42, 0.11, 2.35);
  let c_pearl = vec3<f32>(3.35, 1.55, 4.75);

  let inner_mist = c_plum * exp(-rn * rn * 4.6) * (0.28 + 0.72 * fine);
  let col = inner_mist
          + c_violet * (swirl_fil * 0.72 + eye_ring_2 * 0.56) * pulse
          + c_orchid * (pow(max(swirl_fil, 0.0), 1.32) * 0.92 + flecks + eye_ring_1 * 0.78) * pulse
          + c_pearl * (eye_pearl * 1.15 + pow(max(eye_ring_1, 0.0), 2.3) * 0.30 + micro_star * 0.65);
  return col;
}

fn sway_pos(p: vec3<f32>, weight: f32, t: f32) -> vec3<f32> {
  // Roots nailed flat to earth; upper outer antlers breathe smoothly in the arcane updraft.
  let h_fac = smoothstep(GROUND_Y + 0.025, 0.38, p.y);
  let w = weight * h_fac;
  let ph = p.x * 5.0 + p.y * 3.8 + p.z * 3.0;
  let sx = sin(t * 0.78 + ph) * 0.0058 + sin(t * 1.55 + p.y * 7.5) * 0.0014;
  let sy = cos(t * 0.64 + ph * 0.85) * 0.0034;
  let sz = sin(t * 0.52 - ph * 0.7) * 0.0044;
  return p + vec3<f32>(sx, sy, sz) * w;
}

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.5, 1.0);
  return out;
}

@fragment
fn fs_void(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let wp = vec2<f32>(in.uv.x - 0.5, 0.5 - in.uv.y) * (res / min_d);
  let t = u.u0.x * max(u.u1.x, 0.0);

  let d_orb = length(wp - ORB_C.xy);
  let d_ctr = length(wp - vec2<f32>(0.0, 0.04));

  // Subtle dark plum-charcoal void so outer antler silhouettes read crisply with zero neon purple soup!
  let void_base = vec3<f32>(0.0022, 0.0014, 0.0032);
  let vig_plum = vec3<f32>(0.0092, 0.0048, 0.0130) * exp(-d_ctr * d_ctr * 3.6);

  let n_halo = fbm2(wp * 6.5 + vec2<f32>(t * 0.05, -t * 0.06));
  let upper_bias = smoothstep(-0.24, 0.22, wp.y - ORB_C.y);
  let halo_edge = exp(-pow(max(max(d_orb - ORB_R, 0.0) * 19.5, 0.0), 1.3))
                * smoothstep(ORB_R - 0.025, ORB_R + 0.006, d_orb);
  let halo_soft = exp(-max(d_orb - ORB_R, 0.0) * 15.0) * (0.28 + 0.72 * upper_bias) * (0.68 + 0.45 * n_halo);
  let halo_col = vec3<f32>(0.095, 0.013, 0.185) * halo_soft * 0.22
               + vec3<f32>(0.22, 0.032, 0.40) * halo_edge * (0.22 + 0.46 * upper_bias);

  // Subtle dark plum obsidian floor bounce beneath the splayed root tips.
  let floor_band = exp(-pow(max((wp.y - (GROUND_Y + 0.004)) * 20.0, 0.0), 1.6))
                 * exp(-wp.x * wp.x * 10.5);
  let floor_col = vec3<f32>(0.016, 0.0085, 0.022) * floor_band * (0.6 + 0.4 * n_halo);

  let col = void_base + vig_plum + halo_col + floor_col;
  return vec4<f32>(col, 0.0);
}

struct DepthFsOut {
  @location(0) col: vec4<f32>,
  @builtin(frag_depth) depth: f32,
};

// Bounded organic SDF for the sculpted ancient twisted trunk, buttress flare & lower orb cradle!
fn trunk_sdf(p: vec3<f32>) -> f32 {
  let y = p.y;
  // Smooth waist profile: flares wide at base (-0.43), pinches sleek at waist (-0.25), flares into orb cradle (-0.08).
  let waist_d = y + 0.248;
  let r_core = 0.062 + waist_d * waist_d * 2.55;
  var d_core = length(vec2<f32>(p.x * 0.92, p.z - 0.02)) - r_core;
  // Cut top of core cleanly under/behind the moon orb cradle.
  let top_cut = y - (-0.065);
  d_core = max(d_core, top_cut);
  // Flat ground cut beneath roots.
  let bot_cut = GROUND_Y - 0.018 - y;
  d_core = max(d_core, bot_cut);

  // Sculpted cradle shoulders tapering tightly around lower hemisphere of the moon (no protruding chest knobs!).
  let cradle_l = sd_taper_cap(p, vec3<f32>(-0.044, -0.225, 0.018), vec3<f32>(-0.215, -0.068, 0.012), 0.052, 0.010);
  let cradle_r = sd_taper_cap(p, vec3<f32>( 0.046, -0.225, 0.018), vec3<f32>( 0.218, -0.062, 0.012), 0.052, 0.010);
  let cradle_fl = sd_taper_cap(p, vec3<f32>(-0.022, -0.218, 0.042), vec3<f32>(-0.125, -0.145, 0.058), 0.036, 0.014);
  let cradle_fr = sd_taper_cap(p, vec3<f32>( 0.024, -0.218, 0.042), vec3<f32>( 0.130, -0.142, 0.058), 0.036, 0.014);
  var d = smin(d_core, smin(cradle_l, cradle_r, 0.052), 0.048);
  d = smin(d, smin(cradle_fl, cradle_fr, 0.045), 0.042);

  // Sweeping horizontal buttress roots anchoring left, right & forward!
  let rl1 = sd_taper_cap(p, vec3<f32>(-0.045, -0.285, 0.03), vec3<f32>(-0.215, -0.398, 0.06), 0.044, 0.016);
  let rl2 = sd_taper_cap(p, vec3<f32>(-0.185, -0.395, 0.055), vec3<f32>(-0.345, -0.422, 0.03), 0.018, 0.005);
  let rl3 = sd_taper_cap(p, vec3<f32>(-0.038, -0.305, 0.065), vec3<f32>(-0.158, -0.415, 0.155), 0.038, 0.012);
  let rl4 = sd_taper_cap(p, vec3<f32>(-0.135, -0.410, 0.140), vec3<f32>(-0.245, -0.425, 0.185), 0.015, 0.005);
  let rr1 = sd_taper_cap(p, vec3<f32>( 0.048, -0.285, 0.03), vec3<f32>( 0.220, -0.395, 0.055), 0.045, 0.016);
  let rr2 = sd_taper_cap(p, vec3<f32>( 0.190, -0.392, 0.050), vec3<f32>( 0.358, -0.418, 0.025), 0.018, 0.005);
  let rr3 = sd_taper_cap(p, vec3<f32>( 0.040, -0.305, 0.068), vec3<f32>( 0.165, -0.415, 0.160), 0.038, 0.012);
  let rr4 = sd_taper_cap(p, vec3<f32>( 0.142, -0.410, 0.145), vec3<f32>( 0.258, -0.425, 0.190), 0.015, 0.005);
  let rf1 = sd_taper_cap(p, vec3<f32>(-0.012, -0.300, 0.072), vec3<f32>(-0.045, -0.420, 0.215), 0.036, 0.010);
  let rf2 = sd_taper_cap(p, vec3<f32>( 0.018, -0.302, 0.072), vec3<f32>( 0.062, -0.422, 0.210), 0.035, 0.010);

  let d_left = smin(smin(rl1, rl2, 0.026), smin(rl3, rl4, 0.022), 0.028);
  let d_right = smin(smin(rr1, rr2, 0.026), smin(rr3, rr4, 0.022), 0.028);
  let d_front = smin(rf1, rf2, 0.026);
  d = smin(d, smin(smin(d_left, d_right, 0.032), d_front, 0.030), 0.036);

  // Vertical ancient ironwood bark flutes fading smoothly out across horizontal ground-flaring roots!
  let flute_mask = smoothstep(-0.405, -0.255, y);
  let twist_x = p.x + p.z * 0.55 + sin(y * 8.5 + p.x * 11.0) * 0.016;
  let f1 = abs(sin(twist_x * 60.0 + (vnoise3(p * 14.0) - 0.5) * 1.4));
  let f2 = abs(sin(twist_x * 132.0 + y * 6.0));
  let flute = (-pow(max(f1, 0.0), 0.75) * 0.0078 - f2 * 0.0030 + 0.0052) * flute_mask;
  let rough = (vnoise3(vec3<f32>(p.x * 26.0, y * 13.0, p.z * 26.0)) - 0.5) * mix(0.0045, 0.0095, flute_mask);
  return d + flute + rough;
}

fn trunk_normal(p: vec3<f32>) -> vec3<f32> {
  let e = vec2<f32>(0.0018, -0.0018);
  return normalize(
    e.xyy * trunk_sdf(p + e.xyy) +
    e.yyx * trunk_sdf(p + e.yyx) +
    e.yxy * trunk_sdf(p + e.yxy) +
    e.xxx * trunk_sdf(p + e.xxx)
  );
}

@vertex
fn vs_trunk(@builtin(vertex_index) vid: u32) -> VsOut {
  // Tight screen quad covering only the sculpted trunk & root flare region!
  var q = vec2<f32>(0.0);
  switch (vid) {
    case 0u: { q = vec2<f32>(-0.42, -0.47); }
    case 1u: { q = vec2<f32>( 0.42, -0.47); }
    case 2u: { q = vec2<f32>(-0.42, -0.01); }
    case 3u: { q = vec2<f32>( 0.42, -0.47); }
    case 4u: { q = vec2<f32>( 0.42, -0.01); }
    default: { q = vec2<f32>(-0.42, -0.01); }
  }
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res / min(res.x, res.y);
  let clip = (q / aspect) * 2.0;
  var out: VsOut;
  out.pos = vec4<f32>(clip.x, clip.y, 0.5, 1.0);
  out.uv = q;
  return out;
}

@fragment
fn fs_trunk(in: VsOut) -> DepthFsOut {
  let wp = in.uv;
  let ro = vec3<f32>(0.0, 0.0, CAM_Z);
  let rd = normalize(vec3<f32>(wp.x, wp.y, -CAM_Z));

  // Intersect ray cleanly around z ∈ [-0.28, +0.36].
  var t_ray = (CAM_Z - 0.34) / max(-rd.z, 0.1);
  let t_end = (CAM_Z + 0.24) / max(-rd.z, 0.1);
  var hit = false;
  var p = ro + rd * t_ray;
  for (var i = 0; i < 46; i++) {
    p = ro + rd * t_ray;
    let d = trunk_sdf(p);
    if (d < 0.0012) {
      hit = true;
      break;
    }
    t_ray += d * 0.88;
    if (t_ray > t_end) {
      break;
    }
  }
  if (!hit) {
    discard;
  }

  let n = trunk_normal(p);
  let v = -rd;
  let ndv = clamp(dot(n, v), 0.0, 1.0);
  let fres = pow(max(1.0 - ndv, 0.0), 2.8);

  // Subtle ambient occlusion in vertical crevices & under ground-hugging flares.
  let ao1 = clamp(trunk_sdf(p + n * 0.018) / 0.018, 0.0, 1.0);
  let ao2 = clamp(trunk_sdf(p + n * 0.048) / 0.048, 0.0, 1.0);
  let ao = mix(0.24, 1.0, ao1 * 0.6 + ao2 * 0.4);

  // Top-down cool amethyst illumination from the glowing portal orb above + grazing side rim!
  let l_up = normalize(vec3<f32>(0.0, 0.94, 0.30));
  let l_portal = normalize(vec3<f32>(PORTAL_C, 0.08) - p);
  let diff_up = max(dot(n, l_up), 0.0);
  let diff_p = max(dot(n, l_portal), 0.0);
  let grain = fbm3(vec3<f32>(p.x * 32.0, p.y * 12.0, p.z * 32.0));
  let root_h = smoothstep(GROUND_Y - 0.01, -0.14, p.y);

  // Deep charred ironwood bark (darker monumental silhouette with crisp subtle plum rim relief).
  let bark_shadow = vec3<f32>(0.0020, 0.0012, 0.0032);
  let bark_mid = vec3<f32>(0.056, 0.032, 0.078) * mix(0.28, 1.20, grain);
  let bark_rim = vec3<f32>(0.24, 0.098, 0.36);
  let spec_up = pow(max(dot(n, normalize(l_up + v)), 0.0), 18.0);

  let col = bark_shadow * ao
          + bark_mid * ao * (diff_up * (0.52 + 0.62 * root_h) + diff_p * 0.30 + fres * 0.24)
          + bark_rim * (fres * ao * (diff_up * 0.58 + diff_p * 0.44) + spec_up * 0.18 * ao) * (0.35 + 0.65 * grain);

  var out: DepthFsOut;
  out.col = vec4<f32>(col, 0.0);
  out.depth = depth_of(p.z);
  return out;
}

@vertex
fn vs_orb(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.5, 1.0);
  return out;
}

@fragment
fn fs_orb(in: VsOut) -> DepthFsOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let wp = vec2<f32>(in.uv.x - 0.5, 0.5 - in.uv.y) * (res / min_d);
  let t = u.u0.x * max(u.u1.x, 0.0);

  let ro = vec3<f32>(0.0, 0.0, CAM_Z);
  let rd = normalize(vec3<f32>(wp.x, wp.y, -CAM_Z));
  let oc = ro - ORB_C;
  let b = dot(oc, rd);
  let c = dot(oc, oc) - ORB_R * ORB_R;
  let disc = b * b - c;
  if (disc <= 0.0) {
    discard;
  }

  let t_hit = -b - sqrt(max(disc, 0.0));
  let hit = ro + rd * t_hit;
  let n_sph = normalize(hit - ORB_C);
  let view_d = -rd;
  let ndv = clamp(dot(n_sph, view_d), 0.0, 1.0);

  let eps = 0.011;
  let up_ref = select(vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), abs(n_sph.y) > 0.92);
  let tan_u = normalize(cross(up_ref, n_sph));
  let tan_v = cross(n_sph, tan_u);
  let h0 = orb_height(n_sph);
  let hu = orb_height(normalize(n_sph + tan_u * eps));
  let hv = orb_height(normalize(n_sph + tan_v * eps));
  let n_bump = normalize(n_sph - tan_u * ((hu - h0) * 0.62 / eps) - tan_v * ((hv - h0) * 0.62 / eps));

  let fres = pow(max(1.0 - ndv, 0.0), 2.75);
  let fres_sharp = pow(max(1.0 - ndv, 0.0), 5.2);
  // Moody lunar amethyst-slate stone with radiant dusty lavender crown & cheeks!
  let upper = smoothstep(-0.58, 0.78, n_sph.y);
  let side_rim = smoothstep(0.22, 0.94, abs(n_sph.x)) * smoothstep(-0.55, 0.28, n_sph.y);

  let l_top = normalize(vec3<f32>(-0.08, 0.90, -0.28));
  let l_l = normalize(vec3<f32>(-0.92, 0.22, 0.18));
  let l_r = normalize(vec3<f32>( 0.92, 0.20, 0.18));
  let d_top = max(dot(n_bump, l_top), 0.0);
  let d_sides = max(dot(n_bump, l_l), 0.0) + max(dot(n_bump, l_r), 0.0);
  let spec_top = pow(max(dot(n_bump, normalize(l_top + view_d)), 0.0), 18.0);

  let rock_ao = smoothstep(0.24, 0.92, h0);
  let dark_pit = mix(0.05, 1.0, rock_ao);

  // Sweet-spot weathered amethyst-slate moon stone: dark dramatic basalt maria + glowing lavender crown!
  let stone_dark = vec3<f32>(0.0062, 0.0032, 0.0110);
  let stone_mid = vec3<f32>(0.125, 0.062, 0.180);
  let stone_rim = vec3<f32>(0.40, 0.165, 0.56);
  let stone_spec = vec3<f32>(0.88, 0.46, 1.18);

  var stone_col = stone_dark * (0.5 + 0.5 * upper)
                + stone_mid * (d_top * 0.92 + d_sides * 0.38 + upper * 0.22) * dark_pit * (0.30 + 0.70 * upper + 0.38 * fres)
                + stone_rim * (fres * (0.16 + 0.88 * upper + 0.58 * side_rim) + d_top * rock_ao * 0.24)
                + stone_spec * (spec_top * 0.42 + fres_sharp * (0.22 + 0.90 * upper));

  let cradle_ao = smoothstep(-0.86, -0.14, n_sph.y);
  stone_col *= mix(0.22, 1.0, cradle_ao);

  // Open amethyst vortex cavity framed smoothly by the cratered lunar crescent shell.
  let q_portal = wp - PORTAL_C;
  let r_p = length(q_portal);
  let rift_n = fbm2(q_portal * 16.0 + vec2<f32>(t * 0.06, -t * 0.05));
  let cavity_mask = smoothstep(0.215, 0.112, r_p + (rift_n - 0.5) * 0.048);

  let abyss_floor = vec3<f32>(0.0014, 0.0004, 0.0032);
  let p_col = portal_energy(q_portal, t);
  let rift_interior = abyss_floor + p_col;
  var col = mix(stone_col, rift_interior, cavity_mask);

  // Subtle glowing fractures creeping across dark stone near the rift threshold.
  let crack = smoothstep(0.76, 0.92, 1.0 - abs(h0 * 1.3 - 0.55)) * exp(-pow(max((r_p - 0.168) * 18.0, 0.0), 1.8));
  col += p_col * crack * 0.35;

  let p_luma = max(col.r, max(col.g, col.b));
  let rim_bloom = smoothstep(0.72, 1.0, fres_sharp) * upper * 0.24;
  let core_bloom = smoothstep(0.88, 2.35, p_luma) * cavity_mask;
  let bloom_a = clamp(core_bloom * 0.95 + rim_bloom, 0.0, 1.0);

  var out: DepthFsOut;
  out.col = vec4<f32>(col, bloom_a);
  out.depth = depth_of(hit.z);
  return out;
}

struct SegVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) wp: vec2<f32>,
  @location(1) q0: vec2<f32>,
  @location(2) q1: vec2<f32>,
  @location(3) z01: vec2<f32>,
  @location(4) r01_s: vec2<f32>,
  @location(5) r01_w: vec2<f32>,
  @location(6) u01: vec2<f32>,
  @location(7) seg_info: vec4<f32>, // seed, role, ao_base, rim_boost
  @location(8) t_px: vec2<f32>,     // time_s, px_world
};

@vertex
fn vs_seg(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> SegVsOut {
  let s = segs[iid];
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let aspect = res / min_d;
  let px_w = 1.0 / min_d;
  let t = u.u0.x * max(u.u1.x, 0.0);

  let p0 = sway_pos(s.a.xyz, s.d.x, t);
  let p1 = sway_pos(s.b.xyz, s.d.x, t);
  let k0 = CAM_Z / max(CAM_Z - p0.z, 0.35);
  let k1 = CAM_Z / max(CAM_Z - p1.z, 0.35);

  let q0 = p0.xy * k0;
  let q1 = p1.xy * k1;
  let min_r = px_w * 1.15;
  let sr0 = max(s.a.w * k0, min_r);
  let sr1 = max(s.b.w * k1, min_r);

  let ba = q1 - q0;
  let blen = max(length(ba), 1e-6);
  let dir = ba / blen;
  let nrm = vec2<f32>(-dir.y, dir.x);
  let pad = max(sr0, sr1) + px_w * 1.5;

  var corner = vec2<f32>(0.0);
  switch (vid) {
    case 0u: { corner = vec2<f32>(0.0, -1.0); }
    case 1u: { corner = vec2<f32>(1.0, -1.0); }
    case 2u: { corner = vec2<f32>(0.0,  1.0); }
    case 3u: { corner = vec2<f32>(1.0, -1.0); }
    case 4u: { corner = vec2<f32>(1.0,  1.0); }
    default: { corner = vec2<f32>(0.0,  1.0); }
  }

  let along = select(-pad, blen + pad, corner.x > 0.5);
  let wp = q0 + dir * along + nrm * (corner.y * pad);
  let clip = (wp / aspect) * 2.0;

  var out: SegVsOut;
  out.pos = vec4<f32>(clip.x, clip.y, 0.5, 1.0);
  out.wp = wp;
  out.q0 = q0;
  out.q1 = q1;
  out.z01 = vec2<f32>(p0.z, p1.z);
  out.r01_s = vec2<f32>(sr0, sr1);
  out.r01_w = vec2<f32>(s.a.w, s.b.w);
  out.u01 = s.c.xy;
  out.seg_info = vec4<f32>(s.c.z, s.c.w, s.d.y, s.d.z);
  out.t_px = vec2<f32>(t, px_w);
  return out;
}

@fragment
fn fs_seg(in: SegVsOut) -> DepthFsOut {
  let pa = in.wp - in.q0;
  let ba = in.q1 - in.q0;
  let ba2 = max(dot(ba, ba), 1e-8);
  let h = clamp(dot(pa, ba) / ba2, 0.0, 1.0);
  let perp = pa - ba * h;
  let dist = length(perp);

  let u_seg = mix(in.u01.x, in.u01.y, h);
  let seed = in.seg_info.x;
  let role = in.seg_info.y;
  let ao_base = in.seg_info.z;
  let rim_boost = in.seg_info.w;
  let t = in.t_px.x;

  // Smooth organic taper (zero caterpillar rings!).
  let rad = mix(in.r01_s.x, in.r01_s.y, h) * (1.0 + 0.032 * sin(u_seg * 5.0 + seed * 6.283));
  if (dist > rad) {
    discard;
  }

  let dir = normalize(ba + vec2<f32>(1e-6, 0.0));
  let side = vec2<f32>(-dir.y, dir.x);
  let cross_s = clamp(dot(perp, side) / max(rad, 1e-6), -1.0, 1.0);
  let d_n = clamp(dist / max(rad, 1e-6), 0.0, 1.0);
  let nz = sqrt(max(1.0 - d_n * d_n, 0.0));
  let perp_n = perp / max(rad, 1e-6);
  let n_cyl = normalize(vec3<f32>(perp_n.x, perp_n.y, nz));

  // Strictly LONGITUDINAL twisted bark grain along the branch axis (zero crosswise striping!).
  let bark_n = vnoise2(vec2<f32>(cross_s * 3.8 + seed * 9.3, u_seg * 3.2 + seed * 4.1));
  let furrow = sin(cross_s * 10.5 + (bark_n - 0.5) * 2.4 + seed * 13.7);
  let n_b = normalize(n_cyl + vec3<f32>(side.x, side.y, 0.0) * (furrow * 0.22 + (bark_n - 0.5) * 0.20));
  let bark_tex = mix(0.45, 1.0, clamp(0.55 + furrow * 0.25 + (bark_n - 0.5) * 0.25, 0.0, 1.0));

  let pz_base = mix(in.z01.x, in.z01.y, h);
  let rw = mix(in.r01_w.x, in.r01_w.y, h);
  let pz = pz_base + nz * rw;
  let world_p = vec3<f32>(in.wp, pz);

  let to_portal = vec3<f32>(PORTAL_C, 0.04) - world_p;
  let d_portal = length(to_portal);
  let l_portal = to_portal / max(d_portal, 1e-4);
  let to_orb_top = normalize(vec3<f32>(ORB_C.x, ORB_C.y + 0.26, -0.04) - world_p);

  let ndv = clamp(n_b.z, 0.0, 1.0);
  let fres = pow(max(1.0 - ndv, 0.0), 3.1);
  let fres_razor = pow(max(1.0 - ndv, 0.0), 5.6);

  let portal_align = clamp(dot(n_b, l_portal) * 0.5 + 0.5, 0.0, 1.0);
  let portal_wrap = pow(max(portal_align, 0.0), 2.3) * exp(-max(d_portal - 0.025, 0.0) * 6.0);
  let orb_rim = max(dot(n_b, to_orb_top), 0.0) * exp(-max(length(in.wp - ORB_C.xy) - ORB_R, 0.0) * 5.8);

  // Velvet dark-obsidian bark silhouettes with clean razor-edge violet backlighting (zero dotted purple wire!).
  let bark_dark = vec3<f32>(0.0018, 0.0010, 0.0028) * ao_base;
  let bark_ridge = vec3<f32>(0.036, 0.019, 0.052) * bark_tex * ao_base;
  let rim_violet = vec3<f32>(0.42, 0.064, 0.78);
  let rim_orchid = vec3<f32>(1.52, 0.16, 2.38);

  var col = bark_dark + bark_ridge * (0.22 + 0.62 * orb_rim + 0.36 * fres);
  var bloom_a = 0.0;

  if (role > 0.5 && role < 1.5) {
    // Open tangled briar-root cage crossing the blazing amethyst portal: deep obsidian silhouette + razor orchid slivers!
    let pulse = 0.92 + 0.08 * sin(t * 1.90 + seed * 3.14);
    let razor_mask = fres_razor * portal_wrap * (0.72 + 0.82 * rim_boost) * pulse;
    col += rim_violet * fres * portal_wrap * 0.82;
    col += rim_orchid * razor_mask * 1.28;
    bloom_a = clamp(razor_mask * 0.82, 0.0, 0.90);
  } else if (role > 1.5 && role < 2.5) {
    let up_d = clamp(dot(n_b, normalize(vec3<f32>(0.0, 0.92, 0.35))), 0.0, 1.0);
    col += bark_ridge * up_d * 1.15;
    col += vec3<f32>(0.20, 0.065, 0.32) * fres * up_d * 0.52;
  } else if (role > 2.5) {
    let d_orb = length(in.wp - ORB_C.xy);
    let halo_k = exp(-max(d_orb - ORB_R, 0.0) * 10.5);
    col = mix(col, vec3<f32>(0.11, 0.018, 0.22) * (0.35 + 0.65 * fres), halo_k * 0.48);
    col += rim_violet * fres * halo_k * 0.46;
  } else {
    // Solid bold gothic outer antlers etched cleanly against dark plum void!
    let d_orb = length(in.wp - ORB_C.xy);
    let near_k = exp(-max(d_orb - ORB_R, 0.0) * 7.8);
    col += vec3<f32>(0.065, 0.032, 0.105) * fres * (0.38 + 0.62 * orb_rim);
    col += rim_violet * fres * (0.04 + 0.48 * near_k) * (0.28 + 0.72 * portal_align);
  }

  var out: DepthFsOut;
  out.col = vec4<f32>(col, bloom_a);
  out.depth = depth_of(pz);
  return out;
}

@fragment
fn fs_haze(in: VsOut) -> @location(0) vec4<f32> {
  // Whisper-subtle amethyst core glow tucked strictly inside the portal heart.
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let wp = vec2<f32>(in.uv.x - 0.5, 0.5 - in.uv.y) * (res / min_d);
  let q = wp - PORTAL_C;
  let r = length(q);
  if (r > 0.16) {
    discard;
  }
  let core_mist = exp(-r * r * 1150.0) * 0.14;
  let col = vec3<f32>(1.45, 0.42, 2.35) * core_mist;
  return vec4<f32>(col, clamp(core_mist * 1.4, 0.0, 0.32));
}

struct MoteVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) tint: vec3<f32>,
  @location(2) energy: f32,
};

@vertex
fn vs_mote(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> MoteVsOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let aspect = res / min_d;
  let t = u.u0.x * max(u.u1.x, 0.0);
  let fi = f32(iid);

  let s1 = hash21(vec2<f32>(fi * 0.71, 3.19));
  let s2 = hash21(vec2<f32>(fi * 1.37, 9.41));
  let s3 = hash21(vec2<f32>(fi * 2.13, 15.73));

  var wp = vec2<f32>(0.0);
  var rad = 0.0018;
  var tint = vec3<f32>(0.62, 0.12, 1.15);
  var energy = 0.0;

  if (iid < 120u) {
    let life = fract(s1 + t * (0.14 + s2 * 0.22));
    let r = mix(0.20, 0.015, pow(max(life, 0.0), 0.78));
    let ang = s3 * 6.283185 + life * 4.8 + t * (0.28 + s2 * 0.28);
    wp = PORTAL_C + vec2<f32>(cos(ang), sin(ang)) * r;
    rad = mix(0.0019, 0.0009, life) * (0.7 + 0.6 * s2);
    let twinkle = 0.50 + 0.50 * sin(t * (3.2 + s2 * 4.0) + fi * 1.9);
    let fade = sin(life * 3.1415926);
    tint = mix(vec3<f32>(0.72, 0.09, 1.32), vec3<f32>(2.45, 0.85, 3.35), smoothstep(0.45, 0.95, life));
    energy = fade * twinkle * (0.38 + 0.52 * s3);
  } else {
    let bx = (s1 - 0.5) * 0.96 + sin(t * 0.35 + fi * 0.7) * 0.022;
    let by = fract(s2 + t * (0.011 + s3 * 0.016)) - 0.5;
    wp = vec2<f32>(bx, by * 0.96);
    rad = 0.0009 + s3 * 0.0014;
    let twinkle = 0.25 + 0.75 * pow(max(sin(t * (1.8 + s2 * 2.5) + fi * 2.3) * 0.5 + 0.5, 0.0), 2.4);
    tint = mix(vec3<f32>(0.22, 0.05, 0.35), vec3<f32>(0.55, 0.16, 0.85), s2);
    energy = twinkle * 0.22;
  }

  var q = vec2<f32>(0.0);
  switch (vid) {
    case 0u: { q = vec2<f32>(-1.0, -1.0); }
    case 1u: { q = vec2<f32>( 1.0, -1.0); }
    case 2u: { q = vec2<f32>(-1.0,  1.0); }
    case 3u: { q = vec2<f32>( 1.0, -1.0); }
    case 4u: { q = vec2<f32>( 1.0,  1.0); }
    default: { q = vec2<f32>(-1.0,  1.0); }
  }

  let clip = ((wp + q * rad * 2.2) / aspect) * 2.0;
  var out: MoteVsOut;
  out.pos = vec4<f32>(clip.x, clip.y, 0.1, 1.0);
  out.local = q;
  out.tint = tint;
  out.energy = energy;
  return out;
}

@fragment
fn fs_mote(in: MoteVsOut) -> @location(0) vec4<f32> {
  let d2 = dot(in.local, in.local);
  if (d2 > 1.0) {
    discard;
  }
  let g = exp(-d2 * 5.8);
  let col = in.tint * g * in.energy;
  let alpha = clamp(g * in.energy * 0.6, 0.0, 0.85);
  return vec4<f32>(col, alpha);
}
