# Overview of Foundry

`foundry.bin` holds what Audio Master shows of its piece: the pitch map, the outlines and the measured numbers. The page draws it at once and computes the sound behind it. It holds no sound.

Rebuild it after a change to the piece, the meters, the tone stage, the limiter or the settings the page opens with:

```sh
blood run --release bm_overview_data.main
```

A test in `web/audio_master` computes the piece and compares it with this file.
