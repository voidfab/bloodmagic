# Blood WASM + WebGPU Kinetic Split-Flap Board

Zero-dependency browser showcase compiling Blood `0.0.26` (`web/bm_splitflap_wasm/`) directly to a **19.1 KB** freestanding `wasm32-unknown-unknown` module paired with a real-time **WebGPU WGSL** renderer (`web/kinetic_board/splitflap.wgsl`), a 2D Canvas fallback, and procedural Web Audio split-flap flap acoustics (`web/kinetic_board/app.js`).

## Contents

- `bm_splitflap_wasm/` — Standalone Blood package (`package.blood`, `state_slot.c`, `src/bm_splitflap_wasm.blood`) implementing the 6×24 (`144`-drum) gravity-hinged split-flap physics engine, 14-segment Futaba VFD encoder, and 6-tube Nixie depth controller inside a static 16 KB zero-alloc linear-memory slab. Kept outside the root `workspace.blood` so root `blood test` stays native macOS Metal clean.
- `kinetic_board/` — Ready-to-serve static web bundle (~98 KB total):
  - `index.html` — Industrial console shell & live keyboard/preset/custom-message controls
  - `app.js` — WASM loader, WebGPU compute/render pipeline (with automatic Canvas 2D fallback), and Web Audio split-flap clack synthesizer
  - `splitflap.wgsl` — PBR 3D split-flap card hinge, Futaba VFD phosphor grid, and stacked-cathode Nixie tube WGSL shader
  - `kinetic_board.wasm` — Prebuilt 19.1 KB `wasm32-unknown-unknown` binary compiled from `bm_splitflap_wasm/`

## Run Locally

Serve `web/kinetic_board/` over any static HTTP server (browsers require HTTP/HTTPS for `fetch()` of `.wasm`):

```sh
python3 -m http.server 8080 --directory web/kinetic_board
```

Then open `http://localhost:8080` in a WebGPU-capable browser (Chrome, Edge, Safari 26+, or Firefox Nightly; non-WebGPU browsers automatically fall back to Canvas 2D).

## Deploy via GitHub Pages

`web/kinetic_board/` is a pure static directory with no bundler or build step required:

- Copy or publish `web/kinetic_board/` directly as your Pages artifact (for example via `actions/upload-pages-artifact` with `path: web/kinetic_board`), or point a static host at `web/kinetic_board/`.

## Rebuild `kinetic_board.wasm` from Blood Source

Requires `blood 0.0.26` with the `wasm32-unknown-unknown` target toolchain:

```sh
cd web/bm_splitflap_wasm
blood build --target wasm32-unknown-unknown --emit cdylib --release --opt z -o ../kinetic_board/kinetic_board.wasm
```

Verify the exported symbols (`init_board`, `step_board`, `trigger_mode`, `toggle_seal_gate`, `set_flip_rate`, `get_custom_buf_ptr`, `set_custom_text`, `get_cell_ptr`, `get_cell_count`, `get_vfd_ptr`, `get_vfd_count`, `get_nixie_ptr`, `get_nixie_val`) are present and refresh the browser.
