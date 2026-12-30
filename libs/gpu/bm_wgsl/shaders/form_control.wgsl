struct FormControlUniforms {
    viewport: vec4<f32>,
    card_rect: vec4<f32>,
    input_cfg: vec4<f32>,
    scrubber_cfg: vec4<f32>,
    oklch_cfg: vec4<f32>,
    toggle_cfg: vec4<f32>,
    bg_top: vec4<f32>,
    bg_bot: vec4<f32>,
    card_bg: vec4<f32>,
    field_bg: vec4<f32>,
    border_rgba: vec4<f32>,
    accent_rgba: vec4<f32>,
    accent_b: vec4<f32>,
    ok_rgba: vec4<f32>,
    grade_cfg: vec4<f32>,
    reserved: vec4<f32>,    // z: edge_mode
};

@group(0) @binding(0) var<uniform> u: FormControlUniforms;
@group(0) @binding(1) var<storage, read_write> out_pixels: array<u32>;

fn hash21(p_in: vec2<f32>) -> f32 {
    var p = fract(p_in * vec2<f32>(123.34, 456.21));
    p += dot(p, p + vec2<f32>(45.32, 45.32));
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
    let r = min(r_in, min(b.x, b.y) * 0.96);
    let q = abs(p) - max(b - vec2<f32>(r, r), vec2<f32>(0.0, 0.0));
    return length(max(q, vec2<f32>(0.0, 0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
    let pa = p - a;
    let ba = b - a;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
    return length(pa - ba * h);
}

fn oklch_to_rgb(l: f32, c: f32, h_rad: f32) -> vec3<f32> {
    let a = c * cos(h_rad);
    let b = c * sin(h_rad);
    let l_ = l + 0.3963377774 * a + 0.2158037573 * b;
    let m_ = l - 0.1055613458 * a - 0.0638541728 * b;
    let s_ = l - 0.0894841775 * a - 1.2914855480 * b;
    let l3 = l_ * l_ * l_;
    let m3 = m_ * m_ * m_;
    let s3 = s_ * s_ * s_;
    let r = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
    let g = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
    let bl = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3;
    let linear = clamp(vec3<f32>(r, g, bl), vec3<f32>(0.0), vec3<f32>(1.0));
    if (industrial()) { return linear_to_srgb(linear); }
    return linear;
}

fn linear_to_srgb(c: vec3<f32>) -> vec3<f32> {
    let x = max(c, vec3<f32>(0.0, 0.0, 0.0));
    let lo = x * 12.92;
    let hi = vec3<f32>(1.055, 1.055, 1.055) * pow(x, vec3<f32>(1.0 / 2.4, 1.0 / 2.4, 1.0 / 2.4)) - vec3<f32>(0.055, 0.055, 0.055);
    return select(hi, lo, x <= vec3<f32>(0.0031308, 0.0031308, 0.0031308));
}

fn eval_form_control(px: vec2<f32>) -> vec4<f32> {
    let res = max(u.viewport.xy, vec2<f32>(1.0, 1.0));
    let scale = max(u.reserved.x, 0.5);
    let aa = max(0.85 * scale, 0.75);
    let t = u.viewport.z;
    let uv = px / res;

    var col = mix(u.bg_top.rgb, u.bg_bot.rgb, clamp(uv.y * 0.9 + uv.x * 0.15, 0.0, 1.0));
    let g_step = 24.0 * scale;
    let gv = (fract(px / g_step) - vec2<f32>(0.5, 0.5)) * g_step;
    if (!industrial()) { col += vec3<f32>(0.36, 0.48, 0.68) * smoothstep(1.3 * scale, 0.3 * scale, length(gv)) * 0.08; }

    let card_c = u.card_rect.xy * res;
    let card_h = u.card_rect.zw * res;
    let rel = px - card_c;
    let d_card = sd_box(rel, card_h, 16.0 * scale);

    // Directional elevation shadow
    let d_sh = sd_box(rel - vec2<f32>(0.0, 14.0 * scale), card_h, 16.0 * scale);
    let sh = (1.0 - smoothstep(-6.0 * scale, 28.0 * scale, d_sh)) * 0.58 * smoothstep(-1.0, 1.5, d_card);
    if (!industrial()) { col *= (1.0 - sh); }

    let card_m = 1.0 - smoothstep(-aa, aa, d_card);
    if (card_m > 0.001) {
        var panel = u.card_bg.rgb;
        // Subtle top bevel glow
        let local_uv = rel / max(card_h, vec2<f32>(1.0, 1.0));
        if (!industrial()) { panel += u.accent_rgba.rgb * pow(clamp(1.0 - (local_uv.y * 0.5 + 0.5), 0.0, 1.0), 2.5) * 0.08; }

        let pad_x = card_h.x * 0.84;
        let col_left_w = pad_x * 0.92;
        let left_cx = -card_h.x * 0.44;
        let right_cx = card_h.x * 0.46;

        // 1. Focused text input field
        let in_c = vec2<f32>(left_cx, -card_h.y * 0.54);
        let in_h = vec2<f32>(col_left_w * 0.54, 19.0 * scale);
        let lbl1 = sd_box(rel - (in_c + vec2<f32>(-in_h.x + 28.0 * scale, -in_h.y - 10.0 * scale)), vec2<f32>(28.0 * scale, 2.8 * scale), 2.0 * scale);
        panel = mix(panel, vec3<f32>(0.62, 0.72, 0.88), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, lbl1)) * 0.85);

        let d_in = sd_box(rel - in_c, in_h, 8.0 * scale);
        let in_m = 1.0 - smoothstep(-aa, aa, d_in);
        let in_rim = 1.0 - smoothstep(0.0, 1.6 * scale, abs(d_in));
        let focus = clamp(u.input_cfg.x, 0.0, 1.0);
        let focus_halo = exp(-max(d_in, 0.0) / (7.0 * scale)) * focus * 0.42;
        if (!industrial()) { panel += u.accent_rgba.rgb * focus_halo; }
        panel = mix(panel, u.field_bg.rgb, in_m);
        panel = mix(panel, mix(u.border_rgba.rgb, u.accent_rgba.rgb, focus), in_rim * (0.55 + 0.45 * focus));
        // Input text glyph bars + blinking caret
        let txt_w = in_h.x * clamp(u.input_cfg.y, 0.15, 0.78);
        let txt_d = sd_box(rel - (in_c + vec2<f32>(-in_h.x + 14.0 * scale + txt_w, 0.0)), vec2<f32>(txt_w, 3.2 * scale), 2.0 * scale);
        panel = mix(panel, vec3<f32>(0.88, 0.94, 1.0), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, txt_d)) * 0.88);
        let caret_x = in_c.x - in_h.x + 18.0 * scale + txt_w * 2.0;
        let blink = 0.55 + 0.45 * sin(t * 6.0);
        let caret_d = sd_box(rel - vec2<f32>(caret_x, in_c.y), vec2<f32>(1.1 * scale, 9.0 * scale), 0.5 * scale);
        panel = mix(panel, u.accent_rgba.rgb, (1.0 - smoothstep(-aa * 0.5, aa * 0.5, caret_d)) * focus * blink);

        // 2. Numeric scrubber with ticks + gradient fill + thumb
        let sc_c = vec2<f32>(left_cx, -card_h.y * 0.06);
        let sc_w = col_left_w * 0.54;
        let lbl2 = sd_box(rel - (sc_c + vec2<f32>(-sc_w + 34.0 * scale, -18.0 * scale)), vec2<f32>(34.0 * scale, 2.8 * scale), 2.0 * scale);
        panel = mix(panel, vec3<f32>(0.62, 0.72, 0.88), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, lbl2)) * 0.85);
        let val = clamp(u.scrubber_cfg.x, 0.05, 0.95);
        let track_half = select(5.0, 2.0, industrial()) * scale;
        let trk_d = sd_box(rel - sc_c, vec2<f32>(sc_w, track_half), 5.0 * scale);
        panel = mix(panel, select(u.field_bg.rgb * 1.25, u.border_rgba.rgb, industrial()), 1.0 - smoothstep(-aa, aa, trk_d));
        let fill_x = sc_c.x - sc_w + sc_w * val;
        let fill_d = sd_box(rel - vec2<f32>(fill_x, sc_c.y), vec2<f32>(sc_w * val, track_half), 5.0 * scale);
        let sc_u = clamp((rel.x - (sc_c.x - sc_w)) / max(sc_w * 2.0, 1.0), 0.0, 1.0);
        let fill_col = select(mix(u.accent_rgba.rgb, u.accent_b.rgb, sc_u), vec3<f32>(0.77, 0.80, 0.80), industrial());
        panel = mix(panel, fill_col, 1.0 - smoothstep(-aa, aa, fill_d));
        // Scale ticks under scrubber
        for (var k: i32 = 0; k < 9; k = k + 1) {
            let tx = sc_c.x - sc_w + f32(k) * (sc_w * 2.0 / 8.0);
            let th = select(3.0 * scale, 5.5 * scale, (k % 2) == 0);
            let td = sd_box(rel - vec2<f32>(tx, sc_c.y + 12.0 * scale), vec2<f32>(0.8 * scale, th * 0.5), 0.4 * scale);
            panel = mix(panel, u.border_rgba.rgb, (1.0 - smoothstep(-aa * 0.5, aa * 0.5, td)) * 0.72);
        }
        // Thumb knob
        let thumb_p = vec2<f32>(sc_c.x - sc_w + sc_w * 2.0 * val, sc_c.y);
        if (industrial()) {
            let thumb = sd_box(rel - thumb_p, vec2<f32>(2.4, 10.0) * scale, 0.0);
            panel = mix(panel, vec3<f32>(0.95, 0.95, 0.92), 1.0 - smoothstep(-aa, aa, thumb));
        } else {
            let th_d = length(rel - thumb_p) - 9.0 * scale;
            panel += u.accent_rgba.rgb * exp(-max(th_d, 0.0) / (8.0 * scale)) * 0.45;
            panel = mix(panel, vec3<f32>(0.94, 0.97, 1.0), 1.0 - smoothstep(-aa, aa, th_d));
            let th_in = length(rel - thumb_p) - 3.6 * scale;
            panel = mix(panel, u.accent_rgba.rgb, 1.0 - smoothstep(-aa * 0.6, aa * 0.6, th_in));
        }

        // 3. Toggle switches row (ON + OFF) + checkbox chips
        let tog_y = card_h.y * 0.42;
        for (var i: i32 = 0; i < 2; i = i + 1) {
            let is_on = select(u.toggle_cfg.y, u.toggle_cfg.x, i == 0);
            let tgc = vec2<f32>(left_cx - sc_w + (26.0 + f32(i) * 86.0) * scale, tog_y);
            let tgd = sd_box(rel - tgc, vec2<f32>(20.0 * scale, 11.0 * scale), 11.0 * scale);
            let track_col = select(mix(u.field_bg.rgb * 1.4, u.ok_rgba.rgb, is_on), mix(u.border_rgba.rgb, u.accent_rgba.rgb, is_on) * 0.32, industrial());
            panel = mix(panel, track_col, 1.0 - smoothstep(-aa, aa, tgd));
            panel = mix(panel, mix(u.border_rgba.rgb, select(u.ok_rgba.rgb, u.accent_rgba.rgb, industrial()), is_on), (1.0 - smoothstep(0.0, 1.1 * scale, abs(tgd))) * 0.75);
            let knob_x = mix(tgc.x - 9.0 * scale, tgc.x + 9.0 * scale, is_on);
            if (industrial()) {
                let knob = sd_box(rel - vec2<f32>(knob_x, tgc.y), vec2<f32>(7.0) * scale, 2.0 * scale);
                let tint = mix(vec3<f32>(0.62, 0.65, 0.67), u.accent_rgba.rgb, is_on);
                panel = mix(panel, tint, 1.0 - smoothstep(-aa, aa, knob));
            } else {
                let kd = length(rel - vec2<f32>(knob_x, tgc.y)) - 7.8 * scale;
                panel = mix(panel, vec3<f32>(0.96, 0.98, 1.0), 1.0 - smoothstep(-aa, aa, kd));
            }
            // Small label bar next to toggle
            let ld = sd_box(rel - (tgc + vec2<f32>(36.0 * scale, 0.0)), vec2<f32>(12.0 * scale, 2.5 * scale), 1.5 * scale);
            panel = mix(panel, vec3<f32>(0.62, 0.72, 0.86), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, ld)) * 0.75);
        }

        // Checkbox chips row
        let cb_y = card_h.y * 0.72;
        for (var c_i: i32 = 0; c_i < 3; c_i = c_i + 1) {
            let checked = (c_i != 2);
            let cbc = vec2<f32>(left_cx - sc_w + (14.0 + f32(c_i) * 62.0) * scale, cb_y);
            let cbd = sd_box(rel - cbc, vec2<f32>(7.5 * scale, 7.5 * scale), 3.0 * scale);
            panel = mix(panel, select(u.field_bg.rgb * 1.2, u.accent_rgba.rgb, checked), 1.0 - smoothstep(-aa, aa, cbd));
            panel = mix(panel, select(u.border_rgba.rgb, u.accent_rgba.rgb, checked), (1.0 - smoothstep(0.0, 1.0 * scale, abs(cbd))) * 0.8);
            if (checked) {
                let d1 = sd_seg(rel, cbc + vec2<f32>(-3.4 * scale, 0.2 * scale), cbc + vec2<f32>(-0.8 * scale, 3.0 * scale));
                let d2 = sd_seg(rel, cbc + vec2<f32>(-0.8 * scale, 3.0 * scale), cbc + vec2<f32>(3.8 * scale, -3.0 * scale));
                panel = mix(panel, vec3<f32>(0.04, 0.08, 0.14), 1.0 - smoothstep(0.7 * scale, 1.5 * scale, min(d1, d2)));
            }
            let lb = sd_box(rel - (cbc + vec2<f32>(24.0 * scale, 0.0)), vec2<f32>(12.0 * scale, 2.2 * scale), 1.5 * scale);
            panel = mix(panel, vec3<f32>(0.58, 0.68, 0.82), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, lb)) * 0.72);
        }

        // Divider between left controls and OKLCH swatch panel
        let div_d = abs(rel.x - card_h.x * 0.08);
        let div_m = (1.0 - smoothstep(0.0, 1.0 * scale, div_d)) * (1.0 - smoothstep(card_h.y * 0.80, card_h.y * 0.85, abs(rel.y)));
        panel = mix(panel, u.border_rgba.rgb, div_m * 0.48);

        // 4. OKLCH Hue/Chroma Ring + Center Preview Swatch
        let wh_c = vec2<f32>(right_cx, -card_h.y * 0.12);
        let wh_r_out = min(card_h.x * 0.30, card_h.y * 0.48);
        let wh_r_in = wh_r_out * select(0.62, 0.78, industrial());
        let wp = rel - wh_c;
        let wd = length(wp);
        let ring_d = max(wd - wh_r_out, wh_r_in - wd);
        let ring_m = 1.0 - smoothstep(-aa, aa, ring_d);
        if (ring_m > 0.001) {
            let ang = atan2(wp.y, wp.x);
            let ring_rgb = oklch_to_rgb(u.oklch_cfg.x, u.oklch_cfg.y, ang);
            panel = mix(panel, ring_rgb, ring_m);
        }
        // Active hue marker on ring
        let sel_h = u.oklch_cfg.z;
        let mid_r = (wh_r_out + wh_r_in) * 0.5;
        let mk_p = wh_c + vec2<f32>(cos(sel_h), sin(sel_h)) * mid_r;
        let mk_d = length(rel - mk_p) - 6.5 * scale;
        panel = mix(panel, vec3<f32>(1.0, 1.0, 1.0), 1.0 - smoothstep(-aa * 0.6, aa * 0.6, abs(mk_d) - 1.2 * scale));

        // Live OKLCH swatch
        let sel_rgb = oklch_to_rgb(u.oklch_cfg.x, u.oklch_cfg.y, sel_h);
        let sw_d = select(wd - wh_r_in * 0.72, sd_box(wp, vec2<f32>(wh_r_in * 0.53), 4.0 * scale), industrial());
        if (!industrial()) { panel += sel_rgb * exp(-max(sw_d, 0.0) / (10.0 * scale)) * 0.35; }
        panel = mix(panel, sel_rgb, 1.0 - smoothstep(-aa, aa, sw_d));
        if (!industrial()) { panel = mix(panel, vec3<f32>(0.92, 0.96, 1.0), (1.0 - smoothstep(0.0, 1.2 * scale, abs(sw_d))) * 0.45); }

        // 5-chip OKLCH ramp swatches beneath wheel
        let chip_y = card_h.y * 0.62;
        for (var s: i32 = 0; s < 5; s = s + 1) {
            let cx = right_cx + (f32(s) - 2.0) * 28.0 * scale;
            let cd = sd_box(rel - vec2<f32>(cx, chip_y), vec2<f32>(10.0 * scale, 10.0 * scale), 4.0 * scale);
            let srgb = oklch_to_rgb(clamp(0.45 + f32(s) * 0.11, 0.25, 0.92), u.oklch_cfg.y * 0.92, sel_h + (f32(s) - 2.0) * 0.18);
            panel = mix(panel, srgb, 1.0 - smoothstep(-aa, aa, cd));
            let c_rim = 1.0 - smoothstep(0.0, 1.1 * scale, abs(cd));
            panel = mix(panel, select(u.border_rgba.rgb, vec3<f32>(1.0, 1.0, 1.0), s == 2), c_rim * select(0.45, 0.95, s == 2));
        }

        col = mix(col, panel, card_m);
    }

    let c_rim = 1.0 - smoothstep(0.0, 1.3 * scale, abs(d_card));
    col = mix(col, u.border_rgba.rgb, c_rim * 0.72);

    // Industrial tokens are already in display space.
    if (industrial()) { return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0); }
    let expo = max(u.grade_cfg.x, 0.5);
    let mapped = linear_to_srgb(col * expo / (col * expo + vec3<f32>(1.0, 1.0, 1.0)));
    let dith = (hash21(px) - 0.5) / 255.0;
    return vec4<f32>(clamp(mapped + vec3<f32>(dith, dith, dith), vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}

@compute @workgroup_size(16, 16, 1)
fn form_control_render(@builtin(global_invocation_id) gid: vec3<u32>) {
    let w = u32(u.viewport.x);
    let h = u32(u.viewport.y);
    if (gid.x >= w || gid.y >= h) {
        return;
    }
    let rgba = eval_form_control(vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5));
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
    return eval_form_control(in.uv * u.viewport.xy);
}
