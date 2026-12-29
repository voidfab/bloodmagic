# bm_light_table

Build a sheet browser, an image comparison or a precision picking tool in a Blood surface. The controls use a `bm_surface.Board`, a `bm_folio.Canvas` and your own images. The package performs no file or network I/O.

```blood
let .Some(sheet)=bm_light_table.fit(area,width,height) else {return}
let .Some(lens)=bm_light_table.loupe(area,pointer) else {return}
let .Some(detail)=bm_light_table.magnify(sheet,pointer,lens,3.0) else {return}
let picked=sheet.local(pointer)
```

`width` and `height` use source units. Both `sheet` and `detail` map those same units into framebuffer coordinates. The lens centre corresponds to `picked`. Clip the canvas to `lens.bounds()` when drawing the detail and restore the old clip afterwards.

- `Strip.new(total,selected,slots)` keeps a zero-based selection visible. Iterate `first..first+count` and call `slot` and `tile` for each item. Only load the thumbnails in that window.
- `image` maps straight RGBA8 onto three corners in top-left, top-right, bottom-left order. Use `Exposure` to adjust opacity or show pale lines on graphite. The image bytes stay unchanged.
- `rulers`, `cross` and `corners` mark dimensions, an inspection point and the extent of a sheet.
- `Wipe.set` changes the target. Pass a surface tick to `advance` and clip the second image to the width given by `wipe.fraction()`. Keep scheduling frames while `advance` returns true. Reduced motion switches immediately.

## Compare registered drawings

```blood
let v=bm_light_table.Viewport {}
let bounds=bm_folio.rect(-5.0,-5.0,30.0,40.0)
let .Some(f)=v.frame(area,bounds) else {return}
let point=f.local(pointer)
v.zoom_at(f,pointer,1.25)
let .Some(next)=v.frame(other,bounds) else {return}
let linked=next.pixel(point)
```

The extent is in a common Y-up coordinate system. Its first two values give the lower left corner. Reuse the same extent, viewport and pane dimensions to keep adjacent plans at the same physical scale. `Projection.pixel` and `Projection.local` operate on absolute canvas pixels. Feed pointer deltas to `Viewport.pan` in the same units. Rebuild each projection after zooming, panning or resizing. Give an unregistered sheet its own viewport.

## Reveal an overlay

Start with `bm_light_table.Divider {}`. Render the reference through the clip from `divider.part(area)` and the registered image through `divider.part(area,true)`. Both use the same projection over the full area. Restore the previous clip after each draw. Call `divider.handle(mut board,area,id)` last, then pass the pointer in canvas pixels to `divider.drag(area,pointer)` while the handle is held. Set `horizontal` for a top and bottom split.

## Scrub between views

Create a `bm_light_table.Scrubber.new()` once. Draw the ruler using `scrub.track(mut board,area,id)`. On pointer down and drag, call `scrub.drag(target.area,pointer)`. Use `scrub.fraction()` to draw your current view. For time-based playback, call `scrub.play_to(1.0)`, then `scrub.advance(tick,4.6,waitingForData)` on each frame. Keep scheduling while it returns true. Use `pause()` to hold a position or `seek(0.5)` to jump. Playback respects reduced motion. [Lift plans](../bm_blueprint_desk/src/lift.blood) uses the fraction to project a set of measured planes.

When names are close together, create `Callouts.new(area,density)` for the pane and reserve the marker bounds in canvas pixels. Call `place(point,width,height)` for each label in priority order. A successful placement gives a rectangle and leader endpoint. Retry with a short name when space is tight.

Use `Offset {reference,observed}` for a pair of points in a common Y-up coordinate system. Frame its `bounds(minimum)` with a `Viewport` and call `draw(mut canvas,projection,density)` within your clip. A ring and a square stay centred on the two observations at true separation. Both share a centre when the offset is zero. To keep the divider grip away from a feature, supply a position along its length, such as `0.17`. See [the linked survey view](../bm_blueprint_desk/src/review_plate.blood).

Use `Gray8.pack(pixels,w,h)` for a straight RGBA8 scan in row order. It returns a one-byte plane only when **every** sample is opaque and R, G and B are equal. Keep the RGBA image if it returns `.None`. `half()` preserves the last row and column of odd-sized plans. `draw` uses the same three corners, clip and exposure as `image`. Supply the optional matte only when the pixels beneath the plan are a uniform colour. Omit it when layering sheets or painting over a grid. See [the scan cache](../bm_blueprint_desk/src/scan_level.blood).

`Crop.new(a,b,d)` takes the three screen corners of a panel, independent of the scan. Set `Exposure.crop` on `image` or `Gray8.draw` to keep the same window while rotating or panning a drawing behind it. `local`, `pixel` and `contains` use the same coordinates for hit testing. The canvas clip still applies.

Use `PixelGrid` to mark an oriented raster in top-left pixel coordinates. `frame(panel,viewport)` fits it. Use the same projection with `screen` and `pick` to position and recover a drawing control. `focus` centres a second viewport on the original point at any magnification. `step` moves the control in image pixels, even at fractional zoom.

`PixelInput` holds independently typed X and Y values. Use `grid.enter(input, .X, value)` or `grid.enter(input, .Y, value)` to validate each one. `input.point()` becomes available only after both fields are present. An explicit zero is a valid coordinate. A blank stays blank.

`AxisDial.fit(panel.bounds())` places a bearing control over a plan. The first arrow points in the direction of screen right, the second in the direction of depth. `angle(pointer)` returns radians counterclockwise from +X and ignores the centre. Register the hit region independently and commit the value when the drag ends. See [elevation registration](../bm_blueprint_desk/src/register_axis.blood).

See [the PDF picker](../bm_blueprint_desk/src/pdf_proof.blood) and the [Blueprint guide](../../../docs/guides/blueprints.md).
