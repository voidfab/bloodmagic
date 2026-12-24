// bm_wgsl / table_cell.wgsl — Zebra row, status badge, inline progress bar &
// 16-sample mini-sparkline cell primitive shader for bm_table.
// Uniform layout: 16 x vec4<f32> = 64 floats = 256 bytes.

struct TableCellUniforms {
    viewport: vec4<f32>,     // x: width, y: height, z: time_s, w: pack_bgra
    spark_0: vec4<f32>,      // samples 0..3 (norm 0..1)
    spark_1: vec4<f32>,      // samples 4..7 (norm 0..1)
    spark_2: vec4<f32>,      // samples 8..11 (norm 0..1)
    spark_3: vec4<f32>,      // samples 12..15 (norm 0..1)
    progress_a: vec4<f32>,   // progress values rows 0..3
    progress_b: vec4<f32>,   // progress values rows 4..5, hover_row, row_count
    status_a: vec4<f32>,     // status code rows 0..3 (0=OK, 1=SYNC, 2=WARN, 3=CRIT)
    status_b: vec4<f32>,     // status code rows 4..5, badge_r_px, progress_r_px
    row_even: vec4<f32>,     // rgb: zebra even row, w: dpi_scale
    row_odd: vec4<f32>,      // rgb: zebra odd row, w: divider_alpha
    row_hover: vec4<f32>,    // rgb: active hover row tint, w: hover_alpha
    accent_ok: vec4<f32>,    // rgb: emerald OK badge
    accent_warn: vec4<f32>,  // rgb: amber WARN badge
    accent_crit: vec4<f32>,  // rgb: coral CRIT badge
    accent_sync: vec4<f32>,  // rgb: SYNC status & sparkline, w: edge_mode
};

@group(0) @binding(0) var<uniform> u: TableCellUniforms;
@group(0) @binding(1) var<storage, read_write> out_pixels: array<u32>;

fn hash21(p_in: vec2<f32>) -> f32 {
    var p = fract(p_in * vec2<f32>(127.1, 311.7));
    p += dot(p, p + vec2<f32>(19.19));
    return fract(p.x * p.y);
}

// 0 and 1 preserve the original inputs. Positive modes use the industrial
// material. 2 = square, 3 = opposing chamfers, 4 = rounded. Negative
// modes change the silhouette only, retaining the classic material.
fn industrial() -> bool { return u.accent_sync.w >= 2.0; }

fn sd_round_box(p: vec2<f32>, b: vec2<f32>, r_in: f32) -> f32 {
    let edge_mode = abs(u.accent_sync.w);
    if (edge_mode >= 2.0 && edge_mode < 3.5) {
        let q0 = abs(p) - b;
        let edge = max(q0.x, q0.y);
        if (edge_mode < 2.5) { return edge; }
        let cut = min(max(0.0, r_in * 0.65), min(b.x, b.y) * 0.62);
        return max(edge, (abs(p.x - p.y) - b.x - b.y + cut) * 0.70710678);
    }
    let r = min(r_in, min(b.x, b.y) * 0.96);
    let q = abs(p) - max(b - vec2<f32>(r, r), vec2<f32>(0.0));
    return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
    let pa = p - a;
    let ba = b - a;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    return length(pa - ba * h);
}

fn get_spark(idx_in: i32) -> f32 {
    let i = clamp(idx_in, 0, 15);
    if (i < 4) {
        if (i == 0) { return u.spark_0.x; }
        if (i == 1) { return u.spark_0.y; }
        if (i == 2) { return u.spark_0.z; }
        return u.spark_0.w;
    }
    if (i < 8) {
        if (i == 4) { return u.spark_1.x; }
        if (i == 5) { return u.spark_1.y; }
        if (i == 6) { return u.spark_1.z; }
        return u.spark_1.w;
    }
    if (i < 12) {
        if (i == 8) { return u.spark_2.x; }
        if (i == 9) { return u.spark_2.y; }
        if (i == 10) { return u.spark_2.z; }
        return u.spark_2.w;
    }
    if (i == 12) { return u.spark_3.x; }
    if (i == 13) { return u.spark_3.y; }
    if (i == 14) { return u.spark_3.z; }
    return u.spark_3.w;
}

