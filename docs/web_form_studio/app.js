const INPUT_DEFS = [
  { label: "Token name", placeholder: "e.g. surface.graphite", pw: false },
  { label: "Owner email", placeholder: "name@studio.io", pw: false },
  { label: "Accent hex", placeholder: "#RRGGBB", pw: false },
  { label: "Signing key", placeholder: "Enter secret key", pw: true },
];
const ERR_MSG = [
  "",
  "Required field cannot be empty",
  "Expected email like name@domain.tld",
  "Must be a valid decimal number",
  "Numeric value out of allowed range",
  "Expected 6-digit hex color #RRGGBB",
  "Start with a-z; use a-z, 0-9, ., _, -",
  "Short secret (< 10 chars)",
];
const SCRUB_DEFS = [
  { label: "Blur", unit: "px", dec: 1, plus: false },
  { label: "IOR", unit: "", dec: 2, plus: false },
  { label: "Gain", unit: "dB", dec: 1, plus: true },
  { label: "Decay", unit: "ms", dec: 0, plus: false },
];
const COMBO_OPTS = [
  ["Subsurface", "OPTICS"], ["Anisotropic", "SURFACE"], ["Clearcoat", "SURFACE"],
  ["Iridescence", "SPECTRAL"], ["Transmission", "OPTICS"], ["Sheen", "SURFACE"],
  ["Dispersion", "SPECTRAL"], ["Volume", "OPTICS"], ["Parallax", "SHADING"],
  ["Microfacet", "SURFACE"], ["Chromatic", "SPECTRAL"], ["Fresnel", "SHADING"],
];
const CHECK_LABELS = ["Hardware MSAA 4x", "HDR Wide Gamut", "Auto-Sync Tokens"];
const RADIO_LABELS = ["ACES Filmic", "AgX Punchy", "Khronos PBR", "Linear HDR"];
const THEMES = [
  { attr: "obsidian", label: "Industrial   T" },
  { attr: "paper", label: "Paper   T" },
  { attr: "highcontrast", label: "High contrast   T" },
];
const WCAG_GRADES = ["FAIL", "AA large", "AA", "AAA"];

const enc = new TextEncoder();
const dec = new TextDecoder();

const resp = await fetch("./form_studio.wasm");
const wasmBytes = await resp.arrayBuffer();
const mod = await WebAssembly.compile(wasmBytes);
const inst = await WebAssembly.instantiate(mod, {});
const ex = inst.exports;
const mem = ex.memory;

document.getElementById("wasmSizeBadge").textContent =
  `BLOOD WASM · ${(wasmBytes.byteLength / 1024).toFixed(1)} KB · 0 IMPORTS`;

ex.init_form();
const BASE = ex.get_state_ptr();
const IN_BUF = ex.get_in_buf_ptr();

const rdU32 = (off, i) => new Uint32Array(mem.buffer, BASE + off, 64)[i];
const rdF32 = (off, i) => new Float32Array(mem.buffer, BASE + off, 64)[i];
const rdStr = (off, len) => dec.decode(new Uint8Array(mem.buffer, BASE + off, len));

function writeInBuf(str) {
  const buf = new Uint8Array(mem.buffer, IN_BUF, 48);
  buf.fill(0);
  return enc.encodeInto(str, buf).written;
}

// Apply the studio defaults through the same input API as typed edits. The
// original WASM palette is fixed, so compare against the visible starting values.
const { palette } = StudioUI;
const swatches = [palette.signal, palette.ok, palette.info, palette.secondary,
  palette.warn, palette.edge, palette.fault, palette.ink];
function applyField(i, value) {
  ex.input_apply_buf(i, writeInBuf(value));
}
function readValues() {
  return [
    ...INPUT_DEFS.map((_, i) => rdStr(512 + i * 48, rdU32(256 + i * 64, 4))),
    ...SCRUB_DEFS.map((_, i) => rdF32(896 + i * 64, 0)),
    rdF32(0, 15), rdU32(1152, 4), rdU32(1344, 12),
    ...CHECK_LABELS.map((_, i) => rdU32(1344, i))
  ];
}
function setDefaults() {
  applyField(0, "surface.graphite");
  applyField(2, palette.signal.toUpperCase());
}
setDefaults();
let baseline = readValues();

