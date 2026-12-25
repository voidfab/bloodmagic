// Orthographic site views share one set of metric vertices, masks and
// identifiers. Only the exploded view applies a display gap.
import {box,centre,extend,closed,code,clamp,rect} from "./geometry.js";
import {mono,display} from "../web_map_studio/atlas.js";
import {drawPlan,nice} from "./render.js";
import {drawRoutes} from "./site-routes.js";
import {lensFrame} from "./fixtures.js";
import {marker} from "./marks.js";

const orange="#ff824d",ink="#eaf3f5",steel="#93afbd",night="#091015";
export const groups=Object.freeze(["opening","security","smart","network","sensor","safety"]);
export const has=(state,d)=>state.systems.has(d.type.group)&&(!state.group||d.type.group===state.group);
export function extents(scene){
  const b=box();
  let bottom=Infinity,top=-Infinity;
  scene.parts.forEach((g,i)=>{
    const f=scene.doc.levels[i];
    if(!f.visible)return;
    for(let k=0;k<g.xyz.length;k+=3){
      extend(b,[g.xyz[k],g.xyz[k+1]]);
      bottom=Math.min(bottom,g.xyz[k+2]);top=Math.max(top,g.xyz[k+2]);
    }
  });
  if(!Number.isFinite(b[0])){
    const {z,height}=scene.floor;
    return {b:scene.current.bounds,bottom:z,top:z+height};
  }
  return {b,bottom,top};
}

