# Survey history

[Measure the dome](../web_history_studio/) · [Inspect snow and ice](../web_history_studio/?mode=1&view=change&band=snow&a=2024-06-25&b=2024-11-07) · [Follow a station build](../web_history_studio/?mode=2&separate=1) · [Open your files](../web_history_studio/?mode=3)

Survey History holds a viewpoint and a probe fixed while you move through observations. **A** is earlier and **B** is later. Start with the [USGS dome section in Storybook](../storybook/?story=bm_map_time). Its 97 points sample one west–east row at 10 m intervals. The thin lines between the two selected profiles show intervening surveys. Drag the probe or use the arrow keys, then choose **Open section** to visit those dates and that position on the full 2 m grid.

On a host that supports HTTP byte ranges, a shared link opens the two selected dates at full resolution first. The coloured marks in **Loading timeline** show where they fall in the sequence. You can move the probe, change the threshold or drag the divider while the other dates arrive. Choose **Play tour** to start automatically once they are ready, or press Escape to cancel. If the connection drops, **Retry** resumes the missing dates while keeping the comparison open. A host that serves whole files opens the complete timeline in one download.

For instrument readings at a fixed station, open [Field Signals](./signals.md). It keeps the sample clock, units and missing values for each channel and can align observations with individual radar rays.

## Compare two dates

1. Pick A and B in the date menus. Drag along the timeline to change B. Shift-drag to change A. Each tick is one observation. Spacing on the timeline shows sequence, so a large gap in calendar time still occupies one step.
2. Use **Wipe** to draw A on the left and B on the right. Drag the divider or focus it and use the arrow keys. **Change** measures the pair. **Surface**, **Image** or **Model** isolates B. The two readings and profile remain available in all three views.
3. Select a point or focus the drawing and use the arrow keys. Drag in the lower-right profile to move along the selected row. The timeline shows the value at that point through time. Gaps mark missing readings.
4. Drag to orbit in 3D, Shift-drag to pan, and scroll or pinch to zoom. In plan view, drag to pan. **F** frames the study. **D** opens Display, **H** toggles annotations and **E** opens Export. **Space** plays or pauses. **[** and **]** step B through observations.

Links to the examples remember the pair, projection, comparison, divider and selection. A local study keeps its files, dates, field coordinates and equipment tags out of the link. Choose **+ Local** to edit the window or clear the selection. Switching to an example releases the imported series.

## Open a guided tour

In [Survey History](../web_history_studio/), choose **Play tour** or press **T**. Space pauses the tour, the arrow keys change stops and Escape restores the comparison. The same controls work on desktop. In **Help**, adjust the interval for observation playback. This leaves the tour timing unchanged.

The browser draws the same Blood view as the desktop application. The shared [browser loader](../shared/blood_surface.js) transfers input, presents the pixels and handles file and network requests. It loads only the selected dataset. The local panel starts without any example data.

## Let an agent work the page

An agent reads every control of the study and works it the way a key or a finger does, with the same movement. The front passes over the ground, the building grows from its foot, and a view turns to its new place.

```js
const page = document.querySelector("canvas").bloodAgent;
await page.read();                           // every control, one on a line
await page.act("choose later 2005-06-15");   // the front sets off over the ground
await page.act("slider yaw 60");             // degrees
await page.act("choose study Station");
await page.act("choose equipment CAM-202");
```

The charts `sample` and `row` and the table `totals` give the readings of a survey, `stages` and `equipment` those of a building. Columns, rows and dates are counted from one. A place without a measurement says `No reading`, and it has no change.

A person always goes first. A finger on the page stops a turn where it is, and while it stays there or a panel is open, an agent can read but not act. **Hold agents** in the strip stops all of them, and Tab reaches it after the last control. Opening and saving files stays with the person, and an agent has to ask before it closes surveys that the person opened.

## Run the desktop studio

The [History studio](../api/bm_history_studio.html) owns the file selection, menus and exports. [History view](../api/bm_history_view.html) supplies the workbenches, so a standalone application can put them in a different layout. Run these commands at the repository root.

```sh
blood run history_studio.main
blood run history_studio.main -- --query '?mode=2&tag=CAM-202&separate=1' --tour
blood run history_studio.main -- --query '?mode=1&band=snow' --plate snow.png
blood run history_studio.main -- --powell --window 2048 5120 1024 --pdf powell.pdf
```

**O** opens local files and **E** opens Export. Use **+ Local** to edit an accepted crop. A failed or cancelled replacement keeps the last accepted comparison available.

The examples load only the requested dataset. The desktop host uses the three fonts and the sample files under `docs`. Use `--assets path` to point to another copy. On macOS the file dialogs use the system picker. You can pass `--open` once per file on the command line. Only `--powell` or a deliberate **Read headers** action requests remote imagery. The native transport uses the system HTTPS client at `/usr/bin/curl` with header reporting (7.84 or newer). It omits credentials and refuses redirects. The local reader seeks to the required file ranges and checks the file version before and after each read.

Try a round trip with real elevations. The file names carry their acquisition dates, so opening them in reverse order still compares February 2005 to July 2007.

```sh
dates='?mode=0&a=2005-02-21&b=2007-07-05'
blood run history_studio.main -- --query "$dates" --earlier dome-2005-02-21.tif
blood run history_studio.main -- --query "$dates" --later dome-2007-07-05.tif
blood run history_studio.main -- --open dome-2007-07-05.tif --open dome-2005-02-21.tif --report pair.json
blood run history_studio.main -- --open dome-2007-07-05.tif --open dome-2005-02-21.tif --window 96 110 250 --png crop.png
```

