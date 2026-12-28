// A link means another studio actually demonstrates this feature. The mode
// numbers are the hosts' zero-based mode selectors, also used in their URLs.
const StudioAvailability = (() => {
  const shared = {
    bm_strata_view: ["web_strata_studio", 2, "Station"],
    bm_point_cloud: ["web_cloud_inspector", 0, "point clouds"],
    bm_point_view: ["web_cloud_inspector", 0, "point renderer"],
    bm_laz: ["web_cloud_inspector", 0, "LAZ reader"],
    bm_route_profile: ["web_trail_inspector", 0, "elevation profile"],
    bm_workspace: ["web_project_studio", 0, "editor"],
    bm_project: ["web_project_studio", 0, "project library"],
    bm_site_survey: ["web_project_studio", 0, "registered building"],
    bm_layer_tree: ["web_layer_inspector", 0, "Layers"],
    bm_riser: ["web_field_studies", 0, "Riser"],
    bm_swarm: ["web_field_studies", 1, "Swarm"],
    bm_drift: ["web_field_studies", 2, "Drift"],
    bm_lineage: ["web_field_studies", 3, "Loom"],
    bm_folio: ["web_field_studies", 4, "Folio"],
    bm_caustics: ["web_umbra_studio", 2, "Orbit light field"],
    bm_geo: ["web_map_studio", 6, "Survey control"],
    bm_map_topo: ["web_map_studio", 0, "Terrain"],
    bm_map_vector: ["web_map_studio", 7, "Streets"],
    bm_map_galaxy: ["web_map_studio", 4, "Galaxy"],
    bm_audio_io: ["web_audio_master", 0, "Open and Export"],
    bm_audio_meter: ["web_audio_master", 0, "Report"],
    bm_dynamics_master: ["web_audio_master", 0, "Loudness"],
    bm_rf_channel: ["web_sigint_sdr", 0, "Fading of distant stations"],
    bm_image_cv: ["web_vision_cv", 0, "Edges, corners & 2D CV"],
    bm_qr_barcode: ["web_vision_cv", 1, "Thresholding, morphology & codes"],
    bm_pdf_mini: ["web_vision_cv", 2, "Document warp & inspection"],
    bm_color_profile: ["web_vision_cv", 3, "Color science & HDR"],
    bm_cv_morph: ["web_vision_cv", 1, "Otsu/Sauvola, Morphology, Union-Find CCL & Meijster EDT"],
    bm_cv_homography: ["web_vision_cv", 2, "Hartley-DLT RANSAC, Bicubic Warp & 2D Phase Correlation"],
    bm_cv_color_hdr: ["web_vision_cv", 3, "5-Op HDR Tone Map, CLAHE, Bilateral & CIEDE2000"],
  };

  // Only describe a platform requirement when the example really needs it.
  const native = {
    bm_light_metal: "This renderer needs an Apple Metal device. Build examples/umbra on macOS to use it.",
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
    bm_audio_denoise: "It takes noise, clicks and sharp S sounds out of a recording that a host supplies. The native example in examples/audio_master_studio runs it.",
    bm_audio_reverb: "It puts a sound in a room, for a host that supplies the sound. The native example in examples/audio_master_studio runs it.",
    bm_audio_codec_pcm: "It reads and writes broadcast sound files for a host. The native example in examples/audio_master_studio runs it.",
    bm_audio_lufs: "It measures and sets loudness for a host that supplies the sound. The Audio Master page reads its loudness with bm_audio_meter.",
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
    return { bm_light_controls: 0, bm_schematic: 2, bm_map_tiles: 9, bm_materials: 1, bm_media_ingest: 1 }[name];
  }

  return { forStory, entryMode };
})();
