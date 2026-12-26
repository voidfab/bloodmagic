# /// script
# requires-python = ">=3.11"
# dependencies = ["rasterio>=1.4", "numpy>=1.26"]
# ///
"""Prepare a station locator from a one-metre USGS 3DEP surface."""
import argparse
import gzip
from pathlib import Path

import numpy as np
import rasterio
from rasterio.windows import Window
from rasterio.warp import transform

TOWER = ("https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/"
       "WA_Western_South_2016/TIFF/USGS_one_meter_x51y514_WA_Western_South_2016.tif")


BOULDER = ("https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/"
           "CO_SoPlatteRiver_Lot2a_2013/TIFF/USGS_one_meter_x48y444_CO_SoPlatteRiver_Lot2a_2013.tif")


def extract(source, output, crop=None, boulder=False):
    # The southern edge of the 2013 tile has holes. Use its central 1,024 m.
    if boulder:
        lon, lat, epsg, factor, url = -105.178333, 40.051667, 26913, 2, BOULDER
    else:
        lon, lat, epsg, factor, url = -122.840833333333, 46.335, 26910, 4, TOWER
    side = 512 * factor
    # Coordinates published for the station are approximate. Preserve their
    # position on a pixel corner to within one cell by snapping the crop.
    x, y = transform(4269, epsg, [lon], [lat])
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT="40"):
        with rasterio.open(source or "/vsicurl/" + url) as grid:
            if grid.crs.to_epsg() != epsg or not np.allclose(grid.res, (1, 1), atol=1e-8, rtol=0):
                raise ValueError("Use the specified one metre NAD83 grid")
            row, col = grid.index(x[0], y[0])
            window = Window(col-side//2, row-side//2, side, side)
            a = grid.read(1, window=window, masked=True)
            if a.shape != (side, side) or np.any(a.mask) or not np.all(np.isfinite(a)):
                raise ValueError("Incomplete station surface")
            coordinates = grid.window_transform(window)
            print(f"Upper left {coordinates.c:.0f}, {coordinates.f:.0f}. Range {a.min():.2f} to {a.max():.2f} m.")
            if crop:
                with rasterio.open(crop, "w", driver="GTiff", width=side, height=side, count=1,
                                   dtype="float32", crs=grid.crs, transform=coordinates, tiled=True,
                                   compress="deflate", predictor=3, blockxsize=256, blockysize=256) as dst:
                    dst.write(a.data, 1)
                    dst.set_band_unit(1, "m")
                    dst.update_tags(AREA_OR_POINT="Area", source=url)
    z = np.rint(a.data.reshape(512, factor, 512, factor).mean(axis=(1, 3), dtype="float64") * 10)
    if z.max() >= 32768 or z.min() < -32768:
        raise ValueError("Height out of range")
    with output.open("xb") as f, gzip.GzipFile(filename="", fileobj=f, mode="wb", mtime=0) as stream:
        stream.write(z.astype("<i2").tobytes())


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("output", type=Path)
    cli.add_argument("--source", help="Local copy of the USGS tile")
    cli.add_argument("--boulder", action="store_true", help="Build the Boulder Creek locator")
    cli.add_argument("--crop", type=Path, help="Optionally retain the 1 m GeoTIFF window")
    args = cli.parse_args()
    extract(args.source, args.output, args.crop, args.boulder)
