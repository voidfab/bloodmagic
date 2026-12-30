// Optional interaction checks for a local docs server or the Pages deployment.
// See docs/guides/industrial-components.md for a temporary Playwright install.
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

const base = new URL(process.argv[2] || "http://localhost:8080/");
if (!base.pathname.endsWith("/")) base.pathname += "/";

async function checkCatalog(page) {
  await page.goto(new URL("storybook/", base).href);
  await page.waitForSelector("#compact-catalog option[value^=bm_]", { state: "attached" });
  const results = await page.evaluate(() => {
    const get = id => document.getElementById(id);
    const select = get("compact-catalog");
    const stories = [...select.options].map(o => o.value).filter(Boolean);
    const studios = [], shared = {}, failures = [];
    for (const name of stories) {
      select.value = name;
      select.dispatchEvent(new Event("change"));
      const code = Boolean(get("mini-stage").querySelector(".sample-split"));
      const label = get("tab-preview").textContent;
      if ((label === "Code preview") !== code || !["Design preview", "Code preview", "Overview"].includes(label)) {
        failures.push(name + " preview label");
      }
      if (!get("tab-studio").getClientRects().length) failures.push(name + " studio tab");
      if (get("btn-open-studio").hidden) {
        get("tab-studio").click();
        if (!get("no-studio").getClientRects().length || !get("availability-detail").textContent.trim()
            || get("studio-iframe").hasAttribute("src")) failures.push(name + " missing explanation");
        const link = get("shared-studio");
        // Exercise a non-default route for each shared host in the studio sweep.
        if (!link.hidden && Number(new URL(link.href).searchParams.get("mode")) > 0) {
          shared[link.pathname] = link.href;
        }
        get("tab-preview").click();
      } else {
        studios.push(get("btn-open-studio").href);
      }
    }
    return { studios, shared, failures, count: stories.length };
  });
  assert.deepEqual(results.failures, []);
  assert(results.studios.length > 0);
  return results;
}

