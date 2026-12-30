# Threshold

[Watch the film](../web_threshold/?film=1) · [Explore the survey](../web_threshold/) · [Walk the Seattle waterfront](../web_threshold/?site=seattle&play=1) · [Fly over Mount St. Helens](../web_threshold/?site=crater&play=1) · [Open the original drawing](../web_blueprint_studio/desk.html?view=depot)

The little patch of light inside the keyhole is the Grand Canyon. Follow the railway to the station, lift the residence off the waiting room, then find the same door in a century-old plan. The last stop leads back through the lock.

## Take over a shot

Choose **Watch film** or press **F** at the depot site. The same Blood renderer draws the interactive survey and the 80-second film. This edition runs silently and reads the source plates on demand. The native example also renders the original score.

- **Space** or a tap on the image pauses playback. Drag the time ruler to inspect an instant. **Left** and **Right** seek by chapter. Tall phones have a chapter list. Tap a row to hold a frame on its subject. With reduced motion enabled the player waits for each step.
- **Step inside** or **Enter** hands you the selected subject at that point on the route. The studio reframes the scene to make room for controls. During a photograph or drawing, **Open plate** opens the original source.
- **Exit** or **Escape** returns to your previous selection. The primary **Play journey** button is a shorter trip that follows your current target on the active site.

Try these entrances. Each link opens at a paused frame.

| Frame | What to look for |
| --- | --- |
| [0:08](../web_threshold/?film=1&at=8) | Follow the elevation marker. Step inside, choose **Cut section** and drag the control to sample another line. |
| [0:17](../web_threshold/?film=1&at=17) | A railway line leads to a highlighted building. The moving light shows the route. |
| [0:23](../web_threshold/?film=1&at=23) | Open the photograph. Use the arrows to compare the depot with the elevation sheet. |
| [0:27](../web_threshold/?film=1&at=27) | Follow the two points at the eaves as the drawing meets the wireframe. |
| [0:37](../web_threshold/?film=1&at=37) | The roof lifts clear of the residence and station. |
| [0:50](../web_threshold/?film=1&at=50) | Step inside the simulated camera. Try **Assemble**, then **Enter lens**. |
| [0:58](../web_threshold/?film=1&at=58) | The waiting-room door fills the frame. Step back to spot it on the plan. |
| [1:04](../web_threshold/?film=1&at=64) | Look for the letters G and C in the 1975 photograph. |
| [1:11](../web_threshold/?film=1&at=71) | The brass grip, spindle and plate separate. Choose **Enter lock** to look through to the rim. |

## Carry a target across scales

In [the live studio](../web_threshold/), begin with **T** or the target tag. Choose a door, or use **C** to follow the simulated camera. The destination changes without losing the survey. A switch between close objects first backs out to their plan so you can see where the second object is.

| Input | Effect |
| --- | --- |
| Right, Down, Page Down, + | Travel one stop closer. Repeat while moving to queue more stops. |
| Left, Up, Page Up, − | Go wider. Reverse mid-flight to redirect the approach. |
| Drag the bottom rail | Hold a fractional scale. The camera follows your hand. |
| Drag the scene | Turn the subject and adjust the viewing angle. |
| 1 through 9 | Jump to a numbered stop. Home and End go to the available extremes. |
| S | Cut a terrain section at the canyon or rim. |
| X | Separate or assemble the parts at the last stop. |
| R | Enter the aperture at the last stop or return to the widest view. |
| Space | Play or pause the short journey. |
| B, T, I | Choose a site, a target or a source. |
| O, E | Open a plan or map, or pass a copy of the plan to Blueprint Studio on the web. |
| H | Hide or show the controls. |

The [depot](../web_threshold/?focus=depot), [Seattle waterfront](../web_threshold/?site=seattle&focus=1) and [Mount St. Helens](../web_threshold/?site=crater) have nine stops. The [St. Croix Island Light](../web_threshold/?site=st-croix) drawing begins at its surveyed storeys. Plans with no recognised local terrain or supplied map stay on the building. They never borrow an unrelated landscape.

## From public records to a working drawing

