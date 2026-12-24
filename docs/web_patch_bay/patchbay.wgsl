const BMPB_MAX_JACKS: u32 = 24u;
const BMPB_MAX_CABLES: u32 = 8u;
const BMPB_NODES_PER_CABLE: u32 = 16u;
const BMPB_SCOPE_SAMPLES: u32 = 128u;

struct PatchBayUniforms {
    width: f32,
    height: f32,
    time_s: f32,
    light_x: f32,

    light_y: f32,
    light_z: f32,
    light_warmth: f32,
    jack_count: f32,

    cable_count: f32,
    overload_level: f32,
    seismic_level: f32,
    hovered_jack: f32,

    bus_level: f32,
    dragging: f32,
    panel_edges: f32, // 0 = classic, 1 = square, 2 = chamfered, 3 = rounded
    carrier_hz: f32,
};

struct BmpbJackGpu {
    x: f32,
    y: f32,
    role: f32,
    led_level: f32,
    signal_amp: f32,
    signal_freq: f32,
    accent_id: f32,
    plugged: f32,
};

struct BmpbCableGpu {
    is_active: f32,
    style: f32,
    signal_amp: f32,
    pulse_phase: f32,
    pulse_speed: f32,
    overload: f32,
    bb_min_x: f32,
    bb_min_y: f32,
    bb_max_x: f32,
    bb_max_y: f32,
    end_a_z: f32,
    end_b_z: f32,
};

@group(0) @binding(0) var<uniform> u: PatchBayUniforms;
@group(0) @binding(1) var<storage, read> jacks: array<BmpbJackGpu>;
@group(0) @binding(2) var<storage, read> cables: array<BmpbCableGpu>;
@group(0) @binding(3) var<storage, read> nodes: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read> scope: array<f32>;
@group(0) @binding(5) var label_tex: texture_2d<f32>;
@group(0) @binding(6) var label_samp: sampler;

struct VsOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
    var verts = array<vec2<f32>, 3>(
        vec2<f32>(-1.0, -1.0),
        vec2<f32>( 3.0, -1.0),
        vec2<f32>(-1.0,  3.0)
    );
    let xy = verts[vid];
    var out: VsOut;
    out.pos = vec4<f32>(xy, 0.0, 1.0);
    out.uv = vec2<f32>(xy.x * 0.5 + 0.5, 0.5 - xy.y * 0.5);
    return out;
}

fn bmpb_clamp01(x: f32) -> f32 {
    return clamp(x, 0.0, 1.0);
}

fn bmpb_hash21(p_in: vec2<f32>) -> f32 {
    var p = fract(p_in * vec2<f32>(127.34, 311.71));
    p += vec2<f32>(dot(p, p + vec2<f32>(34.53)));
    return fract(p.x * p.y);
}

