// SPDX-License-Identifier: MIT
// Study 31 — Celestial Veil Halo (CD-31, iter cd3)
// Moonlit gothic alabaster silk veil with pinched couture catenary drapery, blackened forged-iron
// sunburst monstrance crown with open sky crescent & alphaToCoverage filigree, bold molten
// obsidian-chrome honeycomb throat/chest, organic wet dripping filaments, tucked catenary iron
// chains, and a bottomless 3-layer parallax starry obsidian face void.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

struct MrtOut {
  @location(0) col: vec4<f32>,
  @location(1) mask: f32,
};

struct VsQuad {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct VsMesh {
  @builtin(position) pos: vec4<f32>,
  @location(0) wpos: vec3<f32>,
  @location(1) wnorm: vec3<f32>,
  @location(2) wtang: vec3<f32>,
  @location(3) uv: vec2<f32>,
  @location(4) aux: vec4<f32>,
};

struct VsSprite {
  @builtin(position) pos: vec4<f32>,
  @location(0) suv: vec2<f32>,
  @location(1) data: vec4<f32>,
};

fn anim_t() -> f32 {
  return u.u0.x * max(u.u1.x, 0.0);
}

fn rot_x(a: f32) -> mat3x3<f32> {
  let c = cos(a); let s = sin(a);
  return mat3x3<f32>(
    vec3<f32>(1.0, 0.0, 0.0),
    vec3<f32>(0.0, c, s),
    vec3<f32>(0.0, -s, c),
  );
}

fn rot_y(a: f32) -> mat3x3<f32> {
  let c = cos(a); let s = sin(a);
  return mat3x3<f32>(
    vec3<f32>(c, 0.0, -s),
    vec3<f32>(0.0, 1.0, 0.0),
    vec3<f32>(s, 0.0, c),
  );
}

fn rot_z(a: f32) -> mat3x3<f32> {
  let c = cos(a); let s = sin(a);
  return mat3x3<f32>(
    vec3<f32>(c, s, 0.0),
    vec3<f32>(-s, c, 0.0),
    vec3<f32>(0.0, 0.0, 1.0),
  );
}

fn cam_pos(t: f32) -> vec3<f32> {
  return vec3<f32>(
    0.022 * sin(t * 0.44),
    0.014 * cos(t * 0.36),
    3.44 + 0.032 * sin(t * 0.28),
  );
}

fn project(wp: vec3<f32>, t: f32) -> vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.x / res.y;
  let cp = cam_pos(t);
  let target_pt = vec3<f32>(0.0, 0.02, 0.0);
  let fwd = bm_safe_norm(target_pt - cp);
  let right = bm_safe_norm(cross(fwd, vec3<f32>(0.0, 1.0, 0.0)));
  let up = bm_safe_norm(cross(right, fwd));
  let d = wp - cp;
  let vx = dot(d, right);
  let vy = dot(d, up);
  let vz = dot(d, fwd);
  let fov_y = 0.59341195;
  let f = 1.0 / tan(fov_y * 0.5);
  let near_z = 0.4;
  let far_z = 10.0;
  let z_ndc = (vz - near_z) / (far_z - near_z);
  return vec4<f32>(vx * f / asp, vy * f, z_ndc * max(vz, 0.05), max(vz, 0.05));
}

fn quad_corner(c: u32) -> vec2<f32> {
  switch (c) {
    case 0u: { return vec2<f32>(0.0, 0.0); }
    case 1u: { return vec2<f32>(1.0, 0.0); }
    case 2u: { return vec2<f32>(1.0, 1.0); }
    case 3u: { return vec2<f32>(0.0, 0.0); }
    case 4u: { return vec2<f32>(1.0, 1.0); }
    default: { return vec2<f32>(0.0, 1.0); }
  }
}

fn halo_basis(t: f32) -> mat3x3<f32> {
  let sway_r = 0.125 + 0.024 * sin(t * 0.31);
  let sway_y = -0.17 + 0.042 * cos(t * 0.25);
  let sway_p = -0.10 + 0.022 * sin(t * 0.39);
  return rot_z(sway_r) * rot_y(sway_y) * rot_x(sway_p);
}

fn halo_center(t: f32) -> vec3<f32> {
  // Raised slightly above hood apex so open crescent sky gap reveals inner arch + filigree tracery!
  return vec3<f32>(-0.028 + 0.008 * sin(t * 0.34), 0.515 + 0.006 * cos(t * 0.29), -0.26);
}

fn face_basis(t: f32) -> mat3x3<f32> {
  let roll = -0.18 + 0.012 * sin(t * 0.33);
  let yaw = -0.24 + 0.026 * sin(t * 0.27);
  let pitch = 0.12 + 0.014 * cos(t * 0.41);
  return rot_z(roll) * rot_y(yaw) * rot_x(pitch);
}

fn face_center(t: f32) -> vec3<f32> {
  return vec3<f32>(0.048, 0.256 + 0.004 * sin(t * 0.48), 0.048);
}

fn face_radii() -> vec3<f32> {
  return vec3<f32>(0.152, 0.222, 0.168);
}

// Asymmetric knife-edge satin crease: broad curved silk planes separated by sharp narrow V-valleys!
fn silk_fold_asym(u_s: f32, v_s: f32, freq: f32, br: f32) -> vec2<f32> {
  let warp = 0.55 * sin(u_s * 3.4 + v_s * 2.1) + 0.28 * cos(u_s * 6.2 - v_s * 3.7);
  let ph1 = u_s * freq + warp * 1.45 + 0.11 * br;
  let ph2 = u_s * (freq * 1.92) - v_s * 2.6 + warp * 2.1 + 0.08 * br;
  let c1 = 1.0 - sqrt(bm_sq(sin(ph1 * 0.5)) + 0.018); // sharp crease valleys
  let c2 = 1.0 - sqrt(bm_sq(sin(ph2 * 0.5 + 0.8)) + 0.035);
  let fine = sin(u_s * (freq * 3.4) + v_s * 4.5 + warp * 2.8) * 0.14;
  let h = (c1 * 0.72 + c2 * 0.34 + fine) * 2.0 - 0.92;
  // Narrow deep valley occlusion strictly inside the pinched creases.
  let crease_ao = clamp(smoothstep(0.06, 0.48, 1.0 - c1) * 0.72 + smoothstep(0.05, 0.42, 1.0 - c2) * 0.28, 0.0, 1.0);
  return vec2<f32>(h, crease_ao);
}

// =========================================================================
// PASS 1: Gothic Moonlit Cathedral Mist Backdrop
// =========================================================================
@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> VsQuad {
  var out: VsQuad;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.9999, 1.0);
  return out;
}

@fragment
fn fs_backdrop(in: VsQuad) -> MrtOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.x / res.y;
  let p = (in.uv - vec2<f32>(0.5)) * vec2<f32>(asp, 1.0);
  let t = anim_t();

  // Brighter moon-silver mist strictly behind the forged-iron crown spikes so every thorn reads razor-crisp;
  // broods into deep cathedral slate-obsidian around outer corners & bottom edge.
  let hc = vec2<f32>(-0.022, -0.26);
  let dp = p - hc;
  let dist = length(dp * vec2<f32>(0.88, 0.84));
  let crown_halo = exp(-bm_sq(dist * 2.15)) * 0.96 + exp(-bm_sq(dist * 1.15)) * 0.36;
  let corona_ring = exp(-bm_sq((dist - 0.175) * 9.0)) * 0.28;

  let drift_a = bm_ridge3_s1(vec2<f32>(p.x * 2.5 + 0.04 * t, p.y * 2.0 - 0.02 * t), t * 0.08);
  let drift_b = bm_fbm4(p * 3.8 + vec2<f32>(-t * 0.024, t * 0.018));
  let mist = mix(0.84, 1.24, drift_b) * (0.86 + 0.24 * drift_a);

  let ang = atan2(dp.y, dp.x);
  let ray_wave = bm_pow_safe(0.5 + 0.5 * sin(ang * 15.0 + t * 0.16 + drift_b * 1.4), 5.0)
               + 0.45 * bm_pow_safe(0.5 + 0.5 * sin(ang * 27.0 - t * 0.11), 7.0);
  let ray_fade = exp(-bm_sq(dist * 2.1)) * smoothstep(0.08, 0.20, dist);
  let rays = ray_wave * ray_fade * 0.16;

  let deep_void = vec3<f32>(0.0022, 0.0032, 0.0068);
  let mid_slate = vec3<f32>(0.118, 0.134, 0.176);
  let moon_mist = vec3<f32>(0.52, 0.545, 0.625);

  let vig = 1.0 - smoothstep(0.16, 0.68, length(p * vec2<f32>(1.28, 0.96)));
  var col = mix(deep_void, mid_slate, clamp(crown_halo * mist, 0.0, 1.0));
  col = mix(col, moon_mist, clamp(exp(-bm_sq(dist * 2.75)) * 0.84 + corona_ring, 0.0, 0.92));
  col = col * (0.38 + 0.64 * vig) + vec3<f32>(0.68, 0.74, 0.86) * rays;

  let sg = p * 58.0 + vec2<f32>(0.0, -t * 0.04);
  let sc = floor(sg);
  let sf = fract(sg) - 0.5;
  let sh = bm_hash22(sc);
  let st = exp(-dot(sf - (sh - 0.5) * 0.65, sf - (sh - 0.5) * 0.65) * 110.0)
         * step(0.952, sh.x) * (0.45 + 0.55 * sin(t * 1.4 + sh.y * 40.0));
  col = col + vec3<f32>(0.70, 0.78, 0.94) * st * (0.28 + 0.72 * smoothstep(0.05, -0.35, p.y));

  var out: MrtOut;
  out.col = vec4<f32>(col, 1.0);
  out.mask = 0.0;
  return out;
}

