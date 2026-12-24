import { openMarkdown } from "./markdown.js";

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

  let markdown, wasm;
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

  function render() {
    if (!wasm) return;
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

    elPreview.replaceChildren(markdown.render());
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
    markdown.append(elEditor.value);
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
      markdown.append(tok);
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
    btnTheme.textContent = `Theme: ${themeName === "obsidian" ? "Industrial" : "Paper"}`;
    if (wasm) wasm.md_set_theme(themeName === "obsidian" ? 0 : 1);
  });

  async function init() {
    markdown = await openMarkdown();
    wasm = markdown.wasm;
    stWasm.textContent = `${(markdown.byteLength / 1024).toFixed(1)} KB (0 imports)`;
    elEditor.value = SAMPLE_DOC;
    parseFullFromEditor();
  }

  init().catch((err) => {
    stWasm.textContent = `error: ${err.message}`;
  });
})();
