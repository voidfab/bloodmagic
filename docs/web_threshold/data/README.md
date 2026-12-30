# Grand Canyon Railroad Depot

[Open the live survey](../) · [Trace and travel guide](../../guides/threshold.md) · [Inspect the floor drawing](../../web_blueprint_studio/desk.html?view=depot)

The scene uses three separate sources. The footprint ties them together approximately. The reconstruction is intended for illustration and interaction. Do not use it to locate equipment or set out construction.

## Music

[South Rim](south-rim.flac) plays in the Grand Canyon film. [Snowline](snowline.flac) plays on Mount St. Helens. Its glass tones follow 128 elevations along the CAM-01 sightline. Both pieces run for 80 seconds. Blood synthesises the strings, felt piano and percussion and renders the room response. The scores include no third-party recordings. The source is in the [Threshold example](https://github.com/voidfab/bloodmagic/tree/main/examples/threshold/src). Both stereo files use 16-bit samples at 48 kHz.

```sh
blood run threshold.main -- --score > south-rim.wav
ffmpeg -i south-rim.wav -map_metadata -1 -sample_fmt s16 -compression_level 8 south-rim.flac
blood run threshold.main -- --query '?site=crater&view=sightline' --score > snowline.wav
ffmpeg -i snowline.wav -map_metadata -1 -sample_fmt s16 -compression_level 8 snowline.flac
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
