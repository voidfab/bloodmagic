import {ElevationCheck} from "./elevation-check.js";
import {download} from "./field.js";
import {readControlCSV,template,controlCSV,report} from "./reference-csv.js";
import {frames,monuments,rimReturn,nadZoneNumber,frameTransform,fromGrid,sourceGrid,GeoidModel,modelNames,solve} from "./reference.js";
import {ControlMap} from "./control-map.js";
import {ControlPlots,fmt} from "./control-plots.js";
import {pixel,SAMPLE} from "./survey.js";

const $=id=>document.getElementById("control-"+id);
const set=(id,value)=>{$(id).textContent=value;};
const message=(id,msg)=>{set(id,msg);$(id).hidden=!msg;};
const bundled=[...monuments,rimReturn];
const decimal=(n,digits=9)=>Number.isFinite(n)?n.toFixed(digits):"";
const coord=n=>Number.isFinite(n)?decimal(n)+"°":"—";

export class SurveyControl{
  constructor(survey){
    survey.control=this;
    this.survey=survey;this.wasm=survey.wasm;
    this.active=false;this.models={};this.bundled={};
    this.sites=bundled;this.index=1;
    this.map=new ControlMap(survey,index=>this.select(index),()=>this.plots.draw());
    this.plots=new ControlPlots(p=>{this.map.cursor=p;this.map.invalidate();});
    for(const [epsg,name] of frames){
      $("from").add(new Option(name,epsg));
      $("to").add(new Option(name+"  ·  EPSG:"+epsg,epsg));
    }
    $("to").value="7912";
    for(let code=6328;code<=6348;code++)$("zone").add(new Option("NAD83(2011) / UTM "+nadZoneNumber(code)+"N  ·  EPSG:"+code,code));
    this.check=new ElevationCheck(this);
    this.bind();
    this.list();
    this.select(1);
  }
  show(active){
    this.active=this.map.active=active;
    if(!active)return;
    this.map.camera.resize($("map").clientWidth,$("map").clientHeight);
    this.map.syncLayers();
    this.map.loadTerrain();
    this.map.invalidate(true);
    this.refresh();
    if(!this.ready && !this.loading)this.load();
  }
  async load(){
    this.loading=true;
    const entries=await Promise.allSettled(Object.keys(modelNames).map(id=>GeoidModel.bundled(this.wasm,id)));
    for(const item of entries)if(item.status==="fulfilled")this.bundled[item.value.id]=item.value;
    this.models={...this.bundled,...this.models};
    this.ready=true;this.loading=false;
    document.getElementById("example-utm").disabled=false;
    this.markers();this.refresh();
    if(!this.active || document.querySelector("dialog[open]"))return;
    const params=new URLSearchParams(location.search);
    if(params.get("check")==="ground")this.check.open(true);
    else if(params.get("mode")==="6" && params.get("scene")==="rim")this.openExample();
  }
  list(){
    $("site").replaceChildren(...this.sites.map((p,i)=>new Option(p.name,i)),new Option("Manual position",-1));
    if(this.pick)$("site").add(new Option(this.pick.name+" · Selected",-2));
    this.markers();
  }
  get imported(){return this.sites!==bundled;}
  get example(){return this.sites===this.rimSites;}
  useList(sites){
    this.sites=sites;this.list();this.map.camera.home();this.select(0);
    message("feedback",sites.length+" observations loaded. Export saves the full list.");
  }
  async openExample(){
    const dialog=$("list"),pick=document.getElementById("choose-control-csv");
    const open=document.getElementById("example-utm");
    const note=document.getElementById("list-status");
    if(!dialog.open)dialog.showModal();
    pick.disabled=open.disabled=true;
    note.textContent="Reading crater points…";
    const controller=new AbortController(),close=()=>controller.abort();
    dialog.addEventListener("close",close,{once:true});
    try{
      const response=await fetch(new URL("data/rim-utm.csv",import.meta.url),{signal:controller.signal});
      if(!response.ok)throw new Error("Could not load the crater observations.");
      const sites=readControlCSV(await response.text(),this.wasm,this.models,+$("to").value);
      if(!dialog.open || controller.signal.aborted)return;
      dialog.close();
      // Use the normal survey loader so the same DEM and registered photo
      // remain available in Terrain, Imagery and Check elevations.
      this.survey.sources.openRim(0,()=>{
        this.survey.selectScene("rim",6);
        this.rimSites=sites;
        this.useList(sites);
        this.map.setLayer("orthophoto");
      });
    }catch(e){
      if(!controller.signal.aborted)note.textContent=e.message;
    }finally{
      dialog.removeEventListener("close",close);
      pick.disabled=open.disabled=false;
    }
  }
  get point(){
    return this.index===-2?this.pick:this.sites[this.index];
  }
  inspect(point,scene=this.survey.sources.name){
    this.pick=point;this.pickScene=scene;
    this.list();
    this.survey.selectScene(this.survey.sources.name,6);
    this.select(-2);
    $("site").focus({preventScroll:true});
    $("map").scrollIntoView({block:"nearest"});
  }
  terrain(r){
    if(!r?.map)return null;
    const {local,rim}=this.survey.sources;
    // When datasets overlap, return to the surface that was checked.
    const layers={local:local?.values&&local.frame,rim:rim?.frame,field:SAMPLE};
    const order=this.terrainScene==="rim"?["rim","local","field"]:["local","rim","field"];
    for(const scene of order){
      const f=layers[scene];
      if(scene==="rim" && !f && r.nad?.epoch===2010){
        const grid=this.survey.proj.utm(r.nad.lon,r.nad.lat,6339);
        if(grid && grid[0]>=561900 && grid[0]<563100 && grid[1]>5114900 && grid[1]<=5116100)
          return {scene,load:true};
      }
      if(!f)continue;
      // Reuse the raster's planar registration, including its zero
      // ellipsoid height convention, so a return lands on its source XY.
      const p=f.registration && r.nad?.epoch===f.registration.epoch?
        frameTransform(this.wasm,r.nad.lon,r.nad.lat,0,r.nad.epoch,6319,9754):r.map;
      if(!p)continue;
      const [x,y]=pixel(p.lon,p.lat,f);
      if(x>=0 && x<f.width && y>=0 && y<f.height)return {scene,x,y};
    }
    return null;
  }
  markers(){
    this.solved=this.sites.map((p,index)=>{
      try{return {...solve(this.wasm,this.models,p,9754).map,index,name:p.name};}
      catch{return null;}
    }).filter(Boolean);
    const first=this.sites[0];
    const sameGrid=first.grid && this.sites.every(p=>p.grid?.epsg===first.grid.epsg && p.epoch===first.epoch);
    this.map.setList(this.imported?this.solved:[],sameGrid?{epsg:first.grid.epsg,epoch:first.epoch}:null);
  }
  select(index,scene){
    this.index=index;
    this.terrainScene=scene??(index===-2?this.pickScene:index>=0 && this.example?"rim":null);
    $("site").value=String(index);
    const p=this.point;
    if(p){
      $("from").value=p.frame;
      $("epoch").value=String(+p.epoch.toFixed(2)===p.epoch?p.epoch.toFixed(2):p.epoch);
      $("x").value=decimal(p.lon,11);$("y").value=decimal(p.lat,11);
      $("z").value=decimal(p.h,Math.abs(p.h-Number(decimal(p.h,3)))<1e-8?3:6);$("kind").value=p.kind;
      $("model").value=$("input-model").value=p.model;
      if(p.grid){
        $("zone").value=p.grid.epsg;
        $("x").value=Number(p.grid.east.toFixed(6));$("y").value=Number(p.grid.north.toFixed(6));
      }
      this.setGrid(!!p.grid);
    }
    this.refresh(true);
  }
  reset(){
    this.map.camera.home();this.map.setLayer("change");
    $("to").value="7912";
    this.select(this.sites===bundled?1:0);
  }
  setGrid(use){
    this.projected=use;
    $("zone-row").hidden=!use;
    set("x-label",use?"Easting (m)":"Longitude");
    set("y-label",use?"Northing (m)":"Latitude");
    set("format",use?"Enter degrees":"Enter UTM");
  }
  measurement(){
    let lon=$("x").valueAsNumber,lat=$("y").valueAsNumber;
    if(this.projected){
      const ll=fromGrid(this.wasm,lon,lat,Number($("zone").value));
      if(!ll)throw new Error("Enter valid easting and northing in the selected zone.");
      [lon,lat]=ll;
    }
    const p=this.point;
    const form={name:"Manual",lon,lat,frame:+$("from").value,epoch:$("epoch").valueAsNumber,
      h:$("z").valueAsNumber,kind:$("kind").value};
    if(this.projected)form.grid={epsg:+$("zone").value,east:$("x").valueAsNumber,north:$("y").valueAsNumber};
    return p||{...form,model:$("input-model").value};
  }
  origin(p){
    if(!p)return "Manual coordinates";
    if(this.index===-2){
      if(p.source==="Terrain")return "Native elevation grid";
      if(p.source==="LiDAR")return "LiDAR return · Class "+p.classification;
      return "Selected observation";
    }
    if(!this.imported)return p===rimReturn?"Ground return · Washington 3DEP":"Washington 3DEP · Survey monument";
    const label=this.example?"Crater ground return":"Local observation";
    return label+" · "+(this.index+1)+" of "+this.sites.length;
  }
  refresh(center=false){
    let result=null,error="";
    const p=this.point,model=$("model").value;
    set("origin",this.origin(p));
    $("input-row").hidden=$("kind").value!=="navd88";
    $("project").hidden=this.sites===bundled;
    $("format").hidden=+$("from").value!==6319;
    $("restore").hidden=!this.models[model]?.local;
    try{result=solve(this.wasm,this.models,this.measurement(),+$("to").value);}
    catch(e){error=e.message;}
    this.result=result;
    message("error",error);
    message("feedback","");
    set("lat",coord(result?.out.lat));set("lon",coord(result?.out.lon));set("h",fmt(result?.out.h));
    const height=result?.heights?.[model];
    set("n",fmt(height?.n));set("H",fmt(height?.H));
    set("coverage",!this.ready?"Loading NOAA geoid grids…":height?
      (height.local?"Local grid":"NOAA NGS")+" · NAD83(2011) at 2010.00":
      !result?"Check the source position.":result.input.epoch!==2010?"Height models require epoch 2010.00.":
      !this.models[model]?"Grid unavailable. Load the model from disk.":"Outside this model’s coverage.");
    $("copy").disabled=!result;
    $("save").disabled=!result?.map || Math.abs(result.map.lat)>85.05112878;
    const match=this.terrain(result);
    $("locate").disabled=!match;
    $("locate").title=match?({rim:"Crater rim",local:"Local survey",field:"Regional terrain"})[match.scene]:"Outside loaded terrain";
    this.map.update(result,this.solved.filter(m=>m.index!==this.index),model,this.models,center);
    this.plots.update(result,this.models);
    this.map.track=this.plots.series;
  }
  bind(){
    document.getElementById("open-height-check").onclick=()=>this.check.open();
    $("site").onchange=()=>this.select(Number($("site").value));
    $("project").onclick=()=>{this.sites=bundled;this.list();this.reset();};
    this.bindFiles();
    $("copy").onclick=async()=>{
      const {lon,lat,h,frame,epoch}=this.result.out;
      try{
        await navigator.clipboard.writeText([frame,epoch,lon,lat,h].join(","));
        message("feedback","Copied EPSG, epoch, longitude, latitude and ellipsoid height.");
      }catch{message("feedback","Clipboard unavailable. Use the JSON export.");}
    };
    $("save").onclick=()=>{
      const {input:p,map,heights}=this.result;
      const model=$("model").value,height=heights?.[model];
      const note=frames.get(p.frame)+" · "+p.epoch+" · "+p.h+" m "+
        (p.kind==="navd88"?"NAVD88 ("+modelNames[p.model]+")":"ellipsoid")+
        " → WGS 84 (G2139)"+(height?" · NAVD88 via "+modelNames[model]:"");
      try{
        const count=this.survey.points.add([{name:p.name,note,lon:map.lon,lat:map.lat,z:height?.H??map.h,
          datum:height?"NAVD88":"WGS 84 (G2139) ellipsoid"}]);
        message("feedback",count?"Saved to field points.":"Already saved to field points.");
      }catch(e){message("feedback",e.message);}
    };
    for(const id of ["from","kind","epoch","x","y","z","zone","input-model"]){
      $(id).oninput=()=>{
        if(id==="from" && this.projected){
          const ll=fromGrid(this.wasm,$("x").valueAsNumber,$("y").valueAsNumber,+$("zone").value);
          $("x").value=decimal(ll?.[0],11);$("y").value=decimal(ll?.[1],11);
          this.setGrid(false);
        }
        this.index=-1;this.terrainScene=null;$("site").value="-1";
        this.refresh(id==="x" || id==="y" || id==="zone");
      };
    }
    $("to").onchange=$("model").onchange=()=>this.refresh();
    $("format").onclick=()=>{
      const x=$("x").valueAsNumber,y=$("y").valueAsNumber;
      const next=!this.projected;
      const xy=next?sourceGrid(this.wasm,x,y):fromGrid(this.wasm,x,y,+$("zone").value);
      if(xy){
        if(next)$("zone").value=xy[2];
        $("x").value=decimal(xy[0],next?5:11);
        $("y").value=decimal(xy[1],next?5:11);
      }else{
        // Incomplete inputs must not trap a user in one format or
        // cause metres to be interpreted as degrees.
        this.index=-1;this.terrainScene=null;$("site").value="-1";
        $("x").value="";$("y").value="";
      }
      this.setGrid(next);
      this.refresh();
      if(!xy){
        message("error","No conversion available. Enter "+(next?"easting and northing in the selected zone.":"longitude and latitude in degrees."));
        $("y").focus();
      }
    };
    $("locate").onclick=()=>{
      const match=this.terrain(this.result);
      if(!match)return;
      const locate=()=>{
        const current=this.terrain(this.result);
        if(!current || current.load)return;
        this.survey.locate([current.x,current.y]);
        document.getElementById("field-overlay").focus({preventScroll:true});
        document.getElementById("map-view").scrollIntoView({block:"nearest"});
      };
      if(match.load)this.survey.sources.openRim(0,locate);
      else {this.survey.selectScene(match.scene,0);locate();}
    };
  }
  bindFiles(){
    const byId=id=>document.getElementById(id);
    $("batch").onclick=()=>{
      byId("example-utm").disabled=!this.ready;
      byId("list-status").textContent="";
      $("list").showModal();
    };
    $("grid").onclick=()=>{
      byId("grid-status").textContent="";
      byId("load-model").value=$("model").value;
      $("file").showModal();
    };
    const attach=(button,field,dialog,status,limit,consume)=>{
      const pick=byId(button),input=byId(field),note=byId(status);
      pick.onclick=()=>input.click();
      input.onchange=async()=>{
        const file=input.files[0];input.value="";
        if(!file)return;
        pick.disabled=true;
        note.textContent="Reading file…";
        try{
          if(file.size>limit*1024*1024)throw new Error("Choose a file up to "+limit+" MiB.");
          const apply=await consume(file);
          if(!dialog.open)return;
          apply();
          dialog.close();
        }catch(e){note.textContent=e.message;}
        finally{pick.disabled=false;}
      };
    };
    attach("choose-control-csv","control-csv",$("list"),"list-status",2,async file=>{
      const sites=readControlCSV(await file.text(),this.wasm,this.models,+$("to").value);
      return ()=>this.useList(sites);
    });
    byId("example-utm").onclick=()=>this.openExample();
    byId("example-csv").onclick=()=>download("survey-template.csv",template(bundled),"text/csv");
    attach("choose-grid","ngs-file",$("file"),"grid-status",96,async file=>{
      const id=byId("load-model").value;
      const hint=/^g201(2b|8)u\d.*\.bin$/i.exec(file.name);
      if(hint && (hint[1]==="8")!==(id==="geoid18"))
        throw new Error("Check the grid name and selected model.");
      const model=new GeoidModel(this.wasm,await file.arrayBuffer(),id,true);
      return ()=>{
        this.replaceGrid(id,model);
        message("feedback","Loaded "+modelNames[id]+" · "+model.shape.join(" × ")+" nodes.");
      };
    });
    $("restore").onclick=()=>{
      const id=$("model").value;
      this.replaceGrid(id,this.bundled[id]);
    };
    const save=(button,name,type,make)=>{
      $(button).onclick=async()=>{
        try{
          const data=await make();
          if(!data)throw new Error("Nothing to export.");
          download("survey-"+name,data,type);$("download").close();
        }catch(e){set("file-status",e.message);}
      };
    };
    save("report","control.json","application/json",()=>report(this.result,this.models,$("model").value));
    save("stations","transformed.csv","text/csv",()=>controlCSV(this.sites,this.wasm,this.models,+$("to").value));
    save("section","height-change.csv","text/csv",()=>"east_m,epsg,epoch,longitude_deg,latitude_deg,navd88_change_cm\r\n"+
      this.plots.series.map(p=>[p.east.toFixed(3),6319,2010,p.lon,p.lat,p.change].join(",")).join("\r\n")+"\r\n");
    save("png","map.png","image/png",()=>this.map.png());
  }
  replaceGrid(id,grid){
    this.models={...this.models};
    if(grid)this.models[id]=grid;
    else delete this.models[id];
    $("model").value=id;
    this.markers();this.refresh();
  }
  exportDialog(){
    $("report").disabled=!this.result;
    $("section").disabled=!this.plots.series.some(p=>p.change!==null);
    set("file-status",this.sites.length+" list entries · Target "+frames.get(+$("to").value)+
      (this.index<0?". Export the selected point separately as JSON.":""));
    $("download").showModal();
  }
  snapshot(){
    const r=this.result;
    return {ready:!!this.ready,error:$("error").hidden?null:$("error").textContent,rendering:!!this.loading,terrain:!!this.map.image,layer:this.map.layer,points:this.sites.length,
      source:r?.input.frame,target:r?.out.frame,epoch:r?.out.epoch,shift:r?.horizontal,delta:r?.difference,
      model:this.map.model,navd88:r?.heights?.[this.map.model]?.H,zoom:this.map.camera.scale,
      imagery:!!this.map.photo,grid:this.map.zone||null};
  }
}
