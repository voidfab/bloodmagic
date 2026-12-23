use std::env;
use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};

use bloodmagic_gpui::{
    abi_version, BloodSurface, Modifiers, PointerKind, ThemeId, WidgetKind,
};

const TILE_W: u32 = 1280;
const TILE_H: u32 = 720;
const FRAMES: usize = 30;

fn luma_stddev(bgra: &[u8], width: u32, height: u32) -> f64 {
    let mut sum = 0.0f64;
    let mut sum_sq = 0.0f64;
    let mut count = 0u64;
    let row_bytes = (width as usize) * 4;
    for y in (0..height as usize).step_by(2) {
        let row = &bgra[y * row_bytes..(y + 1) * row_bytes];
        for px in row.chunks_exact(4).step_by(2) {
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

fn draw_crosshair_border(dst: &mut [u8], w: u32, h: u32) {
    let stride = (w as usize) * 4;
    let mid_x = (w / 2) as usize;
    let mid_y = (h / 2) as usize;
    let border: [u8; 4] = [0x44, 0x3A, 0x34, 0xFF];
    for y in 0..h as usize {
        for dx in [mid_x.saturating_sub(1), mid_x] {
            let off = y * stride + dx * 4;
            dst[off..off + 4].copy_from_slice(&border);
        }
    }
    for dy in [mid_y.saturating_sub(1), mid_y] {
        let row = &mut dst[dy * stride..(dy + 1) * stride];
        for px in row.chunks_exact_mut(4) {
            px.copy_from_slice(&border);
        }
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

fn main() {
    let out_path = env::var("BLOODMAGIC_PREVIEW_OUT")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .or_else(|| env::args().nth(1))
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("bloodmagic-rust-preview.png"));

    println!("bm_cabi ABI v{}", abi_version());
    println!(
        "{:<12} {:>8} {:>8} {:>8} {:>8} {:>10} {:>10}",
        "Widget", "Min(us)", "Avg(us)", "Max(us)", "Allocs", "IOSurface", "LumaSD"
    );

    let mut tiles: Vec<(WidgetKind, Vec<u8>)> = Vec::with_capacity(WidgetKind::ALL.len());

    for (idx, kind) in WidgetKind::ALL.into_iter().enumerate() {
        let mut surface =
            BloodSurface::new(kind, TILE_W, TILE_H, 2.0).expect("create widget surface");
        let theme = if idx % 2 == 0 {
            ThemeId::Obsidian
        } else {
            ThemeId::PaperLight
        };
        surface.set_theme(theme).expect("set_theme");
        // Warmup frame before measuring steady-state 30 frames.
        let _ = surface.step_and_render(16.6667).expect("warmup");

        let mut min_us = u32::MAX;
        let mut max_us = 0u32;
        let mut sum_us = 0u64;
        let mut max_allocs = 0u64;
        let mut iosurface_id = 0u32;
        let mut last_bgra = Vec::new();

        for frame in 0..FRAMES {
            let t = frame as f32 / FRAMES as f32;
            let px = (TILE_W as f32) * (0.2 + 0.6 * t);
            let py = (TILE_H as f32) * (0.3 + 0.4 * (t * std::f32::consts::PI).sin());
            let ptr_kind = match frame {
                5 => PointerKind::Down,
                20 => PointerKind::Up,
                _ => PointerKind::Move,
            };
            surface
                .pointer(ptr_kind, px, py, Modifiers::NONE)
                .expect("pointer");
            if frame % 6 == 0 {
                surface.scroll(2.0, -3.0).expect("scroll");
            }
            if frame == 15 {
                // Switch back to Obsidian for cohesive dark hero composite on the final frame.
                surface.set_theme(ThemeId::Obsidian).expect("reset theme");
            }
            let snap = surface.step_and_render(16.6667).expect("step_and_render");
            min_us = min_us.min(snap.gpu_us());
            max_us = max_us.max(snap.gpu_us());
            sum_us += u64::from(snap.gpu_us());
            max_allocs = max_allocs.max(snap.heap_allocs());
            iosurface_id = snap.iosurface_id();
            assert_eq!(
                snap.heap_allocs(),
                0,
                "{} allocated {} times on steady frame {}",
                kind.name(),
                snap.heap_allocs(),
                frame
            );
            if frame + 1 == FRAMES {
                last_bgra = snap.to_bgra_tight_vec();
            }
        }

        let avg_us = sum_us as f64 / FRAMES as f64;
        let sd = luma_stddev(&last_bgra, TILE_W, TILE_H);
        assert!(
            sd > 2.0,
            "{} frame appears blank (luma stddev={sd:.2})",
            kind.name()
        );
        println!(
            "{:<12} {:>8} {:>8.1} {:>8} {:>8} {:>10} {:>10.2}",
            kind.name(),
            min_us,
            avg_us,
            max_us,
            max_allocs,
            iosurface_id,
            sd
        );
        tiles.push((kind, last_bgra));
    }

    let comp_w = TILE_W * 2;
    let comp_h = TILE_H * 2;
    let mut composite = vec![0u8; (comp_w as usize) * (comp_h as usize) * 4];
    // 2x2 composite: Charts, NodeGraph, Optics, Timeline (Dock verified in full loop above).
    let positions = [
        (WidgetKind::Charts, 0, 0),
        (WidgetKind::NodeGraph, TILE_W, 0),
        (WidgetKind::Optics, 0, TILE_H),
        (WidgetKind::Timeline, TILE_W, TILE_H),
    ];
    for (kind, ox, oy) in positions {
        let (_, buf) = tiles
            .iter()
            .find(|(k, _)| *k == kind)
            .expect("tile present");
        blit_tile(&mut composite, comp_w, buf, TILE_W, TILE_H, ox, oy);
    }
    draw_crosshair_border(&mut composite, comp_w, comp_h);

    encode_png_via_ffmpeg(&composite, comp_w, comp_h, &out_path);
    println!(
        "Composite 2x2 ({}x{}) saved to {}",
        comp_w,
        comp_h,
        out_path.display()
    );
}
