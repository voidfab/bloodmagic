import {readTiff} from "../web_map_studio/geotiff.js";
import {readCloud} from "../web_map_studio/lidar.js";
import {imageFile} from "../web_map_studio/ingest.js";
import {footprint,registeredCloud,registeredRaster,heightOn} from "./facility-field.js";
import {GroundView} from "./ground-view.js";
import {routeTypes,readRoutes,routeFeatures,validateRoutes} from "./routes.js";
import {download} from "../web_map_studio/atlas.js";
import {basename} from "./linework.js";
import {campusTie} from "./station.js";

async function resource(path,signal){
  const r=await fetch(new URL(path,import.meta.url),{signal});
  if(!r.ok)throw Error("Could not load "+path.split("/").pop()+". Try again or open a local file.");
  return r;
}
async function load(path,signal){
  const r=await resource(path,signal),name=path.split("/").pop();
  if(path.endsWith(".tif")){
    // The small bundled DEM has already been fetched in full. WebKit
    // can invalidate pending Blob slices on navigation between views.
    const bytes=new Uint8Array(await r.arrayBuffer());
    return {name,signal,size:bytes.length,read(at,n){
      signal.throwIfAborted();
      return bytes.slice(at,at+n);
    }};
  }
  return new File([await r.blob()],name);
}
const sourceNames={terrain:"Elevation",imagery:"Orthophoto",points:"LiDAR"};
const exampleSite=site=>site?.sample&&Object.keys(campusTie).every(k=>site[k]===campusTie[k]);
export const aerialGrid=32610; // NAIP was requested in WGS 84 / UTM 10N.
const fieldBase="../web_map_studio/";
const sample={terrain:["samples/cascade-ground.tif"],points:["samples/cascade-returns.laz"],
  imagery:[fieldBase+"data/rim-aerial.jpg",fieldBase+"data/rim-aerial.jgw"]};
const verbose=n=>n.toLocaleString("en-US");
const sources=Object.keys(sourceNames);

