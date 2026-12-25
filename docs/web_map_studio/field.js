import {SurveyMesh} from "./survey-mesh.js";
import {GRID, pixel, position, projection, heightAt} from "./survey.js";
import {displayGrid,nadZoneNumber,fromGrid} from "./reference.js";
import {tileId} from "./pmtiles.js";
import {gradient, palettes, ndviAt} from "./terrain.js";
import {sampleLine, drawProfile, meters, distance, profileHit, csv, features} from "./profile.js";
import {Camera, clamp, drawMap, drawOverlay, prepareContours} from "./cartography.js";
import {nativeSampler} from "./ingest.js";
import {viewTiff,elevationTiff} from "./geotiff-export.js";
import {FieldPoints} from "./points.js";
import {Sources} from "./sources.js";
import {Lidar} from "./lidar.js";
import {mapGestures} from "./gestures.js";

const $ = id => document.getElementById(id);
const text = (id,value) => { $(id).textContent=value; };
const pressed = (id,value) => $(id).setAttribute("aria-pressed",String(value));
const visible = (id,value) => { $(id).hidden=!value; };
const mapHint = "Drag to pan · Scroll to zoom · Click to pin · Drag A or B to change the profile";
const defaultEnds = () => [pixel(-122.247,46.174),pixel(-122.112,46.236)];
const layers = [
  {name:"Relief", control:"terrain-style", credit:"Elevation and place names · USGS"},
  {name:"Surface analysis", control:"analysis-style", credit:"Elevation and place names · USGS"},
  {name:"Sentinel-2A", control:"image-style", credit:"Contains modified Copernicus Sentinel data 2024 · Elevation and place names by USGS"},
];
const legend = {
  slate:["395","1,465","2,534"], terrain:["395","1,465","2,534"],
  slope:["0°","30°","60°","90°"], hillshade:["Shadow","Light"],
  ndvi:["−1","0","+1"], infrared:["0%","30%","60%"],
};
const captions = {
  normal:"Surface normals encode east, north and up in red, green and blue.",
  slope:"Angle above horizontal, computed from a 3 × 3 neighborhood. Changing the relief shading leaves this value unchanged.",
  visible:"Visible red, green and blue bands. The tan area on Spirit Lake is part of the recorded scene.",
  ndvi:"Normalized difference of near infrared and red reflectance. Cloud, shadow, snow and missing values are masked.",
  infrared:"Near-infrared reflectance. Brighter areas return more light in band 8.",
};

export function download(filename,data,type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data],{type}));
  a.download=filename;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}

function orientation(angle) {
  if (angle === null) return "Flat";
  return Math.round(angle)%360+"° "+["N","NE","E","SE","S","SW","W","NW"][Math.round(angle/45)%8];
}

export class FieldSurvey {
  constructor(wasm,module,selectScene) {
    this.selectScene=selectScene;
    this.wasm=wasm;
    this.module=module;
    this.proj=this.graticule=projection(wasm);
    this.camera=new Camera();
    this.mode=0;
    this.active=false;
    this.images=new Map();
    this.pending=new Set();
    this.interval=100;
    this.lineVisibility=[true,false,false];
    this.probe=pixel(-122.1944,46.1912);
    this.ends=defaultEnds();
    this.lock=false;
    this.split=.5;
    this.comparing=false;
    this.t=null;
    this.lidar=new Lidar(this);
    this.pinTo(null);
    this.bind();
    this.sources=new Sources(this,module);
    this.points=new FieldPoints(this,download);
    const observer=new ResizeObserver(()=>this.resize());
    observer.observe($("field-overlay"));
    observer.observe($("profile"));
  }


  get photoOnly() { return GRID.custom && !this.sources.current.values; }
  get overlay() { return this.sources.overlay; }
  get onPhoto() { return GRID.custom && this.mode===2; }

  focusOverlay(){
    const f=this.sources.photo.frame;
    const v=this.camera;
    v.x=(f.left+f.width*f.step/2-GRID.left)/GRID.step;
    v.y=(GRID.top-f.top+f.height*f.step/2)/GRID.step;
    const fitX=v.w*GRID.step/(f.width*f.step), fitY=v.h*GRID.step/(f.height*f.step);
    // The rim runs through the centre. Begin inside the sharp area
    // rather than filling the margins with enlarged satellite pixels.
    v.scale=f.aerial?1.035*Math.max(fitX,fitY):.88*Math.min(fitX,fitY);
    v.limit();
    this.comparing=false;
    $("swipe").hidden=true;
    this.pinTo(null);this.probe=v.bound(v.x,v.y);
    this.invalidate(true);
  }

