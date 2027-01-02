# bm_plan_editor

Trace an existing plan, measure it in metres, and register its floors in a common frame. The same Blood types work on the desktop and in WebAssembly. This library needs no window, file access or network.

```blood
let d=bm_plan_editor.Drawing.new("East entrance")?
let a=bm_blueprint.XY {x:21.0,y:35.0}
let b=bm_blueprint.XY {x:21.0,y:235.0}
let c=bm_blueprint.XY {x: -279.0,y:235.0}
let path=d.trace(0,[a,b,c],"frame",true)?
d.calibrate(0,a,b,20.0)?
d.align(0,a,b)?
assert d.length(0,b,c)==.Some(30.0)
let json=d.json()?
```

- Use `Drawing.read` with a Blueprint Studio v1 JSON or gzip byte slice. `Drawing.json` writes UTF-8 text with the original sheet coordinates, embedded image strings, control points, layers and saved views.
- `document` holds the editable sheets. `model` is the spatial assembly. Make changes through the editing methods or a typed `Edit` to keep them in sync. Failed edits leave both and the undo history intact.
- `trace`, `nearest` and `vertex` operate in source drawing coordinates. `install` takes a registered position in metres. Use `locate` for the inverse mapping. Display units affect labels and text entry. The calibration distance is always in metres.
- `preview_match(fixed,moving,pairs)` fits one sheet to a measured floor in local metres. Each `Pair` holds the same feature in the two original Y-up sheet coordinate systems. Use two or more well-separated pairs, then set `check:true` on extra observations to measure independent error. Two pairs alone can fit exactly even if a mark is wrong.
- Pass `true` as the fourth argument to maintain a known moving scale. Inspect `rms`, `maximum`, `check_rms`, `check_max` and the vector from `offset(pair)`. Use `match_level` with the same arguments to apply one undoable change. The fit allows translation, rotation and uniform scale.
- `image_level` inserts or replaces a sheet and shares duplicate image data. Removing the last reference moves its bytes to the inverse edit. `image_version()` changes when the table changes, even on undo. Use `bm_plan_exchange` to verify and decode image files.
- `device` lists the 28 placement types. Place a fixture with `install`, then use its tag with `find` after edits. Global placement indices can change as other floors and devices change.
- `undo()` reverses an edit and `undo(true)` replays it. Each stack keeps up to 96 entries with a 32 MiB estimated payload budget. A single oversized operation remains undoable until another change displaces it. Call `saved()` after saving, then use `dirty()` to detect unsaved edits. The history is local to the open drawing.

The [reference drawing](../../../docs/web_project_studio/data/cascade.blueprint.json.gz) exercises six floors, 23,479 paths, 256 placements and 19 saved views. Its facility and devices are fictional.
## Review a scan

Create a `TraceSheet` for a `bm_plan_trace.Window`, propose candidates from its mask and pass the sheet to `TraceReview.begin`. A `Proposal` retains the original reading, its check count and any revised geometry. Editing an accepted mark makes it pending again. A group decision affects only pending marks in that class. `rescan` requires explicit replacement if observations would be lost. It restores the previous crop, threshold, proposals and decisions with one undo.

Picks and geometry in `TraceShape` use crop pixels. Scale marks and `RegistrationReview` pairs use **full scan pixels with Y down**. The separate drawing editor uses Y up. Set aside at least two checks before fitting four or more non-collinear ties. Compare the held-out errors for similarity and affine fits. The most flexible model may put new corners farther from the ink.

Use `coverage(mask)` to measure accepted ink. Pass `true` as a second argument for a preview that includes pending observations. Rejected marks are excluded in either case. Lettering and hatch marks can remain unexplained on an accurate plan.
