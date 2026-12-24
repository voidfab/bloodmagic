const LABELS = [
  "", "AppRoot", "TopToolbar", "Nav.Dashboard", "Nav.Shaders", "Nav.Audio",
  "HeroCard", "Hero.Heading", "Hero.MutedNote", "ClipHost", "ClippedBadge",
  "ActionCard", "Btn.Save", "Btn.Export", "", "Slider.Gain",
  "Modal.Cancel", "Modal.Apply", "Modal.Close"
];
const AUDIT_NAMES = ["OVERLAP", "CLIP", "CONTRAST", "FOCUS"];
const AUDIT_MSG = [
  "Sibling controls overlap",
  "Child overflows clip bounds",
  "WCAG AA contrast below 4.5:1",
  "Focusable control lacks label"
];

const OFF_BOX = 0x0100;
const OFF_NODES = 0x0200;
const OFF_AUDIT = 0x0800;
const OFF_TABS = 0x0b00;
const OFF_HIST = 0x0e00;
const NODE_STRIDE = 12;
const AUD_STRIDE = 8;
const TAB_STRIDE = 8;

const stage = document.getElementById("stage");
const ctx = stage.getContext("2d");
const dock = document.getElementById("dock");
const dockBody = document.getElementById("dock-body");
const wasmResp = await fetch("devtools_studio.wasm");
const wasmBytes = await wasmResp.arrayBuffer();
const { instance } = await WebAssembly.instantiate(wasmBytes, {});
const ex = instance.exports;
const mem = ex.memory;
ex.init_devtools();
const BASE = ex.get_state_ptr();

document.getElementById("wasm-pill").textContent =
  `Blood WASM ${(wasmBytes.byteLength / 1024).toFixed(1)} KB · 0 imports`;

const hdr = () => new Uint32Array(mem.buffer, BASE, 32);
const boxArr = () => new Float32Array(mem.buffer, BASE + OFF_BOX, 16);
const nodeF = () => new Float32Array(mem.buffer, BASE + OFF_NODES, 18 * NODE_STRIDE);
const nodeU = () => new Uint32Array(mem.buffer, BASE + OFF_NODES, 18 * NODE_STRIDE);
const audF = () => new Float32Array(mem.buffer, BASE + OFF_AUDIT, 16 * AUD_STRIDE);
const audU = () => new Uint32Array(mem.buffer, BASE + OFF_AUDIT, 16 * AUD_STRIDE);
const tabF = () => new Float32Array(mem.buffer, BASE + OFF_TABS, 16 * TAB_STRIDE);
const tabU = () => new Uint32Array(mem.buffer, BASE + OFF_TABS, 16 * TAB_STRIDE);
const histU = () => new Uint32Array(mem.buffer, BASE + OFF_HIST, 120 * 4);

const { palette } = StudioUI;
function themePalette(tid) {
  if (tid === 1) return { bg: "#eef2f7", surf: "#ffffff", elev: "#f1f5f9", bord: "#cbd5e1", txt: "#0f172a", muted: "#475569", lowFg: "#d5dce6", acc: "#0284c7", ok: "#059669", warn: "#d97706", err: "#e11d48" };
  if (tid === 2) return { bg: "#000000", surf: "#09090b", elev: "#18181b", bord: "#facc15", txt: "#ffffff", muted: "#e4e4e7", lowFg: "#3f3f46", acc: "#22d3ee", ok: "#4ade80", warn: "#facc15", err: "#fb7185" };
  return {
    bg: palette.bed, surf: palette.face, elev: palette.raised, bord: palette.rule,
    txt: palette.ink, muted: palette.muted, acc: palette.signal,
    ok: palette.ok, warn: palette.warn, err: palette.fault,
    lowFg: "#292f34" // Deliberately low contrast for the audit sample.
  };
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  StudioUI.panelPath(c, x, y, w, h, r);
}

