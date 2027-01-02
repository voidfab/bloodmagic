<div align="center">

# BloodMagic

**Build interfaces, instruments and worlds in [Blood](https://github.com/anomalyco/blood).**

<!-- count:begin (generated from catalog/ by bm_catalog) -->
517 libraries for UI, graphics, audio, maps and science.
<!-- count:end -->
Native on macOS with Metal. Small WebAssembly modules in the browser.

[**Gallery**](https://voidfab.github.io/bloodmagic/) · [Playground](https://voidfab.github.io/bloodmagic/playground.html) · [Storybook](https://voidfab.github.io/bloodmagic/storybook/) · [API reference](https://voidfab.github.io/bloodmagic/api/) · [Guides](https://voidfab.github.io/bloodmagic/guides/)

</div>

| | |
| :---: | :---: |
| [![Weather radar volume drawn as a 3D point field](docs/web_signals_studio/cover.png)](https://voidfab.github.io/bloodmagic/web_signals_studio/)<br>**Field Signals** · slice weather radar | [![Building network traced through an exploded wireframe](docs/web_field_studies/cover.png)](https://voidfab.github.io/bloodmagic/web_field_studies/)<br>**Field Studies** · trace a building network |
| [![Six-storey building with layer and device panels](docs/web_layer_inspector/cover.png)](https://voidfab.github.io/bloodmagic/web_layer_inspector/)<br>**Layer Inspector** · isolate a floor | [![Mount St. Helens trails with an elevation profile](docs/web_trail_inspector/cover.png)](https://voidfab.github.io/bloodmagic/web_trail_inspector/)<br>**Trail Survey** · measure a climb |

Select a picture to open it. There's nothing to install.

> [!NOTE]
> Blood is pre-alpha and changes often. This repo pins **Blood 0.0.26**. Its cryptography is unaudited, and so are the crypto packages here. Don't use them to protect real data.

## Pick your path

| I want to… | Go to |
| --- | --- |
| See what it can do | [Live studios](#live-studios) |
| Run it on my Mac | [Quick start](#quick-start) |
| Start my own app | [Project generator](tools/bm_cli_scaffold/README.md) |
| Find a package | [Package catalog](CATALOG.md) |
| Put a Blood surface in a Rust app | [GPUI guide](docs/guides/gpui-embedding.md) |
| Ship to the browser | [WebAssembly guide](docs/guides/zero-import-wasm.md) |
| Work on BloodMagic | [Contributing guide](CONTRIBUTING.md) |

BloodMagic is for what people see, hear or touch: interfaces, graphics, sound, maps, and the libraries they need. Adapters for the operating system, networks, media and hardware, and command-line tools for security, operations and development, live in [bloodstream](https://github.com/voidfab/bloodstream).

## Quick start

You need an Apple silicon Mac with macOS 15 or later, the Xcode command line tools and [Blood 0.0.26](https://github.com/anomalyco/blood#get-started).

```sh
git clone https://github.com/voidfab/bloodmagic && cd bloodmagic
export PATH="$HOME/.blood/bin:$PATH"

blood run chart_studio.main
```

Swap `chart_studio` for any name under [Native examples](#native-examples). To browse the web studios from your checkout instead:

```sh
python3 -m http.server 8080 --directory docs
```

Then open `http://localhost:8080`.

## A taste of the code

Signals recompute only what changed, in dependency order:

```blood
test "total follows its inputs" {
    let g = bm_signals.ReactiveGraph.new()
    let price = g.create_signal(40)?
    let tax = g.create_signal(2)?
    let total = g.create_derived_sum(price.raw, tax.raw)?

    let _ = g.set_signal(price, 100)
    let _ = g.flush()
    assert g.get_derived(total) == 102
}
```

## What makes it different

- **Logic is separate from drawing.** Most libraries declare `caps: []`, so they can't open files, sockets or clocks themselves. You can test them without a window and run them natively or in the browser.
- **One language on both sides.** Shared studios such as Field Studies use the same Blood code for the native window and the web page.
- **Small browser modules.** The typical studio is about 27 KB of WebAssembly. Studios that carry fonts and field data are larger.
- **One shader source.** Core UI shaders are written once in WGSL and [compiled for Metal, SPIR-V and HLSL](docs/guides/single-source-wgsl-bnaga.md).
- **A consistent look.** Six themes and [square, chamfered or rounded edges](docs/guides/industrial-components.md), with reduced-motion support.

Need live sockets, cameras, MIDI or databases? Those adapters live in the companion repo, [bloodstream](https://github.com/voidfab/bloodstream).

## Live studios

<!-- studios:begin (generated from catalog/ by bm_catalog) -->
42 core studios. Each one opens in the browser.

| | Studios |
| --- | --- |
| **Places** | [Threshold](https://voidfab.github.io/bloodmagic/web_threshold/) · [Strata](https://voidfab.github.io/bloodmagic/web_strata_studio/) · [One Orbit](https://voidfab.github.io/bloodmagic/web_physics_sim/) · [Slow Water](https://voidfab.github.io/bloodmagic/web_ocean_vol/) · [Survey History](https://voidfab.github.io/bloodmagic/web_history_studio/) · [Interchange](https://voidfab.github.io/bloodmagic/web_interchange_studio/) · [Map Atlas](https://voidfab.github.io/bloodmagic/web_map_studio/) · [Field Signals](https://voidfab.github.io/bloodmagic/web_signals_studio/) · [Trail Survey](https://voidfab.github.io/bloodmagic/web_trail_inspector/) · [Cloud Section](https://voidfab.github.io/bloodmagic/web_cloud_inspector/) |
| **Structures** | [Schematic](https://voidfab.github.io/bloodmagic/web_schematic_studio/) · [Impeller](https://voidfab.github.io/bloodmagic/web_cad_geom/) · [Field Studies](https://voidfab.github.io/bloodmagic/web_field_studies/) · [Layer Inspector](https://voidfab.github.io/bloodmagic/web_layer_inspector/) · [Blueprint Studio](https://voidfab.github.io/bloodmagic/web_blueprint_studio/desk.html) · [Project Workspace](https://voidfab.github.io/bloodmagic/web_project_studio/) · [Spatial Console](https://voidfab.github.io/bloodmagic/web_spatial_console/) |
| **Light and motion** | [Smoke Tunnel](https://voidfab.github.io/bloodmagic/web_mech_aero/) · [Still Lines](https://voidfab.github.io/bloodmagic/web_sparse_pde/) · [Drape](https://voidfab.github.io/bloodmagic/web_xpbd_motion/) · [Floating Ink](https://voidfab.github.io/bloodmagic/web_fluid_sdf/) · [Fold](https://voidfab.github.io/bloodmagic/web_genomics_bio/) · [Night Rounds](https://voidfab.github.io/bloodmagic/web_robotics_slam/) · [Umbra](https://voidfab.github.io/bloodmagic/web_umbra_studio/) · [Entangled](https://voidfab.github.io/bloodmagic/web_quantum_sim/) · [Visual Craft](https://voidfab.github.io/bloodmagic/web_visual_craft/) · [Grading Room](https://voidfab.github.io/bloodmagic/web_film_render/) · [LiDAR Scan](https://voidfab.github.io/bloodmagic/web_lidar_scan/) · [Lens Bench](https://voidfab.github.io/bloodmagic/web_optics_glass/) |
| **Instruments** | [Kinetic Board](https://voidfab.github.io/bloodmagic/web_kinetic_board/) · [Synth](https://voidfab.github.io/bloodmagic/web_synth_rig/) · [Terrain Audio](https://voidfab.github.io/bloodmagic/web_terrain_audio/) · [Type Ball](https://voidfab.github.io/bloodmagic/web_term_gfx/) · [Patch Bay](https://voidfab.github.io/bloodmagic/web_patch_bay/) · [Audio Master](https://voidfab.github.io/bloodmagic/web_audio_master/) · [Night Receiver](https://voidfab.github.io/bloodmagic/web_sigint_sdr/) |
| **Workbenches** | [Chart Studio](https://voidfab.github.io/bloodmagic/web_chart_studio/) · [Node Graph](https://voidfab.github.io/bloodmagic/web_nodegraph_studio/) · [Timeline](https://voidfab.github.io/bloodmagic/web_timeline_studio/) · [Code Canvas](https://voidfab.github.io/bloodmagic/web_code_canvas/) · [Data Grid](https://voidfab.github.io/bloodmagic/web_datagrid_studio/) · [Dock](https://voidfab.github.io/bloodmagic/web_dock_studio/) |

<details>
<summary>14 experimental studios</summary>

These exercise one or more packages. They work, but they are test benches and may change or go away.

| | Studios |
| --- | --- |
| **Interface components** | [Canvas Pro](https://voidfab.github.io/bloodmagic/web_canvas_pro/) · [Tree Studio](https://voidfab.github.io/bloodmagic/web_tree_studio/) · [Form Studio](https://voidfab.github.io/bloodmagic/web_form_studio/) · [Overlay Studio](https://voidfab.github.io/bloodmagic/web_overlay_studio/) · [Markdown Studio](https://voidfab.github.io/bloodmagic/web_markdown_studio/) · [Collab Studio](https://voidfab.github.io/bloodmagic/web_collab_studio/) · [Control Bench](https://voidfab.github.io/bloodmagic/web_control_bench/) |
| **Graphics and motion** | [Daybreak](https://voidfab.github.io/bloodmagic/web_daybreak/) · [Dead Air](https://voidfab.github.io/bloodmagic/web_dead_air/) · [Motion Desk](https://voidfab.github.io/bloodmagic/web_motion_workshop/) · [Sacred Geometry](https://voidfab.github.io/bloodmagic/web_sacred_geometry/) · [Vesper](https://voidfab.github.io/bloodmagic/web_vesper/) · [Aetheria](https://voidfab.github.io/bloodmagic/web_signature_showcase/) |
| **Science, maths and machine learning** | [Vision, CV & Document Studio](https://voidfab.github.io/bloodmagic/web_vision_cv/) |

</details>
<!-- studios:end -->

## Package catalog

<!-- packages:begin (generated from catalog/ by bm_catalog) -->
### Core

46 packages to build on. A core package depends only on other core packages.

| Package | What it does |
| --- | --- |
| [`bm_core`](libs/core/bm_core/) | Frame pacing, frame statistics and dirty tracking |
| [`bm_theme`](libs/core/bm_theme/) | Six themes, edge profiles, contrast checks and spring motion |
| [`bm_layout`](libs/core/bm_layout/) | Single-pass flexbox, split-pane and constraint layout |
| [`bm_plugin`](libs/core/bm_plugin/) | Capability-scoped plugin registry and lifecycle hooks |
| [`bm_effects`](libs/core/bm_effects/) | UI services, middleware layers and linear guards |
| [`bm_signals`](libs/core/bm_signals/) | Glitch-free reactive signals with batching and undo |
| [`bm_anim`](libs/core/bm_anim/) | Interruptible springs, FLIP transitions and scroll momentum |
| [`bm_dynamics_master`](libs/core/bm_dynamics_master/) | Compression, multiband dynamics and limiting |
| [`bm_nmea_gnss`](libs/core/bm_nmea_gnss/) | NMEA and UBX positioning messages |
| [`bm_surface`](libs/ui/bm_surface/) | Industrial controls, hit testing and the browser interface for portable surfaces |
| [`bm_light_controls`](libs/ui/bm_light_controls/) | Light dials, direct manipulation and signal strips |
| [`bm_dock`](libs/ui/bm_dock/) | Split-tree docking and tab strips |
| [`bm_charts`](libs/ui/bm_charts/) | Streaming lines, candles, bars and heatmaps |
| [`bm_motion_choreo`](libs/ui/bm_motion_choreo/) | Animate moving destinations, shared controls, waves and local clocks |
| [`bm_opening`](libs/ui/bm_opening/) | Small line drawings that a page shows before its module runs |
| [`bm_surface_motion`](libs/ui/bm_surface_motion/) | Draw and pick live controls on tilted layers and moving windows |
| [`bm_path_dial`](libs/ui/bm_path_dial/) | Drag a control around a closed path through crossings and full turns |
| [`bm_agent_control`](libs/ui/bm_agent_control/) | Control registry and command protocol for agents |
| [`bm_folio`](libs/ui/bm_folio/) | Print layout with PNG and PDF output |
| [`bm_instruments`](libs/ui/bm_instruments/) | Signal and timetable instruments |
| [`bm_route_trace`](libs/ui/bm_route_trace/) | Draggable route strip with time and distance |
| [`metal`](libs/gpu/metal/) | Typed Metal bindings for compute, raster and shared surfaces |
| [`bm_gpu`](libs/gpu/bm_gpu/) | Reusable compute surfaces and staging buffers |
| [`bm_ui_draw`](libs/gpu/bm_ui_draw/) | The main UI renderer: panels, shadows, strokes and glyphs |
| [`bm_font`](libs/gpu/bm_font/) | TrueType and WOFF2 loading, shaping and rasterizing |
| [`bm_type`](libs/gpu/bm_type/) | GPU signed-distance type in six materials |
| [`bm_text_gpu`](libs/gpu/bm_text_gpu/) | Shaped text rendering for Metal and WGSL |
| [`bm_caustics`](libs/gpu/bm_caustics/) | Animated light field for native and web |
| [`bm_video_surface`](libs/gpu/bm_video_surface/) | Video color conversion and multiview |
| [`bm_scene3d`](libs/gpu/bm_scene3d/) | 3D math, cameras and flight instruments |
| [`bm_audio_io`](libs/audio/bm_audio_io/) | WAV, AIFF, FLAC and compressed-audio probing |
| [`bm_audio_dsp_pro`](libs/audio/bm_audio_dsp_pro/) | EQ, compression, limiting and onset detection |
| [`bm_sound_look`](libs/audio/bm_sound_look/) | Draws a whole sound, what an ear would notice between two versions, and how one sits among others |
| [`bm_audio_meter`](libs/audio/bm_audio_meter/) | Loudness, true peak and stereo metering |
| [`bm_ui_cues`](libs/audio/bm_ui_cues/) | Sounds of the ordinary controls: one small object under the hand, and the live mixer that plays it |
| [`bm_geo`](libs/maps/bm_geo/) | Datums, projections, geoid heights and LAS records |
| [`bm_geotiff`](libs/maps/bm_geotiff/) | GeoTIFF windows for heights, imagery and change bands |
| [`bm_map_plans`](libs/maps/bm_map_plans/) | Calibrated plans, fixtures and sections |
| [`bm_blueprint`](libs/maps/bm_blueprint/) | Registered drawings, storeys and equipment |
| [`bm_map_signals`](libs/maps/bm_map_signals/) | Station series, LiDAR and radar geometry |
| [`bm_laz`](libs/maps/bm_laz/) | Stream LASzip records and decode COPC nodes |
| [`bm_point_cloud`](libs/maps/bm_point_cloud/) | LAS and LAZ sampling, selection and export |
| [`bm_timetable`](libs/maps/bm_timetable/) | Transit schedules, paths and clocks |
| [`bm_recording`](libs/maps/bm_recording/) | Field recordings for capture and playback |
| [`bm_flash_check`](libs/cinema/bm_flash_check/) | Finds large flashing areas in moving pictures |
| [`bm_gpui_bridge`](libs/ffi/bm_gpui_bridge/) | GPUI protocol v6: swapchain, panel table and event rings |

<details>
<summary>45 app packages that power the core studios</summary>

| Package | What it does |
| --- | --- |
| [`bm_ui_driver`](libs/core/bm_ui_driver/) | Lets an agent inspect and drive an app through stable element references |
| [`bm_stored_zip`](libs/core/bm_stored_zip/) | Reader and deterministic writer for stored ZIP files |
| [`bm_http_codec`](libs/core/bm_http_codec/) | HTTP/1.1 and WebSocket framing |
| [`bm_tree`](libs/ui/bm_tree/) | Virtualized 100,000-node outliner |
| [`bm_layer_tree`](libs/ui/bm_layer_tree/) | Layer list with folding, reordering and opacity |
| [`bm_markdown`](libs/ui/bm_markdown/) | Streaming Markdown documents |
| [`bm_devtools`](libs/ui/bm_devtools/) | Element inspector, focus order and frame profiler |
| [`bm_plot`](libs/ui/bm_plot/) | Scientific and statistical plots |
| [`bm_canvas_pro`](libs/ui/bm_canvas_pro/) | Infinite canvas with snapping and culling |
| [`bm_nodegraph`](libs/ui/bm_nodegraph/) | Node editor with typed ports and undo |
| [`bm_timeline`](libs/ui/bm_timeline/) | Keyframes, easing curves and clips |
| [`bm_scale_motion`](libs/ui/bm_scale_motion/) | Continuous navigation from terrain to individual objects |
| [`bm_visual_craft`](libs/ui/bm_visual_craft/) | Procedural art studies and image comparison |
| [`bm_spatial_console`](libs/ui/bm_spatial_console/) | UI panels in 3D: picking, camera rig and cross-panel events |
| [`bm_security_console_app`](libs/ui/bm_security_console_app/) | Five-panel security operator workstation |
| [`bm_iso_blueprint`](libs/ui/bm_iso_blueprint/) | Isometric technical drawings and exploded views |
| [`bm_blueprint_view`](libs/ui/bm_blueprint_view/) | Place devices in an exploded building |
| [`bm_schematic`](libs/ui/bm_schematic/) | Sections, leaders and motion for engineering drawings |
| [`bm_schematic_view`](libs/ui/bm_schematic_view/) | Interactive assembly drawings, motion studies and orbit paths |
| [`bm_strata`](libs/ui/bm_strata/) | Geometry for interactive terrain plates |
| [`bm_relief`](libs/ui/bm_relief/) | Rasterize terrain, cut faces and marks with a shared camera and depth buffer |
| [`bm_strata_view`](libs/ui/bm_strata_view/) | Orbit a survey, follow equipment and print spatial sections |
| [`bm_section_view`](libs/ui/bm_section_view/) | Terrain, path and point-cloud sections |
| [`bm_point_view`](libs/ui/bm_point_view/) | Point-cloud drawing and picking |
| [`bm_workspace`](libs/ui/bm_workspace/) | Shared native and browser project editor for plans, flights, recordings, trails and tunnel sections |
| [`bm_field_studies`](libs/ui/bm_field_studies/) | Shared views for the Field Studies app |
| [`bm_history_studio`](libs/ui/bm_history_studio/) | Survey imports, guided comparisons and exports for native and browser hosts |
| [`bm_field_signals`](libs/ui/bm_field_signals/) | Radar, terrain, gauge and interval views |
| [`bm_riser`](libs/ui/bm_riser/) | Building network risers and isolation studies |
| [`bm_lineage`](libs/ui/bm_lineage/) | Dependency reachability and shortest paths |
| [`bm_interchange`](libs/ui/bm_interchange/) | Transit maps, sections and journey sheets |
| [`bm_umbra`](libs/ui/bm_umbra/) | Audio-reactive optics and spectral instruments |
| [`bm_dark_survey`](libs/ui/bm_dark_survey/) | Laser survey of a dark hall for LiDAR Scan |
| [`bm_night_receiver`](libs/ui/bm_night_receiver/) | Waterfall, dial and sound of Night Receiver |
| [`bm_optics`](libs/gpu/bm_optics/) | Refraction, dispersion and liquid glass |
| [`bm_optical_lut`](libs/gpu/bm_optical_lut/) | Spectral, blackbody, thin-film and blue-noise tables |
| [`bm_map_city`](libs/maps/bm_map_city/) | Building footprints and city views |
| [`bm_field_data`](libs/maps/bm_field_data/) | Radar volumes and station observations |
| [`bm_cloud_section`](libs/maps/bm_cloud_section/) | Cross sections through point clouds |
| [`bm_route_profile`](libs/maps/bm_route_profile/) | GPX and GeoJSON routes with elevation |
| [`bm_drift`](libs/maps/bm_drift/) | Compare geographic tracks over time |
| [`bm_swarm`](libs/maps/bm_swarm/) | Sections and depth distributions of point events |
| [`bm_project`](libs/maps/bm_project/) | Portable field projects and review archives |
| [`bm_map_workspace`](libs/maps/bm_map_workspace/) | Ordered layers, visibility and picking |
| [`bm_site_survey`](libs/maps/bm_site_survey/) | Ties terrain heights, an orthophoto and laser returns to a registered plan |

</details>

The other 426 libraries are experimental. [CATALOG.md](CATALOG.md) lists all 517 libraries and 34 tools.
<!-- packages:end -->

## Native examples

115 programs in `examples/`. Run one with `blood run NAME.main`.

<details>
<summary><b>Show all examples</b></summary>

<!-- examples:begin (generated from catalog/ by bm_catalog) -->
| Group | Run with `blood run NAME.main` |
| --- | --- |
| **Start here** | [`form_studio`](examples/form_studio/) · [`chart_studio`](examples/chart_studio/) · [`nodegraph_studio`](examples/nodegraph_studio/) · [`blood_workbench`](examples/blood_workbench/) · [`prism_canvas`](examples/prism_canvas/) · [`field_studies`](examples/field_studies/) |
| **Interface** | [`chrome_workbench`](examples/chrome_workbench/) · [`code_canvas`](examples/code_canvas/) · [`datagrid_studio`](examples/datagrid_studio/) · [`dock_studio`](examples/dock_studio/) · [`overlay_studio`](examples/overlay_studio/) · [`timeline_studio`](examples/timeline_studio/) · [`devtools_studio`](examples/devtools_studio/) · [`effects_studio`](examples/effects_studio/) · [`signature_showcase`](examples/signature_showcase/) · [`vector_studio`](examples/vector_studio/) · [`portable_type_demo`](examples/portable_type_demo/) · [`text_specimen`](examples/text_specimen/) · [`gpui_agent_studio`](examples/gpui_agent_studio/) |
| **Field and engineering** | [`field_survey`](examples/field_survey/) · [`field_recorder`](examples/field_recorder/) · [`field_signals`](examples/field_signals/) · [`project_workspace`](examples/project_workspace/) · [`interchange_studio`](examples/interchange_studio/) · [`instruments`](examples/instruments/) · [`map_atlas_studio`](examples/map_atlas_studio/) · [`schematic_desk`](examples/schematic_desk/) · [`mechanisms`](examples/mechanisms/) · [`fusion`](examples/fusion/) · [`plan_trace`](examples/plan_trace/) · [`portico`](examples/portico/) · [`portico_study`](examples/portico_study/) · [`strata_print`](examples/strata_print/) · [`spatial_plates`](examples/spatial_plates/) · [`umbra`](examples/umbra/) · [`umbra_desktop`](examples/umbra_desktop/) |
| **Graphics and film** | [`dead_air`](examples/dead_air/) · [`dead_air_scene`](examples/dead_air_scene/) · [`motion_workshop`](examples/motion_workshop/) · [`phase_pair`](examples/phase_pair/) · [`desk_motion`](examples/desk_motion/) · [`sacred_geometry`](examples/sacred_geometry/) · [`vesper`](examples/vesper/) · [`vesper_scene`](examples/vesper_scene/) · [`daybreak`](examples/daybreak/) · [`contour_relay`](examples/contour_relay/) · [`threshold`](examples/threshold/) · [`prism_studio`](examples/prism_studio/) · [`avatar_studio`](examples/avatar_studio/) · [`hyperfluid_console`](examples/hyperfluid_console/) · [`aetherium_os`](examples/aetherium_os/) · [`photonic_fluid_os`](examples/photonic_fluid_os/) · [`nexus_desktop`](examples/nexus_desktop/) · [`magic_page`](examples/magic_page/) · [`cinema_reel`](examples/cinema_reel/) · [`type_foundry`](examples/type_foundry/) · [`tactile_deck`](examples/tactile_deck/) · [`vfx_stage`](examples/vfx_stage/) · [`shadow_lab`](examples/shadow_lab/) · [`lidar_scan`](examples/lidar_scan/) · [`night_receiver`](examples/night_receiver/) · [`patch_bay`](examples/patch_bay/) · [`kinetic_board`](examples/kinetic_board/) |
| **Meridian Archive episodes** | [`signal09`](examples/signal09/) · [`orbital12`](examples/orbital12/) · [`frequency04`](examples/frequency04/) · [`stairwell087`](examples/stairwell087/) · [`mainframe079`](examples/mainframe079/) · [`siteecho`](examples/siteecho/) · [`meridian_vault`](examples/meridian_vault/) · [`blindspot`](examples/blindspot/) · [`microfiche1974`](examples/microfiche1974/) · [`specimen119`](examples/specimen119/) · [`glass_garden`](examples/glass_garden/) · [`invisible_wing`](examples/invisible_wing/) · [`exchange093`](examples/exchange093/) · [`platform04b`](examples/platform04b/) |
| **Terminal** | [`term_gfx_bench`](examples/term_gfx_bench/) · [`glyphfit_bench`](examples/glyphfit_bench/) · [`glyphfit_studio`](examples/glyphfit_studio/) |
| **Topic studios** | [`ai_sandbox_studio`](examples/ai_sandbox_studio/) · [`algebra_compute_studio`](examples/algebra_compute_studio/) · [`atmos_cmd_studio`](examples/atmos_cmd_studio/) · [`audio_master_studio`](examples/audio_master_studio/) · [`avatar_voxel_studio`](examples/avatar_voxel_studio/) · [`bayes_causal_studio`](examples/bayes_causal_studio/) · [`blueprint_desk`](examples/blueprint_desk/) · [`broadcast_show_studio`](examples/broadcast_show_studio/) · [`cad_geom_studio`](examples/cad_geom_studio/) · [`cartography_studio`](examples/cartography_studio/) · [`channel_code_studio`](examples/channel_code_studio/) · [`cine_lod_studio`](examples/cine_lod_studio/) · [`coast_studio`](examples/coast_studio/) · [`codec_lab_studio`](examples/codec_lab_studio/) · [`compiler_ssa_studio`](examples/compiler_ssa_studio/) · [`crypto_wire_studio`](examples/crypto_wire_studio/) · [`csg_nav_studio`](examples/csg_nav_studio/) · [`db_engine_studio`](examples/db_engine_studio/) · [`edge_ml_studio`](examples/edge_ml_studio/) · [`fieldbook`](examples/fieldbook/) · [`film_render_studio`](examples/film_render_studio/) · [`flight_control_studio`](examples/flight_control_studio/) · [`fluid_sdf_studio`](examples/fluid_sdf_studio/) · [`fluid_sheet_studio`](examples/fluid_sheet_studio/) · [`formal_verify_studio`](examples/formal_verify_studio/) · [`galaxy_studio`](examples/galaxy_studio/) · [`genomics_bio_studio`](examples/genomics_bio_studio/) · [`globe_studio`](examples/globe_studio/) · [`history_studio`](examples/history_studio/) · [`hollow_cloak`](examples/hollow_cloak/) · [`industrial_bus_studio`](examples/industrial_bus_studio/) · [`interiors`](examples/interiors/) · [`manifold_opt_studio`](examples/manifold_opt_studio/) · [`materials_vfx_studio`](examples/materials_vfx_studio/) · [`mech_aero_studio`](examples/mech_aero_studio/) · [`motion_comp_studio`](examples/motion_comp_studio/) · [`net_proto_studio`](examples/net_proto_studio/) · [`ocean_vol_studio`](examples/ocean_vol_studio/) · [`pathtrace_studio`](examples/pathtrace_studio/) · [`physics_motion_studio`](examples/physics_motion_studio/) · [`physics_sim_studio`](examples/physics_sim_studio/) · [`pipeline_ops_studio`](examples/pipeline_ops_studio/) · [`policy_mesh_studio`](examples/policy_mesh_studio/) · [`probe_graph_studio`](examples/probe_graph_studio/) · [`quant_ledger_studio`](examples/quant_ledger_studio/) · [`quantum_sim_studio`](examples/quantum_sim_studio/) · [`reach_mesh_studio`](examples/reach_mesh_studio/) · [`robotics_slam_studio`](examples/robotics_slam_studio/) · [`sci_compute_studio`](examples/sci_compute_studio/) · [`shadow_midi_studio`](examples/shadow_midi_studio/) · [`sigint_feed_studio`](examples/sigint_feed_studio/) · [`sigint_sdr_studio`](examples/sigint_sdr_studio/) · [`sim_reliability_studio`](examples/sim_reliability_studio/) · [`sparse_pde_studio`](examples/sparse_pde_studio/) · [`spatial_master_studio`](examples/spatial_master_studio/) · [`storage_engine_studio`](examples/storage_engine_studio/) · [`strand_hsm_studio`](examples/strand_hsm_studio/) · [`survey_studio`](examples/survey_studio/) · [`sync_telemetry_studio`](examples/sync_telemetry_studio/) · [`synth_rig_studio`](examples/synth_rig_studio/) · [`terrain_audio_studio`](examples/terrain_audio_studio/) · [`transport_raft_studio`](examples/transport_raft_studio/) · [`vault_cas_studio`](examples/vault_cas_studio/) · [`viewpoints`](examples/viewpoints/) · [`vision_cv_studio`](examples/vision_cv_studio/) · [`voice_vqe_lab`](examples/voice_vqe_lab/) |
<!-- examples:end -->

</details>

There's also a [Rust and GPUI host](examples/gpui_host_demo/README.md) that shows ten live Metal widgets. For screenshots, video export and app bundles, see the [native example commands](NOTES.md#native-example-commands).

## Guides

| Topic | Guides |
| --- | --- |
| **Interface** | [Industrial components](docs/guides/industrial-components.md) · [Light controls](docs/guides/light-controls.md) · [Effects and linear guards](docs/guides/effects-and-linear-guards.md) · [Spatial console](docs/guides/spatial-console.md) |
| **Platforms** | [GPUI embedding](docs/guides/gpui-embedding.md) · [WebAssembly](docs/guides/zero-import-wasm.md) · [Shaders](docs/guides/single-source-wgsl-bnaga.md) · [HDR rendering](docs/guides/visual-craft-hdr-pipeline.md) |
| **Maps and surveys** | [Cartography](docs/guides/cartography.md) · [Project Workspace](docs/guides/workspace.md) · [Field surveys](docs/guides/field-survey.md) · [Survey control](docs/guides/survey-control.md) · [Survey history](docs/guides/history.md) · [Field Signals](docs/guides/signals.md) |
| **Drawings** | [Blueprints](docs/guides/blueprints.md) · [Schematics](docs/guides/schematic.md) · [Strata](docs/guides/strata.md) · [Field Studies](docs/guides/field-studies.md) · [Interchange](docs/guides/interchange.md) |
| **Sound** | [Make a sound without hearing it](docs/guides/sound.md) |
| **Upgrading** | [From 3.2 to 4.0](docs/guides/upgrade-4.0.md) |

## How the repo fits together

```text
libs/       Reusable Blood packages, grouped by area
examples/   Native programs, plus the WebAssembly source for some studios
web/        WebAssembly source for the other studios
docs/       The published site: studios, Storybook, API reference and guides
rust/       Rust crate for embedding Blood surfaces in GPUI
tools/      Project generator, shader compiler, docs generators and checks
catalog/    Package and studio lists behind the README, catalog and gallery
scripts/    Studio builds and checks
```

`workspace.blood` lists every package. Eight of them are shared WebAssembly entry points: [`field_studies_wasm`](web/field_studies_wasm/), [`instruments_wasm`](web/instruments_wasm/), [`interchange_wasm`](web/interchange_wasm/), [`umbra_wasm`](web/umbra_wasm/), [`field_recorder`](web/field_recorder/), [`field_signals`](web/field_signals/), [`project_workspace`](web/project_workspace/), [`project_workspace_surface`](web/project_workspace_surface/). The other browser packages build on their own, so a root `blood check` doesn't cover them.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) covers worktrees, where things live, what `std` already has, and which tests to run. If you change a public API or a story, [regenerate the hosted docs](docs/guides/industrial-components.md#check-the-hosted-docs).

[NOTES.md](NOTES.md) keeps the longer package notes and past benchmark results.

## License

MIT. See [LICENSE](LICENSE). The sample data has its own terms: see the [Interchange](docs/web_interchange_studio/data/README.md) and [field sample](docs/web_project_studio/data/README.md) notes, including the Bedretto scan by Pooya Hamdi under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
