#include <metal_stdlib>
using namespace metal;

#ifndef BM_NODEGRAPH_MSL_INCLUDED
#define BM_NODEGRAPH_MSL_INCLUDED

constant uint BMNG_MAX_NODES = 64u;
constant uint BMNG_MAX_PORTS = 256u;
constant uint BMNG_MAX_EDGES = 128u;
constant uint BMNG_NODE_STRIDE = 12u;
constant uint BMNG_PORT_STRIDE = 8u;
constant uint BMNG_EDGE_STRIDE = 12u;
constant float BMNG_HEADER_H = 28.0f;

struct NodeGraphUniforms {
    float width;
    float height;
    float time_s;
    float cam_x;
    float cam_y;
    float cam_zoom;
    float theme_id;
    float node_count;
    float port_count;
    float edge_count;
    float wire_active;
    float wire_snapped;
    float wire_p0x;
    float wire_p0y;
    float wire_p3x;
    float wire_p3y;
    float wire_ptype;
    float marquee_active;
    float marquee_x0;
    float marquee_y0;
    float marquee_x1;
    float marquee_y1;
    float mm_x;
    float mm_y;
    float mm_w;
    float mm_h;
    float mm_wx;
    float mm_wy;
    float mm_ww;
    float mm_wh;
    float chrome_top;
    float chrome_bot;
    float dpr;
    float pad1;
    float pad2;
    float pad3;
};

static inline float bmng_sd_rbox(float2 p, float2 b, float r) {
    float2 q = abs(p) - b + float2(r);
    return length(max(q, float2(0.0f))) + min(max(q.x, q.y), 0.0f) - r;
}

static inline float3 bmng_port_color(uint ptype, uint theme) {
    bool light = (theme == 1u);
    if (ptype == 0u) return light ? float3(0.86f, 0.52f, 0.06f) : float3(0.98f, 0.74f, 0.24f);
    if (ptype == 1u) return light ? float3(0.04f, 0.56f, 0.78f) : float3(0.24f, 0.84f, 0.98f);
    if (ptype == 2u) return light ? float3(0.06f, 0.62f, 0.36f) : float3(0.22f, 0.90f, 0.58f);
    if (ptype == 3u) return light ? float3(0.48f, 0.24f, 0.82f) : float3(0.74f, 0.46f, 0.98f);
    if (ptype == 4u) return light ? float3(0.82f, 0.18f, 0.36f) : float3(0.98f, 0.38f, 0.56f);
    return light ? float3(0.22f, 0.36f, 0.76f) : float3(0.86f, 0.92f, 1.00f);
}

static inline float3 bmng_cat_color(uint cat, uint theme) {
    if (theme == 1u) {
        if (cat == 0u) return float3(0.08f, 0.58f, 0.40f);
        if (cat == 1u) return float3(0.06f, 0.50f, 0.74f);
        if (cat == 2u) return float3(0.82f, 0.48f, 0.08f);
        if (cat == 3u) return float3(0.48f, 0.26f, 0.78f);
        if (cat == 4u) return float3(0.78f, 0.22f, 0.40f);
        return float3(0.16f, 0.42f, 0.82f);
    }
    if (theme == 2u) {
        if (cat == 0u) return float3(0.56f, 0.74f, 0.54f);
        if (cat == 1u) return float3(0.53f, 0.75f, 0.82f);
        if (cat == 2u) return float3(0.92f, 0.80f, 0.55f);
        if (cat == 3u) return float3(0.71f, 0.56f, 0.68f);
        if (cat == 4u) return float3(0.82f, 0.53f, 0.44f);
        return float3(0.50f, 0.63f, 0.76f);
    }
    if (cat == 0u) return float3(0.16f, 0.82f, 0.54f);
    if (cat == 1u) return float3(0.18f, 0.76f, 0.94f);
    if (cat == 2u) return float3(0.95f, 0.68f, 0.20f);
    if (cat == 3u) return float3(0.68f, 0.42f, 0.98f);
    if (cat == 4u) return float3(0.96f, 0.36f, 0.52f);
    return float3(0.32f, 0.62f, 0.98f);
}

