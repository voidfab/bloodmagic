# Blueprints and multilevel wireframes

[Cascade 17](../web_blueprint_studio/?site=campus) · [Pier 09 editor](../web_blueprint_studio/) · [Plan](../web_blueprint_studio/?mode=1) · [Wireframe](../web_blueprint_studio/?mode=2) · [Pier 09 map](../web_blueprint_studio/?site=3d) · [Match two points](../web_blueprint_studio/?site=match) · [Placed PDF](../web_blueprint_studio/?site=sheet) · [API](../api/bm_map_plans.html)

Use [assisted tracing](./plan-tracing.md) on a PDF or scan. Try [St. Croix](../web_blueprint_studio/desk.html?view=trace) or [Independence Hall](../web_blueprint_studio/desk.html?view=hall) to check wall proposals against the original drawings before lifting the accepted marks.

Use [Fieldbook](./fieldbook.md) to find a feature in an elevation and its photographs. [Compare the entrance](../web_blueprint_studio/fieldbook.html?feature=door) with the Library of Congress images of Independence Hall.

## Try Blueprint Desk

[Open the Blood editor](../web_blueprint_studio/desk.html) · [St. Croix Island Light](../web_blueprint_studio/desk.html?view=st-croix) · [Measure two elevations](../web_blueprint_studio/desk.html?view=checkpoints) · [Registered Pump Annex](../web_blueprint_studio/desk.html?view=annex) · [Compare three levels](../web_blueprint_studio/desk.html?view=annex&compare=1) · [Lift plans](../web_blueprint_studio/desk.html?view=annex&lift=1) · [Building section](../web_blueprint_studio/desk.html?view=section) · [Guided inspection](../web_blueprint_studio/desk.html?view=annex&tour=1) · [PDF light table](../web_blueprint_studio/desk.html?view=sheets) · [Play the tour](../web_blueprint_studio/desk.html?tour=1) · [Start at the process hall](../web_blueprint_studio/desk.html?view=edit) · [Walk](../web_blueprint_studio/desk.html?view=walk) · [Camera](../web_blueprint_studio/desk.html?view=lens)

This preview runs the same Blood drawing surface on desktop and WebAssembly. It starts with Cascade 17. Use the [full studio](../web_blueprint_studio/) for survey controls, maps and drawing sets. Save a project JSON there and open it in Desk to inspect the structure. Embedded images and site metadata are preserved in that project even when a view does not display them.

1. Press **T** to play a tour of your drawing. Pause with Space and step with the arrows. Escape restores your previous view.
2. Use **1** for the assembly, **2** for the plan, **3** to walk and **4** to edit. Page Up and Page Down move between levels. Use the floor strip to switch on touch screens.
3. In Edit, press **R** to trace and **C** to close a ring. Use **V** to select a path and drag its vertices. Press **K** and mark two points to calibrate a known length. **P** places a door or device. Select a single swing door and press **X** or use **Swap side** to move the hinge to the other jamb. The opening percentage and direction stay fixed. **B** opens levels and **G** opens source layers. Undo with **Z** and redo with **Y**.
4. The **File** menu opens JSON, gzip, ASCII DXF, SVG, PDF, PNG, JPEG and still WebP. Review imported paths, extents and skipped entities before adding or replacing a floor. **Trace as guide** keeps the reference in plan only. Save a project to retain editable drawing data.
5. Press **J** for printable plan and wireframe SVG or measured OBJ and DXF. Use **?** for shortcuts. In Walk, use **W A S D** to move, **Q E** to change eye height, **X** for X-ray and brackets to cycle saved viewpoints.

Run these from the repository root. Window dialogs use macOS. MP4 recording requires FFmpeg.

```sh
blood run --release blueprint_desk.main
blood run --release blueprint_desk.main -- --open docs/web_blueprint_studio/samples/pump-annex.dxf --plan annex.svg --scale 50
blood run --release blueprint_desk.main -- --width 1920 --height 1080 --tour-mp4 tour.mp4
blood run --release blueprint_desk.main -- --profile
```

The native executable also accepts `--blank`, `--guide`, `--project`, `--view`, `--wire`, `--obj`, `--dxf` and `--smoke`. Use one output per invocation.

### Inspect a PDF on the light table

Choose **File → Try Pump Annex PDF**, follow the [three-sheet example](../web_blueprint_studio/desk.html?view=sheets) or drop an unlocked PDF on the desk. The example downloads on request. Your local drawing stays in the browser or desktop app.

1. Select a thumbnail or use the left and right arrows. Home and End go to the first and last pages. Press **P** or select the page number to jump. A large scan can need an explicit selection before it shows a thumbnail.
2. Select a point to see a **3×** detail. Move the pointer or drag across the sheet to inspect other features. The point stays when you change the page, so you can compare the same spot on two sheets. **I** toggles the loupe. **H** switches between the blueprint treatment and the paper view. The rulers and loupe report output pixels from the top left. They do not indicate a physical scale. **Tab** reaches every key, and **Enter** presses it.
3. Choose the output size. The long edge defaults to 4096 pixels and can reach 8192 pixels within a 24 megapixel limit. Read **Output** for the actual width and height. The thumbnail and loupe use a smaller preview.
4. Choose **Open this page**, **Add level** or **Replace level** for a single PNG reference. A single-page PDF offers **Open as new drawing**. Calibrate before measuring or exporting.
5. Choose **Open all** or press **A** for one new drawing with a level per page. Check that title pages, sections and details really belong in the stack. The initial 4 m spacing is provisional. Adjust each elevation and storey height in **Levels**. Press Escape during import to keep your current drawing. If any page fails, you can still open individual pages.

A complete set can have up to 32 pages and 75,497,472 pixels in total, with up to 96 MiB of encoded image references. Reduce the long edge if the set is too large. Project files retain the rendered PNGs. Keep the original PDF separately.

The reader handles technical drawings with paths, rectangular clips, text, forms and common embedded scans. It uses local fonts, so check dimension labels against the source. Annotations, actions and interactive fields are omitted. Encrypted files, unusual image encodings, arbitrary clipping paths and shading operators can require a flattened PNG instead. If a page fails, choose another page or cancel. The input limit is 64 MiB and 4096 pages. Each rendered PNG must fit in 32 MiB.

```sh
blood run --release blueprint_desk.main -- --query '?view=sheets'
blood run --release blueprint_desk.main -- --open docs/web_blueprint_studio/samples/pump-annex.pdf --page 2 --edge 3000 --project transfer.blueprint.json
blood run --release blueprint_desk.main -- --open docs/web_blueprint_studio/samples/pump-annex.pdf --all-pages --edge 3000 --project set.blueprint.json
```

### Inspect a measured lighthouse

[Open the reconstruction](../web_blueprint_studio/desk.html?view=st-croix) · [Four elevations](../web_blueprint_studio/desk.html?view=elevations) · [Lift all five plans](../web_blueprint_studio/desk.html?view=st-croix&lift=1) · [Compare the survey](../web_blueprint_studio/desk.html?view=st-croix&compare=1) · [Play the tour](../web_blueprint_studio/desk.html?view=st-croix&tour=1) · [Project JSON](../web_blueprint_studio/samples/st-croix.blueprint.json)

Choose **File → St. Croix Island** or press **U** followed by **L**. The example downloads only when requested. The same project opens offline on desktop. It includes the scans, level registration, editable traces, doors and seven saved views. Save a copy before experimenting.

1. Start in **Structure** with the building at its estimated heights. Select **Separate** to move the floors apart for inspection. The chosen floor stays where it is, and selecting it again brings the same view back. **Duplicate** in Edit lifts a copy out of the chosen floor, a removed floor slides out to the side, and Undo brings it back from there. Change floors with Page Up or Page Down. On the Lantern level, **Isolate** shows the gallery, hatch, lantern room and chimney cap.
2. Use **Plan** to see the whole survey sheet. **H** cycles blueprint, original paper and trace alone. Zoom into the doors around room 105 and the west porch. Select a swing door to inspect its pivot and travel.
3. In **Compare**, choose **Lift plans**. Stop on the stack, select a point and slide to the assembly. Select a level label to change focus. **3D** takes the pin to the vertical check. The levels carry one shared horizontal coordinate system.
4. In **Walk**, use the brackets to move through the saved viewpoints. **Edit** lets you change the paths and placements like any other project.

```sh
blood run --release blueprint_desk.main -- --query '?view=st-croix'
blood run --release blueprint_desk.main -- --query '?view=st-croix&lift=1' --key End --view lighthouse.png
```

#### Reading the measurements

Each scan was calibrated separately from its printed 3 m bar. The bars span 326, 326, 325, 326 and 327 pixels in sheet order. The first floor sets the local origin and axis. A four-point fit with scale locked places each of the other floors. Independent checks measure discrepancies at features excluded from that fit. The coordinates in the CSV files start at the **lower left** of the included PNGs.

| Moving sheet | Fixed sheet | Fit RMS | Largest independent discrepancy | Points and residuals |
|---|---|---:|---:|---|
| Cellar | First floor | 52 mm | 83 mm | [CSV](../web_blueprint_studio/samples/st-croix-1.csv) · [Inspect](../web_blueprint_studio/desk.html?view=st-croix&check=1) |
| Second floor | First floor | 28 mm | 33 mm | [CSV](../web_blueprint_studio/samples/st-croix-3.csv) · [Inspect](../web_blueprint_studio/desk.html?view=st-croix&check=3) |
| Attic | First floor | 66 mm | 251 mm | [CSV](../web_blueprint_studio/samples/st-croix-4.csv) · [Inspect](../web_blueprint_studio/desk.html?view=st-croix&check=4) |
| Lantern | Attic | 23 mm | 29 mm | [CSV](../web_blueprint_studio/samples/st-croix-5.csv) · [Inspect](../web_blueprint_studio/desk.html?view=st-croix&check=5) |

The stair enclosure on the attic sheet differs by as much as **251 mm** from the selected first-floor points. The outlines may represent different wall faces. The model preserves that discrepancy in the registration. The lantern check is relative to the attic and inherits its uncertainty. These residuals describe the chosen points on the drawings. They cannot establish the accuracy of a physical survey.

