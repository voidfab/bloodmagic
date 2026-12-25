import { drawDiagram } from "../previews.js";

import { openMarkdown } from "../web_markdown_studio/markdown.js";

const main = document.querySelector("main");
const guides = new Map(Array.from(main.querySelectorAll('a[href$=".md"]'), link => {
  const source = link.getAttribute("href");
  const name = source.slice(2, -3);
  link.href = "?read=" + name;
  return [name, source];
}));
document.getElementById("guide-count").textContent = guides.size;
const query = new URLSearchParams(location.search);
const selected = query.get("read");
const canvas = document.querySelector(".guide-hero canvas");
const edges = document.querySelectorAll("[data-edge]");
const reduced = query.get("reduced") === "1";
const preset = query.get("theme") || "PostIndustrial";
const graph = document.getElementById("open-graph");

function updateNavigation() {
  document.getElementById("nav-playground").href = StudioUI.catalogURL("../index.html", preset, reduced);
  document.getElementById("nav-api").href = StudioUI.catalogURL("../api/", preset, reduced);
  document.getElementById("nav-storybook").href = StudioUI.catalogURL("../storybook/", preset, reduced);
}

function updatePreview() {
  updateNavigation();
  for (const button of edges) {
    const active = button.dataset.edge === StudioUI.edges;
    button.setAttribute("aria-pressed", String(active));
    button.classList.toggle("active", active);
  }
  for (const link of main.querySelectorAll('a[href*="?read="]')) {
    link.href = StudioUI.catalogURL("?read=" + new URL(link.href).searchParams.get("read"), preset, reduced);
  }
  graph.href = StudioUI.catalogURL("../web_nodegraph_studio/", preset, reduced);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(devicePixelRatio, 3);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  const k = Math.min(w / 418, h / 178);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(k * dpr, k * dpr);
  ctx.translate(-209, -125);
  const c = StudioUI.palette;
  drawDiagram(ctx, "nodegraph_studio", 418, 266, {
    bg: c.bed, surface: c.face, text: c.ink, muted: c.muted, border: c.rule, accent: c.signal, accent2: c.info
  }, .5);
}

for (const button of edges) {
  button.addEventListener("click", () => {
    document.documentElement.dataset.edges = button.dataset.edge;
    updatePreview();
  });
}
if (guides.has(selected)) {
  updateNavigation();
  showGuide(guides.get(selected));
} else {
  new ResizeObserver(updatePreview).observe(canvas);
  StudioUI.loadFonts().then(updatePreview);
}

// The streaming editor has a fixed source buffer. A guide can be longer.
// Render complete blocks in batches so tables, code and UTF-8 stay intact.
function renderGuide(markdown, text) {
  const encoder = new TextEncoder();
  markdown.append(text);
  const capacity = markdown.wasm.md_get_src_len();
  if (capacity === encoder.encode(text).length) return markdown.render();

  const fragment = document.createDocumentFragment();
  let batch = "", size = 0, block = "", fence = "";
  function flush() {
    markdown.wasm.md_reset();
    markdown.append(batch);
    if (markdown.wasm.md_get_src_len() !== size) throw new Error("Incomplete guide");
    fragment.append(markdown.render());
    batch = "";
    size = 0;
  }
  function addBlock() {
    const bytes = encoder.encode(block).length;
    if (size && size + bytes > capacity) flush();
    batch += block;
    size += bytes;
    block = "";
  }
  for (const line of text.split(/(?<=\n)/)) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (marker && !fence) fence = marker[1];
    else if (fence && marker?.[1].startsWith(fence) && line.trim() === marker[1]) fence = "";
    block += line;
    if (!fence && !line.trim()) addBlock();
  }
  if (block) addBlock();
  flush();
  return fragment;
}

async function showGuide(source) {
  const nav = document.createElement("nav");
  nav.className = "guide-nav";
  nav.setAttribute("aria-label", "Guide sections");
  function addLink(title, target) {
    const link = document.createElement("a");
    link.href = target;
    link.textContent = title;
    nav.append(link);
  }
  addLink("← All guides", StudioUI.catalogURL("./", preset, reduced));
  const article = document.createElement("article");
  article.textContent = "Loading guide…";
  article.className = "guide-content";
  main.classList.add("guide-reader");
  main.replaceChildren(nav, article);
  try {
    const [markdown, response] = await Promise.all([openMarkdown(), fetch(source)]);
    if (!response.ok) throw new Error("Missing guide");
    const text = await response.text();
    article.replaceChildren(renderGuide(markdown, text));
    document.title = article.querySelector("h1").textContent + " — BloodMagic";
    for (const heading of article.querySelectorAll("h2, h3")) {
      const slug = heading.textContent.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "") || "section";
      let id = slug;
      for (let n = 2; document.getElementById(id); n++) id = slug + "-" + n;
      heading.id = id;
      if (heading.tagName === "H2") addLink(heading.textContent, "#" + heading.id);
    }
    for (const link of article.querySelectorAll("a")) {
      const path = link.getAttribute("href");
      const file = path.split("#", 1)[0];
      const name = file.slice(2, -3);
      const params = new URL(link.href).searchParams;
      if (guides.get(name) === file) {
        link.href = StudioUI.catalogURL("?read=" + name + link.hash, preset, reduced);
      } else if (link.origin === location.origin && !params.has("edges") && !params.has("reduced")) {
        link.href = StudioUI.catalogURL(path, preset, reduced);
      }
    }
    for (const block of article.querySelectorAll(".md-code")) {
      const copy = document.createElement("button");
      const pre = block.querySelector("pre");
      pre.tabIndex = 0;
      copy.textContent = "Copy code";
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(pre.textContent);
          copy.textContent = "Copied";
        } catch {
          window.getSelection().selectAllChildren(pre);
          copy.textContent = "Text selected";
        }
        setTimeout(() => { copy.textContent = "Copy code"; }, 1800);
      });
      block.querySelector(".md-code-hdr").append(copy);
    }
    if (location.hash) {
      await document.fonts.ready;
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
  } catch {
    article.textContent = "The guide could not be displayed. Open the Markdown source to read it.";
  }
  addLink("Markdown source ↗", source);
}
