import {strata} from "../web_strata_studio/kernel.js";
import {clamp} from "../web_strata_studio/geometry.js";
import {timeline,chronological} from "./change.js";
import {dome} from "./dome.js";
import {replay} from "./replay.js";
import {satellite,snowAt,qualityMask} from "./satellite.js";
import {imageMap,photoMarks} from "./photo.js";
import {Software} from "./software.js";
import {Terrain} from "./terrain.js";
import {projection,reset} from "./view.js";
import {figure,at,label,signed,interval} from "./marks.js";
import {rail,tickAt} from "./rail.js";
import {building,comparePlans,selected,preloadPlans} from "./revisions.js";
import {Wire,drawWire} from "./wire.js";
import {siteMarks,place,selectLevel} from "./site.js";
import {exportMenu} from "./export.js";
import {imports} from "./local.js";
import {gestures} from "./gestures.js";

const $=id=>document.getElementById(id);
const all=sel=>Array.from(document.querySelectorAll(sel));
const query=new URLSearchParams(location.search);
const canvases=[$("model"),$("paper"),$("ink")];
const [model,paper,ink]=canvases;
const views=["wipe","change","single"];
const sources=[dome,satellite,building];
const s={a:0,b:1,view:"change",contours:true,notes:true,split:.46};
let local,restore,wire,comparisons;
let clock,kernel,gl,terrain,view,busy=true,request=0,timer=0,frame=0,controller;

function message(text="",dismiss=false){
  $("notice").hidden=!text;
  $("message").textContent=text;
  $("dismiss").hidden=!dismiss;
}
const fail=e=>message(e.message||"Unable to display this comparison.",!!s.data);
const pressed=(el,value)=>el.setAttribute("aria-pressed",String(value));

function paint(ratio=Math.min(devicePixelRatio,2),w=ink.clientWidth,h=ink.clientHeight){
  if(!s.data)return;
  if(!w||!h)return;
  for(const canvas of canvases){
    if(canvas.hidden)continue;
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  }
  view=projection(kernel,s.data,s.pose,w,h,ratio,s.explode);
  const ctx=ink.getContext("2d");
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,w,h);
  if(s.data.kind==="building"){
    if(wire)wire.draw(view,s);
    else{
      const c=paper.getContext("2d");c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h);
      drawWire(c,view,s);
    }
    if(s.notes)siteMarks(ctx,view,s);
  }else if(s.data.kind==="image"){
    const map=paper.getContext("2d");
    map.setTransform(ratio,0,0,ratio,0,0);
    map.clearRect(0,0,w,h);
    imageMap(map,view,s);
    if(s.notes)photoMarks(ctx,view,s);
  }else{
    terrain.draw(view,s);
    if(s.notes)figure(ctx,view,s);
  }
}
function render(){
  if(!frame&&!document.hidden)frame=requestAnimationFrame(()=>{frame=0;paint();});
}

let pendingURL=0,lastURL=-Infinity;
function link(){
  // Coalesce scrubs and held keys. Safari limits replaceState calls in a
  // rolling interval. Always read the current series at the trailing edge.
  clearTimeout(pendingURL);
  if(!s.data.local&&performance.now()-lastURL<360){
    pendingURL=setTimeout(link,365-(performance.now()-lastURL));
    return;
  }
  const url=new URL(location.href),p=url.searchParams;
  p.set("mode",s.mode);p.set("view",s.view);
  if(s.pose.plan&&s.data.kind!=="image")p.set("plan","1");else p.delete("plan");
  if(s.classification)p.set("band","snow");else p.delete("band");
  if(s.data.classified)p.set("mask",s.data.strict?"strict":"standard");else p.delete("mask");
  p.delete("tag");p.delete("floor");p.delete("separate");
  if(s.data.local){
    for(const key of ["a","b","x","y","limit","split"])p.delete(key);
  }else{
    p.set("a",s.data.frames[s.a].date);p.set("b",s.data.frames[s.b].date);
    if(s.data.kind==="building"){
      for(const key of ["x","y","limit"])p.delete(key);
      if(s.data.items[s.x])p.set("tag",s.data.items[s.x]);
      p.set("floor",s.y);
      if(s.explode)p.set("separate","1");
    }else{p.set("x",s.x);p.set("y",s.y);p.set("limit",s.threshold);}
    p.set("split",Math.round(s.split*100));
  }
  if(url.href!==location.href){
    try{history.replaceState(null,"",url);lastURL=performance.now();}
    catch(e){if(e.name!=="SecurityError")throw e;}
  }
}

