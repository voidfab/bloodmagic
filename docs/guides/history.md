# Survey history

[Measure the dome](../web_history_studio/) · [Inspect snow and ice](../web_history_studio/?mode=1&view=change&band=snow&a=2024-06-25&b=2024-11-07) · [Follow a station build](../web_history_studio/?mode=2&separate=1) · [Open your files](../web_history_studio/?mode=3)

Survey History holds a viewpoint and a probe fixed while you move through observations. **A** is earlier and **B** is later. Start with the [USGS dome section in Storybook](../storybook/?story=bm_map_time). Its 97 points sample one west–east row at 10 m intervals. The thin lines between the two selected profiles show intervening surveys. Move **Probe**, then choose **Open section** to visit those dates and that position on the full 2 m grid.

For instrument readings at a fixed station, open [Field Signals](./signals.md). It keeps the sample clock, units and missing values for each channel and can align observations with individual radar rays.

## Compare two dates

1. Pick A and B in the date menus. Drag along the timeline to change B. Shift-drag to change A. Each tick is one observation. Spacing on the timeline shows sequence, so a large gap in calendar time still occupies one step.
2. Use **Wipe** to draw A on the left and B on the right. Drag the divider or focus it and use the arrow keys. **Change** measures the pair. **Surface**, **Image** or **Model** isolates B. The two readings and profile remain available in all three views.
3. Select a point or focus the drawing and use the arrow keys. Drag in the lower-right profile to move along the selected row. The timeline shows the value at that point through time. Gaps mark missing readings.
4. Drag to orbit in 3D, Shift-drag to pan, and scroll or pinch to zoom. In plan view, drag to pan. **F** frames the study. **D** opens Display, **H** toggles annotations and **E** opens Export. **Space** plays or pauses. **[** and **]** step B through observations.

Links to the examples remember the pair, projection, comparison, divider and selection. A local study keeps its files, dates, field coordinates and equipment tags out of the link. Choose **+ Local** to edit the window or clear the selection. Switching to an example releases the imported series.

## Measure elevation change

The [dome](../web_history_studio/?mode=0&view=change) is a 960 m square in NAD83 / UTM zone 10N (EPSG 26910). Heights are metres in NAVD88 (EPSG 5703). Orange marks a rise from A to B, blue a fall. The threshold controls the coloured area. Net volume integrates the entire signed difference, including small changes inside the band.

Each cell splits on its southwest–northeast diagonal. A triangle contributes only if all three vertices have heights on both dates. The calculation clips partially changed triangles at the threshold and integrates gain and loss separately. Common area means horizontal area. Two dates with no shared triangles have no net volume. The probe can still report two valid heights at an isolated point.

For September 2000 to 5 July 2007, the default crop has **849,964 m²** of shared ground and about **+73.2 million m³** of net surface change. This describes the difference between measured surfaces in the crop. Ice, snow, erosion, survey error and different coverage all affect the result. A lava volume estimate needs additional interpretation.

