struct DockPaneUniforms {
    viewport: vec4<f32>,
    splits: vec4<f32>,
    chrome: vec4<f32>,
    pointer_cfg: vec4<f32>,
    tabs_cfg: vec4<f32>,
    bg_color: vec4<f32>,
    pane_bg: vec4<f32>,
    header_bg: vec4<f32>,
    border_rgba: vec4<f32>,
    accent_rgba: vec4<f32>,
    accent_b: vec4<f32>,
    warn_rgba: vec4<f32>,
    compass_cfg: vec4<f32>,
    gutter_cfg: vec4<f32>,
    grade_cfg: vec4<f32>,
    reserved: vec4<f32>,    // z: edge_mode
};

@group(0) @binding(0) var<uniform> u: DockPaneUniforms;
@group(0) @binding(1) var<storage, read_write> out_pixels: array<u32>;

fn hash21(p_in: vec2<f32>) -> f32 {
    var p = fract(p_in * vec2<f32>(127.1, 311.7));
    p += dot(p, p + vec2<f32>(34.5, 34.5));
    return fract(p.x * p.y);
}

// 0 and 1 preserve the original inputs. Positive modes use the industrial
// material. 2 = square, 3 = opposing chamfers, 4 = rounded. Negative
// modes change the silhouette only, retaining the classic material.
fn industrial() -> bool { return u.reserved.z >= 2.0; }

