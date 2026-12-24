// bm_optics — Single-Source WGSL Physical Edge-Refraction, Snell Chromatic Dispersion
// & Fresnel Liquid-Glass UI Material Primitive (MIT License, Clean-Room Optics).
//
// 16-byte-aligned uniform layout: 16 x vec4<f32> = 64 floats = 256 bytes.
// Identical byte-for-byte across Blood native, Blood WASM32, WebGPU, Metal, SPIR-V, HLSL.

struct OpticsUniforms {
    viewport: vec4<f32>,       // x: width, y: height, z: time_s, w: pack_bgra (>0.5 => BGRA8)
    optics0: vec4<f32>,        // x: ior (1.0..2.0), y: dispersion, z: bevel_width_px, w: bevel_depth_px
    optics1: vec4<f32>,        // x: fresnel_power, y: frost_sigma, z: spec_intensity, w: backdrop_mode
    tint_rgba: vec4<f32>,      // r, g, b, tint_alpha
    light_vec: vec4<f32>,      // x: pointer_x_norm, y: pointer_y_norm, z: light_z, w: caustic_strength
    button_geom: vec4<f32>,    // cx, cy, half_w, half_h (normalized 0..1)
    button_state: vec4<f32>,   // press_spring, hover_spring, pulse_phase, corner_r_norm
    slider_geom: vec4<f32>,    // cx, cy, half_w, track_half_h (normalized 0..1)
    slider_state: vec4<f32>,   // value_spring (0..1), vel_stretch, knob_r_norm, hover_spring
    seg_geom: vec4<f32>,       // cx, cy, half_w, half_h (normalized 0..1)
    seg_state: vec4<f32>,      // active_idx_spring (0..3), vel_stretch, seg_count, corner_r_norm
    popover_geom: vec4<f32>,   // cx, cy, half_w, half_h (normalized 0..1)
    popover_state: vec4<f32>,  // open_spring (0..1), morph_tilt, corner_r_norm, reduced_motion
    accent_rgba: vec4<f32>,    // r, g, b, glow_intensity
    btn_extra: vec4<f32>,      // ior_override, disp_boost, ring_angle, enabled
    reserved: vec4<f32>,       // pixel_scale, frame_idx, edge (0 round, 1 square, 2 chamfer) + 4 industrial, checksum_tag
};

@group(0) @binding(0) var<uniform> u: OpticsUniforms;
@group(0) @binding(1) var<storage, read_write> out_pixels: array<u32>;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

// ---------------------------------------------------------------------------
// SDF Primitives (Continuous-Curvature Squircle & Capsule)
// ---------------------------------------------------------------------------

// Exact C2 superellipse squircle (n=4 algebraic fast path + smooth r blend, zero pow()).
fn sd_squircle(p: vec2<f32>, b: vec2<f32>, r_in: f32, n_exp: f32) -> f32 {
    let style = u.reserved.z;
    let edge = select(style, style - 4.0, style >= 4.0);
    if (edge == 1.0 || edge == 2.0) {
        let q_box = abs(p) - b;
        let box = length(max(q_box, vec2<f32>(0.0))) + min(max(q_box.x, q_box.y), 0.0);
        let cut = min(min(b.x, b.y) * 0.38, 12.0 * u.viewport.y / 720.0);
        let diagonal = (abs(p.x - p.y) - (b.x + b.y - cut)) * 0.70710678;
        return select(box, max(box, diagonal), edge == 2.0);
    }
    let r = min(r_in, min(b.x, b.y) * 0.98);
    let inner = max(b - vec2<f32>(r, r), vec2<f32>(0.0, 0.0));
    let q = abs(p) - inner;
    let qp = max(q, vec2<f32>(0.0, 0.0));
    let q2 = qp * qp;
    let q4 = q2 * q2;
    let l4 = sqrt(sqrt(q4.x + q4.y));
    let l2 = length(qp);
    let blend = clamp((n_exp - 2.0) * 0.5, 0.0, 1.0);
    let outside = mix(l2, l4, blend);
    let inside = min(max(q.x, q.y), 0.0);
    return outside + inside - r;
}

fn sd_circle(p: vec2<f32>, r: f32) -> f32 {
    return length(p) - r;
}

fn sd_segment(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
    let pa = p - a;
    let ba = b - a;
    let denom = max(dot(ba, ba), 1e-6);
    let h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
    return length(pa - ba * h);
}

fn squircle_grad(p: vec2<f32>, b: vec2<f32>, r: f32, n_exp: f32) -> vec2<f32> {
    let eps = 1.25;
    let gx = sd_squircle(p + vec2<f32>(eps, 0.0), b, r, n_exp)
           - sd_squircle(p - vec2<f32>(eps, 0.0), b, r, n_exp);
    let gy = sd_squircle(p + vec2<f32>(0.0, eps), b, r, n_exp)
           - sd_squircle(p - vec2<f32>(0.0, eps), b, r, n_exp);
    let g = vec2<f32>(gx, gy);
    let l = length(g);
    if (l < 1e-5) {
        return vec2<f32>(0.0, -1.0);
    }
    return g / l;
}

// ---------------------------------------------------------------------------
// High-Frequency Procedural Architectural / Coastal / Calibration Grid Backdrop
// ---------------------------------------------------------------------------

fn hash21(p: vec2<f32>) -> f32 {
    let h = dot(p, vec2<f32>(127.1, 311.7));
    return fract(sin(h) * 43758.5453123);
}

