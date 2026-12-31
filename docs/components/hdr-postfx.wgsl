// SPDX-License-Identifier: MIT
// Reusable Linear HDR Post-FX pipeline for BloodMagic WebGPU studios.
// Layout matches bm_visual_craft.pack_gpu_uniforms / bm_postfx.pack_postfx_uniforms (16 x f32 = 64 bytes).

struct PostUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look (0=Default, 1=Punchy, 2=Golden; +10 sceneTex.a selective bloom, +20 bloom_mask_tex.r MRT, +40 receiverMask bloom suppression)
};

struct PassParams {
  texel: vec2<f32>,
  radius: f32,
  weight: f32,
  extra: vec4<f32>, // x = glare_angle_rad (0.0 = horizontal), yzw reserved
};

@group(0) @binding(0) var u_sampler: sampler;
@group(0) @binding(1) var src_tex: texture_2d<f32>;
@group(0) @binding(2) var bloom_tex: texture_2d<f32>;
@group(0) @binding(3) var<uniform> post_u: PostUniforms;
@group(0) @binding(4) var<uniform> pass_p: PassParams;
@group(0) @binding(5) var bloom_mask_tex: texture_2d<f32>;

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
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

fn luma_rec709(c: vec3<f32>) -> f32 {
  return dot(c, vec3<f32>(0.2126, 0.7152, 0.0722));
}

fn safe_hdr(c: vec3<f32>) -> vec3<f32> {
  return clamp(max(c, vec3<f32>(0.0)), vec3<f32>(0.0), vec3<f32>(64.0));
}

fn soft_threshold(c: vec3<f32>, thresh: f32) -> vec3<f32> {
  let br = max(c.r, max(c.g, c.b));
  let knee = max(thresh * 0.45, 0.001);
  var soft = clamp(br - thresh + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 0.00001);
  let contrib = max(soft, br - thresh) / max(br, 0.00001);
  return c * max(contrib, 0.0);
}

// Karis-weighted 4-tap box prefilter to eliminate HDR fireflies.
@fragment
fn fs_prefilter(in: VsOut) -> @location(0) vec4<f32> {
  let t = pass_p.texel * 0.5;
  let flags = i32(floor((max(post_u.u3.w, 0.0) + 0.5) * 0.1));
  let mask_mode = select(select(0, 1, (flags & 1) != 0), 2, (flags & 2) != 0);
  let uv0 = in.uv + vec2<f32>(-t.x, -t.y);
  let uv1 = in.uv + vec2<f32>( t.x, -t.y);
  let uv2 = in.uv + vec2<f32>(-t.x,  t.y);
  let uv3 = in.uv + vec2<f32>( t.x,  t.y);
  let r0 = textureSample(src_tex, u_sampler, uv0);
  let r1 = textureSample(src_tex, u_sampler, uv1);
  let r2 = textureSample(src_tex, u_sampler, uv2);
  let r3 = textureSample(src_tex, u_sampler, uv3);
  var m0 = 1.0;
  var m1 = 1.0;
  var m2 = 1.0;
  var m3 = 1.0;
  if (mask_mode == 2) {
    m0 = clamp(textureSampleLevel(bloom_mask_tex, u_sampler, uv0, 0.0).r, 0.0, 1.0);
    m1 = clamp(textureSampleLevel(bloom_mask_tex, u_sampler, uv1, 0.0).r, 0.0, 1.0);
    m2 = clamp(textureSampleLevel(bloom_mask_tex, u_sampler, uv2, 0.0).r, 0.0, 1.0);
    m3 = clamp(textureSampleLevel(bloom_mask_tex, u_sampler, uv3, 0.0).r, 0.0, 1.0);
  } else if (mask_mode == 1) {
    m0 = clamp(r0.a, 0.0, 1.0);
    m1 = clamp(r1.a, 0.0, 1.0);
    m2 = clamp(r2.a, 0.0, 1.0);
    m3 = clamp(r3.a, 0.0, 1.0);
  }
  let s0 = safe_hdr(r0.rgb) * m0;
  let s1 = safe_hdr(r1.rgb) * m1;
  let s2 = safe_hdr(r2.rgb) * m2;
  let s3 = safe_hdr(r3.rgb) * m3;
  let w0 = 1.0 / (1.0 + luma_rec709(s0));
  let w1 = 1.0 / (1.0 + luma_rec709(s1));
  let w2 = 1.0 / (1.0 + luma_rec709(s2));
  let w3 = 1.0 / (1.0 + luma_rec709(s3));
  let avg = (s0 * w0 + s1 * w1 + s2 * w2 + s3 * w3) / (w0 + w1 + w2 + w3);
  return vec4<f32>(soft_threshold(avg, post_u.u2.y), 1.0);
}

