# Interchange

Follow one run across a map, a time section and a timetable. Try [Midtown Manhattan](../web_interchange_studio/), the [indoor example](../web_interchange_studio/?sample=parcel) or just the [embeddable route strip](../storybook/?story=bm_route_trace).

## Follow a single run

Choose **Closer** or press **Shift + Page Down**. The first step centres the selected vehicle in the city. The second follows it to the next scheduled stop, or holds the current stop during a dwell. The third opens the time section on the same call. The small clock around the marker reads the seconds of the timetable.

**Wider** or **Shift + Page Up** retraces each step. At the top the previous view, service time and playback return. Escape restores them immediately. Drag the map or use the timetable controls to keep the displayed position and take over. While a service is off the clock the first step finds its nearest endpoint.

Try the [parcel schedule](../web_interchange_studio/?sample=parcel). A pause at the sorter has distinct arrival and departure times. At a stop with a single time, the expanded view shows the adjoining leg instead.

## Play a tour

Choose **Play tour** or press **G** to follow the selected run from departure to arrival in about 20 seconds. Watch the streets lift, read time down the section, then see distance along the diagram. The tour includes the longest scheduled wait between stops when the run has one. It works with your own schedule, too.

Space pauses or resumes. The left and right arrows step between views. **Exit** or Escape restores your time, camera, layers and playback. With reduced motion, each view holds still. **T** still chooses a run. The compact embedded timetable keeps its own playback controls.

## Follow a train

1. Open [the 7 at Times Square](../web_interchange_studio/?line=7&time=08:09:00). The ring marks the selected train. Its location also appears as the white point on the orange timetable trace.
2. Choose **Separate**. The building layer lifts away. Dotted lines join the stops to their positions on the surface. The spacing is schematic. Actual track depths are unknown.
3. Choose [Time](../web_interchange_studio/?line=R&view=section&time=08:09:00). The vertical axis runs from earlier to later. The solid orange trace follows one journey around the bends. The dashed route connects positions at the selected instant. Select another trace to follow that run.
4. Choose **Diagram**. Each route stretches to fit one row, preserving relative distances between stops on that route. Drag a marker backward. The clock, timetable and other markers move together.
5. Select **Stops** to see arrivals, departures and wait times in travel order. Choose any row to jump to that arrival. Play at 1× to observe a pause, or use the previous and next controls to step between arrivals. A flat segment on the lower chart represents time spent at the stop.

