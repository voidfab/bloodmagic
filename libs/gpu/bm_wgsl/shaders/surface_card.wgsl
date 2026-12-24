// bm_wgsl / surface_card.wgsl — Core SDF rounded card primitive for chrome, dock & overlay.
// Single-source WGSL: compiles via bnaga to Metal 2.4, Vulkan SPIR-V, DX12 HLSL & WebGPU.
// Uniform layout: 16 x vec4<f32> = 64 floats = 256 bytes.

struct SurfaceCardUniforms {
    viewport: vec4<f32>,      // x: width, y: height, z: time_s, w: pack_bgra
    card_rect: vec4<f32>,     // x: cx, y: cy, z: half_w, w: half_h (norm 0..1)
    card_style: vec4<f32>,    // x: corner_r_px, y: squircle_n, z: border_px, w: frost_strength
    shadow_cfg: vec4<f32>,    // x: offset_x_px, y: offset_y_px, z: blur_px, w: opacity
    pointer_cfg: vec4<f32>,   // x: ptr_x_norm, y: ptr_y_norm, z: rim_intensity, w: rim_width_px
    tint_rgba: vec4<f32>,     // rgb: glass tint, w: tint_alpha
    border_rgba: vec4<f32>,   // rgb: hairline border color, w: border_alpha
    accent_rgba: vec4<f32>,   // rgb: primary accent glow, w: accent_strength
    badge_rect: vec4<f32>,    // x: cx, y: cy, z: half_w, w: half_h (local card norm -1..1)
    tile_cfg: vec4<f32>,      // x: show_tiles, y: tile_count, z: active_idx, w: tile_radius_px
    bg_top: vec4<f32>,        // rgb: backdrop top color, w: grid_alpha
    bg_bot: vec4<f32>,        // rgb: backdrop bottom color, w: orb_intensity
    sheen_cfg: vec4<f32>,     // x: top_caustic, y: inner_glow, z: grain_amp, w: elevation_z
    secondary_a: vec4<f32>,   // rgb: secondary orb color, w: orb_speed
    secondary_b: vec4<f32>,   // rgb: tertiary orb color, w: exposure
    reserved: vec4<f32>,      // x: dpi_scale, y: frame_idx, z: edge_mode, w: checksum_tag
};

@group(0) @binding(0) var<uniform> u: SurfaceCardUniforms;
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

fn sd_squircle(p: vec2<f32>, b: vec2<f32>, r_in: f32, n_exp: f32) -> f32 {
    let edge_mode = abs(u.reserved.z);
    if (edge_mode >= 2.0 && edge_mode < 3.5) {
        let q0 = abs(p) - b;
        let edge = max(q0.x, q0.y);
        if (edge_mode < 2.5) { return edge; }
        let cut = min(max(0.0, r_in * 0.65), min(b.x, b.y) * 0.62);
        return max(edge, (abs(p.x - p.y) - b.x - b.y + cut) * 0.70710678);
    }
    let r = min(r_in, min(b.x, b.y) * 0.96);
    let inner = max(b - vec2<f32>(r, r), vec2<f32>(0.0, 0.0));
    let q = abs(p) - inner;
    let qp = max(q, vec2<f32>(0.0, 0.0));
    let q2 = qp * qp;
    let q4 = q2 * q2;
    let l4 = sqrt(sqrt(q4.x + q4.y));
    let l2 = length(qp);
    let blend = clamp((n_exp - 2.0) * 0.5, 0.0, 1.0);
    return mix(l2, l4, blend) + min(max(q.x, q.y), 0.0) - r;
}

fn linear_to_srgb(c: vec3<f32>) -> vec3<f32> {
    let x = max(c, vec3<f32>(0.0, 0.0, 0.0));
    let lo = x * 12.92;
    let hi = vec3<f32>(1.055, 1.055, 1.055) * pow(x, vec3<f32>(1.0 / 2.4, 1.0 / 2.4, 1.0 / 2.4)) - vec3<f32>(0.055, 0.055, 0.055);
    return select(hi, lo, x <= vec3<f32>(0.0031308, 0.0031308, 0.0031308));
}

