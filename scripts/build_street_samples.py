#!/usr/bin/env python3
"""Rebuild Seattle + Puget Sound from the 2026-01-01 Washington OSM extract.

Download the .pbf from Geofabrik as described in guides/cartography.md.
Use a cache directory outside this checkout. The output is an ODbL database.
Tested with Python 3.13, osmium 4.4, shapely 2.2, pmtiles 3.8.2 and
mapbox-vector-tile 2.3.0.
"""
import argparse
import collections
import gzip
import hashlib
import json
import math
from pathlib import Path

import mapbox_vector_tile
import numpy as np
import osmium
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer
import shapely as sh
from shapely.geometry import LineString, Point, box

SHA256 = "dd05e4c79dce7dd9a974e8e560eff2661db8950bf478e553fa23e791349fa4b3"
# Keep input features slightly beyond downtown to include ways straddling its edge.
EXTRACT_CITY = (-122.405, 47.569, -122.279, 47.659)
CITY = (-122.384, 47.584, -122.296, 47.641)
SOUND = (-123.34, 46.75, -121.2, 48.44)
MAJOR = ("motorway", "trunk", "primary", "secondary", "tertiary")
PATH = ("path", "steps", "footway", "pedestrian", "cycleway", "bridleway", "track")
STREET = ("residential", "living_street", "unclassified", "road", "service")
FOREST = ("forest", "wood", "grass", "nature_reserve", "meadow", "scrub", "wetland")
ATTRIBUTION = "© OpenStreetMap contributors · https://www.openstreetmap.org/copyright · ODbL 1.0"


def inside(bounds, x, y, margin=0.0):
    return (bounds[0] - margin <= x <= bounds[2] + margin and
            bounds[1] - margin <= y <= bounds[3] + margin)


def surface(tags):
    if "building" in tags:
        return "building", "building"
    if tags.get("man_made") in ("pier", "breakwater"):
        return "landuse", "pier"
    if tags.get("natural") in ("water", "bay") or tags.get("waterway") == "riverbank":
        return "water", tags.get("water", "lake")
    if tags.get("leisure") in ("park", "garden", "pitch", "golf_course", "playground"):
        return "landuse", "park"
    kind = tags.get("natural") or tags.get("leisure") or tags.get("landuse")
    if kind in FOREST:
        return "landuse", "wood"
    if kind in ("beach", "sand", "industrial", "commercial", "railway", "retail", "cemetery"):
        return "landuse", kind
    if tags.get("boundary") == "administrative" and tags.get("admin_level") in ("6", "8"):
        return "boundary", "county" if tags["admin_level"] == "6" else "city"
    return None


def landmark(tags):
    if tags.get("place") in ("city", "town", "village", "suburb", "neighbourhood",
                             "island", "quarter", "hamlet", "locality"):
        return "place", tags["place"]
    if tags.get("natural") in ("bay", "peak", "cape", "strait", "sound"):
        return "place", tags["natural"]
    if tags.get("railway") == "station" or tags.get("amenity") in ("ferry_terminal", "hospital", "university"):
        return "poi", tags.get("amenity", "station")
    if tags.get("tourism") in ("attraction", "museum", "viewpoint", "aquarium"):
        return "poi", tags["tourism"]
    if tags.get("amenity") in ("marketplace", "library", "theatre", "arts_centre"):
        return "poi", tags["amenity"]
    return None


def walking(tags):
    if tags.get("foot") in ("no", "private", "use_sidepath"):
        return False
    if tags.get("access") in ("private", "no", "customers", "permit") and tags.get("foot") not in ("yes", "designated"):
        return False
    if tags.get("indoor") == "yes" or tags.get("area") == "yes" or tags.get("covered") == "building_passage":
        return False
    return tags["highway"] in (*STREET, *PATH, "primary", "secondary", "tertiary") and (
        tags["highway"] != "cycleway" or tags.get("foot") in ("yes", "designated"))


