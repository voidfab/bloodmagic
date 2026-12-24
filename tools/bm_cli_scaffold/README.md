# bm_cli_scaffold

Generate a Blood 0.0.19 project for the [BloodMagic](https://github.com/voidfab/bloodmagic) component libraries. Choose a fresh output directory for each project. The generator writes `workspace.blood` and `LICENSE` at the destination root as well as the named package.

## Build the CLI

Run these examples from the BloodMagic repository root. Project names start with a lowercase ASCII letter and contain up to 48 lowercase letters, digits or underscores.

```sh
out="$(mktemp -d)"
blood build bm_cli_scaffold.main --dev -o "$out/bloodmagic"
"$out/bloodmagic" --list-templates
```

## Desktop and GPUI

The default `--desktop` template uses `bm_app`, `bm_theme`, `bm_effects` and `bm_devtools`. It starts with `ThemeService.PostIndustrial`. The `--gpui-plugin` template includes plugin descriptors, the WASM sandbox and a Rust host example for C ABI v4.

Each generated native workspace lists the local libraries needed for its template. Copy the matching `libs` directory once before resolving the workspace.

```sh
"$out/bloodmagic" new surface_desktop --desktop --out "$out/desktop"
cp -R libs "$out/desktop/"
(cd "$out/desktop" && blood pkg lock && blood check surface_desktop && blood test surface_desktop)

"$out/bloodmagic" new surface_gpui --gpui-plugin --out "$out/gpui"
cp -R libs "$out/gpui/"
(cd "$out/gpui" && blood pkg lock && blood check surface_gpui && blood test surface_gpui)
```

See the [GPUI guide](../../docs/guides/gpui-embedding.md) to build the separate Metal library for the Rust host.

## Browser

The freestanding `--wasm` starter needs no local library copy. It contains a zero-import module, a static browser UI, six palettes, a pause control and a GitHub Pages workflow. It starts paused when the browser requests reduced motion.

```sh
"$out/bloodmagic" new surface_wasm --wasm --out "$out/browser"
cd "$out/browser"
blood build surface_wasm --target wasm32-unknown-unknown --emit cdylib --release --opt z -o surface_wasm/web/surface_wasm.wasm
python3 -m http.server 8000 --directory surface_wasm/web
```

Open `http://localhost:8000/`. See [Industrial components](../../docs/guides/industrial-components.md) for the native theme, edge and motion APIs.
