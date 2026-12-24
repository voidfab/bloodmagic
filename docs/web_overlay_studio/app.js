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
  4: { title: "Cycle Overlay Theme", kbd: "T", body: "Switch Industrial, Paper Light & Swiss Glass palettes live at 60 FPS." },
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
const THEME_NAMES = ["Industrial", "Paper Light", "Swiss Glass"];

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
  if (!u32(384, 0)) ex.open_context_menu(e.clientX, e.clientY);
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
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape") { e.preventDefault(); ex.handle_escape(); return; }
  if (e.key === "Tab") {
    if (u32(384, 0)) e.preventDefault();
    else if (u32(384, 16)) {
      e.preventDefault();
      const index = drawerControls.indexOf(document.activeElement);
      const count = drawerControls.length;
      drawerControls[(index + (e.shiftKey ? count - 1 : 1)) % count].focus();
      return;
    }
    ex.handle_tab(e.shiftKey ? 1 : 0);
    return;
  }
  if (u32(384, 0)) return; // Native buttons handle Enter and Space.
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
      const width = Math.min(p.w, window.innerWidth - 12);
      div.style.width = `${width}px`;
      div.style.left = `${Math.max(6, Math.min(p.x, window.innerWidth - width - 6))}px`;
      div.style.top = `${Math.max(6, p.y)}px`;
      div.style.maxHeight = `${Math.max(80, window.innerHeight - p.y - 6)}px`;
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
      const a = StudioUI.reduced ? 1 : Math.min(1, Math.max(0.05, panels[lvl].anim));
      el.style.opacity = String(a);
      el.style.transform = `translateY(${(1 - a) * 5}px)`;
    }
  }
}

const slide = StudioUI.damped(0);

const trapTargets = ["modal-cancel", "modal-sec", "modal-confirm"];
let lastModalFocus = 0, returnFocus = null;
function syncModalFocus(isOpen, focusId) {
  $("modal-scrim").inert = !isOpen;
  if (isOpen && focusId !== lastModalFocus) {
    if (!lastModalFocus) returnFocus = document.activeElement;
    $(trapTargets[focusId - 201] || "modal-cancel").focus({ preventScroll: true });
    lastModalFocus = focusId;
  } else if (!isOpen && lastModalFocus) {
    returnFocus?.focus({ preventScroll: true });
    lastModalFocus = 0;
  }
}

// The WASM focus tree describes five controls. The host also has a
// Tokens tab and two additional switches. Cycle every visible control
// and match the WASM cursor only when the element has a native ID.
const drawerControls = [...$("drawer").querySelectorAll("button")];
const drawerTargets = [
  ...$("drawer-tabs").querySelectorAll("[data-tab='0'], [data-tab='1']"),
  ...$("drawer-toggles").querySelectorAll("[data-bit='0'], [data-bit='1']"),
  $("btn-drawer-close")
];
$("drawer").addEventListener("focusin", e => {
  const index = drawerTargets.indexOf(e.target);
  if (index < 0 || u32(384, 0) || !u32(384, 16)) return;
  for (let i = 0; i < drawerTargets.length && u32(0, 5) !== 101 + index; i++) {
    ex.handle_tab(0);
  }
});
let drawerOpener = null;
function syncDrawerFocus(open) {
  if (open && !drawerOpener) {
    drawerOpener = document.activeElement === document.body ? $("btn-drawer") : document.activeElement;
    drawerTargets[0].focus({ preventScroll: true });
  } else if (!open && drawerOpener) {
    drawerOpener.focus({ preventScroll: true });
    drawerOpener = null;
  }
}

