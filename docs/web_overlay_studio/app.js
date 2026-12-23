const MENUS = {
  1: [
    { id: 101, kind: 0, icon: "⧉", label: "Duplicate Layer", sc: "⌘D" },
    { id: 102, kind: 0, icon: "⎘", label: "Copy Style", sc: "⌘C" },
    { id: 103, kind: 2, icon: "✥", label: "Transform", sub: 2 },
    { id: 104, kind: 2, icon: "↗", label: "Export As", sub: 3 },
    { id: 105, kind: 3 },
    { id: 106, kind: 1, bit: 0, label: "Snap to Grid", sc: "⌘'" },
    { id: 107, kind: 1, bit: 1, label: "Focus Rings", sc: "⇧⌘F" },
    { id: 108, kind: 0, icon: "◇", label: "Flatten Vector", sc: "⌘L", disabled: true },
    { id: 109, kind: 0, icon: "✕", label: "Delete Layer...", sc: "⌫", danger: true },
  ],
  2: [
    { id: 201, kind: 0, icon: "⇄", label: "Flip Horizontal", sc: "⇧H" },
    { id: 202, kind: 0, icon: "⇅", label: "Flip Vertical", sc: "⇧V" },
    { id: 203, kind: 2, icon: "⊞", label: "Align Objects", sub: 4 },
    { id: 204, kind: 3 },
    { id: 205, kind: 0, icon: "↺", label: "Reset Matrix", sc: "⌘0" },
  ],
  3: [
    { id: 301, kind: 0, icon: "↗", label: "Retina PNG 2x", sc: "⇧⌘P" },
    { id: 302, kind: 0, icon: "↗", label: "SVG Vector", sc: "⌘E" },
    { id: 303, kind: 2, icon: "◉", label: "Color Space", sub: 5 },
    { id: 304, kind: 0, icon: "⎘", label: "Copy Tokens", sc: "⌥⌘C" },
  ],
  4: [
    { id: 401, kind: 0, icon: "⇤", label: "Align Left", sc: "⌥A" },
    { id: 402, kind: 0, icon: "⇔", label: "Align Center", sc: "⌥H" },
    { id: 403, kind: 0, icon: "⇥", label: "Align Right", sc: "⌥D" },
    { id: 404, kind: 0, icon: "⇶", label: "Distribute", sc: "⇧⌥H" },
  ],
  5: [
    { id: 501, kind: 1, bit: 2, label: "Display P3 HDR" },
    { id: 502, kind: 1, bit: 3, label: "sRGB Standard" },
    { id: 503, kind: 1, bit: 4, label: "Linear Rec.2020" },
  ],
};

const TIPS = {
  1: { title: "Cascading Menu", kbd: "M", body: "3-level submenu tree with edge collision flip, typeahead jump & hover-delay." },
  2: { title: "Inspector Drawer", kbd: "D", body: "Spring slide-over panel with focus scope and live floating-layer toggles." },
  3: { title: "Focus-Trapped Modal", kbd: "C", body: "Pushes FocusTree modal trap over frosted scrim; Escape restores prior focus." },
  4: { title: "Cycle Overlay Theme", kbd: "T", body: "Switch Obsidian Overlay, Paper Light & Swiss Glass palettes live at 60 FPS." },
  5: { title: "Edge Collision Anchor", kbd: "R→L", body: "Preferred Right flips Left near viewport edge with exact clamped arrow offset." },
  6: { title: "Viewport Clamp Anchor", kbd: "B→T", body: "Bottom preference flips Top inside 12px safe margin without clipping." },
};

const FOCUS_NAMES = {
  10: "Toolbar.Menu", 11: "Toolbar.Drawer", 12: "Toolbar.Modal", 13: "Toolbar.Theme",
  14: "Canvas.HeroCard", 15: "Canvas.ZStackCard", 16: "Canvas.EdgePin",
  101: "Drawer.StyleTab", 102: "Drawer.LayoutTab", 103: "Drawer.BlurToggle",
  104: "Drawer.SnapToggle", 105: "Drawer.CloseBtn",
  201: "Modal.CancelBtn", 202: "Modal.ArchiveBtn", 203: "Modal.ConfirmBtn",
};
const SIDE_NAMES = ["Top", "Bottom", "Left", "Right"];
const THEME_ATTRS = ["obsidian", "paper", "glass"];
const THEME_NAMES = ["Obsidian Overlay", "Paper Light", "Swiss Glass"];

const resp = await fetch("./overlay_studio.wasm");
const bytes = await resp.arrayBuffer();
const { instance } = await WebAssembly.instantiate(bytes, {});
const ex = instance.exports;
const mem = ex.memory;