async function checkGuides(page, transferTime) {
  await page.goto(new URL("guides/", base).href);
  await page.waitForSelector('main a[href*="?read="]');
  const guides = await page.locator('main a[href*="?read="]').evaluateAll(links => links.map(a => a.href));
  assert.equal(Number(await page.textContent("#guide-count")), new Set(guides).size);
  for (const url of new Set(guides)) {
    await page.goto(url);
    // Loading the article requires both Markdown and the reader module.
    // Include the failing URL and diagnostic instead of an anonymous timeout.
    try {
      await page.waitForFunction(() => {
        const article = document.querySelector(".guide-content");
        return article?.querySelector("h1") || article?.textContent.includes("could not be displayed");
      }, undefined, { timeout: transferTime });
      assert(await page.locator(".guide-content h1").isVisible(), "Guide heading missing");
    } catch (error) {
      const message = await page.locator("main").textContent({ timeout: 1000 }).catch(() => "");
      throw Error(url + " failed to render. " + message.trim().slice(-260), { cause: error });
    }
    assert.equal(await page.locator(".guide-content .badge-open").count(), 0, url + " unclosed code block");
    if (url.includes("read=field-survey")) {
      await page.waitForSelector("#rebuild-and-verify");
      const terrain = page.getByRole("link", { name: "Measure terrain", exact: true });
      const target = new URL(await terrain.getAttribute("href"), page.url());
      assert.equal(target.searchParams.get("read"), "blueprints");
      assert.equal(target.hash, "#measure-terrain");
      for (const pkg of ["bm_geo", "bm_map_tiles", "bm_map_topo", "bm_map_galaxy"]) {
        const links = page.locator(`.guide-content a[href$="/api/${pkg}.html"]`);
        assert.deepEqual(await links.allTextContents(), [pkg], "Package name changed in the guide");
      }
    }
    if (url.includes("read=blueprints")) {
      await page.waitForSelector("#export-and-reopen");
      await page.waitForSelector("#measure-terrain");
      const viewshed = page.locator('.guide-content a[href*="view=analysis"][href*="tag=CAM-202"]');
      const link = new URL(await viewshed.getAttribute("href"), page.url());
      assert.equal(link.searchParams.get("site"), "campus");
      assert.equal(link.searchParams.get("tool"), "viewshed");
      assert.equal(await page.locator('.guide-content a[href$="/api/bm_map_plans.html"]').count(), 1);
      assert.ok(await page.locator('.guide-content a[href*="web_blueprint_studio/"]').count());
    }
    if (url.includes("read=cartography")) {
      const modes = await page.locator('.guide-content a[href*="web_map_studio/"]').evaluateAll(links =>
        links.map(a => new URL(a.href).searchParams.get("mode")));
      for (const mode of ["3","7","8","9"]) assert(modes.includes(mode), "Missing map view " + mode);
      // The galaxy, the globe and the coast have pages of their own.
      for (const view of ["galaxy", "globe", "coast"]) {
        assert(await page.locator(`.guide-content a[href*="web_map_studio/${view}.html"]`).count(), "Missing map page " + view);
      }
      assert.equal(await page.locator('.guide-content a[href$="/api/bm_cartography_view.html"]').count(), 1);
    }
    if (url.includes("read=survey-control")) {
      await page.waitForSelector("#independent-checks");
      const control = await page.locator('.guide-content a[href*="web_map_studio/"]').evaluateAll(links =>
        links.map(a => new URL(a.href)).filter(url => url.searchParams.has("mode")).map(url => Object.fromEntries(url.searchParams)));
      assert(control.some(link => link.mode === "6" && link.scene === "rim"), "Missing imagery example");
      assert(control.some(link => link.mode === "6" && link.check === "ground"), "Missing full elevation check");
      assert.equal(await page.locator('.guide-content a[href$="/data/rim-utm.csv"]').count(), 1);
      assert.equal(await page.locator('.guide-content a[href$="/api/bm_geo.html"]').count(), 1);
    }
    if (url.includes("read=industrial-components")) {
      await page.waitForSelector("#try-it-locally");
    }
  }
}

// How each studio with sound is started: the keys to press, and the address when the first view is silent.
// A studio that can make sound and is missing here fails the check.
const SOUND = {
  web_audio_master: { keys: ["Space"] },
  web_kinetic_board: { keys: ["m"] },
  web_lidar_scan: { keys: ["m"] },
  web_patch_bay: { keys: ["m"] },
  web_sacred_geometry: { keys: ["m"] },
  web_sigint_sdr: { keys: ["m"] },
  web_sparse_pde: { keys: ["s"] },
  web_synth_rig: { keys: ["a"] },
  web_terrain_audio: { keys: ["Space"] },
  web_timeline_studio: { keys: ["Space"] },
  web_umbra_studio: { keys: ["m", "Space"] },
  web_visual_craft: { keys: ["s", "Space"], query: "?study=15&engine=cpu" }
};

// Runs before a page's own scripts and listens to what reaches the speakers.
function listen() {
  const heard = window.__heard = { sound: false };
  const connect = AudioNode.prototype.connect;
  const ears = new Map();
  AudioNode.prototype.connect = function (to, ...rest) {
    const made = connect.call(this, to, ...rest);
    if (to === this.context.destination) {
      let ear = ears.get(this.context);
      if (!ear) {
        ear = this.context.createAnalyser();
        ears.set(this.context, ear);
        const samples = new Float32Array(ear.fftSize);
        const timer = setInterval(() => {
          ear.getFloatTimeDomainData(samples);
          if (samples.some(v => v !== 0)) { heard.sound = true; clearInterval(timer); }
        }, 10);
      }
      connect.call(this, ear);
    }
    return made;
  };
}

