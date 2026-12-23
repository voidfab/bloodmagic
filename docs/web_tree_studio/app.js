(() => {
  "use strict";

  const ROW_H = 26;
  const NO_NODE = 0xffffffff;
  const FLAG_EXPANDED = 1;
  const FLAG_SELECTED = 2;
  const FLAG_DIR = 4;
  const FLAG_MATCHED = 8;
  const FLAG_ANCESTOR = 16;

  const ERR_NAMES = {
    0: "OK",
    1: "ARENA_FULL",
    2: "INVALID_NODE",
    3: "SELF_MOVE (rejected)",
    4: "CYCLE_DETECTED (rejected)",
    5: "NOT_DIRECTORY (rejected)",
  };

  const els = {
    filterInput: document.getElementById("filterInput"),
    btnClear: document.getElementById("btnClear"),
    btnExpandAll: document.getElementById("btnExpandAll"),
    btnCollapseAll: document.getElementById("btnCollapseAll"),
    sizeSelect: document.getElementById("sizeSelect"),
    btnReset: document.getElementById("btnReset"),
    btnSetSrc: document.getElementById("btnSetSrc"),
    btnSetTgt: document.getElementById("btnSetTgt"),
    btnBefore: document.getElementById("btnBefore"),
    btnInside: document.getElementById("btnInside"),
    btnAfter: document.getElementById("btnAfter"),
    srcBadge: document.getElementById("srcBadge"),
    tgtBadge: document.getElementById("tgtBadge"),
    statusMsg: document.getElementById("statusMsg"),
    statNodes: document.getElementById("statNodes"),
    statVisible: document.getElementById("statVisible"),
    statDom: document.getElementById("statDom"),
    statMatches: document.getElementById("statMatches"),
    statSelected: document.getElementById("statSelected"),
    statWasm: document.getElementById("statWasm"),
    viewport: document.getElementById("viewport"),
    spacer: document.getElementById("spacer"),
    rowLayer: document.getElementById("rowLayer"),
  };

  const dec = new TextDecoder();
  const enc = new TextEncoder();

  let wasm = null;
  let memory = null;
  let srcId = NO_NODE;
  let tgtId = NO_NODE;
  let rafPending = false;

  function readName(id) {
    const off = wasm.get_node_meta(id, 3);
    const len = wasm.get_node_meta(id, 4);
    const ptr = wasm.get_pool_ptr();
    const bytes = new Uint8Array(memory.buffer, ptr + off, len);
    return dec.decode(bytes);
  }

  function setStatus(text, isErr) {
    els.statusMsg.textContent = text;
    els.statusMsg.className = isErr ? "status err" : "status";
  }

  function updateBadges() {
    els.srcBadge.textContent = srcId === NO_NODE ? "none" : `#${srcId} ${readName(srcId)}`;
    els.tgtBadge.textContent = tgtId === NO_NODE ? "none" : `#${tgtId} ${readName(tgtId)}`;
  }

  function updateTelemetry(domCount) {
    els.statNodes.textContent = wasm.get_node_count().toLocaleString();
    els.statVisible.textContent = wasm.get_visible_count().toLocaleString();
    els.statDom.textContent = String(domCount);
    els.statMatches.textContent = wasm.get_match_count().toLocaleString();
    els.statSelected.textContent = wasm.get_selected_count().toLocaleString();
  }

  function render() {
    rafPending = false;
    if (!wasm) return;
    const total = wasm.get_visible_count();
    els.spacer.style.height = `${total * ROW_H}px`;

    const scrollTop = els.viewport.scrollTop;
    const viewH = els.viewport.clientHeight || 420;
    const start = Math.max(0, Math.floor(scrollTop / ROW_H) - 2);
    const end = Math.min(total, Math.ceil((scrollTop + viewH) / ROW_H) + 3);
    const focusId = wasm.get_focus_id();

    els.rowLayer.style.transform = `translateY(${start * ROW_H}px)`;
    const frag = document.createDocumentFragment();

    for (let i = start; i < end; i++) {
      const id = wasm.get_visible_id(i);
      if (id === NO_NODE) continue;
      const depth = wasm.get_node_meta(id, 1);
      const flags = wasm.get_node_meta(id, 2);
      const isDir = (flags & FLAG_DIR) !== 0;
      const isExp = (flags & FLAG_EXPANDED) !== 0;
      const isSel = (flags & FLAG_SELECTED) !== 0;
      const isMatch = (flags & FLAG_MATCHED) !== 0;
      const isAnc = (flags & FLAG_ANCESTOR) !== 0;

      const row = document.createElement("div");
      row.className = "row";
      if (id === focusId) row.classList.add("focused");
      if (isSel) row.classList.add("selected");
      if (isMatch) row.classList.add("matched");
      else if (isAnc) row.classList.add("ancestor");
      row.style.paddingLeft = `${8 + depth * 18}px`;
      row.dataset.id = String(id);

      const chev = document.createElement("span");
      chev.className = "chevron";
      chev.textContent = isDir ? (isExp || isAnc ? "▾" : "▸") : "·";
      chev.dataset.chev = "1";

      const tag = document.createElement("span");
      tag.className = isDir ? "kind-tag" : "kind-tag file";
      tag.textContent = isDir ? "D" : "F";

      const name = document.createElement("span");
      name.className = "name";
      name.textContent = readName(id);

      const meta = document.createElement("span");
      meta.className = "meta-id";
      meta.textContent = `#${id}`;

      row.appendChild(chev);
      row.appendChild(tag);
      row.appendChild(name);
      row.appendChild(meta);
      frag.appendChild(row);
    }

    els.rowLayer.replaceChildren(frag);
    updateTelemetry(end - start);
  }

  function scheduleRender() {
    if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(render);
    }
  }

  function applyFilter() {
    const q = els.filterInput.value.trim();
    const ptr = wasm.get_query_buf_ptr();
    const encoded = enc.encode(q.slice(0, 64));
    new Uint8Array(memory.buffer, ptr, 64).fill(0);
    new Uint8Array(memory.buffer, ptr, encoded.length).set(encoded);
    const t0 = performance.now();
    wasm.set_filter(encoded.length);
    const dt = ((performance.now() - t0) * 1000).toFixed(0);
    els.viewport.scrollTop = 0;
    setStatus(q ? `FILTER "${q}" (${dt} us)` : "READY", false);
    render();
  }

  function doMove(pos, label) {
    if (srcId === NO_NODE || tgtId === NO_NODE) {
      setStatus("Pick Src and Target first", true);
      return;
    }
    const err = wasm.move_node(srcId, tgtId, pos);
    if (err === 0) {
      setStatus(`MOVED #${srcId} ${label} #${tgtId}`, false);
    } else {
      setStatus(ERR_NAMES[err] || `ERR_${err}`, true);
    }
    render();
  }

  function scrollFocusIntoView() {
    const fid = wasm.get_focus_id();
    const total = wasm.get_visible_count();
    for (let i = 0; i < total; i++) {
      if (wasm.get_visible_id(i) === fid) {
        const y = i * ROW_H;
        const top = els.viewport.scrollTop;
        const h = els.viewport.clientHeight || 420;
        if (y < top) els.viewport.scrollTop = y;
        else if (y + ROW_H > top + h) els.viewport.scrollTop = y + ROW_H - h;
        break;
      }
    }
  }

  function wireEvents() {
    els.viewport.addEventListener("scroll", scheduleRender, { passive: true });
    window.addEventListener("resize", scheduleRender);

    els.filterInput.addEventListener("input", applyFilter);
    els.btnClear.addEventListener("click", () => {
      els.filterInput.value = "";
      wasm.clear_filter();
      setStatus("FILTER CLEARED", false);
      render();
    });

    els.btnExpandAll.addEventListener("click", () => {
      wasm.expand_all();
      setStatus("EXPANDED ALL", false);
      render();
    });

    els.btnCollapseAll.addEventListener("click", () => {
      wasm.collapse_all();
      els.viewport.scrollTop = 0;
      setStatus("COLLAPSED ALL", false);
      render();
    });

    els.btnReset.addEventListener("click", () => {
      const n = Number(els.sizeSelect.value) || 1200;
      wasm.seed_tree(n);
      els.filterInput.value = "";
      srcId = 2 < wasm.get_node_count() ? 2 : 0;
      tgtId = 1 < wasm.get_node_count() ? 1 : 0;
      els.viewport.scrollTop = 0;
      updateBadges();
      setStatus(`SEEDED ${wasm.get_node_count()} NODES`, false);
      render();
    });

    els.btnSetSrc.addEventListener("click", () => {
      srcId = wasm.get_focus_id();
      updateBadges();
    });
    els.btnSetTgt.addEventListener("click", () => {
      tgtId = wasm.get_focus_id();
      updateBadges();
    });
    els.btnBefore.addEventListener("click", () => doMove(0, "BEFORE"));
    els.btnInside.addEventListener("click", () => doMove(1, "INSIDE"));
    els.btnAfter.addEventListener("click", () => doMove(2, "AFTER"));

    els.rowLayer.addEventListener("click", (ev) => {
      const row = ev.target.closest(".row");
      if (!row) return;
      const id = Number(row.dataset.id);
      if (ev.target.dataset.chev === "1") {
        wasm.toggle_expand(id);
      } else if (ev.shiftKey) {
        wasm.select_range(id);
      } else if (ev.metaKey || ev.ctrlKey) {
        wasm.select_toggle(id);
      } else {
        wasm.select_single(id);
      }
      els.viewport.focus({ preventScroll: true });
      render();
    });

    els.rowLayer.addEventListener("dblclick", (ev) => {
      const row = ev.target.closest(".row");
      if (!row) return;
      wasm.toggle_expand(Number(row.dataset.id));
      render();
    });

    els.viewport.addEventListener("keydown", (ev) => {
      const map = {
        ArrowUp: 0,
        ArrowDown: 1,
        ArrowLeft: 2,
        ArrowRight: 3,
        Home: 4,
        End: 5,
        " ": 6,
      };
      if (!(ev.key in map)) return;
      ev.preventDefault();
      wasm.handle_key(map[ev.key]);
      scrollFocusIntoView();
      render();
    });
  }

  async function boot() {
    const resp = await fetch("tree_studio.wasm");
    const bytes = await resp.arrayBuffer();
    els.statWasm.textContent = `${(bytes.byteLength / 1024).toFixed(1)} KB`;
    const { instance } = await WebAssembly.instantiate(bytes, {});
    wasm = instance.exports;
    memory = wasm.memory;
    wasm.init_tree();
    srcId = 2;
    tgtId = 1;
    updateBadges();
    wireEvents();
    render();
  }

  boot().catch((err) => {
    setStatus(`LOAD ERROR: ${err.message}`, true);
  });
})();
