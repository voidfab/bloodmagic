// bm_wgsl / node_wire.wgsl — Cubic Bezier SDF wire with animated directional
// data-flow comet packet & glowing port sockets for bm_nodegraph.
// Uniform layout: 16 x vec4<f32> = 64 floats = 256 bytes.

struct NodeWireUniforms {
    viewport: vec4<f32>,     // x: width, y: height, z: time_s, w: pack_bgra
    wire_p0_p3: vec4<f32>,   // x: p0.x, y: p0.y, z: p3.x, w: p3.y (norm 0..1)
    wire_c1_c2: vec4<f32>,   // x: c1.x, y: c1.y, z: c2.x, w: c2.y (norm 0..1)
    wire_cfg: vec4<f32>,     // x: thickness_px, y: comet_t (0..1), z: tail_len (0..1), w: glow_amp
    wire_col_a: vec4<f32>,   // rgb: source wire tint, w: speed
    wire_col_b: vec4<f32>,   // rgb: destination wire tint, w: packet_brightness
    comet_col: vec4<f32>,    // rgb: comet core color, w: comet_size_px
    sec_p0_p3: vec4<f32>,    // secondary wire endpoints
    sec_c1_c2: vec4<f32>,    // secondary wire tangents
    sec_col: vec4<f32>,      // rgb: secondary wire color, w: comet_t2
    ter_p0_p3: vec4<f32>,    // tertiary wire endpoints
    ter_col: vec4<f32>,      // rgb: tertiary wire color, w: dash_freq
    socket_cfg: vec4<f32>,   // x: radius_px, y: ring_px, z: glow_radius_px, w: pulse_phase
    bg_cfg: vec4<f32>,       // rgb: canvas bg, w: grid_alpha
    node_cfg: vec4<f32>,     // rgb: node glass bg, w: dpi_scale
    reserved: vec4<f32>,     // x: exposure, y: frame_idx, z: show_nodes / edge_mode, w: checksum_tag
};

@group(0) @binding(0) var<uniform> u: NodeWireUniforms;
@group(0) @binding(1) var<storage, read_write> out_pixels: array<u32>;

