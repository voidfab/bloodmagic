import {Streets,Region,TileInspector} from "./map-sheet.js";
import {Island} from "./island.js";
import {Galaxy} from "./galaxy.js";
import {Globe} from "./globe.js";
import {SurveyControl} from "./control.js";
import {FieldSurvey} from "./field.js";
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  let survey,control,wasm,chart;
  const charts=new Map();
  const MAP_MODES=["topo", "normal", "satellite", "globe", "galaxy", "lidar", "control", "streets", "region", "tiles"];
  const state={mode:StudioUI.initialMode(MAP_MODES.length)};
  const fieldActive=()=>state.mode===6||state.mode===5||(state.mode<=2&&$("scene").value!=="island");

  let inspection=null;
  function activateChart(){
    const View=fieldActive()?null:state.mode===3?Globe:state.mode===4?Galaxy:
      state.mode===7?Streets:state.mode===8?Region:state.mode===9?TileInspector:Island;
    if(!wasm)return;
    if(chart?.constructor!==View){
      chart?.show(false);chart=null;
      if(!View)return;
      if(!charts.has(View))charts.set(View,new View(wasm));
      chart=charts.get(View);
    }
    if(inspection&&chart instanceof TileInspector){
      chart.accept(inspection);inspection=null;
    }
    chart.setMode?.(state.mode);
    if(!chart.active||!chart.ready)chart.show(true);
  }

  function updateUI() {
    const external=$("scene").value==="local" && survey?.sources.local;
    if(external && !external.values && state.mode<=1)state.mode=2;
    if(external?.values && state.mode===2 && !external.overlay)state.mode=0;
    document.querySelectorAll(".mode-btn").forEach((b) => {
      b.disabled=!!(external && !external.values && Number(b.dataset.mode)<=1);
      const selected=Number(b.dataset.mode) === state.mode;
      b.classList.toggle("active", selected);
      b.setAttribute("aria-pressed",String(selected));
    });
    const field=fieldActive(),reference=state.mode===6,mapping=field&&!reference;
    activateChart();
    $("field").hidden=$("field-footer").hidden=!mapping;
    $("control").hidden=$("control-footer").hidden=!reference;
    $("open-height-check").hidden=!reference;
    $("scene").hidden=state.mode>2;
    if(survey && (survey.active!==mapping || (mapping && (survey.mode!==state.mode ||
      (state.mode!==5 && survey.sources.current!==survey.sources.selected)))))survey.show(mapping,state.mode);
    if(control && control.active!==reference)control.show(reference);
  }
  function bindEvents(){
    window.addEventListener("inspect-archive",e=>{
      inspection=e.detail;state.mode=9;updateUI();
    });
    $("scene").onchange=()=>{
      if($("scene").value==="rim" && !survey?.sources.rim){
        $("scene").value=survey?.active?survey.sources.name:"island";
        survey?.sources.openRim(state.mode);
        return;
      }
      updateUI();
    };
    document.querySelectorAll(".mode-btn").forEach((b) => {
      b.addEventListener("click", () => {
        if(Number(b.dataset.mode)===2 && $("scene").value==="local" && survey?.sources.local?.values && !survey.sources.local.overlay){
          survey.sources.open(true);return;
        }
        state.mode = Number(b.dataset.mode);
        updateUI();
      });
    });
    $("btn-reset").onclick=()=>{
      if(chart)chart.reset();
      else if(state.mode===6)control?.reset();
      else survey?.reset();
    };
    window.addEventListener("keydown", (e) => {
      if (e.metaKey || e.altKey || e.ctrlKey || e.target.matches("input,select,textarea") || document.querySelector("dialog[open]"))return;
      if (/^[0-9]$/.test(e.key) && (+e.key||10)<=MAP_MODES.length) {
        document.querySelector('.mode-btn[data-mode="' + ((Number(e.key)||10)-1) + '"]').click();
      } else if (e.key === "r" || e.key === "R") {
        $("btn-reset").click();
      }
    });
  }

  async function boot(){
    try{
      await StudioUI.loadFonts();
      const resp=await fetch("map_atlas_studio.wasm?site=1");
      if(!resp.ok)throw Error("Missing Atlas module ("+resp.status+")");
      const mod=await WebAssembly.compile(await resp.arrayBuffer());
      wasm=(await WebAssembly.instantiate(mod,{})).exports;
      bindEvents();
      survey=new FieldSurvey(wasm,mod,(scene,mode)=>{
        $("scene").value=scene;
        state.mode=mode;
        updateUI();
      });
      control=new SurveyControl(survey);
      const fieldExport=$("export-btn").onclick;
      $("export-btn").onclick=()=>chart?chart.exportDialog():fieldExport();
      $("scene").disabled=false;
      const scene=new URLSearchParams(location.search).get("scene");
      if(state.mode<=2 && scene==="rim"){
        // Skip the regional archives on a direct link. Closing the loader
        // before it succeeds should still open a usable regional survey.
        $("data-dialog").addEventListener("close",updateUI,{once:true});
        survey.sources.openRim(state.mode);
      } else {
        if(scene==="island")$("scene").value="island";
        updateUI();
      }
    }catch(err){
      $("atlas-error").textContent="Could not open the atlas. "+err.message;
      $("atlas-error").hidden=false;
      console.error(err);
    }
  }

  function bmSnapshot() {
    const controls = Array.from(document.querySelectorAll("button, input, select")).map((el, i) => ({
      ref: `@e${i + 1}`,
      id: el.id || null,
      tag: el.tagName.toLowerCase(),
      label: (el.textContent || el.getAttribute("aria-label") || el.id || "").trim().slice(0, 32),
      value: el.matches("input,select") ? el.value : (el.classList.contains("active") ? 1 : 0),
      active: el.classList.contains("active"),
    }));
    const atlas=chart?.snapshot()??null;
    return {
      version: "1.0",
      app: "map_atlas_studio",
      mode: state.mode,
      route: MAP_MODES[state.mode] || String(state.mode),
      seed: atlas?.seed??1337,
      wasmLoaded: Boolean(wasm),
      survey: state.mode===6 ? control?.snapshot() : fieldActive() ? survey?.snapshot() : null,
      atlas,
      telemetry: {
        land: atlas?.land??"",
        contours: atlas?.contours??"",
        tile: state.mode===6?$("control-key").textContent:fieldActive()?$("tile-detail").textContent:atlas?.tile??"",
        stars: atlas?.stars??"",
        hops: atlas?.route?.length??"",
      },
      controls,
    };
  }
  function bmResolve(sel) {
    if (!sel) return null;
    const s = String(sel).trim();
    const em = s.match(/^@?e(\d+)$/i);
    if (em) return document.querySelectorAll("button, input, select")[Number(em[1]) - 1] || null;
    return document.querySelector(s) || document.getElementById(s.replace(/^#/, ""));
  }
  window.__bloodmagic = {
    version: "1.0",
    app: "map_atlas_studio",
    snapshot: bmSnapshot,
    compact() {
      const s = bmSnapshot();
      return [`APP ${s.app} route=${s.route} seed=${s.seed}`, ...s.controls.slice(0, 24).map((c) => `${c.ref} ${c.tag} "${c.label}" val=${c.value}${c.active ? " [ON]" : ""}`)].join("\n");
    },
    click(sel) {
      const el = bmResolve(sel);
      if (!el) return { ok: false, status: "ERR_NOT_FOUND" };
      el.click();
      return { ok: true, status: "OK", route: MAP_MODES[state.mode] || String(state.mode) };
    },
    setValue(sel, val) {
      const el = bmResolve(sel);
      if (!el) return { ok: false, status: "ERR_NOT_FOUND" };
      el.value = String(val);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return { ok: true, status: "OK", value: el.value };
    },
    navigate(mode) {
      const slug=String(mode || "").toLowerCase();
      const idx = typeof mode === "number" ? mode : ({terrain:0,analysis:1,imagery:2}[slug] ?? MAP_MODES.indexOf(slug));
      const btn = document.querySelector(`.mode-btn[data-mode="${idx >= 0 ? idx : mode}"]`);
      if (!btn) return { ok: false, status: "ERR_BAD_ROUTE" };
      btn.click();
      return { ok: true, status: "OK", mode: state.mode, route: MAP_MODES[state.mode] };
    },
    assertState(sel, expected) {
      if (sel === "route" || sel === "mode") {
        const ok = String(state.mode) === String(expected) || MAP_MODES[state.mode] === String(expected).toLowerCase();
        return { ok, actual: MAP_MODES[state.mode], expected };
      }
      if (sel === "seed") return { ok: String(bmSnapshot().seed) === String(expected), actual: bmSnapshot().seed, expected };
      const el = bmResolve(sel);
      if (!el) return { ok: false, status: "ERR_NOT_FOUND" };
      const actual = el.matches("input,select") ? el.value : (el.classList.contains("active") ? 1 : 0);
      return { ok: String(actual) === String(expected), actual, expected };
    },
    mcpTools() {
      return { app: "map_atlas_studio", tools: ["snapshot", "click", "setValue", "navigate", "assertState"] };
    },
  };

  boot();
})();