function drawStage() {
  const h = hdr();
  const open = h[1] !== 0;
  const mode = h[2];
  const fix = h[3] !== 0;
  const modal = h[4] !== 0;
  const tid = h[5];
  const sel = h[6];
  const pal = themePalette(tid);

  document.body.className = tid === 1 ? "theme-paper" : tid === 2 ? "theme-hicon" : "";
  document.getElementById("btn-toggle").classList.toggle("active", open);
  document.getElementById("btn-modal").classList.toggle("active", modal);
  dock.style.display = open ? "flex" : "none";
  document.querySelector("main").classList.toggle("collapsed", !open);
  document.querySelectorAll(".tabs button").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.mode) === mode);
  });

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, stage.width, stage.height);
  ctx.strokeStyle = tid === 1 ? "rgba(15,23,42,0.06)" : "rgba(157,167,170,0.10)";
  ctx.lineWidth = 1;
  for (let gx = 0; gx < stage.width; gx += 32) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, stage.height); ctx.stroke(); }
  for (let gy = 0; gy < stage.height; gy += 32) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(stage.width, gy); ctx.stroke(); }

  const nf = nodeF();
  const nu = nodeU();
  const drawBox = (idx, fill, stroke, rad = 8) => {
    const b = idx * NODE_STRIDE;
    const x = nf[b], y = nf[b + 1], w = nf[b + 2], hh = nf[b + 3];
    roundRect(ctx, x, y, w, hh, rad);
    ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
    return { x, y, w, h: hh };
  };

  // Toolbar
  drawBox(1, pal.surf, pal.bord, 0);
  drawBox(2, pal.elev, pal.bord, 6);
  drawBox(3, pal.elev, pal.bord, 6);
  drawBox(4, pal.elev, pal.bord, 6);
  ctx.font = "600 12px JetBrains Mono, monospace";
  ctx.fillStyle = pal.txt;
  ctx.fillText("Dashboard", 42, 26);
  ctx.fillStyle = pal.muted;
  ctx.fillText("Shaders", 174, 26);
  ctx.fillText("Audio", 282, 26);

  // Hero card
  drawBox(5, pal.surf, pal.bord, 12);
  ctx.font = '600 17px "IBM Plex Sans Condensed", sans-serif';
  ctx.fillStyle = pal.txt;
  ctx.fillText("SAMPLE SURFACE   /   INSPECT TARGET", 46, 104);
  ctx.font = "500 12px JetBrains Mono, monospace";
  ctx.fillStyle = fix ? pal.ok : pal.lowFg;
  ctx.fillText(fix ? "Contrast corrected" : "Low-contrast caption (audit target)", 46, 136);
  drawBox(8, pal.elev, pal.bord, 8);
  const badge = drawBox(9, fix ? "rgba(16,185,129,.22)" : "rgba(245,158,11,.22)", fix ? pal.ok : pal.warn, 6);
  ctx.fillStyle = pal.txt;
  ctx.font = "600 11px JetBrains Mono, monospace";
  ctx.fillText(fix ? "Badge fits ClipHost" : "Overflowing ClipHost Badge >>", badge.x + 12, badge.y + 18);

  // Action card
  drawBox(10, pal.surf, pal.bord, 12);
  ctx.font = '600 16px "IBM Plex Sans Condensed", sans-serif';
  ctx.fillStyle = pal.txt;
  ctx.fillText("CONTROL GROUP   /   HIT TARGETS", 46, 298);
  const btnSave = drawBox(11, pal.txt, pal.bord, 8);
  ctx.fillStyle = pal.bg;
  ctx.font = "700 12px Inter, sans-serif";
  ctx.fillText("Save Scene", btnSave.x + 28, btnSave.y + 23);
  const btnExp = drawBox(12, pal.elev, pal.bord, 8);
  ctx.fillStyle = pal.txt;
  ctx.fillText("Export App", btnExp.x + 30, btnExp.y + 23);
  const btnUl = drawBox(13, pal.elev, pal.bord, 8);
  ctx.strokeStyle = pal.acc; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(btnUl.x + 24, btnUl.y + 19, 6, 0, Math.PI * 2); ctx.stroke();
  ctx.font = "500 11px JetBrains Mono, monospace";
  ctx.fillStyle = fix ? pal.ok : pal.warn;
  ctx.fillText(fix ? "Labeled icon btn" : "<- Unlabeled focusable", btnUl.x + 56, btnUl.y + 23);
  const sld = drawBox(14, pal.elev, pal.bord, 6);
  ctx.fillStyle = pal.acc; roundRect(ctx, sld.x + 10, sld.y + 10, 210, 5, 3); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(sld.x + 220, sld.y + 12, 7, 0, Math.PI * 2); ctx.fill();

  // Bottom mini sparkline
  roundRect(ctx, 24, 438, 608, 100, 10);
  ctx.fillStyle = pal.surf; ctx.fill(); ctx.strokeStyle = pal.bord; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = pal.muted; ctx.font = "600 11px JetBrains Mono, monospace";
  ctx.fillText(`120-FRAME ROLLING BUDGET (p50 ${(h[20]/1000).toFixed(2)}ms · p95 ${(h[21]/1000).toFixed(2)}ms · p99 ${(h[22]/1000).toFixed(2)}ms · >16.67ms: ${h[24]})`, 42, 460);
  const hs = histU();
  for (let i = 0; i < 120; i++) {
    const tot = hs[i * 4 + 3];
    const bh = Math.min(1, tot / 22000) * 58;
    ctx.fillStyle = tot > 16670 ? pal.err : pal.ok;
    ctx.fillRect(42 + i * 4.75, 526 - bh, 3.2, bh);
  }
  const by = 526 - (16670 / 22000) * 58;
  ctx.setLineDash([5, 4]); ctx.strokeStyle = pal.err; ctx.beginPath(); ctx.moveTo(42, by); ctx.lineTo(612, by); ctx.stroke(); ctx.setLineDash([]);

  // Modal Trap Dialog
  if (modal) {
    ctx.fillStyle = "rgba(4,7,14,0.58)";
    ctx.fillRect(0, 0, stage.width, stage.height);
    roundRect(ctx, 198, 166, 332, 180, 14);
    ctx.fillStyle = pal.elev; ctx.fill(); ctx.strokeStyle = pal.acc; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = pal.txt; ctx.font = '600 17px "IBM Plex Sans Condensed", sans-serif';
    ctx.fillText("MODAL FOCUS TRAP", 224, 200);
    ctx.fillStyle = pal.muted; ctx.font = "12px JetBrains Mono, monospace";
    ctx.fillText("Tab cycles strictly inside scope #200", 224, 224);
    ctx.fillStyle = pal.err; ctx.fillText("Press [M] to release modal trap", 224, 248);
    for (const [id, lbl, bg, fg] of [[15, "Cancel", pal.surf, pal.txt], [16, "Apply", pal.txt, pal.bg], [17, "Close", pal.surf, pal.txt]]) {
      const r = drawBox(id, bg, pal.bord, 7);
      ctx.fillStyle = fg; ctx.font = "600 12px Inter, sans-serif";
      ctx.fillText(lbl, r.x + 18, r.y + 21);
    }
  }

  // DevTools Overlays on Stage
  if (open) {
    if (mode === 0) {
      const bx = boxArr();
      ctx.fillStyle = pal.warn + "38"; ctx.fillRect(bx[0], bx[1], bx[2], bx[3]);
      ctx.fillStyle = pal.ok + "38"; ctx.fillRect(bx[8], bx[9], bx[10], bx[11]);
      ctx.fillStyle = pal.acc + "40"; ctx.fillRect(bx[12], bx[13], bx[14], bx[15]);
      ctx.setLineDash([4, 3]); ctx.strokeStyle = pal.warn; ctx.strokeRect(bx[0], bx[1], bx[2], bx[3]);
      ctx.setLineDash([]); ctx.strokeStyle = pal.acc; ctx.lineWidth = 1.5; ctx.strokeRect(bx[4], bx[5], bx[6], bx[7]);
      const lbl = `${LABELS[nu[sel * NODE_STRIDE + 10]] || "node"} ${Math.round(bx[6])}x${Math.round(bx[7])}`;
      roundRect(ctx, bx[4], Math.max(8, bx[5] - 28), lbl.length * 7.4 + 18, 22, 6);
      ctx.fillStyle = pal.elev; ctx.fill(); ctx.strokeStyle = pal.acc; ctx.stroke();
      ctx.fillStyle = pal.acc; ctx.font = "600 11px JetBrains Mono, monospace";
      ctx.fillText(lbl, bx[4] + 9, Math.max(23, bx[5] - 13));
    } else if (mode === 1) {
      const tf = tabF(), tu = tabU();
      const cnt = h[17];
      const lcol = modal ? pal.err : pal.acc;
      if (modal) { ctx.setLineDash([7, 4]); ctx.strokeStyle = pal.err; ctx.lineWidth = 2; ctx.strokeRect(190, 158, 348, 196); ctx.setLineDash([]); }
      for (let i = 0; i + 1 < cnt; i++) {
        const a = i * TAB_STRIDE, b = (i + 1) * TAB_STRIDE;
        const ax = tf[a] + tf[a + 2] / 2, ay = tf[a + 1] + tf[a + 3] / 2;
        const bx = tf[b] + tf[b + 2] / 2, by = tf[b + 1] + tf[b + 3] / 2;
        ctx.strokeStyle = lcol; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      }
      for (let i = 0; i < cnt; i++) {
        const o = i * TAB_STRIDE;
        const isFoc = tu[o + 6] !== 0;
        ctx.setLineDash(isFoc ? [] : [4, 3]); ctx.strokeStyle = isFoc ? pal.ok : lcol; ctx.lineWidth = isFoc ? 2.5 : 1.5;
        ctx.strokeRect(tf[o], tf[o + 1], tf[o + 2], tf[o + 3]);
        ctx.setLineDash([]);
        ctx.fillStyle = isFoc ? pal.ok : lcol;
        ctx.beginPath(); ctx.arc(tf[o], tf[o + 1], 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#06101b"; ctx.font = "700 11px JetBrains Mono, monospace";
        ctx.fillText(String(tu[o + 4]), tf[o] - 3.5, tf[o + 1] + 4);
      }
    } else if (mode === 2) {
      const af = audF(), au = audU();
      for (let i = 0; i < h[10]; i++) {
        const o = i * AUD_STRIDE;
        const err = au[o + 5] >= 3;
        ctx.fillStyle = err ? "rgba(244,63,94,.24)" : "rgba(245,158,11,.20)";
        ctx.fillRect(af[o], af[o + 1], af[o + 2], af[o + 3]);
        ctx.setLineDash([5, 3]); ctx.strokeStyle = err ? pal.err : pal.warn; ctx.lineWidth = 2;
        ctx.strokeRect(af[o], af[o + 1], af[o + 2], af[o + 3]); ctx.setLineDash([]);
      }
    }
  }

  // Status bar
  document.getElementById("st-selected").textContent = `Selected: #${sel} ${LABELS[nu[sel * NODE_STRIDE + 10]] || "(unlabeled)"}`;
  document.getElementById("st-audit").textContent = `Audit: ${h[10]} issues (${h[11]} err, ${h[12]} warn)`;
  document.getElementById("st-focus").textContent = `Focus: #${h[8]} (${modal ? "TRAPPED" : "global"}, ${h[17]} stops)`;
  document.getElementById("st-perf").textContent = `Perf: p50 ${(h[20]/1000).toFixed(2)}ms · p99 ${(h[22]/1000).toFixed(2)}ms`;

  renderDock(h, mode, fix, sel, pal);
}

