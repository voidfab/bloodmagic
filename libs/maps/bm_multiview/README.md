# bm_multiview

Register images, preserve their camera geometry and compare visibility. The library takes decoded data. It makes no network calls.

1. Read known cameras with `Rig`. Check the frame, dimensions and lens model. A filename alone can be a poor pose identifier.
2. Compare small reprojected reference views with candidate photos. Keep the winning score, margin and overlap. Inspect weak or ambiguous results before using them.
3. Refine with local patch offsets. Keep separate points for fitting, acceptance and final reporting. Report image scale with pixel errors.
4. Transform all frames into the same metric space as the drawing. Ask `coverage` whether a point projects in front of, behind or on the recorded surface at each station. Depth agreement uses the caller's tolerance and depends on the resolution of the range buffer.
5. Use `Album` to carry a `bm_survey_drawing.Drawing` and images. The `BMD1` file includes a JSON camera index, a compressed drawing and a JPEG, thumbnail and range record for each station. It has a size limit and a trailing CRC for accidental corruption. It carries no display mesh. Use `Archive` only for the separate projected image workflow.

The [recipe](../../../examples/viewpoints/recipe/README.md) shows the distinction between a solved rig, an estimated registration and a drawing made from that evidence.
