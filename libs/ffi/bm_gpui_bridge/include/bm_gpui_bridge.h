/* MIT License - GPUI Host Interop Bridge Contract (bm_gpui_bridge, ABI v5) */
#ifndef BM_GPUI_BRIDGE_H
#define BM_GPUI_BRIDGE_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define BM_GPUI_BRIDGE_ABI_VERSION 5u

#define BM_GPUI_SWAPCHAIN_SLOT_COUNT 3u
#define BM_GPUI_NO_ACTIVE_SLOT       0xffffffffu
#define BM_GPUI_MAX_CMD_TEXT_BYTES   4096u

#define BM_GPUI_THEME_OBSIDIAN       0u
#define BM_GPUI_THEME_PAPER_LIGHT    1u
#define BM_GPUI_THEME_HIGH_CONTRAST  2u
#define BM_GPUI_THEME_INDUSTRIAL     3u

#define BM_GPUI_POST_INDUSTRIAL_ACCENT_RGBA  0xff713dffu
#define BM_GPUI_POST_INDUSTRIAL_CANVAS_RGBA  0x050607ffu
#define BM_GPUI_POST_INDUSTRIAL_SURFACE_RGBA 0x0e1012ffu
#define BM_GPUI_POST_INDUSTRIAL_INK_RGBA     0xf3f2ebffu

#define BM_GPUI_MOD_SHIFT 1u
#define BM_GPUI_MOD_CTRL  2u
#define BM_GPUI_MOD_ALT   4u
#define BM_GPUI_MOD_META  8u

#define BM_GPUI_OK                   0
#define BM_GPUI_ERR_INVALID_SLOT    -1
#define BM_GPUI_ERR_INVALID_STATE   -2
#define BM_GPUI_ERR_INVALID_DIMS    -3
#define BM_GPUI_ERR_INVALID_SCALE   -4
#define BM_GPUI_ERR_FENCE_ORDER     -5
#define BM_GPUI_ERR_RING_FULL       -6
#define BM_GPUI_ERR_NO_READY_SLOT   -7
#define BM_GPUI_ERR_TEXT_TOO_LONG   -8
#define BM_GPUI_ERR_NULL_OUT        -9

typedef enum BmGpuiSlotState {
    BM_GPUI_SLOT_FREE       = 0u,
    BM_GPUI_SLOT_RENDERING  = 1u,
    BM_GPUI_SLOT_READY      = 2u,
    BM_GPUI_SLOT_PRESENTING = 3u
} BmGpuiSlotState;

typedef enum BmGpuiInputEventKind {
    BM_GPUI_INPUT_POINTER_MOVE = 0u,
    BM_GPUI_INPUT_POINTER_DOWN = 1u,
    BM_GPUI_INPUT_POINTER_UP   = 2u,
    BM_GPUI_INPUT_SCROLL       = 3u,
    BM_GPUI_INPUT_KEY_DOWN     = 4u,
    BM_GPUI_INPUT_KEY_UP       = 5u,
    BM_GPUI_INPUT_TEXT_INPUT   = 6u,
    BM_GPUI_INPUT_RESIZE       = 7u,
    BM_GPUI_INPUT_FOCUS_GAIN   = 8u,
    BM_GPUI_INPUT_FOCUS_LOSS   = 9u
} BmGpuiInputEventKind;

typedef enum BmGpuiCommandKind {
    BM_GPUI_CMD_INVALIDATE    = 0u,
    BM_GPUI_CMD_SET_CURSOR    = 1u,
    BM_GPUI_CMD_REQUEST_FOCUS = 2u,
    BM_GPUI_CMD_EMIT_SIGNAL   = 3u,
    BM_GPUI_CMD_OPEN_OVERLAY  = 4u,
    BM_GPUI_CMD_COPY_TEXT     = 5u,
    BM_GPUI_CMD_ANNOUNCE      = 6u
} BmGpuiCommandKind;

