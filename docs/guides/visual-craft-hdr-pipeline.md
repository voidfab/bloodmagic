# Visual Craft HDR Pipeline & Capability Roadmap

BloodMagic's procedural studies in `bm_visual_craft` (`docs/web_visual_craft/`) originally rendered exclusively through single-threaded scalar CPU WASM (`f64` loops writing directly to clamped `u8` sRGB). That design keeps the standalone WASM kernel tiny and dependency-free (`caps: []`, `0` imports), but it imposes a hard optical ceiling:

- **No linear HDR accumulation:** overlapping additive energy clips at `255` instead of blooming into incandescent white.
- **No multi-scale optical post-FX:** missing soft-knee Karis prefilter, dual-Kawase mip bloom, radial spectral chromatic aberration, AgX filmic tonemapping, and film grain.
- **Tight live pixel budgets:** `216×384`–`360×360` live buffers with integer-stepped lines cannot match `2× DPR` anti-aliased optical clarity.
- **Approximated physics:** CPU loops cannot sustain persistent Navier-Stokes ink fields, 100k+ GPU particle advection, or raymarched volumetric caustics at 60 FPS.

## Tier 1 — Blood WASM + WebGPU Linear HDR Stage (Shipped)

The reusable optical stage splits responsibility cleanly between deterministic Blood WASM state and parallel WebGPU shading:

- **Blood WASM (`caps: []`, `0` imports):** owns study parameters, sanitization, and 64-byte WebGPU-aligned uniform packing (`bm_visual_craft.pack_gpu_uniforms` / WASM export `vc_pack_gpu_uniforms` + `vc_gpu_uniforms_ptr`).
- **Reusable stage (`docs/components/hdr-stage.js` + `docs/components/hdr-postfx.wgsl`):**
  1. Scene pass renders into an offscreen `rgba16float` linear HDR buffer (`sceneTex`).
  2. Karis-averaged soft-knee prefilter suppresses sub-pixel fireflies.
  3. Five-level `rgba16float` dual-Kawase bloom pyramid (13-tap Jimenez downsample, 9-tap additive tent upsample).
  4. Composite pass applies radial spectral chromatic aberration, adds weighted bloom, scales exposure, maps HDR through **AgX filmic tonemapping** (inset matrix, log2 curve, 6th-order sigmoid, outset matrix), adds subtle Interleaved Gradient Noise (IGN) grain and highlight-attenuated phosphor aperture modulation, then encodes linear to sRGB.
  5. Automatic fallback to pure-Blood CPU WASM rendering when WebGPU is unavailable or disabled.
- **Deterministic readback:** an offscreen `rgba8unorm` presentation texture (`COPY_SRC`) supports exact 256-byte-aligned `readbackRgba()` capture for headless PNG/MP4 exports and quantitative evaluation via Blood's `vc_eval_diff`.

## Tier 2 — Study-by-Study GPU Physics Rebuild Queue

