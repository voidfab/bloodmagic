# Daybreak

[Watch the 45 s relay](../web_daybreak/relay.html) · [Play the tour](../web_daybreak/?tour=1) · [Play the sections](../web_daybreak/?stack=1&level=2295&turn=0.4) · [Compare at 2,275 m](../web_daybreak/?compare=1&level=2275) · [Download the motion starter](../components/bloodmagic-motion.zip)

An elevation line on Mount St. Helens becomes a control. Its length sets the distance around one turn. Choose a different contour and the shape changes under your hand.

## The Contour Relay

[Follow one line through three instruments](../web_daybreak/relay.html). The first lift brings it off the rock. A four-second passage plays the stack, then a 2,275 m July contour travels into Phase Pair and Motion Desk before returning home. Press **S** for sound. The nine chapters run in the three working applications.

- Press **Space** to pause or play. Use **Left** and **Right** to step between chapters. **G** restarts. Reduced motion waits for each step.
- Touch a control or press **E** to take over. Drag sideways during any of the three wire transitions to wind it back or forward. A tap on the wire pauses it.
- Choose **Back to relay** or **Shift + Escape** to discard live edits and resume at the same instant. Save any files you want to keep first. **Enter** during playback opens the current instrument separately.
- To play a different line, choose a survey and elevation in Daybreak and press **B**. The same action is in **Files** on a narrow screen. While controlling Daybreak inside the relay, use **Carry contour**. [Try the August survey at 2,305 m](../web_daybreak/relay.html?survey=1&level=2305).

## Play with two hands

1. [Start with the rock](../web_daybreak/?lift=0). Drag the terrain to look around. Drag the orange handle to cast a shadow across the dome.
2. Press **L** to lift the contour. Take hold of it partway through the lift. The move waits for you to let go. **Escape** cancels the grab.
3. Turn on sound with **S**, then stack the sections with **K**. Glide up the stack with one finger. Turn the light with another. With a mouse, start a turn with **Space** and play the levels by dragging.
4. Press **P**. In Phase Pair the same loop now turns a torus knot. Drag the dial to wind time forward or backward. Send the Spread slider across with **2**, then bring it back with **1**.
5. Back in Daybreak, press **M**. Drop the player onto a different pane in [Motion Desk](./motion-desk.md). The survey line now guides its transfer.

On the web, **P** and **M** open tabs. On desktop they open local windows. Send a different level and the native window keeps the controls where you left them. Changing the level in Daybreak alone leaves the other windows alone.

## Read the terrain

Choose **Compare**. Copper is the selected survey and blue is the other survey. The two outlines on the dial share an origin and scale, with north at the top. They outline the ground above the selected height around each date’s highest sample. A summit can separate from its neighbour as you step up five metres. The counter follows one loop, so a sudden drop in length can mean a split.

At 2,275 m the July loop is about 807 m long. At the same elevation in August the loop still encloses two peaks and measures about 1,853 m. [See the two elevation models at the same location](../web_history_studio/?mode=0&a=2005-07-14&b=2005-08-10).

The terrain uses 1.44× vertical exaggeration. The light is a simulation. Bearing runs clockwise from north. The contour starts at its northernmost crossing and advances by distance, so the handle can lie off the bearing line. In the playable stack each loop is rotated and scaled separately to expose the strings. Use the dial overlay or the coordinate export for measurements.

