// North-up site window. The viewport, contours, device anchors and laser
// bounds are all in project metres. The canvas is only a display cache.
import {context,mono} from "../web_map_studio/atlas.js";
import {clamp,closed} from "./geometry.js";
import {heightOn} from "./facility-field.js";
import {contours} from "./site-plot.js";
import {routeTypes} from "./routes.js";

function canvas(w,h){
  const el=document.createElement("canvas");el.width=w;el.height=h;return el;
}
function palette(pixels,k,a,b,c,alpha=255){
  pixels[k]=a;pixels[k+1]=b;pixels[k+2]=c;pixels[k+3]=alpha;
}
function bake(grid,preview){
  const {photo,heights:z,cell,w,h}=grid;
  const width=preview?480:Math.min(1920,Math.max(960,photo?.width||0));
  const height=Math.round(width*.8);
  const shade=z?canvas(width,height):null,base=shade?.getContext("2d");
  const ortho=photo?canvas(width,height):null,image=ortho?.getContext("2d");
  const relief=base?.createImageData(width,height),color=image?.createImageData(width,height);
  const intensity=new Float32Array(w*h);
  let min=Infinity,max=-Infinity;
  if(z)for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=j*w+i,t=z[k];if(!Number.isFinite(t))continue;
    min=Math.min(min,t);max=Math.max(max,t);
    const dz=idx=>Number.isFinite(z[idx])?z[idx]:t;
    const u=(dz(i===w-1?k:k+1)-dz(i===0?k:k-1))/(2*cell);
    const v=(dz(j===h-1?k:k+w)-dz(j===0?k:k-w))/(2*cell);
    intensity[k]=clamp((.62+.91*u-.68*v)/Math.hypot(1,u,v),0,1);
  }
  if(z||photo)for(let r=0;r<height;r++){
    const y=(1-(r+.5)/height)*(h-1),j=Math.floor(y),fy=y-j;
    for(let col=0;col<width;col++){
      const x=(col+.5)*(w-1)/width,i=Math.floor(x),fx=x-i;
      const k=j*w+i,p=(r*width+col)*4;
      const a=(1-fx)*(1-fy),b=fx*(1-fy),c=(1-fx)*fy,d=fx*fy;
      if(z){
        const elev=a*z[k]+b*z[k+1]+c*z[k+w]+d*z[k+w+1];
        if(Number.isFinite(elev)){
          const level=(elev-min)/Math.max(max-min,.1);
          const light=a*intensity[k]+b*intensity[k+1]+c*intensity[k+w]+d*intensity[k+w+1];
          palette(relief.data,p,9+38*level+49*light,18+45*level+64*light,24+43*level+70*light);
        }
      }
      if(photo){
        const m=photo.map,t=2*k,n=t+2*w;
        const u=Math.floor((m[t]*a+m[t+2]*b+m[n]*c+m[n+2]*d)*photo.width);
        const v=Math.floor((m[t+1]*a+m[t+3]*b+m[n+1]*c+m[n+3]*d)*photo.height);
        if(u<0||v<0||u>=photo.width||v>=photo.height)continue;
        const q=(v*photo.width+u)*4,src=photo.rgba;
        palette(color.data,p,src[q],src[q+1],src[q+2],src[q+3]);
      }
    }
  }
  if(relief)base.putImageData(relief,0,0);
  if(color)image.putImageData(color,0,0);
  const lines=z?contours(grid):null;
  let dots=null;
  if(grid.cloud){
    dots=canvas(1800,1440);
    const c=dots.getContext("2d"),{xyz,ids,source}=grid.cloud;
    const scale=1800/((w-1)*cell);
    const dot=clamp(Math.sqrt(180000/ids.length)*1.6,1.7,5);
    for(let kind=0;kind<=1;kind++){
      c.fillStyle=kind?"#f8a966":"#8bd5e1";
      for(let k=0;k<ids.length;k++){
        const attr=source.points[ids[k]*4+3];
        if((((attr>>>16)&255)===2?0:1)!==kind)continue;
        c.globalAlpha=.35+.65*Math.min(1,(attr&65535)/source.top);
        c.fillRect((xyz[3*k]-grid.x)*scale-dot/2,1440-(xyz[k*3+1]-grid.y)*scale-dot/2,dot,dot);
      }
    }
  }
  return {shade,ortho,lines,dots};
}

