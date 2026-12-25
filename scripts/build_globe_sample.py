#!/usr/bin/env python3
"""Rebuild Globe's equirectangular data from the public sources in the guide.

Use a cache directory outside the repository. The NOAA source is ~466 MB.
Use --overview-only to rebuild the startup texture from the three local JPEGs.
Requires numpy, rasterio, scipy, pyshp, shapely and requests.
"""
import argparse
import hashlib
import json
import shutil
import warnings
from pathlib import Path

import numpy as np
import rasterio
import requests
import shapefile
from rasterio.enums import Resampling
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from scipy.ndimage import gaussian_filter
from shapely.geometry import mapping, shape

SOURCES = {
    "july.jpg": "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-base/july/world.200407.3x5400x2700.jpg",
    "night.jpg": "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg",
    "relief.tif": "https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/ETOPO_2022_v1_60s_N90W180_surface.tif",
    "populated_places.zip": "https://naturalearth.s3.amazonaws.com/50m_cultural/ne_50m_populated_places.zip",
    "admin_0_boundary_lines_land.zip": "https://naturalearth.s3.amazonaws.com/50m_cultural/ne_50m_admin_0_boundary_lines_land.zip",
    "land.zip": "https://naturalearth.s3.amazonaws.com/50m_physical/ne_50m_land.zip",
    "lakes.zip": "https://naturalearth.s3.amazonaws.com/50m_physical/ne_50m_lakes.zip",
    "rivers_lake_centerlines.zip": "https://naturalearth.s3.amazonaws.com/50m_physical/ne_50m_rivers_lake_centerlines.zip"
}
DIGESTS = {
    "july.jpg": "f55226d46d27e05511f2118dc6aa24f5dbf9b6b2cddc87cc6e0e7dd067c00b11",
    "night.jpg": "d87de751a264e4f8ff69c68de5dab9606daee87a6f15ae743c93200743bd7ec1",
    "relief.tif": "9d27d4b8ea8e76977e2988bca667d7c8fa68b927355feffcddd6b4875a7fd08e",
    "populated_places.zip": "9022c3be867be79c44bd6fc6ff4dcc210e85ffee13b033bf4d1d87d83c9ee6b4",
    "admin_0_boundary_lines_land.zip": "02f369ae10578c4ce33fc4a08f8cdd69ea11eb39b44d7923e88eb7199aaff8ea",
    "land.zip": "0b8e670cf80dce9cbebe2a193bc44ba5602758c22e1fa603980553646d7ff162",
    "lakes.zip": "f28d42c286d96b57a17aac2cbeb432f8c65532c20063495711fbc64e24666df3",
    "rivers_lake_centerlines.zip": "c607d9d7e7702827a7996fff6dc17b87a338c5ed3b52d12c402e0c9669cc7b56",
}
WIDTH, HEIGHT = 5400, 2700
WORLD = from_bounds(-180, -90, 180, 90, WIDTH, HEIGHT)


def fetch(folder):
    folder.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        p = folder / name
        if not p.exists():
            with requests.get(url, stream=True, timeout=120) as r:
                r.raise_for_status()
                with p.with_suffix(".part").open("wb") as dst:
                    for chunk in r.iter_content(1 << 20):
                        dst.write(chunk)
            p.with_suffix(".part").replace(p)
        with p.open("rb") as src:
            if hashlib.file_digest(src, "sha256").hexdigest() != DIGESTS[name]:
                raise ValueError(f"Unexpected source revision for {name}")


def vectors(src, dst):
    with shapefile.Reader(str(src / "populated_places.zip")) as places:
        rows = sorted(places.records(), key=lambda p: (p["SCALERANK"], -p["POP_MAX"]))
        sites = [[r["NAME"], r["ADM0NAME"], round(r["LONGITUDE"], 5),
                  round(r["LATITUDE"], 5)] for r in rows]
    lines = []
    with shapefile.Reader(str(src / "admin_0_boundary_lines_land.zip")) as borders:
        for feature in borders.iterShapes():
            geometry = shape(feature).simplify(0.075)
            for part in getattr(geometry, "geoms", [geometry]):
                lines.append([round(a * 100) for xy in part.coords for a in xy])
    data = {"places": sites, "borders": lines}
    (dst / "world.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"))+"\n")


