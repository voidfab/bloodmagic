/* MIT License - BloodMagic C-ABI Host Bridge Metal/IOSurface Shim */
#import <Foundation/Foundation.h>
#import <IOSurface/IOSurface.h>
#import <Metal/Metal.h>
#include <math.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>
#include <time.h>

#include "bm_gpui.h"

#define BMC_MAX_SURFACES 64u
#define BMC_MAX_BUFS 10u
#define BMC_MAX_DIM 8192u
#define BMC_SIGNAL_EVENT_CAP 64u
#define BMC_TEXT_RUNS 12u

// Mirror bm_text_gpu.GlyphQuad. Preserve the initial positions so camera
// movement can be applied absolutely, without accumulating rounding errors.
typedef struct {
    float x, y, w, h;
    uint32_t uv, rgba, flags, clip_x;
} BmcGlyph;
_Static_assert(sizeof(BmcGlyph) == 32u, "BmtgGlyphQuad stride");

typedef struct {
    uint32_t first, end;
} BmcTextRun;

/* Buffer slot conventions shared with src/cabi.blood:
 * Charts:         0=uniform(640), 1=data(20480), 2=badge(245760)
 * NodeGraph:      0=uniform(144), 1=nodes(3072), 2=ports(8192), 3=edges(6144)
 * Optics:         0=uniform(256), 1=sizes(16)
 * Dock:           0=uniform(128), 1=leaves(768), 2=tabs(1024), 3=splits(512), 4=tab_text(1024), 5=sdf_atlas(196608)
 * Timeline:       0=uniform(512), 1=tracks(512), 2=clips(2048), 3=kfs(4096), 4=spans(5120), 5=text(4096), 6=sdf_atlas(196608), 8=curve_lut(4096)
 * DevTools:       0=uniform(384), 1=audit(1024), 2=stops(768), 3=frames(1920), 4=spans(7168), 5=text(8192), 6=sdf_atlas(196608)
 * CanvasPro:      0=uniform(256), 1=nodes(3072)
 * Markdown:       0=uniform(256), 1=blocks(3072)
 * Tree:           0=uniform(256), 1=rows(2048)
 * EffectsSummary: 0=uniform(256), 1=services(512)
 */

// Embedded graph hit boxes are in surface pixels. Store the displacement
// in graph units so the same layout survives resizing and zoom.
typedef struct BmcGraphAxis {
    float start, span, delta;
} BmcGraphAxis;

typedef struct BmcSurface {
    uint8_t active;
    uint32_t generation;
    uint32_t widget_kind;
    uint32_t width;
    uint32_t height;
    float scale;
    uint32_t theme_id;
    float time_s;
    float ptr_x;
    float ptr_y;
    uint8_t ptr_down;
    BmcGraphAxis graph_axes[8];
    float graph_scale;
    int graph_drag;
    uint32_t ptr_mods;
    float scroll_x;
    float scroll_y;
    uint32_t last_key;
    uint32_t key_mods;
    uint32_t key_seq;
    uint8_t paused;
    uint8_t dirty;
    uint32_t last_gpu_us;
    uint32_t stride_bytes;
    uint32_t iosurface_bytes_per_row;
    uint8_t skip_readback;
    uint32_t num_bufs;
    uint32_t iosurface_id;
    int64_t signal_vals[BM_SIGNAL_COUNT];
    uint64_t signal_epoch;
    uint32_t event_head;
    uint32_t event_count;
    BmSignalEvent event_ring[BMC_SIGNAL_EVENT_CAP];
    uint32_t buf_sizes[BMC_MAX_BUFS];
    void *buf_ptrs[BMC_MAX_BUFS];
    __strong id<MTLBuffer> bufs[BMC_MAX_BUFS];
    __strong id<MTLBuffer> output_buf;
    __strong id<MTLTexture> mtl_texture;
    IOSurfaceRef iosurface;
    __strong id<MTLDevice> dev;
    __strong id<MTLCommandQueue> queue;
    __strong id<MTLLibrary> lib;
    __strong id<MTLComputePipelineState> pipe;
    __strong id<MTLComputePipelineState> classic_pipe;
    __strong id<MTLLibrary> bmtg_lib;
    __strong id<MTLComputePipelineState> pipe_bmtg_clear;
    __strong id<MTLComputePipelineState> pipe_bmtg_bin;
    __strong id<MTLComputePipelineState> pipe_bmtg_comp;
    __strong id<MTLBuffer> bmtg_params_buf;
    __strong id<MTLBuffer> bmtg_atlas_buf;
    __strong id<MTLBuffer> bmtg_quad_buf;
    __strong id<MTLBuffer> bmtg_tile_counts_buf;
    __strong id<MTLBuffer> bmtg_tile_indices_buf;
    uint32_t bmtg_atlas_w;
    uint32_t bmtg_atlas_h;
    uint32_t bmtg_tile_cols;
    uint32_t bmtg_tile_rows;
    uint32_t bmtg_quad_count;
    uint32_t bmtg_max_quads;
    uint32_t bmtg_max_per_tile;
    uint64_t bmtg_text_key;
    uint8_t bmtg_text_ready;
    __strong NSData *bmtg_origins;
    BmcTextRun bmtg_runs[BMC_TEXT_RUNS];
    char driver_route[128];
    char driver_filter[128];
    uint32_t driver_focused_idx;
    uint8_t *driver_pending_out;
    uint32_t driver_pending_out_len;
    uint8_t *driver_pending_cmd;
    uint32_t driver_pending_cmd_len;
} BmcSurface;

static BmcSurface g_slots[BMC_MAX_SURFACES];
static uint32_t g_next_gen = 1u;

/* Entry points implemented in Blood (src/cabi.blood); weak stubs only cover
 * `blood test` binaries where unused `@export` symbols are dead-stripped. */
__attribute__((weak)) int32_t bm_cabi_blood_compile(uint64_t slot, uint32_t widget_kind) {
    (void)slot; (void)widget_kind;
    return BM_ERR_GPU;
}
__attribute__((weak)) int32_t bm_cabi_blood_compile_text(uint64_t slot) {
    (void)slot;
    return BM_OK;
}
__attribute__((weak)) int32_t bm_cabi_blood_emit_text(
    uint64_t slot,
    uint32_t widget_kind,
    uint32_t width,
    uint32_t height,
    float scale,
    uint32_t theme_id,
    uint32_t mode_u,
    uint32_t paused) {
    (void)slot; (void)widget_kind; (void)width; (void)height;
    (void)scale; (void)theme_id; (void)mode_u; (void)paused;
    return BM_OK;
}
__attribute__((weak)) int32_t bm_cabi_blood_bake_atlas(uint64_t slot, uint32_t widget_kind) {
    (void)slot; (void)widget_kind;
    return BM_OK;
}
__attribute__((weak)) int32_t bm_cabi_blood_pack(
    uint64_t slot,
    uint32_t widget_kind,
    uint32_t width,
    uint32_t height,
    float scale,
    uint32_t theme_id,
    float time_s,
    float ptr_x,
    float ptr_y,
    uint32_t ptr_down,
    float scroll_x,
    float scroll_y,
    uint32_t last_key,
    uint32_t key_seq,
    uint32_t paused) {
    (void)slot; (void)widget_kind; (void)width; (void)height; (void)scale;
    (void)theme_id; (void)time_s; (void)ptr_x; (void)ptr_y; (void)ptr_down;
    (void)scroll_x; (void)scroll_y; (void)last_key; (void)key_seq; (void)paused;
    return BM_ERR_GPU;
}
__attribute__((weak)) uint64_t bm_cabi_blood_heap_allocs(void) {
    return 0u;
}
__attribute__((weak)) int64_t bm_cabi_blood_eval_signals(
    int64_t theme_id,
    int64_t param_scalar,
    int64_t dirty_epoch,
    int64_t selected_index) {
    int64_t th = theme_id < 0 ? 0 : (theme_id > BM_THEME_INDUSTRIAL ? BM_THEME_INDUSTRIAL : theme_id);
    int64_t ps = param_scalar < 25 ? 25 : (param_scalar > 400 ? 400 : param_scalar);
    int64_t ep = dirty_epoch < 0 ? 0 : dirty_epoch;
    return th * 1000 + ps + ep + selected_index;
}
__attribute__((weak)) int32_t bm_cabi_blood_driver_snapshot_json(
    uint64_t slot,
    uint64_t out_buf,
    uint32_t out_cap,
    uint64_t out_len) {
    (void)slot; (void)out_buf; (void)out_cap; (void)out_len;
    return BM_ERR_INVALID_ARG;
}
__attribute__((weak)) int32_t bm_cabi_blood_driver_compact_snapshot(
    uint64_t slot,
    uint64_t out_buf,
    uint32_t out_cap,
    uint64_t out_len) {
    (void)slot; (void)out_buf; (void)out_cap; (void)out_len;
    return BM_ERR_INVALID_ARG;
}
__attribute__((weak)) int32_t bm_cabi_blood_driver_exec_json(
    uint64_t slot,
    uint64_t cmd_ptr,
    uint32_t cmd_len,
    uint64_t out_buf,
    uint32_t out_cap,
    uint64_t out_len) {
    (void)slot; (void)cmd_ptr; (void)cmd_len; (void)out_buf; (void)out_cap; (void)out_len;
    return BM_ERR_INVALID_ARG;
}
__attribute__((weak)) int32_t bm_cabi_blood_driver_mcp_schema_json(
    uint64_t out_buf,
    uint32_t out_cap,
    uint64_t out_len) {
    (void)out_buf; (void)out_cap; (void)out_len;
    return BM_ERR_INVALID_ARG;
}

