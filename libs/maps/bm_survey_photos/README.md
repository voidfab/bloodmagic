# bm_survey_photos

Associate photographs with an elevation. Select a feature by its stable ID to find the original views that cover it. This is a pure Blood library. The caller supplies image bytes, controls and attribution. Opening a project never follows a URL.

## Coordinate contract

Drawing and photo coordinates are continuous pixels after EXIF orientation. The upper left edge is (0, 0) and the first sample centre is (0.5, 0.5). A `Datum` sets the origin and pixels per metre. In local 3D, X increases right, Y into the building, Z upwards. Faces are parallel to the elevation. Split recessed features onto their own faces. Leave depth unset when it is unknown.

Each `Shot` carries source ID, dimensions, photographer or owner, permission, confidence and optionally date, URL and lens prior. These are observations supplied by the author. A successful fit never changes the attribution, confidence or permission.

## Workflow

1. Build a `Survey` with a drawing, one or more planar faces, named feature outlines and photographs. `Book.new` checks the manifest. Call `attach` with the drawing, then the photos, using each ID and its file bytes.
2. Open with `Book.read(bytes)` and move the result into `begin()`. A session owns decoded pixels for display. Slot 0 is the drawing. Photo i occupies slot i + 1. Append local images with `import_photo`. It reads the oriented size.
3. Call `editor.place(shot, face, pick)` for each correspondence. Pass an existing index as the last argument to replace a pair. Mark at least one independent check. A fit needs four or more well distributed controls, a withheld check, a valid lens and a projection without a horizon across the sheet. A mask covering a mark invalidates that group until corrected. An unfinished group is a valid draft.
4. Read `editor.solution` after each edit. `Registration.image` and `paper` project in opposite directions. `check` uses source photo pixels and `reverse_check` uses drawing pixels. `visibility` and `rectify` distinguish measured support, extrapolation, explicit obstructions, off-image and out-of-face regions. Coverage is a sampled estimate. The hull uses controls only.
5. Use `survey.feature(id)` and `solution.witnesses` to find photographs ranked by constrained fraction then held-out error in the common drawing grid. `pick_photo` goes back to the smallest modeled feature under the pointer. A projected feature can still be physically occluded by an unmarked obstacle.
6. Use `solution.camera` for an estimated metric pose on planes with supplied depths. It starts with a factored homography and fits the camera to controls only. A missing lens prior defaults to a centred pinhole with focal length equal to the long image dimension. A single plane cannot establish a unique distance and focal length. `intersect_pair` reports the ray angle and reprojection errors for a two-camera landmark. Verify both poses before treating a reconstruction as a measurement.
7. Apply edits through `Editor` and call `undo()` or `undo(true)` for redo. Use `Session.encode()` to preserve the source bytes, provenance, masks and observations in versioned JSON. Mark saved only after the host writes the file successfully. Opening accepts plain or gzipped JSON. Adding an image persists across calibration undo. Undo stacks and computed fits are transient.

A book stores up to 48 photographs, 32 Mi pixels per source and 72 Mi pixels overall within the Blueprint 128 MiB JSON limit. The fingerprint detects accidental substitutions. It does not authenticate a contributor. A saved file includes the original images and may contain EXIF metadata. Review permissions before sharing.

Run `blood test libs/maps/bm_survey_photos` for lens, triangulation, rectification, coverage, editing and round-trip checks.