function updateRail(){
  rail($("rail"),s);
  const {data,a,b,result}=s;
  if(data.kind==="building"){
    const {floor,device,status}=selected(s);
    $("floor").value=s.y;$("placement").value=device?data.items[s.x]:"";
    $("locate").hidden=!data.simulated||!device;
    $("locate").href=device&&data.simulated?"../web_blueprint_studio/?site=campus&view=plan&tag="+encodeURIComponent(device.tag):"../web_blueprint_studio/";
    $("readout").textContent=data.title+", "+floor.name+", "+(device?device.tag+" "+status+". ":"")+
      data.frames[a].date+" to "+data.frames[b].date+". "+result.added+" added, "+result.removed+" removed, "+result.revised+" revised placements.";
    return;
  }
  $("readout").textContent=data.title+", "+label(data.frames[a].date)+" to "+
    label(data.frames[b].date)+", "+interval(s)+". "+
    (s.classification?"Snow or ice class, "+snowAt(s)+".":Number.isFinite(result.diff[at(s)])?(data.kind==="image"?"RGB distance "+result.diff[at(s)].toFixed(1)+".":signed(result.diff[at(s)],data.decimals)+" metres."):"No paired measurements.")+
    " Common coverage "+(100*result.coverage).toFixed(1)+" percent.";
}

function divider(){
  $("divider").hidden=s.view!=="wipe";
  $("divider").style.left=(100*s.split)+"%";
  $("divider").setAttribute("aria-valuenow",Math.round(100*s.split));
}

function state(){
  const {a,b,data,pose}=s;
  for(const el of all("[data-view]"))pressed(el,el.dataset.view===s.view);
  for(const el of all("[data-mode]"))pressed(el,+el.dataset.mode===s.mode);
  for(const [id,current] of [["base",a],["end",b]]){
    const box=$(id);
    box.value=current;
    for(const option of box.options)option.disabled=id==="base"?+option.value>=b:+option.value<=a;
  }
  $("play").disabled=a+2>=data.frames.length;
  $("prev").disabled=b===a+1;
  $("next").disabled=b===data.frames.length-1;
  $("lines").checked=s.contours;
  $("notes").checked=s.notes;
  $("limit").value=s.threshold;
  $("band").hidden=$("explain").hidden=s.classification||data.kind==="building";
  $("band").querySelector("output").textContent=s.threshold+(data.kind==="image"?" RGB":" m");
  $("source").textContent=data.credit;
  document.querySelector(".hint").textContent=pose.plan?"Drag to pan　 /　 Select a point":"Drag to orbit　 /　 Shift to pan　 /　 Select a point";
  $("units").textContent=data.kind==="building"?data.levels.length+" levels  /  "+data.frames.length+" dates":data.n+" × "+data.n+"   /   EPSG "+data.epsg;
  if(data.classified){
    pressed($("plan"),s.classification);pressed($("orbit"),!s.classification);
  }else{
    pressed($("plan"),pose.plan);pressed($("orbit"),!pose.plan);
  }
  divider();link();updateRail();render();
}
function compare(data,a,b,threshold){
  if(data.kind==="building")return comparePlans(data,a,b);
  return comparisons.compare(data,a,b,threshold);
}
function measure(){
  s.result=compare(s.data,s.a,s.b,s.threshold);
  if(s.data.kind==="building"&&s.data.items[s.x])place(s,s.data.items[s.x],s.prior);
  state();
}

function index(which,value){
  const next=which==="a"?clamp(value,0,s.b-1):clamp(value,s.a+1,s.data.frames.length-1);
  if(next===s[which])return;
  s[which]=next;measure();
}

function play(on){
  clearInterval(timer);timer=0;
  if(on&&!document.hidden&&!busy&&!$("play").disabled){
    if(s.b===s.data.frames.length-1)index("b",s.a+1);
    timer=setInterval(()=>{
      index("b",s.b+1);
      if(s.b===s.data.frames.length-1)play(false);
    },Number($("speed").value));
  }
  pressed($("play"),!!timer);
  $("play").setAttribute("aria-label",timer?"Pause":"Play");
  $("play").title=(timer?"Pause":"Play")+" (Space)";
  $("play").querySelector("use").setAttribute("href",timer?"#icon-pause":"#icon-play");
}
const pause=()=>play(false);