// 13-tap Jimenez dual-Kawase downsample.
@fragment
fn fs_kawase_down(in: VsOut) -> @location(0) vec4<f32> {
  let x = pass_p.texel.x;
  let y = pass_p.texel.y;
  let uv = in.uv;
  let a = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>(-2.0 * x,  2.0 * y)).rgb);
  let b = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( 0.0,      2.0 * y)).rgb);
  let c = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( 2.0 * x,  2.0 * y)).rgb);
  let d = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>(-2.0 * x,  0.0)).rgb);
  let e = safe_hdr(textureSample(src_tex, u_sampler, uv).rgb);
  let f = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( 2.0 * x,  0.0)).rgb);
  let g = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>(-2.0 * x, -2.0 * y)).rgb);
  let h = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( 0.0,     -2.0 * y)).rgb);
  let i = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( 2.0 * x, -2.0 * y)).rgb);
  let j = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>(-x,  y)).rgb);
  let k = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( x,  y)).rgb);
  let l = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>(-x, -y)).rgb);
  let m = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( x, -y)).rgb);
  let out = e * 0.125
          + (a + c + g + i) * 0.03125
          + (b + d + f + h) * 0.0625
          + (j + k + l + m) * 0.125;
  return vec4<f32>(out, 1.0);
}

// 9-tap tent upsample (drawn additively onto parent bloom mip).
@fragment
fn fs_kawase_up(in: VsOut) -> @location(0) vec4<f32> {
  let x = pass_p.texel.x * pass_p.radius;
  let y = pass_p.texel.y * pass_p.radius;
  let uv = in.uv;
  let a = textureSample(src_tex, u_sampler, uv + vec2<f32>(-x,  y)).rgb;
  let b = textureSample(src_tex, u_sampler, uv + vec2<f32>( 0.0, y)).rgb;
  let c = textureSample(src_tex, u_sampler, uv + vec2<f32>( x,  y)).rgb;
  let d = textureSample(src_tex, u_sampler, uv + vec2<f32>(-x,  0.0)).rgb;
  let e = textureSample(src_tex, u_sampler, uv).rgb;
  let f = textureSample(src_tex, u_sampler, uv + vec2<f32>( x,  0.0)).rgb;
  let g = textureSample(src_tex, u_sampler, uv + vec2<f32>(-x, -y)).rgb;
  let h = textureSample(src_tex, u_sampler, uv + vec2<f32>( 0.0, -y)).rgb;
  let i = textureSample(src_tex, u_sampler, uv + vec2<f32>( x, -y)).rgb;
  let out = (e * 4.0 + (b + d + f + h) * 2.0 + (a + c + g + i)) * (1.0 / 16.0);
  return vec4<f32>(out * pass_p.weight, 1.0);
}

