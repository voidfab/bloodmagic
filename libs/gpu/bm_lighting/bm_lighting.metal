#include <metal_stdlib>
using namespace metal;

#ifndef BM_LIGHTING_MSL_INCLUDED
#define BM_LIGHTING_MSL_INCLUDED

// ============================================================================
// bm_lighting: Real-Time 2D Raymarched SDF Shadow-Casting Lightmap, Penumbra
// & Volumetric Dust-Beam Engine (Apple Silicon Metal Compute, MIT License)
// ============================================================================

constant uint BML_MAX_OCCLUDERS = 64u;
constant uint BML_MAX_LIGHTS = 16u;

constant uint BML_OCC_BOX = 0u;
constant uint BML_OCC_PILLAR = 1u;
constant uint BML_OCC_BLAST_DOOR = 2u;
constant uint BML_OCC_ANGLED_WALL = 3u;
constant uint BML_OCC_ENTITY = 4u;

constant uint BML_LIGHT_SPOT_FLASHLIGHT = 0u;
constant uint BML_LIGHT_ROTATING_BEACON = 1u;
constant uint BML_LIGHT_FLICKERING_FLUORESCENT = 2u;
constant uint BML_LIGHT_ANOMALY_BLOOM = 3u;

struct Occluder {
    float2 pos;
    float2 half_size;
    float angle;
    float radius;
    uint kind;
    uint flags;
    float4 extra;
};

struct Light {
    float2 pos;
    float2 dir;
    float4 color_intensity;
    float radius;
    float cone_cos;
    float cone_soft;
    float k_soft;
    uint kind;
    uint flags;
    float phase;
    float vol_density;
};

struct LightingUniforms {
    uint width;
    uint height;
    uint occluder_count;
    uint light_count;
    float time_s;
    float scale_x;
    float scale_y;
    float penumbra_scale;
    float ambient_level;
    float dust_density;
    float exposure;
    float crt_grain;
    float vp_top;
    float vp_bottom;
    float door_aperture;
    float alert_level;
    float anomaly_pulse;
    float blackout_mix;
    float pad0;
    float pad1;
    float pad2;
    float pad3;
    float pad4;
    float pad5;
};

inline float bml_clamp01(float x) {
    return clamp(x, 0.0f, 1.0f);
}

inline float bml_hash21(float2 p) {
    float3 p3 = fract(float3(p.x, p.y, p.x) * 0.1031f);
    p3 += dot(p3, p3.yzx + 33.33f);
    return fract((p3.x + p3.y) * p3.z);
}

inline float bml_noise2(float2 p) {
    float2 i = floor(p);
    float2 f = fract(p);
    float2 u = f * f * (3.0f - 2.0f * f);
    float a = bml_hash21(i);
    float b = bml_hash21(i + float2(1.0f, 0.0f));
    float c = bml_hash21(i + float2(0.0f, 1.0f));
    float d = bml_hash21(i + float2(1.0f, 1.0f));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

inline float bml_fbm2_fast(float2 p) {
    float v = 0.62f * bml_noise2(p);
    float2x2 rot = float2x2(0.80f, 0.60f, -0.60f, 0.80f);
    p = rot * p * 2.03f + float2(17.3f, 9.1f);
    v += 0.38f * bml_noise2(p);
    return v;
}

inline float bml_fbm2(float2 p) {
    float v = 0.0f;
    float a = 0.5f;
    float2x2 rot = float2x2(0.80f, 0.60f, -0.60f, 0.80f);
    for (int i = 0; i < 3; ++i) {
        v += a * bml_noise2(p);
        p = rot * p * 2.03f + float2(17.3f, 9.1f);
        a *= 0.5f;
    }
    return v * 1.14f;
}

inline float2 bml_rot2_cs(float2 p, float c, float s) {
    return float2(c * p.x + s * p.y, -s * p.x + c * p.y);
}

inline float bml_sd_round_box(float2 p, float2 b, float r) {
    float rr = min(r, min(b.x, b.y));
    float2 q = abs(p) - (b - float2(rr));
    return length(max(q, float2(0.0f))) + min(max(q.x, q.y), 0.0f) - rr;
}

inline float bml_sd_capsule(float2 p, float2 a, float2 b, float r) {
    float2 pa = p - a;
    float2 ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5f), 0.0f, 1.0f);
    return length(pa - ba * h) - r;
}

