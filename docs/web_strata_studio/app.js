import {strata} from "./kernel.js";
import {Stage} from "./stage.js";
import {input} from "./input.js";
import {localTerrain} from "./field.js";
import {campus} from "./station.js";
import {meridian} from "./meridian.js";
import {ridge} from "./ridge.js";
import {inks,home,tween} from "./plate.js";
import {clamp,tau} from "./geometry.js";

const $=id=>document.getElementById(id);
const places=[["Blackpine",ridge],["Meridian",meridian],["Station",campus],
  ["Crater rim",async(k,signal)=>(await import("./crater.js")).crater(k,signal)],
  ["Relay",async(k,signal)=>(await import("./relay.js")).relay(k,signal)]];
const views=[...document.querySelectorAll("[data-view]")];
const dialog=document.querySelector("dialog");
const query=new URLSearchParams(location.search);
const steps=[24,32,48,64,96,128,160,192];
const openField=StudioUI.initialMode(places.length+1)===places.length;
let mode=StudioUI.initialMode(places.length);
let view=views.find(b=>(mode===2||b.dataset.view!=="flow")&&b.dataset.view===query.get("view"))?.dataset.view??(mode===2?"layers":"relief");
let stage,animation,turning=false,frame=0,previous=0;

function message(s="",dismissible=false){
  $("note").textContent=s;
  $("message").hidden=!s;
  $("dismiss").hidden=!dismissible;
}
function fail(e){
  message(e.message||"This plate could not be displayed.",!!stage?.scene);
}
function orientControls(){
  const screen=!!stage.scene.z&&view==="matrix";
  $("camera").classList.toggle("screen",screen);
  $("screen-controls").hidden=!screen;
  $("spectrum").setAttribute("aria-pressed",stage.spectral);
  $("turn").hidden=screen;
  const flat=screen||stage.scene.earth&&view==="plan";
  $("turn").disabled=StudioUI.reduced||flat;
  $("turn").title=StudioUI.reduced?"Orbit paused for reduced motion":flat?"The atlas is flat":"Orbit (Space)";
  $("ink").setAttribute("aria-label",view==="flow"?
    "Equipment flow. Choose a strand or step with the arrow keys. Press Enter for its plan.":
    stage.scene.earth?"Routes. Use left and right for destination, up and down for origin.":
    stage.scene.floors?"Station. Use left and right to select a device and up and down to change levels.":
    "Surface. Drag to orbit. Click or use the arrow keys to move the probe.");
}

function readout(){
  const {scene,probe}=stage;
  $("source").hidden=!scene.floors&&!scene.origin;
  if(scene.earth){
    const path=new URL(location.href);
    path.searchParams.set("from",probe.from.name);
    path.searchParams.set("to",probe.to.name);
    if(path.href!==location.href)history.replaceState(null,"",path);
    $("source").hidden=false;
    $("source").href="../web_map_studio/?mode=3";
    $("source").textContent="Open Earth in Map Atlas ↗";
    $("readout").textContent=probe.from.name+" to "+probe.to.name+", "+
      Math.round(probe.active.metres/1000)+" km. Bearing "+(Math.round(probe.active.bearing)%360)+
      " degrees. Approximate elevation at profile cursor "+Math.round(probe.samples[probe.index])+" m.";
    return;
  }
  if(scene.floors){
    const url=new URL("../web_blueprint_studio/",location.href);
    url.searchParams.set("site","campus");
    url.searchParams.set("view","plan");
    url.searchParams.set("tag",probe.tag);
    $("source").href=$("open").href=url.href;
    $("source").textContent="Inspect "+probe.tag+" in Blueprint Studio ↗";
    const path=new URL(location.href);
    path.searchParams.set("tag",probe.tag);
    if(path.href!==location.href)history.replaceState(null,"",path);
    const band=scene.flow.bands.find(b=>b.items.includes(probe));
    const group=scene.flow.groups[band.col];
    const count=view==="flow"?" "+band.items.length+" of "+group.count+" "+group.label.toLowerCase()+" placements on this level.":"";
    $("readout").textContent=scene.title+", "+scene.floors[probe.floor].name+", "+probe.name+" "+probe.tag+", mount "+probe.mount+" m."+count;
    return;
  }
  if(scene.local){
    $("source").hidden=true;
  }else if(scene.origin){
    $("source").href="../web_map_studio/?mode=5";
    $("source").textContent="Inspect the USGS returns in Map Atlas ↗";
  }
  $("readout").textContent=scene.title+", "+view+". "+(scene.valueLabel||"Ground")+" "+
    (scene.span*probe.z+(scene.zero??0)).toFixed(1)+" m at "+(scene.span*probe.u).toFixed(1)+" m east and "+
    (scene.span*probe.v).toFixed(1)+" m south.";
}