typedef struct BmGpuiSwapSlot {
    uint32_t index;
    uint32_t state;
    uint64_t fence_val;
    uint32_t width;
    uint32_t height;
    uint32_t scale_x100;
    uint32_t reserved;
    uint64_t handle_id;
    uint64_t frame_id;
    uint64_t timestamp_us;
} BmGpuiSwapSlot;

typedef struct BmGpuiInputEvent {
    uint32_t kind;
    uint32_t mods;
    uint64_t seq;
    uint64_t ts_us;
    float    x;
    float    y;
    float    dx;
    float    dy;
    uint32_t key_code;
    uint32_t reserved;
} BmGpuiInputEvent;

typedef struct BmGpuiCommand {
    uint32_t kind;
    uint32_t code;
    uint64_t seq;
    uint64_t target_id;
    float    value_f32;
    uint32_t text_len;
    const uint8_t *text_ptr;
} BmGpuiCommand;

typedef struct BmGpuiRingHeader {
    uint64_t capacity;
    uint64_t mask;
    uint64_t head;
    uint64_t tail;
    uint64_t dropped;
} BmGpuiRingHeader;

typedef struct BmGpuiThemeSync {
    uint32_t theme_id;
    uint32_t edge_style;
    uint8_t  reduced_motion;
    uint8_t  reserved[3];
    uint32_t dpi_scale_x100;
    uint32_t accent_rgba;
    uint32_t canvas_rgba;
    uint32_t surface_rgba;
    uint32_t ink_rgba;
} BmGpuiThemeSync;

typedef struct BmGpuiHealthStats {
    uint64_t frames_acquired;
    uint64_t frames_presented;
    uint64_t frames_dropped;
    uint64_t input_events;
    uint64_t input_dropped;
    uint64_t commands_sent;
    uint64_t last_fence;
    uint32_t active_slot;
    uint32_t reserved;
} BmGpuiHealthStats;

#if defined(__STDC_VERSION__) && __STDC_VERSION__ >= 201112L
_Static_assert(sizeof(BmGpuiSwapSlot) == 56, "BmGpuiSwapSlot size must be 56 bytes");
_Static_assert(offsetof(BmGpuiSwapSlot, index) == 0, "index offset");
_Static_assert(offsetof(BmGpuiSwapSlot, state) == 4, "state offset");
_Static_assert(offsetof(BmGpuiSwapSlot, fence_val) == 8, "fence_val offset");
_Static_assert(offsetof(BmGpuiSwapSlot, width) == 16, "width offset");
_Static_assert(offsetof(BmGpuiSwapSlot, height) == 20, "height offset");
_Static_assert(offsetof(BmGpuiSwapSlot, scale_x100) == 24, "scale_x100 offset");
_Static_assert(offsetof(BmGpuiSwapSlot, handle_id) == 32, "handle_id offset");
_Static_assert(offsetof(BmGpuiSwapSlot, frame_id) == 40, "frame_id offset");
_Static_assert(offsetof(BmGpuiSwapSlot, timestamp_us) == 48, "timestamp_us offset");

_Static_assert(sizeof(BmGpuiInputEvent) == 48, "BmGpuiInputEvent size must be 48 bytes");
_Static_assert(offsetof(BmGpuiInputEvent, kind) == 0, "kind offset");
_Static_assert(offsetof(BmGpuiInputEvent, mods) == 4, "mods offset");
_Static_assert(offsetof(BmGpuiInputEvent, seq) == 8, "seq offset");
_Static_assert(offsetof(BmGpuiInputEvent, ts_us) == 16, "ts_us offset");
_Static_assert(offsetof(BmGpuiInputEvent, x) == 24, "x offset");
_Static_assert(offsetof(BmGpuiInputEvent, y) == 28, "y offset");
_Static_assert(offsetof(BmGpuiInputEvent, dx) == 32, "dx offset");
_Static_assert(offsetof(BmGpuiInputEvent, dy) == 36, "dy offset");
_Static_assert(offsetof(BmGpuiInputEvent, key_code) == 40, "key_code offset");