inline float bml_sd_octagon(float2 p, float r) {
    const float3 k = float3(-0.9238795325f, 0.3826834323f, 0.4142135623f);
    p = abs(p);
    p -= 2.0f * min(dot(float2(k.x, k.y), p), 0.0f) * float2(k.x, k.y);
    p -= 2.0f * min(dot(float2(-k.x, k.y), p), 0.0f) * float2(-k.x, k.y);
    p -= float2(clamp(p.x, -k.z * r, k.z * r), r);
    return length(p) * sign(p.y);
}

inline float bml_sd_occluder(float2 p, Occluder occ) {
    float2 q = p - occ.pos;
    if (occ.kind == BML_OCC_PILLAR) {
        // Chamfered architectural reinforced octagonal steel-concrete column
        float d_oct = bml_sd_octagon(q, occ.half_size.x);
        float d_cir = length(q) - occ.half_size.x * 1.03f;
        return max(d_oct, d_cir);
    }
    if (occ.kind == BML_OCC_BLAST_DOOR) {
        return bml_sd_round_box(q, occ.half_size, max(occ.radius, 2.0f));
    }
    if (occ.kind == BML_OCC_ANGLED_WALL) {
        float2 rq = bml_rot2_cs(q, occ.extra.y, occ.extra.z);
        return bml_sd_round_box(rq, occ.half_size, max(occ.radius, 2.0f));
    }
    if (occ.kind == BML_OCC_ENTITY) {
        float2 rq = bml_rot2_cs(q, occ.extra.y, occ.extra.z);
        float s = max(occ.half_size.x, 12.0f);
        float sway = sin(occ.extra.x * 2.4f) * (s * 0.14f);
        float d_shoulders = bml_sd_capsule(rq, float2(0.0f, -s * 0.92f), float2(0.0f, s * 0.92f), s * 0.44f);
        float d_head = length(rq - float2(s * 0.16f, sway * 0.35f)) - s * 0.48f;
        float d_arm_l = bml_sd_capsule(rq, float2(s * 0.08f, -s * 0.78f), float2(-s * 1.18f, -s * 0.56f + sway), s * 0.21f);
        float d_arm_r = bml_sd_capsule(rq, float2(s * 0.08f, s * 0.78f), float2(-s * 0.88f, s * 0.64f - sway * 0.7f), s * 0.20f);
        return min(min(d_shoulders, d_head), min(d_arm_l, d_arm_r));
    }
    if (occ.kind == BML_OCC_BOX) {
        float2 rq = (abs(occ.angle) > 1e-4f) ? bml_rot2_cs(q, occ.extra.y, occ.extra.z) : q;
        return bml_sd_round_box(rq, occ.half_size, occ.radius);
    }
    return bml_sd_round_box(q, occ.half_size, occ.radius);
}

inline float bml_scene_sdf(
    float2 p,
    device const Occluder* occs,
    uint occ_count,
    thread uint& hit_kind,
    thread uint& hit_flags,
    thread uint& hit_idx
) {
    float d_min = 1e6f;
    hit_kind = 0u;
    hit_flags = 0u;
    hit_idx = 0u;
    uint n = min(occ_count, BML_MAX_OCCLUDERS);
    for (uint i = 0u; i < n; ++i) {
        Occluder occ = occs[i];
        if ((occ.flags & 1u) == 0u) continue;
        float br = occ.extra.w;
        if (br > 0.0f && d_min < 1e5f) {
            float2 dq = p - occ.pos;
            float lim = max(d_min, 0.0f) + br;
            if (dot(dq, dq) >= lim * lim) continue;
        }
        float d = bml_sd_occluder(p, occ);
        if (d < d_min) {
            d_min = d;
            hit_kind = occ.kind;
            hit_flags = occ.flags;
            hit_idx = i;
        }
    }
    return d_min;
}

inline float bml_scene_sdf_fast(float2 p, device const Occluder* occs, uint occ_count) {
    float d_min = 1e6f;
    uint n = min(occ_count, BML_MAX_OCCLUDERS);
    for (uint i = 0u; i < n; ++i) {
        Occluder occ = occs[i];
        if ((occ.flags & 1u) == 0u || (occ.flags & 8u) != 0u) continue;
        float br = occ.extra.w;
        if (br > 0.0f && d_min < 1e5f) {
            float2 dq = p - occ.pos;
            float lim = max(d_min, 0.0f) + br;
            if (dot(dq, dq) >= lim * lim) continue;
        }
        float d = bml_sd_occluder(p, occ);
        d_min = min(d_min, d);
    }
    return d_min;
}

