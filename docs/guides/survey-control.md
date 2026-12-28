# Survey control

[Play the Control tour](../web_map_studio/survey.html?mode=6&tour=1) or open the [crater comparison](../web_map_studio/survey.html?mode=6&check=ground) in Field Survey. The [native and WebAssembly viewers](./field-survey.md#run-field-survey-in-blood) use the same observation, height and registration routines. For a native CSV of the returns that exceed a one-metre absolute difference, run `blood run survey_studio.main -- --query '?mode=6&check=ground&limit=1' --flagged flagged.csv` from the repository root.

[Open Control](../web_map_studio/?mode=6) and start with **FEMAWA_02**. The marker represents a published Washington survey monument. Transform the coordinates at their stated epoch, compare the two height models and inspect the ground nearby. The browser and the native example use the same [`bm_geo`](../api/bm_geo.html) routines.

## Read a control point

The [Washington FEMA 3DEP report](https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/laz/geoid18/9211/supplemental/WA_FEMA_HQ_2018_Cumulative_LiDAR_Technical_Data_Report_FINAL.pdf) identifies the project reference systems in Table 2. Table 4 gives the monument positions and ellipsoid heights at epoch 2010.00. The acquisition year is 2018. Use the coordinate epoch from the survey record.

1. Leave **Source position** at NAD83(2011), epoch 2010.00. **Enter UTM** shows the same monument at approximately 559310.599 E, 5125147.769 N in zone 10N, EPSG:6339.
2. Select ITRF2014 under **Transformed position**. The horizontal shift is about 1.398 m, directed west and slightly north. The arrow shows how the coordinate labels change for one physical point. Its length is normalized. The transformed ellipsoid height is about 1180.527 m.
3. Choose **Height change** on the map. The colours and contours show the change in computed NAVD88 height, GEOID18 minus GEOID12B, in centimetres. The dashed line follows a parallel of latitude, 12 km to either side of the point. Move over the profile or use the arrow keys to read it. Home returns to the station.
4. Select **Geoid** to map undulation in metres for the chosen model. Select **Terrain** to see the relief alone. The terrain ends at the edge of the regional mosaic. Both geoid windows extend farther.
5. **Show on terrain** pins the location in a covering survey. **Save field point** adds the transformed map position, height reference and a note to the [field list](./field-survey.md). Export a JSON report to retain the full calculation.

Select **Crater rim** to start from a measured NAVD88 height. **Source geoid** records the model used for that observation. **Height model** independently selects which result to display. Change the latter to GEOID18 while keeping the source at GEOID12B. The original 2498.790 m return remains in the report and the new model gives about 2498.740 m.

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

The studio loads two small grid windows from 124° W to 120° W and 45° N to 48° N. **Load grid** accepts a local NGS binary grid up to 96 MiB, in either byte order. Select the matching model explicitly. The header stores geometry and encoding but omits the model identity. For the full CONUS release, NOAA provides [GEOID12B](https://geodesy.noaa.gov/PC_PROD/GEOID12B/Format_pc/g2012bu0.bin) and [GEOID18](https://geodesy.noaa.gov/PC_PROD/GEOID18/Format_pc/g2018u0.bin) in this format. **Restore project grid** replaces the selected local model.

Interpolation is bilinear on the surrounding four nodes, as in a [PROJ vertical grid shift](https://proj.org/en/stable/operations/transformations/vgridshift.html). Values beyond the grid are unavailable. Other interpolation methods can produce different results.

## Inspect a projected survey

[Open the crater observations](../web_map_studio/?mode=6&scene=rim) or choose **Import CSV → Open crater example**. The [UTM example file](../web_map_studio/data/rim-utm.csv) contains 26 real class 2 returns from the same LAS extract as the LiDAR view. The point numbers start at 1. The sample includes the crater rim return, the largest elevation difference and a point near the centre of each occupied 200 m cell. It deliberately includes an extreme value.

- **Imagery** places the observations over the registered NAIP photograph. Switch to **Terrain** for shaded relief or **Height change** to see both geoid models compared. The photograph and laser survey were acquired separately.
- Click a marker or use the point selector. **Home** fits the list after panning or zooming. The grid button toggles projected coordinates. The heading identifies the grid EPSG code and coordinate epoch.
- **Check elevations** starts with the observation list. Select **Crater LiDAR · Ground returns** to compare the full retained ground set. **Inspect in Control** selects the corresponding observation. **Show on terrain** returns to the grid used for that comparison, including when a local grid overlaps the project area.

For your own imagery, open an orthophoto or a registered image overlay in the field view, then switch to Control and import your list. The Imagery option appears when a registered image is available. Match the grid and epoch across the list to show its projected lines. Otherwise Control uses the loaded survey grid when available.

## Import a survey list

**Import CSV** offers a template with the four monuments and the crater return. Import up to 5,000 rows or 2 MiB. Use one header and one point per line. A row error leaves the previous list intact.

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

[Open the crater check](../web_map_studio/?mode=6&check=ground) or choose **Check elevations**. Each difference is the **terrain height minus the reference height**. Positive means the DEM is higher. The example uses the 23,187 class 2 ground returns in the shipped extract. The 1 m terrain and laser points share a source survey. Use them to check consistency. Accuracy assessment requires independent checkpoints.

- **Mean difference** measures signed bias. **Mean absolute** summarizes the typical discrepancy without cancellation. **RMSE** gives larger differences more weight. **95th percentile** uses the nearest rank of the absolute differences.
- The example has a mean absolute difference of 0.078 m and an RMSE of 0.177 m. The largest absolute difference is about 5.391 m. Follow **Inspect in Control** and **Show on terrain** to the steep crater wall. Switch to Imagery to inspect the independently acquired photo.
- Select a point on the shaded grid or use **Select largest**. Adjust the range to see smaller differences. The end bars include the tails. Changing the scale leaves all statistics unchanged.
- Choose **Observation list** or **Selected** as the reference source to check your own points. The four bundled monuments lie outside the small crater grid. **Export CSV** preserves the original coordinates as well as the comparison grid location. Excluded points get a reason and do not contribute to the statistics.

### Review large differences

Enter a limit in **Flag |Δ| above**, in metres. The check uses the absolute difference before rounding and excludes values equal to the limit. For example, entering `1` shows 152 of the 23,187 example returns. Choose a limit appropriate to your own work. Clear the box to see all matched points again.

The arrows step from the largest absolute difference to the smallest. With the map focused, use Left, Right, Home or End to move through the results and Enter to inspect a return. The map and **Export flagged** follow the limit. The statistics, histogram and **Export all CSV** keep the complete comparison. The flagged CSV records the limit and rank. The automatic colour range expands to show larger differences, and you can select a fixed scale to compare views.

For local data, open **Terrain → Open data → Coordinates, units and remote tiles**. Set the documented NAD83(2011) epoch and NAVD88 geoid before loading the elevation GeoTIFF. Repeat for the LAS or LAZ cloud. Declare a generic NAD83 UTM grid as NAD83(2011) only if its survey record supports that choice. The elevation check requires epoch 2010.00, a registered metre UTM grid and NAVD88 metadata. Raster height units are converted to metres. Laser heights must be in metres. Ground checks use the retained class 2 sample of a large file.

The LiDAR cross-section hides the terrain trace when the declared coordinate epochs or geoids differ. Use **Check elevations** to reconcile supported geoid models. Bring both surveys to the same epoch before comparing them.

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
blood test bm_geo field_survey
node --test scripts/check_map_studio.mjs
uv run scripts/check_map_control.py /tmp/field_survey
```

To rebuild the shipped windows from the full NOAA grids, run `python3 scripts/build_geoid_sample.py /path/to/cache`. The script checks the releases by SHA-256. Supply `--bounds WEST SOUTH EAST NORTH --output /path/to/windows` for a different region inside the CONUS files.