The full pair has 732,954 m² in common and about 27.78 million m³ of net gain. A new local study initially centres its probe, so the point readings can differ. A file name with an ambiguous date leaves the date for you to fill in. Only pass `--confirm-alignment` after checking the shared datum for untagged heights or verifying the common origin, axes and floor names of Blueprint revisions.

- **Screen** uses `--png` with optional `--width` and `--height`. **Plate** uses `--plate` for a 3840 × 2160 PNG or `--pdf` for a 16 × 9 inch print.
- **Data** uses `--report` for JSON, `--timeline` or `--section` for CSV, and `--change` for the difference GeoTIFF. For plans, the section table lists placement changes. `--earlier` and `--later` export registered GeoTIFFs or editable projects for the simulated build.
- **Checks** use `--smoke` for a headless native window and `--profile` for CSV timings of input and painting. The profile reports per-frame allocations and process peak RSS separately. It checks that sixty idle ticks leave the pixels alone. The timer excludes window presentation, disk reads and the pixel checksum.

## Measure elevation change

The [dome](../web_history_studio/?mode=0&view=change) is a 960 m square in NAD83 / UTM zone 10N (EPSG 26910). Heights are metres in NAVD88 (EPSG 5703). Ground in the warm colours of young rock rose from A to B, darker blue ground fell. A change of date passes over the ground as a front: on one side stand the old dates, on the other the new ones. The threshold controls the coloured area. Net volume integrates the entire signed difference, including small changes inside the band.

Each cell splits on its southwest–northeast diagonal. A triangle contributes only if all three vertices have heights on both dates. The calculation clips partially changed triangles at the threshold and integrates gain and loss separately. Common area means horizontal area. Two dates with no shared triangles have no net volume. The probe can still report two valid heights at an isolated point.

For September 2000 to 5 July 2007, the default crop has **849,964 m²** of shared ground and about **+73.2 million m³** of net surface change. This describes the difference between measured surfaces in the crop. Ice, snow, erosion, survey error and different coverage all affect the result. A lava volume estimate needs additional interpretation.