// Improved analytical soft-penumbra 2D SDF shadow raymarcher (IQ triangulated penumbra)
inline float bml_soft_shadow(
    float2 ro,
    float2 rd,
    float max_dist,
    float k_soft,
    device const Occluder* occs,
    uint occ_count
) {
    float res = 1.0f;
    float ph = 1e20f;
    float t = 3.0f;
    float k = max(k_soft, 1.5f);
    for (int i = 0; i < 28; ++i) {
        if (t >= max_dist) break;
        float h = bml_scene_sdf_fast(ro + rd * t, occs, occ_count);
        if (h < 0.08f) {
            return 0.0f;
        }
        float y = (i == 0) ? 0.0f : (h * h) / max(2.0f * ph, 1e-4f);
        float d = sqrt(max(h * h - y * y, 0.0f));
        res = min(res, k * d / max(0.01f, t - y));
        if (res < 0.004f) {
            return 0.0f;
        }
        ph = h;
        t += clamp(h, 3.6f, 68.0f);
    }
    res = bml_clamp01(res);
    return res * res * (3.0f - 2.0f * res);
}

inline float bml_cone_factor(float2 to_pix_dir, Light l) {
    if (l.kind == BML_LIGHT_SPOT_FLASHLIGHT) {
        float cd = dot(to_pix_dir, normalize(l.dir));
        float outer = l.cone_cos;
        float inner = min(0.999f, outer + max(l.cone_soft, 0.04f));
        float main_beam = smoothstep(outer, inner, cd);
        // Realistic tactical flashlight Fresnel lens halo ring + secondary spill
        float spill = smoothstep(outer - 0.14f, outer + 0.02f, cd) * 0.16f;
        float ring = exp(-pow((cd - (outer + 0.045f)) * 22.0f, 2.0f)) * 0.20f;
        float core = pow(bml_clamp01((cd - outer) / max(1.0f - outer, 0.01f)), 3.2f) * 0.55f;
        return bml_clamp01(main_beam * 0.88f + core + spill + ring * main_beam);
    }
    if (l.kind == BML_LIGHT_ROTATING_BEACON) {
        float cd = dot(to_pix_dir, normalize(l.dir));
        // Dual-opposing parabolic reflectors when bit 1 is set
        float align = ((l.flags & 2u) != 0u) ? abs(cd) : max(cd, 0.0f);
        float outer = l.cone_cos;
        float inner = min(0.999f, outer + max(l.cone_soft, 0.035f));
        float blade = smoothstep(outer, inner, align);
        float core = pow(bml_clamp01((align - outer) / max(1.0f - outer, 0.01f)), 2.5f) * 0.65f;
        float housing_glow = 0.08f;
        return bml_clamp01(blade * 0.95f + core + housing_glow);
    }
    if (l.kind == BML_LIGHT_FLICKERING_FLUORESCENT) {
        // Slightly elongated overhead tube lobe
        return 1.0f;
    }
    // BML_LIGHT_ANOMALY_BLOOM: eerie pulsing omnidirectional core
    return 1.0f;
}

inline float2 bml_floor_normal_and_wetness(float2 p, thread float& wetness_out) {
    // Architectural cast-concrete slabs (96x96) + brushed steel grate drainage trenches
    float2 cell = fract(p / 96.0f);
    float seam_x = smoothstep(0.025f, 0.0f, min(cell.x, 1.0f - cell.x));
    float seam_y = smoothstep(0.025f, 0.0f, min(cell.y, 1.0f - cell.y));
    float micro_x = bml_noise2(p * 0.14f + float2(3.1f, 0.0f)) - bml_noise2(p * 0.14f - float2(3.1f, 0.0f));
    float micro_y = bml_noise2(p * 0.14f + float2(0.0f, 3.1f)) - bml_noise2(p * 0.14f - float2(0.0f, 3.1f));

    // Drainage grate channel running along center corridor y ~ 318
    float in_grate = smoothstep(28.0f, 22.0f, abs(p.y - 318.0f)) * smoothstep(70.0f, 92.0f, p.x) * smoothstep(792.0f, 770.0f, p.x);
    float grate_rib = sin(p.x * 0.78f) * in_grate * 0.35f;

    // Wet subterranean condensation puddles
    float p_noise = bml_fbm2_fast(p * 0.011f + float2(4.2f, 1.9f));
    float puddle = smoothstep(0.51f, 0.69f, p_noise);
    wetness_out = clamp(puddle * 0.85f + in_grate * 0.32f, 0.0f, 1.0f);

    float2 grad = float2(micro_x * 0.42f + grate_rib, micro_y * 0.42f);
    grad += float2((cell.x < 0.5f ? -1.0f : 1.0f) * seam_x, (cell.y < 0.5f ? -1.0f : 1.0f) * seam_y) * 0.25f;
    // Wet puddles flatten micro-roughness into mirror-like concrete sheen
    grad *= mix(1.0f, 0.24f, puddle);
    return grad;
}

