# Portico study

This example reconstructs the National Building Museum from drawings and photographs. It holds the survey observations, assumptions about the architecture, named sheets, drawing desk, building and guided tour. Both the [native commands](../portico) and the [WebAssembly entry](../../web/portico_surface) use this package. The study itself requires no file or network access.

For another building, start with [two registered scans](../plan_trace) and the [integration guide](../../docs/guides/plan-tracing.md). Applications can import the following libraries directly.

| Task | Package |
| --- | --- |
| Trace and render ink, snap to edges, fit shapes and check a drawing against a scan in both directions | [bm_plan_trace](../../libs/maps/bm_plan_trace) |
| Map sheet coordinates and project model positions | [bm_map_plans](../../libs/maps/bm_map_plans) |
| Fit a registration, snap and drag handles | [bm_plan_editor](../../libs/maps/bm_plan_editor) |
| Assemble calibrated floors and split a member between storeys | [bm_plan_exchange](../../libs/maps/bm_plan_exchange) |
| Check editable floor geometry and layer names | [bm_blueprint](../../libs/maps/bm_blueprint) |
| Rectify a photo plane and account for lens distortion | [bm_cv_homography](../../libs/core/bm_cv_homography) |
| Fit cameras and shared survey dimensions from observations | [bm_spatial_pose](../../libs/core/bm_spatial_pose) |
| Orbit, clip, pick and draw solid or hidden-line views | [bm_blueprint_view](../../libs/ui/bm_blueprint_view) |

Run `blood test examples/portico_study` at the workspace root. The [field guide](../portico/GUIDE.md) covers the archive inputs and explains which parts of the building are inferred.
