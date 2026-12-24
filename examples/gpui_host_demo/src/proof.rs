use std::path::Path;

use bloodmagic_gpui::{
    abi_version, HeadlessHost, Modifiers, PointerKind, SignalBinding, SignalId, SurfaceHost,
    WidgetKind,
};
use image::{ImageBuffer, Rgba, RgbaImage};

use crate::theme::{
    format_telemetry, HostPalette, HostThemeId, CHROME_PAD, HEADER_HEIGHT, PANE_GAP,
    STATUS_HEIGHT, TOOLBAR_HEIGHT,
};

pub const PROOF_W: u32 = 2560;
pub const PROOF_H: u32 = 1440;
const SCALE: f32 = 2.0;
const WARMUP_FRAMES: usize = 2;
const MEASURED_FRAMES: usize = 16;

#[derive(Debug, Clone)]
pub struct WidgetProofCapture {
    pub kind: WidgetKind,
    pub theme: HostThemeId,
    pub width: u32,
    pub height: u32,
    pub min_us: u32,
    pub avg_us: f64,
    pub max_us: u32,
    pub max_allocs: u64,
    pub iosurface_id: u32,
    pub zero_copy: bool,
    pub param_scalar: i64,
    pub dirty_epoch: i64,
    pub selected_index: i64,
    pub derived_summary: i64,
    pub signal_events: usize,
    pub rgba: Vec<u8>,
}

fn luma_stddev(rgba: &[u8]) -> f64 {
    let mut sum = 0.0f64;
    let mut sum_sq = 0.0f64;
    let mut count = 0u64;
    for px in rgba.chunks(4).step_by(4) {
        let luma = 0.299 * f64::from(px[0]) + 0.587 * f64::from(px[1]) + 0.114 * f64::from(px[2]);
        sum += luma;
        sum_sq += luma * luma;
        count += 1;
    }
    if count == 0 {
        return 0.0;
    }
    let n = count as f64;
    let mean = sum / n;
    (sum_sq / n - mean * mean).max(0.0).sqrt()
}

