# Terrain and field surveys

[Play the field survey tour](../web_map_studio/survey.html?mode=0&tour=1) · [Terrain](../web_map_studio/survey.html?mode=0) · [Analysis](../web_map_studio/survey.html?mode=1) · [Imagery](../web_map_studio/survey.html?mode=2&profile=image) · [LiDAR](../web_map_studio/survey.html?mode=5) · [Control](../web_map_studio/survey.html?mode=6)

## Follow a reading across the survey

Open [Mount St. Helens](../web_map_studio/survey.html?mode=0). Choose **Measure** and place A and B, or drag either endpoint. Move along the lower plot to see the corresponding location, elevation, slope and aspect. Change to **Imagery** to sample the same line through a satellite image. The profile follows the source pixels even while you zoom or slide the comparison divider.

- Choose **RGB profile** for red, green and blue. The [local crater example](../web_map_studio/survey.html?mode=2&scene=rim) uses a 60 cm aerial image alongside a 1 m elevation grid. A photograph without elevations opens directly on the colour profile.
- In the [vegetation view](../web_map_studio/survey.html?mode=2&layer=ndvi&profile=image), choose **Band profile**. The original line has 945 stations. The Sentinel-2 scene class and the sum of near infrared and red allow 720 NDVI readings. Gaps correspond to excluded samples. The source imagery in this example uses quantized bands, so the index is approximate.
- Press **B** to switch between the image and elevation plots. **Export** saves the active profile with ground distance, longitude and latitude. Pixel columns and rows start at zero. The band CSV keeps near infrared, red and scene class even when NDVI is blank. A missing pixel leaves all image fields blank.

[Play the laser survey](../web_map_studio/survey.html?mode=5&tour=1) to follow a return from the orbit view to the terrain and back. **Draw on map** uses the map coordinates. **Draw in plan** also works on local clouds without a known projection. Choose two points, then press **F** to look directly at the section. Escape returns to the previous camera. The CSV records position along the section and signed offset. An unreferenced cloud keeps its source units.

**Play tour** uses the current survey. Press Space to pause, the arrow keys to change stops, Enter to keep exploring the displayed view or Escape to restore the starting view. Use **Open data** for your own raster, point cloud, imagery or observations. Files opened from disk stay on your device. A remote PMTiles source requires a network connection.

## Inspect a cut through the mountain

[Play the terrain flight](../web_map_studio/survey.html?mode=0&view=3d&tour=1) · [Aerial cut at the crater](../web_map_studio/survey.html?mode=2&view=cut&scene=rim) · [Vegetation on relief](../web_map_studio/survey.html?mode=2&view=3d&layer=ndvi&profile=image)

1. Choose **3D view** or press **V** on an elevation survey. Drag to orbit, Shift-drag to move and scroll or pinch to zoom. **H** looks straight down with north at the top. **G** toggles the wire grid. The bracket keys adjust vertical exaggeration. The elevations stay in metres.
2. Set A and B on the map or on the terrain. **Cut A–B** or **Q** removes the near side and places a distance ruler under the measured section. Move over the plot to follow a station on the cut. **A–B** or **Z** alternates between the section and the wider landscape. Narrow screens start close to the section.
3. Press **Q** to restore the previous camera. **V** returns to the same map. To model a smaller area, zoom and pan the map first, return to 3D and choose **Map crop** or press **X**. **Home** fits the full model.

The model samples a 513 × 513 square grid over the selected area and draws a lighter mesh during motion. The spacing reads out in the corner. A denser display cannot add detail to a coarser source. The coloured face extends down to a drawing plane and conveys no information about underground material. Missing elevations break the surface. Gaps in a registered photograph reveal the terrain beneath it. An image by itself needs an elevation survey before you can view it in 3D.

Use the model PNG for the current camera. A GeoTIFF needs a map projection, so it uses the retained north-up map. The height file and section CSV read the underlying observations. In Blood, use [MapFrame.sample_sheet](../api/bm_survey_map.html) for a north-up square grid. The default applies the projection at every vertex. The interactive model passes `preview=true` to approximate smooth parts of the transform after checking intermediate positions. [Depth.drape and SectionPlane](../api/bm_relief.html) support registered colour and vertical cuts on other elevation sheets.

