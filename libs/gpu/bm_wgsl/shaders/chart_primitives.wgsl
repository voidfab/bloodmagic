// bm_wgsl / chart_primitives.wgsl — Anti-aliased spline curve, gradient area fill,
// rounded bars & perceptual heatmap colormap ramp for bm_charts.
// Uniform layout: 16 x vec4<f32> = 64 floats = 256 bytes.

struct ChartPrimitivesUniforms {
    viewport: vec4<f32>,     // x: width, y: height, z: time_s, w: pack_bgra
    spline_a: vec4<f32>,     // samples 0..3 (norm 0..1)
    spline_b: vec4<f32>,     // samples 4..7 (norm 0..1)
    spline_c: vec4<f32>,     // samples 8..11 (norm 0..1)
    bars_a: vec4<f32>,       // bars 0..3 (norm 0..1)
    bars_b: vec4<f32>,       // bars 4..7 (norm 0..1)
    curve_color: vec4<f32>,  // rgb: spline stroke, w: stroke_px
    area_top: vec4<f32>,     // rgb: area fill top, w: alpha
    area_bot: vec4<f32>,     // rgb: area fill bottom, w: alpha
    bar_low: vec4<f32>,      // rgb: bar bottom color, w: corner_r_px
    bar_high: vec4<f32>,     // rgb: bar top color, w: active_bar_idx
    bg_color: vec4<f32>,     // rgb: panel bg color, w: grid_alpha
    frame_color: vec4<f32>,  // rgb: panel border color, w: dpi_scale
    heat_cfg: vec4<f32>,     // x: cols, y: rows, z: phase, w: intensity
    crosshair: vec4<f32>,    // x: focus_u (0..1), y: show_dots, z: glow_amp, w: exposure
    reserved: vec4<f32>,     // x: palette_mode, y: frame_idx, z: edge_mode, w: checksum_tag
};

@group(0) @binding(0) var<uniform> u: ChartPrimitivesUniforms;
@group(0) @binding(1) var<storage, read_write> out_pixels: array<u32>;

fn hash21(p_in: vec2<f32>) -> f32 {
    var p = fract(p_in * vec2<f32>(127.1, 311.7));
    p += dot(p, p + vec2<f32>(34.23, 34.23));
    return fract(p.x * p.y);
}

// 0 and 1 preserve the original inputs. Positive modes use the industrial
// material. 2 = square, 3 = opposing chamfers, 4 = rounded. Negative
// modes change the silhouette only, retaining the classic material.
fn industrial() -> bool { return u.reserved.z >= 2.0; }

