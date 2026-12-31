# String, an experiment

A control with a short steel string along its lower edge. A finger pushes the string down where it touches. When the finger lifts, the string swings and rings.

This is kept for later. No page uses it, and its names may change.

## The idea
One thing says everything, to the eye and the ear:

| Moment | The string |
| --- | --- |
| Press | bends under the finger, a stopped pluck |
| It worked | swings and rings, 0.16 s |
| Work begins | rings a whole tone above its rest and is left there |
| It waits | hums on that same tone |
| It is done | comes to rest on its own tone, with the octave below |
| It failed | goes slack and rattles |

Where the finger lands shapes the swing, as on a real string: in the middle both halves are alike, near an end they are not.
`Ok` and `StepAt` have five pitches that go together in any order, so a sweep over a row of controls plays a little tune.

## What works
- `Pose.sag` and `Pose.line`: the movement. Five modes, the place of the pluck, a finger that is down, a slack string, and a still form for people who want less motion.
- `sound`: all events, each with its hit within 2 ms. They are computed, not recorded.
- `Hum` lasts 2 s and joins its own end without a step.
- `StringBank`: the same sounds as a bank of [`bm_ui_cues`](../../audio/bm_ui_cues/), played live. It answers every touch. A page takes it with `Teller.with<StringBank>()` and `Speaker.with<StringBank>(rate)`.

## What is not finished
- **The hum.** It is a steady tone. Over a minute it may well annoy. Ideas: let it fade after some ten seconds, or replace it with a finger that taps now and then. It also needs a fade of about 80 ms at the start and 60 ms at the end.
- **Fast pressing makes a melody.** Five pitches please in a sweep, and may not when someone presses one button ten times. Perhaps one control should keep one pitch.
- **Takes are too alike.** Two successes on the same pitch hardly differ. A real finger never plucks twice in the same place: let `Pose.at` shape the sound as well, which also ties it to what is seen.
- **Hardly heard.** The sounds were shaped by measurement, and one person has listened to them.
- **The bank is not all of it.** It has no hum: a wait is a finger that taps twice a second. Menus, dialogs, drawers and toasts borrow the press and the release.

## How to pick it up
1. Tie the sound to the place of the pluck. `pluck` in `sound.blood` has it fixed at 0.21 of the length.
2. Settle the hum and the pitches with someone who listens.
3. Give menus, dialogs, drawers and toasts sounds of their own in `bank.blood`.
4. Draw the string with `Pose.line`, about 1.8 px wide, 2.6 px while it is on.

`blood test bm_lab_string` runs the tests.
