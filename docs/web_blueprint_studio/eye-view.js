// Perspective, Z up. The stage uses a free camera. It makes no assumptions
// about collision, access or safe walking paths through arbitrary CAD files.
import {centre,clamp,local,sheet} from "./geometry.js";
import {has} from "./facility-view.js";
import {angle} from "./fixtures.js";
import {marker} from "./marks.js";
import {rad} from "./render.js";
import {depthBuffer} from "./occlusion.js";
import {mono} from "../web_map_studio/atlas.js";

const tau=2*Math.PI;
const degrees=a=>a*180/Math.PI;
const axis=l=>Math.atan2(l.reg.axis[1],l.reg.axis[0]);

export function viewpoint(scene,index=0,end=false){
  const {floor:l,doc,current:g}=scene;
  const saved=end?l.views?.[index]?.end:l.views?.[index],b=g.bounds;
  const [x,y]=saved?local(l.reg,saved.point):[centre(b)[0],b[1]-Math.min(9,Math.max(2,(b[2]-b[0])*.36))];
  const height=saved?.height??Math.min(1.65,Math.max(.05,l.height*.65));
  const yaw=saved?Math.PI/2-rad(saved.turn)+axis(l):0;
  const pitch=rad(saved?.pitch??5);
  return {x,y,height,yaw,pitch,index:saved?index:-1,level:doc.active};
}

export function remember(eye,floor,name){
  return {name,point:sheet(floor.reg,[eye.x,eye.y]),turn:angle(90-degrees(eye.yaw-axis(floor))),
    height:eye.height,pitch:clamp(degrees(eye.pitch),-85,85)};
}

export function atDevice(scene,d){
  const [a,b,z]=d.anchor;
  const h=d.item.rise??0,front=d.heading-(h?Math.PI/2:0),r=h?Math.max(h,d.item.width)*1.25:1.55;
  const height=h?1.65:Math.max(.12,Math.min(1.65,d.item.mount+.45));
  return {x:a+r*Math.cos(front),y:b+r*Math.sin(front),height,index:-1,level:scene.doc.active,
    yaw:-Math.PI/2-front,pitch:Math.atan2(z+.5*h-scene.floor.z-height,r)};
}

export function eyePlan(c,v,s){
  const {x,y,yaw,spread}=s.eye;
  const [u,t]=v.screen([x,y]);
  const r=clamp(v.k*7,16,64);
  const ray=(a,range)=>[u+range*Math.sin(a),t-range*Math.cos(a)];
  const half=spread??.66;
  c.save();c.lineWidth=1.2;
  c.fillStyle="#ffc28933";c.strokeStyle="#ffab65";
  c.beginPath();c.moveTo(u,t);c.lineTo(...ray(yaw-half,r));
  c.arc(u,t,r,yaw-Math.PI/2-half,yaw-Math.PI/2+half);
  c.closePath();c.fill();c.stroke();
  c.beginPath();c.moveTo(u,t);c.lineTo(...ray(yaw,r+6));c.stroke();
  c.fillStyle="#ff7942";c.strokeStyle="#fff3dc";
  c.beginPath();c.arc(u,t,4.2,0,tau);c.fill();c.stroke();c.restore();
}

function grid(c,project,eye,level,w,h,depth){
  const spans=[],step=2,u=step*Math.floor(eye.x/step),v=step*Math.floor(eye.y/step),z=level.z;
  for(let j=-24;j<=24;j+=step){
    spans.push(u+j,v-24,z,u+j,v+24,z,u-24,v+j,z,u+24,v+j,z);
  }
  const {xyz:p,mask}=project(Float64Array.from(spans));
  c.beginPath();c.strokeStyle="#314d5859";c.lineWidth=.74;
  for(let i=0;i<mask.length;i++)if(mask[i]){
    const j=6*i;
    if(depth){depth.wire(c,p,j);continue;}
    c.moveTo((p[j]+1)*w/2,(p[j+1]+1)*h/2);c.lineTo((p[j+3]+1)*w/2,(p[j+4]+1)*h/2);
  }
  c.stroke();
}

