use std::env;
use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};

use bloodmagic_gpui::{
    abi_version, BloodSurface, Modifiers, PointerKind, ThemeId, WidgetKind,
};

const COMP_W: u32 = 2560;
const COMP_H: u32 = 1440;
const TILE_W: u32 = 620;
const TILE_H: u32 = 378;
const WIDE_W: u32 = 1256;
const FRAMES: usize = 20;

fn luma_stddev(bgra: &[u8], width: u32, height: u32) -> f64 {
    let mut sum = 0.0f64;
    let mut sum_sq = 0.0f64;
    let mut count = 0u64;
    let row_bytes = (width as usize) * 4;
    for y in (0..height as usize).step_by(2) {
        let row = &bgra[y * row_bytes..(y + 1) * row_bytes];
        for px in row.chunks(4).step_by(2) {
            let luma = 0.114 * f64::from(px[0])
                + 0.587 * f64::from(px[1])
                + 0.299 * f64::from(px[2]);
            sum += luma;
            sum_sq += luma * luma;
            count += 1;
        }
    }
    let n = count as f64;
    let mean = sum / n;
    (sum_sq / n - mean * mean).max(0.0).sqrt()
}

fn fill_rect(dst: &mut [u8], dst_w: u32, x: u32, y: u32, w: u32, h: u32, bgra: [u8; 4]) {
    let stride = (dst_w as usize) * 4;
    for row_y in y..(y + h).min(COMP_H) {
        let off = (row_y as usize) * stride + (x as usize) * 4;
        let end = (off + (w as usize) * 4).min((row_y as usize + 1) * stride);
        for px in dst[off..end].chunks_mut(4) {
            px.copy_from_slice(&bgra);
        }
    }
}

fn stroke_rect(dst: &mut [u8], dst_w: u32, x: u32, y: u32, w: u32, h: u32, bgra: [u8; 4]) {
    fill_rect(dst, dst_w, x, y, w, 1, bgra);
    fill_rect(dst, dst_w, x, y + h - 1, w, 1, bgra);
    fill_rect(dst, dst_w, x, y, 1, h, bgra);
    fill_rect(dst, dst_w, x + w - 1, y, 1, h, bgra);
}

fn blit_tile(
    dst: &mut [u8],
    dst_w: u32,
    tile_bgra: &[u8],
    tile_w: u32,
    tile_h: u32,
    ox: u32,
    oy: u32,
) {
    let dst_stride = (dst_w as usize) * 4;
    let src_stride = (tile_w as usize) * 4;
    for y in 0..tile_h as usize {
        let d_off = (oy as usize + y) * dst_stride + (ox as usize) * 4;
        let s_off = y * src_stride;
        dst[d_off..d_off + src_stride].copy_from_slice(&tile_bgra[s_off..s_off + src_stride]);
    }
}

