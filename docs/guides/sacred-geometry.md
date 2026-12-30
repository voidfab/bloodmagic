# Sacred Geometry

[Play the one-minute tour](../web_sacred_geometry/?tour=1) or [open a nine-note performance](../web_sacred_geometry/?figure=hopf&ink=3&t=3.22&yaw=0.47&hit=0,0,-0.67&hit=1.25,0.4,-0.5&hit=2.5,0.54,0.1&hit=3.125,0.42,0.55&hit=4.375,0.25,0.78&hit=5.625,-0.53,0.45&hit=6.25,-0.49,-0.12&hit=7.5,-0.7,-0.14&hit=8.75,-0.39,-0.65).

Start with **Seed of Life**. Choose **Construction** to see where the six outer circles sit. Press **D** again and watch the centres begin to move. Tap one side of the figure. The wave travels outward from the touch. Some run backwards for an instant as the wave passes.

## Make a loop

1. Choose **Record touches**. The circle around the drawing is a ten-second loop. Its 16 beat positions are 625 ms apart at normal speed.
2. Tap three beats on the ring. A lit beat plays each time the cursor passes it. Tap a lit beat to remove its most recent note.
3. Drag a beat into the drawing. Its time stays fixed. Left and right place the note in the stereo field. Height picks a note from the figure's chord. Choose **Sound on** to listen.
4. Tap anywhere inside the ring for a note between beats. The marker goes on the nearest key, but the touch keeps its exact time. When several touches share a key, that key edits the most recent one.
5. Stop recording. Switch to **Hopf fibration** or play the tour. The same phrase now plays on a different instrument. **Reset** restores motion and camera settings and keeps your touches.

A loop holds up to 16 touches. **Z** removes the last one. Press **V** to run the sound and motion backwards, or **S** to change their speed together. Automatic gestures on the tour belong to the score and are separate from your recording.

## Find the construction

| Figure | What to watch |
| --- | --- |
| Seed of Life | Six centres are spaced by 60 degrees. Each outer circle passes through the middle. |
| Vesica piscis | The centre spacing and circle radius are equal. Joining the centres to either crossing makes an equilateral triangle. |
| Star tetrahedron | Opposite sets of four corners of a cube make two tetrahedra. Follow a point around each projected face. |
| Golden spiral | Each quarter turn increases the radius by the golden ratio. The highlighted radii are a quarter turn apart. |
| Hopf fibration | Follow two circles on the 3-sphere. They link once before projection. The camera stays outside the sphere to keep the image finite. |
| Metatron's cube | The centre and two rings of six points make 13 centres. Each connects to the other 12, giving 78 distinct segments. |

Press **X** or choose **Fold time**. Some layers overtake others, stop and run backwards. The clocks meet every five seconds in the absence of a touch. The bars in the motion panel show the playback rate sampled from left to right across the figure. Blue bars below the line are moving against the master clock. The stereo score keeps the master beat.

**Opening** separates the layers of each figure. **Relief** controls travel out of the drawing plane. **Time bend** controls the time shift from a touch, in seconds. On a wide screen, tap the waveform to send a test pulse. Drag the figure to orbit and scroll to zoom. A drag settles from the release velocity. Tap again to stop it.

## Move a control along a strand

[Try a pinned play button](../web_sacred_geometry/?figure=hopf&ink=3&t=6.64&pin=77,0.99&fold=1&glide=1) or [scrub its path](../web_sacred_geometry/?figure=hopf&ink=3&t=6.64&pin=77,0.99&fold=1&glide=1&path=1).

1. Choose **Pin** or press **A**. Tap a strand to put the play button there. You can also drag the button or press **[** and **]** to step through the strands.
2. Choose **Glide** to let the button travel the length of the strand and back. Choose it again to fix the button at its current point. Click the moving button to pause. Change figures and watch the same point move through the transition. Its copper trail covers the previous second of playback.
3. Choose **Path only** or press **G**. The trail extends from the playhead as the figure fades and the curve grows to fit the screen. Reverse the change at any time with **G**. Exported coordinates keep their original scale. Drag along the curve to scrub. Cool sections are slow and warm ones are fast. The white marks are one second apart in the score. In a tour the current ten seconds are brighter.
4. Choose **Motion Desk** beside **Glide**, or press **O**. In [Motion Desk](./motion-desk.md), drag the orange player to another pane. This strand now shapes the transfer. In the browser a new tab opens with 160 sampled positions in its URL. On desktop a second native window opens. Send another strand to replace its path and press **Z** there to undo.
5. Choose **Export** in Sacred Geometry. The Blood sketch includes a `pinned(elapsed)` function for the control. **Save CSV** samples the same motion 60 times per second. The columns are `seconds,x,y,vx,vy`. Positions use radii from the centre with y positive down. Velocities use radii per second. The last row repeats the first position at the end of the loop.

