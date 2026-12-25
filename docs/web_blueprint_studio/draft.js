// A small metric drafting vocabulary. Every call emits ordinary editable
// Blueprint strokes. Heights are local to the sheet and scale with its storey.
import {level,rect} from "./geometry.js";

export const ring=(x,y,r,n=24)=>Array.from({length:n+1},(_,i)=>{
  const a=i%n*2*Math.PI/n;
  return [x+r*Math.cos(a),y+r*Math.sin(a)];
});
export function draft(name,number,z,h){
  const f=level(name,z,h);
  f.source="Cascade 17  /  "+number;
  f.fixtures=[];
  const layers=new Set();
  function path(layer,role,points,detail=false,extra={}){
    if(!layers.has(layer)){
      f.layers.push({name:layer,role:"source",visible:true});layers.add(layer);
    }
    f.strokes.push({points,role,layer,detail,...extra});
  }
  const label=(x,y,text,small=false)=>f.labels.push({x,y,text,small});
  const plan=(layer,p,detail=true)=>path(layer,"guide",p,detail);
  const slab=(x,y,u,v)=>path("Decks","deck",rect(x,y,u,v));
  function line(layer,a,b,detail=true,overhead=true){
    const [x,y,s]=a,[u,v,t]=b;
    if(x===u&&y===v&&s===t)return;
    path(layer,"brace",[[x,y],[u,v]],detail,{start:s/h,end:t/h,overhead});
  }
  function loop(layer,p,s,detail=true,overhead=true){
    path(layer,"brace",p,detail,{start:s/h,end:s/h,overhead});
  }
  function volume(layer,p,b,t,detail=true,spacing=1){
    loop(layer,p,b,detail,false);
    loop(layer,p,t,detail,true);
    for(let i=0;i<p.length-1;i+=spacing)line(layer,[...p[i],b],[...p[i],t],detail);
  }
  const box=(layer,x,y,u,v,b,t,detail=true)=>volume(layer,rect(x,y,u,v),b,t,detail);
  const post=(x,y,b=0,t=h)=>{
    const r=.16;
    box("Columns",x-r,y-r,x+r,y+r,b,t,false);
    plan("Columns",[[x-r,y-r],[x+r,y+r]]);
    plan("Columns",[[x+r,y-r],[x-r,y+r]]);
    if(b===0)plan("Columns",rect(x-.25,y-.25,x+.25,y+.25));
  };
  function tube(layer,x,y,r,b,t,n=20,step=5){
    volume(layer,ring(x,y,r,n),b,t,true,step);
  }
  const run=(layer,a,b,rise,detail=true)=>loop(layer,[a,b],rise,detail);
  // Local u follows the wall. A positive v is left of its centre line.
  function bay(a,b){
    const n=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/n,dy=(b[1]-a[1])/n;
    const at=(u,v=0)=>[a[0]+u*dx-v*dy,a[1]+u*dy+v*dx];
    return {n,at,yaw:Math.atan2(dy,dx)*180/Math.PI};
  }
  function rail(a,b,s=0,height=1.08){
    const {n,at}=bay(a,b),count=Math.ceil(n/1.6);
    for(const t of [.45,1])run("Guardrails",a,b,s+t*height);
    for(let j=0;j<=count;j++){
      const p=at(j*n/count);line("Guardrails",[...p,s],[...p,s+height]);
    }
    plan("Guardrails",[a,b]);
  }
  function cross(a,b,s=0,t=h){
    line("Bracing",[...a,s],[...b,t]);
    line("Bracing",[...b,s],[...a,t]);
  }
  function truss(a,b,s,t,count){
    const {n,at}=bay(a,b);
    for(const z of [s,t])run("Trusses",a,b,z,false);
    for(let j=0;j<count;j++){
      const p=at(n*j/count),q=at(n*(j+1)/count);
      line("Trusses",[...p,j%2?t:s],[...q,j%2?s:t]);
      if(!(j%2))line("Trusses",[...p,s],[...p,t]);
    }
    line("Trusses",[...b,s],[...b,t]);
  }
  function stair(x,y,w,run,rev=false){
    const t=Math.ceil(h/.36),l=w*.47;
    for(let k=0;k<2;k++){
      const a=x+k*w*.53,b=a+l;
      const step=i=>y+run*(k!==+rev?1-i/t:i/t);
      const dz=i=>h*.5*(k+i/t);
      for(let i=0;i<=t;i++){
        const u=step(i),z=dz(i);
        line("Stairs",[a,u,z],[b,u,z],true,false);
        if(i<t){
          line("Stairs",[a,u,dz(i+1)],[b,u,dz(i+1)]);
          for(const v of [a,b])line("Stairs",[v,u,dz(i+1)],[v,step(i+1),dz(i+1)]);
        }
      }
      for(const v of [a,b]){
        line("Stairs",[v,step(0),dz(0)],[v,step(t),dz(t)],false,false);
        const stop=k?t-Math.ceil(1.02/(dz(1)-dz(0))):t;
        line("Guardrails",[v,step(0),dz(0)+1],[v,step(stop),dz(stop)+1]);
        for(let i=0;i<=stop;i+=3)line("Guardrails",[v,step(i),dz(i)],[v,step(i),dz(i)+1]);
      }
      const arrow=i=>[a+l/2,step(i)];
      plan("Stairs",[arrow(1),arrow(t-1),[a+l*.32,step(t-2)],arrow(t-1),[a+l*.68,step(t-2)]]);
    }
    const y0=rev?y-1.65:y+run;
    box("Stairs",x,y0,x+w,y0+1.65,h*.5-.14,h*.5,false);
    rail([x,y0+(rev?0:1.65)],[x+w,y0+(rev?0:1.65)],h*.5);
  }
  return {f,h,path,label,plan,slab,line,loop,volume,box,post,tube,run,bay,rail,cross,truss,stair};
}
