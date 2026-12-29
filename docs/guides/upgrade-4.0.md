# Upgrade from 3.2 to 4.0

BloodMagic 4.0 needs Blood 0.0.26. If you use none of the libraries below, upgrade Blood and you are done.

## Changed

| Library | What to change |
|---|---|
| `bm_state_persist` | It needs file access. Set `caps: [.Fs]` on the dependency in `package.blood`, then run `blood pkg lock`. For a new dependency, use `blood pkg add --caps Fs`. |
| `bm_point_cloud` | `read_parallel` is gone. Call `split()`, run `Parts.decode` for each part on your own threads, then `Parts.join`. `read()` works as before. |
| `bm_chat_stream`, `bm_toast_sheet` | `cancel` and `poll_cancelled` take a function: `{ t => t.cancel() }` and `{ t => t.is_cancelled() }`. |

## Removed

| Library | Use instead |
|---|---|
| `bm_audio_lufs` | `bm_audio_meter` |
| `bm_wgsl_suite` | `bm_wgsl` |
| `bm_verify` | Nothing. It held only tests. |
| `bm_curve_mesh` | `bm_spline_mesh` |
| `bm_nurbs_surf` | `bm_nurbs_cad` |
| `bm_image_cv` | `bm_cv_morph`, `bm_cv_edges`, `bm_cv_color_hdr` |
| `bm_rf_dsp` | `bm_sdr_iq`, `bm_rf_demod` |
| `bm_dock_layout_v2` | `bm_dock_windows` |
| `bm_crypto_hash`, `bm_aead_hkdf` | `std.crypto`, `std.enc` |

`bm_csg_solid` and `bm_procedural_tex` still work and will be removed later. Use `bm_csg_bsp` and `bm_materials` for new code.

### bm_audio_lufs: use bm_audio_meter

| Old | New |
|---|---|
| `LoudnessMeter.new(rate, channels)?` | `LoudnessMeter.new_checked(rate, channels)?` |
| `process_interleaved` with `f64` samples | `process_interleaved_f64` |
| `process_interleaved_f32` | `process_interleaved` |

`plan_normalization`, `normalize_to_target`, `report` and `snapshot_json` keep their names.

### bm_wgsl_suite: use bm_wgsl

| Old | New |
|---|---|
| `SuiteShaderId`, `SuiteShaderSpec` | `ShaderId`, `ShaderSpec` |
| `pack_suite_uniforms`, `pack_suite_uniforms_styled` | `pack_showcase_uniforms`, `pack_showcase_uniforms_styled` |
| `SuiteRunner` | `WgslCoreRunner` |
| `SUITE_SHADER_COUNT`, `CORE_SHADER_COUNT` | `SHADER_COUNT` (9) |
| `CompiledTargets.wgsl_src` | removed |

The other `pack_*` names are the same.

### bm_curve_mesh: use bm_spline_mesh

| Old | New |
|---|---|
| `bake_torus_knot_points` | `torus_knot_points` |
| `bake_swept_tube` | `frames_through_points`, then `extrude_tube` or `extrude_tube_varying` |
| `bake_ribbon_strip` | `frames_through_points`, then `extrude_ribbon` or `extrude_ribbon_varying` |
| `bake_geodesic_wireframe` | `wire_sphere` |
| interleaved vertices | `SplineMesh.interleaved`, stride `INTERLEAVED_STRIDE` (8) |

- Tube UVs swap: u now runs around the tube and v along it.
- Tube and ribbon points move by up to 0.01, because the frames are carried along the curve differently.
- The frame list of a closed curve has n+1 entries.

### bm_nurbs_surf: use bm_nurbs_cad

It works in f64 and returns Results.

