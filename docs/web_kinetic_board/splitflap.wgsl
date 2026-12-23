struct SplitFlapUniforms {
    width: f32,
    height: f32,
    time_s: f32,
    alert_mix: f32,

    board_x: f32,
    board_y: f32,
    board_w: f32,
    board_h: f32,

    rows: f32,
    cols: f32,
    light_x: f32,
    light_y: f32,

    light_z: f32,
    light_warmth: f32,
    vfd_x: f32,
    vfd_y: f32,

    vfd_w: f32,
    vfd_h: f32,
    vfd_chars: f32,
    vfd_brightness: f32,

    nixie_x: f32,
    nixie_y: f32,
    nixie_w: f32,
    nixie_h: f32,

    nixie_count: f32,
    nixie_warmth: f32,
    nixie_power: f32,
    vfd_flicker: f32,

    atlas_w: f32,
    atlas_h: f32,
    tile_w: f32,
    tile_h: f32,
};

struct FlapCellGpu {
    cur_char: f32,
    next_char: f32,
    flip_angle: f32,
    bounce: f32,
    cur_color: f32,
    next_color: f32,
    scuff_seed: f32,
    highlight: f32,
};

struct NixieTubeGpu {
    digit: f32,
    prev_digit: f32,
    flicker: f32,
    decimal: f32,
};

@group(0) @binding(0) var<uniform> u: SplitFlapUniforms;
@group(0) @binding(1) var<storage, read> cells: array<FlapCellGpu>;
@group(0) @binding(2) var<storage, read> vfd_masks: array<u32>;
@group(0) @binding(3) var<storage, read> nixies: array<NixieTubeGpu>;
@group(0) @binding(4) var atlas_tex: texture_2d<f32>;
@group(0) @binding(5) var atlas_samp: sampler;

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

fn sf_clamp01(x: f32) -> f32 {
    return clamp(x, 0.0, 1.0);
}

fn sf_hash21(p_in: vec2<f32>) -> f32 {
    var p = fract(p_in * vec2<f32>(127.34, 311.71));
    p += vec2<f32>(dot(p, p + vec2<f32>(34.53)));
    return fract(p.x * p.y);
}