// A backlit calibration grid gives the lens fine, high-contrast details
// to bend. Keep the axis, rulings and diagonal band in optical space.
fn calibration_plate(px: vec2<f32>, res: vec2<f32>, mode: f32) -> vec3<f32> {
    let scale = max(min(res.x, res.y) / 720.0, 0.5);
    let xy = (px - 0.5 * res) / scale;
    let ink = vec3<f32>(0.62, 0.67, 0.68);
    let graphite = vec3<f32>(0.0055, 0.0069, 0.0084);
    let minor = abs(fract(xy / 24.0 + 0.5) - 0.5) * 24.0;
    let major = abs(fract(xy / 120.0 + 0.5) - 0.5) * 120.0;
    let fine = 1.0 - smoothstep(0.1, 0.85, min(minor.x, minor.y));
    let rule = 1.0 - smoothstep(0.25, 1.25, min(major.x, major.y));
    let marks = 1.0 - smoothstep(4.0, 5.0, max(major.x, major.y));
    let signal = mix(vec3<f32>(0.96, 0.115, 0.025), vec3<f32>(0.08, 0.48, 0.72), mode);
    var plate = graphite + ink * (0.009 * fine + 0.026 * rule + 0.13 * marks * rule);

    // Refraction test: one oblique bundle plus a fine index scale.
    let x = xy.x + xy.y * 0.72;
    let band = abs(fract((x + 88.0) / 478.0) - 0.5) * 478.0;
    let strip = 1.0 - smoothstep(6.0, 7.2, band);
    let lead = 1.0 - smoothstep(1.0, 2.0, abs(band - 12.0));
    let ticks = 1.0 - smoothstep(0.25, 1.25, abs(fract(x / 12.0) - 0.5) * 12.0);
    plate += ink * (strip * 0.075 + lead * 0.12);
    plate += signal * (1.0 - smoothstep(1.0, 2.0, abs(xy.y - 10.0)));
    plate += ink * ticks * (1.0 - smoothstep(7.0, 8.0, abs(xy.y - 22.0))) * 0.28;
    return plate;
}