The [two grids](../web_history_studio/data/README.md) come from aerial surveys on July 14 and August 10, 2005. J. A. Messerich, S. P. Schilling and R. A. Thompson published them in [USGS Open-File Report 2008–1169](https://doi.org/10.3133/ofr20081169). Each grid is 481 by 481 samples at 2 m spacing. The northwest sample centre is 562160 E, 5116600 N, NAD83 / UTM zone 10N (EPSG 26910). Heights are metres in NAVD88 (EPSG 5703). Daybreak reads the same archive as [Survey History](./history.md). A range-capable host can send just the two dates.

## Keep a turn

Open **Files**. Paths, sound and code follow the copper selection, even during an animated change.

| Choice | What travels |
| --- | --- |
| Open in Motion Desk | A fitted loop of 160 points and a 16 s period. |
| Try dial in Phase Pair | The same 160 points and the current turn. |
| Dial · Blood | A `contour()` factory for a `bm_path_dial.Control`. |
| Stereo loop · WAV | One 16 s turn at 48 kHz, stereo, 24-bit PCM. |
| Survey vertices · CSV | Every interpolated cell-edge crossing in projected metres, ending with a copy of the first vertex. |
| Motion path · CSV | A 16 s path at 30 samples per second plus the closing sample. X runs east, Y south, both in metres from the northwest sample. |
| Open Survey History | The two dated source grids. |
| Image · PNG | The current view without the Files sheet. |
| Play relay | Play the selected survey and contour across the three instruments. |
| Copy view link | The camera, date, height, bearing and visible layers. Sound stays off for the recipient. |

The WAV and the motion CSV share zero at the northernmost point. The loop plays 32 equally spaced strikes at 120 BPM. Radius chooses a pitch, local curvature brightens the attack and easting shifts the stereo image. The first pass primes the resonators and both echoes. The file holds the next pass. Live gestures can play a different rhythm.

## Use the exported dial

1. Unpack the [motion starter](../components/bloodmagic-motion.zip). Save **Dial · Blood** in Daybreak. Review it, then replace `examples/desk_motion/src/contour.blood` with that file.
2. From the unpacked folder, use Blood 0.0.26 to run the commands below. Close the native window before the browser build.
3. Serve the folder and open the local address. In Phase Pair, press **T** to switch between the dial and the rosette. The bracket keys move the dial in half-second steps.

```sh
blood pkg fetch
blood --frozen run phase_pair.main
blood --frozen build phase_pair_surface --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o docs/components/phase_pair.wasm
python3 -m http.server 8080 --bind 127.0.0.1
```

The dial and the transfer are separate inputs. You can also replace `desk_motion.blood` with a Motion Desk export. The first file changes the control. The second changes how the slider flies.

## Make a dial in your own application

Use [bm_path_dial](../api/bm_path_dial.html) with [bm_folio](../api/bm_folio.html). Change the exported namespace to match your package. Call `contour()` once and keep its control between frames. Place it in the same canvas pixels you use for pointer events, including when the window moves.

```blood
fn frame(mut control:bm_path_dial.Control,mut canvas:bm_folio.Canvas) {
    if control.place(bm_folio.pt(240.0,240.0),190.0) {
        control.draw(mut canvas)
    }
}

fn point(mut control:bm_path_dial.Control,p:bm_folio.Point,id:u32,phase:u32) -> f64 {
    match phase {
        1=>{let _=control.press(p,id,18.0)},
        0=>{let _=control.drag(p,id)},
        2=>{let _=control.drag(p,id);let _=control.dial.release(id)},
        3=>control.dial.cancel(),
        _=>{}
    }
    control.dial.turns()
}
```

Use `turns()` for continuous time and `phase()` for a value in [0, 1). For a deforming shape, call `bm_path_dial.resample` once in the original space. Give [Dial](../api/bm_path_dial.html) the projected array you just drew on each press and drag. This keeps the same fraction of the original perimeter when a layer tilts. The picker remembers which strand you were on at a crossing.

For a different survey, [bm_map_topo.contour_around](../api/bm_map_topo.html) takes row-major elevations, grid width and height, a sample above the level and the requested height. Supply missing samples as non-finite values. A contour interrupted by the grid edge or missing data has no closed result. Convert the returned fractional column and row coordinates through your grid transform before measuring distances. The bundled studio uses the two Mount St. Helens grids.

## Run it locally

From the BloodMagic workspace on macOS, run the native studio or make a still. Use `--quiet` to reduce motion.

```sh
blood --frozen run daybreak.main -- --tour
blood --frozen run daybreak.main -- --relay --query '?survey=1&level=2305'
blood --frozen run daybreak.main -- --query '?level=2275&compare=1' --png > dome.png
blood --frozen run daybreak.main -- --smoke
blood --frozen run bm_wasm_build.main -- daybreak_surface relay_surface
```

For performance work, build a release binary first. The profile emits one CSV row per tick. Paint timing excludes hashing and writing the row. Zero CRC is used for a skipped paint. Native peak RSS includes the process and its runtime, while the browser module’s linear memory is one allocation inside a browser process.

```sh
blood --frozen build daybreak.main --release --opt 3 -o ./daybreak
./daybreak --profile --tour --count 600 --fps 20 > tour.csv
```

## Keys

| Keys | Action |
| --- | --- |
| Left, right | Move the bearing by one degree. |
| Up, down | Climb or descend one 5 m level. |
| Page Up, Page Down | Raise or lower the sun. |
| Shift with an arrow or page key | Move five steps. |
| Space, S | Run or pause a turn, toggle sound. |
| L, K | Lift one contour, stack all 17. |
| C, D | Compare, change date. |
| B | Carry the selected contour into the relay. |
| P, M | Try the dial in Phase Pair, send the path to Motion Desk. |
| F, H, R | Open files, see controls, reset. |
| G | Start the tour. Space pauses, left and right step, Escape restores the previous view. |
| Tab, Shift + Tab, Enter | Move focus and activate the focused item. Arrows adjust a focused slider. |

Under reduced motion the tour waits for each step. You can still drag and play the instrument.
