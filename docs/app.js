const THEME_NAMES = ["Obsidian Dark", "Paper Light", "Swiss Minimal", "High Contrast"];
const TOKEN_LABELS = ["bg", "surface", "surface-hi", "border", "text", "muted", "accent", "accent2"];
const CAT_NAMES = ["Core UI", "Viz & Showcase", "GPU & Type", "Action"];
const SIGNAL_UNITS = ["ms", "kops/s", "ms"];

const COMMANDS = [
  {
    id: 0, title: "bm_theme", cat: 0, layer: "Core UI",
    desc: "WCAG 2.1 contrast-checked token presets with damped spring color morphing.",
    memory: "16 KB BSS slab / caps: []", targets: "Metal, Vulkan, DX12, WASM",
    code: `// bm_theme — WCAG 2.1 tokens + spring interpolation (caps: [])
pub fn set_preset(preset: u32) -> u32 {
    pg_set_theme(preset % 4u32) // Obsidian | Paper | Swiss | Hi-Contrast
}
pub fn contrast_ratio(fg_lum: f32, bg_lum: f32) -> f32 {
    let hi = if fg_lum > bg_lum { fg_lum } else { bg_lum }
    let lo = if fg_lum < bg_lum { fg_lum } else { bg_lum }
    (hi + 0.05) / (lo + 0.05)   // >= 7.0:1 AAA verified every frame
}`
  },
  {
    id: 1, title: "bm_plugin", cat: 0, layer: "Core UI",
    desc: "Zero-alloc capability-scoped plugin registry and deterministic lifecycle hooks.",
    memory: "Static vtable / caps: []", targets: "Native + WASM32",
    code: `// bm_plugin — typed capability-scoped plugin contract
pub struct PluginSlot { pub id: u32, pub priority: u16, pub active: u8 }
pub fn dispatch_frame(dt_s: f32, active_mask: u32) -> u32 {
    // Deterministic tick order; zero dynamic dispatch allocations
    step_registered_slots(dt_s, active_mask)
}`
  },
  {
    id: 2, title: "bm_layout", cat: 0, layer: "Core UI",
    desc: "Single-pass flexbox and constraint geometry solver over flat rect arenas.",
    memory: "Flat f32 arena / 0 heap", targets: "Native + WASM32",
    code: `// bm_layout — flat rect arena constraint pass
pub struct Rect { pub x: f32, pub y: f32, pub w: f32, pub h: f32 }
pub fn split_row(bounds: Rect, ratio: f32, gap: f32) -> (Rect, Rect) {
    let lw = (bounds.w - gap) * ratio
    let left = Rect { x: bounds.x, y: bounds.y, w: lw, h: bounds.h }
    let right = Rect { x: bounds.x + lw + gap, y: bounds.y, w: bounds.w - lw - gap, h: bounds.h }
    (left, right)
}`
  },
  {
    id: 3, title: "bm_chrome", cat: 0, layer: "Core UI",
    desc: "Window chrome, dockable tab strips, status bars, and Cmd+K fuzzy command palette.",
    memory: "Static 4 KB index / 0 alloc", targets: "Metal, WebGPU, WASM",
    code: `// bm_chrome — zero-alloc boundary-aware fuzzy command palette
@export("pg_fuzzy_search")
pub fn pg_fuzzy_search(query_len: u32) -> u32 {
    // Evaluates word-boundary starts, streak bonuses & title bitmask
    fuzzy_search_internal(query_len)
}`
  },
  {
    id: 4, title: "bm_charts", cat: 1, layer: "Viz & Showcase",
    desc: "4-pane GPU data-viz workbench: 256-pt streaming splines + EMA, 64-bar OHLCV candles, 8x3 spring latency bars & 32x16 bilinear thermal heatmap.",
    memory: "16 KB BSS / 17.4 KB WASM", targets: "Metal, WebGPU, WASM",
    showcaseId: "chart_studio",
    code: `// bm_charts — 4-pane zero-copy GPU charting core (caps: [], 0 imports)
@export("step_charts")
pub fn step_charts(dt_ms: f32) {
    // 256-pt ring + 1-2-5 Wilkinson ticks + 64-bar OHLCV + 8x3 springs + 32x16 heatmap
    step_charts_impl(dt_ms)
}
@export("wheel_zoom")
pub fn wheel_zoom(nx: f32, delta: f32) {
    // Cursor-anchored zoom with dynamic visible Y-axis tick rescaling
    wheel_zoom_impl(nx, delta)
}`
  },
  {
    id: 5, title: "bm_nodegraph", cat: 1, layer: "Viz & Showcase",
    desc: "Interactive 9-node spatial DAG with cubic Bezier routing, magnetic port snapping, cycle rejection & undo/redo.",
    memory: "32 KB BSS / 27.0 KB WASM", targets: "Metal, WebGPU, WASM",
    showcaseId: "nodegraph_studio",
    code: `// bm_nodegraph — zero-copy spatial DAG engine (caps: [], 0 imports)
@export("pointer_down")
pub fn pointer_down(sx: f32, sy: f32, shift_held: u32) -> u32 {
    // Minimap pan, magnetic port wiring, marquee select, grid-snapped drag
    pointer_down_impl(sx, sy, shift_held)
}
@export("connect_ports")
pub fn connect_ports(src_p: u32, dst_p: u32) -> i32 {
    // Typed port check + BFS cycle rejection + undoable edge commit
    connect_with_undo(src_p.to_u64(), dst_p.to_u64())
}`
  },
  {
    id: 6, title: "bm_richtext", cat: 0, layer: "Core UI",
    desc: "100,000-line virtualized code & structured log editor with 11-kind tokenizer, spring caret, Cmd+F search & Undo/Redo.",
    memory: "128 KB BSS / 46.3 KB WASM", targets: "Metal, WebGPU, WASM",
    showcaseId: "code_canvas",
    code: `// bm_richtext — 100K O(1) virtualized editor & 11-kind tokenizer (caps: [])
@export("apply_search")
pub fn apply_search(len: u32) -> u32 {
    // Full 100,000-line case-insensitive scan + 128-bin minimap ticks in ~38 ms
    apply_search_impl(len)
}
@export("step_editor")
pub fn step_editor(dt_ms: f32) -> u32 {
    // Inertial scroll + critically-damped spring caret + zero-copy visible rows
    step_editor_impl(dt_ms)
}`
  },
  {
    id: 7, title: "bm_splitflap", cat: 1, layer: "Viz & Showcase",
    desc: "144-drum gravity-hinged Solari split-flap board, 14-seg Futaba VFD & 6-tube Nixie array.",
    memory: "16 KB BSS / 19.1 KB WASM", targets: "Metal + WebGPU WGSL",
    showcaseId: "kinetic_board",
    code: `// bm_splitflap — 6x24 Solari split-flap physics + 14-seg VFD encoder
@export("step_board")
pub fn step_board(dt_s: f32) -> u32 {
    // 144 gravity-hinged drums + bounce phase inside 16 KB static slab
    // Zero heap allocations, 0 WASM imports, 0.38 ms GPU PBR card pass
    step_drums_internal(dt_s)
}`
  },
  {
    id: 8, title: "bm_patchbay", cat: 1, layer: "Viz & Showcase",
    desc: "Modular audio/signal jack matrix with Verlet catenary cable physics and live routing.",
    memory: "16 KB BSS / 19.6 KB WASM", targets: "Metal + WebGPU WGSL",
    showcaseId: "patch_bay",
    code: `// bm_patchbay — Verlet catenary cables + live audio signal routing
@export("step_patchbay")
pub fn step_patchbay(dt_s: f32) -> u32 {
    // Distance constraints + gravity sag + glowing jack signal pulses
    // Zero heap allocations, 0 WASM imports, 0.45 ms GPU shader pass
    solve_verlet_cables(dt_s)
}`
  },
  {
    id: 9, title: "bm_lidar", cat: 1, layer: "Viz & Showcase",
    desc: "Real-time volumetric point-cloud radar sweep with acoustic ping decay and depth heatmaps.",
    memory: "16 KB BSS / 11.9 KB WASM", targets: "Metal + WebGPU WGSL",
    showcaseId: "lidar_scan",
    code: `// bm_lidar — volumetric radar sweep & point-cloud decay solver
@export("step_lidar")
pub fn step_lidar(dt_s: f32) -> u32 {
    // 360-deg beam sweep, surface echo scatter & phosphor decay buffer
    // Zero heap allocations, 0 WASM imports, 11.9 KB freestanding WASM
    advance_radar_sweep(dt_s)
}`
  },
  {
    id: 10, title: "bm_lighting", cat: 2, layer: "GPU & Type",
    desc: "Analytic PBR GGX specular, soft shadow volumes, rim lighting, and HDR tone mapping.",
    memory: "Uniform block / WGSL", targets: "bnaga -> MSL/SPV/HLSL/WebGPU",
    code: `// bm_lighting — single-source WGSL PBR parameters packed for GPU
pub struct LightRig {
    pub key_dir_x: f32, pub key_dir_y: f32, pub key_dir_z: f32,
    pub exposure: f32,  pub rim_gain: f32,  pub roughness_bias: f32
}`
  },
  {
    id: 11, title: "bm_vfx", cat: 2, layer: "GPU & Type",
    desc: "GPU particle emitters, dual-Kawase bloom, CRT phosphor, dither, and ASCII post-FX.",
    memory: "Compute ring / WGSL", targets: "bnaga -> MSL/SPV/HLSL/WebGPU",
    code: `// bm_vfx — composable screen-space look & particle pass config
pub const LOOK_HDR: u32 = 0u32
pub const LOOK_CRT: u32 = 1u32
pub const LOOK_ASCII: u32 = 2u32
pub const LOOK_DITHER: u32 = 3u32`
  },
  {
    id: 12, title: "bm_type", cat: 2, layer: "GPU & Type",
    desc: "Pure-Blood WOFF2/TTF parsing, fibrin shaping, and 2.4 us/glyph analytic R8 rasterization.",
    memory: "caps: [] / 0 CoreText FFI", targets: "macOS, Linux, Windows, WASM",
    code: `// bm_type — blood-woff + blood-font-raster (zero CoreText FFI)
// Cold 16pt raster: 2.4-4.6 us/glyph | Warm cache: 63 ns/glyph
pub fn raster_ascii_atlas(woff2_ptr: u32, len: u32, px: f32) -> u32 {
    // Identical R8 alpha bitmaps on Metal, Vulkan, DX12 & WASM32
    bake_r8_atlas(woff2_ptr, len, px)
}`
  },
  {
    id: 13, title: "bm_controls", cat: 0, layer: "Core UI",
    desc: "Tactile rotary encoders, detented faders, guarded toggle switches, and VU meters.",
    memory: "Flat control state slab", targets: "Metal, WebGPU, WASM",
    code: `// bm_controls — detented rotary encoder with spring snap
pub fn step_detent(angle: f32, steps: u32, stiffness: f32) -> f32 {
    let step_rad = 6.28318531 / steps.to_f32()
    let nearest = ((angle / step_rad) + 0.5).to_i64().to_f32() * step_rad
    angle + (nearest - angle) * stiffness
}`
  },
  { id: 14, title: "Toggle Theme", cat: 3, desc: "Cycle Obsidian Dark -> Paper Light -> Swiss Minimal -> High Contrast [T]" },
  { id: 15, title: "Switch Inspect Mode", cat: 3, desc: "Flip all showcase cards between Live WebGPU Preview and Blood API [I]" },
  { id: 16, title: "Inject Telemetry Spike", cat: 3, desc: "Inject synthetic GPU frame burst into live Blood WASM ring buffer" },
  { id: 17, title: "Open Architecture Map", cat: 3, desc: "Switch to Tab 02: Primitive Catalog, bnaga WGSL & Pure-Blood Font Stack" }
];