fn sample_backdrop(px: vec2<f32>) -> vec3<f32> {
    let res = max(u.viewport.xy, vec2<f32>(1.0, 1.0));
    let uv = px / res;
    let aspect = res.x / res.y;
    let p_norm = vec2<f32>((uv.x - 0.5) * aspect, uv.y - 0.5);
    let t = u.viewport.z;
    let mode = u.optics1.w;
    if (u.reserved.z >= 4.0) {
        return calibration_plate(px, res, mode);
    }

    // 1. Coastal Dusk + Deep Architectural Basin Horizon
    let horizon_y = 0.54 + 0.015 * sin(uv.x * 5.0 + t * 0.35);
    let sky_t = clamp(uv.y / max(horizon_y, 0.01), 0.0, 1.0);
    let zenith = mix(vec3<f32>(0.025, 0.055, 0.145), vec3<f32>(0.055, 0.030, 0.140), mode * 0.5);
    let mid_sky = mix(vec3<f32>(0.065, 0.215, 0.440), vec3<f32>(0.160, 0.095, 0.360), mode * 0.5);
    let horizon_glow = mix(vec3<f32>(0.98, 0.46, 0.22), vec3<f32>(0.24, 0.88, 0.78), mode * 0.5);

    var col = mix(zenith, mid_sky, smoothstep(0.0, 0.72, sky_t));
    col = mix(col, horizon_glow, pow(smoothstep(0.45, 1.0, sky_t), 2.4) * 0.88);

    // Sun / Coastal Beacon near horizon-left
    let sun_pos = vec2<f32>(-0.32 * aspect, horizon_y - 0.54 - 0.05);
    let d_sun = length(p_norm - sun_pos);
    col += vec3<f32>(1.35, 0.82, 0.48) * exp(-d_sun * 5.2) * 0.75;
    col += vec3<f32>(0.42, 0.76, 1.20) * exp(-length(p_norm - vec2<f32>(0.44 * aspect, -0.22)) * 3.8) * 0.55;

    // Below horizon: reflective coastal water + perspective architectural deck
    if (uv.y >= horizon_y) {
        let depth = max(uv.y - horizon_y, 0.002);
        let sea_base = mix(vec3<f32>(0.03, 0.10, 0.17), vec3<f32>(0.015, 0.045, 0.095), smoothstep(0.0, 0.45, depth));
        let wave_freq = 46.0 / (depth + 0.06);
        let ripple = sin(uv.x * 28.0 + t * 1.4 + sin(depth * 32.0) * 1.8)
                   * cos(wave_freq * 0.22 - t * 1.9);
        let sun_path = exp(-abs(p_norm.x - sun_pos.x) * (5.5 + depth * 8.0));
        let shimmer = (0.5 + 0.5 * ripple) * sun_path * exp(-depth * 3.2);
        col = sea_base + horizon_glow * (0.28 * exp(-depth * 7.5) + 0.65 * shimmer);

        // Perspective architectural grid lines on basin floor (dramatizes lens refraction!)
        let persp_z = 0.24 / (depth + 0.025);
        let persp_x = (uv.x - 0.5) * persp_z * 2.2;
        let gx = abs(fract(persp_x * 1.8) - 0.5);
        let gz = abs(fract(persp_z * 0.85 - t * 0.12) - 0.5);
        let line_x = smoothstep(0.045, 0.008, gx);
        let line_z = smoothstep(0.055, 0.010, gz);
        let persp_grid = max(line_x, line_z) * smoothstep(0.0, 0.06, depth) * exp(-depth * 1.4);
        col += vec3<f32>(0.24, 0.78, 0.96) * persp_grid * 0.45;
    }

    // 2. Crisp High-Frequency Architectural Drafting Grid across entire frame
    //    (Makes Snell bending & RGB chromatic dispersion unmistakable at every glass edge!)
    let scale = max(min(res.x, res.y) / 720.0, 0.5);
    let cell_minor = 28.0 * scale;
    let cell_major = 112.0 * scale;

    let gm = abs(fract(px / cell_minor + 0.5) - 0.5) * cell_minor;
    let gM = abs(fract(px / cell_major + 0.5) - 0.5) * cell_major;
    let minor_line = smoothstep(1.25 * scale, 0.35 * scale, min(gm.x, gm.y));
    let major_line = smoothstep(1.90 * scale, 0.55 * scale, min(gM.x, gM.y));

    col += vec3<f32>(0.42, 0.72, 0.96) * minor_line * 0.14;
    col += vec3<f32>(0.78, 0.90, 1.00) * major_line * 0.28;

    // Crisp calibration crosshairs at major intersections
    let cross_x = smoothstep(1.6 * scale, 0.4 * scale, gM.x) * smoothstep(7.5 * scale, 2.0 * scale, gM.y);
    let cross_y = smoothstep(1.6 * scale, 0.4 * scale, gM.y) * smoothstep(7.5 * scale, 2.0 * scale, gM.x);
    col += vec3<f32>(1.00, 0.88, 0.55) * max(cross_x, cross_y) * 0.42;

    // 3. Vibrant Prismatic Architectural Ribbon & Diagonal Optical Calibration Stripes
    //    Positioned to cross behind the popover card, action button, slider & segmented pill!
    let diag1 = (p_norm.x * 0.86 + p_norm.y * 0.51);
    let stripe_wave = sin(diag1 * 48.0 - t * 0.65);
    let stripe_band = exp(-pow((p_norm.y + 0.04 - 0.14 * sin(p_norm.x * 3.2 + t * 0.4)), 2.0) * 18.0);

    // Vivid 5-band chromatic reference spectrum bars behind upper & mid glass controls
    let bar_y = uv.y - 0.36;
    let bar_mask = exp(-bar_y * bar_y * 42.0) * smoothstep(0.06, 0.16, uv.x) * smoothstep(0.94, 0.84, uv.x);
    let bar_phase = fract(uv.x * 10.0 + 0.04 * sin(t * 0.5));
    let bar_sharp = smoothstep(0.04, 0.09, bar_phase) * smoothstep(0.96, 0.91, bar_phase);
    let band_idx = floor(fract(uv.x * 2.0) * 5.0);
    var spec_col = vec3<f32>(1.00, 0.30, 0.32); // Coral red
    if (band_idx > 0.5 && band_idx < 1.5) {
        spec_col = vec3<f32>(1.00, 0.72, 0.18); // Warm amber
    } else if (band_idx >= 1.5 && band_idx < 2.5) {
        spec_col = vec3<f32>(0.14, 0.92, 0.62); // Emerald mint
    } else if (band_idx >= 2.5 && band_idx < 3.5) {
        spec_col = vec3<f32>(0.16, 0.78, 1.00); // Electric cyan
    } else if (band_idx >= 3.5) {
        spec_col = vec3<f32>(0.68, 0.42, 1.00); // Violet prism
    }
    col = mix(col, spec_col * 1.15, bar_mask * bar_sharp * 0.52);

    // High-contrast diagonal optical ruler behind lower controls (slider & segmented pill)
    let ruler_y = uv.y - 0.73;
    let ruler_env = exp(-ruler_y * ruler_y * 64.0);
    let ruler_stripes = smoothstep(0.22, 0.68, sin((uv.x * 42.0 + uv.y * 14.0) * PI));
    let ruler_col = mix(vec3<f32>(0.10, 0.84, 0.95), vec3<f32>(1.00, 0.48, 0.24), smoothstep(0.22, 0.78, uv.x));
    col += ruler_col * ruler_env * ruler_stripes * 0.36;

    // 4. Concentric Polar Telemetry Rings & Glowing Bokeh Orbs
    let ring_c = vec2<f32>(0.14 * aspect, -0.06);
    let r_dist = length(p_norm - ring_c);
    let ring_pat = smoothstep(0.0055, 0.0012, abs(fract(r_dist * 9.5) - 0.5) / 9.5);
    col += vec3<f32>(0.55, 0.88, 1.00) * ring_pat * exp(-r_dist * 2.4) * 0.38;
    col += vec3<f32>(0.95, 0.62, 0.32) * stripe_band * (0.5 + 0.5 * stripe_wave) * 0.20;

    // Luminous chromatic bokeh orbs strategically placed behind control edges
    let orb0 = exp(-length(p_norm - vec2<f32>(-0.46, -0.14)) * 7.5);
    let orb1 = exp(-length(p_norm - vec2<f32>(0.10, -0.18)) * 6.5);
    let orb2 = exp(-length(p_norm - vec2<f32>(0.48, 0.08)) * 6.8);
    let orb3 = exp(-length(p_norm - vec2<f32>(-0.22, 0.24)) * 7.2);
    let orb4 = exp(-length(p_norm - vec2<f32>(0.24, 0.25)) * 7.0);
    col += vec3<f32>(1.00, 0.36, 0.48) * orb0 * 0.62;
    col += vec3<f32>(0.24, 0.96, 0.78) * orb1 * 0.55;
    col += vec3<f32>(0.52, 0.44, 1.00) * orb2 * 0.58;
    col += vec3<f32>(1.00, 0.78, 0.26) * orb3 * 0.52;
    col += vec3<f32>(0.22, 0.74, 1.00) * orb4 * 0.54;

    return col;
}

// ---------------------------------------------------------------------------
// True Physical Optical Liquid-Glass Lens Evaluator
//   - Curved-bevel 3D surface normal from squircle SDF
//   - True 3D Snell refraction with independent R/G/B Cauchy dispersion
//   - 5-tap optical frost micro-scatter (not CSS blur)
//   - Schlick Fresnel grazing reflection + double internal rim specular
//   - Pointer-driven directional GGX-like specular + caustic focus pooling
// ---------------------------------------------------------------------------

struct GlassEval {
    color: vec3<f32>,
    alpha: f32,
    sdf: f32,
    rim_factor: f32,
};

