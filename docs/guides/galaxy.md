# Galaxy and exoplanets

[Open Galaxy](../web_map_studio/galaxy.html) · [Stars within 25 pc](../web_map_studio/galaxy.html?view=catalog&range=1) · [Compare TRAPPIST-1 e with Earth](../web_map_studio/galaxy.html?view=planets&host=TRAPPIST-1&range=1&planet=3&size=1)

**Spiral** is a simulated star map for exploring a disk and planning jumps. **Catalog** puts the Sun at the origin and locates real exoplanet hosts in three dimensions. **System** opens the selected star from either map. The source appears next to the title.

Choose **Play tour** or press **T**. Pause with Space, step between the seven stops with the left and right arrows and choose **Explore here** or press Enter to take control. Escape restores your earlier view. The web page opens the spiral without downloading the exoplanet sample. Opening the catalog or starting the tour requests it.

## Follow one planet

1. Open **Catalog** with **2**. The initial 25-parsec sample contains 427 planets around 254 hosts. Drag to rotate, Shift-drag to pan and scroll or pinch to zoom. Select a host to read its distance and coordinates.
2. Press **/** and type `trappist1e`. Choose **TRAPPIST-1 e**. Search can expand the distance range and clear filters to reveal a result. Choose **Open system** or press **3**.
3. Choose **Run orbits** to advance model time. Drag the time slider or use **Rewind** to return to the start. Select a planet on the lower strip to read its period, radius and other available measurements.
4. Choose **Compare size** or press **C**. Both disks use the same radius scale. The colors are illustrative. Use the arrows to compare another planet. The thin ring around the planet is the outline of Earth. Press **C** again to return to the orbits. The map flies between the two in about a second. Press **C** on the way to turn round, or touch anything else to skip the flight. With reduced motion the view changes at once.
5. Open **Export** with **E** to save the image or data. A public share link records the camera, filters and selection. For a private catalog, sharing is disabled.

**1**, **2** and **3** select Spiral, Catalog and System. **H** resets the camera. **L** opens view options. Tab and Shift-Tab move focus, Enter activates a control and Escape closes a panel. On smaller screens choose a control below the strip to open the corresponding panel. **?** lists shortcuts.

## Interpret a survey

Choose **Galactic** or **Equatorial** to change the coordinate frame. The frame rotates the map around the Sun. The catalog preserves both pairs of angles when supplied. For a single pair, the conversion uses the [ICRS and Galactic rotation](https://github.com/liberfa/erfa/blob/master/src/icrs2g.c).

**Radius** sets a distance cutoff in parsecs. **Log radius** spreads out nearby hosts. At a distance d inside a radius R the displayed fraction is `ln(1 + 400 d/R) / ln(401)`. Use linear radius for distance comparisons. The data exports keep the original distances.

Pick a discovery method, then select a bar on the timeline to include discoveries through that year. **Min. planets** counts planets matching the active filters per host. The chart keeps the full year span as you move the cutoff. A missing year drops out when you choose a cutoff. **All years** brings it back. **Filtered planets** exports the matching rows. **Selected system** includes every planet at that host.

The discovery chart describes a sample selected by distance, available coordinates and detection method. Discovery counts alone cannot measure the abundance of planets.

## Read an orbit

The system uses a common clock, aligned orbital planes and illustrative starting phases. It solves [Kepler’s equation](https://ssd.jpl.nasa.gov/planets/approx_pos.html) for each modeled orbit. The view cannot predict a transit or show the sky at a particular date.

- A solid ellipse needs a usable semimajor axis and an eccentricity below one. Motion also needs a period. Dashed rings mark distances when shape information is missing or the discovery method can report a projected separation, including imaging and microlensing.
- **Compress AU** applies a square-root distance scale. Switch it off for linear spacing. The star and planet symbols are enlarged. Each planet is lit by its star and casts a shadow away from it on the orbital plane. The length and width of the shadow are illustrative. The temperate band is a simple luminosity estimate. It says nothing about an atmosphere or surface conditions.
- An asterisk marks an archive calculation. A dash indicates an unavailable quantity. Upper and lower bounds remain limits. They do not supply a radius for the size comparison or an orbital element for a model. A minimum mass and a mass estimated from radius have distinct labels.

## Bring a catalog

Press **G** and choose **Open CSV or CSV.gz**. Files stay on the device. A failed import leaves the preceding catalog intact. **Use NASA sample** switches back to the bundled data. Keep your source file to reopen it after reloading.

Use UTF-8 comma-separated text with one planet per row. This two-planet example is synthetic. The second planet has no eccentricity, so it gets a distance ring.

```csv
hostname,pl_name,sy_dist,ra,dec,pl_rade,pl_orbper,pl_orbsmax,pl_orbeccen,discoverymethod,disc_year
Zenith,Zenith b,100,40,-70,1.15,32,0.19,0.23,Transit,2023
Zenith,Zenith c,100,40,-70,2.1,150,0.7,,Transit,2025
```

- Supply `hostname`, a unique `pl_name`, a positive `sy_dist` in parsecs and either `ra,dec` or `glon,glat`. Both pairs are welcome. Longitudes and right ascensions are in degrees from 0 inclusive to 360 exclusive. Latitudes and declinations are in degrees from −90 through +90. Repeat the same position and distance for each planet of a host.
- Columns may be reordered and rows may be unsorted. Leave missing measurements empty. Use `disc_year` and `discoverymethod` for filtering, `pl_orbper` for days, `pl_orbsmax` for AU and `pl_orbeccen` for eccentricity.
- Use `pl_rade` and `pl_bmasse` for Earth radii and masses, `pl_bmassprov` for mass provenance, `pl_eqt` and `st_teff` for kelvin, `st_mass` for solar masses and `st_lum` for the base-10 logarithm of luminosity in solar units.
- Append `lim` to a measurement column name for the corresponding flag. Use 0 or blank for a value, 1 for an upper bound and `-1` for a lower bound. The reader recognizes calculated-value markers in the period, axis, radius and mass reference columns.
- The limit is 16 MiB for both input and expanded text, 40,000 planets and 64 planets per host. Planet order within a host follows the file. The filtered CSV retains supported fields and flags. Additional columns and source reference HTML are omitted.

## Export and run locally

**Current view** saves a 3840 × 2160 PNG plate. **Printable plate** produces a 16 × 9 inch PDF. The simulated spiral also offers a relay network in JSON and jump legs in CSV, with distances in thousands of light-years. For a generated system, the original JSON field `period` uses years. The catalog system JSON uses days. The on-screen period uses days for both.

From the repository root, run the same Blood view in a native window or write a file directly.

```sh
blood run galaxy_studio.main -- --tour
blood run galaxy_studio.main -- --query '?view=planets&host=TRAPPIST-1&range=1&planet=3&size=1' --plate comparison.png
blood run galaxy_studio.main -- --csv sample.csv --table filtered.csv
blood run galaxy_studio.main -- --query '?view=catalog&range=5' --table archive.csv
```

Use `--png` for the complete interface, `--pdf` for print, `--system` or `--network` for JSON and `--route` for jump legs. Choose one output per run. `--assets` selects the local docs directory. `--profile` emits a fixed sequence of frame times, allocation counters, peak resident memory and pixel checksums.

The shared view is in `bm_galaxy_view`. The CSV reader and orbit model are in `bm_exoplanets`. The procedural catalog and route graph come from `bm_map_galaxy`. See [Cartography](./cartography.md) for jump constraints and terrain tools.

```sh
blood test bm_exoplanets bm_planet_data bm_galaxy_view galaxy_wasm galaxy_studio
blood run bm_wasm_build.main -- galaxy_surface
blood run bm_planet_data.main -- --check
```

## Sample and provenance

Data from the [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/docs/acknowledge.html), operated by Caltech under contract with NASA through its Exoplanet Exploration Program. See [Christiansen et al. (2025)](https://doi.org/10.3847/PSJ/ade3c2) and the [Planetary Systems Composite Parameters table](https://doi.org/10.26133/NEA13).

The 28 December 2026 snapshot contains 6,460 planet records grouped under 4,849 host names with positive distance and both coordinate pairs. The composite table can combine results from different studies and [calculated estimates](https://exoplanetarchive.ipac.caltech.edu/docs/pscp_calc.html). Consult the [archive column definitions](https://exoplanetarchive.ipac.caltech.edu/docs/API_PS_columns.html) for units, limits and provenance.

The coasts on Earth in the size comparison come from [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/), 1:50 million, in the public domain. They are simplified to about 0.2 degrees, and small islands are left out.

The following query retrieves a fresh table. The archive evolves, so the latest result can differ from the bundled snapshot.

```sh
query="$(blood run bm_planet_data.main -- --query)"
curl --fail --get 'https://exoplanetarchive.ipac.caltech.edu/TAP/sync' \
  --data-urlencode "query=$query" --data 'format=csv' --output survey.csv
blood run galaxy_studio.main -- --csv survey.csv
```

For a reproducible build, `blood run bm_planet_data.main -- --pack survey.csv sample.csv.gz` checks the original response, row counts and compact table against the reviewed snapshot. The packer reduces four reference columns to calculation markers before gzip compression. A different response needs a new data review to replace the bundled sample. You can always import a compatible CSV directly.
