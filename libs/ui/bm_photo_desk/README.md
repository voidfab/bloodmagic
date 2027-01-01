# bm_photo_desk

A `bm_surface.Surface` for investigating the photographic evidence behind a drawing. The host supplies three fonts, a survey and input events. The surface has no network, disk or window dependency. See [Fieldbook](../../../docs/guides/fieldbook.md) for the example and [bm_survey_photos](../../maps/bm_survey_photos) for the registration and file format.

```blood
let .Some(desk)=bm_photo_desk.Desk.open(files,width,height,1.0) else {return false}
let _=desk.locate(feature_id)
if desk.paint(bm_surface.Tick {seconds:now}) {
    present(desk.pixels())
}
```

`files` contains the display, body and mono WOFF2 fonts followed by a plain or gzipped survey. When a board already exists, use `Desk.new(move board, move session)`. Panels collapse below 1,020 logical pixels. On narrow displays the editing controls occupy a second row.

- Pass pointer and wheel events in backing pixels. Pass elapsed seconds and the reduced motion preference on each tick. A false draw means the existing pixels are still current.
- Read `selection()` after interaction to link another view to the same feature. Use `locate(id)` to enter from a plan, asset list or building model. It returns false for an unknown ID.
- A nonzero `request_upload()` asks the host to open a local file up to that many bytes. Compare `generation()` when a picker completes to avoid applying stale results. Deliver the filename, bytes and optional error to `upload`. A complete replacement of a modified survey needs confirmation.
- `take_file()` transfers a save request. Report completion with `delivered(ok)`. An earlier save cannot clear a later edit. Hosts that use the standard surface download interface acknowledge the handoff when the bytes leave the module. The browser cannot confirm the final write to disk.
- Treat the encoded project as private. It contains the source bytes, which may include location metadata, and their permission records. `announcement()` contains survey content. Send it only to the local accessible status element.

The tour derives its subject, check errors and camera estimates from the loaded survey. It never edits observations. Escape restores the original view. Enter takes over the current view when no button has focus.