fn hash21(p_in: vec2<f32>) -> f32 {
    var p = fract(p_in * vec2<f32>(123.34, 456.21));
    p += dot(p, p + vec2<f32>(45.32));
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
    let q = abs(p) - max(b - vec2<f32>(r, r), vec2<f32>(0.0));
    return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn bezier3(p0: vec2<f32>, c1: vec2<f32>, c2: vec2<f32>, p3: vec2<f32>, t: f32) -> vec2<f32> {
    let it = 1.0 - t;
    let it2 = it * it;
    let t2 = t * t;
    return p0 * (it2 * it) + c1 * (3.0 * it2 * t) + c2 * (3.0 * it * t2) + p3 * (t2 * t);
}

fn bezier_sdf(px: vec2<f32>, p0: vec2<f32>, c1: vec2<f32>, c2: vec2<f32>, p3: vec2<f32>) -> vec2<f32> {
    var best_d = 1e6;
    var best_t = 0.0;
    var prev = p0;
    let steps: i32 = 28;
    for (var i: i32 = 1; i <= steps; i = i + 1) {
        let t1 = f32(i) / f32(steps);
        let curr = bezier3(p0, c1, c2, p3, t1);
        let pa = px - prev;
        let ba = curr - prev;
        let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
        let d = length(pa - ba * h);
        if (d < best_d) {
            best_d = d;
            best_t = (f32(i - 1) + h) / f32(steps);
        }
        prev = curr;
    }
    return vec2<f32>(best_d, best_t);
}

fn linear_to_srgb(c: vec3<f32>) -> vec3<f32> {
    let x = max(c, vec3<f32>(0.0));
    let lo = x * 12.92;
    let hi = vec3<f32>(1.055) * pow(x, vec3<f32>(1.0 / 2.4)) - vec3<f32>(0.055);
    return select(hi, lo, x <= vec3<f32>(0.0031308));
}

fn draw_node_card(col_in: vec3<f32>, px: vec2<f32>, center: vec2<f32>, half_sz: vec2<f32>, hdr_col: vec3<f32>, scale: f32) -> vec3<f32> {
    let aa = max(0.85 * scale, 0.75);
    if (industrial()) {
        let p = px - center;
        let d = sd_round_box(p, half_sz, 10.0 * scale);
        if (d >= aa) { return col_in; }
        let uv = p / half_sz;
        let hdr = uv.y < -0.52;
        var face = u.node_cfg.rgb + select(vec3<f32>(0.0), vec3<f32>(0.029), hdr);
        // One type key and two signal levels, matching the native graph.
        let key = max(abs(p.x - half_sz.x * 0.80), abs(p.y + half_sz.y * 0.76));
        face = mix(face, hdr_col, 1.0 - smoothstep(3.3 * scale, 4.3 * scale, key));
        if (uv.x > -0.83 && uv.x < 0.83) {
            let level_a = 1.0 - smoothstep(2.3 * scale, 3.3 * scale, abs(p.y - half_sz.y * 0.53));
            let level_b = 1.0 - smoothstep(1.4 * scale, 2.4 * scale, abs(p.y - half_sz.y * 0.73));
            face = mix(face, select(face + vec3<f32>(0.13), hdr_col, uv.x < 0.51), level_a);
            face = mix(face, select(face + vec3<f32>(0.13), u.comet_col.rgb, uv.x < 0.15), level_b * 0.8);
            if (abs(p.y + half_sz.y * 0.76) < 3.2 * scale && uv.x < 0.08) {
                face = mix(face, u.comet_col.rgb, 0.85);
            }
        }
        face += vec3<f32>(0.10 * (1.0 - smoothstep(0.0, 1.25 * scale, abs(d))));
        return mix(col_in, face, 1.0 - smoothstep(-aa, aa, d));
    }
    let d_sh = sd_round_box(px - (center + vec2<f32>(0.0, 10.0 * scale)), half_sz, 13.0 * scale);
    let sh = (1.0 - smoothstep(-2.0 * scale, 22.0 * scale, d_sh)) * 0.56;
    var col = col_in * (1.0 - sh);

    let d = sd_round_box(px - center, half_sz, 13.0 * scale);
    let fill = 1.0 - smoothstep(-aa, aa, d);
    let edge = 1.0 - smoothstep(0.0, 1.2 * scale, abs(d));
    if (fill > 0.001) {
        var n_col = u.node_cfg.rgb;
        // Colored header strip at top of node.
        let hdr_h = half_sz.y * 0.38;
        let is_hdr = 1.0 - smoothstep(-aa, aa, (px.y - (center.y - half_sz.y + hdr_h)));
        n_col = mix(n_col, hdr_col * 0.42 + vec3<f32>(0.04, 0.06, 0.09), is_hdr * 0.90);
        // Subtle inner row bars representing node parameters.
        for (var r: i32 = 0; r < 2; r = r + 1) {
            let ry = center.y + half_sz.y * (0.08 + f32(r) * 0.36);
            let db = sd_round_box(px - vec2<f32>(center.x - half_sz.x * 0.08, ry), vec2<f32>(half_sz.x * select(0.58, 0.42, r == 1), 4.0 * scale), 3.0 * scale);
            n_col = mix(n_col, vec3<f32>(0.72, 0.80, 0.94), (1.0 - smoothstep(-aa * 0.5, aa * 0.7, db)) * 0.24);
        }
        col = mix(col, n_col, fill * 0.94);
    }
    col += mix(vec3<f32>(0.52, 0.62, 0.78), hdr_col, 0.45) * edge * 0.72;
    return col;
}

fn draw_socket(col_in: vec3<f32>, px: vec2<f32>, pos: vec2<f32>, tint: vec3<f32>, boost: f32, scale: f32) -> vec3<f32> {
    let aa = max(0.8 * scale, 0.75);
    let r = u.socket_cfg.x * scale;
    let ring = u.socket_cfg.y * scale;
    let glow_r = max(u.socket_cfg.z * scale, 4.0);
    let d = length(px - pos);
    var col = col_in;
    // Outer socket bloom glow.
    if (!industrial()) { col += tint * exp(-max(d - r, 0.0) / glow_r) * (0.55 + boost * 0.85); }
    // Dark recessed pin socket interior.
    let fill = 1.0 - smoothstep(r - aa, r + aa, d);
    col = mix(col, vec3<f32>(0.03, 0.04, 0.07), fill);
    // Colored socket ring.
    let rm = 1.0 - smoothstep(ring * 0.4, ring * 1.1, abs(d - r));
    col = mix(col, mix(tint, vec3<f32>(1.0), boost * 0.5), rm);
    // Hot specular core dot.
    let core = 1.0 - smoothstep(r * 0.28, r * 0.56, d);
    col = mix(col, mix(tint, vec3<f32>(1.0), 0.78), core * (0.65 + boost * 0.35));
    return col;
}

fn eval_wire(
    col_in: vec3<f32>,
    px: vec2<f32>,
    p0: vec2<f32>,
    c1: vec2<f32>,
    c2: vec2<f32>,
    p3: vec2<f32>,
    col_a: vec3<f32>,
    col_b: vec3<f32>,
    thick_px: f32,
    comet_t: f32,
    tail_len: f32,
    glow_amp: f32,
    scale: f32,
) -> vec3<f32> {
    let aa = max(0.85 * scale, 0.75);
    let dt = bezier_sdf(px, p0, c1, c2, p3);
    let d = dt.x;
    let t = dt.y;
    let base_col = mix(col_a, col_b, t);
    if (industrial()) {
        let half_width = max(thick_px * scale * 0.5, 0.5);
        let mask = 1.0 - smoothstep(half_width - 0.65, half_width + 0.65, d);
        let cable = mix(col_in, mix(base_col, u.comet_col.rgb, 0.25), mask * 0.88);
        let packet = bezier3(p0, c1, c2, p3, fract(comet_t));
        let radius = u.comet_col.w * scale;
        return mix(cable, u.comet_col.rgb, 1.0 - smoothstep(radius - aa, radius + aa, length(px - packet)));
    }
    let half_w = max(thick_px * scale * 0.5, 1.0);

    var col = col_in;
    // Soft ambient wire glow.
    col += base_col * exp(-d / (9.5 * scale)) * 0.32 * glow_amp;
    // Crisp AA wire body.
    let wire_m = 1.0 - smoothstep(half_w - aa * 0.55, half_w + aa * 0.75, d);
    col = mix(col, mix(base_col, vec3<f32>(0.92, 0.96, 1.0), 0.22), wire_m);

    // Animated directional comet packet wrapping along t in [0, 1).
    let head = fract(comet_t);
    let behind = fract(head - t + 1.0);
    let tail_m = exp(-behind / max(tail_len, 0.02)) * (1.0 - smoothstep(tail_len * 2.2, tail_len * 2.6, behind));
    let head_dist = length(px - bezier3(p0, c1, c2, p3, head));
    let comet_r = max(u.comet_col.w * scale, 2.5);
    let trail_core = (1.0 - smoothstep(half_w * 0.9, half_w * 2.3, d)) * tail_m;
    let trail_halo = exp(-d / (12.0 * scale)) * tail_m * 0.85;
    let head_core = 1.0 - smoothstep(comet_r * 0.4, comet_r * 1.15, head_dist);
    let head_halo = exp(-head_dist / (comet_r * 2.8)) * u.wire_col_b.w;

    col += mix(base_col, u.comet_col.rgb, 0.65) * (trail_halo * glow_amp * 0.65 + trail_core * u.wire_col_b.w);
    col += u.comet_col.rgb * head_halo * 0.95;
    col = mix(col, vec3<f32>(1.0, 1.0, 1.0), clamp(head_core, 0.0, 1.0));
    return col;
}

fn eval_node_wire(px: vec2<f32>) -> vec4<f32> {
    let res = max(u.viewport.xy, vec2<f32>(1.0, 1.0));
    let scale = max(u.node_cfg.w, 0.5);
    let uv = px / res;
    var col = u.bg_cfg.rgb * (1.0 - dot(uv - vec2<f32>(0.5), uv - vec2<f32>(0.5)) * 0.36);

    if (industrial()) {
        let spacing = 88.0 * scale;
        let cell = abs(fract(px / spacing) - vec2<f32>(0.5)) * spacing;
        let axis = 1.0 - smoothstep(0.15, 0.95, min(cell.x, cell.y));
        let cross = 1.0 - smoothstep(2.0 * scale, 3.0 * scale, max(cell.x, cell.y));
        col = u.bg_cfg.rgb + vec3<f32>(axis * (0.08 + 0.56 * cross) * u.bg_cfg.w);
    } else {
        // Subtle nodegraph dot grid.
        let gs = 30.0 * scale;
        let gv = (fract(px / gs) - vec2<f32>(0.5)) * gs;
        let gm = 1.0 - smoothstep(0.6 * scale, 1.8 * scale, length(gv));
        col += vec3<f32>(0.36, 0.46, 0.64) * gm * u.bg_cfg.w;
    }

    let p0 = u.wire_p0_p3.xy * res;
    let p3 = u.wire_p0_p3.zw * res;
    let c1 = u.wire_c1_c2.xy * res;
    let c2 = u.wire_c1_c2.zw * res;

    let sp0 = u.sec_p0_p3.xy * res;
    let sp3 = u.sec_p0_p3.zw * res;
    let sc1 = u.sec_c1_c2.xy * res;
    let sc2 = u.sec_c1_c2.zw * res;

    let tp0 = u.ter_p0_p3.xy * res;
    let tp3 = u.ter_p0_p3.zw * res;
    let tc_dx = (tp3.x - tp0.x) * 0.48;
    let tc1 = vec2<f32>(tp0.x + tc_dx, tp0.y);
    let tc2 = vec2<f32>(tp3.x - tc_dx, tp3.y);

    // Optional stylized SDF node bodies behind sockets.
    if (abs(u.reserved.z) > 0.5) {
        let half_sz = vec2<f32>(res.x * 0.115, res.y * 0.185);
        col = draw_node_card(col, px, vec2<f32>(p0.x - half_sz.x, p0.y + res.y * 0.04), half_sz, u.wire_col_a.rgb, scale);
        col = draw_node_card(col, px, vec2<f32>(p3.x + half_sz.x, p3.y - res.y * 0.01), half_sz, u.wire_col_b.rgb, scale);
        col = draw_node_card(col, px, vec2<f32>(sp3.x + half_sz.x, sp3.y + res.y * 0.02), vec2<f32>(half_sz.x, half_sz.y * 0.72), u.sec_col.rgb, scale);
    }

    // Draw tertiary, secondary, then hero primary wire so brightest comet layers on top.
    col = eval_wire(col, px, tp0, tc1, tc2, tp3, u.ter_col.rgb * 0.85, u.ter_col.rgb, select(max(u.wire_cfg.x * 0.72, 1.8), u.wire_cfg.x * 0.85, industrial()), u.wire_cfg.y * 0.6 + 0.25, u.wire_cfg.z * 0.75, u.wire_cfg.w * 0.65, scale);
    col = eval_wire(col, px, sp0, sc1, sc2, sp3, u.sec_col.rgb, u.wire_col_b.rgb, select(max(u.wire_cfg.x * 0.84, 2.2), u.wire_cfg.x * 0.85, industrial()), u.sec_col.w, u.wire_cfg.z * 0.9, u.wire_cfg.w * 0.85, scale);
    col = eval_wire(col, px, p0, c1, c2, p3, u.wire_col_a.rgb, u.wire_col_b.rgb, u.wire_cfg.x, u.wire_cfg.y, u.wire_cfg.z, u.wire_cfg.w, scale);

    // Port socket glow boosts when comet arrives/leaves endpoint.
    let head_a = fract(u.wire_cfg.y);
    let b_out = exp(-head_a * 9.0) * 0.8 + 0.2 * (0.5 + 0.5 * sin(u.socket_cfg.w));
    let b_in = exp(-(1.0 - head_a) * 9.0) * 0.8 + 0.2 * (0.5 + 0.5 * cos(u.socket_cfg.w));
    col = draw_socket(col, px, p0, u.wire_col_a.rgb, b_out, scale);
    col = draw_socket(col, px, p3, u.wire_col_b.rgb, b_in, scale);
    col = draw_socket(col, px, sp0, u.sec_col.rgb, 0.35, scale);
    col = draw_socket(col, px, sp3, u.sec_col.rgb, 0.45, scale);
    col = draw_socket(col, px, tp0, u.ter_col.rgb, 0.25, scale);
    col = draw_socket(col, px, tp3, u.ter_col.rgb, 0.25, scale);

    // Industrial tokens are already in display space.
    if (industrial()) { return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0); }
    let expo = max(u.reserved.x, 0.6);
    let mapped = linear_to_srgb(col * expo / (col * expo + vec3<f32>(1.0)));
    let dith = (hash21(px) - 0.5) / 255.0;
    return vec4<f32>(clamp(mapped + vec3<f32>(dith), vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}

@compute @workgroup_size(16, 16, 1)
fn node_wire_render(@builtin(global_invocation_id) gid: vec3<u32>) {
    let w = u32(u.viewport.x);
    let h = u32(u.viewport.y);
    if (gid.x >= w || gid.y >= h) {
        return;
    }
    let rgba = eval_node_wire(vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5));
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
    return eval_node_wire(in.uv * u.viewport.xy);
}