function install(data,mode,initial,strict=!initial||query.get("mask")!=="standard"){
  data.frames=chronological(data.frames,clock);
  if(data.classified)data=qualityMask(data,strict);
  const {frames,start,mark,n}=data;
  $("floor").replaceChildren();$("placement").replaceChildren();
  $("locate").removeAttribute("href");
  const find=key=>initial?frames.findIndex(f=>f.date===query.get(key)):-1;
  const param=(key,def,max)=>{
    const v=Number(query.get(key));
    return initial&&query.has(key)&&Number.isInteger(v)&&v>=0&&v<=max?v:def;
  };
  let a=find("a"),b=find("b");
  if(a===-1)a=start[0];if(b===-1)b=start[1];
  if(a>=b)[a,b]=start;
  const limit=data.maxThreshold??100;
  const threshold=param("limit",data.threshold,limit);
  const pose=reset(data);
  if(initial&&query.get("plan")==="1")pose.plan=true;
  comparisons.reset();
  const result=compare(data,a,b,threshold);
  terrain.clear();wire?.clear();
  const image=data.kind==="image",site=data.kind==="building";
  chooseScreen(data.kind);
  s.classification=!!data.classified&&initial&&query.get("band")==="snow";
  $("projection").hidden=image&&!data.classified;
  $("orbit").textContent=image?"RGB":"3D";
  $("orbit").title=image?"Visible colour":"Oblique";
  $("plan").textContent=image?"Snow":"Plan";
  $("plan").title=image?"Snow and ice classes":"Plan";
  $("mask").hidden=!data.classified;
  $("strict").checked=!!data.strict;
  $("show-lines").hidden=image||site;
  $("building-controls").hidden=!site;
  all("[data-view]")[2].textContent=site?"Model":image?"Image":"Surface";
  Object.assign(s,{data,a,b,threshold,pose,mode,result,
    x:param("x",mark[0],n-1),y:param("y",mark[1],n-1),
    split:param("split",46,100)/100,
    view:initial&&views.includes(query.get("view"))?query.get("view"):data.view??"change"});
  for(const id of ["base","end"])
    $(id).replaceChildren(...frames.map((f,i)=>new Option(label(f.date),i)));
  $("limit").max=limit;
  $("arrows").textContent=site?"Step through placements and floors":"Move probe on the drawing";
  $("navigation").textContent=site?
    "Select a placement or a floor bar. Use Display to separate floors or find a tag. Drag to rotate, Shift-drag to pan and scroll to zoom.":
    (image?"Drag to pan. ":"Drag to rotate or Shift-drag to pan. ")+"Scroll or pinch to zoom. Select a position to follow it through time. Drag in the section to move east and west.";
  $("limit").step=data.thresholdStep??1;
  $("explain").textContent="In Change, colour the area above or below the band. The net volume always includes the whole measured change.";
  $("details").textContent="USGS Open-File Report 2008–1169. A 960 m crop in NAD83 / UTM 10N, heights in metres NAVD88. The September 2000 model has 10 m spacing. Later flights have 2 m spacing. Net volume integrates the difference in surveyed surfaces over their shared area.";
  $("related").href="../web_strata_studio/?mode=3";
  $("related").textContent="Crater rim in Strata ↗";
  if(image){
    $("explain").textContent="Compare the root mean square of three channel differences from 0 to 255. Colours can change with lighting and season.";
    $("related").href="../web_map_studio/?mode=6";
    $("related").textContent="Imagery in Map Atlas ↗";
    $("details").textContent="Contains modified Copernicus Sentinel data 2024. Seven 10 m visible composites with a fixed display curve. Snow compares the 20 m Sentinel scene class 11 (snow or ice). The two-date counts exclude missing, cloudy, cirrus, cloud shadow and defective samples. The default mask also omits terrain shadows and unclassified pixels. In Display, uncheck that option to include them. Hatching marks excluded pixels. The profile shows displayed luma. In Snow, the strips beneath it mark class 11 at A (blue) and B (orange). White ticks on the timeline mark dates with snow or ice at the probe.";
  }
  if(site){
    $("floor").replaceChildren(...data.levels.map((l,i)=>new Option(l.name,i)));
    $("placement").replaceChildren(new Option("Select…",""),...data.items.map(k=>new Option(data.originals.get(k).tag,k)));
    $("placement").disabled=!data.items.length;
    s.x=mark[0];s.y=mark[1];s.prior=false;
    if(initial){
      place(s,query.get("tag"));
      s.y=param("floor",s.y,data.levels.length-1);
    }
    s.explode=$("separate").checked=initial&&query.get("separate")==="1";
    $("details").textContent=(data.simulated?"Cascade 17 is a fictional research station. Its ten construction dates and all equipment are simulated. ":
      "Local Blueprint Studio snapshots in shared project metres. ")+
      "Change shows new linework in orange and removed linework in blue. Placement counts match tags across revisions. The timeline tracks "+(data.items.length?"placement counts.":"edge counts.");
    $("related").href=data.simulated?"../web_strata_studio/?mode=2&view=flow":"../web_blueprint_studio/";
    $("related").textContent=data.simulated?"System flow in Strata ↗":"Blueprint Studio ↗";
  }else if(data.local){
    $("related").href="../web_map_studio/?mode=6";
    $("related").textContent="Map Atlas ↗";
    $("details").textContent="Registered to the "+data.refDate+" grid in EPSG "+data.epsg+". "+
      (data.epoch===null?"No coordinate epoch supplied. ":"Coordinate epoch "+data.epoch+". ")+
      (image?"Nearest-neighbour RGB. Counts require two fully opaque samples.":
        "Heights in metres. Strict bilinear sampling preserves gaps. Only triangles with three measured pairs contribute to area and volume.")+
      " Choose + Local to adjust the window. Selecting a built-in series releases these files.";
  }
  state();
}

