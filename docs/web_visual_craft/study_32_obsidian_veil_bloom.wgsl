// SPDX-License-Identifier: MIT
// Study 32, Veil Bloom. A black silk veil lies on someone who kneels in a bare room by a window. It
// lifts. Nobody is under it: the moths that sat on the body keep its shape for one breath and leave.
// Then the veil comes down again. The cloth is simulated (cloth_veil.blood). Layers of it are summed,
// not sorted: "sun" holds how much lies in each quarter of the way from the window, "all" the light off
// every layer and "dim" what the layers let through. Twenty-eight
// second loop. SIDE, FRONT, SIDES and BACK come from cloth_veil.blood: points along a side of the
// cloth, and its length from the crown. So do BEAT_MID, BEAT and SOLID, for the moths in the air.

struct StageUniforms {
  u0: vec4<f32>, // seconds into the story, width, height, dpr
  u1: vec4<f32>, // turn, intensity, closeness, study_id
  u2: vec4<f32>,
  u3: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var<storage, read> cloth: array<vec4<f32>>; // places, ways out, ways along a thread
@group(0) @binding(3) var clamp_: sampler;
@group(0) @binding(4) var sun_map: texture_2d<f32>;
@group(0) @binding(5) var front_layer: texture_2d<f32>;
@group(0) @binding(6) var all_layers: texture_2d<f32>;
@group(0) @binding(7) var moth_layer: texture_2d<f32>;
@group(0) @binding(8) var dim_layer: texture_2d<f32>;
@group(0) @binding(9) var seats: texture_2d<f32>;
@group(0) @binding(10) var near_map: texture_2d<f32>;

const TO_SUN: vec3<f32> = vec3<f32>(-0.810, 0.580, 0.090); // in the camera's frame: right, up, toward us
const SUN: vec3<f32> = vec3<f32>(9.6, 9.0, 8.1);
const AIR: vec3<f32> = vec3<f32>(0.190, 0.200, 0.212);
const WALL: f32 = -2.5;       // the wall stands this far behind the mourner
const REACH: f32 = 2.4;       // half the width of the sun map
const DEEP: f32 = 1.8;        // half its depth
const WIDE: f32 = 1.28;       // half the height of the picture, at the mourner
const FAR: f32 = 5.0;         // distance of the camera
const EYE_Y: f32 = 0.62;
const CENTRE: vec2<f32> = vec2<f32>(-0.13, 0.40);

// Frames ---------------------------------------------------------------------------------

struct Frame { right: vec3<f32>, up: vec3<f32>, back: vec3<f32> }

fn camera() -> Frame {
  let a = 1.90 + (u.u1.x - 1.0) * 0.5;
  return Frame(vec3<f32>(cos(a), 0.0, -sin(a)), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(sin(a), 0.0, cos(a)));
}
// The room does not turn with the camera's dial: the light keeps its side of the mourner.
fn room_frame() -> Frame { let a = 1.90; return Frame(vec3<f32>(cos(a), 0.0, -sin(a)), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(sin(a), 0.0, cos(a))); }
fn sun_dir() -> vec3<f32> { let f = room_frame(); return normalize(f.right * TO_SUN.x + f.up * TO_SUN.y + f.back * TO_SUN.z); }
fn eye_at(f: Frame) -> vec3<f32> { return vec3<f32>(0.0, EYE_Y, 0.0) + f.back * FAR; }

fn to_screen(p: vec3<f32>) -> vec4<f32> {
  let f = camera();
  let d = p - eye_at(f);
  let w = max(-dot(d, f.back), 0.05);
  let zoom = FAR / (WIDE / u.u1.z);
  let xy = vec2<f32>(dot(d, f.right), d.y) * zoom - CENTRE * w * zoom / FAR;
  return vec4<f32>(xy.x * u.u0.z / u.u0.y, xy.y, (w - 1.0) * 14.0 / 13.0, w);
}
fn ray_at(ndc: vec2<f32>) -> vec3<f32> {
  let f = camera();
  let q = vec2<f32>(ndc.x * u.u0.y / u.u0.z, ndc.y) * WIDE / u.u1.z + CENTRE;
  return normalize(f.right * q.x + f.up * q.y - f.back * FAR);
}

// Light ----------------------------------------------------------------------------------

fn to_sun(p: vec3<f32>) -> vec3<f32> {
  let l = sun_dir();
  let x = normalize(cross(vec3<f32>(0.0, 1.0, 0.0), l));
  let q = p - vec3<f32>(0.0, 1.0, 0.0);
  return vec3<f32>(dot(q, x) / REACH, dot(q, cross(l, x)) / REACH, 0.5 - 0.5 * dot(q, l) / DEEP);
}

// Cloth between a point and the window, over a disc of the given radius.
fn cloth_before(p: vec3<f32>, wide: f32) -> f32 {
  let q = to_sun(p);
  let at = vec2<f32>(q.x, -q.y) * 0.5 + 0.5;
  let k = clamp(q.z, 0.0, 1.0) * 4.0;
  let w = clamp(vec4<f32>(k) - vec4<f32>(0.0, 1.0, 2.0, 3.0), vec4<f32>(0.0), vec4<f32>(1.0));
  var sum = 0.0;
  for (var i = 0; i < 12; i++) {
    let r = sqrt((f32(i) + 0.5) / 12.0) * wide / REACH * 0.5;
    let a = f32(i) * 2.39996;
    sum += exp(-dot(textureSampleLevel(sun_map, clamp_, at + r * vec2<f32>(cos(a), sin(a)), 0.0), w));
  }
  return sum / 12.0;
}

// Light from the window at a point, before anything stands in it. The window is tall, with six panes.
fn window_light(p: vec3<f32>, soft: f32) -> f32 {
  let f = room_frame();
  let l = sun_dir();
  let x = dot(p, f.right);
  let far = (x + 3.0) / -dot(l, f.right);
  let q = p + l * far;
  let at = vec2<f32>(dot(q, f.back) - 0.33, q.y - 2.72);
  let half = vec2<f32>(0.98, 1.45);
  let e = soft + 0.012 * far;
  let inside = smoothstep(vec2<f32>(e), vec2<f32>(-e), abs(at) - half);
  let bar = vec2<f32>(abs(at.x), abs(fract(at.y / 0.967 + 0.5) - 0.5) * 0.967);
  let bars = smoothstep(vec2<f32>(0.030 - e), vec2<f32>(0.030 + e), bar);
  return inside.x * inside.y * mix(1.0, bars.x * bars.y, 0.85);
}

// One candle, low and out of the picture on the right. It burns unevenly but repeats with the story.
const CANDLE: vec3<f32> = vec3<f32>(1.0, 0.50, 0.17);
fn candle_at() -> vec3<f32> { let f = room_frame(); return f.right * 1.55 + f.back * -0.75 + vec3<f32>(0.0, 0.42, 0.0); }
fn candle(p: vec3<f32>, n: vec3<f32>) -> vec3<f32> {
  let d = candle_at() - p;
  let w = BM_TAU / STORY * u.u0.x;
  let burn = 1.0 + 0.07 * sin(w * 37.0) + 0.05 * sin(w * 91.0 + 1.0) + 0.04 * sin(w * 143.0 + 2.0);
  return CANDLE * 0.42 * burn * max(dot(n, normalize(d)) * 0.8 + 0.2, 0.0) / (0.12 + dot(d, d));
}

// What a shiny thing sees in a direction: the window, a pale wall round it, a dark room.
fn seen(d: vec3<f32>) -> vec3<f32> {
  let f = room_frame();
  let q = vec3<f32>(dot(d, f.right), d.y, dot(d, f.back));
  let w = normalize(vec3<f32>(-0.80, 0.42, -0.30));
  let c = dot(q, w);
  return AIR * (0.35 + 0.65 * smoothstep(-0.6, 0.9, -q.x + 0.4 * q.y)) + vec3<f32>(3.1, 3.2, 3.3) * smoothstep(0.70, 0.95, c);
}

// The veil -------------------------------------------------------------------------------

// Distance to the hem in the flat cloth. It lies inside the grid's own ragged edge.
fn to_hem(q: vec2<f32>) -> f32 {
  let r = max(length(q), 1e-4);
  let f = q.y / r;
  return mix(SIDES, select(BACK, FRONT, f > 0.0), f * f) - 0.060 - r;
}
// Thickness of the cloth, in layers: the hem is folded over twice.
fn layers(q: vec2<f32>) -> f32 { return 1.0 + 1.4 * smoothstep(0.034, 0.028, to_hem(q)); }

struct Cloth {
  @builtin(position) pos: vec4<f32>,
  @location(0) at: vec3<f32>,
  @location(1) n: vec3<f32>,
  @location(2) t: vec3<f32>,
  @location(3) flat_: vec2<f32>,
}

fn corner(vid: u32) -> u32 {
  let quad = vid / 6u;
  let k = vid % 6u;
  let c = quad % (SIDE - 1u);
  let r = quad / (SIDE - 1u);
  let dx = select(0u, 1u, k == 2u || k == 3u || k == 5u);
  let dy = select(0u, 1u, k == 1u || k == 4u || k == 5u);
  return (r + dy) * SIDE + c + dx;
}
fn has_cloth(vid: u32) -> bool {
  let b = vid - vid % 3u;
  return cloth[corner(b)].w * cloth[corner(b + 1u)].w * cloth[corner(b + 2u)].w > 0.0;
}

fn cloth_at(vid: u32) -> Cloth {
  let i = corner(vid);
  var o: Cloth;
  o.at = cloth[i].xyz;
  o.n = cloth[SIDE * SIDE + i].xyz;
  o.t = cloth[2u * SIDE * SIDE + i].xyz;
  o.flat_ = vec2<f32>(f32(i % SIDE), f32(i / SIDE)) / f32(SIDE - 1u) * (FRONT + BACK) - vec2<f32>((FRONT + BACK) * 0.5, BACK);
  return o;
}

@vertex fn vs_veil(@builtin(vertex_index) vid: u32) -> Cloth {
  var o = cloth_at(vid);
  o.pos = to_screen(o.at);
  if (!has_cloth(vid)) { o.pos = vec4<f32>(0.0, 0.0, -1.0, 1.0); }
  return o;
}
@vertex fn vs_veil_sun(@builtin(vertex_index) vid: u32) -> Cloth {
  var o = cloth_at(vid);
  let q = to_sun(o.at);
  o.pos = vec4<f32>(q.xy, clamp(q.z, 0.0, 1.0), 1.0);
  if (!has_cloth(vid)) { o.pos = vec4<f32>(0.0, 0.0, -1.0, 1.0); }
  return o;
}

fn slab(z: f32, thick: f32) -> vec4<f32> {
  let k = clamp(i32(z * 4.0), 0, 3);
  return thick * vec4<f32>(vec4<i32>(k) == vec4<i32>(0, 1, 2, 3));
}
@fragment fn fs_veil_sun(in: Cloth) -> @location(0) vec4<f32> {
  if (to_hem(in.flat_) < 0.0) { discard; }
  let c = abs(dot(normalize(in.n), sun_dir()));
  return slab(in.pos.z, 0.95 * layers(in.flat_) / max(c, 0.22));
}

fn hides(q: vec2<f32>, nv: f32) -> f32 { return 0.85 * layers(q) / max(nv, 0.13); }

// Light off one layer, and how much the layer hides. The two threads shine across their length.
fn silk(in: Cloth) -> vec4<f32> {
  let f = camera();
  let v = normalize(eye_at(f) - in.at);
  let l = sun_dir();
  var n = normalize(in.n);
  n = select(-n, n, dot(n, v) > 0.0);
  // A normal turned from the eye is an error of the smoothing: bend it back to the rim.
  n = normalize(n + v * max(0.16 - dot(n, v), 0.0));
  let nv = dot(n, v);
  let nl = dot(n, l);
  let thick = hides(in.flat_, nv);
  let sun = SUN * window_light(in.at, 0.02) * cloth_before(in.at + l * 0.10, 0.012);
  let t = normalize(in.t + vec3<f32>(1e-5, 0.0, 0.0));
  let b = normalize(cross(n, t));
  var col = vec3<f32>(0.0);
  if (nl > 0.0) {
    let shine = bm_silk_sheen_brdf(n, v, l, t, 0.34) + 0.7 * bm_silk_sheen_brdf(n, v, l, b, 0.42);
    col += sun * (0.004 * nl + 0.030 * min(shine, 2.8));
  } else {
    // Lit from behind: the light that gets through a thin place.
    col += sun * vec3<f32>(0.0060, 0.0058, 0.0058) * -nl;
  }
  let r = reflect(-v, n);
  col += candle(in.at, n) * 0.02 + CANDLE * 0.35 * pow(max(dot(r, normalize(candle_at() - in.at)), 0.0), 14.0) * 0.05;
  col += seen(r) * (0.022 + 0.34 * pow(1.0 - nv, 4.0)) * 0.6;
  col += AIR * 0.02 * (0.5 + 0.5 * n.y);
  return vec4<f32>(col, thick);
}

@fragment fn fs_front(in: Cloth) -> @location(0) vec4<f32> {
  if (to_hem(in.flat_) < 0.0) { discard; }
  let s = silk(in);
  let a = 1.0 - exp(-s.a);
  return vec4<f32>(s.rgb * a, a);
}
@fragment fn fs_all(in: Cloth) -> @location(0) vec4<f32> {
  if (to_hem(in.flat_) < 0.0) { discard; }
  let s = silk(in);
  return vec4<f32>(s.rgb * (1.0 - exp(-s.a)), 0.0);
}
@fragment fn fs_dim(in: Cloth) -> @location(0) vec4<f32> {
  if (to_hem(in.flat_) < 0.0) { discard; }
  let nv = abs(dot(normalize(in.n), normalize(eye_at(camera()) - in.at)));
  return vec4<f32>(0.0, 0.0, 0.0, 1.0 - exp(-hides(in.flat_, nv)));
}

// Moths ----------------------------------------------------------------------------------

// What lies just above the floor, seen from above, for the shade where things meet it.
fn from_above(p: vec3<f32>) -> vec4<f32> { return vec4<f32>(p.x / REACH, p.z / REACH, 0.5, 1.0); }
fn low(y: f32) -> f32 { return exp(-max(y, 0.0) / 0.075); }
@vertex fn vs_veil_near(@builtin(vertex_index) vid: u32) -> Cloth {
  var o = cloth_at(vid);
  o.pos = from_above(o.at);
  if (!has_cloth(vid)) { o.pos = vec4<f32>(0.0, 0.0, -1.0, 1.0); }
  return o;
}
@fragment fn fs_veil_near(in: Cloth) -> @location(0) vec4<f32> {
  if (to_hem(in.flat_) < 0.0) { discard; }
  return vec4<f32>(low(in.at.y));
}
fn contact(p: vec3<f32>) -> f32 {
  let at = vec2<f32>(p.x, -p.z) / REACH * 0.5 + 0.5;
  var sum = 0.0;
  for (var i = 0; i < 20; i++) {
    let r = (f32(i) + 0.5) / 20.0;
    let a = f32(i) * 2.39996;
    sum += (1.0 - exp(-1.6 * textureSampleLevel(near_map, clamp_, at + r * 0.15 / REACH * 0.5 * vec2<f32>(cos(a), sin(a)), 0.0).r)) * (1.25 - r) ;
  }
  return sum / 15.0;
}

struct Seat { at: vec3<f32>, n: vec3<f32>, h: vec4<f32> }

// study_32_seats.wgsl chose a limb and a place on it for each moth.
fn seat(id: u32, t: f32) -> Seat {
  let own = textureLoad(seats, vec2<u32>(id, 0u), 0);
  let s = on_limb(i32(own.x + 0.5), own.y, own.z, t);
  return Seat(s[0], s[1], vec4<f32>(hash4(id, 91u).xyz, own.w));
}

struct Moth {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) at: vec3<f32>,
  @location(2) n: vec3<f32>,
  @location(3) @interpolate(flat) h: vec4<f32>,
  @location(4) @interpolate(flat) body: vec4<f32>, // the way out of the body where it sits, and 1 while it sits
}