function layerDisplay(active) {
  const labels = { modal: "Dialog", menu: "Menu", drawer: "Inspector", tooltip: "Tooltip" };
  let front = "Canvas";
  for (const [key, on] of Object.entries(active)) {
    $("z-" + key).classList.toggle("active", on);
    $("plane-" + key).classList.toggle("active", on);
    if (on) front = labels[key];
  }
  if ($("front-layer").textContent !== front) {
    $("front-layer").textContent = front;
    $("layer-hint").textContent = front === "Canvas" ? "M for menu" : "Esc to dismiss";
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
  const isModal = !!u32(384, 0), isDrawer = !!u32(384, 16);
  $("drawer").inert = !isDrawer || isModal;
  syncModalFocus(isModal, focusId);
  if (!isModal) syncDrawerFocus(isDrawer);
  $("z-menu-depth").textContent = `depth ${u32(256, 25)}`;
  const progress = slide(Number(isDrawer), dt);
  const drwAnim = theme === 0 || StudioUI.reduced ? progress : f32(384, 18);
  $("z-drawer-anim").textContent = `${Math.round(drwAnim * 100)}%`;
  const ttVis = u32(512, 0) !== 0;
  layerDisplay({ tooltip: ttVis, drawer: isDrawer, menu: !!u32(256, 24), modal: isModal });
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
  const inDrawer = isDrawer && !isModal && $("drawer").contains(document.activeElement);
  const focusName = inDrawer ? "Drawer." + document.activeElement.textContent.trim() :
    FOCUS_NAMES[focusId] || "Node";
  $("tel-focus").textContent = inDrawer ? focusName : `${focusName} (${focusId})`;
  $("tel-trap").textContent = trapDepth ? `${trapDepth} (ACTIVE)` : `0 (UNTRAPPED)`;
  $("tel-modal-cnt").textContent = `${u32(384, 10)} / ${u32(384, 11)}`;

  // Drawer
  const drwScrim = theme === 0 || StudioUI.reduced ? 0.32 * progress : f32(384, 20);
  $("drawer-scrim").style.opacity = String(drwScrim);
  $("drawer-scrim").style.pointerEvents = u32(384, 16) ? "auto" : "none";
  $("drawer").style.right = "0px";
  $("drawer").style.transform = `translateX(${(1 - drwAnim) * 110}%)`;
  $("drawer-travel").textContent = StudioUI.reduced ? "Reduced motion" :
    (theme === 0 ? "Critically damped" : "Spring");
  $("drawer-spring-bar").style.width = `${Math.min(100, Math.max(0, drwAnim * 100))}%`;
  const drwTab = u32(384, 25);
  document.querySelectorAll("#drawer-tabs .tab").forEach(el => {
    const selected = Number(el.dataset.tab) === drwTab;
    el.classList.toggle("active", selected);
    el.setAttribute("aria-pressed", String(selected));
  });
  const togMask = u32(384, 26);
  document.querySelectorAll("#drawer-toggles .toggle-row").forEach((el) => {
    const bit = Number(el.dataset.bit);
    el.querySelector(".switch").classList.toggle("on", ((togMask >> bit) & 1) !== 0);
    el.setAttribute("aria-checked", String(!!((togMask >> bit) & 1)));
  });

  // Tooltip
  const ttOp = StudioUI.reduced ? Number(ttVis) : f32(512, 13);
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
  const modScrim = StudioUI.reduced ? Number(isModal) : f32(384, 3);
  const modScale = Math.min(1, Math.max(0, f32(384, 4)));
  const modKind = u32(384, 1);
  $("modal-scrim").style.opacity = String(modScrim);
  $("modal-scrim").style.pointerEvents = u32(384, 0) ? "auto" : "none";
  $("modal-card").style.transform = StudioUI.reduced ? "none" :
    (theme === 0 ? `translateY(${(1 - modScale) * 28}px)` : `scale(${modScale})`);
  $("modal-card").classList.toggle("destructive", modKind === 1);
  $("modal-badge").className = modKind === 1 ? "modal-badge dest" : "modal-badge std";
  $("modal-badge").textContent = modKind === 1 ? "!" : "i";
  $("modal-title").textContent = modKind === 1 ? "Delete selected layer?" : "Floating layers";
  $("modal-sub").textContent = modKind === 1 ? "Confirmation required" : "Placement settings";
  $("modal-sub").style.color = modKind === 1 ? "var(--danger)" : "var(--text-secondary)";
  $("modal-desc").textContent = modKind === 1
    ? "This example records the confirmation locally. Press Escape to return to the previous layer."
    : "Open the context menu near an edge to see it shift into view. Tab moves focus between the actions below.";
  $("modal-confirm").className = modKind === 1 ? "btn primary-danger" : "btn primary";
  $("modal-confirm").textContent = modKind === 1 ? "Delete" : "Accept";
  $("modal-sec").textContent = modKind === 1 ? "Archive" : "Details";
  $("modal-trap-pill").textContent = `FocusTree Trap: ${FOCUS_NAMES[focusId] || focusId} (depth=${trapDepth})`;
  $("modal-cancel").classList.toggle("kbd-focus", focusId === 201);
  $("modal-sec").classList.toggle("kbd-focus", focusId === 202);
  $("modal-confirm").classList.toggle("kbd-focus", focusId === 203);

  renderMenus();

  $("status-left").textContent = `BM_OVERLAY // ${THEME_NAMES[theme]}  |  Focus: ${focusName}  |  Trap: ${trapDepth}  |  WASM: ${(bytes.byteLength / 1024).toFixed(2)} KB`;
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
