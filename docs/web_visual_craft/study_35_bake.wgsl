// SPDX-License-Identifier: MIT
// Study 35: layers drawn once. The torn edge of every sheet, the salt in both lights, and the people and
// broken pieces that always stand in front. Each is drawn roughly for the first frame, then in full, band by band.

@group(0) @binding(0) var smp: sampler;
@group(0) @binding(1) var sky_now: texture_2d<f32>;
@group(0) @binding(2) var sky_then: texture_2d<f32>;
@group(0) @binding(3) var out_a: texture_storage_2d<rgba16float, write>;
@group(0) @binding(4) var out_b: texture_storage_2d<rgba16float, write>;
@group(0) @binding(5) var<uniform> band: vec4<u32>; // first row, and samples along a side of a pixel
@group(0) @binding(6) var<storage, read> outline: array<vec4<f32>>;

// The layers hold only the rows below the horizon.
const TOP = 2112.0;

fn now_(p: vec2<f32>) -> vec3<f32> {
  if (clear_) { return then_(p); }
  return textureSampleLevel(sky_now, smp, on_shell(p), 0.0).rgb;
}

fn then_(p: vec2<f32>) -> vec3<f32> { return textureSampleLevel(sky_then, smp, on_shell(p), 0.0).rgb; }

// The haze over the far salt.
fn fog_() -> vec3<f32> { return now_(vec2<f32>(0.0, 8.3)); }

fn stones(p: vec2<f32>, near: f32) -> f32 {
  var h = 0.0;
  for (var k = 0; k < 3; k++) {
    let s = array<f32, 3>(0.75, 1.9, 4.3)[k];
    let q = turn(p, f32(k)) * s;
    let c = floor(q);
    for (var i = 0; i < 4; i++) {
      let g = c + vec2<f32>(f32(i & 1), f32(i >> 1)) - 0.5 + 0.0;
      let id = floor(g + 0.5);
      let r = h22(id + f32(k) * 31.0);
      if (h2(id + 50.0) > near * array<f32, 3>(0.40, 0.75, 1.0)[k]) { continue; }
      let v = turn(q - id - r * 0.9 + 0.0, r.x * 6.28);
      let e = 0.34 - max(abs(v.x) * 1.25, max(abs(v.y), abs(v.x * 0.6 + v.y * 0.9)));
      h = max(h, clamp(e * 2.6, 0.0, 0.45 + 0.5 * v.x) / s * 1.1);
    }
  }
  return h;
}