fn story() -> f32 { return u.u0.x; }

// Where a moth in the air is, this long after it left its seat. The same way, run back, brings one in.
fn flight(id: u32, age: f32, s: Seat) -> vec3<f32> {
  let h = hash4(id, 7u);
  let room = room_frame();
  let to = normalize(s.n * 0.8 + room.right * (-0.7 + 0.5 * h.w) + vec3<f32>(0.0, 0.75, 0.0) + (h.xyz - 0.5) * 0.9);
  let turn_ = age * (2.2 + 2.0 * s.h.z) + s.h.x * BM_TAU;
  return to * age * age / (age + 0.55) * (0.55 + 0.5 * s.h.y)
    + vec3<f32>(cos(turn_), 0.6 * sin(turn_ * 1.7), sin(turn_)) * 0.10 * smoothstep(0.0, 1.0, age);
}

// Three quads: a wing on each side, then the body. uv.x runs from the body to the tip.
fn moth_at(vid: u32, id: u32) -> Moth {
  let t = story();
  let s = seat(id, t);
  let own = hash4(id, 5u);
  let quad = vid / 6u;
  let k = vid % 6u;
  let c = vec2<f32>(select(0.0, 1.0, k == 1u || k == 2u || k == 4u), select(0.0, 1.0, k == 2u || k == 4u || k == 5u));
  var o: Moth;
  o.h = s.h;
  // Seconds since this one let go. The last leave as the next round begins. A few leave before the
  // rest, and a few come in late.
  let now = select(t, t + STORY, t < 8.0);
  let kind = hash4(id, 13u);
  var leaves = LEAVE + 0.9 * s.h.x + 0.7 * max(1.0 - s.at.y, 0.0);
  if (kind.x < 0.035) { leaves = 22.4 + 3.2 * kind.y; }
  let lands = select(0.0, 22.6 + 2.6 * kind.y, kind.x > 0.965);
  let gone = max(now - leaves, 0.0);
  let away = max(gone, max(lands - now, 0.0));
  // Most are small. A few are twice the size.
  var size = 0.0135 + 0.0050 * s.h.y + 0.014 * pow(s.h.y, 10.0);
  size *= select(smoothstep(9.0 + 4.0 * s.h.z, 12.0 + 4.0 * s.h.z, now), smoothstep(3.0, 1.6, lands - now), lands > 0.0);
  size *= 1.0 - smoothstep(3.0, 4.0, gone);
  if (s.h.w < 0.5) { size = 0.0; }
  // Heads point up and to one side. Each sits a little off the body and shifts its feet now and then.
  let step_ = floor(t * 0.7 + own.w * 9.0);
  let shift = smoothstep(0.90, 1.0, fract(t * 0.7 + own.w * 9.0));
  let look = mix(hash4(id, 40u + u32(step_)).x, hash4(id, 41u + u32(step_)).x, shift) - 0.5;
  var fwd = vec3<f32>(0.0, 1.0, 0.0) + (own.xyz - 0.5) * 1.1;
  var n = normalize(s.n + (hash4(id, 9u).xyz - 0.5) * 0.30);
  // Under the veil they sit flat. The hem goes up past them one by one.
  let bare = smoothstep(-0.05, 0.20, HEAD.y + risen(t) - 1.35 - s.at.y) * step(LIFT.x, t);
  var at = s.at + s.n * size * mix(-0.25, 0.35, bare);
  // Wings stand up from the body at rest. In the one breath they are seen they open together, from the head down.
  let wave = breath(t - 0.35 * (1.1 - s.at.y)) * smoothstep(21.5, 22.5, t) * smoothstep(26.6, 25.8, t);
  let beat = 0.10 * sin(BM_TAU * (t * 6.0 / 28.0 * floor(3.0 + 5.0 * own.y) + own.z));
  var lift = 0.36 + 0.75 * s.h.z * s.h.z * s.h.z + beat - 0.36 * wave;
  lift = max(lift, 0.04) * mix(0.15, 1.0, bare);
  if (away > 0.0) {
    let ahead = flight(id, away + 0.03, s) - flight(id, away, s);
    let air = smoothstep(0.0, 0.4, away);
    at += flight(id, away, s);
    fwd = normalize(mix(normalize(fwd), normalize(ahead * select(1.0, -1.0, gone == 0.0) + vec3<f32>(0.0, 1e-4, 0.0)), air));
    n = normalize(mix(n, normalize(vec3<f32>(own.x - 0.5, 0.9, own.y - 0.5)), air));
    lift = mix(lift, BEAT_MID + BEAT * sin(BM_TAU * (away * (8.0 + 3.0 * s.h.y) + s.h.z)), smoothstep(0.0, 0.15, away));
  }
  fwd = normalize(fwd - n * dot(fwd, n) + vec3<f32>(1e-4, 0.0, 0.0));
  let aside = cross(fwd, n);
  fwd = normalize(fwd + aside * look * 0.9 * step(away, 0.0));
  let side = cross(fwd, n);
  var p = vec3<f32>(0.0);
  if (quad < 2u) {
    let m = f32(quad) * 2.0 - 1.0;
    let out = side * m * cos(lift) + n * sin(lift);
    p = out * c.x * size * 1.55 + fwd * (c.y * 2.0 - 1.15) * size;
    o.n = normalize(n * cos(lift) - side * m * sin(lift));
    o.uv = c;
  } else {
    p = side * (c.x - 0.5) * size * 0.46 + fwd * (c.y * 1.7 - 0.95) * size + n * size * 0.10;
    o.n = n;
    o.uv = vec2<f32>(c.x + 2.0, c.y);
  }
  o.at = at + p;
  o.body = vec4<f32>(s.n, 1.0 - smoothstep(0.0, 0.5, away));
  return o;
}

