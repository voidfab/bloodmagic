#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "laspy==2.7.0", "numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2",
# ]
# ///
"""Compare the Blood survey CLI to explicit PROJ operations and the studio
height statistics to the source grid. No remote grids or services needed.
Optionally check every row of an exported crater ground comparison and
compare the project grids to the equivalent PROJ GeoTIFFs.
"""

import argparse
import csv
import gzip
import io
import subprocess
from pathlib import Path

import laspy
import numpy as np
import rasterio
from pyproj import Geod, Transformer
from pyproj.enums import TransformDirection as Direction


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "docs/web_map_studio/data"
# Geographic 3D EPSG -> geocentric EPSG, operation from ITRF2014.
FRAMES = {6319: (6317, 8970), 7912: (7789, None), 9989: (9988, 9991),
          9754: (9753, 9757), 10605: (10604, 9991)}
STATION = (-122.23017705277778, 46.277314677777774, 1180.886, 2010.0)


def run(exe, *args):
    with io.StringIO(subprocess.check_output([exe, *map(str, args)], cwd=ROOT, text=True)) as out:
        return next(csv.DictReader(out))


def check_frames(exe):
    cart = {code: Transformer.from_crs(code, en, always_xy=True) for code, (en, _) in FRAMES.items()}
    # EPSG:9757 and 10608 are geocentric identities. Apply the separate
    # geodetic conversions for GRS 80 and WGS 84 even in those cases.
    ops = {code: Transformer.from_pipeline(f"EPSG:{op}") if op else None for code, (_, op) in FRAMES.items()}
    geod = Geod(ellps="GRS80")
    cases = [STATION, (-104.99, 39.74, 1608.0, 2021.25), (-149.9, 61.2, -20.0, 2004.75)]
    observed = []
    for lon, lat, h, epoch in cases:
        for src in FRAMES:
            v = (*cart[src].transform(lon, lat, h), epoch)
            if ops[src]:
                v = ops[src].transform(*v, direction=Direction.INVERSE)
            for dst in FRAMES:
                p = ops[dst].transform(*v) if ops[dst] else v
                x, y, z = cart[dst].transform(*p[:3], direction=Direction.INVERSE)
                result = run(exe, "frame", src, dst, epoch, lon, lat, h)
                np.testing.assert_allclose(float(result["epoch"]), epoch, rtol=0, atol=1e-12)
                distance = geod.inv(x, y, float(result["lon_deg"]), float(result["lat_deg"]))[2]
                observed.append([distance, abs(z - float(result["ellipsoid_m"]))])
    np.testing.assert_allclose(observed, 0, rtol=0, atol=1e-6)
    print(f"{len(observed)} frame checks · maximum horizontal and height differences (m)", np.max(observed, axis=0))


def check_models(exe, grids):
    x, y, h, _ = STATION
    for model, filename, expected in [("geoid12b", "us_noaa_g2012bu0.tif", -20.3105404860),
                                      ("geoid18", "us_noaa_g2018u0.tif", -20.2609311078)]:
        values = run(exe, "height", model, "ellipsoid", x, y, h)
        np.testing.assert_allclose(float(values["undulation_m"]), expected, rtol=0, atol=1e-8)
        back = run(exe, "height", model, "navd88", x, y, values["navd88_m"])
        np.testing.assert_allclose(float(back["ellipsoid_m"]), h, rtol=0, atol=1e-8)
        if grids:
            op = Transformer.from_pipeline(f"+proj=vgridshift +grids={grids / filename} +multiplier=1")
            rng = np.random.default_rng(2010)
            for lon, lat in zip(rng.uniform(-124, -120, 32), rng.uniform(45, 48, 32)):
                n = run(exe, "height", model, "ellipsoid", lon, lat, h)
                np.testing.assert_allclose(float(n["undulation_m"]), op.transform(lon, lat, 0)[2], rtol=0, atol=1e-7)
    print("Height conversions verified" + (" · 64 PROJ grid samples" if grids else ""))


def check_terrain(export):
    with gzip.open(DATA / "rim.las.gz", "rb") as compressed:
        las = laspy.read(io.BytesIO(compressed.read()))
    ground = np.asarray(las.classification) == 2
    x, y, z = (np.asarray(v)[ground] for v in (las.x, las.y, las.z))
    with rasterio.open(DATA / "rim-elevation.tif") as dataset:
        values = dataset.read(1).astype(np.float64)
        col, row = ~dataset.transform * (x, y)
    i, j = np.floor(col - .5).astype(int), np.floor(row - .5).astype(int)
    dx, dy = col - .5 - i, row - .5 - j
    surface = ((values[j, i] * (1 - dx) + values[j, i + 1] * dx) * (1 - dy)
               + (values[j + 1, i] * (1 - dx) + values[j + 1, i + 1] * dx) * dy)
    d = surface - z
    stats = [np.mean(d), np.mean(abs(d)), np.sqrt(np.mean(d**2)),
             np.quantile(abs(d), .95, method="inverted_cdf"), np.max(abs(d))]
    np.testing.assert_equal(len(d), 23187)
    np.testing.assert_allclose(stats, [.00986762165, .07794972876, .17661224353, .24369396403, 5.3908756859],
                               rtol=0, atol=1e-7)
    print(f"{len(d):,} ground returns · mean, MAE, RMSE, absolute P95, absolute max (m)", np.array(stats))
    if export:
        with export.open(newline="", encoding="utf-8-sig") as f:
            rows = list(csv.DictReader(f))
        np.testing.assert_equal(len(rows), len(d))
        np.testing.assert_equal({r["source_grid_epsg"] for r in rows}, {"6339"})
        for key, ref in [("source_easting_m", x), ("source_northing_m", y), ("source_height_m", z),
                         ("easting_m", x), ("northing_m", y), ("point_navd88_m", z),
                         ("terrain_navd88_m", surface), ("terrain_minus_point_m", d)]:
            np.testing.assert_allclose([float(r[key]) for r in rows], ref, rtol=0, atol=1e-7)
        print("Studio CSV matches source positions, both height columns and all signed differences.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("executable", type=Path, help="Compiled field_survey executable")
    parser.add_argument("--export", type=Path, help="CSV from Check elevations with both crater datasets")
    parser.add_argument("--grids", type=Path, help="Folder containing the two PROJ GeoTIFFs")
    args = parser.parse_args()
    exe = args.executable.resolve()
    check_frames(exe)
    check_models(exe, args.grids.resolve() if args.grids else None)
    check_terrain(args.export)


if __name__ == "__main__":
    main()