const SHOWCASES = [
  {
    id: "kinetic_board",
    cmdId: 7,
    name: "KineticBoard",
    primitive: "bm_splitflap",
    wasmSize: "19.1 KB",
    wasmBytes: "19,601 B",
    gpuMs: "0.38 ms",
    wgslLines: "splitflap.wgsl (35 KB)",
    href: "./web_kinetic_board/",
    tagline: "144-drum gravity-hinged Solari split-flap board + Futaba 14-seg VFD + 6-tube Nixie depth array.",
    guarantees: "caps: [] · 0 WASM imports · 16 KB BSS slab"
  },
  {
    id: "patch_bay",
    cmdId: 8,
    name: "PatchBay",
    primitive: "bm_patchbay",
    wasmSize: "19.6 KB",
    wasmBytes: "20,113 B",
    gpuMs: "0.45 ms",
    wgslLines: "patchbay.wgsl (37 KB)",
    href: "./web_patch_bay/",
    tagline: "Interactive modular synth jack matrix with Verlet catenary cable physics and live Web Audio synth.",
    guarantees: "caps: [] · 0 WASM imports · 16 KB BSS slab"
  },
  {
    id: "lidar_scan",
    cmdId: 9,
    name: "LidarScan",
    primitive: "bm_lidar",
    wasmSize: "11.9 KB",
    wasmBytes: "12,142 B",
    gpuMs: "0.41 ms",
    wgslLines: "lidar.wgsl (28 KB)",
    href: "./web_lidar_scan/",
    tagline: "Real-time volumetric point-cloud radar sweep with acoustic ping decay and WebGPU depth shaders.",
    guarantees: "caps: [] · 0 WASM imports · 16 KB BSS slab"
  },
  {
    id: "nodegraph_studio",
    cmdId: 5,
    name: "NodeGraph Studio",
    primitive: "bm_nodegraph",
    wasmSize: "27.0 KB",
    wasmBytes: "27,604 B",
    gpuMs: "0.42 ms",
    wgslLines: "nodegraph.wgsl (24 KB)",
    href: "./web_nodegraph_studio/",
    tagline: "Interactive 9-node spatial audio/shader DAG with magnetic Bezier wires, cycle rejection, marquee select & minimap.",
    guarantees: "caps: [] · 0 WASM imports · 32 KB BSS slab"
  },
  {
    id: "chart_studio",
    cmdId: 4,
    name: "Chart Studio",
    primitive: "bm_charts",
    wasmSize: "17.4 KB",
    wasmBytes: "17,866 B",
    gpuMs: "0.38 ms",
    wgslLines: "charts.wgsl (23 KB)",
    href: "./web_chart_studio/",
    tagline: "4-pane GPU data-viz workbench: 256-pt streaming splines + EMA, 64-bar OHLCV candles, 8x3 spring latency bars & 32x16 bilinear thermal heatmap.",
    guarantees: "caps: [] · 0 WASM imports · 16 KB BSS slab"
  },
  {
    id: "optics_glass",
    cmdId: 10,
    name: "Optics Glass",
    primitive: "bm_optics",
    wasmSize: "13.6 KB",
    wasmBytes: "13,892 B",
    gpuMs: "0.35 ms",
    wgslLines: "bm_optics.wgsl (32 KB)",
    href: "./web_optics_glass/",
    tagline: "Single-source WGSL liquid-glass refraction, chromatic dispersion & specular caustics compiled via bnaga to Metal, SPIR-V, HLSL & WebGPU.",
    guarantees: "caps: [] · 0 WASM imports · 4 KB BSS slab",
    code: `// bm_optics — single-source WGSL -> Metal/SPIR-V/HLSL/WebGPU liquid glass
@export("step_optics")
pub fn step_optics(dt_s: f32) -> u32 {
    // Updates refractive IOR, dispersion, Fresnel rim & lens spring trajectory
    // 13.6 KB freestanding Blood WASM, 0 imports, identical shader on all GPUs
    step_optics_impl(dt_s)
}`
  },
  {
    id: "code_canvas",
    cmdId: 6,
    name: "Code Canvas 100K",
    primitive: "bm_richtext",
    wasmSize: "46.3 KB",
    wasmBytes: "47,428 B",
    gpuMs: "0.36 ms",
    wgslLines: "WebGPU Minimap + 100K O(1)",
    href: "./web_code_canvas/",
    tagline: "100,000-line virtualized Blood + WGSL code & structured telemetry log editor with 11-kind tokenizer, spring caret, Cmd+F & minimap scrubber.",
    guarantees: "caps: [] · 0 WASM imports · 128 KB BSS slab"
  },
  {
    id: "datagrid_studio",
    cmdId: 6,
    name: "DataGrid 100K",
    primitive: "bm_table",
    wasmSize: "21.8 KB",
    wasmBytes: "22,311 B",
    gpuMs: "0.28 ms",
    wgslLines: "100K O(1) Grid + Tree-Table",
    href: "./web_datagrid_studio/",
    tagline: "100,000-row virtualized sortable/filterable fleet grid & collapsible hierarchical tree-table with pinned NODE ID, inline CPU bars, 16-sample sparklines & divider resize.",
    guarantees: "caps: [] · 0 WASM imports · 512 KB BSS slab",
    code: `// bm_table — 100K O(1) virtualized grid & tree-table core (caps: [], 0 imports)
@export("click_header")
pub fn click_header(col: u32) -> u32 {
    // O(1) invertible affine permutation sort across 100,000 virtual rows
    click_header_impl(col)
}
@export("apply_filter")
pub fn apply_filter(len: u32) -> u32 {
    // Zero-alloc substring + severity filter + 30-node collapsible Tree View
    apply_filter_impl(len)
}`
  },
  {
    id: "dock_studio",
    cmdId: 3,
    name: "Dock Studio",
    primitive: "bm_dock",
    wasmSize: "20.9 KB",
    wasmBytes: "21,410 B",
    gpuMs: "0.31 ms",
    wgslLines: "Binary Split-Tree + 5-Zone Drop",
    href: "./web_dock_studio/",
    tagline: "Multi-pane binary split-tree window manager with 5-zone tab drag/merge, gutter resize, zoom, pin/dirty badges & workspace presets.",
    guarantees: "caps: [] · 0 WASM imports · Pure Blood WASM",
    code: `// bm_dock — binary split-tree docking & tab-strip core (caps: [], 0 imports)
@export("dock_drop_tab")
pub fn dock_drop_tab(tab_id: u32, target_leaf: u32, zone: u32) -> u32 {
    // 5-zone drop: center merge or N/S/E/W binary split with auto-prune
    drop_tab_impl(tab_id, target_leaf, zone)
}`
  },
  {
    id: "form_studio",
    cmdId: 13,
    name: "Form Studio",
    primitive: "bm_forms",
    wasmSize: "21.3 KB",
    wasmBytes: "21,778 B",
    gpuMs: "0.29 ms",
    wgslLines: "OKLCH/HSV + Scrubbers + Combobox",
    href: "./web_form_studio/",
    tagline: "Validated inputs, Blender/Figma numeric scrubbers, multi-tag searchable combobox, OKLCH/HSV color picker with WCAG AAA & spring toggles.",
    guarantees: "caps: [] · 0 WASM imports · Pure Blood WASM",
    code: `// bm_forms — accessible form controls & OKLCH color picker (0 imports)
@export("forms_scrub")
pub fn forms_scrub(id: u32, delta_px: f32, fine: u32) -> f32 {
    // Shift 0.1x precision scrub + bounds clamp + dirty tracking
    scrub_impl(id, delta_px, fine != 0u32)
}`
  },
  {
    id: "overlay_studio",
    cmdId: 3,
    name: "Overlay Studio",
    primitive: "bm_overlay",
    wasmSize: "17.2 KB",
    wasmBytes: "17,648 B",
    gpuMs: "0.27 ms",
    wgslLines: "Menus + Popovers + Modals + Tooltips",
    href: "./web_overlay_studio/",
    tagline: "Cascading context menus, collision-aware popovers, focus-trapped modal dialogs & slide-over drawers, and hover-delay rich tooltips.",
    guarantees: "caps: [] · 0 WASM imports · Pure Blood WASM",
    code: `// bm_overlay — menus, collision-aware popovers & focus-trapped modals
@export("overlay_place_popover")
pub fn overlay_place_popover(ax: f32, ay: f32, vw: f32, vh: f32) -> u32 {
    // Flip/clamp placement inside viewport bounds + Escape stack unwind
    place_popover_impl(ax, ay, vw, vh)
}`
  },
  {
    id: "timeline_studio",
    cmdId: 4,
    name: "Timeline Studio",
    primitive: "bm_timeline",
    wasmSize: "20.9 KB",
    wasmBytes: "21,377 B",
    gpuMs: "0.33 ms",
    wgslLines: "Keyframes + Bezier Curves + Clips",
    href: "./web_timeline_studio/",
    tagline: "Multi-track keyframe sequencer, playhead scrubbing, cubic Bezier easing curve editor & clip timeline with live spring evaluation.",
    guarantees: "caps: [] · 0 WASM imports · Pure Blood WASM",
    code: `// bm_timeline — multi-track keyframe & cubic Bezier easing core (0 imports)
@export("timeline_eval")
pub fn timeline_eval(track_id: u32, t_s: f32) -> f32 {
    // Binary-search keyframe span + Newton-Raphson cubic Bezier easing
    eval_track_impl(track_id, t_s)
}`
  },
  {
    id: "vector_studio",
    cmdId: 5,
    name: "Vector Studio",
    primitive: "bm_vector",
    wasmSize: "12.2 KB",
    wasmBytes: "12,530 B",
    gpuMs: "0.24 ms",
    wgslLines: "Paths + MIT earcut + 33 Icons",
    href: "./web_vector_studio/",
    tagline: "Pure-Blood 2D vector paths, MIT bleeding-earcut polygon triangulation with holes, stroke joins/caps, linear/radial gradients & 33 UI icons.",
    guarantees: "caps: [] · 0 WASM imports · Pure Blood WASM",
    code: `// bm_vector — pure-Blood paths + MIT bleeding-earcut holes (caps: [])
pub fn triangulate_path(rings: [[Vec2]], opts: TriOptions) -> VecMesh {
    // Flatten cubic Beziers -> bleeding_earcut Delaunay-refined mesh
    triangulate_rings(rings, opts)
}`
  },
  {
    cmdId: 6,
    name: "DevTools Inspector",
    primitive: "bm_devtools",
    wasmSize: "13.5 KB",
    wasmBytes: "13,806 B",
    gpuMs: "1.76 ms",
    wgslLines: "Box Model + FocusTree + Audit",
    href: "./web_devtools_studio/",
    tagline: "In-app Cmd+Shift+I UI inspector with box-model overlay, FocusTree tab-order graph, modal focus trap, WCAG AA audit & 120-frame GPU budget waterfall.",
    guarantees: "caps: [] · 0 WASM imports · Pure Blood WASM",
    code: `// bm_devtools — pure-Blood inspector core (caps: [])
pub fn run_audit(tree: InspectTree, focus: FocusTree) -> AuditReport {
    // Overlap errors, clip overflow, WCAG AA contrast & unlabeled focus checks
    audit_layout_and_a11y(tree, focus)
}`
  },
  {
    cmdId: 7,
    name: "Aetheria Optics Compositor",
    primitive: "bm_optics + bm_nodegraph + bm_timeline",
    wasmSize: "11.2 KB",
    wasmBytes: "11,484 B",
    gpuMs: "3.89 ms",
    wgslLines: "Snell RGB + 6-Node DAG + 4-Track Sequencer",
    href: "./web_signature_showcase/",
    tagline: "Flagship multi-primitive compositor uniting liquid-glass Snell RGB optics, 6-node Bezier DAG, 4-track keyframe sequencer, 4 live plugins & 3 themes.",
    guarantees: "caps: [] · 0 WASM imports · WebGPU WGSL + Canvas2D",
    code: `// signature_showcase — Aetheria multi-primitive compositor
pub fn step_compositor(mut s: AetheriaState, dt: f32) {
    let vals = s.timeline.eval_all(s.playhead);
    s.optics.apply_dag(s.graph.solve(vals));
}`
  },
  {
    cmdId: 8,
    name: "Effects Studio",
    primitive: "bm_effects + bm_parallel + bm_verify",
    wasmSize: "8.9 KB",
    wasmBytes: "9,124 B",
    gpuMs: "3.22 ms",
    wgslLines: "Services + Linear Guards + SIMD + Verify",
    href: "./web_effects_studio/",
    tagline: "Interactive showcase of Blood 0.0.19 UI services/layers, linear guard lifecycles, @derive(std.SoA) SIMD f32x4 benchmarks & formal verify proofs.",
    guarantees: "caps: [] · 0 WASM imports · 19 exports",
    code: `// bm_effects — scoped UI services + linear guards
provide { ThemeService.Paper, ThemeService.WithReducedMotion(true) } {
    let g = FocusTrapGuard.enter_svc(901u32);
    FocusTrapGuard.release_svc(move g);
}`
  },
  {
    cmdId: 9,
    name: "Canvas Pro",
    primitive: "bm_canvas_pro",
    wasmSize: "19.1 KB",
    wasmBytes: "19,540 B",
    gpuMs: "0.006 ms",
    wgslLines: "Infinite LOD + SIMD Culling + Snap",
    href: "./web_canvas_pro/",
    tagline: "Infinite pan/zoom 2D canvas engine with exact zoom-to-cursor, @derive(std.SoA) SIMD f32x4 frustum culling (16K in 6.2 us), snap guides & 8-handle resize.",
    guarantees: "caps: [] · 0 WASM imports · 31 exports",
    code: `// bm_canvas_pro — exact zoom-to-cursor + SoA SIMD culling
cam.zoom_to_cursor(sx, sy, wheel_delta);
let vis = cull_visible_simd(arena, cam.world_viewport(), mut mask);`
  },
  {
    cmdId: 10,
    name: "Markdown Studio",
    primitive: "bm_markdown",
    wasmSize: "17.7 KB",
    wasmBytes: "18,150 B",
    gpuMs: "0.001 ms",
    wgslLines: "Streaming O(tail) + Virtual Viewport",
    href: "./web_markdown_studio/",
    tagline: "Incremental streaming CommonMark/GFM parser & virtualized rich-doc engine (854 ns/chunk, 32.5 ns viewport slice) verified against full parse.",
    guarantees: "caps: [] · 0 WASM imports · 24 exports",
    code: `// bm_markdown — O(tail) streaming append
doc.append_chunk(chunk);
let slice = doc.visible_block_range(scroll_y, view_h);`
  },
  {
    cmdId: 11,
    name: "Tree Explorer 100K",
    primitive: "bm_tree",
    wasmSize: "14.9 KB",
    wasmBytes: "15,242 B",
    gpuMs: "0.003 ms",
    wgslLines: "100K Outliner + Fuzzy Filter + Cycles",
    href: "./web_tree_studio/",
    tagline: "100,000-node virtualized outliner & file explorer with ancestor-preserving fuzzy filter, multi-select, drop reorder & model-checked cycle prevention.",
    guarantees: "caps: [] · 0 WASM imports · 2.71 ns slice",
    code: `// bm_tree — cycle-safe drag reorder & O(1) virtual slice
tree.move_node(src, dst, DropPos.Inside)?;
let rows = tree.visible_slice(scroll_y, view_h, 24.0);`
  },
  {
    cmdId: 12,
    name: "Toast & Sheet Studio",
    primitive: "bm_toast_sheet",
    wasmSize: "15.5 KB",
    wasmBytes: "15,848 B",
    gpuMs: "0.005 ms",
    wgslLines: "Spring Toasts + CancelToken + Sheets",
    href: "./web_toast_studio/",
    tagline: "Physics-stacked swipe-to-dismiss toasts, CancelToken task progress queues, 4-edge snap-detent drawers/sheets & linear dismissal guards.",
    guarantees: "0 WASM imports · 33 exports · 6.48 ns snap",
    code: `// bm_toast_sheet — linear ToastGuard + CancelToken queue
let g = stack.push_progress(job_id, token);
stack.dismiss(move g);`
  },
  {
    cmdId: 13,
    name: "Prism Canvas",
    primitive: "10-Library Spatial Workspace",
    wasmSize: "8.3 KB",
    wasmBytes: "8,499 B",
    gpuMs: "0.42 ms",
    wgslLines: "Canvas + MD + Tree + DAG + DevTools",
    href: "./web_prism_canvas/",
    tagline: "Flagship next-gen spatial workspace uniting 10 core BloodMagic libraries live (0.42 ms M2 Max GPU, 0 allocs, 4 themes, Cmd+Shift+I DevTools).",
    guarantees: "caps: [] · 0 WASM imports · 0.42 ms native GPU",
    code: `// prism_canvas — 10-library flagship spatial workspace
let sum = signals.flush(); // 5 + 7 = 12 (0 glitch)
let vis = tree.visible_slice(scroll_y, view_h, 24.0);`
  },
  {
    cmdId: 13,
    name: "Collab Studio",
    primitive: "bm_crdt_text + RGA/LWW CRDT",
    wasmSize: "23.4 KB",
    wasmBytes: "23,923 B",
    gpuMs: "0.01 ms",
    wgslLines: "2-Peer RGA + LWW + Chaos Net",
    href: "./web_collab_studio/",
    tagline: "Offline-first 2-peer RGA collaborative text & LWW sticky whiteboard with latency, out-of-order, duplicate & partition toggles (200-op chaos verified).",
    guarantees: "caps: [] · 0 WASM imports · 35 exports",
    code: `// web_collab_studio — zero-import 2-peer CRDT convergence
let delta = peer_a.export_delta_since(peer_b.clock);
peer_b.apply_delta(delta); // SEC-convergent`
  },
  {
    cmdId: 13,
    name: "Magic Page",
    primitive: "libs/magic/* (5 crates)",
    wasmSize: "26.0 KB",
    wasmBytes: "26,585 B",
    gpuMs: "1.53 ms",
    wgslLines: "ARM Wavefront + Island Map + Halftone",
    href: "./web_magic_page/",
    tagline: "Flagship 4-page kinetic console: plain-to-lit ARM wavefront, 2,000-dot Swarm, Iris, Meridian Island bathymetry/isolines/A*, 1+6 FeedWall & HALFTONE FanDial.",
    guarantees: "caps: [] · 0 WASM imports · 49 exports · 1.53 ms Metal",
    code: `// web_magic_page — zero-import Magic Page engine
magic_toggle_arm();         // circular plain <-> lit wavefront
magic_set_look(2);          // LIT | BONE | HALFTONE | CRT | ASCII`
  },
  {
    cmdId: 14,
    name: "Map Atlas Studio",
    primitive: "libs/maps/* (3 crates)",
    wasmSize: "31.0 KB",
    wasmBytes: "31,753 B",
    gpuMs: "1.87 ms",
    wgslLines: "Topo + Normal + Satellite + Globe + 100K Galaxy",
    href: "./web_map_studio/",
    tagline: "5-domain cartographic engine: Oklab Topo/Contours, Horn-Sobel Normal/Relief, Multispectral Satellite/NDVI/TIR/SAR, Orthographic 3D Globe + PMTiles Hilbert Quadtree & Spiral Galaxy A*.",
    guarantees: "caps: [] · 0 WASM imports · 59 exports · 1.87 ms Metal",
    code: `// web_map_studio — zero-import multi-domain atlas engine
set_mode(4);                // 0:TOPO 1:NORMAL 2:SAT 3:GLOBE 4:GALAXY
compute_hyperlane_route(2, 17);`
  },
  {
    cmdId: 15,
    name: "Cinema Studio",
    primitive: "libs/cinema/* + bm_pathtrace",
    wasmSize: "27.0 KB",
    wasmBytes: "27,667 B",
    gpuMs: "1.14 ms",
    wgslLines: "5-Shot PBR + BeatGrid + SRT + Cornell PT + OKLCH",
    href: "./web_cinema_studio/",
    tagline: "Programmatic 5-shot cinema engine with rational fps timecode, BeatGrid, 3D PBR/wireframe framing audit, SRT cues, progressive 64x64 Cornell Box path tracer & OKLCH WCAG audit.",
    guarantees: "caps: [] · 0 WASM imports · 36 exports · 1.14 ms Metal",
    code: `// web_cinema_studio — zero-import cinema + path-trace engine
set_bpm(120); set_pathtrace_enabled(1);
step_studio(dt_ms); run_oklch_audit();`
  },
  {
    cmdId: 16,
    name: "Fluid + SDF Studio",
    primitive: "bm_fluid_fx + bm_sdf3d + bm_layout_grid",
    wasmSize: "20.3 KB",
    wasmBytes: "20,813 B",
    gpuMs: "0.65 ms",
    wgslLines: "Navier-Stokes + CSG Gyroid + CSS Grid 2D",
    href: "./web_fluid_sdf/",
    tagline: "Interactive 2D Eulerian Stable Fluids (vorticity/curl/Jacobi), CSG 3D SDF sphere-trace raymarcher (gyroid/soft shadows/AO) & 2D CSS-Grid auto-fit/dense/RTL solver.",
    guarantees: "caps: [] · 0 WASM imports · 23 exports · 0.65 ms Metal",
    code: `// web_fluid_sdf — zero-import fluid + SDF + grid engine
set_mode(0); fluid_burst(0.5, 0.5);
step_studio(dt_ms);`
  },
  {
    cmdId: 17,
    name: "Materials & VFX Studio",
    primitive: "bm_materials + bm_particles_gpu + bm_gestures + bm_icon_pack",
    wasmSize: "24.0 KB",
    wasmBytes: "24,563 B",
    gpuMs: "0.73 ms",
    wgslLines: "PBR Forge + 16K Particles + Gestures + 48 SDF Icons",
    href: "./web_vfx_icons/",
    tagline: "Tileable procedural PBR materials, swirl/curl particle & ribbon VFX, iOS rubber-band momentum/spring physics & analytical SDF R8 icon rasterizer.",
    guarantees: "caps: [] · 0 WASM imports · 30 exports · 0.73 ms Metal",
    code: `// web_vfx_icons — zero-import VFX + PBR + icon engine
set_mode(0); vfx_burst(0.5, 0.5);
step_studio(dt_ms);`
  },
  {
    cmdId: 18,
    name: "Agent Driver Studio",
    primitive: "bm_ui_driver + Dark Aero",
    wasmSize: "15.6 KB",
    wasmBytes: "15,959 B",
    gpuMs: "1.12 ms",
    wgslLines: "@eN Tree + NDJSON Protocol + MCP Manifest",
    href: "./web_agent_driver/",
    tagline: "AI-native app control console in Dark Aero: semantic @eN snapshots, NDJSON click/type/navigate/assert_state, trace replay, MCP tool manifest & window.__bloodmagic API.",
    guarantees: "caps: [] · 0 WASM imports · 34 exports · MCP + trace",
    code: `// window.__bloodmagic — universal automation bridge
window.__bloodmagic.click("@e3");
window.__bloodmagic.assertState("#route", "2");`
  },
  {
    cmdId: 19,
    name: "Synth & Rig Studio",
    primitive: "bm_synth_dsp + bm_postfx + bm_rig_ik + bm_lsystem",
    wasmSize: "20.5 KB",
    wasmBytes: "20,981 B",
    gpuMs: "0.59 ms",
    wgslLines: "Dark Aero FABRIK IK + PolyBLEP/FFT + 3D L-System",
    href: "./web_synth_rig/",
    tagline: "Dark Aero FABRIK IK puppet w/ spring tail, PolyBLEP synth + 128-pt FFT spectrum (WebAudio on click), 3D L-System growth & window.__bloodmagic automation.",
    guarantees: "caps: [] · 0 WASM imports · 28 exports · 0.59 ms Metal",
    code: `// web_synth_rig — zero-import synth + IK + L-system
set_mode(0); ik_set_target(0.6, 0.7);
step_studio(dt_ms);`
  },
  {
    cmdId: 20,
    name: "Physics & Motion Studio",
    primitive: "bm_xpbd + bm_motion_machine + bm_spatial_audio + bm_reaction_fx",
    wasmSize: "20.2 KB",
    wasmBytes: "20,688 B",
    gpuMs: "0.63 ms",
    wgslLines: "XPBD Cloth + Motion FSM + Gray-Scott + Binaural 3D",
    href: "./web_xpbd_motion/",
    tagline: "Dark Aero XPBD cloth & sphere collider, Rive-style motion state machine, Gray-Scott reaction-diffusion brush & window.__bloodmagic automation (15/15).",
    guarantees: "caps: [] · 0 WASM imports · 28 exports · 0.63 ms Metal",
    code: `// web_xpbd_motion — zero-import physics + motion + RD
set_mode(2); gs_brush(0.5, 0.5, 1);
step_studio(dt_ms);`
  },
  {
    cmdId: 21,
    name: "Avatar & Voxel GI Studio",
    primitive: "bm_voxel_gi + bm_avatar_director + bm_shader_graph + bm_driver_suite",
    wasmSize: "21.9 KB",
    wasmBytes: "22,446 B",
    gpuMs: "0.67 ms",
    wgslLines: "Voxel DDA + 52-Ch Gaze/Visemes + Shader Graph",
    href: "./web_avatar_voxel/",
    tagline: "Dark Aero 3D DDA voxel room w/ AO & lanterns, spring-damped gaze/emotion/viseme avatar, procedural shader graph sphere + WGSL & window.__bloodmagic.",
    guarantees: "caps: [] · 0 WASM imports · 23 exports · 0.67 ms Metal",
    code: `// web_avatar_voxel — zero-import voxel + avatar + shader
set_mode(1); avatar_set_emotion(1);
step_studio(dt_ms);`
  },
  {
    cmdId: 22,
    name: "Ocean & Volumetric Studio",
    primitive: "bm_water_fft + bm_mesh_ops + bm_volumetrics + bm_mcp_server",
    wasmSize: "17.1 KB",
    wasmBytes: "17,499 B",
    gpuMs: "1.01 ms",
    wgslLines: "FFT Ocean + God-Rays + Loop/QEM Arch + MCP 2024-11-05",
    href: "./web_ocean_vol/",
    tagline: "Dark Aero abyssal FFT storm ocean & Jacobian foam, twilight volumetric god-rays, subdivided sculptural arch & live MCP JSON-RPC 2.0 console.",
    guarantees: "caps: [] · 0 WASM imports · 35 exports · 1.01 ms Metal",
    code: `// web_ocean_vol — zero-import ocean + volumetrics + MCP
set_wind(16.5); set_cloud_cov(0.56);
mcp_exec("tools/list");`
  },
  {
    cmdId: 23,
    name: "Terrain & Audio Studio",
    primitive: "bm_terrain_erosion + bm_bvh_accel + bm_audio_graph + bm_layout_flex",
    wasmSize: "23.7 KB",
    wasmBytes: "24,275 B",
    gpuMs: "0.81 ms",
    wgslLines: "Erosion + SAH BVH + Audio DAG + Flexbox Solver",
    href: "./web_terrain_audio/",
    tagline: "Dark Aero hydraulic/thermal eroded alpine terrain, 8-bucket SAH BVH raycast, modular DSP audio graph (WebAudio on click) & live CSS Flexbox solver.",
    guarantees: "caps: [] · 0 WASM imports · 38 exports · 0.81 ms Metal",
    code: `// web_terrain_audio — zero-import terrain + BVH + DSP + Flex
erode_step(); rebuild_bvh();
solve_flex();`
  },
  {
    cmdId: 24,
    name: "CSG & NavMesh Studio",
    primitive: "bm_csg_solid + bm_navmesh + bm_svg_dom + bm_color_lut",
    wasmSize: "27.1 KB",
    wasmBytes: "27,704 B",
    gpuMs: "0.80 ms",
    wgslLines: "CSG BSP + NavMesh A*/Funnel + SVG + 3D LUT",
    href: "./web_csg_nav/",
    tagline: "Dark Aero BSP CSG booleans, clickable NavMesh A* + Simple Stupid Funnel, SVG Bezier flattener & 3D LUT + ASC CDL color grading.",
    guarantees: "caps: [] · 0 WASM imports · 41 exports · 0.80 ms Metal",
    code: `// web_csg_nav — zero-import CSG + NavMesh + SVG + LUT
csg_set_op(1); nav_toggle_cell(4, 8);
lut_set_preset(1);`
  },
  {
    cmdId: 25,
    name: "Atmos & Cmd Studio",
    primitive: "bm_sky_atmos + bm_decals + bm_command_palette + bm_undo_tree",
    wasmSize: "26.8 KB",
    wasmBytes: "27,455 B",
    gpuMs: "0.63 ms",
    wgslLines: "Rayleigh/Mie Sky + OBB Decals + Fuzzy Cmd + Undo DAG",
    href: "./web_atmos_cmd/",
    tagline: "Dark Aero Rayleigh/Mie/Ozone atmospheric scattering, 3D OBB decal projector, live DP fuzzy command palette & branching undo/redo DAG tree.",
    guarantees: "caps: [] · 0 WASM imports · 49 exports · 0.63 ms Metal",
    code: `// web_atmos_cmd — zero-import sky + decals + cmd + undo
sky_set_preset(0); cmd_eval_query();
dag_fork();`
  },
  {
    cmdId: 26,
    name: "Cine & LOD Studio",
    primitive: "bm_camera_rig + bm_lod_mesh + bm_color_harmony + bm_task_graph",
    wasmSize: "24.0 KB",
    wasmBytes: "24,627 B",
    gpuMs: "1.15 ms",
    wgslLines: "Camera Rail + LOD Geomorph + OKLCH/CVD + DAG Gantt",
    href: "./web_cine_lod/",
    tagline: "Dark Aero Catmull-Rom camera rail & trauma shake, LOD hysteresis/geomorph ladder, OKLCH harmony + WCAG/CVD lab & DAG task critical-path Gantt.",
    guarantees: "caps: [] · 0 WASM imports · 31 exports · 1.15 ms Metal",
    code: `// web_cine_lod — zero-import camera + LOD + OKLCH + Gantt
cam_add_trauma(0.45); lod_set_dist(21.5);
color_set_scheme(1);`
  },
  {
    cmdId: 27,
    name: "Strand & HSM Studio",
    primitive: "bm_spline_mesh + bm_cloth_hair + bm_table_pivot + bm_state_machine",
    wasmSize: "25.6 KB",
    wasmBytes: "26,244 B",
    gpuMs: "0.73 ms",
    wgslLines: "Bishop Spline + XPBD Hair + CSV Pivot + HSM Statechart",
    href: "./web_strand_hsm/",
    tagline: "Dark Aero Bishop parallel-transport spline sweeper, XPBD hair strands w/ Kajiya-Kay shading, live CSV pivot aggregator & hierarchical statechart.",
    guarantees: "caps: [] · 0 WASM imports · 35 exports · 0.73 ms Metal",
    code: `// web_strand_hsm — zero-import spline + hair + pivot + HSM
spl_set_preset(1); hair_gust(1.2);
hsm_send("pause");`
  }
];