To use the path on a different screen, multiply its position by a radius in pixels and add the centre of your layout. Multiply the velocity by the same radius. To release the control into a spring, pass that velocity into `retarget_with_velocity`.

Here is a moving button target using `bm_surface` and `bm_sacred`. Call it after `board.begin` each frame. The hit target moves with the button. The strand numbers in code are zero based.

```blood
fn button(mut board:bm_surface.Board,t:f64) {
    let b=board.page()
    let a=bm_sacred.Anchor {strand:31,along:0.375}
    let s=bm_sacred.Settings {figure:.Hopf,fold:1.0}
    let q=a.motion(s,[],t)
    let r=0.38*std.f64.min(b.w,b.h)
    let x=b.w*0.5+r*q.position.x
    let y=b.h*0.5+r*q.position.y
    board.register(b.box(x-22.0,y-22.0,44.0,44.0),9)
    board.c.disk(b.pt(x,y),14.0*b.scale,0xff713d)
}
```

`Anchor.point` samples a single pose. Call `a.toggle_glide(pose,taps)` to start or stop a glide at its current position. `Anchor.motion` also estimates velocity from two nearby poses. Its last argument is the signed playback rate, which defaults to one. For reverse playback at double speed, pass the decreasing playhead and a rate of `-2.0`. To pick a strand from a pointer, use `bm_sacred.Anchor.nearest(pose,taps,x,y)` on contact and keep the returned address as the drawing moves.

### Move between two moving strands

With playback running, tap one strand and then tap another before the button lands. Try dragging the button toward the edge of the drawing. The copper threads reach back along the strand. Blue threads show where it is headed. Release on another strand to carry your finger’s velocity into the new motion. Release outside the drawing to return to the old strand.

A transfer moves the control. The CSV, link and sketch describe the selected strand. Pausing holds the control where it is. Scrubbing takes you directly to the point on the curve. Reduced motion skips the transfer.

Use `bm_motion_choreo.Handoff` to move a hit target between any two paths. Give it the current position and velocity once. Each frame, pass the destination’s **current** position and velocity with the elapsed wall time. Even if that destination changes direction, the two velocities agree when the transfer ends. To change targets early, start another transfer from the sample that is on screen.

```blood
fn cross(a:bm_sacred.Anchor,b:bm_sacred.Anchor,start:f64,elapsed:f64) -> bm_motion_choreo.WavePoint {
    let s=bm_sacred.Settings {figure:.Hopf,fold:1.0}
    let source=a.motion(s,[],start)
    let target=b.motion(s,[],start+elapsed)
    let .Ok(move_to)=bm_motion_choreo.Handoff.new(source,0.6,0.22)
        else {return target}
    move_to.at(target,elapsed)
}
```

Here the move lasts 600 ms. At its midpoint the sideways offset is 22% of the gap between the coasting control and its destination. Change the sign to bend the other way. Both anchors use the drawing’s radius as the unit of length. Pass the returned position through the same layout transform for drawing and hit testing.

## Keep a performance

**Export** is available on the desktop and on phones. Files are made locally. A performance link stores the playhead, view, speed, lighting and recorded touches in the URL. Anyone who has the link can replay those values. It opens with sound off.

| Key | Result |
| --- | --- |
| L | Copy a link. Pause first to share a particular instant. |
| P | Save a 2560 × 1440 PNG of the drawing without controls. |
| B | Save editable Blood source with the camera, settings, recorded touches and a local clock for other controls. |
| O | Open the pinned path in Motion Desk. |
| Y | Save a motion CSV while a control is pinned. |
| W | Save the full loop or tour as stereo 48 kHz PCM16 WAV. |
| E | Render a 1280 × 720 MP4 at 30 fps. The browser needs H.264 encoding through WebCodecs. Its movie is silent. The desktop uses FFmpeg and includes the stereo score. |

For matching separate video and audio files, pause before exporting both and keep the settings fixed. Movies and sketches hold the chosen camera angle. The clean PNG and MP4 show the figure with all controls removed, even in Path only. Record touches explicitly to make them repeat in the export. The PNG captures a live deformation. **Escape** cancels a render.

## Use the motion in a control

Press **F** to widen the drawing, then press it again before the move ends. The play button follows its strand as the drawing changes size. The figure marker and the help and export panels use the same motion library. [Motion Desk](./motion-desk.md) shows how to carry a live control between different windows.

For a row of controls, add `bm_motion_choreo` to your package. A `Wave` is a pulse sampled by elapsed time and distance. Use pixels for both the spacing and the speed in this example. The pulse travels 640 pixels per second. Each control moves for 0.72 seconds and ends with zero displacement and velocity.

