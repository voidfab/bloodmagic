#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "rasterio==1.5.2", "pmtiles==3.8.2", "numpy==2.5.5",
#     "laspy==2.7.0", "lazrs==0.9.0", "pyproj==3.8.0",
# ]
# ///
"""Build the optional, offline Mount St. Helens survey for the map studio.

Run with uv run scripts/build_map_sample.py /path/to/cache. Downloads only
the required COG windows, a USGS aerial crop and a LAZ granule. Keep the cache
outside the repository. The studio never contacts a data provider.
"""

import argparse
import contextlib
import csv
import gzip
import json
import math
import shutil
import urllib.parse
import urllib.request
from pathlib import Path

import laspy
import numpy as np
import rasterio
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import write
from pyproj import CRS
from rasterio.io import MemoryFile
from rasterio.merge import merge
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds
from rasterio.windows import Window

SITE = Path(__file__).resolve().parents[1] / "docs/web_map_studio/data"
SCENE = "S2A_10TES_20240906_0_L2A"
S2 = f"https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/10/T/ES/2024/9/{SCENE}"
DEM = "https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n47w123/USGS_13_n47w123.tif"
LPC = ("https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/"
       "WA_FEMAHQ_2018_D18/WA_FEMAHQ_B2A_2018/LAZ/USGS_LPC_WA_FEMAHQ_2018_D18_10TES6215.laz")
RIM = ("https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/"
       "WA_FEMAHQ_2018_D18/TIFF/USGS_1M_10_x56y512_WA_FEMAHQ_2018_D18.tif")
NAIP = "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage"
BANDS = {"red": "B04", "green": "B03", "blue": "B02", "nir": "B08", "scl": "SCL"}
GRID = "EPSG:3857"
Z, X, Y, W, H = 13, 1312, 2904, 8, 6
HALF = math.pi * 6378137
STEP = 2 * HALF / (1 << Z)
BOUNDS = (X * STEP - HALF, HALF - (Y + H) * STEP,
          (X + W) * STEP - HALF, HALF - Y * STEP)


def source(cache, key):
    path = cache / f"msh-{key}.tif"
    if not path.exists():
        url = DEM.replace("w123", "w122") if key == "east" else DEM if key == "dem" else f"{S2}/{BANDS[key]}.tif"
        with rasterio.open("/vsicurl/" + url) as src:
            box = src.window(*transform_bounds(GRID, src.crs, *BOUNDS))
            win = Window(int(box.col_off) - 5, int(box.row_off) - 5,
                         math.ceil(box.width) + 10, math.ceil(box.height) + 10)
            win = win.intersection(Window(0, 0, src.width, src.height))
            data = src.read(1, window=win)
            with rasterio.open(path.with_suffix(".part"), "w", driver="GTiff",
                               width=data.shape[1], height=data.shape[0], count=1,
                               dtype=data.dtype, nodata=src.nodata, crs=src.crs,
                               transform=src.window_transform(win),
                               compress="deflate", tiled=True) as target:
                target.write(data, 1)
            path.with_suffix(".part").replace(path)
    return path


def sample(cache, key, scale):
    # GDAL's affine transform maps the *corners*. It applies the 1/2-pixel
    # centre offset internally. Warp the full level, then cut the tiles.
    w, h = W * 256 // scale, H * 256 // scale
    values = np.empty((h, w), dtype=np.float32)
    with rasterio.open(source(cache, key)) as src:
        if key == "dem":
            # The easternmost 42 columns lie in the neighbouring 1° DEM.
            with rasterio.open(source(cache, "east")) as east:
                data, transform = merge([src, east])
            raw = data[0]
        else:
            raw, transform = src.read(1), src.transform
        reproject(raw, values, src_crs=src.crs, src_transform=transform,
                  src_nodata=src.nodata, dst_crs=GRID,
                  dst_transform=from_bounds(*BOUNDS, w, h), dst_nodata=np.nan,
                  resampling=Resampling.nearest if key == "scl" else Resampling.average)
    if not np.isfinite(values).all():
        raise ValueError(f"Source does not cover the full survey ({key})")
    return values


def encode(data, kind):
    options = dict(quality=91) if kind == TileType.JPEG else dict(zlevel=9)
    with MemoryFile() as mem:
        with mem.open(driver=kind.name, width=256, height=256, count=3,
                      dtype="uint8", **options) as out:
            out.write(data)
        return mem.read()


