(() => {
  const THEMES = {
    DarkAero: {
      bg: "#070a10", surface: "#0c111a", elevated: "#131a28",
      glass: "rgba(12,17,26,0.78)",
      hairline: "inset 0 1px 0 rgba(140,205,225,0.14)",
      glow: "radial-gradient(960px 520px at 16% -8%, rgba(60,153,184,0.11), transparent 62%), radial-gradient(760px 440px at 88% 12%, rgba(61,155,133,0.06), transparent 60%)",
      focusRing: "0 0 0 2px rgba(82,178,207,0.45)",
      text: "#dce6f0", text2: "#96abbf", muted: "#728ca3",
      border: "rgba(140,205,225,0.14)", borderStrong: "rgba(140,205,225,0.28)",
      accent: "#3c99b8", accentHover: "#52b2cf",
      success: "#3d9b85", warning: "#b88b4a", danger: "#c96b77",
      reduced: false, layer: "bm_effects.ThemeService.Custom(bm_theme.ThemePreset.DarkAero, false, 450u32)"
    },
    Obsidian: {
      bg: "#0a0c10", surface: "#12161f", elevated: "#1b212e",
      glass: "rgba(18,22,31,0.82)",
      hairline: "inset 0 1px 0 rgba(226,232,245,0.10)",
      glow: "none",
      focusRing: "0 0 0 2px rgba(102,179,255,0.45)",
      text: "#f2f5fa", text2: "#b4c0d4", muted: "#8896ad",
      border: "rgba(226,232,245,0.14)", borderStrong: "rgba(226,232,245,0.28)",
      accent: "#58a6ff", accentHover: "#79b8ff",
      success: "#3fb950", warning: "#e3b341", danger: "#f85149",
      reduced: false, layer: "bm_effects.ThemeService.Obsidian"
    },
    Paper: {
      bg: "#f7f6f2", surface: "#ffffff", elevated: "#efece4",
      glass: "rgba(255,255,255,0.88)",
      hairline: "inset 0 1px 0 rgba(255,255,255,0.7)",
      glow: "none",
      focusRing: "0 0 0 2px rgba(26,95,214,0.35)",
      text: "#16181d", text2: "#474d59", muted: "#606775",
      border: "rgba(22,24,29,0.12)", borderStrong: "rgba(22,24,29,0.28)",
      accent: "#1a5fd6", accentHover: "#134cb0",
      success: "#1a7f37", warning: "#9a6700", danger: "#cf222e",
      reduced: false, layer: "bm_effects.ThemeService.Paper"
    },
    Swiss: {
      bg: "#f4f4f2", surface: "#fcfcfb", elevated: "#e8e8e4",
      glass: "rgba(252,252,251,0.92)",
      hairline: "none",
      glow: "none",
      focusRing: "0 0 0 2px rgba(217,43,32,0.40)",
      text: "#111111", text2: "#3d3d3d", muted: "#595959",
      border: "rgba(17,17,17,0.16)", borderStrong: "#111111",
      accent: "#d92b20", accentHover: "#b51f16",
      success: "#177245", warning: "#b45309", danger: "#b91c1c",
      reduced: false, layer: "bm_effects.ThemeService.Swiss"
    },
    HighContrast: {
      bg: "#000000", surface: "#0a0a0a", elevated: "#141414",
      glass: "#0a0a0a",
      hairline: "none",
      glow: "none",
      focusRing: "0 0 0 2px #ffe600",
      text: "#ffffff", text2: "#e6e6e6", muted: "#cccccc",
      border: "#b0b0b0", borderStrong: "#ffffff",
      accent: "#4cc2ff", accentHover: "#80d4ff",
      success: "#54f278", warning: "#ffe600", danger: "#ff6666",
      reduced: true, layer: "bm_effects.ThemeService.HighContrast"
    }
  };

  const CATEGORIES = ["All", "Core", "Data & Canvas", "Layout & Chrome", "Blood-Native", "Portability & FFI"];

  const STORIES = [
    { name: "bm_theme", cat: "Core", pure: true, verify: true, wasmKb: null, studio: null, desc: "WCAG 2.1 contrast-checked token presets (DarkAero, Obsidian, Paper, Swiss, HighContrast) and damped spring color morphing.", code: "let tok = bm_theme.theme_dark_aero()\nlet ratio = bm_theme.contrast_ratio(tok.text_primary, tok.bg_canvas)" },
    { name: "bm_plugin", cat: "Core", pure: true, verify: false, wasmKb: null, studio: null, desc: "Zero-alloc capability-scoped plugin registry, command palette hooks, keymap and widget slots.", code: "let host = bm_plugin.PluginHost.new()\nlet m = bm_plugin.PluginManifest.make(1u32, \"demo\", 1u16, 0u16, 0u16, bm_plugin.CAP_THEMES)\nlet _ = host.register_plugin(m)" },
    { name: "bm_layout", cat: "Core", pure: true, verify: true, wasmKb: null, studio: null, desc: "Single-pass flexbox, split-pane and z-order hit-test solver over flat pre-allocated arenas.", code: "let tree = bm_layout.LayoutTree.new(64u64)\nlet root = tree.add_node(bm_layout.NO_NODE, bm_layout.NodeStyle.row(8.0, bm_layout.Insets.all(12.0)))\ntree.solve(1280.0, 720.0)" },
    { name: "bm_app", cat: "Core", pure: true, verify: false, wasmKb: null, studio: "web_signature_showcase", desc: "Unified declarative application shell composing theme, plugin, layout, dock and forms.", code: "let app = bm_app.AppShell.new()\napp.step(dt_s)" },

    { name: "bm_charts", cat: "Data & Canvas", pure: true, verify: false, wasmKb: 17.4, studio: "web_chart_studio", desc: "4-pane GPU telemetry charts: 256-pt streaming EMA splines, OHLCV candles, spring bars and thermal heatmap.", code: "step_charts(dt_ms)\nwheel_zoom(nx, delta)" },
    { name: "bm_nodegraph", cat: "Data & Canvas", pure: true, verify: false, wasmKb: 27.0, studio: "web_nodegraph_studio", desc: "Spatial DAG node-graph with cubic Bezier routing, magnetic port snapping, BFS cycle rejection and undo/redo.", code: "pointer_down(sx, sy, shift_held)\nconnect_ports(src_p, dst_p)" },
    { name: "bm_richtext", cat: "Data & Canvas", pure: true, verify: false, wasmKb: 46.3, studio: "web_code_canvas", desc: "100,000-line O(1) virtualized code and log editor with 11-kind tokenizer, spring caret and Cmd+F search.", code: "apply_search(query_len)\nstep_editor(dt_ms)" },
    { name: "bm_table", cat: "Data & Canvas", pure: true, verify: false, wasmKb: 24.0, studio: "web_datagrid_studio", desc: "100,000-row virtualized sortable, filterable, column-resizable data grid and hierarchical tree-table.", code: "sort_by_column(col_idx, asc)\napply_filter(len)" },
    { name: "bm_vector", cat: "Data & Canvas", pure: false, verify: true, wasmKb: 22.0, studio: "web_vector_studio", desc: "2D vector paths, bleeding-earcut polygon triangulation with holes, gradients and 33-icon library.", code: "let p = bm_vector.VectorPath.new()\np.rounded_rect(0.0, 0.0, 120.0, 64.0, 8.0)\nlet mesh = bm_vector.triangulate_path(p, 0.8)" },
    { name: "bm_canvas_pro", cat: "Data & Canvas", pure: true, verify: true, wasmKb: 19.8, studio: "web_canvas_pro", desc: "Infinite pan/zoom 2D spatial canvas with zoom-to-cursor, SIMD f32x4 frustum culling and 8-handle resize.", code: "cam.zoom_at(sx, sy, factor)\nlet vis = canvas.cull_viewport(cam)" },
    { name: "bm_markdown", cat: "Data & Canvas", pure: true, verify: true, wasmKb: 21.2, studio: "web_markdown_studio", desc: "Incremental streaming CommonMark/GFM parser and virtualized rich-doc engine (O(tail) append).", code: "doc.append_chunk(chunk)\nlet slice = doc.visible_blocks(scroll_y, view_h)" },
    { name: "bm_chat_stream", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "AI streaming conversation surface over native md, mermaid and math.tex with 10K-turn virtual slice (134 ns).", code: "chat.append_token(turn_id, chunk)\nlet slice = chat.visible_turns(scroll_y, view_h)" },
    { name: "bm_diff_viewer", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "Code diff and review viewer over native diff, syntax and fuzzy with unified/side-by-side hunks (3.47 ns slice).", code: "let dv = bm_diff_viewer.DiffViewer.from_pair(old_src, new_src)\nlet vis = dv.visible_rows(scroll_y, view_h)" },
    { name: "bm_data_inspector", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "Structured JSON/TOML/YAML and binary Mach-O/ELF/PE header inspector with hex dump (282 ns/row).", code: "let tree = bm_data_inspector.inspect_json(payload)\nlet row = bm_data_inspector.format_hex_row(bytes, off)" },
    { name: "bm_agent_canvas", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "Multi-agent workflow DAG and Gantt trace board with toposort, Tarjan SCC and critical-path ms (1.32 us).", code: "let plan = board.compute_critical_path()\nlet cost = board.rollup_tokens()" },
    { name: "bm_grid_sheet", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "Formula spreadsheet and pivot grid over decimal, csv, graph and bm_signals with A1 refs (5.0 us recalc).", code: "sheet.set_formula(row, col, \"=SUM(A1:A8)\")\nsheet.recalc()" },
    { name: "bm_calendar_gantt", cat: "Data & Canvas", pure: false, verify: true, wasmKb: null, studio: null, desc: "Resource scheduler and Gantt dependency planner with FS/SS CPM slack (2.14 us) and TZif v3 DST snapping.", code: "let cpm = gantt.solve_cpm()\nlet hits = gantt.scan_conflicts()" },
    { name: "bm_chart_3d_geo", cat: "Data & Canvas", pure: false, verify: true, wasmKb: null, studio: null, desc: "Data-viz v2 over math, Oklab/P3 color and kmeans: axial hexbin, 3D orbit projection and choropleth ramps.", code: "let bins = bm_chart_3d_geo.hexbin_points(pts, radius)\nlet proj = cam.project(p3)" },
    { name: "bm_scene3d_gltf", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "Ready-asset glTF 2.0/GLB viewer core with OpenPBR materials, animation clips and ray-AABB pick (364 ns).", code: "scene.update_world_transforms(t_s)\nlet hit = scene.pick_ray(ray)" },
    { name: "bm_map_tiles", cat: "Data & Canvas", pure: true, verify: true, wasmKb: 31.0, studio: "web_map_studio", desc: "PMTiles v3 Hilbert-curve tile index, 4 projections (incl. OrthographicGlobe), quadtree LOD and LRU TileCache.", code: "let id = bm_map_tiles.xy_to_hilbert(z, x, y)\nlet p = proj.forward(geo)" },
    { name: "bm_map_topo", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "Topographic DEM, Horn 3x3 normals, Sobel slope/aspect, Laplacian AO, Swiss hillshade, contours and satellite/SAR.", code: "let n = field.normal_at(x, y, z_factor)\nlet segs = field.contours(interval)" },
    { name: "bm_map_galaxy", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "100K-star SoA+SIMD spiral galaxy, nebulae, Voronoi sectors, DiGraph A* hyperlanes and MSL_MAP_GALAXY_LIB.", code: "let proj = project_stars_simd(cat, cam)\nlet route = net.route_astar(src, dst)" },

    { name: "bm_chrome", cat: "Layout & Chrome", pure: false, verify: false, wasmKb: 22.1, studio: null, desc: "Window chrome, dockable tab strips, status bars and Cmd+K boundary-aware fuzzy command palette.", code: "let hits = pg_fuzzy_search(query_len)" },
    { name: "bm_dock", cat: "Layout & Chrome", pure: true, verify: true, wasmKb: 18.5, studio: "web_dock_studio", desc: "Binary split-tree docking window manager, tab-strip drag/drop and pane zoom.", code: "let dt = bm_dock.DockTree.new()\nlet _ = dt.dock_tab(tab_id, target, bm_dock.DropZone.Right)" },
    { name: "bm_forms", cat: "Layout & Chrome", pure: true, verify: false, wasmKb: 20.4, studio: "web_form_studio", desc: "Accessible validated inputs, OKLCH/HSV perceptual color picker, scrubbers and tag combobox.", code: "form.set_value(field_id, val)\nlet ok = form.validate_all()" },
    { name: "bm_overlay", cat: "Layout & Chrome", pure: true, verify: false, wasmKb: 19.2, studio: "web_overlay_studio", desc: "Cascading context menus, collision-aware popovers, focus-trapped modals and hover tooltips.", code: "overlay.open_modal(dialog_id, anchor)\noverlay.dismiss_top()" },
    { name: "bm_timeline", cat: "Layout & Chrome", pure: true, verify: false, wasmKb: 19.6, studio: "web_timeline_studio", desc: "Multi-track keyframe sequencer, playhead scrubbing and cubic Bezier easing curves.", code: "tl.scrub_to(time_s)\nlet v = tl.eval_track(track_id, time_s)" },
    { name: "bm_devtools", cat: "Layout & Chrome", pure: true, verify: false, wasmKb: 23.0, studio: "web_devtools_studio", desc: "Cmd+Shift+I UI inspector: box-model overlay, WCAG audit, FocusTree visualizer and 120-frame waterfall.", code: "dt.inspect_at(px, py)\nlet issues = dt.audit_wcag()" },
    { name: "bm_tree", cat: "Layout & Chrome", pure: true, verify: true, wasmKb: 18.8, studio: "web_tree_studio", desc: "100,000-node virtualized outliner and file explorer with ancestor fuzzy filter and cycle-safe DnD.", code: "tree.set_filter(query)\ntree.move_node(src_id, dst_id, bm_tree.DropPos.Inside)" },
    { name: "bm_toast_sheet", cat: "Layout & Chrome", pure: true, verify: false, wasmKb: 17.6, studio: "web_toast_studio", desc: "Physics-stacked swipe-to-dismiss toasts, CancelToken task queue and 4-edge snap-detent sheets.", code: "let g = ToastGuard.push(code, 3000u32)\nsheet.snap_to(bm_toast_sheet.Detent.Half)" },
    { name: "bm_ime_input", cat: "Layout & Chrome", pure: true, verify: true, wasmKb: null, studio: null, desc: "IME composition state machine, dead keys, multi-touch gestures and chorded keymap trie (27.3 ns lookup).", code: "ime.commit_preedit(text)\nlet cmd = keymap.match_chord(events)" },
    { name: "bm_clipboard_dnd", cat: "Layout & Chrome", pure: true, verify: true, wasmKb: null, studio: null, desc: "Typed MIME clipboard (ClipboardService + layers), spring drag ghosts and linear DragSessionGuard.", code: "let g = DragSessionGuard.begin(mime_mask, src_id)\nDragSessionGuard.finish(move g, target_id)" },
    { name: "bm_multiwindow", cat: "Layout & Chrome", pure: false, verify: true, wasmKb: null, studio: null, desc: "DPI-aware multi-monitor topology, ProMotion pacing, tear-off dock panes and FNV-1a session restore.", code: "let win = mgr.tear_off_pane(pane_id, display_id)\nmgr.redock_window(win, target_leaf)" },

    { name: "bm_effects", cat: "Blood-Native", pure: true, verify: false, wasmKb: 16.5, studio: "web_effects_studio", desc: "UI service + composable layer/bundle context, linear compile-time safety guards and scoped Arena helpers.", code: "provide { bm_effects.ThemeService.Obsidian, bm_effects.ThemeService.WithReducedMotion(true) } {\n    bm_effects.check_theme_contrast()?\n}" },
    { name: "bm_verify", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Formal property fuzzing, Model state-machine exploration, conform checks and verify.breaks mutations.", code: "verify.property(seed: 1001u64, trials: 400u64, name: \"check\") { mut t => true }" },
    { name: "bm_parallel", cat: "Blood-Native", pure: true, verify: false, wasmKb: null, studio: null, desc: "SoA columnar arenas, portable SIMD f32x4 hit-test/luma, structured concurrency and SimClock replay.", code: "let hits = bm_parallel.simd_hit_test_batch(rects, count, px, py)" },
    { name: "bm_signals", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Glitch-free depth-bucketed reactive DAG with zero-alloc flush and linear SubscriptionGuard.", code: "let sub = graph.subscribe(derived_id)\ngraph.flush()" },
    { name: "bm_anim", cat: "Blood-Native", pure: true, verify: false, wasmKb: null, studio: null, desc: "Interruptible SoA SIMD f32x4 critically-damped springs, FLIP rect morphs and WithReducedMotion snap.", code: "bm_anim.step_springs_simd(pool, dt_s, reduced_motion)" },
    { name: "bm_a11y", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "ARIA semantic accessibility tree (28 roles), roving tabindex, live-region linear guard and C11 header.", code: "let g = bm_a11y.LiveRegionGuard.announce(code, bm_effects.Politeness.Polite)" },
    { name: "bm_crdt_text", cat: "Blood-Native", pure: true, verify: true, wasmKb: 23.4, studio: "web_collab_studio", desc: "RGA collaborative text and LWW-register map CRDT with causal buffering and 200-trial SEC proofs (7.79 us merge).", code: "let delta = peer_a.export_delta_since(peer_b.clock)\npeer_b.apply_delta(delta)" },
    { name: "bm_state_persist", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Local-first CBOR snapshot and framed WAL recovery engine with branching HistoryTree and migrations.", code: "let wal = store.append_wal(frame)\nlet snap = store.recover_latest()" },
    { name: "bm_query", cat: "Blood-Native", pure: false, verify: false, wasmKb: null, studio: null, desc: "Reactive async data-fetching and SWR cache engine with tag invalidation and optimistic UndoTxGuard.", code: "let res = client.fetch_swr(key, stale_ms)\nclient.invalidate_tag(tag_id)" },
    { name: "bm_perf_lab", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Automated regression and quality gate suite: WASM 0-import audit, budgets, SIMD RMSE/PSNR and coverage.", code: "let rep = bm_perf_lab.audit_wasm_bytes(bytes, bm_perf_lab.WasmTier.Standard)\nlet cov = bm_perf_lab.check_storybook_coverage(reg, bm_perf_lab.CoveragePolicy.defaults())" },
    { name: "bm_magic_motion", cat: "Blood-Native", pure: true, verify: true, wasmKb: 26.0, studio: "web_magic_page", desc: "Magic Page motion: CRT Boot, Arm wavefront w/ mid-flight reversal, FlingDeck, FocusBracket and .cues CueSheet.", code: "arm.press(now, cx, cy)\nlet f = arm.sample(now, rect)" },
    { name: "bm_magic_instruments", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Magic Page instruments: RingInstrument, TrackPlot, Iris, 2,000-dot SIMD Swarm, Skein, Reticle, WireRoute and Alarm.", code: "swarm.step_simd(dt_s)\nlet fit = reticle_fit_clear(target, obstacles)" },
    { name: "bm_magic_looks", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Magic Page looks: dual Skins, FanDial, Bone/Halftone dot screens, DotType/SliceCut, LayerTilt, MacroCam and RiseChart.", code: "let dots = halftone_grid(rect, angle_rad)\nlet p = macro_cam.project(x, y)" },
    { name: "bm_magic_map", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Meridian Island heightfield/bathymetry, Isolines, LabelDodger, Zones, A* Route, Footprint, HexSplit and FeedWall.", code: "let path = find_route(grid, zones, src, dst)\nhex_split.toggle(now)" },
    { name: "bm_magic_world", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Strict world.toml schema, obsidian_bench and foundry_bay worlds, room_fit, 4-page 1440x900 layout and MockFeed.", code: "let w = load_world_toml(src)?\nlet pages = default_pages(w)" },
    { name: "bm_cinema_core", cat: "Blood-Native", pure: true, verify: true, wasmKb: 27.0, studio: "web_cinema_studio", desc: "Frame-exact video timeline over native timeline+motion: rational fps, Timecode, BeatGrid, RenderSessionGuard and SRT/VTT.", code: "let plan = eval_composition_frame(comp, frame)\nlet srt = export_composition_srt(comp)" },
    { name: "bm_motion_script", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Agent-writable shot choreography TOML DSL: CameraMove rigs, pre-render WCAG/safe-area diagnostics and frame eval (173 ns).", code: "let script = parse_shot_script_toml(src)?\nlet report = validate_script(script)" },
    { name: "bm_scene_dsl", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Procedural 3D modeling, 3-point LightRig, MeshSoA primitives, audit_scene_frame self-checks and MSL_CINEMA_3D_LIB.", code: "let scene = parse_scene_dsl_toml(src)?\nlet audit = audit_scene_frame(scene, cam)" },
    { name: "bm_pathtrace", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Progressive Monte Carlo PBR path tracer: 8-bin SAH BVH SoA, GGX/Dielectric, Owen-Halton, ACES & MSL_PATHTRACE_LIB.", code: "let hit = intersect_bvh(bvh, tris, ray)\nlet rgb = render_pixel_sample(scene, cam, px, py, w, h, spp, 8)" },
    { name: "bm_tokens", cat: "Core", pure: true, verify: true, wasmKb: null, studio: null, desc: "Un-driftable semantic design-token graph: OKLCH 11-step ramps, cycle-safe aliases, WCAG+APCA & 4-target codegen.", code: "let spec = parse_token_spec_toml(src)?\nlet wgsl = emit_wgsl_uniforms(spec)" },
    { name: "bm_plot", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "Scientific plot engine: Wilkinson ticks, 5 colormaps, KDE violin, BoxStats, RK4 streamlines, contours, Sankey & SVG.", code: "let ticks = nice_ticks_linear(lo, hi, 6)\nlet svg = export_svg(dl, 800.0, 500.0)" },
    { name: "bm_fluid_fx", cat: "Blood-Native", pure: true, verify: true, wasmKb: 20.3, studio: "web_fluid_sdf", desc: "2D/2.5D Eulerian Stable Fluids: advection, curl-noise, vorticity confinement, Jacobi pressure & MSL_FLUID_LIB.", code: "step_fluid(mut grid, cfg, dt_s)\nlet d = max_abs_divergence(grid)" },
    { name: "bm_sdf3d", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "CSG 3D SDF modeling & raymarcher: gyroid, smooth CSG, domain warps, tetra normals, soft shadow, 5-tap AO & SSS.", code: "let hit = raymarch_sdf(scene, ro, rd, 96u32)\nlet n = calc_normal_tetra(scene, hit.pos)" },
    { name: "bm_layout_grid", cat: "Layout & Chrome", pure: true, verify: true, wasmKb: null, studio: null, desc: "2D CSS-Grid track solver: fr/minmax/auto-fill/auto-fit, named areas, sparse/dense pack, subgrid, RTL & hit_test.", code: "let layout = solve_grid(container, items, w, h)\nlet hit = hit_test(layout, px, py)" },
    { name: "bm_docgen", cat: "Core", pure: true, verify: true, wasmKb: null, studio: null, desc: "Zero-dependency Blood API doc extractor & zero-CDN HTML/Markdown/JSON emitter with XSS-safe escape_html.", code: "let doc = parse_module_docs(\"m\", src)\nlet html = emit_html_page(doc, idx)" },
    { name: "bm_materials", cat: "Blood-Native", pure: true, verify: true, wasmKb: 24.0, studio: "web_vfx_icons", desc: "Seamless procedural PBR texture synthesis: 7 tileable sets, wrapping Sobel normal/AO, height blend & MSL_MATERIALS_LIB.", code: "let set = gen_brushed_metal(64u32, 42u64)\nlet err = measure_pbr_seam_error(set)" },
    { name: "bm_particles_gpu", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "SoA+SIMD particle, curl-turbulence & ribbon-trail VFX engine (1.96x SIMD speedup) + MSL_PARTICLES_LIB.", code: "step_particles_simd(mut pool, dt_s)\nlet strip = trail.build_strip(cam_pos)" },
    { name: "bm_gestures", cat: "Layout & Chrome", pure: true, verify: true, wasmKb: null, studio: null, desc: "Multi-pointer gesture recognizer, Theil-Sen/Tukey VelocityTracker, iOS rubber-band overscroll & snap springs.", code: "let off = rubber_band_offset(d, 400.0)\nlet end = project_momentum_end(p, v, 0.998)" },
    { name: "bm_icon_pack", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "Pure-Blood SVG path parser, 48 crisp 24x24 stroke icons, escaped SVG/WGSL exporters & analytical R8 SDF raster.", code: "let icon = parse_icon(IconId.Globe)\nlet r8 = rasterize_icon_aa(icon, 24u32, 2.0)" },
    { name: "bm_ui_driver", cat: "Core", pure: true, verify: true, wasmKb: 15.6, studio: "web_agent_driver", desc: "AI-native app control & introspection: @eN refs, compact LLM snapshot, NDJSON/JSON-RPC cmds, replay trace & MCP manifest.", code: "let compact = format_snapshot_compact(snap)\nlet mcp = emit_mcp_tools_json(\"app\", acts)" },
    { name: "bm_synth_dsp", cat: "Blood-Native", pure: true, verify: true, wasmKb: 20.5, studio: "web_synth_rig", desc: "Polyphonic modular synth, ZDF SVF, ping-pong delay, FDN-4 reverb, radix-2 FFT spectrum & WAV PCM16 encoder.", code: "let db = fft_magnitude_db_spectrum(buf)\nlet wav = encode_wav_pcm16(l, r, 48000u32)" },
    { name: "bm_postfx", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "HDR post-FX: dual-Kawase bloom, ACES/AgX/Khronos PBR Neutral, tetrahedral 3D LUT, grading & MSL_POSTFX_LIB.", code: "let out = process_frame_postfx(hdr, cfg)\nlet c = sample_lut3d_tetra(lut, rgb)" },
    { name: "bm_rig_ik", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Skeletal FK, pole-vector 2-bone IK, cone-limited FABRIK chain IK, SpringChain & procedural biped gait.", code: "solve_fabrik(mut chain, target, 24u32)\nlet fk = solve_fk(skel, pose)" },
    { name: "bm_lsystem", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "Stochastic/parametric 3D L-System rewrite & 3D turtle emitting MeshSoA branches + LeafCloud (5 presets).", code: "let (mesh, leaves) = generate_lsystem(preset, 42u64)" },
    { name: "bm_xpbd", cat: "Blood-Native", pure: true, verify: true, wasmKb: 20.2, studio: "web_xpbd_motion", desc: "XPBD 2D/3D cloth, rope & soft-body solver: exact alpha/dt2 compliance, bend, pins, sphere/floor colliders & normals.", code: "step_xpbd(mut world, dt_s, 3u32)\ncompute_cloth_normals(mut world)" },
    { name: "bm_motion_machine", cat: "Layout & Chrome", pure: true, verify: true, wasmKb: null, studio: null, desc: "Rive-style interactive animation state machine: Bool/Number/Trigger, crossfades, 1D blend tree & snapshot_json().", code: "mm.fire_trigger(\"alert\")\nmm.step(dt_s)" },
    { name: "bm_spatial_audio", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Binaural 3D spatial audio: Woodworth ITD/ILD HRTF, distance rolloff, Doppler, 6-wall reflections & occlusion LPF.", code: "let hrtf = compute_hrtf(listener, src)\nmix_spatial_block(mut voice, inp, out_l, out_r)" },
    { name: "bm_reaction_fx", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "GPU Gray-Scott reaction-diffusion, CA & Voronoi growth: 6 presets, DarkAeroAbyssal palette & MSL_REACTION_LIB.", code: "step_gray_scott(mut grid, preset, dt)\nrender_palette_rgba8(grid, pal)" },
    { name: "bm_voxel_gi", cat: "Blood-Native", pure: true, verify: true, wasmKb: 21.9, studio: "web_avatar_voxel", desc: "3D Amanatides-Woo DDA voxel raycaster, greedy quad mesher (3.71x reduction), 6-cone GI & MSL_VOXEL_GI_LIB.", code: "let hit = raycast_voxel_dda(chunk, ro, rd, 64)\nlet mesh = build_greedy_mesh(chunk)" },
    { name: "bm_avatar_director", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "52-channel ARKit blendshape, viseme coarticulation, saccadic gaze solver & JSON expression director.", code: "let _ = director.apply_expression_json(msg)\ndirector.step(dt_s)" },
    { name: "bm_shader_graph", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "Visual DAG PBR/VFX shader node-graph compiler over pkg/graph: cycle/type checks & deterministic WGSL/MSL.", code: "let msl = compile_msl(g)?\nlet wgsl = compile_wgsl(g)?" },
    { name: "bm_driver_suite", cat: "Core", pure: true, verify: true, wasmKb: null, studio: null, desc: "AI-driven E2E scenario runner, flaky-hash detector, escaped JUnit XML/Markdown reports & MCP bundler.", code: "let rep = run_suite_with_hashes(suite, runs)\nlet xml = emit_junit_xml(rep)" },
    { name: "bm_water_fft", cat: "Blood-Native", pure: true, verify: true, wasmKb: 17.1, studio: "web_ocean_vol", desc: "Tessendorf Phillips/JONSWAP FFT ocean heightfield (SIMD f32x4), Jacobian foam, Fresnel & MSL_WATER_LIB.", code: "let field = build_field_at_time(spec, t_s)\nlet c = shade_ocean_surface(s, sun)" },
    { name: "bm_mesh_ops", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "Procedural TriMesh/QuadMesh ops: Loop/Catmull-Clark subdiv, Taubin smooth, QEM decimate & Euler check.", code: "let sub = subdivide_loop(arch)\nlet dec = decimate_cluster_qem(sub, 0.35)" },
    { name: "bm_volumetrics", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Beer-Lambert transmittance, dual-lobe HG phase, twilight clouds, god-rays, IGN dither & MSL_VOLUMETRICS_LIB.", code: "let (t, rgb, od, d) = march_volume_ray(ro, rd, 260.0, 24, atmo, px, py, frame)" },
    { name: "bm_mcp_server", cat: "Core", pure: true, verify: true, wasmKb: null, studio: null, desc: "Pure-Blood MCP 2024-11-05 JSON-RPC 2.0 server: fuzz-safe parser, capability/URI guards & framing.", code: "let out = server.dispatch_line(line)\nlet notif = build_progress_notification_json(tok, i, n, true, msg)" },
    { name: "bm_bvh_accel", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "8-bucket binned SAH binary BVH, slab ray-AABB, Moller-Trumbore hit, shadow any-hit & dynamic refit.", code: "let tree = BvhTree.build(tris)\nlet hit = tree.raycast_closest(ro, rd, t_max)" },
    { name: "bm_terrain_erosion", cat: "Blood-Native", pure: true, verify: true, wasmKb: 23.7, studio: "web_terrain_audio", desc: "Hydraulic droplet & thermal talus erosion, slope/flow/biome splats & MSL_TERRAIN_LIB triplanar shader.", code: "let stats = erode_hydraulic(mut hf, cfg)\nlet maps = compute_terrain_maps(hf, 12.2, 3.2)" },
    { name: "bm_audio_graph", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Modular DSP audio graph over pkg/graph: cycle check, toposort, zero-alloc block mix & soft limiter.", code: "let mut g = compile_graph(ambient_pad_graph(), 48000.0)?\nlet m = g.process_block(out_l, out_r)" },
    { name: "bm_layout_flex", cat: "Layout & Chrome", pure: true, verify: true, wasmKb: null, studio: null, desc: "Full CSS Flexbox solver: row/col/reverse, multi-line wrap, justify/align, gap, min/max & margin.", code: "let res = solve_flex(container, items)\nlet r0 = res.rects[0]" },
    { name: "bm_csg_solid", cat: "Blood-Native", pure: true, verify: true, wasmKb: 27.1, studio: "web_csg_nav", desc: "BSP-tree CSG solid booleans (union/subtract/intersect/invert), depth cap, triangulation & signed volume.", code: "let out = csg_subtract(box_s, cyl_s)\nlet tris = triangulate_solid(out)" },
    { name: "bm_navmesh", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Convex polygon NavMesh, portal linking, obstacle inflation, A* corridor & Simple Stupid Funnel smoothing.", code: "let path = mesh.find_path(start, goal)\nlet len = path.length" },
    { name: "bm_svg_dom", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "Fuzz-safe SVG path (M/L/H/V/C/Q/Z) & DOM parser/serializer, Mat2D transform stack & Bezier flattening.", code: "let doc = parse_svg_doc(xml)?\nlet polys = flatten_doc_polylines(doc, 0.25)" },
    { name: "bm_color_lut", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "3D/1D cinema color grading LUT: .cube parser/writer, trilinear/tetrahedral, ASC CDL & MSL_COLOR_LUT_LIB.", code: "let lut = dark_aero_abyssal_lut(17)\nlet c = lut.sample_tetrahedral(rgb)" },
    { name: "bm_sky_atmos", cat: "Blood-Native", pure: true, verify: true, wasmKb: 26.8, studio: "web_atmos_cmd", desc: "Physical Rayleigh + Mie + Ozone sky scattering, transmittance LUT, sun disk, aerial fog & MSL_SKY_ATMOS_LIB.", code: "let sky = twilight_dark_aero_sky()\nlet c = integrate_sky_luminance(sky, dir)" },
    { name: "bm_decals", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "3D OBB decal projector: normal-angle fade, edge feather, atlas UV remap, priority batch & MSL_DECALS_LIB.", code: "let s = project_decal_point(decal, pos, n)\nlet out = batch.evaluate(pos, n, base)" },
    { name: "bm_command_palette", cat: "Layout & Chrome", pure: true, verify: true, wasmKb: null, studio: null, desc: "Optimal DP fuzzy matcher, 2-stroke keybinding chord parser, MRU ranker & escaped JSON snapshot.", code: "let hits = palette.query(\"sp\", \"\", 10)\nlet chord = parse_key_chord(\"Cmd+K Cmd+S\")?" },
    { name: "bm_undo_tree", cat: "Core", pure: true, verify: true, wasmKb: null, studio: null, desc: "Branching non-linear undo/redo DAG tree: coalescing, checkpoints, diff_transition & bounded pruning.", code: "let diff = tree.diff_transition(6u32, 11u32)\nlet json = tree.snapshot_json()" },
    { name: "bm_camera_rig", cat: "Blood-Native", pure: true, verify: true, wasmKb: 24.0, studio: "web_cine_lod", desc: "Orbit/fly/follow camera rig, Catmull-Rom rail, trauma2 shake, view-proj & 6-plane frustum culling.", code: "let p = rail.sample_position(u)\nlet vis = frustum.intersects_sphere(c, r)" },
    { name: "bm_lod_mesh", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Deterministic vertex-weld LOD chain, screen-space error, hysteresis deadband, geomorph & batch cull.", code: "let chain = build_lod_chain(base, 4, 0.25)\nlet sel = select_lod_hysteresis(chain, prev, d, fov, h, 14.0, 0.25)" },
    { name: "bm_color_harmony", cat: "Layout & Chrome", pure: true, verify: true, wasmKb: null, studio: null, desc: "OKLCH/Oklab perceptual harmonies, WCAG/APCA contrast auto-fixer, Machado CVD sim & tonal ramps.", code: "let fg = ensure_wcag_contrast(c, bg, 4.5)\nlet p = simulate_cvd(fg, CvdMode.Protanopia)" },
    { name: "bm_task_graph", cat: "Core", pure: true, verify: true, wasmKb: null, studio: null, desc: "Deterministic N-worker DAG scheduler over pkg/graph: CPM slack, waves & Chrome Trace JSON export.", code: "let sched = compile_schedule(tg, 4u32, 16667u64)?\nlet json = emit_chrome_trace_json(sched)" },
    { name: "bm_spline_mesh", cat: "Blood-Native", pure: true, verify: true, wasmKb: 25.6, studio: "web_strand_hsm", desc: "3D Bezier/Catmull-Rom splines, arc-length LUT, Bishop vs Frenet frames & swept tube/ribbon/profile extrusion.", code: "let frames = compute_bishop_frames(sp, 48)\nlet mesh = extrude_tube(frames, 0.2, 16, true)" },
    { name: "bm_cloth_hair", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "XPBD hair/strand solver, curl wind, sphere/capsule collision, ribbon mesh & Kajiya-Kay/Marschner MSL_HAIR_LIB.", code: "step_hair_sim(mut strands, col, cfg, t, dt)\nlet ribbons = build_hair_ribbons(strands, cam)" },
    { name: "bm_table_pivot", cat: "Data & Canvas", pure: true, verify: true, wasmKb: null, studio: null, desc: "RFC 4180 CSV/TSV parser, multi-key pivot table (sum/mean/min/max/p50/p95/distinct), stable sort & slice.", code: "let df = parse_delimited(csv, DelimitedOptions.csv())?\nlet pv = pivot(df, [0], aggs)" },
    { name: "bm_state_machine", cat: "Core", pure: true, verify: true, wasmKb: null, studio: null, desc: "Hierarchical statecharts (HSM): nested substates, LCA exit/entry, shallow history, deferral & Mermaid v2.", code: "let res = inst.send_event(\"pause\")\nlet mmd = export_mermaid(graph)" },

    { name: "bm_font", cat: "Portability & FFI", pure: true, verify: false, wasmKb: null, studio: null, desc: "Zero-CoreText pure-Blood TrueType/WOFF2 loader, shaper, analytic Bezier R8 rasterizer and shelf atlas.", code: "let atlas = bm_font.FontAtlas.new(1024u32, 1024u32)\nlet _ = atlas.rasterize_glyph(gid, 16.0)" },
    { name: "bm_text_shaper", cat: "Portability & FFI", pure: true, verify: true, wasmKb: null, studio: null, desc: "UTF-8 grapheme cluster segmenter, UAX #14 line breaker, kerning/ligatures and LRU shelf glyph atlas.", code: "let lines = shaper.layout_text(text, max_w)\nlet g = atlas.lookup(key)" },
    { name: "bm_optics", cat: "Portability & FFI", pure: false, verify: false, wasmKb: 20.8, studio: "web_optics_glass", desc: "Single-source WGSL physical edge-refraction, Snell chromatic dispersion and Fresnel liquid glass via bnaga.", code: "optics.dispatch_frame(surface, params)" },
    { name: "bm_wgsl", cat: "Portability & FFI", pure: false, verify: false, wasmKb: null, studio: null, desc: "4-shader single-source WGSL core primitive pipeline compiled to Metal MSL, Vulkan SPIR-V, DX12 HLSL and WGSL.", code: "let out = bnaga.compile(wgsl_src, target)" },
    { name: "bm_wgsl_suite", cat: "Portability & FFI", pure: false, verify: false, wasmKb: null, studio: null, desc: "5-shader WGSL suite: dock_pane, form_control, overlay_surface, timeline_track and devtools_overlay.", code: "let lib = bm_wgsl_suite.compile_all(target)" },
    { name: "bm_cabi", cat: "Portability & FFI", pure: false, verify: false, wasmKb: null, studio: null, desc: "MIT C-ABI v2 host bridge (libbm_cabi.dylib, include/bm_gpui.h) with 10 live Metal widgets and IOSurfaceRef.", code: "bm_surface_iosurface_info(surf, &info)\nbm_surface_render(surf, dt_s)" },
    { name: "bm_platform_gpu", cat: "Portability & FFI", pure: true, verify: true, wasmKb: null, studio: null, desc: "Cross-platform GPU backend contract and 4-target validator over SPIR-V, HLSL, MSL and WGSL + C11 vtable.", code: "let ok = bm_platform_gpu.validate_spirv(bytes)\nlet grid = bm_platform_gpu.plan_dispatch_grid(w, h, 8u32, 8u32)" },
    { name: "bm_render_graph", cat: "Portability & FFI", pure: true, verify: true, wasmKb: null, studio: null, desc: "Declarative frame render-graph compiler with RAW/WAW/WAR barriers, dead-pass cull and linear PassEncoderGuard.", code: "let plan = graph.compile()\nlet g = PassEncoderGuard.begin(pass_id, step, kind, t0, barriers)" },
    { name: "bm_atlas_pack", cat: "Portability & FFI", pure: true, verify: true, wasmKb: null, studio: null, desc: "Multi-page GPU texture and 33-icon SDF atlas manager with Skyline/Guillotine packing and linear AtlasPageGuard.", code: "let slot = pool.insert(key, w, h)\nlet g = pool.begin_page_upload(slot.page)" },
    { name: "bm_plugin_wasm", cat: "Portability & FFI", pure: true, verify: true, wasmKb: null, studio: null, desc: "Capability-gated WASM plugin host ABI with fuel budgets, trap quarantine and linear WasmInvokeGuard.", code: "let g = WasmInvokeGuard.enter(mut host, plugin_id, fuel, req_cap)\nlet res = g.finish(mut host)" }
  ];

  const ALL_STUDIOS = [
    { slug: "web_agent_driver", title: "Agent Driver Studio", pkg: "bm_ui_driver", desc: "AI-native @eN control console, NDJSON protocol, MCP tools & Dark Aero studio." },
    { slug: "web_atmos_cmd", title: "Atmos & Cmd Studio", pkg: "bm_sky_atmos", desc: "Dark Aero Rayleigh/Mie sky, 3D OBB decals, fuzzy command palette & branching undo DAG." },
    { slug: "web_avatar_voxel", title: "Avatar & Voxel GI Studio", pkg: "bm_voxel_gi", desc: "Dark Aero 3D DDA voxel room, gaze/viseme avatar, shader graph sphere & window.__bloodmagic." },
    { slug: "web_canvas_pro", title: "Canvas Pro", pkg: "bm_canvas_pro", desc: "Infinite pan/zoom spatial canvas with SIMD frustum culling." },
    { slug: "web_chart_studio", title: "Chart Studio", pkg: "bm_charts", desc: "4-pane EMA splines, OHLCV candles, bars and heatmap." },
    { slug: "web_cinema_studio", title: "Cinema Studio", pkg: "bm_cinema_core", desc: "5-shot PBR/wireframe cinema rig, BeatGrid, SRT, Cornell path tracer & OKLCH audit." },
    { slug: "web_cine_lod", title: "Cine & LOD Studio", pkg: "bm_camera_rig", desc: "Dark Aero Catmull-Rom camera rail, LOD hysteresis, OKLCH harmony/CVD & DAG task Gantt." },
    { slug: "web_code_canvas", title: "Code Canvas", pkg: "bm_richtext", desc: "100K-line virtualized editor with 11-kind tokenizer." },
    { slug: "web_collab_studio", title: "Collab Studio", pkg: "bm_crdt_text", desc: "Offline-first 2-peer RGA collaborative text & LWW whiteboard." },
    { slug: "web_csg_nav", title: "CSG & NavMesh Studio", pkg: "bm_csg_solid", desc: "Dark Aero CSG booleans, NavMesh A*+Funnel, SVG flattener & 3D LUT color grading." },
    { slug: "web_datagrid_studio", title: "DataGrid Studio", pkg: "bm_table", desc: "100K-row sortable, filterable virtualized grid." },
    { slug: "web_devtools_studio", title: "DevTools Studio", pkg: "bm_devtools", desc: "Box-model inspector, WCAG audit and GPU waterfall." },
    { slug: "web_dock_studio", title: "Dock Studio", pkg: "bm_dock", desc: "Binary split-tree docking window manager." },
    { slug: "web_effects_studio", title: "Effects Studio", pkg: "bm_effects", desc: "Interactive service/layer/bundle middleware playground." },
    { slug: "web_fluid_sdf", title: "Fluid + SDF Studio", pkg: "bm_fluid_fx", desc: "2D Navier-Stokes Stable Fluids, CSG 3D SDF raymarcher & 2D CSS-Grid auto-fit/dense/RTL solver." },
    { slug: "web_form_studio", title: "Form Studio", pkg: "bm_forms", desc: "Validated controls, OKLCH picker and tag combobox." },
    { slug: "web_kinetic_board", title: "Kinetic Board", pkg: "bm_splitflap", desc: "144-drum Solari split-flap, VFD and Nixie showcase." },
    { slug: "web_lidar_scan", title: "LIDAR Scan", pkg: "bm_lidar", desc: "Spatial point-cloud and depth scan showcase." },
    { slug: "web_magic_page", title: "Magic Page", pkg: "bm_magic_motion", desc: "4-page kinetic console: ARM wavefront, Swarm, Meridian Island & HALFTONE FanDial." },
    { slug: "web_map_studio", title: "Map Atlas Studio", pkg: "bm_map_tiles", desc: "5-domain cartographic engine: Topo/Contours, Normal/Relief, Satellite/NDVI/SAR, 3D Globe/PMTiles & Spiral Galaxy A*." },
    { slug: "web_markdown_studio", title: "Markdown Studio", pkg: "bm_markdown", desc: "Streaming CommonMark/GFM rich-document engine." },
    { slug: "web_nodegraph_studio", title: "NodeGraph Studio", pkg: "bm_nodegraph", desc: "Bezier DAG graph with magnetic port snapping." },
    { slug: "web_ocean_vol", title: "Ocean & Volumetric Studio", pkg: "bm_water_fft", desc: "Dark Aero FFT storm ocean, twilight god-rays, subdivided sculptural arch & MCP 2024-11-05 console." },
    { slug: "web_optics_glass", title: "Optics Glass", pkg: "bm_optics", desc: "WGSL liquid glass refraction and Fresnel dispersion." },
    { slug: "web_overlay_studio", title: "Overlay Studio", pkg: "bm_overlay", desc: "Menus, popovers, focus-trapped modals and tooltips." },
    { slug: "web_patch_bay", title: "Patch Bay", pkg: "bm_patchbay", desc: "Modular analog patch-cable routing showcase." },
    { slug: "web_prism_canvas", title: "Prism Canvas", pkg: "bm_canvas_pro", desc: "Flagship 10-library spatial workspace (0.42 ms GPU)." },
    { slug: "web_signature_showcase", title: "Signature Showcase", pkg: "bm_app", desc: "Unified multi-primitive BloodMagic showcase." },
    { slug: "web_strand_hsm", title: "Strand & HSM Studio", pkg: "bm_spline_mesh", desc: "Dark Aero Bishop spline sweeper, XPBD hair strands, CSV pivot lab & hierarchical statechart." },
    { slug: "web_synth_rig", title: "Synth & Rig Studio", pkg: "bm_synth_dsp", desc: "Dark Aero FABRIK IK puppet, PolyBLEP/FFT synth & 3D L-System growth with window.__bloodmagic." },
    { slug: "web_terrain_audio", title: "Terrain & Audio Studio", pkg: "bm_terrain_erosion", desc: "Dark Aero hydraulic/thermal terrain erosion, SAH BVH raycast, modular audio DAG & Flexbox solver." },
    { slug: "web_timeline_studio", title: "Timeline Studio", pkg: "bm_timeline", desc: "Multi-track keyframe sequencer and easing curves." },
    { slug: "web_toast_studio", title: "Toast & Sheet Studio", pkg: "bm_toast_sheet", desc: "Physics toasts and 4-edge snap-detent drawers." },
    { slug: "web_tree_studio", title: "Tree Studio", pkg: "bm_tree", desc: "100K-node outliner with fuzzy filter and DnD." },
    { slug: "web_vector_studio", title: "Vector Studio", pkg: "bm_vector", desc: "Earcut polygon triangulation, gradients and icons." },
    { slug: "web_vfx_icons", title: "Materials & VFX Studio", pkg: "bm_materials", desc: "Procedural PBR materials, GPU particle/ribbon swarm, rubber-band spring lab & analytical SDF vector icons." },
    { slug: "web_xpbd_motion", title: "Physics & Motion Studio", pkg: "bm_xpbd", desc: "Dark Aero XPBD cloth/collider, Motion FSM, Gray-Scott reaction-diffusion & window.__bloodmagic." }
  ];

  const state = {
    theme: "DarkAero",
    reducedMotion: false,
    minContrast: 450,
    cat: "All",
    query: "",
    selected: "bm_theme",
    view: "preview"
  };

  const el = (id) => document.getElementById(id);

  function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function srgbToLinear(c) {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function contrastRatio(hexA, hexB) {
    const [r1, g1, b1] = hexToRgb(hexA);
    const [r2, g2, b2] = hexToRgb(hexB);
    const l1 = 0.2126 * srgbToLinear(r1) + 0.7152 * srgbToLinear(g1) + 0.0722 * srgbToLinear(b1);
    const l2 = 0.2126 * srgbToLinear(r2) + 0.7152 * srgbToLinear(g2) + 0.0722 * srgbToLinear(b2);
    const hi = Math.max(l1, l2);
    const lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }

  function resolvedTheme() {
    const base = THEMES[state.theme];
    const ratio = contrastRatio(base.text, base.bg);
    const escalated = Math.round(ratio * 100) < state.minContrast;
    const tok = escalated ? THEMES.HighContrast : base;
    return {
      requested: state.theme,
      name: escalated ? "HighContrast" : state.theme,
      tok,
      escalated,
      reduced: tok.reduced || state.reducedMotion,
      ratio: contrastRatio(tok.text, tok.bg)
    };
  }

  function provideExpression(res) {
    const parts = [THEMES[state.theme].layer];
    if (state.reducedMotion) parts.push("bm_effects.ThemeService.WithReducedMotion(true)");
    if (state.minContrast > 450) parts.push(`bm_effects.ThemeService.WithMinContrast(${state.minContrast}u32)`);
    return `provide { ${parts.join(", ")} }`;
  }

  function fnv1aHex(bytes) {
    let h = 0xcbf29ce484222325n;
    const prime = 0x100000001b3n;
    const mask = 0xffffffffffffffffn;
    for (let i = 0; i < bytes.length; i++) {
      h = ((h ^ BigInt(bytes[i])) * prime) & mask;
    }
    return "0x" + h.toString(16).padStart(16, "0");
  }

  function renderSwatchBuffer(ctx, themeName) {
    const t = THEMES[themeName];
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = t.surface;
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = t.elevated;
    ctx.fillRect(16, 16, w - 32, 22);
    ctx.fillStyle = t.accent;
    ctx.fillRect(16, 46, 56, 34);
    ctx.fillStyle = t.success;
    ctx.fillRect(78, 56, 28, 24);
    ctx.fillStyle = t.text;
    ctx.fillRect(22, 23, 68, 8);
    ctx.fillStyle = t.muted;
    ctx.fillRect(112, 56, 32, 6);
    ctx.fillRect(112, 68, 22, 6);
    return ctx.getImageData(0, 0, w, h).data;
  }

  function toast(msg) {
    const node = el("toast");
    node.textContent = msg;
    node.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { node.hidden = true; }, 1800);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        toast("Copied to clipboard");
        return;
      }
    } catch (_) {}
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    toast("Copied to clipboard");
  }

  function applyTheme() {
    const res = resolvedTheme();
    const r = document.documentElement.style;
    r.setProperty("--bg", res.tok.bg);
    r.setProperty("--surface", res.tok.surface);
    r.setProperty("--glass", res.tok.glass);
    r.setProperty("--hairline", res.tok.hairline);
    r.setProperty("--bg-glow", res.tok.glow);
    r.setProperty("--focus-ring", res.tok.focusRing);
    r.setProperty("--elevated", res.tok.elevated);
    r.setProperty("--text", res.tok.text);
    r.setProperty("--text-2", res.tok.text2);
    r.setProperty("--muted", res.tok.muted);
    r.setProperty("--border", res.tok.border);
    r.setProperty("--border-strong", res.tok.borderStrong);
    r.setProperty("--accent", res.tok.accent);
    r.setProperty("--accent-hover", res.tok.accentHover);
    r.setProperty("--success", res.tok.success);
    r.setProperty("--warning", res.tok.warning);
    r.setProperty("--danger", res.tok.danger);
    document.body.classList.toggle("reduced-motion", res.reduced);

    document.querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.theme === state.theme);
    });

    const rmBtn = el("btn-reduced-motion");
    rmBtn.setAttribute("aria-pressed", String(state.reducedMotion));

    const badge = el("contrast-badge");
    const tier = res.ratio >= 7 ? "AAA" : res.ratio >= 4.5 ? "AA" : "LOW";
    badge.textContent = `${res.ratio.toFixed(2)}:1 ${tier}`;
    badge.classList.toggle("fail", res.ratio < 4.5);

    el("provide-expr").textContent = provideExpression(res);
    el("escalation-tag").hidden = !res.escalated;
    el("motion-state").textContent = `motion: ${res.reduced ? "0.0" : "1.0"}`;

    renderTokens(res);
    renderStory();
  }

  function renderCategories() {
    const wrap = el("cat-filters");
    wrap.innerHTML = "";
    CATEGORIES.forEach((cat) => {
      const count = cat === "All" ? STORIES.length : STORIES.filter((s) => s.cat === cat).length;
      const btn = document.createElement("button");
      btn.className = "cat-chip" + (state.cat === cat ? " active" : "");
      btn.textContent = `${cat} (${count})`;
      btn.addEventListener("click", () => {
        state.cat = cat;
        renderCategories();
        renderStoryList();
      });
      wrap.appendChild(btn);
    });
  }

  function filteredStories() {
    const q = state.query.trim().toLowerCase();
    return STORIES.filter((s) => {
      if (state.cat !== "All" && s.cat !== state.cat) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q) || s.cat.toLowerCase().includes(q);
    });
  }

  function renderStoryList() {
    const list = el("story-list");
    list.innerHTML = "";
    const items = filteredStories();
    if (items.length === 0) {
      const empty = document.createElement("div");
      empty.style.padding = "12px";
      empty.style.color = "var(--muted)";
      empty.textContent = "No matching primitives.";
      list.appendChild(empty);
      return;
    }
    items.forEach((s) => {
      const btn = document.createElement("button");
      btn.className = "story-item" + (state.selected === s.name ? " active" : "");
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", String(state.selected === s.name));
      const left = document.createElement("span");
      left.textContent = s.name;
      const right = document.createElement("span");
      right.className = "story-item-meta";
      if (s.pure) right.innerHTML += '<span class="dot dot-core" title="caps: [] pure core"></span>';
      if (s.studio) right.innerHTML += '<span class="dot dot-studio" title="Live WASM studio available"></span>';
      btn.append(left, right);
      btn.addEventListener("click", () => {
        state.selected = s.name;
        if (state.view === "studios") setView("preview");
        renderStoryList();
        renderStory();
      });
      list.appendChild(btn);
    });
  }

  function renderTokens(res) {
    const grid = el("swatch-grid");
    const pairs = [
      ["bg_canvas", res.tok.bg], ["bg_surface", res.tok.surface],
      ["bg_elevated", res.tok.elevated], ["text_primary", res.tok.text],
      ["text_muted", res.tok.muted], ["accent", res.tok.accent],
      ["success", res.tok.success], ["warning", res.tok.warning]
    ];
    grid.innerHTML = pairs.map(([k, v]) => `
      <div class="swatch">
        <span class="swatch-chip" style="background:${v}"></span>
        <div>
          <div class="swatch-name">${k}</div>
          <div class="swatch-hex">${v}</div>
        </div>
      </div>
    `).join("");

    el("props-meta").innerHTML = `
      <div>requested: <strong>${res.requested}</strong></div>
      <div>resolved: <strong>${res.name}</strong></div>
      <div>min_contrast: <strong>${(state.minContrast / 100).toFixed(2)}:1</strong></div>
      <div>reduced_motion: <strong>${res.reduced}</strong></div>
    `;
  }

  function buildMiniPreview(story, res) {
    const stage = el("mini-stage");
    stage.innerHTML = "";
    const hashCanvas = document.createElement("canvas");
    hashCanvas.width = 160;
    hashCanvas.height = 96;
    const hctx = hashCanvas.getContext("2d");
    const raw = renderSwatchBuffer(hctx, res.name);
    el("preview-hash").textContent = `FNV-1a: ${fnv1aHex(raw)}`;

    const top = document.createElement("div");
    top.className = "mini-panel";
    if (story.cat === "Data & Canvas") {
      const bars = [28, 46, 39, 64, 82, 55, 74, 91, 49, 68, 79, 60];
      top.innerHTML = `<div class="mini-bars">${bars.map((h, i) => `<div class="mini-bar ${i % 3 === 1 ? "alt" : i % 5 === 0 ? "warn" : ""}" style="height:${h}%"></div>`).join("")}</div>`;
    } else if (story.cat === "Layout & Chrome") {
      top.innerHTML = `<div class="mini-row"><div class="mini-box">Sidebar 290px</div><div class="mini-box" style="flex:2">Active Pane (${story.name})</div><div class="mini-box">Inspector</div></div>`;
    } else if (story.cat === "Blood-Native") {
      top.innerHTML = `<div class="mini-row"><span class="pill pure">caps: []</span><span class="pill verify">linear guards</span><span class="pill cat">${res.reduced ? "motion: 0.0" : "spring: active"}</span></div><p style="margin:10px 0 0;color:var(--text-2);font-family:var(--sans)">Scoped context evaluated cleanly with ${res.ratio.toFixed(2)}:1 contrast on ${res.name}.</p>`;
    } else if (story.cat === "Portability & FFI") {
      top.innerHTML = `<div class="mini-row"><div class="mini-box">MSL 2.4</div><div class="mini-box">SPIR-V</div><div class="mini-box">HLSL 5.1</div><div class="mini-box">WGSL</div></div>`;
    } else {
      top.innerHTML = `<div class="mini-row"><input class="mini-input-demo" value="${story.name} // ${res.name}" readonly aria-label="Sample input" /><button class="mini-btn-demo" type="button" id="mini-pulse-btn">Audit WCAG</button></div>`;
    }
    stage.appendChild(top);

    const foot = document.createElement("div");
    foot.className = "mini-row";
    foot.innerHTML = `<span class="mono-dim">${story.studio ? `Studio: ../${story.studio}/` : "Core / FFI package (no standalone browser studio)"}</span>`;
    stage.appendChild(foot);

    const pulse = document.getElementById("mini-pulse-btn");
    if (pulse) pulse.addEventListener("click", () => toast(`${res.name}: ${res.ratio.toFixed(2)}:1 contrast verified`));
  }

  function renderStory() {
    const story = STORIES.find((s) => s.name === state.selected) || STORIES[0];
    const res = resolvedTheme();
    el("story-title").textContent = story.name;
    el("story-cat").textContent = story.cat;
    el("story-caps").textContent = story.pure ? "caps: []" : "GPU / FFI";
    el("story-verify").hidden = !story.verify;
    const wasm = el("story-wasm");
    if (story.wasmKb) {
      wasm.hidden = false;
      wasm.textContent = `${story.wasmKb.toFixed(1)} KB WASM`;
    } else {
      wasm.hidden = true;
    }
    el("story-desc").textContent = story.desc;

    const openBtn = el("btn-open-studio");
    if (story.studio) {
      openBtn.hidden = false;
      openBtn.href = `../${story.studio}/index.html`;
    } else {
      openBtn.hidden = true;
    }

    el("api-title").textContent = `${story.name} — Blood API`;
    el("api-code").textContent = story.code;
    el("provide-code").textContent = `${provideExpression(res)} {\n    let ratio = bm_effects.check_theme_contrast()?\n    // ${story.name}: contrast >= ${(state.minContrast / 100).toFixed(2)}:1\n    ratio\n}`;

    const iframe = el("studio-iframe");
    const noStudio = el("no-studio");
    const direct = el("studio-direct-link");
    if (story.studio) {
      const targetUrl = `../${story.studio}/index.html`;
      if (state.view === "studio" && iframe.getAttribute("src") !== targetUrl) {
        iframe.setAttribute("src", targetUrl);
      }
      iframe.hidden = false;
      noStudio.hidden = true;
      direct.href = targetUrl;
      direct.hidden = false;
      el("studio-bar-label").textContent = `Embedded live WASM studio: ${targetUrl}`;
      el("tab-studio").textContent = "Live WASM Studio";
    } else {
      iframe.removeAttribute("src");
      iframe.hidden = true;
      noStudio.hidden = false;
      direct.hidden = true;
      el("studio-bar-label").textContent = `No standalone WASM studio for ${story.name}`;
      el("tab-studio").textContent = "Live WASM Studio";
    }

    buildMiniPreview(story, res);
  }

  function setView(view) {
    state.view = view;
    document.querySelectorAll(".tab-btn").forEach((b) => {
      const active = b.dataset.view === view;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".view-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `view-${view}`);
    });
    if (view === "studio") {
      const story = STORIES.find((s) => s.name === state.selected);
      if (story && story.studio) {
        const target = `../${story.studio}/index.html`;
        if (el("studio-iframe").getAttribute("src") !== target) {
          el("studio-iframe").setAttribute("src", target);
        }
      }
    }
    if (view === "diff") runDiff();
  }

  function runDiff() {
    const tA = el("diff-theme-a").value;
    const tB = el("diff-theme-b").value;
    const tol = Math.max(0, Math.min(255, parseInt(el("diff-tol").value, 10) || 0));
    const maxPct = Math.max(0, Math.min(100, parseFloat(el("diff-max-pct").value) || 0));

    const cA = el("diff-canvas-a");
    const cB = el("diff-canvas-b");
    const cOut = el("diff-canvas-out");
    const dA = renderSwatchBuffer(cA.getContext("2d"), tA);
    const dB = renderSwatchBuffer(cB.getContext("2d"), tB);
    const outCtx = cOut.getContext("2d");
    const outImg = outCtx.createImageData(cOut.width, cOut.height);

    let changed = 0;
    let maxDelta = 0;
    const totalPx = cOut.width * cOut.height;
    for (let i = 0; i < dA.length; i += 4) {
      const d = Math.max(
        Math.abs(dA[i] - dB[i]),
        Math.abs(dA[i + 1] - dB[i + 1]),
        Math.abs(dA[i + 2] - dB[i + 2]),
        Math.abs(dA[i + 3] - dB[i + 3])
      );
      if (d > maxDelta) maxDelta = d;
      if (d > tol) {
        changed++;
        outImg.data[i] = Math.min(255, d * 2);
        outImg.data[i + 1] = 60;
        outImg.data[i + 2] = 90;
        outImg.data[i + 3] = 255;
      } else {
        const l = Math.round(dA[i] * 0.25);
        outImg.data[i] = l;
        outImg.data[i + 1] = l;
        outImg.data[i + 2] = l;
        outImg.data[i + 3] = 255;
      }
    }
    outCtx.putImageData(outImg, 0, 0);
    const pct = (changed * 100) / totalPx;
    const pass = pct <= maxPct;

    el("cap-a").textContent = `A: ${tA} (${fnv1aHex(dA).slice(0, 10)}...)`;
    el("cap-b").textContent = `B: ${tB} (${fnv1aHex(dB).slice(0, 10)}...)`;
    el("diff-stats").innerHTML = `
      <div class="diff-stat ${pass ? "pass" : "fail"}">${pass ? "GATE PASS" : "GATE FAIL"}</div>
      <div class="diff-stat">changed: ${changed}/${totalPx} px (${pct.toFixed(2)}%)</div>
      <div class="diff-stat">max_channel_delta: ${maxDelta}</div>
      <div class="diff-stat">tol: ${tol} &middot; limit: ${maxPct.toFixed(2)}%</div>
    `;
  }

  function renderStudiosGrid() {
    const grid = el("studios-grid");
    grid.innerHTML = ALL_STUDIOS.map((s) => `
      <article class="studio-card">
        <div class="studio-card-title">${s.title}</div>
        <div class="studio-card-pkg">${s.pkg} &middot; ../${s.slug}/</div>
        <div class="studio-card-desc">${s.desc}</div>
        <div class="studio-card-actions">
          <button class="ghost-btn" data-embed="${s.slug}" data-pkg="${s.pkg}">Preview</button>
          <a class="primary-btn" href="../${s.slug}/index.html" target="_blank" rel="noopener noreferrer">Launch &#8599;</a>
        </div>
      </article>
    `).join("");

    grid.querySelectorAll("[data-embed]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.dataset.embed;
        const pkg = btn.dataset.pkg;
        const match = STORIES.find((st) => st.name === pkg);
        if (match) state.selected = match.name;
        renderStoryList();
        renderStory();
        const iframe = el("studio-iframe");
        iframe.hidden = false;
        el("no-studio").hidden = true;
        iframe.setAttribute("src", `../${slug}/index.html`);
        el("studio-direct-link").href = `../${slug}/index.html`;
        el("studio-direct-link").hidden = false;
        el("studio-bar-label").textContent = `Embedded live WASM studio: ../${slug}/index.html`;
        state.view = "studio";
        document.querySelectorAll(".tab-btn").forEach((b) => {
          const active = b.dataset.view === "studio";
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
        document.querySelectorAll(".view-panel").forEach((p) => {
          p.classList.toggle("active", p.id === "view-studio");
        });
      });
    });
  }

  document.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.theme = btn.dataset.theme;
      applyTheme();
    });
  });

  el("btn-reduced-motion").addEventListener("click", () => {
    state.reducedMotion = !state.reducedMotion;
    applyTheme();
  });

  el("sel-min-contrast").addEventListener("change", (e) => {
    state.minContrast = parseInt(e.target.value, 10) || 450;
    applyTheme();
  });

  el("search-input").addEventListener("input", (e) => {
    state.query = e.target.value;
    renderStoryList();
  });

  el("btn-clear-search").addEventListener("click", () => {
    state.query = "";
    el("search-input").value = "";
    renderStoryList();
    el("search-input").focus();
  });

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => setView(btn.dataset.view));
  });

  el("btn-show-studios").addEventListener("click", () => setView("studios"));
  el("btn-copy-head").addEventListener("click", () => copyText(el("api-code").textContent));
  el("btn-copy-api").addEventListener("click", () => copyText(el("api-code").textContent));
  el("btn-copy-provide").addEventListener("click", () => copyText(el("provide-code").textContent));
  el("btn-run-diff").addEventListener("click", runDiff);
  el("btn-reload-iframe").addEventListener("click", () => {
    const iframe = el("studio-iframe");
    const src = iframe.getAttribute("src");
    if (src) iframe.setAttribute("src", src);
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== el("search-input")) {
      e.preventDefault();
      el("search-input").focus();
    }
  });

  renderCategories();
  renderStoryList();
  renderStudiosGrid();
  applyTheme();
  runDiff();
})();