static const char *bmc_default_widget_route(uint32_t kind) {
    switch (kind) {
    case BM_WIDGET_CHARTS: return "/charts";
    case BM_WIDGET_NODEGRAPH: return "/nodegraph";
    case BM_WIDGET_OPTICS: return "/optics";
    case BM_WIDGET_DOCK: return "/dock";
    case BM_WIDGET_TIMELINE: return "/timeline";
    case BM_WIDGET_DEVTOOLS: return "/devtools";
    case BM_WIDGET_CANVAS_PRO: return "/canvas_pro";
    case BM_WIDGET_MARKDOWN: return "/markdown";
    case BM_WIDGET_TREE: return "/tree";
    case BM_WIDGET_EFFECTS_SUMMARY: return "/effects_summary";
    default: return "/";
    }
}

static void bmc_push_signal_event(
    BmcSurface *s,
    uint32_t signal_id,
    uint32_t source,
    int64_t value,
    uint64_t epoch) {
    uint32_t idx = (s->event_head + s->event_count) % BMC_SIGNAL_EVENT_CAP;
    if (s->event_count == BMC_SIGNAL_EVENT_CAP) {
        idx = s->event_head;
        s->event_head = (s->event_head + 1u) % BMC_SIGNAL_EVENT_CAP;
    } else {
        s->event_count += 1u;
    }
    s->event_ring[idx].signal_id = signal_id;
    s->event_ring[idx].source = source;
    s->event_ring[idx].value = value;
    s->event_ring[idx].epoch = epoch;
}

static int32_t bmc_set_signal_internal(
    BmcSurface *s,
    uint32_t signal_id,
    int64_t raw_value,
    uint32_t source,
    uint8_t mark_dirty) {
    int64_t val = raw_value;
    switch (signal_id) {
    case BM_SIGNAL_THEME_ID:
        if (val < 0) val = 0;
        else if (val > BM_THEME_INDUSTRIAL) val = BM_THEME_INDUSTRIAL;
        break;
    case BM_SIGNAL_PARAM_SCALAR:
        if (val < 25) val = 25;
        else if (val > 400) val = 400;
        break;
    case BM_SIGNAL_DIRTY_EPOCH:
        if (val < 0) val = 0;
        break;
    case BM_SIGNAL_SELECTED_INDEX:
        break;
    default:
        return BM_ERR_INVALID_ARG;
    }
    if (s->signal_vals[signal_id] == val) {
        return BM_OK;
    }
    s->signal_vals[signal_id] = val;
    s->signal_epoch += 1u;
    bmc_push_signal_event(s, signal_id, source, val, s->signal_epoch);
    if (mark_dirty) {
        s->dirty = 1u;
    }
    int64_t derived = bm_cabi_blood_eval_signals(
        s->signal_vals[BM_SIGNAL_THEME_ID],
        s->signal_vals[BM_SIGNAL_PARAM_SCALAR],
        s->signal_vals[BM_SIGNAL_DIRTY_EPOCH],
        s->signal_vals[BM_SIGNAL_SELECTED_INDEX]);
    if (derived != s->signal_vals[BM_SIGNAL_DERIVED_SUMMARY]) {
        s->signal_vals[BM_SIGNAL_DERIVED_SUMMARY] = derived;
        bmc_push_signal_event(s, BM_SIGNAL_DERIVED_SUMMARY, BM_SIGNAL_SRC_DERIVED, derived, s->signal_epoch);
    }
    return BM_OK;
}

static uint64_t bmc_now_ns(void) {
    return clock_gettime_nsec_np(CLOCK_UPTIME_RAW);
}

static size_t bmc_align_up(size_t v, size_t a) {
    return (v + (a - 1u)) & ~(a - 1u);
}

static BmcSurface *bmc_resolve(uint64_t handle, uint32_t *out_idx) {
    if (handle == 0u) return NULL;
    uint32_t low = (uint32_t)(handle & 0xFFFFFFFFu);
    uint32_t gen = (uint32_t)(handle >> 32u);
    if (low == 0u || low > BMC_MAX_SURFACES) return NULL;
    uint32_t idx = low - 1u;
    BmcSurface *s = &g_slots[idx];
    if (!s->active || s->generation != gen) return NULL;
    if (out_idx) *out_idx = idx;
    return s;
}

static void bmc_release_surface_targets(BmcSurface *s) {
    s->output_buf = nil;
    s->mtl_texture = nil;
    if (s->iosurface != NULL) {
        CFRelease(s->iosurface);
        s->iosurface = NULL;
    }
    s->iosurface_id = 0u;
    s->stride_bytes = 0u;
    s->iosurface_bytes_per_row = 0u;
}

static int32_t bmc_alloc_surface_targets(BmcSurface *s, uint32_t width, uint32_t height) {
    if (width == 0u || height == 0u || width > BMC_MAX_DIM || height > BMC_MAX_DIM) {
        return BM_ERR_INVALID_ARG;
    }
    uint64_t stride64 = (uint64_t)width * 4u;
    uint64_t total64 = stride64 * (uint64_t)height;
    if (stride64 > UINT32_MAX || total64 == 0u || total64 > (256u * 1024u * 1024u)) {
        return BM_ERR_INVALID_ARG;
    }
    uint32_t stride = (uint32_t)stride64;
    id<MTLBuffer> out_buf = [s->dev newBufferWithLength:(NSUInteger)total64
                                                options:MTLResourceStorageModeShared];
    if (!out_buf) return BM_ERR_GPU;
    memset([out_buf contents], 0, (size_t)total64);

    size_t io_bpr = bmc_align_up((size_t)stride, 64u);
    size_t io_size = io_bpr * (size_t)height;
    NSDictionary *io_props = @{
        (__bridge NSString *)kIOSurfaceWidth: @(width),
        (__bridge NSString *)kIOSurfaceHeight: @(height),
        (__bridge NSString *)kIOSurfaceBytesPerElement: @(4),
        (__bridge NSString *)kIOSurfaceBytesPerRow: @(io_bpr),
        (__bridge NSString *)kIOSurfaceAllocSize: @(io_size),
        (__bridge NSString *)kIOSurfacePixelFormat: @((uint32_t)0x42475241u), /* BGRA */
    };
    IOSurfaceRef surf = IOSurfaceCreate((__bridge CFDictionaryRef)io_props);
    id<MTLTexture> tex = nil;
    uint32_t surf_id = 0u;
    if (surf != NULL) {
        MTLTextureDescriptor *desc =
            [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatBGRA8Unorm
                                                               width:width
                                                              height:height
                                                           mipmapped:NO];
        desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
        desc.storageMode = MTLStorageModeShared;
        tex = [s->dev newTextureWithDescriptor:desc iosurface:surf plane:0];
        if (tex != nil) {
            surf_id = IOSurfaceGetID(surf);
        } else {
            CFRelease(surf);
            surf = NULL;
        }
    }
    if (tex == nil) {
        MTLTextureDescriptor *desc =
            [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatBGRA8Unorm
                                                               width:width
                                                              height:height
                                                           mipmapped:NO];
        desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
        desc.storageMode = MTLStorageModeShared;
        tex = [s->dev newTextureWithDescriptor:desc];
    }

    bmc_release_surface_targets(s);
    s->output_buf = out_buf;
    s->mtl_texture = tex;
    s->iosurface = surf;
    s->iosurface_id = surf_id;
    s->width = width;
    s->height = height;
    s->stride_bytes = stride;
    s->iosurface_bytes_per_row = (surf != NULL) ? (uint32_t)io_bpr : stride;
    return BM_OK;
}

static uint64_t bmc_fnv_u64(uint64_t h, uint64_t v) {
    return (h ^ v) * 1099511628211ULL;
}

static int32_t bmc_alloc_bmtg_tiles(BmcSurface *s, uint32_t width, uint32_t height) {
    uint32_t tc = (width + 15u) / 16u;
    uint32_t tr = (height + 15u) / 16u;
    uint64_t total = (uint64_t)tc * (uint64_t)tr;
    if (total == 0u) return BM_ERR_INVALID_ARG;
    if (tc * tr <= s->bmtg_tile_cols * s->bmtg_tile_rows && s->bmtg_tile_counts_buf && s->bmtg_tile_indices_buf) {
        s->bmtg_tile_cols = tc;
        s->bmtg_tile_rows = tr;
        return BM_OK;
    }
    id<MTLBuffer> counts = [s->dev newBufferWithLength:(NSUInteger)(total * 4u)
                                               options:MTLResourceStorageModeShared];
    id<MTLBuffer> indices = [s->dev newBufferWithLength:(NSUInteger)(total * (uint64_t)s->bmtg_max_per_tile * 4u)
                                                options:MTLResourceStorageModeShared];
    if (!counts || !indices) return BM_ERR_GPU;
    memset([counts contents], 0, (size_t)(total * 4u));
    s->bmtg_tile_counts_buf = counts;
    s->bmtg_tile_indices_buf = indices;
    s->bmtg_tile_cols = tc;
    s->bmtg_tile_rows = tr;
    return BM_OK;
}

