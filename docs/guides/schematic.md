# Schematic drawings

[Open Schematic Studio](../web_schematic_studio/) to inspect a moving assembly. [Try the iris](../web_schematic_studio/?mode=2&style=xray&az=44&el=19&spread=.55&part=3) to see how the same mechanism reads in several projections. [Follow Cassini](../web_schematic_studio/?mode=3) to work with a trajectory.

Choose **Play tour** for a guided study. Use Space to pause, the left and right arrows to step, and Escape to restore your drawing. The rover, Cassini, iris and orbit each have six stops. On a small screen, open **Tools** for their drawing controls. The plotter and fusion studies put the controls directly below the drawing.

[Measure the arm](../web_schematic_studio/?mode=0&tour=1) · [Take Cassini apart](../web_schematic_studio/?mode=1&tour=1) · [Follow the blades](../web_schematic_studio/?mode=2&tour=1) · [Cross the ring plane](../web_schematic_studio/?mode=3&tour=1)

## Compare fusion designs

[Watch the 32-second power-up](../web_schematic_studio/?mode=fusion&startup=1&data=1&tour=1) · [Inspect all three at the peak](../web_schematic_studio/?mode=fusion&startup=1&data=1&phase=0.75&run=0)

The tour spends eight seconds with each design, then runs all three together. Watch the field fill each winding, the two pulser banks converge and four sections of the stellarator light in turn. The narrow strip unfolds every coil or module, including those hidden behind the cutaway. The camera and trails depend on the current phase, so reversing or scrubbing produces the same drawing as playing forward.

- **Power up** or **G** starts a single pass. It holds the last frame. Press **Space** to replay, or choose **Cycle** to return to the previous cycle phase.
- **K** pauses at the peak, 75% of the way through the illustrated start. A shared peak makes the drawings easy to compare. Its timing says nothing about the time to start a real device or whether it achieves ignition.
- **Q data** or **Q** switches between moving instruments and design values. Choose **Play tour** from the data view to watch all three starts and finish on the comparison table. Escape restores the exact drawing you left. Choose **Export** and **CSV** in the data view for a source URL on each row. Close the data view to export the illustrative traces.

### Read the gain figures

**Q is a ratio. Check the input before comparing two numbers.** These figures describe goals or operating points in published models. They stay fixed when you scrub. None measures electricity delivered to the grid.

