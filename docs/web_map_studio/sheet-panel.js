import {table,checks,group} from "./atlas.js";
import {sources} from "./tile-source.js";

const sourcePanel=`<section class="sheet-source">
  <div class="chart-title"><h2>Map source</h2><button data-id="open" class="link-btn" aria-haspopup="dialog">Open PMTiles</button></div>
  <select data-id="source" aria-label="Archive">${Object.entries(sources).map(([k,[name]])=>`<option value="${k}">${name}</option>`).join("")}</select>
  <form data-id="find" class="chart-row">
    <input data-id="query" aria-label="Place or latitude, longitude" placeholder="Place or lat, lon" autocomplete="off" maxlength="140">
    <button type="submit">Go</button>
    <div class="sheet-results" data-id="results" hidden></div>
  </form>
  <div role="status" class="sheet-feedback" data-id="status" hidden></div>
  <dialog data-id="dialog" aria-label="Open archive">
    <form method="dialog"><h2>Open PMTiles</h2><button class="link-btn">Close</button></form>
    <p>Choose a v3 archive containing vector or image tiles. Local files stay in this browser tab.</p>
    <button data-id="file">Choose local file<span>.pmtiles</span></button>
    <input hidden type="file" data-id="archive" accept=".pmtiles">
    <p>Or read an HTTPS archive with byte ranges and CORS enabled.</p>
    <form data-id="online" class="chart-row"><input data-id="url" type="url" placeholder="https://…" aria-label="PMTiles URL" required><button type="submit">Connect</button></form>
    <p>Data uses Web Mercator XYZ, either plain or gzip. MVT, PNG, JPEG, WebP and AVIF are supported. External vector layers use the closest matching built-in style.</p>
    <p data-id="replace" hidden>Opening another file replaces your local map and its edits. Export the plan first to keep a copy.</p>
    <p data-id="error" role="status"></p>
  </dialog>
</section>`;

const planPanel=`<section>
  <div class="chart-title"><h2>Plan</h2><button data-id="import" class="link-btn">Import GeoJSON</button></div>
  <input data-id="geojson" type="file" accept=".geojson,.json,application/geo+json,application/json" hidden>
  <div class="chart-row sheet-features">
    <select data-id="list" aria-label="Active feature"></select>
    <button data-id="rename" title="Rename selected feature">Edit</button>
  </div>
  <form data-id="editName" class="chart-row" hidden>
    <input aria-label="Feature name" data-id="name" required maxlength="96">
    <button type="submit">Save</button>
    <button type="button" data-id="cancelName">Cancel</button>
  </form>
  <div class="sheet-metric"><div><small data-id="metricLabel"></small><strong data-id="metric"></strong></div>
    <div><small data-id="statLabel"></small><output data-id="stat"></output></div>
  </div>
  <div class="chart-row sheet-play" data-id="scrub" hidden>
    <button data-id="trace" title="Play or pause a distance trace">Trace</button>
    <input type="range" data-id="seek" min="0" max="1000" value="0" aria-label="Distance along route">
    <output data-id="progressM"></output>
  </div>
  <div data-id="points" class="sheet-points"></div>
  <div data-id="editActions" class="chart-row">
    <button data-id="undo">Undo</button><button data-id="redo">Redo</button><button data-id="fitPlan">Frame</button><button data-id="remove">Delete</button>
  </div>
  <div class="chart-row sheet-new"><small>Add</small>${group("New feature",[["walk","Walk"],["line","Route"],["area","Area"],["pin","Pin"]])}</div>
  <p class="hint" data-id="help"></p>
</section>`;

const tilePanel=`<section class="sheet-tile">
  <div class="chart-title"><h2>Tile inspector</h2><output class="accent" data-id="zoomLevel"></output></div>
  <form class="chart-row" data-id="jump"><input data-id="xyz" aria-label="Z/X/Y or tile ID" placeholder="Z/X/Y or tile ID" autocomplete="off"><button type="submit">Go</button></form>
  ${table([["Hilbert ID","hilbert"],["Byte range","bytes"],["Stored / decoded","lengths"],["Content","content"]])}
  <div class="tile-neighbors"><canvas data-id="hilbertGrid" aria-label="Hilbert ordering in this tile neighborhood"></canvas>
    <div><button data-id="parent">↑ Parent</button><div class="tile-children">${["NW","NE","SW","SE"].map((q,i)=>`<button data-id="child${i}" title="Open ${q} child">${q}</button>`).join("")}</div></div>
  </div>
  <div data-id="layers" class="tile-layers"></div>
</section>
<section>
  <div class="chart-title"><h2>Archive</h2><button data-id="metadata" class="link-btn">Metadata</button></div>
  ${table([["Format","codec"],["Zoom range","range"],["Tiles / size","totals"],["Root entries","rootSize"]])}
</section>`;

export function sheet(id,tile=false){
  return {
    id,title:tile?"Tile inspector":id==="streets"?"Street map":"Regional plan",
    description:tile?"Select a tile to inspect its byte range. Drag to pan.":"Inspect a feature, drag the map, or draw to add vertices. Arrow keys pan.",
    plate:`<div class="map-heading"><strong data-id="heading"></strong><span data-id="readout"></span></div>
      <div class="plate-tools">
        ${tile?'<button data-id="bounds">Coverage</button>':group("Interaction",[["inspect","Inspect"],["edit","Draw"]])}
      </div>
      <div class="sheet-detail" data-id="card" hidden>
        <div class="chart-row"><strong data-id="feature"></strong><button data-id="dismiss" aria-label="Close location">×</button></div>
        <output data-id="location"></output>
        <div class="chart-row"><small data-id="kind"></small><button data-id="use" hidden>Use point</button></div>
      </div>
      <div class="sheet-credit"><a data-id="osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" hidden>© OpenStreetMap contributors</a><span data-id="credit"></span></div>`,
    panel:sourcePanel+(tile?tilePanel:planPanel)+`<section>
      <div class="chart-title"><h2>Map layers</h2>${tile?"":'<button data-id="inspectTile" class="link-btn">Inspect tile ↗</button>'}</div>
      <div data-id="vectorTools">
      ${group("Map style",[["graphite","Graphite"],["carbon","Carbon"],["paper","Paper"]])}
      ${checks([["Roads","roads",true],["Footprints","buildings",true],["Paths","paths",false],["Labels","places",true],["Boundaries","limits",true],["Tile grid","grid",tile],["Relief","relief",true]])}
      </div>
      <label data-id="rasterTools" hidden><input data-id="rasterGrid" type="checkbox">Tile grid</label>
      <div class="chart-row sheet-progress"><small data-id="progress"></small><button data-id="retry" class="link-btn" hidden>Retry</button></div>
      <p data-id="warning" class="hint" hidden></p>
    </section>`,
    help:tile?"Select a tile · Scroll to zoom · Arrow keys to pan · Home to reset":"Drag to pan · Scroll to zoom · Drag a vertex to edit · Home to reset",
    credit:"Web Mercator · PMTiles v3",
  };
}
