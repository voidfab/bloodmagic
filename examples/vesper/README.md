# Vesper

Draw a line, turn it through two shadows and play the result. [Play Vesper](https://voidfab.github.io/bloodmagic/web_vesper/) or follow the [guide, sources and export instructions](../../docs/guides/vesper.md).

From the workspace root, run `blood run vesper.main`. Try `blood run vesper.main -- --query '?leaf=94'` for the pipes of Azathoth. Press **T** for the full score and **Esc** to return to your desk. The first play of a shared score needs a gesture.

Press **L** or [open the book](https://voidfab.github.io/bloodmagic/web_vesper/?book=91). **Space** plays one score. **T** plays one bar per page, starting at the open score and looping its chapter. **Enter** edits a copy and **V** swaps desks. To record a chapter from the workspace use `blood run vesper.main -- --query '?book=91' --mp4 old-gods.mp4`. To print all 96 pages use `--book vesper.pdf`.

Print six double-sided score cards with `blood run vesper.main -- --cards six.pdf --paper letter`. The [guide](../../docs/guides/vesper.md#make-a-deck) covers printing, selecting pages and putting your own music on a card.

The native host owns the window, file export and profiling. [vesper_scene](../vesper_scene/src) holds the instrument shared with [vesper_surface](../../web/vesper_surface/src). A new application can use [bm_inscription](../../libs/ui/bm_inscription), [bm_corona](../../libs/ui/bm_corona) and [bm_antiphon](../../libs/audio/bm_antiphon) independently.