  defaults(){
    this.ends=GRID.rim ? [[GRID.width*.32,GRID.height*.65],[GRID.width*.68,GRID.height*.35]] :
      GRID.custom ? [[GRID.width*.15,GRID.height*.6],[GRID.width*.85,GRID.height*.4]] : defaultEnds();
    this.probe=GRID.custom ? [GRID.width/2,GRID.height/2] : pixel(-122.1944,46.1912);
    this.hover=false;
    this.pinTo(null);
    this.updateProfile();
  }

  replaceSurvey(data,module){
    this.worker?.terminate();
    this.t=null;
    this.worker=null;
    this.module=module;
    for(const image of this.images.values())if(image!==this.photo)image.close();
    this.images.clear();
    this.pending.clear();this.stale?.clear();
    clearTimeout(this.debounce);
    this.paths=this.point=this.profile=this.bands=this.failure=this.savedEnds=null;
    this.measuring=0;pressed("measure",false);
    this.previous?.close();this.previous=null;
    this.grid=data.values;
    this.graticule=displayGrid(this.proj,GRID.registration);
    this.native=data.original?nativeSampler(this.wasm,data.original,GRID):null;
    this.photo=data.image;
    if(data.image)this.images.set("visible",data.image);
    this.lineVisibility=[true,false,false];
    this.split=.5;$("swipe").value=50;
    this.comparing=false;
    $("swipe").hidden=true;
    for(const id of ["labels","footprint","section","lines","custom","grid"]) {
      $(id).checked=id==="footprint"?false:id==="labels"?!GRID.custom:true;
    }
    $("section").checked=!this.photoOnly;
    $("custom").checked=!GRID.rim;
    this.resetOpacity();
    const span=GRID.high-GRID.low;
    const intervals=[.1,.2,.5,1,2,5,10,20,25,50,100,200,500,1000,2000,5000,10000,50000];
    const recommended=GRID.rim?10:GRID.custom?(intervals.find(x=>x>=span/25) || 50000):100;
    const options=GRID.custom?intervals.filter(x=>x>=recommended/5 && x<=recommended*10):[50,100,200,500];
    $("interval").replaceChildren(...options.map(x=>new Option(x+" m",x)));
    $("interval").value=this.interval=this.defaultInterval=recommended;
    this.defaults();
    this.camera.w=0;
    this.resize();
    this.dirty=true;
  }

  get style() { if(this.onPhoto)return this.photoOnly?"visible":$("terrain-style").value;return $(layers[this.mode]?.control || "terrain-style").value; }
  get alternate() { return this.mode===2 ? $("terrain-style").value : $("image-style").value; }
  get showingLine() { return $("section").checked && this.mode!==5; }
  get loadingReturns() { return $("footprint").checked && $("returns").checked && this.lidar.loading; }
  get busy() { return this.pending.size>0 || !!this.loadingReturns; }
  get ready() { if(this.mode===5)return !!this.lidar.cloud;return (this.photoOnly || !!this.grid) && this.images.has(this.style); }

  snapshot() {
    if(this.mode===5)return {layer:"lidar",ready:this.ready,rendering:this.lidar.loading,error:this.lidar.error||null,count:this.lidar.cloud?.count,epsg:this.lidar.cloud?.epsg,vertical:this.lidar.cloud?.vertical,section:!!this.lidar.view.slice?.line,selected:this.lidar.view.selected,strip:this.lidar.view.stripe?.length};
    return {dataset:GRID.rim?"rim":GRID.custom?"local":"sample",overlay:!!this.overlay,
      layer:this.onPhoto && !this.photoOnly?"orthophoto":this.style, ready:this.ready, rendering:this.busy, error:this.failure || null,
      points:this.points.count,coordinates:this.point?[this.point.lon,this.point.lat]:null, pinned:this.lock,
      elevation:this.point?.z, distance:this.profile?.length, transect:this.ends.map(p=>position(...p)),
      zoom:this.camera.scale, center:position(this.camera.x,this.camera.y),
      compare:this.comparing, split:this.split, tile:$("tile-detail").textContent};
  }

