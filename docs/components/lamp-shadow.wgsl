// SPDX-License-Identifier: MIT
// Shadows and lit smoke for a lamp inside a scene. Generated from bm_volumetrics (lamp_shadow.blood);
// edit it there. Nothing here declares a binding.

// The discs are a little smaller than their halves, so that both hold some of what lies past the rim.
const BM_LAMP_FIT: f32 = 0.94;
const BM_LAMP_RIM: f32 = 0.06;

// Place of a direction in the disc of one side: 1 above the lamp, -1 below.
fn bm_lamp_disc(d: vec3f, side: f32) -> vec2f { return d.xz / (1.0 + d.y * side) * BM_LAMP_FIT; }

// Clip position of a point v away from the lamp. Nothing farther than reach is drawn.
fn bm_lamp_clip(v: vec3f, side: f32, reach: f32) -> vec4f {
  let l = max(length(v), 1.0e-6);
  let c = bm_lamp_disc(v / l, side);
  return vec4f((c.x + side) * 0.5, c.y, l / reach, 1.0);
}

// Whether a point belongs to the other disc.
fn bm_lamp_beyond(v: vec3f, side: f32) -> bool { return v.y * side < -BM_LAMP_RIM * length(v); }

// Where to read the map for a point v away from the lamp, from 0 to 1.
fn bm_lamp_uv(v: vec3f) -> vec2f {
  let side = select(-1.0, 1.0, v.y > 0.0);
  let c = bm_lamp_disc(v / max(length(v), 1.0e-6), side);
  return vec2f((c.x + side) * 0.25 + 0.5, 0.5 - c.y * 0.5);
}

// Share of the lamp's light that reaches a point, from the four nearest texels. bias is a distance
// that never counts as shade, soft the distance over which shade sets in.
fn bm_lamp_open(map: texture_2d<f32>, smp: sampler, v: vec3f, bias: f32, soft: f32) -> f32 {
  let n = vec2f(textureDimensions(map));
  let g = bm_lamp_uv(v) * n - 0.5;
  let f = fract(g);
  let far = textureGather(0, map, smp, (floor(g) + 1.0) / n);
  let k = smoothstep(vec4f(-soft), vec4f(0.0), far - vec4f(length(v) - bias));
  return mix(mix(k.w, k.z, f.x), mix(k.x, k.y, f.x), f.y);
}

// Light a small lamp sends toward the eye from smoke v away from it, for a lamp of strength 1. core is
// the square of its radius, ray the way we look. Smoke between us and the lamp is the brightest.
fn bm_lamp_smoke(v: vec3f, ray: vec3f, core: f32) -> f32 {
  let r2 = dot(v, v);
  let mu = -dot(v, ray) / sqrt(max(r2, 1.0e-12));
  return (0.35 + 0.9 * pow(clamp(0.5 + 0.5 * mu, 0.0, 1.0), 6.0)) / (r2 + core);
}