const ICONS = [
  ["Search","M10.5 4.3a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4zM15.2 15.2 20 20"],
  ["Close","M5.5 5.5 18.5 18.5M18.5 5.5 5.5 18.5"],
  ["ChevronDown","M6 9.5 12 15.5 18 9.5"],
  ["ChevronRight","M9.5 6 15.5 12 9.5 18"],
  ["Folder","M3.5 6.5h6l2 2.5h9v9.5h-17z"],
  ["File","M6 3.5h8.5l4 4v13H6zM14 3.5V8h4.5"],
  ["Code","M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5M13.5 5.5l-3 13"],
  ["Play","M7 4.5 19 12 7 19.5z"],
  ["Pause","M6 5h4v14H6zM14 5h4v14h-4z"],
  ["Settings","M12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM12 2.5v2.8M12 18.7v2.8M2.5 12h2.8M18.7 12h2.8M5.2 5.2l2 2M16.8 16.8l2 2M18.8 5.2l-2 2M7.2 16.8l-2 2"],
  ["Layers","M12 4l8.5 4.5L12 13 3.5 8.5zM3.5 12.5 12 17l8.5-4.5M3.5 16 12 20.5 20.5 16"],
  ["Sliders","M4 6.5h16M4 12h16M4 17.5h16M9 4.5v4M15.5 10v4M10.5 15.5v4"],
  ["Lock","M5 10.5h14v9.5H5zM7.8 10.5V8a4.2 4.2 0 0 1 8.4 0v2.5M12 14.2v2.6"],
  ["Unlock","M5 10.5h14v9.5H5zM7.8 10.5V8a4.2 4.2 0 0 1 7.6-2.5"],
  ["Terminal","M3.5 5h17v14h-17zM7 9.5l3.2 2.7L7 14.9M11.8 15h5"],
  ["Check","M4.5 12.8 9.8 18 19.5 6.5"],
  ["Alert","M12 4 20.5 19h-17zM12 9.5V14M12 16.2v.8"],
  ["Plus","M12 5v14M5 12h14"],
  ["Minus","M5 12h14"],
  ["Trash","M4.5 7h15M9 7l.5-2.5h5L15 7M6.5 7l1 12.5h9l1-12.5M10.2 10.5l.2 5.7M13.8 10.5l-.2 5.7"],
  ["Copy","M8.5 8.5h11v11.5h-11zM5 15.5v-10h10"],
  ["Undo","M8 6 4 10l4 4M4.5 10h10a4.5 4.5 0 0 1 0 9H11"],
  ["Redo","M16 6l4 4-4 4M19.5 10h-10a4.5 4.5 0 0 0 0 9H13"],
  ["ZoomIn","M10.5 4.3a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4zM15.2 15.2 20 20M10.5 7.8v5.4M7.8 10.5h5.4"],
  ["ZoomOut","M10.5 4.3a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4zM15.2 15.2 20 20M7.8 10.5h5.4"],
  ["Sun","M12 7.8a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4zM12 2.2v2.4M12 19.4v2.4M2.2 12h2.4M19.4 12h2.4"],
  ["Moon","M18.5 14.5A7.5 7.5 0 0 1 9.6 3.7a8.2 8.2 0 1 0 9.6 12.3z"],
  ["GitBranch","M7 4.5a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM7 15.3a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM17.5 5.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM7 8.9v6.4M17.5 10.2c0 4.3-6 2.8-10.5 5.1"],
  ["Cpu","M6.5 6.5h11v11h-11zM9.8 9.8h4.4v4.4H9.8zM9 3.5v3M12 3.5v3M15 3.5v3M9 17.5v3M12 17.5v3M15 17.5v3M3.5 9h3M3.5 12h3M3.5 15h3M17.5 9h3M17.5 12h3M17.5 15h3"],
  ["Sparkles","M12 3.5Q12 10.5 19 12 12 13.5 12 20.5 12 13.5 5 12 12 10.5 12 3.5z"],
  ["Eye","M2.8 12Q12 3.5 21.2 12 12 20.5 2.8 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"],
  ["Grid","M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z"],
  ["Link","M10 14l4-4M8.5 9.5 6.2 11.8a3.4 3.4 0 0 0 4.8 4.8l2.5-2.5M9.5 8.5l2.3-2.3a3.4 3.4 0 0 1 4.8 4.8l-2.3 2.3"]
];

