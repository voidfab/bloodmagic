import {box,extend,centre,local,sheet,clamp,code,closed,rect,units} from "./geometry.js";
import {mono,display} from "../web_map_studio/atlas.js";

import {floorMarks} from "./marks.js";

const orange="#ff824d",ice="#c6ecfa",muted="#87b4c6",white="#fcfbef",tau=2*Math.PI;
export const norm=v=>Number(v.toFixed(6));
export const format=(x,u,d=2)=>Number((x/units[u]).toFixed(u==="mm"?1:d)).toLocaleString("en-US",{maximumFractionDigits:5});
export const dimension=(x,u,d=2)=>format(x,u,d)+" "+u;
export const rad=deg=>deg*Math.PI/180;
export const camera=()=>({az:rad(34),el:rad(29),gap:1.5});
export function viewport(){
  return {
    zoom:1,dx:0,dy:0,k:1,x:0,y:0,
    fit(){this.dx=0;this.dy=0;this.zoom=1;this.base=null;this.focus=null;this.stable=false;},
    pan(dx,dy){this.dx+=dx;this.dy+=dy;this.x+=dx;this.y+=dy;},
    magnify(amount,x=this.w/2,y=this.h/2){
      const f=clamp(amount*this.zoom,.15,500)/this.zoom;
      this.zoom*=f;
      this.dx+=(x-this.w/2-this.dx)*(1-f);this.dy+=(y-this.h/2-this.dy)*(1-f);
    },
    frame(w,h,b,mx,my,flip=false){
      const [cx,cy]=centre(b);
      this.w=w;this.h=h;
      const d=Math.max(b[2]-b[0],b[3]-b[1])||10;
      const sx=Math.max(w*.48,w-2*mx)/Math.max(d/100,b[2]-b[0]);
      const sy=Math.max(h*.48,h-2*my)/Math.max(d/100,b[3]-b[1]);
      this.k=Math.min(sx,sy)*this.zoom;this.sign=flip?-1:1;
      this.x=w/2+this.dx-cx*this.k;this.y=h/2+this.dy-cy*this.k*this.sign;
    },
    screen([x,y]){return [this.x+x*this.k,this.y+y*this.k*this.sign];},
    world(x,y){return [(x-this.x)/this.k,(y-this.y)/this.k*this.sign];}
  };
}
function line(c,[x,y],[u,v]){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function poly(c,arr){
  c.beginPath();
  for(const p of arr)c.lineTo(...p);
}
function disc(c,x,y,r){
  c.beginPath();c.arc(x,y,r,0,tau);c.fill();c.stroke();
}
function text(c,s,x,y,fg=muted,size=10,bg=null,align="center",bold=false){
  c.font=bold?"600 "+size+"px "+display:size+"px "+mono;
  c.textAlign=align;c.textBaseline="middle";
  if(bg){
    c.fillStyle=bg;
    const w=c.measureText(s).width;
    c.fillRect(x-4-(align==="center"?w/2:align==="right"?w:0),y-size*.68-1,w+8,size*1.36+2);
  }
  c.fillStyle=fg;c.fillText(s,x,y);
}
export function nice(value){
  const step=10**Math.floor(Math.log10(value));
  return step*(value/step<2?1:value/step<5?2:5);
}
function grid(c,v,u){
  const {w,h,k}=v,spacing=nice(110/(k*units[u]))*units[u];
  const fine=spacing/5;
  c.fillStyle="#0b2130";c.fillRect(0,0,w,h);
  for(const main of [false,true]){
    const s=(main?spacing:fine)*k;
    c.lineWidth=1;c.strokeStyle=main?"#1a3749":"#102b3c";
    c.beginPath();
    for(let x=v.x%s;x<w;x+=s){c.moveTo(Math.floor(x)+.5,0);c.lineTo(Math.floor(x)+.5,h);}
    for(let y=v.y%s;y<h;y+=s){c.moveTo(0,Math.floor(y)+.5);c.lineTo(w,Math.floor(y)+.5);}
    c.stroke();
  }
  return fine;
}
function dimensionLine(c,a,b,d,label){
  const len=Math.hypot(a[0]-b[0],a[1]-b[1]);
  if(len<32)return;
  c.save();
  c.translate(...a);c.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]));
  c.strokeStyle="#7096aa";c.lineWidth=.8;
  for(const x of [0,len]){
    line(c,[x,d*.26],[x,d+Math.sign(d)*5]);
    line(c,[x-3,d+3],[x+3,d-3]);
  }
  line(c,[0,d],[len,d]);
  text(c,label,len/2,d,"#c0dce6",10,"#0b2130");
  c.restore();
}
function axes(c,v,floor,g,u){
  const b=floor.axes&&floor.reg.axis[0]===1?floor.axes.extent.map((v,i)=>floor.reg.scale*(v-floor.reg.origin[i%2])):g.bounds;
  const [x,y]=v.screen([b[0],b[1]]),[r,t]=v.screen([b[2],b[3]]);
  if(floor.axes&&floor.reg.axis[0]===1){
    const showX=floor.axes.x.length<2||Math.abs(floor.axes.x[1]-floor.axes.x[0])*v.k*floor.reg.scale>=19;
    const showY=floor.axes.y.length<2||Math.abs(floor.axes.y[1]-floor.axes.y[0])*v.k*floor.reg.scale>=19;
    const {x:xs,y:ys}=floor.axes;
    c.strokeStyle="#6a9db18c";c.lineWidth=.8;c.setLineDash([10,4,1,4]);
    for(const xx of xs){const a=v.screen(local(floor.reg,[xx,0]))[0];line(c,[a,y+12],[a,t-27]);}
    for(const yy of ys){const a=v.screen(local(floor.reg,[0,yy]))[1];line(c,[x-12,a],[r+27,a]);}
    c.setLineDash([]);
    const marker=(v,a,b)=>{
      c.fillStyle="#0d2433";c.strokeStyle="#7ea8b9";disc(c,a,b,9);
      text(c,v,a,b+.4,ice,10);
    };
    if(showX)xs.forEach((xx,i)=>marker(String.fromCharCode(65+i),v.screen(local(floor.reg,[xx,0]))[0],t-27));
    if(showY)ys.forEach((yy,i)=>marker(String(i+1),r+27,v.screen(local(floor.reg,[0,yy]))[1]));
  }
  if(r-x>62)dimensionLine(c,[x,y],[r,y],26,dimension(b[2]-b[0],u,3));
  if(y-t>62)dimensionLine(c,[x,y],[x,t],-27,dimension(b[3]-b[1],u,3));
}

