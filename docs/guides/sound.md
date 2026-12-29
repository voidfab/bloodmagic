# Make a sound without hearing it

`bm_sound_cli` draws a sound so that a program, or a person with the speakers off, can judge it and change it. This guide is the way of working. Run the tool without arguments for its commands, and `recipe` for the edits a recipe can hold.

## Say what is wanted

Write the target down before making anything. For each part give the start and end, the pitch range, the level against the loudest part, and whether it rises, falls, holds or strikes. Give the silences too: when, at what pitches, and how quiet. If there is a recording to match, the recording is the target.

## Set up for quick rounds

- Keep every number in one text file: pitch, level and time as points on a line, such as `loud 0.42:-18 0.49:-24`. The program that makes the sound reads that file.
- Build once. After that a round is a change to the text file and one run.
- Keep each round in its own folder: the numbers, the sound and the pictures.

## Each round

1. Make the sound and run `look`. With a recording, run `compare` as well.
2. Look at the whole, then at the busiest part with `--time` and `--pitch`. Draw the same part of the target at the same `--white`, so that equal light means equal level.
3. Name the largest miss.
4. Change what causes it, and write one line: what changed, and what in the picture or text led to it.
5. Stop when the largest miss is one that you would accept. Eight rounds is a fair limit.

The pictures serve best for things that move: a start, a tail, a glide, a slow pulsing. The printed numbers serve best for levels. The number of listed changes need not fall from round to round, so do not steer by it.

## What this does not tell you

- The picture does not say whether a sound is good. Let someone listen to the first, a middle and the last round, and keep their words with the round.
- Broad faults, such as too much around 200 Hz, look like the character of a piece. Use `against` with five or more references of the same kind.
- Look at each reference before using it. `against` prints what each one measures to be, but a wrong file of the same kind goes unnoticed.
