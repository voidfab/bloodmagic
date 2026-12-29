# bm_cli_scaffold

Generate a Blood 0.0.26 project for the [BloodMagic](https://github.com/voidfab/bloodmagic) component libraries. Choose a fresh output directory for each project. The generator writes `workspace.blood` and `LICENSE` at the destination root as well as the named package.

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

## Native window and browser

The `--wasm` starter draws the same interactive signal inspector in native Blood and zero-import Blood WASM. It needs no local library copy. Both targets use one painter, six palettes, a movable probe and a playback clock. The browser respects reduced motion.

```sh
"$out/bloodmagic" new surface_wasm --wasm --out "$out/browser"
cd "$out/browser"
blood pkg lock
blood test surface_wasm
blood build surface_wasm_native.main --release --opt 3 -o ./inspector
./inspector --smoke
./inspector --rgba still.rgba
blood build surface_wasm --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o surface_wasm/web/surface_wasm.wasm
python3 -m http.server 8000 --directory surface_wasm/web
```

Open `http://localhost:8000/`. See [Industrial components](../../docs/guides/industrial-components.md) for the native theme, edge and motion APIs.

Run `./inspector` to open the native window. Use keys 1–6 to change palettes,
Space for playback and the arrow keys to move the probe. Edit `surface_wasm/src/scope.blood`
to change both views. The raw still is 1200 × 700 RGBA8. Include the compiled module
in the generated site's Pages deployment.

The CLI bundles the shared browser loader so it works outside a checkout.
After changing `src/browser.blood`, rebuild the CLI and run
`"$out/bloodmagic" --print-loader > docs/shared/blood_surface.js` from the
BloodMagic root. The scaffold test checks byte-for-byte agreement.

### Several surfaces on one page

The first `canvas[data-blood]` supplies the default view. A page with one surface needs no other choices. For deep links to other views, see [Map Atlas](../../docs/web_map_studio/index.html) and [atlas_entry](../../web/atlas_entry/src/entry.blood).

The default canvas can specify `data-default="?mode=0"` and `data-entry="entry.wasm"`. An empty address uses the default immediately. If a search or fragment is present, the shared loader runs the entry module before requesting any surface assets. The module has no imports. Its `entry(input:[u8], mut out:[u8])->u32` export receives up to 4,096 UTF-8 bytes of search and fragment. Return the number of output bytes including the first byte, which chooses the panel. A zero length signals an error.

- Panel 0 keeps the original markup.
- Panels 1 through 255 copy a local `<template data-panel="1">` or its numbered equivalent into the canvas parent. Include the canvas, its inputs and the accessible controls. Keep the loading message and templates outside that parent.
- The remaining bytes hold the initial query for Blood. Only the selected surface reads assets. The entry module supplies neither markup nor module paths.

Use normal page links to change families. A new page starts a new instance. Keep controls that need to share in-memory data on the same surface.

## Show progress for deferred files

The shared loader cancels a deferred file after 30 seconds without incoming data. A long transfer can finish while bytes continue to arrive. With streaming responses, add an optional `file_progress(id:u64,slot:u32,received:u32,total:u32)` export to show how much of a file has arrived. The total is zero when the response has no usable length, including compressed responses.

Use `supply` to decide when a file is ready. A byte count alone cannot establish that a transfer succeeded. A module can also request the leading bytes with `prefix_length` and receive them through `supply_prefix` to show a verified preview.

## Wrap a binary in a Mac app

```sh
"$out/bloodmagic" bundle ./bloodmagic-signal09 Signal09.app dev.example.signal09 "Signal 09"
```

This writes `Info.plist`, copies the binary and signs the app for this computer only. It replaces an earlier app at the same path and refuses any other folder.