function resetForm() {
  ex.form_reset_all();
  setDefaults();
  baseline = readValues();
  comboInput.value = "";
  syncAll();
}

function checkForm() {
  const field = document.querySelector(".text-input.invalid");
  if (field) field.focus();
  else document.getElementById("submitBtn").focus();
}

function applyForm() {
  if (rdU32(0, 3)) {
    document.querySelector(".text-input.invalid")?.focus();
    return;
  }
  ex.form_submit();
  baseline = readValues();
  syncAll();
}

// Build DOM controls once
const inputsGrid = document.getElementById("inputsGrid");
const inputEls = INPUT_DEFS.map((d, i) => {
  const wrap = document.createElement("div");
  wrap.className = "field";
  wrap.innerHTML = `
    <label class="field-hdr" for="inp${i}">${d.label}</label>
    <input class="text-input mono" id="inp${i}" type="${d.pw ? "password" : "text"}" aria-describedby="hlp${i}" placeholder="${d.placeholder}" maxlength="48" autocomplete="off" />
    <div class="helper" id="hlp${i}"></div>
  `;
  inputsGrid.appendChild(wrap);
  const el = wrap.querySelector("input");
  el.addEventListener("focus", () => ex.set_focus(i));
  el.addEventListener("input", () => {
    applyField(i, el.value);
    syncAll();
  });
  return {
    el,
    hlp: wrap.querySelector(`#hlp${i}`),
  };
});

const scrubsGrid = document.getElementById("scrubsGrid");
let activeScrub = -1;
const scrubEls = SCRUB_DEFS.map((d, s) => {
  const el = document.createElement("div");
  el.className = "scrubber";
  el.innerHTML = `<div class="scrubber-fill"></div><span class="scrubber-lbl">${d.label}</span><span class="fine-pill mono">FINE 0.1X</span><span class="scrubber-val mono"></span>`;
  el.setAttribute("role", "slider");
  el.setAttribute("aria-label", d.label);
  el.tabIndex = 0;
  el.addEventListener("keydown", e => {
    const sign = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!sign) return;
    e.preventDefault();
    ex.scrub_begin(s, 0);
    ex.scrub_drag(s, sign * rdF32(896 + s * 64, 5), e.shiftKey ? 1 : 0);
    ex.scrub_end(s);
    syncAll();
  });
  scrubsGrid.appendChild(el);
  el.addEventListener("pointerdown", (e) => {
    activeScrub = s;
    el.setPointerCapture(e.pointerId);
    ex.set_focus(4 + s);
    ex.scrub_begin(s, e.clientX);
    syncAll();
  });
  el.addEventListener("pointermove", (e) => {
    if (activeScrub !== s) return;
    ex.scrub_drag(s, e.clientX, e.shiftKey ? 1 : 0);
    syncAll();
  });
  el.addEventListener("lostpointercapture", () => {
    if (activeScrub !== s) return;
    activeScrub = -1;
    ex.scrub_end(s);
    syncAll();
  });
  el.addEventListener("dblclick", () => {
    ex.scrub_reset(s);
    syncAll();
  });
  return {
    el,
    fill: el.querySelector(".scrubber-fill"),
    val: el.querySelector(".scrubber-val"),
  };
});

const swatchesGrid = document.getElementById("swatchesGrid");
const swatchEls = [];
for (const color of swatches) {
  const btn = document.createElement("button");
  btn.className = "sw-chip";
  btn.style.background = color;
  btn.title = color.toUpperCase();
  btn.setAttribute("aria-label", btn.title);
  btn.addEventListener("click", () => {
    applyField(2, btn.title);
    syncAll();
  });
  swatchesGrid.appendChild(btn);
  swatchEls.push(btn);
}

