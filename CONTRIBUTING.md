# Working on BloodMagic

For everyone who changes the code. The [README](README.md) says what this is.

## Find things
- [CATALOG.md](CATALOG.md): every library and tool, with its tier.
- `catalog/`: the data behind the catalog, the README tables and the [gallery](https://voidfab.github.io/bloodmagic/).
- `blood map --sig 'bm_dock.*'` prints a package's public API. `blood guide TOPIC` explains the language.
- [docs/guides](docs/guides): architecture and how-to guides. [NOTES.md](NOTES.md): older package notes.

## Before you start
- Use a worktree for every change. Several agents share this repo, and the main checkout must stay clean.
  `git worktree add -b feat/my-change ../bloodmagic-my-change origin/main`
- Fetch again before you merge. `main` moves often.

## Before you add a package
There are already more than 400. Extend an existing one if you can. A new package starts as `lab` in `catalog/packages.txt`.
Core packages depend only on core packages, and the catalog check enforces that.

## Before you write a helper
This is a Blood library. Write tools, checks and generators in Blood too, and use another language only where the docs or a browser page need it. Live I/O belongs in [bloodstream](https://github.com/voidfab/bloodstream).

Look in `std` first with `blood map --sig`. Blood 0.0.26 already has:

| Need | Use |
| --- | --- |
| Find text | `s.contains`, `s.find`, `s.starts_with` |
| Hex and Base64 | `push_hex`, `push_hex_decoded`, `std.enc` |
| CRC-32, CRC-32C, FNV, xxHash, BLAKE3 | `std.hash` |
| Random numbers | `std.rand.Rng` |
| JSON | `@derive(std.Json)`, `std.json.encode`, `std.json.decode` |
| Clamp, lerp, min, max | `std.f32`, `std.f64` |
| Vectors, quaternions, matrices | the `math` package |
| Property tests | the `verify` package |

## Studios
- Behaviour and drawing belong in Blood. A page loads the module through `docs/shared/blood_surface.js`. `bm_browser_check` rejects new application scripts.
- Give the subject the whole page. Few controls, real numbers, its own look. No JSON consoles, wave numbers or feature badges.
- Check 1440 px and 390 px widths, the keyboard, and reduced motion.
- A new studio starts as `lab` in `catalog/studios.txt`. The Playground uses a 1200 × 750 WebP capture of the studio at `docs/covers/<slug>.webp`. The gallery reuses it when the studio moves to `core`.

## Test
```sh
blood check
blood test bm_forms form_studio              # what you changed
blood run bm_catalog.main -- --check         # lists, tables and gallery
blood run bm_pages_check.main -- --docs
blood run bm_wasm_build.main -- web_marbling  # rebuild a page's module, listed in catalog/wasm.txt
```

After GitHub Pages publishes a commit, run `blood run bm_pages_check.main` from that checkout to [verify the hosted studios](tools/bm_pages_check/). Add `-- --local` for an offline check before pushing.

To work out the packages from a diff, or run one slice of the full suite:

```sh
blood test $(git diff --name-only origin/main...HEAD | blood run bm_catalog.main -- --changed)
blood run bm_wgsl_codegen.main -- --metal    # once, before the full suite
blood test $(blood run bm_catalog.main -- --shard 1/12) --all-reaching --timeout 180
```

The full suite takes about half an hour.

Before a release, commit and run `blood run bm_catalog.main -- --installs`. It checks a new project that uses every library, and takes about nine minutes.

- Never loosen a tolerance or golden value to make a test pass. Find out why it moved.
- `docs/api` and `docs/storybook/catalog.js` are generated. Do not edit them by hand.
- When an ABI version changes, update the tests and labels of everything that reports it.
