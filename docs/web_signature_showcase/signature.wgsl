// AETHERIA // Real-Time Optics & Signal Compositor — WebGPU Fragment Shader
// Driven directly by Blood WASM32 linear memory (0 imports, 0 steady-state allocs).

struct SigUniforms {
    vp: vec4<f32>,      // width, height, time_s, theme (Industrial/Paper/Nord) + 3*edge index
    opt0: vec4<f32>,    // x: ior, y: disp, z: angle_rad, w: hue_deg
    opt1: vec4<f32>,    // x: morph, y: eta_r, z: eta_g, w: eta_b
    opt2: vec4<f32>,    // x: f0, y: bevel_w, z: bevel_d, w: optics_on (0/1)
};

@group(0) @binding(0) var<uniform> u: SigUniforms;

struct VsOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
    var pts = array<vec2<f32>, 3>(
        vec2<f32>(-1.0, -1.0),
        vec2<f32>( 3.0, -1.0),
        vec2<f32>(-1.0,  3.0)
    );
    var out: VsOut;
    let p = pts[vid];
    out.pos = vec4<f32>(p, 0.0, 1.0);
    out.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
    return out;
}

fn over_col(dst: vec3<f32>, src: vec3<f32>, a: f32) -> vec3<f32> {
    return mix(dst, src, clamp(a, 0.0, 1.0));
}

fn hsv_to_rgb(h: f32, s: f32, v: f32) -> vec3<f32> {
    var hh = h - floor(h / 360.0) * 360.0;
    let c = v * s;
    let x = c * (1.0 - abs((hh / 60.0) - floor((hh / 60.0) * 0.5) * 2.0 - 1.0));
    let m = v - c;
    var rgb = vec3<f32>(0.0);
    if (hh < 60.0) { rgb = vec3<f32>(c, x, 0.0); }
    else if (hh < 120.0) { rgb = vec3<f32>(x, c, 0.0); }
    else if (hh < 180.0) { rgb = vec3<f32>(0.0, c, x); }
    else if (hh < 240.0) { rgb = vec3<f32>(0.0, x, c); }
    else if (hh < 300.0) { rgb = vec3<f32>(x, 0.0, c); }
    else { rgb = vec3<f32>(c, 0.0, x); }
    return rgb + vec3<f32>(m);
}

fn rot2(p: vec2<f32>, ang: f32) -> vec2<f32> {
    let c = cos(ang);
    let s = sin(ang);
    return vec2<f32>(p.x * c - p.y * s, p.x * s + p.y * c);
}

fn sd_rounded_box(p: vec2<f32>, center: vec2<f32>, hs: vec2<f32>, r: f32) -> f32 {
    let d = abs(p - center) - (hs - vec2<f32>(r));
    return length(max(d, vec2<f32>(0.0))) + min(max(d.x, d.y), 0.0) - r;
}

// Keep the machined silhouette on each refractive surface. Use the same
// distance function for finite differences so the highlights follow the cut.
fn sd_lens(p: vec2<f32>, c: vec2<f32>, half_size: vec2<f32>, bevel: f32) -> f32 {
    let style = u32(u.vp.w + 0.5) / 3u;
    let box = sd_rounded_box(p, c, half_size, select(0.0, bevel, style == 2u));
    if (style != 1u) { return box; }
    let q = p - c;
    return max(box, (abs(q.x - q.y) - half_size.x - half_size.y + bevel) * 0.70710678);
}


fn sd_hexagon(p: vec2<f32>, r: f32) -> f32 {
    let k = vec3<f32>(-0.8660254, 0.5, 0.57735027);
    var q = abs(p);
    q -= 2.0 * min(dot(k.xy, q), 0.0) * k.xy;
    q -= vec2<f32>(clamp(q.x, -k.z * r, k.z * r), r);
    return length(q) * sign(q.y);
}

fn sd_diamond(p: vec2<f32>, r: f32) -> f32 {
    return (abs(p.x) + abs(p.y) - r) * 0.70710678;
}

