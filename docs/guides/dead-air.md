# Dead Air

[Enter 808 Lowe Avenue](../web_dead_air/) · [Play the guided story](../web_dead_air/?tour=1) · [Watch both views](../web_dead_air/?tour=1&layout=split) · [Start on foot](../web_dead_air/?view=walk) · [Reduce motion](../web_dead_air/?motion=reduce)

Someone left a cassette running in a boarded-up rowhouse. Its bass carries out to the curb. The front room has a CCTV monitor facing the street. Remember how you came in.

This original horror short includes darkness, moving lights, abrupt sounds and an unsettling figure. Sound starts muted. The captions describe important sounds even with the speakers off. The story uses no microphone, webcam or location data.

## Follow the tape

Press **M** to hear the house, then drag across the cutaway. Tap the tape deck downstairs. While you walk there, watch the little view in the corner. Tap it halfway up the steps and the same foot lands in first person.

Look at the monitor when the tape starts. Follow the ringing. Upstairs, keep one eye on the roof. At the last console, choose what happens to the recording. **Go there** can walk you all the way to that console. You have to make the last choice yourself.

**Play tour** runs a roughly 55-second performance with its own camera moves. Select **Take over** to leave it where it is. Start another tour to see the whole story again. The [second performance](../web_dead_air/?tour=1&ending=erase) makes the other choice.

## Watch both views

Press **L** or open **?** and choose **Split view**. In landscape the cutaway stays on the left and the walk stays on the right. In portrait, the walk sits below the house. Both show the same instant. Start a [split tour](../web_dead_air/?layout=split&tour=1) and watch the roof as the music drops out in the vocal booth.

Drag the cutaway to rotate the house. Drag the walk to turn your head. Each drag keeps its original camera if it crosses the divider. On a touchscreen, steer from the lower left of the walk. Pinch inside either picture to inspect it. Tap the tape deck in the house and watch the door open on the way in.

The orange stripe marks the camera that takes keyboard zoom. **V** moves that focus. **L** returns to the inset layout without interrupting the tour. **B** keeps just the focused picture. Tap a camera label to expand that picture and take control.

## Controls

On a phone, hold and slide from the lower left to steer. Drag elsewhere to look or orbit, pinch to zoom and tap the inset to trade cameras. Tap the floor to walk, or tap a device or the glowing tape to follow it. Open **?** for sound, captions, torch, motion, quality and playback controls.

| Input | Action |
| --- | --- |
| WASD or arrow keys | Walk. A and D sidestep, left and right turn. Hold Shift to hurry. |
| I and K | Look up and down. |
| Drag or scroll | Orbit and zoom the cutaway. In the walk, look around and tilt. |
| Z or + and − | Toggle a close look or adjust magnification. Each camera remembers its own lens. |
| Home | Restore the cutaway and both lenses. |
| V and B | Switch cameras or show and hide the second view. |
| L | Toggle split view and the inset layout. |
| G and E | Follow or stop the next route, or use a nearby object. |
| F, M and C | Toggle the torch, sound and sound captions. |
| E and X at the console | Broadcast or erase. |
| T and R | Play or take over the tour, or rewind to the street. |
| Space or P | Pause or resume. |
| H, Tab, Enter and Escape | Open controls, move through actions, choose and back out. |
| Q and N | Cycle picture quality or reduce motion. |

If a slower device struggles with two views, try [Fast](../web_dead_air/?quality=fast). Balanced is the default. [Detail](../web_dead_air/?quality=detail) gives the scene more pixels. All three keep the controls and captions at the canvas resolution. **B** also lets you use either camera alone. Reduced motion removes the camera sweeps and head bob and holds rain and grain still. Walking and the changes to the house remain visible. A system request for reduced motion takes priority.

## Two cameras, one walk

