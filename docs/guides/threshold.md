# Threshold

[Watch the Grand Canyon film](../web_threshold/?film=1) · [Watch Sightline](../web_threshold/?site=crater&film=1) · [Explore the survey](../web_threshold/) · [Walk the Seattle waterfront](../web_threshold/?site=seattle&play=1) · [Fly over Mount St. Helens](../web_threshold/?site=crater&play=1) · [Walk Monitor Ridge](../web_threshold/?site=crater&view=hike) · [Open the original drawing](../web_blueprint_studio/desk.html?view=depot)

The little patch of light inside the keyhole is the Grand Canyon. Follow the railway to the station, lift the residence off the waiting room, then find the same door in a century-old plan. The last stop leads back through the lock.

## Take over a shot

Choose **Watch film** or press **F** at Grand Canyon or Mount St. Helens. The same Blood renderer draws each interactive survey and its 80-second film. The player starts silently and reads the source plates on demand. Choose **Sound** or press **M** during the film to hear the original score, *South Rim* at Grand Canyon or *Snowline* on Mount St. Helens. The page requests music only when you ask for it. Sound follows the selected frame. A seek pauses the player, and leaving the film releases the audio buffer.

- **Space** or a tap on the image pauses playback. Drag the time ruler to inspect an instant. **Left** and **Right** seek by chapter. Tall phones have a chapter list. Tap a row to hold a frame on its subject. With reduced motion enabled the player waits for each step.
- **Step inside** or **Enter** hands you the selected subject at that point on the route. The studio reframes the scene to make room for controls. During a photograph or drawing, **Open plate** opens the original source.
- **Exit** or **Escape** returns to your previous selection. The primary **Play journey** button is a shorter trip that follows your current target on the active site.

Each link below pauses on a frame. **Exit** restores your selection, terrain cut or instrument. A change made after **Step inside** belongs to the live survey.

### From the Rim to the Keyhole · Grand Canyon

| Frame | What to look for |
| --- | --- |
| [0:08](../web_threshold/?film=1&at=8) | Follow the elevation marker. Step inside and drag the section control to sample another line. |
| [0:17](../web_threshold/?film=1&at=17) | A railway line leads to a highlighted building. The moving light shows the route. |
| [0:23](../web_threshold/?film=1&at=23) | Open the photograph. Use the arrows to compare the depot with the elevation sheet. |
| [0:27](../web_threshold/?film=1&at=27) | Follow the two points at the eaves as the drawing meets the wireframe. |
| [0:37](../web_threshold/?film=1&at=37) | The roof lifts clear of the residence and station. |
| [0:50](../web_threshold/?film=1&at=50) | Step inside the simulated camera. Try **Assemble**, then **Look through**. |
| [0:58](../web_threshold/?film=1&at=58) | The waiting-room door fills the frame. Step back to spot it on the plan. |
| [1:04](../web_threshold/?film=1&at=64) | Look for the letters G and C in the 1975 photograph. |
| [1:11](../web_threshold/?film=1&at=71) | The brass grip, spindle and plate separate. Choose **Enter lock** to look through to the rim. |

### Sightline · Mount St. Helens

[Follow a single return](../web_threshold/?site=crater&film=1) from a USGS point cloud to a simulated camera on a training shelter. The last shot traces the image back to the ground. The opening and closing light pass over the points at their surveyed positions.

| Frame | Try this |
| --- | --- |
| [0:08](../web_threshold/?site=crater&film=1&at=8) | Enter the section. Drag across the one-metre elevation grid. |
| [0:16](../web_threshold/?site=crater&film=1&at=16) | Locate the survey mark on the registered NAIP image. |
| [0:21](../web_threshold/?site=crater&film=1&at=21) | The 111,554 returns lift away for comparison. Follow the line to the terrain control. |
| [0:36](../web_threshold/?site=crater&film=1&at=36) | Three simulated levels separate. **T** lets you follow a different device or door. |
| [0:50](../web_threshold/?site=crater&film=1&at=50) | The lens opens. **Step inside** takes over the assembly. |
| [1:00](../web_threshold/?site=crater&film=1&at=60) | The camera looks across the ridge. Step inside and tap the ground to aim. |
| [1:06](../web_threshold/?site=crater&film=1&at=66) | Compare slant range with horizontal distance. **G** exports the ray and its two ends. |
| [1:12](../web_threshold/?site=crater&film=1&at=72) | Sampled image points settle on their first terrain hits. **Step inside**, then **T** saves the range raster. |

