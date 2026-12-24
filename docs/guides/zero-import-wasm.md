# Zero-Import WASM and Static Browser Hosting

BloodMagic compiles pure-Blood (`caps: []`) UI cores to freestanding `wasm32-unknown-unknown` modules with **zero** JavaScript host imports, **zero** build steps, and **zero** external CDN dependencies.

## Freestanding Compilation & Static BSS Slabs

A `caps: []` package cannot request filesystem, clock, network, or scheduler host functions. On WASM32, each standalone studio exports a narrow C-style ABI backed by a fixed static BSS linear-memory slab (no `malloc`, no WASI imports, no JS glue shims):

- Browser JS passes input events and reads vertex/instance/text buffers straight out of linear memory via typed array views.
- Stepping physics, layout, search, or CRDT merge runs inside the WASM slab with deterministic zero steady-state allocations.
- WebGPU renders the exported GPU buffers with matching `.wgsl` shaders; Canvas 2D acts as an automatic fallback.

Example: `bm_splitflap_wasm` compiles the 144-drum Solari board into a `16 KB` static slab (`kinetic_board.wasm`, `19,601` bytes, `0` imports).

## Automated WASM Audit & Tier Budgets (`bm_perf_lab`)

`bm_perf_lab/src/perf_lab.blood` parses raw WASM headers, LEB128 section lengths, import sections (`id = 2`), export sections (`id = 7`), and code sections (`id = 10`) under `@budget(max_heap_allocs: 0)` (`19.88 ns` audit):

| Tier (`WasmTier`) | Max Binary Size | Constant |
| --- | --- | --- |
| `Standard` | `25,600` bytes (`25 KB`) | `WASM_BUDGET_STANDARD_BYTES` |
| `ComplexDag` | `32,768` bytes (`32 KB`) | `WASM_BUDGET_COMPLEX_DAG_BYTES` |
| `LargeEditor` | `53,248` bytes (`52 KB`) | `WASM_BUDGET_LARGE_EDITOR_BYTES` |

Any non-zero import count sets `WASM_FAIL_IMPORTS` (`WasmDiagCode.HasImports`); oversized binaries set `WASM_FAIL_BUDGET`. Malformed headers, bad `\0asm` magic, non-v1 versions, or truncated LEB128 payloads fail deterministically.

`bm_perf_lab` also enforces `FrameBudget` presets (`GpuTarget2ms`, `ProMotion120Hz`, `ZeroAllocStrict`, `ZeroCopyStrict`) and SIMD `f32x4` RMSE/PSNR visual diffs built on `bm_storybook.diff_buffers_rgba`.

## All 22 Live WASM Apps in `docs/`

Every module below is served directly from `docs/` (GitHub Pages with `.nojekyll`, locally via `python3 -m http.server 8080 --directory docs`). Exact on-disk binary sizes:

| Directory | Binary | Bytes |
| --- | --- | --- |
| `docs/web_prism_canvas/` | `prism_canvas.wasm` | `8,499` |
| `docs/web_effects_studio/` | `effects_studio.wasm` | `9,124` |
| `docs/web_signature_showcase/` | `signature_showcase.wasm` | `11,484` |
| `docs/web_lidar_scan/` | `lidar_scan.wasm` | `12,142` |
| `docs/web_vector_studio/` | `vector_studio.wasm` | `12,530` |
| `docs/web_devtools_studio/` | `devtools_studio.wasm` | `13,806` |
| `docs/web_optics_glass/` | `optics_glass.wasm` | `13,892` |
| `docs/web_tree_studio/` | `tree_studio.wasm` | `15,242` |
| `docs/web_toast_studio/` | `toast_studio.wasm` | `15,848` |
| `docs/web_overlay_studio/` | `overlay_studio.wasm` | `17,648` |
| `docs/web_chart_studio/` | `chart_studio.wasm` | `17,866` |
| `docs/web_markdown_studio/` | `markdown_studio.wasm` | `18,150` |
| `docs/web_canvas_pro/` | `canvas_pro.wasm` | `19,540` |
| `docs/web_kinetic_board/` | `kinetic_board.wasm` | `19,601` |
| `docs/web_patch_bay/` | `patch_bay.wasm` | `20,113` |
| `docs/web_timeline_studio/` | `timeline_studio.wasm` | `21,377` |
| `docs/web_dock_studio/` | `dock_studio.wasm` | `21,410` |
| `docs/web_form_studio/` | `form_studio.wasm` | `21,778` |
| `docs/web_datagrid_studio/` | `datagrid_studio.wasm` | `22,311` |
| `docs/web_collab_studio/` | `collab_studio.wasm` | `23,923` |
| `docs/web_nodegraph_studio/` | `nodegraph_studio.wasm` | `27,604` |
| `docs/web_code_canvas/` | `code_canvas.wasm` | `47,428` |

The root playground shell (`docs/playground_core.wasm`) is `22,635` bytes.

## Further Reading

- Back to [Guides](./index.html) · [Storybook](../storybook/index.html) · [Playground](../index.html)
- Source: [github.com/voidfab/bloodmagic](https://github.com/voidfab/bloodmagic).
