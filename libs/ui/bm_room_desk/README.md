# bm_room_desk

A `bm_surface.Surface` for turning a calibrated room drawing, cutting a plan or a section, comparing the strokes with a photograph and checking points across cameras. The [desktop application](../../../examples/interiors) and [browser host](../../../web/interiors_surface) share all layout, gestures, motion, view selection and image processing.

## Open a drawing

Call `Desk.open(files, width, height, density, query)` with title, body and monospace font buffers at slots 0 through 2. Slot 3 accepts one BMR1 room or a BMI1 portfolio from [bm_room_survey](../../maps/bm_room_survey). For a portfolio supply the full files in order starting at slot 4 or load them on demand.

For a streaming host, `deferred` returns a bit mask of requested slots. Supply progress and bytes with `file_progress` and `supply`. The desk displays the wireframe and contact pictures while the current source file loads. A stale response cannot switch the active room. A local `upload` changes the scene only on success. `request_upload` returns the size limit when the user chooses Open. `generation` changes on a successful upload.

Use `paint` to update the pixels and present only when it returns true. Pass reduced motion in the tick to step between views. The hidden callback pauses a playing tour. `room` reports the current key. `mode` and `photo` are zero-based. In links, `view`, `part`, `match` and `check` start at one.

See the [guide](../../../docs/guides/interiors.md) for controls, links, and how to distinguish measured positions from assumptions. The [recipe](../../../examples/interiors/recipe/README.md) explains the camera and drawing files.

## From marked points to saved lines

A desk holds a draft per room and one for the most recently opened local record. **K** keeps a selected stereo match, existing check, floor constraint or registered depth return. **L** lifts the pen. **U** undoes. **H** frames the last line or returns to the room. **R** replays the framed line. A route like `?room=alameda&trace=2,3&tour=trace` loads two checks only into an empty draft.

**B** offers a new BMR1 through the standard surface download. Native hosts take it once with `take_trace()` and can call `trace_result` with the write outcome. The original file and draft stay available. Temporary scale changes only affect the display. Opening the saved room verifies the Field parts for replay. These saved edges remain separate from the editable draft.