static inline float2 bmng_bezier_dist_t(float2 p, float2 p0, float2 p1, float2 p2, float2 p3) {
    // Precompute Horner polynomial coefficients for cubic Bezier
    float2 c3 = -p0 + 3.0f * (p1 - p2) + p3;
    float2 c2 = 3.0f * (p0 - 2.0f * p1 + p2);
    float2 c1 = 3.0f * (p1 - p0);
    float2 c0 = p0;

    float best_d2 = 1e18f;
    float best_t = 0.0f;
    float2 prev = p0;
    float prev_t = 0.0f;
    const int STEPS = 10;
    float inv_s = 1.0f / float(STEPS);
    for (int i = 1; i <= STEPS; ++i) {
        float ct = float(i) * inv_s;
        float2 cur = ((c3 * ct + c2) * ct + c1) * ct + c0;
        float2 ab = cur - prev;
        float2 ap = p - prev;
        float len2 = dot(ab, ab);
        float h = (len2 > 1e-6f) ? clamp(dot(ap, ab) / len2, 0.0f, 1.0f) : 0.0f;
        float2 diff = ap - ab * h;
        float d2 = dot(diff, diff);
        if (d2 < best_d2) {
            best_d2 = d2;
            best_t = mix(prev_t, ct, h);
        }
        prev = cur;
        prev_t = ct;
    }
    return float2(sqrt(best_d2), best_t);
}

static inline float bmng_seg_dist(float2 p, float2 a, float2 b) {
    float2 ab = b - a;
    float2 ap = p - a;
    float len2 = dot(ab, ab);
    float h = (len2 > 1e-6f) ? clamp(dot(ap, ab) / len2, 0.0f, 1.0f) : 0.0f;
    return length(ap - ab * h);
}

static inline float bmng_packet_glow(float t, float phase) {
    float d = abs(fract(t - phase + 0.5f) - 0.5f);
    float signed_d = fract(phase - t + 1.0f);
    float tail = (signed_d < 0.14f) ? exp(-signed_d * 24.0f) * 0.72f : 0.0f;
    float head = exp(-d * d * 420.0f);
    return max(head, tail);
}

