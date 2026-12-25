#!/usr/bin/env python3
"""Build a global planning basemap using the Globe sample's Natural Earth cache.

Run with the same source directory as build_globe_sample.py. Uses pyshp and
the pinned toolchain in build_street_samples.py. No OSM data in this archive.
"""
import argparse
import hashlib
import gzip
from pathlib import Path

from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer
import shapefile
import shapely as sh
from shapely.geometry import Point, box, shape

from build_globe_sample import DIGESTS
from build_street_samples import prepare, project, vector_tile

EMPTY = gzip.compress(b"", mtime=0)


def records(src, key):
    p = src / (key + ".zip")
    with p.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != DIGESTS[p.name]:
            raise ValueError("Unexpected Natural Earth input: " + p.name)
    with shapefile.Reader(str(p)) as reader:
        for row in reader.iterShapeRecords():
            if row.shape.shapeType != shapefile.NULL:
                yield row.record, shape(row.shape)


def layers_for(src):
    frame = box(-180, -85.0511287798066, 180, 85.0511287798066)
    layers = {}
    index = []
    for key, layer, kind in [("land", "land", "continent"), ("lakes", "water", "lake"),
                             ("rivers_lake_centerlines", "waterway", "river"),
                             ("admin_0_boundary_lines_land", "boundary", "county")]:
        rows = []
        for record, geom in records(src, key):
            if not geom.is_valid:
                geom = sh.make_valid(geom)
            for part in sh.get_parts(geom.intersection(frame)):
                if part.geom_type not in ("LineString", "Polygon"):
                    continue
                props = {"class": kind}
                if key in ("lakes", "rivers_lake_centerlines") and record["name"]:
                    props["name"] = record["name"]
                rows.append((sh.transform(part, project), 0, props))
        layers[layer] = rows
    places = sorted(records(src, "populated_places"), key=lambda t: (t[0]["SCALERANK"], -t[0]["POP_MAX"]))
    rows = []
    for p, _ in places:
        x, y = round(p["LONGITUDE"], 5), round(p["LATITUDE"], 5)
        if not frame.contains(Point(x, y)):
            continue
        index.append([p["NAME"], p["ADM0NAME"], x, y])
        rank = min(5, max(0, int(p["SCALERANK"])))
        props = {"class": "city" if rank <= 2 else "town", "name": p["NAME"], "rank": rank}
        rows.append((sh.transform(Point(x, y), project), rank, props))
    layers["place"] = rows
    return layers, index


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "docs/web_map_studio/data/globe/world.pmtiles")
    args = parser.parse_args()
    layers, index = layers_for(args.cache)
    specs = [{"id": k, "fields": {f: "Number" if f == "rank" else "String" for f in
              sorted(set(field for _, _, p in rows for field in p))}} for k, rows in layers.items()]
    args.output.parent.mkdir(exist_ok=True, parents=True)
    with args.output.open("wb") as out:
        writer = Writer(out)
        for z in range(6):
            current = prepare(layers, z)
            n = 2 ** z
            for tid, x, y in sorted((zxy_to_tileid(z, x, y), x, y) for x in range(n) for y in range(n)):
                writer.write_tile(tid, vector_tile(current, z, x, y) or EMPTY)
            print(z, writer.offset, flush=True)
        writer.finalize({
            "tile_compression": Compression.GZIP, "tile_type": TileType.MVT,
            "min_lat_e7": -850511287, "max_lat_e7": 850511287,
            "center_lon_e7": -1049900000, "center_lat_e7": 397400000, "center_zoom": 4,
        }, {
            "name": "World", "attribution": "Made with Natural Earth · naturalearthdata.com",
            "description": "Small-scale reference only. Coastlines and political boundaries are generalized.",
            "bm_index": index, "vector_layers": specs, "bm_ocean": True,
        })


if __name__ == "__main__":
    main()