fn get_row_spark(row: i32, i: i32) -> f32 {
    let base = get_spark(i);
    if (row == 0) {
        return base;
    }
    let fi = f32(i);
    let fr = f32(row);
    let shifted = get_spark((i + row * 3) % 16);
    let wave = 0.5 + 0.34 * sin(fi * 0.72 + fr * 1.65) + 0.14 * cos(fi * 1.3 - fr * 0.8);
    return clamp(mix(shifted, wave, 0.38), 0.08, 0.94);
}

fn get_progress(row: i32) -> f32 {
    if (row == 0) { return clamp(u.progress_a.x, 0.0, 1.0); }
    if (row == 1) { return clamp(u.progress_a.y, 0.0, 1.0); }
    if (row == 2) { return clamp(u.progress_a.z, 0.0, 1.0); }
    if (row == 3) { return clamp(u.progress_a.w, 0.0, 1.0); }
    if (row == 4) { return clamp(u.progress_b.x, 0.0, 1.0); }
    return clamp(u.progress_b.y, 0.0, 1.0);
}

fn get_status(row: i32) -> i32 {
    var v = u.status_a.x;
    if (row == 1) { v = u.status_a.y; }
    else if (row == 2) { v = u.status_a.z; }
    else if (row == 3) { v = u.status_a.w; }
    else if (row == 4) { v = u.status_b.x; }
    else if (row == 5) { v = u.status_b.y; }
    return clamp(i32(floor(v + 0.5)), 0, 3);
}

fn status_color(code: i32) -> vec3<f32> {
    if (code == 0) { return u.accent_ok.rgb; }
    if (code == 1) { return u.accent_sync.rgb; }
    if (code == 2) { return u.accent_warn.rgb; }
    return u.accent_crit.rgb;
}

fn linear_to_srgb(c: vec3<f32>) -> vec3<f32> {
    let x = max(c, vec3<f32>(0.0));
    let lo = x * 12.92;
    let hi = vec3<f32>(1.055) * pow(x, vec3<f32>(1.0 / 2.4)) - vec3<f32>(0.055);
    return select(hi, lo, x <= vec3<f32>(0.0031308));
}

