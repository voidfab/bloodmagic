// language: metal2.4
#include <metal_stdlib>
#include <simd/simd.h>

using metal::uint;

struct _mslBufferSizes {
    uint size1;
};

struct OpticsUniforms {
    metal::float4 viewport;
    metal::float4 optics0_;
    metal::float4 optics1_;
    metal::float4 tint_rgba;
    metal::float4 light_vec;
    metal::float4 button_geom;
    metal::float4 button_state;
    metal::float4 slider_geom;
    metal::float4 slider_state;
    metal::float4 seg_geom;
    metal::float4 seg_state;
    metal::float4 popover_geom;
    metal::float4 popover_state;
    metal::float4 accent_rgba;
    metal::float4 btn_extra;
    metal::float4 reserved;
};
typedef uint type_3[1];
struct GlassEval {
    metal::packed_float3 color;
    float alpha;
    float sdf;
    float rim_factor;
    char _pad4[8];
};
struct VsOut {
    metal::float4 pos;
    metal::float2 uv;
    char _pad2[8];
};
struct type_9 {
    metal::float2 inner[3];
};
constant float PI = 3.1415927;
constant float TAU = 6.2831855;

float sd_squircle(
    metal::float2 p,
    metal::float2 b,
    float r_in,
    float n_exp
) {
    float r_2 = metal::min(r_in, metal::min(b.x, b.y) * 0.98);
    metal::float2 inner = metal::max(b - metal::float2(r_2, r_2), metal::float2(0.0, 0.0));
    metal::float2 q = metal::abs(p) - inner;
    metal::float2 qp = metal::max(q, metal::float2(0.0, 0.0));
    metal::float2 q2_ = qp * qp;
    metal::float2 q4_ = q2_ * q2_;
    float l4_ = metal::sqrt(metal::sqrt(q4_.x + q4_.y));
    float l2_ = metal::length(qp);
    float blend = metal::clamp((n_exp - 2.0) * 0.5, 0.0, 1.0);
    float outside = metal::mix(l2_, l4_, blend);
    float inside = metal::min(metal::max(q.x, q.y), 0.0);
    return (outside + inside) - r_2;
}

float sd_circle(
    metal::float2 p_1,
    float r
) {
    return metal::length(p_1) - r;
}

float sd_segment(
    metal::float2 p_2,
    metal::float2 a,
    metal::float2 b_1
) {
    metal::float2 pa = p_2 - a;
    metal::float2 ba = b_1 - a;
    float denom = metal::max(metal::dot(ba, ba), 0.000001);
    float h = metal::clamp(metal::dot(pa, ba) / denom, 0.0, 1.0);
    return metal::length(pa - (ba * h));
}

metal::float2 squircle_grad(
    metal::float2 p_3,
    metal::float2 b_2,
    float r_1,
    float n_exp_1
) {
    float _e8 = sd_squircle(p_3 + metal::float2(1.25, 0.0), b_2, r_1, n_exp_1);
    float _e12 = sd_squircle(p_3 - metal::float2(1.25, 0.0), b_2, r_1, n_exp_1);
    float gx = _e8 - _e12;
    float _e17 = sd_squircle(p_3 + metal::float2(0.0, 1.25), b_2, r_1, n_exp_1);
    float _e21 = sd_squircle(p_3 - metal::float2(0.0, 1.25), b_2, r_1, n_exp_1);
    float gy = _e17 - _e21;
    metal::float2 g = metal::float2(gx, gy);
    float l = metal::length(g);
    if (l < 0.00001) {
        return metal::float2(0.0, -1.0);
    }
    return g / metal::float2(l);
}

float hash21_(
    metal::float2 p_4
) {
    float h_1 = metal::dot(p_4, metal::float2(127.1, 311.7));
    return metal::fract(metal::sin(h_1) * 43758.547);
}

