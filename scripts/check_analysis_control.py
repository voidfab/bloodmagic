#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "rasterio", "scipy", "shapely>=2.1"]
# ///
"""Cross-check the shipped Blood terrain kernel and Cascade registration.

GEOS intersections and polygon centroids provide independent volume
integrals. Compare the ray solver with intersections against indexed 3D
mesh edges and the numeric gradient with SciPy's Sobel filter.
"""

import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import rasterio
import shapely as geo
from scipy.ndimage import map_coordinates, sobel

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs/web_blueprint_studio/samples/cascade-ground.tif"

HOST = """
import {readFileSync,writeFileSync} from "node:fs";
import {geometry} from "./docs/web_blueprint_studio/geometry.js";
import {Drawing} from "./docs/web_blueprint_studio/drawing.js";
import {station} from "./docs/web_blueprint_studio/station.js";
import {extents} from "./docs/web_blueprint_studio/facility-view.js";
import {footprint,registeredRaster} from "./docs/web_blueprint_studio/facility-field.js";
import {AnalysisModel,defaults,secondSurface} from "./docs/web_blueprint_studio/analysis-data.js";
import {fieldGrid} from "./docs/web_blueprint_studio/analysis-grid.js";
import {readTiff} from "./docs/web_map_studio/geotiff.js";
import {analysisBridge} from "./docs/web_map_studio/terrain-analysis.js";
import {footprintArea,integrate} from "./docs/web_map_studio/survey-area.js";
const load=name=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync("docs/"+name+".wasm"))).exports;
const wasm=load("web_map_studio/map_atlas_studio"),kernel=geometry(load("web_blueprint_studio/atlas_plans"));
const engine=analysisBridge(load("web_map_studio/atlas_analysis")),scene=new Drawing(kernel,station());
const site=scene.doc.site,grid=footprint(extents(scene)),opts={wasm,kernel,site,grid,zero:2242,epoch:2010,assume:true};
const file=path=>new File([readFileSync(path)],"ground.tif");
const source=await readTiff(file(process.argv[1]));
Object.assign(grid,registeredRaster({...opts,source}),{zero:2242,sample:true,vertical:source.vertical});
const m=new AnalysisModel(grid,scene,engine);
const cut=defaults(grid,scene,"cut"),c=m.prepare(cut);
const floor=defaults(grid,scene,"clearance"),decks=m.prepare(floor);
const slope=m.prepare(defaults(grid,scene,"slope"));
const eye=defaults(grid,scene,"viewshed"),view=m.prepare(eye);
const masked=file(process.argv[2]);
const simple=registeredRaster({...opts,source:await readTiff(masked)});
const compare=await secondSurface(masked,grid,{scene,wasm,assume:true,confirm:true,epoch:2010});
m.second=compare;
const change=m.prepare({...defaults(grid,scene,"change"),compare:"file"});
for(const [tool,data] of [["cut",c],["slope",slope],["change",change]]){
  const s=defaults(grid,scene,tool);
  if(tool==="change")s.compare="file";
  const tif=fieldGrid({g:grid,scene,s,data},wasm);
  writeFileSync(process.argv[3]+"/"+tool+".tif",new Uint8Array(await tif.arrayBuffer()));
}
const fixture={w:9,h:9,x:0,y:0,cell:1};
const values=Float64Array.from({length:81},(_,i)=>Math.floor(i/9)-.5*(i%9)-4.75);
const unions=JSON.parse(readFileSync(0,"utf8")).map(rings=>{
  const r=integrate(engine,footprintArea(fixture,rings),values);
  return [r.requested,r.area,r.fillArea,r.cutArea,r.fill,r.cut];
});
const result={unions,grid:{...grid,heights:[...grid.heights]},bearing:site.bearing,
  cut:{...cut,rings:c.rings,stats:c.stats},floor:{...floor,rings:decks.rings,stats:decks.stats},
  slope:[...slope.values],aspect:[...slope.aspect],eye:view.origin,target:eye.target,gaps:[...view.values],
  simple:[...simple.heights],window:[...compare.heights],change:change.stats};
process.stdout.write(JSON.stringify(result));
"""


def masked_raster(path):
    """Create a real internal bit mask with finite data underneath."""
    with rasterio.open(SOURCE) as src, rasterio.Env(GDAL_TIFF_INTERNAL_MASK=True):
        options = {
            "driver": "GTiff",
            "dtype": "float32",
            "count": 1,
            "width": src.width,
            "height": src.height,
            "transform": src.transform,
            "crs": src.crs,
            "compress": "deflate",
            "tiled": True,
            "blockxsize": 32,
            "blockysize": 32,
        }
        z = src.read(1) + 1
        valid = np.ones(z.shape, dtype=np.uint8) * 255
        valid[60:90, 75:101] = 0
        z[valid == 0] = -500
        with rasterio.open(path, "w", **options) as dst:
            dst.write(z, 1)
            dst.write_mask(valid)


