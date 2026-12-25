import {gestures,context} from "../web_map_studio/atlas.js";
import {geometry,units,clamp,distance,code,area,closed,limit} from "./geometry.js";
import {drawPlan,drawWire,viewport,camera,dimension,format,norm,rad} from "./render.js";
import {example} from "./example.js";
import {Drawing} from "./drawing.js";
import {icon} from "./icons.js";
import {Editor} from "./editor.js";
import {Dialogs} from "./dialogs.js";

const $=id=>document.getElementById(id);
const all=s=>document.querySelectorAll(s);
const show=(id,v)=>$(id).hidden=!v;
const set=(id,value)=>$(id).textContent=value;
const press=(el,on)=>el.setAttribute("aria-pressed",String(on));
const number=n=>n.toLocaleString("en-US");
const views=["split","plan","wire"];
const hints={
  frame:"Extrude each segment from floor to ceiling.",
  deck:"Keep at floor elevation. Close a loop to fill a deck.",
  beam:"Place the line at the top of this level.",
  post:"Place a vertical column at each point.",
  brace:"Connect two heights as a fraction of this level.",
  guide:"Show in the plan only. Useful for notes and axes."
};

let scene,editor,dialogs,workspace,frame=0,motion=0,toast=0,ready=false;
const opts={ink:true,dim:true,under:false,plates:true,solo:false,selected:-1,opacity:.86,datum:false};
const plan=viewport(),wire=viewport(),cam=camera();
let view=views[StudioUI.initialMode(3)],profile="frame",angle="orbit",slope=[0,1];

function warn(message){
  if($("dialog").open){set("error",message);show("error",true);return;}
  set("notice",message);show("notice",true);clearTimeout(toast);
  toast=setTimeout(()=>show("notice",false),5500);
}
function redraw(){
  if(!frame)frame=requestAnimationFrame(paint);
}
function overlay(){
  if(view!=="wire")editor.overlay(context($("overlay")).c);
}
function paint(){
  frame=0;
  if(!ready)return;
  if(view!=="wire"){
    const {c,w,h}=context($("plan"));
    if(w&&h){
      opts.datum=editor.tool==="align";
      drawPlan(c,w,h,scene,plan,opts);
      overlay();
    }
  }
  if(view!=="plan"){
    const {c,w,h}=context($("wire"));
    if(w&&h){
      const preview=editor.previewWire();
      show("draftTag",!!preview);
      const visible=preview?drawWire(c,w,h,preview.scene,wire,cam,{...opts,selected:preview.id}):
        drawWire(c,w,h,scene,wire,cam,opts);
      $("spin").disabled=!visible;
      if(!visible&&cam.spinning)interrupt();
      show("empty",!visible);
      set("emptyHint",scene.floor.visible?"Trace a frame or show a drawing layer to build the wireframe.":"Use the eye beside a level to show its geometry.");
      const deg=a=>Math.round(a*180/Math.PI);
      set("angles",visible?((deg(cam.az)%360+360)%360)+"° AZ  /  "+deg(cam.el)+"° EL":"");
    }
  }
}
function spinning(on){
  cam.spinning=on;
  press($("spin"),on);
  $("spin").title=on?"Pause orbit":"Start orbit";
  $("spin").setAttribute("aria-label",$("spin").title);
  $("spin").replaceChildren(icon(on?"pause":"play"));
}
function interrupt(){
  cancelAnimationFrame(motion);motion=0;
  if(cam.spinning)spinning(false);
}
function animate(){
  if(cam.spinning){interrupt();return;}
  interrupt();spinning(true);
  angle="orbit";$("angle").value=angle;
  if(cam.el>rad(82))cam.el=rad(29);
  wire.stable=true;
  let last=performance.now();
  const tick=t=>{
    const dt=clamp(t-last,0,70);
    if(dt>=1000/32){
      cam.az+=dt*.00022;last=t;redraw();
    }
    motion=requestAnimationFrame(tick);
  };
  motion=requestAnimationFrame(tick);
}
function orient(value,now=false){
  interrupt();angle=value;$("angle").value=value;
  const targets={orbit:[34,29],iso:[45,35.26439],top:[0,90],front:[0,0],side:[90,0]};
  const [az,el]=targets[value].map(rad);
  const start=performance.now(),a=cam.az,e=cam.el,turn=Math.atan2(Math.sin(az-a),Math.cos(az-a));
  wire.fit();
  const step=t=>{
    const f=now||StudioUI.reduced?1:clamp((t-start)/330,0,1),k=f*f*(3-2*f);
    cam.az=a+turn*k;cam.el=e+(el-e)*k;
    if(f<1)motion=requestAnimationFrame(step);else motion=0;
    redraw();
  };
  step(start);
}

