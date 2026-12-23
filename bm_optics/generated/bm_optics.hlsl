struct OpticsUniforms {
    float4 viewport;
    float4 optics0_;
    float4 optics1_;
    float4 tint_rgba;
    float4 light_vec;
    float4 button_geom;
    float4 button_state;
    float4 slider_geom;
    float4 slider_state;
    float4 seg_geom;
    float4 seg_state;
    float4 popover_geom;
    float4 popover_state;
    float4 accent_rgba;
    float4 btn_extra;
    float4 reserved;
};

struct GlassEval {
    float3 color;
    float alpha;
    float sdf;
    float rim_factor;
    int _end_pad_0;
    int _end_pad_1;
};

struct VsOut {
    float4 pos : SV_Position;
    float2 uv : LOC0;
};

static const float PI = 3.1415927;
static const float TAU = 6.2831855;

cbuffer u : register(b0) { OpticsUniforms u; }
RWByteAddressBuffer out_pixels : register(u1);

struct VertexOutput_vs_main {
    float2 uv : LOC0;
    float4 pos : SV_Position;
};

struct FragmentInput_fs_main {
    float2 uv_1 : LOC0;
    float4 pos_1 : SV_Position;
};

float sd_squircle(float2 p, float2 b, float r_in, float n_exp)
{
    float r_2 = min(r_in, (min(b.x, b.y) * 0.98));
    float2 inner = max((b - float2(r_2, r_2)), float2(0.0, 0.0));
    float2 q = (abs(p) - inner);
    float2 qp = max(q, float2(0.0, 0.0));
    float2 q2_ = (qp * qp);
    float2 q4_ = (q2_ * q2_);
    float l4_ = sqrt(sqrt((q4_.x + q4_.y)));
    float l2_ = length(qp);
    float blend = clamp(((n_exp - 2.0) * 0.5), 0.0, 1.0);
    float outside = lerp(l2_, l4_, blend);
    float inside = min(max(q.x, q.y), 0.0);
    return ((outside + inside) - r_2);
}

float sd_circle(float2 p_1, float r)
{
    return (length(p_1) - r);
}

float sd_segment(float2 p_2, float2 a, float2 b_1)
{
    float2 pa = (p_2 - a);
    float2 ba = (b_1 - a);
    float denom = max(dot(ba, ba), 1e-6);
    float h = clamp((dot(pa, ba) / denom), 0.0, 1.0);
    return length((pa - (ba * h)));
}

float2 squircle_grad(float2 p_3, float2 b_2, float r_1, float n_exp_1)
{
    const float _e8 = sd_squircle((p_3 + float2(1.25, 0.0)), b_2, r_1, n_exp_1);
    const float _e12 = sd_squircle((p_3 - float2(1.25, 0.0)), b_2, r_1, n_exp_1);
    float gx = (_e8 - _e12);
    const float _e17 = sd_squircle((p_3 + float2(0.0, 1.25)), b_2, r_1, n_exp_1);
    const float _e21 = sd_squircle((p_3 - float2(0.0, 1.25)), b_2, r_1, n_exp_1);
    float gy = (_e17 - _e21);
    float2 g = float2(gx, gy);
    float l = length(g);
    if ((l < 1e-5)) {
        return float2(0.0, -1.0);
    }
    return (g / (l).xx);
}

float hash21_(float2 p_4)
{
    float h_1 = dot(p_4, float2(127.1, 311.7));
    return frac((sin(h_1) * 43758.547));
}