metal::float3 sample_backdrop(
    metal::float2 px,
    constant OpticsUniforms& u
) {
    metal::float3 col = {};
    metal::float3 spec_col = metal::float3(1.0, 0.3, 0.32);
    bool local_1 = {};
    bool local_2 = {};
    bool local_3 = {};
    metal::float4 _e3 = u.viewport;
    metal::float2 res = metal::max(_e3.xy, metal::float2(1.0, 1.0));
    metal::float2 uv = px / res;
    float aspect = res.x / res.y;
    metal::float2 p_norm = metal::float2((uv.x - 0.5) * aspect, uv.y - 0.5);
    float t = u.viewport.z;
    float mode = u.optics1_.w;
    float horizon_y = 0.54 + (0.015 * metal::sin((uv.x * 5.0) + (t * 0.35)));
    float sky_t = metal::clamp(uv.y / metal::max(horizon_y, 0.01), 0.0, 1.0);
    metal::float3 zenith = metal::mix(metal::float3(0.025, 0.055, 0.145), metal::float3(0.055, 0.03, 0.14), mode * 0.5);
    metal::float3 mid_sky = metal::mix(metal::float3(0.065, 0.215, 0.44), metal::float3(0.16, 0.095, 0.36), mode * 0.5);
    metal::float3 horizon_glow = metal::mix(metal::float3(0.98, 0.46, 0.22), metal::float3(0.24, 0.88, 0.78), mode * 0.5);
    col = metal::mix(zenith, mid_sky, metal::smoothstep(0.0, 0.72, sky_t));
    metal::float3 _e85 = col;
    col = metal::mix(_e85, horizon_glow, metal::pow(metal::smoothstep(0.45, 1.0, sky_t), 2.4) * 0.88);
    metal::float2 sun_pos = metal::float2(-0.32 * aspect, (horizon_y - 0.54) - 0.05);
    float d_sun = metal::length(p_norm - sun_pos);
    metal::float3 _e103 = col;
    col = _e103 + ((metal::float3(1.35, 0.82, 0.48) * metal::exp(-(d_sun) * 5.2)) * 0.75);
    metal::float3 _e116 = col;
    col = _e116 + ((metal::float3(0.42, 0.76, 1.2) * metal::exp(-(metal::length(p_norm - metal::float2(0.44 * aspect, -0.22))) * 3.8)) * 0.55);
    if (uv.y >= horizon_y) {
        float depth = metal::max(uv.y - horizon_y, 0.002);
        metal::float3 sea_base = metal::mix(metal::float3(0.03, 0.1, 0.17), metal::float3(0.015, 0.045, 0.095), metal::smoothstep(0.0, 0.45, depth));
        float wave_freq = 46.0 / (depth + 0.06);
        float ripple = metal::sin(((uv.x * 28.0) + (t * 1.4)) + (metal::sin(depth * 32.0) * 1.8)) * metal::cos((wave_freq * 0.22) - (t * 1.9));
        float sun_path = metal::exp(-(metal::abs(p_norm.x - sun_pos.x)) * (5.5 + (depth * 8.0)));
        float shimmer = ((0.5 + (0.5 * ripple)) * sun_path) * metal::exp(-(depth) * 3.2);
        col = sea_base + (horizon_glow * ((0.28 * metal::exp(-(depth) * 7.5)) + (0.65 * shimmer)));
        float persp_z = 0.24 / (depth + 0.025);
        float persp_x = ((uv.x - 0.5) * persp_z) * 2.2;
        float gx_1 = metal::abs(metal::fract(persp_x * 1.8) - 0.5);
        float gz = metal::abs(metal::fract((persp_z * 0.85) - (t * 0.12)) - 0.5);
        float line_x = metal::smoothstep(0.045, 0.008, gx_1);
        float line_z = metal::smoothstep(0.055, 0.01, gz);
        float persp_grid = (metal::max(line_x, line_z) * metal::smoothstep(0.0, 0.06, depth)) * metal::exp(-(depth) * 1.4);
        metal::float3 _e250 = col;
        col = _e250 + ((metal::float3(0.24, 0.78, 0.96) * persp_grid) * 0.45);
    }
    float scale = metal::max(metal::min(res.x, res.y) / 720.0, 0.5);
    float cell_minor = 28.0 * scale;
    float cell_major = 112.0 * scale;
    metal::float2 gm = metal::abs(metal::fract((px / metal::float2(cell_minor)) + metal::float2(0.5)) - metal::float2(0.5)) * cell_minor;
    metal::float2 gM = metal::abs(metal::fract((px / metal::float2(cell_major)) + metal::float2(0.5)) - metal::float2(0.5)) * cell_major;
    float minor_line = metal::smoothstep(1.25 * scale, 0.35 * scale, metal::min(gm.x, gm.y));
    float major_line = metal::smoothstep(1.9 * scale, 0.55 * scale, metal::min(gM.x, gM.y));
    metal::float3 _e308 = col;
    col = _e308 + ((metal::float3(0.42, 0.72, 0.96) * minor_line) * 0.14);
    metal::float3 _e317 = col;
    col = _e317 + ((metal::float3(0.78, 0.9, 1.0) * major_line) * 0.28);
    float cross_x = metal::smoothstep(1.6 * scale, 0.4 * scale, gM.x) * metal::smoothstep(7.5 * scale, 2.0 * scale, gM.y);
    float cross_y = metal::smoothstep(1.6 * scale, 0.4 * scale, gM.y) * metal::smoothstep(7.5 * scale, 2.0 * scale, gM.x);
    metal::float3 _e352 = col;
    col = _e352 + ((metal::float3(1.0, 0.88, 0.55) * metal::max(cross_x, cross_y)) * 0.42);
    float diag1_ = (p_norm.x * 0.86) + (p_norm.y * 0.51);
    float stripe_wave = metal::sin((diag1_ * 48.0) - (t * 0.65));
    float stripe_band = metal::exp(-(metal::pow((p_norm.y + 0.04) - (0.14 * metal::sin((p_norm.x * 3.2) + (t * 0.4))), 2.0)) * 18.0);
    float bar_y = uv.y - 0.36;
    float bar_mask = (metal::exp((-(bar_y) * bar_y) * 42.0) * metal::smoothstep(0.06, 0.16, uv.x)) * metal::smoothstep(0.94, 0.84, uv.x);
    float bar_phase = metal::fract((uv.x * 10.0) + (0.04 * metal::sin(t * 0.5)));
    float bar_sharp = metal::smoothstep(0.04, 0.09, bar_phase) * metal::smoothstep(0.96, 0.91, bar_phase);
    float band_idx = metal::floor(metal::fract(uv.x * 2.0) * 5.0);
    if (band_idx > 0.5) {
        local_1 = band_idx < 1.5;
    } else {
        local_1 = false;
    }
    bool _e448 = local_1;
    if (_e448) {
        spec_col = metal::float3(1.0, 0.72, 0.18);
    } else {
        if (band_idx >= 1.5) {
            local_2 = band_idx < 2.5;
        } else {
            local_2 = false;
        }
        bool _e460 = local_2;
        if (_e460) {
            spec_col = metal::float3(0.14, 0.92, 0.62);
        } else {
            if (band_idx >= 2.5) {
                local_3 = band_idx < 3.5;
            } else {
                local_3 = false;
            }
            bool _e472 = local_3;
            if (_e472) {
                spec_col = metal::float3(0.16, 0.78, 1.0);
            } else {
                if (band_idx >= 3.5) {
                    spec_col = metal::float3(0.68, 0.42, 1.0);
                }
            }
        }
    }
    metal::float3 _e483 = col;
    metal::float3 _e484 = spec_col;
    col = metal::mix(_e483, _e484 * 1.15, (bar_mask * bar_sharp) * 0.52);
    float ruler_y = uv.y - 0.73;
    float ruler_env = metal::exp((-(ruler_y) * ruler_y) * 64.0);
    float ruler_stripes = metal::smoothstep(0.22, 0.68, metal::sin(((uv.x * 42.0) + (uv.y * 14.0)) * PI));
    metal::float3 ruler_col = metal::mix(metal::float3(0.1, 0.84, 0.95), metal::float3(1.0, 0.48, 0.24), metal::smoothstep(0.22, 0.78, uv.x));
    metal::float3 _e525 = col;
    col = _e525 + (((ruler_col * ruler_env) * ruler_stripes) * 0.36);
    metal::float2 ring_c = metal::float2(0.14 * aspect, -0.06);
    float r_dist = metal::length(p_norm - ring_c);
    float ring_pat = metal::smoothstep(0.0055, 0.0012, metal::abs(metal::fract(r_dist * 9.5) - 0.5) / 9.5);
    metal::float3 _e548 = col;
    col = _e548 + (((metal::float3(0.55, 0.88, 1.0) * ring_pat) * metal::exp(-(r_dist) * 2.4)) * 0.38);
    metal::float3 _e562 = col;
    col = _e562 + (((metal::float3(0.95, 0.62, 0.32) * stripe_band) * (0.5 + (0.5 * stripe_wave))) * 0.2);
    float orb0_ = metal::exp(-(metal::length(p_norm - metal::float2(-0.46, -0.14))) * 7.5);
    float orb1_ = metal::exp(-(metal::length(p_norm - metal::float2(0.1, -0.18))) * 6.5);
    float orb2_ = metal::exp(-(metal::length(p_norm - metal::float2(0.48, 0.08))) * 6.8);
    float orb3_ = metal::exp(-(metal::length(p_norm - metal::float2(-0.22, 0.24))) * 7.2);
    float orb4_ = metal::exp(-(metal::length(p_norm - metal::float2(0.24, 0.25))) * 7.0);
    metal::float3 _e621 = col;
    col = _e621 + ((metal::float3(1.0, 0.36, 0.48) * orb0_) * 0.62);
    metal::float3 _e630 = col;
    col = _e630 + ((metal::float3(0.24, 0.96, 0.78) * orb1_) * 0.55);
    metal::float3 _e639 = col;
    col = _e639 + ((metal::float3(0.52, 0.44, 1.0) * orb2_) * 0.58);
    metal::float3 _e648 = col;
    col = _e648 + ((metal::float3(1.0, 0.78, 0.26) * orb3_) * 0.52);
    metal::float3 _e657 = col;
    col = _e657 + ((metal::float3(0.22, 0.74, 1.0) * orb4_) * 0.54);
    metal::float3 _e666 = col;
    return _e666;
}

