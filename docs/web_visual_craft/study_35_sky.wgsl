// SPDX-License-Identifier: MIT
// Study 35: high cloud, drawn once in two lights: grey noon, and the clear hour when the piece broke off.
// Three thin sheets: a far one of threads, one with the masses, and a near veil. Kilometres.

@group(0) @binding(0) var out_now: texture_storage_2d<rgba16float, write>;
@group(0) @binding(1) var out_then: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var<uniform> band: vec4<u32>; // x is the first row of this part
const SHELL = vec4<f32>(-24.4, 6.0, 24.4, 79.7);
const SEED = vec2<f32>(21.0, 40.0);

fn h22(p: vec2<f32>) -> vec2<f32> {
  var q = vec2<u32>(vec2<i32>(floor(p)) + 32768) * vec2<u32>(1597334673u, 3812015801u);
  let n = (q.x ^ q.y) * vec2<u32>(1597334673u, 3812015801u);
  return vec2<f32>(n ^ (n >> vec2<u32>(15u))) / 4294967295.0;
}
fn g2(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = p - i;
  let s = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = dot(h22(i) * 2.0 - 1.0, f);
  let b = dot(h22(i + vec2<f32>(1.0, 0.0)) * 2.0 - 1.0, f - vec2<f32>(1.0, 0.0));
  let c = dot(h22(i + vec2<f32>(0.0, 1.0)) * 2.0 - 1.0, f - vec2<f32>(0.0, 1.0));
  let d = dot(h22(i + 1.0) * 2.0 - 1.0, f - 1.0);
  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}
const R = mat2x2<f32>(0.8, 0.6, -0.6, 0.8);
fn f2(p_: vec2<f32>, n: i32, keep: f32) -> f32 {
  var p = p_;
  var a = 1.0;
  var o = 0.0;
  for (var i = 0; i < n; i++) {
    o += a * g2(p);
    p = R * p * 2.07 + 13.7;
    a *= keep;
  }
  return o;
}
// Depth of cloud over a point of the main sheet: torn masses, feathered by a flow that is stronger at their rims.
fn mass(p: vec2<f32>, n: i32) -> f32 {
  let q = p + SEED;
  let big = f2(q * 0.19, 3, 0.50);
  let w = vec2<f32>(f2(q * 0.42 + 5.0, 4, 0.52), f2(q * 0.42 + 31.0, 4, 0.52));
  let r = q + w * 0.55;
  let comb = R * r;
  let curd = f2(r * 0.95, n, 0.56);
  let hair = f2(vec2<f32>(comb.x * 0.62, comb.y * 2.5) + w * 1.3, n, 0.60);
  let d = big * 1.75 + curd * 0.72 + hair * 0.30 - 0.20;
  let s = max(d, 0.0);
  return s * s * 7.0 * (1.0 + 0.9 * curd) + 0.10 * max(d + 0.28, 0.0);
}
fn threads(p: vec2<f32>) -> f32 {
  let q = p + SEED.yx;
  let w = vec2<f32>(f2(q * 0.11, 3, 0.5), f2(q * 0.11 + 9.0, 3, 0.5));
  let r = R * (q + w * 1.5);
  let on = max(f2(q * 0.10 + 40.0, 3, 0.5) * 1.6 + 0.12, 0.0);
  return on * max(f2(vec2<f32>(r.x * 0.16, r.y * 1.1), 8, 0.62) + 0.30, 0.0) * 1.5;
}
fn veil(p: vec2<f32>) -> f32 {
  let q = p * 1.0 - SEED;
  let w = vec2<f32>(f2(q * 0.5, 4, 0.55), f2(q * 0.5 + 9.0, 4, 0.55));
  let d = f2(q * 0.27 + w * 0.5, 9, 0.56) * 1.25 - 0.06;
  let s = max(d, 0.0);
  return s * s * 2.6;
}
fn hg(c: f32, g: f32) -> f32 { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); }
fn air(d: vec3<f32>, s: vec4<f32>) -> vec3<f32> {
  let y = max(d.y, 0.0);
  let c = dot(d, normalize(s.xyz));
  let zen = mix(vec3<f32>(0.165, 0.225, 0.285), vec3<f32>(0.026, 0.135, 0.37), s.w);
  let low = mix(vec3<f32>(0.60, 0.63, 0.64), vec3<f32>(0.46, 0.60, 0.70), s.w);
  return mix(zen, low, exp(-y * 3.9)) * (1.0 + 0.10 * pow(max(c, 0.0), 2.0));
}
// Both hours in one go, so that every cloud is the same cloud.
@compute @workgroup_size(8, 8)
fn cs_sky(@builtin(global_invocation_id) local: vec3<u32>) {
  let id = vec2<u32>(local.x, local.y + band.x);
  let uv = (vec2<f32>(id) + 0.5) / vec2<f32>(textureDimensions(out_now));
  let sh = vec2<f32>(mix(SHELL.x, SHELL.z, uv.x), mix(SHELL.w, SHELL.y, uv.y));
  let d = normalize(vec3<f32>(sh, -71.0) - vec3<f32>(0.0, 7.0, 0.0));
  let L = array<vec4<f32>, 2>(vec4<f32>(-0.86, 0.40, -0.18, 0.0), vec4<f32>(0.86, 0.20, -0.28, 1.0));
  var c = array<vec3<f32>, 2>(air(d, L[0]), air(d, L[1]));
  if (d.y > 0.004) {
    let f = d.xz / d.y;
    let slant = min(0.6 / d.y + 0.2, 3.0);
    let up = d.y;
    let see = smoothstep(0.010, 0.14, up);
    let t2 = threads(f * 8.2) * see;
    let t1 = mass(f * 5.2, 9) * see;
    let t0 = veil(f * 3.9) * see;
    for (var k = 0; k < 2; k++) {
      let l = normalize(L[k].xyz);
      let co = dot(d, l);
      let sunny = mix(vec3<f32>(1.0, 0.965, 0.90), vec3<f32>(1.12, 1.0, 0.82), L[k].w);
      let above = mix(vec3<f32>(0.33, 0.375, 0.42), vec3<f32>(0.25, 0.36, 0.52), L[k].w);
      let ph = 0.75 + 0.16 * hg(co, 0.45);
      // What stands between the mass and the sun, sampled a little way along the sheet.
      var o = 0.0;
      let way = normalize(l.xz) * 0.11;
      for (var i = 1; i <= 6; i++) {
        o += mass(f * 5.2 + way * f32(i) * (0.6 + 0.4 * f32(i)), 6) * (0.42 - 0.05 * f32(i));
      }
      let a2 = 1.0 - exp(-t2 * slant);
      c[k] = mix(c[k], sunny * 0.70 * ph + above * 0.25, a2 * 0.60);
      let a1 = 1.0 - exp(-t1 * slant * 2.1);
      let deep = 0.42 + 0.58 * exp(-t1 * 0.42);
      let lit = 0.18 + 0.82 * exp(-o * 0.55);
      let body = sunny * 0.95 * ph * deep * lit + above * (0.34 + 0.22 * exp(-t1 * 0.6));
      c[k] = mix(c[k], mix(air(d, L[k]), body, exp(-0.055 / max(up, 0.02))), a1);
      let a0 = 1.0 - exp(-t0 * slant);
      c[k] = mix(c[k], sunny * 0.62 * ph * (0.55 + 0.45 * exp(-o * 0.4)) + above * 0.30, a0 * 0.62);
    }
  }
  textureStore(out_now, id, vec4<f32>(c[0], 1.0));
  textureStore(out_then, id, vec4<f32>(c[1], 1.0));
}
