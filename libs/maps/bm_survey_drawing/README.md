# bm_survey_drawing

Build a line drawing from named features in local metres, with Z up. The same data drives a plan, four elevations, cuts, a wireframe and photographic projections. Building-specific measurements belong in the caller.

```blood
let d=bm_survey_drawing.Drawing {title:"Door study"}
let a=bm_survey_drawing.at(0.0,0.0,0.0)
let b=bm_survey_drawing.at(0.93,0.04,2.04)
let door=d.part("Leaf","Doors",.Trace,b,"Width traced on elevation")
d.member(door,a,b,.Metal)
d.dimension(a,bm_survey_drawing.at(0.93,0.0,0.0),bm_survey_drawing.at(0.0,-0.4,0.0))
```

- `part` returns a one-based ID. Keep it stable. `anchor` locates the point used for camera comparisons. State whether a feature came from a survey, a trace, an inference or a symbol.
- A `Member` is an axis-aligned solid. `line`, `edge`, `path` and `ring` add unfilled strokes. `Wall.pierce` leaves openings in a wall so the section cuts through the actual gaps.
- `outline` supplies a horizontal perimeter. `level`, `dimension` and `detail` supply annotations. Mark `exterior_only` for a shell with unknown rooms.
- Call `check` before rendering. `encode` and `decode` validate the JSON drawing. `wireframe` can keep either side of a `Cut`, or give just the intersections with the cutting plane. The result passes to `bm_plan_exchange.wire_obj` or `wire_dxf`.

See [Viewpoints](../../../docs/guides/viewpoints.md) and its [authored example](../../../examples/viewpoints/src/envelope.blood).

## Curved surfaces and inclined panels

A `Facet` is a two-sided surface behind the strokes. `Drawing.facet` accepts four ordered corners of a planar convex face. Repeat the third corner as the fourth for a triangle. Invalid input leaves the drawing alone. Use `Bay.pane` for a single rectangle at an arbitrary azimuth and `Bay.enclose` for a closed, optionally sloping panel.

`Drawing.shell` revolves a radius and height profile. Supply the same angles as `turn` for a continuous surface behind selected ink lines. Facets take part in bounds, picking and occlusion. Interior triangulation stays invisible. Use explicit lines for the edges you want in the uncut drawing or wire export. A cut adds the intersection of the cutting plane with the patch in both the screen drawing and the exported section. A thin surface has no thickness to hatch.

Older drawings load with an empty facet list.
