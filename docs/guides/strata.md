# Strata and spatial prints

[Blackpine](../web_strata_studio/) · [Meridian](../web_strata_studio/?mode=1) · [Station](../web_strata_studio/?mode=2) · [Crater rim](../web_strata_studio/?mode=3) · [Relay](../web_strata_studio/?mode=4)

Start with [Blackpine in layers](../web_strata_studio/?mode=0&view=layers). The crowns float above a relief model. The contours below describe the same ground. Choose **Relief** to bring them together. Click a ridge and follow the selected row into the profile at lower right.

## Play the tour

Choose **Play tour** or focus the drawing and press **T**. In about 25 seconds, Strata crosses the forest canopy, opens six station levels, follows a camera through the equipment diagram and traces a Pacific route on the night globe. On a phone the button reads **Tour**.

- Use **Space** to pause or resume. Step back or forward with **Left** and **Right**, including while paused. **Replay** starts the sequence again.
- Use **Exit** or **Escape** to restore the original drawing, including any local survey. Drag, zoom or choose a view to keep exploring the current scene.
- With reduced motion, each stop goes directly to its settled view. The tour stays paused when you return to a hidden tab.
- In the browser, Play requests the example data for upcoming scenes. A slow request holds its step. An unavailable sample is marked and the tour continues. Local files and the shared URL stay untouched during playback.

## Read a section

1. Drag to orbit, Shift-drag to pan and scroll to zoom toward the pointer. On a touch screen, use one finger to orbit and two to pan and pinch. **F** frames the current projection.
2. Tap the surface or focus the drawing and use the arrow keys. The horizontal trace crosses the ground from west to east. Drag in the profile to inspect a point on that trace. Hold Shift with an arrow key to step ten grid intervals.
3. Choose **Plan** to look straight down. **Halftone** starts with up to 96 × 96 cells. Each dot encodes a mean. Use the minus and plus controls to change the cells per side in the footer or try the [128-cell spectrum](../web_strata_studio/?mode=0&view=matrix&screen=spectrum&cells=128). Select an ink to return to a single color family. The probe and profile still use the original grid. Meridian uses logarithmic contrast to keep low buildings visible.
4. Select a two-tone swatch to change ink. **H** toggles the annotations. **Save PNG** renders the current composition with a 3,840 px long edge. Use **Prints** or **P** for a separate vector drawing in graphite or warm paper. An SVG has a fixed viewpoint, your ink and section, and its own scale and credits.

Use **1** through **4** to switch projections, **Space** to toggle orbit and **?** for details. Reduced motion removes automatic orbit and goes straight to each projection. The system preference and [reduced motion in a shared link](../web_strata_studio/?mode=1&reduced=1) both apply. A link retains the plate, view, ink, screen settings, annotations and selected station tag or route. Camera gestures are local to the session.

## Choose what to measure