// =========================================================================
// PASS 2: Hammered Blackened Forged-Iron & Obsidian-Chrome Material
// =========================================================================
fn shade_forged_iron(wp: vec3<f32>, wn_in: vec3<f32>, wt_in: vec3<f32>, uv: vec2<f32>, kind: f32, edge_w: f32, is_front: bool, t: f32) -> MrtOut {
  var wn = bm_safe_norm(select(-wn_in, wn_in, is_front));
  let v = bm_safe_norm(cam_pos(t) - wp);
  let frame = bm_bishop_frame(wn, wt_in);
  let t_dir = frame[1];
  let b_dir = frame[2];

  let is_liquid = kind > 1.5;
  let freq = select(select(18.0, 30.0, kind > 0.5), 48.0, is_liquid);
  let qp = wp * freq;
  let td = bm_tetra_dirs();
  let r0 = bm_ridge3_s1(qp.xy + td[0].xy * 0.06, qp.z + td[0].z * 0.06);
  let r1 = bm_ridge3_s1(qp.xy + td[1].xy * 0.06, qp.z + td[1].z * 0.06);
  let r2 = bm_ridge3_s1(qp.xy + td[2].xy * 0.06, qp.z + td[2].z * 0.06);
  let r3 = bm_ridge3_s1(qp.xy + td[3].xy * 0.06, qp.z + td[3].z * 0.06);
  let g3 = td[0] * r0 + td[1] * r1 + td[2] * r2 + td[3] * r3;
  let bump_str = select(0.75, 0.28, is_liquid);
  let n_p = bm_safe_norm(wn - (g3 - wn * dot(g3, wn)) * bump_str);

  let ndv = clamp(dot(n_p, v), 0.001, 1.0);
  let pit = bm_voro_ridge(wp.xy * 36.0 + wp.zz * 19.0, 0.0);
  let sparkle_h = bm_ridge3_s1(wp.xy * 64.0, wp.z * 64.0 + t * 0.08);
  let encrust = smoothstep(0.66, 0.94, sparkle_h) * (0.45 + 0.55 * pit);

  let l_key = bm_safe_norm(vec3<f32>(-0.56, 0.72, 0.54));
  let l_rim = bm_safe_norm(vec3<f32>(0.68, 0.54, -0.46));
  let l_back = bm_safe_norm(vec3<f32>(0.05, 0.48, -0.88));
  let h_key = bm_safe_norm(l_key + v);
  let h_rim = bm_safe_norm(l_rim + v);

  let rough = select(mix(0.24, 0.09, encrust) + 0.06 * (1.0 - edge_w), 0.048, is_liquid);
  let s_key = bm_ocean_ggx_bandlimited(rough, ndv, max(dot(n_p, h_key), 0.0), 0.012) * max(dot(n_p, l_key), 0.0);
  let s_rim = bm_ocean_ggx_bandlimited(rough * 0.78, ndv, max(dot(n_p, h_rim), 0.0), 0.015) * max(dot(n_p, l_rim), 0.0);

  let base_iron = select(vec3<f32>(0.0028, 0.0032, 0.0052), vec3<f32>(0.00045, 0.00052, 0.00095), is_liquid);
  let fres = bm_fresnel_schlick(ndv, select(vec3<f32>(0.048, 0.056, 0.072), vec3<f32>(0.025, 0.028, 0.038), is_liquid));
  let env_dir = reflect(-v, n_p);
  let env_band = smoothstep(0.22, 0.92, env_dir.y * 0.5 + 0.5);
  let env_col = mix(vec3<f32>(0.005, 0.007, 0.014), vec3<f32>(0.50, 0.56, 0.68), env_band * bm_pow_safe(1.0 - abs(env_dir.z), 0.75));

  let diff_key = max(dot(n_p, l_key), 0.0) * 0.008;
  let back_edge = bm_pow_safe(1.0 - ndv, select(3.5, 4.6, is_liquid)) * (0.35 + 0.65 * max(dot(wn, l_back), 0.0));
  let glint_pulse = 0.76 + 0.24 * sin(t * 2.1 + wp.x * 21.0 + wp.y * 15.0);

  // Obsidian liquid beads stay pitch-black at center with razor-sharp crescent silver glints!
  let env_mult = select(0.40 + 0.68 * encrust + 0.22 * edge_w, 0.03 + 0.42 * bm_pow_safe(1.0 - ndv, 3.8), is_liquid);
  var col = base_iron * (1.0 + diff_key * 5.0)
          + env_col * fres * env_mult
          + vec3<f32>(0.92, 0.95, 1.10) * s_key * select(0.14 + 0.62 * encrust, 0.68, is_liquid)
          + vec3<f32>(0.80, 0.88, 1.06) * s_rim * select(0.18 + 0.48 * edge_w, 0.40, is_liquid)
          + vec3<f32>(0.60, 0.68, 0.86) * back_edge * select(0.24 + 0.34 * uv.x, 0.36, is_liquid);

  let micro_spark = bm_pow_safe(max(dot(n_p, h_key), 0.0), 140.0) * encrust * glint_pulse * 5.0
                  + bm_pow_safe(max(dot(n_p, h_rim), 0.0), 100.0) * encrust * glint_pulse * 3.2;
  col = col + vec3<f32>(0.98, 1.0, 1.16) * micro_spark * select(0.35 + 0.65 * (1.0 - clamp(kind * 0.3, 0.0, 0.6)), 0.92, is_liquid);

  let luma_hi = max(col.r, max(col.g, col.b));
  let bloom_m = smoothstep(0.80, 2.2, luma_hi) * clamp(0.22 + 0.78 * encrust + 0.40 * edge_w, 0.0, 1.0);

  let _use_tb = dot(t_dir, b_dir) * 0.0;
  var out: MrtOut;
  out.col = vec4<f32>(col + _use_tb, 1.0);
  out.mask = bloom_m;
  return out;
}

@fragment
fn fs_iron(in: VsMesh, @builtin(front_facing) is_front: bool) -> MrtOut {
  return shade_forged_iron(in.wpos, in.wnorm, in.wtang, in.uv, in.aux.x, in.aux.y, is_front, anim_t());
}

// Gothic pierced lancet filigree lace ring between inner & outer halo arches (alphaToCoverage!)
@vertex
fn vs_halo_lace(@builtin(vertex_index) vid: u32) -> VsMesh {
  let segs = 160u;
  let cell = vid / 6u;
  let c = quad_corner(vid % 6u);
  let t = anim_t();
  let hb = halo_basis(t);
  let hc = halo_center(t);

  let u_ang = (f32(cell) + c.x) / f32(segs);
  let v_rad = c.y;
  let a = u_ang * BM_TAU;
  let r_in = 0.258;
  let r_out = 0.342;
  let rr = mix(r_in, r_out, v_rad);
  let z_bow = -0.008 * sin(v_rad * BM_PI) + 0.006 * sin(a * 8.0);

  let lp = vec3<f32>(cos(a) * rr, sin(a) * rr, z_bow);
  let ln = bm_safe_norm(vec3<f32>(0.10 * cos(a), 0.10 * sin(a), 1.0));
  let lt = bm_safe_norm(vec3<f32>(-sin(a), cos(a), 0.0));

  var out: VsMesh;
  out.wpos = hc + hb * lp;
  out.wnorm = hb * ln;
  out.wtang = hb * lt;
  out.uv = vec2<f32>(u_ang, v_rad);
  out.aux = vec4<f32>(1.2, v_rad, a, 0.0);
  out.pos = project(out.wpos, t);
  return out;
}