function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function highlightBlood(code) {
  return code.split("\n").map((line) => {
    const cmIdx = line.indexOf("//");
    const body = cmIdx >= 0 ? line.slice(0, cmIdx) : line;
    const cm = cmIdx >= 0 ? line.slice(cmIdx) : "";
    let out = escapeHtml(body)
      .replace(/\b(pub|fn|let|if|else|for|while|return|const|struct|namespace|needs|provide)\b/g, '<span class="tok-kw">$1</span>')
      .replace(/\b(u8|u16|u32|u64|i32|i64|f32|f64|str|Rect|PluginSlot|TextSpan|LightRig)\b/g, '<span class="tok-ty">$1</span>')
      .replace(/@export\(&quot;[^&]+&quot;\)/g, '<span class="tok-kw">$&</span>')
      .replace(/\b(\d+(?:\.\d+)?(?:u8|u16|u32|u64|i64)?)\b/g, '<span class="tok-num">$1</span>');
    if (cm) out += `<span class="tok-cm">${escapeHtml(cm)}</span>`;
    return out;
  }).join("\n");
}

function rgbToHex(r, g, b) {
  const toByte = (v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, "0");
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function hexAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function renderHighlightedTitle(title, mask) {
  let html = "";
  for (let i = 0; i < title.length; i++) {
    const ch = escapeHtml(title[i]);
    if (i < 32 && ((mask >>> i) & 1) === 1) {
      html += `<mark>${ch}</mark>`;
    } else {
      html += ch;
    }
  }
  return html;
}

const state = {
  wasm: null,
  mem: null,
  wasmBytes: 0,
  themeColors: {},
  themePreset: 0,
  signalMode: 0,
  inspectGlobal: false,
  mountedFrames: new Set(),
  paletteOpen: false,
  paletteIdx: 0,
  paletteResults: [],
  archFilter: "all",
  lastTs: 0,
  fpsFrames: 0,
  fpsAccum: 0,
  fpsVal: 60,
  animTime: 0
};

function setStatus(msg) {
  const el = document.getElementById("status-line");
  if (el) el.innerHTML = msg;
}

function runWasmFuzzy(query) {
  const ex = state.wasm;
  const qPtr = ex.pg_get_query_ptr();
  const resPtr = ex.pg_get_results_ptr();
  const enc = new TextEncoder().encode(query.slice(0, 96));
  const qBuf = new Uint8Array(state.mem.buffer, qPtr, 96);
  qBuf.set(enc);
  const count = ex.pg_fuzzy_search(enc.length);
  const view = new Uint32Array(state.mem.buffer, resPtr, count * 4);
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push({
      id: view[i * 4],
      score: view[i * 4 + 1],
      mask: view[i * 4 + 2],
      cat: view[i * 4 + 3]
    });
  }
  return out;
}