| Reference | Q shown | What goes into the ratio |
| --- | --- | --- |
| [ITER](https://www.iter.org/faqs) | ≥ 10, plasma goal | 500 MW of fusion power divided by 50 MW of external plasma heating. The [nominal inductive scenario](https://www.iter.org/sites/default/files/education/L06_Tsunematsu.pdf#page=19) gives the magnetic field, current, radii and burn duration. |
| [Pacific Fusion demonstration system](https://www.pacificfusion.com/technology/demonstration-system) | > 1, facility goal | Fusion yield divided by [energy initially stored in the machine](https://www.pacificfusion.com/resources/validating-the-next-building-block-toward-affordable-fusion-power). The 100+ MJ and 80 MJ design figures imply 1.25+ per shot. The [drive current](https://www.pacificfusion.com/resources/clarity-and-transparency-on-the-path-to-fusion-energy) is for the full system. The pulse duration and peak power describe one [complete module](https://www.pacificfusion.com/technology/pulser-fusion). |
| [Stellaris, Lion et al., Table 5](https://publikationen.bibliothek.kit.edu/1000179851/172386752#page=10) | A → ∞ and B = 182, modeled plasma gain | Both points give 2700 MW of fusion power. In A the model needs zero external heating during steady burn. The infinity symbol describes that denominator. Start-up still needs power. B uses 14.77 MW of auxiliary heating and exceeds the nominal Sudo density limit. The table reports 182 directly. |

Read paired Stellaris figures in **A, then B** order. The Sudo ratio compares volume-averaged electron density with an empirical density limit. Beta compares plasma pressure with magnetic pressure. The CSV uses seven columns, `machine`, `basis`, `gain`, `input_boundary`, `metric`, `display_value` and `source`. Display values include units and preserve the published precision.

### Explore the drawings

[Open the three drawings](../web_schematic_studio/?mode=fusion) or [play the guided comparison](../web_schematic_studio/?mode=fusion&tour=1). Drag across any machine to rotate all three. Scrub the traces to stop them at the same fraction of the animation. Select a drawing to inspect it, or choose a miniature to go straight to a component.

| Study | Try this | What to watch |
| --- | --- | --- |
| [Tokamak](../web_schematic_studio/?mode=tokamak&phase=0.42&focus=6&run=0) | Press Space, open **Solenoid**, then **Field line**. | A current in the plasma and the external coils give the field its twist. The central solenoid helps drive that current. |
| [Pacific Fusion](../web_schematic_studio/?mode=pacific&member=54&focus=3&phase=0.52&spread=0.85&run=0) | Choose **Pulser banks** and pick a module. Follow **Pulse tubes** to **Compression**. | Many paths converge on one target. Scrub slowly from transit to compression. |
| [Stellaris](../web_schematic_studio/?mode=stellaris&phase=0.34&focus=5&run=0) | Choose **Live section**, scrub a quarter turn, then open **Shaped coil**. | In a stellarator, shaped external coils supply the twist. The section plane follows the ring through a bean, a crescent and an oval. |

Each trace has its own scale. The first two animations follow illustrative pulses. The third scans a steady field in space. One trip around its ring passes through four field periods. Shared phase lets you compare the geometry and sequence of events. It has no physical time, power or performance interpretation.

The drawings use original parametric geometry. [ITER's magnets](https://www.iter.org/machine/magnets) are the reference for the 18 D-shaped toroidal field coils, six poloidal field coils and central solenoid. [Pacific Fusion's system illustration](https://www.pacificfusion.com/technology/pulser-fusion) shows 156 modules feeding the central chamber. The drawing groups them into two banks of three tiers with 26 positions each. [Proxima Fusion's Stellaris](https://www.proximafusion.com/program/stellaris) and the [published design study](https://publikationen.bibliothek.kit.edu/1000179851/172386752) give the four periods, 48 coils and changing section. The precise paths, internal details, spacing, timing and intensity are illustrative. Use the studies to teach the concepts, never for measurements or engineering calculations.

### Inspect and share a part

- Press **6** for the comparison or **7**, **8**, **9** for the tokamak, Pacific Fusion or Stellaris. Use the arrow keys to turn the view, or drag and pinch. **C** opens the cutaway and **E** separates the layers.
- Choose a part on the machine or one of the six diagrams. In the first diagram, select a coil or a position in either bank. **Previous** and **Next** step through members when the drawing shows a member number. Otherwise they step through details. The bracket keys do the same. **Done** closes the enlarged diagram.
- Press **Space** to pause or play. Use **,** and **.** to step, **S** to change speed, **B** to reverse, **L** for paper and **H** to toggle leaders. **Escape** backs out of an inspection. Reduced motion starts still and skips camera transitions.
- Choose **Export** to copy the stopped view, save a drawing or portrait sheet, export an animation as MP4, or get the traces as CSV. Each trace export has 240 samples per machine. The view link keeps the phase, angle, cutaway, separation and selection.

A link can start with `?mode=fusion` or set `machine=tokamak`, `machine=pacific` or `machine=stellaris`. Add `focus=1` through `6` and a one-based `member` for a particular component. The parameters `phase`, `cut`, `spread` and `zoom` run from zero to one. Use degrees for `az` and `el`. Add `run=0` to open paused, or `tour=1` for the guided view.

## Drive a mechanism

[Start at the harmonic plotter](../web_schematic_studio/?mode=machines), [open the twelve mechanisms](../web_schematic_studio/?mode=machines&plate=index) or [take the tour](../web_schematic_studio/?mode=machines&tour=1). Drag the marker to drive a part by hand. The instrument, movement and numerical reading sample the same pose. Watch the [Geneva drive](../web_schematic_studio/?mode=machines&plate=8&trace=1) dwell between steps, or follow the [transfer arm](../web_schematic_studio/?mode=machines&plate=11&trace=1) from one socket to the next.

**5** returns to the plotter. **I** opens the index or returns to the plotter. Use **Z** to follow the working point and **V** for its trace. On the plotter, choose a feed to see how one axis contributes to the pen path. The plotter CSV records both coordinates in millimetres. A mechanism CSV records the drive, reading and unit.

## Measure a moving part

[Open a measured example](../web_schematic_studio/?mode=0&part=13&pin=189287,0.04160122,0.62047461&pin=130411,0.24735525,0.30296949&time=6.25) with a pin on the chassis and a pin on the instrument turret. Drag the time slider back to 2 seconds, then forward to see the distance change.

1. In **Perseverance**, use the motion button beside **Play** to choose **Deployment**. Drag the time slider to unfold the arm. Choose **Robotic arm** from **All 24 parts** or select it on the drawing.
2. Turn on the **ruler** with **M**. Pick a point on the tool and a second point on the chassis. The orange line gives the straight-line distance in 3D. A third pick starts a new pair.
3. Scrub again. Each mark keeps its triangle and its position within that triangle. A change in camera angle leaves the distance unchanged. A change in pose can change it. Drag the **A–B** graph to revisit a frame or choose **Export → Pin distances** to write the trace as CSV.
4. Press **M** again to leave the ruler. Choose **Isolate** to fit a single part. Press **C** to cut it and choose **X**, **Y** or **Z**. Move the plane into the part. The small views show the plane where it crosses their axes.
5. Choose **Export** and **Section lines** for an editable vector drawing.

Drag to turn. Shift-drag to pan. A middle drag also pans in the browser. Pinch or scroll to zoom. Select a small projection to use its camera. The value beside its label is the projected width. On narrow screens the drawing takes priority over the secondary views. **Fit** recenters without changing your angle.

The ruler picks the nearest visible triangle, including in X-ray and point views. Use a section or isolate a part to reach a surface behind another one. Once placed, pins stay attached even when the camera moves behind the part. Isolating removes pins on other parts. While the canvas has focus, move the ruler cursor with the arrow keys, hold Shift for larger steps and press Enter to place a point.

## Read the dimensions

The pin table has one row per recorded model frame, or one row for a static model. Each row gives the frame number, time in seconds, separation fraction, both 3D endpoints and their straight-line distance. Coordinates use the same local origin and units as the drawing. The graph’s extrema are the smallest and largest sampled values. A point between frames can have a different value.

All distances describe the **displayed model pose**. The front, side and plan dimensions are projected extents. The figures on a portrait sheet cover the X, Y and Z extents before sectioning. Set **Separate** to zero for the assembled pose. Separation is a drawing aid and changes positions, extents and measurements. Treat these drawings as visual studies. Use original engineering data for tolerances or fabrication.

**Ink** finds creases and silhouettes. **X-ray** accumulates the projected surfaces of the mesh. Its brightness depends on geometry and view angle. **Points** distributes marks by triangle area and carries them with the moving surface. **Type** replaces shading with a grid of glyphs. **Relief** traces equal intervals of a model coordinate. The legend identifies the axis and interval. A section sets the preferred contour axis.

The camera uses parallel projection. The viewer looks from +Z for Front, +X for Side and +Y for Plan. The cut removes the camera-facing side of the selected plane. Turning to look from the other side reverses which half is removed. The section line shows triangle intersections. Hollow or open geometry can produce open paths.

## Open your own geometry

Choose **Open** or press **O**. Set the source units and up axis **before** choosing the file. Blood parses the file in memory on this device. No model file is uploaded. The studio keeps one local model in memory. Choose **Return to local model** after visiting another drawing. Reloading the page clears the import. A drawing or print sheet can show your file’s name. Check it before sharing.

- **Wavefront OBJ** reads positions and faces, including relative indices and simple concave polygons. Object and group names become selectable parts. Faces can have 3 to 512 vertices. Triangulate warped or self-intersecting faces first. Texture, normal and material references are ignored.
- **STL** supports binary triangles and ASCII solids. Use named ASCII solids or an OBJ with groups to distinguish parts. Binary STL opens as one body.
- **Coordinates** use X right and Y up in the front view. A Z-up source maps to `(x, z, -y)`. The importer subtracts the center of the used bounds before conversion to 32-bit coordinates. Measurements and sections use this local frame. Units label one source coordinate unit. Choose millimetres, centimetres, metres, kilometres or inches.
- **Limits** are 24 MiB, 500,000 triangles, 1.5 million vertices including duplicates at part boundaries and 96 nonempty groups. Use finite coordinates within ±10¹². A text line may use up to 128 KiB. Split large assemblies or export a simplified triangulated copy.

For a small test, save this as `wedge.obj`, choose **mm** and **Y**, then open it. Cut along X at the midpoint to see a triangular profile.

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

**Bennu.** Download the [Bennu radar shape bundle](https://sbn.psi.edu/pds/resource/bennushape.html) from Nolan and colleagues, NASA Planetary Data System, version 1.1. Extract `data/101955bennu.tab`. This particular table already contains Wavefront vertex and face records. Give a copy the name `Bennu.obj`. Choose **km** and **Z**. Open the file, then choose **Relief** and **Vellum**. The neighboring `101955bennu.xml` describes the units and spin axis. The 2,692 triangles represent a radar shape model.

**Voyager.** Extract `bus.stl` from [NASA’s Voyager model](https://science.nasa.gov/3d-resources/voyager/). Use **mm** and **Z** to examine the print model, then choose **Section** in the motion menu and play. STL carries no unit declaration. The reading is the size of the printable part with the chosen units.

## Read the orbital drawing

[Grand Finale](../web_schematic_studio/?mode=3) opens at the twelfth of 22 descending passages through Saturn’s equatorial plane inside the D ring. The [mission orbit guide](https://science.nasa.gov/mission/cassini/grand-finale/grand-finale-orbit-guide/) gives the context for the passes.

Choose **Full path** for the orbit family, **Saturn** for the planet and rings, or **Gap** to center on the crossing. Drag across the graph or click a path to select a moment. **Go to crossing** places the playhead at the selected pass and sets the slider to an interval from one hour before to one hour after the crossing. **All passes** returns to the complete time range.

Range is distance from Saturn’s center in kilometres. Speed is relative to Saturn in kilometres per second. Latitude is planetocentric. The chart tracks the closest pass in time. Times are **TDB** (Barycentric Dynamical Time). Convert time scales and account for light travel before comparing these times with UTC or Earth-received events.

## Turn a dial

The inspector shows a dial in the [iris](../web_schematic_studio/?mode=2&instruments=1&time=4&style=xray) or [orbit](../web_schematic_studio/?mode=3&pass=12&instruments=1&action=approach) view. **Quiet** switches to a plain scale. **Dial** or **D** brings the instrument back. Tab to the dial and use the arrow keys for one step or Shift with an arrow for ten steps. Page Up and Page Down change the opening by a millimetre or the clock by a minute. Home and End move to the limits.

- The iris dial changes the opening from 4 to 40 mm in 0.1 mm steps. The curve plots relative open area. Full aperture is the reference for the stop buttons. Each stop down halves the area.
- In orbit, pick one of the 22 bars to select a crossing. The bars compare crossing radius. The rail has one tab stop. Use the arrow keys to move between passes, or Home and End to reach the first and last. The dial moves one second at a time over the hour before and the hour after the crossing. Drag the speed trace to move the same clock. **Go to crossing** returns to the nearest crossing if you have traveled outside the window.

[Try the shared controls](../storybook/?story=bm_light_controls) or [inspect the radio recording of the first dive](../web_umbra_studio/?source=cassini&still=1). The recording has its own elapsed time. Its playback position does not set the orbit clock.

## Export and share

Open **Export** with **P**. The drawing pauses while you choose an output.

- **Current view** writes the canvas as a PNG with a 3,840-pixel long edge. It preserves the framing and label settings.
- **Portrait sheet** fits the subject into a 3,360 × 4,800 PNG with linked views, dimensions, credits and part details or a table of crossings. It uses the current pose and camera angles.
- **Motion clip** renders an H.264 MP4 on this device. Choose a motion, framing and duration. You can cancel and keep the original view.
- **Section lines** requires an active cut that intersects the mesh. The SVG contains a `contours` group with one subgroup per intersected part. Path coordinates use the model units along the labeled axes. The parent transform scales them onto the sheet and reverses SVG’s vertical direction. The outer dimensions describe the cut itself. Coincident edges can appear twice at a tangency.
- **Pin distances** writes the endpoints and ruler length to CSV. Separation is included. In an imported model, add the origin from `Assembly.origin()` to recover the Y-up coordinates before centering.
- **Crossings** writes all 22 estimated states to CSV. The time column is a TDB calendar value rounded to the nearest second. The coordinates use the Saturn frame described below.
- **Copy view link** reopens a bundled subject with the current time, camera, palette and other view settings, including surface pins. Local models have no share link. Exported drawings can contain local filenames, part labels and geometry. Review them before sharing.

## Make a motion study

Open [the exploded iris](../web_schematic_studio/?mode=2&style=xray&part=3&az=-24&el=26&time=6.3). Choose **Export**, **Motion clip**, **Assembly study**, **Landscape** and **8 seconds**. The clip makes a full turn, changes elevation, moves the aperture and eases the parts apart and back. Try it with a grouped OBJ too. **Turntable** holds the current pose. **Aperture**, **Separation** and **Section** travel out and back. **Deployment** plays the complete rover animation once.

In the orbital drawing, **Ring passage** follows the nearest crossing with a moving camera. Its time window depends on the framing. Use **Crossing** for the full two-hour window or **All passes** for the entire trajectory.

Choose landscape (1920 × 1080), portrait (1080 × 1920) or square (1080 × 1080) and a 4, 8, 12 or 24 second duration. The drawing refits to the selected aspect ratio. The active palette, style, zoom and ruler pins carry through. Hide labels with **H** to omit the timing strip as well. Turn off the linked views with **V** for a single subject.

The studio renders 30 frames per second of silent video. Rendering time depends on the model and hardware. Keep the tab open. In a browser, this option requires a secure context such as HTTPS or localhost and a [WebCodecs H.264 encoder](https://www.w3.org/TR/webcodecs-avc-codec-registration/). The browser encodes the frames. The [Blood MP4 writer](../api/bm_mp4_isobmff.html) checks the track and places its tables before the video data for playback. The desktop window uses FFmpeg with libx264 on your PATH.

## Let an agent work the page

An agent reads every control of the drawing and works it the way a key or a finger does, with the same movement. The flight runs along its path to another pass, the iris opens, and a view turns to its new place.

```js
const page = document.querySelector("canvas").bloodAgent;
await page.read();                          // every control, one on a line
await page.act("choose crossings 15");      // fly to the fifteenth pass
await page.act("slider offset 600");        // ten minutes after the crossing
await page.act("choose drawing Iris");
await page.act("slider opening 38");        // millimetres
```

The table `readings` gives the numbers for the moment and the part that are chosen. `crossings` lists the 22 passes of the flight, `parts` the parts of a model, and `pin-distance` the distance of two pins over the motion. Rows are counted from one.

To measure, an agent turns on `ruler`, moves the mark with `pin-right` and `pin-down`, and sets a pin with `set-pin`. Both numbers are percentages of the drawing. If no face is under the mark, no pin is set and the act is refused.

On the pages **Machines** and **Fusion** an agent finds the controls of that page. `mechanism` opens the plotter, one of the twelve mechanisms or the index, and `phase` takes the drive to a place in its cycle. For fusion, `machine` chooses one design or all three, `detail` and `member` open a diagram and a coil or module, and `power-up` starts one. The table `design` lists the goals and model figures, and says that they were not measured.

```js
await page.act("choose drawing Machines");
await page.act("select mechanism 8");       // the Geneva drive
await page.act("slider phase 70");
await page.act("choose drawing Fusion");
await page.act("select machine 2");
```

A person always goes first. A finger on the drawing stops a turn where it is. While it stays there or a panel is open, an agent can read but not act. **Hold agents** in the strip stops all of them, and Tab reaches it after the last control. Opening and saving files stays with the person.

## Keyboard reference

| Key | Action |
| --- | --- |
| 1 to 4 | Rover, Cassini assembly, iris or orbit |
| 5 or 6 | Machines or Fusion. Their controls are listed above. |
| T | Start or pause a guided tour |
| Space | Play or pause the chosen motion or tour |
| [ or ] | Previous or next motion |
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

Playback begins on request. A reduced-motion tour jumps to each cue’s final pose. The same Blood renderer draws the assembly and the orbit on both platforms. It draws at lower resolution while a large drawing moves, then replaces that frame with a full-resolution drawing at rest. Still exports and movie frames always request the final resolution. The browser fetches only the selected subject’s geometry or trajectory. The iris is generated locally.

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

### Put a drawing in your own UI

The [Schematic view API](../api/bm_schematic_view.html) provides a drawing without menus. Keep the plate for as long as the model is open. This lets it reuse visibility buffers, sampled faces and leader positions. Draw inside a panel on an existing [Board](../api/bm_surface.html). Pass physical pixel coordinates to `pick`.

```blood
let .Some(model) = bm_schematic.Assembly.iris() else { return }
let plate = bm_schematic_view.Plate.new(move model)
let settings = bm_schematic_view.Sheet.new(.Iris)
settings.time = 4.0
settings.style = .Xray
let pane = board.page()
if plate.draw(mut board, pane, settings, "mm") {
    let contact = plate.pick(pointer.x, pointer.y)
    // Keep contact.anchor to follow the same point at the next pose.
}
```

Use `Assembly.open(bytes, .Obj, .Z)` for a Z-up OBJ. It fails with a `ModelError` on invalid input. For the complete interactive editor use `bm_schematic_view.Studio` as a `bm_surface.Surface`. The host supplies the three fonts first, then the data file requested by `want_files()`. The selected file can change while a request is in flight. `supply` rejects a reply for another subject.

### Reuse an animated drawing

For the smallest control, pair a [mechanism](../api/bm_mechanisms.html) with its instrument. Both take the same `Drive`. Here `canvas` is a [Folio canvas](../api/bm_folio.html) and `t` is the number of turns. Use `Figure.handle` and `Figure.drag` to drive the same pose from the pointer.

```blood
let part = bm_mechanisms.Figure.Geneva
let sample = bm_mechanisms.cycle(t)
let view = bm_mechanisms.View {}
part.draw(mut canvas, bm_folio.rect(0.0, 0.0, 360.0, 240.0), sample, view)
part.instrument(mut canvas, bm_folio.rect(210.0, 245.0, 140.0, 48.0), sample)
```

Keep one [fusion plate](../api/bm_fusion.html) per viewport between frames. `Plate.draw` reuses the solid surfaces while the phase changes. `Plate.sheet` adds the figures and traces. `Comparison.draw` draws all three. For a standalone instrument, pass the same view and phase to `Instrument.draw`. Blood indices for instruments and members start at zero. A view's `focus` uses zero for no selection and one through six for the diagrams.

```blood
let view = bm_fusion.Machine.Stellarator.home()
let box = bm_folio.rect(0.0, 0.0, 640.0, 480.0)
if !plate.draw(mut canvas, box, view, t) { return }
let section = view.machine.instrument(4)
section.draw(mut canvas, bm_folio.rect(650.0, 0.0, 180.0, 136.0), view, t)
```

Create `plate` once with `bm_fusion.Plate.new()`. A pointer press inside `box` can use `view.select(plate.pick(point))`. Keep that returned view for subsequent frames. For the complete sheet, `Sheet.new` and `Layout.new` expose the same rectangles used to draw and scrub it.

For the moving camera, pass `view.machine.runup(t)` to `Plate.power_study`. For a locked camera, use `view.startup = true` with `Plate.draw` or `Plate.sheet`. Call `view.power_strip(mut canvas, strip, t)` to put the winding or module strip in its own rectangle. Use `view.data = true` with `Plate.sheet` or `Comparison.draw` for the design table. Obtain a row from `Machine.datum` and its reference from `Machine.source`. Use `Design.boundary` to distinguish powers from energies.

For your own geometry, start a [cutaway board](../api/bm_cutaway.html) with `begin`, project the solids and edges with a `View`, then call `fit` and `finish`. Use the view returned by `fit` for moving overlays. The board tests them against the same depth buffer used for picking. Reserve part ID zero for the background. `Trim.centered` lets a contour open from its seam without moving the other vertices. The optional contact shading in `finish` is calculated once for a stationary plate. Use `Board.illuminate` on a fresh copy of that plate for each frame. It lights visible faces and preserves the pick surface. The underlying `Raster.visibility` stores two floats per pixel, depth and face index. The board resolves the index to the selected part.

## Run on the desktop

From the repository root, open a drawing or export a file without opening a window.

```sh
blood run schematic_desk.main -- --query '?mode=fusion' --tour
blood run schematic_desk.main -- --query '?mode=fusion&startup=1&data=1' --tour
blood run schematic_desk.main -- --query '?mode=fusion&data=1&run=0' --table design.csv
blood run schematic_desk.main -- --query '?mode=stellaris&focus=5&run=0' --screen section.png
blood run schematic_desk.main -- --query '?mode=fusion' --width 1920 --height 1080 --tour-mp4 fusion.mp4
blood run schematic_desk.main -- --query '?mode=machines&plate=8&run=0' --table geneva.csv
blood run schematic_desk.main -- --query '?mode=2&spread=.55' --tour
blood run schematic_desk.main -- --query '?mode=3&pass=12' --sheet crossings.png
blood run schematic_desk.main -- --query '?mode=3' --width 1920 --height 1080 --tour-mp4 finale.mp4
blood run schematic_desk.main -- --open wedge.obj --unit mm --up Y --query '?axis=0&cut=.5' --section wedge.svg
```

Use `--view` for a 3,840-pixel still or `--table` for the pin or crossing data.

Use `--tour-mp4` to record **Play tour** with its captions, controls and instruments. It uses the live tour clock at 30 fps and renders each frame at full resolution. Choose even dimensions. FFmpeg with libx264 must be on your PATH.

`--profile` prints one row per interaction with elapsed nanoseconds, allocation traffic, buffer copies, peak process memory and a checksum of the frame. It excludes file reads and window presentation. Peak process memory includes earlier allocations. The allocation counter measures traffic during the action.

For Machines and Fusion, `--profile` samples a fixed camera and `--profile-turn` turns it three degrees per frame. Both play 240 ticks at 60 Hz and check that a stopped view skips 60 paints. Use `--profile-tour` for one guided study at 30 Hz. It includes the moving camera and captions and leaves out the video encoder.

### Render without the Studio

Run the standalone examples from the repository root so they can find the fonts. The comparison is 1920 × 1080, single machines are 1840 × 1196 and `--portrait` is 1120 × 1600. The mechanism grid is 1600 × 1040.

```sh
blood run fusion.main -- --compare fusion.png
blood run fusion.main -- --startup --data --uhd --phase 0.75 peak.png
blood run fusion.main -- --study --stellaris --uhd --phase 0.72 winding.png
blood run fusion.main -- --pacific --member 54 --focus 3 --phase 0.52 --spread 0.85 tubes.png
blood run fusion.main -- --stellaris --paper --portrait --phase 0.46 section.png
blood run mechanisms.main -- mechanisms.png
```

For a silent ten-second loop at 60 fps, build once and stream raw RGBA pixels to FFmpeg. Add `--turn` for a moving camera with an exploded view. The final frame leads directly into the first.

```sh
blood build fusion.main --release -o ./fusion
./fusion --compare --frames 600 | ffmpeg -f rawvideo -pix_fmt rgba -s:v 1920x1080 -framerate 60 -i pipe:0 -c:v libx264 -pix_fmt yuv420p -movflags +faststart fusion.mp4
```

### Make the power-up film

The offline drawing and Studio tour use the same camera paths. Use `--study --tokamak`, `--study --pacific` or `--study --stellaris` for one start. Use `--sequence` for the three starts followed by a comparison. Add `--data` to finish with the design table. For a 32-second film at 60 fps, render 1,920 frames. Peaks land at 6, 14, 22 and 30 seconds.

```sh
./fusion --sound sequence.wav
./fusion --sequence --data --uhd --smooth --frames 1920 | ffmpeg -f rawvideo -pix_fmt rgba -s:v 3840x2160 -framerate 60 -i pipe:0 -i sequence.wav -vf 'tpad=stop_mode=clone:stop_duration=5.5,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p' -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:v libx264 -crf 15 -c:a aac -b:a 320k -movflags +faststart power-up.mp4
```

`--smooth` draws each frame four times on a rotated subpixel grid. The [cutaway library](../api/bm_cutaway.html) combines the samples in linear light. The camera moves for one third of a frame, while labels, instruments and pulses stay on the exact cue. A still uses all four positions at the same instant. At 4K the extra buffer takes about 47.5 MiB. Omit `--smooth` for a quick pass. The interactive Studio draws once per update.

During a start, the camera settles before the brightest plasma and holds still while the pulser banks discharge. The small particle trails can accelerate independently of the broad glow. This keeps the moving detail visible while reducing flicker across the parallel lines.

To check an encoded film, run `blood run bm_capture.main -- --read power-up.mp4`. Check each size you plan to distribute. A coil can cover several bright pixels at 4K and only a fraction of a pixel after resizing. For stills, use the [peak comparison](../web_schematic_studio/?mode=fusion&startup=1&phase=0.75&run=0&data=1) or choose **K** in the studio.

`--sound` writes the music of the sequence as a separate 48 kHz stereo WAV. It is 37.5 seconds long: the machines burn on for 5.5 seconds after the last drawing, and `tpad` holds that drawing as long. Add `--compare` for the comparison alone, or `--tokamak`, `--pacific` or `--stellaris` for one machine. For a silent film, skip the first command and omit `-i sequence.wav`, the `tpad` part, `-c:a aac` and `-b:a 320k`. Omit `--uhd` and change the frame size to `1920x1080` for HD.

The [score](../api/bm_reactor_score.html) is made from nothing by the library. It follows the same curves as the drawing. Each machine has a voice: the coils of the tokamak hum, beat against each other and lock; the switches of the pulsed machine gather on both sides; one line runs four times round the stellarator. Every start climbs, holds still for a third of a second and lights on the frame. The first three end on open chords. The note that makes the chord whole comes only when all three light together.

In the studio, press **M** or the key with the loudspeaker while a power-up is shown. The sound is off until then. It keeps step when you pause, drag the time or change the speed, and **K** plays the light once and lets it ring.

## Rebuild the examples

The public studio uses checked-in, compressed data. No API credentials or browser-side data service is required. From the repository root, run the geometry build and focused checks with Blood 0.0.26.

```sh
blood run bm_wasm_build.main -- schematic_surface
blood test bm_schematic bm_schematic_view schematic_studio bm_mp4_isobmff --timeout 180
blood test bm_cutaway bm_mechanisms bm_fusion --timeout 180
blood run schematic_desk.main -- --query '?mode=2' --smoke
```

To rebuild the model data, download the original GLB from each linked NASA model page. Save the files as `mars-2020-perseverance-rover.glb` and `cassini-huygens-a.glb` in a directory outside the repository. The builder verifies their SHA-256 digests before processing. Set `MODELS` to the directory you used. Install the optional build tools in a separate temporary directory.

```sh
TOOLS=$(mktemp -d)
npm install --prefix "$TOOLS" --no-audit --no-fund @gltf-transform/core@4.2.1 @gltf-transform/extensions@4.2.1 draco3d@1.5.9 gl-matrix@3.4.4
NODE_PATH="$TOOLS/node_modules" node scripts/build_schematic_models.cjs "$MODELS"
```

The model builder strips textures, quantizes coordinates, groups faces and writes the gzip-compressed `BMS1` files. The trajectory builder makes one request to Horizons. Run `node scripts/build_schematic_orbit.mjs` to fetch and rebuild, or pass a saved JSON response as the first argument to reproduce an earlier result offline. The binary contains little-endian signed 32-bit integers for XYZ in thousandths of a kilometre followed by velocity in units of 10⁻⁷ km/s, compressed with gzip. The studio checks the sample count and crossing count before display.

Serve `docs` over HTTP to try the [browser study](../web_schematic_studio/). The desktop and browser both use the same controller, geometry, rendering and tour code.