function renderDock(h, mode, fix, sel, pal) {
  if (mode === 0) {
    const bx = boxArr(), nu = nodeU(), b = sel * NODE_STRIDE;
    const m = nu[b + 8], p = nu[b + 9];
    dockBody.innerHTML = `
      <div class="card"><h3>Box Model (Margin / Border / Padding / Content)</h3>
        <div class="bm-m"><span class="bm-lbl">margin ${m}px</span>
          <div class="bm-b"><span class="bm-lbl">border 1px</span>
            <div class="bm-p"><span class="bm-lbl">pad ${p}px</span>
              <div class="bm-c">${Math.round(bx[14])} × ${Math.round(bx[15])}</div>
            </div>
          </div>
        </div>
      </div>
      <div class="card"><h3>Computed Properties</h3>
        <div class="kv"><span>Node</span><span>#${sel} ${LABELS[nu[b + 10]] || "(unlabeled)"}</span></div>
        <div class="kv"><span>Rect</span><span>(${Math.round(bx[4])}, ${Math.round(bx[5])}, ${Math.round(bx[6])}, ${Math.round(bx[7])})</span></div>
        <div class="kv"><span>z-index</span><span>${nu[b + 4]}</span></div>
        <div class="kv"><span>focus_id</span><span>${nu[b + 7] || "none"}</span></div>
        <div class="kv"><span>margin / padding</span><span>${m}px / ${p}px</span></div>
      </div>`;
  } else if (mode === 1) {
    const tu = tabU();
    let rows = "";
    for (let i = 0; i < h[17]; i++) {
      const o = i * TAB_STRIDE;
      const foc = tu[o + 6] !== 0;
      rows += `<div class="stop-row ${foc ? "foc" : ""}"><span>#${tu[o + 4]}  focus_id=${tu[o + 5]}</span><span>tab=${tu[o + 7]}</span></div>`;
    }
    dockBody.innerHTML = `
      <div class="card"><h3>${h[9] ? "Modal Focus Trap Active (#200)" : "FocusTree Tab Order"}</h3>
        <div class="kv"><span>Reachable stops</span><span>${h[17]}</span></div>
        <div class="kv"><span>Focused ID</span><span>#${h[8]}</span></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:7px">${rows}</div>`;
  } else if (mode === 2) {
    const au = audU();
    let list = "";
    if (h[10] === 0) {
      list = `<div class="card" style="border-color:var(--ok)"><strong style="color:var(--ok)">All checks passed!</strong><p style="font-size:12px;color:var(--muted);margin:6px 0 0">Zero overlaps, zero clips, WCAG AA ≥ 4.5:1, all focusables labeled.</p></div>`;
    } else {
      for (let i = 0; i < h[10]; i++) {
        const o = i * AUD_STRIDE;
        const kind = au[o + 4], sev = au[o + 5], na = au[o + 6], met = au[o + 7];
        const extra = kind === 2 ? ` (${(met / 100).toFixed(2)}:1)` : kind === 0 ? ` (${met} px²)` : kind === 1 ? ` (+${met}px)` : "";
        list += `<div class="issue ${sev >= 3 ? "err" : "warn"}"><div class="kind">${AUDIT_NAMES[kind]} · node #${na}${extra}</div><div style="color:var(--muted);margin-top:3px">${AUDIT_MSG[kind]}</div></div>`;
      }
    }
    dockBody.innerHTML = `
      <div class="card" style="border-color:${h[10] === 0 ? "var(--ok)" : "var(--err)"}"><h3>Automated Layout & WCAG Audit</h3>
        <div class="kv"><span>Errors / Warnings</span><span>${h[11]} / ${h[12]}</span></div>
        <div class="kv"><span>Overlap / Clip / WCAG / Focus</span><span>${h[13]} / ${h[14]} / ${h[15]} / ${h[16]}</span></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">${list}</div>
      <button id="btn-fix" class="${fix ? "ok" : "active"}" style="padding:10px;width:100%">${fix ? "Revert Fix Preview [F]" : "Apply One-Click Fix Preview [F]"}</button>`;
    document.getElementById("btn-fix").onclick = () => { ex.toggle_fix_preview(); drawStage(); };
  } else {
    dockBody.innerHTML = `
      <div class="card"><h3>120-Frame GPU Budget Waterfall</h3>
        <div class="kv"><span>p50 / p95 / p99</span><span>${(h[20]/1000).toFixed(2)} / ${(h[21]/1000).toFixed(2)} / ${(h[22]/1000).toFixed(2)} ms</span></div>
        <div class="kv"><span>Mean GPU</span><span>${(h[23]/1000).toFixed(2)} ms</span></div>
        <div class="kv"><span>> 16.67ms breaches</span><span style="color:${h[24] ? "var(--warn)" : "var(--ok)"}">${h[24]}</span></div>
        <div class="kv"><span>Steady-state heap_allocs</span><span style="color:var(--ok)">0</span></div>
      </div>
      <canvas id="waterfall" width="340" height="190"></canvas>
      <button id="btn-spike" style="width:100%">Inject Frame Spike (19.2 ms)</button>`;
    const wf = document.getElementById("waterfall").getContext("2d");
    const hs = histU();
    wf.fillStyle = pal.bg; wf.fillRect(0, 0, 340, 190);
    for (let i = 0; i < 120; i++) {
      const lay = hs[i * 4], pnt = hs[i * 4 + 1], gpu = hs[i * 4 + 2], tot = hs[i * 4 + 3];
      const x = 8 + i * 2.7;
      const hl = (lay / 22000) * 165, hp = (pnt / 22000) * 165, hg = (gpu / 22000) * 165;
      wf.fillStyle = pal.acc; wf.fillRect(x, 180 - hl, 1.9, hl);
      wf.fillStyle = pal.muted; wf.fillRect(x, 180 - hl - hp, 1.9, hp);
      wf.fillStyle = tot > 16670 ? pal.err : pal.ok; wf.fillRect(x, 180 - hl - hp - hg, 1.9, hg);
    }
    const by = 180 - (16670 / 22000) * 165;
    wf.setLineDash([4, 3]); wf.strokeStyle = pal.err; wf.beginPath(); wf.moveTo(8, by); wf.lineTo(332, by); wf.stroke(); wf.setLineDash([]);
    document.getElementById("btn-spike").onclick = () => { ex.record_frame(190, 340, 18700); drawStage(); };
  }
}

