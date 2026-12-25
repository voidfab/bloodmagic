import {nearestMark} from "./marks.js";
import {distance,closest,closed,local,sheet,clamp} from "./geometry.js";
import {dimension,format} from "./render.js";
import {mono} from "../web_map_studio/atlas.js";

const hints={
  select:"Drag to pan or orbit · Scroll to zoom · Pick a line to edit",
  trace:"Pick the first point of your trace.",
  measure:"Pick the start of a measurement.",
  scale:"Pick the start of a known length on the plan.",
  align:"Pick the common origin for this level."
};

export function nearest(paths,p,radius,skip=-1){
  let vertex=null,edge=null,best=radius,second=radius;
  for(const {points,id} of paths){
    if(id===skip)continue;
    for(let j=0;j<points.length;j++){
      const q=points[j];
      if(Math.abs(q[0]-p[0])<=best&&Math.abs(q[1]-p[1])<=best){
        const d=distance(p,q);
        if(d<=best){best=d;vertex={point:q,id,j,kind:"Vertex",d};}
      }
      if(!j||vertex)continue;
      const a=points[j-1];
      if(p[0]<Math.min(q[0],a[0])-second||p[0]>Math.max(q[0],a[0])+second||
         p[1]<Math.min(q[1],a[1])-second||p[1]>Math.max(q[1],a[1])+second)continue;
      const b=closest(p,a,q),d=distance(p,b);
      if(d<=second){second=d;edge={point:b,id,kind:"Edge",d};}
    }
  }
  return vertex||edge;
}

