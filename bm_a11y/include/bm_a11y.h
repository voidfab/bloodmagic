/* MIT License - Platform-Independent Accessibility Tree C-ABI (bm_a11y) */
#ifndef BM_A11Y_H
#define BM_A11Y_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define BM_A11Y_ABI_VERSION 1u
#define BM_A11Y_NO_ID       0u

#define BM_A11Y_OK                0
#define BM_A11Y_ERR_INVALID_ARG  -1
#define BM_A11Y_ERR_NOT_FOUND    -2
#define BM_A11Y_ERR_UNSUPPORTED  -3
#define BM_A11Y_ERR_DENIED       -4
#define BM_A11Y_ERR_NULL_OUT     -5

/* Semantic roles mapped onto NSAccessibility / AT-SPI / UIA host adapters. */
typedef enum BmA11yRole {
    BM_A11Y_ROLE_WINDOW       = 0,
    BM_A11Y_ROLE_REGION       = 1,
    BM_A11Y_ROLE_DIALOG       = 2,
    BM_A11Y_ROLE_ALERT_DIALOG = 3,
    BM_A11Y_ROLE_BUTTON       = 4,
    BM_A11Y_ROLE_CHECKBOX     = 5,
    BM_A11Y_ROLE_RADIO        = 6,
    BM_A11Y_ROLE_SLIDER       = 7,
    BM_A11Y_ROLE_TEXT_BOX     = 8,
    BM_A11Y_ROLE_COMBO_BOX    = 9,
    BM_A11Y_ROLE_TAB_LIST     = 10,
    BM_A11Y_ROLE_TAB          = 11,
    BM_A11Y_ROLE_TAB_PANEL    = 12,
    BM_A11Y_ROLE_TREE         = 13,
    BM_A11Y_ROLE_TREE_ITEM    = 14,
    BM_A11Y_ROLE_TABLE        = 15,
    BM_A11Y_ROLE_ROW          = 16,
    BM_A11Y_ROLE_CELL         = 17,
    BM_A11Y_ROLE_MENU         = 18,
    BM_A11Y_ROLE_MENU_ITEM    = 19,
    BM_A11Y_ROLE_TOOLTIP      = 20,
    BM_A11Y_ROLE_STATUS       = 21,
    BM_A11Y_ROLE_PROGRESS_BAR = 22,
    BM_A11Y_ROLE_GROUP        = 23,
    BM_A11Y_ROLE_HEADING      = 24,
    BM_A11Y_ROLE_LABEL        = 25,
    BM_A11Y_ROLE_SEPARATOR    = 26,
    BM_A11Y_ROLE_LINK         = 27
} BmA11yRole;

typedef uint32_t BmA11yStateFlags;

#define BM_A11Y_STATE_NONE     ((BmA11yStateFlags)0u)
#define BM_A11Y_STATE_DISABLED ((BmA11yStateFlags)(1u << 0))
#define BM_A11Y_STATE_FOCUSED  ((BmA11yStateFlags)(1u << 1))
#define BM_A11Y_STATE_SELECTED ((BmA11yStateFlags)(1u << 2))
#define BM_A11Y_STATE_CHECKED  ((BmA11yStateFlags)(1u << 3))
#define BM_A11Y_STATE_EXPANDED ((BmA11yStateFlags)(1u << 4))
#define BM_A11Y_STATE_BUSY     ((BmA11YStateFlags)(1u << 5))
#define BM_A11Y_STATE_INVALID  ((BmA11yStateFlags)(1u << 6))
#define BM_A11Y_STATE_HIDDEN   ((BmA11yStateFlags)(1u << 7))
#define BM_A11Y_STATE_MODAL    ((BmA11yStateFlags)(1u << 8))
#define BM_A11Y_STATE_REQUIRED ((BmA11yStateFlags)(1u << 9))
#define BM_A11Y_STATE_READONLY ((BmA11yStateFlags)(1u << 10))