function setBusy(value){
  busy=value;
  $("stage").setAttribute("aria-busy",String(busy));
  for(const group of all(".tools,.time,.actions,#stage"))group.inert=busy;
  $("places").inert=busy&&!s.data;
}

function openLocal(){
  ++request;controller?.abort();pause();setBusy(false);
  message();local.show();
}

async function load(mode,initial=false){
  const generation=++request;
  controller?.abort();controller=new AbortController();
  pause();setBusy(true);
  message("Reading survey dates…");
  try{
    const data=await sources[mode](controller.signal);
    if(generation!==request)return;
    install(data,mode,initial);local?.forget();restore=null;message();
  }catch(e){
    if(generation===request)throw e;
  }finally{
    if(generation===request&&s.data)setBusy(false);
  }
}

function bind(){
  $("dismiss").onclick=()=>message();
  local=imports({clock,commit(data){
    if(!s.data.local)restore={data:s.data,mode:s.mode};
    install(data,3,false);message();
  },clear(){
    if(restore){install(restore.data,restore.mode,false,!!restore.data.strict);restore=null;}
  }});
  for(const el of all("[data-mode]"))el.onclick=()=>+el.dataset.mode===3?openLocal():load(+el.dataset.mode).catch(fail);
  for(const el of all("[data-view]"))el.onclick=()=>{s.view=el.dataset.view;state();};
  const setProjection=value=>{
    if(s.data.classified)s.classification=value;
    else s.pose.plan=value;
    state();
  };
  $("orbit").onclick=()=>setProjection(false);
  $("plan").onclick=()=>setProjection(true);
  $("fit").onclick=()=>{s.pose=reset(s.data,s.pose.plan);state();};
  $("prev").onclick=()=>{pause();index("b",s.b-1);};
  $("next").onclick=()=>{pause();index("b",s.b+1);};
  $("base").onchange=()=>{pause();index("a",+$("base").value);};
  $("end").onchange=()=>{pause();index("b",+$("end").value);};
  $("play").onclick=()=>play(!timer);
  const output=exportMenu(s,paint);
  $("export").onclick=()=>{pause();output();};
  $("settings").onclick=()=>{pause();$("display").showModal();};
  $("info").onclick=()=>{
    pause();
    const {data,a,b}=s,panel=$("records");
    const link=(name,href)=>{
      const el=document.createElement("a");
      el.textContent=name+" ↗";el.href=href;el.target="_blank";el.rel="noopener noreferrer";
      panel.append(el);
    };
    panel.replaceChildren();
    if(data.reference)link("USGS survey report",data.reference);
    for(const [letter,f] of [["A",data.frames[a]],["B",data.frames[b]]]){
      const record=f.sceneId?"https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/"+encodeURIComponent(f.sceneId):f.source;
      if(record)link(letter+" · "+f.date,record);
    }
    panel.hidden=!panel.childElementCount;
    $("about").showModal();
  };
  $("strict").onchange=()=>{
    s.data=qualityMask(s.data,$("strict").checked);
    measure();
  };
  $("separate").onchange=()=>{s.explode=$("separate").checked;state();};
  $("floor").onchange=()=>{selectLevel(s,+$("floor").value);state();};
  $("placement").onchange=()=>{if($("placement").value)place(s,$("placement").value);else s.x=-1;state();};
  $("lines").onchange=()=>{s.contours=$("lines").checked;render();};
  $("notes").onchange=()=>{s.notes=$("notes").checked;render();};
  $("limit").oninput=()=>{s.threshold=+$("limit").value;measure();};
  const rail=$("rail");
  let anchor;
  function scrub(e){index(anchor,tickAt(rail,e,s.data.frames.length));}
  rail.onpointerdown=e=>{
    pause();rail.setPointerCapture(e.pointerId);
    const i=tickAt(rail,e,s.data.frames.length);
    anchor=e.shiftKey||i<=s.a?"a":"b";scrub(e);
  };
  rail.onpointermove=e=>{if(rail.hasPointerCapture(e.pointerId))scrub(e);};
  rail.onkeydown=e=>{
    const target={ArrowLeft:s.b-1,ArrowRight:s.b+1,Home:s.a+1,End:s.data.frames.length-1}[e.key];
    if(target!==undefined){e.preventDefault();pause();index("b",target);}
  };
  gestures({s,kernel,ink,divider:$("divider"),view:()=>view,
    paint:render,inspect:()=>{pause();updateRail();render();},split:()=>{divider();render();},save:link});
  window.onkeydown=e=>{
    if(busy||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||document.querySelector("dialog[open]")||e.target.closest("select,input"))return;
    if(e.key===" "&&e.target.closest("a,button"))return;
    const key=e.key.toLowerCase();
    const id=({" ":"play","[":"prev","]":"next","?":"info",f:"fit",e:"export",d:"settings"})[key];
    if(id){e.preventDefault();$(id).click();}
    if(key==="h"){s.notes=!s.notes;state();}
    if(/^[123]$/.test(key))all("[data-view]")[+key-1].click();
  };
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();else render();});
  new ResizeObserver(()=>{render();updateRail();}).observe($("stage"));
}

