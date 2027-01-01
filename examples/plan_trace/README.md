# Two registered scans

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
