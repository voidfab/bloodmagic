# Cartography in Map Atlas

[Streets](../web_map_studio/?mode=7) · [Region](../web_map_studio/?mode=8) · [Tiles](../web_map_studio/?mode=9) · [Globe](../web_map_studio/?mode=3) · [Galaxy](../web_map_studio/?mode=4) · [Island](../web_map_studio/?mode=0&scene=island) · [Blueprints](./blueprints.md)

## Trace a street route

[Open Seattle](../web_map_studio/?mode=7) to follow a walking sketch from the Space Needle through Olympic Sculpture Park to Pike Place Market. The three stops are connected through the mapped street and path network. Use **Trace** or drag the distance slider to move along the route.

1. Type a name such as `Seattle Art Museum`, or enter `47.60770, -122.33856`. Coordinate entry takes latitude first. Choose **Use point** to add the result as a stop.
2. Choose **Walk** in the **Add** row for a fresh itinerary. **Draw** adds stops with a click. Drag a numbered vertex to move it. Shift-click beside a segment to insert a point. The map snaps stops to connected nodes within 200 metres.
3. **Frame** fits the current feature. **Inspect** lets you pick a place or street without changing your plan. **Reset** restores the camera and keeps your edits.
4. Use **Export** to save a PNG, a GeoJSON feature collection, a CSV of path vertices or the bundled PMTiles archive. The Seattle archive contains its own search index and network. Reopen it with **Open PMTiles** in a running studio to work without a tile server. Export edits separately before closing the tab or replacing a custom source.

**Walk** is a planning example based on a historical snapshot. The graph follows the largest connected subset of selected ways in central Seattle. It treats links as bidirectional and does not model all access restrictions, construction, accessibility, grades or current closures. For maps without a routing graph choose **Route** to connect points directly.

## Measure a region

[Open Puget Sound](../web_map_studio/?mode=8). Select **Central Sound study** for a boundary or **Cross-sound transect** for a direct route. Both are illustrative sketches. Try **Carbon** to quiet the basemap or **Paper** for a light background.

- **Area** starts a boundary. A third vertex closes the perimeter. Edges that cross are rejected. Drag a vertex to adjust the shape, remove one with × or restore a change with **Undo** and **Redo**.
- **Pin** records a location. Use **Edit** to name any feature. The feature selector keeps multiple routes and sites in the same plan.
- **Import GeoJSON** accepts WGS 84 points, lines, polygons with closed rings, multipart geometries and feature collections. GeoJSON coordinates are longitude first. A plan outside the current archive opens on **World**, a generalized Natural Earth basemap with optional NOAA relief. At close scales the backdrop becomes a reference grid. Open a higher-resolution local archive for site detail.
- The editor works in two dimensions. Polygon holes contribute to perimeter and subtract from area. Edit the exterior in the studio. Change holes in the source file. Split date-line polygons at 180° before import. A plan import accepts up to 4 MiB, 128 features and 25,000 positions, with up to 2,500 vertices per boundary. Exported features keep names and computed metrics. The editor ignores other source properties and extra coordinate dimensions.
- For direct routes and boundaries within 5 km of the first vertex, [`bm_geo`](../api/bm_geo.html) measures horizontal dimensions in a WGS 84 tangent plane at that vertex. This uses the ellipsoid surface. A plan at elevation can have slightly different dimensions. Larger plans use a mean sphere, as do walking distances. Measurements are estimates. Use the [field survey](./field-survey.md) and [survey control](./survey-control.md) tools for registered grids, vertical datums and local coordinates.

### Inspect a registered site

[Open Cascade 17](../web_blueprint_studio/?site=campus) for a wireframe on real USGS terrain with an optional aerial image and point cloud. On **Survey**, use **Open GeoJSON** to add WGS 84 parcel rings or service lines. **Save GeoJSON** returns the routes with their depth below ground. Use the [survey window](../web_blueprint_studio/?site=campus&view=window) to select part of a larger orthophoto, elevation model or COPC cloud. The [blueprint guide](./blueprints.md) covers local survey files, range requests and the project height reference.