fn sd_round_box(p: vec2<f32>, b: vec2<f32>, r_in: f32) -> f32 {
    let edge_mode = abs(u.reserved.z);
    if (edge_mode >= 2.0 && edge_mode < 3.5) {
        let q0 = abs(p) - b;
        let edge = max(q0.x, q0.y);
        if (edge_mode < 2.5) { return edge; }
        let cut = min(max(0.0, r_in * 0.65), min(b.x, b.y) * 0.62);
        return max(edge, (abs(p.x - p.y) - b.x - b.y + cut) * 0.70710678);
    }
    let r = min(r_in, min(b.x, b.y) * 0.96);
    let q = abs(p) - max(b - vec2<f32>(r, r), vec2<f32>(0.0, 0.0));
    return length(max(q, vec2<f32>(0.0, 0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
    let pa = p - a;
    let ba = b - a;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    return length(pa - ba * h);
}

fn get_spline_pt(idx_in: i32) -> f32 {
    let idx = clamp(idx_in, 0, 11);
    if (idx < 4) {
        if (idx == 0) { return u.spline_a.x; }
        if (idx == 1) { return u.spline_a.y; }
        if (idx == 2) { return u.spline_a.z; }
        return u.spline_a.w;
    }
    if (idx < 8) {
        if (idx == 4) { return u.spline_b.x; }
        if (idx == 5) { return u.spline_b.y; }
        if (idx == 6) { return u.spline_b.z; }
        return u.spline_b.w;
    }
    if (idx == 8) { return u.spline_c.x; }
    if (idx == 9) { return u.spline_c.y; }
    if (idx == 10) { return u.spline_c.z; }
    return u.spline_c.w;
}

fn get_bar_val(idx_in: i32) -> f32 {
    let idx = clamp(idx_in, 0, 7);
    if (idx == 0) { return u.bars_a.x; }
    if (idx == 1) { return u.bars_a.y; }
    if (idx == 2) { return u.bars_a.z; }
    if (idx == 3) { return u.bars_a.w; }
    if (idx == 4) { return u.bars_b.x; }
    if (idx == 5) { return u.bars_b.y; }
    if (idx == 6) { return u.bars_b.z; }
    return u.bars_b.w;
}

fn catmull_rom(p0: f32, p1: f32, p2: f32, p3: f32, t: f32) -> f32 {
    let t2 = t * t;
    let t3 = t2 * t;
    return 0.5 * (
        (2.0 * p1) +
        (-p0 + p2) * t +
        (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 +
        (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    );
}

fn eval_spline_y(t_norm: f32) -> f32 {
    let s = clamp(t_norm, 0.0, 1.0) * 11.0;
    let i1 = i32(floor(s));
    let f = s - floor(s);
    let y0 = get_spline_pt(i1 - 1);
    let y1 = get_spline_pt(i1);
    let y2 = get_spline_pt(i1 + 1);
    let y3 = get_spline_pt(i1 + 2);
    return clamp(catmull_rom(y0, y1, y2, y3, f), 0.03, 0.97);
}

// Perceptual Inferno/Turbo-inspired colormap ramp (zero LUT texture needed).
fn colormap_ramp(t_in: f32) -> vec3<f32> {
    let t = clamp(t_in, 0.0, 1.0);
    if (industrial()) {
        // Oxide, shared with the chart studio's heatmap.
        let c0 = vec3<f32>(10.0, 13.0, 15.0) / 255.0;
        let c1 = vec3<f32>(56.0, 63.0, 65.0) / 255.0;
        let c2 = vec3<f32>(136.0, 74.0, 53.0) / 255.0;
        let c3 = vec3<f32>(255.0, 113.0, 61.0) / 255.0;
        let c4 = vec3<f32>(251.0, 234.0, 194.0) / 255.0;
        if (t < 0.25) { return mix(c0, c1, t * 4.0); }
        if (t < 0.50) { return mix(c1, c2, t * 4.0 - 1.0); }
        if (t < 0.75) { return mix(c2, c3, t * 4.0 - 2.0); }
        return mix(c3, c4, t * 4.0 - 3.0);
    }
    let c0 = vec3<f32>(0.04, 0.05, 0.16);
    let c1 = vec3<f32>(0.10, 0.24, 0.56);
    let c2 = vec3<f32>(0.06, 0.62, 0.72);
    let c3 = vec3<f32>(0.36, 0.88, 0.48);
    let c4 = vec3<f32>(0.98, 0.78, 0.16);
    let c5 = vec3<f32>(0.96, 0.26, 0.34);
    if (t < 0.2) { return mix(c0, c1, t / 0.2); }
    if (t < 0.4) { return mix(c1, c2, (t - 0.2) / 0.2); }
    if (t < 0.6) { return mix(c2, c3, (t - 0.4) / 0.2); }
    if (t < 0.8) { return mix(c3, c4, (t - 0.6) / 0.2); }
    return mix(c4, c5, (t - 0.8) / 0.2);
}

fn linear_to_srgb(c: vec3<f32>) -> vec3<f32> {
    let x = max(c, vec3<f32>(0.0));
    let lo = x * 12.92;
    let hi = vec3<f32>(1.055) * pow(x, vec3<f32>(1.0 / 2.4)) - vec3<f32>(0.055);
    return select(hi, lo, x <= vec3<f32>(0.0031308));
}

fn draw_panel(col_in: vec3<f32>, px: vec2<f32>, mn: vec2<f32>, mx: vec2<f32>, r: f32, scale: f32) -> vec3<f32> {
    let c = (mn + mx) * 0.5;
    let h = (mx - mn) * 0.5;
    let d = sd_round_box(px - c, h, r);
    let fill = 1.0 - smoothstep(-0.8 * scale, 0.8 * scale, d);
    let edge = 1.0 - smoothstep(0.0, 1.15 * scale, abs(d));
    var col = mix(col_in, select(u.bg_color.rgb * 1.38 + vec3<f32>(0.008, 0.012, 0.020), u.area_bot.rgb, industrial()), fill);
    col = mix(col, u.frame_color.rgb, edge * 0.68);
    return col;
}

fn eval_chart(px: vec2<f32>) -> vec4<f32> {
    let res = max(u.viewport.xy, vec2<f32>(1.0, 1.0));
    let scale = max(u.frame_color.w, 0.5);
    let aa = max(0.85 * scale, 0.75);
    let pad = vec2<f32>(0.045, 0.065) * res;

    var col = u.bg_color.rgb * (0.95 + 0.12 * (1.0 - px.y / res.y));

    // Top Panel: AA Spline Curve + Gradient Area Fill
    let sp_mn = vec2<f32>(pad.x, pad.y);
    let sp_mx = vec2<f32>(res.x - pad.x, res.y * 0.53);
    col = draw_panel(col, px, sp_mn, sp_mx, 14.0 * scale, scale);

    if (px.x >= sp_mn.x && px.x <= sp_mx.x && px.y >= sp_mn.y && px.y <= sp_mx.y) {
        let inset = vec2<f32>(20.0, 18.0) * scale;
        let p0 = sp_mn + inset;
        let p1 = sp_mx - inset;
        let pw = max(p1.x - p0.x, 1.0);
        let ph = max(p1.y - p0.y, 1.0);
        let lx = (px.x - p0.x) / pw;
        let ly = 1.0 - (px.y - p0.y) / ph;

        // Hairline grid lines.
        let gy = abs(fract(ly * 4.0) - 0.5) * ph * 0.25;
        let gx = abs(fract(lx * 8.0) - 0.5) * pw * 0.125;
        let grid_line = max(
            1.0 - smoothstep(0.3 * scale, 1.1 * scale, gy),
            1.0 - smoothstep(0.3 * scale, 1.1 * scale, gx) * 0.55
        );
        if (lx >= 0.0 && lx <= 1.0 && ly >= 0.0 && ly <= 1.0) {
            col += select(vec3<f32>(0.34, 0.45, 0.62), u.bar_low.rgb, industrial()) * grid_line * u.bg_color.w;
        }

        let curve_y_norm = eval_spline_y(lx);
        let curve_py = p1.y - curve_y_norm * ph;

        // Smooth gradient area fill under curve.
        if (lx >= 0.0 && lx <= 1.0 && px.y <= p1.y) {
            let under_mask = smoothstep(-aa, aa * 1.4, px.y - curve_py);
            let h_frac = clamp((p1.y - px.y) / max(p1.y - curve_py, 1.0), 0.0, 1.0);
            let area_col = mix(u.area_bot.rgb, u.area_top.rgb, h_frac * h_frac);
            let area_a = mix(u.area_bot.w, u.area_top.w, h_frac) * under_mask;
            col = mix(col, area_col, clamp(area_a, 0.0, 0.85));
        }

        // Exact AA distance to spline via 5-sample local chord minimization (handles steep slopes cleanly).
        var min_d = 1e6;
        let dt = 0.012;
        for (var k: i32 = -2; k <= 2; k = k + 1) {
            let t0 = clamp(lx + f32(k) * dt, 0.0, 1.0);
            let t1 = clamp(t0 + dt, 0.0, 1.0);
            let a_pt = vec2<f32>(p0.x + t0 * pw, p1.y - eval_spline_y(t0) * ph);
            let b_pt = vec2<f32>(p0.x + t1 * pw, p1.y - eval_spline_y(t1) * ph);
            min_d = min(min_d, sd_seg(px, a_pt, b_pt));
        }
        let stroke_r = max(u.curve_color.w * scale * 0.5, select(1.1, 0.6, industrial()));
        let halo = exp(-min_d / (7.5 * scale)) * u.crosshair.z * 0.42;
        let stroke = 1.0 - smoothstep(stroke_r - aa * 0.55, stroke_r + aa * 0.75, min_d);
        col += u.curve_color.rgb * halo;
        col = mix(col, mix(u.curve_color.rgb, vec3<f32>(0.96, 0.99, 1.0), select(0.25, 0.0, industrial())), stroke);

        // Crosshair vertical guide & glowing vertex marker dots.
        let ch_x = p0.x + clamp(u.crosshair.x, 0.0, 1.0) * pw;
        let ch_y = p1.y - eval_spline_y(u.crosshair.x) * ph;
        let ch_line = (1.0 - smoothstep(0.0, 1.1 * scale, abs(px.x - ch_x))) * step(p0.y, px.y) * step(px.y, p1.y);
        col += u.curve_color.rgb * ch_line * 0.28;

        if (u.crosshair.y > 0.5) {
            for (var i: i32 = 0; i < 12; i = i + 1) {
                let vx = p0.x + (f32(i) / 11.0) * pw;
                let vy = p1.y - get_spline_pt(i) * ph;
                let dv = length(px - vec2<f32>(vx, vy)) - 3.6 * scale;
                let vm = 1.0 - smoothstep(-aa * 0.5, aa * 0.7, dv);
                col = mix(col, vec3<f32>(0.06, 0.09, 0.14), vm);
                let vrim = 1.0 - smoothstep(0.0, 1.3 * scale, abs(dv));
                col += u.curve_color.rgb * vrim * 0.9;
            }
        }
        let d_focus = length(px - vec2<f32>(ch_x, ch_y));
        if (!industrial()) { col += u.curve_color.rgb * exp(-d_focus / (11.0 * scale)) * 0.75; }
        col = mix(col, vec3<f32>(1.0, 1.0, 1.0), 1.0 - smoothstep(2.8 * scale, 4.2 * scale, d_focus));
    }

    // Bottom-Left Panel: Rounded Bars with vertical gradient & specular cap
    let bar_mn = vec2<f32>(pad.x, res.y * 0.57);
    let bar_mx = vec2<f32>(res.x * 0.495, res.y - pad.y);
    col = draw_panel(col, px, bar_mn, bar_mx, 14.0 * scale, scale);

    if (px.x >= bar_mn.x && px.x <= bar_mx.x && px.y >= bar_mn.y && px.y <= bar_mx.y) {
        let b_in = vec2<f32>(18.0, 18.0) * scale;
        let bp0 = bar_mn + b_in;
        let bp1 = bar_mx - b_in;
        let bw = bp1.x - bp0.x;
        let bh = bp1.y - bp0.y;
        let slot_w = bw / 8.0;
        let act_bar = i32(floor(u.bar_high.w + 0.5));
        for (var i: i32 = 0; i < 8; i = i + 1) {
            let v = clamp(get_bar_val(i), 0.08, 0.98);
            let cx = bp0.x + (f32(i) + 0.5) * slot_w;
            let bar_h = v * bh;
            let cy = bp1.y - bar_h * 0.5;
            let hw = slot_w * 0.34;
            let hh = bar_h * 0.5;
            let r_b = min(u.bar_low.w * scale, hw * 0.92);
            let db = sd_round_box(px - vec2<f32>(cx, cy), vec2<f32>(hw, hh), r_b);
            let bm = 1.0 - smoothstep(-aa, aa, db);
            let is_act = (i == act_bar);
            let yf = clamp((bp1.y - px.y) / max(bar_h, 1.0), 0.0, 1.0);
            var bcol = mix(u.bar_low.rgb, u.bar_high.rgb, yf);
            if (is_act) {
                if (industrial()) {
                    bcol = u.curve_color.rgb;
                } else {
                    bcol = mix(bcol, vec3<f32>(0.96, 0.72, 0.28), 0.58);
                    col += vec3<f32>(0.96, 0.68, 0.24) * exp(-max(db, 0.0) / (9.0 * scale)) * 0.30;
                }
            }
            let cap_rim = exp(-max(-db, 0.0) / (2.5 * scale)) * smoothstep(0.65, 1.0, yf);
            if (!industrial()) { bcol += vec3<f32>(0.92, 0.97, 1.0) * cap_rim * 0.36; }
            col = mix(col, bcol, bm);
        }
    }

    // Bottom-Right Panel: Heatmap Colormap Ramp + 8x4 Rounded Matrix
    let hm_mn = vec2<f32>(res.x * 0.515, res.y * 0.57);
    let hm_mx = vec2<f32>(res.x - pad.x, res.y - pad.y);
    col = draw_panel(col, px, hm_mn, hm_mx, 14.0 * scale, scale);

    if (px.x >= hm_mn.x && px.x <= hm_mx.x && px.y >= hm_mn.y && px.y <= hm_mx.y) {
        let h_in = vec2<f32>(18.0, 16.0) * scale;
        let hp0 = hm_mn + h_in;
        let hp1 = hm_mx - h_in;
        let ramp_h = 18.0 * scale;
        let ramp_cy = hp1.y - ramp_h * 0.5;
        let hw_ramp = (hp1.x - hp0.x) * 0.5;
        let d_ramp = sd_round_box(px - vec2<f32>((hp0.x + hp1.x) * 0.5, ramp_cy), vec2<f32>(hw_ramp, ramp_h * 0.5), 7.0 * scale);
        let rm = 1.0 - smoothstep(-aa, aa, d_ramp);
        if (rm > 0.001) {
            let rt = clamp((px.x - hp0.x) / max(hp1.x - hp0.x, 1.0), 0.0, 1.0);
            col = mix(col, colormap_ramp(rt), rm);
        }
        let r_rim = 1.0 - smoothstep(0.0, 1.0 * scale, abs(d_ramp));
        if (!industrial()) { col += vec3<f32>(0.85, 0.90, 1.0) * r_rim * 0.22; }

        // 8 x 4 heatmap matrix above the continuous ramp.
        let mat_mx_y = hp1.y - ramp_h - 14.0 * scale;
        let mw = hp1.x - hp0.x;
        let mh = max(mat_mx_y - hp0.y, 1.0);
        let cw = mw / 8.0;
        let ch = mh / 4.0;
        let phase = u.heat_cfg.z;
        for (var ry: i32 = 0; ry < 4; ry = ry + 1) {
            for (var cx_i: i32 = 0; cx_i < 8; cx_i = cx_i + 1) {
                let c_pos = vec2<f32>(hp0.x + (f32(cx_i) + 0.5) * cw, hp0.y + (f32(ry) + 0.5) * ch);
                let cell_half = vec2<f32>(cw * 0.42, ch * 0.40);
                let dc = sd_round_box(px - c_pos, cell_half, 5.0 * scale);
                if (dc < 2.0 * scale) {
                    let cm = 1.0 - smoothstep(-aa, aa, dc);
                    let fx = f32(cx_i) / 7.0;
                    let fy = f32(ry) / 3.0;
                    let wave = 0.5 + 0.34 * sin(fx * 4.4 + phase) * cos(fy * 3.1 - phase * 0.7)
                        + 0.22 * sin((fx + fy) * 5.2 - phase * 0.4);
                    let val = clamp(wave * u.heat_cfg.w, 0.04, 0.99);
                    let cell_col = colormap_ramp(val);
                    let cell_rim = 1.0 - smoothstep(0.0, 0.9 * scale, abs(dc));
                    col = mix(col, cell_col, cm * 0.96);
                    if (!industrial()) { col += vec3<f32>(1.0, 1.0, 1.0) * cell_rim * 0.14; }
                }
            }
        }
    }

    // Industrial tokens are already in display space.
    if (industrial()) { return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0); }
    let expo = max(u.crosshair.w, 0.6);
    let mapped = linear_to_srgb(col * expo / (col * expo + vec3<f32>(1.0)));
    let dith = (hash21(px) - 0.5) / 255.0;
    return vec4<f32>(clamp(mapped + vec3<f32>(dith), vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}

@compute @workgroup_size(16, 16, 1)
fn chart_primitives_render(@builtin(global_invocation_id) gid: vec3<u32>) {
    let w = u32(u.viewport.x);
    let h = u32(u.viewport.y);
    if (gid.x >= w || gid.y >= h) {
        return;
    }
    let rgba = eval_chart(vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5));
    let r = u32(clamp(rgba.r, 0.0, 1.0) * 255.0 + 0.5);
    let g = u32(clamp(rgba.g, 0.0, 1.0) * 255.0 + 0.5);
    let b = u32(clamp(rgba.b, 0.0, 1.0) * 255.0 + 0.5);
    let packed_rgba = (255u << 24u) | (b << 16u) | (g << 8u) | r;
    let packed_bgra = (255u << 24u) | (r << 16u) | (g << 8u) | b;
    out_pixels[gid.y * w + gid.x] = select(packed_rgba, packed_bgra, u.viewport.w > 0.5);
}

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
    return eval_chart(in.uv * u.viewport.xy);
}
