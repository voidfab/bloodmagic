// SPDX-License-Identifier: MIT
// Study 35, Monolith Tear. A piece of the sky stands on a salt flat and still shows the hour it broke off.
// It rises and shuts the hole it left, and its blue runs out over the whole sky. Then the grey closes in,
// a crack runs round it, and it drops. The times and the outline come from Blood.

struct StageUniforms {
  u0: vec4<f32>, // seconds, width, height, density
  u1: vec4<f32>, // speed, light, closeness, study
  u2: vec4<f32>,
  u3: vec4<f32>,
}
@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var sky_now: texture_2d<f32>;
@group(0) @binding(3) var sky_then: texture_2d<f32>;
@group(0) @binding(4) var breaks: texture_2d<f32>;
@group(0) @binding(5) var salt_sun: texture_2d<f32>;
@group(0) @binding(6) var salt_shade: texture_2d<f32>;
@group(0) @binding(7) var front: texture_2d<f32>;
@group(0) @binding(8) var day_salt: texture_2d<f32>;
@group(0) @binding(9) var day_front: texture_2d<f32>;
@group(0) @binding(10) var dust: texture_2d<f32>;

// Seconds into the loop.
var<private> clock: f32 = 0.0;
fn open_() -> bool { return clock < SHUT || clock > DROP; }

fn landed() -> f32 { return clock - LAND; }

fn now_(p: vec2<f32>) -> vec3<f32> { return textureSampleLevel(sky_now, smp, on_shell(p), 0.0).rgb; }

fn then_(p: vec2<f32>) -> vec3<f32> { return textureSampleLevel(sky_then, smp, on_shell(p), 0.0).rgb; }

// The haze over the far salt.
fn fog_() -> vec3<f32> { return now_(vec2<f32>(0.0, 8.3)); }

// The torn edge of sheet k: four sheets to a texel, in tiles, four across.
fn edge(p: vec2<f32>, k: i32) -> f32 {
  let t = clamp(p / ROOM * 0.5 + 0.5, vec2<f32>(0.0014), vec2<f32>(0.9986));
  let n = k >> 2u;
  return textureSampleLevel(breaks, smp, (vec2<f32>(f32(n & 3), f32(n >> 2u)) + t) / vec2<f32>(4.0, 2.0), 0.0)[k & 3];
}
struct Hit { t: f32, q: vec3<f32>, bed: i32, side: bool }
// c is where a ray starts and e its way, in the space of the break: x and y across it, z the depth.
// keep is 1 for the piece and -1 for what it left behind.
fn through(c: vec3<f32>, e: vec3<f32>, keep: f32) -> Hit {
  for (var k = 0; k < BEDS; k++) {
    let a = (bed_at(k) - c.z) / e.z;
    let b = (bed_at(k + 1) - c.z) / e.z;
    if (edge(c.xy + e.xy * a, k) * keep < 0.0) { return Hit(a, c + e * a, k, false); }
    for (var i = 1; i <= 3; i++) {
      let t = mix(a, b, f32(i) / 3.0);
      if (edge(c.xy + e.xy * t, k) * keep < 0.0) {
        var lo = mix(a, b, f32(i - 1) / 3.0);
        var hi = t;
        for (var m = 0; m < 5; m++) {
          let x = 0.5 * (lo + hi);
          if (edge(c.xy + e.xy * x, k) * keep < 0.0) { hi = x; } else { lo = x; }
        }
        return Hit(hi, c + e * hi, k, true);
      }
    }
  }
  return Hit(-1.0, vec3<f32>(0.0), 0, false);
}

fn side_way(p: vec2<f32>, k: i32) -> vec2<f32> {
  let e = 0.05;
  return normalize(vec2<f32>(edge(p + vec2<f32>(e, 0.0), k) - edge(p - vec2<f32>(e, 0.0), k), edge(p + vec2<f32>(0.0, e),
      k) - edge(p - vec2<f32>(0.0, e), k)) + 1e-6);
}

struct Slab { at: vec3<f32>, a: f32, yaw: f32, fit: f32 }

