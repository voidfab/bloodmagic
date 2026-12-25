import {code,centre,closed,area,siteControl} from "./geometry.js";
import {basename,visible} from "./linework.js";
import {download} from "../web_map_studio/atlas.js";
import {mapPath,siteFeature,siteWire} from "./site-data.js";
import {openInAtlas} from "../web_map_studio/placement-link.js";
import {SiteMap,loadMap,sample} from "./site-map.js";

const panel=`<section class="site-left">
  <div class="site-source">
    <select id="siteSource" aria-label="Basemap">
      <option value="seattle">Seattle · Streets</option><option value="grid">Coordinate grid</option>
    </select>
    <button id="siteLocal">Open PMTiles</button>
    <input type="file" accept=".pmtiles" id="siteFile" hidden>
    <span class="spring"></span>
    <span id="siteStatus"></span>
    <button id="siteExtent" title="Fit the archive">Extent</button>
  </div>
  <div class="site-stage">
    <canvas id="siteBase" aria-hidden="true"></canvas>
    <canvas id="siteMap" tabindex="0" aria-label="Placement map. Click to position, drag the cross to move, drag Y to rotate. Arrow keys pan."></canvas>
    <div class="site-hud"><b id="siteMode"></b><span id="siteReadout"></span></div>
    <div class="site-zoom">
      <button id="siteIn" aria-label="Zoom in">+</button>
      <button id="siteOut" aria-label="Zoom out">−</button>
      <button id="siteFit" title="Fit the drawing">Fit</button>
    </div>
    <div id="siteCredit" hidden><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></div>
  </div>
  <div class="site-caption"><span id="siteInstructions">Click to place · Drag the cross to move · Drag +Y to rotate</span></div>
</section>
<div class="site-panel">
  <section>
    <div class="site-head"><h2>Plan reference</h2><span class="spring"></span><button class="link" id="siteSample">Try example</button></div>
    <select id="siteLevel" aria-label="Level to map"></select>
    <div class="pair">
      <label>Grid X (m)<input id="siteX" type="number" step="any"></label>
      <label>Grid Y (m)<input id="siteY" type="number" step="any"></label>
    </div>
    <div class="row"><button id="siteZero">Origin</button><button id="siteCentre">Centre</button><button id="siteVertex">First vertex</button></div>
  </section>
  <section>
    <div class="site-head"><h2>Site coordinates</h2><span class="spring"></span><span>WGS 84</span></div>
    <div class="pair">
      <label>Latitude (°)<input id="siteLat" type="number" step="any" placeholder="±85.05"></label>
      <label>Longitude (°)<input id="siteLon" type="number" step="any" placeholder="±180"></label>
    </div>
    <div class="pair">
      <label>+Y bearing (°)<input id="siteAngle" type="number" step="any" min="0" max="360"></label>
      <label>Ellipsoid height (m)<input id="siteH" type="number" step="any" placeholder="Optional"></label>
    </div>
    <input type="range" min="0" max="360" step=".1" id="siteTurn" aria-label="Grid Y bearing clockwise from true north">
    <p>Measure +Y clockwise from true north. Height refers to project zero at the cross.</p>
  </section>
  <section>
    <div class="site-head"><h2>GeoJSON</h2><span class="spring"></span><span id="siteMark"></span></div>
    <div class="row"><button id="site2d">Plan feature</button><button id="site3d">3D wireframe</button></div>
    <button id="siteAtlas">Open in Map Atlas ↗</button>
    <p id="siteNote" role="status"></p>
  </section>
  <div class="site-commit row">
    <button id="siteClear">Remove</button>
    <button id="siteApply" class="primary">Apply to project</button>
  </div>
</div>`;

const num=(a,n)=>String(+a.toFixed(n));
const fields={x:"siteX",y:"siteY",lon:"siteLon",lat:"siteLat",height:"siteH",bearing:"siteAngle"};

