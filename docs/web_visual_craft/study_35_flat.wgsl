// SPDX-License-Identifier: MIT
// Study 35: what the baked layers and the picture share. A salt flat under high cloud, a piece of the sky
// standing on it, and the hole it came out of. Metres; the camera does not move.

// The light of the hour being drawn. It is grey noon unless a bake asks for the clear hour.
var<private> clear_: bool = false;
const EYE = vec3<f32>(0.0, 7.0, 62.0);
// Half the piece, the place it came from, and the place it stands.
const HALFS = vec3<f32>(6.7, 13.4, 1.7);
const HOLE = vec3<f32>(4.2, 54.0, -9.0);
const REST = vec3<f32>(-2.6, 13.35, 0.0);
const REST_YAW = -0.36;
var<private> SUN: vec3<f32> = vec3<f32>(-0.86, 0.40, -0.18);
var<private> SUNNY: vec3<f32> = vec3<f32>(3.05, 2.72, 2.20);
var<private> ABOVE: vec3<f32> = vec3<f32>(0.40, 0.49, 0.62);
// The picture that a layer or a frame is drawn for, in pixels.
var<private> size: vec2<f32> = vec2<f32>(1440.0, 2560.0);
fn clear_hour() {
  clear_ = true;
  SUN = vec3<f32>(0.86, 0.34, -0.28);
  SUNNY = vec3<f32>(3.75, 2.80, 1.72);
  ABOVE = vec3<f32>(0.30, 0.45, 0.70);
}

// Sheets lie one behind another in the break. What is inside the edge belongs to the piece, the rest to the sky.
const BEDS: i32 = 26;
const ROOM = vec2<f32>(9.0, 15.75);
fn bed_at(k: i32) -> f32 { return bm_bs_depth(k, BEDS, 2.0 * HALFS.z); }
fn tri(p: vec2<f32>) -> f32 { return bm_bs_tri(p); }
fn h2(p: vec2<f32>) -> f32 { return bm_bs_hash(p); }
fn h22(p: vec2<f32>) -> vec2<f32> { return vec2<f32>(h2(p), h2(p + vec2<f32>(71.0, 13.0))); }

fn n2(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = p - i;
  let s = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(h2(i), h2(i + vec2<f32>(1.0, 0.0)), s.x), mix(h2(i + vec2<f32>(0.0, 1.0)), h2(i + vec2<f32>(1.0, 1.0)), s.x), s.y);
}
const R2 = mat2x2<f32>(0.8, 0.6, -0.6, 0.8);
fn fbm(p_: vec2<f32>, k: i32) -> f32 {
  var p = p_;
  var a = 0.5;
  var o = 0.0;
  for (var i = 0; i < k; i++) {
    o += a * n2(p);
    p = R2 * p * 2.03 + 17.0;
    a *= 0.5;
  }
  return o;
}

fn sm(a: f32, b: f32, x: f32) -> f32 { return smoothstep(a, b, x); }

fn turn(p: vec2<f32>, a: f32) -> vec2<f32> {
  return vec2<f32>(cos(a) * p.x - sin(a) * p.y, sin(a) * p.x + cos(a) * p.y);
}
// Slate and lime in turn.
fn stuff(q: vec3<f32>, k: i32) -> vec3<f32> {
  let f = f32(k);
  let pale = step(0.60, h2(vec2<f32>(f, 5.0))) * step(1.5, f) + step(f, 1.5);
  let grain = 0.72 + 0.56 * fbm(q.xy * vec2<f32>(3.0, 9.0) + f * 5.0, 4);
  let split_ = 0.80 + 0.4 * n2(vec2<f32>(q.z * 60.0, (q.x + q.y) * 1.5));
  return mix(mix(vec3<f32>(0.070, 0.074, 0.082), vec3<f32>(0.155, 0.145, 0.130), h2(vec2<f32>(f, 9.0))), vec3<f32>(0.62, 0.585, 0.52),
      pale * 0.85) * grain * split_;
}

// The part of the sky that is kept: its left, bottom, right and top edge, where the ray meets the plane of the hole.
const SHELL = vec4<f32>(-24.4, 6.0, 24.4, 79.7);
fn on_shell(p: vec2<f32>) -> vec2<f32> {
  return clamp(vec2<f32>((p.x - SHELL.x) / (SHELL.z - SHELL.x), (SHELL.w - p.y) / (SHELL.w - SHELL.y)), vec2<f32>(0.0005), vec2<f32>(0.9995));
}
fn way(px: vec2<f32>) -> vec3<f32> {
  let k = 74.0 / size.y;
  return normalize(vec3<f32>((px.x - 0.5 * size.x) * k, (size.y * 0.83 - px.y) * k, -62.0));
}

fn pixel() -> f32 { return 74.0 / size.y / 62.0; }

fn card(d: vec3<f32>, at: vec3<f32>) -> vec2<f32> { return (EYE + d * ((at.z - EYE.z) / d.z) - at).xy; }

fn over(c: vec3<f32>, k: vec4<f32>) -> vec3<f32> { return mix(c, k.rgb, k.a); }

