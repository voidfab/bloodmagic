import {clamp} from "../web_strata_studio/geometry.js";
import {pick,magnify} from "./view.js";
import {stepSite,inspectSite} from "./site.js";
import {profileBox} from "./marks.js";

export function gestures({s,kernel,ink,divider,view,paint,inspect,split,save}){
  const points=new Map();
  let mode,down,pinch;
  const here=e=>{
    const r=ink.getBoundingClientRect();
    return [e.clientX-r.left,e.clientY-r.top];
  };
  function move(x,y){
    const limit=s.data.n-1;
    s.x=clamp(x,0,limit);s.y=clamp(y,0,limit);
    inspect();
  }
  function probe(x,y){
    const v=view();
    if(s.data.kind==="building"){inspectSite(s,v,x,y);inspect();return;}
    const frame=s.data.frames[s.view==="wipe"&&x<v.w*s.split?s.a:s.b];
    const p=pick(kernel,v,s.data,frame,x,y);
    if(p)move(...p);
  }
  function profile(x,y){
    if(s.data.kind==="building"){inspectSite(s,view(),x,y);inspect();return;}
    const box=profileBox(view());
    move(Math.round((x-box.x)/box.w*(s.data.n-1)),s.y);
  }
  function pair(){
    const [[x,y],[a,b]]=points.values();
    return [(x+a)*.5,(y+b)*.5,Math.max(1,Math.hypot(x-a,y-b))];
  }
  function pan(dx,dy){
    const {w,h}=view();
    s.pose.dx=clamp(s.pose.dx+dx/w,-6,6);s.pose.dy=clamp(s.pose.dy+dy/h,-6,6);
  }
  ink.onpointerdown=e=>{
    if(e.button!==0)return;
    ink.setPointerCapture(e.pointerId);ink.focus({preventScroll:true});
    down=here(e);points.set(e.pointerId,down);
    if(points.size>=2){pinch=pair();mode="pinch";return;}
    const [x,y]=down,p=profileBox(view());
    if(s.notes&&x>=p.x&&x<=p.x+p.w&&y>=p.y-8&&y<=p.y+p.h+8){
      mode="section";profile(x,y);
    }else mode="tap";
  };
  ink.onpointermove=e=>{
    if(!points.has(e.pointerId))return;
    const [x0,y0]=points.get(e.pointerId),[x,y]=here(e);
    points.set(e.pointerId,[x,y]);
    if(points.size>1){
      const p=pair();
      magnify(s.pose,view(),p[2]/pinch[2],pinch[0],pinch[1]);
      pan(p[0]-pinch[0],p[1]-pinch[1]);pinch=p;
    }else if(mode==="section")return profile(x,y);
    else{
      if(mode==="tap"){
        if(Math.hypot(x-down[0],y-down[1])<4)return;
        mode=e.shiftKey||s.pose.plan?"pan":"orbit";
      }
      if(mode==="pan")pan(x-x0,y-y0);
      if(mode==="orbit"){
        s.pose.yaw+=(x-x0)*.006;s.pose.pitch=clamp(s.pose.pitch+(y-y0)*.006,.08,1.56);
      }
    }
    paint();
  };
  const release=e=>{
    if(!points.delete(e.pointerId))return;
    if(e.type==="pointerup"&&mode==="tap")probe(...here(e));
    if(points.size===1)mode="pan";
    if(!points.size)save();
  };
  ink.onpointerup=ink.onpointercancel=ink.onlostpointercapture=release;
  ink.addEventListener("wheel",e=>{
    e.preventDefault();
    magnify(s.pose,view(),Math.exp(-clamp(e.deltaY*(e.deltaMode?14:1),-180,180)*.0025),...here(e));
    paint();
  },{passive:false});
  ink.onkeydown=e=>{
    const step=e.shiftKey?10:1;
    const v={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
    if(v){
      e.preventDefault();
      if(s.data.kind==="building"){stepSite(s,...v);inspect();}
      else move(s.x+v[0],s.y+v[1]);
      save();
    }
    if(["+","-","="].includes(e.key)){
      e.preventDefault();magnify(s.pose,view(),e.key==="-"?.8:1.25);paint();
    }
  };
  const adjust=t=>{s.split=clamp(t);split();};
  divider.onpointerdown=e=>{divider.setPointerCapture(e.pointerId);adjust(here(e)[0]/view().w);};
  divider.onpointermove=e=>{if(divider.hasPointerCapture(e.pointerId))adjust(here(e)[0]/view().w);};
  divider.onlostpointercapture=save;
  divider.onkeydown=e=>{
    const d=e.shiftKey?.1:.01;
    const t={Home:0,End:1,ArrowLeft:s.split-d,ArrowRight:s.split+d}[e.key];
    if(t!==undefined){e.preventDefault();adjust(t);save();}
  };
}