export function placement(dialog){
  const {scene,opts,show,set,$}=dialog.ui,{doc}=scene;
  dialog.dialog.classList.add("site-box");
  dialog.show("Site placement",panel);
  const rows=visible(scene,opts.solo);
  let localFile,controller,active,path,location,problem,example=false;
  const map=new SiteMap($("siteBase"),$("siteMap"),edit,(status,failed,busy)=>{
    if(controller)return;
    set("siteStatus",status);
    $("siteStatus").classList.toggle("bad",failed);
    $("siteMap").setAttribute("aria-busy",String(busy));
  });
  dialog.afterClose=()=>{
    controller?.abort();map.close();
    dialog.dialog.classList.remove("site-box");
  };

  function level(i){
    active={kernel:scene.kernel,doc:{...doc,active:i},floor:doc.levels[i],current:scene.parts[i]};
    path=mapPath(active,i===doc.active?opts.selected:-1);
    $("siteVertex").disabled=!path;
    const label=!path?"No path":path.role==="post"?"Post":closed(path.points)?
      num(area(path.points),2)+" m²":path.points.length+" points";
    set("siteMark",code(i)+" / "+label);
  }
  function write(p){
    for(const [k,value] of Object.entries(p)){
      if(fields[k])$(fields[k]).value=value??"";
    }
  }
  function validate(){
    const q={sample:example};
    for(const [k,id] of Object.entries(fields)){
      const field=$(id);
      q[k]=k==="height"&&field.value===""&&!field.validity.badInput?null:field.valueAsNumber;
    }
    return siteControl(q);
  }
  function update(fit=false){
    problem="";
    try{location=validate();}
    catch(e){problem=e.message;location=null;}
    const ok=!!location;
    if(ok)$("siteTurn").value=location.bearing;
    const mark=location?.sample?"Example site":ok?"Site preview":"Set a location";
    set("siteMode",mark);
    set("siteReadout",ok?num(location.lat,7)+"°  /  "+num(location.lon,7)+"°":"");
    $("siteApply").disabled=!ok;
    $("siteAtlas").disabled=$("site2d").disabled=!(ok&&active.floor.calibrated&&path);
    const wire=rows.length&&rows.every(r=>r.l.calibrated);
    $("site3d").disabled=!(ok&&location.height!==null&&wire);
    const info=problem||(!active.floor.calibrated?"Set the scale of this sheet to map its paths.":
      !path?"Select or trace a plan feature to map it.":
      !wire?"Show calibrated levels to export 3D.":
      location.height===null?"Orange marks the plan feature. Add an ellipsoid height to enable 3D export.":
      "Orange marks the plan feature. The wireframe includes "+rows.length+" visible "+(rows.length===1?"level.":"levels."));
    set("siteNote",info);
    $("siteNote").classList.toggle("bad",!!problem);
    map.set(active,location,path);
    if(fit&&ok)map.fit();
  }
  function edit(p){
    if(p.lon!==undefined){
      example=false;p.lon=+p.lon.toFixed(9);p.lat=+p.lat.toFixed(9);
    }
    write(p);update();
  }
  function demo(){
    const [x,y]=centre(active.current.bounds);
    write({x:+x.toFixed(6),y:+y.toFixed(6),...sample,height:null});
    example=true;update(true);
    if(map.cam.w>560)map.zoom(.60);
  }
  function recenter(xy){
    write({x:xy[0],y:xy[1]});update(true);
  }
  function save(site){
    const next={...doc};
    if(site)next.site=site;else delete next.site;
    dialog.confirm(()=>scene.commit(next),false,false);
  }
  async function source(value,focus=false){
    controller?.abort();controller=null;
    map.use(null);show("siteCredit",false);
    $("siteSource").value=value;
    set("siteAtlas",value==="local"?"Open feature and map in Atlas ↗":"Open in Map Atlas ↗");
    $("siteExtent").disabled=true;
    if(value==="grid")return;
    const request=controller=new AbortController();
    $("siteAtlas").disabled=true;
    set("siteStatus","Opening map…");$("siteMap").setAttribute("aria-busy","true");
    try{
      const file=value==="local"?localFile:null;
      const archive=await loadMap(file,request.signal);
      if(!map.ready||request!==controller)return;
      controller=null;
      map.use(archive);$("siteExtent").disabled=false;
      const osm=!file||/OpenStreetMap/i.test(archive.meta.attribution);
      show("siteCredit",true);
      if(osm){
        const a=document.createElement("a");
        a.href="https://www.openstreetmap.org/copyright";a.textContent="© OpenStreetMap contributors";
        a.target="_blank";a.rel="noopener";$("siteCredit").replaceChildren(a);
      }else set("siteCredit",String(archive.meta.attribution||file.name).replace(/<[^>]+>/g,"").slice(0,150));
      if(focus)map.coverage();
    }catch(e){
      if(request.signal.aborted||!map.ready)return;
      controller=null;$("siteSource").value="grid";
      $("siteMap").setAttribute("aria-busy","false");
      set("siteStatus","Grid");set("siteNote",e.message);$("siteNote").classList.add("bad");
    }finally{
      if(map.ready&&!controller)$("siteAtlas").disabled=$("site2d").disabled;
    }
  }
  function send(model){
    if(!location)return;
    try{
      const content=model?siteWire(scene.kernel,location,rows):siteFeature(active,location,path);
      const suffix=model?"site-3d":code(active.doc.active)+"-feature";
      download(basename(doc)+"-"+suffix+".geojson",JSON.stringify(content),"application/geo+json");
    }catch(e){set("siteNote",e.message);$("siteNote").classList.add("bad");}
  }
  $("siteLevel").replaceChildren(...doc.levels.map((l,i)=>new Option(code(i)+" · "+l.name,i)));
  $("siteLevel").value=doc.active;
  level(doc.active);
  $("siteLevel").onchange=()=>{level(+$("siteLevel").value);update(true);};
  $("siteSample").onclick=()=>{demo();source("seattle");};
  $("siteZero").onclick=()=>recenter([0,0]);
  $("siteCentre").onclick=()=>recenter(centre(active.current.bounds));
  $("siteVertex").onclick=()=>recenter(path.points[0]);
  for(const [k,id] of Object.entries(fields)){
    const position=k==="lon"||k==="lat";
    $(id).oninput=()=>{if(position)example=false;update();};
    $(id).onchange=()=>update(position||k==="x"||k==="y");
  }
  $("siteTurn").oninput=()=>edit({bearing:+$("siteTurn").value});
  $("site2d").onclick=()=>send(false);$("site3d").onclick=()=>send(true);
  $("siteAtlas").onclick=()=>{
    try{
      const feature=siteFeature(active,location,path);
      const covered=map.tileCam&&path.points.length&&map.paths.some(p=>p.line===path&&
        path.points.every((q,j)=>map.tileCam.contains(map.features[p.offset+j])));
      const archive=covered?map.archive.source:null;
      const note=$("siteNote");
      note.textContent="Opening Map Atlas…";
      openInAtlas(feature,archive,message=>{if(map.ready)note.textContent=message;});
    }catch(e){set("siteNote",e.message);$("siteNote").classList.add("bad");}
  };
  $("siteApply").onclick=()=>{if(location)save(location);};
  show("siteClear",!!doc.site);$("siteClear").onclick=()=>save(null);
  $("siteIn").onclick=()=>map.zoom(1.6);
  $("siteOut").onclick=()=>map.zoom(1/1.6);
  $("siteFit").onclick=()=>map.fit();
  $("siteExtent").onclick=()=>map.coverage();
  $("siteSource").onchange=()=>source($("siteSource").value,true);
  $("siteLocal").onclick=()=>$("siteFile").click();
  $("siteFile").onchange=()=>{
    const file=$("siteFile").files[0];$("siteFile").value="";
    if(!file)return;
    localFile=file;
    if($("siteSource").length===2)$("siteSource").add(new Option("Local map","local"));
    $("siteSource").options[2].textContent=file.name;
    source("local",true);
  };

  if(doc.site){
    example=doc.site.sample;write(doc.site);update(true);
  }else if(/^Pier 09 +\/ +S-10\d$/.test(active.floor.source))demo();
  else {
    write({x:0,y:0,bearing:0});update();
    if(!active.current.bounds.every(n=>Math.abs(n)<10000))recenter(centre(active.current.bounds));
  }
  source(location&&!example?"grid":"seattle");
}