fn salt(p: vec2<f32>, wide: f32, near: f32) -> vec2<f32> {
  let b = bm_sc_border(p * 0.36 + (vec2<f32>(fbm(p * 0.5, 3), fbm(p * 0.5 + 9.0, 3)) - 0.5) * 0.55);
  let fine = 1.0 / (1.0 + wide * 14.0);
  let st = select(0.0, stones(p, near), near > 0.01);
  let h = bm_sc_height(b, 0.35 + 1.1 * fbm(p * 1.9, 3), fine);
  return vec2<f32>(h + 0.045 * fbm(p * 1.1, 3) + (0.030 * fbm(p * 6.0, 4) + 0.016 * n2(p * 31.0)) * fine + st + near * 0.16 * tri(p * 1.3), st);
}
struct Two { sun: vec3<f32>, shade: vec3<f32> }
fn flat_(px: vec2<f32>) -> Two {
  let d = way(px);
  if (d.y > -0.0004) { return Two(vec3<f32>(0.0), fog_()); }
  let t = -EYE.y / d.y;
  let p = EYE + d * t;
  let sh = EYE + d * ((HOLE.z - EYE.z) / d.z);
  let fog = now_(vec2<f32>(sh.x * 0.6, 8.3));
  let w = t * pixel();
  let ft = foot(p.xz);
  let near = exp(-max(ft, 0.0) * 0.55) * (0.5 + 1.0 * n2(p.xz * 0.5));
  let e = max(0.018, w * 0.9);
  let h = salt(p.xz, w, near);
  let n = normalize(vec3<f32>(h.x - salt(p.xz + vec2<f32>(e, 0.0), w, near).x, e, h.x - salt(p.xz + vec2<f32>(0.0, e), w, near).x));
  let damp = sm(0.50, 0.66, fbm(p.xz * vec2<f32>(0.045, 0.12) + 4.0, 5));
  var base = mix(vec3<f32>(0.80, 0.775, 0.735), vec3<f32>(0.50, 0.465, 0.43), damp * 0.7) * (0.80 + 0.36 * fbm(p.xz * 2.6, 4));
  base = mix(base, vec3<f32>(0.21, 0.205, 0.20) * (0.6 + 0.9 * h2(floor(p.xz * 1.7))), sm(0.015, 0.04, h.y));
  var c = 1.0;
  let who = array<vec3<f32>, 4>(vec3<f32>(-11.3, 0.0, 15.0), vec3<f32>(-10.1, 0.0, 14.2), vec3<f32>(9.0, 0.0, 17.0), vec3<f32>(11.6, 0.0, 14.0));
  let g = EYE + d * (-EYE.y / d.y);
  for (var i = 0; i < 4; i++) {
    if (d.y < 0.0) {
      let to = g.xz - who[i].xz;
      let sd = normalize(-SUN.xz);
      let a = dot(to, sd);
      let b = abs(dot(to, vec2<f32>(-sd.y, sd.x)));
      c *= 1.0 - 0.52 * sm(0.42, 0.10, b) * sm(-0.08, 0.05, a) * sm(4.3, 3.0, a);
    }
  }
  let keep = exp(-max(t - 40.0, 0.0) * 0.0021);
  let wet = damp * 0.42 * pow(1.0 - min(-d.y * 3.2, 1.0), 3.0);
  let sk = now_(vec2<f32>(sh.x, 16.0 - sh.y));
  return Two(base * SUNNY * max(dot(n, normalize(SUN)), 0.0) * c * keep * (1.0 - wet), base * ABOVE * (0.55 + 0.45 * n.y) * mix(c, 1.0,
      0.6) * keep * (1.0 - wet) + sk * wet * keep + fog * (1.0 - keep));
}
fn before(c0: vec3<f32>, d: vec3<f32>) -> vec3<f32> {
  var c = c0;
  // Broken sheet round the foot.
  for (var j = 0; j < 46; j++) {
    let f = f32(j);
    let r = h22(vec2<f32>(f, 31.0));
    let g = h22(vec2<f32>(f, 47.0));
    let off = 1.35 + 2.7 * r.y * r.y;
    let at2 = turn(vec2<f32>((r.x * 2.0 - 1.0) * (HALFS.x + 0.6), HALFS.z + off), 0.36);
    let at = vec3<f32>(REST.x + at2.x, 0.0, REST.z + at2.y);
    let size = (0.12 + 0.75 * pow(g.x, 3.5)) * (1.0 - 0.35 * r.y);
    let p = card(d, at);
    if (p.y < -0.03 || abs(p.x) > size * 2.4 || p.y > size * 1.6) { continue; }
    let q = turn(p - vec2<f32>(0.0, size * 0.22), (g.y - 0.5) * 0.9);
    let top = q.y - size * (0.42 + 0.50 * (tri(vec2<f32>(q.x / size * 0.9 + f, 2.0)) - 0.5));
    let e = max(max(top, -p.y), abs(q.x) + 0.35 * q.y - size * (0.7 + 0.5 * g.y));
    let lit = sm(0.10, -0.10, q.x + 0.5 * q.y - size * (g.x - 0.75));
    let bed = i32(floor((q.y / size + 0.5) * (5.0 + 5.0 * g.y))) + j;
    let m = stuff(vec3<f32>(q * 1.5, f), 2 + abs(bed) % 20);
    c = mix(c, m * (SUNNY * (0.12 + 0.62 * lit) + ABOVE * 0.6), sm(0.03, -0.03, e));
  }
  let who = array<vec3<f32>, 4>(vec3<f32>(-11.3, 0.0, 15.0), vec3<f32>(-10.1, 0.0, 14.2), vec3<f32>(9.0, 0.0, 17.0), vec3<f32>(11.6, 0.0, 14.0));
  for (var i = 0; i < 4; i++) {
    let q = card(d, who[i]);
    c = over(c, someone(q * vec2<f32>(select(1.0, -1.0, i == 3), 1.0), select(0, 1, i == 1), array<vec3<f32>, 4>(vec3<f32>(0.075, 0.085,
        0.11), vec3<f32>(0.24, 0.185, 0.12), vec3<f32>(0.46, 0.44, 0.39), vec3<f32>(0.085, 0.09, 0.095))[i], 0.045));
  }
  let tr = card(d, vec3<f32>(10.2, 0.0, 16.4));
  var tp = min(cap(tr, vec2<f32>(0.0, 1.35), vec2<f32>(-0.42, 0.0), 0.022, 0.016), min(cap(tr, vec2<f32>(0.0, 1.35), vec2<f32>(0.40, 0.0),
      0.022, 0.016), cap(tr, vec2<f32>(0.0, 1.35), vec2<f32>(0.06, 0.05), 0.022, 0.016)));
  tp = min(tp, max(abs(tr.x) - 0.10, abs(tr.y - 1.46) - 0.12));
  c = mix(c, vec3<f32>(0.09, 0.085, 0.08) + 0.12 * step(tr.x, -0.05), sm(0.035, -0.01, tp));
  return c;
}

