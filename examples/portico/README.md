# Portico

A Blood study of what a group of photographs can support on paper. It reconstructs the National Building Museum in Washington, DC, with separate camera fits inside the Great Hall and on the street. It also tests the west entrance against a historical photograph. Four registered plans supply an interactive reconstruction with a separately inferred balcony and roof.

The [source list](Sources.md) identifies the photographs and historical drawings. Supply your own copies of the source images as separate inputs. Measurement and rendering work offline. For a first run with no external images, try [two registered scans](../plan_trace) or [check the photographic fit](#check-the-fit-without-an-image-pack).

## Trace a plan or photograph

Start with [the field guide](GUIDE.md). It gives the commands for extracting the embedded scan, entering a real scale, fitting and checking a single photograph plane, producing CAD layers and issuing an A1 sheet. The examples use full-resolution public records and two buildings. Start with a copy of [the first story recipe](recipes/118.txt) for grey paper or [the east elevation](recipes/east.txt) for clean black ink. Replace both the crop and scale coordinates for a new drawing.

Use the [shared tracing and registration libraries](../../docs/guides/plan-tracing.md) for a new application. The [Portico study](../portico_study) supplies the measured observations, building details, inspection views and tour. The native CLI and named study recipes live here. [Portico Surface](../../web/portico_surface) packages the same Blood drawing desk as a browser module. The offline comparison viewer and editor run through the shared surface loader.

| Job | Commands |
| --- | --- |
| Check a threshold, trace both ink edges and tile the source | `--mask`, `--trace`, `--source` |
| Draw one sheet, make a book, inspect the scan, export a detail | `--sheet`, `--book`, `--review`, `--archive`, `--cad` |
| Redraw a named example and check omissions | `--draft`, `--gaps`, `--lines`, `--rulers`, `--ovals` |
| Author using a crop or saved project | `--workshop`, `--desk`, `--objects`, `--project`, `--issue` |
| Fit a plane, extract details and return the drawing to a photograph | `--rectify`, `--relief`, `--witness` |
| Sample a named archive in native Blood | `--timings`, `--orbit-timings`, `--film` |

Use `--review` or `--workshop` on arbitrary source images after calibration. The named museum and memorial editions expect specific registered crops. `--draft` is a library of manually constructed studies. The general editor and pick list format are the tools for drawing new buildings.

## Register and assemble

Use `--register` for paired reference and check points. `--stack` packages two plates for comparison. For a project of your own use `--storeys` with calibrated Workshop drawings and one map per subsequent floor. The [two-floor exercise](GUIDE.md#take-your-own-floors-into-blueprint-studio) includes editable column picks on two real drawings. `--solids` locates filled profiles and `--isolate` extracts a reviewed selection.

For the museum, create the eight drawing pairs in [the guide](GUIDE.md#rebuild-the-museum-files). The native CLI and browser surface use the same model and projection in `portico_study`. The model shares `bm_map_plans` with Blueprint Studio. `--building` emits the assembly OBJ, 3D DXF, floor and opening inventories and an editable `.blueprint.json` project. `--model-views` and `--tour-still` render reference views. `--opening-views` gathers the associated scan excerpts into 12 pages. `--camera-views` checks the assembly in each of the eight photographic views. The 88-second museum `--film` stream is RGBA, 1,920 × 1,080 at 30 frames per second. For `--film` and `--tour-still` use the image directory `"$PACK/Images"` as the last argument to include the visitor comparisons. For `--archive` append the enclosing folder `"$PACK"` so the viewer includes `Sources.md` with the images. Use `--timings` for the corresponding native measurements at 1,280 × 720.

Use `--elevations street.bmd gable.bmd museum_folder` to attach both rectified exterior drawings. Press **N** in 3D to check a wall drawing in place and **J** to walk the gallery openings. The guide covers the optional photo packets, their limits and credits.

Open the assembled building with **3D site** or **Z**. Drag to orbit, hold Shift to pan, and scroll or pinch to zoom. In the model, keys **1** through **5** change the display. Click a face, press **C** to orbit the point and press **Enter** to see it on the source sheet. Press **J** to follow a row of gallery openings, **L** to check an interior photograph or **P** to play the tour. The [assembly guide](GUIDE.md#10-assemble-the-building) explains which parts rely on photographs and estimates.

## Check the fit without an image pack

Run from the BloodMagic root with Blood 0.0.26.

```sh
blood pkg fetch
mkdir -p work
blood test examples/portico_study
blood build --release portico.main -o work/portico
work/portico --help
work/portico --hall
work/portico --street
work/portico --csv
work/portico --csv-street
```

The numerical work uses the manually recorded observations in `observations.blood` and `street.blood`. It jointly fits camera position, orientation, focal length, a radial lens coefficient and architectural dimensions. The robust loss omits all check marks. The tests displace those observations by more than a thousand pixels and verify that the solution is unchanged. The normalized image width for these cameras is 1,200 pixels.

One scale is given in each solve. The giant orders stand 75 ft high. The long exterior face measures 400 ft. The published hall sizes and the 1883 design are comparison data. Repetition, symmetry and visibility limit what the fit can resolve. A CAD drawing may contain both measured and inferred strokes. Inspect its layer names.

## Rebuild the photographic study

Supply the path to a private review pack with `Sources.md` and `Images/`. The image folder contains the eight named camera JPEGs, the historical plan, a separate west entrance photograph and the extracted plan ink in `west.bml`. The entrance photograph and its trace are specific to A-501. The app checks the packed scan dimensions and every segment before it uses them.

```sh
export PACK="/path/to/review-pack"
export OUTPUT="/path/to/working-directory"
mkdir -p "$OUTPUT/CAD" "$OUTPUT/SVG" "$OUTPUT/Wireframes"
blood --frozen build --release portico.main -o "$OUTPUT/portico"
"$OUTPUT/portico" --export "$OUTPUT" "$PACK/Images/west.bml"
"$OUTPUT/portico" --door-report "$PACK/Images/west.bml"
"$OUTPUT/portico" "$PACK/Images" "$OUTPUT" --desk
"$OUTPUT/portico" "$PACK/Images" "$OUTPUT" --wire
"$OUTPUT/portico" "$PACK/Images" "$OUTPUT/entrance.png" --blue 7
blood --frozen build portico_surface --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o "$OUTPUT/portico.wasm"
"$OUTPUT/portico" --portable "$PACK" "$OUTPUT/portico.wasm" "$OUTPUT/Portico.html"
```

The host embeds the existing shared Blood surface loader, with the fonts, licences, photographic credits and compiled module. It opens from a file URL. The browser module receives input and sends RGBA frames and file downloads through the shared surface interface. All measurement, registration, drawing, exporting and playback code lives in Blood.

To regenerate the entrance linework, decode the Library of Congress TIFF to a flat 8-bit greyscale raster. Keep black ink at zero. Extract the 4,000 × 5,016 rectangle at (3,200, 860) from the 9,660 × 7,584 scan. Use the original orientation. Run `portico --trace-west west.gray west.bml`. The two-metre scale spans 1,310 source pixels. The three drawing scales are independent and each detail is excluded from the DXF.

For a reproducible frame sample of the separate photo study run `portico --profile "$PACK/Images" > native.csv`. It renders at 1,280 × 720. One warmup pass precedes three recorded passes. Timing includes drawing and excludes capture, CRC, OS display and the output file. Frames sample the tour every 250 ms of simulated time. Peak resident memory describes the whole process.

The earlier photo study also has a native movie path. `portico "$PACK/Images" - --movie` writes the photo-only tour to stdout at 1,600 × 900, packed RGBA, 24 fps. It has no audio stream.