### Hear the elevation profile

In *Sightline*, choose **Sound**. The timeline now shows 128 bars for the ground beneath the simulated camera beam. Follow the light from left to right. Each beat advances one station. At [0:59](../web_threshold/?site=crater&film=1&at=59) the high glass tones repeat the shape of the entire section in just over two seconds.

The horizontal distance between the first and last stations is 462.99 m. Each station samples the height model at equal horizontal intervals, from the ground beneath the entrance pupil to the first terrain contact. For the melody, Blood ranks those heights and maps the ranks to eleven notes of E-flat minor pentatonic across two octaves. Clearance between ground and optical axis controls sustain. The local change in height affects the attack.

`Studio.sight_profile(count)` returns distance, terrain height and ray height in metres. It requires a selected camera with a terrain hit and a count of 2 to 65,536. Missing coverage before the hit leaves the profile unavailable.

```sh
blood run threshold.main -- --query '?site=crater&view=sightline' --sightline-csv > section.csv
blood run threshold.main -- --query '?site=crater&view=sightline' --score > snowline.wav
```

The CSV gives all 128 stations and their MIDI notes. The heights for this survey use NAVD88. To hear your own section, use the same commands with `--open plan.blueprint.json --terrain surface.tif --query '?target=CAM-01&view=scope'` in place of the crater query. Use the tag of a camera in the registered plan. Adjust `pan` and `tilt` in degrees or use `--point` to aim at a point in the covered area. The arrangement and tempo stay the same.

## Walk at street level

[Grand Canyon Village](../web_threshold/?view=walk) · [Seattle waterfront](../web_threshold/?site=seattle&view=walk) · [Crater survey](../web_threshold/?site=crater&view=walk)

Choose **On foot** or press **W** at the depot or waterfront. The Grand Canyon example opens facing the depot across the tracks. The waterfront opens on a mapped street near the survey origin. From an open instrument, **W** puts the eye on the ground under the lens where the footprint permits. **Back** returns to that instrument with its measurements intact.

- Drag to look, use the arrows to turn and tilt, and scroll or press **+** and **−** to zoom. **R** restores the starting aim. **Home** also restores the starting position.
- Tap visible ground, pick a destination in the north-up inset or steer with **W A S D**. Hold **Shift** for a longer step. The on-screen arrows also work by touch. A tap covers up to 80 m. The walker tests the intervening ground every 25 cm and stops at a mapped footprint, steep step or coverage edge.
- **M** lifts the view over the current position. Drag to orbit, then choose **Return to eye**. **B** changes the eye from 1.68 m to 6 m above the local ground without changing the walking distance.
- **1** and **2** compare the building model and its wireframe or switch between relief and imagery. The crater survey adds **3** for laser returns. Press **F** for a viewfinder, **G** for the grid and **Enter** to save a PNG. **H** hides the controls.

The inset follows the walker. The pale line records recent steps. The blue fan shows the viewing direction. The dashed line points to the selected target, even if a wall hides it. Choose **Look at**, tap the orange target or press **V** to face it. Use **Floor plan** or **I** to open the drawing at the same target. At the depot, tap a marked doorway or its **Plan** label to go directly to that floor. Dragging from the door still turns the view. Toggle the inset with **U**.

**Save pin** or **K** writes `viewpoint.geojson`. Its Point is the viewer's position in WGS 84 longitude, latitude order. Use **Open pin** or **O** in the same survey to restore it. A plain GeoJSON point also works. The location must be open ground within the current coverage. The input limit is 16 KiB. The walker samples the surface at that position and ignores any altitude in the point.

