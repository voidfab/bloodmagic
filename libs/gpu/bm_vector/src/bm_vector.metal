#include <metal_stdlib>
using namespace metal;

#define BMV_TILE_SZ 16u
#define BMV_MAX_TILE_TRIS 256u
#define BMV_MAX_TILE_SEGS 256u
#define BMV_MAX_TILE_DOTS 128u
#define BMV_MAX_TILE_RECTS 64u
#define BMV_MAX_TILE_SPANS 64u
#define BMV_COVERAGE_SIDE 1024u
#define BMV_ATLAS_W 512.0f
#define BMV_ATLAS_H 384.0f

struct BmvUniforms {
    uint width;
    uint height;
    uint tri_count;
    uint paint_count;
    uint seg_count;
    uint dot_count;
    uint rect_count;
    uint span_count;
    uint flags;
    float time_s;
    float grid_step;
    float dpi_scale;
    float4 bg_col;
    float4 grid_col;
    float4 grid_major_col;
};

struct BmvTri {
    float2 v0;
    float2 v1;
    float2 v2;
    float min_x;
    float min_y;
    float max_x;
    float max_y;
    uint paint_id;
    uint draw_id;
    uint flags;
    uint pad0;
    uint pad1;
    uint pad2;
};

struct BmvPaint {
    uint kind;
    uint pad0;
    float radius;
    float mid_t;
    float2 p0;
    float2 p1;
    float4 stop0;
    float4 stop1;
    float4 stop2;
};

struct BmvSeg {
    float2 a;
    float2 b;
    float4 col;
    float half_w;
    float feather;
    float pad0;
    float pad1;
};

struct BmvDot {
    float2 pos;
    float radius;
    float ring_w;
    float4 col;
};

struct BmvRect {
    float4 bounds;
    float4 fill_col;
    float4 border_col;
    float radius;
    float border_w;
    float foreground;
    float studio_bar;
};

struct BmvSpan {
    float x;
    float y;
    float w;
    float h;
    float u0;
    float v0;
    float u1;
    float v1;
    float4 col;
    float softness;
    float pad0;
    float pad1;
    float pad2;
};

static inline float4 bmv_over(float4 dst, float4 src) {
    float a = clamp(src.a, 0.0f, 1.0f);
    float inv = 1.0f - a;
    return float4(
        src.rgb * a + dst.rgb * inv,
        a + dst.a * inv
    );
}

static inline float4 bmv_sample_paint(const device BmvPaint &p, float2 pt) {
    if (p.kind == 0u) {
        return p.stop0;
    }
    float t = 0.0f;
    if (p.kind == 1u) {
        float2 d = p.p1 - p.p0;
        float len2 = dot(d, d);
        t = (len2 > 1e-6f) ? dot(pt - p.p0, d) / len2 : 0.0f;
    } else {
        float rad = max(p.radius, 1.0f);
        t = length(pt - p.p0) / rad;
    }
    t = clamp(t, 0.0f, 1.0f);
    float m = clamp(p.mid_t, 0.05f, 0.95f);
    if (t <= m) {
        return mix(p.stop0, p.stop1, t / m);
    }
    return mix(p.stop1, p.stop2, (t - m) / (1.0f - m));
}

static inline bool bmv_pt_in_tri(float2 p, float2 a, float2 b, float2 c) {
    float c0 = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    float c1 = (c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x);
    float c2 = (a.x - c.x) * (p.y - c.y) - (a.y - c.y) * (p.x - c.x);
    bool has_neg = (c0 < 0.0f) || (c1 < 0.0f) || (c2 < 0.0f);
    bool has_pos = (c0 > 0.0f) || (c1 > 0.0f) || (c2 > 0.0f);
    return !(has_neg && has_pos);
}

static inline float bmv_seg_dist(float2 p, float2 a, float2 b) {
    float2 pa = p - a;
    float2 ba = b - a;
    float denom = dot(ba, ba);
    float h = (denom > 1e-6f) ? clamp(dot(pa, ba) / denom, 0.0f, 1.0f) : 0.0f;
    return length(pa - ba * h);
}