The source is [USGS Open-File Report 2008–1169](https://pubs.usgs.gov/publication/ofr20081169), J. A. Messerich, S. P. Schilling and R. A. Thompson. All 27 models come from aerial photogrammetry. The September 2000 baseline has 10 m samples. The 26 later models have 2 m samples. The [metadata](https://pubs.usgs.gov/of/2008/1169/downloads/MSH_OFR-1169.met) and [supplement](https://pubs.usgs.gov/of/2008/1169/downloads/MSH_INFO.zip) disagree on the September day, so the studio retains month precision and displays a range of possible elapsed days. The crop uses bilinear interpolation where necessary and stores heights to the nearest centimetre. Storage precision does not establish survey accuracy.

To play a change in the shape of the summit, [compare the 2,275 m contours in Daybreak](../web_daybreak/?level=2275&compare=1). Open **Files** to take the interpolated vertices back to a map. The [Daybreak guide](./daybreak.md) explains how a loop is selected when a ridge splits.

## Interpret satellite colour

The [seven 2024 scenes](../web_history_studio/?mode=1) use [Sentinel-2 Level-2A COGs](https://registry.opendata.aws/sentinel-2-l2a-cogs/) for tile 10TES. **Contains modified Copernicus Sentinel data 2024.** Open **Help** for the Earth Search records for A and B.

**RGB** applies one fixed display curve to the 10 m red, green and blue bands. The change value is the root mean square of the three channel differences on a 0–255 display scale. Lighting, atmosphere and season can all change this number. The profile and the timeline show displayed luma.

**Snow** compares [scene classification](https://custom-scripts.sentinel-hub.com/custom-scripts/sentinel-2/scene-classification/) class 11, snow or ice. A 20 m class label applies to four 10 m centres. Fractions use centres retained on both dates. Orange indicates class loss, blue indicates gain, and light grey indicates snow or ice on both dates. Hatching marks gaps. Strips below the profile show class 11 at A and B. White ticks on the timeline mark that class at the probe.

The default mask keeps classes 4, 5, 6 and 11. Turn off **Strict mask** to include 2 and 7 too. Both settings exclude cloud, cloud shadow, cirrus, defective and missing data. Compare [strict](../web_history_studio/?mode=1&band=snow&view=change&a=2024-06-25&b=2024-11-07&mask=strict) and [standard](../web_history_studio/?mode=1&band=snow&view=change&a=2024-06-25&b=2024-11-07&mask=standard) on 25 June and 7 November. Class loss changes from 1,075 of 499,992 paired centres to 31,314 of 589,804. Check shadow coverage before interpreting any apparent retreat.

## Register dated rasters

1. Choose [**+ Local**](../web_history_studio/?mode=3) and select 2–32 GeoTIFFs together. Use either single-band elevation files or 8-bit interleaved RGB or RGBA orthophotos. The Sentinel classification layer belongs to the included satellite example. RGB images alone cannot provide those labels.
2. Supply acquisition dates as `YYYY-MM-DD` or `YYYY-MM`. Check the suggestions from the filenames. Dates must have a definite order. A day and its enclosing month overlap. The optional coordinate epoch describes the reference frame independently of the capture date. Apply any required coordinate transformations first.
3. Use one projected EPSG code throughout. Supported UTM codes are 32601–32660, 32701–32760, 26901–26919 and 6328–6348. Reference pixels must be square and north up. Other images can have different spacing, rotation and grid origins. Survey History applies their affine transforms. Check ground control with the [survey control guide](survey-control.md) before interpreting the result.
4. For elevations, verify the source units. The reader honours scalar GDAL scale, offset and unit metadata. It converts metres, international feet and US survey feet to metres. Conflicting vertical reference codes block comparison. When a code is missing, confirm that all heights refer to the same datum. A change in vertical datum requires a separate transformation.
5. Pick the grid with the reference radio button. Drag the square or set a zero-based column, row and side. Windows span 2–1,025 samples per side, with at most 8,388,608 output samples across the series. **Compare surveys** reads full-resolution data for the window. Elevation uses bilinear sampling and leaves gaps wherever a required neighbour is missing. RGB uses nearest neighbours and requires two fully opaque observations.

Use **Choose files** or drop a batch onto the studio. Local data stays on the device. For remote sources, enter one public HTTPS address per line under **Public GeoTIFFs** and select **Read headers**. Requests omit credentials and refuse redirects. The host must allow cross-origin byte ranges and expose `Content-Range`. If requests fail, download the files and open them locally. Shrink the crop or use tiled sources if the selected blocks exceed the read budget.

To try this with real measurements, open [two USGS flights](../web_history_studio/?mode=0&a=2005-02-21&b=2007-07-05). Export **A** and **B** as elevation GeoTIFFs. Select those two files together in **+ Local**, use the full square and compare. The new study should cover the same ground as the original pair.

## Try an external archive

Choose [**+ Local**](../web_history_studio/?mode=3), then choose **Use Lake Powell example**. Inspect the three HTTPS addresses and click **Read headers**. This contacts the public Sentinel archive on Amazon S3. Review the 1,024 × 1,024 window at column 2,048 and row 5,120 or move it to a different branch of the reservoir. Choose **Compare surveys**.

The three [Sentinel true-colour images](https://registry.opendata.aws/sentinel-2-l2a-cogs/) cover [17 April](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_12SWG_20230417_0_L2A), [28 June](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_12SWG_20230628_0_L2A) and [5 August 2023](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_12SWG_20230805_0_L2A). **Contains modified Copernicus Sentinel data 2023.** The reader uses a small overview for positioning, then requests the blocks that intersect the window. Compare the water and exposed banks in Wipe before measuring RGB differences. Changes in colour alone cannot tell you the water level.

For another site, paste the public `visual` asset links ending in `TCI.tif` from [Earth Search Sentinel-2 items](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a). Use matching UTM zones and overlapping coverage. The archive permits range requests but hides the range header in some browsers. For these immutable objects only, the reader can also verify an initial HEAD response, matching modification time, HTTP 206 status and exact byte counts. Other hosts must expose `Content-Range`.

## Compare plan revisions

[Cascade 17](../web_history_studio/?mode=2&view=change&separate=1) is a fictional six-level station with 256 placements. All ten construction dates are illustrative. Choose **Plan** for one level, or use **Display** to separate the floors in 3D. Select a floor bar or equipment tag. Orange lines appear at B and dashed blue lines disappear. A later date builds from the ground up, and an earlier one takes down from the top. A revised placement may occupy two positions. Click either marker to inspect that version.

To try your own comparison, save two or more calibrated [Blueprint Studio projects](blueprints.md#export-and-reopen) as `.blueprint.json`. Open up to 32 together, with a combined size up to 96 MiB. Check their dates, origin, axes and level names. Every traced layer counts even when hidden in the editor. Raster underlays, text labels and external routes are omitted. The comparison uses registered project metres.

- Floors match by name and placements by tag, ignoring case. A change of tag counts as a removal and an addition.
- A tag with changed position, level, heading, type or fixture settings counts as revised. A floor rename changes the matching frame for that floor.
- Edges match by floor and unordered endpoints rounded to millimetres. Reversing a line preserves the edge. Splitting a line changes its endpoints.
- The timeline tracks placements, or unique edges when the series has no placements. The A and B projects exported from the example can also be reopened in Blueprint Studio.

## Export and audit

**Export** provides a 3840 × 2160 PNG, a 16 × 9 inch PDF, a measurement report in JSON and two CSV tables. Raster tables contain a time series at the probe and a west–east section. Plan tables contain revision totals and placement changes with before and after coordinates.

While dates are loading you can save the section CSV and all three GeoTIFFs. The report, probe CSV and print plates include the full timeline, so they stay pending until every observation is present.

The A and B GeoTIFFs share the comparison grid. The transform starts at the upper-left pixel corner. Elevations are floating-point metres. NAVD88 is tagged on absolute heights when known. Keep the JSON alongside the rasters for the coordinate epoch, vertical code and original transforms. The change GeoTIFF holds B minus A in metres, RGB distance, or snow-class change (−1 lost, 0 unchanged, +1 gained). Missing pairs are NaN. The change layer retains values inside the threshold and carries a measurement name to distinguish it from absolute heights.

## Use the Blood library

[`bm_map_time`](../api/bm_map_time.html) accepts registered arrays in row-major order. Here the signed difference runs from −2 m on the west to +2 m on the east. The cell spans 4 m². A 1 m threshold leaves 1 m² on each side beyond the band. Rise and fall each integrate to 2 m³.

```blood
let grid = bm_map_time.SurveyGrid {
    columns: 2u32, rows: 2u32, cell_m2: 4.0
}
let a: [f32; 4] = [1.0; 4]
let b: [f32; 4] = [-1.0, 3.0, -1.0, 3.0]
let delta: [f32; 4] = [0.0; 4]
let change = grid.compare(a, b, 1.0, mut delta)
```

Use `Acquisition.bounds` and `elapsed` for Gregorian dates. Day zero preserves month precision. Use `compare_rgba` for display colour. The WebAssembly bridge has no host imports. The browser keeps one bounded row of pair results for the selected A and threshold and prepares later observations in a worker when available.

### Load a dated series

[`bm_survey_pair`](../api/bm_survey_pair.html) keeps the original dates, sample centres, units, transforms and masks with the registered grid. To compare the included USGS surveys, pass the bytes of `dome.json` and `dome.bin` to `dome`. The first survey has month precision. Use the elapsed range when reporting a rate.

```blood
let series = bm_survey_pair.dome(index, archive)?
let comparison = series.compare(0, 26, 5.0)?
let elapsed = series.elapsed(0, 26)
let surface = series.geotiff(26)?
let change = series.difference(0, 26)?
```

The two dates share 213,413 elevation samples and 849,964 m² of measured triangles. The signed volume is about +73.22 million m³. The 5 m threshold applies to reported areas, leaving every valid height difference available in `comparison.field`. Each missing value stays missing in the export. The elevation file carries NAVD88. The signed difference is a separate measurement band that the elevation reader rejects.

For `snow.json` and `snow.bin`, call `sentinel`. Call `series.mask(.Strict)` to exclude topographic shadow and unclassified pixels. Calling `series.mask(.Standard)` restores them. The third argument to `series.difference(a, b, true)` selects the snow and ice band. A value of +1 marks gain, −1 marks loss and 0 marks unchanged class membership. Missing observations remain gaps.

### Open a selected pair first

For the two included archives, call `bm_survey_pair.Archive.open(index, .Surface, "2005-09-01", "2005-12-15")` or use `.Image` with Sentinel dates. A [shared view](#restore-a-shared-view) can also call `address.archive(index)` to select the same pair. If the original index has no byte offsets, read the file in full.

1. Use `book.next()` to get a byte offset and count. Pass that interval to `book.accept(data)`. It verifies the compressed bytes against the index and decodes each member within one frame’s size limit. A failed read leaves that request in place.
2. When `book.loaded() == 2`, call `bm_history_view.Study.new(book.take_pair()?)?` once. The study owns the two full-resolution observations. Call `study.model.restore_link(address)` to apply a shared probe and display settings.
3. Keep reading while `book.next()` returns an interval. The optional last argument to `study.draw` is `bm_history_view.TimelineProgress {loaded:book.loaded()}`. A board can supply a nonzero `retry` target when reads stop.
4. Once `book.loaded() == book.count()`, call `study.finish(mut book)`. The same two rasters retain their camera, divider, mask and selection. A host without a board can call `book.finish(mut series)` to get the two new chronological indices.

[Studio](../api/bm_history_studio.html) handles those steps. For a streaming host, read the asset slots in `studio.deferred()` and ask `studio.file_range(slot)` for an optional interval just before each request. Pass the response to `studio.supply(slot, bytes)`. A whole response is valid even for a range request. Supply an empty slice on failure. Always recheck the mask after delivery or input, and discard cancelled responses. A desktop host can also use `studio.want_files()` and deliver whole assets in either order.

### Use your own aligned arrays

Use `Series.registered` when an instrument or a reader has already put every observation on the same square UTM grid. The caller supplies one projection, one horizontal grid and a common vertical reference. For different grids, follow [Register a GeoTIFF window](#register-a-geotiff-window).

The first sample is at the given west and north coordinates. Columns run east, rows run south. `grid.step` describes the common grid and each observation's `spacing` records its source resolution. Enter heights in metres and use NaN for a missing value. This example raises all four corners by 1 m.

```blood
fn aligned() -> bm_survey_pair.Series fails {bm_survey_pair.Issue} {
    let grid=bm_survey_pair.Grid {n:2,step:4.0,west:500000.0,north:4500000.0,epsg:32610}
    let frames:Vec<bm_survey_pair.Observation>=[]
    for j in 0u64..2 {
        let .Some(stamp)=bm_survey_pair.Stamp.read(["2026-01","2026-02"][j])
            else {fail bm_survey_pair.Issue.Date}
        let z=Vec.filled(4,100.0f32+j.to_f32())
        frames.push(bm_survey_pair.Observation {stamp:move stamp,spacing:4.0,z:move z})
    }
    bm_survey_pair.Series.registered(move grid,move frames,.Surface)?
}
```

Give observations in chronological order. Month-only dates are valid when their possible days do not overlap. For imagery use `.Image` and four bytes per centre in `pixels`, with alpha 255 for a valid observation. You can also supply one Sentinel-2 scene classification code per centre on every date. In that case the class mask determines validity. Set unmeasured codes to zero. The constructor computes the sample counts and marks the series as local.

To compare a sequence without allocating a new difference grid each time, use `series.compare_into(a, b, threshold, mut comparison)?` after the first `compare`. Read the output only after a successful call.

### Register a GeoTIFF window

Use [`bm_geotiff`](../api/bm_geotiff.html) to inspect each source. The reader supports tiled and stripped elevations, interleaved RGB and RGBA, internal masks, compatible overviews and JPEG colour tiles. It accepts a complete file or a directory prefix with the file's exact byte length. Keep the prefix and total length associated with the same file throughout the read.

1. Call `bm_geotiff.raster(bytes)` on each file. Use `bm_survey_pair.Source.from_raster` and the acquisition date to construct each `Survey`. If the file omits its height unit, supply the unit explicitly. `date_hint` suggests a date only for an unambiguous name.
2. Pass the surveys to `Registration.plan`. The reference index refers to the input order. Column and row start at zero. The grid origin is the centre of the first sample. Confirm a shared vertical datum only after checking the sources. If any source omits that metadata, the exported vertical code remains unspecified.
3. Each `next()` returns a source index and the source window with interpolation margins. Read that window and call `accept`. The plan handles acquisition order. Finish the plan to get the registered series, then call `first_pair` and `centre` to find an opening comparison with common coverage.

This example accepts two complete elevation files with a north-up reference grid. Both need coverage at the requested window. The inputs can arrive in either date order.

```blood
let a = bm_geotiff.raster(before)?
let b = bm_geotiff.raster(after)?
let list: Vec<bm_survey_pair.Survey> = [
    bm_survey_pair.Survey {source: bm_survey_pair.Source.from_raster(a), date: "2024-04"},
    bm_survey_pair.Survey {source: bm_survey_pair.Source.from_raster(b), date: "2024-10-17"}
]
let plan = bm_survey_pair.Registration.plan(move list, 0, 0, 0, 256)?
while plan.next() is .Some(job) {
    let pixels = if job.index == 0 {
        a.read(before, job.window)?
    } else {
        b.read(after, job.window)?
    }
    plan.accept(job.index, pixels)?
}
let series = plan.finish()?
```

To recognise a public Sentinel-2 colour scene, pass its full URL to `Scene.for_url`. For example, `Scene.for_id("S2A_12SWG_20230417_0_L2A")` resolves the Lake Powell scene from 17 April 2023. Use the resulting ID and date for the survey. The plan checks the expected UTM zone and the series carries the applicable Copernicus credits.

For remote data, call `raster(prefix, length)`, then `reader(prefix, job.window)`. Each `Reader.next()` gives a byte offset and length. Read exactly that span, verify the response against the same object version and pass its start and bytes to `Reader.accept`. `Reader.finish` yields the same pixels as a local read. Bound each request to the advertised span. One window can use at most 8,388,608 pixels, 65,536 blocks, 64 MiB per block and 256 MiB of block work.

### Reuse a set of directory prefixes

[RasterSet](../api/bm_survey_pair.html) keeps the directories across crops and opens one full-resolution source window at a time. Use this path for a local file picker, a range-capable object store or a native host with its own cache. The caller keeps the file handles. Load the first 64 KiB of each file, or the full file if smaller. If a directory needs more bytes, extend the prefix up to 4 MiB. Pass the exact file size to `add`. Keep the labels and input handles in the same order.

```blood
fn index_pair(move first:Vec<u8>,length_a:u64,move second:Vec<u8>,length_b:u64)
        -> bm_survey_pair.RasterSet fails {bm_geotiff.Issue} {
    let index=bm_survey_pair.RasterSet.new()
    let _=index.add(move first,length_a)?
    let _=index.add(move second,length_b)?
    move index
}

fn start_crop(mut index:bm_survey_pair.RasterSet,x:u64,y:u64,side:u64)
        fails {bm_survey_pair.Issue} {
    let labels=[bm_survey_pair.Label {date:"2024-02"},bm_survey_pair.Label {date:"2024-09-16"}]
    index.start(labels,0,x,y,side)?
}
```

- `source(i)` gives the size, coordinate system and reference eligibility. `preview(i)` offers a small overview for positioning if one fits. All measured samples come from level zero.
- Call `index.next()` after starting the crop and again after accepting each block. It processes any data already in memory. For a returned request, read `request.span.length` bytes from `request.span.start` in the original file at `request.index`. Keep the request alongside the bytes and call `index.accept(request,bytes)`. Verify the length and object version at the transport boundary.
- When `next()` returns `None`, call `index.finish()` to get the checked series. Every date needs common coverage with the reference survey. The default budget allows 64 MiB of sample blocks per date and 192 MiB for the series.
- A valid replacement crop or `cancel()` invalidates pending requests. Cancel outstanding transfers in the host as well. A short block can be retried on the same request. A failed result cannot replace the visible series.

`bm_history_view.lake_powell()` returns the three scene IDs, dates and addresses in the [Lake Powell example](#try-an-external-archive). Let the user review the sources before reading them. Supply their IDs as `Label.scene` and set the series title to `Lake Powell`. For the documented window, **Play tour** compares the three dates and marks a bank along row 495. Other windows retain the general survey tour.

### Drive a file picker and preview

[`bm_history_view.Intake`](../api/bm_history_view.html) owns one selection of GeoTIFFs or Blueprint revisions. Your host keeps the files and supplies slices on request. The example assumes two USGS flights exported from the included dome study. For large files, replace the two in-memory slices with reads at the requested offsets.

```blood
fn prepare(first_bytes:u64,second_bytes:u64) -> bm_history_view.Intake
        fails {bm_history_view.ImportIssue} {
    let files=[
        bm_history_view.LocalFile {name:"flight-2005-02-21.tif",bytes:first_bytes},
        bm_history_view.LocalFile {name:"flight-2007-07-05.tif",bytes:second_bytes}
    ]
    bm_history_view.Intake.local(1,files)?
}

fn serve(mut job:bm_history_view.Intake,first:[u8],second:[u8])
        fails {bm_history_view.ImportIssue} {
    while job.next()? is .Some(request) {
        let lo=request.span.start
        let hi=lo+request.span.length
        let bytes=if request.index==0 {first} else {second}
        if hi>bytes.len() {fail bm_history_view.ImportIssue.File}
        let _=job.reply(request.token,bytes[lo..hi])?
    }
}

fn flight_window(first:[u8],second:[u8]) -> Option<bm_history_view.Payload>
        fails {bm_history_view.ImportIssue} {
    let job=prepare(first.len(),second.len())?
    serve(mut job,first,second)?
    let crop=job.draft()?
    crop.x=100
    crop.y=100
    crop.n=256
    job.start(crop)?
    serve(mut job,first,second)?
    job.take()
}
```

Use a new nonzero batch number for every file selection. Keep the input files in their original order. The returned study sorts the dates. Use the following steps to put an editor between the two calls to `serve`.

1. Show `job.name(i)` and `crop.dates[i]` together. The operator can correct ambiguous dates and supply missing height units. If `job.confirmation()` is true, ask them to verify the datum or the project frame before setting `crop.confirmed`.
2. For rasters, call `job.locator(crop.base)` to get the positioning chart. If `job.preview(crop.base)` returns true, service the new requests and pass the pixels from `job.image()` to `locator.install`. The chart works with a grid outline when the source has no suitable overview. Changing the grid with `job.centre(mut crop,i)` resets the window. Create a fresh locator for that source.
3. Call `locator.panel(mut board,panel,crop,id)` with a unique nonzero target ID. On a drag over this target call `locator.place(mut crop,point)` with a canvas pixel. `locator.resize(mut crop,n)` resizes around the centre. `locator.limit()` is the maximum side. The window remains in source pixels even if the preview dimensions are rounded.
4. Call `job.start(crop)` when ready and service the pending reads. Replace the active view only when `job.take()` returns a complete `.Survey(series)` or `.Plans(history)`. Retain the intake and the approved draft to try another window. `job.cancel()` stops pending work. A late `reply` returns false. Also cancel the transfer in your host.

For public Cloud Optimized GeoTIFFs, use `Intake.remote(batch,text)` with an operator-approved list of HTTPS addresses. Use one URL per line. This constructor does no I/O. Avoid putting private file paths or URLs in a query string or report.

- Read the exact interval at `request.address` using a single HTTP range. Disable credentials, redirects and referrers. Enforce the requested byte limit while streaming the body. A zero length requests an uncached HEAD with no body.
- Supply the token, response bytes and [`RangeHeaders`](../api/bm_survey_pair.html) to `reply`. Copy the status, Content-Range, Content-Length, ETag, Last-Modified, Cache-Control and Content-Encoding fields. Set `cors` only for a cross-origin response filtered by the browser. Use empty strings for hidden fields. An incomplete object must expose a stable ETag or Last-Modified.
- The exact public Sentinel TCI assets have an additional check for hidden ranges. An initial partial response waits for a HEAD request to the same address. Both replies must advertise immutable caching and the same modification time. The response lengths must agree with the requested interval and total object size.
- Headers grow from 64 KiB to at most 4 MiB per file. An overview uses up to 1,048,576 pixels and 16 MiB of data. Neighbouring overview blocks can share one request. The host still verifies one version for the whole study.

### Register dated plans

[`bm_plan_history`](../api/bm_plan_history.html) accepts plain or gzipped [Blueprint Studio exports](blueprints.md#export-and-reopen). Use a common project origin and axes, calibrate every sheet and check the floor names across files. The last argument to `plan` records this confirmation. The library cannot infer it from two unrelated drawings.

```blood
fn placement_changes(a:[u8], b:[u8]) -> bm_plan_history.Counts fails {bm_plan_history.Issue} {
    // Both files already use the same project origin, axes and level names.
    let r=bm_plan_history.Registration.plan(["2025-07-24","2025-10-09"],true)?
    r.accept(0,a)?
    r.accept(1,b)?
    let history=r.finish()?
    let comparison=history.compare(0,1)?
    comparison.counts
}
```

For files supplied out of order, `r.next()` returns the original source index needed next. Pass that index and the corresponding bytes to `accept`. The result of `finish` uses chronological indices. A month covers all of its days. Two overlapping date ranges are ambiguous and fail before decoding. For each file, the larger of compressed and expanded length counts toward the 96 MiB total for the series. The index admits up to 32 floors, 1,600,000 source segments and 450,000 distinct lines.

Use `history.track("CAM-202")` to find an instrument. Pass its index to `history.select(comparison, index, true)` for the earlier location or omit the last argument for the later one. Each selection identifies the floor and an optional index into `history.placements`. A [placement](../api/bm_blueprint.html) can build its own 3D wireframe using `wireframe()`. A door retains its opening percentage and a camera retains its pan and tilt. Coordinates stay in registered metres when the viewer separates the storeys.

`bm_plan_history.cascade(bytes)` reads the [bundled Cascade 17 project](../web_project_studio/data/cascade.blueprint.json.gz) into an illustrative ten-stage timeline. For a working example of the function above, supply `cascade_project(bytes, 6)` and `cascade_project(bytes, 9)`. There are 54 unchanged placements and 202 additions. The two project files retain editor data, including view presets. Only share a full project when you intend to share that information.

## Build an interactive comparison in Blood

[Station](../api/bm_history_view.html) places the registered drawing, floor list, equipment inspector, date controls and tour inside a [Board](../api/bm_surface.html). Create the view once, then pass it elapsed seconds and the user's motion preference each frame. The following example takes the compressed Cascade 17 bytes.

```blood
fn station(raw:[u8]) -> bm_history_view.Station fails {bm_plan_history.Issue} {
    let h=bm_plan_history.cascade(raw)?
    let view=bm_history_view.Station.new(move h,100)?
    let _=view.model.dates(7,9)
    let _=view.model.find("CAM-202")
    view.model.style.view=.Change
    view.model.separation=0.32
    move view
}

fn show(mut view:bm_history_view.Station,mut board:bm_surface.Board,
        now:f64,reduced:bool) {
    let _=view.tick(now,reduced)
    let area=board.bounds()
    board.begin()
    view.draw(mut board,area)
}
```

For your own series, pass the result of `Registration.finish()` to `Station.new`. Reserve eight consecutive board target IDs, starting at 100 in this example. Draw into the same rectangle you show on screen. Pass pointer events in canvas pixels to `view.pointer(board, event)`, and route wheel events to `view.wheel(event)`. Pass keys and focus changes to `view.key(name, shift)` and `view.tab(board, back)`. The return value tells the host whether the component handled the event. Read `view.announcement()` after navigation. Call `view.cancel()` on resize or loss of focus.

- **Play tour** or **T** starts the walkthrough. Space pauses it, Left and Right change steps and Escape restores the prior comparison. Direct manipulation keeps the current tour view.
- Select the tag above the equipment drawing or press **G** to search by tag, type or zone. Left and Right move between result pages. Enter opens an exact tag or the first result on the page. Press Escape to cancel. If the host supplies mobile text input, enable it when `view.searching()` is true and forward commits to `view.append_search(text)`.
- **Play** advances date B. The date buttons choose A and B. Drag on the timeline to set B, or hold Shift to set A. Brackets step B.
- **Wipe**, **Change** and **Model** use the same camera. **Plan** isolates one storey. **F** reframes it. Drag the enlarged equipment view to rotate it independently.
- For a smaller integration use `Model.camera`, `Model.draw` and `Model.pick`. [WireDetail](../api/bm_blueprint_view.html) draws a single placement at a fitted or fixed scale. The `Interval` and `Track` controls also work with numeric observations. Give missing values as `.None` to leave a gap.

### Plot a single elevation transect

The [Storybook profile](../web_history_studio/section.html) loads a compact JSON file with 97 readings for each of 27 flights. To draw the same section from an existing [registered series](../api/bm_survey_pair.html), take every fifth sample of row 264. This gives a 10 m step on the USGS grid. A probe at index 36 selects column 180. Draw after `board.begin()` and pass the control ID to your pointer handling code.

```blood
let .Some(profile) = bm_history_view.Transect.from_row(series, 264, 5) else { return }
if profile.select(0, 26, 36) {
    profile.plot(mut board, panel, 1u32)
}
```

For measured lines from another source, supply dated `HeightProfile` values to [Transect.new](../api/bm_history_view.html). Use metres for spacing and elevations. NaN marks a gap. A missing endpoint leaves the difference empty. All dates share a vertical scale.

### Embed the survey workbench

[Study](../api/bm_history_view.html) combines a map, a west–east section, measurements and a timeline. It accepts calibrated terrain or imagery from the [survey pair library](../api/bm_survey_pair.html). The board owns the canvas and fonts. The widget owns the observations and reuses its comparison buffers.

```blood
fn study(move series:bm_survey_pair.Series) -> bm_history_view.Study fails {bm_survey_pair.Issue} {
    let widget=bm_history_view.Study.new(move series,200)?
    widget.model.view=.Change
    move widget
}

fn draw_study(mut widget:bm_history_view.Study,mut board:bm_surface.Board,
              now:f64,reduced:bool) {
    let _=widget.tick(now,reduced)
    let area=board.bounds()
    board.begin()
    widget.draw(mut board,area)
}
```

Route board events as for `Station` above. This example uses targets 200 through 207. For two widgets on one board, call `begin()` once and pass each widget its own rectangle. Use `widget.model` to read the same pair and probe that the controls display. Call `widget.model.dates(a,b)` to change the pair without resetting the camera.

- **Play tour** or **T** starts the walkthrough. The dome visits the 26 surveys after the baseline. The Sentinel tour compares strict and standard coverage. A local series uses its own pair and probe. Space pauses, Left and Right step, and Escape restores the prior view. Use `widget.end_tour(false)` to keep the current view.
- Outside a tour, **1**, **2** and **3** select Wipe, Change or B alone. **P** switches between orbit and plan on terrain, or toggles snow labels on classified imagery. **C** toggles contours, **R** toggles the section line and **Q** switches the scene mask. **I** opens measurements on small screens.
- Drag across the row profile or use the arrow keys on the map to move the probe. Shift increases the step to ten samples. Tab to a threshold or divider to adjust it with arrows. Brackets move B through time. Hold Shift to move A. Date playback requires three or more observations.

Moving the probe or changing labels reuses the terrain beneath them. When you drag the wipe divider, the workbench repaints the strip that changes dates. A camera movement uses the preview mesh and the settled view returns to full resolution.

Each study retains at most 12 MiB of map pixels. For a field up to 1,048,576 physical pixels it can keep one layer per comparison mode. Larger fields share one layer up to 3,145,728 pixels and draw directly above that size. Depth, survey data and board storage are separate. Use `dates` and `band` for edits to an existing comparison. To replace the source measurements, construct a fresh `Study`. The lower-level `Survey.draw` and print exports always draw directly.

### Restore a shared view

The workbenches also accept links from the hosted examples. Parse the query with `bm_history_view.Address.parse(text)`. Its `example` field selects the dome, Sentinel, Cascade or the local import panel. Load that dataset first, then call `widget.model.restore_link(address)` before drawing. Use `widget.model.query()` to copy the resulting selection. For example, [this camera link](../web_history_studio/?mode=2&a=2025-07-24&b=2025-10-09&tag=CAM-202&separate=1) retains the tag across two construction stages.

A shared link stores the comparison, sample or placement, view and applicable display controls. Orbit and magnification stay with the local viewer. An imported survey or plan always yields `?mode=3`. It keeps its files, locations, labels, dates and external addresses private.

### Export the active comparison

Call the widget's `plate` method with the same board used for drawing. It paints a separate 16:9 canvas at full detail. The interactive canvas, hover, controls and tour stay in place. A plate shows the selected dates, probe or placement, section and credit, with the timeline along the foot of the page.

```blood
fn print_comparison(widget:bm_history_view.Study,mut board:bm_surface.Board) -> Option<Vec<u8>> {
    let page=widget.plate(mut board)?
    .Some(page.into_pdf_at(240))
}
```

The default 3840 × 2160 canvas makes a borderless 16 × 9 inch page at 240 pixels per inch. For a PNG, use `page.into_png(240)`. A custom width must be divisible by 16 and between 960 and 3840 inclusive. A plan comparison uses `station.plate(mut board)`. To collect several plates, push each canvas into a [Book](../api/bm_folio.html) with `book.push(move page)`. Call `book.finish_at(240)` to preserve each page’s dimensions or `book.finish()` to centre each image on portrait A3.

| Data | Raster `widget.model` | Plan `station.model` |
| --- | --- | --- |
| Measurement report | `report()` | `report()` |
| Whole series | `history_csv()` at the probe | `history_csv()` for each revision |
| Selected pair | `section_csv()` along the probe row | `placements_csv()` by device tag |

The report returns a version 1 JSON string. Each table returns UTF-8 bytes with a header and CRLF rows. Missing readings stay null in JSON and blank in CSV. A placement uses calibrated coordinates in metres and heading in radians even when the drawing is rotated or floors are separated for inspection. Local paths and request URLs stay out of the report. A title or credit you supply is visible to the recipient.

### Draw a measured surface or photograph

[Survey](../api/bm_history_view.html) accepts the same series from `dome`, `sentinel`, `Series.registered` or `Registration.finish`. Use [Depth](../api/bm_relief.html) once per canvas and reuse it across frames. The following draws the last observation against the first, with an area for the rest of the application outside the view.

```blood
fn field(move series:bm_survey_pair.Series) -> bm_history_view.Survey fails {bm_survey_pair.Issue} {
    let view=bm_history_view.Survey.new(move series)?
    let last=view.interval().length-1
    let _=view.dates(0,last)
    view.view=.Change
    move view
}

fn render(view:bm_history_view.Survey,mut canvas:bm_folio.Canvas,
          mut depth:bm_relief.Depth,dragging:bool) -> bool {
    let area=bm_folio.rect(16.0,32.0,800.0,540.0)
    let .Some(f)=view.camera(area) else {return false}
    view.draw(mut canvas,mut depth,f,1.0,dragging)
}
```

- Pass the frame and the pointer in canvas pixels to `view.pick`. Use `view.read()` for the probe and `view.track()` for the timeline. The camera fits the union of all dates, so neither the position nor the scale jumps when coverage changes.
- `view.view` accepts `.Wipe`, `.Change` or `.Single`. The wipe tests the date visible at the cursor. In plan view a gap can be selected to inspect the other dates. In 3D a ray passes through missing triangles and ignores sidewalls.
- For heights, call `view.band(metres)` to change the coloured areas. Elevation, volume and contour spacing stay in survey units even when `view.scale.gain` compresses a very steep field. Use `dragging=false` for a settled frame or export.
- For photographs, the trace is display luma. The change value is RGB distance. On a classified series, set `view.snow=true` to compare snow and ice. `view.quality(.Strict)` omits terrain shadow and unclassified pixels. Call `view.quality(.Standard)` to restore them.

## Rebuild and verify

Run the following at the repository root. Normal builds use the packaged data. Both browser modules share the canvas loader. The section uses a separate, smaller module so it can open without downloading terrain or imagery.

```sh
blood run bm_wasm_build.main -- history_surface history_section
blood test bm_map_time bm_geotiff bm_survey_pair bm_blueprint bm_plan_history bm_history_view bm_history_studio history_studio history_wasm history_section bm_history_data bm_blueprint_view bm_relief --timeout 180
blood run bm_pages_check.main -- --docs
```

The [Blood data builder](https://github.com/voidfab/bloodmagic/blob/main/tools/bm_history_data/src/main.blood) accepts `dome`, `snow` or `all`. Give it a cache directory outside the checkout. It can fetch the [USGS archive](https://pubs.usgs.gov/of/2008/1169/downloads/MSH_DEMs.zip), Earth Search metadata and the required Sentinel byte ranges with curl 7.84 or newer. It reads the elevation grids and decodes the image windows in Blood. Use `--offline` to forbid downloads and `--check` to compare the manifests, the short profile and every decoded sample against a destination without writing there.

```sh
cache="$HOME/.cache/bloodmagic/surveys"
blood run bm_history_data.main -- --check all "$cache"
blood run bm_history_data.main -- --offline all "$cache" "$cache/rebuilt"
```

Omit the optional output directory to rebuild `docs/web_history_studio/data`. The builder verifies the source archive and both decoded payloads before publication. Two gzip encoders can produce different byte streams from identical observations.

To review the result locally, serve `docs` over HTTP, open `web_history_studio/` and try the [two-flight round trip](#register-dated-rasters). In Storybook, open `bm_map_time`, choose 1 September and 15 December 2005 and move the probe to 540 m. **Open section** should show the same −5.9 m measurement.