def coverage(src, kind):
    with shapefile.Reader(str(src / (kind + ".zip"))) as shp:
        features = (mapping(shape(s)) for s in shp.iterShapes() if s.shapeType != shapefile.NULL)
        return rasterize(features, out_shape=(HEIGHT, WIDTH), transform=WORLD,
                         dtype="uint8", default_value=1)


def terrain(src, dst):
    with rasterio.open(src / "relief.tif") as ds:
        if ds.crs.to_epsg() != 9518 or not np.allclose(ds.bounds, [-180, -90, 180, 90]):
            raise ValueError("Expected a global WGS 84 + EGM2008 height grid")
        dem = ds.read(1, out_shape=(HEIGHT, WIDTH), resampling=Resampling.average)
        # 10 arc minute postings. Quantize to signed 16 m increments with
        # little-endian storage and gzip for the full grid.
        profile = ds.read(1, out_shape=(1080, 2160), resampling=Resampling.average)
    assert np.isfinite(profile).all() and profile.min() > -12000 and profile.max() < 9000
    import gzip
    samples = np.round(profile / 16).astype("<i2")
    (dst / "height.i16.gz").write_bytes(gzip.compress(samples.tobytes(), mtime=0))

    land = coverage(src, "land")
    lake = coverage(src, "lakes")
    river = coverage(src, "rivers_lake_centerlines")
    ocean = gaussian_filter(1 - land.astype("f4"), 0.45)
    # Orthogonal hillshade from north-west. Correct east-west spacing
    # for latitude and blend down at the singularity.
    y, x = np.gradient(dem)
    y /= 490
    x /= 490 * np.maximum(0.25, np.cos(np.radians(
        (np.arange(HEIGHT, dtype="f4")[:, None] + 0.5) / 15 - 90)))
    light = (1 + 0.72 * (x + y)) / np.sqrt(1 + x*x + y*y)
    shade = np.clip(0.27 + 0.73*light, 0.37, 1.34)
    marine = np.array([[-8500, 5, 14, 24], [-5600, 10, 27, 43], [-3000, 18, 49, 70],
                       [-900, 27, 75, 93], [-190, 41, 103, 121], [0, 98, 151, 155]])
    heights = np.array([[-400, 87, 134, 128], [0, 55, 100, 90], [240, 89, 126, 102],
                        [540, 139, 147, 104], [970, 183, 158, 107], [1700, 180, 126, 80],
                        [2700, 150, 98, 74], [4200, 208, 187, 162], [5800, 250, 249, 242]])
    with rasterio.open(dst / "relief.jpg", "w", driver="JPEG", width=WIDTH, height=HEIGHT,
                       count=3, dtype="uint8", quality=91) as output:
        for i, blue in enumerate((39, 85, 108), 1):
            water = np.interp(dem, marine[:, 0], marine[:, i])
            dry = np.interp(dem, heights[:, 0], heights[:, i])
            dry += (blue - dry) * (river * 0.36 + lake * (1 - river * 0.36))
            band = (ocean * water + (1 - ocean) * dry) * shade
            output.write(np.clip(band, 0, 255).round().astype("uint8"), i)


def overview(dst):
    """Bundle the three Globe layers at display size for the first frame."""
    w, h = 1024, 512
    bands = []
    for name in ("july.jpg", "relief.jpg", "night.jpg"):
        with rasterio.open(dst / name) as ds:
            if ds.count != 3 or ds.width != 2 * ds.height:
                raise ValueError(f"Expected RGB equirectangular data in {name}")
            bands.append(ds.read(out_shape=(3, h, w), resampling=Resampling.average))
    with rasterio.open(dst / "overview.jpg", "w", driver="JPEG", width=w, height=h * 3,
                       count=3, dtype="uint8", quality=84) as output:
        output.write(np.concatenate(bands, axis=1))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path, nargs="?")
    parser.add_argument("--overview-only", action="store_true", help="Use the JPEGs in the output folder")
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] /
                        "docs/web_map_studio/data/globe")
    args = parser.parse_args()
    if not args.overview_only:
        if args.cache is None:
            parser.error("supply an external cache folder or use --overview-only")
        args.output.mkdir(parents=True, exist_ok=True)
        fetch(args.cache)
        for name in ["night.jpg", "july.jpg"]:
            shutil.copyfile(args.cache / name, args.output / name)
        vectors(args.cache, args.output)
        terrain(args.cache, args.output)
    # These equirectangular textures share pixel coordinates, not a GeoTIFF transform.
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", rasterio.errors.NotGeoreferencedWarning)
        overview(args.output)


if __name__ == "__main__":
    main()