@fragment
fn fs_halo_lace(in: VsMesh, @builtin(front_facing) is_front: bool) -> MrtOut {
  let v = in.uv.y;
  let cusp_n = 20.0;
  let ph = fract(in.uv.x * cusp_n);
  let sym = abs(ph - 0.5) * 2.0;
  let arch_curve = 0.10 + 0.80 * bm_pow_safe(sym, 0.62);
  let d_arch = abs(v - arch_curve);
  let d_pillar = abs(sym - 0.94) * 0.62;
  let d_tref = abs(length(vec2<f32>(sym * 0.44, (v - 0.56) * 0.88)) - 0.22);
  let d_bar = 1.0 - smoothstep(0.072, 0.130, min(d_arch, min(d_pillar, d_tref)));
  let outer_crust = smoothstep(0.72, 0.86, v) * smoothstep(0.0, 0.10, 1.0 - v);
  let inner_tie = smoothstep(0.09, 0.02, v) * smoothstep(0.58, 0.86, sym);
  let cov = clamp(max(d_bar, max(outer_crust * 0.94, inner_tie)), 0.0, 1.0);
  var res = shade_forged_iron(in.wpos, in.wnorm, in.wtang, in.uv, 1.15, cov, is_front, anim_t());
  res.col = vec4<f32>(res.col.rgb, cov);
  return res;
}