_Static_assert(sizeof(BmGpuiCommand) == 40, "BmGpuiCommand size must be 40 bytes");
_Static_assert(offsetof(BmGpuiCommand, kind) == 0, "kind offset");
_Static_assert(offsetof(BmGpuiCommand, code) == 4, "code offset");
_Static_assert(offsetof(BmGpuiCommand, seq) == 8, "seq offset");
_Static_assert(offsetof(BmGpuiCommand, target_id) == 16, "target_id offset");
_Static_assert(offsetof(BmGpuiCommand, value_f32) == 24, "value_f32 offset");
_Static_assert(offsetof(BmGpuiCommand, text_len) == 28, "text_len offset");
_Static_assert(offsetof(BmGpuiCommand, text_ptr) == 32, "text_ptr offset");

_Static_assert(sizeof(BmGpuiRingHeader) == 40, "BmGpuiRingHeader size must be 40 bytes");
_Static_assert(sizeof(BmGpuiThemeSync) == 32, "BmGpuiThemeSync size must be 32 bytes");
_Static_assert(offsetof(BmGpuiThemeSync, theme_id) == 0, "theme_id offset");
_Static_assert(offsetof(BmGpuiThemeSync, edge_style) == 4, "edge_style offset");
_Static_assert(offsetof(BmGpuiThemeSync, reduced_motion) == 8, "reduced_motion offset");
_Static_assert(offsetof(BmGpuiThemeSync, dpi_scale_x100) == 12, "dpi_scale_x100 offset");
_Static_assert(offsetof(BmGpuiThemeSync, accent_rgba) == 16, "accent_rgba offset");
_Static_assert(offsetof(BmGpuiThemeSync, canvas_rgba) == 20, "canvas_rgba offset");
_Static_assert(offsetof(BmGpuiThemeSync, surface_rgba) == 24, "surface_rgba offset");
_Static_assert(offsetof(BmGpuiThemeSync, ink_rgba) == 28, "ink_rgba offset");

_Static_assert(sizeof(BmGpuiHealthStats) == 64, "BmGpuiHealthStats size must be 64 bytes");
_Static_assert(offsetof(BmGpuiHealthStats, last_fence) == 48, "last_fence offset");
_Static_assert(offsetof(BmGpuiHealthStats, active_slot) == 56, "active_slot offset");
#endif

uint32_t bm_gpui_bridge_abi_version(void);
uint64_t bm_gpui_bridge_create(uint64_t input_cap_pow2, uint64_t cmd_cap_pow2);
int32_t  bm_gpui_bridge_destroy(uint64_t handle);
int32_t  bm_gpui_bridge_begin_frame(uint64_t handle, uint32_t width, uint32_t height, uint32_t scale_x100, uint64_t handle_id, uint64_t timestamp_us, uint32_t *out_slot);
int32_t  bm_gpui_bridge_finish_frame(uint64_t handle, uint32_t slot_idx, uint64_t fence_val);
int32_t  bm_gpui_bridge_acquire_present(uint64_t handle, BmGpuiSwapSlot *out_slot);
int32_t  bm_gpui_bridge_release_present(uint64_t handle, uint32_t slot_idx);
int32_t  bm_gpui_bridge_push_input(uint64_t handle, const BmGpuiInputEvent *ev);
int32_t  bm_gpui_bridge_pop_command(uint64_t handle, BmGpuiCommand *out_cmd);
int32_t  bm_gpui_bridge_sync_theme(uint64_t handle, const BmGpuiThemeSync *theme, uint64_t *out_epoch);
int32_t  bm_gpui_bridge_health_stats(uint64_t handle, BmGpuiHealthStats *out_stats);
int32_t  bm_gpui_bridge_snapshot_json(uint64_t handle, uint8_t *out_buf, uint32_t out_cap, uint32_t *out_len);

#ifdef __cplusplus
}
#endif

#endif /* BM_GPUI_BRIDGE_H */
