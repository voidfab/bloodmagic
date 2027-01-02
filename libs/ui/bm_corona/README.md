# bm_corona

Render light on an RGBA [Folio](../bm_folio) canvas in native Blood or WebAssembly. The caller owns time, motion, clipping and caches. No files or GPU context are required.

```blood
let field=bm_corona.Field.new()
let light=bm_corona.Light {azimuth:-0.6,seconds:2.0}
let centre=bm_folio.pt(320.0,200.0)
canvas.clear(light.palette.night)
let drawn=field.draw(mut canvas,centre,78.0,light)
```

Keep `field` between frames. A change of exposure, palette, azimuth or time can reuse its geometry. Moving or resizing the disc, resizing the canvas or changing the seed can refill the cache. Budget four bytes per cached pixel. The square extends 2.34 radii in each direction. Clear the surrounding area to the same night ink.

| Need | What to keep |
| --- | --- |
| Eclipse, atmosphere or rotating sky | `Field` or `Vortex` with a `Light` and five-stop `Spectrum`. Use `fade` for a material transition. |
| Travelling highlights on an engraving | Bake `Height` samples once with `Emboss.bake`. Vary `Raking` as the light moves. |
| An eye following a pointer | Reuse `Iris`, update `Sight` and optionally supply `Lid` bounds. |
| Lunar phases | Bake a seeded `Moon` and change `Phase`. |
| Northern lights or branching arcs | Pass rays to `Curtain` or endpoints and time to `Discharge`. |
| Reflections | Draw the source first, then apply `Mirror` or `Tide`. |

Use `Spectrum.grade` on the artwork before adding controls and text. For large live views [ScreenBuffer](../bm_surface/src/preview.blood) can bound the stage resolution separately from the final canvas. [Vesper](../../../examples/vesper_scene/src) shows this split.
