# /// script
# requires-python = ">=3.11"
# dependencies = ["metpy==1.7.1", "numpy>=1.26", "pyproj>=3.6"]
# ///
"""Convert a local NEXRAD Level II volume to the portable Field Signals strip.

Run with uv and two paths, the original NOAA archive member and an output
ending in .radar.gz. This is an offline conversion, separate from the player.
"""
import argparse
import gzip
import json
import re
from pathlib import Path

import numpy as np
from metpy.io import Level2File
from pyproj import Geod, Transformer


def millis(header):
    # NEXRAD dates are ordinal days starting at one on 1 January 1970.
    return int((header.date - 1) * 86_400_000 + header.time_ms)


def landmarks(lon, lat):
    earth = Geod(ellps="WGS84")
    dome = Transformer.from_crs(26910, 4326, always_xy=True).transform(562640, 5116120)
    locations = [
        ("Tower Road", -122.840833333333, 46.335),
        ("St. Helens", *dome),
    ]
    for name, x, y in locations:
        bearing, _, metres = earth.inv(lon, lat, x, y)
        if metres < 150_000:
            yield dict(name=name, lon=x, lat=y, b=bearing % 360, d=metres / 1000)


def pack(path, output):
    source = Level2File(str(path))
    site = source.sweeps[0][0].vol_consts
    code = source.vol_hdr.stid.decode("ascii").strip()
    if not site or not re.fullmatch("[A-Z0-9]{4}", code):
        raise ValueError("A Level II volume with station and location metadata is required")
    slices, fields = [], []
    for number, sweep in enumerate(source.sweeps, 1):
        if not sweep or b"REF" not in sweep[0].moments:
            continue
        tilt = round(float(np.median([r.header.el_angle for r in sweep])), 2)
        # Keep the first reflectivity pass when a velocity pass repeats a tilt.
        if any(abs(s["tilt"] - tilt) < 0.1 for s in slices):
            continue
        ordered = sorted(sweep, key=lambda ray: ray.header.az_angle)
        meta = sweep[0].moments[b"REF"][0]
        for ray in ordered:
            hdr = ray.moments[b"REF"][0]
            if (hdr.gate_width, hdr.first_gate) != (meta.gate_width, meta.first_gate):
                raise ValueError(f"Variable gate spacing inside sweep {number}")
        values = np.stack([ray.moments[b"REF"][1] for ray in ordered])
        values = values[:, :int((150 - meta.first_gate) // meta.gate_width) + 1]
        finite = np.isfinite(values)
        codes = np.where(finite, np.rint((values + 33) * 2), 0)
        if (np.any(codes[finite] < 1) or np.any(codes > 255)
                or not np.array_equal(codes[finite] * 0.5 - 33, values[finite])):
            raise ValueError(f"Reflectivity cannot be stored losslessly for sweep {number}")
        fields.append(codes.astype("u1").tobytes())
        slices.append(dict(
            id=number, tilt=tilt, cols=values.shape[1], offset=meta.first_gate, step=meta.gate_width,
            az=[ray.header.az_angle for ray in ordered],
            el=[ray.header.el_angle for ray in ordered],
            ms=[millis(ray.header) for ray in ordered],
        ))
    if not slices:
        raise ValueError("No reflectivity sweeps found")
    header = dict(
        version=1, station=code, lon=site.lon, lat=site.lat, vcp=site.vcp,
        start=millis(source.sweeps[0][0].header),
        end=millis(source.sweeps[-1][-1].header),
        points=list(landmarks(site.lon, site.lat)), slices=slices,
    )
    metadata = json.dumps(header, allow_nan=False, separators=(",", ":")).encode("ascii")
    if len(slices) > 32 or len(metadata) > 1_048_576 or sum(map(len, fields)) > 16_777_216:
        raise ValueError("Volume exceeds the Field Signals size limit")
    with output.open("xb") as target, gzip.GzipFile(filename="", fileobj=target, mode="wb", mtime=0) as stream:
        stream.write(metadata + b"\n")
        for field in fields:
            stream.write(field)
    print(f"{code} · {len(fields)} tilts · {sum(map(len, fields)):,} gates · {output.stat().st_size:,} bytes")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("volume", type=Path)
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    pack(args.volume, args.output)
