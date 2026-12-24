// Common host for the multi-mode solvers. The WASM instance owns playback.
// UI and automation calls can both change the mode or resume the simulation.
const StudioWorkspace = (() => {
  // Preserve the solver's layout coordinates on compact screens, including
  // when an embedded studio changes width. Use the same scale for picking.
  function resize(stage, ctx) {
    const rect = stage.getBoundingClientRect();
    const width = rect.width || 720, height = rect.height || 450;
    const scale = Math.max(1, 720 / width, 420 / height);
    const W = Math.round(width * scale), H = Math.round(height * scale);
    const dpr = Math.max(1, Math.min(2, (window.devicePixelRatio || 1) / scale));
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { W, H, dpr };
  }

  function grid(ctx, W, H) {
    ctx.fillStyle = StudioUI.palette.bed;
    ctx.fillRect(0, 0, W, H);
    StudioUI.plotGrid(ctx, W, H, 44);
  }

  // These solvers ignore step_studio while paused. Run one tick and restore
  // the previous state synchronously, before the next animation frame.
  function step(wasm, playing, dt) {
    const setRunning = wasm.set_running || wasm.set_run;
    if (!playing) setRunning(1);
    try {
      wasm.step_studio(dt);
    } finally {
      if (!playing) setRunning(0);
    }
  }

  function start({ wasm, running, render, syncDom, beforeRender, reduceMotion, minStep = .004 }) {
    const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
    const sliders = [...document.querySelectorAll('input[type="range"]')];
    const mode = StudioUI.initialMode(tabs.length);
    const query = new URLSearchParams(location.search);
    for (const link of document.querySelectorAll("footer nav a")) {
      link.href = StudioUI.catalogURL(link.href, "PostIndustrial", query.get("reduced") === "1");
    }
    const setRunning = wasm.set_running || wasm.set_run;
    if (mode) wasm.set_mode(mode);
    let repaint = true, lastTime, lastHash, lastMode, wasRunning, nextUpdate = 0;
    const invalidate = () => { repaint = true; };

    function motion() {
      if (StudioUI.reduced) {
        setRunning(0);
        if (reduceMotion) reduceMotion();
      }
      invalidate();
    }

    tabs.forEach((tab, i) => {
      tab.addEventListener("keydown", event => {
        const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1 }[event.key];
        if (next == null) return;
        event.preventDefault();
        const target = tabs[(next + tabs.length) % tabs.length];
        target.focus();
        target.click();
      });
    });

    function update() {
      syncDom();
      for (const slider of sliders) {
        const min = Number(slider.min), max = Number(slider.max || 100);
        const fill = (slider.valueAsNumber - min) / (max - min);
        slider.style.setProperty("--fill", (100 * fill).toFixed(2) + "%");
      }
      const current = wasm.get_mode();
      if (current !== lastMode) {
        lastMode = current;
        tabs.forEach((tab, i) => {
          tab.tabIndex = current === i ? 0 : -1;
          tab.setAttribute("aria-selected", String(current === i));
        });
      }
    }

    function frame(time) {
      const playing = running();
      if (playing) {
        const dt = wasRunning ? Math.min(.04, Math.max(minStep, (time - lastTime) / 1000)) : 1 / 60;
        wasm.step_studio(dt);
      }
      // A paused host still accepts driver commands. Inspect its revision
      // without advancing the solver, replaying audio or redrawing every frame.
      const hash = playing ? undefined : wasm.get_hash();
      if (playing || wasRunning || repaint || hash !== lastHash || wasm.get_mode() !== lastMode) {
        if (beforeRender) beforeRender();
        render();
        if (repaint || !playing || playing !== wasRunning || time >= nextUpdate || wasm.get_mode() !== lastMode) {
          update();
          nextUpdate = time + 125;
        }
        repaint = false;
      }
      lastTime = time;
      wasRunning = playing;
      lastHash = hash;
      requestAnimationFrame(frame);
    }
    motion();
    window.addEventListener("studio-motion", motion);
    window.addEventListener("resize", invalidate);
    document.getElementById("btn-reset")?.addEventListener("click", motion);
    for (const type of ["input", "change", "click", "keydown", "pointerdown", "pointerup"]) {
      document.addEventListener(type, invalidate, true);
    }
    document.addEventListener("pointermove", e => { if (e.buttons) invalidate(); });
    update();
    requestAnimationFrame(frame);
  }

  return { start, resize, grid, step };
})();
