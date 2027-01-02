# bm_surface_profile

Record the cost of a repeatable input sequence for a native Blood surface that implements `draw` and `pixels`.

```blood
let keys=["2","ArrowRight","1","t",""," ","Escape"]
let .Some(csv)=bm_surface_profile.replay<MyDesk>(mut desk,keys,4,30.0,60,
    .Some(std.perf.peak_rss_bytes)) else {return}
```

The app supplies the optional peak memory reader. Omit the last argument to leave the RSS column blank. Both `sample` and `replay` accept a reader and call it after timing each frame, even when the frame is idle. The library itself only requires `.Clock`.

Start with a freshly loaded surface. The first row has step zero and no input. Subsequent frames advance at the specified frequency independent of the wall clock. An empty string advances one frame, so an animation can be timed without generating a key. The optional tail counts idle frames after the repeated sequence. For pointer gestures, call `sample` directly with the same coordinates, density and event times on both hosts.

The elapsed time includes input dispatch and rendering into a surface's own buffer. It excludes loading, checksum calculation, display submission, browser compositing and CSV output. `allocated_bytes` is cumulative allocation during that interval. It does not report live memory. The peak resident set is process-wide and can include loading or prior frames. An unavailable RSS reading is blank. A WebAssembly memory buffer reports reserved linear memory visible to the module, a different quantity. Report them separately.

Use the recorded step and key to repeat the run through a compiled surface with the same assets, route, viewport, preferences and toolchain. Compare the painted flag and CRC32 before comparing the timings. Discard the warm-up explicitly and report idle draws separately. Frame checksums detect differences, they do not establish rendering quality. Use a fixed script of non-sensitive commands. Key labels are included in the CSV.
