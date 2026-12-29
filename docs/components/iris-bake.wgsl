// SPDX-License-Identifier: MIT
// Generated from bm_iris (iris.blood); edit it there.
fn iris_hash(n: vec4<u32>) -> vec4f { var h = n * 1597334673u; h = (h ^ (h >> vec4<u32>(15u))) * 2246822519u; h = h ^ (h >> vec4<u32>(13u)); return vec4f(h & vec4<u32>(0xffffffu)) / 16777215.0; }
fn iris_noise(p: vec3f) -> f32 {
  let b = floor(p); let f = p - b; let w = f * f * (3.0 - 2.0 * f); let k = vec3<u32>(vec3<i32>(b)) * vec3<u32>(73856093u, 19349663u, 83492791u); let j = k + vec3<u32>(73856093u, 19349663u, 83492791u);
  let yz = vec4<u32>(k.y ^ k.z, j.y ^ k.z, k.y ^ j.z, j.y ^ j.z); let v = mix(iris_hash(vec4<u32>(k.x) ^ yz), iris_hash(vec4<u32>(j.x) ^ yz), w.x); let c = mix(v.xz, v.yw, w.y); return mix(c.x, c.y, w.z); }
fn iris_random(i: f32, s: f32) -> vec4f { let k = vec2<u32>(vec2<i32>(vec2f(i, s))); return iris_hash(vec4<u32>(k.x * 4u, k.x * 4u + 1u, k.x * 4u + 2u, k.x * 4u + 3u) ^ vec4<u32>(k.y * 83492791u)); }
fn iris_round(a: f32, f: f32, z: f32) -> f32 { return iris_noise(vec3f(cos(a) * f + 40.0, sin(a) * f + 40.0, z)); }@group(0) @binding(0) var skin_out: texture_storage_2d<rgba16float, write>;
@group(0) @binding(1) var skin_in: texture_2d<f32>;
@group(0) @binding(2) var lead_out: texture_storage_2d<rgba16float, write>;
// Threads side by side round the pupil. `dive` is how often one sinks under the others. Height, and the thread's own shade.
fn iris_threads(a0: f32, s: f32, n: f32, seed: f32, wander: f32, wide: f32, dive: f32) -> vec2f {
  let a = (a0 % 6.2831853 + 6.2831853) % 6.2831853; let x = a / 6.2831853 * n; let c = floor(x); var top = 0.0; var shade = 0.4;
  for (var i = -2; i <= 2; i++) {
    let id = (c + f32(i) + n) % n; let r = iris_random(id, seed);
    let off = 0.5 + (r.x - 0.5) * 0.7 + wander * ((iris_noise(vec3f(id * 7.3 + seed, s * 3.5, 1.5)) - 0.5) * 2.0 + (iris_noise(vec3f(id * 5.1 + seed, s * 11.0, 4.5)) - 0.5) * 0.6);
    let w = wide * (0.45 + 0.9 * r.y) * (0.70 + 0.6 * iris_noise(vec3f(id * 3.1, s * 7.0, seed)));
    let d = (x - c - f32(i) - off) / w; let q = 1.0 - d * d; if (q <= 0.0) { continue; }
    let up = mix(1.0, smoothstep(0.30, 0.62, iris_noise(vec3f(id * 9.7, s * 4.0 + r.z * 9.0, seed + 5.0))), dive);
    let h = pow(q, 0.8) * (0.40 + 0.60 * r.z) * up; if (h > top) { top = h; shade = r.w; }
  }
  return vec2f(top, shade);
}
// The iris at an angle and a share of the way from the pupil to the white: height, shade, rust, opening.
fn iris_at(a0: f32, s: f32) -> vec4f {
  var a = a0 + (iris_round(a0, 3.0, s * 2.2) - 0.5) * 0.15; var open = 0.0;
  for (var k = 0; k < 2; k++) {
    let n = select(23.0, 10.0, k == 0); let x = a / 6.2831853 * n; let c = floor(x);
    for (var i = -1; i <= 1; i++) {
      let id = (c + f32(i) + n) % n; let r = iris_random(id, 90.0 + f32(k)); if (r.w < 0.30) { continue; }
      let q = vec2f((x - c - f32(i) - 0.3 - 0.4 * r.x) / n * 6.2831853, s - select(0.70 + 0.16 * r.y, 0.41 + 0.10 * r.y, k == 0));
      let size = vec2f(0.066, 0.15) * (0.45 + 0.85 * r.z) * select(0.50, 1.0, k == 0); let bent = vec2f(q.x + 0.35 * q.y * (r.x - 0.5), q.y);
      if (length(bent / size) > 2.6) { continue; }
      // What lay in a lens-shaped opening is pushed to its sides.
      let gap = size.x * max(1.0 - (q.y * q.y) / (size.y * size.y), 0.0) * exp(-abs(bent.x) / (size.x * 1.7));
      a -= sign(bent.x) * gap * 0.75; open = max(open, smoothstep(1.10, 0.45, abs(bent.x) / size.x + (q.y * q.y) / (size.y * size.y)));
    }
  }
  let edge = 0.27 + 0.11 * (iris_round(a0, 5.0, 9.0) - 0.5) + 0.040 * (iris_round(a0, 17.0, 12.0) - 0.5); let outer = smoothstep(edge - 0.02, edge + 0.07, s);
  // From below: hair, two sheets that lean across each other, and cords that dive in and out of them.
  let hair = iris_threads(a, s, 610.0, 31.0, 1.1, 0.75, 0.3); let left = iris_threads(a - 0.22 * (s - edge), s, 290.0, 17.0, 1.2, 0.60, 0.75); let right = iris_threads(a + 0.24 * (s - edge), s, 330.0, 53.0, 1.2, 0.58, 0.75); let cord = iris_threads(a, s, 205.0, 3.0, 1.5, 0.52, 0.55);
  // Fuzz between them, drawn out along the threads.
  let f1 = iris_noise(vec3f(a * 210.0, s * 16.0, 2.0)); let f2 = iris_noise(vec3f(a * 420.0, s * 44.0, 7.0)); let f3 = iris_noise(vec3f(a * 700.0, s * 150.0, 9.0)); let fuzz = 0.45 * f1 + 0.33 * f2 + 0.22 * f3;
  let mist = 0.55 * iris_round(a0, 4.0, s * 5.0 + 60.0) + 0.45 * iris_noise(vec3f(a * 14.0, s * 9.0, 3.0));
  let part = 1.0 - open; var h = hair.x * 0.30; var shade = hair.y * 0.30 + 0.05;
  let b = left.x * 0.62 * mix(0.45, 1.0, outer) * mix(0.35, 1.0, part); if (b > h) { h = b; shade = 0.16 + left.y * 0.42; }
  let c = right.x * 0.70 * mix(0.5, 1.0, outer) * mix(0.25, 1.0, part); if (c > h) { h = c; shade = 0.20 + right.y * 0.46; }
  let d = cord.x * mix(0.35, 1.0, outer) * part * (1.0 - 0.35 * smoothstep(0.75, 1.0, s)); if (d > h) { h = d; shade = 0.30 + cord.y * 0.55; }
  let collar = exp(-pow((s - edge) / 0.030, 2.0)); let fold = sin((s + 0.05 * (iris_round(a0, 4.0, 3.0) - 0.5)) * 44.0) * smoothstep(0.55, 0.78, s) * smoothstep(1.0, 0.9, s);
  let ruff = iris_noise(vec3f(cos(a0) * 24.0 + 40.0, sin(a0) * 24.0 + 40.0, 2.0)); let bead = smoothstep(0.050, 0.012, s) * smoothstep(-0.002, 0.010, s) * (0.5 + 0.8 * ruff);
  let high = h * 0.034 + (fuzz - 0.5) * 0.0085 + collar * (0.010 + 0.016 * h) + fold * 0.0028 - open * 0.036 + 0.026 * (mist - 0.5) + bead * 0.020;
  shade = shade * (0.45 + 0.75 * h) * (0.62 + 0.76 * fuzz) + 0.30 * (mist - 0.42) * (1.0 - 0.6 * open);
  let rust = exp(-pow((s - edge + 0.05) / 0.095, 2.0)) * (0.25 + 1.1 * iris_round(a0, 7.0, 20.0)) + 0.35 * smoothstep(0.62, 0.80, iris_round(a0, 6.0, s * 6.0 + 80.0)) * outer; return vec4f(high, shade, rust, open);
}
@compute @workgroup_size(8, 8) fn iris_bake(@builtin(global_invocation_id) id: vec3<u32>) {
  let size = vec2f(textureDimensions(skin_out)); var sum = vec4f(0.0);
  for (var k = 0; k < 4; k++) { let o = vec2f(f32(k & 1), f32(k >> 1)) * 0.5 + 0.25; let q = (vec2f(id.xy) + o) / size; sum += iris_at(q.x * 6.2831853, q.y); }
  textureStore(skin_out, id.xy, sum * 0.25);
}
// How far ahead of the rest the blood runs at each angle.
@compute @workgroup_size(8, 1) fn iris_lead(@builtin(global_invocation_id) id: vec3<u32>) {
  let a = (f32(id.x) + 0.5) / f32(textureDimensions(lead_out).x) * 6.2831853;
  textureStore(lead_out, vec2<u32>(id.x, 0u), vec4f(0.55 * (iris_round(a, 2.2, 31.0) - 0.5) + 0.42 * (iris_round(a, 9.0, 37.0) - 0.5) + 0.26 * (iris_round(a, 30.0, 43.0) - 0.5) + 0.10 * (iris_round(a, 80.0, 47.0) - 0.5), 0.0, 0.0, 0.0));
}
@compute @workgroup_size(8, 8) fn iris_mip(@builtin(global_invocation_id) id: vec3<u32>) {
  var sum = vec4f(0.0); for (var i = 0u; i < 4u; i++) { sum += textureLoad(skin_in, id.xy * 2u + vec2<u32>(i & 1u, i >> 1u), 0); } textureStore(skin_out, id.xy, sum * 0.25);
}