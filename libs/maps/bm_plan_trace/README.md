# bm_plan_trace

Pure Blood routines for tracing and checking calibrated 8-bit scans. The package depends on `bm_map_plans`. File access, image decoding, project storage and UI stay with the caller.

A scan has two useful representations. `Separation.trace` follows the boundaries of ink, retaining counters and holes. `InkMask.straight`, `band`, `dashes`, `arch_fit` and `OvalMark.fit` measure geometry near operator picks. `PatternBox.stamp` searches for repeated details. Treat those results as proposals for review.

Call `indexed()` once on a traced set of contours to reuse its edge bounds across frames. `ContourIndex.coverage` draws antialiased ink directly into any supported viewport. `nearest` snaps a pick to a stroke boundary in crop pixels. The index owns the geometry and must be rebuilt if you edit the knots or ring offsets.

Use the full scan for `TraceSpec` scale endpoints. Use the crop for masks and picks. X increases to the right and Y increases down the sheet. `Knot.pixel` converts stored sixteenths of a pixel into drawing coordinates.

The [two-floor example](../../../examples/plan_trace) exercises the package without external images. The [integration guide](../../../docs/guides/plan-tracing.md) covers coordinates, registration, constraints and the editable Blueprint format. Run `blood test libs/maps/bm_plan_trace` from the workspace root.
