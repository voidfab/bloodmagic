import {gestures,context} from "../web_map_studio/atlas.js";
import {code,clamp,centre,local,sheet,closest,distance} from "./geometry.js";
import {viewport,rad,dimension} from "./render.js";
import {drawModel,drawFloor,extents,groups,has} from "./facility-view.js";
import {drawEye,eyePlan,EyeControls,atDevice,pose} from "./eye-view.js";
import {Walk} from "./walk.js";
import {createFacility} from "./facility-ui.js";
import {icon} from "./icons.js";
import {nearestMark} from "./marks.js";
import {disciplines,opticalAxis} from "./fixtures.js";
import {schedule,inspect,form,outputs} from "./schedule.js";

const $=id=>document.getElementById("fac-"+id);
const press=(el,on)=>el.setAttribute("aria-pressed",on?"true":"false");
const set=(id,value)=>$(id).textContent=value;
const degrees=a=>Math.round(a*180/Math.PI);
const short=n=>Number(n.toFixed(2));
export class Facility{
  constructor(ui){
    this.ui=ui;this.scene=ui.scene;this.root=createFacility();
    this.$=$;this.set=set;
    this.state={view:"model",pane:"devices",cut:false,axis:"y",station:0,reverse:true,width:6,solo:false,
      active:null,group:"",systems:new Set(groups),gap:0,markers:true,decks:true,parcel:true,services:true,
      cam:{az:rad(28),el:rad(26)}};
    this.ports={eye:viewport(),model:viewport(),plan:viewport(),section:viewport(),profile:viewport(),mini:viewport()};
    this.ports.profile.strip=true;
    this.eyes=new EyeControls(this);this.walk=new Walk(this);
    this.configure();
  }
  get visible(){return !this.root.hidden;}
  get port(){return this.ports[this.state.view];}
  get chosen(){return this.scene.current.devices.find(d=>d.item.tag===this.state.active);}
  snapshot(){
    const s=this.state,d=this.chosen;
    return {view:s.view,pane:s.pane,focus:d?.item.tag??null,selected:d?.item??null,
      walk:this.walk.status(),xray:!!s.xray,eye:s.view==="eye"?{...s.eye}:null,point:d?.anchor??null,placing:this.pending?.item.kind??null,
      cut:s.cut,axis:s.axis,station:s.station,band:s.width,solo:s.solo,gap:s.gap,group:s.group,
      azimuth:degrees(s.cam.az),elevation:degrees(s.cam.el),zoom:this.port.zoom,
      systems:[...s.systems],devices:this.scene.parts.reduce((n,g)=>n+g.devices.length,0),
      survey:this.survey?.status()};
  }
  open(tag){
    const {scene,state:s}=this;
    const changed=this.last!==scene.doc;
    this.ui.interrupt();this.ui.drawTool("select");
    this.root.hidden=false;
    document.body.dataset.facility="";
    if(changed){
      this.resetFilter();
      s.active=null;s.solo=false;s.cut=false;s.gap=0;
      s.systems=new Set(groups);s.markers=true;s.decks=true;s.parcel=true;s.services=true;
      s.eye=null;s.xray=false;s.view="model";s.pane="devices";
      s.bounds=extents(scene);s.station=this.midpoint();
      this.fit(true);
    }
    if(tag)this.choose(tag,true);
    this.sync();
    if(this.ui.$("facility").matches(":focus-visible"))$("map").focus({preventScroll:true});
    this.surveyReady=this.openSurvey();
  }
  async exampleView(query){
    const value=query.get("view"),i=Number(query.get("level"))-1;
    if(Number.isInteger(i)&&this.scene.doc.levels[i])this.level(i);
    if(value==="analysis"){
      await this.surveyReady;
      if(!this.visible)return;
      if(query.get("tag"))this.choose(query.get("tag"));
      await this.survey?.analyze({tool:query.get("tool"),plan:query.get("angle")==="plan"});
      return;
    }
    if(value==="window"){
      await this.surveyReady;
      if(!this.visible)return;
      if(query.get("tag"))this.choose(query.get("tag"));
      await this.survey?.openWindow();
      return;
    }
    if(value==="drawings"){
      try{
        const {publish}=await import("./publish.js");
        await this.surveyReady;
        if(this.visible)publish(this,query.get("sheet"));
      }
      catch(e){this.fail(e.message);}
      return;
    }
    if(["plan","section","eye"].includes(value))this.view(value);
    if(value==="walk")this.view("eye");
    if(value==="eye"||value==="walk"){
      const index=Number(query.get("stop"))-1;
      if(Number.isInteger(index)&&this.scene.floor.views?.[index])this.eyes.reset(index);
      if(value==="walk")this.walk.start();
    }
    const tag=query.get("tag");
    if(tag)this.choose(tag);
    if(value==="lens"&&tag&&this.chosen?.item.tag===tag)$("lens")?.click();
  }
  close(){
    this.stop();this.cancel();this.last=this.scene.doc;
    delete document.body.dataset.facility;
    this.root.hidden=true;
    this.ui.activate(this.scene.doc.active);
    this.ui.plan.fit();this.ui.wire.fit();this.ui.redraw();
    this.ui.$("facility").focus({preventScroll:true});
  }
  async openSurvey(){
    try{
      const {SiteSurvey}=await import("./facility-survey.js");
      this.survey??=new SiteSurvey(this);
      await this.survey.sync();
    }catch(e){set("survey",e.message);}
  }
  fail(message){
    if($("dialog").open){
      $("error").hidden=false;set("error",message);
    }else this.ui.warn(message);
  }
  modal(title,html){
    this.stop();
    set("dialog-title",title);$("error").hidden=true;$("body").innerHTML=html;
    if(!$("dialog").open)$("dialog").showModal();
  }
  history(redo){
    this.stop();this.cancel();
    if(this.scene.travel(redo)){
      this.state.active=null;this.state.eye=null;this.resetFilter();this.fit(true);this.sync();
    }
  }
  commit(fn,tag=null){
    this.walk.end();
    try{
      fn();this.state.active=tag;
      this.sync();
      return true;
    }catch(e){this.fail(e.message);return false;}
  }
  resetFilter(){
    $("search").value="";$("group").value=this.state.group="";
    $("scope").value="level";
  }
  choose(tag,detail=false,fromView=false){
    this.walk.end();
    const {doc,parts}=this.scene,s=this.state;
    const i=parts.findIndex(g=>g.devices.some(d=>d.item.tag===tag));
    if(i<0)return;
    if(doc.active!==i){
      this.scene.focus(i);this.ports.plan.fit();
      if(s.solo)this.ports.model.fit();
    }
    this.cancel();s.active=tag;s.pane="devices";
    const d=this.chosen;
    if(s.group&&s.group!==d.type.group)this.resetFilter();
    s.systems.add(d.type.group);
    if(detail||!fromView&&(s.view==="eye"||this.port.focus))this.locate();
    else if(s.cut||s.view==="section")this.setStation(d.anchor["xyz".indexOf(s.axis)]);
    this.sync();
    const current=$("list").querySelector('[aria-pressed="true"]');
    if(current){
      const rect=current.getBoundingClientRect(),outer=$("list").getBoundingClientRect();
      if(rect.top<outer.top||rect.bottom>outer.bottom)$("list").scrollTop+=rect.top-outer.top-outer.height/2;
    }
  }
  locate(){
    const s=this.state,d=this.chosen;
    if(!d)return;
    this.stop();
    if(s.view!=="eye"&&(s.cut||s.view==="section"))this.setStation(d.anchor["xyz".indexOf(s.axis)]);
    if(s.view!=="plan"&&!this.scene.floor.visible)this.scene.update({visible:true});
    const v=this.port;
    if(s.view==="eye"){
      v.fit();s.eye=atDevice(this.scene,d);
    }else if(s.view==="plan"){
      v.fit();this.paint();
      v.magnify(clamp(72/v.k,.4,150));
      const [x,y]=v.screen(d.anchor);
      v.pan((v.w/2-x)*v.zoom,(v.h/2-y)*v.zoom);
    }else{
      // Measure the unzoomed frame. A previous Locate must not influence
      // the next scale. Fit the full aperture guide even after orbiting.
      s.gap=0;v.fit();this.paint();
      const {rise=0,width=0,fov}=d.item;
      let span=Math.max(5,Math.hypot(width,rise)*1.2);
      v.focus=[d.anchor[0],d.anchor[1],d.anchor[2]+rise/2];
      if(fov){
        const {origin,forward}=opticalAxis(d);
        v.focus=origin.map((x,i)=>x+2*forward[i]);
        span=Math.hypot(4.4,8*Math.tan(rad(fov*.5))*Math.hypot(1,9/16));
      }
      const target=Math.max(40,Math.min(v.w,v.h)*.84);
      v.zoom=clamp(target/(span*v.k),.15,500);
    }
    this.redraw();
  }
  level(i){
    this.stop();this.cancel();this.scene.focus(i);
    const s=this.state;s.active=null;
    this.resetFilter();
    this.ports.plan.fit();if(s.solo||this.ports.model.focus)this.ports.model.fit();
    this.sync();
  }
  view(next){
    this.stop();
    const s=this.state;
    if(next==="section"&&s.axis==="z"){s.axis="y";s.station=this.midpoint();}
    if(next!=="plan")this.cancel();
    s.view=next;
    this.sync();
    if(next==="eye")$("map").focus({preventScroll:true});
  }
  range(){
    const {axis,bounds:{b,bottom,top}}=this.state;
    const [lo,hi]=axis==="x"?[b[0],b[2]]:axis==="y"?[b[1],b[3]]:[bottom,top];
    return lo===hi?[lo-1,hi+1]:[lo,hi];
  }
  midpoint(){const [lo,hi]=this.range();return (lo+hi)/2;}
  setStation(v){
    const [lo,hi]=this.range();
    this.state.station=clamp(v,lo,hi);
    $("station").value=(this.state.station-lo)*1000/(hi-lo);
    set("distance",short(this.state.station)+" m");
    this.redraw();
  }
  controls(){
    const {scene,state:s}=this,{doc}=scene,profile=s.view==="section",model=s.view==="model";
    this.root.dataset.view=s.view;
    this.eyes.controls();
    const path=s.view==="eye"&&doc.levels.some((l,i)=>l.visible&&(!s.solo||i===doc.active)&&l.views?.some(v=>v.end));
    $("start-walk").hidden=!path;press($("start-walk"),!!this.walk.current);
    for(const b of this.root.querySelectorAll("[data-scene]"))press(b,b.dataset.scene===s.view);
    for(const b of this.root.querySelectorAll("[data-pane]")){
      press(b,b.dataset.pane===s.pane);$(b.dataset.pane).hidden=b.dataset.pane!==s.pane;
    }
    $("level").replaceChildren(...doc.levels.map((l,i)=>new Option(code(i)+" · "+l.name,i)));
    $("level").value=doc.active;
    $("levels").replaceChildren(...doc.levels.map((l,i)=>{
      const b=document.createElement("button");
      b.textContent=code(i);b.title=l.name+" · "+short(l.z)+" m";b.onclick=()=>this.level(i);
      press(b,i===doc.active);return b;
    }).reverse());
    $("levels").hidden=(!model&&s.view!=="eye")||doc.levels.length<2;
    $("solo").hidden=s.view==="plan";press($("solo"),s.solo);
    $("spin").hidden=!model;
    $("cut").hidden=!model;press($("cut"),s.cut);
    $("slice").hidden=!profile&&(!model||!s.cut);
    $("axis").value=s.axis;$("axis").querySelector('[value="z"]').disabled=profile;
    $("profile").hidden=profile||s.axis==="z";
    $("reverse").hidden=profile;$("band").hidden=s.axis==="z";
    press($("reverse"),!s.reverse);
    for(const el of this.root.querySelectorAll("[data-show]"))el.checked=s[el.dataset.show];
    $("gap").disabled=s.cut||s.solo||!model;
    $("gap").value=s.gap;
    $("gap").nextElementSibling.textContent=($("gap").disabled?0:s.gap)+" m";
    this.setStation(s.station);
    $("undo").disabled=!scene.past.length;$("redo").disabled=!scene.future.length;
    set("title",doc.title);
    const flow=$("flow");
    flow.hidden=!this.ui.stationTags||!doc.site?.sample;
    if(!flow.hidden){
      const path=new URL("../web_strata_studio/?mode=2&view=flow",location.href);
      if(this.ui.stationTags.has(s.active))path.searchParams.set("tag",s.active);
      flow.href=path.href;
      flow.title="Inspect the example placements in Strata Studio";
    }
    set("mode",doc.site?.sample?"Example site":doc.site?"Registered site":"Local grid");
    set("scene",code(doc.active)+"   /   "+scene.floor.name);
    set("mini-title",s.view==="plan"?"Wireframe":"Plan");
    set("mini-code",code(doc.active)+"   /   "+short(scene.floor.z)+" m");
    const n=scene.parts.reduce((n,g,i)=>n+(doc.levels[i].visible&&(!s.solo||i===doc.active)?g.edges:0),0);
    set("count",s.view==="plan"?scene.floor.strokes.length.toLocaleString("en-US")+" paths":n.toLocaleString("en-US")+" model edges");
    set("detail",scene.floor.calibrated?scene.current.devices.length+" placements  /  Z "+short(scene.floor.z)+" m":"Calibrate sheet in editor");
    const site=doc.site;
    set("position",site?"WGS 84   /   "+site.lat.toFixed(6)+"°, "+site.lon.toFixed(6)+"°   /   +Y "+short(site.bearing)+"°":"Grid metres  /  Z up");
    set("hint",this.pending?"Pick an insertion point · Esc cancels":s.view==="eye"?"Drag to look · WASD to move · Q/E for height · Click the plan to reposition":model?"Drag to orbit · Shift-drag to pan · Click a marker to inspect":profile?"Section in metres · Drag to pan · Scroll to zoom":"Drag to pan · Click a device or door to inspect");
    $("pick").hidden=!this.pending;
    $("map").classList.toggle("place",!!this.pending);
    $("map").setAttribute("aria-label",s.view==="model"?"3D site. Use arrow keys to orbit.":profile?"Vertical section":s.view==="eye"?"Eye level. Arrow keys look around, WASD moves, Q and E change height.":"Active floor plan");
  }
  sync(){
    const {state:s,scene}=this;
    if(!this.visible)return;
    if(this.doc!==scene.doc){s.bounds=extents(scene);this.doc=scene.doc;}
    this.controls();
    this.layers();schedule(this);inspect(this);
    this.survey?.sync();this.redraw();
  }
  layers(){
    const {scene,state:s}=this;
    const toggle=(name,checked,action,info="",color="")=>{
      const label=document.createElement("label"),check=document.createElement("input");
      check.type="checkbox";check.checked=checked;
      check.onchange=()=>action(check.checked);
      label.append(check);
      if(color){const key=document.createElement("i");key.className="fac-key";key.style.color=color;label.append(key);}
      label.append(document.createTextNode(name));
      const value=document.createElement("span");value.textContent=info;label.append(value);
      return label;
    };
    $("domains").replaceChildren(...groups.map(k=>toggle(disciplines[k].name,s.systems.has(k),on=>{
      if(on)s.systems.add(k);else s.systems.delete(k);
      if(!on&&s.group===k)this.resetFilter();
      this.sync();
    },scene.parts.reduce((n,g)=>n+g.devices.filter(d=>d.type.group===k).length,0),disciplines[k].color)));
    $("visibility").replaceChildren(...scene.doc.levels.map((l,i)=>toggle(code(i)+"  "+l.name,l.visible,on=>
      this.commit(()=>scene.update({visible:on},i),s.active),short(l.z)+" m")).reverse());
  }
  fit(all=false){
    this.stop();
    if(all)for(const v of Object.values(this.ports))v.fit();
    else if(this.state.view==="eye")this.eyes.reset();
    else this.port.fit();
    this.redraw();
  }
  redraw(){
    if(!this.frame&&this.visible)this.frame=requestAnimationFrame(()=>this.paint());
  }
  paint(){
    this.frame=0;
    if(!this.visible)return;
    const {scene,state:s}=this;
    for(const [id,view,v] of [["map",s.view,this.port],["mini",s.view==="plan"?"model":"plan",this.ports.mini],["profile","section",this.ports.profile]]){
      const el=$(id);
      if(!el.clientHeight||!el.clientWidth)continue;
      const {c,w,h}=context(el);
      if(view==="eye")drawEye(c,w,h,scene,s,v);
      else if(view==="plan"){
        drawFloor(c,w,h,scene,s,v,this.ui.opts,id==="mini");
        if(s.view==="eye")eyePlan(c,v,s);
      }
      else drawModel(c,w,h,scene,s,v,view==="section",id==="map");
    }
    set("pose",this.position());
  }
  position(){
    const s=this.state,{az,el}=s.cam;
    return s.view==="eye"?pose(s):s.view==="model"?((degrees(az)%360+360)%360)+"° AZ   /   "+degrees(el)+"° EL":s.view==="section"?
      s.axis.toUpperCase()+" "+short(s.station)+" m   /   ±"+short(s.width/2)+" m":short(this.port.zoom)+"×";
  }
  async image(){
    const el=$("map"),w=el.clientWidth,h=el.clientHeight,d=4096/Math.max(w,h);
    if(!(d>0&&Number.isFinite(d)))throw Error("Expand the site view before exporting.");
    const out=document.createElement("canvas");out.width=Math.round(w*d);out.height=Math.round(h*d);
    const c=out.getContext("2d");c.scale(d,d);
    const v={...this.port};
    if(this.state.view==="eye")drawEye(c,w,h,this.scene,this.state,v);
    else if(this.state.view==="plan")drawFloor(c,w,h,this.scene,this.state,v,this.ui.opts);
    else drawModel(c,w,h,this.scene,this.state,v,this.state.view==="section");
    const {view,active}=this.state,{doc}=this.scene;
    const title=[doc.title,{eye:"Eye level",model:"3D site",plan:"Plan",section:"Section"}[view],
      code(doc.active),active,doc.site?.sample?"Example":""].filter(Boolean).join("   /   ").toUpperCase();
    const source=(view==="model"||view==="section")?this.survey?.credit():"";
    const chip=(label,y,heading=false)=>{
      c.font=heading?'600 14px "IBM Plex Sans Condensed"':'11px "JetBrains Mono", monospace';
      c.textAlign="left";c.textBaseline="middle";
      c.fillStyle="#080b0eee";c.fillRect(12,y,Math.min(w-24,c.measureText(label).width+24),27);
      c.fillStyle=heading?"#f5f2e8":"#c5dbe5";c.fillText(label,23,y+13.5,w-46);
    };
    chip(title,12,true);
    if(h>112)chip(this.position(),39);
    if(source&&h>166)chip(source,h-76);
    const blob=await new Promise(resolve=>out.toBlob(resolve,"image/png"));
    if(!blob)throw Error("The browser could not create this image.");
    return blob;
  }
  stop(){
    this.walk.end();this.eyes.stop();cancelAnimationFrame(this.motion);
    if(this.motion){
      $("spin").replaceChildren(icon("play"));$("spin").title="Orbit";
      this.motion=0;press($("spin"),false);
    }
  }
  spin(){
    if(this.motion){this.stop();return;}
    let start=performance.now();
    const step=t=>{
      const dt=Math.min(65,t-start);
      if(dt>31){this.state.cam.az+=dt*.0002;start=t;this.redraw();}
      this.motion=requestAnimationFrame(step);
    };
    this.motion=requestAnimationFrame(step);
    $("spin").replaceChildren(icon("pause"));$("spin").title="Pause";press($("spin"),true);
  }
  place(item,index){
    this.view("plan");
    this.pending={item,index};
    this.state.active=null;
    set("place-hint","Place "+item.tag+" on "+code(this.scene.doc.active));
    $("dialog").close();this.sync();
    $("map").scrollIntoView({block:"nearest"});
  }
  cancel(){this.pending=null;}
  pick(x,y,v=this.port,e={}){
    const {scene,state:s}=this;
    const plan=v===this.ports.plan||v===this.ports.mini&&s.view!=="plan";
    if(s.view==="eye"&&v===this.ports.mini){
      [s.eye.x,s.eye.y]=v.world(x,y);
      this.eyes.moved();$("map").focus({preventScroll:true});return;
    }
    if(this.pending&&plan){
      const {item,index}=this.pending;
      let p=v.world(x,y);
      if(!e.altKey&&this.ui.$("snap").getAttribute("aria-pressed")==="true"){
        let nearest=6/v.k;
        for(const path of scene.current.paths){
          if(path.overhead||path.role==="guide")continue;
          for(let j=1;j<path.points.length;j++){
            const q=closest(v.world(x,y),path.points[j-1],path.points[j]);
            const d=distance(q,v.world(x,y));
            if(d<nearest){nearest=d;p=q;}
          }
        }
      }
      this.pending=null;
      this.resetFilter();
      if(this.commit(()=>scene.changeFixture(index,{...item,point:sheet(scene.floor.reg,p)}),item.tag))this.choose(item.tag);
      return;
    }
    let d=nearestMark(v.hits,x,y,plan?9:13);
    if(!d&&plan){
      const p=v.world(x,y);
      let best=5/v.k;
      for(const candidate of scene.current.devices)if(has(s,candidate)){
        for(const line of candidate.plan)for(let j=1;j<line.length;j++){
          const n=distance(p,closest(p,line[j-1],line[j]));
          if(n<best){best=n;d=candidate;}
        }
      }
    }
    if(d)this.choose(d.item.tag,false,true);
    else if(v===this.ports.profile)this.view("section");
    else if(plan&&s.cut&&s.axis!=="z")this.setStation(v.world(x,y)[s.axis==="x"?0:1]);
    else if(v===this.ports.mini)this.view(plan?"plan":"model");
    else {s.active=null;this.sync();}
  }
  zoom(amount,x,y){
    const v=this.port;
    if(this.state.view==="eye")v.zoom=clamp(v.zoom*amount,.58,5);
    else v.magnify(amount,x,y);
    this.redraw();
  }
  configure(){
    const {state:s}=this;
    const on=(id,fn)=>$(id).onclick=fn;
    on("editor",()=>this.close());
    on("dismiss",()=>$("dialog").close());
    on("undo",()=>this.history(false));on("redo",()=>this.history(true));
    on("fit",()=>this.fit());on("spin",()=>this.spin());
    on("start-walk",()=>this.walk.current?this.walk.end():this.walk.start(true));
    on("solo",()=>{this.walk.end();s.solo=!s.solo;this.ports.model.fit();this.sync();});
    on("cut",()=>{s.cut=!s.cut;this.sync();});
    on("reverse",()=>{s.reverse=!s.reverse;this.sync();});
    on("swap",()=>this.view(s.view==="plan"?"model":"plan"));
    on("new",()=>form(this));
    on("cancel",()=>{this.cancel();this.sync();});
    on("export",()=>outputs(this));
    for(const [id,f] of [["plus",1.35],["minus",1/1.35]])on(id,()=>{this.stop();this.zoom(f);});
    for(const b of this.root.querySelectorAll("[data-pane]"))b.onclick=()=>{s.pane=b.dataset.pane;this.sync();};
    for(const b of this.root.querySelectorAll("[data-scene]"))b.onclick=()=>this.view(b.dataset.scene);
    for(const el of this.root.querySelectorAll("[data-show]"))el.onchange=()=>{s[el.dataset.show]=el.checked;this.redraw();};
    $("level").onchange=()=>this.level(+$("level").value);
    $("group").onchange=()=>{
      s.group=$("group").value;
      if(s.group)s.systems.add(s.group);
      if(this.chosen&&!has(s,this.chosen))s.active=null;
      this.sync();
    };
    $("scope").onchange=()=>schedule(this);
    $("search").oninput=()=>schedule(this);
    $("axis").onchange=()=>{
      s.axis=$("axis").value;s.station=this.midpoint();this.ports.section.fit();this.sync();
    };
    $("station").oninput=()=>{
      const [a,b]=this.range();this.setStation(a+(b-a)*$("station").value/1000);
    };
    $("width").onchange=()=>{
      if($("width").checkValidity()&&$("width").value)s.width=+$("width").value;
      $("width").value=s.width;this.redraw();
    };
    $("gap").oninput=()=>{
      s.gap=+$("gap").value;$("gap").nextElementSibling.textContent=s.gap+" m";this.redraw();
    };
    const rotate=(dx,dy)=>{
      s.cam.az+=dx*.007;s.cam.el=clamp(s.cam.el+dy*.005,rad(3),rad(89));this.redraw();
    };
    gestures($("map"),{
      ready:true,interrupt:()=>this.stop(),
      drag:(dx,dy,p,e,pinch)=>{
        if(s.view==="eye")this.eyes.drag(dx,dy,e.shiftKey||pinch);
        else if(s.view==="model"&&!e.shiftKey&&!pinch)rotate(dx,dy);
        else {this.port.pan(dx,dy);this.redraw();}
      },
      start:()=>{if(s.view==="eye")$("map").focus({preventScroll:true});},
      pick:(x,y,e)=>this.pick(x,y,this.port,e),
      zoom:(f,x,y)=>this.zoom(f,x,y),
      fit:()=>this.fit(),
      hover:(x,y)=>{
        const d=nearestMark(this.port.hits,x,y,12);
        $("map").classList.toggle("hover",!!d&&!this.pending);
        $("map").title=d&&!this.pending?d.item.tag+"  /  "+d.type.name:"";
      },
      key:e=>{
        const step={ArrowUp:[0,12],ArrowDown:[0,-12],ArrowLeft:[-12,0],ArrowRight:[12,0]}[e.key];
        if(!step)return false;
        if(s.view==="eye")this.eyes.drag(step[0],-step[1]);
        else if(s.view==="model")rotate(...step);else{this.port.pan(...step);this.redraw();}
        return true;
      }
    });
    for(const id of ["mini","profile"]){
      const el=$(id),v=this.ports[id];
      el.onclick=e=>this.pick(e.offsetX,e.offsetY,v,e);
      el.onkeydown=e=>{if(e.key==="Enter")this.view(id==="profile"?"section":s.view==="plan"?"model":"plan");};
    }
    this.root.addEventListener("keydown",e=>{
      if($("dialog").open||e.defaultPrevented||e.target.matches("input,select,textarea"))return;
      if(e.key==="Escape"){
        if(this.walk.current)this.walk.end();
        else if(this.pending){this.cancel();this.sync();}
        else if(s.active){s.active=null;this.sync();}
        else this.close();
      }else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z")this.history(e.shiftKey);
      else return;
      e.preventDefault();
    });
    new ResizeObserver(()=>this.redraw()).observe($("map").parentElement);
    window.addEventListener("resize",()=>this.redraw());
    document.addEventListener("visibilitychange",()=>{if(document.hidden)this.stop();});
    window.addEventListener("studio-motion",()=>{if(StudioUI.reduced)this.stop();});
  }
}