function state(){
  $("camera").hidden=view==="flow";
  $("browse").hidden=view!=="flow";
  document.body.dataset.view=view;
  orientControls();
  for(const b of $("places").children){
    const active=+b.dataset.mode===mode;
    b.classList.toggle("active",active);
    b.setAttribute("aria-pressed",active);
  }
  for(const b of views)b.setAttribute("aria-pressed",b.dataset.view===view);
  for(const b of $("colors").children)b.setAttribute("aria-pressed",b.dataset.key===stage.palette);
  $("labels").setAttribute("aria-pressed",stage.labels);
  const url=new URL(location.href);
  url.searchParams.set("mode",mode);
  if(!stage.scene.floors)url.searchParams.delete("tag");
  if(!stage.scene.earth){url.searchParams.delete("from");url.searchParams.delete("to");}
  url.searchParams.set("view",view);
  url.searchParams.set("ink",stage.palette);
  if(stage.spectral)url.searchParams.set("screen","spectrum");else url.searchParams.delete("screen");
  if(stage.cells!==96)url.searchParams.set("cells",stage.cells);else url.searchParams.delete("cells");
  if(!stage.labels)url.searchParams.set("labels","0");else url.searchParams.delete("labels");
  if(url.href!==location.href)history.replaceState(null,"",url);
  readout();
}

function orbit(on){
  turning=on&&!StudioUI.reduced&&view!=="flow"&&!$("turn").disabled;
  $("turn").setAttribute("aria-pressed",turning);
  $("turn").querySelector("use").setAttribute("href",turning?"#stop":"#orbit");
  if(stage.scene)paint();
}
function pause(finish=true){
  if(animation&&finish){
    stage.pose=animation.to;
    stage.paint();
  }
  animation=null;
  if(turning)orbit(false);
}
function paint(){
  if(!frame&&!document.hidden&&!stage.lost)frame=requestAnimationFrame(tick);
}
function tick(now){
  frame=0;
  if(animation){
    const t=clamp((now-animation.start)/animation.ms);
    stage.pose=tween(animation.from,animation.to,t*t*(3-2*t));
    if(t>=1)animation=null;
  }
  if(turning&&!animation)stage.pose.yaw+=clamp(now-previous,0,48)*.00023;
  previous=now;
  stage.paint(true,undefined,!!(animation||turning||stage.dragging));
  $("zoom").textContent=Math.round(stage.pose.mag*100)+"%";
  if(animation||turning)paint();
}
function framePlate(next=view){
  pause(false);
  const ms=next===view?320:690;
  view=next;
  const to=home(stage.scene,view,stage.probe),from={...stage.pose};
  from.yaw+=tau*Math.round((to.yaw-from.yaw)/tau);
  if(StudioUI.reduced){stage.pose=to;stage.paint();}
  else animation={from,to,start:performance.now(),ms};
  state();paint();
}

let request=0,controller;
async function load(i,initial=false){
  const id=++request;
  pause();
  controller?.abort();
  controller=new AbortController();
  $("stage").setAttribute("aria-busy","true");
  message(i===3?"Reading USGS elevation and returns…":i===4?"Reading the night mosaic…":"");
  let scene;
  try{scene=await places[i][1](stage.kernel,controller.signal);}
  catch(e){if(request===id)throw e;else return;}
  finally{if(request===id){message();$("stage").setAttribute("aria-busy","false");}}
  if(id!==request)return;
  display(i,scene,initial);
}