def extract(source, cache):
    """Stream ways once. Keep shared node IDs for the pedestrian topology."""
    with source.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != SHA256:
            raise ValueError("Expected the Washington 260101 extract from Geofabrik")
    tags = ("natural", "railway", "route", "building", "place", "highway", "boundary",
            "landuse", "leisure", "amenity", "tourism", "waterway", "man_made")
    areas = ("natural", "railway", "building", "landuse", "leisure", "boundary",
             "waterway", "amenity", "man_made", "tourism")
    processor = (osmium.FileProcessor(str(source))
                 .with_locations("sparse_mem_array")
                 .with_areas(osmium.filter.KeyFilter(*areas))
                 .with_filter(osmium.filter.KeyFilter(*tags)))
    factory = osmium.geom.WKBFactory()
    city, sound = box(*EXTRACT_CITY), box(*SOUND)
    sh.prepare(city)
    sh.prepare(sound)
    counts = collections.Counter()
    with cache.with_suffix(".partial").open("w") as output:
        def emit(layer, kind, name, geom, extra=None):
            counts[layer] += 1
            print(json.dumps([layer, kind, name, geom.wkb_hex, extra], ensure_ascii=False), file=output)

        for obj in processor:
            if obj.is_relation():
                continue
            tag = obj.tags
            name = tag.get("name:en") or tag.get("name") or ""
            if obj.is_node():
                if not name or not obj.location.valid() or not inside(SOUND, obj.lon, obj.lat):
                    continue
                place = landmark(tag)
                if place and (place[0] == "place" or inside(EXTRACT_CITY, obj.lon, obj.lat)):
                    emit(*place, name, Point(obj.lon, obj.lat))
                continue
            if obj.is_way():
                if len(obj.nodes) < 2 or not obj.nodes[0].location.valid():
                    continue
                hw = tag.get("highway", "")
                local = inside(EXTRACT_CITY, obj.nodes[0].lon, obj.nodes[0].lat, .03)
                if tag.get("natural") == "coastline":
                    layer, kind = "coast", "shore"
                elif hw.removesuffix("_link") in MAJOR or (local and hw in (*STREET, *PATH)):
                    layer, kind = "transportation", hw
                elif tag.get("route") == "ferry":
                    layer, kind = "transportation", "ferry"
                elif tag.get("railway") in ("rail", "light_rail", "monorail", "subway"):
                    layer, kind = "transportation", "rail"
                elif tag.get("waterway") in ("river", "canal", "stream"):
                    layer, kind = "waterway", tag["waterway"]
                else:
                    continue
                try:
                    shape = sh.from_wkb(factory.create_linestring(obj))
                except (RuntimeError, ValueError):
                    continue
                if not sound.intersects(shape):
                    continue
                props = {}
                if layer == "transportation":
                    if tag.get("bridge", "no") != "no":
                        props["brunnel"] = "bridge"
                    if tag.get("tunnel", "no") != "no":
                        props["brunnel"] = "tunnel"
                    if tag.get("ref"):
                        props["ref"] = tag["ref"]
                emit(layer, kind, name, shape, props)
                if hw and local and city.intersects(shape) and walking(tag):
                    # Use original node references, never crossings inferred from flat geometry.
                    nodes = [[n.ref, round(n.lon * 1e6), round(n.lat * 1e6)] for n in obj.nodes
                             if n.location.valid()]
                    emit("walk", kind, name, shape, nodes)
                continue
            if not obj.is_area() or not obj.num_rings()[0]:
                continue
            category = surface(tag)
            point = landmark(tag) if name else None
            if not category and not point:
                continue
            if category and category[0] == "building":
                first = next(iter(obj.outer_rings()))[0]
                if not inside(EXTRACT_CITY, first.lon, first.lat, .005):
                    continue
            try:
                shape = sh.from_wkb(factory.create_multipolygon(obj))
            except (RuntimeError, ValueError):
                continue
            if not sound.intersects(shape):
                continue
            if not shape.is_valid:
                shape = shape.buffer(0)
            if shape.is_empty:
                continue
            if category and tag.get("natural") != "bay":
                if category[0] != "landuse" or city.intersects(shape) or shape.area > .000015:
                    emit(*category, name, shape)
            if point and city.intersects(shape):
                emit(*point, name, shape.representative_point())
    cache.with_suffix(".partial").replace(cache)
    print(dict(counts), flush=True)


def shoreline(coast, frame):
    """Polygonize clipped coastlines. The water lies on the right in OSM."""
    lines = []
    for shape in coast:
        for line in sh.get_parts(shape.intersection(frame)):
            if line.geom_type == "LineString" and line.length:
                lines.append(line)
    a = np.concatenate([sh.get_coordinates(line)[:-1] for line in lines])
    b = np.concatenate([sh.get_coordinates(line)[1:] for line in lines])
    tree = sh.STRtree(sh.linestrings(np.stack((a, b), axis=1)))
    graph = sh.node(sh.MultiLineString(lines + [frame.boundary]))
    for face in sh.get_parts(sh.polygonize(sh.get_parts(graph))):
        polygon = sh.orient_polygons(face)
        # Traversing a normalized ring keeps the face on our left.
        for ring in [polygon.exterior, *polygon.interiors]:
            coords = sh.get_coordinates(ring)
            starts, ends = coords[:-1], coords[1:]
            mid = sh.points((starts + ends) * .5)
            matches = np.where(sh.distance(mid, frame.boundary) > 1e-10)[0]
            if len(matches):
                i = matches[0]
                j = tree.nearest(mid[i])
                if (ends[i] - starts[i]) @ (b[j] - a[j]) < 0:
                    yield face
                break


