// Match two plan marks to a basemap. Both input views and the numerical
// controls edit one temporary pair. Only Use placement leaves this editor.
import {context,gestures,mono} from "../web_map_studio/atlas.js";
import {drawPlan,viewport} from "./render.js";
import {nearest} from "./editor.js";
import {clamp,code} from "./geometry.js";
import {planPoints} from "./site-data.js";

const fields=[["x","Grid X (m)"],["y","Grid Y (m)"],["lat","Latitude (°)"],["lon","Longitude (°)"]];
const letters=["A","B"],colors=["#ff8249","#95e3f5"];
const id=(i,key)=>"match"+letters[i]+key.toUpperCase();
function markPanel(letter,i){
  return `<section class="match-mark">
    <div class="site-head">
      <button id="edit${letter}" class="match-letter" aria-label="Pick point ${letter}">${letter}</button>
      <h2>${i===0?"Reference":"Direction"}</h2>
      <span class="spring"></span>
      <span id="status${letter}"></span>
    </div>
    <div class="pair">${fields.map(([key,label])=>`<label>${label}<input id="${id(i,key)}" type="number"
      step="any" aria-label="${letter} · ${label}" placeholder="—"></label>`).join("")}</div>
  </section>`;
}
export const matchPanel=`<div class="site-panel match-panel" id="matchPanel" hidden>
  ${letters.map(markPanel).join("")}
  <section>
    <div class="site-head"><h2>Check distance</h2><span class="spring"></span><button class="link" id="matchReset">Clear marks</button></div>
    <dl class="match-data">
      <dt>Plan</dt><dd id="matchPlanM">—</dd><dt>Map</dt><dd id="matchMapM">—</dd>
      <dt>Map − plan</dt><dd id="matchDifference">—</dd><dt>+Y bearing</dt><dd id="matchBearing">—</dd>
    </dl>
    <p id="matchNote" role="status"></p>
  </section>
  <div class="site-commit row">
    <button id="matchBack">Back</button><button class="primary" id="matchUse">Use placement</button>
  </div>
</div>`;
export const matchPlan=`<div id="matchSheet" class="site-stage" hidden>
  <canvas id="matchPlan" tabindex="0" aria-label="Plan. Click the selected mark. Drag to pan and scroll to zoom."></canvas>
  <div class="site-hud"><b id="matchLabel"></b><span id="matchReadout"></span></div>
  <div class="site-zoom">
    <button id="matchIn" aria-label="Zoom plan in">+</button>
    <button id="matchOut" aria-label="Zoom plan out">−</button>
    <button id="matchFit" title="Fit the plan">Fit</button>
  </div>
</div>`;
export const matchCaption=`<div class="site-caption" id="matchCaption" hidden>
  <div class="site-views match-switch" role="group" aria-label="Pick on">
    <button id="pickPlan">Plan</button><button id="pickMap">Map</button>
  </div>
  <div class="site-views" role="group" aria-label="Active point">
    <button id="pickA">A</button><button id="pickB">B</button>
  </div>
  <span id="matchPrompt" role="status"></span><span id="matchResidual"></span>
  <span class="spring"></span><button id="matchSnap" aria-pressed="true">Snap</button>
</div>`;

const hasPlan=p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=1e10&&Math.abs(p.y)<=1e10;
const hasMap=p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=85.0511287798066&&Math.abs(p.lon)<=180;
const modelPair=p=>[p.x,p.y];
const geoPair=p=>[p.lon,p.lat];
const metres=value=>value.toLocaleString("en-US",{minimumFractionDigits:3,maximumFractionDigits:3})+" m";

function pins(c,points,index){
  c.save();c.lineWidth=3;
  if(points[0]&&points[1]){
    c.beginPath();c.moveTo(...points[0]);c.lineTo(...points[1]);
    c.strokeStyle="#090d10d6";c.stroke();
    c.lineWidth=1.5;c.setLineDash([5,4]);c.strokeStyle="#f1ddbe";c.stroke();c.setLineDash([]);
  }
  for(const i of [1-index,index]){
    if(!points[i])continue;
    const [x,y]=points[i],color=colors[i];
    c.save();c.translate(x,y);
    c.lineWidth=2;c.strokeStyle="#090e11";
    c.beginPath();c.arc(0,0,8,0,2*Math.PI);c.stroke();
    c.lineWidth=1.5;c.strokeStyle=color;c.stroke();
    c.beginPath();c.moveTo(-14,0);c.lineTo(14,0);c.moveTo(0,-14);c.lineTo(0,14);c.stroke();
    c.fillStyle=i===index?color:"#071015";c.fillRect(10,-29,19,19);
    c.lineWidth=1;c.strokeRect(10.5,-28.5,18,18);
    c.fillStyle=i===index?"#081116":color;
    c.font="600 12px "+mono;c.textAlign="center";c.textBaseline="middle";
    c.fillText(letters[i],19.5,-19);
    c.restore();
  }
  c.restore();
}