fn eval_glass_squircle(
    px: vec2<f32>,
    center: vec2<f32>,
    half_ext: vec2<f32>,
    corner_r: f32,
    n_exp: f32,
    ior_in: f32,
    disp_in: f32,
    bevel_w_in: f32,
    bevel_depth_in: f32,
    frost_in: f32,
    tint: vec4<f32>,
    accent: vec3<f32>,
    accent_amt: f32,
    base_bg: vec3<f32>
) -> vec3<f32> {
    let res = max(u.viewport.xy, vec2<f32>(1.0, 1.0));
    let scale = max(min(res.x, res.y) / 720.0, 0.5);
    let local = px - center;
    let industrial = u.reserved.z >= 4.0;
    let pad = 64.0 * scale;
    if (abs(local.x) > half_ext.x + pad || abs(local.y) > half_ext.y + pad) {
        return base_bg;
    }
    let d = sd_squircle(local, half_ext, corner_r, n_exp);
    if (d > pad) {
        return base_bg;
    }

    let light_px = vec2<f32>(u.light_vec.x * res.x, u.light_vec.y * res.y);
    let to_light_2d = light_px - px;
    let light_dir = normalize(vec3<f32>(to_light_2d.x, to_light_2d.y, u.light_vec.z * min(res.x, res.y)));

    // 1. Exterior Contact Shadow + Refracted Caustic Pool outside rim
    var out_col = base_bg;
    if (d >= 0.0) {
        let shadow_off = -light_dir.xy * (14.0 * scale);
        let d_sh = sd_squircle(local - shadow_off, half_ext * 0.99, corner_r, n_exp);
        let shadow = exp(-max(d_sh, 0.0) / (26.0 * scale)) * 0.42;
        out_col *= (1.0 - shadow);

        if (d < 44.0 * scale) {
            let grad_out = squircle_grad(local, half_ext, corner_r, n_exp);
            let away_light = clamp(dot(grad_out, -normalize(to_light_2d + vec2<f32>(1e-4, 1e-4))), 0.0, 1.0);
            let caustic_falloff = exp(-d / (18.0 * scale)) * away_light * away_light * u.light_vec.w;
            let caustic_rgb = mix(vec3<f32>(0.55, 0.88, 1.0), accent, 0.45);
            out_col += caustic_rgb * caustic_falloff * select(0.36, 0.012, industrial);
        }

        if (d > 1.8 * scale) {
            return out_col;
        }
    }

    // 2. Interior Curved-Edge Dome / Bevel Profile
    let bevel_w = clamp(bevel_w_in * scale * select(1.0, 0.44, industrial), 6.0 * scale, min(half_ext.x, half_ext.y) * 0.95);
    let depth_in = max(-d, 0.0);
    let t_bevel = clamp(depth_in / bevel_w, 0.0, 1.0);

    // Smooth quarter-elliptic curved glass shoulder: steep slope at rim, gentle convex pillow inside
    let n2 = squircle_grad(local, half_ext, corner_r, n_exp);
    let rim_curve = 1.0 - t_bevel;
    let rim_slope = rim_curve / sqrt(max(1.0 - rim_curve * rim_curve * 0.88, 0.08));
    // Gentle center lens convexity proportional to normalized offset
    let face_tilt = (local / max(half_ext, vec2<f32>(1.0, 1.0))) * 0.14;
    let n_xy = n2 * clamp(rim_slope * 0.72, 0.0, 0.94) + face_tilt * t_bevel;
    let n_z = sqrt(max(1.0 - min(dot(n_xy, n_xy), 0.96), 0.04));
    let N = normalize(vec3<f32>(n_xy.x, n_xy.y, n_z));

    // Thickness profile h(t) in [0.18..1.0]
    let h_dome = 0.22 + 0.78 * sqrt(max(1.0 - rim_curve * rim_curve, 0.0));
    let eff_depth = bevel_depth_in * scale * (0.45 + 0.85 * h_dome);

    // 3. True 3D Snell Refraction with Independent R/G/B Cauchy Chromatic Dispersion
    let V = vec3<f32>(0.0, 0.0, -1.0);
    let ior = clamp(ior_in, 1.02, 2.20);
    let disp = clamp(disp_in, 0.0, 0.18);

    let eta_r = 1.0 / max(ior - disp * 1.15, 1.01);
    let eta_g = 1.0 / ior;
    let eta_b = 1.0 / (ior + disp * 1.25);

    let refr_r = refract(V, N, eta_r);
    let refr_g = refract(V, N, eta_g);
    let refr_b = refract(V, N, eta_b);

    // Project refracted ray to backdrop plane at distance eff_depth
    let off_r = (refr_r.xy / min(refr_r.z, -0.22)) * (-eff_depth);
    let off_g = (refr_g.xy / min(refr_g.z, -0.22)) * (-eff_depth);
    let off_b = (refr_b.xy / min(refr_b.z, -0.22)) * (-eff_depth);

    // Combine Snell refraction + steep bevel chromatic prism offset directly in R/G/B rays
    let rim_band = (1.0 - t_bevel) * (1.0 - t_bevel);
    let prism_vec = n2 * (disp * 26.0 * scale * rim_band);
    let sr = sample_backdrop(px + off_r + prism_vec);
    let sg = sample_backdrop(px + off_g);
    let sb = sample_backdrop(px + off_b - prism_vec);
    var refr_col = vec3<f32>(sr.r, sg.g, sb.b);

    // Optical frost micro-scatter (anisotropic cross-tap micro-scatter when frost > 0)
    let frost_px = clamp(frost_in, 0.0, 2.0) * 3.8 * scale * (0.45 + 0.55 * t_bevel);
    if (frost_px >= 0.25) {
        let tap_a = vec2<f32>(0.866, 0.500) * frost_px;
        let tap_b = vec2<f32>(-0.500, 0.866) * frost_px;
        let sa = sample_backdrop(px + off_g + tap_a);
        let sb2 = sample_backdrop(px + off_g - tap_b);
        let scatter = (sa + sb2) * 0.5;
        let scatter_w = clamp(frost_in * 0.42 * (0.35 + 0.65 * t_bevel), 0.0, 0.48);
        refr_col = mix(refr_col, scatter, scatter_w);
    }

    // 4. Volumetric Beer-Lambert Optical Tint & Subtle Luminous Clarity
    let glass_body = mix(refr_col * (1.03 + 0.08 * accent_amt), tint.rgb, clamp(tint.a * (0.65 + 0.35 * h_dome), 0.0, 0.55));
    var col = glass_body + accent * (accent_amt * (0.08 + 0.16 * rim_band));

    if (industrial) {
        col = mix(refr_col, vec3<f32>(0.016, 0.019, 0.021), 0.34 + 0.32 * tint.a);
        col += accent * accent_amt * (0.01 + rim_band * 0.08);
    }

    // 5. Schlick Fresnel Grazing Reflection + Environment Sky Reflection
    let V_up = vec3<f32>(0.0, 0.0, 1.0);
    let ndotv = clamp(dot(N, V_up), 0.0, 1.0);
    let f0_root = (ior - 1.0) / (ior + 1.0);
    let f0 = f0_root * f0_root;
    let fresnel = f0 + (1.0 - f0) * pow(1.0 - ndotv, clamp(u.optics1.x, 1.5, 8.0));

    let refl_dir = reflect(-V_up, N);
    let env_sky = mix(vec3<f32>(0.32, 0.58, 0.92), vec3<f32>(1.00, 0.92, 0.84), clamp(0.5 - refl_dir.y * 0.7, 0.0, 1.0));
    col = mix(col, env_sky * select(1.15, 0.16, industrial), clamp(fresnel * 0.78, 0.0, 0.82));

    // 6. Directional Pointer-Light Specular + Crisp Double-Bevel Rim Glints
    let H = normalize(light_dir + V_up);
    let ndoth = clamp(dot(N, H), 0.0, 1.0);
    let spec_broad = pow(ndoth, 28.0) * 0.35;
    let spec_tight = pow(ndoth, 160.0) * 1.35;
    let spec_col = vec3<f32>(1.00, 0.98, 0.95) * (spec_broad + spec_tight) * u.optics1.z;
    col += spec_col * select(0.28 + 0.92 * rim_band, 0.009 + 0.32 * rim_band, industrial);

    // Crisp razor-thin outer Fresnel lip + secondary inner total-internal-reflection rim
    let outer_lip = exp(-pow(depth_in / (select(2.1, 1.05, industrial) * scale), 2.0));
    let inner_lip = exp(-pow((depth_in - bevel_w * 0.58) / (3.2 * scale), 2.0)) * 0.42;
    let rim_align = 0.48 + 0.52 * clamp(dot(n2, normalize(light_dir.xy + vec2<f32>(1e-4, 1e-4))), -0.2, 1.0);
    let rim_opp = 0.25 + 0.75 * clamp(dot(-n2, normalize(light_dir.xy + vec2<f32>(1e-4, 1e-4))), 0.0, 1.0);
    // Chromatic rim glint: warm-cyan top-lit edge, cool-violet internal counter-edge
    col += vec3<f32>(0.96, 0.99, 1.00) * outer_lip * rim_align * (0.58 * u.optics1.z);
    col += mix(vec3<f32>(0.52, 0.86, 1.00), accent, 0.5) * inner_lip * rim_opp * select(0.48, 0.075, industrial);

    // Smooth analytic AA coverage at d in [-1.2*scale .. +1.2*scale]
    let cov = smoothstep(1.25 * scale, -1.25 * scale, d);
    return mix(out_col, col, cov);
}