// The outline of a wing or the body: above 0 inside. The fore wing sweeps back from the head to a
// point; the hind wing is round, and a notch parts the two.
fn moth_shape(uv: vec2<f32>) -> f32 {
  if (uv.x > 1.5) {
    let y = uv.y;
    let wide = 0.50 * sqrt(clamp(y / 0.22, 0.0, 1.0)) * mix(0.62, 1.0, smoothstep(0.50, 0.66, y)) * sqrt(clamp((1.0 - y) / 0.12, 0.0, 1.0));
    return wide - abs(uv.x - 2.5);
  }
  let top = 0.72 + 0.26 * sqrt(max(uv.x, 0.0)) - 0.10 * uv.x * uv.x;
  let under = 0.42 + 0.33 * uv.x * uv.x;
  let fore = min(min(top - uv.y, uv.y - under), (1.0 - uv.x) * 1.2 + 0.25 * (uv.y - 0.75));
  let q = (uv - vec2<f32>(0.20, 0.36)) / vec2<f32>(0.50, 0.34);
  let hind = (1.0 - length(q)) * 0.34;
  return max(fore, hind);
}

@vertex fn vs_moth(@builtin(vertex_index) vid: u32, @builtin(instance_index) id: u32) -> Moth {
  var o = moth_at(vid, id);
  o.pos = to_screen(o.at);
  return o;
}
@vertex fn vs_moth_sun(@builtin(vertex_index) vid: u32, @builtin(instance_index) id: u32) -> Moth {
  var o = moth_at(vid, id);
  let q = to_sun(o.at);
  o.pos = vec4<f32>(q.xy, clamp(q.z, 0.0, 1.0), 1.0);
  return o;
}
@vertex fn vs_moth_near(@builtin(vertex_index) vid: u32, @builtin(instance_index) id: u32) -> Moth {
  var o = moth_at(vid, id);
  o.pos = from_above(o.at);
  return o;
}
@fragment fn fs_moth_near(in: Moth) -> @location(0) vec4<f32> { return vec4<f32>(low(in.at.y)); }
@fragment fn fs_moth_sun(in: Moth) -> @location(0) vec4<f32> {
  if (moth_shape(in.uv) < 0.0) { discard; }
  return slab(in.pos.z, 1.6);
}
struct Covered { @location(0) colour: vec4<f32>, @builtin(sample_mask) mask: u32 }
@fragment fn fs_moth(in: Moth) -> Covered {
  // The share of the pixel inside the outline picks how many of its four samples are kept.
  let edge = moth_shape(in.uv);
  let share = clamp(0.5 + edge / max(fwidth(edge), 1e-5), 0.0, 1.0);
  let mask = array<u32, 5>(0u, 1u, 9u, 11u, 15u)[u32(share * 4.0 + 0.5)];
  if (mask == 0u) { discard; }
  let l = sun_dir();
  let f = camera();
  let v = normalize(eye_at(f) - in.at);
  var n = normalize(in.n);
  n = select(-n, n, dot(n, v) > 0.0);
  // Seated moths take most of their light from the way the body faces, so that the body shows.
  n = normalize(mix(n, in.body.xyz, 0.72 * in.body.w));
  let nl = dot(n, l);
  var c = mix(vec3<f32>(0.24, 0.215, 0.185), vec3<f32>(0.62, 0.585, 0.53), in.h.x * in.h.x);
  if (in.uv.x < 1.5) {
    // Two wavy bands across the wing, dark at the root, with a pale fringe.
    let y = in.uv.y;
    let x = in.uv.x + 0.05 * sin(y * 13.0 + in.h.y * 6.0);
    c *= 1.0 - 0.32 * smoothstep(0.09, 0.02, abs(x - 0.42)) - 0.26 * smoothstep(0.09, 0.02, abs(x - 0.72));
    c *= mix(0.42, 1.0, smoothstep(0.0, 0.40, in.uv.x));
    c *= mix(0.50, 1.0, smoothstep(0.0, 0.045, edge));
    // The fore wing lies over the hind one.
    c *= 1.0 - 0.45 * smoothstep(0.05, 0.0, abs(y - 0.42 - 0.33 * in.uv.x * in.uv.x)) * step(y, 0.42 + 0.33 * in.uv.x * in.uv.x);
  } else {
    // Fur at the shoulders, rings behind.
    c *= mix(0.26 + 0.10 * sin(in.uv.y * 70.0), 0.62, smoothstep(0.52, 0.62, in.uv.y)) * (1.0 - 0.7 * min(pow(abs(in.uv.x - 2.5) * 2.0, 2.0), 1.0));
  }
  let sun = SUN * window_light(in.at, 0.02) * cloth_before(in.at + l * 0.05, 0.010);
  let through = max(nl, 0.0) + 0.28 * max(-nl, 0.0);
  let col = c * (sun * through * 0.42 + AIR * (0.55 + 0.45 * n.y) + 0.6 * candle(in.at, n));
  // A moth in the air is blurred by its speed and lets some of the wall through. Without this the flock
  // flashes: hundreds of dark wings cross the bright wall many times a second. More light and a closer
  // view make each crossing stronger, so there it lets more through.
  let sits = in.body.w * in.body.w * in.body.w;
  let solid = mix(SOLID / pow(max(u.u1.y, 1.0) * max(u.u1.z, 1.0), 0.9), 1.0, sits);
  return Covered(vec4<f32>(col * solid, solid), mask);
}

