# Industrial components

Start with [Node Graph](../web_nodegraph_studio/) for a working canvas, or open the [Storybook](../storybook/) to compare a single component across themes. The default PostIndustrial preset uses a near-black canvas, graphite panels, square corners and short, critically damped transitions.

For transitions between layouts, see [Motion Desk](./motion-desk.md). Try transferring the player between two tilted windows, then export the gesture as Blood.

## Choose the edge profile

Add `bm_theme` and `bm_ui_draw` to your package dependencies. Create a draw list once and clear it at the start of the next frame.

```blood
let style = bm_theme.theme_post_industrial()
let list = bm_ui_draw.DrawList.new(800.0, 450.0, 1.0, 0.0)
list.push_panel(16.0, 16.0, 768.0, 418.0, style, .Surface)
list.push_panel(32.0, 32.0, 352.0, 120.0, style.with_edges(.Chamfered), .Raised)
list.push_panel(400.0, 32.0, 352.0, 120.0, style.with_edges(.Rounded), .Inset)
```

`with_edges` returns a copy and leaves the palette, finish and motion preference intact. Each panel uses one quad. Dials, ports and graph points keep their circular shape.

| EdgeStyle | Small / medium / large | Geometry |
| --- | --- | --- |
| `.Square` | 0 / 0 / 0 | Right angles |
| `.Chamfered` | 2 / 4 / 8 | Straight cuts at top right and bottom left |
| `.Rounded` | 6 / 10 / 16 | Curved corners |

## Style a renderer

The Metal renderers in `bm_chrome`, `bm_forms`, `bm_overlay`, `bm_charts`, `bm_dock`, `bm_devtools`, `bm_nodegraph`, `bm_richtext`, `bm_table`, `bm_timeline`, `bm_vector` and `bm_patchbay` use PostIndustrial in `create`. Pass a final `ThemeTokens` argument to `create_styled` to customize the finish and edges. Other arguments stay the same for each renderer.

```blood
pub fn make_graph() -> bm_nodegraph.NodeGraphRenderer
    needs { metal.MetalSys } fails { metal.Error } {
    let style = bm_theme.theme_post_industrial().with_edges(.Chamfered)
    bm_nodegraph.NodeGraphRenderer.create_styled(1280u64, 720u64, style)?
}
```

Keep the renderer across frames and call `close()` when done. The Metal compiler specializes the panel helpers at creation. Recreate the renderer when changing the compiled finish or geometry. To use the classic treatment, pass `bm_theme.theme_obsidian_dark()`. For portable shaders, the `pack_*_styled` helpers in `bm_wgsl` accept tokens before the output buffer.

## Keep motion local

For a scope that needs instant transitions, compose the effects layers. Leaving that scope restores the outer settings.

```blood
provide { bm_effects.ThemeService.PostIndustrial } {
    provide { bm_effects.ThemeService.WithEdges(.Chamfered),
              bm_effects.ThemeService.WithReducedMotion(true) } {
        let local = bm_effects.ThemeService.tokens()
        assert local.reduced_motion && local.edges == .Chamfered
    }
}
```

Pass `style.motion_scale()` to the `step` methods in `bm_chrome` and `bm_layout`. A zero scale skips travel and fades. Toast lifetimes still use elapsed time.

Pass `style.reduced_motion` as the last argument to these methods when sampling motion.

| Method | With reduced motion |
| --- | --- |
| `SpatialWorkspace.step_springs` and `step_choreography` | Settle windows and camera at their new targets without overshoot |
| `Camera2D.step_inertia` | Stops at the last drag or zoom position |
| `bm_gestures.sample_scroll_spring` | Returns the destination pose |
| `MotionMachine.layer_value` and `layer_blend_weights` | Show the destination state while the timeline and its events continue |

For a physical control or patch cord, call `settle()` after changing the target or connection. The patch bay recomputes signals and pins without advancing its clock.

For direct animation, pass seconds to `bm_theme.damped_step` and carry both position and velocity forward. A rate of 28 matches the industrial spring at unit mass. With reduced motion the result is the target with zero velocity.

```blood
let style = bm_theme.theme_post_industrial().with_reduced_motion(true)
let next = bm_theme.damped_step(0.0, 0.0, 120.0, 28.0, 1.0 / 60.0, style.reduced_motion)
assert next.0 == 120.0 && next.1 == 0.0
```

## Set the visual hierarchy

Use the canvas (`#050607`) for work, the surface (`#0e1012`) for panels and the raised color (`#1b1e21`) for controls. A thin seam separates adjacent panels. Use warm white for the primary action and reserve orange (`#ff713d`) for the active route, selection or live signal. Keep keyboard focus visible with `focus_ring`.

