import {analysisKernel,sampleMesh,node} from "../web_map_studio/terrain-analysis.js";
import {partition,footprintArea} from "../web_map_studio/survey-area.js";
import {AnalysisModel,defaults,observer,selectDevice,secondSurface} from "./analysis-data.js";
import {AnalysisStage} from "./analysis-stage.js";
import {shell,summary,fmt} from "./analysis-ui.js";
import {icon} from "./icons.js";
import {distance,clamp} from "./geometry.js";

const press=(el,on)=>el.setAttribute("aria-pressed",String(!!on));
const controls={z:"z",dx:"dx",dy:"dy",slope:"slope",uncertainty:"band",limit:"limit",eye:"eye",target:"target"};
const short=n=>Number(n.toFixed(5));
const coord=n=>Number(n.toFixed(7));
const setOptions=(el,rows)=>el.replaceChildren(...rows.map(([key,title])=>new Option(title,key)));
const entered=el=>{
  if(!el.checkValidity()||!Number.isFinite(el.valueAsNumber)){
    el.reportValidity();
    throw Error("Check the numeric input range.");
  }
  return el.valueAsNumber;
};

export function sourceLabel(r){
  if(!r)return "Reference unspecified";
  const step=r.pitch.map(x=>Number(x.toPrecision(5)));
  return "EPSG "+r.epsg+(r.horizontal!==r.epsg?" → "+r.horizontal:"")+
    " · "+(step[0]===step[1]?step[0]:step.join(" × "))+" "+r.pitchUnit+
    (r.overview>1?" at "+short(r.overview)+"× overview":" native")+
    (r.epoch?" · Epoch "+r.epoch:"")+(r.unit==null?" · Z assumed m":"");
}
function datum(g){
  return g.vertical===5703?"NAVD88":g.vertical?"Vertical EPSG "+g.vertical:"Unspecified height datum";
}

