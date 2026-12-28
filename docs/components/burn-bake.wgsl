// SPDX-License-Identifier: MIT
// Generated from bm_burn (crust.blood); edit it there.
@group(0) @binding(0) var crust_out: texture_storage_3d<rgba8unorm, write>;
@group(0) @binding(1) var crust_in: texture_3d<f32>;
fn bn_hash(p: vec3i) -> vec3f { var v = vec3u(bitcast<u32>(p.x), bitcast<u32>(p.y), bitcast<u32>(p.z)) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v = v ^ (v >> vec3u(16u)); v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3f(v >> vec3u(8u)) / 16777216.0; }
fn bn_wrap(p: vec3i, n: i32) -> vec3i { return ((p % vec3i(n)) + vec3i(n)) % vec3i(n); }
fn bn_smooth(p: vec3f, n: i32, seed: i32) -> f32 {
  let b = vec3i(floor(p)); let f = fract(p); let w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); var c: array<f32, 8>;
  for (var i = 0; i < 8; i++) { let o = vec3i(i & 1, (i >> 1u) & 1, (i >> 2u) & 1); c[i] = dot(bn_hash(bn_wrap(b + o, n) + vec3i(seed)) * 2.0 - 1.0, f - vec3f(o)); }
  return 1.35 * mix(mix(mix(c[0], c[1], w.x), mix(c[2], c[3], w.x), w.y), mix(mix(c[4], c[5], w.x), mix(c[6], c[7], w.x), w.y), w.z); }
struct Cell { edge: f32, own: f32 };
fn bn_cell(p: vec3f, n: i32, seed: i32) -> Cell {
  let b = vec3i(floor(p)); let f = fract(p); var near = 9.0; var at = vec3f(0.0); var home = vec3i(0);
  for (var i = 0; i < 27; i++) { let o = vec3i(i % 3, (i / 3) % 3, i / 9) - 1; let r = vec3f(o) + bn_hash(bn_wrap(b + o, n) + vec3i(seed)) - f; let d = dot(r, r); if (d < near) { near = d; at = r; home = b + o; } }
  var edge = 9.0;
  for (var i = 0; i < 125; i++) { let o = vec3i(i % 5, (i / 5) % 5, i / 25) - 2; let r = vec3f(o) + bn_hash(bn_wrap(b + o, n) + vec3i(seed)) - f; let v = r - at; if (dot(v, v) > 0.0001) { edge = min(edge, dot(0.5 * (at + r), normalize(v))); } }
  return Cell(edge, bn_hash(bn_wrap(home, n) + vec3i(seed + 7)).x); }
@compute @workgroup_size(4, 4, 4) fn crust_bake(@builtin(global_invocation_id) id: vec3u) {
  let u = (vec3f(id) + 0.5) / vec3f(textureDimensions(crust_out));
  let a = bn_smooth(u * 4.0, 4, 11); let b = bn_smooth(u * 8.0, 8, 23); let c = bn_smooth(u * 16.0, 16, 37); let d = bn_smooth(u * 32.0, 32, 41);
  let grain = 0.5 + 0.5 * (a * 0.60 + b * 0.36 + c * 0.22 + d * 0.13);
  let warp = vec3f(bn_smooth(u * 6.0, 6, 51), bn_smooth(u * 6.0, 6, 61), bn_smooth(u * 6.0, 6, 71)) * 0.055 + vec3f(bn_smooth(u * 20.0, 20, 81), bn_smooth(u * 20.0, 20, 91), bn_smooth(u * 20.0, 20, 101)) * 0.014;
  let big = bn_cell((u + warp) * 4.0, 4, 3); let small = bn_cell((u + warp * 0.8) * 11.0, 11, 5);
  // A plate breaks again only if it is one of the brittle ones, and its small cracks fade before they cross it.
  let die = 0.5 + 0.5 * bn_smooth(u * 5.0 + 0.3, 5, 131) + 0.25 * bn_smooth(u * 10.0, 10, 141);
  let first = big.edge * 2.0 + 0.55 * smoothstep(0.52, 0.30, die);
  let second = small.edge * 1.3 + 0.10 + 0.9 * smoothstep(0.35, 0.65, big.own) + 0.5 * smoothstep(0.45, 0.62, die);
  textureStore(crust_out, id, vec4f(clamp(grain, 0.0, 1.0), clamp(min(first, second), 0.0, 1.0), clamp(first, 0.0, 1.0), clamp(0.5 + 0.55 * (bn_smooth(u * 3.0, 3, 151) + 0.35 * bn_smooth(u * 7.0, 7, 161)), 0.0, 1.0)));
}
@compute @workgroup_size(4, 4, 4) fn crust_mip(@builtin(global_invocation_id) id: vec3u) { var s = vec4f(0.0); for (var i = 0u; i < 8u; i++) { s += textureLoad(crust_in, id * 2u + vec3u(i & 1u, (i >> 1u) & 1u, i >> 2u), 0); } textureStore(crust_out, id, s * 0.125); }