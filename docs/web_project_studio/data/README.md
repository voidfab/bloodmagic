# Field section samples

The [trail project](https://voidfab.github.io/bloodmagic/web_project_studio/?dataset=trails) and [tunnel project](https://voidfab.github.io/bloodmagic/web_project_studio/?dataset=bedretto) open the same two datasets. Each has its own origin, units and view. No transformation connects the two sites. The source data retains the terms below, separate from the software license.

## Cascade 17

`cascade.blueprint.json.gz` is a complete vector export of the repository's six-level [Blueprint Studio](../../web_blueprint_studio/) demonstration, saved in the version 1 format and compressed with `gzip -n -9`. Its 23,479 paths and 256 placements are illustrative. The site tie places the example on survey terrain. It does not describe a real building or installed equipment. Decompress the file to open the original drawing in Blueprint Studio.

## Bedretto, Switzerland

`bedretto.laz` is adapted from Pooya Hamdi (2026), [High-Resolution Terrestrial Laser Scanning Point Clouds and Surface Meshes from the Bedretto Tunnel](https://doi.org/10.3929/ethz-c-000801363), [ETH Zürich Research Collection](https://www.research-collection.ethz.ch/items/65adf5ab-b96b-4d46-afa1-6bf96417e568), licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Retain attribution and indicate changes when sharing derivatives.

The June 2025 terrestrial scan uses local BedrettoLab XYZ in metres. The 10 cm E57 subsample supplies 327,263 points. Conversion to LAS 1.2 format 2 with LAZ compression retains these points and rounds XYZ to 0.0001 m. Each eight-bit RGB channel is expanded by 257. All points in this subsample have the same colour. Normals are omitted. Return numbers are set to one. Zero intensity and class are placeholders. The example does not assign GPS times, a global reference or depth below ground.

## Mount St. Helens, Washington

- `trails.geojson` contains nine complete lines and 3,162 vertices from [USDA Forest Service National Forest System Trails](https://apps.fs.usda.gov/ArcX/rest/services/EDW/EDW_TrailNFSPublishWithDataStatus_01/MapServer/0). The query used the WGS 84 envelope `-122.235,46.155,-122.151,46.223` with an intersects relationship and output EPSG 4326. Features extend outside the box. The derivative keeps IDs and display names, rounds coordinates to seven decimal places and fixes the section order. These are independent sections. For current access, closures and conditions consult the responsible land manager.
- `terrain.tif` is derived from the [USGS 3D Elevation Program](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services), [1/3 arc-second tile n47w123](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n47w123/USGS_13_n47w123.xml). The 16 km square was resampled bilinearly from the geographic NAD83 tile into a 1,600 × 1,600 WGS 84 / UTM zone 10N grid. Heights are NAVD88 in metres. Signed 16-bit pixels use a scale of 0.1. The 10 m spacing and 0.1 m storage increment describe the raster, not the accuracy of a trail elevation. The sample uses the default horizontal transformation available to GDAL and applies no vertical datum shift.

## Rebuild offline

The build accepts three source files. Download the trail service query as GeoJSON, the [elevation tile](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n47w123/USGS_13_n47w123.tif) and the 10 cm E57 from ETH. These snapshots were retrieved on 26 December 2026. Live layers and current tiles can change. Retain the original snapshots to reproduce the geometry.

```sh
python3 -m pip install numpy rasterio pye57 'laspy[lazrs]'
python3 scripts/build_field_sections.py trails-original.geojson USGS_13_n47w123.tif tunnel-10cm.e57
blood run bm_study_data.main -- trails docs/web_project_studio/data/terrain.tif docs/web_project_studio/data/terrain.tif
blood test bm_route_profile bm_section_view bm_cloud_section bm_project bm_workspace --timeout 180
```

The second step changes no height. It puts the tiles of Monitor Ridge first in the file and the others behind them by distance, so that Trail Survey can show that ground before the rest has arrived.

| Input snapshot | SHA-256 |
| --- | --- |
| Trail service response | `2bb9b19ba2e277087173d0b27fc73b8bbbcbf914d32feac288705980e8327cd6` |
| USGS tile | `ab4fb0a2afa65c49c41cb0c59c5ea102329b6e1e47425159b884d05f540c4bb5` |
| E57 subsample | `99576692353326dea7f51babaa7536c0b24bf3437dc3e92d3850d9fea09299e8` |