The browser starts with the current mode’s data. During a tour Blood requests up to three stops ahead, one extra file at a time. It keeps at most 12 MiB of encoded data for later stops. Skipping to an unloaded stop waits for its data. Exit releases this buffer. Hosts that read synchronously can continue using `want_files`. Asynchronous hosts can call `request_files` and return each requested slot via `supply`.

## Run Field Survey in Blood

The desktop viewer and the browser share [survey control](../api/bm_survey_control.html), [spatial sampling](../api/bm_survey_map.html) and [studio controls](../api/bm_survey_view.html). Run from the repository root. The native viewer reads the example data and fonts from `docs` by default.

```sh
blood run survey_studio.main -- --query '?mode=0' --tour
blood run survey_studio.main -- --query '?mode=0&view=3d' --tour
blood run survey_studio.main -- --query '?mode=2&scene=rim&view=cut' --map section.png
blood run survey_studio.main -- --query '?mode=2&layer=ndvi&profile=image' --section bands.csv
blood run survey_studio.main -- --query '?mode=5' --section returns.csv
blood run survey_studio.main -- --survey docs/web_map_studio/data/rim-aerial.jpg --world-file docs/web_map_studio/data/rim-aerial.jgw --epsg 32610 --section colour.csv
blood run survey_studio.main -- --cloud docs/web_map_studio/data/rim.las.gz
blood run bm_wasm_build.main -- survey_surface
blood test bm_survey_control bm_survey_map bm_survey_view survey_studio --timeout 240
```

For repeatable timing, build a release binary and run it with `--profile terrain`. Other cases are `analysis`, `imagery`, `ndvi`, `crater`, `lidar`, `control`, `sun`, `orbit`, `relief`, `drape`, `cut` and `flight`. Each prints CSV for the first draw and three passes, then checks that 60 idle ticks produce no further draws. The elapsed time covers input and drawing to the pixel buffer. Disk reads, presentation and the pixel checksum fall outside the timer. Allocated bytes count requests during a step. Peak RSS covers the process up to that step.

## Map Atlas

[Open Map Atlas](../web_map_studio/) to inspect a 12.49 km transect across Mount St. Helens in Washington. Switch between the regional elevation model and satellite image, or zoom in with a separate crater survey that combines a 1 m elevation grid, an aerial image and laser returns. The example runs from the files served with this site. Local imports are processed in the browser.

Use [Survey control](./survey-control.md) to transform a point at its coordinate epoch, compare geoid heights, or [check the crater grid against laser returns](../web_map_studio/?mode=6&check=ground).

[Cascade 17](../web_blueprint_studio/?site=campus) places a fictional field station over a 181 × 153 pixel crop of the same 1 m elevation model. The site view loads 118,447 original USGS returns on demand, with no thinning inside its 144 × 112 m source window after excluding noise and withheld records. The [survey window](../web_blueprint_studio/?site=campus&view=window) reads indexed COPC and tiled GeoTIFF sources by area. Choose a device, compare its mount with the terrain and take the selected area into the wireframe or save it as GeoTIFF and LAS. See the [blueprint guide](./blueprints.md) for site control, reference heights and sampling limits.