pub fn capture_widget(
    kind: WidgetKind,
    theme: HostThemeId,
    phys_w: u32,
    phys_h: u32,
) -> Result<WidgetProofCapture, String> {
    let logical_w = phys_w as f32 / SCALE;
    let logical_h = phys_h as f32 / SCALE;
    let mut host = HeadlessHost::new(kind, logical_w, logical_h, SCALE)
        .map_err(|e| format!("create {kind:?}: {e}"))?;
    let zero_copy = host
        .surface()
        .zero_copy_active()
        .map_err(|e| format!("zero_copy_active {kind:?}: {e}"))?;
    host.surface_mut()
        .set_theme(theme.to_bm_theme())
        .map_err(|e| format!("set_theme {kind:?}: {e}"))?;
    let mut binding = SignalBinding::from_surface(host.surface())
        .map_err(|e| format!("signal_binding {kind:?}: {e}"))?;
    let target_param = 100 + (kind.as_raw() as i64) * 5;
    binding
        .push_host(host.surface_mut(), SignalId::ParamScalar, target_param)
        .map_err(|e| format!("push param signal {kind:?}: {e}"))?;

    for _ in 0..WARMUP_FRAMES {
        host.render_frame(16.6667, |_| ())
            .map_err(|e| format!("warmup {kind:?}: {e}"))?;
    }

    let mut min_us = u32::MAX;
    let mut max_us = 0u32;
    let mut sum_us = 0u64;
    let mut max_allocs = 0u64;
    let mut iosurface_id = 0u32;
    let mut last_rgba = Vec::new();
    let mut signal_events = 0usize;

    for frame in 0..MEASURED_FRAMES {
        let t = frame as f32 / MEASURED_FRAMES as f32;
        let lx = logical_w * (0.22 + 0.56 * t);
        let ly = logical_h * (0.30 + 0.38 * (t * std::f32::consts::PI).sin());
        let pkind = match frame {
            4 => PointerKind::Down,
            12 => PointerKind::Up,
            _ => PointerKind::Move,
        };
        host.dispatch_logical_pointer(pkind, lx, ly, Modifiers::NONE)
            .map_err(|e| format!("pointer {kind:?}: {e}"))?;
        if frame % 5 == 0 {
            host.dispatch_scroll(1.5, -2.0)
                .map_err(|e| format!("scroll {kind:?}: {e}"))?;
        }
        if frame == 8 {
            host.dispatch_key(u32::from(b' '), Modifiers::NONE)
                .map_err(|e| format!("key {kind:?}: {e}"))?;
        }

        let is_last = frame + 1 == MEASURED_FRAMES;
        let (gpu_us, allocs, surf_id, frame_rgba) = host
            .render_frame(16.6667, |snap| {
                let bytes = if is_last {
                    snap.to_rgba_vec()
                } else {
                    Vec::new()
                };
                (snap.gpu_us(), snap.heap_allocs(), snap.iosurface_id(), bytes)
            })
            .map_err(|e| format!("render {kind:?}: {e}"))?;

        min_us = min_us.min(gpu_us);
        max_us = max_us.max(gpu_us);
        sum_us += u64::from(gpu_us);
        max_allocs = max_allocs.max(allocs);
        iosurface_id = surf_id;
        if is_last {
            last_rgba = frame_rgba;
        }
        signal_events += binding
            .pull_events(host.surface_mut())
            .map_err(|e| format!("poll signals {kind:?}: {e}"))?
            .len();
    }

    let theme_v = binding.value(SignalId::ThemeId);
    let param_scalar = binding.value(SignalId::ParamScalar);
    let dirty_epoch = binding.value(SignalId::DirtyEpoch);
    let selected_index = binding.value(SignalId::SelectedIndex);
    let derived_summary = binding.value(SignalId::DerivedSummary);
    let expected_derived = theme_v * 1000 + param_scalar + dirty_epoch + selected_index;
    if derived_summary != expected_derived {
        return Err(format!(
            "{} derived signal mismatch: expected {expected_derived}, got {derived_summary}",
            kind.name()
        ));
    }

    if max_allocs != 0 {
        return Err(format!(
            "{} reported {max_allocs} steady-state heap allocs (expected 0)",
            kind.name()
        ));
    }
    let sd = luma_stddev(&last_rgba);
    if sd <= 2.0 {
        return Err(format!(
            "{} rendered blank frame (luma stddev {sd:.2})",
            kind.name()
        ));
    }

    Ok(WidgetProofCapture {
        kind,
        theme,
        width: phys_w,
        height: phys_h,
        min_us,
        avg_us: sum_us as f64 / MEASURED_FRAMES as f64,
        max_us,
        max_allocs,
        iosurface_id,
        zero_copy,
        param_scalar,
        dirty_epoch,
        selected_index,
        derived_summary,
        signal_events,
        rgba: last_rgba,
    })
}

#[inline]
fn blend_px(dst: &mut [u8], src: [u8; 4]) {
    let sa = src[3] as u32;
    if sa == 0 {
        return;
    }
    if sa == 255 {
        dst.copy_from_slice(&src);
        return;
    }
    let inv = 255 - sa;
    dst[0] = ((src[0] as u32 * sa + dst[0] as u32 * inv + 127) / 255) as u8;
    dst[1] = ((src[1] as u32 * sa + dst[1] as u32 * inv + 127) / 255) as u8;
    dst[2] = ((src[2] as u32 * sa + dst[2] as u32 * inv + 127) / 255) as u8;
    dst[3] = ((sa * 255 + dst[3] as u32 * inv + 127) / 255) as u8;
}

fn fill_rect(img: &mut RgbaImage, x: i32, y: i32, w: i32, h: i32, color: [u8; 4]) {
    let x0 = x.max(0) as u32;
    let y0 = y.max(0) as u32;
    let x1 = (x + w).min(img.width() as i32).max(0) as u32;
    let y1 = (y + h).min(img.height() as i32).max(0) as u32;
    let stride = img.width() as usize * 4;
    let buf: &mut [u8] = img.as_mut();
    for py in y0..y1 {
        let row = py as usize * stride;
        for px in x0..x1 {
            let off = row + px as usize * 4;
            blend_px(&mut buf[off..off + 4], color);
        }
    }
}

