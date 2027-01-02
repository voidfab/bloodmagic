# Interiors

[Play the tour](../web_blueprint_studio/interiors.html?tour=1) · [Open the desk](../web_blueprint_studio/interiors.html) · [Build a study](https://github.com/voidfab/bloodmagic/tree/main/examples/interiors/recipe)

Find the landing post in two photographs. Draw a ray from each camera through the post. Where should it appear in a third picture? [Watch all three views](../web_blueprint_studio/interiors.html?room=alameda&match=3&tour=match). The third observation stays out of the calculation.

Six rooms share the same drawing tools. Orbit the wireframe, choose a photograph, cut a plan or step into a camera. A photograph shows what the camera saw. The linework records an interpretation, including details that disappear behind other objects. **Source** identifies the images, edits and scale assumption.

## Choose a room

| Room and starting view | What to try | Scale |
| --- | --- | --- |
| [Berlin apartment](../web_blueprint_studio/interiors.html?room=berlin&sheet=cameras) | Follow the 16 fisheye cameras around the cabinet. Compare [the bicycle](../web_blueprint_studio/interiors.html?room=berlin&view=10&isolate=1) with its wall mount. | Assumed hall door height of 2.04 m |
| [Alameda split level](../web_blueprint_studio/interiors.html?room=alameda&sheet=section&cut=0.46) | Move the section through the stair. Check the [entrance](../web_blueprint_studio/interiors.html?room=alameda&view=15&tour=detail) against the other end of the room. | Nine risers assumed to total 1.62 m |
| [Rotunda](../web_blueprint_studio/interiors.html?room=rotunda&sheet=section) | Slice the dome, then look down at the [cast iron grille](../web_blueprint_studio/interiors.html?room=rotunda&view=6&tour=detail). | Assumed eye height of 1.55 m |
| [Machine shop](../web_blueprint_studio/interiors.html?room=shop&view=4&tour=detail) | Travel from the crane bay to the casting. Turn the part and check which of the bores are visible. | Assumed eye height of 1.55 m |
| [St Fagans foyer](../web_blueprint_studio/interiors.html?room=museum&view=5&sheet=wipe) | Wipe across the split stair. Compare a glass return, a solid landing and a railing. | Assumed eye height of 1.55 m |
| [Freiburg robotics lab](../web_blueprint_studio/interiors.html?room=freiburg&sheet=calibration&depth=1) | Inspect the bench in colour and in registered depth. Look for gaps at reflective surfaces. | Recorded metric depth |

Berlin, Alameda and Freiburg each have 16 camera positions. The other three rooms each have **one** panoramic station. Their six views face different directions from the same centre. Across the collection, 66 views come from 51 positions. The panoramas cannot produce stereo depth.

## Check a drawing against depth

[Play the Freiburg check](../web_blueprint_studio/interiors.html?room=freiburg&view=3&cell=360,245&tour=compare) · [Inspect twelve angles](../web_blueprint_studio/interiors.html?room=freiburg&view=3&sheet=compare&cell=360,245&angles=3d) · [Open a section](../web_blueprint_studio/interiors.html?room=freiburg&view=3&sheet=compare&cell=360,245&scope=part&row3d=1)

1. Open [the display case](../web_blueprint_studio/interiors.html?room=freiburg&view=3&sheet=compare&cell=278,245). The centre of the crosshair is on the case. Switch between **Photo**, **Drawing**, **Depth** and **Offsets**. The white line in the row plot is the nearest drawn face. Teal follows the recorded returns.
2. Move along the plot to [column 360 on row 245](../web_blueprint_studio/interiors.html?room=freiburg&view=3&sheet=compare&cell=360,245&show=photo). A striped object stands in front of the face. The recorded return is 143.2 mm closer along camera Z. Its perpendicular distance to the case is 74.0 mm. **Row in 3D** lifts both traces into the room. Drag to orbit, pick a trace, then press **Escape** to return to your crop.
3. Choose **Follow point** and then **Angles**. Each crop spans 50 cm in a plane parallel to that sensor at the depth of the pin. Choose **Map in 3D** to see how the photographs relate to the drawing. Select a crop or camera plane to open it. The original point stays fixed until you release it or select a new sample.
4. Compare views **15** and **05**. In 15 the observed depth agrees with the pin to about 3 mm, even though both cameras see the striped object in front of the drawn case. In 05 a divider intercepts the ray about 616 mm earlier. The orange dashed extension continues to the original pin. The filmstrip marks views where a projection is possible. A mark alone cannot establish visibility.

**Read the two tests separately.** The large offset measures distance to a drawing plane. Negative means closer to the camera. **Z vs pin** compares a second depth image with the projected return from the first. It uses subpixel depth sampling and a half-step quantization allowance. A match is a consistency check. It cannot identify an object or certify the drawing.

**Camera** switches between the whole exposure and the part on the selected ray. The bar covers every cell in that selection. The percentage uses only the tested cells. With the original drawing at ±25 mm, 2,087,245 of 3,164,744 tested samples agree across 16 exposures. Another 1,750,456 cells have no pair or are excluded. The worktops agree at about 86%, the display case at 75% and the chairs at 11%. The chair geometry is approximate. Worktop depth helped establish the drawing. These are overlapping views from one moving sensor.

**How does it hold up across the recording?** We kept the drawing fixed and checked 1,594 more exposures at least one second from any original. Of the 297,408,461 comparable cells, 63.61% were within ±25 mm. On the worktops it was 85.07%, on the display case 72.10%, and on the chairs 8.96%. An object in front of a drawn face also counts as a nearer return. These percentages measure agreement along visible rays. They cannot identify the cause of each difference.

| In Depth check | Action |
| --- | --- |
| Drag, Up and Down, comma and period | Sample a pixel, step one row or step one column. Shift with a step moves ten pixels. |
| A and D, brackets, S | Change layer, adjust the review band or switch between camera and part counts. |
| Enter, W | Lift or lower the row. In 3D, W toggles framing the room and framing all returns. |
| P, G, Enter | Pin a return, compare the angles and switch between the contact sheet and the 3D camera map. |
| Left and right | Step through cameras. A pin skips views outside its coverage. |
| R, E | Replay the comparison or save the selected row as JSON. Return from the camera map before exporting. |

The [survey recipe](https://github.com/voidfab/bloodmagic/tree/main/examples/interiors/recipe) explains how to supply a depth recording, repeat the measurement and export the traces as 3D CAD lines.

## Select a part on the original photograph

[Play the bicycle](../web_blueprint_studio/interiors.html?room=berlin&view=10&tour=detail) · [Inspect a casting](../web_blueprint_studio/interiors.html?room=shop&view=4&sheet=calibration&xray=1) · [Unwrap the dome](../web_blueprint_studio/interiors.html?room=rotunda&view=3&sheet=calibration&xray=1)

1. Open [the wall in Berlin](../web_blueprint_studio/interiors.html?room=berlin&view=10&sheet=calibration&xray=1). The left side shows the original fisheye image. **X-ray** projects the drawing through that lens. The curved orange border encloses the corrected photograph in the first inset.
2. Select a stroke on the circular sign above the rear wheel. The second inset isolates the sign. Choose **Open part**, drag to rotate it and press **Escape** to return to the same crop. Select the bicycle and press **R** for its camera tour.
3. To compare the drawing with uncluttered pixels, press **W**. Move to the next photograph and compare again. A part that lines up in one image can miss in the next. Review those differences before trusting the outline.

X-ray includes hidden edges. A tap chooses the nearest printed stroke in screen space. It supplies no distance or survey mark. **Match point**, **Floor pin** and active depth sampling use their own observations. **C** visits a held-out check where available.

While the full room downloads, calibration can already show the wireframe. Pixel picking waits for the original. A single projected sheet is reused across zoom, pan and different bearings on one panorama. Drawings over the limit of 262,144 projected segments can still use the normal corrected view.

## Find a point

1. Open [the landing post in Alameda](../web_blueprint_studio/interiors.html?room=alameda&match=3&step=0). Press **R** to see how the mark moves between views. [Inspect the result in plan](../web_blueprint_studio/interiors.html?room=alameda&match=3&step=4).
2. Start [a fresh match](../web_blueprint_studio/interiors.html?room=alameda&view=1&match=on). Choose a sharp corner you can recognise from the side. Press **N** for a suggested angle or choose another photograph. Avoid picking a reflection or the moving outline of a curved object.
3. Find that same corner near the guide in the second photograph. The guide is curved when the lens bends straight lines. The desk needs enough separation between the rays and a close intersection. If it refuses the pair, choose a wider angle or try again closer to the guide.
4. Pick a third view and mark the same corner. The distance between prediction and observation is reported in original image pixels. Use **Backspace** to undo. **P** leaves the matching tool.
5. On a [single panorama](../web_blueprint_studio/interiors.html?room=museum&match=on), choose a point on the entrance floor. The desk intersects the ray with that level. Picking a higher landing as though it were on the entrance floor gives a wrong result.

For the landing post, the two fitting rays meet at 43.2°. The third mark is 0.21 px from the prediction at 876 × 584. Some checks elsewhere miss by several pixels. **C** cycles through the checks. Each uses a selected landmark. A small error there cannot establish the scale or the accuracy of every stroke.

## Trace and measure a real feature

[Play the stair rail](../web_blueprint_studio/interiors.html?room=alameda&trace=2,3&tour=trace) · [Open the measured line](../web_blueprint_studio/interiors.html?room=alameda&trace=2,3) · [Compare a case in Freiburg](../web_blueprint_studio/interiors.html?room=freiburg&trace=1,2)

1. Open [check 2 in Alameda](../web_blueprint_studio/interiors.html?room=alameda&check=2). Choose **Keep point**, then **Next check**, then **Keep point** again. The two vertices use the fitting rays of their respective landmarks. Each original check mark remains independent.
2. Choose **Frame line**. The camera rail looks for a photograph with both ends inside the original sensor and the corrected crop. It favours a long projection with some space around it. Check for obstructions yourself. Turn the drawing and watch both marks in the photograph. **Play line** revisits the two sources.
3. The rail has 1.921 m of horizontal run and rises 1.402 m. Its length in space is 2.378 m. Those numbers assume the nine risers total 1.62 m. The decimal places reflect arithmetic precision. They do not establish survey accuracy. An independent length is needed to verify scale.
4. Try **Keep point** on [a stereo match](../web_blueprint_studio/interiors.html?room=alameda&match=3&step=3), a [floor pin](../web_blueprint_studio/interiors.html?room=rotunda&match=on) or a [depth return](../web_blueprint_studio/interiors.html?room=freiburg&sheet=calibration&depth=1). With a match or floor pin, keeping the point resets the tool for another pick. A line drawn through several vertices reports the last segment when framed and the total length in the strip.
5. **New line** lifts the pen. **Undo point** cancels a pending break or removes one vertex. Complete the last stroke before choosing **Save copy**. The new `.bmr` keeps the drawing, source pixels, camera records and a separate Field part per stroke. Temporary scale previews do not change the saved file. Reopen the copy and use the arrows beside **Saved line** to inspect each verified edge.

Drafts stay with their rooms for this session. Save before reloading the page or opening a different local file. A link such as `?room=alameda&trace=2,3` refers only to existing checks, counted from one. It cannot transmit a local trace or replace a draft.

## Controls

| Input | Action |
| --- | --- |
| 1, 2 | Orbit the wireframe or show camera positions and their image planes. |
| 3, 4 | Plan and section. Slide the cut with the brackets. **X** changes the section axis. |
| 5, 6, 7 | Wipe, overlay and calibration. Move the wipe with the brackets. **D** switches to depth when available in calibration. |
| 8 | Depth check on a room with registered depth. |
| W, Enter | In calibration, toggle X-ray and open the selected part. Escape returns to the original image. |
| Drag, Shift and drag, wheel or pinch | Turn, pan and zoom. **F** fits the drawing. |
| Left or right | Change views. Hold Shift to change rooms. Page Up and Page Down also change rooms. |
| K, L, U | Keep a point, begin a separate stroke or undo. |
| H, B | Frame the last edge or return to the room, save a separate copy. |
| S, R | In wireframe, isolate or restore the part and play a detail tour. **R** replays a framed line, the X-ray part or the current match in calibration. |
| M, I, O | Toggle dimensions, read the source card or open a local BMR file. |
| T, Escape | Play the tour or return to the drawing. |

## Bring your own survey

Download a room to try locally. [Berlin](../web_blueprint_studio/samples/interiors/berlin.bmr), [Alameda](../web_blueprint_studio/samples/interiors/alameda.bmr), [Rotunda](../web_blueprint_studio/samples/interiors/rotunda.bmr), [Machine shop](../web_blueprint_studio/samples/interiors/shop.bmr), [St Fagans](../web_blueprint_studio/samples/interiors/museum.bmr) and [Freiburg](../web_blueprint_studio/samples/interiors/freiburg.bmr) can each be opened on their own. The browser reads files locally.

From the repository root, these commands open a copy for editing and export its linework.

```sh
blood build --release interiors.main -o ./interiors
./interiors --unpack docs/web_blueprint_studio/samples/interiors/berlin.bmr flat
./interiors --assemble flat flat.bmr
./interiors --open flat.bmr --query 'view=1&sheet=wipe'
./interiors --export flat.bmr flat.dxf
./interiors --export flat.bmr flat.obj
./interiors --export flat.bmr plan.dxf z 1.25 profile
```

The last command takes a horizontal profile 1.25 m above the local origin. Replace `profile` with `low` or `high` to keep one side. Use `x` or `y` for a vertical section. The coordinates stay in 3D.

Edit `drawing.json`, `survey.json` and the numbered images before assembling. Supply poses and camera calibrations in the same frame as the drawing. The [worked recipe](https://github.com/voidfab/bloodmagic/tree/main/examples/interiors/recipe) covers COLMAP files, spherical photographs, RGB-D timestamps and raw depth. A known dimension can replace an assumed scale with `--measure`. Check a second dimension before using a drawing for measurement.

The libraries handle lens correction, camera rays, depth sampling, fitting, cuts, projection, navigation and export. Someone still has to identify corresponding points, choose references, decide which lines belong to each part and review hidden geometry. A folder of uncalibrated snapshots alone does not supply those decisions.

## Time a replay

`./interiors --profile` runs the six-room sequence. To profile one interaction, choose its starting link and pass the keys in order. Each empty key lets one frame of motion run. The CSV records the key names, so use public test inputs.

```sh
./interiors --query 'room=berlin&view=10&sheet=calibration' --profile \
  --key w --key Enter --key '' --key '' --key Escape --key '' --key w > lens.csv
```

The first draw is followed by four passes and 60 idle ticks at a simulated 30 Hz. End a custom sequence in its starting state for repeatable timing. Dispatch and drawing are timed. Frame checksums and display presentation are separate. Peak RSS covers the native process.

## Data and code

Berlin and Alameda use [Zip-NeRF](https://jonbarron.info/zipnerf/) by Jonathan T. Barron and colleagues, released with [SMERF](https://smerf-3d.github.io/). Freiburg uses [TUM RGB-D](https://cvg.cit.tum.de/data/datasets/rgbd-dataset) by Jürgen Sturm and colleagues. These photographs and camera data were selected, transformed and re-encoded under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The panoramas are by Andreas Mischok, Sergej Majboroda and Morgan Evans via [Poly Haven](https://polyhaven.com/license), CC0. See [credits and changes by file](https://github.com/voidfab/bloodmagic/tree/main/docs/web_blueprint_studio/samples/interiors).

[Drafting API](../api/bm_drafting.html) · [Camera API](../api/bm_multiview.html) · [Room survey API](../api/bm_room_survey.html) · [Room desk API](../api/bm_room_desk.html) · [Exterior study](./viewpoints.md)
