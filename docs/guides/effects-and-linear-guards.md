# Effects, Scoped Services, and Linear Guards

BloodMagic replaces ambient globals, runtime lock checks, and implicit cleanup with Blood `0.0.19` `service` declarations, composable `layer`/`bundle` middleware, `linear struct` compile-time guards, `requires`/`ensures` contracts, and scoped `std.mem.Arena` allocations.

## Services, Layers, and Bundles (`bm_effects`)

`bm_effects/src/services.blood` declares five pure-Blood (`caps: []`) UI services:

| Service | Purpose |
| --- | --- |
| `ThemeService` | Active `ThemeTokens`, `ThemePreset`, `reduced_motion()`, `min_contrast_x100()`, `accent()` |
| `FocusService` | Focused widget ID, `FocusOrigin`, modal trap depth, `push_trap` / `pop_trap` |
| `AnnouncerService` | ARIA live-region announcements with `Politeness.Polite` / `Assertive` |
| `TelemetryService` | Zero-alloc structured event stream (`Render`, `FocusChange`, `ThemeSwitch`, `GuardEvent`) |
| `FrameClockService` | Monotonic frame index, `now_ns()`, `dt_ns()`, `advance(dt_ns)` |

Services compose into bundles:

```blood
pub bundle A11yServices = { ThemeService, FocusService, AnnouncerService }
pub bundle UiServices = { ThemeService, FocusService, AnnouncerService, TelemetryService, FrameClockService }
```

Callers install base layers and stack middleware declaratively with `provide { ... }`. In `bm_storybook/src/storybook.blood`, contrast auditing layers `WithReducedMotion` and `WithMinContrast` over a chosen preset:

```blood
provide { bm_effects.ThemeService.Custom(req, base_reduced, base_floor) } {
    provide { bm_effects.ThemeService.WithReducedMotion(props.reduced_motion) } {
        provide { bm_effects.ThemeService.WithMinContrast(props.min_contrast_x100) } {
            eval_audit_inner(req, props.min_contrast_x100)
        }
    }
}
```

When a theme fails `min_contrast_x100`, `ThemeService` auto-escalates to `HighContrast` without mutating global state.

## Compile-Time `linear struct` Guards

A `linear struct` must be consumed exactly once by a `move` function. Dropping or leaking a guard is a compile error rather than a runtime leak or assertion.

| Guard | Package | Lifecycle Consumption |
| --- | --- | --- |
| `FocusTrapGuard` | `bm_effects` | `enter` / `enter_svc` -> `release` / `release_checked` / `release_svc` |
| `UndoTxGuard` | `bm_effects` | `begin` -> `stage_add` / `stage_set` -> `commit` or `rollback` |
| `FrameScopeGuard` | `bm_effects` | `begin` / `begin_svc` -> `record_draw` -> `end_frame` / `end_frame_svc` |
| `PassEncoderGuard` | `bm_render_graph` | `begin` -> record draw/dispatch/barrier -> end encoder |
| `AtlasPageGuard` | `bm_atlas_pack` | `begin_page_upload` -> `flush` (clears dirty rects) or `cancel` |
| `WasmInvokeGuard` | `bm_plugin_wasm` | `enter` (checks slot, quarantine, fuel, caps) -> `finish` |

Combined with `defer` and `errdefer` in `run_tx_add_bounded`, early error returns still roll back cleanly and emit telemetry:

```blood
let guard = UndoTxGuard.begin(tx_id, target)
let candidate = target + delta
if candidate > limit {
    let _ = UndoTxGuard.rollback(move guard, mut target)
    fail EffectsError.TxLimitExceeded { candidate, limit }
}
guard.stage_add(delta)
let out = UndoTxGuard.commit(move guard, mut target)
```

## Contracts and Scoped `std.mem.Arena`

Hot helpers in `bm_effects/src/guards.blood` encode invariants directly in function signatures with `requires`/`ensures` and typed `fails { EffectsError }`:

```blood
pub fn enforce_contrast(fg: bm_theme.Rgba, bg: bm_theme.Rgba, min_x100: u32) -> u32
    fails { EffectsError }
    requires min_x100 >= 100u32 && min_x100 <= 2100u32
    ensures { r => r >= min_x100 }
```

Temporary per-frame buffers use `provide { std.mem.Arena }` so scratch slices are bulk-reclaimed on scope exit with zero steady-state heap growth:

```blood
provide { std.mem.Arena } {
    let scratch: [f32] = std.slice.new<f32>(count, 0.0)
    // ... compute layout weights ...
}
```

## Verification

- `bm_effects` linear guard overhead: `2.09 ns` (`README.md`).
- Property fuzzing (`verify.property`), state-machine checks (`Model`), and mutation guards (`verify.breaks`) run across 26 test modules in the workspace.
- Source: [github.com/voidfab/bloodmagic](https://github.com/voidfab/bloodmagic).