function levelList(){
  const {doc}=scene;
  const nodes=[];
  doc.levels.forEach((l,i)=>{
    const cell=document.createElement("div"),button=document.createElement("button"),eye=document.createElement("button");
    const id=document.createElement("small"),name=document.createElement("span"),elevation=document.createElement("b");
    const on=doc.active===i;
    cell.className="floor"+(on?" current":"");
    id.textContent=code(i);name.textContent=l.name;
    elevation.textContent=(l.z>0?"+":"")+dimension(l.z,doc.units);
    button.dataset.level=i;press(button,on);
    button.title=l.name+" · "+elevation.textContent;
    button.append(id,name,elevation);button.onclick=()=>activate(i);
    eye.title=(l.visible?"Hide ":"Show ")+l.name+" in 3D";
    eye.dataset.visible=i;eye.setAttribute("aria-label",eye.title);
    press(eye,l.visible);eye.append(icon(l.visible?"eye":"hidden"));
    eye.onclick=()=>change(()=>scene.update({visible:!l.visible},i),false);
    cell.append(button,eye);nodes.push(cell);
  });
  $("levels").replaceChildren(...nodes.reverse());
  $("quickLevel").replaceChildren(...doc.levels.map((l,i)=>new Option(code(i)+" · "+l.name,i)));
  $("quickLevel").value=doc.active;
  const current=$("levels").querySelector(".current"),list=$("levels");
  if(current.offsetTop-list.offsetTop<list.scrollTop)list.scrollTop=current.offsetTop-list.offsetTop;
  else if(current.offsetTop-list.offsetTop+current.offsetHeight>list.scrollTop+list.clientHeight)
    list.scrollTop=current.offsetTop-list.offsetTop+current.offsetHeight-list.clientHeight;
}