function markers(c,hits,w,h){
  const visible=[];
  hits.sort((a,b)=>Number(b.on)-Number(a.on)||a.depth-b.depth);
  c.font="10.5px "+mono;c.textAlign="left";c.textBaseline="middle";
  const labels=[];
  for(const hit of hits){
    const {x,y,depth,d,on}=hit;
    if(!on&&visible.some(p=>(x-p.x)**2+(y-p.y)**2<360))continue;
    const size=on?7:clamp(20/depth,3.4,6.5);
    marker(c,d,x,y,size,on,false);
    visible.push(hit);
    if(!on&&(depth>10||labels.length>7||d.type.group==="opening"))continue;
    const text=d.item.tag+"   "+depth.toFixed(1)+" m";
    const width=Math.min(w-30,c.measureText(text).width+14);
    const left=clamp(x+16,6,w-width-6),top=clamp(y-33,8,h-30);
    if(labels.some(([u,v,r])=>left<u+r+2&&left+width>u-2&&Math.abs(v-top)<23))continue;
    labels.push([left,top,width]);
    c.strokeStyle=d.type.color;c.lineWidth=1;
    c.beginPath();c.moveTo(x,y);c.lineTo(left,top+18);c.stroke();
    c.fillStyle="#070c11ef";c.fillRect(left,top,width,20);
    c.fillStyle=d.type.color;c.fillRect(left,top,2,20);
    c.fillStyle="#eef7f8";c.fillText(text,left+8,top+10,width-12);
  }
  return visible;
}

export function drawEye(c,w,h,scene,s,v){
  const {doc,parts,kernel}=scene,id=doc.active,l=scene.floor,eye=s.eye;
  const focal=eye.fov?w/(2*Math.tan(rad(eye.fov)/2)):Math.max(w*.52,h*.66)*clamp(v.zoom,.58,5);
  const z=l.z+eye.height,point=[eye.x,eye.y,z],hx=w/(2*focal),hy=h/(2*focal);
  eye.spread=Math.atan(hx);
  const project=xyz=>kernel.perspective(xyz,point,eye.yaw,eye.pitch,hx,hy,.06,140);
  const gradient=c.createLinearGradient(0,0,0,h);
  gradient.addColorStop(0,"#081015");gradient.addColorStop(.56,"#0c171e");gradient.addColorStop(1,"#071016");
  c.fillStyle=gradient;c.fillRect(0,0,w,h);
  const hits=[];
  const order=doc.levels.map((l,i)=>i).filter(i=>doc.levels[i].visible&&(!s.solo||i===id));
  const depth=s.xray?null:depthBuffer(scene,order,point,eye,hx,hy,w,h);
  grid(c,project,eye,l,w,h,depth);
  order.sort((a,b)=>Math.abs(b-id)-Math.abs(a-id));
  for(const i of order){
    const g=parts[i],active=i===id;
    const {xyz:p,mask}=project(g.xyz);
    const pens=new Map();
    function segment(j,color,weight,alpha,always=false){
      if(!mask[j])return;
      const k=6*j,dist=Math.min(p[k+2],p[k+5]);
      const band=dist<4?0:dist<8?1:dist<14?2:dist<25?3:4;
      const key=color+"/"+alpha+"/"+weight+"/"+band;
      let pen=pens.get(key);
      if(!pen){
        pen={path:new Path2D(),color,width:weight*[1.28,1.14,1,.86,.76][band],
          alpha:alpha*[1,.87,.69,.43,.21][band]};
        pens.set(key,pen);
      }
      if(depth&&!always){depth.wire(pen.path,p,k);return;}
      pen.path.moveTo((p[k]+1)*w/2,(p[k+1]+1)*h/2);
      pen.path.lineTo((p[k+3]+1)*w/2,(p[k+4]+1)*h/2);
    }
    const l=doc.levels[i];
    for(let j=0;j<g.structure;j++){
      if(!mask[j])continue;
      const wire=l.strokes[g.owners[j]];
      segment(j,wire.detail?"#92bfd1":"#d9eef5",wire.detail?.86:1.26,active?wire.detail?.8:1:.28);
    }
    const anchors=[];
    for(const d of g.devices){
      if(!has(s,d)||d.item.tag===eye.source)continue;
      const on=s.active===d.item.tag;
      for(let j=d.first;j<d.first+d.count;j++)segment(j,on?"#fff3da":d.type.color,on?1.75:1.17,active?1:.27,on);
      if(on||active&&s.markers)anchors.push(d);
    }
    c.save();
    for(const pen of pens.values()){
      c.strokeStyle=pen.color;c.lineWidth=pen.width;c.globalAlpha=pen.alpha;c.stroke(pen.path);
    }
    c.restore();
    const points=Float64Array.from(anchors.flatMap(({anchor:a,item})=>{
      const q=[a[0],a[1],a[2]+(item.rise??0)*.5];
      return [...q,...q];
    }));
    const projected=project(points);
    for(let j=0;j<anchors.length;j++)if(projected.mask[j]){
      const d=anchors[j],a=projected.xyz,k=6*j;
      const x=(a[k]+1)*w/2,y=(a[k+1]+1)*h/2;
      const distance=Math.hypot(eye.x-points[k],eye.y-points[k+1],z-points[k+2]);
      const on=d.item.tag===s.active;
      if(on||distance<17&&(!depth||depth.visible(x,y,1/a[k+2])))hits.push({d,i,on,x,y,depth:distance});
    }
  }
  v.hits=markers(c,hits,w,h);
  v.w=w;v.h=h;
  if(!order.length){
    c.fillStyle="#e2edf2";c.font="13px "+mono;c.textAlign="center";
    c.fillText("No visible levels. Check Layers.",w/2,h/2);
  }
}

