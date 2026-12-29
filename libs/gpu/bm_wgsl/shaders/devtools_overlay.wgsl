struct DevtoolsOverlayUniforms {
    viewport: vec4<f32>,
    target_rect: vec4<f32>,
    box_insets: vec4<f32>,
    waterfall_cfg: vec4<f32>,
    guide_cfg: vec4<f32>,
    bg_color: vec4<f32>,
    panel_bg: vec4<f32>,
    border_rgba: vec4<f32>,
    margin_rgba: vec4<f32>,
    padding_rgba: vec4<f32>,
    content_rgba: vec4<f32>,
    warn_rgba: vec4<f32>,
    bad_rgba: vec4<f32>,
    accent_rgba: vec4<f32>,
    grade_cfg: vec4<f32>,
    reserved: vec4<f32>,    // z: edge_mode
};

@group(0) @binding(0) var<uniform> u: DevtoolsOverlayUniforms;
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

fn linear_to_srgb(c: vec3<f32>) -> vec3<f32> {
    let x = max(c, vec3<f32>(0.0, 0.0, 0.0));
    let lo = x * 12.92;
    let hi = vec3<f32>(1.055, 1.055, 1.055) * pow(x, vec3<f32>(1.0 / 2.4, 1.0 / 2.4, 1.0 / 2.4)) - vec3<f32>(0.055, 0.055, 0.055);
    return select(hi, lo, x <= vec3<f32>(0.0031308, 0.0031308, 0.0031308));
}

