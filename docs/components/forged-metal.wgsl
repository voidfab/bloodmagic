// SPDX-License-Identifier: MIT
// Forged metal: hammer blows, scale, worn edges and soot for any solid.
// Generated from bm_materials (forged.blood); edit it there.
//
// Every name starts with bm_fm_. Nothing here declares a binding.
//
// A shader finds a point on its own surface, fills in bm_fm_Spot, and lights what bm_fm_skin gives
// back with its own lamps. The inputs may change from point to point.

struct bm_fm_Metal {
  blow: f32,   // width of a broad hammer blow, in the units of the shape
  depth: f32,  // how far a blow tips the surface; 0 is smooth, 1 is usual
  even: f32,   // 0: uneven blows with sharp ridges between them; 1: shallow ones with soft ridges
  wear: f32,   // how much handling has rubbed bare what stands out, 0 to 1
  scale: f32,  // how much dark scale lies on it, 0 to 1
  soot: f32,   // how much soot has settled in the hollows, 0 to 1
};
struct bm_fm_Spot {
  p: vec3<f32>,  // the point, in a frame that moves with the shape
  n: vec3<f32>,  // the way out of the smooth shape there
  bend: f32,     // how much it bends out: a third of the Laplacian of its distance; below 0 in a crease
  open: f32,     // how much of the sky it sees, 0 to 1
  smoke: f32,    // more soot at this place, 0 to 1
  rub: f32,      // more wear at this place, 0 to 1; bm_fm_rub gives it for a rim
};
struct bm_fm_Skin {
  n: vec3<f32>,     // the way out, with the blows
  tint: vec3<f32>,  // what it reflects straight on
  matte: vec3<f32>, // what it scatters
  rough: f32,
  bare: f32,        // 1 where the scale is gone
  shade: f32,       // what is left of all light after soot and hollows
};

fn bm_fm_hash(n: vec4<u32>) -> vec4<f32> {
  var h = n * 1597334673u;
  h = (h ^ (h >> vec4<u32>(15u))) * 2246822519u;
  h = h ^ (h >> vec4<u32>(13u));
  return vec4<f32>(h & vec4<u32>(0xffffffu)) / 16777215.0;
}

// Smooth noise from 0 to 1 on a whole-number lattice.
fn bm_fm_noise(p: vec3<f32>) -> f32 {
  let b = floor(p);
  let f = p - b;
  let w = f * f * (3.0 - 2.0 * f);
  let k = vec3<u32>(vec3<i32>(b)) * vec3<u32>(73856093u, 19349663u, 83492791u);
  let j = k + vec3<u32>(73856093u, 19349663u, 83492791u);
  let yz = vec4<u32>(k.y ^ k.z, j.y ^ k.z, k.y ^ j.z, j.y ^ j.z);
  let v = mix(bm_fm_hash(vec4<u32>(k.x) ^ yz), bm_fm_hash(vec4<u32>(j.x) ^ yz), w.x);
  let c = mix(v.xz, v.yw, w.y);
  return mix(c.x, c.y, w.z);
}

// Hammer blows, one to a cell: the way from the middle of the nearest one, and in w how far the
// point is from the ridge between two.
fn bm_fm_blows(q: vec3<f32>) -> vec4<f32> {
  let b = floor(q - 0.5);
  var one = 9.0;
  var two = 9.0;
  var way = vec3<f32>(0.0);
  for (var i = 0u; i < 8u; i++) {
    let c = b + vec3<f32>(f32(i & 1u), f32((i >> 1u) & 1u), f32(i >> 2u));
    let k = vec3<u32>(vec3<i32>(c)) * vec3<u32>(73856093u, 19349663u, 83492791u);
    let h = bm_fm_hash(vec4<u32>(k.x ^ k.y ^ k.z) ^ vec4<u32>(0u, 0x9e3779b9u, 0x7f4a7c15u, 0x5bd1e995u));
    let d = q - c - 0.5 - (h.xyz - 0.5) * 0.75;
    let g = dot(d, d) * (0.55 + 0.90 * h.w);
    if (g < one) { two = one; one = g; way = d; } else if (g < two) { two = g; }
  }
  return vec4<f32>(way, sqrt(two) - sqrt(one));
}