fn bmpb_noise2(p: vec2<f32>) -> f32 {
    let i = floor(p);
    var f = fract(p);
    f = f * f * (vec2<f32>(3.0) - 2.0 * f);
    let a = bmpb_hash21(i);
    let b = bmpb_hash21(i + vec2<f32>(1.0, 0.0));
    let c = bmpb_hash21(i + vec2<f32>(0.0, 1.0));
    let d = bmpb_hash21(i + vec2<f32>(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

fn bmpb_sd_round_box(p: vec2<f32>, b: vec2<f32>, r: f32) -> f32 {
    let q = abs(p) - b + vec2<f32>(r);
    return min(max(q.x, q.y), 0.0) + length(max(q, vec2<f32>(0.0))) - r;
}

fn bmpb_sd_hex(p_in: vec2<f32>, r: f32) -> f32 {
    let k = vec3<f32>(-0.866025404, 0.5, 0.577350269);
    var p = abs(p_in);
    p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
    p -= vec2<f32>(clamp(p.x, -k.z * r, k.z * r), r);
    return length(p) * sign(p.y);
}

fn bmpb_light_dir(p: vec2<f32>, light_pos: vec3<f32>) -> vec3<f32> {
    return normalize(vec3<f32>(light_pos.x - p.x, light_pos.y - p.y, max(light_pos.z, 160.0)));
}

fn bmpb_light_rgb(warmth: f32) -> vec3<f32> {
    let cool_day = vec3<f32>(0.95, 0.98, 1.05);
    let warm_tung = vec3<f32>(1.14, 0.88, 0.62);
    return mix(cool_day, warm_tung, bmpb_clamp01(warmth));
}

// Industrial surfaces share the controls' display-referred sRGB palette.
const BED = vec3f(5, 6, 7) / 255.0;
const FACE = vec3f(14, 16, 18) / 255.0;
const RAISED = vec3f(27, 30, 33) / 255.0;
const RULE = vec3f(48, 53, 57) / 255.0;
const EDGE = vec3f(104, 113, 117) / 255.0;
const INK = vec3f(243, 242, 235) / 255.0;
const SIGNAL = vec3f(255, 113, 61) / 255.0;
const OK = vec3f(155, 216, 178) / 255.0;
const FAULT = vec3f(255, 129, 118) / 255.0;
const INFO = vec3f(156, 203, 219) / 255.0;

fn jacket(style: u32) -> vec3f {
    if (style == 1u) { return FAULT; }
    if (style == 2u) { return SIGNAL; }
    if (style == 3u) { return INFO; }
    if (style == 4u) { return vec3f(246, 203, 115) / 255.0; }
    return vec3f(197, 203, 203) / 255.0;
}

fn panelDistance(p: vec2f, extent: vec2f) -> f32 {
    let delta = abs(p) - extent;
    let side = max(delta.x, delta.y);
    if (u.panel_edges == 2.0) {
        return max(side, (abs(p.x - p.y) - extent.x - extent.y + 8.0) * 0.70710678);
    }
    if (u.panel_edges == 3.0) { return bmpb_sd_round_box(p, extent, 10.0); }
    return side;
}

fn matrixPlate(p: vec2f, ov: f32) -> vec3f {
    if (p.y < 108.0) {
        if (p.y >= 107.0) { return RULE; }
        if (p.y > 25.0 && p.y < 80.0 && (i32(p.x) == 303 || i32(p.x) == 469 || i32(p.x) == 639)) {
            return RULE;
        }
        let d = panelDistance(p - vec2f(1058, 54), vec2f(198, 36));
        if (d >= 0.0) { return FACE; }
        if (d > -1.0) { return RULE; }
        // Interpolate Blood's scope samples in screen space. Correct for line
        // slope so steep and horizontal parts have the same apparent weight.
        let uv = (p - vec2f(860, 18)) / vec2f(396, 72);
        let grid = abs(fract(uv * vec2f(12, 4) + vec2f(0.5)) - vec2f(0.5));
        let hair = 1.0 - smoothstep(0.0, 1.0, min(grid.x * 33.0, grid.y * 18.0));
        let idx = clamp(uv.x, 0.0, 1.0) * f32(BMPB_SCOPE_SAMPLES - 1u);
        let i = min(u32(idx), BMPB_SCOPE_SAMPLES - 2u);
        let sampleY = mix(scope[i], scope[i + 1u], fract(idx)) * 29.0;
        let slope = (scope[i + 1u] - scope[i]) * 29.0 * f32(BMPB_SCOPE_SAMPLES - 1u) / 396.0;
        let beam = abs(p.y - 54.0 + sampleY) * inverseSqrt(1.0 + slope * slope);
        return mix(mix(BED, RULE, hair * 0.75), mix(OK, FAULT, ov), 1.0 - smoothstep(0.35, 1.35, beam));
    }
    let cx = select(select(1102.0, 640.0, p.x < 937.0), 178.0, p.x < 343.0);
    let halfWidth = select(158.0, 290.0, cx == 640.0);
    let q = p - vec2f(cx, 343);
    let d = panelDistance(q, vec2f(halfWidth, 223));
    if (d >= 0.0) { return BED; }
    if (d > -1.0) { return mix(FACE, RULE, 0.6); }
    if (p.y < 150.0) { return select(FACE + vec3f(0.024), BED, p.y > 149.0); }
    let grain = bmpb_hash21(floor(p * vec2f(0.145, 2.0))) - 0.5;
    return FACE + vec3f(0.008 * (1.0 - q.y / 223.0) + 0.012 * grain);
}

fn bmpb_accent_rgb(accent_id: u32) -> vec3<f32> {
    if (accent_id == 0u) { return vec3<f32>(1.00, 0.62, 0.16); }
    if (accent_id == 1u) { return vec3<f32>(0.18, 0.94, 0.54); }
    if (accent_id == 2u) { return vec3<f32>(0.24, 0.88, 1.00); }
    return vec3<f32>(1.00, 0.20, 0.16);
}

fn bmpb_ggx(N: vec3<f32>, V: vec3<f32>, L: vec3<f32>, rough: f32) -> f32 {
    let H = normalize(V + L);
    let ndh = max(dot(N, H), 0.0);
    let ndl = max(dot(N, L), 0.0);
    let ndv = max(dot(N, V), 1e-3);
    let a = max(rough * rough, 0.008);
    let a2 = a * a;
    let denom = ndh * ndh * (a2 - 1.0) + 1.0;
    let D = a2 / max(3.14159265 * denom * denom, 1e-5);
    let k = (rough + 1.0) * (rough + 1.0) * 0.125;
    let gv = ndv / (ndv * (1.0 - k) + k);
    let gl = ndl / (ndl * (1.0 - k) + k);
    return (D * gv * gl) / max(4.0 * ndv * ndl + 0.08, 0.08);
}

fn bmpb_fresnel(cos_theta: f32, F0: vec3<f32>) -> vec3<f32> {
    let t = pow(1.0 - bmpb_clamp01(cos_theta), 5.0);
    return F0 + (vec3<f32>(1.0) - F0) * t;
}

fn bmpb_env(R: vec3<f32>, rough: f32, warmth: f32) -> vec3<f32> {
    let lcol = bmpb_light_rgb(warmth);
    let up = bmpb_clamp01(R.z * 0.5 + 0.5);
    let base_env = mix(vec3<f32>(0.048, 0.050, 0.056), vec3<f32>(0.26, 0.23, 0.20), up);
    let rn = normalize(R);
    let sb1 = smoothstep(0.54 - rough * 0.34, 0.94, dot(rn, normalize(vec3<f32>(-0.34, -0.46, 0.82))));
    let sb2 = smoothstep(0.62 - rough * 0.34, 0.96, dot(rn, normalize(vec3<f32>(0.62, 0.24, 0.74))));
    let horizon = exp(-abs(R.y) * 5.0) * (1.0 - rough * 0.65);
    var env = base_env * (1.0 - 0.34 * horizon);
    env += lcol * (1.30 * sb1 + 0.58 * sb2) * mix(1.0, 0.36, rough);
    return env;
}

fn bmpb_pbr(
    N: vec3<f32>,
    V: vec3<f32>,
    L: vec3<f32>,
    albedo: vec3<f32>,
    metallic: f32,
    rough: f32,
    warmth: f32
) -> vec3<f32> {
    let lcol = bmpb_light_rgb(warmth);
    let ndl = max(dot(N, L), 0.0);
    let F0 = mix(vec3<f32>(0.04), albedo, metallic);
    let F = bmpb_fresnel(max(dot(N, V), 0.0), F0);
    let spec = bmpb_ggx(N, V, L, rough);
    let kd = (vec3<f32>(1.0) - F) * (1.0 - metallic);
    var diff = kd * albedo * (0.26 + 0.88 * ndl) * lcol;
    let L2 = normalize(vec3<f32>(0.42, 0.56, 0.72));
    diff += kd * albedo * vec3<f32>(0.14, 0.16, 0.20) * max(dot(N, L2), 0.0);
    let R = reflect(-V, N);
    let env = bmpb_env(R, rough, warmth) * F * mix(0.28, 1.02, metallic);
    if (u.panel_edges > 0.0) {
        let light = diff + F * spec * ndl * lcol + env;
        return vec3f(0.025) + 1.35 * light / (vec3f(1.0) + light);
    }
    return diff + F * spec * ndl * lcol * 1.45 + env;
}

fn bmpb_shade_screw(col_in: vec3<f32>, p: vec2<f32>, c: vec2<f32>, L: vec3<f32>, V: vec3<f32>, warmth: f32) -> vec3<f32> {
    let q = p - c;
    let r = length(q);
    if (r > 7.5) { return col_in; }
    var col = col_in;
    col *= (1.0 - (1.0 - smoothstep(3.5, 6.5, r)) * 0.45);
    let m = smoothstep(4.6, 3.8, r);
    if (m > 0.001) {
        let rn = q / max(r, 1e-4);
        let N = normalize(vec3<f32>(rn.x * (r / 4.5) * 0.55, rn.y * (r / 4.5) * 0.55, 0.85));
        var scol = bmpb_pbr(N, V, L, vec3<f32>(0.54, 0.45, 0.28), 0.88, 0.28, warmth);
        let slot = smoothstep(0.95, 0.35, abs(q.x * 0.7 + q.y * 0.7)) * smoothstep(3.4, 2.4, r);
        scol *= (1.0 - slot * 0.78);
        col = mix(col, scol, m);
    }
    return col;
}

fn bmpb_shade_bay_panel(
    col_in: vec3<f32>,
    p: vec2<f32>,
    rx: f32,
    ry: f32,
    rw: f32,
    rh: f32,
    ov: f32,
    L: vec3<f32>,
    V: vec3<f32>,
    warmth: f32
) -> vec3<f32> {
    let center = vec2<f32>(rx + rw * 0.5, ry + rh * 0.5);
    let half_sz = vec2<f32>(rw * 0.5, rh * 0.5);
    let q = p - center;
    let d = bmpb_sd_round_box(q, half_sz, 5.0);
    if (d > 10.0) { return col_in; }

    var col = col_in;
    // Recessed cast bezel shadow
    let sh = (1.0 - smoothstep(-1.0, 8.0, d)) * 0.48;
    col *= (1.0 - sh);

    let m = smoothstep(0.75, -0.75, d);
    if (m > 0.001) {
        let brush = (bmpb_noise2(vec2<f32>(p.x * 0.045, p.y * 1.15)) - 0.5) * 0.022;
        let grain = (bmpb_noise2(p * 0.55) - 0.5) * 0.014;
        let N_p = normalize(vec3<f32>(grain * 1.2, brush * 2.1, 1.0));
        let base_alb = mix(vec3<f32>(0.042, 0.039, 0.036), vec3<f32>(0.072, 0.032, 0.028), ov * 0.65)
                     + vec3<f32>(brush * 0.45 + grain * 0.25);
        var pcol = bmpb_pbr(N_p, V, L, base_alb, 0.64, 0.44, warmth);

        // Subtle header divider bar at top of bay (ry + 30)
        let hdr_d = abs(p.y - (ry + 30.0));
        let hdr_line = exp(-hdr_d * 1.8) * smoothstep(rx + 10.0, rx + 22.0, p.x) * smoothstep(rx + rw - 10.0, rx + rw - 22.0, p.x);
        pcol += mix(vec3<f32>(0.42, 0.34, 0.22), vec3<f32>(0.75, 0.24, 0.18), ov) * hdr_line * 0.42;

        // Slight darker tint in the top bay title band
        let in_hdr = smoothstep(ry + 31.0, ry + 28.0, p.y);
        pcol *= mix(1.0, 0.78, in_hdr);

        // Machined brass/bronze chamfer rim around bay module
        let rim = exp(-abs(d + 1.0) * 1.35);
        let rim_tint = mix(vec3<f32>(0.58, 0.48, 0.32), vec3<f32>(0.92, 0.30, 0.22), ov * 0.85);
        pcol += rim_tint * rim * 0.48;

        col = mix(col, pcol, m);
    }

    // 4 machined corner screws
    col = bmpb_shade_screw(col, p, vec2<f32>(rx + 12.0, ry + 12.0), L, V, warmth);
    col = bmpb_shade_screw(col, p, vec2<f32>(rx + rw - 12.0, ry + 12.0), L, V, warmth);
    col = bmpb_shade_screw(col, p, vec2<f32>(rx + 12.0, ry + rh - 12.0), L, V, warmth);
    col = bmpb_shade_screw(col, p, vec2<f32>(rx + rw - 12.0, ry + rh - 12.0), L, V, warmth);
    return col;
}

fn bmpb_shade_crt_scope(col_in: vec3<f32>, p: vec2<f32>, L: vec3<f32>, V: vec3<f32>, warmth: f32) -> vec3<f32> {
    let sx: f32 = 846.0;
    let sy: f32 = 20.0;
    let sw: f32 = 412.0;
    let sh: f32 = 80.0;
    let center = vec2<f32>(sx + sw * 0.5, sy + sh * 0.5);
    let q = p - center;
    let d_box = bmpb_sd_round_box(q, vec2<f32>(sw * 0.5, sh * 0.5), 6.0);
    if (d_box > 10.0) { return col_in; }

    var col = col_in;
    // Chamfered outer bezel
    let bezel_m = smoothstep(2.5, 0.5, d_box);
    if (bezel_m > 0.001) {
        let rim_c = mix(vec3<f32>(0.36, 0.31, 0.24), vec3<f32>(0.68, 0.24, 0.18), u.overload_level * 0.75);
        col = mix(col, rim_c * 0.55, bezel_m);
    }

    let inner_d = bmpb_sd_round_box(q, vec2<f32>(sw * 0.5 - 3.0, sh * 0.5 - 3.0), 4.0);
    let scr_m = smoothstep(0.75, -0.75, inner_d);
    if (scr_m <= 0.001) { return col; }

    let uv = vec2<f32>((p.x - (sx + 3.0)) / (sw - 6.0), (p.y - (sy + 3.0)) / (sh - 6.0));
    let ov = bmpb_clamp01(u.overload_level);

    // Dark phosphor glass cavity
    let edge_vig = 1.0 - 0.55 * dot((uv - vec2<f32>(0.5)) * vec2<f32>(1.1, 1.4), (uv - vec2<f32>(0.5)) * vec2<f32>(1.1, 1.4));
    var crt = mix(vec3<f32>(0.012, 0.048, 0.036), vec3<f32>(0.068, 0.014, 0.012), ov) * max(edge_vig, 0.22);

    // Graticule gridlines (10 cols x 4 rows)
    let gx = abs(fract(uv.x * 10.0 + 0.5) - 0.5);
    let gy = abs(fract(uv.y * 4.0 + 0.5) - 0.5);
    let grid = max(smoothstep(0.032, 0.0, gx), smoothstep(0.055, 0.0, gy));
    let axis = max(exp(-abs(uv.y - 0.5) * 44.0), exp(-abs(uv.x - 0.5) * 85.0)) * 0.55;
    let grid_col = mix(vec3<f32>(0.06, 0.32, 0.22), vec3<f32>(0.36, 0.09, 0.07), ov);
    crt += grid_col * (grid * 0.35 + axis * 0.45);

    // Sample live Blood WASM oscilloscope ring buffer (128 samples, smooth local curve distance)
    let fidx = clamp(uv.x, 0.0, 1.0) * f32(BMPB_SCOPE_SAMPLES - 1u);
    let i0 = u32(floor(fidx));
    let i1 = min(i0 + 1u, BMPB_SCOPE_SAMPLES - 1u);
    let frac_i = fidx - f32(i0);
    let s0 = scope[i0];
    let s1 = scope[i1];
    let s_val = mix(s0, s1, frac_i);

    // Slope-corrected distance to waveform beam for uniform thickness on steep transients!
    let im = select(0u, i0 - 1u, i0 > 0u);
    let ip = min(i0 + 2u, BMPB_SCOPE_SAMPLES - 1u);
    let ds = (scope[ip] - scope[im]) * 0.5 * f32(BMPB_SCOPE_SAMPLES) * 0.27 / (sw - 6.0);
    let wave_y = 0.58 - s_val * 0.27;
    let dy_px = abs(uv.y - wave_y) * (sh - 6.0);
    let slope_norm = sqrt(1.0 + ds * ds * (sh - 6.0) * (sh - 6.0));
    let d_beam = dy_px / clamp(slope_norm, 1.0, 3.8);

    let phos_col = mix(vec3<f32>(0.18, 1.00, 0.64), vec3<f32>(1.00, 0.24, 0.16), ov);
    let core_col = mix(vec3<f32>(0.85, 1.00, 0.94), vec3<f32>(1.00, 0.88, 0.72), ov);
    let beam_core = exp(-d_beam * d_beam * 0.85);
    let beam_glow = exp(-d_beam * 0.30) * 0.58 + exp(-d_beam * 0.11) * 0.18;
    let trace_pwr = 0.72 + 0.52 * u.bus_level + 0.32 * ov;

    crt += phos_col * beam_glow * trace_pwr + core_col * beam_core * 1.40 * trace_pwr;

    // Subtle secondary harmonic persistence ghost during overload
    if (ov > 0.1) {
        let g_val = scope[(i0 + 7u) % BMPB_SCOPE_SAMPLES];
        let g_dy = abs(uv.y - (0.58 - g_val * 0.25)) * (sh - 6.0);
        crt += vec3<f32>(1.0, 0.16, 0.10) * exp(-g_dy * 0.35) * 0.36 * ov;
    }

    // Horizontal CRT scanlines + curved borosilicate glass glint
    let scan = 0.86 + 0.14 * sin(p.y * 3.14159265);
    crt *= scan;
    let glint = smoothstep(0.62, 0.95, 1.0 - uv.y * 1.5 - uv.x * 0.35) * 0.075;
    crt += bmpb_light_rgb(warmth) * glint;

    return mix(col, crt, scr_m);
}

fn bmpb_shade_vfd_window(col_in: vec3<f32>, p: vec2<f32>, warmth: f32) -> vec3<f32> {
    let vx: f32 = 492.0;
    let vy: f32 = 20.0;
    let vw: f32 = 338.0;
    let vh: f32 = 80.0;
    let center = vec2<f32>(vx + vw * 0.5, vy + vh * 0.5);
    let q = p - center;
    let d = bmpb_sd_round_box(q, vec2<f32>(vw * 0.5, vh * 0.5), 5.0);
    if (d > 8.0) { return col_in; }

    var col = col_in;
    let m = smoothstep(0.75, -0.75, d);
    if (m <= 0.001) { return col; }

    let uv = vec2<f32>((p.x - vx) / vw, (p.y - vy) / vh);
    let ov = bmpb_clamp01(u.overload_level);

    var glass = mix(vec3<f32>(0.016, 0.036, 0.032), vec3<f32>(0.060, 0.015, 0.013), ov);
    // Upper VFD tube pill glow (`EXCHANGE-093 // LIVE`)
    let top_d = length((uv - vec2<f32>(0.5, 0.25)) * vec2<f32>(1.6, 3.6));
    let vfd_glow = exp(-top_d * top_d * 1.35);
    let glow_rgb = mix(vec3<f32>(0.10, 0.72, 0.54), vec3<f32>(0.92, 0.20, 0.14), ov);
    glass += glow_rgb * vfd_glow * 0.24;

    // Divider hairline between banner and telemetry cells
    let div = exp(-abs(uv.y - 0.50) * 65.0);
    glass += mix(vec3<f32>(0.12, 0.34, 0.28), vec3<f32>(0.42, 0.14, 0.12), ov) * div * 0.45;

    let scan = 0.90 + 0.10 * sin(p.y * 3.14159265);
    glass *= scan;
    let rim = exp(-abs(d + 1.0) * 1.4);
    glass += mix(vec3<f32>(0.36, 0.32, 0.24), vec3<f32>(0.68, 0.22, 0.18), ov) * rim * 0.45;
    glass += bmpb_light_rgb(warmth) * smoothstep(0.70, 0.98, 1.0 - uv.y * 1.8) * 0.04;

    return mix(col, glass, m);
}

// ============================================================================
// 1. PHYSICAL 1/4" BRASS TRS PANEL JACK (Hex Nut + Recessed Bore + LED Halo)
// ============================================================================
fn bmpb_shade_jack(
    bg: vec3<f32>,
    p: vec2<f32>,
    j: BmpbJackGpu,
    hovered: bool,
    overload_level: f32,
    light_pos: vec3<f32>,
    warmth: f32
) -> vec3<f32> {
    let center = vec2<f32>(j.x, j.y);
    let q = p - center;
    let r = length(q);
    if (r > 48.0 && (abs(q.x) > 46.0 || abs(q.y + 34.0) > 16.0)) { return bg; }

    let L = bmpb_light_dir(p, light_pos);
    let V = vec3<f32>(0.0, 0.0, 1.0);
    var col = bg;
    if (u.panel_edges > 0.0) {
        let accents = array<vec3f, 4>(SIGNAL, OK, INFO, FAULT);
        let live = mix(accents[min(u32(j.accent_id + 0.5), 3u)], FAULT, saturate(overload_level));
        let d = bmpb_sd_hex(q, 15.0);
        let shadow = bmpb_sd_hex(q + L.xy * 4.0, 16.0);
        col *= 0.54 + 0.46 * smoothstep(0.0, 4.0, shadow);
        let rn = q / max(r, 0.001);
        if (d < 1.0) {
            let grad = vec2f(bmpb_sd_hex(q + vec2f(1, 0), 15.0), bmpb_sd_hex(q + vec2f(0, 1), 15.0)) - vec2f(d);
            let N = normalize(vec3f(grad * smoothstep(-3.0, -0.8, d), 0.88));
            let steel = bmpb_pbr(N, V, L, EDGE, 0.85, 0.32, warmth) + RULE * (0.60 + 0.15 * bmpb_hash21(p));
            col = mix(col, steel, 1.0 - smoothstep(-0.6, 0.6, d));
            let ring = EDGE * (0.78 - 0.46 * dot(rn, L.xy) + 0.15 * cos(r * 5.0));
            col = mix(col, ring, 1.0 - smoothstep(10.6, 11.9, r));
            col = mix(col, BED + vec3f(0.016 * max(0.0, -rn.y)), 1.0 - smoothstep(7.6, 8.8, r));
        }
        let led = max(abs(q.x - 22.0), abs(q.y + 16.0)) - 2.55;
        col = mix(col, mix(RULE, live, j.plugged * saturate(0.56 + 0.44 * j.led_level)), 1.0 - smoothstep(-0.5, 0.5, led));
        if (hovered) { col = mix(col, SIGNAL, 1.0 - smoothstep(0.58, 1.5, abs(r - 20.0))); }
        return col;
    }

    // 1) Riveted anodized label plate above jack (cy - 34)
    let lq = q - vec2<f32>(0.0, -34.0);
    let d_lbl = bmpb_sd_round_box(lq, vec2<f32>(38.0, 9.5), 2.5);
    let lbl_m = smoothstep(0.75, -0.65, d_lbl);
    if (lbl_m > 0.001) {
        let is_out = (j.role < 0.5 || j.role > 2.5);
        let plate_alb = select(vec3<f32>(0.044, 0.046, 0.052), vec3<f32>(0.15, 0.11, 0.065), is_out);
        let N_pl = normalize(vec3<f32>(0.0, (bmpb_noise2(p * 0.6) - 0.5) * 0.06, 1.0));
        var pcol = bmpb_pbr(N_pl, V, L, plate_alb, select(0.45, 0.65, is_out), 0.42, warmth);
        let rim = exp(-abs(d_lbl + 1.1) * 1.4);
        pcol += select(vec3<f32>(0.24, 0.27, 0.32), vec3<f32>(0.62, 0.46, 0.20), is_out) * rim * 0.55;
        let rv_l = smoothstep(2.0, 1.0, length(lq - vec2<f32>(-33.5, 0.0)));
        let rv_r = smoothstep(2.0, 1.0, length(lq - vec2<f32>( 33.5, 0.0)));
        let rv = max(rv_l, rv_r);
        if (rv > 0.001) {
            pcol = mix(pcol, vec3<f32>(0.56, 0.45, 0.24), rv * 0.85);
        }
        col = mix(col, pcol, lbl_m);
    }

    if (r > 36.0) { return col; }

    // 2) Chamfered dark recessed shadow ring around socket washer
    let d_ring = r - 21.5;
    let sh_ring = (1.0 - smoothstep(-1.5, 5.5, d_ring)) * 0.55;
    col *= (1.0 - sh_ring);

    if (hovered) {
        let hov_ring = exp(-abs(r - 22.8) * 0.55);
        col += vec3<f32>(1.00, 0.78, 0.34) * hov_ring * 0.65;
    }

    // 3) Knurled flat dark-steel mounting washer beneath hex nut
    let wash_m = smoothstep(20.6, 19.6, r);
    if (wash_m > 0.001) {
        let rn = q / max(r, 1e-4);
        let bevel = smoothstep(17.0, 20.2, r);
        let N_w = normalize(vec3<f32>(rn.x * bevel * 0.58, rn.y * bevel * 0.58, 0.82));
        let wcol = bmpb_pbr(N_w, V, L, vec3<f32>(0.22, 0.23, 0.25), 0.86, 0.30, warmth);
        col = mix(col, wcol, wash_m);
    }

    // 4) Machined 6-sided brass hex mounting nut with chamfered crown
    let d_hex = bmpb_sd_hex(q, 16.5);
    let hsh_off = (-L.xy / max(L.z, 0.45)) * 2.6;
    let d_hsh = bmpb_sd_hex(q - hsh_off, 16.5);
    col *= (1.0 - (1.0 - smoothstep(-1.0, 3.2, d_hsh)) * 0.44);

    let hex_m = smoothstep(0.75, -0.65, d_hex);
    if (hex_m > 0.001) {
        let rn = q / max(r, 1e-4);
        let edge_t = smoothstep(-4.2, 0.0, d_hex);
        let crown = smoothstep(12.0, 16.5, r);
        let brush = (bmpb_noise2(vec2<f32>(atan2(q.y, q.x) * 8.0, r * 1.6)) - 0.5) * 0.045;
        let N_hex = normalize(vec3<f32>(
            rn.x * (0.14 + 0.52 * edge_t + 0.20 * crown),
            rn.y * (0.14 + 0.52 * edge_t + 0.20 * crown),
            0.86
        ));
        let brass_alb = mix(vec3<f32>(0.76, 0.58, 0.26), vec3<f32>(0.54, 0.40, 0.17), edge_t * 0.55) + vec3<f32>(brush);
        var hcol = bmpb_pbr(N_hex, V, L, brass_alb, 0.92, 0.22, warmth);
        let catch_r = exp(-abs(r - 13.6) * 1.1);
        hcol += bmpb_light_rgb(warmth) * catch_r * 0.28;
        col = mix(col, hcol, hex_m);
    }

    // 5) Threaded brass sleeve collar
    let collar_m = smoothstep(12.2, 11.4, r);
    if (collar_m > 0.001) {
        let rn = q / max(r, 1e-4);
        let ridge = sin(r * 4.2) * 0.18;
        let N_col = normalize(vec3<f32>(rn.x * (0.35 + ridge), rn.y * (0.35 + ridge), 0.90));
        let ccol = bmpb_pbr(N_col, V, L, vec3<f32>(0.68, 0.54, 0.28), 0.94, 0.18, warmth);
        col = mix(col, ccol, collar_m);
    }

    // 6) Deep circular 1/4" TRS bore interior
    let bore_m = smoothstep(9.0, 8.2, r);
    if (bore_m > 0.001) {
        let rn = q / max(r, 1e-4);
        let inner_rim = smoothstep(5.5, 8.6, r);
        let rim_lit = max(dot(vec3<f32>(-rn.x, -rn.y, 0.35), L), 0.0);
        var bore_col = vec3<f32>(0.014, 0.015, 0.018) + vec3<f32>(0.16, 0.12, 0.06) * inner_rim * rim_lit;
        let leaf = smoothstep(2.4, 1.0, abs(q.x - 4.6)) * smoothstep(5.0, 2.0, abs(q.y));
        bore_col += vec3<f32>(0.14, 0.11, 0.06) * leaf * (1.0 - j.plugged);
        col = mix(col, bore_col, bore_m);
    }

    // 7) Live signal-activity jewel LED halo at (+23.5, -17.5)
    let led_q = q - vec2<f32>(23.5, -17.5);
    let d_led = length(led_q);
    let acc_id = select(u32(clamp(j.accent_id + 0.5, 0.0, 3.0)), 3u, overload_level > 0.45 && j.signal_amp > 0.08);
    let led_rgb = bmpb_accent_rgb(acc_id);
    let led_pwr = bmpb_clamp01(0.08 + j.led_level * 0.92 + overload_level * 0.35 * j.signal_amp);

    let bezel_m = smoothstep(5.6, 4.8, d_led);
    if (bezel_m > 0.001) {
        let ln = led_q / max(d_led, 1e-4);
        let N_b = normalize(vec3<f32>(ln.x * 0.6, ln.y * 0.6, 0.8));
        let bcol = bmpb_pbr(N_b, V, L, vec3<f32>(0.45, 0.47, 0.50), 0.92, 0.20, warmth);
        col = mix(col, bcol, bezel_m);
    }
    let glass_m = smoothstep(3.8, 3.0, d_led);
    if (glass_m > 0.001) {
        let ln = led_q / 3.5;
        let nz = sqrt(max(0.08, 1.0 - dot(ln, ln)));
        let N_g = normalize(vec3<f32>(ln.x, ln.y, nz));
        let spec_g = bmpb_ggx(N_g, V, L, 0.06);
        let core = exp(-d_led * d_led * 0.18);
        var gcol = mix(led_rgb * 0.12, led_rgb * (1.25 + 1.15 * core), led_pwr);
        gcol += vec3<f32>(1.0, 0.96, 0.90) * (spec_g * 0.75 + core * led_pwr * 0.55);
        col = mix(col, gcol, glass_m);
    }
    let halo = exp(-max(d_led - 2.5, 0.0) * 0.14) * led_pwr * (0.16 + 0.24 * j.signal_amp);
    col += led_rgb * halo;

    return col;
}

// ============================================================================
// 2. KNURLED BRASS 1/4" TRS PLUG BARREL (Seated in Socket or Dragged)
// ============================================================================
fn bmpb_shade_plug(
    bg: vec3<f32>,
    p: vec2<f32>,
    anchor: vec2<f32>,
    tang_dir: vec2<f32>,
    style_id: u32,
    lift_z: f32,
    pulse_glow: f32,
    overload_level: f32,
    light_pos: vec3<f32>,
    warmth: f32
) -> vec3<f32> {
    let q = p - anchor;
    if (length(q) > 44.0) { return bg; }

    let L = bmpb_light_dir(p, light_pos);
    let V = vec3<f32>(0.0, 0.0, 1.0);
    var col = bg;

    let z_h = 12.0 + lift_z * 26.0;
    let sh_off = (-L.xy / max(L.z, 0.42)) * z_h * 0.55;
    let d_sh = length(q - sh_off) - 12.5;
    let sh_soft = 5.5 + lift_z * 9.0;
    let sh_m = (1.0 - smoothstep(-2.0, sh_soft, d_sh)) * mix(0.62, 0.36, bmpb_clamp01(lift_z));
    col *= (1.0 - sh_m);

    let pc = q - vec2<f32>(0.0, -lift_z * 4.5);
    let r = length(pc);

    let dir = normalize(tang_dir + vec2<f32>(0.0, 0.001));
    let perp = vec2<f32>(-dir.y, dir.x);
    let proj = dot(pc, dir);
    let side = dot(pc, perp);
    if (proj > 5.0 && proj < 26.0) {
        let t_boot = bmpb_clamp01((proj - 5.0) / 21.0);
        let boot_r = mix(8.6, 5.4, t_boot);
        let d_boot = abs(side) - boot_r;
        let boot_m = smoothstep(0.8, -0.6, d_boot) * smoothstep(26.0, 23.0, proj);
        if (boot_m > 0.001) {
            let bu = clamp(side / max(boot_r, 1.0), -1.0, 1.0);
            let nz = sqrt(max(0.08, 1.0 - bu * bu));
            let rib = sin(proj * 1.9) * 0.16;
            let N_b = normalize(vec3<f32>(perp.x * bu + dir.x * rib, perp.y * bu + dir.y * rib, nz));
            var boot_alb = vec3<f32>(0.055, 0.058, 0.064);
            if (style_id == 1u) { boot_alb = vec3<f32>(0.16, 0.04, 0.04); }
            else if (style_id == 2u) { boot_alb = vec3<f32>(0.14, 0.10, 0.06); }
            let bcol = bmpb_pbr(N_b, V, L, boot_alb, 0.18, 0.46, warmth);
            col = mix(col, bcol, boot_m);
        }
    }

    let body_m = smoothstep(12.6, 11.7, r);
    if (body_m > 0.001) {
        let rn = pc / max(r, 1e-4);
        let ang = atan2(pc.y, pc.x);
        let knurl_band = smoothstep(6.8, 7.6, r) * smoothstep(11.8, 10.8, r);
        let k_pat = sin(ang * 28.0 + r * 2.1) * sin(ang * 28.0 - r * 2.1);
        let knurl = k_pat * knurl_band;

        let bevel = smoothstep(9.2, 12.2, r);
        let N_br = normalize(vec3<f32>(
            rn.x * (0.28 + 0.54 * bevel) + knurl * 0.22,
            rn.y * (0.28 + 0.54 * bevel) - knurl * 0.22,
            0.84
        ));
        let brass = mix(vec3<f32>(0.86, 0.68, 0.32), vec3<f32>(0.62, 0.45, 0.19), knurl_band * (0.28 - 0.22 * k_pat));
        var bcol = bmpb_pbr(N_br, V, L, brass, 0.95, 0.18 + 0.12 * knurl_band, warmth);
        if (u.panel_edges > 0.0) {
            let sleeve = mix(RULE, EDGE, 0.72 - 0.26 * knurl);
            bcol = bmpb_pbr(N_br, V, L, sleeve, 0.90, 0.26, warmth) + RULE * 0.34;
        }

        let ring_m = smoothstep(7.3, 6.8, r) * smoothstep(4.8, 5.4, r);
        if (ring_m > 0.001) {
            var ring_rgb = vec3<f32>(0.95, 0.56, 0.10);
            if (style_id == 0u) { ring_rgb = vec3<f32>(0.14, 0.15, 0.17); }
            else if (style_id == 1u) { ring_rgb = vec3<f32>(0.62, 0.12, 0.12); }
            else if (style_id == 2u) { ring_rgb = vec3<f32>(0.84, 0.50, 0.22); }
            else if (style_id == 3u) { ring_rgb = vec3<f32>(0.14, 0.72, 0.88); }
            var rcol = bmpb_pbr(N_br, V, L, ring_rgb, 0.35, 0.32, warmth);
            let p_rgb = select(vec3<f32>(1.0, 0.72, 0.26), vec3<f32>(1.0, 0.24, 0.18), overload_level > 0.4);
            rcol += p_rgb * pulse_glow * 0.45;
            if (u.panel_edges > 0.0) {
                rcol = mix(jacket(style_id), FAULT, saturate(overload_level)) * (0.82 + 0.18 * saturate(pulse_glow));
            }
            bcol = mix(bcol, rcol, ring_m);
        }

        let cap_m = smoothstep(5.2, 4.4, r);
        if (cap_m > 0.001) {
            let N_cap = normalize(vec3<f32>(-rn.x * 0.28 * (r / 5.0), -rn.y * 0.28 * (r / 5.0), 0.96));
            let cap_c = bmpb_pbr(N_cap, V, L, select(vec3f(0.92, 0.76, 0.40), RAISED, u.panel_edges > 0.0), 0.96, 0.14, warmth);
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
    dist: f32,
    signed_u: f32,
    arc_s: f32,
    z_h: f32,
    tang: vec2<f32>,
};

fn bmpb_catmull_rom(p0: vec4<f32>, p1: vec4<f32>, p2: vec4<f32>, p3: vec4<f32>, t: f32) -> vec4<f32> {
    let t2 = t * t;
    let t3 = t2 * t;
    return 0.5 * ((2.0 * p1)
        + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3);
}

fn bmpb_eval_cable_sdf(p: vec2<f32>, base_idx: u32, radius: f32) -> BmpbCableHit {
    var best: BmpbCableHit;
    best.dist = 1e6;
    best.signed_u = 0.0;
    best.arc_s = 0.0;
    best.z_h = 0.0;
    best.tang = vec2<f32>(1.0, 0.0);

    for (var s: u32 = 0u; s < BMPB_NODES_PER_CABLE - 1u; s = s + 1u) {
        let i0 = select(s - 1u, 0u, s == 0u);
        let i1 = s;
        let i2 = s + 1u;
        let i3 = select(BMPB_NODES_PER_CABLE - 1u, s + 2u, s + 2u < BMPB_NODES_PER_CABLE);

        let p0 = nodes[base_idx + i0];
        let p1 = nodes[base_idx + i1];
        let p2 = nodes[base_idx + i2];
        let p3 = nodes[base_idx + i3];
        let pm = bmpb_catmull_rom(p0, p1, p2, p3, 0.5);

        for (var sub: u32 = 0u; sub < 2u; sub = sub + 1u) {
            let na = select(pm, p1, sub == 0u);
            let nb = select(p2, pm, sub == 0u);
            let a = na.xy;
            let b = nb.xy;
            let ba = b - a;
            let len2 = dot(ba, ba);
            let inv_len2 = 1.0 / max(len2, 1e-4);
            let pa = p - a;
            let h = clamp(dot(pa, ba) * inv_len2, 0.0, 1.0);
            let closest = a + ba * h;
            let diff = p - closest;
            let d = length(diff);
            if (d < best.dist) {
                best.dist = d;
                let seg_len = sqrt(max(len2, 1e-4));
                let tang = ba / seg_len;
                let perp = vec2<f32>(-tang.y, tang.x);
                best.tang = tang;
                best.signed_u = clamp(dot(diff, perp) / max(radius, 1.0), -1.0, 1.0);
                best.arc_s = mix(na.w, nb.w, h);
                best.z_h = mix(na.z, nb.z, h);
            }
        }
    }
    return best;
}

fn bmpb_eval_cable_shadow(
    p: vec2<f32>,
    c: BmpbCableGpu,
    base_idx: u32,
    radius: f32,
    light_pos: vec3<f32>
) -> f32 {
    if (c.is_active < 0.5) { return 0.0; }
    if (p.x < c.bb_min_x - 52.0 || p.x > c.bb_max_x + 52.0 ||
        p.y < c.bb_min_y - 42.0 || p.y > c.bb_max_y + 64.0) {
        return 0.0;
    }

    let L = bmpb_light_dir(p, light_pos);
    let sh_dir = select(-L.xy / max(L.z, 0.42), -L.xy * 0.48 / max(L.z, 0.65), u.panel_edges > 0.0);

    var max_sh: f32 = 0.0;
    for (var s: u32 = 0u; s < BMPB_NODES_PER_CABLE - 1u; s = s + 1u) {
        let na = nodes[base_idx + s];
        let nb = nodes[base_idx + s + 1u];
        let sa = na.xy + sh_dir * (na.z * 0.92 + 4.5);
        let sb = nb.xy + sh_dir * (nb.z * 0.92 + 4.5);
        let ba = sb - sa;
        let len2 = max(dot(ba, ba), 1e-4);
        let h = clamp(dot(p - sa, ba) / len2, 0.0, 1.0);
        let d = length((p - sa) - ba * h);
        let z_mid = mix(na.z, nb.z, h);
        let soft = 4.5 + z_mid * 0.46;
        let sh_r = radius * (1.08 + z_mid * 0.014);
        let alpha = (1.0 - smoothstep(sh_r - 2.0, sh_r + soft, d)) * mix(0.74, 0.36, bmpb_clamp01(z_mid / 48.0));
        max_sh = max(max_sh, alpha);
    }
    return max_sh;
}

fn bmpb_shade_cable_body(
    bg: vec3<f32>,
    p: vec2<f32>,
    c: BmpbCableGpu,
    base_idx: u32,
    radius: f32,
    time_s: f32,
    light_pos: vec3<f32>,
    warmth: f32
) -> vec3<f32> {
    if (c.is_active < 0.5) { return bg; }
    if (p.x < c.bb_min_x - 16.0 || p.x > c.bb_max_x + 16.0 ||
        p.y < c.bb_min_y - 16.0 || p.y > c.bb_max_y + 16.0) {
        return bg;
    }

    let hit = bmpb_eval_cable_sdf(p, base_idx, radius);
    let d_edge = hit.dist - radius;
    if (d_edge > 14.0) { return bg; }

    let d_own_a = length(p - nodes[base_idx].xy);
    let d_own_b = length(p - nodes[base_idx + BMPB_NODES_PER_CABLE - 1u].xy);
    let plug_clear = smoothstep(10.8, 13.0, min(d_own_a, d_own_b));
    if (plug_clear <= 0.001) { return bg; }

    var col = bg;
    let style_id = u32(clamp(c.style + 0.5, 0.0, 4.0));

    let wave_coord = hit.arc_s * (3.2 + c.pulse_speed * 2.4) - c.pulse_phase;
    let pulse_a = pow(0.5 + 0.5 * sin(wave_coord * 6.2831853), 5.0);
    let pulse_b = pow(0.5 + 0.5 * sin(wave_coord * 12.56637 + 1.4), 8.0);
    let pulse_env = bmpb_clamp01(c.signal_amp) * (0.20 + 0.80 * pulse_a + 0.45 * pulse_b);

    let arc_jitter = sin(hit.arc_s * 54.0 - time_s * 34.0) * cos(hit.arc_s * 23.0 + time_s * 19.0);
    let ov_arc = c.overload * (0.55 + 0.45 * smoothstep(0.15, 0.85, abs(arc_jitter)));

    var pulse_rgb = vec3<f32>(1.00, 0.64, 0.22);
    if (style_id == 3u) { pulse_rgb = vec3<f32>(0.22, 0.94, 1.00); }
    else if (style_id == 4u) { pulse_rgb = vec3<f32>(1.00, 0.68, 0.14); }
    else if (style_id == 2u) { pulse_rgb = vec3<f32>(1.00, 0.58, 0.20); }
    pulse_rgb = mix(pulse_rgb, vec3<f32>(1.00, 0.18, 0.14), bmpb_clamp01(c.overload));

    let aura_fall = exp(-max(d_edge, 0.0) * 0.24);
    if (u.panel_edges == 0.0) { col += pulse_rgb * aura_fall * (pulse_env * 0.28 + ov_arc * 0.48); }

    let mask = smoothstep(0.85, -0.75, d_edge);
    if (mask <= 0.001) { return col; }

    let cu = hit.signed_u;
    let nz = sqrt(max(0.06, 1.0 - cu * cu));
    let tang = hit.tang;
    let perp = vec2<f32>(-tang.y, tang.x);

    let s_px = hit.arc_s * 520.0;
    let u_ang = asin(clamp(cu, -0.99, 0.99));

    let diag_a = sin(s_px * 1.15 + u_ang * 5.2);
    let diag_b = sin(s_px * 1.15 - u_ang * 5.2);
    let weave_h = 0.5 * (diag_a * diag_b) + 0.25 * sin(s_px * 2.30 + u_ang * 10.4);
    let weave_ds = cos(s_px * 1.15 + u_ang * 5.2) * diag_b + diag_a * cos(s_px * 1.15 - u_ang * 5.2);
    let weave_du = cos(s_px * 1.15 + u_ang * 5.2) * diag_b - diag_a * cos(s_px * 1.15 - u_ang * 5.2);

    var albedo = vec3<f32>(0.055, 0.058, 0.064);
    var metallic: f32 = 0.06;
    var rough: f32 = 0.42;
    var bump_amp: f32 = 0.16;

    if (style_id == 0u) {
        let rib = sin(s_px * 0.72);
        albedo = vec3<f32>(0.048, 0.050, 0.056) * (0.90 + 0.12 * rib);
        metallic = 0.08;
        rough = 0.36;
        bump_amp = 0.09;
    } else if (style_id == 1u) {
        let strand = smoothstep(-0.3, 0.5, weave_h);
        albedo = mix(vec3<f32>(0.22, 0.032, 0.038), vec3<f32>(0.46, 0.075, 0.068), strand);
        let tracer = smoothstep(0.84, 0.98, diag_a);
        albedo = mix(albedo, vec3<f32>(0.68, 0.48, 0.20), tracer * 0.28);
        metallic = 0.10;
        rough = 0.58;
        bump_amp = 0.26;
    } else if (style_id == 2u) {
        let strand = smoothstep(-0.35, 0.45, weave_h);
        albedo = mix(vec3<f32>(0.42, 0.20, 0.09), vec3<f32>(0.92, 0.54, 0.26), strand);
        metallic = 0.90;
        rough = 0.24;
        bump_amp = 0.28;
    } else if (style_id == 3u) {
        let strand = smoothstep(-0.3, 0.5, weave_h);
        albedo = mix(vec3<f32>(0.04, 0.19, 0.26), vec3<f32>(0.14, 0.56, 0.68), strand);
        metallic = 0.22;
        rough = 0.34;
        bump_amp = 0.20;
    } else {
        let strand = smoothstep(-0.3, 0.5, weave_h);
        albedo = mix(vec3<f32>(0.42, 0.20, 0.03), vec3<f32>(0.88, 0.48, 0.08), strand);
        let black_tr = smoothstep(0.76, 0.94, diag_b);
        albedo = mix(albedo, vec3<f32>(0.08, 0.06, 0.04), black_tr * 0.65);
        metallic = 0.16;
        rough = 0.44;
        bump_amp = 0.24;
    }
    let shell = mix(jacket(style_id), FAULT, saturate(c.overload) * 0.22);
    if (u.panel_edges > 0.0) {
        albedo = shell * (0.48 + 0.09 * weave_h);
        metallic = 0.13;
        rough = 0.50;
        bump_amp = 0.14;
    }

    let N_cyl = normalize(vec3<f32>(perp.x * cu, perp.y * cu, nz));
    let N = normalize(N_cyl + vec3<f32>(
        tang.x * weave_ds + perp.x * weave_du,
        tang.y * weave_ds + perp.y * weave_du,
        0.0
    ) * bump_amp);

    let L = bmpb_light_dir(p, light_pos);
    let V = vec3<f32>(0.0, 0.0, 1.0);
    var cable_col = bmpb_pbr(N, V, L, albedo, metallic, rough, warmth);

    let T3 = normalize(vec3<f32>(tang.x, tang.y, 0.0));
    let H = normalize(V + L);
    let th = dot(T3, H);
    let aniso = pow(max(0.0, 1.0 - th * th), mix(14.0, 32.0, 1.0 - rough));
    let ndl = max(dot(N_cyl, L), 0.0);
    if (u.panel_edges > 0.0) {
        let phase = fract(hit.arc_s * (1.1 + c.pulse_speed * 0.55) - c.pulse_phase * 0.44);
        let pulse = saturate(c.signal_amp) * (1.0 - smoothstep(0.018, 0.105, abs(phase - 0.5)));
        cable_col += shell * (0.33 + 0.045 * weave_h) + INK * aniso * ndl * 0.13;
        cable_col *= 1.0 - 0.45 * smoothstep(0.42, 1.0, abs(cu));
        return mix(col, mix(cable_col, INK, exp(-cu * cu * 2.3) * pulse), mask * plug_clear);
    }
    let aniso_tint = mix(vec3<f32>(1.0), albedo * 1.4 + vec3<f32>(0.25), metallic);
    cable_col += aniso_tint * bmpb_light_rgb(warmth) * aniso * ndl * (0.28 + 0.36 * metallic);

    let rim_ao = smoothstep(0.98, 0.55, abs(cu));
    cable_col *= mix(0.62, 1.0, rim_ao);

    let core_line = exp(-cu * cu * 3.8);
    let weave_glint = 0.65 + 0.35 * smoothstep(-0.2, 0.6, weave_h);
    cable_col += pulse_rgb * core_line * weave_glint * pulse_env * 1.25;

    if (ov_arc > 0.01) {
        let bolt_u = cu - arc_jitter * 0.48;
        let bolt = exp(-bolt_u * bolt_u * 26.0);
        cable_col += vec3<f32>(1.00, 0.30, 0.18) * ov_arc * (0.55 * core_line)
                   + vec3<f32>(1.00, 0.88, 0.72) * bolt * ov_arc * 1.65;
    }

    return mix(col, cable_col, mask * plug_clear);
}

// ============================================================================
// 4. MAIN FRAGMENT ENTRYPOINT
// ============================================================================
@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    let p = vec2<f32>(in.uv.x * u.width, in.uv.y * u.height);
    let ov = bmpb_clamp01(u.overload_level);
    let light_pos = vec3<f32>(u.light_x, u.light_y, u.light_z);
    let warmth = mix(u.light_warmth, 0.35, ov * 0.45);
    let L = bmpb_light_dir(p, light_pos);
    let V = vec3<f32>(0.0, 0.0, 1.0);

    let industrial = u.panel_edges > 0.0;
    var col: vec3f;
    if (industrial) {
        col = matrixPlate(p, ov);
    } else {
        // 1. Brushed-bronze 1968 Meridian chassis faceplate
        let brush = (bmpb_noise2(vec2<f32>(p.x * 0.038, p.y * 1.25)) - 0.5) * 0.020;
        let grain = (bmpb_noise2(p * 0.55) - 0.5) * 0.012;
        let N_bg = normalize(vec3<f32>(grain * 1.1, brush * 2.2, 1.0));
        let bg_alb = mix(vec3<f32>(0.056, 0.049, 0.042), vec3<f32>(0.092, 0.036, 0.030), ov * 0.72)
                   + vec3<f32>(brush * 0.42 + grain * 0.22);
        col = bmpb_pbr(N_bg, V, L, bg_alb, 0.74, 0.40, warmth);

        // Subtle chassis outer bezel border
        let frame_d = bmpb_sd_round_box(p - vec2<f32>(u.width * 0.5, u.height * 0.5), vec2<f32>(u.width * 0.5 - 8.0, u.height * 0.5 - 8.0), 6.0);
        let frame_rim = exp(-abs(frame_d) * 1.2);
        col += mix(vec3<f32>(0.54, 0.44, 0.28), vec3<f32>(0.85, 0.26, 0.18), ov) * frame_rim * 0.42;

        // 2. Top header bar chassis + VFD readout window + Live CRT Oscilloscope
        col = bmpb_shade_bay_panel(col, p, 20.0, 12.0, 1240.0, 96.0, ov, L, V, warmth);
        col = bmpb_shade_vfd_window(col, p, warmth);
        col = bmpb_shade_crt_scope(col, p, L, V, warmth);

        // 3. Three riveted modular bays
        col = bmpb_shade_bay_panel(col, p, 20.0, 120.0, 316.0, 446.0, ov, L, V, warmth);
        col = bmpb_shade_bay_panel(col, p, 350.0, 120.0, 580.0, 446.0, ov, L, V, warmth);
        col = bmpb_shade_bay_panel(col, p, 944.0, 120.0, 316.0, 446.0, ov, L, V, warmth);
    }

    // 4. 24 Machined Hexagonal Brass TRS Jacks + Jewel LEDs
    let n_jacks = min(u32(u.jack_count + 0.5), BMPB_MAX_JACKS);
    let hov = i32(floor(u.hovered_jack + 0.5));
    for (var i: u32 = 0u; i < n_jacks; i = i + 1u) {
        col = bmpb_shade_jack(col, p, jacks[i], i32(i) == hov, ov, light_pos, warmth);
    }

    // 5. Crisp silkscreen/engraved labels & VFD text BEFORE cables so cables & shadows pass OVER labels!
    let lbl = textureSampleLevel(label_tex, label_samp, in.uv, 0.0);
    if (!industrial && lbl.a > 0.004) {
        let lbl_lin = pow(max(lbl.rgb, vec3<f32>(0.0)), vec3<f32>(2.2));
        // Emissive VFD/scope labels glow brightly; silkscreen metal text picks up subtle tungsten light
        let is_emissive = select(0.0, 1.0, p.y < 106.0 && p.x > 490.0);
        let lit_lbl = mix(lbl_lin * (0.72 + 0.45 * max(dot(vec3<f32>(0.0, 0.0, 1.0), L), 0.0)), lbl_lin * 1.65, is_emissive);
        col = mix(col, lit_lbl, lbl.a);
    }

    let n_cables = min(u32(u.cable_count + 0.5), BMPB_MAX_CABLES);
    let cable_r = select(5.4, 3.7, industrial);

    // 6. Pass 1: Soft projected cable drop-shadows onto faceplate, labels & sockets
    var sh_acc: f32 = 0.0;
    for (var c: u32 = 0u; c < n_cables; c = c + 1u) {
        let sh = bmpb_eval_cable_shadow(p, cables[c], c * BMPB_NODES_PER_CABLE, cable_r, light_pos);
        sh_acc = max(sh_acc, sh);
    }
    col *= (1.0 - sh_acc * select(1.0, 0.66, industrial));

    // 7. Pass 2: Knurled brass 1/4" plugs seated in jacks (or lifted under cursor!)
    for (var c: u32 = 0u; c < n_cables; c = c + 1u) {
        if (cables[c].is_active < 0.5) { continue; }
        let base = c * BMPB_NODES_PER_CABLE;
        let na0 = nodes[base];
        let na1 = nodes[base + 1u];
        let nb0 = nodes[base + BMPB_NODES_PER_CABLE - 1u];
        let nb1 = nodes[base + BMPB_NODES_PER_CABLE - 2u];
        let st = u32(clamp(cables[c].style + 0.5, 0.0, 4.0));
        col = bmpb_shade_plug(col, p, na0.xy, na1.xy - na0.xy, st, cables[c].end_a_z, cables[c].signal_amp, cables[c].overload, light_pos, warmth);
        col = bmpb_shade_plug(col, p, nb0.xy, nb1.xy - nb0.xy, st, cables[c].end_b_z, cables[c].signal_amp, cables[c].overload, light_pos, warmth);
    }

    // 8. Pass 3: Woven braided Verlet catenary cables + traveling voltage pulses + overload arcs
    for (var c: u32 = 0u; c < n_cables; c = c + 1u) {
        col = bmpb_shade_cable_body(col, p, cables[c], c * BMPB_NODES_PER_CABLE, cable_r, u.time_s, light_pos, warmth);
    }
    if (industrial) {
        return vec4f(mix(saturate(col), lbl.rgb, lbl.a), 1.0);
    }
    // Subtle overload crimson border vignette pulse
    if (ov > 0.05) {
        let edge_d = length((in.uv - vec2<f32>(0.5)) * vec2<f32>(1.5, 1.7));
        let pulse = 0.65 + 0.35 * sin(u.time_s * 12.0);
        col += vec3<f32>(0.24, 0.02, 0.015) * smoothstep(0.62, 1.15, edge_d) * pulse * ov;
    }

    // ACES filmic tone map + sRGB gamma + subtle dither
    col = max(col, vec3<f32>(0.0));
    let a = col * (2.51 * col + vec3<f32>(0.03));
    let b = col * (2.43 * col + vec3<f32>(0.59)) + vec3<f32>(0.14);
    col = pow(clamp(a / b, vec3<f32>(0.0), vec3<f32>(1.0)), vec3<f32>(1.0 / 2.2));
    let dither = (bmpb_hash21(p + vec2<f32>(u.time_s * 11.0, 0.0)) - 0.5) * (1.0 / 255.0);
    col = clamp(col + vec3<f32>(dither), vec3<f32>(0.0), vec3<f32>(1.0));

    return vec4<f32>(col, 1.0);
}