function drawPaths(c,v,paths,selected,ghost=false,traced=false){
  const {w,h,k,x,y}=v;
  // Work in metres, including when the original is a millimetre CAD drawing.
  c.save();c.translate(x,y);c.scale(k,-k);
  for(const path of paths){
    if(path.overhead&&path.id!==selected)continue;
    const {id,role,points,detail}=path;
    const chosen=!ghost&&selected===id;
    const ink=chosen?orange:ghost?"#a0c7e563":traced?orange:role==="guide"?"#8bb4cc":role==="brace"?"#82cce6":ice;
    c.strokeStyle=chosen&&traced?white:ink;c.lineWidth=(chosen?2.6:traced?1.85:detail?.78:role==="frame"?1.9:1.22)/k;
    if(role==="post"){
      c.fillStyle=ink;
      const r=clamp(.21*k,2,7)/k;
      for(const [a,b] of points)c.fillRect(a-r,b-r,2*r,2*r);
    }else{
      poly(c,points);
      if(!ghost&&role==="deck"&&closed(points)){
        c.fillStyle=chosen?"#ff794d22":"#80c8ed13";c.fill();
      }
      c.stroke();
    }
  }
  c.restore();
  const path=paths.find(s=>s.id===selected);
  if(path&&path.points.length<2000&&!ghost){
    c.fillStyle="#0b2130";c.strokeStyle=orange;c.lineWidth=1.4;
    for(const p of path.points){
      const [a,b]=v.screen(p);
      if(a<0||a>w||b<0||b>h)continue;
      c.fillRect(a-3,b-3,6,6);c.strokeRect(a-3,b-3,6,6);
    }
  }
}
function underlay(c,v,floor,image,opacity,ink){
  const {axis:[a,b],scale}=floor.reg;
  const {width,height}=floor.reference,k=scale*v.k;
  const [left,top]=v.screen(local(floor.reg,[0,height]));
  const d=c.getTransform().a,w=c.canvas.width,h=c.canvas.height;
  // Cache the visible rectangle at screen resolution. A cursor move over
  // a large scan should never resample all of its source pixels.
  const key=[w,h,d,k,a,b,left,top,ink].join("/");
  if(!v.raster||v.raster.key!==key||v.raster.image!==image){
    const cache=v.raster?.cache||document.createElement("canvas");
    if(cache.width!==w||cache.height!==h){cache.width=w;cache.height=h;}
    const layer=cache.getContext("2d");
    layer.clearRect(0,0,w,h);
    layer.save();
    layer.setTransform(k*a*d,k*b*d,-k*b*d,k*a*d,left*d,top*d);
    layer.imageSmoothingEnabled=k*d<4;
    layer.imageSmoothingQuality="medium";
    const crop=box();
    for(const [x,y] of rect(0,0,v.w,v.h)){
      const [u,z]=sheet(floor.reg,v.world(x,y));
      extend(crop,[u,height-z]);
    }
    const x=Math.max(0,Math.floor(crop[0])-2),y=Math.max(0,Math.floor(crop[1])-2);
    const u=Math.min(width,Math.ceil(crop[2])+2),z=Math.min(height,Math.ceil(crop[3])+2);
    if(u>x&&z>y){
      if(ink){layer.fillStyle="white";layer.fillRect(x,y,u-x,z-y);}
      layer.drawImage(image,x,y,u-x,z-y,x,y,u-x,z-y);
      if(ink){
        layer.globalCompositeOperation="difference";layer.fillStyle="white";layer.fillRect(x,y,u-x,z-y);
        layer.globalCompositeOperation="multiply";layer.fillStyle="#95d4ef";layer.fillRect(x,y,u-x,z-y);
      }
    }
    layer.restore();
    v.raster={cache,image,key};
  }
  c.save();c.resetTransform();c.globalAlpha=opacity;
  if(ink)c.globalCompositeOperation="screen";
  c.drawImage(v.raster.cache,0,0);
  c.restore();
}
function planBar(c,v,u){
  const len=nice(83/(v.k*units[u]))*units[u],s=len*v.k;
  c.save();c.translate(16,v.h-17);
  c.strokeStyle=ice;c.lineWidth=1;
  line(c,[0,0],[s,0]);line(c,[0,1],[0,-5]);line(c,[s,1],[s,-5]);
  text(c,dimension(len,u,5),0,-14,ice,10,null,"left");
  c.restore();
}
export function drawPlan(c,w,h,scene,v,opts){
  const {doc,parts,images}=scene;
  const floor=doc.levels[doc.active],g=parts[doc.active],u=doc.units;
  if(!v.base){
    const b=g.bounds.slice();
    if(opts.under&&doc.active>0){
      const other=parts[doc.active-1].bounds;
      extend(b,other.slice(0,2));extend(b,other.slice(2));
    }
    v.base=b;
  }
  v.frame(w,h,v.base,opts.compact?12:Math.min(68,w*.145),opts.compact?11:Math.min(85,h*.167),true);
  v.step=grid(c,v,u);
  if(floor.reference&&opts.opacity>0){
    const img=images?.get(floor.reference);
    if(img)underlay(c,v,floor,img,opts.opacity,opts.ink);
  }else v.raster=null;
  if(opts.under&&doc.active>0)drawPaths(c,v,parts[doc.active-1].paths,-1,true);
  if(opts.dim&&floor.calibrated)axes(c,v,floor,g,u);
  drawPaths(c,v,g.paths,opts.selected,false,!!floor.reference);
  if(opts.dim&&v.k*floor.reg.scale>=7.6)for(const {x,y,text:s,small} of floor.labels){
    const [a,b]=v.screen(local(floor.reg,[x,y]));
    text(c,s,a,b,small?"#99c7dc":ice,small?10:13,"#0b2130","center",!small);
  }
  v.hits=floorMarks(c,v,g.devices||[],opts.systems);
  if(opts.datum){
    const [x,y]=v.screen([0,0]);
    c.strokeStyle=orange;c.lineWidth=1.5;
    line(c,[x-7,y],[x+28,y]);line(c,[x,y+7],[x,y-28]);
    text(c,"X",x+35,y,orange);text(c,"Y",x,y-35,orange);
  }
  if(floor.calibrated&&!opts.compact)planBar(c,v,u);
}

