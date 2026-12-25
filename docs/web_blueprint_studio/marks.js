import {mono} from "../web_map_studio/atlas.js";

const tau=Math.PI*2;
// Markers are a screen-space index over metric geometry. Use different outlines
// as well as colour. Keep individual hardware visible when zoomed into a jamb.
export function marker(c,d,x,y,r,chosen=false,direction=true){
  const {item,type}=d;
  c.save();c.translate(x,y);
  if(chosen){
    c.strokeStyle="#fff6e5";c.lineWidth=1.3;c.beginPath();c.arc(0,0,r+4,0,tau);c.stroke();
  }
  c.strokeStyle=chosen?"#fffaf2":type.color;c.fillStyle="#101920";
  c.lineWidth=r>4?1.45:1.1;
  c.beginPath();
  if(type.group==="network"||type.group==="security")c.rect(-r,-r,2*r,2*r);
  else if(type.group==="safety"||type.group==="smart"){
    c.moveTo(0,-1.18*r);c.lineTo(r*1.18,0);c.lineTo(0,r*1.18);c.lineTo(-1.18*r,0);c.closePath();
  }else c.arc(0,0,r,0,tau);
  c.fill();c.stroke();
  c.fillStyle=c.strokeStyle;
  if(direction&&(item.kind==="camera"||item.kind==="dome"||item.kind==="motion")){
    c.save();c.rotate(-d.aim);
    c.beginPath();c.moveTo(r+.4,0);c.lineTo(r*2.7,-r);c.lineTo(r*2.7,r);c.closePath();
    c.globalAlpha=.45;c.fill();c.restore();
  }
  if(r>=6.8){
    c.textAlign="center";c.textBaseline="middle";c.font="10px "+mono;
    c.fillText(type.prefix[0],0,.6);
  }else c.fillRect(-1.22,-1.22,2.44,2.44);
  c.restore();
}
export function floorMarks(c,v,devices,{active,filter=()=>true,markers=true,labels=true}={}){
  const hits=[],k=v.k,printed=[];
  const radius=Math.min(7,Math.max(2.3,k*.19));
  for(const d of devices){
    if(!filter(d))continue;
    const [x,y]=v.screen(d.anchor);
    const chosen=d.item.tag===active;
    const door=d.type.group==="opening";
    if(door||chosen||k>=38){
      c.lineWidth=chosen?2:door?1.18:.8;
      c.strokeStyle=chosen?"#fffaf0":d.type.color;
      for(const p of d.plan){
        c.beginPath();
        for(const point of p)c.lineTo(...v.screen(point));
        c.stroke();
      }
    }
    if(x<0||x>v.w||y<0||y>v.h)continue;
    hits.push({x,y,d});
    if(markers&&(!door||chosen))marker(c,d,x,y,chosen?Math.max(5,radius):radius,chosen);
  }
  for(const {x,y,d} of hits.sort((a,b)=>Number(b.d.item.tag===active)-Number(a.d.item.tag===active))){
    const tag=d.item.tag,chosen=tag===active;
    if(!chosen&&(!labels||!markers||k<43))continue;
    c.font="10px "+mono;c.textAlign="left";c.textBaseline="middle";
    const w=c.measureText(tag).width+10;
    let a=Math.min(v.w-w-2,Math.max(1,x+radius+4)),b=y-18;
    if(b<2)b=y+6;
    if(!chosen&&printed.some(([p,q,n])=>Math.abs(q-b)<16&&a<p+n&&p<a+w))continue;
    printed.push([a,b,w]);
    c.fillStyle=chosen?"#ff8145":"#081017ea";c.fillRect(a,b,w,15);
    c.fillStyle=chosen?"#080d0f":d.type.color;c.fillText(tag,a+5,b+8);
  }
  return hits;
}

export function nearestMark(hits,x,y,limit=9){
  let best=null;
  for(const hit of hits||[]){
    const dist=Math.hypot(hit.x-x,hit.y-y);
    if(dist<limit){limit=dist;best=hit.d;}
  }
  return best;
}