float3 sample_backdrop(float2 px)
{
    float3 col = (float3)0;
    float3 spec_col = float3(1.0, 0.3, 0.32);
    bool local_1 = (bool)0;
    bool local_2 = (bool)0;
    bool local_3 = (bool)0;

    float4 _e3 = u.viewport;
    float2 res = max(_e3.xy, float2(1.0, 1.0));
    float2 uv_2 = (px / res);
    float aspect = (res.x / res.y);
    float2 p_norm = float2(((uv_2.x - 0.5) * aspect), (uv_2.y - 0.5));
    float t = u.viewport.z;
    float mode = u.optics1_.w;
    float horizon_y = (0.54 + (0.015 * sin(((uv_2.x * 5.0) + (t * 0.35)))));
    float sky_t = clamp((uv_2.y / max(horizon_y, 0.01)), 0.0, 1.0);
    float3 zenith = lerp(float3(0.025, 0.055, 0.145), float3(0.055, 0.03, 0.14), (mode * 0.5));
    float3 mid_sky = lerp(float3(0.065, 0.215, 0.44), float3(0.16, 0.095, 0.36), (mode * 0.5));
    float3 horizon_glow = lerp(float3(0.98, 0.46, 0.22), float3(0.24, 0.88, 0.78), (mode * 0.5));
    col = lerp(zenith, mid_sky, smoothstep(0.0, 0.72, sky_t));
    float3 _e85 = col;
    col = lerp(_e85, horizon_glow, (pow(smoothstep(0.45, 1.0, sky_t), 2.4) * 0.88));
    float2 sun_pos = float2((-0.32 * aspect), ((horizon_y - 0.54) - 0.05));
    float d_sun = length((p_norm - sun_pos));
    float3 _e103 = col;
    col = (_e103 + ((float3(1.35, 0.82, 0.48) * exp((-(d_sun) * 5.2))) * 0.75));
    float3 _e116 = col;
    col = (_e116 + ((float3(0.42, 0.76, 1.2) * exp((-(length((p_norm - float2((0.44 * aspect), -0.22)))) * 3.8))) * 0.55));
    if ((uv_2.y >= horizon_y)) {
        float depth = max((uv_2.y - horizon_y), 0.002);
        float3 sea_base = lerp(float3(0.03, 0.1, 0.17), float3(0.015, 0.045, 0.095), smoothstep(0.0, 0.45, depth));
        float wave_freq = (46.0 / (depth + 0.06));
        float ripple = (sin((((uv_2.x * 28.0) + (t * 1.4)) + (sin((depth * 32.0)) * 1.8))) * cos(((wave_freq * 0.22) - (t * 1.9))));
        float sun_path = exp((-(abs((p_norm.x - sun_pos.x))) * (5.5 + (depth * 8.0))));
        float shimmer = (((0.5 + (0.5 * ripple)) * sun_path) * exp((-(depth) * 3.2)));
        col = (sea_base + (horizon_glow * ((0.28 * exp((-(depth) * 7.5))) + (0.65 * shimmer))));
        float persp_z = (0.24 / (depth + 0.025));
        float persp_x = (((uv_2.x - 0.5) * persp_z) * 2.2);
        float gx_1 = abs((frac((persp_x * 1.8)) - 0.5));
        float gz = abs((frac(((persp_z * 0.85) - (t * 0.12))) - 0.5));
        float line_x = smoothstep(0.045, 0.008, gx_1);
        float line_z = smoothstep(0.055, 0.01, gz);
        float persp_grid = ((max(line_x, line_z) * smoothstep(0.0, 0.06, depth)) * exp((-(depth) * 1.4)));
        float3 _e250 = col;
        col = (_e250 + ((float3(0.24, 0.78, 0.96) * persp_grid) * 0.45));
    }
    float scale = max((min(res.x, res.y) / 720.0), 0.5);
    float cell_minor = (28.0 * scale);
    float cell_major = (112.0 * scale);
    float2 gm = (abs((frac(((px / (cell_minor).xx) + (0.5).xx)) - (0.5).xx)) * cell_minor);
    float2 gM = (abs((frac(((px / (cell_major).xx) + (0.5).xx)) - (0.5).xx)) * cell_major);
    float minor_line = smoothstep((1.25 * scale), (0.35 * scale), min(gm.x, gm.y));
    float major_line = smoothstep((1.9 * scale), (0.55 * scale), min(gM.x, gM.y));
    float3 _e308 = col;
    col = (_e308 + ((float3(0.42, 0.72, 0.96) * minor_line) * 0.14));
    float3 _e317 = col;
    col = (_e317 + ((float3(0.78, 0.9, 1.0) * major_line) * 0.28));
    float cross_x = (smoothstep((1.6 * scale), (0.4 * scale), gM.x) * smoothstep((7.5 * scale), (2.0 * scale), gM.y));
    float cross_y = (smoothstep((1.6 * scale), (0.4 * scale), gM.y) * smoothstep((7.5 * scale), (2.0 * scale), gM.x));
    float3 _e352 = col;
    col = (_e352 + ((float3(1.0, 0.88, 0.55) * max(cross_x, cross_y)) * 0.42));
    float diag1_ = ((p_norm.x * 0.86) + (p_norm.y * 0.51));
    float stripe_wave = sin(((diag1_ * 48.0) - (t * 0.65)));
    float stripe_band = exp((-(pow(((p_norm.y + 0.04) - (0.14 * sin(((p_norm.x * 3.2) + (t * 0.4))))), 2.0)) * 18.0));
    float bar_y = (uv_2.y - 0.36);
    float bar_mask = ((exp(((-(bar_y) * bar_y) * 42.0)) * smoothstep(0.06, 0.16, uv_2.x)) * smoothstep(0.94, 0.84, uv_2.x));
    float bar_phase = frac(((uv_2.x * 10.0) + (0.04 * sin((t * 0.5)))));
    float bar_sharp = (smoothstep(0.04, 0.09, bar_phase) * smoothstep(0.96, 0.91, bar_phase));
    float band_idx = floor((frac((uv_2.x * 2.0)) * 5.0));
    if ((band_idx > 0.5)) {
        local_1 = (band_idx < 1.5);
    } else {
        local_1 = false;
    }
    bool _e448 = local_1;
    if (_e448) {
        spec_col = float3(1.0, 0.72, 0.18);
    } else {
        if ((band_idx >= 1.5)) {
            local_2 = (band_idx < 2.5);
        } else {
            local_2 = false;
        }
        bool _e460 = local_2;
        if (_e460) {
            spec_col = float3(0.14, 0.92, 0.62);
        } else {
            if ((band_idx >= 2.5)) {
                local_3 = (band_idx < 3.5);
            } else {
                local_3 = false;
            }
            bool _e472 = local_3;
            if (_e472) {
                spec_col = float3(0.16, 0.78, 1.0);
            } else {
                if ((band_idx >= 3.5)) {
                    spec_col = float3(0.68, 0.42, 1.0);
                }
            }
        }
    }
    float3 _e483 = col;
    float3 _e484 = spec_col;
    col = lerp(_e483, (_e484 * 1.15), ((bar_mask * bar_sharp) * 0.52));
    float ruler_y = (uv_2.y - 0.73);
    float ruler_env = exp(((-(ruler_y) * ruler_y) * 64.0));
    float ruler_stripes = smoothstep(0.22, 0.68, sin((((uv_2.x * 42.0) + (uv_2.y * 14.0)) * PI)));
    float3 ruler_col = lerp(float3(0.1, 0.84, 0.95), float3(1.0, 0.48, 0.24), smoothstep(0.22, 0.78, uv_2.x));
    float3 _e525 = col;
    col = (_e525 + (((ruler_col * ruler_env) * ruler_stripes) * 0.36));
    float2 ring_c = float2((0.14 * aspect), -0.06);
    float r_dist = length((p_norm - ring_c));
    float ring_pat = smoothstep(0.0055, 0.0012, (abs((frac((r_dist * 9.5)) - 0.5)) / 9.5));
    float3 _e548 = col;
    col = (_e548 + (((float3(0.55, 0.88, 1.0) * ring_pat) * exp((-(r_dist) * 2.4))) * 0.38));
    float3 _e562 = col;
    col = (_e562 + (((float3(0.95, 0.62, 0.32) * stripe_band) * (0.5 + (0.5 * stripe_wave))) * 0.2));
    float orb0_ = exp((-(length((p_norm - float2(-0.46, -0.14)))) * 7.5));
    float orb1_ = exp((-(length((p_norm - float2(0.1, -0.18)))) * 6.5));
    float orb2_ = exp((-(length((p_norm - float2(0.48, 0.08)))) * 6.8));
    float orb3_ = exp((-(length((p_norm - float2(-0.22, 0.24)))) * 7.2));
    float orb4_ = exp((-(length((p_norm - float2(0.24, 0.25)))) * 7.0));
    float3 _e621 = col;
    col = (_e621 + ((float3(1.0, 0.36, 0.48) * orb0_) * 0.62));
    float3 _e630 = col;
    col = (_e630 + ((float3(0.24, 0.96, 0.78) * orb1_) * 0.55));
    float3 _e639 = col;
    col = (_e639 + ((float3(0.52, 0.44, 1.0) * orb2_) * 0.58));
    float3 _e648 = col;
    col = (_e648 + ((float3(1.0, 0.78, 0.26) * orb3_) * 0.52));
    float3 _e657 = col;
    col = (_e657 + ((float3(0.22, 0.74, 1.0) * orb4_) * 0.54));
    float3 _e666 = col;
    return _e666;
}

