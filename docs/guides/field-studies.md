# Field Studies

[Open the studio](../web_field_studies/) or [find it in Storybook](../storybook/?story=bm_field_studies&view=studio). Both hosts use the same Blood code for layout, picking, animation, lettering, measurements, rasterization and file export. The native app can run offline with the files in this checkout.

## Tour the four studies

Choose **Play tour** or press **T**. Watch a camera feed become a circuit, see the Mount St. Helens earthquakes in section, compare the distance traveled by North Atlantic drifters and follow one package through the dependency graph. The eight stops run for about 24 seconds. The tour uses the live charts and leaves your selections in place.

Use **Space** to pause or resume, **Left** and **Right** to step and **Escape** to return. With reduced motion each stop displays its final pose. The web studio fetches the NOAA tracks when you request Drift, play the tour or print all four sheets. If the archive is unavailable, the tour skips Drift. Open Drift and choose **Retry** to try the download again.

## Try a linked selection

Choose **Both views** (or **Both** on a phone) to keep both projections open. Pick a record in either one and the other will follow. [Compare the building and circuit](../web_field_studies/?compare=1#riser) or [open the paired drifter charts](../web_field_studies/?compare=1#drift). In Drift, drag the map to move the meridian or scrub the distance chart to move time. **Inspect** opens the controls for the shared selection. Choose the name of either view to return to it.

**Tab** goes through the keys, sliders and the daily chart. **Enter** works the one with the ring, and the arrow keys move a slider. An agent in the browser can read every table of the open study and work the same controls. Saving a file and resetting a study wait for your yes.

- In [Riser](../web_field_studies/#riser), follow **CAM-202** from the hall bay to the cabinet. Drag the building to rotate it. **Explode** spaces the floors for reading without changing the measured route. Switch to **Circuit** and disconnect **SW-201**. Seven feeds go offline. Restore the switch to bring all 32 back. Cascade 17 and its wiring are a simulation.
- In [Swarm](../web_field_studies/#swarm), select **Section**. The initial 400 m slice contains 925 earthquakes. Choose 1 October on the daily histogram to isolate 67. Change the width, drag the section east or west, or press **Sweep**. Catalog depths are signed. The detached terrain supplies geographic context. Its screen distance from an event has no physical meaning.
- In [Drift](../web_field_studies/#drift), start at day zero and press **Play**. Each buoy starts its own clock when it first crosses the selected meridian in the chosen direction. Select **Distance** to compare accumulated travel. A hollow marker shows a run that ended before the current day. The last reported point retains its actual elapsed time.
- In [Loom](../web_field_studies/#loom), switch from **Wheel** to **Steps**. The shortest route from `bm_font` to `nodegraph_studio` passes through `bm_type`. Select **Start from endpoint** to trace the other way. To trace this app, keep `bm_font` as the starting package and select `field_studies_wasm` as the endpoint. The path goes through `bm_folio` and `bm_field_studies`. Search a package path to disambiguate duplicate names. The bundled graph is a pinned inventory. Its revision appears next to the title.
- Open [Folio](../web_field_studies/#folio) from any view. Each sheet includes both projections, the selected record, measurements, a distribution and source notes. **Carbon** changes the sheet background. **Save PNG** and **Save PDF** export the open sheet. **Save all four · PDF** collects the current selections. The studio renders one page per frame. Choose **Cancel** or press `Escape` between sheets to stop the export. Each A3 page is a lossless 3,508 × 4,961 pixel RGB drawing at 300 ppi. PDF text and lines are rasterized.

On a narrow screen, **Inspect** opens the readout and the detailed controls. Tap the readout below a drawing to get there on a phone. Turn the phone sideways for controls beside the drawing and a three-column inspector. A selection survives trips to other studies. Reloading starts a new session.

## Keys

| Keys | Action |
| --- | --- |
| `1` – `4` | Open Riser, Swarm, Drift or Loom |
| `V` | Switch between projections |
| `C` | Show both projections or return to a single view |
| Arrow keys | Move through records or picker results |
| `Space` or `Enter` | Toggle a switch, sweep, play or start from the endpoint |
| `/` in Loom | Search names and paths. Enter accepts the highlighted row. |
| `P` | Switch between dark and paper, or between paper and Carbon in Folio |
| `I` | Toggle the inspector on narrow screens |
| `R` | Reset the current study |
| `F` or `Escape` | Open or close Folio, or dismiss the active overlay with Escape |
| `N`, `D`, `A` in Folio | Save the sheet as PNG, the sheet as PDF, or all four as PDF |

The browser respects the system setting for reduced motion. You can also use [instant transitions](../web_field_studies/?reduced=1) or pass `--still` to the native app. Explicit playback and sweeping remain available.

## Build and run

Use **Blood 0.0.26** from the repository root. The native host uses the toolchain's `ui.Window`. The headless renderer can also produce a screen image, a standalone chart or print files.

```sh
out="$(mktemp -d)"
blood build field_studies.main --release --opt 3 -o "$out/studies"
"$out/studies" --study riser --output-dir "$out"
"$out/studies" --study swarm --second --png "$out/section.png"
"$out/studies" --study drift --compare --png "$out/paired.png"
"$out/studies" --study drift --cover "$out/chart.png"
"$out/studies" --study loom --plate "$out/loom.png"
"$out/studies" --study riser --outage --pdf "$out/outage.pdf"
"$out/studies" --carbon --book "$out/folio.pdf"
"$out/studies" --smoke
```

Use `--assets path/to/docs` to read assets from another directory. The window writes uniquely named files to the current directory or an existing `--output-dir`. The window title and standard error report the destination. Command-line export writes to the exact path passed. The smoke check reads four frames back from an offscreen window. It changes study by keyboard, opens Folio by pointer and closes it with Escape. It checks the active view, the pixel count and that the image changes each time.

```sh
blood run bm_wasm_build.main -- field_studies_surface
"$out/studies" --cover docs/web_field_studies/cover.png
python3 -m http.server 8000 --directory docs
```

Open [localhost](http://localhost:8000/web_field_studies/). Serve the files over HTTP so the browser can load the module and its nine local inputs. The module has no host imports. The [shared browser loader](../shared/blood_surface.js) passes bytes and input events to Blood, copies finished pixels to a canvas and hands completed files to the browser. The component libraries have no browser dependency.

## Native Mac bundle

To launch from Finder, package the native binary built above with its local snapshots and fonts. These commands create a locally signed app for the build machine. Keep the app in a writable folder. Folio saves next to the app, and the window title reports the saved path. The terminal flags `--assets` and `--output-dir` still take precedence.

```sh
bundle="$out/Field Studies.app"
contents="$bundle/Contents"
assets="$contents/Resources/docs"
mkdir -p "$contents/MacOS" "$assets/web_field_studies"
install -m 755 "$out/studies" "$contents/MacOS/field_studies"
install -m 644 examples/field_studies/Info.plist "$contents/Info.plist"
install -m 644 LICENSE "$contents/Resources/"
cp -R docs/fonts "$assets/"
cp -R docs/web_field_studies/data "$assets/web_field_studies/"
codesign --force --sign - --timestamp=none "$bundle"
codesign --verify --strict "$bundle"
open "$bundle"
```

## Reuse the parts

| Blood package | Start with |
| --- | --- |
| [bm_riser](../api/bm_riser.html) | Build a plant from anchors in metres, add switches and connect endpoints. Trace with an optional isolated switch index. |
| [bm_swarm](../api/bm_swarm.html) | Read ComCat CSV or construct events. Give the survey volume and alignment the same projected coordinates in metres. |
| [bm_drift](../api/bm_drift.html) | Use runs of equally spaced fixes. Split at gaps. A fleet can contain several runs per device. |
| [bm_lineage](../api/bm_lineage.html) | Give every node a unique path and use zero-based indices for its declared dependencies. Trace consumers or requirements. |
| [bm_folio](../api/bm_folio.html) | Draw onto a canvas. Use `png`, `pdf` or add multiple canvases to a `Book`. |
| [bm_field_studies](../api/bm_field_studies.html) | Reuse the individual views through `Desk`, or load the full `Studio`. |

For example, a host with a regional drifter archive can sample a cohort without opening a window.

```blood
fn day_twenty_two(bytes: [u8]) -> Vec<f64> {
    let distances: Vec<f64> = []
    let .Some(fleet) = bm_drift.Fleet.unpack(bytes) else { return distances }
    for track in fleet.cross(-69.0, .East) {
        if track.end() < 22.0 { continue }
        if track.sample(22.0) is .Some(point) { distances.push(point.km) }
    }
    distances
}
```

### Two views in a host application

A host can bind two panels to one model. This example draws the physical building and logical circuit in adjacent panels on a 1,440 × 552 canvas. Supply a `Desk` built with `Desk.new`, a station from `Station.read` and a selection from `station.initial()`. Resolve a click against the last drawn frame, then redraw both panels.

```blood
fn draw_site(mut desk: bm_field_studies.Desk, site: bm_field_studies.Station,
             selection: bm_field_studies.Riser, seconds: f64) {
    let left = bm_folio.Panel.in_rect(bm_folio.rect(0.0,0.0,720.0,552.0),1.0)
    let right = left.inset(720.0,0.0,720.0,552.0)
    desk.begin()
    desk.riser(left,site,selection,0.0,seconds)
    desk.riser(right,site,selection,1.0,seconds)
}

fn pick_site(desk: bm_field_studies.Desk, site: bm_field_studies.Station,
             mut selection: bm_field_studies.Riser, x: f64, y: f64) {
    if desk.target(bm_folio.pt(x,y)) is .Some(hit) {
        selection.operate(site,hit.action,hit.index)
    }
}
```

`Desk.begin()` clears last frame's targets and preserves the background cache. `Desk.target` returns the action, record index and clipping rectangle in canvas pixels. Hosts with unrelated models can use `hit.clip` to route each hit to its own panel. The [embedding tests](https://github.com/voidfab/bloodmagic/blob/main/examples/field_studies/src/embedded_tests.blood) show this with two independent charts.

### Full studio

For the full studio, read the nine paths returned by `bm_field_studies.asset_paths()` relative to the docs root. Pass the byte arrays in that order to `Studio.load`. The [native host](https://github.com/voidfab/bloodmagic/tree/main/examples/field_studies/src) and [WASM host](https://github.com/voidfab/bloodmagic/tree/main/web/field_studies_wasm/src) show the same frame loop.

- Give `Studio.load` and `Studio.resize` the canvas size in pixels. The optional density is the number of backing pixels per logical point.
- Forward pointer positions in canvas pixels, key names to `Studio.key` and committed text to `Studio.text` while `Studio.accepts_text()` is true.
- Supply monotonic seconds to `Studio.frame`. Present `studio.desk.c.pixels` as RGBA8 when it returns true. Continue calling it while `Studio.busy()` is true.
- When `Studio.file_size()` is positive, read `Studio.file_name()` and consume the bytes once with `Studio.take_file()`. For synchronous exports, call `Studio.plate` for a print canvas or `Studio.book` for the complete PDF.

When using the views on their own, call `Desk.invalidate()` after replacing a dataset to clear the cached background and pointer targets.

### Finished drawings

Keep a canvas for further edits with `canvas.png(300u32)`, `canvas.pdf()` or `book.add(canvas)`. If the drawing is complete, use `bm_folio.Canvas.into_png(move canvas,300u32)`, `bm_folio.Canvas.into_pdf(move canvas)` or `book.push(move canvas)`. Those calls reuse the RGBA storage for row filtering. Both paths produce the same bytes.

The [data notes](../web_field_studies/data/README.md) describe the inputs, units and the Blood commands to recreate the snapshots. The four supplied scenes use fixed regions and conventions. For a different site, adapt the scene and labels to the new bounds or use the underlying packages directly.

```sh
blood test bm_folio bm_riser bm_swarm bm_drift bm_lineage bm_field_studies bm_study_data field_studies field_studies_wasm bm_storybook --timeout 180
```
