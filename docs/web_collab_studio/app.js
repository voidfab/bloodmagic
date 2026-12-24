(() => {
  "use strict";

  const { palette } = StudioUI;
  const PALETTE = [palette.warn, palette.info, palette.ok, palette.fault, "#c3afd5", palette.signal];
  const TAGS = ["Idea", "Note", "CRDT", "Sync", "Edge", "Spec", "Ping", "Ship", "Fix", "Lock"];
  const KIND_NAMES = ["INS", "DEL", "CUR", "SHP+", "SHP×"];
  const SHAPE_NAMES = ["Note", "Card", "Node", "Pill"];

  const dec = new TextDecoder();
  const $ = (id) => document.getElementById(id);

  let e = null;
  let wasmBytes = 0;
  let importCount = 0;
  let drainTimer = null;
  let nextTag = 4;

  const editors = [$("a-editor"), $("b-editor")];
  const mirrors = [$("a-mirror"), $("b-mirror")];
  const boards = [$("a-board"), $("b-board")];
  const statsEls = [$("a-stats"), $("b-stats")];
  const hashEls = [$("a-hash"), $("b-hash")];
  const rcurEls = [$("a-rcur"), $("b-rcur")];

  const prevCPs = [[], []];
  const lastLocalCur = [-1, -1];
  let dragState = null;

  const chkPart = $("chk-part");
  const chkReord = $("chk-reord");
  const chkDup = $("chk-dup");
  const rngLat = $("rng-lat");

  function hex32(n) {
    return "0x" + (n >>> 0).toString(16).toUpperCase().padStart(8, "0");
  }

  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function readText(peer) {
    const cap = 4096;
    const ptr = e.blood_alloc(cap, 1) >>> 0;
    if (!ptr) return "";
    const n = e.collab_read_text(peer, ptr, cap) >>> 0;
    const slice = new Uint8Array(e.memory.buffer, ptr, n).slice();
    e.blood_free(ptr, cap);
    return dec.decode(slice);
  }

  function utf16ToCpIndex(str, utf16Pos) {
    let cp = 0;
    for (let i = 0; i < utf16Pos && i < str.length; ) {
      const code = str.codePointAt(i);
      i += code > 0xffff ? 2 : 1;
      cp++;
    }
    return cp;
  }

  function syncNetFlags() {
    const part = chkPart.checked ? 1 : 0;
    const reord = chkReord.checked ? 1 : 0;
    const dup = chkDup.checked ? 1 : 0;
    const lat = parseInt(rngLat.value, 10) || 0;
    e.collab_set_net_flags(part, reord, dup, lat);
    $("lbl-part").classList.toggle("active", part === 1);
    $("lbl-reord").classList.toggle("active", reord === 1);
    $("lbl-dup").classList.toggle("active", dup === 1);
    $("lat-val").textContent = lat + "ms";
    scheduleDrain();
    render();
  }

  function scheduleDrain() {
    if (drainTimer) {
      clearTimeout(drainTimer);
      drainTimer = null;
    }
    if (!e || chkPart.checked) return;
    if ((e.collab_in_flight() >>> 0) === 0) return;
    const lat = parseInt(rngLat.value, 10) || 0;
    if (lat === 0) {
      e.collab_heal_and_sync();
      render();
      return;
    }
    drainTimer = setTimeout(() => {
      drainTimer = null;
      if (!chkPart.checked && (e.collab_in_flight() >>> 0) > 0) {
        e.collab_deliver_next();
        render();
        scheduleDrain();
      }
    }, Math.max(25, lat));
  }

  function applyEditorDiff(peer) {
    const ed = editors[peer];
    const nextStr = ed.value;
    const nextCPs = Array.from(nextStr);
    const oldCPs = prevCPs[peer];

    let pre = 0;
    const minLen = Math.min(oldCPs.length, nextCPs.length);
    while (pre < minLen && oldCPs[pre] === nextCPs[pre]) pre++;

    let suf = 0;
    while (
      suf < oldCPs.length - pre &&
      suf < nextCPs.length - pre &&
      oldCPs[oldCPs.length - 1 - suf] === nextCPs[nextCPs.length - 1 - suf]
    ) {
      suf++;
    }

    const delCount = oldCPs.length - pre - suf;
    for (let i = 0; i < delCount; i++) {
      e.collab_delete_at(peer, pre);
    }

    const insSlice = nextCPs.slice(pre, nextCPs.length - suf);
    for (let i = 0; i < insSlice.length; i++) {
      e.collab_insert_char(peer, pre + i, insSlice[i].codePointAt(0));
    }

    const cpPos = utf16ToCpIndex(nextStr, ed.selectionStart || 0);
    lastLocalCur[peer] = cpPos;
    scheduleDrain();
    render();
  }

  function sendCursorIfChanged(peer) {
    if (!e) return;
    const ed = editors[peer];
    const cpPos = utf16ToCpIndex(ed.value, ed.selectionStart || 0);
    if (cpPos !== lastLocalCur[peer]) {
      lastLocalCur[peer] = cpPos;
      e.collab_set_cursor(peer, cpPos);
      scheduleDrain();
      render();
    }
  }

  function renderMirror(peer, text, remotePos) {
    const cps = Array.from(text);
    const clamped = Math.max(0, Math.min(cps.length, remotePos));
    const before = escapeHtml(cps.slice(0, clamped).join(""));
    const after = escapeHtml(cps.slice(clamped).join(""));
    const label = peer === 0 ? "Bob" : "Alice";
    mirrors[peer].innerHTML =
      before +
      `<span class="remote-caret" data-label="${label}"></span>` +
      after +
      (text.endsWith("\n") ? " " : "");
    mirrors[peer].scrollTop = editors[peer].scrollTop;
  }

  function renderBoard(peer) {
    const el = boards[peer];
    if (dragState && dragState.peer === peer) return;
    const count = e.collab_shape_count(peer) >>> 0;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const idTs = e.collab_shape_get(peer, i, 0) >>> 0;
      const idPeer = e.collab_shape_get(peer, i, 1) >>> 0;
      const packedMeta = e.collab_shape_get(peer, i, 4) >>> 0;
      const deleted = packedMeta & 0xff;
      if (deleted) continue;
      const kind = (packedMeta >>> 8) & 0xff;
      const color = ((packedMeta >>> 16) & 0xff) % PALETTE.length;
      const tag = (packedMeta >>> 24) & 0xff;
      const xy = e.collab_shape_get(peer, i, 5) >>> 0;
      const wh = e.collab_shape_get(peer, i, 6) >>> 0;
      const x = xy & 0xffff;
      const y = (xy >>> 16) & 0xffff;
      const w = Math.max(120, wh & 0xffff);
      const h = Math.max(140, (wh >>> 16) & 0xffff);

      const node = document.createElement("div");
      node.className = `shape kind-${kind % 4}`;
      node.style.left = (x / 10) + "%";
      node.style.top = (y / 10) + "%";
      node.style.width = (w / 10) + "%";
      node.style.height = (h / 10) + "%";
      node.style.setProperty("--swatch", PALETTE[color]);

      const top = document.createElement("div");
      top.className = "shape-top";
      const idSpan = document.createElement("span");
      idSpan.className = "shape-id";
      idSpan.textContent = `#${idTs}:${idPeer === 0 ? "A" : "B"}`;

      const btns = document.createElement("div");
      btns.className = "shape-btns";
      const colBtn = document.createElement("button");
      colBtn.className = "sbtn";
      colBtn.title = "Cycle color (LWW update)";
      colBtn.textContent = "◐";
      colBtn.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      colBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        e.collab_shape_move(peer, idTs, idPeer, kind, (color + 1) % PALETTE.length, tag, x, y, w, h);
        scheduleDrain();
        render();
      });

      const delBtn = document.createElement("button");
      delBtn.className = "sbtn";
      delBtn.title = "Delete shape (LWW tombstone)";
      delBtn.textContent = "×";
      delBtn.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      delBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        e.collab_shape_delete(peer, idTs, idPeer);
        scheduleDrain();
        render();
      });

      btns.append(colBtn, delBtn);
      top.append(idSpan, btns);

      const label = document.createElement("div");
      label.className = "shape-tag";
      const type = SHAPE_NAMES[kind % 4], name = TAGS[tag % TAGS.length];
      label.textContent = type === name ? type : `${type} · ${name}`;

      node.append(top, label);

      node.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0) return;
        const rect = el.getBoundingClientRect();
        dragState = {
          peer,
          idTs,
          idPeer,
          kind,
          color,
          tag,
          x,
          y,
          w,
          h,
          startX: ev.clientX,
          startY: ev.clientY,
          origX: x,
          origY: y,
          rectW: rect.width,
          rectH: rect.height,
          node,
        };
        node.setPointerCapture(ev.pointerId);
      });

      frag.appendChild(node);
    }
    el.replaceChildren(frag);
  }

  window.addEventListener("pointermove", (ev) => {
    if (!dragState) return;
    const dx = ((ev.clientX - dragState.startX) / dragState.rectW) * 1000;
    const dy = ((ev.clientY - dragState.startY) / dragState.rectH) * 1000;
    const nx = Math.max(0, Math.min(1000 - dragState.w, Math.round(dragState.origX + dx)));
    const ny = Math.max(0, Math.min(1000 - dragState.h, Math.round(dragState.origY + dy)));
    dragState.x = nx;
    dragState.y = ny;
    dragState.node.style.left = (nx / 10) + "%";
    dragState.node.style.top = (ny / 10) + "%";
  });

  window.addEventListener("pointerup", () => {
    if (!dragState) return;
    const d = dragState;
    dragState = null;
    if (d.x !== d.origX || d.y !== d.origY) {
      e.collab_shape_move(d.peer, d.idTs, d.idPeer, d.kind, d.color, d.tag, d.x, d.y, d.w, d.h);
      scheduleDrain();
    }
    render();
  });

  function renderStats(peer) {
    const s = (f) => e.collab_peer_stat(peer, f) >>> 0;
    const items = [
      ["Live", s(1)],
      ["Tombs", s(2)],
      ["Clock", s(5)],
      ["Dupes Ign", s(8)],
      ["Nodes", s(0)],
      ["Pend I/D", `${s(3)}/${s(4)}`],
      ["Applied", s(7)],
      ["Shapes", `${s(10)} (${s(11)}×)`],
    ];
    statsEls[peer].innerHTML = items
      .map(([k, v]) => `<div class="stat"><span class="k">${k}</span><span class="v">${v}</span></div>`)
      .join("");
  }

  function pktPreview(kind, opTs, opPeer, refTs, val0) {
    if (kind === 1) {
      const ch = val0 === 10 ? "↵" : val0 === 32 ? "␣" : String.fromCodePoint(val0);
      return `'${ch}' id=${opTs}:${opPeer ? "B" : "A"} orig=${refTs}`;
    }
    if (kind === 2) return `id=${opTs}:${opPeer ? "B" : "A"}`;
    if (kind === 3) return `anchor=${refTs} seq=${val0}`;
    if (kind === 4) return `shp#${opTs}:${opPeer ? "B" : "A"} lww=${refTs}`;
    return `del#${opTs}:${opPeer ? "B" : "A"} lww=${refTs}`;
  }

  function renderQueue() {
    const qlen = e.collab_in_flight() >>> 0;
    $("q-count").textContent = `${qlen} in flight`;
    const list = $("queue-list");
    if (qlen === 0) {
      list.innerHTML = `<div class="queue-empty">Wire is clear.<br/>Toggle <b>Partition</b> or edit both peers simultaneously to inspect in-flight CRDT ops.</div>`;
      return;
    }
    const maxShow = Math.min(qlen, 80);
    const frag = document.createDocumentFragment();
    for (let i = 0; i < maxShow; i++) {
      const seq = e.collab_queue_get(i, 0) >>> 0;
      const meta = e.collab_queue_get(i, 1) >>> 0;
      const from = meta & 0xff;
      const kind = (meta >>> 16) & 0xff;
      const flags = (meta >>> 24) & 0xff;
      const opTs = e.collab_queue_get(i, 2) >>> 0;
      const opPeer = e.collab_queue_get(i, 3) >>> 0;
      const refTs = e.collab_queue_get(i, 4) >>> 0;
      const val0 = e.collab_queue_get(i, 6) >>> 0;

      const card = document.createElement("div");
      card.className = "pkt" + (flags & 1 ? " is-dup" : "") + (flags & 2 ? " is-reord" : "");

      const kCls = kind === 1 ? "ins" : kind === 2 ? "del" : kind === 3 ? "cur" : "shp";
      const kLbl = KIND_NAMES[kind - 1] || "OP";
      const dirLbl = from === 0 ? "A → B" : "B → A";
      const dirCls = from === 0 ? "a2b" : "b2a";

      const top = document.createElement("div");
      top.className = "pkt-top";
      top.innerHTML =
        `<span class="pkt-dir ${dirCls}">#${seq} ${dirLbl}</span>` +
        `<span class="pkt-tags">` +
        `<span class="tag ${kCls}">${kLbl}</span>` +
        (flags & 2 ? `<span class="tag reord">REORD</span>` : "") +
        (flags & 1 ? `<span class="tag dup">DUPE</span>` : "") +
        `</span>`;

      const bot = document.createElement("div");
      bot.className = "pkt-bot";
      const prev = document.createElement("span");
      prev.textContent = pktPreview(kind, opTs, opPeer, refTs, val0);

      const acts = document.createElement("span");
      acts.className = "pkt-actions";
      const btnD = document.createElement("button");
      btnD.className = "mini";
      btnD.textContent = "Deliver";
      btnD.addEventListener("click", () => {
        e.collab_deliver_at(i);
        render();
      });
      const btnC = document.createElement("button");
      btnC.className = "mini";
      btnC.textContent = "Dupe";
      btnC.addEventListener("click", () => {
        e.collab_duplicate_packet(i);
        render();
      });
      acts.append(btnD, btnC);
      bot.append(prev, acts);
      card.append(top, bot);
      frag.appendChild(card);
    }
    if (qlen > maxShow) {
      const more = document.createElement("div");
      more.className = "queue-empty";
      more.textContent = `… +${qlen - maxShow} more queued packets`;
      frag.appendChild(more);
    }
    list.replaceChildren(frag);
  }

  function render() {
    if (!e) return;
    const conv = (e.collab_is_converged() >>> 0) === 1;
    const qlen = e.collab_in_flight() >>> 0;
    const ha = e.collab_fnv_hash(0) >>> 0;
    const hb = e.collab_fnv_hash(1) >>> 0;
    const hashMatch = ha === hb;

    for (let p = 0; p < 2; p++) {
      const txt = readText(p);
      const ed = editors[p];
      if (ed.value !== txt) {
        const sStart = ed.selectionStart;
        const sEnd = ed.selectionEnd;
        ed.value = txt;
        if (document.activeElement === ed) {
          ed.setSelectionRange(Math.min(sStart, txt.length), Math.min(sEnd, txt.length));
        }
      }
      prevCPs[p] = Array.from(txt);
      const rcur = e.collab_remote_cursor_pos(p) >>> 0;
      rcurEls[p].textContent = `${p === 0 ? "Bob" : "Alice"}@${rcur}`;
      renderMirror(p, txt, rcur);
      renderBoard(p);
      renderStats(p);
      hashEls[p].textContent = hex32(p === 0 ? ha : hb);
      hashEls[p].className = "hash-badge " + (hashMatch ? "match" : "diff");
    }

    const pill = $("conv-pill");
    const pillTxt = $("conv-text");
    if (conv && qlen === 0) {
      pill.className = "status-pill ok";
      pillTxt.textContent = "CONVERGED";
    } else if (conv) {
      pill.className = "status-pill teal";
      pillTxt.textContent = `CONVERGED (${qlen} in flight)`;
    } else {
      pill.className = "status-pill warn";
      pillTxt.textContent = `DIVERGED (${qlen} in flight)`;
    }

    $("hash-pair").textContent = `A: ${hex32(ha)} ${hashMatch ? "=" : "≠"} B: ${hex32(hb)}`;

    const banner = $("wire-banner");
    const isPart = chkPart.checked;
    banner.className = "wire-banner" + (isPart ? " severed" : "");
    $("wire-state").textContent = isPart ? "PARTITIONED · held offline" : `LINK UP · ${rngLat.value}ms`;
    const pendI = (e.collab_peer_stat(0, 3) >>> 0) + (e.collab_peer_stat(1, 3) >>> 0);
    const pendD = (e.collab_peer_stat(0, 4) >>> 0) + (e.collab_peer_stat(1, 4) >>> 0);
    $("wire-pend").textContent = `pend: ${pendI} ins / ${pendD} del`;

    $("net-footer").innerHTML =
      `<span>sent <b>${e.collab_net_stat(7) >>> 0}</b></span>` +
      `<span>delivered <b>${e.collab_net_stat(8) >>> 0}</b></span>` +
      `<span>dupes sent <b>${e.collab_net_stat(9) >>> 0}</b></span>` +
      `<span>reorders <b>${e.collab_net_stat(10) >>> 0}</b></span>`;

    $("btn-heal").disabled = qlen === 0 && !isPart;
    $("btn-next").disabled = qlen === 0;
    $("btn-last").disabled = qlen === 0;
    $("btn-rev").disabled = qlen < 2;

    renderQueue();
  }

  function runChaosBurst() {
    chkPart.checked = true;
    chkReord.checked = true;
    chkDup.checked = true;
    syncNetFlags();

    const aMsg = "[Alice!] ";
    const bMsg = "[Bob!] ";
    for (let i = 0; i < aMsg.length; i++) {
      e.collab_insert_char(0, i, aMsg.codePointAt(i));
    }
    for (let i = 0; i < bMsg.length; i++) {
      e.collab_insert_char(1, i, bMsg.codePointAt(i));
    }
    // Concurrent delete of a char near end on Alice
    const alen = e.collab_text_len(0) >>> 0;
    if (alen > 4) e.collab_delete_at(0, alen - 1);
    // Concurrent whiteboard move/add conflict
    if ((e.collab_shape_count(0) >>> 0) > 0) {
      const s0 = e.collab_shape_get(0, 0, 0) >>> 0;
      const p0 = e.collab_shape_get(0, 0, 1) >>> 0;
      e.collab_shape_move(0, s0, p0, 0, 3, 1, 140, 260, 260, 240);
      e.collab_shape_move(1, s0, p0, 0, 4, 1, 520, 420, 260, 240);
    }
    e.collab_reverse_queue();
    render();
  }

  async function init() {
    const resp = await fetch("collab_studio.wasm");
    const bytes = await resp.arrayBuffer();
    wasmBytes = bytes.byteLength;
    const mod = await WebAssembly.compile(bytes);
    importCount = WebAssembly.Module.imports(mod).length;
    const inst = await WebAssembly.instantiate(mod, {});
    e = inst.exports;
    if (e.__wasm_call_ctors) e.__wasm_call_ctors();

    $("wasm-badge").textContent = `${(wasmBytes / 1024).toFixed(1)} KB · ${importCount} imports`;
    e.collab_seed_demo();
    syncNetFlags();
    render();

    editors.forEach((ed, peer) => {
      ed.addEventListener("input", () => applyEditorDiff(peer));
      ed.addEventListener("keyup", () => sendCursorIfChanged(peer));
      ed.addEventListener("mouseup", () => sendCursorIfChanged(peer));
      ed.addEventListener("select", () => sendCursorIfChanged(peer));
      ed.addEventListener("scroll", () => {
        mirrors[peer].scrollTop = ed.scrollTop;
      });
    });

    document.querySelectorAll("button[data-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const peer = parseInt(btn.dataset.add, 10);
        const kind = parseInt(btn.dataset.kind, 10);
        const x = 60 + ((nextTag * 137) % 640);
        const y = 70 + ((nextTag * 193) % 520);
        const color = nextTag % PALETTE.length;
        const w = kind === 2 ? 190 : 250;
        const h = kind === 2 ? 250 : 220;
        e.collab_shape_add(peer, kind, color, nextTag++, x, y, w, h);
        scheduleDrain();
        render();
      });
    });

    chkPart.addEventListener("change", syncNetFlags);
    chkReord.addEventListener("change", syncNetFlags);
    chkDup.addEventListener("change", syncNetFlags);
    rngLat.addEventListener("input", syncNetFlags);

    $("btn-heal").addEventListener("click", () => {
      chkPart.checked = false;
      e.collab_heal_and_sync();
      syncNetFlags();
    });
    $("btn-next").addEventListener("click", () => {
      e.collab_deliver_next();
      render();
    });
    $("btn-last").addEventListener("click", () => {
      e.collab_deliver_last();
      render();
    });
    $("btn-rev").addEventListener("click", () => {
      e.collab_reverse_queue();
      render();
    });
    $("btn-dup").addEventListener("click", () => {
      e.collab_duplicate_last_sent();
      scheduleDrain();
      render();
    });
    $("btn-chaos").addEventListener("click", runChaosBurst);
    $("btn-reset").addEventListener("click", () => {
      chkPart.checked = false;
      chkReord.checked = false;
      chkDup.checked = false;
      e.collab_seed_demo();
      syncNetFlags();
    });

    $("theme-btn").addEventListener("click", () => {
      const root = document.documentElement;
      const next = root.getAttribute("data-theme") === "industrial" ? "paper" : "industrial";
      root.setAttribute("data-theme", next);
      $("theme-btn").textContent = next === "industrial" ? "Paper" : "Industrial";
    });
  }

  init().catch((err) => {
    $("wasm-badge").textContent = "load error";
    $("conv-pill").className = "status-pill warn";
    $("conv-text").textContent = String(err);
    console.error(err);
  });
})();