function hit(points,x,y,e){
  const r=e.pointerType==="touch"?22:12;
  let dist=r,found=-1;
  for(const [i,p] of points.entries()){
    if(!p)continue;
    const d=Math.hypot(x-p[0],y-p[1]);
    if(d<dist){dist=d;found=i;}
  }
  return found;
}

export function matchControls(dialog,map,active,path,location,finish){
  const {ui}=dialog,{$,show,set,press,scene,opts}=ui;
  const plan=viewport(),{kernel}=scene,wrap=$("siteViews");
  const h=location?.height??($("siteH").value===""?null:$("siteH").valueAsNumber);
  const view={doc:active.doc,parts:scene.parts,images:scene.images};
  const style={...opts,under:false,dim:false,datum:false,selected:-1};
  // Replace the canvas on each entry to release all gesture handlers.
  const canvas=$("matchPlan").cloneNode(false);
  $("matchPlan").replaceWith(canvas);
  const mapLabel=$("siteMap").getAttribute("aria-label");
  let index=0,side="plan",snap=true,example=location?.sample??false,solved=null;
  let mapPoints=[],planPointsPx=[],hover=null,mapDrag=-1,planDrag=-1;
  let frame=0,alive=true;
  const marks=[{},{}];
  // Keep exact snapped coordinates while fitting the inputs on small screens.
  const exact=new Map();
  const initial=location?.second?[location,location.second]:location?[location,{}]:[{},{}];
  if(example&&!location?.second&&/^Pier 09 +\/ +S-10\d$/.test(active.floor.source)){
    // Give the practice sheet a reproducible pair of column intersections.
    const cols=[[0,0],[24,40]];
    const gps=planPoints(kernel,cols,location);
    for(let i=0;i<2;i++)initial[i]={x:cols[i][0],y:cols[i][1],lon:gps[i][0],lat:gps[i][1]};
  }
  function write(i,point){
    for(const [key] of fields)if(key in point){
      const field=$(id(i,key)),n=point[key];
      exact.set(field,n);
      field.value=Number.isFinite(n)?+n.toFixed(key==="lat"||key==="lon"?9:6):"";
    }
  }
  function read(){
    for(let i=0;i<2;i++)for(const [key] of fields){
      const field=$(id(i,key));
      marks[i][key]=exact.get(field)??field.valueAsNumber;
    }
  }
  function invalidate(){
    if(alive&&!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});
  }
  function draw(){
    const {c,w,h}=context(canvas);
    if(!w||!h)return;
    drawPlan(c,w,h,view,plan,style);
    planPointsPx=marks.map(q=>hasPlan(q)?plan.screen(modelPair(q)):null);
    pins(c,planPointsPx,index);
    if(hover?.kind){
      const [x,y]=plan.screen(hover.point);
      c.lineWidth=1.5;c.strokeStyle=colors[index];c.strokeRect(x-5,y-5,10,10);
    }
  }
  function notice(message){
    set("matchNote",message);
    $("matchNote").classList.add("bad");
  }
  function select(i,where=side){
    index=i;side=where;
    wrap.dataset.pick=side;
    press($("pickPlan"),side==="plan");press($("pickMap"),side==="map");
    for(const [j,label] of letters.entries()){
      press($("edit"+label),i===j);press($("pick"+label),i===j);
    }
    const p=marks[i];
    set("matchLabel","Plan  /  "+code(active.doc.active));
    set("matchReadout","Point "+letters[i]);
    set("siteMode",example?"Map  /  Example":"Map  /  WGS 84");
    set("siteReadout","Point "+letters[i]);
    const name="Point "+letters[i];
    set("matchPrompt",!hasPlan(p)&&!hasMap(p)?name+" · Pick the same mark on the plan and map.":
      !hasPlan(p)?name+" · Pick its position on the plan.":
      !hasMap(p)?name+" · Pick its position on the map.":
      solved?"Drag a mark to refine it.":
      "Confirm both points on the plan and map.");
    invalidate();map.refresh();
  }
  function refresh(){
    read();
    solved=null;
    let issue="";
    for(let i=0;i<2;i++){
      const p=marks[i];
      set("status"+letters[i],hasMap(p)?hasPlan(p)?"Paired":"Map only":hasPlan(p)?"Plan only":"Pick");
      if(fields.some(([k])=>$(id(i,k)).validity.badInput))issue="Check the numeric fields at "+letters[i]+".";
      else if(Number.isFinite(p.lat)&&Math.abs(p.lat)>85.0511287798066||Number.isFinite(p.lon)&&Math.abs(p.lon)>180)
        issue="Use latitudes within ±85.05112877° and longitudes within ±180°.";
      else if(Math.abs(p.x)>1e10||Math.abs(p.y)>1e10)issue="The grid position exceeds the drawing range.";
    }
    if(!issue&&marks.every(p=>hasPlan(p)&&hasMap(p))){
      try{solved=kernel.baseline(marks[0],marks[1],h,example);}
      catch(e){issue=e.message;}
    }
    try{map.set(active,solved?.site??null,path);}
    catch(e){solved=null;issue=e.message;}
    $("matchUse").disabled=!solved;
    set("matchPlanM",solved?metres(solved.plan):marks.every(hasPlan)?
      metres(Math.hypot(marks[0].x-marks[1].x,marks[0].y-marks[1].y)):"—");
    set("matchMapM",solved?metres(solved.map):"—");
    set("matchBearing",solved?(+solved.site.bearing.toFixed(5)%360).toFixed(5)+"°":"—");
    const diff=solved?(+solved.difference.toFixed(3)||0):0;
    const delta=(diff>0?"+":"")+metres(diff);
    set("matchDifference",solved?delta:"—");
    set("matchResidual",solved?"Map − plan   "+delta:"");
    $("matchResidual").classList.toggle("accent",!!diff);
    $("matchDifference").classList.toggle("accent",!!diff);
    $("matchNote").classList.toggle("bad",!!issue);
    set("matchNote",issue||(solved?diff?"The orange square shows B at plan scale. Check the marks or calibrate the sheet again.":"A fixes the position. B sets the bearing. The drawing keeps its scale.":
      "Use two marks far apart on one level. Pick on the views or enter known coordinates."));
    select(index);
  }
  function fitMap(){
    const a=marks.filter(hasMap).map(geoPair);
    if(!a.length)return map.coverage();
    const cam=map.cam;
    if(a.length===1||Math.abs(a[0][0]-a[1][0])>=180)cam.set(a[0],Math.max(cam.zoom,18));
    else{
      cam.fit(a,clamp(Math.min(cam.w,cam.h)*.17,40,92));
      cam.zoom=Math.min(cam.zoom,22);
    }
    map.refresh();
  }
  function assign(i,where,q,move=false){
    if(where==="map")example=false;
    write(i,q);index=i;refresh();
    const missing=key=>key==="map"?!hasMap(marks[i]):!hasPlan(marks[i]);
    if(!move){
      if(missing("map"))select(i,"map");
      else if(missing("plan"))select(i,"plan");
      else if(!hasPlan(marks[1-i])||!hasMap(marks[1-i]))select(1-i,hasPlan(marks[1-i])?"map":"plan");
    }
  }
  function aim(x,y,e){
    const p=plan.world(x,y);
    if(!snap||e.altKey)return {point:p};
    return nearest(active.current.paths,p,(e.pointerType==="touch"?15:8)/plan.k)||{point:p};
  }
  function markPlan(i,x,y,e,drag=false){
    const [u,v]=aim(x,y,e).point;
    assign(i,"plan",{x:u,y:v},drag);
  }
  const controls={
    ready:true,
    fit(){plan.fit();invalidate();},
    zoom(f,x,y){plan.magnify(f,x,y);invalidate();},
    start(x,y,e){
      planDrag=hit(planPointsPx,x,y,e);
      if(planDrag>=0)select(planDrag,"plan");
    },
    pick(x,y,e){if(planDrag<0)markPlan(index,x,y,e);},
    hover(x,y,e){
      hover=aim(x,y,e);const [u,v]=hover.point;
      set("matchReadout",(hover.kind||letters[index])+"   "+u.toFixed(3)+"  /  "+v.toFixed(3));
      invalidate();
    },
    leave(){hover=null;set("matchReadout","Point "+letters[index]);invalidate();},
    drag(dx,dy,[x,y],e,pinch){
      if(pinch)planDrag=-1;
      if(planDrag>=0)markPlan(planDrag,x,y,e,true);
      else{plan.pan(dx,dy);invalidate();}
    },
    end(){planDrag=-1;hover=null;invalidate();},
    key(e){
      const d={ArrowUp:[0,27],ArrowDown:[0,-27],ArrowLeft:[27,0],ArrowRight:[-27,0]}[e.key];
      if(d){plan.pan(...d);invalidate();}
      return !!d;
    }
  };

  function setEditor(on){
    set("dialogHeading",on?"Match control points":"Site placement");
    show("sitePanel",!on);show("siteCaption",!on);
    show("matchPanel",on);show("matchSheet",on);show("matchCaption",on);
    wrap.classList.toggle("matching",on);
    dialog.dialog.scrollTop=0;
    $("siteMap").setAttribute("aria-label",on?"Map. Click to set the active point. Drag a mark to correct its position.":mapLabel);
    map.cam.resize(map.overlay.clientWidth,map.overlay.clientHeight);
    map.drawKey=null;
  }
  const observer=new ResizeObserver(invalidate);
  function dispose(){
    observer.disconnect();controls.ready=false;alive=false;
    map.match=null;cancelAnimationFrame(frame);
  }
  function close(result){
    dispose();setEditor(false);finish(result);
  }
  map.match={
    notice,fitMap,dispose,
    startMap(x,y,e){
      mapDrag=hit(mapPoints,x,y,e);
      if(mapDrag>=0)select(mapDrag,"map");
    },
    dragMap(x,y,e,pinch){
      if(pinch)mapDrag=-1;
      if(mapDrag<0)return false;
      const [lon,lat]=map.cam.coordinate(x,y);
      assign(mapDrag,"map",{lon:((lon+540)%360)-180,lat:clamp(lat,-85.05112877,85.05112877)},true);
      return true;
    },
    endMap(){mapDrag=-1;},
    pickMap(p){if(mapDrag<0)assign(index,"map",p);},
    paintMap(c,pixel){
      mapPoints=marks.map(p=>hasMap(p)?pixel(geoPair(p)):null);
      if(solved&&Math.abs(solved.difference)>.0005){
        // The outlined square is the plan's predicted B at the retained scale.
        const p=planPoints(kernel,[modelPair(marks[1])],solved.site)[0];
        const [x,y]=pixel(p),[u,v]=mapPoints[1];
        c.save();c.strokeStyle="#ff8045";c.lineWidth=2;
        c.beginPath();c.moveTo(u,v);c.lineTo(x,y);c.stroke();c.strokeRect(x-5,y-5,10,10);c.restore();
      }
      pins(c,mapPoints,index);
    }
  };
  for(const [i,label] of letters.entries()){
    $("edit"+label).onclick=$("pick"+label).onclick=()=>select(i);
    for(const [key] of fields){
      const field=$(id(i,key)),geo=key==="lon"||key==="lat";
      field.onfocus=()=>select(i,geo?"map":"plan");
      field.oninput=()=>{exact.delete(field);if(geo)example=false;index=i;refresh();};
      field.onchange=()=>{if(geo&&hasMap(marks[i]))fitMap();};
    }
    for(const [key] of fields)$(id(i,key)).value="";
    write(i,initial[i]);
  }
  $("matchReset").onclick=()=>{
    for(let i=0;i<2;i++)for(const [key] of fields)$(id(i,key)).value="";
    exact.clear();example=false;index=0;side="plan";refresh();
  };
  $("matchUse").onclick=()=>{if(solved)close(solved.site);};
  $("matchBack").onclick=()=>close(null);
  $("matchIn").onclick=()=>controls.zoom(1.6);
  $("matchOut").onclick=()=>controls.zoom(1/1.6);
  $("matchFit").onclick=controls.fit;
  $("pickPlan").onclick=()=>select(index,"plan");
  $("pickMap").onclick=()=>select(index,"map");
  $("matchSnap").onclick=()=>{snap=!snap;press($("matchSnap"),snap);};
  press($("matchSnap"),snap);
  gestures(canvas,controls);
  setEditor(true);
  observer.observe(canvas);
  if(location&&!hasMap(initial[1]))index=1;
  refresh();draw();
  if(solved)fitMap();
  $("pick"+letters[index]).focus({preventScroll:true});
}