fn eval_devtools_overlay(px: vec2<f32>) -> vec4<f32> {
    let res = max(u.viewport.xy, vec2<f32>(1.0, 1.0));
    let scale = max(u.reserved.x, 0.5);
    let aa = max(0.85 * scale, 0.75);
    let t = u.viewport.z;

    var col = u.bg_color.rgb;
    let wf_y0 = res.y * clamp(u.waterfall_cfg.x, 0.56, 0.80);

    // Subtle target stage grid
    if (px.y < wf_y0) {
        let g = 28.0 * scale;
        let gd = min(
            abs(fract(px.x / g + 0.5) - 0.5) * g,
            abs(fract(px.y / g + 0.5) - 0.5) * g,
        );
        col += vec3<f32>(0.24, 0.30, 0.42) * (1.0 - smoothstep(0.0, 0.8 * scale, gd)) * select(0.14, 0.085, industrial());
    }

    // 1. Target inspected element box-model (margin -> border -> padding -> content)
    let tc = u.target_rect.xy * res;
    let th = u.target_rect.zw * res;
    let rel = px - tc;
    let margin_px = u.box_insets.x * scale;
    let border_px = u.box_insets.y * scale;
    let pad_px = u.box_insets.z * scale;

    let h_margin = th + vec2<f32>(margin_px, margin_px);
    let h_border = th;
    let h_pad = max(th - vec2<f32>(border_px, border_px), vec2<f32>(4.0, 4.0));
    let h_content = max(h_pad - vec2<f32>(pad_px, pad_px), vec2<f32>(4.0, 4.0));

    let d_margin = sd_box(rel, h_margin, 4.0 * scale);
    let d_border = sd_box(rel, h_border, 4.0 * scale);
    let d_pad = sd_box(rel, h_pad, 2.0 * scale);
    let d_content = sd_box(rel, h_content, 2.0 * scale);

    // Dashed viewport-wide alignment guides along element border edges
    let dash_x = smoothstep(0.35, 0.55, fract(px.x / (10.0 * scale)));
    let dash_y = smoothstep(0.35, 0.55, fract(px.y / (10.0 * scale)));
    let guide_m = select(0.0, 1.0, px.y < wf_y0);
    let gv_l = (1.0 - smoothstep(0.0, 1.0 * scale, abs(rel.x + h_border.x))) * dash_y * guide_m;
    let gv_r = (1.0 - smoothstep(0.0, 1.0 * scale, abs(rel.x - h_border.x))) * dash_y * guide_m;
    let gh_t = (1.0 - smoothstep(0.0, 1.0 * scale, abs(rel.y + h_border.y))) * dash_x * guide_m;
    let gh_b = (1.0 - smoothstep(0.0, 1.0 * scale, abs(rel.y - h_border.y))) * dash_x * guide_m;
    col = mix(col, u.accent_rgba.rgb, clamp(gv_l + gv_r + gh_t + gh_b, 0.0, 1.0) * u.guide_cfg.x);

    // Margin band (amber diagonal hatch)
    let in_margin = (1.0 - smoothstep(-aa, aa, d_margin)) * smoothstep(-aa, aa, d_border);
    if (in_margin > 0.001) {
        let hatch = smoothstep(0.35, 0.65, fract((px.x + px.y) / (9.0 * scale)));
        col = mix(col, u.margin_rgba.rgb, in_margin * mix(select(0.24, 0.14, industrial()), select(0.44, 0.32, industrial()), hatch));
    }
    // Border band (warm yellow)
    let in_border = (1.0 - smoothstep(-aa, aa, d_border)) * smoothstep(-aa, aa, d_pad);
    col = mix(col, u.warn_rgba.rgb, in_border * 0.58);
    // Padding band (emerald)
    let in_pad = (1.0 - smoothstep(-aa, aa, d_pad)) * smoothstep(-aa, aa, d_content);
    col = mix(col, u.padding_rgba.rgb, in_pad * select(0.42, 0.24, industrial()));
    // Content box (cyan)
    let in_content = 1.0 - smoothstep(-aa, aa, d_content);
    col = mix(col, u.content_rgba.rgb, in_content * select(0.42, 0.28, industrial()));
    // Crisp content wireframe crosshairs + center badge
    let cross_x = 1.0 - smoothstep(0.0, 1.0 * scale, abs(rel.x));
    let cross_y = 1.0 - smoothstep(0.0, 1.0 * scale, abs(rel.y));
    col = mix(col, vec3<f32>(0.90, 0.97, 1.0), max(cross_x, cross_y) * in_content * 0.25);
    col = mix(col, u.content_rgba.rgb, (1.0 - smoothstep(0.0, 1.2 * scale, abs(d_border))) * 0.95);

    // Focus-order jump graph (3 numbered badges linked by dashed segments)
    let f0 = vec2<f32>(0.18, 0.22) * res;
    let f1 = tc + vec2<f32>(-h_border.x + 16.0 * scale, -h_border.y + 16.0 * scale);
    let f2 = vec2<f32>(0.78, 0.34) * res;
    let d_f01 = sd_seg(px, f0, f1);
    let d_f12 = sd_seg(px, f1, f2);
    let jump_dash = smoothstep(0.3, 0.55, fract((px.x + px.y * 0.4) / (12.0 * scale)));
    col = mix(col, u.accent_rgba.rgb, (1.0 - smoothstep(0.6 * scale, 1.7 * scale, min(d_f01, d_f12))) * jump_dash * 0.85);
    for (var f: i32 = 0; f < 3; f = f + 1) {
        let fp = select(select(f2, f1, f == 1), f0, f == 0);
        let fd = select(length(px - fp) - 9.0 * scale, sd_box(px - fp, vec2<f32>(6.8 * scale), 2.0 * scale), industrial());
        col = mix(col, u.accent_rgba.rgb, 1.0 - smoothstep(-aa * 0.6, aa * 0.6, fd));
        let inner = select(length(px - fp) - 3.2 * scale, sd_box(px - fp, vec2<f32>(4.8 * scale), 1.0 * scale), industrial());
        col = mix(col, vec3<f32>(0.04, 0.08, 0.14), 1.0 - smoothstep(-aa * 0.6, aa * 0.6, inner));
    }

    // 2. Bottom 48-frame stacked GPU budget waterfall histogram
    if (px.y >= wf_y0) {
        col = u.panel_bg.rgb;
        col = mix(col, u.border_rgba.rgb, (1.0 - smoothstep(0.0, 1.2 * scale, abs(px.y - wf_y0))) * 0.9);
        let pad_x = 18.0 * scale;
        let pad_y = 14.0 * scale;
        let plot_w = max(res.x - pad_x * 2.0, 1.0);
        let plot_h = max(res.y - wf_y0 - pad_y * 2.0, 1.0);
        let plot_y1 = res.y - pad_y;
        let n_frames = 48.0;
        let fx = (px.x - pad_x) / plot_w;
        if (fx >= 0.0 && fx < 1.0 && px.y >= wf_y0 + pad_y && px.y <= plot_y1) {
            let fi = floor(fx * n_frames);
            let cell_u = fract(fx * n_frames);
            let bar_mask = smoothstep(0.08, 0.16, cell_u) * (1.0 - smoothstep(0.84, 0.92, cell_u));
            let s1 = 0.24 + 0.16 * abs(sin(fi * 0.42 + t * 0.8));
            let s2 = 0.14 + 0.12 * abs(cos(fi * 0.71 + t * 0.6));
            let spike = select(0.0, 0.28, abs(fi - 31.0) < 0.5 || abs(fi - 32.0) < 0.5);
            let total_h = clamp(s1 + s2 + spike, 0.1, 0.96);
            let h1 = s1 * plot_h;
            let h2 = (s1 + s2) * plot_h;
            let ht = total_h * plot_h;
            let dist_bot = plot_y1 - px.y;
            if (dist_bot < ht) {
                var bcol = u.content_rgba.rgb;
                if (dist_bot >= h1 && dist_bot < h2) {
                    bcol = u.padding_rgba.rgb;
                } else if (dist_bot >= h2) {
                    bcol = select(u.warn_rgba.rgb, u.bad_rgba.rgb, total_h > 0.68);
                }
                col = mix(col, bcol, bar_mask * select(0.92, 0.79, industrial()));
            }
            // 16.67 ms (60 fps) budget threshold dashed line
            let bud_y = plot_y1 - plot_h * clamp(u.waterfall_cfg.y, 0.35, 0.85);
            let bud_d = abs(px.y - bud_y);
            let bud_dash = smoothstep(0.3, 0.55, fract(px.x / (10.0 * scale)));
            col = mix(col, u.bad_rgba.rgb, (1.0 - smoothstep(0.0, 1.2 * scale, bud_d)) * bud_dash * 0.92);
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
fn devtools_overlay_render(@builtin(global_invocation_id) gid: vec3<u32>) {
    let w = u32(u.viewport.x);
    let h = u32(u.viewport.y);
    if (gid.x >= w || gid.y >= h) {
        return;
    }
    let rgba = eval_devtools_overlay(vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5));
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
    return eval_devtools_overlay(in.uv * u.viewport.xy);
}
