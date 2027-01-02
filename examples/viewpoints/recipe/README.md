# Flat roof exterior

[Viewpoints](../../../docs/guides/viewpoints.md) reads the finished study directly. The steps below reproduce its 18 registered photographs and explain how to replace the trace. Use the [COLMAP text convention](https://colmap.github.io/format.html) for cameras and images. The example starts with solved poses and a reference surface. It does not solve arbitrary photos from scratch.

## Prepare the reference

Drone Building Scans — Matthew Guertin, 2026. [Project](https://github.com/Matt1Up/drone-building-scans-dataset) · [Pinned data](https://huggingface.co/datasets/Matt1up/drone-building-scans/tree/fde325fbd1d3636ffcf5d48aedc24cdbfc9a630f/flat-roof) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The sample changes the coordinate frame and image associations, estimates camera corrections, traces exterior features, samples depth, removes EXIF and reduces the images. Keep that credit with redistributed material. The rest of the dataset is not needed. Use an empty working directory outside your checkout. Run the first block from the BloodMagic root in a POSIX shell with curl, shasum, a little-endian od and the Draco decoder on PATH.

```sh
set -eu
root="$PWD"
recipe="$root/examples/viewpoints/recipe"
work=$(mktemp -d)
v="$work/viewpoints"
blood build --release viewpoints.main -o "$v"
cd "$work"
base=https://huggingface.co/datasets/Matt1up/drone-building-scans
rev=fde325fbd1d3636ffcf5d48aedc24cdbfc9a630f
src="$base/resolve/$rev/flat-roof"
for name in cameras.txt images.txt points3D.txt
do
    curl -fsSL --retry 3 "$src/poses/colmap/$name" -o "$name"
done
curl -fsSL --retry 3 "$src/model/flat-roof.glb" -o flat-roof.glb
head -n 4 "$recipe/reference.sha256" | shasum -a 256 -c -
while read -r hash name
do
    curl -fsSL --retry 3 "$src/images/$name" -o "$name"
done < "$recipe/pilot.sha256"
shasum -a 256 -c "$recipe/pilot.sha256"
```

For the pinned GLB only, the binary chunk begins after the 12-byte header, both 8-byte chunk headers and the JSON. Its first buffer view is the JPEG. The second begins at byte 8,181,496 and holds a Draco mesh. Read the buffer views of any other asset instead of reusing these offsets. The PLY checksum below is for `draco_decoder` 1.5.9.

```sh
length=$(od -An -tu4 -j12 -N4 flat-roof.glb | tr -d ' ')
test "$length" = 1272
start=$((28 + length + 1))
tail -c +"$start" flat-roof.glb | head -c 8181494 > tex.jpg
tail -c +$((start + 8181496)) flat-roof.glb | head -c 13639780 > raw.drc
draco_decoder -i raw.drc -o raw.ply
shasum -a 256 -c "$recipe/reference.sha256"
```

## Solve the registration

```sh
"$v" --inspect cameras.txt images.txt points3D.txt first.png
"$v" --align points3D.txt raw.ply "$recipe/upright.json" pose.json
"$v" --rank cameras.txt images.txt raw.ply tex.jpg pose.json report.json DJI_*.JPG
```

1. Inspect the rig. This export has 951 poses and 2,230,994 points without image tracks. Pairing by filename disagreed with visible geometry. Track-based reprojection checks are unavailable here.
2. Map the point cloud to the mesh. `upright.json` estimates the initial orientation and fits four point-to-plane passes. Every 53rd point trains the fit. Changing the starting offset to 2 gives 42,095 separate checks. At the final 0.085 m cell size 18,087 checks contributed to the reported point-to-plane RMS of 0.0293 m. Report that subset alongside the number. These sources belong to the same reconstruction. They cannot establish absolute survey accuracy.
3. Compare 96 images with 951 poses at 96 × 72. The report records both candidates, their margin and the original ID. Of 91,296 comparisons, the final decisions cover 64 proposed, five ambiguous and 27 weak images. Keep rejected files out of the drawing. Inspect controls on repeated bays and roofs.
4. Match patches at 512 × 384. Use separate offsets to train, validate and audit the corrections. There were 57 views with enough marks to attempt a correction. The validation gate accepted 54 and retained the initial pose for three. The 18 displayed stations include 17 corrected poses. Only the six to eighteen held-out checks per station appear in the Checks sheet.
5. To exercise the same settings on different images, download `additional.sha256` into a **separate directory**, verify it, and repeat `--rank` with that directory's glob and a new report path. Those 24 other frames yielded 19 proposals, one ambiguous frame and four weak frames. This is a same-building test.

## Trace the building

```sh
mkdir -p refs
"$v" --draft raw.ply
"$v" --draft raw.ply entrance.png
(cd "$root" && "$v" --draft "$work/raw.ply" "$work/tex.jpg" "$work/refs")
"$v" --probe raw.ply 2> parts.txt
"$v" --lines drawing.json
```

The example's `--draft` and `--probe` use this building's local frame and extents. The plan has 80 px per metre. Its origin is at (1440, 1920). For image coordinates (u, v), use x = (u − 1440) / 80 and y = (1920 − v) / 80. The four elevations have 100 px per metre and z = 2.5 + (400 − v) / 100. Confirm the viewing direction before measuring left to right. The last two views isolate setbacks.

`--lines drawing.json` emits the authored example from [envelope](../src/envelope.blood), [entrance](../src/entrance.blood), [roof lines](../src/roof_lines.blood) and [equipment](../src/rooftop.blood). The author matched the outline and successive levels, then read opening widths, fin spacing, setbacks and roof edges from the scaled references. A horizontal slice locates the recessed door. The probe compares selected faces against oriented samples and reports support and spread. Use a second view to check ambiguous edges. A shadow can look like a joint. Repeated spacing and missing edges require judgment.

For another building, set a local datum in metres, orient the front, choose new drawing extents and adapt the reference views. Build a fresh `bm_survey_drawing.Drawing` or edit extracted JSON. Label observed, inferred and symbolic geometry separately. In the recipe `local` maps the reference mesh into drawing space. `pose.json` maps the camera rig into that mesh. Keep them in that order. If the upright assumption fails, supply an initial quaternion, translation and scale in `initial` or establish control first. Use the library directly for other resolutions and lenses. This example expects the 4096 × 3072 JPEG set and its matching camera dimensions.

## Assemble and review

```sh
"$v" --prepare "$recipe/flat-roof.json" cameras.txt images.txt raw.ply tex.jpg pose.json report.json drawing.json site.bmd DJI_*.JPG
"$v" --contact "$root/docs" site.bmd pairs.png
"$v" --overlay site.bmd overlay
"$v" --audit site.bmd > anchors.csv
"$v" --lines site.bmd extracted.json
"$v" --revise site.bmd extracted.json copy.bmd
cmp copy.bmd site.bmd
"$v" --assets "$root/docs" --open site.bmd
```

The recipe requires agreement of at least 0.55 at the check resolution, at least four held-out checks and a projected building area of at least 32% in a 160 × 120 buffer. The selection step prefers good coverage and distinct views. If too few qualify, inspect the rejected evidence before adjusting the sample count. Check all pairs, especially glazing and oblique views. `--audit` checks the annotated anchors against the independently stored range buffers. It does not validate unseen walls.

The browser opens only the bounded BMD file. There is no inference service or rendering dependency on the original mesh. The package contains 1024 × 768 photos, thumbnails, depth records, the editable drawing and camera metadata. A repeated local build from the verified inputs reproduced the station report and the 4,337,704-byte sample exactly. Camera matching, projection and tour selection are deterministic for those inputs. Selection of landmarks, interpretation of a trace, source permissions and final review remain human decisions.
