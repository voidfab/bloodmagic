# Viewpoints

[Open the drawing](../web_blueprint_studio/viewpoints.html) · [Play the tour](../web_blueprint_studio/viewpoints.html?tour=1) · [Download the study](../web_blueprint_studio/samples/flat-roof.bmd)

A recessed entrance looks flush with the wall in a front elevation. Compare the same door in section and in two registered photographs to see how far it sits behind the fins. The wireframe, elevations and camera views share one drawing in metres. The model contains only the exterior. Empty space inside the perimeter means the interior is unknown.

For indoor examples, explore [six other buildings](./interiors.md) with fisheye photographs, panoramic views and RGB-D recordings.

## Follow a single detail

1. Open [D01](../web_blueprint_studio/viewpoints.html?detail=D01&focus=1). Drag the drawing to look behind the fins. Use **F** to fit the building.
2. Press **6** for the [wipe](../web_blueprint_studio/viewpoints.html?sheet=wipe&detail=D01). Drag the divider across the handle. Use **5** for the superimposed linework and **S** for the photograph alone.
3. Use the arrow keys to move between the two stations that agree with the depth of this pin. The pin stays in drawing coordinates. Press **G** to inspect its part again. **P** clears the pin so every station is available.
4. Open the [roof equipment](../web_blueprint_studio/viewpoints.html?layer=2&detail=M04). Nine stations agree here. Pick a camera to highlight its image plane. Pick that plane again to enter the photograph. **Enter** switches between the drawing and the camera.
5. In [plan](../web_blueprint_studio/viewpoints.html?sheet=plan&floor=1), choose a cut marker. Move the section slider. Watch the orange intersections in the cutaway and the projection below it. The opening heights and positions are estimates. Wall thicknesses, seams and grilles include schematic choices.

## Controls

| Key | Action |
| --- | --- |
| 1 | Wireframe. Press S to cycle through the selected camera, all cameras, hidden lines and the drawing. |
| 2 | Plan. S switches between roof and opening height. |
| 3 | Elevation. Use [ and ] for front, right, rear and left. |
| 4 | Section. Use [ and ] to move the cut and S to switch axes. |
| 5, 6, 7 | Photo overlay, wipe and held-out checks. Shift with left or right moves the wipe. |
| Left, right | Previous and next station. A pin filters this sequence when a station agrees. |
| A, D, up, down | Turn or tilt the drawing. Drag to orbit, Shift-drag to pan, wheel or pinch to zoom. |
| M, F | Toggle dimensions or fit the view. |
| T | Start or pause the guided tour. Step with the arrows. Escape restores the previous view. |
| I, O | Read source and permission notes or open a local BMD file up to 32 MiB. |

To link a view, use `sheet=wireframe|plan|elevation|section|overlay|wipe|checks`. Add `detail=D01`, `focus=1`, `side=rear`, `axis=y`, `cut=0.4`, `layer=2` or `floor=1` as needed. `view=13` selects a station in this album. `pose=12` selects its original camera identifier and survives a change in station order.

## Read the evidence

The reference contains 951 solved poses. Matching the pilot photographs by name gave conflicting evidence, so the preparation tool compared their content against projected views. It kept the original pairing in the report and ranked alternatives. For each accepted image the camera is fixed before the final check points are scored.

- **Checks** shows photo-to-reference offsets. The vectors are magnified 12 times. The 18 selected photographs have 206 held-out checks, with a pooled median of 0.47 px on a 512 × 384 grid. The displayed photographs are 1024 × 768.
- **Depth agrees** means a point projects inside the station's range image and is close to its recorded surface. A missing sample, an occlusion and an out-of-frame point are different outcomes. The test says nothing about whether the object was correctly identified.
- **Traced** means the author read the geometry from the reference views. **Inferred** and **Symbol** mark interpretations or schematic conventions. The camera checks do not measure the accuracy of those decisions. Verify critical dimensions independently before using them in the field.

## Edit the linework and export CAD

Run from the repository root with the matching Blood compiler. The packaged study is enough for this entire sequence.

```sh
blood build --release viewpoints.main -o ./viewpoints
file=docs/web_blueprint_studio/samples/flat-roof.bmd
./viewpoints --lines "$file" exterior.json
./viewpoints --cad exterior.json exterior.dxf
./viewpoints --cad exterior.json exterior.obj
./viewpoints --cad "$file" floor.dxf z 1.35 profile
./viewpoints --cad "$file" section.dxf x -3.042 profile
./viewpoints --cad "$file" cutaway.obj x -3.042 low
./viewpoints --audit "$file" > anchors.csv
./viewpoints --contact docs "$file" comparison.png
```

DXF layers and OBJ line groups preserve part names. The full drawing has 59 parts and 8,852 edges. Use a viewer that supports OBJ line records. Both exports keep local XYZ coordinates, Z up. View a horizontal profile from above and a vertical profile along its normal. Replace `profile` with `low` or `high` for the corresponding side of a cut.

Edit the drawing JSON, keeping one-based part references and the registration frame. Repack to a new path and check that each changed anchor still points to the intended feature.

```sh
./viewpoints --revise "$file" exterior.json revision.bmd
./viewpoints --open revision.bmd --query '?detail=D01&focus=1'
./viewpoints --overlay revision.bmd evidence
./viewpoints --audit revision.bmd > revised-anchors.csv
```

The report gives a row per annotated anchor and station. A positive gap places the drawing point behind the surface. Empty sample coordinates indicate a missing observation. A revision retains the photographs and calibration. Moving the datum requires re-registering the cameras.

## Prepare another site

Start with a solved camera rig and a metric reference, or provide camera frames and depth records directly. The [reproduction recipe](https://github.com/voidfab/bloodmagic/tree/main/examples/viewpoints/recipe) gives the checksums, alignment, tracing steps and tests. The [survey drawing API](../api/bm_survey_drawing.html) owns geometry and part evidence. [Multiview](../api/bm_multiview.html) owns camera registration and coverage. [Drafting](../api/bm_drafting.html) handles projection and picking. [Viewpoint desk](../api/bm_viewpoint_desk.html) handles input, the linked sheets and the tour.

Drone Building Scans — Matthew Guertin, 2026. [Source](https://github.com/Matt1Up/drone-building-scans-dataset) · [Dataset](https://huggingface.co/datasets/Matt1up/drone-building-scans) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adaptations include a local frame, re-registration, depth sampling, a traced exterior, reduced images and removal of EXIF metadata.
