# Schematic drawings

[Open Schematic Studio](../web_schematic_studio/) to inspect a moving assembly. [Try the iris](../web_schematic_studio/?mode=2&style=xray&az=44&el=19&spread=.55&part=3) to see how the same mechanism reads in several projections. [Follow Cassini](../web_schematic_studio/?mode=3) to work with a trajectory.

## Measure a moving part

[Open a measured example](../web_schematic_studio/?mode=0&part=13&pin=189287,0.04160122,0.62047461&pin=130411,0.24735525,0.30296949&time=6.25) with a pin on the chassis and a pin on the instrument turret. Drag the time slider back to 2 seconds, then forward to see the distance change.

1. In **Perseverance**, choose **Deployment**. Drag the time slider to unfold the arm. Choose **Robotic arm** from the part list or select it on the drawing.
2. Turn on the **ruler** with **M**. Pick a point on the tool and a second point on the chassis. The orange line gives the straight-line distance in 3D. A third pick starts a new pair.
3. Scrub again. Each mark keeps its triangle and its position within that triangle. A change in camera angle leaves the distance unchanged. A change in pose can change it.
4. Press **M** again to leave the ruler. Choose **Isolate** to fit a single part. Press **C** to cut it and choose **X**, **Y** or **Z**. Move the plane into the part. The small views show the plane where it crosses their axes.
5. Choose **Export** and **Section lines** for an editable vector drawing.

Drag to turn. Shift-drag or middle-drag to pan. Pinch or scroll to zoom. Select a small projection to use its camera. On narrow screens the drawing takes priority over the secondary views. **Fit** recenters without changing your angle.

The ruler picks the nearest visible triangle, including in X-ray and point views. Use a section or isolate a part to reach a surface behind another one. Once placed, pins stay attached even when the camera moves behind the part. Isolating removes pins on other parts. While the canvas has focus, move the ruler cursor with the arrow keys, hold Shift for larger steps and press Enter to place a point.

## Read the dimensions

All distances describe the **displayed model pose**. The front, side and plan dimensions are projected extents. The figures on a portrait sheet cover the X, Y and Z extents before sectioning. Set **Separate** to zero for the assembled pose. Separation is a drawing aid and changes positions, extents and measurements. Treat these drawings as visual studies. Use original engineering data for tolerances or fabrication.

**Ink** finds creases and silhouettes. **X-ray** accumulates the projected surfaces of the mesh. Its brightness depends on geometry and view angle. **Points** distributes marks by triangle area and carries them with the moving surface. **Type** replaces shading with a grid of glyphs. **Relief** traces equal intervals of a model coordinate. The legend identifies the axis and interval. A section sets the preferred contour axis.

The camera uses parallel projection. The viewer looks from +Z for Front, +X for Side and +Y for Plan. The cut removes the camera-facing side of the selected plane. Turning to look from the other side reverses which half is removed. The section line shows triangle intersections. Hollow or open geometry can produce open paths.

## Open your own geometry

Choose **Open** or press **O**. Set the source units and up axis **before** choosing the file. A worker parses the file on this device. No model file is uploaded. The studio keeps one local model in memory. Choose **Return to local model** after visiting another drawing. Reloading the page clears the import.

- **Wavefront OBJ** reads positions and faces, including relative indices and simple concave polygons. Object and group names become selectable parts. Faces can have 3 to 512 vertices. Triangulate warped or self-intersecting faces first. Texture, normal and material references are ignored.
- **STL** supports binary triangles and ASCII solids. Use named ASCII solids or an OBJ with groups to distinguish parts. Binary STL opens as one body.
- **Coordinates** use X right and Y up in the front view. A Z-up source maps to `(x, z, -y)`. The importer subtracts the center of the used bounds before conversion to 32-bit coordinates. Measurements and sections use this local frame. Units label one source coordinate unit. Choose millimetres, centimetres, metres, kilometres or inches.
- **Limits** are 24 MiB, 500,000 triangles, 1.5 million vertices including duplicates at part boundaries and 96 nonempty groups. Use finite coordinates within ±10¹². A text line may use up to 128 KiB. Split large assemblies or export a simplified triangulated copy.