float3 eval_glass_squircle(float2 px_1, float2 center_, float2 half_ext, float corner_r, float n_exp_2, float ior_in, float disp_in, float bevel_w_in, float bevel_depth_in, float frost_in, float4 tint, float3 accent, float accent_amt, float3 base_bg)
{
    bool local_4 = (bool)0;
    float3 out_col = (float3)0;
    float3 refr_col = (float3)0;
    float3 col_1 = (float3)0;

    float4 _e16 = u.viewport;
    float2 res_1 = max(_e16.xy, float2(1.0, 1.0));
    float scale_1 = max((min(res_1.x, res_1.y) / 720.0), 0.5);
    float2 local_6 = (px_1 - center_);
    float pad = (64.0 * scale_1);
    if (!((abs(local_6.x) > (half_ext.x + pad)))) {
        local_4 = (abs(local_6.y) > (half_ext.y + pad));
    } else {
        local_4 = true;
    }
    bool _e46 = local_4;
    if (_e46) {
        return base_bg;
    }
    const float _e47 = sd_squircle(local_6, half_ext, corner_r, n_exp_2);
    if ((_e47 > pad)) {
        return base_bg;
    }
    float _e52 = u.light_vec.x;
    float _e58 = u.light_vec.y;
    float2 light_px = float2((_e52 * res_1.x), (_e58 * res_1.y));
    float2 to_light_2d = (light_px - px_1);
    float _e68 = u.light_vec.z;
    float3 light_dir = normalize(float3(to_light_2d.x, to_light_2d.y, (_e68 * min(res_1.x, res_1.y))));
    out_col = base_bg;
    if ((_e47 >= 0.0)) {
        float2 shadow_off = (-(light_dir.xy) * (14.0 * scale_1));
        const float _e86 = sd_squircle((local_6 - shadow_off), (half_ext * 0.99), corner_r, n_exp_2);
        float shadow = (exp((-(max(_e86, 0.0)) / (26.0 * scale_1))) * 0.42);
        float3 _e96 = out_col;
        out_col = (_e96 * (1.0 - shadow));
        if ((_e47 < (44.0 * scale_1))) {
            const float2 _e103 = squircle_grad(local_6, half_ext, corner_r, n_exp_2);
            float away_light = clamp(dot(_e103, -(normalize((to_light_2d + float2(0.0001, 0.0001))))), 0.0, 1.0);
            float _e124 = u.light_vec.w;
            float caustic_falloff = (((exp((-(_e47) / (18.0 * scale_1))) * away_light) * away_light) * _e124);
            float3 caustic_rgb = lerp(float3(0.55, 0.88, 1.0), accent, 0.45);
            float3 _e132 = out_col;
            out_col = (_e132 + ((caustic_rgb * caustic_falloff) * 0.36));
        }
        if ((_e47 > (1.8 * scale_1))) {
            float3 _e140 = out_col;
            return _e140;
        }
    }
    float bevel_w = clamp((bevel_w_in * scale_1), (6.0 * scale_1), (min(half_ext.x, half_ext.y) * 0.95));
    float depth_in = max(-(_e47), 0.0);
    float t_bevel = clamp((depth_in / bevel_w), 0.0, 1.0);
    const float2 _e157 = squircle_grad(local_6, half_ext, corner_r, n_exp_2);
    float rim_curve = (1.0 - t_bevel);
    float rim_slope = (rim_curve / sqrt(max((1.0 - ((rim_curve * rim_curve) * 0.88)), 0.08)));
    float2 face_tilt = ((local_6 / max(half_ext, float2(1.0, 1.0))) * 0.14);
    float2 n_xy = ((_e157 * clamp((rim_slope * 0.72), 0.0, 0.94)) + (face_tilt * t_bevel));
    float n_z = sqrt(max((1.0 - min(dot(n_xy, n_xy), 0.96)), 0.04));
    float3 N = normalize(float3(n_xy.x, n_xy.y, n_z));
    float h_dome = (0.22 + (0.78 * sqrt(max((1.0 - (rim_curve * rim_curve)), 0.0))));
    float eff_depth = ((bevel_depth_in * scale_1) * (0.45 + (0.85 * h_dome)));
    float3 V = float3(0.0, 0.0, -1.0);
    float ior = clamp(ior_in, 1.02, 2.2);
    float disp = clamp(disp_in, 0.0, 0.18);
    float eta_r = (1.0 / max((ior - (disp * 1.15)), 1.01));
    float eta_g = (1.0 / ior);
    float eta_b = (1.0 / (ior + (disp * 1.25)));
    float3 refr_r = refract(V, N, eta_r);
    float3 refr_g = refract(V, N, eta_g);
    float3 refr_b = refract(V, N, eta_b);
    float2 off_r = ((refr_r.xy / (min(refr_r.z, -0.22)).xx) * -(eff_depth));
    float2 off_g = ((refr_g.xy / (min(refr_g.z, -0.22)).xx) * -(eff_depth));
    float2 off_b = ((refr_b.xy / (min(refr_b.z, -0.22)).xx) * -(eff_depth));
    float rim_band = ((1.0 - t_bevel) * (1.0 - t_bevel));
    float2 prism_vec = (_e157 * (((disp * 26.0) * scale_1) * rim_band));
    const float3 _e275 = sample_backdrop(((px_1 + off_r) + prism_vec));
    const float3 _e277 = sample_backdrop((px_1 + off_g));
    const float3 _e280 = sample_backdrop(((px_1 + off_b) - prism_vec));
    refr_col = float3(_e275.x, _e277.y, _e280.z);
    float frost_px = (((clamp(frost_in, 0.0, 2.0) * 3.8) * scale_1) * (0.45 + (0.55 * t_bevel)));
    if ((frost_px >= 0.25)) {
        float2 tap_a = (float2(0.866, 0.5) * frost_px);
        float2 tap_b = (float2(-0.5, 0.866) * frost_px);
        const float3 _e309 = sample_backdrop(((px_1 + off_g) + tap_a));
        const float3 _e312 = sample_backdrop(((px_1 + off_g) - tap_b));
        float3 scatter = ((_e309 + _e312) * 0.5);
        float scatter_w = clamp(((frost_in * 0.42) * (0.35 + (0.65 * t_bevel))), 0.0, 0.48);
        float3 _e326 = refr_col;
        refr_col = lerp(_e326, scatter, scatter_w);
    }
    float3 _e328 = refr_col;
    float3 glass_body = lerp((_e328 * (1.03 + (0.08 * accent_amt))), tint.xyz, clamp((tint.w * (0.65 + (0.35 * h_dome))), 0.0, 0.55));
    col_1 = (glass_body + (accent * (accent_amt * (0.08 + (0.16 * rim_band)))));
    float3 V_up = float3(0.0, 0.0, 1.0);
    float ndotv = clamp(dot(N, V_up), 0.0, 1.0);
    float f0_root = ((ior - 1.0) / (ior + 1.0));
    float f0_ = (f0_root * f0_root);
    float _e374 = u.optics1_.x;
    float fresnel = (f0_ + ((1.0 - f0_) * pow((1.0 - ndotv), clamp(_e374, 1.5, 8.0))));
    float3 refl_dir = reflect(-(V_up), N);
    float3 env_sky = lerp(float3(0.32, 0.58, 0.92), float3(1.0, 0.92, 0.84), clamp((0.5 - (refl_dir.y * 0.7)), 0.0, 1.0));
    float3 _e400 = col_1;
    col_1 = lerp(_e400, (env_sky * 1.15), clamp((fresnel * 0.78), 0.0, 0.82));
    float3 H = normalize((light_dir + V_up));
    float ndoth = clamp(dot(N, H), 0.0, 1.0);
    float spec_broad = (pow(ndoth, 28.0) * 0.35);
    float spec_tight = (pow(ndoth, 160.0) * 1.35);
    float _e432 = u.optics1_.z;
    float3 spec_col_1 = ((float3(1.0, 0.98, 0.95) * (spec_broad + spec_tight)) * _e432);
    float3 _e434 = col_1;
    col_1 = (_e434 + (spec_col_1 * (0.28 + (0.92 * rim_band))));
    float outer_lip = exp(-(pow((depth_in / (2.1 * scale_1)), 2.0)));
    float inner_lip = (exp(-(pow(((depth_in - (bevel_w * 0.58)) / (3.2 * scale_1)), 2.0))) * 0.42);
    float rim_align = (0.48 + (0.52 * clamp(dot(_e157, normalize((light_dir.xy + float2(0.0001, 0.0001)))), -0.2, 1.0)));
    float rim_opp = (0.25 + (0.75 * clamp(dot(-(_e157), normalize((light_dir.xy + float2(0.0001, 0.0001)))), 0.0, 1.0)));
    float3 _e489 = col_1;
    float _e499 = u.optics1_.z;
    col_1 = (_e489 + (((float3(0.96, 0.99, 1.0) * outer_lip) * rim_align) * (0.58 * _e499)));
    float3 _e504 = col_1;
    col_1 = (_e504 + (((lerp(float3(0.52, 0.86, 1.0), accent, 0.5) * inner_lip) * rim_opp) * 0.48));
    float cov = smoothstep((1.25 * scale_1), (-1.25 * scale_1), _e47);
    float3 _e521 = out_col;
    float3 _e522 = col_1;
    return lerp(_e521, _e522, cov);
}