ex.init_overlay(window.innerWidth, window.innerHeight);
const BASE = ex.get_state_ptr();
const u32 = (off, i) => new Uint32Array(mem.buffer, BASE + off, 64)[i];
const i32 = (off, i) => new Int32Array(mem.buffer, BASE + off, 64)[i];
const f32 = (off, i) => new Float32Array(mem.buffer, BASE + off, 64)[i];

const $ = (id) => document.getElementById(id);
const menuRoot = $("menu-root");

window.addEventListener("resize", () => ex.set_viewport(window.innerWidth, window.innerHeight));

// Right-click anywhere to test collision-flipping cascading menus!
window.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  ex.open_context_menu(e.clientX, e.clientY);
});

// Outside click dismissal for menu
window.addEventListener("mousedown", (e) => {
  if (u32(256, 24) && !e.target.closest(".menu-panel") && !e.target.closest("#btn-menu")) {
    ex.close_context_menu();
  }
});

// Toolbar actions
$("btn-menu").addEventListener("click", (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  ex.open_context_menu(r.left, r.bottom + 6);
});
$("btn-drawer").addEventListener("click", () => ex.toggle_drawer());
$("btn-drawer-close").addEventListener("click", () => ex.toggle_drawer());
$("drawer-scrim").addEventListener("click", () => ex.toggle_drawer());
$("btn-modal").addEventListener("click", () => ex.open_modal(1));
$("btn-sheet").addEventListener("click", () => ex.open_modal(0));
$("btn-theme").addEventListener("click", () => ex.cycle_theme());
$("edge-pin").addEventListener("click", (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  ex.open_context_menu(r.left, r.bottom + 4);
});
$("clamp-pin").addEventListener("click", (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  ex.open_context_menu(r.left, r.bottom + 4);
});

// Drawer tabs & toggles
document.querySelectorAll("#drawer-tabs .tab").forEach((el) => {
  el.addEventListener("click", () => ex.drawer_set_tab(Number(el.dataset.tab)));
});
document.querySelectorAll("#drawer-toggles .toggle-row").forEach((el) => {
  el.addEventListener("click", () => ex.drawer_toggle_bit(Number(el.dataset.bit)));
});

// Modal actions & backdrop policy
$("modal-scrim").addEventListener("mousedown", (e) => {
  if (e.target === $("modal-scrim")) ex.modal_backdrop_click();
});
$("modal-cancel").addEventListener("click", () => ex.close_modal(0));
$("modal-sec").addEventListener("click", () => ex.close_modal(0));
$("modal-confirm").addEventListener("click", () => ex.close_modal(1));

// Hover-delay & warm-skip tooltip bindings
document.querySelectorAll("[data-tip]").forEach((el) => {
  el.addEventListener("mouseenter", () => {
    const r = el.getBoundingClientRect();
    ex.tooltip_hover(Number(el.dataset.tip), r.left, r.top, r.width, r.height, Number(el.dataset.side));
  });
  el.addEventListener("mouseleave", () => ex.tooltip_hover(0, 0, 0, 0, 0, 1));
});

// Keyboard accessibility: Tab trap, Escape peel, Arrows, Enter, Typeahead, Studio shortcuts
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { e.preventDefault(); ex.handle_escape(); return; }
  if (e.key === "Tab") { e.preventDefault(); ex.handle_tab(e.shiftKey ? 1 : 0); return; }
  if (u32(384, 0)) { // Modal open
    if (e.key === "Enter") { e.preventDefault(); ex.close_modal(u32(0, 5) === 203 ? 1 : 0); }
    return;
  }
  if (u32(256, 24)) { // Context menu open
    if (e.key === "ArrowDown") { e.preventDefault(); ex.menu_key_nav(1); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); ex.menu_key_nav(-1); return; }
    if (e.key === "ArrowRight") { e.preventDefault(); ex.menu_key_nav(2); return; }
    if (e.key === "ArrowLeft") { e.preventDefault(); ex.menu_key_nav(-2); return; }
    if (e.key === "Enter") { e.preventDefault(); ex.menu_key_nav(3); return; }
    if (e.key.length === 1 && /[a-zA-Z]/.test(e.key)) { ex.menu_typeahead(e.key.charCodeAt(0)); return; }
  }
  const k = e.key.toLowerCase();
  if (k === "t") ex.cycle_theme();
  else if (k === "m") ex.open_context_menu(360, 175);
  else if (k === "d") ex.toggle_drawer();
  else if (k === "c") ex.open_modal(1);
  else if (k === "s") ex.open_modal(0);
});