static inline float bmv_panel_distance(float2 p, float4 b, float r) {
    float2 hs = b.zw * 0.5f;
    float2 c = b.xy + hs;
#ifdef BM_EDGES
    return bm_panel_distance(p - c, hs, r);
#else
    float rr = clamp(r, 0.0f, min(hs.x, hs.y));
    float2 q = abs(p - c) - (hs - float2(rr));
    return length(max(q, float2(0.0f))) + min(max(q.x, q.y), 0.0f) - rr;
#endif
}

static inline float4 bmv_panel_over(float4 col, float2 px, float pixel, BmvRect r, bool dark) {
    float d = bmv_panel_distance(px, r.bounds, r.radius);
    if (d < 1.2f) {
        float fill_a = clamp(0.5f - d / pixel, 0.0f, 1.0f);
        if (r.fill_col.a > 0.001f) {
            float3 paint = r.fill_col.rgb;
#if BM_INDUSTRIAL
            if (r.radius > 0.0f && dark) {
                float2 half_size = r.bounds.zw * 0.5f;
                paint = bm_machined(paint, px - r.bounds.xy - half_size, half_size, d, pixel, false);
            }
#endif
#ifdef BM_EDGES
            if (r.studio_bar > 0.5f) {
                float2 p = px - r.bounds.xy - float2(29.0f, r.bounds.w * 0.5f);
                paint = mix(paint, r.border_col.rgb, bm_studio_mark(p, 0.62f * pixel));
            }
#endif
            col = bmv_over(col, float4(paint, r.fill_col.a * fill_a));
        }
        if (r.border_w > 0.01f && r.border_col.a > 0.001f) {
            float bd = abs(d + r.border_w * 0.5f) - r.border_w * 0.5f;
            float ba = clamp(0.5f - bd / pixel, 0.0f, 1.0f);
            col = bmv_over(col, float4(r.border_col.rgb, r.border_col.a * ba));
        }
    }
    return col;
}

static inline void bmv_sort_u32(threadgroup uint *arr, uint count) {
    for (uint i = 1u; i < count; ++i) {
        uint key = arr[i];
        int j = int(i) - 1;
        while (j >= 0 && arr[uint(j)] > key) {
            arr[uint(j + 1)] = arr[uint(j)];
            j -= 1;
        }
        arr[uint(j + 1)] = key;
    }
}

