const THEME_NAMES = ["Obsidian Dark", "Paper Light", "Swiss Minimal", "High Contrast", "Industrial", "Dark Aero"];
const PRESETS = ["Obsidian", "Paper", "Swiss", "HighContrast", "PostIndustrial", "DarkAero"];
const TOKEN_LABELS = ["bg", "surface", "surface-hi", "border", "text", "muted", "accent", "accent2"];
const CAT_NAMES = ["Core UI", "Viz & Showcase", "GPU & Type", "Action", "Studio"];
const SIGNAL_UNITS = ["ms", "kops/s", "ms"];

const COMMANDS = [
  {
    id: 0, title: "bm_theme", cat: 0, layer: "Core UI",
    desc: "WCAG 2.1 contrast-checked token presets with damped spring color morphing.",
    memory: "16 KB BSS slab / caps: []", targets: "Metal, Vulkan, DX12, WASM",
    code: `// bm_theme
let tok = bm_theme.theme_post_industrial().with_edges(.Square)
let ratio = bm_theme.contrast_ratio(tok.text_primary, tok.bg_canvas)`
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
    desc: "144-drum gravity-hinged split-flap board, 14-seg VFD & 6-tube Nixie array.",
    memory: "16 KB BSS / 19.1 KB WASM", targets: "Metal + WebGPU WGSL",
    showcaseId: "kinetic_board",
    code: `// bm_splitflap — 6x24 split-flap physics + 14-seg VFD encoder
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
    id: 9, title: "bm_site_scan", cat: 1, layer: "Viz & Showcase",
    desc: "A panoramic laser scanner with beam spread, range noise and lost returns, and a comparison that finds what moved between two sweeps.",
    memory: "10.9 MB a sweep", targets: "WebGPU WGSL + processor",
    showcaseId: "lidar_scan",
    code: `// bm_site_scan: sweep a place twice and mark what disagrees
let raster = bm_site_scan.sixteenth()
let first = bm_site_scan.Sweep.new(raster, station, 0.0, 1u32)
let later = bm_site_scan.Sweep.new(raster, station, 0.0, 2u32)
while first.advance(before) is .Some(_) {}
while later.advance(after) is .Some(_) {}
for col in 0u32..raster.cols { let _ = later.compare(first, col, false, mut space) }`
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
  { id: 14, title: "Toggle Theme", cat: 3, desc: "Cycle Industrial, Dark Aero, Obsidian, Paper, Swiss and High Contrast [T]" },
  { id: 15, title: "Switch Inspect Mode", cat: 3, desc: "Switch all studio cards between diagrams and code [I]" },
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
    tagline: "144-drum gravity-hinged split-flap board + 14-seg VFD + 6-tube Nixie depth array.",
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
    wgslLines: "patchbay.wgsl (43 KB)",
    href: "./web_patch_bay/",
    tagline: "Interactive modular synth jack matrix with Verlet catenary cable physics and live Web Audio synth.",
    guarantees: "caps: [] · 0 WASM imports · 16 KB BSS slab"
  },
  {
    id: "lidar_scan",
    cmdId: 9,
    name: "LiDAR Scan",
    primitive: "bm_site_scan",
    wasmSize: "1.22 MiB",
    wasmBytes: "1,283,856 B",
    wgslLines: "Two sweeps of a dark hall",
    summary: "Two sweeps of a dark hall",
    metrics: [["Sweep", "2.7 M points"], ["Export", "CSV · Picture"]],
    href: "./web_lidar_scan/",
    tagline: "A laser sweeps a hall with no light. Compare each sweep with the first and see what has moved.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test bm_site_scan`
  },
  {
    id: "nodegraph_studio",
    cmdId: 5,
    name: "Node Graph",
    primitive: "bm_graph_passes",
    wasmSize: "1.33 MiB",
    wasmBytes: "1,392,146 B",
    wgslLines: "One graph, one cast plate",
    summary: "One graph, one cast plate",
    metrics: [["Pictures", "Six, wired by hand"], ["Plates", "Drift, Shield, Crawler"]],
    href: "./web_nodegraph_studio/",
    tagline: "Join a wire and brass grows across a cast iron plate. Drag any picture to bend the animal, deepen the cast or heat the metal.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test bm_graph_passes`
  },
  {
    id: "chart_studio",
    cmdId: 4,
    name: "Chart Studio",
    primitive: "bm_charts",
    wasmSize: "17.4 KB",
    wasmBytes: "17,866 B",
    gpuMs: "0.38 ms",
    wgslLines: "charts.wgsl (20 KB)",
    href: "./web_chart_studio/",
    tagline: "4-pane GPU data-viz workbench: 256-pt streaming splines + EMA, 64-bar OHLCV candles, 8x3 spring latency bars & 32x16 bilinear thermal heatmap.",
    guarantees: "caps: [] · 0 WASM imports · 16 KB BSS slab"
  },
  {
    id: "optics_glass",
    cmdId: 10,
    name: "Lens Bench",
    primitive: "bm_lens + bm_gpu_plan",
    wasmSize: "1.24 MiB",
    wasmBytes: "1,302,495 B",
    wgslLines: "A lens cut open, and its picture",
    summary: "A lens cut open, and its picture",
    metrics: [["Lenses", "Four prescriptions"], ["Export", "Picture"]],
    href: "./web_optics_glass/",
    tagline: "Move the glass of a real photographic lens and watch the rays, the focus and the photograph follow.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test lens_bench`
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
    tagline: "Validated inputs, drag-to-scrub number fields, multi-tag searchable combobox, OKLCH/HSV color picker with WCAG AAA & spring toggles.",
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
    id: "signature_showcase",
    cmdId: 7,
    name: "Aetheria Optics Compositor",
    primitive: "bm_app + bm_optics + bm_nodegraph + bm_timeline",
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
    id: "canvas_pro",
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
    id: "markdown_studio",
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
    id: "tree_studio",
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
    id: "collab_studio",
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
    id: "map_studio",
    cmdId: 14,
    name: "Map Atlas Studio",
    primitive: "bm_survey_view + bm_cartography_view + bm_coast_view + bm_globe_view + bm_galaxy_view + bm_threshold",
    wasmSize: "3.12 MiB",
    wasmBytes: "3,271,701 B",
    summary: "Terrain · LiDAR · Routes · PMTiles",
    metrics: [["Renderer", "Blood surface"], ["Tiles", "Raster + MVT"]],
    wgslLines: "Mount St. Helens · USGS 3DEP",
    href: "./web_map_studio/",
    tagline: "Cut through Mount St. Helens, compare imagery with laser returns or trace a Seattle route. Use the scale arrows to approach the selected point. Threshold follows a route all the way to a door.",
    guarantees: "Survey module size · One map at a time · Optional layers load on demand",
    code: `// Locate the crater probe within a 256 px elevation tile
let tile = bm_map_tiles.TileCoord.new(13u8, 1315u32, 2908u32)?
let raster = tile.raster(1u32, 1u32, 256u32)`
  },
  {
    id: "blueprint_studio",
    cmdId: 50,
    name: "Blueprint Studio",
    primitive: "bm_blueprint_desk + bm_blueprint_view",
    wasmSize: "3.95 MiB",
    wasmBytes: "4,140,403 B",
    summary: "Blueprints · 3D site · Survey",
    metrics: [["Levels", "6"], ["Placements", "256"]],
    wgslLines: "Cascade 17 · Field station",
    href: "./web_blueprint_studio/desk.html",
    entry: {site: "campus"},
    tagline: "Inspect a door or sensor on a six-level drawing. Trace a PDF, set the drawing scale and pass a local copy into Threshold to see the surrounding landscape.",
    guarantees: "Blood surface · PDF sheets · local files",
    code: `let a = bm_map_plans.Point { x: 0.0, y: 0.0 }
let b = bm_map_plans.Point { x: 12.0, y: 0.0 }
let deck = bm_map_plans.Level {
    elevation: 5.6, height: 4.2
}
let frame = deck.lift(a, b, .Frame)`
  },
  {
    id: "fluid_sdf",
    cmdId: 16,
    name: "Floating Ink",
    primitive: "bm_marbling",
    wasmSize: "939 KiB",
    wasmBytes: "961,432 B",
    wgslLines: "Paper marbling in a tray",
    summary: "Paper marbling in a tray",
    metrics: [["Patterns", "Suminagashi, Ebru, Nonpareil"], ["Export", "A4 at 300 ppi"]],
    href: "./web_fluid_sdf/",
    tagline: "Drop ink on water, draw a stylus or comb through it, blow across the surface, then lift a print. Ink never blurs, because every edge is kept as a curve.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test bm_marbling`
  },
  {
    id: "xpbd_motion",
    cmdId: 20,
    name: "Drape",
    primitive: "bm_xpbd",
    wasmSize: "829 KB",
    wasmBytes: "829 KB",
    wgslLines: "One hanging cloth, four fabrics",
    summary: "One hanging cloth, four fabrics",
    metrics: [["Points", "8,448"], ["Steps", "480 a second"]],
    href: "./web_xpbd_motion/",
    tagline: "Pull a hanging cloth, open its clips or send a gust through it. Silk, linen, wool and foil each have their own weight, stiffness and sheen.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test bm_xpbd`
  },
  {
    id: "ocean_vol",
    cmdId: 22,
    name: "Slow Water",
    primitive: "bm_water_fft + bm_sky_atmos",
    wasmSize: "957 KB",
    wasmBytes: "957 KB",
    wgslLines: "A long-exposure sea",
    summary: "A long-exposure sea",
    metrics: [["Waves", "JONSWAP spectrum"], ["Export", "Photograph"]],
    href: "./web_ocean_vol/",
    tagline: "Drag the sun from noon to dusk, raise the wind, and hold the shutter open for up to 30 seconds. Then save the photograph.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test bm_water_fft`
  },
  {
    id: "cad_geom",
    cmdId: 92,
    name: "Impeller",
    primitive: "bm_nurbs_cad + bm_cad_constraints",
    wasmSize: "1.0 MB",
    wasmBytes: "1.0 MB",
    wgslLines: "A wheel rebuilt from its sketch",
    summary: "A wheel rebuilt from its sketch",
    metrics: [["Sketch", "32 constraints"], ["Export", "STL · Picture"]],
    href: "./web_cad_geom/",
    tagline: "Drag a dimension and the compressor wheel follows. Judge its surface with zebra stripes and curvature, then weigh it.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test impeller`
  },
  {
    id: "synth_rig",
    cmdId: 93,
    name: "Synth",
    primitive: "bm_synth_dsp",
    wasmSize: "810.7 KB",
    wasmBytes: "830,112 B",
    wgslLines: "Five playable instruments",
    summary: "Five playable instruments",
    metrics: [["Voices", "16"], ["Export", "WAV"]],
    href: "./web_synth_rig/",
    tagline: "Play by keyboard, touch or pointer and watch the samples that went to the speakers. Save a take as a WAV file.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test web_synth_rig`
  },
  {
    id: "terrain_audio",
    cmdId: 95,
    name: "Terrain Audio",
    primitive: "bm_relief",
    wasmSize: "847.5 KB",
    wasmBytes: "867,793 B",
    wgslLines: "Four real landscapes",
    summary: "Four real landscapes",
    metrics: [["Places", "4"], ["Export", "WAV"]],
    href: "./web_terrain_audio/",
    tagline: "Drag a loop over a mountain and play the heights along it as a sound.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test web_terrain_audio`
  },
  {
    id: "term_gfx",
    cmdId: 94,
    name: "Type Ball",
    primitive: "bm_glyphfit_core",
    wasmSize: "915 KB",
    wasmBytes: "915 KB",
    wgslLines: "A typing element drawn in type",
    summary: "A typing element drawn in type",
    metrics: [["Characters", "88 on the ball"], ["Export", "ANSI text · Picture"]],
    href: "./web_term_gfx/",
    tagline: "Type a letter and the ball turns, tilts and strikes it. Every frame is ray traced and drawn in the characters of a terminal.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test type_ball`
  },
  {
    id: "robotics_slam",
    cmdId: 43,
    name: "Night Rounds",
    primitive: "bm_lidar_slam + bm_kalman_pf",
    wasmSize: "850 KB",
    wasmBytes: "850 KB",
    wgslLines: "A robot maps a dark building",
    summary: "A robot maps a dark building",
    metrics: [["Position", "Up to 1,500 guesses"], ["Shown", "Real error beside its claim"]],
    href: "./web_robotics_slam/",
    tagline: "Watch a robot draw the walls its laser finds and guess where it stands. Drive it, change the walls, or carry it off and see whether it finds itself.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test bm_lidar_slam`
  },
  {
    id: "film_render",
    cmdId: 53,
    name: "Grading Room",
    primitive: "bm_grade + bm_film_timeline + bm_gpu_plan",
    wasmSize: "2.27 MiB",
    wasmBytes: "2,376,700 B",
    wgslLines: "A short film to grade, print and cut",
    summary: "A short film to grade, print and cut",
    metrics: [["Shots", "Four, traced live"], ["Export", "CDL, cube, EDL"]],
    href: "./web_film_render/",
    tagline: "Grade a short film that is traced as you watch, print it on film stock, and cut it.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test grading_room`
  },
  {
    id: "audio_master",
    cmdId: 57,
    name: "Audio Master",
    primitive: "bm_dynamics_master + bm_audio_meter + bm_synth_dsp",
    wasmSize: "936.0 KB",
    wasmBytes: "958,469 B",
    wgslLines: "Loudness, and what it costs",
    summary: "Loudness, and what it costs",
    metrics: [["Files", "WAV, FLAC, AIFF in"], ["Export", "24-bit WAV"]],
    href: "./web_audio_master/",
    tagline: "See a piece as light, set how loud it is, and switch to the original at the same loudness. Orange is what mastering raised.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test audio_master`
  },
  {
    id: "sigint_sdr",
    cmdId: 60,
    name: "Night Receiver",
    primitive: "bm_short_wave",
    wasmSize: "1.37 MiB",
    wasmBytes: "1,437,354 B",
    wgslLines: "A short-wave band at night",
    summary: "A short-wave band at night",
    metrics: [["Listen", "AM, SSB, CW, FM"], ["Files", "I/Q in and out"]],
    href: "./web_sigint_sdr/",
    tagline: "Tune by hand through a band at night and hear what the waterfall shows. Measure a signal, record the band or open an I/Q file.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test bm_short_wave`
  },
  {
    id: "physics_sim",
    cmdId: 63,
    name: "One Orbit",
    primitive: "bm_orbit_sgp4",
    wasmSize: "1002 KB",
    wasmBytes: "1002 KB",
    wgslLines: "Earth and one satellite",
    summary: "Earth and one satellite",
    metrics: [["Try", "Drag the satellite"], ["Presets", "Molniya and others"]],
    href: "./web_physics_sim/",
    tagline: "Pull a satellite off course and watch where it passes over the Earth. Gravity includes the bulge at the equator, and city lights come from satellite data.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test bm_orbit_sgp4`
  },
  {
    id: "genomics_bio",
    cmdId: 65,
    name: "Fold",
    primitive: "bm_rna_fold",
    wasmSize: "963 KB",
    wasmBytes: "963 KB",
    wgslLines: "An RNA strand finds its shape",
    summary: "An RNA strand finds its shape",
    metrics: [["Energies", "Turner 2004"], ["Checked", "Measured structures"]],
    href: "./web_genomics_bio/",
    tagline: "Change a letter, pull the ends or warm the strand, and watch it refold. Each molecule is scored against its measured structure, including one the model gets wrong.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test bm_rna_fold`
  },
  {
    id: "mech_aero",
    cmdId: 66,
    name: "Smoke Tunnel",
    primitive: "bm_lbm_cfd",
    wasmSize: "853 KB",
    wasmBytes: "853 KB",
    wgslLines: "Smoke lines in a live flow",
    summary: "Smoke lines in a live flow",
    metrics: [["Flow", "D2Q9 lattice"], ["Checked", "Drag and Strouhal number"]],
    href: "./web_mech_aero/",
    tagline: "Drag a wing until the air lets go, spin a cylinder, or draw your own shape. Lift, drag and shedding are plotted against theory and experiment.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test bm_lbm_cfd`
  },
  {
    id: "quantum_sim",
    cmdId: 69,
    name: "Entangled",
    primitive: "bm_qubit_sim",
    wasmSize: "878 KB",
    wasmBytes: "878 KB",
    wgslLines: "Three qubits as light",
    summary: "Three qubits as light",
    metrics: [["State", "Three qubits, exact"], ["Test", "CHSH Bell inequality"]],
    href: "./web_quantum_sim/",
    tagline: "Drag gates onto the wires to link qubits, measure one, and see what it settles for the others. A Bell test counts the results and compares them with the classical limit.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test bm_qubit_sim`
  },
  {
    id: "umbra_studio",
    cmdId: 85,
    name: "Umbra Studio",
    primitive: "bm_light_controls + bm_caustics",
    wasmSize: "1.32 MiB",
    wasmBytes: "1,384,377 B",
    summary: "Light · Audio · Spectrum",
    metrics: [["Input", "Score · Cassini · File"], ["Export", "PNG · WAV"]],
    wgslLines: "Blood · WASM · Web Audio",
    href: "./web_umbra_studio/",
    tagline: "Turn a dial, play the light field or inspect a recording. Trace a radio signal from Cassini and bring your own audio.",
    guarantees: "One canvas import · Local decoding",
    code: `let gain = bm_light_controls.Scale {
    low:-60.0, high:6.0, step:0.1
}
let value = gain.move_by(-6.0,1)
let dial = bm_light_controls.Dial {
    scale:gain, value, reference:0.0,
    aperture:gain.fraction(value)
}
let bgra = [0u8;65536]
let ok = dial.marks(
    bm_light_controls.Marks.graphite(128u32,128u32),
    mut bgra
)`
  },
  {
    id: "schematic_studio",
    cmdId: 83,
    name: "Schematic Studio",
    primitive: "bm_schematic + bm_schematic_view",
    wasmSize: "2.46 MiB",
    wasmBytes: "2,577,869 B",
    summary: "Assemblies · Sections · Orbits",
    metrics: [["Models", "OBJ + STL"], ["Export", "PNG · SVG · CSV · MP4"]],
    wgslLines: "Ink · X-ray · Points · Type · Relief",
    href: "./web_schematic_studio/",
    tagline: "Play a guided tour of Perseverance or Cassini, or open your own model. Measure a moving part and print a technical sheet.",
    guarantees: "Native Blood + WASM · One canvas import",
    code: `// Cut a three-vertex face at x = 1.
let face: [f32; 12] = [
    0.0, 0.0, 0.0, 1.0,
    2.0, 0.0, 0.0, 1.0,
    2.0, 4.0, 0.0, 1.0,
]
let ids = [0u32, 1u32, 2u32]
let ends = [0.0f32; 8]
let segments = bm_schematic.section(
    face, ids, 0u32, 1.0f32, mut ends
)`
  },
  {
    id: "strata_studio",
    cmdId: 74,
    name: "Strata Studio",
    primitive: "bm_strata_view + bm_relief",
    wasmSize: "2.02 MiB",
    wasmBytes: "2,121,894 B",
    summary: "Spatial plates · Terrain · Flow",
    metrics: [["Plates", "5"], ["Export", "PNG + SVG"]],
    wgslLines: "Relief · Sections · Halftone",
    href: "./web_strata_studio/",
    tagline: "Orbit a forest of points, cut a section through a city or follow a device through six floors. Open a local GeoTIFF and print a section.",
    guarantees: "Blood renderer · Native + WASM",
    code: `let stage = bm_strata_view.Stage.blackpine(.Layers)
let _ = stage.move_to(0.30f32, 0.45f32)
let metres = stage.height()
let print = stage.svg(true)`
  },
  {
    id: "vision_cv",
    cmdId: 75,
    name: "Vision, CV & Document Studio",
    tag: "CANNY-HARRIS / MORPH-EDT / RANSAC-WARP / HDR-QR-PDF",
    primitive: "bm_cv_edges + bm_cv_morph + bm_cv_homography + bm_cv_color_hdr + bm_qr_barcode + bm_pdf_mini + bm_color_profile",
    wasmSize: "31.7 KB",
    wasmBytes: "32,502 B",
    gpuMs: "1.74 ms",
    wgslLines: "1px Canny/Harris/FAST-9 + Bit-Exact Meijster EDT + RANSAC/Phase-Corr + ACES/AgX/HDR, QR & PDF",
    href: "./web_vision_cv/",
    tagline: "Zero-alloc computer vision, document & HDR workbench — Scharr/Canny/Harris/Shi-Tomasi/FAST-9, Otsu/Morphology/Union-Find CCL & bit-exact Meijster EDT, Hartley-DLT RANSAC + 2D FFT Phase Correlation, 5-way HDR/CLAHE/Bilateral/CIEDE2000, ISO QR/1D barcodes & %PDF-1.4 xref.",
    guarantees: "caps: [] · 0 WASM imports · 18 exports · 1.74 ms Metal",
    code: `// web_vision_cv — zero-import Canny/Harris + Morph/EDT + RANSAC/Warp + HDR/CIEDE2000
set_mode(0); step_studio(0.016);`
  },
  {
    id: "history_studio",
    cmdId: 77,
    name: "Survey History",
    primitive: "bm_history_studio + bm_history_view",
    wasmSize: "2.43 MiB",
    wasmBytes: "2,550,122 B",
    summary: "Dated surveys · Change detection",
    metrics: [["DEMs", "27"], ["Scenes", "7"]],
    wgslLines: "Elevation · Imagery · Plans",
    href: "./web_history_studio/",
    tagline: "Measure how the St. Helens dome grew, compare a season of satellite scenes or follow a device through construction. Open dated GeoTIFFs or Blueprint projects.",
    guarantees: "Native and WASM · Guided tours · 4K plates · GeoTIFF",
    code: `let before = bm_map_time.Acquisition {
    year: 2000u32, month: 9u32, day: 0u32
}
let after = bm_map_time.Acquisition {
    year: 2007u32, month: 7u32, day: 5u32
}
let days = bm_map_time.elapsed(before, after)`
  },
  {
    id: "field_studies",
    name: "Field Studies",
    primitive: "bm_field_studies",
    wasmSize: "1.52 MiB",
    wasmBytes: "1,596,296 B",
    summary: "Riser · Swarm · Drift · Loom · Folio",
    metrics: [["Studies", "04"], ["A3 print", "300 ppi"]],
    wgslLines: "Native Blood · Blood WASM",
    href: "./web_field_studies/",
    tagline: "Trace outages, slice through a volcano, compare Atlantic buoys and map package dependencies. Save your selections in Folio.",
    guarantees: "0 WASM imports · Local data · PNG · PDF",
    code: `if bm_field_studies.Studio.load(files, 1580u64, 970u64) is .Some(studio) {
    studio.reduced = true
    studio.show(.Swarm)
    studio.perform(.Day, 11u64)
    studio.perform(.Second)
    let ready = studio.frame(0.0)
    let pages = studio.book()
}`
  },
  {
    id: "interchange_studio",
    cmdId: 87,
    name: "Interchange",
    primitive: "bm_route_trace",
    wasmSize: "1.40 MiB",
    wasmBytes: "1,464,595 B",
    summary: "City · Time · Diagram",
    metrics: [["Routes", "07"], ["Scheduled runs", "124"]],
    wgslLines: "Route selection · Stop intervals · Time sections",
    href: "./web_interchange_studio/",
    tagline: "Separate the streets from the tracks, follow a train through Midtown or inspect a conveyor schedule in local metres.",
    guarantees: "0 WASM imports · Local JSON · SVG · PNG · CSV",
    code: `// Metres along the route, arrival and departure.
let calls: [f64; 9] = [
    0.0,  0.0,  4.0,
    42.0, 24.0, 32.0,
    82.0, 52.0, 52.0,
]
let marker = bm_route_trace.at_time(calls, 28.0)
let dwell = bm_route_trace.at_distance(calls, 42.0)`
  },
  {
    id: "cloud_inspector",
    cmdId: 90,
    name: "Cloud Section",
    primitive: "bm_cloud_section",
    wasmSize: "3.43 MiB",
    wasmBytes: "3,593,035 B",
    summary: "LiDAR · Cutting plane · Cross sections",
    metrics: [["Returns", "327,263"], ["Views", "05"]],
    wgslLines: "Native Blood · Blood WASM",
    href: "./web_cloud_inspector/",
    tagline: "Cut through the Bedretto tunnel, inspect a return in two views or measure a section of your own LAS or LAZ scan.",
    guarantees: "Source XYZ · Field notes · CSV · PNG · Portable ZIP",
    code: `fn crown(bytes:[u8]) -> Option<bm_cloud_section.Survey> {
    let .Ok(data) = try bm_point_cloud.geometry(bytes) else {return .None}
    let cut = bm_cloud_section.Cut {position:0.32,angle:105.0,width:0.01}
    let .Ok(s) = try bm_cloud_section.Survey.new(move data,cut) else {return .None}
    .Some(move s)
}`
  },
  {
    id: "trail_inspector",
    cmdId: 89,
    name: "Trail Survey",
    primitive: "bm_section_view",
    wasmSize: "3.43 MiB",
    wasmBytes: "3,593,035 B",
    summary: "Terrain · Elevation · Field notes",
    metrics: [["Sections", "09"], ["Stations", "8,907"]],
    wgslLines: "Native Blood · Blood WASM",
    href: "./web_trail_inspector/",
    tagline: "Follow Monitor Ridge to the crater rim or measure your own GPX and GeoJSON tracks against a local elevation grid.",
    guarantees: "WGS 84 distance · Local files · CSV · PNG · Portable ZIP",
    code: `fn survey(track:[u8], grid:[u8]) -> Option<bm_section_view.Scene> {
    let .Ok(lines) = try bm_route_profile.read(track,.GeoJSON) else {return .None}
    let .Ok(terrain) = try bm_route_profile.Terrain.open(grid) else {return .None}
    let .Ok(scene) = try bm_section_view.Scene.survey(lines,terrain) else {return .None}
    .Some(move scene)
}`
  },
  {
    id: "layer_inspector",
    cmdId: 88,
    name: "Layer Inspector",
    primitive: "bm_blueprint_view",
    wasmSize: "3.43 MiB",
    wasmBytes: "3,593,035 B",
    summary: "Layer tree · Plan · Wireframe",
    metrics: [["Placements", "256"], ["Storeys", "06"]],
    wgslLines: "Native Blood · Blood WASM",
    href: "./web_layer_inspector/",
    tagline: "Separate the six floors of Cascade 17, isolate a storey and inspect a door, camera or sensor at its registered position.",
    guarantees: "One canvas upload import · Local drawing · Offline after load",
    code: `fn view(bytes:[u8]) -> Option<bm_blueprint_view.Frame> {
    let .Ok(b) = try bm_blueprint.load(bytes)
        else {return .None}
    let pose = bm_project.Kind.Site.start()
    let area = bm_folio.rect(0.0,0.0,1280.0,800.0)
    bm_blueprint_view.frame(b,pose,area)
}`
  },
  {
    id: "project_studio",
    cmdId: 86,
    name: "Project Workspace",
    primitive: "bm_map_workspace",
    wasmSize: "3.43 MiB",
    wasmBytes: "3,593,035 B",
    summary: "Site survey · Sources · Field notes",
    metrics: [["Examples", "05"], ["Storeys", "06"]],
    wgslLines: "Native Blood · Blood WASM",
    href: "./web_project_studio/",
    tagline: "Inspect six floors over a registered survey, follow a laser flight or open a local recording. Save field notes and views in a portable project.",
    guarantees: "Shared Blood viewer · Opt-in originals · ZIP · PNG · CSV",
    code: `let layers = [
    bm_map_workspace.Layer { id: 1, parent: 0,
        folder: true, visible: true, opacity: 80 },
    bm_map_workspace.Layer { id: 2, parent: 1,
        folder: false, visible: true, opacity: 50 }
]
let plan = [bm_map_workspace.LayerState {
    depth: 0, effective: 0.0
}; 2]
let ok = bm_map_workspace.resolve_layers(layers, mut plan)`
  },
  {
    id: "signals_studio",
    cmdId: 79,
    name: "Field Signals",
    primitive: "bm_field_signals",
    wasmSize: "1.98 MiB",
    wasmBytes: "2,071,015 B",
    summary: "Weather radar · Sensor traces",
    metrics: [["Scans", "02"], ["Gates", "6.56M"]],
    wgslLines: "NEXRAD · USGS · Local logs",
    href: "./web_signals_studio/",
    tagline: "Compare radar with river gauges. Replay survey returns, follow a growing recording or capture readings from a device.",
    guarantees: "0 WASM imports · 4K plates · CSV · JSON",
    code: `let window = bm_map_signals.TimeWindow {
    first_ms: 0, last_ms: 3000, gap_ms: 1500
}
let t: [u64; 3] = [0, 1000, 3000]
let v: [f64; 3] = [4.0, 9.0, 5.0]
let bins: [u32; 10] = [0u32; 10]
let stats = window.envelope(t, v, mut bins)`
  },
  {
    id: "threshold",
    cmdId: 99,
    name: "Threshold",
    primitive: "bm_threshold + bm_scale_motion",
    wasmSize: "3.18 MiB",
    wasmBytes: "3,330,520 B",
    summary: "Terrain · Survey · Architecture",
    metrics: [["Stops", "9"], ["Openings", "15"]],
    wgslLines: "Grand Canyon · HABS AZ-11",
    href: "./web_threshold/",
    tagline: "Walk to the Grand Canyon depot and select its door to see the plan. At Mount St. Helens, follow Monitor Ridge or compare two simulated camera angles.",
    guarantees: "Blood surface · USGS terrain · Library of Congress drawings · Local plans, GeoTIFF and LAS",
    code: `fn travel(mut scene:bm_threshold.Studio,
          inward:bool) -> bool {
    scene.cycle(inward)
}

fn turn(mut scene:bm_threshold.Studio,
        stop:u64) -> bool {
    scene.jump(stop)
}`
  },
  {
    id: "daybreak",
    cmdId: 98,
    name: "Daybreak",
    primitive: "bm_path_dial + bm_map_topo",
    wasmSize: "1.22 MiB",
    wasmBytes: "1,284,229 B",
    summary: "Terrain · Motion and sound",
    metrics: [["Levels", "17"], ["Grid", "2 m"]],
    wgslLines: "USGS · Mount St. Helens",
    href: "./web_daybreak/",
    tagline: "Lift a contour off Mount St. Helens. Turn it to move the sun, play the stacked sections or send the path to Motion Desk.",
    guarantees: "Two USGS surveys · 17 playable levels · Save a dial as Blood",
    code: `fn press(mut dial:bm_path_dial.Dial,
         track:[bm_folio.Point],p:bm_folio.Point,id:u32) -> bool {
    dial.press(track,p,id,18.0)
}

fn drag(mut dial:bm_path_dial.Dial,
        track:[bm_folio.Point],p:bm_folio.Point,id:u32) -> f64 {
    let _=dial.drag(track,p,id)
    dial.turns()
}`
  },
  {
    id: "control_bench",
    cmdId: 100,
    name: "Control Bench",
    primitive: "bm_surface_motion + bm_toast_sheet",
    wasmSize: "710 KB",
    wasmBytes: "727,674 B",
    summary: "Controls · Movement and sound",
    metrics: [["Controls", "05"], ["Sides", "Today / New"]],
    wgslLines: "Button · Switch · Slider · Toast · Line chart",
    href: "./web_control_bench/",
    tagline: "Press, drag and change your mind halfway. Five controls stand beside the versions you use today, with a switch for their sounds.",
    guarantees: "Every movement can be interrupted · Keyboard and touch · Reduced motion",
    code: `fn frame(mut key:bm_motion_choreo.ButtonTrack,now:f64,reduced:bool) -> bool {
    key.advance(now,reduced)
    !key.still()
}`
  },
  {
    id: "motion_workshop",
    cmdId: 97,
    name: "Motion Desk",
    primitive: "bm_motion_desk + bm_surface_motion",
    wasmSize: "908 KB",
    wasmBytes: "929,623 B",
    summary: "Motion · Window transitions",
    metrics: [["Layouts", "04"], ["Tour", "28 s"]],
    wgslLines: "Motion paths · Live controls",
    href: "./web_motion_workshop/",
    tagline: "Drag a live player between moving windows. Draw a path, open a recording or import a curve from Sacred Geometry, Daybreak or Vesper.",
    guarantees: "Interrupt any transfer · Open CSV · Save Blood, CSV or PNG",
    code: `fn frame(mut desk:bm_motion_desk.Desk,t:f64) -> bool {
    desk.paint(bm_surface.Tick {seconds:t})
}

fn send(mut desk:bm_motion_desk.Desk) {
    desk.arrange(.Layers)
    desk.select(2)
}`
  },
  {
    id: "dead_air",
    cmdId: 101,
    name: "Dead Air",
    primitive: "bm_diorama + bm_surface",
    wasmSize: "1.02 MiB",
    wasmBytes: "1,073,110 B",
    summary: "Interactive horror · Live cutaway",
    metrics: [["Cameras", "02"], ["Endings", "02"]],
    wgslLines: "Software 3D · Stereo",
    href: "./web_dead_air/",
    tagline: "A tape starts playing in a condemned rowhouse. Orbit the cutaway or walk inside and follow the signal upstairs.",
    guarantees: "One scene · Take over the tour · Sound starts muted",
    code: `fn pick(stage:bm_diorama.Stage, eye:bm_diorama.Camera,
        x:u64, y:u64) -> Option<bm_diorama.Hit> {
    let frame=bm_diorama.Frame.new(960,600)?
    frame.view(stage,eye)
    frame.hit(stage,x,y)
}`
  },
  {
    id: "vesper",
    cmdId: 102,
    name: "Vesper",
    primitive: "bm_inscription + bm_corona + bm_antiphon",
    wasmSize: "1.77 MiB",
    wasmBytes: "1,851,366 B",
    summary: "Drawing · Stereo score",
    metrics: [["Folios", "08"], ["Tour", "97 s"]],
    wgslLines: "Two shadows · Four voices",
    href: "./web_vesper/",
    tagline: "Draw a sign, turn it into a sculpture and play the score. Scan a printed page to hear it again.",
    guarantees: "Runs locally · Reuse the stroke in Phase Pair or Motion Desk",
    code: `fn reveal(mut c:bm_folio.Canvas,front:bm_inscription.Mark,
          side:bm_inscription.Mark,yaw:f64) -> bool {
    let form=bm_inscription.Shadow.new()
    if !form.cut(front,side) {return false}
    let centre=bm_folio.pt(320.0,200.0)
    form.draw(mut c,bm_inscription.Turntable {
        center:centre,radius:160.0,yaw
    })
    true
}`
  },
  {
    id: "sacred_geometry",
    cmdId: 96,
    name: "Sacred Geometry",
    primitive: "bm_sacred + bm_motion_choreo",
    wasmSize: "998 KiB",
    wasmBytes: "1,021,960 B",
    summary: "Geometry · Gesture recording",
    metrics: [["Figures", "06"], ["Tour", "60 s"]],
    wgslLines: "Motion · Stereo score",
    href: "./web_sacred_geometry/",
    tagline: "Bend time, record touches or pin the play button to a strand. Send its movement to Motion Desk.",
    guarantees: "Runs locally · Save a Blood sketch · Share a performance",
    code: `fn frame(mut c:bm_folio.Canvas,t:f64) {
    let taps = [bm_sacred.Tap {at:2.5,x:0.34,y:-0.25}]
    let p = bm_sacred.Settings {figure:.Hopf}.pose(t)
    let x = c.width.to_f64()*0.5
    let y = c.height.to_f64()*0.5
    c.clear(0x05070a)
    bm_sacred.perform(mut c,p,taps,x,y,0.86*std.f64.min(x,y))
}`
  },
  {
    id: "sparse_pde",
    cmdId: 80,
    name: "Still Lines",
    primitive: "bm_sparse_csr + bm_linalg_dense",
    wasmSize: "989 KB",
    wasmBytes: "989 KB",
    wgslLines: "Sand on a bowed plate",
    summary: "Sand on a bowed plate",
    metrics: [["Computed", "64 plate modes"], ["Checked", "Published frequencies"]],
    href: "./web_sparse_pde/",
    tagline: "Bow a metal plate and watch sand gather where it stands still. Press a finger down to change the pattern, or sweep the tone through the resonances.",
    guarantees: "Runs in the browser",
    code: `blood --frozen test bm_sparse_csr`
  },
  {
    id: "visual_craft",
    cmdId: 85,
    name: "Visual Craft Studio",
    tag: "15 GPU HDR STUDIES · CONTOUR / TORUS / VORTEX / REEF / GLYPHS / COMPASS / SPIRAL",
    primitive: "bm_visual_craft",
    wasmSize: "4.93 MiB",
    wasmBytes: "5,171,741 B",
    gpuMs: "WebGPU HDR",
    wgslLines: "All 15/15 studies on WebGPU rgba16float HDR + ping-pong advection + 4x MSAA + 4x RGSS + 5-mip Kawase bloom + AgX Punchy + bm_optical_lut (blue-noise + CIE + blackbody + thin-film)",
    href: "./web_visual_craft/",
    tagline: "All fifteen procedural craft studies running live on a reusable WebGPU linear HDR + ping-pong simulation + 4x MSAA + 4x RGSS + AgX Punchy stage, paired with a zero-import Blood WASM uniform packer, optical LUT & blue-noise baker, 3-scale MS-SSIM evaluator, and instant CPU fallback.",
    guarantees: "caps: [] · 0 WASM imports · 17 exports · 95.0 KB · WebGPU HDR + bm_optical_lut · 15/15 GPU live",
    code: `// web_visual_craft — 15 pure Blood studies + live diff heatmap
vc_render(5, 432, 540, 0, 1.0, 1.0, 1.0); vc_eval_diff(216, 270);`
  },
  {
    id: "spatial_console",
    cmdId: 91,
    name: "Spatial Console",
    tag: "3D SWIVEL-CHAIR CONSOLE · 5 LIVE PANELS",
    primitive: "bm_security_console_app + bm_spatial_console",
    wasmSize: "164.7 KB",
    wasmBytes: "164,734 B",
    gpuMs: "WebGPU HDR",
    wgslLines: "5 curved/planar mipmapped panels · 16x anisotropy · Depth32Float · selective bloom · glass glare fade",
    href: "./web_spatial_console/",
    tagline: "Playable 3D security operator swivel-chair workstation with isometric floorplate blueprint, component schematic, health matrix, animated 2x2 camera wall, and live event logs.",
    guarantees: "caps: [] · 0 WASM imports · 16x aniso mipmaps · AgX Punchy · InspectDetent",
    code: `sc_init(); sc_step(16); sc_select_entity(0);`
  }
];
// Keep a selection of interactive instruments near the front.
const priority = ["nodegraph_studio", "field_studies", "interchange_studio", "umbra_studio", "schematic_studio", "strata_studio", "cloud_inspector", "trail_inspector", "layer_inspector", "project_studio", "signals_studio", "history_studio", "optics_glass", "timeline_studio"];
const rank = sc => priority.includes(sc.id) ? priority.indexOf(sc.id) : priority.length;
SHOWCASES.sort((a, b) => rank(a) - rank(b));

