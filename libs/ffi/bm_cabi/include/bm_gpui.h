/* MIT License - BloodMagic C-ABI Host Bridge (bm_cabi) */
#ifndef BM_GPUI_H
#define BM_GPUI_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define BM_ABI_VERSION 4u

#define BM_WIDGET_CHARTS          0u
#define BM_WIDGET_NODEGRAPH       1u
#define BM_WIDGET_OPTICS          2u
#define BM_WIDGET_DOCK            3u
#define BM_WIDGET_TIMELINE        4u
#define BM_WIDGET_DEVTOOLS        5u
#define BM_WIDGET_CANVAS_PRO      6u
#define BM_WIDGET_MARKDOWN        7u
#define BM_WIDGET_TREE            8u
#define BM_WIDGET_EFFECTS_SUMMARY 9u
#define BM_WIDGET_COUNT           10u

#define BM_THEME_OBSIDIAN        0u
#define BM_THEME_PAPER_LIGHT     1u
#define BM_THEME_HIGH_CONTRAST   2u
#define BM_THEME_INDUSTRIAL      3u
#define BM_THEME_COUNT           4u

#define BM_POINTER_MOVE 0u
#define BM_POINTER_DOWN 1u
#define BM_POINTER_UP   2u

#define BM_MOD_SHIFT 1u
#define BM_MOD_CTRL  2u
#define BM_MOD_ALT   4u
#define BM_MOD_META  8u

#define BM_OK                  0
#define BM_ERR_INVALID_HANDLE -1
#define BM_ERR_INVALID_ARG    -2
#define BM_ERR_GPU            -3
#define BM_ERR_CAPACITY       -4
#define BM_ERR_NULL_OUT       -5

#define BM_SIGNAL_THEME_ID        0u
#define BM_SIGNAL_PARAM_SCALAR    1u
#define BM_SIGNAL_DIRTY_EPOCH     2u
#define BM_SIGNAL_SELECTED_INDEX  3u
#define BM_SIGNAL_DERIVED_SUMMARY 4u
#define BM_SIGNAL_COUNT           5u

#define BM_SIGNAL_SRC_HOST    0u
#define BM_SIGNAL_SRC_BLOOD   1u
#define BM_SIGNAL_SRC_DERIVED 2u

typedef struct BmFrameView {
    const uint8_t *pixels_bgra;
    uint32_t width;
    uint32_t height;
    uint32_t stride_bytes;
    const void *mtl_texture_ptr;
    uint32_t iosurface_id;
    uint8_t dirty;
    uint32_t gpu_us;
    uint64_t heap_allocs;
} BmFrameView;

typedef struct BmIOSurfaceInfo {
    uint32_t iosurface_id;
    uint32_t iosurface_bytes_per_row;
    const void *mtl_texture_ptr;
    uint32_t width;
    uint32_t height;
    uint8_t skip_readback;
    uint8_t reserved[7];
} BmIOSurfaceInfo;

typedef struct BmSignalEvent {
    uint32_t signal_id;
    uint32_t source;
    int64_t value;
    uint64_t epoch;
} BmSignalEvent;

#if defined(__STDC_VERSION__) && __STDC_VERSION__ >= 201112L
_Static_assert(sizeof(BmFrameView) == 56, "BmFrameView size must be 56 bytes");
_Static_assert(offsetof(BmFrameView, pixels_bgra) == 0, "pixels_bgra offset");
_Static_assert(offsetof(BmFrameView, width) == 8, "width offset");
_Static_assert(offsetof(BmFrameView, height) == 12, "height offset");
_Static_assert(offsetof(BmFrameView, stride_bytes) == 16, "stride_bytes offset");
_Static_assert(offsetof(BmFrameView, mtl_texture_ptr) == 24, "mtl_texture_ptr offset");
_Static_assert(offsetof(BmFrameView, iosurface_id) == 32, "iosurface_id offset");
_Static_assert(offsetof(BmFrameView, dirty) == 36, "dirty offset");
_Static_assert(offsetof(BmFrameView, gpu_us) == 40, "gpu_us offset");
_Static_assert(offsetof(BmFrameView, heap_allocs) == 48, "heap_allocs offset");