| Study | Target Optical / Physics Model | Status |
| --- | --- | --- |
| `08` Chromatic Caustic Knot | Instanced 3D braided hourglass ribbons + 88-bead meridian arcs in `rgba16float` HDR + AgX (`2.8 ms` @ `1080×1080`) | **Shipped** (`study_08_chromatic_knot.wgsl`) |
| `04` Crimson Vortex Astrolabe | Persistent `512×512` ping-pong curl-noise advection ink + oil specular + SDF double ring + 12 runes + 384 embers (`3.1 ms` @ `960×960`) | **Shipped** (`study_04_crimson_vortex.wgsl`) |
| `02` Chromatic Filament Torus | 24,576 instanced micro-filaments + hairline shadow grooves + iridescent pixel-sort waterfall (`2.9 ms` @ `768×1366`) | **Shipped** (`study_02_filament_torus.wgsl`) |
| `06` Singularity Plume | Event horizon iris + relativistic flare + 16,384 jittered directional engraved streamlines (`2.8 ms` @ `864×1080`) | **Shipped** (`study_06_singularity_plume.wgsl`) |
| `01` Thermal Topographic Bezel | Anodized titanium chamfer bezel, Fresnel glass sheen, HUD reticles, and 46-level `fwidth`-AA contours (`3.5 ms` @ `756×1344`) | **Shipped** (`study_01_thermal_bezel.wgsl`) |
| `07` Armillary | Marched brass instrument with four sampled edges, analytic ring shadows, a star chart projected on a dome, and a lit shaft with dust (about `8 ms` @ `1024×768`) | **Shipped** (`orrery_paint.blood`) |
| `03` Gravity Dot Field | 28,224 instanced perspective HDR glowing spheres with normal-slope caustic rim (`2.9 ms` @ `1080×1080`) | **Shipped** (`study_03_gravity_dot_field.wgsl`) |
| `44` Frosted Door | A figure and a hand as soft shapes, blurred by how far they are from a dimpled pane, in a hall lit by the pane itself (about `5 ms` @ `720×1280`) | **Shipped** (`door_paint.blood`) |
| `05` Op-Art Perspective Corridor | `4× RGSS` supersampled box-filtered perspective corridor with corner AO creases (`2.3 ms` @ `720×1280`) | **Shipped** (`study_05_op_art_corridor.wgsl`) |
| `09` Radial Check Vortex | `4× RGSS` dual-torsion scalloped optical funnel with sculpted porcelain/obsidian micro-bevels & core convergence (`9.5 ms` @ `720×1280`) | **Shipped** (`study_09_radial_check_vortex.wgsl`) |
| `10` Mycelial Dial | 3-stratum parallax bio-reef, neural pulse trunks, crisp obsidian aperture, ticking chronometer & spirograph sub-dial (`15.5 ms` @ `1024×1024`) | **Shipped** (`study_10_mycelial_dial.wgsl`) |
| `11` Glyph Matrix | `17×17` phosphor cipher monolith with amber/cyan decode cascades, etched glass pixel bevels & micro-guides (`2.5 ms` @ `1024×1024`) | **Shipped** (`study_11_glyph_matrix.wgsl`) |
| `12` Crimson Void Eye | Volumetric storm lightning, concave catenary Bezier obsidian sinews, 3D wet-specular canopy & rim-lit magma crags (`8.5 ms` @ `768×1144`) | **Shipped** (`study_12_crimson_void_eye.wgsl`) |
| `13` Relic Compass | 3D relief-lit bloodstone copperplate astrolabe, orbiting key-light, counter-rotating Vernier rings & baroque scrolls (`4.9 ms` @ `756×1344`) | **Shipped** (`study_13_relic_compass.wgsl`) |
| `14` Crimson Crest | Original obsidian-and-ruby telemetry sheet, metallic bevels, counter-rotating halos, arch filigree & molten drips (`2.6 ms` @ `768×1076`) | **Shipped** (`study_14_crimson_crest.wgsl`) |
| `15` Hypnotic Spiral | `8× N-Rooks` liquid-mercury brushed-chrome 2-arm tunnel with anisotropic dual-lobe sheen & core AA (`3.5 ms` @ `1000×1000`) | **Shipped** (`study_15_hypnotic_spiral.wgsl`) |
| `66` What the Birds Know | Birds settle on an animal that is never drawn, in a field of wheat, and leave it one by one; few of them fly at once, so that each stays crisp and the bright sky between them does not flash (`720×1280`) | **Shipped** (`birds_paint.blood`) |
| `70` Sixteen Stitches | Woollen twill as a height field, thread laid along curves, and a tear with stepped edges; full detail only near the tear (about `7 ms` at most @ `1440×2560`, drawn at `720×1280`) | **Shipped** (`stitches_paint.blood`) |
| `71` The Outline | Water as a height field that bends the lights behind it, steam, and a hand shaded by its distance from the glass (about `11 ms` at most @ `1440×2560`, drawn at `720×1280`) | **Shipped** (`outline_paint.blood`) |
| `80` A Clock You Can't Leave | A room whose light is traced once: half-size indirect light evened out along true edges, then the lamp sharp; the clock, its glass and the night are drawn in every frame at `1440×2560` | **Shipped** (`clock_paint.blood`) |

## Tier 3 — Lower-Level Blood & Engine Capability Roadmap