// ---------------------------------------------------------------------------
// ACES Filmic Tone Mapping + sRGB Encoding
// ---------------------------------------------------------------------------

fn aces_tonemap(x: vec3<f32>) -> vec3<f32> {
    let a = 2.51;
    let b = 0.03;
    let c = 2.43;
    let d = 0.59;
    let e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), vec3<f32>(0.0, 0.0, 0.0), vec3<f32>(1.0, 1.0, 1.0));
}

fn linear_to_srgb(c: vec3<f32>) -> vec3<f32> {
    let clamped = clamp(c, vec3<f32>(0.0, 0.0, 0.0), vec3<f32>(1.0, 1.0, 1.0));
    return pow(clamped, vec3<f32>(1.0 / 2.2, 1.0 / 2.2, 1.0 / 2.2));
}

// ---------------------------------------------------------------------------
// Scene Composition: 4 Interactive Liquid-Glass Controls over Rich Backdrop
// ---------------------------------------------------------------------------

fn eval_optics(px: vec2<f32>) -> vec4<f32> {
    let res = max(u.viewport.xy, vec2<f32>(1.0, 1.0));
    let min_dim = min(res.x, res.y);
    let scale = max(min_dim / 720.0, 0.5);
    let t = u.viewport.z;

    let ior = u.optics0.x;
    let disp = u.optics0.y;
    let bevel_w = u.optics0.z;
    let bevel_depth = u.optics0.w;
    let frost = u.optics1.y;
    let accent = select(u.accent_rgba.rgb, pow(u.accent_rgba.rgb, vec3<f32>(2.2)), u.reserved.z >= 4.0);
    let accent_i = u.accent_rgba.a;
    let industrial = u.reserved.z >= 4.0;

    var col = sample_backdrop(px);

    // -----------------------------------------------------------------------
    // 1. HERO MORPHING GLASS POPOVER CARD (top/center refractive optical panel)
    // -----------------------------------------------------------------------
    let pop_open = clamp(u.popover_state.x, 0.02, 1.25);
    let pop_tilt = u.popover_state.y;
    let pop_c = u.popover_geom.xy * res + vec2<f32>(0.0, (1.0 - pop_open) * 42.0 * scale);
    let pop_ext = u.popover_geom.zw * res * vec2<f32>(0.88 + 0.12 * pop_open, 0.72 + 0.28 * pop_open);
    let pop_r = u.popover_state.z * min_dim;
    let pop_local = px - pop_c;

    col = eval_glass_squircle(
        px, pop_c, pop_ext, pop_r, 3.6,
        ior, disp * 1.15, bevel_w * 1.28, bevel_depth * 1.18, frost * 0.65,
        u.tint_rgba, accent, accent_i * 0.55, col
    );

    // Subtle etched internal optical telemetry graphics inside Popover Card
    let d_pop = sd_squircle(pop_local, pop_ext, pop_r, 3.6);
    if (d_pop < -6.0 * scale) {
        let inner_mask = smoothstep(-6.0 * scale, -18.0 * scale, d_pop);

        // Etched optical reticle ring on left side of popover card
        let gauge_c = vec2<f32>(-pop_ext.x * 0.54, 0.0);
        let gp = pop_local - gauge_c;
        let gr = length(gp);
        let gauge_rad = pop_ext.y * 0.56;
        let ring_track = exp(-pow(abs(gr - gauge_rad) / (select(3.0, 1.2, industrial) * scale), 2.0));
        let ang = atan2(gp.y, gp.x);
        let fill_span = clamp((ior - 1.0) / 1.0, 0.08, 0.98) * TAU - PI;
        let arc_on = smoothstep(0.06, -0.04, ang - fill_span);
        let arc = select(mix(accent, vec3<f32>(1.00, 0.84, 0.42), 0.35), accent, industrial);
        col += vec3<f32>(0.90, 0.96, 1.00) * ring_track * select(0.22, 0.07, industrial) * inner_mask;
        col += arc * ring_track * arc_on * 0.85 * inner_mask;
        if (industrial) {
            let radial = abs(gr - gauge_rad - 9.0 * scale);
            let tick = abs(fract(ang * 60.0 / TAU + 0.5) - 0.5);
            let ruled = (1.0 - smoothstep(0.03, 0.14, tick)) * (1.0 - smoothstep(2.5, 3.5, radial));
            let needle = sd_segment(gp, vec2<f32>(0.0), vec2<f32>(cos(fill_span), sin(fill_span)) * gauge_rad * 0.82);
            col += vec3<f32>(0.58) * ruled * inner_mask;
            col += accent * (1.0 - smoothstep(0.35, 1.7, needle / scale)) * inner_mask;
        }

        // Inner lens specular iris dot inside gauge
        let dot_ang = u.btn_extra.z + t * 0.65;
        let dot_p = gauge_c + vec2<f32>(cos(dot_ang), sin(dot_ang)) * (gauge_rad * 0.62);
        let d_dot = length(pop_local - dot_p);
        col += vec3<f32>(1.00, 0.95, 0.85) * exp(-d_dot / (5.5 * scale)) * select(0.72, 0.0, industrial) * inner_mask;

        // Chromatic Snell spectrum readout bars on right side of popover card
        let bar_area_c = vec2<f32>(pop_ext.x * select(0.20, 0.32, industrial), -pop_ext.y * 0.14);
        let bar_ext = vec2<f32>(pop_ext.x * select(0.56, 0.48, industrial), pop_ext.y * select(0.11, 0.085, industrial));
        let bp = pop_local - bar_area_c;
        let d_bar = sd_squircle(bp, bar_ext, bar_ext.y * 0.9, 2.6);
        if (d_bar < 2.0 * scale) {
            let bcov = smoothstep(1.5 * scale, -1.5 * scale, d_bar);
            let bx = clamp((bp.x + bar_ext.x) / max(2.0 * bar_ext.x, 1.0), 0.0, 1.0);
            // Smooth visible spectrum R->Y->G->C->B->V representing Cauchy dispersion
            let spec_r = clamp(1.5 - abs(bx * 4.0 - 0.6), 0.0, 1.0) + clamp(bx * 2.5 - 1.8, 0.0, 0.65);
            let spec_g = clamp(1.4 - abs(bx * 4.0 - 1.8), 0.0, 1.0);
            let spec_b = clamp(1.5 - abs(bx * 4.0 - 3.2), 0.0, 1.0);
            let spec_rgb = select(vec3<f32>(spec_r, spec_g, spec_b), mix(vec3<f32>(0.14, 0.18, 0.19), vec3<f32>(0.83, 0.86, 0.83), bx), industrial);
            let fill_x = smoothstep(clamp(disp * 12.0 + 0.18, 0.15, 0.98), clamp(disp * 12.0 + 0.12, 0.10, 0.92), bx);
            let division = smoothstep(0.04, 0.16, abs(fract(bx * 26.0) - 0.5));
            let meter = select(bcov, bcov * division, industrial);
            col = mix(col, mix(col * 0.65, spec_rgb * 1.15, 0.25 + 0.75 * fill_x), meter * 0.65 * inner_mask);
        }

        // Secondary etched precision waveform meter below spectrum bar
        let wave_c = vec2<f32>(bar_area_c.x, pop_ext.y * 0.30);
        let wp = pop_local - wave_c;
        if (abs(wp.x) < bar_ext.x && abs(wp.y) < pop_ext.y * 0.26) {
            let wx = wp.x / max(bar_ext.x, 1.0);
            let wy = sin(wx * 9.0 + t * 2.2 + pop_tilt * 3.0) * (pop_ext.y * 0.14) * cos(wx * 1.4);
            let w_dist = abs(wp.y - wy);
            let w_glow = select(exp(-w_dist / (2.4 * scale)), 1.0 - smoothstep(0.25, 2.1, w_dist / scale), industrial);
            col += mix(vec3<f32>(0.42, 0.94, 1.00), accent, 0.4) * w_glow * 0.78 * inner_mask;
        }
    }

    // -----------------------------------------------------------------------
    // 2. REFRACTIVE GLASS ACTION BUTTON (press + hover spring squircle)
    // -----------------------------------------------------------------------
    let btn_press = clamp(u.button_state.x, 0.0, 1.2);
    let btn_hover = clamp(u.button_state.y, 0.0, 1.2);
    let btn_scale = 1.0 - 0.055 * btn_press + 0.025 * btn_hover;
    let btn_c = u.button_geom.xy * res + vec2<f32>(0.0, btn_press * 3.5 * scale);
    let btn_ext = u.button_geom.zw * res * btn_scale;
    let btn_r = u.button_state.w * min_dim * btn_scale;

    let btn_ior = select(ior + 0.08 * btn_hover, u.btn_extra.x, u.btn_extra.x > 1.01);
    let btn_disp = disp * (1.15 + u.btn_extra.y * 0.4 + 0.35 * btn_press);
    let btn_tint = vec4<f32>(
        mix(u.tint_rgba.r, accent.r, 0.24 + 0.22 * btn_hover),
        mix(u.tint_rgba.g, accent.g, 0.24 + 0.22 * btn_hover),
        mix(u.tint_rgba.b, accent.b, 0.24 + 0.22 * btn_hover),
        u.tint_rgba.a + 0.05 * btn_hover
    );
    col = eval_glass_squircle(
        px, btn_c, btn_ext, btn_r, 3.2,
        btn_ior, btn_disp, bevel_w * 0.92, bevel_depth * (1.05 - 0.22 * btn_press), frost * 0.45,
        btn_tint, accent, accent_i * (0.65 + 0.55 * btn_hover + 0.45 * btn_press), col
    );

    // Luminous optical play/prism glyph etched inside action button
    let bp_loc = px - btn_c;
    let d_btn = sd_squircle(bp_loc, btn_ext, btn_r, 3.2);
    if (d_btn < -4.0 * scale) {
        let icon_r = btn_ext.y * 0.42;
        let icon_c = vec2<f32>(-btn_ext.x * 0.44, 0.0);
        let d_ring = abs(length(bp_loc - icon_c) - icon_r);
        let pulse = 0.72 + 0.28 * sin(u.button_state.z * TAU);
        col += vec3<f32>(0.94, 0.99, 1.00) * exp(-d_ring / (select(2.0, .75, industrial) * scale)) * (0.78 * pulse);
        // Three precision pill bars suggesting action label
        let b1 = sd_segment(bp_loc, vec2<f32>(-btn_ext.x * 0.14, -btn_ext.y * 0.16), vec2<f32>(btn_ext.x * 0.58, -btn_ext.y * 0.16));
        let b2 = sd_segment(bp_loc, vec2<f32>(-btn_ext.x * 0.14,  btn_ext.y * 0.18), vec2<f32>(btn_ext.x * 0.34,  btn_ext.y * 0.18));
        col += vec3<f32>(0.95, 0.98, 1.00) * exp(-b1 / (select(2.4, .85, industrial) * scale)) * 0.72;
        col += mix(vec3<f32>(0.72, 0.92, 1.00), accent, 0.5) * exp(-b2 / (select(2.2, .7, industrial) * scale)) * 0.58;
    }

    // -----------------------------------------------------------------------
    // 3. ELASTIC TRACK-CENTERED GLASS SLIDER (recessed channel + magnifying lens thumb)
    // -----------------------------------------------------------------------
    let sl_c = u.slider_geom.xy * res;
    let sl_ext = u.slider_geom.zw * res;
    let sl_val = clamp(u.slider_state.x, 0.0, 1.0);
    let sl_stretch = clamp(u.slider_state.y, -0.45, 0.45);
    let sl_knob_r = u.slider_state.z * min_dim;
    let sl_hover = clamp(u.slider_state.w, 0.0, 1.0);

    // Recessed glass rail track
    col = eval_glass_squircle(
        px, sl_c, sl_ext, sl_ext.y * 0.98, 2.4,
        ior * 0.94, disp * 0.65, max(sl_ext.y * 0.75, 6.0 * scale), bevel_depth * 0.55, frost * 0.75,
        vec4<f32>(0.10, 0.18, 0.30, 0.24), accent, 0.35, col
    );

    // Luminous optical fill bar inside slider track + calibration ticks
    let sl_loc = px - sl_c;
    let d_track = sd_squircle(sl_loc, sl_ext, sl_ext.y * 0.98, 2.4);
    let knob_x = sl_c.x - sl_ext.x + sl_knob_r + sl_val * max(2.0 * (sl_ext.x - sl_knob_r), 1.0);
    if (d_track < -1.0 * scale) {
        let fill_cov = smoothstep(knob_x + 4.0 * scale, knob_x - 8.0 * scale, px.x);
        let fill_grad = mix(accent, vec3<f32>(0.98, 0.84, 0.44), clamp((px.x - (sl_c.x - sl_ext.x)) / max(2.0 * sl_ext.x, 1.0), 0.0, 1.0));
        col += select(fill_grad * 0.42, accent * 0.33, industrial) * fill_cov;

        // Fine vertical calibration ticks along the track (visibly magnified by the thumb!)
        let tick_u = fract((sl_loc.x + sl_ext.x) / (18.0 * scale));
        let tick_m = smoothstep(0.14, 0.03, abs(tick_u - 0.5));
        col += vec3<f32>(0.92, 0.97, 1.00) * tick_m * select(0.22, 0.06, industrial);
    }

    // Velocity-stretched elastic liquid-glass magnifying lens thumb!
    let stretch_x = 1.0 + abs(sl_stretch) * 0.65 + 0.06 * sl_hover;
    let stretch_y = 1.0 / sqrt(stretch_x);
    let knob_c = vec2<f32>(knob_x, sl_c.y);
    let knob_ext = vec2<f32>(sl_knob_r * 1.42 * stretch_x, sl_knob_r * 0.92 * stretch_y);
    col = eval_glass_squircle(
        px, knob_c, knob_ext, knob_ext.y * 0.96, 2.8,
        ior + 0.16, disp * 1.45, knob_ext.y * 0.92, bevel_depth * 1.38, frost * 0.12,
        vec4<f32>(0.96, 0.99, 1.00, 0.08), accent, accent_i * (0.48 + 0.45 * sl_hover), col
    );

    // -----------------------------------------------------------------------
    // 4. SPRING-GLIDING SEGMENTED GLASS PILL (4-segment rail + gliding refractive puck)
    // -----------------------------------------------------------------------
    let seg_c = u.seg_geom.xy * res;
    let seg_ext = u.seg_geom.zw * res;
    let seg_r = u.seg_state.w * min_dim;
    let seg_count = max(u.seg_state.z, 2.0);
    let seg_idx = clamp(u.seg_state.x, 0.0, seg_count - 1.0);
    let seg_stretch = clamp(u.seg_state.y, -0.55, 0.55);

    // Outer glass segmented trough
    col = eval_glass_squircle(
        px, seg_c, seg_ext, seg_r, 3.0,
        ior * 0.96, disp * 0.78, bevel_w * 0.72, bevel_depth * 0.72, frost * 0.85,
        vec4<f32>(0.08, 0.14, 0.24, 0.22), accent, 0.28, col
    );

    // Crisp divider ticks between segments + subtle optical segment pips
    let seg_w = (2.0 * seg_ext.x) / seg_count;
    let seg_loc = px - seg_c;
    let d_seg_rail = sd_squircle(seg_loc, seg_ext, seg_r, 3.0);
    if (d_seg_rail < -3.0 * scale) {
        for (var i: i32 = 1; i < 4; i = i + 1) {
            let div_x = -seg_ext.x + f32(i) * seg_w;
            let d_div = sd_segment(seg_loc, vec2<f32>(div_x, -seg_ext.y * 0.44), vec2<f32>(div_x, seg_ext.y * 0.44));
            col += vec3<f32>(0.85, 0.94, 1.00) * exp(-d_div / (1.4 * scale)) * 0.32;
        }
        // Optical preset indicator dots in each segment
        for (var j: i32 = 0; j < 4; j = j + 1) {
            let pip_x = -seg_ext.x + (f32(j) + 0.5) * seg_w;
            let d_pip = length(seg_loc - vec2<f32>(pip_x, 0.0));
            let is_sel = exp(-pow(seg_idx - f32(j), 2.0) * 6.0);
            let pip_col = mix(vec3<f32>(0.70, 0.84, 0.98), vec3<f32>(1.00, 0.96, 0.82), is_sel);
            if (!industrial) {
                col += pip_col * exp(-d_pip / ((3.8 + 2.4 * is_sel) * scale)) * (0.35 + 0.58 * is_sel);
            }
        }
    }

    // Gliding refractive glass lens pill inside active segment (stretches dynamically with spring velocity!)
    let pill_cx = seg_c.x - seg_ext.x + (seg_idx + 0.5) * seg_w;
    let p_sx = 1.0 + abs(seg_stretch) * 0.38;
    let p_sy = 1.0 / sqrt(p_sx);
    let pill_ext = vec2<f32>((seg_w * 0.46) * p_sx, (seg_ext.y * 0.80) * p_sy);
    let pill_c = vec2<f32>(pill_cx, seg_c.y);
    col = eval_glass_squircle(
        px, pill_c, pill_ext, min(pill_ext.y * 0.88, seg_r * 0.82), 3.0,
        ior + 0.14, disp * 1.40, bevel_w * 0.88, bevel_depth * 1.28, frost * 0.16,
        vec4<f32>(0.94, 0.98, 1.00, 0.10), accent, accent_i * 0.72, col
    );

    if (industrial && d_seg_rail < -3.0 * scale) {
        let sector = fract((seg_loc.x + seg_ext.x) / seg_w);
        let index_d = abs(sector - 0.5) * seg_w;
        let stroke = (1.0 - smoothstep(12.0, 13.5, index_d / scale)) * (1.0 - smoothstep(1.0, 2.0, abs(seg_loc.y) / scale));
        let blend_x = 1.0 - smoothstep(0.34, 0.52, abs(px.x - pill_cx) / seg_w);
        col += mix(vec3<f32>(0.21), accent, blend_x) * stroke;
    }
    // Subtle pointer-light beacon halo (shows live light source vector!)
    let ptr_px = u.light_vec.xy * res;
    let d_ptr = length(px - ptr_px);
    col += vec3<f32>(1.00, 0.92, 0.76) * exp(-d_ptr / (16.0 * scale)) * select(0.34, 0.02, industrial);
    col += vec3<f32>(1.00, 0.99, 0.96) * smoothstep(3.5 * scale, 1.0 * scale, d_ptr) * 0.65;

    // -----------------------------------------------------------------------
    // ACES Filmic Tone Mapping + sRGB Gamma
    // -----------------------------------------------------------------------
    let mapped = linear_to_srgb(aces_tonemap(col));
    return vec4<f32>(mapped, 1.0);
}