export function pose(s){
  const e=s.eye;
  return Math.round(angle(degrees(e.yaw)))%360+"°   /   "+e.height.toFixed(2)+" m EYE   /   "+Math.round(degrees(e.spread??.66)*2)+"° FOV";
}

export class EyeControls{
  constructor(host){
    this.host=host;
    const {$,state:s}=host;
    const keys=this.keys=new Set();
    $("xray").onclick=()=>{s.xray=!s.xray;this.controls();host.redraw();};
    $("stops").onchange=()=>{
      if($("stops").value!=="-1")this.reset(+$("stops").value);
      $("map").focus({preventScroll:true});
    };
    $("save-stop").onclick=()=>this.save();
    const move=e=>{
      const key=e.key.toLowerCase();
      if(s.view!=="eye"||e.altKey||e.metaKey||e.ctrlKey||!["w","a","s","d","q","e"].includes(key))return;
      e.preventDefault();this.press(key);
    };
    $("map").addEventListener("keydown",move);
    $("map").addEventListener("keyup",e=>keys.delete(e.key.toLowerCase()));
    $("map").addEventListener("blur",()=>this.stop());
    for(const b of host.root.querySelectorAll("[data-step]")){
      const key=b.dataset.step;
      b.onpointerdown=e=>{
        if(e.button!==0)return;
        b.setPointerCapture(e.pointerId);e.preventDefault();this.press(key);
      };
      b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>keys.delete(key);
      b.onclick=e=>{if(!e.detail)this.step(key,.5);};
    }
    window.addEventListener("blur",()=>this.stop());
  }
  controls(){
    const {$,state:s,scene}=this.host;
    const active=s.view==="eye";
    $("xray").setAttribute("aria-pressed",String(!!s.xray));
    $("xray").hidden=$("steps").hidden=$("stops").hidden=$("save-stop").hidden=!active;
    if(!active)return;
    if(s.eye?.level!==scene.doc.active)this.reset();
    const views=scene.floor.views??[];
    $("stops").replaceChildren(new Option("Free camera","-1"),...views.map((v,i)=>new Option(v.name,i)));
    $("stops").value=s.eye.index;
  }
  reset(index=0){
    const {scene,state:s,ports,$}=this.host;
    this.host.walk?.end();s.eye=viewpoint(scene,index);ports.eye.fit();
    $("stops").value=s.eye.index;
    this.host.redraw();
  }
  moved(){
    const {state:s,$}=this.host;
    this.host.walk?.end();
    if(s.eye.index!==-1){s.eye.index=-1;$("stops").value="-1";}
    this.host.redraw();
  }
  drag(dx,dy,pan=false){
    const e=this.host.state.eye;
    if(pan){
      e.x-=.012*dx*Math.cos(e.yaw);e.y+=.012*dx*Math.sin(e.yaw);
      e.height=clamp(e.height+dy*.008,.05,1000);
    }else{
      e.yaw=(e.yaw+dx*.005)%tau;
      e.pitch=clamp(e.pitch-dy*.004,-rad(85),rad(85));
    }
    this.moved();
  }
  step(key,delta){
    const e=this.host.state.eye;
    const angle=e.yaw+("ad".includes(key)?Math.PI/2:0);
    const d="asq".includes(key)?-delta:delta;
    if("qe".includes(key))e.height=clamp(e.height+d,.05,1000);
    else{e.x+=Math.sin(angle)*d;e.y+=Math.cos(angle)*d;}
    this.moved();
  }
  press(key){
    this.host.walk?.end();
    if(this.keys.has(key))return;
    this.keys.add(key);
    this.step(key,.105);
    if(this.motion)return;
    let last=performance.now();
    const frame=time=>{
      this.motion=0;
      if(!this.keys.size||!this.host.visible||this.host.state.view!=="eye")return;
      const dist=clamp((time-last)*.0032,0,.17);last=time;
      for(const k of this.keys)this.step(k,dist/Math.sqrt(this.keys.size));
      this.motion=requestAnimationFrame(frame);
    };
    this.motion=requestAnimationFrame(frame);
  }
  stop(){
    this.keys.clear();cancelAnimationFrame(this.motion);this.motion=0;
  }
  save(){
    const {host}=this,{$,scene,state:s}=host,l=scene.floor,views=l.views??[],index=s.eye.index;
    const prev=views[index];
    host.modal("Eye level viewpoint",`<form id="fac-viewpoint">
      <label>Name<input id="fac-view-name" maxlength="64" required></label>
      <div class="pair"><label>Eye height (m)<input id="fac-height" type="number" step="any" min=".05" max="1000" required></label>
      <label>Pitch (°)<input id="fac-pitch" type="number" step="any" min="-85" max="85" required></label></div>
      <label id="fac-end-row">Walkthrough<select id="fac-walk-end"></select></label>
      <p id="fac-walk-note">The viewpoint belongs to this sheet. Save the project to keep it.</p>
      <div class="row"><button type="button" class="delete" id="fac-forget">Remove</button>
        <button class="primary" type="submit">Save viewpoint</button></div></form>`);
    $("view-name").value=prev?.name??"View "+(views.length+1);
    $("height").value=s.eye.height.toFixed(3);
    $("pitch").value=degrees(s.eye.pitch).toFixed(3);
    $("forget").hidden=!prev;
    const end=$("walk-end");
    end.append(new Option(prev?.end?"Keep endpoint":"Save as viewpoint","-1"));
    if(prev?.end)end.append(new Option("Remove endpoint","-2"));
    views.forEach((v,i)=>{
      if(i!==index)end.append(new Option((v.end?"Replace end of ":"Set as end of ")+v.name,String(i)));
    });
    $("end-row").hidden=end.options.length<2;
    end.onchange=()=>{
      const endpoint=+end.value>=0;
      $("view-name").disabled=endpoint;
      $("forget").hidden=!prev||endpoint;
      $("walk-note").textContent=endpoint?"The camera will move in a straight line from the saved view to this position. Check the path for obstructions.":
        "The viewpoint belongs to this sheet. Save the project to keep it.";
    };
    const apply=(views,id)=>{
      if(host.commit(()=>scene.update({views}),s.active)){
        $("dialog").close();this.reset(id);host.sync();
      }
    };
    $("forget").onclick=()=>apply(views.filter((v,i)=>i!==index),0);
    $("viewpoint").onsubmit=e=>{
      e.preventDefault();
      const name=$("view-name").value.trim(),all=views.slice();
      const eye={...s.eye,height:$("height").valueAsNumber,pitch:rad($("pitch").valueAsNumber)};
      if(+end.value>=0){
        const id=+end.value,{point,turn,height,pitch}=remember(eye,l,name);
        all[id]={...all[id],end:{point,turn,height,pitch}};
        apply(all,id);return;
      }
      if(!name||views.some((v,i)=>i!==index&&v.name.toLowerCase()===name.toLowerCase()))return host.fail("Choose a unique name on this level.");
      if(!prev&&views.length>=64)return host.fail("Use up to 64 viewpoints per level.");
      const id=prev?index:views.length;
      all[id]=remember(eye,l,name);
      if(prev?.end&&end.value==="-1")all[id].end=prev.end;
      apply(all,id);
    };
  }
}
