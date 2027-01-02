# bm_viewpoint_desk

A single `bm_surface.Surface` for a calibrated `bm_multiview.Album`. Pass three font buffers (title, body and monospace) and a BMD file to `Desk.open`. The native [example](../../../examples/viewpoints/src/display.blood) and [browser host](../../../web/viewpoints_surface/src) use the same input, tour, layout, rendering and routing.

The desk keeps a station index, a part ID and a point in local metres. `locate` tests a new point against every range image. `visible` counts agreeing stations. `photo` is zero-based. In public links `view` starts at one. `mode` reports the active sheet. `paint` returns false when no pixels changed. `upload` replaces the study only on success. Watch `generation` for completed replacements.

Read the [controls and file guide](../../../docs/guides/viewpoints.md). The tour chooses its facade from the annotated drawing and ranks a second detail by depth agreement across all stations.
