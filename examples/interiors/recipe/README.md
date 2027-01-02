# From photographs to an interior drawing

The [interior study](../src) is a reproducible example of editorial tracing backed by calibrated cameras. A photographer or another reconstruction tool supplies poses. No model service, training pass or graphics workstation is required to navigate the result.

## Overlapping photographs

Use the original fisheye [Zip-NeRF](https://jonbarron.info/zipnerf/) captures published with [SMERF](https://smerf-3d.github.io/). In each working folder put `cameras.bin`, `images.bin` and `points3D.bin` from `sparse/0` into `calibration/`. Put the 1752 × 1168 photographs into `high/`, preserving filenames.

| Room | Source image folder | DSC numbers |
|---|---|---|
| [Berlin](https://storage.googleapis.com/gresearch/refraw360/zipnerf/berlin.zip) | `images_4` | 1137, 1150, 1163, 1189, 1193, 1202, 1215, 1254, 1267, 1280, 1306, 1319, 1345, 1358, 1371, 1402 |
| [Alameda](https://storage.googleapis.com/gresearch/refraw360/zipnerf/alameda.zip) | `images_2` | 6444, 6480, 6498, 6516, 6552, 6570, 6606, 6624, 6642, 6678, 6714, 6732, 6750, 6768, 6786, 6898 |

Run these commands from the workspace root. Use a separate folder for all outputs.

```sh
blood build --release interiors.main -o /tmp/interiors
/tmp/interiors --inspect berlin/calibration berlin/axes > berlin/cameras.csv
/tmp/interiors --rectify berlin/calibration berlin/high berlin/check.png DSC01193.JPG
/tmp/interiors --pack berlin berlin berlin/study.bmr
/tmp/interiors --sheet berlin/study.bmr 1 berlin/return.png
/tmp/interiors --contacts berlin/study.bmr berlin/pairs.png
/tmp/interiors --pack alameda alameda alameda/study.bmr
```

1. Check the camera model, centre convention and orientation. `--inspect` produces a table of poses, a local XYZ sample file and three diagnostic plots. It reprojects linked observations to catch decoding or coordinate mistakes. The same tracks participated in the camera solve, so this diagnostic cannot establish drawing accuracy.
2. Review the local frame against the three plots. `align` searches for parallel wall and floor support. A sloping wall, vaulted room or mostly outdoor capture needs judgment. Correct the basis before picking points.
3. Mark durable corners in multiple source images. Keep each point in the original sensor coordinates. The examples use 876 × 584 working photographs. Pick the frame itself on reflective surfaces. Store a final observation for checking. The room recipes record these picks explicitly.
4. Triangulate from independent eyes with `locate`. Shallow angles and backward intersections fail. Use a known datum and `Sighting.hit` where a feature is flush against a wall. Record the assumption when a hidden surface determines a dimension.
5. Make each identified feature a part of a `bm_survey_drawing.Drawing`. Model openings as actual gaps. Use solids where occlusion or sections matter, and lighter strokes for joinery. Give attached walls and ceiling parts outward normals for the open view. Keep symbolic contents separate.
6. Set a physical reference. In Berlin the hall door is assumed to be 2.04 m high. In Alameda nine risers are assumed to span 1.62 m. Replace these assumptions with measured controls before relying on dimensions. Apply the same scale and translation to all camera centres and geometry.
7. Review every drawing beside its photograph. Check marks belong to the image independently of the linework. Read projection error in the stated source resolution. A hand-drawn part can still depart from a well triangulated corner. Inspect it in more than one view before accepting it.

## Single-centre photographs

Use the 8K tonemapped JPEG of each [Poly Haven](https://polyhaven.com/license) asset in a separate `panoramas/` folder. The camera height assumption is 1.55 m. The horizontal meridian is selected individually in the example source. Each plate is a rectilinear crop with a specified view angle.

```sh
/tmp/interiors --pack rotunda panoramas rotunda.bmr
/tmp/interiors --pack shop panoramas shop.bmr
/tmp/interiors --pack museum panoramas museum.bmr
```

For another panorama, first verify verticals with `plumb`. Correct the up vector before intersecting floor rays. If a length on the floor is known, mark both ends and use `eye_height`. Then intersect the ray through the foot of each upright with the floor. Lift the top from its measured pixel with `Sighting.above`. Repeat selected details only after checking spacing. A hidden side or a reflected object needs additional photographs. Rotating the camera at one point cannot recover depth by triangulation.

## Source credits

- Berlin and Alameda images and calibration adapted from Zip-NeRF by Jonathan T. Barron, Ben Mildenhall, Dor Verbin, Pratul P. Srinivasan and Peter Hedman, released with [SMERF](https://smerf-3d.github.io/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Selections are resized, reoriented and rectified. The drawings, control picks and scale assumptions are part of this example.
- [Sepulchral Chapel Rotunda](https://polyhaven.com/a/sepulchral_chapel_rotunda) by Andreas Mischok, [Machine Shop 02](https://polyhaven.com/a/machine_shop_02) by Sergej Majboroda and [St. Fagans Interior](https://polyhaven.com/a/st_fagans_interior) by Morgan Evans via Poly Haven, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The original full spheres are resized and cropped into separate views.

## Colour plus depth

The sixth study uses J. Sturm and colleagues’ [TUM RGB-D benchmark](https://cvg.cit.tum.de/data/datasets/rgbd-dataset), [Freiburg 3, Long Office Household](https://cvg.cit.tum.de/rgbd/dataset/freiburg3/rgbd_dataset_freiburg3_long_office_household.tgz). The [benchmark terms](https://cvg.cit.tum.de/data/datasets/rgbd-dataset/download) specify [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We selected, re-encoded and cropped frames, associated registered depth with interpolated poses and interpreted the furniture as a drawing. The original trajectory and full video are not required for playback.

After extracting, run the following from the repository root. Use the directory containing `rgb.txt`, `depth.txt` and `groundtruth.txt`.

```sh
office=rgbd_dataset_freiburg3_long_office_household
blood run interiors.main -- --inspect-rgbd "$office" pairs.csv
blood run interiors.main -- --depth "$office" 12 first-bench.csv
blood run interiors.main -- --pack freiburg "$office" freiburg.bmr
blood run interiors.main -- --contacts freiburg.bmr desk-pairs.png
```

1. Read the [camera conventions](https://cvg.cit.tum.de/data/datasets/rgbd-dataset/file_formats) before fitting. Use the undistorted Freiburg 3 intrinsics. Its centre (320.1, 247.6) in integer-centre coordinates is (320.6, 248.1) in BloodMagic's corner-origin coordinates. Import camera-to-world poses with `Trajectory.tum`. Reject time reversals, translation outside the trajectory and gaps greater than 25 ms.
2. At the RGB time interpolate the camera centre linearly and the orientation on the rotation group. Accept the closest registered depth within 5 ms. We found 2,480 matched exposures among 2,585 RGB frames. The 16 chosen zero-based indices are in [freiburg.blood](../src/freiburg.blood).
3. Decode 16-bit depth before any colour conversion. A value of zero is unknown. Divide other values by 5,000 for axial metres and use `RangeImage.pick` to recover the world position. `--depth` exports integer column and row indices, axial distance and XYZ. The centre of cell (0,0) lies at (0.5,0.5).
4. Use `RangeImage.soundings` and `Bounds.probe` to check planes from both sides. The office recipe samples every sixth cell on each axis and accepts normals with absolute direction cosine at least 0.78. [rgbd_pack.blood](../src/rgbd_pack.blood) gives the six boxes and prints their quartiles on every build. The two worktop medians were 0.715 and 0.705 m in the published world frame. We used 0.710 m. Nearby returns share noise and calibration error. The variation between views is more informative than the raw point count.
5. Check corners using the colour images separately. We reserve one view per point and report reprojection error at 640 × 480. Depth does not enter that fit. Transparent, black and reflective objects can produce holes. The monitors use colour outlines. The chair bases, hidden frame and lab mascot are illustrative.

For another RGB-D source supply its own lens, units, filenames, orientation, registration and timing limits. Depth along the viewing ray must be converted to optical-axis depth before calling `pick`. Never assume that a depth and colour stream with the same dimensions share the same optical frame.

## Compare a drawing with registered depth

[Walk the check in Interiors](https://voidfab.github.io/bloodmagic/web_blueprint_studio/interiors.html?room=freiburg&view=3&cell=360,245&tour=compare). Use the packaged file to reproduce the 16-view result. The trajectory and original PNGs are needed only for the last command.

```sh
room=docs/web_blueprint_studio/samples/interiors/freiburg.bmr
blood build --release interiors.main -o interiors
./interiors --depth-check "$room" 25 > report.json
./interiors --depth-atlas "$room" atlas.png 25
./interiors --depth-row "$room" 3 245 row.json 25
./interiors --depth-row "$room" 3 245 row.obj 25
./interiors --depth-row "$room" 3 245 row.dxf 25
./interiors --depth-sequence "$room" "$office" 25 > sequence.json
```

The final argument is the review band in millimetres. It defaults to 25. Choose new output paths. The JSON uses metres. Source numbers in the commands and reports start at 1, as do part numbers. Part 0 is the whole image in the summary and the absence of a drawn face in a sample. Rows and columns start at 0. Several plates can show one source. Each source counts once.

- **Supply a registered pair.** Use a linear pinhole camera and optical-axis depth. Convert radial ranges to camera Z first. The two grids must have the same aspect and registration. If their resolutions differ, intrinsics scale to the depth grid. Keep the poses, drawing and depths in the same metric frame. The comparison never adjusts the drawing.
- **Cast against the drawing.** `bm_room_survey.DepthModel.prepare` gives each solid face or planar facet an ID. `compare` uses `bm_multiview.Raster.faces` to keep the front surface at each original pixel centre. A line has no area. Void faces leave the ray open. Glass and symbolic faces mask objects behind them.
- **Check eligibility.** Missing returns, uncovered rays, glass, symbols, grazing views and edges stay out of the denominator. Default edge checks reject the border, a four-neighbour face change, missing depth or a depth jump over the larger of 15 mm and 2% of the smaller depth. The minimum absolute viewing cosine is 0.20. See `DepthPolicy` to change these thresholds.
- **Read the sign.** Let `r = ((u − cx)/fx, (v − cy)/fy, 1)` and let `n` be the unit face normal in camera coordinates. The signed offset is `(return Z − drawing Z) × abs(n · r)`. A negative value means a nearer return. Keep the axial difference separate. In source 3 at column 360 on row 245, the two values are −74.0 and −143.2 mm respectively. A nearer object can explain a large departure.
- **Inspect the row.** `DepthSheet.section` returns the measured and drawing positions in room coordinates. JSON keeps both traces, units, calibration, labels, gaps, policy and sample states. OBJ and DXF contain separate Drawing and Return lines. The measured trace stops at gaps or jumps and the drawing trace stops when the face changes. Isolated points remain in JSON.
- **Check another angle.** `DepthPin.read` anchors an actual return. `visit` projects it into a second camera and samples reciprocal depth at subpixel resolution. The axial test allows half a depth step for quantization. A missing or discontinuous observation has no residual. A depth match cannot by itself establish object identity.

### Check a recording outside the chosen views

`--depth-sequence` reads the Freiburg 3 manifests and raw depth images. It verifies the original names, lenses and poses against the supplied room. Each accepted pair gets a group before comparison. Group 0 holds original exposures, group 1 other exposures less than one second from an original, and group 2 the rest. The reader refuses a reused depth association. `frames` includes both filenames, the zero-based RGB manifest index, timing and per-frame counts. On another sensor, use its own registration and pass each paired frame to `DepthSeries.measure` with the desired group. `DepthSeries.totals` returns the whole-frame entry followed by the drawing parts.

| Freiburg 3 at ±25 mm | Frames | Tested cells | In band | Share of tested cells | Mean of frame shares |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original | 16 | 3,164,744 | 2,087,245 | 65.95% | 65.90% |
| Adjacent | 870 | 170,347,061 | 110,493,389 | 64.86% | 64.92% |
| Held out | 1,594 | 297,408,461 | 189,169,988 | 63.61% | 62.74% |

105 RGB frames lacked a qualifying pair or pose. The held-out group contains 489,676,800 cells in total. Of these, 192,268,339 lack a usable comparison. An empty denominator has no score. A frame contributes to a part's mean only if it has at least one tested cell on that part. The pixel share gives more weight to close-ups. These are correlated measurements in a single recording. The depth camera, calibration and scene are shared, and some worktop depths informed the original drawing. The results measure consistency, with no independent claim about absolute survey accuracy.

## Edit an existing room or supply your own

Start with the closest camera arrangement. This works offline from the repository root with the files in [samples/interiors](../../../docs/web_blueprint_studio/samples/interiors). No original dataset download is needed.

```sh
blood build --release interiors.main -o ./interiors
samples=docs/web_blueprint_studio/samples/interiors
./interiors --unpack "$samples/alameda.bmr" my-room
./interiors --assemble my-room revised.bmr
./interiors --open revised.bmr --query 'sheet=section&axis=y&cut=0.61'
./interiors --contacts revised.bmr review.png
./interiors --export revised.bmr revised.dxf
./interiors --export revised.bmr revised.obj
./interiors --export revised.bmr plan.dxf z 1.25 profile
./interiors --export revised.bmr left.obj x 0 low
```

A full export writes the visible drawing edges grouped by part. The optional three arguments select an axis, a position in local metres and what to keep. `low` keeps the side at smaller coordinates, `high` keeps the side at larger coordinates and `profile` keeps the newly cut edges alone. The cut remains in place in 3D. A box contributes its cut perimeter and a face contributes the segment intersected by the plane. Loose strokes do not give a closed section.

Choose a **new** folder. Edit these files between unpacking and assembling.

- `drawing.json` holds [drawing](../../../libs/maps/bm_survey_drawing) parts, linework, solids, faces, levels and details in local metres, Z up. Keep part IDs stable or update every reference to them. Part 1 is the first part.
- `survey.json` records attribution, treatment, camera conventions, plate descriptions, landmarks, the scale basis and its two endpoints. Update them when replacing the subject. Only supply a measured reference when you have one. `shell` pairs part IDs with outward unit normals for opening the near walls.
- `source-01.jpg` belongs to `sources[0]`. Continue in array order, numbering from 01. The loader ignores the source label when finding files. Preserve full rectangular pixels and use the calibrated dimensions. After resizing, adjust focal lengths, principal points and marks by the same pixel scale. Remove EXIF orientation by applying it to the pixels and the calibration before import.
- Optional registered depth uses `depth-01.z16` as returned by the unpacker. Alternatively provide `depth-01.png` as a 16-bit grayscale PNG and `depth-01.json` as a single positive number giving metres per unit. For Freiburg this file contains `0.0002`. Supply one representation per source. Zero samples indicate holes.

The pose stores the world position of the optical centre and a unit quaternion `qw, qx, qy, qz` for the **world to camera** rotation. Camera coordinates point right, down, forward. Keep the lens model of the source distinct from a corrected view. Each plate's `source` is a zero-based index. Its rectilinear `view` must have the same optical centre. A panorama can supply many plates from one position. `landmarks` use original pixels. Reserve observations with `check` before fitting.

`Room.assemble` checks the references, decodes the JPEGs, then resamples each plate from its camera. This can change the corrected pixels on a round trip through a distributed, reduced-size file. Drawing, camera, original JPEG and depth records are preserved. Work from high-resolution camera originals when making a new edition. Keep each room within 16 MiB, including space for uncompressed depth.

For an assumed scale, measure the exact reference named on the source card. Pass that length in metres as the middle argument to `--measure input.bmr length output.bmr`. This changes all coordinates together. A second, independent distance is a better test than rechecking the one used to set scale.

To publish a collection, use `--index rooms.bmi berlin.bmr alameda.bmr`. Keep each companion beside the index under its survey key plus `.bmr`. Rebuild the index after changing any companion. The portable files retain scale and evidence. The CAD exports carry linework only.

## Trace a feature and review it

Take two controls from the split-level drawing. The following commands run the same key actions as **Keep point**, **Next check**, **Keep point**, **Frame line**. Choose new output paths for each run.

```sh
blood build --release interiors.main -o ./interiors
./interiors --quiet --query 'room=alameda&check=2' --key k --key c --key k --key h --save-copy rail.bmr --view rail.png
./interiors --open rail.bmr --key h
./interiors --open rail.bmr --query 'tour=trace' --width 1920 --height 1080 --tour-mp4 review.mp4
./interiors --unpack rail.bmr rail-files
./interiors --export rail.bmr rail.dxf
./interiors --export rail.bmr rail.obj
```

The last stroke in `rail-files/drawing.json` connects the gate post to the landing. The last two landmarks in `survey.json` contain the fitting pixels and a reference to the original control and check, counted from one. The line is about 2.378 m at the example scale. The geometry exports include the new stroke. Keep the BMR1 or the unpacked source folder to preserve the photographs and observations. Recording a replay requires FFmpeg.

To reproduce this with your own room, press **P** and mark one end in two calibrated photographs from different positions. Optionally pick a third view as a check, then keep that point. Repeat for the other end. On a single panorama the floor is the constraint, so mark only points at the entrance level. On registered depth images choose valid returns on the same physical surface. Look for depth discontinuities at silhouettes before accepting an edge.