// The room -------------------------------------------------------------------------------

struct VsOut { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };
@vertex fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  let xy = vec2<f32>(f32((vid << 1u) & 2u), f32(vid & 2u));
  return VsOut(vec4<f32>(xy * 2.0 - 1.0, 0.0, 1.0), xy);
}

// Height of the plaster.
fn plaster(q: vec2<f32>) -> f32 {
  let w = q + 0.12 * vec2<f32>(bm_vnoise(q * 2.3), bm_vnoise(q * 2.1 + 9.0));
  return 0.9 * bm_vnoise(w * vec2<f32>(2.1, 2.8)) + 0.30 * bm_vnoise(w * vec2<f32>(6.0, 4.6) + 4.0) + 0.07 * bm_vnoise(q * 46.0) + 0.04 * bm_vnoise(q * 95.0);
}

// Colour of the wall or the floor, and the distance to it.
fn room(o: vec3<f32>, d: vec3<f32>) -> vec4<f32> {
  let f = room_frame();
  let floor_ = -o.y / min(d.y, -1e-4);
  let wall = (WALL - dot(o, f.back)) / min(dot(d, f.back), -1e-4);
  let l = sun_dir();
  if (wall < floor_) {
    let p = o + d * wall;
    let q = vec2<f32>(dot(p, f.right), p.y);
    let stain = bm_fbm4(q * vec2<f32>(1.3, 0.8) + 3.0);
    // Old plaster: trowel marks in low relief, lit along the wall from the window, and fine pits.
    let e = 0.012;
    let slope = plaster(q + vec2<f32>(e, 0.0)) - plaster(q - vec2<f32>(e, 0.0));
    let c = vec3<f32>(0.34, 0.325, 0.305) * (0.88 + 0.13 * stain) * (1.0 + clamp(slope * 0.75, -0.10, 0.10));
    let near = exp(-max(q.x + 1.7, 0.0) * 0.85) * (0.35 + 0.65 * exp(-pow((q.y - 1.7) / 1.9, 2.0)));
    let sun = SUN * window_light(p, 0.03) * cloth_before(p, 0.05) * max(dot(f.back, l), 0.0);
    let low = mix(0.62, 1.0, smoothstep(0.0, 0.7, q.y));
    let skirt = 1.0 - 0.45 * smoothstep(0.012, 0.0, abs(q.y - 0.16)) - 0.25 * smoothstep(0.03, 0.0, q.y);
    return vec4<f32>(c * (AIR * 0.22 + vec3<f32>(1.80, 1.86, 1.92) * near) * low * skirt + c * sun * 0.3 + c * candle(p, f.back), wall);
  }
  let p = o + d * floor_;
  let q = vec2<f32>(dot(p, f.right), dot(p, f.back));
  let board = floor(q.x / 0.17);
  let own = bm_hash21(vec2<f32>(board, 3.0));
  // Grain runs along each board and bends round a knot here and there. Feet have worn the middles pale.
  let along = q.y + own * 37.0;
  let bent = q.x + 0.012 * (bm_vnoise(vec2<f32>(q.x * 9.0 + own * 20.0, along * 0.9)) - 0.5) * 1.6;
  let grain = 0.55 * bm_vnoise(vec2<f32>(bent * 85.0, along * 1.6)) + 0.45 * bm_vnoise(vec2<f32>(bent * 230.0, along * 5.0 + 7.0));
  let vein = smoothstep(0.62, 0.80, bm_vnoise(vec2<f32>(bent * 150.0, along * 0.9 + 3.0)));
  let worn = bm_fbm4(q * vec2<f32>(2.2, 1.3) + 11.0);
  let scratch = smoothstep(0.90, 0.97, bm_vnoise(vec2<f32>((q.x + q.y * 0.35) * 160.0, (q.y - q.x * 0.35) * 5.0))) * worn;
  let near_gap = abs(fract(q.x / 0.17 + 0.5) - 0.5) * 0.17;
  let gap = smoothstep(0.0045, 0.0015, near_gap + 0.0012 * grain);
  let c = vec3<f32>(0.175, 0.162, 0.146) * (0.62 + 0.30 * own + 0.24 * grain + 0.40 * worn) * (1.0 - 0.14 * vein) * (1.0 + 0.30 * scratch)
    * (1.0 - 0.30 * smoothstep(0.020, 0.004, near_gap)) * (1.0 - 0.75 * gap);
  let sun = SUN * window_light(p, 0.02) * cloth_before(p, 0.030) * l.y;
  let near = exp(-max(q.x + 1.6, 0.0) * 0.55);
  let touch_ = clamp(contact(p), 0.0, 1.0);
  let shade_ = 1.0 - 0.88 * touch_;
  let r = reflect(d, vec3<f32>(0.0, 1.0, 0.0));
  let gloss = 0.05 + 0.45 * pow(1.0 - max(-d.y, 0.0), 5.0);
  return vec4<f32>(c * (sun * 0.42 * (1.0 - 0.55 * touch_) + (AIR * 0.6 + 0.80 * near) * shade_ + candle(p, vec3<f32>(0.0, 1.0, 0.0)) * shade_) + seen(r) * gloss * 0.10 * (0.4 + 0.5 * grain + 0.5 * worn) * shade_, floor_);
}

