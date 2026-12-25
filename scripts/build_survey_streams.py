#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12,<3.14"
# dependencies = [
#   "copclib==2.6.3", "laspy==2.7.0", "lazrs==0.9.0", "numpy==2.5.5",
#   "pyproj==3.8.0", "rasterio==1.5.2"
# ]
# ///
"""Make indexed windows of the public USGS and USDA sources for Blueprint Studio.

Use the Map Atlas cache containing the original 10TES6215 LAZ tile.
--full retains the entire source tile and requires an external output path.
The point data are partitioned, never rescaled or synthesized.
"""
import argparse
from pathlib import Path

import copclib as copc
import laspy
import numpy as np
import rasterio
from pyproj import CRS
from rasterio.transform import from_origin
from rasterio.windows import Window

DOCS = Path(__file__).resolve().parents[1] / "docs"
DATA = DOCS / "web_map_studio/data"
OUTPUT = DOCS / "web_blueprint_studio/samples"


def indexed_cloud(source, output, full):
    cloud = laspy.read(source)
    h = cloud.header
    if h.point_format.id != 6 or h.parse_crs().sub_crs_list[0] != CRS.from_epsg(6339):
        raise ValueError("Expected the original WA_FEMAHQ_2018_D18 10TES6215 LAZ")
    if not full:
        mask = ((cloud.x >= 562440) & (cloud.x < 562696)
                & (cloud.y >= 5115819) & (cloud.y < 5116043)
                & (cloud.withheld == 0) & ~np.isin(cloud.classification, [7, 18]))
        cloud = cloud[mask]
        cloud.update_header()
        h = cloud.header
    size = 1024 if full else 256
    center = np.array([562500., 5115500., 2380.] if full else [562568., 5115931., 2250.])
    low = center - size / 2
    # Store positions as 16-bit cell indices in the root cube. Subdivision
    # uses their high bits. The output records retain original LAS precision.
    n = len(cloud.points)
    cells = np.empty((n, 3), dtype=np.uint16)
    for axis, col in enumerate("xyz"):
        q = (cloud[col] - low[axis]) * (65536 / size)
        if not np.all((q >= 0) & (q < 65536)):
            raise ValueError("Returns outside the test cube")
        cells[:, axis] = q
    cfg = copc.CopcConfigWriter(6, copc.Vector3(*h.scales), copc.Vector3(*h.offsets),
                                h.parse_crs().to_wkt(version="WKT1_GDAL"))
    cfg.las_header.min = copc.Vector3(*h.mins)
    cfg.las_header.max = copc.Vector3(*h.maxs)
    if h.global_encoding.gps_time_type:
        cfg.las_header.SetGpsTimeBit()
    cfg.copc_info.center_x, cfg.copc_info.center_y, cfg.copc_info.center_z = center
    cfg.copc_info.halfsize = size / 2
    cfg.copc_info.spacing = size / 32
    writer = copc.FileWriter(str(output), cfg)
    nodes = 0
    written = 0

    def descend(depth, x, y, z, indices):
        nonlocal nodes, written
        # One original return per occupied grid cell in the parent. All
        # remaining points go to exactly one child. Retain acquisition order.
        more = len(indices) > 12500 and depth < 10
        chosen = indices
        if more:
            bits = 11 - depth
            cell = np.zeros(len(indices), dtype=np.uint16)
            for j in range(3):
                cell |= ((cells[indices, j] >> bits) & 31) << (j * 5)
            first = np.full(32768, len(indices), dtype=np.uint32)
            np.minimum.at(first, cell, np.arange(len(indices), dtype=np.uint32))
            picked = np.zeros(len(indices) + 1, dtype=bool)
            picked[first] = True
            chosen = indices[picked[:-1]]
        raw = cloud.points.array[chosen].view("i1")
        writer.AddNode(copc.VoxelKey(depth, x, y, z), copc.VectorChar(raw))
        nodes += 1
        written += len(chosen)
        if more:
            left = indices[~picked[:-1]]
            child = np.zeros(len(left), dtype=np.uint8)
            for j in range(3):
                child |= ((cells[left, j] >> (15 - depth)) & 1).astype("u1") << j
            for k in range(8):
                part = left[child == k]
                if len(part):
                    descend(depth + 1, 2*x + (k & 1), 2*y + ((k >> 1) & 1),
                            2*z + (k >> 2), part)

    descend(0, 0, 0, 0, np.arange(n, dtype=np.uint32))
    writer.Close()
    assert written == n
    with laspy.CopcReader.open(output) as reader:
        assert reader.header.point_count == n
        # Cross-check the original Cascade site independently of node order.
        lo = np.array([562496., 5115875.])
        hi = np.array([562639.99, 5115986.99])
        pts = reader.query(bounds=laspy.copc.Bounds(lo, hi))
        wanted = ((cloud.x >= lo[0]) & (cloud.x <= hi[0])
                  & (cloud.y >= lo[1]) & (cloud.y <= hi[1]))
        a = np.sort(cloud.points.array[wanted].view("V30"))
        b = np.sort(pts.array.view("V30"))
        np.testing.assert_array_equal(a, b)
        if not full:
            expected = laspy.read(OUTPUT / "cascade-returns.laz")
            np.testing.assert_array_equal(a, np.sort(expected.points.array.view("V30")))
        print(f"{output.name} verified {len(a):,} site records in {n:,} points, {nodes:,} nodes")


def raster(source, output, full):
    rgb = source.suffix == ".jpg"
    with rasterio.open(source) as src:
        n = min(src.width, src.height) if full else 768
        x, y = (src.width - n) // 2, (src.height - n) // 2
        if not full:
            y = 0
        win = Window(x, y, n, n)
        pixels = src.read(window=win)
        t = src.window_transform(win)
        if rgb:
            # Read the six world-file coefficients independently of GDAL's
            # automatic sidecar discovery. They address pixel centres.
            a, b, d, e, u, v = map(float, source.with_suffix(".jgw").read_text().split())
            assert b == d == 0 and a > 0 and e < 0
            t = from_origin(u + a * (x - .5), v + e * (y - .5), a, -e)
        with rasterio.open(output, "w", driver="COG", width=n, height=n,
                           count=src.count, dtype=src.dtypes[0], transform=t,
                           crs="EPSG:32610" if rgb else src.crs, blocksize=128,
                           compress="DEFLATE", predictor="YES", resampling="AVERAGE") as dst:
            dst.write(pixels)
    with rasterio.open(output) as dst:
        assert dst.overviews(1) and dst.transform.almost_equals(t)
        np.testing.assert_array_equal(dst.read(), pixels)
        print(output.name, n, "pixels per side, overview factors", dst.overviews(1))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("cache", type=Path)
    cli.add_argument("--output", type=Path)
    cli.add_argument("--full", action="store_true")
    args = cli.parse_args()
    dest = args.output or OUTPUT
    if args.full and dest.resolve().is_relative_to(DOCS.parent):
        cli.error("Use an external --output directory for --full.")
    dest.mkdir(parents=True, exist_ok=True)
    indexed_cloud(args.cache / "rim.laz", dest / "rim.copc.laz", args.full)
    raster(DATA / "rim-elevation.tif", dest / "rim-dem.cog.tif", args.full)
    raster(DATA / "rim-aerial.jpg", dest / "rim-aerial.cog.tif", args.full)