function executeCommand(cmdId) {
  const cmd = COMMANDS[cmdId];
  if (!cmd) return;
  closePalette();
  if (cmdId === 14) {
    const next = state.wasm.pg_cycle_theme();
    syncThemeButtons(next);
    setStatus(`THEME MORPHING &rarr; <strong>${THEME_NAMES[next].toUpperCase()}</strong>`);
    return;
  }
  if (cmdId === 15) {
    toggleGlobalInspect();
    return;
  }
  if (cmdId === 16) {
    state.wasm.pg_inject_spike(5.2);
    switchTab("workbench");
    setStatus(`INJECTED <strong>+5.2 SPIKE</strong> INTO BLOOD WASM RING BUFFER`);
    return;
  }
  if (cmdId === 17) {
    switchTab("architecture");
    setStatus(`OPENED <strong>PRIMITIVE ARCHITECTURE MAP</strong>`);
    return;
  }
  if (cmd.showcaseId) {
    switchTab("workbench");
    const card = document.querySelector(`.showcase-card[data-showcase="${cmd.showcaseId}"]`);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.classList.add("highlight");
      setTimeout(() => card.classList.remove("highlight"), 1500);
    }
    setStatus(`JUMPED TO <strong>${cmd.title}</strong> LIVE WEBGPU SHOWCASE`);
    return;
  }
  if (cmdId === 4) {
    switchTab("workbench");
    document.getElementById("panel-charts").scrollIntoView({ behavior: "smooth", block: "center" });
    document.getElementById("chart-code-drawer").classList.add("open");
    setStatus(`INSPECTING <strong>bm_charts</strong> STREAMING ENGINE`);
    return;
  }
  if (cmdId === 0) {
    switchTab("workbench");
    document.getElementById("panel-theme").scrollIntoView({ behavior: "smooth", block: "center" });
    document.getElementById("theme-code-drawer").classList.add("open");
    setStatus(`INSPECTING <strong>bm_theme</strong> WCAG SPRING ENGINE`);
    return;
  }
  openApiModal(cmd);
}