function chooseScreen(kind){
  if(kind==="building"&&gl&&!wire){
    try{wire=new Wire(gl);}catch{wire=null;}
  }
  model.hidden=kind==="image"||(kind==="building"?!wire:!gl);
  paper.hidden=!model.hidden;
  // Release the backing store of the previous series, including local work.
  const hidden=model.hidden?model:paper;
  if(hidden.width!==1||hidden.height!==1)hidden.width=hidden.height=1;
}

function renderer(accelerated){
  gl=null;wire=null;
  if(accelerated&&query.get("renderer")!=="canvas"){
    try{
      gl=model.getContext("webgl2",{alpha:true,antialias:true});
      if(gl)terrain=new Terrain(gl);
    }catch{gl=null;}
  }
  if(!gl)terrain=new Software(paper);
  if(s.data){chooseScreen(s.data.kind);render();}
}

function expose(){
  function snapshot(){
    const {mode,data,a,b,view,result,x,y,split,classification,threshold}=s;
    const building=data.kind==="building";
    const probe=building?selected(s):null;
    return {ready:!busy,mode,scene:data.id,kind:data.kind,view,
      a,b,earlier:data.frames[a].date,later:data.frames[b].date,dates:data.frames.length,
      renderer:model.hidden?"canvas":"webgl2",running:!!timer,
      split,classification,strict:!!data.strict,threshold,camera:{...s.pose},notes:s.notes,
      ...(building?{floor:y,separate:s.explode,places:data.frames[b].items.size,
        added:result.added,removed:result.removed,revised:result.revised,
        tag:probe.device?.tag,status:probe.status}:
        {x,y,coverage:result.coverage,net:result.net,changed:result.changed,
          snow:result.snow&&{...result.snow,probe:snowAt(s)},value:Number.isFinite(result.diff[at(s)])?result.diff[at(s)]:null})};
  }
  function click(id){
    const el=$(id)??document.querySelector(id);
    if(!el||el.disabled||el.closest("[hidden],[inert]"))return {ok:false};
    el.click();
    return {ok:true};
  }
  window.__bloodmagic={
    snapshot,click,navigate(n){return click('[data-mode="'+Number(n)+'"]');},
    assertState(name,value){
      const actual=snapshot()[name];
      return {ok:actual===value,actual,expected:value};
    },
    mcpTools:()=>({app:"history_studio",tools:["snapshot","click","navigate","assertState"]})
  };
}

async function start(){
  [kernel,clock]=await Promise.all([strata(),timeline(),StudioUI.loadFonts(),preloadPlans().catch(()=>null)]);
  comparisons=replay(clock);
  renderer(true);
  model.addEventListener("webglcontextlost",e=>{
    e.preventDefault();pause();renderer(false);
  });
  model.addEventListener("webglcontextrestored",()=>renderer(true));
  const mode=StudioUI.initialMode(4),source=mode<sources.length?mode:0;
  try{await load(source,true);}
  catch(e){
    // Leave the other sources and file picker usable when a sample is unavailable.
    await load(source===2?0:2);
    fail(e);
  }
  bind();paint();expose();document.body.dataset.ready="1";
  if(mode===3)openLocal();
}
setBusy(true);
start().catch(e=>{
  fail(e);
  $("retry").hidden=false;
  $("retry").onclick=()=>location.reload();
});