static int32_t bmc_alloc_bmtg_bufs(BmcSurface *s, uint32_t width, uint32_t height) {
    s->bmtg_atlas_w = 1024u;
    s->bmtg_atlas_h = 512u;
    s->bmtg_max_quads = 4096u;
    s->bmtg_max_per_tile = 128u;
    s->bmtg_quad_count = 0u;
    s->bmtg_text_ready = 0u;
    s->bmtg_text_key = 0u;
    s->bmtg_params_buf = [s->dev newBufferWithLength:64u options:MTLResourceStorageModeShared];
    s->bmtg_atlas_buf = [s->dev newBufferWithLength:(NSUInteger)(s->bmtg_atlas_w * s->bmtg_atlas_h)
                                             options:MTLResourceStorageModeShared];
    s->bmtg_quad_buf = [s->dev newBufferWithLength:(NSUInteger)(s->bmtg_max_quads * 32u)
                                            options:MTLResourceStorageModeShared];
    if (!s->bmtg_params_buf || !s->bmtg_atlas_buf || !s->bmtg_quad_buf) return BM_ERR_GPU;
    memset([s->bmtg_params_buf contents], 0, 64u);
    memset([s->bmtg_atlas_buf contents], 0, (size_t)(s->bmtg_atlas_w * s->bmtg_atlas_h));
    memset([s->bmtg_quad_buf contents], 0, (size_t)(s->bmtg_max_quads * 32u));
    return bmc_alloc_bmtg_tiles(s, width, height);
}

static void bmc_free_slot(BmcSurface *s) {
    bmc_release_surface_targets(s);
    for (uint32_t i = 0u; i < BMC_MAX_BUFS; ++i) {
        s->bufs[i] = nil;
        s->buf_ptrs[i] = NULL;
        s->buf_sizes[i] = 0u;
    }
    s->pipe = nil;
    s->classic_pipe = nil;
    s->bmtg_lib = nil;
    s->pipe_bmtg_clear = nil;
    s->pipe_bmtg_bin = nil;
    s->pipe_bmtg_comp = nil;
    s->bmtg_params_buf = nil;
    s->bmtg_atlas_buf = nil;
    s->bmtg_quad_buf = nil;
    s->bmtg_origins = nil;
    s->bmtg_tile_counts_buf = nil;
    s->bmtg_tile_indices_buf = nil;
    s->bmtg_atlas_w = 0u;
    s->bmtg_atlas_h = 0u;
    s->bmtg_tile_cols = 0u;
    s->bmtg_tile_rows = 0u;
    s->bmtg_quad_count = 0u;
    s->bmtg_max_quads = 0u;
    s->bmtg_max_per_tile = 0u;
    s->bmtg_text_key = 0u;
    s->bmtg_text_ready = 0u;
    s->lib = nil;
    s->queue = nil;
    s->dev = nil;
    memset(&s->active, 0, sizeof(s->active));
    s->generation = 0u;
    s->num_bufs = 0u;
    memset(s->signal_vals, 0, sizeof(s->signal_vals));
    s->signal_epoch = 0u;
    s->event_head = 0u;
    s->event_count = 0u;
    memset(s->event_ring, 0, sizeof(s->event_ring));
    memset(s->driver_route, 0, sizeof(s->driver_route));
    memset(s->driver_filter, 0, sizeof(s->driver_filter));
    s->driver_focused_idx = 0u;
    free(s->driver_pending_out);
    free(s->driver_pending_cmd);
    s->driver_pending_out = NULL;
    s->driver_pending_out_len = 0u;
    s->driver_pending_cmd = NULL;
    s->driver_pending_cmd_len = 0u;
}

static int32_t bmc_alloc_buf(BmcSurface *s, uint32_t idx, uint32_t bytes) {
    if (idx >= BMC_MAX_BUFS || bytes == 0u) return BM_ERR_INVALID_ARG;
    id<MTLBuffer> b = [s->dev newBufferWithLength:bytes options:MTLResourceStorageModeShared];
    if (!b) return BM_ERR_GPU;
    memset([b contents], 0, bytes);
    s->bufs[idx] = b;
    s->buf_ptrs[idx] = [b contents];
    s->buf_sizes[idx] = bytes;
    if (idx + 1u > s->num_bufs) s->num_bufs = idx + 1u;
    return BM_OK;
}

static int32_t bmc_alloc_widget_bufs(BmcSurface *s, uint32_t kind) {
    switch (kind) {
    case BM_WIDGET_CHARTS:
        if (bmc_alloc_buf(s, 0, 640u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 1, 20480u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 2, 245760u) != BM_OK) return BM_ERR_GPU;
        return BM_OK;
    case BM_WIDGET_NODEGRAPH:
        if (bmc_alloc_buf(s, 0, 144u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 1, 3072u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 2, 8192u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 3, 6144u) != BM_OK) return BM_ERR_GPU;
        return BM_OK;
    case BM_WIDGET_OPTICS:
        if (bmc_alloc_buf(s, 0, 256u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 1, 16u) != BM_OK) return BM_ERR_GPU;
        return BM_OK;
    case BM_WIDGET_DOCK:
        if (bmc_alloc_buf(s, 0, 128u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 1, 768u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 2, 1024u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 3, 512u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 4, 1024u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 5, 64u) != BM_OK) return BM_ERR_GPU;
        return BM_OK;
    case BM_WIDGET_TIMELINE:
        if (bmc_alloc_buf(s, 0, 512u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 1, 512u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 2, 2048u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 3, 4096u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 4, 5120u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 5, 4096u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 6, 64u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 8, 4096u) != BM_OK) return BM_ERR_GPU;
        return BM_OK;
    case BM_WIDGET_DEVTOOLS:
        if (bmc_alloc_buf(s, 0, 384u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 1, 1024u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 2, 768u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 3, 1920u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 4, 7168u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 5, 8192u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 6, 64u) != BM_OK) return BM_ERR_GPU;
        return BM_OK;
    case BM_WIDGET_CANVAS_PRO:
    case BM_WIDGET_MARKDOWN:
        if (bmc_alloc_buf(s, 0, 256u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 1, 3072u) != BM_OK) return BM_ERR_GPU;
        return BM_OK;
    case BM_WIDGET_TREE:
        if (bmc_alloc_buf(s, 0, 256u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 1, 2048u) != BM_OK) return BM_ERR_GPU;
        return BM_OK;
    case BM_WIDGET_EFFECTS_SUMMARY:
        if (bmc_alloc_buf(s, 0, 256u) != BM_OK) return BM_ERR_GPU;
        if (bmc_alloc_buf(s, 1, 512u) != BM_OK) return BM_ERR_GPU;
        return BM_OK;
    default:
        return BM_ERR_INVALID_ARG;
    }
}

/* ---- FFI helpers called by Blood `extern service CabiSys` ---- */

int32_t bmc_compile_widget_pipeline(
    uint64_t slot,
    const uint8_t *msl_ptr,
    size_t msl_len,
    const uint8_t *entry_ptr,
    size_t entry_len) {
    if (slot >= BMC_MAX_SURFACES || !msl_ptr || msl_len == 0u || !entry_ptr || entry_len == 0u) {
        return BM_ERR_INVALID_ARG;
    }
    BmcSurface *s = &g_slots[slot];
    if (!s->active || !s->dev) return BM_ERR_INVALID_HANDLE;
    @autoreleasepool {
        NSString *src = [[NSString alloc] initWithBytes:msl_ptr
                                                 length:msl_len
                                               encoding:NSUTF8StringEncoding];
        NSString *ep = [[NSString alloc] initWithBytes:entry_ptr
                                                length:entry_len
                                              encoding:NSUTF8StringEncoding];
        if (!src || !ep) return BM_ERR_INVALID_ARG;
        NSError *err = nil;
        MTLCompileOptions *opts = [[MTLCompileOptions alloc] init];
        opts.fastMathEnabled = YES;
        id<MTLLibrary> lib = [s->dev newLibraryWithSource:src options:opts error:&err];
        if (!lib) return BM_ERR_GPU;
        id<MTLFunction> fn = [lib newFunctionWithName:ep];
        if (!fn) return BM_ERR_GPU;
        id<MTLComputePipelineState> pso = [s->dev newComputePipelineStateWithFunction:fn error:&err];
        if (!pso) return BM_ERR_GPU;
        s->lib = lib;
        if (s->theme_id == BM_THEME_INDUSTRIAL || s->widget_kind == BM_WIDGET_OPTICS) {
            s->pipe = pso;
        } else {
            s->classic_pipe = pso;
        }
        return BM_OK;
    }
}

int32_t bmc_compile_text_pipeline(uint64_t slot, const uint8_t *msl_ptr, size_t msl_len) {
    if (slot >= BMC_MAX_SURFACES || !msl_ptr || msl_len == 0u) {
        return BM_ERR_INVALID_ARG;
    }
    BmcSurface *s = &g_slots[slot];
    if (!s->active || !s->dev) return BM_ERR_INVALID_HANDLE;
    @autoreleasepool {
        NSString *src = [[NSString alloc] initWithBytes:msl_ptr
                                                 length:msl_len
                                               encoding:NSUTF8StringEncoding];
        if (!src) return BM_ERR_INVALID_ARG;
        NSError *err = nil;
        MTLCompileOptions *opts = [[MTLCompileOptions alloc] init];
        opts.fastMathEnabled = YES;
        id<MTLLibrary> lib = [s->dev newLibraryWithSource:src options:opts error:&err];
        if (!lib) return BM_ERR_GPU;
        id<MTLFunction> f0 = [lib newFunctionWithName:@"bmtg_clear_tiles"];
        id<MTLFunction> f1 = [lib newFunctionWithName:@"bmtg_bin_glyphs"];
        id<MTLFunction> f2 = [lib newFunctionWithName:@"bmtg_composite_layer"];
        if (!f0 || !f1 || !f2) return BM_ERR_GPU;
        id<MTLComputePipelineState> p0 = [s->dev newComputePipelineStateWithFunction:f0 error:&err];
        id<MTLComputePipelineState> p1 = [s->dev newComputePipelineStateWithFunction:f1 error:&err];
        id<MTLComputePipelineState> p2 = [s->dev newComputePipelineStateWithFunction:f2 error:&err];
        if (!p0 || !p1 || !p2) return BM_ERR_GPU;
        s->bmtg_lib = lib;
        s->pipe_bmtg_clear = p0;
        s->pipe_bmtg_bin = p1;
        s->pipe_bmtg_comp = p2;
        return BM_OK;
    }
}

