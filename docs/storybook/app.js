(() => {
  const THEMES = {
    Obsidian: {
      bg: "#0a0c10", surface: "#12161f", elevated: "#1b212e",
      text: "#f2f5fa", text2: "#b4c0d4", muted: "#8896ad",
      border: "rgba(226,232,245,0.14)", borderStrong: "rgba(226,232,245,0.28)",
      accent: "#58a6ff", accentHover: "#79b8ff",
      success: "#3fb950", warning: "#e3b341", danger: "#f85149",
      reduced: false, layer: "bm_effects.ThemeService.Obsidian"
    },
    Paper: {
      bg: "#f7f6f2", surface: "#ffffff", elevated: "#efece4",
      text: "#16181d", text2: "#474d59", muted: "#606775",
      border: "rgba(22,24,29,0.12)", borderStrong: "rgba(22,24,29,0.28)",
      accent: "#1a5fd6", accentHover: "#134cb0",
      success: "#1a7f37", warning: "#9a6700", danger: "#cf222e",
      reduced: false, layer: "bm_effects.ThemeService.Paper"
    },
    Swiss: {
      bg: "#f4f4f2", surface: "#fcfcfb", elevated: "#e8e8e4",
      text: "#111111", text2: "#3d3d3d", muted: "#595959",
      border: "rgba(17,17,17,0.16)", borderStrong: "#111111",
      accent: "#d92b20", accentHover: "#b51f16",
      success: "#177245", warning: "#b45309", danger: "#b91c1c",
      reduced: false, layer: "bm_effects.ThemeService.Swiss"
    },
    HighContrast: {
      bg: "#000000", surface: "#0a0a0a", elevated: "#141414",
      text: "#ffffff", text2: "#e6e6e6", muted: "#cccccc",
      border: "#b0b0b0", borderStrong: "#ffffff",
      accent: "#4cc2ff", accentHover: "#80d4ff",
      success: "#54f278", warning: "#ffe600", danger: "#ff6666",
      reduced: true, layer: "bm_effects.ThemeService.HighContrast"
    }
  };

  const CATEGORIES = ["All", "Core", "Data & Canvas", "Layout & Chrome", "Blood-Native", "Portability & FFI"];

  const STORIES = [
    { name: "bm_theme", cat: "Core", pure: true, verify: true, wasmKb: null, studio: null, desc: "WCAG 2.1 contrast-checked token presets (Obsidian, Paper, Swiss, HighContrast) and damped spring color morphing.", code: "let tok = bm_theme.theme_obsidian_dark()\nlet ratio = bm_theme.contrast_ratio(tok.text_primary, tok.bg_canvas)" },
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

    { name: "bm_chrome", cat: "Layout & Chrome", pure: false, verify: false, wasmKb: 22.1, studio: null, desc: "Window chrome, dockable tab strips, status bars and Cmd+K boundary-aware fuzzy command palette.", code: "let hits = pg_fuzzy_search(query_len)" },
    { name: "bm_dock", cat: "Layout & Chrome", pure: true, verify: true, wasmKb: 18.5, studio: "web_dock_studio", desc: "Binary split-tree docking window manager, tab-strip drag/drop and pane zoom.", code: "let dt = bm_dock.DockTree.new()\nlet _ = dt.dock_tab(tab_id, target, bm_dock.DropZone.Right)" },
    { name: "bm_forms", cat: "Layout & Chrome", pure: true, verify: false, wasmKb: 20.4, studio: "web_form_studio", desc: "Accessible validated inputs, OKLCH/HSV perceptual color picker, scrubbers and tag combobox.", code: "form.set_value(field_id, val)\nlet ok = form.validate_all()" },
    { name: "bm_overlay", cat: "Layout & Chrome", pure: true, verify: false, wasmKb: 19.2, studio: "web_overlay_studio", desc: "Cascading context menus, collision-aware popovers, focus-trapped modals and hover tooltips.", code: "overlay.open_modal(dialog_id, anchor)\noverlay.dismiss_top()" },
    { name: "bm_timeline", cat: "Layout & Chrome", pure: true, verify: false, wasmKb: 19.6, studio: "web_timeline_studio", desc: "Multi-track keyframe sequencer, playhead scrubbing and cubic Bezier easing curves.", code: "tl.scrub_to(time_s)\nlet v = tl.eval_track(track_id, time_s)" },
    { name: "bm_devtools", cat: "Layout & Chrome", pure: true, verify: false, wasmKb: 23.0, studio: "web_devtools_studio", desc: "Cmd+Shift+I UI inspector: box-model overlay, WCAG audit, FocusTree visualizer and 120-frame waterfall.", code: "dt.inspect_at(px, py)\nlet issues = dt.audit_wcag()" },
    { name: "bm_tree", cat: "Layout & Chrome", pure: true, verify: true, wasmKb: 18.8, studio: "web_tree_studio", desc: "100,000-node virtualized outliner and file explorer with ancestor fuzzy filter and cycle-safe DnD.", code: "tree.set_filter(query)\ntree.move_node(src_id, dst_id, bm_tree.DropPos.Inside)" },
    { name: "bm_toast_sheet", cat: "Layout & Chrome", pure: true, verify: false, wasmKb: 17.6, studio: "web_toast_studio", desc: "Physics-stacked swipe-to-dismiss toasts, CancelToken task queue and 4-edge snap-detent sheets.", code: "let g = ToastGuard.push(code, 3000u32)\nsheet.snap_to(bm_toast_sheet.Detent.Half)" },

    { name: "bm_effects", cat: "Blood-Native", pure: true, verify: false, wasmKb: 16.5, studio: "web_effects_studio", desc: "UI service + composable layer/bundle context, linear compile-time safety guards and scoped Arena helpers.", code: "provide { bm_effects.ThemeService.Obsidian, bm_effects.ThemeService.WithReducedMotion(true) } {\n    bm_effects.check_theme_contrast()?\n}" },
    { name: "bm_verify", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Formal property fuzzing, Model state-machine exploration, conform checks and verify.breaks mutations.", code: "verify.property(seed: 1001u64, trials: 400u64, name: \"check\") { mut t => true }" },
    { name: "bm_parallel", cat: "Blood-Native", pure: true, verify: false, wasmKb: null, studio: null, desc: "SoA columnar arenas, portable SIMD f32x4 hit-test/luma, structured concurrency and SimClock replay.", code: "let hits = bm_parallel.simd_hit_test_batch(rects, count, px, py)" },
    { name: "bm_signals", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "Glitch-free depth-bucketed reactive DAG with zero-alloc flush and linear SubscriptionGuard.", code: "let sub = graph.subscribe(derived_id)\ngraph.flush()" },
    { name: "bm_anim", cat: "Blood-Native", pure: true, verify: false, wasmKb: null, studio: null, desc: "Interruptible SoA SIMD f32x4 critically-damped springs, FLIP rect morphs and WithReducedMotion snap.", code: "bm_anim.step_springs_simd(pool, dt_s, reduced_motion)" },
    { name: "bm_a11y", cat: "Blood-Native", pure: true, verify: true, wasmKb: null, studio: null, desc: "ARIA semantic accessibility tree (28 roles), roving tabindex, live-region linear guard and C11 header.", code: "let g = bm_a11y.LiveRegionGuard.announce(code, bm_effects.Politeness.Polite)" },

    { name: "bm_font", cat: "Portability & FFI", pure: true, verify: false, wasmKb: null, studio: null, desc: "Zero-CoreText pure-Blood TrueType/WOFF2 loader, shaper, analytic Bezier R8 rasterizer and shelf atlas.", code: "let atlas = bm_font.FontAtlas.new(1024u32, 1024u32)\nlet _ = atlas.rasterize_glyph(gid, 16.0)" },
    { name: "bm_text_shaper", cat: "Portability & FFI", pure: true, verify: true, wasmKb: null, studio: null, desc: "UTF-8 grapheme cluster segmenter, UAX #14 line breaker, kerning/ligatures and LRU shelf glyph atlas.", code: "let lines = shaper.layout_text(text, max_w)\nlet g = atlas.lookup(key)" },
    { name: "bm_optics", cat: "Portability & FFI", pure: false, verify: false, wasmKb: 20.8, studio: "web_optics_glass", desc: "Single-source WGSL physical edge-refraction, Snell chromatic dispersion and Fresnel liquid glass via bnaga.", code: "optics.dispatch_frame(surface, params)" },
    { name: "bm_wgsl", cat: "Portability & FFI", pure: false, verify: false, wasmKb: null, studio: null, desc: "4-shader single-source WGSL core primitive pipeline compiled to Metal MSL, Vulkan SPIR-V, DX12 HLSL and WGSL.", code: "let out = bnaga.compile(wgsl_src, target)" },
    { name: "bm_wgsl_suite", cat: "Portability & FFI", pure: false, verify: false, wasmKb: null, studio: null, desc: "5-shader WGSL suite: dock_pane, form_control, overlay_surface, timeline_track and devtools_overlay.", code: "let lib = bm_wgsl_suite.compile_all(target)" },
    { name: "bm_cabi", cat: "Portability & FFI", pure: false, verify: false, wasmKb: null, studio: null, desc: "MIT C-ABI v2 host bridge (libbm_cabi.dylib, include/bm_gpui.h) with 10 live Metal widgets and IOSurfaceRef.", code: "bm_surface_iosurface_info(surf, &info)\nbm_surface_render(surf, dt_s)" }
  ];

  const ALL_STUDIOS = [
    { slug: "web_canvas_pro", title: "Canvas Pro", pkg: "bm_canvas_pro", desc: "Infinite pan/zoom spatial canvas with SIMD frustum culling." },
    { slug: "web_chart_studio", title: "Chart Studio", pkg: "bm_charts", desc: "4-pane EMA splines, OHLCV candles, bars and heatmap." },
    { slug: "web_code_canvas", title: "Code Canvas", pkg: "bm_richtext", desc: "100K-line virtualized editor with 11-kind tokenizer." },
    { slug: "web_datagrid_studio", title: "DataGrid Studio", pkg: "bm_table", desc: "100K-row sortable, filterable virtualized grid." },
    { slug: "web_devtools_studio", title: "DevTools Studio", pkg: "bm_devtools", desc: "Box-model inspector, WCAG audit and GPU waterfall." },
    { slug: "web_dock_studio", title: "Dock Studio", pkg: "bm_dock", desc: "Binary split-tree docking window manager." },
    { slug: "web_effects_studio", title: "Effects Studio", pkg: "bm_effects", desc: "Interactive service/layer/bundle middleware playground." },
    { slug: "web_form_studio", title: "Form Studio", pkg: "bm_forms", desc: "Validated controls, OKLCH picker and tag combobox." },
    { slug: "web_kinetic_board", title: "Kinetic Board", pkg: "bm_splitflap", desc: "144-drum Solari split-flap, VFD and Nixie showcase." },
    { slug: "web_lidar_scan", title: "LIDAR Scan", pkg: "bm_lidar", desc: "Spatial point-cloud and depth scan showcase." },
    { slug: "web_markdown_studio", title: "Markdown Studio", pkg: "bm_markdown", desc: "Streaming CommonMark/GFM rich-document engine." },
    { slug: "web_nodegraph_studio", title: "NodeGraph Studio", pkg: "bm_nodegraph", desc: "Bezier DAG graph with magnetic port snapping." },
    { slug: "web_optics_glass", title: "Optics Glass", pkg: "bm_optics", desc: "WGSL liquid glass refraction and Fresnel dispersion." },
    { slug: "web_overlay_studio", title: "Overlay Studio", pkg: "bm_overlay", desc: "Menus, popovers, focus-trapped modals and tooltips." },
    { slug: "web_patch_bay", title: "Patch Bay", pkg: "bm_patchbay", desc: "Modular analog patch-cable routing showcase." },
    { slug: "web_signature_showcase", title: "Signature Showcase", pkg: "bm_app", desc: "Unified multi-primitive BloodMagic showcase." },
    { slug: "web_timeline_studio", title: "Timeline Studio", pkg: "bm_timeline", desc: "Multi-track keyframe sequencer and easing curves." },
    { slug: "web_toast_studio", title: "Toast & Sheet Studio", pkg: "bm_toast_sheet", desc: "Physics toasts and 4-edge snap-detent drawers." },
    { slug: "web_tree_studio", title: "Tree Studio", pkg: "bm_tree", desc: "100K-node outliner with fuzzy filter and DnD." },
    { slug: "web_vector_studio", title: "Vector Studio", pkg: "bm_vector", desc: "Earcut polygon triangulation, gradients and icons." }
  ];

  const state = {
    theme: "Obsidian",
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