In [Terrain analysis](../web_blueprint_studio/?site=campus&view=analysis), select a parcel or trace a boundary. Save the section and area as GeoJSON, and the measured node values as a georeferenced GeoTIFF. [Measure terrain](./blueprints.md#measure-terrain) explains the grid registration and coverage limits.

### Edit a blueprint feature

In [Blueprint Studio](../web_blueprint_studio/), open **Site**, select **Process hall** and choose **Open in Map Atlas**. The practice sheet opens as a four-corner plan of approximately 960 m². Edit the vertices or add a route to the site. Changes in this tab are independent of the original drawing. See [site placement](./blueprints.md) for custom maps and 3D export.

## Inspect an archive

**Inspect tile** opens the current map position in [Tiles](../web_map_studio/?mode=9). Select a cell to see its XYZ address, Hilbert ID, inclusive archive byte range, stored and unpacked sizes, and the vector layers or image dimensions. The small diagram numbers cells in local Hilbert order. Select a neighbor, a child quadrant or **Parent** to navigate. Enter a full tile ID or `15/5248/11443` in the inspector to jump directly.

**Export** offers the exact stored bytes, the payload after PMTiles decompression, a WGS 84 footprint and archive metadata. An image payload retains its image encoding. **Coverage** shows the archive extent. Try **St. Helens · Imagery** for JPEG tiles or **Terrarium** for packed terrain samples. The [Terrain view](../web_map_studio/?mode=0) decodes the latter as elevations.

The studio loads each bundled sample on demand as one file. **Offline archive** saves the exact copy you are viewing, even if the site has been updated or your connection has dropped. The bundled samples are each under 5 MiB.

Use **Open PMTiles** with a local file, an HTTPS endpoint or a local HTTP server. Local file data stays in the tab. Remote sources must allow CORS and HTTP range reads and expose `Content-Range`. If the server ignores the initial range, only files up to 16 MiB can load. The browser accepts [PMTiles v3](https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md) with plain or gzip blocks, zooms 0–26, MVT, PNG, JPEG, WebP or AVIF. Image support depends on the browser. A vector tile can expand to 8 MiB. External vector layers use a generic style based on layer names and common properties. Custom files need their own attribution and redistribution permissions.

### Native and browser code

[`bm_map_tiles`](../api/bm_map_tiles.html) resolves a PMTiles directory entry into a byte range. Pass the **uncompressed** MVT payload to [`bm_map_vector`](../api/bm_map_vector.html). Keep the source bytes with the decoded tile. Names and string values are spans into those bytes.

```blood
let tile = bm_map_vector.decode(bytes)?
for layer in tile.layers {
    let name = layer.name.text(bytes)?
    let extent = layer.extent
    let features = layer.features.len()
}
```

Use `Network.build` with geographic nodes and explicit directed or two-way links. `Network.route` runs A* using the straight chord as a lower bound. Two lines crossing in the drawing create no connection without a shared node. The [MVT geometry and attribute format](https://github.com/mapbox/vector-tile-spec/tree/master/2.1) uses tile-local coordinates with positive y down.

### Offline sources and reproduction

[Seattle](../web_map_studio/data/streets/seattle.pmtiles) and [Puget Sound](../web_map_studio/data/streets/sound.pmtiles) are derived databases. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The samples simplify and clip a [Washington extract from Geofabrik](https://download.geofabrik.de/north-america/us/washington/index.html) dated 2026-01-01. Keep attribution when reusing map images or extracted data.

The [world archive](../web_map_studio/data/globe/world.pmtiles) uses the Natural Earth inputs listed under Globe. The optional terrain overlay uses the separate ETOPO relief texture. To rebuild the two OSM samples, download `washington-260101.osm.pbf` and use Python 3.13 with `osmium 4.4.0`, `shapely 2.2.0`, `numpy`, `pmtiles 3.8.2` and `mapbox-vector-tile 2.3.0`. The worldwide build also needs the Globe tools and source cache.

```sh
python scripts/build_street_samples.py washington-260101.osm.pbf /path/to/streets-cache
python scripts/build_world_sample.py /path/to/globe-cache
sh scripts/build_map_wasm.sh
blood test bm_geo bm_map_vector bm_map_tiles bm_map_galaxy bm_map_topo
node --test scripts/check_vectors.mjs scripts/check_atlas.mjs
node scripts/check_vectors_browser.cjs http://localhost:8080/
```

The browser checks use the [temporary Playwright setup](?read=industrial-components). For the survey and laser test commands, see [Field surveys](./field-survey.md).

## Follow a route around Earth

The Globe opens with a small overview of the satellite, relief and night layers. You can move the globe and set a route immediately. While elevations load, the profile shows distance along that route. When the full grid arrives the same selection shows height and depth, and the GeoJSON and profile exports become available. If a download fails, **Retry heights** or **Retry full imagery** keeps the current route.

The first view shows the shortest spherical route from Denver to Rome. Drag to rotate, scroll or pinch to zoom and use **Home** to fit Earth. The arrow keys rotate the focused globe and Enter selects its centre. **Rotate** runs until paused or interrupted. Use the **Roll** control to view the route at a different angle.

1. Click a label, click anywhere on Earth, or find a place in the local gazetteer. Coordinate entry uses latitude first, for example `46.195, -122.189`. Use signed decimal degrees.
2. Choose **Set start**. Locate a second point and choose **Set end**. Click **Fit route** to face the midpoint or either place name to centre that endpoint.
3. Follow the profile with the pointer. Orange shows land heights above zero and blue shows negative heights, including the seafloor. Use the arrow keys in the graph to step through stations, Shift to jump, Enter to select and Escape to clear.
4. Choose **Export** to save the view as PNG, the points and path as GeoJSON, or all 769 stations as CSV. GeoJSON uses longitude first. An arc crossing the date line is split into parts at ±180°.

The orthographic view shows one hemisphere. A hidden endpoint stays in the route and profile. A location outside the Web Mercator latitude range has no XYZ address. The displayed PMTiles ID is the address at the selected zoom, independent of the archive contents.

### Interpreting the measurements

`bm_geo.LonLat.orthographic` returns east, north and signed depth in disk radii. `globe_pick` is its near-side inverse. `bm_geo.GreatCircle.between` uses the WGS 84 mean radius of approximately 6,371,009 metres. It returns no arc for antipodes and no initial bearing for coincident endpoints. Spherical distance and the starting bearing describe the surface path. For precise local distances use the ellipsoidal metric and a registered field survey.

```blood
let start = bm_geo.LonLat { lon: -104.98596, lat: 39.74113 }
let end = bm_geo.LonLat { lon: 12.49, lat: 41.89 }
let result = bm_geo.GreatCircle.between(start, end)
if result is .Some(arc) {
    let midpoint = arc.sample(0.5)
    let distance_m = arc.length_m()
}
```

The elevation readout uses a separate global grid of 10 arc minute cells, about 18.5 km wide at the equator, quantized to 16 m before bilinear sampling. A cell can contain both shore and water. Values approximate **EGM2008** surface heights or ocean-floor depths. Use the [registered 1 m field sample](../web_map_studio/?mode=0&scene=rim) for local terrain and NAVD88 work.

### Globe data and reproduction

- **Satellite** combines the July 2004 mosaic from [NASA Blue Marble, Reto Stöckli, NASA Earth Observatory](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/) with shaded ocean depths. **Night** uses [NASA Earth Observatory Black Marble 2016](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/), by Joshua Stevens using Suomi NPP VIIRS data from Miguel Román, NASA GSFC. The UTC slider simulates illumination at fixed July declination. Both mosaics are historical composites.
- **Relief** and the profile come from [NOAA NCEI ETOPO 2022](https://doi.org/10.25921/fd45-gt74), the 60 arc second ice-surface grid. The rendered relief uses aggregated elevations, a custom colour scale and northwest light.
- Place names, cartographic boundaries, land, lakes and rivers come from [Natural Earth](https://www.naturalearthdata.com/downloads/), 1:50 million. Boundaries are generalized. The Mount St. Helens point links the geography to the survey sample.

The sources load from the documentation site only when Globe opens. The CPU renderer is available with [renderer=canvas](../web_map_studio/?mode=3&renderer=canvas). To regenerate data, install the Python dependencies listed in `scripts/build_globe_sample.py` and pass that script an external cache directory. It checks the source hashes before using them. Run `python3 scripts/build_globe_sample.py --overview-only` to rebuild just the 1,024-pixel overview from the bundled JPEGs.

Use `sh scripts/build_map_wasm.sh` to rebuild the standalone Blood modules. Run `node --test scripts/check_atlas.mjs` for coordinate, archive and geometry tests. With the guide server running and Playwright Core available, use `node scripts/check_atlas_browser.cjs http://localhost:8080/` for browser checks. Set `ATLAS_WEBKIT=1` to exercise WebKit instead of Chrome.

## Explore a simulated galaxy

[Open Galaxy](../web_map_studio/?mode=4). This view uses the native `bm_map_galaxy` library to generate a barred spiral, a catalog of 120,000 stars, and a planetary system for any selected record. The sky and all of the names are simulated. Re-enter a catalog seed to reproduce the same stars.

- Drag to orbit. Shift-drag to move sideways. Scroll or pinch to zoom. Use **Top view** to look straight down on the disk and turn on **Sectors** to see the ten Voronoi regions. **Hide overlays** isolates the stellar distribution.
- Pick a star or select a relay system. Longitude and latitude are relative to the simulated galactic core. The XZ plane contains the disk and Y measures height. One kly is a thousand light-years.
- Use **Pick route**, then click two hubs, or choose the start and end in the panel. **Max jump** limits each individual leg in 3D. A* minimizes the sum of the lengths rounded up to whole light-years per edge. The readout shows the unrounded 3D distance. If a hub becomes unreachable, increase the limit or choose different endpoints.
- Select a jump in the sequence, then open **Star system**. Click a planet or use the arrow keys on the planetary strip. **Run orbits** advances model time. Each orbit solves Kepler’s equation using its own eccentricity and period. **Compress AU** uses a square-root radius so inner planets remain visible. Switch it off for linear spacing. The planet symbols and star are enlarged. The shaded band is a simple luminosity-based temperature zone.
- Export the plotted view as PNG, the relay network or current star system as JSON, or the jump sequence as CSV. Interstellar distances use kly. System distances use astronomical units, periods use years, temperature uses kelvin and planetary radii use Earth radii.

For a strict jump range, call `bm_map_galaxy.HyperlaneNetwork.in_range` with 3D positions. Use `HyperlaneNetwork.build` when a connected backbone is required. The browser loads a separate catalog module on demand. Rebuild it with `sh scripts/build_map_wasm.sh atlas_galaxy`.

## Explore terrain in three dimensions

[Open the generated island](../web_map_studio/?mode=0&scene=island). Use **3D terrain** to orbit the surface and **Plan** to look straight down. Drag to rotate, Shift-drag to pan, scroll or pinch to zoom and press Home to fit. Move A or B to change the profile. You can also click **Place endpoints** and choose two points. Use the graph to inspect a station.

The island has a local 40 m grid with 1,024 columns and 704 rows. All its terrain and bands are simulated. Each seed reproduces one surface. The lower-left corner is the origin in metres. This grid has no real-world CRS. Export it as an ASCII grid for local analysis or download the section as CSV. Vertical exaggeration affects only the view.

- **Terrain** draws a shoreline relative to the selected sea level. **Level water** flattens the sea surface visually. Switch it off to inspect bathymetry. The cross-section and height readout always refer to the underlying ground.
- **Analysis** shows slope, hillshade, surface normals and aspect. The angle controls change the light. Aspect indicates the downhill direction clockwise from local north.
- **Imagery** uses the red, green, blue, near-infrared, shortwave infrared, thermal and radar bands from `bm_map_topo`. The spectral model uses the seed's reference water level at zero metres. Selecting analysis or imagery resets the terrain water adjustment.

### Survey surfaces

The **3D** button in a [measured survey](../web_map_studio/?mode=2&scene=rim) opens the active elevation surface. Use **Surface** to switch between loaded textures, then pick a point and choose **Pin on map** to carry the selection back to the field inspector. A standalone photo without an elevation grid has no terrain model.

3D rendering requires WebGL 2. The mesh reduces triangle density on large surfaces. Heights in the inspector come from the source sampler. Scale uses the ground spacing near the display centre, so this view is most appropriate for local extents. Use the registered survey tools for measurements.