const checkList = document.getElementById("checkList");
const checkEls = CHECK_LABELS.map((lbl, c) => {
  const row = document.createElement("button");
  row.setAttribute("role", "checkbox");
  row.className = "chk-row";
  row.innerHTML = `<span class="chk-box mono"></span><span>${lbl}</span>`;
  row.addEventListener("click", () => { ex.check_toggle(c); syncAll(); });
  checkList.appendChild(row);
  return { row, box: row.querySelector(".chk-box") };
});

const radioList = document.getElementById("radioList");
const radioEls = RADIO_LABELS.map((lbl, r) => {
  const row = document.createElement("button");
  row.setAttribute("role", "radio");
  row.addEventListener("keydown", e => {
    const dir = { ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const next = (r + dir + RADIO_LABELS.length) % RADIO_LABELS.length;
    ex.radio_select(next);
    syncAll();
    radioEls[next].row.focus();
  });
  row.className = "rad-row";
  row.innerHTML = `<span class="rad-dot"></span><span>${lbl}</span>`;
  row.addEventListener("click", () => { ex.radio_select(r); syncAll(); });
  radioList.appendChild(row);
  return { row, dot: row.querySelector(".rad-dot") };
});

// Color canvases (2D SV plane, Hue rainbow, Alpha checkerboard)
const svCanvas = document.getElementById("svCanvas");
const svCtx = svCanvas.getContext("2d");
const hueCanvas = document.getElementById("hueCanvas");
const hueCtx = hueCanvas.getContext("2d");
const alphaCanvas = document.getElementById("alphaCanvas");
const alphaCtx = alphaCanvas.getContext("2d");

function bindCanvasDrag(canvas, onPoint) {
  let down = false;
  const send = (e) => {
    const r = canvas.getBoundingClientRect();
    const u = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const v = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    onPoint(u, v);
    syncAll();
  };
  canvas.addEventListener("pointerdown", (e) => { down = true; canvas.setPointerCapture(e.pointerId); send(e); });
  canvas.addEventListener("pointermove", (e) => { if (down) send(e); });
  canvas.addEventListener("lostpointercapture", () => { down = false; });
}
bindCanvasDrag(svCanvas, (u, v) => ex.color_set_sv(u, 1 - v));
bindCanvasDrag(hueCanvas, (u) => ex.color_set_hue(u * 359.9));
bindCanvasDrag(alphaCanvas, (u) => ex.color_set_alpha(u));

// Combobox wiring
const comboInput = document.getElementById("comboInput");
const comboPop = document.getElementById("comboPop");
const comboList = document.getElementById("comboList");
const comboHdr = document.getElementById("comboHdr");
const tagsRow = document.getElementById("tagsRow");

comboInput.addEventListener("focus", () => { ex.combo_set_open(1); syncAll(); });
comboInput.addEventListener("blur", () => { ex.combo_set_open(0); syncAll(); });
comboInput.addEventListener("input", () => {
  const n = writeInBuf(comboInput.value);
  ex.combo_apply_query(n);
  syncAll();
});
comboInput.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); ex.combo_key_nav(0); syncAll(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); ex.combo_key_nav(1); syncAll(); }
  else if (e.key === "Enter") { e.preventDefault(); ex.combo_key_nav(2); syncAll(); }
  else if (e.key === "Escape") { e.preventDefault(); ex.combo_key_nav(3); comboInput.blur(); syncAll(); }
});
document.addEventListener("pointerdown", (e) => {
  if (comboPop.classList.contains("open") && !e.target.closest(".combo-wrap")) { ex.combo_set_open(0); syncAll(); }
});

