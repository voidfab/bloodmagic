# Plan tracing

[Rebuild the two paper studies](recipes/README.md) from the original scans or run the audits directly.

```sh
blood run plan_trace.main -- --audit docs/web_blueprint_studio/samples/st-croix.trace.json.gz
blood run plan_trace.main -- --audit docs/web_blueprint_studio/samples/independence-hall.trace.json.gz
blood run blueprint_desk.main -- --query '?view=trace&tour=1'
```

The audit makes a temporary copy, generates candidates, tests lifting them all and reopens the drawing. It leaves the on-disk evidence and decisions intact. Use the desk to review marks before exporting a real project.

For a quick preview from a scan use `--rules scan.png output.png left top width height min-length min-weight threshold pixels-per-metre`. The first six measurements are whole pixels. The threshold ranges from 0 to 255.

## Two registered scans

Run from the BloodMagic root with Blood 0.0.26.

```sh
blood pkg fetch
blood test examples/plan_trace
mkdir -p work
blood run plan_trace.main -- work/Two-Floors
```

The command writes an editable `Two-Floors.blueprint.json` and a review image `Two-Floors.png`. Omit the output prefix for a numerical check without files. The example uses two generated greyscale scans, the fonts in `docs/fonts` and the shared Blood libraries. It has no Portico dependency.

[scan.blood](src/scan.blood) makes the scans, fits proposed wall lines, checks them against the ink and registers the two drawings. It hands only accepted edges to `bm_plan_exchange.TraceStack`. [preview.blood](src/preview.blood) draws the indexed scan outlines under the fitted wall centres and projects the building reloaded from the JSON. [scan_tests.blood](src/scan_tests.blood) checks alignment, floor heights and rejection of a blank scan.

To adapt the example, replace `paper` with a row-major buffer and `walls` with your picks. Replace the scale endpoints, control pairs and floor heights. The sample controls describe two particular page margins. See [From paper scans to an editable building](../../docs/guides/plan-tracing.md).
