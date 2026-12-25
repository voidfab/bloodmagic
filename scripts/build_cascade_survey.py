#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "rasterio==1.5.2", "numpy==2.5.5", "laspy==2.7.0", "lazrs==0.9.0", "pyproj==3.8.0",
# ]
# ///
"""Crop the public Map Atlas sources to the Cascade 17 practice site.

Pass the same external cache as build_map_sample.py. Keep all non-withheld
returns except noise within the window. Preserve the original point records.
"""
import argparse
from pathlib import Path

import laspy
import numpy as np
import rasterio
from pyproj import CRS
from rasterio.windows import Window

DOCS = Path(__file__).resolve().parents[1] / "docs"
DATA = DOCS / "web_map_studio/data"
OUTPUT = DOCS / "web_blueprint_studio/samples"


def build(cache, output):
    output.mkdir(exist_ok=True, parents=True)
    with rasterio.open(DATA / "rim-elevation.tif") as src:
        window = Window(578, 92, 181, 153)
        samples = src.read(1, window=window)
        with rasterio.open(output / "cascade-ground.tif", "w", driver="GTiff",
                           width=181, height=153, count=1, dtype=samples.dtype,
                           crs=src.crs, transform=src.window_transform(window),
                           compress="deflate") as dst:
            dst.write(samples, 1)

    with laspy.open(cache / "rim.laz") as src:
        h = src.header
        if h.point_format.id != 6 or h.parse_crs().sub_crs_list[0] != CRS.from_epsg(6339):
            raise ValueError("Expected the original USGS 10TES6215 granule")
        parts = []
        for points in src.chunk_iterator(500_000):
            mask = ((points.x >= 562496) & (points.x < 562640)
                    & (points.y >= 5115875) & (points.y < 5115987)
                    & (points.withheld == 0) & ~np.isin(points.classification, [7, 18]))
            if mask.any():
                parts.append(points.array[mask])
        if not parts:
            raise ValueError("Wrong tile or empty site")
        record = laspy.PackedPointRecord(np.concatenate(parts), h.point_format)
        if len(record) > 240_000:
            raise ValueError("Site window exceeds the studio point budget")
        las = laspy.LasData(h.copy(), record)
        las.update_header()
        path = output / "cascade-returns.laz"
        las.write(path)
        reread = laspy.read(path)
        np.testing.assert_array_equal(reread.points.array, record.array)
        print(f"Verified {len(record):,} complete point records in {path.name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    build(args.cache, args.output)
