#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = ["pyproj==3.8.0"]
# ///
"""Compare the shipped Blueprint Studio WASM to independent WGS 84 cases.

Run from any directory with Node.js on PATH. No local imagery or grids needed.
These are synthetic numerical checks. They say nothing about survey accuracy.
"""

import json
import math
import subprocess
from pathlib import Path

from pyproj import Transformer
from pyproj.enums import TransformDirection

ROOT = Path(__file__).resolve().parents[1]
HOST = """
import {readFileSync} from "node:fs";
const cases=JSON.parse(readFileSync(0,"utf8"));
const bytes=readFileSync("docs/web_blueprint_studio/atlas_plans.wasm");
const wasm=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
const out=new Float64Array(wasm.memory.buffer,wasm.plans_ptr(),4);
const results=cases.map(row=>{
  if(!wasm.plans_baseline(...row))throw Error("Rejected baseline "+row);
  return [...out];
});
process.stdout.write(JSON.stringify(results));
"""


def mark(transformer, east, north):
    """Refine the inverse at altitude using PROJ's forward Cartesian map."""
    lon, lat, height = transformer.transform(
        east, north, 0, direction=TransformDirection.INVERSE
    )
    for _ in range(4):
        e, n, z = transformer.transform(lon, lat, height)
        if math.hypot(e - east, n - north, z) < 5e-9:
            return lon, lat
        lon += math.degrees((east - e) / (6378137 * math.cos(math.radians(lat))))
        lat += math.degrees((north - n) / 6378137)
        height -= z
    raise ValueError(f"Unresolved PROJ reference at {lon}, {lat}")


def cases():
    # Include high north, southern latitudes, both sides of the antimeridian
    # and metre-scale offsets from a large engineering-grid origin.
    sites = [
        (0, 0),
        (-122.3377, 47.6086),
        (18.6, -33.9),
        (55.277, 25.2),
        (-179.9999, -65),
        (179.99995, 83.2),
    ]
    x, y = 413559.515, 4994763.92
    direction = math.radians(34.899)
    for lon, lat in sites:
        for height in [-120, 0, 468, 3100]:
            transform = Transformer.from_pipeline(
                "+proj=pipeline +step +proj=cart +ellps=WGS84 "
                "+step +proj=topocentric +ellps=WGS84 "
                f"+lon_0={lon} +lat_0={lat} +h_0={height}"
            )
            for bearing in [0, 12.34, 90, 123, 180, 241, 270, 359.99]:
                rotation = math.radians(bearing)
                for length in [0.25, 4, 28, 120, 1500, 6000, 20000]:
                    u = x + math.sin(direction) * length
                    v = y + math.cos(direction) * length
                    heading = math.atan2(u - x, v - y) + rotation
                    distance = math.hypot(u - x, v - y)
                    east = distance * math.sin(heading)
                    north = distance * math.cos(heading)
                    blon, blat = mark(transform, east, north)
                    yield [x, y, u, v, lon, lat, height, blon, blat], bearing, length


def main():
    records = list(cases())
    results = json.loads(
        subprocess.check_output(
            ["node", "--input-type=module", "-e", HOST],
            cwd=ROOT,
            input=json.dumps([r[0] for r in records]),
            text=True,
        )
    )
    angle = linear = 0
    for (row, bearing, length), (actual, plan, projected, difference) in zip(
        records, results, strict=True
    ):
        delta = abs((actual - bearing + 180) % 360 - 180)
        error = max(
            abs(plan - length),
            abs(projected - length),
            abs(difference),
            math.radians(delta) * length,
        )
        if not (delta < 1e-5 and error < 1e-6):
            raise ValueError(f"{row} differs by {delta} degrees or {error} m")
        angle = max(angle, delta)
        linear = max(linear, error)
    print(
        f"Passed {len(records)} baselines. Max error {angle:.3g} degrees, {linear:.3g} m."
    )


if __name__ == "__main__":
    main()