  notify(message="",error=false) {
    clearTimeout(this.notification);
    text("map-notice",message);
    $("map-notice").toggleAttribute("data-error",error);
    visible("map-notice",!!message);
    if (message && !error) this.notification=setTimeout(()=>this.status(),2200);
  }
  status() {
    if(this.mode===5)return;
    if (this.failure) return this.notify(this.failure,true);
    if (this.measuring) {
      const name=this.measuring===1?"A":"B";
      return this.notify(this.lidar.drawing?"Choose "+name+" inside the LiDAR area":"Choose point "+name);
    }
    if (!this.ready) return this.notify(GRID.custom?"Rendering survey…":this.mode===2?"Reading satellite tiles…":"Reading elevation tiles…");
    if (this.loadingReturns)return this.notify("Reading laser returns…");
    if (this.comparing && !this.overlay && !this.images.has(this.alternate))return this.notify("Loading comparison…");
    this.notify();
  }

  show(active,mode) {
    this.active=active;
    if(!active)return;
    this.mode=mode;
    this.failure=null;
    this.t=null;
    this.cancelMeasure();
    $("field").dataset.layer=mode;
    visible("point-cloud",mode===5);visible("cloud-overlay",mode===5);
    visible("swipe",mode!==5 && this.comparing);
    if(mode===5){this.lidar.show();return;}
    this.sources.activate();
    if(this.onPhoto)this.comparing=false;
    visible("swipe",this.comparing);
    text("survey-location",GRID.name||"Mount St. Helens");
    $("field-overlay").setAttribute("aria-label",(GRID.name||"Mount St. Helens")+". Arrow keys pan. Enter pins the centre. Plus and minus zoom. Home fits the map.");
    this.resize();
    this.controls();
    this.request();
    this.invalidate(true);
  }

  resize() {
    if(!this.active)return;
    const target=$("field-overlay");
    const {clientWidth:w,clientHeight:h}=target;
    if (!w || !h)return;
    this.camera.resize(w,h);
    this.invalidate(true);
  }

  sliders(){
    document.querySelectorAll('#field-panel input[type="range"]').forEach(node=>{
      node.style.setProperty("--progress",(100*(node.value-node.min)/(node.max-node.min))+"%");
    });
  }

  locate(p) {
    const v=this.camera;
    [v.x,v.y]=p;
    v.scale=Math.min(v.w,v.h)/170;
    v.limit();this.pinTo(p);
    this.invalidate(true);
  }