fn sf_noise2(p: vec2<f32>) -> f32 {
    let i = floor(p);
    var f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    let a = sf_hash21(i);
    let b = sf_hash21(i + vec2<f32>(1.0, 0.0));
    let c = sf_hash21(i + vec2<f32>(0.0, 1.0));
    let d = sf_hash21(i + vec2<f32>(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

fn sf_sd_round_box(p: vec2<f32>, b: vec2<f32>, r: f32) -> f32 {
    let q = abs(p) - b + vec2<f32>(r);
    return min(max(q.x, q.y), 0.0) + length(max(q, vec2<f32>(0.0))) - r;
}

fn sf_sd_segment(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
    let pa = p - a;
    let ba = b - a;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    return length(pa - ba * h);
}

fn sf_sd_arc(p: vec2<f32>, center: vec2<f32>, radius: f32, a0: f32, a1: f32) -> f32 {
    let q = p - center;
    let ang = atan2(q.y, q.x);
    let mid = 0.5 * (a0 + a1);
    let half_span = 0.5 * (a1 - a0);
    var d_ang = ang - mid;
    d_ang = d_ang - 6.2831853 * floor((d_ang + 3.14159265) / 6.2831853);
    let clamped = clamp(d_ang, -half_span, half_span);
    let target_a = mid + clamped;
    let closest = center + vec2<f32>(cos(target_a), sin(target_a)) * radius;
    return length(p - closest);
}

fn sf_sample_glyph(char_idx: u32, uv: vec2<f32>) -> f32 {
    let valid = char_idx > 0u && char_idx < 48u && uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0;
    let safe_idx = min(char_idx, 47u);
    let tx = f32(safe_idx & 7u);
    let ty = f32(safe_idx >> 3u);
    let px = tx * u.tile_w + clamp(uv.x, 0.01, 0.99) * (u.tile_w - 1.0);
    let py = ty * u.tile_h + clamp(uv.y, 0.01, 0.99) * (u.tile_h - 1.0);
    let auv = vec2<f32>((px + 0.5) / u.atlas_w, (py + 0.5) / u.atlas_h);
    let s = textureSampleLevel(atlas_tex, atlas_samp, auv, 0.0).r;
    return select(0.0, s, valid);
}

struct FlapPalette {
    card_alb: vec3<f32>,
    ink_alb: vec3<f32>,
};

fn sf_flap_palette(color_id: u32) -> FlapPalette {
    if (color_id == 1u) {
        return FlapPalette(vec3<f32>(0.76, 0.44, 0.03), vec3<f32>(0.035, 0.032, 0.028));
    } else if (color_id == 2u) {
        return FlapPalette(vec3<f32>(0.64, 0.055, 0.068), vec3<f32>(0.96, 0.94, 0.91));
    } else if (color_id == 3u) {
        return FlapPalette(vec3<f32>(0.055, 0.36, 0.19), vec3<f32>(0.93, 0.96, 0.92));
    } else if (color_id == 4u) {
        return FlapPalette(vec3<f32>(0.72, 0.67, 0.56), vec3<f32>(0.045, 0.045, 0.050));
    }
    return FlapPalette(vec3<f32>(0.032, 0.035, 0.040), vec3<f32>(0.92, 0.90, 0.84));
}

fn sf_shade_card_surface(
    card_uv: vec2<f32>,
    local_xy: vec2<f32>,
    half_ext: vec2<f32>,
    char_idx: u32,
    color_id: u32,
    N: vec3<f32>,
    L: vec3<f32>,
    V: vec3<f32>,
    scuff_seed: f32,
    warmth: f32
) -> vec3<f32> {
    let pal = sf_flap_palette(color_id);
    let grain = (sf_noise2(card_uv * vec2<f32>(38.0, 54.0) + vec2<f32>(scuff_seed * 19.0, 0.0)) - 0.5) * 0.014;
    let scuff = (sf_noise2(vec2<f32>(card_uv.x * 24.0 + scuff_seed * 13.0, card_uv.y * 5.0)) - 0.5) * 0.012;
    let glyph = sf_sample_glyph(char_idx, card_uv);

    let alb = mix(pal.card_alb + vec3<f32>(grain + scuff), pal.ink_alb + vec3<f32>(grain * 0.45), glyph);

    let edge_x = 1.0 - smoothstep(0.0, 2.2, half_ext.x - abs(local_xy.x));
    let edge_y = 1.0 - smoothstep(0.0, 2.0, half_ext.y - abs(local_xy.y));
    let bevel = max(edge_x, edge_y);

    let light_col = mix(vec3<f32>(0.96, 0.98, 1.02), vec3<f32>(1.12, 0.90, 0.68), sf_clamp01(warmth));
    let ndl = max(dot(N, L), 0.0);
    let H = normalize(V + L);
    let ndh = max(dot(N, H), 0.0);

    let ink_luma = dot(pal.ink_alb, vec3<f32>(0.299, 0.587, 0.114));
    let spec_pow = mix(28.0, 72.0, glyph);
    let ink_spec = mix(0.035, 0.14, sf_clamp01(ink_luma));
    let spec_str = mix(0.08, ink_spec, glyph) + bevel * 0.14;
    let spec = pow(ndh, spec_pow) * spec_str * (0.35 + 0.65 * ndl);

    let ambient = alb * vec3<f32>(0.24, 0.25, 0.28);
    let diffuse = alb * light_col * (0.86 * ndl);
    var col = ambient + diffuse + light_col * spec;
    col += light_col * bevel * (0.045 + 0.055 * max(N.z, 0.0));
    return col;
}

fn sf_shade_flap_cell(
    bg_col: vec3<f32>,
    p: vec2<f32>,
    cell_center: vec2<f32>,
    cell_size: vec2<f32>,
    cell: FlapCellGpu,
    light_pos: vec3<f32>,
    warmth: f32
) -> vec3<f32> {
    let q = p - cell_center;
    let card_half = vec2<f32>(cell_size.x * 0.435, cell_size.y * 0.445);
    let bay_half = vec2<f32>(cell_size.x * 0.472, cell_size.y * 0.478);

    let d_bay = sf_sd_round_box(q, bay_half, 3.2);
    if (d_bay > 1.5) {
        return bg_col;
    }

    let bay_mask = smoothstep(1.0, -0.8, d_bay);
    let L = normalize(vec3<f32>(light_pos.x - p.x, light_pos.y - p.y, max(light_pos.z, 220.0)));
    let V = vec3<f32>(0.0, 0.0, 1.0);

    var col = vec3<f32>(0.008, 0.009, 0.011);
    let bay_rim = exp(-abs(d_bay + 0.6) * 2.2);
    let top_rim_hl = sf_clamp01(-q.y / bay_half.y) * 0.4 + 0.25;
    col += vec3<f32>(0.075, 0.080, 0.092) * bay_rim * top_rim_hl;

    if (abs(q.x) > card_half.x - 0.5 && abs(q.x) < bay_half.x - 0.6 && abs(q.y) < card_half.y) {
        let leaf_stripes = 0.5 + 0.5 * sin(q.y * 2.4);
        col = mix(col, vec3<f32>(0.032, 0.034, 0.038), leaf_stripes * 0.45);
    }

    let cur_ch = u32(cell.cur_char + 0.5);
    let nxt_ch = u32(cell.next_char + 0.5);
    let cur_col = u32(cell.cur_color + 0.5);
    let nxt_col = u32(cell.next_color + 0.5);
    let theta = clamp(cell.flip_angle, 0.0, 3.14159265);
    let is_flipping = theta > 0.015 && theta < 3.126;
    let split_gap = 1.05;

    // 1. STATIC BASE CARD
    let d_card = sf_sd_round_box(q, card_half, 2.4);
    if (d_card < 1.0 && abs(q.y) >= split_gap * 0.6) {
        let card_m = smoothstep(0.8, -0.7, d_card);
        let upper_half = q.y < 0.0;
        let static_ch = select(cur_ch, nxt_ch, upper_half && is_flipping);
        let static_cid = select(cur_col, nxt_col, upper_half && is_flipping);
        let bounce_tilt = select(cell.bounce, 0.0, upper_half);
        let uv = vec2<f32>((q.x / card_half.x) * 0.5 + 0.5, (q.y / card_half.y) * 0.5 + 0.5);
        let glyph_uv = vec2<f32>((uv.x - 0.5) * 1.12 + 0.5, (uv.y - 0.5) * 1.04 + 0.5);

        let N_static = normalize(vec3<f32>(0.0, sin(bounce_tilt) * 1.4, cos(bounce_tilt)));
        var c_static = sf_shade_card_surface(glyph_uv, q, card_half, static_ch, static_cid, N_static, L, V, cell.scuff_seed, warmth);

        let hinge_ao = 1.0 - 0.34 * exp(-abs(q.y) * 0.55);
        let top_ao = select(1.0, 1.0 - 0.28 * exp(-(card_half.y + q.y) * 0.42), upper_half);
        c_static *= hinge_ao * top_ao;

        // Dynamic cast shadow from rotating flap onto lower static card
        if (!upper_half && is_flipping) {
            let y_norm = sf_clamp01(q.y / card_half.y);
            if (theta < 1.5707963) {
                let sin_t = sin(theta);
                let sh_reach = 0.18 + sin_t * 0.96;
                let sh_soft = 0.08 + sin_t * 0.15;
                let sh_occ = 1.0 - smoothstep(sh_reach - sh_soft, sh_reach + sh_soft * 0.55, y_norm);
                let sh_depth = 0.34 + 0.60 * sin_t;
                c_static *= (1.0 - sh_occ * sh_depth);
            } else {
                let alpha = 3.14159265 - theta;
                let lead_y = cos(alpha) / max(1.0 - sin(alpha) / 3.1, 0.50);
                let ahead = y_norm - lead_y;
                if (ahead > -0.02 && ahead < 0.40) {
                    let sh_occ = exp(-max(ahead, 0.0) * 7.8) * sin(alpha);
                    c_static *= (1.0 - sh_occ * 0.78);
                }
            }
        }

        if (upper_half && is_flipping && theta < 1.5707963) {
            let peel_sh = 1.0 - 0.58 * cos(theta) * exp(-abs(q.y / card_half.y) * 0.9);
            c_static *= peel_sh;
        }

        col = mix(col, c_static, card_m);
    }

    // 2. TRUE 3D PERSPECTIVE ROTATING FLAP CARD
    if (is_flipping) {
        let D_cam = 3.1;
        if (theta < 1.5707963) {
            let ct = cos(theta);
            let st = sin(theta);
            let y_proj = q.y / card_half.y;
            if (y_proj <= 0.02) {
                let denom = ct - (y_proj * st) / D_cam;
                if (denom > 0.025) {
                    let r_card = (-y_proj) / denom;
                    if (r_card >= 0.0 && r_card <= 1.035) {
                        let z_3d = r_card * st;
                        let persp = 1.0 / max(1.0 - z_3d / D_cam, 0.45);
                        let x_card = q.x / persp;
                        let card_pt = vec2<f32>(x_card, -r_card * card_half.y);
                        let d_rot = sf_sd_round_box(card_pt, card_half, 2.4);
                        if (d_rot < 1.0 && r_card <= 1.0) {
                            let rot_m = smoothstep(0.8, -0.7, d_rot);
                            let uv = vec2<f32>((x_card / card_half.x) * 0.5 + 0.5, (-r_card) * 0.5 + 0.5);
                            let glyph_uv = vec2<f32>((uv.x - 0.5) * 1.12 + 0.5, (uv.y - 0.5) * 1.04 + 0.5);
                            let N_flap = normalize(vec3<f32>(0.0, -st, max(ct, 0.06)));
                            var c_rot = sf_shade_card_surface(glyph_uv, card_pt, card_half, cur_ch, cur_col, N_flap, L, V, cell.scuff_seed, warmth);
                            let tip_hl = smoothstep(0.91, 1.0, r_card) * (0.28 + 0.42 * st);
                            c_rot += vec3<f32>(0.86, 0.84, 0.78) * tip_hl;
                            col = mix(col, c_rot, rot_m);
                        } else if (r_card > 1.0 && r_card <= 1.035 && abs(x_card) <= card_half.x) {
                            col = mix(col, vec3<f32>(0.46, 0.45, 0.42) * (0.55 + 0.45 * st), 0.92);
                        }
                    }
                }
            }
        } else {
            let alpha = 3.14159265 - theta;
            let ca = cos(alpha);
            let sa = sin(alpha);
            let y_proj = q.y / card_half.y;
            if (y_proj >= -0.02) {
                let denom = ca + (y_proj * sa) / D_cam;
                if (denom > 0.025) {
                    let r_card = y_proj / denom;
                    if (r_card >= 0.0 && r_card <= 1.035) {
                        let z_3d = r_card * sa;
                        let persp = 1.0 / max(1.0 - z_3d / D_cam, 0.45);
                        let x_card = q.x / persp;
                        let card_pt = vec2<f32>(x_card, r_card * card_half.y);
                        let d_rot = sf_sd_round_box(card_pt, card_half, 2.4);
                        if (d_rot < 1.0 && r_card <= 1.0) {
                            let rot_m = smoothstep(0.8, -0.7, d_rot);
                            let uv = vec2<f32>((x_card / card_half.x) * 0.5 + 0.5, r_card * 0.5 + 0.5);
                            let glyph_uv = vec2<f32>((uv.x - 0.5) * 1.12 + 0.5, (uv.y - 0.5) * 1.04 + 0.5);
                            let N_flap = normalize(vec3<f32>(0.0, sa, max(ca, 0.06)));
                            var c_rot = sf_shade_card_surface(glyph_uv, card_pt, card_half, nxt_ch, nxt_col, N_flap, L, V, cell.scuff_seed, warmth);
                            let tip_hl = smoothstep(0.91, 1.0, r_card) * (0.24 + 0.36 * sa);
                            c_rot += vec3<f32>(0.76, 0.74, 0.70) * tip_hl;
                            col = mix(col, c_rot, rot_m);
                        } else if (r_card > 1.0 && r_card <= 1.035 && abs(x_card) <= card_half.x) {
                            col = mix(col, vec3<f32>(0.42, 0.41, 0.38) * (0.50 + 0.50 * sa), 0.92);
                        }
                    }
                }
            }
        }
    }

    // 3. CENTRAL MATTE-STEEL SPLIT HINGE BAR + TWIN BRASS PIVOT PINS
    if (abs(q.x) <= card_half.x + 1.5) {
        let bar_d = abs(q.y);
        if (bar_d < 1.55) {
            let bar_m = smoothstep(1.55, 0.65, bar_d);
            let wire_hl = exp(-abs(q.y + 0.45) * 3.8) * 0.16;
            let steel_bar = vec3<f32>(0.014, 0.016, 0.020) + vec3<f32>(wire_hl);
            col = mix(col, steel_bar, bar_m * 0.96);
        }
    }
    let pin_q = vec2<f32>(abs(q.x) - (card_half.x - 1.2), q.y);
    let d_pin = sf_sd_round_box(pin_q, vec2<f32>(2.6, 2.3), 0.8);
    if (d_pin < 0.8) {
        let pin_m = smoothstep(0.7, -0.5, d_pin);
        let pin_cyl = sf_clamp01(1.0 - abs(pin_q.y + 0.5) * 0.45);
        let brass = mix(vec3<f32>(0.18, 0.14, 0.07), vec3<f32>(0.74, 0.58, 0.28), pin_cyl * pin_cyl);
        col = mix(col, brass, pin_m);
    }

    return mix(bg_col, col, bay_mask);
}

fn sf_vfd_14seg_dist(uv: vec2<f32>, mask: u32) -> vec2<f32> {
    var d_lit = 10.0;
    var d_all = 10.0;

    var seg_a = array<vec2<f32>, 14>(
        vec2<f32>(-0.68, -0.84),
        vec2<f32>( 0.72, -0.78),
        vec2<f32>( 0.72,  0.07),
        vec2<f32>(-0.68,  0.84),
        vec2<f32>(-0.72,  0.07),
        vec2<f32>(-0.72, -0.78),
        vec2<f32>(-0.64,  0.00),
        vec2<f32>( 0.08,  0.00),
        vec2<f32>(-0.56, -0.68),
        vec2<f32>( 0.00, -0.74),
        vec2<f32>( 0.56, -0.68),
        vec2<f32>(-0.56,  0.68),
        vec2<f32>( 0.00,  0.09),
        vec2<f32>( 0.56,  0.68)
    );
    var seg_b = array<vec2<f32>, 14>(
        vec2<f32>( 0.68, -0.84),
        vec2<f32>( 0.72, -0.07),
        vec2<f32>( 0.72,  0.78),
        vec2<f32>( 0.68,  0.84),
        vec2<f32>(-0.72,  0.78),
        vec2<f32>(-0.72, -0.07),
        vec2<f32>(-0.08,  0.00),
        vec2<f32>( 0.64,  0.00),
        vec2<f32>(-0.10, -0.12),
        vec2<f32>( 0.00, -0.09),
        vec2<f32>( 0.10, -0.12),
        vec2<f32>(-0.10,  0.12),
        vec2<f32>( 0.00,  0.74),
        vec2<f32>( 0.10,  0.12)
    );

    for (var s: u32 = 0u; s < 14u; s += 1u) {
        let ds = sf_sd_segment(uv, seg_a[s], seg_b[s]);
        d_all = min(d_all, ds);
        if (((mask >> s) & 1u) != 0u) {
            d_lit = min(d_lit, ds);
        }
    }
    if (((mask >> 14u) & 1u) != 0u) {
        let dp = length(uv - vec2<f32>(0.0, 0.78)) - 0.06;
        d_lit = min(d_lit, dp);
    }
    if (((mask >> 15u) & 1u) != 0u) {
        let dc = min(length(uv - vec2<f32>(0.0, -0.34)), length(uv - vec2<f32>(0.0, 0.34))) - 0.06;
        d_lit = min(d_lit, dc);
    }
    return vec2<f32>(d_lit, d_all);
}

fn sf_shade_vfd_strip(
    bg_col: vec3<f32>,
    p: vec2<f32>,
    rect: vec4<f32>,
    char_count: u32,
    brightness: f32,
    alert_mix: f32,
    flicker: f32,
    time_s: f32
) -> vec3<f32> {
    let center = rect.xy + rect.zw * 0.5;
    let half_ext = rect.zw * 0.5;
    let q = p - center;

    let d_outer = sf_sd_round_box(q, half_ext + vec2<f32>(8.0, 8.0), 8.0);
    if (d_outer > 2.0) {
        return bg_col;
    }

    let outer_m = smoothstep(1.2, -0.8, d_outer);
    var col = vec3<f32>(0.028, 0.032, 0.038);
    let bezel_hl = exp(-abs(d_outer + 2.0) * 0.9);
    col += vec3<f32>(0.11, 0.13, 0.15) * bezel_hl * select(0.35, 0.85, q.y < 0.0);

    let d_glass = sf_sd_round_box(q, half_ext, 5.0);
    if (d_glass < 1.0) {
        let glass_m = smoothstep(0.9, -0.7, d_glass);
        var vcol = vec3<f32>(0.008, 0.017, 0.018);

        let pad_x = 14.0;
        let pad_y = 18.0;
        let inner_w = max(rect.z - pad_x * 2.0, 32.0);
        let inner_h = max(rect.w - pad_y * 2.0, 16.0);
        let cell_w = inner_w / max(f32(char_count), 1.0);
        let rel_x = p.x - (rect.x + pad_x);
        let rel_y = p.y - (rect.y + pad_y);

        var lit_energy = 0.0;
        var core_energy = 0.0;
        var ghost_energy = 0.0;

        if (rel_x >= -cell_w * 0.6 && rel_x <= inner_w + cell_w * 0.6 && rel_y >= -10.0 && rel_y <= inner_h + 10.0) {
            let base_ci = i32(floor(rel_x / cell_w));
            for (var off: i32 = -1; off <= 1; off += 1) {
                let ci = base_ci + off;
                if (ci < 0 || ci >= i32(char_count) || ci >= 36) { continue; }
                let cx = (f32(ci) + 0.5) * cell_w;
                let cy = inner_h * 0.5;
                let local = vec2<f32>(rel_x - cx, rel_y - cy);
                let half_gw = cell_w * 0.38;
                let half_gh = inner_h * 0.44;
                let uv = vec2<f32>((local.x + local.y * 0.07) / half_gw, local.y / half_gh);

                if (abs(uv.x) < 1.85 && abs(uv.y) < 1.65) {
                    let dd = sf_vfd_14seg_dist(uv, vfd_masks[u32(ci)]);
                    let d_lit = dd.x;
                    let d_all = dd.y;
                    if (off == 0) {
                        ghost_energy = max(ghost_energy, smoothstep(0.165, 0.075, d_all));
                    }
                    let c_seg = smoothstep(0.125, 0.048, d_lit);
                    let b_tight = exp(-max(d_lit - 0.05, 0.0) * 8.2);
                    let b_wide = exp(-max(d_lit - 0.05, 0.0) * 2.6) * 0.22;
                    core_energy = max(core_energy, c_seg);
                    lit_energy = max(lit_energy, b_tight * 0.56 + b_wide);
                }
            }
        }

        let pulse = 0.5 + 0.5 * sin(time_s * 7.5);
        let cyan_phos = vec3<f32>(0.08, 0.96, 0.84);
        let red_phos = vec3<f32>(1.00, 0.18, 0.14);
        let am = sf_clamp01(alert_mix);
        let alert_bloom = mix(red_phos, cyan_phos, 0.36 + 0.24 * pulse);
        let phos_col = mix(cyan_phos, alert_bloom, am);
        let core_col = mix(mix(cyan_phos, red_phos, am), vec3<f32>(0.96, 0.99, 0.99), 0.54);

        let amp = brightness * (0.94 + 0.06 * flicker);
        vcol += vec3<f32>(0.022, 0.088, 0.080) * ghost_energy * 0.62;
        vcol += phos_col * lit_energy * 0.88 * amp;
        vcol = mix(vcol, core_col * (1.24 * amp), core_energy);

        let m1 = abs(sin((p.x + p.y) * 0.98));
        let m2 = abs(sin((p.x - p.y) * 0.98));
        let mesh_wire = smoothstep(0.90, 0.995, max(m1, m2));
        vcol *= (1.0 - mesh_wire * 0.28);
        vcol += vec3<f32>(0.05, 0.10, 0.11) * mesh_wire * (0.14 + 0.24 * lit_energy);

        let fil_y1 = abs(q.y + half_ext.y * 0.56);
        let fil_y2 = abs(q.y - half_ext.y * 0.56);
        let fil = exp(-min(fil_y1, fil_y2) * 3.8);
        vcol += vec3<f32>(0.32, 0.12, 0.04) * fil * 0.26;

        let glass_streak = exp(-pow((q.y + half_ext.y * 0.62) / 6.5, 2.0))
            * (0.55 + 0.45 * smoothstep(half_ext.x, 0.0, abs(q.x + half_ext.x * 0.18)));
        vcol += vec3<f32>(0.28, 0.36, 0.40) * glass_streak * 0.22;
        let inner_edge = exp(-abs(d_glass + 1.2) * 1.4);
        vcol += phos_col * inner_edge * 0.16;

        col = mix(col, vcol, glass_m);
    }

    return mix(bg_col, col, outer_m);
}

fn sf_nixie_digit_sdf(p: vec2<f32>, d: i32) -> f32 {
    var dist = 10.0;
    if (d == 0) {
        let q = vec2<f32>(p.x, p.y - clamp(p.y, -0.34, 0.34));
        dist = abs(length(q) - 0.44);
    } else if (d == 1) {
        dist = min(dist, sf_sd_segment(p, vec2<f32>(0.04, -0.78), vec2<f32>(0.04, 0.78)));
        dist = min(dist, sf_sd_segment(p, vec2<f32>(-0.24, -0.52), vec2<f32>(0.04, -0.78)));
        dist = min(dist, sf_sd_segment(p, vec2<f32>(-0.22, 0.78), vec2<f32>(0.30, 0.78)));
    } else if (d == 2) {
        dist = min(dist, sf_sd_arc(p, vec2<f32>(0.0, -0.40), 0.38, -3.05, 0.35));
        dist = min(dist, sf_sd_segment(p, vec2<f32>(0.36, -0.27), vec2<f32>(-0.40, 0.78)));
        dist = min(dist, sf_sd_segment(p, vec2<f32>(-0.40, 0.78), vec2<f32>(0.42, 0.78)));
    } else if (d == 3) {
        dist = min(dist, sf_sd_segment(p, vec2<f32>(-0.36, -0.78), vec2<f32>(0.38, -0.78)));
        dist = min(dist, sf_sd_segment(p, vec2<f32>(0.38, -0.78), vec2<f32>(-0.04, -0.14)));
        dist = min(dist, sf_sd_arc(p, vec2<f32>(-0.02, 0.32), 0.46, -1.65, 2.75));
    } else if (d == 4) {
        dist = min(dist, sf_sd_segment(p, vec2<f32>(0.22, -0.78), vec2<f32>(0.22, 0.78)));
        dist = min(dist, sf_sd_segment(p, vec2<f32>(0.22, -0.78), vec2<f32>(-0.44, 0.24)));
        dist = min(dist, sf_sd_segment(p, vec2<f32>(-0.44, 0.24), vec2<f32>(0.44, 0.24)));
    } else if (d == 5) {
        dist = min(dist, sf_sd_segment(p, vec2<f32>(0.34, -0.78), vec2<f32>(-0.30, -0.78)));
        dist = min(dist, sf_sd_segment(p, vec2<f32>(-0.30, -0.78), vec2<f32>(-0.34, -0.12)));
        dist = min(dist, sf_sd_arc(p, vec2<f32>(-0.02, 0.32), 0.46, -2.15, 2.75));
    } else if (d == 6) {
        dist = min(dist, sf_sd_arc(p, vec2<f32>(0.0, 0.34), 0.44, -3.14159, 3.14159));
        dist = min(dist, sf_sd_arc(p, vec2<f32>(0.22, -0.06), 0.70, 2.25, 4.18));
    } else if (d == 7) {
        dist = min(dist, sf_sd_segment(p, vec2<f32>(-0.40, -0.78), vec2<f32>(0.42, -0.78)));
        dist = min(dist, sf_sd_segment(p, vec2<f32>(0.42, -0.78), vec2<f32>(-0.14, 0.78)));
    } else if (d == 8) {
        dist = min(dist, abs(length(p - vec2<f32>(0.0, -0.40)) - 0.36));
        dist = min(dist, abs(length(p - vec2<f32>(0.0, 0.34)) - 0.44));
    } else if (d == 9) {
        dist = min(dist, abs(length(p - vec2<f32>(0.0, -0.34)) - 0.42));
        dist = min(dist, sf_sd_segment(p, vec2<f32>(0.40, -0.26), vec2<f32>(-0.18, 0.78)));
    }
    return dist;
}

fn sf_hex_mesh(p: vec2<f32>) -> f32 {
    let r = vec2<f32>(1.0, 1.7320508);
    let h = r * 0.5;
    let a = (p - r * floor(p / r)) - h;
    let ph = p - h;
    let b = (ph - r * floor(ph / r)) - h;
    let gv = select(b, a, dot(a, a) < dot(b, b));
    let q = abs(gv);
    let d = max(q.x * 0.8660254 + q.y * 0.5, q.y);
    return smoothstep(0.41, 0.495, d);
}

fn sf_shade_nixie_bank(
    bg_col: vec3<f32>,
    p: vec2<f32>,
    rect: vec4<f32>,
    tube_count: u32,
    warmth: f32,
    power: f32
) -> vec3<f32> {
    let center = rect.xy + rect.zw * 0.5;
    let half_ext = rect.zw * 0.5;
    let q_bank = p - center;

    let d_bank = sf_sd_round_box(q_bank, half_ext + vec2<f32>(8.0, 8.0), 8.0);
    if (d_bank > 2.0) {
        return bg_col;
    }

    let bank_m = smoothstep(1.2, -0.8, d_bank);
    var col = vec3<f32>(0.022, 0.020, 0.022);
    let b_rim = exp(-abs(d_bank + 2.0) * 0.9);
    col += vec3<f32>(0.14, 0.11, 0.08) * b_rim * select(0.35, 0.85, q_bank.y < 0.0);

    let d_well = sf_sd_round_box(q_bank, half_ext, 5.0);
    if (d_well < 1.0) {
        let well_m = smoothstep(0.9, -0.7, d_well);
        var well_col = vec3<f32>(0.008, 0.007, 0.009);

        let pad_x = 10.0;
        let inner_w = max(rect.z - pad_x * 2.0, 40.0);
        let pitch = inner_w / max(f32(tube_count), 1.0);
        let ti = i32(floor((p.x - (rect.x + pad_x)) / pitch));

        if (ti >= 0 && ti < i32(tube_count) && ti < 8) {
            let tube = nixies[u32(ti)];
            let tcx = rect.x + pad_x + (f32(ti) + 0.5) * pitch;
            let tcy = rect.y + rect.w * 0.50;
            let tq = p - vec2<f32>(tcx, tcy);

            let glass_rx = pitch * 0.415;
            let glass_ry = rect.w * 0.44;
            let dome_q = vec2<f32>(tq.x, tq.y + 3.0);
            let d_glass = sf_sd_round_box(dome_q, vec2<f32>(glass_rx, glass_ry - 5.0), glass_rx * 0.62);
            let d_nib = length(tq - vec2<f32>(0.0, -(glass_ry - 1.5))) - 3.6;
            let d_env = min(d_glass, d_nib);
            let d_base = sf_sd_round_box(tq - vec2<f32>(0.0, glass_ry - 7.0), vec2<f32>(glass_rx * 0.96, 8.5), 2.5);

            let cur_d = i32(floor(tube.digit + 0.5));
            let flk = sf_clamp01(tube.flicker) * sf_clamp01(power);

            let spill = exp(-length(tq / vec2<f32>(glass_rx * 1.45, glass_ry * 1.25)) * 1.85);
            well_col += vec3<f32>(0.55, 0.16, 0.02) * spill * (0.28 * flk);

            if (d_env < 1.2) {
                let env_m = smoothstep(1.0, -0.7, d_env);
                let nx = clamp(tq.x / glass_rx, -1.0, 1.0);
                let cyl_z = sqrt(max(1.0 - nx * nx, 0.04));

                var tcol = vec3<f32>(0.018, 0.011, 0.010);
                let chamber_glow = exp(-length(vec2<f32>(tq.x / (glass_rx * 0.95), tq.y / (glass_ry * 0.85))) * 1.35);
                tcol += vec3<f32>(0.52, 0.13, 0.02) * chamber_glow * (0.58 * flk);

                let duv = vec2<f32>(tq.x / (glass_rx * 0.68), (tq.y + 3.0) / (glass_ry * 0.58));

                // Stacked unlit background cathode numerals
                let bg_d1 = (cur_d + 3) % 10;
                let bg_d2 = (cur_d + 7) % 10;
                let bg_d3 = (cur_d + 5) % 10;
                let d_u1 = sf_nixie_digit_sdf(duv + vec2<f32>( 0.04, -0.02), bg_d1);
                let d_u2 = sf_nixie_digit_sdf(duv + vec2<f32>(-0.04,  0.03), bg_d2);
                let d_u3 = sf_nixie_digit_sdf(duv + vec2<f32>( 0.01,  0.01), bg_d3);
                var unlit_wire = max(smoothstep(0.095, 0.032, d_u1), smoothstep(0.095, 0.032, d_u2) * 0.85);
                unlit_wire = max(unlit_wire, smoothstep(0.095, 0.032, d_u3) * 0.65);
                tcol += vec3<f32>(0.20, 0.085, 0.035) * unlit_wire * (0.28 + 0.52 * flk);

                // Active glowing neon plasma cathode digit
                if (cur_d >= 0 && cur_d <= 9) {
                    let dd = sf_nixie_digit_sdf(duv, cur_d);
                    let wire_core = smoothstep(0.115, 0.035, dd);
                    let plasma_mid = exp(-max(dd - 0.04, 0.0) * 6.8);
                    let plasma_halo = exp(-max(dd - 0.04, 0.0) * 2.15);

                    let neon_red = vec3<f32>(1.00, 0.24, 0.02);
                    let neon_amb = mix(vec3<f32>(1.00, 0.46, 0.06), vec3<f32>(1.00, 0.54, 0.10), sf_clamp01(warmth));
                    let neon_hot = vec3<f32>(1.00, 0.93, 0.72);

                    tcol += neon_red * plasma_halo * 0.72 * flk;
                    tcol += neon_amb * plasma_mid * 1.15 * flk;
                    tcol = mix(tcol, neon_hot * (1.35 * flk + 0.12), wire_core * sf_clamp01(flk + 0.15));
                }

                // Glowing right-hand cathode decimal dot
                if (tube.decimal > 0.5) {
                    let d_dot = length(tq - vec2<f32>(glass_rx * 0.64, glass_ry * 0.44)) - 2.2;
                    let dot_core = smoothstep(1.2, -0.5, d_dot);
                    let dot_glow = exp(-max(d_dot, 0.0) * 0.35);
                    tcol += vec3<f32>(1.00, 0.38, 0.04) * dot_glow * 0.85 * flk;
                    tcol = mix(tcol, vec3<f32>(1.00, 0.94, 0.76) * 1.3, dot_core * flk);
                }

                // Hexagonal anode wire cage
                let hex_w = sf_hex_mesh(tq * 0.21);
                let mesh_mask = smoothstep(glass_rx * 0.92, glass_rx * 0.68, abs(tq.x))
                    * smoothstep(glass_ry * 0.82, glass_ry * 0.60, abs(tq.y + 3.0));
                tcol *= (1.0 - hex_w * mesh_mask * 0.26);
                tcol += vec3<f32>(0.24, 0.11, 0.05) * hex_w * mesh_mask * (0.14 + 0.20 * flk);

                // Borosilicate glass specular rims & Fresnel reflection
                let fresnel = pow(1.0 - cyl_z, 3.0);
                let spec_l = exp(-pow((nx + 0.64) * 7.2, 2.0)) * smoothstep(glass_ry, glass_ry * 0.35, abs(tq.y + 3.0));
                let spec_r = exp(-pow((nx - 0.74) * 9.0, 2.0)) * smoothstep(glass_ry, glass_ry * 0.35, abs(tq.y + 3.0));
                tcol += vec3<f32>(0.46, 0.52, 0.60) * (spec_l * 0.38 + spec_r * 0.20);
                tcol += vec3<f32>(0.62, 0.38, 0.24) * fresnel * (0.28 + 0.24 * flk);

                well_col = mix(well_col, tcol, env_m);
            }

            if (d_base < 1.0) {
                let bm = smoothstep(0.9, -0.6, d_base);
                let nx = clamp(tq.x / glass_rx, -1.0, 1.0);
                let shade = 0.55 + 0.45 * sqrt(max(1.0 - nx * nx, 0.05));
                var cer = vec3<f32>(0.085, 0.075, 0.070) * shade;
                let ring = exp(-abs(tq.y - (glass_ry - 14.5)) * 1.4);
                cer += vec3<f32>(0.44, 0.32, 0.14) * ring * shade;
                well_col = mix(well_col, cer, bm);
            }
        }

        col = mix(col, well_col, well_m);
    }

    return mix(bg_col, col, bank_m);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    let p = vec2<f32>(in.uv.x * u.width, in.uv.y * u.height);
    let light_pos = vec3<f32>(u.light_x, u.light_y, u.light_z);

    // 1. Subterranean Bunker Architectural Matte-Steel Wall
    let wall_n = (sf_noise2(p * 0.42) - 0.5) * 0.008 + (sf_hash21(p) - 0.5) * 0.005;
    let lamp_d = length((p - vec2<f32>(u.width * 0.5, 95.0)) / vec2<f32>(u.width * 0.72, u.height * 0.85));
    let lamp_falloff = exp(-lamp_d * lamp_d * 1.65);
    var bg = vec3<f32>(0.015, 0.017, 0.021) + vec3<f32>(0.024, 0.023, 0.022) * lamp_falloff + vec3<f32>(wall_n);

    if (u.alert_mix > 0.01) {
        let pulse = 0.55 + 0.45 * sin(u.time_s * 6.0);
        bg += vec3<f32>(0.065, 0.008, 0.010) * u.alert_mix * pulse * (0.45 + 0.55 * lamp_falloff);
    }

    var col = bg;

    // 2. Massive Matte-Black Steel Solari Split-Flap Board Housing & 144 Drums
    let b_center = vec2<f32>(u.board_x + u.board_w * 0.5, u.board_y + u.board_h * 0.5);
    let b_outer_half = vec2<f32>(u.board_w * 0.5 + 36.0, u.board_h * 0.5 + 16.0);
    let d_board_frame = sf_sd_round_box(p - b_center, b_outer_half, 10.0);

    if (d_board_frame < 6.0) {
        let sh = smoothstep(6.0, -2.0, d_board_frame);
        col *= (1.0 - sh * 0.55);

        if (d_board_frame < 1.2) {
            let fm = smoothstep(1.0, -0.7, d_board_frame);
            let grain = (sf_noise2(p * 0.65) - 0.5) * 0.012;
            let brush = (sf_noise2(vec2<f32>(p.x * 0.05, p.y * 1.2)) - 0.5) * 0.008;
            var frame_col = vec3<f32>(0.032, 0.035, 0.041) + vec3<f32>(grain + brush);

            let outer_hl = exp(-abs(d_board_frame + 1.8) * 0.9);
            frame_col += vec3<f32>(0.14, 0.15, 0.17) * outer_hl * select(0.35, 0.95, p.y < b_center.y);

            let d_well = sf_sd_round_box(p - b_center, vec2<f32>(u.board_w * 0.5 + 8.0, u.board_h * 0.5 + 6.0), 5.0);
            if (d_well < 1.0) {
                let wm = smoothstep(0.9, -0.7, d_well);
                frame_col = mix(frame_col, vec3<f32>(0.011, 0.012, 0.015), wm);
            }

            let fq = abs(p - b_center) - (b_outer_half - vec2<f32>(14.0, 11.0));
            let d_rivet = length(fq) - 3.6;
            if (d_rivet < 1.0) {
                let rm = smoothstep(0.8, -0.5, d_rivet);
                let r_hl = sf_clamp01(1.0 - length(fq + vec2<f32>(1.0, 1.2)) * 0.25);
                frame_col = mix(frame_col, vec3<f32>(0.09, 0.10, 0.12) + vec3<f32>(0.24) * r_hl, rm);
            }

            let rows_u = u32(u.rows + 0.5);
            let cols_u = u32(u.cols + 0.5);
            let cell_w = u.board_w / max(u.cols, 1.0);
            let cell_h = u.board_h / max(u.rows, 1.0);

            if (p.x >= u.board_x - 28.0 && p.x <= u.board_x - 8.0 && p.y >= u.board_y && p.y <= u.board_y + u.board_h) {
                let r_idx = i32(floor((p.y - u.board_y) / cell_h));
                if (r_idx >= 0 && r_idx < i32(rows_u)) {
                    let led_y = u.board_y + (f32(r_idx) + 0.5) * cell_h;
                    let led_x = u.board_x - 19.0;
                    let d_led = length(p - vec2<f32>(led_x, led_y)) - 3.2;
                    let tail_cell = cells[u32(r_idx) * cols_u + (cols_u - 1u)];
                    let tcid = u32(tail_cell.cur_color + 0.5);
                    var led_c = vec3<f32>(0.16, 0.94, 0.62);
                    if (tcid == 2u || u.alert_mix > 0.5) {
                        led_c = vec3<f32>(1.00, 0.16, 0.18);
                    } else if (tcid == 1u) {
                        led_c = vec3<f32>(1.00, 0.62, 0.12);
                    }
                    let lm = smoothstep(0.7, -0.5, d_led);
                    frame_col += led_c * exp(-max(d_led, 0.0) * 0.35) * 0.38;
                    frame_col = mix(frame_col, led_c * 1.4, lm);
                }
            }

            if (p.x >= u.board_x && p.x < u.board_x + u.board_w && p.y >= u.board_y && p.y < u.board_y + u.board_h) {
                let ci = i32(floor((p.x - u.board_x) / cell_w));
                let ri = i32(floor((p.y - u.board_y) / cell_h));
                if (ri >= 0 && ri < i32(rows_u) && ci >= 0 && ci < i32(cols_u)) {
                    let idx = u32(ri) * cols_u + u32(ci);
                    if (idx < 144u) {
                        let c_center = vec2<f32>(
                            u.board_x + (f32(ci) + 0.5) * cell_w,
                            u.board_y + (f32(ri) + 0.5) * cell_h
                        );
                        frame_col = sf_shade_flap_cell(
                            frame_col, p, c_center, vec2<f32>(cell_w, cell_h),
                            cells[idx], light_pos, u.light_warmth
                        );
                    }
                }
            }

            col = mix(col, frame_col, fm);
        }
    }

    // 3. 14-Segment Vacuum Fluorescent Display (VFD) Phosphor Grid Strip
    if (u.vfd_w > 10.0 && u.vfd_h > 10.0) {
        col = sf_shade_vfd_strip(
            col, p, vec4<f32>(u.vfd_x, u.vfd_y, u.vfd_w, u.vfd_h),
            u32(u.vfd_chars + 0.5), u.vfd_brightness, u.alert_mix, u.vfd_flicker, u.time_s
        );
    }

    // 4. Stacked-Cathode Borosilicate Glass Nixie Tube Bank
    if (u.nixie_w > 10.0 && u.nixie_h > 10.0) {
        col = sf_shade_nixie_bank(
            col, p, vec4<f32>(u.nixie_x, u.nixie_y, u.nixie_w, u.nixie_h),
            u32(u.nixie_count + 0.5), u.nixie_warmth, u.nixie_power
        );
    }

    // Filmic ACES tone mapping + sRGB gamma
    col = max(col, vec3<f32>(0.0));
    let a = col * (2.51 * col + vec3<f32>(0.03));
    let b = col * (2.43 * col + vec3<f32>(0.59)) + vec3<f32>(0.14);
    col = clamp(a / b, vec3<f32>(0.0), vec3<f32>(1.0));
    col = pow(col, vec3<f32>(1.0 / 2.2));

    return vec4<f32>(col, 1.0);
}