def mesh(grid):
    z = np.array(grid["heights"]).reshape(grid["h"], grid["w"])
    j, i = np.indices(z.shape)
    xy = np.stack(
        [grid["x"] + grid["cell"] * i, grid["y"] + grid["cell"] * j], axis=-1
    ).reshape(-1, 2)
    corners = np.arange(z.size).reshape(z.shape)[:-1, :-1].ravel()[:, None]
    w = grid["w"]
    indices = np.concatenate([corners + [0, 1, w + 1], corners + [0, w, w + 1]], axis=0)
    return z, xy, indices


def check_scope(case, xy, nodes, delta):
    """Intersect source facets with a union and then with a half-plane."""
    region = geo.union_all([geo.Polygon(p) for p in case["rings"]])
    triangles = geo.polygons(xy[nodes])
    geo.prepare(region)
    selected = geo.intersects(region, triangles)
    triangles = geo.intersection(triangles[selected], region)
    ids = nodes[selected]
    a = np.concatenate([xy[ids], np.ones((*ids.shape, 1))], axis=2)
    coeff = np.linalg.solve(a, delta[ids, None]).squeeze(-1)
    grad = coeff[:, :2]
    norm = np.linalg.norm(grad, axis=1)
    assert np.all(norm > 0)
    along = grad / norm[:, None]
    across = np.column_stack([-along[:, 1], along[:, 0]])
    origin = -along * (coeff[:, 2] / norm)[:, None]
    length = np.linalg.norm(origin, axis=1)[:, None] + 500
    tip = origin + along * length
    step = across * length
    half = geo.polygons(
        np.stack([origin - step, origin + step, tip + step, tip - step], axis=1)
    )
    stats = case["stats"]
    np.testing.assert_allclose(geo.area(region), stats["requested"], atol=1e-8)
    for name, op, sign in [("fill", geo.intersection, 1), ("cut", geo.difference, -1)]:
        faces = op(triangles, half)
        areas = geo.area(faces)
        centres = geo.centroid(faces[areas > 0])
        c = coeff[areas > 0]
        heights = geo.get_x(centres) * c[:, 0] + geo.get_y(centres) * c[:, 1] + c[:, 2]
        volume = sign * np.sum(areas[areas > 0] * heights)
        np.testing.assert_allclose(
            [volume, areas.sum()],
            [stats[name], stats[name + "Area"]],
            rtol=1e-10,
            atol=1e-7,
        )
    return geo.area(region)


def check_angles(record, z):
    b = np.deg2rad(record["bearing"])
    dzx, dzy = (sobel(z, axis=k) / (8 * record["grid"]["cell"]) for k in (1, 0))
    slope = np.rad2deg(np.arctan(np.hypot(dzx, dzy)))
    direction = np.rad2deg(np.arctan2(-dzx, -dzy) + b) % 360
    for field, expected in (("aspect", direction), ("slope", slope)):
        actual = np.array(record[field], dtype=float).reshape(z.shape)
        np.testing.assert_allclose(
            actual[1:-1, 1:-1], expected[1:-1, 1:-1], atol=1e-8, rtol=0
        )
    return (z.shape[0] - 2) * (z.shape[1] - 2)


def check_rays(record, xy, z, faces):
    # Intersect target lines with all indexed facet edges. Sample the
    # endpoints separately, including the observer's own ground triangle.
    edges = np.vstack([faces[:, [0, 1]], faces[:, [0, 2]], faces[:, [1, 2]]])
    edges = np.unique(np.sort(edges, axis=1), axis=0)
    segments = geo.linestrings(xy[edges])
    tree = geo.STRtree(segments)
    a = np.array(record["eye"])
    tri = faces[geo.covers(geo.polygons(xy[faces]), geo.Point(a[:2]))][0]
    plane = np.linalg.solve(np.column_stack([xy[tri], np.ones(3)]), z[tri])
    offset = a[2] - np.dot(plane, [*a[:2], 1])
    pick = np.random.default_rng(17).choice(z.size, 512, replace=False)
    rays = geo.linestrings(np.stack([np.tile(a[:2], (len(pick), 1)), xy[pick]], axis=1))
    r, e = tree.query(rays, predicate="intersects")
    hits = geo.intersection(rays[r], segments[e])
    coords, index = geo.get_coordinates(hits, return_index=True)
    p = geo.points(coords)
    r, e = r[index], e[index]
    t = geo.line_locate_point(rays[r], p, normalized=True)
    s = geo.line_locate_point(segments[e], p, normalized=True)
    v = z[edges[e]]
    terrain = (1 - s) * v[:, 0] + s * v[:, 1]
    line = (1 - t) * a[2] + t * (z[pick[r]] + record["target"])
    gaps = np.full(len(pick), min(record["target"], offset))
    np.minimum.at(gaps, r, line - terrain)
    np.testing.assert_allclose(gaps, np.array(record["gaps"])[pick], atol=1e-8)
    return len(pick)


