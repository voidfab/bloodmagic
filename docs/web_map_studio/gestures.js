import {clamp} from "./cartography.js";

export function mapGestures(s, canvas) {
  const v=s.camera;
  const pointers=new Map();
  const xy=e=>{
    const r=canvas.getBoundingClientRect();
    return [e.clientX-r.left,e.clientY-r.top];
  };
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const hit=p=>s.showingLine ? s.ends.findIndex(q=>distance(p,v.screen(...q))<19) : -1;
  const divider=p=>s.comparing && Math.abs(p[0]-v.w*s.split)<17;
  const pinch=()=>{
    const [a,b]=pointers.values();
    return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.max(1,distance(a,b))];
  };
  let drag=null;
  canvas.onpointerdown=e=>{
    if(e.button!==0 || (!s.grid && !s.photoOnly))return;
    const p=xy(e);
    pointers.set(e.pointerId,p);
    canvas.setPointerCapture(e.pointerId);
    if(pointers.size>1) {
      drag={pinch:pinch(),moved:true};
      return;
    }
    const end=s.measuring?-1:hit(p);
    drag={start:p,last:p,end,swipe:end===-1 && divider(p),moved:false};
    s.t=null;s.hover=false;
  };
  canvas.onpointermove=e=>{
    if(!s.grid && !s.photoOnly)return;
    const p=xy(e), at=v.world(...p);
    if(!drag || !pointers.has(e.pointerId)) {
      if(!v.onMap(...at)) {s.hover=false;s.invalidate();return;}
      s.t=null;s.hover=true;
      if(!s.lock)s.probe=at;
      if(s.measuring===2) {
        s.ends[1]=v.bound(...at);
        s.updateProfile();
      }
      canvas.style.cursor=hit(p)>=0?"move":divider(p)?"ew-resize":"crosshair";
      s.invalidate();return;
    }
    pointers.set(e.pointerId,p);
    if(pointers.size>=2) {
      const [x,y,d]=pinch(),[a,b,k]=drag.pinch;
      v.pan(x-a,y-b);v.zoom(d/k,x,y);
      drag.pinch=[x,y,d];s.invalidate(true);return;
    }
    if(!drag.moved && distance(drag.start,p)<3)return;
    drag.moved=true;
    if(drag.end>=0){
      const q=v.bound(...at);
      if(distance(s.ends[1-drag.end],q)>=1) {
        s.ends[drag.end]=q;
        if (!s.lock)s.probe=q;
        s.updateProfile();
      }
    } else if(drag.swipe) {
      s.split=clamp(p[0]/v.w,.025,.975);
      document.getElementById("swipe").value=s.split*100;
      s.invalidate(true);
    } else {
      v.pan(p[0]-drag.last[0],p[1]-drag.last[1]);
      s.invalidate(true);
    }
    drag.last=p;
  };
  function end(e) {
    if(!pointers.delete(e.pointerId))return;
    if (pointers.size) {
      const [p]=pointers.values();
      drag=pointers.size>1 ? {pinch:pinch(),moved:true} : {last:p,start:p,moved:true,end:-1};
      return;
    }
    if(e.type==="pointerup" && drag && !drag.moved && !drag.swipe) {
      const q=v.world(...xy(e));
      if(v.onMap(...q))s.choose(v.bound(...q));
    }
    drag=null;
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=end;
  canvas.onpointerleave=()=>{s.hover=false;s.invalidate();};
  canvas.onwheel=e=>{
    e.preventDefault();
    const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?v.h:1);
    v.zoom(Math.exp(-clamp(dy,-360,360)*.002),...xy(e));s.invalidate(true);
  };
  canvas.ondblclick=e=>{if(!s.measuring){v.zoom(1.75,...xy(e));s.invalidate(true);}};
  canvas.onkeydown=e=>{
    const n=e.shiftKey?120:32;
    switch(e.key){
      case "+": case "=":v.zoom(1.4);break;
      case "-":v.zoom(1/1.4);break;
      case "ArrowLeft":v.pan(n,0);break;
      case "ArrowRight":v.pan(-n,0);break;
      case "ArrowUp":v.pan(0,n);break;
      case "ArrowDown":v.pan(0,-n);break;
      case "Home":v.home(true);break;
      case "p":case "P":if(s.points && !e.metaKey && !e.ctrlKey && !e.altKey)s.points.open();else return;break;
      case "Enter":s.choose(v.bound(v.x,v.y));break;
      default:return;
    }
    e.preventDefault();s.invalidate(true);
  };
  window.addEventListener("keydown",e=>{
    if(s.active && s.mode!==5 && s.cancelMeasure && e.key==="Escape" && !document.querySelector("dialog[open]")){
      s.cancelMeasure();s.pinTo(null);s.t=null;s.invalidate();
    }
  });
}