inline half4 bml_eval_lightmap_pixel(
    float2 p,
    constant LightingUniforms& u,
    device const Occluder* occs,
    device const Light* lights
) {
    if (p.y < u.vp_top - 2.0f || p.y > u.vp_bottom + 2.0f) {
        return half4(0.0h, 0.0h, 0.0h, 0.0h);
    }

    uint hit_kind = 0u;
    uint hit_flags = 0u;
    uint hit_idx = 0u;
    float d_scene = bml_scene_sdf(p, occs, u.occluder_count, hit_kind, hit_flags, hit_idx);
    bool inside_occ = (d_scene < 0.0f);

    float wetness = 0.0f;
    float2 floor_grad = bml_floor_normal_and_wetness(p, wetness);
    float3 N_floor = normalize(float3(-floor_grad.x, -floor_grad.y, 1.0f));
    float3 V = float3(0.0f, 0.0f, 1.0f);

    float3 hdr_accum = float3(0.0f);
    float vol_spec_accum = 0.0f;

    uint lc = min(u.light_count, BML_MAX_LIGHTS);
    float pen_scale = max(u.penumbra_scale, 0.15f);

    // Animated drifting airborne dust field for volumetric beam shafts
    float dust_swirl = 0.62f + 0.55f * bml_fbm2_fast(p * 0.017f + float2(u.time_s * 0.22f, -u.time_s * 0.14f));
    float dust_fine = 0.72f + 0.40f * bml_noise2(p * 0.055f - float2(u.time_s * 0.42f, u.time_s * 0.27f));
    float dust_field = dust_swirl * dust_fine;

    for (uint i = 0u; i < lc; ++i) {
        Light l = lights[i];
        float l_int = l.color_intensity.w;
        float3 l_col = l.color_intensity.xyz;
        if ((l.flags & 1u) == 0u || l_int <= 0.001f || l.radius <= 1.0f) {
            continue;
        }

        float2 to_l = l.pos - p;
        float dist = length(to_l);
        if (dist >= l.radius) {
            continue;
        }

        float2 rd = (dist > 1e-4f) ? (to_l / dist) : float2(1.0f, 0.0f);
        float2 from_l = -rd;

        float cone = bml_cone_factor(from_l, l);
        if (cone <= 0.002f) {
            continue;
        }

        // Smooth windowed physically-based inverse-square attenuation
        float d_norm = dist / max(l.radius, 1.0f);
        float window = 1.0f - d_norm * d_norm;
        window = window * window;
        float atten = window / (0.14f + d_norm * d_norm * 6.8f);

        // Soft SDF shadow raymarch
        float shadow = 1.0f;
        if (inside_occ) {
            // Rim illumination on the facing bevel of pillars, blast doors, and walls
            float rim_depth = smoothstep(-9.0f, 0.0f, d_scene);
            if (rim_depth > 0.01f) {
                float2 probe = p + rd * (min(abs(d_scene) + 3.0f, 12.0f));
                float max_d = max(length(l.pos - probe) - 2.0f, 0.0f);
                shadow = bml_soft_shadow(probe, rd, max_d, l.k_soft * pen_scale, occs, u.occluder_count) * rim_depth * 0.75f;
            } else {
                shadow = 0.0f;
            }
        } else {
            float max_d = max(dist - 3.0f, 0.0f);
            shadow = bml_soft_shadow(p, rd, max_d, l.k_soft * pen_scale, occs, u.occluder_count);
        }

        // Direct diffuse + grazing concrete normal modulation
        float light_z = (l.kind == BML_LIGHT_FLICKERING_FLUORESCENT) ? 145.0f
                      : (l.kind == BML_LIGHT_ANOMALY_BLOOM) ? 68.0f
                      : 82.0f;
        float3 L3 = normalize(float3(to_l.x, to_l.y, light_z));
        float ndl = max(dot(N_floor, L3), 0.15f);

        float3 direct = l_col * (l_int * atten * cone * shadow * ndl);

        // Wet-concrete floor specular reflection
        float3 H = normalize(L3 + V);
        float ndh = max(dot(N_floor, H), 0.0f);
        float spec_pow = mix(18.0f, 78.0f, wetness);
        float spec = pow(ndh, spec_pow) * mix(0.10f, 0.92f, wetness) * shadow * atten * cone * l_int;

        // Volumetric airborne dust-beam shaft scattering (respects SDF shadow visibility!)
        float vol = 0.0f;
        if (!inside_occ && (l.flags & 4u) != 0u && l.vol_density > 0.001f) {
            float s_mid = (shadow > 0.01f) ? shadow : 0.0f;
            float radial_fade = exp(-d_norm * 1.45f) * (1.0f - d_norm * 0.65f);
            vol = l.vol_density * u.dust_density * l_int * cone * radial_fade * s_mid * dust_field * 0.42f;
        }

        hdr_accum += direct + l_col * (spec * 0.55f + vol);
        vol_spec_accum += spec * 0.45f + vol * 0.90f;
    }

    // Subtle emitter housing core bloom (always visible at active light source position)
    for (uint i = 0u; i < lc; ++i) {
        Light l = lights[i];
        float l_int = l.color_intensity.w;
        float3 l_col = l.color_intensity.xyz;
        if ((l.flags & 1u) == 0u || l_int <= 0.001f) continue;
        float d_em = length(p - l.pos);
        if (l.kind == BML_LIGHT_ANOMALY_BLOOM) {
            float pulse = 0.85f + 0.30f * sin(u.time_s * 3.8f + l.phase);
            float core = exp(-d_em * 0.048f) * 1.35f * pulse + exp(-d_em * 0.015f) * 0.35f;
            hdr_accum += l_col * (core * l_int);
            vol_spec_accum += core * 0.45f;
        } else if (l.kind == BML_LIGHT_ROTATING_BEACON) {
            float core = exp(-d_em * 0.085f) * 1.45f + exp(-d_em * 0.025f) * 0.25f;
            hdr_accum += l_col * (core * l_int);
            vol_spec_accum += core * 0.35f;
        } else if (l.kind == BML_LIGHT_SPOT_FLASHLIGHT) {
            float lens = exp(-d_em * 0.16f) * 0.85f;
            hdr_accum += l_col * (lens * l_int);
        } else if (l.kind == BML_LIGHT_FLICKERING_FLUORESCENT) {
            float d_tube = bml_sd_capsule(p, l.pos - float2(26.0f, 0.0f), l.pos + float2(26.0f, 0.0f), 3.0f);
            float tube_glow = exp(-max(d_tube, 0.0f) * 0.14f) * 0.65f;
            hdr_accum += l_col * (tube_glow * l_int);
        }
    }

    return half4(half3(hdr_accum), half(vol_spec_accum));
}

