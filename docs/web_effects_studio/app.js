(() => {
  "use strict";
  const THEME_NAMES = ["Industrial", "Paper", "Swiss", "HighContrast"];
  const { palette } = StudioUI;
  const PALETTES = [
    {
      bg: palette.bed, chrome: palette.face, card: palette.face, cardAlt: palette.raised,
      pill: palette.raised, border: palette.rule, text: palette.ink, dim: palette.secondary,
      muted: palette.muted, accent: palette.signal, accentSoft: palette.signal + "18",
      onAccent: palette.inverse, emerald: palette.ok, emeraldSoft: palette.ok + "1a",
      amber: palette.warn, amberSoft: palette.warn + "1a", rose: palette.fault,
      roseSoft: palette.fault + "1a", purple: palette.info,
      purpleSoft: palette.info + "1a", track: palette.rule
    },
    {
      bg: "#efece4", chrome: "#e7e2d6", card: "#f9f6f0", cardAlt: "#f1ece3",
      pill: "#e4ded2", border: "#c6beae", text: "#161c28", dim: "#525c6c",
      muted: "#767e8c", accent: "#2563eb", accentSoft: "rgba(37,99,235,0.14)",
      onAccent: "#ffffff", emerald: "#058c62", emeraldSoft: "rgba(5,140,98,0.14)",
      amber: "#c26606", amberSoft: "rgba(194,102,6,0.14)", rose: "#cc2040",
      roseSoft: "rgba(204,32,64,0.14)", purple: "#7234d6",
      purpleSoft: "rgba(114,52,214,0.14)", track: "#dcd6c8"
    },
    {
      bg: "#f5f5f7", chrome: "#eeeef2", card: "#ffffff", cardAlt: "#f6f6f8",
      pill: "#e8e8ec", border: "#d0d2d8", text: "#111114", dim: "#4e525c",
      muted: "#747882", accent: "#dc2626", accentSoft: "rgba(220,38,38,0.12)",
      onAccent: "#ffffff", emerald: "#058a60", emeraldSoft: "rgba(5,138,96,0.14)",
      amber: "#c26606", amberSoft: "rgba(194,102,6,0.14)", rose: "#d21c3c",
      roseSoft: "rgba(210,28,60,0.14)", purple: "#6d28d9",
      purpleSoft: "rgba(109,40,217,0.14)", track: "#e4e4e8"
    },
    {
      bg: "#000000", chrome: "#0a0a0e", card: "#0e0e14", cardAlt: "#181820",
      pill: "#1e1e28", border: "#b4bed2", text: "#ffffff", dim: "#e1e8f5",
      muted: "#b6c0d2", accent: "#ffe038", accentSoft: "rgba(255,224,56,0.22)",
      onAccent: "#000000", emerald: "#4af598", emeraldSoft: "rgba(74,245,152,0.20)",
      amber: "#ffc83c", amberSoft: "rgba(255,200,60,0.20)", rose: "#ff6e80",
      roseSoft: "rgba(255,110,128,0.20)", purple: "#cca8ff",
      purpleSoft: "rgba(204,168,255,0.20)", track: "#2a2a36"
    }
  ];

  const TAG_NAMES = ["ENTER", "COMMIT", "ERRDEFER", "RELEASE", "BEGIN", "END", "THEME", "ANNC"];
  const TAG_CLS = ["accent", "", "rose", "accent", "purple", "purple", "", "amber"];

  function fmtX100(v, suffix) {
    return `${Math.floor(v / 100)}.${String(v % 100).padStart(2, "0")}${suffix}`;
  }

  function applyPalette(themeIdx, reduced) {
    const p = PALETTES[themeIdx % 4];
    const r = document.documentElement.style;
    r.setProperty("--bg", p.bg);
    r.setProperty("--chrome", p.chrome);
    r.setProperty("--card", p.card);
    r.setProperty("--card-alt", p.cardAlt);
    r.setProperty("--pill", p.pill);
    r.setProperty("--border", p.border);
    r.setProperty("--text", p.text);
    r.setProperty("--dim", p.dim);
    r.setProperty("--muted", p.muted);
    r.setProperty("--accent", p.accent);
    r.setProperty("--accent-soft", p.accentSoft);
    r.setProperty("--on-accent", p.onAccent);
    r.setProperty("--emerald", p.emerald);
    r.setProperty("--emerald-soft", p.emeraldSoft);
    r.setProperty("--amber", p.amber);
    r.setProperty("--amber-soft", p.amberSoft);
    r.setProperty("--rose", p.rose);
    r.setProperty("--rose-soft", p.roseSoft);
    r.setProperty("--purple", p.purple);
    r.setProperty("--purple-soft", p.purpleSoft);
    r.setProperty("--track", p.track);
    r.setProperty("--motion", reduced || StudioUI.reduced ? "0ms" : "160ms");
    r.colorScheme = themeIdx === 1 || themeIdx === 2 ? "light" : "dark";
  }

  function benchRowHtml(title, meta, scalarUs, fastUs, fastLabel) {
    const s = Math.max(1, scalarUs);
    const f = Math.max(1, fastUs);
    const mx = Math.max(s, f);
    const spd = (s / f).toFixed(1) + "x";
    const fmt = (u) => (u >= 1000 ? `${(u / 1000).toFixed(1)} ms` : `${u} us`);
    return `
      <div class="bench-row">
        <div class="bench-head"><strong>${title}</strong><span class="badge">${spd}</span></div>
        <div class="bar-line"><span>scalar</span><div class="bar-track"><div class="bar-fill scalar" style="width:${(s / mx * 100).toFixed(1)}%"></div></div><span>${fmt(scalarUs)}</span></div>
        <div class="bar-line"><span style="color:var(--accent)">${fastLabel}</span><div class="bar-track"><div class="bar-fill simd" style="width:${Math.max(4, f / mx * 100).toFixed(1)}%"></div></div><span style="color:var(--emerald)">${fmt(fastUs)}</span></div>
        <div style="font-size:9.5px;color:var(--muted)">${meta}</div>
      </div>`;
  }

  function proofCardHtml(title, detail, pill) {
    return `<div class="proof-card"><div><strong>${title}</strong><small>${detail}</small></div><span class="badge">${pill}</span></div>`;
  }

  async function boot() {
    await StudioUI.loadFonts();
    const resp = await fetch("./effects_studio.wasm");
    const bytes = await resp.arrayBuffer();
    const mod = await WebAssembly.compile(bytes);
    const imports = WebAssembly.Module.imports(mod);
    const inst = await WebAssembly.instantiate(mod, {});
    const ex = inst.exports;
    ex.init_studio();
    if (StudioUI.reduced) ex.toggle_middleware(0);

    document.getElementById("wasm-badge").textContent = `${imports.length} JS IMPORTS`;
    document.getElementById("size-badge").textContent = `${(bytes.byteLength / 1024).toFixed(1)} KB WASM`;

    const mem = ex.memory;
    const render = () => {
      const s = new Uint32Array(mem.buffer, ex.get_state_ptr(), 16);
      const g = new Uint32Array(mem.buffer, ex.get_guard_ptr(), 16);
      const b = new Uint32Array(mem.buffer, ex.get_bench_ptr(), 16);
      const v = new Uint32Array(mem.buffer, ex.get_verify_ptr(), 16);
      const logCount = ex.get_log_count();
      const logs = new Uint32Array(mem.buffer, ex.get_log_ptr(), logCount * 4);

      const chosen = s[1], eff = s[2], redMw = s[3] !== 0, conMw = s[4] !== 0, audMw = s[5] !== 0;
      const rawC = s[6], effC = s[7], floor = s[8], mscale = s[9], fb = s[10] !== 0;
      // The compiled sample predates Industrial. Display the actual foreground
      // and background contrast for its replacement at slot zero.
      const industrial = Math.round(StudioUI.contrast(StudioUI.rgb(palette.bed), StudioUI.rgb(palette.ink)) * 100);
      applyPalette(eff, mscale === 0);

      document.getElementById("eff-theme-pill").textContent = THEME_NAMES[eff];
      document.querySelectorAll("#theme-btns button").forEach((btn) => {
        btn.classList.toggle("active", Number(btn.dataset.theme) === chosen);
      });

      const mwR = document.getElementById("mw-reduced");
      mwR.textContent = `[${redMw ? "ON" : "OFF"}] ThemeService.WithReducedMotion(${redMw})`;
      mwR.disabled = StudioUI.reduced;
      mwR.classList.toggle("on-purple", redMw);

      const mwC = document.getElementById("mw-contrast");
      mwC.textContent = `[${conMw ? "ON" : "OFF"}] ThemeService.WithMinContrast(${conMw ? 700 : 450})`;
      mwC.classList.toggle("on-amber", conMw);

      const mwA = document.getElementById("mw-audit");
      mwA.textContent = `[${audMw ? "ON" : "OFF"}] Focus/AnnouncerService.${audMw ? "Audited" : "Memory"}`;
      mwA.classList.toggle("on-emerald", audMw);

      document.getElementById("stack-outer").textContent = `outer: ThemeService.${chosen ? THEME_NAMES[chosen] : "PostIndustrial"}`;
      document.getElementById("stack-wrap").textContent = `wrap: WithReducedMotion(${mscale === 0})`;
      document.getElementById("stack-inner").textContent = `inner: WithMinContrast(${floor})`;
      document.getElementById("stack-result").textContent = fb ? `FALLBACK -> HighContrast` : `PASS -> ${THEME_NAMES[eff]}`;

      document.getElementById("m-contrast").textContent = fmtX100(eff ? effC : industrial, ":1");
      document.getElementById("m-motion").textContent = fmtX100(mscale, "x");
      document.getElementById("m-floor").textContent = `${fmtX100(chosen ? rawC : industrial, "")} / ${fmtX100(floor, "")}`;
      document.getElementById("m-telem").textContent = `${s[11]} ev · ${s[12]} ann`;

      const phase = g[0];
      document.querySelectorAll("[data-guard]").forEach((btn) => {
        btn.classList.toggle("active", Number(btn.dataset.guard) === phase);
      });
      document.getElementById("card-focus").className = "guard-card" + (phase === 1 ? " warn" : "");
      document.getElementById("st-trapped").className = "state-pill" + (phase === 1 ? " warn" : "");
      document.getElementById("st-released").className = "state-pill" + (phase !== 1 ? " ok" : "");
      document.getElementById("kv-focus").innerHTML =
        `scope_id: ${g[1]}<br>prev: ${g[2]} &rarr; restored: ${g[3]}<br>depth: ${g[4]} / 8`;

      const rolled = g[10] !== 0;
      document.getElementById("card-tx").className = "guard-card" + (rolled ? " err" : "");
      document.getElementById("tx-badge").textContent = rolled ? "errdefer" : "defer";
      document.getElementById("tx-badge").className = "badge" + (rolled ? " rose" : "");
      document.getElementById("st-tx-end").textContent = rolled ? "ROLLBACK" : "COMMIT";
      document.getElementById("st-tx-end").className = "state-pill " + (rolled ? "err" : "ok");
      document.getElementById("kv-tx").innerHTML =
        `tx_id: ${g[5]} &middot; ops: ${g[11]}<br>snap: ${g[6]} &rarr; final: ${g[8]}<br>` +
        (rolled ? `<span style="color:var(--rose)">TxLimitExceeded ${g[7]}&gt;${g[9]}</span>` : `candidate: ${g[7]} &le; ${g[9]}`);

      document.getElementById("kv-frame").innerHTML =
        `frame_id: #${g[12]}<br>draws: ${g[13]} &middot; depth: ${g[14]}<br>duration: ${g[15]} us`;

      const strip = document.getElementById("log-strip");
      strip.innerHTML = "";
      for (let i = 0; i < logCount; i++) {
        const id = logs[i * 4 + 1], val = logs[i * 4 + 2], tag = logs[i * 4 + 3];
        const span = document.createElement("span");
        span.className = "badge " + (TAG_CLS[tag] || "");
        span.textContent = `${TAG_NAMES[tag] || "EV"} #${id} (${val})`;
        strip.appendChild(span);
      }

      document.getElementById("bench-body").innerHTML =
        benchRowHtml("HIT-TEST 16,384 UiRects", `hits=${b[2]} · parity=EXACT`, b[0], b[1], "f32x4") +
        benchRowHtml("SRGB LUMA 16,384 Rgba", `checksum=${b[6]} · eps<=5e-4`, b[4], b[5], "f32x4") +
        benchRowHtml("FILTER 100,000 Rows", `matched=${b[10]} (WASM sample) · parity=OK`, b[8], b[9], "par");

      const mutOk = v[10] === 1 && v[11] === 1;
      document.getElementById("mutant-badge").textContent = mutOk ? "2/2 MUTANTS" : "MISS";
      document.getElementById("verify-body").innerHTML =
        proofCardHtml("bm_dock.explore", `deadlock-free · ${v[1]} states`, v[0] ? "PROVED" : "FAIL") +
        proofCardHtml("bm_dock.conform", `${v[3]} leaves / ${v[4]} splits / ${v[5]} tabs`, v[2] ? "PASS" : "FAIL") +
        proofCardHtml("bm_theme.wcag", `symmetry & [1, 21] · ${v[7]} live WASM pairs`, v[6] ? "PROVED" : "FAIL") +
        proofCardHtml("bm_vector.earcut", `rounded_rect · ${v[9]} tris`, v[8] ? "PROVED" : "FAIL") +
        proofCardHtml("verify.breaks", "orphan_leaf + ratio_range mutants", mutOk ? "CAUGHT" : "MISS");

      document.getElementById("status-line").textContent =
        `clk=${s[15]} · imports=${imports.length} · wasm=${bytes.byteLength} B · active=${THEME_NAMES[eff]}`;
    };

    document.querySelectorAll("#theme-btns button").forEach((btn) => {
      btn.addEventListener("click", () => { ex.set_theme(Number(btn.dataset.theme)); render(); });
    });
    document.getElementById("mw-reduced").addEventListener("click", () => { ex.toggle_middleware(0); render(); });
    document.getElementById("mw-contrast").addEventListener("click", () => { ex.toggle_middleware(1); render(); });
    document.getElementById("mw-audit").addEventListener("click", () => { ex.toggle_middleware(2); render(); });
    document.querySelectorAll("[data-guard]").forEach((btn) => {
      btn.addEventListener("click", () => { ex.step_guard(Number(btn.dataset.guard)); render(); });
    });
    document.getElementById("btn-bench").addEventListener("click", () => { ex.run_bench(); ex.run_verify(); render(); });
    render();
  }

  boot().catch((err) => {
    document.getElementById("status-line").textContent = "WASM load failed: " + err;
  });
})();
