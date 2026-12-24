# Terrain and field surveys

[Open Map Atlas](../web_map_studio/) to inspect a 12.49 km transect across Mount St. Helens in Washington. The elevation, satellite scene and laser returns come from three independent surveys. The example runs from the files served with this site. Local imports are processed in the browser.

## Trace a section

1. In Terrain, drag the map to pan. Scroll or pinch to zoom. Fit shows the complete raster. Click a location to pin the inspector. The coordinate readout includes latitude, longitude and the local UTM zone.
2. Drag either orange endpoint, or choose Measure and click A and B. Move along the chart to find a ridge on the map. The gradient reads the terrain in metres. The Relief controls only change the lighting.
3. In Analysis, choose Slope angle, Hillshade or Surface normals. The legend for slope spans 0° to 90°. Aspect points downhill, clockwise from true north. Flat ground has no aspect.
4. Click Compare and move the divider to check terrain against imagery. In Imagery, try near infrared or the vegetation index. The index uses (B08 − B04) / (B08 + B04). A zero denominator or a scene class outside 4–7 leaves a gap.
5. In LiDAR, drag to orbit, hold Shift to pan and scroll to zoom. Pick a return in the scene or cross-section. Filter by class, change the strip width and select Isolate strip to remove points outside it. Show on terrain locates the sample on the elevation map.

With the map focused, arrow keys pan, plus and minus zoom, Home fits the survey and Enter chooses the centre. Escape cancels a measurement or releases a pin. On the profile use Left, Right, Home and End. Press R to reset the view.

## Bring a survey

Select Open data. Choose New survey to replace the local dataset, or Imagery over active map to register a photo on the current terrain. The dataset menu switches between the example, your local survey and a generated island. Data stays in memory until replaced or the page is closed.

| Input | Supported in this studio |
| --- | --- |
| GeoTIFF or BigTIFF | One elevation band or 8-bit RGB/RGBA. Top-left, interleaved strips or tiles. Uncompressed, LZW or Deflate. Integer heights at 8, 16 or 32 bits, floating point at 32 or 64 bits. |
| Orthophoto | Select the orthorectified JPEG, PNG or WebP and its world file together. Enter the horizontal EPSG code first. A photograph with only a camera GPS position needs orthorectification before use. |
| Raster PMTiles v3 | PNG, JPEG, WebP or AVIF if the browser can decode it. Use Terrarium or Terrain RGB for lossless elevation PNGs. The automatic choice reads the encoding metadata and otherwise displays an image. |
| LiDAR | LAS 1.2–1.4, point formats 0–10. Plain LAS or a gzip wrapper. Decompress LAZ or COPC to LAS before opening. |

Open Coordinates, units and remote tiles to set a world-file EPSG code, override height units or enter an HTTPS PMTiles URL. The remote server needs CORS permission and byte ranges with Content-Range exposed. A complete response is accepted up to 16 MiB. Use uncompressed or gzip directories and payloads in the browser. Vector data needs a separate style and renderer.

The browser limits images to 16 megapixels. It reads a PMTiles overview of at most 8 × 8 tiles and warps the result to a north-up display up to 2048 pixels on the long side. For local elevation data, probe heights and profile samples use the decoded source raster. A profile can have up to 16,385 samples. Crop larger surveys to the area of interest. LAS files above 240,000 points use a systematic sample. The point count and sampling interval appear in Source.

## Coordinate and height conventions

