# From paper scans to an editable building

Two scans can describe the same wall with completely different pixel coordinates. Start with the [two-floor example](https://github.com/voidfab/bloodmagic/tree/main/examples/plan_trace). It runs entirely in Blood with the fonts in this checkout.

```sh
blood pkg fetch
blood test examples/plan_trace
mkdir -p work
blood run plan_trace.main -- work/Two-Floors
```

Open `work/Two-Floors.png` to check the wall centres. Load `work/Two-Floors.blueprint.json` in [Blueprint Studio](../web_blueprint_studio/) to inspect, edit or walk the building. To package that same project for an offline review, run

```sh
blood run portico.main -- --studio work/Two-Floors.blueprint.json work/Two-Floors.html
```

The upper scan has twice the resolution of the ground floor and a different border. Both show a 16 m by 10 m footprint. The example starts a pixel away from each wall, measures 14 walls on each floor, keeps the openings and checks two landmarks excluded from the fit. A 5.2 m display gap separates the floors in the PNG. The upper floor is still 3.5 m above the ground in the project.

## Trace a new sheet

1. Keep a full-resolution greyscale master. Pass tightly packed 8-bit rows with black ink at zero. Set `TraceSpec.left` and `top` in the original image and give the crop width and height. Measure a known length between two points in the same source image. `density()` reports pixels per metre.
2. Call `bm_plan_trace.separate` and `Separation.trace`. These outline all visible ink, including hatching and lettering. Compare the result with `Contours.compare` to see missing and extra pixels. `Contours.grid` gives the binary mask in crop coordinates. Pixel centres are half integers.
3. Choose the endpoints of a wall on that mask. `InkMask.straight` fits the centre between the picks and checks other slices along the line. If it returns `.None`, inspect the scan and shorten or move the selection. Keep the proposed line separate until the operator accepts it. Treat gaps at doors as real breaks in the trace.
4. Use `InkMask.support` to measure how much of the proposed drawing lies near ink. Then call `InkMask.gaps` to find ink far from the drawing. The latter consumes the mask. Inspect the largest omitted regions with `GapMap.tiles`. A printed note can be a legitimate omission.
5. Keep the original drawing pixels alongside the fit. Use `bm_plan_editor.Construction` for line, box, circle and arc handles. `pick` distinguishes a snap target from a movable grip. Preview `moved` and check `inside` before updating the drawing.

For thick marks try `band`, for repeated features try `PatternBox.stamp` and `InkStamp.locate`. A peak on the edge of the search window or a close second peak merits manual inspection. `dashes`, `arch_fit`, `OvalMark.fit` and `Contours.solids` each answer a more specific question. [See the tracing API](../api/bm_plan_trace.html).

## Zoom into the original linework

The two-floor preview draws the original ink in the floor colour, then draws the fitted wall centres in white. An endpoint can agree with the outline and still put the wall centre off by half a stroke. Use `InkMask.straight` for the centre and `ContourIndex.nearest` to pick a boundary.

For a single thumbnail, call `Contours.coverage`. For repeated draws, call `indexed()` on the contours once. The index takes ownership of the knots. Rebuild it after changing the geometry. You can change the physical calibration without rebuilding the index.

```blood
fn detail(trace:bm_plan_trace.ContourIndex,p:bm_map_plans.Point) -> Option<Vec<u8>> {
    let edge=trace.nearest(p,3.0)?
    let view=bm_map_plans.SheetMap {xx:8.0,yy:8.0,x:160.0-8.0*edge.x,y:100.0-8.0*edge.y}
    trace.coverage(320,200,view)
}
```

Here `p` is a pick in crop pixels. A hit centres an 8× view on the closest position along an edge, even when both endpoints are outside the window. The returned rows contain one coverage byte per pixel. Zero is paper and 255 is solid ink. For two registered drawings pass `view.after(registration)` for the moving floor. This projects both outlines onto the same output grid and retains holes, thin strokes and clipped fills.

## Register storeys without resampling

Use a [pair](../api/bm_plan_editor.html) per landmark. The moving point belongs to the current crop and the fixed point belongs to the reference crop. Both grids have Y increasing down the page.

```blood
fn align(points:[bm_plan_editor.Pair]) -> Option<bm_map_plans.SheetMap> {
    let result=bm_plan_editor.fit_scans(points)?
    if result.similar.check.peak>0.5 {return .None}
    .Some(result.similar.map)
}
```

The half-pixel limit is specific to the synthetic example. Choose a tolerance that reflects the source resolution. Use at least four well-spread control points and two independent checks. Compare the check residuals of the similarity and affine models before accepting a skew correction. `SheetMap.reverse` takes a point back to the other sheet. `a.after(b)` applies `b` first.

Pass the accepted segments, their layers and their roles to [TraceStack](../api/bm_plan_exchange.html). Add the reference `ScanFloor` without a link. Each later `ScanLink` maps that crop directly to the first one and records both crop sizes. Include the ratio of pixel densities in the transform. The stack applies the first floor's metres per pixel and flips Y once. Reapplying a scale on the second floor will move or shrink it. A rejected floor leaves the previous levels intact.

Use `encode_project` to write the standard document, or `finish` to keep editing in memory. For a sloping member specified in building metres, `trace_member` splits it at storey boundaries and converts each part into that floor's sheet coordinates. Always verify the finished document. Reload it and check known endpoints, opening widths and elevations.

## Inspect a model

[Blueprint View](../api/bm_blueprint_view.html) projects a building with `Frame.project_depth` and recovers positions with `Frame.from_depth`. A standalone `Orbit` can hold a selected XYZ position under the cursor. Supply the same display lift for projection and unprojection.

For solid panels, start a `DepthLayer` on a [Folio canvas](../api/bm_folio.html). Clip crossing edges with `SectionPoint.cross`, fill triangles or convex planar panels, then draw visible and hidden wires. Tags 1 through 127 identify parts. A wire over empty space sets the high bit. Recover the part with `hit.tag & 127`. Unproject `hit.pixel` and `hit.depth` together. A different pixel can belong to the wall behind a thin line.

## Use photographs alongside the drawing

For one flat wall, measure four or more control pairs and reserve at least one check. [PlaneFit](../api/bm_cv_homography.html) fits the rectification, measures residuals in both images and writes a footprint mask so uncovered space stays distinct from white paint. Keep projections on different planes separate.

For several camera positions, [Bundle](../api/bm_spatial_pose.html) estimates shared dimensions and camera parameters together. Use fixed coordinates to establish scale. A positive standard deviation adds a soft prior. Zero leaves the corresponding parameter free. Marks flagged as checks receive predictions but never enter the fit. To intersect a viewing ray with a floor, apply `RadialLens.pinhole` before `SurveyFrame.pinhole_ray` and `Ray.at_level`.

The [Portico field guide](https://github.com/voidfab/bloodmagic/blob/main/examples/portico/GUIDE.md) follows a real building from scanned drawings and visitor images through to the assembled model. Its [study source](https://github.com/voidfab/bloodmagic/tree/main/examples/portico_study) contains the observations, floor recipes and the architectural decisions that a new survey must supply.