// The compiled fuzzy index owns the first 18 IDs. Derive studio navigation
// from the gallery so a new entry is searchable without rebuilding WASM.
function searchWords(value) {
  return value.toLowerCase().replace(/[_+&./-]+/g, " ").trim();
}
const studioCommands = SHOWCASES.map((sc, i) => ({
  id: COMMANDS.length + i, title: sc.name, cat: 4, showcaseId: sc.id,
  desc: sc.primitive, search: searchWords([sc.name, sc.id, sc.primitive, sc.tagline].join(" "))
}));
const paletteCommands = [...COMMANDS, ...studioCommands];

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
  themePreset: 4,
  reduce: new URLSearchParams(location.search).get("reduced") === "1",
  held: false,
  blend: null,
  plot: "history",
  history: [],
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
  fpsVal: 60
};

function setStatus(msg) {
  const el = document.getElementById("status-line");
  if (el) el.innerHTML = msg;
}

function runWasmFuzzy(query) {
  const ex = state.wasm;
  const qPtr = ex.pg_get_query_ptr();
  const resPtr = ex.pg_get_results_ptr();
  const qBuf = new Uint8Array(state.mem.buffer, qPtr, 96);
  // The WASM slot holds 96 bytes, including for pasted multi-byte text.
  const { written } = new TextEncoder().encodeInto(query, qBuf);
  const count = ex.pg_fuzzy_search(written);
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

function commandResults(query) {
  const ranked = runWasmFuzzy(query);
  const words = searchWords(query).split(/\s+/);
  const studios = studioCommands.filter(s => words.every(word => s.search.includes(word)));
  if (!query.trim()) return [...ranked, ...studios];
  // Surface a full studio name or module match ahead of a loose fuzzy hit.
  const direct = [], related = [];
  for (const studio of studios) {
    const name = searchWords(studio.title + " " + studio.desc);
    (words.every(word => name.includes(word)) ? direct : related).push(studio);
  }
  return [...direct, ...ranked, ...related];
}

function executeCommand(cmdId) {
  const cmd = paletteCommands[cmdId];
  if (!cmd) return;
  closePalette();
  if (cmdId === 14) {
    cycleTheme();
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
      card.scrollIntoView({ behavior: lowMotion() ? "instant" : "smooth", block: "center" });
      card.classList.add("highlight");
      setTimeout(() => card.classList.remove("highlight"), 1500);
    }
    setStatus(`Showing <strong>${escapeHtml(cmd.title)}</strong> in the studio gallery`);
    return;
  }
  if (cmdId === 4) {
    switchTab("workbench");
    document.getElementById("panel-charts").scrollIntoView({ behavior: lowMotion() ? "instant" : "smooth", block: "center" });
    document.getElementById("chart-code-drawer").classList.add("open");
    document.getElementById("btn-chart-code").setAttribute("aria-expanded", "true");
    setStatus(`INSPECTING <strong>bm_charts</strong> STREAMING ENGINE`);
    return;
  }
  if (cmdId === 0) {
    switchTab("workbench");
    document.getElementById("panel-theme").scrollIntoView({ behavior: lowMotion() ? "instant" : "smooth", block: "center" });
    document.getElementById("theme-code-drawer").classList.add("open");
    document.getElementById("btn-theme-code").setAttribute("aria-expanded", "true");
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
  document.getElementById("api-modal").showModal();
}

function closeApiModal() {
  document.getElementById("api-modal").close();
}

function openPalette() {
  state.paletteOpen = true;
  state.paletteIdx = 0;
  const modal = document.getElementById("palette-modal");
  const input = document.getElementById("palette-input");
  modal.showModal();
  input.value = "";
  renderPaletteResults("");
  input.focus();
}

function closePalette() {
  state.paletteOpen = false;
  document.getElementById("palette-modal").close();
}

function renderPaletteResults(query) {
  const results = commandResults(query);
  state.paletteResults = results;
  if (state.paletteIdx >= results.length) state.paletteIdx = Math.max(0, results.length - 1);
  const list = document.getElementById("palette-list");
  const input = document.getElementById("palette-input");
  document.getElementById("palette-count").textContent = `${results.length} of ${paletteCommands.length} commands and studios`;
  if (results.length === 0) {
    input.removeAttribute("aria-activedescendant");
    list.innerHTML = `<div class="fuzzy-row"><span>No matching command or studio</span><span class="fuzzy-meta">0 hits</span></div>`;
    return;
  }
  list.innerHTML = results.map((r, idx) => {
    const cmd = paletteCommands[r.id];
    const sel = idx === state.paletteIdx ? " selected" : "";
    return `<div class="fuzzy-row${sel}" role="option" id="command-${r.id}" aria-selected="${!!sel}" data-cmd="${r.id}" data-idx="${idx}">
      <div>
        <div>${renderHighlightedTitle(cmd.title, r.mask)}</div>
        <div class="fuzzy-meta">${escapeHtml(cmd.desc)}</div>
      </div>
      <div class="fuzzy-meta">
        <span>${CAT_NAMES[r.cat]}</span>
        <span class="fuzzy-score">${r.score == null ? "Jump" : "S:" + r.score}</span>
      </div>
    </div>`;
  }).join("");
  const active = list.querySelector(".selected");
  input.setAttribute("aria-activedescendant", active.id);
  active.scrollIntoView({ block: "nearest" });
}

function renderInlineFuzzy(query) {
  const results = commandResults(query).slice(0, 5);
  const list = document.getElementById("inline-fuzzy-list");
  if (results.length === 0) {
    list.innerHTML = `<div class="fuzzy-row"><span>No matching command or studio</span></div>`;
    return;
  }
  list.innerHTML = results.map((r) => {
    const cmd = paletteCommands[r.id];
    return `<button class="fuzzy-row" data-cmd="${r.id}">
      <span>${renderHighlightedTitle(cmd.title, r.mask)}</span>
      <span class="fuzzy-meta"><span>${CAT_NAMES[r.cat]}</span><span class="fuzzy-score">${r.score ?? "Jump"}</span></span>
    </button>`;
  }).join("");
}

function syncThemeButtons(preset) {
  state.themePreset = preset;
  document.querySelectorAll(".seg-btn[data-theme]").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.theme) === preset);
    btn.setAttribute("aria-pressed", String(Number(btn.dataset.theme) === preset));
  });
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabName);
    b.setAttribute("aria-pressed", String(b.dataset.tab === tabName));
  });
  document.querySelectorAll(".tab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `tab-${tabName}`);
  });
}