metal::float3 eval_glass_squircle(
    metal::float2 px_1,
    metal::float2 center,
    metal::float2 half_ext,
    float corner_r,
    float n_exp_2,
    float ior_in,
    float disp_in,
    float bevel_w_in,
    float bevel_depth_in,
    float frost_in,
    metal::float4 tint,
    metal::float3 accent,
    float accent_amt,
    metal::float3 base_bg,
    constant OpticsUniforms& u
) {
    bool local_4 = {};
    metal::float3 out_col = {};
    metal::float3 refr_col = {};
    metal::float3 col_1 = {};
    metal::float4 _e16 = u.viewport;
    metal::float2 res_1 = metal::max(_e16.xy, metal::float2(1.0, 1.0));
    float scale_1 = metal::max(metal::min(res_1.x, res_1.y) / 720.0, 0.5);
    metal::float2 local_6 = px_1 - center;
    float pad = 64.0 * scale_1;
    if (!((metal::abs(local_6.x) > (half_ext.x + pad)))) {
        local_4 = metal::abs(local_6.y) > (half_ext.y + pad);
    } else {
        local_4 = true;
    }
    bool _e46 = local_4;
    if (_e46) {
        return base_bg;
    }
    float _e47 = sd_squircle(local_6, half_ext, corner_r, n_exp_2);
    if (_e47 > pad) {
        return base_bg;
    }
    float _e52 = u.light_vec.x;
    float _e58 = u.light_vec.y;
    metal::float2 light_px = metal::float2(_e52 * res_1.x, _e58 * res_1.y);
    metal::float2 to_light_2d = light_px - px_1;
    float _e68 = u.light_vec.z;
    metal::float3 light_dir = metal::normalize(metal::float3(to_light_2d.x, to_light_2d.y, _e68 * metal::min(res_1.x, res_1.y)));
    out_col = base_bg;
    if (_e47 >= 0.0) {
        metal::float2 shadow_off = -(light_dir.xy) * (14.0 * scale_1);
        float _e86 = sd_squircle(local_6 - shadow_off, half_ext * 0.99, corner_r, n_exp_2);
        float shadow = metal::exp(-(metal::max(_e86, 0.0)) / (26.0 * scale_1)) * 0.42;
        metal::float3 _e96 = out_col;
        out_col = _e96 * (1.0 - shadow);
        if (_e47 < (44.0 * scale_1)) {
            metal::float2 _e103 = squircle_grad(local_6, half_ext, corner_r, n_exp_2);
            float away_light = metal::clamp(metal::dot(_e103, -(metal::normalize(to_light_2d + metal::float2(0.0001, 0.0001)))), 0.0, 1.0);
            float _e124 = u.light_vec.w;
            float caustic_falloff = ((metal::exp(-(_e47) / (18.0 * scale_1)) * away_light) * away_light) * _e124;
            metal::float3 caustic_rgb = metal::mix(metal::float3(0.55, 0.88, 1.0), accent, 0.45);
            metal::float3 _e132 = out_col;
            out_col = _e132 + ((caustic_rgb * caustic_falloff) * 0.36);
        }
        if (_e47 > (1.8 * scale_1)) {
            metal::float3 _e140 = out_col;
            return _e140;
        }
    }
    float bevel_w = metal::clamp(bevel_w_in * scale_1, 6.0 * scale_1, metal::min(half_ext.x, half_ext.y) * 0.95);
    float depth_in = metal::max(-(_e47), 0.0);
    float t_bevel = metal::clamp(depth_in / bevel_w, 0.0, 1.0);
    metal::float2 _e157 = squircle_grad(local_6, half_ext, corner_r, n_exp_2);
    float rim_curve = 1.0 - t_bevel;
    float rim_slope = rim_curve / metal::sqrt(metal::max(1.0 - ((rim_curve * rim_curve) * 0.88), 0.08));
    metal::float2 face_tilt = (local_6 / metal::max(half_ext, metal::float2(1.0, 1.0))) * 0.14;
    metal::float2 n_xy = (_e157 * metal::clamp(rim_slope * 0.72, 0.0, 0.94)) + (face_tilt * t_bevel);
    float n_z = metal::sqrt(metal::max(1.0 - metal::min(metal::dot(n_xy, n_xy), 0.96), 0.04));
    metal::float3 N = metal::normalize(metal::float3(n_xy.x, n_xy.y, n_z));
    float h_dome = 0.22 + (0.78 * metal::sqrt(metal::max(1.0 - (rim_curve * rim_curve), 0.0)));
    float eff_depth = (bevel_depth_in * scale_1) * (0.45 + (0.85 * h_dome));
    metal::float3 V = metal::float3(0.0, 0.0, -1.0);
    float ior = metal::clamp(ior_in, 1.02, 2.2);
    float disp = metal::clamp(disp_in, 0.0, 0.18);
    float eta_r = 1.0 / metal::max(ior - (disp * 1.15), 1.01);
    float eta_g = 1.0 / ior;
    float eta_b = 1.0 / (ior + (disp * 1.25));
    metal::float3 refr_r = metal::refract(V, N, eta_r);
    metal::float3 refr_g = metal::refract(V, N, eta_g);
    metal::float3 refr_b = metal::refract(V, N, eta_b);
    metal::float2 off_r = (refr_r.xy / metal::float2(metal::min(refr_r.z, -0.22))) * -(eff_depth);
    metal::float2 off_g = (refr_g.xy / metal::float2(metal::min(refr_g.z, -0.22))) * -(eff_depth);
    metal::float2 off_b = (refr_b.xy / metal::float2(metal::min(refr_b.z, -0.22))) * -(eff_depth);
    float rim_band = (1.0 - t_bevel) * (1.0 - t_bevel);
    metal::float2 prism_vec = _e157 * (((disp * 26.0) * scale_1) * rim_band);
    metal::float3 _e275 = sample_backdrop((px_1 + off_r) + prism_vec, u);
    metal::float3 _e277 = sample_backdrop(px_1 + off_g, u);
    metal::float3 _e280 = sample_backdrop((px_1 + off_b) - prism_vec, u);
    refr_col = metal::float3(_e275.x, _e277.y, _e280.z);
    float frost_px = ((metal::clamp(frost_in, 0.0, 2.0) * 3.8) * scale_1) * (0.45 + (0.55 * t_bevel));
    if (frost_px >= 0.25) {
        metal::float2 tap_a = metal::float2(0.866, 0.5) * frost_px;
        metal::float2 tap_b = metal::float2(-0.5, 0.866) * frost_px;
        metal::float3 _e309 = sample_backdrop((px_1 + off_g) + tap_a, u);
        metal::float3 _e312 = sample_backdrop((px_1 + off_g) - tap_b, u);
        metal::float3 scatter = (_e309 + _e312) * 0.5;
        float scatter_w = metal::clamp((frost_in * 0.42) * (0.35 + (0.65 * t_bevel)), 0.0, 0.48);
        metal::float3 _e326 = refr_col;
        refr_col = metal::mix(_e326, scatter, scatter_w);
    }
    metal::float3 _e328 = refr_col;
    metal::float3 glass_body = metal::mix(_e328 * (1.03 + (0.08 * accent_amt)), tint.xyz, metal::clamp(tint.w * (0.65 + (0.35 * h_dome)), 0.0, 0.55));
    col_1 = glass_body + (accent * (accent_amt * (0.08 + (0.16 * rim_band))));
    metal::float3 V_up = metal::float3(0.0, 0.0, 1.0);
    float ndotv = metal::clamp(metal::dot(N, V_up), 0.0, 1.0);
    float f0_root = (ior - 1.0) / (ior + 1.0);
    float f0_ = f0_root * f0_root;
    float _e374 = u.optics1_.x;
    float fresnel = f0_ + ((1.0 - f0_) * metal::pow(1.0 - ndotv, metal::clamp(_e374, 1.5, 8.0)));
    metal::float3 refl_dir = metal::reflect(-(V_up), N);
    metal::float3 env_sky = metal::mix(metal::float3(0.32, 0.58, 0.92), metal::float3(1.0, 0.92, 0.84), metal::clamp(0.5 - (refl_dir.y * 0.7), 0.0, 1.0));
    metal::float3 _e400 = col_1;
    col_1 = metal::mix(_e400, env_sky * 1.15, metal::clamp(fresnel * 0.78, 0.0, 0.82));
    metal::float3 H = metal::normalize(light_dir + V_up);
    float ndoth = metal::clamp(metal::dot(N, H), 0.0, 1.0);
    float spec_broad = metal::pow(ndoth, 28.0) * 0.35;
    float spec_tight = metal::pow(ndoth, 160.0) * 1.35;
    float _e432 = u.optics1_.z;
    metal::float3 spec_col_1 = (metal::float3(1.0, 0.98, 0.95) * (spec_broad + spec_tight)) * _e432;
    metal::float3 _e434 = col_1;
    col_1 = _e434 + (spec_col_1 * (0.28 + (0.92 * rim_band)));
    float outer_lip = metal::exp(-(metal::pow(depth_in / (2.1 * scale_1), 2.0)));
    float inner_lip = metal::exp(-(metal::pow((depth_in - (bevel_w * 0.58)) / (3.2 * scale_1), 2.0))) * 0.42;
    float rim_align = 0.48 + (0.52 * metal::clamp(metal::dot(_e157, metal::normalize(light_dir.xy + metal::float2(0.0001, 0.0001))), -0.2, 1.0));
    float rim_opp = 0.25 + (0.75 * metal::clamp(metal::dot(-(_e157), metal::normalize(light_dir.xy + metal::float2(0.0001, 0.0001))), 0.0, 1.0));
    metal::float3 _e489 = col_1;
    float _e499 = u.optics1_.z;
    col_1 = _e489 + (((metal::float3(0.96, 0.99, 1.0) * outer_lip) * rim_align) * (0.58 * _e499));
    metal::float3 _e504 = col_1;
    col_1 = _e504 + (((metal::mix(metal::float3(0.52, 0.86, 1.0), accent, 0.5) * inner_lip) * rim_opp) * 0.48);
    float cov = metal::smoothstep(1.25 * scale_1, -1.25 * scale_1, _e47);
    metal::float3 _e521 = out_col;
    metal::float3 _e522 = col_1;
    return metal::mix(_e521, _e522, cov);
}

