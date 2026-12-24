const MAX_NODES: u32 = 64u;
const MAX_PORTS: u32 = 128u;
const MAX_EDGES: u32 = 128u;
const NODE_STRIDE: u32 = 12u;
const PORT_STRIDE: u32 = 8u;
const EDGE_STRIDE: u32 = 12u;
const HEADER_H: f32 = 28.0;

struct Uniforms {
    width: f32,
    height: f32,
    dpr: f32,
    time_s: f32,

    cam_x: f32,
    cam_y: f32,
    cam_zoom: f32,
    theme_id: f32,

    node_count: f32,
    port_count: f32,
    edge_count: f32,
    reject_flash: f32,

    wire_active: f32,
    wire_snapped: f32,
    wire_p0x: f32,
    wire_p0y: f32,

    wire_p3x: f32,
    wire_p3y: f32,
    wire_ptype: f32,
    reduced: f32,

    marquee_active: f32,
    marquee_x0: f32,
    marquee_y0: f32,
    marquee_x1: f32,

    marquee_y1: f32,
    edge_style: f32,
    pad2: f32,
    pad3: f32,

    mm_x: f32,
    mm_y: f32,
    mm_w: f32,
    mm_h: f32,

    mm_wx: f32,
    mm_wy: f32,
    mm_ww: f32,
    mm_wh: f32,
};

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> nodes: array<f32>;
@group(0) @binding(2) var<storage, read> ports: array<f32>;
@group(0) @binding(3) var<storage, read> edges: array<f32>;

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
    var out: VsOut;
    let p = verts[vid];
    out.pos = vec4<f32>(p, 0.0, 1.0);
    out.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
    return out;
}

// Post-industrial graphite and fine rules mirror the native component.
const BED = vec3<f32>(0.020, 0.024, 0.027);
const FACE = vec3<f32>(0.055, 0.063, 0.071);
const RULE = vec3<f32>(0.188, 0.208, 0.224);
const INK = vec3<f32>(0.953, 0.949, 0.922);
const SIGNAL = vec3<f32>(1.0, 0.443, 0.239);