float3 aces_tonemap(float3 x)
{
    return clamp(((x * ((2.51 * x) + (0.03).xxx)) / ((x * ((2.43 * x) + (0.59).xxx)) + (0.14).xxx)), float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0));
}

float3 linear_to_srgb(float3 c)
{
    float3 clamped = clamp(c, float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0));
    return pow(clamped, float3(0.45454547, 0.45454547, 0.45454547));
}

float4 eval_optics(float2 px_2)
{
    float3 col_2 = (float3)0;
    bool local_5 = (bool)0;
    int i = int(1);
    int j = int(0);

    float4 _e3 = u.viewport;
    float2 res_2 = max(_e3.xy, float2(1.0, 1.0));
    float min_dim = min(res_2.x, res_2.y);
    float scale_2 = max((min_dim / 720.0), 0.5);
    float t_1 = u.viewport.z;
    float ior_1 = u.optics0_.x;
    float disp_1 = u.optics0_.y;
    float bevel_w_1 = u.optics0_.z;
    float bevel_depth = u.optics0_.w;
    float frost = u.optics1_.y;
    float4 _e42 = u.accent_rgba;
    float3 accent_1 = _e42.xyz;
    float accent_i = u.accent_rgba.w;
    const float3 _e48 = sample_backdrop(px_2);
    col_2 = _e48;
    float _e53 = u.popover_state.x;
    float pop_open = clamp(_e53, 0.02, 1.25);
    float pop_tilt = u.popover_state.y;
    float4 _e63 = u.popover_geom;
    float2 pop_c = ((_e63.xy * res_2) + float2(0.0, (((1.0 - pop_open) * 42.0) * scale_2)));
    float4 _e76 = u.popover_geom;
    float2 pop_ext = ((_e76.zw * res_2) * float2((0.88 + (0.12 * pop_open)), (0.72 + (0.28 * pop_open))));
    float _e92 = u.popover_state.z;
    float pop_r = (_e92 * min_dim);
    float2 pop_local = (px_2 - pop_c);
    float4 _e106 = u.tint_rgba;
    float3 _e109 = col_2;
    const float3 _e110 = eval_glass_squircle(px_2, pop_c, pop_ext, pop_r, 3.6, ior_1, (disp_1 * 1.15), (bevel_w_1 * 1.28), (bevel_depth * 1.18), (frost * 0.65), _e106, accent_1, (accent_i * 0.55), _e109);
    col_2 = _e110;
    const float _e112 = sd_squircle(pop_local, pop_ext, pop_r, 3.6);
    if ((_e112 < (-6.0 * scale_2))) {
        float inner_mask = smoothstep((-6.0 * scale_2), (-18.0 * scale_2), _e112);
        float2 gauge_c = float2((-(pop_ext.x) * 0.54), 0.0);
        float2 gp = (pop_local - gauge_c);
        float gr = length(gp);
        float gauge_rad = (pop_ext.y * 0.56);
        float ring_track = exp(-(pow(((gr - gauge_rad) / (3.0 * scale_2)), 2.0)));
        float ang = atan2(gp.y, gp.x);
        float fill_span = ((clamp(((ior_1 - 1.0) / 1.0), 0.08, 0.98) * TAU) - PI);
        float arc_on = smoothstep(0.06, -0.04, (ang - fill_span));
        float3 _e158 = col_2;
        col_2 = (_e158 + (((float3(0.9, 0.96, 1.0) * ring_track) * 0.22) * inner_mask));
        float3 _e168 = col_2;
        col_2 = (_e168 + ((((lerp(accent_1, float3(1.0, 0.84, 0.42), 0.35) * ring_track) * arc_on) * 0.85) * inner_mask));
        float _e184 = u.btn_extra.z;
        float dot_ang = (_e184 + (t_1 * 0.65));
        float2 dot_p = (gauge_c + (float2(cos(dot_ang), sin(dot_ang)) * (gauge_rad * 0.62)));
        float d_dot = length((pop_local - dot_p));
        float3 _e197 = col_2;
        col_2 = (_e197 + (((float3(1.0, 0.95, 0.85) * exp((-(d_dot) / (5.5 * scale_2)))) * 0.72) * inner_mask));
        float2 bar_area_c = float2((pop_ext.x * 0.2), (-(pop_ext.y) * 0.14));
        float2 bar_ext = float2((pop_ext.x * 0.56), (pop_ext.y * 0.11));
        float2 bp = (pop_local - bar_area_c);
        const float _e232 = sd_squircle(bp, bar_ext, (bar_ext.y * 0.9), 2.6);
        if ((_e232 < (2.0 * scale_2))) {
            float bcov = smoothstep((1.5 * scale_2), (-1.5 * scale_2), _e232);
            float bx = clamp(((bp.x + bar_ext.x) / max((2.0 * bar_ext.x), 1.0)), 0.0, 1.0);
            float spec_r = (clamp((1.5 - abs(((bx * 4.0) - 0.6))), 0.0, 1.0) + clamp(((bx * 2.5) - 1.8), 0.0, 0.65));
            float spec_g = clamp((1.4 - abs(((bx * 4.0) - 1.8))), 0.0, 1.0);
            float spec_b = clamp((1.5 - abs(((bx * 4.0) - 3.2))), 0.0, 1.0);
            float3 spec_rgb = float3(spec_r, spec_g, spec_b);
            float fill_x = smoothstep(clamp(((disp_1 * 12.0) + 0.18), 0.15, 0.98), clamp(((disp_1 * 12.0) + 0.12), 0.1, 0.92), bx);
            float3 _e307 = col_2;
            float3 _e308 = col_2;
            col_2 = lerp(_e307, lerp((_e308 * 0.65), (spec_rgb * 1.15), (0.25 + (0.75 * fill_x))), ((bcov * 0.65) * inner_mask));
        }
        float2 wave_c = float2((pop_ext.x * 0.2), (pop_ext.y * 0.3));
        float2 wp = (pop_local - wave_c);
        if ((abs(wp.x) < bar_ext.x)) {
            local_5 = (abs(wp.y) < (pop_ext.y * 0.26));
        } else {
            local_5 = false;
        }
        bool _e343 = local_5;
        if (_e343) {
            float wx = (wp.x / max(bar_ext.x, 1.0));
            float wy = ((sin((((wx * 9.0) + (t_1 * 2.2)) + (pop_tilt * 3.0))) * (pop_ext.y * 0.14)) * cos((wx * 1.4)));
            float w_dist = abs((wp.y - wy));
            float w_glow = exp((-(w_dist) / (2.4 * scale_2)));
            float3 _e374 = col_2;
            col_2 = (_e374 + (((lerp(float3(0.42, 0.94, 1.0), accent_1, 0.4) * w_glow) * 0.78) * inner_mask));
        }
    }
    float _e389 = u.button_state.x;
    float btn_press = clamp(_e389, 0.0, 1.2);
    float _e396 = u.button_state.y;
    float btn_hover = clamp(_e396, 0.0, 1.2);
    float btn_scale = ((1.0 - (0.055 * btn_press)) + (0.025 * btn_hover));
    float4 _e409 = u.button_geom;
    float2 btn_c = ((_e409.xy * res_2) + float2(0.0, ((btn_press * 3.5) * scale_2)));
    float4 _e420 = u.button_geom;
    float2 btn_ext = ((_e420.zw * res_2) * btn_scale);
    float _e427 = u.button_state.w;
    float btn_r = ((_e427 * min_dim) * btn_scale);
    float _e436 = u.btn_extra.x;
    float _e440 = u.btn_extra.x;
    float btn_ior = ((_e440 > 1.01) ? _e436 : (ior_1 + (0.08 * btn_hover)));
    float _e447 = u.btn_extra.y;
    float btn_disp = (disp_1 * ((1.15 + (_e447 * 0.4)) + (0.35 * btn_press)));
    float _e459 = u.tint_rgba.x;
    float _e469 = u.tint_rgba.y;
    float _e479 = u.tint_rgba.z;
    float _e489 = u.tint_rgba.w;
    float4 btn_tint = float4(lerp(_e459, accent_1.x, (0.24 + (0.22 * btn_hover))), lerp(_e469, accent_1.y, (0.24 + (0.22 * btn_hover))), lerp(_e479, accent_1.z, (0.24 + (0.22 * btn_hover))), (_e489 + (0.05 * btn_hover)));
    float3 _e512 = col_2;
    const float3 _e513 = eval_glass_squircle(px_2, btn_c, btn_ext, btn_r, 3.2, btn_ior, btn_disp, (bevel_w_1 * 0.92), (bevel_depth * (1.05 - (0.22 * btn_press))), (frost * 0.45), btn_tint, accent_1, (accent_i * ((0.65 + (0.55 * btn_hover)) + (0.45 * btn_press))), _e512);
    col_2 = _e513;
    float2 bp_loc = (px_2 - btn_c);
    const float _e516 = sd_squircle(bp_loc, btn_ext, btn_r, 3.2);
    if ((_e516 < (-4.0 * scale_2))) {
        float icon_r = (btn_ext.y * 0.42);
        float2 icon_c = float2((-(btn_ext.x) * 0.44), 0.0);
        float d_ring = abs((length((bp_loc - icon_c)) - icon_r));
        float _e536 = u.button_state.z;
        float pulse = (0.72 + (0.28 * sin((_e536 * TAU))));
        float3 _e544 = col_2;
        col_2 = (_e544 + ((float3(0.94, 0.99, 1.0) * exp((-(d_ring) / (2.0 * scale_2)))) * (0.78 * pulse)));
        const float _e576 = sd_segment(bp_loc, float2((-(btn_ext.x) * 0.14), (-(btn_ext.y) * 0.16)), float2((btn_ext.x * 0.58), (-(btn_ext.y) * 0.16)));
        const float _e592 = sd_segment(bp_loc, float2((-(btn_ext.x) * 0.14), (btn_ext.y * 0.18)), float2((btn_ext.x * 0.34), (btn_ext.y * 0.18)));
        float3 _e593 = col_2;
        col_2 = (_e593 + ((float3(0.95, 0.98, 1.0) * exp((-(_e576) / (2.4 * scale_2)))) * 0.72));
        float3 _e607 = col_2;
        col_2 = (_e607 + ((lerp(float3(0.72, 0.92, 1.0), accent_1, 0.5) * exp((-(_e592) / (2.2 * scale_2)))) * 0.58));
    }
    float4 _e625 = u.slider_geom;
    float2 sl_c = (_e625.xy * res_2);
    float4 _e630 = u.slider_geom;
    float2 sl_ext = (_e630.zw * res_2);
    float _e636 = u.slider_state.x;
    float sl_val = clamp(_e636, 0.0, 1.0);
    float _e643 = u.slider_state.y;
    float sl_stretch = clamp(_e643, -0.45, 0.45);
    float _e650 = u.slider_state.z;
    float sl_knob_r = (_e650 * min_dim);
    float _e655 = u.slider_state.w;
    float sl_hover = clamp(_e655, 0.0, 1.0);
    float3 _e683 = col_2;
    const float3 _e684 = eval_glass_squircle(px_2, sl_c, sl_ext, (sl_ext.y * 0.98), 2.4, (ior_1 * 0.94), (disp_1 * 0.65), max((sl_ext.y * 0.75), (6.0 * scale_2)), (bevel_depth * 0.55), (frost * 0.75), float4(0.1, 0.18, 0.3, 0.24), accent_1, 0.35, _e683);
    col_2 = _e684;
    float2 sl_loc = (px_2 - sl_c);
    const float _e690 = sd_squircle(sl_loc, sl_ext, (sl_ext.y * 0.98), 2.4);
    float knob_x = (((sl_c.x - sl_ext.x) + sl_knob_r) + (sl_val * max((2.0 * (sl_ext.x - sl_knob_r)), 1.0)));
    if ((_e690 < (-1.0 * scale_2))) {
        float fill_cov = smoothstep((knob_x + (4.0 * scale_2)), (knob_x - (8.0 * scale_2)), px_2.x);
        float3 fill_grad = lerp(accent_1, float3(0.98, 0.84, 0.44), clamp(((px_2.x - (sl_c.x - sl_ext.x)) / max((2.0 * sl_ext.x), 1.0)), 0.0, 1.0));
        float3 _e733 = col_2;
        col_2 = (_e733 + ((fill_grad * fill_cov) * 0.42));
        float tick_u = frac(((sl_loc.x + sl_ext.x) / (18.0 * scale_2)));
        float tick_m = smoothstep(0.14, 0.03, abs((tick_u - 0.5)));
        float3 _e751 = col_2;
        col_2 = (_e751 + ((float3(0.92, 0.97, 1.0) * tick_m) * 0.22));
    }
    float stretch_x = ((1.0 + (abs(sl_stretch) * 0.65)) + (0.06 * sl_hover));
    float stretch_y = (1.0 / sqrt(stretch_x));
    float2 knob_c = float2(knob_x, sl_c.y);
    float2 knob_ext = float2(((sl_knob_r * 1.42) * stretch_x), ((sl_knob_r * 0.92) * stretch_y));
    float3 _e805 = col_2;
    const float3 _e806 = eval_glass_squircle(px_2, knob_c, knob_ext, (knob_ext.y * 0.96), 2.8, (ior_1 + 0.16), (disp_1 * 1.45), (knob_ext.y * 0.92), (bevel_depth * 1.38), (frost * 0.12), float4(0.96, 0.99, 1.0, 0.08), accent_1, (accent_i * (0.48 + (0.45 * sl_hover))), _e805);
    col_2 = _e806;
    float4 _e809 = u.seg_geom;
    float2 seg_c = (_e809.xy * res_2);
    float4 _e814 = u.seg_geom;
    float2 seg_ext = (_e814.zw * res_2);
    float _e820 = u.seg_state.w;
    float seg_r = (_e820 * min_dim);
    float _e825 = u.seg_state.z;
    float seg_count = max(_e825, 2.0);
    float _e831 = u.seg_state.x;
    float seg_idx = clamp(_e831, 0.0, (seg_count - 1.0));
    float _e839 = u.seg_state.y;
    float seg_stretch = clamp(_e839, -0.55, 0.55);
    float3 _e860 = col_2;
    const float3 _e861 = eval_glass_squircle(px_2, seg_c, seg_ext, seg_r, 3.0, (ior_1 * 0.96), (disp_1 * 0.78), (bevel_w_1 * 0.72), (bevel_depth * 0.72), (frost * 0.85), float4(0.08, 0.14, 0.24, 0.22), accent_1, 0.28, _e860);
    col_2 = _e861;
    float seg_w = ((2.0 * seg_ext.x) / seg_count);
    float2 seg_loc = (px_2 - seg_c);
    const float _e868 = sd_squircle(seg_loc, seg_ext, seg_r, 3.0);
    if ((_e868 < (-3.0 * scale_2))) {
        uint2 loop_bound = uint2(4294967295u, 4294967295u);
        bool loop_init = true;
        while(true) {
            if (all(loop_bound == uint2(0u, 0u))) { break; }
            loop_bound -= uint2(loop_bound.y == 0u, 1u);
            if (!loop_init) {
                int _e907 = i;
                i = asint(asuint(_e907) + asuint(int(1)));
            }
            loop_init = false;
            int _e874 = i;
            if ((_e874 < int(4))) {
            } else {
                break;
            }
            {
                int _e879 = i;
                float div_x = (-(seg_ext.x) + (float(_e879) * seg_w));
                const float _e892 = sd_segment(seg_loc, float2(div_x, (-(seg_ext.y) * 0.44)), float2(div_x, (seg_ext.y * 0.44)));
                float3 _e893 = col_2;
                col_2 = (_e893 + ((float3(0.85, 0.94, 1.0) * exp((-(_e892) / (1.4 * scale_2)))) * 0.32));
            }
        }
        uint2 loop_bound_1 = uint2(4294967295u, 4294967295u);
        bool loop_init_1 = true;
        while(true) {
            if (all(loop_bound_1 == uint2(0u, 0u))) { break; }
            loop_bound_1 -= uint2(loop_bound_1.y == 0u, 1u);
            if (!loop_init_1) {
                int _e961 = j;
                j = asint(asuint(_e961) + asuint(int(1)));
            }
            loop_init_1 = false;
            int _e912 = j;
            if ((_e912 < int(4))) {
            } else {
                break;
            }
            {
                int _e917 = j;
                float pip_x = (-(seg_ext.x) + ((float(_e917) + 0.5) * seg_w));
                float d_pip = length((seg_loc - float2(pip_x, 0.0)));
                int _e927 = j;
                float is_sel = exp((-(pow((seg_idx - float(_e927)), 2.0)) * 6.0));
                float3 pip_col = lerp(float3(0.7, 0.84, 0.98), float3(1.0, 0.96, 0.82), is_sel);
                float3 _e945 = col_2;
                col_2 = (_e945 + ((pip_col * exp((-(d_pip) / ((3.8 + (2.4 * is_sel)) * scale_2)))) * (0.35 + (0.58 * is_sel))));
            }
        }
    }
    float pill_cx = ((seg_c.x - seg_ext.x) + ((seg_idx + 0.5) * seg_w));
    float p_sx = (1.0 + (abs(seg_stretch) * 0.38));
    float p_sy = (1.0 / sqrt(p_sx));
    float2 pill_ext = float2(((seg_w * 0.46) * p_sx), ((seg_ext.y * 0.8) * p_sy));
    float2 pill_c = float2(pill_cx, seg_c.y);
    float3 _e1013 = col_2;
    const float3 _e1014 = eval_glass_squircle(px_2, pill_c, pill_ext, min((pill_ext.y * 0.88), (seg_r * 0.82)), 3.0, (ior_1 + 0.14), (disp_1 * 1.4), (bevel_w_1 * 0.88), (bevel_depth * 1.28), (frost * 0.16), float4(0.94, 0.98, 1.0, 0.1), accent_1, (accent_i * 0.72), _e1013);
    col_2 = _e1014;
    float4 _e1017 = u.light_vec;
    float2 ptr_px = (_e1017.xy * res_2);
    float d_ptr = length((px_2 - ptr_px));
    float3 _e1022 = col_2;
    col_2 = (_e1022 + ((float3(1.0, 0.92, 0.76) * exp((-(d_ptr) / (16.0 * scale_2)))) * 0.34));
    float3 _e1036 = col_2;
    col_2 = (_e1036 + ((float3(1.0, 0.99, 0.96) * smoothstep((3.5 * scale_2), (1.0 * scale_2), d_ptr)) * 0.65));
    float3 _e1050 = col_2;
    const float3 _e1051 = aces_tonemap(_e1050);
    const float3 _e1052 = linear_to_srgb(_e1051);
    return float4(_e1052, 1.0);
}

