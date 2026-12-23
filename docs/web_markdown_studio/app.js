(() => {
  const SAMPLE_DOC = `# bm_markdown Streaming Studio

Zero-import freestanding **Blood 0.0.19** WebAssembly parser built for live AI/chat streaming panes.

> Committed prefix blocks are reused verbatim across incoming tokens — only the active tail reparses in **O(tail)** time.

## Features

- Headings 1 through 6 with *italic*, **bold**, ***bold-italic***, and ~~strikethrough~~
- Inline code spans like \`visible_block_range(scroll_y, view_h)\`
- Links: [bloodmagic](https://github.com/voidfab/bloodmagic)
- [x] Incremental prefix-commitment engine
- [x] Virtualized prefix-sum viewport slicing
- [ ] Watch the amber border settle to green as blocks close

## GFM Table

| Metric | Value | Notes |
| --- | ---: | --- |
| Caps | pure | Zero runtime imports |
| Parse | O(tail) | Reuses sealed prefix |
| Slice | O(log N) | Binary search prefix_y |

---

## Streaming Code Fence

\`\`\`blood
fn visible_block_range(scroll_y: f32, view_h: f32) -> ViewportRange {
    // Binary search cumulative prefix_y heights in O(log N)
    ViewportRange { start: lo, end: hi }
}
\`\`\`

Try clicking **Stream Tokens** above to watch blocks stream token-by-token while the committed prefix climbs and tail reparses stay tiny.
`;

  const BK = {
    1: "md-h1", 2: "md-h2", 3: "md-h3", 4: "md-h4", 5: "md-h5", 6: "md-h6",
    7: "md-p", 8: "md-code", 9: "md-quote", 10: "md-li", 11: "md-li", 12: "md-li",
    13: "md-hr", 14: "md-th", 15: "md-tr",
  };

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  let wasm = null;
  let memory = null;
  let streamTimer = null;
  let themeName = "obsidian";

  const elEditor = document.getElementById("editor");
  const elPreview = document.getElementById("preview");
  const stWasm = document.getElementById("st-wasm");
  const stBlocks = document.getElementById("st-blocks");
  const stSpans = document.getElementById("st-spans");
  const stCommitted = document.getElementById("st-committed");
  const stReparsed = document.getElementById("st-reparsed");
  const stViewport = document.getElementById("st-viewport");
  const stHeight = document.getElementById("st-height");
  const stBytes = document.getElementById("st-bytes");
  const btnTheme = document.getElementById("btn-theme");

  function memU8() { return new Uint8Array(memory.buffer); }
  function memU32() { return new Uint32Array(memory.buffer); }

  function decodeSlice(ptr, start, len) {
    return decoder.decode(memU8().subarray(ptr + start, ptr + start + len));
  }

  function pushChunk(text) {
    const bytes = encoder.encode(text);
    const cap = wasm.md_get_chunk_cap();
    let off = 0;
    while (off < bytes.length) {
      const n = Math.min(cap, bytes.length - off);
      const chunkPtr = wasm.md_get_chunk_ptr();
      memU8().set(bytes.subarray(off, off + n), chunkPtr);
      wasm.md_append_chunk(n);
      off += n;
    }
  }

  function appendSpanEl(parent, text, kind, url, flags) {
    let el;
    if (flags & 16) {
      el = document.createElement("a");
      el.className = "sp-link";
      el.href = url || "#";
      el.target = "_blank";
      el.rel = "noopener noreferrer";
    } else if (kind === 4 || (flags & 8)) {
      el = document.createElement("code");
      el.className = "sp-code";
    } else if ((flags & 1) && (flags & 2)) {
      const b = document.createElement("strong");
      el = document.createElement("em");
      el.textContent = text;
      b.appendChild(el);
      parent.appendChild(b);
      return;
    } else if (flags & 1) {
      el = document.createElement("strong");
    } else if (flags & 2) {
      el = document.createElement("em");
    } else if (flags & 4) {
      el = document.createElement("span");
      el.className = "sp-strike";
    } else {
      parent.appendChild(document.createTextNode(text));
      return;
    }
    el.textContent = text;
    parent.appendChild(el);
  }

  function render() {
    if (!wasm) return;
    const srcPtr = wasm.md_get_src_ptr();
    const blkPtr = wasm.md_get_blocks_ptr();
    const spnPtr = wasm.md_get_spans_ptr();
    const blkCnt = wasm.md_get_block_count();
    const spnCnt = wasm.md_get_span_count();
    const cmtCnt = wasm.md_get_committed_blocks();
    const lastRep = wasm.md_get_last_reparsed();
    const totalH = wasm.md_get_total_height();
    const scrollY = elPreview.scrollTop;
    const viewH = elPreview.clientHeight || 480;
    const packed = wasm.md_query_viewport(scrollY, viewH);
    const vStart = packed & 0xffff;
    const vEnd = (packed >>> 16) & 0xffff;

    stBlocks.textContent = String(blkCnt);
    stSpans.textContent = String(spnCnt);
    stCommitted.textContent = String(cmtCnt);
    stReparsed.textContent = String(lastRep);
    stViewport.textContent = `${vStart}..${vEnd} / ${blkCnt}`;
    stHeight.textContent = `${Math.round(totalH)}px`;
    stBytes.textContent = `${wasm.md_get_src_len()} B`;

    const u32 = memU32();
    const bBase = blkPtr >>> 2;
    const sBase = spnPtr >>> 2;

    const frag = document.createDocumentFragment();
    for (let i = 0; i < blkCnt; i++) {
      const o = bBase + i * 8;
      const kind = u32[o];
      const cs = u32[o + 3];
      const cl = u32[o + 4];
      const meta = u32[o + 5];
      const flags = u32[o + 6];
      const spPacked = u32[o + 7];
      const spS = spPacked & 0xffff;
      const spL = (spPacked >>> 16) & 0xffff;

      const wrap = document.createElement("div");
      wrap.className = `md-block ${BK[kind] || "md-p"} ${i < cmtCnt ? "committed" : "tail"}`;

      if (kind === 13) {
        wrap.appendChild(document.createElement("hr")).className = "md-hr";
      } else if (kind === 8) {
        const langLen = flags & 0xffff;
        const closed = (flags & 65536) !== 0;
        const lang = langLen > 0 ? decodeSlice(srcPtr, meta, langLen) : "code";
        const hdr = document.createElement("div");
        hdr.className = "md-code-hdr";
        const lSpan = document.createElement("span");
        lSpan.textContent = lang;
        const rSpan = document.createElement("span");
        rSpan.textContent = closed ? "closed" : "streaming...";
        if (!closed) rSpan.className = "badge-open";
        hdr.appendChild(lSpan);
        hdr.appendChild(rSpan);
        const pre = document.createElement("pre");
        pre.textContent = decodeSlice(srcPtr, cs, cl);
        wrap.appendChild(hdr);
        wrap.appendChild(pre);
      } else {
        if (kind === 10) {
          wrap.style.paddingLeft = `${(flags & 0xffff) * 16 + 6}px`;
          wrap.appendChild(document.createTextNode("• "));
        } else if (kind === 11) {
          wrap.style.paddingLeft = `${(flags & 0xffff) * 16 + 6}px`;
          wrap.appendChild(document.createTextNode(`${meta}. `));
        } else if (kind === 12) {
          wrap.style.paddingLeft = `${(flags & 0xffff) * 16 + 6}px`;
          wrap.appendChild(document.createTextNode(meta ? "☑ " : "☐ "));
        }
        if (spL === 0) {
          wrap.appendChild(document.createTextNode(decodeSlice(srcPtr, cs, cl)));
        } else {
          for (let j = 0; j < spL; j++) {
            const so = sBase + (spS + j) * 6;
            const sk = u32[so];
            const ts = u32[so + 1];
            const tl = u32[so + 2];
            const us = u32[so + 3];
            const ul = u32[so + 4];
            const sf = u32[so + 5];
            appendSpanEl(
              wrap,
              decodeSlice(srcPtr, ts, tl),
              sk,
              ul > 0 ? decodeSlice(srcPtr, us, ul) : "",
              sf,
            );
          }
        }
      }
      frag.appendChild(wrap);
    }
    elPreview.innerHTML = "";
    elPreview.appendChild(frag);
  }

  function updateViewportStatsOnly() {
    if (!wasm) return;
    const packed = wasm.md_query_viewport(elPreview.scrollTop, elPreview.clientHeight || 480);
    const vStart = packed & 0xffff;
    const vEnd = (packed >>> 16) & 0xffff;
    stViewport.textContent = `${vStart}..${vEnd} / ${wasm.md_get_block_count()}`;
  }

  function stopStream() {
    if (streamTimer) {
      clearInterval(streamTimer);
      streamTimer = null;
    }
  }

  function parseFullFromEditor() {
    if (!wasm) return;
    wasm.md_reset();
    pushChunk(elEditor.value);
    render();
  }

  function startStream() {
    stopStream();
    if (!wasm) return;
    const src = elEditor.value || SAMPLE_DOC;
    const tokens = src.match(/(\s+|\S{1,6})/g) || [];
    let idx = 0;
    elEditor.value = "";
    wasm.md_reset();
    render();
    streamTimer = setInterval(() => {
      if (idx >= tokens.length) {
        stopStream();
        return;
      }
      const tok = tokens[idx++];
      elEditor.value += tok;
      pushChunk(tok);
      render();
      elPreview.scrollTop = elPreview.scrollHeight;
    }, 28);
  }

  elEditor.addEventListener("input", () => {
    stopStream();
    parseFullFromEditor();
  });
  elPreview.addEventListener("scroll", updateViewportStatsOnly);
  document.getElementById("btn-stream").addEventListener("click", startStream);
  document.getElementById("btn-stop").addEventListener("click", stopStream);
  document.getElementById("btn-reset").addEventListener("click", () => {
    stopStream();
    elEditor.value = SAMPLE_DOC;
    parseFullFromEditor();
  });
  btnTheme.addEventListener("click", () => {
    themeName = themeName === "obsidian" ? "paper" : "obsidian";
    document.documentElement.setAttribute("data-theme", themeName);
    btnTheme.textContent = `Theme: ${themeName === "obsidian" ? "Obsidian" : "Paper"}`;
    if (wasm) wasm.md_set_theme(themeName === "obsidian" ? 0 : 1);
  });

  async function init() {
    const resp = await fetch("markdown_studio.wasm");
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    wasm = instance.exports;
    memory = wasm.memory;
    stWasm.textContent = `${(bytes.byteLength / 1024).toFixed(1)} KB (0 imports)`;
    wasm.md_reset();
    wasm.md_set_metrics(640, 22, 8, 8.2);
    elEditor.value = SAMPLE_DOC;
    parseFullFromEditor();
  }

  init().catch((err) => {
    stWasm.textContent = `error: ${err.message}`;
  });
})();
