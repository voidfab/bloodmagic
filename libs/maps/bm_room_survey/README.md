# bm_room_survey

Recover drafting constraints from calibrated photographs. All functions work on caller-supplied data. The library does no file or network I/O.

## Choosing a constraint

| Evidence | Operation | What it establishes |
|---|---|---|
| Posed cameras and sparse points | `align` then `Axes.transform` | A proposed local frame. Inspect the result and name the axes. |
| The same corner in two or more calibrated photographs | `locate` | A 3D fix, parallax and inlier residuals. Independent camera centres are required. |
| A point on a known plane | `Sighting.hit` | Intersection with a floor, ceiling or wall datum. |
| A foot and a visible point above it | `Sighting.above` | A vertical extension subject to a pixel tolerance. |
| Two vertical lines | `plumb` | An up vector, with the sign chosen by the caller's prior. |
| Two floor points and an independent distance | `eye_height` | Optical centre height above a level floor. |
| A complete 2:1 equirectangular image | `panorama` and `Sighting.view` | Perspective views sharing one optical centre. |

## Registration

Use `bm_multiview.Tracks` on COLMAP binaries or `Rig` for a text model. Transform each camera with the same similarity as the geometry. Coordinates in the final drawing are local metres with positive Z up. A fitted orientation preserves the reconstruction scale. A measured control, a calibrated range source or an explicit assumption supplies the conversion to metres.

A `Sighting` contains a camera and one source pixel. Use `Survey.locate` to exclude marks labelled `check` from both the consensus and the adjustment. Use `Survey.mark_error` to score a reserved observation. A low pixel residual says nothing about absolute scale. Keep display annotations separate from marks supplied as evidence.

## Portable room

`Room.encode` stores a BMR1 archive. A `Survey` describes the source, attribution, reference span, near-side wall groups and observed points. A `bm_survey_drawing.Drawing` holds the editable linework. JPEG exposures may carry a registered axial `bm_multiview.RangeImage`. Prepared plates are straight views resampled at the exposure's optical centre. Multiple plate directions from a single panorama count as one station.

Use `Room.check` before export and `Room.decode` on import. The decoder bounds archive size, depth samples, image dimensions and drawing size. The trailing CRC detects accidental damage. Treat URLs, labels and filenames as text. Decode images on demand and handle codec failures separately.

To open an axonometric view, pass `room.open(view.frame.forward.neg())` to `bm_drafting.draw_visible`. A mask leaves the original part IDs intact. Use all parts for a view from inside the room.

See the [interior study](../../../examples/interiors/recipe/README.md) for the building-specific steps.

## From a mark to a verified point

`Survey.mapping(i)` pairs the rectilinear frame of plate `i` with its original sensor. Use `original` and `rectified` to convert pixels, and check the destination bounds. `Mapping.measured` back-projects registered axial depth. A missing or zero return produces no point.

To work with photographs alone, take a `Mark` in original pixels. `Survey.partner` suggests a second plate based on overlap and ray angle. Follow `Sensor.epipolar` from the first mark through that camera and confirm the feature visually. `Survey.intersect` requires two separate optical centres and defaults to 3 px tolerance and 3° parallax. `Survey.residual` compares a third independent observation without moving the solution. The interactive [room desk](../../ui/bm_room_desk) uses a 4 px tolerance for pointer input. Multi-camera robust fitting is available separately through `locate`.

Use `Room.measured` with an independently known length for the exact reference in the file. It consumes a room with an assumed scale, applying one common scale to the drawing, camera centres and datum endpoints. The supplied length does not validate the rest of the geometry. Ranges or a non-assumed scale prevent replacement.

## Loading large surveys

A `Portfolio` holds up to 24 entries. Add complete room records with `add`, then `encode` the index. A client can `decode` the directory and open just one `preview`. The returned `Proof` retains all drawing information, camera models and smaller pictures. Load a full record only for a selected entry.

Use `resolve` to check and decode every image record and depth stream. For interactive use pass the preview and the companion bytes to `Portfolio.album`. This checks the identity, shared drawing, image dimensions, depth envelopes and full file checksum. `Album.develop` expands one selected depth plane, dropping the previous plane. A malformed compressed stream is rejected when opened. Keep previews and companion files from the same build.

## Assemble from your own sources

Pass a `Survey`, a `bm_survey_drawing.Drawing` and one `Negative` per source to `Room.assemble`. All cameras, parts and reference points must already use the same frame. Each plate identifies its source by zero-based index and uses that source's optical centre. Several plates can share a single exposure.

The assembler validates sizes, poses, relationships, parts and depth, decodes each source JPEG once and generates the rectified plates at the requested JPEG quality (1–100, default 89). It retains the source bytes. It rejects inconsistent inputs before returning a room. Use `Room.encode` for interchange. The [example folder reader](../../../examples/interiors/src/folder.blood) demonstrates file handling separately.

## Draw from image observations

Make one `Trace.new()` per room. Each of the four operations appends one vertex if its input is usable. The first vertex starts a stroke. A rejected input leaves the active stroke unchanged.

| Operation | Source of the coordinate |
| --- | --- |
| `stereo` | Two calibrated exposures. A third mark, when supplied, checks the result. |
| `control` | An existing entry in `Survey.checks()`. All fitting marks are used. |
| `plane` | One ray and an explicit X, Y or Z plane in local metres. |
| `range` | One ray and a registered depth sample. Holes are refused. |

Use `lift` to start the next independent stroke and `undo` to remove a pending break or the last vertex. `length` adds only the drawn segments. Inspect `get(i)` for the source method, position and optional error in original pixels. A stroke needs at least two distinct points. Save with `Trace.save(original)` or consume an editable room with `Room.traced`. Both recompute the picks against the input, refusing a changed observation that moves a point. No source photographs or depth values are rewritten.

A stroke becomes a named drawing part in the Field layer. Its note gives one-based landmark numbers in path order. A depth-only path receives Survey evidence. A path relying on a plane is Inferred. All other captured paths are Trace. The room limit of 512 landmarks includes the new vertices. Existing control checks are kept separate from the copied fitting observations.

## Revisit the evidence

`Trace.edge()` returns the last two picks as a `FieldEdge` when the last stroke is complete. `Trace.last()` returns just its `Span`. The span reports horizontal `run()`, signed `rise()` and 3D `length()` in local metres. `Span.framing(survey)` returns a zero-based plate index when both endpoints project inside both the source and its corrected crop. It compares the extent and margins of the projected segment. It does not check occlusion.

Use `Room.field_edges()` on a decoded copy to retrieve the saved segments in drawing order. Each edge identifies its part and both original picks. The reader uses Field part and landmark labels to identify the method. It verifies the chain and reconstructs the knots against the sources. For a control it checks the original fitting observations and the referenced check. For a plane the fixed coordinate comes from the drawing and remains an assumption. A mismatch omits that whole stroke from the returned list without changing the CAD. Renaming or reordering the Field records can also break that link.
