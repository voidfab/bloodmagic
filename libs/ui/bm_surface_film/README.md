# bm_surface_film

Render the tour of a `bm_surface.Surface` to an H.264 MP4 with the same drawing and input logic as the window. Open an even-sized surface, start its tour and pass `record` the surface, destination, dimensions and a function that reads playback state.

The recorder advances a fixed clock, submits complete RGBA frames to `bm_export` and publishes atomically when the tour finishes. The defaults are 30 frames per second and a 60 second cutoff. The encoded file must fit in 256 MiB. This native helper requires FFmpeg, a POSIX temporary directory and the capabilities declared in the package. No microphone, display capture or live timer is involved. For timing measurements use `bm_surface_profile` instead.

[Fieldbook](../../../examples/fieldbook/src/film.blood) and [Viewpoints](../../../examples/viewpoints/src/film.blood) use the same recorder.