| Role | Typeface | Example |
| --- | --- | --- |
| Main headings and large readings | IBM Plex Sans Condensed SemiBold | SPATIAL BEACON |
| Labels and actions | Inter Medium | Stereo spread |
| Units, code and telemetry | JetBrains Mono Regular | 48 kHz |

For native atlas text, add the optional heading face once before warming glyphs. The package needs the filesystem capability. Existing users of the default five faces can skip this step. The browser studios load local WOFF2 assets from `docs/fonts`.

```blood
pub fn load_type() -> bm_text_gpu.TextEngine
    needs { std.sys.Fs } fails { bm_text_gpu.TextError } {
    let text = bm_text_gpu.TextEngine.load_default_engine()?
    text.load_panel_heading()?
    text
}
```

## Build a studio panel

The `bm_studio` helpers write the same packed rectangles and text used by Effects Studio, Prism Canvas and Vector Studio. Keep the engine, batch and byte buffers between frames. Clear the batch and start with a fresh `Cursor` on each frame. Allocate at least `4 * bm_studio.RECT_BYTES` for the header, active tab and panel below.

```blood
pub fn draw_meter(mut eng: bm_text_gpu.TextEngine, mut batch: bm_text_gpu.TextBatch,
                  mut rects: [u8], frame: u64, reduced: bool) -> u64 {
    let pal = bm_studio.Palette.from_theme(bm_theme.theme_post_industrial())
    let cur = bm_studio.Cursor.new()
    let tab = bm_studio.TabTransition.sample(frame, 240u64, 60.0, reduced)
    bm_studio.emit_header(mut rects, mut batch, mut eng, mut cur, pal,
        800.0, 44.0, "SIGNAL LAB", "48 kHz")
    bm_studio.emit_tab(mut rects, mut batch, mut eng, mut cur, pal,
        310.0, 100.0, 44.0, "Spectrum", true, tab.offset * 100.0)
    bm_studio.emit_panel(mut rects, mut batch, mut eng, mut cur, pal,
        16.0, 60.0, 768.0, 240.0, "SPATIAL BEACON", "CH 03")
    let _ = bm_studio.push_fixed(mut batch, mut eng, .PanelHeading, 32.0,
        32.0, 136.0, 364u64, 1u64, 1u64, pal.fg, pal.text_flag)
    cur.rc
}
```

`push_fixed` places the decimal point from the right, so `364` with one fractional digit displays `36.4`. For a formatted byte buffer, `TextBatch.push_readout_top` caches the digits separately. Use `push_text_top` for prose. The tab offset is measured in tab widths. It becomes zero immediately when motion is reduced.

## Export the tokens

Use `bm_tokens` to share the same choices with a web or GPU host. A chamfer uses the radius tokens for its cut depth. The CSS output also records the edge name and sets motion durations to zero when requested.

```blood
let tokens = bm_tokens.post_industrial_tokens_styled(.Chamfered, true)
let css = bm_tokens.emit_css_vars(tokens)
let dtcg = bm_tokens.emit_dtcg_json(tokens)
let constants = bm_tokens.emit_blood_consts(tokens)
let wgsl = bm_tokens.emit_wgsl_uniforms(tokens)
assert css.len() > 0u64 && dtcg.len() > 0u64
assert constants.len() > 0u64 && wgsl.len() > 0u64
```

## Overlay a native scene

For a `ui.Window` with a live texture, register the three faces once with `bm_glass.load_panel_fonts(mut sh)` after opening the window. Use `scene.step_host(app, mut sh)` to measure the loaded fonts. These examples run from the repository root so the font files resolve.

```blood
let style = bm_theme.theme_post_industrial().with_edges(.Chamfered)
let pal = bm_glass.GlassPalette.from_theme(style)
let bounds = ui.Rect.new(0.0, 0.0, 240.0, 48.0)
let canvas = ui.canvas.Ctx.new(bounds, 0u64)
let bands: [f32; 8] = [0.16, 0.35, 0.42, 0.28, 0.55, 0.24, 0.17, 0.09]
bm_canvas.paint_spectrum_bars(mut canvas, bounds, bands,
    pal.secondary, pal.text_primary, pal.finish)
```

In a view, pass the canvas supplied by `v.canvas` to the painter. The final `finish` argument is optional. Passing `.Industrial` gives the bars flat ends and an exact zero baseline. Omitting it preserves the existing glass treatment.

Use `bm_glass.draw_strip` for a toolbar or dock over a scene. It leaves the cut corners transparent. Plain `ui.Style` boxes use square corners for the cut profile. The stage and strip painters draw the diagonals.

## Match the icons

Add `bm_icon_pack` to your dependencies. The 48 strokes use a 24 × 24 coordinate system. The output size scales the whole icon, including its stroke.