@vertex
fn vs_halo_ring(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsMesh {
  let u_segs = 144u;
  let v_segs = 10u;
  let q = vid / 6u;
  let iu = q % u_segs;
  let iv = q / u_segs;
  let c = quad_corner(vid % 6u);
  let t = anim_t();
  let hb = halo_basis(t);
  let hc = halo_center(t);

  let u_norm = (f32(iu) + c.x) / f32(u_segs);
  let v_norm = (f32(iv) + c.y) / f32(v_segs);
  let a = u_norm * BM_TAU;
  let phi = v_norm * BM_TAU;

  let is_outer = f32(iid);
  let maj_r = select(0.258, 0.342, is_outer > 0.5);
  let ridge = bm_ridge3_s1(vec2<f32>(cos(a), sin(a)) * 5.2, is_outer * 3.1 + 0.5);
  let crag = select(0.0, 0.017 * bm_pow_safe(0.5 + 0.5 * sin(a * 21.0 + ridge * 3.5), 2.0) + 0.011 * ridge, is_outer > 0.5);
  let tube_r = select(0.0062, 0.0195 + crag, is_outer > 0.5);
  let profile = mix(1.0, 1.44, bm_pow_safe(abs(cos(phi)), 2.0)) * select(1.0, 0.72 + 0.48 * abs(sin(phi * 2.0)), is_outer > 0.5);

  let rad = maj_r + cos(phi) * tube_r * profile;
  let zz = sin(phi) * tube_r * select(0.85, 0.94, is_outer > 0.5);
  let lp = vec3<f32>(cos(a) * rad, sin(a) * rad, zz);
  let ln = bm_safe_norm(vec3<f32>(cos(a) * cos(phi), sin(a) * cos(phi), sin(phi)));
  let lt = bm_safe_norm(vec3<f32>(-sin(a), cos(a), 0.0));

  var out: VsMesh;
  out.wpos = hc + hb * lp;
  out.wnorm = hb * ln;
  out.wtang = hb * lt;
  out.uv = vec2<f32>(u_norm, v_norm);
  out.aux = vec4<f32>(select(0.25, 1.35, is_outer > 0.5), abs(sin(phi)), is_outer, 0.0);
  out.pos = project(out.wpos, t);
  return out;
}

@vertex
fn vs_halo_spikes(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsMesh {
  let l_segs = 18u;
  let r_segs = 6u;
  let q = vid / 6u;
  let il = q / r_segs;
  let ir = q % r_segs;
  let c = quad_corner(vid % 6u);
  let t = anim_t();
  let hb = halo_basis(t);
  let hc = halo_center(t);

  let fi = f32(iid);
  let h0 = bm_hash22(vec2<f32>(fi * 1.73 + 0.3, 4.19));
  let h1 = bm_hash22(vec2<f32>(fi * 3.11 + 1.2, 7.83));

  let hero_angles = array<f32, 12>(
    -0.28, 0.14, 0.50, 0.90, 1.24, 1.54, 1.88, 2.22, 2.60, 2.94, 3.24, 3.52
  );
  let hero_lens = array<f32, 12>(
    0.34, 0.24, 0.34, 0.22, 0.36, 0.26, 0.32, 0.39, 0.22, 0.39, 0.28, 0.20
  );
  var ang: f32;
  var sp_len: f32;
  var base_w: f32;
  var curve_k: f32;
  if (iid < 12u) {
    ang = hero_angles[iid];
    sp_len = hero_lens[iid];
    base_w = 0.038 + 0.020 * h0.x;
    curve_k = (h1.x - 0.5) * 0.34;
  } else {
    let sub = f32(iid - 12u) / 20.0;
    ang = -0.36 + sub * 4.06 + (h0.y - 0.5) * 0.14;
    sp_len = 0.075 + 0.145 * bm_sq(h1.y);
    base_w = 0.017 + 0.024 * h0.x;
    curve_k = (h1.x - 0.5) * 0.44;
  }

  let s = (f32(il) + c.x) / f32(l_segs);
  let phi = ((f32(ir) + c.y) / f32(r_segs)) * BM_TAU;

  let dir0 = vec3<f32>(cos(ang), sin(ang), (h0.x - 0.5) * 0.08);
  let tan0 = bm_safe_norm(vec3<f32>(-sin(ang), cos(ang), 0.0));
  let z_axis = bm_safe_norm(vec3<f32>(0.0, 0.0, 1.0));
  let r_base = 0.332;

  let flare = exp(-s * 4.8) * 1.28;
  let taper = bm_pow_safe(1.0 - s, 1.44) * 0.76 + flare * 0.56;
  let w_x = base_w * (taper + 0.007 * (1.0 - s));
  let w_z = base_w * 0.56 * taper;

  let p_spine = dir0 * (r_base + s * sp_len) + tan0 * (curve_k * s * s * sp_len * 0.64) + z_axis * (0.016 * sin(s * BM_PI) * (h1.y - 0.5));
  let tang_spine = bm_safe_norm(dir0 * sp_len + tan0 * (curve_k * s * sp_len * 1.28));
  let fr = bm_bishop_frame(tang_spine, z_axis);

  let flute = 0.70 + 0.44 * bm_pow_safe(abs(cos(phi * 2.0)), 1.6);
  let crag_n = 1.0 + 0.24 * exp(-s * 2.8) * (bm_ridge3_s1(vec2<f32>(s * 6.0, phi), fi * 0.9) - 0.5);
  let rx = cos(phi) * w_x * flute * crag_n;
  let rz = sin(phi) * w_z * flute * crag_n;

  let lp = p_spine + fr[1] * rz + fr[2] * rx;
  let ln = bm_safe_norm(fr[1] * (sin(phi) / max(w_z, 0.002)) + fr[2] * (cos(phi) / max(w_x, 0.002)) - tang_spine * 0.12);

  var out: VsMesh;
  out.wpos = hc + hb * lp;
  out.wnorm = hb * ln;
  out.wtang = hb * tang_spine;
  out.uv = vec2<f32>(s, (f32(ir) + c.y) / f32(r_segs));
  out.aux = vec4<f32>(0.85, abs(cos(phi * 2.0)), s, fi);
  out.pos = project(out.wpos, t);
  return out;
}

@vertex
fn vs_halo_shards(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsMesh {
  let oct_pts = array<vec3<f32>, 6>(
    vec3<f32>( 1.0, 0.0, 0.0), vec3<f32>(-1.0, 0.0, 0.0),
    vec3<f32>( 0.0, 1.0, 0.0), vec3<f32>( 0.0,-1.0, 0.0),
    vec3<f32>( 0.0, 0.0, 1.0), vec3<f32>( 0.0, 0.0,-1.0),
  );
  let oct_idx = array<u32, 24>(
    0u, 2u, 4u,  2u, 1u, 4u,  1u, 3u, 4u,  3u, 0u, 4u,
    2u, 0u, 5u,  1u, 2u, 5u,  3u, 1u, 5u,  0u, 3u, 5u,
  );
  let pt = oct_pts[oct_idx[vid]];
  let t = anim_t();
  let hb = halo_basis(t);
  let hc = halo_center(t);
  let fi = f32(iid);
  let h0 = bm_hash22(vec2<f32>(fi * 2.13, 9.41));
  let h1 = bm_hash22(vec2<f32>(fi * 4.77, 1.37));

  let is_float = iid >= 120u;
  let ang = -0.34 + h0.x * 4.02;
  let rad = select(
    0.328 + (h0.y - 0.35) * 0.068,
    0.44 + h0.y * 0.24 + 0.015 * sin(t * 0.7 + fi),
    is_float
  );
  let z_off = (h1.x - 0.5) * select(0.038, 0.14, is_float);
  let sc = select(0.005 + 0.013 * bm_sq(h1.y), 0.0012 + 0.0028 * h1.y, is_float);
  let drift = select(vec3<f32>(0.0), vec3<f32>(0.009 * sin(t * 0.6 + fi), 0.014 * cos(t * 0.5 + fi * 1.3), 0.0), is_float);

  let rm = rot_z(ang + select(fi, 0.0, is_float)) * rot_y(fi * 1.7 + t * 0.15);
  let elong = select(vec3<f32>(1.0, 1.4, 0.8), vec3<f32>(0.55, 2.8, 0.55), is_float);
  let lp = vec3<f32>(cos(ang) * rad, sin(ang) * rad, z_off) + drift + (rm * pt) * sc * elong;
  let ln = rm * bm_safe_norm(pt);

  var out: VsMesh;
  out.wpos = hc + hb * lp;
  out.wnorm = hb * ln;
  out.wtang = hb * (rm * vec3<f32>(0.0, 1.0, 0.0));
  out.uv = vec2<f32>(h0.x, h1.y);
  out.aux = vec4<f32>(select(1.4, 0.9, is_float), 0.85, 0.0, fi);
  out.pos = project(out.wpos, t);
  return out;
}

// Sweeping blackened-iron whiplash tendrils fanning visibly out behind left hood ridge!
@vertex
fn vs_tendrils(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsMesh {
  let segs = 40u;
  let cell = vid / 6u;
  let c = quad_corner(vid % 6u);
  let t = anim_t();
  let fi = f32(iid);
  let h0 = bm_hash22(vec2<f32>(fi * 2.91, 5.13));

  let s = (f32(cell) + c.x) / f32(segs);
  let w_u = c.y * 2.0 - 1.0;

  let p0 = vec3<f32>(-0.20 - h0.x * 0.05, 0.44 - h0.y * 0.10, 0.02);
  let p1 = vec3<f32>(-0.38 - h0.y * 0.07, 0.31 - fi * 0.024, 0.06);
  let p2 = vec3<f32>(-0.54 - h0.x * 0.10, 0.14 - fi * 0.036 + 0.026 * sin(t * 0.95 + fi * 1.1 + s * 3.2), 0.09);
  let p3 = vec3<f32>(-0.68 - h0.y * 0.10, -0.02 - fi * 0.038 + 0.042 * sin(t * 1.15 + fi * 1.4), 0.11);

  let inv = 1.0 - s;
  let pos_c = inv * inv * inv * p0 + 3.0 * inv * inv * s * p1 + 3.0 * inv * s * s * p2 + s * s * s * p3;
  let dp_c = 3.0 * inv * inv * (p1 - p0) + 6.0 * inv * s * (p2 - p1) + 3.0 * s * s * (p3 - p2);
  let tang = bm_safe_norm(dp_c);
  let fr = bm_bishop_frame(tang, vec3<f32>(0.0, 0.0, 1.0));
  let wid = (0.015 - 0.0135 * smoothstep(0.0, 1.0, s)) * (0.72 + 0.55 * h0.x);

  var out: VsMesh;
  out.wpos = pos_c + fr[2] * (w_u * wid) + fr[1] * (0.004 * sin(w_u * BM_PI));
  out.wnorm = bm_safe_norm(fr[1] + fr[2] * (w_u * 0.55));
  out.wtang = tang;
  out.uv = vec2<f32>(s, c.y);
  out.aux = vec4<f32>(0.45, 1.0 - abs(w_u), 0.0, fi);
  out.pos = project(out.wpos, t);
  return out;
}

// =========================================================================
// PASS 3: Sculpted Alabaster / Ivory-Silver Silk Veil (7 seamless layered couture shells)
// Hood apex sits cleanly below inner forged-iron arch (open silver sky crescent!).
// =========================================================================
fn silk_sheet_pos(sheet: u32, u_p: f32, v_p: f32, t: f32) -> vec4<f32> {
  let br = sin(t * 0.52 + u_p * 2.0 - v_p * 1.5);
  var p = vec3<f32>(0.0);
  var ao = 1.0;

  if (sheet == 0u) {
    // BACK HOOD DOME & OUTER SILHOUETTE (rounded skull wrap + deep shadow lining sealing neck!)
    let u_s = u_p;
    let v_s = v_p;
    let dome_spread = sin(min(v_s * 2.1, BM_PI * 0.5));
    let arch_w = mix(0.145, 0.58, dome_spread * 0.65 + bm_pow_safe(v_s, 0.52) * 0.35);
    let x_cen = mix(-0.010, 0.0, v_s);
    let x = x_cen + mix(arch_w * 0.98, -arch_w * 1.08, u_s);
    let skull_y = 0.055 * cos((u_s - 0.5) * BM_PI) * (1.0 - v_s);
    let y = mix(0.555, -0.62, v_s) + skull_y;
    let sf = silk_fold_asym(u_s, v_s, 14.0, br);
    let edge_wrap = bm_sq(u_s * 2.0 - 1.0);
    let z = -0.14 + 0.092 * edge_wrap + 0.052 * sin(v_s * 1.8) * edge_wrap + sf.x * 0.018;
    p = vec3<f32>(x, y, z);
    ao = mix(0.16, 0.60, sf.y) * (0.52 + 0.48 * edge_wrap);
  } else if (sheet == 1u) {
    // HERO LEFT HOOD & ASYMMETRICAL CASCADE (rounded natural skull dome peaking gently left-of-center!)
    let u_s = u_p;
    let v_s = v_p;
    // C1-smooth rounded brow arch curving seamlessly around the poised obsidian oval!
    let inner_x = 0.068 - 0.184 * smoothstep(0.0, 0.46, v_s) - 0.032 * smoothstep(0.38, 1.0, v_s) - 0.010 * sin(v_s * 4.5);
    let inner_y = mix(0.528, -0.50, v_s) + 0.042 * sin(v_s * BM_PI);
    let dome_w = mix(0.165, 0.54, bm_pow_safe(v_s, 0.60));
    let x = inner_x - u_s * dome_w - 0.032 * sin(v_s * 2.8) * u_s;
    let skull_lift = 0.058 * sin(u_s * BM_PI * 0.85) * (1.0 - smoothstep(0.0, 0.46, v_s));
    let y = inner_y + skull_lift - u_s * mix(0.012, 0.065, v_s);
    let sf = silk_fold_asym(u_s, v_s * 1.4, 13.5, br);
    let env_amp = (0.014 + 0.024 * u_s) * (0.32 + 0.68 * sin(v_s * BM_PI));
    let arch_billow = 0.072 * sin(u_s * BM_PI * 0.82) * (1.0 - 0.30 * v_s);
    let z = mix(0.158, 0.052, u_s * 0.72) + 0.016 * (1.0 - smoothstep(0.0, 0.28, v_s)) + arch_billow + sf.x * env_amp;
    p = vec3<f32>(x, y, z);
    ao = mix(0.24, 1.0, sf.y) * (0.70 + 0.30 * smoothstep(0.0, 0.18, u_s));
  } else if (sheet == 2u) {
    // RIGHT BROW WRAP & SEAMLESS RIGHT MANTLE (soft curved temple arch + fine diagonal silk creases!)
    let u_s = u_p;
    let v_s = v_p;
    let curve_v = bm_pow_safe(v_s, 0.72);
    let inner_x = -0.042 + 0.218 * smoothstep(0.0, 0.46, v_s) + 0.046 * smoothstep(0.40, 1.0, v_s) + 0.012 * sin(v_s * 5.5);
    let inner_y = mix(0.532, -1.10, v_s) + 0.028 * sin(min(v_s * 2.8, BM_PI));
    let outer_x = mix(0.135, 0.78, bm_pow_safe(curve_v, 0.58)) + 0.055 * sin(v_s * 2.2);
    let skull_drop = -0.028 * u_s * u_s * (1.0 - smoothstep(0.0, 0.42, v_s));
    let outer_y = mix(0.542, -1.10, v_s) + skull_drop - 0.03 * sin(v_s * BM_PI);
    let x = mix(inner_x, outer_x, u_s);
    let y = mix(inner_y, outer_y, u_s);
    let sf = silk_fold_asym(u_s + v_s * 0.18, v_s * 1.6, 17.5, br * 0.9);
    let env_amp = (0.014 + 0.026 * u_s) * (0.38 + 0.62 * smoothstep(0.0, 0.24, v_s));
    let z = mix(0.148, 0.054, u_s * 0.65) + 0.068 * sin(u_s * BM_PI * 0.85) + sf.x * env_amp;
    p = vec3<f32>(x, y, z);
    ao = mix(0.24, 1.0, sf.y) * (0.68 + 0.32 * smoothstep(0.0, 0.18, u_s));
  } else if (sheet == 3u) {
    // LEFT-TO-RIGHT CONTINUOUS OVER-MANTLE SASH (sweeps cleanly off right frame — ZERO chevron cut-edge!)
    let u_s = u_p;
    let v_s = v_p;
    let x = mix(-0.76, 0.78, v_s);
    let sag = -0.25 * bm_pow_safe(sin(v_s * BM_PI * 0.94), 1.15);
    let y_top = mix(-0.04, -0.34, v_s) + sag;
    let width_v = mix(0.32, 0.19, v_s) + 0.09 * sin(v_s * BM_PI);
    let y = y_top - u_s * width_v;
    let sf = silk_fold_asym(u_s + 0.16 * sin(v_s * BM_PI), v_s * 1.2, 13.0, sin(t * 0.48 + v_s * 2.2));
    let env_amp = (0.018 + 0.012 * sin(v_s * BM_PI));
    let z = 0.295 + 0.072 * sin(v_s * BM_PI) + 0.018 * sin(u_s * BM_PI) + sf.x * env_amp;
    p = vec3<f32>(x, y, z);
    ao = mix(0.22, 1.0, sf.y);
  } else if (sheet == 4u) {
    // HERO CENTRAL CHEST COWL HAMMOCK (lush crisp satin swags sweeping off both sides!)
    let u_s = u_p;
    let v_s = v_p;
    let x = mix(-0.76, 0.76, v_s);
    let bowl = sin(v_s * BM_PI);
    let y_lip = mix(-0.20, -0.16, v_s) - 0.34 * bm_pow_safe(bowl, 1.12);
    let y = y_lip - u_s * (0.48 + 0.16 * bowl);
    let sf = silk_fold_asym(u_s - 0.12 * bowl, v_s * 1.5, 16.5, br);
    let env_amp = 0.020 + 0.012 * bowl;
    let z = 0.212 + 0.068 * bowl * (1.0 - 0.24 * u_s) + 0.014 * sin(u_s * BM_PI) + sf.x * env_amp;
    p = vec3<f32>(x, y, z);
    ao = mix(0.22, 1.0, sf.y);
  } else if (sheet == 5u) {
    // LEFT OUTER WING DRAPE (tucked cleanly BEHIND scarf & hood — zero protruding top corner!)
    let u_s = u_p;
    let v_s = v_p;
    let x = mix(-0.48, -0.76, u_s) + 0.05 * v_s * (1.0 - u_s);
    let y = mix(-0.26, -1.10, v_s);
    let sf = silk_fold_asym(u_s, v_s * 1.2, 11.5, br);
    let z = 0.14 + 0.042 * sin(u_s * BM_PI) + sf.x * (0.015 + 0.012 * v_s);
    p = vec3<f32>(x, y, z);
    ao = mix(0.26, 0.98, sf.y);
  } else {
    // LOWER VERTICAL PLEATED SKIRT (fine sharp satin folds tucked cleanly behind cowl!)
    let u_s = u_p;
    let v_s = v_p;
    let x = mix(-0.76, 0.76, u_s) + (u_s - 0.5) * v_s * 0.16;
    let y = mix(-0.42, -1.12, v_s);
    let sf = silk_fold_asym(u_s + sin(u_s * 3.8) * 0.06, v_s, 19.5, br * 0.8);
    let z = 0.095 + 0.046 * sin(u_s * BM_PI) + sf.x * (0.019 + 0.012 * v_s);
    p = vec3<f32>(x, y, z);
    ao = mix(0.22, 1.0, sf.y);
  }

  return vec4<f32>(p, ao);
}

@vertex
fn vs_silk(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsMesh {
  let u_segs = 80u;
  let v_segs = 52u;
  let q = vid / 6u;
  let iu = q % u_segs;
  let iv = q / u_segs;
  let c = quad_corner(vid % 6u);
  let t = anim_t();

  let u_p = (f32(iu) + c.x) / f32(u_segs);
  let v_p = (f32(iv) + c.y) / f32(v_segs);
  let eps = 0.0035;

  let c0 = silk_sheet_pos(iid, u_p, v_p, t);
  let cu = silk_sheet_pos(iid, min(u_p + eps, 1.0), v_p, t);
  let cm = silk_sheet_pos(iid, max(u_p - eps, 0.0), v_p, t);
  let cv = silk_sheet_pos(iid, u_p, min(v_p + eps, 1.0), t);
  let cvm = silk_sheet_pos(iid, u_p, max(v_p - eps, 0.0), t);

  let du = cu.xyz - cm.xyz;
  let dv = cv.xyz - cvm.xyz;
  var n = bm_safe_norm(cross(du, dv));
  if (n.z < 0.0) { n = -n; }

  var out: VsMesh;
  out.wpos = c0.xyz;
  out.wnorm = n;
  out.wtang = bm_safe_norm(du);
  out.uv = vec2<f32>(u_p, v_p);
  out.aux = vec4<f32>(c0.w, f32(iid), 0.0, 0.0);
  out.pos = project(out.wpos, t);
  return out;
}

@fragment
fn fs_silk(in: VsMesh, @builtin(front_facing) is_front: bool) -> MrtOut {
  let t = anim_t();
  var wn = bm_safe_norm(select(-in.wnorm, in.wnorm, is_front));
  let wt = bm_safe_norm(in.wtang - wn * dot(in.wtang, wn));
  let wb = bm_safe_norm(cross(wn, wt));
  let v = bm_safe_norm(cam_pos(t) - in.wpos);

  let w_u = sin(in.uv.x * 195.0 + in.uv.y * 42.0) * 0.015;
  let w_v = cos(in.uv.y * 175.0 - in.uv.x * 34.0) * 0.012;
  let n_s = bm_safe_norm(wn + wt * w_u + wb * w_v);

  let ndv = clamp(dot(n_s, v), 0.001, 1.0);
  let ao = clamp(in.aux.x, 0.22, 1.0);

  // Balanced dual cathedral moonlight rig: gleams luminous pearl-alabaster on BOTH left & right drapes!
  let l_key = bm_safe_norm(vec3<f32>(-0.50, 0.68, 0.58));
  let l_fill = bm_safe_norm(vec3<f32>(0.68, 0.36, 0.64));
  let l_rim = bm_safe_norm(vec3<f32>(0.10, 0.88, -0.46));

  let wrap_key = clamp((dot(n_s, l_key) + 0.28) / 1.28, 0.0, 1.0);
  let wrap_fill = clamp((dot(n_s, l_fill) + 0.22) / 1.22, 0.0, 1.0);
  let rim = bm_pow_safe(1.0 - ndv, 2.6) * (0.35 + 0.65 * clamp(dot(wn, l_rim) * 0.5 + 0.5, 0.0, 1.0));

  let h_key = bm_safe_norm(l_key + v);
  let h_fill = bm_safe_norm(l_fill + v);
  let td_h = dot(wb, h_key);
  let aniso_key = bm_pow_safe(sqrt(max(1.0 - td_h * td_h, 0.0)), 28.0) * max(dot(n_s, l_key), 0.0);
  let aniso_tight = bm_pow_safe(max(dot(n_s, h_key), 0.0), 62.0) * max(dot(n_s, l_key), 0.0);
  let aniso_fill = bm_pow_safe(max(dot(n_s, h_fill), 0.0), 38.0) * max(dot(n_s, l_fill), 0.0);

  let shimmer = 0.94 + 0.08 * sin(t * 0.85 + in.wpos.y * 5.2 - in.wpos.x * 3.1);

  let col_shadow = vec3<f32>(0.016, 0.022, 0.040);
  let col_mid = vec3<f32>(0.50, 0.525, 0.605);
  let col_lit = vec3<f32>(1.52, 1.54, 1.64);

  let ao_sharp = bm_pow_safe(ao, 1.25);
  let diff_val = clamp((wrap_key * 0.82 + wrap_fill * 0.56) * ao_sharp * shimmer, 0.0, 1.54);
  var col = mix(col_shadow, col_mid, smoothstep(0.05, 0.42, diff_val));
  col = mix(col, col_lit, smoothstep(0.38, 0.92, diff_val));

  // Crisp luminous satin specular highlight ribbons riding ridge crests.
  col = col + vec3<f32>(0.98, 1.00, 1.12) * (aniso_key * 0.56 + aniso_tight * 1.55) * ao_sharp * shimmer
            + vec3<f32>(0.88, 0.93, 1.08) * aniso_fill * 0.86 * ao_sharp
            + vec3<f32>(0.90, 0.95, 1.12) * rim * (0.48 + 0.38 * ao_sharp);

  if (in.aux.y > 3.5 && in.aux.y < 4.5) {
    col = col * mix(0.62, 1.0, smoothstep(0.0, 0.10, in.uv.x));
  }
  if (in.aux.y > 0.5 && in.aux.y < 2.5) {
    col = col * mix(0.36, 1.0, smoothstep(0.0, 0.14, in.uv.x));
  }
  if (in.aux.y > 2.5 && in.aux.y < 3.5) {
    col = col * mix(0.75, 1.0, smoothstep(0.0, 0.08, in.uv.x));
  }
  if (!is_front) {
    col = col * vec3<f32>(0.36, 0.39, 0.48);
  }

  let peak_l = max(col.r, max(col.g, col.b));
  let bmask = smoothstep(1.55, 3.2, peak_l) * 0.38;

  var out: MrtOut;
  out.col = vec4<f32>(col, 1.0);
  out.mask = bmask;
  return out;
}

// =========================================================================
// PASS 4: Bold Cavernous Molten Obsidian-Chrome Honeycomb Throat & Chest
// =========================================================================
@vertex
fn vs_obsidian_bust(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsMesh {
  let u_segs = 56u;
  let v_segs = 48u;
  let q = vid / 6u;
  let iu = q % u_segs;
  let iv = q / u_segs;
  let c = quad_corner(vid % 6u);
  let t = anim_t();

  let u_s = (f32(iu) + c.x) / f32(u_segs);
  let v_s = (f32(iv) + c.y) / f32(v_segs);

  var wp: vec3<f32>;
  var wn: vec3<f32>;
  var wt: vec3<f32>;

  if (iid == 0u) {
    // Rounded dome top (zero flat horizontal cylinder rim!) seamlessly curving behind face void -> sternum!
    let ang = mix(-1.38, 1.38, u_s);
    let dome_t = smoothstep(0.0, 0.16, v_s);
    let y = mix(0.515, -0.62, v_s) + 0.03 * cos(ang * 1.1) * (1.0 - dome_t);
    let is_neck = smoothstep(0.28, 0.48, v_s);
    let is_chest = smoothstep(0.46, 0.80, v_s);
    let w_prof = (mix(0.155, 0.132, is_neck) + 0.175 * is_chest) * mix(0.32, 1.0, dome_t);
    let d_prof = (mix(0.12, 0.11, is_neck) + 0.08 * is_chest) * mix(0.45, 1.0, dome_t);
    let cx = mix(0.030, 0.014, v_s);
    let cz = mix(-0.025, 0.044, is_chest);
    let x = cx + sin(ang) * w_prof;
    let z = cz + cos(ang) * d_prof;
    wp = vec3<f32>(x, y, z);
    wn = bm_safe_norm(vec3<f32>(sin(ang) / max(w_prof, 0.02), -0.18 * (v_s - 0.5) + 0.35 * (1.0 - dome_t), cos(ang) / max(d_prof, 0.02)));
    wt = bm_safe_norm(vec3<f32>(cos(ang), 0.0, -sin(ang)));
  } else {
    let ang = mix(-1.1, 1.2, u_s);
    let y = mix(-0.42, -0.98, v_s);
    let r = mix(0.095, 0.145, v_s);
    wp = vec3<f32>(-0.505 + sin(ang) * r, y, 0.12 + cos(ang) * r * 0.72);
    wn = bm_safe_norm(vec3<f32>(sin(ang), 0.08, cos(ang)));
    wt = bm_safe_norm(vec3<f32>(cos(ang), 0.0, -sin(ang)));
  }

  var out: VsMesh;
  out.wpos = wp;
  out.wnorm = wn;
  out.wtang = wt;
  out.uv = vec2<f32>(u_s, v_s);
  out.aux = vec4<f32>(f32(iid), 0.0, 0.0, 0.0);
  out.pos = project(wp, t);
  return out;
}

@fragment
fn fs_obsidian_bust(in: VsMesh) -> MrtOut {
  let t = anim_t();
  let wn = bm_safe_norm(in.wnorm);
  let v = bm_safe_norm(cam_pos(t) - in.wpos);

  // Larger sculptural molten glass bubble cells across chest transitioning to fine filigree up the neck!
  let cell_scale = mix(24.0, 12.2, smoothstep(0.08, -0.42, in.wpos.y));
  let p2 = vec2<f32>(in.wpos.x * cell_scale, in.wpos.y * cell_scale * 0.88 + in.wpos.z * 5.0);
  let cell_a = bm_voro_ridge(p2, t * 0.07);
  let cell_b = bm_voro_ridge(p2 * 2.05 + vec2<f32>(3.4, 7.2), -t * 0.10);
  let cavity = bm_ridge3_s1(p2 * 0.52, in.wpos.z * 8.0 + t * 0.04);
  let lace = max(cell_a * 0.96, cell_b * 0.78);
  let hole_ao = smoothstep(0.28, 0.86, lace);

  let e = 0.045;
  let la_x = bm_voro_ridge(p2 + vec2<f32>(e, 0.0), t * 0.07) - bm_voro_ridge(p2 - vec2<f32>(e, 0.0), t * 0.07);
  let la_y = bm_voro_ridge(p2 + vec2<f32>(0.0, e), t * 0.07) - bm_voro_ridge(p2 - vec2<f32>(0.0, e), t * 0.07);
  let lb_x = bm_voro_ridge(p2 * 2.05 + vec2<f32>(3.4 + e, 7.2), -t * 0.10) - bm_voro_ridge(p2 * 2.05 + vec2<f32>(3.4 - e, 7.2), -t * 0.10);
  let lb_y = bm_voro_ridge(p2 * 2.05 + vec2<f32>(3.4, 7.2 + e), -t * 0.10) - bm_voro_ridge(p2 * 2.05 + vec2<f32>(3.4, 7.2 - e), -t * 0.10);

  let fr = bm_bishop_frame(wn, vec3<f32>(0.0, 1.0, 0.0));
  let grad = fr[2] * (la_x * 1.65 + lb_x * 0.95) + fr[1] * (la_y * 1.65 + lb_y * 0.95);
  let n_m = bm_safe_norm(wn - grad * 3.0);

  let ndv = clamp(dot(n_m, v), 0.001, 1.0);
  let fres = bm_fresnel_schlick(ndv, vec3<f32>(0.07, 0.08, 0.11));

  let rdir = reflect(-v, n_m);
  let silk_bounce = smoothstep(-0.12, 0.65, abs(rdir.x) * 0.8 + rdir.y * 0.5) * 0.62;
  let l_key = bm_safe_norm(vec3<f32>(-0.44, 0.68, 0.66));
  let l_rim = bm_safe_norm(vec3<f32>(0.58, 0.42, 0.70));
  let h_key = bm_safe_norm(l_key + v);
  let h_rim = bm_safe_norm(l_rim + v);

  let spec_k = bm_ocean_ggx_bandlimited(0.068, ndv, max(dot(n_m, h_key), 0.0), 0.011) * max(dot(n_m, l_key), 0.0);
  let spec_r = bm_ocean_ggx_bandlimited(0.095, ndv, max(dot(n_m, h_rim), 0.0), 0.014) * max(dot(n_m, l_rim), 0.0);

  let sp_grid = floor(p2 * 1.7);
  let sp_f = fract(p2 * 1.7) - 0.5;
  let sp_h = bm_hash22(sp_grid);
  let spark = exp(-dot(sp_f, sp_f) * 85.0) * step(0.82, sp_h.x)
            * lace * (0.4 + 0.6 * bm_pow_safe(0.5 + 0.5 * sin(t * 2.4 + sp_h.y * 40.0), 2.0));

  var col = vec3<f32>(0.0005, 0.0007, 0.0014)
          + vec3<f32>(0.80, 0.86, 0.98) * fres * silk_bounce * (0.14 + 0.98 * hole_ao) * (0.65 + 0.55 * cavity)
          + vec3<f32>(0.98, 1.00, 1.14) * spec_k * (0.12 + 1.05 * lace)
          + vec3<f32>(0.80, 0.88, 1.08) * spec_r * (0.10 + 0.80 * lace)
          + vec3<f32>(3.0, 3.15, 3.6) * spark;

  let top_ao = smoothstep(0.0, 0.24, in.uv.y);
  col = col * (0.34 + 0.66 * top_ao);

  let hi = max(col.r, max(col.g, col.b));
  var out: MrtOut;
  out.col = vec4<f32>(col, 1.0);
  out.mask = smoothstep(0.92, 2.4, hi) * 0.92;
  return out;
}

// =========================================================================
// PASS 5: Bottomless Starry Obsidian Face Void
// =========================================================================
@vertex
fn vs_face_void(@builtin(vertex_index) vid: u32) -> VsMesh {
  let u_segs = 48u;
  let v_segs = 32u;
  let q = vid / 6u;
  let iu = q % u_segs;
  let iv = q / u_segs;
  let c = quad_corner(vid % 6u);
  let t = anim_t();

  let u_s = (f32(iu) + c.x) / f32(u_segs);
  let v_s = (f32(iv) + c.y) / f32(v_segs);
  let theta = mix(-BM_PI * 0.52, BM_PI * 0.52, u_s);
  let phi = mix(-BM_PI * 0.48, BM_PI * 0.48, v_s);

  let rad = face_radii();
  let lp = vec3<f32>(sin(theta) * cos(phi) * rad.x, sin(phi) * rad.y, cos(theta) * cos(phi) * rad.z);
  let ln = bm_safe_norm(lp / (rad * rad));
  let fb = face_basis(t);
  let fc = face_center(t);

  var out: VsMesh;
  out.wpos = fc + fb * lp;
  out.wnorm = fb * ln;
  out.wtang = fb * bm_safe_norm(vec3<f32>(cos(theta), 0.0, -sin(theta)));
  out.uv = vec2<f32>(u_s, v_s);
  out.aux = vec4<f32>(lp, 0.0);
  out.pos = project(out.wpos, t);
  return out;
}

fn star_layer(uv_in: vec2<f32>, scale: f32, thresh: f32, t: f32, seed: f32) -> f32 {
  let g = uv_in * scale;
  let id = floor(g);
  let f = fract(g) - 0.5;
  let h = bm_hash22(id + vec2<f32>(seed * 17.3, seed * 31.7));
  if (h.x < thresh) { return 0.0; }
  let off = (h - 0.5) * 0.68;
  let d = length(f - off);
  let twinkle = 0.55 + 0.45 * sin(t * (1.3 + h.y * 2.2) + h.x * 55.0);
  let core = exp(-bm_sq(d * 20.0)) * twinkle;
  let halo = exp(-bm_sq(d * 5.6)) * twinkle * 0.24;
  return (core + halo) * smoothstep(thresh, 1.0, h.x);
}

@fragment
fn fs_face_void(in: VsMesh) -> MrtOut {
  let t = anim_t();
  let wn = bm_safe_norm(in.wnorm);
  let v = bm_safe_norm(cam_pos(t) - in.wpos);
  let ndv = clamp(dot(wn, v), 0.0, 1.0);

  var col = vec3<f32>(0.00028, 0.00034, 0.00058);

  let center_mask = smoothstep(0.16, 0.72, ndv);
  let p_dir = v.xy * 0.48 + in.aux.xy * 1.15;
  let s1 = star_layer(p_dir + vec2<f32>(t * 0.010, -t * 0.007), 14.0, 0.85, t, 1.0);
  let s2 = star_layer(p_dir * 1.32 + vec2<f32>(-t * 0.016, t * 0.011), 26.0, 0.88, t, 2.7);
  let s3 = star_layer(p_dir * 1.75 + vec2<f32>(t * 0.024, t * 0.014), 46.0, 0.91, t, 4.3);

  let neb = bm_ridge3_s1(p_dir * 4.0 + vec2<f32>(t * 0.02, -t * 0.015), t * 0.05);
  col = col + vec3<f32>(0.005, 0.008, 0.022) * bm_pow_safe(neb, 3.0) * center_mask;
  col = col + vec3<f32>(0.80, 0.88, 1.14) * (s1 * 1.95 + s2 * 1.30 + s3 * 0.95) * center_mask;

  // Curved mirror-obsidian glass Fresnel cheek reflections (unmistakable polished black dome!).
  let l_hood = bm_safe_norm(vec3<f32>(0.78, -0.05, 0.48));
  let h_hood = bm_safe_norm(l_hood + v);
  let hood_spec = bm_pow_safe(max(dot(wn, h_hood), 0.0), 68.0) * 0.24 * smoothstep(0.06, 0.58, 1.0 - ndv);
  let ul_fres = bm_pow_safe(1.0 - ndv, 3.2) * smoothstep(-0.08, 0.68, -wn.x) * smoothstep(-0.18, 0.72, wn.y);
  let ul_arc = exp(-bm_sq((ndv - 0.36) * 8.0)) * smoothstep(0.08, 0.78, -wn.x) * smoothstep(-0.08, 0.72, wn.y);
  let r_jaw = bm_pow_safe(1.0 - ndv, 4.0) * smoothstep(0.10, 0.80, wn.x) * smoothstep(0.18, -0.55, wn.y);
  col = col + vec3<f32>(0.84, 0.90, 1.06) * (hood_spec + ul_fres * 0.42 + ul_arc * 0.24 + r_jaw * 0.12);

  var out: MrtOut;
  out.col = vec4<f32>(col, 1.0);
  out.mask = clamp((s1 * 0.90 + s2 * 0.55) * center_mask, 0.0, 0.80);
  return out;
}

// =========================================================================
// PASS 6: Pitch-Obsidian Rim Lace Beads & Irregular Dripping Mercury Filaments
// =========================================================================
@vertex
fn vs_face_beads(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsMesh {
  let u_segs = 8u;
  let v_segs = 6u;
  let q = vid / 6u;
  let iu = q % u_segs;
  let iv = q / u_segs;
  let c = quad_corner(vid % 6u);
  let t = anim_t();

  let th = ((f32(iu) + c.x) / f32(u_segs)) * BM_TAU;
  let ph = ((f32(iv) + c.y) / f32(v_segs) - 0.5) * BM_PI;
  let sp = vec3<f32>(cos(th) * cos(ph), sin(ph), sin(th) * cos(ph));

  let fi = f32(iid);
  let h0 = bm_hash22(vec2<f32>(fi * 1.91, 3.37));
  let h1 = bm_hash22(vec2<f32>(fi * 3.53, 8.11));

  let rim_ang = -0.5 + (fi / 160.0) * BM_TAU + (h0.x - 0.5) * 0.14;
  let fb = face_basis(t);
  let fc = face_center(t);
  let rad = face_radii();
  let radial_j = (h0.y - 0.35) * 0.032;
  let lp = vec3<f32>(
    cos(rim_ang) * (rad.x - 0.006 + radial_j * 0.75),
    sin(rim_ang) * (rad.y - 0.004 + radial_j * 0.75),
    0.072 + 0.024 * sin(rim_ang) + (h1.y - 0.5) * 0.022
  );
  let bead_r = 0.0028 + 0.0076 * bm_sq(h1.x) * (0.65 + 0.45 * sin(rim_ang * 2.0 + 0.8));
  let wp = fc + fb * (lp + sp * vec3<f32>(bead_r, bead_r * (1.0 + 0.4 * h1.y), bead_r));

  var out: VsMesh;
  out.wpos = wp;
  out.wnorm = fb * sp;
  out.wtang = fb * vec3<f32>(-sin(th), 0.0, cos(th));
  out.uv = vec2<f32>(h0.x, h1.y);
  out.aux = vec4<f32>(2.2, 0.95, 0.0, fi);
  out.pos = project(wp, t);
  return out;
}

@vertex
fn vs_drips(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsMesh {
  let segs = 20u;
  let cell = vid / 6u;
  let c = quad_corner(vid % 6u);
  let t = anim_t();
  let fi = f32(iid);
  let h0 = bm_hash22(vec2<f32>(fi * 2.41, 6.73));
  let h1 = bm_hash22(vec2<f32>(fi * 5.07, 2.19));

  let s = (f32(cell) + c.x) / f32(segs);
  let w_u = c.y * 2.0 - 1.0;

  let fb = face_basis(t);
  let fc = face_center(t);
  let rad = face_radii();
  // Organic irregular positions around brow and cheek (zero barcode spacing!)
  let is_brow = iid < 8u;
  let ang = select(
    -1.05 + h1.y * 0.95 - select(0.0, 1.55, iid > 15u),
    0.72 + h1.y * 1.45,
    is_brow
  );
  let start_l = vec3<f32>(cos(ang) * (rad.x + 0.004), sin(ang) * (rad.y + 0.003), 0.128 + 0.014 * h0.y);
  let start_w = fc + fb * start_l;
  let len = select(0.14 + 0.28 * bm_sq(h0.x), 0.05 + 0.15 * bm_sq(h0.x), is_brow);
  let sway = (0.011 * sin(s * 4.8 + fi * 2.7) + 0.004 * sin(t * 1.15 + fi * 1.7 + s * 3.5)) * s;
  let wp_c = start_w + vec3<f32>(sway, -s * len, 0.009 * sin(s * BM_PI));

  let mid_drop = exp(-bm_sq((s - 0.50) * 14.0)) * 0.0018 * h1.y;
  let tip_drop = exp(-bm_sq((s - 0.94) * 12.0)) * 0.0036 * (0.6 + 0.8 * h1.x);
  let wid = mix(0.0022, 0.00048, smoothstep(0.0, 0.72, s)) + mid_drop + tip_drop;

  var out: VsMesh;
  out.wpos = wp_c + vec3<f32>(w_u * wid, 0.0, 0.0018 * (1.0 - w_u * w_u));
  out.wnorm = bm_safe_norm(vec3<f32>(w_u * 0.92, -0.15 * (1.0 - tip_drop * 60.0), 0.6));
  out.wtang = vec3<f32>(0.0, -1.0, 0.0);
  out.uv = vec2<f32>(s, c.y);
  out.aux = vec4<f32>(2.1, 1.0 - abs(w_u), 0.0, fi);
  out.pos = project(out.wpos, t);
  return out;
}

// =========================================================================
// PASS 7: Draped Blackened-Iron Collar Chains (running off bottom edge — zero hovering ends!)
// =========================================================================
@vertex
fn vs_chains(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsMesh {
  let u_segs = 8u;
  let v_segs = 4u;
  let q = vid / 6u;
  let iu = q % u_segs;
  let iv = q / u_segs;
  let c = quad_corner(vid % 6u);
  let t = anim_t();

  let links_per = 48u;
  let chain_id = iid / links_per;
  let li = iid % links_per;
  let s = (f32(li) + 0.5) / f32(links_per);

  // Left anchors tucked beneath left shoulder cowl edge; right ends sweep cleanly past bottom-right frame!
  var p0: vec3<f32>; var p1: vec3<f32>; var sag: f32;
  if (chain_id == 0u) {
    p0 = vec3<f32>(-0.22, -0.60, 0.23); p1 = vec3<f32>(0.56, -0.44, 0.34); sag = 0.36;
  } else if (chain_id == 1u) {
    p0 = vec3<f32>(-0.18, -0.66, 0.24); p1 = vec3<f32>(0.58, -0.50, 0.35); sag = 0.42;
  } else {
    p0 = vec3<f32>(-0.25, -0.58, 0.23); p1 = vec3<f32>(0.54, -0.56, 0.34); sag = 0.48;
  }
  let sway = 0.004 * sin(t * 0.72 + f32(chain_id) * 1.9) * sin(s * BM_PI);
  // Tucks left chain anchors smoothly behind lower scarf lip, arches cleanly out across cowl right!
  let z_lift = 0.075 * sin(s * BM_PI) + 0.08 * smoothstep(0.04, 0.26, s);
  let pc = mix(p0, p1, s) + vec3<f32>(sway, -sag * 4.0 * s * (1.0 - s), z_lift);
  let dc = (p1 - p0) + vec3<f32>(0.0, -sag * 4.0 * (1.0 - 2.0 * s), 0.065 * BM_PI * cos(s * BM_PI));
  let fr = bm_bishop_frame(bm_safe_norm(dc), vec3<f32>(0.0, 0.0, 1.0));

  let twist = select(0.0, BM_PI * 0.5, (li & 1u) == 1u);
  let lu = ((f32(iu) + c.x) / f32(u_segs)) * BM_TAU;
  let lv = ((f32(iv) + c.y) / f32(v_segs)) * BM_TAU;

  let link_a = 0.0115;
  let link_b = 0.0070;
  let tube = 0.0033;
  let ring_p = vec3<f32>(cos(lu) * link_a, sin(lu) * link_b, 0.0);
  let ring_n = bm_safe_norm(vec3<f32>(cos(lu) / link_a, sin(lu) / link_b, 0.0));
  let off = ring_p + (ring_n * cos(lv) + vec3<f32>(0.0, 0.0, sin(lv))) * tube;
  let ln_loc = bm_safe_norm(ring_n * cos(lv) + vec3<f32>(0.0, 0.0, sin(lv)));

  let rm = rot_x(twist);
  let ro = rm * off;
  let rn = rm * ln_loc;

  var out: VsMesh;
  out.wpos = pc + fr[0] * ro.x + fr[1] * ro.y + fr[2] * ro.z;
  out.wnorm = bm_safe_norm(fr[0] * rn.x + fr[1] * rn.y + fr[2] * rn.z);
  out.wtang = fr[0];
  out.uv = vec2<f32>(s, f32(chain_id) * 0.33);
  out.aux = vec4<f32>(0.5, 0.72, 0.0, f32(iid));
  out.pos = project(out.wpos, t);
  return out;
}

// =========================================================================
// PASS 8: Needle-Sharp Celestial Diffraction Stars & Floating Silver Dust Motes
// =========================================================================
@vertex
fn vs_sprites(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsSprite {
  let c = quad_corner(vid % 6u) * 2.0 - 1.0;
  let t = anim_t();
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.x / res.y;

  let is_mote = iid >= 28u;
  var wp = vec3<f32>(0.0);
  var sz = 0.02;
  var inten = 1.0;
  var phase = 0.0;
  var kind = 0.0;

  if (!is_mote) {
    let stars = array<vec4<f32>, 8>(
      vec4<f32>( 0.024, -0.255, 0.235, 0.165), // unmistakable hero sternum star flare!
      vec4<f32>( 0.068, -0.375, 0.245, 0.088), // secondary lower chest glint
      vec4<f32>(-0.022, -0.145, 0.205, 0.044), // delicate upper sternum spark
      vec4<f32>( 0.082,  0.465, 0.195, 0.058), // subtle brow crown jewel spark
      vec4<f32>(-0.048,  0.145, 0.185, 0.036), // left jaw pinpoint
      vec4<f32>( 0.155,  0.190, 0.180, 0.038), // right jaw pinpoint
      vec4<f32>(-0.068, -0.295, 0.225, 0.034), // chest left pinpoint
      vec4<f32>( 0.092, -0.205, 0.220, 0.036), // chest right pinpoint
    );
    if (iid < 8u) {
      let s0 = stars[iid];
      wp = s0.xyz;
      sz = s0.w;
      inten = select(1.25, 3.15, iid == 0u);
      phase = f32(iid) * 1.43;
    } else {
      let hi = f32(iid - 8u);
      let hh = bm_hash22(vec2<f32>(hi * 2.17, 5.71));
      let ang = -0.28 + hh.x * 3.92;
      let hb = halo_basis(t);
      let hc = halo_center(t);
      let rr = 0.332 + hh.y * 0.058;
      wp = hc + hb * vec3<f32>(cos(ang) * rr, sin(ang) * rr, 0.028);
      sz = 0.022 + 0.026 * bm_sq(hh.y);
      inten = 0.85 + 0.65 * hh.x;
      phase = hi * 2.09;
    }
    kind = 0.0;
  } else {
    let mi = f32(iid - 28u);
    let mh0 = bm_hash22(vec2<f32>(mi * 1.71, 2.93));
    let mh1 = bm_hash22(vec2<f32>(mi * 3.43, 8.17));
    let y_loop = fract(mh0.y + t * (0.018 + 0.024 * mh1.x));
    wp = vec3<f32>(
      mix(-0.62, 0.62, mh0.x) + 0.032 * sin(t * 0.55 + mi * 1.3),
      mix(-1.05, 1.05, y_loop),
      mix(-0.45, 0.55, mh1.y)
    );
    sz = 0.0040 + 0.0095 * bm_sq(mh1.x);
    inten = (0.28 + 0.62 * mh1.x) * smoothstep(0.0, 0.14, y_loop) * smoothstep(1.0, 0.86, y_loop);
    phase = mi * 0.91;
    kind = 1.0;
  }

  let pc = project(wp, t);
  let ndc_sz = vec2<f32>(sz / asp, sz);
  var out: VsSprite;
  out.pos = vec4<f32>(pc.xy + c * ndc_sz * pc.w, pc.z, pc.w);
  out.suv = c;
  out.data = vec4<f32>(inten, fract(f32(iid) * 0.37), kind, phase);
  return out;
}

@fragment
fn fs_sprites(in: VsSprite) -> MrtOut {
  let t = anim_t();
  let p = in.suv;
  let r = length(p);
  let inten = in.data.x;
  let kind = in.data.z;
  let phase = in.data.w;

  var col = vec3<f32>(0.0);
  var mask = 0.0;

  if (kind < 0.5) {
    // Razor-thin gothic lens diffraction star (delicate tapered needles, crisp pinpoint heart!)
    let pulse = 0.72 + 0.28 * sin(t * 2.1 + phase);
    let core = exp(-bm_sq(r * 22.0)) * 2.2 + exp(-bm_sq(r * 7.5)) * 0.20;
    let cross_h = exp(-abs(p.y) * 62.0 - abs(p.x) * 2.4) * 0.72;
    let cross_v = exp(-abs(p.x) * 62.0 - abs(p.y) * 2.8) * 0.52;
    let ca = cos(0.785398 + phase * 0.12);
    let sa = sin(0.785398 + phase * 0.12);
    let d1 = abs(p.x * ca + p.y * sa);
    let d2 = abs(-p.x * sa + p.y * ca);
    let diag = (exp(-d1 * 72.0 - r * 4.4) + exp(-d2 * 72.0 - r * 4.4)) * 0.36;
    let shape = (core + cross_h + cross_v + diag) * (1.0 - smoothstep(0.72, 1.0, r)) * pulse;
    col = vec3<f32>(0.96, 0.99, 1.15) * shape * inten;
    mask = clamp(shape * inten * 0.85, 0.0, 1.0);
  } else {
    let tw = 0.55 + 0.45 * sin(t * 1.7 + phase * 3.0);
    let soft = exp(-bm_sq(r * 2.6)) * (1.0 - smoothstep(0.6, 1.0, r)) * tw;
    col = mix(vec3<f32>(0.76, 0.84, 1.02), vec3<f32>(0.95, 0.96, 1.05), in.data.y) * soft * inten * 1.15;
    mask = clamp(soft * inten * 0.42, 0.0, 0.62);
  }

  var out: MrtOut;
  out.col = vec4<f32>(col, 1.0);
  out.mask = mask;
  return out;
}