fn slab() -> Slab {
  let t = clock;
  let low = REST + vec3<f32>(0.0, 0.0, HALFS.z);
  if (t <= LIFT || t >= LAND + 0.3) { return Slab(low, -0.030, REST_YAW, 0.0); }
  if (t < SHUT) {
    let x = (t - LIFT) / (SHUT - LIFT);
    let k = x * x * x * (x * (x * 6.0 - 15.0) + 10.0);
    return Slab(mix(low, HOLE, k) + vec3<f32>(0.0, 0.0, 18.0 * k * (1.0 - k)), -0.030 * (1.0 - k), REST_YAW * (1.0 - k), k);
  }
  if (t <= DROP) { return Slab(HOLE, 0.0, 0.0, 1.0); }
  // Out of its place first, slow and grinding. Then it only falls, and stands where it lands.
  let a = t - DROP;
  let y = clamp((a - 0.7) / 1.6, 0.0, 1.0);
  let f = select(0.4 * (a / 0.7) * (a / 0.7), 0.4 + 0.6 * (1.0 - (1.0 - y) * (1.0 - y) * (1.0 - y)), a > 0.7);
  let b = max(a - FREE, 0.0);
  let e = min(a / (LAND - DROP), 1.0);
  let set_ = sm(0.0, 0.22, t - LAND);
  return Slab(vec3<f32>(mix(HOLE.x, low.x, e * e), max(HOLE.y - SINK * (low.z - HOLE.z) * f - 4.9 * b * b, low.y + TILT * (1.0 - set_)),
      mix(HOLE.z, low.z, f)), mix(0.040 * e * e, -0.030, set_), REST_YAW * e, 1.0 - min(a * 1.2, 1.0));
}

fn into(v: vec3<f32>, s: Slab) -> vec3<f32> {
  let r = turn(v.xz, s.yaw);
  let t = turn(vec2<f32>(r.x, v.y), -s.a);
  return vec3<f32>(t, -r.y);
}

fn outof(v: vec3<f32>, s: Slab) -> vec3<f32> {
  let t = turn(v.xy, s.a);
  let r = turn(vec2<f32>(t.x, -v.z), -s.yaw);
  return vec3<f32>(r.x, t.y, r.y);
}
// The edge is near enough a distance for one ray through nine sheets to give the soft rim of the shadow.
fn sunlit(p: vec3<f32>, s: Slab) -> f32 {
  let c = into(p - s.at, s);
  let e = into(normalize(SUN), s);
  var o = 1e3;
  for (var i = 0; i < 9; i++) {
    let t = (HALFS.z * 0.25 * f32(i) - c.z) / e.z;
    if (t < 0.0) { continue; }
    let q = c.xy + e.xy * t;
    let w = 0.03 + t * 0.011;
    // Beyond the stored edge the way back to it counts too: near edge-on to the sun the ray lands far outside.
    let kept = clamp(q, -ROOM, ROOM);
    o = min(o, (edge(kept, i * 3) + length(q - kept)) / w);
  }
  return sm(-1.0, 1.0, o);
}
// Behind the sky. Part of something, much too near to be seen whole: skin or bark or rock, and folds.
fn folds(p: vec2<f32>) -> f32 {
  let w = vec2<f32>(fbm(p * 0.055 + 3.0, 4), fbm(p * 0.055 + 21.0, 4)) - 0.5;
  let q = p + w * 17.0;
  let long = turn(q, 0.62);
  let a = 1.0 - abs(2.0 * fbm(long * vec2<f32>(0.10, 0.030) + 5.0, 3) - 0.94) * 2.0;
  let b = 1.0 - abs(2.0 * fbm(long * vec2<f32>(0.62, 0.12) + w * 5.0, 4) - 0.94);
  let c = abs(n2(long * vec2<f32>(5.2, 0.8) + w * 21.0) - 0.5);
  let pores = sm(0.22, 0.05, length(fract(q * 1.9 + w * 3.0) - 0.5 - 0.5 * (h22(floor(q * 1.9 + w * 3.0)) - 0.5))) * step(0.55,
      h2(floor(q * 1.9 + w * 3.0) + 5.0));
  return 3.4 * a * a + 1.0 * b * b + 0.17 * c + 0.12 * fbm(q * 3.1, 4) - 0.10 * pores;
}
fn behind(d: vec3<f32>) -> vec3<f32> {
  let p = d.xy / -d.z * 96.0 + vec2<f32>(0.0, 2.4 * fract((clock - DROP) / LOOP + 1.0));
  let e = 0.05;
  let h = folds(p);
  let n = normalize(vec3<f32>(h - folds(p + vec2<f32>(e, 0.0)), h - folds(p + vec2<f32>(0.0, e)), e * 1.5));
  let cold = pow(max(dot(n, normalize(vec3<f32>(-0.72, 0.62, 0.22))), 0.0), 1.6);
  let wet = pow(max(dot(n, normalize(vec3<f32>(-0.45, 0.50, 0.74))), 0.0), 38.0);
  let deep = sm(0.3, 3.6, h);
  let fall = sm(82.0, 52.0, p.y + 0.35 * p.x) * 0.75 + 0.25;
  var c = (vec3<f32>(0.066, 0.082, 0.088) * cold + vec3<f32>(0.075, 0.095, 0.10) * wet) * (0.12 + 0.88 * deep) * fall + vec3<f32>(0.0012,
      0.0016, 0.0020);
  let gap = sm(1.05, 0.55, h + 0.03 * (p.y - 62.0) - 0.05 * p.x - 0.9); // where it lets some of the dark past
  let q = p * 2.6;
  let r = h22(floor(q) + 5.0);
  let m = pow(h2(floor(q) + 9.0), 60.0);
  let far = length(fract(q) - 0.2 - 0.6 * r);
  return mix(c, vec3<f32>(0.0010, 0.0013, 0.0021) + vec3<f32>(0.8, 0.9, 1.0) * m * exp(-far * far * 520.0), gap);
}