  controls() {
    this.sliders();
    if (this.mode===5)return;
    const layer=layers[this.mode], style=this.style;
    layers.forEach(l=>visible(l.control,l===layer));
    $("profile-panel").classList.toggle("horizontal",this.photoOnly);
    text("profile-title",this.photoOnly?"Ground distance":"Elevation profile");
    visible("profile",!this.photoOnly);
    const light = this.mode===0 || style==="hillshade";
    visible("lighting",light && !this.photoOnly);
    visible("scale-key",!!legend[style] && !this.onPhoto);
    visible("layer-caption",!!captions[style]);
    visible("profile-panel",this.showingLine);
    visible("band-row",!this.onPhoto && this.mode===2 && style!=="visible");
    text("layer-caption",captions[style] || "");
    text("render-name",layer.name);
    text("render-unit",this.mode===0?"Metres":this.mode===2?"06 SEP 2024":style==="slope"?"Degrees":"");
    text("survey-source",this.mode===2?"Sentinel-2A · 06 Sep 2024":"USGS 3DEP · Washington, USA");
    text("source-detail",this.mode===2?"Sentinel-2 L2A · 10 m · 19:21 UTC":"USGS 3DEP · ⅓ arc-second · NAVD88");
    text("credit",this.mode===2 || this.comparing?layers[2].credit:layer.credit);
    text("map-hint",this.photoOnly?"Drag to pan · Scroll to zoom · Click to pin":mapHint);
    for (const id of ["lines","compare"])$(id).disabled=this.photoOnly;
    visible("open-terrain",!this.photoOnly);
    visible("compare",!this.onPhoto || GRID.rim);
    visible("orientation",!this.photoOnly);
    $("height").parentElement.hidden=this.photoOnly;
    const aerial=this.sources.photo?.frame.aerial;
    visible("crater-aerial",this.mode===2 && !GRID.custom);
    visible("custom-row",!!this.overlay && (!this.onPhoto || !aerial));
    visible("remove-layer",!!this.sources.current.overlay);
    text("custom-name",aerial?"NAIP aerial":"Orthophoto");
    visible("overlay-mix",!!this.overlay && $("custom").checked && !this.comparing && !this.onPhoto);
    $("custom").disabled=this.onPhoto;
    $("labels").disabled=GRID.custom;
    $("footprint").disabled=!this.lidar.coverage;
    if($("footprint").disabled)$("footprint").checked=false;
    visible("returns-row",$("footprint").checked);
    $("returns").disabled=!!this.lidar.loading;
    visible("returns-mix",$("footprint").checked && $("returns").checked && !!this.lidar.cloud);
    text("height-units",this.photoOnly?"":"m");
    text("datum",GRID.unit);
    if(GRID.custom){
      text("survey-location",GRID.name);
      text("survey-source",GRID.source);
      const source=this.sources.current.original || GRID;
      text("source-detail",GRID.source+" · "+source.width+" × "+source.height);
      text("credit",GRID.credit);
      if(this.onPhoto){
        visible("image-style",false);visible("layer-caption",true);
        text("render-name","Orthophoto");text("render-unit","");
        text("layer-caption",this.photoOnly?"Measure distance and bearing on the image. Elevation and slope require a terrain raster.":"Georeferenced imagery over the current elevation survey.");
      }
    }
    if($("footprint").checked && $("returns").checked && this.lidar.cloud){
      text("credit",$("credit").textContent+(this.lidar.local?" · Local LiDAR":" · USGS LiDAR 2018"));
    }
    if(this.overlay && ($("custom").checked || this.comparing || this.onPhoto)){
      text("credit",$("credit").textContent+" · "+this.sources.photo.frame.credit);
      if(aerial){
        text("survey-source","USDA NAIP · USGS 1 m DEM");
        text("source-detail","NAIP aerial · 1.2 × 1.2 km · Heights from USGS");
        if(this.mode===2){
          text("render-name","Aerial image");text("render-unit","USDA NAIP");
          text("layer-caption","The image and laser returns were collected separately. Use Compare to inspect the 1 m terrain beneath the photo.");
        }
      }
    }
    if(this.photoOnly)text("height","—");
    if(legend[style]){
      const colors=palettes[style]||["#060606","#fff"];
      $("field-ramp").style.background="linear-gradient(90deg,"+colors.join(",")+")";
      const ticks=GRID.custom && this.mode===0?[GRID.low,(GRID.low+GRID.high)*.5,GRID.high].map(v=>v.toFixed(GRID.high-GRID.low<10?2:0)):legend[style];
      $("field-stops").replaceChildren(...ticks.map(label=>{
        const span=document.createElement("span");span.textContent=label;return span;
      }));
    }
    pressed("compare",this.comparing);
    $("lines").checked=!this.photoOnly && this.lineVisibility[this.mode];
    $("interval").disabled=!$("lines").checked;
    visible("interval",!this.photoOnly);
    for (const id of ["azimuth","altitude","gain"]) text(id+"-val",$(id).value+(id==="gain"?"×":"°"));
  }

  request() {
    if(!this.active || this.mode===5)return;
    if(this.photoOnly){this.status();return;}
    if (!this.worker) {
      this.worker=new Worker(new URL("./terrain-worker.js",import.meta.url),{type:"module"});
      const worker=this.worker;
      worker.onmessage=e=>{if(worker===this.worker)this.received(e.data);else e.data.image?.close();};
      this.worker.onerror=()=>this.failed("Could not start the terrain renderer. Reload to retry.");
    }
    const options = {azimuth:+$("azimuth").value, altitude:+$("altitude").value, gain:+$("gain").value};
    for (const key of [this.style,...(this.comparing && !this.overlay?[this.alternate]:[])]) {
      if(this.images.has(key) || this.pending.has(key))continue;
      this.pending.add(key);
      this.worker.postMessage({key,options:{...options,style:key},module:this.module,frame:GRID,
        terrain:this.module && GRID.custom ? this.grid : null});
      this.module=null;
    }
    if ($("lines").checked && !this.paths && !this.pending.has("contours")) {
      this.pending.add("contours");
      this.worker.postMessage({key:"contours",options:{interval:this.interval}});
    }
    this.status();
  }