kernel void bmv_render_main(
    device const BmvUniforms *u_ptr [[buffer(0)]],
    device const BmvTri *tris [[buffer(1)]],
    device const BmvPaint *paints [[buffer(2)]],
    device const BmvSeg *segs [[buffer(3)]],
    device const BmvDot *dots [[buffer(4)]],
    device const BmvRect *rects [[buffer(5)]],
    device const BmvSpan *spans [[buffer(6)]],
    device const float *atlas_sdf [[buffer(7)]],
    device uchar4 *out_bgra [[buffer(8)]],
    uint2 gid [[thread_position_in_grid]],
    uint2 tid2 [[thread_position_in_threadgroup]],
    uint2 tg_id [[threadgroup_position_in_grid]]
) {
    BmvUniforms u = *u_ptr;
    uint lid = tid2.y * BMV_TILE_SZ + tid2.x;

    float pixel = 1.0f / max(1.0f, u.dpi_scale);
    float tx0 = float(tg_id.x * BMV_TILE_SZ) * pixel - 2.0f;
    float ty0 = float(tg_id.y * BMV_TILE_SZ) * pixel - 2.0f;
    float tx1 = float(tg_id.x * BMV_TILE_SZ + BMV_TILE_SZ) * pixel + 2.0f;
    float ty1 = float(tg_id.y * BMV_TILE_SZ + BMV_TILE_SZ) * pixel + 2.0f;

    threadgroup atomic_uint tg_tri_cnt;
    threadgroup atomic_uint tg_seg_cnt;
    threadgroup atomic_uint tg_dot_cnt;
    threadgroup atomic_uint tg_rect_cnt;
    threadgroup atomic_uint tg_span_cnt;
    threadgroup uint tg_tris[BMV_MAX_TILE_TRIS];
    threadgroup uint tg_segs[BMV_MAX_TILE_SEGS];
    threadgroup uint tg_dots[BMV_MAX_TILE_DOTS];
    threadgroup uint tg_rects[BMV_MAX_TILE_RECTS];
    threadgroup uint tg_spans[BMV_MAX_TILE_SPANS];

    if (lid == 0u) {
        atomic_store_explicit(&tg_tri_cnt, 0u, memory_order_relaxed);
        atomic_store_explicit(&tg_seg_cnt, 0u, memory_order_relaxed);
        atomic_store_explicit(&tg_dot_cnt, 0u, memory_order_relaxed);
        atomic_store_explicit(&tg_rect_cnt, 0u, memory_order_relaxed);
        atomic_store_explicit(&tg_span_cnt, 0u, memory_order_relaxed);
    }
    threadgroup_barrier(mem_flags::mem_threadgroup);

    for (uint i = lid; i < u.tri_count; i += 256u) {
        BmvTri t = tris[i];
        if (t.max_x >= tx0 && t.min_x <= tx1 && t.max_y >= ty0 && t.min_y <= ty1) {
            uint slot = atomic_fetch_add_explicit(&tg_tri_cnt, 1u, memory_order_relaxed);
            if (slot < BMV_MAX_TILE_TRIS) { tg_tris[slot] = i; }
        }
    }
    for (uint i = lid; i < u.seg_count; i += 256u) {
        BmvSeg s = segs[i];
        float pad = s.half_w + s.feather + 1.5f;
        float mn_x = min(s.a.x, s.b.x) - pad;
        float mx_x = max(s.a.x, s.b.x) + pad;
        float mn_y = min(s.a.y, s.b.y) - pad;
        float mx_y = max(s.a.y, s.b.y) + pad;
        if (mx_x >= tx0 && mn_x <= tx1 && mx_y >= ty0 && mn_y <= ty1) {
            uint slot = atomic_fetch_add_explicit(&tg_seg_cnt, 1u, memory_order_relaxed);
            if (slot < BMV_MAX_TILE_SEGS) { tg_segs[slot] = i; }
        }
    }
    for (uint i = lid; i < u.dot_count; i += 256u) {
        BmvDot d = dots[i];
        float pad = d.radius + d.ring_w + 2.0f;
        if (d.pos.x + pad >= tx0 && d.pos.x - pad <= tx1 && d.pos.y + pad >= ty0 && d.pos.y - pad <= ty1) {
            uint slot = atomic_fetch_add_explicit(&tg_dot_cnt, 1u, memory_order_relaxed);
            if (slot < BMV_MAX_TILE_DOTS) { tg_dots[slot] = i; }
        }
    }
    for (uint i = lid; i < u.rect_count; i += 256u) {
        BmvRect r = rects[i];
        float pad = r.border_w + 2.0f;
        if (r.bounds.x + r.bounds.z + pad >= tx0 && r.bounds.x - pad <= tx1 &&
            r.bounds.y + r.bounds.w + pad >= ty0 && r.bounds.y - pad <= ty1) {
            uint slot = atomic_fetch_add_explicit(&tg_rect_cnt, 1u, memory_order_relaxed);
            if (slot < BMV_MAX_TILE_RECTS) { tg_rects[slot] = i; }
        }
    }
    for (uint i = lid; i < u.span_count; i += 256u) {
        BmvSpan sp = spans[i];
        if (sp.x + sp.w >= tx0 && sp.x <= tx1 && sp.y + sp.h >= ty0 && sp.y <= ty1) {
            uint slot = atomic_fetch_add_explicit(&tg_span_cnt, 1u, memory_order_relaxed);
            if (slot < BMV_MAX_TILE_SPANS) { tg_spans[slot] = i; }
        }
    }
    threadgroup_barrier(mem_flags::mem_threadgroup);

    uint n_tris = min(atomic_load_explicit(&tg_tri_cnt, memory_order_relaxed), BMV_MAX_TILE_TRIS);
    uint n_segs = min(atomic_load_explicit(&tg_seg_cnt, memory_order_relaxed), BMV_MAX_TILE_SEGS);
    uint n_dots = min(atomic_load_explicit(&tg_dot_cnt, memory_order_relaxed), BMV_MAX_TILE_DOTS);
    uint n_rects = min(atomic_load_explicit(&tg_rect_cnt, memory_order_relaxed), BMV_MAX_TILE_RECTS);
    uint n_spans = min(atomic_load_explicit(&tg_span_cnt, memory_order_relaxed), BMV_MAX_TILE_SPANS);

    if (lid == 0u && n_tris > 1u) { bmv_sort_u32(tg_tris, n_tris); }
    if (lid == 1u && n_rects > 1u) { bmv_sort_u32(tg_rects, n_rects); }
    if (lid == 2u && n_segs > 1u) { bmv_sort_u32(tg_segs, n_segs); }
    if (lid == 3u && n_dots > 1u) { bmv_sort_u32(tg_dots, n_dots); }
    if (lid == 4u && n_spans > 1u) { bmv_sort_u32(tg_spans, n_spans); }
    threadgroup_barrier(mem_flags::mem_threadgroup);

    if (gid.x >= u.width || gid.y >= u.height) {
        return;
    }

    float2 px = (float2(gid) + 0.5f) * pixel;
    float4 col = float4(u.bg_col.rgb, 1.0f);

#if !BM_INDUSTRIAL
    float2 uv = (float2(gid) + 0.5f) / float2(u.width, u.height);
    float2 dv = uv - float2(0.5f, 0.45f);
    float vig = 1.0f - clamp(dot(dv, dv) * 0.55f, 0.0f, 0.18f);
    col.rgb *= vig;
#endif

    // 1. Optional drafting grid (minor + major lines)
    if ((u.flags & 2u) != 0u && u.grid_step >= 8.0f) {
        float gs = u.grid_step;
        float gx = abs(fract(px.x / gs + 0.5f) - 0.5f) * gs;
        float gy = abs(fract(px.y / gs + 0.5f) - 0.5f) * gs;
        float dmin = min(gx, gy);
        if (dmin < 1.1f) {
            float a = clamp(1.0f - dmin, 0.0f, 1.0f);
            col = bmv_over(col, float4(u.grid_col.rgb, u.grid_col.a * a));
        }
        float ms = gs * 4.0f;
        float mx = abs(fract(px.x / ms + 0.5f) - 0.5f) * ms;
        float my = abs(fract(px.y / ms + 0.5f) - 0.5f) * ms;
        float dmaj = min(mx, my);
        if (dmaj < 1.2f) {
            float a = clamp(1.0f - dmaj * 0.85f, 0.0f, 1.0f);
            col = bmv_over(col, float4(u.grid_major_col.rgb, u.grid_major_col.a * a));
        }
    }

    // 2. Background panels
    for (uint ri = 0u; ri < n_rects; ++ri) {
        BmvRect r = rects[tg_rects[ri]];
        if (r.foreground > 0.5f) { continue; }
        col = bmv_panel_over(col, px, pixel, r, (u.flags & 1u) != 0u);
    }

    // 3. Seam-free 4x RGSS MSAA triangle rasterization (earcut + stroke meshes)
    if (n_tris > 0u) {
        const float2 offs[4] = {
            float2(-0.375f, -0.125f),
            float2( 0.125f, -0.375f),
            float2( 0.375f,  0.125f),
            float2(-0.125f,  0.375f)
        };
        float4 s_col[4] = { col, col, col, col };
        uint s_last_draw[4] = { 0xFFFFFFFFu, 0xFFFFFFFFu, 0xFFFFFFFFu, 0xFFFFFFFFu };
        bool any_hit = false;

        for (uint ti = 0u; ti < n_tris; ++ti) {
            BmvTri t = tris[tg_tris[ti]];
            if (px.x + 0.6f < t.min_x || px.x - 0.6f > t.max_x ||
                px.y + 0.6f < t.min_y || px.y - 0.6f > t.max_y) {
                continue;
            }
            bool paint_ready = false;
            float4 pcol = float4(0.0f);
            for (uint k = 0u; k < 4u; ++k) {
                if (s_last_draw[k] == t.draw_id) { continue; }
                float2 sp = px + offs[k] * pixel;
                if (bmv_pt_in_tri(sp, t.v0, t.v1, t.v2)) {
                    if (!paint_ready) {
                        uint pid = min(t.paint_id, max(u.paint_count, 1u) - 1u);
                        pcol = (u.paint_count > 0u) ? bmv_sample_paint(paints[pid], sp) : float4(1.0f);
                        paint_ready = true;
                    }
                    s_col[k] = bmv_over(s_col[k], pcol);
                    s_last_draw[k] = t.draw_id;
                    any_hit = true;
                }
            }
        }
        if (any_hit) {
            col = (s_col[0] + s_col[1] + s_col[2] + s_col[3]) * 0.25f;
        }
    }

    // 4. Foreground panels
    for (uint ri = 0u; ri < n_rects; ++ri) {
        BmvRect r = rects[tg_rects[ri]];
        if (r.foreground <= 0.5f) { continue; }
        col = bmv_panel_over(col, px, pixel, r, (u.flags & 1u) != 0u);
    }

    // 5. Crisp anti-aliased overlay segments (wireframe edges, Bezier handles, dividers)
    for (uint si = 0u; si < n_segs; ++si) {
        BmvSeg s = segs[tg_segs[si]];
        float d = bmv_seg_dist(px, s.a, s.b);
        float edge = s.half_w + s.feather * pixel;
        if (d < edge) {
            float a = clamp((edge - d) / (max(s.feather, 0.65f) * pixel), 0.0f, 1.0f);
            col = bmv_over(col, float4(s.col.rgb, s.col.a * a));
        }
    }

    // 6. Anchor points, Bezier control handles & vertices
    for (uint di = 0u; di < n_dots; ++di) {
        BmvDot d = dots[tg_dots[di]];
        float dist = length(px - d.pos);
        if (d.ring_w > 0.01f) {
            float rd = abs(dist - d.radius) - d.ring_w * 0.5f;
            if (rd < 1.0f) {
                float a = clamp(0.5f - rd / pixel, 0.0f, 1.0f);
                col = bmv_over(col, float4(d.col.rgb, d.col.a * a));
            }
        } else if (dist < d.radius + 1.0f) {
            float a = clamp(0.5f + (d.radius - dist) / pixel, 0.0f, 1.0f);
            col = bmv_over(col, float4(d.col.rgb, d.col.a * a));
        }
    }

    // 7. Optional coverage or SDF glyphs, preserving the original float atlas API
    if ((u.flags & 8u) != 0u && n_spans > 0u) {
        for (uint spi = 0u; spi < n_spans; ++spi) {
            BmvSpan sp = spans[tg_spans[spi]];
            if (px.x >= sp.x && px.x <= sp.x + sp.w && px.y >= sp.y && px.y <= sp.y + sp.h) {
                float sx = (px.x - sp.x) / max(sp.w, 1.0f);
                float sy = (px.y - sp.y) / max(sp.h, 1.0f);
                float au = mix(sp.u0, sp.u1, sx);
                float av = mix(sp.v0, sp.v1, sy);
                float a;
                if ((u.flags & 16u) != 0u) {
                    device const uchar *mask = reinterpret_cast<device const uchar *>(atlas_sdf);
                    uint2 xy = uint2(saturate(float2(au, av)) * float(BMV_COVERAGE_SIDE));
                    xy = min(xy, uint2(BMV_COVERAGE_SIDE - 1u));
                    a = float(mask[xy.y * BMV_COVERAGE_SIDE + xy.x]) / 255.0f;
                } else {
                    int ix = clamp(int(au * BMV_ATLAS_W), 0, int(BMV_ATLAS_W) - 1);
                    int iy = clamp(int(av * BMV_ATLAS_H), 0, int(BMV_ATLAS_H) - 1);
                    float sd = atlas_sdf[uint(iy) * uint(BMV_ATLAS_W) + uint(ix)];
                    a = clamp(0.5f - sd / max(sp.softness, 0.55f), 0.0f, 1.0f);
                }
                if (a > 0.01f) {
                    col = bmv_over(col, float4(sp.col.rgb, sp.col.a * a));
                }
            }
        }
    }

    uint out_idx = gid.y * u.width + gid.x;
    uchar r8 = uchar(clamp(col.r, 0.0f, 1.0f) * 255.0f + 0.5f);
    uchar g8 = uchar(clamp(col.g, 0.0f, 1.0f) * 255.0f + 0.5f);
    uchar b8 = uchar(clamp(col.b, 0.0f, 1.0f) * 255.0f + 0.5f);
    out_bgra[out_idx] = uchar4(b8, g8, r8, 255u);
}
