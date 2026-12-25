# bloodmagic

**`v2.0.0`** · [Playground](https://voidfab.github.io/bloodmagic/) · [Storybook](https://voidfab.github.io/bloodmagic/storybook/) · [API reference](https://voidfab.github.io/bloodmagic/api/) · [Guides](https://voidfab.github.io/bloodmagic/guides/)

BloodMagic is a modular UI, graphics and audio toolkit written in **Blood 0.0.19**. It includes native Metal components, portable WGSL shaders, a Rust/GPUI host and freestanding browser studios.

## Industrial components

The default PostIndustrial theme pairs a near-black canvas with square graphite panels. Choose square, chamfered or rounded edges independently of motion settings. Headings and large readings use IBM Plex Sans Condensed SemiBold. Controls use Inter, and code and measurements use JetBrains Mono.

Try `--edges square`, `--edges chamfered` or `--edges rounded` in the [native studio examples](docs/guides/industrial-components.md#try-it-locally). Add `--reduced-motion` for instant transitions or a paused start in the simulation studios. The browser studios also follow the system motion preference.

- [Start with a panel or a node graph](docs/guides/industrial-components.md) and see how to switch edge profiles, load the heading face and respect reduced motion.
- [Try the Nodegraph design preview](https://voidfab.github.io/bloodmagic/storybook/?story=bm_nodegraph) or [compare the native reference panels](https://voidfab.github.io/bloodmagic/storybook/?story=bm_ui_draw&view=diff).
- [Generate a starter project](tools/bm_cli_scaffold/README.md) for desktop, GPUI or the web.
- [Embed a Metal surface in GPUI](docs/guides/gpui-embedding.md) or [build the portable shaders](docs/guides/single-source-wgsl-bnaga.md).

## Live Blood WASM + WebGPU Browser Playground (`docs/`)

Open the [Playground](https://voidfab.github.io/bloodmagic/) or run `python3 -m http.server 8080 --directory docs` locally. Use the command palette to find a studio by name or package. **View code** shows its Blood example. **Run here** starts the WebAssembly module on the page.

[Storybook](https://voidfab.github.io/bloodmagic/storybook/) labels each example **Design preview** or **Code preview**. **Live studio** opens the demo, links to the relevant mode in a shared studio or explains what the component requires. The [API reference](https://voidfab.github.io/bloodmagic/api/) links declarations to their source lines. See [Check the hosted docs](docs/guides/industrial-components.md#check-the-hosted-docs) for regeneration and validation commands.

| App | Path | Primitive | WASM Core (0 Imports) | Highlights |
| --- | --- | --- | --- | --- |
| **KineticBoard** | `docs/web_kinetic_board/` | `bm_splitflap` | `19.1 KB` | 144-drum gravity-hinged Solari split-flap board, Futaba 14-seg VFD & 6-tube Nixie array (`splitflap.wgsl`) |
| **PatchBay** | `docs/web_patch_bay/` | `bm_patchbay` | `19.6 KB` | Industrial patch matrix, switchable 1968 panel, touch routing, Verlet cables and Web Audio |
| **LidarScan** | `docs/web_lidar_scan/` | `bm_lidar` | `11.9 KB` | Real-time volumetric point-cloud radar sweep & acoustic ping decay (`lidar.wgsl`) |
| **NodeGraph Studio** | `docs/web_nodegraph_studio/` | `bm_nodegraph` | `27.0 KB` | Interactive 9-node spatial DAG with magnetic Bezier wires, cycle rejection, marquee select & minimap (`nodegraph.wgsl`) |
| **Chart Studio** | `docs/web_chart_studio/` | `bm_charts` | `17.4 KB` | 4-pane GPU data-viz workbench: 256-pt streaming splines + EMA, 64-bar OHLCV candles, 8×3 spring bars & 32×16 heatmap (`charts.wgsl`) |
| **Optics Glass** | `docs/web_optics_glass/` | `bm_optics` | `13.6 KB` | Single-source WGSL liquid-glass refraction, Snell chromatic dispersion & Fresnel caustics (`bm_optics.wgsl`) |
| **Code Canvas 100K** | `docs/web_code_canvas/` | `bm_richtext` | `46.3 KB` | 100,000-line `O(1)` virtualized code & log editor with 11-kind tokenizer, spring caret, `Cmd+F` & minimap |
| **DataGrid Studio 100K** | `docs/web_datagrid_studio/` | `bm_table` | `21.8 KB` | 100,000-row virtualized sortable/filterable data grid & hierarchical tree-table with spring scroll |
| **Dock Studio** | `docs/web_dock_studio/` | `bm_dock` | `20.9 KB` | Multi-pane binary split-tree window manager with 5-zone tab drag/merge, gutter resize, zoom, pin/dirty & workspace presets |
| **Form Studio** | `docs/web_form_studio/` | `bm_forms` | `21.3 KB` | Validated inputs, Blender/Figma numeric scrubbers, multi-tag searchable combobox, OKLCH/HSV color picker with WCAG AAA readout & spring check/radio groups |
| **Overlay Studio** | `docs/web_overlay_studio/` | `bm_overlay` | `17.2 KB` | Cascading context menus, collision-aware popovers, focus-trapped modals & drawers, and hover-delay rich tooltips |
| **Timeline Studio** | `docs/web_timeline_studio/` | `bm_timeline` | `20.9 KB` | Multi-track keyframe sequencer, playhead scrubbing, cubic Bezier easing curve editor & clip timeline |
| **Vector Studio** | `docs/web_vector_studio/` | `bm_vector` | `12.2 KB` | Pure-Blood 2D vector paths, MIT `bleeding-earcut` triangulation with holes, stroke joins/caps, gradients & 33-icon UI library |
| **DevTools Inspector** | `docs/web_devtools_studio/` | `bm_devtools` | `13.5 KB` | `Cmd+Shift+I` UI inspector, box-model overlay, `FocusTree` tab-order graph, WCAG AA audit & 120-frame GPU budget waterfall |
| **Aetheria Optics Compositor** | `docs/web_signature_showcase/` | `bm_optics` + `bm_nodegraph` + `bm_timeline` | `11.2 KB` | Flagship multi-primitive compositor: Snell RGB liquid glass, 6-node Bezier DAG, 4-track keyframe sequencer, 4 live plugins & 3 themes (`signature.wgsl`) |
| **Effects Studio** | `docs/web_effects_studio/` | `bm_effects` + `bm_parallel` + `bm_verify` | `8.9 KB` | Live `provide` layer stack & middleware toggles, `linear` guard lifecycle simulator, SoA+SIMD `f32x4` bars & formal proof cards |
| **Canvas Pro** | `docs/web_canvas_pro/` | `bm_canvas_pro` | `19.1 KB` | Infinite pan/zoom 2D canvas, zoom-to-cursor, `@derive(std.SoA)` SIMD `f32x4` frustum culling, snap guides & 8-handle resize |
| **Markdown Studio** | `docs/web_markdown_studio/` | `bm_markdown` | `17.7 KB` | Incremental streaming `O(tail)` CommonMark/GFM parser & virtualized viewport (`854 ns/chunk`, `32.5 ns` slice) |
| **Tree Explorer 100K** | `docs/web_tree_studio/` | `bm_tree` | `14.9 KB` | 100K-node virtualized outliner with ancestor-preserving fuzzy filter, multi-select & cycle-safe drop reorder (`2.71 ns` slice) |
| **Toast & Sheet Studio** | `docs/web_toast_studio/` | `bm_toast_sheet` | `15.5 KB` | Physics-stacked swipe-to-dismiss toasts, `CancelToken` progress queue, 4-edge snap-detent drawers/sheets & `linear` guards |
| **Prism Canvas** | `docs/web_prism_canvas/` | 10 core libraries | `8.3 KB` | Flagship spatial workspace: `bm_canvas_pro`, `bm_markdown`, `bm_tree`, `bm_toast_sheet`, `bm_signals`, `bm_anim`, `bm_a11y`, `bm_effects`, `bm_devtools`, `bm_charts` |
| **Collab Studio** | `docs/web_collab_studio/` | `bm_crdt_text` + RGA/LWW | `23.4 KB` | Offline-first 2-peer RGA collaborative text & LWW whiteboard with latency, out-of-order, duplicate & partition toggles (200-op chaos verified) |
| **Magic Page** | `docs/web_magic_page/` | `libs/magic/*` (5 crates) | `26.0 KB` | 4-page kinetic console: plain-to-lit `ARM` wavefront, 2,000-dot `Swarm`, `Iris`, `Meridian Island` bathymetry/isolines/A*, `1+6 FeedWall` & `HALFTONE` `FanDial` |
| **Map Atlas Studio** | `docs/web_map_studio/` | `libs/maps/*` (5 packages) | `60.8 KB` | [Field surveys](docs/guides/field-survey.md) with USGS terrain, imagery and LiDAR. [Survey control](docs/guides/survey-control.md) compares reference frames, geoid models and elevations. Import GeoTIFF, world files, PMTiles v3, LAS, LAZ or CSV. [Cartography](docs/guides/cartography.md) covers street routing, offline vector archives, regional plans and 3D scenes. Optional modules load on demand. |
| **Blueprint Studio** | `docs/web_blueprint_studio/` | `bm_map_plans` | `8.7 KB` | [Calibrated drawings](docs/guides/blueprints.md) from SVG, DXF, scans or PDF pages. Trace and align levels, orbit a structural wireframe and export 3D lines or printable plans. |
| **Cinema Studio** | `docs/web_cinema_studio/` | `libs/cinema/*` + `bm_pathtrace` | `27.0 KB` | 5-shot PBR/wireframe cinema rig, rational `FrameRate`/`Timecode`, `BeatGrid`, SRT cues, progressive 64×64 Cornell Box path tracer & OKLCH WCAG audit (`1.14 ms` native Metal) |
| **Fluid + SDF Studio** | `docs/web_fluid_sdf/` | `bm_fluid_fx` + `bm_sdf3d` + `bm_layout_grid` | `20.3 KB` | Interactive 2D Eulerian Stable Fluids (vorticity/curl/Jacobi), CSG 3D SDF sphere-trace raymarcher & 2D CSS-Grid auto-fit/dense/RTL solver (`0.65 ms` native Metal) |
| **Materials & VFX Studio** | `docs/web_vfx_icons/` | `bm_materials` + `bm_particles_gpu` + `bm_gestures` + `bm_icon_pack` | `24.0 KB` | Tileable procedural PBR materials, swirl/curl particle & ribbon VFX, iOS rubber-band spring physics & analytical SDF R8 vector icons (`0.73 ms` native Metal) |
| **Agent Driver Studio** | `docs/web_agent_driver/` | `bm_ui_driver` | `15.6 KB` | AI-native app control console: `@eN` semantic tree, NDJSON click/type/navigate/assert, replay trace, MCP manifest & `window.__bloodmagic` API |
| **Synth & Rig Studio** | `docs/web_synth_rig/` | `bm_synth_dsp` + `bm_postfx` + `bm_rig_ik` + `bm_lsystem` | `20.5 KB` | FABRIK IK puppet w/ spring tail, PolyBLEP/FFT synth (WebAudio on click), 3D L-System growth & `window.__bloodmagic` (`0.59 ms` native Metal) |
| **Physics & Motion Studio** | `docs/web_xpbd_motion/` | `bm_xpbd` + `bm_motion_machine` + `bm_spatial_audio` + `bm_reaction_fx` | `20.2 KB` | XPBD cloth/collider, Motion FSM, Gray-Scott reaction-diffusion brush, binaural 3D AAC & `window.__bloodmagic` (`0.63 ms` native Metal) |
| **Avatar & Voxel GI Studio** | `docs/web_avatar_voxel/` | `bm_voxel_gi` + `bm_avatar_director` + `bm_shader_graph` + `bm_driver_suite` | `21.9 KB` | 3D DDA voxel room w/ AO & lanterns, gaze/viseme avatar, shader graph sphere, E2E suite dashboard & `window.__bloodmagic` (`0.67 ms` native Metal) |
| **Ocean & Volumetric Studio** | `docs/web_ocean_vol/` | `bm_water_fft` + `bm_mesh_ops` + `bm_volumetrics` + `bm_mcp_server` | `17.1 KB` | FFT storm ocean & Jacobian foam, twilight volumetric god-rays, subdivided sculptural arch, live MCP `2024-11-05` console & `window.__bloodmagic` (`1.01 ms` native Metal) |
| **Terrain & Audio Studio** | `docs/web_terrain_audio/` | `bm_terrain_erosion` + `bm_bvh_accel` + `bm_audio_graph` + `bm_layout_flex` | `23.7 KB` | Hydraulic/thermal alpine terrain, SAH BVH raycast, modular DSP audio graph (WebAudio on click), live CSS Flexbox solver & `window.__bloodmagic` (`0.81 ms` native Metal) |
| **CSG & NavMesh Studio** | `docs/web_csg_nav/` | `bm_csg_solid` + `bm_navmesh` + `bm_svg_dom` + `bm_color_lut` | `27.1 KB` | BSP CSG booleans, clickable NavMesh A*+Funnel, SVG Bezier flattener, 3D LUT + ASC CDL grading & `window.__bloodmagic` (`0.80 ms` native Metal) |
| **Atmos & Cmd Studio** | `docs/web_atmos_cmd/` | `bm_sky_atmos` + `bm_decals` + `bm_command_palette` + `bm_undo_tree` | `26.8 KB` | Rayleigh/Mie/Ozone sky dome, 3D OBB decal projector, live DP fuzzy command palette, branching undo/redo DAG & `window.__bloodmagic` (`0.63 ms` native Metal) |
| **Cine & LOD Studio** | `docs/web_cine_lod/` | `bm_camera_rig` + `bm_lod_mesh` + `bm_color_harmony` + `bm_task_graph` | `24.0 KB` | Catmull-Rom camera rail & trauma shake, LOD hysteresis/geomorph ladder, OKLCH harmony + WCAG/CVD lab, DAG task critical-path Gantt & `window.__bloodmagic` (`1.15 ms` native Metal) |
| **Strand & HSM Studio** | `docs/web_strand_hsm/` | `bm_spline_mesh` + `bm_cloth_hair` + `bm_table_pivot` + `bm_state_machine` | `25.6 KB` | Bishop spline sweeper, XPBD hair strands w/ Kajiya-Kay shading, live CSV pivot aggregator, hierarchical statechart & `window.__bloodmagic` (`0.73 ms` native Metal) |
| **Shadow & MIDI Studio** | `docs/web_shadow_midi/` | `bm_soft_shadows` + `bm_sdf_font_fx` + `bm_rich_editor` + `bm_midi_seq` | `27.7 KB` | CSM/PCSS soft shadows, SDF bevel/glow emblems, XSS-safe block editor, 16-step MIDI sequencer/arpeggiator & `window.__bloodmagic` (`0.68 ms` native Metal) |
| **Probe & Graph Studio** | `docs/web_probe_graph/` | `bm_gi_probes` + `bm_chart_network` + `bm_hotkey_router` + `bm_binary_pack` | `27.5 KB` | L2 SH9 GI probes w/ Chebyshev leak guard, Barnes-Hut/DAG graph, scoped modal hotkey router, TLV/CRC32C inspector & `window.__bloodmagic` (`0.68 ms` native Metal) |
| **Fluid & Sheet Studio** | `docs/web_fluid_sheet/` | `bm_fluid_3d` + `bm_procedural_tex` + `bm_spreadsheet_eval` + `bm_regex_lite` | `31.7 KB` | 3D Eulerian smoke plume, seamless Worley/Warp/Hex/Carbon PBR tiles, reactive formula DAG w/ cycle guard, Thompson NFA regex & `window.__bloodmagic` (`0.64 ms` native Metal) |
| **SIGINT Feed Studio** | `docs/web_sigint_feed/` | `bm_media_ingest` + `bm_video_surface` + `bm_sensor_bus` + `bm_device_discovery` | `31.3 KB` | 1+5 multiview YUV/NV12/UYVY/P010 mosaic, SRTLA bonding, HLS ladder, MQTT sensor bus, XXE-proof UPnP/DB discovery w/ URI redaction & `window.__bloodmagic` (`0.63 ms` native Metal) |
| **Audio Pro Studio** | `docs/web_audio_pro/` | `bm_audio_input` + `bm_audio_io` + `bm_audio_meter` + `bm_audio_dsp_pro` | `24.8 KB` | Multi-res waveform/VAD/ring, WAV/RF64/BWF/AIFF-80b/FLAC/Sinc/TPDF, BS.1770-4 LUFS/4x True Peak, 6-band RBJ EQ, STFT denoiser & `window.__bloodmagic` (`1.38 ms` native Metal) |
| **Voice VQE Lab** | `docs/web_voice_vqe/` | `bm_audio_vqe` + `bm_audio_spectral` + `bm_audio_ab_compare` + `bm_audio_capture_ui` | `22.9 KB` | NLMS AEC w/ double-talk freeze, GCC-PHAT DOA, Mel/F0/formant waterfall, MCD/SI-SDR/ABX, routing DAG, latency budget & `window.__bloodmagic` (`0.71 ms` native Metal) |
| **Motion Comp Studio** | `docs/web_motion_comp/` | `bm_compositor_nodes` + `bm_kinetic_type` + `bm_optical_flow` + `bm_video_scopes` | `27.4 KB` | Node DAG compositor, CbCr chroma key + spill, 6 kinetic type presets, Harris/LK/RANSAC flow, broadcast scopes & `window.__bloodmagic` (`0.79 ms` native Metal) |
| **CAD NURBS Studio** | `docs/web_cad_nurbs/` | `bm_nurbs_surf` + `bm_vector_path` + `bm_cad_constraints` + `bm_mesh_io` | `23.9 KB` | Bicubic NURBS dome/saddle w/ zebra & Gaussian K, 2D Boolean/offset paths, LM constraint solver, fuzz-safe OBJ/STL/PLY/SVG & `window.__bloodmagic` (`0.62 ms` native Metal) |
| **GPUI Agent Studio** | `docs/web_gpui_agent/` | `bm_gpui_bridge` + `bm_ui_inspector_mcp` + `bm_dock_layout_v2` + `bm_perf_profiler` | `17.7 KB` | ABI v5 swapchain/rings, semantic tree diff + NDJSON replay, tear-off Dock v2, CPU/GPU flamegraph & `window.__bloodmagic` (`0.83 ms` native Metal) |
| **Sync Telemetry Studio** | `docs/web_sync_telemetry/` | `bm_wire_rpc` + `bm_crdt_state` + `bm_timeseries_db` + `bm_event_replay` | `25.4 KB` | 19B CRC32C wire RPC w/ backpressure, 3-node CRDT convergence, Gorilla DoD+XOR LTTB TSDB, branching event replay DAG & `window.__bloodmagic` (`0.69 ms` native Metal) |
| **Data Query Studio** | `docs/web_data_query/` | `bm_fulltext_index` + `bm_btree_kv` + `bm_sql_lite` + `bm_json_query` | `22.4 KB` | BM25F inverted index w/ safe snippets, MVCC B+Tree range scans & CRC32C pages, embedded SQL JOIN/GROUP BY, JSONPath/jq-lite w/ redaction & `window.__bloodmagic` (`0.86 ms` native Metal) |
| **Vault CAS Studio** | `docs/web_vault_cas/` | `bm_crypto_hash` + `bm_compress_lz` + `bm_merkle_cas` + `bm_patch_diff` | `23.9 KB` | SHA-256/BLAKE2s/HKDF ladder, LZ4F/Delta/Huffman codecs w/ entropy, domain-separated Merkle CAS proofs & GC, BPD1 delta & 3-way merge & `window.__bloodmagic` (`0.81 ms` native Metal) |
| **Net Proto Studio** | `docs/web_net_proto/` | `bm_http_codec` + `bm_dns_wire` + `bm_pcap_inspect` + `bm_net_sim` | `25.6 KB` | HTTP/1.1 & RFC 6455 WS framing w/ smuggling guards, DNS/mDNS compression DoS guards, PCAP/BPF-lite flows, 3-hop AIMD/Gilbert-Elliott net sim & `window.__bloodmagic` (`0.78 ms` native Metal) |
| **Transport Raft Studio** | `docs/web_transport_raft/` | `bm_raft_core` + `bm_quic_frame` + `bm_tls_record` + `bm_sdp_rtp` | `24.8 KB` | 5-node Raft consensus w/ split-brain safety, RFC 9000 QUIC varint/frame codec, TLS 1.3 wire framing (not crypto), SDP/RTP/RTCP jitter & `window.__bloodmagic` (`0.79 ms` native Metal) |
| **AI Sandbox Studio** | `docs/web_ai_sandbox/` | `bm_tensor_ops` + `bm_bpe_token` + `bm_vector_ann` + `bm_expr_vm` | `27.8 KB` | F32/int8 tensor ops & RoPE, lossless byte-level BPE w/ UTF-8 & CRC32C, IVF-Flat vector ANN w/ recall@5, fuel-bounded BXVM v1 bytecode VM & `window.__bloodmagic` (`0.82 ms` native Metal) |
| **Robotics SLAM Studio** | `docs/web_robotics_slam/` | `bm_pid_mpc` + `bm_astar_grid` + `bm_kinematics_6dof` + `bm_lidar_slam` | `29.0 KB` | Anti-windup PID/Kalman/MPC-lite, inflated A*/Dijkstra/Theta* LOS planner, 6-DOF DH DLS-IK manipulator, 2D ICP/LogOdds/pose-graph SLAM & `window.__bloodmagic` (`1.01 ms` native Metal) |
| **Spatial Master Studio** | `docs/web_spatial_master/` | `bm_spatial_hrtf` + `bm_dynamics_master` + `bm_pitch_time` + `bm_granular_synth` | `23.6 KB` | Woodworth ITD/ILD HRTF & FOA ACN/SN3D, LR4 3-band dynamics & 4x true-peak limiter, phase-vocoder/WSOLA pitch-time, granular shimmer synth & `window.__bloodmagic` (`0.94 ms` native Metal) |
| **Policy Mesh Studio** | `docs/web_policy_mesh/` | `bm_policy_eval` + `bm_token_claims` + `bm_rate_governor` + `bm_circuit_mesh` | `25.3 KB` | Explicit-deny RBAC/ABAC w/ CIDR & BMPE v1, wire-only JWS claims audit (redacted, caller supplies crypto), 4 rate limiters + Vegas AIMD, circuit-breaker mesh & `window.__bloodmagic` (`0.83 ms` native Metal) |
| **Compiler Graph Studio** | `docs/web_compiler_graph/` | `bm_peg_parser` + `bm_graph_algos` + `bm_cron_sched` + `bm_schema_valid` | `26.9 KB` | Packrat PEG AST w/ left-rec & fuel guards, Tarjan SCC/Dijkstra/MST/Dinic graphs, 5-/6-field cron bitmasks, JSON Schema draft-2020-12 & `window.__bloodmagic` (`0.76 ms` native Metal) |
| **RF & Bus Studio** | `docs/web_rf_bus/` | `bm_rf_dsp` + `bm_fec_codec` + `bm_ble_gatt` + `bm_can_bus` | `29.3 KB` | Welch PSD/NCO/FIR IQ DSP, RS(255,223)/SECDED/Viterbi FEC, framing-only BLE 5.x GATT (no radio/crypto), CAN-FD/DBC/ISO-TP & `window.__bloodmagic` (`0.76 ms` native Metal) |
| **Vision & Doc Studio** | `docs/web_vision_doc/` | `bm_image_cv` + `bm_qr_barcode` + `bm_pdf_mini` + `bm_color_profile` | `31.7 KB` | Canny/Otsu/FAST CV, ISO 18004 V1–V4 QR + EAN-13/Code-128B, %PDF-1.4 xref verifier, P3/Rec.2020 OKLCH/HDR/WCAG & `window.__bloodmagic` (`0.82 ms` native Metal) |
| **Sci Compute Studio** | `docs/web_sci_compute/` | `bm_stats_prob` + `bm_linalg_dense` + `bm_opt_solver` + `bm_ode_sim` | `26.9 KB` | Statistical inference/OLS/bootstrap, LU/Cholesky/QR/Eig/SVD/pinv, BFGS/Nelder-Mead/2-phase Simplex LP, Lorenz/Kepler RK45/Verlet/stiff ODEs & `window.__bloodmagic` (`0.89 ms` native Metal) |
| **Reach Mesh Studio** | `docs/web_reach_mesh/` | `bm_reach_core` + `bm_reach_kit` + `bm_reach_media` + `bm_reach_client` | `15.1 KB` | Carrier-neutral Reach wire contract (13 ALPNs, AcceptGate `4001..4009`, stand-alone Door, framing-only), 7-rule conformance kit, AES67/video RTP, ConnectRace & `window.__bloodmagic` (`0.66 ms` native Metal) |
| **Reach Doors Studio** | `docs/web_reach_doors/` | `bm_reach_pairing` + `bm_reach_doors` + `bm_reach_wake` + `bm_reach_blobs` | `23.9 KB` | One-use invites & redacted key custody (framing-only), DoorSeatPool & WebTransport/WebRTC door framing + backpressure, 102B WoL/64-slot replay guard/Presence FSM, SHA-256 Merkle blobs & `window.__bloodmagic` (`0.71 ms` native Metal) |
| **Film Render Studio** | `docs/web_film_render/` | `bm_film_timeline` + `bm_motion_spring` + `bm_frame_render` + `bm_subtitle_caption` | `24.8 KB` | Programmable motion-film NLE (29.97 DF/60fps, precomps, CMX EDL/OTIO), closed-form springs & Catmull-Rom stagger, live 160x100 RGBA8 SDF rasterizer w/ FNV-1a locks, SRT/VTT karaoke captions & `window.__bloodmagic` (`0.72 ms` native Metal) |
| **Broadcast Show Studio** | `docs/web_broadcast_show/` | `bm_mp4_isobmff` + `bm_mpeg_ts` + `bm_dash_hls` + `bm_osc_dmx` | `24.8 KB` | ISO BMFF/CMAF box muxer & seek, 188B MPEG-2 TS PAT/PMT/PES & 33-bit PTS wrap, BOLA+EWMA HLS/DASH ABR (`<!DOCTYPE` XXE guard), framing-only OSC/DMX512/Art-Net 4/sACN & `window.__bloodmagic` (`0.77 ms` native Metal) |
| **Pipeline Ops Studio** | `docs/web_pipeline_ops/` | `bm_build_dag` + `bm_workflow_fsm` + `bm_config_toml` + `bm_template_ast` | `26.6 KB` | Content-addressed SHA-256 Kahn build DAG & critical path, durable CRC32C LIFO Saga FSM, 3-layer TOML/.env provenance (`[REDACTED]` secrets), XSS-safe sandboxed template AST & `window.__bloodmagic` (`0.69 ms` native Metal) |
| **Industrial Bus Studio** | `docs/web_industrial_bus/` | `bm_modbus_wire` + `bm_nmea_gnss` + `bm_syslog_cef` + `bm_gcode_cnc` | `31.8 KB` | Framing-only Modbus RTU/TCP FC01..16 bank, NMEA-0183/UBX GNSS polar sky-plot (redacted coords), W3C `traceparent` waterfall & 5-class CEF PII redactor, CNC G-code arc-bulge lookahead & `window.__bloodmagic` (`0.78 ms` native Metal) |
| **Audio Master Studio** | `docs/web_audio_master/` | `bm_audio_lufs` + `bm_audio_denoise` + `bm_audio_reverb` + `bm_audio_codec_pcm` | `30.7 KB` | ITU-R BS.1770-4/EBU R128 loudness & 4x true-peak normalizer, STFT Wiener/MMSE denoiser + 5-9 kHz de-esser + Hermite de-clicker, 8x8 Hadamard FDN reverb, BWF/RF64/Fixed-LPC lossless & `window.__bloodmagic` (`0.78 ms` native Metal) |
| **Quant Ledger Studio** | `docs/web_quant_ledger/` | `bm_ledger_double` + `bm_orderbook_lob` + `bm_quant_risk` + `bm_fix_wire` | `29.0 KB` | Exact Int128 SHA-256 hash-chained double-entry ledger & FX residual sweep, FIFO L2 matching engine, BSM Greeks/IV/VaR/CVaR/MaxDD, redacted FIX 4.4 framing (`framing_only:true`) & `window.__bloodmagic` (`0.77 ms` native Metal) |

## Repository Layout

```text
bloodmagic/
├── libs/
│   ├── core/          21 foundational crates (bm_core, bm_theme, bm_layout, bm_plugin, bm_effects, bm_signals, bm_anim, bm_a11y, bm_verify, bm_parallel, bm_app, bm_storybook, bm_perf_lab, bm_tokens, ...)
│   ├── gpu/           54 GPU, WGSL, font, optics, vector & 3D crates (metal, bm_gpu, bm_platform_gpu, bm_render_graph, bm_atlas_pack, bm_wgsl*, bm_optics, bm_font, bm_type, bm_text_shaper, bm_text_gpu, bm_ui_draw, bm_typeset, bm_stage_fx, ...)
│   ├── ui/            40 interactive UI, data-viz, editor & local-first crates (bm_studio, bm_chrome, bm_dock, bm_forms, bm_charts, bm_nodegraph, bm_table, bm_richtext, bm_crdt_text, bm_query, ...)
│   ├── ffi/            2 host ABI & sandbox crates (bm_cabi v4, bm_plugin_wasm)
│   ├── audio/          8 real-time DSP & sound crates (bm_audio, bm_sound, bm_drone, bm_voice_fx, ...)
│   ├── instruments/   15 tactile hardware & anthology crates (bm_splitflap, bm_patchbay, bm_lidar, bm_controls, bm_terminal, ...)
│   ├── magic/          5 kinetic Magic Page crates (bm_magic_motion, bm_magic_instruments, bm_magic_looks, bm_magic_map, bm_magic_world)
│   ├── maps/           Coordinates, tiles, terrain, star fields and plans (bm_geo, bm_map_tiles, bm_map_vector, bm_map_topo, bm_map_galaxy, bm_map_plans)
│   └── cinema/         3 programmatic video, motion-design & 3D cinema crates (bm_cinema_core, bm_motion_script, bm_scene_dsl)
├── tools/             Project scaffolding, shader compilation, Storybook and API generation
├── examples/          58 Blood examples + gpui_host_demo (Rust/GPUI)
├── rust/              bloodmagic-gpui safe Rust & GPUI integration crate
├── docs/              Browser studios, Storybook, generated API reference and guides
├── scripts/           compile_wgsl.sh, package_app.sh, bake_entity.py
└── web/               freestanding WASM build harness
```

## Workspace packages

### 163 libraries and 4 tools

#### UI components, typography, portable shaders and host integration

| Package | Role | Dependencies |
| --- | --- | --- |
| `bm_theme/` | **Theme tokens and motion** for PostIndustrial, Dark Aero, Obsidian Dark, Paper Light, Swiss Minimal and High Contrast. Includes edge profiles, contrast checks and critically damped motion. | Pure Blood (`caps: []`) |
| `bm_plugin/` | Zero-alloc (`caps: []`) **typed capability-scoped plugin registry**, deterministic lifecycle hook dispatcher & theme-aware extension contracts | `bm_theme` (`caps: []`) |
| `bm_layout/` | Zero-alloc (`caps: []`) **single-pass flexbox, split-pane & constraint geometry solver** over flat `f32` rect arenas | Pure Blood (`caps: []`) |
| `bm_chrome/` | Zero-alloc **window chrome, dockable tab strips, status bars & `Cmd+K` boundary-aware fuzzy command palette** with Apple Silicon Metal GPU renderer | `bm_theme`, `bm_ui_draw`, `metal`, `bm_core`, `bm_gpu`, `bm_type`, `bm_layout` |
| `libs/ui/bm_studio/` | **Shared studio panels and typography** for Metal canvases. Includes headers, animated tabs, fixed-point readings and packed draw commands. | `bm_theme`, `bm_ui_draw`, `bm_text_gpu` |
| `bm_charts/` | Persistent zero-realloc **4-pane GPU data-viz & telemetry charting engine**: 256-pt streaming area/spline + EMA, 1-2-5 Wilkinson ticks, 64-bar OHLCV candles, 8×3 spring latency bars & 32×16 bilinear thermal heatmap | `bm_theme`, `bm_ui_draw`, `metal`, `bm_core`, `bm_gpu`, `bm_type` |
| `bm_nodegraph/` | Pure-Blood (`caps: []`) **spatial DAG node-graph core** (cubic Bezier routing, magnetic port snapping, BFS cycle rejection, marquee select, undo/redo, minimap) + Apple Silicon Metal GPU compute renderer | `bm_theme`, `bm_ui_draw`, `metal`, `bm_core`, `bm_gpu`, `bm_type` |
| `bm_richtext/` | Pure-Blood (`caps: []`) **100,000-line `O(1)` virtualized rich-text / code & structured log editor core** (11-kind syntax tokenizer, critically-damped spring caret, `Cmd+F` search, undo/redo) + single-pass Metal GPU renderer | `bm_theme`, `bm_ui_draw`, `metal`, `bm_core`, `bm_type` |
| `bm_table/` | Pure-Blood (`caps: []`) **100,000-row virtualized sortable, filterable, column-resizable data grid & hierarchical tree-table core** + single-pass Metal GPU compute renderer | `bm_theme`, `bm_ui_draw`, `metal`, `bm_core`, `bm_type` |
| `bm_font/` | Cross-platform **zero-CoreText, zero-FFI (`caps: []`) pure-Blood TrueType/WOFF2 font loader, shaper, analytic Bezier R8 rasterizer & shelf atlas packer** feeding `bm_type` GPU JFA SDF (`OpenMono` OFL fonts bundled in `bm_font/assets/`) | `font_raster` (`woff`, `shape`, `font`, `brotli`) |
| `bm_optics/` | **Single-source WGSL (`shaders/bm_optics.wgsl`) physical edge-refraction, Snell chromatic dispersion & Fresnel liquid-glass material engine** with in-process pure-Blood `bnaga` 4-target cross-compilation (Metal 2.4 MSL, Vulkan SPIR-V `0x07230203`, DX12 HLSL SM 5.1, WebGPU WGSL), checked-in `generated/bm_optics.{metal,spv,hlsl}`, `scripts/compile_wgsl.sh` & zero-alloc Metal compute renderer | `metal`, `bm_core`, `bm_gpu`, `bnaga` |
| `bm_dock/` | Pure-Blood docking / tiling **multi-pane binary split-tree window manager & tab-strip primitive** (`src/dock.blood`, WASM-ready) + single-pass Apple Silicon Metal GPU compute renderer | `bm_theme`, `bm_ui_draw`, `metal`, `bm_core`, `bm_type` |
| `bm_forms/` | Pure-Blood **accessible form controls**: validated text inputs, OKLCH/HSV perceptual color picker, numeric scrubbers, searchable multi-tag combobox, spring check/radio groups + Metal GPU compute renderer | `bm_ui_draw`, `metal`, `bm_core`, `bm_type`, `bm_theme`, `bm_plugin` |
| `bm_overlay/` | Pure-Blood **cascading context menus, collision-aware popovers, focus-trapped modal dialogs & slide-over drawers, and hover-delay rich tooltips** + Metal GPU renderer | `bm_ui_draw`, `metal`, `bm_core`, `bm_type`, `bm_theme`, `bm_plugin`, `bm_layout` |
| `bm_timeline/` | Pure-Blood **multi-track keyframe, playhead scrubbing, cubic Bezier easing curve & clip sequencer** + single-pass Metal GPU compute renderer | `bm_ui_draw`, `metal`, `bm_core`, `bm_type`, `bm_theme`, `bm_plugin`, `bm_layout` |
| `bm_app/` | **Unified declarative application shell & extensible plugin runtime** composing `bm_theme`, `bm_plugin`, `bm_layout`, `bm_dock` & `bm_forms` (zero Metal/ObjC imports in `src/`) | `bm_theme`, `bm_plugin`, `bm_layout`, `bm_dock`, `bm_forms` |
| `bm_vector/` | Pure-Blood **2D vector paths, polygon triangulation with holes** (vendored MIT `bleeding-earcut` v0.1.0, `LICENSE.bleeding_earcut`), stroke expansion, linear/radial gradients, 33-icon UI library + Metal tiled compute triangle renderer | `math`, `metal` |
| `bm_wgsl/` | **4-shader single-source WGSL core primitive pipeline** (`surface_card`, `chart_primitives`, `node_wire`, `table_cell`) compiled via pure-Blood `bnaga` to Metal `.metallib`, Vulkan SPIR-V (`0x07230203`), DX12 HLSL & WebGPU WGSL | `bm_theme`, `metal`, `bm_core`, `bm_gpu`, `bnaga` |
| `bm_devtools/` | Pure-Blood **`Cmd+Shift+I` UI inspector core** (`caps: []`): box-model overlay, `FocusTree` tab-order visualizer & modal focus trap, WCAG AA/overlap/clip audit & 120-frame GPU waterfall profiler + Metal overlay renderer | `bm_ui_draw`, `metal`, `bm_core`, `bm_type`, `bm_theme`, `bm_plugin`, `bm_layout` |
| `bm_cabi/` | Stable MIT **C-ABI v4 host bridge** (`libbm_cabi.dylib`, `include/bm_gpui.h`, `BM_ABI_VERSION=4`): **10 live Metal widgets** with four host themes, **`bm_surface_get_mtl_texture` / `bm_surface_get_iosurface_ref` zero-copy handles** (`10/10` active) & **bidirectional `bm_signals` event bridge** (`bm_surface_sync_signal`/`get_signal`/`poll_signal_events`) | `metal`, `bm_core`, `bm_gpu`, `bm_theme`, `bm_layout`, `bm_plugin`, `bm_type`, `bm_charts`, `bm_nodegraph`, `bm_optics`, `bm_dock`, `bm_timeline`, `bm_devtools`, `bm_canvas_pro`, `bm_markdown`, `bm_tree`, `bm_effects`, `bm_signals` |
| `rust/bloodmagic-gpui/` | Standalone MIT **safe Rust + optional GPUI `Render` crate for ABI v4** (`BloodSurface`, `SurfaceHost`/`HeadlessHost`, `SignalBinding`/`SignalEvent`, `BloodMagicView`) wrapping `libbm_cabi.dylib` | Rust (`gpui` optional) |
| `bm_effects/` | Pure-Blood (`caps: []`) **UI `service` + composable `layer`/middleware/`bundle` context**, true **`linear struct` compile-time safety guards** (`FocusTrapGuard`, `UndoTxGuard`, `FrameScopeGuard`), `requires`/`ensures` contracts & scoped `std.mem.Arena` scratch helpers (`2.09 ns` linear guard) | `bm_theme`, `bm_plugin` |
| `bm_verify/` | **Formal verification, property fuzzing & `blood bench` gate** (`pkg/verify`): `verify.property` across `bm_theme`/`bm_layout`/`bm_vector`/`bm_dock`, exhaustive `bm_dock` `Model` + `sp.conform` proofs & `verify.breaks` mutation checks | `bm_theme`, `bm_layout`, `bm_dock`, `bm_vector`, `verify` |
| `bm_parallel/` | **`@derive(std.SoA)` columnar UI arenas, portable `std.simd` (`f32x4`) batch hit-test (`2.60×`) & sRGB luma (`4.24×`), structured concurrency** (`scope`/`fork`/`par_for_chunks_mut`/`par_map_dynamic`/`with_timeout`/`race`, **`6.58×`** 100K-row filter) & `PoolTasks` / `Tasks.Deterministic` + `SimClock` replay parity | `bm_theme`, `bm_layout` |
| `bm_signals/` | Pure-Blood (`caps: []`) **glitch-free depth-bucketed reactive DAG** (`SignalId`, `DerivedId`, `90.94 ns` diamond flush, `@budget(max_heap_allocs: 0)` propagation), **`linear` `SubscriptionGuard`/`BatchTxGuard`**, `requires`/`ensures` contracts & `pkg/verify` proofs | `verify` |
| `bm_anim/` | **Interruptible critically-damped springs, FLIP rect morphs & scroll momentum/rubberband** in `@derive(Copy, std.SoA)`, portable `std.simd` `f32x4` (**`5.45×`** speedup at 16K springs), `bm_effects` `WithReducedMotion` snap & `SimClock` replay tests | `bm_theme`, `bm_layout`, `bm_effects` |
| `bm_a11y/` | Pure-Blood (`caps: []`) **ARIA semantic accessibility tree** (28 roles, roving tabindex, modal trap, WCAG contrast audit, `1.1 µs` 256-node hit-test), **`bm_effects` `FocusService`/`AnnouncerService` + `linear` `LiveRegionGuard`**, C11 `include/bm_a11y.h` header & `verify.property` proofs | `bm_theme`, `bm_layout`, `bm_plugin`, `bm_effects`, `verify` |
| `bm_canvas_pro/` | Pure-Blood (`caps: []`) **infinite pan/zoom 2D spatial canvas** (`Camera2D`, exact zoom-to-cursor, `@derive(std.SoA)` + SIMD `f32x4` frustum culling `16K` in `6.2 µs`, snap guides, 8-handle resize & `verify.property` proofs) | `bm_theme`, `bm_layout`, `verify` |
| `bm_markdown/` | Pure-Blood (`caps: []`) **incremental streaming CommonMark/GFM parser & virtualized rich-doc engine** (`O(tail)` `append_chunk` `854 ns`, `32.5 ns` viewport slice, 160-trial `verify.property` stream equivalence) | `bm_theme`, `bm_layout`, `verify` |
| `bm_tree/` | Pure-Blood (`caps: []`) **100K-node virtualized outliner / file explorer** (`40B` nodes, ancestor-preserving fuzzy filter, multi-select, cycle-safe `Before`/`Inside`/`After` move, `2.71 ns` slice, `Model` + `verify.breaks` proofs) | `bm_theme`, `bm_layout`, `verify` |
| `bm_toast_sheet/` | **Physics-stacked swipe-to-dismiss toast manager, `CancelToken` task progress queue & 4-edge snap-detent drawers/sheets** (`6.48 ns` snap, `bm_anim` springs, `WithReducedMotion`, `linear` `ToastGuard`/`SheetOpenGuard` & `SimClock` tests) | `bm_theme`, `bm_layout`, `bm_plugin`, `bm_effects`, `bm_anim` |
| `bm_wgsl_suite/` | **5-shader single-source WGSL core primitive suite** (`dock_pane`, `form_control`, `overlay_surface`, `timeline_track`, `devtools_overlay`) compiled in-process via pure-Blood `bnaga` (`36.6 µs`) -> Metal `.metallib` (`41–301 µs`), Vulkan SPIR-V, DX12 HLSL & WebGPU WGSL | `bm_theme`, `metal`, `bm_core`, `bm_gpu`, `bnaga` |
| `bm_text_shaper/` | Pure-Blood (`caps: []`) **zero-CoreText UTF-8 grapheme cluster segmenter, UAX #14 line breaker, kerning/ligatures & dynamic LRU shelf glyph atlas** (`15.07 ns` hit, 4 `verify.property` fuzz proofs) over `bm_font` | `bm_font`, `bm_theme`, `bm_layout`, `verify` |
| `libs/gpu/bm_text_gpu/` | **Shaped text for Metal and WGSL** with an R8 glyph atlas, 16×16 tile binning, Inter, JetBrains Mono and optional IBM Plex Sans Condensed. `push_readout_top` reuses cached digits for changing values. | `bm_font`, `font_raster`, `metal`, `bm_core`, `bm_gpu`, `bnaga`, `verify` |
| `libs/gpu/bm_ui_draw/` | Pure-Blood (`caps: []`) **unified single-WGSL UI renderer** (square, chamfered and rounded panels, `Quad` with analytic `erf()` shadows, `Tri`, cubic `Stroke`, `Picture`, `Glyph`, linear premul alpha) compiled via `bnaga` to MSL/SPIR-V/HLSL/WGSL (`425.4 ns` 256-quad encode; inspired by CC0 `angiogram`) | `bm_theme`, `bnaga`, `abi`, `verify` |
| `libs/gpu/bm_typeset/` | Pure-Blood (`caps: []`) **multi-run styled paragraph typesetter** with bidi levels, tabular-figure locking, hanging indents, orphan fill & role slicing feeding `bm_text_gpu` (`11/11`, `9.49 µs` 1KB; inspired by CC0 `blood-note`) | `verify` |
| `libs/gpu/bm_stage_fx/` | Pure-Blood (`caps: []`) **auto-zoom camera, spring pointer trail, callout bubbles & astronomical sky/sun/moon-phase parallax shader prelude** (`8/8`, `126.8 ns` zoom, `747.9 ns` sky; inspired by MIT `bloodshot` + `lull`) | `math`, `motion`, `color`, `verify` |
| `bm_storybook/` | Pure-Blood (`caps: []`) **component story registry, edge previews, live `provide` theme and motion audit & RGBA visual diff gate** (FNV-1a hash, max channel delta, `verify.property` proofs) + static zero-CDN `docs/storybook/` | `bm_theme`, `bm_layout`, `bm_plugin`, `bm_effects`, `verify` |
| `bm_ime_input/` | Pure-Blood (`caps: []`) **IME composition state machine, dead keys, multi-touch gestures & chorded keymap trie** (`27.3 ns` chord lookup, `29.9 ns` gesture step, 2 `verify.property` proofs) | `bm_layout`, `bm_text_shaper`, `verify` |
| `bm_clipboard_dnd/` | Pure-Blood (`caps: []`) **typed MIME clipboard (`ClipboardService` + layers), spring drag ghosts & `linear` `DragSessionGuard`**, C11 `include/bm_clipboard_dnd.h` header (`2.05 ns` negotiate, `88.3 ns` 64-target drag step) | `bm_theme`, `bm_layout`, `bm_plugin`, `bm_effects`, `bm_anim`, `verify` |
| `bm_multiwindow/` | **DPI-aware multi-monitor topology, ProMotion pacing, tear-off `bm_dock` pane -> OS window -> re-dock & FNV-1a session restore** (`579.3 ns` tear-off/re-dock, `Model` + `verify.breaks` proofs) | `bm_theme`, `bm_layout`, `bm_dock`, `verify` |
| `bm_platform_gpu/` | Pure-Blood (`caps: []`) **cross-platform GPU backend contract & 4-target shader validator/reflector** (binary SPIR-V `0x07230203`, DX12 HLSL, Metal MSL, WebGPU WGSL over all 10 `bnaga` shaders, `15.0 µs` check) + C11 vtable `include/bm_platform_gpu.h` | `verify` |
| `bm_chat_stream/` | Pure-Blood (`caps: []`) **AI streaming conversation surface over native `md` + `mermaid` + `math.tex`**: collapsible reasoning, `CancelToken` tool calls, `10K`-turn virtual slice (`134 ns`), `bm_effects.AnnouncerService` & `verify.property` | `bm_theme`, `bm_layout`, `bm_effects`, `bm_anim`, `md`, `mermaid`, `math.tex`, `verify` |
| `bm_diff_viewer/` | **Code diff & review viewer over native `diff` + `syntax` + `fuzzy`**: unified/side-by-side hunks, staging, patch roundtrip, inline comments & `3.47 ns` virtual slice | `bm_theme`, `bm_layout`, `diff`, `syntax`, `fuzzy`, `verify` |
| `bm_data_inspector/` | Pure-Blood (`caps: []`) **structured data & binary header inspector over native `std.json` + `toml` + `yaml` + `binfmt` + `fuzzy`**: breadcrumbs, Mach-O/ELF/PE summaries, hex dump (`282 ns/row`) & 180-trial `verify.property` | `bm_theme`, `bm_layout`, `toml`, `yaml`, `binfmt`, `fuzzy`, `verify` |
| `bm_agent_canvas/` | **Multi-agent workflow DAG & Gantt trace board over native `graph` + `fuzzy` + `bm_signals`**: toposort, cycle rejection, Tarjan SCC, critical-path ms (`1.32 µs`), token/cost rollups & `verify.property` | `bm_theme`, `bm_layout`, `bm_signals`, `graph`, `fuzzy`, `verify` |
| `bm_grid_sheet/` | Pure-Blood (`caps: []`) **formula spreadsheet & pivot grid over native `decimal` + `csv` + `graph` + `bm_signals`**: A1 refs, `SUM`/`AVG`/`MIN`/`MAX`/`COUNT`/`IF`, cycle rejection, fill handle, freeze panes (`5.0 µs` 64-cell recalc) | `bm_theme`, `bm_layout`, `bm_signals`, `decimal`, `csv`, `graph`, `verify` |
| `bm_calendar_gantt/` | **Resource scheduler & Gantt dependency planner over native `graph` + `time`**: FS/SS CPM slack & critical path (`2.14 µs`), conflict scan (`4.32 µs`), recurrences & TZif v3 DST day snapping | `bm_theme`, `bm_layout`, `graph`, `time`, `verify` |
| `bm_chart_3d_geo/` | **Data-viz v2 over native `math` + `color` (Oklab/P3) + `kmeans`**: axial hexbin (`154.6 µs`/16K), 3D orbit projection, clustering & Viridis/Plasma/Turbo choropleth ramps | `bm_theme`, `bm_layout`, `math`, `color`, `kmeans`, `verify` |
| `bm_scene3d_gltf/` | Pure-Blood (`caps: []`) **ready-asset glTF 2.0 / GLB viewer core over native `math` + `materials` (OpenPBR) + `color` + `std.json`**: world transforms (`5.87 µs`/64 nodes), clips & ray-AABB pick (`364 ns`) | `bm_theme`, `bm_layout`, `math`, `materials`, `color`, `verify` |
| `bm_crdt_text/` | Pure-Blood (`caps: []`) **RGA collaborative text & LWW-register map CRDT** with out-of-order causal buffering, remote cursors, tombstone GC checks & 200-trial 3-peer `verify.property` SEC convergence proof (`7.79 µs` delta merge) | `bm_theme`, `bm_layout`, `verify` |
| `bm_state_persist/` | Pure-Blood (`caps: []`) **local-first snapshot & WAL engine over native `cbor` RFC 8949 + `verify`**: deterministic envelopes, framed WAL recovery, branching `HistoryTree`, schema migrations & `MemFs` crash-recovery tests (`553 ns` branch walk) | `bm_theme`, `bm_effects`, `cbor`, `verify` |
| `bm_query/` | **Reactive async data-fetching & cache invalidation engine over native `cache` + `schedule` + `bm_effects` + `bm_signals`**: SWR windows, tag/prefix invalidation, in-flight dedupe, optimistic `UndoTxGuard`, `CancelToken`/`with_timeout` & `SimClock` (`5.81 ns` cache hit) | `bm_effects`, `bm_signals`, `cache`, `schedule` |
| `bm_render_graph/` | Pure-Blood (`caps: []`) **declarative frame render-graph compiler over native `gpu` + `graph` + `ui.render_plan` + `verify`**: RAW/WAW/WAR hazard edges, dead-pass culling, barrier insertion, transient aliasing, `linear PassEncoderGuard` & `PassTiming` (`2.17 µs` 16-pass compile) | `gpu`, `graph`, `ui.render_plan`, `verify` |
| `bm_atlas_pack/` | Pure-Blood (`caps: []`) **multi-page GPU texture & 33-icon SDF atlas manager over native `gpu.LruIndex` + `verify`**: Skyline & Guillotine packing, mip-chain budgets, `linear AtlasPageGuard` dirty-rect uploads & non-overlap proof (`7.96 ns` hit fastpath) | `gpu`, `verify` |
| `bm_plugin_wasm/` | Pure-Blood (`caps: []`) **capability-gated WASM plugin host contract & fuel/step-budget ABI over native `abi` (`@derive(abi.C)`) + `bm_plugin` + `bm_effects`**: 0-import enforcement, cap ceiling, trap quarantine, hot-reload rollback, `linear WasmInvokeGuard` & C11 header (`1.75 ns` cap check) | `bm_theme`, `bm_plugin`, `bm_effects`, `abi`, `verify` |
| `bm_perf_lab/` | Pure-Blood (`caps: []`) **automated regression & quality gate suite over `bm_storybook` + `std.simd` `f32x4`**: WASM 0-import & tier-size validator, frame/memory micro-budgets, SIMD RMSE/PSNR visual diff, noise-floor hysteresis & coverage checker (`19.88 ns` WASM audit) | `bm_theme`, `bm_layout`, `bm_plugin`, `bm_effects`, `bm_storybook`, `verify` |
| `bm_cli_scaffold/` | [Starter generator](tools/bm_cli_scaffold/README.md) for desktop, WASM and GPUI projects. Use `--out` with a fresh directory. | Pure Blood (`caps: [.Env, .Fs, .Stdio]`) |
| `bm_docgen_cli/` | Generates the searchable [API reference](https://voidfab.github.io/bloodmagic/api/) from the libraries in `libs/`. | `bm_docgen`, `bm_storybook` |
| `bm_wgsl_codegen/` | Compiles nine registry shaders to WGSL, Metal, SPIR-V and HLSL. Run `./scripts/compile_wgsl.sh` before the full native suite. | `bm_wgsl`, `bm_wgsl_suite` |
| `bm_storybook_codegen/` | [Build or check the browser catalog](docs/guides/industrial-components.md#check-the-hosted-docs), the SVG sprite sheet and 18 reference panels from the Blood libraries. | `bm_storybook`, `bm_theme`, `bm_ui_draw`, `bm_font`, `bm_wm`, `bm_icon_pack` |
| `libs/magic/bm_magic_motion/` | Pure-Blood (`caps: []`) **Magic Page motion primitives over native `motion` + `verify`**: CRT `Boot`, circular `Arm` wavefront skin-flip w/ continuous mid-flight reversal, `FlingDeck`/`Coast`, 4-corner `FocusBracket`/`ValueKeys` & `.cues` `CueSheet`/`Flow` (`10/10`, `373.6 ns` wavefront) | `motion`, `verify` |
| `libs/magic/bm_magic_instruments/` | Pure-Blood (`caps: []`) **Magic Page kinetic instruments over native `math` + `motion` + `std.simd`**: `RingInstrument`/`RingStack`, `TrackPlot`/`Callout`, woven `Iris`, **2,000-dot SoA+SIMD `f32x4` `Swarm` (`7.15 µs`)**, `Skein`, 7-piece `Reticle`, `WireRoute`, `Well`, `ReadingBand`, `WaitingLine` & `Alarm` (`9/9`) | `math`, `motion`, `verify` |
| `libs/magic/bm_magic_looks/` | Pure-Blood (`caps: []`) **Magic Page visual looks & hand-overs over native `color` + `math`**: dual `Skins`/`Crossing`, `FanDial`, `Bone` & `Halftone` dot screens, 5×7 `DotType` & `SliceCut`, `LayerTilt`, `MacroCam` 3×3 homography (`484.5 ns`), `Relief`/`GlassSlab`, `RainMask`, `SwitchOff`/`Shatter` & `RiseChart` (`9/9`) | `color`, `math`, `verify` |
| `libs/magic/bm_magic_map/` | Pure-Blood (`caps: []`) **Meridian Island procedural map & multi-feed wall over native `noise` + `graph` + `color` + `math`**: `IslandField`/`Bathymetry`, `Survey`, `Isolines`/`TerrainLift`, `LabelDodger`, `Zones`/`Targets`, A* `Route`, `Footprint`, 1→7 `HexSplit` & 1+6 `FeedWall`/`FeedLooks` (`8/8`) | `noise`, `graph`, `color`, `math`, `verify` |
| `libs/magic/bm_magic_world/` | A `world.toml` loader, layout checks and deterministic data for the four Magic Console pages. Includes `industrial_bench`, `obsidian_bench` and `foundry_bay`. | `bm_theme`, `bm_layout`, `toml`, `color`, `verify` |
| `libs/maps/bm_geo/` | WGS 84, NAD83(2011), ITRF, Web Mercator, UTM, ECEF and local ENU. Coordinate epochs, NGS geoid grids, height checks, affine rasters, station and offset, LAS 1.2–1.4 records. | Pure Blood (`caps: []`) |
| `libs/maps/bm_map_tiles/` | PMTiles v3 header, Hilbert index, bounded byte ranges, gzip and Zstandard archives, tile raster extents, projections, wrapped viewport culling and LRU cache. | `bm_geo`, `gpu`, `math`, `verify` |
| `libs/maps/bm_map_vector/` | Bounded MVT geometry and attribute decoding. Geographic A* routing from source junctions and directed or two-way links. | `bm_geo`, `graph` |
| `libs/maps/bm_map_plans/` | Calibrated XY drawings, floor elevations, posts, beams, braces and orthographic wireframes. | — |
| `libs/maps/bm_map_topo/` | Terrain profiles, Horn gradients on oriented grids, Terrarium and Terrain RGB, procedural heightfields, hillshade, contours, band composites and Metal helpers. | `bm_geo`, `noise`, `color`, `math`, `verify` |
| `libs/maps/bm_map_galaxy/` | Pure-Blood (`caps: []`) **100K-star SoA+SIMD spiral galaxy & hyperlane engine**: `@derive(Copy, std.SoA)` barred 4-arm spiral catalog, `SpectralClass`/blackbody, nebulae/dust, `std.simd.f32x4` projection, Voronoi `SectorMap`, `graph.DiGraph` A* `HyperlaneNetwork`, star systems & `MSL_MAP_GALAXY_LIB` (`9/9`) | `graph`, `color`, `math`, `noise`, `verify` |
| `libs/cinema/bm_cinema_core/` | Pure-Blood (`caps: []`) **deterministic frame-exact video timeline engine**: rational `FrameRate` (`23.976`–`120` fps), `Timecode` round-trip, multi-track `Composition` w/ speed ramps & transitions, `BeatGrid` onset envelope, linear `RenderSessionGuard` & SRT/WebVTT export (`8/8`) | `timeline`, `motion`, `verify` |
| `libs/cinema/bm_motion_script/` | Pure-Blood (`caps: []`) **agent-writable shot-choreography & motion-design TOML DSL**: `CameraMove` rigs, `TitleCard`/`LowerThird`/`CalloutSpec`, pre-render `validate_script` diagnostics (safe-area, WCAG contrast, cadence, cues) & deterministic `eval_script_frame` (`8/8`, `173.8 ns`) | `toml`, `motion`, `math`, `color`, `verify` |
| `libs/cinema/bm_scene_dsl/` | Pure-Blood (`caps: []`) **agentic procedural 3D modeling, lighting & shot self-check DSL**: 7 indexed `MeshSoA` primitives, TRS scene graph, PBR `MaterialSpec`, 3-point `LightRig`, `CameraRig`, `audit_scene_frame` & `MSL_CINEMA_3D_LIB` (`7/7`) | `math`, `color`, `toml`, `verify` |
| `libs/gpu/bm_pathtrace/` | Pure-Blood (`caps: []`) **progressive Monte Carlo PBR path-tracer core**: 8-bin SAH BVH (`BvhNodeRow` SoA), Diffuse/Metallic/DielectricGlass/Emissive/Clearcoat GGX materials, Owen-Halton sampler, Russian roulette, Cornell Box & Glass Monolith scenes, `AccumBuffer`, ACES tonemap & `MSL_PATHTRACE_LIB` (`10/10`, `212 ns` BVH hit) | `math`, `color`, `verify` |
| `libs/core/bm_tokens/` | **Semantic design tokens** with Oklab ramps, alias validation and contrast checks. `post_industrial_tokens_styled` exports the selected edges and motion settings to Blood, CSS, WGSL and DTCG JSON. | `bm_theme`, `color`, `toml`, `verify` |
| `libs/ui/bm_plot/` | Pure-Blood (`caps: []`) **publication-grade scientific & statistical plot engine**: Wilkinson nice ticks (`Linear`/`Log10`/`SymLog`), 5 perceptual colormaps, `BoxStats`/IQR, Gaussian KDE, RK4 streamlines, marching-squares contours, radar, Sankey & escaped SVG export (`12/12`, `53 µs` contour) | `math`, `color`, `verify` |
| `libs/gpu/bm_fluid_fx/` | Pure-Blood (`caps: []`) **2D/2.5D Eulerian Stable Fluids Navier-Stokes solver**: semi-Lagrangian advection, curl-noise (`noise.Noise.simplex3`), vorticity confinement, buoyancy, Jacobi pressure projection, `std.simd.f32x4` & `MSL_FLUID_LIB` iridescent kernels (`8/8`, `15.7 µs` project) | `math`, `noise`, `color`, `verify` |
| `libs/gpu/bm_sdf3d/` | Pure-Blood (`caps: []`) **procedural CSG 3D SDF modeling & raymarch library**: sphere/box/round-box/torus/capsule/octahedron/gyroid/plane, smooth CSG, domain warps, tetrahedral normals, soft penumbra shadows, 5-tap AO, SSS, triplanar blend & `MSL_SDF3D_LIB` (`10/10`, `78 ns` eval) | `math`, `color`, `noise`, `verify` |
| `libs/ui/bm_layout_grid/` | Pure-Blood (`caps: []`) **CSS-Grid 2D track-sizing layout engine**: `Px`/`Fr`/`MinMax`/`Auto`/`FitContent`/`RepeatAutoFill`/`RepeatAutoFit`, named template areas, sparse/dense bin-packing, RTL mirroring, subgrid inheritance & hit-testing (`7/7`, `965 ns` auto-fit) | `verify` |
| `libs/core/bm_docgen/` | Pure-Blood (`caps: []`) **zero-dependency API doc extractor & zero-CDN HTML/Markdown generator**: `namespace`/`///`/`pub *` parser, ranked search index, strict XSS-safe `escape_html`, Markdown/HTML/JSON emitters (`6/6`, `2.04 µs` parse) | `verify` |
| `libs/gpu/bm_materials/` | Pure-Blood (`caps: []`) **seamless procedural PBR texture synthesis**: 7 tileable generators (brushed metal, ceramic tile, wood, concrete, fabric, basalt, carbon), wrapping Sobel normal/AO, height blend, UV warp & `MSL_MATERIALS_LIB` (`6/6`, `METAL_OK`) | `math`, `color`, `noise`, `verify` |
| `libs/gpu/bm_particles_gpu/` | Pure-Blood (`caps: []`) **SoA+SIMD particle, curl-turbulence & ribbon-trail VFX engine**: 5 emitter shapes, 6 force fields (`noise.Noise.curl3`), `std.simd.f32x4` stepper (`1.96×` speedup), `RibbonTrail` strip & `MSL_PARTICLES_LIB` (`8/8`, `METAL_OK`) | `math`, `noise`, `color`, `verify` |
| `libs/ui/bm_gestures/` | Pure-Blood (`caps: []`) **multi-pointer gesture recognizer & momentum engine**: slop/arena contention, Theil-Sen/Tukey `VelocityTracker`, iOS rubber-band overscroll, snap detents & `motion` spring settling (`9/9`, `16 ns` physics) | `motion`, `verify` |
| `libs/ui/bm_icon_pack/` | 48 stroke icons on a 24×24 grid with matching square, chamfered and rounded profiles. Includes an SVG path parser, vector and sprite exports, and antialiased R8 atlases. | `bm_theme`, `verify` |
| `libs/core/bm_ui_driver/` | Pure-Blood (`caps: []`) **AI-native app control, introspection & automation engine**: 23 semantic roles, deterministic `@eN` refs, compact LLM/JSON snapshots, selectors/hit-test, NDJSON/JSON-RPC command dispatcher, replay trace & MCP tool manifest (`11/11`, `2.96 µs` dispatch; C-ABI v4 + `--driver-stdio`/`--driver-script`/`--mcp-tools`) | `verify` |
| `libs/audio/bm_synth_dsp/` | Pure-Blood (`caps: []`) **polyphonic modular synth, FFT spectrum & WAV encoder**: PolyBLEP oscillators, ADSR, ZDF SVF, 8–16v `PolySynth` SoA, ping-pong delay, 4-ch FDN reverb, `std.simd.f32x4` soft-clip, 256/512-pt radix-2 FFT, loudness meter & WAV PCM16 (`11/11`, `30.8 µs` FFT) | `math`, `verify` |
| `libs/gpu/bm_postfx/` | Pure-Blood (`caps: []`) **HDR post-processing & grading pipeline**: dual-Kawase bloom, `ACES`/`AgX`/`KhronosPbrNeutral` tonemappers, tetrahedral 3D LUT, lift/gamma/gain grading, chromatic aberration, vignette, film grain, FXAA luma & `MSL_POSTFX_LIB` (`7/7`, `METAL_OK`, `10.9 ns` LUT) | `math`, `color`, `verify` |
| `libs/gpu/bm_rig_ik/` | Pure-Blood (`caps: []`) **skeletal FK, analytic 2-bone IK & FABRIK chain rig**: hierarchical `Skeleton`/palette matrices, pole-vector 2-bone IK (`117 ns`), cone-limited FABRIK (`3.59 µs`), `motion.Spring` `SpringChain`, pose slerp blend & biped gait (`11/11`) | `math`, `motion`, `verify` |
| `libs/gpu/bm_lsystem/` | Pure-Blood (`caps: []`) **stochastic/parametric 3D L-System & tubular mesh generator**: capped Lindenmayer rewrite, 3D turtle outputting `MeshSoA` + `LeafCloud`, tropism/curl sway & 5 presets (`Conifer`/`Willow`/`Coral`/`Truss`/`Lightning`) (`8/8`, `9.5–53 µs`) | `math`, `noise`, `color`, `verify` |
| `libs/gpu/bm_xpbd/` | Pure-Blood (`caps: []`) **XPBD 2D/3D cloth, rope & soft-body solver**: SoA+SIMD `f32x4` exact `alpha/dt²` compliance constraints, dihedral/cross bend, pins, sphere/floor colliders, wind/drag & normals (`7/7`, `211 µs` 16×16 cloth) | `math`, `verify` |
| `libs/ui/bm_motion_machine/` | Pure-Blood (`caps: []`) **Rive-style interactive animation state machine**: typed `Bool`/`Number`/`Trigger` inputs, interruptible crossfades, 1D blend trees, event log, cycle guard & `bm_ui_driver` `snapshot_json()` (`8/8`, `22 ns` blend tree) | `motion`, `verify` |
| `libs/audio/bm_spatial_audio/` | Pure-Blood (`caps: []`) **binaural 3D spatial audio & room acoustics engine**: Woodworth ITD/ILD HRTF, inverse-square attenuation, Doppler shift, 6-wall shoebox early reflections, occlusion LPF & zero-alloc mixer (`11/11`, `106 ns` HRTF) | `math`, `verify` |
| `libs/gpu/bm_reaction_fx/` | Pure-Blood (`caps: []`) **GPU Gray-Scott reaction-diffusion, CA & Voronoi growth**: double-buffered 9-point Laplacian stencil, 6 presets (`Coral`..`Solitons`), 4 palettes (incl. `DarkAeroAbyssal`) & `MSL_REACTION_LIB` (`5/5`, `METAL_OK`) | `math`, `color`, `noise`, `verify` |
| `libs/gpu/bm_voxel_gi/` | Pure-Blood (`caps: []`) **3D Amanatides-Woo DDA voxel raycaster, greedy quad mesher & 6-cone GI**: `Chunk32` cathedral/terrain/arch generators, corner AO & `MSL_VOXEL_GI_LIB` (`9/9`, `METAL_OK`, `101.9 ns` DDA) | `math`, `noise`, `color`, `verify` |
| `libs/gpu/bm_avatar_director/` | Pure-Blood (`caps: []`) **52-channel ARKit blendshape, viseme lip-sync & saccadic gaze director**: spring-damped `AvatarDirector`, 7 emotion presets, idle blink/breath & atomic JSON puppet parser (`8/8`, `830 ns` step) | `math`, `motion`, `verify` |
| `libs/ui/bm_shader_graph/` | Pure-Blood (`caps: []`) **visual DAG PBR/VFX shader node-graph compiler**: 22 typed nodes over `pkg/graph`, cycle/type rejection, dead-node pruning & deterministic WGSL + Metal MSL codegen (`8/8`, `METAL_OK`, `3.25 µs` WGSL) | `graph`, `verify` |
| `libs/core/bm_driver_suite/` | Pure-Blood (`caps: []`) **automated AI-driven E2E test runner & MCP workspace bundler**: NDJSON scenarios, flaky-hash detector, escaped JUnit XML/Markdown reports & MCP manifest JSON (`8/8`, `218 ns` bundle) | `verify` |
| `libs/gpu/bm_water_fft/` | Pure-Blood (`caps: []`) **Tessendorf Phillips/JONSWAP FFT ocean heightfield & Jacobian foam**: Cooley-Tukey 1D/2D IFFT (`SIMD f32x4`), choppy displacement, Schlick Fresnel, Beer-Lambert absorption & `MSL_WATER_LIB` (`9/9`, `METAL_OK`) | `math`, `noise`, `color`, `verify` |
| `libs/gpu/bm_mesh_ops/` | Pure-Blood (`caps: []`) **procedural TriMesh/QuadMesh geometry ops**: Loop & Catmull-Clark subdivision, Laplacian/Taubin smoothing, QEM spatial-grid decimation, manifold/Euler check & tangents (`10/10`) | `math`, `verify` |
| `libs/gpu/bm_volumetrics/` | Pure-Blood (`caps: []`) **participating media & volumetric twilight clouds**: Beer-Lambert transmittance, dual-lobe HG phase, powder effect, radial god-rays, IGN blue-noise dither & `MSL_VOLUMETRICS_LIB` (`10/10`, `METAL_OK`) | `math`, `noise`, `color`, `verify` |
| `libs/core/bm_mcp_server/` | Pure-Blood (`caps: []`) **MCP `2024-11-05` JSON-RPC 2.0 protocol server core**: fuzz-safe line parser, capability/URI traversal guards, progress notifications & NDJSON/Content-Length framing (`14/14`) | `verify` |
| `libs/gpu/bm_bvh_accel/` | Pure-Blood (`caps: []`) **8-bucket binned SAH binary BVH accelerator**: slab ray-AABB, Möller-Trumbore hit, shadow any-hit, box overlap & dynamic refit (`10/10`) | `math`, `verify` |
| `libs/gpu/bm_terrain_erosion/` | Pure-Blood (`caps: []`) **hydraulic droplet & thermal talus terrain erosion**: FBM/ridged gen, normals/AO/flow/sediment/biome splats & `MSL_TERRAIN_LIB` (`11/11`, `METAL_OK`) | `math`, `noise`, `color`, `verify` |
| `libs/audio/bm_audio_graph/` | Pure-Blood (`caps: []`) **modular real-time DSP audio graph over `pkg/graph`**: cycle detection, toposort, zero-alloc block mix, soft limiter & metering (`10/10`) | `math`, `graph`, `verify` |
| `libs/ui/bm_layout_flex/` | Pure-Blood (`caps: []`) **full CSS Flexbox layout solver**: row/col/reverse, multi-line wrap, justify/align, gap, min/max clamping & margins (`11/11`) | `verify` |
| `libs/gpu/bm_csg_solid/` | Pure-Blood (`caps: []`) **BSP-tree CSG solid booleans**: union, subtract, intersect, invert, depth cap, triangulation, signed volume & centroid (`10/10`) | `math`, `verify` |
| `libs/gpu/bm_navmesh/` | Pure-Blood (`caps: []`) **2D/2.5D polygon NavMesh & pathfinder**: portal edges, obstacle inflation, A* corridor & Simple Stupid Funnel smoother (`13/13`) | `math`, `verify` |
| `libs/ui/bm_svg_dom/` | Pure-Blood (`caps: []`) **SVG path & lightweight DOM parser/serializer**: `M/L/H/V/C/Q/Z`, `Mat2D` transform stack, Bezier flattening & tight bbox (`12/12`) | `verify` |
| `libs/gpu/bm_color_lut/` | Pure-Blood (`caps: []`) **3D/1D cinema color grading LUT**: `.cube` parser/writer, trilinear/tetrahedral, ASC CDL, presets & `MSL_COLOR_LUT_LIB` (`12/12`, `METAL_OK`) | `math`, `color`, `verify` |
| `libs/gpu/bm_sky_atmos/` | Pure-Blood (`caps: []`) **physical Rayleigh + Mie + Ozone sky scattering**: transmittance integration, sun disk limb darkening, aerial fog & `MSL_SKY_ATMOS_LIB` (`10/10`, `METAL_OK`) | `math`, `color`, `verify` |
| `libs/gpu/bm_decals/` | Pure-Blood (`caps: []`) **3D OBB decal projector**: normal-angle fade, edge feather, atlas UV remap, priority batch & `MSL_DECALS_LIB` (`10/10`, `METAL_OK`) | `math`, `color`, `verify` |
| `libs/ui/bm_command_palette/` | Pure-Blood (`caps: []`) **optimal DP fuzzy command palette**: word-boundary/camelCase bonuses, 2-stroke chord parser, MRU ranker & JSON snapshot (`12/12`) | `verify` |
| `libs/core/bm_undo_tree/` | Pure-Blood (`caps: []`) **branching non-linear undo/redo DAG tree**: coalescing, checkpoints, `diff_transition`, bounded pruning & JSON snapshot (`11/11`) | `verify` |
| `libs/gpu/bm_camera_rig/` | Pure-Blood (`caps: []`) **cinematic 3D camera rig**: orbit/fly/follow, Catmull-Rom spline rail, trauma² shake, view-proj & 6-plane frustum culling (`12/12`) | `math`, `motion`, `verify` |
| `libs/gpu/bm_lod_mesh/` | Pure-Blood (`caps: []`) **discrete & geomorphing LOD chain**: vertex-weld simplification, projected pixel error, hysteresis deadband & batch cull (`11/11`) | `math`, `verify` |
| `libs/ui/bm_color_harmony/` | Pure-Blood (`caps: []`) **OKLCH/Oklab harmony & accessibility workbench**: 5 harmonies, WCAG/APCA auto-fixer, Machado CVD sim & tonal ramps (`11/11`) | `math`, `color`, `verify` |
| `libs/core/bm_task_graph/` | Pure-Blood (`caps: []`) **deterministic DAG task scheduler over `pkg/graph`**: CPM slack, wave levels, N-worker lanes & Chrome Trace JSON (`13/13`) | `graph`, `verify` |
| `libs/gpu/bm_spline_mesh/` | Pure-Blood (`caps: []`) **3D spline & swept mesh extrusion**: Bezier/Catmull-Rom, arc-length LUT, Bishop vs Frenet frames, tube/ribbon/profile (`11/11`) | `math`, `verify` |
| `libs/gpu/bm_cloth_hair/` | Pure-Blood (`caps: []`) **XPBD hair/strand solver & shader**: curl wind, sphere/capsule collision, ribbon mesh & Kajiya-Kay/Marschner `MSL_HAIR_LIB` (`11/11`, `METAL_OK`) | `math`, `noise`, `color`, `verify` |
| `libs/ui/bm_table_pivot/` | Pure-Blood (`caps: []`) **RFC 4180 CSV/TSV & analytical pivot engine**: multi-key grouping, 8 aggs (`sum`/`mean`/`min`/`max`/`p50`/`p95`/`count`/`distinct`), stable sort & slice (`12/12`) | `verify` |
| `libs/core/bm_state_machine/` | Pure-Blood (`caps: []`) **hierarchical statecharts (HSM)**: nested substates, LCA exit/entry, shallow history, deferred queue & Mermaid v2 (`12/12`) | `verify` |
| `libs/gpu/bm_soft_shadows/` | Pure-Blood (`caps: []`) **CSM/PSSM soft shadow engine**: texel-snapped ortho bounds, 16-tap Poisson PCF, PCSS penumbra, VSM Chebyshev & `MSL_SHADOWS_LIB` (`10/10`, `METAL_OK`) | `math`, `color`, `verify` |
| `libs/gpu/bm_sdf_font_fx/` | Pure-Blood (`caps: []`) **SDF emblem/banner FX**: bevel lighting, multi-stop glow, contour rings, metallic sheen & `MSL_SDF_FX_LIB` (`11/11`, `METAL_OK`) | `math`, `color`, `verify` |
| `libs/ui/bm_rich_editor/` | Pure-Blood (`caps: []`) **structured block rich-text editor**: inline spans, checklists, XSS link guard, escaped HTML/MD/JSON export (`11/11`) | `verify` |
| `libs/audio/bm_midi_seq/` | Pure-Blood (`caps: []`) **MIDI sequencer & arpeggiator**: BPM tempo map, swing/groove, 4 arp modes & fuzz-safe SMF Format 0 codec (`12/12`) | `math`, `verify` |
| `libs/gpu/bm_gi_probes/` | Pure-Blood (`caps: []`) **L2 SH9 diffuse irradiance GI probes**: basis/projection/eval, trilinear probe grid, Chebyshev leak guard & `MSL_SH_PROBES_LIB` (`9/9`, `METAL_OK`) | `math`, `color`, `verify` |
| `libs/ui/bm_chart_network/` | Pure-Blood (`caps: []`) **force-directed & layered DAG network layout**: Barnes-Hut quadtree, springs, barycenter sweeps, pick & fit (`11/11`) | `math`, `graph`, `verify` |
| `libs/ui/bm_hotkey_router/` | Pure-Blood (`caps: []`) **scoped modal keymap & Vim leader router**: scope stack, 1–3 stroke sequences, conflict audit & JSON snapshot (`11/11`) | `verify` |
| `libs/core/bm_binary_pack/` | Pure-Blood (`caps: []`) **deterministic binary codec & TLV framer**: ULEB128/ZigZag varints, CRC32C Castagnoli, EOF/depth guards (`11/11`) | `verify` |
| `libs/gpu/bm_fluid_3d/` | Pure-Blood (`caps: []`) **3D Eulerian smoke/velocity solver**: buoyancy, vorticity confinement, Jacobi projection, raymarch slice & `MSL_FLUID_3D_LIB` (`12/12`, `METAL_OK`) | `math`, `color`, `verify` |
| `libs/gpu/bm_procedural_tex/` | Pure-Blood (`caps: []`) **seamless procedural PBR texture baker**: Worley, DomainWarpFbm, Hex, Brick, WovenCarbon, Sobel normals & `MSL_PROC_TEX_LIB` (`13/13`, `METAL_OK`) | `math`, `color`, `noise`, `verify` |
| `libs/ui/bm_spreadsheet_eval/` | Pure-Blood (`caps: []`) **reactive formula spreadsheet DAG**: `SUM`/`AVG`/`MIN`/`MAX`/`IF`/`ABS`/`ROUND`/`COUNT`, dirty recalc & `#CYCLE!` guard (`14/14`) | `graph`, `verify` |
| `libs/core/bm_regex_lite/` | Pure-Blood (`caps: []`) **linear-time Thompson NFA regex engine**: classes, anchors, escapes, bounded state caps, ReDoS-proof (`12/12`) | `verify` |
| `libs/core/bm_media_ingest/` | Pure-Blood (`caps: []`) **pluggable live video ingest contract**: NDI/SRT/SRTLA/HLS/RTSP/WebRTC/MP4/MKV/MOV, HLS parser, SRTLA bonding, jitter ring & URI redaction (`13/13`) | `verify` |
| `libs/gpu/bm_video_surface/` | Pure-Blood (`caps: []`) **GPU video converter & multiview mosaic**: NV12/UYVY/P010 BT.601/709/2020, tally borders & `MSL_VIDEO_SURFACE_LIB` (`13/13`, `METAL_OK`) | `math`, `color`, `verify` |
| `libs/core/bm_sensor_bus/` | Pure-Blood (`caps: []`) **SIGINT sensor, RF & IoT pub-sub bus**: MQTT `+`/`#` wildcards, NMEA GGA/KV/JSON decoders, EMA windows & alerts (`15/15`) | `verify` |
| `libs/core/bm_device_discovery/` | Pure-Blood (`caps: []`) **pluggable device/camera/UPnP/DB discovery registry**: SSDP parser, XXE-proof XML, mDNS TXT & strict URI secret redaction (`13/13`) | `verify` |
| `libs/audio/bm_audio_io/` | Pure-Blood (`caps: []`) **lossless audio codec & prober**: WAV/RF64/BWF, AIFF 80-bit, FLAC CRC-8/16 + Rice, Ogg/Opus/MP3/M4A, Kaiser sinc SRC & TPDF dither (`13/13`) | `verify` |
| `libs/audio/bm_audio_input/` | Pure-Blood (`caps: []`) **live audio capture engine**: backend registry, SPSC ring, PID drift, DC/gate strip, VAD & `PeakCache` mipmap (`13/13`) | `verify` |
| `libs/audio/bm_audio_meter/` | Pure-Blood (`caps: []`) **ITU-R BS.1770-4 / EBU R128 loudness meter**: M/S/I/LRA, 4x True Peak dBTP, M/S goniometer, 30-band RTA & audit (`15/15`) | `verify` |
| `libs/audio/bm_audio_dsp_pro/` | Pure-Blood (`caps: []`) **mastering spectral DSP**: radix-2 FFT/STFT, Wiener denoiser, 6-band RBJ EQ, bus comp, lookahead limiter & onset/BPM (`12/12`) | `verify` |
| `libs/audio/bm_audio_vqe/` | Pure-Blood (`caps: []`) **voice & room VQE engine**: NLMS AEC w/ double-talk freeze, mic-array beamformer, GCC-PHAT DOA, AGC2, de-esser & dereverb (`15/15`) | `verify` |
| `libs/audio/bm_audio_spectral/` | Pure-Blood (`caps: []`) **voice/acoustic spectral analysis**: Slaney/HTK Mel/MFCC, YIN F0/HNR/jitter/shimmer, LPC formants & `MSL_SPECTRAL_LIB` (`13/13`, `METAL_OK`) | `verify` |
| `libs/audio/bm_audio_ab_compare/` | Pure-Blood (`caps: []`) **objective A/B audio quality & defect suite**: lag align, SI-SDR, SegSNR, LSD, MCD, click/truncation detector, ABX & JSON/MD receipts (`13/13`) | `verify` |
| `libs/audio/bm_audio_capture_ui/` | Pure-Blood (`caps: []`) **capture & mastering UI models**: zoom/pan viewport, zero-crossing snap, marker tiers, routing matrix, latency waterfall & EQ nodes (`14/14`) | `verify` |
| `libs/gpu/bm_compositor_nodes/` | Pure-Blood (`caps: []`) **multi-pass node compositor over `pkg/graph`**: 7 blend modes, CbCr chroma key + spill, track mattes, blur/glow & `MSL_COMPOSITOR_LIB` (`16/16`, `METAL_OK`) | `graph`, `verify` |
| `libs/ui/bm_kinetic_type/` | Pure-Blood (`caps: []`) **per-glyph kinetic typography**: char/word/line split, 6 presets, `CubicBezier2D` path-tangent placement & `reduced_motion` snap (`18/18`) | `verify` |
| `libs/gpu/bm_optical_flow/` | Pure-Blood (`caps: []`) **2D optical flow & stabilization**: Harris corners, pyramidal Lucas-Kanade, dense SAD block-match, RANSAC fit & path smoothing (`13/13`) | `verify` |
| `libs/gpu/bm_video_scopes/` | Pure-Blood (`caps: []`) **broadcast grading scopes**: luma waveform, RGB parade, Rec.709 CbCr vectorscope, false-color IRE, CDL/LGG & `MSL_SCOPES_LIB` (`14/14`, `METAL_OK`) | `verify` |
| `libs/gpu/bm_nurbs_surf/` | Pure-Blood (`caps: []`) **parametric NURBS curves & surfaces**: Cox-de Boor, Boehm knot insertion, Gaussian/mean curvature, tessellation & `MSL_NURBS_LIB` (`14/14`, `METAL_OK`) | `verify` |
| `libs/gpu/bm_vector_path/` | Pure-Blood (`caps: []`) **precision 2D vector path engine**: adaptive cubic flatten, polygon Booleans (U/I/D/X), miter/bevel/round offsets & strokes (`13/13`) | `verify` |
| `libs/ui/bm_cad_constraints/` | Pure-Blood (`caps: []`) **2D parametric sketch constraint solver**: damped Levenberg-Marquardt over 9 constraint kinds + DOF report (`14/14`) | `verify` |
| `libs/core/bm_mesh_io/` | Pure-Blood (`caps: []`) **zero-dep 3D/2D geometry interchange codecs**: fuzz-safe OBJ, binary/ASCII STL (overflow guard), PLY, volume/area & XSS-safe SVG (`14/14`) | `verify` |
| `libs/ffi/bm_gpui_bridge/` | Pure-Blood (`caps: []`) **GPUI ABI v5 interop protocol**: triple-buffer swapchain w/ monotonic fences, SPSC input/command rings, `ThemeSyncPacket` & C11 header (`16/16`, `C11 OK`) | `verify` |
| `libs/core/bm_ui_inspector_mcp/` | Pure-Blood (`caps: []`) **AI semantic widget-tree differ & MCP**: locator queries, `diff_trees`, NDJSON `ActionScript` replay & tool manifest (`14/14`) | `verify` |
| `libs/ui/bm_dock_layout_v2/` | Pure-Blood (`caps: []`) **binary split-tree & tabbed leaf workspace**: 5-zone snap hit-test, tear-off/redock floating wins & lossless `DOCKV2 1` codec (`14/14`) | `verify` |
| `libs/core/bm_perf_profiler/` | Pure-Blood (`caps: []`) **multi-track CPU/GPU flamegraph profiler**: p50/p95/p99 stats, budget audit, regression verdicts & Chrome Trace/CSV export (`14/14`) | `verify` |
| `libs/core/bm_wire_rpc/` | Pure-Blood (`caps: []`) **hardened 19B framed wire RPC & JSON-RPC 2.0 mux**: Castagnoli CRC32C, sequence correlation, RTT EWMA & backpressure watermarks (`15/15`) | `verify` |
| `libs/core/bm_crdt_state/` | Pure-Blood (`caps: []`) **convergent replicated state primitives**: `VectorClock`, PN-Counter, add-wins OR-Set & LWW-Map w/ tombstones & JSON snapshot (`15/15`) | `verify` |
| `libs/core/bm_timeseries_db/` | Pure-Blood (`caps: []`) **time-series store & anomaly engine**: Gorilla DoD+XOR bit-exact f64 codec, LTTB downsampling, buckets & Welford z-score anomalies (`15/15`) | `verify` |
| `libs/core/bm_event_replay/` | Pure-Blood (`caps: []`) **branching time-travel event replay DAG**: periodic checkpoints, ADD/MOD/DEL diff, EVRP v1 codec & CRC32C tamper guards (`14/14`) | `verify` |
| `libs/core/bm_fulltext_index/` | Pure-Blood (`caps: []`) **BM25F inverted full-text search index**: UTF-8 tokenizer w/ byte spans, Porter-lite stemmer, phrase/boolean/prefix queries & XSS-safe snippets (`17/17`) | `verify` |
| `libs/core/bm_btree_kv/` | Pure-Blood (`caps: []`) **deterministic ordered B+Tree KV store**: leaf sibling range/prefix scans, MVCC snapshots + GC & `BTKV v1` CRC32C codec (`15/15`) | `verify` |
| `libs/core/bm_sql_lite/` | Pure-Blood (`caps: []`) **embedded relational SQL engine**: `SELECT`/`JOIN`/`GROUP BY`/`HAVING`/`ORDER`/`LIMIT`, 3-valued NULL logic, linear `LIKE`, `explain()` & CSV/JSON export (`16/16`) | `verify` |
| `libs/core/bm_json_query/` | Pure-Blood (`caps: []`) **bounded JSONPath & jq-lite query engine**: RFC 8259 codec, pipes/`map`/`select`/`del`, sensitive-key redaction & structural `diff_json` (`16/16`) | `verify` |
| `libs/core/bm_crypto_hash/` | Pure-Blood (`caps: []`) **cryptographic digest & KDF suite**: FIPS-180-4 SHA-256, RFC 7693 BLAKE2s-256, HMAC-SHA256, HKDF-SHA256, `ct_eq` & Base64/Hex codecs (`18/18`) | `verify` |
| `libs/core/bm_compress_lz/` | Pure-Blood (`caps: []`) **lossless compression & entropy suite**: LZ4 block/`LZ4F` frame w/ xxHash32 + zip-bomb cap, Delta+ZigZag+Varint `i64` & canonical Huffman (`17/17`) | `verify` |
| `libs/core/bm_merkle_cas/` | Pure-Blood (`caps: []`) **content-addressed store & Merkle tree**: domain-separated SHA-256 proofs, two-tree sync diff & pin/unpin mark-sweep GC (`17/17`) | `verify` |
| `libs/core/bm_patch_diff/` | Pure-Blood (`caps: []`) **binary delta, unified patch & 3-way merge**: `BPD1` rolling-hash delta w/ pre/post CRC32C, Myers diff & conflict markers (`20/20`) | `verify` |

#### GPU Compute, Typography, Tactile Controls, Optics, VFX, LIDAR, Physics & Anthology Libraries (`32` Packages)

| Package | Role | Dependencies |
| --- | --- | --- |
| `metal/` | Typed Apple Silicon Metal compute layer (`Device`, `Queue`, `Library`, `PipelineCache`, `Buffer`, `Encoder`, `BarrierScope`) | macOS `Metal` + `Foundation` |
| `bm_core/` | Paced frame runtime & telemetry: `FramePacer` (real OS sleep via `std.sys.Clock.sleep`), `FrameStats` (rolling EMA, mean/max GPU `µs`, FPS headroom), `DirtyLatch` (zero GPU work when paused & static) | Pure Blood (`std.sys.Clock`) |
| `bm_gpu/` | Persistent zero-realloc `ComputeSurface` (unified-memory BGRA8 output + uniform buffers + single reusable CPU staging buffer, strict reverse-order `close()`, `HardwareInfo`) | `metal`, `bm_core` |
| `bm_looks/` | Composable MSL GPU post-process look library (`StudioHdr`, `LiveAscii`, `BayerDither`, `PhosphorCrt`, `LedMatrix`) exporting `MSL_LOOKS_LIB` (`aces_filmic`, `bayer4x4`, `ascii_glyph_8x8`, `crt_aperture_grille`, `led_dot_matrix`, `bm_apply_look`) | Pure Blood |
| `bm_glass/` | Native panels and overlays for `ui.Window`. `PanelOptions` selects industrial panels or classic glass. `GlassPalette` supplies fonts, surfaces and controls. `WindowFrame.capture` reads the complete window at its backing resolution. | `bm_theme`, `ui 0.1.0` |
| `bm_canvas/` | Oscilloscopes, sparklines, gauges, meters and spectrum bars for `ui.canvas.Ctx`. Pass `.Industrial` for flat strokes and square ends. Each canvas has room for 128 triangles and 256 strokes. | `bm_theme`, `ui 0.1.0` |
| `bm_export/` | Reusable zero-PNG-disk 60 fps H.264 MP4 streamer (`Mp4Pipe`, `Mp4Config`, `build_ffmpeg_args`, `build_ffmpeg_args_with_audio`, `Mp4Pipe.open_with_audio`) + paced zero-alloc memory/CPU soak harness (`SoakReport`, `run_soak`, `read_self_rss_kb`) | `metal`, `bm_core`, `bm_gpu` |
| `bm_audio/` | Zero-alloc real-time procedural DSP & 8-band harmonic spectrum envelope generator (`Spectrum8`, 4 `AudioMode` drives: `VoiceCadence`, `AmbientPulse`, `TransientBurst`, `HarmonicSweep`, `step_spectrum`, `fill_waveform`, 24 kHz `synth_pcm16_chunk`) | Pure Blood |
| `bm_scene/` | Composable MSL 3D Raymarch & Optics Prelude (`OrbitCamera`, `MSL_SCENE_LIB`: `sd_sphere`, `sd_box`, `sd_torus`, `sd_octahedron`, `smin_poly`, `rot2`, `thin_film_iridescence`, `fresnel_schlick`, `studio_bokeh_field`, `bm_orbit_ray`) | Pure Blood |
| `bm_physics/` | Persistent multi-pass ping-pong Apple Silicon Metal GPU PDE engine (`PingPongField`: dual RGBA32F `state_a`/`state_b` ping-pong buffers, multi-substep single-command-buffer `step_and_shade()` with `BarrierScope.Buffers`, `reset_field()`, `inject_impulse()`, `read_state_f32()`, zero per-frame heap allocs, strict reverse-order `close()`) | `metal`, `bm_core` |
| `bm_wm/` | `SpatialWorkspace` manages dragging, focus, viewport motion and spatial, tiled or cascade layouts. Critically damped transitions support an immediate reduced-motion path. | `bm_theme` |
| `bm_tactile/` | Zero-alloc physical hardware control kinematics (`ConsoleHardware`, `RotaryDial`, ballistic analog VU meters, 10.5" NAB reel-to-reel tape pack radius conservation, Bakelite toggle & degauss state machines, physical hit-testing) | Pure Blood |
| `bm_episode/` | Zero-alloc interactive story-beat director (`eval_director`, 4-act 24 s timeline `Calibration`/`Carrier`/`Breach`/`TapeEnd`, branching choices `BoostCarrier`/`CutBreaker`, diegetic CRT broadcast captions, progressively typed thermal field logs) | Pure Blood |
| `bm_sound/` | Deterministic 48 kHz stereo 16-bit PCM procedural analog-horror soundtrack synthesizer (`synthesize_soundtrack`, RIFF/WAVE writer `write_wav_file`, frame-locked 60 Hz `EnvelopeTable` for exact audio-visual VU & shader coupling) | Pure Blood (`std.sys.Fs`) |
| `bm_scene3d/` | Zero-alloc 3D linear algebra, camera & flight-instrument math (`Vec3`, `Vec4`, `Quat`, `Mat4`, `PerspectiveCamera`, `project_point`, `project_segment`, `FdaiGimbal` 3-axis quaternion flight director attitude indicator) | Pure Blood |
| `bm_camcorder/` | Zero-alloc handheld camcorder kinematics, optics & NightShot shader library (`CamcorderRig` gait/breathing/startle/flashlight springs, `AutoIris` exposure & highlight bloom, `FocusRing` AF hunting & CoC, `CassetteDeck` + `format_timecode_hhmmssff`, composable `MSL_CAMCORDER_LIB`: `bm_cam_barrel_uv`, `bm_cam_nightshot`, `bm_cam_flashlight_cone`, `bm_cam_vhs_glitch`, `bm_cam_osd_frame`) | Pure Blood |
| `bm_bathysphere/` | Zero-alloc deep-sea marine instrumentation & P7 sonar kinematics (`BathysphereHardware`, `BrassDial`, damped `MarineGauge`, ballast/floodlight toggle state machines, pointer hit-testing) | Pure Blood |
| `bm_terminal/` | Zero-alloc 64×24 character-cell CRT terminal, DEC front-panel & acoustic modem library (`TerminalGrid`, `FrontPanel` sense switches & bus LEDs, `PhosphorPalette`, Bell-103 `FskModulator` + teletype/flyback/core-hum DSP, composable `MSL_TERMINAL_LIB`: `bm_term_glyph`, `bm_term_glyph_halo`, `bm_term_barrel_uv`, `bm_term_eval_pixel`, `bm_term_draw_led_row`) | Pure Blood |
| `bm_stripchart/` | Zero-alloc 4-channel galvanometer strip-chart recorder & glowing Nixie tube bank (`StripChart`, damped `PenArm`, 256-sample packed rings `pack_traces_f32`, `NixieBank` multi-digit cathode glow decay, composable `MSL_STRIPCHART_LIB`: `bm_strip_paper_bg`, `bm_strip_eval_trace`, `bm_nixie_glyph_sdf`, `bm_nixie_digit`) | Pure Blood |
| `bm_tilering/` | Zero-alloc curved 3D CRT monitor carousel, analytical raycast & spatial stereo panning (`TileRing`, `RingTile`, `TilePose`, `raycast_ring_hit`, `spatial_audio_pan`, `ring_default_camera`, composable `MSL_TILERING_LIB`: `bm_ring_intersect_panel`, `bm_ring_bezel_frame`) | `bm_scene3d` |
| `bm_type/` | Apple Silicon **dual-backend Jump-Flood GPU Signed-Distance-Field (SDF) 6-material typography engine** supporting both zero-CoreText pure-Blood `bm_font` (`TypeFontMode.PureBlood`, `rasterize_text_rect_with_font`, `rasterize_with_face`) and backwards-compatible macOS CoreText (`TypeFontMode.CoreText`) | `metal`, `bm_core`, `bm_font`, macOS `CoreText` / `CoreGraphics` |
| `bm_controls/` | Zero-alloc **3D PBR sculpted mechanical & optical hardware control library** (`SculptedKeycap`, `OpticalFlipGuard` two-step 0–115° safety interlock, `CncEncoder` 24-LED collar & detents, `PrecisionFader`, `ToggleBreaker`, `StudioLight`, 48 kHz procedural mechanical foley synth `FoleyWavBundle`, composable `MSL_CONTROLS_LIB`: `bm_shade_keycap`, `bm_shade_cnc_encoder`, `bm_shade_precision_fader`, `bm_shade_toggle_breaker`, `bm_shade_optical_flip_guard`) | Pure Blood |
| `bm_footage/` | Zero-alloc **4-camera found-footage, CCTV, FLIR thermal & Betacam optics engine** (`FootageSwitcher`, `Viewpoint`: Bodycam / CCTV / Thermal / Broadcast + quad-view split, `BodycamMotion`, `CctvTrackBox`, `quantize_cctv_time`, `thermal_norm`, composable `MSL_FOOTAGE_LIB`: `bm_ftg_fisheye_uv`, `bm_ftg_bodycam_grade`, `bm_ftg_cctv_grade`, `bm_ftg_thermal_ironbow`, `bm_ftg_thermal_grade`, `bm_ftg_betacam_grade`, `bm_ftg_apply_cut_static`) | Pure Blood |
| `bm_drone/` | Zero-alloc **48 kHz stereo 16-bit PCM dark-ambient horror soundscape engine** (`DroneRig`, `sample_sub_drone`, `sample_bowed_metal`, `sample_phantom_choir`, 4-viewpoint `sample_perspective_bed`, `sample_cut_burst`, `sample_drone_mix`, `write_wav_header`, `write_pcm16_stereo`) | Pure Blood |
| `bm_dossier/` | Zero-alloc **1974 archival microfiche, cotton-paper dossier & UV inspection optics library** (`MicroficheCarriage` critically damped pan/zoom/focus & tungsten lamp warmth, `InspectionLoupe` UV reveal beam, `RedactionMask` 8-bar fluorescence decay, composable `MSL_DOSSIER_LIB`: `bm_dos_microfiche_optics`, `bm_dos_cotton_paper`, `bm_dos_redaction_bar`, `bm_dos_optical_loupe`, `bm_dos_loupe_refract_uv`, `bm_dos_rubber_stamp`) | Pure Blood |
| `bm_voice_fx/` | Zero-alloc **48 kHz stereo speech-formant, PA intercom, analog tape, binaural ITD/ILD & shortwave Morse DSP library** (`PhonemeVoice`, `sample_whisper_phrase`, `PaIntercom`, `TapeProcessor` wow/flutter/hiss/saturation, `BinauralPanner` azimuth/elevation ITD+head-shadowing, `MorseKeyer` / `encode_morse_timings` / `sample_shortwave_morse`) | Pure Blood |
| `bm_entity/` | Zero-alloc **multi-sensor photographic/sprite entity actor & `.bment` atlas library** + **`scripts/bake_entity.py`** prep tool (`EntityActor`, `SensorProfile` Bodycam/CCTV/Thermal/NightShot-IR gating, `step_blink_stalker`, `project_entity_screen`, `pose_atlas_tile`, composable `MSL_ENTITY_LIB`: `bm_ent_composite_visible_anim`, `bm_ent_composite_thermal`, `bm_ent_composite_ir_eyeshine`) | Pure Blood (+ Python `scripts/bake_entity.py`) |
| `bm_vfx/` | Persistent zero-realloc **16,384-particle Apple Silicon Metal GPU VFX & atmospheric shader engine** (`ParticleSystem` 4-mode `AshGodRays`/`FrostStorm`/`VoronoiShatter`/`ElectroSwarm` curl-noise advection + volumetric scatter + anamorphic streaks, composable `MSL_VFX_LIB`: `bmx_curl_noise_2d`/`3d`, `bmx_voronoi_fracture`, `bmx_volumetric_godrays`, `bmx_glass_raindrop_trail`, `bmx_electro_arc`, `bmx_aces_filmic`) | `metal`, `bm_core` |
| `bm_lidar/` | Persistent zero-realloc **65,536-point real-time 3D volumetric LIDAR & acoustic echo mapper** on Apple Silicon Metal compute (`LidarRenderer`, `LidarRig`, `SweepMode` `HorizontalFan`/`VerticalSlice`/`RadialPing`/`SpiralBurst`, `LidarPalette`, `ScenePreset`, `query_anomaly_alert`, `query_center_ray`, `project_point_3d`, composable `MSL_LIDAR_LIB` + `bm_lidar.metal`) | `metal`, `bm_core`, `bm_gpu` |
| `bm_lighting/` | Persistent zero-realloc **2D raymarched SDF shadow-casting lightmap, soft penumbra & volumetric dust-beam engine** on Apple Silicon Metal compute (`ShadowRenderer`, `LightRig`, `OccluderDesc` up to `64` occluders, `LightDesc` up to `16` lights — flashlight/beacon/fluorescent/anomaly, composable `MSL_LIGHTING_LIB` + `bm_lighting.metal`) | `metal`, `bm_core` |
| `bm_patchbay/` | Persistent zero-realloc **Verlet catenary patch-cord physics (`16` cables × `16` nodes, `32` TRS jacks), modular signal routing graph & Apple Silicon Metal GPU cable/TRS jack renderer** (`PatchBay`, `PatchRenderer`, `JackDesc`, `CableState`, `CableStyle`, `HitTarget`, composable `MSL_PATCHBAY_LIB` + `src/bm_patchbay.metal`) | `bm_theme`, `bm_ui_draw`, `metal`, `bm_core`, `bm_gpu` |
| `bm_splitflap/` | Persistent zero-realloc **3D gravity-hinged Solari split-flap mechanical departure board (`6×24` = `144` drums, 48-char wheel), 14-segment Futaba VFD phosphor grid & stacked-cathode IN-18 Nixie tube bank** on Apple Silicon Metal compute (`SplitFlapBoard`, `SplitFlapRenderer`, `FlapColor`, `VfdStrip`, `NixieBank`, composable `MSL_SPLITFLAP_LIB`) | `metal`, `bm_core`, `bm_gpu`, `bm_type` |

### 58 Blood examples and the Rust GPUI demo

#### Core UI components, cross-platform typography and data visualization

| Example | Role | Packages Used |
| --- | --- | --- |
| `examples/chrome_workbench/` | **`CHROME WORKBENCH // WORKSPACE SHELL & CMD+K PALETTE`** — Interactive Apple Silicon Metal GPU desktop workbench showcasing `bm_layout` constraint splits, `bm_chrome` dockable tabs, status bar, fuzzy `Cmd+K` palette & JFA SDF chrome typography | `bm_theme`, `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_drone`, `bm_layout`, `bm_chrome`, `ui` |
| `examples/chart_studio/` | **`CHART STUDIO // 4-PANE GPU DATA-VIZ WORKBENCH`** — Full-bleed Apple Silicon Metal GPU charting studio on `bm_charts` (streaming splines + EMA, OHLCV candlesticks, spring bar groups, bilinear thermal heatmap, cursor-anchored zoom) | `bm_theme`, `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_charts`, `ui` |
| `examples/nodegraph_studio/` | **`NODEGRAPH STUDIO // SPATIAL SHADER & AUDIO DAG`** — Interactive Metal GPU node-graph editor on `bm_nodegraph` (magnetic cubic Bezier wiring, typed port validation, cycle rejection, marquee selection, minimap & undo/redo) | `bm_theme`, `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_nodegraph`, `ui` |
| `examples/code_canvas/` | **`CODE CANVAS // 100,000-LINE GPU CODE & LOG INSPECTOR`** — Interactive Metal GPU virtualized code/log editor on `bm_richtext` (100K lines at 60 fps, 11-kind syntax highlighting, spring caret, `Cmd+F` search & minimap scrubber) | `bm_theme`, `metal`, `bm_core`, `bm_export`, `bm_type`, `bm_richtext`, `ui` |
| `examples/portable_type_demo/` | **`PORTABLE TYPE DEMO // ZERO-CORETEXT PURE-BLOOD WOFF2 -> GPU JFA SDF`** — Cross-platform `bm_font` (`OpenMono` WOFF2/Brotli + analytic R8 rasterization, zero CoreText FFI) feeding `bm_type` 11-pass GPU JFA SDF 6-material Retina 2x typography | `metal`, `bm_font`, `bm_type` |
| `examples/datagrid_studio/` | **`DATAGRID STUDIO // 100,000-ROW GPU DATA GRID & TREE INSPECTOR`** — Interactive Apple Silicon Metal GPU virtualized 100K-row fleet/process telemetry table & hierarchical tree-table on `bm_table` (sorting, live filtering, resizable columns) | `bm_theme`, `metal`, `bm_core`, `bm_export`, `bm_type`, `bm_table`, `ui` |
| `examples/dock_studio/` | **`DOCK STUDIO // MULTI-PANE BINARY SPLIT-TREE WORKBENCH`** — Interactive Metal GPU docking/tiling window manager & tab-strip studio on `bm_dock` (5-zone drag/merge, gutter resize, zoom, presets and a rolling GPU and host timing plot) | `bm_theme`, `metal`, `bm_core`, `bm_export`, `bm_type`, `bm_dock`, `ui` |
| `examples/form_studio/` | **`FORM STUDIO // ACCESSIBLE CONTROLS & OKLCH PICKER`** — Interactive Metal GPU forms studio on `bm_forms` (validated inputs, numeric scrubbers, multi-tag combobox, OKLCH/HSV color picker, spring check/radio groups) | `metal`, `bm_core`, `bm_export`, `bm_type`, `bm_theme`, `bm_plugin`, `bm_forms`, `ui` |
| `examples/overlay_studio/` | **`OVERLAY STUDIO // MENUS, POPOVERS, MODALS & TOOLTIPS`** — Interactive Metal GPU overlay studio on `bm_overlay` (cascading context menus, collision-aware popovers, focus-trapped modals/drawers, rich tooltips) | `metal`, `bm_core`, `bm_export`, `bm_type`, `bm_theme`, `bm_plugin`, `bm_layout`, `bm_overlay`, `ui` |
| `examples/timeline_studio/` | **`TIMELINE STUDIO // MULTI-TRACK KEYFRAME & CURVE SEQUENCER`** — Interactive Metal GPU animation timeline studio on `bm_timeline` (keyframes, playhead scrubbing, cubic Bezier easing curves, clips) | `metal`, `bm_core`, `bm_export`, `bm_type`, `bm_theme`, `bm_plugin`, `bm_layout`, `bm_timeline`, `ui` |
| `examples/vector_studio/` | **Vector Studio** renders paths, strokes, gradients, icon sheets and triangulated shapes with holes. It supports 1× and 2× text and geometry. | `metal`, `bm_core`, `bm_export`, `bm_vector`, `bm_theme`, `bm_studio`, `bm_text_gpu` |
| `examples/devtools_studio/` | **`DEVTOOLS STUDIO // CMD+SHIFT+I INSPECTOR & PROFILER`** — Interactive Metal GPU UI inspector showcasing `bm_devtools` (box-model overlay, `FocusTree` tab-order graph, modal focus trap, WCAG AA audit & 120-frame waterfall) | `metal`, `bm_core`, `bm_export`, `bm_type`, `bm_theme`, `bm_plugin`, `bm_layout`, `bm_devtools`, `ui` |
| `examples/blood_workbench/` | **Blood Workbench** combines a code editor, telemetry, a 100,000-row grid and an inspector. It charts GPU time and throughput from the last 128 completed Metal dispatches. | `metal`, `bm_core`, `bm_export`, `bm_text_gpu`, `bm_theme`, `bm_ui_draw`, `bm_plugin`, `bm_layout`, `bm_dock`, `bm_richtext`, `bm_charts`, `bm_table`, `bm_forms`, `bm_overlay`, `bm_app`, `bm_vector`, `ui` |
| `examples/signature_showcase/` | **Aetheria** combines an optics deck, six-node graph and four-track timeline. Choose Industrial, Obsidian Prism, Paper Optics or Nord Glass. | `metal`, `bm_core`, `bm_export`, `bm_text_gpu`, `bm_theme`, `bm_ui_draw`, `bm_plugin`, `bm_layout`, `bm_dock`, `bm_nodegraph`, `bm_timeline`, `bm_optics`, `bm_vector`, `bm_charts`, `bm_overlay`, `bm_app`, `ui` |
| `examples/gpui_host_demo/` | [GPUI host demo](examples/gpui_host_demo/) with ten selectable Metal widgets, four themes, live signal sync and a 2× `--headless-proof` contact sheet | `rust/bloodmagic-gpui`, `bm_cabi`, `gpui` |
| `examples/effects_studio/` | **Effects Studio** shows theme and motion middleware, linear guards, parallel benchmarks and verification results. Press `M` to toggle reduced motion. | `metal`, `bm_core`, `bm_export`, `bm_text_gpu`, `bm_theme`, `bm_studio`, `bm_plugin`, `bm_layout`, `bm_dock`, `bm_vector`, `bm_effects`, `bm_parallel`, `bm_verify`, `verify`, `ui` |
| `examples/prism_canvas/` | **Prism Canvas** combines a spatial canvas, Markdown, a tree, sheets, charts, accessibility and developer tools. Its theme switcher covers all six native presets. | `metal`, `bm_core`, `bm_text_gpu`, `bm_theme`, `bm_studio`, `bm_export`, `bm_layout`, `bm_plugin`, `bm_effects`, `bm_signals`, `bm_anim`, `bm_a11y`, `bm_canvas_pro`, `bm_markdown`, `bm_tree`, `bm_toast_sheet`, `bm_devtools`, `bm_charts` |

#### Graphics, instruments and film

| Example | Role | Packages used |
| --- | --- | --- |
| `examples/magic_page/` | **Magic Console** with Pulse, Sky, Fleet and Signal views, a procedural island and a multichannel feed wall. | `metal`, `bm_core`, `bm_gpu`, `bm_text_gpu`, `bm_export`, `bm_theme`, `bm_studio`, `bm_layout`, `bm_magic_motion`, `bm_magic_instruments`, `bm_magic_looks`, `bm_magic_map`, `bm_magic_world`, `math`, `color` |
| `examples/field_survey/` | [Field survey](docs/guides/field-survey.md) exports profiles and LiDAR class counts. [Control examples](docs/guides/survey-control.md) transform frames and convert ellipsoid and NAVD88 heights offline. | `bm_geo`, `bm_map_tiles`, `bm_map_topo`, `image` |
| `examples/map_atlas_studio/` | **Map Atlas Studio** with tile indexing, terrain, projections and galaxy views. | `bm_studio`, `metal`, `bm_core`, `bm_gpu`, `bm_text_gpu`, `bm_export`, `bm_theme`, `bm_layout`, `bm_map_tiles`, `bm_map_topo`, `bm_map_galaxy`, `bm_ui_driver`, `math`, `color`, `graph` |
| `examples/pathtrace_studio/` | **Pathtrace Studio** with a progressive renderer, a design token inspector and scientific plots. | `bm_studio`, `metal`, `bm_core`, `bm_gpu`, `bm_text_gpu`, `bm_export`, `bm_pathtrace`, `bm_tokens`, `bm_plot`, `bm_theme`, `bm_layout`, `math`, `color` |
| `examples/fluid_sdf_studio/` | **Fluid + SDF Studio** with dye advection, signed distance fields, grid layout and API documentation. | `bm_studio`, `metal`, `bm_core`, `bm_gpu`, `bm_text_gpu`, `bm_export`, `bm_fluid_fx`, `bm_sdf3d`, `bm_layout_grid`, `bm_docgen`, `bm_theme`, `bm_layout`, `math`, `color` |
| `examples/materials_vfx_studio/` | **Materials & VFX Studio** with procedural textures, particles, gesture inspection and a vector icon library. Use `--export-icons PATH` to save the SVG sheet with the active edges. | `bm_studio`, `metal`, `bm_core`, `bm_gpu`, `bm_text_gpu`, `bm_export`, `bm_materials`, `bm_particles_gpu`, `bm_gestures`, `bm_icon_pack`, `bm_theme`, `bm_layout`, `bm_ui_driver`, `math`, `color`, `noise`, `motion` |
| `examples/synth_rig_studio/` | **Synth & Rig Studio** with synthesis, post-processing, inverse kinematics and procedural growth. | `bm_studio`, `metal`, `bm_core`, `bm_gpu`, `bm_text_gpu`, `bm_export`, `bm_synth_dsp`, `bm_postfx`, `bm_rig_ik`, `bm_lsystem`, `bm_theme`, `bm_layout`, `bm_ui_driver`, `math`, `color`, `noise`, `motion` |
| `examples/cinema_reel/` | **Cinema Reel** composes five shots and exports subtitles and video. Use `--proof` for a still from each shot. | `metal`, `bm_core`, `bm_gpu`, `bm_text_gpu`, `bm_export`, `bm_cinema_core`, `bm_motion_script`, `bm_scene_dsl`, `bm_theme`, `bm_layout`, `math`, `color`, `motion`, `timeline`, `toml` |

#### Frontier Split-Flap Boards, Typography, 3D PBR Controls, Metal VFX, Volumetric LIDAR, 2D SDF Lighting, Switchboard Physics & SCP Containment (`14` Apps)

| Example | Role | Packages Used |
| --- | --- | --- |
| `examples/type_foundry/` | **`TYPE FOUNDRY // SDF MATERIAL STUDIO`** — Full-bleed `1280×760` (`2560×1520` Retina 2x) real-time **CoreText + 11-pass Jump-Flood GPU SDF** 6-material typography studio (`Embossed Brass`, `Liquid Glass`, `Neon Tube`, `Letterpress Ink`, `Phosphor CRT`, `Corroded Stencil` + 6-plate architectural gallery, 4 live kinetic SDF VFX, 6 CoreText families, 18 s choreographed tour, 48 kHz stereo soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `ui` |
| `examples/tactile_deck/` | **`TACTILE DECK // 3D PBR HARDWARE STUDIO`** — Full-bleed `1280×760` interactive **3D PBR sculpted mechanical & optical control studio** (`SculptedKeycap` bank, `OpticalFlipGuard` safety-interlock arming bay, `CncEncoder` 24-LED detented dials, `PrecisionFader` channels, `ToggleBreaker` switches, dynamic `StudioLight` specular tracking, `--edges` and `--reduced-motion`, 16 s choreographed demo, 48 kHz stereo mechanical foley WAV, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_controls`, `bm_ui_draw`, `bm_theme`, `ui` |
| `examples/vfx_stage/` | **`VFX STAGE // 16,384-PARTICLE METAL VFX SHOWCASE`** — Full-bleed `1280×760` real-time **GPU particle & atmospheric VFX stage** on `bm_vfx.ParticleSystem` (`AshGodRays`, `FrostStorm`, `VoronoiShatter`, `ElectroSwarm`, interactive cursor vortex/shatter/arc emitters, 16 s 4-act choreographed reel, 48 kHz stereo soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_vfx`, `ui` |
| `examples/blindspot/` | **`BLIND SPOT // MULTI-CAMERA FOUND-FOOTAGE CONSOLE`** — Full-bleed `1280×760` 40-second 5-act interactive **found-footage surveillance & broadcast console** composing `bm_type`, `bm_controls`, `bm_footage`, and `bm_drone` (4 camera viewpoints + 2×2 quad-view matrix, live JFA SDF title cards, 3D PBR mechanical deck controls, automatic procedural 960×540 BGRA8 plate fallback when external `plates/` are absent, 48 kHz stereo dark-ambient soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_controls`, `bm_footage`, `bm_drone`, `ui` |
| `examples/lidar_scan/` | **`LIDAR SCAN // 65,536-POINT VOLUMETRIC ECHO CONSOLE`** — Full-bleed `1280×720` 16-second interactive **905 nm 3D point-cloud LIDAR & acoustic echo console** on `bm_lidar.LidarRenderer` (`HorizontalFan`/`VerticalSlice`/`RadialPing`/`SpiralBurst` sweep modes, 3D PBR tactile bezel keycaps, palette encoder & pulse safety guard, JFA SDF header badge, 48 kHz stereo drone & ping soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_controls`, `bm_drone`, `bm_lidar`, `ui` |
| `examples/microfiche1974/` | **`MICROFICHE 1974 // PLATE 000 ARCHIVAL READER`** — Full-bleed `1280×760` (`2560×1520` Retina 2x) 36-second 4-act interactive **1974 archival microfiche & UV dossier inspection console** composing `bm_dossier`, `bm_type`, `bm_controls`, `bm_drone`, and `bm_voice_fx` (backlit optical carriage, negative inversion, 365 nm UV redaction breach loupe, cotton-rag dossier panel, automatic procedural 960×540 plate fallback when `plates/` is absent, 48 kHz stereo soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_controls`, `bm_drone`, `bm_dossier`, `bm_voice_fx`, `ui` |
| `examples/specimen119/` | **`SPECIMEN 119 // MULTI-SENSOR BLINK-STALKER CONTAINMENT`** — Full-bleed `1280×760` (`2560×1520` Retina 2x) 36-second 4-act interactive **multi-sensor corridor containment console** composing `bm_entity`, `bm_footage`, `bm_type`, `bm_controls`, `bm_drone`, and `bm_voice_fx` (`Flashlight`/`NightShot IR`/`FLIR Thermal`/`CCTV` sensor switching, `-38.5 °C` blink-stalker kinematics, automatic procedural corridor & `.bment` entity fallback when `assets/` is absent, 48 kHz stereo soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_controls`, `bm_footage`, `bm_drone`, `bm_entity`, `bm_voice_fx`, `ui` |
| `examples/glass_garden/` | **`GLASS GARDEN // BIO-CRYSTALLINE OBSERVATORY`** — Full-bleed `1280×720` (`2560×1440` Retina 2x) 36-second 4-act interactive **conservatory VFX & entity resonance console** composing `bm_vfx`, `bm_entity`, `bm_type`, `bm_controls`, `bm_drone`, and `bm_voice_fx` (`16,384`-particle Metal VFX, `380–1920 Hz` acoustic damper tuning, FLIR/freeze/shatter containment controls, automatic procedural conservatory & `.bment` specimen fallback when `plates/`/`entities/` are absent, 48 kHz stereo soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_controls`, `bm_drone`, `bm_vfx`, `bm_entity`, `bm_voice_fx`, `ui` |
| `examples/shadow_lab/` | **`SHADOW LAB // 2D SDF LIGHTING & PENUMBRA STUDIO`** — Full-bleed `1280×720` 16-second 4-act interactive **2D raymarched SDF shadow-casting & volumetric dust-beam console** on `bm_lighting.ShadowRenderer` (flashlight, failing fluorescent ballast, rotating crimson breach beacon & blackout anomaly regimes, 3D PBR lighting desk, JFA SDF header badge, 48 kHz stereo soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_controls`, `bm_drone`, `bm_lighting`, `ui` |
| `examples/patch_bay/` | **Patch Matrix** has 24 jacks, draggable cords, an encoder and a guarded overload switch. Use `--reduced-motion` for static cable geometry or `--theme classic` for the 1968 panel. | `bm_theme`, `bm_ui_draw`, `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_controls`, `bm_drone`, `bm_patchbay`, `ui` |
| `examples/invisible_wing/` | **`SECTOR-09 // THE INVISIBLE WING`** — Full-bleed `1280×720` 36-second 4-act interactive **3D volumetric LIDAR analog-horror episode** composing `bm_lidar`, `bm_type`, `bm_controls`, `bm_drone`, and `bm_voice_fx` (`PillarHall` 905 nm point-cloud sweep from `0.00 LUX` first sweep through acoustic contact, `09-E` breach & `1.4m` overdrive, polycarbonate guard & tactile scanner deck, 48 kHz stereo horror soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_controls`, `bm_drone`, `bm_voice_fx`, `bm_lidar`, `ui` |
| `examples/kinetic_board/` | **`KINETIC BOARD // GATE 04-B`** — Full-bleed `1280×720` 16-second 4-act interactive **Solari split-flap mechanical transit board, Futaba VFD & IN-18 Nixie console** on `bm_splitflap` (144 gravity-hinged drums, 3D PBR keycaps, CNC flip-rate encoder, guarded `SEAL GATE` bulkhead interlock, JFA SDF header badge, 48 kHz stereo Solari foley soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_controls`, `bm_drone`, `bm_splitflap`, `ui` |
| `examples/exchange093/` | **`EXCHANGE-093 // THE DEAD SWITCHBOARD`** — Full-bleed `1280×720` 36-second 4-act interactive **1962 Bell switchboard & corridor surveillance convergence episode** composing `bm_patchbay`, `bm_entity`, `bm_type`, `bm_controls`, `bm_drone`, and `bm_voice_fx` (live Verlet catenary TRS patch cords, guarded `CUT TRUNK` interlock, automatic procedural vault plate & `.bment` fallback when `plates/`/`entities/` are absent, 48 kHz stereo soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_controls`, `bm_drone`, `bm_voice_fx`, `bm_entity`, `bm_patchbay`, `ui` |
| `examples/platform04b/` | **`PLATFORM-04B // THE MIDNIGHT CARRIAGE`** — Full-bleed `1280×720` 36-second 4-act interactive **subterranean split-flap platform & entity containment convergence episode** composing `bm_splitflap`, `bm_entity`, `bm_type`, `bm_controls`, `bm_drone`, and `bm_voice_fx` (live 6×24 Solari departure board + VFD + Nixie depth counter, automatic procedural platform plate & `.bment` fallback when `plates/`/`entities/` are absent, 48 kHz stereo soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_export`, `bm_type`, `bm_controls`, `bm_drone`, `bm_voice_fx`, `bm_entity`, `bm_splitflap`, `ui` |

### Standalone Blood WASM + WebGPU Browser Showcase (`web/`)

| Path | Role | Stack |
| --- | --- | --- |
| `web/kinetic_board/` | **`KINETIC BOARD // BLOOD WASM + WEBGPU`** — Zero-build static browser showcase (~98 KB total) running a **19.1 KB** freestanding Blood `wasm32-unknown-unknown` physics engine (`kinetic_board.wasm`) driving a real-time **WebGPU WGSL** split-flap / VFD / Nixie shader (`splitflap.wgsl`), automatic Canvas 2D fallback, live custom text input, and procedural Web Audio Solari flap acoustics. See [`web/README.md`](web/README.md). | Blood WASM (`19.1 KB`), WebGPU WGSL, Web Audio |
| `web/bm_splitflap_wasm/` | Standalone Blood `wasm32-unknown-unknown` package (`package.blood`, `state_slot.c`, `src/bm_splitflap_wasm.blood`) compiling the 144-drum split-flap, VFD & Nixie engine into a zero-alloc 16 KB linear-memory slab (kept outside root `workspace.blood` so native `blood test` stays 100% macOS Metal clean) | Freestanding Blood `0.0.19` (`wasm32-unknown-unknown`) |

#### Studio, Fluid Physics & Spatial Desktop (`6` Apps)

| Example | Role | Packages Used |
| --- | --- | --- |
| `examples/prism_studio/` | A `960×600` refractive prism with caustics, five render modes, four optical media, live GPU timing and a pause control. | `metal`, `bm_core`, `bm_gpu`, `bm_looks`, `bm_glass`, `bm_export`, `ui` |
| `examples/avatar_studio/` | A raymarched fox with four expressions, five render modes, a voice waveform and a frame budget meter. | `metal`, `bm_core`, `bm_gpu`, `bm_looks`, `bm_glass`, `bm_canvas`, `bm_export`, `ui` |
| `examples/hyperfluid_console/` | An audio-reactive ferrofluid with a floating toolbar, an eight-band spectrum and a waveform display. | `metal`, `bm_core`, `bm_gpu`, `bm_looks`, `bm_glass`, `bm_canvas`, `bm_export`, `bm_audio`, `bm_scene`, `ui` |
| `examples/aetherium_os/` | An orbital light field with a reticle and live measurements for Singularity, Synapse, Horizon and Quantum. | `metal`, `bm_core`, `bm_gpu`, `bm_looks`, `bm_glass`, `bm_export`, `ui` |
| `examples/photonic_fluid_os/` | A `480×285` RGBA32F simulation on `bm_physics.PingPongField` with vortex, wave and reaction-diffusion modes, a spectrum, waveform and `1280×760` video export. | `metal`, `bm_core`, `bm_physics`, `bm_looks`, `bm_glass`, `bm_canvas`, `bm_export`, `bm_audio`, `bm_scene`, `ui` |
| `examples/nexus_desktop/` | A two-pass Metal desktop with draggable refractive windows, a command palette, three backdrops and five GPU looks. The dashboard reads local process and Git data by default. Use `--sample-data` to capture it offline. | `metal`, `bm_core`, `bm_gpu`, `bm_looks`, `bm_glass`, `bm_canvas`, `bm_export`, `bm_audio`, `bm_wm`, `ui` |

#### The Meridian Archive Anthology (`7` Interactive Hardware Console Episodes)

| Example | Archive File & Console | Packages Used |
| --- | --- | --- |
| `examples/signal09/` | **`STATION 09 // THE DEAD CARRIER`** — 1983 subterranean analog-horror interactive hardware console (`780×540` RGBA16F ping-pong phosphor-persistence tunnel raymarch, curved Trinitron CRT + VHS head-switch tear, spinning 10.5" NAB reels, backlit VU meters, knurled dials, Bakelite toggles, branching 4-act narrative, 48 kHz stereo WAV + AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_canvas`, `bm_export`, `bm_tactile`, `bm_episode`, `bm_sound`, `ui` |
| `examples/orbital12/` | **`ORBITAL 12 // CUPOLA FLIGHT DECK`** — Two-pass orbital cupola & 3-axis `FdaiGimbal` attitude flight-deck simulator (`bm_scene3d` 3D perspective projection, 4-act terminator/occultation/breach/recovery director, 48 kHz stereo aerospace soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_canvas`, `bm_export`, `bm_scene3d`, `ui` |
| `examples/frequency04/` | **`FREQUENCY 04 // TRIESTE-IV`** — 1979 Mariana Trench bathysphere & P7 sonar console (`760×540` abyssal porthole + `280×280` RGBA16F ping-pong P7 sonar persistence, `bm_bathysphere` brass dials & damped pressure gauges, 4-act branching descent director, 48 kHz stereo sonar soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_canvas`, `bm_export`, `bm_bathysphere`, `ui` |
| `examples/stairwell087/` | **`CONTAINMENT FILE 087-B // THE ENDLESS STAIRWELL`** — 1985 Hi8 NightShot camcorder & field-deck episode (`780×540` RGBA16F ping-pong 3D brutalist concrete stairwell raymarch composing `bm_camcorder.MSL_CAMCORDER_LIB`, `CamcorderRig`/`AutoIris`/`FocusRing`/`CassetteDeck`, transparent Hi8 mini-cassette window, `bm_canvas` 142.850 MHz lapel-radio oscilloscope, 48 kHz stereo horror soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_canvas`, `bm_export`, `bm_scene3d`, `bm_camcorder`, `ui` |
| `examples/mainframe079/` | **`CONTAINMENT FILE 079-M // THE FARADAY MAINFRAME`** — 1978 DEC PDP-11/70 × Faraday Vault B-04 mainframe console (`780×500` RGBA16F ping-pong P39 long-persistence phosphor CRT composing `bm_terminal.MSL_TERMINAL_LIB`, 64×24 `TerminalGrid` with memory corruption & deflection collapse, `FrontPanel` toggle register & bus LEDs, Bell-103 FSK modem + teletype/flyback/core-hum 48 kHz stereo soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_canvas`, `bm_export`, `bm_terminal`, `ui` |
| `examples/siteecho/` | **`CONTAINMENT FILE 312-R // RADAR SITE ECHO`** — 1984 Cold-War Arctic OTH ionospheric backscatter bunker console (`780×380` RGBA16F periscope & sky-mirror radar viewport + live 4-channel `bm_stripchart.StripChart` paper recorder & glowing `NixieBank` digital readouts, 4-act threshold/blast-shutter director, 48 kHz stereo Arctic OTH soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4) | `metal`, `bm_core`, `bm_gpu`, `bm_canvas`, `bm_export`, `bm_stripchart`, `ui` |
| `examples/meridian_vault/` | **`THE MERIDIAN VAULT // CONVERGENCE`** — Anthology finale composing **6** domain libraries (`bm_tilering`, `bm_scene3d`, `bm_camcorder`, `bm_tactile`, `bm_terminal`, `bm_stripchart`) into a `1280×540` RGBA16F curved 5-monitor 3D CRT vault ring (`hover` to lift, `click` or `1–5` to fly forward) with live stripchart telemetry, terminal ticker, spatial stereo panning, riveted `MERIDIAN-MASTER · KVK-88` deck, 48 kHz stereo soundtrack, 60 Hz soak & AAC-muxed 60 fps MP4 | `metal`, `bm_core`, `bm_gpu`, `bm_canvas`, `bm_export`, `bm_scene3d`, `bm_camcorder`, `bm_tactile`, `bm_terminal`, `bm_stripchart`, `bm_tilering`, `ui` |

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

The native demos use macOS and Metal. Install Blood 0.0.19, the Xcode Metal tools and Python 3. The capture examples also use FFmpeg. Run these commands from the repository root.

```sh
# Resolve the native workspace and generate local Metal libraries before testing.
blood check
./scripts/compile_wgsl.sh
BLOOD_NO_VERDICT_CACHE=1 blood test --timeout 180 --show-output

# Serve the playground, Storybook and browser studios. Stop the server with Ctrl+C.
python3 -m http.server 8080 --directory docs

# Build selected native examples.
blood build form_studio.main -o bloodmagic-form-studio
blood build blood_workbench.main -o bloodmagic-workbench
blood build chrome_workbench.main -o bloodmagic-chrome-workbench
blood build chart_studio.main -o bloodmagic-chart-studio
blood build nodegraph_studio.main -o bloodmagic-nodegraph-studio
blood build code_canvas.main -o bloodmagic-code-canvas
blood build portable_type_demo.main -o bloodmagic-portable-type-demo
blood build datagrid_studio.main -o bloodmagic-datagrid-studio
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
blood build mainframe079.main -o bloodmagic-mainframe079
blood build siteecho.main -o bloodmagic-siteecho
blood build meridian_vault.main -o bloodmagic-meridian-vault
blood build type_foundry.main -o bloodmagic-type-foundry
blood build tactile_deck.main -o bloodmagic-tactile-deck
blood build vfx_stage.main -o bloodmagic-vfx-stage
blood build blindspot.main -o bloodmagic-blindspot
blood build lidar_scan.main -o bloodmagic-lidar-scan
blood build microfiche1974.main -o bloodmagic-microfiche1974
blood build specimen119.main -o bloodmagic-specimen119
blood build glass_garden.main -o bloodmagic-glass-garden
blood build shadow_lab.main -o bloodmagic-shadow-lab
blood build patch_bay.main -o bloodmagic-patch-bay
blood build invisible_wing.main -o bloodmagic-invisible-wing
blood build kinetic_board.main -o bloodmagic-kinetic-board
blood build exchange093.main -o bloodmagic-exchange093
blood build platform04b.main -o bloodmagic-platform04b

# Interactive launch (set NEXUS_REPO_DIR to monitor any git repo in nexus_desktop; defaults to ".")
./bloodmagic-type-foundry
./bloodmagic-tactile-deck
./bloodmagic-vfx-stage
./bloodmagic-blindspot
./bloodmagic-prism
./bloodmagic-avatar
./bloodmagic-hyperfluid
./bloodmagic-aetherium
./bloodmagic-fluid
NEXUS_REPO_DIR=. ./bloodmagic-nexus
./bloodmagic-signal09
./bloodmagic-mainframe079
./bloodmagic-siteecho
./bloodmagic-meridian-vault

# Headless 120-frame 60 Hz soak telemetry (real OS sleep + RSS + GPU timing)
./bloodmagic-type-foundry --soak-frames 120
./bloodmagic-tactile-deck --soak-frames 120
./bloodmagic-vfx-stage --soak-frames 120
./bloodmagic-blindspot --soak-frames 120
./bloodmagic-fluid --sim vortex --look hdr --soak-frames 120
./bloodmagic-nexus --soak-frames 120
./bloodmagic-signal09 --soak-frames 120
./bloodmagic-stairwell087 --soak-frames 120
./bloodmagic-mainframe079 --soak-frames 120
./bloodmagic-siteecho --soak-frames 120
./bloodmagic-meridian-vault --soak-frames 120

# Zero-PNG-disk 60 fps H.264 MP4 stream via bm_export.Mp4Pipe (with 48 kHz AAC audio where scored)
./bloodmagic-type-foundry --export-mp4 bloodmagic-type-foundry.mp4 --frames 1080
./bloodmagic-tactile-deck --export-mp4 bloodmagic-tactile-deck.mp4 --frames 960
./bloodmagic-vfx-stage --export-mp4 bloodmagic-vfx-stage.mp4 --frames 960
./bloodmagic-blindspot --export-mp4 bloodmagic-blindspot.mp4 --frames 2400
./bloodmagic-fluid --sim vortex --look hdr --export-mp4 bloodmagic-fluid.mp4 --frames 120
./bloodmagic-nexus --sample-data --export-mp4 bloodmagic-nexus.mp4 --frames 180
./bloodmagic-signal09 --export-mp4 bloodmagic-signal09.mp4 --frames 1440
./bloodmagic-stairwell087 --export-mp4 file-087b-stairwell.mp4 --frames 1440
./bloodmagic-mainframe079 --export-mp4 file-079m-mainframe.mp4 --frames 1440
./bloodmagic-siteecho --export-mp4 file-312r-siteecho.mp4 --frames 1440
./bloodmagic-meridian-vault --export-mp4 meridian-vault.mp4 --frames 1440

# Headless Retina 2x PNG captures
./bloodmagic-type-foundry --mode gallery --time 1.5 --screenshot type-foundry-gallery.png
./bloodmagic-tactile-deck --preset active --screenshot tactile-deck-active.png
./bloodmagic-vfx-stage --mode shatter --screenshot vfx-stage-shatter.png
./bloodmagic-blindspot --time 20.0 --screenshot blindspot-act3.png
./bloodmagic-fluid --sim vortex --look hdr --frames 60 --screenshot bloodmagic-fluid-vortex.png
./bloodmagic-nexus --sample-data --layout spatial --backdrop grid --screenshot bloodmagic-nexus-spatial.png
./bloodmagic-signal09 --time 8.4 --screenshot signal09-act2-carrier.png
./bloodmagic-stairwell087 --time 14.8 --screenshot stairwell087-act3.png
./bloodmagic-mainframe079 --time 11.2 --screenshot mainframe079-act2.png
./bloodmagic-siteecho --time 14.5 --screenshot siteecho-act3.png
./bloodmagic-meridian-vault --time 12.0 --screenshot meridian-vault-convergence.png

# Wrap any built binary into a double-clickable, ad-hoc signed macOS .app bundle
./scripts/package_app.sh ./bloodmagic-type-foundry TypeFoundry.app dev.voidfab.bloodmagic.typefoundry "Type Foundry"
./scripts/package_app.sh ./bloodmagic-tactile-deck TactileDeck.app dev.voidfab.bloodmagic.tactiledeck "Tactile Deck"
./scripts/package_app.sh ./bloodmagic-signal09 Signal09.app dev.voidfab.bloodmagic.signal09 "Signal 09"
./scripts/package_app.sh ./bloodmagic-stairwell087 Stairwell087.app dev.voidfab.bloodmagic.stairwell087 "Stairwell 087"
./scripts/package_app.sh ./bloodmagic-mainframe079 Mainframe079.app dev.voidfab.bloodmagic.mainframe079 "Mainframe 079"
./scripts/package_app.sh ./bloodmagic-siteecho SiteEcho.app dev.voidfab.bloodmagic.siteecho "Site Echo"
./scripts/package_app.sh ./bloodmagic-meridian-vault MeridianVault.app dev.voidfab.bloodmagic.meridianvault "Meridian Vault"
./scripts/package_app.sh ./bloodmagic-nexus NexusDesktop.app dev.voidfab.bloodmagic.nexus "Nexus Desktop"
```

## Historical Apple Silicon results

These measurements describe earlier releases. The package counts and timings below refer to the builds tested at the time. See [Quick Start](#quick-start) to run the current suite.

- **Workspace checks (`86` members: `48` core MIT libraries + `38` examples)**: `blood check` PASS, `blood lint` **0 findings** across all checked packages (including `bm_type`, `bm_font`, `bm_dock`, `bm_forms`, `bm_overlay`, `bm_timeline`, `bm_app`, `bm_vector`, and all 5 new `*_studio` examples), **`427 / 427`** native tests PASS (`0` failed, `0` skipped, `0` refused; `platform04b` and `specimen119` 36s audio tests re-verified cleanly with `--timeout=...=60` after 30s load timeout during full-workspace execution).
- **Wave A–B UI/UX Primitives, Cross-Platform Fonts (`bm_font` / `bm_type` `PureBlood`), Single-Source WGSL (`bm_optics`/`bnaga`) & 13-App Live Playground (`docs/`)**:
  - Native test suite proves binary split-tree docking & tab strips (`bm_dock`, `examples/dock_studio`), accessible forms/scrubbers/combobox/OKLCH picker (`bm_forms`, `examples/form_studio`), cascading menus/collision-aware popovers/focus-trapped modals/rich tooltips (`bm_overlay`, `examples/overlay_studio`), multi-track keyframes & cubic Bezier easing (`bm_timeline`, `examples/timeline_studio`), unified plugin-extensible app shell (`bm_app`), pure-Blood 2D vector paths + vendored MIT `bleeding-earcut` v0.1.0 triangulation with holes (`bm_vector`, `examples/vector_studio`), WCAG 2.1 theme contrast & spring morphing (`bm_theme`), capability-scoped plugin dispatch (`bm_plugin`), flat-arena constraint layout (`bm_layout`), dockable tab chrome & fuzzy command palette (`bm_chrome`, `examples/chrome_workbench`), 4-pane GPU charting (`bm_charts`, `examples/chart_studio`), spatial DAG node graph with cycle rejection & undo/redo (`bm_nodegraph`, `examples/nodegraph_studio`), 100K-line virtualized rich-text code/log editor (`bm_richtext`, `examples/code_canvas`), 100K-row sortable/filterable data grid & tree-table (`bm_table`, `examples/datagrid_studio`), zero-CoreText pure-Blood WOFF2/Brotli -> analytic R8 -> GPU JFA SDF typography (`bm_font`, `bm_type` `TypeFontMode.PureBlood`, `examples/portable_type_demo`), and in-process `bnaga` single-source WGSL -> Metal 2.4 MSL / SPIR-V `0x07230203` / HLSL SM 5.1 compilation + 60-frame zero-alloc Metal GPU execution (`bm_optics`).
  - `docs/` serves the zero-import Blood WASM playground (`22.1 KB`) and all **13** live Blood WASM + WebGPU apps (`web_kinetic_board`, `web_patch_bay`, `web_lidar_scan`, `web_nodegraph_studio`, `web_chart_studio`, `web_optics_glass`, `web_code_canvas`, `web_datagrid_studio`, `web_dock_studio`, `web_form_studio`, `web_overlay_studio`, `web_timeline_studio`, `web_vector_studio`) at `https://voidfab.github.io/bloodmagic/` with HTTP `200 OK` verified on every HTML, JS, and `.wasm` asset (`29/29`, valid `\0asm` magic, zero `../`).
- **`bm_splitflap`, `examples/kinetic_board`, `examples/exchange093`, `examples/platform04b` & `web/kinetic_board` (19.1 KB Blood WASM + WebGPU)**:
  - Native test suite proves persistent 6×24 (`144`-drum) gravity-hinged Solari split-flap kinematics, 14-segment VFD phosphor grid & stacked-cathode Nixie bank Metal compute rendering (`bm_splitflap`, `examples/kinetic_board`), plus convergence SCP episodes `examples/exchange093` and `examples/platform04b` running clean procedural fallbacks on a fresh clone with `0` lint findings and `0` steady-state heap allocs; `web/kinetic_board/` ships the prebuilt **19.1 KB** freestanding Blood WASM + WebGPU WGSL showcase alongside its `web/bm_splitflap_wasm/` source.
- **`bm_lighting`, `bm_patchbay` & 3 flagship showcases/episodes (`examples/shadow_lab`, `examples/patch_bay`, `examples/invisible_wing`)**:
  - Native test suite proves persistent 2D raymarched SDF shadow-casting lightmap & volumetric dust-beam Metal compute dispatch (`bm_lighting`, `examples/shadow_lab`), Verlet catenary patch-cord physics (`16` cables × `16` nodes, `32` TRS jacks), signal routing & GPU switchboard renderer (`bm_patchbay`, `examples/patch_bay`), and `examples/invisible_wing` 36-second 4-act 3D volumetric LIDAR horror console with `0` lint findings and `0` steady-state heap allocs.
- **`bm_lidar` & 4 flagship showcases (`examples/lidar_scan`, `examples/microfiche1974`, `examples/specimen119`, `examples/glass_garden`)**:
  - Native test suite proves persistent 65,536-point Metal GPU LIDAR ring-buffer sweeps, anomaly alerts, center-ray queries & zero-alloc console dispatch (`bm_lidar`, `examples/lidar_scan`), plus all 3 archival/containment flagship consoles (`examples/microfiche1974`, `examples/specimen119`, `examples/glass_garden`) running clean deterministic procedural fallbacks on a fresh clone with `0` lint findings and `0` steady-state heap allocs.
- **`bm_dossier`, `bm_voice_fx`, `bm_entity` (+ `scripts/bake_entity.py`), `bm_vfx` & flagship showcases (`examples/vfx_stage`, `examples/blindspot`)**:
  - Native test suite proves zero-alloc `MicroficheCarriage` / `InspectionLoupe` / `RedactionMask` UV fluorescence & `MSL_DOSSIER_LIB`; 48 kHz stereo `PhonemeVoice` / `PaIntercom` / `TapeProcessor` / `BinauralPanner` / `MorseKeyer` DSP; multi-sensor `EntityActor` blink-stalker kinematics, screen projection & `MSL_ENTITY_LIB`; 16,384-particle Metal GPU `ParticleSystem` across all 4 VFX modes (`AshGodRays`, `FrostStorm`, `VoronoiShatter`, `ElectroSwarm`) with `0` steady-state heap allocs; and `examples/blindspot` 40 s 5-act director, JFA SDF title cards, 4-camera + quad-view GPU pipeline with automatic procedural plate fallback, and 48 kHz dark-ambient soundtrack.
- **`examples/type_foundry` (`1280×760` CoreText + 11-pass Jump-Flood GPU SDF + 6-material studio on `bm_type`) — 120-frame 60 Hz soak (`--soak-frames 120`)**:
  - `wall_ms=2498`, OS CPU **`~1.6%`**, 11-pass GPU JFA SDF bake **`1.14 ms`**, real-time material shade **`0.62 ms`** mean (`1.22 ms` max, `>1,600 FPS` shade headroom), **`0`** steady-state heap allocs, RSS `31,888 KB` -> `31,984 KB` (`+96 KB` flat).
- **`examples/tactile_deck` (`1280×760` 3D PBR mechanical/optical hardware control deck on `bm_controls`) — 120-frame 60 Hz soak (`--soak-frames 120`)**:
  - `wall_ms=2543`, OS CPU **`~1.6%`**, **`1.21 ms`** mean GPU (`1.68 ms` max, `>820 FPS` headroom), **`0`** steady-state heap allocs, RSS `26,144 KB` -> `26,272 KB` (`+128 KB` flat).
- **`bm_footage` & `bm_drone` (4-camera found-footage/CCTV/FLIR thermal/Betacam optics + 48 kHz dark-ambient horror soundscape)**:
  - Native test suite proves zero-alloc `FootageSwitcher` transitions & quad-view mapping, `MSL_FOOTAGE_LIB` optics symbols, zero-alloc 48 kHz stereo RIFF/WAVE encoding, dread dynamic range, and 4 distinct viewpoint perspective beds.
- **`examples/meridian_vault` (`1280×540` RGBA16F 5-CRT 3D vault ring + `1280×760` two-pass master console composing 6 domain libraries)**:
  - Native test suite proves 5-monitor curved CRT ring raycasting, spatial stereo panning, act shifts across all 4 acts, 48 kHz stereo soundtrack WAV synthesis, and **`0`** steady-state heap allocs across consecutive two-pass Metal GPU frames.
- **`examples/mainframe079` (`780×500` RGBA16F ping-pong P39 phosphor CRT + `1280×760` 1978 PDP-11/70 console)** & **`examples/siteecho` (`780×380` RGBA16F Arctic OTH periscope + live 4-channel `bm_stripchart` & `NixieBank`)**:
  - Native test suite proves live P39 phosphor persistence, Bell-103 FSK modem / Arctic OTH 48 kHz stereo WAV synthesis, live 4-channel stripchart & Nixie cathode glow, 4-act director transitions, and **`0`** steady-state heap allocs across consecutive two-pass Metal GPU frames.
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
