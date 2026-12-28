// SPDX-License-Identifier: MIT
// Broken sheets: noise with straight breaks, the depth of each sheet and its torn edge.
// Generated from bm_fracture (sheets.blood); edit it there.
//
// Every name starts with bm_bs_. Nothing here declares a binding.

// A value from 0 to 1 for a whole cell. The small factor keeps a cell the same when rounding
// leaves its number just short of whole.
fn bm_bs_hash(p: vec2<f32>) -> f32 {
  let q = vec2<u32>(vec2<i32>(floor(p * 1.0001)) + 32768) * vec2<u32>(1597334673u, 3812015801u);
  let n = (q.x ^ q.y) * 1597334673u;
  return f32(n ^ (n >> 15u)) / 4294967295.0;
}

// Noise from 0 to 1 that is flat between the corners of a mesh of triangles, so that every line
// of equal height is made of straight breaks.
fn bm_bs_tri(p: vec2<f32>) -> f32 {
  let q = p + (p.x + p.y) * 0.3660254;
  let i = floor(q);
  let f = q - i;
  let one = select(vec2<f32>(0.0, 1.0), vec2<f32>(1.0, 0.0), f.x > f.y);
  let hi = max(f.x, f.y);
  let lo = min(f.x, f.y);
  return bm_bs_hash(i) * (1.0 - hi) + bm_bs_hash(i + one) * (hi - lo) + bm_bs_hash(i + 1.0) * lo;
}

// Depth of the front of sheet k, out of count sheets in a block of the given thickness.
fn bm_bs_depth(k: i32, count: i32, thick: f32) -> f32 {
  let f = f32(k);
  return thick * (f + 0.55 * (bm_bs_hash(vec2<f32>(f, 77.0)) - 0.5) * step(0.5, f)) / f32(count);
}

// The torn edge of sheet k, from the distance d to the outline it follows: below zero inside
// the piece. Lengths are in the same unit as p; breaks are 0.2 to 3 units long. The front
// sheet is a skin and flakes back a little further.
fn bm_bs_edge(p: vec2<f32>, d: f32, k: i32, count: i32) -> f32 {
  let f = f32(k);
  let all = (bm_bs_tri(p * 0.30 + 3.0) - 0.5) * 1.7 + (bm_bs_tri(p * 0.85 + 9.0) - 0.5) * 0.75 + (bm_bs_tri(p * 2.3) - 0.5) * 0.26;
  let own = (bm_bs_tri(p * 0.62 + f * 13.13) - 0.5) * 0.85 + (bm_bs_tri(p * 1.9 + f * 7.7) - 0.5) * 0.42 + (bm_bs_tri(p * 6.1 + f * 3.1) - 0.5) * 0.13;
  return d + all + own * (0.35 + 0.65 * smoothstep(0.0, 5.0, f)) - 0.27 * f / f32(count) + select(0.0, 0.16, k == 0);
}