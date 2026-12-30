// SPDX-License-Identifier: MIT
// Generated from bm_hand (hand_paint.blood); edit it there.
// A hand in its own space: x runs to the fingertips, y out of the back of the hand, z to the side of the thumb.
// The palm is 1 long. Fingers are numbered from the forefinger, and 4 is the thumb.
struct HandPose { reach: vec3f, back: vec3f, roll: f32, at: vec3f, curl: mat4x3f, splay: vec4f, thumb: vec4f, bend: f32 };
struct Hand { o: vec3f, x: vec3f, y: vec3f, z: vec3f, j: array<vec3f, 20>, bend: f32, long: f32, fat: f32, old: f32, turn: f32 };
var<private> HANDS: array<Hand, 2>;
const HAND_ROOT = array<vec3f, 4>(vec3f(0.97, 0.00, 0.30), vec3f(1.02, 0.03, 0.095), vec3f(0.95, 0.01, -0.105), vec3f(0.84, -0.04, -0.29));
const HAND_LONG = array<vec3f, 5>(vec3f(0.47, 0.28, 0.21), vec3f(0.52, 0.32, 0.22), vec3f(0.48, 0.30, 0.22), vec3f(0.37, 0.21, 0.19), vec3f(0.44, 0.33, 0.25));
const HAND_FAT = array<f32, 5>(1.0, 1.04, 0.97, 0.83, 1.0);
/// The surface is drawn as tiles of points: five digits, the palm and the arm.
const HAND_PARTS = 7u;
const HAND_TILE = 64u;
/// Smooth joints, soft fingertips, flatter tendons and a longer arm, for a hand seen close and still. A study sets it with
/// the constants of its draws. It is fixed before the shader is compiled, so a study that leaves it out gets the same hand as ever.
override HAND_EVEN: bool = false;