_Static_assert(sizeof(BmIOSurfaceInfo) == 32, "BmIOSurfaceInfo size must be 32 bytes");
_Static_assert(offsetof(BmIOSurfaceInfo, iosurface_id) == 0, "iosurface_id offset");
_Static_assert(offsetof(BmIOSurfaceInfo, iosurface_bytes_per_row) == 4, "iosurface_bytes_per_row offset");
_Static_assert(offsetof(BmIOSurfaceInfo, mtl_texture_ptr) == 8, "mtl_texture_ptr offset");
_Static_assert(offsetof(BmIOSurfaceInfo, width) == 16, "width offset");
_Static_assert(offsetof(BmIOSurfaceInfo, height) == 20, "height offset");
_Static_assert(offsetof(BmIOSurfaceInfo, skip_readback) == 24, "skip_readback offset");

_Static_assert(sizeof(BmSignalEvent) == 24, "BmSignalEvent size must be 24 bytes");
_Static_assert(offsetof(BmSignalEvent, signal_id) == 0, "signal_id offset");
_Static_assert(offsetof(BmSignalEvent, source) == 4, "source offset");
_Static_assert(offsetof(BmSignalEvent, value) == 8, "value offset");
_Static_assert(offsetof(BmSignalEvent, epoch) == 16, "epoch offset");
#endif

uint32_t bm_abi_version(void);
uint64_t bm_surface_create(uint32_t widget_kind, uint32_t width, uint32_t height, float scale);
int32_t  bm_surface_resize(uint64_t handle, uint32_t width, uint32_t height, float scale);
int32_t  bm_surface_pointer(uint64_t handle, uint32_t kind, float x, float y, uint32_t mods);
int32_t  bm_surface_scroll(uint64_t handle, float dx, float dy);
int32_t  bm_surface_key(uint64_t handle, uint32_t keycode, uint32_t mods);
int32_t  bm_surface_set_theme(uint64_t handle, uint32_t theme_id);
int32_t  bm_surface_set_skip_readback(uint64_t handle, uint32_t skip);
int32_t  bm_surface_iosurface_info(uint64_t handle, BmIOSurfaceInfo *out_info);
int32_t  bm_surface_get_mtl_texture(uint64_t handle, const void **out_ptr);
int32_t  bm_surface_get_iosurface_ref(uint64_t handle, const void **out_ptr);
int32_t  bm_surface_sync_signal(uint64_t handle, uint32_t signal_id, int64_t value);
int32_t  bm_surface_get_signal(uint64_t handle, uint32_t signal_id, int64_t *out_value);
int32_t  bm_surface_poll_signal_events(uint64_t handle, BmSignalEvent *out_events, uint32_t max_events, uint32_t *out_count);
int32_t  bm_surface_step_and_render(uint64_t handle, float dt_ms, BmFrameView *out_frame);
int32_t  bm_surface_destroy(uint64_t handle);

/* C-ABI v4 additive exports: AI-native UI driver (bm_ui_driver) */
#define BM_DRIVER_MAX_CMD_BYTES 65536u

int32_t  bm_driver_snapshot_json(uint64_t handle, uint8_t *out_buf, uint32_t out_cap, uint32_t *out_len);
int32_t  bm_driver_compact_snapshot(uint64_t handle, uint8_t *out_buf, uint32_t out_cap, uint32_t *out_len);
int32_t  bm_driver_exec_json(uint64_t handle, const uint8_t *cmd_ptr, uint32_t cmd_len, uint8_t *out_buf, uint32_t out_cap, uint32_t *out_len);
int32_t  bm_driver_mcp_schema_json(uint8_t *out_buf, uint32_t out_cap, uint32_t *out_len);

#ifdef __cplusplus
}
#endif

#endif /* BM_GPUI_H */
