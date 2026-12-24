# Embedding BloodMagic in GPUI

The host uses the C ABI in `libs/ffi/bm_cabi/include/bm_gpui.h` and the Rust crate in `rust/bloodmagic-gpui`. Build both from the same checkout. The header defines `BM_ABI_VERSION = 4`. A C caller should check `bm_abi_version()` before creating a surface.

## Run the example

From the repository root on macOS with Metal, Blood 0.0.19 and Rust installed, build the library and run the GPUI 0.2 example.

```sh
export BLOODMAGIC_CABI_DIR="$(mktemp -d)"
blood build bm_cabi.main --dev --emit cdylib -o "$BLOODMAGIC_CABI_DIR/libbm_cabi.dylib"
cargo run --locked --manifest-path examples/gpui_host_demo/Cargo.toml
```

The window displays one active surface. Use the number keys to select a widget, `T` to cycle themes, `Space` to pause or resume, and `R` to reset. The node graph accepts pointer drags and scroll zoom.

| Key | Rust WidgetKind | ABI ID |
| --- | --- | --- |
| 1 | `Charts` | 0 |
| 2 | `NodeGraph` | 1 |
| 3 | `Optics` | 2 |
| 4 | `Dock` | 3 |
| 5 | `Timeline` | 4 |
| 6 | `DevTools` | 5 |
| 7 | `CanvasPro` | 6 |
| 8 | `Markdown` | 7 |
| 9 | `Tree` | 8 |
| 0 | `EffectsSummary` | 9 |

To inspect all ten Metal surfaces in one 2560 × 1440 PNG, use the headless compositor. It draws its own chrome and does not need a visible GPUI window. Keep the same `BLOODMAGIC_CABI_DIR` for the tests.

```sh
cargo run --locked --manifest-path examples/gpui_host_demo/Cargo.toml -- --headless-proof "$BLOODMAGIC_CABI_DIR/widgets.png"
cargo test --locked --manifest-path rust/bloodmagic-gpui/Cargo.toml --features gpui
cargo test --locked --manifest-path examples/gpui_host_demo/Cargo.toml
```

## Create a surface

`BloodSurface` owns a single handle and destroys it on drop. Width and height are physical pixels. The scale factor tells the renderer how to size the UI inside those pixels. `FrameSnapshot` borrows the surface. Copy bytes you need to keep before resizing or requesting another frame.

```rust
use bloodmagic_gpui::{BloodSurface, BmError, ThemeId, WidgetKind};

fn graph_pixels() -> Result<Vec<u8>, BmError> {
    let mut graph = BloodSurface::new(WidgetKind::NodeGraph, 1280, 720, 2.0)?;
    graph.set_theme(ThemeId::Industrial)?;
    let frame = graph.step_and_render(1000.0 / 60.0)?;
    Ok(frame.to_rgba_vec())
}
```

Use the host enum for theme changes. These IDs are separate from the six native `bm_theme` presets and their registry IDs.

| Host selection | Rust ThemeId | ABI ID |
| --- | --- | --- |
| Industrial (default) | `Industrial` | 3 |
| Obsidian | `Obsidian` | 0 |
| Paper | `PaperLight` | 1 |
| Phosphor | `HighContrast` | 2 |

## Present a frame

The optional `gpui` feature provides `BloodMagicView`. Its canvas measures the final pane during prepaint. Pointer coordinates are relative to the pane and scaled by the viewport. The view requests frames while active and redrawing. It reuses the cached image on clean frames.

- **GPUI image path.** Leave readback enabled. `step_image` removes row padding and uploads BGRA to a `RenderImage`. The canvas paints it with `window.paint_image`. Use `to_rgba_vec()` for standard RGBA exports.
- **Metal compositor path.** Set `bm_surface_set_skip_readback(handle, 1)` and use `bm_surface_get_mtl_texture` or `bm_surface_get_iosurface_ref`. Get the current dimensions and aligned stride from `bm_surface_iosurface_info`. Reacquire handles after a resize. The CPU pixel slice and both vector conversion methods are empty while readback is disabled.

`BmFrameView` has a 56-byte layout, `BmIOSurfaceInfo` uses 32 bytes and `BmSignalEvent` uses 24. C11 assertions and Rust layout tests check these sizes and field offsets. The `heap_allocs` counter covers the Blood render step. The Rust image upload and PNG conversion can allocate separately.

## Exchange state

Use `bm_surface_sync_signal` to push a host change, `bm_surface_get_signal` to read the latest value, and `bm_surface_poll_signal_events` to drain changes. The demo uses `SignalBinding` to synchronize its header, selected theme and numeric parameter with the active widget.

[Industrial components](./industrial-components.md) · [Guides](./index.html) · [Storybook](../storybook/index.html)