// Wear along the outer line of a rim: a thin, uneven line that fades into the scale through fine
// scratches. tilt is how far the surface has turned away from the line, along runs with the rim,
// across lies at right angles to it, and ring tells one rim from the next.
fn bm_fm_rub(tilt: f32, along: f32, across: vec2<f32>, ring: f32) -> f32 {
  let off = abs(tilt - 0.16 * (bm_fm_noise(vec3<f32>(along * 7.0, across.x * 9.0, 2.0)) - 0.5));
  let worn = smoothstep(0.25, 0.75, bm_fm_noise(vec3<f32>(along * 4.0 + 5.0, ring * 3.0, 9.0)));
  let lines = bm_fm_noise(vec3<f32>(along * 16.0, across * 420.0));
  let k = clamp((0.20 + 0.16 * worn - off - (lines - 0.35) * 0.30) / (0.18 + 0.16 * worn), 0.0, 1.0);
  return (0.35 + 0.65 * worn) * k * k * (3.0 - 2.0 * k);
}

// The metal at a point.
fn bm_fm_skin(m: bm_fm_Metal, s: bm_fm_Spot) -> bm_fm_Skin {
  let unit = 0.088 / max(m.blow, 1e-5);
  let p = s.p * unit;
  let bend = s.bend / unit;
  // Two sizes of blow, uneven in strength: broad ones that drew the shape and small ones that finished it.
  let warp = (vec3<f32>(bm_fm_noise(p * 9.0), bm_fm_noise(p.yzx * 9.0 + 7.0), bm_fm_noise(p.zxy * 9.0 + 3.0)) - 0.5) * 0.030;
  let big = bm_fm_blows((p + warp) / 0.088);
  let small = bm_fm_blows((p + warp * 0.6) / 0.040 + 5.0);
  let force = smoothstep(0.15, 0.85, bm_fm_noise(p * 6.0 + 2.0));
  var t = big.xyz * mix(0.40 + 0.85 * force, 0.46 + 0.24 * force, m.even) * smoothstep(-0.02, mix(0.24, 0.46, m.even), big.w)
    + small.xyz * (0.34 - 0.18 * force) * (1.0 - 0.75 * m.even) * smoothstep(-0.02, 0.30, small.w);
  // A blow is wider than a thin rod is thick, so it marks a rod less.
  let rod = clamp(bend / 16.0, 0.0, 1.0);
  t *= m.depth * (1.0 - mix(0.45, 0.15, m.even) * rod);
  // Scale lies in flakes with a lip, and in the hollows of the blows.
  let f = bm_fm_noise(p * 26.0) * 0.6 + bm_fm_noise(p * 61.0 + 3.0) * 0.4;
  let hollow = smoothstep(0.62, 0.12, length(big.xyz)) * (0.4 + 0.6 * force);
  let flake = clamp((smoothstep(0.44, 0.52, f) + hollow) * 0.7 * m.scale, 0.0, 1.0);
  let lip = smoothstep(0.05, 0.0, abs(f - 0.48)) * m.scale;
  let grit = vec3<f32>(bm_fm_noise(p * 150.0), bm_fm_noise(p.yzx * 150.0 + 9.0), bm_fm_noise(p.zxy * 150.0 + 4.0)) - 0.5;
  t += grit * mix(0.07, 0.20, flake);
  var o: bm_fm_Skin;
  o.n = normalize(s.n - (t - s.n * dot(t, s.n)));
  let soot = clamp((smoothstep(4.0, -26.0, bend) + (1.0 - s.open) * 0.9 + (bm_fm_noise(p * 14.0 + 11.0) - 0.62) * 0.7) * m.soot
    + s.smoke * (0.10 + 0.55 * bm_fm_noise(p * vec3<f32>(8.0, 4.0, 8.0) + 31.0)), 0.0, 1.0);
  // Handling takes the scale off what stands out: ridges, points, and the seams between blows.
  let proud = smoothstep(24.0, 84.0, bend + (f - 0.5) * 12.0);
  let seam = smoothstep(0.07, 0.0, big.w) * 0.10 * (0.4 + force);
  o.bare = clamp((proud + seam) * m.wear * (1.0 - 0.5 * hollow) + s.rub * 0.85, 0.0, 1.0) * (1.0 - 0.92 * soot);
  o.rough = mix(mix(0.32, 0.52, flake), 0.30, o.bare) + 0.16 * rod;
  let old = mix(vec3<f32>(0.27, 0.29, 0.33), vec3<f32>(0.29, 0.265, 0.25), smoothstep(0.45, 0.75, bm_fm_noise(p * 7.0 + 21.0)));
  o.tint = mix(old, vec3<f32>(0.52, 0.54, 0.57), o.bare) * mix(1.0, 0.62, flake * (1.0 - o.bare));
  o.matte = mix(vec3<f32>(0.60, 0.62, 0.70), vec3<f32>(0.8), o.bare) * (1.0 - 0.2 * lip * (1.0 - o.bare));
  o.shade = mix(0.10, 1.0, s.open) * (1.0 - 0.80 * soot);
  return o;
}