metal::float3 aces_tonemap(
    metal::float3 x
) {
    return metal::clamp((x * ((2.51 * x) + metal::float3(0.03))) / ((x * ((2.43 * x) + metal::float3(0.59))) + metal::float3(0.14)), metal::float3(0.0, 0.0, 0.0), metal::float3(1.0, 1.0, 1.0));
}

metal::float3 linear_to_srgb(
    metal::float3 c
) {
    metal::float3 clamped = metal::clamp(c, metal::float3(0.0, 0.0, 0.0), metal::float3(1.0, 1.0, 1.0));
    return metal::pow(clamped, metal::float3(0.45454547, 0.45454547, 0.45454547));
}

metal::float4 eval_optics(
    metal::float2 px_2,
    constant OpticsUniforms& u
) {
    metal::float3 col_2 = {};
    bool local_5 = {};
    int i = 1;
    int j = 0;
    metal::float4 _e3 = u.viewport;
    metal::float2 res_2 = metal::max(_e3.xy, metal::float2(1.0, 1.0));
    float min_dim = metal::min(res_2.x, res_2.y);
    float scale_2 = metal::max(min_dim / 720.0, 0.5);
    float t_1 = u.viewport.z;
    float ior_1 = u.optics0_.x;
    float disp_1 = u.optics0_.y;
    float bevel_w_1 = u.optics0_.z;
    float bevel_depth = u.optics0_.w;
    float frost = u.optics1_.y;
    metal::float4 _e42 = u.accent_rgba;
    metal::float3 accent_1 = _e42.xyz;
    float accent_i = u.accent_rgba.w;
    metal::float3 _e48 = sample_backdrop(px_2, u);
    col_2 = _e48;
    float _e53 = u.popover_state.x;
    float pop_open = metal::clamp(_e53, 0.02, 1.25);
    float pop_tilt = u.popover_state.y;
    metal::float4 _e63 = u.popover_geom;
    metal::float2 pop_c = (_e63.xy * res_2) + metal::float2(0.0, ((1.0 - pop_open) * 42.0) * scale_2);
    metal::float4 _e76 = u.popover_geom;
    metal::float2 pop_ext = (_e76.zw * res_2) * metal::float2(0.88 + (0.12 * pop_open), 0.72 + (0.28 * pop_open));
    float _e92 = u.popover_state.z;
    float pop_r = _e92 * min_dim;
    metal::float2 pop_local = px_2 - pop_c;
    metal::float4 _e106 = u.tint_rgba;
    metal::float3 _e109 = col_2;
    metal::float3 _e110 = eval_glass_squircle(px_2, pop_c, pop_ext, pop_r, 3.6, ior_1, disp_1 * 1.15, bevel_w_1 * 1.28, bevel_depth * 1.18, frost * 0.65, _e106, accent_1, accent_i * 0.55, _e109, u);
    col_2 = _e110;
    float _e112 = sd_squircle(pop_local, pop_ext, pop_r, 3.6);
    if (_e112 < (-6.0 * scale_2)) {
        float inner_mask = metal::smoothstep(-6.0 * scale_2, -18.0 * scale_2, _e112);
        metal::float2 gauge_c = metal::float2(-(pop_ext.x) * 0.54, 0.0);
        metal::float2 gp = pop_local - gauge_c;
        float gr = metal::length(gp);
        float gauge_rad = pop_ext.y * 0.56;
        float ring_track = metal::exp(-(metal::pow((gr - gauge_rad) / (3.0 * scale_2), 2.0)));
        float ang = metal::atan2(gp.y, gp.x);
        float fill_span = (metal::clamp((ior_1 - 1.0) / 1.0, 0.08, 0.98) * TAU) - PI;
        float arc_on = metal::smoothstep(0.06, -0.04, ang - fill_span);
        metal::float3 _e158 = col_2;
        col_2 = _e158 + (((metal::float3(0.9, 0.96, 1.0) * ring_track) * 0.22) * inner_mask);
        metal::float3 _e168 = col_2;
        col_2 = _e168 + ((((metal::mix(accent_1, metal::float3(1.0, 0.84, 0.42), 0.35) * ring_track) * arc_on) * 0.85) * inner_mask);
        float _e184 = u.btn_extra.z;
        float dot_ang = _e184 + (t_1 * 0.65);
        metal::float2 dot_p = gauge_c + (metal::float2(metal::cos(dot_ang), metal::sin(dot_ang)) * (gauge_rad * 0.62));
        float d_dot = metal::length(pop_local - dot_p);
        metal::float3 _e197 = col_2;
        col_2 = _e197 + (((metal::float3(1.0, 0.95, 0.85) * metal::exp(-(d_dot) / (5.5 * scale_2))) * 0.72) * inner_mask);
        metal::float2 bar_area_c = metal::float2(pop_ext.x * 0.2, -(pop_ext.y) * 0.14);
        metal::float2 bar_ext = metal::float2(pop_ext.x * 0.56, pop_ext.y * 0.11);
        metal::float2 bp = pop_local - bar_area_c;
        float _e232 = sd_squircle(bp, bar_ext, bar_ext.y * 0.9, 2.6);
        if (_e232 < (2.0 * scale_2)) {
            float bcov = metal::smoothstep(1.5 * scale_2, -1.5 * scale_2, _e232);
            float bx = metal::clamp((bp.x + bar_ext.x) / metal::max(2.0 * bar_ext.x, 1.0), 0.0, 1.0);
            float spec_r = metal::clamp(1.5 - metal::abs((bx * 4.0) - 0.6), 0.0, 1.0) + metal::clamp((bx * 2.5) - 1.8, 0.0, 0.65);
            float spec_g = metal::clamp(1.4 - metal::abs((bx * 4.0) - 1.8), 0.0, 1.0);
            float spec_b = metal::clamp(1.5 - metal::abs((bx * 4.0) - 3.2), 0.0, 1.0);
            metal::float3 spec_rgb = metal::float3(spec_r, spec_g, spec_b);
            float fill_x = metal::smoothstep(metal::clamp((disp_1 * 12.0) + 0.18, 0.15, 0.98), metal::clamp((disp_1 * 12.0) + 0.12, 0.1, 0.92), bx);
            metal::float3 _e307 = col_2;
            metal::float3 _e308 = col_2;
            col_2 = metal::mix(_e307, metal::mix(_e308 * 0.65, spec_rgb * 1.15, 0.25 + (0.75 * fill_x)), (bcov * 0.65) * inner_mask);
        }
        metal::float2 wave_c = metal::float2(pop_ext.x * 0.2, pop_ext.y * 0.3);
        metal::float2 wp = pop_local - wave_c;
        if (metal::abs(wp.x) < bar_ext.x) {
            local_5 = metal::abs(wp.y) < (pop_ext.y * 0.26);
        } else {
            local_5 = false;
        }
        bool _e343 = local_5;
        if (_e343) {
            float wx = wp.x / metal::max(bar_ext.x, 1.0);
            float wy = (metal::sin(((wx * 9.0) + (t_1 * 2.2)) + (pop_tilt * 3.0)) * (pop_ext.y * 0.14)) * metal::cos(wx * 1.4);
            float w_dist = metal::abs(wp.y - wy);
            float w_glow = metal::exp(-(w_dist) / (2.4 * scale_2));
            metal::float3 _e374 = col_2;
            col_2 = _e374 + (((metal::mix(metal::float3(0.42, 0.94, 1.0), accent_1, 0.4) * w_glow) * 0.78) * inner_mask);
        }
    }
    float _e389 = u.button_state.x;
    float btn_press = metal::clamp(_e389, 0.0, 1.2);
    float _e396 = u.button_state.y;
    float btn_hover = metal::clamp(_e396, 0.0, 1.2);
    float btn_scale = (1.0 - (0.055 * btn_press)) + (0.025 * btn_hover);
    metal::float4 _e409 = u.button_geom;
    metal::float2 btn_c = (_e409.xy * res_2) + metal::float2(0.0, (btn_press * 3.5) * scale_2);
    metal::float4 _e420 = u.button_geom;
    metal::float2 btn_ext = (_e420.zw * res_2) * btn_scale;
    float _e427 = u.button_state.w;
    float btn_r = (_e427 * min_dim) * btn_scale;
    float _e436 = u.btn_extra.x;
    float _e440 = u.btn_extra.x;
    float btn_ior = (_e440 > 1.01) ? _e436 : (ior_1 + (0.08 * btn_hover));
    float _e447 = u.btn_extra.y;
    float btn_disp = disp_1 * ((1.15 + (_e447 * 0.4)) + (0.35 * btn_press));
    float _e459 = u.tint_rgba.x;
    float _e469 = u.tint_rgba.y;
    float _e479 = u.tint_rgba.z;
    float _e489 = u.tint_rgba.w;
    metal::float4 btn_tint = metal::float4(metal::mix(_e459, accent_1.x, 0.24 + (0.22 * btn_hover)), metal::mix(_e469, accent_1.y, 0.24 + (0.22 * btn_hover)), metal::mix(_e479, accent_1.z, 0.24 + (0.22 * btn_hover)), _e489 + (0.05 * btn_hover));
    metal::float3 _e512 = col_2;
    metal::float3 _e513 = eval_glass_squircle(px_2, btn_c, btn_ext, btn_r, 3.2, btn_ior, btn_disp, bevel_w_1 * 0.92, bevel_depth * (1.05 - (0.22 * btn_press)), frost * 0.45, btn_tint, accent_1, accent_i * ((0.65 + (0.55 * btn_hover)) + (0.45 * btn_press)), _e512, u);
    col_2 = _e513;
    metal::float2 bp_loc = px_2 - btn_c;
    float _e516 = sd_squircle(bp_loc, btn_ext, btn_r, 3.2);
    if (_e516 < (-4.0 * scale_2)) {
        float icon_r = btn_ext.y * 0.42;
        metal::float2 icon_c = metal::float2(-(btn_ext.x) * 0.44, 0.0);
        float d_ring = metal::abs(metal::length(bp_loc - icon_c) - icon_r);
        float _e536 = u.button_state.z;
        float pulse = 0.72 + (0.28 * metal::sin(_e536 * TAU));
        metal::float3 _e544 = col_2;
        col_2 = _e544 + ((metal::float3(0.94, 0.99, 1.0) * metal::exp(-(d_ring) / (2.0 * scale_2))) * (0.78 * pulse));
        float _e576 = sd_segment(bp_loc, metal::float2(-(btn_ext.x) * 0.14, -(btn_ext.y) * 0.16), metal::float2(btn_ext.x * 0.58, -(btn_ext.y) * 0.16));
        float _e592 = sd_segment(bp_loc, metal::float2(-(btn_ext.x) * 0.14, btn_ext.y * 0.18), metal::float2(btn_ext.x * 0.34, btn_ext.y * 0.18));
        metal::float3 _e593 = col_2;
        col_2 = _e593 + ((metal::float3(0.95, 0.98, 1.0) * metal::exp(-(_e576) / (2.4 * scale_2))) * 0.72);
        metal::float3 _e607 = col_2;
        col_2 = _e607 + ((metal::mix(metal::float3(0.72, 0.92, 1.0), accent_1, 0.5) * metal::exp(-(_e592) / (2.2 * scale_2))) * 0.58);
    }
    metal::float4 _e625 = u.slider_geom;
    metal::float2 sl_c = _e625.xy * res_2;
    metal::float4 _e630 = u.slider_geom;
    metal::float2 sl_ext = _e630.zw * res_2;
    float _e636 = u.slider_state.x;
    float sl_val = metal::clamp(_e636, 0.0, 1.0);
    float _e643 = u.slider_state.y;
    float sl_stretch = metal::clamp(_e643, -0.45, 0.45);
    float _e650 = u.slider_state.z;
    float sl_knob_r = _e650 * min_dim;
    float _e655 = u.slider_state.w;
    float sl_hover = metal::clamp(_e655, 0.0, 1.0);
    metal::float3 _e683 = col_2;
    metal::float3 _e684 = eval_glass_squircle(px_2, sl_c, sl_ext, sl_ext.y * 0.98, 2.4, ior_1 * 0.94, disp_1 * 0.65, metal::max(sl_ext.y * 0.75, 6.0 * scale_2), bevel_depth * 0.55, frost * 0.75, metal::float4(0.1, 0.18, 0.3, 0.24), accent_1, 0.35, _e683, u);
    col_2 = _e684;
    metal::float2 sl_loc = px_2 - sl_c;
    float _e690 = sd_squircle(sl_loc, sl_ext, sl_ext.y * 0.98, 2.4);
    float knob_x = ((sl_c.x - sl_ext.x) + sl_knob_r) + (sl_val * metal::max(2.0 * (sl_ext.x - sl_knob_r), 1.0));
    if (_e690 < (-1.0 * scale_2)) {
        float fill_cov = metal::smoothstep(knob_x + (4.0 * scale_2), knob_x - (8.0 * scale_2), px_2.x);
        metal::float3 fill_grad = metal::mix(accent_1, metal::float3(0.98, 0.84, 0.44), metal::clamp((px_2.x - (sl_c.x - sl_ext.x)) / metal::max(2.0 * sl_ext.x, 1.0), 0.0, 1.0));
        metal::float3 _e733 = col_2;
        col_2 = _e733 + ((fill_grad * fill_cov) * 0.42);
        float tick_u = metal::fract((sl_loc.x + sl_ext.x) / (18.0 * scale_2));
        float tick_m = metal::smoothstep(0.14, 0.03, metal::abs(tick_u - 0.5));
        metal::float3 _e751 = col_2;
        col_2 = _e751 + ((metal::float3(0.92, 0.97, 1.0) * tick_m) * 0.22);
    }
    float stretch_x = (1.0 + (metal::abs(sl_stretch) * 0.65)) + (0.06 * sl_hover);
    float stretch_y = 1.0 / metal::sqrt(stretch_x);
    metal::float2 knob_c = metal::float2(knob_x, sl_c.y);
    metal::float2 knob_ext = metal::float2((sl_knob_r * 1.42) * stretch_x, (sl_knob_r * 0.92) * stretch_y);
    metal::float3 _e805 = col_2;
    metal::float3 _e806 = eval_glass_squircle(px_2, knob_c, knob_ext, knob_ext.y * 0.96, 2.8, ior_1 + 0.16, disp_1 * 1.45, knob_ext.y * 0.92, bevel_depth * 1.38, frost * 0.12, metal::float4(0.96, 0.99, 1.0, 0.08), accent_1, accent_i * (0.48 + (0.45 * sl_hover)), _e805, u);
    col_2 = _e806;
    metal::float4 _e809 = u.seg_geom;
    metal::float2 seg_c = _e809.xy * res_2;
    metal::float4 _e814 = u.seg_geom;
    metal::float2 seg_ext = _e814.zw * res_2;
    float _e820 = u.seg_state.w;
    float seg_r = _e820 * min_dim;
    float _e825 = u.seg_state.z;
    float seg_count = metal::max(_e825, 2.0);
    float _e831 = u.seg_state.x;
    float seg_idx = metal::clamp(_e831, 0.0, seg_count - 1.0);
    float _e839 = u.seg_state.y;
    float seg_stretch = metal::clamp(_e839, -0.55, 0.55);
    metal::float3 _e860 = col_2;
    metal::float3 _e861 = eval_glass_squircle(px_2, seg_c, seg_ext, seg_r, 3.0, ior_1 * 0.96, disp_1 * 0.78, bevel_w_1 * 0.72, bevel_depth * 0.72, frost * 0.85, metal::float4(0.08, 0.14, 0.24, 0.22), accent_1, 0.28, _e860, u);
    col_2 = _e861;
    float seg_w = (2.0 * seg_ext.x) / seg_count;
    metal::float2 seg_loc = px_2 - seg_c;
    float _e868 = sd_squircle(seg_loc, seg_ext, seg_r, 3.0);
    if (_e868 < (-3.0 * scale_2)) {
        uint2 loop_bound = uint2(4294967295u);
        bool loop_init = true;
        while(true) {
            if (metal::all(loop_bound == uint2(0u))) { break; }
            loop_bound -= uint2(loop_bound.y == 0u, 1u);
            if (!loop_init) {
                int _e907 = i;
                i = as_type<int>(as_type<uint>(_e907) + as_type<uint>(1));
            }
            loop_init = false;
            int _e874 = i;
            if (_e874 < 4) {
            } else {
                break;
            }
            {
                int _e879 = i;
                float div_x = -(seg_ext.x) + (static_cast<float>(_e879) * seg_w);
                float _e892 = sd_segment(seg_loc, metal::float2(div_x, -(seg_ext.y) * 0.44), metal::float2(div_x, seg_ext.y * 0.44));
                metal::float3 _e893 = col_2;
                col_2 = _e893 + ((metal::float3(0.85, 0.94, 1.0) * metal::exp(-(_e892) / (1.4 * scale_2))) * 0.32);
            }
        }
        uint2 loop_bound_1 = uint2(4294967295u);
        bool loop_init_1 = true;
        while(true) {
            if (metal::all(loop_bound_1 == uint2(0u))) { break; }
            loop_bound_1 -= uint2(loop_bound_1.y == 0u, 1u);
            if (!loop_init_1) {
                int _e961 = j;
                j = as_type<int>(as_type<uint>(_e961) + as_type<uint>(1));
            }
            loop_init_1 = false;
            int _e912 = j;
            if (_e912 < 4) {
            } else {
                break;
            }
            {
                int _e917 = j;
                float pip_x = -(seg_ext.x) + ((static_cast<float>(_e917) + 0.5) * seg_w);
                float d_pip = metal::length(seg_loc - metal::float2(pip_x, 0.0));
                int _e927 = j;
                float is_sel = metal::exp(-(metal::pow(seg_idx - static_cast<float>(_e927), 2.0)) * 6.0);
                metal::float3 pip_col = metal::mix(metal::float3(0.7, 0.84, 0.98), metal::float3(1.0, 0.96, 0.82), is_sel);
                metal::float3 _e945 = col_2;
                col_2 = _e945 + ((pip_col * metal::exp(-(d_pip) / ((3.8 + (2.4 * is_sel)) * scale_2))) * (0.35 + (0.58 * is_sel)));
            }
        }
    }
    float pill_cx = (seg_c.x - seg_ext.x) + ((seg_idx + 0.5) * seg_w);
    float p_sx = 1.0 + (metal::abs(seg_stretch) * 0.38);
    float p_sy = 1.0 / metal::sqrt(p_sx);
    metal::float2 pill_ext = metal::float2((seg_w * 0.46) * p_sx, (seg_ext.y * 0.8) * p_sy);
    metal::float2 pill_c = metal::float2(pill_cx, seg_c.y);
    metal::float3 _e1013 = col_2;
    metal::float3 _e1014 = eval_glass_squircle(px_2, pill_c, pill_ext, metal::min(pill_ext.y * 0.88, seg_r * 0.82), 3.0, ior_1 + 0.14, disp_1 * 1.4, bevel_w_1 * 0.88, bevel_depth * 1.28, frost * 0.16, metal::float4(0.94, 0.98, 1.0, 0.1), accent_1, accent_i * 0.72, _e1013, u);
    col_2 = _e1014;
    metal::float4 _e1017 = u.light_vec;
    metal::float2 ptr_px = _e1017.xy * res_2;
    float d_ptr = metal::length(px_2 - ptr_px);
    metal::float3 _e1022 = col_2;
    col_2 = _e1022 + ((metal::float3(1.0, 0.92, 0.76) * metal::exp(-(d_ptr) / (16.0 * scale_2))) * 0.34);
    metal::float3 _e1036 = col_2;
    col_2 = _e1036 + ((metal::float3(1.0, 0.99, 0.96) * metal::smoothstep(3.5 * scale_2, 1.0 * scale_2, d_ptr)) * 0.65);
    metal::float3 _e1050 = col_2;
    metal::float3 _e1051 = aces_tonemap(_e1050);
    metal::float3 _e1052 = linear_to_srgb(_e1051);
    return metal::float4(_e1052, 1.0);
}
uint naga_f2u32(float value) {
    return static_cast<uint>(metal::clamp(value, 0.0, 4294967000.0));
}