void bmc_bmtg_upload_atlas(uint64_t slot, uint32_t byte_off, const uint8_t *data, size_t len) {
    if (slot >= BMC_MAX_SURFACES || !data || len == 0u) return;
    BmcSurface *s = &g_slots[slot];
    if (!s->bmtg_atlas_buf) return;
    uint64_t cap = (uint64_t)s->bmtg_atlas_w * (uint64_t)s->bmtg_atlas_h;
    if ((uint64_t)byte_off + (uint64_t)len > cap) return;
    memcpy((uint8_t *)[s->bmtg_atlas_buf contents] + byte_off, data, len);
}

void bmc_bmtg_track_run(uint64_t slot, uint32_t group, uint32_t first, uint32_t end) {
    if (slot >= BMC_MAX_SURFACES || group >= BMC_TEXT_RUNS) return;
    g_slots[slot].bmtg_runs[group] = (BmcTextRun){first, end};
}

void bmc_bmtg_position_run(uint64_t slot, uint32_t group, float dx, float dy, float top, float bottom) {
    if (slot >= BMC_MAX_SURFACES || group >= BMC_TEXT_RUNS) return;
    BmcSurface *s = &g_slots[slot];
    BmcTextRun run = s->bmtg_runs[group];
    if (!s->bmtg_origins || run.first >= run.end || run.end > s->bmtg_quad_count) return;
    const BmcGlyph *src = s->bmtg_origins.bytes;
    BmcGlyph *dst = [s->bmtg_quad_buf contents];
    dx = roundf(dx);
    dy = roundf(dy);
    for (uint32_t i = run.first; i < run.end; ++i) {
        BmcGlyph q = src[i];
        q.x += dx;
        q.y += dy;
        // Clip the glyph and its R8 atlas coordinates together.
        float skip = fminf(q.h, fmaxf(ceilf(top - q.y), 0.0f));
        q.y += skip;
        q.uv += (uint32_t)skip << 16;
        q.h = fmaxf(0.0f, fminf(q.h - skip, floorf(bottom - q.y)));
        dst[i] = q;
    }
}

void bmc_bmtg_upload_quads(uint64_t slot, const uint8_t *data, size_t len, uint32_t quad_count) {
    if (slot >= BMC_MAX_SURFACES) return;
    BmcSurface *s = &g_slots[slot];
    if (!s->bmtg_quad_buf) return;
    if (!data || len == 0u || quad_count == 0u) {
        s->bmtg_quad_count = 0u;
        return;
    }
    uint32_t capped = quad_count > s->bmtg_max_quads ? s->bmtg_max_quads : quad_count;
    if (capped > len / sizeof(BmcGlyph)) capped = (uint32_t)(len / sizeof(BmcGlyph));
    size_t copy_len = (size_t)capped * sizeof(BmcGlyph);
    if (s->bmtg_runs[0].end > 0) {
        s->bmtg_origins = [[NSData alloc] initWithBytes:data length:copy_len];
    }
    memcpy([s->bmtg_quad_buf contents], data, copy_len);
    s->bmtg_quad_count = capped;
}

void bmc_bmtg_set_params(
    uint64_t slot,
    uint32_t width,
    uint32_t height,
    uint32_t atlas_w,
    uint32_t atlas_h,
    uint32_t quad_count,
    uint32_t tile_cols,
    uint32_t tile_rows,
    uint32_t max_per_tile) {
    if (slot >= BMC_MAX_SURFACES) return;
    BmcSurface *s = &g_slots[slot];
    if (!s->bmtg_params_buf) return;
    uint32_t p[8] = {
        width, height, atlas_w, atlas_h,
        quad_count, tile_cols, tile_rows, max_per_tile
    };
    memcpy([s->bmtg_params_buf contents], p, sizeof(p));
}

float bmc_read_f32(uint64_t slot, uint32_t buf_idx, uint32_t byte_off) {
    if (slot >= BMC_MAX_SURFACES || buf_idx >= BMC_MAX_BUFS) return 0.0f;
    BmcSurface *s = &g_slots[slot];
    const uint8_t *base = s->buf_ptrs[buf_idx];
    if (!base || (uint64_t)byte_off + 4u > s->buf_sizes[buf_idx]) return 0.0f;
    float value;
    memcpy(&value, base + byte_off, sizeof(value));
    return value;
}

void bmc_write_f32(uint64_t slot, uint32_t buf_idx, uint32_t byte_off, float val) {
    if (slot >= BMC_MAX_SURFACES || buf_idx >= BMC_MAX_BUFS) return;
    BmcSurface *s = &g_slots[slot];
    uint8_t *base = (uint8_t *)s->buf_ptrs[buf_idx];
    if (!base || (uint64_t)byte_off + 4u > s->buf_sizes[buf_idx]) return;
    memcpy(base + byte_off, &val, 4u);
}

void bmc_write_u32(uint64_t slot, uint32_t buf_idx, uint32_t byte_off, uint32_t val) {
    if (slot >= BMC_MAX_SURFACES || buf_idx >= BMC_MAX_BUFS) return;
    BmcSurface *s = &g_slots[slot];
    uint8_t *base = (uint8_t *)s->buf_ptrs[buf_idx];
    if (!base || (uint64_t)byte_off + 4u > s->buf_sizes[buf_idx]) return;
    memcpy(base + byte_off, &val, 4u);
}

void bmc_write_i32(uint64_t slot, uint32_t buf_idx, uint32_t byte_off, int32_t val) {
    if (slot >= BMC_MAX_SURFACES || buf_idx >= BMC_MAX_BUFS) return;
    BmcSurface *s = &g_slots[slot];
    uint8_t *base = (uint8_t *)s->buf_ptrs[buf_idx];
    if (!base || (uint64_t)byte_off + 4u > s->buf_sizes[buf_idx]) return;
    memcpy(base + byte_off, &val, 4u);
}

void bmc_write_bytes(uint64_t slot, uint32_t buf_idx, uint32_t byte_off, const uint8_t *src, size_t len) {
    if (slot >= BMC_MAX_SURFACES || buf_idx >= BMC_MAX_BUFS || !src || len == 0u) return;
    BmcSurface *s = &g_slots[slot];
    uint8_t *base = (uint8_t *)s->buf_ptrs[buf_idx];
    if (!base || (uint64_t)byte_off + (uint64_t)len > s->buf_sizes[buf_idx]) return;
    memcpy(base + byte_off, src, len);
}

void bmc_zero_buf(uint64_t slot, uint32_t buf_idx) {
    if (slot >= BMC_MAX_SURFACES || buf_idx >= BMC_MAX_BUFS) return;
    BmcSurface *s = &g_slots[slot];
    if (s->buf_ptrs[buf_idx] && s->buf_sizes[buf_idx] > 0u) {
        memset(s->buf_ptrs[buf_idx], 0, s->buf_sizes[buf_idx]);
    }
}

int32_t bmc_bake_jfa_atlas(uint64_t slot, const uint8_t *alpha_ptr, size_t alpha_len) {
    (void)slot; (void)alpha_ptr; (void)alpha_len;
    return BM_OK;
}

/* ---- Public C ABI (declared in include/bm_gpui.h) ---- */

