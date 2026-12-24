# bloodmagic-gpui

Rust bindings for the BloodMagic Metal widget bridge (C ABI v4). `BloodSurface` owns a surface and releases it on drop. `SurfaceHost` and `HeadlessHost` provide viewport scaling, input routing, theme sync and frame telemetry. Enable the `gpui` feature to embed `BloodMagicView` in GPUI 0.2.

## Build on macOS

Run from the repository root. `build.rs` links the library in `BLOODMAGIC_CABI_DIR` and adds it to the runtime search path.

```sh
export BLOODMAGIC_CABI_DIR="$(mktemp -d)"
blood build bm_cabi.main --dev --emit cdylib -o "$BLOODMAGIC_CABI_DIR/libbm_cabi.dylib"
cargo test --locked --manifest-path rust/bloodmagic-gpui/Cargo.toml
cargo test --locked --manifest-path rust/bloodmagic-gpui/Cargo.toml --features gpui
BLOODMAGIC_PREVIEW_OUT="$BLOODMAGIC_CABI_DIR/preview.png" \
  cargo run --locked --manifest-path rust/bloodmagic-gpui/Cargo.toml --example render_preview
```

## Rendering

- `WidgetKind::ALL` lists Charts, NodeGraph, Optics, Dock, Timeline, DevTools, CanvasPro, Markdown, Tree and EffectsSummary. `ThemeId::Industrial` is the default. Obsidian, PaperLight and HighContrast remain available.
- `FrameSnapshot` borrows the rendered surface. Use `pixels_bgra()` with its row stride, `to_bgra_tight_vec()` for a tightly packed copy or `to_rgba_vec()` for export.
- `BloodMagicView` uses a GPUI canvas and uploads a BGRA `RenderImage` with readback enabled. A custom Metal compositor can disable readback and access the IOSurface or Metal texture directly. In that mode the CPU pixel slice and both conversion methods return empty buffers.
- The [embedding guide](../../docs/guides/gpui-embedding.md) and [demo](../../examples/gpui_host_demo/) cover controls, signal bindings and the two presentation paths. The [C header](../../libs/ffi/bm_cabi/include/bm_gpui.h) defines the layout checked by `src/sys.rs` and the Rust tests.

## License

MIT
