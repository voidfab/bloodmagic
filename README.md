# bloodmagic

Modular, zero-realloc **Blood `0.0.19` + Apple Silicon Metal GPU Compute + Stateful Ping-Pong PDE Physics + Spatial Liquid Glass Compositor + Tactile Hardware Console + `ui 0.1.0`** visual library (`voidfab/bloodmagic`, MIT).

## Workspace Packages (`27` Members)

### 17 Core Libraries

| Package | Role | Dependencies |
| --- | --- | --- |
| `metal/` | Typed Apple Silicon Metal compute layer (`Device`, `Queue`, `Library`, `PipelineCache`, `Buffer`, `Encoder`, `BarrierScope`) | macOS `Metal` + `Foundation` |
| `bm_core/` | Paced frame runtime & telemetry: `FramePacer` (real OS sleep via `std.sys.Clock.sleep`), `FrameStats` (rolling EMA, mean/max GPU `µs`, FPS headroom), `DirtyLatch` (zero GPU work when paused & static) | Pure Blood (`std.sys.Clock`) |
| `bm_gpu/` | Persistent zero-realloc `ComputeSurface` (unified-memory BGRA8 output + uniform buffers + single reusable CPU staging buffer, strict reverse-order `close()`, `HardwareInfo`) | `metal`, `bm_core` |
| `bm_looks/` | Composable MSL GPU post-process look library (`StudioHdr`, `LiveAscii`, `BayerDither`, `PhosphorCrt`, `LedMatrix`) exporting `MSL_LOOKS_LIB` (`aces_filmic`, `bayer4x4`, `ascii_glyph_8x8`, `crt_aperture_grille`, `led_dot_matrix`, `bm_apply_look`) | Pure Blood |
| `bm_glass/` | Reusable `ui 0.1.0` Liquid Glass HUD & component kit (`GlassPalette`, `glass_surface_style`, `glass_pill_style`, `draw_badge`, `draw_param_stepper`, `draw_hardware_receipt`, `draw_viewfinder_brackets`) | `ui 0.1.0` |
| `bm_canvas/` | Safe zero-alloc GPU vector HUD, waveform & data-viz primitives on `ui.canvas.Ctx` respecting `<= 128` tris / `<= 256` strokes (`paint_oscilloscope`, `paint_oscilloscope_synth`, `paint_sparkline_ribbon`, `paint_radial_gauge`, `paint_meter_bar`, `paint_spectrum_bars`) | `ui 0.1.0` |
| `bm_export/` | Reusable zero-PNG-disk 60 fps H.264 MP4 streamer (`Mp4Pipe`, `Mp4Config`, `build_ffmpeg_args`, `build_ffmpeg_args_with_audio`, `Mp4Pipe.open_with_audio`) + paced zero-alloc memory/CPU soak harness (`SoakReport`, `run_soak`, `read_self_rss_kb`) | `metal`, `bm_core`, `bm_gpu` |
| `bm_audio/` | Zero-alloc real-time procedural DSP & 8-band harmonic spectrum envelope generator (`Spectrum8`, 4 `AudioMode` drives: `VoiceCadence`, `AmbientPulse`, `TransientBurst`, `HarmonicSweep`, `step_spectrum`, `fill_waveform`, 24 kHz `synth_pcm16_chunk`) | Pure Blood |
| `bm_scene/` | Composable MSL 3D Raymarch & Optics Prelude (`OrbitCamera`, `MSL_SCENE_LIB`: `sd_sphere`, `sd_box`, `sd_torus`, `sd_octahedron`, `smin_poly`, `rot2`, `thin_film_iridescence`, `fresnel_schlick`, `studio_bokeh_field`, `bm_orbit_ray`) | Pure Blood |
| `bm_physics/` | Persistent multi-pass ping-pong Apple Silicon Metal GPU PDE engine (`PingPongField`: dual RGBA32F `state_a`/`state_b` ping-pong buffers, multi-substep single-command-buffer `step_and_shade()` with `BarrierScope.Buffers`, `reset_field()`, `inject_impulse()`, `read_state_f32()`, zero per-frame heap allocs, strict reverse-order `close()`) | `metal`, `bm_core` |
| `bm_wm/` | Zero-alloc spatial window manager (`SpatialWorkspace`, `SpatialWindow`, `LayoutPreset`: `Spatial`, `Tiled`, `Cascade`, critically damped spring physics, pointer hit-testing, titlebar drag & viewport pan/zoom, scripted camera choreography) | Pure Blood |
| `bm_tactile/` | Zero-alloc physical hardware control kinematics (`ConsoleHardware`, `RotaryDial`, ballistic analog VU meters, 10.5" NAB reel-to-reel tape pack radius conservation, Bakelite toggle & degauss state machines, physical hit-testing) | Pure Blood |
| `bm_episode/` | Zero-alloc interactive story-beat director (`eval_director`, 4-act 24 s timeline `Calibration`/`Carrier`/`Breach`/`TapeEnd`, branching choices `BoostCarrier`/`CutBreaker`, diegetic CRT broadcast captions, progressively typed thermal field logs) | Pure Blood |
| `bm_sound/` | Deterministic 48 kHz stereo 16-bit PCM procedural analog-horror soundtrack synthesizer (`synthesize_soundtrack`, RIFF/WAVE writer `write_wav_file`, frame-locked 60 Hz `EnvelopeTable` for exact audio-visual VU & shader coupling) | Pure Blood (`std.sys.Fs`) |
| `bm_scene3d/` | Zero-alloc 3D linear algebra, camera & flight-instrument math (`Vec3`, `Vec4`, `Quat`, `Mat4`, `PerspectiveCamera`, `project_point`, `project_segment`, `FdaiGimbal` 3-axis quaternion flight director attitude indicator) | Pure Blood |
| `bm_camcorder/` | Zero-alloc handheld camcorder kinematics, optics & NightShot shader library (`CamcorderRig` gait/breathing/startle/flashlight springs, `AutoIris` exposure & highlight bloom, `FocusRing` AF hunting & CoC, `CassetteDeck` + `format_timecode_hhmmssff`, composable `MSL_CAMCORDER_LIB`: `bm_cam_barrel_uv`, `bm_cam_nightshot`, `bm_cam_flashlight_cone`, `bm_cam_vhs_glitch`, `bm_cam_osd_frame`) | Pure Blood |
| `bm_bathysphere/` | Zero-alloc deep-sea marine instrumentation & P7 sonar kinematics (`BathysphereHardware`, `BrassDial`, damped `MarineGauge`, ballast/floodlight toggle state machines, pointer hit-testing) | Pure Blood |

### 10 Flagship Examples

| Example | Role | Packages Used |
| --- | --- | --- |
| `examples/prism_studio/` | Flagship `960×600` refractive diamond prism + chromatic caustics studio demonstrating all 5 GPU looks, `Space` LIVE 60Hz / PAUSED IDLE pacing, Retina screenshots, and headless soak profiling | `metal`, `bm_core`, `bm_gpu`, `bm_looks`, `bm_glass`, `ui` |
| `examples/avatar_studio/` | Flagship `960×600` volumetric raymarched fox bust studio built 100% on `bloodmagic` (all 5 GPU looks, 4 expressive states, `bm_canvas` live oscilloscope, `bm_export` 60 Hz soak & 60 fps H.264 MP4 streaming) | `metal`, `bm_core`, `bm_gpu`, `bm_looks`, `bm_glass`, `bm_canvas`, `bm_export`, `ui` |
| `examples/hyperfluid_console/` | Zero-chrome edge-to-edge full-bleed `1280×760` (`972k px`) audio-reactive liquid-mercury & iridescent thin-film ferrofluid console with floating Liquid Glass top bar & levitation dock | `metal`, `bm_core`, `bm_gpu`, `bm_looks`, `bm_glass`, `bm_canvas`, `bm_export`, `bm_audio`, `bm_scene`, `ui` |
| `examples/aetherium_os/` | Zero-chrome full-bleed `1280×760` volumetric 4-regime orbital spatial OS (`Singularity`, `Synapse`, `Horizon`, `Quantum`) with diegetic optical reticle & Liquid Glass HUD | `metal`, `bm_core`, `bm_gpu`, `bm_looks`, `bm_glass`, `ui` |
| `examples/photonic_fluid_os/` | Zero-chrome full-bleed `1280×760` (`972k px`) interactive **stateful multi-pass GPU PDE physics OS** on `bm_physics.PingPongField` (`480×285` RGBA32F ping-pong state: Photonic Vortex Navier-Stokes, Cymatic Wave PDE, Bioluminescent Gray-Scott Reaction), floating Liquid Glass HUD, `bm_canvas` sonic spectrum/oscilloscope, 60 Hz soak & `1280×760@60fps` MP4 export | `metal`, `bm_core`, `bm_physics`, `bm_looks`, `bm_glass`, `bm_canvas`, `bm_export`, `bm_audio`, `bm_scene`, `ui` |
| `examples/nexus_desktop/` | Full-bleed `1280×760` two-pass Apple Silicon Metal **optical Liquid Glass spatial desktop compositor** (`bm_wm` spring windows, curved refractive glass bezels with tunable IOR/blur, 3 backdrops, 5 GPU looks, live host/git/process telemetry via `NEXUS_REPO_DIR` or `"."`, slash command palette, 60 Hz soak & MP4 export) | `metal`, `bm_core`, `bm_gpu`, `bm_looks`, `bm_glass`, `bm_canvas`, `bm_export`, `bm_audio`, `bm_wm`, `ui` |
| `examples/signal09/` | Full-bleed `1280×760` two-pass Apple Silicon Metal **1983 subterranean analog-horror interactive hardware console** (`STATION 09 // THE DEAD CARRIER`: `780×540` raymarched tunnel with RGBA16F ping-pong phosphor persistence, curved Trinitron CRT + VHS head-switch tear, dynamic bezel bounce lighting, spinning 10.5" NAB reels, backlit VU meters, knurled dials, Bakelite toggles, branching 4-act narrative, 48 kHz stereo WAV + AAC-muxed 60 fps MP4 export) | `metal`, `bm_core`, `bm_gpu`, `bm_canvas`, `bm_export`, `bm_tactile`, `bm_episode`, `bm_sound`, `ui` |
| `examples/orbital12/` | Full-bleed `1280×760` two-pass Apple Silicon Metal **orbital cupola & FDAI flight-deck simulator** (`ORBITAL 12`: `bm_scene3d` 3D perspective projection + 3-axis `FdaiGimbal`, four-act terminator/occultation/breach/recovery director, 48 kHz stereo aerospace soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4 export) | `metal`, `bm_core`, `bm_gpu`, `bm_canvas`, `bm_export`, `bm_scene3d`, `ui` |
| `examples/frequency04/` | Full-bleed `1280×760` two-pass Apple Silicon Metal **1979 Mariana Trench bathysphere & P7 sonar console** (`FREQUENCY 04 // TRIESTE-IV`: `760×540` abyssal porthole + `280×280` RGBA16F ping-pong P7 sonar persistence, `bm_bathysphere` brass dials & pressure gauges, 4-act branching descent director, 48 kHz stereo sonar soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4 export) | `metal`, `bm_core`, `bm_gpu`, `bm_canvas`, `bm_export`, `bm_bathysphere`, `ui` |
| `examples/stairwell087/` | Full-bleed `1280×760` two-pass Apple Silicon Metal **1985 Hi8 NightShot camcorder & field-deck episode** (`CONTAINMENT FILE 087-B // THE ENDLESS STAIRWELL`: `780×540` RGBA16F ping-pong 3D brutalist concrete stairwell raymarch composing `bm_camcorder.MSL_CAMCORDER_LIB`, `CamcorderRig`/`AutoIris`/`FocusRing`/`CassetteDeck`, transparent Hi8 mini-cassette window with toothed hubs & magnetic ribbon, analog focus distance scale & exposure bar, `bm_canvas` 142.850 MHz lapel-radio oscilloscope, 4 knurled dials, 3 guarded toggles, riveted `KVK-85-IR` brass plate, 48 kHz stereo horror soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4 export) | `metal`, `bm_core`, `bm_gpu`, `bm_canvas`, `bm_export`, `bm_scene3d`, `bm_camcorder`, `ui` |

## Composing Stateful GPU Physics, Optics & Looks

Concatenate `bm_looks.MSL_LOOKS_LIB` and `bm_scene.MSL_SCENE_LIB` ahead of your ping-pong PDE step + shade kernels:

```blood
let msl = "${bm_looks.MSL_LOOKS_LIB}\n${bm_scene.MSL_SCENE_LIB}\n${MY_PDE_MSL}"
let field = bm_physics.PingPongField.create(
    msl,
    "step_pde",
    "shade_pde",
    480u64,
    285u64,
    1280u64,
    760u64,
    28u64,
)?
defer field.close()

// Multi-substep GPU ping-pong dispatch + full-res shading in one MTLCommandBuffer (0 heap allocs)
let rc = field.step_and_shade(uniforms, 8u64, mut stats)?
```

## Quick Start

```sh
# Check, lint all 26 own packages, and run the entire native test suite
blood check
blood lint bm_core bm_gpu bm_looks bm_glass bm_canvas bm_export bm_audio bm_scene bm_physics bm_wm bm_tactile bm_episode bm_sound bm_scene3d bm_camcorder bm_bathysphere prism_studio avatar_studio hyperfluid_console aetherium_os photonic_fluid_os nexus_desktop signal09 orbital12 frequency04 stairwell087
BLOOD_NO_VERDICT_CACHE=1 blood test --show-output

# Build all 10 flagship apps
blood build prism_studio.main -o bloodmagic-prism
blood build avatar_studio.main -o bloodmagic-avatar
blood build hyperfluid_console.main -o bloodmagic-hyperfluid
blood build aetherium_os.main -o bloodmagic-aetherium
blood build photonic_fluid_os.main -o bloodmagic-fluid
blood build nexus_desktop.main -o bloodmagic-nexus
blood build signal09.main -o bloodmagic-signal09
blood build orbital12.main -o bloodmagic-orbital12
blood build frequency04.main -o bloodmagic-frequency04
blood build stairwell087.main -o bloodmagic-stairwell087

# Interactive launch (set NEXUS_REPO_DIR to monitor any git repo in nexus_desktop; defaults to ".")
./bloodmagic-prism
./bloodmagic-avatar
./bloodmagic-hyperfluid
./bloodmagic-aetherium
./bloodmagic-fluid
NEXUS_REPO_DIR=. ./bloodmagic-nexus
./bloodmagic-signal09

# Headless 120-frame 60 Hz soak telemetry (real OS sleep + RSS + GPU timing)
./bloodmagic-fluid --sim vortex --look hdr --soak-frames 120
./bloodmagic-nexus --soak-frames 120
./bloodmagic-signal09 --soak-frames 120
./bloodmagic-stairwell087 --soak-frames 120

# Zero-PNG-disk 60 fps H.264 MP4 stream via bm_export.Mp4Pipe (with 48 kHz AAC audio in signal09/stairwell087)
./bloodmagic-fluid --sim vortex --look hdr --export-mp4 bloodmagic-fluid.mp4 --frames 120
./bloodmagic-nexus --export-mp4 bloodmagic-nexus.mp4 --frames 180
./bloodmagic-signal09 --export-mp4 bloodmagic-signal09.mp4 --frames 1440
./bloodmagic-stairwell087 --export-mp4 file-087b-stairwell.mp4 --frames 1440

# Headless Retina 2x PNG captures
./bloodmagic-fluid --sim vortex --look hdr --frames 60 --screenshot bloodmagic-fluid-vortex.png
./bloodmagic-nexus --layout spatial --backdrop grid --screenshot bloodmagic-nexus-spatial.png
./bloodmagic-signal09 --time 8.4 --screenshot signal09-act2-carrier.png
./bloodmagic-stairwell087 --time 14.8 --screenshot stairwell087-act3.png

# Wrap any built binary into a double-clickable, ad-hoc signed macOS .app bundle
./scripts/package_app.sh ./bloodmagic-signal09 Signal09.app dev.voidfab.bloodmagic.signal09 "Signal 09"
./scripts/package_app.sh ./bloodmagic-stairwell087 Stairwell087.app dev.voidfab.bloodmagic.stairwell087 "Stairwell 087"
./scripts/package_app.sh ./bloodmagic-nexus NexusDesktop.app dev.voidfab.bloodmagic.nexus "Nexus Desktop"
```

## Verified Apple Silicon Receipts (Apple M2 Max)

- **Workspace checks**: `blood check` PASS, `blood lint` **0 findings** across all **26** checked packages (`16` pure/Blood libraries + `10` examples; `metal` FFI crate tested natively), **`98 / 98`** native tests PASS (`0` failed, `0` skipped).
- **`examples/stairwell087` (`780×540` RGBA16F ping-pong 3D stairwell + NightShot IR + `1280×760` two-pass 1985 Hi8 field-deck chassis)**:
  - 120-frame 60 Hz soak (`--soak-frames 120`): `wall_ms=2303`, OS CPU **`~2.6%`**, **`1.61 ms`** Pass-1 mean + **`0.60 ms`** Pass-2 mean (**`2.22 ms`** total GPU mean), **`0`** steady-state heap allocs, RSS `27,568 KB` -> `27,696 KB` (`+128 KB` flat)
  - 24-second `1280×760@60fps` H.264 + `48 kHz` stereo AAC MP4 export (`1,440` frames, `107 MB`): `1.74 ms` Pass-1 mean + `0.63 ms` Pass-2 mean (`25.87 s` wall), ad-hoc signed `Stairwell087.app` (`codesign --verify --deep --strict` PASS).
- **`examples/signal09` (`780×540` RGBA16F phosphor-persistence raymarch + `1280×760` two-pass machined 1983 console)**:
  - Act II headless Retina 2x capture (`--time 8.4`): **`1.10 ms`** Pass-1 GPU + **`0.38 ms`** Pass-2 GPU (**`1.48 ms`** total GPU, `>670 FPS` headroom)
  - 48 kHz stereo 16-bit PCM WAV (`24 s`, `4.6 MB`) + frame-locked 60 Hz `EnvelopeTable` (`1,440` frames), verified `0` steady-state heap allocs across 12 consecutive two-pass GPU frames.
- **`examples/nexus_desktop` (`1280×760` two-pass Liquid Glass spatial desktop compositor)**:
  - Proven optical refraction bezel delta + `0` steady-state heap allocs across 12 consecutive two-pass GPU frames in native tests.
- **`examples/photonic_fluid_os` (`480×285` RGBA32F ping-pong PDE -> `1280×760`, `972k px`) — 120-frame 60 Hz soak (`--sim vortex --soak-frames 120`, `8` incompressible `ω-ψ` Navier-Stokes GPU substeps/frame, `968` total PDE steps)**:
  - Real wall loop: `2363 ms` (`2.87 s` total process), OS CPU: `~4.9%`, GPU kernel time: **`1.53 ms`** mean (`3.27 ms` max), **`0`** per-frame heap allocs, RSS `29,856 KB` -> `29,968 KB` (`+112 KB` flat)
  - Zero-PNG-disk `1280×760@60fps` H.264 MP4 stream (`120` frames, `2.1 MB`): **`1.35 ms`** mean GPU, `0` steady-state heap allocs.
- **`examples/hyperfluid_console` (`1280×760`) — 120-frame 60 Hz soak**: `2.50 ms` mean GPU, `~4.1%` CPU, `0` heap allocs, `+144 KB` RSS; `1280×760@60fps` H.264 `2.34 MB`.
- **`examples/prism_studio` (`960×600`) — 120-frame 60 Hz soak**: `1.84 ms` mean GPU, `~2.7%` CPU, `0` heap allocs, `+144 KB` RSS.
- **`examples/avatar_studio` (`960×600`) — 120-frame 60 Hz soak & MP4**: `7.50 ms` mean GPU, `~3.3%` CPU, `0` heap allocs, `+144 KB` RSS; `960×600@60fps` H.264 `1.1 MB`.

## License

MIT — see [LICENSE](LICENSE).
