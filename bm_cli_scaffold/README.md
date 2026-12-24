# bm_cli_scaffold

MIT starter project generator CLI for [BloodMagic](https://github.com/voidfab/bloodmagic).

## Usage

```sh
blood run bm_cli_scaffold.main -- new my_app --desktop --out ./out
blood run bm_cli_scaffold.main -- new my_app --wasm --out ./out
blood run bm_cli_scaffold.main -- new my_app --gpui-plugin --out ./out
blood run bm_cli_scaffold.main -- --list-templates
blood run bm_cli_scaffold.main -- --help
```

## Templates

- `--desktop` (default): wires `bm_app`, `bm_effects`, `bm_theme`, and `bm_devtools`.
- `--wasm`: freestanding `caps: []` zero-import WASM module with zero-CDN `index.html`, `app.js`, and GitHub Pages workflow.
- `--gpui-plugin`: wires `bm_plugin`, `bm_plugin_wasm`, `bm_theme`, and `bm_effects` with a C-ABI/Rust host snippet.