function display(i,scene,initial=false){
  pause(false);
  for(const modal of document.querySelectorAll("dialog[open]"))modal.close();
  $("print").hidden=!scene.z;
  $("connect").hidden=!scene.earth;
  $("action-name").textContent=scene.earth?"Route":scene.floors?"Flow":"Prints";
  $("action-key").textContent=scene.earth?"R":scene.floors?"5 to trace a device, Enter to locate it":"P";
  $("inspect-help").textContent=scene.earth?"← → destination, ↑ ↓ origin":scene.floors?
    "← → placement, ↑ ↓ floor":"Tap a surface or use the arrow keys";
  $("section-name").textContent=scene.floors?"Level":"Section";
  $("section-help").textContent=scene.floors?"Drag along the floor strip":"Drag along the profile at lower right";
  views[4].hidden=!scene.floors;
  $("numbers").textContent=scene.floors?"1 – 5":"1 – 4";
  if(!initial&&scene.floors)view="layers";
  if(!initial&&!scene.floors&&(stage.scene?.floors||stage.scene?.earth||scene.earth))view="relief";
  for(const [i,label] of (scene.earth?["Globe","Routes","Atlas","Lights"]:scene.floors?["Assembly","Layers","Plan","Devices"]:["Relief","Layers","Plan","Halftone"]).entries())
    views[i].lastChild.textContent=label;
  mode=i;
  if(scene.z){
    const choices=[...new Set([...steps,stage.cells].map(s=>Math.min(s,scene.n)))].sort((a,b)=>a-b);
    $("cells").replaceChildren(...choices.map(c=>new Option(c,c)));
    $("cells").value=String(Math.min(stage.cells,scene.n));
  }
  stage.load(scene,view,initial&&Object.hasOwn(inks,query.get("ink"))?query.get("ink"):scene.palette);
  if(initial&&scene.floors)stage.probe=scene.devices.find(d=>d.tag===query.get("tag"))??stage.probe;
  if(initial&&scene.earth&&(query.has("from")||query.has("to"))){
    stage.probe=scene.route(scene,query.get("from")??undefined,query.get("to")??undefined);
    stage.pose=home(scene,view,stage.probe);
  }
  $("details").textContent=scene.details;
  const count=scene.groups.reduce((s,g)=>s+(g.type==="points"?g.vertices.length/4:0),0);
  $("stats").textContent=scene.stats??(scene.n+" × "+scene.n+" grid · "+count.toLocaleString("en-US")+" points · "+scene.interval+" m contours");
  $("help-title").textContent=scene.title.toUpperCase();
  state();stage.paint();paint();
}

function reduced(){
  if(StudioUI.reduced){
    if(animation)stage.pose=animation.to;
    pause();paint();
  }
  orientControls();
}
function discardPrints(){
  for(const id of ["graphite","ivory"]){
    const a=$(id);
    if(a.hasAttribute("href"))URL.revokeObjectURL(a.href);
    a.removeAttribute("href");
    a.querySelector("img").removeAttribute("src");
  }
  $("print-info").textContent="";
}
function prints(){
  pause();
  const {scene,probe,kernel,palette}=stage;
  const credit=scene.credit??(scene.origin?"USGS 3DEP   /   ST. HELENS   /   NAVD88":scene.id==="blackpine"
    ?"GENERATED   /   ALPINE CATCHMENT":"GENERATED   /   UPPER ENVELOPE");
  const ink=Object.keys(inks).indexOf(palette);
  $("print-info").textContent=scene.title+" · "+inks[palette].name+" · "+
    (probe.v*scene.span).toFixed(1)+" m south. Choose a sheet to download.";
  for(const id of ["graphite","ivory"]){
    const bytes=kernel.print({title:scene.title.toUpperCase(),credit,span:scene.span,zero:scene.zero,
      u:probe.u,v:probe.v,ink,paper:id==="ivory"});
    const a=$(id);
    if(a.hasAttribute("href"))URL.revokeObjectURL(a.href);
    a.download=scene.id+"-"+palette+"-"+id+".svg";
    a.href=URL.createObjectURL(new Blob([bytes],{type:"image/svg+xml"}));
    a.querySelector("img").src=a.href;
  }
  $("editions").showModal();
}