fn backdrop_color(px: vec2<f32>, res: vec2<f32>, scale: f32, blur_mix: f32) -> vec3<f32> {
    let uv = px / res;
    let t = u.viewport.z * max(u.secondary_a.w, 0.0);
    var col = mix(u.bg_top.rgb, u.bg_bot.rgb, clamp(uv.y * 0.95 + uv.x * 0.15, 0.0, 1.0));

    // Ambient luminous orbs behind the frosted glass card so tint & frost visibly refract.
    let orb_a_pos = vec2<f32>(0.28 + sin(t * 0.6) * 0.04, 0.34 + cos(t * 0.5) * 0.04) * res;
    let orb_b_pos = vec2<f32>(0.73 + cos(t * 0.45) * 0.04, 0.66 + sin(t * 0.55) * 0.03) * res;
    let orb_c_pos = vec2<f32>(0.62, 0.24) * res;
    let spread = mix(1.0, 1.65, blur_mix);
    let r_a = min(res.x, res.y) * 0.36 * spread;
    let r_b = min(res.x, res.y) * 0.33 * spread;
    let r_c = min(res.x, res.y) * 0.28 * spread;
    let g_a = exp(-dot(px - orb_a_pos, px - orb_a_pos) / max(r_a * r_a, 1.0));
    let g_b = exp(-dot(px - orb_b_pos, px - orb_b_pos) / max(r_b * r_b, 1.0));
    let g_c = exp(-dot(px - orb_c_pos, px - orb_c_pos) / max(r_c * r_c, 1.0));
    let orb_k = u.bg_bot.w * mix(1.0, 0.88, blur_mix);
    col += u.accent_rgba.rgb * g_a * 0.55 * orb_k;
    col += u.secondary_a.rgb * g_b * 0.48 * orb_k;
    col += u.secondary_b.rgb * g_c * 0.32 * orb_k;

    // Architectural diagonal ribbon streaks (softened cleanly under frosted glass).
    let diag = sin((uv.x * 9.0 + uv.y * 5.0 - t * 0.15) * 3.14159265) * 0.5 + 0.5;
    let band = smoothstep(0.62, 0.98, diag) * mix(0.065, 0.025, blur_mix);
    col += mix(u.accent_rgba.rgb, u.secondary_a.rgb, uv.x) * band;

    // Subtle crisp dot grid on sharp backdrop.
    let grid_step = 28.0 * scale;
    let gv = (fract(px / grid_step) - vec2<f32>(0.5, 0.5)) * grid_step;
    let dot_mask = smoothstep(1.6 * scale, 0.4 * scale, length(gv));
    let grid_fade = mix(1.0, 0.16, blur_mix);
    col += vec3<f32>(0.42, 0.52, 0.68) * dot_mask * u.bg_top.w * grid_fade;
    return col;
}

// The industrial card uses the same footprint, pointer and tile controls.
// Keep the small display legible at thumbnail scale without a text atlas.
fn industrial_surface(px: vec2<f32>, res: vec2<f32>, scale: f32) -> vec4<f32> {
    let extent = max(u.card_rect.zw * res, vec2<f32>(1.0));
    let rel = px - u.card_rect.xy * res;
    let d = sd_squircle(rel, extent, u.card_style.x * scale, 2.0);
    let aa = max(0.7, 0.55 * scale);
    let bg = u.bg_top.rgb;
    if (d > aa) { return vec4<f32>(bg, 1.0); }

    let uv = rel / extent;
    let rule = u.border_rgba.rgb;
    let ink = u.secondary_b.rgb;
    var face = u.tint_rgba.rgb;
    let pointer = length(px - u.pointer_cfg.xy * res) / max(1.0, u.pointer_cfg.w * scale);
    face += vec3<f32>(u.pointer_cfg.z * exp(-pointer) * 0.52);

    let header = uv.y < -0.38;
    if (header) {
        face = mix(face, u.bg_bot.rgb, 0.36);
        let mark = abs(rel - u.badge_rect.xy * extent);
        if (mark.x < u.badge_rect.z * extent.x && mark.y < 4.0 * scale) { face = ink; }
        if (uv.x > -0.76 && uv.x < -0.46 && abs(rel.y + extent.y * 0.48) < 2.0 * scale) {
            face = u.secondary_a.rgb;
        }
        if (uv.x > 0.52 && uv.x < 0.88 && abs(uv.y + 0.69) < 0.065 && fract(uv.x * 38.0) < 0.68) {
            face = select(rule, u.accent_rgba.rgb, uv.x < 0.79);
        }
    }
    if (abs(rel.y + 0.38 * extent.y) < 0.60 * scale) { face = rule; }

    if (u.tile_cfg.x > 0.5 && !header) {
        let count = clamp(floor(u.tile_cfg.y), 1.0, 12.0);
        let index = clamp(floor((uv.x + 0.92) / 1.84 * count), 0.0, count - 1.0);
        let selected = index == floor(u.tile_cfg.z);
        let half_size = extent * vec2<f32>(0.85 / count, 0.48);
        let center = vec2<f32>(-0.92 + 1.84 * (index + 0.5) / count, 0.26);
        let p = rel - center * extent;
        let sd = sd_squircle(p, half_size, u.tile_cfg.w * scale, 2.0);
        let local = p / half_size;
        let key = select(u.secondary_a.rgb, u.accent_rgba.rgb, selected);
        var tile = mix(bg, face, 0.20);
        if (abs(local.x) < 0.81 && local.y > -0.76 && local.y < 0.35) {
            let x = (local.x + 0.81) * 9.8;
            let wave = floor(x) * 0.46 + u.viewport.z * 2.0 + index;
            let h = 0.52 + 0.28 * sin(wave) + 0.15 * cos(wave * 2.42 + index);
            if (local.y > 0.35 - h && fract(x) < 0.72) { tile = key; }
        }
        if (local.x > -0.81 && local.x < 0.10 && abs(p.y - half_size.y * 0.68) < 2.6 * scale) {
            tile = ink;
        }
        face = mix(face, tile, 1.0 - smoothstep(-aa, aa, sd));
        face = mix(face, rule, 1.0 - smoothstep(0.0, scale * 1.1, abs(sd)));
        if (selected && abs(local.x) < 0.88 && abs(p.y - half_size.y) < 1.5 * scale) {
            face = key;
        }
    }
    let edge = 1.0 - smoothstep(0.0, u.card_style.z * scale + aa, abs(d));
    let col = mix(face, rule, edge);
    return vec4<f32>(mix(bg, col, 1.0 - smoothstep(-aa, aa, d)), 1.0);
}

