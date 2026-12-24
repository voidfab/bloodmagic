#import <CoreFoundation/CoreFoundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <CoreText/CoreText.h>
#import <Foundation/Foundation.h>

#include <math.h>
#include <stdlib.h>
#include <string.h>

#include "ct_raster.h"

static CTFontRef bmt_resolve_font(NSString *name, CGFloat size) {
    if (name != nil && [name length] > 0) {
        CTFontRef font = CTFontCreateWithName((__bridge CFStringRef)name, size, NULL);
        if (font != NULL) {
            return font;
        }
    }
    return CTFontCreateUIFontForLanguage(kCTFontUIFontSystem, size, NULL);
}

static NSArray<NSString *> *bmt_split_lines(NSString *text) {
    NSArray<NSString *> *parts = [text componentsSeparatedByString:@"\n"];
    if (parts == nil || [parts count] == 0) {
        return @[ @"" ];
    }
    return parts;
}

static void bmt_measure_lines(
    NSArray<NSString *> *lines,
    CTFontRef font,
    float tracking_pt,
    CGFloat leading,
    CTLineRef *out_ct_lines,
    CGRect *out_bounds,
    CGFloat *out_max_w,
    CGFloat *out_min_y,
    CGFloat *out_max_y
) {
    NSUInteger n = [lines count];
    CGFloat max_w = 0.0;
    CGFloat min_y = 1e9;
    CGFloat max_y = -1e9;
    BOOL any_ink = NO;

    NSNumber *kernNum = [NSNumber numberWithFloat:tracking_pt];

    for (NSUInteger i = 0; i < n; i++) {
        NSString *lineStr = lines[i];
        NSDictionary *attrs = @{
            (__bridge NSString *)kCTFontAttributeName: (__bridge id)font,
            (__bridge NSString *)kCTForegroundColorFromContextAttributeName: @YES,
            (__bridge NSString *)kCTKernAttributeName: kernNum,
        };
        NSAttributedString *attrStr = [[NSAttributedString alloc] initWithString:lineStr attributes:attrs];
        CTLineRef line = CTLineCreateWithAttributedString((__bridge CFAttributedStringRef)attrStr);
        CGRect gb = CTLineGetBoundsWithOptions(line, kCTLineBoundsUseGlyphPathBounds);
        out_ct_lines[i] = line;
        out_bounds[i] = gb;

        CGFloat y_off = -(CGFloat)i * leading;
        if (gb.size.width > max_w) {
            max_w = gb.size.width;
        }
        if (gb.size.width > 0.01 && gb.size.height > 0.01) {
            CGFloat ly0 = gb.origin.y + y_off;
            CGFloat ly1 = gb.origin.y + gb.size.height + y_off;
            if (ly0 < min_y) min_y = ly0;
            if (ly1 > max_y) max_y = ly1;
            any_ink = YES;
        }
    }

    if (!any_ink) {
        min_y = 0.0;
        max_y = 0.0;
    }
    *out_max_w = max_w;
    *out_min_y = min_y;
    *out_max_y = max_y;
}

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
    float *out_metrics, size_t out_metrics_len
) {
    if (out_alpha == NULL || buf_w == 0 || buf_h == 0 || buf_w > 16384 || buf_h > 16384) {
        return BMT_ERR_INVALID;
    }
    size_t needed = (size_t)buf_w * (size_t)buf_h;
    if (out_alpha_len < needed) {
        return BMT_ERR_INVALID;
    }
    if (rect_w == 0 || rect_h == 0) {
        return BMT_ERR_INVALID;
    }
    if (clear_first != 0) {
        memset(out_alpha, 0, needed);
    }
    if (out_metrics != NULL && out_metrics_len >= 4) {
        out_metrics[0] = 0.0f;
        out_metrics[1] = 0.0f;
        out_metrics[2] = font_size_pt;
        out_metrics[3] = 0.0f;
    }
    if (text == NULL || text_len == 0) {
        return BMT_OK;
    }

    @autoreleasepool {
        NSString *fontStr = (font_name != NULL && font_name_len > 0)
            ? [[NSString alloc] initWithBytes:font_name length:font_name_len encoding:NSUTF8StringEncoding]
            : @"HelveticaNeue-Bold";
        NSString *textStr = [[NSString alloc] initWithBytes:text length:text_len encoding:NSUTF8StringEncoding];
        if (textStr == nil || [textStr length] == 0) {
            return BMT_OK;
        }

        CGFloat eff_size = (CGFloat)(font_size_pt > 4.0f ? font_size_pt : 4.0f);
        float eff_track = tracking_pt;
        NSArray<NSString *> *lines = bmt_split_lines(textStr);
        NSUInteger n_lines = [lines count];
        if (n_lines > 32) {
            n_lines = 32;
            lines = [lines subarrayWithRange:NSMakeRange(0, n_lines)];
        }

        CTLineRef ct_lines[32];
        CGRect bounds[32];
        memset(ct_lines, 0, sizeof(ct_lines));

        CTFontRef font = bmt_resolve_font(fontStr, eff_size);
        CGFloat leading = eff_size * 1.12;
        CGFloat max_w = 0.0, min_y = 0.0, max_y = 0.0;
        bmt_measure_lines(lines, font, eff_track, leading, ct_lines, bounds, &max_w, &min_y, &max_y);

        CGFloat block_h = max_y - min_y;
        CGFloat avail_w = (CGFloat)rect_w * 0.88;
        CGFloat avail_h = (CGFloat)rect_h * 0.82;
        CGFloat scale = 1.0;
        if (max_w > avail_w && max_w > 1.0) {
            CGFloat sw = avail_w / max_w;
            if (sw < scale) scale = sw;
        }
        if (block_h > avail_h && block_h > 1.0) {
            CGFloat sh = avail_h / block_h;
            if (sh < scale) scale = sh;
        }

        if (scale < 0.995) {
            for (NSUInteger i = 0; i < n_lines; i++) {
                if (ct_lines[i] != NULL) CFRelease(ct_lines[i]);
                ct_lines[i] = NULL;
            }
            CFRelease(font);

            eff_size = eff_size * scale;
            if (eff_size < 4.0) eff_size = 4.0;
            eff_track = tracking_pt * (float)scale;
            leading = eff_size * 1.12;
            font = bmt_resolve_font(fontStr, eff_size);
            bmt_measure_lines(lines, font, eff_track, leading, ct_lines, bounds, &max_w, &min_y, &max_y);
            block_h = max_y - min_y;
        }

        CGColorSpaceRef graySpace = CGColorSpaceCreateDeviceGray();
        CGContextRef ctx = CGBitmapContextCreate(
            out_alpha,
            buf_w,
            buf_h,
            8,
            buf_w,
            graySpace,
            (CGBitmapInfo)kCGImageAlphaNone
        );
        CGColorSpaceRelease(graySpace);

        if (ctx == NULL) {
            for (NSUInteger i = 0; i < n_lines; i++) {
                if (ct_lines[i] != NULL) CFRelease(ct_lines[i]);
            }
            CFRelease(font);
            return BMT_ERR_CONTEXT;
        }

        CGContextSetAllowsAntialiasing(ctx, true);
        CGContextSetShouldAntialias(ctx, true);
        CGContextSetAllowsFontSmoothing(ctx, false);
        CGContextSetShouldSmoothFonts(ctx, false);
        CGContextSetAllowsFontSubpixelPositioning(ctx, true);
        CGContextSetShouldSubpixelPositionFonts(ctx, true);
        CGContextSetAllowsFontSubpixelQuantization(ctx, false);
        CGContextSetShouldSubpixelQuantizeFonts(ctx, false);
        CGContextSetTextDrawingMode(ctx, kCGTextFill);
        CGContextSetGrayFillColor(ctx, 1.0, 1.0);
        if (clear_first == 0) {
            CGContextSetBlendMode(ctx, kCGBlendModeLighten);
        }

        CGFloat cg_rect_bottom = (CGFloat)buf_h - (CGFloat)(rect_y + (int32_t)rect_h);
        CGRect clipRect = CGRectMake((CGFloat)rect_x, cg_rect_bottom, (CGFloat)rect_w, (CGFloat)rect_h);
        CGContextClipToRect(ctx, clipRect);

        CGFloat cg_center_y = cg_rect_bottom + (CGFloat)rect_h * 0.5;
        CGFloat base_y0 = cg_center_y - 0.5 * (min_y + max_y);

        for (NSUInteger i = 0; i < n_lines; i++) {
            CGRect gb = bounds[i];
            CGFloat pen_x = (CGFloat)rect_x;
            if (align == BMT_ALIGN_CENTER) {
                pen_x = (CGFloat)rect_x + (CGFloat)rect_w * 0.5 - (gb.origin.x + gb.size.width * 0.5);
            } else if (align == BMT_ALIGN_RIGHT) {
                pen_x = (CGFloat)rect_x + (CGFloat)rect_w * 0.94 - (gb.origin.x + gb.size.width);
            } else {
                pen_x = (CGFloat)rect_x + (CGFloat)rect_w * 0.06 - gb.origin.x;
            }
            CGFloat pen_y = base_y0 - (CGFloat)i * leading;
            CGContextSetTextMatrix(ctx, CGAffineTransformIdentity);
            CGContextSetTextPosition(ctx, pen_x, pen_y);
            CTLineDraw(ct_lines[i], ctx);
        }

        CGContextFlush(ctx);
        CGContextRelease(ctx);

        for (NSUInteger i = 0; i < n_lines; i++) {
            if (ct_lines[i] != NULL) CFRelease(ct_lines[i]);
        }
        CFRelease(font);

        if (out_metrics != NULL && out_metrics_len >= 4) {
            int32_t x0 = rect_x < 0 ? 0 : rect_x;
            int32_t y0 = rect_y < 0 ? 0 : rect_y;
            int32_t x1 = rect_x + (int32_t)rect_w;
            int32_t y1 = rect_y + (int32_t)rect_h;
            if (x1 > (int32_t)buf_w) x1 = (int32_t)buf_w;
            if (y1 > (int32_t)buf_h) y1 = (int32_t)buf_h;
            size_t lit = 0;
            size_t total = 0;
            for (int32_t y = y0; y < y1; y++) {
                const uint8_t *row = out_alpha + (size_t)y * (size_t)buf_w;
                for (int32_t x = x0; x < x1; x++) {
                    total++;
                    if (row[x] > 8) lit++;
                }
            }
            out_metrics[0] = (float)max_w;
            out_metrics[1] = (float)block_h;
            out_metrics[2] = (float)eff_size;
            out_metrics[3] = total > 0 ? ((float)lit / (float)total) : 0.0f;
        }
    }

    return BMT_OK;
}