fn sample_bench(lp: vec2<f32>, sz: vec2<f32>, t_s: f32, hue: f32, disp_n: f32, is_paper: bool, theme_idx: u32) -> vec3<f32> {
    let uv = lp / max(sz, vec2<f32>(1.0));
    let c = lp - sz * 0.5;
    var base_a = vec3<f32>(0.061, 0.069, 0.078);
    var base_b = vec3<f32>(0.0196, 0.0235, 0.0275);
    if (is_paper) {
        base_a = vec3<f32>(0.955, 0.968, 0.988);
        base_b = vec3<f32>(0.875, 0.905, 0.955);
    } else if (theme_idx == 2u) {
        base_a = vec3<f32>(0.085, 0.118, 0.172);
        base_b = vec3<f32>(0.052, 0.072, 0.115);
    }
    var col = mix(base_a, base_b, clamp(uv.y * 0.85 + uv.x * 0.15, 0.0, 1.0));

    let sa = hsv_to_rgb(hue, select(0.86, 0.72, is_paper), select(0.96, 0.92, is_paper));
    let sb = hsv_to_rgb(hue + 118.0, select(0.88, 0.74, is_paper), select(0.94, 0.90, is_paper));
    let p1 = sz * vec2<f32>(0.30 + 0.05 * sin(t_s * 0.7), 0.36 + 0.04 * cos(t_s * 0.6));
    let p2 = sz * vec2<f32>(0.70 - 0.05 * cos(t_s * 0.5), 0.60 + 0.04 * sin(t_s * 0.8));
    let g1 = exp(-dot(lp - p1, lp - p1) / (sz.x * sz.x * 0.085));
    let g2 = exp(-dot(lp - p2, lp - p2) / (sz.x * sz.x * 0.095));
    if (is_paper) {
        col = mix(col, mix(vec3<f32>(1.0), sa, 0.36), g1 * 0.65);
        col = mix(col, mix(vec3<f32>(1.0), sb, 0.34), g2 * 0.62);
    } else if (theme_idx == 0u) {
        // Narrow-band light on a graphite bench.
        col += (sa * g1 + sb * g2) * (0.038 + 0.026 * disp_n);
    } else {
        col += sa * (g1 * (0.44 + 0.16 * disp_n));
        col += sb * (g2 * (0.38 + 0.16 * disp_n));
    }

    let step_g = select(28.0, max(20.0, sz.x / 16.0), theme_idx == 0u);
    let gx = abs((lp.x + step_g * 0.5) - floor((lp.x + step_g * 0.5) / step_g) * step_g - step_g * 0.5);
    let gy = abs((lp.y + step_g * 0.5) - floor((lp.y + step_g * 0.5) / step_g) * step_g - step_g * 0.5);
    let lg = 1.0 - smoothstep(0.25, 1.2, min(gx, gy));
    let gc = select(vec3<f32>(0.52, 0.72, 0.98), vec3<f32>(0.18, 0.26, 0.42), is_paper);
    col = over_col(col, gc, lg * select(0.15, 0.085, theme_idx == 0u));

    let bd = abs((c.y * 0.84 + c.x * 0.42) + 18.0 * sin(c.x * 0.018 - t_s * 1.4));
    let bc = exp(-bd * bd / 340.0);
    let bs = 1.0 - smoothstep(0.8, 5.5, bd);
    let brgb = hsv_to_rgb(hue + (c.x / max(sz.x, 1.0)) * 160.0 + t_s * 18.0, select(0.92, 0.82, is_paper), select(1.0, 0.86, is_paper));
    if (is_paper) {
        col = over_col(col, brgb, bc * 0.36 + bs * 0.58);
    } else if (theme_idx == 0u) {
        let slit = 1.0 - smoothstep(0.5, 2.1, bd);
        col += brgb * (bc * 0.17 + bs * 0.27 + slit * 0.52);
    } else {
        col += brgb * (bc * 0.48 + bs * 0.65);
    }

    let r = length(c);
    let ring = smoothstep(0.984, 0.998, abs(sin(r * 0.115 - t_s * 1.2))) * exp(-r * 0.0045);
    col = over_col(col, select(vec3<f32>(0.75, 0.92, 1.0), vec3<f32>(0.16, 0.34, 0.78), is_paper), ring * select(0.38, 0.16, theme_idx == 0u));
    return col;
}