#[cfg(target_os = "macos")]
mod text {
    use core_foundation::attributed_string::CFMutableAttributedString;
    use core_foundation::base::{CFIndex, CFRange, TCFType};
    use core_foundation::boolean::CFBoolean;
    use core_foundation::string::CFString;
    use core_graphics::base::{kCGBitmapByteOrder32Big, kCGImageAlphaPremultipliedLast};
    use core_graphics::color_space::CGColorSpace;
    use core_graphics::context::CGContext;
    use core_graphics::geometry::CGAffineTransform;
    use core_text::font::{new_from_buffer, new_from_name, CTFont};
    use core_text::line::CTLine;
    use core_text::string_attributes::{
        kCTFontAttributeName, kCTForegroundColorFromContextAttributeName,
    };
    use image::RgbaImage;

    pub struct TextSurface {
        ctx: CGContext,
        width: usize,
        fonts: Vec<(&'static str, CTFont)>,
        height: usize,
    }

    impl TextSurface {
        pub fn new(width: u32, height: u32) -> Self {
            let cs = CGColorSpace::create_device_rgb();
            let bitmap_info = kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big;
            let ctx = CGContext::create_bitmap_context(
                None,
                width as usize,
                height as usize,
                8,
                width as usize * 4,
                &cs,
                bitmap_info,
            );
            ctx.set_allows_antialiasing(true);
            ctx.set_should_smooth_fonts(false);
            ctx.set_text_matrix(&CGAffineTransform::new(1.0, 0.0, 0.0, 1.0, 0.0, 0.0));
            Self {
                ctx,
                fonts: [
                    (super::FONT_BOLD, crate::theme::FONT_HEADING),
                    (super::FONT_UI, crate::theme::FONT_INTERFACE),
                    (super::FONT_MONO, crate::theme::FONT_READOUT),
                ]
                .into_iter()
                .filter_map(|(name, bytes)| new_from_buffer(bytes).ok().map(|face| (name, face)))
                .collect(),
                width: width as usize,
                height: height as usize,
            }
        }

        fn make_line(&self, text: &str, font_name: &str, size_px: f64) -> CTLine {
            let font = self.fonts.iter().find(|(name, _)| *name == font_name)
                .map(|(_, font)| font.clone_with_font_size(size_px))
                .unwrap_or_else(|| new_from_name("HelveticaNeue", size_px).expect("system font"));
            let cf_str = CFString::new(text);
            let mut attr = CFMutableAttributedString::new();
            attr.replace_str(&cf_str, CFRange::init(0, 0));
            let range = CFRange::init(0, attr.char_len() as CFIndex);
            unsafe {
                attr.set_attribute(range, kCTFontAttributeName, &font);
                attr.set_attribute(
                    range,
                    kCTForegroundColorFromContextAttributeName,
                    &CFBoolean::true_value(),
                );
            }
            CTLine::new_with_attributed_string(attr.as_concrete_TypeRef())
        }

        pub fn measure(&self, text: &str, font_name: &str, size_px: f64) -> f64 {
            self.make_line(text, font_name, size_px)
                .get_typographic_bounds()
                .width
        }

        pub fn draw(
            &mut self,
            text: &str,
            x: f64,
            baseline_from_top: f64,
            font_name: &str,
            size_px: f64,
            color: [u8; 4],
        ) {
            let line = self.make_line(text, font_name, size_px);
            self.ctx.set_rgb_fill_color(
                color[0] as f64 / 255.0,
                color[1] as f64 / 255.0,
                color[2] as f64 / 255.0,
                color[3] as f64 / 255.0,
            );
            let y = self.height as f64 - baseline_from_top;
            self.ctx.set_text_position(x, y);
            line.draw(&self.ctx);
        }