function openApiModal(cmd) {
  document.getElementById("api-modal-tag").textContent = cmd.title;
  document.getElementById("api-modal-title").textContent = `${cmd.layer || "Primitive"} // Blood 0.0.19 API`;
  document.getElementById("api-modal-desc").textContent = `${cmd.desc} (${cmd.memory || "caps: []"} · ${cmd.targets || "Native + WASM"})`;
  document.getElementById("api-modal-code").innerHTML = highlightBlood(cmd.code || `// ${cmd.title}`);
  document.getElementById("api-modal").classList.add("open");
}

function closeApiModal() {
  document.getElementById("api-modal").classList.remove("open");
}

function openPalette() {
  state.paletteOpen = true;
  state.paletteIdx = 0;
  const modal = document.getElementById("palette-modal");
  const input = document.getElementById("palette-input");
  modal.classList.add("open");
  input.value = "";
  renderPaletteResults("");
  input.focus();
}

function closePalette() {
  state.paletteOpen = false;
  document.getElementById("palette-modal").classList.remove("open");
}

function renderPaletteResults(query) {
  const results = runWasmFuzzy(query);
  state.paletteResults = results;
  if (state.paletteIdx >= results.length) state.paletteIdx = Math.max(0, results.length - 1);
  const list = document.getElementById("palette-list");
  document.getElementById("palette-count").textContent = `${results.length} / ${COMMANDS.length} matches (Blood WASM ranked)`;
  if (results.length === 0) {
    list.innerHTML = `<div class="fuzzy-row"><span>No matching primitive or command</span><span class="fuzzy-meta">0 hits</span></div>`;
    return;
  }
  list.innerHTML = results.map((r, idx) => {
    const cmd = COMMANDS[r.id];
    const sel = idx === state.paletteIdx ? " selected" : "";
    return `<div class="fuzzy-row${sel}" data-cmd="${r.id}" data-idx="${idx}">
      <div>
        <div>${renderHighlightedTitle(cmd.title, r.mask)}</div>
        <div class="fuzzy-meta">${escapeHtml(cmd.desc)}</div>
      </div>
      <div class="fuzzy-meta">
        <span>${CAT_NAMES[r.cat]}</span>
        <span class="fuzzy-score">S:${r.score}</span>
      </div>
    </div>`;
  }).join("");
}

function renderInlineFuzzy(query) {
  const results = runWasmFuzzy(query).slice(0, 5);
  const list = document.getElementById("inline-fuzzy-list");
  if (results.length === 0) {
    list.innerHTML = `<div class="fuzzy-row"><span>No matches in Blood WASM index</span></div>`;
    return;
  }
  list.innerHTML = results.map((r) => {
    const cmd = COMMANDS[r.id];
    return `<div class="fuzzy-row" data-cmd="${r.id}">
      <span>${renderHighlightedTitle(cmd.title, r.mask)}</span>
      <span class="fuzzy-meta"><span>${CAT_NAMES[r.cat]}</span><span class="fuzzy-score">${r.score}</span></span>
    </div>`;
  }).join("");
}

function syncThemeButtons(preset) {
  state.themePreset = preset;
  document.querySelectorAll(".seg-btn[data-theme]").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.theme) === preset);
  });
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `tab-${tabName}`);
  });
}

function toggleGlobalInspect() {
  const next = state.wasm.pg_toggle_inspect() === 1;
  state.inspectGlobal = next;
  document.getElementById("btn-inspect-global").classList.toggle("active", next);
  document.querySelectorAll(".showcase-card").forEach((card) => {
    card.classList.toggle("inspecting", next);
    const btn = card.querySelector(".btn-card-flip");
    if (btn) btn.textContent = next ? "Live View" : "Inspect Code";
  });
  setStatus(next ? `INSPECT MODE <strong>ON</strong> &middot; SHOWING BLOOD 0.0.19 APIs` : `LIVE SHOWCASE MODE <strong>ACTIVE</strong>`);
}

function buildSwatches() {
  const grid = document.getElementById("swatch-grid");
  grid.innerHTML = TOKEN_LABELS.map((name) => `
    <div class="swatch" data-tok="${name}">
      <div class="swatch-chip" id="chip-${name}"></div>
      <div class="swatch-name">--${name}</div>
      <div class="swatch-hex" id="hex-${name}">#000000</div>
    </div>
  `).join("");
}

function buildShowcaseCards() {
  const grid = document.getElementById("showcase-grid");
  grid.innerHTML = SHOWCASES.map((sc) => {
    const cmd = COMMANDS[sc.cmdId];
    return `
      <article class="showcase-card" data-showcase="${sc.id}">
        <div class="card-head">
          <div class="card-title-wrap">
            <div class="card-title">${sc.name}</div>
            <div class="card-spec"><strong>${sc.primitive}</strong> &middot; ${sc.wasmSize} WASM &middot; ${sc.gpuMs} GPU</div>
          </div>
          <button class="mini-btn btn-card-flip" data-showcase="${sc.id}">Inspect Code</button>
        </div>

        <div class="card-stage">
          <div class="stage-live" id="stage-live-${sc.id}">
            <canvas class="preview-canvas" id="preview-${sc.id}"></canvas>
            <div class="preview-overlay">
              <div class="overlay-top">
                <span>${sc.wgslLines}</span>
                <span>0 IMPORTS</span>
              </div>
              <div class="overlay-cta">
                <button class="cmd-btn btn-mount-frame" data-showcase="${sc.id}" data-href="${sc.href}">Mount Live WebGPU</button>
                <a class="cmd-btn" href="${sc.href}" target="_blank" rel="noopener">Launch &#8599;</a>
              </div>
            </div>
          </div>

          <div class="stage-inspect">
            <div class="inspect-metrics">
              <div class="inspect-cell"><div class="k">WASM Core</div><div class="v">${sc.wasmSize}</div></div>
              <div class="inspect-cell"><div class="k">GPU Pass</div><div class="v">${sc.gpuMs}</div></div>
              <div class="inspect-cell"><div class="k">Heap Allocs</div><div class="v">0 / frame</div></div>
            </div>
            <pre class="code-block">${highlightBlood(sc.code || cmd.code)}</pre>
          </div>
        </div>

        <div class="card-foot">
          <span>${sc.tagline}</span>
          <div class="card-foot-links">
            <a href="${sc.href}" target="_blank" rel="noopener">${sc.href} &#8599;</a>
          </div>
        </div>
      </article>
    `;
  }).join("");
}

function mountShowcaseFrame(scId) {
  const sc = SHOWCASES.find((s) => s.id === scId);
  if (!sc || state.mountedFrames.has(scId)) return;
  const host = document.getElementById(`stage-live-${scId}`);
  if (!host) return;
  state.mountedFrames.add(scId);
  host.innerHTML = `<iframe class="live-iframe" src="${sc.href}" title="${sc.name} Live Blood WASM + WebGPU"></iframe>`;
  setStatus(`MOUNTED LIVE WEBGPU DEMO: <strong>${sc.name}</strong> (${sc.wasmSize} WASM)`);
}

function unmountAllFrames() {
  state.mountedFrames.clear();
  for (const sc of SHOWCASES) {
    const host = document.getElementById(`stage-live-${sc.id}`);
    if (!host) continue;
    host.innerHTML = `
      <canvas class="preview-canvas" id="preview-${sc.id}"></canvas>
      <div class="preview-overlay">
        <div class="overlay-top">
          <span>${sc.wgslLines}</span>
          <span>0 IMPORTS</span>
        </div>
        <div class="overlay-cta">
          <button class="cmd-btn btn-mount-frame" data-showcase="${sc.id}" data-href="${sc.href}">Mount Live WebGPU</button>
          <a class="cmd-btn" href="${sc.href}" target="_blank" rel="noopener">Launch &#8599;</a>
        </div>
      </div>`;
  }
  setStatus(`UNLOADED EMBEDDED WEBGPU FRAMES &middot; ZERO IDLE GPU CONTEXTS`);
}

function renderArchitectureTable() {
  const tbody = document.getElementById("catalog-tbody");
  const primitives = COMMANDS.filter((c) => c.cat <= 2 && (state.archFilter === "all" || String(c.cat) === state.archFilter));
  tbody.innerHTML = primitives.map((p) => `
    <tr data-cmd="${p.id}">
      <td class="prim-name">${p.title}</td>
      <td><span class="cat-label">${p.layer}</span></td>
      <td>${escapeHtml(p.desc)}</td>
      <td>${escapeHtml(p.memory)}</td>
      <td>${escapeHtml(p.targets)}</td>
      <td><button class="mini-btn btn-inspect-prim" data-cmd="${p.id}">API</button></td>
    </tr>
  `).join("");
}

function applyThemeFromWasm() {
  const ptr = state.wasm.pg_get_theme_ptr();
  const t = new Float32Array(state.mem.buffer, ptr, 32);
  const root = document.documentElement.style;
  for (let i = 0; i < 8; i++) {
    const hex = rgbToHex(t[i * 3], t[i * 3 + 1], t[i * 3 + 2]);
    const name = TOKEN_LABELS[i];
    state.themeColors[name] = hex;
    root.setProperty(`--${name}`, hex);
    const chip = document.getElementById(`chip-${name}`);
    const hexEl = document.getElementById(`hex-${name}`);
    if (chip) chip.style.background = hex;
    if (hexEl) hexEl.textContent = hex;
  }
  const crTB = t[24];
  const crAB = t[25];
  const crMB = t[26];
  const crTS = t[27];
  const energy = t[30];
  const grade = (v) => (v >= 7.0 ? "AAA" : v >= 4.5 ? "AA" : "LOW");

  document.getElementById("hdr-contrast-label").textContent = `${crTB.toFixed(2)}:1 ${grade(crTB)}`;
  document.getElementById("wcag-tb").textContent = `${crTB.toFixed(2)} : 1`;
  document.getElementById("wcag-ab").textContent = `${crAB.toFixed(2)} : 1`;
  document.getElementById("wcag-mb").textContent = `${crMB.toFixed(2)} : 1`;
  document.getElementById("wcag-ts").textContent = `${crTS.toFixed(2)} : 1`;
  document.getElementById("wcag-grade").textContent = grade(crTB);
  document.getElementById("wcag-ab-grade").textContent = grade(crAB);
  document.getElementById("wcag-mb-grade").textContent = grade(crMB);
  document.getElementById("wcag-ts-grade").textContent = grade(crTS);

  const pct = Math.min(100, energy * 18);
  document.getElementById("spring-fill").style.width = `${pct.toFixed(1)}%`;
  document.getElementById("spring-val").textContent = energy.toFixed(2);
}