1. Start with the [USGS 3DEP tile](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n37w113/USGS_13_n37w113.tif) and the [depot footprint](https://www.openstreetmap.org/way/171147658). Two nested elevation grids share the local east and north axes of the village. The wide view uses every fourth sample. The near view uses the full source spacing.
2. Open [HABS AZ-11 at the Library of Congress](https://www.loc.gov/pictures/item/az0025/) and its [index of drawings and photographs](https://tile.loc.gov/storage-services/master/pnp/habshaer/az/az0000/az0025/data/az0025cap.pdf). The elevation, floor plans and details are the records for the architectural reconstruction.
3. Set the station width to 69 ft and the upper front to 30 ft. Trace the lower and upper plans separately against sheet AZ-11-2. The [editable drawing](../web_threshold/data/depot.blueprint.json) holds the reference image, two level registrations, 83 paths and 15 openings. In [Blueprint Studio](../web_blueprint_studio/desk.html?view=depot), compare the walls with the sheet before editing.
4. Follow the waiting-room opening [A-01](../web_threshold/?focus=door&target=A-01). The illustrated knob is based on Jack E. Boucher’s photograph AZ-11-13. Its attachment to this particular door and its internal parts are interpretations. The [SIM-01 camera](../web_threshold/?focus=lens&parts=1) is an example added in memory. Saving or sending the original plan leaves it out.
5. Compare the [survey sources and reprojection notes](../web_threshold/data/README.md). The datum tie and orientation are approximate. Roof structure, neighbouring heights and distant vertical exaggeration serve the illustration. Use the original records for measurements.

Village geometry © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Download the [derived village database](../web_threshold/data/village.bin). The [Seattle sample and attribution](../web_map_studio/data/streets/README.md) are separate. The pump annex is a training drawing placed on that map.

## Bring a building

1. In [Blueprint Studio](../web_blueprint_studio/desk.html), trace a plan, calibrate its scale and register the storeys. Add a door or other placement. See [working with plans](./blueprints.md) for import and tracing.
2. Select a placement. On the web, use **File → Inspect in Threshold**. To take a drawing back, use **Sources → Blueprint Studio**. Each action opens a local copy in another tab. Selection travels with the copy. The original editor keeps its unsaved state. A browser that blocks the new tab can use **Save plan** and **Open plan** instead.
3. For a local file, use **O** and choose a BloodMagic `.blueprint.json` with at least one supported placement. Threshold accepts up to 16 MiB and 30,000 assembled spans. Saving the plan returns its original bytes. A failed import leaves the active drawing available.
4. To add streets, give the drawing a site control in the editor. The control ties a plan position in metres to WGS 84 longitude and latitude with a bearing for the positive drawing Y axis. Open the plan, then a vector PMTiles archive containing the site. Try the [practice drawing](../web_threshold/data/pier.blueprint.json) and [Seattle map](../web_map_studio/data/streets/seattle.pmtiles).
5. The neighbourhood reader uses up to 25 tiles near zoom 16, within the archive’s supported range of zooms 13 through 19. The central tile needs recognised vector data. The file limit is 16 MiB, with an 8 MiB decoded tile budget and a 320,000-vertex guard. A raster archive or a map that misses the control cannot supply a district.

## Follow a laser return into a drawing

[Mount St. Helens](../web_threshold/?site=crater&play=1) follows one point, from a 1,200 m square of measured terrain into a three-level instrument shelter. The shelter and its 20 placements are a training model. Its location on the mountain is illustrative.

1. Start at the [crater rim](../web_threshold/?site=crater&section=1). Drag the section to cut the terrain. The trace follows the selected grid row. The height readout samples that row at the control column. End the cut to see the full surface.
2. At [Aerial](../web_threshold/?site=crater&focus=aerial), a USDA NAIP photograph rests on the same USGS elevation samples. The image has 0.6 m output pixels. Its projection differs from the terrain grid. See the [registration and source files](../web_threshold/data/README.md#mount-st-helens).
3. At [LiDAR](../web_threshold/?site=crater&focus=lidar), all 111,554 returns in the extract rise above the terrain. The vertical line shows the display offset. Follow record 55,945 back down. The grid around the [shelter](../web_threshold/?site=crater&focus=site) joins the original elevation samples.
4. Step in twice to unstack the roof and array. Look for **CAM-01** on the [plan](../web_threshold/?site=crater&focus=plan). Its mark lifts to its mounting height as the camera turns. [Separate the lens](../web_threshold/?site=crater&focus=lens&parts=1), then use **Enter lens** to return to the rim. Use **T** to try the same route with another placement.

The five extra files are requested only when you choose this site or open an edited copy bearing its sample control. Press **Escape** to cancel. A failed request leaves the previous drawing available.

## Bring a survey

Add files one at a time with **O**. Each file stays local and can be at most 16 MiB. The plan supplies the site control. The survey files are separate inputs and remain outside the saved plan.

| Order | Input | What happens |
| --- | --- | --- |
| 1 | A calibrated `.blueprint.json` with a site control and a placement | The control gives a geographic position and the clockwise bearing of drawing +Y from true north. |
| 2 | Elevation GeoTIFF | An orthogonal, square window of up to 1,537 × 1,537 original cells is read around the control, limited to 30 km on its longer axis. Include valid heights there and declare metres or feet. |
| 3 | Optional RGB or RGBA GeoTIFF | Up to 6 megapixels. The image must cover the control. It is registered to terrain pixel centres. The relief shows through gaps. |
| 4 | Optional LAS or gzip LAS | Choose a matching projected grid with NAVD88 heights in metres and at most 320,000 records. The expanded file must fit 16 MiB. The reader omits noise, withheld returns and points outside the grid. |

The elevation reader accepts geographic WGS 84, Web Mercator and supported UTM grids. NAD83 without an explicit realization and epoch uses an approximate horizontal tie. The survey keeps its own vertical reference. The site control establishes the local ground zero. Replacing the terrain also clears the previous image and returns. If you add a city archive to the same plan, the route passes from relief to the neighbourhood at the third stop.

A [training drawing](../web_threshold/data/rim.blueprint.json) and the [sample layers](./field-survey.md#mount-st-helens-data) make a useful first test. To repeat the complete registration including the project-specific datum declaration, choose the built-in Mount St. Helens site.

## Use the same motion in other studios

Look for **Closer** and **Wider** or use **Shift + Page Down** and **Shift + Page Up**. The angle brackets are alternatives. In studios where the plain Page keys already change levels, those bindings still work. Start from a selected record. Step all the way out to return to the camera you started with. Direct manipulation lets you take over.

- [Map Atlas](../web_map_studio/) follows a point through survey, imagery, LiDAR, control and city views. The coast, globe and galaxy use their own map projections and targets.
- [Strata](../web_strata_studio/?mode=2&tag=CAM-202) and [Survey History](../web_history_studio/) follow their active record. Open [the same Cascade 17 camera](../web_blueprint_studio/desk.html?site=campus&tag=CAM-202) in the editor.
- [Field Studies](../web_field_studies/) starts at a building, fault volume or ocean map. The first step changes projection. Continue into the selected feed, the earthquake neighbourhood or the buoy track. Distance rings use plan metres, UTM metres or great-circle kilometres as appropriate.
- [Cloud Section](../web_cloud_inspector/), [Trail Survey](../web_trail_inspector/), [Layer Inspector](../web_layer_inspector/) and [Project Workspace](../web_project_studio/) use the active file. A temporary camera leaves the saved view alone.
- [Field Signals](../web_signals_studio/) opens the radar scan at a selected ray. When aimed at Tower Road or N 75th St, keep going to the corresponding ground survey. Select a neighbouring cell to compare measurements.
- [Interchange](../web_interchange_studio/) follows the active run through the city, separates the routes, then follows the same vehicle into its scheduled stop.
- [Schematic](../web_schematic_studio/?mode=2) approaches a selected part or measuring pin. In the orbital view the spacecraft is the target.

The common object is a **flight relative to a saved view**. Each studio supplies the projection and the meaning of its stops. The same gesture never implies that unrelated records describe the same location.

## Build and export

Run at the repository root with Blood 0.0.26. The native example and the page share the same model, projections, drawing and motion.

```sh
blood run threshold.main
blood run threshold.main -- --query '?focus=detail&target=A-01'
blood run threshold.main -- --open docs/web_threshold/data/pier.blueprint.json --tiles docs/web_map_studio/data/streets/seattle.pmtiles
blood run threshold.main -- --query '?site=crater&focus=lidar'
blood run threshold.main -- --open plan.blueprint.json --terrain surface.tif --image ortho.tif --laser points.las
blood run bm_wasm_build.main -- threshold_surface atlas_entry
blood run bm_threshold_data.main -- --portable crater > threshold.html

blood build threshold.main --release --opt 3 -o /tmp/threshold
/tmp/threshold --film --at 50 --png --width 1920 --height 1080 > optical-study.png
/tmp/threshold --tour --profile --fps 20 --count 881 --width 1280 --height 720 > tour.csv
```

Open `threshold.html` directly in a browser. This copy embeds all four public sites, the current WASM build, fonts, file notices and the shared loader. The drawing editor and links to the original records require the hosted pages. Use **Save plan** to take an edited copy with you. The optional starting point is `canyon`, `seattle`, `st-croix`, `crater` or `film`.

`--film --frames` writes deterministic RGBA8 frames to standard output. `--score` writes the original score. `--tour` uses the interactive camera. For a smaller study try `--study door` or `--study camera`. Frame export keeps full terrain sampling. During interactive travel, larger windows can shade the relief and the moving aperture at half the linear resolution. The application redraws the stopped view at full detail.

For an application, put a [Flight](../api/bm_scale_motion.html) beside the view state. Save the camera on the first inward step. Call `step` for input and `sample` once per frame, then project from the saved camera using the returned fractional position. At zero, restore the bookmark. Use `clear` on direct manipulation and `hidden` when the host suspends the window. Use `View.follow` to keep a feature on a straight screen path through a turn, even when its projected floor turns edge-on. The [Threshold API](../api/bm_threshold.html) adds a nine-stop survey and an absolute film clock.
