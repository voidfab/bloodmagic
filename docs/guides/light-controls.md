# Light controls

[Turn three dials in Storybook](../storybook/?story=bm_light_controls). The first changes the gain of a four-second note. The next opens a twelve-blade iris. The third moves Cassini through Saturn’s ring plane. Change a reading, then open its studio to continue at that setting.

The bright point shows the current value. The white tick marks a reference such as unity gain or a crossing. The amber arc measures the distance between them. The size of the opening is an independent channel. In the orbit view it reaches its maximum at the crossing, then shrinks as the spacecraft moves away.

## Compare three physical scales

[Open the light controls](../web_umbra_studio/bench.html) or use the design preview in [Storybook](../storybook/?story=bm_light_controls). All three instruments use `bm_instruments.LightDial`, `bm_light_controls.Scale` and the same Blood input code as the macOS bench.

| Control | What to try |
| --- | --- |
| Output gain | Select **Play** to hear a four-second Corona note. Select **Note** to switch to the Cassini excerpt at 23.90 seconds. Drag the waveform to seek. The level reports the peak at the selected gain. |
| Iris diameter | Turn the dial from 4 to 40 mm. The twelve blades rotate around pins on a 32 mm radius. The clear area scales with the square of the diameter. At 18.0 mm it is 20.25% of the full opening. |
| Ring plane | Drag the speed curve or turn the dial to select a time within one hour of passage 12. Press Enter on the dial for the crossing. The speed there rounds to 33.684 km/s. |