// The outline of the piece: straight cuts, then a notch between the last two lines.
fn outline_at(p: vec2<f32>) -> f32 {
  let n = arrayLength(&outline) - 2u;
  var d = -1e3;
  for (var i = 0u; i < n; i++) { d = max(d, dot(p, outline[i].xy) - outline[i].z); }
  let a = outline[n];
  let b = outline[n + 1u];
  return max(d, min(a.z - dot(p, a.xy), b.z - dot(p, b.xy)));
}

// Four sheets to a texel, in tiles, four across.
@compute @workgroup_size(8, 8)
fn cs_breaks(@builtin(global_invocation_id) id: vec3<u32>) {
  let tile = vec2<u32>(384u, 672u);
  let n = id.xy / tile;
  let p = ((vec2<f32>(id.xy % tile) + 0.5) / vec2<f32>(tile) * 2.0 - 1.0) * ROOM;
  let first = i32(n.y * 4u + n.x) * 4;
  let d = outline_at(p);
  var o = vec4<f32>(0.0);
  for (var i = 0; i < 4; i++) { o[i] = bm_bs_edge(p, d, first + i, BEDS); }
  textureStore(out_a, id.xy, o);
}

fn sample_at(id: vec2<u32>, i: u32) -> vec2<f32> {
  let n = band.y;
  return vec2<f32>(id) + vec2<f32>(0.0, TOP + f32(band.x)) + (vec2<f32>(f32(i % n), f32(i / n)) + 0.5) / f32(n);
}
// Everything in front, over black. How much of a white ground still shows gives the cover.
fn front_at_(px: vec2<f32>) -> vec4<f32> {
  let d = way(px);
  let c = before(vec3<f32>(0.0), d);
  return vec4<f32>(c, 1.0 - before(vec3<f32>(1.0), d).g + c.g);
}

@compute @workgroup_size(8, 8)
fn cs_salt(@builtin(global_invocation_id) id: vec3<u32>) {
  let n = band.y * band.y;
  var a = vec3<f32>(0.0);
  var b = a;
  for (var i = 0u; i < n; i++) {
    let t = flat_(sample_at(id.xy, i));
    a += t.sun;
    b += t.shade;
  }
  let at = id.xy + vec2<u32>(0u, band.x);
  textureStore(out_a, at, vec4<f32>(a / f32(n), 1.0));
  textureStore(out_b, at, vec4<f32>(b / f32(n), 1.0));
}

@compute @workgroup_size(8, 8)
fn cs_front(@builtin(global_invocation_id) id: vec3<u32>) {
  let n = band.y * band.y;
  var o = vec4<f32>(0.0);
  for (var i = 0u; i < n; i++) { o += front_at_(sample_at(id.xy, i)); }
  textureStore(out_a, id.xy + vec2<u32>(0u, band.x), o / f32(n));
}

// Both again in the light of the clear hour, for when the blue has spread.
@compute @workgroup_size(8, 8)
fn cs_day(@builtin(global_invocation_id) id: vec3<u32>) {
  clear_hour();
  let n = band.y * band.y;
  var a = vec3<f32>(0.0);
  var o = vec4<f32>(0.0);
  for (var i = 0u; i < n; i++) {
    let px = sample_at(id.xy, i);
    let t = flat_(px);
    a += t.sun + t.shade;
    o += front_at_(px);
  }
  let at = id.xy + vec2<u32>(0u, band.x);
  textureStore(out_a, at, vec4<f32>(a / f32(n), 1.0));
  textureStore(out_b, at, o / f32(n));
}