// Oriented anamorphic diffraction streak (extra.x = angle rad, default 0.0 horizontal) with faint perpendicular cross.
@fragment
fn fs_anamorphic_glare(in: VsOut) -> @location(0) vec4<f32> {
  let r = max(pass_p.radius, 0.5);
  let tx = pass_p.texel.x * r;
  let ty = pass_p.texel.y * r;
  let ang = pass_p.extra.x;
  let ca = cos(ang);
  let sa = sin(ang);
  let dir_h = vec2<f32>(ca * tx, sa * ty);
  let dir_v = vec2<f32>(-sa * tx, ca * ty);
  var h_acc = safe_hdr(textureSample(src_tex, u_sampler, in.uv).rgb) * 0.18;
  var h_w = 0.18;
  for (var i = 1; i <= 7; i = i + 1) {
    let fi = f32(i);
    let off = dir_h * (fi * 2.25);
    let w = exp(-fi * 0.42);
    h_acc = h_acc + (safe_hdr(textureSample(src_tex, u_sampler, in.uv + off).rgb)
                   + safe_hdr(textureSample(src_tex, u_sampler, in.uv - off).rgb)) * w;
    h_w = h_w + 2.0 * w;
  }
  var v_acc = vec3<f32>(0.0);
  var v_w = 0.0;
  for (var j = 1; j <= 4; j = j + 1) {
    let fj = f32(j);
    let off = dir_v * (fj * 2.0);
    let w = exp(-fj * 0.72);
    v_acc = v_acc + (safe_hdr(textureSample(src_tex, u_sampler, in.uv + off).rgb)
                   + safe_hdr(textureSample(src_tex, u_sampler, in.uv - off).rgb)) * w;
    v_w = v_w + 2.0 * w;
  }
  let streak = (h_acc / h_w) + (v_acc / max(v_w, 1e-4)) * 0.22;
  return vec4<f32>(streak * max(pass_p.weight, 0.0), 0.0);
}

fn agx_default_contrast(x: vec3<f32>) -> vec3<f32> {
  let x2 = x * x;
  let x4 = x2 * x2;
  return 15.5 * x4 * x2
       - 40.14 * x4 * x
       + 31.96 * x4
       - 6.868 * x2 * x
       + 0.4298 * x2
       + 0.1191 * x
       - 0.00232;
}

// Canonical AgX filmic tonemapping (inset -> log2 -> 6th-order sigmoid -> outset).
fn agx_tonemap(color: vec3<f32>) -> vec3<f32> {
  let agx_mat = mat3x3<f32>(
    vec3<f32>(0.842479062253094, 0.0423282422610123, 0.0423756549057051),
    vec3<f32>(0.0784335999999992, 0.878468636469772, 0.0784336),
    vec3<f32>(0.0792237451477643, 0.0791661274605434, 0.879142973793104)
  );
  let agx_mat_inv = mat3x3<f32>(
    vec3<f32>(1.19687900512017, -0.0528968517574562, -0.0529716355144438),
    vec3<f32>(-0.0980208811401368, 1.15190312990417, -0.0980434501171241),
    vec3<f32>(-0.0990297440797205, -0.0989611768448433, 1.15107367264116)
  );
  var val = agx_mat * max(color, vec3<f32>(0.0));
  val = clamp(log2(max(val, vec3<f32>(1e-10))), vec3<f32>(-12.47393), vec3<f32>(4.026069));
  val = (val - vec3<f32>(-12.47393)) / (4.026069 - (-12.47393));
  val = agx_default_contrast(val);
  val = agx_mat_inv * val;
  return clamp(pow(max(val, vec3<f32>(0.0)), vec3<f32>(2.2)), vec3<f32>(0.0), vec3<f32>(1.0));
}

// Canonical AgX CDL look (u3.w: 0=Default, 1=Punchy, 2=Golden).
fn apply_agx_look(c: vec3<f32>, look_code: f32) -> vec3<f32> {
  if (look_code > 1.5) {
    let p = clamp(c, vec3<f32>(0.0), vec3<f32>(1.0));
    let gld = vec3<f32>(pow(p.r, 1.25) * 1.04, pow(p.g, 1.32), pow(p.b, 1.48) * 0.90);
    let lw = luma_rec709(gld);
    return clamp(vec3<f32>(lw) + (gld - vec3<f32>(lw)) * 1.28, vec3<f32>(0.0), vec3<f32>(1.0));
  }
  if (look_code > 0.5) {
    let p = pow(clamp(c, vec3<f32>(0.0), vec3<f32>(1.0)), vec3<f32>(1.35));
    let lw = luma_rec709(p);
    return clamp(vec3<f32>(lw) + (p - vec3<f32>(lw)) * 1.40, vec3<f32>(0.0), vec3<f32>(1.0));
  }
  return c;
}

fn ign(p: vec2<f32>) -> f32 {
  return fract(52.9829189 * fract(dot(p, vec2<f32>(0.06711056, 0.00583715))));
}

