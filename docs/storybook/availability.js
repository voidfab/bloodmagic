// A link means another studio actually demonstrates this feature. The mode
// numbers are the hosts' zero-based mode selectors, also used in their URLs.
const StudioAvailability = (() => {
  const shared = {
    bm_magic_instruments: ["web_magic_page", 0, "Pulse"],
    bm_magic_looks: ["web_magic_page", 1, "Sky"],
    bm_magic_map: ["web_magic_page", 2, "Fleet"],
    bm_magic_world: ["web_magic_page", 3, "Signal"],
    bm_pathtrace: ["web_cinema_studio", 1, "Cornell path tracer"],
    bm_geo: ["web_map_studio", 6, "Survey control"],
    bm_map_topo: ["web_map_studio", 0, "Terrain"],
    bm_map_galaxy: ["web_map_studio", 4, "Galaxy"],
    bm_sdf3d: ["web_fluid_sdf", 1, "CSG SDF"],
    bm_layout_grid: ["web_fluid_sdf", 2, "Grid 2D"],
    bm_particles_gpu: ["web_vfx_icons", 0, "Particle & ribbon VFX"],
    bm_gestures: ["web_vfx_icons", 2, "Spring & rubber-band"],
    bm_icon_pack: ["web_vfx_icons", 3, "SDF vector icons"],
    bm_rig_ik: ["web_synth_rig", 0, "FABRIK IK"],
    bm_lsystem: ["web_synth_rig", 2, "3D L-system"],
    bm_motion_machine: ["web_xpbd_motion", 1, "Motion graph"],
    bm_reaction_fx: ["web_xpbd_motion", 2, "Gray–Scott"],
    bm_avatar_director: ["web_avatar_voxel", 1, "Avatar gaze"],
    bm_shader_graph: ["web_avatar_voxel", 2, "Shader graph"],
    bm_volumetrics: ["web_ocean_vol", 2, "Clouds & rays"],
    bm_mesh_ops: ["web_ocean_vol", 3, "Arch mesh"],
    bm_bvh_accel: ["web_terrain_audio", 1, "BVH raycast"],
    bm_audio_graph: ["web_terrain_audio", 2, "Audio graph"],
    bm_layout_flex: ["web_terrain_audio", 3, "Flexbox"],
    bm_navmesh: ["web_csg_nav", 1, "NavMesh"],
    bm_svg_dom: ["web_csg_nav", 2, "SVG paths"],
    bm_color_lut: ["web_csg_nav", 3, "3D LUT"],
    bm_decals: ["web_atmos_cmd", 1, "Decals"],
    bm_command_palette: ["web_atmos_cmd", 2, "Command palette"],
    bm_undo_tree: ["web_atmos_cmd", 3, "Undo tree"],
    bm_lod_mesh: ["web_cine_lod", 1, "LOD blending"],
    bm_color_harmony: ["web_cine_lod", 2, "OKLCH & CVD"],
    bm_task_graph: ["web_cine_lod", 3, "Task graph"],
    bm_cloth_hair: ["web_strand_hsm", 1, "Hair strands"],
    bm_table_pivot: ["web_strand_hsm", 2, "Pivot table"],
    bm_state_machine: ["web_strand_hsm", 3, "Statechart"],
    bm_sdf_font_fx: ["web_shadow_midi", 1, "SDF emblem"],
    bm_rich_editor: ["web_shadow_midi", 2, "Block editor"],
    bm_midi_seq: ["web_shadow_midi", 3, "MIDI & arp"],
    bm_chart_network: ["web_probe_graph", 1, "Graph layout"],
    bm_hotkey_router: ["web_probe_graph", 2, "Hotkey router"],
    bm_binary_pack: ["web_probe_graph", 3, "Packet inspector"],
    bm_procedural_tex: ["web_fluid_sheet", 1, "Procedural texture"],
    bm_spreadsheet_eval: ["web_fluid_sheet", 2, "Sheet DAG"],
    bm_regex_lite: ["web_fluid_sheet", 3, "Regex NFA"],
    bm_video_surface: ["web_sigint_feed", 0, "Multiview"],
    bm_sensor_bus: ["web_sigint_feed", 2, "Sensor bus"],
    bm_device_discovery: ["web_sigint_feed", 3, "Discovery"],
    bm_audio_io: ["web_audio_pro", 1, "Codecs & resampling"],
    bm_audio_meter: ["web_audio_pro", 2, "LUFS & meters"],
    bm_audio_dsp_pro: ["web_audio_pro", 3, "EQ & spectral"],
    bm_audio_spectral: ["web_voice_vqe", 1, "Mel & formants"],
    bm_audio_ab_compare: ["web_voice_vqe", 2, "A/B & quality"],
    bm_audio_capture_ui: ["web_voice_vqe", 3, "Capture & routing"],
    bm_kinetic_type: ["web_motion_comp", 1, "Kinetic type"],
    bm_optical_flow: ["web_motion_comp", 2, "Optical flow"],
    bm_video_scopes: ["web_motion_comp", 3, "Video scopes"],
    bm_vector_path: ["web_cad_nurbs", 1, "Vector paths"],
    bm_cad_constraints: ["web_cad_nurbs", 2, "Sketch CAD"],
    bm_mesh_io: ["web_cad_nurbs", 3, "Mesh I/O"],
    bm_ui_inspector_mcp: ["web_gpui_agent", 1, "AI inspector"],
    bm_dock_layout_v2: ["web_gpui_agent", 2, "Dock v2"],
    bm_perf_profiler: ["web_gpui_agent", 3, "Flamegraph"],
    bm_crdt_state: ["web_sync_telemetry", 1, "CRDT state"],
    bm_timeseries_db: ["web_sync_telemetry", 2, "TSDB Gorilla"],
    bm_event_replay: ["web_sync_telemetry", 3, "Event replay"],
    bm_btree_kv: ["web_data_query", 1, "B+Tree MVCC"],
    bm_sql_lite: ["web_data_query", 2, "SQL engine"],
    bm_json_query: ["web_data_query", 3, "JSON query"],
    bm_compress_lz: ["web_vault_cas", 1, "Compress LZ"],
    bm_merkle_cas: ["web_vault_cas", 2, "Merkle CAS"],
    bm_patch_diff: ["web_vault_cas", 3, "Patch diff"],
    bm_dns_wire: ["web_net_proto", 1, "DNS wire"],
    bm_pcap_inspect: ["web_net_proto", 2, "PCAP & BPF-lite"],
    bm_net_sim: ["web_net_proto", 3, "Net simulator"],
    bm_quic_frame: ["web_transport_raft", 1, "QUIC framing"],
    bm_tls_record: ["web_transport_raft", 2, "TLS 1.3 framing"],
    bm_sdp_rtp: ["web_transport_raft", 3, "SDP & RTP/RTCP"],
    bm_bpe_token: ["web_ai_sandbox", 1, "BPE tokenizer"],
    bm_vector_ann: ["web_ai_sandbox", 2, "Vector ANN"],
    bm_expr_vm: ["web_ai_sandbox", 3, "Expr VM"],
    bm_astar_grid: ["web_robotics_slam", 1, "A* & costmap"],
    bm_kinematics_6dof: ["web_robotics_slam", 2, "6-DOF kinematics"],
    bm_lidar_slam: ["web_robotics_slam", 3, "2D LiDAR SLAM"],
    bm_dynamics_master: ["web_spatial_master", 1, "Mastering dynamics"],
    bm_pitch_time: ["web_spatial_master", 2, "Pitch & time"],
    bm_granular_synth: ["web_spatial_master", 3, "Granular synth"],
    bm_token_claims: ["web_policy_mesh", 1, "Token claims"],
    bm_rate_governor: ["web_policy_mesh", 2, "Rate governor"],
    bm_circuit_mesh: ["web_policy_mesh", 3, "Circuit mesh"],
    bm_graph_algos: ["web_compiler_graph", 1, "Graph algorithms"],
    bm_cron_sched: ["web_compiler_graph", 2, "Cron scheduler"],
    bm_schema_valid: ["web_compiler_graph", 3, "JSON Schema"],
    bm_fec_codec: ["web_rf_bus", 1, "FEC codec"],
    bm_ble_gatt: ["web_rf_bus", 2, "BLE GATT framing"],
    bm_can_bus: ["web_rf_bus", 3, "CAN-FD & DBC"],
    bm_qr_barcode: ["web_vision_doc", 1, "QR & barcodes"],
    bm_pdf_mini: ["web_vision_doc", 2, "Mini PDF"],
    bm_color_profile: ["web_vision_doc", 3, "Color science"],
    bm_linalg_dense: ["web_sci_compute", 1, "Dense linear algebra"],
    bm_opt_solver: ["web_sci_compute", 2, "Optimization & LP"],
    bm_ode_sim: ["web_sci_compute", 3, "ODE & symplectic"]
  };

  // Only describe a platform requirement when the example really needs it.
  const native = {
    bm_cabi: "The C bridge connects a native host to Blood widgets. Running it requires a linked library and a Metal surface.",
    bm_ui_draw: "The renderer submits draws to Metal. The design preview illustrates its geometry and the panel comparison uses native reference images.",
    bm_text_gpu: "The text engine draws from a Metal glyph atlas. The design preview uses the browser’s text renderer to show the available type styles.",
    bm_multiwindow: "Moving tabs between OS windows needs the desktop window manager. You can try the layout in the design preview.",
    bm_platform_gpu: "Running the backend checks requires platform shader tools and a native GPU device.",
    bm_wgsl: "The build translates these shaders to several native formats. Compilation and backend validation run in the local toolchain.",
    bm_wgsl_suite: "These shaders are compiled and checked with the local GPU toolchain. The web studios use the resulting drawing techniques.",
    bm_glass: "Compositing a translucent layer over a native scene requires a Metal host. The design preview lets you explore the panel layout."
  };
  const library = {
    bm_layout: "The layout solver calculates sizes and positions for a host to draw. It has no standalone surface.",
    bm_chrome: "The desktop workbench owns the window controls. The design preview shows how the chrome frames a panel.",
    bm_anim: "The animation helpers drive other controls. Use the design preview to tune the response and try reduced motion.",
    bm_font: "The font library loads and rasterizes faces for renderers. The design preview lets you compare the type styles.",
    bm_text_shaper: "Text shaping runs inside a layout engine. Try different roles and sizes in the design preview.",
    bm_chat_stream: "The stream model expects a host to supply incoming text and display it. The code preview shows how to append a reply.",
    bm_diff_viewer: "The diff model produces changes for a host editor. There is no dedicated browser editor for this package.",
    bm_data_inspector: "The inspector reads data supplied by a host. Its design preview demonstrates a table layout with sample values.",
    bm_agent_canvas: "The task graph needs a host to supply tasks and dependencies. The design preview illustrates graph connections.",
    bm_grid_sheet: "Spreadsheet formulas and references run in the sheet model. The design preview is a table specimen.",
    bm_calendar_gantt: "The scheduling model computes dates and dependencies. Its calendar view has no dedicated web demo.",
    bm_chart_3d_geo: "The library projects data for charts and maps. Its public declarations describe how to supply points and select a projection.",
    bm_ime_input: "Composition events come from the host input method. The design preview illustrates the controls, without an IME session.",
    bm_clipboard_dnd: "Clipboard formats and drag targets are negotiated by a host. The example covers the data exchange.",
    bm_query: "The query cache manages application data. It has no rendering surface of its own.",
    bm_motion_script: "Motion scripts describe timing and camera moves for a renderer. The design preview illustrates movement in a panel.",
    bm_plot: "This package calculates scales and geometry for a plotting surface. Try the sample signals in the design preview.",
    bm_postfx: "These effects process frames inside a rendering pipeline. The snippet shows how to configure the pass.",
    bm_spatial_audio: "The spatial mixer produces audio for a host. This catalog has no standalone binaural playback demo.",
    bm_canvas: "The native canvas draws into a host surface. The design preview shows sample signals and meters.",
    bm_wm: "The window manager lives inside a desktop host. You can arrange the sample windows in the design preview.",
    bm_plugin: "Plugins register commands, widgets and themes inside a host application. A plugin registry has no interface of its own.",
    bm_verify: "This library runs property tests and replays failing inputs in the Blood test runner.",
    bm_parallel: "The SIMD helpers process batches of data inside other components. They have no standalone interface.",
    bm_a11y: "Accessibility checks run against a host’s controls. The design preview lets you inspect token contrast.",
    bm_docgen: "The generator runs at build time. Open the API reference to see the pages it produces.",
    bm_state_persist: "Snapshots and recovery run inside a host that owns the document and its storage.",
    bm_perf_lab: "The test suite checks frame budgets and reference images. You can try the panel comparison in Storybook.",
    bm_driver_suite: "The scenario runner drives a target application and collects test results.",
    bm_plugin_wasm: "This library manages permissions and execution budgets for plugins loaded by a host.",
    bm_mcp_server: "The server handles protocol messages for a host application. Its public API documents the requests and responses.",
    bm_scene_dsl: "The scene parser turns a description into data for a renderer. It does not display the scene on its own.",
    bm_atlas_pack: "The packer lays out texture regions for a renderer. Its output is a set of atlas coordinates.",
    bm_render_graph: "The graph schedules rendering work. The design preview illustrates connections between passes.",
    bm_scene3d_gltf: "The loader reads mesh and animation data for a 3D renderer. It has no standalone viewer.",
    bm_tokens: "This library exports color and design values for other components. Try the palettes and contrast checks in the design preview.",
    bm_theme: "Themes apply across the library. Use the design preview to try a palette, panel shape or motion setting.",
    bm_signals: "Signals connect state and derived values inside other components. The design preview illustrates a live readout."
  };

  function forStory(story, studios, preview) {
    const [slug, mode, label] = shared[story.name] || [];
    const host = studios.find(s => s.slug === slug);
    if (host) return {
      title: "Shared studio", detail: host.title + " includes this component in its " + label + " view.",
      host, mode, label
    };
    if (native[story.name]) return { title: "Native example", detail: native[story.name] };
    if (library[story.name]) return { title: "Library component", detail: library[story.name] };
    const available = {
      "Design preview": "The design preview shows an interactive example.",
      "Code preview": "The code preview shows how to use the component.",
      "Overview": "The API reference lists its public declarations."
    };
    return { title: "No standalone studio", detail: "This component has no dedicated browser demo. " + available[preview] };
  }

  // Some studios open on a different tool than their primary package.
  function entryMode(name) {
    return { bm_materials: 1, bm_synth_dsp: 1, bm_media_ingest: 1 }[name];
  }

  return { forStory, entryMode };
})();
