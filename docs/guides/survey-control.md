# Survey control

[Play the Control tour](../web_map_studio/?mode=6&tour=1) or open the [crater comparison](../web_map_studio/?mode=6&check=ground) in Field Survey. The [native and WebAssembly viewers](./field-survey.md#run-field-survey-in-blood) use the same observation, height and registration routines. For a native CSV of the returns that exceed a one-metre absolute difference, run `blood run survey_studio.main -- --query '?mode=6&check=ground&limit=1' --flagged flagged.csv` from the repository root.

[Open Control](../web_map_studio/?mode=6) and start with **FEMAWA_02**. The marker represents a published Washington survey monument. Transform the coordinates at their stated epoch, compare the two height models and inspect the ground nearby. The browser and the native example use the same [`bm_geo`](../api/bm_geo.html) routines.

## Read a control point

The [Washington FEMA 3DEP report](https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/laz/geoid18/9211/supplemental/WA_FEMA_HQ_2018_Cumulative_LiDAR_Technical_Data_Report_FINAL.pdf) identifies the project reference systems in Table 2. Table 4 gives the monument positions and ellipsoid heights at epoch 2010.00. The acquisition year is 2018. Use the coordinate epoch from the survey record.

1. Choose **Edit** in the Control point panel. Leave the source at NAD83(2011), epoch 2010.00. **Enter UTM** shows the same monument at approximately 559310.599 E, 5125147.769 N in zone 10N, EPSG:6339.
2. Select ITRF2014 under **Transformed position**. The horizontal shift is about 1.398 m, directed west and slightly north. The arrow shows how the coordinate labels change for one physical point. Its length is normalized. The transformed ellipsoid height is about 1180.527 m.
3. Press **L** or select the current layer on the map and choose **Height change**. The colours and contours show the change in computed NAVD88 height, GEOID18 minus GEOID12B, in centimetres. The dashed line follows a parallel of latitude, 12 km to either side of the point. Move over the profile or use the arrow keys to read it. Home returns to the station.
4. Choose **GEOID12B** or **GEOID18** to map undulation in metres. **Relief** shows the regional terrain. Both geoid windows extend beyond the elevation mosaic.
5. Choose **Field point** or press **N**. **Show on map** pins the solved position on a covering survey. **Save field point** adds the position and measured height to the [field notebook](./field-survey.md#record-field-points). Export **Field points / GeoJSON** before leaving Survey. Use **Export → Point report / JSON** to retain the full calculation.

Select the crater return from the station list to start with a measured NAVD88 height. The source model in **Edit** belongs to the observation. In **Field point**, choose **GEOID18** for the reported height while keeping the source at GEOID12B. The original 2498.790 m return remains in the report and the new model gives about 2498.740 m. The stored note includes the source frame, coordinate epoch, original height and applicable models. The position is WGS 84 (G2139). For an observation outside the height grids, **Default** keeps the ellipsoid height. Sampling the terrain at this location leaves the saved height unchanged.

## Choose a reference frame

The supported EPSG codes identify geographic 3D systems. Supply longitude and latitude in decimal degrees, height in metres and the epoch in decimal years. A generic WGS 84 tag such as EPSG:4326 or EPSG:4979 lacks the realization needed to choose these operations.

| Frame | EPSG | Operation |
| --- | --- | --- |
| NAD83(2011) | 6319 | [EPSG 8970](https://epsg.io/8970), ITRF2014 to NAD83(2011) |
| ITRF2014 | 7912 | Common geocentric frame |
| ITRF2020 | 9989 | [EPSG 9991](https://epsg.io/9991), ITRF2014 to ITRF2020 |
| WGS 84 (G2139) | 9754 | [EPSG 9757](https://epsg.io/9757), aligned with ITRF2014 |
| WGS 84 (G2296) | 10605 | [EPSG 10608](https://epsg.io/10608), aligned with ITRF2020 |

Blood converts through Earth-centred Cartesian coordinates and evaluates the [Helmert parameters and rates](https://proj.org/en/stable/operations/transformations/helmert.html) at the supplied epoch. The output retains that epoch. Changing the epoch field changes the input declaration. Moving a point through time requires a separate velocity or deformation model.

Use the EPSG area and dates of applicability for the survey. The NAD83(2011) check is a bounding rectangle. Grid coverage alone cannot establish that the operations apply at a site. The JSON report includes reverse ECEF closure in metres. Closure tests numerical reversibility. Field accuracy also depends on the observations, transformations and model uncertainty.

## Compare height models

For a fixed NAD83(2011) position at epoch 2010.00, compute NAVD88 height **H = h − N**. Here h is ellipsoid height and N is the model's geoid undulation. At FEMAWA_02 the ellipsoid height is 1180.886 m.

| Model | Undulation N | NAVD88 H |
| --- | --- | --- |
| GEOID12B | −20.311 m | 1201.197 m |
| GEOID18 | −20.261 m | 1201.147 m |

The difference is about −4.96 cm before rounding. Changing the model does not imply that the ground moved. For other epochs the studio leaves the NAVD88 result blank. Review the [NOAA model guidance](https://geodesy.noaa.gov/GEOID/GEOID18/geoid18_tech_details.shtml) before interpreting results.

The studio loads two small grid windows from 124° W to 120° W and 45° N to 48° N. **Models → Open grid** accepts a local NGS binary grid up to 96 MiB, in either byte order. Select the matching model explicitly. The header stores geometry and encoding but omits the model identity. For the full CONUS release, NOAA provides [GEOID12B](https://geodesy.noaa.gov/PC_PROD/GEOID12B/Format_pc/g2012bu0.bin) and [GEOID18](https://geodesy.noaa.gov/PC_PROD/GEOID18/Format_pc/g2018u0.bin) in this format. **Restore window** replaces the selected local model.

Interpolation is bilinear on the surrounding four nodes, as in a [PROJ vertical grid shift](https://proj.org/en/stable/operations/transformations/vgridshift.html). Values beyond the grid are unavailable. Other interpolation methods can produce different results.

## Inspect a projected survey

[Open the crater observations](../web_map_studio/?mode=6&scene=rim) or choose **Open → Open crater example**. The [UTM example file](../web_map_studio/data/rim-utm.csv) contains 26 real class 2 returns from the same LAS extract as the LiDAR view. The point numbers start at 1. The sample includes the crater rim return, the largest elevation difference and a point near the centre of each occupied 200 m cell. It deliberately includes an extreme value.

- **Aerial** places the observations over the registered NAIP photograph. Use **Survey DEM** for shaded relief. Press **V** to compare the two, then drag the divider. **Height change** compares the geoid models. The photograph and laser survey were acquired separately.
- Click a marker or press **/** to find a station by name. **Fit** or **R** frames the observations. **G** toggles the coordinate grid. **Home** returns the profile reading to the station.
- **Check terrain** starts with the observation list. **Ground returns** compares the retained ground set. **Inspect in Control** selects a return. Choose **Field point → Show on map** to inspect the grid at the same location.

For your own imagery, open **Open → Local survey → Aerial image** in Control. Use an RGB GeoTIFF or a photo with a matching world file. Register the horizontal system and import your observations with **Open → Import CSV**. Match the grid and epoch across the list to show its projected lines.

## Import a survey list

**Open → CSV template** offers a template with the four monuments and the crater return. Import up to 5,000 rows or 2 MiB. Use one header and one point per line. A row error leaves the previous list intact.

```csv
name,epsg,epoch,longitude_deg,latitude_deg,height_m,height_type,model
FEMAWA_02,6319,2010,-122.23017705277778,46.277314677777774,1180.886,ellipsoid,
```

For projected coordinates, use a NAD83(2011) UTM code from 6328 through 6348, covering northern zones 59, 60 and 1 through 19.

```csv
name,epsg,epoch,easting_m,northing_m,height_m,height_type,model
Rim,6339,2010,562499.48,5115502.53,2498.79,navd88,geoid12b
```

NAVD88 input requires NAD83(2011), epoch 2010.00 and a source model of `geoid12b` or `geoid18`. Load the necessary grids before importing. Select a target frame, then **Export**. The list CSV keeps the source coordinates in the input format, including the original UTM zone and metre values for projected lists. It adds the transformed positions, shifts and both height models where available. The selected JSON includes a manual edit or a point picked on a map. The profile CSV gives signed east distance and height change. The PNG captures the comparison map. Data loaded from disk stays in the browser tab.

## Check terrain heights

[Open the crater check](../web_map_studio/?mode=6&check=ground) or choose **Open → Ground returns**. Each difference is the **terrain height minus the reference height**. Positive means the DEM is higher. The example uses the 23,187 class 2 ground returns in the shipped extract. The 1 m terrain and laser points share a source survey. Use them to check consistency. Accuracy assessment requires independent checkpoints.

- **Mean difference** measures signed bias. **Mean absolute** summarizes the typical discrepancy without cancellation. **RMSE** gives larger differences more weight. **95th percentile** uses the nearest rank of the absolute differences.
- The example has a mean absolute difference of 0.078 m and an RMSE of 0.177 m. The largest absolute difference is about 5.391 m. Follow **Inspect in Control** and **Field point → Show on map** to the steep crater wall. Switch to Imagery to inspect the independently acquired photo.
- Select a point on the shaded grid or use **Largest**. Adjust the range to see smaller differences. The end bars include the tails. Changing the scale leaves all statistics unchanged.
- In **Review**, choose **Observation list** or **Selected point** as the reference source to check your own points. The four bundled monuments lie outside the small crater grid. **All CSV** preserves the original coordinates as well as the comparison grid location. Excluded points get a reason and do not contribute to the statistics.

### Review large differences

Open **Review** and enter a limit in **Flag differences above (m)**. Choose **Apply limit**. The check uses the absolute difference before rounding and excludes values equal to the limit. For example, entering `1` shows 152 of the 23,187 example returns. Choose a limit appropriate to your own work. Clear the box to see all matched points again.

The arrows step from the largest absolute difference to the smallest. With the map focused, use Left, Right, Home or End to move through the results and Enter to inspect a return. The map and **Flagged CSV** follow the limit. The statistics, histogram and **All CSV** keep the complete comparison. The flagged CSV records the limit and rank. The automatic colour range expands to show larger differences, and you can select a fixed scale to compare views.

For local checks, choose **Open → Local survey** in Control. Register the elevation GeoTIFF and the LAS or LAZ file separately. For each, supply the documented NAD83(2011) UTM zone, epoch 2010.00 and NAVD88 height model. Supply coordinates and heights in metres. A generic NAD83 zone alone cannot establish the realization. Ground checks use the retained class 2 sample. The file controls also support a registered aerial image and checking imported observations against the grid.

The LiDAR cross-section hides the terrain trace when the declared coordinate epochs or geoids differ. Use the elevation check to reconcile supported geoid models. Bring both surveys to the same epoch before comparing them.

Height checks use the original affine pixel grid. A missing cell stays missing. Different geoid models are reconciled through ellipsoid height. The web map uses WGS 84 (G2139) and zero ellipsoid height for planar registration. Inspecting a 3D observation uses its measured height. Keep the source CRS, epoch, units and model with any exported grid.

## Use Blood offline

Create a `FramePoint` from an ellipsoid height. Check the optional result for a point outside the operation's domain.

```blood
fn station() -> Option<bm_geo.FramePoint> {
    let p = bm_geo.LonLat { lon: -122.23017705278, lat: 46.27731467778 }
    let observation = bm_geo.FramePoint {
        frame: .Nad83_2011, epoch: 2010.0
        position: bm_geo.Geodetic { point: p, height_m: 1180.886 }
    }
    observation.transform(.Itrf2014)
}
```

For grid range reads, `NgsGrid.decode` needs the 44-byte header and total length. `NgsGrid.cell` gives two offsets. Fetch eight bytes at each offset for `GeoidCell.interpolate`. With the full model in memory, call `FramePoint.navd88` or `NgsGrid.from_navd88`. For projected DEMs use `RasterRef.compare_height` and accumulate valid signed differences with `HeightStats.new` and `HeightStats.add`.

Build the command-line example at the repository root. The optional final argument to `height` is a matching local NGS binary file. This subcommand assumes NAD83(2011) at epoch 2010.00.

```sh
blood build field_survey.main --dev -o /tmp/field_survey
/tmp/field_survey frame 6319 7912 2010 -122.23017705277778 46.277314677777774 1180.886
/tmp/field_survey height geoid12b ellipsoid -122.23017705277778 46.277314677777774 1180.886
/tmp/field_survey height geoid18 navd88 -122.19006898298223 46.190230312507516 2498.79
```

## Independent checks

Run the native and browser module tests, then compare the CLI with explicit PROJ operations. The optional `--export` argument takes the CSV from the default crater elevation check. To verify interpolated geoid samples, pass `--grids` with a directory containing PROJ's [GEOID12B GeoTIFF](https://cdn.proj.org/us_noaa_g2012bu0.tif) and [GEOID18 GeoTIFF](https://cdn.proj.org/us_noaa_g2018u0.tif).

```sh
blood test bm_geo field_survey bm_survey_control bm_survey_map bm_survey_view survey_studio survey_surface survey_wasm --timeout 240
blood run survey_studio.main -- --query '?mode=6&check=ground' --all /tmp/bloodmagic-ground.csv
uv run scripts/check_map_control.py /tmp/field_survey --export /tmp/bloodmagic-ground.csv
```

To rebuild the shipped windows from the full NOAA grids, run `python3 scripts/build_geoid_sample.py /path/to/cache`. The script checks the releases by SHA-256. Supply `--bounds WEST SOUTH EAST NORTH --output /path/to/windows` for a different region inside the CONUS files.
