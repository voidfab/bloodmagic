# bm_drafting

Project `bm_survey_drawing` geometry into a `bm_folio.Canvas`. A `View` can fit a parallel view, adopt a calibrated camera or travel between the two. All annotations use the same projection.

Reuse one `bm_cutaway.Board` per simultaneously pickable viewport. Draw the scene before asking for a part ID or a local point. Repaint after changing the lens, cut, zoom or viewport. `Style` controls depth-tested edges, hidden lines, photographic overlay, clipping and selection. `Ruling` draws scale bars and measured annotations. `occupancy` measures the visible fraction of the drawing in a small reference image for camera selection.

The [view adapter](../bm_viewpoint_desk/src/render.blood) demonstrates the projection and [the drawing sheet](../../../examples/viewpoints/src/sheet.blood) shows annotation without a desk.
