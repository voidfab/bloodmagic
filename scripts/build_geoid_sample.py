#!/usr/bin/env python3
"""Extract original NOAA CONUS geoid nodes for offline survey control.

Run from a checkout with a cache directory outside the repository.
Input is NOAA's little-endian version of each 44-byte-header NGS grid.
"""

import argparse
import hashlib
import math
import struct
import urllib.request
from pathlib import Path


SITE = Path(__file__).resolve().parents[1] / "docs/web_map_studio/data"
HEADER = struct.Struct("<4d3I")
SOURCES = (
    ("GEOID12B", "g2012bu0.bin", "c2672d8d10c4d8cb45fe9b5b04f7f9470beefa3b812521587114a52691a9dae8"),
    ("GEOID18", "g2018u0.bin", "66cf840fc1e7b01e8231f3588cab499d0ae72756fa0668db38caad9a3014dc91"),
)


def source(cache, model, name, expected):
    path = cache / name
    if path.exists():
        data = path.read_bytes()
    else:
        url = f"https://geodesy.noaa.gov/PC_PROD/{model}/Format_pc/{name}"
        with urllib.request.urlopen(url, timeout=120) as response:
            data = response.read(35_000_000)
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f"Check the NOAA release and byte order for {name}")
    if not path.exists():
        path.write_bytes(data)
    return data


def extract(data, bounds):
    """Cover bounds inclusively. Preserve the input spacing and values."""
    south, west, dy, dx, rows, cols, kind = HEADER.unpack_from(data)
    if kind != 1 or len(data) != HEADER.size + 4 * rows * cols:
        raise ValueError("Invalid NGS model")
    w, s, e, n = bounds
    if not (-130 <= w < e <= -60 and 24 <= s < n <= 58):
        raise ValueError("Supply a rectangle inside the CONUS grids")
    first_x = math.floor((w + 360 - west) / dx + 1e-8)
    first_y = math.floor((s - south) / dy + 1e-8)
    last_x = math.ceil((e + 360 - west) / dx - 1e-8)
    last_y = math.ceil((n - south) / dy - 1e-8)
    if not (0 <= first_x < last_x < cols and 0 <= first_y < last_y < rows):
        raise ValueError("Bounds cross the source extent or cover less than one cell")
    width, height = last_x - first_x + 1, last_y - first_y + 1
    out = bytearray(HEADER.pack(south + first_y * dy, west + first_x * dx, dy, dx, height, width, 1))
    for row in range(first_y, last_y + 1):
        offset = HEADER.size + 4 * (row * cols + first_x)
        out.extend(data[offset:offset + 4 * width])
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--output", type=Path, default=SITE)
    parser.add_argument("--bounds", nargs=4, metavar=("WEST", "SOUTH", "EAST", "NORTH"),
                        type=float, help="Degrees, negative west longitudes")
    args = parser.parse_args()
    if args.bounds and args.output.resolve() == SITE.resolve():
        parser.error("Use a separate --output directory for a custom area")
    args.cache.mkdir(parents=True, exist_ok=True)
    args.output.mkdir(parents=True, exist_ok=True)
    for model, name, expected in SOURCES:
        data = source(args.cache, model, name, expected)
        result = extract(data, args.bounds or (-124, 45, -120, 48))
        dest = args.output / (model.lower() + ".bin")
        dest.write_bytes(result)
        print(f"{dest.name} · {len(result):,} bytes")


if __name__ == "__main__":
    main()
