# Single-Source WGSL via Pure-Blood `bnaga`

The ten portable shaders below share a WGSL source across WebGPU, Metal, Vulkan and Direct3D. BloodMagic uses `bnaga` for the native translations.

## Shader Inventory (10 Single-Source `.wgsl` Shaders)

| Package | Shaders |
| --- | --- |
| `libs/gpu/bm_optics/shaders/` | `bm_optics.wgsl` (liquid glass refraction, Snell chromatic dispersion, Fresnel) |
| `libs/gpu/bm_wgsl/shaders/` | `surface_card.wgsl`, `chart_primitives.wgsl`, `node_wire.wgsl`, `table_cell.wgsl` |
| `libs/gpu/bm_wgsl_suite/shaders/` | `dock_pane.wgsl`, `form_control.wgsl`, `overlay_surface.wgsl`, `timeline_track.wgsl`, `devtools_overlay.wgsl` |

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

## Build and verify

Run this from the repository root on macOS with Blood 0.0.19, Python 3 and the Xcode Metal tools. Do this before running the full native suite on a fresh checkout.

```sh
./scripts/compile_wgsl.sh
```

The script checks the tracked optics artifacts in `libs/gpu/bm_optics/generated` and builds `bm_wgsl_codegen`. The tool reads the four core shaders and five studio shaders from their registries. It writes WGSL, Metal, SPIR-V and HLSL into the ignored `generated/` directories of `bm_wgsl` and `bm_wgsl_suite`. The script compiles those Metal sources into nine local `.metallib` files, then runs the optics, shader and platform tests.

For source translation alone, run the following commands. The generator does not produce Metal binaries or update the tracked optics references.

```sh
out="$(mktemp -d)"
blood build bm_wgsl_codegen.main --dev -o "$out/generate"
"$out/generate"
```

## Select a panel style

The default packers use square industrial panels. Pass `bm_theme.ThemeTokens` before the output buffer in a `pack_*_styled` call to select the edge treatment and motion preference. These packers preserve the 256-byte uniform layout. With reduced motion the packed time stays at zero. See [Industrial components](./industrial-components.md) for the token API.

## Cross-Platform Contract & Validation (`bm_platform_gpu`)

`bm_platform_gpu` (`caps: []`, `test_caps: [.Fs]`) defines the portable backend contract and validates emitted artifacts across all four targets (`15.0 µs` check):

- Validates binary SPIR-V magic (`0x07230203`), compute execution model (`EXEC_MODEL_GL_COMPUTE = 5`), descriptor sets, and binding indices.
- Plans compute dispatch grids with `plan_dispatch_grid(w, h, wg_x, wg_y)`.
- Exports a C11 vtable header (`bm_platform_gpu/include/bm_platform_gpu.h`, `BM_PLATFORM_GPU_ABI_VERSION = 1`) with `BmGpuBackendKind` (`METAL`, `VULKAN`, `DX12`, `WEBGPU`), `BmGpuBufferHandle`, `BmGpuPipelineHandle`, `BmBindingDesc`, `BmDispatchDesc`, and `BmGpuVtable`.

## Further Reading

- Back to [Guides](./index.html) · [Storybook](../storybook/index.html) · [Playground](../index.html)
- Source: [github.com/voidfab/bloodmagic](https://github.com/voidfab/bloodmagic).