def topology(ways):
    """Compact adjacency, restricted to the biggest connected component."""
    points = {}
    edges = collections.defaultdict(set)
    for _, nodes in ways:
        prev = None
        for node, x, y in nodes:
            if not inside(CITY, x / 1e6, y / 1e6):
                prev = None
                continue
            points[node] = (x, y)
            if prev and prev != node:
                edges[node].add(prev)
                edges[prev].add(node)
            prev = node
    seen = set()
    largest = set()
    for node in list(edges):
        if node in seen:
            continue
        part = {node}
        todo = [node]
        while todo:
            for target in edges[todo.pop()]:
                if target not in part:
                    part.add(target)
                    todo.append(target)
        seen.update(part)
        if len(part) > len(largest):
            largest = part
    ids, names = {}, {}
    xy, paths = [], []
    for name, nodes in ways:
        chain = []
        for node in [item[0] for item in nodes] + [None]:
            if node not in largest:
                if len(chain) >= 2:
                    paths.append([names.setdefault(name, len(names)), *chain])
                chain = []
                continue
            if node not in ids:
                ids[node] = len(ids)
                x, y = points[node]
                xy.extend([x + 122400000, y - 47570000])
            chain.append(ids[node])
    print(len(ids), "vertices /", len(paths), "walkable ways")
    return {"base": [-122400000, 47570000], "xy": xy, "names": list(names), "paths": paths}


def project(coords):
    """World at zoom zero, x east and y north. Encoder flips y on output."""
    return np.column_stack((coords[:, 0] / 360 + .5,
                            np.arcsinh(np.tan(np.radians(coords[:, 1]))) / (2 * np.pi) + .5))


def zoom_min(layer, kind, geom):
    if layer == "transportation":
        road = kind.removesuffix("_link")
        if road in MAJOR:
            return [7, 7, 8, 9, 10][MAJOR.index(road)] + 2 * kind.endswith("_link")
        if road == "ferry":
            return 8
        if road == "rail":
            return 10
        return 14 if road in PATH or road == "service" else 12
    if layer == "place":
        return {"city": 7, "town": 8, "island": 8, "village": 9, "bay": 9, "peak": 10,
                "strait": 8, "suburb": 10, "hamlet": 11}.get(kind, 12)
    if layer in ("water", "landuse"):
        return 7 if geom.area >= .002 else 9 if geom.area >= .0001 else 11 if geom.area >= .000004 else 13
    if layer == "boundary":
        return 8 if kind == "county" else 11
    if layer == "waterway":
        return 12 if kind == "stream" else 9
    return {"building": 15, "poi": 14}.get(layer, 12)


def profiles(cache):
    coast, walk, features = [], [], []
    limits = box(*SOUND)
    with cache.open() as f:
        for line in f:
            layer, kind, name, data, extra = json.loads(line)
            if layer == "walk":
                walk.append((name or ("Steps" if kind == "steps" else "Path"), extra))
                continue
            geom = sh.from_wkb(data)
            if layer == "coast":
                coast.append(geom)
                continue
            if layer == "boundary":
                geom = geom.boundary
            if layer in ("landuse", "water") and name and geom.area > .000025:
                features.append(("place", kind, name, geom.representative_point(), {}))
            features.append((layer, kind, name, geom, extra or {}))
    for face in shoreline(coast, limits):
        features.append(("water", "sea", "", face, {}))
    return features, topology(walk)


def source_layers(features, bounds, max_z):
    frame = box(*bounds)
    sh.prepare(frame)
    layers = collections.defaultdict(list)
    index = []
    unique = set()
    for layer, kind, name, geom, params in features:
        minimum = zoom_min(layer, kind, geom)
        if minimum > max_z or not frame.intersects(geom):
            continue
        if not frame.contains(geom):
            geom = geom.intersection(frame)
        if geom.is_empty or geom.geom_type == "GeometryCollection":
            continue
        if name and layer in ("place", "poi", "transportation", "building", "water", "landuse"):
            if name not in unique and len(name) < 60:
                pos = geom.representative_point()
                index.append([name, kind, round(pos.x, 6), round(pos.y, 6)])
                unique.add(name)
        if layer == "building" and geom.area < 4e-9:
            continue
        props = {"class": kind, **params}
        if name and len(name) < 80 and (layer != "building" or geom.area > 1.5e-7):
            props["name"] = name
        layers[layer].append((sh.transform(geom, project), minimum, props))
    return dict(sorted(layers.items())), sorted(index)