uint64_t bmc_surface_create(uint32_t widget_kind, uint32_t width, uint32_t height, float scale) {
    if (widget_kind >= BM_WIDGET_COUNT) return 0u;
    if (width == 0u || height == 0u || width > BMC_MAX_DIM || height > BMC_MAX_DIM) return 0u;
    if (!isfinite(scale) || scale <= 0.0f || scale > 8.0f) return 0u;

    uint32_t slot_idx = BMC_MAX_SURFACES;
    for (uint32_t i = 0u; i < BMC_MAX_SURFACES; ++i) {
        if (!g_slots[i].active) {
            slot_idx = i;
            break;
        }
    }
    if (slot_idx == BMC_MAX_SURFACES) return 0u;

    BmcSurface *s = &g_slots[slot_idx];
    @autoreleasepool {
        id<MTLDevice> dev = MTLCreateSystemDefaultDevice();
        if (!dev) return 0u;
        id<MTLCommandQueue> queue = [dev newCommandQueue];
        if (!queue) return 0u;

        s->active = 1u;
        s->generation = g_next_gen++;
        if (g_next_gen == 0u) g_next_gen = 1u;
        s->widget_kind = widget_kind;
        s->scale = scale;
        s->theme_id = BM_THEME_INDUSTRIAL;
        s->time_s = 0.0f;
        s->ptr_x = (float)width * 0.5f;
        s->ptr_y = (float)height * 0.5f;
        s->ptr_down = 0u;
        s->ptr_mods = 0u;
        s->scroll_x = 0.0f;
        s->scroll_y = 0.0f;
        s->last_key = 0u;
        s->key_mods = 0u;
        s->key_seq = 0u;
        s->paused = 0u;
        memset(s->graph_axes, 0, sizeof(s->graph_axes));
        s->graph_scale = 0.0f;
        s->graph_drag = -1;
        s->dirty = 1u;
        s->last_gpu_us = 0u;
        s->skip_readback = 0u;
        s->signal_vals[BM_SIGNAL_THEME_ID] = s->theme_id;
        s->signal_vals[BM_SIGNAL_PARAM_SCALAR] = 100;
        s->signal_vals[BM_SIGNAL_DIRTY_EPOCH] = 0;
        s->signal_vals[BM_SIGNAL_SELECTED_INDEX] = 0;
        s->signal_vals[BM_SIGNAL_DERIVED_SUMMARY] = bm_cabi_blood_eval_signals(s->theme_id, 100, 0, 0);
        s->signal_epoch = 0u;
        s->event_head = 0u;
        s->event_count = 0u;
        memset(s->event_ring, 0, sizeof(s->event_ring));
        memset(s->driver_route, 0, sizeof(s->driver_route));
        strncpy(s->driver_route, bmc_default_widget_route(widget_kind), sizeof(s->driver_route) - 1u);
        memset(s->driver_filter, 0, sizeof(s->driver_filter));
        s->driver_focused_idx = 1u;
        s->driver_pending_out = NULL;
        s->driver_pending_out_len = 0u;
        s->driver_pending_cmd = NULL;
        s->driver_pending_cmd_len = 0u;
        s->dev = dev;
        s->queue = queue;

        if (bmc_alloc_widget_bufs(s, widget_kind) != BM_OK) {
            bmc_free_slot(s);
            return 0u;
        }
        if (bmc_alloc_surface_targets(s, width, height) != BM_OK) {
            bmc_free_slot(s);
            return 0u;
        }
        if (bmc_alloc_bmtg_bufs(s, width, height) != BM_OK) {
            bmc_free_slot(s);
            return 0u;
        }
        if (bm_cabi_blood_compile((uint64_t)slot_idx, widget_kind) != BM_OK) {
            bmc_free_slot(s);
            return 0u;
        }
        (void)bm_cabi_blood_compile_text((uint64_t)slot_idx);
        (void)bm_cabi_blood_bake_atlas((uint64_t)slot_idx, widget_kind);
    }
    return ((uint64_t)s->generation << 32u) | (uint64_t)(slot_idx + 1u);
}

int32_t bmc_surface_resize(uint64_t handle, uint32_t width, uint32_t height, float scale) {
    BmcSurface *s = bmc_resolve(handle, NULL);
    if (!s) return BM_ERR_INVALID_HANDLE;
    if (width == 0u || height == 0u || width > BMC_MAX_DIM || height > BMC_MAX_DIM) {
        return BM_ERR_INVALID_ARG;
    }
    if (!isfinite(scale) || scale <= 0.0f || scale > 8.0f) return BM_ERR_INVALID_ARG;
    @autoreleasepool {
        int32_t rc = bmc_alloc_surface_targets(s, width, height);
        if (rc != BM_OK) return rc;
        rc = bmc_alloc_bmtg_tiles(s, width, height);
        if (rc != BM_OK) return rc;
    }
    s->scale = scale;
    s->bmtg_text_ready = 0u;
    s->dirty = 1u;
    return BM_OK;
}
float bmc_graph_axis(uint64_t slot, uint32_t axis, float start, float span, float scale) {
    if (slot >= BMC_MAX_SURFACES || axis >= 8u) return 0.0f;
    BmcSurface *s = &g_slots[slot];
    BmcGraphAxis *a = &s->graph_axes[axis];
    s->graph_scale = scale;
    a->start = start + a->delta * scale;
    a->span = span;
    return a->delta;
}

static void bmc_graph_pointer(BmcSurface *s, uint32_t kind, float x, float y) {
    if (kind == BM_POINTER_DOWN) {
        s->graph_drag = -1;
        // Last painted node is on top.
        for (int i = 3; i >= 0; --i) {
            BmcGraphAxis *a = &s->graph_axes[2 * i];
            if (x >= a[0].start && x < a[0].start + a[0].span &&
                y >= a[1].start && y < a[1].start + a[1].span) {
                s->graph_drag = i;
                break;
            }
        }
        (void)bmc_set_signal_internal(s, BM_SIGNAL_SELECTED_INDEX, s->graph_drag, BM_SIGNAL_SRC_BLOOD, 0u);
    } else if (s->graph_drag >= 0 && s->graph_scale > 0.0f) {
        BmcGraphAxis *a = &s->graph_axes[s->graph_drag * 2];
        a[0].delta += (x - s->ptr_x) / s->graph_scale;
        a[1].delta += (y - s->ptr_y) / s->graph_scale;
        // Input can arrive more than once between draws.
        a[0].start += x - s->ptr_x;
        a[1].start += y - s->ptr_y;
        if (kind == BM_POINTER_UP) s->graph_drag = -1;
    }
}

int32_t bmc_surface_pointer(uint64_t handle, uint32_t kind, float x, float y, uint32_t mods) {
    BmcSurface *s = bmc_resolve(handle, NULL);
    if (!s) return BM_ERR_INVALID_HANDLE;
    if (kind > BM_POINTER_UP || !isfinite(x) || !isfinite(y)) return BM_ERR_INVALID_ARG;
    if (s->widget_kind == BM_WIDGET_NODEGRAPH) bmc_graph_pointer(s, kind, x, y);
    s->ptr_x = x;
    s->ptr_y = y;
    s->ptr_mods = mods;
    if (kind == BM_POINTER_DOWN) {
        s->ptr_down = 1u;
        if (s->widget_kind != BM_WIDGET_NODEGRAPH) {
            (void)bmc_set_signal_internal(s, BM_SIGNAL_SELECTED_INDEX, (int64_t)(x / 64.0f), BM_SIGNAL_SRC_BLOOD, 0u);
        }
    } else if (kind == BM_POINTER_UP) s->ptr_down = 0u;
    s->dirty = 1u;
    return BM_OK;
}

int32_t bmc_surface_scroll(uint64_t handle, float dx, float dy) {
    BmcSurface *s = bmc_resolve(handle, NULL);
    if (!s) return BM_ERR_INVALID_HANDLE;
    if (!isfinite(dx) || !isfinite(dy)) return BM_ERR_INVALID_ARG;
    s->scroll_x += dx;
    s->scroll_y += dy;
    s->dirty = 1u;
    return BM_OK;
}

int32_t bmc_surface_key(uint64_t handle, uint32_t keycode, uint32_t mods) {
    BmcSurface *s = bmc_resolve(handle, NULL);
    if (!s) return BM_ERR_INVALID_HANDLE;
    s->last_key = keycode;
    s->key_mods = mods;
    s->key_seq += 1u;
    /* Space toggles pause/play; t (116) cycles theme; r (114) resets scroll/time. */
    if (keycode == 32u) {
        s->paused = s->paused ? 0u : 1u;
    } else if (keycode == 116u || keycode == 84u) {
        uint32_t next_theme = (s->theme_id + 1u) % BM_THEME_COUNT;
        s->theme_id = next_theme;
        (void)bmc_set_signal_internal(s, BM_SIGNAL_THEME_ID, (int64_t)next_theme, BM_SIGNAL_SRC_BLOOD, 0u);
    } else if (keycode == 114u || keycode == 82u) {
        s->scroll_x = 0.0f;
        s->scroll_y = 0.0f;
        s->time_s = 0.0f;
        if (s->widget_kind == BM_WIDGET_NODEGRAPH) {
            for (int i = 0; i < 8; ++i) s->graph_axes[i].delta = 0.0f;
            s->graph_drag = -1;
            (void)bmc_set_signal_internal(s, BM_SIGNAL_SELECTED_INDEX, 0, BM_SIGNAL_SRC_BLOOD, 0u);
        }
    }
    s->dirty = 1u;
    return BM_OK;
}

int32_t bmc_surface_set_theme(uint64_t handle, uint32_t theme_id) {
    BmcSurface *s = bmc_resolve(handle, NULL);
    if (!s) return BM_ERR_INVALID_HANDLE;
    s->theme_id = theme_id % BM_THEME_COUNT;
    return bmc_set_signal_internal(s, BM_SIGNAL_THEME_ID, (int64_t)s->theme_id, BM_SIGNAL_SRC_HOST, 1u);
}

int32_t bmc_surface_set_skip_readback(uint64_t handle, uint32_t skip) {
    BmcSurface *s = bmc_resolve(handle, NULL);
    if (!s) return BM_ERR_INVALID_HANDLE;
    s->skip_readback = skip ? 1u : 0u;
    return BM_OK;
}

int32_t bmc_surface_iosurface_info(uint64_t handle, BmIOSurfaceInfo *out_info) {
    if (!out_info) return BM_ERR_NULL_OUT;
    BmcSurface *s = bmc_resolve(handle, NULL);
    if (!s) return BM_ERR_INVALID_HANDLE;
    out_info->iosurface_id = s->iosurface_id;
    out_info->iosurface_bytes_per_row = s->iosurface_bytes_per_row;
    out_info->mtl_texture_ptr = (__bridge const void *)s->mtl_texture;
    out_info->width = s->width;
    out_info->height = s->height;
    out_info->skip_readback = s->skip_readback;
    memset(out_info->reserved, 0, sizeof(out_info->reserved));
    return BM_OK;
}

