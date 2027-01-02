# Reproduce the photographic studies

Run these commands at the repository root. The Blood example reads local files only. FFmpeg converts the archive TIFFs into oriented previews before you open them. Keep the dimensions below if you reuse the picks.

## Independence Hall, Philadelphia

The [HABS PA-1430 collection](https://www.loc.gov/pictures/item/pa0939/) supplies [sheet 18](https://www.loc.gov/resource/hhh.pa0939.sheet.00018a/), [the south elevation in color](https://www.loc.gov/resource/hhh.pa0939.color.368272c/), [the view from the square](https://www.loc.gov/resource/hhh.pa0939.photos.139489p/) and [the entrance detail](https://www.loc.gov/resource/hhh.pa0939.photos.139492p/). See each source record for credit and rights information. The Library of Congress reports no known publication restrictions for images made by the US government. Other copies in HABS collections can have different restrictions.

```sh
scratch=$(mktemp -d)
base=https://tile.loc.gov/storage-services/master/pnp/habshaer/pa/pa0900/pa0939
curl -fLsS "$base/sheet/00018a.tif" -o "$scratch/pa-18.tif"
curl -fLsS "$base/color/368272cu.tif" -o "$scratch/368272c.tif"
curl -fLsS "$base/photos/139489pu.tif" -o "$scratch/139489p.tif"
curl -fLsS "$base/photos/139492pu.tif" -o "$scratch/139492p.tif"

ffmpeg -i "$scratch/pa-18.tif" -vf 'format=gray,scale=-1:3640:flags=area' \
  -pix_fmt gray -compression_level 9 -frames:v 1 "$scratch/elevation.png"
for view in 368272c 139489p 139492p
do
  ffmpeg -i "$scratch/$view.tif" -vf 'scale=-2:2432:flags=lanczos' \
    -frames:v 1 -q:v 2 "$scratch/$view.jpg"
done

blood run fieldbook.main -- --prepare examples/fieldbook/recipes/independence-hall.json \
  "$scratch/hall.survey.json.gz" "$scratch/elevation.png" "$scratch/368272c.jpg" \
  "$scratch/139489p.jpg" "$scratch/139492p.jpg"
blood run fieldbook.main -- --audit "$scratch/hall.survey.json.gz"
blood run fieldbook.main -- --open "$scratch/hall.survey.json.gz" --query '?feature=door'
```

The elevation is 2424 × 3640. In image coordinates, the 12 m scale spans about 741 pixels, from x = 198.5 to x = 939.5. The local origin sits at (1222, 3350) on the entrance datum. The window, upper tower and clock depths of 0.13, 0.86 and 2.30 m are modeling assumptions. No photograph supplies an independently calibrated lens. Use the separate planar fits to check details even where a metric camera estimate is implausible.

The study records 24 features and 10 photo-to-face registrations. Look for 58 ties and 41 withheld checks. The large miss on the 1939 close-up is retained. The 25.83 pixel residual needs investigation before anyone interprets it as physical displacement. Pixel picks belong to the supplied derivatives. Versions of FFmpeg may produce different compressed bytes.

## National Building Museum, Washington, DC

This second study uses the [west entrance drawing](https://www.loc.gov/resource/hhh.dc0199.sheet.00001a/) and [west front photograph](https://www.loc.gov/resource/hhh.dc0199.photos.026910p/) in HABS DC-76. The photographer and permission for the historical image have not been confirmed. This repository includes the observations only. Supply your own authorized copies locally.

Use the 9660 × 7584 drawing and the 809 × 1024 view. The entrance crop is the one described by [Portico](../../portico_study/src/entrance.blood). A two-metre scale runs between (5086, 6342) and (6396, 6336) on the full drawing. Rescale that measurement with the crop. The glazing depth is unknown.

```sh
ffmpeg -i drawing.tif -vf 'crop=4000:5016:3200:860,scale=1368:1716:flags=area' \
  -frames:v 1 west.png
blood run fieldbook.main -- --prepare examples/fieldbook/recipes/west-entrance.json \
  west.survey.json.gz west.png west.jpg
blood run fieldbook.main -- --audit west.survey.json.gz
```

Both planes use four ties. The seven masonry checks have 12.00 px RMS error and the eight glazing checks have 9.32 px. Revisit the least reliable marks before drawing conclusions.

## Your own elevation

1. Copy a manifest and replace the drawing ID, label, credit, permission, date and oriented pixel dimensions. Omit a scale until you have a known length. Every `[x,y]` refers to the image at the size you attach. Use the upper left edge as the origin. If your camera applies EXIF orientation, use the dimensions seen after orientation.
2. Outline at least one planar face. Give each feature a stable ID and a polygon on that face. Keep the project ID, drawing ID, face IDs, feature IDs and photo IDs stable between edits. Remove any unsupported depth and lens claims.
3. Begin with `"shots": []` and pass just the drawing after the output filename. Add a local photo in the desk or describe it in the manifest first to retain its attribution. For each shot, pass its image in manifest order. File paths are supplied by the caller. The library never resolves URLs or file names from the JSON.
4. Mark control and check pairs on each face using [the guide](../../../docs/guides/fieldbook.md). Save the survey, reopen it and run the audit. Retain both the source record and the result. A low fit error alone says little about an unmeasured part of the drawing.

The CLI accepts a manifest up to 16 MiB. The book permits up to 48 photos, 75,497,472 total decoded pixels and 128 MiB of uncompressed JSON. A host may have less memory available. The file contains original encoded inputs including any embedded metadata.