- Geographic coordinates in Blood, CSV and GeoJSON are longitude first, then latitude. The inspector and its Copy button use latitude first. The display uses [Web Mercator](https://proj.org/en/stable/operations/projections/webmerc.html). Horizontal input can be WGS 84 (EPSG:4326), Web Mercator (3857) or WGS 84 UTM (32601–32660 north, 32701–32760 south).
- A raster transform uses the upper-left pixel corner. Pixel centres add half a column and half a row. World files use centre coordinates. Both basis vectors are retained for rotation and shear. See the [GDAL geotransform guide](https://gdal.org/en/stable/tutorials/geotransforms_tut.html) and the [GeoTIFF standard](https://docs.ogc.org/is/19-008r4/19-008r4.html).
- The interactive transect follows the straight line drawn on the map. Horizontal distance integrates the local WGS 84 scale along it. Each elevation is interpolated from neighbouring valid pixels. Missing cells interrupt the line and leave ascent and descent unknown. Gain and loss sum sample differences without smoothing.
- Elevations default to metres if units are absent. Set international feet or US survey feet explicitly when needed. A missing vertical datum stays unknown. Ellipsoidal height, orthometric height and local project height are different references. No automatic geoid correction is applied.
- The example cloud uses NAD83(2011) / UTM 10N, EPSG:6339. Its outline and point link use the corresponding WGS 84 zone for approximate visual alignment. Original cloud coordinates are preserved. Transform source datums and check control points before combining precise field measurements.

## Export

Export saves a PNG of the current view, GeoJSON with a point and the visible transect, or a profile CSV. A map PNG includes labels and attribution. Use GeoJSON or CSV to retain coordinates. Orthometric heights are named properties on 2D GeoJSON features. The optional third coordinate in [GeoJSON](https://www.rfc-editor.org/rfc/rfc7946#section-4) denotes ellipsoidal height.

In LiDAR the cross-section CSV contains the displayed returns in the active strip with source X, Y, Z, intensity, classification, return number and return count. Filtering and sampling apply before export.

## Use the Blood packages

The four map libraries keep the measurement model separate from rendering.

- [bm_geo](../api/bm_geo.html) supplies geographic, Earth-centred and [local tangent](https://proj.org/en/stable/operations/conversions/topocentric.html) coordinates, [UTM](https://proj.org/en/stable/operations/projections/tmerc.html), raster registration and [LAS](https://lasformat.org/) record decoding.
- [bm_map_tiles](../api/bm_map_tiles.html) resolves [PMTiles v3](https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md) ranges. Open an archive prefix and file size with `ArchiveIndex.open`, then fetch the spans returned by `lookup` and `lookup_leaf`. The native reader supports raw, gzip and Zstandard blocks. Tile payloads retain their image format.
- [bm_map_topo](../api/bm_map_topo.html) decodes [Terrarium](https://github.com/tilezen/joerd/blob/master/docs/formats.md) and [Terrain RGB](https://docs.mapbox.com/data/tilesets/guides/access-elevation-data/) from straight RGBA. `SurveyGrid` samples elevation, computes the Horn gradient on oriented pixels and follows a line in the raster CRS.
- [bm_map_galaxy](../api/bm_map_galaxy.html) handles procedural star fields and route finding. Globe, Galaxy and the generated island remain available separately from measured terrain.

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
- Contains modified Copernicus Sentinel data 2024. [Sentinel-2A L2A, 6 September 2024, 19:21 UTC](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_10TES_20240906_0_L2A). The visible layer is a display stretch of B04, B03 and B02. The analysis archive stores B08 and B04 in reflectance steps of 0.004 and a nearest-neighbour scene classification. NDVI is an approximate visualization.
- The one-kilometre crater extract comes from [USGS WA_FEMAHQ_2018_D18, tile 10TES6215](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/WA_FEMAHQ_2018_D18/WA_FEMAHQ_B2A_2018/LAZ/USGS_LPC_WA_FEMAHQ_2018_D18_10TES6215.laz). It retains 111,554 original returns, selecting the nearest valid return to each 3 m cell centre after excluding withheld and noise records. It preserves the LAS coordinate scales and source classes.

Rebuild the standalone browser module with `sh scripts/build_map_wasm.sh`. To regenerate the sample, run `uv run scripts/build_map_sample.py /path/to/cache`. Keep that download cache outside the repository. The upstream USGS current DEM can change, so keep your source windows to reproduce a particular survey.
