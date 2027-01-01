# bm_trace_desk

Embed assisted tracing in a Blood surface. The same desk runs in native [Blueprint Desk](../../../examples/blueprint_desk) and [the WebAssembly host](../../../web/blueprint_studio). It has no window, file or network capability.

## Open a session

```blood
fn trace(doc:bm_blueprint.Document) -> Option<bm_trace_desk.Desk> {
    bm_trace_desk.Desk.open(doc,bm_plan_exchange.TraceLedger {},doc.active.to_u64())
}

fn frame(mut desk:bm_trace_desk.Desk,mut board:bm_surface.Board,
        doc:bm_blueprint.Document,t:bm_surface.Tick) -> bool {
    desk.paint(mut board,doc,t)
}
```

Keep the source document alive and unchanged for the session. The active level needs a raster reference. To resume, decode `bm_plan_exchange.TraceBook.read(bytes)` and pass its source, ledger and active level. The ledger verifies each image and its registration partner. The desk decodes the active sheet, generates proposals for unreviewed pages on demand and retains edit history per sheet.

## Host responsibilities

- Supply a board with the normal surface fonts. Present the pixels when `paint` returns true. Pass monotonic seconds and the reduced-motion flag. Call `hidden` on suspension and `resize` after replacing the board. Use `invalidate` for a host overlay.
- Forward `point`, `wheel`, `key` and `tab` with board coordinates. Send text as committed input when `typing()` is true. Read `announcement(doc)` for the accessible status.
- Consume `take_request()` after an interaction. For Save, capture `revision()`, call `save(doc)` and pass that revision and the actual delivery result to `delivered`. A cancelled export or a late result leaves newer edits dirty. Confirm replacement before opening new data while `edited()` is true.
- On Lift, `lift(doc)` returns a new `bm_plan_editor.Drawing` containing the original paths and accepted additions. Retain the session for back navigation. Pass a failed lift's issue to `error`. A drawing export and a review export have different purposes.
- The optional `controls`, `rows` and `work` methods let an agent select a sheet, change view or inspect a numbered observation. They provide no action for edits or export. Row keys refer to one sheet's current proposal list. Refresh after changing sheets or searching again.

See [the embedding code](../bm_blueprint_desk/src/tracing.blood) and [the tracing guide](../../../docs/guides/plan-tracing.md). The [example recipes](../../../examples/plan_trace/recipes) own the site-specific measurements. Run `blood test libs/ui/bm_trace_desk` from the repository root.
