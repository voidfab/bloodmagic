# Motion Desk

[Play the 28-second tour](../web_motion_workshop/?tour=1) · [Open Tiles](../web_motion_workshop/?mode=0) · [Try Layers with trails](../web_motion_workshop/?mode=3&trails=1)

Pick up the orange play button. Drop it on **Channels**. Before it arrives, press **]** to send it to **Relief**. Grab it again while it is moving. One player keeps the same clock through all three changes.

## Try it on a window

1. In **Tiles**, drag one title onto another pane to swap places. Drag the split between panes. Hold **Shift** while dragging the title to float the pane, then resize it from the lower right.
2. In **Focus**, choose a different instrument from the strip at the bottom. On a narrow screen only the selected instrument stays open. Use **−** to minimize a window and its button in the strip to restore it.
3. In **Stack**, click an exposed title to bring that window forward. A blank area in the front window blocks input to the one behind it.
4. In **Layers**, drag the Echo slider on the tilted Path panel. The pointer stays in the panel's coordinate system even if you move it past the edge.
5. Open **Timing**. Move the panel by its title. Adjust **Duration**, **Bend**, **Path** and **Stagger**, then choose **Try move**. The dots on the graph are evenly spaced in time. Choose **0.25×** to slow the transitions while the instrument clock continues at its own rate.

The four views share an eight-second loop at normal speed. Path shows the curve, Channels separates X and Y, Relief shows the curve at different phases in depth, and Speed shows how fast its point travels. Scrub on Path, Channels, Speed or the player. Drag Relief to turn it.

## Make a gesture reusable

Choose **Draw**, trace a loop in Path and release. Move the player again. Your curve now bends its path between the two windows. Turn **Path** down in Timing for a subtler effect. The curve runs along and across the line between the endpoints, so the gesture works at different distances and angles. It fades out at both ends to preserve the takeoff and arrival velocities.

| Export | What you get |
| --- | --- |
| Blood | `desk_motion.blood` contains the knots and the window and control timing. Add `bm_motion_choreo`, call `desk_motion.guide()` once and pass the points to `desk_motion.place` each frame. |
| CSV | One period of curve position and velocity at the chosen playback speed, sampled at 60 Hz with an extra sample at the exact seam. Coordinates are relative to the plot. |
| PNG | A still of the current desk without the export menu. |
| Link | A portable layout, curve, playhead and timing. Custom knots use 16 bits per axis. The browser copies the link. The desktop saves it to a text file. |

## Try the movement in another app

[Play the nine-second Phase Pair tour](../components/phase-pair.html?tour=1) · [Download the starter with Blood source](../components/bloodmagic-motion.zip)

Both figures share one **Spread** slider. Press **2**, grab the slider as it crosses, then press **1** before it arrives. Each figure keeps its own setting. **S** slows the transfer while the figures keep turning. **G** starts the tour or advances a step under reduced motion. **Esc** restores the starting settings.

The starter uses a six-petal loop drawn in Motion Desk. To use your own movement, unzip the starter and replace `examples/desk_motion/src/desk_motion.blood` with your **Blood** export. Use a file you created or reviewed. For data from someone else, use CSV in Motion Desk.

From the extracted folder with Blood 0.0.26, run the native example. The dependencies are pinned in `package.lock`.

```sh
blood pkg fetch
blood --frozen run phase_pair.main -- --tour
```

For the browser, serve the extracted folder with a local HTTP server and open its home page. The starter includes a built module. After replacing the path, rebuild the module and refresh the page.

```sh
blood --frozen build phase_pair_surface --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o docs/components/phase_pair.wasm
```