// Top & bottom buttons + global shortcuts
document.getElementById("themeBtn").addEventListener("click", () => { ex.cycle_theme(); syncAll(); });
document.getElementById("validateBtn").addEventListener("click", checkForm);
document.getElementById("resetTopBtn").addEventListener("click", resetForm);
document.getElementById("resetBtn").addEventListener("click", resetForm);
document.getElementById("submitBtn").addEventListener("click", applyForm);
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.tagName === "INPUT") return;
  if (e.key === "t" || e.key === "T") { ex.cycle_theme(); syncAll(); }
  else if (e.key === "r" || e.key === "R") resetForm();
  else if (e.key === "v" || e.key === "V") checkForm();
});

function renderColorCanvases(hue, sat, val, alpha, r, g, b) {
  const w = svCanvas.width, h = svCanvas.height;
  svCtx.fillStyle = `hsl(${hue}, 100%, 50%)`;
  svCtx.fillRect(0, 0, w, h);
  const wg = svCtx.createLinearGradient(0, 0, w, 0);
  wg.addColorStop(0, "#fff"); wg.addColorStop(1, "rgba(255,255,255,0)");
  svCtx.fillStyle = wg; svCtx.fillRect(0, 0, w, h);
  const bg = svCtx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "rgba(0,0,0,0)"); bg.addColorStop(1, "#000");
  svCtx.fillStyle = bg; svCtx.fillRect(0, 0, w, h);

  const rx = sat * w, ry = (1 - val) * h;
  svCtx.beginPath(); svCtx.arc(rx, ry, 8, 0, Math.PI * 2);
  svCtx.strokeStyle = "#000"; svCtx.lineWidth = 4; svCtx.stroke();
  svCtx.strokeStyle = "#fff"; svCtx.lineWidth = 2; svCtx.stroke();

  const hw = hueCanvas.width, hh = hueCanvas.height;
  const hg = hueCtx.createLinearGradient(0, 0, hw, 0);
  for (let i = 0; i <= 6; i++) hg.addColorStop(i / 6, `hsl(${i * 60}, 100%, 50%)`);
  hueCtx.fillStyle = hg; hueCtx.fillRect(0, 0, hw, hh);
  const hx = (hue / 360) * hw;
  hueCtx.beginPath(); hueCtx.arc(hx, hh / 2, 8.5, 0, Math.PI * 2);
  hueCtx.fillStyle = `hsl(${hue}, 100%, 50%)`; hueCtx.fill();
  hueCtx.strokeStyle = "#fff"; hueCtx.lineWidth = 2.5; hueCtx.stroke();

  const aw = alphaCanvas.width, ah = alphaCanvas.height;
  for (let y = 0; y < ah; y += 6) {
    for (let x = 0; x < aw; x += 6) {
      alphaCtx.fillStyle = ((x / 6 + y / 6) & 1) ? "#333945" : "#1f242e";
      alphaCtx.fillRect(x, y, 6, 6);
    }
  }
  const rgbStr = `${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)}`;
  const ag = alphaCtx.createLinearGradient(0, 0, aw, 0);
  ag.addColorStop(0, `rgba(${rgbStr}, 0)`);
  ag.addColorStop(1, `rgba(${rgbStr}, 1)`);
  alphaCtx.fillStyle = ag; alphaCtx.fillRect(0, 0, aw, ah);
  const ax = alpha * aw;
  alphaCtx.beginPath(); alphaCtx.arc(ax, ah / 2, 8.5, 0, Math.PI * 2);
  alphaCtx.fillStyle = `rgba(${rgbStr}, ${alpha})`; alphaCtx.fill();
  alphaCtx.strokeStyle = "#fff"; alphaCtx.lineWidth = 2.5; alphaCtx.stroke();
}

