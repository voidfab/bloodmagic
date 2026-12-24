# gpui_host_demo

A GPUI 0.2 host for the ten Metal widgets exposed by BloodMagic C ABI v4. The interactive window shows one live surface at a time. The headless mode composites all ten into a 2560 × 1440 PNG with separate host chrome.

## Run on macOS

From the BloodMagic repository root, build the library once and keep the environment variable set for Cargo.

```sh
export BLOODMAGIC_CABI_DIR="$(mktemp -d)"
blood build bm_cabi.main --dev --emit cdylib -o "$BLOODMAGIC_CABI_DIR/libbm_cabi.dylib"
cargo run --locked --manifest-path examples/gpui_host_demo/Cargo.toml
cargo run --locked --manifest-path examples/gpui_host_demo/Cargo.toml -- --headless-proof "$BLOODMAGIC_CABI_DIR/widgets.png"
cargo test --locked --manifest-path examples/gpui_host_demo/Cargo.toml
```

| Input | Action |
| --- | --- |
| `1`–`5` | Charts, NodeGraph, Optics, Dock, Timeline |
| `6`–`0` | DevTools, CanvasPro, Markdown, Tree, EffectsSummary |
| `T` | Cycle Industrial, Obsidian, Paper and Phosphor |
| `+` / `-` | Adjust the host parameter |
| `Space` / `R` | Pause or resume / reset |
| Drag / scroll | Interact with the selected widget |

See the [GPUI guide](../../docs/guides/gpui-embedding.md) for theme IDs, presentation paths and signal events. The [Rust crate](../../rust/bloodmagic-gpui/) provides `BloodMagicView` behind its `gpui` feature.

## License

MIT