struct bm_optics_renderInput {
};
[[max_total_threads_per_threadgroup(256)]] kernel void bm_optics_render(
  metal::uint3 gid [[thread_position_in_grid]]
, constant OpticsUniforms& u [[buffer(0)]]
, device type_3& out_pixels [[buffer(1)]]
, constant _mslBufferSizes& _buffer_sizes [[buffer(2)]]
) {
    bool local = {};
    float _e4 = u.viewport.x;
    uint w = naga_f2u32(_e4);
    float _e9 = u.viewport.y;
    uint h_2 = naga_f2u32(_e9);
    if (!((gid.x >= w))) {
        local = gid.y >= h_2;
    } else {
        local = true;
    }
    bool _e19 = local;
    if (_e19) {
        return;
    }
    metal::float4 _e29 = eval_optics(metal::float2(static_cast<float>(gid.x) + 0.5, static_cast<float>(gid.y) + 0.5), u);
    uint r_3 = naga_f2u32((metal::clamp(_e29.x, 0.0, 1.0) * 255.0) + 0.5);
    uint g_1 = naga_f2u32((metal::clamp(_e29.y, 0.0, 1.0) * 255.0) + 0.5);
    uint b_3 = naga_f2u32((metal::clamp(_e29.z, 0.0, 1.0) * 255.0) + 0.5);
    uint packed_rgba = ((4278190080u | (b_3 << 16u)) | (g_1 << 8u)) | r_3;
    uint packed_bgra = ((4278190080u | (r_3 << 16u)) | (g_1 << 8u)) | b_3;
    float _e82 = u.viewport.w;
    out_pixels[(gid.y * w) + gid.x] = (_e82 > 0.5) ? packed_bgra : packed_rgba;
    return;
}


