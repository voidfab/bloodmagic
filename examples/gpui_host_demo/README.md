# gpui_host_demo

Standalone MIT-licensed Rust/GPUI host demo embedding `bloodmagic-gpui` (`BloodMagicView` + `libbm_cabi.dylib`) inside native GPUI flex chrome with live theme-token sync and event routing.

## Fold-In Path

In the main workspace layout, point `bloodmagic-gpui` at:

```toml
bloodmagic-gpui = { path = "../../rust/bloodmagic-gpui", features = ["gpui"] }
```

In this standalone staging directory it temporarily references `../../gpui_rust/bloodmagic-gpui`.

## Features

- Native GPUI 0.2 `Application` host window (`BloodMagicHostApp`) with flex chrome.
- Header bar with app title and live frame-time + zero-alloc telemetry pill.
- Widget selector tabs for all 5 `bm_cabi` Metal widgets: `Charts`, `NodeGraph`, `Optics`, `Dock`, `Timeline` (keys `1`–`5`).
- Live theme-token switcher (`Obsidian`, `Phosphor`, `Paper`, key `T`) synced into `bm_cabi` (`ThemeId::Obsidian`, `ThemeId::HighContrast`, `ThemeId::PaperLight`).
- Pointer, scroll, and key event forwarding into `BloodMagicView`.
- `--headless-proof <out.png>` mode rendering a `2560x1440` Retina 2x proof PNG combining the host chrome tokens/layout with live Metal-rendered frames for all 5 widgets and all 3 themes from `libbm_cabi.dylib`.

## Running

```sh
export BLOODMAGIC_CABI_DIR=/path/to/bm_cabi

# Interactive GPUI host window
cargo run --release

# Headless 2560x1440 Retina 2x proof PNG
cargo run --release -- --headless-proof ./gpui-host-demo-proof.png

# Tests and lints
cargo test
cargo clippy -- -D warnings
```

## License

MIT
