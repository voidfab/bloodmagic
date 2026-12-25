import {readTiff} from "./geotiff.js";
import {readCloud} from "./lidar.js";
import {fromGrid,modelNames} from "./reference.js";
import {assessmentSurface,compatible,assess,groundPoints,differenceCSV} from "./height-check.js";
import {automaticRange,drawResiduals,drawHistogram,reliefImage} from "./height-plot.js";
import {sign,fmt} from "./control-plots.js";
import {download} from "./field.js";

const $=id=>document.getElementById("check-"+id);
const set=(id,s)=>{$(id).textContent=s;};
const count=n=>n.toLocaleString("en-US");
const example={epsg:6339,epoch:2010,model:"geoid12b"};

async function asset(name,signal){
  const r=await fetch(new URL("data/"+name,import.meta.url),{signal});
  if(!r.ok)throw new Error("Could not load the crater sample. Check the connection and try again.");
  return r.blob();
}

export class ElevationCheck {
  constructor(control){
    this.control=control;
    this.survey=control.survey;
    this.dialog=document.getElementById("elevation-check");
    this.dialog.onclose=()=>{
      this.controller?.abort();
      this.result=this.surface=this.image=this.pick=this.selected=null;
    };
    $("points").onchange=$("grid").onchange=()=>this.calculate();
    $("range").onchange=()=>this.draw();
    $("export").onclick=()=>download("terrain-check.csv",differenceCSV(this.surface,this.result.rows),"text/csv");
    $("spatial").onclick=e=>{
      const r=$("spatial").getBoundingClientRect(),hit=this.pick?.(e.clientX-r.left,e.clientY-r.top);
      if(hit){this.selected=hit;this.draw();}
    };
    $("worst").onclick=()=>{this.selected=this.result.worst;this.draw();};
    $("inspect").onclick=()=>this.inspect();
    new ResizeObserver(()=>{if(this.dialog.open)this.draw();}).observe($("spatial"));
  }
  open(ground=false){
    const {sources,lidar}=this.survey;
    const valid=sources.local?.original && sources.local.frame.unit==="NAVD88" && compatible(sources.local.original.registration);
    const local=lidar.local && lidar.cloud?.vertical===5703 && compatible(lidar.cloud.registration);
    $("grid").replaceChildren(new Option("Crater rim · USGS 1 m","rim"));
    if(valid)$("grid").add(new Option("Local · "+sources.local.frame.name,"local"));
    $("points").replaceChildren(new Option("Crater LiDAR · Ground returns","rim"),
      new Option("Observation list · "+count(this.control.sites.length),"list"));
    if(this.control.result)$("points").add(new Option("Selected · "+this.control.result.input.name,"single"));
    if(local)$("points").add(new Option("Local LiDAR · Ground returns","local"));
    $("grid").value=valid&&!ground&&this.control.terrainScene!=="rim"?"local":"rim";
    $("points").value=ground?"rim":this.control.index<0 && this.control.result?"single":
      this.control.imported?"list":local && valid?"local":"rim";
    $("range").value="0";
    this.dialog.showModal();
    this.calculate();
  }
  async grid(signal){
    const {sources}=this.survey;
    if($("grid").value==="local")return assessmentSurface(sources.local.original,sources.local.frame.unit);
    const src=sources.rim?.original||await readTiff(await asset("rim-elevation.tif",signal));
    if(src.epsg!==26910 || (!src.registration && src.vertical!==5703))throw new Error("Unexpected crater grid. Reload this page.");
    return assessmentSurface({...src,registration:example},"NAVD88");
  }
  async points(signal){
    const {lidar,wasm}=this.survey;
    switch($("points").value){
      case "list":return this.control.sites;
      case "single":return [this.control.result.input];
      case "local":return groundPoints(lidar.cloud);
    }
    const cloud=!lidar.local && lidar.cloud ? lidar.cloud : await readCloud(wasm,await asset("rim.las.gz",signal),signal);
    if(cloud.epsg!==6339)throw new Error("Unexpected crater cloud.");
    return groundPoints({...cloud,registration:example});
  }
  async calculate(){
    this.controller?.abort();
    const {signal}=this.controller=new AbortController();
    this.result=null;this.pick=null;
    $("content").hidden=true;$("export").disabled=true;
    set("status","Reading survey…");set("note","");
    try{
      const [surface,points]=await Promise.all([this.grid(signal),this.points(signal)]);
      signal.throwIfAborted();
      const result=await assess(this.survey.wasm,this.control.models,surface,points,signal);
      signal.throwIfAborted();
      const {rows,reasons,worst,stats}=result;
      this.surface=surface;this.result=result;this.selected=worst;
      const n=stats?.n||0;
      const reason=[...reasons].map(([cause,k])=>count(k)+" "+cause.toLowerCase()).join(" · ");
      const origin=$("grid").value==="rim" && $("points").value==="rim";
      const sample=$("grid").value==="rim" && $("points").value==="list" && this.control.example;
      const info=sample?"Selected ground returns include a known outlier. Use the full cloud for internal agreement.":
        origin?"Same USGS survey. These values describe internal agreement.":"Use independent checkpoints to assess accuracy.";
      const note="NAVD88 · "+modelNames[surface.g.model]+" · NAD83(2011) at 2010.00. ";
      set("note",note+info+(n?" Edge bars include values beyond the scale.":""));
      set("status",!rows.length?"No ground returns (class 2) in this cloud.":
        count(n)+" of "+count(rows.length)+" matched"+(reason?" · "+reason:""));
      $("export").disabled=!rows.length;
      if(!n)return;
      set("n",count(n)+(n===1?" point":" points"));
      set("corners","EPSG:"+surface.g.epsg+"  /  "+modelNames[surface.g.model]);
      set("mean",sign(stats.mean,3)+" m");
      for(const key of ["mae","rmse","p95"])set(key,fmt(stats[key]));
      this.image=reliefImage(surface);
      $("content").hidden=false;
      this.draw();
    }catch(e){
      if(!signal.aborted)set("status",e.message);
    }
  }
  draw(){
    if(!this.result?.stats || !this.selected || $("content").hidden)return;
    const range=Number($("range").value)||automaticRange(this.result.stats.p95);
    const r=this.selected;
    this.pick=drawResiduals(this.surface,this.image,this.result,r,range);
    drawHistogram(this.result,range);
    set("selection",r===this.result.worst?"Largest difference":"Selected point");
    $("worst").hidden=r===this.result.worst;
    set("name",r.point.name);set("delta",sign(r.delta,3)+" m");
    $("delta").style.color=r.delta<0?"#5ecae5":"#ff8651";
    set("height",fmt(r.z));set("reference",fmt(r.H));
    set("zone","UTM · m");set("position",r.east.toFixed(2)+" E  "+r.north.toFixed(2)+" N");
  }
  inspect(){
    let p=this.selected.point;
    if(!Number.isFinite(p.lon)){
      const {east,north,epsg}=p.grid;
      const ll=fromGrid(this.survey.wasm,east,north,epsg);
      if(!ll){set("status","This point lies outside the projected zone.");return;}
      p={...p,lon:ll[0],lat:ll[1]};
    }
    this.dialog.close();
    const index=this.control.sites.indexOf(p);
    if(index>=0)this.control.select(index,$("grid").value);
    else this.control.inspect(p,$("grid").value);
  }
}
