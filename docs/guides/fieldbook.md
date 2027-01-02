# From a drawn door to its photographs

[Open Fieldbook](../web_blueprint_studio/fieldbook.html) · [Follow the tour](../web_blueprint_studio/fieldbook.html?tour=1) · [Go to the door](../web_blueprint_studio/fieldbook.html?feature=door) · [Trace the floor plans](../web_blueprint_studio/desk.html?view=hall)

Start with the south entrance of Independence Hall. The measured drawing dates from 1986–87. The black and white close-up dates from 1939. Can you tell which details line up across the two records?

## Inspect the evidence

1. Select a door leaf on the drawing. **Compare** finds the photographs that cover it. The bars show how much of the feature lies inside the area bounded by the control points. When that fraction is equal, the smaller independent check error on the common drawing wins. Select a detail in the photograph to follow it back to the drawing while keeping the same camera.
2. Press **I** or select the photograph's name. Check the date, credit, image size and permission for both sources. Close the record. Move between photos with the left and right arrows. Move between features with the up and down arrows.
3. Choose **Register**. Cyan pairs control the fit. Orange pairs test its predictions. Select an error bar to inspect that pair. A line connects the predicted location and the observed mark. A large miss could come from a bad pick, perspective, a lens assumption, a physical recess or a change between records.
4. Choose **Wipe** and move the divider across the door. The photograph has been resampled onto the drawing. Check the hardware and the panel edges. Press **G** to cycle through the entrance, recessed window, tower and clock. A different plane gets a different fit.
5. Choose **Coverage**. Cyan indicates support inside the control hull. Amber indicates extrapolation. An obstruction or an area outside the picture lacks usable evidence. The percentages are grid estimates. Even complete control coverage can hide an unmarked obstruction.
6. Choose **Cameras** and drag to orbit the drawing, the photo gate and the estimated viewpoints. Select a station to inspect its sight lines. These are conditional estimates from planar geometry. The wide color shot puts the camera 3.38 m below the drawing datum with the default lens. That is a reason to question the assumptions. Do not use it as a surveyed camera position.

Press **T** to play or pause a guided inspection of the current selection. Use the arrow keys to step through the tour. Press Enter with no focused button to keep its current view. Escape restores the starting view. The tour follows the reduced motion setting and leaves the observations untouched.

## Bring another photograph

Use **Open** to attach a JPEG, PNG or WebP that you have permission to use. A new photo starts with unknown attribution and unconfirmed rights. Open a saved `.survey.json` or `.survey.json.gz` to replace the whole study. The desk asks before discarding unsaved edits.

1. Select the face with **G**. Start with four or more widely spaced, non-collinear points on the same physical plane. Avoid points on moving objects, shadows, reflections and protruding ornaments.
2. Choose **Add tie** or **A**. Click on the drawing, then the same detail in the photo. Drag either end of a pair to refine it. Drag empty space to pan. Scroll or press **+** and **−** to zoom. Shift-drag pans just one side. **F** fits the current view. **0** shows the full sources.
3. Choose **Check** or **C**. Place at least one independent pair. Keep several checks near the edges and away from the controls. Fieldbook waits for a check before publishing the fit. Use **X** to switch a selected mark's role and Delete to remove it.
4. Select **Mask** or **M** and drag a rectangle over any obstruction. Click the obstruction with the same tool to remove it. Covering an observation prevents that group from solving. Recheck the pair before moving it.
5. Use **Z** to undo and **Y** to redo. **Save** writes a portable JSON survey containing the drawing, source images, points, masks, source records and stable identifiers. Reopen the saved file and check a feature before closing your original. Edits to points and masks have session history. File import and the undo stack are separate.

The browser performs the calculations locally. Source links are records and are never fetched by the Blood decoder. The files you attach can contain names, timestamps and EXIF location data. Review permission and strip sensitive metadata before you attach or redistribute images. A successful browser download handoff cannot verify that the operating system saved the file.

## Start a different building

Use the [example manifests and preparation recipe](https://github.com/voidfab/bloodmagic/tree/main/examples/fieldbook/recipes). Supply an elevation, a pixel outline for each face, stable feature IDs and any number of photographs up to 48. Faces are parallel to the drawing plane. Give a separate elevation to a side wall. Coordinates use the oriented image, with the upper left edge at (0, 0). A scale and a depth are optional for planar fitting. The spatial view needs both.

A host can enter the desk at a feature with `Desk.locate(id)` and read `Desk.selection()` to update a linked model. URL parameters include `?feature=door`, `?photo=portal`, `?mode=3` for coverage and `?tour=1`. The five modes start at zero in the URL and one on the keyboard.

```sh
blood run fieldbook.main
blood run fieldbook.main -- --audit docs/web_blueprint_studio/samples/independence-hall.survey.json.gz
blood run fieldbook.main -- --query '?feature=door' --quiet --view door.png
blood run fieldbook.main -- --width 1920 --height 1080 --tour-mp4 inspection.mp4
blood run fieldbook.main -- --profile > fieldbook.csv
```

The native picker uses macOS. You can also pass a file with `--open`. The silent 30 fps tour export needs FFmpeg. The profile times input and painting after load at a fixed logical time step. It includes four rounds followed by 60 idle ticks. Check the painted flag and RGBA checksum before comparing timings. Peak native resident memory and WebAssembly linear memory describe different things.

## What the observations support

The example pairs the [HABS PA-1430 elevation](https://www.loc.gov/resource/hhh.pa0939.sheet.00018a/) with [Jack E. Boucher's south view](https://www.loc.gov/resource/hhh.pa0939.color.368272c/), [Frederick D. Nichols's view from the square](https://www.loc.gov/resource/hhh.pa0939.photos.139489p/) and [his entrance detail](https://www.loc.gov/resource/hhh.pa0939.photos.139492p/). The Library of Congress holds these sources. The outlined features, depth assumptions, masks and hand-picked pairs are BloodMagic study annotations.

| Face and photograph | Ties | Checks | Check RMS in photo pixels | Largest miss in photo pixels |
| --- | ---: | ---: | ---: | ---: |
| Entrance, color | 6 | 4 | 4.29 | 8.07 |
| Recessed window, from the square | 6 | 4 | 1.47 | 2.19 |
| Entrance, close-up | 6 | 5 | 12.62 | 25.83 |

The full set has 24 named features, 58 controls and 41 withheld checks across 10 registrations. Four controls alone can fit a plane almost perfectly. Check the orange marks first. Pixel sizes differ between photographs. Compare views using the reverse errors on the same drawing. No discrepancy in this study establishes that the building changed.

See [bm_survey_photos](../api/bm_survey_photos.html), [bm_photo_desk](../api/bm_photo_desk.html) and [bm_surface_profile](../api/bm_surface_profile.html).
