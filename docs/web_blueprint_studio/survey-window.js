// Browser-local working set. A pending read never mutates the active 3D
// surface. Only "Use in 3D" installs a completed, registered selection.
import {download,gestures} from "../web_map_studio/atlas.js";
import {HttpRangeError} from "../web_map_studio/pmtiles.js";
import {clamp} from "./geometry.js";
import {footprint,heightOn} from "./facility-field.js";
import {basename} from "./linework.js";
import {centerOf,sampleIndex,openLayers,readWindow,offlineLayer,windowKinds} from "./window-data.js";
import {frame,WindowPlot} from "./window-plot.js";

const names={terrain:"Elevation",imagery:"Aerial",points:"LiDAR",contours:"Contours",plan:"Plan"};
const count=n=>n.toLocaleString("en-US");
const bytes=n=>{
  const k=n<1024?0:n<1048576?1:n<1073741824?2:3;
  return Number((n/1024**k).toFixed(k===0?0:2))+" "+["B","KiB","MiB","GiB"][k];
};
const controls=()=>`<div id="fac-window">
  <div class="win-main">
    <div class="win-toolbar">
      <div class="group" role="group" aria-label="Layers in survey window">
        ${Object.entries(names).map(([id,label])=>`<button data-window-layer="${id}">${label}</button>`).join("")}
      </div>
      <div class="group" role="group" aria-label="Navigation">
        <button id="fac-win-out" aria-label="Zoom out">−</button>
        <button id="fac-win-in" aria-label="Zoom in">+</button>
        <button id="fac-win-fit" title="Return to the full site (Home)">Fit site</button>
      </div>
    </div>
    <div class="win-sheet">
      <canvas id="fac-win-map" tabindex="0" aria-label="Survey in project metres. Drag or use arrows to pan. Scroll or use plus and minus to zoom. Click to centre."></canvas>
    </div>
    <div class="win-foot">
      <select id="fac-win-spot" aria-label="Focus level or device"></select>
      <span id="fac-win-level"></span><span id="fac-win-size"></span>
    </div>
  </div>
  <div class="win-aside">
    <div class="win-title"><h2>Source data</h2><button id="fac-win-sources" aria-expanded="false">Sources</button></div>
    <form id="fac-win-form" autocomplete="off" hidden>
      <p>Select up to three files or enter one URL per line. Use one elevation COG, one colour COG and one COPC cloud, in any order.</p>
      <label>Local files<input type="file" id="fac-win-files" multiple accept=".tif,.tiff,.laz,.btf,.tf8"></label>
      <label>HTTPS URLs<textarea id="fac-win-urls" rows="3" placeholder="https://…" spellcheck="false"></textarea></label>
      <p>Remote servers must allow byte ranges and expose Content-Range via CORS. Links are used only for this tab.</p>
      <div class="pair"><label>Project zero (m)<input type="number" id="fac-win-zero" required min="-12000" max="100000" step="any"></label>
        <label>LiDAR EPSG fallback<input type="number" id="fac-win-epsg" step="1" min="1" max="99999" placeholder="From file"></label></div>
      <div class="pair"><label>NAD83(2011) epoch<input type="number" id="fac-win-epoch" min="1900" max="2200" step="any" placeholder="If applicable"></label>
        <label>Retain up to<select id="fac-win-cap"><option value="240000">240k points</option><option value="120000">120k points</option><option value="60000">60k points</option></select></label></div>
      <label><span><input type="checkbox" id="fac-win-assume"> Survey confirms generic NAD83 is NAD83(2011)</span></label>
      <label><span><input type="checkbox" id="fac-win-clean" checked> Omit noise classes 7 and 18</span></label>
      <p>Use the same height datum for the DEM, metre-based cloud and project zero. Withheld returns are excluded. Opening another set replaces this preview.</p>
      <button id="fac-win-load" class="primary">Read sources</button>
      <button id="fac-win-sample" type="button">Restore example sources</button>
    </form>
    <div id="fac-win-details">
      <div id="fac-win-layers"></div>
      <p id="fac-win-credit"></p>
      <hr>
      <div class="win-title"><h2>Ground profile</h2><span id="fac-win-step"></span></div>
      <canvas id="fac-win-strip" aria-label="Elevation across the survey window at the marked Y coordinate"></canvas>
      <div class="win-meter"><span id="fac-win-x"></span><span id="fac-win-y"></span><span id="fac-win-z"></span></div>
      <p id="fac-win-pin"></p>
      <hr>
      <div class="win-title"><h2>Data read</h2><span id="fac-win-pass"></span></div>
      <dl id="fac-win-metrics"></dl>
      <p id="fac-win-quality"></p>
      <div class="win-export"><select id="fac-win-save" aria-label="Offline crop"></select>
        <button id="fac-win-export">Save crop</button></div>
      <div class="win-export"><button id="fac-win-analyze">Analyze</button>
        <button class="primary" id="fac-win-apply">Use in 3D</button></div>
    </div>
    <div class="win-notice"><span id="fac-win-note" role="status"></span><button id="fac-win-stop">Cancel</button></div>
  </div>
</div>`;