uint naga_f2u32(float value) {
    return uint(clamp(value, 0.0, 4294967000.0));
}

[numthreads(16, 16, 1)]
void bm_optics_render(uint3 gid : SV_DispatchThreadID)
{
    bool local = (bool)0;

    float _e4 = u.viewport.x;
    uint w = naga_f2u32(_e4);
    float _e9 = u.viewport.y;
    uint h_2 = naga_f2u32(_e9);
    if (!((gid.x >= w))) {
        local = (gid.y >= h_2);
    } else {
        local = true;
    }
    bool _e19 = local;
    if (_e19) {
        return;
    }
    const float4 _e29 = eval_optics(float2((float(gid.x) + 0.5), (float(gid.y) + 0.5)));
    uint r_3 = naga_f2u32(((clamp(_e29.x, 0.0, 1.0) * 255.0) + 0.5));
    uint g_1 = naga_f2u32(((clamp(_e29.y, 0.0, 1.0) * 255.0) + 0.5));
    uint b_3 = naga_f2u32(((clamp(_e29.z, 0.0, 1.0) * 255.0) + 0.5));
    uint packed_rgba = (((4278190080u | (b_3 << 16u)) | (g_1 << 8u)) | r_3);
    uint packed_bgra = (((4278190080u | (r_3 << 16u)) | (g_1 << 8u)) | b_3);
    float _e82 = u.viewport.w;
    out_pixels.Store(((gid.y * w) + gid.x)*4, asuint(((_e82 > 0.5) ? packed_bgra : packed_rgba)));
    return;
}