function label(c,text,x,y,tint="#c7e2e7",align="left",size=10){
  c.fillStyle=tint;c.font=size+"px "+mono;c.textBaseline="middle";c.textAlign=align;
  c.fillText(text,x,y);
}
function line(c,x,y,u,v,tint,weight=1){
  c.lineWidth=weight;c.strokeStyle=tint;
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function nice(n){
  const scale=10**Math.floor(Math.log10(n));
  return [1,2,5,10].map(k=>k*scale).find(k=>k>=n);
}
export function frame(pose,w,h){
  const pad=w>600?30:20;
  const k=Math.min(w-2*pad,(h-2*pad)*1.25)/pose.width;
  const width=pose.width*k,height=width*.8,left=(w-width)/2,top=(h-height)/2;
  return {k,width,height,left,top,w,h,
    pt:(x,y)=>[w/2+(x-pose.x)*k,h/2-(y-pose.y)*k],
    local:(x,y)=>[pose.x+(x-w/2)/k,pose.y-(y-h/2)/k]};
}

function strokes(c,f,scene,level){
  const {paths,devices}=scene.parts[level];
  c.save();
  c.translate(...f.pt(0,0));c.scale(f.k,-f.k);
  const detailed=f.k>=8;
  for(const r of scene.doc.context??[]){
    c.beginPath();for(const p of r.points)c.lineTo(...p);
    c.setLineDash([5/f.k,4/f.k]);c.strokeStyle=routeTypes[r.kind].color;c.lineWidth=1.3/f.k;c.stroke();
  }
  c.setLineDash([]);
  const pens=[new Path2D(),new Path2D(),new Path2D()];
  for(const path of paths){
    if(path.role==="guide"||path.overhead||path.detail&&f.k<3||!path.points.length)continue;
    const pen=pens[path.role==="deck"?0:path.detail?1:2];
    pen.moveTo(...path.points[0]);for(let i=1;i<path.points.length;i++)pen.lineTo(...path.points[i]);
    if(path.role==="deck"&&closed(path.points)){
      c.beginPath();for(const p of path.points)c.lineTo(...p);c.fillStyle="#091420e0";c.fill();
    }
  }
  for(let i=0;i<3;i++){
    c.strokeStyle=["#badde5","#9bcde6b0","#e9faffca"][i];
    c.lineWidth=[1.45,detailed ? .84 : .58,1.16][i]/f.k;c.stroke(pens[i]);
  }
  for(const d of devices){
    const [x,y]=d.anchor;
    c.strokeStyle=d.type.color;c.lineWidth=1.3/f.k;
    if(f.k<13&&d.type.group!=="opening"){
      const r=1.6/f.k;c.fillStyle=d.type.color;c.fillRect(x-r,y-r,2*r,2*r);
    }else{
      c.beginPath();
      for(const line of d.plan){
        c.moveTo(...line[0]);for(const p of line)c.lineTo(...p);
      }
      c.stroke();
    }
  }
  c.restore();
}

// The axes refer to the plan, which can be rotated relative to true north.
function ticks(c,pose,f,grid){
  const {left:x,top:y,width:w,height:h,k}=f;
  const step=nice(80/k);
  const tint="#91a9b5",pen="#b4e7fa22";
  for(const axis of [0,1]){
    const first=f.local(x,y+h)[axis],last=f.local(x+w,y)[axis];
    for(let i=Math.ceil(first/step),n=0;n<32&&i*step<=last;i++,n++){
      const t=i*step,[a,b]=f.pt(t,t);
      if(grid){
        if(axis)line(c,x,b,x+w,b,pen);
        else line(c,a,y,a,y+h,pen);
        continue;
      }
      const value=Number(t.toFixed(2)).toString();
      if(axis){
        line(c,x-4,b,x,b,tint);line(c,x+w,b,x+w+4,b,tint);
        if(x>24&&b>y+18&&b<y+h-18){
          c.save();c.translate(x-15,b);c.rotate(-Math.PI/2);
          label(c,value,0,0,tint,"center");c.restore();
        }
      }else{
        line(c,a,y-4,a,y,tint);line(c,a,y+h,a,y+h+4,tint);
        if(a>x+25&&a<x+w-25&&y>22)label(c,value,a,y-15,tint,"center");
      }
    }
  }
  if(grid)return;
  const scale=nice(Math.min(47,w/7)/k),end=x+w-2,start=end-scale*k,t=y+h+12;
  c.strokeStyle="#73919f";c.lineWidth=1;c.strokeRect(x,y,w,h);
  line(c,start,t,end,t,tint,2);line(c,start,t-3,start,t+2,tint);line(c,end,t-3,end,t+2,tint);
  label(c,Number(scale.toFixed(2))+" m",start-7,t,tint,"right");
  label(c,"+Y ↑",x,t,tint);
}

function drawLayer(c,images,show,f,at){
  const {shade,ortho,dots,lines}=images;
  const [x,y]=f.pt(at.x-at.width*.5,at.y+at.width*.4),w=at.width*f.k;
  if(show.terrain&&shade)c.drawImage(shade,x,y,w,w*.8);
  if(show.imagery&&ortho){
    c.globalAlpha=show.terrain&&shade ? .32 : 1;
    c.drawImage(ortho,x,y,w,w*.8);c.globalAlpha=1;
  }
  if(show.contours&&lines){
    c.save();c.translate(...f.pt(0,0));c.scale(f.k,-f.k);
    const pens=[new Path2D(),new Path2D()];
    for(const {u,v,major} of lines.lines){
      const pen=pens[+major];pen.moveTo(...u);pen.lineTo(...v);
    }
    for(let k=0;k<2;k++){
      c.strokeStyle=k?"#c6e8ea94":"#b3deee63";c.lineWidth=(k?1.15:.64)/f.k;c.stroke(pens[k]);
    }
    c.restore();
  }
  if(show.points&&dots)c.drawImage(dots,x,y,w,w*.8);
}

function callout(c,f,device){
  const [x,y]=f.pt(...device.anchor),ink=device.type.color;
  const {left,top,width,height}=f;
  if(x<left||x>left+width||y<top||y>top+height)return;
  c.save();c.beginPath();c.rect(left,top,width,height);c.clip();
  const tag=device.item.tag;
  const span=Math.min(155,width*.65,tag.length*7+24);
  const dx=x+span+33<left+width?1:-1,dy=y>top+53?-1:1;
  const a=x+dx*25,b=y+dy*33;
  line(c,x+dx*6,y+dy*7,a,b,ink,1.25);
  const start=dx===1?a:a-span;
  c.fillStyle="#080c10f7";c.fillRect(start,b-13,span,26);
  c.fillStyle=ink;c.fillRect(start+(dx===1?0:span-2),b-13,2,26);
  c.font="11px "+mono;c.textAlign="center";c.textBaseline="middle";
  c.fillText(tag,start+span/2,b,span-12);
  c.strokeStyle=ink;c.lineWidth=1.35;
  c.beginPath();c.arc(x,y,10,0,Math.PI*2);c.stroke();
  c.restore();
}

function profile(canvas,grid,pose,[x,y]){
  const {c,w,h}=context(canvas);
  if(w<1||h<1)return;
  const rows=[],base=pose.x-pose.width*.5;
  let min=Infinity,max=-Infinity;
  if(grid?.heights)for(let j=0;j<=200;j++){
    const z=heightOn(grid,base+j*pose.width/200,y);
    if(z!=null){min=Math.min(min,z);max=Math.max(max,z);}
    rows.push(z);
  }
  if(!Number.isFinite(min)){
    label(c,"No elevations on this line",w/2,h/2,"#8b9ea3","center");return;
  }
  const span=Math.max(.1,max-min),px=42;
  const u=i=>px+(w-px-2)*i/200,v=z=>h-12-(z-min)*(h-24)/span;
  for(const k of [0,.5,1]){
    const z=min+k*span;
    line(c,px,v(z),w,v(z),"#38505d90");
    if(k!==.5)label(c,(grid.zero+z).toFixed(1),px-5,v(z),"#98b2bd","right",9);
  }
  const curve=new Path2D(),area=new Path2D();
  let started=false;
  for(let i=0;i<rows.length;i++){
    const z=rows[i];
    if(z==null){started=false;continue;}
    if(!started){curve.moveTo(u(i),v(z));area.moveTo(u(i),h);started=true;}
    curve.lineTo(u(i),v(z));area.lineTo(u(i),v(z));
    if(rows[i+1]==null)area.lineTo(u(i),h);
  }
  c.fillStyle="#6ed5fb26";c.fill(area);c.lineWidth=1.4;c.strokeStyle="#a4e1ef";c.stroke(curve);
  const at=u((x-base)/pose.width*200),e=heightOn(grid,x,y);
  line(c,at,2,at,h-2,"#ff8c5b");
  if(e!=null){c.fillStyle="#ffa26e";c.fillRect(at-2.5,v(e)-2.5,5,5);}
}

export class WindowPlot{
  constructor(map,strip,scene){
    this.map=map;this.strip=strip;this.scene=scene;
    this.base=document.createElement("canvas");
  }
  paint(pose,result,show,cursor,update,level,device){
    const {c,w,h,d}=context(this.map);
    if(w<48||h<48)return;
    const f=frame(pose,w,h);
    const {left,top,width,height}=f;
    const grid=result?.grid;
    if(result!==this.last){
      this.last=result;this.images=grid?bake(grid,result.preview):null;
      update=true;
    }
    // A moving crosshair need only composite the cached background.
    if(update||this.base.width!==this.map.width||this.base.height!==this.map.height){
      this.base.width=this.map.width;this.base.height=this.map.height;
      const b=this.base.getContext("2d");
      b.setTransform(d,0,0,d,0,0);
      b.save();b.beginPath();b.rect(left,top,width,height);b.clip();
      b.fillStyle="#0a1218";b.fillRect(left,top,width,height);
      if(result)drawLayer(b,this.images,show,f,result.pose);
      ticks(b,pose,f,true);
      if(show.plan)strokes(b,f,this.scene,level);
      b.restore();ticks(b,pose,f,false);
    }
    c.drawImage(this.base,0,0,w,h);
    const probe=cursor??[pose.x,pose.y];
    const [x,y]=f.pt(...probe);
    const z=grid?heightOn(grid,...probe):null;
    if(grid?.heights){
      c.setLineDash([6,5]);line(c,left,y,left+width,y,"#ffb08bcc");c.setLineDash([]);
    }
    if(cursor||grid?.heights){
      c.strokeStyle="#ff9162";c.lineWidth=1.45;
      c.beginPath();c.arc(x,y,5,0,2*Math.PI);c.stroke();
      line(c,x,y-10,x,y-5,"#ff986a");line(c,x,y+5,x,y+10,"#ff986a");
    }
    if(device&&show.plan)callout(c,f,device);
    profile(this.strip,grid,pose,probe);
    return {x:probe[0],y:probe[1],elevation:z==null?null:z+grid.zero,step:this.images?.lines?.step};
  }
}