The player calls one Blood surface from a native window or the shared browser loader. The example owns the house, collision grid, performance, score and dialogue. The reusable [bm_diorama renderer](https://github.com/voidfab/bloodmagic/tree/main/libs/gpu/bm_diorama) has no story or window dependencies.

1. **Move once.** The [simulation](https://github.com/voidfab/bloodmagic/blob/main/examples/dead_air_scene/src/performance.blood) divides elapsed time into steps of at most 1/120 second. The guided route and manual input update the same walker. Each stair tread places a foot and advances the sound of the climb.
2. **Pose once.** [The set](https://github.com/voidfab/bloodmagic/blob/main/examples/dead_air_scene/src/take.blood) keeps its fixed surfaces. It poses the doors, reels, handset, roof, ribbons and figure at the current time. The redrawn pieces get the same IDs in both cameras.
3. **Expose twice.** [The director](https://github.com/voidfab/bloodmagic/blob/main/examples/dead_air_scene/src/director.blood) chooses the sight lines. The cutaway can lift a section or hide the nearest wall while the walk still sees it. Changing cameras blends two exposures where a straight camera path would pass through a solid floor.
4. **Pick the image you saw.** Each [feed](https://github.com/voidfab/bloodmagic/blob/main/examples/dead_air_scene/src/feed.blood) keeps the visibility buffer from its last picture. A tap on the walk uses that camera's projection. A tap through a missing wall in the cutaway uses the cutaway's projection. Both act on the same story.
5. **Share the pixel budget.** [Split view](https://github.com/voidfab/bloodmagic/blob/main/examples/dead_air_scene/src/split.blood) divides the interactive pixel budget equally between the cameras. The divider belongs to neither picture. While both views are visible, the director can shift focus without drawing a third exposure.
6. **Listen from the walker.** The [mixer](https://github.com/voidfab/bloodmagic/blob/main/examples/dead_air_scene/src/sound.blood) places the rain, ringing and room sounds relative to the walker. Turning the cutaway alone leaves the listening position alone.

## A camera inside a camera

The television is a third view into the set. A seven-second ring buffer keeps the last simulated positions on the street at 12 samples per second. A fixed camera can play those poses back in reverse. Watch for someone in the same coat.

The [channel](https://github.com/voidfab/bloodmagic/blob/main/examples/dead_air_scene/src/channel.blood) draws before adding the television face, so the glass never samples itself. It adds scan lines, stamps the transport state and replaces a 128-pixel tile with `Atlas.update`. That refreshes the smaller texture levels as well. Look closely at the other displays. Their traces come from the signal driving the music, including when the output is muted.

## Keep the beat through a camera change

An interior camera change can draw three views at once. The room dissolves into the walk while the small live view keeps playing. A slow frame can outlast a block of audio.

When you enable sound, the shared browser loader tries to start an AudioWorklet. A second instance of the same Blood module runs just the [stereo mixer](https://github.com/voidfab/bloodmagic/blob/main/examples/dead_air_scene/src/sound.blood). It needs no copy of the house, textures or fonts. The [drawing side](https://github.com/voidfab/bloodmagic/blob/main/examples/dead_air_scene/src/listening.blood) sends a 64-byte message with the tape position, chapter, footsteps, doors and the room as heard from the walker.

Between messages the [speaker](https://github.com/voidfab/bloodmagic/blob/main/examples/dead_air_scene/src/speaker.blood) keeps playing at 48 kHz. It remembers the echo and the beat through a pause. Rewinding clears the delay lines in place. If the audio thread cannot start or stops, the browser switches to scheduled blocks from the same mixer. Native playback and offline export also use that mixer.

For a quick check, start the tour, turn on sound with **M** and switch cameras in the middle of the climb. Open and close the controls with **H**. The beat should pause with the controls and resume on the same phrase. Press **R** to return to the street.

## Make a different scene

Start with the [short rendering example](https://github.com/voidfab/bloodmagic/tree/main/libs/gpu/bm_diorama#readme). Give related surfaces a section bit and a stable part number. Keep one frame per camera. Animate in world coordinates between frames and keep the stage unchanged while drawing and picking. If an object should disappear from one camera only, change the camera mask.

From the repository root with Blood 0.0.26, run the window or record a frame.

```sh
blood run dead_air.main -- --walk --sound
blood run dead_air.main -- --split --tour --sound
blood run dead_air.main -- --quality fast --tour
blood run dead_air.main -- --tour --at 22.9 --size 1920 1080 --png /tmp/landing.png
```

The [player README](https://github.com/voidfab/bloodmagic/tree/main/examples/dead_air#readme) covers stereo recording, MP4 export, flash checks and per-frame timing. The hosted module can be rebuilt with `blood run bm_wasm_build.main -- dead_air_surface`.
