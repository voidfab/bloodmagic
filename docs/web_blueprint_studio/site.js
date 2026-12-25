import {code,centre,closed,area,siteControl} from "./geometry.js";
import {basename,visible} from "./linework.js";
import {download} from "../web_map_studio/atlas.js";
import {mapPath,siteFeature,siteWire} from "./site-data.js";
import {sitePNG} from "./site-print.js";
import {openInAtlas} from "../web_map_studio/placement-link.js";
import {matchPanel,matchPlan,matchCaption,matchControls} from "./site-match.js";
import {SiteMap,loadMap,sample} from "./site-map.js";

const panel=`<section class="site-left">
  <div class="site-source">
    <select id="siteSource" aria-label="Basemap">
      <option value="seattle">Seattle · Streets</option><option value="grid">Coordinate grid</option>
    </select>
    <button id="siteLocal">Open PMTiles</button>
    <input type="file" accept=".pmtiles" id="siteFile" hidden>
    <div id="siteSheetTools" hidden>
      <select id="siteLayer" aria-label="Registered sheet">
        <option value="ink">Blueprint ink</option>
        <option value="paper">Original scan</option>
        <option value="off">Hide sheet</option>
      </select>
      <input type="range" id="siteFade" min="0" max="100" step="1" aria-label="Sheet opacity">
      <span id="sitePercent"></span>
    </div>
    <span class="spring"></span>
    <span id="siteStatus"></span>
    <button id="siteExtent" title="Fit the archive">Extent</button>
  </div>
  <div class="site-viewscreen" id="siteViews">
  ${matchPlan}
  <div class="site-stage" id="siteMapView">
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
  </div>
  ${matchCaption}
  <div class="site-caption" id="siteCaption">
    <div class="site-views" role="group" aria-label="Site view">
      <button id="sitePlan" aria-pressed="true">Plan</button>
      <button id="siteWire" aria-pressed="false">3D</button>
    </div>
    <button id="sitePlay" aria-pressed="false" hidden>Orbit</button>
    <span id="siteInstructions"></span><span class="spring"></span>
    <span id="siteAngles"></span>
    <button id="siteImage" title="Save a 4K image with map credit">Site PNG</button>
  </div>
</section>
${matchPanel}
<div class="site-panel" id="sitePanel">
  <section>
    <div class="site-head"><h2>Plan reference</h2><span class="spring"></span><button class="link" id="siteSample">Try example</button></div>
    <select id="siteLevel" aria-label="Level to map"></select>
    <div class="pair">
      <label>Grid X (m)<input id="siteX" type="number" step="any"></label>
      <label>Grid Y (m)<input id="siteY" type="number" step="any"></label>
    </div>
    <div class="row"><button id="siteZero">Origin</button><button id="siteCentre">Centre</button><button id="siteVertex">First vertex</button></div>
    <button id="sitePair">Match two points</button>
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

export function placement(dialog,view="plan"){
  const {scene,opts,show,set,$}=dialog.ui,{doc}=scene;
  dialog.dialog.classList.add("site-box");
  dialog.show("Site placement",panel);
  const rows=visible(scene,opts.solo);
  const shown=new Set(rows.map(r=>r.i));
  let localFile,controller,active,path,location,problem,second=doc.site?.second,example=false;
  const precise={};
  let exporting=false;
  function imageState(){
    const issue=map.sheetIssue&&map.layer!=="off"&&map.opacity>0;
    $("siteImage").disabled=exporting||!location||!!controller||!!issue||!!problem||
      $("siteMap").getAttribute("aria-busy")==="true"||$("siteStatus").classList.contains("bad");
  }
  const map=new SiteMap($("siteBase"),$("siteMap"),edit,(status,failed,busy)=>{
    if(controller)return;
    set("siteStatus",status);
    $("siteStatus").classList.toggle("bad",failed);
    $("siteMap").setAttribute("aria-busy",String(busy));
    if(failed)map.match?.notice("Some map tiles could not be opened.");
    imageState();
  });
  map.rows=rows;
  map.onSheetError=()=>guidance();
  map.onAngles=v=>set("siteAngles",v);
  map.onLevel=i=>{
    if(i===active.doc.active)return;
    $("siteLevel").value=i;level(i);update();
  };
  map.viewChanged=()=>{
    const on=map.in3D;
    for(const option of $("siteLevel").options)option.disabled=on&&!shown.has(+option.value);
    $("siteWire").disabled=!map.modelReady();
    $("siteWire").title=map.modelReady()?"Inspect the visible structure on the map":"Place the site and calibrate the visible levels for 3D.";
    dialog.ui.press($("sitePlan"),!on);
    dialog.ui.press($("siteWire"),on);
    dialog.ui.press($("sitePlay"),!!map.spin);
    set("sitePlay",map.spin?"Pause":"Orbit");
    show("sitePlay",on);show("siteAngles",on);
    $("siteMap").classList.toggle("is-orbit",on);
    $("siteMap").setAttribute("aria-label",on?"3D site. Drag or use arrows to orbit. Shift-drag to pan and click a member to select its level.":
      "Placement map. Click to position, drag the cross to move, drag Y to rotate. Arrow keys pan.");
    set("siteInstructions",on?"Drag to orbit · Shift-drag to pan · Map at Z = 0":"Click to place · Drag the cross to move · Drag +Y to rotate");
    guidance();
    if(active&&!map.match)set("siteMode",(location?.sample?"Example site":location?"Site preview":"Set a location")+
      (on?"  /  "+code(active.doc.active):""));
  };
  $("siteImage").onclick=async()=>{
    const note=$("siteNote");
    const prefix=basename(doc)+"-"+code(active.doc.active)+"-site"+(map.in3D?"-3d":"");
    const credit=$("siteCredit");
    try{
      exporting=true;imageState();
      const image=await sitePNG(map,credit.hidden?"":credit.textContent);
      if(map.ready&&dialog.dialog.open)download(prefix+".png",image);
    }catch(e){note.textContent=e.message;note.classList.add("bad");}
    finally{exporting=false;if(map.ready)imageState();}
  };
  function inspect(){
    try{
      map.to3D(true);
      if(map.in3D&&!shown.has(active.doc.active))map.onLevel(rows[0].i);
    }catch(e){problem=e.message;guidance();}
  }
  $("siteWire").onclick=inspect;
  $("sitePlan").onclick=()=>map.to3D(false);
  $("sitePlay").onclick=()=>map.spin?map.interrupt():map.play();
  dialog.afterClose=()=>{
    controller?.abort();map.match?.dispose();map.close();
    dialog.dialog.classList.remove("site-box");
  };

  function level(i){
    const floor=doc.levels[i];
    const image=floor.reference&&floor.calibrated?scene.images.get(floor.reference):null;
    active={kernel:scene.kernel,doc:{...doc,active:i},floor,current:scene.parts[i],image};
    show("siteSheetTools",!!image);
    $("siteImage").title=image?"Save a 4K image including the visible sheet":"Save a 4K image with map credit";
    path=mapPath(active,i===doc.active?opts.selected:-1);
    $("siteVertex").disabled=!path;
    $("sitePair").disabled=!active.floor.calibrated;
    $("sitePair").title=active.floor.calibrated?"Find the bearing from two marks":"Calibrate the sheet first";
    const label=!path?"No path":path.role==="post"?"Post":closed(path.points)?
      num(area(path.points),2)+" m²":path.points.length+" points";
    set("siteMark",code(i)+" / "+label);
  }
  function write(p){
    for(const [k,value] of Object.entries(p)){
      if(!fields[k])continue;
      precise[k]=value;
      const places=k==="lon"||k==="lat"?9:6;
      $(fields[k]).value=value==null?"":num(value,places);
    }
  }
  function validate(){
    const q={sample:example,second};
    for(const [k,id] of Object.entries(fields)){
      const field=$(id);
      q[k]=k==="height"&&field.value===""&&!field.validity.badInput?null:(precise[k]??field.valueAsNumber);
    }
    return siteControl(q);
  }
  function update(fit=false,solve=false){
    problem="";
    try{
      location=validate();
      if(solve&&second){
        location=scene.kernel.baseline(location,second,location.height,example).site;
        write({bearing:location.bearing});
      }
    }
    catch(e){problem=e.message;location=null;}
    const ok=!!location;
    if(ok)$("siteTurn").value=location.bearing;
    const mark=location?.sample?"Example site":ok?"Site preview":"Set a location";
    set("siteMode",mark);
    set("siteReadout",ok?num(location.lat,7)+"°  /  "+num(location.lon,7)+"°":"");
    $("siteApply").disabled=!ok;
    $("site2d").disabled=!(ok&&active.floor.calibrated&&path);
    $("siteAtlas").disabled=!!controller||$("site2d").disabled;
    const wire=rows.length&&rows.every(r=>r.l.calibrated);
    $("site3d").disabled=!(ok&&location.height!==null&&wire);
    try{map.set(active,location,path);}
    catch(e){problem=e.message;}
    map.viewChanged();
    if(fit&&ok)map.fit();
  }
  function guidance(){
    if(!active)return;
    const wire=rows.length&&rows.every(r=>r.l.calibrated);
    const mark=map.in3D?"Orange marks the selected level.":"Orange marks the plan feature.";
    const sheet=map.layer!=="off"&&map.opacity>0;
    const issue=problem||(sheet&&map.sheetIssue);
    const info=issue||(!active.floor.calibrated?"Set the scale of this sheet to map its paths.":
      !path&&map.sheetVisible()?"The sheet is at project zero. Trace a feature in the plan to export GeoJSON.":
      !path?"Select or trace a plan feature to map it.":
      !wire?"Show calibrated levels to export 3D.":
      location?.height==null?mark+" Add an ellipsoid height to export 3D GeoJSON.":
      mark+" The wireframe includes "+rows.length+" visible "+(rows.length===1?"level.":"levels."));
    set("siteNote",info);
    $("siteNote").classList.toggle("bad",!!issue);
    imageState();
  }
  function edit(p){
    second=undefined;
    if(p.lon!==undefined){
      example=false;p.lon=+p.lon.toFixed(9);p.lat=+p.lat.toFixed(9);
    }
    write(p);update();
  }
  function demo(){
    second=undefined;
    const [x,y]=centre(active.current.bounds);
    write({x:+x.toFixed(6),y:+y.toFixed(6),...sample,height:null});
    example=true;update(true);
    if(map.cam.w>560&&!map.in3D)map.zoom(.60);
  }
  function recenter(xy){
    second=undefined;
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
    $("siteStatus").classList.remove("bad");
    $("siteSource").value=value;
    set("siteAtlas",value==="local"?"Open feature and map in Atlas ↗":"Open in Map Atlas ↗");
    $("siteExtent").disabled=true;
    if(value==="grid"){
      $("siteAtlas").disabled=$("site2d").disabled;
      return;
    }
    const request=controller=new AbortController();
    $("siteImage").disabled=$("siteAtlas").disabled=true;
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
      if(focus){
        if(location&&map.tileCam.contains([location.lon,location.lat]))map.fit();
        else{map.to3D(false);map.coverage();}
      }
    }catch(e){
      if(request.signal.aborted||!map.ready)return;
      controller=null;$("siteSource").value="grid";
      $("siteMap").setAttribute("aria-busy","false");
      imageState();
      set("siteStatus","Grid");map.match?.notice(e.message);set("siteNote",e.message);$("siteNote").classList.add("bad");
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
  function sheetSettings(){
    map.layer=$("siteLayer").value;
    map.opacity=$("siteFade").valueAsNumber/100;
    $("siteFade").disabled=map.layer==="off";
    set("sitePercent",map.layer==="off"?"Off":$("siteFade").value+"%");
    map.drawKey=null;map.refresh();guidance();
  }
  $("siteLayer").value=opts.ink?"ink":"paper";
  $("siteFade").value=Math.round(opts.opacity*100);
  $("siteFade").oninput=$("siteLayer").onchange=sheetSettings;
  sheetSettings();

  $("siteLevel").replaceChildren(...doc.levels.map((l,i)=>new Option(code(i)+" · "+l.name,i)));
  $("siteLevel").value=doc.active;
  level(doc.active);
  $("siteLevel").onchange=()=>{level(+$("siteLevel").value);update(!map.in3D);};
  $("sitePair").onclick=()=>{
    const backToOrbit=map.in3D;
    map.to3D(false);
    const prior=[map.cam.center,map.cam.zoom];
    matchControls(dialog,map,active,path,location,result=>{
      if(result){
        example=result.sample;second=result.second;
        write(result);
      }
      update(!!result);
      if(!result)map.cam.set(...prior);
      if(backToOrbit)inspect();
      $("sitePair").focus({preventScroll:true});
    });
  };
  $("siteSample").onclick=()=>{demo();source("seattle");};
  $("siteZero").onclick=()=>recenter([0,0]);
  $("siteCentre").onclick=()=>recenter(centre(active.current.bounds));
  $("siteVertex").onclick=()=>recenter(path.points[0]);
  for(const [k,id] of Object.entries(fields)){
    const position=k==="lon"||k==="lat";
    $(id).oninput=()=>{
      if(position)example=false;
      delete precise[k];
      if(k!=="height")second=undefined;
      update(false,k==="height");
    };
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
  $("siteExtent").onclick=()=>{map.to3D(false);map.coverage();};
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
  if(view==="3d")inspect();
  if(view==="match")$("sitePair").click();
}
