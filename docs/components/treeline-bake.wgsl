// SPDX-License-Identifier: MIT
// Generated from bm_treeline (treeline.blood); edit it there.
@group(0) @binding(0) var trees_out: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(1) var trees_in: texture_2d<f32>;
fn tl_hash(n: vec4<u32>) -> vec4f { var h = n * 1597334673u; h = (h ^ (h >> vec4<u32>(15u))) * 2246822519u; h = h ^ (h >> vec4<u32>(13u)); return vec4f(h & vec4<u32>(0xffffffu)) / 16777215.0; }
fn tl_lots(a: i32, b: i32) -> vec4f { let k = (u32(a + 4096) * 73856093u) ^ (u32(b + 4096) * 19349663u); return tl_hash(vec4<u32>(k, k + 1u, k + 2u, k + 3u)); }
// One row: `n` trees across a picture that is `wide` heights across.
fn tl_row(u: vec2f, n: i32, wide: f32, row: i32) -> f32 {
  var cover = 0.0; let up = 1.0 - u.y; let x = u.x * f32(n); let c = i32(floor(x));
  for (var i = -3; i <= 3; i++) {
    let id = ((c + i) % n + n) % n; let r = tl_lots(id, row); let s = tl_lots(id, row + 40);
    let tall = 0.95 * (0.42 + 0.58 * r.x * (0.55 + 0.45 * tl_lots(id / 5, row + 90).x)); let v = (tall - up) / tall; if (v < 0.0) { continue; }
    let lean = (s.x - 0.5) * 0.05 * (1.0 - v); let dx = (x - f32(c + i) - 0.15 - 0.7 * r.y) / f32(n) * wide - lean * tall; let side = select(0, 1, dx > 0.0);
    // The trunk, then boughs that hang: each starts high at the trunk and drops outward.
    cover = max(cover, smoothstep(0.0035, 0.0015, abs(dx) - 0.0035 - 0.006 * v)); let half_ = tall * (0.012 + 0.185 * pow(v, 0.85)) * (0.75 + 0.5 * s.y); let out = abs(dx) / half_; if (out > 1.3) { continue; }
    let whorls = 13.0 + 7.0 * r.z; let w = v * whorls - 0.75 * out * out + 0.25 * f32(side);
    for (var j = 0; j <= 1; j++) {
      let k = floor(w) - f32(j); if (k < 0.0) { continue; } let q = tl_lots(id * 64 + i32(k), row + 7 + side); let reach = (0.50 + 0.62 * q.x) * (1.0 - 0.45 * step(0.86, q.y)); let hang = w - k;
      let thick = (0.62 + 0.75 * q.z) * (1.0 - smoothstep(reach * 0.55, reach, out)); let fringe = 0.22 * tl_lots(i32(floor(dx * 900.0)), id + row * 17).x;
      cover = max(cover, smoothstep(0.10, -0.06, hang - thick - fringe * step(0.05, thick)) * smoothstep(reach, reach * 0.86, out)); }
  }
  // Brush along the ground.
  let b = u.x * 160.0; let e = floor(b); let f = b - e; let g = mix(tl_lots(i32(e), row + 60).x, tl_lots((i32(e) + 1) % 160, row + 60).x, f * f * (3.0 - 2.0 * f));
  return max(cover, smoothstep(0.01, -0.01, up - 0.05 - 0.09 * g)); }
@compute @workgroup_size(8, 8) fn treeline_bake(@builtin(global_invocation_id) id: vec3<u32>) {
  let size = vec2f(textureDimensions(trees_out)); var sum = vec4f(0.0);
  for (var k = 0u; k < 9u; k++) { let u = (vec2f(id.xy) + (vec2f(f32(k % 3u), f32(k / 3u)) + 0.5) / 3.0) / size; let w = size.x / size.y; sum += vec4f(tl_row(u, 30, w, 1), tl_row(u, 36, w, 2), tl_row(u, 26, w, 3), tl_row(u, 44, w, 4)); }
  textureStore(trees_out, id.xy, sum / 9.0); }
@compute @workgroup_size(8, 8) fn treeline_mip(@builtin(global_invocation_id) id: vec3<u32>) {
  var sum = vec4f(0.0); for (var i = 0u; i < 4u; i++) { sum += textureLoad(trees_in, id.xy * 2u + vec2<u32>(i & 1u, i >> 1u), 0); } textureStore(trees_out, id.xy, sum * 0.25); }