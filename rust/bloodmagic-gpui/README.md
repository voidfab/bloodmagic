# bloodmagic-gpui

MIT-licensed safe Rust and GPUI integration crate wrapping BloodMagic's C-ABI Metal widget bridge (`libbm_cabi.dylib` / `bm_gpui.h`).

## Overview

`bloodmagic-gpui` exposes a safe RAII surface API (`BloodSurface`), a host-agnostic adapter trait (`SurfaceHost` + `HeadlessHost`), and an optional GPUI `Render` view (`BloodMagicView`, gated behind `feature = "gpui"`) so any Rust or GPUI application can embed live 60/120 fps BloodMagic Metal widgets (`Charts`, `NodeGraph`, `Optics`, `Dock`, `Timeline`).

## Linking `libbm_cabi`

Set `BLOODMAGIC_CABI_DIR` to the directory containing `libbm_cabi.dylib`:

```sh
export BLOODMAGIC_CABI_DIR=/path/to/bm_cabi
cargo test
```

If `BLOODMAGIC_CABI_DIR` is unset, `build.rs` searches standard sibling relative paths (`../../libs/ffi/bm_cabi`, `../../bm_cabi`, `../bm_cabi`, `../../cabi`).

## Architecture

- `src/sys.rs` — Exact `#[repr(C)]` FFI bindings for `bm_gpui.h` with compile-time layout assertions (`size_of::<BmFrameView>() == 56` and exact field offsets).
- `src/surface.rs` — Safe RAII `BloodSurface` (automatic `bm_surface_destroy` on `Drop`), typed enums (`WidgetKind`, `PointerKind`, `ThemeId`, `Modifiers`), `FrameSnapshot<'_>` exposing zero-copy BGRA bytes, `iosurface_id`, `mtl_texture_ptr`, GPU timings, allocation counts, and `to_rgba_vec()`.
- `src/host.rs` — Shared `SurfaceHost` trait and `HeadlessHost` for logical-to-physical coordinate scaling, viewport diffing, theme-token sync (`sync_gpui_theme`), and frame pacing.
- `src/gpui_element.rs` — Optional `BloodMagicView` (`#[cfg(feature = "gpui")]`) forwarding GPUI pointer, scroll, key, and theme events to `BloodSurface` and presenting via `gpui::img(RenderImage)` (with direct `IOSurfaceRef` zero-copy fast path documented via `iosurface_id()` / `mtl_texture_ptr()`).

## Running the Preview Example

```sh
BLOODMAGIC_CABI_DIR=/path/to/bm_cabi \
BLOODMAGIC_PREVIEW_OUT=./preview.png \
cargo run --example render_preview
```

## License

MIT