fn hand_hash(p: vec3f) -> f32 { var q = fract(p * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.x + q.y) * q.z); }
fn hand_noise(p: vec3f) -> f32 { let i = floor(p); let f = fract(p); let s = f * f * (3.0 - 2.0 * f); let e = vec2f(0.0, 1.0); return mix(mix(mix(hand_hash(i), hand_hash(i + e.yxx), s.x), mix(hand_hash(i + e.xyx), hand_hash(i + e.yyx), s.x), s.y), mix(mix(hand_hash(i + e.xxy), hand_hash(i + e.yxy), s.x), mix(hand_hash(i + e.xyy), hand_hash(i + e.yyy), s.x), s.y), s.z); }
fn hand_spin(v: vec3f, k: vec3f, a: f32) -> vec3f { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
/// From one pose to another. The fingers may go at times of their own.
fn hand_between(a: HandPose, b: HandPose, whole: f32, fingers: vec4f, thumb: f32) -> HandPose {
  var o: HandPose; o.reach = mix(a.reach, b.reach, whole); o.back = mix(a.back, b.back, whole); o.roll = mix(a.roll, b.roll, whole); o.at = mix(a.at, b.at, whole); o.bend = mix(a.bend, b.bend, whole); o.splay = mix(a.splay, b.splay, fingers); o.thumb = mix(a.thumb, b.thumb, thumb);
  o.curl = mat4x3f(mix(a.curl[0], b.curl[0], fingers.x), mix(a.curl[1], b.curl[1], fingers.y), mix(a.curl[2], b.curl[2], fingers.z), mix(a.curl[3], b.curl[3], fingers.w)); return o; }
/// Put hand k in a pose round a held point. `build` is length, girth, age, and 1 for a right hand, which is
/// the mirror image of a left one. `turn` is then -1: a cross product of turned vectors changes sign, and so does the winding.
fn hand_set(k: i32, q: HandPose, build: vec4f, held: vec3f) {
  let x = normalize(q.reach); let y = hand_spin(normalize(q.back - x * dot(x, q.back)), x, q.roll); let turn = 1.0 - 2.0 * build.w; let z = cross(x, y) * turn; HANDS[k].turn = turn;
  HANDS[k].x = x; HANDS[k].y = y; HANDS[k].z = z; HANDS[k].o = held - (x * q.at.x + y * q.at.y + z * q.at.z); HANDS[k].bend = q.bend; HANDS[k].long = build.x; HANDS[k].fat = build.y; HANDS[k].old = build.z;
  for (var i = 0; i < 4; i++) { var p = HAND_ROOT[i]; var a = 0.0; let s = q.splay[i]; let c = q.curl[i]; HANDS[k].j[i * 4] = p; for (var n = 0; n < 3; n++) { a += c[n]; p += vec3f(cos(a) * cos(s), -sin(a), cos(a) * sin(s)) * HAND_LONG[i][n] * build.x; HANDS[k].j[i * 4 + n + 1] = p; } }
  var p = vec3f(0.17, -0.07, 0.24); HANDS[k].j[16] = p; let t = q.thumb; var d = normalize(vec3f(cos(t.x) * cos(t.y), -sin(t.y), sin(t.x) * cos(t.y))); p += d * HAND_LONG[4].x * build.x; HANDS[k].j[17] = p;
  d = normalize(d + t.z * vec3f(0.55, -0.35, -0.55)); p += d * HAND_LONG[4].y * build.x; HANDS[k].j[18] = p; d = normalize(d + t.w * vec3f(0.45, -0.25, -0.65)); p += d * HAND_LONG[4].z * build.x; HANDS[k].j[19] = p;
}
fn hand_local(k: i32, w: vec3f) -> vec3f { let r = w - HANDS[k].o; return vec3f(dot(r, HANDS[k].x), dot(r, HANDS[k].y), dot(r, HANDS[k].z)); }
fn hand_turn(k: i32, v: vec3f) -> vec3f { return HANDS[k].x * v.x + HANDS[k].y * v.y + HANDS[k].z * v.z; }

// ---- its shape, as a distance
fn hand_blend(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
fn hand_cone(p: vec3f, a: vec3f, b: vec3f, r1: f32, r2: f32) -> f32 { let ba = b - a; let l2 = dot(ba, ba); let rr = r1 - r2; let a2 = l2 - rr * rr; let il = 1.0 / l2; let pa = p - a; let y = dot(pa, ba); let z = y - l2; let e = pa * l2 - ba * y; let x2 = dot(e, e); let y2 = y * y * l2; let z2 = z * z * l2; let k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) { return sqrt(x2 + z2) * il - r2; } if (sign(y) * a2 * y2 < k) { return sqrt(x2 + y2) * il - r1; } return (sqrt(x2 * a2 * il) + y * rr) * il - r1; }
fn hand_egg(p: vec3f, c: vec3f, r: vec3f) -> f32 { let q = p - c; let a = length(q / r); let b = length(q / (r * r)); return a * (a - 1.0) / max(b, 1e-4); }
fn hand_digit(k: i32, p: vec3f, i: i32) -> f32 {
  let a = HANDS[k].j[i * 4]; let b = HANDS[k].j[i * 4 + 1]; let c = HANDS[k].j[i * 4 + 2]; let e = HANDS[k].j[i * 4 + 3]; let old = HANDS[k].old; let f = HAND_FAT[i] * HANDS[k].fat;
  if (i == 4) { var d = hand_cone(p, a, b, 0.140 * f, (0.108 - 0.006 * old) * f); d = hand_blend(d, hand_cone(p, b, c, (0.106 - 0.006 * old) * f, 0.092 * f), 0.05); d = hand_blend(d, hand_cone(p, c, e, 0.094 * f, 0.070 * f), 0.05); d = hand_blend(d, length(p - b) - (0.108 + 0.010 * old) * f, 0.05); return hand_blend(d, length(p - mix(c, e, 0.55)) - 0.088 * f, 0.08); }
  if (HAND_EVEN) {
    var d = hand_cone(p, a, b, 0.108 * f, 0.093 * f); d = hand_blend(d, hand_cone(p, b, c, 0.093 * f, 0.083 * f), 0.012); d = hand_blend(d, hand_cone(p, c, e, 0.083 * f, 0.064 * f), 0.012);
    return hand_blend(d, length(p - mix(c, e, 0.50) + vec3f(0.0, 0.012, 0.0)) - 0.079 * f, 0.05);
  }
  let thin = 1.0 - 0.07 * old; var d = hand_cone(p, a, b, 0.102 * f * thin, 0.087 * f * thin); d = hand_blend(d, hand_cone(p, b, c, 0.087 * f * thin, 0.077 * f * thin), 0.05); d = hand_blend(d, hand_cone(p, c, e, 0.078 * f, 0.061 * f), 0.04);
  d = hand_blend(d, length(p - b) - (0.0885 + 0.006 * old) * f, 0.05); d = hand_blend(d, length(p - c) - (0.0785 + 0.006 * old) * f, 0.04); return d;
}
fn hand_arm_space(k: i32, p: vec3f) -> vec3f { let c = cos(HANDS[k].bend); let s = sin(HANDS[k].bend); return vec3f(p.x * c + p.y * s, -p.x * s + p.y * c, p.z); }
fn hand_palm(k: i32, p: vec3f) -> f32 {
  let fat = HANDS[k].fat; let old = HANDS[k].old; let dn = vec3f(-0.03, -0.02, 0.0);
  var d = hand_cone(p, vec3f(0.06, 0.01, 0.12), HAND_ROOT[0] + dn, 0.150 * fat, 0.116 * fat); d = hand_blend(d, hand_cone(p, vec3f(0.05, 0.02, 0.04), HAND_ROOT[1] + dn, 0.155 * fat, 0.120 * fat), 0.09); d = hand_blend(d, hand_cone(p, vec3f(0.05, 0.01, -0.05), HAND_ROOT[2] + dn, 0.155 * fat, 0.114 * fat), 0.09); d = hand_blend(d, hand_cone(p, vec3f(0.06, 0.0, -0.12), HAND_ROOT[3] + dn, 0.140 * fat, 0.101 * fat), 0.09);
  for (var i = 0; i < 4; i++) { d = hand_blend(d, length(p - HAND_ROOT[i] - vec3f(-0.01, 0.022 + 0.008 * old, 0.0)) - 0.094 * HAND_FAT[i] * fat, 0.05); }
  d = hand_blend(d, hand_egg(p, vec3f(0.40, -0.11, 0.21), vec3f(0.34, 0.135, 0.17) * fat), 0.12); d = hand_blend(d, hand_egg(p, vec3f(0.40, -0.10, -0.21), vec3f(0.36, 0.115, 0.12) * fat), 0.10); d = hand_blend(d, hand_egg(p, vec3f(0.86, -0.10, 0.0), vec3f(0.13, 0.075, 0.33) * fat), 0.08);
  // The forearm is flat at the wrist and round further up, with the bone of the wrist at one side.
  let q = hand_arm_space(k, p); var far = smoothstep(0.03, 1.0, clamp(-q.x / 1.9, 0.0, 1.0)); var w = vec2f(mix(0.158, 0.30, far), mix(0.230, 0.35, far)) * fat;
  if (HAND_EVEN) { far = smoothstep(0.02, 0.85, clamp(-q.x / 1.9, 0.0, 1.0)); w = vec2f(mix(0.145, 0.31, far), mix(0.205, 0.37, far)) * fat; }
  let a = (length(q.yz / w) - 1.0) * min(w.x, w.y); let cut = -hand_blend(-a, 0.10 - q.x, 0.14); d = hand_blend(d, cut, 0.16);
  return hand_blend(d, length(q - vec3f(-0.10, 0.080, -0.165)) - (0.080 + 0.012 * old) * fat, 0.09);
}
fn hand_at(k: i32, p: vec3f) -> f32 { let far = length(p - vec3f(0.75, -0.25, 0.0)); if (far > 1.9 && p.x > -0.2) { return far - 1.6; } var f = 9.0; for (var i = 0; i < 4; i++) { f = hand_blend(f, hand_digit(k, p, i), 0.022); } return hand_blend(hand_blend(hand_palm(k, p), f, 0.055), hand_digit(k, p, 4), 0.085); }
/// Distance in the plane of the palm to the outline that a flat hand leaves on a wall. It ends at the heel, without the arm.
fn hand_print(k: i32, p: vec3f) -> f32 {
  let y = vec3f(1.0, 0.0, 1.0); let q = p * y; let fat = HANDS[k].fat; var f = 9.0;
  for (var i = 0; i < 5; i++) { let w = HAND_FAT[i] * fat; let o = i * 4; let a = HANDS[k].j[o] * y; let b = HANDS[k].j[o + 1] * y; let c = HANDS[k].j[o + 2] * y; let e = HANDS[k].j[o + 3] * y; let r = select(vec4f(0.108, 0.093, 0.083, 0.068), vec4f(0.140, 0.106, 0.092, 0.074), i == 4) * w;
    f = hand_blend(f, hand_blend(hand_blend(hand_cone(q, a, b, r.x, r.y), hand_cone(q, b, c, r.y, r.z), 0.02), hand_cone(q, c, e, r.z, r.w), 0.02), select(0.022, 0.085, i == 4)); }
  let sides = hand_blend(hand_cone(q, vec3f(0.14, 0.0, 0.10), vec3f(0.94, 0.0, 0.28), 0.17, 0.115), hand_cone(q, vec3f(0.14, 0.0, -0.10), vec3f(0.82, 0.0, -0.28), 0.17, 0.10), 0.2);
  return hand_blend(hand_blend(sides, hand_cone(q, vec3f(0.2, 0.0, 0.0), vec3f(0.96, 0.0, 0.0), 0.2, 0.13), 0.1), f, 0.05); }
/// Distance to the nearer of the two hands.
fn hands_at(w: vec3f) -> f32 { return min(hand_at(0, hand_local(0, w)), hand_at(1, hand_local(1, w))); }

// ---- its surface, as points: a ray leaves the bone and stops at the skin
struct HandRay { o: vec3f, d: vec3f, t: vec3f, side: vec3f, s: f32 };
fn hand_chain(k: i32, i: i32, s: f32) -> vec3f { let l = HAND_LONG[i] * HANDS[k].long; let b = i * 4; if (s < l.x) { return mix(HANDS[k].j[b], HANDS[k].j[b + 1], s / l.x); } if (s < l.x + l.y) { return mix(HANDS[k].j[b + 1], HANDS[k].j[b + 2], (s - l.x) / l.y); } return mix(HANDS[k].j[b + 2], HANDS[k].j[b + 3], (s - l.x - l.y) / l.z); }
fn hand_ray(k: i32, part: i32, u: f32, v: f32) -> HandRay {
  var r: HandRay; let a = 6.2831853 * v; let ca = cos(a); let sa = sin(a);
  if (part < 5) {
    let l = HAND_LONG[part] * HANDS[k].long; let all = l.x + l.y + l.z; let s = min(u / 0.84, 1.0) * (all - 0.012); let cap = clamp((u - 0.84) / 0.16, 0.0, 1.0) * 1.5707963; let e = 0.055;
    r.o = 0.5 * (hand_chain(k, part, s - e) + hand_chain(k, part, min(s + e, all + e))); if (s > all - 2.0 * e) { r.o = hand_chain(k, part, s); } r.t = normalize(hand_chain(k, part, s + e) - hand_chain(k, part, s - e)); let j = HANDS[k].j[part * 4]; let n = HANDS[k].j[part * 4 + 1] - j;
    if (part == 4) { r.side = normalize(cross(r.t, vec3f(0.10, 0.75, 0.65))); } else { r.side = normalize(vec3f(-n.z, 0.0, n.x)); }
    let up = cross(r.side, r.t); r.d = normalize((up * ca + r.side * sa) * cos(cap) + r.t * sin(cap)); r.s = s; return r;
  }
  let w = clamp(sa * 1.7, -1.0, 1.0);
  if (part == 5) { let x = min(u / 0.86, 1.0) * 0.92 - 0.04; let cap = clamp((u - 0.86) / 0.14, 0.0, 1.0) * 1.5707963; r.o = vec3f(x - 0.05 * w * step(0.6, x) * 0.0, -0.01, w * mix(0.07, 0.27, smoothstep(0.0, 0.85, x))); r.t = vec3f(1.0, 0.0, 0.0); r.d = normalize(vec3f(0.0, ca, sa) * cos(cap) + r.t * sin(cap)); }
  else { var x = 0.10 - 2.9 * u; if (HAND_EVEN) { x = 0.10 - 3.6 * u; } let c = cos(HANDS[k].bend); let s = sin(HANDS[k].bend); let f = smoothstep(0.03, 1.0, clamp(-x / 1.9, 0.0, 1.0)); let z = w * mix(0.07, 0.05, f); r.o = vec3f(x * c, x * s, z); r.d = vec3f(-ca * s, ca * c, sa); r.t = vec3f(c, s, 0.0); }
  r.side = vec3f(0.0, 0.0, 1.0); r.s = -1.0; return r;
}
/// How far along its ray the skin lies.
fn hand_fit(k: i32, part: i32, r: HandRay) -> f32 {
  var t = 0.0; for (var i = 0; i < 18; i++) { let p = r.o + r.d * t; var d = 0.0; if (part < 5) { d = hand_digit(k, p, part); } else { d = hand_palm(k, p); } if (d > -0.0004) { break; } t += min(-d, 0.05); }
  // Where two parts run together the skin lies a little further out.
  var more = 0.0; for (var i = 0; i < 5; i++) { more = clamp(more - hand_at(k, r.o + r.d * (t + more)), 0.0, 0.075); } return t + more;
}
fn hand_normal(k: i32, p: vec3f) -> vec3f { let e = vec2f(1.0, -1.0) * 0.003; return normalize(e.xyy * hand_at(k, p + e.xyy) + e.yyx * hand_at(k, p + e.yyx) + e.yxy * hand_at(k, p + e.yxy) + e.xxx * hand_at(k, p + e.xxx)); }

// ---- its skin. f is the place on a finger: along it, to the side and up from the bone
/// 1 on the nail, 0 off it.
fn hand_nail(k: i32, f: vec3f, part: i32) -> f32 { if (part > 4) { return 0.0; } let l = HAND_LONG[part] * HANDS[k].long; let g = HAND_FAT[part] * HANDS[k].fat; let q = vec2f((f.x - l.x - l.y - l.z * 0.72) / 0.074, f.y / (select(0.047, 0.060, part == 4) * g)); let r = pow(abs(q.x), 2.5) + pow(abs(q.y), 2.5); return smoothstep(1.10, 0.90, r) * step(0.0, f.z); }
/// Height of the skin over the plain shape: folds, creases, tendons, veins and grain.
fn hand_relief(k: i32, p: vec3f, f: vec3f, part: i32) -> f32 {
  let old = HANDS[k].old; let n = hand_noise(p * 21.0); var h = 0.0016 * hand_noise(p * 75.0) + 0.0010 * hand_noise(p * 160.0) + old * 0.0030 * hand_noise(vec3f(p.x * 46.0 + 5.0 * n, p.y * 16.0, p.z * 16.0)); var palm = 1.0;
  if (part < 5) {
    palm = 1.0 - smoothstep(0.02, 0.16, f.x); let l = HAND_LONG[part] * HANDS[k].long; let back = smoothstep(-0.01, 0.05, f.z); let belly = smoothstep(-0.005, -0.045, f.z);
    for (var i = 0; i < 2; i++) { let x = f.x - l.x - f32(i) * l.y; let w = mix(0.062, 0.040, f32(i)); h -= exp(-x * x / (w * w)) * back * (0.0042 + 0.0050 * old) * pow(0.5 + 0.5 * sin(x * 165.0 + 2.6 * n + f.y * f.y * 260.0 * sign(x)), 2.0); h -= exp(-x * x * 9000.0) * belly * 0.0060; }
    let l3 = f.x - l.x - l.y - l.z * 0.72; let g = HAND_FAT[part] * HANDS[k].fat; let q = vec2f(l3 / 0.074, f.y / (select(0.047, 0.060, part == 4) * g)); let r = pow(abs(q.x), 2.5) + pow(abs(q.y), 2.5); let on = smoothstep(0.0, 0.02, f.z); h += on * (0.0030 * smoothstep(1.05, 0.70, r) * smoothstep(-1.1, -0.6, q.x) - 0.0030 * exp(-(r - 1.05) * (r - 1.05) * 14.0)); h *= mix(1.0, 0.45, on * smoothstep(1.0, 0.8, r));
  }
  if (palm > 0.0 && p.x > -0.6) {
    var g = 0.0; let c = p.xz; let under = smoothstep(-0.02, -0.08, p.y); let w = 0.014 * (n - 0.5); let a = abs(length((c - vec2f(0.30, 0.42)) * vec2f(0.95, 1.0)) - 0.37 + w); let b = abs(c.x - 0.63 + 0.42 * (c.y + 0.05) * (c.y + 0.05) - 0.36 * c.y + w); let e = abs(c.x - 0.77 - 0.30 * c.y - 0.5 * c.y * c.y + w);
    g -= 0.0062 * under * (exp(-a * a * 6500.0) * smoothstep(0.30, 0.18, c.y) * smoothstep(0.02, 0.12, c.x) + 0.9 * exp(-b * b * 6500.0) * smoothstep(-0.30, -0.1, c.y) + 0.9 * exp(-e * e * 6500.0) * smoothstep(0.32, 0.15, c.y));
    // Creases across the inside of the wrist.
    for (var i = 0; i < 2; i++) { let x = c.x + 0.015 + 0.055 * f32(i) + 0.10 * c.y * c.y + 0.5 * w; g -= 0.0065 * under * exp(-x * x * 8000.0); }
    let over = smoothstep(0.0, 0.09, p.y); var line = vec2f(0.010, 1500.0); if (HAND_EVEN) { line = vec2f(0.0065, 900.0); }
    for (var i = 0; i < 4; i++) { let t = HAND_ROOT[i].xz; let q = vec2f(-0.05, t.y * 0.16); let m = clamp(dot(c - q, t - q) / dot(t - q, t - q), 0.0, 1.0); let y = length(c - q - (t - q) * m); g += over * (line.x + 0.014 * old) * exp(-y * y * line.y) * smoothstep(0.02, 0.35, m) * smoothstep(1.0, 0.85, m); }
    let vein = 1.0 - abs(2.0 * hand_noise(vec3f(p.x * 3.4 + 0.5 * n, 1.0, p.z * 8.0) + 11.0 * old) - 1.0);
    if (HAND_EVEN) { g += over * (0.0008 + 0.010 * old * old) * smoothstep(0.55, 1.0, vein) * smoothstep(-0.6, -0.2, p.x); } else { g += over * (0.004 + 0.010 * old) * smoothstep(0.80, 1.0, vein) * smoothstep(-0.6, -0.2, p.x); } h += g * palm;
  }
  return h;
}