function lineNode(tag,text){
  const el=document.createElement(tag);el.textContent=text;return el;
}

export class SurveyWindow{
  constructor(survey){
    this.survey=survey;this.host=survey.host;
    this.$=id=>this.host.$("win-"+id);
    this.set=(id,text)=>this.host.set("win-"+id,text);
    this.pose=this.home();
    this.read=0;this.show={terrain:true,imagery:false,points:false,contours:true,plan:true};
  }
  home(){
    if(this.survey.sample)return {x:30,y:16,width:144};
    return centerOf(footprint(this.host.state.bounds));
  }
  snapshot(){
    const r=this.result;
    return {open:!!this.map,busy:!!this.job,preview:!!r?.preview,error:this.error??null,
      ...this.pose,bytes:this.read??0,size:this.total(),cached:this.total("resident"),
      tag:this.device?.item.tag??null,level:this.level,visible:r?.grid.cloud?.ids.length??0,valid:r?.grid.valid??0,stats:r?.stats};
  }
  total(key="size"){
    return Object.values(this.layers??{}).reduce((n,{file})=>n+(key==="resident"?
      file.window().stats().resident:file[key]),0);
  }
  open(incoming){
    if(this.map)return;
    const {$,host}=this;
    host.modal("Survey window",controls());
    this.map=$("map");
    this.plot=new WindowPlot(this.map,$("strip"),host.scene);
    this.observer=new ResizeObserver(()=>this.draw(true));
    this.observer.observe(this.map);this.observer.observe($("strip"));
    host.$("dialog").addEventListener("close",()=>this.dispose(),{once:true});
    this.setSpots(incoming?.resume);
    this.bind(incoming?.spec);
    this.refresh();
    this.message("Drag to pan · Scroll to zoom · Click to centre");
    if(incoming&&!incoming.resume){
      this.form(true);
      if(incoming.files?.length)this.openingSet(incoming.files,incoming.spec);
      else this.message("Choose local files or enter survey URLs.");
      return;
    }
    if(this.layers){
      this.form(false);
      if(this.device&&this.pinned!==this.device.item.tag)this.pose=this.atDevice();
      if(!this.result||this.result.preview||this.result.pose!==this.pose)this.request();
    }else if(this.survey.sample)this.example();
    else{this.form(true);this.message("Choose local files or enter survey URLs.");}
  }
  dispose(){
    this.abort();
    this.observer?.disconnect();cancelAnimationFrame(this.raf);
    this.observer=this.map=this.plot=this.cursor=null;this.buttons=[];this.raf=0;
    if(!this.host.$("dialog").open&&this.host.$("window"))this.host.$("body").replaceChildren();
    this.pinned=this.device?.item.tag;
    this.device=null;
    if(this.last){
      this.result=this.last;this.pose=this.last.pose;
    }else this.result=null;
  }
  setSpots(resume){
    const {host,host:{scene}}=this;
    this.level=resume?.level??scene.doc.active;
    this.device=resume?resume.device:host.chosen;
    const select=this.$("spot");
    const groups=scene.parts.map((part,i)=>{
      const g=document.createElement("optgroup"),name=scene.doc.levels[i].name;
      const id="L"+String(i+1).padStart(2,"0");
      g.label=id+" · "+name;
      g.append(new Option(id+" · "+name,i+"/"));
      const options=part.devices.map(({item,type},j)=>new Option(item.tag+" · "+type.name,i+"/"+j));
      g.append(...options.sort((a,b)=>a.text.localeCompare(b.text)));
      return g;
    });
    select.replaceChildren(...groups);
    this.syncSpot();
    select.onchange=()=>{
      const [level,index]=select.value.split("/");
      this.focusSpot(+level,scene.parts[+level].devices[index]);
    };
  }
  syncSpot(){
    const id=this.device?this.host.scene.parts[this.level].devices.indexOf(this.device):"";
    this.$("spot").value=this.level+"/"+id;
    this.draw(true);
  }
  atDevice(){
    const [x,y]=this.device.anchor;
    return {x,y,width:Math.min(this.pose.width,32)};
  }
  focusSpot(level,device){
    this.level=level;this.device=device;
    this.show.plan=true;
    this.syncSpot();
    this.move(device?this.atDevice():this.home());
  }
  pick(f,x,y){
    if(this.show.plan){
      let best=Math.min(19,Math.max(8,f.k*.23)),hit=null;
      for(const d of this.host.scene.parts[this.level].devices){
        const [a,b]=f.pt(...d.anchor);
        const dist=Math.hypot(a-x,b-y);
        if(dist<best){best=dist;hit=d;}
      }
      if(hit)return this.focusSpot(this.level,hit);
    }
    const [a,b]=f.local(x,y);
    this.move({...this.pose,x:a,y:b});
  }
  bind(incoming){
    const {$,host,map}=this;
    const move=(x,y)=>this.move({...this.pose,x,y});
    const project=()=>frame(this.pose,map.clientWidth,map.clientHeight);
    const zoom=(scale,x,y)=>{
      const pose=this.pose;
      const width=clamp(pose.width/scale,4,9600);
      if(width===pose.width)return;
      const [u,v]=x==null?[pose.x,pose.y]:project().local(x,y);
      const k=width/pose.width;
      this.move({width,x:u+(pose.x-u)*k,y:v+(pose.y-v)*k});
    };
    const fit=()=>{this.device=null;this.syncSpot();this.move(this.home());};
    const probe=(x,y)=>{
      const f=project();
      this.cursor=x<f.left||x>f.left+f.width||y<f.top||y>f.top+f.height?null:f.local(x,y);
      this.draw();
    };
    const self=this;
    gestures(map,{
      get ready(){return self.layers&&!self.opening;},
      key:e=>{
        const dir={ArrowDown:[0,-1],ArrowUp:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
        if(!dir)return false;
        const step=this.pose.width*(e.shiftKey ? .25 : .05);
        move(this.pose.x+dir[0]*step,this.pose.y+dir[1]*step);
        return true;
      },
      zoom,fit,hover:probe,leave:()=>{this.cursor=null;this.draw();},
      pick:(x,y)=>this.pick(project(),x,y),
      drag:(dx,dy)=>{const {k}=project();move(this.pose.x-dx/k,this.pose.y+dy/k);}
    });
    $("in").onclick=()=>zoom(1.5);
    $("out").onclick=()=>zoom(1/1.5);
    $("fit").onclick=fit;
    $("apply").onclick=()=>this.apply();
    $("analyze").onclick=()=>{
      if(this.job||!this.result?.grid.valid||this.result.preview)return;
      const options={grid:this.result.grid,level:this.level,device:this.device,
        name:this.layers.terrain.file.name,fromWindow:true};
      host.$("dialog").addEventListener("close",()=>this.survey.analyze(options),{once:true});
      host.$("dialog").close();
    };
    $("stop").onclick=()=>this.cancel();
    $("sources").onclick=()=>this.form($("form").hidden);
    $("export").onclick=()=>this.save();
    $("sample").onclick=()=>this.example();
    $("sample").hidden=!this.survey.sample;
    $("form").onsubmit=e=>{e.preventDefault();this.fromInput();};
    const spec=incoming??this.spec??this.survey.spec;
    if(spec){
      $("zero").value=spec.zero;
      $("epoch").value=spec.epoch??"";
      $("cap").value=spec.cap??240000;
      if(!spec.sample&&!spec.example){
        $("epsg").value=spec.epsg??"";
        $("assume").checked=spec.assume;
        $("clean").checked=spec.clean??true;
      }
    }
    this.buttons=[...host.root.querySelectorAll("[data-window-layer]")];
    for(const el of this.buttons)el.onclick=()=>{
      const k=el.dataset.windowLayer;
      this.show[k]=!this.show[k];
      el.setAttribute("aria-pressed",String(this.show[k]));this.draw(true);
    };
  }
  form(active){
    const {$}=this;
    $("form").hidden=!active;
    $("details").hidden=active;
    $("sources").setAttribute("aria-expanded",String(active));
    $("sources").textContent=active?"Back":"Sources";
    this.draw(true);
  }
  example(){
    this.openingSet(sampleIndex(),{sample:true,zero:2242,epoch:2010,assume:true,epsg:6339,cap:240000,clean:true});
  }
  fromInput(){
    const {$}=this;
    const urls=$("urls").value.split(/\s+/).filter(Boolean),files=[...$("files").files];
    if((urls.length>0)===(files.length>0))return this.message("Choose files or enter URLs.",true);
    this.openingSet(files.length?files:urls,{zero:$("zero").valueAsNumber,
      epoch:$("epoch").valueAsNumber||null,epsg:$("epsg").valueAsNumber||null,
      assume:$("assume").checked,clean:$("clean").checked,cap:+$("cap").value,sample:false});
  }
  abort(){
    clearTimeout(this.timer);this.job?.abort();this.job=null;this.opening=false;
  }
  cancel(){
    this.abort();
    this.pose=this.last?.pose??this.home();
    this.result=this.last;
    this.cursor=null;this.read=this.committedBytes??0;
    this.refresh();
    this.message("Read cancelled.");
  }
  message(text,failed=false){
    if(!this.map)return;
    this.set("note",text);this.$("note").dataset.error=String(failed);
    this.error=failed?text:null;
  }
  async openingSet(inputs,spec,retry=null){
    this.abort();
    const controller=this.job=new AbortController(),{signal}=controller;
    this.opening=true;
    this.message(retry?"Refreshing example survey…":"Reading file indexes…");this.refresh();
    try{
      const wasm=await this.survey.atlas(signal);
      const layers=await openLayers(inputs,{wasm,spec,signal});
      signal.throwIfAborted();
      this.layers=layers;this.spec=spec;this.wasm=wasm;
      this.pose=retry?.pose??(this.device?this.atDevice():this.home());
      this.cursor=this.last=this.result=null;
      this.committedBytes=0;
      if(!retry?.pose){
        this.show.terrain=!!layers.terrain;
        this.show.imagery=!!layers.imagery&&!layers.terrain;
        this.show.points=!!layers.points&&!layers.terrain;
        this.show.contours=!!layers.terrain;
      }
      this.form(false);
      this.$("files").value="";this.$("urls").value="";
      this.request(0,{indexed:true,retry});
    }catch(e){
      if(signal.aborted)return;
      if(spec.sample&&!retry&&e instanceof HttpRangeError)return this.openingSet(sampleIndex(),spec,{});
      this.abort();this.refresh();this.message(e.message,true);
    }
  }
  move(pose){
    if(!this.layers||this.opening)return;
    this.pose=pose;this.cursor=null;
    this.request(130);
  }
  request(delay=0,{indexed=false,retry=null}={}){
    this.abort();
    const controller=this.job=new AbortController();
    const start=indexed?-(retry?.bytes??0):this.total("received");
    this.message("Selecting blocks…");this.refresh();
    this.timer=setTimeout(()=>this.readView(controller,start,!!retry),delay);
  }
  async readView(controller,start,retried){
    const {layers,pose,spec,wasm,host}=this;
    const {signal}=controller;
    try{
      const progress=(key,done,total)=>{
        if(signal.aborted)return;
        const pct=total?" "+Math.round(done*100/total)+"%":"";
        this.message(names[key]+pct+"  /  "+bytes(this.total("received")-start));
      };
      const {kernel,doc:{site}}=host.scene;
      for(const preview of [true,false]){
        const result=await readWindow(layers,{wasm,kernel,site,spec,pose,preview,progress,signal});
        signal.throwIfAborted();
        this.read=this.total("received")-start;
        this.result=result;
        if(preview){
          this.refresh();
          await new Promise(resolve=>requestAnimationFrame(resolve));
          signal.throwIfAborted();
        }else{
          this.last=result;this.committedBytes=this.read;this.job=null;this.refresh();
          this.message(!result.available?"Outside coverage. Pan or fit the site.":
            !result.grid.heights&&result.grid.photo?"Open an elevation grid to drape imagery in 3D.":
            "Drag to pan · Scroll to zoom · Click to centre");
        }
      }
    }catch(e){
      if(signal.aborted)return;
      // A redeploy can replace the bundled files between two pans.
      // Reopen all three indexes once and repeat the same selection.
      // User sources always require an explicit reopen after a mismatch.
      if(spec.sample&&!retried&&e instanceof HttpRangeError){
        this.result=null;
        return this.openingSet(sampleIndex(),spec,{pose,bytes:this.total("received")-start});
      }
      this.abort();this.result=null;this.read=this.total("received")-start;
      this.refresh();this.message(e.message,true);
    }
  }
  draw(update=false){
    this.dirty||=update;
    if(this.raf||!this.map)return;
    this.raf=requestAnimationFrame(()=>{
      this.raf=0;
      const {pose,result,set}=this;
      const info=this.plot.paint(pose,result,this.show,this.cursor,this.dirty,this.level,this.device);
      this.dirty=false;
      if(!info)return;
      const {x,y,elevation,step}=info;
      set("x","X "+x.toFixed(2));set("y","Y "+y.toFixed(2));
      set("z","Z "+(elevation==null?"—":elevation.toFixed(2)));
      set("step",step&&this.show.contours?"Interval "+Number(step.toFixed(2))+" m":"Metres");
    });
  }
  refresh(){
    const {$,set,layers,pose,host,result:r,spec}=this;
    const preview=r?.pose===pose&&r.preview;
    const ready=!!layers&&!this.opening;
    const done=!!r&&!r.preview&&!this.job;
    for(const id of ["fit","in","out"])$(id).disabled=!ready;
    for(const el of this.buttons){
      const k=el.dataset.windowLayer;
      el.disabled=k!=="plan"&&!layers?.[k==="contours"?"terrain":k];
      el.setAttribute("aria-pressed",String(this.show[k]&&!el.disabled));
    }
    $("stop").hidden=!this.job;
    $("load").disabled=$("sample").disabled=this.opening;
    $("sources").disabled=this.opening;
    $("apply").disabled=!done||!(r.grid.heights||r.grid.cloud);
    $("analyze").disabled=!done||!r.grid.valid;
    $("export").disabled=$("save").disabled=!done||!r?.available;
    $("spot").disabled=!ready;
    const level=host.scene.doc.levels[this.level],current=host.scene.parts[this.level];
    set("level",this.device?level.name:count(current.devices.length)+" placements");
    let note="Choose a device below the plan to inspect its elevation.";
    if(this.device){
      const [x,y,z]=this.device.anchor,g=r?.grid,ground=g?heightOn(g,x,y):null;
      note=this.device.item.tag+"  ·  Mount "+z.toFixed(2)+" m from project zero."+
        (ground!=null?" Mount minus terrain "+(z-ground).toFixed(2)+" m.":" No terrain at this placement.");
    }
    set("pin",note);
    set("size",Number(pose.width.toFixed(1))+" × "+Number((pose.width*.8).toFixed(1))+" m");
    set("pass",this.opening?"Indexing":this.job?preview?"Preview":"Reading":r?"Ready":"Idle");
    set("credit",spec?(spec.sample?"USGS 3DEP · USDA NAIP · NAVD88":"Project zero "+spec.zero+" m")+
      (spec.epoch?" · Epoch "+spec.epoch:""):"");
    const rows=[],options=[],notes=[];
    for(const k of windowKinds){
      if(!layers?.[k])continue;
      const {file,meta,code}=layers[k],item=document.createElement("div");
      const s=r?.pose===pose?r.stats[k]:null;
      const source=k==="points"?count(meta.total)+" pts":count(meta.width)+" × "+count(meta.height);
      const title=lineNode("b",names[k]),desc=lineNode("span",source);
      const info=!s?"":r.output[k]?k==="points"?count(s.visible)+" shown":
        s.blocks+" tile"+(s.blocks===1?"":"s")+" · "+Number(s.factor.toFixed(2))+"×":"Out of area";
      const stat=lineNode("small",info);
      item.title=file.name+" · "+source+" · EPSG "+code+" · "+bytes(file.size);
      item.append(title,desc,lineNode("em","EPSG "+code),stat);
      rows.push(item);
      if(done&&r.output[k]){
        const label=names[k]+(k==="points"?" · LAS":" · GeoTIFF");
        options.push(new Option(label,k));
        if(s.capped)notes.push("Coarse LiDAR level "+s.level+". Zoom in for more detail.");
        if(s.sampled)notes.push("Sampled "+count(s.count)+" of "+count(s.eligible)+" eligible returns.");
      }
    }
    $("layers").replaceChildren(...rows);
    const prev=$("save").value;
    $("save").replaceChildren(...options);
    if(options.some(o=>o.value===prev))$("save").value=prev;
    const data=[["This view",bytes(this.read||0)],["Cached",bytes(this.total("resident"))],["Source size",bytes(this.total())]];
    $("metrics").replaceChildren(...data.map(([k,v])=>{
      const item=document.createElement("div");item.append(lineNode("dt",k),lineNode("dd",v));return item;
    }));
    if(done&&r.available&&!notes.length)notes.push("Crops include the enclosing source rectangle.");
    set("quality",notes.join(" "));$("quality").dataset.partial=String(!!(r?.stats.points?.sampled||r?.stats.points?.capped));
    this.draw(true);
  }
  save(){
    const k=this.$("save").value;
    if(this.job||!this.result?.output[k])return;
    try{
      const data=offlineLayer(this.result,k);
      download(basename(this.host.scene.doc)+"-window-"+k+(k==="points"?".las":".tif"),data);
    }catch(e){this.message(e.message,true);}
  }
  apply(){
    const {host,survey,result:r,spec,layers}=this;
    if(this.job||!r||r.preview||!(r.grid.heights||r.grid.cloud))return;
    const names={},codes={},notes={};
    for(const k of Object.keys(r.output)){
      if(k==="imagery"&&!r.grid.heights)continue;
      const s=r.stats[k];
      names[k]=layers[k].file.name;codes[k]=layers[k].code;
      notes[k]=(s.capped?" · Coarse level "+s.level:"")+(s.sampled?" · Sampled returns":"")+
        (s.factor>1?" · "+Number(s.factor.toFixed(2))+"× overview":"");
    }
    survey.ground.install(r.grid);
    survey.error=null;survey.zero=spec.zero;survey.names=names;survey.codes=codes;
    survey.spec={...spec,indexed:true,example:spec.sample,sample:false,notes};
    Object.assign(host.state,{pane:"survey",terrain:!!names.terrain,imagery:!!names.imagery&&this.show.imagery,
      points:!!names.points&&(this.show.points||!names.terrain),bare:false,contours:this.show.contours});
    host.$("dialog").close();
    if(host.scene.doc.active!==this.level)host.level(this.level);
    host.view("model");
    if(this.device&&host.state.active!==this.device.item.tag){
      host.choose(this.device.item.tag);
      host.state.pane="survey";host.sync();
    }
  }
}
