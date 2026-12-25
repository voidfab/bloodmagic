import {clamp} from "./geometry.js";

export function input(stage,{pause,paint,readout}){
  const canvas=stage.overlay;
  const local=e=>{
    const r=canvas.getBoundingClientRect();
    return {x:e.clientX-r.left,y:e.clientY-r.top};
  };
  const contacts=new Map();
  const pair=()=>{
    const [a,b]=contacts.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  };
  let origin,last,mode;
  canvas.addEventListener("pointerdown",e=>{
    if(e.button!==0&&e.button!==1)return;
    pause();
    const p=local(e);
    canvas.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId,p);
    if(contacts.size===1){
      mode=stage.view.flow>.5?"flow":stage.inProfile(p.x,p.y)?"profile":e.shiftKey||e.button===1?"pan":"tap";
      origin=last=p;
      if(mode==="profile"){stage.pick(p.x,p.y,true);readout();}
    }else if(mode!=="flow"){
      mode="pinch";last=pair();
    }
  });
  canvas.addEventListener("pointermove",e=>{
    const p=local(e);
    if(!contacts.has(e.pointerId)){
      if(!contacts.size)canvas.style.cursor=stage.inProfile(p.x,p.y)?"ew-resize":"";
      return;
    }
    contacts.set(e.pointerId,p);
    const q=contacts.size>=2?pair():p;
    const dx=q.x-last.x,dy=q.y-last.y;
    if(mode==="tap"&&Math.hypot(q.x-origin.x,q.y-origin.y)>4)mode="drag";
    if(mode==="pinch"){
      stage.zoom(q.d/last.d,last.x,last.y);
      stage.pan(dx,dy);
    }else if(mode==="pan")stage.pan(dx,dy);
    else if(mode==="drag"&&(stage.pose.earth&&stage.pose.plan>.9||stage.scene.z&&stage.pose.matrix>.9))stage.pan(dx,dy);
    else if(mode==="drag"){
      stage.pose.yaw+=dx*(stage.pose.earth?-.006:.006);
      stage.pose.pitch=clamp(stage.pose.pitch+dy*.004,stage.pose.earth?-Math.PI/2:.12,Math.PI/2);
    }else if(mode==="profile"){
      stage.pick(p.x,p.y,true);readout();
    }
    last=q;
    if(mode==="pan"||mode==="pinch"||mode==="drag"){
      stage.dragging=true;
      paint();
    }
  });
  function release(e){
    if(!contacts.delete(e.pointerId))return;
    if(!contacts.size&&stage.dragging){
      stage.dragging=false;
      paint();
    }
    if((mode==="flow"||mode==="tap")&&e.type==="pointerup"){
      const p=local(e);stage.pick(p.x,p.y);readout();
    }
    if(contacts.size===1){
      last=[...contacts.values()][0];mode="pan";
    }else if(contacts.size>1)last=pair();
  }
  for(const evt of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(evt,release);
  canvas.addEventListener("wheel",e=>{
    if(stage.view.flow>.5||e.ctrlKey&&e.deltaMode!==0)return;
    e.preventDefault();pause();
    const p=local(e);
    const delta=e.deltaY*(e.deltaMode===1?14:e.deltaMode===2?300:1);
    stage.zoom(Math.exp(-clamp(delta,-120,120)*.0018),p.x,p.y);
    paint();
  },{passive:false});
  canvas.addEventListener("keydown",e=>{
    const dx=(e.key==="ArrowRight")-(e.key==="ArrowLeft");
    const dy=(e.key==="ArrowDown")-(e.key==="ArrowUp");
    if(!dx&&!dy)return;
    pause();e.preventDefault();
    stage.step(dx,dy,e.shiftKey);
    readout();
  });
}