Start with [Pair.arrange](https://github.com/voidfab/bloodmagic/blob/main/examples/desk_motion/src/pair.blood). It puts the slider on the selected panel's moving edge. The slider has its own ID. A change of owner starts a new flight. `Pair.point` uses the current mapping throughout a drag, even if the pointer crosses the panel edge. `ValueTrack` carries the thumb’s speed through a reversal. Touching the thumb takes control immediately.

Use `--quiet` for a still view, `--smoke` for a native window input and readback check, or `--profile` to measure 540 ticks of the same tour at 1280 × 720. The profile samples CPU paint time, allocated bytes, buffer copies, peak resident bytes and pixel checksums. It excludes display presentation, checksum time and file I/O.

## Make the clock follow a contour

In [Daybreak](../web_daybreak/?level=2275), press **P** to try the selected contour in Phase Pair. Drag the dial to turn the knot, even while the slider travels between panels. **T** switches between the dial and the rosette. Without an imported contour, the dial uses the transfer path.

In [Vesper](./vesper.md), draw a line. Choose **Export** and **Open in Motion Desk** to send the stroke with a period of one bar. Choose **Open in Phase Pair** to use it as a dial, or **Dial source for Phase Pair** to keep it in the starter below.

To keep the dial, replace `examples/desk_motion/src/contour.blood` with **Dial · Blood** from Daybreak. The [same starter](../components/bloodmagic-motion.zip) accepts both files. You can mix the dial from one contour with a different transfer drawn in Motion Desk. See [Daybreak](./daybreak.md) for the two coordinate systems and a standalone control.

## Carry motion from a figure or a CSV file

Open [a folded Hopf strand](../web_sacred_geometry/?figure=hopf&ink=3&t=6.64&pin=77,0.99&fold=1&glide=1&play=0). Press **G** to see its path and **O** to open Motion Desk. Press **]** to pass the player along that curve. **0.25×** slows the transfer so you can see how the path changes its direction.

The browser opens a new tab. The desktop keeps both windows live. Send another strand from the desktop and the same desk takes the new motion without moving your windows. **Z** swaps the last two paths and restores the previous pace.

To bring your own recording, choose **Files → Open path · CSV** or press **O** in Motion Desk. The browser also accepts a dropped file. The desktop example accepts `--path` for unattended renders. Save the example below as `loop.csv`.

```csv
seconds,x,y
0,0,0
1,12,4
2,12,4
5,16,12
8,0,0
```

The one-second hold is part of the movement. Use increasing times, positive Y down and at least four rows. Repeat the first point at the end. With `seconds,x,y,vx,vy`, give velocities in coordinate units per second. The reader uses cubic Hermite interpolation with velocities and straight segments without them. A file can contain up to 16,385 samples and 2 MiB. A rejected file leaves the active curve and undo history intact.

The desk samples 160 evenly spaced times per period and centres the path, preserving its aspect ratio. It fits playback to the available 2–32 second range. The **Duration** slider controls how long the window or player takes to change owners. For example, a ten-second loop can drive a half-second transfer. Complex paths can lose very fast turns in the 160-point preview. Keep the original CSV for the source coordinates and timing.

For a component without a desk, `bm_motion_desk.read_path_csv(bytes)` returns fitted points and the original duration. Pass these to `bm_motion_choreo.sample_loop` or pass the points as the path of a `Flight`. Already have evenly spaced positions? Use `bm_motion_choreo.fit_loop`, then `pack_loop` and `unpack_loop` for a compact 16-bit guide. Omit the duplicate endpoint for these calls.

## Feed an open desk from your app

Pass one loop of evenly spaced positions to the desk. Use 3 to 256 samples and omit the repeated endpoint. Call this when the recording changes. Keep painting with the same desk on each frame.

```blood
fn conduct(mut desk:bm_motion_desk.Desk,
           samples:[bm_motion_choreo.Point2D],period:f64) -> bool {
    let .Some(guide)=bm_motion_choreo.fit_loop(samples) else {return false}
    if !desk.set_path(guide,period) {return false}
    let preset=bm_motion_desk.Motion {
        duration:0.48,bend:0.14,guide:0.18,stagger:0.025
    }
    if !desk.set_timing(preset) {return false}
    desk.arrange(.Layers)
    desk.select(2)
    true
}
```

`set_path` expects coordinates between −1 and +1 on each axis. `fit_loop` handles the conversion from your units. The desk restarts the loop at zero and keeps the current layout, timing and trail settings. If you replace a path during a transfer, the next movement starts from the player's last position and velocity. Invalid samples or a nonpositive period leave the current path and Undo intact.

Use `desk.timing()` to read the sliders. `set_timing` accepts duration from 0.18 to 1.40 seconds, bend from −0.42 to 0.42, guide from 0 to 0.32 and stagger from 0 to 0.16 seconds. An invalid preset changes nothing. A valid preset applies to the next transfer. An active flight keeps its timing.

## Put two panels and a player in an app

Add `bm_motion_choreo`, `bm_surface_motion`, `bm_folio` and `bm_surface` to the package. Keep a `MotionScene.new(3)` and a `Stack.new(width,height)` alongside your board. Check that the stack was created and call `stack.resize` when the canvas changes size. The stack shares the board's typefaces and reuses one scratch canvas for all three surfaces.

Pass the two current window rectangles as planes in canvas pixels. Use an increasing time in seconds. Change `layout` when you rearrange the panels and set `owner` to 1 or 2 when the player changes hands.

