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

## Commands
Use the saved commands, so that people, agents and GitHub all run the same ones. `blood run bm_task.main` lists them. They are in [`catalog/tasks.txt`](catalog/tasks.txt), and each prints the Blood command it runs.

```sh
blood run bm_task.main -- check
blood run bm_task.main -- test-edited                # while you work: only the packages you edited
blood run bm_task.main -- test-failed                # only what failed last time
blood run bm_task.main -- test-changed               # once, before you hand over: dependents too
blood run bm_task.main -- wasm web_marbling          # rebuild a page's module
blood run bm_task.main -- flash 59 16                 # look for large areas that flash too often
blood run bm_task.main -- film 59 16 prism.mp4       # film a Visual Craft study from its page
blood run bm_task.main -- generate                   # after a new package or studio
blood run bm_task.main -- ready                      # once, before main: what GitHub checks
```

After GitHub Pages publishes a commit, run `blood run bm_pages_check.main` from that checkout to [verify the hosted studios](tools/bm_pages_check/). Add `-- --local` for an offline check before pushing.

Films and flash checks take turns on one computer. `blood run bm_task.main -- film --line` shows who captures and who waits. Up to 60 frames pass the films that wait, one capture between two films. `--front` is for a fix of the live site, and `--back` lets everyone else go first.

Each run adds its time, CPU and memory to `~/.cache/bloodmagic/runs.tsv`, outside Git. `blood run bm_task.main -- costs` adds them up.

Blood remembers compiled code and passed tests, so a repeat costs little. To keep that:
- Stay in one worktree for a branch. Blood keeps its records per folder, and a new worktree starts from nothing.
- Set `BLOOD_CACHE_MAX_GB=40` if several worktrees share the machine. Otherwise Blood trims their shared cache to about 8 GB.
- Use the same options each time. A different `--timeout` runs the tests again, and `--release` tests always run again.

- Never loosen a tolerance or golden value to make a test pass. Find out why it moved.
- `docs/api` and `docs/storybook/catalog.js` are generated. Do not edit them by hand.
- When an ABI version changes, update the tests and labels of everything that reports it.
