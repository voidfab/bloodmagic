# Checking a GitHub Pages deployment

Run these commands at the repository root. Use the commit GitHub Pages published so you can distinguish a stale deployment from a newer local change.

```sh
blood run bm_pages_check.main -- --docs
blood run bm_pages_check.main -- --local
blood test bm_pages_check --timeout 180
blood run bm_pages_check.main -- --verbose
```

`--docs` reads every page, stylesheet, script and guide under `docs/`. It reports missing files and anchors, API reference links that no longer match their source line, and studio lists that disagree with the pages. It also checks quoted relative module paths in import declarations, re-exports and `import()` calls. Computed paths still require a browser check. Every hosted studio needs one dedicated Storybook entry. Links to a shared tab do not count toward that total. The checker prints the first 30 issues, or all of them with `--verbose`. Run `blood run bm_docgen_cli.main` first if you changed library code.

The local check compares `catalog/studios.txt` with the gallery and `docs/web_*/index.html`. It includes Storybook and its preview scripts, the Playground, its core and lab covers and the guide’s edge comparison. It checks for missing files, empty responses and invalid WebAssembly and WebP headers. Unit tests use in-memory HTTP responses.

Omit `--local` to check [the published gallery](https://voidfab.github.io/bloodmagic/). The checker opens the same directory URLs as the gallery. It compares the deployed bytes with this checkout for the gallery, each studio and its secondary pages, core covers, scripts and stylesheets referenced by studio HTML, declared surface assets and studio WebAssembly files. It includes nested views such as the field recorder and checks each page’s assets relative to that page. Shared files are checked once. The checker only requests paths under the public site. It follows no redirects and sends no local contents.

The first pass checks up to three files at a time with a 20-second timeout. The audit retries transient network failures and selected server errors once, one file at a time with a 180-second timeout. Both passes enforce the same 32 MiB limit and compare the entire response. The command exits nonzero on a missing file, incorrect media type or stale bytes. With `--verbose`, each line reports the elapsed time for a group, including local reads.

This checks static deployment integrity. Use the studio browser checks for rendering, interaction, runtime imports and optional services. Network timings here exclude execution and painting.