export class SiteSurvey{
  constructor(host){
    this.host=host;
    const {$,state:s}=host;
    this.ground=new GroundView();
    Object.assign(s,{ground:this.ground,terrain:false,points:false,imagery:false,contours:true,bare:false,opacity:.88});
    this.names={};this.codes={};this.key=null;this.working=null;
    $("survey").innerHTML=`<h2>Survey registration</h2>
      <p id="fac-registration"></p>
      <button id="fac-site">Map controls</button>
      <h2>Surface and returns</h2>
      <p id="fac-origin"></p>
      <div id="fac-data"></div>
      <button id="fac-load" class="primary">Open survey files</button>
      <button id="fac-window-open" aria-haspopup="dialog">Survey window · COG and COPC</button>
      <button id="fac-analysis-open" aria-haspopup="dialog">Terrain analysis</button>
      <div class="row"><button id="fac-reset">Example survey</button><button id="fac-clear">Clear</button></div>
      <p id="fac-reading" aria-live="polite"></p>
      <p id="fac-survey-error" role="alert" hidden></p>
      <h2>Boundary and utilities</h2>
      <div id="fac-routes"></div>
      <div class="row"><button id="fac-import-routes">Open GeoJSON</button><button id="fac-export-routes">Save GeoJSON</button></div>
      <h2>At the selected device</h2><div id="fac-probe"></div>
      <p>Surface values use the loaded grid. Compare only surveys in the same height datum and epoch. The sample building and utility routes are fictional.</p>`;
    $("ground").innerHTML=`<div class="fac-pair"><label><input type="checkbox" data-ground="terrain">Relief</label>
      <label><input type="checkbox" data-ground="imagery">Aerial</label>
      <label><input type="checkbox" data-ground="points">LiDAR</label>
      <label><input type="checkbox" data-ground="bare">Ground returns</label>
      <label><input type="checkbox" data-ground="contours">Contours</label>
      <label><input type="checkbox" data-ground="parcel">Boundary</label>
      <label><input type="checkbox" data-ground="services">Utilities</label></div>
      <label class="fac-slider">Opacity<input id="fac-opacity" type="range" min="0" max="100" value="88"><output>88%</output></label>
      <button id="fac-add-ground">Survey files</button>`;
    $("import-routes").onclick=()=>this.routeDialog();
    $("export-routes").onclick=()=>{
      try{
        download(basename(host.scene.doc)+"-routes.geojson",JSON.stringify(routeFeatures(host.scene)),"application/geo+json");
      }catch(e){host.fail(e.message);}
    };
    $("site").onclick=()=>{host.close();host.ui.$("site").click();};
    $("load").onclick=()=>this.open();
    $("window-open").onclick=()=>this.openWindow();
    $("analyze").onclick=$("analysis-open").onclick=()=>this.analyze();
    $("add-ground").onclick=()=>{s.pane="survey";host.sync();};
    $("reset").onclick=()=>this.example();
    $("clear").onclick=()=>this.clear();
    $("opacity").oninput=()=>{
      s.opacity=$("opacity").value/100;$("opacity").nextElementSibling.textContent=$("opacity").value+"%";host.redraw();
    };
    for(const control of host.root.querySelectorAll("[data-ground]")){
      const key=control.dataset.ground;
      control.onclick=()=>this.toggle(key);
    }
  }
  status(){
    const s=this.host.state,g=this.ground.grid;
    return {busy:this.working?.kind??null,sources:this.names,codes:this.codes,loaded:g?.valid??0,count:g?.cloud?.ids.length??0,
      zero:this.zero,mode:this.ground.pass?"webgl":"wire",terrain:s.terrain,imagery:s.imagery,points:s.points,
      routes:this.host.scene.doc.context?.length??0,parcel:s.parcel,services:s.services,
      ground:s.bare,contours:s.contours,error:this.error||null,window:this.browser?.snapshot(),
      analysis:this.analysis?.snapshot()};
  }
  clear(){
    this.analysisStates=new WeakMap();
    this.browser?.dispose();this.browser=null;
    this.working?.abort();this.working=null;this.error=null;
    this.names={};this.codes={};this.zero=null;this.spec=null;this.ground.install(null);
    Object.assign(this.host.state,{points:false,imagery:false,terrain:false});
    this.refresh();
  }
  sync(){
    const site=this.host.scene.doc.site;
    const key=JSON.stringify(site??null);
    if(this.key!==key){
      this.key=key;this.sample=exampleSite(site);
      this.clear();
      this.initial=this.sample?this.example():null;
    }
    this.refresh();
    return this.initial;
  }
  refresh(){
    const {$,set,state:s,scene,chosen:d,root}=this.host,g=this.ground.grid;
    const site=scene.doc.site,ready=!!site&&scene.doc.levels.every(l=>l.calibrated);
    const routes=scene.doc.context??[];
    $("import-routes").disabled=!ready;
    $("export-routes").disabled=!ready||!routes.length;
    $("routes").replaceChildren(...routes.map(r=>{
      const item=document.createElement("p");
      item.textContent=r.name+"  /  "+routeTypes[r.kind].label+(r.depth?"   −"+r.depth+" m":"");
      item.style.borderLeft="2px solid "+routeTypes[r.kind].color;
      item.style.paddingLeft="9px";return item;
    }));
    if(!routes.length)set("routes","Open parcel rings or service lines in WGS 84.");
    $("window-open").disabled=$("load").disabled=!ready||!!this.working;
    $("analysis-open").disabled=!ready||!!this.working||!g?.valid;
    $("analyze").hidden=s.view!=="model"||$("analysis-open").disabled;
    $("reset").hidden=!this.sample;$("reset").disabled=!!this.working;
    $("clear").disabled=!g&&!this.working&&!this.error&&!this.browser;
    $("sources").hidden=s.view!=="model"||(!g&&!this.sample);
    for(const ctl of root.querySelectorAll("[data-ground]")){
      const key=ctl.dataset.ground;
      const available=this.sample&&!this.spec?.indexed||!!this.names[key];
      ctl.disabled=sources.includes(key)?!ready||!!this.working||!available:
        key==="bare"?!g?.cloud:key==="contours"?!g?.heights:!routes.some(r=>(r.kind==="boundary")===(key==="parcel"));
      if(ctl.tagName==="BUTTON")ctl.setAttribute("aria-pressed",String(!!s[key]));
      else ctl.checked=!!s[key];
    }
    const text=site?("Tie at X "+site.x.toFixed(2)+", Y "+site.y.toFixed(2)+" m · "+
      site.lat.toFixed(6)+"°, "+site.lon.toFixed(6)+"°. "):"Set a WGS 84 site with Map controls. ";
    set("registration",text+(ready?"Grid north "+site.bearing.toFixed(3)+"° from true north.":"Calibrate the levels before adding survey files."));
    set("origin",this.zero!=null?"Project zero · "+this.zero+" m in the survey datum.":
      "Set the site and enter its zero elevation in survey metres.");
    set("reading",this.working?"Opening "+sourceNames[this.working.kind].toLowerCase()+"…":
      g?(g.valid?verbose(g.valid)+" valid terrain nodes. ":"")+(g.cloud?verbose(g.cloud.ids.length)+" returns in the site window.":"")+
      (this.ground.pass?"":" WebGL unavailable. Showing a wire grid."):"");
    $("survey-error").hidden=!this.error;set("survey-error",this.error||"");
    $("data").replaceChildren(...sources.filter(k=>this.names[k]).map(k=>{
      const p=document.createElement("p"),cloud=k==="points"?g?.cloud?.source:null;
      const note=this.spec?.notes?.[k]??(cloud?.stride>1?" · 1 in "+cloud.stride+" source records":"");
      p.textContent=sourceNames[k]+" · "+this.names[k]+" · EPSG "+this.codes[k]+note;return p;
    }));
    let probe="Choose a device to read the ground beneath it.";
    if(d){
      const h=g?heightOn(g,d.anchor[0],d.anchor[1]):null;
      probe=d.item.tag+" · "+(h==null?"No terrain here.":"Ground "+(this.zero+h).toFixed(2)+" m. Mount minus ground "+(d.anchor[2]-h).toFixed(2)+" m.");
    }
    set("probe",probe);
    set("credit",this.working?"Loading "+sourceNames[this.working.kind]+"…":this.error?"Check survey data":
      this.credit());
    this.host.redraw();
  }
  credit(){
    const s=this.host.state;
    if(!this.ground.grid||(!s.terrain&&!s.points))return "";
    if(!this.spec?.sample&&!this.spec?.example)return (this.spec?.indexed?"Survey window":"Local survey")+"  /  Project zero "+this.zero+" m";
    return "USGS 3DEP · 2018"+(s.imagery&&s.view==="model"?"  /  USDA NAIP":"")+"  /  NAVD88 · GEOID12B";
  }
  async example(){
    this.clear();
    await this.openSource("terrain",null,{zero:2242,epoch:2010,assume:true,epsg:6339,sample:true});
  }
  async toggle(key){
    const {state:s}=this.host;
    if(sources.includes(key)&&!this.names[key]){
      if(!this.sample||this.working)return;
      if(!this.spec?.sample){
        if(this.spec){this.host.fail("Use Example survey to switch away from local data.");this.refresh();return;}
        await this.example();
        if(key==="terrain"||!this.spec)return;
      }
      await this.openSource(key,null,this.spec);return;
    }
    s[key]=!s[key];
    if(key==="parcel"||key==="services")this.host.ports.plan.fit();
    if(key==="imagery"&&s[key])s.terrain=true;
    if(key==="terrain"&&!s[key])s.imagery=false;
    if(key==="bare"&&s[key])s.points=true;
    this.refresh();
  }
  async atlas(signal){
    this.module??=await WebAssembly.compile(await (await resource(fieldBase+"map_atlas_studio.wasm",signal)).arrayBuffer());
    signal.throwIfAborted();
    return new WebAssembly.Instance(this.module,{}).exports;
  }
  async openWindow(incoming){
    const key=this.key;
    try{
      const {SurveyWindow}=await import("./survey-window.js");
      if(!this.host.visible||key!==this.key||this.working)return;
      this.browser??=new SurveyWindow(this);
      this.browser.open(incoming);
    }catch(e){this.host.fail(e.message);}
  }
  async analyze(options={}){
    const {host}=this,grid=options.grid??this.ground.grid;
    const key=this.key,doc=host.scene.doc;
    try{
      if(!grid?.valid)throw Error("Load an elevation grid first.");
      const {TerrainAnalysis}=await import("./analysis.js");
      if(!host.visible||this.key!==key||host.scene.doc!==doc||this.working||this.analysis)return;
      if(host.$("dialog").open)return;
      this.analysisGround??=new GroundView();
      this.analysis=new TerrainAnalysis(this,grid,options);
      this.analysis.open();
    }catch(e){
      this.analysis?.dispose();this.analysis=null;
      host.fail(e.message);
    }
  }
  async openSource(kind,files,spec){
    if(this.working)return;
    const {scene,state:s,$}=this.host;
    const request=new AbortController(),{signal}=request;
    request.kind=kind;this.working=request;this.error=null;this.refresh();
    try{
      const [wasm,list]=await Promise.all([
        this.atlas(signal),files??Promise.all(sample[kind].map(path=>load(path,signal)))
      ]);
      signal.throwIfAborted();
      const reuse=!this.spec?.indexed&&spec.sample===this.spec?.sample&&spec.zero===this.zero&&spec.epoch===this.spec?.epoch&&spec.assume===this.spec?.assume;
      const grid=reuse?{...this.ground.grid}:footprint(s.bounds);
      let code;
      const opts={...spec,grid,kernel:scene.kernel,site:scene.doc.site,wasm,signal};
      if(kind==="points"){
        const cloud=await readCloud(wasm,list[0],signal);
        code=cloud.epsg||spec.epsg;
        if(grid.vertical&&cloud.vertical&&grid.vertical!==cloud.vertical)
          throw Error("The point cloud and terrain declare different height datums.");
        grid.cloud=await registeredCloud({...opts,cloud});
      }else{
        const source=list.length===2?await imageFile(wasm,list,spec.sample?aerialGrid:spec.epsg):await readTiff(list[0]);
        code=source.epsg;
        if(kind==="terrain"&&!source.values)throw Error("Choose a single-band elevation GeoTIFF.");
        if(kind==="imagery"&&!source.rgba)throw Error("Choose a colour GeoTIFF or a photo and world file.");
        const cloudZ=grid.cloud?.source.vertical;
        if(kind==="terrain"&&cloudZ&&source.vertical&&cloudZ!==source.vertical)
          throw Error("The point cloud and terrain declare different height datums.");
        const result=registeredRaster({...opts,source});
        if(kind==="terrain"){
          Object.assign(grid,result,{vertical:source.vertical,peak:0,zero:spec.zero,sample:!!spec.sample});
          for(const z of grid.heights)if(Number.isFinite(z))grid.peak=Math.max(grid.peak,Math.abs(z));
        }else{
          if(!grid.heights)throw Error("Open the elevation GeoTIFF first, using the same datum and project zero.");
          grid.color=result.color;
        }
      }
      signal.throwIfAborted();
      if(!reuse){
        this.names={};this.codes={};Object.assign(s,{points:false,imagery:false,terrain:false});
      }
      if(!grid.peak)grid.peak=1;
      this.ground.install(grid);this.zero=spec.zero;this.spec=spec;
      this.names[kind]=list[0].name;this.codes[kind]=code;
      s[kind]=true;
      if(kind==="imagery")s.terrain=true;
    }catch(e){
      if(!signal.aborted){
        this.error=e.message;this.host.fail(e.message);
      }
    }finally{
      if(this.working===request){this.working=null;this.refresh();}
    }
  }
  routeDialog(){
    const host=this.host,{$,scene,state:s}=host;
    const doc=scene.doc;
    host.modal("Site linework",`<form id="fac-route-form">
      <label>GeoJSON<input type="file" id="fac-route-file" accept=".json,.geojson" required></label>
      <label>Load as<select id="fac-route-mode"><option value="append">Add to current routes</option>
        <option value="replace">Replace current routes</option></select></label>
      <p>Use WGS 84 Polygon rings for boundaries or LineString features for utilities. Use the properties name, kind (water, power, fibre or utility) and depth_m for metres below the surface. Default depth is 1 m. Input heights are ignored.</p>
      <p>Depth is relative to the loaded terrain or project zero when no DEM is open. Saving the project keeps these routes in its local grid.</p>
      <button class="primary" type="submit">Add linework</button></form>`);
    $("route-form").onsubmit=async e=>{
      e.preventDefault();
      const file=$("route-file").files[0],form=e.currentTarget;
      const append=$("route-mode").value==="append";
      if(!file||file.size>4*1024*1024)return host.fail("Choose a file up to 4 MiB.");
      try{
        const text=await file.text();
        if(!form.isConnected||!$("dialog").open||doc!==scene.doc)return;
        const routes=readRoutes(text,scene);
        const context=validateRoutes(append?[...(doc.context??[]),...routes]:routes);
        if(host.commit(()=>scene.commit({...doc,context}),s.active)){
          s.parcel=true;s.services=true;
          host.ports.plan.fit();$("dialog").close();this.refresh();
        }
      }catch(e){host.fail(e.message);}
    };
  }
  open(){
    const host=this.host,{$}=host;
    host.modal("Open survey files",`<form id="fac-import">
      <label>Layer<select id="fac-input">
        <option value="terrain">Elevation · GeoTIFF</option>
        <option value="imagery">Orthophoto · GeoTIFF or world file</option>
        <option value="points">LiDAR · LAS, LAZ or LAS.gz</option>
      </select></label>
      <input type="file" id="fac-files" aria-label="Survey files" required multiple>
      <div class="pair">
        <label>Project zero (m)<input type="number" id="fac-zero" step="any" min="-12000" max="100000" required></label>
        <label>Fallback EPSG<input type="number" id="fac-epsg" step="1" min="1" max="99999" placeholder="From file"></label>
      </div>
      <p>Use the height of the model origin in the survey datum. Use matching metre-based clouds. The fallback code is required for a world file or LAS without a grid.</p>
      <div class="pair"><label>NAD83(2011) epoch<input type="number" id="fac-epoch" min="1900" max="2200" step="any" placeholder="If applicable"></label>
        <label><span><input type="checkbox" id="fac-assume"> Survey records confirm generic NAD83 is NAD83(2011)</span></label>
      </div>
      <p>Open a DEM first to drape an orthophoto. A new zero, epoch or datum starts a new stack. Files named .cog.tif or .copc.laz open in the survey window. Local files stay in this tab.</p>
      <button class="primary" type="submit">Load survey layer</button></form>
      <button id="fac-window-files">Browse a large COG or COPC file</button>`);
    $("window-files").onclick=()=>this.openWindow({sources:true});
    if(this.spec&&!this.spec.sample){
      $("zero").value=this.zero;
      $("epoch").value=this.spec.epoch??"";
      $("assume").checked=this.spec.assume;
      $("epsg").value=this.spec.epsg??"";
    }
    $("import").onsubmit=e=>{
      e.preventDefault();
      const files=[...$("files").files],kind=$("input").value;
      const spec={zero:$("zero").valueAsNumber,epoch:$("epoch").valueAsNumber||null,epsg:$("epsg").valueAsNumber||null,
        assume:$("assume").checked,sample:false};
      if(files.some(f=>/\.(copc\.laz|cog\.tiff?)$/i.test(f.name))){
        this.openWindow({files,spec:{...spec,cap:240000,clean:true}});return;
      }
      if(files.length!==1&&!(files.length===2&&kind==="imagery"))return host.fail("Choose one file or a photo and world file together.");
      $("dialog").close();this.openSource(kind,files,spec);
    };
  }
}
