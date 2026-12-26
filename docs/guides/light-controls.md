# Light controls

[Turn three dials in Storybook](../storybook/?story=bm_light_controls). The first changes the gain of a four-second note. The next opens a twelve-blade iris. The third moves Cassini through Saturn’s ring plane. Change a reading, then open its studio to continue at that setting.

The bright point shows the current value. The white tick marks a reference such as unity gain or a crossing. The amber arc measures the distance between them. The size of the opening is an independent channel. In the orbit view it reaches its maximum at the crossing, then shrinks as the spacecraft moves away.

## Choose a component

| Use | Blood | Browser |
| --- | --- | --- |
| Step a physical value | `bm_light_controls.Scale` | `bm-light-dial` |
| Plot samples and scrub | `bm_light_controls.envelope` and `Marks.waveform` | `bm-signal-strip` |
| Trim a time interval | `Scale` or `SampleScale` | `bm-signal-window` |
| Select a discrete event | `bm_light_controls.event_index` | `bm-event-rail` |
| Inspect a frequency history | `bm_audio_dsp_pro.spectral_peaks` and `bm_light_controls.Relief` | `bm-spectral-map` |
| Draw light from measured data | `bm_caustics.Projector` and `Response` | `bm-light-field` |

## Try your own series

[Open the signal inspector](../components/starter.html) and choose **Open data**. Supply one sequence of 2 to 1,000,000 evenly spaced values as CSV or plain text, up to 8 MiB. Use commas, spaces or new lines between numbers and leave out the header. The inspector reads the file locally as 32-bit floats. Drag the two handles to measure the selected minimum and maximum. Choose **Minimum** or **Maximum** to jump to the first occurrence in the interval. **Zoom to selection** keeps the original sample numbers. Move the dial to inspect individual values, drag the lower strip to move the window, or choose **Full series** to see the window in context.

To start a project, select **Download starter** in [Storybook](../storybook/?story=bm_light_controls). Extract the ZIP and run `python3 -m http.server 8080 --bind 127.0.0.1` from its directory. Open `http://127.0.0.1:8080/` and change `bind(demo, "Synthetic sweep")` in `inspector.js` to use your own array. The six custom elements ship with TypeScript declarations. The extracted example works offline over the local server.

## Bind a value in the browser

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

## Link a signal to a dial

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

## Use uneven sample times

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

[Open Cassini’s spectrum](../web_umbra_studio/?source=cassini&view=spectrum&time=23.90&still=1) or [play the original score](../web_umbra_studio/). The studio opens muted. Press M to enable sound and Space to play or pause. Drop a local file or choose **Open audio**. The browser decodes and analyzes it locally. Supported codecs depend on the browser. Use a mono or stereo recording from 0.25 to 300 seconds, up to 64 MiB.

1. Select **Spectrum**. In **Relief**, drag vertically through time and move across the highlighted trace to inspect frequency. In **Map**, time runs left to right and frequency increases upward. Choose a narrower frequency range or lower the floor to reveal quieter bands. The inspector button opens these settings on small screens.
2. Choose **Stereo** to check channel balance and phase. A narrow vertical trace indicates similar channels. A horizontal trace indicates opposite polarities. **Split** keeps the light and stereo views together.
3. In **Light**, drag to bend the sheet. Shift-drag to orbit or use the arrow keys while the field has focus. Scroll to change scale. With sound on, tap or press 1–5 to play individual voices. Press F to hide controls and Escape to restore them.
4. Scrub the waveform. Shift-drag to select a loop. Drag the top handle to adjust the start or the bottom handle to adjust the end. On a phone you can also use **In** and **Out**. The bracket keys set these boundaries. Leave at least 100 ms between the two marks. **Clear** restores the entire track. The sample peak button jumps to the loudest analysis block.
5. Export a PNG with a 3,840-pixel long edge or a 48 kHz, stereo, 16-bit PCM WAV. The WAV uses the chosen interval and gain. Reduce gain if the peak exceeds full scale. Live notes are excluded from the meters and file.

The original 96-second score and four movements share one clock. With a different source, Umbra maps the movements across its duration. The light responds to measured RMS level, channel balance, phase correlation and changes between consecutive samples. Lower **Audio response** to zero to see the underlying choreography. **Quiet** removes light from the dial. Reduced motion starts paused. If floating-point WebGL 2 is unavailable, the browser draws contours and vector controls.

### Measurement details

- `bm_caustics.MeterPlan` accepts mono or interleaved stereo. Allocate `plan.size(samples.len())` floats. Each six-float reading holds left and right sample peak, RMS, smoothed balance, phase correlation and RMS first difference. The block interval is `plan.hop() / rate` seconds. At 48 kHz the hop is 800 samples. The sample peak is measured at the recorded samples and does not estimate intersample peaks.
- `bm_audio_dsp_pro.spectral_peaks` takes interleaved stereo and writes a time-major array of linear amplitudes. A 2,048-point periodic Hann window advances 1,024 samples. Each column retains the maximum for each of 1,025 bins. The two channel powers have equal weight, so opposite polarities remain visible. The spectrum shows the source before gain. The live meters show the track after gain.
- Import `spectral-map.js` to register `bm-spectral-map`. Give the element a height, then call `map.setData({spectrum,columns,bins:1025,nyquist:24000,duration})` for a 48 kHz analysis. Use `map.show({projection:"map",limit:6000,floor:-84})` for a flat 0–6 kHz view. `map.sample(seconds,hertz)` returns the nearest bin, its frequency and the maximum amplitude for that time column. The pointer gives a position within the column. It cannot identify the exact instant of a peak.
- At 48 kHz the bin spacing is 23.4375 Hz. The browser resamples decoded sources to that rate. Frequencies above a source’s original Nyquist limit contain no additional recorded information.

### Cassini attribution

[Audio from “The Big Empty” near Saturn](https://space.physics.uiowa.edu/space-audio/cassini/rev271rpx/) is courtesy of NASA and The University of Iowa, © 2017 The University of Iowa, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The copy in `data/rev271.wav` is the original mono, 8-bit PCM file at 27,778 Hz. The [source notes](https://github.com/voidfab/bloodmagic/blob/main/docs/web_umbra_studio/data/README.md) include the checksum and attribution.

Umbra reports elapsed time, frequency and amplitude in the distributed audio. The [orbital drawing](../web_schematic_studio/?mode=3&pass=1&instruments=1&action=approach) uses a separate mission clock and interpolated positions. Use that drawing for trajectory measurements. Cassini exports embed the credit and license. Retain them when sharing derivatives and describe edits, including any resampling, gain or trims.

## Build and check

```sh
./scripts/build_umbra_wasm.sh
blood test bm_caustics bm_audio_dsp_pro bm_light_controls bm_light_metal umbra --timeout 180
node --test scripts/check_umbra_studio.mjs
python3 -m http.server 8769 --directory docs
```

The browser check uses Playwright Core and a local Chrome installation. With the server running, use `node scripts/check_umbra_browser.cjs http://127.0.0.1:8769/`. For WebKit set `ATLAS_WEBKIT=1` and `ATLAS_WEBKIT_BIN` to the Playwright WebKit launcher.

[Light controls API](../api/bm_light_controls.html) · [Projector API](../api/bm_caustics.html) · [Signal processing API](../api/bm_audio_dsp_pro.html) · [Schematic drawings](./schematic.md)
