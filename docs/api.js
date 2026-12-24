// Static package and symbol links work without the search index. Load the
// larger symbol index only when a visitor searches the package directory.
(() => {
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const input = $("q") || $("doc-filter");
  const norm = text => text.trim().toLowerCase();
  const plural = (n, what) => n + " " + what + (n === 1 ? "" : "s");
  const preset = params.get("theme") || "PostIndustrial";
  const reduced = params.get("reduced") === "1";
  const site = path => StudioUI.catalogURL(path, preset, reduced);
  document.querySelectorAll("[data-site], .brand, .stats a, .back, #mod-list a").forEach(a => {
    a.href = site(a.getAttribute("href"));
  });

  function sync(key, value) {
    if (value) params.set(key, value);
    else params.delete(key);
  }

  function applySearch() {
    const term = input.value.trim();
    sync("q", term);
    $("clear").hidden = !term;
    render(norm(term));
    const url = new URL(location.href);
    url.search = params.toString();
    if (url.href !== location.href) history.replaceState(null, "", url);
  }

  function directory() {
    const groups = [...document.querySelectorAll("[data-group]")];
    const categories = [...document.querySelectorAll(".category")];
    const packages = new Map();
    for (const group of groups) {
      for (const a of group.querySelectorAll(".package")) {
        a.href = site(a.getAttribute("href"));
        const { name, ns } = a.dataset;
        packages.set(name, { a, category: group.dataset.group,
          search: norm([name, ns, a.querySelector(".summary").textContent].join(" ")) });
      }
    }
    const active = params.get("cat");
    let category = categories.some(c => c.dataset.cat === active) ? active : "all";
    let symbols, loading, unavailable, results = [], shown = 0;
    const grid = $("sym-grid");

    function loadSymbols() {
      if (loading || unavailable) return;
      loading = fetch("./search_index.json").then(res => {
        if (!res.ok) throw Error(String(res.status));
        return res.json();
      }).then(index => {
        symbols = [];
        for (const mod of index.modules) {
          const pkg = packages.get(mod.name);
          if (!pkg) continue;
          for (const item of mod.items) {
            const name = norm(item.name);
            const full = mod.name + "." + name;
            const searchable = norm([full, item.kind, item.summary].join(" "));
            symbols.push({ item, name, full, owner: mod.name, pkg, searchable });
          }
        }
      }).catch(() => { unavailable = true; }).finally(() => {
        loading = null;
        filter(norm(input.value));
      });
    }

    function element(tag, cls, text) {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      node.textContent = text;
      return node;
    }

    function nextPage() {
      const fragment = document.createDocumentFragment();
      for (const { pkg, owner, item, name } of results.slice(shown, shown + 16)) {
        const link = document.createElement("a");
        link.className = "symbol-link";
        // Same fragment convention as bm_docgen.item_anchor.
        const slug = name.replace(/[^a-z0-9]+/g, "-").replace(/^-/, "") || "item";
        link.href = pkg.a.href + "#" + item.kind.replaceAll(" ", "-") + "-" + slug;
        link.dataset.kind = item.kind;
        link.append(element("span", "kind", item.kind), element("code", "", item.name),
          element("code", "owner", owner), pkg.a.querySelector("svg").cloneNode(true));
        fragment.append(link);
        shown++;
      }
      grid.append(fragment);
      $("sym-status").textContent = shown ? shown + " of " + results.length : "No matching symbols";
      $("more").hidden = shown >= results.length;
    }

    function filter(term) {
      const terms = term.split(/\s+/);
      const matches = text => terms.every(t => text.includes(t));
      const inCategory = pkg => category === "all" || pkg.category === category;
      sync("cat", category === "all" ? "" : category);
      for (const button of categories) {
        button.setAttribute("aria-pressed", String(button.dataset.cat === category));
      }
      let visible = 0;
      for (const p of packages.values()) {
        p.a.hidden = !inCategory(p) || !matches(p.search);
        if (!p.a.hidden) visible++;
      }
      for (const group of groups) group.hidden = !group.querySelector(".package:not([hidden])");
      const searchSymbols = term.length >= 2;
      grid.replaceChildren();
      $("more").hidden = true;
      results = [];
      shown = 0;
      if (searchSymbols && !symbols) {
        $("sym-status").textContent = unavailable ? "Symbol index unavailable. Package search still works." : "Searching…";
        loadSymbols();
      }
      if (searchSymbols && symbols) {
        const ranks = [[], [], [], []];
        for (const s of symbols) {
          if (!inCategory(s.pkg) || !matches(s.searchable)) continue;
          const rank = (s.name === term || s.full === term) ? 0 :
            s.name.startsWith(term) ? 1 : s.name.includes(term) ? 2 : 3;
          ranks[rank].push(s);
        }
        results = ranks.flat();
        nextPage();
      }
      const catalog = $("catalog");
      if (packages.has(term) && visible) $("sym-panel").before(catalog);
      else $("sym-panel").after(catalog);
      $("sym-panel").hidden = !searchSymbols || (symbols && !results.length);
      $("no-results").hidden = visible > 0 || results.length > 0 || (searchSymbols && !!loading);
      $("q-count").textContent = term || category !== "all" ? plural(visible, "package") +
        (searchSymbols && symbols ? "  /  " + plural(results.length, "symbol") : "") : "";
    }

    $("more").addEventListener("click", () => {
      const previous = grid.lastElementChild;
      nextPage();
      previous.nextElementSibling?.focus({ preventScroll: true });
    });
    for (const btn of categories) btn.addEventListener("click", () => {
      category = btn.dataset.cat;
      applySearch();
      window.scrollTo(0, 0);
    });
    $("reset").addEventListener("click", () => { category = "all"; clear(); });
    return filter;
  }

  function declarations() {
    const kind = $("kind");
    const links = [...$("sym-list").querySelectorAll("a")];
    const items = [...document.querySelectorAll(".item")].map((row, i) => ({
      row, nav: links[i], kind: row.dataset.kind,
      search: norm([row.dataset.kind, row.querySelector("code").textContent,
        row.querySelector(".doc")?.textContent || ""].join(" "))
    }));
    const counts = new Map();
    for (const s of items) counts.set(s.kind, (counts.get(s.kind) || 0) + 1);
    for (const [name, count] of counts) kind.add(new Option(name + " (" + count + ")", name));
    kind.value = counts.has(params.get("kind")) ? params.get("kind") : "";
    kind.addEventListener("change", () => { applySearch(); window.scrollTo(0, 0); });

    function filter(term) {
      const terms = term.split(/\s+/);
      sync("kind", kind.value);
      let count = 0;
      for (const s of items) {
        s.row.hidden = s.nav.hidden = (kind.value && s.kind !== kind.value) || !terms.every(t => s.search.includes(t));
        if (!s.row.hidden) count++;
      }
      $("symbol-count").textContent = count;
      $("no-results").hidden = count > 0 || !items.length;
    }

    function reveal() {
      let target;
      for (const s of items) {
        if ("#" + s.row.id === location.hash) {
          target = s;
          s.nav.setAttribute("aria-current", "location");
        } else s.nav.removeAttribute("aria-current");
      }
      if (!target) return;
      if (target.row.hidden) {
        kind.value = input.value = "";
        applySearch();
      }
      const list = $("sym-list");
      list.scrollTop = target.nav.offsetTop - list.offsetTop - list.clientHeight / 2;
      target.row.scrollIntoView({block: "start"});
    }

    // Build text nodes so signatures containing markup remain literal.
    function highlight(el) {
      const tokens = el.textContent.split(/\b(pub|fn|const|struct|enum|type|trait|service|needs|fails|linear|mut|move)\b/g);
      const fragment = document.createDocumentFragment();
      tokens.forEach((token, i) => {
        if (!(i % 2)) fragment.append(token);
        else {
          const b = document.createElement("b");
          b.textContent = token;
          fragment.append(b);
        }
      });
      el.replaceChildren(fragment);
    }
    for (const code of document.querySelectorAll(".signature code")) highlight(code);
    let timer;
    $("content").addEventListener("click", async event => {
      const btn = event.target.closest(".copy");
      if (!btn) return;
      const code = btn.parentElement.querySelector("code");
      const notice = $("notice");
      try {
        await navigator.clipboard.writeText(code.textContent);
        notice.textContent = "Declaration copied";
      } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        window.getSelection().removeAllRanges();
        window.getSelection().addRange(range);
        notice.textContent = "Declaration selected. Use your copy shortcut.";
      }
      notice.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => { notice.hidden = true; }, 2400);
    });
    window.addEventListener("hashchange", reveal);
    if (location.hash) document.fonts.ready.then(reveal);
    $("reset").addEventListener("click", () => { kind.value = ""; clear(); });
    return filter;
  }

  function clear() {
    input.value = "";
    applySearch();
    input.focus();
  }

  const render = $("q") ? directory() : declarations();
  input.value = params.get("q") || "";
  input.addEventListener("input", () => {
    applySearch();
    if (window.scrollY) window.scrollTo(0, 0);
  });
  $("clear").addEventListener("click", clear);
  document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "/" && !e.target.matches("input, select, textarea, [contenteditable]")) {
      e.preventDefault();
      input.focus();
      input.select();
    }
    if (e.key === "Escape" && e.target === input) {
      e.preventDefault();
      clear();
    }
  });
  applySearch();
})();