Select **Open Umbra**, **Open iris** or **Open orbit** beneath a plot to keep that measurement in the full studio. The audio excerpt and orbital display use different clocks. The recording comes from Cassini’s first crossing. The orbit dial uses pass 12 of the [Grand Finale trajectory](./schematic.md). See [Cassini attribution](#cassini-attribution) below.

Tab selects a control. Arrow keys adjust it, Page Up and Page Down move further, and Home and End go to the limits. Enter returns a dial to its reference. Press Space to play or stop, A to switch audio, Q to simplify the light and R to reset. On a phone, use the panel buttons or keys 1–3.

To embed the bench, use an iframe pointing to `https://voidfab.github.io/bloodmagic/web_umbra_studio/bench.html`. The same Blood module powers the bench and the full studio. To open the native bench, add `--bench` to the desktop command below.

The [schematic package](../api/bm_schematic.html) also works independently of the UI. `Ephemeris.new` accepts regularly sampled positions and velocities. `at` interpolates within the measured span and `descending` locates plane crossings. `Finale.read` accepts the compressed Horizons table from [the example dataset](../web_schematic_studio/data/finale.bin).

## Choose a component

| Use | Blood | Browser |
| --- | --- | --- |
| Step a physical value | `bm_light_controls.Scale` | `bm-light-dial` |
| Plot samples and scrub | `bm_light_controls.envelope` and `Marks.waveform` | `bm-signal-strip` |
| Trim a time interval | `Scale` or `SampleScale` | `bm-signal-window` |
| Select a discrete event | `bm_light_controls.event_index` | `bm-event-rail` |
| Inspect a frequency history | `bm_umbra.Track` and `SpectralPlot` | [Umbra](../web_umbra_studio/?source=cassini&view=spectrum&still=1) |
| Draw light from measured data | `bm_caustics.Projector` and `Response` | `bm-light-field` |

## Try your own series

[Open the signal inspector](../components/starter.html) and choose **Open data**. Supply one sequence of 2 to 1,000,000 evenly spaced values as CSV or plain text, up to 8 MiB. Use commas, spaces or new lines between numbers and leave out the header. The inspector reads the file locally as 32-bit floats. Drag the two handles to measure the selected minimum and maximum. Choose **Minimum** or **Maximum** to jump to the first occurrence in the interval. **Zoom to selection** keeps the original sample numbers. Move the dial to inspect individual values, drag the lower strip to move the window, or choose **Full series** to see the window in context.

[Download the signal inspector](../components/bloodmagic-light-controls.zip) or select **Download signal starter** in [Storybook](../storybook/?story=bm_light_controls). Extract the ZIP. Start a static server with `python3 -m http.server 8080 --bind 127.0.0.1` in the extracted directory and open `http://127.0.0.1:8080/`. The included WASM, fonts and browser loader work offline.

Choose **Play tour** or press **G** to find the extremes of the current series and inspect the largest amplitude. Space pauses, the left and right arrows step and Escape restores the previous probe, selection and zoom.

The native example and browser use the same `bm_instruments.SignalView`. Try the arrow keys, Home, End and Page Up or Page Down. Press `[` and `]` to set the selection, `z` to zoom, `f` to restore, `m` to jump to the minimum or Shift+M to jump to the maximum. Press `q` for a quiet dial. Reduced motion starts with this setting on. Reset restores the synthetic sweep.

### Bind your own samples

Pass a uniformly spaced recording to `Inspector.new`. Sample indices are zero-based in Blood. The panel labels the first sample 1. The source file stays on the device. Invalid input leaves the last good recording and zoom state intact.

```blood
fn replace_series(mut view: bm_instruments.SignalView, move samples: Vec<f32>) -> bool {
    let .Some(model)=bm_light_controls.Inspector.new(move samples) else {return false}
    view.bind(move model,"Test stand")
    true
}
```

Edit `libs/ui/bm_instruments/src/signal_panel.blood` to change the layout. `LightDial.paint` and `SignalStrip.paint` also work independently on a `bm_surface.Board`. See the [native entry point](https://github.com/voidfab/bloodmagic/tree/main/examples/instruments/src) and [shared WASM entry point](https://github.com/voidfab/bloodmagic/tree/main/web/instruments_wasm/src).

With Blood 0.0.26 installed, run these commands from the repo or the extracted directory.

```sh
blood pkg fetch
blood run instruments.main -- --png inspector.png
blood run instruments.main -- --open samples.csv
blood test bm_instruments bm_light_controls instruments_wasm --timeout 180
blood run bm_wasm_build.main -- instruments_wasm
```

The desktop picker uses macOS. The command-line path and the headless PNG export are also available without the picker. The examples below describe the existing browser custom elements still used by other studios. The downloadable starter uses the Blood types above.

## Maintain existing custom element integrations

Copy [the light directory](https://github.com/voidfab/bloodmagic/tree/main/docs/components/light) intact beside an HTML file. Serve the directory over HTTP so the browser can load the modules and `umbra.wasm`. No bundler, audio device or studio shell is required. The range slider below and the dial share one value. The output converts decibels to linear amplitude.

```html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Output gain</title>
<style>
  body { background:#090b0e; color:#f2f2ed; font:14px monospace; }
  main { width:min(290px,85vw); margin:8vh auto; }
  label { display:flex; justify-content:space-between; margin:24px 0; }
  input { accent-color:#ff803c; }
</style>
<main>
  <bm-light-dial aria-label="Output gain"></bm-light-dial>
  <label>Gain <input type="range" min="-36" max="6" step=".1" value="-6"></label>
  <label><input type="checkbox"> Quiet</label>
  <output></output>
</main>
<script type="module">
  import {loadControls} from "./light/controls.js"
  const dial = document.querySelector("bm-light-dial")
  const slider = document.querySelector("input[type=range]")
  const quiet = document.querySelector("input[type=checkbox]")
  const meter = document.querySelector("output")
  await loadControls()
  dial.configure({
    min:-36, max:6, step:.1, origin:0, value:-6,
    format:v=>v.toFixed(1)+" decibels"
  })
  dial.reading = v=>v.toFixed(1)
  dial.unit = "dB"
  function show(db) {
    dial.value = db
    slider.value = db
    meter.value = "Amplitude × "+(10**(db/20)).toFixed(3)
  }
  quiet.checked = matchMedia("(prefers-reduced-motion: reduce)").matches
  quiet.oninput = ()=>dial.toggleAttribute("quiet",quiet.checked)
  quiet.oninput()
  dial.oninput = ()=>show(dial.value)
  slider.oninput = ()=>show(slider.valueAsNumber)
  show(dial.value)
</script>
```

The `input` event reports a live change. Use `change` for a completed gesture. Assigning `.value` paints a reading without emitting either event, which lets multiple controls follow one clock. On a linear scale input snaps to the step while displayed data can move continuously. A sampled dial snaps both to recorded stops. Set `disabled` and `.disabledText` for a temporarily unavailable reading.

- Drag around the rim. The gap below the dial holds the current end of the scale. Arrow keys step once. Shift increases the step count tenfold. Page Up and Page Down use `page` ticks, Home and End reach the limits and Enter returns to `origin`.
- Assign a number from zero to one to `.aperture` to encode a second measure. Leave it unset to follow the reading. Set `--bm-ink`, `--bm-signal` and `--bm-focus` on the host to change colors.
- For an existing canvas, import `drawDial` from `controls.js`. Call `drawDial(ctx, width, height, devicePixelRatio, {cursor:.72, origin:.5, aperture:.8})` with physical pixel dimensions. This paints an unlabelled face. Supply text, input handling and accessible semantics in the host.
- Import `field.js` to register `bm-light-field`. Give it a width and height. Call `await field.prepare()` once, then `field.draw(seconds)` when the application clock changes. It has no internal timer. A disconnected field releases its renderer. Prepare it again after remounting.

### Link a signal to a dial

Give both controls the same physical limits. The strip groups the visible samples into minimum and maximum pairs so brief peaks survive a resize. Use `waveform` for bipolar audio. Leave that attribute off for a continuous curve. Reassign `.samples` after changing the array.

```js
const strip = document.createElement("bm-signal-strip")
document.querySelector("main").append(strip)
strip.configure({
  min:-36, max:6, step:.1, origin:0, value:dial.value,
  label:"Amplitude by gain", format:dial.format
})
strip.samples = Float32Array.from({length:421}, (_,i)=>10**((-36+i/10)/20))
strip.oninput = ()=>show(strip.value)
dial.addEventListener("input", ()=>strip.value=dial.value)
slider.addEventListener("input", ()=>strip.value=slider.valueAsNumber)
```

A range selection can wrap the strip or another time plot. A regular drag still scrubs the signal. Shift-drag selects an interval in either direction. Drag the upper or lower handle to trim, or focus either handle and use the keyboard. Handle positions are in the plot’s physical units. Call `setRange(start,end)` for updates from the host. Listen for `rangeinput` during a drag and `rangechange` to save a completed edit.

```js
import "./light/signal-window.js"
const trim = document.createElement("bm-signal-window")
strip.replaceWith(trim)
trim.append(strip)
trim.configure({min:-36,max:6,step:.1,gap:1,format:dial.format})
trim.setRange(-18,0)
trim.addEventListener("rangechange", event=>{
  const {start,end,side} = event.detail
  console.log(start,end,side)
})
```

An event rail takes one normalized height per event in `.weights`. For `n` events, use `min:0, max:n-1, step:1`. Supply at least two events. The [orbit example](../web_schematic_studio/?mode=3&pass=12&action=approach&instruments=1) uses 22 bars. Each choice sets a new reference and replaces the samples with two hours of interpolated speed.

### Use uneven sample times

[Measure a river in Field Signals](../web_signals_studio/?view=interval&range=ray-peak). Both dials and the two handles share the station’s clock. The bright mark gives the selected time. The white tick shows the other endpoint. The opening follows the selected channel’s level across the full recording.

A `SampleScale` takes a copy of at least two strictly increasing finite numbers. A pointer follows elapsed time and snaps to the nearest reading. Ties choose the earlier one. An arrow key advances one observation, even through a long gap. Pass the same scale as `stops` to every control that shares this clock. Omit `step` and `gap`.

In a fresh module, try this short sequence in milliseconds. Adjust the dial to step through the selected readings. Drag a handle to reset the dial to the new start. The dial’s limits constrain edits while its face keeps the whole time span visible.

```javascript
import {SampleScale} from "./light/controls.js"
import "./light/signal-window.js"

const stops = new SampleScale([0, 10, 320, 900, 1000])
const format = ms => ms + " ms"
const dial = document.createElement("bm-light-dial")
const range = document.createElement("bm-signal-window")
dial.style.width = "210px"
range.style.cssText = "width:260px;height:48px;background:#17232a"
document.body.append(dial,range)
range.configure({stops,format})
range.setRange(10,900)

function follow() {
  const {start,end} = range
  dial.configure({stops,min:start,max:end,format,label:"Elapsed time"})
  dial.reference = end
}
range.addEventListener("rangeinput",follow)
follow()
```

`stops.at(.35)` returns 320 and `stops.moveBy(320,1)` returns 900. `stops.fraction(320)` is 0.32. Set `.reference` independently of the value that Enter restores. In Blood, construct `bm_light_controls.SampleScale.new(times)` from a slice of `f64` values. Handle `.None` for invalid input. Use `at`, `move_by`, `fraction` and `dial(value, reference, aperture)` for the same operations.

## Use a dial in Blood

Add `bm_light_controls` to the host package dependencies. The scale, tick marks and signal strip work on the CPU. This example moves up by one tenth of a decibel and paints the marks into a tightly packed BGRA8 image.

```blood
let gain = bm_light_controls.Scale {
    low:-60.0, high:6.0, step:0.1
}
let value = gain.move_by(-6.0,1)
let dial = bm_light_controls.Dial {
    scale:gain, value, reference:0.0,
    aperture:gain.fraction(value)
}
let bgra = [0u8;65536]
let ok = dial.marks(
    bm_light_controls.Marks.graphite(128u32,128u32),
    mut bgra
)
if !ok { return }
// The host can now display the 128 × 128 BGRA buffer.
```

For a pointer at `(x,y)`, pass `std.f64.atan2(x-cx,cy-y)` and the current value to `gain.turn`. The angle starts at twelve o’clock and increases clockwise. Ignore drags at the center where the angle is undefined. Use `gain.at` for a normalized slider position or `gain.fraction` to display external measurements.

For a lit face, call `dial.frame` with a square projector, 44 control floats and eight floats per grid point. Choose a power of two for the column count. For example, 128 columns and 40 rows need 40,960 grid floats. Create a [Metal surface](../api/bm_light_metal.html) for that projector once. Render the controls and grid into the BGRA8 buffer, then overlay `dial.marks`. Close the surface when the host closes. The [native example](https://github.com/voidfab/bloodmagic/tree/main/examples/umbra) shows how to share a surface between two controls.

```sh
blood build umbra.main --release -o ./umbra
./umbra
./umbra --wav docs/web_umbra_studio/data/rev271.wav --time 23.9
./umbra --time 51 --exposure 0.3 --focus -0.16 --screenshot umbra.png
```

On macOS the example displays a silent visualization. It reads mono or stereo WAV at 8–192 kHz and measures at the file’s own clock. Click the timeline to seek. Space plays the motion. Press E, F or T to select exposure, focus or time, then use Left or Right. Keys 1–4 jump to movements, Q switches dial lighting, R resets exposure and focus, and Escape closes the window. Headless PNG output uses FFmpeg on the executable path.

## Inspect a recording in Umbra

Choose **Play tour** or press **P**. The tour takes about 23 seconds. It finds the strongest passage in your current recording and plays that same excerpt in three views. Compare the stereo scope, frequency relief and overhead frequency map, then watch the signal drive the orbit and iris movements.

**M** toggles sound. Space pauses, the left and right arrows change steps, and Escape restores your loop, playhead and view. Changing tabs pauses the tour and silences the output. Reduced motion and recordings shorter than twelve seconds use still views.

[Open Cassini’s spectrum](../web_umbra_studio/?source=cassini&view=spectrum&time=23.90&still=1) or [play the original score](../web_umbra_studio/). The studio opens muted. Press M to enable sound and Space to play or pause. Drop a local file or choose **Open audio**. Blood reads PCM WAV, AIFF and FLAC locally, then resamples to 48 kHz. For additional encodings such as MP3, the browser can provide a decoder. Use a mono or stereo recording from 0.25 to 300 seconds, up to 64 MiB.

1. Select **Spectrum**. In **Relief**, drag vertically through time and move across the highlighted trace to inspect frequency. In **Map**, time runs left to right and frequency increases upward. Choose a narrower frequency range or lower the floor to reveal quieter bands. The inspector button opens these settings on small screens.
2. Choose **Stereo** to check channel balance and phase. A narrow vertical trace indicates similar channels. A horizontal trace indicates opposite polarities. **Split** keeps the light and stereo views together.
3. In **Light**, drag to bend the sheet. Shift-drag to orbit or use the arrow keys while the field has focus. Scroll to change scale. With sound on, tap or press 1–5 to play individual voices. Press F to hide controls and Escape to restore them.
4. Scrub the waveform. Shift-drag to select a loop. Drag the top handle to adjust the start or the bottom handle to adjust the end. On a phone you can also use **In** and **Out**. The bracket keys set these boundaries. Leave at least 100 ms between the two marks. **Clear** restores the entire track. The sample peak button jumps to the loudest analysis block.
5. Export a PNG with a 3,840-pixel long edge or a 48 kHz, stereo, 16-bit PCM WAV. The WAV uses the chosen interval and gain. Reduce gain if the peak exceeds full scale. Live notes are excluded from the meters and file.

On the web the original score opens without downloading the Cassini recording. Open the source menu labeled **Original score** and choose **Cassini RPWS**, or press **A** then **C**, to request it. Escape cancels the request. Direct Cassini links wait for the recording and open at the linked time and view. If the sample is unavailable you can retry without losing a local loop.

The original 96-second score and four movements share one clock. With a different source, Umbra maps the movements across its duration. The light responds to measured RMS level, channel balance, phase correlation and changes between consecutive samples. Lower **Audio response** to zero to see the underlying choreography. **Quiet** removes light from the dial. Reduced motion starts paused. The studio renders to a software surface and runs without WebGL. Press **?** to see shortcuts, **W** to focus the waveform and **G** to focus gain. Arrow keys step by 10 ms or 0.1 dB respectively. Hold Shift for 1 second or 1 dB.

### Embed Umbra or build your own instrument

The [Blood studio](../api/bm_umbra.html) draws the controls, projected light, stereo phase trace, spectrum and timing marks. The same package handles pointer gestures, keyboard focus, playback, analysis, loop selection and file output on both hosts. The browser supplies a canvas, file selection, Web Audio and an optional system decoder through the shared Blood loader.

```html
<iframe title="Cassini spectrum in Umbra"
  src="https://voidfab.github.io/bloodmagic/web_umbra_studio/?source=cassini&amp;view=spectrum&amp;time=23.90&amp;still=1"
  width="100%" height="640" loading="lazy"></iframe>
```

| Parameter | Effect |
| --- | --- |
| `source=cassini` | Load the bundled RPWS clip. Omit this parameter to load the original score. |
| `view=field`, `split`, `scope` or `spectrum` | Choose the initial instrument. Add `plot=map` for the flat time-frequency view. |
| `mode=0` through `3` | Cue Corona, Wave, Orbit or Iris. A nonnegative `time` in seconds overrides the cue. |
| `gain=-7` | Start at the requested gain in dB. Sound remains off until enabled. |
| `still=1`, `quiet=1`, `panel=0`, `clean=1` | Pause, simplify the dial, close the inspector or hide all controls. |

The `<bm-spectral-map>` custom element and its JavaScript methods have retired. The iframe exposes the studio through its URL. Use the [last implementation in Git history](https://github.com/voidfab/bloodmagic/tree/a41a9613/docs/components/light) to check an older integration. Local files stay on the device and never appear in share URLs.

For programmatic control, read encoded bytes with `bm_umbra.Track.read` or pass a 48 kHz interleaved stereo buffer to `Track.stereo`. Call `track.resolve()` once before drawing. Then use `track.probe(seconds / track.duration(), hz)` for a linear amplitude, column, bin and exact bin frequency. A probe describes the maximum in its time column. It cannot identify the exact instant of a peak.

Set `Spectrum {flat:true,top:256,floor:-84.0}` for a 0–6 kHz map. Pass the track, settings and playhead in stereo frames to `SpectralPlot.draw` on a Blood surface. Call `plot.invalidate()` when replacing the recording. The plot caches its static image between cursor moves.

### Run the desktop studio

From the repository root on macOS, build the shared surface with the native window, file dialogs and OpenAL device. Launch without arguments for the interactive window. The PNG command captures the full interface. The in-app export prints the selected view at a 3,840-pixel long edge.

```sh
blood build umbra_desktop.main --release --opt 3 -o /tmp/umbra-desktop
/tmp/umbra-desktop
/tmp/umbra-desktop --bench
/tmp/umbra-desktop --query '?source=cassini&time=23.90&still=1' --png cassini.png
/tmp/umbra-desktop --open recording.flac --wav recording.wav
/tmp/umbra-desktop --smoke
/tmp/umbra-desktop --audio-smoke
```

The window check reads back three frames. The device check queues digital silence and verifies consumption. Use `--assets path/to/docs` to run from another directory.

### Measurement details

- `bm_caustics.MeterPlan` accepts mono or interleaved stereo. Allocate `plan.size(samples.len())` floats. Each six-float reading holds left and right sample peak, RMS, smoothed balance, phase correlation and RMS first difference. The block interval is `plan.hop() / rate` seconds. At 48 kHz the hop is 800 samples. The sample peak is measured at the recorded samples and does not estimate intersample peaks.
- `bm_audio_dsp_pro.spectral_peaks` takes interleaved stereo and writes a time-major array of linear amplitudes. A 2,048-point periodic Hann window advances 1,024 samples. Each column retains the maximum for each of 1,025 bins. The two channel powers have equal weight, so opposite polarities remain visible. The spectrum shows the source before gain. The live meters show the track after gain.
- At 48 kHz the bin spacing is 23.4375 Hz. Both hosts use that rate for analysis. Frequencies above a source’s original Nyquist limit contain no additional recorded information.

### Cassini attribution

[Audio from “The Big Empty” near Saturn](https://space.physics.uiowa.edu/space-audio/cassini/rev271rpx/) is courtesy of NASA and The University of Iowa, © 2017 The University of Iowa, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The copy in `data/rev271.wav` is the original mono, 8-bit PCM file at 27,778 Hz. The web studio transfers a lossless FLAC encoding of the same samples. The [source notes](https://github.com/voidfab/bloodmagic/blob/main/docs/web_umbra_studio/data/README.md) include the checksum and attribution.

Umbra reports elapsed time, frequency and amplitude in the distributed audio. The [orbital drawing](../web_schematic_studio/?mode=3&pass=1&instruments=1&action=approach) uses a separate mission clock and interpolated positions. Use that drawing for trajectory measurements. Cassini exports embed the credit and license. Retain them when sharing derivatives and describe edits, including any resampling, gain or trims.

## Build and check

```sh
blood run bm_wasm_build.main -- umbra_surface
blood test bm_umbra bm_schematic bm_audio_io umbra_wasm umbra_surface bm_caustics bm_audio_dsp_pro bm_light_controls bm_light_metal umbra --timeout 180
# Shared optical kernel used by the other embedded instruments
blood run bm_wasm_build.main -- umbra_studio
node --test scripts/check_umbra_studio.mjs
python3 -m http.server 8769 --directory docs
```

The browser check uses Playwright Core and a local Chrome installation. With the server running, use `node scripts/check_umbra_browser.cjs http://127.0.0.1:8769/`. For WebKit set `ATLAS_WEBKIT=1` and `ATLAS_WEBKIT_BIN` to the Playwright WebKit launcher.

[Umbra API](../api/bm_umbra.html) · [Light controls API](../api/bm_light_controls.html) · [Projector API](../api/bm_caustics.html) · [Signal processing API](../api/bm_audio_dsp_pro.html) · [Schematic drawings](./schematic.md)