function selection(){
  const {floor,doc,current}=scene;
  const path=current.paths.find(p=>p.id===opts.selected);
  const s=path&&floor.strokes[path.id],role=path?.role||profile;
  const override=s&&floor.layers.some(l=>l.name===s.layer&&l.role!=="source");
  $("quickRole").value=profile;
  $("role").value=role;$("role").disabled=!!override;
  $("delete").disabled=!s;
  set("lineTitle",s?"Selection":editor.tool==="trace"?"Trace profile":"Linework");
  set("layers","Layers"+(floor.layers.length?" · "+floor.layers.length:""));
  $("layers").prepend(icon("layers"));$("layers").disabled=!floor.layers.length;
  let desc=hints[role];
  if(s){
    const p=path.points;
    const len=p.slice(1).reduce((n,q,i)=>n+distance(p[i],q),0);
    desc=(s.layer||"Trace")+" · "+(role==="post"?p.length+" posts":dimension(len,doc.units,3));
    if(closed(p))desc+=" · "+format(area(p)/units[doc.units],doc.units,2)+" "+doc.units+"²";
    if(override)desc+=" · Profile set in Layers";
  }
  set("description",desc);
  show("slope",role==="brace");
  $("from").value=norm((s?s.start??0:slope[0])*100);
  $("to").value=norm((s?s.end??1:slope[1])*100);
}
function sync(){
  const {doc,floor,current,parts}=scene;
  const codeName=code(doc.active);
  $("title").value=doc.title;
  levelList();
  $("name").value=floor.name;
  $("units").value=doc.units;
  $("elevation").value=norm(floor.z/units[doc.units]);
  $("height").value=norm(floor.height/units[doc.units]);
  for(const el of all(".unit"))el.textContent="("+doc.units+")";
  $("undo").disabled=!scene.past.length;$("redo").disabled=!scene.future.length;
  $("add").disabled=$("copy").disabled=doc.levels.length>=limit.levels;
  $("remove").disabled=doc.levels.length===1;
  $("under").disabled=doc.active===0;
  set("projectSpace",doc.site?(doc.site.sample?"Example site":"WGS 84 site"):"Local project");
  $("site").classList.toggle("located",!!doc.site);
  set("sheetCode",codeName);
  set("planSource",floor.source);
  $("planSource").title=floor.source;
  set("floorTitle",codeName+" · Properties");
  $("registration").classList.toggle("pending",!floor.calibrated);
  set("registration",floor.calibrated?"Scale set":"Set scale");
  $("registration").prepend(icon("scale"));
  $("registration").title="Calibrate · "+dimension(floor.reg.scale,doc.units,5)+" per source unit";
  show("refRow",!!floor.reference);
  set("strength",Math.round(opts.opacity*100)+"%");
  set("separation",$("gap").value+"%");
  const shown=parts.reduce((sum,g,i)=>sum+(doc.levels[i].visible&&(!opts.solo||i===doc.active)?g.edges:0),0);
  set("counts",number(current.paths.length)+" paths  /  "+number(shown)+" edges");
  set("summary",doc.levels.length+" level"+(doc.levels.length===1?"":"s")+" · "+
    (floor.calibrated?"Calibrated":"Approximate scale")+" · "+dimension(floor.reg.scale,doc.units,6)+" / "+(floor.reference?"px":"unit"));
  selection();
  editor.refresh();
  redraw();
}
function activate(i,selected=-1){
  if(i!==scene.doc.active){
    scene.focus(i);plan.fit();
  }
  opts.selected=selected;
  editor.reset();sync();
}
function change(fn,reset=true,fit=false){
  try{
    fn();
    if(reset){opts.selected=-1;editor.reset();}
    if(fit){plan.fit();wire.fit();}
    sync();
    return true;
  }catch(err){warn(err.message);sync();return false;}
}
function switchView(next){
  if(!views.includes(next))return false;
  view=next;
  if(view==="plan")interrupt();
  // A view change must not cancel a trace, measurement or registration pick.
  editor.preview=null;
  set("pointer","");
  if(view==="wire"&&!editor.draft.length&&editor.tool!=="select")editor.reset();
  document.querySelector(".panes").dataset.view=view;
  for(const b of all("[data-view]:is(button)"))press(b,b.dataset.view===view);
  for(const b of all("[data-single]")){
    const label=view==="split"?"Expand "+(b.dataset.single==="plan"?"plan":"wireframe"):"Restore split view";
    b.setAttribute("aria-label",label);b.title=label;
    b.replaceChildren(icon(view==="split"?"expand":"shrink"));
  }
  editor.refresh();redraw();return true;
}
function select(id){
  opts.selected=id;selection();editor.refresh();redraw();
}
function drawTool(tool){
  if(tool!=="select"&&view==="wire")switchView("split");
  if(tool===editor.tool&&editor.draft.length)return;
  editor.startTool(tool);
  selection();redraw();
}
function erase(){
  if(opts.selected>=0)change(()=>scene.changeStroke(opts.selected,null));
}
function history(redo){
  change(()=>scene.travel(redo),true,true);
}
function configure(){
  for(const b of all("[data-icon]"))b.prepend(icon(b.dataset.icon));
  for(const b of all("button[data-view]"))b.onclick=()=>switchView(b.dataset.view);
  for(const b of all("button[data-single]"))b.onclick=()=>switchView(view==="split"?b.dataset.single:"split");
  for(const b of all("button[data-tool]"))b.onclick=()=>drawTool(b.dataset.tool);
  for(const z of all(".zoom")){
    const v=z.dataset.for==="plan"?plan:wire;
    for(const [id,iconName,label,f] of [["in","add","Zoom in",1.3],["out","minus","Zoom out",1/1.3],["home","fit","Fit view",0]]){
      const b=document.createElement("button");
      b.id=z.dataset.for+"-"+id;b.title=label;b.setAttribute("aria-label",label);
      b.append(icon(iconName));b.onclick=()=>{if(f)v.magnify(f);else v.fit();redraw();};
      z.append(b);
    }
  }
  for(const id of ["under","dim","plates","solo","ink"])$(id).onchange=()=>{
    opts[id]=$(id).checked;
    if(id==="under")plan.fit();
    sync();
  };
  $("paper").onclick=()=>{
    opts.ink=$("ink").checked=false;
    $("opacity").value="100";$("opacity").oninput();
  };
  $("opacity").oninput=()=>{opts.opacity=+$("opacity").value/100;set("strength",$("opacity").value+"%");redraw();};
  $("gap").oninput=()=>{
    set("separation",$("gap").value+"%");
    cam.gap=+$("gap").value/100*12;redraw();
  };
  $("gap").oninput();
  $("spin").onclick=animate;
  document.addEventListener("visibilitychange",()=>{if(document.hidden)interrupt();});
  window.addEventListener("studio-motion",()=>{if(StudioUI.reduced)interrupt();});
  $("angle").onchange=()=>orient($("angle").value);
  $("undo").onclick=()=>history(false);$("redo").onclick=()=>history(true);
  $("fit").onclick=()=>{plan.fit();wire.fit();redraw();};
  $("snap").onclick=()=>{editor.snap=!editor.snap;press($("snap"),editor.snap);editor.refresh();};
  $("add").onclick=()=>change(()=>scene.insert(),true,true);
  $("copy").onclick=()=>change(()=>scene.insert(null,"duplicate"),true,true);
  $("remove").onclick=()=>change(()=>scene.remove(),true,true);
  $("delete").onclick=erase;
  $("title").onchange=()=>change(()=>scene.commit({...scene.doc,title:$("title").value.trim()||"Untitled"}),false);
  $("name").onchange=()=>change(()=>scene.update({name:$("name").value.trim()||code(scene.doc.active)}),false);
  $("units").onchange=()=>change(()=>scene.commit({...scene.doc,units:$("units").value}),false);
  for(const [id,key,min] of [["elevation","z",-1e6],["height","height",.000001]]){
    $(id).onchange=()=>change(()=>{
      const n=$(id).valueAsNumber*units[scene.doc.units];
      if(!(n>=min&&n<=1e6))throw Error("Enter a finite "+id+(key==="height"?" above zero.":"."));
      scene.update({[key]:n});
    },false);
  }
  $("quickLevel").onchange=()=>activate(+$("quickLevel").value);
  $("quickRole").innerHTML=$("role").innerHTML;
  $("quickRole").onchange=()=>{$("role").value=$("quickRole").value;$("role").onchange();};
  $("role").onchange=()=>{
    const role=$("role").value;
    if(opts.selected>=0)change(()=>{
      const s=scene.floor.strokes[opts.selected];
      if(s.points.length<2&&role!=="post")throw Error("A single point can only be a post.");
      scene.changeStroke(opts.selected,{...s,role});
    },false);
    else {profile=role;selection();editor.refresh();}
  };
  for(const [id,k,idx] of [["from","start",0],["to","end",1]]){
    $(id).onchange=()=>{
      const val=$(id).valueAsNumber/100;
      if(!(val>=0&&val<=1)){selection();warn("Choose a height from 0% to 100%.");return;}
      if(opts.selected>=0)change(()=>{
        scene.changeStroke(opts.selected,{...scene.floor.strokes[opts.selected],[k]:val});
      },false);
      else slope[idx]=val;
    };
  }
  $("finish").onclick=()=>editor.finish();
  $("back").onclick=()=>editor.back();
  $("closePath").onclick=()=>editor.finish(true);
  $("cancel").onclick=()=>drawTool("select");
  $("drawNow").onclick=()=>{switchView("plan");drawTool("trace");};
  $("registration").onclick=()=>drawTool("scale");
  $("open").onclick=()=>dialogs.open();
  $("export").onclick=()=>dialogs.exports();
  $("site").onclick=()=>dialogs.site();
  $("facility").onclick=()=>openFacility();
  $("layers").onclick=()=>dialogs.layers();
  $("help").onclick=()=>dialogs.help();
  document.addEventListener("keydown",e=>{
    if(!ready||workspace?.visible||$("dialog").open||e.target.matches("input,textarea,select")||e.defaultPrevented)return;
    const key=e.key.toLowerCase(),cmd=e.ctrlKey||e.metaKey;
    if(cmd&&key==="z"){if(editor.draft.length&&!e.shiftKey)editor.back();else history(e.shiftKey);}
    else if(cmd&&key==="y")history(true);
    else if(cmd||e.altKey)return;
    else if(key==="escape")drawTool("select");
    else if(key==="home")$("fit").click();
    else if(key==="s")$("snap").click();
    else if(key==="b")openFacility();
    else if(key==="g")dialogs.site();
    else if(key==="?")dialogs.help();
    else if(["delete","backspace"].includes(key)){if(editor.draft.length)editor.back();else erase();}
    else if(key==="enter"&&editor.tool==="trace"&&!e.target.closest("button"))editor.finish();
    else if(key==="l"&&editor.tool==="trace")editor.finish(true);
    else if(["1","2","3"].includes(key))switchView(views[+key-1]);
    else if(["v","t","m","c","a"].includes(key))drawTool(({v:"select",t:"trace",m:"measure",c:"scale",a:"align"})[key]);
    else return;
    e.preventDefault();
  });
}