let lastMenuSig = "";
function renderMenus() {
  const open = u32(256, 24);
  const depth = u32(256, 25);
  const mask = u32(256, 26);
  if (!open || depth === 0) {
    if (lastMenuSig !== "") { menuRoot.innerHTML = ""; lastMenuSig = ""; }
    return;
  }
  let sig = `${open}:${depth}:${mask}`;
  const panels = [];
  for (let lvl = 0; lvl < depth; lvl++) {
    const b = lvl * 8;
    const mid = u32(256, b);
    const x = f32(256, b + 1), y = f32(256, b + 2), w = f32(256, b + 3);
    const hov = i32(256, b + 5);
    const anim = f32(256, b + 6);
    sig += `|${mid},${Math.round(x)},${Math.round(y)},${hov}`;
    panels.push({ lvl, mid, x, y, w, hov, anim });
  }
  if (sig !== lastMenuSig) {
    lastMenuSig = sig;
    menuRoot.innerHTML = "";
    for (const p of panels) {
      const div = document.createElement("div");
      div.className = "menu-panel";
      div.style.left = `${p.x}px`;
      div.style.top = `${p.y}px`;
      div.style.width = `${p.w}px`;
      div.style.zIndex = String(30 + p.lvl);
      const items = MENUS[p.mid] || [];
      items.forEach((it, idx) => {
        if (it.kind === 3) {
          const d = document.createElement("div");
          d.className = "menu-div";
          div.appendChild(d);
          return;
        }
        const row = document.createElement("div");
        row.className = "menu-row" + (p.hov === idx ? " hovered" : "") + (it.danger ? " danger" : "") + (it.disabled ? " disabled" : "");
        const checked = it.kind === 1 && ((mask >> it.bit) & 1);
        const ic = it.kind === 1 ? (checked ? "✓" : "") : (it.icon || "");
        const right = it.kind === 2 ? "▸" : (it.sc || "");
        row.innerHTML = `<span class="menu-left"><span class="menu-ic">${ic}</span><span>${it.label}</span></span><span class="menu-sc mono">${right}</span>`;
        if (!it.disabled) {
          row.addEventListener("mouseenter", () => ex.menu_hover_row(p.lvl, idx));
          row.addEventListener("mousedown", (e) => { e.stopPropagation(); ex.menu_click_row(p.lvl, idx); });
        }
        div.appendChild(row);
      });
      menuRoot.appendChild(div);
    }
  }
  // Smooth per-frame opacity glide without DOM rebuild
  for (let lvl = 0; lvl < panels.length; lvl++) {
    const el = menuRoot.children[lvl];
    if (el) {
      const a = Math.min(1, Math.max(0.05, panels[lvl].anim));
      el.style.opacity = String(a);
      el.style.transform = `translateY(${(1 - a) * 5}px)`;
    }
  }
}