- **Blackpine** is a generated 640 m catchment. The 385 × 385 ground grid uses the river as its height datum. The trees and exposed edges are illustrations.
- **Meridian** is a fictional 1,536 m river port. Its [section](../web_strata_studio/?mode=1&view=plan) follows the highest sampled roof or bridge deck above the water datum on a 3 m grid. Antennas and suspended lights are excluded. Small features can fall between nodes.
- **Crater rim** uses a 1,003 × 1,003 crop of the USGS 3DEP 1 m model and 111,554 LAS returns. [Separate the layers](../web_strata_studio/?mode=3&view=layers) to compare the returns, surface and 10 m isolines. The profile measures the DEM. Coordinates follow the [Map Atlas sample registration](./field-survey.md#mount-st-helens-data) for NAD83(2011), UTM zone 10N. Heights are metres NAVD88. Use [Map Atlas](../web_map_studio/?mode=5) for individual return attributes.

## Make a plate from a local survey

Open [Local terrain](../web_strata_studio/?mode=5) with the **+** control or **O**. Try the crater sample, drop a file on the drawing or choose **Open GeoTIFF**. The browser reads your file in this tab. The input limit is 256 MiB. An invalid replacement leaves the last usable grid available. The title, coordinates and file contents stay out of the URL. PNG and SVG files you download can include the title, grid information and measurements.

1. Choose a single elevation band with square pixels, north up and a metric UTM grid. The reader accepts WGS 84, NAD83 and NAD83(2011) UTM zones supported by the field tools. The original projection is preserved. The sheet measures distances on the grid.
2. Confirm the height unit. The reader honors tagged metres, feet or US survey feet. Choose the unit when the file omits it. The plate reports metres with the source vertical reference.
3. Drag in the overview or enter a zero-based column and row for the northwest pixel. Choose a side length from 2 to 1,025 pixels. The span is one interval less than the number of pixels because positions are at pixel centers. A large file without a small overview shows the grid extent instead.
4. Select **Draw plate**. Only complete windows can be drawn. If there are masked or missing samples, move or shrink the selection. **Layers** separates a selection of the original nodes from the DEM and its contours. Both measurements and prints use the native window.

Open **+** again to reframe, replace or clear the file. Reopening a saved link asks for a file again. The bundled [survey inputs and GeoTIFF formats](./field-survey.md#bring-a-survey) also work in Map Atlas, which can inspect more coordinate systems and imagery.

To compare two or more surveys at the same point, open [Survey History](history.md). Its west–east section follows the probe through every acquisition.

## Trace an installation

[Open CAM-202](../web_strata_studio/?mode=2&view=flow&tag=CAM-202). Each of 256 simulated placements on the six floors of Cascade 17 contributes one strand to **Flow**. Bands connect drawing levels to equipment groups. Their width follows the number of placements. Select a strand or a mark on the plan. **Locate** opens the floor and **Blueprint** opens the selected tag in [Blueprint Studio](./blueprints.md). The sample link carries only the tag, so local edits stay in their own studio.

With the drawing focused, left and right step through placements on this floor. Up and down change floors. **5** opens Flow and **Enter** locates the selection. In the other views, drag across the level strip to isolate a floor.

## Follow a great circle

[Relay](../web_strata_studio/?mode=4&view=layers&from=London&to=New+York) shows illustrative connections between Natural Earth places. Choose **Route** or press **R** to preview a pair of places and reverse their order. **Plot route** turns the globe to face the selected arc. Tap a destination or use left and right to change it. Use up and down to change the origin. Press **F** to bring the route into view. **Atlas** unrolls the globe along the date line. Distance and initial bearing use a spherical great circle. The heights of the arcs separate the lines visually.

The night marks stylize the NASA Earth Observatory Black Marble 2016 mosaic by Joshua Stevens using Suomi NPP VIIRS data from Miguel Román, NASA GSFC. Brightness has been remapped for the drawing. The terrain and ocean floor profile uses a coarse NOAA NCEI ETOPO 2022 grid at 10 arc minutes, in metres relative to EGM2008. A single sample can span a coastline. See [globe data and reproduction](./cartography.md#globe-data-and-reproduction) for sources, resolution and processing.

## Use the geometry in Blood

[`bm_strata`](../api/bm_strata.html) uses east, south and height in the same units. Angles are radians. Positive camera depth points toward the eye. The host scales and translates the projected x and y values into viewport coordinates.

```blood
let camera = bm_strata.orbit(-0.58f32, 0.665f32)
let point = bm_strata.Point {
    x: 0.2f32, y: 0.1f32, z: 0.3f32
}
let screen = camera.project(point)
let world = camera.unproject(screen)
```

For a sampled plate, center the horizontal grid on the origin with side length one and divide heights by the same physical span. Store samples in row order from north to south. Use `Plate.pick` to find the nearest visible triangle, or `Plate.on_layer` for a horizontal plane. `surface` accepts coordinates from zero to one, including both outer edges. `section` writes alternating coordinate and height pairs into a buffer of `4 * width - 2` floats. The extra samples preserve the break across each triangle diagonal.

The desktop viewer, the browser and the small print example all call `relief_svg`. The command below places the probe 190 m east and 185 m south of the northwest corner.

```sh
blood build strata_print.main --dev -o /tmp/strata_print
/tmp/strata_print --paper --probe 190 185 > /tmp/blackpine.svg
```

## Use the shared viewer

The [plate viewer](../api/bm_strata_view.html) owns the scene, camera, controls, hit testing and exports on both platforms. Use a `Stage` for an instrument inside your own panel. A complete `Viewer` adds the tabs, dialogs, desktop and touch gestures and keyboard navigation. The [relief renderer](../api/bm_relief.html) provides the depth buffer, mesh and projected marks for custom panels.

```blood
let stage = bm_strata_view.Stage.blackpine(.Layers)
let _ = stage.move_to(0.30f32, 0.45f32)
let elevation = stage.height()
let vector = stage.svg(true)
```

Pass the same board and panel to `stage.paint(mut board, panel, moving)` on each draw. Use physical pixel coordinates for `pick`. Passing `true` while dragging reduces drawing density. Paint once more with `false` for a settled view. The probe samples the original grid at both densities.

A local field can also be drawn without the studio file picker. The inputs below select the same pixel centres as the sample crater plate. A known unit in the file takes precedence. On an untagged grid, use 9001 for metres, 9002 for feet or 9003 for US survey feet.

```blood
fn relief(data:[u8]) -> bm_strata_view.Stage fails {bm_strata_view.Issue} {
    let selection = bm_strata_view.Selection {x:99, y:99, side:1003, unit:9001}
    bm_strata_view.Stage.survey(data, selection, "Crater section", .Layers)?
}
```

## Run on the desktop

From the repository root, build the example with Blood 0.0.26. Without an output option it opens a window. Use `--assets DIR` if you keep the contents of `docs` somewhere else. The desktop file chooser uses macOS. The command-line file options work without it.

```sh
blood build spatial_plates.main --release --opt 3 -o /tmp/spatial_plates
/tmp/spatial_plates --query '?mode=2&view=flow&tag=CAM-202'
/tmp/spatial_plates --terrain docs/web_map_studio/data/rim-elevation.tif \
  --window 99 99 1003 --unit m --title "Crater section" \
  --query '?view=layers&ink=blue' --plate /tmp/crater.png
/tmp/spatial_plates --query '?mode=0&view=plan' --svg /tmp/forest.svg --paper
```

- `--png PATH` captures the entire viewer at the requested `--width` and `--height`.
- `--plate PATH` renders only the drawing. The long edge defaults to 3,840 pixels. Override it with `--edge` from 64 to 4,096 pixels.
- `--svg PATH` prints terrain or city sections. Add `--paper` for the light edition.
- `--smoke` checks keyboard and pointer input using a headless window and reads back three frames.

## Embed a plate

Embed Strata in an iframe. The [desktop and browser source](https://github.com/voidfab/bloodmagic/tree/main/libs/ui/bm_strata_view) shares the same selection, geometry, drawing and export code. The old JavaScript `Stage`, geometry canvas and separate annotation canvas have been retired. Replace those imports with a Blood `Stage` in an application, or an iframe on a website. Existing sample links still work. The old `renderer` option is ignored.

```html
<iframe title="Blackpine layers" loading="lazy"
  src="https://voidfab.github.io/bloodmagic/web_strata_studio/?mode=0&amp;view=layers"
  width="100%" height="600"></iframe>
```

A page opens with the viewer and three fonts. Station then requests its blueprint. Crater rim requests a GeoTIFF and a compressed LAS file. Relay requests its places, night imagery and elevation grid. A late reply cannot replace a newer selection. Opening a local file does not send it to a server.

## Rebuild and verify

The browser build imports one synchronous pixel submission function. The shared loader forwards input and transfers files. For the last command, serve the contents of `docs` and use the [temporary Playwright setup](?read=industrial-components).

```sh
blood test bm_strata bm_relief bm_strata_view spatial_plates_wasm --timeout 180
blood run bm_wasm_build.main -- spatial_plates_surface
node scripts/check_strata_browser.cjs http://127.0.0.1:8000/
```

To reproduce the Playground image, run the desktop build above with `--width 1240 --height 878 --query '?view=layers&ink=blue' --plate docs/web_strata_studio/cover.png --edge 1240`.

For a local profile, use `/tmp/spatial_plates --memory --frames /tmp/plates.csv > /tmp/plates-memory.csv`. The replay opens each sample eight times from in-memory bytes, changes the camera and probe, resizes across three viewports and checks that idle calls do not repaint. The first CSV records draw and synchronous presentation times in nanoseconds. The adjacent `.switch.csv` also counts scene setup. The memory log records the RGBA size and the process peak RSS at 65 checkpoints. That peak includes the native window and other process memory.