export class Editor{
  constructor(ui){
    this.ui=ui;
    this.snap=true;
    this.reset();
  }
  reset(){
    this.draft=[];this.provisional=null;this.preview=null;this.drag=null;this.tool="select";this.measurement=null;
    this.ui.set("pointer","");
    this.ui.$("plan").removeAttribute("data-handle");
  }
  startTool(tool){
    this.reset();this.tool=tool;
    this.ui.select(-1);
    this.refresh();
  }
  refresh(){
    const {all,$,press,set,show,scene,opts,profile}=this.ui;
    const n=this.draft.length,t=this.tool;
    const tracing=t==="trace";
    for(const b of all("button[data-tool]"))press(b,b.dataset.tool===t);
    $("plan").toggleAttribute("data-draw",t!=="select");
    show("traceActions",tracing&&n>0);
    show("cancel",t!=="select");
    show("quickRole",tracing);
    document.body.dataset.drawingTool=t;
    show("counts",t==="select");
    $("finish").disabled=n<(profile==="post"?1:2);
    $("closePath").disabled=n<3||profile==="post";
    let msg=hints[t];
    if(t==="select"&&opts.selected>=0)msg="Drag a square to move a vertex · Delete removes the path";
    if(tracing)msg=(n?n+" points · "+(matchMedia("(pointer:coarse)").matches?"Tap Finish to keep":"Enter to finish · Shift locks an axis"):profile==="post"?"Pick a column location.":"Trace "+profile+" · Pick the first point");
    if(n&&t==="scale")msg="Pick the other end of the known length.";
    if(n&&t==="align")msg="Pick a second point along the positive X axis.";
    if(n&&t==="measure")msg=n<2?"Pick the end point.":(scene.floor.calibrated?"Distance ":"Approx. ")+dimension(this.measurement,scene.doc.units,4)+" · Pick again to start over";
    if(!scene.floor.calibrated&&t==="select"&&opts.selected<0)msg="Approximate scale · Use Scale to set a known dimension.";
    set("prompt",msg);
  }
  hit(x,y,onlySelected=false){
    const {scene,plan,opts}=this.ui;
    const items=scene.current.paths.filter(s=>s.id===opts.selected||(!onlySelected&&!s.overhead));
    return nearest(items,plan.world(x,y),8/plan.k);
  }
  location(x,y,e={}){
    const {scene,plan,opts}=this.ui;
    const p=plan.world(x,y),skip=this.drag?.id;
    let point=p,kind="";
    if(this.snap&&!e.altKey){
      const radius=9/plan.k;
      const here=nearest(scene.current.paths,p,radius,skip);
      const below=opts.under&&scene.doc.active>0&&nearest(scene.parts[scene.doc.active-1].paths,p,radius);
      const hit=below&&(!here||below.d<here.d)?below:here;
      if(hit){point=hit.point;kind=hit.kind;}
      else if(!scene.floor.reference&&this.tool!=="scale"&&this.tool!=="align"){
        const s=plan.step,q=p.map(t=>Math.round(t/s)*s);
        if(distance(p,q)<5/plan.k){point=q;kind="Grid";}
      }
      if(this.tool==="trace"&&this.draft.length>=3&&distance(p,this.draft[0])<radius){
        point=this.draft[0];kind="Close";
      }
    }
    if(e.shiftKey&&this.draft.length&&this.tool==="trace"){
      const a=this.draft.at(-1);
      point=Math.abs(a[0]-point[0])<Math.abs(a[1]-point[1])?[a[0],point[1]]:[point[0],a[1]];
      kind="Axis";
    }
    return {point,kind};
  }
  hover(x,y,e){
    const {scene,$,set,plan,opts}=this.ui;
    const drawing=this.tool!=="select"||this.drag;
    if(!drawing&&opts.selected>=0)$("plan").toggleAttribute("data-handle",this.hit(x,y,true)?.j!==undefined);
    this.preview=drawing?this.location(x,y,e):null;
    const p=this.preview?.point||plan.world(x,y),kind=this.preview?.kind;
    const u=scene.doc.units;
    set("pointer",(kind?kind+" · ":"")+format(p[0],u,3)+"  /  "+dimension(p[1],u,3));
    if(drawing)this.ui.overlay();
  }
  pick(x,y,e){
    const {select,scene,change,scale,warn,redraw}=this.ui;
    if(this.tool==="select"){
      const d=nearestMark(this.ui.plan.hits,x,y);
      if(d&&!e.altKey)this.ui.openFacility(d.item.tag);
      else select(this.hit(x,y)?.id??-1);
      return;
    }
    if(this.tool==="measure"&&this.draft.length===2){this.draft=[];this.measurement=null;}
    const {point,kind}=this.location(x,y,e);
    if(this.tool==="trace"&&kind==="Close"){this.finish(true);return;}
    if(this.draft.length&&distance(point,this.draft.at(-1))<1e-10){
      if(this.tool==="trace"&&this.draft.length>1)this.finish();
      else warn("Pick a different point.");
      return;
    }
    if(this.draft.length>=120000){warn("Trace limit reached. Finish this path.");return;}
    this.draft.push(point);this.preview=null;
    if(this.draft.length===2){
      const {reg}=scene.floor;
      const [a,b]=this.draft.map(p=>sheet(reg,p));
      if(this.tool==="scale")scale(a,b);
      if(this.tool==="align"){
        if(change(()=>{
          const axis=scene.kernel.align(a,b);
          scene.update({reg:{...reg,origin:a,axis}});
        },true,true))warn("Level aligned to the project origin and X axis.");
      }
      if(this.tool==="measure")this.measurement=distance(...this.draft);
    }
    this.refresh();redraw();
  }
  back(){
    this.draft.pop();this.measurement=null;this.refresh();this.ui.redraw();
  }
  // Only a committed path enters history or an export. While tracing, render
  // a temporary floor with the same calibrated profiles and projection.
  previewWire(){
    const {profile,slope,scene}=this.ui;
    if(this.tool!=="trace"||profile==="guide"||this.draft.length<(profile==="post"?1:2))return null;
    const {floor,parts,doc,kernel}=scene;
    const signature=[this.draft.length,profile,...slope].join("/");
    const last=this.draft.at(-1);
    if(this.provisional?.doc===doc&&this.provisional.signature===signature&&this.provisional.last===last)
      return this.provisional;
    const points=this.draft.map(p=>sheet(floor.reg,p));
    const line={points,role:profile,start:slope[0],end:slope[1]};
    const i=doc.active,levels=doc.levels.slice(),next=parts.slice();
    levels[i]={...floor,strokes:[...floor.strokes,line]};
    next[i]=kernel.lift(levels[i]);
    this.provisional={doc,signature,last,scene:{doc:{...doc,levels},parts:next,kernel},id:floor.strokes.length};
    return this.provisional;
  }
  finish(loop=false){
    const {scene,profile,slope,change,select,warn}=this.ui;
    const points=this.draft.map(p=>sheet(scene.floor.reg,p));
    if(points.length<(profile==="post"?1:2)||loop&&points.length<3){warn("Add more points to complete this path.");return;}
    if(loop&&!closed(points))points.push(points[0].slice());
    const stroke={points,role:profile};
    if(profile==="brace")[stroke.start,stroke.end]=slope;
    const n=scene.floor.strokes.length;
    if(change(()=>scene.changeStroke(n,stroke)))select(n);
  }
  overlay(c){
    const {plan,scene}=this.ui;
    const p=this.preview?.point;
    if(!p&&!this.draft.length)return;
    const path=this.draft.slice();
    if(p&&!(this.tool==="measure"&&path.length===2))path.push(p);
    c.save();c.lineWidth=1.75;c.strokeStyle="#ff884c";c.fillStyle="#11202b";
    if(this.drag&&p){
      const s=scene.current.paths.find(d=>d.id===this.drag.id);
      c.beginPath();
      for(let i=0;i<s.points.length;i++){
        const q=this.drag.indices.includes(i)?p:s.points[i];
        c.lineTo(...plan.screen(q));
      }
      c.stroke();
    }
    c.beginPath();
    for(const q of path)c.lineTo(...plan.screen(q));
    c.stroke();
    for(const q of path){
      const [x,y]=plan.screen(q);c.fillRect(x-3.5,y-3.5,7,7);c.strokeRect(x-3.5,y-3.5,7,7);
    }
    if(p){
      const [x,y]=plan.screen(p);
      c.lineWidth=1;c.beginPath();c.moveTo(x-12,y);c.lineTo(x+12,y);c.moveTo(x,y-12);c.lineTo(x,y+12);c.stroke();
      if(this.preview.kind){c.strokeStyle="#ffe8ab";c.strokeRect(x-6,y-6,12,12);}
    }
    if(path.length>1){
      const a=path.at(-2),b=path.at(-1),[x,y]=plan.screen(b);
      const msg=(scene.floor.calibrated?"":"≈ ")+dimension(distance(a,b),scene.doc.units,4);
      c.font="11px "+mono;
      const width=c.measureText(msg).width+14,px=clamp(x+12,4,plan.w-width-3),py=clamp(y-31,4,plan.h-26);
      c.fillStyle="#171717";c.fillRect(px,py,width,23);
      c.textBaseline="middle";c.textAlign="left";c.fillStyle="#ffb082";c.fillText(msg,px+7,py+12);
    }
    c.restore();
  }
  base(v){
    const {redraw,interrupt}=this.ui;
    return {ready:true,interrupt,
      fit(){v.fit();redraw();},
      zoom(f,x,y){v.magnify(f,x,y);redraw();},
      key(e){
        const d={ArrowUp:[0,24],ArrowDown:[0,-24],ArrowLeft:[24,0],ArrowRight:[-24,0]}[e.key];
        if(d){v.pan(...d);redraw();}
        return !!d;
      }
    };
  }
  planControls(){
    const {scene,plan,redraw,change,opts,set}=this.ui;
    return {...this.base(plan),
      hover:(...args)=>this.hover(...args),
      leave:()=>{this.preview=null;set("pointer","");redraw();},
      pick:(...args)=>this.pick(...args),
      start:(x,y)=>{
        this.drag=null;
        if(this.tool!=="select"||opts.selected<0)return;
        const hit=this.hit(x,y,true);
        if(hit?.j===undefined)return;
        const points=scene.floor.strokes[hit.id].points,indices=[hit.j];
        if(closed(points)&&(hit.j===0||hit.j===points.length-1))indices.push(hit.j?0:points.length-1);
        this.drag={id:hit.id,indices};
      },
      drag:(dx,dy,[x,y],e,pinch)=>{
        if(pinch){this.drag=null;this.preview=null;}
        if(this.drag)this.hover(x,y,e);
        else {plan.pan(dx,dy);redraw();}
      },
      end:(moved,e)=>{
        if(this.drag&&moved&&e.type==="pointerup"&&this.preview){
          const {indices,id}=this.drag,s=scene.floor.strokes[id],q=sheet(scene.floor.reg,this.preview.point);
          const points=s.points.map((p,j)=>indices.includes(j)?q:p);
          change(()=>scene.changeStroke(id,{...s,points}),false);
        }
        this.drag=null;this.preview=null;redraw();
      }
    };
  }
  wireControls(){
    const {wire,cam,redraw,activate,rotate}=this.ui;
    const orbit=(dx,dy)=>{
      cam.az+=dx*.008;cam.el=clamp(cam.el+dy*.006,0,Math.PI/2);rotate();redraw();
    };
    return {...this.base(wire),
      drag:(dx,dy,p,e,pinch)=>{
        if(e.shiftKey||pinch)wire.pan(dx,dy);
        else orbit(dx,dy);
        redraw();
      },
      key:e=>{
        const d={ArrowUp:[0,10],ArrowDown:[0,-10],ArrowLeft:[-10,0],ArrowRight:[10,0]}[e.key];
        if(d)orbit(...d);
        return !!d;
      },
      pick:(x,y)=>{
        if(this.tool!=="select")return;
        const p=wire.world(x,y);
        let hit=null,best=7/wire.k;
        for(const {g,i,dx,dy} of wire.layers||[]){
          const q=[p[0]-dx,p[1]-dy];
          for(let j=0;j<g.edges;j++){
            const a=j*6,d=distance(q,closest(q,[g.proj[a],g.proj[a+1]],[g.proj[a+3],g.proj[a+4]]));
            if(d<=best){best=d;hit=[i,g.owners[j]];}
          }
        }
        if(hit){
          const l=this.ui.scene.doc.levels[hit[0]];
          const d=l.fixtures?.[hit[1]-l.strokes.length];
          activate(hit[0],d?-1:hit[1]);
          if(d)this.ui.openFacility(d.tag);
        }
      }
    };
  }
}