function drawTelemetryChart() {
  const canvas = document.getElementById("telemetry-canvas");
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w <= 0 || h <= 0) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.scale(dpr, dpr);

  const ex = state.wasm;
  const cap = ex.pg_get_chart_cap();
  const meta = new Float32Array(state.mem.buffer, ex.pg_get_chart_meta_ptr(), 32);
  const raw = new Float32Array(state.mem.buffer, ex.pg_get_chart_raw_ptr(), cap);
  const ema = new Float32Array(state.mem.buffer, ex.pg_get_chart_ema_ptr(), cap);
  const aux = new Float32Array(state.mem.buffer, ex.pg_get_chart_aux_ptr(), cap);

  const count = Math.floor(meta[0]);
  const yMin = meta[1];
  const yMax = meta[2];
  const yStep = meta[3];
  const tickCount = Math.floor(meta[4]);
  const unit = SIGNAL_UNITS[state.signalMode] || "ms";

  const cBg = state.themeColors.bg || "#0a0c10";
  const cBorder = state.themeColors.border || "#2c3548";
  const cMuted = state.themeColors.muted || "#94a3b8";
  const cText = state.themeColors.text || "#e8edf5";
  const cAcc = state.themeColors.accent || "#f59e0b";
  const cAcc2 = state.themeColors.accent2 || "#22d3ee";

  ctx.fillStyle = cBg;
  ctx.fillRect(0, 0, w, h);

  const padL = 46;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const pw = Math.max(10, w - padL - padR);
  const ph = Math.max(10, h - padT - padB);
  const span = Math.max(0.0001, yMax - yMin);
  const mapY = (v) => padT + ph - ((v - yMin) / span) * ph;

  ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i < tickCount; i++) {
    const tv = meta[20 + i];
    const y = mapY(tv);
    if (y < padT - 4 || y > padT + ph + 4) continue;
    ctx.strokeStyle = hexAlpha(cBorder, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, Math.round(y) + 0.5);
    ctx.lineTo(w - padR, Math.round(y) + 0.5);
    ctx.stroke();
    ctx.fillStyle = cMuted;
    const lbl = yStep < 1 ? tv.toFixed(1) : tv.toFixed(0);
    ctx.fillText(lbl, padL - 7, y);
  }

  if (count >= 2) {
    const mapX = (idx) => padL + (idx / (count - 1)) * pw;

    const grad = ctx.createLinearGradient(0, padT, 0, padT + ph);
    grad.addColorStop(0, hexAlpha(cAcc, 0.30));
    grad.addColorStop(1, hexAlpha(cAcc, 0.02));
    ctx.beginPath();
    ctx.moveTo(mapX(0), padT + ph);
    for (let i = 0; i < count; i++) ctx.lineTo(mapX(i), mapY(raw[i]));
    ctx.lineTo(mapX(count - 1), padT + ph);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x = mapX(i), y = mapY(aux[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = hexAlpha(cMuted, 0.65);
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x = mapX(i), y = mapY(raw[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = cAcc;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x = mapX(i), y = mapY(ema[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = cAcc2;
    ctx.lineWidth = 2.0;
    ctx.setLineDash([5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    const hIdx = Math.floor(meta[11]);
    const tt = document.getElementById("chart-tooltip");
    if (hIdx >= 0 && hIdx < count) {
      const hx = padL + meta[15] * pw;
      const hy = padT + (1 - meta[16]) * ph;
      ctx.strokeStyle = hexAlpha(cText, 0.55);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(hx) + 0.5, padT);
      ctx.lineTo(Math.round(hx) + 0.5, padT + ph);
      ctx.stroke();

      ctx.fillStyle = cBg;
      ctx.strokeStyle = cAcc;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      tt.classList.add("visible");
      document.getElementById("tt-idx").textContent = `#${hIdx} / ${count}`;
      document.getElementById("tt-raw").textContent = `${meta[12].toFixed(2)} ${unit}`;
      document.getElementById("tt-ema").textContent = `${meta[13].toFixed(2)} ${unit}`;
      document.getElementById("tt-aux").textContent = `${meta[14].toFixed(2)} ${unit}`;
    } else {
      tt.classList.remove("visible");
    }
  }

  ctx.fillStyle = cMuted;
  ctx.textAlign = "left";
  ctx.fillText(`RAW (${unit})`, padL, h - 8);
  ctx.fillStyle = cAcc2;
  ctx.fillText("EMA 0.16", padL + 84, h - 8);
  ctx.fillStyle = cMuted;
  ctx.textAlign = "right";
  ctx.fillText(`SEQ #${Math.floor(meta[19])}`, w - padR, h - 8);

  document.getElementById("stat-latest").textContent = `${meta[7].toFixed(2)} / ${meta[8].toFixed(2)} ${unit}`;
  document.getElementById("stat-axis").textContent = `[${yMin.toFixed(0)}, ${yMax.toFixed(0)}] Δ${yStep < 1 ? yStep.toFixed(1) : yStep.toFixed(0)}`;
  document.getElementById("stat-peak").textContent = `${meta[6].toFixed(2)} ${unit}`;
  document.getElementById("stat-ring").textContent = `${count} pts / 0 alloc`;

  ctx.restore();
}

function drawMiniPreviews(t) {
  const cBg = state.themeColors.bg || "#0a0c10";
  const cSurf = state.themeColors.surface || "#12161f";
  const cBorder = state.themeColors.border || "#2c3548";
  const cAcc = state.themeColors.accent || "#f59e0b";
  const cAcc2 = state.themeColors.accent2 || "#22d3ee";
  const cText = state.themeColors.text || "#e8edf5";

  for (const sc of SHOWCASES) {
    if (state.mountedFrames.has(sc.id)) continue;
    const canvas = document.getElementById(`preview-${sc.id}`);
    if (!canvas) continue;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w <= 0 || h <= 0) continue;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = cBg;
    ctx.fillRect(0, 0, w, h);

    if (sc.id === "kinetic_board") {
      const cols = 14, rows = 5;
      const gx = 16, gy = 38, gw = w - 32, gh = h - 102;
      const cw = gw / cols, ch = gh / rows;
      const glyphStr = "BLOODMAGIC*WASM*SOLARI*WEBGPU*0*IMPORTS*60FPS*";
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = gx + c * cw + 2;
          const y = gy + r * ch + 2;
          const phase = Math.sin(t * 2.2 + c * 0.4 + r * 0.7);
          const flip = phase > 0.88 ? 0.5 : 1.0;
          ctx.fillStyle = cSurf;
          ctx.fillRect(x, y, cw - 4, ch - 4);
          ctx.strokeStyle = phase > 0.88 ? cAcc : cBorder;
          ctx.strokeRect(x, y, cw - 4, ch - 4);
          ctx.fillStyle = cBg;
          ctx.fillRect(x, y + (ch - 4) * 0.5, cw - 4, 1);
          const idx = (r * cols + c + Math.floor(t * (phase > 0.85 ? 8 : 0.25))) % glyphStr.length;
          ctx.fillStyle = (r === 0 || phase > 0.88) ? cAcc : cText;
          ctx.save();
          ctx.translate(x + (cw - 4) * 0.5, y + (ch - 4) * 0.5);
          ctx.scale(1, flip);
          ctx.fillText(glyphStr[idx], 0, 0.5);
          ctx.restore();
        }
      }
    } else if (sc.id === "patch_bay") {
      const jacks = [];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 6; c++) {
          const x = 32 + (c / 5) * (w - 64);
          const y = 54 + r * 54;
          jacks.push([x, y]);
          ctx.fillStyle = cSurf;
          ctx.strokeStyle = cBorder;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x, y, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = cBg;
          ctx.beginPath();
          ctx.arc(x, y, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const cables = [
        [0, 10, cAcc, 26],
        [2, 16, cAcc2, 34],
        [4, 7, cAcc, 22],
        [6, 15, cAcc2, 28]
      ];
      for (let i = 0; i < cables.length; i++) {
        const [a, b, col, sag] = cables[i];
        const [x0, y0] = jacks[a];
        const [x1, y1] = jacks[b];
        const sway = Math.sin(t * 2.4 + i * 1.5) * 6;
        const mx = (x0 + x1) * 0.5 + sway;
        const my = Math.max(y0, y1) + sag;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(mx, my, x1, y1);
        ctx.stroke();
        const u = (t * 0.55 + i * 0.27) % 1;
        const px = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * mx + u * u * x1;
        const py = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * my + u * u * y1;
        ctx.fillStyle = cText;
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (sc.id === "chart_studio") {
      const mx = w * 0.5, my = 26 + (h - 54) * 0.5;
      const qx0 = 12, qy0 = 28, qw = mx - 18, qh = my - 32;
      const quads = [
        [qx0, qy0], [mx + 6, qy0], [qx0, my + 4], [mx + 6, my + 4]
      ];
      for (const [qx, qy] of quads) {
        ctx.fillStyle = cSurf;
        ctx.strokeStyle = cBorder;
        ctx.lineWidth = 1;
        ctx.fillRect(qx, qy, qw, qh);
        ctx.strokeRect(qx, qy, qw, qh);
      }
      // Q1: Streaming spline
      ctx.strokeStyle = cAcc;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const u = i / 24;
        const y = qy0 + qh * (0.52 - 0.30 * Math.sin(u * 5.2 + t * 1.8) - 0.12 * Math.cos(u * 11 - t * 2.4));
        if (i === 0) ctx.moveTo(qx0 + 4 + u * (qw - 8), y);
        else ctx.lineTo(qx0 + 4 + u * (qw - 8), y);
      }
      ctx.stroke();
      ctx.strokeStyle = cAcc2;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const u = i / 24;
        const y = qy0 + qh * (0.58 - 0.22 * Math.cos(u * 4.1 + t * 1.3));
        if (i === 0) ctx.moveTo(qx0 + 4 + u * (qw - 8), y);
        else ctx.lineTo(qx0 + 4 + u * (qw - 8), y);
      }
      ctx.stroke();
      // Q2: OHLC candles
      const ox = mx + 6;
      for (let i = 0; i < 10; i++) {
        const u = (i + 0.5) / 10;
        const v1 = 0.5 + 0.25 * Math.sin(i * 0.7 + t * 0.9);
        const v2 = v1 + 0.14 * Math.cos(i * 1.4 - t * 1.2);
        const bull = v2 >= v1;
        const cx = ox + 4 + u * (qw - 8);
        const y1 = qy0 + (1 - v1) * (qh - 8) + 4;
        const y2 = qy0 + (1 - v2) * (qh - 8) + 4;
        ctx.strokeStyle = bull ? "#22e695" : "#f43f5e";
        ctx.fillStyle = ctx.strokeStyle;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(cx, Math.min(y1, y2) - 4); ctx.lineTo(cx, Math.max(y1, y2) + 4); ctx.stroke();
        ctx.fillRect(cx - 2.2, Math.min(y1, y2), 4.4, Math.max(2.5, Math.abs(y2 - y1)));
      }
      // Q3: Latency bars
      const by = my + 4;
      const bcols = [cAcc, "#f5b938", "#f43f5e"];
      for (let g = 0; g < 4; g++) {
        for (let b = 0; b < 3; b++) {
          const frac = 0.24 + 0.22 * b + 0.16 * Math.sin(t * 1.5 + g * 1.1 + b);
          const bh = Math.max(4, frac * (qh - 8));
          const bx = qx0 + 6 + g * ((qw - 12) / 4) + b * 5.2;
          ctx.fillStyle = bcols[b];
          ctx.fillRect(bx, by + qh - 4 - bh, 4, bh);
        }
      }
      // Q4: Thermal heatmap blobs
      const hx = mx + 6, hy = my + 4;
      const blobs = [
        [0.32 + 0.14 * Math.cos(t * 0.8), 0.45 + 0.18 * Math.sin(t * 1.1), "#f59e0b"],
        [0.68 + 0.14 * Math.sin(t * 0.7), 0.55 + 0.16 * Math.cos(t * 0.9), "#ec4899"]
      ];
      for (const [bu, bv, bcol] of blobs) {
        const cx = hx + bu * qw, cy = hy + bv * qh;
        const rg = ctx.createRadialGradient(cx, cy, 1, cx, cy, Math.min(qw, qh) * 0.42);
        rg.addColorStop(0, bcol);
        rg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = rg;
        ctx.fillRect(hx + 1, hy + 1, qw - 2, qh - 2);
      }
    } else if (sc.id === "nodegraph_studio") {
      // Subtle dot grid
      ctx.fillStyle = hexAlpha(cBorder, 0.55);
      for (let gx = 16; gx < w - 12; gx += 18) {
        for (let gy = 30; gy < h - 38; gy += 18) {
          ctx.fillRect(gx, gy, 1.4, 1.4);
        }
      }
      const nds = [
        { x: w * 0.08, y: h * 0.24, bw: 62, bh: 30, col: "#22e695", lbl: "AUDIO" },
        { x: w * 0.37, y: h * 0.16, bw: 66, bh: 32, col: cAcc2,     lbl: "FFT" },
        { x: w * 0.37, y: h * 0.50, bw: 66, bh: 30, col: cAcc,      lbl: "CURL" },
        { x: w * 0.70, y: h * 0.32, bw: 68, bh: 34, col: "#a855f7", lbl: "BLOOM" }
      ];
      const links = [
        [0, 1, "#22e695"],
        [0, 2, cAcc],
        [1, 3, cAcc2],
        [2, 3, "#a855f7"]
      ];
      for (let i = 0; i < links.length; i++) {
        const [a, b, col] = links[i];
        const x0 = nds[a].x + nds[a].bw, y0 = nds[a].y + nds[a].bh * 0.56;
        const x1 = nds[b].x, y1 = nds[b].y + nds[b].bh * 0.56;
        const dx = Math.max(24, (x1 - x0) * 0.5);
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.bezierCurveTo(x0 + dx, y0, x1 - dx, y1, x1, y1);
        ctx.stroke();
        const u = (t * 0.48 + i * 0.23) % 1, iv = 1 - u;
        const px = iv*iv*iv*x0 + 3*iv*iv*u*(x0+dx) + 3*iv*u*u*(x1-dx) + u*u*u*x1;
        const py = iv*iv*iv*y0 + 3*iv*iv*u*y0 + 3*iv*u*u*y1 + u*u*u*y1;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(px, py, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.font = "bold 8.5px monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      for (const n of nds) {
        ctx.fillStyle = cSurf;
        ctx.strokeStyle = cBorder;
        ctx.lineWidth = 1.2;
        ctx.fillRect(n.x, n.y, n.bw, n.bh);
        ctx.strokeRect(n.x, n.y, n.bw, n.bh);
        ctx.fillStyle = n.col;
        ctx.fillRect(n.x, n.y, n.bw, 3);
        ctx.fillStyle = cText;
        ctx.fillText(n.lbl, n.x + 6, n.y + 13);
        ctx.fillStyle = n.col;
        ctx.beginPath(); ctx.arc(n.x + n.bw, n.y + n.bh * 0.56, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(n.x, n.y + n.bh * 0.56, 3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (sc.id === "optics_glass") {
      for (let i = 0; i < 9; i++) {
        const y = 32 + i * ((h - 68) / 9);
        ctx.fillStyle = i % 2 === 0 ? hexAlpha(cSurf, 0.9) : hexAlpha(cBorder, 0.35);
        ctx.fillRect(18, y, w - 36, 7);
      }
      const lx = w * 0.5 + Math.cos(t * 0.9) * (w * 0.16);
      const ly = h * 0.48 + Math.sin(t * 1.15) * (h * 0.12);
      const lr = Math.min(w, h) * 0.24;
      const disp = [[-3.5, "#f43f5e"], [0, "#22e695"], [3.5, "#38bdf8"]];
      for (const [dx, col] of disp) {
        ctx.strokeStyle = hexAlpha(col, 0.65);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(lx + dx, ly, lr, 0, Math.PI * 2);
        ctx.stroke();
      }
      const lg = ctx.createRadialGradient(lx - lr * 0.3, ly - lr * 0.3, 2, lx, ly, lr);
      lg.addColorStop(0, "rgba(255,255,255,0.42)");
      lg.addColorStop(0.55, hexAlpha(cAcc2, 0.18));
      lg.addColorStop(1, hexAlpha(cAcc, 0.08));
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (sc.id === "code_canvas") {
      const gx = 16, gy = 30, gw = 34, mmW = 30;
      const eh = h - 66;
      ctx.fillStyle = cSurf;
      ctx.fillRect(gx, gy, gw, eh);
      ctx.fillRect(w - gx - mmW, gy, mmW, eh);
      ctx.strokeStyle = cBorder;
      ctx.lineWidth = 1;
      ctx.strokeRect(gx, gy, w - gx * 2, eh);
      const rows = 9;
      const rh = eh / rows;
      const activeR = Math.floor((t * 1.4) % rows);
      const pal = [cAcc, "#c084fc", "#4ade80", "#fbbf24", "#f43f5e", cAcc2];
      for (let r = 0; r < rows; r++) {
        const y = gy + r * rh;
        if (r === activeR) {
          ctx.fillStyle = hexAlpha(cAcc, 0.16);
          ctx.fillRect(gx + gw, y, w - gx * 2 - gw - mmW, rh);
        }
        ctx.fillStyle = r === activeR ? cAcc : hexAlpha(cText, 0.45);
        ctx.fillRect(gx + 8, y + rh * 0.42, 18, 2.5);
        let x = gx + gw + 8 + ((r % 3) * 10);
        for (let sIdx = 0; sIdx < 4; sIdx++) {
          const sw = 18 + ((r * 13 + sIdx * 19) % 34);
          if (x + sw > w - gx - mmW - 8) break;
          ctx.fillStyle = pal[(r + sIdx) % pal.length];
          ctx.fillRect(x, y + rh * 0.38, sw, 3.2);
          x += sw + 6;
        }
      }
      const cy = gy + activeR * rh + 2;
      ctx.fillStyle = "#22e695";
      ctx.fillRect(gx + gw + 46 + Math.sin(t * 3.1) * 18, cy, 2, rh - 4);
      for (let b = 0; b < 24; b++) {
        const by = gy + 3 + (b / 24) * (eh - 6);
        ctx.fillStyle = hexAlpha(cBorder, 0.85);
        ctx.fillRect(w - gx - mmW + 3, by, 10 + ((b * 7) % 10), 2);
        if (b % 7 === 0) {
          ctx.fillStyle = "#f43f5e";
          ctx.fillRect(w - gx - 9, by, 5, 2.2);
        } else if (b % 5 === 0) {
          ctx.fillStyle = "#22e695";
          ctx.fillRect(w - gx - 5, by, 4, 2.2);
        }
      }
    } else if (sc.id === "datagrid_studio") {
      const gx = 14, gy = 28, gw = w - 28, gh = h - 62;
      const hdrH = 14;
      const pinW = Math.max(54, gw * 0.27);
      ctx.fillStyle = cSurf;
      ctx.fillRect(gx, gy, gw, hdrH);
      ctx.fillStyle = hexAlpha(cAcc, 0.14);
      ctx.fillRect(gx + pinW, gy, gw * 0.18, hdrH);
      ctx.strokeStyle = cBorder;
      ctx.lineWidth = 1;
      ctx.strokeRect(gx, gy, gw, gh);
      const rows = 7;
      const rh = (gh - hdrH) / rows;
      const activeR = Math.floor((t * 1.1) % rows);
      const sevCols = ["#22e695", "#f59e0b", "#f43f5e", "#94a3b8"];
      for (let r = 0; r < rows; r++) {
        const ry = gy + hdrH + r * rh;
        if (r === activeR) {
          ctx.fillStyle = hexAlpha(cAcc, 0.18);
          ctx.fillRect(gx + 1, ry, gw - 2, rh);
          ctx.fillStyle = cAcc;
          ctx.fillRect(gx + 1, ry, 2.5, rh);
        }
        ctx.strokeStyle = hexAlpha(cBorder, 0.45);
        ctx.beginPath();
        ctx.moveTo(gx, ry);
        ctx.lineTo(gx + gw, ry);
        ctx.stroke();
        // Pinned NODE ID bar
        ctx.fillStyle = r === activeR ? cAcc : hexAlpha(cText, 0.65);
        ctx.fillRect(gx + 8, ry + rh * 0.42, pinW - 18, 2.6);
        // Semantic status badge
        const scIdx = (r * 3 + 1) % 4;
        ctx.fillStyle = sevCols[scIdx];
        ctx.fillRect(gx + pinW + 8, ry + rh * 0.34, 18, 4.5);
        // Inline CPU progress bar
        const bx = gx + pinW + 36;
        const bw = Math.max(24, gw * 0.18);
        const pct = 0.25 + 0.65 * Math.abs(Math.sin(r * 1.3 + t * 0.6));
        ctx.fillStyle = hexAlpha(cBorder, 0.7);
        ctx.fillRect(bx, ry + rh * 0.40, bw, 3.5);
        ctx.fillStyle = pct > 0.75 ? "#f43f5e" : pct > 0.55 ? "#f59e0b" : "#22e695";
        ctx.fillRect(bx, ry + rh * 0.40, bw * pct, 3.5);
        // Inline sparkline
        const sx = bx + bw + 12;
        const sw = Math.max(24, gx + gw - sx - 10);
        ctx.strokeStyle = sevCols[scIdx];
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const px = sx + (k / 9) * sw;
          const py = ry + rh * (0.76 - 0.52 * (0.5 + 0.42 * Math.sin(t * 2.2 + r * 1.1 + k * 0.85)));
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = hexAlpha(cAcc, 0.55);
      ctx.beginPath();
      ctx.moveTo(gx + pinW, gy);
      ctx.lineTo(gx + pinW, gy + gh);
      ctx.stroke();
    } else if (sc.id === "dock_studio") {
      const gx = 14, gy = 26, gw = w - 28, gh = h - 58;
      const split = gw * (0.26 + 0.04 * Math.sin(t * 0.7));
      const hSplit = gh * 0.62;
      const panes = [
        [gx, gy, split - 2, gh],
        [gx + split + 2, gy, gw - split - 2, hSplit - 2],
        [gx + split + 2, gy + hSplit + 2, gw - split - 2, gh - hSplit - 2]
      ];
      panes.forEach(([px, py, pw, ph], idx) => {
        ctx.fillStyle = cSurf;
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = idx === 1 ? cAcc : cBorder;
        ctx.lineWidth = idx === 1 ? 1.4 : 1;
        ctx.strokeRect(px, py, pw, ph);
        ctx.fillStyle = hexAlpha(cAcc, idx === 1 ? 0.25 : 0.08);
        ctx.fillRect(px + 1, py + 1, pw - 2, 11);
        ctx.fillStyle = idx === 1 ? cAcc : hexAlpha(cText, 0.45);
        ctx.fillRect(px + 5, py + 5, Math.min(34, pw * 0.32), 2.5);
      });
    } else if (sc.id === "form_studio") {
      const gx = 16, gy = 30, gw = w - 32, gh = h - 64;
      const sw = gw * 0.42;
      const grad = ctx.createLinearGradient(gx, gy, gx + sw, gy + gh);
      grad.addColorStop(0, `hsl(${(t * 28) % 360}, 85%, 62%)`);
      grad.addColorStop(1, "#0f172a");
      ctx.fillStyle = grad;
      ctx.fillRect(gx, gy, sw, gh);
      ctx.strokeStyle = cBorder;
      ctx.strokeRect(gx, gy, sw, gh);
      const rx = gx + sw + 12, rw = gw - sw - 12;
      for (let i = 0; i < 4; i++) {
        const ry = gy + i * (gh * 0.25);
        const pct = 0.25 + 0.65 * Math.abs(Math.sin(t * 0.9 + i * 1.1));
        ctx.fillStyle = cSurf;
        ctx.fillRect(rx, ry, rw, 12);
        ctx.fillStyle = i === 0 ? cAcc : "#22e695";
        ctx.fillRect(rx, ry, rw * pct, 12);
        ctx.strokeStyle = cBorder;
        ctx.strokeRect(rx, ry, rw, 12);
      }
    } else if (sc.id === "overlay_studio") {
      const gx = 16, gy = 26, gw = w - 32, gh = h - 58;
      ctx.fillStyle = hexAlpha(cSurf, 0.6);
      ctx.fillRect(gx, gy, gw, gh);
      const mx = gx + 14, my = gy + 10, mw = gw * 0.44, mh = gh - 20;
      ctx.fillStyle = cSurf;
      ctx.fillRect(mx, my, mw, mh);
      ctx.strokeStyle = cBorder;
      ctx.strokeRect(mx, my, mw, mh);
      const hi = Math.floor((t * 1.4) % 4);
      for (let i = 0; i < 4; i++) {
        const ry = my + 8 + i * ((mh - 16) / 4);
        if (i === hi) {
          ctx.fillStyle = hexAlpha(cAcc, 0.22);
          ctx.fillRect(mx + 4, ry, mw - 8, 12);
        }
        ctx.fillStyle = i === hi ? cAcc : hexAlpha(cText, 0.5);
        ctx.fillRect(mx + 10, ry + 5, mw * 0.55, 2.5);
      }
      const px = mx + mw - 6, py = my + 18 + hi * 6;
      ctx.fillStyle = cBg;
      ctx.fillRect(px, py, gw * 0.44, gh * 0.56);
      ctx.strokeStyle = cAcc;
      ctx.strokeRect(px, py, gw * 0.44, gh * 0.56);
    } else if (sc.id === "timeline_studio") {
      const gx = 14, gy = 28, gw = w - 28, gh = h - 62;
      ctx.fillStyle = cSurf;
      ctx.fillRect(gx, gy, gw, gh);
      ctx.strokeStyle = cBorder;
      ctx.strokeRect(gx, gy, gw, gh);
      const cols = ["#38bdf8", "#f59e0b", "#22e695", "#f43f5e"];
      for (let r = 0; r < 4; r++) {
        const ry = gy + 12 + r * ((gh - 18) / 4);
        const bx = gx + 10 + ((r * 27) % 40);
        const bw = gw * (0.34 + 0.12 * (r % 2));
        ctx.fillStyle = hexAlpha(cols[r], 0.25);
        ctx.fillRect(bx, ry, bw, 10);
        ctx.strokeStyle = cols[r];
        ctx.strokeRect(bx, ry, bw, 10);
        [bx, bx + bw * 0.5, bx + bw].forEach((kx) => {
          ctx.fillStyle = cols[r];
          ctx.beginPath();
          ctx.moveTo(kx, ry + 1);
          ctx.lineTo(kx + 4, ry + 5);
          ctx.lineTo(kx, ry + 9);
          ctx.lineTo(kx - 4, ry + 5);
          ctx.closePath();
          ctx.fill();
        });
      }
      const head = gx + ((t * 48) % gw);
      ctx.strokeStyle = cAcc;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(head, gy);
      ctx.lineTo(head, gy + gh);
      ctx.stroke();
    } else if (sc.id === "vector_studio") {
      const cx = w * 0.5, cy = h * 0.45, rad = Math.min(w, h) * 0.28;
      ctx.strokeStyle = hexAlpha(cAcc, 0.35);
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        const a0 = t * 0.5 + (i * Math.PI) / 3;
        const a1 = a0 + Math.PI / 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a0) * rad, cy + Math.sin(a0) * rad);
        ctx.lineTo(cx + Math.cos(a1) * rad, cy + Math.sin(a1) * rad);
        ctx.closePath();
        ctx.fillStyle = hexAlpha(i % 2 === 0 ? cAcc : "#22e695", 0.20);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, rad * 0.38, 0, Math.PI * 2);
      ctx.fillStyle = cBg;
      ctx.fill();
      ctx.strokeStyle = cAcc;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      const cx = w * 0.5;
      const cy = h * 0.45;
      const rad = Math.min(w, h) * 0.34;
      ctx.strokeStyle = hexAlpha(cBorder, 0.7);
      ctx.lineWidth = 1;
      for (let k = 1; k <= 3; k++) {
        ctx.beginPath();
        ctx.arc(cx, cy, (rad * k) / 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      const sweep = (t * 1.4) % (Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, rad, sweep - 0.55, sweep);
      ctx.closePath();
      ctx.fillStyle = hexAlpha(cAcc2, 0.16);
      ctx.fill();
      ctx.strokeStyle = cAcc2;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(sweep) * rad, cy + Math.sin(sweep) * rad);
      ctx.stroke();
      for (let i = 0; i < 42; i++) {
        const ang = (i * 2.39996) % (Math.PI * 2);
        const rr = rad * (0.28 + 0.65 * Math.abs(Math.sin(i * 1.7 + 0.5)));
        let diff = sweep - ang;
        while (diff < 0) diff += Math.PI * 2;
        const decay = Math.max(0.12, 1.0 - diff / 4.2);
        ctx.fillStyle = i % 5 === 0 ? hexAlpha(cAcc, decay) : hexAlpha(cAcc2, decay);
        ctx.fillRect(cx + Math.cos(ang) * rr - 1.5, cy + Math.sin(ang) * rr - 1.5, 3, 3);
      }
    }
    ctx.restore();
  }
}

function tick(ts) {
  if (!state.lastTs) state.lastTs = ts;
  const dt = Math.min(0.05, Math.max(0.001, (ts - state.lastTs) / 1000));
  state.lastTs = ts;
  state.animTime += dt;

  state.fpsFrames++;
  state.fpsAccum += dt;
  if (state.fpsAccum >= 0.5) {
    state.fpsVal = Math.round(state.fpsFrames / state.fpsAccum);
    document.getElementById("fps-label").textContent = String(state.fpsVal);
    state.fpsFrames = 0;
    state.fpsAccum = 0;
  }

  state.wasm.pg_step(dt);
  applyThemeFromWasm();
  drawTelemetryChart();
  drawMiniPreviews(state.animTime);

  requestAnimationFrame(tick);
}

function bindEvents() {
  document.querySelectorAll(".seg-btn[data-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.theme);
      state.wasm.pg_set_theme(id);
      syncThemeButtons(id);
      setStatus(`THEME MORPHING &rarr; <strong>${THEME_NAMES[id].toUpperCase()}</strong>`);
    });
  });

  document.getElementById("btn-cycle-theme").addEventListener("click", () => {
    const next = state.wasm.pg_cycle_theme();
    syncThemeButtons(next);
    setStatus(`THEME MORPHING &rarr; <strong>${THEME_NAMES[next].toUpperCase()}</strong>`);
  });

  document.getElementById("btn-inspect-global").addEventListener("click", toggleGlobalInspect);

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  document.querySelectorAll(".mini-btn[data-sig]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = Number(btn.dataset.sig);
      state.signalMode = m;
      state.wasm.pg_set_signal_mode(m);
      document.querySelectorAll(".mini-btn[data-sig]").forEach((b) => {
        b.classList.toggle("active", Number(b.dataset.sig) === m);
      });
    });
  });

  document.getElementById("btn-spike").addEventListener("click", () => {
    state.wasm.pg_inject_spike(5.0);
    setStatus(`INJECTED <strong>+5.0 SPIKE</strong> &middot; 1-2-5 TICKS AUTO-RESCALED`);
  });

  document.getElementById("btn-chart-code").addEventListener("click", () => {
    document.getElementById("chart-code-drawer").classList.toggle("open");
  });

  document.getElementById("btn-theme-code").addEventListener("click", () => {
    document.getElementById("theme-code-drawer").classList.toggle("open");
  });

  const chartCanvas = document.getElementById("telemetry-canvas");
  chartCanvas.addEventListener("mousemove", (e) => {
    const rect = chartCanvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left - 46) / Math.max(1, rect.width - 60);
    state.wasm.pg_set_hover(nx, 1);
  });
  chartCanvas.addEventListener("mouseleave", () => {
    state.wasm.pg_set_hover(0, 0);
  });

  const inlineInput = document.getElementById("inline-fuzzy-input");
  inlineInput.addEventListener("input", () => renderInlineFuzzy(inlineInput.value));
  document.getElementById("inline-fuzzy-list").addEventListener("click", (e) => {
    const row = e.target.closest(".fuzzy-row[data-cmd]");
    if (row) executeCommand(Number(row.dataset.cmd));
  });

  document.getElementById("showcase-grid").addEventListener("click", (e) => {
    const flip = e.target.closest(".btn-card-flip");
    if (flip) {
      const card = flip.closest(".showcase-card");
      const nowInspect = card.classList.toggle("inspecting");
      flip.textContent = nowInspect ? "Live View" : "Inspect Code";
      return;
    }
    const mount = e.target.closest(".btn-mount-frame");
    if (mount) {
      mountShowcaseFrame(mount.dataset.showcase);
    }
  });

  document.getElementById("btn-mount-all").addEventListener("click", () => {
    for (const sc of SHOWCASES) mountShowcaseFrame(sc.id);
  });
  document.getElementById("btn-unmount-all").addEventListener("click", unmountAllFrames);

  document.getElementById("arch-filter-group").addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn[data-cat]");
    if (!btn) return;
    state.archFilter = btn.dataset.cat;
    document.querySelectorAll("#arch-filter-group .seg-btn").forEach((b) => {
      b.classList.toggle("active", b === btn);
    });
    renderArchitectureTable();
  });

  document.getElementById("catalog-tbody").addEventListener("click", (e) => {
    const btn = e.target.closest(".btn-inspect-prim");
    const row = e.target.closest("tr[data-cmd]");
    const id = btn ? Number(btn.dataset.cmd) : row ? Number(row.dataset.cmd) : -1;
    if (id >= 0 && COMMANDS[id]) openApiModal(COMMANDS[id]);
  });

  document.getElementById("btn-open-palette").addEventListener("click", openPalette);
  document.getElementById("btn-close-palette").addEventListener("click", closePalette);
  document.getElementById("palette-modal").addEventListener("click", (e) => {
    if (e.target.id === "palette-modal") closePalette();
  });

  const palInput = document.getElementById("palette-input");
  palInput.addEventListener("input", () => {
    state.paletteIdx = 0;
    renderPaletteResults(palInput.value);
  });
  palInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      state.paletteIdx = Math.min(Math.max(0, state.paletteResults.length - 1), state.paletteIdx + 1);
      renderPaletteResults(palInput.value);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.paletteIdx = Math.max(0, state.paletteIdx - 1);
      renderPaletteResults(palInput.value);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const hit = state.paletteResults[state.paletteIdx];
      if (hit) executeCommand(hit.id);
    }
  });
  document.getElementById("palette-list").addEventListener("click", (e) => {
    const row = e.target.closest(".fuzzy-row[data-cmd]");
    if (row) executeCommand(Number(row.dataset.cmd));
  });

  document.getElementById("btn-close-api").addEventListener("click", closeApiModal);
  document.getElementById("api-modal").addEventListener("click", (e) => {
    if (e.target.id === "api-modal") closeApiModal();
  });

  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (state.paletteOpen) closePalette(); else openPalette();
      return;
    }
    if (e.key === "Escape") {
      closePalette();
      closeApiModal();
      return;
    }
    const tag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea") return;

    const k = e.key.toLowerCase();
    if (k === "t") {
      const next = state.wasm.pg_cycle_theme();
      syncThemeButtons(next);
      setStatus(`THEME MORPHING &rarr; <strong>${THEME_NAMES[next].toUpperCase()}</strong>`);
    } else if (k === "i") {
      toggleGlobalInspect();
    } else if (k === "1") {
      switchTab("workbench");
    } else if (k === "2") {
      switchTab("architecture");
    } else if (k === "/") {
      e.preventDefault();
      openPalette();
    }
  });
}