int32_t bmc_surface_get_mtl_texture(uint64_t handle, const void **out_ptr) {
    if (!out_ptr) return BM_ERR_NULL_OUT;
    *out_ptr = NULL;
    BmcSurface *s = bmc_resolve(handle, NULL);
    if (!s) return BM_ERR_INVALID_HANDLE;
    if (s->mtl_texture != nil) {
        *out_ptr = (__bridge const void *)s->mtl_texture;
    }
    return BM_OK;
}

int32_t bmc_surface_get_iosurface_ref(uint64_t handle, const void **out_ptr) {
    if (!out_ptr) return BM_ERR_NULL_OUT;
    *out_ptr = NULL;
    BmcSurface *s = bmc_resolve(handle, NULL);
    if (!s) return BM_ERR_INVALID_HANDLE;
    if (s->iosurface != NULL) {
        *out_ptr = (const void *)s->iosurface;
    }
    return BM_OK;
}

int32_t bmc_surface_sync_signal(uint64_t handle, uint32_t signal_id, int64_t value) {
    BmcSurface *s = bmc_resolve(handle, NULL);
    if (!s) return BM_ERR_INVALID_HANDLE;
    if (signal_id >= BM_SIGNAL_DERIVED_SUMMARY) return BM_ERR_INVALID_ARG;
    int32_t rc = bmc_set_signal_internal(s, signal_id, value, BM_SIGNAL_SRC_HOST, 1u);
    if (rc == BM_OK && signal_id == BM_SIGNAL_THEME_ID) {
        s->theme_id = (uint32_t)s->signal_vals[BM_SIGNAL_THEME_ID];
    }
    return rc;
}

int32_t bmc_surface_get_signal(uint64_t handle, uint32_t signal_id, int64_t *out_value) {
    if (!out_value) return BM_ERR_NULL_OUT;
    BmcSurface *s = bmc_resolve(handle, NULL);
    if (!s) return BM_ERR_INVALID_HANDLE;
    if (signal_id >= BM_SIGNAL_COUNT) return BM_ERR_INVALID_ARG;
    *out_value = s->signal_vals[signal_id];
    return BM_OK;
}

int32_t bmc_surface_poll_signal_events(
    uint64_t handle,
    BmSignalEvent *out_events,
    uint32_t max_events,
    uint32_t *out_count) {
    if (!out_count) return BM_ERR_NULL_OUT;
    if (max_events > 0u && !out_events) return BM_ERR_NULL_OUT;
    BmcSurface *s = bmc_resolve(handle, NULL);
    if (!s) return BM_ERR_INVALID_HANDLE;
    if (max_events == 0u) {
        *out_count = s->event_count;
        return BM_OK;
    }
    uint32_t n = s->event_count < max_events ? s->event_count : max_events;
    for (uint32_t i = 0u; i < n; ++i) {
        uint32_t idx = (s->event_head + i) % BMC_SIGNAL_EVENT_CAP;
        out_events[i] = s->event_ring[idx];
    }
    s->event_head = (s->event_head + n) % BMC_SIGNAL_EVENT_CAP;
    s->event_count -= n;
    *out_count = n;
    return BM_OK;
}

static int32_t bmc_dispatch_widget(BmcSurface *s, uint32_t *out_gpu_us) {
    @autoreleasepool {
        uint64_t t0 = bmc_now_ns();
        id<MTLCommandBuffer> cb = [s->queue commandBuffer];
        if (!cb) return BM_ERR_GPU;
        id<MTLComputeCommandEncoder> enc = [cb computeCommandEncoder];
        if (!enc) return BM_ERR_GPU;
        bool classic = s->theme_id != BM_THEME_INDUSTRIAL && s->widget_kind != BM_WIDGET_OPTICS;
        [enc setComputePipelineState:classic ? s->classic_pipe : s->pipe];

        switch (s->widget_kind) {
        case BM_WIDGET_CHARTS:
            [enc setBuffer:s->bufs[0] offset:0 atIndex:0];
            [enc setBuffer:s->bufs[1] offset:0 atIndex:1];
            [enc setBuffer:s->bufs[2] offset:0 atIndex:2];
            [enc setBuffer:s->output_buf offset:0 atIndex:3];
            break;
        case BM_WIDGET_NODEGRAPH:
            [enc setBuffer:s->bufs[0] offset:0 atIndex:0];
            [enc setBuffer:s->bufs[1] offset:0 atIndex:1];
            [enc setBuffer:s->bufs[2] offset:0 atIndex:2];
            [enc setBuffer:s->bufs[3] offset:0 atIndex:3];
            [enc setBuffer:s->output_buf offset:0 atIndex:4];
            break;
        case BM_WIDGET_OPTICS:
            [enc setBuffer:s->bufs[0] offset:0 atIndex:0];
            [enc setBuffer:s->output_buf offset:0 atIndex:1];
            [enc setBuffer:s->bufs[1] offset:0 atIndex:2];
            break;
        case BM_WIDGET_DOCK:
            [enc setBuffer:s->bufs[0] offset:0 atIndex:0];
            [enc setBuffer:s->bufs[1] offset:0 atIndex:1];
            [enc setBuffer:s->bufs[2] offset:0 atIndex:2];
            [enc setBuffer:s->bufs[3] offset:0 atIndex:3];
            [enc setBuffer:s->bufs[4] offset:0 atIndex:4];
            [enc setBuffer:s->bufs[5] offset:0 atIndex:5];
            [enc setBuffer:s->output_buf offset:0 atIndex:6];
            break;
        case BM_WIDGET_TIMELINE:
            [enc setBuffer:s->bufs[0] offset:0 atIndex:0];
            [enc setBuffer:s->bufs[1] offset:0 atIndex:1];
            [enc setBuffer:s->bufs[2] offset:0 atIndex:2];
            [enc setBuffer:s->bufs[3] offset:0 atIndex:3];
            [enc setBuffer:s->bufs[4] offset:0 atIndex:4];
            [enc setBuffer:s->bufs[5] offset:0 atIndex:5];
            [enc setBuffer:s->bufs[6] offset:0 atIndex:6];
            [enc setBuffer:s->output_buf offset:0 atIndex:7];
            [enc setBuffer:s->bufs[8] offset:0 atIndex:8];
            break;
        case BM_WIDGET_DEVTOOLS:
            [enc setBuffer:s->bufs[0] offset:0 atIndex:0];
            [enc setBuffer:s->bufs[1] offset:0 atIndex:1];
            [enc setBuffer:s->bufs[2] offset:0 atIndex:2];
            [enc setBuffer:s->bufs[3] offset:0 atIndex:3];
            [enc setBuffer:s->bufs[4] offset:0 atIndex:4];
            [enc setBuffer:s->bufs[5] offset:0 atIndex:5];
            [enc setBuffer:s->bufs[6] offset:0 atIndex:6];
            [enc setBuffer:s->output_buf offset:0 atIndex:7];
            break;
        case BM_WIDGET_CANVAS_PRO:
        case BM_WIDGET_MARKDOWN:
        case BM_WIDGET_TREE:
        case BM_WIDGET_EFFECTS_SUMMARY:
            [enc setBuffer:s->bufs[0] offset:0 atIndex:0];
            [enc setBuffer:s->bufs[1] offset:0 atIndex:1];
            [enc setBuffer:s->output_buf offset:0 atIndex:2];
            break;
        default:
            [enc endEncoding];
            return BM_ERR_INVALID_ARG;
        }

        NSUInteger tx = s->width < 16u ? s->width : 16u;
        NSUInteger ty = s->height < 16u ? s->height : 16u;
        [enc dispatchThreads:MTLSizeMake(s->width, s->height, 1)
       threadsPerThreadgroup:MTLSizeMake(tx, ty, 1)];

        if (s->bmtg_quad_count > 0u && s->pipe_bmtg_clear && s->pipe_bmtg_bin && s->pipe_bmtg_comp) {
            uint32_t tile_total = s->bmtg_tile_cols * s->bmtg_tile_rows;
            [enc memoryBarrierWithScope:MTLBarrierScopeBuffers];
            [enc setComputePipelineState:s->pipe_bmtg_clear];
            [enc setBuffer:s->bmtg_params_buf offset:0 atIndex:0];
            [enc setBuffer:s->bmtg_tile_counts_buf offset:0 atIndex:1];
            [enc dispatchThreads:MTLSizeMake(tile_total, 1, 1)
           threadsPerThreadgroup:MTLSizeMake(tile_total < 64u ? tile_total : 64u, 1, 1)];
            [enc memoryBarrierWithScope:MTLBarrierScopeBuffers];
            [enc setComputePipelineState:s->pipe_bmtg_bin];
            [enc setBuffer:s->bmtg_params_buf offset:0 atIndex:0];
            [enc setBuffer:s->bmtg_quad_buf offset:0 atIndex:1];
            [enc setBuffer:s->bmtg_tile_counts_buf offset:0 atIndex:2];
            [enc setBuffer:s->bmtg_tile_indices_buf offset:0 atIndex:3];
            [enc dispatchThreads:MTLSizeMake(s->bmtg_quad_count, 1, 1)
           threadsPerThreadgroup:MTLSizeMake(s->bmtg_quad_count < 64u ? s->bmtg_quad_count : 64u, 1, 1)];
            [enc memoryBarrierWithScope:MTLBarrierScopeBuffers];
            [enc setComputePipelineState:s->pipe_bmtg_comp];
            [enc setBuffer:s->bmtg_params_buf offset:0 atIndex:0];
            [enc setBuffer:s->bmtg_atlas_buf offset:0 atIndex:1];
            [enc setBuffer:s->bmtg_quad_buf offset:0 atIndex:2];
            [enc setBuffer:s->bmtg_tile_counts_buf offset:0 atIndex:3];
            [enc setBuffer:s->bmtg_tile_indices_buf offset:0 atIndex:4];
            [enc setBuffer:s->output_buf offset:0 atIndex:5];
            [enc dispatchThreads:MTLSizeMake(s->width, s->height, 1)
           threadsPerThreadgroup:MTLSizeMake(tx, ty, 1)];
        }
        [enc endEncoding];

        if (s->mtl_texture != nil) {
            id<MTLBlitCommandEncoder> blit = [cb blitCommandEncoder];
            if (blit) {
                NSUInteger bpr = (NSUInteger)s->stride_bytes;
                NSUInteger bpi = bpr * (NSUInteger)s->height;
                [blit copyFromBuffer:s->output_buf
                        sourceOffset:0
                   sourceBytesPerRow:bpr
                 sourceBytesPerImage:bpi
                          sourceSize:MTLSizeMake(s->width, s->height, 1)
                           toTexture:s->mtl_texture
                    destinationSlice:0
                    destinationLevel:0
                   destinationOrigin:MTLOriginMake(0, 0, 0)];
                [blit endEncoding];
            }
        }

        [cb commit];
        [cb waitUntilCompleted];
        uint64_t t1 = bmc_now_ns();
        if ([cb status] != MTLCommandBufferStatusCompleted) return BM_ERR_GPU;

        double gs = [cb GPUStartTime];
        double ge = [cb GPUEndTime];
        uint32_t gpu_us = 0u;
        if (ge > gs && gs > 0.0) {
            double us = (ge - gs) * 1e6;
            gpu_us = (us < 1.0) ? 1u : (uint32_t)us;
        } else {
            uint64_t wns = (t1 > t0) ? (t1 - t0) : 1000u;
            uint64_t wus = wns / 1000u;
            gpu_us = (wus == 0u) ? 1u : (uint32_t)wus;
        }
        *out_gpu_us = gpu_us;
        return BM_OK;
    }
}

