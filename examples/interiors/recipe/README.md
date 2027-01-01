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