/// Play one studio: silent when it opens, heard once it is asked to play.
async function checkSound(page, name, transferTime) {
  const { keys, query = "" } = SOUND[name];
  await page.goto("about:blank");
  await page.goto(new URL(`${name}/${query}`, base).href);
  await page.waitForLoadState("networkidle", { timeout: transferTime });
  await page.waitForFunction(() => {
    const status = document.querySelector("[role=status]");
    return !status || !status.getClientRects().length || !document.querySelector("canvas[data-blood]");
  }, undefined, { timeout: transferTime });
  assert.equal(await page.evaluate(() => window.__heard.sound), false, name + " sounds before it is asked to");
  for (const key of keys) await page.keyboard.press(key, { delay: 120 });
  await page.waitForFunction(() => window.__heard.sound, undefined, { timeout: 15000 })
    .catch(() => { throw Error(name + " stays silent after " + keys.join(", ")); });
}

async function checkGalleryBoot(page, transferTime) {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const core = "**/playground_core.wasm";
  const pause = async route => {
    await held;
    await route.continue();
  };
  await page.route(core, pause);
  const card = page.locator('article[data-showcase="trail_inspector"]');
  const flip = card.locator(".btn-card-flip");
  try {
    await Promise.all([
      page.waitForRequest(core, { timeout: transferTime }),
      page.goto(new URL("playground.html", base).href, { waitUntil: "domcontentloaded" })
    ]);
    await flip.click();
    assert.equal(await flip.innerText(), "Show diagram");
    await card.locator(".stage-inspect").waitFor();
    await flip.click();
    await card.locator(".btn-mount-frame").click();
    await card.frameLocator("iframe").locator("body[data-ready] canvas[data-blood]").waitFor({ timeout: transferTime });
  } finally {
    release();
  }
  await page.locator("#status-line").filter({ hasText: "studios" }).waitFor({ timeout: transferTime });
  await page.unroute(core, pause);
  await flip.click();
  assert.equal(await flip.innerText(), "Show studio");
  await flip.click();
  await card.locator("iframe").waitFor();
}