int32_t bmc_surface_step_and_render(uint64_t handle, float dt_ms, BmFrameView *out_frame) {
    if (!out_frame) return BM_ERR_NULL_OUT;
    uint32_t slot_idx = 0u;
    BmcSurface *s = bmc_resolve(handle, &slot_idx);
    if (!s) return BM_ERR_INVALID_HANDLE;
    if (!isfinite(dt_ms) || dt_ms < 0.0f) return BM_ERR_INVALID_ARG;

    float clamped_ms = dt_ms > 250.0f ? 250.0f : dt_ms;
    if (!s->paused && clamped_ms > 0.0f) {
        s->time_s += clamped_ms * 0.001f;
        s->dirty = 1u;
    }

    uint64_t allocs_before = bm_cabi_blood_heap_allocs();
    uint8_t was_dirty = s->dirty;
    uint32_t gpu_us = s->last_gpu_us;

    if (was_dirty) {
        (void)bmc_set_signal_internal(
            s,
            BM_SIGNAL_DIRTY_EPOCH,
            s->signal_vals[BM_SIGNAL_DIRTY_EPOCH] + 1,
            BM_SIGNAL_SRC_BLOOD,
            0u);
        float param_scroll = (float)(s->signal_vals[BM_SIGNAL_PARAM_SCALAR] - 100) * 0.05f;
        uint32_t th_eff = s->theme_id;
        // Only compile the alternate material once, on first use. Optics
        // selects both finishes through its existing uniform block.
        if (th_eff != BM_THEME_INDUSTRIAL && s->widget_kind != BM_WIDGET_OPTICS && !s->classic_pipe) {
            int32_t rc = bm_cabi_blood_compile((uint64_t)slot_idx, s->widget_kind);
            if (rc != BM_OK) return rc;
        }
        uint64_t tkey = 14695981039346656037ULL;
        tkey = bmc_fnv_u64(tkey, s->widget_kind);
        tkey = bmc_fnv_u64(tkey, s->width);
        tkey = bmc_fnv_u64(tkey, s->height);
        tkey = bmc_fnv_u64(tkey, th_eff);
        if (!s->bmtg_text_ready || tkey != s->bmtg_text_key) {
            memset(s->bmtg_runs, 0, sizeof(s->bmtg_runs));
            s->bmtg_origins = nil;
            s->bmtg_quad_count = 0;
            uint32_t mode_u = (uint32_t)((((int32_t)(s->scroll_y + param_scroll)) % 4 + 4) % 4);
            (void)bm_cabi_blood_emit_text(
                (uint64_t)slot_idx,
                s->widget_kind,
                s->width,
                s->height,
                s->scale,
                th_eff,
                mode_u,
                (uint32_t)s->paused);
            s->bmtg_text_key = tkey;
            s->bmtg_text_ready = 1u;
        }
        int32_t prc = bm_cabi_blood_pack(
            (uint64_t)slot_idx,
            s->widget_kind,
            s->width,
            s->height,
            s->scale,
            s->theme_id,
            s->time_s,
            s->ptr_x,
            s->ptr_y,
            (uint32_t)s->ptr_down,
            s->scroll_x + param_scroll,
            s->scroll_y + param_scroll,
            s->last_key,
            s->key_seq,
            (uint32_t)s->paused);
        if (prc != BM_OK) return prc;
        int32_t drc = bmc_dispatch_widget(s, &gpu_us);
        if (drc != BM_OK) return drc;
        s->last_gpu_us = gpu_us;
        s->dirty = 0u;
    }

    uint64_t allocs_after = bm_cabi_blood_heap_allocs();
    uint64_t allocs_delta = (allocs_after >= allocs_before) ? (allocs_after - allocs_before) : 0u;

    if (s->skip_readback != 0u) {
        out_frame->pixels_bgra = NULL;
        out_frame->stride_bytes = s->iosurface_bytes_per_row;
    } else {
        out_frame->pixels_bgra = (const uint8_t *)[s->output_buf contents];
        out_frame->stride_bytes = s->stride_bytes;
    }
    out_frame->width = s->width;
    out_frame->height = s->height;
    out_frame->mtl_texture_ptr = (__bridge const void *)s->mtl_texture;
    out_frame->iosurface_id = s->iosurface_id;
    out_frame->dirty = was_dirty;
    out_frame->gpu_us = gpu_us;
    out_frame->heap_allocs = allocs_delta;
    return BM_OK;
}

int32_t bmc_surface_destroy(uint64_t handle) {
    BmcSurface *s = bmc_resolve(handle, NULL);
    if (!s) return BM_ERR_INVALID_HANDLE;
    @autoreleasepool {
        bmc_free_slot(s);
    }
    return BM_OK;
}

/* ---- C-ABI v4 driver helpers called by Blood `extern service CabiSys` ---- */

int32_t bmc_copy_out_bytes(
    const uint8_t *src,
    size_t src_len,
    uint64_t out_buf_addr,
    uint32_t out_cap,
    uint64_t out_len_addr) {
    if (out_len_addr == 0u) return BM_ERR_NULL_OUT;
    if (out_cap > 0u && out_buf_addr == 0u) return BM_ERR_NULL_OUT;
    if (src_len > (size_t)UINT32_MAX) return BM_ERR_CAPACITY;
    uint32_t *out_len = (uint32_t *)(uintptr_t)out_len_addr;
    uint32_t needed = (uint32_t)src_len;
    *out_len = needed;
    if (out_cap == 0u && out_buf_addr == 0u) {
        return BM_OK;
    }
    if (out_cap < needed) {
        return BM_ERR_CAPACITY;
    }
    if (needed > 0u && src != NULL) {
        uint8_t *dst = (uint8_t *)(uintptr_t)out_buf_addr;
        memcpy(dst, src, src_len);
    }
    return BM_OK;
}

uint8_t bmc_read_cmd_byte(uint64_t cmd_ptr_addr, uint32_t cmd_len, uint32_t idx) {
    if (cmd_ptr_addr == 0u || idx >= cmd_len) return 0u;
    const uint8_t *p = (const uint8_t *)(uintptr_t)cmd_ptr_addr;
    return p[idx];
}

uint32_t bmc_driver_get_u32(uint64_t slot, uint32_t field) {
    if (slot >= BMC_MAX_SURFACES) return 0u;
    BmcSurface *s = &g_slots[slot];
    if (!s->active) return 0u;
    switch (field) {
    case 0u: return s->widget_kind;
    case 1u: return s->width;
    case 2u: return s->height;
    case 3u: return s->theme_id;
    case 4u: return (uint32_t)s->paused;
    case 5u: return (uint32_t)s->skip_readback;
    case 6u: return s->driver_focused_idx;
    case 7u: return (uint32_t)s->dirty;
    default: return 0u;
    }
}

