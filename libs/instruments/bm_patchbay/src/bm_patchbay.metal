#include <metal_stdlib>
using namespace metal;

#ifndef BM_PATCHBAY_MSL_INCLUDED
#define BM_PATCHBAY_MSL_INCLUDED

constant uint BMPB_MAX_JACKS = 32u;
constant uint BMPB_MAX_CABLES = 16u;
constant uint BMPB_NODES_PER_CABLE = 16u;

struct BmpbJackGpu {
    float x;
    float y;
    float role;        // 0 = output/source, 1 = input/sink, 2 = proc_in, 3 = proc_out
    float led_level;   // 0..1 live activity halo
    float signal_amp;  // 0..1 normalized signal
    float signal_freq; // Hz
    float accent_id;   // 0=amber, 1=emerald, 2=cyan, 3=crimson
    float plugged;     // 0 or 1
};

struct BmpbCableGpu {
    float active;      // >0.5 active
    float style;       // 0=BakeliteBlack, 1=OxbloodCloth, 2=CopperBraid, 3=CryoCyan, 4=HazardAmber
    float signal_amp;  // 0..1 routed signal amplitude
    float pulse_phase; // advancing phase for traveling voltage pulses
    float pulse_speed; // spatial pulse repetition
    float overload;    // 0..1 crimson arc surge
    float bb_min_x;
    float bb_min_y;
    float bb_max_x;
    float bb_max_y;
    float end_a_z;     // 0=seated in jack, >0 lifted/dragging
    float end_b_z;     // 0=seated in jack, >0 lifted/dragging
};

struct BmpbSurfaceUniforms {
    float width;
    float height;
    float time_s;
    float light_x;
    float light_y;
    float light_z;
    float light_warmth;
    float jack_count;
    float cable_count;
    float overload_level;
    float seismic_level;
    float hovered_jack;
    float pad0;
    float pad1;
    float pad2;
    float pad3;
};

inline float bmpb_clamp01(float x) {
    return clamp(x, 0.0f, 1.0f);
}

inline float bmpb_hash21(float2 p) {
    p = fract(p * float2(127.34f, 311.71f));
    p += dot(p, p + 34.53f);
    return fract(p.x * p.y);
}