```blood
let style = bm_icon_pack.SvgStyle.default()
style.edges = .Chamfered
style.size = 32u32
style.stroke_width = 1.75
let svg = bm_icon_pack.emit_icon_svg(.Grid, style)
```

Square ends and miter joins are the default. The miter limit is 2.5. Chamfered strokes use butt caps and bevel joins. Rounded strokes use round caps and joins. Pass the same edge profile as the last argument to `rasterize_icon_aa`, `compile_icon_atlas` and `emit_sprite_sheet_svg` to keep raster and vector assets consistent.

[Inspect the icon set](../storybook/?story=bm_icon_pack) to adjust the size and stroke width or copy the SVG. The native Materials & VFX Studio can also export the whole sheet with `--edges chamfered --export-icons icons.svg`.

## Inspect a component

Open the [node graph](../storybook/?story=bm_nodegraph), [type specimen](../storybook/?story=bm_text_gpu), [motion controls](../storybook/?story=bm_ui_draw) or [window layouts](../storybook/?story=bm_wm). The first tab names what it shows. **Design preview** displays the component or an interactive specimen. **Code preview** shows a Blood snippet. **Integration** includes the setup for the current theme and edge settings.

**Live studio** always appears. A dedicated studio runs in the tab. A [shared studio](../storybook/?story=bm_map_galaxy&view=studio) links to the relevant mode. A [native example](../storybook/?story=bm_cabi&view=studio) or [library component](../storybook/?story=bm_plugin&view=studio) explains what it needs to run. Use **All studios** to browse the full gallery.

Open [API reference](../api/) to filter packages or search declarations. Enter two or more characters to include symbol results. On a package page, filter by declaration kind, copy a signature or follow its line number to the implementation. Press `/` to focus the search field and `Escape` to clear it.

[Compare panels](../storybook/?story=bm_ui_draw&view=diff) compares the same 256 × 160 Signal Probe panel across six themes and three edge profiles. Blood draws the reference images with `bm_ui_draw` geometry and `bm_font` glyphs. Select the corner view for 4× magnification. The tolerance applies to individual color channels. The area limit applies to the percentage of pixels that exceed that tolerance. Changing the zoom leaves the result unchanged.

## Check the hosted docs

Run the generators from the repository root. The catalog check covers the story data, icons and reference images. The API check compares the generated pages and search index against the current library sources. The Python check follows local links, checks studio registrations and verifies declaration anchors and source line numbers. It needs only the Python standard library.

```sh
out="$(mktemp -d)"
blood build bm_storybook_codegen.main --dev -o "$out/catalog"
"$out/catalog" --check
blood build bm_docgen_cli.main --dev -o "$out/reference"
"$out/reference" --check
blood run bm_pages_check.main -- --docs
```

Run either generator without `--check` to refresh its output. Keep the shared styles in `docs/api.css`, browser behavior in `docs/api.js` and page markup in `tools/bm_docgen_cli/src/reference.blood`. The generator replaces files in `docs/api/`.

For an optional browser check, serve `docs/` on port 8080 and run these commands in another shell with Node.js and Chrome installed. The temporary Playwright install stays outside the repo.

```sh
out="$(mktemp -d)"
npm install --prefix "$out" playwright-core
NODE_PATH="$out/node_modules" node scripts/check_docs_browser.cjs http://localhost:8080/
```

The same script accepts `https://voidfab.github.io/bloodmagic/`. It checks symbol search, preview labels, missing studio explanations, shared studio links, phone layouts and single-frame stepping with reduced motion.

### Build one view for desktop and WebAssembly

Start a new surface with `bloodmagic new scope --wasm`. The view, state, input mapping and drawing live in Blood. Keep operating system services in the desktop host and use the shared [browser loader](../shared/blood_surface.js) on Pages. The loader hands pixels and platform events to the module. It can also forward a local file chosen by the user. The view validates the bytes before updating any state.

A page with one view implements the `bm_surface.Surface` trait and forwards each export to `bm_surface.Host`, which owns the handles, checks buffer sizes and ignores calls to a closed page. Implement `load`, `resize`, `pointer` and `key`. You can write a frame into the host buffer with `frame` or expose your existing canvas through `draw` and `pixels`. Export only the events the page handles, because the loader checks which names exist.

For a complete example, compare [Signal inspector](../components/starter.html) and [Route pair](../route-pair.html). They use the same compiled module. The fourth input file in the route page is the public parcel schedule. The first three files on both pages contain the fonts. See `bm_surface.Board` for clipping, target registration and density, `bm_instruments.Workbench` for frame scheduling and `instruments_wasm` for the exported functions.

For a moving component, try [Phase Pair](../components/phase-pair.html?tour=1) or [download the motion starter](../components/bloodmagic-motion.zip). One slider travels between two live panels. The [Motion Desk guide](./motion-desk.md) shows how to substitute a path exported from your own drawing.

