# Field Signals

[Replay the survey](../web_signals_studio/recorder/) · [Try the device recorder](../web_signals_studio/recorder/bench.html) · [Open the radar](../web_signals_studio/) · [Orbit the storm](../web_signals_studio/?view=volume) · [Boulder Creek](../web_signals_studio/?event=boulder&view=volume) · [Inspect the river](../web_signals_studio/?mode=1&time=1701874800000) · [Add data](../web_signals_studio/?mode=2)

Start at [Tower Road in Storybook](../storybook/?story=bm_map_signals). Choose **Peak**, then **Open channels**. At 15:00 UTC on 6 December 2023 the [USGS Toutle River station](https://waterdata.usgs.gov/monitoring-location/USGS-14242580/) recorded 20,500 ft³/s, a gauge height of 131.23 ft and turbidity of 2,640 FNU. **Scan time** selects the observation nearest the radar ray through Tower Road.

In the web recorder choose **Export → All flight strips** for a survey or **Export → Open selected rows** for devices to [save a view or annotate a return](./workspace.md). A public example opens at the selected time. For a local survey, confirm sending the entire file to a same-site tab. For a device recording, choose which rows and optional location or camera data to transfer.

## From a radar return to the ground

At [Tower Road](../web_signals_studio/) or [N 75th St](../web_signals_studio/?event=boulder) choose **Closer** repeatedly. **Shift + Page Down** does the same. The stack separates tilts in acquisition order. Open the selected sweep and then a single gate. Each row is a recorded ray. Each column is a gate along that ray. A dash means no return. A measured zero remains 0.0 dBZ. The readout uses the ray elevation and reports beam height above the antenna.

With the beam aimed at a paired station, continue to its terrain survey. Read the relief from north to south, isolate an east–west profile, then read the elevation cells. The profile scales height to fit. Easting and northing refer to the centre of the selected grid cell in the displayed coordinate system. The elevation grid and radar have different dates and vertical references.

Tap a numbered cell to centre it. Use the arrow keys or the four arrows on screen to compare neighbours. **Home** or **Reset** returns to your target. If you move away from the station gate, **Retarget** restores it before you can descend. A free radar aim ends at the gate. To start directly at the terrain probe, open [Channels](../web_signals_studio/?mode=1) with a survey or a registered local DEM. A missing surface leaves the radar usable on its own.

Choose **Wider** or press **Shift + Page Up** to retrace each move. **Exit** or **Escape** restores your original recording immediately. With reduced motion each step settles in a single frame.

## Take the storm tour

Choose **Play tour** in the [field console](../web_signals_studio/) or press **Shift+T**. Over about 20 seconds the radar beam finds the gauge, climbs through elevations, rotates into a volume and cuts through the nearest returns. The tour then follows the station readings to a measured peak and opens the interval controls.

**Space** pauses and resumes. Use **Left** and **Right** to step through the views. **Escape** or **Exit** brings back your original selection. **T** still opens the tilt control outside a tour. With reduced motion, each step shows the settled view.

The tour uses a bundled storm even when you have a local file open. If only a radar or a gauge is available, it skips the missing views. To tour the second storm, open [Boulder Creek](../web_signals_studio/?event=boulder&view=volume) first. In a browser the second radar volume and station table load when you select the event or open its link. **Escape** cancels the request.

## Run the field console

The macOS window, browser studio and embedded gauge share [bm_field_signals](../api/bm_field_signals.html). Blood draws each view and handles selections, measurements and exports. The browser uses a shared canvas host and one WASM module. The gauge loads only the fonts and the Tower Road observations. A missing radar file leaves its station usable. A missing terrain grid falls back to the signal matrix. You can still open local data if both example recordings are unavailable.

Run from the repository root with Blood 0.0.26. The first command builds the native example. Choose one of the launches that follow it.

```sh
blood build field_signals.main --release --opt 3 -o ./field_signals
./field_signals
./field_signals --query '?event=boulder&view=volume'
./field_signals --open station.csv --terrain surface.tif
./field_signals --query '?mode=1&time=1701874800000' --png peak.png --report peak.json
./field_signals --smoke
```

Use `--assets path/to/docs` if the current directory is elsewhere. `--png` renders the current window at its requested `--width` and `--height`. `--report` writes the same inspection JSON as the export menu. These outputs and `--cover radar.png` run without opening a window. The cover is a 1080 × 540 crop for the gallery. The native **Recorder** and **Field guide** links open the hosted pages. To run the recorder locally see the recorder commands below.

| Keys | Action |
|---|---|
| **Shift + Page Down**, **Shift + Page Up** | Step into or out of the selected return or terrain cell |
| **1**, **2**, **3** | Radar, channels, radar volume |
| **P**, **T**, **R** in radar | Return to plan, choose a tilt, reset the view |
| **C**, **Z**, **+**, **−** in the volume | Cut, change vertical scale, zoom in or out |
| **M** in channels | Measure an interval |
| **A**, **B**, **Q** while measuring | Edit the start, edit the end, toggle quiet dials |
| **D**, **E**, **H** | Add data, export, show help |
| **Tab**, **Shift+Tab**, **Enter**, **Escape** | Move focus, go back, activate, cancel |

Embed the [Tower Road gauge](../web_signals_studio/gauge.html?ray=1701814378377) as an iframe. The ray is a UTC timestamp in milliseconds. Choose **Peak** or press **P** for the maximum and **Scan time** or **S** for the nearest observation. The marker follows the curve there and reads every value on the way. **M** turns the sound of the controls on and off. **Open channels** preserves the cursor.

```html
<iframe title="Toutle River at Tower Road" width="720" height="404"
  style="border:0;max-width:100%"
  src="https://voidfab.github.io/bloodmagic/web_signals_studio/gauge.html?ray=1701814378377"></iframe>
```

## Follow one storm

1. Open **Radar** and choose **Tower Road**. The plan shows a sweep from NOAA's KRTX radar on 5 December 2023. North is up. The rings are 25 km apart. The orange line cuts through the radar and the probe.
2. Drag to rotate the section and change ground range. In the plan, use Left and Right to change bearing and Up and Down to change range. Choose a tilt or select a beam in the section. After you choose another tilt, an arm goes round from the chosen bearing. The new sweep stands behind it and the old one ahead of it. On the section, Left and Right change range and Up and Down step through tilts.
3. The right half of the section follows the selected bearing. The left half looks the opposite way. Read the height of each beam centre above the antenna. The display stops at 12 km. Selecting a location uses the nearest measured ray and range gate. The number beside **Reflectivity** is its value in dBZ.
4. Choose **3D** to see the returns in space. Drag or use the arrow keys to orbit. Scroll or use the plus and minus keys to zoom. **Z** exaggerates height, **Cut** removes the near side and the slider sets the minimum reflectivity drawn. **Reset** restores the camera, floor and cut. The section and exports of measured data retain the weaker returns. Both views work without WebGL.
5. Choose **Nearest to ray** to move the gauge cursor. The low ray through Tower Road was measured at 22:12:58.377 UTC. The nearest 15-minute sample is 22:15 UTC. These are independent observations. The orange **RAY** line and the channel cursor can move separately.

Each recording contains one archived radar volume. The Washington scan took nearly seven minutes. The plan labels a sweep by its median elevation. Its pixels, the probe, section and 3D points use individual ray elevations. The four-thirds effective Earth radius model approximates beam propagation. See [NOAA radar principles](https://www.weather.gov/media/erh/ta/ta73-7-2.pdf). Blank gates lack a retained measurement. Reflectivity alone gives neither a rainfall rate nor a measure of river flow.

## Try a second site

Choose **+ Data → Boulder Creek** for the [September 2013 Colorado storm](https://www.weather.gov/bou/Number1September2013Floods). The [Boulder Creek station](https://waterdata.usgs.gov/monitoring-location/USGS-06730200/) is 61.57 km from KFTG. The viewer computes the bearing and selects the lowest tilt. The closest gate measured 36.5 dBZ at 04:25:25 UTC on September 12. The gauge recorded 1,010 ft³/s at 04:30. In **Channels**, select the high reading to visit [the 8,400 ft³/s sample](../web_signals_studio/?event=boulder&mode=1&time=1379062800000) the next day. Use **+ Data → Toutle River** to return to Washington.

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

## Let an agent work the page

An agent reads every control of the console and works it the way a key or a finger does, with the same movement.

```js
const page = document.querySelector("canvas").bloodAgent;
await page.read();                          // every control, one on a line
await page.act("select beam 5");            // the radar arm turns to the next beam
await page.act("choose page Channels");
await page.act("slider time 1701839700");   // seconds since 1970
```

The charts `radar`, `ray` and `channel-1` onwards, and the table `interval`, give their readings as rows. A
reading that is absent says `Missing`, a gate without an echo says `No return`, and breaks in a trace are listed.
Choose a row by its key to go there.

A person always goes first. While a finger is on the page or a panel is open, an agent can read but not act.
**Hold agents** in the strip stops all of them, and Tab reaches it after the last control. Opening and saving
files stays with the person, and an agent has to ask before it replaces a recording that the person opened.

## Read a public station

Choose **+ Data**, enter an 8–15 digit USGS station number and pick 6 hours, 24 hours or 7 days. **Read USGS** sends one anonymous request to the [USGS continuous measurements service](https://api.waterdata.usgs.gov/docs/ogcapi/). **Refresh** repeats the request with a new time window. No login, polling or API key is required. Service availability and [anonymous rate limits](https://api.waterdata.usgs.gov/docs/ogcapi/keys/) apply.

The request asks for instantaneous readings (statistic 00011) for discharge (00060, ft³/s), gauge height (00065, ft) and turbidity (63680, FNU). A site may have only some channels. Choose a shorter period if the response is paginated or exceeds 5,000 features or 8 MiB. Each parameter must have one consistent time series for the station. Close the dialog to cancel a pending read. An unsuccessful read leaves the previous source in place.

**Checked** is when the response arrived. **Observed** is the newest finite measurement. **Current** means at most 60 minutes old at the time of the freshness check. Each trace also reports its own age status. Approval and qualifiers come from the provider. Recent observations may be provisional. A local file or bundled week always reads **Recorded**. Use this viewer for exploration, and consult the provider for operational decisions.

## Replay LiDAR by acquisition time

[Open Recorder](../web_signals_studio/recorder/) at Mount St. Helens. The four point sources contain 655,613 sampled returns from a [USGS 3DEP survey](../web_signals_studio/data/README.md). The lit band follows the times recorded at the returns. The survey provides no aircraft track.

Choose **Play tour** or press **Shift+T** to orbit the survey, follow the sequence of returns, then compare intensity and elevation in profile. On surveys with multiple strips, the last view isolates your strip. The tour uses the survey you have open and preserves your cursor and interval. Pause with **Space**, step with **Left** and **Right**, and return with **Escape**.

1. Choose a **Strip**. Use **Play** or Space to run through its returns. Drag to orbit, Shift-drag to pan, scroll to zoom and press **R** to reset. Use **1–3** for Orbit, Top and Side. Press **T** to color by elevation, intensity, scan angle, classification or recorded RGB when present.
2. Select a point or click in the footprint to inspect coordinates, elevation, scan angle, intensity and class. **Context** shows or hides other strips. Select the elevation profile to inspect an individual return within the last 0.3 seconds. On a narrow screen, choose **Details** to see the footprint and profile.
3. Drag the timeline to inspect a moment. Shift-drag to select an interval or use the handles. Use the arrow keys to step by return, Home and End to reach the first or last return, and Page Up and Page Down to move by 5% of the duration. Use **Loop** to repeat the interval, or **Full strip** to restore its limits.
4. **Export** saves the selected returns as CSV in the source coordinate system or the current view as PNG.

Use **Open** for timed LAS 1.2–1.4 or LAZ. Formats 0 and 2 lack GPS times. Use [Map Atlas](../web_map_studio/?mode=5) for those. The recorder opens LAS files up to 160 MiB and LAZ or gzip inputs up to 96 MiB. The expanded gzip payload must fit in 160 MiB. For larger files, extract a smaller area first. Recorder retains at most 1,000,000 points and reduces the sample for larger records. See the displayed stride. An individual point source can include multiple passes and scanner channels. Export retains each channel number. Local clock labels preserve adjusted GPS seconds or GPS week seconds. To avoid guessing a date or a leap-second offset, the bundled survey alone displays UTC.

## Record devices

[Try the loopback recording](../web_signals_studio/recorder/bench.html) before connecting a source. This sample uses generated readings sent through a real pseudo-terminal and local UDP sockets. Each of 160 scans has 360 rays. Select a dot in **History** to inspect that ray and time in **Sweep**. X and Y are sensor-local metres. Height in History represents elapsed time. Each sweep retains the scanner frame in which it was measured. No georeferencing or pose alignment is inferred from a nearby GPS fix.

Choose **Play tour** or press **Shift+T** to see the views supported by the current take. The loopback example goes from scan history through a single sweep to a track and a sensor trace. Recordings with camera frames can show those too. The tour reads recorded samples and never requests access to a device.

**Connect** offers three independent inputs. Access begins only when you choose a source. The browser can use device permissions on HTTPS or localhost.

- **Bloodstream** follows an append-only NDJSON recording. Run the [robotics CLI](https://github.com/voidfab/bloodstream/tree/main/examples/bs_robotics_cli) in a private directory. To test the connection with no hardware, start the command below and choose **Follow a growing file** while it runs. For real serial input replace `--loopback` with `--serial /dev/ttyUSB0 --baud 9600` and substitute your device. Add `--lidar` to receive BLDR v1 scans on the loopback port printed by the CLI. If file follow is unavailable, choose **Open** once the take finishes.
- **Location** requests the device's location, including the accuracy estimate. **Track** shows a local east/north plot relative to the first valid position, limited to 150 km. Browser altitude uses an ellipsoid reference. GGA altitude uses the receiver's mean sea level reference. A missing fix leaves the current position blank.
- **Camera** requests a local video preview with audio disabled. **Take still** adds a JPEG to this take, up to 1,600 pixels on the longer side. Camera and location access stop when the tab becomes hidden. A pending camera permission can be cancelled. Reopening a recording never requests device permissions.

```sh
blood pkg fetch
blood build bs_robotics_cli.main --release -o ./bs_robotics_cli
umask 077
./bs_robotics_cli capture --loopback --seconds 60 > bench.ndjson
```

Open **Connect** or the active source button to stop a single input. **Stop all** disconnects the browser. The CLI runs independently until its duration expires or you stop it. **Clear** starts another take. Scrubbing pauses follow while recording continues. Choose **Latest** to return. A cursor reads the last value at or before that instant on each channel, preserving arrival order for ties. Use the horizontal arrows to step between timestamps.

| Label | Meaning |
| --- | --- |
| Sample | A simulated row, even if it just arrived. |
| Recorded | An opened file, initial contents of a followed file, a stopped source or a previous instant. |
| Live | An incoming observation within its age threshold. |
| Stale | More than 2.5 seconds for scans, 5 seconds for telemetry or 15 seconds for position. |
| Ahead | The timestamp is later than the browser clock. Check the device and system clocks. |

Native rows carry `ts_ms` as UTC receipt time in Unix milliseconds. GGA time of day, RMC fields, scalar measurement timestamps and BLDR device microseconds stay separate. The reader also accepts [scalar sensor messages](#bring-a-recording). The original NDJSON lines preserve sequence numbers, observation metadata and sample labels. The reader checks NMEA checksums and BLDR CRC32C, skips rejected lines with a count, and stops following if the file shrinks or the read boundary changes. A trailing partial line waits for a newline.

Takes stay in memory up to 32 MiB, 100,000 lines, 250,000 observations and 128 channels. Open `.ndjson`, `.jsonl` or their gzipped equivalents. Split larger takes before import. **Export** excludes position sentences and camera stills until you select them. Review the remaining sensor fields for sensitive information before sharing. The selected channel CSV can be opened in **Channels → + Data**. The original NDJSON retains the timing and provenance needed for replay.

### Run the field recorder in Blood

[Open the recorder](../web_signals_studio/recorder/bench.html) or [start at 8.5 seconds](../web_signals_studio/recorder/bench.html?at=8.5). The macOS window and the browser both run [bm_field_recorder](../api/bm_field_recorder.html). Blood handles drawing, hit testing, permission requests, packet validation, timestamps and exports. The shared web host passes through the browser's file, camera and location services. The native host reads devices through a local recording. The browser and the desktop never need access to a raw serial port.

```sh
blood build field_recorder.main --release -o ./field_recorder
./field_recorder --survey
./field_recorder --query '?pass=10005&at=3.5' --png pass.png
./field_recorder --open local.laz
./field_recorder --bench
./field_recorder --follow bench.ndjson
./field_recorder --open bench.ndjson --png review.png
./field_recorder --bench --query '?at=8.5' --png loopback.png
```

Run from the repository root or pass `--assets` with the path to the docs directory. A growing log must end each new row with a newline. Use **Open** for a completed file including gzip. Location and camera controls are available only on a supported browser. The preview contains no audio. A still is added only when you request it. If a device permission is pending, close **Local inputs** to cancel.

In the device recorder, use **1–5** for History, Sweep, Track, Trace and Camera. Drag the scan history to orbit, Shift-drag to pan and scroll to zoom. **R** resets the view. With keyboard focus on the recorder, press **Space** to play or pause, **Home** or **End** to seek and **L** to loop. Press **T** to choose a channel, **C** for inputs, **O** to open and **E** to export. Use Tab and Enter for a specific control. **Export → Open selected rows** sends those rows to a new Project Workspace tab on the same site. Local observations stay out of the URL. For a PNG, include all rows and close camera preview first.

[bm_recording](../api/bm_recording.html) also works without any UI or host capabilities. The following function returns the most recent valid hit for the selected ray on the last sweep at or before the cursor. A missing return or an earlier cursor produces `.None`.

```blood
fn range_at(bytes: [u8], ms: u64, ray: u64) -> Option<f64> fails {bm_recording.Issue} {
    let take = bm_recording.read(bytes)?
    let .Some(entry) = take.lidar.at(ms) else {return .None}
    let .Some(hit) = take.ray(entry, ray) else {return .None}
    .Some(hit.metres)
}
```

For a retained take, call `read` once and keep it across queries. To stream, retain a `Lines` decoder across chunks or use `Follower` with the byte offset from `start()`. For direct calls to `Recording.accept`, call `order()` at the end of the batch. A late arrival can move a timeline key without invalidating the original row or ray index. `take.lines(bm_recording.Selection {})` exports accepted rows in stable time order and omits position and camera rows. The original sensor payloads may contain other private fields. Review them before sharing.

## Embed the recorder

The browser embed now runs Blood WebAssembly inside an iframe. Use a public strip ID and elapsed seconds to open the [second survey strip](../web_signals_studio/recorder/?pass=10005&at=3.5). Use `bench.html?at=8.5` to start with the device loopback.

```html
<iframe title="Mount St. Helens LiDAR recorder"
  src="https://voidfab.github.io/bloodmagic/web_signals_studio/recorder/?pass=10005&amp;at=3.5"
  width="100%" height="800" style="border:0"></iframe>
```

The `bm-scan-view` custom element and its JavaScript methods and events have retired. Users can open a local survey from inside the frame. The embed has no remote file or device control API. For a programmable view in a Blood application, use [bm_point_cloud](../api/bm_point_cloud.html) and [bm_point_view](../api/bm_point_view.html). The same functions work on desktop and WebAssembly.

```blood
fn point_at(bytes:[u8],source:u16,t:f64) -> Option<bm_point_cloud.Point>
    fails {bm_point_cloud.Issue} {
    let cloud=bm_point_cloud.read(bytes,.Required)?
    let .Some(i)=cloud.strip(source) else {return .None}
    let j=cloud.strips[i].nearest(t)
    .Some(cloud.points[cloud.strips[i].keys[j].index])
}
```

Keep the cloud across queries in an interactive application. Each point retains its record number in the original file. `Strip.interval` includes all returns tied at the boundaries. `Raster.update` reuses the depth and picking buffers at a fixed viewport size. `Raster.pick` returns an index in `Cloud.points`. For compressed records, [bm_laz](../api/bm_laz.html) handles decoding in Blood. Use `bm_map_signals.project_scan` for a checked device packet with two output coordinates per ray.

See the [native and WebAssembly benchmark](https://github.com/voidfab/bloodmagic/tree/main/tools/bm_benchmark) for reproducible timing and memory measurements.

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
- Files can contain up to 250,000 rows, 32 stations and 128 channels, with at most 24 per station. Each file has a 32 MiB limit. The station menu and channel page controls appear as needed. The Blood parser reads the file in memory with a 64 KiB row limit. A large import can briefly pause drawing.

For scalar sensor messages, use one JSON object per line in `.ndjson` or `.jsonl`. The required fields are **topic**, integer **ts_ms** since the Unix epoch and a finite numeric **value**. Optional **quality** is between 0 and 1. Use a decimal string for a **seq** larger than 9,007,199,254,740,991 so every reader can recover the exact sequence. **station** and **unit** are optional recording metadata. This is a file reader for scalar `bm_sensor_bus` messages. Keep acquisition and device configuration in the host adapter.

```json
{"topic":"pier/level","ts_ms":1701814500000,"value":1.28,"seq":"12","quality":0.98,"station":"Example","unit":"m"}
```

Saved USGS continuous responses can be opened as `.geojson` or `.json` using the same checks as a public request. Save the full FeatureCollection with its properties and Point geometry. Arbitrary vector features belong in [Map Studio](../web_map_studio/).

## Attach a ground survey

1. Select a station with latitude and longitude. Choose **+ Data → Choose file** and pick an elevation GeoTIFF (`.tif` or `.tiff`). The terrain replaces the matrix or bundled locator for that station. The time cursor and measurements stay in place. A file outside the station or a failed read leaves the previous survey intact.
2. Use a north-up single elevation band with square cells. Supply a projected WGS 84, NAD83 or NAD83(2011) UTM code and height units in metres, feet or US survey feet. The station's geographic coordinates must use the grid's datum. The viewer projects them on the corresponding ellipsoid without a datum or epoch shift.
3. Select a file under the 32 MiB limit with at least 32 rows and columns. The reader takes a square native window around the station, up to 2,048 cells on each side, and shifts the window at a raster edge. For a larger source, export a crop in [Map Studio](../web_map_studio/). Missing pixels leave gaps. Values displayed in metres are means of complete blocks up to 4 × 4 cells.
4. Move the locator to sample the terrain. **Center station** selects the cell containing the station. Export an inspection report for the cell coordinates, spacing, horizontal EPSG code and available vertical reference. Load another observation set to release its attached surfaces.

## Convert another radar scan

Obtain a reflectivity volume from the [NEXRAD Level II archive](https://registry.opendata.aws/noaa-nexrad/). Prepare it locally with [uv](https://docs.astral.sh/uv/). The first run downloads the converter's Python packages. Use a new output name.

```sh
uv run --python 3.12 --script scripts/build_signals_radar.py input-level-ii output.radar.gz
```

Choose the resulting `.radar.gz` in **+ Data**. Use complete sweeps with consistent gate spacing. The converter keeps the first reflectivity pass at each distinct tilt within 150 km. It saves the original ray angles and times. The [data notes](https://github.com/voidfab/bloodmagic/tree/main/docs/web_signals_studio/data) describe the conversion, geometry and limits.

A matching station time range enables a comparison beside the radar. A positioned site within 150 km adds a station button to aim the cut. For radar registration use WGS 84 coordinates. The station marker uses the geodesic bearing and distance. The measured ray and gate centre can differ slightly. The JSON report retains both locations. **Time match** alone means there is no in-range position available. When the times do not overlap, the radar reports returns along the selected ray. Your recording remains under **Channels**.

## Export the selection

Press **E** or choose **Export**. **4K image** renders the active view at 3840 × 2160. **Station observations** writes the full selected station and all its channels as CSV. **Radar section** includes every range gate for the two nearest opposing rays at each tilt, even above 12 km. Ground distance is signed. Slant distance is positive. Empty reflectivity cells are missing. **Inspection report** includes the selected measurements, timestamps, sources, units and view settings in JSON. Reports and plates can contain station coordinates or names. Review them before sharing.

## Use the Blood library

Use [bm_field_data](../api/bm_field_data.html) to parse observations, index stations and pair a radar volume with a time series. [bm_geotiff](../api/bm_geotiff.html) reads an elevation window for the selected station. Both libraries accept bytes from the caller. [bm_field_signals](../api/bm_field_signals.html) owns the interactive view. The [native example](https://github.com/voidfab/bloodmagic/tree/main/examples/field_signals) and [WASM entry points](https://github.com/voidfab/bloodmagic/tree/main/web/field_signals) show how to pass files and input events into it.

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

The first column peaks at sample index 1. The window contains three readings and one break. Ties keep the earliest extreme. Discard the output on `.None`. Field Signals uses this library directly. The [project editor](./workspace.md) reads the same recording format on desktop and in the browser.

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
blood test bm_field_data bm_geotiff bm_field_signals field_signals field_signals_wasm --timeout 180
blood test bm_geo bm_laz bm_point_cloud bm_point_view bm_map_signals bm_recording bm_field_recorder field_recorder_wasm --timeout 180
blood run bm_wasm_build.main -- field_signals_surface field_recorder_surface
python3 -m http.server 8080 --directory docs --bind 127.0.0.1
```

The Blood tests cover the input, selection, device and export paths using fixtures. Use `./field_recorder --smoke` and `./field_recorder --bench --smoke` for offscreen native window checks. In a browser, open a strip, select a small time window and export CSV. Check the row count against the footer. Open the same survey in Workspace to check its strip and time.

With the server running and `playwright-core` and Chrome available, run `node scripts/check_signals_browser.cjs http://127.0.0.1:8080/`. By default the checks use a simulated public response. Set `SIGNALS_USGS=1` for one real read or `SIGNALS_STRESS=1` for a 249,999-row load test. See [native and WASM performance](https://github.com/voidfab/bloodmagic/tree/main/tools/bm_benchmark) for matched timing runs, memory profiles and the separate 250,000-row import benchmark. Set `ATLAS_WEBKIT=1` and, if needed, `ATLAS_WEBKIT_BIN` to check a Playwright WebKit build.