// ---------------------------------------------------------------------------
// Entry Point 1: Compute Kernel (Apple M3 Metal, Vulkan SPIR-V, DX12 HLSL)
// ---------------------------------------------------------------------------

@compute @workgroup_size(16, 16, 1)
fn bm_optics_render(@builtin(global_invocation_id) gid: vec3<u32>) {
    let w = u32(u.viewport.x);
    let h = u32(u.viewport.y);
    if (gid.x >= w || gid.y >= h) {
        return;
    }
    let rgba = eval_optics(vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5));
    let r = u32(clamp(rgba.r, 0.0, 1.0) * 255.0 + 0.5);
    let g = u32(clamp(rgba.g, 0.0, 1.0) * 255.0 + 0.5);
    let b = u32(clamp(rgba.b, 0.0, 1.0) * 255.0 + 0.5);
    let packed_rgba = (255u << 24u) | (b << 16u) | (g << 8u) | r;
    let packed_bgra = (255u << 24u) | (r << 16u) | (g << 8u) | b;
    out_pixels[gid.y * w + gid.x] = select(packed_rgba, packed_bgra, u.viewport.w > 0.5);
}

// ---------------------------------------------------------------------------
// Entry Points 2 & 3: Full-Screen Render Pass (Live WebGPU Browser Demo!)
// ---------------------------------------------------------------------------

struct VsOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
    var verts = array<vec2<f32>, 3>(
        vec2<f32>(-1.0, -1.0),
        vec2<f32>( 3.0, -1.0),
        vec2<f32>(-1.0,  3.0),
    );
    let xy = verts[vid];
    var out: VsOut;
    out.pos = vec4<f32>(xy, 0.0, 1.0);
    out.uv = vec2<f32>(xy.x * 0.5 + 0.5, 0.5 - xy.y * 0.5);
    return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    return eval_optics(in.uv * u.viewport.xy);
}