def prepare(layers, z):
    current = {}
    for layer, entries in layers.items():
        visible = [(g, p) for g, minimum, p in entries if minimum <= z]
        if not visible:
            continue
        shapes, props = zip(*visible)
        tol = (.12 if z >= 14 else .45) / (256 << z)
        simple = sh.simplify(shapes, tol, preserve_topology=True)
        # Remove collapsed rings in integer tile space before encoding. Even
        # a valid coastline can quantize to a two-vertex polygon at low z.
        simple = sh.set_precision(simple, 1 / (4096 << z))
        current[layer] = (sh.STRtree(simple), simple, props)
    return current


def vector_tile(current, z, x, y):
    n = 2 ** z
    bounds = (x / n, 1 - (y + 1) / n, (x + 1) / n, 1 - y / n)
    pad = 8 / (n * 256)
    clip = box(bounds[0] - pad, bounds[1] - pad, bounds[2] + pad, bounds[3] + pad)
    sh.prepare(clip)
    result = []
    for layer, (tree, shapes, props) in current.items():
        features = []
        for i in sorted(tree.query(clip)):
            geom = shapes[i]
            if not clip.contains(geom):
                geom = geom.intersection(clip, grid_size=1 / (4096 << z))
            if geom.is_empty:
                continue
            for part in ([geom] if geom.geom_type != "GeometryCollection" else sh.get_parts(geom)):
                if sh.get_dimensions(part) == sh.get_dimensions(shapes[i]):
                    features.append({"properties": props[i], "geometry": part})
        if features:
            result.append({"name": layer, "features": features})
    if not result:
        return None
    encoded = mapbox_vector_tile.encode(result, default_options={"quantize_bounds": bounds, "extents": 4096})
    return gzip.compress(encoded, compresslevel=9, mtime=0)


def archive(path, features, title, zooms, bounds, center, graph=None):
    layers, index = source_layers(features, bounds, zooms[-1])
    print(title, "search", len(index), {layer: len(items) for layer, items in layers.items()}, flush=True)
    left, bottom, right, top = project(np.array(bounds).reshape(2, 2)).flatten()
    specs = []
    for layer, entries in layers.items():
        keys = sorted(set(k for _, _, props in entries for k in props))
        specs.append({"id": layer, "fields": {k: "String" for k in keys},
                      "minzoom": max(zooms[0], min(m for _, m, _ in entries)), "maxzoom": zooms[-1]})
    metadata = {"name": title, "attribution": ATTRIBUTION, "vector_layers": specs,
                "description": "OpenStreetMap, Washington State, 2026-01-01 · Geofabrik",
                "license": "https://opendatacommons.org/licenses/odbl/1-0/", "bm_index": index}
    if graph:
        metadata["bm_walk"] = graph
    print("Metadata size", len(json.dumps(metadata)), len(gzip.compress(json.dumps(metadata).encode())), flush=True)
    if len(json.dumps(metadata)) > 4 * 1024 * 1024 or len(gzip.compress(json.dumps(metadata).encode())) > 1024 * 1024:
        raise ValueError("Archive metadata exceeds the browser reader limit")
    with path.open("wb") as f:
        writer = Writer(f)
        for z in zooms:
            n = 2 ** z
            current = prepare(layers, z)
            coords = sorted((zxy_to_tileid(z, x, y), x, y)
                            for y in range(int((1 - top) * n), math.ceil((1 - bottom) * n))
                            for x in range(int(left * n), math.ceil(right * n)))
            total = 0
            for key, x, y in coords:
                data = vector_tile(current, z, x, y)
                if data:
                    writer.write_tile(key, data)
                    total += len(data)
            print("z", z, len(coords), "tiles", total, "bytes", flush=True)
        writer.finalize({
            "tile_compression": Compression.GZIP, "tile_type": TileType.MVT,
            "min_lon_e7": round(bounds[0] * 1e7), "min_lat_e7": round(bounds[1] * 1e7),
            "max_lon_e7": round(bounds[2] * 1e7), "max_lat_e7": round(bounds[3] * 1e7),
            "center_lon_e7": round(center[0] * 1e7), "center_lat_e7": round(center[1] * 1e7),
            "center_zoom": center[2]}, metadata)
    print(path, path.stat().st_size, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="washington-260101.osm.pbf")
    parser.add_argument("cache", type=Path, help="working directory outside the checkout")
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "docs/web_map_studio/data/streets")
    parser.add_argument("--reuse", action="store_true", help="Reuse this script's existing extract.jsonl")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    args.output.mkdir(parents=True, exist_ok=True)
    cache = args.cache / "extract.jsonl"
    if not args.reuse or not cache.is_file():
        extract(args.source, cache)
    features, graph = profiles(cache)
    archive(args.output / "seattle.pmtiles", features, "Seattle", range(11, 16), CITY,
            (-122.3398, 47.6124, 15), graph)
    archive(args.output / "sound.pmtiles", features, "Puget Sound", range(7, 12), SOUND,
            (-122.3561, 47.6232, 9))


if __name__ == "__main__":
    main()
