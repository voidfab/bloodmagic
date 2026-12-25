import {Chart,context,number,download} from "./atlas.js";
import {address,arc,locationInput} from "./spherical.js";
import {Camera,TilePool,openArchive,archiveURL,sources} from "./tile-source.js";
import {searchIndex} from "./walk.js";
import {startPlan,PlanControls} from "./plan-controls.js";
import {takePlacement} from "./placement-link.js";
import {sheet} from "./sheet-panel.js";
import {Inspector} from "./tile-inspector.js";
import {coords,drawBase,drawPlan,gridTiles,hitFeature,markPin,scaleBar} from "./sheet-paint.js";

const themes=["graphite","carbon","paper"],layerNames=["roads","places","paths","buildings","limits","grid","relief"];
const clean=s=>String(s??"").replace(/<[^>]*>/g,"").trim().slice(0,260);

class MapSheet extends Chart{
  constructor(wasm,id,source){
    const tile=id==="tiles";
    super(wasm,sheet(id,tile));
    this.root.classList.add("map-sheet");
    this.theme="graphite";this.initial=source;this.tool="inspect";
    this.documents=new Map();this.focus=-1;
    if(tile)this.inspector=new Inspector(this);
    else this.editor=new PlanControls(this);
    const el=this.el;
    el.source.onchange=()=>this.open(el.source.value);
    el.open.onclick=()=>{
      this.text("error","");el.replace.hidden=!this.documents.has("local");el.dialog.showModal();
    };
    el.dialog.onclose=()=>this.request?.abort();
    el.file.onclick=()=>el.archive.click();
    el.archive.onchange=()=>{
      const file=el.archive.files[0];el.archive.value="";
      if(file)this.open("local",file);
    };
    el.online.onsubmit=e=>{
      e.preventDefault();
      try{this.open("local",archiveURL(el.url.value));}catch(err){this.text("error",err.message);}
    };
    el.dismiss.onclick=()=>this.unpin();
    el.retry.onclick=()=>{this.pool.retry();this.baseDirty=true;this.invalidate();};
    for(const k of themes)el[k].onclick=()=>{
      this.theme=k;for(const t of themes)this.select(t,k===t);
      this.baseDirty=true;this.invalidate();
    };
    this.select("graphite",true);
    for(const k of layerNames)el[k].onchange=()=>{
      if(k==="grid")el.rasterGrid.checked=el.grid.checked;
      this.baseDirty=true;this.invalidate();
    };
    el.rasterGrid.checked=el.grid.checked;
    el.rasterGrid.onchange=()=>{el.grid.checked=el.rasterGrid.checked;this.invalidate();};
    el.query.oninput=()=>this.suggestions();
    el.query.onfocus=()=>this.suggestions();
    el.find.onfocusout=e=>{if(!el.find.contains(e.relatedTarget))el.results.hidden=true;};
    el.find.onsubmit=e=>{e.preventDefault();this.search();};
    el.query.onkeydown=e=>{
      if(e.key==="Escape")el.results.hidden=true;
      if(e.key==="ArrowDown"&&!el.results.hidden){e.preventDefault();el.results.firstElementChild?.focus();}
    };
    el.results.onkeydown=e=>{
      if(e.key==="Escape"){el.query.focus();el.results.hidden=true;}
      if(e.key==="ArrowDown"){e.preventDefault();e.target.nextElementSibling?.focus();}
      if(e.key==="ArrowUp"){e.preventDefault();(e.target.previousElementSibling||el.query).focus();}
    };
    for(const t of ["dragover","drop"])this.root.addEventListener(t,e=>{
      e.preventDefault();
      if(t==="drop"&&this.ready&&e.dataTransfer.files.length===1){
        const f=e.dataTransfer.files[0];
        if(this.editor&&/\.((geo)?json)$/i.test(f.name)){
          el.geojson.files=e.dataTransfer.files;el.geojson.onchange();
        }else if(this.documents.has("local"))el.open.click();
        else this.open("local",f);
      }
    });
  }