typedef float2 ret_Constructarray3_float2_[3];
ret_Constructarray3_float2_ Constructarray3_float2_(float2 arg0, float2 arg1, float2 arg2) {
    float2 ret[3] = { arg0, arg1, arg2 };
    return ret;
}

VertexOutput_vs_main vs_main(uint vid : SV_VertexID)
{
    float2 verts[3] = Constructarray3_float2_(float2(-1.0, -1.0), float2(3.0, -1.0), float2(-1.0, 3.0));
    VsOut out_ = (VsOut)0;

    float2 xy = verts[min(uint(vid), 2u)];
    out_.pos = float4(xy, 0.0, 1.0);
    out_.uv = float2(((xy.x * 0.5) + 0.5), (0.5 - (xy.y * 0.5)));
    VsOut _e31 = out_;
    const VsOut vsout = _e31;
    const VertexOutput_vs_main vsout_1 = { vsout.uv, vsout.pos };
    return vsout_1;
}

float4 fs_main(FragmentInput_fs_main fragmentinput_fs_main) : SV_Target0
{
    VsOut in_ = { float4(fragmentinput_fs_main.pos_1.xyz, 1.0 / fragmentinput_fs_main.pos_1.w), fragmentinput_fs_main.uv_1 };
    float4 _e4 = u.viewport;
    const float4 _e7 = eval_optics((in_.uv * _e4.xy));
    return _e7;
}