function map3(kernel,cam){
  const xyz=kernel.project3d(Float64Array.of(1,0,0,0,1,0,0,0,1),cam.az,cam.el);
  return (x,y,z)=>[x*xyz[0]+y*xyz[3]+z*xyz[6],x*xyz[1]+y*xyz[4]+z*xyz[7]];
}

function grid3(c,v,b,z,project){
  const size=Math.max(b[2]-b[0],b[3]-b[1])||10,step=nice(size/7);
  const [x,y]=centre(b),n=Math.ceil(size*.96/step);
  const u=Math.round(x/step)*step,q=Math.round(y/step)*step;
  c.lineWidth=.7;
  for(let i=-n;i<=n;i++){
    c.strokeStyle=i%5?"#223139":"#33434c";
    line(c,v.screen(project(u+i*step,q-n*step,z)),v.screen(project(u+i*step,q+n*step,z)));
    line(c,v.screen(project(u-n*step,q+i*step,z)),v.screen(project(u+n*step,q+i*step,z)));
  }
}

function compass(c,h,project){
  c.save();c.translate(44,h-42);
  for(const [axis,dir,color] of [["X",[1,0,0],orange],["Y",[0,1,0],"#a6dacf"],["Z",[0,0,1],"#95c7ef"]]){
    const [x,y]=project(...dir);
    c.lineWidth=1.4;c.strokeStyle=color;line(c,[0,0],[x*25,y*25]);
    text(c,axis,x*35,y*35,color,10);
  }
  c.restore();
}
export function drawWire(c,w,h,scene,v,cam,opts){
  const {parts,doc,kernel}=scene;
  const project=map3(kernel,cam),box3=box(),bounds=box();
  const shown=doc.levels.map((level,i)=>({level,i,g:parts[i]}))
    .filter(({level,i,g})=>level.visible&&g.edges&&(!opts.solo||i===doc.active))
    .sort((a,b)=>a.level.z-b.level.z||a.i-b.i);
  c.fillStyle="#0c1217";c.fillRect(0,0,w,h);
  v.layers=[];
  if(!shown.length)return false;
  let floor=Infinity,top=-Infinity;
  for(const {level,i,g} of shown){
    const {xyz}=g;
    if(!g.proj||g.az!==cam.az||g.el!==cam.el){
      g.proj=kernel.project3d(xyz,cam.az,cam.el,g.proj);
      g.az=cam.az;g.el=cam.el;
    }
    const gap=cam.gap*shown.findIndex(item=>item.i===i);
    const [dx,dy]=project(0,0,gap);
    for(let j=0;j<xyz.length;j+=3){
      extend(box3,[g.proj[j]+dx,g.proj[j+1]+dy]);
      extend(bounds,[xyz[j],xyz[j+1]]);
    }
    floor=Math.min(floor,level.z);
    top=Math.max(top,level.z+gap+level.height);
    v.layers.push({i,level,g,dx,dy,gap});
  }
  // Rotating an object should not pump the zoom. Fit the swept cylinder
  // for turntable playback and keep that frame when the user pauses.
  if(v.stable){
    const [x,y]=centre(bounds),[u,t]=project(x,y,(floor+top)/2);
    const radius=Math.max(.0001,Math.hypot(x-bounds[0],y-bounds[1]));
    const dy=radius*Math.abs(Math.sin(cam.el))+(top-floor)*Math.abs(Math.cos(cam.el))/2;
    box3.splice(0,4,u-radius,t-dy,u+radius,t+dy);
  }
  v.frame(w,h,box3,Math.min(46,w*.085),Math.min(94,h*.16));
  grid3(c,v,bounds,floor,project);
  const anchor=rect(...bounds).slice(0,4);
  if(shown.length>1&&cam.gap>1){
    c.strokeStyle="#7797a655";c.setLineDash([4,5]);
    const last=v.layers.at(-1),z=last.level.z+last.gap;
    for(const a of anchor)line(c,v.screen(project(...a,floor)),v.screen(project(...a,z)));
    c.setLineDash([]);
  }
  const selected=[];
  for(const {level,i,g,dx,dy,gap} of v.layers){
    const on=i===doc.active,coords=g.proj;
    c.save();c.translate(v.x+dx*v.k,v.y+dy*v.k);c.scale(v.k,v.k);
    if(opts.plates){
      for(const s of g.paths)if(s.role==="deck"&&closed(s.points)){
        poly(c,s.points.map(p=>project(...p,level.z)));
        c.fillStyle=on?"#93401cb0":"#354b58aa";c.fill();
      }
    }
    for(const detail of [true,false]){
      c.beginPath();
      for(let k=0;k<g.structure;k++){
        const id=g.owners[k];
        if(!!level.strokes[id].detail!==detail)continue;
        const j=k*6;
        if(on&&id===opts.selected)selected.push([coords[j]+dx,coords[j+1]+dy,coords[j+3]+dx,coords[j+4]+dy]);
        c.moveTo(coords[j],coords[j+1]);c.lineTo(coords[j+3],coords[j+4]);
      }
      c.strokeStyle=on?(detail?"#ff994fc7":"#ff8145"):(detail?"#8bb4c780":"#b4ced9b8");
      c.lineWidth=(on?(detail?.93:1.4):(detail?.71:1.07))/v.k;
      c.stroke();
    }
    for(const d of g.devices){
      c.strokeStyle=on?d.type.color:"#86aebdaa";c.lineWidth=(on?1.18:.7)/v.k;c.beginPath();
      for(let k=d.first*6;k<(d.first+d.count)*6;k+=6){
        c.moveTo(coords[k],coords[k+1]);c.lineTo(coords[k+3],coords[k+4]);
      }
      c.stroke();
    }
    c.restore();
  }
  c.lineWidth=2.5;c.strokeStyle=white;
  for(const [x,y,u,d] of selected)line(c,v.screen([x,y]),v.screen([u,d]));
  if(opts.dim&&w>350&&cam.gap>=2&&cam.el<1.15){
    let last=Infinity;
    for(const {i,level,gap} of v.layers){
      const a=anchor.map(p=>v.screen(project(...p,level.z+gap))).sort((a,b)=>a[0]-b[0])[0];
      if(a[1]>last-16||a[1]>h-34||a[1]<20||a[0]<27)continue;
      last=a[1];
      const color=i===doc.active?orange:"#a7bfcd";
      c.strokeStyle=color;c.lineWidth=1;line(c,[a[0]-12,a[1]],a);
      text(c,code(i),a[0]-15,a[1],color,10,"#0c1217","right");
    }
  }
  compass(c,h,project);
  return true;
}