  failed(message) {
    this.failure=message;
    this.worker?.terminate();this.worker=null;this.module=this.sources.module;
    this.pending.clear();this.stale?.clear();
    this.status();
  }

  received({key,image,paths,values,error,interval}){
    this.pending.delete(key);
    if(error && key==="contours"){
      if(this.mode!==5){this.lineVisibility[this.mode]=false;this.controls();this.notify(error,true);}
      return;
    }
    if(error)return this.failed(error);
    if(key==="heights"){
      this.grid=values;
      this.updateProfile();
    } else if (key==="samples") {
      this.bands=values;
    } else if(key==="contours"){
      if(interval===this.interval) this.paths=prepareContours(paths,interval);
      else this.request();
    } else if (this.stale?.delete(key)) {
      image.close();
      this.request();
    } else {
      this.images.get(key)?.close();
      this.images.set(key,image);
      if(this.control?.active)this.control.map.invalidate(true);
    }
    this.status();
    this.invalidate(true);
  }

  invalidateLighting(){
    this.stale ??= new Set();
    for (const key of ["slate","terrain","hillshade"]){
      if(this.pending.has(key))this.stale.add(key);
      const old=this.images.get(key);
      if(old && key===this.style) {
        this.previous?.close();this.previous=old;
      } else old?.close();
      this.images.delete(key);
    }
    this.request();
  }

  invalidate(base=false) {
    this.dirty ||= base;
    if(!this.active || this.scheduled)return;
    this.scheduled=requestAnimationFrame(()=>{
      this.scheduled=0;
      if (!this.active)return;
      this.paint();
    });
  }

  paint() {
    if (this.mode===5)return;
    const v=this.camera;
    if (!v.w || (!this.grid && !this.photoOnly))return;
    const other=this.comparing ? this.overlay || this.images.get(this.alternate) : null;
    if(this.dirty) {
      const image=this.images.get(this.style) || this.previous;
      const bounds=$("footprint").checked?this.lidar.coverage:null;
      drawMap($("field-base"),v,{image,other,split:this.split,grid:$("grid").checked,
        labels:$("labels").checked,proj:this.graticule,contours:$("lines").checked && this.paths,bounds,
        returns:bounds && $("returns").checked && ((c,v)=>this.lidar.pointLayer(c,v)),
        local:!this.comparing && ($("custom").checked || this.onPhoto) && this.overlay});
      this.dirty=false;
      if (this.images.has(this.style) && this.previous){ this.previous.close();this.previous=null; }
    }
    drawOverlay($("field-overlay"),v,{ends:this.showingLine ? this.ends : null, probe:this.probe,
      lock:this.lock, hover:this.hover, points:this.points, split:this.split, comparing:!!other, t:this.t,profile:this.profile,
      labels:[this.style.toUpperCase(),this.overlay?"ORTHOPHOTO":this.alternate.toUpperCase()]});
    if(this.showingLine && !this.photoOnly)drawProfile($("profile"),this.profile,this.t,StudioUI.palette);
    this.inspect();
  }

