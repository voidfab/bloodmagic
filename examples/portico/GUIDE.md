# From visitor photographs to drawings and a 3D building

**Portico field guide** &nbsp; / &nbsp; BloodMagic &nbsp; / &nbsp; working at the scale of the original

A drawing can answer two different questions. *What did the drafter put on the page?* Trace the ink, including the thin strokes, counters and changes of pen width. *What was built?* Identify masonry, openings and levels, compare independent views and keep any unresolved portions open. Keep separate files for the two answers.

This walkthrough uses the Pension Building in Washington, DC, now the National Building Museum. The second exercise uses a different archive and building, the Lincoln Memorial. Neither study is an as-built survey. Check current conditions on site before using a dimension for design, construction or wayfinding.

**Choose a starting point**

For a checkout without the companion bundle, start with [the two-floor example](../plan_trace) and the [library guide](../../docs/guides/plan-tracing.md). You can also run the [camera fits](README.md#check-the-fit-without-an-image-pack) directly from recorded observations. See [source credits](Sources.md) to identify the original images. The downloadable records in step 2 work independently of the optional bundle.

* Start with the guided tour (`Portico.html?tour=1`) to see the same place on paper, in three dimensions and through a visitor's camera. It runs for 88 seconds. For just the model, go to the lift from plan to wireframe (`Portico.html?view=building&tour=1`). To inspect one detail, try [a matched photograph](#match-an-interior-photograph), [the south wall](#put-an-elevation-on-the-building) or [one opening on three floors](#compare-the-ink-with-a-printed-dimension).

* To see the assembled museum, choose **3D site** in **Portico.html**. [Read the controls](#10-assemble-the-building), [trace a filled shape](#separate-a-filled-wall-from-its-leaders) or [build a project from your own floor plans](#take-your-own-floors-into-blueprint-studio).
* With only the offline bundle, open **Workshop.html** in a desktop browser, then follow [the gate exercise](#7-trace-your-own-sheet-in-the-workshop). No account or server is needed. For an existing set, **Portico.html** and **Lincoln.html** are the two review desks.
* With a plan and scale, start at [the master](#2-prepare-a-full-resolution-master). For an oblique view, collect the controls in [step 1](#1-collect-views-and-freeze-a-hypothesis), then [rectify one surface](#8-work-from-a-photograph).
* For a short test with known dimensions, open `Starter/Readme.html` in the offline pack. It includes two views of the same fictional wall, the source files and a set of templates to copy. The illustrated guide has a printable field record on page 25.
* The names of the tools depend on the open desk. **G** opens the layer list in the Workshop and switches to a registered redraft in the archive. **T** finds a scale bar in the Workshop and opens the photo study in the museum archive.
* With multiple levels, [prepare each floor](#read-a-set-of-floor-plans), [align a pair](#align-two-floors-without-moving-their-drawings), [locate errors](#follow-the-longest-missed-stroke) and [separate the insets](#keep-two-scales-separate). The [edge pair](#fit-a-pair-of-edges) and [arch](#correct-a-crown-while-keeping-the-spring-points) exercises work with the offline files.
## 1. Collect views and freeze a hypothesis

Start a folder for each building. Inside it, keep `originals/` read-only, `work/` for conversions and calibrations, `proofs/` for overlays and `release/` for published drawings and credits. Save the original pixel dimensions, date, orientation, floor, photographer, URL and permission for each view. Keep a checksum when you can. Save an image only if you can use it. A review with a good angle can stay at its publisher.

| View to find | Mark first | Easy mistake |
| --- | --- | --- |
| Two corners from opposite sides of the street | Return walls, cornice and end bays | Counting a reflected or hidden window as a bay |
| A frontal elevation | Sill, spring, crown and jambs | Flattening a recessed door onto the wall |
| A visitor looking up through the hall | Columns, light pairs and gallery bearings | Using an exhibit or a temporary screen as structure |
| A view from another level | Same column centres, stair turns, open court | Drawing a mezzanine across a void |
| Dated plan, section and scale | Title block, revision and full bar | Using a scale from a detail inset on the main plan |

Record points before opening the plan. A useful ledger has one row per observation with `view, feature, x_px, y_px, plane, role, notes`. Use consistent identifiers, for example `north-left-jamb`. Give a concealed edge the status *unknown*. Include awkward corners in the check set. A dozen samples along one edge say very little about the opposite wall.

1. Draw a rough outline and count repeated bays separately in each view. Look for contradictory counts. Mark a few points near the image edges to expose lens distortion.
2. Use a known length in the same plane. With no defensible length, stop at proportions. For a perspective view, four non-collinear point pairs on one plane give a minimum planar fit. Use a spread of points, leave others out and test the projection on them. Recesses and returns need their own planes.
3. Save the estimate before reading the architectural sheet. Compare the printed grid, openings and spans with this frozen estimate. Keep the residuals even if you later redraw the geometry.
4. Mark the evidence behind each line. Use **observed** for visible image features, **documented** for a dated drawing, **inferred** for measured interpolation and **unknown** where neither reaches. Keep inferred lines on a separate layer. Leave unknowns open.

For the museum, five interior visitor images and three street views supplied the measured features. A separate [visitor account with a view up through the Great Hall](https://simplyheartfeltblog.com/dcs-national-building-museum-with-kids/) helped check the upper lights. That picture stays on the review site. The photographic estimate uses the [GSA column height](https://www.gsa.gov/real-estate/explore-historic-buildings/find-a-historic-federal-building/pension-building-national-building-museum-washington-dc) and the [museum's long facade](https://nbm.org/about/) as scale references. A length used to fit the drawing cannot also validate it.

**For a new building** change the observations as well as the calibration. The fitted bay and camera models in `examples/portico_study/src/` describe the museum. The scan commands below accept arbitrary buildings. They cannot infer an unseen floor from a photograph.

## 2. Prepare a full-resolution master

Run the commands below from the BloodMagic checkout. Keep that directory as the working directory so the renderer can find the fonts, licence files and shared browser loader. Use the pinned Blood toolchain, Poppler's `pdfimages` and `pdfinfo`, FFmpeg and curl. The CLI is native Blood. The optional portable viewer uses the same drawing code compiled to WebAssembly.

```sh
blood --version
blood pkg fetch
mkdir -p work/museum work/lincoln
blood --frozen build --release portico.main -o "$PWD/work/portico"
blood --frozen build portico_surface --target wasm32-unknown-unknown \
  --emit cdylib --release --opt 3 -o "$PWD/work/portico.wasm"
```

Use the largest first-generation file you can obtain. Check for real vector paths before rasterising a PDF. A born-digital CAD drawing may already contain the paths you need. On a scan, reading the embedded image avoids losing narrow hatch lines to a screen-size preview. Page numbers below count PDF pages from one, including covers.

```sh
curl -fL 'https://tile.loc.gov/storage-services/service/gdc/gdcscd/00/53/89/56/41/7/00538956417/00538956417.pdf' \
  -o work/museum/report.pdf
pdfimages -f 18 -l 18 -list work/museum/report.pdf
pdfimages -f 18 -l 18 -j work/museum/report.pdf work/museum/first
ffmpeg -v error -i work/museum/first-000.jpg -frames:v 1 \
  -pix_fmt gray -c:v pgm -y work/museum/first.pgm
```

[Sheet 118 on page 18](https://tile.loc.gov/storage-services/service/gdc/gdcscd/00/53/89/56/41/7/00538956417/00538956417.pdf#page=18) is a design dated 27 March 1883. Verify **10,344 × 6,119** pixels before copying coordinates. Open the master at 1:1. Check the orientation, paper tone, ink and the scale bar. If the master differs, record your own coordinates. On split pages, join all tiles at original resolution first. For a phone photo of a sheet, correct lens distortion and rectify the paper before tracing. A single scale cannot correct a tilted or stretched sheet.

Portico reads **P5**, 8-bit grey with maximum value 255, darker ink on lighter paper. Keep the image unscaled. For a negative, convert with `-vf negate` and inspect it again. Use one file per drawing scale. Separate any insets you intend to measure. An overview may retain the insets for context.

## 3. Read the bar before cleaning the ink

Both the crop and the bar use the **full original image**, in pixels from its upper left. X increases right, Y increases down. A pixel centre is `(column + 0.5, row + 0.5)`. The bar may be in the margin outside the crop. Read the middle of each tick line at the same height. The museum bar has a subdivided interval to the **left of zero**. Counting from its left edge would turn a 60-foot interval into a supposed 50-foot interval.

Use the following three rows as a template. Save them as `work/museum/settings.txt` or copy the supplied recipe.

```text
# Left top width height
560 530 9160 5056
# Start X Y, end X Y, length in metres
4548 3152 5626 3154 15.24
# Radius contrast black dust error
28 30 116 0 0.33
```

```sh
cp examples/portico/recipes/118.txt work/museum/settings.txt
work/portico --mask work/museum/first.pgm work/museum/settings.txt work/museum/ink.pgm
```

The density is `hypot(5626 − 4548, 3154 − 3152) / (50 × 0.3048)`, or **70.7350 px/m**. At this scale one sample represents about 14 mm on the drawing's subject. Half a pixel of tracing precision does not make a 19th-century pen mark accurate to seven millimetres. Check another marked length on each axis and avoid measurements across folds. The single density scales both axes equally. It leaves rotation, shear and paper distortion in place.

| Setting | How to adjust it |
| --- | --- |
| Radius | Radius in pixels of the local paper sample. Try 28 for mottled grey paper. Set 0 for a clean black and white survey. |
| Contrast | Required darkness below the local mean. Increase it to reject paper texture. Reduce it if fine hatching or weak dimension arrows vanish. |
| Black | Always keep greys darker than this threshold. Raising it recovers broad black walls, but can fill small gaps. With radius 0 this is the only threshold. |
| Dust | Minimum area in square pixels of a ring to keep. Start at 0. Small punctuation and narrow counters can look like dust. |
| Error | Maximum simplification tolerance in crop pixels. Begin near 0.33 for grey paper. Use a smaller value if curves flatten. The simplifier also checks the sequence of underlying grid crossings. |

Pick three test areas before tuning. Look at a dark wall, the faintest marks you need and the whitest empty patch. Inspect the mask at 100% and again at high zoom. The bore of a column, the gap between parallel lines, the centre of a letter O and the last tread at a landing should remain distinguishable. A local threshold can pick up a fold or lose faint pencil. Keep a bad proof alongside the corrected one with one changed parameter at a time.

## 4. Trace, print and compare

```sh
work/portico --trace work/museum/first.pgm work/museum/settings.txt work/museum/118
work/portico --source work/museum/first.pgm work/museum/settings.txt work/museum/118.bms
work/portico --book work/museum 118 work/museum/first-blue.pdf blue
work/portico --sheet work/museum/118.bmt "FIRST STORY" work/museum/first-print.pdf print
work/portico --review work/museum/118 "FIRST STORY" work/portico.wasm work/museum/first.html
work/portico --cad work/museum/118.bmt work/museum/gate.dxf 3900 276 1170 1030
```

* `--trace` accepts an output **stem**. It writes closed contours to `.bmt`, a vector `.svg` and a comparison report `.csv`. The paths follow the ink along both sides of each stroke. Holes retain their opposite winding. The result includes lettering, hatch and surviving blemishes.
* `--source` creates the tiled comparison image. Use the same master and recipe. The grey tiles in the viewer use JPEG for compactness. Binary detail tiles preserve the two tones. The vector extraction uses the original PGM. Inspect the master for final decisions on a faint line.
* `--book` knows the named historic sheets. For a new building use `--sheet` with a short title and `blue` or `print`. Print the A1 PDF at actual size. Check the printed bar with a ruler before using the nominal scale.
* `--review` takes the common stem of the `.bmt` and `.bms` pair. Open the HTML locally. This single-file desk contains fonts, drawings, comparison tiles, WebAssembly and the shared Blood surface loader. Use a distinct filename for each version of a calibration.
* `--cad` uses a **crop-relative** detail window in pixels. For the example the upper left in the original is `(560 + 3900, 530 + 276)`. Omit all four window arguments for a full sheet. The drawing uses metres, positive Y up, with the origin at the lower left of the full crop. Cropped fragments keep their positions. Drawings on different sheets still require registration.

### What to check in the desk

Use **1** for the vector trace and **2** for the scan. Choose **3** and drag the divider over a fine line. Switch to **4** to check the orange contour against the page. Pan with a drag, zoom at the pointer with the wheel or pinch and return to the whole plate with **F**. **A** and **B** centre two details. **M** starts the two-point ruler. **U** changes units. **L** changes paper. **V** downloads the SVG. Zoom in for a small **D** detail DXF. **P** plays the inspection. Use **Esc** to stop.

In a complete archive, left and right select sheets. In the museum set, **[** and **]** step through the registered levels. This is a visual alignment using the perimeter, so check local landmarks again on each floor. **T** switches to the photographic study when it has been included. A generic single-sheet desk has no museum photos.

### Read the report honestly

For sheet 118, expect a **9,160 × 5,056** crop. The reference conversion yields 20,753 closed rings and 662,488 vertices. Different JPEG decoders can change pixels. Inspect the mask even if the counts agree.

* `common_px` counts selected samples filled by the contour. `missing_px` and `extra_px` count omitted samples and new fill. Precision is `common / (common + extra)`. Recall is `common / (common + missing)`. Ink IoU is `common / (common + missing + extra)`.
* The example has 3,946,897 common, zero missing and zero extra. This checks the path conversion against the **chosen mask** only. A missing stair in the mask will still be missing in the trace even with a perfect score.
* Compare the SVG in a second viewer. Check counters, outer boundaries and stroke widths. Inspect a PDF with `pdfimages -list work/museum/first-blue.pdf`. A vector plate should have no image rows. Check the DXF units and one distance in your intended CAD reader. Large plans can have millions of line segments.

## 5. Repeat on a different building

This time use the Library of Congress [HABS DC-3, Lincoln Memorial, east elevation](https://www.loc.gov/resource/hhh.dc0472.sheet/?sp=13). The drawing is clean black on white. The scale is **outside** the elevation crop. There are two bars, one metric and one imperial, so reserve one as a check.

```sh
curl -fL 'https://tile.loc.gov/storage-services/master/pnp/habshaer/dc/dc0400/dc0472/sheet/00013a.tif' \
  -o work/lincoln/east.tif
ffmpeg -v error -i work/lincoln/east.tif -frames:v 1 \
  -pix_fmt gray -c:v pgm -y work/lincoln/east.pgm
cp examples/portico/recipes/east.txt work/lincoln/settings.txt
work/portico --mask work/lincoln/east.pgm work/lincoln/settings.txt work/lincoln/mask.pgm
work/portico --trace work/lincoln/east.pgm work/lincoln/settings.txt work/lincoln/east
work/portico --source work/lincoln/east.pgm work/lincoln/settings.txt work/lincoln/east.bms
work/portico --sheet work/lincoln/east.bmt "EAST ELEVATION" work/lincoln/east.pdf blue
work/portico --review work/lincoln/east "EAST ELEVATION" work/portico.wasm work/lincoln/east.html
```

The east recipe crops `1120 2940 15392 6160`. It calibrates from `(13412,10628)` to `(15060,10629)` over 10 m and uses `0 1 128 0 0.46`. That gives 164.8000 px/m. The withheld 30 ft bar runs approximately 1,497 px between X 2,208 and 3,705. Dividing by 164.8000 gives 9.084 m against 9.144 m, about **0.66% short**. This is a discrepancy between the two printed bars. Keep the original 10 m calibration, write the discrepancy down and investigate local distortion or the original artwork before claiming tighter accuracy.

## 6. Make the schematic editable

Use the trace as a locked registration layer. Start with the largest wall faces, then draw the reveals, window breaks and landings. Split a wall at each opening. Construct each return from its own evidence. When you can see both ends and the centre of a rounded recess, use the three points to fit an arc. Check the crown against the scan. Confirm the count of treads before regularising their spacing.

Keep the outlines of the physical elements separate from hatch, dimensions, axes and labels. A stroke in a handwritten dimension is a real part of the facsimile, but should never become a wall. Keep dashed or overhead lines distinguishable. Use a separate layer for each interpretation you might later need to hide. Trace a repeated arch once, place copies against their own centre marks and measure the residual at the outer bays before accepting the array.

For several floors use two widely separated perimeter corners to align the sheets, then check the other corners, a stair and an interior support. Record the transform for each level. Keep the original drawing coordinates intact. Where plans disagree by date, publish the variants separately. Only infer a floor-to-floor height from a compatible section or a measured vertical.

### Reproduce the first four redrafts

In the museum archive, select the foundation, any of the three stories, the section or the entrance. Choose **Redraft** or press **G** without losing the zoom. Use **Compare** for a wipe, then **Overlay** for a registration check. Click a layer to hide it. Shift-click to isolate it. Choose **Show all** to restore the set. On a narrow screen choose **Layers** and then **Done**. **D** exports visible object layers as a whole-sheet metric DXF. **V** exports an illustrated SVG retaining the sheet frame and key. Switch back to **Ink trace** for the original paths or a clipped detail DXF.

Run the first two lines after step 4. The rest adds two sources from the [Meigs report](https://tile.loc.gov/storage-services/service/gdc/gdcscd/00/53/89/56/41/7/00538956417/00538956417.pdf#page=12) and [HABS DC-76](https://www.loc.gov/resource/hhh.dc0199.sheet.00001a/).

```sh
work/portico --draft work/museum/118.bmt gate work/museum/north-door
work/portico --draft work/museum/118.bmt plan work/museum/first-story
pdfimages -f 12 -l 12 -j work/museum/report.pdf work/museum/section
ffmpeg -v error -i work/museum/section-000.jpg -frames:v 1 \
  -pix_fmt gray -c:v pgm -y work/museum/section.pgm
work/portico --trace work/museum/section.pgm examples/portico/recipes/136.txt work/museum/136
work/portico --draft work/museum/136.bmt section work/museum/arcade
curl -fL 'https://tile.loc.gov/storage-services/master/pnp/habshaer/dc/dc0100/dc0199/sheet/00001a.tif' \
  -o work/museum/west.tif
ffmpeg -v error -i work/museum/west.tif -frames:v 1 \
  -pix_fmt gray -c:v pgm -y work/museum/west.pgm
work/portico --trace work/museum/west.pgm examples/portico/recipes/west.txt work/museum/west
work/portico --draft work/museum/west.bmt west work/museum/entrance
```

The first-story crop is the common origin for D-101 and D-401. Insert both at (0,0) with unit scale. D-401 magnifies the **north gate**. D-501 shows the **west entrance** from a separate survey. Do not use either as an enlargement of the other.

| Sheet | Starting trace | Objects in this edition | Independent feature to inspect |
| --- | --- | ---: | --- |
| D-401, north gate at 1:40 | 118 | 940 | Opening dimensioned in two halves of 5 ft 6 in, lift beside the stair |
| D-101, first story at 1:200 | 118 | 9,867 | Turns and individual treads at the east and west ends |
| D-201, section at 1:125 | 136 | 5,680 | Recessed windows disappearing behind columns |
| D-501, west entrance at 1:20 | DC-76 sheet 1 | 20,087 | Separate centres of fanlight and stone arch, 1:5 hinge detail |

Every `--draft` writes a DXF, SVG, blue and white vector PDFs and a `-check.svg` with a companion CSV and a ranked `-offsets.csv`. The names select reconstructions specific to these drawings. On another site use the following method to author new geometry.

### Start with the difficult junction

1. Choose a door jamb with a return and a visible stair. Check the evidence on both sides. For the north gate, crop a working reference at (4350,780) on the full first-story scan. Its local (0,0) is (3790,250) after subtracting the main crop origin (560,530). Add this offset **once**. A point placed at (683,340) on the detail goes to (4473,590) on the plan.
2. Begin a separate polyline for each connected piece of masonry. Draw its outer face, follow the reveals and close along the inside face. Fill only that polygon. Check a pair of adjacent openings with hatch hidden. A hatch line crossing clear space usually means the boundary is wrong.
3. Record the first, last and intermediate treads. On the original, two halves of 5 ft 6 in make an 11-foot opening. The gate spans roughly 236 pixels or 3.34 m against the independent 50-foot bar. Eleven feet is 3.3528 m. Keep the residual and the uncertainty in exactly which edges were picked. Never adjust the bar until the check disappears.
4. In section, use centres picked for each bay. Draw circular heads to the measured spring and crown. Cut the recessed arch off at each foreground column. On the entrance, I initially put both the fanlight and the stone ring on the same centre. In the rotation-corrected frame the stone ring centres near (2035,2571.5) and the fanlight near (2034,2499). The difference is easy to miss in a full-page view.
5. For brickwork, select a narrow, unobstructed face in the rectified view. Sum dark pixels along each row and group adjacent peaks. Mark the centre of each bed. In the strip between successive beds, leave a margin of five pixels, then repeat down columns to find joints. Start around two-thirds coverage. Inspect the first and last course, and stop against each return. Adjust the fraction if the joints are broken or texture dominates. See `profile_ink.blood` and `west_brick.blood`.
6. Keep image texture, carved relief and stippling separate. For a fine ornament, a centreline can be much lighter than a pair of ink edges. Test this independent command on the wagon frieze or the stair. It accepts any cropped trace.

```sh
work/portico --lines work/museum/west.bmt work/museum/frieze.dxf 394 514 3286 582 1.25 6
work/portico --lines work/museum/118.bmt work/museum/stair.dxf 4700 304 702 985 0.9 8
```

The rectangle uses crop-local pixels. The final two values give simplification tolerance in pixels and the minimum number of centre-path samples to keep. The optional defaults are 1.1 and 5. Keep each patch at or below 4,194,304 samples. The thin-line result can break at intersections or retain dots. Treat it as a guide. Use `--cad` if both sides of the original stroke matter.

### Read the alignment map

Sample the redrawn lines at intervals of at most two crop pixels. Centre a square on each containing pixel, then grow it until it contains ink. The CSV weights the samples by their share of the line length. Teal marks distances up to 3 pixels, cream 4–6, orange 7–12 and red more than 12. Regenerated hatch and automatically thinned sculpture are excluded. The thresholds are in pixels. A pixel covers 14.1 mm on sheet 118, 10.9 mm on sheet 136 and 1.5 mm at the entrance.

| Linework | First pass within 3 px | Revised within 3 px | Correction |
| --- | ---: | ---: | --- |
| First story | 79.117% | 99.858% | Measure returns, openings and individual stair runs |
| Treads alone | 52.928% | 99.992% | Replace the uniform array with observed spacing |
| Section | 84.968% | 99.332% | Recheck the bearings, piers and lines behind the arcade |
| Entrance | 96.821% | 98.905% | Refit the glazing and trim the lowest brick courses |

Read each warm cluster in the scan. Keep a straight edge straight when the paper wrinkles. Inspect omissions by switching the redraft off and reading the **entire** original one bay at a time. A missing wall contributes no samples. A handwritten note or a hatch line can make a misplaced edge look close. These percentages describe proximity to ink, never building accuracy or coverage.

### Check the reverse direction

```sh
work/portico --gaps work/museum/118.bmt plan work/museum/orphans
work/portico --gaps work/museum/136.bmt section work/museum/section-review
work/portico --gaps work/museum/west.bmt west work/museum/entrance-review
```

The previous check started on each redrawn edge. This one starts on the original ink. The PNG keeps the full working grid. White is a sampled drawing line. Blue-green is ink within a three-pixel square radius of the sampled lines. Orange is ink farther away. The drawing is sampled at half-pixel intervals or closer before dilating by three pixels in each direction. Here we keep **all** the drawing layers, including regenerated hatch. Hidden layers in the Workshop cannot explain marks in the image.

Open the CSV and sort the 256-pixel tiles by longest uninterrupted horizontal or vertical run. Look first for an extended warm line beside an apparently correct wall. Check it on the master. An orange hatch, signature or dimension is often a deliberate omission. An entire omitted return, threshold, or detail on a separate scale deserves a second look. Do not interpret the orange share of a page as the missing share of the building. In the Workshop, **X → Ink gaps PNG** and **Ink gaps CSV** run this check on the visible layers of any project.

### Check for another scale inside the plan

The largest orange patch on drawing 118 includes two **sections through flues** and a wall plan. They occupy the open court only as illustrations. A nearby column and its centre line belong to the full floor plan. Using the main bar for the inset would enlarge its dimensions by a factor of 2.64.

Extract the inset again from the master. The second calibration runs right to left in the original, from zero near (3231, 3470) to ten feet near (2662, 3468). Our recipe records the opposite order. Exclude the subdivided foot beyond zero. The density is 186.681 px/m. In the new crop compare the two vertical bearing faces near (199.5, 698) and (426.5, 698). Their distance of 227 pixels reads 1.216 m against the written 4 ft or 1.2192 m. The line thickness is several pixels.

```sh
mkdir -p work/flues
work/portico --trace work/museum/first.pgm examples/portico/recipes/flues.txt work/flues/inset
work/portico --workshop work/museum/first.pgm examples/portico/recipes/flues.txt \
  work/portico.wasm work/flues/Practice.html work/flues/blank.bmd
work/portico --objects work/flues/blank.bmd flues work/flues/Built.bmd
work/portico --project work/flues/Built.bmd work/flues/Flues
work/portico --draft work/flues/inset.bmt flues work/flues/vent
work/portico --gaps work/flues/inset.bmt flues work/flues/proximity
```

Use **O** to load `Built.bmd` in `Practice.html`. Hide CUT-HATCH. The outlines stop where the drafter broke the wall. Only the fill algorithm uses a temporary closing line. Inspect the change in bearing below the cellar, the two air arrows and the paired supply and return circles. Check the corner of the inset against the main drawing before interpreting a partial column. Keep each scale in its own CAD file.

### Preserve the ink in a dashed line

A repeated pattern on a hidden line tells the reader what the line means. Sometimes you also want the actual marks, including the small last dash near an end. Keep the long, conventional line on HIDDEN if that is sufficient. Use DASHES when a reconstruction needs the original spacing.

1. In the offline pack open `Exercises/Flues/Dashed.html`. This holds one line at the lower edge of the wall plan. Choose **4** (overlay), **R** (fit objects), **E** (select), then click the long orange line. Use **6** or **Read dashes**. The status should report **34 dashes**. Press **Z** once to return to the guide and **Y** to repeat. Use **G** to hide and show DASHES. Each mark is an editable line.
2. To draw your own, start with **L**. Put a loose line through the centres of the strokes. Allow a few pixels before the first and after the last. Turn snapping off with **S** if an existing endpoint pulls the guide away. Start and end inside the crop. Keep the guide within about three pixels. A joined line is protected. Work on a separate guide.
3. Zoom to both ends and each crossing. A wide junction can interrupt a stroke. A speck can resemble a short dash. Compare with **2** (scan) and **4** (overlay). Save the result as a new project. Use **D** for the DXF. Change the pen on a selected line only when you intend to change its layer.
4. Try the whole set of six guides, using the same crop and separation that you used for the flues. Each row is `x0 y0 x1 y1` in crop pixels. The returned CSV also opens with **O** in a blank Workshop. Avoid adding it to the finished drawing, which contains the same strokes.

```sh
work/portico --dashes work/flues/inset.bmt examples/portico/recipes/flue-dashes.txt work/flues/Dashes.csv
work/portico --objects work/flues/blank.bmd work/flues/Dashes.csv work/flues/Marks.bmd
work/portico --project work/flues/Marks.bmd work/flues/Marks
work/portico --objects work/flues/blank.bmd examples/portico/recipes/dash-guide.csv work/flues/Guide.bmd
work/portico --desk work/flues/Guide.bmd work/portico.wasm work/flues/Dashed.html
```

**Acceptance check.** Expect 111 lines. The reader needs at least three dashes across 40 or more pixels. It samples across the guide in half-pixel steps. A mark needs at least five readings. A short break of up to two readings may be bridged. If the result is ambiguous, split the guide away from a junction, adjust it or trace the dashes individually.

**A second check on the same sheet.** Near x = 895 in the right pipe grille a pale stripe interrupts the marks. Compare the bands on both sides. The drawing leaves space where the scan does not establish another bar. Preserve that uncertainty in the notes.

### Read a set of floor plans

Each floor has a different origin and its own bar. Use the *number on the drawing* as the key. For the 1883 report the PDF page numbers are 16, 18, 20 and 22. Keep every master image intact. In the example below each call to `pdfimages` starts at image 000 because we extract a single page at a time.

```sh
pdfimages -f 16 -l 16 -j work/museum/report.pdf work/museum/p082
ffmpeg -v error -i work/museum/p082-000.jpg -frames:v 1 \
  -pix_fmt gray -c:v pgm -y work/museum/p082.pgm
work/portico --trace work/museum/p082.pgm examples/portico/recipes/082.txt work/museum/082
work/portico --source work/museum/p082.pgm examples/portico/recipes/082.txt work/museum/082.bms
work/portico --draft work/museum/082.bmt cellar work/museum/cellar
work/portico --gaps work/museum/082.bmt cellar work/museum/cellar-gaps
work/portico --dashes work/museum/082.bmt examples/portico/recipes/cellar-dashes.txt work/museum/footprints.csv
pdfimages -f 20 -l 20 -j work/museum/report.pdf work/museum/p131
ffmpeg -v error -i work/museum/p131-000.jpg -frames:v 1 \
  -pix_fmt gray -c:v pgm -y work/museum/p131.pgm
work/portico --trace work/museum/p131.pgm examples/portico/recipes/131.txt work/museum/131
work/portico --source work/museum/p131.pgm examples/portico/recipes/131.txt work/museum/131.bms
work/portico --draft work/museum/131.bmt second work/museum/second
work/portico --gaps work/museum/131.bmt second work/museum/second-gaps
pdfimages -f 22 -l 22 -j work/museum/report.pdf work/museum/p142
ffmpeg -v error -i work/museum/p142-000.jpg -frames:v 1 \
  -pix_fmt gray -c:v pgm -y work/museum/p142.pgm
work/portico --trace work/museum/p142.pgm examples/portico/recipes/142.txt work/museum/142
work/portico --source work/museum/p142.pgm examples/portico/recipes/142.txt work/museum/142.bms
work/portico --draft work/museum/142.bmt third work/museum/third
work/portico --gaps work/museum/142.bmt third work/museum/third-gaps
```

| Drawing | Lower-left CAD origin on the master, X and Y down in px | Pixels per metre | What to verify |
| --- | --- | ---: | --- |
| D-100 · 82 | 598, 5518 | 68.636 | The 76 pads around the court include four larger corners. The note excludes a cellar under the north range and parts of the ends. |
| D-101 · 118 | 560, 5586 | 70.735 | The north and south gates differ. Projecting piers stop at reveals. |
| D-102 · 131 | 528, 5598 | 70.801 | The 26 large room profiles are slightly oval on paper. Check the two thin lines projecting beyond each jamb. |
| D-103 · 142 | 580, 5516 | 70.737 | Several wall stubs stop short of the corresponding inner partition. Keep the space between. |

In the two upper plans, read vertical and horizontal reference lines separately. Count the steps on a flight between the landing and the **first wavy line**. On 142 the two banks at the west end each show 25 treads. The east end shows 19 per bank. On 131 a waved line at Y 735–746 crosses the north stair between the landing and the straight runs. The 15 straight strokes in each bank belong on TREADS. The wavy break goes on SYMBOLS. Exposing that layer should never change the number of stairs.

### Read the dashed footprints

Count the 76 small pads around the court first. Then look closely at the **two rows of four** much larger dashed outlines at about x = 3,300 and 5,830. They cross details drawn to another scale. At the bottom of the west row a drafter has written 13 ft in both directions. At the main scale that gives 272 px rounded. The three clear sides at that location span approximately 270–273 px. This is an independent check on the interpretation.

Follow the original dashes. Stop at any change of scale or title. On the west side of the bottom square a small detail hides part of the stroke. Leave the interruption open. The sample set in `footprints.csv` has 294 strokes in the DASHES layer. The positions belong to the full cellar crop. Keep this table as a reference. Opening it inside the flue detail would put the coordinates in the wrong frame.

### Inspect a point on the original

A number from an offset report is in **crop coordinates**. Make a working copy by cropping the master exactly as specified by the first row of its recipe. Keep the crop at native resolution. A second conversion to another size would invalidate the saved coordinates. The final number in each `--grid` command is the **display width** of the labelled PNG. The printed coordinates stay in the input image’s pixels.

```sh
ffmpeg -v error -i work/museum/p082.pgm -vf crop=9184:4992:598:526 \
  -frames:v 1 -pix_fmt gray -c:v pgm -y work/museum/local082.pgm
ffmpeg -v error -i work/museum/p131.pgm -vf crop=9340:5104:528:494 \
  -frames:v 1 -pix_fmt gray -c:v pgm -y work/museum/local131.pgm
ffmpeg -v error -i work/museum/p142.pgm -vf crop=9232:5056:580:460 \
  -frames:v 1 -pix_fmt gray -c:v pgm -y work/museum/local142.pgm
work/portico --grid work/museum/local082.pgm work/museum/north-lift.png 3950 868 500 512 832
work/portico --grid work/museum/local082.pgm work/museum/south-lift.png 4685 3631 584 504 924
work/portico --grid work/museum/local131.pgm work/museum/end-sills.png 8816 610 346 716 640
work/portico --grid work/museum/local131.pgm work/museum/break.png 4850 619 700 223 1200
work/portico --grid work/museum/local142.pgm work/museum/rail.png 7305 3000 670 608 1100
```

Read the unlabelled scan again before keeping a line. The grid itself can hide a thin stroke. In the Workshop press **Q** to toggle the coordinate guide.

* **Cellar.** One early pass read 99.736% within three pixels. The longest mistakes still crossed the north lift near X 4,202–4,254 and 4,281–4,333 at Y 1,174. Another crossed the south lift near X 4,811–4,869 at Y 3,804. I returned the north footing around the lift to Y 1,260 and the south one to Y 3,744. A better boundary can lower the total score.
* **Second story.** At an east sill with an outside face around X 8,995 I first assumed the pair sat 24 and 30 pixels inside. The scan puts them near 8,977 and 8,983, with a fine external setback near 9,029. Measure the two strokes, the projecting ticks and the continuous outer rule independently. A mirror of the west end misses them.
* **Third story.** At each corner check the small square plate, three concentric circles and adjacent grilles at working size. Subtract the union of the grille and pipe interiors from the hatch. Keep a tangent stroke. A line that merely crosses the symbol can be a wall return, so trim only the hatch layer.

### Find a repeated feature without imposing a grid

Choose an intact example surrounded by enough paper to distinguish it from a plain wall. For another site, make a text file. The first line is `left top width height search_radius` for the reference patch. Each following line is the predicted **top left** of the same feature elsewhere. Keep a separate file for each view and orientation. Feed the matching trace to the commands below.

```sh
work/portico --repeat work/museum/118.bmt examples/portico/recipes/first-court.txt work/museum/first-court.csv
work/portico --repeat work/museum/131.bmt examples/portico/recipes/second-court-n.txt work/museum/second-court-n.csv
work/portico --repeat work/museum/142.bmt examples/portico/recipes/third-court-e.txt work/museum/third-court-e.csv
work/portico --ovals work/museum/131.bmt examples/portico/recipes/second-rooms.txt work/museum/second-rooms.csv
work/portico --ovals work/museum/142.bmt examples/portico/recipes/third-columns.txt work/museum/third-columns.csv
```

The first example uses a 73 × 73 square at (1,635, 1,460) on 118. To recover a centre at (+36, +36), add that offset to each **matched** origin. A search compares small neighbourhoods of ink density by normalised correlation. Treat the score as similarity. Check any weak result, any close runner-up and any best match at the search boundary. Verify at least the two ends and the middle even for a clean run. Changing the radius cannot fix a reference taken from a different side of a column.

Try the last row in `third-court-e.txt`. Change the first line’s final number in a copy from 32 to 25. The initial guess (7,776, 3,191) stops at Y 3,216, exactly the edge. With 32 the better match is (7,776, 3,221). Compare both locations on `rail.png`. Add the landmark’s (+27, +44) to the second origin to read (7,803, 3,265). Check the neighbouring bay before copying its geometry. The winning score of 0.7864 is still a judgement call.

For curves, start from radii in **both** axes. On 131 the refined seeds reduced pooled RMS from 2.028 to 1.034 px on 3,522 reserved readings. I revisited the seeds, so these readings are a diagnostic on that drawing. Reserve an untouched sheet or a separate photograph for an independent test.

### Align two floors without moving their drawings

Pick two plans which describe the same building. Align their crops for **reading**. Keep the geometric differences intact in their own files. A shaft might change diameter or a wall might step back. A foundation can also project beyond the face of a wall above it. Warping the CAD to make every line meet would erase that evidence.

**Try the example.** In the offline bundle open `Portico.html`. Choose the first story, choose **Redraft**, then **Stack plans** or **K**. Select **3** in the right-hand panel to bring in the third story. The bottom row selects the active plan. The right-hand row selects its partner.

| Control in the stack | What to look for |
| --- | --- |
| **1** for both | Orange belongs to the active floor. Cyan belongs to the other floor. Common lines turn white on dark stock or black on light stock. |
| **2**, **3**, **4** | Show only the active sheet, drag a divider to compare, or show the other sheet on the active grid. |
| **G**, then **Hatching** in the redraft | Change between the traced ink and the structural interpretation. Turn the fill marks on when you need to check fine detail. |
| **J** or the right-hand floor control | Change the comparison. With only two plans, swap their roles. |
| **[** and **]** | Move the active floor while keeping the place under the centre of the view. |
| **I** | Compare a similarity against an affine fit. The two methods use the same points. |
| **H**, **N**, comma and period | Mark points, then visit the largest unused error and the other checks in order. A bar in the chart jumps to its check. |
| **Y**, then **K** | Download the ranked checks in active pixels. Leave the stack to review the single drawing. |

At a narrow width use **Stack** and **Inspect** above the drawing. The active scale, measurements and object exports are always those of the active floor, even when only the other floor is on screen. Switch roles before measuring the other one. If several lines appear missing after using layers in the redraft, leave the stack and choose **Show all**.

**The first inspection.** With the first story active and the third as the other floor, select Affine and press **N**. On the east row, the last large column is check row 80. Its first-story centre is (5881, 3293). The third-story pick (5951.3, 3271.7) projects about 13.1 px to the right and 12.0 px above that point. The two rings belong to the observed and projected centres. Record the difference. Do not copy a corrected location into the original.

### Make a point file for another building

1. Choose an already calibrated reference sheet. Confirm orientation with two different edges and an asymmetric feature such as the return of a stair. Correct a rotated scan before marking it. Treat a reversed copy with care.
2. In each native crop pick the **same physical point**. Examples include the centre of a round post, the intersection of two walls on the same face, or the axis of a long pier at an exterior wall. Avoid the edge of a thickened footing unless it truly is the same surface. Record the reason for each pick. Use the grid and the scan at high zoom.
3. Set a group aside **before fitting**. Spread both groups across the field. Include at least one remote corner and a feature different from those in the fit. Use four or more non-collinear fit rows and at least two checks. Avoid duplicate coordinates and repeated picks on one short edge. Do not replace difficult checks with easier ones.
4. Make a UTF-8 text file. First write `register` followed by moving width, moving height, reference width and reference height. Each remaining row gives its role, X and Y in the moving crop, then X and Y in the reference crop. Both origins are at the top left. Y increases down. Use decimal points. A comment starts with `#`. Up to 256 pairs and 32 KiB fit in one file. The sample below is a small arithmetic check.

```text
register 256 200 300 240
fit    10  10    18  32
fit   110  10   138  12
fit   110 110   148 102
fit    10 110    28 122
check  60  60    83  67
check  20  40    36  61
```

Try `work/portico --register points.txt work/check`. The affine map should predict (33, 57) for the last row. Its signed errors are −3 and −4 px. That one check misses by 5 px, the other by zero. The root mean square (RMS) over both checks is √(25/2), about 3.54 px.

**Reproduce the museum readings.** Run the following after tracing the four levels. The example uses the first story as the reference for each of the other floors. The `--levels` command supplies the museum measurements. The reusable `--register` command reads the plain-text measurements and independently reproduces the two tables. Supply the stems of the two BMT and BMS pairs to `--stack`. It creates a portable comparison from the actual traced ink.

```sh
mkdir -p work/registration
work/portico --levels 082 work/museum/118.bmt work/registration/082
work/portico --levels 131 work/museum/118.bmt work/registration/131
work/portico --levels 142 work/museum/118.bmt work/registration/142
work/portico --register work/registration/142.txt work/registration/replay
cmp work/registration/replay.csv work/registration/142.csv
cmp work/registration/replay-map.csv work/registration/142-map.csv
work/portico --stack work/museum/142 work/museum/118 work/registration/142.txt \
  work/portico.wasm work/registration/Compare.html
```

For your own pair, replace the two stems and the point file in the last command. Keep **moving first** and **reference second**. A crop size mismatch is rejected. Two same-size files in the wrong order can pass that test, so inspect a distinctive feature after opening the page. The standalone comparison opens with the reference active. It does not require a hard-coded building model.

### Read the registration report

* The `.svg` sheet shows the reference grid. Arrows start at the reference picks and point towards the projected positions. **Arrow lengths are exaggerated** by the factor below the diagram. The plotted numbers identify the five largest check errors. In the stack the two rings are drawn at true positions.
* The `.csv` gives the two picks, predictions, signed differences and distances. The companion `-map.csv` supplies two transforms. For a moving point (x, y), compute X = xx·x + xy·y + x_offset and Y = yx·x + yy·y + y_offset. Use original precision when chaining maps.
* A **similarity** uses translation, rotation and one scale. It keeps angles. Start here. An **affine** fit can also absorb different paper shrinkage along each axis or shear from the scan. Use it when you can see that distortion. Neither fit corrects a fold or a change to the building. A low residual on the points used to fit a model is insufficient.
* The museum example uses 42 fit points, alternating on the small arcade posts and on the outer faces. Fifty checks include 36 other arcade posts, all eight principal columns and six outer points. The box baseline is the older navigation method, matching the outside rectangles. All distances below are RMS in **first-story crop pixels**, with all check rows counted and none rejected.

| Moving sheet | Outer box | Similarity | Affine | Largest affine check |
| --- | ---: | ---: | ---: | ---: |
| 82 · Cellar | 18.64 | 9.84 | 9.30 | 23.17 |
| 131 · Second | 43.12 | 10.81 | 10.83 | 27.80 |
| 142 · Third | 50.11 | 10.13 | 8.17 | 17.74 |

For the second story, the similarity gives essentially the same result as the affine fit. Retain the simpler fit for a reading where angles matter. The desk offers a consistent affine comparison across the stack and lets you switch. When comparing two other floors it goes through sheet 118 and inverts the destination map. A sheet kept as the reference throughout avoids accumulating drift on a circuit. The RMS displayed in the desk is in the **current** active crop. A different active sheet changes both the residuals and their unit.

A misaligned detail can come from an offset in the scans, a changed design, damage to the paper or a poor point choice. Check whether several neighbours drift together. Compare alternate points and save both readings. Only a separate survey can settle an unresolved dimension.

### Follow the longest missed stroke

A whole-sheet average hides a short but important mistake. Each `--draft` writes a file ending in `-offsets.csv` with up to 64 of the longest sampled runs more than three pixels from ink. Read the layer, row, midpoint and two ends. Edge numbers start at one and can change on re-export. A run ends at an edge boundary, so a segmented curve can appear on several rows. A peak of 13 means **at least** 13 pixels. Use the coordinates to inspect the image, then check whether the line belongs at all.

```sh
work/portico --rulers work/museum/118.bmt examples/portico/recipes/first-bays.txt work/museum/first-bays.csv
work/portico --rulers work/museum/118.bmt examples/portico/recipes/first-ends.txt work/museum/first-ends.csv
work/portico --rulers work/museum/131.bmt examples/portico/recipes/second-corners.txt work/museum/second-corners.csv
```

* On 118 a room edge missed over 500 pixels of its stroke. Row 24 in `first-bays.csv` begins with (7,211, 1,125) and (6,673, 1,124). It finds Y 1,117.51 and 1,116.36. The check set supports 116 out of 118 slices, with an inlier RMS of 0.298 px. I moved the line and checked the walls at both ends.
* On 131 I drew an X by connecting opposite corners. In the original each diagonal ends in a different place. Row 1 in `second-corners.csv` starts near (435, 508) and finishes near (748, 1,045). Row 2 instead connects (436, 1,045) to (743, 504). Fitting eight strokes independently shortened the longest continuous miss from about 150 to 56 pixels before I revised the sills.
* On the west entrance the four shafts have **14** turns each. I read each turn at its own height and kept the different slopes of the shoulders. Compare the carved ends of the frieze with the straight courses above. I followed the first four-pixel run across three adjacent rows and stopped at gaps. A single bounding box had left a long straight line through empty paper.

**Try it offline.** Start on the blank gate in `Workshop.html` and import `Exercises/rough.csv` with **O**. Choose **X → Find offset** or press **]**. The first PROFILE miss is about 46 px long, centred near (442, 385). Use **[** for the previous one. Check the selected mark on **4** and press **N** to fit the isolated stroke. **Z** restores it. Export **Offsets CSV** before and after. The Workshop runs this check only on visible marks, including visible hatch. Hide any layer you want excluded. A saved selection alone does not change the drawing.

### Keep two scales separate

Plate 82 has a plan, two small wall sections, a vent plan and two bars. The little details are scattered across the page. Copying their rectangles onto one white working sheet makes them easier to read at their own scale. Each patch keeps its original pixels. Never measure **between** patches.

```sh
mkdir -p work/small
work/portico --mount work/museum/p082.pgm examples/portico/recipes/cellar-mount.txt work/small/sections.pgm
work/portico --trace work/small/sections.pgm examples/portico/recipes/cellar-details.txt work/small/sections
work/portico --draft work/small/sections.bmt details work/small/details
work/portico --gaps work/small/sections.bmt details work/small/review
work/portico --workshop work/small/sections.pgm examples/portico/recipes/cellar-details.txt \
  work/portico.wasm work/small/Blank.html work/small/Blank.bmd
work/portico --objects work/small/Blank.bmd details work/small/Fitted.bmd
work/portico --desk work/small/Fitted.bmd work/portico.wasm work/small/Sections.html
work/portico --project work/small/Fitted.bmd work/small/Sections
```

To adapt the mount, draw a box around each detail on a single master. Start a text file with `board_width board_height`. For each detail append `source_x source_y width height board_x board_y`. Keep 1–64 rectangles inside both images. Leave white gutters. Overlapping destinations are refused. The finished board can contain at most 8,388,608 pixels. Include the scale bar as its own patch. For another site replace the `details` answer with your own CSV or draw in the blank Workshop.

| Detail | Master rectangle, X Y W H | Paste at | Check |
| --- | --- | --- | --- |
| L–M and small vent plan | 2238 2900 1636 918 | 40 52 | Keep both ends of the bottom course. |
| I–K | 5762 2250 778 701 | 1684 128 | Trace faces, then the line below the bearing. |
| Section bar | 3790 3032 1408 52 | 544 1077 | Skip the divided foot to the left of zero. |

Translate each tick by subtracting the patch's source origin and adding its destination. Zero to twelve feet is X 3,782–4,468 on the cellar **crop**. Add (598, 526) to get the master coordinates. Subtract (3,790, 3,032) and add (544, 1,077). On the board that span runs from (1,134, 1,101) to (1,820, 1,102). Its 3.6576 m gives 187.555 px/m. The main cellar drawing uses only 68.636 px/m.

Open `Exercises/Sections/Sections.html` in the review pack. Hide the hatch, then inspect the four pipes and the fanned joints. A 1,616 px crop of L–M once clipped the last few pixels of the lowest line. I widened it to 1,636 and regenerated all outputs. The printed four-foot note in I–K is 1.2192 m. A 217 px reading between faces near X 1,944 and 2,161 gives 1.157 m. I retained the 62 mm difference. The vent plan shares the section scale by inference. Do not dimension it without confirming that assumption.

### Fit a pair of edges

A dark beam or a blank gap between two ruled lines can be mistaken for a single thick stroke. In this exercise a centre pick on the left roof fails, while its two edges read independently. The example is from drawing 136. It uses the same mount technique.

```sh
mkdir -p work/edges
work/portico --mount work/museum/section.pgm examples/portico/recipes/edge-mount.txt work/edges/board.pgm
work/portico --trace work/edges/board.pgm examples/portico/recipes/edge-board.txt work/edges/board
work/portico --bands work/edges/board.bmt examples/portico/recipes/edge-pairs.txt work/edges/pairs.csv
work/portico --workshop work/edges/board.pgm examples/portico/recipes/edge-board.txt \
  work/portico.wasm work/edges/Edges.html work/edges/Blank.bmd
work/portico --rulers work/museum/136.bmt examples/portico/recipes/section-rulers.txt work/edges/rulers.csv
work/portico --bands work/museum/136.bmt examples/portico/recipes/section-bands.txt work/edges/bands.csv
work/portico --rulers work/museum/136.bmt examples/portico/recipes/section-truss.txt work/edges/truss.csv
work/portico --arches work/museum/136.bmt examples/portico/recipes/section-arches.txt work/edges/arches.csv
```

1. Open `Exercises/Edges/Edges.html` or the new `Edges.html`. Choose **4**. Use **Q** for coordinates and zoom in on the low roof. Select a drawing layer with **G**. With **5** pick two centre points near (115, 291) and (1,222, 191), then pick one edge near (665, 237). The distance to the central line sets **half** the width. On this example the full width is about 8.4 px.
2. Inspect **both** proposed lines at both ends. Press **Enter** or **Keep pair** to commit the pair locally. They remain ordinary lines. **Z** removes both together and **Y** restores both. Before acceptance, back up one pick and try a different width if the wrong faces were found.
3. Try a column from (1,372, 243) to (1,373, 532), width 38. The arch crossing it competes with the edges. The exact second row of the recipe is refused. The more isolated column at (1,659, 242) to (1,660, 531) reads cleanly. Its width changes between the two ends. The fitted lines are allowed to taper.
4. For another drawing, supply one `x0 y0 x1 y1 full_width` row per band. Choose a straight run at least 48 px long and at least as long as it is wide. The width must be 5–256 px. Keep each end away from a junction. Compare the pair with a separate centre-line fit before deciding which object to keep.

The first row in `pairs.csv` kept 120 of 128 check pairs at 0.526 px inlier RMS. Clicking by hand gives slightly different readings. On the full section, 15 of 18 band picks passed. Keep the three empty results in the report. A refusal tells you where to inspect endpoints or split a line. At a truss crossing, trace the two members separately.

### Correct a crown while keeping the spring points

Use the same edge exercise. Reload a blank copy. Import `Exercises/Edges/curve.csv` with **O**. Choose **4**, **R**, **E** and click the orange curve near its crown. Press **N** and inspect the change. **Z** restores the original. The two ends stay fixed at (1,395, 217) and (1,640, 216). The guide point at (1,517.5, 90) moves to a crown near (1,516.97, 85.88). The remaining check RMS is 0.494 px for 76 of 78 check readings. A third point that belongs to a connected mark cannot move freely.

For another arch give `--arches` both endpoints and a point near the crown, in the form `ax ay bx by guide_x guide_y`. Use the same stroke all the way round. At a minimum, choose a 40 px chord. The solver samples across the curve and checks on a separate set of radial readings. It keeps the endpoints and searches for the signed rise. A short, shallow, obscured or ambiguous arc may need a manual third point. If the spring points themselves are wrong, correct those first.

The nine bays in each of the two tiers on 136 have five nested strokes per arch. I measured their spring points separately. Of the 90 candidates, 77 were accepted. I retained the manual guides for the other 13. On accepted arches, 5,731 of 6,100 reserved readings fell within 1.5 pixels, with pooled RMS 0.610 px on that subset. Finally trim the rear arch at each foreground shaft. A mathematically good circle can still draw straight through a column.

### Follow an ink stroke and check its neighbours

```sh
work/portico --rulers work/museum/118.bmt examples/portico/recipes/corner.txt work/museum/corner.csv
work/portico --rulers work/museum/118.bmt examples/portico/recipes/bays.txt work/museum/bays.csv
work/portico --rulers work/museum/118.bmt examples/portico/recipes/faces.txt work/museum/faces.csv
work/portico --rulers work/museum/118.bmt examples/portico/recipes/office.txt work/museum/office.csv
```

On another floor plan, save the approximate start and end of each line as `ax ay bx by`, one set per row in **crop pixels**, starting at the top left. Limit the file to 1,024 rows and 64 KiB. Isolate one straight span at least 40 pixels long. Keep both ends within 14 pixels of the intended stroke. Split at a real bend. Avoid a wall core or closely spaced hatching.

The tool samples the inner 90% of the span at 24 to 256 positions. It looks for narrow runs of ink across the line, fits an offset and tilt using alternating pairs of slices and checks on the remaining pairs. It requires support on both sets in every quarter. At least 60% of each set must be within 1.5 px. The final column gives the RMS of **only those check inliers**. The limit is 0.85 px. Compare the support count with `samples_per_set`. Empty cells mark a refusal. A second strong stroke, poor support or a short pick can cause this. Even a good score can follow the wrong nearby line.

Read rows 1 and 2 of `corner.csv`. The diagonals in the northeast office have support at 123 and 124 of 128 check positions. At rows 3, 9, 10 and 11 inspect the paper yourself. The 11 picks give seven proposals and four refusals. In `bays.csv`, two different seeds can return the same stroke, for example rows 19 and 20. Count it once. When you see a slight bow, fit shorter spans as in `faces.txt` and check each shared endpoint before joining them.

On 118, use the four corner offices as a test for accidental repetition. Compare the narrow recess behind the east wall, the little grilles, the change of direction at the first pier and the thickness of the centre partition. The southwest opening carries an extra stroke across the gap. The other three have no such continuous stroke. In the proof set `Process/106-Northeast.png` and `Process/109-Northeast-corrected.png` show this kind of correction in place.

### Measure a repeated curve without forcing symmetry

The 26 large ovals on the first story differ in width, height and centre. Keep their meaning open. In this set they are marks on the PROFILE layer.

```sh
work/portico --ovals work/museum/118.bmt examples/portico/recipes/rooms.txt work/museum/rooms.csv
```

Read the extremes of the outline in the cropped trace. Save approximate centre X, centre Y, horizontal radius, vertical radius, one set of four numbers on each line. Both radii must be at least 32 pixels. Begin close to the edge, within roughly 10 pixels on the first story. The fitter samples narrow ink runs along the normal in half-pixel steps. It looks up to a quarter of the smaller radius, capped at 19 pixels, skipping the axes. Alternate ten-degree sectors are kept out of the fit. Both sets need at least ten readings in every quadrant. A row with zero observations means the program could not support a local solution.

Inspect the check count and the maximum alongside the root mean square (RMS). On this sheet 3,406 of 3,516 held-back readings fall within three pixels of a fitted curve. The pooled RMS falls from 3.385 to 1.897 px. Oval 26 still has a 6.246 px RMS and an individual miss near 28 px. A nearby straight edge or dimension can win the search. Switch the underlying trace on before accepting a curve. The result is a proposed, axis-aligned ellipse in this crop.

## 7. Trace your own sheet in the Workshop

Open **Workshop.html**. The gate exercise starts with a 2,140 × 2,560 crop and a calibrated 50 ft bar. Try this first, then use **Open file** to repeat on your own JPEG, PNG or grey PGM. Orient and crop the image before opening it. Include the whole bar. A photograph with converging verticals needs [step 8](#8-work-from-a-photograph) first.

1. **Find and check scale.** Press **T** to visit the reference, then **T** again to return. To calibrate from scratch, open `Exercises/North-gate-original.png`. Zoom at the bar near the bottom. Press **K**, click the zero and the 50 ft tick, select **ft**, type `50` and apply. Alternatively enter `15.24` in metres. In this crop the two marks are at (448, 2400) and (1526, 2402). Look for about 70.735 px/m. Aim at the same part of both ticks.
2. **Test a distance you did not use.** Pan to the street opening at the head of the north gate. **M** measures between the inner faces at roughly (933, 62) and (1169, 63). **U** toggles units. Read the two 5 ft 6 in dimensions above the gate in `Exercises/North-gate-dimension.png`. That part of the original lies just outside the practice crop. Their sum is 11 ft. The opening is only about 236 pixels wide, so a single pixel at each end matters. Try a second check on the stair, (1280, 515) to (1534, 515). The 254 px tread reads 3.591 m against 11 ft 10 in or 3.607 m.
3. **Trace one wall.** Select **4** for the overlay and **G** for MASONRY. With **L**, pick (933, 62) and (933, 132) on the left reveal. Shift constrains an axis. **S** toggles snapping. Turn it off if a nearby pen stroke keeps pulling your pick away. Continue to (880, 132), (880, 261) and (961, 261), starting each new line at the previous endpoint. End each path at the opening and restart on the far side. Page 8 of the illustrated guide shows these five picks.
4. **Try the other shapes.** Use **B** for the two opposite corners of a rectangle. For **C** pick the centre and one point on the rim. For **A**, place both ends of the recess, then pick the crown on the correct side. **Esc** cancels an incomplete mark. Use **P** to return to panning. Reselect **G** to choose the next layer. For the curved recess, use (871, 434), (871, 508) and (834, 471) in that order. For the base on COLUMNS use (924.4, 343.7) as the centre and (943.4, 343.7) on the rim. Trace the elevator and its shaft separately from the stair.
5. **Correct a mark.** Press **E** and select it. Click one highlighted handle, then its new position. Use **G** on the selection to change its layer. Delete removes the selection. **Z** undoes a mark change and **Y** redoes it. Compare with **3**, check on **4**, then read the isolated lines on **1**. **2** shows the original. **I** switches the ink layer. **J** adjusts the separation. The original pixels stay intact.
6. **Compare with the answer.** Save your own project with **W**. Use **O** to open `Exercises/Worked.bmd` and **R** to fit its marks. **F** fits the whole crop. Inspect the two niches beside the stair, hide CUT-HATCH and check the bare returns. The exercise breaks joined polylines into 1,313 editable marks. D-401 groups the same detail into 940 CAD objects in the full plan frame. The same point has different coordinates in these two exports.
7. **Save and reopen.** The BMD stores the working pixels, calibration, ink recipe and non-deleted marks. Coordinates use a 1/1024-pixel storage grid. View position, filter visibility and undo history are temporary. Save before refreshing the tab. Reopen the downloaded file and measure the check distance once more.

After editing a drawing, the desk asks before replacing the open sheet, even if you sent a copy to Downloads. Confirm the saved file is there. **Keep drawing** returns to your edits. **Replace** opens the file you just chose. **Esc** cancels.

**Compare the first six marks.** The review pack has a small intermediate answer. Open `Exercises/First-steps.bmd` and press **R**. To see how the marks were stored, start again from `Exercises/Gate.bmd`. Press **O** to append `Exercises/First-lines.csv`, then **O** again for `Exercises/First-arc.csv`. Both add to the current project. Avoid importing over an existing answer.

**X** opens the export menu. **V** exports the visible object layers as SVG and **D** exports them as metric DXF. A PAPER guide in the SVG marks the background. Model units in the DXF are metres, with Y positive up from the lower left of the working image. Save **Original PGM** with **Settings TXT** to retrace the same crop. The settings use the working image as the new origin. Use **Picks CSV** for all live marks. Alignment reports compare the object model with the current ink, including hatch, relief and layers you may have hidden.

### Practise fitting a single stroke

1. Start with a fresh **Workshop.html**. The answer file already contains the diagonals, so keep it closed. Press **O** and choose `Exercises/rough.csv` to add a deliberately displaced line to the empty exercise.
2. Press **4**, **R**, **E**, then click the orange line. Choose **Fit to ink** or press **N**. A newly drawn line can also take **N** immediately. A connected endpoint or a pending edit prevents the fit. Check the line over the original before you keep it. **Z** restores the input.
3. **X → Picks CSV** gives points in the working image. Compare with `Exercises/centred.csv`. The maximum move was 7.4 pixels with support at 120 of 128 check positions. Both numbers refer to the scan. The command-line equivalent is `office.txt`. The crop starts at (4100, 752) in the master. Subtract the first-story origin (560, 530). Add (3540, 222) to each Workshop pick to get coordinates on 118. The first pick moves from (292, 271) to (296.5, 265.098) in the Workshop, or from (3832, 493) to (3836.5, 487.098) in the tracing.

### Transfer points without rescaling

**Open file** also accepts a UTF-8 pick list. It adds objects to the current image. Begin with the matching blank crop, or you will duplicate marks. Use plain numbers, decimal points and this exact header. These first two rows are a small example.

```csv
shape,layer,ax,ay,bx,by,cx,cy
LINE,MASONRY,933,62,933,132,0,0
LINE,MASONRY,1169,63,1169,132,0,0
```

Column pairs A and B are the endpoints, opposite corners, or centre and rim. C is the third pick for ARC. Enter `0,0` for C on LINE, BOX and CIRCLE. Use one of the exact layer names below. Keep your source register in a separate file. Layer names alone do not convey certainty.

| Group | Layer names |
| --- | --- |
| Structure | MASONRY, COLUMNS, TRUSS, FOOTINGS |
| Openings and circulation | OPENINGS, SHAFTS, TREADS, JOINERY, GLAZING, HARDWARE |
| Surface detail | MOULDING, BRICKWORK, RELIEF |
| Drawing | CUT-HATCH, HIDDEN, PROFILE, SYMBOLS |

The desk accepts files up to 24 MiB and working images up to 8,388,608 pixels with 16,384 on either axis. Split dense work into overlapping details before reaching 160,000 rings, 1.6 million ink vertices, 16,000 marks or 110,000 display segments. CSV input is limited to 2 MiB, 256 bytes per row. A malformed set is rejected together. Save each crop offset with the master register.

### Build an exercise and issue an A1 plate

From the checkout after step 4, repeat the exercise without clicking each mark. Use `--workshop` with your own master, crop and visible reference to make a portable desk for a different site. The `north-gate` preset works only with the supplied exercise. For a new building, save your work in the desk or use the CSV form below.

```sh
mkdir -p work/desk
work/portico --workshop work/museum/first.pgm examples/portico/recipes/workshop.txt \
  work/portico.wasm work/desk/Workshop.html work/desk/Gate.bmd
work/portico --objects work/desk/Gate.bmd north-gate work/desk/Worked.bmd
work/portico --project work/desk/Worked.bmd work/desk/Worked
work/portico --objects work/desk/Gate.bmd work/desk/Worked-picks.csv work/desk/Restored.bmd
cmp work/desk/Worked.bmd work/desk/Restored.bmd
work/portico --issue work/desk/Worked.bmd examples/portico/recipes/title-block.txt work/desk/issued
```

The comparison should be silent. `--project` writes the original PGM, available settings, picks, object SVG and calibrated DXF. `--issue` writes a blue PDF, a `-print.pdf` and a labelled sheet SVG. Use a new stem per run. A pixel-only project can export objects in SVG and CSV. Calibrate before issuing scale drawings.

Copy `examples/portico/recipes/title-block.txt`. Supply ten lines of printable ASCII. First the sheet code, site, title and subtitle (5, 56, 23 and 51 characters maximum), then two lines each of source, method and limits (39 characters each). Blank lines and comments starting with `#` are ignored. For three optional enlarged views append three pairs of lines, each a caption of up to 33 characters followed by `centre_x centre_y denominator`. Centre the detail on some marks. A denominator of 20 means 1:20. Each enlargement needs a smaller denominator than the main view, which is fitted automatically. The dimension strings span the drawn marks.

### Separate a filled wall from its leaders

A thick filled wall can touch dozens of thin strokes. On the early plan the stair treads, leaders and strings of dimensions are particularly easy to trace into a wall. Keep that sheet apart from the later construction drawings. It demonstrates the method and supplies no geometry for the museum assembly.

In **Exercises/Solids/Solids.html**, press **7**. Pick a point well inside a dark wall. Change the width with the **−** and **+** buttons or comma and period on the keyboard. The preview is temporary. Inspect the ends, recesses and inner loops. Choose a pen with **G** and press **Enter** or **Keep** to make the result into editable segments. One undo removes that whole pick. Escape cancels the preview.

Think of sliding a square over the ink at full resolution. Retain the union of all positions where the whole square fits inside the ink. This operation is a square morphological opening. Pick an odd side from 3 to 63 pixels. Start just wider than the leaders. If a thin wall disappears or a corner gets cut short, reduce the width or trace that part by hand. A diagonal neck can disappear at a different setting from a horizontal one. A hole stays attached to the surrounding contour. An island inside the hole needs a separate pick.

The example below uses the master on PDF page 14. It mounts the stair with the bar from the same drawing, keeping the pixels at 1:1. The `--solids` list has one row per body. The seed lies inside the body. Bounding coordinates, area, holes and segment counts help to distinguish nearby shapes. Treat a crop contact as a warning. Widen the crop before interpreting the artificial closing edge.

```sh
mkdir -p work/solids
pdfimages -f 14 -l 14 -j work/museum/report.pdf work/museum/plan
ffmpeg -v error -i work/museum/plan-000.jpg -frames:v 1 \
  -pix_fmt gray -c:v pgm -y work/museum/plan.pgm
work/portico --mount work/museum/plan.pgm examples/portico/recipes/solid-mount.txt work/solids/board.pgm
work/portico --trace work/solids/board.pgm examples/portico/recipes/solid-board.txt work/solids/board
work/portico --solids work/solids/board.bmt 15 work/solids/bodies-15.csv
work/portico --isolate work/solids/board.bmt examples/portico/recipes/solid-picks.txt work/solids/Objects.csv
work/portico --workshop work/solids/board.pgm examples/portico/recipes/solid-board.txt \
  work/portico.wasm work/solids/Solids.html work/solids/Blank.bmd
work/portico --objects work/solids/Blank.bmd work/solids/Objects.csv work/solids/Traced.bmd
work/portico --desk work/solids/Traced.bmd work/portico.wasm work/solids/Checked.html
work/portico --project work/solids/Traced.bmd work/solids/Traced
cmp work/solids/Objects.csv work/solids/Traced-picks.csv
```

Start the pick file with `solids 15`. Put a layer name and a crop-local X and Y on each remaining line, for example `MASONRY 1265 617`. A repeated region, a missed pick or an unknown pen rejects the batch. Choose between 1 and 256 picks per file. Open **Checked.html** to compare the selected bodies with the scan. For a circular column, use the ring command to recover a clean circle after checking its centre and rim. A high-resolution contour will retain paper defects.

## 8. Work from a photograph

A plane is a flat part of the subject. A wall face can be one plane. A recessed fanlight, a second wall round a corner or a roof set back from the street needs a separate one. A homography maps one plane between the photograph and a straight-on drawing. It cannot show a concealed room or flatten a column into an elevation of all its surfaces.

### Set up coordinates for another site

1. Choose a surface and a datum. Suppose a facade is 12 m wide and 6 m high. At 100 pixels per metre, allow 100 pixels of margin on each edge. The output is 1,400 × 800. Put the upper left of the facade at (100, 100), upper right at (1300, 100), lower right at (1300, 700) and lower left at (100, 700).
2. Pick those same corners on the oriented photograph at native resolution. Do not measure a preview. If the width is known but the height is not, get another measured dimension or a surveyed reference grid before choosing the aspect ratio. A single bar sets overall scale, leaving any wrong proportions intact.
3. Reserve a feature away from the corners. For example a surveyed sill point 3 m from the left edge and 1.5 m above the bottom goes to (400, 550). For a better test choose several features spread across the plane. Never include the same point as a control and a test.
4. Use the first line of a text file for `plane photo_width photo_height output_width output_height`. Then use `scale 100 100 1300 100 12` in this example. If no known physical length exists, use the word `pixels` instead. Add at least four `fit` rows and at least one `check` row. Each has source X, source Y, output X, output Y. Keep every observation in bounds. A repeated point, singular configuration, near-line of controls or horizon across the new image can invalidate the solve. Up to 256 pairs fit in one file.
5. Inspect `-pairs.csv` in both directions. The two image scales may differ. Inspect `-valid.pgm` too. White in this **mask** means covered. Black means no sample. White in the **rectified picture** may also be empty margin. Never trace the edge of this margin as a wall.
6. Label any estimated spacing and the source of every physical length. Use the resulting `.bmd` in Workshop. Record your own picks as in step 7. Overlay on the **uncorrected** photograph using step 9 before issuing.

**Test the transfer before visiting a site.** In the review pack, `Starter/Practice` contains this 12 × 6 m example. Use `wall.png` as a clean master and `oblique.png` as a mock camera. `Starter/plane.txt` maps the four corners to the grid above. Round the input marks to whole pixels and inspect the errors on the reserved windows. The reference file is synthetic. This exercise checks the order of the coordinates and the transfer of scale. It does not test camera calibration on a physical wall.

### Walk through the Great Hall

Use [Geraldshields11's 2018 balcony photograph](https://commons.wikimedia.org/wiki/File:National_Building_Museum_view_from_hidden_4th_floor_balcony.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). This exercise converts it to grey, straightens one row of columns and draws two bays. Keep the attribution, licence and changes with any adaptations. FFmpeg applies the orientation on conversion. Check for 3,264 × 4,912 pixels **after** rotation.

```sh
mkdir -p work/photos
curl -fL 'https://upload.wikimedia.org/wikipedia/commons/d/d0/National_Building_Museum_view_from_hidden_4th_floor_balcony.jpg' \
  -o work/photos/balcony.jpg
ffmpeg -v error -i work/photos/balcony.jpg -frames:v 1 \
  -pix_fmt gray -c:v pgm -y work/photos/balcony.pgm
work/portico --rectify work/photos/balcony.pgm examples/portico/recipes/balcony-plane.txt work/photos/level
work/portico --desk work/photos/level.bmd work/portico.wasm work/photos/level.html
```

The four controls on B and D set the axes near their tops and feet. C lies between them. The estimated bay spacing is 7.06 m. The column datum is 75 ft or 22.86 m. At 100 px/m this gives X = 300, 1006, 1712 and Y = 600, 2886. The following are working estimates. The floor is partly covered by the projecting bases.

```text
plane 3264 4912 2012 3006
scale 300 600 300 2886 22.86
fit    821  693  300  600
fit   2114  719 1712  600
fit    984 2974  300 2886
fit   2063 2673 1712 2886
check 1526  706 1006  600
check 1564 2816 1006 2886
check  837 1006  300  888
check 1530  987 1006  888
check 2106  984 1712  888
```

On the straightened crop, mark the spring, arch crown, top and bottom of each shaft, then both edges at several heights. Use arcs for the bands and curved bases as seen from this viewpoint. Trim the profiles behind nearer faces. Keep shaft, moulding, opening and ornament on separate layers. Three-dimensional features can only be interpreted from this angle. Recesses stay unresolved. Do not use a dark window on a distant wall as the continuation of a foreground arch.

### Trace the carving separately

The **companion bundle** has `Exercises/Balcony` and `Exercises/South` with the photographs already in working projects, pre-recorded pick lists and controls. Here `PACK` is the absolute path to that bundle, supplied once in your shell. Adjust the example folder. Without the bundle, draw in `level.html` and save `frame.bmd` under `work/photos/`. The `--objects` command importing `frame-picks.csv` is then unnecessary.

```sh
PACK="/path/to/review-pack"
work/portico --objects work/photos/level.bmd "$PACK/Exercises/Balcony/frame-picks.csv" work/photos/frame.bmd
work/portico --relief work/photos/frame.bmd examples/portico/recipes/capitals.txt work/photos/leaves.csv
work/portico --objects work/photos/frame.bmd work/photos/leaves.csv work/photos/Hall.bmd
work/portico --project work/photos/Hall.bmd work/photos/Hall
work/portico --issue work/photos/Hall.bmd examples/portico/recipes/arcade-title.txt work/photos/arcade
```

A region file starts each polygon with `region blur weak strong error minimum vertices`, then the stated number of X Y pairs in the working crop. List them in perimeter order, with no closing copy. For the carved capitals I used `1.04 0.012 0.027 0.84 6` before the point count. A Gaussian blur of 1.04 px leads into a Sobel gradient and Canny edge detection on grey values normalized to 0–1. The two thresholds connect weak edges to stronger ones. The last two parameters control simplification error in pixels and minimum run length. The program detects edges using pixels beyond the polygon, then clips them. This avoids tracing the mask itself.

Zoom to an isolated scroll. Compare the ends of the curves against the photograph, reduce the weak threshold gradually, then check that stains, glare and foliage have not joined the carved lines. Use **RELIEF** for the result. Delete unsupported edges. A sharper gradient could be a shadow. Use at most 32 regions, 3–96 corners per polygon, and at most 1,048,576 pixels per padded region or 4,194,304 across the file. The example builds 1,094 structural and profile marks followed by 6,245 relief marks. These counts describe the drawing only.

## 9. Return the lines to the original views

A straightened picture can hide a poor fit. Run `--witness` first with the original controls, then with a second photograph fitted to **the identical output grid**. Keep its size, origin, scale, axes and datum fixed. Give each source its own `fit` and `check` rows. The program verifies dimensions and calibration, but cannot know whether you have picked the correct bay.

The second floor-level photograph is [Daderot's public-domain 2007 view](https://commons.wikimedia.org/wiki/File:National_Building_Museum_-_6.jpg). Keep the 2018 linework frozen. Both photographs informed the earlier spacing estimate. The check points below were withheld from the two planar fits. Neither comparison establishes independent building dimensions.

```sh
work/portico --witness work/photos/balcony.pgm examples/portico/recipes/balcony-plane.txt \
  work/photos/Hall.bmd work/photos/upper
curl -fL 'https://upload.wikimedia.org/wikipedia/commons/b/ba/National_Building_Museum_-_6.jpg' \
  -o work/photos/floor.jpg
ffmpeg -v error -i work/photos/floor.jpg -frames:v 1 \
  -pix_fmt gray -c:v pgm -y work/photos/floor.pgm
work/portico --witness work/photos/floor.pgm examples/portico/recipes/floor-plane.txt \
  work/photos/Hall.bmd work/photos/lower
work/portico --desk work/photos/lower.bmd work/portico.wasm work/photos/Second-view.html
work/portico --project work/photos/lower.bmd work/photos/lower-check
cmp work/photos/Hall-picks.csv work/photos/lower-check-picks.csv
cmp work/photos/Hall.dxf work/photos/lower-check.dxf
```

Open `lower-overlay.svg` for linework in the original view, `lower-controls.svg` for measurements and `lower-wire.svg` for the projected lines alone. These SVGs have **photograph coordinates**. The check uses up to 33,554,432 pixels of oriented PGM, at most 16,384 per axis. The two photographic SVGs embed a dimmed greyscale JPEG for comparison. The original samples still supply the rectified image. In `Second-view.html` use **4** to check the changed view under the original marks.

| Read on the photograph | Balcony, 2018 | Floor, 2007 |
| --- | ---: | ---: |
| Four fitted points, RMS | 0.00 px | 0.00 px |
| Check 5, middle top | 1.18 px | 1.34 px |
| Check 6, middle foot | 4.02 px | 5.55 px |
| Checks 7–9, three neck bands | 26.51 / 28.18 / 17.66 px | 34.10 / 26.74 / 21.69 px |
| Five check points, RMS | 19.11 px | 21.82 px |

Crosses are observations, rings are predictions, and the connector is the error at actual size. **F** identifies a fit point and **K** a held-back point. The number matches `-pairs.csv`. A zero training residual is expected with four exact non-collinear correspondences. The middle axis transfers well. The projecting bands and the front of a column depart from that plane. A different choice of visible landmark, lens distortion and perspective can contribute too. Do not move the whole shaft just to make the band coincide. The paired files preserve the disagreement.

### Separate the wall from the roof

Use [AgnosticPreachersKid's 2017 south view](https://commons.wikimedia.org/wiki/File:National_Building_Museum_south_face.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). This example converts it to grey, fits two planes, draws and checks them separately. Retain the licence and attribution with adaptations. The following replay uses the same `PACK` as step 8.

```sh
S="$PACK/Exercises/South"
curl -fL 'https://upload.wikimedia.org/wikipedia/commons/d/d3/National_Building_Museum_south_face.jpg' \
  -o work/photos/south.jpg
ffmpeg -v error -i work/photos/south.jpg -frames:v 1 \
  -pix_fmt gray -c:v pgm -y work/photos/south.pgm
work/portico --rectify work/photos/south.pgm "$S/south-plane.txt" work/photos/wall
work/portico --objects work/photos/wall.bmd "$S/street-picks.csv" work/photos/structure.bmd
work/portico --relief work/photos/structure.bmd "$S/reliefs.txt" work/photos/frieze.csv
work/portico --objects work/photos/structure.bmd work/photos/frieze.csv work/photos/street.bmd
work/portico --issue work/photos/street.bmd "$S/street-title.txt" work/photos/d302
work/portico --witness work/photos/south.pgm "$S/south-plane.txt" work/photos/street.bmd work/photos/front-check
work/portico --rectify work/photos/south.pgm "$S/gable-plane.txt" work/photos/roof
work/portico --objects work/photos/roof.bmd "$S/gable-picks.csv" work/photos/gable.bmd
work/portico --issue work/photos/gable.bmd "$S/gable-title.txt" work/photos/d303
work/portico --witness work/photos/south.pgm "$S/gable-plane.txt" work/photos/gable.bmd work/photos/rear-check
work/portico --rectify work/photos/south.pgm "$S/lens-trial.txt" work/photos/lens-test
```

The wall uses two rows of pediment peaks. The gable uses eaves and sill. Both sample 50 pixels per estimated metre, yet their origins and depths differ. Inspect `front-check-overlay.svg` and `rear-check-overlay.svg` in the same photo frame. Keep trees, vehicles, signs and their shadows out of the drawing. Where no view resolves the window, leave a gap.

A calibrated lens can be specified with `lens cx cy focal k1` in source pixels and a dimensionless radial coefficient after `plane`, before `scale` or `pixels`. In focal-length units the distorted point relative to the centre is the undistorted vector multiplied by `1 + k1 × radius²`. The trial reduced RMS on 17 controls from 3.660 to 2.443 px. It **increased** RMS on 11 checks from 3.058 to 3.292 px. I kept the simpler transform. The gable missed its two checks by 4.140 px RMS. Use checks to detect this kind of tradeoff. For a formal estimate reserve a final untouched set as well.

## 10. Assemble the building

In **Portico.html**, select **3D site** or press **Z**. The viewer uses the same registered floor edges as the drawing desk. Try **Plans**, **Separate**, **Building**, then **Section**. Follow a single shaft from the cellar to the roof supports. Drag the section slider through the fountain. The two banks of large columns are easier to count from above.

**Play tour** starts with the report, visits the section and west entrance, brings two plans into registration, then raises the plans into space. Follow the separated floors into the wireframe and the whole building. The south elevation meets the masonry. The section opens to show the hall, the screens, a capital, the photographic checks and a gallery opening. Drag to take control at any point. The last view stays open. Start directly in the model with `Portico.html?view=building` or play the last part with `Portico.html?view=building&tour=1`.

### Read a level against its source

| In the 3D view | Action |
| --- | --- |
| Drag or use the arrow keys | Orbit in azimuth and elevation. Shift-drag pans. Use two fingers to pan and pinch. |
| Wheel, pinch, **+** and **−** | Zoom. The wheel keeps the point under the cursor fixed. |
| **1** · Building | See the whole envelope. Turn it to compare the long and short fronts. **O** starts and stops the slow orbit. |
| **2** · Wire | See the structural edges and fainter lines behind the visible faces. Select a level to highlight it. |
| **3** · Separate | Adjust the space between levels with the separation slider. Heights stay fixed in the files. |
| **4** · Section | Drag the cut from south to north. Press **X** to turn the plane 90° and cut west to east. The orange intersections follow the plane. |
| **5** · Plans | See the registered linework on the four drawn floors. **G** shows the trace over the spatial model in the other views. |
| Click a part, select a level or use **[ ]** | Read the element and level. **I** isolates the current level and restores the others. From Building, Wire and Separate, **X** toggles the roof. In Plans it toggles level tags. |
| Double-click or double-tap | Center the orbit on the point under the pointer. A single click followed by **C** does the same. |
| **H**, **E**, **U** | Visit the Great Hall, west entrance or roof. **F** returns to the assembled view. |
| **A**, **V**, **L** | Inspect the high screens, a capital or the visitor cameras. Press **L** again to leave a camera. |
| **N** · Elevations | Compare D-302 and D-303 in place. Switch with **[ ]**, hide the tracing with **G** and return with **N**. |
| **J** · Openings | Inspect measured gaps at the backs of the galleries. Step along the wall with **[ ]**. |
| **Enter** or **Open sheet** | Return to the active floor's redraft. From the balcony or roof, read the cross section. From the west entrance detail, open D-501. From the drawing, use **Z** to return to the model. |
| **Escape** or **Drawings** | Return to the desk without choosing a different source. **P** starts or stops the tour. |
| **S**, **D**, **B** | Save the whole OBJ, the 3D DXF or the editable Blueprint Studio project. The drawing desk has different export keys. |

On a phone, select the abbreviated level below the building. Tap **Tools** for the slider, detail views, exports and source. Press **M** in 3D to hide or show the level tags. The address can also end in `?view=wireframe`, `?view=levels`, `?view=section3d`, `?view=across`, `?view=hall`, `?view=west` `?view=roof`, `?view=arcade`, `?view=capital`, `?view=cameras` `?view=openings`, `?view=facade` or `?view=clerestory`. The address chooses a starting pose. A saved drawing retains its own scale and crop.

### Check a point in both directions

1. In 3D press **E**, then click the middle of a door leaf. The orange cross records a position on the visible surface. The three coordinates use the building frame. The register’s apparent gap between displayed levels never enters the measurement.
2. Press **C** to turn around that point. Press **Enter** to see its projection on D-501. For the cellar and the first three stories, the same action opens the registered plan. On a section, use a part in the hall to see which wall or shaft it meets. The roof and iron balcony open section 136 at full extent because the assembly has no independent plan for either.
3. Pan the sheet until a new detail is at the **center of the drawing area**. Use **Shift + Z**, or Shift-click **3D site**, to take the center back to the model. Use **Z** alone to resume the previous orientation. **F** fits the whole building when in 3D. On the drawing desk it fits the current sheet and clears the cross.

A cross on a plan indicates a horizontal projection. The paper can still disagree with the three-dimensional surface by the registration error and the uncertainty of the model. A pixel represents several centimetres when the building fills the window. Zoom first for a closer comparison. Use the calibrated drawing to measure.

### Put an elevation on the building

Open the south wall (`Portico.html?view=facade`). On a phone choose **3D site → Tools → Elevations**. On the desktop choose **Elevations** or press **N**. These two drawings were made in [step 9](#separate-the-wall-from-the-roof) from the same 3,554 × 2,357 photograph by AgnosticPreachersKid, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Try them against the masonry before you look at the numbers.

1. Orbit until you see the orange lines bridging the drawing and the building. Move **Tracing offset** to the right. It brings the drawing toward the street to separate it from the wall. This is a display distance. It does not move the survey points. **Tracing** or **G** hides the paper.
2. Select a point near the arch over the central door. Read the pixel coordinates on the right. Move the offset, rotate and check that those coordinates hold. Press **Enter** or **Sheet**. Compare the orange cross with the original under **Compare**. For a new target, move a landmark to the centre of the drawing and press **Shift+Z**. To restore the same orbit use **Z**.
3. Press **]** or click **Clerestory** to switch to D-303 (`Portico.html?view=clerestory`). The bottom of the seven arched windows is behind the wall. If you place both drawings on the street plane, the lights appear to move sideways as you turn the building. **Fit** resets the elevation. **Back** or **N** restores the previous orbit.

### Check a facade against its plane

A flat projection can place a painted line on a surface. You still need a plan or a second angle to place that surface in depth. In a new building, assign one plane per setback. Locate both ends of its baseline on the plan. Give it a horizontal direction and a vertical datum in the section. Record which way the paper faces so that its left edge stays on the correct side.

| Drawing | Horizontal placement | Depth before display offset | Independent image checks |
| --- | --- | --- | --- |
| D-302 · South street wall | Centre at column 1700. Move 0.02 m east per pixel. | Y = −30.48 m | 17 controls, 11 reserved points, 3.058 px RMS |
| D-303 · Clerestory | Centre at 1100. Fit 1019.377 px to the 20.36 m half-width. | Y = −18.16 m | 4 controls, 2 reserved points, 4.140 px RMS |

The errors are measured in the original photograph. They test the image mapping only. The scale uses the same exterior study, and parts of the gable were used to estimate the camera. You cannot infer the building's absolute accuracy from those errors. Both paper files keep their original 50 px per estimated metre.

**Match heights separately.** A roof ridge and a cornice seldom lie flush with the sash. Pick several rows on the drawing that correspond to the model's known bands. Read a height for each from the section if possible. Correct the camera and check again if the rows cross or require a large local adjustment. These are the display anchors used here, rounded for reading.

| Plane | Row numbers, top to bottom | Corresponding model heights in metres |
| --- | --- | --- |
| Street | 49, 220.151, 480, 591.78 | 21.44, 18.71, 13.76, 11.51 |
| Street continued | 834, 866, 914, 1145 | 6.94, 6.01, 5.04, 0.67 |
| Gable | 56, 471.46, 943.21 | 44.61, 36.47, 27.17 |

For a point between rows, take the fraction travelled from the upper row to the lower one. Use the same fraction between the two heights. For instance, row 890 is halfway from 866 to 914. The height is halfway from 6.01 to 5.04 m, or **5.525 m**. Use the inverse operation to recover a row. Keep this display correction out of the original drawing, its dimensions and the image error report.

**Treat the carving as linework.** D-302 retains five clear patches of the frieze and two small areas above the arch. The lines follow visible contrast, which can include shadows. The model places them just proud of the wall. Their depth is illustrative. The other elevations repeat the overall window rhythm. Only the photographed face carries those particular fragments. Check the hidden lower bays from a second viewpoint before filling them in.

To adapt this step in Blood, start with `front_plane.blood` for the two-way mapping, `site_south.blood` for masonry and glass, and `front_paper.blood` for projection and picking. A pointer ray meets the offset paper. Remove the offset before saving a position. Reject edge-on views and points behind nearer surfaces. Test by selecting a point at two different offsets, following it back to paper and repeating the test from another angle.

### Match an interior photograph

An axial cut tells you where the columns stand. A photograph from floor level shows how one row hides another. A view from the upper gallery separates the tops of those columns from the arches behind them. Use all three before extruding a solid wall.

1. From **3D site**, choose **High arcade** or press **A**. Count five openings in each screen. Four free columns support the intermediate spring points. The outer ends run into the perimeter. To inspect the shaft and cap, use **Capital** or **V**, drag around the joint and watch the coffers pass overhead.
2. Select **Cameras** or press **L**. Open **2** for Daderot’s view from the floor, **4** to look along the nave or **5** for Geraldshields11’s view from the upper gallery. Start with **Compare**. Drag the orange handle to move the photograph across the rendering. Compare a fixed feature in the foreground and another one in the distance. If only one aligns, check the height and viewing direction before editing the drawing.
3. The left side comes from the visitor's picture. The right side comes from the full assembled geometry, through a perspective camera with the same focal length, roll and position. The viewer applies the fitted radial correction to the photograph. **T** opens the separate photo study at the same picture. Use **L** there for its 3D camera. Read each credit in the footer and keep the source notes (`Sources.html`) with the comparisons.
4. Click a surface on the model side. **Orbit point** or **X** moves the orbit center there. **Open sheet** or **Enter** checks it on a drawing. Try the first gallery in view 4. The pin is a ray intersection with the reconstructed surface. People, displays, reflections and other features only visible in a photograph have no separate depth. If the photograph and model disagree, trust the model side only for identifying what you picked.
5. Drag away from the handle to look around. **W A S D** move forward, left, back and right. **Q / E** lower or raise the eye. Hold Shift for a smaller step. This free camera can pass through walls. The photograph drops out as soon as you move. **F** restores the fitted camera. Zoom a locked comparison with the wheel or two fingers.
6. Use **[ ]** or **1** through **8** to change the camera. **C** returns to a comparison, **M** shows the model, **V** shows visible wires, and **I** shows the lens-corrected photograph. Comma and period step the divider. **L** returns to the orbit. A path ending in `?view=cameras&shot=5` opens the upper gallery directly. With no photos bundled, only **Model** and **Wire** are available.

#### Reproduce the screen profile

The balcony redraft D-301 has a working density of 100 pixels per metre. On each opening, read the two spring points and apex on the same ring. The two inner spans are 959 − 424 and 1,679 − 1,151 pixels. Their rises are 589 − 293 and 595 − 302 pixels. That gives mean half-span 2.6575 m and mean rise 2.945 m. Use these as the axes of a half ellipse. The outside ring lies roughly 0.76 m farther out. Repeat that section between axes from sheet 118. Leave the opening empty and turn the underside back into the reveal. A solid rectangular beam would block the photographs' sight lines.

We used a 75 ft height from floor to top for the photographic calibration, giving 22.86 m. The [NPS nomination, item 7](https://npgallery.nps.gov/GetAsset/b7c1f108-b192-4896-9c75-bf7b337bc304/#page=5) gives 78 ft. That would shift the top up 0.9144 m at fixed floor height. If you instead used 78 ft to scale the entire photographic solution, its lengths would increase by 4%. Keep the two assumptions separate. This edition holds the original photographic scale and retains the independent drawing bars. The coffer depths, rolled leaves, volutes and material colours are inferred. Use the photographic plate and its fit checks when disputes concern a carved detail.

The iron balcony and upper niches sit above the two gallery arcades. The side walls have five recesses over each screen. Compare the upper light pattern in the independent visitor review noted in the sources. Features visible only from one side remain interpretations on the opposite face. A half-turn of the interior about the fountain is still a possible interpretation of the photographs. East and north here refer to the chosen drawing convention.

#### Read the differences

In **Cameras**, press **K** to show the marks left out of the camera fit. Press again for all marks and once more to turn them off. The ring identifies the point read from the photograph. The square is the corresponding model point seen through the fitted camera. The line between them is a discrepancy. **Y** saves all eight views as one camera check table (`Checks/Camera-checks.csv`). The distances use the study image pixels, even after zooming.

| Points reserved for checking | Count | Photo fit RMS | Assembly RMS | Assembly median | Longest |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hall | 17 | 8.65 px | 22.49 px | 11.07 px | 62.12 px |
| Street | 13 | 6.51 px | 10.14 px | 7.32 px | 21.88 px |
| Combined | 30 | 7.80 px | 18.20 px | 7.77 px | 62.12 px |

The photographic fit estimates axes and heights from 211 marks. Lock its eight cameras before checking the other 30 marks. The assembly column replaces each photographic point with its counterpart in the building and uses that same camera. For a single row, take the distance between (u, v) and (model_u, model_v). Square those distances, average the squares over the chosen rows and take the square root. That gives the root mean square, or RMS, shown here. Keep the median as well. One erroneous point can dominate a short series.

Try camera 2, feature 91. Its observed position is (1120, 93). The photo solution puts it near (1136, 96). The assembly puts it near (1181.63, 85.21). The latter point is on the upper wall at Y = −18.16 m. Check whether the photographer's visible edge belongs to the pier in front of that wall. Keep both positions in the record. The assembly draws some details from these same photographs, so the held-out marks check the fit but do not constitute an independent survey of the finished building.

The viewer crops the near foreground at 0.18 m. At the edge of the third-story parapet it uses 0.78 m, including in camera 6, to clear the estimated coping. This affects the visible foreground. It leaves the camera position and the reported projections unchanged. The surface pattern on the colossal shafts, hall paving, metalwork and dry basin is illustrative. Only the underlying geometry appears in the interchange drawings.

#### Test a second reading

Before you change a plan or move a camera, check whether the two marks identify the same physical edge. The last seven columns in the CSV give two alternatives. Only rows with a matching feature have values.

* A pier projects into the hall in front of the upper wall. For all eight marks in this family we moved the comparison point 1.41 m inward, along the wall normal. At camera 2, feature 91, the gap falls from 62.12 to 18.59 px. Across eight marks the RMS falls from 34.68 to 8.98 px. Only one was held back.
* A second-story shaft can meet the top of a parapet instead of the deck. For all 24 marks in this family, hold X and Y fixed and compare +6.19 m with +7.22 m. The latter adds the model's estimated 1.03 m coping height. RMS falls from 28.18 to 9.96 px. For the two held-back marks it falls from 40.66 to 16.93 px.

These tests followed the inspection of the residuals. They suggest which edges to examine next. The small check groups and the choice of alternatives after seeing the errors limit what they establish. The original model-error column still uses the deck and wall. Record the competing readings, then look for a new view that separates them.

### Record a gallery opening

Select **Openings** in the 3D view or press **J**. On a phone, look in **Tools**. Start from gap 1 on the first story (`Portico.html?view=openings&floor=1&gap=1`). Use **Next** and **Previous** or **]** and **[** to read the gaps in order. The section clips the arcade on your side of the wall. Drag to turn. The dimension follows the two jambs. Select **Fit** to recover the view.

Choose **Second** or **Third** to see the nearest gap on the same side of another floor. It may serve a different space. On a wide display, click the small scan to open that part of the original. Press **Enter** or click **Sheet** to see the two ends on that drawing. Toggle the original scan and the tracing to check the edges. Select **3D site** on the drawing or press **Z** to go back. **Back** or **J** in the model restores the orbit from before the walk. For a local inspection, click a wall near the opening in the Great Hall before starting the walk.

#### Find the openings on the plan

Try the first gap on sheet 118. In the opening list (`Model/Portico-Museum.openings.csv`), take the two X coordinates for level 1, north, gap 1. The walls stop at −45.0746 m and resume at −42.9697 m. Their difference gives a 2.105 m span on this drawing. Read the deck height from the section. An opening drawn in plan does not tell you its head height or what closed it.

To repeat the search on a new building, work one wall at a time.

1. Define a local axis along the wall. Project the ends of each registered wall run onto it. Here the long sides use an east or west axis, and the short returns use north or south. Exclude furniture, lettering, dimensions, hatching and the edge of the cut.
2. Keep runs near the face you are studying. We used a band of 1.04 m on each side and rejected projections shorter than 90 mm to keep short returns out. Sort intervals by their left endpoint. Merge overlaps and small breaks. The join tolerance here is 120 mm.
3. Measure the spaces left between continuous intervals. We retained spans from 1.22 to 3.65 m. Set your tolerances from the scale, line weight and a sample of intact openings. Keep unusually large gaps on a review list. A missing scan strip can look like a very wide door.
4. Project the two ends back to the drawing and inspect the original crop. For a straight visual reveal we use the mean of the two adjacent front faces. These points show a width along the wall. They can move slightly across the wall thickness relative to the two ink endpoints.
5. Compare the apparent opening against a second view. Look for light beyond a jamb, a sill, a change of level or a door swing before assigning a use. Retain uncertainty where the evidence stops.

| Floor | North | West | South | East | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| First · 118 | 19 | 9 | 19 | 9 | 56 |
| Second · 131 | 19 | 9 | 19 | 9 | 56 |
| Third · 142 | 18 | 9 | 18 | 9 | 54 |

The 166 records describe possible openings on the three office levels. Gap numbering restarts at each floor and continues around the four sides. To review the paper evidence, choose a side below. Each page contains the original scan crops, upright. It keeps horizontal dimensions readable even at the returns.

| Sheet | North | West | South | East |
| --- | --- | --- | --- | --- |
| 118 | 1–19 (`Checks/Openings/1-north.png`) | 20–28 (`Checks/Openings/1-west.png`) | 29–47 (`Checks/Openings/1-south.png`) | 48–56 (`Checks/Openings/1-east.png`) |
| 131 | 1–19 (`Checks/Openings/2-north.png`) | 20–28 (`Checks/Openings/2-west.png`) | 29–47 (`Checks/Openings/2-south.png`) | 48–56 (`Checks/Openings/2-east.png`) |
| 142 | 1–18 (`Checks/Openings/3-north.png`) | 19–27 (`Checks/Openings/3-west.png`) | 28–45 (`Checks/Openings/3-south.png`) | 46–54 (`Checks/Openings/3-east.png`) |

#### Compare the ink with a printed dimension

On a wide display, select gap 2 on sheet 118 (`Portico.html?view=openings&floor=1&gap=2`). Open its scan in the right rail. I read the dimension between those arrows as 6 ft 4 in. Convert all 76 inches at 25.4 mm per inch to obtain 1,930.4 mm. The drawn span, scaled from the bar, is 2,119.17 mm. The ink value exceeds the printed reading by **188.77 mm**. Keep the sign. The redraft follows the ink to preserve registration with the rest of the sheet.

The opening table records 48 such readings from the long walls. The `reading_in` field is a manual transcription in inches. Empty cells mean no reading was entered. On stepped returns look for the ends of both arrows. Where there is a second dimension across the wider recess, keep the one across the selected jambs. Repeated labels give a useful check. All 32 instances read as 6 ft 4 in measure wider on paper, with a median difference of +134 mm. Review whether you measured the same faces, then check the drawing scale, shrinkage, reproduction and possible finished clearances. The observations alone cannot distinguish the causes. Do not adjust the whole building to make a single dimension agree.

Repeat this at the next two levels. With gap 2 selected, tap **Second** and **Third**. The nearest gap to this position on each level also bears a 6 ft 4 in note. Its measured ink spans are 2.064 m and 2.090 m, about 134 and 159 mm wider than that reading. Check the scan behind each width. Compare the adjoining wall and pier before assuming a continuous vertical opening. A shared ordinal alone cannot establish that relationship.

The two crop coordinates for each end refer to the image after the recipe crop. To compare with the master image, add the crop offset. In this example the ends are near (1,698.05, 1,209.00) and (1,847.95, 1,209.28) in the crop. Add 560 to X and 530 to Y for master 118. A different crop requires its own offset.

#### Decide how much to show

Look at the first two gaps together. Two lines span the first. A dimension line crosses the second. Count the strokes on the **Openings** layer whose ends fall within 13% of a span of each jamb, that run within 1.16 m of the local face and vary by at most 190 mm in depth. Those rules found 134 gaps without a matching stroke, six with one and 26 with two.

For the 20 paired cases narrower than 2.70 m, the model suggests a frame and transom using the gallery photographs as a reference. Four central first-story vestibules remain open. The other 142 gaps have a plain recess. These three profiles let you distinguish the cases during a review. They do not identify doors, glazing, historical uses or the current state of the building. Widths in the CSV are projected masonry spans. Verify clear passage on site before relying on one.

### Make an assembly record

1. **Choose a reference and a date.** Set one corner or a stable centreline as the project origin. Record where it is on the reference master. Record positive directions. Keep earlier schemes separate. The two early plates in this archive have a different design. Do not use them to fill gaps in the later roof.
2. **Register every plan.** Keep the native drawings in their own coordinate frames. Use the transforms and held-out checks from [step 6](#align-two-floors-without-moving-their-drawings). Apply the transform from the moving floor to the first story, then convert that reference crop to metres. Record any skew introduced by the fit.
3. **Estimate the heights separately.** Trace the walking surfaces in the section. Recalibrate the section using its own bar. Distinguish a floor from its cornice or the underside of a beam. Use one height datum for the whole assembly. Compare verticals against a second elevation and the camera estimates.
4. **Choose what actually rises.** Walls become paired faces. Leave gaps for openings, the main well, courts and stair voids. Draw the stair treads, railings and landings as separate elements. Keep hatching, text, overhead projections, dimension strings, relief and plan symbols out of wall generation. Leave unresolved rooms open.
5. **Check members which span floors.** Locate the axis and diameter at the bottom and the head of each column. Split a continuous shaft at each deck so it can separate without doubling when closed. Use the same procedure for a tall stack, a sloping brace or a stair handrail. Check the section from both sides.
6. **Resolve the roof.** Use a plan for the footprint, an elevation for the ridge and an oblique or aerial view for the direction of each pitch. A ridge behind a parapet has a different depth from the parapet. Test how the ridges meet. Where only one facade is photographed, record any repeated bays as an assumption.
7. **Audit the assembly.** Hide the roof. Align an end bay at two heights. Follow a wall around a corner and check each stair arrival against the landing above. Compare the exported coordinates of one pier and one ridge with the record. Separate, rotate and reassemble. Reopen the files in a second reader.

For this study the origin is (4,582, 2,513.5) in the **crop** of sheet 118. X runs east, Y north and Z up. For a first-story point subtract the origin to obtain (u, v). The 50-foot bar runs 1,078 pixels horizontally and two pixels down. Rotate its direction onto positive X and reverse image Y. With `s = 15.24 / (1078² + 2²)`, the coordinates in metres are `X = (1078u + 2v)s` and `Y = (2u − 1078v)s`. The origin and axes are local. This is not a geodetic placement.

| Level | Z above hall | What supports the geometry |
| --- | ---: | --- |
| B · Cellar | −4.25 m | Sheet 82 places the footings. Depths and the lower faces of the pads are estimates. |
| 1 · First story | 0.00 m | Sheet 118 carries the reference grid. The street lies roughly 1.43 m below it in this model. |
| 2 · Second story | +6.19 m | The deck line on section 136 and the gallery on sheet 131. |
| 3 · Third story | +13.20 m | Section 136 and sheet 142. Check the void over the hall. |
| 4 · Iron balcony | ~+18.95 m | The [National Park Service record](https://npgallery.nps.gov/GetAsset/b7c1f108-b192-4896-9c75-bf7b337bc304/#page=5) describes the iron balcony and storage. Photographs constrain the approximate height. There is no separate fourth-floor plan in this set. |
| R · Roof | ~+23.75 m at support | Section 136, the facade estimates and [Carol M. Highsmith’s aerial photograph](https://www.loc.gov/item/2010630889/) constrain the form. Trusses, spacing and concealed connections are schematic. |

The heights are working values for this reconstruction. Extra digits let another person rebuild it. For example, the first upper line in the camera solution is near 7.21 m, around a metre above the +6.19 m deck picked from the section. The two features may describe different surfaces. Keep the discrepancy visible in the notes and test it on site. The repeated rear elevation, roof fittings, stair rises and interior partitions are interpretations. The west entrance uses the HABS DC-76 elevation. Level its courses about (2031, 2576) before placing it. Use the arc center at (2035, 2571.5), the inner radius of 911.5 pixels and the measured scale of 655.00687 pixels per metre. The sill at row 4713 meets the hall floor. The two drawn risers reach row 4920. The lower stair, wall returns, depth of the recessed fanlight and the projection of the carved frieze are estimates. The light is set to help read the form. It does not represent a solar study for a given time and place.

### Rebuild the museum files

For the two additional views, finish the street and gable drawings in step 9. Skip the line with `--elevations` to build the eight-sheet edition. The commands below complete the eight BMT and BMS pairs started in steps 3 and 6. They use the settings for the full master images. Keep `work/museum/section.pgm` and `work/museum/west.pgm` from the first redraft exercise. Preserve a clean copy of the source material.

```sh
work/portico --source work/museum/section.pgm examples/portico/recipes/136.txt work/museum/136.bms
work/portico --source work/museum/west.pgm examples/portico/recipes/west.txt work/museum/west.bms
pdfimages -f 10 -l 10 -j work/museum/report.pdf work/museum/front
pdfimages -f 14 -l 14 -j work/museum/report.pdf work/museum/plan
ffmpeg -v error -i work/museum/front-000.jpg -frames:v 1 \
  -pix_fmt gray -c:v pgm -y work/museum/front.pgm
ffmpeg -v error -i work/museum/plan-000.jpg -frames:v 1 \
  -pix_fmt gray -c:v pgm -y work/museum/plan.pgm
work/portico --trace work/museum/front.pgm examples/portico/recipes/front.txt work/museum/front
work/portico --source work/museum/front.pgm examples/portico/recipes/front.txt work/museum/front.bms
work/portico --trace work/museum/plan.pgm examples/portico/recipes/plan.txt work/museum/plan
work/portico --source work/museum/plan.pgm examples/portico/recipes/plan.txt work/museum/plan.bms
work/portico --elevations work/photos/street.bmd work/photos/gable.bmd work/museum
mkdir -p work/model/views work/model/openings
work/portico --building work/museum work/model/Portico-Museum
work/portico --studio work/model/Portico-Museum.blueprint.json work/model/Studio.html
work/portico --model-views work/museum work/model/views
work/portico --opening-views work/museum work/model/openings
work/portico --tour-still work/museum 57.25 work/model/hall.png
work/portico --archive work/museum museum work/portico.wasm work/model/Portico.html
```

The **Studio.html** file uses the existing Blood Blueprint Studio and starts with the editable project loaded. Choose **1** for structure, **2** for plan, **3** for walk and **4** to edit. Use **J** to export your own copy. Open the full museum file for the original plates, section and west entrance relief.

The final command embeds the plates, the module, the shared loader and fonts in one offline page. To include **Photo fit** and the visitor pictures in the 3D comparisons, append the path to the private directory containing `Images/` and `Sources.md`. Distribute source notes with the model. Review image permissions before sharing.

| Filename ending | Contents |
| --- | --- |
| `.obj` | Surfaces and polylines grouped by level and part, in metres. Use Z up and two-sided drawing. The model includes thin faces and open edges. |
| `.dxf` | 3D LINE entities at assembled positions in the same metre frame. Look for `L1_PLAN`, `L1_OFFICE` and `LR_TRUSS`. Use the individual drawing DXFs for native circles and bulges. |
| `.blueprint.json` | A lighter editable model for Blueprint Studio. Open it as a project. Inspect each level and its drawing layers. It keeps structural spans, traced plan edges and key roof members. Fine carving, sub-cellar foundations and small fittings remain in the detailed files. |
| `.openings.csv` | Projected endpoints, widths, source sheets and levels for possible openings. Read the scan at each position before assigning a use. |
| `.csv` | Base and top datums, source, plan edge, wall, vertex, line and face counts by level. Some members project beyond a datum. |

To regenerate the silent tour, pipe the Blood viewer's RGBA frames to an encoder. It plays the same study clock and changes the same views as **Play tour**. The 20 PNG files in `views/` are fixed inspection angles. The two elevation views are present only when the two photo drawings have been included.

```sh
work/portico --film work/museum museum | \
  ffmpeg -v error -f rawvideo -pix_fmt rgba -s 1920x1080 -r 30 -i pipe:0 \
  -c:v libx264 -pix_fmt yuv420p -crf 15 -movflags +faststart -y work/model/Tour.mp4
```

For the version with photographs, add the directory containing the study photographs as the last argument of `--film` or `--tour-still`. With the study directory in the shell variable `PACK`, append `"$PACK/Images"`. This argument points one directory deeper than the extra argument to `--archive`. Without photographs the matched cameras compare wire and shaded views.

* `work/portico --opening-views work/museum work/model/openings` writes 12 inspection pages. Each contains crops from one floor and one wall, in the order of the opening table. Keep the scan upright when comparing text.
* To write all comparison renders and their residuals, create `work/model/cameras` and run `work/portico --camera-views work/museum "$PACK/Images" work/model/cameras`. Each of the eight cameras has four renders. File indexes start at 0. In the viewer and the CSV they start at 1.
* `work/portico --timings work/museum museum > work/model/tour.csv` measures the standard viewer clock without private photos. `work/portico --orbit-timings work/museum > work/model/turns.csv` warms nine views and replays the same pointer path in each three times. Both record render duration, memory counters and an image checksum. Compare equal dimensions and the same settings. Review Performance (`Checks/Performance.html`) for the browser method.

### Take your own floors into Blueprint Studio

Use `--storeys` to assemble Workshop drawings for another building. Pick a reference floor. Put one project per floor on the command line, **in the order you want the level list**. All floors must be calibrated and have visible objects. The name, base height, floor-to-floor height, project and registration file go together. Give heights in metres from one common datum. The reference takes a dash in place of a registration file. For every other floor, use its own `--register` point file, moving crop first and **the same reference crop second**. You can write from 1 to 32 floors. Review the residuals and confirm orientations before proceeding.

Here is a complete two-level exercise. It uses 24 columns on each of two 2,280 × 2,300 pixel crops, with ten pairs for alignment and fourteen held out. All four large columns are checks. The first-floor bar gives the common physical scale. The second crop has its own bar so that its scale can be checked separately. To try it without building, open `Exercises/Posts/First.html` and `Upper.html` from the same folder. Use **4** to check the edges over the original ink.

```sh
mkdir -p work/posts
work/portico --workshop work/museum/first.pgm examples/portico/recipes/posts-118.txt \
  work/portico.wasm work/posts/Blank1.html work/posts/Blank1.bmd
work/portico --workshop work/museum/p131.pgm examples/portico/recipes/posts-131.txt \
  work/portico.wasm work/posts/Blank2.html work/posts/Blank2.bmd
work/portico --objects work/posts/Blank1.bmd examples/portico/recipes/posts-118.csv work/posts/First.bmd
work/portico --objects work/posts/Blank2.bmd examples/portico/recipes/posts-131.csv work/posts/Upper.bmd
work/portico --desk work/posts/First.bmd work/portico.wasm work/posts/First.html
work/portico --desk work/posts/Upper.bmd work/portico.wasm work/posts/Upper.html
work/portico --register examples/portico/recipes/posts-register.txt work/posts/column-check
work/portico --storeys work/posts/Columns.blueprint.json "Two tiers of columns" affine \
  "Hall" 0 6.19 work/posts/First.bmd - \
  "Gallery" 6.19 7.01 work/posts/Upper.bmd examples/portico/recipes/posts-register.txt
work/portico --studio work/posts/Columns.blueprint.json work/posts/Studio.html
```

The resulting project opens in Blueprint Studio. Read a column on the plan, then orbit the wireframe and separate the two floors. Select both drawings' layer controls and confirm the 48 profiles are present. Look for any step in the shaft where the two tracings meet. A change in size can be intentional. The source files keep the circles. The project represents them with short chords. The cylindrical walls in this exercise represent the two outlines at their floor heights. They do not describe individual mouldings.

The X axis of this project points right on the reference, with the origin at the lower left and Y increasing up as in the drawing DXF. Projected positions use the reference bar after applying the selected transform. To preserve angles, run the command again with `similarity` in place of `affine` and use a different output name. Review the similarity and affine check errors in `column-check.csv`. Floor height and Z do not come from the image. Do not assign a height without a source or a clearly marked estimate.

| Visible Workshop layer | Role in the new project |
| --- | --- |
| MASONRY, FOOTINGS, COLUMNS | Frame from the base to the top of the level |
| TRUSS | Beam at the top |
| OPENINGS, JOINERY, TREADS, SHAFTS | Plan line at deck level |
| Other layers | Drawing guide, excluded from the building wire |

Hidden objects stay out. Check the layers before export, especially at open doors and stairwells. New files are limited to the receiving editor's 80,000 strokes and 120,000 spans. Keep dense ornaments in separate drawings when needed. The program checks the crop sizes. With two crops of identical dimensions only you can verify their order and the chosen landmarks.

### Adapt the model to a different building

The museum recipe recognises its own set of named sheets. Dropping a different plan into that folder cannot recover its walls and roofs. For a new site, keep the same evidence record. Start one Workshop project per level. Export the calibrated, interpreted objects. Use `--storeys` to bring the drawings into Blueprint Studio in one coordinate system. Check the origin, X direction, Z and height on all floors. Reserve independent checkpoints. Set masonry to frame, overhead lines to beam, shaft markers to post and construction guides to guide. Keep openings, rooms and equipment that no view resolves out of the model. Save the editable project and reload it.

To write a custom assembly in Blood, start with `site_plates.blood` for the reference transform and pen filter. `site_geometry.blood` defines the shared points, edges and faces. `site_orders.blood`, `site_room.blood`, `site_street.blood` and `site_roof.blood` are the museum-specific decisions. `site_project.blood` splits members over the appropriate levels and writes a standard project. Change the site-specific choices for the new building. Record what each assumption would take to verify.

## 11. Hand over a reproducible set

Give the next person the source URLs and dates, file checksums, rights, original dimensions, crop, scale endpoints, a marked-up reference, the settings text, the mask and trace reports, the CAD units and layer key. Name the unresolved parts. Check the drawing on a second machine with the network disabled. Have another reader pick a landmark you did not choose. Record how far it misses.

| Symptom | Check first |
| --- | --- |
| A rescaled or flipped plate | Master pixel dimensions, orientation and the origin of the crop |
| Dark gutters and missing pale strokes | Compare the original at 1:1. Try another contrast before changing dust. |
| Ruler correct here but wrong at the other end | Printed insets, two axes, scan stretch, warped paper and page joins |
| Lots of small closed loops in CAD | Ink has two edges. Use the schematic layers for object edits. |
| CAD importer refuses a complete plate | Export a smaller detail. The built-in check handles up to 120,000 spans, 80,000 entities and 32 MiB. |
| Huge or incomplete scans | Keep P5 samples within 256 MiB, at most 65,536 per axis. Split a crop over 120 million pixels or 24,000 per axis. Leave an overlap and document each window. |
| Blank HTML or missing fonts | Run the build and package commands from the checkout root. Verify the matching BMT and BMS pair and a browser with WebAssembly enabled. |

### Rebuilding the named sets

Use the same extraction and tracing steps with the following stems. The settings in `examples/portico/recipes/` use the original master files. When extracting a page separately with `pdfimages -f N -l N -j`, select the main image. The zero-padded TIFF names are the original scans at the Library of Congress.

| Stem | Document or sheet |
| --- | --- |
| `front`, `136`, `plan` | 1883 report, PDF pages 10, 12 and 14 |
| `082`, `118`, `131`, `142` | 1883 report, PDF pages 16, 18, 20 and 22 |
| `west` | [Pension Building, HABS DC-76](https://www.loc.gov/item/dc0199/), [00001a.tif](https://tile.loc.gov/storage-services/master/pnp/habshaer/dc/dc0100/dc0199/sheet/00001a.tif) |
| `hall`, `east`, `cut` | [Lincoln Memorial, HABS DC-3](https://www.loc.gov/resource/hhh.dc0472.sheet?st=gallery), [00008a.tif](https://tile.loc.gov/storage-services/master/pnp/habshaer/dc/dc0400/dc0472/sheet/00008a.tif), [00013a.tif](https://tile.loc.gov/storage-services/master/pnp/habshaer/dc/dc0400/dc0472/sheet/00013a.tif) and [00019a.tif](https://tile.loc.gov/storage-services/master/pnp/habshaer/dc/dc0400/dc0472/sheet/00019a.tif) |

With all eight museum pairs in `work/museum` and the three memorial pairs in `work/lincoln`, run the complete sets.

```sh
work/portico --book work/museum museum work/museum/blueprints.pdf blue
work/portico --book work/lincoln memorial work/lincoln/print.pdf print
work/portico --archive work/museum museum work/portico.wasm work/museum/index.html
work/portico --archive work/lincoln memorial work/portico.wasm work/lincoln/index.html
```

Use the named editions only with the specified drawings. Their dates, feature windows and scales are specific to these sources. A different building can use `--sheet` and `--review` immediately.