| Old | New |
|---|---|
| `make_quarter_circle_arc` | `nurbs_arc` |
| `make_bicubic_dome_surface` | `nurbs_bicubic_dome` |
| `make_bicubic_saddle_surface` | `nurbs_bicubic_saddle` |
| `eval_surface_frame` | `eval_surface_normal` |
| `eval_surface_curvature` | `surface_curvatures` |
| `insert_knot_curve` | `insert_knot(curve, u, times)` |
| `find_knot_span` | `find_span` |
| `basis_funs` | `basis_functions` |
| `eval_curve_deriv` | `eval_curve_ders` |
| `tessellate_surface` | `tessellate_surface_grid` or `inspection_mesh` |
| `MSL_NURBS_LIB` | `MSL_NURBS_INSPECT` (same shader text) |

### bm_image_cv: use bm_cv_morph

Images are plain u8 vectors with a width and height.

| Old | New |
|---|---|
| `box_blur` | `box_blur_into` |
| `median_filter_3x3` | `median_3x3_into` |
| `build_integral_image`, `box_sum` | `IntegralImage.new`, `.sum` |
| `compute_histogram` | `Histogram.new` |
| `equalize_histogram` | `equalize_histogram_into` |
| Sobel, Scharr, Canny, Gaussian, FAST | in `bm_cv_edges` |
| bilateral filter | `bm_cv_color_hdr.bilateral_filter_into` |

Otsu, threshold, morphology and components were already in `bm_cv_morph`.

### bm_rf_dsp: use bm_sdr_iq

| Old | New |
|---|---|
| `IqSample { i, q }` | `Complex { re, im }` |
| `build_fir_bandpass`, `build_fir_lowpass` | `design_fir_bandpass`, `design_fir_lowpass` |
| `compute_power_dbfs` | `power_dbfs` |
| `compute_papr_db` | `papr_db` |
| `compute_aclr_db` | `adjacent_channel_ratio_db` (0 Hz is now at bin n/2) |
| `welch_psd` | `compute_psd_dbfs` (0 Hz in the centre, different level scale) |
| `mix_frequency` | `mix_shift_hz` |
| `fft_iq`, `ifft_iq` | `fft_complex`, `ifft_complex` |
| Blackman window | BlackmanHarris |
| EVM | `bm_rf_demod.compute_evm` |
| FM, AM, FSK demodulation | `bm_rf_demod.fm_demodulate_quadrature`, `am_demodulate_envelope`, `fsk_demodulate_bits` |
| `compute_rf_metrics` | removed |

### bm_dock_layout_v2: use bm_dock_windows

Only the library name and path change. Saved layouts still open.

### bm_crypto_hash and bm_aead_hkdf: use std.crypto and std.enc

| Old | New |
|---|---|
| `encode_hex`, `bytes_to_hex` | `std.enc.hex_str` |
| `decode_hex`, `hex_to_bytes` | `std.enc.hex_decode_vec` |
| `encode_base64` and variants | `std.enc.base64_str(b, alphabet)`: `.Standard`, `.StandardNoPad`, `.Url`, `.UrlNoPad` |
| `decode_base64` and variants | `std.enc.base64_decode_vec(s, alphabet)` |
| `sha256`, `hmac_sha256`, `hmac_sha256_verify`, `ct_eq` | same names in `std.crypto`; digests are arrays, not Vec |
| `Sha256.finalize` | `finish` |
| `hkdf_extract`, `hkdf_expand` | `hkdf_sha256_extract`, `hkdf_sha256_expand` |
| `blake2s_256`, `blake2s_keyed`, `chacha20_block`, `chacha20_xor`, `poly1305_mac` | same names |
| `aead_seal`, `aead_open` | `chacha20_poly1305_seal`, `chacha20_poly1305_open` |
| `AeadEnvelope`, `snapshot_json` | removed |
| `AuthFailed` | `AeadOpenError.BadTag` |
| `InvalidHex`, `InvalidBase64`, `InvalidPadding` | `std.Malformed` |

- The new seal and open take a `[u8; 32]` key and a `[u8; 12]` nonce, and the tag follows the ciphertext.
- Errors use `try`.
- `hkdf_sha256_expand` does not refuse a key under 32 bytes; the old one did.
