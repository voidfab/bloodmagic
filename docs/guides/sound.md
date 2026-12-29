# Make a sound without hearing it

`bm_sound_cli` draws a sound so that a program, or a person with the speakers off, can judge it and change it. This guide is the way of working. Run the tool without arguments for its commands, and `recipe` for the edits a recipe can hold.

## Say what is wanted

Write the target down before making anything. For each part give the start and end, the pitch range, the level against the loudest part, and whether it rises, falls, holds or strikes. Give the silences too: when, at what pitches, and how quiet. If there is a recording to match, the recording is the target.

Write it as a file that the tool can check. `targets` prints what one can hold:

```
length 6
look it must not be taken for a horn
part call
  time 1.0-4.4
  pitch 60-4000
  level 0
  tone
  bends -4
part rain
  time 0-5.5
  pitch 1500-12000
  level -22
  noise
  scattered 12
silence 5.6-6
nothing else
```

If the end is meant to run into the beginning, add the line `loops`. Without it an open end is pointed out, and nothing is checked at the seam.

## Set up for quick rounds

`start FOLDER` makes a folder with a settings file that already plays and a target that it meets. Replace both. `settings` prints the layers a settings file can hold: voices, tones, noise, struck metal, bowed steel, drums, grains, and `played` for a patch of the Synth studio, written as the studio's own address. If you have a program of your own, `start FOLDER PROGRAM SOURCE` runs that instead, as `PROGRAM SETTINGS.txt NEW.wav`, and refuses to run it when it is older than its source.

For metal that bends, give `bowed` a `grit`: real steel sticks and slips, and without that it sings. For anything far away, give its layers a `top`, which takes the high pitches off the sound and off what it sends into the room.

Build once. After that a round is a change to the text file and one run.

## Voices to use in code

For a sound made in Blood, `bm_synth_dsp` has these. Each adds to a left and a right buffer.

- Water: `Water.drop` and `Water.lap`, and `Bubble` and `Tap` for the parts.
- Wind and far rain: `Weather`, with `WeatherNow.wind()` and `WeatherNow.rain()` to begin from. It is noise between two pitches in slow gusts. Rain nearby also needs drops that can be told apart.
- Metal and drums: `Struck` and `Drum`.
- To build another: `Noise`, the same each time for a seed, and `Cut`, which parts it at a pitch.

## Each round

1. Run `round FOLDER 'what changed, and what in the picture led to it'`. It makes the sound into a folder of its own, draws it with the target on top, and compares it with the round before and with the best one.
2. Look at the picture, then at the busiest part with `look --time --pitch`. Draw the same part of two rounds at the same `--white`, so that equal light means equal level.
3. Read the largest miss and the lines that begin with `look at this`. Those are faults that no target asks about, such as a click, a thin line that pings, or power that small speakers do not play. They are places to look, not rules.
4. Change what causes it, and run the next round.
5. Stop when the largest miss is one that you would accept. Eight rounds is a fair limit.

A round becomes the best one only by `best FOLDER N 'WHO SAYS SO'`.

## Ask what it will be taken for

A sound can meet every number and still be heard as something else. `blind FILE.wav FOLDER` makes a folder that does not say what the sound is, with pictures, numbers and questions. Give it to a reader who has not seen the work, and nothing else. The reader writes `answer.txt`; `heard FILE.wav from FOLDER` keeps it beside the sound, and `heard FILE.wav user 'WORDS'` keeps what a listener said. For a natural sound, a struck instrument in the answer is a fail, even as the second guess.

Two mix-ups that came up in practice:

- Short scattered tones at clear pitches are taken for a mallet instrument.
- Dry ticks that grow in number were taken for applause. A steady hiss from the start, drops of different sizes and a rain that is all there within a second ended that. They were changed together, so which of them did it is not known.

`families OUT.png` draws nine known kinds of sound beside each other, as a key to the pictures.

## Reading it

The pictures serve best for things that move: a start, a tail, a glide, a slow pulsing. The printed numbers serve best for levels. The number of listed changes need not fall from round to round, so do not steer by it.

## What this does not tell you

- Met means that a number fits, not that it sounds right. What the target does not say is printed as not checked.
- The picture does not say whether a sound is good. Let someone listen to the first, a middle and the last round, and keep their words with the round.
- Broad faults, such as too much around 200 Hz, look like the character of a piece. Use `against` with five or more references of the same kind.
- Look at each reference before using it. `against` prints what each one measures to be, but a wrong file of the same kind goes unnoticed.