        pub fn composite_onto(&mut self, dst: &mut RgbaImage) {
            let src = self.ctx.data();
            let dst_buf: &mut [u8] = dst.as_mut();
            let len = (self.width * self.height * 4).min(src.len()).min(dst_buf.len());
            for i in (0..len).step_by(4) {
                let sa = src[i + 3] as u32;
                if sa == 0 {
                    continue;
                }
                let inv = 255 - sa;
                dst_buf[i] = (src[i] as u32 + (dst_buf[i] as u32 * inv + 127) / 255).min(255) as u8;
                dst_buf[i + 1] =
                    (src[i + 1] as u32 + (dst_buf[i + 1] as u32 * inv + 127) / 255).min(255) as u8;
                dst_buf[i + 2] =
                    (src[i + 2] as u32 + (dst_buf[i + 2] as u32 * inv + 127) / 255).min(255) as u8;
                dst_buf[i + 3] = 255;
            }
        }
    }
}

#[cfg(not(target_os = "macos"))]
mod text {
    use image::RgbaImage;

    pub struct TextSurface;

    impl TextSurface {
        pub fn new(_w: u32, _h: u32) -> Self {
            Self
        }
        pub fn measure(&self, text: &str, _font: &str, size_px: f64) -> f64 {
            text.len() as f64 * size_px * 0.56
        }
        pub fn draw(&mut self, _t: &str, _x: f64, _y: f64, _f: &str, _s: f64, _c: [u8; 4]) {}
        pub fn composite_onto(&mut self, _dst: &mut RgbaImage) {}
    }
}

const FONT_UI: &str = "Inter";
const FONT_BOLD: &str = "IBM Plex Sans Condensed";
const FONT_MONO: &str = "JetBrains Mono";

pub fn generate_proof_png(out_path: &Path) -> Result<Vec<WidgetProofCapture>, String> {
    let active_theme = HostThemeId::Industrial;
    let pal = active_theme.palette();
    let s = SCALE as i32;

    let header_h = (HEADER_HEIGHT * SCALE) as i32;
    let toolbar_h = (TOOLBAR_HEIGHT * SCALE) as i32;
    let status_h = (STATUS_HEIGHT * SCALE) as i32;
    let pad = (CHROME_PAD * SCALE) as i32;
    let gap = (PANE_GAP * SCALE) as i32;

    let body_y = header_h + toolbar_h + pad;
    let body_h = PROOF_H as i32 - body_y - status_h - pad;
    let body_w = PROOF_W as i32 - pad * 2;

    let row_h = (body_h - gap * 2) / 3;
    let row_h_last = body_h - gap * 2 - row_h * 2;
    let w3 = (body_w - gap * 2) / 3;
    let w3_r = body_w - gap * 2 - w3 * 2;
    let w4 = (body_w - gap * 3) / 4;
    let w4_r = body_w - gap * 3 - w4 * 3;

    let y0 = body_y;
    let y1 = body_y + row_h + gap;
    let y2 = body_y + (row_h + gap) * 2;

    let inner_inset = 1;
    let caption = 21 * s;
    let pane_specs = [
        (WidgetKind::Charts, active_theme, pad, y0, w3, row_h, true),
        (WidgetKind::NodeGraph, active_theme, pad + w3 + gap, y0, w3, row_h, false),
        (WidgetKind::Optics, active_theme, pad + (w3 + gap) * 2, y0, w3_r, row_h, false),
        (WidgetKind::Dock, active_theme, pad, y1, w3, row_h, false),
        (WidgetKind::Timeline, active_theme, pad + w3 + gap, y1, w3, row_h, false),
        (WidgetKind::DevTools, active_theme, pad + (w3 + gap) * 2, y1, w3_r, row_h, false),
        (WidgetKind::CanvasPro, active_theme, pad, y2, w4, row_h_last, false),
        (WidgetKind::Markdown, active_theme, pad + w4 + gap, y2, w4, row_h_last, false),
        (WidgetKind::Tree, active_theme, pad + (w4 + gap) * 2, y2, w4, row_h_last, false),
        (WidgetKind::EffectsSummary, active_theme, pad + (w4 + gap) * 3, y2, w4_r, row_h_last, false),
    ];

    let mut captures = Vec::with_capacity(WidgetKind::ALL.len());
    for (kind, th, _, _, pw, ph, _) in pane_specs {
        let cap_w = (pw - inner_inset * 2) as u32;
        let cap_h = (ph - caption - inner_inset * 2) as u32;
        captures.push(capture_widget(kind, th, cap_w, cap_h)?);
    }

    let bg = HostPalette::rgba_u8(pal.bg_canvas, 255);
    let mut canvas: RgbaImage = ImageBuffer::from_pixel(PROOF_W, PROOF_H, Rgba(bg));
    let mut overlay = text::TextSurface::new(PROOF_W, PROOF_H);

    let chrome = HostPalette::rgba_u8(pal.bg_chrome, 255);
    let panel = HostPalette::rgba_u8(pal.bg_panel, 255);
    let border = HostPalette::rgba_u8(pal.border, 255);
    let fg = HostPalette::rgba_u8(pal.text_primary, 255);
    let muted = HostPalette::rgba_u8(pal.text_muted, 255);
    let accent = HostPalette::rgba_u8(pal.accent, 255);
    let ok = HostPalette::rgba_u8(pal.ok, 255);

    // Header bar
    fill_rect(&mut canvas, 0, 0, PROOF_W as i32, header_h, chrome);
    fill_rect(&mut canvas, 0, header_h - 2, PROOF_W as i32, 2, border);
    // Two strokes echo the native studio mark.
    for y in 0..32 {
        let x = pad + (31 - y) * 2 / 5;
        fill_rect(&mut canvas, x, header_h / 2 - 16 + y, 10, 1, fg);
        fill_rect(&mut canvas, x + 16, header_h / 2 - 16 + y, 10, 1, fg);
    }
    let title_x = (pad + 60) as f64;
    let title = "BLOODMAGIC HOST";
    overlay.draw(title, title_x, 58.0, FONT_BOLD, 34.0, fg);
    let subtitle = format!("GPUI 0.2   /   C ABI v{}   /   10 METAL WIDGETS", abi_version());
    let sub_x = title_x + overlay.measure(title, FONT_BOLD, 34.0) + 40.0;
    overlay.draw(&subtitle, sub_x, 54.0, FONT_MONO, 18.0, muted);

    let total_avg_us: f64 = captures.iter().map(|c| c.avg_us).sum::<f64>() / captures.len() as f64;
    let hero = &captures[0];
    let telemetry_text = format_telemetry(
        total_avg_us.round() as u32,
        captures.iter().map(|c| c.max_allocs).sum(),
        hero.iosurface_id,
        SCALE,
    );
    let telemetry_tw = overlay.measure(&telemetry_text, FONT_MONO, 21.0);
    let telemetry_x = PROOF_W as f64 - pad as f64 - telemetry_tw;
    fill_rect(&mut canvas, telemetry_x as i32 - 26, header_h / 2 - 5, 10, 10, ok);
    overlay.draw(&telemetry_text, telemetry_x, 54.0, FONT_MONO, 21.0, fg);

    fill_rect(&mut canvas, 0, header_h, PROOF_W as i32, toolbar_h, panel);
    // Keep the selector strip in the same order as the live host.
    fill_rect(
        &mut canvas,
        0,
        header_h + toolbar_h - 2,
        PROOF_W as i32,
        2,
        border,
    );

    let mut tab_x = pad;
    let tab_h = 48;
    let tab_y = header_h + (toolbar_h - tab_h) / 2;
    for (idx, kind) in WidgetKind::ALL.into_iter().enumerate() {
        let short_name = match kind {
            WidgetKind::EffectsSummary => "Effects",
            _ => kind.name(),
        };
        let label = format!("{} {}", (idx + 1) % 10, short_name);
        let tw = overlay.measure(&label, FONT_UI, 18.0);
        let tab_w = tw as i32 + 34;
        let is_active = kind == WidgetKind::Charts;
        if is_active {
            fill_rect(&mut canvas, tab_x, header_h + toolbar_h - 4, tab_w, 3, accent);
        }
        overlay.draw(
            &label,
            (tab_x + 17) as f64,
            (tab_y + 31) as f64,
            if is_active { FONT_BOLD } else { FONT_UI },
            18.0,
            if is_active { fg } else { muted },
        );
        tab_x += tab_w + 10;
    }

    let mut rx = PROOF_W as i32 - pad;
    for th in HostThemeId::ALL.into_iter().rev() {
        let label = th.name();
        let tw = overlay.measure(label, FONT_UI, 21.0);
        let btn_w = tw as i32 + 32;
        rx -= btn_w;
        let is_active = th == active_theme;
        if is_active {
            fill_rect(&mut canvas, rx, header_h + toolbar_h - 4, btn_w, 3, accent);
        }
        overlay.draw(
            label, (rx + 16) as f64, (tab_y + 32) as f64,
            FONT_UI, 21.0, if is_active { fg } else { muted },
        );
        rx -= 12;
    }
    if rx < tab_x { return Err("Host selectors overlap".to_string()); }

    // Telemetry sits above each frame. Copy the entire live image verbatim.
    for (spec, cap) in pane_specs.into_iter().zip(captures.iter()) {
        let (kind, _, x, y, width, height, is_hero) = spec;
        fill_rect(&mut canvas, x, y, width, height, border);
        fill_rect(&mut canvas, x + 1, y + 1, width - 2, caption - 1, panel);
        if is_hero { fill_rect(&mut canvas, x, y, 4, caption, accent); }
        let label = match kind {
            WidgetKind::CanvasPro => "CANVAS PRO".to_string(),
            WidgetKind::EffectsSummary => "EFFECTS".to_string(),
            _ => kind.name().to_uppercase(),
        };
        overlay.draw(&label, (x + 16) as f64, (y + 29) as f64, FONT_BOLD, 22.0, fg);
        let timing = format!("{:.0} µs", cap.avg_us);
        let timing_x = (x + width - 16) as f64 - overlay.measure(&timing, FONT_MONO, 17.0);
        overlay.draw(&timing, timing_x, (y + 28) as f64, FONT_MONO, 17.0, muted);
        let frame = ImageBuffer::<Rgba<u8>, _>::from_raw(cap.width, cap.height, cap.rgba.as_slice())
            .ok_or_else(|| format!("Invalid {} frame length", kind.name()))?;
        image::imageops::replace(
            &mut canvas, &frame, i64::from(x + inner_inset), i64::from(y + caption + inner_inset),
        );
    }

    // Bottom status bar
    let status_y = PROOF_H as i32 - status_h;
    fill_rect(&mut canvas, 0, status_y, PROOF_W as i32, status_h, chrome);
    fill_rect(&mut canvas, 0, status_y, PROOF_W as i32, 2, border);
    let total_events: usize = captures.iter().map(|c| c.signal_events).sum();
    let zc_count = captures.iter().filter(|c| c.zero_copy).count();
    let left_status = format!(
        "SIGNALS    PARAM {}    EPOCH {}    SEL {}    SUM {}    /    {} EVENTS",
        hero.param_scalar, hero.dirty_epoch, hero.selected_index, hero.derived_summary, total_events
    );
    overlay.draw(
        &left_status,
        pad as f64,
        (status_y + 42) as f64,
        FONT_MONO,
        18.0,
        muted,
    );

    let right_status = format!(
        "{} WIDGETS    {} IOSURFACES    /    MEAN {total_avg_us:.1} µs", captures.len(), zc_count
    );
    let rsw = overlay.measure(&right_status, FONT_MONO, 18.0);
    overlay.draw(
        &right_status,
        PROOF_W as f64 - pad as f64 - rsw,
        (status_y + 42) as f64,
        FONT_MONO,
        18.0,
        accent,
    );

    overlay.composite_onto(&mut canvas);
    if let Some(parent) = out_path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("create output dir {}: {e}", parent.display()))?;
        }
    }
    canvas
        .save(out_path)
        .map_err(|e| format!("save PNG {}: {e}", out_path.display()))?;

    Ok(captures)
}