export function plane(state){
  const {axis,station,reverse}=state,s=reverse?-1:1;
  return [axis==="x"?s:0,axis==="y"?s:0,axis==="z"?s:0,station*s];
}
export function cuts(state,profile){
  if(!state.cut&&!profile)return [];
  const p=plane(state);
  if(!profile||state.axis==="z")return [p];
  const [x,y,z,t]=p,r=state.width/2;
  return [[x,y,z,t+r],[-x,-y,-z,-t+r]];
}
const within=([x,y,z],planes)=>planes.every(([u,v,w,k])=>x*u+y*v+z*w<=k+1e-7);
export function modelView(scene,state,v,w,h,profile=false){
  const {b,bottom,top}=state.bounds,cam=state.cam;
  const az=profile?(state.axis==="x"?Math.PI/2:0):cam.az;
  const el=profile?0:cam.el;
  const matrix=scene.kernel.project3d(Float64Array.of(1,0,0,0,1,0,0,0,1),az,el);
  const project=(x,y,z)=>[x*matrix[0]+y*matrix[3]+z*matrix[6],x*matrix[1]+y*matrix[4]+z*matrix[7]];
  const visible=scene.doc.levels.map((l,i)=>({i,l,g:scene.parts[i]})).filter(({l,i})=>
    l.visible&&(!state.solo||i===scene.doc.active)).sort((a,b)=>a.l.z-b.l.z);
  const gap=profile||state.cut||state.solo?0:state.gap;
  let [x,y]=centre(b);
  let lo=bottom,hi=top+gap*Math.max(0,visible.length-1);
  let length=Math.max(.5,b[2]-b[0]),depth=Math.max(.5,b[3]-b[1]);
  if(state.solo){
    const a=scene.current.bounds;
    [x,y]=centre(a);
    length=Math.max(.5,a[2]-a[0]);depth=Math.max(.5,a[3]-a[1]);
    lo=scene.floor.z;hi=lo+scene.floor.height;
  }
  const planes=cuts(state,profile),key=planes.join("/");
  const layers=visible.map(({i,l,g},rank)=>{
    const cache=profile?"profileCut":"modelCut";
    if(!g[cache]||g[cache].key!==key){
      const clipped=planes.length?scene.kernel.clip(g.xyz,planes):{xyz:g.xyz,mask:null};
      g[cache]={...clipped,key};
    }
    const {xyz,mask}=g[cache];
    const coords=scene.kernel.project3d(xyz,az,el);
    const dz=rank*gap,dy=-dz*Math.cos(el);
    return {i,l,g,dz,dy,coords,mask,xyz};
  });
  const strip=profile&&v.strip;
  // Keep the small section readable without exaggerating elevations.
  if(strip){
    let a=Infinity,b=-Infinity;
    for(const {xyz:p,mask} of layers)for(let j=0;j<p.length;j+=6){
      if(mask&&!mask[j/6])continue;
      a=Math.min(a,p[j+2],p[j+5]);b=Math.max(b,p[j+2],p[j+5]);
    }
    if(b-a>1){lo=a;hi=b;}
  }
  if(hi-lo<.1)hi=lo+1;
  const [cx,cy]=project(x,y,(lo+hi)/2);
  const dia=Math.hypot(length,depth);
  const width=profile?(state.axis==="x"?depth:length):dia;
  const height=profile?(hi-lo)+(strip?.02:.06)*width:dia*Math.sin(el)+(hi-lo)*Math.cos(el);
  const pad=strip?12:profile?Math.min(35,h*.1):Math.min(40,h*.074);
  v.frame(w,h,[cx-width/2,cy-height/2,cx+width/2,cy+height/2],Math.min(w*.095,102),pad);
  if(v.focus){
    const [a,d]=project(...v.focus);
    v.x=w/2+v.dx-a*v.k;v.y=h/2+v.dy-d*v.k;
  }
  const screen=(x,y,z)=>v.screen(project(x,y,z));
  const center=[x,y,(lo+hi)/2];
  return {w,h,az,el,v,project,screen,matrix,center,planes,layers,profile,gap};
}
function caption(c,text,x,y,color=steel,align="left",size=10){
  c.font=size+"px "+mono;c.fillStyle=color;c.textBaseline="middle";c.textAlign=align;c.fillText(text,x,y);
}
function rule(c,p,q,stroke,width=1){
  c.strokeStyle=stroke;c.lineWidth=width;c.beginPath();c.moveTo(...p);c.lineTo(...q);c.stroke();
}
function backdrop(c,w,h){
  const g=c.createLinearGradient(0,0,0,h);
  g.addColorStop(0,"#080d11");g.addColorStop(.6,"#0c151b");g.addColorStop(1,"#091015");
  c.fillStyle=g;c.fillRect(0,0,w,h);
}
function datumGrid(c,fm,state){
  const {profile,screen,v,center:[x,y]}=fm;
  const step=nice(90/v.k),x0=Math.round(x/step)*step,y0=Math.round(y/step)*step;
  const z=state.bounds.bottom;
  const n=Math.min(140,Math.ceil(Math.max(fm.w,fm.h)/v.k/step*1.75));
  if(profile){
    for(let j=-n;j<=n;j++){
      const y=v.y-step*j*v.k;
      rule(c,[0,y],[fm.w,y],"#25343c",.75);
      rule(c,[v.x-step*j*v.k,0],[v.x-step*j*v.k,fm.h],"#1b2a31",.7);
    }
    return;
  }
  for(let i=-n;i<=n;i++){
    const a=i*step,m=n*step;
    const color=i%5?"#16252d":"#213640";
    rule(c,screen(x0+a,y0-m,z),screen(x0+a,y0+m,z),color,.7);
    rule(c,screen(x0-m,y0+a,z),screen(x0+m,y0+a,z),color,.7);
  }
}
function polygon(c,vertices,fill,outline=null){
  c.beginPath();
  for(const p of vertices)c.lineTo(...p);
  c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}
  if(outline){c.strokeStyle=outline;c.lineWidth=1;c.stroke();}
}
function cuttingGuide(c,fm,state){
  const {b:[x,y,u,v],bottom,top}=state.bounds;
  const {axis,station:s}=state;
  const points=axis==="z"?rect(x-3,y-3,u+3,v+3).map(p=>[...p,s]):
    axis==="x"?rect(y-3,bottom-1,v+3,top+1).map(([y,z])=>[s,y,z]):
    rect(x-3,bottom-1,u+3,top+1).map(([x,z])=>[x,s,z]);
  c.setLineDash([5,4]);
  polygon(c,points.map(p=>fm.screen(...p)),"#fb713514","#ff976baf");
  c.setLineDash([]);
}
function structure(c,fm,layer,active,state,focus){
  const {l,g,dy,dz,mask,coords:p}=layer,{v,profile,screen}=fm;
  const emphasized=active&&!state.solo&&!profile;
  if(state.decks&&!profile&&!fm.planes.length)for(const path of g.paths){
    if(path.role!=="deck"||!closed(path.points))continue;
    polygon(c,path.points.map(a=>screen(...a,l.z+dz)),emphasized?"#492715d1":"#12222cc2");
  }
  // Local coordinates are transformed once per layer. Start and finish each
  // pass as a single stroke to avoid pools of ink at shared nodes.
  c.save();c.translate(v.x,v.y+dy*v.k);c.scale(v.k,v.k);
  const pens=[new Path2D(),new Path2D(),new Path2D()];
  for(let j=0;j<g.structure;j++){
    if(mask&&!mask[j])continue;
    const s=l.strokes[g.owners[j]],k=j*6;
    const pen=s.detail?(s.overhead?0:1):2;
    pens[pen].moveTo(p[k],p[k+1]);pens[pen].lineTo(p[k+3],p[k+4]);
  }
  const colors=emphasized?["#f6894c92","#ffab6acc","#ff8c4d"]:
    profile?["#7eb5cdc2","#a3cbdb","#dcf4ff"]:["#84acbc68","#96c1d3a6","#c4e3eeda"];
  const widths=emphasized?[.8,1.03,1.45]:[.69,.86,1.12];
  const detail=Math.min(1,Math.max(.56,v.k/19));
  for(let i=0;i<3;i++){
    c.globalAlpha=(focus&&!active?.37:1)*(i<2?detail:1);
    c.strokeStyle=colors[i];c.lineWidth=widths[i]/v.k;c.stroke(pens[i]);
  }
  c.globalAlpha=1;
  for(const d of g.devices){
    if(!has(state,d))continue;
    const on=d.item.tag===state.active;
    c.strokeStyle=on?"#fff8de":d.type.color;
    c.globalAlpha=on?1:!active&&!profile?.42:.94;
    c.lineWidth=(on?2:1.08)/v.k;c.beginPath();
    for(let j=d.first;j<d.first+d.count;j++){
      if(mask&&!mask[j])continue;
      const k=j*6;
      c.moveTo(p[k],p[k+1]);c.lineTo(p[k+3],p[k+4]);
    }
    c.stroke();
  }
  c.restore();
}
function showLens(c,fm,scene,d,dz){
  const frame=lensFrame(d);
  const {xyz,mask}=fm.planes.length?scene.kernel.clip(frame,fm.planes):{xyz:frame};
  c.save();
  for(const rays of [true,false]){
    c.setLineDash(rays?[6,4]:[]);c.beginPath();
    const pt=i=>fm.screen(xyz[i],xyz[i+1],xyz[i+2]+dz);
    for(let i=rays?0:6;i<xyz.length;i+=12){
      if(mask&&!mask[i/6])continue;
      c.moveTo(...pt(i));c.lineTo(...pt(i+3));
    }
    c.strokeStyle="#15120be6";c.lineWidth=rays?2.7:3.3;c.stroke();
    c.strokeStyle=rays?"#ffbb7e":"#ffda97";c.lineWidth=rays?1.1:1.55;c.stroke();
  }
  c.restore();
}
function callout(c,x,y,d,fm){
  const {w,h}=fm;
  if(x<0||x>w||y<0||y>h||w<258||h<152)return;
  const a=d.item.tag+"   /   "+d.type.name.toUpperCase();
  c.font="600 13px "+display;
  const width=Math.min(w-22,Math.ceil(c.measureText(a).width)+24);
  const left=x+width+55>w;
  const u=clamp(x+(left?-35-width:35),10,w-width-10);
  const t=clamp(y+(y<105?46:-71),34,h-58);
  c.strokeStyle=d.type.color;c.lineWidth=1.1;
  c.beginPath();c.moveTo(x,y);c.lineTo(x+(left?-22:22),t+13);c.lineTo(left?u+width:u,t+13);c.stroke();
  c.fillStyle="#090e12f5";c.fillRect(u,t,width,27);
  c.fillStyle=d.type.color;c.fillRect(u,t,3,27);
  c.textAlign="left";c.textBaseline="middle";c.fillStyle=ink;c.fillText(a,u+11,t+14,width-18);
}
function pins(c,fm,state,active,scene){
  const hits=[];
  for(const {i,g,dz} of fm.layers){
    for(const d of g.devices){
      const on=d.item.tag===state.active;
      if(!has(state,d)||(!on&&i!==active&&!state.group&&!fm.profile)||!within(d.anchor,fm.planes))continue;
      if(on&&d.item.fov&&!fm.v.strip)showLens(c,fm,scene,d,dz);
      const [a,b,z]=d.anchor,[x,y]=fm.screen(a,b,z+dz);
      if(x<0||x>fm.w||y<0||y>fm.h)continue;
      if(!on&&d.type.group==="opening"&&!state.group)continue;
      hits.push({x,y,d,on,i});
    }
  }
  hits.sort((a,b)=>Number(b.on)-Number(a.on)||Number(b.i===active)-Number(a.i===active));
  const placed=[],r=clamp(fm.v.k*.29,3.2,7.5);
  for(const p of hits){
    const {x,y,d,on}=p;
    if(!on&&!state.markers)continue;
    if(!on&&placed.some(q=>(q.x-x)**2+(q.y-y)**2<(r*3.6)**2))continue;
    placed.push(p);
    const a=d.aim-fm.az;
    marker(c,{...d,aim:Math.atan2(Math.sin(a)*Math.sin(fm.el),Math.cos(a))},x,y,on?7:r,on);
  }
  const selected=placed.find(p=>p.on);
  if(selected&&!fm.v.strip)callout(c,selected.x,selected.y,selected.d,fm);
  return placed;
}
function levelGuides(c,fm,state,active){
  const {w,screen,layers,profile}=fm;
  if(!profile)return;
  const [x,y]=centre(state.bounds.b);
  let prev=-1e12;
  for(const {l,i} of layers.slice().reverse()){
    const h=screen(x,y,l.z)[1];
    if(h-prev<14||h<7||h>fm.h-7)continue;
    prev=h;
    const color=i===active?orange:"#87b3c6";
    c.setLineDash([6,4]);rule(c,[w*.06,h],[w-54,h],color+"74",.8);c.setLineDash([]);
    caption(c,code(i),13,h,color);caption(c,Number(l.z.toFixed(2))+" m",w-10,h,color,"right");
  }
}
function scaleBar(c,v,h){
  const step=nice(83/v.k);
  const x=19,y=h-17,t=x+step*v.k;
  c.fillStyle="#090f14cd";c.fillRect(x-7,y-25,t-x+15,31);
  rule(c,[x,y],[t,y],ink);rule(c,[x,y],[x,y-5],ink);rule(c,[t,y],[t,y-5],ink);
  caption(c,Number(step.toPrecision(4))+" m",x,y-14,ink);
}
export function drawModel(c,w,h,scene,state,v,profile=false,decoration=true){
  backdrop(c,w,h);
  const fm=modelView(scene,state,v,w,h,profile);
  const {doc}=scene;
  datumGrid(c,fm,state);
  state.ground?.draw(c,fm,state);
  drawRoutes(c,fm,state,scene);
  if(state.cut&&!profile)cuttingGuide(c,fm,state);
  for(const l of fm.layers)structure(c,fm,l,l.i===doc.active,state,!!state.active);
  levelGuides(c,fm,state,doc.active);
  v.hits=pins(c,fm,state,doc.active,scene);
  if(decoration&&h>170)scaleBar(c,v,h);
  if(!fm.layers.length)caption(c,"No visible levels. Check Layers.",w/2,h/2,ink,"center",13);
  v.last=fm;
  return fm;
}
export function drawFloor(c,w,h,scene,state,v,options,mini=false){
  if(!mini&&scene.doc.context&&!v.base){
    const bounds=scene.current.bounds.slice();
    for(const r of scene.doc.context)if(r.kind==="boundary"?state.parcel:state.services){
      for(const p of r.points)extend(bounds,p);
    }
    v.base=bounds;
  }
  drawPlan(c,w,h,scene,v,{...options,selected:-1,under:false,datum:false,dim:!mini,compact:mini,
    systems:{filter:d=>has(state,d),markers:state.markers&&!mini,active:state.active,labels:!mini}});
  if(!mini)drawRoutes(c,{w,h,planes:[],screen:(x,y)=>v.screen([x,y])},state,scene,true);
  if(state.view!=="eye"&&(state.cut||state.view==="section")&&state.axis!=="z"){
    const [x,y]=v.screen([state.station,state.station]),along=state.axis==="y";
    c.setLineDash([6,3]);rule(c,along?[0,y]:[x,0],along?[w,y]:[x,h],orange,1.2);c.setLineDash([]);
    if(!mini)caption(c,"A",along?10:x,along?y-10:14,orange);
  }
}
