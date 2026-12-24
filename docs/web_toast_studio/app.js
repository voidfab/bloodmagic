(() => {
  const KIND_NAMES = ["Info", "Success", "Warning", "Error", "Progress"];
  const F_ID = 0, F_KIND = 1, F_PHASE = 2, F_DEDUPE_COUNT = 4, F_UNDO = 5;
  const F_PROG = 9, F_DUR = 10, F_REM = 11, F_X = 12, F_Y = 15, F_SC = 18, F_OP = 21;
  const S_EDGE = 0, S_FRAC = 4, S_BACKDROP = 7;
  const G_PLACEMENT = 1, G_REDUCED = 4, G_THEME = 5, G_DISMISSED = 8, G_COALESCED = 9;
  const G_CANCELLED = 10, G_LAST_UNDO = 11, G_LIVE = 12;

  const toastLayer = document.getElementById("toast-layer");
  const backdrop = document.getElementById("sheet-backdrop");
  const sheetEl = document.getElementById("sheet");
  const sheetHandle = document.getElementById("sheet-handle");
  const sheetReadout = document.getElementById("sheet-readout");
  const statusEl = document.getElementById("status");
  const domToasts = new Map();
  const labels = new Map();
  const tasks = new Map();

  let ex = null;
  let mem = null;
  let maxToasts = 16;
  let stride = 24;
  let lastT = performance.now();
  let undoSeq = 100;
  let themeId = 0;
  let reduced = 0;
  let taskSeq = 1;

  function viewU32(ptr, len) { return new Uint32Array(mem.buffer, ptr, len); }
  function viewF32(ptr, len) { return new Float32Array(mem.buffer, ptr, len); }

  function spawnToast(kind, label, dedupeKey, durMs, undoId) {
    const id = ex.push_toast(kind, dedupeKey, durMs, undoId);
    labels.set(id, label);
    return id;
  }

  function startTask() {
    const id = spawnToast(4, `Bundle export #${taskSeq++}`, 0, 0, 0);
    tasks.set(id, { progress: 0, active: true });
  }

  function makeToastEl(id) {
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `<div class="toast-head"><span class="toast-title"></span><button data-act="close" aria-label="Dismiss notification" style="padding:2px 6px;font-size:11px;">×</button></div><div class="toast-meta"></div><div class="bar"><div></div></div><div class="toast-actions"></div>`;
    let pointerId = null;
    let startX = 0;
    let lastX = 0;
    let lastMoveT = 0;
    let velX = 0;

    el.addEventListener("pointerenter", () => ex.set_toast_hovered(id, 1));
    el.addEventListener("pointerleave", () => ex.set_toast_hovered(id, 0));
    el.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      pointerId = e.pointerId;
      startX = e.clientX;
      lastX = e.clientX;
      lastMoveT = performance.now();
      velX = 0;
      el.setPointerCapture(pointerId);
      ex.begin_swipe(id);
    });
    el.addEventListener("pointermove", (e) => {
      if (pointerId !== e.pointerId) return;
      const now = performance.now();
      const dt = Math.max(0.008, (now - lastMoveT) * 0.001);
      velX = (e.clientX - lastX) / dt;
      lastX = e.clientX;
      lastMoveT = now;
      ex.drag_swipe(id, e.clientX - startX);
    });
    const finishSwipe = (e) => {
      if (pointerId !== e.pointerId) return;
      el.releasePointerCapture(pointerId);
      pointerId = null;
      ex.release_swipe(id, velX);
    };
    el.addEventListener("pointerup", finishSwipe);
    el.addEventListener("pointercancel", finishSwipe);
    el.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === "close") ex.dismiss_toast(id);
      else if (act === "undo") ex.trigger_undo(id);
      else if (act === "cancel") {
        tasks.delete(id);
        ex.cancel_task(id);
      }
    });
    toastLayer.appendChild(el);
    return el;
  }

  function renderToasts() {
    const tu = viewU32(ex.get_toasts_ptr(), maxToasts * stride);
    const tf = viewF32(ex.get_toasts_ptr(), maxToasts * stride);
    const gu = viewU32(ex.get_globals_ptr(), 16);
    const placement = gu[G_PLACEMENT];
    const seen = new Set();
    const vw = window.innerWidth;

    for (let i = 0; i < maxToasts; i++) {
      const b = i * stride;
      const phase = tu[b + F_PHASE];
      if (phase === 0) continue;
      const id = tu[b + F_ID];
      const kind = tu[b + F_KIND];
      const count = tu[b + F_DEDUPE_COUNT];
      const undoId = tu[b + F_UNDO];
      const prog = tf[b + F_PROG];
      const dur = tf[b + F_DUR];
      const rem = tf[b + F_REM];
      const x = tf[b + F_X];
      const y = tf[b + F_Y];
      const sc = themeId === 0 ? 1 : tf[b + F_SC];
      const op = tf[b + F_OP];

      seen.add(id);
      let el = domToasts.get(id);
      if (!el) {
        el = makeToastEl(id);
        domToasts.set(id, el);
      }
      el.dataset.kind = String(kind);
      const baseLeft = placement === 2 ? Math.round((vw - Math.min(340, vw - 36)) * 0.5) : vw - Math.min(340, vw - 36) - 18;
      el.style.left = `${baseLeft}px`;
      if (placement === 0) {
        el.style.top = "18px";
        el.style.bottom = "auto";
      } else {
        el.style.top = "auto";
        el.style.bottom = "18px";
      }
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
      el.style.opacity = op.toFixed(3);
      el.inert = op < 0.05;
      const badge = count > 1 ? ` x${count}` : "";
      el.querySelector(".toast-title").textContent = `${KIND_NAMES[kind] || "Toast"}${badge} · ${labels.get(id) || `#${id}`}`;
      el.querySelector(".toast-meta").textContent = kind === 4
        ? `Progress ${Math.round(prog * 100)}%`
        : dur > 0 ? `Auto-dismiss ${(rem * 0.001).toFixed(1)}s` : "Persistent";
      const bar = el.querySelector(".bar");
      if (kind === 4) {
        bar.style.display = "block";
        bar.firstElementChild.style.width = `${Math.round(prog * 100)}%`;
      } else if (dur > 0) {
        bar.style.display = "block";
        bar.firstElementChild.style.width = `${Math.max(0, Math.min(100, (rem / dur) * 100)).toFixed(1)}%`;
      } else {
        bar.style.display = "none";
      }
      const actions = el.querySelector(".toast-actions");
      let actHtml = "";
      if (kind === 4) actHtml += `<button data-act="cancel">Cancel task</button>`;
      if (undoId > 0) actHtml += `<button data-act="undo">Undo #${undoId}</button>`;
      if (actions.innerHTML !== actHtml) actions.innerHTML = actHtml;
    }

    for (const [id, el] of domToasts.entries()) {
      if (!seen.has(id)) {
        el.remove();
        domToasts.delete(id);
        labels.delete(id);
        tasks.delete(id);
      }
    }

    document.getElementById("m-live").textContent = String(gu[G_LIVE]);
    document.getElementById("m-dismissed").textContent = String(gu[G_DISMISSED]);
    document.getElementById("m-coalesced").textContent = String(gu[G_COALESCED]);
    document.getElementById("m-cancelled").textContent = String(gu[G_CANCELLED]);
    document.getElementById("m-undo").textContent = String(gu[G_LAST_UNDO]);
  }

  function renderSheet() {
    const su = viewU32(ex.get_sheet_ptr(), 8);
    const sf = viewF32(ex.get_sheet_ptr(), 8);
    const edge = su[S_EDGE];
    const frac = sf[S_FRAC];
    const dim = sf[S_BACKDROP];
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    backdrop.style.opacity = dim.toFixed(3);
    backdrop.style.pointerEvents = frac > 0.02 ? "auto" : "none";
    sheetEl.style.opacity = frac > 0.004 ? "1" : "0";
    sheetEl.style.pointerEvents = frac > 0.02 ? "auto" : "none";
    sheetEl.inert = frac <= 0.02;
    sheetEl.style.borderRadius = "var(--bm-radius)";
    const sideCap = Math.min(vw, 440);
    if (edge === 0) {
      sheetEl.style.left = "0"; sheetEl.style.right = "0"; sheetEl.style.bottom = "0"; sheetEl.style.top = "auto";
      sheetEl.style.width = "100%"; sheetEl.style.height = `${(vh * frac).toFixed(1)}px`;
      sheetHandle.style.cursor = "ns-resize";
    } else if (edge === 3) {
      sheetEl.style.left = "0"; sheetEl.style.right = "0"; sheetEl.style.top = "0"; sheetEl.style.bottom = "auto";
      sheetEl.style.width = "100%"; sheetEl.style.height = `${(vh * frac).toFixed(1)}px`;
      sheetHandle.style.cursor = "ns-resize";
    } else if (edge === 1) {
      sheetEl.style.left = "0"; sheetEl.style.top = "0"; sheetEl.style.bottom = "0"; sheetEl.style.right = "auto";
      sheetEl.style.height = "100%"; sheetEl.style.width = `${(sideCap * frac).toFixed(1)}px`;
      sheetHandle.style.cursor = "ew-resize";
    } else {
      sheetEl.style.right = "0"; sheetEl.style.top = "0"; sheetEl.style.bottom = "0"; sheetEl.style.left = "auto";
      sheetEl.style.height = "100%"; sheetEl.style.width = `${(sideCap * frac).toFixed(1)}px`;
      sheetHandle.style.cursor = "ew-resize";
    }
    sheetReadout.textContent = `edge=${["Bottom", "Left", "Right", "Top"][edge]} · fraction=${frac.toFixed(3)} · backdrop=${dim.toFixed(3)}`;
  }

  function frame(now) {
    const dtMs = Math.min(64, Math.max(0, now - lastT));
    lastT = now;
    for (const [id, task] of tasks.entries()) {
      if (!task.active) continue;
      task.progress = Math.min(1, task.progress + dtMs * 0.00024);
      ex.set_progress(id, task.progress);
      if (task.progress >= 1) {
        task.active = false;
        tasks.delete(id);
        ex.complete_task(id, 3000);
      }
    }
    ex.step_studio(dtMs);
    renderToasts();
    renderSheet();
    requestAnimationFrame(frame);
  }

  function wireControls() {
    document.getElementById("btn-info").onclick = () => spawnToast(0, "Synced preferences", 0, 4000, 0);
    document.getElementById("btn-success").onclick = () => spawnToast(1, "Snapshot saved", 0, 4000, 0);
    document.getElementById("btn-warning").onclick = () => spawnToast(2, "Archived item", 0, 5000, undoSeq++);
    document.getElementById("btn-error").onclick = () => spawnToast(3, "Connection dropped", 0, 5000, 0);
    document.getElementById("btn-progress").onclick = startTask;
    document.getElementById("btn-dedupe").onclick = () => spawnToast(0, "Coalesced ping", 42, 4000, 0);
    document.getElementById("sel-placement").onchange = (e) => ex.set_placement(Number(e.target.value));
    document.getElementById("sel-edge").onchange = (e) => ex.sheet_set_edge(Number(e.target.value));
    document.getElementById("btn-detent-0").onclick = () => ex.sheet_open_detent(0);
    document.getElementById("btn-detent-1").onclick = () => ex.sheet_open_detent(1);
    document.getElementById("btn-detent-2").onclick = () => ex.sheet_open_detent(2);
    document.getElementById("btn-sheet-close").onclick = () => ex.sheet_close();
    document.getElementById("sheet-x").onclick = () => ex.sheet_close();
    backdrop.onclick = () => ex.sheet_close();
    sheetEl.querySelectorAll("[data-snap]").forEach((btn) => {
      btn.onclick = () => ex.sheet_open_detent(Number(btn.dataset.snap));
    });
    document.getElementById("btn-theme").onclick = (e) => {
      themeId = themeId === 0 ? 1 : 0;
      ex.set_theme(themeId);
      document.documentElement.dataset.theme = themeId === 0 ? "obsidian" : "paper";
      e.target.textContent = `Theme: ${themeId === 0 ? "Industrial" : "Paper"}`;
    };
    const motion = document.getElementById("btn-reduced");
    function updateMotion() {
      const value = !!reduced || StudioUI.reduced;
      ex.set_reduced_motion(Number(value));
      motion.textContent = value ? "Reduced motion on" : "Reduced motion off";
      motion.classList.toggle("toggle-active", value);
      motion.disabled = StudioUI.reduced;
      motion.setAttribute("aria-pressed", String(value));
    }
    motion.onclick = () => { reduced = 1 - reduced; updateMotion(); };
    window.addEventListener("studio-motion", updateMotion);
    updateMotion();

    let dragId = null;
    let lastPos = 0;
    let lastDragT = 0;
    let velFrac = 0;
    sheetHandle.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      dragId = e.pointerId;
      sheetHandle.setPointerCapture(dragId);
      const su = viewU32(ex.get_sheet_ptr(), 8);
      lastPos = (su[S_EDGE] === 0 || su[S_EDGE] === 3) ? e.clientY : e.clientX;
      lastDragT = performance.now();
      velFrac = 0;
      ex.sheet_begin_drag();
    });
    sheetHandle.addEventListener("pointermove", (e) => {
      if (dragId !== e.pointerId) return;
      const su = viewU32(ex.get_sheet_ptr(), 8);
      const edge = su[S_EDGE];
      const pos = (edge === 0 || edge === 3) ? e.clientY : e.clientX;
      const span = (edge === 0 || edge === 3) ? window.innerHeight : Math.min(window.innerWidth, 440);
      const rawFrac = edge === 0 ? (window.innerHeight - pos) / span
        : edge === 3 ? pos / span
        : edge === 1 ? pos / span
        : (window.innerWidth - pos) / span;
      const now = performance.now();
      const dt = Math.max(0.008, (now - lastDragT) * 0.001);
      const deltaFrac = ((edge === 0 || edge === 2) ? (lastPos - pos) : (pos - lastPos)) / span;
      velFrac = deltaFrac / dt;
      lastPos = pos;
      lastDragT = now;
      ex.sheet_drag_to(rawFrac);
    });
    const endSheetDrag = (e) => {
      if (dragId !== e.pointerId) return;
      sheetHandle.releasePointerCapture(dragId);
      dragId = null;
      ex.sheet_release_drag(velFrac);
    };
    sheetHandle.addEventListener("pointerup", endSheetDrag);
    sheetHandle.addEventListener("pointercancel", endSheetDrag);
  }

  async function boot() {
    try {
      const resp = await fetch("toast_studio.wasm");
      const bytes = await resp.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(bytes, {});
      ex = instance.exports;
      mem = ex.memory;
      maxToasts = ex.get_max_toasts();
      stride = ex.get_toast_stride();
      ex.init_studio();
      document.getElementById("m-size").textContent = `${(bytes.byteLength / 1024).toFixed(1)} KB`;
      statusEl.textContent = "Ready · 0 WASM imports · running Blood 0.0.19 physics loop";
      wireControls();
      spawnToast(0, "WASM engine booted", 0, 4500, 0);
      requestAnimationFrame(frame);
    } catch (err) {
      statusEl.textContent = `Failed to load toast_studio.wasm: ${err.message}`;
    }
  }
  boot();
})();
