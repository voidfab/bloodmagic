# Reproduce the paper studies

The recipes contain scan windows, known lengths, picks, search settings and provisional storey heights. All coordinates use the original scan, with the origin at the top left and Y increasing downwards. Page and reference indices start at zero. `window` is a search rectangle in pixels. `threshold` is an 8-bit ink cutoff, `length` a minimum stroke length in pixels and `bar.metres` the real distance between the two paper marks. Heights and datums are in metres. An optional `fixed` points directly to an independent base page. Each `registration.pairs` entry with `check` set to true is withheld from the fit.

The recipes have no field for paths, doors or decisions. File names come from the command line. To adapt a recipe, choose a crop that excludes the title block, pick the scale bar on the full scan and replace the example heights. Omit `fixed` and `registration` on sheets without enough shared landmarks. An independent sheet initially uses its image centre as origin. Check the registration before treating the stack as a building.

Run the commands below from the repository root with Blood 0.0.26. The prepared files under `docs/web_blueprint_studio/samples` also work offline. The downloads and command-line image conversions below are only needed to reproduce the inputs.

## St. Croix Island Lighthouse and Residence

The [Library of Congress drawings](https://www.loc.gov/resource/hhh.me0163.sheet?st=gallery) come from Historic American Buildings Survey ME-168-A, sheets 1–5. The 1976 Acadia National Park Project credits Jack W. Schafer, Arthur L. H. Edwards, Stephen A. England and Lennard A. Roberts. Use the reduced greyscale scans already held in the project. Extract just the PNG references with jq and a base64 decoder. On macOS the decoder flag is `-D`. On Linux use `-d`.

```sh
mkdir -p work
for n in 1 2 3 4 5
do
  jq -r ".references[$((n-1))]" docs/web_blueprint_studio/samples/st-croix.blueprint.json |
    cut -d, -f2 | base64 -D > "work/me-$n.png"
done
blood run plan_trace.main -- --prepare examples/plan_trace/recipes/st-croix.json \
  work/st-croix.trace.json.gz work/me-1.png work/me-2.png work/me-3.png work/me-4.png work/me-5.png
blood run plan_trace.main -- --audit work/st-croix.trace.json.gz
```

The first floor uses a 3 m scale segment. The second floor uses four ties and two separate checks against the first. The largest check residual is 13.63 px. The cellar, attic and lantern have independent scales and approximate placement. The original survey has elevations, but this exercise supplies provisional heights separately.

## Independence Hall, Philadelphia

The [Library of Congress drawings](https://www.loc.gov/resource/hhh.pa0939.sheet/?st=list) come from Historic American Buildings Survey PA-1430, sheets 9 and 10. Download the two archival TIFFs and make greyscale working copies. Preserve the aspect ratio, margins and orientation. The supplied recipe uses 3620 × 2408 and 3620 × 2411 pixels respectively.

```sh
mkdir -p work
source_dir=https://tile.loc.gov/storage-services/master/pnp/habshaer/pa/pa0900/pa0939/sheet
for n in 9 10
do
  file=$(printf '%05da.tif' "$n")
  curl -fLsS "$source_dir/$file" -o "work/pa-$n.tif"
  ffmpeg -loglevel error -threads 2 -i "work/pa-$n.tif" \
    -vf 'format=gray,scale=3620:-1:flags=area' -frames:v 1 -pix_fmt gray \
    -compression_level 9 -y "work/hall-$n.png"
done
blood run plan_trace.main -- --prepare examples/plan_trace/recipes/independence-hall.json \
  work/independence-hall.trace.json.gz work/hall-9.png work/hall-10.png
blood run plan_trace.main -- --audit work/independence-hall.trace.json.gz
```

| Original TIFF | SHA-256 |
| --- | --- |
| 00009a.tif | `7decf3a75c528faefb7af9760bed995a958478362b94109d3a8e5d1e3b07b51e` |
| 00010a.tif | `231ad7084f3f58aac855c3cea1c3d3905f285bcb892e3261693035eb8e27cb97` |

The first floor uses a 16 m scale segment. Four ties register the second floor. The two withheld marks give a peak error of 4.00 px with similarity and 10.39 px with affine. The recipe keeps similarity. Extra freedom in the fit can make a prediction worse.

See the [Library of Congress rights notice](https://www.loc.gov/rr/print/res/114_habs.html) for both collections. The observations, height estimates and derived geometry are BloodMagic examples. They do not establish survey accuracy, current conditions or fitness for construction.