```blood
fn controls(mut board:bm_surface.Board,mut scene:bm_motion_choreo.MotionScene,
            mut stack:bm_surface_motion.Stack,now:f64,reduced:bool,
            left:bm_motion_choreo.Plane,right:bm_motion_choreo.Plane,
            layout:u64,owner:u64,pointer:Option<bm_folio.Point>) -> Result<(),bm_motion_choreo.ChoreoError> {
    scene.begin(now,reduced)
    let a=scene.place(1,layout,left)?
    let b=scene.place(2,layout,right)?
    let panel=if owner==1 {a} else {b}
    let inset=bm_motion_choreo.Plane.rect(-112.0,-48.0,100.0,36.0,1.0)
    let .Some(goal)=panel.anchor(1.0,1.0,inset) else {return .Err(.InvalidParam)}
    let travel=bm_motion_choreo.Travel {seconds:0.42,bend:0.14,lift:3.0}
    let _=scene.place(3,owner,goal,travel)?

    board.begin(pointer)
    stack.begin(pointer)
    for i in 0u64..scene.len() {
        let .Some(layer)=scene.layer(i) else {continue}
        let _=stack.draw(mut board,layer,0,0) {mut d,area=>
            if layer.id==3 {d.button(area,0.0,0.0,area.w,area.h,"Play",12,.Active)}
            else {d.button(area,12.0,12.0,84.0,32.0,"Inspect",11)}
        }
    }
    .Ok(())
}
```

The **id** belongs to the content. Its **route** identifies the current destination. Keep the route steady while the destination moves, rotates or resizes. Change it once to start or redirect a flight. Place parents first. The returned pose is the one to use for a child's anchor. Here the button stays 12 pixels from the lower right of its moving owner.

- Use `stack.hit(point)` on pointer down. Its layer, target id and index identify the control. A hit can have no target.
- During capture, use `stack.mapping(layer)` and `mapping.local(point)`. Read the current control with `stack.target(layer,id,index)`. Testing the original screen rectangle again would lose a drag at the edge.
- For a directly dragged panel, call `scene.hold` in place of `scene.place`, with a separate route and the measured velocity in pixels per second. On release, call `scene.release` immediately after `scene.begin`, before placing that id on its destination route. This preserves the final pointer sample even if the press and release fell between frames.
- Keep drawing while `scene.active()` or your content changes. A reduced-motion frame goes straight to the destination. To fade a layer out, keep placing it with zero target opacity and input disabled. Omitting its id for a frame forgets its history.

For a single moving element use `Track.follow`. For a seekable render use `Flight.at` with the live destination and the elapsed time since departure. Pass a consistent curve throughout the flight. A new `Flight` from the returned pose preserves the direction and speed at interruption.

## Move between views without losing the controls

Open [a camera in Cascade 17](../web_layer_inspector/?tag=CAM-201&detail=1). Drag the camera in the close-up, press **P** to switch between plan and orbit, and press **P** again before it settles. The line follows the real mount. Press **D** to fold the inspection panel into its tag. With a narrow window, press **L** to switch between the drawing and Layers.

Layer Inspector keeps the requested camera in the document. `ValueTrack` animates the displayed angle, zoom and separation. During a turn it also interpolates the selected mount's screen position, then solves for the pan that keeps the mount there. Painting, picking and the label all use the same projection. Catching the camera starts a drag from this pose. Undo only sees document edits.

Store each track across frames. A changed target starts from the last displayed value and speed. The delay applies once, even when a call interrupts an earlier delay. Use a separate track for each stable floor id so reordering the tree cannot swap two fades.

```blood
fn opacity(mut track:bm_motion_choreo.ValueTrack,visible:bool,
           now:f64,reduced:bool) -> Result<f64,bm_motion_choreo.ChoreoError> {
    let target=if visible {1.0} else {0.0}
    let point=track.follow(target,now,0.36,reduced,0.04)?
    .Ok(bm_folio.clamp(point.value))
}
```

Initialize the track with `ValueTrack.new(1.0)` for a layer that starts visible. Use `active()` to request another frame. For a window changing pages, keep one `PageSwitch.new()` per viewport. Here is a two-page board with independent buttons.

