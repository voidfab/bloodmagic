# bm_plan_exchange

Read a DXF, SVG or scanned plan from memory, review its contents and attach the result to a Blueprint Studio v1 drawing. The package runs on desktop and WebAssembly. Callers supply the file bytes.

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

See the [Blueprint guide](../../../docs/guides/blueprints.md) for size limits, controls and native commands.