fn sd_box(p: vec2<f32>, b: vec2<f32>, r_in: f32) -> f32 {
    let edge_mode = abs(u.reserved.z);
    if (edge_mode >= 2.0 && edge_mode < 3.5) {
        let q0 = abs(p) - b;
        let edge = max(q0.x, q0.y);
        if (edge_mode < 2.5) { return edge; }
        let cut = min(max(0.0, r_in * 0.65), min(b.x, b.y) * 0.62);
        return max(edge, (abs(p.x - p.y) - b.x - b.y + cut) * 0.70710678);
    }
    let r = min(r_in, min(b.x, b.y) * 0.95);
    let q = abs(p) - max(b - vec2<f32>(r, r), vec2<f32>(0.0, 0.0));
    return length(max(q, vec2<f32>(0.0, 0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
    let pa = p - a;
    let ba = b - a;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
    return length(pa - ba * h);
}

fn linear_to_srgb(c: vec3<f32>) -> vec3<f32> {
    let x = max(c, vec3<f32>(0.0, 0.0, 0.0));
    let lo = x * 12.92;
    let hi = vec3<f32>(1.055, 1.055, 1.055) * pow(x, vec3<f32>(1.0 / 2.4, 1.0 / 2.4, 1.0 / 2.4)) - vec3<f32>(0.055, 0.055, 0.055);
    return select(hi, lo, x <= vec3<f32>(0.0031308, 0.0031308, 0.0031308));
}

fn draw_tab_strip(
    col_in: vec3<f32>,
    px: vec2<f32>,
    x0: f32,
    y0: f32,
    pw: f32,
    th: f32,
    tab_count: i32,
    active_tab: i32,
    is_active_pane: bool,
    scale: f32,
    aa: f32,
) -> vec3<f32> {
    var col = col_in;
    let tab_bar_d = sd_box(px - vec2<f32>(x0 + pw * 0.5, y0 + th * 0.5), vec2<f32>(pw * 0.5, th * 0.5), 0.0);
    let in_bar = 1.0 - smoothstep(-aa, aa, tab_bar_d);
    if (in_bar < 0.001) {
        return col;
    }
    col = mix(col, u.header_bg.rgb, in_bar);

    let tab_w = min(pw / max(f32(tab_count), 1.0), 124.0 * scale);
    for (var i: i32 = 0; i < 4; i = i + 1) {
        if (i < tab_count) {
            let tx0 = x0 + f32(i) * tab_w;
            let tc = vec2<f32>(tx0 + tab_w * 0.5, y0 + th * 0.5);
            let is_act = (i == active_tab);
            let td = sd_box(px - tc, vec2<f32>(tab_w * 0.5 - 1.0 * scale, th * 0.5), 0.0);
            let tmask = 1.0 - smoothstep(-aa, aa, td);
            if (is_act) {
                let fill = select(u.pane_bg.rgb * 1.12, u.pane_bg.rgb * 1.24, is_active_pane);
                col = mix(col, fill, tmask);
                let top_d = sd_box(px - vec2<f32>(tc.x, y0 + 1.5 * scale), vec2<f32>(tab_w * 0.5 - 2.0 * scale, 1.5 * scale), 0.0);
                let top_m = 1.0 - smoothstep(-aa, aa, top_d);
                let accent = select(u.border_rgba.rgb * 1.4, u.accent_rgba.rgb, is_active_pane);
                col = mix(col, accent, top_m);
            }
            // Tab separator hairline
            let sep_d = abs(px.x - (tx0 + tab_w));
            let sep_m = (1.0 - smoothstep(0.0, 1.0 * scale, sep_d)) * in_bar;
            col = mix(col, u.border_rgba.rgb, sep_m * 0.55);

            // Title bar skeleton pill
            let lbl_w = tab_w * (0.24 + f32((i * 7 + 3) % 5) * 0.03);
            let lbl_c = vec2<f32>(tx0 + 18.0 * scale + lbl_w, tc.y);
            let lbl_d = sd_box(px - lbl_c, vec2<f32>(lbl_w, 3.0 * scale), 2.0 * scale);
            let lbl_m = 1.0 - smoothstep(-aa * 0.6, aa * 0.6, lbl_d);
            let lbl_col = select(vec3<f32>(0.44, 0.50, 0.62), vec3<f32>(0.88, 0.93, 1.0), is_act);
            col = mix(col, lbl_col, lbl_m * select(0.55, 0.92, is_act));

            // Dirty dot or file type dot
            let dot_p = vec2<f32>(tx0 + 10.0 * scale, tc.y);
            let dot_d = select(length(px - dot_p) - 2.6 * scale, sd_box(px - dot_p, vec2<f32>(2.4 * scale), 0.0), industrial());
            let dot_m = 1.0 - smoothstep(-aa * 0.6, aa * 0.6, dot_d);
            let dot_col = select(u.accent_b.rgb, u.warn_rgba.rgb, i == 1);
            col = mix(col, dot_col, dot_m * select(0.65, 1.0, is_act || i == 1));

            // Close 'x' glyph on active tab
            if (is_act) {
                let xc = vec2<f32>(tx0 + tab_w - 11.0 * scale, tc.y);
                let xs = 2.8 * scale;
                let dx = min(
                    sd_seg(px, xc + vec2<f32>(-xs, -xs), xc + vec2<f32>(xs, xs)),
                    sd_seg(px, xc + vec2<f32>(-xs, xs), xc + vec2<f32>(xs, -xs)),
                );
                let xm = 1.0 - smoothstep(0.6 * scale, 1.4 * scale, dx);
                col = mix(col, vec3<f32>(0.62, 0.70, 0.84), xm * 0.85);
            }
        }
    }

    // Bottom hairline divider under tab bar
    let bot_d = abs(px.y - (y0 + th));
    let bot_m = (1.0 - smoothstep(0.0, 1.0 * scale, bot_d)) * in_bar;
    col = mix(col, u.border_rgba.rgb, bot_m * 0.85);
    return col;
}

fn eval_dock_pane(px: vec2<f32>) -> vec4<f32> {
    let res = max(u.viewport.xy, vec2<f32>(1.0, 1.0));
    let scale = max(u.reserved.x, 0.5);
    let aa = max(0.85 * scale, 0.75);
    let t = u.viewport.z;

    let top_h = u.chrome.x * scale;
    let bot_h = u.chrome.y * scale;
    let tab_h = u.chrome.z * scale;
    let gut_w = max(u.chrome.w * scale, 4.0 * scale);

    var col = u.bg_color.rgb;

    // Top studio chrome bar
    if (px.y < top_h) {
        col = u.header_bg.rgb * 0.96;
        if (industrial()) {
            // Studio mark.
            let mark = px / scale - vec2<f32>(23.0, top_h * 0.5 / scale);
            let stroke = abs(abs(mark.x + mark.y * 0.38) - 4.7);
            let sd = max(stroke - 2.8, abs(mark.y) - 7.0);
            col = mix(col, vec3<f32>(0.95, 0.95, 0.92), 1.0 - smoothstep(-0.6, 0.6, sd));
        } else {
            // Window traffic lights
            for (var k: i32 = 0; k < 3; k = k + 1) {
                let lp = vec2<f32>((14.0 + f32(k) * 14.0) * scale, top_h * 0.5);
                let ld = length(px - lp) - 4.0 * scale;
                let lm = 1.0 - smoothstep(-aa * 0.6, aa * 0.6, ld);
                let lc = select(
                    select(vec3<f32>(0.24, 0.82, 0.44), vec3<f32>(0.96, 0.74, 0.22), k == 1),
                    vec3<f32>(0.98, 0.36, 0.34),
                    k == 0,
                );
                col = mix(col, lc, lm);
            }
        }
        // Workspace pill centered
        let pill_d = sd_box(px - vec2<f32>(res.x * 0.5, top_h * 0.5), vec2<f32>(88.0 * scale, 8.0 * scale), 6.0 * scale);
        let pill_m = 1.0 - smoothstep(-aa, aa, pill_d);
        let pill_rim = 1.0 - smoothstep(0.0, 1.0 * scale, abs(pill_d));
        col = mix(col, u.pane_bg.rgb * 1.15, pill_m);
        col = mix(col, u.border_rgba.rgb, pill_rim * 0.75);
        // Active dot inside workspace pill
        let wp_d = select(length(px - vec2<f32>(res.x * 0.5 - 68.0 * scale, top_h * 0.5)) - 2.6 * scale, sd_box(px - vec2<f32>(res.x * 0.5 - 68.0 * scale, top_h * 0.5), vec2<f32>(2.6 * scale), 0.0), industrial());
        col = mix(col, u.accent_rgba.rgb, 1.0 - smoothstep(-aa * 0.6, aa * 0.6, wp_d));
        // Hairline under top bar
        let h_m = 1.0 - smoothstep(0.0, 1.0 * scale, abs(px.y - top_h));
        col = mix(col, u.border_rgba.rgb, h_m);
    }

    // Bottom status bar
    if (px.y > res.y - bot_h) {
        col = select(mix(u.header_bg.rgb * 0.88, u.accent_rgba.rgb * 0.14, 0.22), u.pane_bg.rgb, industrial());
        let h_m = 1.0 - smoothstep(0.0, 1.0 * scale, abs(px.y - (res.y - bot_h)));
        col = mix(col, u.border_rgba.rgb, h_m);
        // Left branch badge + right FPS meter bar
        let br_d = sd_box(px - vec2<f32>(48.0 * scale, res.y - bot_h * 0.5), vec2<f32>(34.0 * scale, 4.0 * scale), 3.0 * scale);
        col = mix(col, select(u.accent_rgba.rgb, u.accent_b.rgb, industrial()), (1.0 - smoothstep(-aa, aa, br_d)) * 0.72);
        let st_d = sd_box(px - vec2<f32>(res.x - 56.0 * scale, res.y - bot_h * 0.5), vec2<f32>(40.0 * scale, 4.0 * scale), 3.0 * scale);
        col = mix(col, u.accent_b.rgb, (1.0 - smoothstep(-aa, aa, st_d)) * 0.65);
    }

    // Workspace content region
    let work_y0 = top_h;
    let work_y1 = res.y - bot_h;
    let work_h = max(work_y1 - work_y0, 1.0);
    let split_l = clamp(u.splits.x, 0.14, 0.36) * res.x;
    let split_r = clamp(u.splits.y, 0.62, 0.88) * res.x;
    let split_y = work_y0 + clamp(u.splits.z, 0.35, 0.82) * work_h;
    let split_c = split_l + clamp(u.splits.w, 0.25, 0.75) * max(split_r - split_l, 1.0);

    if (px.y >= work_y0 && px.y <= work_y1) {
        // Left Explorer pane
        let l_w = max(split_l - gut_w * 0.5, 1.0);
        if (px.x < l_w) {
            col = u.pane_bg.rgb * 0.92;
            col = draw_tab_strip(col, px, 0.0, work_y0, l_w, tab_h, 2, 0, false, scale, aa);
            if (px.y > work_y0 + tab_h) {
                for (var r: i32 = 0; r < 11; r = r + 1) {
                    let ry = work_y0 + tab_h + (16.0 + f32(r) * 18.0) * scale;
                    if (ry < work_y1 - 8.0 * scale) {
                        let is_sel = (r == 3);
                        if (is_sel) {
                            let row_d = sd_box(px - vec2<f32>(l_w * 0.5, ry), vec2<f32>(l_w * 0.5 - 4.0 * scale, 7.5 * scale), 3.5 * scale);
                            col = mix(col, select(u.accent_rgba.rgb * 0.25, u.header_bg.rgb, industrial()), (1.0 - smoothstep(-aa, aa, row_d)) * 0.9);
                        }
                        let indent = select(select(1.0, 2.0, r == 3 || r == 4 || r == 7), 0.0, r == 0 || r == 5);
                        let ix = (14.0 + indent * 12.0) * scale;
                        let icon_d = sd_box(px - vec2<f32>(ix, ry), vec2<f32>(3.0 * scale, 3.0 * scale), 1.0 * scale);
                        let icon_col = select(u.accent_b.rgb, u.accent_rgba.rgb, is_sel);
                        col = mix(col, icon_col, (1.0 - smoothstep(-aa * 0.6, aa * 0.6, icon_d)) * 0.72);
                        let bar_w = min(l_w * (0.24 + f32((r * 5 + 2) % 4) * 0.07), max(l_w - ix - 16.0 * scale, 8.0 * scale));
                        let bar_d = sd_box(px - vec2<f32>(ix + 10.0 * scale + bar_w * 0.5, ry), vec2<f32>(bar_w * 0.5, 2.5 * scale), 2.0 * scale);
                        let bar_col = select(vec3<f32>(0.42, 0.50, 0.64), vec3<f32>(0.90, 0.95, 1.0), is_sel);
                        col = mix(col, bar_col, (1.0 - smoothstep(-aa * 0.6, aa * 0.6, bar_d)) * select(0.55, 0.95, is_sel));
                    }
                }
            }
        }

        // Center-top Editor pane (active pane)
        let c_x0 = split_l + gut_w * 0.5;
        let c_w = max((split_r - gut_w * 0.5) - c_x0, 1.0);
        let ct_h = max((split_y - gut_w * 0.5) - work_y0, 1.0);
        if (px.x >= c_x0 && px.x < c_x0 + c_w && px.y < work_y0 + ct_h) {
            col = u.pane_bg.rgb;
            col = draw_tab_strip(col, px, c_x0, work_y0, c_w, tab_h, 3, 1, true, scale, aa);
            if (px.y > work_y0 + tab_h) {
                let gutter_x = c_x0 + 30.0 * scale;
                let gm = 1.0 - smoothstep(0.0, 1.0 * scale, abs(px.x - gutter_x));
                col = mix(col, u.border_rgba.rgb, gm * 0.32);
                // Active line highlight
                let act_y = work_y0 + tab_h + 64.0 * scale;
                if (abs(px.y - act_y) < 7.5 * scale) {
                    col = mix(col, select(u.accent_rgba.rgb * 0.14, u.header_bg.rgb, industrial()), 0.45);
                }
                // Syntax-highlighted code lines
                for (var ln: i32 = 0; ln < 9; ln = ln + 1) {
                    let ly = work_y0 + tab_h + (16.0 + f32(ln) * 16.0) * scale;
                    if (ly < work_y0 + ct_h - 8.0 * scale) {
                        let lnum_d = sd_box(px - vec2<f32>(c_x0 + 15.0 * scale, ly), vec2<f32>(5.5 * scale, 2.0 * scale), 1.5 * scale);
                        col = mix(col, vec3<f32>(0.34, 0.40, 0.52), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, lnum_d)) * 0.7);
                        let ind = select(select(2.0, 1.0, ln == 1 || ln == 4 || ln == 7), 0.0, ln == 0 || ln == 8) * 14.0 * scale;
                        let tok_x0 = gutter_x + 12.0 * scale + ind;
                        let kw_w = (16.0 + f32((ln * 3) % 4) * 6.0) * scale;
                        let kw_d = sd_box(px - vec2<f32>(tok_x0 + kw_w * 0.5, ly), vec2<f32>(kw_w * 0.5, 2.4 * scale), 1.8 * scale);
                        let kw_col = select(select(u.accent_b.rgb, u.accent_rgba.rgb, (ln % 2) == 0), select(u.accent_b.rgb, vec3<f32>(0.61, 0.84, 0.70), (ln % 2) == 0), industrial());
                        col = mix(col, kw_col, (1.0 - smoothstep(-aa * 0.6, aa * 0.6, kw_d)) * 0.82);
                        let rest_w = min((48.0 + f32((ln * 17 + 5) % 7) * 18.0) * scale, max(c_x0 + c_w - tok_x0 - kw_w - 22.0 * scale, 10.0 * scale));
                        let rd = sd_box(px - vec2<f32>(tok_x0 + kw_w + 8.0 * scale + rest_w * 0.5, ly), vec2<f32>(rest_w * 0.5, 2.4 * scale), 1.8 * scale);
                        let rcol = select(vec3<f32>(0.58, 0.68, 0.82), u.warn_rgba.rgb, ln == 3);
                        col = mix(col, rcol, (1.0 - smoothstep(-aa * 0.6, aa * 0.6, rd)) * 0.72);
                    }
                }
            }
            // Active pane border glow
            let p_d = sd_box(px - vec2<f32>(c_x0 + c_w * 0.5, work_y0 + ct_h * 0.5), vec2<f32>(c_w * 0.5, ct_h * 0.5), 0.0);
            let p_rim = 1.0 - smoothstep(0.0, 1.8 * scale, abs(p_d));
            if (!industrial()) { col = mix(col, u.accent_rgba.rgb, p_rim * 0.82); }
        }

        // Bottom-left Console pane
        let cb_y0 = split_y + gut_w * 0.5;
        let cb_h = max(work_y1 - cb_y0, 1.0);
        let bl_w = max((split_c - gut_w * 0.5) - c_x0, 1.0);
        if (px.x >= c_x0 && px.x < c_x0 + bl_w && px.y >= cb_y0) {
            col = u.pane_bg.rgb * 0.88;
            col = draw_tab_strip(col, px, c_x0, cb_y0, bl_w, tab_h, 2, 0, false, scale, aa);
            for (var ln: i32 = 0; ln < 5; ln = ln + 1) {
                let ly = cb_y0 + tab_h + (14.0 + f32(ln) * 14.0) * scale;
                if (ly < work_y1 - 6.0 * scale) {
                    let b_d = sd_box(px - vec2<f32>(c_x0 + 16.0 * scale, ly), vec2<f32>(3.0 * scale, 3.0 * scale), 1.5 * scale);
                    let b_col = select(select(vec3<f32>(0.24, 0.86, 0.54), vec3<f32>(0.61, 0.84, 0.70), industrial()), u.warn_rgba.rgb, ln == 2);
                    col = mix(col, b_col, 1.0 - smoothstep(-aa * 0.6, aa * 0.6, b_d));
                    let lw = min((52.0 + f32((ln * 11) % 5) * 16.0) * scale, max(bl_w - 38.0 * scale, 8.0 * scale));
                    let ld = sd_box(px - vec2<f32>(c_x0 + 26.0 * scale + lw * 0.5, ly), vec2<f32>(lw * 0.5, 2.2 * scale), 1.5 * scale);
                    col = mix(col, vec3<f32>(0.54, 0.62, 0.74), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, ld)) * 0.68);
                }
            }
        }

        // Bottom-right Profiler mini-bars pane
        let br_x0 = split_c + gut_w * 0.5;
        let br_w = max((split_r - gut_w * 0.5) - br_x0, 1.0);
        if (px.x >= br_x0 && px.x < br_x0 + br_w && px.y >= cb_y0) {
            col = u.pane_bg.rgb * 0.90;
            col = draw_tab_strip(col, px, br_x0, cb_y0, br_w, tab_h, 2, 1, false, scale, aa);
            let inner_h = max(cb_h - tab_h - 14.0 * scale, 10.0 * scale);
            let bar_step = max(br_w - 16.0 * scale, 10.0 * scale) / 14.0;
            for (var b: i32 = 0; b < 14; b = b + 1) {
                let bh = inner_h * (0.28 + 0.56 * (0.5 + 0.5 * sin(f32(b) * 0.9 + t * 1.4)));
                let bx = br_x0 + 8.0 * scale + (f32(b) + 0.5) * bar_step;
                let by = work_y1 - 8.0 * scale - bh * 0.5;
                let bd = sd_box(px - vec2<f32>(bx, by), vec2<f32>(bar_step * 0.34, bh * 0.5), 1.5 * scale);
                let bc = select(mix(u.accent_rgba.rgb, u.accent_b.rgb, f32(b) / 13.0), select(u.accent_b.rgb * 0.8, u.accent_rgba.rgb, b == 9), industrial());
                col = mix(col, bc, (1.0 - smoothstep(-aa * 0.6, aa * 0.6, bd)) * 0.85);
            }
        }

        // Right Inspector / Preview pane
        let r_x0 = split_r + gut_w * 0.5;
        let r_w = max(res.x - r_x0, 1.0);
        if (px.x >= r_x0) {
            col = u.pane_bg.rgb * 0.94;
            col = draw_tab_strip(col, px, r_x0, work_y0, r_w, tab_h, 2, 0, false, scale, aa);
            // Embedded shader preview swatch orb
            let pv_c = vec2<f32>(r_x0 + r_w * 0.5, work_y0 + tab_h + 68.0 * scale);
            let pv_r = min(r_w * 0.34, 48.0 * scale);
            let pv_d = sd_box(px - pv_c, vec2<f32>(r_w * 0.42, 48.0 * scale), 8.0 * scale);
            let pv_m = 1.0 - smoothstep(-aa, aa, pv_d);
            if (pv_m > 0.001) {
                if (industrial()) {
                    // The inspector samples a signal trace in the preview well.
                    let local = (px - pv_c) / max(pv_r, 1.0);
                    let phase = local.x * 4.4 + t * 1.4;
                    let trace = (0.32 * sin(phase) + 0.10 * cos(phase * 2.8)) * cos(local.x * 0.84);
                    let line = 1.0 - smoothstep(0.2, 1.7, abs(local.y - trace) * pv_r);
                    let center = 1.0 - smoothstep(0.0, 1.0, abs(local.y * pv_r));
                    let bed = mix(u.bg_color.rgb, u.border_rgba.rgb, center);
                    col = mix(col, mix(bed, u.accent_rgba.rgb, line), pv_m);
                } else {
                    let d_orb = length(px - pv_c);
                    var pcol = vec3<f32>(0.05, 0.07, 0.12);
                    pcol += u.accent_rgba.rgb * exp(-d_orb / max(pv_r * 0.9, 1.0)) * 0.95;
                    pcol += u.accent_b.rgb * exp(-length(px - (pv_c + vec2<f32>(pv_r * 0.45, -pv_r * 0.3))) / max(pv_r * 0.6, 1.0)) * 0.72;
                    let ring = 1.0 - smoothstep(0.6 * scale, 2.0 * scale, abs(d_orb - pv_r * 0.62));
                    pcol += vec3<f32>(0.90, 0.97, 1.0) * ring * 0.55;
                    col = mix(col, pcol, pv_m);
                }
            }
            // Inspector key/value sliders
            for (var s: i32 = 0; s < 4; s = s + 1) {
                let sy = work_y0 + tab_h + (134.0 + f32(s) * 26.0) * scale;
                if (sy < work_y1 - 10.0 * scale) {
                    let lbl_d = sd_box(px - vec2<f32>(r_x0 + 34.0 * scale, sy), vec2<f32>(20.0 * scale, 2.5 * scale), 1.5 * scale);
                    col = mix(col, vec3<f32>(0.48, 0.56, 0.70), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, lbl_d)) * 0.8);
                    let trk_x0 = r_x0 + 62.0 * scale;
                    let trk_w = max(r_w - 76.0 * scale, 20.0 * scale);
                    let trk_d = sd_box(px - vec2<f32>(trk_x0 + trk_w * 0.5, sy), vec2<f32>(trk_w * 0.5, 2.5 * scale), 2.5 * scale);
                    col = mix(col, vec3<f32>(0.16, 0.20, 0.30), 1.0 - smoothstep(-aa * 0.6, aa * 0.6, trk_d));
                    let frac = 0.25 + 0.62 * (0.5 + 0.5 * sin(f32(s) * 1.7 + 0.6));
                    let fill_d = sd_box(px - vec2<f32>(trk_x0 + trk_w * frac * 0.5, sy), vec2<f32>(trk_w * frac * 0.5, 2.5 * scale), 2.5 * scale);
                    col = mix(col, select(u.accent_rgba.rgb, u.accent_b.rgb, s == 2 || industrial()), 1.0 - smoothstep(-aa * 0.6, aa * 0.6, fill_d));
                }
            }
        }

        // Split gutters with grip pills & hover highlight
        let hover_idx = i32(floor(u.gutter_cfg.x + 0.5));
        let gl_d = abs(px.x - split_l) - gut_w * 0.5;
        let gr_d = abs(px.x - split_r) - gut_w * 0.5;
        let gy_d = select(abs(px.y - split_y) - gut_w * 0.5, 1e4, px.x < split_l || px.x > split_r);
        let gc_d = select(abs(px.x - split_c) - gut_w * 0.5, 1e4, px.y < split_y);

        let g_col = u.bg_color.rgb * 0.6;
        if (gl_d < 0.5) {
            col = mix(col, select(g_col, u.accent_rgba.rgb * 0.85, hover_idx == 1), 1.0 - smoothstep(-aa, aa, gl_d));
            let pill = sd_box(px - vec2<f32>(split_l, (work_y0 + work_y1) * 0.5), vec2<f32>(1.5 * scale, 18.0 * scale), 1.5 * scale);
            col = mix(col, vec3<f32>(0.65, 0.78, 0.96), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, pill)) * select(0.45, 1.0, hover_idx == 1));
        }
        if (gr_d < 0.5) {
            col = mix(col, select(g_col, u.accent_rgba.rgb * 0.85, hover_idx == 2), 1.0 - smoothstep(-aa, aa, gr_d));
            let pill = sd_box(px - vec2<f32>(split_r, (work_y0 + work_y1) * 0.5), vec2<f32>(1.5 * scale, 18.0 * scale), 1.5 * scale);
            col = mix(col, vec3<f32>(0.65, 0.78, 0.96), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, pill)) * select(0.45, 1.0, hover_idx == 2));
        }
        if (gy_d < 0.5) {
            col = mix(col, select(g_col, u.accent_rgba.rgb * 0.85, hover_idx == 3), 1.0 - smoothstep(-aa, aa, gy_d));
            let pill = sd_box(px - vec2<f32>((split_l + split_r) * 0.5, split_y), vec2<f32>(18.0 * scale, 1.5 * scale), 1.5 * scale);
            col = mix(col, vec3<f32>(0.65, 0.78, 0.96), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, pill)) * select(0.45, 1.0, hover_idx == 3));
        }
        if (gc_d < 0.5) {
            col = mix(col, select(g_col, u.accent_rgba.rgb * 0.85, hover_idx == 4), 1.0 - smoothstep(-aa, aa, gc_d));
            let pill = sd_box(px - vec2<f32>(split_c, (split_y + work_y1) * 0.5), vec2<f32>(1.5 * scale, 14.0 * scale), 1.5 * scale);
            col = mix(col, vec3<f32>(0.65, 0.78, 0.96), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, pill)) * select(0.45, 1.0, hover_idx == 4));
        }

        // Translucent 5-zone magnetic docking compass overlay inside active pane
        if (u.compass_cfg.x > 0.01) {
            let cc = vec2<f32>(c_x0 + c_w * 0.5, work_y0 + tab_h + (ct_h - tab_h) * 0.5);
            let step = 28.0 * scale;
            let active_zone = i32(floor(u.compass_cfg.y + 0.5));
            // Drop zone preview tint on active pane side
            if (active_zone == 2) {
                let dz_d = sd_box(px - vec2<f32>(c_x0 + c_w * 0.75, work_y0 + tab_h + (ct_h - tab_h) * 0.5), vec2<f32>(c_w * 0.24, (ct_h - tab_h) * 0.47), 6.0 * scale);
                let dz_m = 1.0 - smoothstep(-aa, aa, dz_d);
                let dz_r = 1.0 - smoothstep(0.0, 1.4 * scale, abs(dz_d));
                col = mix(col, u.accent_rgba.rgb, dz_m * select(0.16, 0.066, industrial()) * u.compass_cfg.x);
                col = mix(col, u.accent_rgba.rgb, dz_r * 0.85 * u.compass_cfg.x);
            }
            for (var z: i32 = 0; z < 5; z = z + 1) {
                var off = vec2<f32>(0.0, 0.0);
                if (z == 1) { off = vec2<f32>(-step, 0.0); }
                if (z == 2) { off = vec2<f32>(step, 0.0); }
                if (z == 3) { off = vec2<f32>(0.0, -step); }
                if (z == 4) { off = vec2<f32>(0.0, step); }
                let zd = sd_box(px - (cc + off), vec2<f32>(11.0 * scale, 11.0 * scale), 4.0 * scale);
                let zm = 1.0 - smoothstep(-aa, aa, zd);
                let zr = 1.0 - smoothstep(0.0, 1.2 * scale, abs(zd));
                let is_az = (z == active_zone);
                let zfill = select(select(vec3<f32>(0.07, 0.10, 0.16), u.accent_rgba.rgb * 0.55, is_az), select(u.header_bg.rgb, u.accent_rgba.rgb, is_az), industrial());
                let zedge = select(select(vec3<f32>(0.48, 0.62, 0.84), vec3<f32>(0.90, 0.98, 1.0), is_az), select(u.border_rgba.rgb, u.accent_rgba.rgb, is_az), industrial());
                col = mix(col, zfill, zm * 0.82 * u.compass_cfg.x);
                col = mix(col, zedge, zr * 0.90 * u.compass_cfg.x);
            }
        }
    }

    // Industrial tokens are already in display space.
    if (industrial()) { return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0); }
    let expo = max(u.grade_cfg.x, 0.5);
    let mapped = linear_to_srgb(col * expo / (col * expo + vec3<f32>(1.0, 1.0, 1.0)));
    let dith = (hash21(px) - 0.5) / 255.0;
    return vec4<f32>(clamp(mapped + vec3<f32>(dith, dith, dith), vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}

@compute @workgroup_size(16, 16, 1)
fn dock_pane_render(@builtin(global_invocation_id) gid: vec3<u32>) {
    let w = u32(u.viewport.x);
    let h = u32(u.viewport.y);
    if (gid.x >= w || gid.y >= h) {
        return;
    }
    let rgba = eval_dock_pane(vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5));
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
    return eval_dock_pane(in.uv * u.viewport.xy);
}
