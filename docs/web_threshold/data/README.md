# Grand Canyon Railroad Depot

[Open the live survey](../) · [Trace and travel guide](../../guides/threshold.md) · [Inspect the floor drawing](../../web_blueprint_studio/desk.html?view=depot)

The scene uses three separate sources. The footprint ties them together approximately. The reconstruction is intended for illustration and interaction. Do not use it to locate equipment or set out construction.

## Music

[South Rim](south-rim.flac) plays in the Grand Canyon film. [Snowline](snowline.flac) plays on Mount St. Helens. Its glass tones follow 128 elevations along the CAM-01 sightline. Both pieces run for 80 seconds. [High Country](high-country.flac) plays on the Monitor Ridge tour and runs for 54 seconds. Its plucked line rises with the elevation profile of the route. Blood synthesises the strings, felt piano and percussion and renders the room response. The scores include no third-party recordings. The source is in the [Threshold example](https://github.com/voidfab/bloodmagic/tree/main/examples/threshold/src). The three stereo files use 16-bit samples at 48 kHz.

```sh
blood run threshold.main -- --score > south-rim.wav
ffmpeg -i south-rim.wav -map_metadata -1 -sample_fmt s16 -compression_level 8 south-rim.flac
blood run threshold.main -- --query '?site=crater&view=sightline' --score > snowline.wav
ffmpeg -i snowline.wav -map_metadata -1 -sample_fmt s16 -compression_level 8 snowline.flac
blood run threshold.main -- --study hike --score > high-country.wav
ffmpeg -i high-country.wav -map_metadata -1 -sample_fmt s16 -compression_level 8 high-country.flac
```

## Architecture

The [Library of Congress HABS AZ-11 record](https://www.loc.gov/pictures/item/az0025/) and its [drawing and photograph index](https://tile.loc.gov/storage-services/master/pnp/habshaer/az/az0000/az0025/data/az0025cap.pdf) identify the Grand Canyon Railroad Depot, Coconino County, Arizona. See the collection record for the rights advisory and full credits. The files here are reduced study copies.

| HABS item | Scan | Use |
| --- | --- | --- |
| AZ-11-1 | 008768 | [Front elevation](front.jpg), 2048 × 1623 |
| AZ-11-2 | 008769 | Floor plans, 3314 × 2640, embedded in the [editable document](depot.blueprint.json) |
| AZ-11-3 | 008770 | [Details](details.jpg), 2048 × 1624 |
| AZ-11-4 | 008771 | [Station photograph](station.jpg), 2048 × 1460 |
| AZ-11-13 | 008780 | [Doorknob photograph](brass.jpg), 1472 × 2048 |

Francis W. Wilson’s drawings supply the plan and elevation. The hand traces in [plan.blood](https://github.com/voidfab/bloodmagic/blob/main/tools/bm_threshold_data/src/plan.blood) use individual baselines on the two plans. The lower baseline spans 69 ft and the upper spans 30 ft. The model estimates heights and hidden construction. The grip uses Jack E. Boucher’s 1975 detail as a visual reference. Its placement at the illustrated door, the mechanism and the optical assembly are interpretations. The virtual survey camera exists only in the studio overlay.

The separate [Pier 09 drawing](pier.blueprint.json) is an example produced from the BloodMagic Pump Annex training plans. Its Seattle position is illustrative. The [Seattle map](../../web_map_studio/data/streets/README.md) has its own credits.

## Elevation

[USGS 3D Elevation Program](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services), [one-third arc-second n37w113 GeoTIFF](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n37w113/USGS_13_n37w113.tif). The reader checks the 10812 × 10812 source, geographic NAD83 (EPSG 4269), orientation and spacing. It locates the centres of the source pixels before taking the two windows. Elevations are in metres.

[relief.bin](relief.bin) begins with the three ASCII bytes `RIM` and version byte 1. Two little-endian grids follow. Each stores a 16-bit side length, four 32-bit offsets (west, north, eastward extent and signed northward extent) and row-major unsigned 16-bit elevations in eighths of a metre. For each offset subtract 2,000,000,000 from the unsigned integer and divide by 1000 to get metres.

- The wide view uses 705 × 705 samples, about 33.37 m by 41.10 m apart. Its centre is shifted north to keep the valley in the frame.
- The near view uses 737 × 737 samples, about 8.34 m by 10.27 m apart. Both axes preserve the original pixel spacing. Neither window adds survey detail by interpolation.

The illustration uses a local plane around longitude −112.136676°, latitude 36.056805°. The east and north scales are 90,098.982 and 110,960.054048 metres per degree. It approximates agreement between NAD83 and WGS 84 at this site. No high-accuracy datum or epoch adjustment is implied. Positive drawing Y is assigned a bearing of 350.46°. Long-range relief is exaggerated for visibility.

## Village geometry

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The [derived village database](village.bin) is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The repository code license does not replace these data terms. Retain attribution when displaying it.

The [source area](https://api.openstreetmap.org/api/0.6/map?bbox=-112.158,36.048,-112.122,36.064) covers the village around [way 171147658](https://www.openstreetmap.org/way/171147658). This snapshot includes 490 other buildings, 244 streets, 197 paths, 13 rail segments, three cliffs and one depot. Heights of neighbouring buildings are illustrative. This is a visual subset of map features.

The database starts with ASCII `VIL` and version byte 1. Read records to end of file. Each record contains a one-byte kind, a little-endian unsigned 16-bit count and that many east/north pairs in the offset format above. Kinds 1 through 6 denote buildings, streets, paths, railway, cliffs and the depot respectively. See [streets.blood](https://github.com/voidfab/bloodmagic/blob/main/tools/bm_threshold_data/src/streets.blood) for the filter and coordinate conversion.

## Rebuild

Use a separate input directory with the GeoTIFF named `USGS_13_n37w113.tif`, ID-sorted OpenStreetMap XML named `village.osm` and the JPEG of scan 008769 at the dimensions above. Encode the JPEG as standard Base64 on one line with no newline. Run these commands at the repository root.

```sh
mkdir -p output
base64 < input/008769.jpg | tr -d '\r\n' > input/plan.b64
blood run bm_threshold_data.main -- input output
```

The tool writes three files into the existing output directory. Add `--plan` after the two directories to rebuild only the drawing. Keep the reference image at the registered size. For the exact JPEG from this snapshot, decode the first image data URI in the original depot document. The other four JPEGs are separate presentation assets. The live OSM and USGS endpoints can change. The following SHA-256 values identify the inputs to this build.

```text
850b9199cd6b0bb64df941d87616ce0d9c19a9da5f559f4738d72845335a2478  USGS_13_n37w113.tif
ceae103d1b7c0aea21f1d70675a8fc380ff8106778afdfc016087203f3d7b51b  village.osm
894bf868cf69de98883ff6d2e055edaa994433eeb455c42df9a212ae753b4f17  008769.jpg
```

## Mount St. Helens

The [Rim 55945 drawing](rim.blueprint.json) is an original training model. No installation or live camera is implied. The placement uses the point labelled **LiDAR 55945** in [rim-utm.csv](../../web_map_studio/data/rim-utm.csv). The record number counts from one. It corresponds to index 55,944 in the [LAS extract](../../web_map_studio/data/rim.las.gz), at easting 562499.48 m, northing 5115502.53 m and height 2498.79 m.

The survey uses the same [USGS and USDA extracts, project report and source links](../../guides/field-survey.md#mount-st-helens-data) as Map Atlas. The [USGS DEM](../../web_map_studio/data/rim-elevation.tif) retains the distributed EPSG 26910 tag. For this project the declared horizontal frame is NAD83(2011) / UTM zone 10N, EPSG 6339, epoch 2010.00. The heights use NAVD88 metres and GEOID12B. The [NAIP image](../../web_map_studio/data/rim-aerial.jpg) and [world file](../../web_map_studio/data/rim-aerial.jgw) use EPSG 32610. Transforming the point places it at column 996.919, row 995.060 in the image, measured from the outer top-left corner.

The control fixes drawing (0, 0) to this horizontal position with +Y at 21° clockwise from north. The drawing stands on the interpolated DEM at its control. The LAS elevation is a separate observation. Vertical relief and laser separation vary for display and settle to their native scale as the model arrives. The optical groups and door hardware are illustrative.

[Far](rim-far.geojson) and [near](rim-near.geojson) are two simulated sightlines saved from CAM-01 in Threshold. The far measurement uses the mount's original orientation. The near measurement uses a narrower field of view and a different bearing. Both stop at the first crossing of the interpolated grid. The [field kit](../../guides/threshold.md#rebuild-the-crater-from-separate-files) includes both files.

Regenerate the plan from the checked-in survey at the repository root.

```sh
blood run bm_threshold_data.main -- --observatory > rim.blueprint.json
cmp rim.blueprint.json docs/web_threshold/data/rim.blueprint.json
```

## Monitor Ridge

[Ridgeline](../?site=crater&view=hike) loads five additional files when the trail opens. The [Forest Service trail sample](../../web_project_studio/data/README.md) is shared with Trail Survey. The selected line, Monitor Ridge (Climbing Route), has 164 vertices and Forest Service identifier 14390076. Distance is measured along that section alone. The heights come from the surface model. The trace can run across obstacles that a bare-earth grid cannot describe.

### Ground

Download the [USGS 3DEP tile 10 x56 y512](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/WA_FEMAHQ_2018_D18/TIFF/USGS_1M_10_x56y512_WA_FEMAHQ_2018_D18.tif) from the Washington FEMA HQ 2018 project. The tile has the same coordinate reference and height datum as the rim survey above. Two additional [USGS 3DEP exports](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer) extend the view to the surrounding Cascades. Save the [25 m foothills grid](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?bbox=546400,5098400,578400,5130400&bboxSR=6339&imageSR=6339&size=1280,1280&renderingRule=%7B%22rasterFunction%22%3A%22None%22%7D&pixelType=F32&format=tiff&compression=LZ77&interpolation=RSP_BilinearInterpolation&adjustAspectRatio=false&f=image) as `foothills.tif` and the [125 m regional grid](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?bbox=450400,5002400,674400,5226400&bboxSR=6339&imageSR=6339&size=1792,1792&renderingRule=%7B%22rasterFunction%22%3A%22None%22%7D&pixelType=F32&format=tiff&compression=LZ77&interpolation=RSP_BilinearInterpolation&adjustAspectRatio=false&f=image) as `cascades.tif`. Both use EPSG 6339 and bilinear interpolation. These are live requests. The extracts used here date to 30 December 2026.

Run the conversion from the repository root with Blood.

```sh
blood run bm_threshold_data.main -- --ridge-dem USGS_1M_10_x56y512_WA_FEMAHQ_2018_D18.tif foothills.tif cascades.tif > ridge.bin
cmp ridge.bin docs/web_threshold/data/ridge.bin
```

The converter checks the tile dimensions, pixel spacing, origin, units and coverage. [ridge.bin](ridge.bin) holds four nested grids of ground heights. Coordinates below are the centres of the first pixels in grid metres. Columns run east and rows run south.

| Grid | Columns × rows | First easting | First northing | Spacing | Height increment |
| --- | --- | ---: | ---: | ---: | ---: |
| Cascades | 1,792 × 1,792 | 450462.5 | 5226337.5 | 125 m | 1 m |
| Foothills | 1,280 × 1,280 | 546412.5 | 5130387.5 | 25 m | 0.25 m |
| Mountain | 1,536 × 1,536 | 560002.5 | 5118877.5 | 5 m | 0.1 m |
| Route | 1,024 × 3,584 | 561856.5 | 5115999.5 | 1 m | 0.025 m |

The mountain grid retains every fifth sample on both axes. The inner grid retains each sample and stores the height relative to 1,000 m. The two wider grids extend the skyline only. The viewer lowers distant terrain relative to the tangent plane using a spherical Earth with a 6,371 km radius. The trail profile and labels keep the original heights. All four grids use second differences, split byte planes and gzip. The height increments describe storage precision. They do not establish vertical accuracy. The scene uses a local horizontal origin at (562400, 5114400) to keep small offsets precise. The 111,554 laser returns come from the same LAS extract as Sightline. No additional points are generated for the rest of the mountain.

### Aerial imagery

The [National Map USDA NAIP service](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer) supplied these JPEG exports on 30 December 2026. Each request specifies EPSG 32610 for the extent and the image with bilinear interpolation. The links repeat the export parameters against a live mosaic. Content may change as the service updates.

| File | Output dimensions | Grid spacing | Export |
| --- | --- | ---: | --- |
| [mountain.jpg](mountain.jpg) | 1,922 × 1,922 | 4 m | [Regional extent](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox=559996,5111196,567684,5118884&bboxSR=32610&imageSR=32610&size=1922,1922&format=jpg&compressionQuality=86&interpolation=RSP_BilinearInterpolation&adjustAspectRatio=false&f=image) |
| [lower.jpg](lower.jpg) | 2,048 × 2,000 | 1 m | [South](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox=561300,5112200,563348,5114200&bboxSR=32610&imageSR=32610&size=2048,2000&format=jpg&compressionQuality=90&interpolation=RSP_BilinearInterpolation&adjustAspectRatio=false&f=image) |
| [upper.jpg](upper.jpg) | 2,048 × 2,000 | 1 m | [North](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox=561300,5114200,563348,5116200&bboxSR=32610&imageSR=32610&size=2048,2000&format=jpg&compressionQuality=90&interpolation=RSP_BilinearInterpolation&adjustAspectRatio=false&f=image) |

The **Summits** layer uses USGS reference locations for [Mount Adams](https://www.usgs.gov/volcanoes/mount-adams) (46.206°, −121.490°), [Mount Hood](https://www.usgs.gov/volcanoes/mount-hood) (45.374°, −121.695°) and [Mount Rainier](https://www.usgs.gov/volcanoes/mount-rainier) (46.853°, −121.760°). The renderer locates the highest regional terrain sample within five grid cells in each direction from a reference location. It accounts for approximate Earth curvature using a radius of 6,371 km. Distances, bearings and visibility are estimates from the model. The lighting is simulated.

The north and south exports meet at northing 5114200 m. The viewer registers the imagery to the elevation grid and simulates atmospheric perspective and light. The photographs show the land from above. The eye-level views are virtual and may mix acquisition dates. This study cannot establish present conditions, hazards or permission to travel.