| Optional `bloodmagic_view` member | Meaning |
| --- | --- |
| `version` | 1 |
| `bearing_deg`, `pitch_deg` | Clockwise from true north, then up from the horizontal |
| `horizontal_fov_deg` | Horizontal field of view in degrees |
| `eye_height_m` | 1.68 or 6 metres above the sampled ground |
| `layer` | 0 for wire or relief, 1 for model or aerial, 2 for LiDAR where supplied |

All ground views are reconstructions. Seattle uses a level ground plane and illustrative building heights. The depot uses a terrain grid and mapped footprints. The elevation survey has no building collision layer. A clear line in the model says nothing about physical access.

## Plan a virtual hike

[Open Ridgeline](../web_threshold/?site=crater&view=hike) · [Start on foot at 3 km](../web_threshold/?site=crater&view=hike&eye=1&station=3000) · [Check the same station in Trail Survey](../web_trail_inspector/?section=4&distance=3000)

[Play the guided route](../web_threshold/?site=crater&view=hike&play=1) or choose **Play tour** (**T**) in the plan. This 54-second tour starts silently. **M** enables *High Country*. **Space** pauses, the arrows move between chapters and **Enter** hands you the current view. **Escape** restores the prior itinerary. With reduced motion enabled, advance one stop at a time.