To compare two elevation grids, open [Terrain analysis](../web_blueprint_studio/?site=campus&view=analysis&tool=change&angle=plan). Select **Open an elevation GeoTIFF** to register a second survey. See [Measure terrain](./blueprints.md#measure-terrain) for the grading tools, coverage, vertical sensitivity and analysis exports.

For an untimed point cloud or a route with terrain, open [the Bedretto tunnel](../web_project_studio/?dataset=bedretto) or [Mount St. Helens trails](../web_project_studio/?dataset=trails). The [workspace guide](./workspace.md) covers cross-sections, linked profiles, local files and saved views.

## Trace a section

1. In Terrain, drag the map to pan. Scroll or pinch to zoom. Fit shows the complete raster. Click a location to pin the inspector. The coordinate readout includes latitude, longitude and the local UTM zone.
2. Drag either orange endpoint, or choose Measure and click A and B. Move along the chart to find a ridge on the map. The length follows the line on the ground. Bearing is the initial direction at A, clockwise from true north. The Relief controls only change the lighting.
3. In Analysis, choose Slope angle, Hillshade or Surface normals. The legend for slope spans 0° to 90°. Aspect points downhill, clockwise from true north. Flat ground has no aspect.
4. Click Compare and move the divider to check terrain against imagery. In Imagery, try near infrared or the vegetation index. The index uses (B08 − B04) / (B08 + B04). A zero denominator or a scene class outside 4–7 leaves a gap.
5. In LiDAR, drag to orbit, hold Shift to pan and scroll to zoom. Pick a return in the scene or cross-section. Filter by class, change the strip width and select Isolate strip to remove points outside it. Show on terrain locates the sample on the elevation map.

With the map focused, arrow keys pan, plus and minus zoom, Home fits the survey and Enter chooses the centre. Escape cancels a measurement or releases a pin. On the profile use Left, Right, Home and End. Press R to reset the view.

## Inspect the crater rim

Choose [Crater rim · 1 m](../web_map_studio/?scene=rim&mode=2) from the dataset menu or **Crater orthophoto** in Imagery. The studio loads a 1.2 km square on demand and starts a 569 m line across the rim. In Terrain, the default contours are 10 m apart in elevation. In Imagery, use Compare and slide the divider across the cliff to match the photograph to the shaded terrain.

Enable LiDAR area, then Laser returns. The opacity slider blends the returns with the underlying map. Open LiDAR and choose **Map transect · A–B** to see those returns beside the terrain profile. At the default width of 30 m the example strip contains 1,892 sampled returns. The terrain and laser data share a project. The aerial image was acquired separately.

Choose **Mount St. Helens** to return to the regional map. Switching datasets starts a fresh transect. Saved field points remain available across datasets.

The [Survey History guide](history.md) follows a 960 m section through 27 USGS surveys of the dome. It also covers dated elevation files and orthophotos from your own site.

## Record field points

Pin a location and open **Field points**, or press P with the map focused. Keep the cursor coordinates or enter a latitude and longitude. For a UTM position, select UTM, enter a zone such as 10N or 56S, then enter easting and northing in metres. The suffix specifies the hemisphere. Go to checks the location before you save it.

Give the point a name and an optional observation. Save point records the elevation from the current terrain where available. Choose A or B next to a saved point to use it as a transect endpoint. The saved height and reference stay with the observation when the map changes. The new profile samples the active terrain.

The list holds up to 256 points in the current tab. **Export GeoJSON before closing or reloading.** Import accepts WGS 84 Point features up to 2 MiB. Points outside the active map remain listed. Remove and Undo remove work on individual entries.

## Replay a timed point cloud

[Recorder](../web_signals_studio/recorder/) replays the USGS point source strips at the crater rim. Choose [a timed survey or device recording](./signals.md) to inspect returns at a particular instant or save an interval as CSV.

## Compare LiDAR with a map

Open [LiDAR](../web_map_studio/?mode=5) and select Draw on map. Choose two locations inside the outline. The section opens with the new A–B line. Set its width to include nearby returns or choose Isolate strip for a view of just the section. The colour options include intensity, classification and recorded RGB when the file has colour channels.

A thin terrain trace appears when the cloud and the elevation grid both declare NAVD88 heights in metres. Pick a return to see its distance from A and signed offset from the line. The cross-section uses the projected coordinates of the cloud. Positive offsets are to the left looking from A towards B. A section through the same area on the map can differ slightly in length because it uses ground distances.

Load a georeferenced image or height raster first and then open a local cloud to compare them. An overlapping WGS 84 UTM, registered NAD83(2011) UTM or Web Mercator cloud can be shown over the map. A standalone orthophoto supports horizontal measurements and linked LiDAR sections. A cloud with no usable projection stays in source coordinates. Only ordinary projection records within the first 288 KiB of the LAS header area are read for automatic alignment.

## Bring a survey

Select Open data. Choose New survey to replace the local dataset, or Imagery over active map to register a photo on the current terrain. The dataset menu keeps both Mount St. Helens views, your local survey and a generated island available. Data stays in memory until replaced or the page is closed.

| Input | Supported in this studio |
| --- | --- |
| GeoTIFF or BigTIFF | One elevation band or 8-bit RGB/RGBA. Top-left, interleaved strips or tiles. Uncompressed, LZW or Deflate. Integer heights at 8, 16 or 32 bits, floating point at 32 or 64 bits. |
| Orthophoto | Select the orthorectified JPEG, PNG or WebP and its world file together. Enter the horizontal EPSG code first. A photograph with only a camera GPS position needs orthorectification before use. |
| Raster PMTiles v3 | PNG, JPEG, WebP or AVIF if the browser can decode it. Use Terrarium or Terrain RGB for lossless elevation PNGs. The automatic choice reads the encoding metadata and otherwise displays an image. |
| LiDAR | LAS 1.2–1.4, point formats 0–10, with optional gzip. Local LAZ files can be up to 96 MiB, 25 million points and 128 bytes per record. |

Open Coordinates, units and remote tiles to set a world-file EPSG code, override height units or enter an HTTPS PMTiles URL. The remote server needs CORS permission and byte ranges with Content-Range exposed. A complete response is accepted up to 16 MiB. Use uncompressed or gzip directories and payloads in the browser. Vector data needs a separate style and renderer.

The browser limits images to 16 megapixels. It reads a PMTiles overview of at most 8 × 8 tiles and warps the result to a north-up display up to 2048 pixels on the long side. For local elevation data, probe heights and profile samples use the decoded source raster. A profile can have up to 16,385 samples. Crop larger surveys to the area of interest. LAS and LAZ files above 240,000 points use a systematic sample. Withheld returns are excluded. The point count and sampling interval appear in Source. Closing the import dialog cancels a pending import.

## Prepare a large point cloud

The optional [laspy](https://laspy.readthedocs.io/en/latest/basic.html) tool streams a LAS or LAZ file into a new uncompressed LAS on your computer. Run it from a checkout with uv. For example, download the USGS crater tile linked below, name it `rim.laz` and extract every fourth ground return inside a 550 × 500 m rectangle.

```sh
uv run scripts/prepare_map_las.py rim.laz rim-crop.las --bounds 562250 5115300 562800 5115800 --class-code 2 --every 4
```

Bounds are inclusive, in the source grid, ordered by minimum X, minimum Y, maximum X and maximum Y. Omit the bounds to keep the full extent and repeat `--class-code` for additional classes. Sampling starts at the first matching record. The tool keeps source coordinates, point attributes and projection records. It discards vendor and index metadata, skips no classes by default, and rejects waveform formats 4, 5, 9 and 10. An existing destination is never overwritten.

## Coordinate and height conventions

- Geographic coordinates in Blood, CSV and GeoJSON are longitude first, then latitude. The inspector and its Copy button use latitude first. The display uses [Web Mercator](https://proj.org/en/stable/operations/projections/webmerc.html). Horizontal input can be WGS 84 (EPSG:4326), Web Mercator (3857), WGS 84 UTM (32601–32660 north, 32701–32760 south) or NAD83(2011) UTM (6328–6348) with an explicit epoch.
- A raster transform uses the upper-left pixel corner. Pixel centres add half a column and half a row. World files use centre coordinates. Both basis vectors are retained for rotation and shear. See the [GDAL geotransform guide](https://gdal.org/en/stable/tutorials/geotransforms_tut.html) and the [GeoTIFF standard](https://docs.ogc.org/is/19-008r4/19-008r4.html).
- The interactive transect follows the straight line drawn on the map. Horizontal distance integrates the local WGS 84 scale along it. Each elevation is interpolated from neighbouring valid pixels. Missing cells interrupt the line and leave ascent and descent unknown. Gain and loss sum sample differences without smoothing.
- Elevations default to metres if units are absent. Set international feet or US survey feet explicitly when needed. A missing vertical datum stays unknown. Ellipsoidal height, orthometric height and local project height are different references. No automatic geoid correction is applied.
- The example cloud uses NAD83(2011) / UTM 10N, EPSG:6339 at epoch 2010.00. The terrain grid labels and laser picks share this registration. For a local NAD83(2011) cloud without an epoch the link is approximate. Enter the documented epoch and source geoid under Coordinates, units and remote tiles to enable [Control](../web_map_studio/?mode=6) for eligible NAVD88 picks.

## Export

- **Map image** saves a PNG with the visible overlays and attribution.
- **Georeferenced map** exports the map layers in view as a Web Mercator colour GeoTIFF. It trims margins and leaves out the cursor, field points and measurement handles.
- **Elevation grid in metres** exports the entire loaded height grid as a single-band Float32 GeoTIFF. It retains the original raster dimensions, projection, rotation and shear. The sample and PMTiles imports export the loaded tile level. Missing cells are marked with [GDAL no-data metadata](https://gdal.org/en/stable/drivers/raster/gtiff.html). NAVD88 is declared when known.
- **Point and transect** saves the inspector point and visible line as GeoJSON. Orthometric heights are named properties on 2D features. The optional third coordinate in [GeoJSON](https://www.rfc-editor.org/rfc/rfc7946#section-4) denotes ellipsoidal height. Export Saved field points for the complete observation list.
- **Elevation profile** saves distance, longitude, latitude and height as CSV. Rows with missing elevations keep their position and an empty height field.

In LiDAR the cross-section CSV contains the displayed returns in the active strip with source X, Y, Z, intensity, classification, return number and return count. The A–B section adds station and offset in grid metres. If recorded RGB is available the CSV also includes the original red, green and blue values. Filtering and sampling apply before export.

## Use the Blood packages

The four map libraries keep the measurement model separate from rendering.

- [`bm_geo`](../api/bm_geo.html) supplies geographic, Earth-centred and [local tangent](https://proj.org/en/stable/operations/conversions/topocentric.html) coordinates, frame transformations, NGS geoid models, elevation checks, [UTM](https://proj.org/en/stable/operations/projections/tmerc.html), raster registration, directed alignments and [LAS](https://lasformat.org/) record decoding.
- [`bm_map_tiles`](../api/bm_map_tiles.html) resolves [PMTiles v3](https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md) ranges. Open an archive prefix and file size with `ArchiveIndex.open`, then fetch the spans returned by `lookup` and `lookup_leaf`. The native reader supports raw, gzip and Zstandard blocks. Tile payloads retain their image format.
- [`bm_map_topo`](../api/bm_map_topo.html) decodes [Terrarium](https://github.com/tilezen/joerd/blob/master/docs/formats.md) and [Terrain RGB](https://docs.mapbox.com/data/tilesets/guides/access-elevation-data/) from straight RGBA. `SurveyGrid` samples elevation, computes the Horn gradient on oriented pixels and follows a line in the raster CRS.
- [`bm_map_galaxy`](../api/bm_map_galaxy.html) handles procedural star fields and route finding. Globe, Galaxy and the generated island remain available separately from measured terrain.

A 256-pixel XYZ tile and its 512-pixel variant cover the same geographic area. Ask for the decoded pixel size when constructing a raster.

```blood
fn crater_pixel() -> Option<bm_geo.XY> fails { bm_map_tiles.Error } {
    let tile = bm_map_tiles.TileCoord.new(13u8, 1315u32, 2908u32)?
    let .Some(grid) = tile.raster(1u32, 1u32, 256u32) else { return .None }
    grid.locate(bm_geo.LonLat { lon: -122.1944, lat: 46.1912 })
}
```

Run the offline example from the repository root with Blood 0.0.19. It reads small archives into memory. With no arguments it extracts the same 945 samples shown on the opening map.

```sh
blood build field_survey.main --dev -o /tmp/field_survey
/tmp/field_survey > /tmp/profile.csv
/tmp/field_survey terrarium docs/web_map_studio/data/relief.pmtiles -122.247 46.174 -122.112 46.236
/tmp/field_survey classes docs/web_map_studio/data/rim.las.gz
```

## Mount St. Helens data

- The terrain uses the [USGS 3DEP](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services) ⅓ arc-second DEM tiles n47w123 and n47w122. The elevation archive is resampled to XYZ zooms 12 and 13 and rounded to metres. The [vertical reference](https://www.usgs.gov/faqs/what-projection-horizontal-datum-vertical-datum-and-resolution-a-usgs-digital-elevation-model) is NAVD88. Place names come from [USGS geographic names](https://cartowfs.nationalmap.gov/arcgis/rest/services/geonames/FeatureServer).
- The close-up uses the [USGS 1 m elevation model](https://data.usgs.gov/datacatalog/data/USGS%3A77ae0551-c61e-4979-aedd-d797abdcde0e) from [tile 10 x56 y512](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/WA_FEMAHQ_2018_D18/TIFF/USGS_1M_10_x56y512_WA_FEMAHQ_2018_D18.tif). The crop preserves all 1,440,000 source elevations, native pixel centres and the [distributed NAD83 / UTM 10N grid](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/WA_FEMAHQ_2018_D18/metadata/USGS_1M_10_x56y512_WA_FEMAHQ_2018_D18.xml), EPSG:26910. For display and checks, the studio uses the [Washington project report](https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/laz/geoid18/9211/supplemental/WA_FEMA_HQ_2018_Cumulative_LiDAR_Technical_Data_Report_FINAL.pdf) to register this tile as NAD83(2011) at epoch 2010.00, with NAVD88 heights via GEOID12B. The exported DEM retains the distributed CRS. Grid spacing alone does not establish measurement accuracy.
- The [USDA NAIP aerial image](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/) comes from The National Map. The 2,000 × 2,000 JPEG and its world file use 0.6 m output pixels in EPSG:32610. This is the requested export spacing. Both grids cover nominal eastings 561900–563100 and northings 5114900–5116100 m in their own reference frames.
- Contains modified Copernicus Sentinel data 2024. [Sentinel-2A L2A, 6 September 2024, 19:21 UTC](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_10TES_20240906_0_L2A). The visible layer is a display stretch of B04, B03 and B02. The analysis archive stores B08 and B04 in reflectance steps of 0.004 and a nearest-neighbour scene classification. NDVI is an approximate visualization.
- The one-kilometre crater extract comes from [USGS tile 10TES6215](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/WA_FEMAHQ_2018_D18/WA_FEMAHQ_B2A_2018/LAZ/USGS_LPC_WA_FEMAHQ_2018_D18_10TES6215.laz). The project identifier is `WA_FEMAHQ_2018_D18`. The extract retains 111,554 original returns, selecting the nearest valid return to each 3 m cell centre after excluding withheld and noise records. It preserves the LAS coordinate scales and source classes.

## Rebuild and verify

Map Atlas and the project editor use the same [Blood LASzip decoder](https://github.com/voidfab/bloodmagic/tree/main/libs/maps/bm_laz/). The map loads a standalone [worker module](https://github.com/voidfab/bloodmagic/tree/main/web/map_laz/) on demand. It can read an entire LAZ file at a fixed stride or decode a single COPC range with its original header. Closing a read terminates the worker and releases its memory. Each worker has a 256 MiB ceiling on WebAssembly linear memory. The page, the input file and the displayed cloud have separate costs.

Rebuild the map with `blood run bm_wasm_build.main -- atlas_globe` and the optional Blood worker with `blood run bm_wasm_build.main -- map_laz`. The tool applies the worker's page limit from `catalog/wasm.txt`. `node --test scripts/check_map_studio.mjs` checks its exports, memory ceiling and decoded records. See the [decoder notices](../web_map_studio/laz-notices.txt).

To regenerate the sample, run `uv run --python 3.13 scripts/build_map_sample.py /path/to/cache`. The shipped PMTiles files use Python 3.13 gzip defaults. Keep that download cache outside the repository. USGS can update its DEM and aerial mosaic. Save the source windows, image and point file to reproduce a particular survey.

Run the map checks from the repository root with Node 22.7 or newer. For the browser check, use a running local docs server, Chrome and the [temporary Playwright setup](?read=industrial-components).

```sh
blood test bm_geo bm_map_tiles bm_map_topo bm_map_galaxy field_survey map_atlas_studio bm_laz map_laz bm_wasm_build --timeout 180
node --test scripts/check_map_studio.mjs
uv run scripts/check_map_las.py
NODE_PATH="$out/node_modules" node scripts/check_map_browser.cjs http://localhost:8080/
```