@fragment fn fs_room(in: VsOut) -> @location(0) vec4<f32> {
  let f = camera();
  let o = eye_at(f);
  let d = ray_at(in.uv * 2.0 - 1.0);
  let at = vec2<f32>(in.uv.x, 1.0 - in.uv.y);
  let ground = room(o, d);
  var col = ground.rgb;
  let front = textureSampleLevel(front_layer, clamp_, at, 0.0);
  let all = textureSampleLevel(all_layers, clamp_, at, 0.0);
  let moth = textureSampleLevel(moth_layer, clamp_, at, 0.0);
  let past = textureSampleLevel(dim_layer, clamp_, at, 0.0).r;
  // Moths sit inside the veil, with about half of it in front of them.
  col = col * past * (1.0 - moth.a) + moth.rgb * sqrt(past);
  col += front.rgb + max(all.rgb - front.rgb, vec3<f32>(0.0)) * (1.0 - front.a) * 0.6;
  // Light hangs in the air of the room, and dust in the light.
  var haze = 0.0;
  let jitter = bm_hash21(in.pos.xy);
  for (var i = 0; i < 14; i++) {
    let p = o + d * mix(2.6, min(ground.a, 8.0), (f32(i) + jitter) / 14.0);
    haze += window_light(p, 0.05) * cloth_before(p, 0.02);
  }
  col += vec3<f32>(0.88, 0.93, 1.0) * haze / 14.0 * 0.045;
  // Dust, in four sheets across the room: soft, slow, and seen only where the light passes. Each sheet
  // drifts by whole cells in one round, and repeats after eight.
  for (var i = 0; i < 4; i++) {
    let deep = 3.2 + 0.75 * f32(i);
    let p = o + d * deep;
    if (deep > ground.a) { break; }
    let cell = 0.20;
    let w = BM_TAU * u.u0.x / STORY;
    let q = vec2<f32>(dot(p, f.right), p.y) / cell + f32(i) * 7.3 + 0.35 * vec2<f32>(sin(w + f32(i)), cos(w * 2.0 + f32(i)));
    let id = floor(q);
    let h = bm_hash22(id + f32(i) * 3.1);
    let far = length(q - id - 0.25 - 0.5 * h) * cell;
    let wide = 0.0035 + 0.0045 * h.x;
    let lit = window_light(p, 0.10) * cloth_before(p, 0.03);
    col += vec3<f32>(0.80, 0.78, 0.72) * exp(-far * far / (wide * wide)) * lit * lit * step(0.62, bm_hash21(id + 7.7 + f32(i))) * 0.10
      * (0.5 + 0.5 * sin(w * floor(2.0 + 4.0 * h.y) + h.x * 40.0)) * past * (1.0 - moth.a);
  }
  return vec4<f32>(max(col, vec3<f32>(0.0)) * u.u1.y, 1.0);
}