fn glyph_5x7(c: char) -> [u8; 7] {
    match c.to_ascii_uppercase() {
        'A' => [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
        'B' => [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
        'C' => [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
        'D' => [0b11100, 0b10010, 0b10001, 0b10001, 0b10001, 0b10010, 0b11100],
        'E' => [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
        'F' => [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
        'G' => [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
        'H' => [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
        'I' => [0b01110, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
        'J' => [0b00111, 0b00010, 0b00010, 0b00010, 0b10010, 0b10010, 0b01100],
        'K' => [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
        'L' => [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
        'M' => [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
        'N' => [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
        'O' => [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
        'P' => [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
        'Q' => [0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101],
        'R' => [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
        'S' => [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
        'T' => [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
        'U' => [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
        'V' => [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
        'W' => [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
        'X' => [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
        'Y' => [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
        'Z' => [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111],
        '0' => [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
        '1' => [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
        '2' => [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
        '3' => [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
        '4' => [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
        '5' => [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
        '6' => [0b01110, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b01110],
        '7' => [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
        '8' => [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
        '9' => [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100],
        ':' => [0b00000, 0b00100, 0b00100, 0b00000, 0b00100, 0b00100, 0b00000],
        '-' => [0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000],
        '_' => [0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b11111],
        '.' => [0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b01100, 0b01100],
        '/' => [0b00001, 0b00010, 0b00010, 0b00100, 0b01000, 0b01000, 0b10000],
        '#' => [0b01010, 0b11111, 0b01010, 0b01010, 0b11111, 0b01010, 0b00000],
        '(' => [0b00010, 0b00100, 0b01000, 0b01000, 0b01000, 0b00100, 0b00010],
        ')' => [0b01000, 0b00100, 0b00010, 0b00010, 0b00010, 0b00100, 0b01000],
        '|' => [0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
        _ => [0; 7],
    }
}

fn draw_text(dst: &mut [u8], dst_w: u32, x: u32, y: u32, s: &str, scale: u32, bgra: [u8; 4]) {
    let mut cx = x;
    for ch in s.chars() {
        let g = glyph_5x7(ch);
        for (ry, bits) in g.iter().enumerate() {
            for rx in 0..5u32 {
                if (bits >> (4 - rx)) & 1 == 1 {
                    fill_rect(
                        dst,
                        dst_w,
                        cx + rx * scale,
                        y + (ry as u32) * scale,
                        scale,
                        scale,
                        bgra,
                    );
                }
            }
        }
        cx += 6 * scale;
    }
}

fn encode_png_via_ffmpeg(bgra: &[u8], w: u32, h: u32, out_path: &PathBuf) {
    if let Some(parent) = out_path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent).expect("create output dir");
        }
    }
    let size_arg = format!("{w}x{h}");
    let mut child = Command::new("ffmpeg")
        .args([
            "-y",
            "-loglevel",
            "error",
            "-f",
            "rawvideo",
            "-pixel_format",
            "bgra",
            "-video_size",
            &size_arg,
            "-i",
            "-",
            "-frames:v",
            "1",
        ])
        .arg(out_path)
        .stdin(Stdio::piped())
        .spawn()
        .expect("spawn ffmpeg");
    child
        .stdin
        .as_mut()
        .expect("ffmpeg stdin")
        .write_all(bgra)
        .expect("write raw bgra");
    let status = child.wait().expect("wait ffmpeg");
    assert!(status.success(), "ffmpeg failed with status {status}");
}

fn render_tile(kind: WidgetKind, w: u32, h: u32, theme: ThemeId) -> (Vec<u8>, u32, u32, f64, u32) {
    let mut surface = BloodSurface::new(kind, w, h, 1.0).expect("create widget surface");
    surface.set_theme(theme).expect("set_theme");
    let info = surface.iosurface_info().expect("iosurface_info");
    assert_ne!(info.iosurface_id, 0);
    assert!(!info.mtl_texture_ptr.is_null());
    assert!(info.iosurface_bytes_per_row >= w * 4);

    let _ = surface.step_and_render(16.6667).expect("warmup");
    let mut sum_us = 0u64;
    let mut last_bgra = Vec::new();
    for frame in 0..FRAMES {
        let t = frame as f32 / FRAMES as f32;
        let (x, y) = if kind == WidgetKind::NodeGraph {
            (0.46 + t * 0.08, 0.22 + 0.05 * t)
        } else {
            (0.25 + 0.5 * t, 0.35 + 0.3 * (t * std::f32::consts::PI).sin())
        };
        let px = w as f32 * x;
        let py = h as f32 * y;
        let ptr_kind = match frame {
            4 => PointerKind::Down,
            14 => PointerKind::Up,
            _ => PointerKind::Move,
        };
        surface
            .pointer(ptr_kind, px, py, Modifiers::NONE)
            .expect("pointer");
        let snap = surface.step_and_render(16.6667).expect("step_and_render");
        assert_eq!(snap.heap_allocs(), 0, "{} allocated on steady frame", kind.name());
        sum_us += u64::from(snap.gpu_us());
        if frame + 1 == FRAMES {
            last_bgra = snap.to_bgra_tight_vec();
        }
    }
    let avg_us = (sum_us as f64 / FRAMES as f64).round() as u32;
    let sd = luma_stddev(&last_bgra, w, h);
    assert!(
        sd > 2.0,
        "{} tile appears blank (luma stddev={sd:.2})",
        kind.name()
    );
    (last_bgra, avg_us, info.iosurface_id, sd, info.iosurface_bytes_per_row)
}

fn main() {
    let out_path = env::var("BLOODMAGIC_PREVIEW_OUT")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .or_else(|| env::args().nth(1))
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(format!("bm-cabi-v{}-10widgets-proof.png", abi_version())));

    println!("bm_cabi ABI v{}", abi_version());
    println!(
        "{:<16} {:>7} {:>9} {:>10} {:>10} {:>8}",
        "Widget", "Avg(us)", "IOSurface", "Bytes/Row", "LumaSD", "Allocs"
    );

    let bg = [0x07, 0x06, 0x05, 0xFF];
    let card_hdr = [0x12, 0x10, 0x0E, 0xFF];
    let border = [0x39, 0x35, 0x30, 0xFF];
    let text_hi = [0xEB, 0xF2, 0xF3, 0xFF];
    let text_muted = [0xAA, 0xA7, 0x9D, 0xFF];
    let accent = [0x3D, 0x71, 0xFF, 0xFF];

    let mut comp = vec![0u8; (COMP_W as usize) * (COMP_H as usize) * 4];
    for px in comp.chunks_mut(4) {
        px.copy_from_slice(&bg);
    }

    fill_rect(&mut comp, COMP_W, 16, 24, 4, 48, accent);
    draw_text(
        &mut comp,
        COMP_W,
        38,
        24,
        &format!("BLOODMAGIC    /    METAL WIDGETS    /    C ABI V{}", abi_version()),
        3,
        text_hi,
    );
    draw_text(
        &mut comp,
        COMP_W,
        38,
        58,
        "INDUSTRIAL    /    10 WIDGETS    /    11 SURFACES",
        2,
        text_muted,
    );

    let slots: [(WidgetKind, u32, u32, u32, ThemeId); 11] = [
        (WidgetKind::Charts, 16, 102, TILE_W, ThemeId::Industrial),
        (WidgetKind::NodeGraph, 652, 102, TILE_W, ThemeId::Industrial),
        (WidgetKind::Optics, 1288, 102, TILE_W, ThemeId::Industrial),
        (WidgetKind::Dock, 1924, 102, TILE_W, ThemeId::Industrial),
        (WidgetKind::Timeline, 16, 528, TILE_W, ThemeId::Industrial),
        (WidgetKind::DevTools, 652, 528, TILE_W, ThemeId::Industrial),
        (WidgetKind::CanvasPro, 1288, 528, TILE_W, ThemeId::Industrial),
        (WidgetKind::Markdown, 1924, 528, TILE_W, ThemeId::Industrial),
        (WidgetKind::Tree, 16, 954, TILE_W, ThemeId::Industrial),
        (WidgetKind::EffectsSummary, 652, 954, TILE_W, ThemeId::Industrial),
        (WidgetKind::Dock, 1288, 954, WIDE_W, ThemeId::Industrial),
    ];

    for (idx, (kind, ox, oy, w, theme)) in slots.into_iter().enumerate() {
        let (buf, avg_us, surf_id, sd, bpr) = render_tile(kind, w, TILE_H, theme);
        let name = match kind {
            WidgetKind::Dock if idx == 10 => "Dock wide",
            WidgetKind::Dock => "Dock narrow",
            WidgetKind::EffectsSummary => "Effects",
            _ => kind.name(),
        };
        let label = format!("{:02}   /   {name}", idx + 1);
        println!(
            "{:<16} {:>7} {:>9} {:>10} {:>10.2} {:>8}",
            if idx == 10 { "Dock(Wide)" } else { kind.name() },
            avg_us,
            surf_id,
            bpr,
            sd,
            0
        );
        fill_rect(&mut comp, COMP_W, ox, oy, w, 32, card_hdr);
        draw_text(&mut comp, COMP_W, ox + 12, oy + 9, &label, 2, text_hi);
        draw_text(&mut comp, COMP_W, ox + w - 132, oy + 9, &format!("GPU {avg_us} US"), 2, text_muted);
        blit_tile(&mut comp, COMP_W, &buf, w, TILE_H, ox, oy + 32);
        stroke_rect(&mut comp, COMP_W, ox, oy, w, TILE_H + 32, border);
    }

    draw_text(
        &mut comp,
        COMP_W,
        24,
        1394,
        "20 FRAMES PER SURFACE    /    0 STEADY-STATE BLOOD HEAP ALLOCS",
        2,
        text_muted,
    );

    encode_png_via_ffmpeg(&comp, COMP_W, COMP_H, &out_path);
    println!(
        "10-widget contact sheet ({}x{}) saved to {}",
        COMP_W,
        COMP_H,
        out_path.display()
    );
}