// Shut, the clear hour runs out from the seam over all the sky, stays for a breath, and draws in again until
// only the piece has it. That is where the crack comes.
fn reach_() -> f32 { return 84.0 * pow(sm(SHUT + 0.4, SHUT + 7.8, clock), 1.7) * (1.0 - sm(BACK, CRACK - 1.0, clock)); }
fn cleared(hp: vec2<f32>) -> f32 {
  if (open_()) { return 0.0; }
  let far = length(max(abs(hp) - HALFS.xy + 0.4, vec2<f32>(0.0)));
  var o = far;
  if (all(abs(hp) < ROOM)) { o = mix(edge(hp, 0), far, sm(1.0, 2.2, far)); }
  let r = reach_();
  o = mix(o, length(hp * vec2<f32>(1.0, 0.72)) - 7.0, sm(2.0, 14.0, far) * 0.75);
  // It takes the clouds one by one: bright ones early, each as a whole, some at once and some slowly.
  var lum = 0.0;
  for (var i = 0; i < 7; i++) {
    let a = f32(i) * 2.4;
    lum += textureSampleLevel(sky_now, smp, on_shell(hp + HOLE.xy + vec2<f32>(cos(a), sin(a)) * 0.62 * sqrt(f32(i))), 0.0).g / 7.0;
  }
  let b = vec2<f32>(fbm(hp * 0.06 + 3.0, 3), fbm(hp * 0.06 + 23.0, 3)) - 0.44;
  let w = fbm(hp * 0.10 + b * 3.0 + 9.0, 5) - 0.48;
  let wide = 0.04 + r * mix(0.26, 0.75, sm(0.30, 0.62, n2(hp * 0.13 + b * 4.0)));
  return sm(wide, -wide * 0.6, o - r + (w * 3.0 + (0.44 - lum) * 2.2) * min(r + 3.0 * sm(0.0, 1.5, r), 20.0) * sm(0.0, 2.5, far));
}
// The baked layers below the horizon hold the last 448 of 2560 rows.
fn below(px: vec2<f32>) -> vec2<f32> {
  return vec2<f32>(px.x / size.x, clamp((px.y / size.y - 0.825) / 0.175, 0.002, 0.998));
}
fn pit(p: vec2<f32>, g: f32) -> f32 {
  let r = turn(p - REST.xz, REST_YAW);
  return max(abs(r.x) - HALFS.x - 0.9 * g, max(r.y - HALFS.z - 0.5 * g, -r.y - HALFS.z - 4.6 * g)) + (1.0 - g) * 1.3 + (tri(p * 0.32
      + 5.0) - 0.5) * 3.2 * g + (tri(p * 0.9) - 0.5) * 1.3 + (tri(p * 3.1) - 0.5) * 0.35;
}
// The place it stood stays open: a broken rim, a wall of wet beds, and a floor too dark to be sure of.
fn opened(c: vec3<f32>, d: vec3<f32>, g: f32, warm: f32) -> vec3<f32> {
  let p = EYE - d * (EYE.y / d.y);
  let r = pit(p.xz, g);
  if (r > 0.0) { return c * (1.0 + (tri(p.xz * 1.6 + 3.0) - 0.45) * 1.3 * sm(0.9, 0.0, r) * g); }
  let l = d / -d.y;
  var q = p;
  var wall = 0.0;
  for (var i = 1; i <= 10; i++) {
    q = p + l * (f32(i) * 0.20);
    if (pit(q.xz, g) > 0.0) { wall = 1.0; break; }
  }
  let deep = -q.y;
  let bed = floor(deep * 6.0 + 0.8 * tri(q.xz * 1.4));
  let m = mix(vec3<f32>(0.52, 0.49, 0.45), vec3<f32>(0.15, 0.125, 0.105), sm(0.10, 0.45, deep)) * (0.65 + 0.6 * h2(vec2<f32>(bed, 3.0)));
  let across = (q.x - REST.x) / (HALFS.x + 1.0);
  let sun = mix(sm(0.2, 0.9, across + 0.1), sm(0.2, 0.9, 0.1 - across), warm) * exp(-deep * 1.1);
  let in_ = m * (ABOVE * exp(-deep * 0.9) + SUNNY * 0.5 * sun) * wall + vec3<f32>(0.010, 0.010, 0.011) * (1.0 - wall);
  return mix(c, in_, sm(0.0, -0.03, r));
}
fn ground(px: vec2<f32>, d: vec3<f32>, s: Slab) -> vec3<f32> {
  let uv = below(px);
  let a = textureSampleLevel(salt_sun, smp, uv, 0.0).rgb;
  let b = textureSampleLevel(salt_shade, smp, uv, 0.0).rgb;
  let day = textureSampleLevel(day_salt, smp, uv, 0.0).rgb;
  let warm = cleared((EYE + d * ((HOLE.z - EYE.z) / d.z)).xy - HOLE.xy);
  if (d.y > -0.002) { return mix(b, day, warm); }
  let t = -EYE.y / d.y;
  let p = EYE + d * t;
  let ft = foot(p.xz);
  let ao = 1.0 - 0.7 * exp(-max(ft, 0.0) * 0.7 - max(s.at.y - REST.y, 0.0) * 0.25);
  var c = mix(a * select(1.0, sunlit(p, s), open_()) + b * ao, day, warm);
  let l = landed();
  if (l > 0.0) {
    c *= 1.0 - 0.42 * sm(0.0, 0.9, cloud(vec3<f32>(p.x - 1.3, 0.5, p.z - 0.3), l)) * exp(-l * 0.25) * sm(6.5, 3.4, l);
  }
  // The far rim is almost edge on, so the opening is looked up four times down the pixel.
  let g = sm(LIFT + 0.1, LIFT + 1.5, clock) * (1.0 - sm(0.0, 0.5, landed()));
  if (g > 0.0 && ft < 8.0) {
    var o = vec3<f32>(0.0);
    for (var i = 0; i < 4; i++) { o += opened(c, way(px + vec2<f32>(0.0, (f32(i) - 1.5) * 0.25)), g, warm) * 0.25; }
    c = o;
  }
  return c;
}
// Someone the ground let go of. They go up through the hole well before the piece gets there.
fn riser() -> vec3<f32> {
  let k = sm(LIFT - 0.5, GONE, clock) * (1.0 - sm(DROP + DRAWN.x, DROP + DRAWN.y, clock));
  return mix(NEAR, FAR, k) + vec3<f32>(0.0, 0.12 * sin(clock * 0.40977), 0.0);
}
struct Seen { c: vec3<f32>, a: f32 }
fn solid(d: vec3<f32>, s: Slab, dark: vec3<f32>, fog: vec3<f32>) -> Seen {
  let L = normalize(SUN);
  let hp = (EYE + d * ((HOLE.z - EYE.z) / d.z)).xy - HOLE.xy;
  var o = Seen(vec3<f32>(0.0), 0.0);
  let open = open_() && all(abs(hp) < ROOM) && edge(hp, 0) < 0.0;
  if (open) {
    o.a = 1.0;
    let e = d / -d.z;
    let h = through(vec3<f32>(hp, 0.0), vec3<f32>(e.xy, 1.0), -1.0);
    if (h.t < 0.0) { o.c = dark; } else {
      let g = -side_way(h.q.xy, h.bed);
      let n = select(vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(g, 0.0), h.side);
      let near = select(0.35 + 0.65 * sm(0.0, 0.30, -edge(h.q.xy, max(h.bed - 1, 0))), 0.75, h.side);
      let gone = exp(-h.q.z * 0.62);
      o.c = stuff(h.q, h.bed) * (SUNNY * max(dot(n, L), 0.0) * exp(-h.q.z * 1.1) + (ABOVE * (0.5 + 0.5 * n.y) + vec3<f32>(0.36, 0.33,
          0.29) * (0.5 - 0.5 * n.y) + ABOVE * 0.5 * max(n.z, 0.0)) * gone * near);
    }
  }
  let co = into(EYE - s.at, s);
  let e = into(d, s);
  let a = (vec3<f32>(-ROOM, 0.0) - co) / e;
  let b = (vec3<f32>(ROOM, 2.0 * HALFS.z) - co) / e;
  let lo = min(a, b);
  let hi = max(a, b);
  if (max(lo.x, max(lo.y, lo.z)) > min(hi.x, min(hi.y, hi.z)) || !open_()) { return o; }
  let h = through(co, e, 1.0);
  let w = EYE + d * h.t;
  if (h.t > 0.0 && w.y > -0.02 && (w.z > HOLE.z - 0.02 || open)) {
    o.a = 1.0;
    if (h.bed == 0 && !h.side) {
      let at = h.q.xy + HOLE.xy;
      let craze = sm(0.006, 0.0, abs(tri(h.q.xy * 0.42 + 40.0) - 0.5)) * sm(-1.7, -0.1, edge(h.q.xy, 0)) * sm(0.50, 0.62, n2(h.q.xy * 0.5 + 9.0));
      o.c = then_(at) * (1.0 - 0.17 * craze * (1.0 - s.fit));
    }
    else {
      let g = side_way(h.q.xy, h.bed);
      let n = outof(select(vec3<f32>(0.0, 0.0, -1.0), vec3<f32>(g, 0.0), h.side), s);
      let near = select(0.40 + 0.60 * sm(0.0, 0.30, edge(h.q.xy, max(h.bed - 1, 0))), 0.55 + 0.45 * h2(vec2<f32>(f32(h.bed), 3.0)), h.side);
      o.c = stuff(h.q, h.bed) * (SUNNY * max(dot(n, L), 0.0) * near + (ABOVE * (0.5 + 0.5 * n.y) + vec3<f32>(0.44, 0.41, 0.36)
          * (0.5 - 0.5 * n.y)) * near);
    }
    o.c = mix(fog, o.c, exp(-max(h.t - 40.0, 0.0) * 0.0021 * (1.0 - s.fit)));
  }
  return o;
}
// Fine powder let out of the seam. It has no edges: it thins as it goes down and is gone before the ground.
fn powder(c: vec3<f32>, hp: vec2<f32>, a: f32) -> vec3<f32> {
  let down = -hp.y - HALFS.y + 0.9;
  if (a > 8.0 || down < -1.0 || down > 40.0 || abs(hp.x) > 9.5) { return c; }
  let x = hp.x / (1.0 + 0.016 * down) - 0.02 * down;
  let fell = 6.0 * a / (1.0 + 0.10 * a);
  let w = vec2<f32>(fbm(vec2<f32>(x * 0.5, (down - fell) * 0.16), 3), fbm(vec2<f32>(x * 0.5 + 9.0, (down - fell) * 0.16), 3)) - 0.44;
  let from_ = sm(0.12, 0.62, n2(vec2<f32>(x * 0.62 + w.x * 1.4, 7.0)));
  let lump = sm(0.20, 0.80, fbm(vec2<f32>(x * 0.75, (down - fell) * 0.24) + w * 2.2, 5));
  let k = from_ * lump * sm(-1.0, 1.6, down) * sm(fell * 1.5 + 0.5, fell * 0.35, down) * sm(6.9, 4.6, abs(x)) * exp(-0.050 * down)
      * exp(-0.42 * a) * sm(0.0, 0.25, a);
  return mix(c, vec3<f32>(0.27, 0.26, 0.24), min(k * 2.6, 0.62));
}
fn n3(p: vec3<f32>) -> f32 {
  let i = floor(p.y);
  let f = p.y - i;
  let s = f * f * (3.0 - 2.0 * f);
  return mix(n2(p.xz + i * 17.3), n2(p.xz + (i + 1.0) * 17.3), s);
}
// What the landing drives out over the salt: a low ring that rolls away, slows and settles. x lies behind the piece, y before it.
fn front_at(l: f32) -> f32 { return 1.0 + 27.0 * (1.0 - exp(-l * 0.62)); }
struct Roll { back: vec2<f32>, fore: vec2<f32> }
fn cloud(p: vec3<f32>, l: f32) -> f32 {
  let f = foot(p.xz);
  let r = front_at(l);
  let high = (1.6 + 3.6 * (1.0 - exp(-l * 1.9))) * (0.55 + 0.9 * n2(p.xz * 0.13 + 3.0));
  let away = normalize(p.xz - REST.xz + 1e-3) * r;
  let q = vec3<f32>(p.x - away.x * 0.85, p.y * 1.25 - l * 0.5, p.z - away.y * 0.85);
  let b = 0.55 * n3(q * 0.55) + 0.28 * n3(q * 1.25 + 7.0) + 0.17 * n3(q * 2.7 + 3.0);
  let ring = sm(r + 0.6, r - 1.6, f) * mix(0.07, 1.0, sm(r - 4.0 - 1.2 * l, r - 1.2, f));
  return max(b * 2.7 - 0.72 - 0.80 * p.y / high, 0.0) * ring * sm(-0.3, 0.6, f);
}
fn rolling(px: vec2<f32>, d: vec3<f32>) -> Roll {
  var o = Roll(vec2<f32>(0.0), vec2<f32>(0.0));
  let l = landed();
  if (l <= 0.0 || d.y > 0.0 || d.y < -0.175) { return o; }
  let near = (5.6 - EYE.y) / d.y;
  let far = min(-EYE.y / d.y, 100.0);
  if (near > 98.0) { return o; }
  let n = 22;
  let step_ = (far - near) / f32(n);
  let j = h2(px);
  var T = 1.0;
  let k = 1.05 * exp(-l * 0.42) * sm(6.5, 3.4, l);
  for (var i = 0; i < n; i++) {
    let p = EYE + d * (near + (f32(i) + j) * step_);
    let r = cloud(p, l);
    if (r <= 0.0) { continue; }
    let a = 1.0 - exp(-r * k * step_);
    let lit = exp(-2.4 * (cloud(p + vec3<f32>(-0.55, 0.30, -0.12), l) + cloud(p + vec3<f32>(-1.5, 0.80, -0.30), l)));
    let v = vec2<f32>(lit * a * T, a * T);
    if (p.z < REST.z) { o.back += v; } else { o.fore += v; }
    T *= 1.0 - a;
  }
  return o;
}
fn dusted(c: vec3<f32>, v: vec2<f32>) -> vec3<f32> {
  return c * (1.0 - v.y) + vec3<f32>(0.215, 0.205, 0.195) * v.y + vec3<f32>(0.60, 0.53, 0.43) * v.x;
}
// Three marker flags. They hang, and stir when the ring goes by.
fn flags(c0: vec3<f32>, d: vec3<f32>, day: f32) -> vec3<f32> {
  var c = c0;
  let at = array<vec3<f32>, 3>(vec3<f32>(-9.6, 0.0, 5.0), vec3<f32>(7.4, 0.0, 7.6), vec3<f32>(14.6, 0.0, 6.0));
  for (var i = 0; i < 3; i++) {
    var p = card(d, at[i]);
    if (abs(p.x) > 0.9 || p.y < -0.1 || p.y > 1.4) { continue; }
    let f = foot(at[i].xz);
    let l = landed() + log(1.0 - (f - 1.0) / 27.0) / 0.62;
    let gust = sm(-0.1, 0.25, l) * exp(-max(l, 0.0) * 0.85);
    let way_ = sign(at[i].x - REST.x);
    p.x -= way_ * gust * 0.10 * p.y * p.y * (1.0 + 0.3 * sin(l * 17.0));
    c = mix(c, vec3<f32>(0.22), sm(0.040, 0.0, cap(p, vec2<f32>(0.0), vec2<f32>(0.0, 1.08), 0.010, 0.010)));
    let x = p.x * mix(1.0, way_, step(0.02, gust));
    if (x < 0.0) { continue; }
    let u_ = x / 0.42;
    let calm = 0.03 * sin(u_ * 5.0 - clock * 1.9122 + f32(i));
    let beat = 0.085 * u_ * sin(u_ * 7.0 - clock * 21.0);
    let mid = 0.93 - 0.16 * u_ * u_ * (1.0 - gust) + mix(calm * u_, beat, gust);
    let e = max(abs(p.y - mid) - 0.135 * (1.0 - 0.35 * u_), x - 0.42);
    let fold = 0.78 + 0.32 * cos(u_ * 6.0 - clock * mix(1.9122, 21.0, step(0.05, gust)) + f32(i));
    c = mix(c, vec3<f32>(0.90, 0.225, 0.045) * fold * mix(1.0, 0.92, day), sm(0.035, -0.02, e));
  }
  return c;
}
fn splinter_ink(p: vec2<f32>, r: vec2<f32>, size: f32, spin: f32) -> vec4<f32> {
  let q = turn(p, r.x * 6.28 + spin);
  let e = max(abs(q.y + 0.25 * q.x) * (1.6 + 2.2 * r.y), max(abs(q.x) * 0.8 + q.y * 0.5, abs(q.x) * 0.55 - q.y * 1.3)) - size;
  return vec4<f32>(vec3<f32>(0.10, 0.10, 0.105) + SUNNY * 0.07 * step(q.x, q.y * 0.3), sm(0.030, -0.030, e));
}
fn picture(px: vec2<f32>, roll: Roll) -> vec3<f32> {
  let d = way(px);
  let s = slab();
  let sh = EYE + d * ((HOLE.z - EYE.z) / d.z);
  let hp = sh.xy - HOLE.xy;
  var c: vec3<f32>;
  let day = cleared(hp);
  if (d.y < 0.0) { c = dusted(ground(px, d, s), roll.back); } else { c = mix(now_(sh.xy), then_(sh.xy), day); }
  let suit = vec3<f32>(0.105, 0.115, 0.120);
  let who = riser();
  let turned = 0.045;
  // Only where the hole or the piece can be is anything traced.
  let in_hole = open_() && all(abs(hp) < ROOM);
  var near = in_hole;
  let co = into(EYE - s.at, s);
  let e = into(d, s);
  let a = (vec3<f32>(-ROOM, 0.0) - co) / e;
  let b = (vec3<f32>(ROOM, 2.0 * HALFS.z) - co) / e;
  let lo = min(a, b);
  let hi = max(a, b);
  near = near || max(lo.x, max(lo.y, lo.z)) < min(hi.x, min(hi.y, hi.z));
  // What the break lets fall hangs behind the piece.
  if (clock > DROP) { c = powder(c, hp, clock - DROP); }
  if (near && open_()) {
    let fog = fog_();
    var dark = vec3<f32>(0.0);
    if (in_hole && edge(hp, 0) < 0.1) {
      dark = behind(d);
      if (who.z < HOLE.z) {
        let m = someone(turn(card(d, who), turned), 2, suit, 0.052);
        dark = mix(dark, m.rgb * mix(0.60, 0.13, sm(HOLE.z, -21.0, who.z)), m.a);
      }
    }
    var o = vec4<f32>(0.0);
    for (var i = 0; i < 4; i++) {
      let k = solid(way(px + array<vec2<f32>, 4>(vec2<f32>(-0.125, -0.375), vec2<f32>(0.375, -0.125), vec2<f32>(0.125, 0.375),
          vec2<f32>(-0.375, 0.125))[i]), s, dark, fog);
      o += vec4<f32>(k.c, 1.0) * k.a * 0.25;
    }
    c = c * (1.0 - o.a) + o.rgb;
  }
  if (who.z >= HOLE.z && open_()) {
    let q = card(d, who);
    if (abs(q.x) < 0.5 && abs(q.y - 0.9) < 1.2) { c = over(c, someone(turn(q, turned), 2, suit, 0.052)); }
  }
  // Shut. A line finer than a hair, in lengths that go one after another, and what it shook loose.
  let since = clock - SHUT;
  if (since >= 0.0 && clock < DROP + 0.4 && all(abs(hp) < ROOM)) {
    let e = abs(edge(hp, 0));
    let k = sm(0.0, 4.2, since + 2.4 * (n2(hp * 0.55 + 7.0) - 0.5));
    c *= 1.0 - 0.42 * sm(0.060, 0.0, e) * (1.0 - k) * sm(0.25, 0.6, n2(hp * 2.3) + 0.15);
    // The crack starts at one corner and goes both ways round.
    let x = clamp((clock - CRACK) / 1.5, 0.0, 1.0);
    if (x > 0.0) {
      var a = abs(atan2(hp.y, hp.x * 1.9) - 2.2);
      a = min(a, 6.28318 - a) / 3.14159;
      let to = 1.05 * x * (0.55 + 0.45 * x);
      let wide = (0.030 + 0.085 * sm(0.0, 0.5, to - a)) * (0.5 + n2(hp * 1.9));
      c *= 1.0 - 0.96 * sm(wide, wide * 0.35, e) * sm(to, to - 0.03, a) * sm(DROP + 0.4, DROP + 0.05, clock);
    }
  }
  if (since >= 0.0 && since < 8.0) {
    c *= 1.0 - 0.11 * sm(0.0, 0.08, since) * exp(-since * 2.0);
    c = powder(c, hp, since);
  }
  let moving = sm(LIFT, LIFT + 1.0, clock) * sm(SHUT, SHUT - 2.5, clock);
  if (abs(sh.x - 4.0) < 18.0 && d.y > 0.0 && open_()) {
    for (var j = 0; j < 40; j++) {
      let f = f32(j);
      let g = h22(vec2<f32>(f, 11.0));
      if (g.y > 0.30 + 0.70 * moving) { continue; }
      let r = h22(vec2<f32>(f, 3.0));
      let y = fract(g.x - clock / LOOP * floor(3.0 + 6.0 * r.y));
      let size = 0.035 + 0.22 * pow(g.x, 5.0);
      let show = sm(0.30 + 0.70 * moving, 0.25 + 0.65 * moving, g.y) * sm(DROP, DROP + 6.0, clock + select(0.0, LOOP, clock < DROP));
      let p = card(d, vec3<f32>(HOLE.x + (r.x - 0.5) * 15.0 + 4.0 * (1.0 - y), y * 40.0, -3.0 + 9.0 * r.y));
      if (dot(p, p) > size * size * 5.0) { continue; }
      c = mix(c, splinter_ink(p, r, size, clock * (r.y - 0.5)).rgb, splinter_ink(p, r, size, clock * (r.y - 0.5)).a * show);
    }
  }
  // Pieces of the rim that go down with it.
  let gone = clock - DROP;
  if (gone > 0.0 && gone < 4.2 && abs(hp.x) < 14.0) {
    for (var j = 0; j < 34; j++) {
      let r = h22(vec2<f32>(f32(j), 53.0));
      let g = h22(vec2<f32>(f32(j), 67.0));
      let b = gone - 0.9 * g.x * g.x;
      if (b < 0.0) { continue; }
      let side = r.x < 0.5;
      let from_ = select(vec2<f32>((r.y - 0.5) * 12.0, -HALFS.y), vec2<f32>(HALFS.x * sign(g.y - 0.5), (r.y - 0.5) * 24.0), side);
      let at = vec3<f32>(HOLE.xy + from_ + vec2<f32>((g.y - 0.5) * 2.2 * b, -4.9 * b * b), HOLE.z + 0.3 + 3.5 * b * g.x);
      if (at.y < 0.0) { continue; }
      let size = 0.05 + 0.34 * pow(g.y, 4.0);
      let p = card(d, at) * vec2<f32>(1.0, 1.0 / (1.0 + 0.25 * b));
      if (dot(p, p) > size * size * 5.0) { continue; }
      let k = splinter_ink(p, r, size, b * (g.x - 0.5) * 9.0);
      c = mix(c, k.rgb, k.a);
    }
  }
  if (d.y < 0.03) { c = flags(c, d, day); }
  var f = vec4<f32>(0.0);
  if (d.y < -0.02) { f = textureSampleLevel(front, smp, below(px), 0.0); }
  if (day > 0.0 && d.y < -0.02) { f = mix(f, textureSampleLevel(day_front, smp, below(px), 0.0), day); }
  return dusted(c * (1.0 - f.a) + f.rgb, roll.fore);
}
fn shake() -> vec2<f32> {
  let l = landed();
  if (l < 0.0 || l > 1.2) { return vec2<f32>(0.0); }
  return vec2<f32>(sin(l * 61.0), sin(l * 47.0 + 1.0) * 1.6) * size.y * 0.0016 * exp(-l * 5.5);
}
fn curve(x: vec3<f32>) -> vec3<f32> {
  let a = x * 0.80;
  return clamp((a * (2.51 * a + 0.03)) / (a * (2.43 * a + 0.59) + 0.14), vec3<f32>(0.0), vec3<f32>(1.0));
}

