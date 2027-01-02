# bm_multiview

Register images, preserve their camera geometry and compare visibility. The library takes decoded data. It makes no network calls.

1. Read known cameras with `Rig`. Check the frame, dimensions and lens model. A filename alone can be a poor pose identifier.
2. Compare small reprojected reference views with candidate photos. Keep the winning score, margin and overlap. Inspect weak or ambiguous results before using them.
3. Refine with local patch offsets. Keep separate points for fitting, acceptance and final reporting. Report image scale with pixel errors.
4. Transform all frames into the same metric space as the drawing. Ask `coverage` whether a point projects in front of, behind or on the recorded surface at each station. Depth agreement uses the caller's tolerance and depends on the resolution of the range buffer.
5. Use `Album` to carry a `bm_survey_drawing.Drawing` and images. The `BMD1` file includes a JSON camera index, a compressed drawing and a JPEG, thumbnail and range record for each station. It has a size limit and a trailing CRC for accidental corruption. It carries no display mesh. Use `Archive` only for the separate projected image workflow.

The [recipe](../../../examples/viewpoints/recipe/README.md) shows the distinction between a solved rig, an estimated registration and a drawing made from that evidence.

## More camera models

`Tracks.read(cameras, images)` reads the [COLMAP binary model](https://colmap.github.io/format.html). Retain the original `images.bin` for `tracks.observations(images, index)`. The index is zero-based and selects a view in `tracks.rig.views`. Match returned point IDs to `Cloud.binary(points)` by ID. Never use sparse image IDs as array offsets. Names stay opaque labels.

Text and binary readers accept pinhole, simple pinhole, simple radial, radial, OpenCV and their supported fisheye counterparts. A fisheye lens uses the angular polynomial over the front hemisphere and may have four coefficients. Pixel centres start at (0.5, 0.5). Resize the lens when resizing a source image. Cropping also changes its principal point.

Wrap a frame in `Sensor` to cast rays or to resample the original photograph. Set `panorama` only for a full 2:1 equirectangular source. Its horizontal seam is behind the camera. `rectify` rotates or reframes about the original eye. `sample` can place a regular pixel grid on a wall via `ImagePlane`. It cannot remove occlusions or correct the depth of furniture in front of the wall. Several crops of a panorama share one eye, so they provide no stereo baseline.

## Correspondence and depth

`Sensor.epipolar` projects a bounded interval of one observing ray onto another sensor. The result is a series of segments in the receiving lens's pixel coordinates. Clip them to the image. Panoramic segments stop at the rear seam. Empty output can indicate a repeated optical centre or lack of overlap. The guide shows possible matches. It gives no assurance that the selected point is visible through intervening objects.

For registered depth use `Trajectory.tum` for camera-to-world poses and `Sequence.read` for the timestamped colour and range lists. Set explicit upper bounds for pose gaps and `Sequence.nearest` time skew. A filename in a list is data. Resolve it against a trusted dataset root in the host.

Use `RangeImage.png16` for a single-channel, unsigned 16-bit depth PNG. Supply metres per unit along the optical axis. Zero represents no return. `RangeImage.pick` back-projects a sample with its intrinsics. `soundings` returns a spatially sampled set of oriented points. Do not combine an unregistered depth sensor with a colour camera without the inter-camera transform.

`DepthHeader.inspect` checks dimensions, unit, byte budget and packet length before allocation. `RangeImage.decode` performs the full stream check. See the [interior recipe](../../../examples/interiors/recipe/README.md) for a working RGB-D import.
