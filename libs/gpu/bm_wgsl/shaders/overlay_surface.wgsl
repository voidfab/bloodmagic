struct OverlaySurfaceUniforms {
    viewport: vec4<f32>,
    menu_rect: vec4<f32>,
    sub_rect: vec4<f32>,
    tip_rect: vec4<f32>,
    shadow_cfg: vec4<f32>,
    scrim_cfg: vec4<f32>,
    bg_top: vec4<f32>,
    bg_bot: vec4<f32>,
    menu_bg: vec4<f32>,
    border_rgba: vec4<f32>,
    accent_rgba: vec4<f32>,
    accent_b: vec4<f32>,
    danger_rgba: vec4<f32>,
    menu_state: vec4<f32>,
    grade_cfg: vec4<f32>,
    reserved: vec4<f32>,    // z: edge_mode
};

@group(0) @binding(0) var<uniform> u: OverlaySurfaceUniforms;
@group(0) @binding(1) var<storage, read_write> out_pixels: array<u32>;

fn hash21(p_in: vec2<f32>) -> f32 {
    var p = fract(p_in * vec2<f32>(127.1, 311.7));
    p += dot(p, p + vec2<f32>(29.3, 29.3));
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

fn linear_to_srgb(c: vec3<f32>) -> vec3<f32> {
    let x = max(c, vec3<f32>(0.0, 0.0, 0.0));
    let lo = x * 12.92;
    let hi = vec3<f32>(1.055, 1.055, 1.055) * pow(x, vec3<f32>(1.0 / 2.4, 1.0 / 2.4, 1.0 / 2.4)) - vec3<f32>(0.055, 0.055, 0.055);
    return select(hi, lo, x <= vec3<f32>(0.0031308, 0.0031308, 0.0031308));
}

fn backdrop_scene(px: vec2<f32>, res: vec2<f32>, scale: f32, blur_mix: f32) -> vec3<f32> {
    let uv = px / res;
    var col = mix(u.bg_top.rgb, u.bg_bot.rgb, clamp(uv.y * 0.85 + uv.x * 0.2, 0.0, 1.0));
    if (industrial()) { return col; }
    let orb1 = vec2<f32>(0.24, 0.30) * res;
    let orb2 = vec2<f32>(0.76, 0.66) * res;
    let r = min(res.x, res.y) * mix(0.32, 0.56, blur_mix);
    col += u.accent_rgba.rgb * exp(-dot(px - orb1, px - orb1) / max(r * r, 1.0)) * 0.38;
    col += u.accent_b.rgb * exp(-dot(px - orb2, px - orb2) / max(r * r, 1.0)) * 0.34;
    // Underlying mocked window bars so backdrop frosted scrim reads clearly
    let grid_x = abs(fract(px.x / (64.0 * scale)) - 0.5) * 64.0 * scale;
    let grid_y = abs(fract(px.y / (48.0 * scale)) - 0.5) * 48.0 * scale;
    let grid_m = max(1.0 - smoothstep(0.0, 1.0 * scale, grid_x), 1.0 - smoothstep(0.0, 1.0 * scale, grid_y));
    col += vec3<f32>(0.26, 0.34, 0.48) * grid_m * mix(0.14, 0.02, blur_mix);
    return col;
}

fn apply_shadow(col_in: vec3<f32>, p: vec2<f32>, b: vec2<f32>, r: f32, off: vec2<f32>, blur: f32, op: f32, d_self: f32) -> vec3<f32> {
    let dk = sd_box(p - off, b, r);
    let da = sd_box(p - off * 0.3, b, r);
    let mk = (1.0 - smoothstep(-blur * 0.25, blur * 1.1, dk)) * op;
    let ma = (1.0 - smoothstep(-blur * 0.1, blur * 0.45, da)) * op * 0.55;
    let mask = clamp(mk + ma, 0.0, 0.82) * smoothstep(-1.0, 1.5, d_self);
    return col_in * (1.0 - mask);
}

fn eval_overlay_surface(px: vec2<f32>) -> vec4<f32> {
    let res = max(u.viewport.xy, vec2<f32>(1.0, 1.0));
    let scale = max(u.reserved.x, 0.5);
    let aa = max(0.85 * scale, 0.75);

    var col = backdrop_scene(px, res, scale, 0.0);

    // Subtle background document card behind the frosted scrim
    let doc_c = vec2<f32>(0.36, 0.52) * res;
    let doc_h = vec2<f32>(0.26, 0.36) * res;
    let d_doc = sd_box(px - doc_c, doc_h, 12.0 * scale);
    let doc_m = 1.0 - smoothstep(-aa, aa, d_doc);
    if (doc_m > 0.001) {
        var doc = select(vec3<f32>(0.08, 0.10, 0.16), u.menu_bg.rgb * 1.4, industrial());
        for (var r: i32 = 0; r < 7; r = r + 1) {
            let ry = doc_c.y - doc_h.y + (34.0 + f32(r) * 28.0) * scale;
            let rw = doc_h.x * (0.45 + f32((r * 7) % 4) * 0.1);
            let rd = sd_box(px - vec2<f32>(doc_c.x - doc_h.x + 24.0 * scale + rw, ry), vec2<f32>(rw, 4.0 * scale), 3.0 * scale);
            doc = mix(doc, vec3<f32>(0.26, 0.33, 0.46), (1.0 - smoothstep(-aa, aa, rd)) * 0.65);
        }
        col = mix(col, doc, doc_m * 0.85);
        col = mix(col, u.border_rgba.rgb, (1.0 - smoothstep(0.0, 1.2 * scale, abs(d_doc))) * 0.35);
    }

    // Z-Layer 1: Frosted backdrop scrim
    let scrim_a = clamp(u.scrim_cfg.x, 0.0, 0.85);
    let scrim_bg = backdrop_scene(px, res, scale, clamp(u.scrim_cfg.y, 0.0, 1.0));
    col = mix(col, mix(scrim_bg * 0.45, vec3<f32>(0.015, 0.02, 0.04), 0.52), scrim_a);

    let sh_off = u.shadow_cfg.xy * scale;
    let sh_blur = max(u.shadow_cfg.z * scale, 1.0);
    let sh_op = u.shadow_cfg.w;

    // Z-Layer 2: Primary cascading context menu
    let mc = u.menu_rect.xy * res;
    let mh = u.menu_rect.zw * res;
    let mr = px - mc;
    let d_menu = sd_box(mr, mh, 12.0 * scale);
    col = apply_shadow(col, mr, mh, 12.0 * scale, sh_off, sh_blur, sh_op, d_menu);
    let menu_m = 1.0 - smoothstep(-aa, aa, d_menu);
    if (menu_m > 0.001) {
        let frost = backdrop_scene(px, res, scale, 0.85);
        var mcol = select(mix(frost * 0.55, u.menu_bg.rgb, 0.86), u.menu_bg.rgb, industrial());
        let hover_i = i32(floor(u.menu_state.x + 0.5));
        let row_h = (mh.y * 2.0 - 16.0 * scale) / 6.0;
        for (var i: i32 = 0; i < 6; i = i + 1) {
            let ry = -mh.y + 8.0 * scale + (f32(i) + 0.5) * row_h;
            let is_hov = (i == hover_i);
            let is_danger = (i == 5);
            if (is_hov) {
                let hd = sd_box(mr - vec2<f32>(0.0, ry), vec2<f32>(mh.x - 6.0 * scale, row_h * 0.44), 6.0 * scale);
                mcol = mix(mcol, select(u.accent_rgba.rgb * 0.34, u.border_rgba.rgb * 0.70, industrial()), (1.0 - smoothstep(-aa, aa, hd)) * 0.92);
            }
            if (i == 4) {
                let sep_d = abs(mr.y - (ry - row_h * 0.5));
                let sep_m = (1.0 - smoothstep(0.0, 0.9 * scale, sep_d)) * (1.0 - smoothstep(mh.x * 0.82, mh.x * 0.88, abs(mr.x)));
                mcol = mix(mcol, u.border_rgba.rgb, sep_m * 0.65);
            }
            // Leading icon square
            let ic = vec2<f32>(-mh.x + 18.0 * scale, ry);
            let id = sd_box(mr - ic, vec2<f32>(4.0 * scale, 4.0 * scale), 1.5 * scale);
            let icol = select(select(u.accent_b.rgb, u.accent_rgba.rgb, is_hov), u.danger_rgba.rgb, is_danger);
            mcol = mix(mcol, icol, (1.0 - smoothstep(-aa * 0.6, aa * 0.6, id)) * select(0.75, 1.0, is_hov || is_danger));
            // Label skeleton
            let lw = mh.x * (0.28 + f32((i * 5 + 1) % 4) * 0.06);
            let ld = sd_box(mr - vec2<f32>(-mh.x + 32.0 * scale + lw, ry), vec2<f32>(lw, 2.8 * scale), 2.0 * scale);
            let lcol = select(select(vec3<f32>(0.76, 0.84, 0.96), vec3<f32>(0.96, 0.99, 1.0), is_hov), u.danger_rgba.rgb, is_danger);
            mcol = mix(mcol, lcol, (1.0 - smoothstep(-aa * 0.6, aa * 0.6, ld)) * 0.9);
            // Submenu chevron on hovered row 2 or shortcut keycap pill
            if (i == 2) {
                let cv = vec2<f32>(mh.x - 16.0 * scale, ry);
                let dc = min(
                    sd_seg(mr, cv + vec2<f32>(-2.5 * scale, -4.0 * scale), cv + vec2<f32>(2.0 * scale, 0.0)),
                    sd_seg(mr, cv + vec2<f32>(2.0 * scale, 0.0), cv + vec2<f32>(-2.5 * scale, 4.0 * scale)),
                );
                mcol = mix(mcol, vec3<f32>(0.92, 0.97, 1.0), 1.0 - smoothstep(0.6 * scale, 1.5 * scale, dc));
            } else {
                let kc = vec2<f32>(mh.x - 22.0 * scale, ry);
                let kd = sd_box(mr - kc, vec2<f32>(11.0 * scale, 5.5 * scale), 2.5 * scale);
                mcol = mix(mcol, vec3<f32>(0.18, 0.22, 0.32), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, kd)) * 0.85);
            }
        }
        // Top inner specular highlight
        if (!industrial()) { mcol += vec3<f32>(0.88, 0.94, 1.0) * exp(-max(-d_menu, 0.0) / (2.0 * scale)) * 0.10; }
        col = mix(col, mcol, menu_m);
    }
    col = mix(col, u.border_rgba.rgb, (1.0 - smoothstep(0.0, 1.3 * scale, abs(d_menu))) * 0.82);

    // Z-Layer 3: Cascading submenu
    let sc = u.sub_rect.xy * res;
    let sh = u.sub_rect.zw * res;
    let sr = px - sc;
    let d_sub = sd_box(sr, sh, 10.0 * scale);
    col = apply_shadow(col, sr, sh, 10.0 * scale, sh_off * 1.15, sh_blur * 1.1, sh_op * 1.05, d_sub);
    let sub_m = 1.0 - smoothstep(-aa, aa, d_sub);
    if (sub_m > 0.001) {
        let frost_s = backdrop_scene(px, res, scale, 0.92);
        var scol = select(mix(frost_s * 0.58, u.menu_bg.rgb * 1.1, 0.88), u.menu_bg.rgb * 1.30, industrial());
        let row_h = (sh.y * 2.0 - 14.0 * scale) / 4.0;
        let sub_hov = i32(floor(u.menu_state.y + 0.5));
        for (var j: i32 = 0; j < 4; j = j + 1) {
            let ry = -sh.y + 7.0 * scale + (f32(j) + 0.5) * row_h;
            let is_hov = (j == sub_hov);
            if (is_hov) {
                let hd = sd_box(sr - vec2<f32>(0.0, ry), vec2<f32>(sh.x - 5.0 * scale, row_h * 0.42), 5.0 * scale);
                scol = mix(scol, select(u.accent_b.rgb * 0.36, u.border_rgba.rgb, industrial()), 1.0 - smoothstep(-aa, aa, hd));
            }
            let dot_d = select(length(sr - vec2<f32>(-sh.x + 15.0 * scale, ry)) - 2.6 * scale, sd_box(sr - vec2<f32>(-sh.x + 15.0 * scale, ry), vec2<f32>(2.6 * scale), 0.0), industrial());
            scol = mix(scol, select(vec3<f32>(0.42, 0.52, 0.68), u.accent_b.rgb, is_hov), 1.0 - smoothstep(-aa * 0.6, aa * 0.6, dot_d));
            let lw = sh.x * (0.34 + f32((j * 3) % 3) * 0.08);
            let ld = sd_box(sr - vec2<f32>(-sh.x + 26.0 * scale + lw, ry), vec2<f32>(lw, 2.6 * scale), 1.8 * scale);
            scol = mix(scol, vec3<f32>(0.84, 0.90, 0.98), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, ld)) * select(0.75, 1.0, is_hov));
        }
        col = mix(col, scol, sub_m);
    }
    col = mix(col, mix(u.border_rgba.rgb, u.accent_b.rgb, select(0.28, 0.08, industrial())), (1.0 - smoothstep(0.0, 1.3 * scale, abs(d_sub))) * 0.85);

    // Z-Layer 4: Floating arrow tooltip pill with bottom pointer caret
    let tc = u.tip_rect.xy * res;
    let th = u.tip_rect.zw * res;
    let tr = px - tc;
    let body_d = sd_box(tr, th, 8.0 * scale);
    let caret_p = tr - vec2<f32>(0.0, th.y + 3.0 * scale);
    let caret_rot = vec2<f32>(caret_p.x * 0.7071 - caret_p.y * 0.7071, caret_p.x * 0.7071 + caret_p.y * 0.7071);
    let caret_d = sd_box(caret_rot, vec2<f32>(6.0 * scale, 6.0 * scale), 1.0 * scale);
    let tip_d = select(min(body_d, caret_d), body_d, industrial());
    col = apply_shadow(col, tr, th, 8.0 * scale, sh_off * 0.7, sh_blur * 0.65, sh_op * 0.9, tip_d);
    let tip_m = 1.0 - smoothstep(-aa, aa, tip_d);
    if (tip_m > 0.001) {
        var tcol = select(vec3<f32>(0.08, 0.11, 0.18), u.menu_bg.rgb * 1.8, industrial());
        let t_dot = select(length(tr - vec2<f32>(-th.x + 14.0 * scale, 0.0)) - 3.2 * scale, sd_box(tr - vec2<f32>(-th.x + 14.0 * scale, 0.0), vec2<f32>(3.2 * scale), 0.0), industrial());
        tcol = mix(tcol, u.accent_rgba.rgb, 1.0 - smoothstep(-aa * 0.6, aa * 0.6, t_dot));
        let t_bar = sd_box(tr - vec2<f32>(6.0 * scale, 0.0), vec2<f32>(th.x * 0.62, 2.8 * scale), 2.0 * scale);
        tcol = mix(tcol, vec3<f32>(0.90, 0.96, 1.0), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, t_bar)) * 0.92);
        col = mix(col, tcol, tip_m);
    }
    col = mix(col, select(u.accent_rgba.rgb, u.border_rgba.rgb, industrial()), (1.0 - smoothstep(0.0, 1.2 * scale, abs(tip_d))) * 0.65);

    // Industrial tokens are already in display space.
    if (industrial()) { return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0); }
    let expo = max(u.grade_cfg.x, 0.5);
    let mapped = linear_to_srgb(col * expo / (col * expo + vec3<f32>(1.0, 1.0, 1.0)));
    let dith = (hash21(px) - 0.5) / 255.0;
    return vec4<f32>(clamp(mapped + vec3<f32>(dith, dith, dith), vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}

@compute @workgroup_size(16, 16, 1)
fn overlay_surface_render(@builtin(global_invocation_id) gid: vec3<u32>) {
    let w = u32(u.viewport.x);
    let h = u32(u.viewport.y);
    if (gid.x >= w || gid.y >= h) {
        return;
    }
    let rgba = eval_overlay_surface(vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5));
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
    return eval_overlay_surface(in.uv * u.viewport.xy);
}
