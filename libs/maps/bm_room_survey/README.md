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
