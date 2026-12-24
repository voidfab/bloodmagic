// Read once before loading a studio. Embedders may override geometry and
// request less motion. An OS preference for reduced motion always wins.
const StudioUI = (() => {
  const root = document.documentElement;
  const query = new URLSearchParams(location.search);
  const shape = query.get("edges");
  root.dataset.edges = ["square", "chamfered", "rounded"].includes(shape) ? shape : "square";
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  function updateMotion() {
    root.dataset.reducedMotion = String(preference.matches || query.get("reduced") === "1");
    window.dispatchEvent(new Event("studio-motion"));
  }
  preference.addEventListener("change", updateMotion);
  updateMotion();

  const tokens = getComputedStyle(root);
  const palette = Object.fromEntries([
    "bed", "face", "raised", "rule", "edge", "ink", "secondary", "muted",
    "inverse", "focus", "signal", "ok", "warn", "fault", "info"
  ].map(key => [key, tokens.getPropertyValue("--bm-" + key).trim()]));

  // Used by the editors that also paint to a canvas. Keep all color values
  // resolved so they can be used with Canvas2D and GPU uniform buffers.
  const chrome = {
    bg: palette.bed, chrome: palette.face, chromeHi: palette.raised,
    border: palette.rule, borderHi: palette.edge, text: palette.ink,
    muted: palette.muted, dim: palette.muted, accent: palette.signal,
    emerald: palette.ok, amber: palette.warn, crimson: palette.fault, drain: palette.muted
  };
  // Preserve explicit selections when moving between the two catalogs.
  // OS motion settings are evaluated again on the destination page.
  function catalogURL(path, preset, reduced) {
    const url = new URL(path, location.href);
    if (preset !== "PostIndustrial") url.searchParams.set("theme", preset);
    if (StudioUI.edges !== "square") url.searchParams.set("edges", StudioUI.edges);
    if (reduced) url.searchParams.set("reduced", "1");
    return url.href;
  }

  // Shared studio links open a specific tab without changing the default launch.
  function initialMode(count) {
    const value = query.get("mode");
    return /^[0-9]+$/.test(value) && Number(value) < count ? Number(value) : 0;
  }

  function rgb(hex) {
    return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  }

  // Both colors are sRGB triples in [0, 1].
  function contrast(a, b) {
    function luminance(color) {
      const [r, g, blue] = color.map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
    }
    const l = luminance(a), r = luminance(b);
    return (Math.max(l, r) + 0.05) / (Math.min(l, r) + 0.05);
  }

  function loadFonts() {
    return Promise.all([
      document.fonts.load('500 13px Inter'),
      document.fonts.load('600 16px "IBM Plex Sans Condensed"'),
      document.fonts.load('400 11px "JetBrains Mono"')
    ]).catch(() => {}); // A missing font still permits the system fallbacks.
  }

  // Closed-form critical damping. Preserve velocity toward a new target
  // within the no-overshoot bound used by bm_theme.damped_step.
  function damped(initial) {
    let value = initial, velocity = 0;
    return (target, dt, snap = false) => {
      if (value === undefined || snap || root.dataset.reducedMotion === "true") {
        velocity = 0;
        value = target;
      } else if (dt > 0) {
        const rate = 28;
        const delta = value - target;
        const limit = -rate * delta;
        const v = velocity * limit <= 0 ? 0 : Math.abs(velocity) > Math.abs(limit) ? limit : velocity;
        const impulse = (v + rate * delta) * dt;
        const decay = Math.exp(-rate * dt);
        value = target + (delta + impulse) * decay;
        velocity = (v - rate * impulse) * decay;
        if (Math.abs(value - target) < .0001) {
          velocity = 0;
          value = target;
        }
      }
      return value;
    };
  }

  // Single-canvas solvers can sleep between inputs. While paused, one input
  // or step advances one fixed tick. Resizing only repaints the last result.
  function simulation(stage, play, step, draw) {
    let paused = false, next = 0, advance = false;
    function requestTick() {
      advance = true;
      repaint();
    }
    function repaint() {
      if (!next) next = requestAnimationFrame(frame);
    }
    function frame(ts) {
      next = 0;
      draw(ts, paused, advance);
      advance = false;
      if (!paused) requestTick();
    }
    function pause(value) {
      paused = value;
      play.textContent = paused ? "Play" : "Pause";
      if (paused) {
        advance = false;
        repaint();
      } else {
        requestTick();
      }
    }
    play.addEventListener("click", () => pause(!paused));
    step.addEventListener("click", () => { pause(true); requestTick(); });
    window.addEventListener("studio-motion", () => { if (StudioUI.reduced) pause(true); });
    window.addEventListener("resize", repaint);
    document.addEventListener("input", e => {
      if (e.target.hasAttribute("data-repaint")) repaint();
      else if (!e.target.matches('input[type="text"]')) requestTick();
    });
    document.addEventListener("click", e => {
      const button = e.target.closest("button");
      if (button && button !== play && button !== step) {
        if (button.hasAttribute("data-repaint")) repaint();
        else requestTick();
      }
    });
    for (const type of ["wheel", "pointerdown", "pointerup", "pointercancel"]) {
      stage.addEventListener(type, e => { if (!e.defaultPrevented) requestTick(); }, {passive:true});
    }
    stage.addEventListener("pointermove", e => { if (e.buttons && !e.defaultPrevented) requestTick(); });
    pause(StudioUI.reduced);
    requestTick();
    return requestTick;
  }

  // Align the center line and registration ticks on device pixels.
  function plotGrid(ctx, width, height, pitch) {
    const step = Math.max(12, Math.round(pitch));
    const x0 = Math.round(width / 2) % step, y0 = Math.round(height / 2) % step;
    ctx.fillStyle = palette.rule + "50";
    for (let x = x0; x < width; x += step) ctx.fillRect(x, 0, 1, height);
    for (let y = y0; y < height; y += step) ctx.fillRect(0, y, width, 1);
    ctx.fillStyle = palette.edge + "80";
    for (let x = x0; x < width; x += step) {
      for (let y = y0; y < height; y += step) {
        ctx.fillRect(x - 2, y, 5, 1);
        ctx.fillRect(x, y - 2, 1, 5);
      }
    }
  }

  // Canvas and WGSL use the same top-right / bottom-left cut as the native SDF.
  function panelPath(ctx, x, y, w, h, radius = 6) {
    const edges = root.dataset.edges;
    const r = Math.min(radius, w / 2, h / 2);
    if (edges === "rounded") {
      ctx.roundRect(x, y, w, h, r);
    } else if (edges === "chamfered") {
      ctx.moveTo(x, y);
      ctx.lineTo(x + w - r, y);
      ctx.lineTo(x + w, y + r);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.lineTo(x, y + h - r);
      ctx.closePath();
    } else {
      ctx.rect(x, y, w, h);
    }
  }

  return {
    palette, chrome, rgb, contrast, initialMode, catalogURL, loadFonts, panelPath, damped, simulation, plotGrid,
    get edges() { return root.dataset.edges; },
    get prefersReducedMotion() { return preference.matches; },
    get reduced() { return root.dataset.reducedMotion === "true"; }
  };
})();
