import {tools} from "./analysis-data.js";
import {tones,rayColor} from "./analysis-color.js";
import {clearsGround,nearContact} from "../web_map_studio/terrain-analysis.js";
import {number} from "../web_map_studio/atlas.js";

const btn=(id,label,icon="")=>`<button id="fac-an-${id}"${icon?' data-symbol="'+icon+'"':""}>${label}</button>`;
const numeric=(id,text,min=-20000,max=20000,step="any")=>`<label>${text}<input type="number" id="fac-an-${id}" min="${min}" max="${max}" step="${step}" required></label>`;
const select=(id,label)=>`<label>${label}<select id="fac-an-${id}"></select></label>`;
export const shell=()=>`<div id="fac-analysis">
  <div class="an-bar">
    <div class="group an-tools" role="group" aria-label="Analysis method">
      ${Object.entries(tools).map(([id,name],i)=>`<button data-analysis="${id}" data-symbol="${["section","measure","layers","eye","scale"][i]}">${id==="change"?'<span class="an-full">Elevation change</span><span class="an-small">Change</span>':name}</button>`).join("")}
    </div>
    <div class="group an-actions" role="group" aria-label="Terrain view">
      ${btn("model","3D","cube")}${btn("plan","Plan","plane")}
      ${btn("building","Building")}${btn("contours","Contours")}${btn("fit","Fit","fit")}
    </div>
  </div>
  <div class="an-main">
    <div class="an-panel">
      <div class="an-map">
        <canvas id="fac-an-map" tabindex="0" aria-label="Terrain. Drag to orbit in 3D or pan in plan. Click to set a profile endpoint. Arrows move the view and Home fits the survey."></canvas>
        <div class="an-cursor" id="fac-an-marker" hidden></div>
        <div class="an-z">
          <button id="fac-an-in" aria-label="Zoom in">+</button><button id="fac-an-out" aria-label="Zoom out">−</button>
          <button id="fac-an-spin" aria-label="Orbit terrain" title="Orbit terrain" data-symbol="play"></button>
        </div>
        <div id="fac-an-key"><div id="fac-an-range"></div><div><span id="fac-an-low"></span><span id="fac-an-high"></span></div></div>
        <div id="fac-an-sketch" hidden>
          <span id="fac-an-vertices"></span>${btn("undo","Undo")}${btn("abort","Cancel")}${btn("finish","Finish area")}
        </div>
        <span id="fac-an-busy" role="status" hidden></span>
      </div>
      <div class="an-read"><div class="group" role="group" aria-label="Set section endpoints">
        ${btn("a","Set A")}${btn("b","Set B")}
      </div><span id="fac-an-read"></span><span id="fac-an-distance"></span></div>
      <div class="an-graph">
        <div class="an-spread"><h2>Section A – B</h2><span id="fac-an-section-label"></span></div>
        <canvas id="fac-an-profile" tabindex="0" aria-label="Elevation against horizontal distance. Use left and right arrows to inspect the section."></canvas>
      </div>
    </div>
    <div class="an-rail" id="fac-an-settings" role="region" aria-label="Measurements and settings" tabindex="0">
      <div class="an-spread"><h2 id="fac-an-caption"></h2><span id="fac-an-badge"></span></div>
      <div id="fac-an-results" aria-live="polite"></div>
      <div id="fac-an-problem" role="alert" hidden></div>
      <div id="fac-an-area" class="an-row">${select("scope","Measurement area")}${btn("draw","Trace","trace")}</div>
      <div id="fac-an-difference" class="an-fields" hidden>
        ${select("comparison","Second surface")}
        <details id="fac-an-import">
          <summary>Open an elevation GeoTIFF</summary>
          <div class="an-fields">
            <label>Second DEM or COG<input id="fac-an-file" type="file" accept=".tif,.tiff,.btf,.tf8"></label>
            ${numeric("epoch","NAD83(2011) epoch",1900,2200)}
            <label><span><input type="checkbox" id="fac-an-nad"> Survey confirms NAD83 is NAD83(2011)</span></label>
            <label><span><input type="checkbox" id="fac-an-datum"> Both grids use the same height datum</span></label>
            ${btn("load","Compare surfaces")}
          </div>
        </details>
      </div>
      <div id="fac-an-grade" class="an-fields">
        <div class="an-row">${numeric("z","Grade at centre (m)")}${btn("balance","Balance")}</div>
        <input type="range" id="fac-an-dial" aria-label="Move design grade vertically" step="0.01">
        <div class="pair">${numeric("dx","Grade along X (%)",-200,200)}${numeric("dy","Grade along Y (%)",-200,200)}</div>
      </div>
      <div id="fac-an-gradient" class="an-fields" hidden>
        ${numeric("slope","Slope threshold (°)",0,90)}
        <input type="range" id="fac-an-angle" min="0" max="90" step="0.1" aria-label="Slope threshold in degrees">
      </div>
      <div id="fac-an-targets" class="an-fields" hidden>
        ${select("device","Observer at A")}
        <div class="pair">${numeric("eye","Eye above ground (m)",0,10000)}${numeric("target","Target height (m)",0,10000)}</div>
        <div class="an-row"><p id="fac-an-needed"></p><button id="fac-an-raise" title="Apply the minimum at B, rounded up to a centimetre, to every target">Use height</button></div>
        <label id="fac-an-optics"><span><input type="checkbox" id="fac-an-cone"> Restrict rays to the camera frame</span></label>
      </div>
      <div id="fac-an-offset" class="an-fields" hidden>
        ${select("level","Reference floor")}
        ${numeric("limit","Required vertical gap (m)",0,10000)}
        ${select("placement","Inspect a placement")}
        <p id="fac-an-item"></p>
      </div>
      <div class="an-fields" id="fac-an-band">
        ${numeric("uncertainty","Vertical sensitivity (± m)",0,1000)}
        <p id="fac-an-sensitivity"></p>
      </div>
      <p id="fac-an-note"></p>
      <details id="fac-an-stations">
        <summary>Section coordinates</summary>
        <div class="an-fields">
          <div class="pair">${numeric("ax","A · X (m)",-1e9,1e9)}${numeric("ay","A · Y (m)",-1e9,1e9)}</div>
          <div class="pair">${numeric("bx","B · X (m)",-1e9,1e9)}${numeric("by","B · Y (m)",-1e9,1e9)}</div>
          ${btn("place","Set endpoints")}
        </div>
      </details>
      <div class="an-source">
        <div class="an-spread"><h2>Survey grid</h2><span id="fac-an-step"></span></div>
        <p id="fac-an-source"></p><p id="fac-an-compare" hidden></p>
        <p id="fac-an-ref"></p><p id="fac-an-missing" hidden>Hatching marks missing measurements.</p>
      </div>
    </div>
    <div class="an-footer" id="fac-an-footer">
      <div class="an-row"><select id="fac-an-format" aria-label="Analysis export">
        <option value="png">4K analysis sheet</option>
        <option value="json">Measurements · JSON</option>
        <option value="profile">Section · CSV</option>
        <option value="nodes">Grid nodes · CSV</option>
        <option value="tiff">Field grid · GeoTIFF</option>
        <option value="geojson">Line and area · GeoJSON</option>
        <option value="devices">Device gaps · CSV</option>
      </select>${btn("save","Save","save")}</div>
    </div>
  </div>
</div>`;