  async load(){
    const transfer=this.transfer;
    this.transfer=null;
    const incoming=this.editor&&takePlacement();
    if(transfer)await this.open(transfer.source,null,transfer);
    else if(incoming){
      const data=await incoming;
      try{
        if(!data)throw Error("The drawing tab did not respond. Import its GeoJSON file.");
        const {feature,archive}=data;
        if(archive)await this.open(archive instanceof File?"local":"seattle",archive);
        else {
          const response=await fetch(sources.world[1]+"?placement=1",{credentials:"omit"});
          if(response.status!==200)throw Error("World reference unavailable. Import the plan with a local map.");
          await this.open("world",await response.blob());
        }
        await this.editor.readPlan(feature,true);
      }catch(e){
        if(!this.archive)await this.open(this.initial);
        this.feedback(e.message);
      }
    }else await this.open(this.initial);
    if(this.transfer)this.accept(this.transfer);
  }
  accept(t){
    if(!this.ready&&(!this.archive||this.request)){this.transfer=t;return;}
    this.transfer=null;this.open(t.source,null,t);
  }
  async open(source,input=null,transfer=null){
    this.request?.abort();
    const controller=new AbortController(),el=this.el;
    this.request=controller;
    const busy=on=>{el.source.disabled=el.file.disabled=el.url.disabled=on;};
    busy(true);this.feedback("");this.text("error","Reading archive…");
    if(!el.dialog.open)this.message("Reading archive…");
    try{
      let doc=this.documents.get(source);
      if(input||!doc||(transfer&&doc.archive!==transfer.archive)){
        const archive=transfer?.archive||await openArchive(input||sources[source][1],controller.signal);
        controller.signal.throwIfAborted();
        archive.index=archive.index||searchIndex(archive.meta);
        if(source==="world"&&!archive.relief){
          try{
            const r=await fetch("data/globe/relief.jpg",{signal:controller.signal});
            if(r.ok)archive.relief=await createImageBitmap(await r.blob());
          }catch{controller.signal.throwIfAborted();}
        }
        const plan=this.editor?startPlan(this,source,archive):null;
        doc={archive,plan,cam:new Camera(archive.h),fresh:true};
        this.documents.set(source,doc);
      }
      controller.signal.throwIfAborted();
      this.pool?.close();
      this.source=source;this.archive=doc.archive;this.plan=doc.plan;this.cam=doc.cam;
      this.pool=new TilePool(doc.archive,()=>{this.baseDirty=true;this.invalidate();});
      if(source==="local"&&![...el.source.options].some(o=>o.value==="local"))el.source.add(new Option("Local / custom","local"));
      el.source.value=source;el.query.value="";el.results.hidden=true;if(el.editName)el.editName.hidden=true;
      const {meta,wasm}=this.archive;
      el.query.placeholder=this.archive.index.length?"Place or lat, lon":"Latitude, longitude";
      el.vectorTools.hidden=!wasm;el.rasterTools.hidden=!!wasm;
      const available=Array.isArray(meta.vector_layers)?meta.vector_layers.map(l=>String(l?.id||"").toLowerCase()).join(" "):"";
      const show=(id,on)=>{el[id].closest("label").hidden=!on;};
      show("relief",!!this.archive.relief);
      show("buildings",!available||available.includes("building"));
      show("roads",!available||/road|transport|street|highway/.test(available));
      show("paths",!el.roads.closest("label").hidden&&source!=="sound");
      show("limits",!available||/boundary|admin/.test(available));
      this.credit=this.archive.relief?"Natural Earth · NOAA ETOPO 2022":clean(meta.attribution)||"User-supplied PMTiles";
      const osm=/OpenStreetMap/i.test(this.credit);
      el.osm.hidden=!osm;this.text("credit",osm?"":this.credit);
      this.text("heading",clean(meta.name)||"Custom archive");
      this.cam.resize(this.canvas.clientWidth||900,this.canvas.clientHeight||680);
      if(doc.fresh){this.fit();doc.fresh=false;}
      this.unpin();this.editor?.changed();this.feedback("");
      if(transfer){
        this.cam.set(transfer.pos,transfer.zoom);
        this.pin={pos:transfer.pos};
      }
      this.baseDirty=true;this.invalidate();
      if(el.dialog.open)el.dialog.close();
    }catch(e){
      if(controller.signal.aborted)return;
      if(!this.archive)throw e;
      el.source.value=this.source;
      if(el.dialog.open)this.text("error",e.message);
      else this.feedback(e.message);
    }finally{
      if(controller===this.request){
        this.request=null;busy(false);this.message("");
      }
    }
  }
  feedback(message){
    this.text("status",message);this.el.status.hidden=!message;
  }
  unpin(){this.pin=null;this.el.card.hidden=true;this.invalidate();}
  pinAt(pos,label,kind){
    if(!this.cam.contains(pos)){this.feedback("This position is outside the archive.");return;}
    this.feedback("");
    this.pin={pos,name:label||""};
    this.text("location",coords(pos));this.text("feature",label||"Map position");
    this.text("kind",kind||address(...pos,this.cam.z)?.key||"");
    this.el.use.hidden=!this.plan?.current;this.el.card.hidden=false;this.invalidate();
  }
  match(){
    const q=this.el.query.value.trim().toLowerCase();
    if(!q||!this.archive)return [];
    return this.archive.index.filter(row=>row[0].toLowerCase().includes(q))
      .sort((a,b)=>Number(b[0].toLowerCase().startsWith(q))-Number(a[0].toLowerCase().startsWith(q))||a[0].length-b[0].length)
      .slice(0,6);
  }
  suggestions(){
    const results=this.el.results;results.replaceChildren();
    for(const row of this.match()){
      const button=document.createElement("button"),type=document.createElement("span");
      button.type="button";button.textContent=row[0];type.textContent=row[1];
      button.append(type);button.onpointerdown=e=>e.preventDefault();
      button.onclick=()=>this.search(row);results.append(button);
    }
    results.hidden=!results.children.length;
  }
  search(row){
    const q=this.el.query.value;
    const p=locationInput(q);
    const hit=row||(!p&&this.match()[0]),pos=hit?hit.slice(2,4):p;
    this.el.results.hidden=true;
    if(!pos)return this.feedback("No match. Try latitude, longitude or a place within this archive.");
    if(!this.cam.contains(pos))return this.feedback("Outside the archive. Open a source covering that area.");
    if(hit)this.el.query.value=hit[0];
    this.cam.set(pos,Math.max(this.cam.zoom,this.archive.h.maxZoom+.7));
    this.pinAt(pos,hit?.[0],hit?.[1]);this.canvas.focus({preventScroll:true});
  }
  fit(){
    const {h}=this.archive;
    const small=this.cam.w<600;
    const adjust=Math.min(0,Math.log2(this.cam.w/965),Math.log2(this.cam.h/847));
    if(this.source==="world"){
      if(this.editor)this.cam.maxZoom=23;
      this.cam.set([-102,39],small?3.35:4.9);
    }else if(this.source==="seattle"){
      const base=this.inspector?[-122.3413,47.611]:[-122.3443,47.6138];
      this.cam.set(base,(this.inspector?15.25:15.59)+Math.max(-1.52,adjust));
    }else if(this.source==="sound")this.cam.set([-122.425,47.609],small?10.07:10.67+Math.max(-.51,adjust));
    else if(["visible","bands","relief"].includes(this.source)){
      const b=this.cam.bounds;
      const z=Math.log2(Math.max(this.cam.w/(b[2]-b[0]),this.cam.h/(b[3]-b[1]))/256);
      this.cam.set([(h.bounds[2]+h.bounds[0])/2,(h.bounds[1]+h.bounds[3])/2],z+.06);
    }else this.cam.set(h.center,h.center[2]+.45);
    this.unpin();this.feedback("");this.invalidate();
  }
  coverage(){
    const [w,s,e,n]=this.archive.h.bounds;
    this.cam.fit([[w,s],[e,n]],24);this.unpin();this.invalidate();
  }
  interrupt(){this.editor?.play.pause();}
  reset(){
    this.interrupt();this.editor?.play.set(0);
    this.fit();this.editor?.tool("inspect");
  }
  segment(a,b){return arc(this.wasm,a,b)?.metres||0;}
  zoom(factor,x,y){
    this.cam.magnify(factor,x,y);
    if(this.inspector)this.unpin();
    this.invalidate();
  }
  start(x,y,e){
    if(!this.editor||!this.plan.current||e.shiftKey)return;
    const at=this.editor.nearest(x,y,e.pointerType==="touch"?19:12);
    this.dragging=at>=0?{at,pixel:[x,y]}:null;
  }
  drag(dx,dy,pos,e,pinch){
    if(pinch)this.dragging=null;
    if(this.dragging){
      this.dragging.pixel=pos;this.dragging.moved=true;
    }else{
      this.cam.pan(dx,dy);if(this.inspector)this.unpin();
    }
    this.invalidate();
  }
  end(moved,e){
    const change=this.dragging;
    this.dragging=null;
    if(change?.moved&&moved&&e.type==="pointerup"){
      const {pixel,at}=change,pos=this.cam.coordinate(...pixel);
      if(!this.cam.contains(pos)){this.feedback("Outside the archive");this.invalidate();return;}
      this.editor.apply(()=>this.plan.put(pos,"",at,true),at);
    }
    this.invalidate();
  }
  pick(x,y,e){
    const pos=this.cam.coordinate(x,y);
    if(!this.cam.contains(pos))return this.feedback("Outside the archive. Select a covered point or reset the view.");
    if(this.dragging){
      this.focus=this.dragging.at;this.editor.pointList();this.unpin();return;
    }
    if(this.tool==="edit")return this.editor.append(pos,"",e.shiftKey);
    const t=address(...pos,this.cam.z);
    if(!t)return;
    const f=hitFeature(this.pool,this.cam,t,x,y);
    const name=f?.name||f?.kind||f?.layer;
    const detail=f?[f.layer,f.kind,f.props.ref].filter((s,i,a)=>s&&a.indexOf(s)===i).join(" · "):null;
    this.pinAt(pos,name,detail);
  }
  key(e){
    const dir={ArrowLeft:[80,0],ArrowRight:[-80,0],ArrowUp:[0,80],ArrowDown:[0,-80]}[e.key];
    if(dir)this.drag(...dir);
    else if(e.key==="Escape"){this.unpin();this.editor?.tool("inspect");}
    else if(e.key==="Delete"&&this.focus>=0)this.editor?.apply(()=>this.plan.erase(this.focus));
    else if(e.key==="Backspace"&&this.editor)this.el.undo.click();
    else return false;
    return true;
  }
  draw(){
    const {c,w,h}=context(this.canvas),cam=this.cam,el=this.el;
    cam.resize(w,h);
    const tiles=cam.visible(),pool=this.pool;
    pool.request(tiles);
    const key=[w,h,cam.x,cam.y,cam.zoom,this.canvas.width].join("/");
    if(this.baseDirty||key!==this.keyBase){
      this.baseDirty=false;this.keyBase=key;
      const ctx=context(el.base),view={theme:this.theme,zoom:cam.zoom,ocean:this.archive.meta.bm_ocean===true};
      for(const name of layerNames)view[name]=el[name].checked;
      view.obstacles=[{x:100,y:40,a:110,b:44},{x:w-80,y:30,a:80,b:24},{x:w-100,y:h-21,a:110,b:20}];
      view.relief=view.relief&&tiles.length?this.archive.relief:null;
      view.hiddenNames=new Set();
      for(const s of this.plan?.items||[])s.points.forEach((p,i)=>{
        if(!s.labels[i]&&s.points.length>24)return;
        const [x,y]=cam.screen(p);
        if(x<-150||x>w+150||y<-60||y>h+60)return;
        view.obstacles.push({x,y,a:15,b:15});
        if(s.labels[i]){
          view.hiddenNames.add(s.labels[i]);
          view.obstacles.push({x,y:y-28,a:s.labels[i].length*3.4+9,b:11});
        }
      });
      drawBase(ctx.c,w,h,cam,tiles,pool,view);
      const rows=tiles.map(t=>pool.cache.get(t.key)),bad=rows.filter(r=>r?.error);
      const count=rows.filter(Boolean).length,missing=rows.filter(r=>r?.missing).length;
      this.pending=tiles.length-count;this.errors=bad.length;this.displayed=count-missing-bad.length;
      this.text("progress",tiles.length===0?"Reference grid · zoom out for tiles":number(this.displayed)+" / "+number(tiles.length)+" tiles"+(missing?" · "+missing+" empty":"")+" · "+number(pool.used/1048576,1)+" MiB cached");
      el.retry.hidden=el.warning.hidden=!bad.length;
      if(bad.length)this.text("warning",bad[0].error);
    }
    const target=this.inspector?.target||(this.pin?address(...this.pin.pos,cam.z):null);
    if(el.grid.checked)gridTiles(c,cam,tiles,target);
    drawPlan(c,cam,this.plan,this.dragging,this.focus,this.tool);
    if(!this.dragging?.moved)this.editor?.play.draw(c,cam);
    if(this.pin)markPin(c,cam,this.pin.pos);
    scaleBar(c,cam,w,h);
    this.inspector?.sync();
    this.text("readout","Z "+number(cam.zoom,2)+"  /  "+coords(cam.center));
  }
  files(){
    const src=sources[this.source];
    const list=[["Map image","PNG",()=>this.image(this.id,this.credit),!!this.pending||!!this.errors],
      ...(this.inspector?this.inspector.files():this.editor.files())];
    if(src)list.push(["Offline archive","PMTiles",async()=>{
      // Some browsers reuse a cached prefix from the index and tile reads
      // for a subsequent whole-file GET. Keep the download cache key separate.
      const size=this.archive.pm.source.size;
      const r=await fetch(src[1]+"?download=1",{cache:"no-store"});
      if(r.status!==200)throw Error("Archive unavailable");
      const blob=await r.blob();
      if(blob.size!==size)throw Error("Incomplete archive. Reload the map and try again.");
      download(src[1].split("/").pop(),blob);
    }]);
    return list;
  }
  snapshot(){
    const cam=this.cam,plan=this.plan,stats=plan?.stats;
    return {view:this.id,ready:this.ready,source:this.source,zoom:cam?.zoom,center:cam?.center,style:this.theme,
      tile:cam&&(this.inspector?.target?.key??address(...(this.pin?.pos||cam.center),cam.z)?.key),
      tiles:this.displayed,pending:this.pending,errors:this.errors,pin:this.pin?.pos,tool:this.tool,
      trace:this.editor?.play.fraction,plan:plan&&{count:plan.items.length,kind:plan.current?.kind,basis:plan.stats?.basis,points:plan.current?.points,
        metres:stats?.metres,area:stats?.area,vertices:stats?.path.length,network:plan.network?.n}};
  }
}

export class Streets extends MapSheet{constructor(wasm){super(wasm,"streets","seattle");}}
export class Region extends MapSheet{constructor(wasm){super(wasm,"region","sound");}}
export class TileInspector extends MapSheet{constructor(wasm){super(wasm,"tiles","seattle");}}