kernel void bmng_render_nodegraph(
    constant NodeGraphUniforms *u [[buffer(0)]],
    device const float *nodes [[buffer(1)]],
    device const float *ports [[buffer(2)]],
    device const float *edges [[buffer(3)]],
    device uchar4 *out_bgra [[buffer(4)]],
    uint2 gid [[thread_position_in_grid]]
) {
    uint W = uint(u->width);
    uint H = uint(u->height);
    if (gid.x >= W || gid.y >= H) {
        return;
    }

    float dpr = max(u->dpr, 1.0f);
    float inv_dpr = 1.0f / dpr;
    float2 sp = (float2(float(gid.x) + 0.5f, float(gid.y) + 0.5f)) * inv_dpr;
    float2 screen_sz = float2(u->width, u->height) * inv_dpr;
    float zoom = max(u->cam_zoom, 0.05f);
    float aa = inv_dpr / zoom;
    float2 wp = (sp - screen_sz * 0.5f) / zoom + float2(u->cam_x, u->cam_y);
    uint theme = uint(u->theme_id + 0.5f);
    bool is_light = (theme == 1u);
    bool is_nord = (theme == 2u);

    // 1. Studio canvas backdrop + subtle vignette
    float2 uv = sp / screen_sz;
    float vig = length((uv - 0.5f) * float2(1.15f, 1.0f));
    float3 bg_center = is_light ? float3(0.945f, 0.962f, 0.985f)
                     : is_nord  ? float3(0.145f, 0.176f, 0.232f)
                                : float3(0.062f, 0.082f, 0.125f);
    float3 bg_edge   = is_light ? float3(0.875f, 0.910f, 0.955f)
                     : is_nord  ? float3(0.108f, 0.132f, 0.178f)
                                : float3(0.036f, 0.048f, 0.078f);
    float3 col = mix(bg_center, bg_edge, smoothstep(0.08f, 0.95f, vig));

    // 2. Infinite multi-scale engineering dot + hairline + crosshair grid
    float minor_step = 24.0f;
    float major_step = 120.0f;
    float2 g_min = abs(fract(wp / minor_step + 0.5f) - 0.5f) * minor_step;
    float d_dot = length(g_min);
    float minor_vis = smoothstep(0.32f, 0.72f, zoom);
    float dot_mask = (1.0f - smoothstep(1.05f * aa, 1.85f * aa, d_dot)) * minor_vis;

    float2 g_maj = abs(fract(wp / major_step + 0.5f) - 0.5f) * major_step;
    float d_maj_line = min(g_maj.x, g_maj.y);
    float maj_line = 1.0f - smoothstep(0.45f * aa, 1.25f * aa, d_maj_line);
    float cross_arm = max(min(g_maj.x, g_maj.y), max(g_maj.x, g_maj.y) - 5.5f * aa);
    float cross_mask = 1.0f - smoothstep(0.55f * aa, 1.35f * aa, cross_arm);

    float3 dot_col   = is_light ? float3(0.56f, 0.68f, 0.82f)
                     : is_nord  ? float3(0.34f, 0.42f, 0.54f)
                                : float3(0.20f, 0.30f, 0.44f);
    float3 maj_col   = is_light ? float3(0.64f, 0.76f, 0.89f)
                     : is_nord  ? float3(0.24f, 0.30f, 0.40f)
                                : float3(0.12f, 0.19f, 0.29f);
    float3 cross_col = is_light ? float3(0.32f, 0.52f, 0.78f)
                     : is_nord  ? float3(0.48f, 0.62f, 0.76f)
                                : float3(0.28f, 0.48f, 0.68f);

    col = mix(col, maj_col, maj_line * (is_light ? 0.52f : 0.42f));
    col = mix(col, dot_col, dot_mask * (is_light ? 0.48f : 0.46f));
    col = mix(col, cross_col, cross_mask * (is_light ? 0.55f : 0.52f));

    float orig_d = min(abs(wp.x), abs(wp.y));
    float orig_line = 1.0f - smoothstep(0.5f * aa, 1.5f * aa, orig_d);
    col = mix(col, cross_col, orig_line * 0.22f);

    // 3. Smooth anti-aliased cubic Bezier wires + directional glowing data-flow packets
    uint e_count = min(uint(u->edge_count + 0.5f), BMNG_MAX_EDGES);
    for (uint ei = 0u; ei < e_count; ++ei) {
        uint eb = ei * BMNG_EDGE_STRIDE;
        float2 p0 = float2(edges[eb + 0u], edges[eb + 1u]);
        float2 p1 = float2(edges[eb + 2u], edges[eb + 3u]);
        float2 p2 = float2(edges[eb + 4u], edges[eb + 5u]);
        float2 p3 = float2(edges[eb + 6u], edges[eb + 7u]);

        float2 bmin = min(min(p0, p1), min(p2, p3)) - float2(14.0f + 8.0f * aa);
        float2 bmax = max(max(p0, p1), max(p2, p3)) + float2(14.0f + 8.0f * aa);
        if (wp.x < bmin.x || wp.x > bmax.x || wp.y < bmin.y || wp.y > bmax.y) {
            continue;
        }

        float2 res = bmng_bezier_dist_t(wp, p0, p1, p2, p3);
        float d = res.x;
        if (d > 14.0f + 6.0f * aa) {
            continue;
        }
        float bt = res.y;

        uint ptype = uint(edges[eb + 8u] + 0.5f);
        float phase = edges[eb + 9u];
        float strength = edges[eb + 10u];
        uint eflags = uint(edges[eb + 11u] + 0.5f);
        bool e_sel = (eflags & 1u) != 0u;
        bool e_hov = (eflags & 2u) != 0u;

        // Soft ambient drop shadow right around the cable (zero extra Bezier evals!)
        float sh_alpha = exp(-d * d * 0.055f) * (is_light ? 0.14f : 0.36f);
        col = mix(col, is_light ? float3(0.45f, 0.56f, 0.72f) : float3(0.01f, 0.02f, 0.04f), sh_alpha);

        float3 wire_rgb = bmng_port_color(ptype, theme);
        float w_thick = (e_sel ? 2.85f : (e_hov ? 2.55f : 2.15f)) + 0.30f * aa;

        // Ambient wire glow halo
        float halo = exp(-d * 0.25f) * (e_sel ? 0.42f : (is_light ? 0.12f : 0.25f));
        col += wire_rgb * halo * (is_light ? 0.35f : 1.0f);

        // Core crisp anti-aliased Bezier stroke
        float core_cov = 1.0f - smoothstep(w_thick - 0.85f * aa, w_thick + 0.85f * aa, d);
        float inner_hi = 1.0f - smoothstep(0.0f, w_thick * 0.65f, d);
        float3 stroke_col = mix(wire_rgb * (is_light ? 0.88f : 0.82f),
                                is_light ? mix(wire_rgb, float3(1.0f), 0.35f) : mix(wire_rgb, float3(1.0f), 0.45f),
                                inner_hi * 0.65f);
        if (e_sel) {
            stroke_col = mix(stroke_col, float3(1.0f, 0.98f, 0.90f), 0.40f);
        }
        col = mix(col, stroke_col, core_cov);

        // Two directional luminous data-flow packets racing along each active wire
        float pkt = max(bmng_packet_glow(bt, phase), bmng_packet_glow(bt, fract(phase + 0.5f)));
        float pkt_radial = exp(-d * d / max(9.5f, 6.0f * aa * aa));
        float pkt_core = 1.0f - smoothstep(w_thick * 0.8f, w_thick * 1.9f + aa, d);
        float pkt_v = pkt * strength;
        float3 pkt_glow_col = is_light ? mix(wire_rgb, float3(1.0f), 0.55f) : mix(wire_rgb, float3(1.0f), 0.72f);
        col += wire_rgb * (pkt_radial * pkt_v * (is_light ? 0.26f : 0.65f));
        col = mix(col, pkt_glow_col, clamp(pkt_core * pkt_v * 0.92f, 0.0f, 1.0f));
    }

    // 4. Frosted / Anodized Beveled Node Cards
    uint n_count = min(uint(u->node_count + 0.5f), BMNG_MAX_NODES);
    for (uint ni = 0u; ni < n_count; ++ni) {
        uint nb = ni * BMNG_NODE_STRIDE;
        uint nflags = uint(nodes[nb + 5u] + 0.5f);
        if ((nflags & 1u) == 0u) {
            continue;
        }
        float nx = nodes[nb + 0u];
        float ny = nodes[nb + 1u];
        float nw = nodes[nb + 2u];
        float nh = nodes[nb + 3u];
        if (wp.x < nx - 26.0f || wp.x > nx + nw + 26.0f || wp.y < ny - 20.0f || wp.y > ny + nh + 32.0f) {
            continue;
        }

        uint cat = uint(nodes[nb + 4u] + 0.5f);
        bool n_sel = (nflags & 2u) != 0u;
        bool n_hov = (nflags & 4u) != 0u;
        bool n_col = (nflags & 8u) != 0u;
        float param0 = nodes[nb + 6u];
        float param1 = nodes[nb + 7u];
        float pulse = nodes[nb + 8u];
        float3 cat_rgb = bmng_cat_color(cat, theme);

        float2 ncenter = float2(nx + nw * 0.5f, ny + nh * 0.5f);
        float2 nhalf = float2(nw * 0.5f, nh * 0.5f);
        float2 lp = wp - ncenter;
        float corner_r = 9.0f;

        float d_sh = bmng_sd_rbox(lp - float2(0.0f, 6.0f), nhalf + float2(1.0f), corner_r + 1.0f);
        float sh_a = (1.0f - smoothstep(-2.0f, 20.0f, d_sh)) * (is_light ? 0.16f : 0.48f);
        col = mix(col, is_light ? float3(0.36f, 0.48f, 0.64f) : float3(0.008f, 0.012f, 0.024f), sh_a);

        float d_card = bmng_sd_rbox(lp, nhalf, corner_r);

        if (n_sel || n_hov) {
            float aura_w = n_sel ? 10.0f : 6.0f;
            float aura = exp(-max(d_card, 0.0f) / aura_w) * (n_sel ? 0.44f : 0.22f);
            float3 aura_c = n_sel ? mix(cat_rgb, float3(0.38f, 0.78f, 1.0f), 0.5f) : cat_rgb;
            col = mix(col, aura_c, clamp(aura * (is_light ? 0.55f : 0.90f), 0.0f, 0.75f));
        }

        if (d_card <= 2.2f * aa) {
            float card_cov = 1.0f - smoothstep(-0.7f * aa, 0.8f * aa, d_card);
            float fy = clamp((wp.y - ny) / max(nh, 1.0f), 0.0f, 1.0f);
            float fx = clamp((wp.x - nx) / max(nw, 1.0f), 0.0f, 1.0f);

            float3 body_top = is_light ? float3(0.988f, 0.992f, 0.998f)
                            : is_nord  ? float3(0.188f, 0.224f, 0.292f)
                                       : float3(0.106f, 0.138f, 0.204f);
            float3 body_bot = is_light ? float3(0.942f, 0.958f, 0.980f)
                            : is_nord  ? float3(0.156f, 0.186f, 0.246f)
                                       : float3(0.076f, 0.098f, 0.148f);
            float3 card_col = mix(body_top, body_bot, fy);
            card_col = mix(col, card_col, is_light ? 0.94f : 0.92f);

            float hy = wp.y - ny;
            float hdr_mask = 1.0f - smoothstep(BMNG_HEADER_H - 0.6f * aa, BMNG_HEADER_H + 0.6f * aa, hy);
            float3 hdr_left = is_light ? mix(float3(0.94f, 0.96f, 0.99f), cat_rgb, 0.20f)
                                       : mix(body_top, cat_rgb, 0.26f);
            float3 hdr_right = is_light ? mix(float3(0.96f, 0.97f, 0.99f), cat_rgb, 0.08f)
                                        : mix(body_top, cat_rgb, 0.09f);
            float3 hdr_col = mix(hdr_left, hdr_right, fx);
            card_col = mix(card_col, hdr_col, hdr_mask);

            float top_stripe = 1.0f - smoothstep(2.2f, 3.2f, hy);
            card_col = mix(card_col, mix(cat_rgb, float3(1.0f), 0.15f), top_stripe * 0.95f);

            float div_line = 1.0f - smoothstep(0.4f * aa, 1.2f * aa, abs(hy - BMNG_HEADER_H));
            float3 div_col = is_light ? float3(0.78f, 0.84f, 0.91f) : mix(float3(0.20f, 0.26f, 0.36f), cat_rgb, 0.30f);
            card_col = mix(card_col, div_col, div_line * 0.85f);

            float2 led_p = float2(nx + nw - 14.0f, ny + BMNG_HEADER_H * 0.5f + 1.0f);
            float d_led = length(wp - led_p);
            float led_halo = exp(-d_led * 0.38f) * (0.28f + 0.55f * pulse);
            float led_core = 1.0f - smoothstep(2.4f, 3.4f, d_led);
            card_col += cat_rgb * led_halo * (is_light ? 0.32f : 0.85f);
            card_col = mix(card_col, mix(cat_rgb, float3(1.0f), 0.45f + 0.40f * pulse), led_core);

            if (!n_col && nh >= 92.0f) {
                float bar_x0 = nx + 14.0f;
                float bar_w = nw - 28.0f;
                float bar0_y = ny + nh - 24.0f;
                float bar_h = 5.5f;

                float2 b0_c = float2(bar_x0 + bar_w * 0.5f, bar0_y + bar_h * 0.5f);
                float d_b0 = bmng_sd_rbox(wp - b0_c, float2(bar_w * 0.5f, bar_h * 0.5f), 2.5f);
                if (d_b0 <= aa) {
                    float track_cov = 1.0f - smoothstep(-0.5f * aa, 0.6f * aa, d_b0);
                    float3 track_col = is_light ? float3(0.84f, 0.89f, 0.95f) : float3(0.05f, 0.07f, 0.11f);
                    float fill_u = clamp((wp.x - bar_x0) / max(bar_w, 1.0f), 0.0f, 1.0f);
                    float live_p0 = clamp(param0 + 0.08f * sin(u->time_s * 2.8f + float(ni) * 1.1f), 0.06f, 0.98f);
                    float fill_mask = 1.0f - smoothstep(live_p0 - 0.015f, live_p0 + 0.015f, fill_u);
                    float3 fill_col = mix(cat_rgb * 0.85f, mix(cat_rgb, float3(1.0f), 0.25f), fill_u);
                    card_col = mix(card_col, mix(track_col, fill_col, fill_mask), track_cov);
                }

                float bar1_y = ny + nh - 13.0f;
                float bar1_h = 3.5f;
                float2 b1_c = float2(bar_x0 + bar_w * 0.5f, bar1_y + bar1_h * 0.5f);
                float d_b1 = bmng_sd_rbox(wp - b1_c, float2(bar_w * 0.5f, bar1_h * 0.5f), 1.6f);
                if (d_b1 <= aa) {
                    float track_cov = 1.0f - smoothstep(-0.5f * aa, 0.6f * aa, d_b1);
                    float3 track_col = is_light ? float3(0.86f, 0.90f, 0.96f) : float3(0.055f, 0.075f, 0.115f);
                    float fill_u = clamp((wp.x - bar_x0) / max(bar_w, 1.0f), 0.0f, 1.0f);
                    float live_p1 = clamp(param1 + 0.12f * cos(u->time_s * 3.6f + float(ni) * 1.7f), 0.08f, 0.96f);
                    float fill_mask = 1.0f - smoothstep(live_p1 - 0.015f, live_p1 + 0.015f, fill_u);
                    float3 fill_col = mix(bmng_port_color((cat + 1u) % 6u, theme), float3(1.0f), 0.18f);
                    card_col = mix(card_col, mix(track_col, fill_col, fill_mask), track_cov);
                }
            }

            float rim_w = n_sel ? 1.85f : 1.15f;
            float rim_mask = 1.0f - smoothstep(0.0f, rim_w + 0.6f * aa, abs(d_card));
            float3 rim_base = is_light ? float3(0.72f, 0.80f, 0.89f)
                            : is_nord  ? float3(0.30f, 0.36f, 0.46f)
                                       : float3(0.20f, 0.27f, 0.38f);
            float3 rim_col = n_sel ? mix(cat_rgb, float3(0.45f, 0.85f, 1.0f), 0.45f)
                           : n_hov ? mix(rim_base, cat_rgb, 0.65f)
                                   : mix(rim_base, cat_rgb, 0.18f + 0.22f * pulse);
            card_col = mix(card_col, rim_col, rim_mask * (n_sel ? 0.98f : 0.88f));

            col = mix(col, card_col, card_cov);
        }
    }

    // 5. Crisp Circular Typed Port Sockets with Hover / Magnetic Snap Halos
    uint p_count = min(uint(u->port_count + 0.5f), BMNG_MAX_PORTS);
    for (uint pi = 0u; pi < p_count; ++pi) {
        uint pb = pi * BMNG_PORT_STRIDE;
        uint pflags = uint(ports[pb + 3u] + 0.5f);
        if ((pflags & 1u) == 0u) {
            continue;
        }
        float2 pp = float2(ports[pb + 0u], ports[pb + 1u]);
        float2 dp = wp - pp;
        float d2 = dot(dp, dp);
        if (d2 > 625.0f) {
            continue;
        }
        float d = sqrt(d2);
        uint ptype = uint(ports[pb + 2u] + 0.5f);
        bool p_conn = (pflags & 2u) != 0u;
        bool p_hov  = (pflags & 4u) != 0u;
        bool p_snap = (pflags & 8u) != 0u;
        float3 pcol = bmng_port_color(ptype, theme);

        if (p_snap || p_hov) {
            float pulse_r = p_snap ? (12.5f + 3.0f * sin(u->time_s * 10.0f)) : 10.5f;
            float ring_d = abs(d - pulse_r);
            float ring_cov = 1.0f - smoothstep(0.9f, 2.0f + aa, ring_d);
            float glow = exp(-d * 0.16f) * (p_snap ? 0.58f : 0.28f);
            col += pcol * glow * (is_light ? 0.45f : 0.95f);
            col = mix(col, mix(pcol, float3(1.0f), 0.35f), ring_cov * 0.92f);
        }

        float outer_r = p_snap ? 7.2f : 6.2f;
        float outer_cov = 1.0f - smoothstep(outer_r - 0.65f * aa, outer_r + 0.65f * aa, d);
        float3 bezel = is_light ? float3(0.96f, 0.98f, 1.0f) : float3(0.045f, 0.060f, 0.092f);
        col = mix(col, bezel, outer_cov);

        float ring_r = outer_r - 1.5f;
        float ring_cov = 1.0f - smoothstep(ring_r - 0.65f * aa, ring_r + 0.65f * aa, d);
        col = mix(col, pcol, ring_cov);

        if (p_conn || p_snap) {
            float spec_cov = 1.0f - smoothstep(1.6f, 2.4f + 0.4f * aa, d);
            col = mix(col, float3(1.0f), spec_cov * 0.82f);
        } else {
            float hole_cov = 1.0f - smoothstep(2.1f, 2.9f + 0.4f * aa, d);
            col = mix(col, bezel, hole_cov);
        }
    }

    // 6. Live Drag-Connect Preview Bezier Wire
    if (u->wire_active > 0.5f) {
        float2 p0 = float2(u->wire_p0x, u->wire_p0y);
        float2 p3 = float2(u->wire_p3x, u->wire_p3y);
        float dx = abs(p3.x - p0.x);
        float dy = abs(p3.y - p0.y);
        float handle = clamp(max(dx * 0.48f, 52.0f) + dy * 0.10f, 48.0f, 260.0f);
        float2 p1 = float2(p0.x + handle, p0.y);
        float2 p2 = float2(p3.x - handle, p3.y);

        float2 bmin = min(min(p0, p1), min(p2, p3)) - float2(24.0f);
        float2 bmax = max(max(p0, p1), max(p2, p3)) + float2(24.0f);
        if (wp.x >= bmin.x && wp.x <= bmax.x && wp.y >= bmin.y && wp.y <= bmax.y) {
            float2 res = bmng_bezier_dist_t(wp, p0, p1, p2, p3);
            float d = res.x;
            float bt = res.y;
            uint wtype = uint(u->wire_ptype + 0.5f);
            bool snapped = (u->wire_snapped > 0.5f);
            float3 wcol = bmng_port_color(wtype, theme);
            float dash = snapped ? 1.0f : smoothstep(0.32f, 0.52f, fract(bt * 16.0f - u->time_s * 2.2f));
            float w_thick = snapped ? 3.1f : 2.4f;
            float halo = exp(-d * 0.20f) * (snapped ? 0.52f : 0.30f);
            float cov = (1.0f - smoothstep(w_thick - 0.8f * aa, w_thick + 0.8f * aa, d)) * mix(0.35f, 1.0f, dash);
            col += wcol * halo * (is_light ? 0.40f : 1.0f);
            col = mix(col, mix(wcol, float3(1.0f), snapped ? 0.42f : 0.24f), cov);
        }
    }

    // 7. Rubber-Band Marquee Multi-Select Rectangle
    if (u->marquee_active > 0.5f) {
        float2 m0 = min(float2(u->marquee_x0, u->marquee_y0), float2(u->marquee_x1, u->marquee_y1));
        float2 m1 = max(float2(u->marquee_x0, u->marquee_y0), float2(u->marquee_x1, u->marquee_y1));
        float2 mc = (m0 + m1) * 0.5f;
        float2 mh = max((m1 - m0) * 0.5f, float2(1.0f));
        float dm = bmng_sd_rbox(wp - mc, mh, 4.0f);
        if (dm <= 3.0f * aa) {
            float3 mcol = is_light ? float3(0.10f, 0.44f, 0.88f) : float3(0.28f, 0.76f, 1.00f);
            float fill_cov = 1.0f - smoothstep(-0.5f * aa, 0.5f * aa, dm);
            col = mix(col, mcol, fill_cov * (is_light ? 0.14f : 0.15f));

            float ants = fract((wp.x + wp.y) * 0.08f - u->time_s * 1.4f);
            float dash = step(0.42f, ants);
            float border = 1.0f - smoothstep(0.6f * aa, 1.8f * aa, abs(dm));
            col = mix(col, mix(mcol, float3(1.0f), 0.30f), border * mix(0.35f, 0.95f, dash));
        }
    }

    // 8. Sleek Bottom-Right Interactive Spatial Minimap (Logical Screen Space)
    float2 mm_pos = float2(u->mm_x, u->mm_y);
    float2 mm_sz = float2(u->mm_w, u->mm_h);
    float2 mm_c = mm_pos + mm_sz * 0.5f;
    float2 mm_half = mm_sz * 0.5f;
    float d_mm_sh = bmng_sd_rbox(sp - mm_c - float2(0.0f, 4.0f), mm_half + float2(1.0f), 10.0f);
    if (d_mm_sh < 18.0f) {
        float mm_sh = (1.0f - smoothstep(0.0f, 16.0f, d_mm_sh)) * (is_light ? 0.18f : 0.52f);
        col = mix(col, is_light ? float3(0.38f, 0.48f, 0.62f) : float3(0.01f, 0.015f, 0.03f), mm_sh);
    }
    float d_mm = bmng_sd_rbox(sp - mm_c, mm_half, 9.0f);
    if (d_mm <= 1.8f) {
        float mm_cov = 1.0f - smoothstep(-0.6f * inv_dpr, 0.7f * inv_dpr, d_mm);
        float3 mm_bg = is_light ? float3(0.955f, 0.970f, 0.992f)
                     : is_nord  ? float3(0.135f, 0.165f, 0.218f)
                                : float3(0.055f, 0.074f, 0.114f);
        float3 mm_col = mix(col, mm_bg, 0.88f);

        float2 mm_uv = (sp - mm_pos) / max(mm_sz, float2(1.0f));
        float2 mm_world = float2(u->mm_wx + mm_uv.x * u->mm_ww, u->mm_wy + mm_uv.y * u->mm_wh);
        float mm_px_w = u->mm_ww / max(mm_sz.x, 1.0f);

        for (uint ei = 0u; ei < e_count; ++ei) {
            uint eb = ei * BMNG_EDGE_STRIDE;
            float2 ep0 = float2(edges[eb + 0u], edges[eb + 1u]);
            float2 ep3 = float2(edges[eb + 6u], edges[eb + 7u]);
            float de = bmng_seg_dist(mm_world, ep0, ep3);
            if (de < mm_px_w * 2.0f) {
                uint ptype = uint(edges[eb + 8u] + 0.5f);
                float ecov = 1.0f - smoothstep(mm_px_w * 0.5f, mm_px_w * 1.6f, de);
                mm_col = mix(mm_col, bmng_port_color(ptype, theme), ecov * 0.62f);
            }
        }

        for (uint ni = 0u; ni < n_count; ++ni) {
            uint nb = ni * BMNG_NODE_STRIDE;
            uint nflags = uint(nodes[nb + 5u] + 0.5f);
            if ((nflags & 1u) == 0u) { continue; }
            float nx = nodes[nb + 0u];
            float ny = nodes[nb + 1u];
            float nw = nodes[nb + 2u];
            float nh = nodes[nb + 3u];
            if (mm_world.x >= nx && mm_world.x <= nx + nw && mm_world.y >= ny && mm_world.y <= ny + nh) {
                uint cat = uint(nodes[nb + 4u] + 0.5f);
                bool n_sel = (nflags & 2u) != 0u;
                float3 nc = bmng_cat_color(cat, theme);
                mm_col = n_sel ? mix(nc, float3(1.0f), 0.45f) : mix(mm_col, nc, 0.80f);
            }
        }

        float2 view_half_w = (screen_sz * 0.5f) / zoom;
        float2 vp_c = float2(u->cam_x, u->cam_y);
        float2 vp_diff = abs(mm_world - vp_c) - view_half_w;
        float d_vp = length(max(vp_diff, float2(0.0f))) + min(max(vp_diff.x, vp_diff.y), 0.0f);
        float3 vp_col = is_light ? float3(0.10f, 0.42f, 0.86f) : float3(0.32f, 0.82f, 1.00f);
        if (d_vp <= 0.0f) {
            mm_col = mix(mm_col, vp_col, is_light ? 0.12f : 0.14f);
        }
        float vp_border = 1.0f - smoothstep(mm_px_w * 0.4f, mm_px_w * 1.6f, abs(d_vp));
        mm_col = mix(mm_col, vp_col, vp_border * 0.92f);

        float mm_rim = 1.0f - smoothstep(0.0f, 1.4f * inv_dpr, abs(d_mm));
        float3 mm_rim_col = is_light ? float3(0.68f, 0.77f, 0.88f) : float3(0.24f, 0.34f, 0.48f);
        mm_col = mix(mm_col, mm_rim_col, mm_rim * 0.90f);

        col = mix(col, mm_col, mm_cov);
    }

    // 9. Sleek Studio Top Header & Bottom Status Chrome Strips (No pill buttons!)
    float top_h = u->chrome_top;
    float bot_y = screen_sz.y - u->chrome_bot;
    float3 chrome_bg = is_light ? float3(0.955f, 0.970f, 0.990f)
                     : is_nord  ? float3(0.130f, 0.158f, 0.210f)
                                : float3(0.048f, 0.064f, 0.098f);
    float3 chrome_ln = is_light ? float3(0.76f, 0.83f, 0.91f)
                     : is_nord  ? float3(0.25f, 0.31f, 0.41f)
                                : float3(0.16f, 0.23f, 0.33f);
    if (sp.y <= top_h + 1.5f) {
        float c_cov = 1.0f - smoothstep(top_h - 0.5f * inv_dpr, top_h + 0.5f * inv_dpr, sp.y);
        col = mix(col, chrome_bg, c_cov * 0.90f);
        float ln = 1.0f - smoothstep(0.0f, 1.1f * inv_dpr, abs(sp.y - top_h));
        col = mix(col, chrome_ln, ln * 0.90f);
    }
    if (sp.y >= bot_y - 1.5f) {
        float c_cov = smoothstep(bot_y - 0.5f * inv_dpr, bot_y + 0.5f * inv_dpr, sp.y);
        col = mix(col, chrome_bg, c_cov * 0.90f);
        float ln = 1.0f - smoothstep(0.0f, 1.1f * inv_dpr, abs(sp.y - bot_y));
        col = mix(col, chrome_ln, ln * 0.90f);
    }

    float3 clamped = clamp(col, float3(0.0f), float3(1.0f));
    uchar r = uchar(clamped.x * 255.0f + 0.5f);
    uchar g = uchar(clamped.y * 255.0f + 0.5f);
    uchar b = uchar(clamped.z * 255.0f + 0.5f);
    out_bgra[gid.y * W + gid.x] = uchar4(b, g, r, uchar(255u));
}

#endif