export const fmt=(n,d=2)=>Number.isFinite(n)?number(Math.abs(n)<.5*10**-d?0:n,d):"—";
export const pc=n=>Number.isFinite(n)?fmt(n*100,1)+"%":"—";
export const val=(n,unit,d=2)=>n==null?"—":fmt(n,d)+unit;
const span=([a,b],u,d)=>fmt(a,d)+" to "+val(b,u,d);
const pair=(key,value,color)=>({key,value,color});
const {white,cut,fill,clear}=tones;
export function summary(s,data){
  const {stats:r,ray}=data;
  const known=r.area>0;
  const measured=v=>known?v:null;
  const meters=n=>val(n," m");
  const area=n=>val(n," m²",1);
  const vol=n=>val(measured(n)," m³",1);
  const rows=[],viewshed=s.tool==="viewshed";
  let note="",sensitivity="",badge=pc(r.covered)+" covered",title=tools[s.tool],legend="Ground elevation";
  if(s.tool==="slope"){
    title="Slope distribution";
    rows.push(pair("Mean slope",val(r.mean,"°",1),fill),pair("Steepest",val(r.max,"°",1),cut),
      pair("Above "+fmt(s.slope,1)+"°",area(measured(r.steep))),pair("Share",known?pc(r.steep/r.area):"—"));
    note="Gold traces the slope threshold. Probe for grade and downslope bearing from true north. The Horn 3 × 3 filter skips incomplete neighbourhoods.";
    legend="Ground · orange above "+fmt(s.slope,1)+"°";
  }else if(viewshed){
    title="Terrain visibility";
    const gap=ray?.gap;
    rows.push(pair("Visible",pc(r.share),clear),pair("Least gap",val(gap," m",Math.abs(gap)<.1?3:2),gap==null?white:rayColor(gap,s.band)),
      pair("Clear rays",fmt(r.visible,0)),pair("Blocked",fmt(r.blocked,0)),
      pair("Unknown",fmt(r.unknown,0)),pair("Outside frame",fmt(r.excluded,0)));
    note=(data.inFrame===false?"B is outside the camera frame. ":"")+
      (ray?"Minimum at "+meters(ray.t*data.length)+" from A. ":"A–B crosses missing ground. ")+
      "Straight rays over terrain only. Buildings, vegetation, curvature and refraction are excluded.";
    sensitivity=(nearContact(gap,s.band)?"A–B is within the sensitivity band. ":"")+
      fmt(r.within,0)+" rays within "+meters(s.band)+" of contact. Endpoints stay fixed.";
    legend="Ground · sightline"+(gap==null?"":clearsGround(gap)?" · Clear":" · Blocked");
  }else if(s.tool==="clearance"){
    title="Floor to terrain";
    const seen=data.devices.filter(d=>d.gap!==null),short=seen.filter(d=>d.margin<0).length;
    rows.push(pair("Lowest gap",meters(measured(r.min+s.limit)),r.min<0?cut:clear),
      pair("Below limit",area(measured(r.cutArea)),cut),pair("Mounts below",short+" / "+seen.length),
      pair("Unmeasured",fmt(data.devices.length-seen.length,0)));
    note="Colours show floor gap minus the required gap. Squares mark this level. Counts include all measured mounts, including below-grade devices.";
    if(r.range)sensitivity="Area below limit ranges from "+span(r.range.belowRange," m²",1)+".";
    legend="Ground · floor · required gap";
  }else if(s.tool==="change"){
    title="Second minus ground";
    rows.push(pair("Lower",vol(r.cut),cut),pair("Higher",vol(r.fill),fill),
      pair("Mean change",meters(r.mean)),pair("Net volume",vol(r.net)));
    note=s.compare==="file"?"Only differences on shared, registered terrain are measured.":
      s.compare==="study"?"Modeled pad and north drainage swale on the example terrain. Both are proposed changes.":"Proposed grade relative to surveyed ground.";
    if(r.range)sensitivity="Beyond ±"+meters(s.band)+"   /   "+area(r.range.below)+" lower · "+area(r.range.above)+" higher.";
    legend=s.compare==="file"?"Ground · second DEM":"Ground · proposal";
  }else{
    title="Earthwork";
    rows.push(pair("Cut",vol(r.cut),cut),pair("Fill",vol(r.fill),fill),
      pair("Net fill − cut",vol(r.net)),pair("Mean shift",meters(r.mean)));
    note="Grade is relative to project zero at the grid centre. Balance moves it vertically to equalize cut and fill over measured faces.";
    if(r.range)sensitivity="Cut "+span(r.range.cut," m³",1)+" · Fill "+span(r.range.fill," m³",1)+".";
    legend="Ground · design grade";
  }
  if(!viewshed){
    rows.push(pair("Measured",area(r.area)),pair("Requested",area(r.requested)));
    if(!known)note="No complete faces here. Choose an area with survey coverage.";
  }
  if(s.tool!=="slope"&&s.band===0)sensitivity="Sensitivity disabled.";
  return {title,badge,rows,note,sensitivity,legend};
}