fn eval_surface_card(px: vec2<f32>) -> vec4<f32> {
    let res = max(u.viewport.xy, vec2<f32>(1.0, 1.0));
    let scale = max(u.reserved.x, 0.5);
    if (industrial()) { return industrial_surface(px, res, scale); }
    let sharp_bg = backdrop_color(px, res, scale, 0.0);
    var col = sharp_bg;

    let card_center = u.card_rect.xy * res;
    let card_half = u.card_rect.zw * res;
    let rel = px - card_center;
    let corner_r = u.card_style.x * scale;
    let n_exp = u.card_style.y;
    let border_w = max(u.card_style.z * scale, 0.75);

    let d_card = sd_squircle(rel, card_half, corner_r, n_exp);

    // Multi-layer elevation shadow (directional key + wide ambient occlusion).
    let sh_off = u.shadow_cfg.xy * scale;
    let sh_blur = max(u.shadow_cfg.z * scale, 1.0);
    let d_sh_key = sd_squircle(rel - sh_off, card_half * 0.995, corner_r, n_exp);
    let d_sh_ao = sd_squircle(rel - sh_off * 0.35, card_half * 0.998, corner_r, n_exp);
    let sh_key = (1.0 - smoothstep(-sh_blur * 0.25, sh_blur * 1.15, d_sh_key)) * u.shadow_cfg.w;
    let sh_ao = (1.0 - smoothstep(-sh_blur * 0.1, sh_blur * 0.45, d_sh_ao)) * (u.shadow_cfg.w * 0.62);
    let shadow_mask = clamp(sh_key + sh_ao, 0.0, 0.85) * smoothstep(-1.0, 1.5, d_card);
    col *= (1.0 - shadow_mask);

    // Frosted-glass card interior (edge-shifted blur sample + tint + grain + top sheen).
    let aa = max(1.0 * scale * 0.75, 0.8);
    let card_mask = 1.0 - smoothstep(-aa, aa, d_card);
    if (card_mask > 0.001) {
        let frost = clamp(u.card_style.w, 0.0, 1.0);
        let refract_off = normalize(rel + vec2<f32>(1e-4, 1e-4)) * (exp(-max(-d_card, 0.0) / (26.0 * scale)) * 10.0 * scale * frost);
        let blur_bg = backdrop_color(px - refract_off, res, scale, frost);
        let grain = (hash21(floor(px)) - 0.5) * u.sheen_cfg.z;
        var glass = mix(blur_bg * 1.06 + vec3<f32>(0.015, 0.02, 0.03), u.tint_rgba.rgb, u.tint_rgba.w);
        glass += vec3<f32>(grain, grain, grain);

        // Top-to-bottom subtle specular surface gradient.
        let local_uv = rel / max(card_half, vec2<f32>(1.0, 1.0));
        let vertical_sheen = pow(clamp(1.0 - (local_uv.y * 0.5 + 0.5), 0.0, 1.0), 2.2) * u.sheen_cfg.x;
        glass += vec3<f32>(0.78, 0.88, 1.0) * vertical_sheen * 0.14;

        // Inner top caustic band just inside upper edge.
        let caustic = exp(-max(-d_card, 0.0) / (14.0 * scale)) * clamp(-local_uv.y * 0.9 + 0.15, 0.0, 1.0);
        glass += mix(vec3<f32>(0.82, 0.92, 1.0), u.accent_rgba.rgb, 0.45) * caustic * u.sheen_cfg.y * 0.22;

        // Pointer radial frosted luminance lift inside glass.
        let ptr_px = u.pointer_cfg.xy * res;
        let ptr_dist = length(px - ptr_px);
        let ptr_glow = exp(-ptr_dist / (min(card_half.x, card_half.y) * 1.15));
        glass += mix(u.accent_rgba.rgb, vec3<f32>(0.92, 0.97, 1.0), 0.5) * ptr_glow * 0.12 * u.pointer_cfg.z;

        // Subtle header divider & 3 frosted mini-tiles to visualize nested card primitives.
        if (u.tile_cfg.x > 0.5) {
            let div_y = -card_half.y * 0.34;
            let div_mask = (1.0 - smoothstep(0.0, 1.1 * scale, abs(rel.y - div_y)))
                * (1.0 - smoothstep(card_half.x * 0.84, card_half.x * 0.87, abs(rel.x)));
            glass = mix(glass, vec3<f32>(0.82, 0.90, 1.0), div_mask * 0.16);

            // Header badge pill (left-aligned inside card top row).
            let bh = vec2<f32>(card_half.x * 0.24, card_half.y * 0.14);
            let bc = vec2<f32>(-card_half.x * 0.56, -card_half.y * 0.62);
            let db = sd_squircle(rel - bc, bh, bh.y * 0.95, 2.2);
            let bfill = 1.0 - smoothstep(-aa, aa, db);
            let brim = 1.0 - smoothstep(0.0, 1.2 * scale, abs(db));
            glass = mix(glass, u.accent_rgba.rgb * 0.42 + vec3<f32>(0.05, 0.08, 0.12), bfill * 0.68);
            glass += u.accent_rgba.rgb * brim * 0.72;

            // Status indicator dot inside badge.
            let dot_d = length(rel - (bc + vec2<f32>(-bh.x * 0.62, 0.0))) - bh.y * 0.28;
            let dot_a = 1.0 - smoothstep(-aa * 0.6, aa * 0.8, dot_d);
            let dot_halo = exp(-max(dot_d, 0.0) / (6.0 * scale)) * 0.55;
            glass += vec3<f32>(0.30, 0.96, 0.72) * dot_halo;
            glass = mix(glass, vec3<f32>(0.55, 1.0, 0.84), dot_a);

            // Three schematic shimmer skeleton bars in header right.
            for (var k: i32 = 0; k < 2; k = k + 1) {
                let fy = -card_half.y * (0.68 - f32(k) * 0.14);
                let hw = card_half.x * select(0.26, 0.17, k == 1);
                let bar_c = vec2<f32>(card_half.x * 0.12 + hw * 0.5, fy);
                let d_bar = sd_squircle(rel - bar_c, vec2<f32>(hw, 4.5 * scale), 4.0 * scale, 2.0);
                let bm = 1.0 - smoothstep(-aa * 0.5, aa * 0.7, d_bar);
                glass = mix(glass, vec3<f32>(0.78, 0.86, 0.98), bm * select(0.28, 0.16, k == 1));
            }

            // Three frosted sub-tiles inside lower card body.
            let active_i = i32(floor(u.tile_cfg.z + 0.5));
            let t_half = vec2<f32>(card_half.x * 0.245, card_half.y * 0.44);
            let t_gap = card_half.x * 0.56;
            for (var i: i32 = 0; i < 3; i = i + 1) {
                let tc = vec2<f32>((f32(i) - 1.0) * t_gap, card_half.y * 0.24);
                let tr = rel - tc;
                let dt = sd_squircle(tr, t_half, u.tile_cfg.w * scale, 3.0);
                let tfill = 1.0 - smoothstep(-aa, aa, dt);
                let trim = 1.0 - smoothstep(0.0, 1.15 * scale, abs(dt));
                let is_act = (i == active_i);
                let tile_col = select(vec3<f32>(0.10, 0.13, 0.19), mix(u.accent_rgba.rgb * 0.35, vec3<f32>(0.12, 0.18, 0.28), 0.5), is_act);
                glass = mix(glass, tile_col, tfill * select(0.56, 0.74, is_act));
                let bar_c2 = vec2<f32>(-t_half.x * 0.15, t_half.y * 0.38);
                let bar_w2 = t_half.x * (0.48 + f32(i) * 0.11);
                let d_prog = sd_squircle(tr - bar_c2, vec2<f32>(bar_w2, 4.0 * scale), 3.5 * scale, 2.0);
                let pm = 1.0 - smoothstep(-aa * 0.5, aa * 0.7, d_prog);
                let bar_col = select(vec3<f32>(0.42, 0.62, 0.90), u.accent_rgba.rgb, is_act);
                glass = mix(glass, bar_col, pm * select(0.55, 0.92, is_act));
                let top_dot = length(tr - vec2<f32>(-t_half.x * 0.58, -t_half.y * 0.42)) - 8.5 * scale;
                let td = 1.0 - smoothstep(-aa * 0.6, aa * 0.8, top_dot);
                glass = mix(glass, select(vec3<f32>(0.55, 0.65, 0.82), u.secondary_a.rgb, i == 2), td * 0.75);
                let edge_tint = select(vec3<f32>(0.68, 0.78, 0.92), u.accent_rgba.rgb, is_act);
                glass += edge_tint * trim * select(0.20, 0.78, is_act);
            }
        }

        // Crisp inner hairline bevel.
        let inner_bevel = exp(-max(-d_card, 0.0) / (1.8 * scale)) * 0.12;
        glass += vec3<f32>(0.90, 0.95, 1.0) * inner_bevel;
        col = mix(col, glass, card_mask);
    }

    // Crisp hairline border + pointer specular rim-light hugging card perimeter.
    let ptr_px2 = u.pointer_cfg.xy * res;
    let d_border = abs(d_card + border_w * 0.45);
    let hairline = 1.0 - smoothstep(border_w * 0.35, border_w * 1.15, d_border);
    let to_ptr = normalize(ptr_px2 - card_center + vec2<f32>(1e-4, 1e-4));
    let dir_p = normalize(rel + vec2<f32>(1e-4, 1e-4));
    let align_ptr = pow(clamp(dot(dir_p, to_ptr), 0.0, 1.0), 3.0);
    let ptr_rim_falloff = exp(-length(px - ptr_px2) / max(u.pointer_cfg.w * scale * 2.2, 24.0 * scale));
    let rim_boost = (align_ptr * 0.75 + ptr_rim_falloff * 1.15) * u.pointer_cfg.z;
    let opp_rim = pow(clamp(dot(dir_p, -to_ptr), 0.0, 1.0), 4.0) * 0.35 * u.pointer_cfg.z;

    let base_border_col = u.border_rgba.rgb * u.border_rgba.w;
    let spec_col = mix(vec3<f32>(0.94, 0.98, 1.0), u.accent_rgba.rgb, 0.35);
    col += base_border_col * hairline;
    col += spec_col * hairline * rim_boost * 1.25;
    col += u.secondary_a.rgb * hairline * opp_rim * 0.75;

    // Subtle pointer specular halo beacon.
    let dp = length(px - ptr_px2);
    col += vec3<f32>(0.88, 0.96, 1.0) * exp(-dp / (14.0 * scale)) * 0.24 * u.pointer_cfg.z;
    col += vec3<f32>(1.0, 1.0, 1.0) * (1.0 - smoothstep(1.2 * scale, 3.2 * scale, dp)) * 0.65 * u.pointer_cfg.z;

    // Subtle edge vignette + dither against 8-bit banding.
    let uv_c = px / res - vec2<f32>(0.5, 0.5);
    col *= clamp(1.0 - dot(uv_c, uv_c) * 0.42, 0.62, 1.0);
    let expo = max(u.secondary_b.w, 0.5);
    let mapped = linear_to_srgb(col * expo / (col * expo + vec3<f32>(1.0, 1.0, 1.0)));
    let dith = (hash21(px) - 0.5) / 255.0;
    return vec4<f32>(clamp(mapped + vec3<f32>(dith, dith, dith), vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}

@compute @workgroup_size(16, 16, 1)
fn surface_card_render(@builtin(global_invocation_id) gid: vec3<u32>) {
    let w = u32(u.viewport.x);
    let h = u32(u.viewport.y);
    if (gid.x >= w || gid.y >= h) {
        return;
    }
    let rgba = eval_surface_card(vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5));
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
    return eval_surface_card(in.uv * u.viewport.xy);
}
