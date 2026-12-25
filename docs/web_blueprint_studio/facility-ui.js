// Static shell. Project text, tags and file names are assigned via textContent.
import {icon} from "./icons.js";
import {disciplines} from "./fixtures.js";
export function createFacility(){
  const el=document.createElement("section");
  el.id="workspace";el.setAttribute("aria-label","3D site and devices");el.hidden=true;
  el.innerHTML=`<div class="fac-head">
    <h1 class="brand"><span class="bm-mark" aria-hidden="true"></span> Blueprint Studio</h1>
    <div class="facility-name"><h2 id="fac-title"></h2><span id="fac-mode"></span></div>
    <nav class="group" aria-label="Site view">
      <button data-scene="model" data-icon="cube">3D site</button>
      <button data-scene="eye" data-icon="eye">Eye level</button>
      <button data-scene="plan" data-icon="plane">Plan</button>
      <button data-scene="section" data-icon="section">Section</button>
    </nav>
    <div class="row fac-actions">
      <button id="fac-editor" data-icon="back">Edit sheets</button>
      <button id="fac-undo" title="Undo" aria-label="Undo" data-icon="undo"></button>
      <button id="fac-redo" title="Redo" aria-label="Redo" data-icon="redo"></button>
      <button id="fac-export" data-icon="save" class="primary">Export</button>
    </div>
  </div>
  <div class="fac-grid">
    <div class="fac-view">
      <div class="fac-bar">
        <select id="fac-level" aria-label="Active level"></select>
        <button id="fac-solo" data-icon="layers" title="Isolate active level">Isolate</button>
        <button id="fac-cut" data-icon="section" title="Show cutting controls">Cut</button>
        <button id="fac-xray" title="Show hidden edges" aria-pressed="false" hidden>X-ray</button>
        <select id="fac-stops" aria-label="Saved viewpoint" hidden></select>
        <button id="fac-start-walk" title="Walk through saved camera moves" hidden>Walk</button>
        <button id="fac-save-stop" data-icon="save" title="Save viewpoint" aria-label="Save viewpoint" hidden></button>
        <span class="spring"></span>
        <div class="fac-sources group" id="fac-sources" hidden>
          <button data-ground="terrain">Relief</button><button data-ground="imagery">Aerial</button><button data-ground="points">LiDAR</button>
        </div>
        <button id="fac-analyze" data-icon="measure" aria-haspopup="dialog" hidden>Analyze</button>
        <button id="fac-spin" title="Orbit" aria-label="Orbit" data-icon="play"></button>
        <button id="fac-fit" title="Fit view" aria-label="Fit view" data-icon="fit">Fit</button>
        <button id="fac-new" data-icon="add">Place</button>
      </div>
      <div class="fac-stage">
        <canvas id="fac-map" tabindex="0" aria-label="Site view"></canvas>
        <div class="fac-info"><strong id="fac-scene"></strong><span id="fac-detail"></span></div>
        <div class="fac-zoom">
          <button id="fac-plus" data-icon="add" title="Zoom in" aria-label="Zoom in"></button>
          <button id="fac-minus" data-icon="minus" title="Zoom out" aria-label="Zoom out"></button>
        </div>
        <div id="fac-steps" hidden>
          <button data-step="w" aria-label="Move forward" title="Forward (W)">↑</button>
          <button data-step="a" aria-label="Move left" title="Left (A)">←</button>
          <button data-step="s" aria-label="Move back" title="Back (S)">↓</button>
          <button data-step="d" aria-label="Move right" title="Right (D)">→</button>
        </div>
        <div class="fac-pick" hidden id="fac-pick"><span id="fac-place-hint"></span><button id="fac-cancel">Cancel</button></div>
        <div id="fac-levels" aria-label="Level shortcuts"></div>
        <span id="fac-pose"></span>
        <div id="fac-walk" role="group" aria-label="Walkthrough" hidden>
          <button id="fac-walk-play" data-icon="play" aria-label="Play walkthrough"></button>
          <button id="fac-walk-prev" title="Previous move" aria-label="Previous move">‹</button>
          <label><span id="fac-walk-name"></span><input type="range" min="0" max="1000" id="fac-walk-seek" aria-label="Position in camera move"></label>
          <button id="fac-walk-next" title="Next move" aria-label="Next move">›</button>
          <button id="fac-walk-close" data-icon="close" aria-label="Exit walkthrough" title="Exit walkthrough"></button>
        </div>
      </div>
      <div id="fac-slice" hidden>
        <div class="row">
          <select id="fac-axis" aria-label="Cut axis"><option value="y">Y · Front</option><option value="x">X · Side</option><option value="z">Z · Height</option></select>
          <label class="row">Cut <input id="fac-station" type="range" min="0" max="1000"></label>
          <output for="fac-station" id="fac-distance"></output>
          <button id="fac-reverse">Flip</button>
          <label id="fac-band" class="row">Width <input type="number" min="0.05" max="5000" step="any" id="fac-width" value="6"> m</label>
        </div>
        <canvas id="fac-profile" aria-label="Linked cross-section"></canvas>
      </div>
      <div class="fac-strip"><span id="fac-hint" role="status"></span><span id="fac-count"></span></div>
    </div>
    <div class="fac-rail">
      <div class="fac-overview">
        <button id="fac-swap"><strong id="fac-mini-title"></strong><span id="fac-mini-code"></span><span class="spring"></span>Expand <i id="fac-expand"></i></button>
        <canvas id="fac-mini" tabindex="0" aria-label="Linked view"></canvas>
      </div>
      <div class="fac-tabs group" role="group" aria-label="Site tools">
        <button data-pane="devices">Devices</button><button data-pane="layers">Layers</button><button data-pane="survey">Survey</button>
      </div>
      <div id="fac-devices">
        <div class="fac-find">
          <input type="search" id="fac-search" aria-label="Find tag, room or device" placeholder="Find tag, room or device">
          <div class="row"><select id="fac-group" aria-label="Device system"></select><select id="fac-scope" aria-label="Directory scope"><option value="level">This level</option><option value="all">All levels</option></select></div>
        </div>
        <div class="fac-legend"><span id="fac-quantity"></span><span>Point schedule</span></div>
        <div id="fac-list" aria-label="Device and door directory"></div>
        <div id="fac-inspector"></div>
      </div>
      <div id="fac-layers" hidden>
        <h2>Wireframe</h2>
        <div id="fac-visibility"></div>
        <label class="fac-slider">Separate levels<input id="fac-gap" type="range" min="0" max="14" step=".1" value="0"><output for="fac-gap"></output></label>
        <div class="fac-pair"><label><input data-show="decks" type="checkbox" checked>Deck fill</label><label><input data-show="markers" type="checkbox" checked>Markers</label></div>
        <h2>Systems</h2>
        <div id="fac-domains"></div>
        <h2>Site layers</h2>
        <div id="fac-ground"></div>
      </div>
      <div id="fac-survey" hidden></div>
    </div>
  </div>
  <div class="fac-foot"><span id="fac-position"></span><span id="fac-credit"></span><a id="fac-flow" href="../web_strata_studio/?mode=2&amp;view=flow" hidden target="_blank" rel="noopener">Station flow ↗</a><a href="../guides/?read=blueprints" target="_blank" rel="noopener">Guide ↗</a></div>
  <dialog id="fac-dialog" aria-labelledby="fac-dialog-title"><div class="heading"><h2 id="fac-dialog-title"></h2>
    <button id="fac-dismiss" aria-label="Close" data-icon="close"></button></div><div id="fac-body"></div>
    <p class="error" id="fac-error" role="alert" hidden></p></dialog>`;
  document.body.append(el);
  el.querySelectorAll("[data-icon]").forEach(b=>b.prepend(icon(b.dataset.icon)));
  document.getElementById("fac-expand").append(icon("expand"));
  const group=document.getElementById("fac-group");
  group.append(new Option("All systems",""));
  for(const [key,info] of Object.entries(disciplines))group.append(new Option(info.name,key));
  return el;
}