Choose **Plan hike** at Mount St. Helens. The orange line follows all 164 vertices of the Forest Service Monitor Ridge section. Station means horizontal distance from its first vertex. The profile and the virtual eye use heights sampled along that line from USGS 3DEP. Ascent is the sum of uphill height changes and depends on the sampling interval. In the browser, press **I** to visit the same station in Trail Survey. **Walk here** opens the matching station on the mountain. These links are available for the bundled line only. The [source notes](../web_threshold/data/README.md#monitor-ridge) describe the four terrain resolutions, aerial mosaic and limits of the laser coverage.

1. Drag the terrain to turn it. Tap the trace or drag the elevation profile to choose a station. Start with the three suggested viewpoints or press **P** to add one. The same control removes a stop within 6 m. A plan holds up to eight stops.
2. Choose **Walk route** or press **Space**. The eye descends to the surface, follows the line and turns to the saved bearing at the next stop. **Space** pauses. **X** cycles through 1×, 8×, 32× and 80× a simulated pace of 1.4 m/s. With reduced motion enabled, each step goes directly to a stop.
3. Use **Previous** and **Next** for a direct flight between viewpoints. Try **Page Up** and **Page Down** or the profile to inspect another part of the route. **W** and **S** follow the line in either direction. **A** and **D** turn the head. Drag to look freely and press **R** to face the route again.
4. Compare **Relief**, **Aerial** and **LiDAR** at the same position. Choose **Compare** or **C** and drag the divider. The bracket keys move it in steps. Press **C** again to close it. The laser sample covers part of the rim. Press **F** to compose a picture. **Save PNG** captures the view without the grid or controls. A picture taken within 4 m of a stop updates its aim, field of view and layer.
5. Return to **Plan** with **M**. **Save plan** or **K** writes `ridgeline.geojson`. **Open route** or **O** reopens it. The file keeps the original longitude and latitude pairs as a GeoJSON LineString. A foreign member named `bloodmagic_photo_plan` records the station and the camera settings at each stop. Pictures are separate files.

**Highest grade** or **V** centres the steepest uphill interval in this section. Grade is the height change divided by horizontal distance, expressed as a percentage. The profile uses a moving window of 100 m, shortened for a route under 100 m. On this terrain sample, the interval roughly 1.64 to 1.74 km from the start rises 59.7 m. The whole section is 3.57 km long. These are model readings along the supplied line.

On a phone, tap **Grade** below the profile to find the same climb. **Compare** stays beside the terrain layers on both **Plan** and **On foot**. Drag its white handle to reveal the other layer without moving the viewpoint. On the bundled plan, **Survey** opens Trail Survey at the current station.

While on foot, press **N** to toggle summit labels. Select a label to look at that summit. **L** changes the simulated light. **B** raises the viewpoint to 6 m and back. **J** reviews up to three recent frames. **Enter** saves the sheet as a PNG. The itinerary holds viewpoint settings only.

To try your own route, open one continuous GPX segment or GeoJSON line entirely inside this terrain sample. Use at most 16 MiB, 30,000 points and 60 km. The studio resamples heights from its terrain, keeps distinct segments separate and leaves the previous plan in place if it cannot load the new one. **Restore** reopens the bundled line. For other regions or multiple sections, use [Trail Survey](workspace.md#follow-a-trail).

Use this as a virtual study only. The images were acquired from above, on different dates. The surface, lighting and view from the ground cannot establish current conditions or a safe route.

### Use the walking camera in Blood

`bm_scale_motion.Footpath` takes local east, north and height in metres. Supply a parallel array of increasing stations starting at zero to preserve the distance scale of a geospatial line. The foot stays on the measured segment while a longer chord smooths the direction of view. `Stride` samples an eased walk at any elapsed time, including in reverse.

```blood
fn walking_eye(points:[bm_scale_motion.Place],seconds:f64) -> Option<bm_scale_motion.Perspective> {
    let path=bm_scale_motion.Footpath.open(points)?
    let leg=bm_scale_motion.Stride.between(0.0,path.length(),1.4)?
    path.eye(leg.at(seconds),1.68,12.0)
}
```

Call `path.pick(x,y,radius)` to find the nearest station in the map plane. At a crossing, pass the current station as the fourth argument to prefer the nearer visit. `Perspective.glide` interpolates the shortest turn, eye position, pitch and focal length between two free views. Resample the footpoint from the path for each frame when following ground.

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
4. Step in twice to unstack the roof and array. Look for **CAM-01** on the [plan](../web_threshold/?site=crater&focus=plan). Its mark lifts to its mounting height as the camera turns. [Separate the lens](../web_threshold/?site=crater&focus=lens&parts=1), then use **Map return** to return to the rim. Use **T** to try the same route with another placement.

The five extra files are requested only when you choose this site or open an edited copy bearing its sample control. Press **Escape** to cancel. A failed request leaves the previous drawing available.

## Look through a camera

Open [CAM-01 at the crater rim](../web_threshold/?site=crater&focus=lens&parts=1). Choose **Look through**, press **V**, or step closer once the assembly comes to rest. The parts draw together and the glass opens on the registered terrain. Use **Back to lens** to restore the assembly and its angle. **R** returns directly to the widest view.

The image is a simulation. The drawing supplies the mount position and direction. A pinhole projection uses the tilt and horizontal field of view. If either is missing the display marks the view as illustrative. Very wide or steep views are cropped. The readout gives the displayed angle and the bearing relative to true north.

| In the viewfinder | Result |
| --- | --- |
| Drag, arrow keys | Aim the instrument. |
| Wheel, + or − | Adjust the field of view. |
| 0 | Reset the active view. |
| 1, 2, 3 | Compare relief, registered imagery and LiDAR where available. |
| S | Show the axial terrain section. |
| C | Hold or release the current sightline. When the aim changes, swap the two measurements. |
| G | Save the lifted sightline as GeoJSON. |
| O | Open a saved sightline or aim at one GeoJSON point. |
| P | Project or retract sampled image rays in the lifted view. |
| T | Save the sampled range GeoTIFF after projection on a registered grid. |
| A | Open the crater example’s sightline in Map Atlas on the hosted site. |
| M | Lift out of the camera to inspect a ground contact. Drag to orbit, then use M again to return to the exact sightline. |
| Space | Play or pause a 22-second scan. Manual aim takes over immediately. |
| Page Down, > | If the ray touches terrain, follow it out of the lens. Take one more step to project the image. |
| Page Up, < | Retract the image, rejoin the camera and step back to the assembly. |
| Escape | Return to the camera, then the assembly. |
| V | Return to the lens. |

Try [the shelter sightline](../web_threshold/?site=crater&view=sightline&profile=1). The center ray from CAM-01 points at 079° true and 16.5° down. It first meets the terrain about 483 m away. Switch to [imagery](../web_threshold/?site=crater&view=sightline&layer=aerial) or [laser returns](../web_threshold/?site=crater&view=sightline&layer=lidar). The endpoints stay on the same coordinates. The two pale lines show the edges of the middle row of the image at the center range.

The range is the slant distance to the first crossing of the interpolated elevation grid. The profile spans horizontal metres. Building outlines, trees, points and optical distortions are outside the calculation. [Aim past the crop](../web_threshold/?site=crater&view=scope&pan=-65) to see where the available survey ends. A missing sample breaks the section. Only an actual crossing within the grid enables the lift. Use the result for visual inspection, with the resolution, date and accuracy of the source in mind.

At the [depot](../web_threshold/?view=scope&tilt=10), the rail lines and footprints are from OpenStreetMap. The range still describes the terrain alone. The [Seattle exercise](../web_threshold/?site=seattle&target=CAM-202&view=scope&tilt=12) uses vector footprints on a level plane. Switch between **Model** and **Wire** with **1** and **2**. Heights, facade grids and the shelter are illustrative. The studio omits the containing building from the solid view so you can see the neighbouring blocks. These are examples of projecting data, without a live feed or a surveyed visibility claim.

### Pick a crest

Tap the terrain in the viewfinder. The camera slews until the spot reaches the crosshair. A drag still turns the view. In **Sightline**, tap a second location. The observer stays in place so you can compare the measurements. Drag along the elevation profile to aim at a different distance on the same bearing. A cancelled pointer gesture restores the prior measurement. **Eye view** brings you down to the new direction. Press **0** there to restore the mount settings.

### Compare two crossings

In the [lifted view](../web_threshold/?site=crater&view=sightline&profile=1), choose **Hold line** or press **C**. Tap a second ridge or drag the profile. Choose **Swap** or press **C** again to alternate between the two rays. Opening another saved line from the same mount also holds the previous measurement. A cyan trace fades from the old crossing while the camera stays in view. The orange ray, profile and exports refer to the selected measurement throughout the move.

Choose **Release line** while looking at the held position to unpin it. **Reset** or **0** clears the pair and restores the viewing angle. Returning to the assembly also clears it. **Space** still starts a scan, and reduced motion switches directly between the two measurements.

### Share a camera review

With the sightline raised, choose **Review** or press **J**. The sheet pairs the selected direction with the held one, when available. Both originate at the same mount. Read the distance to the first terrain crossing for each aim. A blocked line reaches the surface before its intended mark. Each reading describes only one ray through the elevation model. Buildings, vegetation, weather and the rest of the field of view need separate checks.

Choose **Save PNG** or press **Enter** for `sightline-review.png`. **Escape** returns to the live view. **G** exports the selected sightline as GeoJSON so a teammate can reopen its geometry.

### Project an image onto terrain

Open the [lifted camera](../web_threshold/?site=crater&view=sightline), choose **Project pixels** or press **P**. A sample of the image forms in front of the simulated eye and unfolds along its rays. Each sample stops at the first crossing of the elevation surface. Its colour comes from the registered aerial image where available, or from the relief. **LiDAR** selects a separate layer of measured returns.

The longer image dimension has 161 samples. The other dimension follows the viewing angle. The grid includes the centre pixel even in portrait. Missing terrain cuts the ray short. The beam and two edge lines are construction guides. Buildings, trees, lens distortion and atmospheric effects are outside the model.

On an imported elevation grid or the crater example, choose **Range TIFF** once the rays settle. The output is a floating point analysis band named `sampled_slant_range`, in metres. It preserves the horizontal reference and affine transform of the cropped grid. A cell with multiple hits stores the shortest sampled range. A cell with no sample has no value. Empty cells include gaps between rays and do not establish visibility. Use a GIS raster viewer to inspect the result. The elevation importer rejects this analysis band.

### Check the crater export in a GIS

The range file inherits the supplied DEM’s EPSG 26910 tag and one-metre pixels. This survey specifies NAD83(2011) / UTM zone 10N, EPSG 6339, at coordinate epoch 2010.00. For a precise overlay, assign the project frame to a working copy of the grid. Keep its pixel coordinates. Interpret the exported longitude and latitude in WGS 84 (G2139), EPSG 9755, at that epoch. Use longitude first in GeoJSON. The horizontal conversion assumes zero ellipsoid height. The NAVD88 elevations stay in the feature properties.

Check [return 55,945](../web_map_studio/data/rim-utm.csv) first. The position −122.19008614090048°, 46.19023434104272° must land at E 562499.48, N 5115502.53. A generic WGS 84 transformation can move that point by more than one cell. With CAM-01 at its starting angle, the central sample lands near E 562955.70, N 5115593.65. Its slant range is 482.88 m. The `sampled_slant_range` band has no height datum because it stores distances.

### Carry the sightline into Map Atlas

At the [crater sightline](../web_threshold/?site=crater&view=sightline), choose **Open in Atlas**. Atlas opens in a second tab, fits the two observations, and measures the terrain between them. At the default aim it reports **463 m** across the ground track and **2,368.68 m** at B. Use the 1 m crater survey for this comparison. The coarser regional grid samples a different surface. The camera sits above the ground, so its saved elevation at A also differs from the terrain under the mount.

Open **Field points** to see the saved observations. This handoff works on the hosted crater example. Coordinates travel over a single-use same-origin file channel. The address contains the site and layer. Your local files stay in the originating tab.

For an offline copy or your own project, choose **Save GeoJSON**. The file holds the two WGS 84 point features and a line with the bearing, pitch, horizontal field of view, horizontal distance and slant range. Heights and their reference are properties on the points. To inspect the crater file manually, open [Atlas imagery](../web_map_studio/?mode=2&scene=rim), press **P** and choose **Import GeoJSON**. Select **A** next to CAM-01, press **P** again and select **B** next to CAM-01 ground. The notebook keeps the two observations. A separate copy of the original file preserves the line properties.

### Reopen a saved sightline

1. At [the crater](../web_threshold/?site=crater&view=sightline&profile=1), choose **Save GeoJSON**. Use **R** to return to the whole mountain.
2. Press **O** and reopen the file. Threshold finds the camera by its tag, flies through the lens and lifts above the original point of contact. With reduced motion it goes straight to the measured line. **M** takes you back to eye level.
3. In the viewfinder, drag to aim or use the arrow keys. Zoom with **+** or **−**. Use **M** again to lift and **G** to save another observation. Switch between the two files with **Open GeoJSON** or **O**.

Reopen the original plan and grid first for a local project. The file contains a measurement, without the survey pixels. Threshold verifies the camera position and height, the vertical reference and the first terrain crossing before moving. If a ridge or camera moved, the previous view stays in place. Older files use the lens's default field of view. A narrow display may crop the view. The selected relief, imagery or laser layer stays available when comparing lines in the viewfinder.

### Aim at a map point

After opening Atlas from the camera, keep point B selected. On the [crater grid](../web_map_studio/?mode=2&scene=rim), press **K**, or choose **Field points → Aim CAM-01**. You can also enter a position there or pin a different point on the map. A new tab opens above the line and follows it down into the viewfinder. The default point returns to the same 079° bearing, −16.5° pitch and 482.9 m slant range. **M** reverses the movement.

Only longitude and latitude travel to the camera. Threshold samples the elevation grid again. The point name, notes and any recorded height stay in Atlas. A nearer ridge can hide a mark. In that case the solid line ends where it meets terrain. A dashed line continues to the diamond at the requested point. The saved sightline always ends at the first crossing. Missing terrain breaks the profile.

For a file-based handoff, choose a camera in Threshold on a plan with an elevation survey. Press **O** to open a WGS 84 GeoJSON Point, a Point feature or a collection with exactly one Point feature. Both points and saved sightlines have a 16 KiB file limit. The same workflow works at the depot with SIM-01 and the local elevation grid. Angles beyond the supported tilt range and positions outside the grid leave the current view in place.

## Bring a survey

Add files one at a time with **O**. Each file stays local and can be at most 16 MiB. The plan supplies the site control. The survey files are separate inputs and remain outside the saved plan.

| Order | Input | What happens |
| --- | --- | --- |
| 1 | A calibrated `.blueprint.json` with a site control and a placement | The control gives a geographic position and the clockwise bearing of drawing +Y from true north. |
| 2 | Elevation GeoTIFF | An orthogonal, square window of up to 1,537 × 1,537 original cells is read around the control, limited to 30 km on its longer axis. Include valid heights there and declare metres or feet. |
| 3 | Optional RGB or RGBA GeoTIFF | Up to 6 megapixels. The image must cover the control. It is registered to terrain pixel centres. The relief shows through gaps. |
| 4 | Optional LAS or gzip LAS | Choose a matching projected grid with NAVD88 heights in metres and at most 320,000 records. The expanded file must fit 16 MiB. The reader omits noise, withheld returns and points outside the grid. |

The elevation reader accepts geographic WGS 84, Web Mercator and supported UTM grids. NAD83 without an explicit realization and epoch uses an approximate horizontal tie. The survey keeps its own vertical reference. The site control establishes the local ground zero. Replacing the terrain also clears the previous image and returns. If you add a city archive to the same plan, the route passes from relief to the neighbourhood at the third stop.

A [training drawing](../web_threshold/data/rim.blueprint.json) and the [sample layers](./field-survey.md#mount-st-helens-data) make a useful first test. The original [crater DEM](../web_map_studio/data/rim-elevation.tif) carries a generic EPSG 26910 tag. Threshold recognizes a byte-identical copy by its SHA-256 digest and applies the project declaration of NAD83(2011) / UTM 10N at epoch 2010.00, even after a rename. The stored raster tag stays intact. A different file in the same area does not inherit this declaration.

For a different survey with a documented NAD83(2011) UTM frame, pass the coordinate epoch in decimal years to `Studio.add_terrain` or use the native `--nad83-2011-epoch` option. Use the survey's coordinate epoch, which can differ from the acquisition year. This option applies to the terrain grid only and requires a compatible UTM code. Other NAD83 uploads retain an approximate tie in the browser.

To compare a saved observation with the original survey, save a line at the crater and run the following from the project root. The two station files should agree.

```sh
blood run threshold.main -- --query '?site=crater' --point sightline.geojson --sightline-csv > example.csv
blood run threshold.main -- --open docs/web_threshold/data/rim.blueprint.json \
  --terrain docs/web_map_studio/data/rim-elevation.tif --nad83-2011-epoch 2010.00 \
  --laser docs/web_map_studio/data/rim.las.gz --point sightline.geojson --sightline-csv > local.csv
cmp example.csv local.csv
```

### Rebuild the crater from separate files

Run this from the repository root. The ZIP includes the offline studio, [instructions](../web_threshold/data/field-kit.txt) and six ordinary files. No network connection is needed after extraction.

```sh
blood run bm_threshold_data.main -- --field-kit > mount-st-helens.zip
unzip mount-st-helens.zip -d rim
```

Open `rim/Threshold.html`. Use **O** once for each numbered file. The practice drawing starts with three levels and 20 placements. Its site control is intact, with automatic sample loading disabled. Add the elevation grid, the aerial GeoTIFF and the laser returns. The image is the decoded NAIP JPEG on the grid specified by its world file.

Open **05** to follow the 482.9 m line used in *Sightline*. Open **06** to compare the 101.8 m line. Both use CAM-01. Press **C** to swap between the measurements. Try **2** for registered imagery and **3** for the return cloud. For a shorter exercise, open the built-in [crater survey](../web_threshold/?site=crater) and load just the [far line](../web_threshold/data/rim-far.geojson) or the [near line](../web_threshold/data/rim-near.geojson).

Run the same import in native Blood. Change `05-rim-far` to `06-rim-near` for the second bearing. Append `--sightline-csv` to write the 128 profile samples to standard output.

```sh
blood run threshold.main -- --open rim/01-rim.blueprint.json \
  --terrain rim/02-rim-elevation.tif --image rim/03-rim-aerial.tif \
  --laser rim/04-rim.las.gz --point rim/05-rim-far.geojson
```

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
blood run threshold.main -- --film
blood run threshold.main -- --query '?focus=detail&target=A-01'
blood run threshold.main -- --open docs/web_threshold/data/pier.blueprint.json --tiles docs/web_map_studio/data/streets/seattle.pmtiles
blood run threshold.main -- --query '?site=crater&focus=lidar'
blood run threshold.main -- --query '?site=crater&focus=lens' --point target.geojson
blood run threshold.main -- --query '?site=crater' --point sightline.geojson --sightline-csv > reopened.csv
blood run threshold.main -- --open plan.blueprint.json --terrain surface.tif --image ortho.tif --laser points.las
blood run bm_wasm_build.main -- threshold_surface atlas_entry
blood run bm_threshold_data.main -- --portable crater > threshold.html

blood build threshold.main --release --opt 3 -o /tmp/threshold
/tmp/threshold --film --at 50 --png --width 1920 --height 1080 > optical-study.png
/tmp/threshold --film --query '?site=crater' --at 72 --png --width 1920 --height 1080 > sightline.png
/tmp/threshold --tour --profile --fps 20 --count 881 --width 1280 --height 720 > tour.csv
```

Open `threshold.html` directly in a browser. This copy embeds all four public sites, the current WASM build, fonts, three scores, file notices and the shared loader. The drawing editor and links to the original records require the hosted pages. Use **Save plan** to take an edited copy with you. The optional starting point is `canyon`, `seattle`, `st-croix`, `crater`, `hike`, `film` or `sightline`. The last two start directly in the Grand Canyon and Mount St. Helens films.

`--film --frames` writes deterministic RGBA8 frames to standard output. `--score` writes the original score as a 24-bit stereo WAV. The player decodes the selected 16-bit FLAC ([South Rim](../web_threshold/data/south-rim.flac), [Snowline](../web_threshold/data/snowline.flac) or [High Country](../web_threshold/data/high-country.flac)) with `bm_audio_io` in short blocks. Playback follows the 48 kHz device clock. When the shared loader provides an audio thread, `bm_threshold.ScoreQueue` holds up to one second of decoded stereo ahead of the picture in a 256 KiB ring. It discards the queue on pause and seek. The standard block mixer also works if the audio thread cannot start. If a device or music file is unavailable, the film continues silently. `--tour` uses the interactive camera. For a shorter study try `--study door` or `--study camera`. Use `--study hike` for Ridgeline and `--study hike --score` for its music. The scripted film uses full terrain sampling. During interactive travel, larger windows can shade the relief and the moving aperture at half the linear resolution. The application redraws the stopped view at full detail.

## Record an interactive take

Use `--keys` to reproduce an interaction on the native surface. Write the time in seconds and the key name, in order. `Space` is the space bar. Events at the same time keep their order. Replay is confined to the studio. This example separates CAM-01, enters its viewfinder, traces the section, rises above the terrain, compares imagery with LiDAR and returns to the rim.

```sh
blood run threshold.main -- --frames --width 1600 --height 900 --fps 60 --count 1860 \
  --query '?site=crater&level=lens' \
  --keys '0.5:x,2.5:v,7.4:s,8.85:m,11.7:2,14:3,16.25:s,16.8:m,19.6:1,21.4:v,25:r' > sightline.rgba
```

For a single frame substitute `--png --at 13` for `--frames` and write to a PNG. The recorder advances every preceding input and frame at the requested rate. Use `--profile` to inspect draw time, allocations, buffer copies, peak resident memory and frame checksums in CSV.

[Scale Motion](../api/bm_scale_motion.html) exposes `KeySequence.read` and `take` to drive other surfaces. For a measurement, use `Perspective.frame` to project east, north and up in metres. `Projector.ray` reverses a screen coordinate and `segment` clips a line crossing the eye plane. Given a ground range along the optical axis, `Perspective.inspect` produces a reversible `Inspection` between the eye and a view of both ends.

For an application, put a [Flight](../api/bm_scale_motion.html) beside the view state. Save the camera on the first inward step. Call `step` for input and `sample` once per frame, then project from the saved camera using the returned fractional position. At zero, restore the bookmark. Use `clear` on direct manipulation and `hidden` when the host suspends the window. Use `Projector.follow` to move between two perspective views around a common world point. Use `View.follow` to keep a feature on a straight screen path through a turn, even when its projected floor turns edge-on. The [Threshold API](../api/bm_threshold.html) adds a nine-stop survey and an absolute film clock.
