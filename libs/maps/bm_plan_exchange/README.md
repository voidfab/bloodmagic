# bm_plan_exchange

Read a PDF, DXF, SVG or scanned plan from memory, review its contents and attach the result to a Blueprint Studio v1 drawing. The package runs on desktop and WebAssembly. Callers supply the file bytes.

```blood
let sheet=bm_plan_exchange.vector("plant.dxf",data)?
let drawing=sheet.drawing()?
let lines=bm_plan_exchange.model_dxf(drawing.model)?
```

Inspect `sheet.bounds()`, `spans`, `skipped`, `interpolated` and `floor.calibrated` before accepting an import. Pass `true` to `sheet.drawing` to use a vector sheet as a guide for tracing. A guide appears on the plan and contributes no structural edges.

```blood
let sheet=bm_plan_exchange.raster("east-deck.png",data)?
let drawing=sheet.drawing()?
let a=bm_blueprint.XY {x:20.0,y:48.0}
let b=bm_blueprint.XY {x:620.0,y:48.0}
drawing.calibrate(0,a,b,12.0)?
let project=drawing.json()?
```

Image coordinates increase from the lower left after camera orientation. The calibration length is in metres. The initial 30 m span is a display aid. Measure and export only after calibration.

- `raster` accepts PNG, JPEG and still WebP. It preserves the original file in the project, including metadata. Pass `true` as the third argument for a viewer that will call `sheet.into_raster()` after acceptance.
- `sheet.insert(mut drawing)` adds a level. The next two arguments choose whether to replace the active level and whether to import a vector sheet as a guide. The edit and any reference changes share one undo step.
- `verify_images` checks the image payloads of an existing v1 document and returns the active bitmap when present. For other floors use `reference` with the stored URI. Raster buffers are straight RGBA8 in top-to-bottom order.
- `plan_svg` and `wire_svg` draw to scale. `obj` and `model_dxf` export linework at actual elevations in metres. None of the four includes embedded scan bytes.

## PDF drawing sets

```blood
let book=bm_plan_exchange.PdfSet.open(bytes)?
let size=book.size(2,4096)?
let proof=book.paint(2,1024,fonts)?
let floor=book.sheet("annex.pdf",2,4096,fonts)?
let drawing=floor.drawing()?
```

Page numbers run from 1 through `book.count()`. The long edge is in pixels. Use `size` to read the dimensions after cropping, rotation and the 24 megapixel cap. The input limit is 64 MiB. Supply a `bm_folio.Type` for the labels. Inspect `proof.labels`, `proof.substitutions` and `proof.images` to report the contents. Check labels against the original, as the fonts are local.

Use `book.thumbnail(page,256,fonts)` for visible neighbours. This applies tighter work and image limits, with a maximum edge of 384 pixels. A thumbnail error may still allow an explicit open. A failed page leaves the other pages available. The returned `Sheet` contains a single PNG reference and needs calibration. Release the book when the user dismisses the picker.

To open a set, preflight the combined pixels and create one level per page. Discard the pending stack on any error. The resulting drawing still needs calibration and storey heights.

```blood
let total=book.stack_size(3000)?
let set=bm_plan_exchange.PageStack.new("annex.pdf")
for i in 0u64..book.count() {set.add(mut book,i+1,3000,fonts)?}
let drawing=set.finish()?
```

A set can contain up to 32 pages. The preflight allows 75,497,472 pixels across all pages. Encoded image references have a combined limit of 96 MiB. The PNGs retain rendered page content only.

## Report a proposed registration

Call `bm_plan_exchange.match_csv(drawing,fixed,moving,pairs,lock)?` before applying the fit. The two input level numbers are zero-based. CSV rows carry one-based numbers, the fit or check role, source coordinates, local metres, residuals, statistics and the proposed registration. A check is excluded from fitting. The report leaves the drawing and undo history unchanged.

See the [Blueprint guide](../../../docs/guides/blueprints.md) for size limits, controls and native commands.
## Carry the evidence into a Blueprint

`TraceBook` combines a source Blueprint v1 document with one review per scanned level. Use `trace_sheet` to start a page, `TraceLedger.put` to bind it to the image and optional reference, then `book.encode()` to save a portable review. `TraceBook.read` accepts JSON or bounded gzip. Each binding checks the image content and dimensions. References must be independent and cannot form chains.

`ledger.scene(source, true)` builds a temporary model that also includes pending suggestions. Use `scene.observation(level, span.stroke)` to retrieve the source mark index, or `scene.plane(level)` for reversible paper-to-building coordinates. Display gaps belong to the camera. `ledger.lift(source)` creates a separate editable drawing from **accepted** geometry only. Keep the review file alongside that drawing to retain rejected marks, original observations and check points.

A similarity fit changes the registration. An affine correction resamples the complete affected page on a copy, including margins. It requires an otherwise empty moving level and a calibrated reference. Other levels sharing the original keep it. Widths and lengths are interpreted in the horizontal plane. Storey heights come from the input project.
