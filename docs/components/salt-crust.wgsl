// SPDX-License-Identifier: MIT
// Salt crust: plates with many sides and the ridges between them.
// Generated from bm_terrain_erosion (salt_crust.blood); edit it there.
//
// Every name starts with bm_sc_. Nothing here declares a binding.

fn bm_sc_hash(p: vec2<f32>) -> f32 {
  let q = vec2<u32>(vec2<i32>(floor(p * 1.0001)) + 32768) * vec2<u32>(1597334673u, 3812015801u);
  let n = (q.x ^ q.y) * 1597334673u;
  return f32(n ^ (n >> 15u)) / 4294967295.0;
}

fn bm_sc_seed(cell: vec2<f32>) -> vec2<f32> {
  return cell + 0.12 + 0.76 * vec2<f32>(bm_sc_hash(cell), bm_sc_hash(cell + vec2<f32>(71.0, 13.0)));
}

// Distance from a point to the nearest border between plates. A plate is one unit wide on average.
fn bm_sc_border(p: vec2<f32>) -> f32 {
  let c = floor(p);
  var a = vec2<f32>(9.0);
  for (var j = -1; j <= 1; j++) {
    for (var i = -1; i <= 1; i++) {
      let e = bm_sc_seed(c + vec2<f32>(f32(i), f32(j))) - p;
      if (dot(e, e) < dot(a, a)) { a = e; }
    }
  }
  var b = 9.0;
  for (var j = -2; j <= 2; j++) {
    for (var i = -2; i <= 2; i++) {
      let e = bm_sc_seed(c + vec2<f32>(f32(i), f32(j))) - p;
      if (dot(e - a, e - a) > 1.0e-5) { b = min(b, dot(0.5 * (a + e), normalize(e - a))); }
    }
  }
  return b;
}

// Height of the crust at a distance from a border: the ridge, and the slow rise toward it.
// lift is how far this stretch was pushed up, about 0 to 1.5, and crack the share of the
// fine crack that can still be seen from here.
fn bm_sc_height(border: f32, lift: f32, crack: f32) -> f32 {
  return 0.16 * lift * exp(-border * border / 0.0030) - 0.07 * crack * smoothstep(0.0, 1.0, 1.0 - border / 0.012) + 0.075 * exp(-border * 9.0);
}