struct vs_mainInput {
};
struct vs_mainOutput {
    metal::float4 pos [[position]];
    metal::float2 uv [[user(loc0), center_perspective]];
};
vertex vs_mainOutput vs_main(
  uint vid [[vertex_id]]
) {
    type_9 verts = type_9 {{metal::float2(-1.0, -1.0), metal::float2(3.0, -1.0), metal::float2(-1.0, 3.0)}};
    VsOut out = {};
    metal::float2 xy = verts.inner[vid];
    out.pos = metal::float4(xy, 0.0, 1.0);
    out.uv = metal::float2((xy.x * 0.5) + 0.5, 0.5 - (xy.y * 0.5));
    VsOut _e31 = out;
    const auto _tmp = _e31;
    return vs_mainOutput { _tmp.pos, _tmp.uv };
}


struct fs_mainInput {
    metal::float2 uv [[user(loc0), center_perspective]];
};
struct fs_mainOutput {
    metal::float4 member_2 [[color(0)]];
};
fragment fs_mainOutput fs_main(
  fs_mainInput varyings_2 [[stage_in]]
, metal::float4 pos [[position]]
, constant OpticsUniforms& u [[buffer(0)]]
) {
    const VsOut in = { pos, varyings_2.uv };
    metal::float4 _e4 = u.viewport;
    metal::float4 _e7 = eval_optics(in.uv * _e4.xy, u);
    return fs_mainOutput { _e7 };
}