fn foot(p: vec2<f32>) -> f32 {
  let r = turn(p - REST.xz - vec2<f32>(0.0, 0.0), -0.36);
  return max(abs(r.x) - HALFS.x, abs(r.y) - HALFS.z);
}

fn cap(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, r0: f32, r1: f32) -> f32 {
  let e = b - a;
  let h = clamp(dot(p - a, e) / dot(e, e), 0.0, 1.0);
  return length(p - a - e * h) - mix(r0, r1, h);
}
// Someone standing. kind 0 is at ease, 1 has a hand up against the sun, 2 was let go of by the ground.
fn body(p: vec2<f32>, kind: i32) -> f32 {
  let up = select(0.0, 1.0, kind == 2);
  let toe = vec2<f32>(0.0, -0.07) * up;
  var d = cap(p, vec2<f32>(0.0, 0.96), vec2<f32>(0.0, 1.40), 0.150, 0.158);
  d = min(d, cap(p, vec2<f32>(-0.09, 1.415), vec2<f32>(0.09, 1.415), 0.075, 0.075));
  d = min(d, cap(p, vec2<f32>(0.0, 1.45), vec2<f32>(0.0, 1.56), 0.055, 0.05));
  d = min(d, length((p - vec2<f32>(0.012, 1.665)) * vec2<f32>(1.22, 1.0)) - 0.118);
  let apart = mix(0.098, 0.062, up);
  d = min(d, cap(p, vec2<f32>(-0.07, 0.92), vec2<f32>(-0.5 * (0.07 + apart) - 0.01, 0.50), 0.098, 0.076));
  d = min(d, cap(p, vec2<f32>(-0.5 * (0.07 + apart) - 0.01, 0.50), vec2<f32>(-apart, 0.08) + toe * 0.4, 0.076, 0.058));
  d = min(d, cap(p, vec2<f32>(-apart, 0.06) + toe * 0.4, vec2<f32>(-apart - 0.035 * (1.0 - up), 0.03) + toe, 0.047, 0.036));
  d = min(d, cap(p, vec2<f32>(0.07, 0.92), vec2<f32>(0.5 * (0.07 + apart) + 0.012, 0.50), 0.098, 0.076));
  d = min(d, cap(p, vec2<f32>(0.5 * (0.07 + apart) + 0.012, 0.50), vec2<f32>(apart, 0.08) + toe * 0.4, 0.076, 0.058));
  d = min(d, cap(p, vec2<f32>(apart, 0.06) + toe * 0.4, vec2<f32>(apart + 0.045 * (1.0 - up), 0.03) + toe, 0.047, 0.036));
  let hand = kind == 1;
  let e1 = select(vec2<f32>(-0.190, 1.13), vec2<f32>(-0.265, 1.37), hand);
  let w1 = select(vec2<f32>(-0.182, 0.865), vec2<f32>(-0.075, 1.665), hand);
  return min(d, min(min(cap(p, vec2<f32>(-0.165, 1.40), e1, 0.066, 0.056), cap(p, e1, w1, 0.056, 0.038)), min(cap(p, vec2<f32>(0.165,
      1.40), vec2<f32>(0.196, 1.13), 0.066, 0.056), cap(p, vec2<f32>(0.196, 1.13), vec2<f32>(0.186, 0.865), 0.056, 0.038))));
}

fn someone(q: vec2<f32>, kind: i32, suit: vec3<f32>, px: f32) -> vec4<f32> {
  let d = body(q, kind);
  if (d > px) { return vec4<f32>(0.0); }
  let e = 0.01;
  let g = vec2<f32>(body(q + vec2<f32>(e, 0.0), kind) - d, body(q + vec2<f32>(0.0, e), kind) - d) / e;
  let x = clamp(1.0 + d / 0.085, 0.0, 1.0);
  let f = (n2(q * vec2<f32>(7.0, 5.0) + suit.xy * 90.0) - 0.5) * 0.34;
  let cloth = mix(0.62, 1.0, sm(0.86, 0.88, q.y)) * (1.0 - 0.45 * sm(0.035, 0.015, abs(q.y - 0.885)));
  let n = normalize(vec3<f32>(g * x + vec2<f32>(f, f * 0.5), sqrt(max(1.0 - x * x, 0.0)) + 0.1));
  let head = sm(1.555, 1.585, q.y);
  let hair = head * select(sm(1.62, 1.66, q.y + 0.25 * abs(q.x)), sm(1.585, 1.605, q.y), kind == 2);
  let c = mix(mix(suit * cloth, vec3<f32>(0.40, 0.25, 0.18), head), vec3<f32>(0.035, 0.026, 0.022), hair);
  return vec4<f32>(c * (SUNNY * max(dot(n, normalize(SUN + vec3<f32>(0.0, 0.0, 0.35))), 0.0) + ABOVE * (0.55 + 0.45 * n.y)
      + vec3<f32>(0.34, 0.31, 0.27) * max(0.4 - n.y, 0.0)), sm(px * 0.6, -px * 0.6, d));
}