int64_t bmc_driver_get_i64(uint64_t slot, uint32_t field) {
    if (slot >= BMC_MAX_SURFACES) return 0;
    BmcSurface *s = &g_slots[slot];
    if (!s->active) return 0;
    switch (field) {
    case 0u: return s->signal_vals[BM_SIGNAL_PARAM_SCALAR];
    case 1u: return s->signal_vals[BM_SIGNAL_DIRTY_EPOCH];
    case 2u: return s->signal_vals[BM_SIGNAL_SELECTED_INDEX];
    case 3u: return s->signal_vals[BM_SIGNAL_DERIVED_SUMMARY];
    default: return 0;
    }
}

void bmc_driver_set_u32(uint64_t slot, uint32_t field, uint32_t val) {
    if (slot >= BMC_MAX_SURFACES) return;
    BmcSurface *s = &g_slots[slot];
    if (!s->active) return;
    switch (field) {
    case 3u:
        s->theme_id = val % BM_THEME_COUNT;
        (void)bmc_set_signal_internal(s, BM_SIGNAL_THEME_ID, (int64_t)s->theme_id, BM_SIGNAL_SRC_BLOOD, 1u);
        break;
    case 4u:
        s->paused = val ? 1u : 0u;
        s->dirty = 1u;
        break;
    case 5u:
        s->skip_readback = val ? 1u : 0u;
        break;
    case 6u:
        s->driver_focused_idx = val;
        break;
    case 8u:
        s->scroll_x = 0.0f;
        s->scroll_y = 0.0f;
        s->time_s = 0.0f;
        s->dirty = 1u;
        break;
    default:
        break;
    }
}

void bmc_driver_set_i64(uint64_t slot, uint32_t field, int64_t val) {
    if (slot >= BMC_MAX_SURFACES) return;
    BmcSurface *s = &g_slots[slot];
    if (!s->active) return;
    switch (field) {
    case 0u:
        (void)bmc_set_signal_internal(s, BM_SIGNAL_PARAM_SCALAR, val, BM_SIGNAL_SRC_BLOOD, 1u);
        break;
    case 2u:
        (void)bmc_set_signal_internal(s, BM_SIGNAL_SELECTED_INDEX, val, BM_SIGNAL_SRC_BLOOD, 1u);
        break;
    default:
        break;
    }
}

static const char *bmc_driver_str_field(const BmcSurface *s, uint32_t field) {
    return field == 0u ? s->driver_route : (field == 1u ? s->driver_filter : "");
}

uint32_t bmc_driver_get_str_len(uint64_t slot, uint32_t field) {
    if (slot >= BMC_MAX_SURFACES) return 0u;
    const BmcSurface *s = &g_slots[slot];
    if (!s->active) return 0u;
    return (uint32_t)strlen(bmc_driver_str_field(s, field));
}

uint8_t bmc_driver_get_str_byte(uint64_t slot, uint32_t field, uint32_t idx) {
    if (slot >= BMC_MAX_SURFACES) return 0u;
    const BmcSurface *s = &g_slots[slot];
    if (!s->active) return 0u;
    const char *p = bmc_driver_str_field(s, field);
    size_t n = strlen(p);
    if ((size_t)idx >= n) return 0u;
    return (uint8_t)p[idx];
}

void bmc_driver_set_str(uint64_t slot, uint32_t field, const uint8_t *src, size_t len) {
    if (slot >= BMC_MAX_SURFACES) return;
    BmcSurface *s = &g_slots[slot];
    if (!s->active) return;
    char *dst = field == 0u ? s->driver_route : (field == 1u ? s->driver_filter : NULL);
    if (!dst) return;
    size_t cap = 127u;
    size_t n = len < cap ? len : cap;
    if (n > 0u && src != NULL) {
        memcpy(dst, src, n);
    }
    dst[n] = '\0';
}

/* ---- Public C-ABI v4 driver entry points ---- */

int32_t bmc_driver_snapshot_json(
    uint64_t handle,
    uint64_t out_buf,
    uint32_t out_cap,
    uint64_t out_len) {
    if (out_len == 0u) return BM_ERR_NULL_OUT;
    if (out_cap > 0u && out_buf == 0u) return BM_ERR_NULL_OUT;
    uint32_t slot_idx = 0u;
    BmcSurface *s = bmc_resolve(handle, &slot_idx);
    if (!s) return BM_ERR_INVALID_HANDLE;
    return bm_cabi_blood_driver_snapshot_json((uint64_t)slot_idx, out_buf, out_cap, out_len);
}

int32_t bmc_driver_compact_snapshot(
    uint64_t handle,
    uint64_t out_buf,
    uint32_t out_cap,
    uint64_t out_len) {
    if (out_len == 0u) return BM_ERR_NULL_OUT;
    if (out_cap > 0u && out_buf == 0u) return BM_ERR_NULL_OUT;
    uint32_t slot_idx = 0u;
    BmcSurface *s = bmc_resolve(handle, &slot_idx);
    if (!s) return BM_ERR_INVALID_HANDLE;
    return bm_cabi_blood_driver_compact_snapshot((uint64_t)slot_idx, out_buf, out_cap, out_len);
}

static void bmc_driver_clear_pending(BmcSurface *s) {
    free(s->driver_pending_out);
    free(s->driver_pending_cmd);
    s->driver_pending_out = NULL;
    s->driver_pending_out_len = 0u;
    s->driver_pending_cmd = NULL;
    s->driver_pending_cmd_len = 0u;
}

static void bmc_driver_save_pending(
    BmcSurface *s,
    const uint8_t *cmd,
    uint32_t cmd_len,
    const uint8_t *out,
    uint32_t out_len) {
    bmc_driver_clear_pending(s);
    if (out_len == 0u || !out || cmd_len == 0u || !cmd) return;
    uint8_t *out_copy = (uint8_t *)malloc(out_len);
    uint8_t *cmd_copy = (uint8_t *)malloc(cmd_len);
    if (!out_copy || !cmd_copy) {
        free(out_copy);
        free(cmd_copy);
        return;
    }
    memcpy(out_copy, out, out_len);
    memcpy(cmd_copy, cmd, cmd_len);
    s->driver_pending_out = out_copy;
    s->driver_pending_out_len = out_len;
    s->driver_pending_cmd = cmd_copy;
    s->driver_pending_cmd_len = cmd_len;
}

int32_t bmc_driver_exec_json(
    uint64_t handle,
    uint64_t cmd_ptr,
    uint32_t cmd_len,
    uint64_t out_buf,
    uint32_t out_cap,
    uint64_t out_len) {
    if (out_len == 0u) return BM_ERR_NULL_OUT;
    if (out_cap > 0u && out_buf == 0u) return BM_ERR_NULL_OUT;
    if (cmd_ptr == 0u || cmd_len == 0u || cmd_len > BM_DRIVER_MAX_CMD_BYTES) {
        return BM_ERR_INVALID_ARG;
    }
    uint32_t slot_idx = 0u;
    BmcSurface *s = bmc_resolve(handle, &slot_idx);
    if (!s) return BM_ERR_INVALID_HANDLE;

    const uint8_t *cmd_bytes = (const uint8_t *)(uintptr_t)cmd_ptr;
    uint32_t *out_len_ptr = (uint32_t *)(uintptr_t)out_len;

    if (s->driver_pending_out != NULL &&
        s->driver_pending_cmd != NULL &&
        s->driver_pending_cmd_len == cmd_len &&
        memcmp(s->driver_pending_cmd, cmd_bytes, cmd_len) == 0) {
        uint32_t needed = s->driver_pending_out_len;
        *out_len_ptr = needed;
        if (out_cap == 0u && out_buf == 0u) {
            return BM_OK;
        }
        if (out_cap < needed) {
            return BM_ERR_CAPACITY;
        }
        memcpy((uint8_t *)(uintptr_t)out_buf, s->driver_pending_out, needed);
        bmc_driver_clear_pending(s);
        return BM_OK;
    }
    bmc_driver_clear_pending(s);

    uint32_t stage_cap = out_cap > BM_DRIVER_MAX_CMD_BYTES ? out_cap : BM_DRIVER_MAX_CMD_BYTES;
    uint8_t *stage = (uint8_t *)malloc(stage_cap);
    if (!stage) return BM_ERR_CAPACITY;
    uint32_t needed = 0u;
    int32_t rc = bm_cabi_blood_driver_exec_json(
        (uint64_t)slot_idx,
        cmd_ptr,
        cmd_len,
        (uint64_t)(uintptr_t)stage,
        stage_cap,
        (uint64_t)(uintptr_t)&needed);
    *out_len_ptr = needed;
    if (rc != BM_OK) {
        free(stage);
        return rc;
    }
    if (out_cap == 0u && out_buf == 0u) {
        bmc_driver_save_pending(s, cmd_bytes, cmd_len, stage, needed);
        free(stage);
        return BM_OK;
    }
    if (out_cap < needed) {
        bmc_driver_save_pending(s, cmd_bytes, cmd_len, stage, needed);
        free(stage);
        return BM_ERR_CAPACITY;
    }
    if (needed > 0u) {
        memcpy((uint8_t *)(uintptr_t)out_buf, stage, needed);
    }
    free(stage);
    return BM_OK;
}

int32_t bmc_driver_mcp_schema_json(
    uint64_t out_buf,
    uint32_t out_cap,
    uint64_t out_len) {
    if (out_len == 0u) return BM_ERR_NULL_OUT;
    if (out_cap > 0u && out_buf == 0u) return BM_ERR_NULL_OUT;
    return bm_cabi_blood_driver_mcp_schema_json(out_buf, out_cap, out_len);
}
