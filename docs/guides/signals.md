# Field Signals

[Open the radar](../web_signals_studio/) · [Orbit the storm](../web_signals_studio/?view=volume) · [Boulder Creek](../web_signals_studio/?event=boulder&view=volume) · [Inspect the river](../web_signals_studio/?mode=1&time=1701874800000) · [Add data](../web_signals_studio/?mode=2)

Start at [Tower Road in Storybook](../storybook/?story=bm_map_signals). Choose **Peak**, then **Open channels**. At 15:00 UTC on 6 December 2023 the [USGS Toutle River station](https://waterdata.usgs.gov/monitoring-location/USGS-14242580/) recorded 20,500 ft³/s, a gauge height of 131.23 ft and turbidity of 2,640 FNU. **Scan time** selects the observation nearest the radar ray through Tower Road.

## Follow one storm

1. Open **Radar** and choose **Tower Road**. The plan shows a sweep from NOAA's KRTX radar on 5 December 2023. North is up. The rings are 25 km apart. The orange line cuts through the radar and the probe.
2. Drag to rotate the section and change ground range. In the plan, use Left and Right to change bearing and Up and Down to change range. Choose a tilt or select a beam in the section. On the section, Left and Right change range and Up and Down step through tilts.
3. The right half of the section follows the selected bearing. The left half looks the opposite way. Read the height of each beam centre above the antenna. The display stops at 12 km. Selecting a location uses the nearest measured ray and range gate. The number beside **Reflectivity** is its value in dBZ.
4. Choose **3D** to see the returns in space. Drag or use the arrow keys to orbit. Scroll or use the plus and minus keys to zoom. **Z** exaggerates height, **Cut** removes the near side and the slider sets the minimum reflectivity drawn. **Reset** restores the camera, floor and cut. The section and exports of measured data retain the weaker returns. The plan works without WebGL 2.
5. Choose **Nearest to ray** to move the gauge cursor. The low ray through Tower Road was measured at 22:12:58.377 UTC. The nearest 15-minute sample is 22:15 UTC. These are independent observations. The orange **RAY** line and the channel cursor can move separately.

Each recording contains one archived radar volume. The Washington scan took nearly seven minutes. The plan labels a sweep by its median elevation. Its pixels, the probe, section and 3D points use individual ray elevations. The four-thirds effective Earth radius model approximates beam propagation. See [NOAA radar principles](https://www.weather.gov/media/erh/ta/ta73-7-2.pdf). Blank gates lack a retained measurement. Reflectivity alone gives neither a rainfall rate nor a measure of river flow.

## Try a second site

Choose **+ Data → N 75th St** for the [September 2013 Colorado storm](https://www.weather.gov/bou/Number1September2013Floods). The [Boulder Creek station](https://waterdata.usgs.gov/monitoring-location/USGS-06730200/) is 61.57 km from KFTG. The viewer computes the bearing and selects the lowest tilt. The closest gate measured 36.5 dBZ at 04:25:25 UTC on September 12. The gauge recorded 1,010 ft³/s at 04:30. In **Channels**, select the high reading to visit [the 8,400 ft³/s sample](../web_signals_studio/?event=boulder&mode=1&time=1379062800000) the next day. Use **+ Data → Tower Road** to return to Washington.

## Inspect the channels

**Channels** shares one UTC cursor across the station. Drag a trace, use its arrow keys or step through the union of observation times with the bottom controls. **Space** toggles replay when focus is outside a control. Each step advances by one observation time. Horizontal chart positions use elapsed time. The time windows follow the cursor as it leaves the visible range.

A trace keeps its first, lowest, highest and last sample per display column. It breaks at a missing value or a delay over 1.5 times the lower median positive sample interval. An internal break within one column leaves isolated points. Low and high readings describe the visible interval. Select either to move to its first occurrence. The cursor shows a value only within half the channel's typical interval. A single-sample channel requires an exact time match.

The [3DEP](https://www.usgs.gov/3d-elevation-program) locators appear for the two example stations when IDs and coordinates match. Drag over the ground surface or focus the profile and use the arrow keys. Tower Road uses 4 m averages on the 2016 NAD83 / UTM 10N surface. Boulder Creek uses 2 m averages from the 2013 South Platte River project in NAD83 / UTM 13N. Both source grids have 1 m cells. A gauge height uses its local reference. Do not equate it with terrain elevation or height above a radar antenna.

Other stations show a **Signal matrix**. Within each channel, read left to right and then down. Each cell holds the largest finite value in its time bin. Brightness uses the range of that channel. Select a cell to jump to its peak. With the grid focused, use Left and Right to move through time and Up and Down to change channels. The grid covers the entire record, even when the traces show one hour.

## Measure an interval

[Measure the rise at Tower Road](../web_signals_studio/?view=interval&range=ray-peak) or [open Boulder Creek](../web_signals_studio/?event=boulder&view=interval&range=ray-peak). From **Channels**, choose **Measure** for any station with at least two distinct timestamps.

1. Turn either dial, drag the handles or Shift-drag across the chart. Arrow keys move one recorded timestamp at a time. The white tick on each dial marks the other endpoint. **Quiet** switches to line work.
2. For a precise limit, select the **A** or **B** timestamp below the chart. Enter a time on that UTC day, including milliseconds if needed, or paste a full timestamp such as `2023-12-05T14:12:58.377-08:00`. Review the preview before choosing **Set time** or **Use nearest**. Ties favour the earlier reading. Escape cancels.
3. Choose a channel in the table to compare its two readings. The centre shows the end value minus the start value. On a phone, choose **Low & high** or **Coverage** to see the other columns.
4. **Show in channels** keeps that interval and moves the shared cursor to its end. **Export interval CSV** saves every row from the station within both limits, including missing values, qualifiers and sequence numbers. Open this file again with **+ Data**.

**Ray to peak** uses the reading nearest the selected radar ray and the first maximum of the active channel in the whole recording. The two limits appear in chronological order. This shortcut needs a paired scan, a finite reading within half a sample interval and a peak at a different time. At Tower Road, discharge rose from 13,700 to 20,500 ft³/s over 16 h 45 min. The two instruments have independent clocks. Comparing their times alone cannot establish a cause.

The clock combines the timestamps from every channel. At an exact endpoint **Missing** means a row has no value and **No record** means that channel has no row. Either leaves the change blank with a dash. Zero is a reading. **Breaks** counts interruptions between finite measurements. The comparison never fills gaps.

## Read a public station

Choose **+ Data**, enter an 8–15 digit USGS station number and pick 6 hours, 24 hours or 7 days. **Read USGS** sends one anonymous request to the [USGS continuous measurements service](https://api.waterdata.usgs.gov/docs/ogcapi/). **Refresh** repeats the request with a new time window. No login, polling or API key is required. Service availability and [anonymous rate limits](https://api.waterdata.usgs.gov/docs/ogcapi/keys/) apply.

The request asks for instantaneous readings (statistic 00011) for discharge (00060, ft³/s), gauge height (00065, ft) and turbidity (63680, FNU). A site may have only some channels. Choose a shorter period if the response is paginated or exceeds 5,000 features or 8 MiB. Each parameter must have one consistent time series for the station. Close the dialog to cancel a pending read. An unsuccessful read leaves the previous source in place.

**Checked** is when the response arrived. **Observed** is the newest finite measurement. **Current** means at most 60 minutes old at the time of the freshness check. Each trace also reports its own age status. Approval and qualifiers come from the provider. Recent observations may be provisional. A local file or bundled week always reads **Recorded**. Use this viewer for exploration, and consult the provider for operational decisions.

## Bring a recording

Use **+ Data → Choose file**. The browser reads a selected file locally. Only **Read USGS** and **Refresh** contact the public service. Input filenames and values stay out of links. Opening another recording replaces the observation set. Opening a radar replaces the radar volume. Choose one of the two archived pairs to start over.

For a CSV, start with the [reference week](../web_signals_studio/data/toutle.csv). These example rows illustrate a different sensor with a missing value.

```csv
time,station,channel,value,unit,quality,latitude,longitude,qualifier,seq
2023-12-05T22:10:00Z,Example,A,1.25,m,Checked,46.3,-122.8,,10
2023-12-05T22:15:00Z,Example,A,,m,Missing,46.3,-122.8,Offline,11
2023-12-05T22:20:00Z,Example,A,1.28,m,Checked,46.3,-122.8,,12
```

- Supply **time**, **station**, **channel** and **value**. Optional columns are **unit**, **quality**, **latitude**, **longitude**, **qualifier** and **seq**. UTF-8, one record per line. Quoted fields support commas and doubled quotes. Leave a missing value empty. Zero is a reading.
- Give an ISO time with Z or an explicit UTC offset, up to millisecond precision, from 1970 onward. Rows may arrive out of order. Duplicate times within a channel are rejected. Keep the same unit per channel and one fixed coordinate pair in decimal degrees per station. Omit both coordinates when unknown.
- Labels must be free of control characters and leading spreadsheet operators. Limit station names to 96 characters and channel names to 128. Sequence numbers are unsigned 64-bit integers.
- Files can contain up to 250,000 rows, 32 stations and 128 channels, with at most 24 per station. Each file has a 32 MiB limit. The station menu and channel page controls appear as needed. Large files are parsed in a worker where supported.

For scalar sensor messages, use one JSON object per line in `.ndjson` or `.jsonl`. The required fields are **topic**, integer **ts_ms** since the Unix epoch and a finite numeric **value**. Optional **quality** is between 0 and 1. Use a decimal string for a **seq** larger than 9,007,199,254,740,991 so every reader can recover the exact sequence. **station** and **unit** are optional recording metadata. This is a file reader for scalar `bm_sensor_bus` messages. Keep acquisition and device configuration in the host adapter.

```json
{"topic":"pier/level","ts_ms":1701814500000,"value":1.28,"seq":"12","quality":0.98,"station":"Example","unit":"m"}
```

Saved USGS continuous responses can be opened as `.geojson` or `.json` using the same checks as a public request. Save the full FeatureCollection with its properties and Point geometry. Arbitrary vector features belong in [Map Studio](../web_map_studio/).

## Attach a ground survey

1. Select a station with latitude and longitude. Choose **+ Data → Choose file** and pick an elevation GeoTIFF (`.tif` or `.tiff`). The terrain replaces the matrix or bundled locator for that station. The time cursor and measurements stay in place. A file outside the station or a failed read leaves the previous survey intact.
2. Use a north-up single elevation band with square cells. Supply a projected WGS 84, NAD83 or NAD83(2011) UTM code and height units in metres, feet or US survey feet. The station's geographic coordinates must use the grid's datum. The viewer projects them on the corresponding ellipsoid without a datum or epoch shift.
3. Select a file under the 32 MiB limit with at least 32 rows and columns. The reader takes a square native window around the station, up to 2,048 cells on each side, and shifts the window at a raster edge. For a larger source, export a crop in [Map Studio](../web_map_studio/). Missing pixels leave gaps. Values displayed in metres are means of complete blocks up to 4 × 4 cells.
4. Move the locator to sample the terrain. **Centre station** selects the cell containing the station. Export a probe report for the cell coordinates, spacing, horizontal EPSG code and available vertical reference. Load another observation set to release its attached surfaces.

## Convert another radar scan

Obtain a reflectivity volume from the [NEXRAD Level II archive](https://registry.opendata.aws/noaa-nexrad/). Prepare it locally with [uv](https://docs.astral.sh/uv/). The first run downloads the converter's Python packages. Use a new output name.

```sh
uv run --python 3.12 --script scripts/build_signals_radar.py input-level-ii output.radar.gz
```

Choose the resulting `.radar.gz` in **+ Data**. Use complete sweeps with consistent gate spacing. The converter keeps the first reflectivity pass at each distinct tilt within 150 km. It saves the original ray angles and times. The [data notes](https://github.com/voidfab/bloodmagic/tree/main/docs/web_signals_studio/data) describe the conversion, geometry and limits.

A matching station time range enables a comparison beside the radar. A positioned site within 150 km adds a station button to aim the cut. For radar registration use WGS 84 coordinates. The station marker uses the geodesic bearing and distance. The measured ray and gate centre can differ slightly. The JSON report retains both locations. **Time match** alone means there is no in-range position available. When the times do not overlap, the radar reports returns along the selected ray. Your recording remains under **Channels**.

## Export the selection

Press **E** or choose **Export**. **4K plate** renders the active view at 3840 × 2160. **Observations** writes the full selected station and all its channels as CSV. **Radial section** includes every range gate for the two nearest opposing rays at each tilt, even above 12 km. Ground distance is signed. Slant distance is positive. Empty reflectivity cells are missing. **Probe report** includes the selected measurements, timestamps, sources, units and view settings in JSON. Reports and plates can contain station coordinates or names. Review them before sharing.

## Use the Blood library

[`bm_map_signals`](../api/bm_map_signals.html) has no dependencies or capabilities. Pass sorted UTC milliseconds, scalar values and five words per display column. Use NaN for an explicit gap. For each column read the first, minimum, maximum and last sample indices, then the break flags. An unused index is `0xffffffff`. Flag 1 marks a break before this column and flag 2 marks a break inside it.

```blood
let window = bm_map_signals.TimeWindow {
    first_ms: 0, last_ms: 3000, gap_ms: 1500
}
let t: [u64; 3] = [0, 1000, 3000]
let v: [f64; 3] = [4.0, 9.0, 5.0]
let bins: [u32; 10] = [0u32; 10]
let stats = window.envelope(t,v,mut bins)
assert stats is .Some
assert bins[2]==1u32
```

The first column peaks at sample index 1. The window contains three readings and one break. Ties keep the earliest extreme. Discard the output on `.None`. The browser module exposes the same envelope, freshness and radar geometry and the station bearing through [atlas_signals](https://github.com/voidfab/bloodmagic/tree/main/web/atlas_signals).

For a dial or brush that moves through a long recording, prepare an index once per channel. It keeps the first and last readings, extrema, finite counts and interruptions in blocks of 128 rows. Each query combines whole blocks and reads only the two partial edges. The original sample indices and tie rules match `envelope`.

```blood
let size = bm_map_signals.signal_index_words(t.len())
let tree: Vec<u32> = Vec.filled(size,0u32)
let built = bm_map_signals.index_signals(t,v,window.gap_ms,mut tree)
assert built
window.first_ms = 1000u64
let selection = window.indexed_stats(t,v,tree)
assert selection is .Some
```

The second query covers two readings and one break. Keep the index with the exact series and gap used to build it. Rebuild it after editing the samples or changing the gap. It is a temporary workspace. Store or exchange the original rows as CSV.

## Rebuild and verify

```sh
sh scripts/build_map_wasm.sh atlas_signals
blood test bm_map_signals --timeout 180
node --test scripts/check_signals_studio.mjs
python3 -m http.server 8080 --directory docs --bind 127.0.0.1
```

With the server running and `playwright-core` and Chrome available, run `node scripts/check_signals_browser.cjs http://127.0.0.1:8080/`. By default the checks use a simulated public response. Set `SIGNALS_USGS=1` for one real read or `SIGNALS_STRESS=1` for a 249,999-row load test. With `SIGNALS_BENCH=1` the script also reports median, 95th and 99th percentile frame callback intervals and event dispatch times in milliseconds. Compare repeated runs on the same machine. Combine the stress and benchmark flags to include 90 repeated interval edits in each dial mode. The timings exclude GPU presentation. Set `ATLAS_WEBKIT=1` and, if needed, `ATLAS_WEBKIT_BIN` to check a Playwright WebKit build.
