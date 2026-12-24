// Render the block and span layouts exported by the freestanding Blood module.
// Both the streaming editor and the guide reader use the same component.
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const tags = ["", "h1", "h2", "h3", "h4", "h5", "h6", "p", "div", "blockquote"];
const classes = ["", "h1", "h2", "h3", "h4", "h5", "h6", "p", "code", "quote",
                 "li", "li", "li", "hr", "th", "tr"];

export async function openMarkdown() {
  const response = await fetch(new URL("./markdown_studio.wasm", import.meta.url));
  if (!response.ok) throw new Error("Cannot load Markdown module");
  const bytes = await response.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const wasm = instance.exports;
  wasm.md_reset();
  wasm.md_set_metrics(640, 22, 8, 8.2);

  function append(text) {
    const src = encoder.encode(text), cap = wasm.md_get_chunk_cap();
    for (let start = 0; start < src.length; start += cap) {
      const chunk = src.subarray(start, start + cap);
      new Uint8Array(wasm.memory.buffer).set(chunk, wasm.md_get_chunk_ptr());
      wasm.md_append_chunk(chunk.length);
    }
  }

  return { wasm, byteLength: bytes.byteLength, append, render: () => render(wasm) };
}

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function span(parent, text, flags, url) {
  if (flags & 16) {
    const link = element("a", "sp-link", text);
    link.href = url;
    if (["https:", "http:"].includes(link.protocol)) {
      if (link.origin !== location.origin) {
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }
      parent.append(link);
    } else parent.append(text);
  } else if (flags & 8) parent.append(element("code", "sp-code", text));
  else {
    if (flags & 1) parent = parent.appendChild(element("strong"));
    if (flags & 2) parent = parent.appendChild(element("em"));
    if (flags & 4) parent = parent.appendChild(element("s", "sp-strike"));
    parent.append(text);
  }
}

// Pipes inside styled spans (e.g. inline code) belong to that cell.
function tableRow(table, block, header) {
  const row = table.insertRow();
  row.className = block.className;
  const cells = [element(header ? "th" : "td")];
  for (const child of block.childNodes) {
    if (child.nodeType !== Node.TEXT_NODE) {
      cells.at(-1).append(child.cloneNode(true));
      continue;
    }
    child.data.split("|").forEach((part, i) => {
      if (i) cells.push(element(header ? "th" : "td"));
      if (part) cells.at(-1).append(part);
    });
  }
  if (!cells[0].textContent.trim()) cells.shift();
  if (cells.length && !cells.at(-1).textContent.trim()) cells.pop();
  row.append(...cells);
}

function render(wasm) {
  const fragment = document.createDocumentFragment();
  const src = wasm.md_get_src_ptr(), count = wasm.md_get_block_count();
  const blocks = wasm.md_get_blocks_ptr() >>> 2, spans = wasm.md_get_spans_ptr() >>> 2;
  const committed = wasm.md_get_committed_blocks();
  const words = new Uint32Array(wasm.memory.buffer);
  const read = (start, len) => decoder.decode(new Uint8Array(wasm.memory.buffer, src + start, len));
  let table;
  for (let i = 0; i < count; i++) {
    const at = blocks + i * 8, kind = words[at];
    const content = () => read(words[at + 3], words[at + 4]);
    const meta = words[at + 5], flags = words[at + 6], packed = words[at + 7];
    const first = packed & 0xffff, length = packed >>> 16;
    const block = element(tags[kind] || "div", "md-block md-" + classes[kind]);
    block.classList.add(i < committed ? "committed" : "tail");
    if (kind === 8) {
      const closed = flags & 65536;
      const header = element("div", "md-code-hdr");
      header.append(element("span", "", read(meta, flags & 0xffff) || "code"),
        element("span", closed ? "" : "badge-open", closed ? "closed" : "streaming..."));
      block.append(header, element("pre", "", content()));
    } else if (kind === 13) block.append(element("hr"));
    else {
      if (kind >= 10 && kind <= 12) {
        block.style.paddingLeft = ((flags & 0xffff) * 16 + 6) + "px";
        block.append(kind === 10 ? "• " : kind === 11 ? meta + ". " : meta ? "☑ " : "☐ ");
      }
      if (!length) block.append(content());
      for (let j = first; j < first + length; j++) {
        const pos = spans + j * 6;
        const style = words[pos + 5] | (words[pos] === 4 ? 8 : 0);
        span(block, read(words[pos + 1], words[pos + 2]), style,
             words[pos + 4] ? read(words[pos + 3], words[pos + 4]) : "");
      }
    }
    if (kind === 14) {
      table = element("table");
      const region = element("div", "md-table");
      region.append(table);
      fragment.append(region);
    } else if (kind !== 15) table = null;
    if (table) tableRow(table, block, kind === 14);
    else fragment.append(block);
  }
  return fragment;
}