def check_exports(tmp, data):
    """Read the output in GDAL and sample the original survey at pixel centres."""
    z, xy, _ = mesh(data["grid"])
    field = data["cut"]
    region = geo.Polygon(field["rings"][0])
    delta = field["z"] + (xy - xy.mean(axis=0)) @ (
        np.array([field["dx"], field["dy"]]) / 100
    )
    delta = np.where(geo.covers(region, geo.points(xy)), delta - z.ravel(), np.nan)
    grids = {
        "cut": ("design_minus_ground_m", "m", delta),
        "slope": ("slope_deg", "degree", np.array(data["slope"], dtype=float)),
        "change": (
            "second_minus_ground_m",
            "m",
            np.array(data["window"], dtype=float) - z.ravel(),
        ),
    }
    for tool, (description, unit, values) in grids.items():
        with rasterio.open(Path(tmp) / (tool + ".tif")) as src:
            assert src.crs.to_epsg() == 6339 and np.isnan(src.nodata)
            assert src.units == (unit,) and src.descriptions == (description,)
            assert "Coordinate epoch 2010" in src.tags()["TIFFTAG_IMAGEDESCRIPTION"]
            np.testing.assert_array_equal(
                src.read(1), values.astype("float32").reshape(z.shape)[::-1]
            )
            row, col = np.indices(z.shape)
            e, n = src.transform * (col + 0.5, row + 0.5)
        with rasterio.open(SOURCE) as survey:
            u, v = (~survey.transform) * (e, n)
            h = map_coordinates(
                survey.read(1).astype(float), [v - 0.5, u - 0.5], order=1, cval=np.nan
            )
            np.testing.assert_allclose(
                h[::-1], z + data["grid"]["zero"], rtol=0, atol=0.002
            )


def deck_cases():
    """Irregular, overlapping outlines cut by the survey and a sloping plane."""
    rng = np.random.default_rng(20261225)
    cases, expected = [], []

    # A signed affine field integrates to area times its value at the centroid.
    def volume(p):
        if p.is_empty:
            return 0
        return (p.centroid.y - p.centroid.x * 0.5 - 4.75) * p.area

    positive = geo.Polygon([(0, 4.75), (8, 8.75), (8, 10), (0, 10)])
    for _ in range(120):
        rings = []
        for i in range(rng.integers(1, 6)):
            t = np.linspace(
                0, 2 * np.pi, rng.integers(4, 15), endpoint=False
            ) + rng.uniform(-1, 1)
            r = rng.uniform(0.1, 5, len(t))
            p = np.column_stack([r * np.cos(t), r * np.sin(t)]) + rng.uniform(
                -1, 9, (1, 2)
            )
            rings.append(p[::-1].tolist() if i % 2 else p.tolist())
        shape = geo.union_all([geo.Polygon(r) for r in rings])
        inside = shape.intersection(geo.box(0, 0, 8, 8))
        fill, cut = inside.intersection(positive), inside.difference(positive)
        expected.append(
            [shape.area, inside.area, fill.area, cut.area, volume(fill), -volume(cut)]
        )
        cases.append(rings)
    return cases, expected


def main():
    cases, expected = deck_cases()
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "masked.tif"
        masked_raster(path)
        data = json.loads(
            subprocess.check_output(
                ["node", "--input-type=module", "-e", HOST, SOURCE, path, tmp],
                cwd=ROOT,
                input=json.dumps(cases).encode(),
            )
        )
        check_exports(tmp, data)
    np.testing.assert_allclose(data["unions"], expected, atol=1e-8, rtol=0)
    z, xy, ids = mesh(data["grid"])
    base = z.ravel()
    grade = data["cut"]
    centre = xy.mean(axis=0)
    slope = np.array([grade["dx"], grade["dy"]]) / 100
    parcel = check_scope(grade, xy, ids, grade["z"] + (xy - centre) @ slope - base)
    deck = data["floor"]
    assert deck["level"] == 1
    floor = check_scope(deck, xy, ids, -base - deck["limit"])
    count = check_angles(data, z)
    rays = check_rays(data, xy, base, ids)
    simple = np.array(data["simple"], dtype=float)
    indexed = np.array(data["window"], dtype=float)
    np.testing.assert_allclose(simple, indexed, atol=1e-6, equal_nan=True)
    known = np.isfinite(simple)
    assert known.any() and (~known).sum() >= 780
    np.testing.assert_allclose(simple[known] - base[known], 1, atol=3e-6)
    change = data["change"]
    assert 0 < change["covered"] < 1
    np.testing.assert_allclose(change["fill"], change["area"], rtol=1e-6)
    print(
        f"GEOS volumes and areas for {parcel:.1f} m² parcel and {floor:.1f} m² decks, "
        f"{count:,} slopes and aspects, {rays} rays, {(~known).sum()} masked nodes, "
        f"{len(cases)} deck unions and three GDAL-registered analysis grids."
    )


if __name__ == "__main__":
    main()
