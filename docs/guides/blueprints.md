# Blueprints and multilevel wireframes

[Open Blueprint Studio](../web_blueprint_studio/) · [Plan](../web_blueprint_studio/?mode=1) · [Wireframe](../web_blueprint_studio/?mode=2) · [3D site](../web_blueprint_studio/?site=3d) · [Match two points](../web_blueprint_studio/?site=match) · [Placed PDF](../web_blueprint_studio/?site=sheet) · [API](../api/bm_map_plans.html)

Pick **Transfer deck** in the Pier 09 sample. The orange lines in the wireframe belong to that sheet. Choose a member in 3D to select its path in the plan. Drag a square handle in the plan to move a vertex. **Undo** restores the original.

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

[Open the Pier 09 site in 3D](../web_blueprint_studio/?site=3d). In your own project, place the plan and choose **3D**. Calibrate each visible structural level first. Visibility and **Isolate level** determine which levels appear. The map is a flat reference at project Z = 0. The model uses actual level elevations with no display gap. Terrain relief stays in the field survey view.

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
- **3D DXF** and **3D OBJ** export line segments from visible levels in metres with Z up. Each level becomes a layer or group. The display gap is omitted. Calibrate the visible levels first. Use the project file to preserve the editable sheets. The DXF input reader projects model space onto XY.

One project can hold 32 levels, 80,000 paths and 120,000 spans. A vector file can be up to 16 MiB and a PDF up to 64 MiB. The project budget allows 75,497,472 pixels across unique underlays, 96 MiB of encoded images and a 128 MiB JSON file. Lower the page resolution for large stacks.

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

The browser uses the same geometry through a standalone WebAssembly module. The node tests exercise that binary. The browser test uses the optional Playwright setup in the [industrial component guide](./industrial-components.md).

```sh
./scripts/build_blueprint_wasm.sh
blood test bm_geo bm_map_plans bm_storybook
node --test scripts/check_blueprint.mjs
uv run scripts/check_blueprint_control.py
node scripts/check_blueprint_browser.cjs http://localhost:8080/
```

Run `scripts/build_blueprint_samples.py` to rebuild the practice sheets. The PDF distribution can be reproduced with `scripts/vendor_blueprint_pdf.sh`. It verifies the pinned package digest before extraction.