```blood
fn offset(slot:u64,age:f64) -> f64 {
    let .Ok(w) = bm_motion_choreo.Wave.new(640.0,0.72)
        else {return 0.0}
    return 12.0*w.at(slot.to_f64()*48.0,age).value
}
```

For a point in a two-dimensional layout, call `w.orbit(origin, point, age, stretch, turn)`. The result includes the displaced position and its velocity in layout units per second. Use the position to place the control and its hit area. To release it into a spring, initialize each `SpringTrack` at that coordinate and call `retarget_with_velocity` with the corresponding velocity.

To change **time**, call `w.retime(clock, distance, age, shift)`. The result's `value` is the new time. Its `velocity` is the local playback rate. It can cross zero and turn negative. Once the wave passes, the rate returns to one and the original clock is restored. Use this to sample animation at an instant. Keep event delivery on the original clock.

### Fold a row of controls

Let each slot in a row of eight start at a different phase. At five seconds every control lands at the same time. The `depth` argument controls how far playback speed moves away from normal. At depth two an element can run at anything from minus one to three times normal speed. Sample the returned time in your own animation.

```blood
fn folded(slot:u64,seconds:f64) -> f64 {
    let .Ok(clock) = bm_motion_choreo.LoopClock.new(5.0)
        else {return seconds}
    let phase = slot.to_f64()/8.0
    clock.at(seconds,phase,2.0).value
}
```

For another way to move through a figure, [turn a contour into a live dial](./daybreak.md). A gesture from Sacred Geometry can guide the travelling slider in Phase Pair while a terrain contour drives the knot.

## Draw a figure

Add `bm_sacred` and `bm_folio` to your package. The canvas owns the pixels. Time is in seconds. Tap coordinates use the instrument radius as one unit, with positive y pointing down.

```blood
fn frame(mut c:bm_folio.Canvas,t:f64) {
    let taps = [bm_sacred.Tap {at:2.5,x:0.34,y:-0.25}]
    let p = bm_sacred.Settings {figure:.Hopf}.pose(t)
    let x = c.width.to_f64()*0.5
    let y = c.height.to_f64()*0.5
    c.clear(0x05070a)
    bm_sacred.perform(mut c,p,taps,x,y,0.86*std.f64.min(x,y))
}
```

Use `bm_sacred.Settings {tour:true}` for the full minute, or pass a `bm_sacred.Pose` to `bm_sacred.draw` to set the two figures and their blend directly. A saved sketch exposes `paint` and `local_time`. Give both the same elapsed seconds to move controls in time with the drawing.

## Run the desktop or render offline

From the repository root on macOS, run the window or make a film. FFmpeg must be on the path for MP4 output.

```sh
blood --frozen run sacred_geometry.main
blood --frozen build sacred_geometry.main --release -o /tmp/sacred-geometry
/tmp/sacred-geometry --query '?tour=1' --width 1920 --height 1080 --fps 60 --flash
/tmp/sacred-geometry --query '?tour=1' --width 1920 --height 1080 --fps 60 --mp4 tour.mp4
/tmp/sacred-geometry --query '?figure=star&diagram=1' --board construction.png
/tmp/sacred-geometry --query '?figure=hopf&fold=1&pin=31,0.375' --csv path.csv
/tmp/sacred-geometry --width 1280 --height 720 --profile > frames.csv
```

Copy the query beginning with `?` from a performance link into `--query` to render your own recording. Use `--png` for a clean image or `--board` for the workshop. Other outputs are `--sketch` and `--wav`. The profile samples the tour at fixed times and reports drawing cost, allocations, copies, peak resident bytes and a pixel checksum. It excludes presentation and audio.

Use `--flash` to measure flashing areas before sharing a performance. Pass the same query, size and frame rate as the movie. The command runs `bm_flash_check` on each frame before encoding and continues for one second across the loop. It reports the largest affected area and its time. Exit code 1 after a measurement means the sequence exceeded the area limit. Changing the playback speed, display size or encoding can change the result. A measurement cannot certify safety.

## Keyboard

**1–6** selects a figure. **Space** plays or pauses. **T** starts or ends the tour. **R** opens the recording ring. **Enter** sends a wave. **D** shows the construction. **A** pins the play button. **J** starts or stops a glide. **G** isolates its path. **X** folds time. **F** hides or restores the controls. **M** toggles sound. **C** changes the light. **0** resets the view. **H** opens help.

Arrow keys turn the figure. Plus and minus zoom. Comma and period pause and step by one sixtieth of a second. Tab and Shift-Tab move focus. Enter or Space activates a focused control. The arrows adjust a focused slider or playhead. Escape leaves the active mode. With reduced motion enabled the workshop starts paused and waits for you to start playback.