async function main() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.setDefaultTimeout(15000);
    // Allow for a cold hosted document and module download. Keep the
    // shorter limit for UI assertions and for the local test server.
    const transferTime = base.protocol === "https:" ? 60000 : 15000;
    page.setDefaultNavigationTimeout(transferTime);
    page.on("pageerror", e => errors.push(page.url() + " " + e.message));
    page.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + r.url()); });
    await checkGalleryBoot(page, transferTime);
    await page.waitForSelector(".showcase-card");
    const cards = await page.locator(".showcase-card").count();
    assert.equal(Number(await page.textContent("#showcase-count")), cards);
    await page.goto(new URL("api/", base).href);
    await page.fill("#q", "bm_nodegraph create_styled");
    await page.locator(".symbol-link").filter({ hasText: "bm_nodegraph" }).first().click();
    await page.waitForSelector(".item:target .source");
    assert.match(page.url(), /bm_nodegraph\.html#.*create-styled/);
    await checkGuides(page, transferTime);
    const { studios, shared, count } = await checkCatalog(page);
    assert.equal(studios.length, cards, "Playground and Storybook studio counts differ");
    assert.equal(Number(await page.textContent("#story-count")), count);
    assert.equal(parseInt(await page.textContent("#studio-count"), 10), cards);
    assert.equal(await page.textContent('[data-view="studios"]'), `All studios (${cards})`);
    assert.equal((await page.textContent("#catalog-totals")).replace(/\s+/g, " "), `${count} components / ${cards} studios`);
    // Probe any early driver before releasing the WASM request. A snapshot
    // may report that it is still loading, but must not read uninitialized memory.
    const wasm = /\.wasm(?:\?.*)?$/;
    async function probe(route) {
      try {
        await page.evaluate(() => { window.__bloodmagic?.snapshot?.(); });
      } catch (error) {
        errors.push(page.url() + " loading " + route.request().url() + " " + error.message);
      } finally {
        await route.continue();
      }
    }
    // A studio can make sound when its module exports audio or a script of its own opens an audio context.
    const sounding = new Set(), sources = new Map();
    page.on("response", r => {
      const script = r.request().resourceType() === "script";
      if (wasm.test(r.url()) || (script && !r.url().endsWith("/shared/blood_surface.js"))) sources.set(r.url(), r.frame().url());
    });
    for (const studio of new Set(studios)) {
      const url = shared[new URL(studio).pathname] || studio;
      try {
        // Finish the previous document before watching for the first module.
        // Both Storybook and individual studios can import additional WASM.
        await page.goto("about:blank");
        await page.route(wasm, probe);
        const [module] = await Promise.all([page.waitForResponse(wasm, { timeout: transferTime }), page.goto(url)]);
        assert(module.ok(), module.url());
        await module.finished();
        const { pathname, searchParams } = new URL(url);
        const mode = searchParams.get("mode");
        if (mode !== null) {
          await page.waitForFunction(index => {
            if (document.querySelector('canvas[data-blood="./plates.wasm"]')) {
              const label = document.querySelector("[data-blood-live]")?.textContent;
              return document.body.hasAttribute("data-ready") &&
                label?.startsWith(["BLACKPINE,", "MERIDIAN,", "CASCADE 17,", "ST. HELENS,", "RELAY,"][index]);
            }
            if (document.querySelector('canvas[data-blood="./geometry.wasm"]')) {
              const label = document.querySelector("[data-blood-live]")?.textContent;
              return label?.startsWith(["Seed of Life.", "Vesica piscis.", "Star tetrahedron.", "Golden spiral.", "Hopf fibration.", "Metatron's cube."][index]);
            }
            if (document.querySelector('canvas[data-blood="./signals.wasm"]')) {
              const label = document.querySelector("[data-blood-live]")?.textContent;
              return label?.startsWith(["Radar ", "Channels.", "ADD DATA"][index]);
            }
            const tabs = document.querySelectorAll('.tabs [role="tab"], .mode-btn, .page-btn, nav button[data-mode]');
            // IDs are stable across layouts. Map Atlas places its newer
            // LiDAR and Control tabs before Globe and Galaxy.
            const tab = [...tabs].find(t => t.dataset.mode === String(index)) || tabs[index];
            if (tab) return tab.matches('[aria-selected="true"], [aria-current="true"], .active');
            return index === 1 && document.querySelector("#btn-pt-stage")?.classList.contains("active");
          }, Number(mode));
        }
        if (pathname.includes("/web_schematic_studio/") || pathname.includes("/web_signals_studio/") || pathname.includes("/web_project_studio/") || pathname.includes("/web_interchange_studio/") || pathname.includes("/web_umbra_studio/")) {
          await page.waitForSelector("body[data-ready]", { timeout: transferTime });
        }
        await page.setViewportSize({ width: 390, height: 844 });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Page overflows");
        await page.setViewportSize({ width: 1440, height: 900 });
        // A pending snapshot needs this page's execution context until it returns.
        await page.unrouteAll({ behavior: "wait" });
      } catch (error) {
        throw new Error(url + " " + error.message, { cause: error });
      }
    }
    for (const [url, from] of sources) {
      // Read again, since the browser drops what it loaded once the page changes
      const body = await (await page.request.get(url)).body();
      const able = wasm.test(url)
        ? WebAssembly.Module.exports(new WebAssembly.Module(body)).some(e => e.name === "audio")
        : body.includes("AudioContext");
      if (able) sounding.add(from);
    }
    const players = new Set([...sounding].map(url => new URL(url).pathname.split("/").at(-2)));
    await page.addInitScript(listen);
    assert(players.size > 0, "No studio with sound was found");
    for (const name of players) assert(SOUND[name], name + " can make sound. Add the keys that play it to SOUND");
    for (const name of Object.keys(SOUND)) {
      assert(players.has(name), name + " is listed in SOUND but makes no sound");
      await checkSound(page, name, transferTime);
    }
    assert.deepEqual(errors, []);
    console.log("Checked API search, guides, %d stories, %d studios and sound in %d studios.", count, cards, players.size);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