fn eval_table(px: vec2<f32>) -> vec4<f32> {
    let res = max(u.viewport.xy, vec2<f32>(1.0, 1.0));
    let scale = max(u.row_even.w, 0.5);
    let aa = max(0.85 * scale, 0.75);
    let pad = vec2<f32>(0.045, 0.065) * res;
    let t_mn = pad;
    let t_mx = res - pad;
    let t_c = (t_mn + t_mx) * 0.5;
    let t_h = (t_mx - t_mn) * 0.5;

    var col = select(u.row_even.rgb * 0.72, u.row_odd.rgb, industrial());
    let d_tbl = sd_round_box(px - t_c, t_h, 14.0 * scale);
    let tbl_mask = 1.0 - smoothstep(-aa, aa, d_tbl);

    if (tbl_mask > 0.001) {
        let tw = t_mx.x - t_mn.x;
        let th = t_mx.y - t_mn.y;
        let hdr_h = th * 0.13;
        let body_y = px.y - (t_mn.y + hdr_h);
        var inner = u.row_even.rgb * 0.90;

        if (body_y < 0.0) {
            // Crisp dark header strip with subtle schematic column header bars.
            inner = u.row_even.rgb * 1.24 + vec3<f32>(0.01, 0.015, 0.024);
            let h_cy = t_mn.y + hdr_h * 0.5;
            for (var c: i32 = 0; c < 4; c = c + 1) {
                var cx = t_mn.x + tw * 0.10;
                var hw = tw * 0.062;
                if (c == 1) { cx = t_mn.x + tw * 0.30; hw = tw * 0.048; }
                else if (c == 2) { cx = t_mn.x + tw * 0.54; hw = tw * 0.056; }
                else if (c == 3) { cx = t_mn.x + tw * 0.84; hw = tw * 0.068; }
                let dh = sd_round_box(px - vec2<f32>(cx, h_cy), vec2<f32>(hw, 3.6 * scale), 3.0 * scale);
                inner = mix(inner, vec3<f32>(0.68, 0.78, 0.94), (1.0 - smoothstep(-aa * 0.5, aa * 0.7, dh)) * 0.42);
            }
            let h_div = 1.0 - smoothstep(0.0, 1.2 * scale, abs(body_y));
            inner = mix(inner, vec3<f32>(0.52, 0.64, 0.82), h_div * 0.45);
        } else {
            let row_count = 6;
            let row_h = (th - hdr_h) / f32(row_count);
            let row_idx = clamp(i32(floor(body_y / max(row_h, 1.0))), 0, row_count - 1);
            let ry0 = t_mn.y + hdr_h + f32(row_idx) * row_h;
            let r_cy = ry0 + row_h * 0.5;
            let local_y = px.y - ry0;

            // Zebra striping + hovered active row highlight.
            let is_odd = (row_idx % 2) == 1;
            inner = select(u.row_even.rgb, u.row_odd.rgb, is_odd);
            let hover_i = i32(floor(u.progress_b.z + 0.5));
            if (row_idx == hover_i) {
                inner = mix(inner, u.row_hover.rgb, u.row_hover.w);
                let left_bar = 1.0 - smoothstep(0.0, 3.8 * scale, px.x - t_mn.x);
                inner = mix(inner, u.accent_sync.rgb, left_bar * 0.95);
            }

            // Crisp row horizontal divider.
            let div_d = min(local_y, row_h - local_y);
            let div_m = 1.0 - smoothstep(0.0, 0.95 * scale, div_d);
            inner = mix(inner, vec3<f32>(0.56, 0.66, 0.82), div_m * u.row_odd.w);

            let st_code = get_status(row_idx);
            let st_col = status_color(st_code);
            // Keep status in one column. Classic also shows an avatar.
            if (!industrial()) {
                let dot_d = length(px - vec2<f32>(t_mn.x + tw * 0.046, r_cy)) - 5.5 * scale;
                inner = mix(inner, st_col * 0.85, 1.0 - smoothstep(-aa * 0.5, aa * 0.7, dot_d));
            }
            let label_x = t_mn.x + tw * select(0.075, 0.038, industrial());
            let lbl_w = tw * (0.042 + f32((row_idx * 5) % 4) * 0.011);
            let d_lbl = sd_round_box(px - vec2<f32>(label_x + lbl_w, r_cy - 5.0 * scale), vec2<f32>(lbl_w, 4.0 * scale), 3.0 * scale);
            inner = mix(inner, vec3<f32>(0.82, 0.88, 0.96), (1.0 - smoothstep(-aa * 0.5, aa * 0.7, d_lbl)) * 0.62);
            let d_sub = sd_round_box(px - vec2<f32>(label_x + lbl_w * 0.68, r_cy + 8.0 * scale), vec2<f32>(lbl_w * 0.68, 2.8 * scale), 2.5 * scale);
            inner = mix(inner, vec3<f32>(0.56, 0.66, 0.80), (1.0 - smoothstep(-aa * 0.5, aa * 0.7, d_sub)) * 0.34);

            // A single square status key and a short label.
            let b_c = vec2<f32>(t_mn.x + tw * 0.30, r_cy);
            let b_h = vec2<f32>(tw * 0.068, min(row_h * 0.28, 15.0 * scale));
            if (industrial()) {
                let key = abs(px - vec2<f32>(b_c.x - b_h.x * 0.60, b_c.y));
                let key_d = max(key.x, key.y) - min(4.2 * scale, b_h.x * 0.18);
                let label = sd_round_box(px - vec2<f32>(b_c.x + b_h.x * 0.20, b_c.y),
                    vec2<f32>(b_h.x * 0.43, 2.5 * scale), 0.0);
                inner = mix(inner, st_col, 1.0 - smoothstep(-aa, aa, key_d));
                inner = mix(inner, vec3<f32>(0.77, 0.80, 0.80), 1.0 - smoothstep(-aa, aa, label));
            } else {
                let db = sd_round_box(px - b_c, b_h, u.status_b.z * scale);
                let bf = 1.0 - smoothstep(-aa, aa, db);
                let br = 1.0 - smoothstep(0.0, 1.15 * scale, abs(db));
                inner = mix(inner, st_col * 0.24 + u.row_even.rgb * 0.45, bf * 0.92);
                inner += st_col * br * 0.82;
                let bd_dot = length(px - vec2<f32>(b_c.x - b_h.x * 0.56, b_c.y)) - 3.6 * scale;
                inner += st_col * exp(-max(bd_dot, 0.0) / (5.5 * scale)) * 0.55;
                inner = mix(inner, mix(st_col, vec3<f32>(1.0), 0.35), 1.0 - smoothstep(-aa * 0.5, aa * 0.7, bd_dot));
                let b_txt = sd_round_box(px - vec2<f32>(b_c.x + b_h.x * 0.16, b_c.y), vec2<f32>(b_h.x * 0.42, 3.0 * scale), 2.5 * scale);
                inner = mix(inner, mix(st_col, vec3<f32>(1.0), 0.65), (1.0 - smoothstep(-aa * 0.5, aa * 0.7, b_txt)) * 0.82);
            }

            // Column 2: Inline progress bar (recessed track + gradient fill + bright leading cap).
            let prog = get_progress(row_idx);
            let p_x0 = t_mn.x + tw * 0.42;
            let p_w = tw * 0.24;
            let p_h = min(row_h * 0.18, select(10.0, 6.0, industrial()) * scale);
            let d_trk = sd_round_box(px - vec2<f32>(p_x0 + p_w * 0.5, r_cy), vec2<f32>(p_w * 0.5, p_h * 0.5), u.status_b.w * scale);
            inner = mix(inner, select(vec3<f32>(0.05, 0.07, 0.11), vec3<f32>(0.19, 0.21, 0.23), industrial()), 1.0 - smoothstep(-aa, aa, d_trk));
            if (!industrial()) { inner += vec3<f32>(0.36, 0.46, 0.64) * (1.0 - smoothstep(0.0, 0.9 * scale, abs(d_trk))) * 0.28; }
            let f_w = select(max(p_w * prog, p_h), p_w * clamp(prog, 0.0, 1.0), industrial());
            let d_fil = sd_round_box(px - vec2<f32>(p_x0 + f_w * 0.5, r_cy), vec2<f32>(f_w * 0.5, p_h * 0.46), u.status_b.w * scale);
            let fm = 1.0 - smoothstep(-aa, aa, d_fil);
            let pf = clamp((px.x - p_x0) / max(f_w, 1.0), 0.0, 1.0);
            let bar_col = mix(st_col * 0.68, mix(st_col, vec3<f32>(0.92, 0.98, 1.0), 0.28), pf);
            inner = mix(inner, select(bar_col, st_col, industrial()), select(0.0, fm, f_w > 0.0));
            let tip_d = length(px - vec2<f32>(p_x0 + f_w - p_h * 0.2, r_cy));
            if (!industrial()) { inner += st_col * exp(-tip_d / (8.5 * scale)) * 0.34 * fm; }

            // Column 3: 16-sample mini-sparkline with gradient fill & endpoint dot.
            let sx0 = t_mn.x + tw * 0.715;
            let sx1 = t_mx.x - tw * 0.032;
            let sw = max(sx1 - sx0, 1.0);
            let sy_bot = r_cy + row_h * 0.28;
            let sh = row_h * 0.56;
            if (px.x >= sx0 - 6.0 * scale && px.x <= sx1 + 6.0 * scale) {
                var min_d = 1e6;
                for (var s: i32 = 0; s < 15; s = s + 1) {
                    let v0 = get_row_spark(row_idx, s);
                    let v1 = get_row_spark(row_idx, s + 1);
                    let a = vec2<f32>(sx0 + (f32(s) / 15.0) * sw, sy_bot - v0 * sh);
                    let b = vec2<f32>(sx0 + (f32(s + 1) / 15.0) * sw, sy_bot - v1 * sh);
                    min_d = min(min_d, sd_seg(px, a, b));
                }
                let u_s = clamp((px.x - sx0) / sw, 0.0, 1.0) * 15.0;
                let si = clamp(i32(floor(u_s)), 0, 14);
                let sf = u_s - floor(u_s);
                let cur_v = mix(get_row_spark(row_idx, si), get_row_spark(row_idx, si + 1), sf);
                let cur_py = sy_bot - cur_v * sh;
                if (px.x >= sx0 && px.x <= sx1 && px.y >= cur_py && px.y <= sy_bot) {
                    let af = clamp((sy_bot - px.y) / max(sy_bot - cur_py, 1.0), 0.0, 1.0);
                    inner = mix(inner, st_col, af * 0.22);
                }
                let sp_col = mix(st_col, vec3<f32>(0.94, 0.98, 1.0), 0.18);
                if (!industrial()) { inner += st_col * exp(-min_d / (4.5 * scale)) * 0.26; }
                inner = mix(inner, sp_col, 1.0 - smoothstep(select(0.65, 0.28, industrial()) * scale, select(1.85, 1.32, industrial()) * scale, min_d));
                let last_y = sy_bot - get_row_spark(row_idx, 15) * sh;
                let d_end = length(px - vec2<f32>(sx1, last_y));
                if (!industrial()) { inner += st_col * exp(-d_end / (6.5 * scale)) * 0.65; }
                inner = mix(inner, vec3<f32>(1.0), 1.0 - smoothstep(1.8 * scale, 3.0 * scale, d_end));
            }
        }

        // Subtle column divider hairlines.
        let cd0 = abs(px.x - (t_mn.x + tw * 0.215));
        let cd1 = abs(px.x - (t_mn.x + tw * 0.39));
        let cd2 = abs(px.x - (t_mn.x + tw * 0.69));
        let c_div = 1.0 - smoothstep(0.0, 0.9 * scale, min(cd0, min(cd1, cd2)));
        inner = mix(inner, vec3<f32>(0.45, 0.56, 0.72), c_div * 0.16);
        col = mix(col, inner, tbl_mask);
    }

    let tbl_edge = 1.0 - smoothstep(0.0, 1.2 * scale, abs(d_tbl));
    col += vec3<f32>(0.38, 0.50, 0.68) * tbl_edge * select(0.62, 0.22, industrial());

    // Industrial tokens are already in display space.
    if (industrial()) { return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0); }
    let mapped = linear_to_srgb(col * 1.15 / (col * 1.15 + vec3<f32>(1.0)));
    let dith = (hash21(px) - 0.5) / 255.0;
    return vec4<f32>(clamp(mapped + vec3<f32>(dith), vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}

@compute @workgroup_size(16, 16, 1)
fn table_cell_render(@builtin(global_invocation_id) gid: vec3<u32>) {
    let w = u32(u.viewport.x);
    let h = u32(u.viewport.y);
    if (gid.x >= w || gid.y >= h) {
        return;
    }
    let rgba = eval_table(vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5));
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
    return eval_table(in.uv * u.viewport.xy);
}
