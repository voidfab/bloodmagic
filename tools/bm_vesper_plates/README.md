# bm_vesper_plates

Rebuild [Vesper's seal album](../../docs/web_vesper/seals.bin) from the four illustrated sheets in [the 1916 Chicago edition of *The Lesser Key of Solomon*, edited by L. W. de Laurence](https://www.gutenberg.org/cache/epub/72679/pg72679-images.html). The data in the album are measured strokes. The scans and proof stay outside the site. Artwork, captions, music and animation belong to the [Vesper example](../../examples/vesper_scene/src).

## Reproduce the album

From the workspace root, fetch only the four large plates. The following macOS example uses `sips` to decode the original scans into unscaled BMPs. A different JPEG decoder can move ink across the threshold. Always inspect the proof before changing the album.

```sh
set -e
work=$(mktemp -d)
for n in 3 4 5 6
do
    curl -fsSL "https://www.gutenberg.org/cache/epub/72679/images/front-$n-large.jpg" -o "$work/front-$n.jpg"
    sips -s format bmp "$work/front-$n.jpg" --out "$work/p$n.bmp"
done
blood run bm_vesper_plates.main -- "$work" "$work/proof.png" "$work/seals.bin"
cmp "$work/seals.bin" docs/web_vesper/seals.bin
```

The reference run produced 80 figures, 26,778 strokes and 160,834 bytes. The proof pairs each printed figure with its decoded mark. Check the smallest dots, the crossings, the ends of wedges and every stroke that meets the circular rule. Figure numbers follow the printed plates. Eight spirits have two figures. The [concordance](../../examples/vesper_scene/src/spirits.blood) maps them to 72 entries.

## Where the interpretation enters

1. `register.blood` locates each circular rule in the grid of the chosen edition. It fits an ellipse and checks the fit against a separate set of positions. This layout and the figure order are edition specific.
2. `border.blood` separates ink from paper near the inner rule. Letters and the rule itself are omitted. A stroke touching the rim may end slightly short.
3. `bm_plan_trace.pen_strokes` recovers a centreline with local widths. `touchup.blood` checks it against the original mask for missing tips and isolated marks.
4. `bm_inscription.Album.pack` quantizes the normalized positions and widths. `evidence.blood` draws the comparison from the decoded album. A small residual or a closed gap is a reason to inspect the original page.

The image reader, ellipse fit, variable-width trace, stroke storage and rendering are reusable library code. The page registration and proof are here so a document-specific choice never becomes a default for a floor plan.
