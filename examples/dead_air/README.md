# Dead Air

Someone has put a tape on in the condemned house at 808 Lowe Avenue.
The front room has a camera pointed at the street. Watch the door as the
tape rewinds.

This is an original, short interactive horror story. It contains darkness,
moving lights, sudden sounds and an uncanny figure. It starts muted with
sound captions on. The first-person walk and the tabletop cutaway run at
the same time. Neither camera has a separate copy of the world.

[Play in a browser](https://voidfab.github.io/bloodmagic/web_dead_air/) · [Take the tour](https://voidfab.github.io/bloodmagic/web_dead_air/?tour=1) · [Watch both views](https://voidfab.github.io/bloodmagic/web_dead_air/?tour=1&layout=split) · [How the two cameras work](../../docs/guides/dead-air.md)

From the repository root with Blood 0.0.26, run

```sh
blood run dead_air.main
blood run dead_air.main -- --tour --sound
blood run dead_air.main -- --split --tour --sound
blood run dead_air.main -- --quiet --single --walk
blood run dead_air.main -- --quality fast
```

**V** switches cameras. Drag to look or orbit. Tap the floor, a device
or the lit strip of tape. **G** follows the next clue and stops at the
last decision. **T** starts a tour or gives you control of it. **M**
enables sound. **H** lists the controls. **N** reduces motion. A browser
request for reduced motion takes priority.

**L** toggles split view. Drag the cutaway to orbit and the walk to turn.
The orange stripe shows which camera takes keyboard zoom. **V** changes
that focus. Tap either camera label to expand it. **B** keeps just the
focused view. Both pictures accept taps on the floor and on objects.
On a tall display the walk sits below the house. Touch steering starts
at the lower left of the walk.

Use **Q** to cycle Balanced, Fast and Detail. The initial quality can be
set with `--quality balanced`, `--quality fast` or `--quality detail`. This
sets the pixel budgets of the two views. Captions and controls always
use the full canvas. The `--full` option and PNG and MP4 exports use the
full canvas for the main camera and the standard inset budget. Split
view divides the total interactive budget equally. A full-resolution
split export renders both pictures at the output pixel density.

## Record the guided story

These commands run the same story as the tour. They need the fonts in
`docs/fonts`. MP4 export also needs FFmpeg on PATH and a POSIX host with
`/usr/bin/mktemp`.

```sh
blood build --release dead_air.main -o /tmp/dead-air
/tmp/dead-air --tour --at 22.9 --png /tmp/landing.png --size 1920 1080
/tmp/dead-air --mp4 /tmp/side-a.mp4 --size 1920 1080
/tmp/dead-air --split --mp4 /tmp/both-views.mp4 --size 1920 1080
/tmp/dead-air --erase --mp4 /tmp/side-b.mp4 --size 1920 1080
/tmp/dead-air --wav /tmp/dead-air.wav
/tmp/dead-air --check-motion --full --size 1920 1080
/tmp/dead-air --profile --sound --size 1440 900 > /tmp/dead-air.csv
```

The default recording lasts 55 seconds at 30 fps. Set `--at` and
`--duration` for a shorter clip. The recorder checks the rendered frames
with `bm_flash_check` before publishing the MP4. A failed check leaves
the destination alone. Check the exported file again after any edit,
resize or transcode.

WAV and MP4 export pass the stereo mix through `bm_dynamics_master` to
leave headroom for AAC. The recorder trims the limiter delay and flushes
the tail to preserve timing. The live player uses the same instruments
and spatial mix without an extra output delay.

The profile measures drawing and stereo mixing in
nanoseconds. File I/O, CRC32 and display presentation are outside the
timers. Use `--help` for all options.

## Source

- [The set and performance](../dead_air_scene/src) contain the building, walker, controls, story, printed materials and synth.
- [The renderer](../../libs/gpu/bm_diorama) handles world geometry, shading and picking.
- [This player](src) hosts a native window and records frames and audio.
- [The WebAssembly entry](../../web/dead_air_surface) uses the same Blood surface with the shared page loader.