(async () => {
  const {palette} = StudioUI;
  await StudioUI.loadFonts();
  const res = await fetch("vector_studio.wasm");
  const bytes = await res.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const ex = instance.exports;
  ex.init_vector();
  document.getElementById("m-wasm").textContent = `${(bytes.byteLength / 1024).toFixed(2)} KB`;

  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d");
  let playing = !StudioUI.reduced;
  const viewW = canvas.width, viewH = canvas.height;
  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    canvas.height = Math.round(canvas.width * viewH / viewW);
    ctx.setTransform(canvas.width / viewW, 0, 0, canvas.height / viewH, 0, 0);
  };
  resize();
  new ResizeObserver(resize).observe(canvas);
  const iconGrid = document.getElementById("icon-grid");
  const iconScene = document.querySelector('[data-s="2"]');

  ICONS.forEach(([name, d], idx) => {
    const b = document.createElement("button");
    b.className = "icon-btn" + (idx === 9 ? " active" : "");
    b.setAttribute("aria-label", name);
    b.title = name;
    b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
    b.onclick = () => {
      if (!iconScene.classList.contains("active")) iconScene.click();
      ex.select_icon(idx);
      document.getElementById("v-icon").textContent = name;
      [...iconGrid.children].forEach((c, i) => c.classList.toggle("active", i === idx));
    };
    iconGrid.appendChild(b);
  });

  const bindGroup = (id, attr, fn) => {
    const el = document.getElementById(id);
    el.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      [...el.querySelectorAll("button")].forEach(x => x.classList.toggle("active", x === btn));
      fn(Number(btn.dataset[attr]));
    });
  };
  bindGroup("scene-btns", "s", (s) => ex.set_scene(s));
  bindGroup("join-btns", "j", (j) => ex.set_join(j));
  bindGroup("cap-btns", "c", (c) => ex.set_cap(c));

  document.getElementById("sl-sw").oninput = (e) => {
    document.getElementById("v-sw").textContent = e.target.value;
    ex.set_stroke_width(Number(e.target.value));
  };
  document.getElementById("sl-zoom").oninput = (e) => {
    const z = Number(e.target.value) / 100;
    document.getElementById("v-zoom").textContent = z.toFixed(1);
    ex.set_zoom(z);
  };
  document.getElementById("btn-wire").onclick = (e) => { e.target.classList.toggle("active"); ex.toggle_wireframe(); };
  document.getElementById("btn-refine").onclick = (e) => { e.target.classList.toggle("active"); ex.toggle_refine(); };
  document.getElementById("btn-theme").onclick = () => ex.toggle_theme();
  const play = document.getElementById("btn-play");
  function setPlaying(next) {
    playing = next;
    play.classList.toggle("active", next);
    play.setAttribute("aria-pressed", String(next));
  }
  setPlaying(playing);
  play.onclick = () => setPlaying(!playing);
  window.addEventListener("studio-motion", () => { if (StudioUI.reduced) setPlaying(false); });

  let previous = performance.now();
  function draw(now) {
    const dt = Math.min(.05, Math.max(0, (now - previous) / 1000));
    previous = now;
    if (playing) ex.step_vector(dt);
    const mem = ex.memory.buffer;
    const sp = ex.get_state_ptr();
    const hdr = new Uint32Array(mem, sp, 16);
    const hdrF = new Float32Array(mem, sp, 16);
    const wire = hdr[3] !== 0;
    const light = hdr[5] !== 0;
    const nVerts = hdr[7];
    const nTris = hdr[8];
    const zoom = hdrF[12];
    document.body.classList.toggle("light", light);
    document.getElementById("m-tris").textContent = nTris;
    document.getElementById("m-verts").textContent = nVerts;
    document.getElementById("m-dev").textContent = `${hdr[10]} ppm`;
    document.getElementById("m-icons").textContent = hdr[9];

    ctx.fillStyle = light ? "#f4f7fb" : palette.bed;
    ctx.fillRect(0, 0, viewW, viewH);

    // Drafting grid
    ctx.strokeStyle = light ? "rgba(15,40,80,0.08)" : palette.rule + "88";
    ctx.lineWidth = 1;
    for (let x = 0; x < viewW; x += 24) { ctx.beginPath(); ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, viewH); ctx.stroke(); }
    for (let y = 0; y < viewH; y += 24) { ctx.beginPath(); ctx.moveTo(0, y + .5); ctx.lineTo(viewW, y + .5); ctx.stroke(); }

    const verts = new Float32Array(mem, ex.get_verts_ptr(), nVerts * 2);
    const tris = new Uint32Array(mem, ex.get_tris_ptr(), nTris * 3);
    const paints = new Uint32Array(mem, ex.get_paints_ptr(), nTris);

    const steel = ctx.createLinearGradient(86, 72, 340, 356);
    steel.addColorStop(0, light ? "#535d65" : palette.ink);
    steel.addColorStop(.48, light ? "#899397" : palette.muted);
    steel.addColorStop(1, "#41494c");
    const oxide = ctx.createLinearGradient(432, 94, 566, 360);
    oxide.addColorStop(0, "#ffb182");
    oxide.addColorStop(.54, palette.signal);
    oxide.addColorStop(1, "#8d301a");
    const slate = ctx.createLinearGradient(420, 180, 760, 400);
    slate.addColorStop(0, "#46626a");
    slate.addColorStop(.6, palette.info);
    slate.addColorStop(1, light ? "#557582" : palette.secondary);
    const fills = [steel, oxide, slate];

    ctx.save();
    ctx.translate(viewW / 2, viewH / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-viewW / 2, -viewH / 2);
    for (let i = 0; i < nTris; i++) {
      const i0 = tris[i * 3] * 2;
      const i1 = tris[i * 3 + 1] * 2;
      const i2 = tris[i * 3 + 2] * 2;
      ctx.beginPath();
      ctx.moveTo(verts[i0], verts[i0 + 1]);
      ctx.lineTo(verts[i1], verts[i1 + 1]);
      ctx.lineTo(verts[i2], verts[i2 + 1]);
      ctx.closePath();
      ctx.fillStyle = fills[paints[i] % 3];
      ctx.fill();
      if (wire) {
        ctx.strokeStyle = light ? "rgba(20,33,61,0.38)" : palette.bed + "88";
        ctx.lineWidth = 0.8 / zoom;
        ctx.stroke();
      }
    }
    ctx.restore();
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();