For a small test, save this as `wedge.obj`, choose **Millimetres** and **Y**, then open it. Cut along X at the midpoint to see a triangular profile.

```text
o Wedge
v 0 0 0
v 60 0 0
v 0 40 0
v 0 0 30
f 1 3 2
f 1 2 4
f 1 4 3
f 2 3 4
```

### Try two public models

**Bennu.** Download the [Bennu radar shape bundle](https://sbn.psi.edu/pds/resource/bennushape.html) from Nolan and colleagues, NASA Planetary Data System, version 1.1. Extract `data/101955bennu.tab`. This particular table already contains Wavefront vertex and face records. Give a copy the name `Bennu.obj`. Choose **Kilometres**, **Z**, then **Relief** and the ivory palette. The neighboring `101955bennu.xml` describes the units and spin axis. The 2,692 triangles represent a radar shape model.

**Voyager.** Extract `bus.stl` from [NASA’s Voyager model](https://science.nasa.gov/3d-resources/voyager/). Use **Millimetres** and **Z** to examine the print model, then choose **Section** in the motion menu and play. STL carries no unit declaration. The reading is the size of the printable part with the chosen units.

## Read the orbital drawing

[Grand Finale](../web_schematic_studio/?mode=3) opens at the twelfth of 22 descending passages through Saturn’s equatorial plane inside the D ring. The [mission orbit guide](https://science.nasa.gov/mission/cassini/grand-finale/grand-finale-orbit-guide/) gives the context for the passes.

Choose **Full path** for the orbit family, **Saturn** for the planet and rings, or **Gap** to center on the crossing. Drag across the graph or click a path to select a moment. **Go to crossing** places the playhead at the selected pass and sets the slider to an interval from one hour before to one hour after the crossing. **All passes** returns to the complete time range.

Range is distance from Saturn’s center in kilometres. Speed is relative to Saturn in kilometres per second. Latitude is planetocentric. The chart tracks the closest pass in time. Times are **TDB** (Barycentric Dynamical Time). Convert time scales and account for light travel before comparing these times with UTC or Earth-received events.

## Turn a dial

Choose **Instruments** or press **D** in the [iris](../web_schematic_studio/?mode=2&instruments=1&time=4&style=xray) or [orbit](../web_schematic_studio/?mode=3&pass=12&instruments=1&action=approach) view. **Quiet** switches to a plain scale. Focus the dial and use the arrow keys for one step or Shift with an arrow for ten steps.

- The iris dial changes the opening from 4 to 40 mm in 0.1 mm steps. The curve plots relative open area. Full aperture is the reference for the stop buttons. Each stop down halves the area.
- In orbit, pick one of the 22 bars to select a crossing. The bars compare crossing radius. The dial moves one second at a time over the hour before and the hour after the crossing. Drag the speed trace to move the same clock. **Center** returns to the nearest crossing if you have traveled outside the window.

[Try the shared controls](../storybook/?story=bm_light_controls) or [inspect the radio recording of the first dive](../web_umbra_studio/?source=cassini&still=1). The recording has its own elapsed time. Its playback position does not set the orbit clock.

## Export and share

Open **Export** with **P**. The drawing pauses while you choose an output.

- **Current view** writes the canvas as a PNG with a 3,840-pixel long edge. It preserves the framing and label settings.
- **Portrait sheet** fits the subject into a 3,360 × 4,800 PNG with linked views, dimensions, credits and part details or a table of crossings. It uses the current pose and camera angles.
- **Motion clip** renders an H.264 MP4 on this device. Choose a motion, framing and duration. You can cancel and keep the original view.
- **Section lines** requires an active cut that intersects the mesh. The SVG contains a `contours` group with one subgroup per intersected part. Path coordinates use the model units along the labeled axes. The parent transform scales them onto the sheet and reverses SVG’s vertical direction. The outer dimensions describe the cut itself. Coincident edges can appear twice at a tangency.
- **Crossings** writes all 22 estimated states to CSV. The time column is a TDB calendar value rounded to the nearest second. The coordinates use the Saturn frame described below.
- **Copy view link** reopens a bundled subject with the current time, camera, palette and other view settings, including surface pins. Local models have no share link. Exported drawings can contain local filenames, part labels and geometry. Review them before sharing.

## Make a motion study

Open [the exploded iris](../web_schematic_studio/?mode=2&style=xray&part=3&az=-24&el=26&time=6.3). Choose **Export**, **Motion clip**, **Assembly study**, **Landscape** and **8 seconds**. The clip makes a full turn, changes elevation, moves the aperture and eases the parts apart and back. Try it with a grouped OBJ too. **Turntable** holds the current pose. **Aperture**, **Separation** and **Section** travel out and back. **Deployment** plays the complete rover animation once.

In the orbital drawing, **Ring passage** follows the nearest crossing with a moving camera. Its time window depends on the framing. Use **Crossing** for the full two-hour window or **All passes** for the entire trajectory.

Choose landscape (1920 × 1080), portrait (1080 × 1920) or square (1080 × 1080) and a 4, 8, 12 or 24 second duration. The drawing refits to the selected aspect ratio. The active palette, style, zoom and ruler pins carry through. Hide labels with **H** to omit the timing strip as well. Turn off the linked views with **V** for a single subject.

The studio samples every frame at 30 fps and writes silent video. Rendering time depends on the model and hardware. Keep the tab open. This option requires a secure context such as HTTPS or localhost and a [WebCodecs H.264 encoder](https://www.w3.org/TR/webcodecs-avc-codec-registration/). The [Blood MP4 writer](../api/bm_mp4_isobmff.html) runs in a separate module loaded for video export. It puts the sample tables before the video data so players can start without reading the whole file.

## Keyboard reference

| Key | Action |
| --- | --- |
| 1 to 4 | Rover, Cassini assembly, iris or orbit |
| Space | Play or pause the chosen motion |
| Arrows | Turn the view or move the active ruler cursor |
| + and − | Zoom in and out |
| F or R | Fit the view or reset the drawing |
| V or H | Toggle linked views or drawing labels |
| I or C | Isolate a part or toggle the section plane |
| D | Toggle instruments for the orbit or iris |
| M | Start or end a measurement |
| Escape | Close a dialog, end measurement or clear selection |
| O or P | Open a file or export |
| ? | Open help |

Playback begins on request. Reduced motion snaps directly to chosen projections. WebGL 2 draws the assemblies when available. The software renderer uses the same geometry and data with a smaller raster budget. [Try software rendering](../web_schematic_studio/?renderer=software) to compare. The orbital drawing uses a 2D canvas.

## Data and limits of interpretation

**A.01 • Perseverance.** The [NASA / Jet Propulsion Laboratory model](https://science.nasa.gov/3d-resources/mars-2020-perseverance-rover/) supplies the geometry and animation. The studio groups the mesh into 24 parts, samples the source motion at 24 frames per second and keeps separate vertex changes for the deforming cable. The slider shows model animation time. Part names, grouping and separation vectors are editorial aids.

**A.02 • Cassini-Huygens.** This is an adaptation of [NASA / Brian E. Kumanchik’s model](https://science.nasa.gov/3d-resources/cassini-huygens-a/). The studio separates connected shells into nine groups for inspection. This assembly includes the Huygens probe. The 2017 orbital drawing follows Cassini alone.

**A.03 • Iris No. 12.** This original optical study uses twelve pivoting blades and a 4–40 mm aperture measured between opposite flats. The surrounding mechanism illustrates the movement. No manufacturing clearances or tolerances are specified.

**A.04 • Grand Finale.** [NASA / JPL Horizons](https://ssd-api.jpl.nasa.gov/doc/horizons.html) supplies geometric position and velocity for Cassini (−82) relative to Saturn’s center (500@699) in the ICRF frame. The bundled table contains 21,088 ten-minute samples from 22 April 2017 at 00:00 to 15 September 2017 at 10:30 TDB. It stops at the last sample before the [end-of-mission event](https://science.nasa.gov/mission/cassini/grand-finale/cassini-end-of-mission-timeline/). The drawing uses cubic Hermite interpolation between samples. Crossing times come from solving for a descending zero of the equatorial height inside the inner D-ring radius. These are derived estimates for exploration.

The studio fixes Saturn’s pole at 1 July 2017 TDB using [NAIF planetary constants](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc). X follows the ascending node of Saturn’s equator on the ICRF equator. Y points north along the pole. Z is X cross Y. This right-handed frame stays fixed while the spacecraft moves. The spheroid uses equatorial and polar radii of 60,268 and 54,364 km. The drawing simplifies the [D, C, B and A rings](https://nssdc.gsfc.nasa.gov/planetary/factsheet/satringfact.html) into circular bands.

The adapted educational models retain geometry and motion only. NASA and JPL do not endorse BloodMagic. See [NASA’s media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) before reusing the source assets.

## Use the geometry in Blood

The [bm_schematic reference](../api/bm_schematic.html) covers the native functions shared by the browser and other Blood programs. A vertex holds three position components and a positive part ID, all packed as `f32`. Each triangle has three zero-based `u32` indices and belongs to one part.

```blood
// Cut a three-vertex face at x = 1.
let face: [f32; 12] = [
    0.0, 0.0, 0.0, 1.0,
    2.0, 0.0, 0.0, 1.0,
    2.0, 4.0, 0.0, 1.0,
]
let ids = [0u32, 1u32, 2u32]
let ends = [0.0f32; 8]
let segments = bm_schematic.section(
    face, ids, 0u32, 1.0f32, mut ends
)
```

The result is one segment from (1, 0, 0) to (1, 2, 0), in either endpoint order. The final component of each endpoint is part ID 1. Allocate eight floats per input triangle. A valid empty cut returns `Some(0)`. Invalid topology or insufficient space returns `None`.

Use `pick` and `Anchor.locate` to keep a pin attached while vertices move. Keep the triangle order stable. `scatter` and `place` use the same principle for a field of surface marks. `leaders` spaces callouts in projected order. `Raster.draw` takes already projected vertices and returns a software visibility buffer. `interpolate` evaluates one component of a position and velocity pair.

## Rebuild the examples

The public studio uses checked-in, compressed data. No API credentials or browser-side data service is required. From the repository root, run the geometry build and focused checks with Blood 0.0.19 and Node 24.

```sh
./scripts/build_schematic_wasm.sh
blood test bm_schematic bm_mp4_isobmff --timeout 180
node --test scripts/check_schematic_studio.mjs
```

To rebuild the model data, download the original GLB from each linked NASA model page. Save the files as `mars-2020-perseverance-rover.glb` and `cassini-huygens-a.glb` in a directory outside the repository. The builder verifies their SHA-256 digests before processing. Set `MODELS` to the directory you used. Install the optional build tools in a separate temporary directory.

```sh
TOOLS=$(mktemp -d)
npm install --prefix "$TOOLS" --no-audit --no-fund @gltf-transform/core@4.2.1 @gltf-transform/extensions@4.2.1 draco3d@1.5.9 gl-matrix@3.4.4
NODE_PATH="$TOOLS/node_modules" node scripts/build_schematic_models.cjs "$MODELS"
```

The model builder strips textures, quantizes coordinates, groups faces and writes the gzip-compressed `BMS1` files. The trajectory builder makes one request to Horizons. Run `node scripts/build_schematic_orbit.mjs` to fetch and rebuild, or pass a saved JSON response as the first argument to reproduce an earlier result offline. The binary contains little-endian signed 32-bit integers for XYZ in thousandths of a kilometre followed by velocity in units of 10⁻⁷ km/s, compressed with gzip. The studio checks the sample count and crossing count before display.

With Playwright Core and Chrome available, serve `docs` over HTTP and run `node scripts/check_schematic_browser.cjs http://127.0.0.1:8769/`. The browser checks also exercise imports, exports and the Storybook preview.