let lastT = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  ex.step_overlay(dt);

  const theme = u32(0, 1);
  if (document.documentElement.dataset.theme !== THEME_ATTRS[theme]) {
    document.documentElement.dataset.theme = THEME_ATTRS[theme];
    $("theme-lbl").textContent = THEME_NAMES[theme];
  }

  const topZ = u32(0, 4);
  const focusId = u32(0, 5);
  const trapDepth = u32(0, 7);
  const lastAct = u32(0, 10);
  const invoked = u32(256, 27);

  $("top-layer-lbl").textContent = `Z=${topZ}`;
  $("z-modal").classList.toggle("active", u32(384, 0) !== 0);
  $("z-menu").classList.toggle("active", u32(256, 24) !== 0);
  $("z-menu-depth").textContent = `depth ${u32(256, 25)}`;
  $("z-drawer").classList.toggle("active", u32(384, 16) !== 0);
  const drwAnim = f32(384, 18);
  $("z-drawer-anim").textContent = `${Math.round(drwAnim * 100)}%`;
  const ttVis = u32(512, 0) !== 0;
  $("z-tooltip").classList.toggle("active", ttVis);
  $("z-tt-mode").textContent = ttVis ? (u32(512, 14) ? "warm-skip 0ms" : "350ms ready") : "idle";

  $("btn-menu").classList.toggle("active", u32(256, 24) !== 0);
  $("btn-drawer").classList.toggle("active", u32(384, 16) !== 0);
  $("card-a").classList.toggle("focused", trapDepth === 0 && focusId === 14);
  $("card-b").classList.toggle("focused", trapDepth === 0 && focusId === 15);

  // Telemetry
  const ttSide = u32(512, 2);
  const ttFlip = u32(512, 3);
  $("tel-side").textContent = `${SIDE_NAMES[ttSide]} (${ttFlip ? "FLIPPED" : "DIRECT"})`;
  $("tel-clamp").textContent = `X=${u32(512, 4) ? "yes" : "no"} Y=${u32(512, 5) ? "yes" : "no"} | Arrow=${Math.round(f32(512, 10))}px`;
  $("tel-action").textContent = lastAct ? `ID #${lastAct} (invoked ${invoked})` : `None (invoked ${invoked})`;
  $("tel-focus").textContent = `${FOCUS_NAMES[focusId] || "Node"} (${focusId})`;
  $("tel-trap").textContent = trapDepth ? `${trapDepth} (MODAL TRAPPED)` : `0 (UNTRAPPED)`;
  $("tel-modal-cnt").textContent = `${u32(384, 10)} / ${u32(384, 11)}`;

  // Drawer
  const drwScrim = f32(384, 20);
  $("drawer-scrim").style.opacity = String(drwScrim);
  $("drawer-scrim").style.pointerEvents = u32(384, 16) ? "auto" : "none";
  $("drawer").style.right = "0px";
  $("drawer").style.transform = `translateX(${(1 - drwAnim) * 356}px)`;
  $("drawer-spring-bar").style.width = `${Math.min(100, Math.max(0, drwAnim * 100))}%`;
  const drwTab = u32(384, 25);
  document.querySelectorAll("#drawer-tabs .tab").forEach((el) => el.classList.toggle("active", Number(el.dataset.tab) === drwTab));
  const togMask = u32(384, 26);
  document.querySelectorAll("#drawer-toggles .toggle-row").forEach((el) => {
    const bit = Number(el.dataset.bit);
    el.querySelector(".switch").classList.toggle("on", ((togMask >> bit) & 1) !== 0);
  });

  // Tooltip
  const ttOp = f32(512, 13);
  const ttEl = $("tooltip");
  if (ttOp > 0.02) {
    const tid = u32(512, 1);
    const info = TIPS[tid] || TIPS[1];
    ttEl.style.opacity = String(ttOp);
    ttEl.style.left = `${f32(512, 6)}px`;
    ttEl.style.top = `${f32(512, 7)}px`;
    ttEl.classList.toggle("flipped", ttFlip !== 0);
    $("tt-title").textContent = info.title;
    $("tt-kbd").textContent = info.kbd;
    $("tt-body").textContent = info.body;
    const arr = $("tt-arrow");
    const aoff = f32(512, 10);
    arr.style.left = arr.style.right = arr.style.top = arr.style.bottom = "";
    if (ttSide === 0) { arr.style.left = `${aoff - 5}px`; arr.style.bottom = "-6px"; }
    else if (ttSide === 1) { arr.style.left = `${aoff - 5}px`; arr.style.top = "-6px"; }
    else if (ttSide === 2) { arr.style.top = `${aoff - 5}px`; arr.style.right = "-6px"; }
    else { arr.style.top = `${aoff - 5}px`; arr.style.left = "-6px"; }
  } else {
    ttEl.style.opacity = "0";
  }

  // Modal
  const modScrim = f32(384, 3);
  const modScale = f32(384, 4);
  const modKind = u32(384, 1);
  $("modal-scrim").style.opacity = String(modScrim);
  $("modal-scrim").style.pointerEvents = u32(384, 0) ? "auto" : "none";
  $("modal-card").style.transform = `scale(${modScale})`;
  $("modal-card").classList.toggle("destructive", modKind === 1);
  $("modal-badge").className = modKind === 1 ? "modal-badge dest" : "modal-badge std";
  $("modal-badge").textContent = modKind === 1 ? "!" : "i";
  $("modal-title").textContent = modKind === 1 ? "Delete Selected Layer?" : "Floating Layer Specification";
  $("modal-sub").textContent = modKind === 1 ? "Destructive Confirm Sheet • Scrim Locked" : "Standard Sheet • Click-Outside Dismiss";
  $("modal-sub").style.color = modKind === 1 ? "var(--danger)" : "var(--accent)";
  $("modal-confirm").className = modKind === 1 ? "btn primary-danger" : "btn primary";
  $("modal-confirm").textContent = modKind === 1 ? "Delete" : "Accept";
  $("modal-sec").textContent = modKind === 1 ? "Archive" : "Details";
  $("modal-trap-pill").textContent = `FocusTree Trap: ${FOCUS_NAMES[focusId] || focusId} (depth=${trapDepth})`;
  $("modal-cancel").classList.toggle("kbd-focus", focusId === 201);
  $("modal-sec").classList.toggle("kbd-focus", focusId === 202);
  $("modal-confirm").classList.toggle("kbd-focus", focusId === 203);

  renderMenus();

  $("status-left").textContent = `BM_OVERLAY // ${THEME_NAMES[theme]}  |  Focus: ${FOCUS_NAMES[focusId] || focusId}  |  Trap: ${trapDepth}  |  WASM: ${(bytes.byteLength / 1024).toFixed(2)} KB`;
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
