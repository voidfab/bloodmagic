# Embedding BloodMagic in GPUI via `bm_cabi`

Host Rust and GPUI applications embed live BloodMagic Metal widgets through the MIT-licensed C-ABI v2 bridge (`bm_cabi`, `libbm_cabi.dylib`, `bm_cabi/include/bm_gpui.h`) and its safe Rust wrapper crate (`rust/bloodmagic-gpui`).

## C-ABI v2 Surface (`BM_ABI_VERSION = 2`)

`bm_cabi/include/bm_gpui.h` exposes 10 live Metal widgets (`BM_WIDGET_COUNT = 10`):

- `BM_WIDGET_CHARTS` (`0`)
- `BM_WIDGET_NODEGRAPH` (`1`)
- `BM_WIDGET_OPTICS` (`2`)
- `BM_WIDGET_DOCK` (`3`)
- `BM_WIDGET_TIMELINE` (`4`)
- `BM_WIDGET_DEVTOOLS` (`5`)
- `BM_WIDGET_CANVAS_PRO` (`6`)
- `BM_WIDGET_MARKDOWN` (`7`)
- `BM_WIDGET_TREE` (`8`)
- `BM_WIDGET_EFFECTS_SUMMARY` (`9`)

Core functions:

- Lifecycle: `bm_abi_version`, `bm_surface_create`, `bm_surface_resize`, `bm_surface_destroy`
- Input & theme: `bm_surface_pointer`, `bm_surface_scroll`, `bm_surface_key`, `bm_surface_set_theme`
- Rendering & zero-copy: `bm_surface_set_skip_readback`, `bm_surface_iosurface_info`, `bm_surface_step_and_render`

Struct layouts are pinned by C11 `_Static_assert` checks (`sizeof(BmFrameView) == 56`, `sizeof(BmIOSurfaceInfo) == 32`) and mirrored by Rust `size_of` / `align_of` / `offset_of!` unit tests in `rust/bloodmagic-gpui/src/lib.rs`.

## Zero-Copy `IOSurfaceRef` / `MTLTexture` Path

Every `BmFrameView` and `BmIOSurfaceInfo` exposes:

- `iosurface_id`: global Mach/IOSurface identifier (`uint32_t`).
- `iosurface_bytes_per_row`: aligned surface pitch.
- `mtl_texture_ptr`: `id<MTLTexture>` backed by the same `IOSurfaceRef`.
- `skip_readback`: when enabled via `bm_surface_set_skip_readback(handle, 1)`, `bm_surface_step_and_render` skips CPU readback completely—leaving `pixels_bgra` empty while updating the shared GPU surface in place with `0` heap allocations.

Hosts that bind `IOSurfaceLookup(snapshot.iosurface_id())` directly into a Metal/GPUI compositor achieve zero CPU readback and zero BGRA->RGBA swizzle. For maximum portability across GPUI versions, `BloodMagicView::step_image` also supports `gpui::img(RenderImage)` readback.

## Safe Rust Wrapper & Theme Sync

`rust/bloodmagic-gpui` wraps raw handles in RAII `BloodSurface`:

- `SurfaceHost` / `HeadlessHost` provide typed viewport scaling, frame telemetry (`gpu_us`, `heap_allocs`, `dirty`), and safe event dispatch.
- `bm_surface_set_theme(handle, theme_id)` synchronizes host theme switches to BloodMagic's 4 WCAG-checked presets (`Obsidian`, `Paper`, `Swiss`, `HighContrast`), driving `bm_theme` / `bm_effects` and reactive `bm_signals` updates inside the widget.
- Input events map GPUI modifiers (`shift`, `control`, `alt`, `platform || function`) to `BM_MOD_*` bitmasks and dispatch to `bm_surface_pointer`, `bm_surface_scroll`, and `bm_surface_key`.

## GPUI `Render` Integration (`BloodMagicView`)

With the optional `gpui` feature enabled, `rust/bloodmagic-gpui/src/gpui_element.rs` provides `BloodMagicView`:

- Holds a `BloodSurface`, `HostViewport`, cached `Arc<RenderImage>`, and `FocusHandle`.
- Handles `MouseMoveEvent`, `MouseDownEvent`, `MouseUpEvent`, `ScrollWheelEvent`, and `KeyDownEvent`, calling `cx.notify()` on updates.
- See `examples/gpui_host_demo/` for a complete Rust/GPUI `Application` hosting multiple live `bm_cabi` widgets side by side with native flex chrome and `--headless-proof`.

## Further Reading

- Back to [Guides](./index.html) · [Storybook](../storybook/index.html) · [Playground](../index.html)
- Source: [github.com/voidfab/bloodmagic](https://github.com/voidfab/bloodmagic).