typedef enum BmA11yAction {
    BM_A11Y_ACTION_CLICK            = 0,
    BM_A11Y_ACTION_FOCUS            = 1,
    BM_A11Y_ACTION_INCREMENT        = 2,
    BM_A11Y_ACTION_DECREMENT        = 3,
    BM_A11Y_ACTION_EXPAND           = 4,
    BM_A11Y_ACTION_COLLAPSE         = 5,
    BM_A11Y_ACTION_DISMISS          = 6,
    BM_A11Y_ACTION_SCROLL_INTO_VIEW = 7
} BmA11yAction;

typedef enum BmA11yLiveMode {
    BM_A11Y_LIVE_OFF       = 0,
    BM_A11Y_LIVE_POLITE    = 1,
    BM_A11Y_LIVE_ASSERTIVE = 2
} BmA11yLiveMode;

typedef struct BmA11yRect {
    float x;
    float y;
    float w;
    float h;
} BmA11yRect;

/* Flat snapshot record for macOS NSAccessibility, Linux AT-SPI, and Windows UIA. */
typedef struct BmA11yNode {
    uint32_t id;
    uint32_t parent_id;
    uint32_t first_child;
    uint32_t next_sibling;
    uint32_t role;
    BmA11yStateFlags state_flags;
    int32_t tab_index;
    uint32_t live_mode;
    BmA11yRect bounds;
    uint32_t fg_rgba;
    uint32_t bg_rgba;
    const char *label_utf8;
    uint32_t label_len;
    uint32_t reserved;
} BmA11yNode;

#if defined(__STDC_VERSION__) && __STDC_VERSION__ >= 201112L
_Static_assert(sizeof(BmA11yRect) == 16, "BmA11yRect size must be 16 bytes");
_Static_assert(sizeof(BmA11yNode) == 72, "BmA11yNode size must be 72 bytes");
_Static_assert(offsetof(BmA11yNode, id) == 0, "id offset");
_Static_assert(offsetof(BmA11yNode, parent_id) == 4, "parent_id offset");
_Static_assert(offsetof(BmA11yNode, first_child) == 8, "first_child offset");
_Static_assert(offsetof(BmA11yNode, next_sibling) == 12, "next_sibling offset");
_Static_assert(offsetof(BmA11yNode, role) == 16, "role offset");
_Static_assert(offsetof(BmA11yNode, state_flags) == 20, "state_flags offset");
_Static_assert(offsetof(BmA11yNode, tab_index) == 24, "tab_index offset");
_Static_assert(offsetof(BmA11yNode, live_mode) == 28, "live_mode offset");
_Static_assert(offsetof(BmA11yNode, bounds) == 32, "bounds offset");
_Static_assert(offsetof(BmA11yNode, fg_rgba) == 48, "fg_rgba offset");
_Static_assert(offsetof(BmA11yNode, bg_rgba) == 52, "bg_rgba offset");
_Static_assert(offsetof(BmA11yNode, label_utf8) == 56, "label_utf8 offset");
_Static_assert(offsetof(BmA11yNode, label_len) == 64, "label_len offset");
#endif

typedef int32_t (*BmA11yActionCallback)(
    void *ctx,
    uint32_t node_id,
    uint32_t action
);

typedef void (*BmA11yAnnounceCallback)(
    void *ctx,
    uint32_t node_id,
    uint32_t code,
    uint32_t live_mode
);

typedef struct BmA11yHostCallbacks {
    void *ctx;
    BmA11yActionCallback on_action;
    BmA11yAnnounceCallback on_announce;
} BmA11yHostCallbacks;

uint32_t bm_a11y_abi_version(void);
uint32_t bm_a11y_node_count(uint64_t tree_handle);
int32_t  bm_a11y_get_node(uint64_t tree_handle, uint32_t node_id, BmA11yNode *out_node);
uint32_t bm_a11y_hit_test(uint64_t tree_handle, float x, float y);
uint32_t bm_a11y_next_tab_stop(uint64_t tree_handle, uint32_t current_id);
uint32_t bm_a11y_prev_tab_stop(uint64_t tree_handle, uint32_t current_id);
int32_t  bm_a11y_perform_action(uint64_t tree_handle, uint32_t node_id, uint32_t action);
int32_t  bm_a11y_set_host_callbacks(uint64_t tree_handle, const BmA11yHostCallbacks *callbacks);

#ifdef __cplusplus
}
#endif

#endif /* BM_A11Y_H */
