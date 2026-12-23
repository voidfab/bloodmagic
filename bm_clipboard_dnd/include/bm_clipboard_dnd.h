/* MIT License - bm_clipboard_dnd C11 Host ABI Header */
#ifndef BM_CLIPBOARD_DND_H
#define BM_CLIPBOARD_DND_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define BM_CLIPBOARD_DND_ABI_VERSION 1u

#define BM_DND_OK                0
#define BM_DND_ERR_INVALID_ARG  -1
#define BM_DND_ERR_CAPACITY     -2
#define BM_DND_ERR_NO_MATCH     -3
#define BM_DND_ERR_EMPTY        -4
#define BM_DND_ERR_STATE        -5

typedef enum BmMimeType {
    BM_MIME_TEXT_PLAIN    = 0u,
    BM_MIME_TEXT_HTML     = 1u,
    BM_MIME_IMAGE_BGRA    = 2u,
    BM_MIME_BLOOD_NODE    = 3u,
    BM_MIME_FILE_URI_LIST = 4u,
    BM_MIME_COUNT         = 5u
} BmMimeType;

#define BM_MIME_BIT_TEXT_PLAIN    (1u << 0)
#define BM_MIME_BIT_TEXT_HTML     (1u << 1)
#define BM_MIME_BIT_IMAGE_BGRA    (1u << 2)
#define BM_MIME_BIT_BLOOD_NODE    (1u << 3)
#define BM_MIME_BIT_FILE_URI_LIST (1u << 4)
#define BM_MIME_BIT_ALL           0x1Fu

typedef enum BmDropEffect {
    BM_DROP_NONE = 0u,
    BM_DROP_COPY = 1u,
    BM_DROP_MOVE = 2u,
    BM_DROP_LINK = 3u
} BmDropEffect;

#define BM_DROP_BIT_COPY (1u << 0)
#define BM_DROP_BIT_MOVE (1u << 1)
#define BM_DROP_BIT_LINK (1u << 2)
#define BM_DROP_BIT_ALL  0x07u

typedef enum BmDragState {
    BM_DRAG_IDLE      = 0u,
    BM_DRAG_ACTIVE    = 1u,
    BM_DRAG_COMPLETED = 2u,
    BM_DRAG_CANCELLED = 3u
} BmDragState;

typedef struct BmPayloadEntryView {
    const uint8_t *bytes;
    uint32_t len;
    uint32_t mime_type;
    uint64_t content_hash;
} BmPayloadEntryView;

typedef struct BmPayloadBagView {
    const BmPayloadEntryView *entries;
    uint32_t count;
    uint32_t mime_mask;
    uint64_t revision;
} BmPayloadBagView;

typedef struct BmDropTargetView {
    uint32_t id;
    int32_t z_index;
    float x;
    float y;
    float w;
    float h;
    uint32_t accept_mask;
    uint32_t allowed_effects;
    uint32_t preferred_effect;
    uint32_t flags;
} BmDropTargetView;

typedef struct BmDragSnapshotView {
    uint32_t session_id;
    uint32_t state;
    uint32_t active_target_id;
    uint32_t effect;
    float pointer_x;
    float pointer_y;
    float ghost_x;
    float ghost_y;
    float ghost_vx;
    float ghost_vy;
    uint32_t selected_mime;
    uint8_t settled;
    uint8_t reduced_motion;
    uint8_t reserved[2];
} BmDragSnapshotView;

typedef struct BmClipboardDndHostVTable {
    uint32_t abi_version;
    uint32_t reserved;
    void *user_data;
    int32_t (*clipboard_write)(void *user_data, const BmPayloadBagView *bag, uint64_t *out_seq);
    int32_t (*clipboard_read)(
        void *user_data,
        uint32_t preferred_mask,
        BmPayloadEntryView *out_entry,
        uint64_t *out_seq
    );
    uint64_t (*clipboard_change_seq)(void *user_data);
    int32_t (*drag_begin)(
        void *user_data,
        const BmPayloadBagView *bag,
        uint32_t allowed_effects,
        uint32_t *out_session_id
    );
    void (*drag_update)(void *user_data, const BmDragSnapshotView *snapshot);
    void (*drag_end)(void *user_data, const BmDragSnapshotView *snapshot);
} BmClipboardDndHostVTable;

#if defined(__STDC_VERSION__) && __STDC_VERSION__ >= 201112L
_Static_assert(sizeof(BmPayloadEntryView) == 24, "BmPayloadEntryView size must be 24 bytes");
_Static_assert(offsetof(BmPayloadEntryView, len) == 8, "len offset");
_Static_assert(offsetof(BmPayloadEntryView, mime_type) == 12, "mime_type offset");
_Static_assert(offsetof(BmPayloadEntryView, content_hash) == 16, "content_hash offset");

_Static_assert(sizeof(BmPayloadBagView) == 24, "BmPayloadBagView size must be 24 bytes");
_Static_assert(offsetof(BmPayloadBagView, count) == 8, "count offset");
_Static_assert(offsetof(BmPayloadBagView, mime_mask) == 12, "mime_mask offset");
_Static_assert(offsetof(BmPayloadBagView, revision) == 16, "revision offset");

_Static_assert(sizeof(BmDropTargetView) == 40, "BmDropTargetView size must be 40 bytes");
_Static_assert(offsetof(BmDropTargetView, accept_mask) == 24, "accept_mask offset");
_Static_assert(offsetof(BmDropTargetView, allowed_effects) == 28, "allowed_effects offset");
_Static_assert(offsetof(BmDropTargetView, preferred_effect) == 32, "preferred_effect offset");

_Static_assert(sizeof(BmDragSnapshotView) == 48, "BmDragSnapshotView size must be 48 bytes");
_Static_assert(offsetof(BmDragSnapshotView, ghost_x) == 24, "ghost_x offset");
_Static_assert(offsetof(BmDragSnapshotView, selected_mime) == 40, "selected_mime offset");
_Static_assert(offsetof(BmDragSnapshotView, settled) == 44, "settled offset");
#endif

#ifdef __cplusplus
}
#endif

#endif
