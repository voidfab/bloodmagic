# bm_plan_trace

Pure Blood routines for tracing and checking calibrated 8-bit scans. The package depends on `bm_map_plans`. File access, image decoding, project storage and UI stay with the caller.

A scan has two useful representations. `Separation.trace` follows the boundaries of ink, retaining counters and holes. `InkMask.straight`, `band`, `dashes`, `arch_fit` and `OvalMark.fit` measure geometry near operator picks. `PatternBox.stamp` searches for repeated details. Treat those results as proposals for review.

Call `indexed()` once on a traced set of contours to reuse its edge bounds across frames. `ContourIndex.coverage` draws antialiased ink directly into any supported viewport. `nearest` snaps a pick to a stroke boundary in crop pixels. The index owns the geometry and must be rebuilt if you edit the knots or ring offsets.

Use the full scan for `TraceSpec` scale endpoints. Use the crop for masks and picks. X increases to the right and Y increases down the sheet. `Knot.pixel` converts stored sixteenths of a pixel into drawing coordinates.

The [two-floor example](../../../examples/plan_trace) exercises the package without external images. The [integration guide](../../../docs/guides/plan-tracing.md) covers coordinates, registration, constraints and the editable Blueprint format. Run `blood test libs/maps/bm_plan_trace` from the workspace root.
## Find marks without prior linework

Use `Window.read` for straight RGBA8 or `Window.read_gray` for opaque grey samples. A window must have at least eight pixels on each side and at most 16,777,216 pixels. A threshold of 150 keeps values below 150 as ink. Reverse the tones first for a dark original. `source` and `local` convert picks between paper and crop coordinates.

`mask.survey(search)` runs two directional sweeps. One set of slices estimates each line, and the intervening slices measure its perpendicular error. `WallSearch.at(px_per_metre)` gives an editable starting range. The survey considers paired pen strokes and solid marks, retains repeated hatching for inspection as detail and proposes gaps between compatible wall ends. A gap can be a door, a window or missing ink.

Use `mask.swings(survey.rules, small, large)` to locate a drawn leaf and quarter circle, or `mask.swing(gap)` to test one gap. The radius range is in crop pixels. Alternate probes check the arc, with coverage required across all four sectors. A small residual measures agreement with the ink. It cannot identify what the draftsman intended.