stage.addEventListener("click", (e) => {
  const r = stage.getBoundingClientRect();
  const px = (e.clientX - r.left) * (stage.width / r.width);
  const py = (e.clientY - r.top) * (stage.height / r.height);
  ex.pick_node(px, py);
  drawStage();
});
document.getElementById("btn-toggle").onclick = () => { ex.toggle_overlay(); drawStage(); };
document.getElementById("btn-modal").onclick = () => { ex.toggle_modal_trap(); drawStage(); };
document.getElementById("btn-tab").onclick = () => { ex.handle_tab(0); drawStage(); };
document.getElementById("btn-theme").onclick = () => { ex.cycle_theme(); drawStage(); };
document.querySelectorAll(".tabs button").forEach((b) => {
  b.onclick = () => { ex.set_mode(Number(b.dataset.mode)); drawStage(); };
});
window.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "i") { e.preventDefault(); ex.toggle_overlay(); drawStage(); }
  else if (e.key === "f" || e.key === "F") { ex.toggle_fix_preview(); drawStage(); }
  else if (e.key === "m" || e.key === "M") { ex.toggle_modal_trap(); drawStage(); }
  else if (e.key === "t" || e.key === "T") { ex.cycle_theme(); drawStage(); }
  else if (e.key === "Tab") { e.preventDefault(); ex.handle_tab(e.shiftKey ? 1 : 0); drawStage(); }
  else if (["1", "2", "3", "4"].includes(e.key)) { ex.set_mode(Number(e.key) - 1); drawStage(); }
});

await StudioUI.loadFonts();
drawStage();