inline float3 bml_aces_tonemap(float3 x) {
    x = max(x, float3(0.0f));
    float3 a = x * (2.51f * x + 0.03f);
    float3 b = x * (2.43f * x + 0.59f) + 0.14f;
    return clamp(a / b, float3(0.0f), float3(1.0f));
}

inline float3 bml_shade_floorplan_pixel(
    float2 p,
    float4 lm,
    constant LightingUniforms& u,
    device const Occluder* occs
) {
    uint hit_kind = 0u;
    uint hit_flags = 0u;
    uint hit_idx = 0u;
    float d_scene = bml_scene_sdf(p, occs, u.occluder_count, hit_kind, hit_flags, hit_idx);

    float3 light_rgb = lm.rgb;
    float vol_spec = lm.w;
    float light_luma = dot(light_rgb, float3(0.299f, 0.587f, 0.114f));

    // Subterranean ambient tint (cold slate concrete in normal mode, near-black void in blackout)
    float3 amb_tint = mix(float3(0.022f, 0.028f, 0.036f), float3(0.004f, 0.007f, 0.011f), u.blackout_mix);
    amb_tint += float3(0.020f, 0.003f, 0.002f) * u.alert_level;
    float3 total_light = light_rgb + amb_tint * u.ambient_level;

    float3 col = float3(0.0f);

    if (d_scene >= 0.0f) {
        // ---- ARCHITECTURAL BRUTALIST CONCRETE & GRATE FLOOR ----
        float2 tile = fract(p / 96.0f);
        float seam = smoothstep(0.022f, 0.004f, min(tile.x, 1.0f - tile.x))
                   + smoothstep(0.022f, 0.004f, min(tile.y, 1.0f - tile.y));
        float fbm_c = bml_fbm2(p * 0.024f);
        float grit = bml_noise2(p * 0.28f);
        float3 concrete = float3(0.24f, 0.255f, 0.265f) * (0.72f + 0.42f * fbm_c + 0.14f * (grit - 0.5f));
        concrete *= (1.0f - clamp(seam, 0.0f, 1.0f) * 0.48f);

        // Vault floor (right of x=815) has darker industrial epoxy resin + cyan containment rings
        float in_vault = smoothstep(810.0f, 824.0f, p.x);
        float3 vault_epoxy = float3(0.14f, 0.175f, 0.205f) * (0.80f + 0.30f * fbm_c);
        concrete = mix(concrete, vault_epoxy, in_vault);

        // Center corridor steel drainage grate (x in [76..788], y in [294..342])
        float grate_mask = smoothstep(26.0f, 22.0f, abs(p.y - 318.0f))
                         * smoothstep(74.0f, 82.0f, p.x)
                         * smoothstep(794.0f, 786.0f, p.x);
        if (grate_mask > 0.01f) {
            float slots_x = smoothstep(0.22f, 0.34f, fract(p.x * 0.125f));
            float slots_y = smoothstep(0.14f, 0.24f, abs(fract(p.y * 0.085f) - 0.5f) * 2.0f);
            float steel_bar = max(1.0f - slots_x, 1.0f - slots_y);
            float3 grate_col = mix(float3(0.032f, 0.036f, 0.042f), float3(0.26f, 0.28f, 0.30f), steel_bar);
            concrete = mix(concrete, grate_col, grate_mask * 0.92f);
        }

        // Yellow-black industrial hazard threshold striping at blast door x ~ 815
        float haz_zone = smoothstep(32.0f, 24.0f, abs(p.x - 815.0f))
                       * smoothstep(106.0f, 96.0f, abs(p.y - 318.0f));
        if (haz_zone > 0.01f) {
            float stripe = step(0.5f, fract((p.x + p.y) * 0.045f));
            float3 haz_col = mix(float3(0.06f, 0.06f, 0.065f), float3(0.76f, 0.56f, 0.08f), stripe);
            concrete = mix(concrete, haz_col, haz_zone * 0.62f);
        }

        // Painted containment floor rings around artifact pedestal (1115, 318)
        float d_art = length(p - float2(1115.0f, 318.0f));
        float ring1 = exp(-abs(d_art - 64.0f) * 0.55f);
        float ring2 = exp(-abs(d_art - 118.0f) * 0.45f);
        float ring_paint = clamp(ring1 + ring2 * 0.65f, 0.0f, 1.0f) * in_vault;
        concrete = mix(concrete, float3(0.46f, 0.62f, 0.68f), ring_paint * 0.55f);

        // Tactical corridor floor center tick marks & painted boundary rails
        float rail_top = exp(-abs(p.y - 122.0f) * 0.75f) * (1.0f - in_vault);
        float rail_bot = exp(-abs(p.y - 514.0f) * 0.75f) * (1.0f - in_vault);
        concrete = mix(concrete, float3(0.50f, 0.44f, 0.26f), clamp(rail_top + rail_bot, 0.0f, 1.0f) * 0.35f);

        // Contact ambient occlusion hugging base of every pillar, wall, and blast door
        float contact_ao = mix(0.28f, 1.0f, smoothstep(0.0f, 22.0f, d_scene));
        col = concrete * total_light * contact_ao;

        // Add subtle emissive floor containment glow near anomaly rings
        col += float3(0.04f, 0.26f, 0.34f) * ring1 * (0.25f + 0.75f * u.anomaly_pulse);

        // Subtle fine airborne dust motes sparkling strictly inside lit beams!
        if (u.dust_density > 0.01f && light_luma > 0.08f) {
            float2 d_uv1 = p * 0.068f + float2(u.time_s * 0.42f, -u.time_s * 0.24f);
            float2 d_uv2 = p * 0.115f - float2(u.time_s * 0.34f, u.time_s * 0.48f);
            float2 g1 = floor(d_uv1);
            float2 f1 = fract(d_uv1) - 0.5f;
            float2 off1 = float2(bml_hash21(g1) - 0.5f, bml_hash21(g1 + 19.7f) - 0.5f) * 0.62f;
            float mote1 = smoothstep(0.055f, 0.008f, length(f1 - off1)) * step(0.84f, bml_hash21(g1 + 7.3f));

            float2 g2 = floor(d_uv2);
            float2 f2 = fract(d_uv2) - 0.5f;
            float2 off2 = float2(bml_hash21(g2 + 41.1f) - 0.5f, bml_hash21(g2 + 83.2f) - 0.5f) * 0.62f;
            float mote2 = smoothstep(0.048f, 0.006f, length(f2 - off2)) * step(0.88f, bml_hash21(g2 + 11.9f));

            float mote = (mote1 * 0.60f + mote2 * 0.45f) * u.dust_density;
            col += light_rgb * mote * (0.45f + vol_spec * 0.55f);
        }
    } else {
        // ---- SOLID OCCLUDER GEOMETRY (Beveled Steel Doors, Concrete Pillars, Walls, Lurking Entity) ----
        float edge_depth = -d_scene;
        // Estimate crisp outward SDF normal via 2-tap finite difference for 3D architectural bevels
        float e = 1.25f;
        float nx = bml_scene_sdf_fast(p + float2(e, 0.0f), occs, u.occluder_count) - d_scene;
        float ny = bml_scene_sdf_fast(p + float2(0.0f, e), occs, u.occluder_count) - d_scene;
        float2 bevel_n = normalize(float2(nx, ny) + float2(1e-5f));
        float bevel_rim = smoothstep(8.5f, 0.0f, edge_depth);
        float top_bevel = clamp(dot(bevel_n, normalize(float2(-0.45f, -0.89f))) * 0.5f + 0.5f, 0.0f, 1.0f);

        if (hit_kind == BML_OCC_ENTITY) {
            // Terrifying pitch-black silhouette with razor-thin backlit rim glow!
            float rim_catch = exp(-edge_depth * 0.42f);
            float3 body = float3(0.008f, 0.010f, 0.014f);
            float3 rim_light = light_rgb * rim_catch * 0.95f;
            // Subtle eerie cold-cyan ocular pinpricks facing the corridor when backlit
            Occluder ent = occs[hit_idx];
            float2 eq = bml_rot2_cs(p - ent.pos, ent.extra.y, ent.extra.z);
            float s = max(ent.half_size.x, 12.0f);
            float d_eye1 = length(eq - float2(-s * 0.24f, -s * 0.14f));
            float d_eye2 = length(eq - float2(-s * 0.24f,  s * 0.14f));
            float eyes = (exp(-d_eye1 * 0.95f) + exp(-d_eye2 * 0.95f)) * (0.25f + 0.75f * u.blackout_mix);
            col = body + rim_light + float3(0.32f, 0.92f, 1.00f) * eyes * 1.15f;
        } else if (hit_kind == BML_OCC_BLAST_DOOR) {
            // Beveled armored steel hydraulic blast door with hazard stripes & hydraulic ribs
            float steel_grain = bml_noise2(float2(p.x * 0.35f, p.y * 0.06f));
            float rib = smoothstep(0.18f, 0.04f, abs(fract(p.y * 0.062f) - 0.5f));
            float3 steel = float3(0.16f, 0.18f, 0.205f) * (0.82f + 0.28f * steel_grain);
            steel = mix(steel, float3(0.07f, 0.08f, 0.095f), rib * 0.55f);
            // Caution chevron stripe along door leading edge
            if ((hit_flags & 4u) != 0u && edge_depth < 9.5f) {
                float st = step(0.5f, fract((p.x + p.y) * 0.08f));
                steel = mix(steel, mix(float3(0.06f, 0.06f, 0.06f), float3(0.82f, 0.56f, 0.08f), st), 0.78f);
            }
            float3 bevel_col = steel * (0.55f + 0.85f * bevel_rim * top_bevel);
            col = bevel_col * (total_light * 1.15f + float3(0.045f, 0.052f, 0.062f));
            // Specular razor edge glint catching flashlight/anomaly light
            col += light_rgb * exp(-edge_depth * 0.65f) * 0.85f;
        } else if (hit_kind == BML_OCC_PILLAR) {
            // Heavy steel-collared octagonal concrete containment pillar
            float grain = bml_noise2(p * 0.22f);
            float3 cap = float3(0.11f, 0.12f, 0.135f) * (0.84f + 0.28f * grain);
            float collar = smoothstep(7.0f, 3.0f, edge_depth) * smoothstep(0.0f, 2.5f, edge_depth);
            cap = mix(cap, float3(0.24f, 0.26f, 0.29f), collar * 0.65f);
            // Center recessed bolt plate on pillar top
            Occluder pil = occs[hit_idx];
            float d_cap = length(p - pil.pos);
            float inner_ring = exp(-abs(d_cap - pil.half_size.x * 0.45f) * 0.85f);
            cap = mix(cap, float3(0.05f, 0.055f, 0.065f), inner_ring * 0.70f);
            col = cap * (total_light * 0.95f + float3(0.032f, 0.036f, 0.044f) * (0.65f + 0.70f * top_bevel));
            col += light_rgb * exp(-edge_depth * 0.55f) * 0.92f;
        } else {
            // Brutalist reinforced concrete walls & angled blast baffles
            float grain = bml_fbm2(p * 0.05f);
            float3 wall = float3(0.095f, 0.104f, 0.115f) * (0.80f + 0.35f * grain);
            float trim = smoothstep(5.5f, 0.5f, edge_depth);
            wall = mix(wall, float3(0.21f, 0.225f, 0.245f), trim * 0.45f);
            col = wall * (total_light * 0.88f + float3(0.025f, 0.030f, 0.038f) * (0.6f + 0.7f * top_bevel));
            col += light_rgb * exp(-edge_depth * 0.60f) * 0.72f;
        }
    }

    // ACES filmic tonemap + subtle CRT scanline & film grain polish
    col *= max(u.exposure, 0.1f);
    col = bml_aces_tonemap(col);
    col = pow(max(col, float3(0.0f)), float3(1.0f / 2.2f));

    if (u.crt_grain > 0.001f) {
        float scan = 1.0f - (0.045f * u.crt_grain) * (0.5f + 0.5f * sin(p.y * 3.14159265f));
        float grain = (bml_hash21(p + float2(u.time_s * 37.0f, u.time_s * 19.0f)) - 0.5f) * (0.032f * u.crt_grain);
        // Subtle optical lens vignette around floorplan perimeter
        float2 vn = (p - float2(640.0f, 0.5f * (u.vp_top + u.vp_bottom))) / float2(640.0f, max(0.5f * (u.vp_bottom - u.vp_top), 1.0f));
        float vig = 1.0f - clamp(dot(vn, vn) * (0.20f + 0.16f * u.blackout_mix), 0.0f, 0.48f);
        col = clamp(col * scan * vig + float3(grain), 0.0f, 1.0f);
    }

    return col;
}