The source is [USGS Open-File Report 2008–1169](https://pubs.usgs.gov/publication/ofr20081169), J. A. Messerich, S. P. Schilling and R. A. Thompson. All 27 models come from aerial photogrammetry. The September 2000 baseline has 10 m samples. The 26 later models have 2 m samples. The [metadata](https://pubs.usgs.gov/of/2008/1169/downloads/MSH_OFR-1169.met) and [supplement](https://pubs.usgs.gov/of/2008/1169/downloads/MSH_INFO.zip) disagree on the September day, so the studio retains month precision and displays a range of possible elapsed days. The crop uses bilinear interpolation where necessary and stores heights to the nearest centimetre. Storage precision does not establish survey accuracy.

## Interpret satellite colour

The [seven 2024 scenes](../web_history_studio/?mode=1) use [Sentinel-2 Level-2A COGs](https://registry.opendata.aws/sentinel-2-l2a-cogs/) for tile 10TES. **Contains modified Copernicus Sentinel data 2024.** Open **About** for the Earth Search records for A and B.

**RGB** applies one fixed display curve to the 10 m red, green and blue bands. The change value is the root mean square of the three channel differences on a 0–255 display scale. Lighting, atmosphere and season can all change this number. The profile and the timeline show displayed luma.

**Snow** compares [scene classification](https://custom-scripts.sentinel-hub.com/custom-scripts/sentinel-2/scene-classification/) class 11, snow or ice. A 20 m class label applies to four 10 m centres. Fractions use centres retained on both dates. Orange indicates class loss, blue indicates gain, and light grey indicates snow or ice on both dates. Hatching marks gaps. Strips below the profile show class 11 at A and B. White ticks on the timeline mark that class at the probe.

The default mask keeps classes 4, 5, 6 and 11. In Display, uncheck **Exclude terrain shadows and unclassified pixels** to include 2 and 7 too. Both settings exclude cloud, cloud shadow, cirrus, defective and missing data. Compare [strict](../web_history_studio/?mode=1&band=snow&view=change&a=2024-06-25&b=2024-11-07&mask=strict) and [standard](../web_history_studio/?mode=1&band=snow&view=change&a=2024-06-25&b=2024-11-07&mask=standard) on 25 June and 7 November. Class loss changes from 1,075 of 499,992 paired centres to 31,314 of 589,804. Check shadow coverage before interpreting any apparent retreat.

## Register dated rasters

1. Choose [**+ Local**](../web_history_studio/?mode=3) and select 2–32 GeoTIFFs together. Use either single-band elevation files or 8-bit interleaved RGB or RGBA orthophotos. The Sentinel classification layer belongs to the included satellite example. RGB images alone cannot provide those labels.
2. Supply acquisition dates as `YYYY-MM-DD` or `YYYY-MM`. Check the suggestions from the filenames. Dates must have a definite order. A day and its enclosing month overlap. The optional coordinate epoch describes the reference frame independently of the capture date. Apply any required coordinate transformations first.
3. Use one projected EPSG code throughout. Supported UTM codes are 32601–32660, 32701–32760, 26901–26919 and 6328–6348. Reference pixels must be square and north up. Other images can have different spacing, rotation and grid origins. Survey History applies their affine transforms. Check ground control with the [survey control guide](survey-control.md) before interpreting the result.
4. For elevations, verify the source units. The reader honours scalar GDAL scale, offset and unit metadata. It converts metres, international feet and US survey feet to metres. Conflicting vertical reference codes block comparison. When a code is missing, confirm that all heights refer to the same datum. A change in vertical datum requires a separate transformation.
5. Pick the grid with the reference radio button. Drag the square or set a zero-based column, row and side. Windows span 2–1,025 samples per side, with at most 8,388,608 output samples across the series. **Compare surveys** reads full-resolution data for the window. Elevation uses bilinear sampling and leaves gaps wherever a required neighbour is missing. RGB uses nearest neighbours and requires two fully opaque observations.

Local file selection reads in the browser. To use remote sources, expand **Open public Cloud Optimized GeoTIFFs** and enter one public HTTPS address per line. Requests omit credentials. The host must allow cross-origin byte ranges and expose `Content-Range`. If requests fail, download the files and open them locally. Shrink the crop or use tiled sources if the selected blocks exceed the read budget.

To try this with real measurements, open [two USGS flights](../web_history_studio/?mode=0&a=2005-02-21&b=2007-07-05). Export **A** and **B** as elevation GeoTIFFs. Select those two files together in **+ Local**, use the full square and compare. The new study should cover the same ground as the original pair.

## Try an external archive

Choose [**+ Local**](../web_history_studio/?mode=3), expand **Open public Cloud Optimized GeoTIFFs**, then choose **Use Lake Powell example**. Inspect the three HTTPS addresses and click **Read headers**. This contacts the public Sentinel archive on Amazon S3. Review the 1,024 × 1,024 window at column 2,048 and row 5,120 or move it to a different branch of the reservoir. Choose **Compare surveys**.

The three [Sentinel true-colour images](https://registry.opendata.aws/sentinel-2-l2a-cogs/) cover [17 April](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_12SWG_20230417_0_L2A), [28 June](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_12SWG_20230628_0_L2A) and [5 August 2023](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_12SWG_20230805_0_L2A). **Contains modified Copernicus Sentinel data 2023.** The reader uses a small overview for positioning, then requests the blocks that intersect the window. Compare the water and exposed banks in Wipe before measuring RGB differences. Changes in colour alone cannot tell you the water level.

For another site, paste the public `visual` asset links ending in `TCI.tif` from [Earth Search Sentinel-2 items](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a). Use matching UTM zones and overlapping coverage. The archive permits range requests but hides the range header in some browsers. For these immutable objects only, the reader can also verify an initial HEAD response, matching modification time, HTTP 206 status and exact byte counts. Other hosts must expose `Content-Range`.

## Compare plan revisions

[Cascade 17](../web_history_studio/?mode=2&view=change&separate=1) is a fictional six-level station with 256 placements. All ten construction dates are illustrative. Choose **Plan** for one level, or use **Display** to separate the floors in 3D. Select a floor bar or equipment tag. Orange lines appear at B and blue lines disappear. A revised placement may occupy two positions. Click either marker to inspect that version.

To try your own comparison, save two or more calibrated [Blueprint Studio projects](blueprints.md#export-and-reopen) as `.blueprint.json`. Open up to 32 together, with a combined size up to 96 MiB. Check their dates, origin, axes and level names. Every traced layer counts even when hidden in the editor. Raster underlays, text labels and external routes are omitted. The comparison uses registered project metres.

- Floors match by name and placements by tag, ignoring case. A change of tag counts as a removal and an addition.
- A tag with changed position, level, heading, type or fixture settings counts as revised. A floor rename changes the matching frame for that floor.
- Edges match by floor and unordered endpoints rounded to millimetres. Reversing a line preserves the edge. Splitting a line changes its endpoints.
- The timeline tracks placements, or unique edges when the series has no placements. The A and B projects exported from the example can also be reopened in Blueprint Studio.

## Export and audit

**Export** provides a 3840 × 2160 PNG, a measurement report in JSON and two CSV tables. Raster tables contain a time series at the probe and a west–east section. Plan tables contain revision totals and placement changes with before and after coordinates.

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

## Rebuild and verify

Run the following from the repository root. The source cache should live outside the checkout. The first two commands fetch the [USGS elevation archive](https://pubs.usgs.gov/of/2008/1169/downloads/MSH_DEMs.zip), Earth Search metadata and the required Sentinel byte ranges. They require Node 24, curl and unzip. The browser checks use the [temporary Playwright installation](industrial-components.md).

```sh
node scripts/build_history_dome.mjs "$HOME/.cache/bloodmagic/surveys"
node scripts/build_history_satellite.mjs "$HOME/.cache/bloodmagic/surveys"
sh scripts/build_map_wasm.sh atlas_time
blood test bm_map_time --timeout 180
node --test scripts/check_history_studio.mjs
python3 -m http.server 8080 --directory docs --bind 127.0.0.1
```

In a second terminal, run `node scripts/check_history_browser.cjs http://127.0.0.1:8080/`. Set `HISTORY_SENTINEL=1` on the browser command to include the external Lake Powell test. The [software renderer](../web_history_studio/?renderer=canvas) uses the same terrain facets and measurements on devices without WebGL 2.
