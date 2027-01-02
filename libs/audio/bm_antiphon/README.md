# bm_antiphon

A stereo instrument at 48 kHz. Create one `Chamber` per performance. Start a note with `strike`, then keep rendering through rests so the releases and reflections can decay. Output is planar floating point audio. For 128 stereo frames, the first 128 values are left and the next 128 are right.

```blood
let .Some(room)=bm_antiphon.Chamber.new() else {return false}
let bell=bm_antiphon.Note {kind:.Glass,hz:440.0,pan:-0.25,seconds:2.4}
if !room.strike(bell) {return false}
let block=[0.0f32;256]
return room.render(mut block)
```

`Bourdon`, `Choir` and `Wind` sustain for `seconds`. For `Glass` and `Pulse` that duration measures a 60 dB decay. `Wind` can glide to `end_hz`. Set `color` and `level` in 0 through 1, with positive level for a strike. Pan goes from −1 to +1. `Note.valid` checks the voice's pitch and duration limits. A strike can also fail when the available voices are busy.

Group up to 16 simultaneous attacks with `Chord.add`. `play` returns the number that started. `write` packs each attack into 56 bytes and `read` validates an entire packet before use. The caller supplies the enclosing frame length. Empty is a rest. Each chamber keeps its own tails and dynamics.

For exact timing, split a callback at the boundaries returned by [StepClock.take](../../ui/bm_motion_choreo/src/beat.blood). Start a chord on `onset` and render that run before asking for the next. Keep each run's two channels separate when copying into a larger planar buffer. [Vesper's player](../../../examples/vesper_scene/src/speaker.blood) uses the same instrument on a native callback and the browser's audio thread.