// ============================================================================
// PASS 1: Soft-Shadow SDF Raymarched HDR Lightmap -> RGBA16F Texture
// ============================================================================
kernel void lighting_raymarch_lightmap(
    constant LightingUniforms& u [[buffer(0)]],
    device const Occluder* occs [[buffer(1)]],
    device const Light* lights [[buffer(2)]],
    texture2d<half, access::write> out_lightmap [[texture(0)]],
    uint2 gid [[thread_position_in_grid]]
) {
    uint lm_w = out_lightmap.get_width();
    uint lm_h = out_lightmap.get_height();
    if (gid.x >= lm_w || gid.y >= lm_h) return;
    float2 uv = (float2(gid) + 0.5f) / float2(float(lm_w), float(lm_h));
    float2 p = uv * float2(float(u.width) * u.scale_x, float(u.height) * u.scale_y);
    half4 lm = bml_eval_lightmap_pixel(p, u, occs, lights);
    out_lightmap.write(lm, gid);
}

// ============================================================================
// PASS 2: Architectural Concrete/Grate + Beveled Steel + Dust + ACES -> BGRA8
// ============================================================================
kernel void lighting_composite_scene(
    constant LightingUniforms& u [[buffer(0)]],
    device const Occluder* occs [[buffer(1)]],
    device uchar4* out_bgra [[buffer(2)]],
    texture2d<half, access::sample> in_lightmap [[texture(0)]],
    uint2 gid [[thread_position_in_grid]]
) {
    if (gid.x >= u.width || gid.y >= u.height) return;
    constexpr sampler lm_samp(coord::normalized, filter::linear, address::clamp_to_edge);
    float2 uv = (float2(gid) + 0.5f) / float2(float(u.width), float(u.height));
    float2 p = float2((float(gid.x) + 0.5f) * u.scale_x, (float(gid.y) + 0.5f) * u.scale_y);
    float4 lm = float4(in_lightmap.sample(lm_samp, uv));
    float3 srgb = bml_shade_floorplan_pixel(p, lm, u, occs);
    uchar cr = uchar(clamp(srgb.r, 0.0f, 1.0f) * 255.0f + 0.5f);
    uchar cg = uchar(clamp(srgb.g, 0.0f, 1.0f) * 255.0f + 0.5f);
    uchar cb = uchar(clamp(srgb.b, 0.0f, 1.0f) * 255.0f + 0.5f);
    out_bgra[gid.y * u.width + gid.x] = uchar4(cb, cg, cr, 255u);
}

#endif // BM_LIGHTING_MSL_INCLUDED