inline float bmpb_noise2(float2 p) {
    float2 i = floor(p);
    float2 f = fract(p);
    f = f * f * (3.0f - 2.0f * f);
    float a = bmpb_hash21(i);
    float b = bmpb_hash21(i + float2(1.0f, 0.0f));
    float c = bmpb_hash21(i + float2(0.0f, 1.0f));
    float d = bmpb_hash21(i + float2(1.0f, 1.0f));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

inline float bmpb_sd_round_box(float2 p, float2 b, float r) {
    float2 q = abs(p) - b + float2(r);
    return min(max(q.x, q.y), 0.0f) + length(max(q, 0.0f)) - r;
}

inline float bmpb_sd_hex(float2 p, float r) {
    const float3 k = float3(-0.866025404f, 0.5f, 0.577350269f);
    p = abs(p);
    p -= 2.0f * min(dot(k.xy, p), 0.0f) * k.xy;
    p -= float2(clamp(p.x, -k.z * r, k.z * r), r);
    return length(p) * sign(p.y);
}

inline float3 bmpb_light_dir(float2 p, float3 light_pos) {
    return normalize(float3(light_pos.x - p.x, light_pos.y - p.y, max(light_pos.z, 140.0f)));
}

inline float3 bmpb_light_rgb(float warmth) {
    float3 cool_day = float3(0.95f, 0.98f, 1.05f);
    float3 warm_tung = float3(1.14f, 0.88f, 0.62f);
    return mix(cool_day, warm_tung, bmpb_clamp01(warmth));
}

inline float3 bmpb_accent_rgb(uint accent_id) {
    if (accent_id == 0u) return float3(1.00f, 0.62f, 0.16f); // Warm Amber
    if (accent_id == 1u) return float3(0.18f, 0.94f, 0.54f); // Phosphor Emerald
    if (accent_id == 2u) return float3(0.24f, 0.88f, 1.00f); // Cryo Cyan
    return float3(1.00f, 0.20f, 0.16f);                      // Overload Crimson
}

inline float bmpb_ggx(float3 N, float3 V, float3 L, float rough) {
    float3 H = normalize(V + L);
    float ndh = max(dot(N, H), 0.0f);
    float ndl = max(dot(N, L), 0.0f);
    float ndv = max(dot(N, V), 1e-3f);
    float a = max(rough * rough, 0.008f);
    float a2 = a * a;
    float denom = ndh * ndh * (a2 - 1.0f) + 1.0f;
    float D = a2 / max(3.14159265f * denom * denom, 1e-5f);
    float k = (rough + 1.0f) * (rough + 1.0f) * 0.125f;
    float gv = ndv / (ndv * (1.0f - k) + k);
    float gl = ndl / (ndl * (1.0f - k) + k);
    return (D * gv * gl) / max(4.0f * ndv * ndl + 0.08f, 0.08f);
}

inline float3 bmpb_fresnel(float cos_theta, float3 F0) {
    float t = pow(1.0f - bmpb_clamp01(cos_theta), 5.0f);
    return F0 + (1.0f - F0) * t;
}

inline float3 bmpb_env(float3 R, float rough, float warmth) {
    float3 lcol = bmpb_light_rgb(warmth);
    float up = bmpb_clamp01(R.z * 0.5f + 0.5f);
    float3 base_env = mix(float3(0.045f, 0.050f, 0.058f), float3(0.24f, 0.23f, 0.22f), up);
    float sb1 = smoothstep(0.54f - rough * 0.34f, 0.94f, dot(normalize(R), normalize(float3(-0.34f, -0.46f, 0.82f))));
    float sb2 = smoothstep(0.62f - rough * 0.34f, 0.96f, dot(normalize(R), normalize(float3(0.62f, 0.24f, 0.74f))));
    float horizon = exp(-abs(R.y) * 5.0f) * (1.0f - rough * 0.65f);
    float3 env = base_env * (1.0f - 0.34f * horizon);
    env += lcol * (1.30f * sb1 + 0.58f * sb2) * mix(1.0f, 0.36f, rough);
    return env;
}

inline float3 bmpb_pbr(
    float3 N,
    float3 V,
    float3 L,
    float3 albedo,
    float metallic,
    float rough,
    float warmth
) {
    float3 lcol = bmpb_light_rgb(warmth);
    float ndl = max(dot(N, L), 0.0f);
    float3 F0 = mix(float3(0.04f), albedo, metallic);
    float3 F = bmpb_fresnel(max(dot(N, V), 0.0f), F0);
    float spec = bmpb_ggx(N, V, L, rough);
    float3 kd = (1.0f - F) * (1.0f - metallic);
    float3 diff = kd * albedo * (0.24f + 0.88f * ndl) * lcol;
    float3 L2 = normalize(float3(0.42f, 0.56f, 0.72f));
    diff += kd * albedo * float3(0.14f, 0.17f, 0.22f) * max(dot(N, L2), 0.0f);
    float3 R = reflect(-V, N);
    float3 env = bmpb_env(R, rough, warmth) * F * mix(0.28f, 1.02f, metallic);
    return diff + F * spec * ndl * lcol * 1.45f + env;
}

// ============================================================================
// 1. PHYSICAL 1/4" BRASS TRS PANEL JACK (Hex Nut + Recessed Bore + LED Halo)
// ============================================================================
inline float3 bmpb_shade_jack(
    float3 bg,
    float2 p,
    BmpbJackGpu j,
    bool hovered,
    float overload_level,
    float3 light_pos,
    float warmth
) {
    float2 center = float2(j.x, j.y);
    float2 q = p - center;
    float r = length(q);
    if (r > 48.0f && (abs(q.x) > 46.0f || abs(q.y + 34.0f) > 16.0f)) return bg;

    float3 L = bmpb_light_dir(p, light_pos);
    float3 V = float3(0.0f, 0.0f, 1.0f);
    float3 col = bg;

    // 1) Riveted anodized label plate above jack (cy - 34)
    float2 lq = q - float2(0.0f, -34.0f);
    float d_lbl = bmpb_sd_round_box(lq, float2(38.0f, 9.5f), 2.5f);
    float lbl_m = smoothstep(0.75f, -0.65f, d_lbl);
    if (lbl_m > 0.001f) {
        bool is_out = (j.role < 0.5f || j.role > 2.5f);
        float3 plate_alb = is_out ? float3(0.13f, 0.10f, 0.06f) : float3(0.042f, 0.046f, 0.054f);
        float3 N_pl = normalize(float3(0.0f, (bmpb_noise2(p * 0.6f) - 0.5f) * 0.06f, 1.0f));
        float3 pcol = bmpb_pbr(N_pl, V, L, plate_alb, is_out ? 0.65f : 0.45f, 0.42f, warmth);
        // Subtle brass hairline rim around output label plates
        float rim = exp(-abs(d_lbl + 1.1f) * 1.4f);
        pcol += (is_out ? float3(0.62f, 0.46f, 0.20f) : float3(0.24f, 0.27f, 0.32f)) * rim * 0.55f;
        // Two tiny side brass rivets
        float rv_l = smoothstep(2.0f, 1.0f, length(lq - float2(-33.5f, 0.0f)));
        float rv_r = smoothstep(2.0f, 1.0f, length(lq - float2( 33.5f, 0.0f)));
        float rv = max(rv_l, rv_r);
        if (rv > 0.001f) {
            pcol = mix(pcol, float3(0.56f, 0.45f, 0.24f), rv * 0.85f);
        }
        col = mix(col, pcol, lbl_m);
    }

    if (r > 36.0f) return col;

    // 2) Chamfered dark recessed shadow ring around socket washer
    float d_ring = r - 21.5f;
    float sh_ring = (1.0f - smoothstep(-1.5f, 5.5f, d_ring)) * 0.55f;
    col *= (1.0f - sh_ring);

    // Subtle hover focus halo when cursor targets this jack
    if (hovered) {
        float hov_ring = exp(-abs(r - 22.8f) * 0.55f);
        col += float3(1.00f, 0.78f, 0.34f) * hov_ring * 0.55f;
    }

    // 3) Knurled flat stainless/dark-steel mounting washer beneath hex nut
    float wash_m = smoothstep(20.6f, 19.6f, r);
    if (wash_m > 0.001f) {
        float2 rn = q / max(r, 1e-4f);
        float bevel = smoothstep(17.0f, 20.2f, r);
        float3 N_w = normalize(float3(rn.x * bevel * 0.58f, rn.y * bevel * 0.58f, 0.82f));
        float3 wcol = bmpb_pbr(N_w, V, L, float3(0.22f, 0.23f, 0.25f), 0.86f, 0.30f, warmth);
        col = mix(col, wcol, wash_m);
    }

    // 4) Machined 6-sided brass hex mounting nut with chamfered crown
    float d_hex = bmpb_sd_hex(q, 16.5f);
    // Cast micro-shadow from hex nut onto washer
    float2 hsh_off = (-L.xy / max(L.z, 0.45f)) * 2.6f;
    float d_hsh = bmpb_sd_hex(q - hsh_off, 16.5f);
    col *= (1.0f - (1.0f - smoothstep(-1.0f, 3.2f, d_hsh)) * 0.44f);

    float hex_m = smoothstep(0.75f, -0.65f, d_hex);
    if (hex_m > 0.001f) {
        float2 rn = q / max(r, 1e-4f);
        float edge_t = smoothstep(-4.2f, 0.0f, d_hex);
        float crown = smoothstep(12.0f, 16.5f, r);
        float brush = (bmpb_noise2(float2(atan2(q.y, q.x) * 8.0f, r * 1.6f)) - 0.5f) * 0.045f;
        float3 N_hex = normalize(float3(rn.x * (0.14f + 0.52f * edge_t + 0.20f * crown),
                                        rn.y * (0.14f + 0.52f * edge_t + 0.20f * crown),
                                        0.86f));
        // Vintage aged brass alloy with slight oxidation in crevices
        float3 brass_alb = mix(float3(0.76f, 0.58f, 0.26f), float3(0.54f, 0.40f, 0.17f), edge_t * 0.55f) + float3(brush);
        float3 hcol = bmpb_pbr(N_hex, V, L, brass_alb, 0.92f, 0.22f, warmth);
        // Machined chamfer ring catchlight around the inner nut circle
        float catch_r = exp(-abs(r - 13.6f) * 1.1f);
        hcol += bmpb_light_rgb(warmth) * catch_r * 0.28f;
        col = mix(col, hcol, hex_m);
    }

    // 5) Threaded brass sleeve collar (r = 9.2..12.2)
    float collar_m = smoothstep(12.2f, 11.4f, r);
    if (collar_m > 0.001f) {
        float2 rn = q / max(r, 1e-4f);
        float ridge = sin(r * 4.2f) * 0.18f;
        float3 N_col = normalize(float3(rn.x * (0.35f + ridge), rn.y * (0.35f + ridge), 0.90f));
        float3 ccol = bmpb_pbr(N_col, V, L, float3(0.68f, 0.54f, 0.28f), 0.94f, 0.18f, warmth);
        col = mix(col, ccol, collar_m);
    }

    // 6) Deep circular 1/4" TRS bore interior (r < 8.8)
    float bore_m = smoothstep(9.0f, 8.2f, r);
    if (bore_m > 0.001f) {
        float2 rn = q / max(r, 1e-4f);
        float inner_rim = smoothstep(5.5f, 8.6f, r);
        float rim_lit = max(dot(float3(-rn.x, -rn.y, 0.35f), L), 0.0f);
        // Dark machined interior with faint brass contact leaf reflection
        float3 bore_col = float3(0.014f, 0.015f, 0.018f) + float3(0.16f, 0.12f, 0.06f) * inner_rim * rim_lit;
        // Contact spring glimpse inside unplugged socket
        float leaf = smoothstep(2.4f, 1.0f, abs(q.x - 4.6f)) * smoothstep(5.0f, 2.0f, abs(q.y));
        bore_col += float3(0.14f, 0.11f, 0.06f) * leaf * (1.0f - j.plugged);
        col = mix(col, bore_col, bore_m);
    }

    // 7) Live signal-activity jewel LED halo at upper-right of jack (+23, -18)
    float2 led_q = q - float2(23.5f, -17.5f);
    float d_led = length(led_q);
    uint acc_id = (overload_level > 0.45f && j.signal_amp > 0.08f) ? 3u : uint(clamp(j.accent_id + 0.5f, 0.0f, 3.0f));
    float3 led_rgb = bmpb_accent_rgb(acc_id);
    float led_pwr = bmpb_clamp01(0.08f + j.led_level * 0.92f + overload_level * 0.35f * j.signal_amp);

    // Chrome LED bezel
    float bezel_m = smoothstep(5.6f, 4.8f, d_led);
    if (bezel_m > 0.001f) {
        float2 ln = led_q / max(d_led, 1e-4f);
        float3 N_b = normalize(float3(ln.x * 0.6f, ln.y * 0.6f, 0.8f));
        float3 bcol = bmpb_pbr(N_b, V, L, float3(0.45f, 0.47f, 0.50f), 0.92f, 0.20f, warmth);
        col = mix(col, bcol, bezel_m);
    }
    // Domed jewel glass lens
    float glass_m = smoothstep(3.8f, 3.0f, d_led);
    if (glass_m > 0.001f) {
        float2 ln = led_q / 3.5f;
        float nz = sqrt(max(0.08f, 1.0f - dot(ln, ln)));
        float3 N_g = normalize(float3(ln.x, ln.y, nz));
        float spec_g = bmpb_ggx(N_g, V, L, 0.06f);
        float core = exp(-d_led * d_led * 0.18f);
        float3 gcol = mix(led_rgb * 0.12f, led_rgb * (1.25f + 1.15f * core), led_pwr);
        gcol += float3(1.0f, 0.96f, 0.90f) * (spec_g * 0.75f + core * led_pwr * 0.55f);
        col = mix(col, gcol, glass_m);
    }
    // Soft bloom halo cast onto the surrounding panel
    float halo = exp(-max(d_led - 2.5f, 0.0f) * 0.14f) * led_pwr * (0.16f + 0.24f * j.signal_amp);
    col += led_rgb * halo;

    return col;
}

// ============================================================================
// 2. KNURLED BRASS 1/4" TRS PLUG BARREL (Seated in Socket or Dragged)
// ============================================================================
inline float3 bmpb_shade_plug(
    float3 bg,
    float2 p,
    float2 anchor,
    float2 tang_dir,
    uint style_id,
    float lift_z,
    float pulse_glow,
    float overload_level,
    float3 light_pos,
    float warmth
) {
    float2 q = p - anchor;
    if (length(q) > 44.0f) return bg;

    float3 L = bmpb_light_dir(p, light_pos);
    float3 V = float3(0.0f, 0.0f, 1.0f);
    float3 col = bg;

    // Projected shadow of protruding brass plug barrel onto panel & hex nut
    float z_h = 12.0f + lift_z * 26.0f;
    float2 sh_off = (-L.xy / max(L.z, 0.42f)) * z_h * 0.55f;
    float d_sh = length(q - sh_off) - 12.5f;
    float sh_soft = 5.5f + lift_z * 9.0f;
    float sh_m = (1.0f - smoothstep(-2.0f, sh_soft, d_sh)) * mix(0.62f, 0.36f, bmpb_clamp01(lift_z));
    col *= (1.0f - sh_m);

    // Slight parallax lift toward camera when grabbed/lifted
    float2 pc = q - float2(0.0f, -lift_z * 4.5f);
    float r = length(pc);

    // Tapered rubber/anodized strain-relief boot emerging along cord tangent
    float2 dir = normalize(tang_dir + float2(0.0f, 0.001f));
    float2 perp = float2(-dir.y, dir.x);
    float proj = dot(pc, dir);
    float side = dot(pc, perp);
    if (proj > 5.0f && proj < 26.0f) {
        float t_boot = bmpb_clamp01((proj - 5.0f) / 21.0f);
        float boot_r = mix(8.6f, 5.4f, t_boot);
        float d_boot = abs(side) - boot_r;
        float boot_m = smoothstep(0.8f, -0.6f, d_boot) * smoothstep(26.0f, 23.0f, proj);
        if (boot_m > 0.001f) {
            float u = clamp(side / max(boot_r, 1.0f), -1.0f, 1.0f);
            float nz = sqrt(max(0.08f, 1.0f - u * u));
            float rib = sin(proj * 1.9f) * 0.16f;
            float3 N_b = normalize(float3(perp.x * u + dir.x * rib, perp.y * u + dir.y * rib, nz));
            float3 boot_alb = (style_id == 1u) ? float3(0.16f, 0.04f, 0.04f)
                            : (style_id == 2u) ? float3(0.14f, 0.10f, 0.06f)
                            : float3(0.055f, 0.058f, 0.064f);
            float3 bcol = bmpb_pbr(N_b, V, L, boot_alb, 0.18f, 0.46f, warmth);
            col = mix(col, bcol, boot_m);
        }
    }

    // Outer stepped brass barrel shoulder (r <= 12.2)
    float body_m = smoothstep(12.6f, 11.7f, r);
    if (body_m > 0.001f) {
        float2 rn = pc / max(r, 1e-4f);
        float ang = atan2(pc.y, pc.x);
        // Fine diamond knurling around the brass grip collar (r = 7.2..11.4)
        float knurl_band = smoothstep(6.8f, 7.6f, r) * smoothstep(11.8f, 10.8f, r);
        float k_pat = sin(ang * 28.0f + r * 2.1f) * sin(ang * 28.0f - r * 2.1f);
        float knurl = k_pat * knurl_band;

        float bevel = smoothstep(9.2f, 12.2f, r);
        float3 N_br = normalize(float3(rn.x * (0.28f + 0.54f * bevel) + knurl * 0.22f,
                                       rn.y * (0.28f + 0.54f * bevel) - knurl * 0.22f,
                                       0.84f));
        float3 brass = mix(float3(0.86f, 0.68f, 0.32f), float3(0.62f, 0.45f, 0.19f), knurl_band * (0.28f - 0.22f * k_pat));
        float3 bcol = bmpb_pbr(N_br, V, L, brass, 0.95f, 0.18f + 0.12f * knurl_band, warmth);

        // Color-coded anodized insulator band ring (r = 5.4..7.2) identifying cable style!
        float ring_m = smoothstep(7.3f, 6.8f, r) * smoothstep(4.8f, 5.4f, r);
        if (ring_m > 0.001f) {
            float3 ring_rgb = (style_id == 0u) ? float3(0.14f, 0.15f, 0.17f)
                            : (style_id == 1u) ? float3(0.62f, 0.12f, 0.12f)
                            : (style_id == 2u) ? float3(0.84f, 0.50f, 0.22f)
                            : (style_id == 3u) ? float3(0.14f, 0.72f, 0.88f)
                            :                    float3(0.95f, 0.56f, 0.10f);
            float3 rcol = bmpb_pbr(N_br, V, L, ring_rgb, 0.35f, 0.32f, warmth);
            float3 p_rgb = (overload_level > 0.4f) ? float3(1.0f, 0.24f, 0.18f) : float3(1.0f, 0.72f, 0.26f);
            rcol += p_rgb * pulse_glow * 0.45f;
            bcol = mix(bcol, rcol, ring_m);
        }

        // Concave machined brass end-cap cap (r < 5.0)
        float cap_m = smoothstep(5.2f, 4.4f, r);
        if (cap_m > 0.001f) {
            float3 N_cap = normalize(float3(-rn.x * 0.28f * (r / 5.0f), -rn.y * 0.28f * (r / 5.0f), 0.96f));
            float3 cap_c = bmpb_pbr(N_cap, V, L, float3(0.92f, 0.76f, 0.40f), 0.96f, 0.14f, warmth);
            bcol = mix(bcol, cap_c, cap_m);
        }

        col = mix(col, bcol, body_m);
    }

    return col;
}

// ============================================================================
// 3. REAL-TIME VERLET CATENARY CABLE SHADOW & WOVEN BRAID PBR SHADER
// ============================================================================
struct BmpbCableHit {
    float dist;     // distance to centerline (px)
    float signed_u; // -1..+1 across cable width
    float arc_s;    // 0..1 along cable
    float z_h;      // height above panel (px)
    float2 tang;    // unit tangent along cable
};

inline float4 bmpb_catmull_rom(float4 p0, float4 p1, float4 p2, float4 p3, float t) {
    float t2 = t * t;
    float t3 = t2 * t;
    return 0.5f * ((2.0f * p1)
        + (-p0 + p2) * t
        + (2.0f * p0 - 5.0f * p1 + 4.0f * p2 - p3) * t2
        + (-p0 + 3.0f * p1 - 3.0f * p2 + p3) * t3);
}

inline BmpbCableHit bmpb_eval_cable_sdf(
    float2 p,
    device const float4* nodes,
    uint base_idx,
    float radius
) {
    BmpbCableHit best;
    best.dist = 1e6f;
    best.signed_u = 0.0f;
    best.arc_s = 0.0f;
    best.z_h = 0.0f;
    best.tang = float2(1.0f, 0.0f);

    // Smooth Catmull-Rom 2-subsegment curve evaluation eliminates all polygon corners
    for (uint s = 0u; s < BMPB_NODES_PER_CABLE - 1u; s++) {
        uint i0 = (s == 0u) ? 0u : (s - 1u);
        uint i1 = s;
        uint i2 = s + 1u;
        uint i3 = (s + 2u < BMPB_NODES_PER_CABLE) ? (s + 2u) : (BMPB_NODES_PER_CABLE - 1u);

        float4 p0 = nodes[base_idx + i0];
        float4 p1 = nodes[base_idx + i1];
        float4 p2 = nodes[base_idx + i2];
        float4 p3 = nodes[base_idx + i3];
        float4 pm = bmpb_catmull_rom(p0, p1, p2, p3, 0.5f);

        for (uint sub = 0u; sub < 2u; sub++) {
            float4 na = (sub == 0u) ? p1 : pm;
            float4 nb = (sub == 0u) ? pm : p2;
            float2 a = na.xy;
            float2 b = nb.xy;
            float2 ba = b - a;
            float len2 = dot(ba, ba);
            float inv_len2 = 1.0f / max(len2, 1e-4f);
            float2 pa = p - a;
            float h = clamp(dot(pa, ba) * inv_len2, 0.0f, 1.0f);
            float2 closest = a + ba * h;
            float2 diff = p - closest;
            float d = length(diff);
            if (d < best.dist) {
                best.dist = d;
                float seg_len = sqrt(max(len2, 1e-4f));
                float2 tang = ba / seg_len;
                float2 perp = float2(-tang.y, tang.x);
                best.tang = tang;
                best.signed_u = clamp(dot(diff, perp) / max(radius, 1.0f), -1.0f, 1.0f);
                best.arc_s = mix(na.w, nb.w, h);
                best.z_h = mix(na.z, nb.z, h);
            }
        }
    }
    return best;
}

// Soft projected drop-shadow offset by cable droop height z_h
inline float bmpb_eval_cable_shadow(
    float2 p,
    BmpbCableGpu c,
    device const float4* nodes,
    uint base_idx,
    float radius,
    float3 light_pos
) {
    if (c.active < 0.5f) return 0.0f;
    // Quick bounding-box reject expanded for max shadow projection
    if (p.x < c.bb_min_x - 52.0f || p.x > c.bb_max_x + 52.0f ||
        p.y < c.bb_min_y - 42.0f || p.y > c.bb_max_y + 64.0f) {
        return 0.0f;
    }

    float3 L = bmpb_light_dir(p, light_pos);
    float2 sh_dir = -L.xy / max(L.z, 0.42f);

    float max_sh = 0.0f;
    for (uint s = 0u; s < BMPB_NODES_PER_CABLE - 1u; s++) {
        float4 na = nodes[base_idx + s];
        float4 nb = nodes[base_idx + s + 1u];
        // Offset each segment endpoint by its physical droop height z above faceplate!
        float2 sa = na.xy + sh_dir * (na.z * 0.92f + 4.5f);
        float2 sb = nb.xy + sh_dir * (nb.z * 0.92f + 4.5f);
        float2 ba = sb - sa;
        float len2 = max(dot(ba, ba), 1e-4f);
        float h = clamp(dot(p - sa, ba) / len2, 0.0f, 1.0f);
        float d = length((p - sa) - ba * h);
        float z_mid = mix(na.z, nb.z, h);
        float soft = 4.5f + z_mid * 0.46f;
        float sh_r = radius * (1.08f + z_mid * 0.014f);
        float alpha = (1.0f - smoothstep(sh_r - 2.0f, sh_r + soft, d)) * mix(0.74f, 0.36f, bmpb_clamp01(z_mid / 48.0f));
        max_sh = max(max_sh, alpha);
    }
    return max_sh;
}

inline float3 bmpb_shade_cable_body(
    float3 bg,
    float2 p,
    BmpbCableGpu c,
    device const float4* nodes,
    uint base_idx,
    float radius,
    float time_s,
    float3 light_pos,
    float warmth
) {
    if (c.active < 0.5f) return bg;
    if (p.x < c.bb_min_x - 16.0f || p.x > c.bb_max_x + 16.0f ||
        p.y < c.bb_min_y - 16.0f || p.y > c.bb_max_y + 16.0f) {
        return bg;
    }

    BmpbCableHit hit = bmpb_eval_cable_sdf(p, nodes, base_idx, radius);
    float d_edge = hit.dist - radius;
    if (d_edge > 14.0f) return bg;

    // Cable cleanly emerges from its own two knurled brass plug barrels (never paints on top of its own plug cap!)
    float d_own_a = length(p - nodes[base_idx].xy);
    float d_own_b = length(p - nodes[base_idx + BMPB_NODES_PER_CABLE - 1u].xy);
    float plug_clear = smoothstep(10.8f, 13.0f, min(d_own_a, d_own_b));
    if (plug_clear <= 0.001f) return bg;

    float3 col = bg;
    uint style_id = uint(clamp(c.style + 0.5f, 0.0f, 4.0f));

    // Traveling bioluminescent / amber / crimson voltage pulse along arc_s
    float wave_coord = hit.arc_s * (3.2f + c.pulse_speed * 2.4f) - c.pulse_phase;
    float pulse_a = pow(0.5f + 0.5f * sin(wave_coord * 6.2831853f), 5.0f);
    float pulse_b = pow(0.5f + 0.5f * sin(wave_coord * 12.56637f + 1.4f), 8.0f);
    float pulse_env = bmpb_clamp01(c.signal_amp) * (0.20f + 0.80f * pulse_a + 0.45f * pulse_b);

    // Overload crimson electrical surge arcs
    float arc_jitter = sin(hit.arc_s * 54.0f - time_s * 34.0f) * cos(hit.arc_s * 23.0f + time_s * 19.0f);
    float ov_arc = c.overload * (0.55f + 0.45f * smoothstep(0.15f, 0.85f, abs(arc_jitter)));

    float3 pulse_rgb = (style_id == 3u) ? float3(0.22f, 0.94f, 1.00f)
                     : (style_id == 4u) ? float3(1.00f, 0.68f, 0.14f)
                     : (style_id == 2u) ? float3(1.00f, 0.58f, 0.20f)
                     :                    float3(1.00f, 0.64f, 0.22f);
    pulse_rgb = mix(pulse_rgb, float3(1.00f, 0.18f, 0.14f), bmpb_clamp01(c.overload));

    // Soft volumetric glow aura hugging active/overloaded cable
    float aura_fall = exp(-max(d_edge, 0.0f) * 0.24f);
    col += pulse_rgb * aura_fall * (pulse_env * 0.26f + ov_arc * 0.46f);

    float mask = smoothstep(0.85f, -0.75f, d_edge);
    if (mask <= 0.001f) return col;

    // Cylindrical cross-section normal + woven cloth-braid micro-normal perturbation
    float u = hit.signed_u;
    float nz = sqrt(max(0.06f, 1.0f - u * u));
    float2 tang = hit.tang;
    float2 perp = float2(-tang.y, tang.x);

    // Arc-length textile coordinate (scaled to ~600px typical cable length)
    float s_px = hit.arc_s * 520.0f;
    float u_ang = asin(clamp(u, -0.99f, 0.99f));

    // Diagonal herringbone woven cloth-braid pattern!
    float diag_a = sin(s_px * 1.15f + u_ang * 5.2f);
    float diag_b = sin(s_px * 1.15f - u_ang * 5.2f);
    float weave_h = 0.5f * (diag_a * diag_b) + 0.25f * sin(s_px * 2.30f + u_ang * 10.4f);
    float weave_ds = cos(s_px * 1.15f + u_ang * 5.2f) * diag_b + diag_a * cos(s_px * 1.15f - u_ang * 5.2f);
    float weave_du = cos(s_px * 1.15f + u_ang * 5.2f) * diag_b - diag_a * cos(s_px * 1.15f - u_ang * 5.2f);

    // Style-specific physical material properties
    float3 albedo = float3(0.055f, 0.058f, 0.064f);
    float metallic = 0.06f;
    float rough = 0.42f;
    float bump_amp = 0.16f;

    if (style_id == 0u) {
        // BakeliteBlack: matte ribbed vintage vulcanized rubber jacket
        float rib = sin(s_px * 0.72f);
        albedo = float3(0.048f, 0.050f, 0.056f) * (0.90f + 0.12f * rib);
        metallic = 0.08f;
        rough = 0.36f;
        bump_amp = 0.09f;
    } else if (style_id == 1u) {
        // OxbloodCloth: classic 1962 Bell Telephone woven oxblood-burgundy fabric cord
        float strand = smoothstep(-0.3f, 0.5f, weave_h);
        albedo = mix(float3(0.22f, 0.032f, 0.038f), float3(0.46f, 0.075f, 0.068f), strand);
        // Subtle gold tracer thread woven into the oxblood braid
        float tracer = smoothstep(0.84f, 0.98f, diag_a);
        albedo = mix(albedo, float3(0.68f, 0.48f, 0.20f), tracer * 0.28f);
        metallic = 0.10f;
        rough = 0.58f;
        bump_amp = 0.26f;
    } else if (style_id == 2u) {
        // CopperBraid: exposed woven metallic braided copper shield mesh!
        float strand = smoothstep(-0.35f, 0.45f, weave_h);
        albedo = mix(float3(0.42f, 0.20f, 0.09f), float3(0.92f, 0.54f, 0.26f), strand);
        metallic = 0.90f;
        rough = 0.24f;
        bump_amp = 0.28f;
    } else if (style_id == 3u) {
        // CryoCyan: insulated braided cryo-instrumentation telemetry cable
        float strand = smoothstep(-0.3f, 0.5f, weave_h);
        albedo = mix(float3(0.04f, 0.19f, 0.26f), float3(0.14f, 0.56f, 0.68f), strand);
        metallic = 0.22f;
        rough = 0.34f;
        bump_amp = 0.20f;
    } else {
        // HazardAmber: industrial braided amber-ochre high-voltage cord with black tracer
        float strand = smoothstep(-0.3f, 0.5f, weave_h);
        albedo = mix(float3(0.42f, 0.20f, 0.03f), float3(0.88f, 0.48f, 0.08f), strand);
        float black_tr = smoothstep(0.76f, 0.94f, diag_b);
        albedo = mix(albedo, float3(0.08f, 0.06f, 0.04f), black_tr * 0.65f);
        metallic = 0.16f;
        rough = 0.44f;
        bump_amp = 0.24f;
    }

    float3 N_cyl = normalize(float3(perp.x * u, perp.y * u, nz));
    float3 N = normalize(N_cyl + float3(tang.x * weave_ds + perp.x * weave_du,
                                        tang.y * weave_ds + perp.y * weave_du,
                                        0.0f) * bump_amp);

    float3 L = bmpb_light_dir(p, light_pos);
    float3 V = float3(0.0f, 0.0f, 1.0f);
    float3 cable_col = bmpb_pbr(N, V, L, albedo, metallic, rough, warmth);

    // Cylindrical anisotropic specular sheen running lengthwise along cable tangent!
    float3 T3 = normalize(float3(tang.x, tang.y, 0.0f));
    float3 H = normalize(V + L);
    float th = dot(T3, H);
    float aniso = pow(max(0.0f, 1.0f - th * th), mix(14.0f, 32.0f, 1.0f - rough));
    float ndl = max(dot(N_cyl, L), 0.0f);
    float3 aniso_tint = mix(float3(1.0f), albedo * 1.4f + float3(0.25f), metallic);
    cable_col += aniso_tint * bmpb_light_rgb(warmth) * aniso * ndl * (0.28f + 0.36f * metallic);

    // Subtle dark self-occlusion along bottom silhouette edge for tangible 3D roundness
    float rim_ao = smoothstep(0.98f, 0.55f, abs(u));
    cable_col *= mix(0.62f, 1.0f, rim_ao);

    // Traveling luminous voltage pulse embedded along the cable core + woven tracer!
    float core_line = exp(-u * u * 3.8f);
    float weave_glint = 0.65f + 0.35f * smoothstep(-0.2f, 0.6f, weave_h);
    cable_col += pulse_rgb * core_line * weave_glint * pulse_env * 1.25f;

    // Searing crimson-white electric surge filament during OVERLOAD!
    if (ov_arc > 0.01f) {
        float bolt_u = u - arc_jitter * 0.48f;
        float bolt = exp(-bolt_u * bolt_u * 26.0f);
        cable_col += float3(1.00f, 0.30f, 0.18f) * ov_arc * (0.55f * core_line)
                   + float3(1.00f, 0.88f, 0.72f) * bolt * ov_arc * 1.65f;
    }

    return mix(col, cable_col, mask * plug_clear);
}

// ============================================================================
// 4. STANDALONE REUSABLE PATCHBAY COMPUTE KERNEL (`bmpb_render_patchbay`)
// ============================================================================
kernel void bmpb_render_patchbay(
    device const BmpbSurfaceUniforms* u [[buffer(0)]],
    device const BmpbJackGpu* jacks [[buffer(1)]],
    device const BmpbCableGpu* cables [[buffer(2)]],
    device const float4* nodes [[buffer(3)]],
    device uchar4* out_bgra [[buffer(4)]],
    uint2 gid [[thread_position_in_grid]]
) {
    uint w = uint(u->width);
    uint h = uint(u->height);
    if (gid.x >= w || gid.y >= h) return;

    float2 p = float2(float(gid.x) + 0.5f, float(gid.y) + 0.5f);
    float3 light_pos = float3(u->light_x, u->light_y, u->light_z);
    float warmth = u->light_warmth;
    float3 L = bmpb_light_dir(p, light_pos);
    float3 V = float3(0.0f, 0.0f, 1.0f);

    // Dark brushed gunmetal & aged Bakelite switchboard faceplate
    float brush = (bmpb_noise2(float2(p.x * 0.045f, p.y * 1.25f)) - 0.5f) * 0.018f;
    float grain = (bmpb_noise2(p * 0.55f) - 0.5f) * 0.014f;
    float3 N_bg = normalize(float3(grain * 1.2f, brush * 2.2f, 1.0f));
    float3 bg_alb = float3(0.056f, 0.058f, 0.064f) + float3(brush * 0.4f + grain * 0.3f);
    float3 col = bmpb_pbr(N_bg, V, L, bg_alb, 0.72f, 0.42f, warmth);

    uint n_jacks = min(uint(u->jack_count + 0.5f), BMPB_MAX_JACKS);
    int hov = int(u->hovered_jack + (u->hovered_jack >= 0.0f ? 0.5f : -0.5f));
    for (uint i = 0u; i < n_jacks; i++) {
        col = bmpb_shade_jack(col, p, jacks[i], int(i) == hov, u->overload_level, light_pos, warmth);
    }

    uint n_cables = min(uint(u->cable_count + 0.5f), BMPB_MAX_CABLES);
    float cable_r = 5.4f;

    // Pass 1: Soft projected cable drop-shadows onto faceplate & sockets
    float sh_acc = 0.0f;
    for (uint c = 0u; c < n_cables; c++) {
        float sh = bmpb_eval_cable_shadow(p, cables[c], nodes, c * BMPB_NODES_PER_CABLE, cable_r, light_pos);
        sh_acc = max(sh_acc, sh);
    }
    col *= (1.0f - sh_acc);

    // Pass 2: Knurled brass 1/4" plugs seated in jacks
    for (uint c = 0u; c < n_cables; c++) {
        if (cables[c].active < 0.5f) continue;
        uint base = c * BMPB_NODES_PER_CABLE;
        float4 na0 = nodes[base];
        float4 na1 = nodes[base + 1u];
        float4 nb0 = nodes[base + BMPB_NODES_PER_CABLE - 1u];
        float4 nb1 = nodes[base + BMPB_NODES_PER_CABLE - 2u];
        uint st = uint(clamp(cables[c].style + 0.5f, 0.0f, 4.0f));
        col = bmpb_shade_plug(col, p, na0.xy, na1.xy - na0.xy, st, cables[c].end_a_z, cables[c].signal_amp, cables[c].overload, light_pos, warmth);
        col = bmpb_shade_plug(col, p, nb0.xy, nb1.xy - nb0.xy, st, cables[c].end_b_z, cables[c].signal_amp, cables[c].overload, light_pos, warmth);
    }

    // Pass 3: Woven braided Verlet catenary cables + traveling voltage pulses
    for (uint c = 0u; c < n_cables; c++) {
        col = bmpb_shade_cable_body(col, p, cables[c], nodes, c * BMPB_NODES_PER_CABLE, cable_r, u->time_s, light_pos, warmth);
    }

    // ACES filmic tone map + sRGB gamma + subtle dither
    col = max(col, 0.0f);
    float3 a = col * (2.51f * col + 0.03f);
    float3 b = col * (2.43f * col + 0.59f) + 0.14f;
    col = pow(clamp(a / b, 0.0f, 1.0f), float3(1.0f / 2.2f));
    float dither = (bmpb_hash21(p + float2(u->time_s * 11.0f, 0.0f)) - 0.5f) * (1.0f / 255.0f);
    col = clamp(col + dither, 0.0f, 1.0f);

    out_bgra[gid.y * w + gid.x] = uchar4(
        uchar(col.b * 255.0f + 0.5f),
        uchar(col.g * 255.0f + 0.5f),
        uchar(col.r * 255.0f + 0.5f),
        255u
    );
}

#endif // BM_PATCHBAY_MSL_INCLUDED