def archive(stack, directory, name, kind, attribution, encoding):
    west, south, east, north = transform_bounds(GRID, "EPSG:4326", *BOUNDS)
    obj = stack.enter_context(write(directory / (name + ".pmtiles")))

    def add(level, planes):
        scale = 1 << (Z - level)
        entries = sorted((zxy_to_tileid(level, X // scale + i, Y // scale + j), i, j)
                         for i in range(W // scale) for j in range(H // scale))
        for tid, i, j in entries:
            part = planes[:, j * 256:(j + 1) * 256, i * 256:(i + 1) * 256]
            obj.write_tile(tid, encode(part, kind))

    stack.callback(obj.finalize, {
        "tile_type": kind, "tile_compression": Compression.NONE,
        "min_lon_e7": round(west * 1e7), "min_lat_e7": round(south * 1e7),
        "max_lon_e7": round(east * 1e7), "max_lat_e7": round(north * 1e7),
        "center_zoom": 12, "center_lon_e7": -1221890000, "center_lat_e7": 461950000,
    }, {**({"encoding": "terrarium", "vertical_datum": "NAVD88"} if name == "relief" else {}),
        "name": f"Mount St. Helens / {name}", "attribution": attribution,
        "description": encoding, "source": "USGS_13_n47w123 and USGS_13_n47w122" if name == "relief" else SCENE})
    return add


def rasters(cache, directory):
    credit = "Contains modified Copernicus Sentinel data 2024"
    with contextlib.ExitStack() as stack:
        relief = archive(stack, directory, "relief", TileType.PNG, "U.S. Geological Survey, 3DEP",
                         "Terrarium elevations rounded to metres, NAVD88")
        rgb = archive(stack, directory, "visible", TileType.JPEG, credit, "B04 B03 B02 display stretch")
        bands = archive(stack, directory, "bands", TileType.PNG, credit,
                        "B08 and B04 reflectance in units of 0.004, SCL class in blue")
        for level in range(Z - 1, Z + 1):
            scale = 1 << (Z - level)
            m = np.rint(sample(cache, "dem", scale)).astype(np.int32) + 32768
            relief(level, np.stack([m >> 8, m & 255, m * 0]).astype("uint8"))
            # This Earth Search collection already applies the BOA offset.
            r, g, b, n, scl = (sample(cache, k, scale) for k in BANDS)
            light = (np.stack([r, g, b]) - np.array([115, 215, 295])[:, None, None]) / 2900
            rgb(level, np.rint(255 * np.clip(light, 0, 1) ** 0.59).astype("uint8"))
            bands(level, np.rint(np.clip(np.stack([n / 40, r / 40, scl]), 0, 255)).astype("uint8"))
            print(f"Packed z{level} ({m.shape[1]} x {m.shape[0]})", flush=True)


def crater(cache, directory):
    """Crop the Washington survey in its original NAD83 metre grid."""
    path = cache / "rim-elevation.tif"
    if not path.exists():
        with rasterio.open("/vsicurl/" + RIM) as src:
            if src.crs.to_epsg() != 26910 or src.res != (1, 1):
                raise ValueError("Unexpected USGS metre DEM")
            window = src.window(561850, 5114850, 563150, 5116150).round_offsets().round_lengths()
            data = src.read(1, window=window)
            with rasterio.open(path.with_suffix(".part"), "w", driver="GTiff",
                               width=data.shape[1], height=data.shape[0], count=1,
                               dtype=data.dtype, crs=src.crs, transform=src.window_transform(window),
                               nodata=src.nodata, compress="deflate", tiled=True) as tile:
                tile.write(data, 1)
            path.with_suffix(".part").replace(path)
    # Preserve the exact pixel centres, elevation samples and distributed
    # horizontal CRS. The studio registers this particular project at
    # NAD83(2011) epoch 2010.00 using the WA FEMA survey report.
    with rasterio.open(path) as tile:
        if tile.crs.to_epsg() != 26910 or tile.res != (1, 1):
            raise ValueError("Expected the original NAD83 / UTM zone 10N DEM")
        window = tile.window(561900, 5114900, 563100, 5116100).round_offsets().round_lengths()
        heights = tile.read(1, window=window, masked=True).filled(np.nan)
        transform = tile.window_transform(window)
    if heights.shape != (1200, 1200) or not np.isfinite(heights).all():
        raise ValueError("Incomplete crater DEM")
    with rasterio.open(directory / "rim-elevation.tif", "w", driver="GTiff",
                       width=1200, height=1200, count=1, dtype="float32",
                       crs="EPSG:26910+5703", transform=transform, tiled=True,
                       compress="deflate", predictor=3, zlevel=9) as tile:
        tile.write(heights, 1)
        tile.set_band_unit(1, "m")


def aerial(cache, directory):
    """Keep USGS's natural-colour image and register it in WGS 84 UTM 10N."""
    photo = cache / "rim-aerial.jpg"
    if not photo.exists():
        params = dict(bbox="561900,5114900,563100,5116100", bboxSR=32610,
                      size="2000,2000", imageSR=32610, format="jpg",
                      compressionQuality=92, interpolation="RSP_Bilinear", f="json")
        with urllib.request.urlopen(NAIP + "?" + urllib.parse.urlencode(params), timeout=90) as response:
            export = json.load(response)
        box = export["extent"]
        if (not export["href"].startswith("https://imagery.nationalmap.gov/")
                or box["spatialReference"]["wkid"] != 32610
                or [box[k] for k in ("xmin", "ymin", "xmax", "ymax")] != [561900, 5114900, 563100, 5116100]):
            raise ValueError("Unexpected aerial image registration")
        with urllib.request.urlopen(export["href"], timeout=90) as response:
            data = response.read()
        with MemoryFile(data) as mem, mem.open() as src:
            if src.driver != "JPEG" or src.shape != (2000, 2000) or src.count != 3:
                raise ValueError("Unexpected NAIP image layout")
        photo.write_bytes(data)
    shutil.copyfile(photo, directory / photo.name)
    # World files record the first pixel centre, half a 0.6 m output cell in.
    (directory / "rim-aerial.jgw").write_text("0.6\n0\n0\n-0.6\n561900.3\n5116099.7\n")


def observation_list(las, directory):
    """An inspectable projected CSV, with IDs from the retained LAS records."""
    ground = np.flatnonzero(np.asarray(las.classification) == 2)
    x, y, z = map(np.asarray, (las.x, las.y, las.z))

    def closest(ids, east, north):
        return ids[np.argmin(np.hypot(x[ids] - east, y[ids] - north))]

    # Include the control example and the steep-wall outlier, then the
    # ground return nearest each non-empty 200 m cell centre. The sample
    # intentionally includes an extreme and is not an accuracy estimate.
    selected = [closest(ground, 562499.48, 5115502.53), closest(ground, 562292.51, 5115754.50)]
    for n in range(5115900, 5114900, -200):
        for e in range(562100, 563100, 200):
            cell = ground[(abs(x[ground] - e) < 100) & (abs(y[ground] - n) < 100)]
            if cell.size:
                selected.append(closest(cell, e, n))

    with (directory / "rim-utm.csv").open("w", encoding="utf-8", newline="") as stream:
        rows = csv.writer(stream, lineterminator="\n")
        rows.writerow(["name", "epsg", "epoch", "easting_m", "northing_m", "height_m", "height_type", "model"])
        for i in dict.fromkeys(selected):
            rows.writerow([f"LiDAR {i+1}", 6339, 2010, f"{x[i]:.2f}", f"{y[i]:.2f}", f"{z[i]:.2f}", "navd88", "geoid12b"])


def cloud(cache, directory):
    path = cache / "rim.laz"
    if not path.exists():
        with urllib.request.urlopen(LPC, timeout=120) as response, path.with_suffix(".part").open("wb") as f:
            shutil.copyfileobj(response, f)
        path.with_suffix(".part").replace(path)

    # Keep the original LAS 1.4 point records, WKT and units. Take the return
    # nearest each 3 m cell centre, excluding flagged noise. Bound memory by
    # chunk size instead of expanding all 10.5 million records at once.
    with laspy.open(path) as reader:
        h = reader.header
        if h.parse_crs().sub_crs_list[0] != CRS.from_epsg(6339) or h.point_format.id != 6:
            raise ValueError("Unexpected USGS point format or horizontal CRS")
        n = 334
        distance = np.full(n * n, np.inf)
        points = np.empty(n * n, dtype=h.point_format.dtype())
        for part in reader.chunk_iterator(500_000):
            valid = ~np.isin(part.classification, [7, 18]) & (part.withheld == 0)
            x = (np.asarray(part.x)[valid] - 562000) / 3
            y = (np.asarray(part.y)[valid] - 5115000) / 3
            if np.any((x < 0) | (x >= n) | (y < 0) | (y >= n)):
                raise ValueError("Unexpected USGS point bounds")
            cell = x.astype(int) + n * y.astype(int)
            d = (x % 1 - .5)**2 + (y % 1 - .5)**2
            np.minimum.at(distance, cell, d)
            best = distance[cell] == d
            points[cell[best]] = part.array[valid][best]

        las = laspy.LasData(h.copy(), laspy.PackedPointRecord(points[np.isfinite(distance)], h.point_format))
        las.update_header()
        observation_list(las, directory)
        with (directory / "rim.las.gz").open("wb") as file:
            # LAS writers seek to update header counts before finalization.
            import io
            data = io.BytesIO()
            las.write(data, do_compress=False)
            file.write(gzip.compress(data.getvalue(), compresslevel=9, mtime=0))
        print(f"Packed {len(las.points):,} LAS points", flush=True)


def main():
    import warnings
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--output", type=Path, default=SITE)
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    args.output.mkdir(parents=True, exist_ok=True)
    # PNG/JPEG tiles get their spatial reference from the archive.
    warnings.filterwarnings("ignore", category=rasterio.errors.NotGeoreferencedWarning)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="2"):
        rasters(args.cache, args.output)
        crater(args.cache, args.output)
    aerial(args.cache, args.output)
    cloud(args.cache, args.output)


if __name__ == "__main__":
    main()