After editing controls or their public assets, rebuild the affected modules and the starter downloads from the repository root.

```sh
blood run bm_wasm_build.main -- instruments_wasm phase_pair_surface
blood run bm_starter_pack.main
blood run bm_starter_pack.main -- --check
blood test bm_instruments instruments_wasm bm_timetable desk_motion phase_pair phase_pair_surface bm_starter_pack bm_browser_check --timeout 180
```

The starter manifest is explicit. Add new portable sources in `tools/bm_starter_pack/src/manifest.blood`. If dependencies change, extract the affected starter and run `blood pkg lock` there. Copy its `package.lock` to `tools/bm_starter_pack/motion.lock` for Phase Pair or `tools/bm_starter_pack/kit.lock` for the other two downloads, then rebuild. To refresh the loader after changing `tools/bm_cli_scaffold/src/browser.blood`, run `blood run bm_cli_scaffold.main -- --print-loader > docs/shared/blood_surface.js` and verify the generator tests.

Register studio links in the Playground and Storybook galleries. Give each listing an accurate description of its live example or its native requirements. Check the [hosted documentation](#check-the-hosted-docs) after registration.

## Try it locally

The native studios below accept `--edges square`, `--edges chamfered` or `--edges rounded`. Add `--reduced-motion` to skip decorative motion. Direct input, state changes and signal data remain available. Effects Studio lets you toggle motion with `M`.

| Capture option | Native examples |
| --- | --- |
| `--screenshot FILE` | `blood_workbench`, `chart_studio`, `code_canvas`, `datagrid_studio`, `devtools_studio`, `dock_studio`, `effects_studio`, `form_studio`, `overlay_studio`, `prism_canvas`, `signature_showcase`, `tactile_deck`, `timeline_studio`, `vector_studio` |
| `--screenshot FILE` with a native overlay | `aetherium_os`, `avatar_studio`, `hyperfluid_console`, `nexus_desktop`, `photonic_fluid_os`, `prism_studio` |
| `--capture-frames DIR` | `chrome_workbench`, `nodegraph_studio`, `patch_bay` |
| `--proof-dir DIR` | `fluid_sdf_studio`, `magic_page`, `map_atlas_studio`, `materials_vfx_studio`, `pathtrace_studio`, `synth_rig_studio` |
| `--proof DIR` | `physics_motion_studio`, `avatar_voxel_studio`, `ocean_vol_studio`, `terrain_audio_studio`, `csg_nav_studio`, `atmos_cmd_studio`, `cine_lod_studio`, `strand_hsm_studio`, `shadow_midi_studio`, `probe_graph_studio`, `fluid_sheet_studio`, `sigint_feed_studio`, `audio_master_studio`, `voice_vqe_lab`, `motion_comp_studio`, `cad_geom_studio`, `gpui_agent_studio` |

For the examples with `--proof DIR`, `--export-mp4 FILE` records the four views. The reduced-motion flag removes tab travel and fades while retaining the simulation and audio.

The six native overlays start paused with `--reduced-motion`. Press Space to resume the scene. Use `--glass` to restore the translucent styling. A screenshot includes the controls. The existing video exporters for Avatar, Aetherium, Hyperfluid and Photonic Fluid capture the scene alone.

Nexus Desktop includes its windows in video exports. By default it displays local process names and Git activity from `NEXUS_REPO_DIR` or the current directory. Add `--sample-data` for labeled sample rows without polling the host or repository. GPU timings are still measured.

Run these commands from the repository root on macOS with FFmpeg on your path. Create each output directory first.

```sh
out="$(mktemp -d)"
mkdir "$out/graph"
blood build nodegraph_studio.main --dev -o "$out/nodegraph"
"$out/nodegraph" --edges square --capture-frames "$out/graph"
blood build form_studio.main --dev -o "$out/forms"
"$out/forms" --edges chamfered --reduced-motion --screenshot "$out/forms.png"
blood build nexus_desktop.main --dev -o "$out/nexus"
"$out/nexus" --sample-data --layout tile --edges square --screenshot "$out/nexus.png"
python3 -m http.server 8080 --directory docs
```

Visit `http://localhost:8080/storybook/?theme=PostIndustrial&edges=chamfered&reduced=1`. The browser also follows the system motion preference. [Open the reduced-motion form studio](../web_form_studio/?edges=chamfered&reduced=1) to test the controls.

When saving settings, use `ThemePreset.index()` for native sessions, `THEME_ID_POST_INDUSTRIAL` for the native registry and `ThemeId::Industrial` for the Rust host. Their numeric values are 5, 6 and 3 respectively.

[Effects and guards](./effects-and-linear-guards.md) · [Portable shaders](./single-source-wgsl-bnaga.md) · [GPUI](./gpui-embedding.md) · [Guides](./index.html)