The 3D reconstruction is interpretive. Walls follow simplified runs. Door positions, widths and hinges follow readings of the plan arcs. Storey elevations of −2.12, 0, 3.03, 5.18 and 8.07 m, roof profiles, hidden members, openings, trim and hardware use estimates. The drawings supply no ground control for this project. The model is unsuitable for construction or navigation.

#### Drawing credits

The [Historic American Buildings Survey, ME-168-A](https://www.loc.gov/item/me0163/) records St. Croix Island Lighthouse and Residence. The 1976 Acadia National Park Project sheets credit Jack W. Schafer, Arthur L. H. Edwards, Stephen A. England and Lennard A. Roberts. The [Library of Congress collection](https://www.loc.gov/resource/hhh.me0163.sheet?st=gallery) includes the originals. Sheets 1–5 are embedded as reduced grayscale drawings. The optional elevation file contains reduced grayscale copies of sheets 6–9. See the [collection rights notice](https://www.loc.gov/rr/print/res/114_habs.html). The BloodMagic tracing, inferred geometry and viewpoints are separate work.

### Compare the exterior elevations

[Inspect all four sides](../web_blueprint_studio/desk.html?view=elevations) · [Download the upright drawings](../web_blueprint_studio/samples/st-croix.elevations.json) · [Projection API](../api/bm_plan_editor.html) · [File API](../api/bm_plan_exchange.html)

From **Compare**, choose **Elevations** or press **E**. On a narrow screen the button reads **Faces**. The St. Croix example requests the four drawings together when you enter this view. Ordinary plan visits leave them unloaded. On other projects the four default faces use the local axes. The axis label describes the direction to the right on screen.

1. Select **West**, **North**, **East** or **South**. The number keys 1–4 pick a sheet. Left and Right step between them. Drag the divider to compare the scanned linework with the model at the same scale. **V** turns the divider. **W** cycles through Swipe, Overlay, Survey and Model.
2. Choose a checkpoint, or press Page Up or Page Down. A cyan ring marks the projected estimate. An orange square marks the observation on the drawing. The two components give observed minus expected in the plane of the drawing. A positive value means right or above. The large number is the in-plane distance. **Inspect point** or Enter centres the overlay on that pair. **F** restores the building view.
3. Drag to pan and scroll to zoom. Click or tap a point to read its station and height in metres. Station is the signed distance to the right of the datum. A single drawing leaves depth unknown. **H** changes the paper treatment, **D** toggles storey heights and **P** shows the entire sheet. Escape returns to Compare.

#### What the differences mean

The 3 m scale bars set the scale and compensate for a slight rotation of the scan. Each datum uses the projected outer corner of the main wall at the assumed first-floor reference line. The project axes point south (+X), east (+Y) and up (+Z). The gallery centre, finial and ridge are hand observations against estimated positions in the reconstruction. None of these three checkpoints changes the registration. Treat the differences as a way to inspect the reconstruction. They do not establish construction tolerances or actual deformation.

| Sheet | Screen right | Finial tip ΔZ | Gallery deck ΔZ | Main ridge ΔZ |
|---|---|---:|---:|---:|
| 6 · West | +X | −153.0 mm | −67.1 mm | −90.7 mm |
| 7 · North | −Y | +4.2 mm | +51.0 mm | −21.6 mm |
| 8 · East | −X | −35.4 mm | −15.9 mm | −22.0 mm |
| 9 · South | +Y | +37.7 mm | +64.8 mm | +7.3 mm |

#### Use your own elevation set

Open the plan first, then drop a `.elevations.json` file on the desk or choose **Open set** in Elevations. Keep it with the plan. Saving a project leaves this companion file separate. If you recalibrate the reference floor, rebuild the set against the new coordinates.

Use `bm_plan_exchange.ElevationSet.new(document,index)` to capture the project title and the reference floor's name, origin, axes, scale and height. The API takes a zero-based floor index. The file uses a one-based level number. Each of up to four sheets needs a unique name, source label, embedded still image, scale bar and datum. Set `bearing` in degrees counterclockwise from local +X to screen right. The `datum` pixel corresponds to the `anchor` XYZ position in metres. The `bar_start` and `bar_end` points run left to right along a horizontal dimension of known length in `metres`. In this file all pixel pairs use the **upper left** of the oriented raster. Rows increase downward.

Supply up to 32 checks per view. Each has a name, a pixel pair and an expected local XYZ position in metres. A set may also have no checks. `json(document)` verifies the reference, bars, points and embedded images. The file limit is 64 MiB, with the same input formats and pixel bounds as [scanned plans](#trace-a-scan-in-blueprint-desk). The reader rejects a mismatched reference floor before replacing a view.

```sh
blood run --release blueprint_desk.main -- --query '?view=elevations'
blood run --release blueprint_desk.main -- \
  --open docs/web_blueprint_studio/samples/st-croix.blueprint.json \
  --elevations docs/web_blueprint_studio/samples/st-croix.elevations.json \
  --key 2 --key PageUp --key w --view north-ridge.png
```

### Register an upright scan

[Inspect the west scale and datum](../web_blueprint_studio/desk.html?view=register) · [Open the practice site](../web_blueprint_studio/desk.html?view=annex&compare=1)

Use a measured elevation or an orthorectified side view. A perspective photo has varying scale across the image. These controls solve for a single scale and rotation, so rectify the image first. A vertical sheet is separate from the plan. **Apply and save** writes a complete `.elevations.json` companion. Save the plan as well. Opening the two files together restores the comparison.

1. In Compare, choose the calibrated reference floor. Open **Elevations** with **E** and choose **Add sheet** or press **N**. Choose a PNG, JPEG or WebP up to 32 MiB. The reference floor of the first sheet is kept when adding more sides. Use **Calibrate** or **R** to revise an existing side.
2. Pick the **Bar start** and **Bar end** from left to right along one horizontal dimension. A printed scale works well. **Bar** or **M** takes the true distance in metres. The two points determine the scale and correct a slight rotation of the scan.
3. Pick a **Datum** on the drawing. Set its XYZ coordinates in the project frame in metres, including the **absolute** Z height. One image can measure a horizontal position and a height. The anchor also supplies the plane's depth.
4. Set **Right** to the angle from the project's +X axis to screen right, counterclockwise in degrees. For a drawing with +X to its right, enter 0°. For −Y, enter −90°. The orange arrow points right on the sheet. Blue points into it. Drag the dial on larger screens, hold Shift for 15° steps or press V to turn a quarter clockwise.
5. Check **Model** over the survey before accepting. Use distinct sheet names. Choose **Apply and save** or press Enter. The desktop and browser use the same file format. To export again, choose **Save set** or press S in the reader.

A new set can contain up to four drawings. **Shift+N** starts a new set on the same reference floor. The current set stays available until the new registration is accepted. **Escape** cancels. Source image data is embedded as supplied and can include camera metadata. Each set has a 64 MiB limit.

| Task | Controls |
|---|---|
| Select the bar ends or datum | 1, 2, 3 |
| Edit a selected image position | X and Y use pixels from the top left after camera rotation |
| Move a mark | Drag it or use arrows for 1 px and Shift+arrows for 0.1 px |
| Edit values | M for length, R for angle, J K L for anchor X Y Z |
| Change labels | T for sheet name and U for source |
| Inspect | I centres a detail, F fits the sheet, G changes the magnifier, H switches paper and W toggles the model |
| Undo or redo within the draft | Z or Shift+Z |

On the St. Croix west elevation the 3 m bar runs from (1939.5, 2107.5) to (2270.5, 2106.5). The datum (1323.5, 1674.5) corresponds to (0.04, 0, 0) m. The scale is about 9.063 mm per pixel. Dragging a control by a fraction of a pixel is useful for reproducing a picked position. The survey's precision depends on the drawing and control quality.

The native command can also take a raw scan with `--add-elevation`, use `--text` to fill the active field and export the accepted set with `--save-set`. This example changes a copy of the west sheet's source label. Re-entering scale, datum or angle leaves the observations at their original image positions.

```sh
blood run --release blueprint_desk.main -- \
  --open docs/web_blueprint_studio/samples/st-croix.blueprint.json \
  --elevations docs/web_blueprint_studio/samples/st-croix.elevations.json \
  --key r --key u --text "West elevation, review" --key Enter \
  --key Enter --save-set reviewed.elevations.json
```

### Locate the same mark in two elevations

[Pair the west and north drawings](../web_blueprint_studio/desk.html?view=paired) · [Play the seven-stop tour](../web_blueprint_studio/desk.html?view=paired&tour=1)

Choose **Pair in 3D** in the elevation reader or press **B**. A is the drawing on the left and B is on the right. Each fixes a horizontal station in the project frame. Follow the two sight lines until they cross in plan. At that XY location the marks can give different Z readings. The gauge shows both readings and a square for the model estimate. **B − A** is positive if B is higher. The calculation uses the full values before rounding. A small difference can be below the precision of the original survey.

For the St. Croix finial, choose **West / North** and **Finial tip**. The sight lines cross at X 6.093 m, Y 3.887 m. West reads 11.4470 m and North 11.6042 m. The height difference is +157.2 mm. Changing the gap between panels leaves those readings fixed.

- Use the tabs or **[** and **]** to change the pair. Page Up and Page Down choose a common mark. Enter focuses the camera on it. Press Enter again to step back.
- Drag the scene to turn and tilt. Shift-drag pans. Scroll or use + and − to zoom. Click a coloured label or press Home or End to face a drawing. The slider turns between A and B. Space starts or pauses the turn. **F** restores the default view.
- **Sheets**, **Model**, **Rays** and **Spread** control the view. Their shortcuts are H, W, R and G. Spread moves the drawing planes along the sight lines. This distance is for inspection only.
- **Play tour** or T starts the walkthrough. Step with the arrows or pause with Space. **Explore** or Enter keeps the current camera. Exit the tour to restore the previous view. Escape from the pair returns to the original flat sheet.
- **Mark point** or M opens the [checkpoint editor](#measure-a-feature-on-two-drawings). **New** there or N here starts a fresh point.
- **Get CSV** or X exports the displayed pair and all its matched checkpoints. The one-based sheet and mark indices refer to the companion file. The report includes original pixels, the measured XY, both heights, B − A, model coordinates, measured minus model offsets and the absolute sine of the angle between views. Distances are in metres.

The room pairs a checkpoint only when its name and expected model coordinates identify a single match on each side. Order within a sheet is immaterial. The sight lines use the two *observed* pixels. The model estimate identifies the shared feature and supplies the comparison values. Opposite drawings cannot locate a point in plan. The viewer also skips pairs with an absolute sine below 0.1 because nearly parallel lines amplify small picking errors. See [Elevation.crossing](../api/bm_plan_editor.html) and [ElevationSheet.correspondence](../api/bm_plan_exchange.html).

```sh
blood run --release blueprint_desk.main -- --query '?view=paired' \
  --key PageDown --key g --view finial.png
blood run --release blueprint_desk.main -- \
  --open docs/web_blueprint_studio/samples/st-croix.blueprint.json \
  --elevations docs/web_blueprint_studio/samples/st-croix.elevations.json \
  --key b --report west-north.csv
blood run --release blueprint_desk.main -- --query '?view=paired' \
  --width 1920 --height 1080 --tour-mp4 elevations.mp4
```

### Measure a feature on two drawings

[Open the checkpoint editor](../web_blueprint_studio/desk.html?view=checkpoints) · [See the paired wireframe](../web_blueprint_studio/desk.html?view=paired)

Choose two registered elevations under **Pair in 3D**. Click **Mark point** or press **M** to inspect the selected checkpoint. Press **N** to start a new one. You can measure two positions as soon as the drawings are registered, even if the building has no model for that feature.

1. Choose the same physical feature in each drawing. Click once to place an observation. Drag the point to refine it. On a phone, tap the sheet name to switch between A and B.
2. Use **Detail** to bring the marks closer. The two drawings and the two magnifiers share a vertical scale. They correct for the rotation of the scans. An amber line shows A's height on both drawings. A blue line does the same for B. **B − A** is positive when B is higher.
3. Choose **Point CSV** or press **C** to keep a single measurement. The 14 columns give one-based sheet numbers, original pixel positions, observed X and Y in project metres, two heights, their difference, the absolute sine of the angle between views and both scales in metres per pixel. This file records what you picked. It excludes model coordinates and leaves both documents untouched.
4. To keep the feature as a named checkpoint, click **Name point** and enter its expected model X, Y and Z in metres. Use an independent source for those values. A square marks the model position. The coloured point shows your observation. Moving the square cannot change the measured heights.
5. Choose **Apply and save**. The revised `.elevations.json` opens in the same 3D view. Save this companion alongside the plan. **Get CSV** in the 3D view exports all shared checkpoints on the current pair, including offsets from the model. Press **S** there to save the companion again.

Use the two chevrons beside the name to select a known feature, including one that appears on another sheet. This lets you extend a checkpoint to a new view. Changing its name or model coordinates affects every matching sheet. Only the two open drawings get new pixel positions. **Remove** asks before deleting those two observations and leaves other sheets intact.

| Task | Controls |
|---|---|
| Choose A or B | 1 or 2, or tap the sheet name |
| Choose an existing point | Page Up, Page Down or the bracket keys |
| Move an observation | Arrow keys for one pixel, Shift and arrow keys for 0.1 pixel |
| Enter pixel X or Y | X or Y, measured right and down from the top left |
| Enter name or expected model X, Y, Z | T for name, J, K and L for model coordinates |
| Compare the source and wireframe | H switches paper treatment, W toggles the model and G toggles guides |
| Change magnification | I for detail, F to fit, scroll or + and − for zoom |
| Pan | Drag away from the point, or Shift-drag over it |
| Review a change | Z to undo, Shift+Z to redo, Escape to discard the draft |
| Clear the active pixel pair | Delete clears the active sheet's X and Y. Shift+Delete requests removal on both sheets. |

The editor accepts zero as an image coordinate. A blank field stays unmeasured. Subpixel controls help with precise placement. The source resolution and the quality of the registration still limit what you can infer from a small difference.

#### Reproduce a measurement

The St. Croix west and north drawings have an existing mark at the tip of the finial. The first command exports that observation from the two source images. The second opens the same point and writes the common-scale view.

```sh
blood run --release blueprint_desk.main -- --query '?view=checkpoints' \
  --key PageDown --report finial.csv
blood run --release blueprint_desk.main -- --query '?view=checkpoints' \
  --key PageDown --key i --view finial-detail.png
```

Use [PixelInput and PixelGrid](../api/bm_light_table.html) in a custom editor. [ElevationSet.observation_csv, mark_pair and remove_pair](../api/bm_plan_exchange.html) provide the file operations. A failed change leaves every sheet in place.

### Compare the Pump Annex drawings

Choose **File → Open registered Pump Annex** or [inspect the assembly](../web_blueprint_studio/desk.html?view=annex). The [practice PDF](../web_blueprint_studio/samples/pump-annex.pdf) and [ground frame DXF](../web_blueprint_studio/samples/pump-annex.dxf) load on demand. Use **2** to inspect a plan. Press **H** to cycle between the drawing treatments, then **1** to see the geometry in space. Select a device or use the arrows in **Placement**. **Through lens** opens a camera viewpoint.

The example takes 20 m from grid A1 to E1, places the origin at A1 and matches the upper levels to that baseline. A7 and E7 are independent checks on each upper sheet. The twelve ground perimeter vertices are also compared with the DXF in millimetres. These are known marks on the practice drawings. To trace your own plans start with the light table.

The example combines the ground DXF with hand-placed geometry on three sheets. It adds illustrative equipment, doors, sensors, cameras and five viewpoints. The site location and placements are fictional. The device rings show horizontal distances in metres. They do not predict detection range.

```sh
blood run --release blueprint_desk.main -- --query '?view=annex'
```

### Check a position across floors

Open the [three plans](../web_blueprint_studio/desk.html?view=annex&compare=1) or press **5** on a drawing with several floors. The **Compare** tab is called **Stack** on a phone. Desktop windows show up to three floors. Narrow windows keep a larger drawing and the same controls for changing levels.

1. Move over a plan to follow the same local X and Y through each measured level. Click or tap to pin it. A cyan crosshair marks the corresponding position on other levels. Use **Unpin** or Space to release. Hold Shift to bypass snapping. To compare a specific part of a scan, choose **Set scale** on the unmeasured floor first.
2. Drag to pan. Use the wheel or **+** and **−** to zoom. Choose **Fit** or press **F** to restore the full extent. **H** cycles through the blueprint composite, the original reference and the trace. Source images stay in the project. Page Up and Page Down switch floors. Home and End move to the first and last.
3. Use **View in 3D** or **Open plan** to carry a measured pin to the drawing. Use the level labels to inspect the true elevations. Separating the levels changes only the view. On a wide screen **Vertical check** shows the nearest placement by horizontal distance to its mounting point on each visible measured level. Select its tag for details.
4. Press **5** again to compare from the same position. **Close** cancels a comparison. Outside the table, **Clear pin** or Escape removes the inspection point. Pins and panning are local to the view. The saved drawing contains the registration.

```sh
blood run --release blueprint_desk.main -- --query '?view=annex&compare=1'
```

### Lift plans into the wireframe

Open the [interactive lift](../web_blueprint_studio/desk.html?view=annex&lift=1) or choose **Lift plans** in Compare. On a phone this is **Lift**. The active level and at least one other visible level need a measured scale and drawing content. The desk raises up to five adjacent measured drawings in elevation order. Page Up and Page Down move along a taller stack. In the assembled wireframe the surrounding measured traces appear too. A level with a hidden or uncalibrated plan stays out of this view. On projects with at least four traced, registered floors the tour also isolates the highest one when it has no other dedicated stop.

- Drag the timeline in either direction. **Plans** lays the drawings side by side, or vertically on narrow screens. **Stack** separates them for inspection. **Assembly** shows the stored elevations. The intermediate gaps are display offsets. The labels always show project heights.
- Choose a position on a sheet or in the tilted view. Where sheets overlap, the selected floor takes priority. Use the level tags to change it. **Pin** (**P**) chooses the nearest placement to the centre of the stack on the active floor, or the centre itself if the floor has none. **Unpin** clears the mark.
- Drag the tilted sheets to orbit. Use the wheel or **+** and **−** for zoom. **F** resets the viewing angle and zoom. **H** switches the drawing treatment. A scan by itself stays a plane at every step. Trace geometry to see walls and equipment rise.
- **Space** plays, pauses or returns from the assembled view. Left and right step along the track. Home and End select its endpoints. **1** opens the assembly and **2** opens the active plan with the pin. Escape or **L** goes back to Compare.
- With reduced motion enabled, Play goes directly to its endpoint. You can still scrub to any intermediate view.

[Play the guided inspection](../web_blueprint_studio/desk.html?view=annex&tour=1) or press **T** on a project. The tour uses the available registered drawings, placements and saved views. For Pump Annex it starts with a wipe and follows one position into the wireframe, a sensor detail, a simulated camera view and the walks. Set a pin first to choose the position. Use Space for pause or resume and the arrow keys to step. **Explore** (**Enter**) leaves the tour at the displayed view so you can work there. **Exit** (Escape) restores the starting view. Finish a pending trace to enable Explore.

```sh
blood run --release blueprint_desk.main -- --query '?view=annex&lift=1'
blood run --release blueprint_desk.main -- --query '?view=annex' --width 1920 --height 1080 --tour-mp4 inspection.mp4
```

### Cut a section through the building

[Cut through the lighthouse](../web_blueprint_studio/desk.html?view=st-croix&section=1) · [Pump Annex](../web_blueprint_studio/desk.html?view=annex&section=1) · [Cascade 17](../web_blueprint_studio/desk.html?view=section)

[Play the lighthouse section tour](../web_blueprint_studio/desk.html?view=st-croix&section=1&tour=1) · [Tour Pump Annex in section](../web_blueprint_studio/desk.html?view=annex&section=1&tour=1) · [Tour Cascade 17 in section](../web_blueprint_studio/desk.html?view=section&tour=1)

Press **5** for Compare, then **C** for Section. On a small screen the button reads **Cut**. The plan and the wireframe share one vertical plane. The line runs from A to B. Small arrows point into the part you keep. The plan dims the part in front of the cut. The section uses the heights stored in the project. All visible levels with constructed geometry need a measured scale. A scan alone supplies no wall heights or openings.

- Tap or drag on the plan to move the section. Drag A or B to turn the cut around the orange point. Up and Down move 0.10 m along the normal. Left and Right turn by 15°. Hold Shift for steps of 0.01 m or 1°. The angle is counterclockwise from the project's positive X axis.
- Choose **Turn** (**Q**) for a quarter turn or **Reverse** (**R**) to look from the other side. Drag the lower track to sweep the building by hand. **Space** runs or pauses the sweep. Reduced motion takes it straight to the next stop. **Home** centres the cut and restores the initial direction.
- Use **V** for a flat elevation or an angled cutaway. The wheel and **+** or **−** zoom the frame. Drag it to pan. **Fit** (**F**) resets the camera. Level tags show elevation in metres. Select a tag or use Page Up and Page Down to follow a different floor. **H** cycles reference treatments.
- Blue and white lines show retained geometry. Orange points mark individual structural edges at the cut. Brighter strokes indicate intersections with traced frames and modeled surfaces. Loose lines stay independent. A traced frame has a height but no wall thickness. The edge count includes shared endpoints. It does not count walls.
- Tap a visible fixture anchor to read its tag, elevation and depth behind the plane. **D** toggles placements, including doors. **Pin cut** (**P**) returns to Compare with the current pivot. Reopen Section to recover the angle. **Escape** leaves the previous pin alone. A pin lasts for the working view.
- **Play tour** (**T**) follows the cut from a plan to an elevation and into a second view. It uses visible placements in your drawing. With placements hidden or absent it follows floor heights. Use **Space** for pause and resume, Left and Right to step, **Explore** or Enter to keep the current view, and **Exit** or Escape to restore the original cut. Reduced motion switches between the views without a moving camera.
- Select a label on the plan or the section to open that placement in 3D. You can also press **Enter** when a label is selected outside playback. Orbit around the placement, then use **Back to cut** or **Escape** to return to the same section, scale and selection. Choosing another workspace or opening another drawing leaves this inspection.
- **Get SVG** (**X**) produces a flat section regardless of pan, zoom or tilt. The current print denominator applies, initially 100. The plot uses one model millimetre per SVG unit. Its origin is the pivot at project elevation zero. Each visible layer and included fixture has a group. The file carries the XY origin in metres and the unit axis in `data-origin-m` and `data-axis`. Use the project JSON for editable geometry.

Native example with a 1:50 print and the opposite viewing direction

```sh
blood run --release blueprint_desk.main -- --query '?view=st-croix&section=1' --key r --scale 50 --section lighthouse.svg
blood run --release blueprint_desk.main -- --open survey.blueprint.json --key 5 --key c --key v --view elevation.png
```

For an exact cut in Blood, use [Section.through](../api/bm_plan_editor.html) with a model point and an angle in radians. Use `clip` for spans and `slice` for triangle intersections. `project` returns station, elevation and signed depth in metres. [section_svg](../api/bm_plan_exchange.html) takes a drawing, the section, a selection and a print denominator.

### Align levels and check the result

Start with a measured level. For a new PDF set, select a floor in **Compare**, choose **Set scale**, mark a known distance and enter its length in the displayed unit. Use **Align** in Edit to set the origin and positive X direction. Return to **Compare** with **5**. To practice with existing measurements, open the [registered Pump Annex](../web_blueprint_studio/desk.html?view=annex&compare=1).

1. Choose **Match levels** (**Match** on a phone) or press **M**. Pick a measured reference with the upper or lower arrow key and the moving sheet with the left or right arrow. The arrows beside each floor name do the same job. Both floors must be visible. After placing a mark, use **Reset** before changing floors.
2. Pick a point on the reference, then the same point on the moving drawing. On a phone, the view switches sheets for you. Repeat at a distant point. For the Annex use A1 and E1. Use **N** for snapping to grid intersections and vertices, Shift to bypass it and **I** for a 3× loupe. Drag to pan and use the wheel to zoom each sheet independently. **H** cycles the display treatments.
3. The desk finds a translation and rotation. **Lock scale** retains a measured scale. Unlock it to fit one uniform scale factor too. The fit keeps the original handedness and straight angles. It cannot correct mirrored scans, skew or local distortion.
4. The next pair defaults to an independent check. Try A7 and E7. A check reports the error at that location and has no influence on the fit. Two fitted points alone can give a near-zero RMS even when the rest of the sheet is wrong. Use **Fit next** or **Check next** (**C**) to change the role of the next pair. You can mark up to 32 pairs. **Undo mark** (**Z**) removes one side at a time.
5. Choose **Swipe** (**W**) to inspect the proposed overlay. Drag the handle or use left and right to move the seam. **V** switches the split direction. **Points** takes you back to the marks. Swipe with no marks to compare existing registrations.
6. **Get CSV** (**X**) downloads the fitted and independent readings before you commit the change. The report includes each original Y-up point in drawing units, the two local positions, signed moving-minus-reference offsets in metres, error lengths, group statistics and the proposed transform. Level and point numbers start at one. Empty check fields mean no independent measurement.
7. **Apply** (**Enter**) commits the transform as one edit. **Z** undoes it and **Y** redoes it in Compare. **Cancel** discards the proposed match. Escape steps out of Swipe, then out of Match. Save the project to retain the registration. Keep the CSV separately if you need a record of the points.

### Inspect a survey point

[Check the stair enclosure](../web_blueprint_studio/desk.html?view=st-croix&check=4) or choose **File → Check stairs**. The viewer opens on the largest independent discrepancy. With no independent checks it starts at the largest fit residual. You can also choose **Inspect** (**D**) while matching your own levels.

- A blue ring marks the reference and an orange square marks the moving observation. The vector connects them at drawing scale. X and Y show **moving minus reference** along the project's local axes. The heading gives the straight-line distance.
- Tap a numbered label in Match, choose a point below the drawings or use **Page Up** and **Page Down**. A bar spans the full track at the largest error in the current set. Short labels **F** and **C** mean fit and check. Drag either view to pan both. On wide displays drag a small plan to move the magnified view. **Fit** restores the selected area.
- **Swipe** (**W**) puts the two views on the same pane. Drag the split or use the left and right arrows. **V** turns the split and **H** switches among the composite, paper and trace.
- **Use for fit** or **Hold out** (**G**) changes one role in the preview. Keep at least two distinct fit points. In the attic study, including check 06 reduces its residual from 250.6 to 191.3 mm but increases point 01 from 95.2 to 159.5 mm. Use **Hold out** to return 06 to the independent set.
- **Points** goes back to editing the observations. **Cancel** leaves the drawing untouched. **Done** closes an already aligned fit without an undo step. **Apply** changes the moving level. Save the report separately with **Get CSV** to keep the observations.

### Reopen or supply observations

Open the matching project first, then use **Open drawing** (**O**) or drop a registration CSV on the desk. The reader recomputes the fit against the current drawing. It checks the full report's local positions, offsets, statistics and transform for agreement. A file identifies levels by number, so check the drawings and their order even when the numbers agree. A changed scale or origin can invalidate the report.

For new observations, save the following nine-column format as a UTF-8 CSV. This example reconstructs the same attic check on [St. Croix Island Light](../web_blueprint_studio/desk.html?view=st-croix).

```csv
point,role,reference_level,moving_level,reference_u,reference_v,moving_u,moving_v,scale_locked
1,fit,2,4,1503,858,1514,862,1
2,fit,2,4,2312,865,2306,865,1
3,fit,2,4,1504,1724,1508,1730,1
4,fit,2,4,2304,1733,2300,1733,1
5,check,2,4,2083,1045,2072,1045,1
6,check,2,4,2298,1047,2272,1045,1
```

Use unquoted values, a decimal point, LF or CRLF line endings, consecutive point numbers starting at one and a single pair of visible levels. Supply 2–32 distinct pairs in at most 64 KiB. Use **fit** to solve and **check** to measure independently. The U and V coordinates are on the original sheets, increasing right and up. For a scan use the bottom-left origin and the embedded image's actual pixels. Set `scale_locked` to 1 on every row to keep the moving level's measured scale, or 0 to estimate a uniform scale. The reference must be calibrated.

In Blood, [bm_plan_exchange.read_match_csv](../api/bm_plan_exchange.html) returns the observations and a candidate fit. Only [Drawing.match_level](../api/bm_plan_editor.html) changes a drawing. [bm_light_table.Offset](../api/bm_light_table.html) works with any two positions in a common Y-up coordinate system.

To check files on the desktop, run these commands at the workspace root. The first writes a report, the second renders a preview, and only the third applies the candidate to a new project file.

```sh
blood run --release blueprint_desk.main -- --open site.blueprint.json --points controls.csv --report checked.csv
blood run --release blueprint_desk.main -- --open site.blueprint.json --points controls.csv --view check.png
blood run --release blueprint_desk.main -- --open site.blueprint.json --points controls.csv --key Enter --project aligned.blueprint.json
```

### Match a door to a plan

In **Edit**, choose a swing door, set its width and rotation to span the opening, then use **Swap side** to put the hinge on the marked jamb. At zero rotation the door swings toward the top of the source drawing. **Left** and **Right** are read while facing the direction the door opens. Zoom in on the selected door to see its swing arc. The solid part shows the current opening and the dotted part shows the remaining travel. Rotate the fixture by 180° to reverse the direction. Press **Z** to undo.

In a saved project, `right_hinge: true` places the pivot at the positive end of the door’s local X axis. An absent field selects the original negative end. The optional field applies to single swing doors. Use the Blood desk to preserve this choice. Older viewers can ignore it. The wireframe and geometry exports include the leaf at the chosen angle.

### Trace a scan in Blueprint Desk

Open a still image or drop it on the desk. Review the pixel dimensions and choose **Open as new drawing**, **Add level** or **Replace level**. Replacing a floor keeps its elevation and storey height. A scan starts without a physical scale.

1. In Edit choose **Scale** or press **K**. Zoom in, select the two ends of a marked dimension and enter its real length in the displayed unit. Check another span with **Measure**. In **Align**, pick the origin and a second point on the positive X axis.
2. Open **Layers** to adjust opacity, reverse the tones or show the original image. **H** cycles between the blueprint, the original and just your annotations. These display choices leave the source file unchanged.
3. Trace perimeters with **R** and **C**, then add doors and devices with **P**. Press **1** for the assembly. Use the floor strip to compare the same reference at several elevations.
4. Save the editable project to keep the original image, including any file metadata. Duplicated floors share one copy. Hiding an image still saves it. To leave it out of an export, choose **Remove reference** in Layers on each linked floor, then save again. The drawn geometry stays in place. SVG, OBJ and DXF exports contain linework and omit the image.

Blueprint Desk checks every embedded image before replacing the open drawing, including images on hidden levels. It uses [Gray8](../api/bm_light_table.html) for the display cache only when every pixel is opaque gray. A single coloured or translucent pixel keeps the full RGBA image. Saving always preserves the original encoded bytes.

Each file can be up to 32 MiB, with a maximum of 16,384 pixels per side and 33,554,432 pixels overall. A project can hold up to 75,497,472 pixels across distinct images. Embedded data is also subject to the project limits.

## Explore Cascade 17

Choose **Open in Workspace** in the export panel to [annotate a calibrated vector copy](./workspace.md), arrange layers and save viewpoints. The transfer omits sheet images. Keep the original drawing for editing.

[Trace a placement in Strata](../web_strata_studio/?mode=2&view=flow&tag=CAM-202) to see how the six levels divide the equipment inventory. Pick a strand and choose **Blueprint** to open the matching tag here.

[Open the 3D site](../web_blueprint_studio/?site=campus) · [Walkthrough](../web_blueprint_studio/?site=campus&view=walk) · [Eye level](../web_blueprint_studio/?site=campus&view=eye) · [Entrance](../web_blueprint_studio/?site=campus&view=eye&stop=3) · [Section](../web_blueprint_studio/?site=campus&view=section) · [Survey window](../web_blueprint_studio/?site=campus&view=window) · [Drawing set](../web_blueprint_studio/?site=campus&view=drawings) · [Edit the sheets](../web_blueprint_studio/?site=station&mode=1)

Cascade 17 is a fictional field station on real survey data near Mount St. Helens. Its six editable levels run from a service gallery to a telemetry mast. There are 256 placements, including doors and 13 mounted cameras. The building, equipment, utility routes and boundary are examples. The point cloud describes the existing terrain. It contains no returns from this building. No device is connected to a live system.

Start with **3D site**. Drag to orbit, Shift-drag to pan and scroll or pinch to zoom. **Isolate** focuses on the active level. **Layers** lets you show or hide systems, decks, markers and individual levels. Use **Cut** to move a plane through X, Y or Z. **Flip** keeps the other side. For X and Y, the strip shows the geometry within a band centred on that plane. Click the strip or choose **Section** to expand it. The band has its own width in metres. The exploded gap is disabled during a cut.

### Move through the wireframe

Open [the catwalk](../web_blueprint_studio/?site=campus&view=eye&level=3), choose a viewpoint in the top bar, or click the linked plan to move the eye. The fan on the plan shows your current direction and horizontal field of view. The level and stop numbers in these example links start at 1.

- Drag or use the arrow keys to look. Press W and S to move forward and back, A and D to move sideways, Q and E to lower and raise the eye. The on-screen arrows also move the camera.
- Shift-drag to slide or change eye height. Scroll or pinch to change the field of view. **Fit** returns to the first viewpoint on this level.
- Use the save icon beside the viewpoint selector to name a view or enter its eye height and pitch. Each level can hold 64 views. Save the project to keep them.
- **X-ray** reveals edges behind opaque construction. The default hides lines behind closed convex decks and matching base and cap outlines. Unpaired edges, glazing and door symbols remain wireframes. The camera can pass through geometry.

### Record a walkthrough

Open the [eight-move example](../web_blueprint_studio/?site=campus&view=walk) and press Play. Use the arrows to skip a move, drag the time slider to inspect a frame or take over by dragging the view. **Walk** in Eye level starts from the current move when available. The example link opens paused. With reduced motion, use the explicit playback control or the slider.

To add a move, save a starting viewpoint, move to the endpoint on the same floor and choose the save icon again. Under **Walkthrough**, choose **Set as end of** and select the starting view. Save and play it to check the path. The camera travels in a straight line and turns through the shorter angle. Each move begins with a cut, so you can change floors between shots. Hidden floors are skipped. **Isolate** limits playback to one floor. To remove a move, select its starting view and choose **Remove endpoint** in the save dialog.

### Place a door or instrument

Open the [entrance camera](../web_blueprint_studio/?site=campus&tag=CAM-201) or search by tag, zone or device name. Choose the thumbnail marked **Detail** to rotate the part and see its dimensions. **Surroundings** clips nearby geometry around the selected mount. For a door, change **Opening** and choose **Apply opening** to update the model. The four opening types are swing, double, sliding and rolling shutter.

1. Use **Place** on a calibrated level. Choose the type, unique tag, room, height above the floor in metres and rotation counterclockwise from project +X.
2. For doors, enter the width, height and opening percentage. Leave a clear gap in the wall. Place the centre of the opening on its threshold. Door rotation specifies the wall direction. A placement leaves existing wall geometry intact.
3. Choose **Pick on plan**. Click the insertion point. If snapping is enabled, hold Alt to bypass it. Escape cancels the placement.
4. Use **Locate** to centre the selected item. **Move** places it again. **Edit** accepts exact grid coordinates, changes its type or mount, copies it with a new tag, or deletes it. Undo and redo include placement changes.

The 28 types cover doors, security, building controls, network equipment, IoT sensors and life safety. Placements follow their sheet through registration changes. Hardware dimensions stay in metres as the reference drawing is rescaled. A project holds up to 2,000 tagged placements. The symbols show illustrative dimensions, with example states for door travel.

### Look through a camera

Select a directional or dome camera and choose **Lens preview**. Try the [process hall](../web_blueprint_studio/?site=campus&view=lens&tag=CAM-202) or the [receiving shutter](../web_blueprint_studio/?site=campus&view=lens&tag=PTZ-202). Drag or use the arrow keys to aim. Shift increases the key step. Scroll, pinch or move the slider to change the horizontal field of view. **Save 4K PNG** exports the current simulated 16:9 image. **Apply aim** commits the pan, tilt and lens angle to the placement. The bracket stays fixed.

The guide in **3D site** outlines the image plane four metres along the lens axis. This reference distance is arbitrary. The plan fan shows the horizontal angle. Neither graphic models coverage or real lens distortion. The preview uses the visible wire model and can show edges through open linework. Device CSV and GeoJSON include `pan_deg` relative to the bracket, `tilt_deg` above horizontal and `hfov_deg` for the horizontal field of view.

### Survey and utilities

The **Survey** panel lists the registration, source files and horizontal EPSG codes. Switch **Relief**, **Aerial** and **LiDAR** in the orbit view. The latter two load on demand. **Layers** also controls contours, ground returns, surface opacity, the parcel and utilities. Select a device, then open **Survey** to compare the ground beneath it with its mounting elevation. This is a difference from the terrain, which may be above or below a proposed floor.

The example ties local X 30, Y 16 to E 562,568.5 m, N 5,115,931.5 m in NAD83(2011) / UTM 10N, epoch 2010.00. Project zero is 2,242 m NAVD88. The WGS 84 control uses the GEOID12B conversion and an ellipsoid height of about 2,221.483 m. Grid +Y is about 0.5852° clockwise from true north. The [field survey source notes](./field-survey.md) identify the USGS 1 m elevation tile, USGS LiDAR tile 10TES6215 and USDA NAIP aerial. The 0.6 m aerial export uses its own WGS 84 / UTM 10N grid, EPSG 32610.

To use your own data, place the drawing on the map and calibrate each sheet. In **3D site → Survey → Open survey files**, enter the height of project zero in the survey's vertical datum. Check the horizontal frame, epoch, vertical datum and units of each layer. The app cannot infer a missing datum. It rejects conflicting declared vertical reference codes. Use the same zero and epoch when combining local files. Changing the reference settings starts a new stack.

- Load a single-band GeoTIFF for elevation. Add an RGB GeoTIFF or an orthorectified JPEG, PNG or WebP and matching world file for imagery. Supply a horizontal EPSG code for the world file. An ordinary photograph with a GPS location needs orthorectification first.
- Use metre-based LAS, LAZ or LAS.gz records. A fallback EPSG code can supply a missing horizontal grid. The reader samples larger files at a regular interval to retain at most 240,000 records before cropping to the site. Survey lists the sampling interval when used.
- Supported grids include WGS 84 geographic, Web Mercator, WGS 84 UTM and NAD83(2011) UTM with a coordinate epoch. Only confirm generic NAD83 as NAD83(2011) if the survey records establish the realization.
- The terrain preview resamples a local window to 161 × 129 nodes. Data outside the window is omitted. The wire grid fallback keeps inspection available without WebGL 2. Open the [field survey](./field-survey.md) for source-resolution profiles and data limits.
- Use **Open GeoJSON** for up to 128 WGS 84 routes and 16,000 vertices. Add LineString utilities with `name`, `kind` (water, power, fibre or utility) and `depth_m` properties. Depth defaults to one metre below the terrain or project zero without terrain. For boundaries use Polygon features with one closed ring. Imported coordinate heights are ignored. **Save GeoJSON** exports two-dimensional coordinates with depth as a property.

### Inspect part of a large survey

[Open the survey window](../web_blueprint_studio/?site=campus&view=window) · [Jump to camera CAM-202](../web_blueprint_studio/?site=campus&view=window&tag=CAM-202) · [Jump to vibration sensor VB-201](../web_blueprint_studio/?site=campus&view=window&tag=VB-201)

1. In **3D site → Survey**, open **Survey window**. The example starts with a 144 × 115.2 m rectangle centred on the project tie. The three indexed examples load only when you open this tool. The ordinary **LiDAR** switch uses a separate, slightly shorter 144 × 112 m crop.
2. Drag or use the arrow keys to pan. Scroll, pinch or use **+** and **−** to zoom. Click empty ground to centre. **Fit site** or **Home** returns to the starting extent. The axes are project X and Y in metres. Positive Y points up, with the rotation defined by your site control.
3. Toggle **Elevation**, **Aerial**, **LiDAR**, **Contours** and **Plan** independently. Cyan points are classified ground returns. Amber points belong to other retained classes. The profile follows the orange line through the cursor, or the centre when the cursor leaves the map. Z is ground elevation in the survey datum. Gaps remain empty.
4. Click a placement on the plan or use the selector below it to choose a tag on any level. The profile reports the mount above project zero and its difference from terrain at that tag. For CAM-202 the mount is 3.35 m above zero and about 5.80 m above the example terrain. The building is fictional, so this value cannot establish as-built clearance.
5. Wait for **Ready**, then **Use in 3D** to install the registered window with the chosen level and device. Imagery requires an elevation layer to drape in 3D. A point cloud works by itself. **Cancel** stops a pending read. Closing without applying leaves the model's existing survey intact. **Clear** releases sources and cached ranges.

For your own site, choose **Sources** and select files together or paste HTTPS URLs, one per line. Use up to one elevation raster, one colour raster and one cloud. Set project zero in metres and use matching datums. Supply the coordinate epoch for NAD83(2011). The fallback horizontal code applies to a cloud with no recognized code. Filenames ending in `.cog.tif`, `.cog.tiff` or `.copc.laz` also open this tool from **Open survey files**.

- **Raster** accepts [Cloud Optimized GeoTIFF](https://docs.ogc.org/is/21-026/21-026.html), classic TIFF and BigTIFF with defined georeferencing. Use one elevation band or interleaved 8-bit RGB or RGBA, including orthorectified drone mosaics. Raw blocks, LZW, Deflate and three-channel JPEG tiles are supported. Use lossless data for pixel comparisons. Browser JPEG decoders can produce slightly different colours. Aerial images and the ground surface keep separate sample densities.
- **LiDAR** accepts [COPC 1.0](https://copc.io/) with LAS 1.4 formats 6–8, metre-based coordinates and records up to 128 bytes. The reader traverses the spatial index, decodes intersecting nodes in a worker, excludes withheld points and optionally drops noise classes 7 and 18. Use **Open survey files** for ordinary LAS or LAZ.
- **Remote data** needs a stable URL, HTTP 206 range responses, CORS access from this site and an exposed `Content-Range` header. Expose `ETag` or `Last-Modified` for change detection. The app sends range requests without account credentials or a referrer. Source URLs and local file contents stay out of project JSON. Only the bundled examples allow a small full-file response from a basic local web server.

**Data read** reports the bytes read by this selection, including its preview and initial index reads, compressed bytes resident in the session cache, and the combined source size. Repeating a cached selection can read zero new bytes. Panning cancels obsolete requests. A coarse preview gives way to the best available detail for the selected area. Zoom in if the display shows a coarser overview, a limited point level or sampled returns.

If a deployment interrupts a range read in the bundled example, the window reopens all three indexes once and repeats the selection at the same location. For your own URLs, reopen the sources if a file changes. The window rejects ranges that disagree with the original source size or validator.

| Budget | Limit |
| --- | --- |
| Project window | 4–9,600 m across, 5:4 aspect, 161 × 129 terrain nodes |
| Compressed cache | 8 MiB per source, up to 512 retained ranges |
| Each preview or detail pass | 48 MiB and 1,024 source reads per layer |
| Raster | 4,194,304 selected pixels, up to 2,048 blocks per image or mask |
| Point traversal | Up to 320 blocks, 32 MiB of compressed nodes and 1.6 million decoded records per pass |
| Retained returns | 60,000, 120,000 or 240,000 after source cropping. The reader samples deterministically above the chosen limit. |

Use **Save crop** on each layer for offline reuse. GeoTIFF crops preserve the selected overview's pixel grid, including rotation, masks and an interpolation margin. Elevation is exported as float32 metres. LAS preserves the retained point records, including intensity, time and available colour. These files cover an enclosing rectangle in the source grid. The rotated project window can show fewer points than the exported LAS. Sampling and level limits also apply to exports. Reopen the crops with **Open survey files**, using the same project zero and epoch. Keep the files with your project separately.

### Measure terrain

[Cut and fill](../web_blueprint_studio/?site=campus&view=analysis) · [Slope](../web_blueprint_studio/?site=campus&view=analysis&tool=slope) · [Elevation change](../web_blueprint_studio/?site=campus&view=analysis&tool=change&angle=plan) · [Viewshed](../web_blueprint_studio/?site=campus&view=analysis&tool=viewshed) · [CAM-202](../web_blueprint_studio/?site=campus&view=analysis&tool=viewshed&tag=CAM-202) · [Clearance](../web_blueprint_studio/?site=campus&view=analysis&tool=clearance)

Open **3D site → Survey → Terrain analysis** with a registered elevation surface. **Analyze** also works in a ready survey window. Use **Back to survey window** to return to the same location and device. The analysis leaves the installed survey, project geometry and instrument placements unchanged. Controls and comparisons are local to the current grid in this tab.

1. Start with **Cut and fill** on Parcel 17. The example plane is 1.4 m below project zero at the grid centre, rising 1.2% along project Y. Choose **Balance**. The centre moves to about 2,240.252 m NAVD88 and both volumes become about 1,345.5 m³ over 3,398 m². The calculation preserves the two gradients and ignores compaction, swelling and material suitability.
2. Choose **Measurement area** to switch to the survey extent, a parcel, a single deck or the union of a level's decks. **Trace** opens a plan. Click 3–128 corners of a simple polygon and choose **Finish area**. Concave outlines are supported. Crossings need correction. Overlapping deck areas count once.
3. Drag to orbit in **3D** or pan in **Plan**. Use **Fit** or Home to reset the view. **Set A** and **Set B** place the section ends on the terrain. For precise coordinates use **Section coordinates**, in project metres. Hover over the section or focus it and use the arrow keys to inspect distance, elevation and the current measurement.

| Tool | What the colours and numbers mean |
| --- | --- |
| Cut and fill | Design minus ground. Orange is cut, cyan is fill. Net volume is fill minus cut. A positive result means the design needs more material. |
| Slope | The gold line marks the selected angle. The 3 × 3 Horn filter reports slope in degrees and downslope bearing clockwise from true north. Flat terrain has no aspect. An incomplete neighbourhood leaves the result unknown, including the outermost row and column on each side. |
| Elevation change | Second surface minus ground. The sample pad and drainage swale are a **modeled proposal**. Choose the design plane or open a second single-band elevation GeoTIFF or COG. Only common measured terrain contributes. |
| Viewshed | A straight ray from the eye at A to the chosen height above each target. The least vertical gap includes both ends. A negative gap indicates intervening terrain. The profile tests B independently of the camera frame. A camera uses its lens pivot, pan, tilt and 16:9 field of view. Disable the frame to test every direction. The visible share uses only known rays in scope. Terrain is the only obstruction tested. The calculation omits buildings, vegetation, curvature and refraction. |
| Clearance | Reference floor elevation minus terrain minus the required gap. Orange falls below the limit. The display marks attachments on the current level. The separate mount count and device CSV cover every level, including intentionally buried placements. These are vertical differences, with no structural thickness or collision model. |

In **Viewshed**, move B beyond a ridge. **Use height** sets all targets to the lowest height above ground that reaches B with no intervening terrain above the line, rounded up to the next centimetre. Touching ground counts as visible. The calculation keeps A fixed and ignores camera framing. Check the frame status separately. A missing stretch of ground leaves the required height unknown. Gold marks the selected ray when its least gap is within the sensitivity band.

**Check the grid before interpreting a result.** The panel reports source pitch, selected overview, coordinate reference, epoch when supplied, project zero, datum and node spacing. A finer display grid cannot add detail to the source. Elevations without a unit tag assume metres. A second grid needs the same vertical datum. Confirm this from survey records when either datum is unspecified. Conflicting declared datums are rejected. Use the NAD83(2011) option only when the source records support that interpretation.

Each cell splits along its southwest–northeast diagonal in project coordinates. The solver clips these faces to the boundary and splits signed changes at zero before integrating over horizontal area. Incomplete faces stay out of the totals. Coverage compares measured area to requested area, including any part of the boundary outside the survey. In a viewshed it compares measured rays to all rays except known exclusions. Hatching marks missing data. A ray through a hole is unknown. The section leaves gaps in the relevant trace.

**Vertical sensitivity** tests a uniform ± offset between surfaces. For a viewshed the endpoints stay fixed and the count shows how many minimum gaps fall within that distance of contact. The offset is a scenario you choose. It supplies no statistical confidence or accuracy guarantee. The fictional station and its proposals are for software evaluation.

Use **Save** to export a 3,840 × 2,160 analysis sheet, measurements and inputs in JSON, the section CSV, grid nodes CSV, field GeoTIFF, line and area GeoJSON, or the device gap CSV in Clearance. The grid CSV includes WGS 84 positions, plus slope aspect or individual ray status where applicable. The GeoJSON includes the section and its endpoints. Combine any overlapping footprint polygons by union. Review location and device data before sharing.

The single-band GeoTIFF holds float32 **node measurements** in degrees or metres, with NaN outside the selection or where measurements are unavailable. It uses the resolved horizontal reference and preserves project rotation. The exporter fits a pixel-centred affine transform to all projected nodes and records its largest residual in the image description. If any centre misses by more than 0.02 pixel, use the exact positions in the CSV or select a smaller window. Use the JSON for integrated quantities at boundary cuts. Summing raster cells would count whole pixels at a partial boundary.

### Issue a drawing set

Choose **Export → Drawing set** to inspect the visible calibrated levels. Pan a magnified sheet by dragging and zoom with the wheel, pinch or buttons. **Paper** toggles the light palette. **Save SVG** downloads the current vector sheet. **Print sheet** and **Print set / PDF** use the browser's print dialog and paper colours. Choose A1 landscape at 100% with no margins or browser headers. Check the 100 mm scale bar on a scaled sheet before measuring.

The [C-101 site plan](../web_blueprint_studio/?site=campus&view=drawings&sheet=C-101) uses the visible level nearest project zero. It includes enabled parcel and service routes, a tie point when supplied and interpolated spot heights and contours when **Relief** is on. The contour interval adapts to the survey window. Missing terrain triangles are left blank. The numbers beside each route refer to the site list. Use the GeoJSON export for the complete inventory if there are more than 15 entries.

The Cascade 17 example prints 15 sheets. The set includes a general arrangement, the site plan, floor plans, a vertical section, representative equipment views and a placement schedule. An X or Y cut defines the section. A horizontal cut uses the default vertical section for printing. The set uses model elevations with no exploded gap. It omits raster underlays, aerial images and raw LiDAR returns. Dense plans can omit overlapping labels. The schedule retains every placement on the visible levels.

Use **Device CSV** and **Device GeoJSON** for all placements, including hidden levels. GeoJSON uses WGS 84 longitude and latitude and adds an ellipsoid height only if the site supplies one. **Site view PNG** saves the current view at 4,096 pixels on the long side. **Drawing exports** opens the sheet editor's CAD options.

**Save project** includes tags, viewpoints, underlays, site control and local route coordinates. Reopen the JSON in **Edit sheets → Open**. Survey files remain separate and need to be reopened. Check the file for sensitive site information before sharing it.

## Edit a calibrated sheet

Pick **Transfer deck** in the [Pier 09 sample](../web_blueprint_studio/). The orange lines in the wireframe belong to that sheet. Choose a member in 3D to select its path in the plan. Drag a square handle in the plan to move a vertex. **Undo** restores the original.

Use **Separate** to pull the levels apart for inspection. **Isolate level** limits the wireframe to the current floor. The eye beside a floor controls its 3D visibility. Plan editing remains available on hidden floors. Choose **Start orbit** for a slow turntable view. Drag in the wireframe to take over the orbit, Shift-drag to pan, and scroll or pinch to zoom. **Fit** frames both views.

## Trace a practice sheet

[Inspect a completed example](../web_blueprint_studio/?site=sheet) or choose **Open → Open placed example**. The studio renders all three pages of the pump annex, pairs them with editable practice traces and places them on the Seattle waterfront. Change the level to see the matching sheet. Try **3D**, then select **Upper beams**. Close the site view to edit the traces. The location and structure are illustrative.

The [pump annex PDF](../web_blueprint_studio/samples/pump-annex.pdf) has three schematic sheets. Each has a 20,000 mm dimension and the same grid. The [practice DXF](../web_blueprint_studio/samples/pump-annex.dxf) provides separate CAD linework. Both files are also available from **Open**.

1. Choose **Open**, **Start a new project**, then **Trace a PDF**. Select page 1 and choose **Use page**. The drawing appears as an underlay. **Blueprint ink** brings dark paper lines onto the blue grid. **Original scan** restores the paper colours.
2. **Scale** starts automatically. Zoom in and pick the two slashed ticks on the 20,000 mm dimension near the bottom. Enter **20** if your display unit is metres. The new scale applies to the sheet and every trace on that level.
3. Choose **Align**. Pick the column centre at grid A1 for the origin, then E1 to set the positive X direction. **Measure** between A1 and A6 to check the perpendicular span of 30 m. Pick the same marks on later sheets.
4. Choose **Trace** and select **Frame** in Linework. Follow the outer perimeter, including the steps on either side. Each pick previews the next span in the wireframe. Switch views to inspect a draft, then return to the plan to continue drawing. **Close loop** joins the last point to the first. For a single span or open path use **Finish**.
5. Set the floor elevation to 0 m and height to 6 m. Choose **Open**, **Add a level above**, **Trace a PDF** and page 2. Repeat the scale and alignment steps. Enable **Level below** to see the lower outline and snap to its registered points.
6. Trace the two side platforms with **Deck**. Close each loop. On page 3, try **Beam** for the cross members. Select **Front** to check elevations, then orbit to inspect the joints.

On a phone, use the level menu in the plan header and the profile menu above the drawing. A scan supplies pixels. Only the lines you trace become structure. A two-point scale assumes uniform dimensions in X and Y. Rectify camera perspective or stretched scans before import. Check a second known distance after registration.

## Bring your own drawings

Use **Open** or drop a local file on the workspace. Choose a new project, a new level above the stack or a replacement for the active sheet. Replacing a sheet keeps its elevation and height. A saved project restores its own levels. **Copy** duplicates an existing floor with its registration.

- **SVG** accepts paths, lines, polylines, polygons, rectangles, circles, ellipses, nested groups and local symbol references. The reader follows [SVG path commands](https://www.w3.org/TR/SVG2/paths.html) and [transform attributes](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/transform). It extracts linework without inserting the SVG into the page. External assets, styling, clipping, text and scripts do not become geometry. Check the physical size against a known dimension, especially for drawings laid out at a print scale.
- **ASCII DXF** reads XY model space. It uses [drawing units](https://help.autodesk.com/cloudhelp/2026/ENU/AutoCAD-DXF/files/GUID-A85E8E67-27CD-4C59-BE61-4DC9FADBE74A.htm) and preserves layers. Supported entities include lines, points, [polylines with bulges](https://ezdxf.readthedocs.io/en/stable/dxfentities/lwpolyline.html), circles, arcs, ellipses, planar solids, splines and [block inserts](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-28FA4CFB-9D5E-4880-9F11-36C97578252F.htm). Curves become straight segments. The reader approximates [splines defined only by fit points](https://ezdxf.readthedocs.io/en/stable/tutorials/spline.html) with natural cubic interpolation. Review the import summary for skipped entities. Export complex objects to simple 2D primitives before opening them.
- **PDF** uses a [local PDF.js reader](https://mozilla.github.io/pdf.js/getting_started/) on demand. Select one page and an output size up to 8,192 pixels on the long edge. The pixel budget can lower the actual resolution shown in the dialog. The project stores the rasterized page. Use an unlocked, flattened PDF for drawings with overlays or annotations.
- **PNG, JPEG and still WebP** files can be up to 32 MiB, with at most 33,554,432 pixels and 16,384 pixels per side. Use the sharpest available source and zoom before picking small details.

For a drawing in millimetres use **0.001** metres per source unit. For feet use **0.3048**. Leave the field blank when the units are unknown, then set a known length on the plan. Uncalibrated values are approximate.

## Choose structural profiles

Select **Layers** to hide annotations or apply one profile to a source layer. Choose **Source** to edit individual profiles again. Imported vector strokes default to Frame. For a dense drawing with many annotations, choose Guide at import and trace only the structural spans.

| Profile | Geometry |
| --- | --- |
| Frame | Lower and upper rails with uprights at each vertex |
| Deck | Lines at the floor elevation, with an optional fill for a closed loop |
| Beam | Lines at the top of the level |
| Brace | Sloped members between two percentages of the level height |
| Post | A full-height upright at every picked point |
| Guide | Plan-only linework |

## Place the project on a map

Open **Site** or press **G**. The example places the fictitious transfer hall on the Seattle waterfront for practice. It is labelled **Example site**. Your own drawings start with an empty location. You can continue working in local coordinates for the entire project.

1. Calibrate the plan and align its levels. In **Site**, choose the sheet to inspect. The studio highlights the selected path in orange. Without a selection, it picks the largest closed structural loop by area or the first structural path. To choose another feature, close the dialog, select it in the plan and return to **Site**.
2. Identify one control point. **Origin** uses project (0, 0), **Centre** uses the centre of the sheet bounds, and **First vertex** uses the first point on the highlighted path. You can also enter grid X and Y in metres. This point is the cross on the map.
3. Pick the geographic position of that same mark or enter its WGS 84 latitude and longitude in degrees. Drag the cross to refine the placement. Drag **+Y** to rotate around the cross or enter the bearing of grid Y clockwise from true north. A bearing of 0° points grid Y north and grid X east.
4. Use the **Coordinate grid** for a site anywhere within the Web Mercator latitude limits. **Open PMTiles** reads a local vector or raster archive, including tiled orthophotos. Use **Extent** to see the archive and **Fit** to return to the sheet. Map coverage and accuracy depend on your source.
5. Choose **Apply to project** to keep the placement on every level. Use **Undo** or **Remove** to reverse it. The original plan geometry, calibrations and elevations stay in their local coordinates. **Export → Save project** includes the coordinates but leaves the basemap out. Reopen a local archive when you need it again.

### Find the bearing from two points

Use **Site → Match two points** when you can identify the same pair on the drawing and the map. [Try the example](../web_blueprint_studio/?site=match). The sample uses opposite column intersections on a fictitious hall. Drag B on the map to see how the bearing and distance change.

1. Calibrate the sheet. If you know the ellipsoid height at the first mark for project zero, enter it under **Site coordinates**. Use **Open PMTiles** for your own coverage.
2. Choose **Clear marks** to begin again. For **A**, click a point on the plan and the same place on the map. Repeat for **B**. Choose points far apart to reduce the effect of picking error. Use **Plan** and **Map** to switch on smaller screens. Drag either cross to correct it. **Snap** prefers plan vertices and edges. Hold Alt to bypass it.
3. For surveyed marks, enter the two sets of grid X/Y in metres and WGS 84 latitude/longitude in degrees. **Map − plan** compares the distance projected onto the horizontal plane at A with the calibrated plan distance. A positive value means the map span is longer. The orange square marks the predicted position of B at the current scale.
4. **Use placement** anchors A and sets the direction from A to B. The scale stays fixed. Review the result and choose **Apply to project**. **Back** discards the proposed match. Save a project to retain both marks. Editing the origin or bearing manually clears the second mark.

A distance match alone cannot establish accuracy. Check a third independent mark. If lengths disagree, check the control coordinates and the calibration on the original sheet.

### Compare a sheet with the map

A calibrated PDF page or image appears on the map together with its traced lines. This also works before you trace the first line. Pick **Blueprint ink** for light lines on a dark map or **Original scan** for paper colours. Reduce the opacity to check features against aerial imagery. Choose **Hide sheet** to see the traces alone.

The active sheet lies on the project zero plane in both **Plan** and **3D**. Each level keeps its own registration. **Fit** in the plan view includes the bounds of the visible sheet. Hiding it before choosing **Fit** frames the traced geometry instead. The original file stays on the device.

**Site PNG** includes everything visible on the sheet, including margins and title blocks. Hide the sheet before exporting if those contain sensitive details. **Save project** preserves the full embedded scans even when hidden. The GeoJSON files and the Map Atlas handoff contain vector geometry without the scanned sheets.

### Inspect the structure on the map

[Open the Pier 09 site in 3D](../web_blueprint_studio/?site=3d). In your own project, place the plan and choose **3D**. Calibrate each visible structural level first. Visibility and **Isolate level** determine which levels appear. The map is a flat reference at project Z = 0. The model uses actual level elevations with no display gap. Use **3D site** in the editor for the terrain and section workspace.

Drag or use the arrow keys to rotate the view. Shift-drag to pan, scroll or pinch to zoom, and choose **Fit** to centre the structure. **Orbit** starts a slow rotation. Select a member or choose a level from the list to highlight it in orange. Camera motion leaves the grid bearing and site coordinates unchanged. Switch back to **Plan** to move the cross.

**Site PNG** redraws the current plan or 3D view at 4,096 pixels on the long edge. It includes a north arrow, horizontal scale, level name and map credit when available. Wait for the visible tiles to load before exporting. The source imagery sets the limit on ground detail.

### Share a feature or the wireframe

- **Plan feature** downloads the highlighted 2D boundary, line or point as GeoJSON in longitude, latitude order. A level can contain many structures. The highlighted path represents just that path. Check the loop before using it as a building footprint.
- **Open in Map Atlas** opens an editable copy in a new tab. It passes the feature and, when it covers the feature, a copy of the selected map source between tabs on the same origin. The URL contains no drawing or coordinates. You can also download the feature and use **Import GeoJSON** in [Streets](../web_map_studio/?mode=7) or [Region](../web_map_studio/?mode=8).
- **3D wireframe** produces a [GeoJSON](https://www.rfc-editor.org/rfc/rfc7946.html#section-4) MultiLineString per visible structural level. First enter the WGS 84 ellipsoid height in metres at the cross for **project Z = 0**. For a mark at a local elevation of 6 m with an ellipsoid height of 18.5 m, enter 12.5 m. Leave this blank if the vertical reference is unknown. The 3D file carries ellipsoid heights and omits the display gap. Use the 2D feature for Map Atlas.

The [SiteGrid API](../api/bm_geo.html) rotates a local [tangent plane](https://proj.org/en/stable/operations/conversions/topocentric.html) about the control point. It uses the ellipsoid surface as a horizontal reference when no height is supplied. This rigid placement preserves local dimensions. Check another known mark before relying on a drawing aligned by eye. Site coordinates can reveal the location of your drawing. Remove the placement before sharing a project that should stay local.

## Export and reopen

Choose **Export** and **Save project** before closing the tab. Reopen the JSON through **Open** to continue editing. It includes hidden levels, registration, traces, layer settings and embedded underlays. Treat the file as a copy of your drawings. Local files stay in the browser session until you save or share an export.

- **Plan PNG** and **Wireframe PNG** render the complete drawing at the selected resolution, independent of the current zoom. The plan includes the underlay when its opacity is above zero.
- **Plan SVG** and **Wireframe SVG** provide printable linework at the selected ratio. Plan SVG retains the profile and layer of each visible path. The wireframe image includes the current viewing angle and level separation.
- **3D DXF** and **3D OBJ** export line segments from visible levels in metres with Z up. Structure is grouped by level. Each placement has a separate layer or group, such as `L02_FIX_CAM-201`. Spaces and punctuation other than hyphens and underscores become underscores. Name collisions get a numeric suffix. The display gap is omitted. Calibrate the visible levels first. Use the project file to preserve the editable sheets. The DXF input reader projects model space onto XY.

One project can hold 32 levels, 80,000 paths and 120,000 spans. A vector file can be up to 16 MiB and a PDF up to 64 MiB. The project budget allows 75,497,472 pixels across unique underlays, 96 MiB of encoded images and a 128 MiB JSON file. Lower the page resolution for large stacks.

Open two or more dated project exports in [Survey History](history.md#compare-plan-revisions) to see which edges and placements changed. Keep the same project origin, axes and level names across revisions.

## Shortcuts

| Keys | Action |
| --- | --- |
| 1, 2, 3 | Split, Plan, Wireframe |
| V, T, M | Select, Trace, Measure |
| C, A | Scale, Align |
| G | Place the project on a map |
| S, Alt | Toggle snapping, temporarily bypass snapping |
| Shift | Lock a horizontal or vertical trace, or pan in 3D |
| Enter, L | Finish a trace, close a loop |
| Backspace, Esc | Remove a draft point or selection, cancel the tool |
| Ctrl or Cmd + Z | Undo, with Shift to redo |
| Home, +, − | Fit and zoom |
| ? | Open help |

## Import and publish drawings in Blood

[`bm_plan_exchange`](../api/bm_plan_exchange.html) reads SVG and ASCII DXF in memory. Review `Sheet.skipped` and `Sheet.interpolated` before accepting a drawing. The bounds are in source units. Check a known dimension after applying the file scale. For a unitless file, use `Drawing.calibrate` from [`bm_plan_editor`](../api/bm_plan_editor.html) before exporting.

```blood
let sheet=bm_plan_exchange.vector("pump-annex.dxf",bytes)?
let drawing=sheet.drawing()?
let plan=bm_plan_exchange.plan_svg(drawing,0,100)?
let model=bm_plan_exchange.model_dxf(drawing.model)?
```

The [sample DXF](../web_blueprint_studio/samples/pump-annex.dxf) uses millimetres. It spans 28 × 30.5 m and contains 14 column inserts. The reader reports one skipped text entity and one curve interpolated from fit points. Use `sheet.drawing(true)` to trace over the source. To add a level to an open drawing, call `sheet.insert(mut drawing)`. The change supports undo.

- A vector file can contain up to 32 MiB, 512 layers, 80,000 paths and 120,000 spans. Nested blocks and local symbols have depth and expansion limits. External resources, scripts and DTDs are unsupported.
- `plan_svg` stores registered coordinates in millimetres. The denominator sets the printed size. The SVG preserves visible path profiles, including vertical braces. It draws hardware as guides. Keep the project JSON to retain editable fixtures and views.
- `wire_svg` accepts a projection with the two angles in radians and the display gap in metres. `obj` and `model_dxf` export the visible assembly in true metres with Z up. Use `Selection` to limit either format to one level or omit devices.

## Use the Blood geometry library

The `bm_geo.SiteBaseline.between` function takes two local XY marks, a geodetic origin and the second longitude/latitude. It intersects the second mark’s ellipsoid normal with the origin’s tangent plane. Use `bearing_deg` with `bm_geo.SiteGrid.new`. Check `difference_m` against your own tolerances before accepting the placement.

The capability-free `bm_map_plans` package uses 64-bit coordinates. `Registration.align` takes a sheet origin, a point on its positive X axis and the number of metres per source unit. `local` applies that registration, while `sheet` maps a local point back into the source. Convert raster rows to Y-up coordinates once at the edge of the application.

```blood
let a = bm_map_plans.Point { x: 100.0, y: 128.0 }
let b = bm_map_plans.Point { x: 340.0, y: 128.0 }
if bm_map_plans.calibration(a, b, 20.0) is .Some(scale) {
    if bm_map_plans.Registration.align(a, b, scale) is .Some(r) {
        let deck = bm_map_plans.Level { elevation: 6.0, height: 4.0 }
        let frame = deck.lift(r.local(a), r.local(b), .Frame)
    }
}
```

Use `Mount.new` to align a physical symbol with a registered sheet. `Mount.place` transforms a local XYZ vertex. `CutPlane.clip` returns the retained segment or `None`. `Perspective.project` clips an edge before dividing by depth. The normalized screen spans −1 to 1 with Y down and a positive distance forward. The bearing is clockwise from grid +Y, pitch is up, and both are in radians.

The browser uses the same geometry through a standalone WebAssembly module. A second module loads on demand for analysis. In [`bm_map_topo`](../api/bm_map_topo.html), `Earthwork.add_triangle` accumulates an area and three vertex differences. `TriangulatedGrid.sightline` accepts fractional column and row coordinates and returns the least vertical clearance and its fraction along the ray. The independent control script compares the results against GEOS intersections, SciPy gradients and GDAL raster registration. The browser test uses the optional Playwright setup in the [industrial component guide](./industrial-components.md).

```sh
blood test bm_geo bm_map_plans bm_map_topo bm_storybook
blood run bm_wasm_build.main -- atlas_plans atlas_analysis map_laz
node --test scripts/check_blueprint.mjs scripts/check_facility.mjs scripts/check_survey_window.mjs scripts/check_analysis.mjs
uv run scripts/check_blueprint_control.py
uv run scripts/check_analysis_control.py
node scripts/check_blueprint_browser.cjs http://localhost:8080/
node scripts/check_facility_browser.cjs http://localhost:8080/
node scripts/check_survey_window_browser.cjs http://localhost:8080/
node scripts/check_analysis_browser.cjs http://localhost:8080/
```

Use `uv run scripts/build_cascade_survey.py /path/to/map-cache` with the original `rim.laz` in the same external source cache as `scripts/build_map_sample.py` to reproduce the small terrain and return windows. Run `uv run scripts/build_survey_streams.py /path/to/map-cache` to rebuild the indexed examples. For the full 10,561,185-return tile add `--full --output /path/outside/repo`. The builder checks the site records against the original survey and compares the generated raster grids to the input pixels.

Run `scripts/build_blueprint_samples.py` to rebuild the practice sheets. The PDF distribution can be reproduced with `scripts/vendor_blueprint_pdf.sh`. It verifies the pinned package digest before extraction.