// State is scoped to a specific registered grid. It never alters project
// levels, terrain sources or a camera's physical placement.
export class TerrainAnalysis{
  constructor(survey,g,options){
    this.survey=survey;this.g=g;this.options=options;
    const {host}=survey;
    this.host=host;this.scene=host.scene;
    this.$=id=>host.$("an-"+id);
    this.set=(id,value)=>host.set("an-"+id,value);
    this.name=options.name??survey.names.terrain;
    this.version=0;
    this.controller=new AbortController();
  }
  async open(){
    const {host,scene,g,options,$}=this;
    host.modal(scene.doc.title+"   /   Terrain analysis",shell());
    this.root=host.$("analysis");
    host.$("dialog").addEventListener("close",()=>this.dispose(),{once:true});
    this.busy("Reading terrain…");
    try{
      const kernel=await analysisKernel();
      if(this.closed)return;
      this.model=new AnalysisModel(g,scene,kernel);
      const selected=options.fromWindow?options.device:host.chosen;
      const tool=options.tool||(selected?.item.fov?"viewshed":selected?"clearance":"cut");
      const recalled=this.survey.analysisStates.get(g);
      if(!selected&&!options.tool&&recalled?.doc===scene.doc){
        this.s={...recalled.state};this.model.second=recalled.second;
        if(recalled.custom)this.custom(recalled.custom);
      }else{
        this.s=defaults(g,scene,tool,undefined,options.level);
        if(options.plan)this.s.model=false;
        if(selected&&tool==="viewshed"){
          try{selectDevice(g,this.s,selected);observer(g,this.s);}
          catch(e){this.s=defaults(g,scene,tool,undefined,options.level);this.warning=e.message;}
        }
        if(selected&&tool==="clearance")this.s.focus=selected.item.tag;
      }
      this.stage=new AnalysisStage(this);
      this.bind();this.controls();this.run();
      if(this.warning)this.problem(this.warning);
    }catch(e){
      if(!this.closed){this.busy("");this.problem(e.message);$("save").disabled=true;}
    }
  }
  snapshot(){
    const {s,data,loading,error,model}=this;
    return {open:!this.closed,busy:!!loading,error:error||null,tool:s?.tool,model:s?.model,
      stats:data?.stats,tag:s?.device?.item.tag??s?.focus??null,ray:data?.ray,inFrame:data?.inFrame,
      a:s?.a,b:s?.b,level:s?.level,grade:s?.z,dx:s?.dx,dy:s?.dy,comparison:s?.compare,
      region:model?.regions[s?.region]?.name,fromWindow:!!this.options.fromWindow,
      rendering:this.stage?.plot.ground.pass?"webgl":"canvas"};
  }
  dispose(){
    if(this.closed)return;
    this.closed=true;this.version++;
    if(this.s&&this.data&&!this.loading)this.survey.analysisStates.set(this.g,{doc:this.scene.doc,state:{...this.s},
      second:this.model.second,custom:this.model.regions.find(r=>r.custom)?.rings[0]});
    cancelAnimationFrame(this.inputFrame);
    this.controller.abort();this.reading?.abort();
    this.worker?.terminate();this.stage?.dispose();
    this.survey.analysis=null;
    if(this.host.$("analysis")===this.root)this.host.$("body").replaceChildren();
  }
  busy(label){
    const {$}=this;
    this.loading=!!label;
    this.set("busy",label);$("busy").hidden=!this.loading;
    this.root.setAttribute("aria-busy",String(this.loading));
    $("save").disabled=this.loading||!this.data||!!this.draft;
    $("balance").disabled=this.loading||!this.data?.stats.area;
  }
  problem(message=""){
    this.error=message;
    this.set("problem",message);this.$("problem").hidden=!message;
  }
  bind(){
    const {$,s,g,scene,root}=this;
    for(const b of root.querySelectorAll("[data-symbol]"))b.prepend(icon(b.dataset.symbol));
    for(const b of root.querySelectorAll("[data-analysis]"))b.onclick=()=>this.switchTool(b.dataset.analysis);
    for(const id of ["model","plan"])$(id).onclick=()=>{
      if(this.draft)this.endDraft();
      s.model=id==="model";this.stage.stop();this.stage.plot.reset();this.controls();this.stage.draw();
    };
    for(const id of ["a","b"])$(id).onclick=()=>{
      if(this.draft)this.endDraft();
      this.picking=this.picking===id?null:id;this.controls();this.stage.clear();$("map").focus({preventScroll:true});
    };
    for(const id of ["building","contours"])$(id).onclick=()=>{
      s[id]=!s[id];press($(id),s[id]);
      if(id==="contours"&&this.data)this.stage.plot.update(this.data,s);
      this.stage.draw();
    };
    for(const [id,key] of Object.entries(controls))$(id).onchange=()=>{
      try{s[key]=entered($(id));}
      catch(e){$(id).value=s[key];return this.problem(e.message);}
      this.controls();this.run();
    };
    for(const [id,key] of [["angle","slope"],["dial","z"]]){
      $(id).oninput=()=>{
        s[key]=+$(id).value;$(key).value=s[key];
        if(this.inputFrame)return;
        this.inputFrame=requestAnimationFrame(()=>{this.inputFrame=0;if(!this.closed)this.run();});
      };
    }
    $("balance").onclick=()=>{
      const d=this.data?.stats;
      if(d?.mean==null)return;
      const z=s.z-d.mean;
      if(Math.abs(z)>20000)return this.problem("Balanced elevation is outside project limits.");
      s.z=z;this.controls();this.run();
    };
    $("scope").onchange=()=>{
      const i=+$("scope").value;
      try{this.region(i);}catch(e){$("scope").value=s.region;this.problem(e.message);}
    };
    $("draw").onclick=()=>this.beginDraft();
    $("undo").onclick=()=>{this.draft.pop();this.sketch();};
    $("abort").onclick=()=>this.endDraft();
    $("finish").onclick=()=>this.finishDraft();
    this.host.$("dialog").addEventListener("cancel",e=>{
      if(this.draft){e.preventDefault();this.endDraft();}
      else if(this.picking){e.preventDefault();this.picking=null;this.controls();this.stage.clear();}
    },{signal:this.controller.signal});
    $("place").onclick=()=>{
      try{
        const a=[entered($("ax")),entered($("ay"))],b=[entered($("bx")),entered($("by"))];
        this.endpoints(a,b);
      }catch(e){this.problem(e.message);}
    };
    const {lo,hi}=this.stage.plot.texture;
    $("dial").min=Math.max(-20000,Math.floor(lo-2));
    $("dial").max=Math.min(20000,Math.ceil(hi+2));
    const all=scene.parts.flatMap(part=>part.devices);
    const options=all.map(d=>[d.item.tag,d.item.tag+" · "+d.type.name]).sort((a,b)=>a[0].localeCompare(b[0]));
    setOptions($("level"),scene.doc.levels.map((l,i)=>[i,l.name+" · "+short(l.z)+" m"]));
    setOptions($("device"),[["","Free observation point"],...options]);
    setOptions($("placement"),[["","Choose by tag"],...options]);
    $("level").onchange=()=>{this.setLevel(+$("level").value);s.focus=null;this.controls();this.run();};
    $("device").onchange=()=>{
      const d=all.find(d=>d.item.tag===$("device").value);
      const copy={...s};
      try{
        selectDevice(g,copy,d);observer(g,copy);
        Object.assign(s,copy);this.controls();this.run();
      }catch(e){this.controls();this.problem(e.message);}
    };
    $("placement").onchange=()=>this.selectSupport($("placement").value);
    $("raise").onclick=()=>{
      if(this.loading||this.heightAtB==null)return;
      s.target=this.heightAtB;this.controls();this.run();
    };
    $("cone").onchange=()=>{s.cone=$("cone").checked;this.controls();this.run();};
    $("comparison").onchange=()=>{s.compare=$("comparison").value;this.controls();this.run();};
    $("epoch").required=false;$("epoch").value=g.reference?.epoch??"";
    $("load").onclick=()=>this.compare();
    $("save").onclick=()=>this.save();
    if(this.options.fromWindow){
      const back=document.createElement("button");
      back.textContent="Back to survey window";back.id="fac-an-return";
      back.prepend(icon("back"));
      back.onclick=()=>{
        const dialog=this.host.$("dialog");
        const {level,device}=this.options;
        dialog.addEventListener("close",()=>this.survey.openWindow({resume:{level,device}}),{once:true});dialog.close();
      };
      $("footer").prepend(back);
    }
  }
  async compare(){
    const {$,model,g,scene}=this,file=$("file").files[0];
    if(!file)return this.problem("Choose the second elevation file.");
    if(!$("epoch").reportValidity())return;
    this.reading?.abort();
    const request=this.reading=new AbortController(),{signal}=request;
    this.busy("Registering the second surface…");this.problem();
    const params={scene,assume:$("nad").checked,confirm:$("datum").checked,epoch:$("epoch").valueAsNumber||null,signal};
    try{
      params.wasm=await this.survey.atlas(signal);
      const result=await secondSurface(file,g,params);
      signal.throwIfAborted();
      this.reading=null;model.second=result;
      this.s.compare="file";$("import").open=false;$("file").value="";
      this.controls();this.run();
    }catch(e){
      if(signal.aborted)return;
      this.reading=null;this.busy("");this.problem(e.message);
    }
  }
  setLevel(i){
    const {s,model}=this;
    if(s.level===i)return;
    s.level=i;
    const r=model.regions[s.region];
    if(r.level!=null||r.single!=null)s.region=Math.max(0,model.regions.findIndex(r=>r.level===i));
  }
  selectSupport(tag){
    const {s,model}=this;
    s.focus=tag||null;
    const d=this.data?.devices?.find(d=>d.tag===tag);
    if(d){
      this.setLevel(d.level);
      if(d.gap!=null&&distance(s.b,[d.x,d.y])>model.g.cell*.001)s.a=[d.x,d.y];
    }
    this.controls();this.run();
  }
  endpoint(end,point){
    try{this.endpoints(end==="a"?point:this.s.a,end==="b"?point:this.s.b);}
    catch(e){this.problem(e.message);}
  }
  endpoints(a,b){
    const {s,g}=this;
    for(const p of [a,b]){
      const [x,y]=node(g,p);
      if(!(x>=0&&y>=0&&x<=g.w-1&&y<=g.h-1))throw Error("Both endpoints must be inside this survey grid.");
    }
    if(distance(a,b)<.001*g.cell)throw Error("Set distinct A and B endpoints.");
    if(s.tool==="viewshed"&&sampleMesh(g,a)==null)throw Error("Choose measured terrain at A.");
    const moved=distance(s.a,a)>1e-7;
    if(moved){s.device=null;s.cone=false;s.focus=null;}
    s.a=a;s.b=b;this.picking=null;this.controls();
    if(this.data&&!this.loading&&!(moved&&s.tool==="viewshed")){
      this.problem();this.model.line(s,this.data);this.display();this.stage.draw();
    }else this.run();
  }
  switchTool(tool){
    const {s,g,scene}=this;
    if(tool===s.tool)return;
    this.endDraft();this.picking=null;
    const d=defaults(g,scene,tool,undefined,this.options.level);
    this.positions??={};this.positions[s.tool]={a:s.a,b:s.b,region:s.region,level:s.level,building:s.building,
      focus:s.focus,device:s.device,cone:s.cone};
    const next=this.positions[tool]??d;
    Object.assign(s,{tool,a:next.a,b:next.b,region:next.region,level:next.level,building:next.building,
      focus:next.focus,device:next.device,cone:next.cone});
    this.$("settings").scrollTop=0;
    this.controls();this.run();
  }
  region(index){
    const p=this.model.regions[index].rings;
    const region=footprintArea(this.g,p);
    this.model.region=region;this.model.points=p;
    this.s.region=index;
    const level=this.model.regions[index].level??this.model.regions[index].single;
    if(this.s.tool==="clearance"&&level!=null){this.s.level=level;this.s.focus=null;}
    this.controls();this.run();
  }
  custom(points){
    const r=this.model.regions;
    let i=r.findIndex(row=>row.custom);
    if(i<0)i=r.length;
    r[i]={custom:true,rings:[points],name:"Traced boundary"};
    return i;
  }
  beginDraft(){
    this.picking=null;this.stage.stop();
    this.wasModel=this.s.model;this.s.model=false;this.stage.plot.reset();
    this.draft=[];this.controls();this.problem();this.sketch();
    this.$("map").focus({preventScroll:true});
  }
  corner(xy){
    if(this.draft.length>=128)return this.problem("Finish the area with up to 128 corners.");
    this.draft.push(xy);this.problem();this.sketch();
  }
  sketch(){
    const {$,draft:p}=this;
    $("undo").disabled=!p.length;$("finish").disabled=p.length<3;
    this.set("vertices",p.length+" corners");this.stage.draw();
  }
  finishDraft(){
    try{
      const p=this.draft;
      const region=partition(this.g,p);
      if(!region.inside)throw Error("Choose an area inside the survey.");
      this.s.region=this.custom(p);this.model.points=this.model.regions[this.s.region].rings;this.model.region=region;
      this.endDraft();this.run();
    }catch(e){this.problem(e.message);}
  }
  endDraft(){
    if(!this.draft)return;
    this.draft=null;this.s.model=this.wasModel;this.controls();this.problem();this.stage.draw();
  }
  controls(){
    const {s,g,$,root,model}=this;
    const {tool:t}=s;
    const view=t==="viewshed",cut=t==="cut",change=t==="change",gap=t==="clearance",slope=t==="slope";
    for(const b of root.querySelectorAll("[data-analysis]"))press(b,b.dataset.analysis===t);
    for(const id of ["model","building","contours"])press($(id),s[id]);
    for(const id of ["a","b"])press($(id),this.picking===id);
    press($("plan"),!s.model);
    $("spin").hidden=!s.model;
    $("area").hidden=view;
    $("grade").hidden=!cut&&!(change&&s.compare==="plane");
    $("difference").hidden=!change;
    $("offset").hidden=!gap;
    $("targets").hidden=!view;
    $("gradient").hidden=!slope;
    $("band").hidden=slope;
    $("sketch").hidden=!this.draft;$("key").hidden=!!this.draft;
    $("draw").disabled=$("scope").disabled=!!this.draft;
    $("save").disabled=!!this.draft||!!this.loading||!this.data;
    $("format").querySelector('[value="devices"]').disabled=!gap;
    if(!gap&&$("format").value==="devices")$("format").value="png";
    setOptions($("scope"),model.regions.map((v,i)=>[i,v.name]));$("scope").value=s.region;
    const options=[["plane","Proposed grade"]];
    if(g.sample)options.unshift(["study","Model · Pad and swale"]);
    if(model.second)options.push(["file",model.second.name]);
    setOptions($("comparison"),options);$("comparison").value=s.compare;
    for(const [id,key] of Object.entries(controls))$(id).value=coord(s[key]);
    $("dial").value=s.z;$("angle").value=s.slope;
    $("device").value=s.device?.item.tag??"";
    $("level").value=s.level;$("placement").value=s.focus??"";
    $("eye").disabled=!!s.device;
    if(s.device){
      try{$("eye").value=short(observer(g,s)[2]-sampleMesh(g,s.a));}catch{$("eye").value="";}
    }
    $("optics").hidden=!s.device?.item.fov;
    $("cone").checked=s.cone;
    for(const key of ["a","b"]){
      $(key+"x").value=coord(s[key][0]);$(key+"y").value=coord(s[key][1]);
    }
  }
  run(){
    const {s,g,model}=this;
    this.reading?.abort();this.reading=null;
    const id=++this.version;
    this.problem();
    try{
      if(s.tool!=="viewshed")return this.commit(id);
      const start=observer(g,s),key=[...start,s.target].join("/");
      if(this.gapKey===key)return this.commit(id,this.gaps);
      this.busy("Tracing sightlines…");
      if(!this.worker){
        this.worker=new Worker(new URL("../web_map_studio/viewshed-worker.js",import.meta.url),{type:"module"});
        this.worker.onerror=()=>{
          this.worker?.terminate();this.worker=null;
          if(!this.closed&&s.tool==="viewshed")this.commit(this.version);
        };
        this.worker.onmessage=({data:{revision,gaps,error}})=>{
          if(this.closed||this.version!==revision)return;
          if(error)return this.failed(error);
          this.gapKey=this.pendingKey;this.gaps=gaps;
          this.commit(revision,gaps);
        };
        this.field={x:g.x,y:g.y,w:g.w,h:g.h,cell:g.cell,heights:g.heights};
      }
      this.pendingKey=key;
      this.worker.postMessage({revision:id,start,target:s.target,grid:this.field});
      this.field=null;
    }catch(e){
      if(e.name==="SecurityError"||typeof Worker==="undefined")this.commit(id);
      else this.failed(e.message);
    }
  }
  failed(message){
    this.data=null;this.busy("");this.problem(message);
    this.$("results").replaceChildren();
    for(const id of ["map","profile"])this.$(id).getContext("2d").clearRect(0,0,this.$(id).width,this.$(id).height);
  }
  commit(id,gaps){
    if(this.closed||this.version!==id)return;
    try{
      this.data=this.model.prepare(this.s,gaps);
      this.display();this.stage.plot.update(this.data,this.s);
      this.busy("");this.stage.draw();
    }catch(e){this.failed(e.message);}
  }
  display(){
    const {g,s,data:d,$,set,model}=this;
    const {title,badge,rows,note,sensitivity,legend}=this.info=summary(s,d);
    set("caption",title);set("badge",badge);set("note",note);
    $("badge").dataset.partial=String(d.stats.covered==null||d.stats.covered<.99995);
    $("results").replaceChildren(...rows.map(({key,value,color})=>{
      const cell=document.createElement("div"),name=document.createElement("span"),v=document.createElement("strong");
      cell.style.setProperty("--tint",color||"#e1e4de");name.textContent=key;v.textContent=value;
      cell.append(name,v);return cell;
    }));
    const {range:[lo,hi],units,colors,positions,labels}=d.palette;
    const stops=colors.map((c,i)=>c+" "+positions[i]*100+"%");
    $("range").style.background="linear-gradient(90deg,"+stops.join(",")+")";
    const sight=s.tool==="viewshed";
    set("low",sight?"Blocked < 0 m":labels[0]+"  "+short(lo)+" "+units);
    set("high",sight?"≥ 0 m Visible":short(hi)+" "+units+"  "+labels[1]);
    set("distance",fmt(d.length,1)+" m");set("section-label",legend);
    set("sensitivity",sensitivity);$("sensitivity").hidden=!sensitivity;
    if(sight){
      const h=d.minimumTarget;
      this.heightAtB=h==null?null:Math.ceil(h*100-1e-8)/100;
      set("needed",h==null?"Target height at B unknown":"B clears terrain at "+fmt(this.heightAtB)+" m");
      $("raise").disabled=h==null||this.heightAtB>10000||s.target===this.heightAtB;
    }
    const selected=d.devices?.find(p=>p.tag===s.focus);
    $("item").hidden=!selected;
    if(selected)set("item",selected.tag+" · "+(selected.gap==null?"No measured ground here.":
      fmt(selected.gap)+" m to ground · "+fmt(selected.margin)+" m margin"));
    $("missing").hidden=!(d.stats.unknown>0||d.stats.area<d.stats.inside-1e-8);
    set("step",short(g.cell)+" m spacing");
    set("source",(g.sample?"USGS 3DEP":this.name)+" · "+sourceLabel(g.reference));
    set("ref",datum(g)+" · Zero "+fmt(g.zero)+" m · "+g.w+" × "+g.h+" nodes");
    $("compare").hidden=s.tool!=="change"||s.compare!=="file";
    if(!$("compare").hidden)set("compare",model.second.name+" · "+sourceLabel(model.second.reference));
  }
  async save(){
    if(this.loading||!this.data||this.draft)return;
    try{
      const {saveAnalysis}=await import("./analysis-export.js");
      if(!this.closed&&this.data&&!this.loading)await saveAnalysis(this,this.$("format").value);
    }catch(e){if(!this.closed)this.problem(e.message);}
  }
}