async function boot() {
  buildSwatches();
  buildShowcaseCards();
  renderArchitectureTable();
  document.getElementById("chart-code-pre").innerHTML = highlightBlood(COMMANDS[4].code);
  document.getElementById("theme-code-pre").innerHTML = highlightBlood(COMMANDS[0].code);

  const resp = await fetch("./playground_core.wasm");
  if (!resp.ok) throw new Error(`HTTP ${resp.status} loading playground_core.wasm`);
  const bytes = await resp.arrayBuffer();
  state.wasmBytes = bytes.byteLength;

  const mod = await WebAssembly.compile(bytes);
  const imports = WebAssembly.Module.imports(mod);
  if (imports.length !== 0) {
    throw new Error(`Expected 0 WASM imports, got ${imports.length}`);
  }
  const inst = await WebAssembly.instantiate(mod, {});
  state.wasm = inst.exports;
  state.mem = inst.exports.memory;

  state.wasm.pg_init(0xB100D019);

  document.getElementById("wasm-size-label").textContent = `${(state.wasmBytes / 1024).toFixed(1)} KB`;
  document.getElementById("wasm-imports-label").textContent = "ZERO IMPORTS";

  bindEvents();
  applyThemeFromWasm();
  renderInlineFuzzy("");
  requestAnimationFrame(tick);
}

boot().catch((err) => {
  console.error(err);
  setStatus(`BOOT ERROR: <strong>${escapeHtml(String(err.message || err))}</strong>`);
});
