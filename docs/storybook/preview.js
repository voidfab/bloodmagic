// Interactive browser specimens for the component catalog. The "Live studio"
// tab runs the matching Blood WASM host with its own input and rendering loop.
const StoryPreview = (() => {
  let cleanup;
  const initial = [3.6, 64, 3.2];
  const signal = { values: [...initial], running: true, time: 1.32, mode: 0 };
  const controls = [
    { name: "Drive", min: -12, max: 12, step: 0.1, unit: "dB" },
    { name: "Stereo spread", min: 0, max: 100, step: 1, unit: "%" },
    { name: "Resonance", min: 0, max: 10, step: 0.1, unit: "Q" }
  ];

  function scope(stage, res) {
    const { tok, reduced } = res;
    stage.innerHTML = `
      <div class="instrument">
        <div class="signal-head">
          <div>
            <div class="channel">CH 03 &nbsp; / &nbsp; INPUT</div>
            <h2>Spatial beacon</h2>
          </div>
          <div class="modes" role="group" aria-label="Signal view">
            ${["Spectrum", "Spatial", "Trace"].map((name, i) =>
              `<button data-mode="${i}" aria-pressed="${signal.mode === i}">${name}</button>`).join("")}
          </div>
        </div>
        <div class="signal-plot"><canvas role="img" aria-label="Signal preview"></canvas></div>
        <div class="measurements">
          <span>48 kHz &nbsp; / &nbsp; 24 bit</span>
          <span class="meter"></span>
        </div>
        <div class="parameter-bank">
          ${controls.map(({ name, min, max, step, unit }, i) => `
            <label class="parameter">
              <span>${name}</span>
              <span class="reading"><output for="parameter-${i}"></output> ${unit}</span>
              <input type="range" aria-label="${name}" id="parameter-${i}" min="${min}" max="${max}" step="${step}" value="${signal.values[i]}">
            </label>
          `).join("")}
          <div class="transport">
            <button class="primary-btn" data-play></button>
            <button class="ghost-btn" data-reset>Reset</button>
          </div>
        </div>
      </div>`;

    const canvas = stage.querySelector("canvas");
    const ctx = canvas.getContext("2d");
    const playback = stage.querySelector("[data-play]");
    const meter = stage.querySelector(".meter");
    const inputs = [...stage.querySelectorAll(".parameter input")];
    const outputs = [...stage.querySelectorAll(".parameter output")];
    const modes = stage.querySelectorAll("[data-mode]");
    let width = 0, height = 0, raf = 0, last = 0;

    function values() {
      inputs.forEach((control, i) => {
        const value = Number(control.value);
        signal.values[i] = value;
        const text = (i === 0 && value > 0 ? "+" : "") + value.toFixed(i === 1 ? 0 : 1);
        outputs[i].textContent = text;
        control.setAttribute("aria-valuetext", text + " " + controls[i].unit);
        const portion = (value - control.min) / (control.max - control.min);
        control.style.setProperty("--portion", (portion * 100) + "%");
      });
      playback.textContent = reduced ? "Step" : signal.running ? "Hold" : "Run";
      playback.title = reduced ? "Advance one reading" : signal.running ? "Freeze the signal" : "Resume the signal";
      canvas.setAttribute("aria-label", `Spatial beacon, ${modes[signal.mode].textContent} view, ${signal.values[0]} dB drive`);
      draw();
    }

    function segment(x1, y1, x2, y2, color, alpha = 1) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // A deterministic synthetic spectrum. Each slice samples an earlier time
    // and masks the slice behind it, leaving the selected trace in signal ink.
    function draw() {
      if (width < 60 || height < 60) return;
      const { sin, cos, exp, PI } = Math;
      const l = 34, r = width - 25, top = 10, base = height - 28;
      const w = r - l, h = base - top;
      const [drive, spread, resonance] = signal.values;
      const gain = (drive + 30) / 35;
      const stereo = spread / 100;
      const a = signal.time * 0.55 + 0.58;
      const spatial = signal.mode === 1;
      const ticks = spatial ? ["L", "", "", "", "C", "", "", "", "R"]
        : signal.mode === 2 ? ["0", "1", "2", "3", "4", "5", "6", "7", "8 ms"]
        : ["20", "50", "100", "200", "500", "1k", "2k", "5k", "10k", "20k"];
      ctx.globalAlpha = 1;
      ctx.fillStyle = tok.bg;
      ctx.fillRect(0, 0, width, height);
      ctx.font = '400 10px "JetBrains Mono", monospace';
      ctx.textBaseline = "middle";
      for (let j = 0; j <= 6; j++) {
        const y = top + j * h / 6;
        segment(l, y, r, y, tok.border, 0.58);
        ctx.globalAlpha = 1;
        ctx.fillStyle = tok.muted;
        ctx.textAlign = "right";
        if (!spatial) ctx.fillText(String(signal.mode === 2 ? 3 - j : -12 * j), l - 8, y);
      }
      ticks.forEach((label, i) => {
        const x = l + w * (signal.mode === 0 ? Math.log10(parseFloat(label) * (label.endsWith("k") ? 1000 : 1) / 20) / 3 : i / (ticks.length - 1));
        segment(x, top, x, base, tok.border, 0.54);
        if (width > 455 || i === ticks.length - 1 || (!(i % 2) && i < ticks.length - 2)) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = tok.muted;
          ctx.textAlign = "center";
          ctx.fillText(label, x, base + 17);
        }
        for (let j = 0; j <= 6; j++) {
          const y = top + j * h / 6;
          segment(x - 2, y, x + 2, y, tok.borderStrong, 0.72);
          segment(x, y - 2, x, y + 2, tok.borderStrong, 0.72);
        }
      });
      const steps = Math.min(630, Math.ceil(w * 0.90));
      const layers = signal.mode === 2 ? 12 : 58;
      const chosen = Math.round(layers * (0.44 + 0.09 * sin(a)));
      let peak = base;
      for (let j = 0; j <= layers; j++) {
        const z = j / layers, t = a - z * 2.86;
        const low = 0.33 + 0.115 * cos(t * 0.87) * stereo + 0.018 * sin(t * 3.1);
        const mid = 0.63 + 0.066 * cos(t * 0.91 + 1.75);
        const high = 0.785 + 0.028 * sin(t * 2.5);
        const scale = 1 - (1 - z) * 0.175, offset = (1 - scale) * 0.81;
        const depth = base - h * (1 - z) * 0.46;
        const primary = j === chosen;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const q = i / steps, k = q * PI * 2;
          let x = l + w * (q * scale + offset), y;
          if (spatial) {
            const b = k * (3 + resonance * 0.12) + a;
            x = l + w * (0.5 + gain * (0.26 * (1 - 0.52 * z) * cos(k) * sin(b) * stereo + 0.12 * sin(2*k - a)));
            y = top + h * (0.5 + 0.38 * (1 - 0.52 * z) * sin(k) * cos(k * 3 + a + z));
          } else if (signal.mode === 2) {
            x = l + w * q;
            y = top + h * (0.5 + gain * (0.2 + 0.06 * sin(t)) * sin(q * 43 + t * (0.6 + stereo)) * sin(q * PI)
              + sin(q * 117 + t * 2) * 0.01 * resonance + 0.22 * (z - 0.5));
          } else {
            const band = exp(-(q-low)*(q-low)*(63 + resonance*22)) * (0.53 + 0.38 * cos(t*1.5 + 0.7))
              + exp(-(q-mid)*(q-mid)*(210 + resonance*8)) * (0.52 + 0.28 * sin(t+1.9))
              + exp(-(q-high)*(q-high)*450) * (0.17 + 0.085 * cos(t*3.14))
              + exp(-(q-0.17)*(q-0.17)*315) * 0.18;
            const noise = sin(q*54+t*4)*0.04 + sin(q*71-t*5)*0.029 + sin(q*117+t*1.8)*0.025
              + sin(q*243-t*4)*0.019 + sin(q*916+t*5)*0.006;
            const amplitude = (0.05 + 0.04 * cos(t*2+q*18) + 0.034 * sin(q*22+t*2.5)
              + band * (0.96 + noise * 1.3) + noise * 0.16) * sin(q*PI);
            y = Math.max(top + 4, depth - h * amplitude * gain * 0.74 * (0.78 + 0.22*z));
          }
          if (primary) peak = Math.min(peak, y);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.globalAlpha = primary ? 1 : spatial ? 0.24 : 0.22 + z * 0.63;
        ctx.strokeStyle = primary ? tok.accent : tok.text2;
        ctx.lineWidth = primary ? 2.3 : 1;
        ctx.stroke();
        if (signal.mode === 0) {
          ctx.lineTo(r, base);
          ctx.lineTo(l + offset * w, base);
          ctx.closePath();
          ctx.fillStyle = tok.bg;
          ctx.globalAlpha = 1;
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      meter.textContent = signal.mode === 0 ? "Peak  " + ((peak - top) / h * -72).toFixed(1) + " dB"
        : spatial ? "L / R     " + spread + "%" : "Window     8 ms";
    }

    function resize() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }
    function frame(now) {
      if (now - last >= 1000 / 30 - 1) {
        signal.time += Math.min(0.07, (now - last) * 0.001);
        last = now;
        draw();
      }
      raf = requestAnimationFrame(frame);
    }
    function run() {
      cancelAnimationFrame(raf);
      if (!reduced && signal.running) raf = requestAnimationFrame(frame);
    }
    inputs.forEach(input => input.addEventListener("input", values));
    modes.forEach((btn, i) => btn.addEventListener("click", () => {
      signal.mode = i;
      modes.forEach((b, n) => b.setAttribute("aria-pressed", String(n === i)));
      values();
    }));
    playback.onclick = () => {
      if (reduced) signal.time += 0.33;
      else signal.running = !signal.running;
      values();
      run();
    };
    stage.querySelector("[data-reset]").onclick = () => {
      inputs.forEach((control, i) => control.value = initial[i]);
      signal.time = 1.32;
      values();
    };
    const watcher = new ResizeObserver(resize);
    watcher.observe(canvas);
    resize();
    values();
    run();
    cleanup = () => { cancelAnimationFrame(raf); watcher.disconnect(); };
    return "Signal preview   /   Synthetic input";
  }

  // Fixed logical pixels keep the copied coordinates independent of viewport size.
  const desk = { layout: "Tile", positions: [], raised: [] };
  function arrange(name) {
    desk.layout = name;
    desk.positions = StoryDesktop.layouts[name].map(([x, y, z]) => ({ x, y, z }));
    desk.raised = [];
  }
  arrange("Tile");

  function workspaceSnippet(code) {
    const actions = { Tile: "tile", Cascade: "cascade", Spatial: "reset_spatial" };
    const lines = ["desktop." + actions[desk.layout] + "()"];
    desk.positions.forEach(({ x, y }, i) => {
      const [tx, ty] = StoryDesktop.layouts[desk.layout][i];
      const win = "desktop.windows[" + i + "u64]";
      if (x !== tx) lines.push(win + ".target_x = " + x.toFixed(1));
      if (y !== ty) lines.push(win + ".target_y = " + y.toFixed(1));
    });
    for (const i of desk.raised) lines.push("desktop.focus_window(" + i + "u64)");
    return code.replace("desktop.tile()", lines.join("\n"));
  }

  function workspace(stage, res, onChange) {
    const { width, height, w, h, layouts, minX, maxX, minY, maxY } = StoryDesktop;
    const samples = [
      ["Host load", "18.2", "%", "PROCESSOR", "accent"],
      ["Activity", "36", "edits", "LAST HOUR", "success"],
      ["Spectrum", "24", "kHz", "8 BANDS", "text-2"],
      ["Compositor", "2.34", "ms", "FRAME TIME", "warning"]
    ];
    const traces = [
      "M0 49 C28 50 32 37 60 39 S86 51 108 40 S127 12 158 21 S187 52 205 45 S226 27 256 31 S289 43 312 36 S343 12 362 10 S381 22 400 26",
      "M0 52 H23 V41 H48 V31 H91 V42 H115 V52 H175 V41 H192 V31 H233 V41 H252 V22 H270 V41 H287 V31 H323 V11 H363 V31 H400",
      "",
      "M0 37 L9 38 23 37 29 24 36 36 53 39 72 36 85 35 97 37 110 39 114 12 122 36 134 38 145 37 158 26 170 38 185 37 203 38 220 30 233 35 250 37 264 36 280 40 295 37 308 21 317 37 331 36 348 35 358 29 374 37 392 36 400 34"
    ];
    const bands = [29, 46, 63, 82, 59, 34, 48, 22];
    const plot = i => i === 2 ?
      `<span class="desk-bands">${bands.map(v => `<i style="--level:${v}%"></i>`).join("")}</span>` :
      `<svg viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true">
         <path d="${traces[i]} V60 H0 Z" opacity=".12" fill="currentColor"/>
         <path d="${traces[i]}" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
       </svg>`;
    stage.innerHTML = `
      <section class="specimen desk-sample">
        <header class="sample-head">
          <h2>Window layout</h2>
          <div class="modes" role="group" aria-label="Window layout">
            ${Object.keys(layouts).map(k => `<button data-layout="${k}">${k}</button>`).join("")}
          </div>
        </header>
        <div class="desk">
          ${samples.map(([name, val, unit, label, color], i) => `
            <button class="desk-window" style="width:${100*w/width}%;height:${100*h/height}%;--trace:var(--${color})"
                aria-label="${name}, ${val} ${unit}, move with arrow keys">
              <strong>${name}<small>0${i+1}</small></strong>
              <span class="desk-readout"><span>${val}<em>${unit}</em></span><small>${label}</small></span>
              <span class="desk-trace">${plot(i)}</span>
            </button>`).join("")}
        </div>
        <div class="desk-controls">
          <span>Focus</span>
          <div role="group" aria-label="Focus window">
            ${samples.map(([name], i) => `<button data-raise="${i}" aria-label="Focus ${name}">0${i+1}</button>`).join("")}
          </div>
          <span class="desk-pos"></span>
        </div>
      </section>`;

    const area = stage.querySelector(".desk");
    const windows = [...area.children];
    const focus = [...stage.querySelectorAll("[data-raise]")];
    const modes = [...stage.querySelectorAll("[data-layout]")];
    const steps = desk.positions.map(p => ({ x: StudioUI.damped(p.x), y: StudioUI.damped(p.y) }));
    let raf = 0, last = 0, drag;
    function draw(ms, snap = false) {
      const dt = Math.max(0, (ms - last) / 1000);
      last = ms;
      let moving = false;
      windows.forEach((win, i) => {
        const p = desk.positions[i];
        const direct = snap || res.reduced || (drag?.index === i && drag.moved);
        const x = steps[i].x(p.x, dt, direct), y = steps[i].y(p.y, dt, direct);
        win.style.transform = `translate(${100*x/w}%, ${100*y/h}%)`;
        if (x !== p.x || y !== p.y) moving = true;
      });
      raf = moving ? requestAnimationFrame(draw) : 0;
    }
    function refresh(snap = false) {
      let moved = false;
      windows.forEach((win, i) => {
        const { x, y, z } = desk.positions[i];
        const [tx, ty] = layouts[desk.layout][i];
        if (x !== tx || y !== ty) moved = true;
        const active = z === windows.length - 1;
        win.style.zIndex = z;
        win.setAttribute("aria-pressed", active);
        focus[i].setAttribute("aria-pressed", active);
        if (active) stage.querySelector(".desk-pos").textContent = "X " + x + "   Y " + y;
      });
      for (const btn of modes) btn.setAttribute("aria-pressed", !moved && btn.dataset.layout === desk.layout);
      cancelAnimationFrame(raf);
      const now = performance.now();
      if (!raf) last = now;
      draw(now, snap);
      onChange();
    }
    function raise(i) {
      const panel = desk.positions[i];
      if (panel.z === windows.length - 1) return;
      for (const p of desk.positions) if (p.z > panel.z) p.z--;
      panel.z = windows.length - 1;
      desk.raised = desk.raised.filter(j => i !== j).concat(i);
      refresh();
    }
    function move(i, x, y) {
      const panel = desk.positions[i];
      panel.x = Math.max(minX, Math.min(Math.round(x), maxX));
      panel.y = Math.max(minY, Math.min(Math.round(y), maxY));
      refresh();
    }
    modes.forEach(btn => btn.onclick = () => { arrange(btn.dataset.layout); refresh(); });
    windows.forEach((win, i) => {
      focus[i].onclick = win.onclick = () => raise(i);
      win.onfocus = () => { if (win.matches(":focus-visible")) raise(i); };
      win.onpointerdown = e => {
        if (e.button || !e.isPrimary) return;
        const box = win.getBoundingClientRect();
        win.setPointerCapture(e.pointerId);
        drag = { index: i, moved: false, dx: e.clientX - box.left, dy: e.clientY - box.top };
        raise(i);
      };
      win.onpointermove = e => {
        if (!win.hasPointerCapture(e.pointerId) || drag?.index !== i) return;
        drag.moved = true;
        const box = area.getBoundingClientRect();
        move(i, (e.clientX - drag.dx - box.left) * width / box.width,
          (e.clientY - drag.dy - box.top) * height / box.height);
      };
      win.onlostpointercapture = () => { drag = undefined; };
      win.onkeydown = e => {
        const delta = { ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
        if (!delta) return;
        e.preventDefault();
        raise(i);
        const step = e.shiftKey ? 1 : 12;
        move(i, desk.positions[i].x + delta[0]*step, desk.positions[i].y + delta[1]*step);
      };
    });
    cleanup = () => cancelAnimationFrame(raf);
    refresh(true);
    return "Sample data   /   Drag a window or use the arrow keys";
  }

  function routing(stage, res) {
    const nodes = [
      { name: "Audio input", input: "", output: "Audio", x: 3, y: 34, level: 78 },
      { name: "FFT analyzer", input: "Audio", output: "Bass", x: 37, y: 16, level: 64 },
      { name: "Signal probe", input: "Bass", output: "", x: 71, y: 48, level: 42 }
    ];
    stage.innerHTML = `
      <section class="specimen">
        <header class="sample-head"><h2>Signal flow</h2><button class="ghost-btn">Fit all</button></header>
        <div class="graph-surface">
          <svg width="100%" height="100%" aria-hidden="true"></svg>
          ${nodes.map((n, i) => `
            <button class="graph-node" style="left:${n.x}%;top:${n.y}%;--type:var(--${["success", "warning", "accent"][i]})"
              aria-label="${n.name}, move with arrow keys" aria-pressed="false">
              <strong>${n.name}</strong>
              <span class="connections">
                <span>${n.input}</span><span>${n.output}</span>
              </span>
              <span class="graph-meter" style="--level:${n.level}%"></span>
            </button>`).join("")}
        </div>
        <label class="node-level">
          <span></span><input type="range" min="0" max="100" aria-label="Node level"><output></output>
        </label>
      </section>`;
    const graph = stage.querySelector(".graph-surface");
    const wires = graph.querySelector("svg");
    const blocks = [...graph.querySelectorAll("button")];
    const slider = stage.querySelector("input");
    const output = stage.querySelector("output");
    let selected = 0;
    function select(i) {
      selected = i;
      blocks.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
      stage.querySelector(".node-level span").textContent = nodes[i].name;
      slider.value = nodes[i].level;
      output.textContent = nodes[i].level + "%";
      slider.setAttribute("aria-label", nodes[i].name + " level");
    }
    function connect() {
      const w = graph.clientWidth;
      const h = graph.clientHeight;
      if (!w || !h) return;
      wires.innerHTML = blocks.slice(1).map((to, i) => {
        const from = blocks[i];
        const x1 = from.offsetLeft + from.offsetWidth, y1 = from.offsetTop + from.offsetHeight * 0.51;
        const x2 = to.offsetLeft, y2 = to.offsetTop + to.offsetHeight * 0.51;
        const bend = Math.max(Math.abs(x2 - x1) * 0.48, 34);
        const path = `M${x1} ${y1} C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`;
        const motion = res.reduced ? "" : `<circle r="2.3" fill="var(--text)"><animateMotion path="${path}" dur="${2 + i * 0.5}s" repeatCount="indefinite"/></circle>`;
        return `<path d="${path}" stroke="var(--${i ? "warning" : "success"})" stroke-width="1.5" fill="none" opacity=".8"/>${motion}`;
      }).join("");
    }
    function move(block, x, y) {
      const w = graph.clientWidth, h = graph.clientHeight;
      block.style.left = 100 * Math.max(5, Math.min(w - block.offsetWidth - 5, x)) / w + "%";
      block.style.top = 100 * Math.max(5, Math.min(h - block.offsetHeight - 5, y)) / h + "%";
      connect();
    }
    blocks.forEach((block, i) => {
      let dx, dy;
      block.onclick = () => select(i);
      block.onpointerdown = event => {
        if (event.button || !event.isPrimary) return;
        block.setPointerCapture(event.pointerId);
        select(i);
        dx = event.clientX - block.offsetLeft;
        dy = event.clientY - block.offsetTop;
      };
      block.onpointermove = event => {
        if (block.hasPointerCapture(event.pointerId)) move(block, event.clientX - dx, event.clientY - dy);
      };
      block.onkeydown = event => {
        const step = { ArrowDown: [0, 6], ArrowUp: [0, -6], ArrowLeft: [-6, 0], ArrowRight: [6, 0] }[event.key];
        if (!step) return;
        event.preventDefault();
        select(i);
        move(block, block.offsetLeft + step[0], block.offsetTop + step[1]);
      };
    });
    slider.oninput = () => {
      nodes[selected].level = Number(slider.value);
      blocks[selected].querySelector(".graph-meter").style.setProperty("--level", slider.value + "%");
      output.textContent = slider.value + "%";
    };
    stage.querySelector("header button").onclick = () => {
      blocks.forEach((b, i) => { b.style.left = nodes[i].x + "%"; b.style.top = nodes[i].y + "%"; });
      connect();
    };
    const observer = new ResizeObserver(connect);
    observer.observe(graph);
    cleanup = () => observer.disconnect();
    select(1);
    connect();
    return "Drag a node or use arrow keys to move it";
  }

  function parameters(stage, story) {
    stage.innerHTML = `
      <section class="specimen">
        <header class="sample-head"><h2>Output routing</h2><span class="channel">CH 03</span></header>
        <div class="editor-sheet">
          <form class="patch-form">
            <h2>Spatial beacon</h2>
            <label>Patch name<input name="patch" value="Spatial beacon" maxlength="32" required pattern=".*\\S.*"></label>
            <label>Destination<select name="destination">
              <option>Stereo master</option><option>Monitor bus</option><option>Auxiliary</option>
            </select></label>
            <label class="toggle-label"><input type="checkbox" name="lock" checked> Spatial lock</label>
            <div class="form-actions"><button type="reset" class="ghost-btn">Reset</button>
              <button class="primary-btn">${story.name === "bm_overlay" ? "Review patch" : "Apply patch"}</button></div>
          </form>
          <dialog class="patch-dialog">
            <h2>Review patch</h2><p></p>
            <form method="dialog" class="form-actions">
              <button class="ghost-btn" value="cancel">Cancel</button>
              <button class="primary-btn" value="apply">Apply</button>
            </form>
          </dialog>
        </div>
        <div class="sample-result" role="status"></div>
      </section>`;
    const form = stage.querySelector(".patch-form");
    const dialog = stage.querySelector("dialog");
    const result = stage.querySelector(".sample-result");
    const label = () => form.elements.patch.value.trim() + "   /   " + form.elements.destination.value;
    function apply() {
      form.querySelector("h2").textContent = form.elements.patch.value.trim();
      result.textContent = label() + (form.elements.lock.checked ? "   /   Locked" : "   /   Unlocked");
      result.getAnimations().forEach(animation => animation.cancel());
      if (!StudioUI.reduced) result.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 165, easing: "ease-out" });
    }
    form.onsubmit = event => {
      event.preventDefault();
      if (story.name === "bm_overlay") {
        dialog.querySelector("p").textContent = label();
        dialog.returnValue = "cancel";
        dialog.showModal();
      } else apply();
    };
    dialog.onclose = () => { if (dialog.returnValue === "apply") apply(); };
    form.onreset = () => queueMicrotask(apply);
    apply();
    return "Local preview   /   Patch controls";
  }

  function tokenTable(stage, res, contrastRatio) {
    let ascending = false;
    const colors = [
      ["Primary", "text"], ["Secondary", "text2"], ["Muted", "muted"],
      ["Signal", "accent"], ["Success", "success"], ["Warning", "warning"], ["Danger", "danger"]
    ].map(([name, key]) => ({ name, hex: res.tok[key], ratio: contrastRatio(res.tok[key], res.tok.bg) }));
    stage.innerHTML = `
      <section class="specimen">
        <header class="sample-head"><h2>Color inspector</h2><input type="search" aria-label="Filter tokens" placeholder="Filter tokens"></header>
        <table class="token-table">
          <thead><tr><th>Token</th><th>Value</th><th><button>Contrast</button></th></tr></thead>
          <tbody></tbody>
        </table>
        <div class="sample-result" role="status"></div>
      </section>`;
    const input = stage.querySelector("input");
    const button = stage.querySelector("button");
    const render = () => {
      const query = input.value.toLowerCase();
      const rows = colors.filter(row => row.name.toLowerCase().includes(query) || row.hex.includes(query));
      rows.sort((a, b) => (a.ratio - b.ratio) * (ascending ? 1 : -1));
      button.textContent = "Contrast " + (ascending ? "↑" : "↓");
      button.parentElement.setAttribute("aria-sort", ascending ? "ascending" : "descending");
      stage.querySelector("tbody").innerHTML = rows.map(row => `
        <tr>
          <td><i style="background:${row.hex}"></i>${row.name}</td><td>${row.hex}</td>
          <td><span style="--ratio:${row.ratio / 21 * 100}%"></span>${row.ratio.toFixed(2)}:1</td>
        </tr>`).join("");
      stage.querySelector(".sample-result").textContent = rows.length + " / " + colors.length + " tokens";
    };
    input.oninput = render;
    button.onclick = () => { ascending = !ascending; render(); };
    render();
    return "Contrast against canvas   /   Sort by ratio";
  }

  // This sheet comes from materials_vfx_studio --export-icons. Keep the
  // selected glyph while the user compares themes or edge profiles.
  let sheet;
  const glyph = { name: "Globe", size: 24, weight: 2 };
  const strokes = {
    square: ["Square", 'stroke-linecap="square" stroke-linejoin="miter" stroke-miterlimit="2.5"'],
    chamfered: ["Chamfered", 'stroke-linecap="butt" stroke-linejoin="bevel"'],
    rounded: ["Rounded", 'stroke-linecap="round" stroke-linejoin="round"']
  };

  function iconSnippet() {
    return `let style = bm_icon_pack.SvgStyle.default()
style.edges = .${strokes[StudioUI.edges][0]}
style.size = ${glyph.size}u32
style.stroke_width = ${glyph.weight.toFixed(2)}
let svg = bm_icon_pack.emit_icon_svg(.${glyph.name}, style)`;
  }

  async function readIcons() {
    const response = await fetch("./icons.svg");
    if (!response.ok) throw Error(response.statusText);
    const doc = new DOMParser().parseFromString(await response.text(), "image/svg+xml");
    const paths = new Map();
    for (const symbol of doc.querySelectorAll("symbol")) {
      const name = symbol.id.replace(/^icon-/, "");
      const d = symbol.querySelector("path")?.getAttribute("d");
      if (/^[A-Za-z0-9]+$/.test(name) && d && /^[MLHVCSQTZ0-9,. +\-]+$/i.test(d)) paths.set(name, d);
    }
    if (!paths.has(glyph.name)) throw Error("Missing icon");
    return paths;
  }

  function iconLibrary(stage, copyText, onChange) {
    const [profile, attrs] = strokes[StudioUI.edges];
    stage.innerHTML = `
      <section class="specimen icon-library">
        <header class="sample-head">
          <h2>Icon library</h2>
          <span class="channel">${profile.toUpperCase()} &nbsp; / &nbsp; <span data-dim></span></span>
        </header>
        <div class="icon-bench">
          <div class="glyphs" role="group" aria-label="Select icon">Loading icons…</div>
          <div class="glyph-detail" hidden>
            <h2 aria-live="polite"></h2>
            <div class="glyph-zoom" aria-hidden="true"></div>
            <div class="modes" role="group" aria-label="SVG size in pixels">
              ${[16, 24, 32, 48].map(n => `<button data-px="${n}" aria-pressed="${n === glyph.size}">${n}px</button>`).join("")}
            </div>
            <label class="parameter">
              <span>Stroke</span><output for="glyph-weight"></output>
              <input id="glyph-weight" type="range" min="1" max="2.5" step=".25" value="${glyph.weight}">
            </label>
            <div class="glyph-actions"><button class="primary-btn">Copy SVG</button><a class="ghost-btn" download>Save SVG</a></div>
          </div>
        </div>
      </section>`;
    const grid = stage.querySelector(".glyphs");
    const detail = stage.querySelector(".glyph-detail");
    const input = detail.querySelector("input");
    const save = detail.querySelector("a");
    const sizes = detail.querySelectorAll("[data-px]");
    const displayName = name => name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^Cpu$/, "CPU");
    cleanup = () => grid.remove();
    sheet ??= readIcons();
    sheet.then(paths => {
      if (!stage.contains(grid)) return;
      const render = (name, size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${glyph.weight.toFixed(3)}" ${attrs}><path d="${paths.get(name)}"/></svg>`;
      const buttons = [];
      function select(name) {
        glyph.name = name;
        buttons.forEach(b => {
          const active = b.dataset.glyph === name;
          b.setAttribute("aria-pressed", String(active));
          b.tabIndex = active ? 0 : -1;
        });
        detail.querySelector("h2").textContent = displayName(name);
        detail.querySelector(".glyph-zoom").innerHTML = render(name, 144);
        stage.querySelector("[data-dim]").textContent = glyph.size + " PX";
        sizes.forEach(b => {
          b.setAttribute("aria-pressed", String(Number(b.dataset.px) === glyph.size));
          b.innerHTML = render(name, b.dataset.px) + b.dataset.px + "px";
        });
        save.download = name + "-" + glyph.size + ".svg";
        save.href = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(render(name, glyph.size) + "\n");
        onChange();
      }
      grid.replaceChildren();
      for (const name of paths.keys()) {
        const b = document.createElement("button");
        b.dataset.glyph = name;
        b.title = displayName(name);
        b.setAttribute("aria-label", b.title);
        b.onclick = () => select(name);
        buttons.push(b);
        grid.append(b);
      }
      grid.onkeydown = e => {
        const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
        const index = buttons.indexOf(e.target);
        const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols, Home: -index, End: buttons.length - 1 - index };
        if (!Object.hasOwn(delta, e.key)) return;
        e.preventDefault();
        const next = buttons[index + delta[e.key]];
        if (next) { next.focus(); select(next.dataset.glyph); }
      };
      sizes.forEach(b => b.onclick = () => { glyph.size = Number(b.dataset.px); select(glyph.name); });
      detail.querySelector(".primary-btn").onclick = () => copyText(render(glyph.name, glyph.size) + "\n");
      input.oninput = () => {
        glyph.weight = Number(input.value);
        input.style.setProperty("--portion", (glyph.weight - 1) / 1.5 * 100 + "%");
        detail.querySelector("output").textContent = glyph.weight.toFixed(2);
        buttons.forEach(b => b.innerHTML = render(b.dataset.glyph, 24));
        select(glyph.name);
      };
      detail.hidden = false;
      input.oninput();
    }, () => {
      sheet = null;
      if (stage.contains(grid)) grid.textContent = "Couldn’t load icons.svg. Serve the docs folder over HTTP and reopen this preview.";
    });
    return "SVG paths   /   Use arrow keys to browse";
  }

  const response = { layer: "Surface", rate: 28, target: 76 };

  function responseSnippet(code) {
    return code.replace("target = 76.0", "target = " + response.target.toFixed(1))
      .replace("rate = 28.0", "rate = " + response.rate.toFixed(1))
      .replace("style, .Surface)", "style, ." + response.layer + ")");
  }

  function responsePanel(stage, res, onChange) {
    const layers = ["Surface", "Raised", "Inset"];
    stage.innerHTML = `
      <section class="specimen response">
        <header class="sample-head">
          <h2>Step response</h2>
          <div class="modes" aria-label="Panel layer" role="group">
            ${layers.map(l => `<button data-layer="${l}">${l}</button>`).join("")}
          </div>
        </header>
        <div class="housing">
          <div class="plate">
            <div class="plate-label"><h2>Output level</h2><span class="channel"></span></div>
            <div class="response-plot">
              <div class="scope-grid">
                <svg viewBox="0 0 500 100" preserveAspectRatio="none" role="img" aria-label="Step response over 500 milliseconds">
                  <path class="target"></path>
                  <path class="trace"></path>
                </svg>
                <div class="probe"></div>
              </div>
              <div class="level-axis" aria-hidden="true"><span>100</span><span>75</span><span>50</span><span>25</span><span>0</span></div>
              <div class="time-axis" aria-hidden="true"><span>0</span><span>100</span><span>200</span><span>300</span><span>400</span><span>500 ms</span></div>
            </div>
            <div class="plate-label channel"><span class="level"></span><span class="settled"></span></div>
          </div>
        </div>
        <div class="step-inputs">
          <label class="parameter">
            <span>Target</span>
            <span class="reading"><output for="step-target"></output> %</span>
            <input id="step-target" type="range" min="0" max="100" data-key="target" value="${response.target}">
          </label>
          <label class="parameter">
            <span>Response rate</span>
            <span class="reading"><output for="step-rate"></output> rad/s</span>
            <input id="step-rate" type="range" min="14" max="50" data-key="rate" value="${response.rate}">
          </label>
          <div class="transport">
            <button class="primary-btn" data-replay>Replay step</button>
            <button class="ghost-btn" data-reset>Reset</button>
          </div>
        </div>
      </section>`;
    const find = selector => stage.querySelector(selector);
    const tabs = stage.querySelectorAll("[data-layer]");
    const inputs = stage.querySelectorAll(".step-inputs input");
    const plate = find(".plate");
    const probe = find(".probe");
    const trace = find(".trace");
    const replay = find("[data-replay]");
    const level = find(".level");
    let raf;

    // Unit step from rest, the closed form used by bm_theme.damped_step.
    function position(ms) {
      const t = response.rate * ms / 1000;
      return response.target * (res.reduced ? 1 : 1 - (1 + t) * Math.exp(-t));
    }

    function sample(ms) {
      const y = position(ms);
      probe.style.left = ms / 5 + "%";
      probe.style.top = 100 - y + "%";
      trace.style.clipPath = "inset(0 " + (100 - ms / 5) + "% 0 0)";
      level.textContent = "Output  " + y.toFixed(1) + "%";
    }

    function play() {
      cancelAnimationFrame(raf);
      if (res.reduced || !response.target) { sample(500); return; }
      const start = performance.now();
      function frame(now) {
        const ms = Math.max(0, Math.min(now - start, 500));
        sample(ms);
        if (ms < 500) raf = requestAnimationFrame(frame);
      }
      frame(start);
    }

    function refresh() {
      cancelAnimationFrame(raf);
      plate.dataset.panel = response.layer;
      onChange();
      tabs.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.layer === response.layer)));
      inputs.forEach(input => {
        input.value = response[input.dataset.key];
        input.style.setProperty("--portion", (input.value - input.min) / (input.max - input.min) * 100 + "%");
        input.parentElement.querySelector("output").textContent = input.value;
      });
      const path = Array.from({length: 251}, (_, i) => (i ? "L" : "M") + i * 2 + " " + (100 - position(i * 2)).toFixed(4));
      trace.setAttribute("d", path.join(" "));
      find(".target").setAttribute("d", "M0 100 V" + (100 - response.target) + " H500");
      find(".plate-label .channel").textContent = res.reduced ? "INSTANT" : "CRITICAL DAMPING";
      // (1 + t) exp(-t) = 0.01 at t = 6.63835…
      const ms = res.reduced || response.target === 0 ? 0 : Math.round(6638.352 / response.rate);
      find(".settled").textContent = "99% in " + ms + " ms";
      replay.disabled = res.reduced || response.target === 0;
      sample(500);
    }

    inputs.forEach(input => {
      input.oninput = () => { response[input.dataset.key] = Number(input.value); refresh(); };
      input.onchange = play;
    });
    tabs.forEach(b => b.onclick = () => { response.layer = b.dataset.layer; refresh(); });
    replay.onclick = play;
    find("[data-reset]").onclick = () => {
      Object.assign(response, {layer: "Surface", rate: 28, target: 76});
      refresh();
    };
    cleanup = () => cancelAnimationFrame(raf);
    refresh();
    return "Step from rest   /   500 ms";
  }

  const typefaces = [
    { role: "Heading", name: "IBM Plex Sans Condensed", weight: "SemiBold", slot: "PanelHeading", sample: "Spatial beacon", px: 48 },
    { role: "Controls", name: "Inter", weight: "Medium", slot: "SansMedium", sample: "Output level", px: 36 },
    { role: "Data", name: "JetBrains Mono", weight: "Regular", slot: "MonoRegular", sample: "48.0 kHz / 24 bit", px: 31 }
  ];
  const type = { role: 0, edited: null, size: null, px: 48 };
  function labelText() {
    const value = type.edited || typefaces[type.role].sample;
    return type.role === 0 ? value.toUpperCase() : value;
  }

  function typeSnippet(code) {
    const face = typefaces[type.role];
    const asset = face.name.replaceAll(" ", "") + "-" + face.weight + ".ttf";
    // In Blood a doubled dollar sign prevents string interpolation.
    const label = JSON.stringify(labelText()).replaceAll("$", () => "$$");
    return code.replace("IBMPlexSansCondensed-SemiBold.ttf", asset)
      .replace(".PanelHeading,", "." + face.slot + ",")
      .replace("    text.load_panel_heading()?\n", type.role ? "" : "    text.load_panel_heading()?\n")
      .replace("ShapeOptions.prose(", type.role === 2 ? "ShapeOptions.code(" : "ShapeOptions.prose(")
      .replace("let px = 48.0", "let px = " + type.px.toFixed(1))
      .replace('"SPATIAL BEACON"', () => label);
  }

  function typography(stage, onChange) {
    stage.innerHTML = `
      <section class="specimen typography">
        <header class="sample-head">
          <h2>Type specimen</h2>
          <button class="ghost-btn" data-reset>Reset</button>
        </header>
        <div class="type-roles" role="group" aria-label="Font role">
          ${typefaces.map((f, i) => `
            <button data-face="${i}">
              <span>${f.role}</span>
              <b>${["SIGNAL 03", "Input level", "−6.0 dB"][i]}</b>
            </button>`).join("")}
        </div>
        <div class="type-drawing">
          <div class="type-caption"><strong></strong><span class="mono-dim"></span></div>
          <div class="type-scroll" role="region" aria-label="Type preview" tabindex="0">
            <div class="type-measure"><span></span><i></i></div>
          </div>
          <div class="measurements"><span></span><span></span></div>
        </div>
        <div class="type-controls">
          <label>Sample text<input type="text" maxlength="72" spellcheck="false"></label>
          <label><span>Size <output></output></span>
            <input type="range" min="12" max="72" step="1" aria-label="Type size in pixels">
          </label>
          <button data-fit class="ghost-btn">Fit</button>
        </div>
      </section>`;
    const buttons = [...stage.querySelectorAll("[data-face]")];
    const field = stage.querySelector("input[type=text]");
    const range = stage.querySelector("input[type=range]");
    const scroll = stage.querySelector(".type-scroll");
    const span = scroll.querySelector("span");
    const readouts = stage.querySelectorAll(".measurements span");
    function update() {
      const f = typefaces[type.role];
      buttons.forEach((button, i) => button.setAttribute("aria-pressed", type.role === i));
      span.parentElement.dataset.face = type.role;
      field.placeholder = f.sample;
      span.textContent = labelText();
      stage.querySelector(".type-caption strong").textContent = f.name + " " + f.weight;
      stage.querySelector(".type-caption span").textContent = "." + f.slot;
      const limit = scroll.clientWidth - 36;
      const desired = type.size || f.px;
      span.style.fontSize = desired + "px";
      const width = () => span.getBoundingClientRect().width;
      type.px = type.size || Math.max(12, Math.min(desired, Math.floor(desired * limit / Math.max(1, width()))));
      span.style.fontSize = type.px + "px";
      range.value = type.px;
      stage.querySelector("output").textContent = type.px + " px";
      readouts[0].textContent = "Width " + width().toFixed(1) + " px";
      readouts[1].textContent = width() > limit ? "Scroll to inspect" : "Browser layout";
      onChange();
    }
    buttons.forEach((button, i) => button.onclick = () => {
      type.role = i;
      scroll.scrollLeft = 0;
      update();
    });
    field.value = type.edited || "";
    field.oninput = () => {
      type.edited = field.value.replace(/[\x00-\x1f\x7f]/g, " ");
      update();
    };
    range.oninput = () => { type.size = Number(range.value); update(); };
    stage.querySelector("[data-fit]").onclick = () => {
      type.size = 72;
      update();
      type.size = Math.max(12, Math.min(72, Math.floor(72 * (scroll.clientWidth - 36) / span.getBoundingClientRect().width)));
      update();
    };
    stage.querySelector("[data-reset]").onclick = () => {
      field.value = "";
      type.edited = type.size = null;
      update();
    };
    const observer = new ResizeObserver(update);
    observer.observe(scroll);
    document.fonts.ready.then(() => { if (span.isConnected) update(); });
    cleanup = () => observer.disconnect();
    update();
    return "Compare the same text in all three roles";
  }

  function source(stage, story, open, copyText) {
    stage.innerHTML = `
      <section class="specimen">
        <header class="sample-head">
          <h2>Blood example</h2>
          <button class="ghost-btn" data-size>Zoom +</button>
        </header>
        <div class="sample-split">
          <aside><span class="channel">MODULE</span><strong></strong><span class="channel">CATEGORY</span><span></span></aside>
          <div class="source-pane"><div class="source-file">Snippet</div><pre></pre></div>
        </div>
        <div class="source-actions">
          <label>Inspector width <input aria-label="Inspector width" type="range" min="18" max="46" value="28"></label>
          <button class="ghost-btn" data-copy>Copy</button>
          ${story.studio ? '<button class="primary-btn" data-open>Run in Storybook</button>' : ""}
        </div>
      </section>`;
    const split = stage.querySelector(".sample-split");
    split.querySelector("strong").textContent = story.name;
    split.querySelector("aside span:last-child").textContent = story.cat;
    const pre = split.querySelector("pre");
    story.code.split("\n").forEach((line, i) => {
      const row = document.createElement("div");
      const number = document.createElement("span");
      number.textContent = String(i + 1);
      number.setAttribute("aria-hidden", "true");
      row.append(number);
      line.split(/(\b(?:let|pub|fn|provide|mut|move|true|false|return|if|else|struct|match)\b|"(?:\\.|[^"\\])*"|\/\/.*)/g).forEach((part, j) => {
        if (!part) return;
        if (!(j % 2)) { row.append(part); return; }
        const token = document.createElement("span");
        token.className = part.startsWith('"') ? "literal" : part.startsWith("//") ? "comment" : "keyword";
        token.textContent = part;
        row.append(token);
      });
      pre.append(row);
    });
    const zoom = stage.querySelector("[data-size]");
    zoom.onclick = () => { zoom.textContent = pre.classList.toggle("zoomed") ? "Zoom −" : "Zoom +"; };
    const slider = stage.querySelector("input");
    slider.oninput = () => split.style.setProperty("--split", slider.value + "%");
    stage.querySelector("[data-copy]").onclick = () => copyText(story.code);
    if (story.studio) stage.querySelector("[data-open]").onclick = open;
    return "Code preview   /   Blood snippet";
  }

  function signalsSample(stage,{tok}) {
    stage.innerHTML=`
      <div class="instrument">
        <div class="signal-head">
          <div><div class="channel">USGS 14242580 &nbsp; / &nbsp; DISCHARGE</div><h2>Toutle River</h2></div>
          <a class="ghost-btn" data-live href="../web_signals_studio/?mode=1" target="_blank" rel="noopener">Open channels ↗</a>
        </div>
        <div class="signal-plot"><canvas role="img" aria-label="USGS discharge from 3 to 10 December 2023"></canvas></div>
        <div class="measurements"><span>DEC 2023</span><span class="meter">Preparing…</span></div>
        <div class="parameter-bank">
          <label class="parameter" style="grid-column:span 3">Time at Tower Road
            <span class="reading"><output for="signal-time"></output> UTC</span>
            <input type="range" id="signal-time" aria-label="Time at Tower Road" min="0" max="672" step="1" value="281">
          </label>
          <div class="transport"><button class="ghost-btn" data-high>Peak</button><button class="ghost-btn" data-ray>Scan time</button></div>
        </div>
      </div>`;
    const canvas=stage.querySelector("canvas"), ctx=canvas.getContext("2d");
    const meter=stage.querySelector(".meter"), link=stage.querySelector("[data-live]");
    const slider=stage.querySelector("input"), output=stage.querySelector("output");
    let disposed=false, draw;
    function paint(){
      const w=canvas.clientWidth,h=canvas.clientHeight,i=slider.valueAsNumber;
      if (!draw || !w || !h) return;
      const dpr=Math.min(devicePixelRatio||1,3), scale=dpr*Math.min(w/404,h/180);
      canvas.width=Math.round(w*dpr);
      canvas.height=Math.round(h*dpr);
      ctx.setTransform(scale,0,0,scale,canvas.width/2-200*scale,canvas.height/2-87*scale);
      const {reading,value,stamp}=draw(ctx,tok,i);
      slider.style.setProperty("--portion",100*i/slider.max+"%");
      slider.setAttribute("aria-valuetext",reading);
      canvas.setAttribute("aria-label",reading+", discharge "+value);
      output.value=reading.slice(0,-4).replace("  /  ","  ");
      meter.textContent=value;
      link.href="../web_signals_studio/?mode=1&time="+stamp;
    }
    const observer=new ResizeObserver(paint);
    observer.observe(canvas);
    slider.oninput=paint;
    cleanup=()=>{disposed=true;observer.disconnect()};
    Promise.all([import("../previews.js"),import("../web_signals_studio/data/discharge.js")])
      .then(([mod,{flow,firstUTC,stepMs}])=>{
        if (disposed) return;
        draw=mod.signalsDrawing;
        slider.max=flow.length-1;
        stage.querySelector("[data-high]").onclick=()=>{slider.value=flow.indexOf(Math.max(...flow));paint()};
        stage.querySelector("[data-ray]").onclick=()=>{slider.value=Math.round((Date.UTC(2023,11,5,22,13)-firstUTC)/stepMs);paint()};
        paint();
      }).catch(()=>{meter.textContent="Observations unavailable"});
    return "Recorded flow   /   15-minute observations";
  }

  function historySample(stage, {tok}) {
    const parameters = [["Earlier", 1, 26, 1, "/ 27"], ["Later", 2, 27, 27, "/ 27"], ["Probe", 0, 960, 360, "m"]];
    stage.innerHTML = `
      <div class="instrument">
        <div class="signal-head">
          <div><div class="channel">USGS &nbsp; / &nbsp; LAVA DOME</div><h2>St. Helens</h2></div>
          <a class="ghost-btn" data-live href="../web_history_studio/" target="_blank" rel="noopener">Open section ↗</a>
        </div>
        <div class="signal-plot"><canvas role="img" aria-label="St. Helens elevation section"></canvas></div>
        <div class="measurements"><span>10 m / NAVD88</span><span class="meter">Preparing…</span></div>
        <div class="parameter-bank">
          ${parameters.map(([label,min,max,value,unit],i) => `
            <label class="parameter">${label}
              <span class="reading"><output for="history-${i}">${value}</output> ${unit}</span>
              <input type="range" id="history-${i}" aria-label="${label}" min="${min}" max="${max}" step="${i===2?10:1}" value="${value}">
            </label>`).join("")}
          <div class="transport"><button class="ghost-btn" data-reset>Reset</button></div>
        </div>
      </div>`;
    const canvas=stage.querySelector("canvas"), ctx=canvas.getContext("2d");
    const meter=stage.querySelector(".meter"), link=stage.querySelector("[data-live]");
    const inputs=[...stage.querySelectorAll("input")], outputs=stage.querySelectorAll("output");
    let disposed=false, frames, draw;
    function paint() {
      inputs[0].max=inputs[1].valueAsNumber-1;
      inputs[1].min=inputs[0].valueAsNumber+1;
      const [ia,ib,east]=inputs.map((el,i)=>{
        outputs[i].value=el.value;
        const span=el.max-el.min;
        el.style.setProperty("--portion", (span ? 100*(el.valueAsNumber-el.min)/span : 0)+"%");
        return el.valueAsNumber;
      });
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if (!draw || !w || !h) return;
      const dpr=Math.min(devicePixelRatio||1,3), scale=dpr*Math.min(w/404,h/180);
      canvas.width=Math.round(w*dpr);
      canvas.height=Math.round(h*dpr);
      ctx.setTransform(scale,0,0,scale,canvas.width/2-200*scale,canvas.height/2-87*scale);
      const delta=draw(ctx,tok,ia-1,ib-1,east/10), a=frames[ia-1], b=frames[ib-1];
      const min=b.first-a.last, max=b.last-a.first;
      const duration=min+(max===min?"":"–"+max)+(max===1?" day":" days");
      meter.textContent=duration+"  /  "+delta;
      link.href="../web_history_studio/?mode=0&a="+a.date+"&b="+b.date+"&x="+east/2+"&y=264";
      inputs[0].setAttribute("aria-valuetext",a.date);
      inputs[1].setAttribute("aria-valuetext",b.date);
      canvas.setAttribute("aria-label", "Height change "+a.date+" to "+b.date+" at "+east+" metres east. "+meter.textContent);
    }
    const observer=new ResizeObserver(paint);
    observer.observe(canvas);
    inputs.forEach(el=>el.oninput=paint);
    stage.querySelector("[data-reset]").onclick=()=>{
      inputs[0].max=26; inputs[1].min=2;
      inputs.forEach((el,i)=>el.value=parameters[i][3]);
      paint();
    };
    cleanup=()=>{ disposed=true; observer.disconnect(); };
    Promise.all([import("../previews.js"),import("../web_history_studio/data/section.js"),import("../web_history_studio/change.js")])
      .then(async ([mod,{section},time])=>{
        if (disposed) return;
        const clock=await time.timeline();
        try {
          if (disposed) return;
          frames=time.chronological(section,clock);
          draw=mod.historyDrawing;
          paint();
        } finally { clock.dispose(); }
      }).catch(()=>{ meter.textContent="Section unavailable"; });
    return "Survey section   /   Blood WASM calendar";
  }

  function lightSample(stage, res, open, initial, setLaunch) {
    let disposed = false, release;
    stage.innerHTML = '<div class="no-example" role="status">Preparing controls…</div>';
    cleanup = () => { disposed = true; release?.(); };
    import("./light-sample.js").then(async m => {
      if (disposed) return;
      release = m.mount(stage, res, open, initial, setLaunch);
    }).catch(() => {
      if (!disposed) stage.textContent = "The controls couldn’t load. See the API reference for the native example.";
    });
    return "Light controls   /   Blood WASM";
  }

  function schematicSample(stage, {tok}, open, initial, setLaunch) {
    const fields = [["Aperture",4,40,24,"mm"],["Angle",-80,80,44,"°"],["Separate",0,100,47,"%"]];
    stage.innerHTML = `
      <div class="instrument">
        <div class="signal-head">
          <div><div class="channel">03 &nbsp; / &nbsp; OPTICS</div><h2>Iris No. 12</h2></div>
          <button class="ghost-btn" data-live>Live studio</button>
        </div>
        <div class="signal-plot"><canvas role="img" aria-label="Twelve-blade optical iris"></canvas></div>
        <div class="measurements"><span>12 BLADES</span><span class="meter" role="status">Preparing…</span></div>
        <div class="parameter-bank">
          ${fields.map(([label,min,max,value,unit],i) => `
            <label class="parameter">${label}
              <span class="reading"><output for="iris-${i}">${value}</output> ${unit}</span>
              <input type="range" id="iris-${i}" aria-label="${label}" min="${min}" max="${max}" value="${value}">
            </label>`).join("")}
          <div class="transport"><button class="ghost-btn" data-reset>Reset</button></div>
        </div>
      </div>`;
    const canvas = stage.querySelector("canvas"), meter = stage.querySelector(".meter");
    const inputs = [...stage.querySelectorAll("input")], readings = stage.querySelectorAll("output");
    if (initial) {
      inputs[0].value = Math.round(4+4.5*initial.time);
      inputs[1].value = initial.az;
      inputs[2].value = Math.round(initial.spread*100);
    }
    let drawing, disposed = false, frame;
    function update() {
      const [diameter,angle,spread] = inputs.map(b => b.valueAsNumber);
      setLaunch({time:(diameter-4)/4.5,az:angle,el:19,spread:spread/100,style:"xray",part:3});
      for (const [i,input] of inputs.entries()) {
        readings[i].value = input.value;
        input.style.setProperty("--portion",100*(input.valueAsNumber-input.min)/(input.max-input.min)+"%");
      }
      if (!drawing || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const [mm,az,pct] = inputs.map(b => b.valueAsNumber);
        drawing.paint(mm,az,pct/100);
        meter.textContent = "Ø "+mm+" mm  /  "+pct+"% apart";
        canvas.setAttribute("aria-label","Iris open to "+mm+" mm at "+az+" degrees and "+pct+" percent separation");
      });
    }
    const observer = new ResizeObserver(update);
    observer.observe(canvas);
    inputs.forEach(b => b.oninput = update);
    stage.querySelector("[data-live]").onclick = open;
    stage.querySelector("[data-reset]").onclick = () => {
      inputs.forEach((b,i) => b.value = fields[i][3]);
      update();
    };
    cleanup = () => {
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(frame);
      drawing?.dispose();
    };
    import("../web_schematic_studio/sample.js").then(m => m.irisSample(canvas,tok))
      .then(sample => {
        if (disposed) return sample.dispose();
        drawing = sample;
        update();
      }).catch(() => { meter.textContent = "Drawing unavailable"; });
    return "Iris mechanism   /   Blood WASM";
  }

  function strataSample(stage, {tok}, open) {
    const parameters = [["Orbit", -65, 65, -34, "°"], ["Elevation", 12, 76, 31, "°"], ["Section", 0, 640, 190, "m"]];
    stage.innerHTML = `
      <div class="instrument">
        <div class="signal-head">
          <div><div class="channel">01 &nbsp; / &nbsp; RELIEF</div><h2>Blackpine</h2></div>
          <button class="ghost-btn" data-live>Live studio</button>
        </div>
        <div class="signal-plot"><canvas role="img" aria-label="Blackpine relief drawing"></canvas></div>
        <div class="measurements"><span>640 m &nbsp; / &nbsp; 129 × 129</span><span class="meter">Preparing…</span></div>
        <div class="parameter-bank">
          ${parameters.map(([label,min,max,value,unit],i) => `
            <label class="parameter">${label}
              <span class="reading"><output for="terrain-${i}">${value}</output> ${unit}</span>
              <input type="range" id="terrain-${i}" aria-label="${label}" min="${min}" max="${max}" step="${i===2?5:1}" value="${value}">
            </label>`).join("")}
          <div class="transport"><button class="ghost-btn" data-reset>Reset</button></div>
        </div>
      </div>`;
    const canvas = stage.querySelector("canvas"), ctx = canvas.getContext("2d");
    const meter = stage.querySelector(".meter");
    const inputs = [...stage.querySelectorAll("input")];
    const outputs = stage.querySelectorAll("output");
    let draw, kernel, field, disposed = false;
    function paint() {
      const [yaw, pitch, south] = inputs.map((input, i) => {
        outputs[i].value = input.value;
        input.style.setProperty("--portion", 100 * (input.valueAsNumber - input.min)/(input.max-input.min) + "%");
        return input.valueAsNumber;
      });
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!kernel || !w || !h) return;
      const dpr = Math.min(devicePixelRatio || 1, 3);
      canvas.width = Math.round(w*dpr);
      canvas.height = Math.round(h*dpr);
      const scale = dpr * Math.min(w/386, h/176);
      ctx.setTransform(scale,0,0,scale,canvas.width/2-200*scale,canvas.height/2-87*scale);
      draw(ctx, tok, kernel.camera(yaw*Math.PI/180, pitch*Math.PI/180), field, south/640);
      const row = south/5;
      const high = Math.max(...field.subarray(129*row, 129*(row+1)));
      meter.textContent = "Section high  " + (high*640).toFixed(1) + " m";
      canvas.setAttribute("aria-label", "Blackpine relief at " + south + " metres south. " + meter.textContent);
    }
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    inputs.forEach(input => input.oninput = paint);
    stage.querySelector("[data-live]").onclick = open;
    stage.querySelector("[data-reset]").onclick = () => {
      inputs.forEach((input, i) => input.value = parameters[i][3]);
      paint();
    };
    cleanup = () => { disposed = true; observer.disconnect(); kernel?.dispose(); };
    Promise.all([import("../previews.js"), import("../web_strata_studio/kernel.js").then(m => m.strata())])
      .then(([mod, instance]) => {
        if (disposed) return instance.dispose();
        draw = mod.reliefDrawing;
        kernel = instance;
        field = kernel.ridge(431,129);
        paint();
      }).catch(() => { meter.textContent = "Drawing unavailable"; });
    return "Relief drawing   /   Blood WASM";
  }

  function unmount() {
    if (cleanup) cleanup();
    cleanup = undefined;
  }

  function renderer(story) {
    switch (story.name) {
      case "bm_map_signals": return signalsSample;
      case "bm_map_time": return historySample;
      case "bm_light_controls": return lightSample;
      case "bm_schematic": return schematicSample;
      case "bm_strata": return strataSample;
      case "bm_font": case "bm_text_gpu": case "bm_text_shaper": return typography;
      case "bm_wm": case "bm_glass": case "bm_multiwindow": return workspace;
      case "bm_ui_draw": case "bm_anim": return responsePanel;
      case "bm_icon_pack": return iconLibrary;
      case "bm_theme": case "bm_chrome": case "bm_charts": case "bm_plot":
      case "bm_signals": case "bm_timeline": case "bm_synth_dsp":
      case "bm_canvas": case "bm_studio":
      case "bm_magic_instruments": case "bm_motion_script":
        return scope;
      case "bm_patchbay": case "bm_nodegraph": case "bm_agent_canvas": case "bm_render_graph":
        return routing;
      case "bm_forms": case "bm_overlay": case "bm_toast_sheet": case "bm_ime_input":
        return parameters;
      case "bm_table": case "bm_data_inspector": case "bm_grid_sheet": case "bm_a11y":
      case "bm_devtools": case "bm_tokens": case "bm_query": case "bm_verify":
        return tokenTable;
      default:
        return story.code?.trim() ? source : null;
    }
  }

  function label(story) {
    const draw = renderer(story);
    return !draw ? "Overview" : draw === source ? "Code preview" : "Design preview";
  }

  function mount(stage, story, res, { open, copyText, contrastRatio, onChange, initial, setLaunch }) {
    unmount();
    const draw = renderer(story);
    switch (draw) {
      case lightSample:
      case schematicSample: return draw(stage, res, open, initial, setLaunch);
      case strataSample: return draw(stage, res, open);
      case typography: return draw(stage, onChange);
      case workspace: case responsePanel: return draw(stage, res, onChange);
      case iconLibrary: return draw(stage, copyText, onChange);
      case parameters: return draw(stage, story);
      case tokenTable: return draw(stage, res, contrastRatio);
      case source: return draw(stage, story, open, copyText);
      case null: {
        const info = document.createElement("p");
        info.className = "no-example";
        info.textContent = "No example is published for this component. See the API reference for its public declarations.";
        stage.append(info);
        return "Component overview";
      }
      default: return draw(stage, res);
    }
  }
  return { mount, label, unmount, iconSnippet, responseSnippet, workspaceSnippet, typeSnippet };
})();