function updateCardAction(card) {
  const button = card.querySelector(".btn-card-flip");
  const hasStudio = state.mountedFrames.has(card.dataset.showcase);
  const visual = hasStudio ? "Show studio" : "Show diagram";
  button.textContent = card.classList.contains("inspecting") ? visual : "View code";
}

function toggleGlobalInspect() {
  const next = state.wasm.pg_toggle_inspect() === 1;
  state.inspectGlobal = next;
  const button = document.getElementById("btn-inspect-global");
  button.classList.toggle("active", next);
  button.querySelector("span").textContent = next ? "Show visuals" : "View code";
  document.querySelectorAll(".showcase-card").forEach((card) => {
    card.classList.toggle("inspecting", next);
    updateCardAction(card);
  });
  setStatus(next ? "Showing Blood code examples" : "Showing studio diagrams and running demos");
}

function buildSwatches() {
  const grid = document.getElementById("swatch-grid");
  grid.innerHTML = TOKEN_LABELS.map((name) => `
    <div class="swatch" data-tok="${name}">
      <div class="swatch-chip" id="chip-${name}"></div>
      <div class="swatch-name">${name}</div>
      <div class="swatch-hex" id="hex-${name}">#000000</div>
    </div>
  `).join("");
}

function studioURL(sc) {
  const url = new URL(sc.href, location.href);
  for (const [key, value] of Object.entries(sc.entry || {})) url.searchParams.set(key, value);
  if (StudioUI.edges !== "square") url.searchParams.set("edges", StudioUI.edges);
  if (lowMotion()) url.searchParams.set("reduced", "1");
  return url.href;
}
function updateStudioLinks() {
  document.getElementById("nav-storybook").href = StudioUI.catalogURL(
    "./storybook/", PRESETS[state.themePreset], state.reduce
  );
  document.getElementById("nav-api").href = StudioUI.catalogURL(
    "./api/", PRESETS[state.themePreset], state.reduce
  );
  document.getElementById("nav-guides").href = StudioUI.catalogURL(
    "./guides/", PRESETS[state.themePreset], state.reduce
  );
  for (const sc of SHOWCASES) {
    const card = document.getElementById("stage-live-" + sc.id)?.closest(".showcase-card");
    if (card) for (const a of card.querySelectorAll("a")) a.href = studioURL(sc);
  }
}

