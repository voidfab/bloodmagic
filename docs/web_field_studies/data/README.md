# Field Studies data

[Field Studies](../) uses local snapshots. The [guide](../../guides/field-studies.md) shows how to run it and use the packages separately. The sources below retain their own attribution and terms.

## Riser

`cascade.json` freezes the six levels of the [Cascade 17 blueprint](https://github.com/voidfab/bloodmagic/tree/70b5e2b/docs/web_blueprint_studio). It contains 51,377 segments, 32 endpoint anchors and a cabinet. Each level has an ID, a name, an elevation in metres, deck polygons, devices and two base64 line buffers for structure and detail. Each segment is two XYZ triples in little-endian signed 16-bit centimetres. Coordinates are local to the fictional building.

The switch positions, routes, patch panel ports and outages are a model in `bm_field_studies`. The drawing uses the original XYZ coordinates for length. The extra spacing of the exploded view only affects projection. No feature sends commands to hardware.

## Swarm

`comcat.csv` contains 2,269 earthquakes from the [USGS ComCat query](https://earthquake.usgs.gov/fdsnws/event/1/query?format=csv&starttime=2004-09-20&endtime=2004-10-20&latitude=46.20&longitude=-122.18&maxradiuskm=9&eventtype=earthquake&orderby=time-asc) for 20 September through 19 October 2004 UTC. The volume covers 559,500–565,500 m E and 5,113,500–5,119,500 m N in WGS 84 / UTM zone 10N. Horizontal positions in the study are rounded to metres. Of these records, 2,250 fall within the bounds and signed depth range of −2.0 to 2.5 km. Unknown error values remain missing. See the [USGS event terms](https://earthquake.usgs.gov/data/comcat/data-eventterms.php/) for depth and reference conventions.

`helens.i16` comes from the [Project Workspace survey](../../web_project_studio/data/README.md), derived from the [USGS 3DEP n47w123 tile](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n47w123/USGS_13_n47w123.xml). The 301 × 301 grid covers the same 6 km square, including its edges. The Blood extractor interpolates the four neighbouring 10 m cell centres at each 20 m posting. Heights are signed little-endian decimetres referenced to NAVD88. Rows go north to south and columns go west to east. This is modern terrain. The detached display preserves the distinction between the terrain and earthquake depth references.

## Drift

`drifters.bdr` contains a [western North Atlantic extract](https://erddap.aoml.noaa.gov/gdp/erddap/tabledap/drifter_6hour_qc.csv?ID,time,longitude,latitude,sst,ve,vn&time%3E=2019-01-01T00:00:00Z&time%3C2024-01-01T00:00:00Z&longitude%3E=-81&longitude%3C=-38&latitude%3E=24&latitude%3C=52) of the [NOAA Global Drifter Program six-hourly data](https://doi.org/10.25921/7ntx-z961) by Lumpkin and Centurioni (2019), accessed 26 December 2026. The 2019–2023 subset covers 81° W to 38° W and 24° N to 52° N. Its 770,189 interpolated positions represent 675 IDs in 1,680 continuous runs.

`bm_drift` reads the ID, time, longitude, latitude and sea surface temperature columns. A gap starts a new run. The archive stores run ID, start time, cadence and fix count. Each six-byte fix stores two signed millidegree offsets from 60° W, 40° N and temperature in hundredths of a degree Celsius. The temperature word −32768 indicates a missing value. The graph uses the first qualifying crossing per ID, interpolated along a segment. The longitude gate, accumulated great-circle distance and elapsed times use the stored positions. No segment crosses a data gap.

`atlantic.i16` is a 300 × 198 crop of [the globe relief](../../guides/cartography.md#globe-data-and-reproduction) derived from [NOAA NCEI ETOPO 2022](https://doi.org/10.25921/fd45-gt74). The grid has six samples per degree. Rows 210–407 and columns 576–875 retain the original signed little-endian 16 m units. Relief is a shaded backdrop.

## Loom

`packages.json` records [BloodMagic at 57b9267](https://github.com/voidfab/bloodmagic/tree/57b9267). Among 592 tracked manifests there are 1,536 local edges, 652 toolchain declarations and seven external Git declarations. The local graph uses package paths for identity. Its indices refer to the ordered manifest list. Each trace follows one direction and chooses one shortest path. A declared dependency does not establish runtime impact.

## Rebuild

Run in a BloodMagic checkout with Blood 0.0.26. Use a temporary directory when comparing artifacts. The two raster commands accept the specific source layouts described above. The drifter command expects the downloaded CSV grouped by ID and ordered by time within each ID.

```sh
out="$(mktemp -d)"
blood build bm_study_data.main --release --opt 3 -o "$out/data"
"$out/data" helens docs/web_project_studio/data/terrain.tif "$out/helens.i16"
"$out/data" atlantic docs/web_map_studio/data/globe/height.i16.gz "$out/atlantic.i16"
"$out/data" gdp drifter_6hour_qc.csv "$out/drifters.bdr"
git ls-files '*package.blood' > "$out/manifests.list"
"$out/data" lineage "$out/manifests.list" "$(git rev-parse --short HEAD)" "$out/packages.json"
```

The final command reads the tracked manifests in the working tree. Run it with the source tree at the stated revision to reproduce that graph. A newer checkout will include new packages. The parser reads literal `Package` and `Dep` declarations and reports unresolved local references. It never evaluates package code or fetches dependencies. The CSV and blueprint geometry are source snapshots. A fresh network query can differ from the bundled observations.