Run times come from a static [MTA weekday schedule](https://www.mta.info/developers). Positions between stops use uniform progress along the route. This extract omits services, calendar exceptions and disruptions. Check official information for travel. The city uses [NYC Open Data building footprints](https://data.cityofnewyork.us/City-Government/Building-Footprints/5zhs-2jue/about_data) on flat ground, with simplified roofs and illustrative façade marks. See the [data sources, terms and build instructions](https://github.com/voidfab/bloodmagic/blob/main/docs/web_interchange_studio/data/README.md).

## Controls

| Action | Mouse or touch | Keyboard |
| --- | --- | --- |
| Orbit | Drag empty space | Focus the map and use the arrows |
| Pan | Shift-drag, enable Pan or move two fingers | Shift and arrows |
| Zoom | Wheel, pinch or use the zoom controls | + or − on the map |
| Fit | Fit view | 0 on the map |
| Look down | Select N for north or Y for local coordinates | Focus the compass and press Enter |
| Choose a run | Select a trace or use the run menu | Tab to the run menu and use the arrows |
| Change time | Drag the chart or a marker | Tab to the chart and use the arrows to step by one second |
| Play or pause | Select the playback button | Space with the map focused |

Use the eye button for stop names, trails, wire intensity and route isolation. The studio respects reduced motion for view changes. Playback starts on request. **Time** isolates one route. Its extent includes the earliest and latest calls of runs intersecting the window, so it can extend beyond the lower chart. On very large schedules the section samples background traces and retains the selected run. The run menu still includes all trips.

When you choose another time, every train runs there by its own timetable. It waits at its stops, leaves the map at the end of its run, and draws the way that it has just covered behind it. A ring opens at each stop where a train calls. The clock itself is set at once, so you can go on working. Take hold of a marker and the trains stop where they are. With reduced motion they stand at the new time immediately.

## Let an agent work the page

An agent reads every control of the studio and works it the way a key or a finger does, with the same movement.

```js
const page = document.querySelector("canvas").bloodAgent;
await page.read();                        // every control, one on a line
await page.act("select route 2");         // Route E
await page.act("choose stops 3");         // the clock goes to the arrival there
await page.act("slider time 29400");      // seconds of the service day
await page.act("select view 2");          // the time section
```

The table `run` lists the trips of the route, `stops` the calls of the chosen trip, and `trains` everything that is out at this second. Rows are counted from one.

A person always goes first. While a finger is on the page or a panel is open, an agent can read but not act. **Hold agents** in the strip stops all of them. Before an agent saves a file, it has to ask. Of a schedule that you opened yourself an agent learns only that it is open. It can ask to read it, and you can take your permission back at any time.

## Bring a schedule

Use **Open** and **Download starter JSON** for the [parcel exchange file](../web_interchange_studio/data/parcel.json). It contains illustrative equipment, four conveyors and a reverse run. Edit a copy and open it in the same dialog. The studio reads the file locally and keeps the previous network if validation fails.

The smallest useful schedule can be just one path with two stops. Here the carrier waits for five seconds after midnight before travelling ten metres via a bend.

```json
{
  "version": 1,
  "name": "Night shift",
  "source": "Example",
  "coordinates": "metres",
  "window": ["23:59:55", "24:00:25"],
  "fixtures": [[-1, 1, 4, 2, 1.5]],
  "lines": [{
    "id": "A",
    "points": [[0, 0], [4, 0], [4, 6]],
    "stops": [
      {"id": "in", "name": "Intake", "vertex": 0},
      {"id": "out", "name": "Scale", "vertex": 2}
    ],
    "runs": [{
      "id": "A01",
      "first": 0,
      "reverse": false,
      "times": [
        ["24:00:00", "24:00:05"],
        ["24:00:15", "24:00:22"]
      ]
    }]
  }]
}
```

- **Geometry** accepts local `[x, y]` in metres or `"WGS84"` points in longitude, latitude order. Positive Y is up in plan view. Keep WGS 84 examples local to one area. The screen uses a tangent approximation around the first point. Distance uses the [workspace](./workspace.md) ellipsoidal calculation. Each geographic leg can be up to 100 km and each route up to 5,000 km.
- **Stops** reference zero-based vertices in strictly increasing order. Mark both endpoints. Keep adjacent points distinct. Stop IDs must be unique on a route. Line IDs and run IDs must each be unique across the network.
- **Runs** begin at a zero-based stop index. Each pair in `times` contains arrival and departure for the next stop in travel order, starting with `first`. Set `reverse` to walk toward smaller indices. A run can start or end partway along the path. Use a separate run after a reversal.
- **Time** uses one shared service day with two-digit hours up to 99. Keep arrival at or before departure. Each following arrival must be strictly later. Each run must overlap the window. The file carries no calendar or time zone conversion.
- **Fixtures** are optional for local metre files. Each tuple holds X, Y, width, depth and height. The origin is the lower XY corner on the ground plane. Use positive sizes from 0.02 through 10,000 m and origins within 100,000 m of zero on each axis. The studio draws these boxes using the same projection as the route.
- **Limits** are 8 MiB per file, 24 lines, 200,000 vertices, 512 stops per line, 8,192 runs, 400,000 calls and 32,000 fixtures. The importer accepts this JSON schema. To work from GTFS, extract contiguous stops on a shared shape first. The [Midtown builder](https://github.com/voidfab/bloodmagic/blob/main/scripts/build_midtown.py) shows one feed-specific conversion.

For untimed trail or survey paths in GPX and GeoJSON, use [Project Workspace](../web_project_studio/?dataset=trails).

## Embed the component

Try [two linked clocks](../route-pair.html), [download the source and runnable example](../components/bloodmagic-route-trace.zip) or choose **Download starter** in [Storybook](../storybook/?story=bm_route_trace). Extract the ZIP, run `python3 -m http.server 8080 --bind 127.0.0.1` from that directory and open `http://127.0.0.1:8080/`. The starter includes the illustrative parcel schedule, the Blood sources, the compiled WASM, a small shared browser loader and the fonts with their licenses.

Use **Open JSON** to load a version 1 schedule in local metres or WGS 84. Both charts change together after validation. Invalid input keeps the previous network. Reset restores the current schedule's starting selections. Reload the page to return to the parcel example.

Choose **Play tour** or press **G** to compare the current routes. It links the clocks, holds the first while advancing the second, compares the two arrivals and rejoins the clocks. Space pauses, the arrow keys step and Escape restores both cursors.

Choose a panel with 1 or 2. A opens the route list, T opens runs, arrows move through a list and Enter confirms. Escape closes the list. Use left and right to seek a second, Page Up and Page Down to move a minute, Space to play and L to link the clocks. Linked panels share time and retain their own routes. Tab reaches every control, and S turns the sound of the controls on and off.

### Use the Blood components

```blood
fn compare_routes(bytes: [u8]) -> Option<bm_timetable.Pair> fails {bm_timetable.Issue} {
    let schedule=bm_timetable.Schedule.read(bytes)?
    let time=schedule.start
    bm_timetable.Pair.new(move schedule,time,5.0)
}
```

`Pair.tick` takes elapsed seconds. After changing one cursor directly, call `pair.follow(leader)` with 0 or 1. For an embedded chart use `bm_instruments.trace_panel` and retain its `TracePlot` for hit testing. The complete `PairView` also manages two selectors and an independent playback clock per panel. Read [the shared view](https://github.com/voidfab/bloodmagic/tree/main/libs/ui/bm_instruments/src) or [the timetable reader](https://github.com/voidfab/bloodmagic/tree/main/libs/maps/bm_timetable/src).

With Blood 0.0.26, run these commands from the repo or the extracted directory.

```sh
blood pkg fetch
blood run instruments.main -- --pair --png routes.png
blood run instruments.main -- --pair --open schedule.json
blood test bm_instruments bm_route_trace instruments_wasm --timeout 180
blood run bm_wasm_build.main -- instruments_wasm
```

### Embed a single route

The [hosted panel](../web_interchange_studio/?embed=trace) uses the same Blood clock, hit testing and renderer as Interchange. For a static page, use the iframe below. **Open this run** carries the selected service second, line and trip into the full studio.

```html
<iframe title="Midtown route timetable" width="100%" height="520"
  src="https://voidfab.github.io/bloodmagic/web_interchange_studio/?embed=trace&amp;line=7&amp;time=08%3A09%3A00">
</iframe>
```

For an indoor example add `sample=parcel` and select line A, B, C or D. To load a private schedule from your own application, use the Blood [timetable](../api/bm_timetable.html) and [instrument](../api/bm_instruments.html) packages or serve your own copy of the starter.

**Migrating an existing embed.** The hosted `bm-route-trace` JavaScript custom element has been retired. The iframe replaces the visual embed. For programmatic control use `Schedule.read`, `Cursor.select_line`, `Cursor.select_run`, `Cursor.seek`, `Cursor.toggle` and `Run.at`. The iframe does not provide JavaScript methods or dispatch `tracechange`. The [previous interface and sources](https://github.com/voidfab/bloodmagic/tree/9f4557f/docs/components/trace) remain in Git history. The standalone Blood kernel is still available for integrations using its binary interface.

### Build the full studio

The [Interchange package](../api/bm_interchange.html) owns the journey, camera, interactions and drawing. [City geometry](../api/bm_map_city.html) handles the projected solids and depth buffer. The native example uses the Blood window host. Its interactive file chooser, save dialog and external links use macOS services. You can also pass a schedule and output filename directly.

```sh
blood run interchange_studio.main
blood run interchange_studio.main -- --query '?sample=parcel&view=split' --png parcel.png
blood run interchange_studio.main -- --open schedule.json --width 1440 --height 890 --png schedule.png
blood run interchange_studio.main -- --smoke
```

Use 1–4 to switch projections. A opens routes, T opens runs, S shows stops, V opens display options, O opens schedules and E opens exports. In the export dialog, use P for PNG, S for SVG, C for CSV, J for JSON or L for a link to a built-in run. Escape dismisses a panel.

## Use the Blood library

The dependency-free [bm_route_trace API](../api/bm_route_trace.html) takes packed triples. Call `valid_run` once before looking up times or positions on immutable data.

```blood
// Metres along the route, arrival and departure.
let calls: [f64; 9] = [
    0.0,  0.0,  4.0,
    42.0, 24.0, 32.0,
    82.0, 52.0, 52.0,
]
let marker = bm_route_trace.at_time(calls, 28.0)
let dwell = bm_route_trace.at_distance(calls, 42.0)
```

At 28 seconds the marker is stopped at 42 metres. Its valid time range is 24 through 32 seconds. Clamping the existing clock to this range when dragging back onto the stop preserves the dwell. Outside a run the lookup returns `.None`.

- `TraceChart.plot` writes two screen vertices per call with seconds in the third field. Clip the path at the chart edges. `TraceChart.time_at` converts a pointer X back into time and clamps it to the window.
- `TraceAxis.unfold` keeps distance values attached to screen positions throughout a transition.
- `hit_trace` interpolates the third field of the segment nearest the pointer. Use metres for a plan or seconds for a time trace.
- `time_section` takes a screen path in increasing distance order and calls in travel order. Each call must coincide with a vertex. Reserve at least the sum of the two input lengths in output words. The returned count covers every bend and both ends of each nonzero dwell.

## Export and verify

For the built-in examples, **Link to this run** reopens the selected run, view and scheduled second. The camera resets to fit the route. Local schedules stay on the device. Send the exported network file to share one.

**View PNG** renders the camera and timetable at 3600 × 2400. **Print sheet SVG** fits a fresh plan to the route and adds a ruler, stop sequence and chart. Long runs show up to 11 table entries around the selected call. **Run CSV** contains the full ordered stop list, dwell seconds and cumulative distance from this run’s first stop. **Network JSON** preserves the input schedule, including indoor fixtures. City geometry stays separate. Reopening the unchanged Midtown sample restores its building layer.

From the repository root, run the same Blood interaction and file tests used by the native and WASM hosts. The last command serves the local documentation.

```sh
blood test bm_map_city bm_timetable bm_route_trace bm_interchange interchange_wasm --timeout 180
blood run bm_wasm_build.main -- interchange_surface
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Open [Interchange on localhost](http://127.0.0.1:8080/web_interchange_studio/). Deep links accept `sample=parcel`, `line=R`, an optional `run` ID, `time=08:09:00` and `view=city`, `split`, `section` or `lines`. Add `reduced=1` for immediate changes. Both hosts use the Blood renderer and CPU projection. The older `software=1` option has no effect.
