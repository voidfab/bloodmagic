# Field Signals source data

The [field guide](../../guides/signals.md) covers interaction, file limits and units. The player opens one recording at a time. The default pair is in Washington. The Colorado pair loads only when selected.

## Gauge records

The USGS Water Data continuous measurements service supplied these instantaneous observations (statistic 00011). All accepted values below were marked Approved without qualifiers. Times are UTC, inclusive, at 15-minute intervals. The build script validates the station, coordinates, units, time series, time grid and approval before writing either recording. An upstream revision can change these data.

| Asset | Request and source | Observations |
| --- | --- | --- |
| `toutle.csv` | [Toutle River at Tower Road, WA](https://waterdata.usgs.gov/monitoring-location/USGS-14242580/) · [data](<https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items?monitoring_location_id=USGS-14242580&parameter_code=00060,00065,63680&datetime=2023-12-03T00%3A00%3A00Z%2F2023-12-10T00%3A00%3A00Z&f=json&limit=3000>) | 3–10 Dec 2023. 673 each of discharge in ft³/s (00060), gauge height in ft (00065) and turbidity in FNU (63680). |
| `boulder.csv` | [Boulder Creek at North 75th St, CO](https://waterdata.usgs.gov/monitoring-location/USGS-06730200/) · [data](<https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items?monitoring_location_id=USGS-06730200&parameter_code=00060,00065,63680&datetime=2013-09-10T00%3A00%3A00Z%2F2013-09-16T00%3A00%3A00Z&f=json&limit=5000>) | 10–16 Sep 2013. 577 discharge readings in ft³/s (00060). |

`discharge.js` contains the 673 original Toutle discharge values for the Storybook and playground miniatures. Gauge datum, terrain elevation and radar beam height have separate references.

## Radar observations

The [NOAA NEXRAD Level II archive](https://registry.opendata.aws/noaa-nexrad/) supplies the KRTX and KFTG volumes through the Unidata public bucket. The converter uses MetPy to read the original headers and reflectivity fields. Points in the plan are orientation aids. The St. Helens point is the survey centre used by Survey History.

| Asset | Original | Period on the scan date, UTC | Tilts | Gates | Finite returns |
| --- | --- | --- | ---: | ---: | ---: |
| `krtx.bin` | [KRTX 5 Dec 2023](https://unidata-nexrad-level2.s3.amazonaws.com/2023/12/05/KRTX/KRTX20231205_221249_V06) | 22:12:49.181–22:19:47.556 | 15 | 3,353,760 | 2,378,927 |
| `kftg.bin` | [KFTG 12 Sep 2013](https://unidata-nexrad-level2.s3.amazonaws.com/2013/09/12/KFTG/KFTG20130912_042509_V06.gz) | 04:25:09.852–04:29:40.297 | 14 | 3,202,560 | 1,336,939 |

SHA-256 of each downloaded archive member before conversion

```text
add7e3d1bf8f6e8bd3a55c1b896e687da2f366c2d8612e6c5b708086cb072cad  KRTX20231205_221249_V06
a3f0564f76d6c228b1319756517d4e67c5c7031d957e5903da81ff7cdec259f9  KFTG20130912_042509_V06.gz
```

Both files are gzip streams in the same format as user `.radar.gz` files. A UTF-8 JSON header followed by a single line feed records version 1, site, coordinates, volume coverage pattern, UTC bounds in milliseconds, points and sweep metadata. After it, one unsigned byte per gate runs in sweep, ray and slant-range order. Zero is missing. Other codes decode as `0.5 × code − 33` dBZ. Each slice retains the original sweep number, azimuth-sorted ray angles, individual timestamps, first-gate distance, interval in kilometres and gate count. The converter verifies that every finite value round-trips exactly.

Keep the first reflectivity sweep at each distinct median tilt (0.1° grouping) and gate centres through 150 km. Omit velocity, polarimetric channels and later passes. No interpolation fills the gaps. The reader accepts at most 32 sweeps, 2,048 rays per sweep, 4,096 gates per ray, 1 MiB of header and 16 MiB of gate bytes. The full circle needs positive azimuth steps of at most 2.1°. Section exports select the nearest measured ray on each side of the radar at each tilt. The [effective Earth model](https://www.weather.gov/media/erh/ta/ta73-7-2.pdf) uses a radius of 6,371 × 4/3 km. The [WGS 84 inverse geodesic](https://www.ngs.noaa.gov/PUBS_LIB/inverse.pdf) sets the initial bearing and distance to an in-range station.

## Station terrain

The [USGS 3D Elevation Program](https://www.usgs.gov/3d-elevation-program) supplies both 1 m source rasters. Year labels refer to the projects. The images supply context only and do not describe water depth or the exact ground surface at scan time. Coordinates below are the west and north edges in the native projected grid, rounded to metres.

| Locator | USGS tile | CRS | Upper left | Window and reduction |
| --- | --- | --- | --- | --- |
| `tower.bin` | [Western South 2016](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/WA_Western_South_2016/TIFF/USGS_one_meter_x51y514_WA_Western_South_2016.tif) · [metadata](https://www.sciencebase.gov/catalog/item/5eacf92182cefae35a24f95c) | NAD83 / UTM 10N, EPSG 26910 | 511226 E, 5132306 N | 2,048 m square, 4 × 4 means |
| `creek.bin` | [South Platte River Lot 2a 2013](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CO_SoPlatteRiver_Lot2a_2013/TIFF/USGS_one_meter_x48y444_CO_SoPlatteRiver_Lot2a_2013.tif) · [metadata](https://www.sciencebase.gov/catalog/item/5eaa4db882cefae35a220530) | NAD83 / UTM 13N, EPSG 26913 | 484277 E, 4434020 N | 1,024 m square, 2 × 2 means |

Each gzip stream holds a north-up 512 × 512 array of little-endian signed 16-bit heights in decimetres. The build rejects incomplete windows. The Boulder Creek window stays within complete coverage of Lot 2a. The station position is approximate. The local GeoTIFF reader keeps floating-point means and drops a cell if any constituent pixel is missing.

## Rebuild from the repository root

Use an empty working directory for downloaded inputs. These commands request only public data, use the project’s converters and compare the decoded assets. The first run of uv installs the Python packages specified in each script.

```sh
work=$(mktemp -d)
curl -fsSL 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items?monitoring_location_id=USGS-14242580&parameter_code=00060,00065,63680&datetime=2023-12-03T00%3A00%3A00Z%2F2023-12-10T00%3A00%3A00Z&f=json&limit=3000' -o "$work/toutle.geojson"
curl -fsSL 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items?monitoring_location_id=USGS-06730200&parameter_code=00060,00065,63680&datetime=2013-09-10T00%3A00%3A00Z%2F2013-09-16T00%3A00%3A00Z&f=json&limit=5000' -o "$work/boulder.geojson"
node scripts/build_signals_gauges.mjs "$work/toutle.geojson" "$work/toutle.csv" "$work/discharge.js"
node scripts/build_signals_gauges.mjs "$work/boulder.geojson" "$work/boulder.csv" --boulder
curl -fsSL 'https://unidata-nexrad-level2.s3.amazonaws.com/2023/12/05/KRTX/KRTX20231205_221249_V06' -o "$work/KRTX20231205_221249_V06"
curl -fsSL 'https://unidata-nexrad-level2.s3.amazonaws.com/2013/09/12/KFTG/KFTG20130912_042509_V06.gz' -o "$work/KFTG20130912_042509_V06.gz"
uv run --python 3.12 --script scripts/build_signals_radar.py "$work/KRTX20231205_221249_V06" "$work/krtx.bin"
uv run --python 3.12 --script scripts/build_signals_radar.py "$work/KFTG20130912_042509_V06.gz" "$work/kftg.bin"
uv run --python 3.12 --script scripts/build_signals_site.py "$work/tower.bin" --crop "$work/tower.tif"
uv run --python 3.12 --script scripts/build_signals_site.py "$work/creek.bin" --boulder --crop "$work/creek.tif"
for asset in toutle.csv boulder.csv discharge.js
do
  cmp "$work/$asset" "docs/web_signals_studio/data/$asset" || exit 1
done
for asset in tower.bin creek.bin krtx.bin kftg.bin
do
  gzip -dc "$work/$asset" > "$work/decoded"
  gzip -dc "docs/web_signals_studio/data/$asset" > "$work/bundled"
  cmp "$work/decoded" "$work/bundled" || exit 1
done
```

To try an independent import, choose a station CSV, its matching crop and a copy of the corresponding radar file named with a `.radar.gz` suffix. Keep the radar compressed.