fn linear_to_srgb(c: vec3<f32>) -> vec3<f32> {
  let lo = c * 12.92;
  let hi = 1.055 * pow(max(c, vec3<f32>(0.0)), vec3<f32>(1.0 / 2.4)) - 0.055;
  return select(hi, lo, c <= vec3<f32>(0.0031308));
}

@fragment
fn fs_composite(in: VsOut) -> @location(0) vec4<f32> {
  let uv = in.uv;
  let time_s = post_u.u0.x;
  let bloom_str = post_u.u2.x;
  let ca_str = post_u.u2.z;
  let exposure = post_u.u2.w;
  let grain_str = post_u.u3.x;
  let crt_mask = post_u.u3.y;
  let agx_on = post_u.u3.z > 0.5;
  let raw_look = post_u.u3.w;
  let flags = i32(floor((max(raw_look, 0.0) + 0.5) * 0.1));
  let agx_look = select(raw_look, raw_look - f32(flags) * 10.0, raw_look >= 9.5);
  let recv_mask_on = (flags & 4) != 0;

  // Radial spectral chromatic aberration.
  let ctr = uv - vec2<f32>(0.5);
  let r2 = dot(ctr, ctr);
  let ca_off = ctr * (ca_str * (0.35 + 2.2 * r2));
  let scene_r = safe_hdr(textureSample(src_tex, u_sampler, uv + ca_off).rgb).r;
  let scene_g_sample = textureSample(src_tex, u_sampler, uv);
  let scene_g = safe_hdr(scene_g_sample.rgb).g;
  let scene_b = safe_hdr(textureSample(src_tex, u_sampler, uv - ca_off).rgb).b;
  let scene_col = vec3<f32>(scene_r, scene_g, scene_b);

  let bloom_col = safe_hdr(textureSample(bloom_tex, u_sampler, uv).rgb);
  var recv_m = 1.0;
  if (recv_mask_on) {
    if ((flags & 1) != 0 && (flags & 2) == 0) {
      recv_m = clamp(scene_g_sample.a, 0.0, 1.0);
    } else {
      recv_m = clamp(textureSampleLevel(bloom_mask_tex, u_sampler, uv, 0.0).r, 0.0, 1.0);
    }
  }
  let hdr = (scene_col + bloom_col * (bloom_str * recv_m)) * exposure;

  var mapped = select(clamp(hdr, vec3<f32>(0.0), vec3<f32>(1.0)), apply_agx_look(agx_tonemap(hdr), agx_look), agx_on);
  let out_luma = luma_rec709(mapped);

  // Subtle phosphor dot/grille mask attenuated in highlights so white cores stay silky.
  if (crt_mask > 0.001) {
    let p = in.pos.xy;
    let mx = sin(p.x * 2.0943951) * 0.5 + 0.5;
    let my = sin(p.y * 1.5707963) * 0.5 + 0.5;
    let mask_mod = 1.0 - crt_mask * (0.65 * (1.0 - mx) + 0.35 * (1.0 - my)) * (1.0 - smoothstep(0.42, 0.90, out_luma));
    mapped = mapped * mask_mod;
  }

  // Animated Interleaved Gradient Noise film grain, attenuated in pure obsidian blacks so dark voids stay glass-pure.
  if (grain_str > 0.0005) {
    let frame_off = fract(time_s * 17.31) * 47.0;
    let grain_mask = smoothstep(0.015, 0.14, out_luma);
    let g = (ign(in.pos.xy + vec2<f32>(frame_off, frame_off * 0.7)) - 0.5) * grain_str * grain_mask;
    mapped = clamp(mapped + vec3<f32>(g), vec3<f32>(0.0), vec3<f32>(1.0));
  }

  // Triangular-PDF dither (+/- 0.5 / 255) suppresses 8-bit dark-gradient banding cleanly.
  let d0 = ign(in.pos.xy);
  let d1 = ign(in.pos.xy + vec2<f32>(17.13, 31.47));
  let tri = (d0 - d1) * (0.5 / 255.0);
  let alpha = 1.0 - clamp(pass_p.extra.y, 0.0, 1.0);
  let srgb = clamp(linear_to_srgb(mapped) + vec3<f32>(tri), vec3<f32>(0.0), vec3<f32>(1.0));
  return vec4<f32>(srgb * alpha, alpha);
}