function studioPlaceholder(sc) {
  return `
    <img class="preview-canvas" width="1200" height="750" loading="lazy" fetchpriority="low" decoding="async" alt="" src="./covers/${sc.id}.webp">
    <div class="preview-actions">
      <button class="cmd-btn btn-mount-frame" data-showcase="${sc.id}" aria-label="Run ${sc.name} here">Run here</button>
      <a class="cmd-btn" href="${studioURL(sc)}" target="_blank" rel="noopener" aria-label="Open ${sc.name} in a new tab">Open &#8599;</a>
      <span>${sc.wasmSize ? sc.wasmSize + " WASM" : "BLOOD WASM"}</span>
    </div>`;
}

function buildShowcaseCards() {
  const grid = document.getElementById("showcase-grid");
  document.getElementById("showcase-count").textContent = SHOWCASES.length;
  grid.innerHTML = SHOWCASES.map((sc) => {
    const cmd = COMMANDS[sc.cmdId];
    const metrics = sc.metrics ?? [["GPU Pass", sc.gpuMs], ["Heap Allocs", "0 / frame"]];
    return `
      <article class="showcase-card" data-showcase="${sc.id}">
        <div class="card-head">
          <div class="card-title-wrap">
            <div class="card-title">${sc.name}</div>
            <div class="card-spec"><strong>${sc.primitive}</strong> &middot; ${sc.summary ?? sc.gpuMs + " GPU"}</div>
          </div>
          <button class="mini-btn btn-card-flip" data-showcase="${sc.id}">View code</button>
        </div>

        <div class="card-stage">
          <div class="stage-live" id="stage-live-${sc.id}">
            ${studioPlaceholder(sc)}
          </div>

          <div class="stage-inspect">
            <div class="inspect-metrics">
              <div class="inspect-cell"><div class="k">WASM Core</div><div class="v">${sc.wasmBytes || sc.wasmSize || "Blood"}</div></div>
              <div class="inspect-cell"><div class="k">Study</div><div class="v">${sc.wgslLines}</div></div>
              ${metrics.map(([label, value]) => `
                <div class="inspect-cell"><div class="k">${label}</div><div class="v">${value}</div></div>
              `).join("")}
            </div>
            <pre class="code-block">${highlightBlood(sc.code || (cmd ? cmd.code : ""))}</pre>
          </div>
        </div>

        <div class="card-foot">
          <span>${sc.tagline}</span>
          <div class="card-foot-links">
            <a href="${studioURL(sc)}" target="_blank" rel="noopener">Launch ${sc.name} &#8599;</a>
          </div>
        </div>
      </article>
    `;
  }).join("");

  // Gallery actions are usable as soon as their cards are visible, even
  // while the independent playground module is still downloading.
  grid.addEventListener("click", (e) => {
    const flip = e.target.closest(".btn-card-flip");
    if (flip) {
      const card = flip.closest(".showcase-card");
      card.classList.toggle("inspecting");
      updateCardAction(card);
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
}

function mountShowcaseFrame(scId) {
  const sc = SHOWCASES.find((s) => s.id === scId);
  if (!sc || state.mountedFrames.has(scId)) return;
  const host = document.getElementById(`stage-live-${scId}`);
  if (!host) return;
  state.mountedFrames.add(scId);
  updateCardAction(host.closest(".showcase-card"));
  host.innerHTML = `<iframe class="live-iframe" src="${studioURL(sc)}" title="${sc.name} Live Blood WASM" loading="lazy"></iframe>`;
  setStatus(`Running <strong>${sc.name}</strong> &middot; ${sc.wasmSize ? sc.wasmSize + " WASM" : "0-Import WASM"}`);
}

function unmountAllFrames() {
  for (const sc of SHOWCASES) {
    if (!state.mountedFrames.has(sc.id)) continue;
    const host = document.getElementById("stage-live-" + sc.id);
    host.innerHTML = studioPlaceholder(sc);
    state.mountedFrames.delete(sc.id);
    updateCardAction(host.closest(".showcase-card"));
  }
  setStatus("Embedded studios unloaded");
}

function renderArchitectureTable() {
  const tbody = document.getElementById("catalog-tbody");
  const all = COMMANDS.filter(c => c.cat <= 2);
  const inCategory = (cat, c) => cat === "all" || String(c.cat) === cat;
  for (const button of document.querySelectorAll("#arch-filter-group [data-cat]")) {
    const category = button.dataset.cat;
    const name = category === "all" ? "All" : CAT_NAMES[category];
    const count = all.filter(c => inCategory(category, c)).length;
    button.textContent = name + " (" + count + ")";
    button.setAttribute("aria-pressed", String(category === state.archFilter));
  }
  const primitives = all.filter(c => inCategory(state.archFilter, c));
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

// The published module holds the original four presets. The two host
// palettes use the same eight roles without changing its memory layout.
const colors = StudioUI.palette;
const hostThemes = {
  4: [colors.bed, colors.face, colors.raised, colors.rule, colors.ink, colors.muted, colors.signal, colors.info],
  5: ["#070a10", "#0c111a", "#131a28", "#1e262d", "#dce6f0", "#728ca3", "#3c99b8", "#52b2cf"]
};
const themeOrder = [4, 5, 0, 1, 2, 3];
function lowMotion() {
  return StudioUI.prefersReducedMotion || state.reduce || state.themePreset === 3;
}
function updateMotion() {
  const checkbox = document.getElementById("reduce-motion");
  checkbox.checked = lowMotion();
  checkbox.disabled = StudioUI.prefersReducedMotion || state.themePreset === 3;
  document.documentElement.dataset.paused = String(lowMotion());
  document.documentElement.dataset.reducedMotion = String(lowMotion());
  if (lowMotion()) {
    if (state.savedHold === undefined) state.savedHold = state.held;
    state.held = true;
    state.blend = null;
    if (state.themePreset < 4) state.wasm.pg_snap_theme(state.themePreset);
  } else if (state.savedHold !== undefined) {
    state.held = state.savedHold;
    state.savedHold = undefined;
  }
  updateStudioLinks();
  document.getElementById("btn-hold").textContent = state.held ? "Play" : "Hold";
  schedule();
}
function selectTheme(preset) {
  const old = state.themePreset;
  const light = n => n === 1 || n === 2;
  syncThemeButtons(preset);
  updateMotion();
  const snap = lowMotion() || old === 3 || light(old) !== light(preset);
  document.documentElement.style.colorScheme = light(preset) ? "light" : "dark";
  if (!snap && !state.held && !hostThemes[old] && !hostThemes[preset] && !state.blend) {
    state.wasm.pg_set_theme(preset);
  } else {
    if (!hostThemes[preset]) state.wasm.pg_snap_theme(preset);
    state.blend = snap ? null : {
      from: TOKEN_LABELS.map(name => StudioUI.rgb(state.themeColors[name])),
      advance: StudioUI.damped(0)
    };
  }
  setStatus(THEME_NAMES[preset] + " &middot; " + StudioUI.edges + " edges");
  applyThemeFromWasm(0);
}
function cycleTheme() {
  selectTheme(themeOrder[(themeOrder.indexOf(state.themePreset) + 1) % themeOrder.length]);
}

function applyThemeFromWasm(dt = 0) {
  const t = new Float32Array(state.mem.buffer, state.wasm.pg_get_theme_ptr(), 32);
  const host = hostThemes[state.themePreset];
  let energy = host ? 0 : t[30];
  const blend = state.blend;
  const fraction = blend ? blend.advance(1, dt) : 1;
  if (blend) energy = (1 - fraction) * 5;
  if (fraction === 1) state.blend = null;
  let changed = false;
  for (let i = 0; i < TOKEN_LABELS.length; i++) {
    const name = TOKEN_LABELS[i];
    let hex = host ? host[i] : rgbToHex(t[3*i], t[3*i+1], t[3*i+2]);
    if (blend && fraction < 1) {
      const mix = StudioUI.rgb(hex).map((v, c) => blend.from[i][c] * (1 - fraction) + v * fraction);
      hex = rgbToHex(...mix);
    }
    if (state.themeColors[name] === hex) continue;
    changed = true;
    state.themeColors[name] = hex;
    document.documentElement.style.setProperty("--" + name, hex);
    document.getElementById("chip-" + name).style.background = hex;
    document.getElementById("hex-" + name).textContent = hex;
  }
  if (changed) {
    const c = state.themeColors;
    function report(id, first, second) {
      const ratio = StudioUI.contrast(StudioUI.rgb(first), StudioUI.rgb(second));
      const grade = ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : "LOW";
      document.getElementById("wcag-" + id).textContent = ratio.toFixed(2) + " : 1";
      document.getElementById(id === "tb" ? "wcag-grade" : "wcag-" + id + "-grade").textContent = grade;
      if (id === "tb") document.getElementById("hdr-contrast-label").textContent = ratio.toFixed(2) + ":1 " + grade;
    }
    report("tb", c.text, c.bg);
    report("ab", c.accent, c.bg);
    report("mb", c.muted, c.bg);
    report("ts", c.text, c.surface);
  }
  const val = document.getElementById("spring-val");
  if (val.textContent !== energy.toFixed(2)) {
    document.getElementById("spring-fill").style.width = Math.min(100, energy * 18).toFixed(1) + "%";
    val.textContent = energy.toFixed(2);
  }
}

// Store real, chronological windows from the module. Reuse the rows on
// every subsequent sample and restart the history when units change.
function captureRow() {
  const ex = state.wasm;
  const meta = new Float32Array(state.mem.buffer, ex.pg_get_chart_meta_ptr(), 32);
  if (meta[19] === state.sequence || meta[0] !== state.capacity) return;
  state.sequence = meta[19];
  state.head = (state.head + 1) % state.history.length;
  state.history[state.head].set(new Float32Array(state.mem.buffer, ex.pg_get_chart_raw_ptr(), state.capacity));
}
function warmHistory() {
  state.head = -1;
  state.sequence = -1;
  // pg_step samples at 30 Hz. Start with a full depth of readings even
  // for a still frame or after switching to a different instrument.
  for (let i = 0; i < state.capacity + state.history.length; i++) {
    state.wasm.pg_step(1/30);
    captureRow();
  }
}

function drawHistory(ctx, left, top, width, height, yMin, span) {
  const {bg, text, muted} = state.themeColors;
  const depth = state.history.length;
  const scale = height / span;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, width, height);
  ctx.clip();
  for (let j = depth - 1; j > 0; j--) {
    const row = state.history[(depth + state.head - j) % depth];
    const rel = j/(depth-1);
    const inset = width * .052 * rel;
    ctx.beginPath();
    for (let i = 0; i < row.length; i++) {
      const x = left + inset + i * (width - 2*inset) / (row.length-1);
      const z = height - (row[i] - yMin)*scale;
      const y = top + z * (1 - rel * .32) - height * .07 * rel;
      if (i === 0) ctx.moveTo(x,y);
      else ctx.lineTo(x,y);
    }
    ctx.strokeStyle = hexAlpha(rel < .42 ? text : muted, .53 - rel * .29);
    ctx.lineWidth = .85;
    ctx.stroke();
    ctx.lineTo(left + width - inset, top + height);
    ctx.lineTo(left + inset, top + height);
    ctx.closePath();
    ctx.fillStyle = hexAlpha(bg, .59);
    ctx.fill();
  }
  ctx.restore();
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

  const {bg:cBg, border:cBorder, muted:cMuted, text:cText, accent:cAcc, accent2:cAcc2} = state.themeColors;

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

  ctx.font = '400 10px "JetBrains Mono", monospace';
  const divisions = w < 420 ? 4 : 8;
  for (let i = 0; i <= divisions; i++) {
    const x = Math.round(padL + pw * i / divisions);
    ctx.fillStyle = hexAlpha(cBorder, .58);
    ctx.fillRect(x, padT, 1, ph);
  }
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
    ctx.fillStyle = hexAlpha(cMuted, .44);
    for (let j = 0; j <= divisions; j++) {
      const x = Math.round(padL + pw * j / divisions);
      ctx.fillRect(x, Math.round(y)-2, 1, 5);
    }
    ctx.fillStyle = cMuted;
    const lbl = yStep < 1 ? tv.toFixed(1) : tv.toFixed(0);
    ctx.fillText(lbl, padL - 7, y);
  }

  if (count >= 2) {
    const mapX = (idx) => padL + (idx / (count - 1)) * pw;

    if (state.plot === "history") drawHistory(ctx, padL, padT, pw, ph, yMin, span);
    const grad = ctx.createLinearGradient(0, padT, 0, padT + ph);
    grad.addColorStop(0, hexAlpha(cAcc, .10));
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
    ctx.strokeStyle = hexAlpha(cMuted, 0.58);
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
    ctx.lineWidth = 1.25;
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

  ctx.fillStyle = cAcc;
  ctx.textAlign = "left";
  ctx.fillText(`RAW (${unit})`, padL, h - 8);
  ctx.fillStyle = cAcc2;
  ctx.fillText("EMA 0.16", padL + 84, h - 8);
  ctx.fillStyle = cMuted;
  ctx.textAlign = "right";
  ctx.fillText((w < 318 ? "#" : "SEQ #") + Math.floor(meta[19]), w - padR, h - 8);

  stat("stat-latest", `${meta[7].toFixed(2)} / ${meta[8].toFixed(2)}`, `${unit}`);
  stat("stat-axis", `${yMin} – ${yMax}`, `Δ ${yStep < 1 ? yStep.toFixed(1) : yStep.toFixed(0)}`);
  stat("stat-peak", `${meta[6].toFixed(2)}`, `${unit}`);
  stat("stat-ring", `${count}`, `samples`);

  ctx.restore();
}

function stat(id, value, unit) {
  const el = document.getElementById(id);
  if (el.firstChild.nodeValue !== value) el.firstChild.nodeValue = value;
  if (el.lastChild.textContent !== unit) el.lastChild.textContent = unit;
}

// A held chart repaints on interaction or geometry changes only.
let queued = false;
function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(tick);
}
function tick(ts) {
  queued = false;
  const dt = state.lastTs ? Math.min(.05, Math.max(.001, (ts - state.lastTs) / 1000)) : 1/60;
  state.lastTs = ts;
  if (!state.held) {
    state.fpsFrames++;
    state.fpsAccum += dt;
    if (state.fpsAccum >= .5) {
      state.fpsVal = Math.round(state.fpsFrames / state.fpsAccum);
      document.getElementById("fps-label").textContent = state.fpsVal + " FPS";
      state.fpsFrames = 0;
      state.fpsAccum = 0;
    }
    state.wasm.pg_step(dt);
  } else {
    document.getElementById("fps-label").textContent = "HELD";
  }
  captureRow();
  applyThemeFromWasm(dt);
  drawTelemetryChart();

  if (!state.held || state.blend) schedule();
  else state.lastTs = 0;
}

function bindEvents() {
  for (const type of ["click", "keydown", "resize", "scroll"]) {
    window.addEventListener(type, schedule, {passive:true});
  }
  new ResizeObserver(schedule).observe(document.getElementById("telemetry-canvas"));
  document.querySelectorAll(".seg-btn[data-theme]").forEach(btn =>
    btn.addEventListener("click", () => selectTheme(Number(btn.dataset.theme))));
  document.getElementById("btn-cycle-theme").addEventListener("click", cycleTheme);
  const controls = document.querySelectorAll("[data-edge]");
  function edge(value) {
    document.documentElement.dataset.edges = value;
    updateStudioLinks();
    for (const btn of controls) {
      const match = btn.dataset.edge === value;
      btn.classList.toggle("active", match);
      btn.setAttribute("aria-pressed", String(match));
    }
  }
  for (const btn of controls) btn.addEventListener("click", () => edge(btn.dataset.edge));
  edge(StudioUI.edges);
  window.addEventListener("studio-motion", updateMotion);
  document.getElementById("reduce-motion").addEventListener("change", e => {
    state.reduce = e.target.checked;
    updateMotion();
  });
  document.getElementById("btn-hold").addEventListener("click", e => {
    state.held = !state.held;
    e.currentTarget.textContent = state.held ? "Play" : "Hold";
  });
  for (const btn of document.querySelectorAll("[data-plot]")) btn.addEventListener("click", () => {
    state.plot = btn.dataset.plot;
    for (const b of document.querySelectorAll("[data-plot]")) {
      b.classList.toggle("active", b === btn);
      b.setAttribute("aria-pressed", String(b === btn));
    }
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
      warmHistory();
      document.getElementById("chart-channel").textContent = "0" + (m + 1) + "  /  Synthetic input";
      document.getElementById("signal-title").textContent = ["GPU frame time", "WASM throughput", "Harmonic motion"][m];
      document.querySelectorAll(".mini-btn[data-sig]").forEach((b) => {
        b.classList.toggle("active", Number(b.dataset.sig) === m);
        b.setAttribute("aria-pressed", String(b === btn));
      });
    });
  });

  document.getElementById("btn-spike").addEventListener("click", () => {
    state.wasm.pg_inject_spike(5.0);
    setStatus(`INJECTED <strong>+5.0 SPIKE</strong> &middot; 1-2-5 TICKS AUTO-RESCALED`);
  });

  for (const id of ["chart", "theme"]) {
    const btn = document.getElementById("btn-" + id + "-code");
    btn.addEventListener("click", () => {
      const isOpen = document.getElementById(id + "-code-drawer").classList.toggle("open");
      btn.setAttribute("aria-expanded", String(isOpen));
    });
  }

  const chartCanvas = document.getElementById("telemetry-canvas");
  chartCanvas.addEventListener("pointermove", (e) => {
    const rect = chartCanvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left - 46) / Math.max(1, rect.width - 60);
    state.wasm.pg_set_hover(nx, 1);
    schedule();
  });
  chartCanvas.addEventListener("pointerleave", () => {
    state.wasm.pg_set_hover(0, 0);
    schedule();
  });
  chartCanvas.addEventListener("keydown", e => {
    if (!["ArrowLeft", "ArrowRight", "Escape"].includes(e.key)) return;
    e.preventDefault();
    const meta = new Float32Array(state.mem.buffer, state.wasm.pg_get_chart_meta_ptr(), 32);
    const i = meta[11] < 0 ? meta[0] - 1 : meta[11] + (e.key === "ArrowRight" ? 1 : -1);
    state.wasm.pg_set_hover(Math.min(1, Math.max(0, i / (meta[0]-1))), e.key === "Escape" ? 0 : 1);
  });
  chartCanvas.addEventListener("blur", () => { state.wasm.pg_set_hover(0, 0); schedule(); });

  const inlineInput = document.getElementById("inline-fuzzy-input");
  inlineInput.addEventListener("input", () => renderInlineFuzzy(inlineInput.value));
  document.getElementById("inline-fuzzy-list").addEventListener("click", (e) => {
    const row = e.target.closest(".fuzzy-row[data-cmd]");
    if (row) executeCommand(Number(row.dataset.cmd));
  });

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
  document.getElementById("palette-modal").addEventListener("close", () => {
    state.paletteOpen = false;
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
    if (e.key !== "Escape" && document.getElementById("api-modal").open) return;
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
    if (e.metaKey || e.altKey || e.ctrlKey || state.paletteOpen || tag === "input" || tag === "textarea") return;

    const k = e.key.toLowerCase();
    if (k === "t") {
      cycleTheme();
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
  const fonts = StudioUI.loadFonts();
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
  state.capacity = state.wasm.pg_get_chart_cap();
  state.history = Array.from({length: 48}, () => new Float32Array(state.capacity));
  warmHistory();

  document.getElementById("wasm-size-label").textContent = `${(state.wasmBytes / 1024).toFixed(1)} KB`;
  document.getElementById("wasm-imports-label").textContent = "ZERO IMPORTS";

  bindEvents();
  const initial = PRESETS.indexOf(new URLSearchParams(location.search).get("theme"));
  syncThemeButtons(initial < 0 ? 4 : initial);
  if (!hostThemes[state.themePreset]) state.wasm.pg_snap_theme(state.themePreset);
  document.documentElement.style.colorScheme = [1, 2].includes(state.themePreset) ? "light" : "dark";
  updateMotion();
  applyThemeFromWasm();
  setStatus(`Blood 0.0.19 &middot; ${SHOWCASES.length} studios`);
  renderInlineFuzzy("");
  schedule();
  fonts.then(schedule);
}

boot().catch((err) => {
  console.error(err);
  setStatus(`BOOT ERROR: <strong>${escapeHtml(String(err.message || err))}</strong>`);
});
