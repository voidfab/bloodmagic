# Single-Source WGSL via Pure-Blood `bnaga`

BloodMagic authors GPU shaders once in WebGPU WGSL and translates them in-process through pure-Blood `bnaga` into native backend artifacts—eliminating hand-maintained MSL/SPIR-V/HLSL ports and drift.

## Shader Inventory (10 Single-Source `.wgsl` Shaders)

| Package | Shaders |
| --- | --- |
| `bm_optics/shaders/` | `bm_optics.wgsl` (liquid glass refraction, Snell chromatic dispersion, Fresnel) |
| `bm_wgsl/shaders/` | `surface_card.wgsl`, `chart_primitives.wgsl`, `node_wire.wgsl`, `table_cell.wgsl` |
| `bm_wgsl_suite/shaders/` | `dock_pane.wgsl`, `form_control.wgsl`, `overlay_surface.wgsl`, `timeline_track.wgsl`, `devtools_overlay.wgsl` |

## Four-Target Compilation Pipeline

```text
Single .wgsl source
       |
       v
  bnaga (in-process, pure Blood)
   |       |        |        |
   v       v        v        v
MSL 2.4  SPIR-V   HLSL     WGSL
Metal    Vulkan   DX12     WebGPU
(.metal) (.spv)   (.hlsl)  (direct)
```

- **Metal 2.4 MSL**: Emits explicit `[[buffer(0/1/2)]]` bindings with zero synthetic fake bindings, compiled to `.air` and `.metallib` via `xcrun -sdk macosx metal` / `metallib`.
- **Vulkan SPIR-V**: Emits binary SPIR-V starting with magic `0x07230203`, verified for valid entry point (`OpEntryPoint = 15`), descriptor set (`DEC_DESCRIPTOR_SET = 34`), and binding (`DEC_BINDING = 33`) decorations.
- **DX12 HLSL SM 5.1**: Emits clean `cbuffer` and compute entry points matching the original WGSL binding layout.
- **WebGPU WGSL**: Runs directly in the browser with zero translation overhead.

Checked-in reference outputs live under `bm_optics/generated/bm_optics.{metal,spv,hlsl}`. Run `./scripts/compile_wgsl.sh` to verify Metal `.air` -> `.metallib` compilation, SPIR-V header/magic checks, HLSL cleanliness, MSL binding assertions, and `blood test bm_optics`.

Measured translation times (`README.md`):
- `bm_wgsl_suite` 5-shader in-process `bnaga` pass: `36.6 µs` -> Metal `.metallib` (`41–301 µs`).
- `bm_optics` + core WGSL shaders: `23 µs – 4.33 ms` depending on shader complexity.

## Cross-Platform Contract & Validation (`bm_platform_gpu`)

`bm_platform_gpu` (`caps: []`, `test_caps: [.Fs]`) defines the portable backend contract and validates emitted artifacts across all four targets (`15.0 µs` check):

- Validates binary SPIR-V magic (`0x07230203`), compute execution model (`EXEC_MODEL_GL_COMPUTE = 5`), descriptor sets, and binding indices.
- Plans compute dispatch grids with `plan_dispatch_grid(w, h, wg_x, wg_y)`.
- Exports a C11 vtable header (`bm_platform_gpu/include/bm_platform_gpu.h`, `BM_PLATFORM_GPU_ABI_VERSION = 1`) with `BmGpuBackendKind` (`METAL`, `VULKAN`, `DX12`, `WEBGPU`), `BmGpuBufferHandle`, `BmGpuPipelineHandle`, `BmBindingDesc`, `BmDispatchDesc`, and `BmGpuVtable`.

## Further Reading

- Back to [Guides](./index.html) · [Storybook](../storybook/index.html) · [Playground](../index.html)
- Source: [github.com/voidfab/bloodmagic](https://github.com/voidfab/bloodmagic).
