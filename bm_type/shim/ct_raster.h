#pragma once

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

enum {
    BMT_OK = 0,
    BMT_ERR_INVALID = 1,
    BMT_ERR_CONTEXT = 2,
};

enum {
    BMT_ALIGN_LEFT = 0,
    BMT_ALIGN_CENTER = 1,
    BMT_ALIGN_RIGHT = 2,
};

// Rasterizes UTF-8 text (supports '\n' multiline) with CoreText into an 8-bit grayscale
// alpha mask (row 0 = top) within the target rectangle [rect_x, rect_y, rect_w, rect_h].
// Automatically scales down if the glyph bounds would exceed 90% of rect_w or 84% of rect_h.
// If clear_first != 0, clears the entire out_alpha buffer before rasterizing; otherwise
// composites into the clipped sub-rectangle using lighten blend.
// out_metrics receives 4 floats when provided: [ink_w, ink_h, eff_font_pt, coverage_frac].
int32_t bmt_rasterize_rect(
    const uint8_t *font_name, size_t font_name_len,
    const uint8_t *text, size_t text_len,
    float font_size_pt,
    float tracking_pt,
    uint32_t buf_w, uint32_t buf_h,
    int32_t rect_x, int32_t rect_y, uint32_t rect_w, uint32_t rect_h,
    uint32_t align,
    int32_t clear_first,
    uint8_t *out_alpha, size_t out_alpha_len,
    float *out_metrics, size_t out_metrics_len);

#ifdef __cplusplus
}
#endif