// Where a pixel looks, with the closeness dial and the jolt of the landing.
fn start(at: vec2<f32>) -> vec2<f32> {
  size = u.u0.yz;
  clock = fract(u.u0.x * u.u1.x / LOOP) * LOOP;
  let c = size * vec2<f32>(0.5, 0.56);
  return c + (at - c) / clamp(u.u1.z, 1.0, 1.6) + shake();
}

@vertex fn vs_quad(@builtin(vertex_index) v: u32) -> @builtin(position) vec4<f32> {
  return vec4<f32>(f32((v << 1u) & 2u) * 2.0 - 1.0, f32(v & 2u) * 2.0 - 1.0, 0.0, 1.0);
}

// The ring of dust, at half size: light and cover behind the piece, then in front of it.
@fragment fn fs_dust(@builtin(position) at: vec4<f32>) -> @location(0) vec4<f32> {
  let px = start(at.xy * 2.0);
  let r = rolling(at.xy, way(px));
  return vec4<f32>(r.back, r.fore);
}

@fragment fn fs_scene(@builtin(position) at: vec4<f32>) -> @location(0) vec4<f32> {
  let px = start(at.xy);
  var roll = Roll(vec2<f32>(0.0), vec2<f32>(0.0));
  if (landed() > 0.0) {
    let e = 1.5 / vec2<f32>(textureDimensions(dust));
    var v = vec4<f32>(0.0);
    for (var i = 0; i < 9; i++) {
      v += textureSampleLevel(dust, smp, at.xy / size + e * (vec2<f32>(f32(i % 3), f32(i / 3)) - 1.0), 0.0) / 9.0;
    }
    roll = Roll(v.xy, v.zw);
  }
  var c = curve(picture(px, roll) * u.u1.y);
  let v = length((at.xy / size - 0.5) * vec2<f32>(0.8, 1.0));
  return vec4<f32>(c * (1.0 - 0.30 * v * v), 1.0);
}