1. **Shared `bm_postfx` GPU/CPU Parity Contract:** **Shipped** (`pack_postfx_uniforms` + canonical `libs/gpu/bm_postfx/shaders/bm_postfx_hdr.wgsl`, shared with `docs/components/hdr-postfx.wgsl`).
2. **Multi-Pass Engine (`docs/components/hdr-stage.js`):** **Shipped** (`createPingPong`, `createMsaaPipeline` / `4× MSAA` + `depth24plus`, `createComputePipeline`, `createStorageBuffer`).
3. **Perceptual Visual Critique Harness:** **Shipped** (`evaluate_perceptual_rgba`: 3-scale MS-SSIM, highlight energy match, and RMS contrast ratio written alongside `vc_eval_diff` metrics).
4. **Optical LUTs, Blue-Noise, AgX Looks & Shader Stdlib:** **Shipped** (`libs/gpu/bm_optical_lut`, `caps: []`, zero deps): deterministic tileable `64×64` RGBA8 blue-noise mask, CIE 1931 spectral fit (`380..750 nm`), Planckian blackbody (`1000..18000 K`), thin-film interference (`0..1800 nm`), canonical AgX inverse calibration, and `256×4` packed filterable LUTs exported via `visual_craft.wasm` (`97,274 B / 17 exports / 0 imports`); `bm_postfx` `AgXLook` (`Default` / `Punchy` / `Golden` packed into `u3.w`) + triangular-PDF sRGB dither in `bm_postfx_hdr.wgsl` and `docs/components/hdr-postfx.wgsl`; reusable `docs/components/hdr-stdlib.wgsl` and `hdr-stage.js` helpers (`createTexture2D`, `createVertexBuffer`, `createTemporalHistory`, `uploadBloodOpticalTables`, `{ stdlib: true }`).
5. **GPU Field Operators, JFA SDF & Column Pixel-Sort:** **Shipped** (`libs/gpu/bm_field_ops`, `caps: []`, zero deps): exact unsigned/signed Jump Flood distance fields + step planner (`plan_jfa_steps`), Scharr `3×3` tangent-space normal + horizon AO baker, thresholded column pixel-sorting reference, reusable WebGPU compute shaders (`docs/components/jfa-sdf.wgsl`, `docs/components/pixel-sort.wgsl`), and `hdr-stage.js` managed `getTempTarget` pool + per-study `postOverride` (`bloomStrength`, `bloomThreshold`, `caStrength`, `exposure`, `grainStrength`, `crtMask`, `agxEnabled`, `agxLook`).
6. **Parallel-Transport 3D Curve Mesh Baker & Auto-Uploaded Optical Tables:** **Shipped** (`libs/gpu/bm_spline_mesh`, `caps: []`): twist-free `frames_through_points`, `extrude_ribbon_varying`, `extrude_tube_varying`, `torus_knot_points`, and `wire_sphere`, with `SplineMesh.interleaved` for GPU buffers (`pos.xyz, normal.xyz, uv.xy` + `u32` indices); `docs/web_visual_craft/index.html` now forwards optional `study.postOverride` and attaches `hdrStage.opticalTables` directly from `visual_craft.wasm`.
7. **Typed Blood-to-WGSL/Metal Shader Pipeline:** lower pure-Blood GPU kernels directly through `bnaga` (`libs/gpu/bm_platform_gpu`).
8. **WASM SIMD (`v128` / `f32x4`) & Native SIMD Intrinsics:** accelerate pure-CPU fallback and offline rendering by `4×–8×`.

## Rule for every study: nothing large flashes

- No large area of the picture may flash more than three times in a second. A flash is a rise and a fall in light, or the other way round.
- Parts that change one after another count together. If rooms, screens or lamps change close in time, look at all of them as one area.
- Ease each jump in light over a few frames.
- Check the finished film as well as the code. `everybody_tests.blood` shows how a study can test its own lights.

## Further Reading

- Back to [Guides](./index.html) · [Visual Craft Studio](../web_visual_craft/) · [Single-Source WGSL via bnaga](./single-source-wgsl-bnaga.md) · [Storybook](../storybook/index.html)