fn sd_rbox(p: vec2<f32>, b: vec2<f32>, r: f32) -> f32 {
    let q = abs(p) - b + vec2<f32>(r);
    return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn panel(p: vec2<f32>, half_sz: vec2<f32>, radius: f32) -> f32 {
    if (u.edge_style > 1.5) { return sd_rbox(p, half_sz, radius); }
    let d = sd_rbox(p, half_sz, 0.0);
    if (u.edge_style < 0.5) { return d; }
    let cut = (abs(p.x - p.y) - half_sz.x - half_sz.y + radius) * 0.70710678;
    return max(d, cut);
}

fn port_color(ptype: u32, theme: u32) -> vec3<f32> {
    if (theme == 0u) {
        let ports = array<vec3<f32>, 6>(
            vec3<f32>(0.965, 0.796, 0.451), vec3<f32>(0.612, 0.796, 0.859),
            vec3<f32>(0.608, 0.847, 0.698), vec3<f32>(0.742, 0.789, 0.802),
            vec3<f32>(1.00, 0.506, 0.463), INK
        );
        return ports[ptype % 6u];
    }
    let light = (theme == 1u);
    if (ptype == 0u) { return select(vec3<f32>(0.98, 0.74, 0.24), vec3<f32>(0.86, 0.52, 0.06), light); }
    if (ptype == 1u) { return select(vec3<f32>(0.24, 0.84, 0.98), vec3<f32>(0.04, 0.56, 0.78), light); }
    if (ptype == 2u) { return select(vec3<f32>(0.22, 0.90, 0.58), vec3<f32>(0.06, 0.62, 0.36), light); }
    if (ptype == 3u) { return select(vec3<f32>(0.74, 0.46, 0.98), vec3<f32>(0.48, 0.24, 0.82), light); }
    if (ptype == 4u) { return select(vec3<f32>(0.98, 0.38, 0.56), vec3<f32>(0.82, 0.18, 0.36), light); }
    return select(vec3<f32>(0.86, 0.92, 1.00), vec3<f32>(0.22, 0.36, 0.76), light);
}

fn cat_color(cat: u32, theme: u32) -> vec3<f32> {
    if (theme == 1u) {
        if (cat == 0u) { return vec3<f32>(0.08, 0.58, 0.40); }
        if (cat == 1u) { return vec3<f32>(0.06, 0.50, 0.74); }
        if (cat == 2u) { return vec3<f32>(0.82, 0.48, 0.08); }
        if (cat == 3u) { return vec3<f32>(0.48, 0.26, 0.78); }
        if (cat == 4u) { return vec3<f32>(0.78, 0.22, 0.40); }
        return vec3<f32>(0.16, 0.42, 0.82);
    }
    if (theme == 2u) {
        if (cat == 0u) { return vec3<f32>(0.56, 0.74, 0.54); }
        if (cat == 1u) { return vec3<f32>(0.53, 0.75, 0.82); }
        if (cat == 2u) { return vec3<f32>(0.92, 0.80, 0.55); }
        if (cat == 3u) { return vec3<f32>(0.71, 0.56, 0.68); }
        if (cat == 4u) { return vec3<f32>(0.82, 0.53, 0.44); }
        return vec3<f32>(0.50, 0.63, 0.76);
    }
    let categories = array<vec3<f32>, 6>(
        vec3<f32>(0.608, 0.847, 0.698), vec3<f32>(0.612, 0.796, 0.859),
        vec3<f32>(0.965, 0.796, 0.451), vec3<f32>(0.742, 0.789, 0.802),
        vec3<f32>(1.00, 0.506, 0.463), SIGNAL
    );
    return categories[cat % 6u];
}

fn bezier_dist_t(p: vec2<f32>, p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, p3: vec2<f32>) -> vec2<f32> {
    let c3 = -p0 + 3.0 * (p1 - p2) + p3;
    let c2 = 3.0 * (p0 - 2.0 * p1 + p2);
    let c1 = 3.0 * (p1 - p0);
    let c0 = p0;

    var best_d2: f32 = 1e18;
    var best_t: f32 = 0.0;
    var prev = p0;
    var prev_t: f32 = 0.0;
    let steps: i32 = 12;
    let inv_s: f32 = 1.0 / f32(steps);
    for (var i: i32 = 1; i <= steps; i = i + 1) {
        let ct = f32(i) * inv_s;
        let cur = ((c3 * ct + c2) * ct + c1) * ct + c0;
        let ab = cur - prev;
        let ap = p - prev;
        let len2 = dot(ab, ab);
        let h = select(0.0, clamp(dot(ap, ab) / len2, 0.0, 1.0), len2 > 1e-6);
        let diff = ap - ab * h;
        let d2 = dot(diff, diff);
        if (d2 < best_d2) {
            best_d2 = d2;
            best_t = mix(prev_t, ct, h);
        }
        prev = cur;
        prev_t = ct;
    }
    return vec2<f32>(sqrt(best_d2), best_t);
}

fn seg_dist(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
    let ab = b - a;
    let ap = p - a;
    let len2 = dot(ab, ab);
    let h = select(0.0, clamp(dot(ap, ab) / len2, 0.0, 1.0), len2 > 1e-6);
    return length(ap - ab * h);
}

fn packet_glow(t: f32, phase: f32) -> f32 {
    let d = abs(fract(t - phase + 0.5) - 0.5);
    let signed_d = fract(phase - t + 1.0);
    let tail = select(0.0, exp(-signed_d * 24.0) * 0.72, signed_d < 0.14);
    let head = exp(-d * d * 420.0);
    return max(head, tail);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    let dpr = max(u.dpr, 1.0);
    let inv_dpr = 1.0 / dpr;
    let sp = in.pos.xy * inv_dpr;
    let screen_sz = vec2<f32>(u.width, u.height) * inv_dpr;
    let zoom = max(u.cam_zoom, 0.05);
    let aa = inv_dpr / zoom;
    let wp = (sp - screen_sz * 0.5) / zoom + vec2<f32>(u.cam_x, u.cam_y);

    let theme = u32(u.theme_id + 0.5);
    let is_light = (theme == 1u);
    let is_nord = (theme == 2u);
    let industrial = theme == 0u;
    let motion = u.reduced < 0.5;

    // 1. Studio radial vignette backdrop
    let uv = sp / max(screen_sz, vec2<f32>(1.0));
    let vig = length((uv - vec2<f32>(0.5)) * vec2<f32>(1.15, 1.0));
    let bg_center = select(
        select(vec3<f32>(0.062, 0.082, 0.125), vec3<f32>(0.145, 0.176, 0.232), is_nord),
        vec3<f32>(0.945, 0.962, 0.985),
        is_light
    );
    let bg_edge = select(
        select(vec3<f32>(0.034, 0.046, 0.075), vec3<f32>(0.105, 0.130, 0.176), is_nord),
        vec3<f32>(0.875, 0.910, 0.955),
        is_light
    );
    var col = mix(bg_center, bg_edge, smoothstep(0.08, 0.95, vig));

    // 2. Infinite multi-scale pan/zoom dot grid + major hairlines + origin axes
    let minor_step: f32 = 24.0;
    let major_step: f32 = select(120.0, 240.0, industrial && zoom < 0.50);
    let g_min = abs(fract(wp / minor_step + vec2<f32>(0.5)) - vec2<f32>(0.5)) * minor_step;
    let d_dot = length(g_min);
    let minor_vis = smoothstep(0.32, 0.72, zoom);
    let dot_mask = (1.0 - smoothstep(1.05 * aa, 1.85 * aa, d_dot)) * minor_vis;

    let g_maj = abs(fract(wp / major_step + vec2<f32>(0.5)) - vec2<f32>(0.5)) * major_step;
    let d_maj_line = min(g_maj.x, g_maj.y);
    let maj_line = 1.0 - smoothstep(0.45 * aa, 1.25 * aa, d_maj_line);
    let cross_arm = max(min(g_maj.x, g_maj.y), max(g_maj.x, g_maj.y) - 5.5 * aa);
    let cross_mask = 1.0 - smoothstep(0.55 * aa, 1.35 * aa, cross_arm);

    let dot_col = select(
        select(vec3<f32>(0.20, 0.30, 0.44), vec3<f32>(0.34, 0.42, 0.54), is_nord),
        vec3<f32>(0.56, 0.68, 0.82),
        is_light
    );
    let maj_col = select(
        select(vec3<f32>(0.12, 0.19, 0.29), vec3<f32>(0.24, 0.30, 0.40), is_nord),
        vec3<f32>(0.64, 0.76, 0.89),
        is_light
    );
    let cross_col = select(
        select(vec3<f32>(0.28, 0.48, 0.68), vec3<f32>(0.48, 0.62, 0.76), is_nord),
        vec3<f32>(0.32, 0.52, 0.78),
        is_light
    );

    if (industrial) {
        col = mix(BED, RULE, maj_line * 0.20);
        col = mix(col, RULE, cross_mask * 0.90);
    } else {
        col = mix(col, maj_col, maj_line * select(0.42, 0.52, is_light));
        col = mix(col, dot_col, dot_mask * select(0.46, 0.48, is_light));
        col = mix(col, cross_col, cross_mask * select(0.52, 0.55, is_light));

        let orig_d = min(abs(wp.x), abs(wp.y));
        let orig_line = 1.0 - smoothstep(0.5 * aa, 1.5 * aa, orig_d);
        col = mix(col, cross_col, orig_line * 0.22);
    }

    // 3. Anti-aliased cubic Bezier wires + directional traveling data-flow packets
    let e_count = min(u32(u.edge_count + 0.5), MAX_EDGES);
    for (var ei: u32 = 0u; ei < e_count; ei = ei + 1u) {
        let eb = ei * EDGE_STRIDE;
        let p0 = vec2<f32>(edges[eb + 0u], edges[eb + 1u]);
        let p1 = vec2<f32>(edges[eb + 2u], edges[eb + 3u]);
        let p2 = vec2<f32>(edges[eb + 4u], edges[eb + 5u]);
        let p3 = vec2<f32>(edges[eb + 6u], edges[eb + 7u]);

        let pad = vec2<f32>(14.0 + 8.0 * aa);
        let bmin = min(min(p0, p1), min(p2, p3)) - pad;
        let bmax = max(max(p0, p1), max(p2, p3)) + pad;
        if (wp.x < bmin.x || wp.x > bmax.x || wp.y < bmin.y || wp.y > bmax.y) {
            continue;
        }

        let res = bezier_dist_t(wp, p0, p1, p2, p3);
        let d = res.x;
        if (d > 14.0 + 6.0 * aa) {
            continue;
        }
        let bt = res.y;

        let ptype = u32(edges[eb + 8u] + 0.5);
        let phase = edges[eb + 9u];
        let strength = edges[eb + 10u];
        let eflags = u32(edges[eb + 11u] + 0.5);
        let e_sel = (eflags & 1u) != 0u;
        let e_hov = (eflags & 2u) != 0u;

        let wcol = port_color(ptype, theme);
        if (industrial) {
            let width = select(select(0.92, 1.32, e_hov), 1.52, e_sel);
            let trace = 1.0 - smoothstep(width - 0.7 * aa, width + 0.7 * aa, d);
            let wire = select(mix(wcol, INK, 0.23), SIGNAL, e_sel);
            col = mix(col, wire, trace * select(0.76, 1.0, e_hov || e_sel));
            if (motion) {
                let head = exp(-pow(abs(bt - phase) * 56.0, 2.0));
                let packet = 1.0 - smoothstep(width, width + 1.2 * aa, d);
                col = mix(col, INK, head * packet);
            }
            continue;
        }
        let thick = select(select(2.25, 3.0, e_hov), 3.6, e_sel);

        // Subtle wire shadow
        let sh_cov = 1.0 - smoothstep(thick, thick + 5.5, d);
        col = mix(col, select(vec3<f32>(0.015, 0.02, 0.035), vec3<f32>(0.65, 0.74, 0.85), is_light), sh_cov * select(0.42, 0.20, is_light));

        // Base anti-aliased wire
        let core_cov = 1.0 - smoothstep(thick - 0.75 * aa, thick + 0.75 * aa, d);
        let base_c = mix(wcol * select(0.84, 0.90, is_light), vec3<f32>(1.0), select(select(0.06, 0.20, e_hov), 0.36, e_sel));
        col = mix(col, base_c, core_cov * 0.95);

        // Two traveling comet packets along the wire
        let pkt = select(0.0, max(packet_glow(bt, phase), packet_glow(bt, fract(phase + 0.5)) * 0.72), motion);
        let pkt_halo = exp(-d * 0.22) * pkt * strength;
        let pkt_core = (1.0 - smoothstep(thick * 0.65, thick * 1.4 + 0.6 * aa, d)) * pkt;
        col += wcol * pkt_halo * select(0.75, 0.30, is_light);
        col = mix(col, mix(wcol, vec3<f32>(1.0), 0.75), pkt_core * 0.95);
    }

    // 4. Beveled Glass / Anodized Node Cards with Category Stripes, Shadows & Live Telemetry Bars
    let n_count = min(u32(u.node_count + 0.5), MAX_NODES);
    for (var ni: u32 = 0u; ni < n_count; ni = ni + 1u) {
        let nb = ni * NODE_STRIDE;
        let nflags = u32(nodes[nb + 5u] + 0.5);
        if ((nflags & 1u) == 0u) { continue; }

        let nx = nodes[nb + 0u];
        let ny = nodes[nb + 1u];
        let nw = nodes[nb + 2u];
        let nh = nodes[nb + 3u];

        if (wp.x < nx - 28.0 || wp.x > nx + nw + 28.0 || wp.y < ny - 24.0 || wp.y > ny + nh + 36.0) {
            continue;
        }

        let cat = u32(nodes[nb + 4u] + 0.5);
        let n_sel = (nflags & 2u) != 0u;
        let n_hov = (nflags & 4u) != 0u;
        let n_col = (nflags & 8u) != 0u;
        let param0 = nodes[nb + 6u];
        let param1 = nodes[nb + 7u];
        let pulse = nodes[nb + 8u];

        let cat_rgb = cat_color(cat, theme);
        let nc = vec2<f32>(nx + nw * 0.5, ny + nh * 0.5);
        let half_sz = vec2<f32>(nw * 0.5, nh * 0.5);
        if (industrial) {
            let d = panel(wp - nc, half_sz, 6.0);
            if (d > aa) { continue; }
            let local = wp - vec2<f32>(nx, ny);
            var card = FACE + vec3<f32>(0.014 * (1.0 - local.y / nh));
            if (local.y < HEADER_H) { card += vec3<f32>(0.017); }
            if (n_hov) { card += vec3<f32>(0.014); }
            if (abs(local.y - HEADER_H) < 0.55 * aa) { card = mix(card, RULE, 0.63); }
            let mark = local - vec2<f32>(nw - 14.0, HEADER_H * 0.5);
            if (max(abs(mark.x), abs(mark.y)) < 2.6) { card = cat_rgb * 0.84; }

            // Two quiet, continuous meters. The port type owns the color.
            if (!n_col && nh >= 92.0 && local.x >= 14.0 && local.x < nw - 14.0) {
                let x = local.x - 14.0;
                let width = nw - 28.0;
                let meter = mix(cat_rgb, INK, 0.42);
                if (local.y >= nh - 22.0 && local.y < nh - 17.0) {
                    card = select(RULE, meter, x < param0 * width);
                } else if (local.y >= nh - 12.0 && local.y < nh - 9.0) {
                    card = select(RULE, vec3<f32>(0.76, 0.79, 0.79), x < param1 * width);
                }
            }
            let rim = select(RULE, mix(RULE, INK, 0.44), n_hov);
            let line = select(0.7, 1.6, n_sel);
            let mask = 1.0 - smoothstep(line - 0.6 * aa, line + 0.6 * aa, abs(d));
            card = mix(card, select(rim, SIGNAL, n_sel), mask);
            col = mix(col, card, 1.0 - smoothstep(-0.55 * aa, 0.55 * aa, d));
            continue;
        }
        let r_card: f32 = 8.0;

        // Soft elevation drop shadow
        let d_sh = sd_rbox(wp - nc - vec2<f32>(0.0, select(6.0, 9.0, n_sel)), half_sz + vec2<f32>(1.0), r_card + 2.0);
        if (d_sh < 24.0) {
            let sh = (1.0 - smoothstep(0.0, 22.0, d_sh)) * select(select(0.50, 0.62, n_sel), 0.16, is_light);
            col = mix(col, select(vec3<f32>(0.008, 0.012, 0.025), vec3<f32>(0.36, 0.46, 0.62), is_light), sh);
        }

        // Selection outer glow
        let d_card = sd_rbox(wp - nc, half_sz, r_card);
        if (n_sel && d_card > 0.0 && d_card < 14.0) {
            let glow = exp(-d_card * 0.28) * select(0.45, 0.22, is_light);
            col += mix(cat_rgb, vec3<f32>(0.35, 0.85, 1.0), 0.45) * glow;
        }

        if (d_card <= aa * 1.5) {
            let card_cov = 1.0 - smoothstep(-0.6 * aa, 0.6 * aa, d_card);
            let fy = clamp((wp.y - ny) / max(nh, 1.0), 0.0, 1.0);
            let fx = clamp((wp.x - nx) / max(nw, 1.0), 0.0, 1.0);

            let body_top = select(
                select(vec3<f32>(0.105, 0.132, 0.190), vec3<f32>(0.195, 0.232, 0.296), is_nord),
                vec3<f32>(0.985, 0.992, 1.000),
                is_light
            );
            let body_bot = select(
                select(vec3<f32>(0.072, 0.092, 0.138), vec3<f32>(0.158, 0.190, 0.246), is_nord),
                vec3<f32>(0.942, 0.958, 0.980),
                is_light
            );
            var card_col = mix(body_top, body_bot, fy);
            if (n_hov) {
                card_col = mix(card_col, mix(card_col, vec3<f32>(1.0), 0.07), 0.7);
            }

            // Category header band
            let hy = wp.y - ny;
            let hdr_mask = 1.0 - smoothstep(HEADER_H - 0.5 * aa, HEADER_H + 0.5 * aa, hy);
            let hdr_left = mix(body_top, cat_rgb, select(0.24, 0.15, is_light));
            let hdr_right = mix(body_top, cat_rgb, select(0.08, 0.05, is_light));
            card_col = mix(card_col, mix(hdr_left, hdr_right, fx), hdr_mask);

            // Top 3px category accent stripe
            let top_stripe = 1.0 - smoothstep(2.2, 3.2, hy);
            card_col = mix(card_col, mix(cat_rgb, vec3<f32>(1.0), 0.15), top_stripe * 0.95);

            // Header hairline divider
            let div_line = 1.0 - smoothstep(0.4 * aa, 1.2 * aa, abs(hy - HEADER_H));
            let div_col = select(mix(vec3<f32>(0.20, 0.26, 0.36), cat_rgb, 0.30), vec3<f32>(0.78, 0.84, 0.91), is_light);
            card_col = mix(card_col, div_col, div_line * 0.85);

            // Activity stage pulse LED (top right of header)
            let led_p = vec2<f32>(nx + nw - 14.0, ny + HEADER_H * 0.5 + 1.0);
            let d_led = length(wp - led_p);
            let led_halo = exp(-d_led * 0.38) * (0.28 + 0.55 * select(0.0, pulse, motion));
            let led_core = 1.0 - smoothstep(2.4, 3.4, d_led);
            card_col += cat_rgb * led_halo * select(0.85, 0.32, is_light);
            card_col = mix(card_col, mix(cat_rgb, vec3<f32>(1.0), 0.45 + 0.40 * select(0.0, pulse, motion)), led_core);

            // Live animated dual telemetry parameter bars at bottom of card
            if (!n_col && nh >= 92.0) {
                let bar_x0 = nx + 14.0;
                let bar_w = nw - 28.0;
                let bar0_y = ny + nh - 22.0;
                let bar_h: f32 = 5.0;
                let b0_c = vec2<f32>(bar_x0 + bar_w * 0.5, bar0_y + bar_h * 0.5);
                let d_b0 = sd_rbox(wp - b0_c, vec2<f32>(bar_w * 0.5, bar_h * 0.5), 2.2);
                if (d_b0 <= aa) {
                    let track_cov = 1.0 - smoothstep(-0.5 * aa, 0.6 * aa, d_b0);
                    let track_col = select(vec3<f32>(0.048, 0.068, 0.105), vec3<f32>(0.84, 0.89, 0.95), is_light);
                    let fill_u = clamp((wp.x - bar_x0) / max(bar_w, 1.0), 0.0, 1.0);
                    let live_p0 = clamp(param0 + 0.08 * sin(u.time_s * 2.8 + f32(ni) * 1.1), 0.06, 0.98);
                    let fill_mask = 1.0 - smoothstep(live_p0 - 0.015, live_p0 + 0.015, fill_u);
                    let fill_col = mix(cat_rgb * 0.85, mix(cat_rgb, vec3<f32>(1.0), 0.25), fill_u);
                    card_col = mix(card_col, mix(track_col, fill_col, fill_mask), track_cov);
                }

                let bar1_y = ny + nh - 12.0;
                let bar1_h: f32 = 3.2;
                let b1_c = vec2<f32>(bar_x0 + bar_w * 0.5, bar1_y + bar1_h * 0.5);
                let d_b1 = sd_rbox(wp - b1_c, vec2<f32>(bar_w * 0.5, bar1_h * 0.5), 1.4);
                if (d_b1 <= aa) {
                    let track_cov = 1.0 - smoothstep(-0.5 * aa, 0.6 * aa, d_b1);
                    let track_col = select(vec3<f32>(0.052, 0.072, 0.112), vec3<f32>(0.86, 0.90, 0.96), is_light);
                    let fill_u = clamp((wp.x - bar_x0) / max(bar_w, 1.0), 0.0, 1.0);
                    let live_p1 = clamp(param1 + 0.12 * cos(u.time_s * 3.6 + f32(ni) * 1.7), 0.08, 0.96);
                    let fill_mask = 1.0 - smoothstep(live_p1 - 0.015, live_p1 + 0.015, fill_u);
                    let fill_col = mix(port_color((cat + 1u) % 6u, theme), vec3<f32>(1.0), 0.18);
                    card_col = mix(card_col, mix(track_col, fill_col, fill_mask), track_cov);
                }
            }

            // Card rim stroke
            let rim_w = select(1.15, 1.9, n_sel);
            let rim_mask = 1.0 - smoothstep(0.0, rim_w + 0.6 * aa, abs(d_card));
            let rim_base = select(
                select(vec3<f32>(0.20, 0.27, 0.38), vec3<f32>(0.30, 0.36, 0.46), is_nord),
                vec3<f32>(0.72, 0.80, 0.89),
                is_light
            );
            let rim_col = select(
                select(mix(rim_base, cat_rgb, 0.18 + 0.22 * select(0.0, pulse, motion)), mix(rim_base, cat_rgb, 0.65), n_hov),
                mix(cat_rgb, vec3<f32>(0.45, 0.85, 1.0), 0.45),
                n_sel
            );
            card_col = mix(card_col, rim_col, rim_mask * select(0.88, 0.98, n_sel));

            col = mix(col, card_col, card_cov);
        }
    }

    // 5. Glowing Typed Circular Port Sockets with Hover & Magnetic Snap Halos
    let p_count = min(u32(u.port_count + 0.5), MAX_PORTS);
    for (var pi: u32 = 0u; pi < p_count; pi = pi + 1u) {
        let pb = pi * PORT_STRIDE;
        let pflags = u32(ports[pb + 3u] + 0.5);
        if ((pflags & 1u) == 0u) { continue; }
        let pp = vec2<f32>(ports[pb + 0u], ports[pb + 1u]);
        let dp = wp - pp;
        let d2 = dot(dp, dp);
        if (d2 > 625.0) { continue; }
        let d = sqrt(d2);
        let ptype = u32(ports[pb + 2u] + 0.5);
        let p_conn = (pflags & 2u) != 0u;
        let p_hov = (pflags & 4u) != 0u;
        let p_snap = (pflags & 8u) != 0u;
        let pcol = port_color(ptype, theme);

        if (p_snap || p_hov) {
            let pulse_r = select(10.5, 12.5 + 3.0 * sin(u.time_s * 10.0), p_snap);
            let ring_d = abs(d - pulse_r);
            let ring_cov = 1.0 - smoothstep(0.9, 2.0 + aa, ring_d);
            let glow = exp(-d * 0.16) * select(0.28, 0.58, p_snap);
            if (!industrial) { col += pcol * glow * select(0.95, 0.45, is_light); }
            col = mix(col, mix(pcol, vec3<f32>(1.0), 0.35), ring_cov * 0.92);
        }

        let outer_r = select(6.2, 7.2, p_snap);
        let outer_cov = 1.0 - smoothstep(outer_r - 0.65 * aa, outer_r + 0.65 * aa, d);
        let bezel = select(vec3<f32>(0.045, 0.060, 0.092), vec3<f32>(0.96, 0.98, 1.0), is_light);
        col = mix(col, bezel, outer_cov);

        let ring_r = outer_r - 1.5;
        let ring_cov = 1.0 - smoothstep(ring_r - 0.65 * aa, ring_r + 0.65 * aa, d);
        col = mix(col, pcol, ring_cov);

        if (p_conn || p_snap) {
            let spec_cov = 1.0 - smoothstep(1.6, 2.4 + 0.4 * aa, d);
            col = mix(col, vec3<f32>(1.0), spec_cov * 0.82);
        } else {
            let hole_cov = 1.0 - smoothstep(2.1, 2.9 + 0.4 * aa, d);
            col = mix(col, bezel, hole_cov);
        }
    }

    // 6. Live Drag-Connect Preview Bezier Wire
    if (u.wire_active > 0.5) {
        let p0 = vec2<f32>(u.wire_p0x, u.wire_p0y);
        let p3 = vec2<f32>(u.wire_p3x, u.wire_p3y);
        let dx = abs(p3.x - p0.x);
        let dy = abs(p3.y - p0.y);
        let handle = clamp(max(dx * 0.48, 52.0) + dy * 0.10, 48.0, 260.0);
        let p1 = vec2<f32>(p0.x + handle, p0.y);
        let p2 = vec2<f32>(p3.x - handle, p3.y);

        let bmin = min(min(p0, p1), min(p2, p3)) - vec2<f32>(24.0);
        let bmax = max(max(p0, p1), max(p2, p3)) + vec2<f32>(24.0);
        if (wp.x >= bmin.x && wp.x <= bmax.x && wp.y >= bmin.y && wp.y <= bmax.y) {
            let res = bezier_dist_t(wp, p0, p1, p2, p3);
            let d = res.x;
            let bt = res.y;
            let wtype = u32(u.wire_ptype + 0.5);
            let snapped = (u.wire_snapped > 0.5);
            let wcol = port_color(wtype, theme);
            let dash = select(smoothstep(0.32, 0.52, fract(bt * 16.0 - u.time_s * 2.2)), 1.0, snapped);
            let w_thick = select(select(2.4, 3.1, snapped), select(1.1, 1.5, snapped), industrial);
            let halo = exp(-d * 0.20) * select(0.30, 0.52, snapped);
            let cov = (1.0 - smoothstep(w_thick - 0.8 * aa, w_thick + 0.8 * aa, d)) * mix(0.35, 1.0, dash);
            if (!industrial) { col += wcol * halo * select(1.0, 0.40, is_light); }
            col = mix(col, mix(wcol, vec3<f32>(1.0), select(0.24, 0.42, snapped)), cov);
        }
    }

    // 7. Rubber-Band Marquee Multi-Select Rectangle
    if (u.marquee_active > 0.5) {
        let m0 = min(vec2<f32>(u.marquee_x0, u.marquee_y0), vec2<f32>(u.marquee_x1, u.marquee_y1));
        let m1 = max(vec2<f32>(u.marquee_x0, u.marquee_y0), vec2<f32>(u.marquee_x1, u.marquee_y1));
        let mc = (m0 + m1) * 0.5;
        let mh = max((m1 - m0) * 0.5, vec2<f32>(1.0));
        let dm = sd_rbox(wp - mc, mh, 4.0);
        if (dm <= 3.0 * aa) {
            let mcol = select(select(vec3<f32>(0.28, 0.76, 1.00), vec3<f32>(0.10, 0.44, 0.88), is_light), SIGNAL, industrial);
            let fill_cov = 1.0 - smoothstep(-0.5 * aa, 0.5 * aa, dm);
            col = mix(col, mcol, fill_cov * 0.15);

            let ants = fract((wp.x + wp.y) * 0.08 - u.time_s * 1.4);
            let dash = step(0.42, ants);
            let border = 1.0 - smoothstep(0.6 * aa, 1.8 * aa, abs(dm));
            col = mix(col, mix(mcol, vec3<f32>(1.0), 0.30), border * mix(0.35, 0.95, dash));
        }
    }

    // 8. Bottom-Right Interactive Spatial Minimap
    let mm_pos = vec2<f32>(u.mm_x, u.mm_y);
    let mm_sz = vec2<f32>(u.mm_w, u.mm_h);
    let mm_c = mm_pos + mm_sz * 0.5;
    let mm_half = mm_sz * 0.5;
    let d_mm_sh = sd_rbox(sp - mm_c - vec2<f32>(0.0, 4.0), mm_half + vec2<f32>(1.0), 8.0);
    if (d_mm_sh < 18.0) {
        let mm_sh = (1.0 - smoothstep(0.0, 16.0, d_mm_sh)) * select(0.52, 0.18, is_light);
        col = mix(col, select(vec3<f32>(0.01, 0.015, 0.03), vec3<f32>(0.38, 0.48, 0.62), is_light), mm_sh);
    }
    let d_mm = select(sd_rbox(sp - mm_c, mm_half, 6.0), panel(sp - mm_c, mm_half, 6.0), industrial);
    if (d_mm <= 1.8) {
        let mm_cov = 1.0 - smoothstep(-0.6 * inv_dpr, 0.7 * inv_dpr, d_mm);
        let mm_bg = select(
            select(vec3<f32>(0.052, 0.070, 0.108), vec3<f32>(0.132, 0.162, 0.214), is_nord),
            vec3<f32>(0.955, 0.970, 0.992),
            is_light
        );
        var mm_col = select(mix(col, mm_bg, 0.90), FACE, industrial);

        let mm_uv = (sp - mm_pos) / max(mm_sz, vec2<f32>(1.0));
        let mm_world = vec2<f32>(u.mm_wx + mm_uv.x * u.mm_ww, u.mm_wy + mm_uv.y * u.mm_wh);
        let mm_px_w = u.mm_ww / max(mm_sz.x, 1.0);

        for (var ei: u32 = 0u; ei < e_count; ei = ei + 1u) {
            let eb = ei * EDGE_STRIDE;
            let ep0 = vec2<f32>(edges[eb + 0u], edges[eb + 1u]);
            let ep3 = vec2<f32>(edges[eb + 6u], edges[eb + 7u]);
            let de = seg_dist(mm_world, ep0, ep3);
            if (de < mm_px_w * 2.0) {
                let ptype = u32(edges[eb + 8u] + 0.5);
                let ecov = 1.0 - smoothstep(mm_px_w * 0.5, mm_px_w * 1.6, de);
                mm_col = mix(mm_col, port_color(ptype, theme), ecov * 0.65);
            }
        }

        for (var ni: u32 = 0u; ni < n_count; ni = ni + 1u) {
            let nb = ni * NODE_STRIDE;
            let nflags = u32(nodes[nb + 5u] + 0.5);
            if ((nflags & 1u) == 0u) { continue; }
            let nx = nodes[nb + 0u];
            let ny = nodes[nb + 1u];
            let nw = nodes[nb + 2u];
            let nh = nodes[nb + 3u];
            if (mm_world.x >= nx && mm_world.x <= nx + nw && mm_world.y >= ny && mm_world.y <= ny + nh) {
                let cat = u32(nodes[nb + 4u] + 0.5);
                let n_sel = (nflags & 2u) != 0u;
                let nc_col = cat_color(cat, theme);
                mm_col = select(mix(mm_col, nc_col, 0.82), mix(nc_col, vec3<f32>(1.0), 0.45), n_sel);
            }
        }

        let view_half_w = (screen_sz * 0.5) / zoom;
        let vp_c = vec2<f32>(u.cam_x, u.cam_y);
        let vp_diff = abs(mm_world - vp_c) - view_half_w;
        let d_vp = length(max(vp_diff, vec2<f32>(0.0))) + min(max(vp_diff.x, vp_diff.y), 0.0);
        let vp_col = select(select(vec3<f32>(0.32, 0.82, 1.00), vec3<f32>(0.10, 0.42, 0.86), is_light), SIGNAL, industrial);
        if (d_vp <= 0.0) {
            mm_col = mix(mm_col, vp_col, 0.13);
        }
        let vp_border = 1.0 - smoothstep(mm_px_w * 0.4, mm_px_w * 1.6, abs(d_vp));
        mm_col = mix(mm_col, vp_col, vp_border * 0.92);

        let mm_rim = 1.0 - smoothstep(0.0, 1.4 * inv_dpr, abs(d_mm));
        let mm_rim_col = select(select(vec3<f32>(0.24, 0.34, 0.48), vec3<f32>(0.68, 0.77, 0.88), is_light), RULE, industrial);
        mm_col = mix(mm_col, mm_rim_col, mm_rim * 0.90);

        col = mix(col, mm_col, mm_cov);
    }

    // 9. Reject flash rim (cycle / port-type mismatch warning)
    if (motion && u.reject_flash > 0.01) {
        let edge_d = length((uv - vec2<f32>(0.5)) * vec2<f32>(1.5, 1.65));
        col += vec3<f32>(0.42, 0.06, 0.10) * smoothstep(0.58, 1.10, edge_d) * u.reject_flash;
    }

    return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
