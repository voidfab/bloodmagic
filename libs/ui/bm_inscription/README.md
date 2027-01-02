# bm_inscription

Measure a path once and use the same strokes for rendering, hit testing, motion, print and geometry. All coordinates are local. Positive Y goes down. Each stroke has an integer part ID and two full widths. A zero-length stroke makes a dot.

```blood
let path=bm_inscription.Mark.new()
path.line(0,-1.0,0.0,0.0,-1.0,0.08)
path.line(0,0.0,-1.0,1.0,0.0,0.08)
path.line(0,1.0,0.0,0.0,1.0,0.08)
path.line(0,0.0,1.0,-1.0,0.0,0.08)
let loop_points=path.guide(160)
let midway=path.sample(0.5)
```

**Pick the right measure.** `sample` walks the ink by length, skipping pen lifts. `pick` finds a position on a stroke within reach. `track` closes the path at constant speed, joining lifts with straight lines. `guide` fits that loop for `bm_motion_choreo`. Both accept a part filter. For an interactive dial, pass the track to `bm_path_dial.Control.new`. Export its initializer with `bm_path_dial.control_source`.

**Trace an interval.** Call `trail.clear()` then `trail.section(line,0.25,0.5)` to follow the second quarter by length. Each lift stays a lift, and a stroke cut midway retains its interpolated width. Append the tail followed by the head to cross the seam.

**Keep what you draw.** `Gesture` holds a single line of up to 192 samples in a unit disc. Each coordinate uses ten bits. `pack` and `unpack` handle text links. `packet` and `from_packet` carry the same points in at most 481 bytes. `write` lays the line onto a mark. For a library of marks, `Album.pack` quantizes a collection into a bounded region. `Album.read` retains the bytes and `stamp` decodes just the chosen drawing. The album stores geometry. Supply the destination part when stamping.

**Make two projections.** Fit each drawing into the same coordinate system with `profile` and `stamp`. `Shadow.cut` intersects the two extruded silhouettes in 16 to 768 horizontal layers. A layer with ink on only one side disappears. Inspect `common`, `front_only` and `side_only` before promising a legible result. Use `Turntable` with zero pitch and roll to compare yaw 0 and π/2. `Shadow.mesh` produces separate Y-up boxes for `bm_mesh_io`. Overlaps and disconnected islands are possible. Check the model before fabrication.

**Print or relight.** `Mark.svg` emits vector outlines. Retain a `Relief` to reuse scratch storage for `ink` or `draw`. For curved sheets, `ribbon_mesh` builds textured strips for `print_sheet`.

[Vesper](../../../docs/guides/vesper.md) uses all four paths. Its lettering, score, scenes and historical sources live in the example.
