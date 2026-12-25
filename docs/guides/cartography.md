# Cartography in Map Atlas

[Open Globe](../web_map_studio/?mode=3) · [Field surveys](./field-survey.md) · [Survey control](./survey-control.md)

## Follow a route around Earth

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

The sources load from the documentation site only when Globe opens. The CPU renderer is available with [renderer=canvas](../web_map_studio/?mode=3&renderer=canvas). To regenerate data, install the Python dependencies listed in `scripts/build_globe_sample.py` and pass that script an external cache directory. It checks the source hashes before using them.

Use `sh scripts/build_map_wasm.sh` to rebuild the standalone Blood module. Run `node --test scripts/check_atlas.mjs` for coordinate, archive and geometry tests. With the guide server running and Playwright Core available, use `node scripts/check_atlas_browser.cjs http://localhost:8080/` for browser checks. Set `ATLAS_WEBKIT=1` to exercise WebKit instead of Chrome.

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