```blood
fn pages(mut d:bm_surface.Board,mut switcher:bm_surface_motion.PageSwitch,
         area:bm_folio.Panel,layers:bool,seconds:f64,reduced:bool) -> bool {
    let view=switcher.sample(area,layers,seconds,reduced,.Left,8.0)
    let clip=d.c.clip(area.bounds())
    if view.first is .Some(p) {
        let keep=d.targets().len
        d.button(p,8.0,8.0,108.0,36.0,"Drawing",41)
        if layers {d.keep_targets(keep)}
    }
    if view.second is .Some(p) {
        let keep=d.targets().len
        d.button(p,8.0,8.0,108.0,36.0,"Layers",42)
        if !layers {d.keep_targets(keep)}
    }
    let _=d.c.clip(clip)
    switcher.active()
}
```

Each page keeps its own layout. Only the requested one accepts input during the transition. Supply the current panel every frame. Use `clear()` on a switch to a side-by-side layout.

## Choose the smallest piece you need

| Task | Entry point |
| --- | --- |
| Move an underline or selection bar | Draw [`Marker`](../api/bm_surface_motion.html) after registering the controls on a board. Give the controls a common id and different indices. |
| Open, close or reverse a sheet | Sample `Reveal` against the current panel, draw in the returned bounds and gate input on `interactive`. See [Sacred Geometry](./sacred-geometry.md). |
| Change a split or float a pane | Recompute [`DockWorkspace.motion_targets`](../api/bm_dock_windows.html) on layout edits. Place each `PaneTarget` using the same revision during continuous resize. |
| Tear off or re-dock a tab | Ask [`WindowGraph.tab_target`](../api/bm_multiwindow.html) for its current owner and leaf after layout. `TabTarget.place` keeps the tab id and handles the route change. |
| Move between native windows | Keep the shared track in desktop points. Convert local pixels with [`WindowSpace.desktop`](../api/bm_motion_choreo.html), then use `local` to paint each client's portion. Supply top-left, Y-down origins and each window's pixels per point. Use `WindowSpace.observed` for a host that reports position alone. |
| Animate the Nexus desktop | Keep a [`bm_wm.Arrangement`](../api/bm_wm.html) and call `workspace.step_motion` with elapsed **delta** seconds. This updates the coordinates used by rendering and picking. |

## Run and measure

From the repository root with Blood 0.0.26, use the same [desk](../api/bm_motion_desk.html) on the desktop or build it for the shared browser host.

```sh
blood run motion_workshop.main
blood run motion_workshop.main -- --pair
blood run motion_workshop.main -- --path loop.csv --source desk_motion.blood
blood run motion_workshop.main -- --quiet --query '?tour=1'
blood run bm_wasm_build.main -- motion_desk_surface
blood build motion_workshop.main --release --opt 3 -o /tmp/motion-workshop
/tmp/motion-workshop --profile > /tmp/motion-desk.csv
```

In the two-window desktop example, press **X** in either window to send the player across. You can also use the monitor's button or drag the player across the boundary. The windows paint only inside their own client areas. `Monitor.observe` takes the same timestamp as `Desk.paint` to carry motion from a moving window. If you already have velocities, use `Monitor.connect`. On hosts without window positions the example assumes adjacent views. Closing the monitor returns playback to the desk. The browser uses the four windows inside one canvas.

The native [DeskWindow](../api/bm_motion_window.html) lets a host application open its own desk. Keep the model in your app, call `poll` and `frame` on each tick and `close` when the window exits. [Sacred Geometry](./sacred-geometry.md) uses `Desk.receive_path` to accept another take in the same window. The system file chooser uses macOS. `--path` takes a filename directly.

The profile runs 361 deterministic ticks at 12 samples per second. Each row reports paint time in nanoseconds, heap bytes allocated that frame, buffer copies, process peak resident bytes and the pixel checksum. A skipped paint has a zero checksum. Timing excludes hashing, display presentation and file I/O. Use `--smoke --pair` to exercise actual offscreen window input and readback.

## Keyboard

| Keys | Action |
| --- | --- |
| **1** through **4** | Tiles, Focus, Stack, Layers |
| **[** and **]** | Move the player to the previous or next window |
| **Space**, **←**, **→** | Play or pause, seek back or forward |
| **Tab**, **Shift + Tab**, **Enter** | Move focus or activate a control. Arrows adjust a focused slider. Hold Shift for finer steps. |
| **D**, **Z**, **R** | Draw, undo a path change, next preset |
| **M**, **T**, **S** | Timing, trails, quarter-speed transitions |
| **E**, **O**, **B**, **C**, **P**, **L** | Files, open CSV, save Blood, save CSV, save PNG, link |
| **H**, **G**, **Esc** | Help, tour, cancel or return |

With reduced motion the tour waits for **Next**, **Space** or **→**. **Esc** restores the desk you started with. Taking over a control leaves the current arrangement in your hands.