function bind(){
  $("dismiss").onclick=()=>message();
  $("model").addEventListener("webglcontextlost",()=>{
    pause(false);
    message("Graphics paused. Waiting for the device…");
  });
  $("model").addEventListener("webglcontextrestored",()=>{message();paint();});
  for(const [i,[place]] of places.entries()){
    const b=document.createElement("button");
    b.className="mode-btn";b.dataset.mode=i;
    const n=document.createElement("b");n.textContent="0"+(i+1);
    b.append(n,place);
    b.onclick=()=>{
      if(i!==mode)return load(i).catch(fail);
      request++;
      controller?.abort();
      $("stage").setAttribute("aria-busy","false");
      message();framePlate();
    };
    $("places").insertBefore(b,$("local"));
  }
  localTerrain({
    pause(){
      pause();request++;controller?.abort();message();
      $("stage").setAttribute("aria-busy","false");
    },
    commit(scene){display(places.length,scene);},
    clear(){if(stage.scene.local)load(0).catch(fail);}
  });
  for(const [key,color] of Object.entries(inks)){
    const b=document.createElement("button");
    b.title=color.name;b.setAttribute("aria-label",color.name);b.dataset.key=key;
    b.style.setProperty("--dark",color.ink);b.style.setProperty("--bright",color.light);
    b.append(document.createElement("span"));
    b.onclick=()=>{stage.palette=key;if(view==="matrix"&&stage.scene.z)stage.spectral=false;state();paint();};
    $("colors").append(b);
  }
  for(const b of views)b.onclick=()=>framePlate(b.dataset.view);
  $("fit").onclick=()=>framePlate();
  $("locate").onclick=()=>framePlate("plan");
  for(const id of ["next","previous"])$(id).onclick=()=>{
    pause();stage.step(id==="next"?1:-1,0);readout();
  };
  $("cells").onchange=()=>{stage.screen(Number($("cells").value),stage.spectral);state();paint();};
  $("spectrum").onclick=()=>{stage.spectral=!stage.spectral;state();paint();};
  $("turn").onclick=()=>orbit(!turning);
  $("labels").onclick=()=>{stage.labels=!stage.labels;state();paint();};
  $("about").onclick=()=>{pause();dialog.showModal();};
  $("connect").onclick=()=>{
    pause();
    const {scene,probe,palette}=stage;
    scene.chooseRoute($("route"),scene,probe,inks[palette],selected=>{
      stage.probe=selected;
      framePlate();
    });
  };
  for(const id of ["out","in","zoom"])$(id).onclick=()=>{
    pause();
    stage.zoom(id==="out"?.8:id==="in"?1.25:1/stage.pose.mag);
    if(id==="zoom")stage.pose.dx=stage.pose.dy=0;
    paint();
  };
  $("editions").onclose=()=>{if(!$("editions").open)discardPrints();};
  $("print").onclick=()=>{try{prints();}catch(e){discardPrints();fail(e);}};
  $("export").onclick=async()=>{
    pause();$("export").disabled=true;
    const filename=[stage.scene.id,view,stage.palette].join("-")+".png";
    try{
      const link=document.createElement("a");
      link.download=filename;
      link.href=URL.createObjectURL(await stage.png());
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    }catch(e){fail(e);}finally{$("export").disabled=false;}
  };
  input(stage,{pause,paint,readout});
  window.addEventListener("keydown",e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented||document.querySelector("dialog[open]"))return;
    if(e.target.closest("input,select")||e.key===" "&&e.target.closest("button,a"))return;
    if(e.key==="Enter"&&e.target.id==="ink"&&view==="flow")return $("locate").click();
    if(/^[1-5]$/.test(e.key)){
      const button=views[Number(e.key)-1];
      if(!button.hidden)button.click();
      return;
    }
    if(view==="flow"&&[" ","+","=","-"].includes(e.key))return;
    if(e.key.toLowerCase()==="r"&&!$("connect").hidden)return $("connect").click();
    if(e.key.toLowerCase()==="p"&&!$("print").hidden)return $("print").click();
    const id=({o:"local",h:"labels",f:"fit"," ":"turn","+":"in","=":"in","-":"out","?":"about"})[e.key.toLowerCase()];
    if(id){e.preventDefault();$(id).click();}
  });
  window.addEventListener("studio-motion",reduced);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)paint();});
  new ResizeObserver(paint).observe($("stage"));
}
function installAPI(){
  function snapshot(){
    const {scene,pose,probe,palette,labels}=stage;
    const selection=scene.earth?{from:probe.from.name,to:probe.to.name,metres:probe.active.metres,index:probe.index}:
      scene.floors?{tag:probe.tag,floor:probe.floor,group:probe.kind,devices:scene.devices.length}:
      {u:probe.u,v:probe.v,height:probe.z*scene.span+(scene.zero??0)};
    return {ready:!stage.lost&&$("stage").getAttribute("aria-busy")==="false",mode,scene:scene.id,
      view,palette,labels,cells:scene.dots?.n,spectral:stage.spectral,renderer:stage.gl?"webgl2":"canvas",running:turning,moving:!!animation,
      camera:{...pose},...selection};
  }
  function click(id){
    const el=$(id)??document.querySelector(id);
    if(!el||el.hidden||el.disabled)return {ok:false};
    el.click();
    return {ok:true};
  }
  window.__bloodmagic={
    snapshot,click,
    navigate(n){
      const button=[...$("places").children].find(b=>b.dataset.mode===String(n));
      button?.click();
      return {ok:!!button};
    },
    assertState(name,value){
      const actual=snapshot()[name];
      return {ok:actual===value,actual,expected:value};
    },
    mcpTools:()=>({app:"strata_studio",tools:["snapshot","click","navigate","assertState"]})
  };
}

async function start(){
  const [kernel]=await Promise.all([strata(),StudioUI.loadFonts()]);
  stage=new Stage(kernel,$("model"),$("ink"),query.get("renderer")==="canvas");
  stage.labels=query.get("labels")!=="0";
  const density=Number(query.get("cells"));
  stage.screen(Number.isInteger(density)&&density>=2&&density<=192?density:96,query.get("screen")==="spectrum");
  try{await load(mode,true);}
  catch(e){
    if(mode===0)throw e;
    const name=places[mode][0];
    view="relief";
    await load(0);
    message(name+" could not load. Select it again to retry.",true);
  }
  bind();reduced();state();installAPI();
  $("stage").setAttribute("aria-busy","false");
  document.body.dataset.ready=1;
  if(openField)$("local").click();
}
start().catch(fail);