fn sd_hero(p: vec2<f32>, c: vec2<f32>, ang: f32, morph: f32, sc: f32) -> f32 {
    let q = rot2(p - c, ang);
    let d_hex = sd_hexagon(q, 98.0 * sc) - 4.0 * sc;
    let d_slab = sd_lens(q, vec2<f32>(0.0), vec2<f32>(112.0 * sc, 74.0 * sc), 36.0 * sc);
    return mix(d_slab, d_hex, clamp(morph, 0.0, 1.0));
}

fn shade_glass(
    bg_in: vec3<f32>, lp: vec2<f32>, sz: vec2<f32>, d: f32, grad: vec2<f32>,
    bevel_w: f32, bevel_d: f32, eta_r: f32, eta_g: f32, eta_b: f32,
    f0: f32, t_s: f32, hue: f32, disp_n: f32, is_paper: bool, theme_idx: u32
) -> vec3<f32> {
    var bg = bg_in;
    if (d > 0.0 && d < 26.0) {
        bg *= (1.0 - exp(-d * 0.14) * select(0.42, 0.18, is_paper));
    }
    if (d > 1.5) { return bg; }
    let mask = 1.0 - smoothstep(-1.0, 1.0, d);
    let edge_t = clamp(-d / max(bevel_w, 4.0), 0.0, 1.0);
    let slope = 1.0 - edge_t;
    let nz = sqrt(max(1.0 - slope * slope * 0.88, 0.14));
    let N = normalize(vec3<f32>(grad * slope * 0.94, nz));

    let amp = bevel_d * (1.25 + 0.95 * disp_n);
    let sr = sample_bench(lp - N.xy * ((1.0 - eta_r) * amp), sz, t_s, hue, disp_n, is_paper, theme_idx);
    let sg = sample_bench(lp - N.xy * ((1.0 - eta_g) * amp), sz, t_s, hue, disp_n, is_paper, theme_idx);
    let sb = sample_bench(lp - N.xy * ((1.0 - eta_b) * amp), sz, t_s, hue, disp_n, is_paper, theme_idx);
    var out_c = vec3<f32>(sr.r, sg.g, sb.b);

    let fres = f0 + (1.0 - f0) * pow(1.0 - clamp(N.z, 0.0, 1.0), 3.6);
    let H1 = normalize(normalize(vec3<f32>(-0.55, -0.68, 0.48)) + vec3<f32>(0.0, 0.0, 1.0));
    let sp1 = pow(max(dot(N, H1), 0.0), 32.0) * 1.45;
    let bevel_ring = smoothstep(0.08, 0.55, slope) * (1.0 - smoothstep(0.18, 0.96, edge_t));
    // On the flat face both lateral components are zero. Give the otherwise
    // undefined bevel angle a finite value before multiplying it by zero.
    let nx = select(N.x, 1.0, N.x == 0.0 && N.y == 0.0);
    let caustic = hsv_to_rgb(atan2(N.y, nx) * 80.0 + hue + 40.0, select(0.92, 0.42, theme_idx == 0u), 1.0);

    out_c = mix(out_c, select(vec3<f32>(0.84, 0.94, 1.0), vec3<f32>(0.96, 0.98, 1.0), is_paper), select(0.08, 0.14, is_paper));
    out_c += caustic * (bevel_ring * (0.24 + 0.54 * disp_n) * select(1.0, 0.55, theme_idx == 0u));
    out_c = mix(out_c, vec3<f32>(1.0), clamp(fres * 0.58, 0.0, 0.85));
    out_c += vec3<f32>(0.96, 0.98, 1.0) * (sp1 * 0.55);
    out_c = over_col(out_c, select(vec3<f32>(0.86, 0.96, 1.0), vec3<f32>(0.25, 0.46, 0.92), is_paper), (1.0 - smoothstep(0.0, 1.8, abs(d))) * 0.62);
    return mix(bg, clamp(out_c, vec3<f32>(0.0), vec3<f32>(1.0)), mask);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    let sz = u.vp.xy;
    let lp = in.uv * sz;
    let t_s = u.vp.z;
    let theme_idx = u32(u.vp.w + 0.5) % 3u;
    let is_paper = theme_idx == 1u;
    let disp_n = clamp(u.opt0.y / 0.155, 0.0, 1.0);
    let ang = u.opt0.z;
    let hue = u.opt0.w;
    let morph = u.opt1.x;
    let sc = min(sz.x / 680.0, sz.y / 380.0);

    var col = sample_bench(lp, sz, t_s, hue, disp_n, is_paper, theme_idx);
    let hc = sz * vec2<f32>(0.53, 0.50);
    let dh = sd_hero(lp, hc, ang, morph, sc);

    if (u.opt2.w > 0.5) {
        let eps = 1.4;
        // Secondary condenser
        let lc = sz * vec2<f32>(0.20, 0.24);
        let dl = sd_lens(lp, lc, vec2<f32>(68.0 * sc, 30.0 * sc), 24.0 * sc);
        let gl = normalize(vec2<f32>(
            sd_lens(lp + vec2<f32>(eps, 0.0), lc, vec2<f32>(68.0 * sc, 30.0 * sc), 24.0 * sc) - sd_lens(lp - vec2<f32>(eps, 0.0), lc, vec2<f32>(68.0 * sc, 30.0 * sc), 24.0 * sc),
            sd_lens(lp + vec2<f32>(0.0, eps), lc, vec2<f32>(68.0 * sc, 30.0 * sc), 24.0 * sc) - sd_lens(lp - vec2<f32>(0.0, eps), lc, vec2<f32>(68.0 * sc, 30.0 * sc), 24.0 * sc)
        ) + vec2<f32>(1e-5));
        col = shade_glass(col, lp, sz, dl, gl, 18.0 * sc, u.opt2.z * 0.8 * sc, u.opt1.y, u.opt1.z, u.opt1.w, u.opt2.x, t_s, hue + 45.0, disp_n, is_paper, theme_idx);

        // Hero prism
        let gh = normalize(vec2<f32>(
            sd_hero(lp + vec2<f32>(eps, 0.0), hc, ang, morph, sc) - sd_hero(lp - vec2<f32>(eps, 0.0), hc, ang, morph, sc),
            sd_hero(lp + vec2<f32>(0.0, eps), hc, ang, morph, sc) - sd_hero(lp - vec2<f32>(0.0, eps), hc, ang, morph, sc)
        ) + vec2<f32>(1e-5));
        col = shade_glass(col, lp, sz, dh, gh, u.opt2.y * sc, u.opt2.z * sc, u.opt1.y, u.opt1.z, u.opt1.w, u.opt2.x, t_s, hue, disp_n, is_paper, theme_idx);
    } else {
        col = over_col(col, vec3<f32>(0.22, 0.78, 0.98), (1.0 - smoothstep(0.2, 1.8, abs(dh))) * 0.85);
    }

    // Morphing glowing optical reticle
    let rq = rot2(lp - hc, -ang * 0.65);
    let r_rad = length(rq);
    let ret_r = (32.0 + 12.0 * morph) * sc;
    let ring = 1.0 - smoothstep(0.2, 1.4, abs(r_rad - ret_r));
    let dia = 1.0 - smoothstep(0.2, 1.3, abs(sd_diamond(rq, (7.0 + 2.5 * morph) * sc)));
    let ret_c = select(hsv_to_rgb(hue + 20.0, 0.55, 1.0), vec3<f32>(0.10, 0.36, 0.88), is_paper);
    col = over_col(col, select(ret_c, vec3<f32>(0.95, 0.95, 0.92), theme_idx == 0u), clamp(ring * 0.85 + dia * 0.92, 0.0, 1.0));
    return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