async function openFacility(tag){
  if(editor.draft.length){warn("Finish or cancel the current drawing before entering the site.");return;}
  try{
    const {Facility}=await import("./facility.js");
    workspace??=new Facility(dialogs.ui);
    workspace.open(tag);
  }catch(e){warn(e.message);console.error(e);}
}
function snapshot(){
  if(!ready)return {ready:false};
  const {doc,floor,parts}=scene;
  return {ready:true,facility:workspace?.visible?workspace.snapshot():null,route:view,mode:views.indexOf(view),site:doc.site??null,title:doc.title,units:doc.units,active:doc.active,
    levels:doc.levels.map((l,i)=>({name:l.name,z:l.z,height:l.height,visible:l.visible,calibrated:l.calibrated,
      source:l.source,devices:parts[i].devices.length,paths:parts[i].paths.length,edges:parts[i].edges,bounds:parts[i].bounds,registration:l.reg,
      image:l.reference&&[l.reference.width,l.reference.height],layers:l.layers.length})),
    camera:{...cam,angle,zoom:wire.zoom},plan:{x:plan.x,y:plan.y,k:plan.k,zoom:plan.zoom},
    tool:editor.tool,profile,snap:editor.snap,points:editor.draft.length,measurement:editor.measurement,
    selected:opts.selected,line:floor.strokes[opts.selected]?.role,undo:scene.past.length,redo:scene.future.length};
}
function installAPI(){
  const resolve=s=>$(s)||document.querySelector(s);
  window.__bloodmagic={
    snapshot,
    navigate(mode){
      const ok=switchView(views[mode]||mode);return {ok,route:view};
    },
    click(s){const el=resolve(s);el?.click();return {ok:!!el};},
    setValue(s,v){
      const el=resolve(s);if(!el)return {ok:false};
      if(el.type==="checkbox")el.checked=!!v;
      else el.value=String(v);
      for(const type of ["input","change"])el.dispatchEvent(new Event(type,{bubbles:true}));
      return {ok:true};
    },
    assertState(s,expected){
      const actual=snapshot()[s]??resolve(s)?.value;
      return {ok:String(actual)===String(expected),actual,expected};
    },
    mcpTools:()=>({app:"blueprint_studio",tools:["snapshot","click","setValue","navigate","assertState"]})
  };
}
async function boot(){
  const query=new URLSearchParams(location.search),site=query.get("site");
  if(site==="campus"){
    // Warm the requested view while the editor loads. Keep large survey
    // sources behind the explicit window route or the user's action.
    const modules=["facility.js","facility-survey.js"];
    if(query.get("view")==="window")modules.push("survey-window.js");
    if(query.get("view")==="analysis")modules.push("analysis.js");
    for(const name of modules){
      const link=document.createElement("link");
      link.rel="modulepreload";link.href=new URL(name,import.meta.url);
      document.head.append(link);
    }
  }
  const facility=site==="station"||site==="campus";
  const [response,exampleSite]=await Promise.all([
    fetch("atlas_plans.wasm?site=4"),facility?import("./station.js"):null,StudioUI.loadFonts()
  ]);
  if(!response.ok)throw Error("Blueprint geometry unavailable. Reload the studio.");
  const {instance}=await WebAssembly.instantiate(await response.arrayBuffer(),{});
  const initial=exampleSite?exampleSite.station():example();
  scene=new Drawing(geometry(instance.exports),initial);
  // Limit cross-studio links to public placements in the bundled project.
  const stationTags=facility?new Set(scene.parts.flatMap(p=>p.devices.map(d=>d.item.tag))):null;
  const ui={$,all,openFacility,stationTags,set,show,press,scene,opts,plan,wire,cam,change,redraw,sync,activate,select,drawTool,switchView,warn,
    overlay,get profile(){return profile;},get slope(){return slope;},get view(){return view;},
    scale:(a,b)=>dialogs.scale(a,b),interrupt,rotate:()=>{angle="orbit";$("angle").value=angle;}};
  editor=new Editor(ui);dialogs=new Dialogs(ui);
  configure();
  gestures($("plan"),editor.planControls());
  gestures($("wire"),editor.wireControls());
  const observer=new ResizeObserver(redraw);
  for(const n of all(".stagebox"))observer.observe(n);
  window.addEventListener("resize",redraw);
  switchView(view);
  ready=true;sync();paint();installAPI();
  if(site==="campus"){
    await openFacility();
    if(workspace?.visible)await workspace.exampleView(query);
  }
  else if(site==="sheet")await dialogs.annex(true);
  else if(site==="3d"||site==="match")await dialogs.site(site);
}
boot().catch(err=>{set("prompt",err.message);console.error(err);});