function syncAll() {
  const theme = rdU32(0, 1);
  document.documentElement.setAttribute("data-theme", THEMES[theme].attr);
  document.getElementById("themeBtn").textContent = THEMES[theme].label;

  const invCnt = rdU32(0, 3);
  const dirCnt = readValues().filter((value, i) => value !== baseline[i]).length;
  const subCnt = rdU32(0, 6);
  const subFlash = rdF32(0, 8);

  const hb = document.getElementById("healthBadge");
  hb.textContent = invCnt === 0 ? "Checks passed" : `${invCnt} ${invCnt === 1 ? "error" : "errors"}`;
  hb.className = `badge mono ${invCnt === 0 ? "ok" : "err"}`;

  const db = document.getElementById("dirtyBadge");
  db.textContent = `${dirCnt} ${dirCnt === 1 ? "edit" : "edits"}`;
  db.className = `badge mono ${dirCnt > 0 ? "warn" : ""}`;

  for (let i = 0; i < 4; i++) {
    const off = 256 + i * 64;
    const vst = rdU32(off, 0);
    const err = rdU32(off, 1);
    const len = rdU32(off, 4);
    const txt = rdStr(512 + i * 48, len);
    const ui = inputEls[i];
    if (ui.el.value !== txt) ui.el.value = txt;
    ui.el.className = `text-input mono ${vst === 2 ? "invalid" : vst === 1 ? "warn" : ""}`;
    ui.el.setAttribute("aria-invalid", String(vst === 2));
    ui.hlp.textContent = ERR_MSG[err] || "";
    ui.hlp.className = `helper ${vst === 2 ? "invalid" : vst === 1 ? "warn" : ""}`;
  }

  for (let s = 0; s < 4; s++) {
    const off = 896 + s * 64;
    const val = rdF32(off, 0);
    const norm = rdF32(off, 6);
    const fl = rdU32(off, 10);
    const d = SCRUB_DEFS[s];
    const ui = scrubEls[s];
    ui.el.className = `scrubber ${(fl & 1) ? "dragging" : ""} ${(fl & 2) ? "fine" : ""}`;
    ui.fill.style.width = `${(norm * 100).toFixed(1)}%`;
    const sign = d.plus && val > 0.0005 ? "+" : "";
    ui.val.textContent = `${sign}${val.toFixed(d.dec)}${d.unit ? " " + d.unit : ""}`;
    ui.el.setAttribute("aria-valuemin", rdF32(off, 2));
    ui.el.setAttribute("aria-valuemax", rdF32(off, 3));
    ui.el.setAttribute("aria-valuenow", val.toFixed(d.dec));
    ui.el.setAttribute("aria-valuetext", ui.val.textContent);
  }

  // Color picker readouts & canvases
  const hue = rdF32(0, 12), sat = rdF32(0, 13), val = rdF32(0, 14), alpha = rdF32(0, 15);
  const cr = rdF32(0, 19), cg = rdF32(0, 20), cb = rdF32(0, 21);
  const hex = rdU32(0, 22);
  const hexStr = "#" + hex.toString(16).padStart(6, "0").toUpperCase();
  const okl = rdF32(0, 23), okc = rdF32(0, 24), okh = rdF32(0, 25);
  // Contrast is against the displayed canvas, including the selected opacity.
  const bg = StudioUI.rgb(getComputedStyle(document.documentElement).getPropertyValue("--bg-canvas").trim());
  const color = StudioUI.rgb(hexStr).map((c, i) => c * alpha + bg[i] * (1 - alpha));
  const wcag = StudioUI.contrast(bg, color);
  const grade = wcag >= 7 ? 3 : wcag >= 4.5 ? 2 : wcag >= 3 ? 1 : 0;
  document.getElementById("previewFill").style.background =
    `rgba(${Math.round(cr * 255)}, ${Math.round(cg * 255)}, ${Math.round(cb * 255)}, ${alpha.toFixed(2)})`;
  document.getElementById("wcagRatio").textContent = `${wcag.toFixed(2)}:1`;
  document.getElementById("wcagGrade").textContent = `WCAG ${WCAG_GRADES[grade] || "FAIL"}`;
  document.getElementById("wcagBox").className = `wcag-box ${grade >= 2 ? "" : grade === 1 ? "warn" : "fail"}`;
  document.getElementById("hexReadout").textContent = `HEX ${hexStr} · A ${Math.round(alpha * 100)}%`;
  document.getElementById("hsvReadout").textContent = `HSV ${Math.round(hue)}° ${Math.round(sat * 100)}% ${Math.round(val * 100)}%`;
  document.getElementById("lchReadout").textContent = `OKLCH ${okl.toFixed(2)} ${okc.toFixed(2)} ${Math.round(okh)}°`;
  swatchEls.forEach(b => {
    b.classList.toggle("active", b.title === hexStr);
    b.setAttribute("aria-pressed", String(b.title === hexStr));
  });
  renderColorCanvases(hue, sat, val, alpha, cr, cg, cb);

  // Combobox tags & dropdown
  const cbOpen = rdU32(1152, 0) !== 0;
  const cbHi = rdU32(1152, 2);
  const cbFcnt = rdU32(1152, 3);
  const cbMask = rdU32(1152, 4);
  let selCnt = 0;
  tagsRow.innerHTML = "";
  for (let o = 0; o < 12; o++) {
    if ((cbMask & (1 << o)) !== 0) {
      selCnt++;
      const chip = document.createElement("button");
      chip.className = "tag-chip";
      chip.textContent = `${COMBO_OPTS[o][0]} ×`;
      chip.addEventListener("click", () => { ex.combo_toggle_option(o); syncAll(); });
      tagsRow.appendChild(chip);
    }
  }
  document.getElementById("comboCount").textContent = `${selCnt} SELECTED`;
  comboPop.classList.toggle("open", cbOpen);
  if (cbOpen) {
    comboHdr.textContent = `FUZZY FILTER: ${cbFcnt} / 12 MATCHES`;
    comboList.innerHTML = "";
    const vis = Math.min(cbFcnt, 6);
    for (let r = 0; r < vis; r++) {
      const opt = rdU32(1152, 8 + r);
      const isSel = (cbMask & (1 << opt)) !== 0;
      const item = document.createElement("div");
      item.className = `combo-item ${r === cbHi ? "hi" : ""}`;
      item.innerHTML = `<span>${isSel ? "☑" : "☐"} ${COMBO_OPTS[opt][0]}</span><span class="cat mono">${COMBO_OPTS[opt][1]}</span>`;
      item.addEventListener("pointerdown", (e) => { e.preventDefault(); ex.combo_toggle_option(opt); syncAll(); });
      comboList.appendChild(item);
    }
  }

  // Checks & Radios
  for (let c = 0; c < 3; c++) {
    const st = rdU32(1344, c);
    const ui = checkEls[c];
    ui.box.className = `chk-box mono ${st !== 0 ? "on" : ""}`;
    ui.box.textContent = st === 1 ? "✓" : st === 2 ? "−" : "";
    ui.row.setAttribute("aria-checked", st === 2 ? "mixed" : String(st === 1));
  }
  const radSel = rdU32(1344, 12);
  radioEls.forEach((ui, r) => {
    ui.row.classList.toggle("sel", r === radSel);
    ui.dot.classList.toggle("sel", r === radSel);
    ui.row.tabIndex = r === radSel ? 0 : -1;
    ui.row.setAttribute("aria-checked", String(r === radSel));
  });

  document.getElementById("footerStatus").textContent =
    invCnt === 0
      ? `${selCnt} shader ${selCnt === 1 ? "pass" : "passes"} · ${subCnt} applied`
      : `Check ${invCnt} ${invCnt === 1 ? "field" : "fields"} to apply`;
  const subBtn = document.getElementById("submitBtn");
  subBtn.textContent = invCnt ? "Review errors" : subFlash > 0.1 ? "Applied" : "Apply changes";
  subBtn.className = `btn ${invCnt ? "blocked" : subFlash > 0.1 ? "saved" : "primary"}`;
}

syncAll();
let lastT = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  ex.step_form(dt);
  if (document.getElementById("submitBtn").classList.contains("saved") && rdF32(0, 8) <= 0.1) syncAll();
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