  inspect(){
    const samples=this.profile?.samples;
    const s=this.t===null || !samples ? null : samples[Math.round(this.t*(samples.length-1))];
    const [x,y]=s ? [s.x,s.y] : this.probe;
    const z=this.photoOnly ? null : this.native ? this.native.sample(x,y) : heightAt(this.grid,x,y);
    const [lon,lat]=position(x,y), [east,north,epsg]=this.graticule.utm(lon,lat)||[];
    const g=GRID.registration;
    const {slope,aspect}=z===null?{slope:null,aspect:null}:gradient(this.grid,x,y,this.native);
    this.point={x,y,z,lon,lat};
    $("height").classList.toggle("precise",!!g);
    text("height",z===null?"—":g?z.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}):Math.round(z).toLocaleString("en-US"));
    text("slope",slope===null?"—":slope.toFixed(1)+"°");
    text("aspect",slope===null?"—":orientation(aspect));
    text("coords-type",g?"WGS 84 (G2139)":"WGS 84");
    text("lat",Math.abs(lat).toFixed(g?8:5)+"° "+(lat<0?"S":"N"));
    text("lon",Math.abs(lon).toFixed(g?8:5)+"° "+(lon<0?"W":"E"));
    text("grid-zone",g?"NAD83 "+nadZoneNumber(g.epsg)+"N":!epsg?"UTM":"UTM "+epsg%100+(epsg>=32700?"S":"N"));
    $("grid-zone").title=g?"NAD83(2011) / UTM · EPSG:"+g.epsg+" · Epoch "+g.epoch:"WGS 84 UTM";
    text("utm",!epsg?"Outside coverage":east.toFixed(g?2:0)+" E  "+north.toFixed(g?2:0)+" N");
    visible("terrain-control",g?.epoch===2010 && g.model && GRID.unit==="NAVD88");
    $("terrain-control").disabled=z===null || !epsg;
    const tx=GRID.x+Math.floor(x/256),ty=GRID.y+Math.floor(y/256);
    const original=this.native?.locate(x,y);
    const cell=original?"Source "+Math.floor(original[0])+", "+Math.floor(original[1])+" · EPSG:"+GRID.sourceCode:"Display "+Math.floor(x)+", "+Math.floor(y)+" · EPSG:3857";
    text("tile-detail",GRID.custom?cell:`XYZ ${GRID.z}/${tx}/${ty} · ID ${tileId(GRID.z,tx,ty)}`);
    if(this.mode===2 && this.bands) {
      const i=Math.floor(y)*GRID.width+Math.floor(x),ndvi=this.style==="ndvi";
      const value=ndvi?ndviAt(this.bands,i):this.bands[4*i]*.004;
      text("sample-label",ndvi?"NDVI":"B08");
      text("band-value",value===null?"Masked":value.toFixed(3));
    }
  }

  updateProfile(){
    this.t=null;
    if (!this.grid && !this.photoOnly)return;
    this.profile=sampleLine(this.grid,...this.ends,this.native);
    const p=this.profile;
    text("bearing",p.bearing===null?"—":((Math.round(p.bearing*10)%3600)/10).toFixed(1)+"°");
    text("length",distance(p.length));text("ascent",p.missing?"—":meters(p.ascent));
    text("descent",p.missing?"—":meters(p.descent));text("peak",Number.isFinite(p.high)?meters(p.high):"—");
    const summary=p.missing ? `${p.missing} of ${p.samples.length} samples have no elevation` :
      `peak ${meters(p.high)}, ascent ${meters(p.ascent)}, descent ${meters(p.descent)}`;
    $("profile").setAttribute("aria-description",`Length ${distance(p.length)}, ${summary}`);
    this.invalidate();
  }

  pinTo(p){
    this.lock=!!p;
    if(p)this.probe=p;
    pressed("pin",this.lock);
    text("pin",this.lock?"Unpin":"Pin point");
    this.invalidate();
  }

  cancelMeasure(){
    this.lidar.drawing=false;
    if(this.savedEnds){ this.ends=this.savedEnds;this.updateProfile(); }
    this.savedEnds=null;
    this.measuring=0;
    pressed("measure",false);
    this.status();
  }

  choose(p){
    if(this.lidar.drawing && !this.lidar.accepts(p)){this.notify("Choose a point within the outlined LiDAR area.");return;}
    const finishSection=this.lidar.drawing && this.measuring===2;
    if(this.measuring===1) {
      this.savedEnds=this.ends;
      this.ends=[p,p];
      this.measuring=2;
      this.status();
    } else if(this.measuring===2){
      if(Math.hypot(p[0]-this.ends[0][0],p[1]-this.ends[0][1])<1){
        this.notify("Choose B at least one pixel away from A");return;
      }
      this.ends[1]=p;
      this.savedEnds=null;this.cancelMeasure();
    } else {
      this.pinTo(p);
      return;
    }
    this.updateProfile();
    if(finishSection){
      this.lidar.useDrawing=true;
      this.selectScene($("scene").value,5);
      $("point-cloud").focus({preventScroll:true});
      $("map-view").scrollIntoView({block:"nearest"});
    }
  }

  resetOpacity(){
    for(const id of ["opacity","returns-opacity"]){
      $(id).value=$(id).defaultValue;
      $(id+"-val").textContent=$(id).value+"%";
    }
  }

  reset(){
    if(this.mode===5)return this.lidar.reset();
    this.camera.home();
    this.cancelMeasure();
    this.defaults();
    this.pinTo(null);this.hover=false;
    this.comparing=false;this.split=.5;$("swipe").value=50;visible("swipe",false);
    this.lineVisibility=[true,false,false];
    for(const id of ["grid","labels","section"])$(id).checked=true;
    $("section").checked=!this.photoOnly;
    $("custom").checked=!GRID.rim;
    $("labels").checked=!GRID.custom;
    $("footprint").checked=$("returns").checked=false;
    for (const id of ["azimuth","altitude","gain"])$(id).value=$(id).defaultValue;
    for (const id of ["terrain-style","analysis-style","image-style"])$(id).selectedIndex=0;
    this.resetOpacity();
    $("interval").value=this.interval=this.defaultInterval??100;
    this.paths=null;
    this.controls();this.updateProfile();this.invalidateLighting();this.invalidate(true);
  }

  saveMap(){
    this.paint();
    const cloud=this.mode===5;
    const base=$(cloud?"point-cloud":"field-base");
    const exportCanvas=document.createElement("canvas");
    exportCanvas.width=base.width;exportCanvas.height=base.height;
    const c=exportCanvas.getContext("2d");
    c.drawImage(base,0,0);c.drawImage($(cloud?"cloud-overlay":"field-overlay"),0,0,base.width,base.height);
    const credit=$("credit").textContent;
    const label=$("survey-location").textContent.toUpperCase()+"  /  "+(cloud?"LIDAR":this.onPhoto?"ORTHOPHOTO":this.style.toUpperCase());
    const dpr=base.width/base.clientWidth;
    c.scale(dpr,dpr);
    const width=base.clientWidth;
    c.fillStyle="#080b0ee6";c.fillRect(0,0,width,43);
    c.fillStyle="#f3f2eb";c.font='600 14px "IBM Plex Sans Condensed",sans-serif';c.fillText(label,10,17,width-20);
    c.fillStyle="#c5cbcb";c.font='10px "JetBrains Mono",monospace';c.fillText(credit,10,33,width-20);
    exportCanvas.toBlob(blob=>{
      if (blob) download(cloud?"point-cloud.png":(GRID.rim?"crater-":GRID.custom?"survey-":"st-helens-")+(this.onPhoto?"orthophoto":this.style)+".png",blob);
      else this.notify("Could not export the map",true);
    });
  }

  bind(){
    mapGestures(this,$("field-overlay"));
    $("open-terrain").onclick=()=>{
      this.model??=new SurveyMesh(this);
      this.model.open();
    };
    for(const {control} of layers)$(control).onchange=()=>{
      this.failure=null;this.controls();this.request();this.invalidate(true);
    };
    for(const id of ["azimuth","altitude","gain"])$(id).oninput=()=>{
      this.controls();
      clearTimeout(this.debounce);
      this.debounce=setTimeout(()=>this.invalidateLighting(),85);
    };
    for(const id of ["labels","grid","footprint","returns","custom"])$(id).onchange=()=>{
      if(id==="returns" && $(id).checked && !this.lidar.cloud && !this.lidar.loading)this.lidar.load();
      this.controls();this.status();this.invalidate(true);
    };
    $("returns-opacity").oninput=()=>{
      text("returns-opacity-val",$("returns-opacity").value+"%");this.sliders();this.invalidate(true);
    };
    $("lines").onchange=()=>{
      this.lineVisibility[this.mode]=$("lines").checked;
      this.controls();this.request();this.invalidate(true);
    };
    $("interval").onchange=()=>{
      this.interval=+$("interval").value;this.paths=null;this.request();this.invalidate(true);
    };
    $("section").onchange=()=>{
      this.cancelMeasure();
      this.t=null;
      this.controls();this.invalidate(true);
    };
    $("pin").onclick=()=>this.pinTo(this.lock ? null : this.probe);
    $("terrain-control").onclick=()=>{
      const {lon,lat,z}=this.point;
      const {epsg,epoch,model}=GRID.registration;
      const [east,north]=this.graticule.utm(lon,lat);
      const ll=fromGrid(this.wasm,east,north,epsg);
      if(!ll)return;
      this.control.inspect({name:"Terrain sample",frame:6319,epoch,model,kind:"navd88",
        h:z,lon:ll[0],lat:ll[1],grid:{epsg,east,north},source:"Terrain"});
    };
    $("copy-point").onclick=async()=>{
      const p=this.point;
      if(!p)return;
      const digits=GRID.registration?9:6;
      const value=p.lat.toFixed(digits)+", "+p.lon.toFixed(digits);
      try {
        await navigator.clipboard.writeText(value);
        this.notify("Coordinates copied");
      } catch (_) { this.notify(value); }
    };
    $("measure").onclick=()=>{
      if(this.measuring){this.cancelMeasure();return;}
      this.measuring=1;
      this.pinTo(null);
      $("section").checked=true;
      pressed("measure",true);this.controls();this.status();
    };
    $("compare").onclick=()=>{
      if(GRID.custom && !this.overlay){this.sources.open(true);return;}
      this.comparing=!this.comparing;
      visible("swipe",this.comparing);
      this.controls();this.request();this.invalidate(true);
    };
    $("swipe").oninput=()=>{this.split=+$("swipe").value/100;this.invalidate(true);};
    $("zoom-in").onclick=()=>{if(this.mode===5)return this.lidar.view.zoom(1.45);this.camera.zoom(1.45);this.invalidate(true);};
    $("zoom-out").onclick=()=>{if(this.mode===5)return this.lidar.view.zoom(1/1.45);this.camera.zoom(1/1.45);this.invalidate(true);};
    $("fit").onclick=()=>{if(this.mode===5)return this.lidar.view.reset();this.camera.home(true);this.invalidate(true);};
    const plot=$("profile");
    const update=e=>{
      if(!this.profile)return;
      this.t=profileHit(plot,e.clientX-plot.getBoundingClientRect().left);
      this.invalidate();
    };
    plot.onpointermove=update;plot.onpointerdown=update;
    plot.onpointerleave=plot.onblur=()=>{this.t=null;this.invalidate();};
    plot.onkeydown=e=>{
      if(!this.profile || !["ArrowLeft","ArrowRight","Home","End","Escape"].includes(e.key))return;
      e.preventDefault();
      const step=(e.shiftKey?10:1)/Math.max(1,this.profile.samples.length-1);
      this.t=e.key==="Escape"?null:e.key==="Home"?0:e.key==="End"?1:
        clamp((this.t??.5)+(e.key==="ArrowLeft"?-step:step),0,1);
      this.invalidate();
    };
    $("export-btn").onclick=()=>{
      if(this.control?.active){this.control.exportDialog();return;}
      const cloud=this.mode===5;
      visible("download-points",this.points.count>0);
      visible("download-view",!cloud);visible("download-dem",!cloud && !this.photoOnly);
      $("download-dem").disabled=!this.grid;
      $("download-view").disabled=!this.ready || (this.comparing && !this.overlay && !this.images.has(this.alternate));
      visible("download-profile",!cloud && !this.photoOnly);visible("download-geo",!cloud);visible("download-stripe",cloud);
      $("download-stripe").disabled=!this.lidar.view.stripe?.length;
      $("download-image").disabled=!this.ready;
      $("download-geo").disabled=!this.point;
      $("download-profile").disabled=!this.showingLine || !this.profile;
      $("export-dialog").showModal();
    };
    for(const key of ["view","dem"])$("download-"+key).onclick=()=>{
      $("export-dialog").close();
      try{
        this.paint();
        const file=key==="view"?viewTiff(GRID,this.camera,$("field-base"),$("credit").textContent):
          elevationTiff(GRID,this.grid,this.sources.current.original);
        download((GRID.custom?"survey-":"st-helens-")+(key==="view"?"map":"elevation")+".tif",file);
      }catch(e){this.notify(e.message,true);}
    };
    $("download-stripe").onclick=()=>{
      download("lidar-cross-section.csv",this.lidar.csv(),"text/csv");$("export-dialog").close();
    };
    $("download-profile").onclick=()=>{
      download(GRID.custom?"survey-profile.csv":"st-helens-profile.csv",csv(this.profile),"text/csv");$("export-dialog").close();
    };
    $("download-geo").onclick=()=>{
      download(GRID.custom?"survey.geojson":"st-helens.geojson",features(this.showingLine && this.profile,this.point),"application/geo+json");
      $("export-dialog").close();
    };
    $("download-image").onclick=()=>{this.saveMap();$("export-dialog").close();};

  }
}
