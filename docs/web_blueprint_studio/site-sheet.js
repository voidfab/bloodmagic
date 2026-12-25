// Reproject the original sheet through the exact registration and site grid
// used by its traces. Subdivide visible patches only when an affine image
// transform departs from a sampled map point by more than a quarter pixel.
import {world} from "../web_map_studio/tile-source.js";
import {local} from "./geometry.js";
import {planPoints} from "./site-data.js";

const wrap=x=>x-Math.round(x);

function patch(sheet,x,y,w,h){
  const {floor,site,kernel,origin}=sheet,grid=[];
  for(const v of [y,y+h/2,y+h])for(const u of [x,x+w/2,x+w]){
    // Raster rows run down. Sheet geometry runs up.
    grid.push(local(floor.reg,[u,sheet.height-v]));
  }
  const gps=planPoints(kernel,grid,site);
  const samples=gps.map(p=>{
    if(Math.abs(p[1])>85.0511287798066)throw Error("The sheet extends beyond the map latitude limit.");
    const [u,v]=world(p);
    return [wrap(u-origin[0]),v-origin[1]];
  });
  // Centre the affine approximation on the true midpoint. Sample both
  // axes symmetrically to keep a rotated scan aligned with the plan.
  const [cx,cy]=samples[4];
  const a=(samples[5][0]-samples[3][0])/w,b=(samples[5][1]-samples[3][1])/w;
  const c=(samples[7][0]-samples[1][0])/h,d=(samples[7][1]-samples[1][1])/h;
  let error=0;
  for(let i=0;i<9;i++){
    const u=(i%3-1)*w/2,v=(Math.floor(i/3)-1)*h/2;
    error=Math.max(error,Math.hypot(cx+a*u+c*v-samples[i][0],cy+b*u+d*v-samples[i][1]));
  }
  return {x,y,w,h,a,b,c,d,cx,cy,error,corners:[gps[0],gps[2],gps[8],gps[6]]};
}

export function registerSheet(kernel,floor,site,image){
  if(!site||!floor.calibrated||!floor.reference||!image)return null;
  const {width,height}=floor.reference;
  const sheet={kernel,floor,site,image,width,height,origin:world([site.lon,site.lat])};
  sheet.root=patch(sheet,0,0,width,height);
  return sheet;
}

// Call paint with a source rectangle and its affine transform in CSS pixels.
// Each patch uses offsets from its centre to retain precision at high zoom.
export function sheetPatches(sheet,cam,pose,ratio,paint){
  const [x,y]=pose?.origin??[cam.x,cam.y],{w,h,scale}=cam;
  const {a=1,b=0,c=0,d=1}=pose??{};
  const dx=wrap(sheet.origin[0]-x),dy=sheet.origin[1]-y;
  const ox=w/2+(a*dx+c*dy)*scale,oy=h/2+(b*dx+d*dy)*scale;
  const magnification=pose?Math.max(1,Math.hypot(c,d)):1;
  function visit(p){
    const u=ox+(a*p.cx+c*p.cy)*scale,v=oy+(b*p.cx+d*p.cy)*scale;
    const ax=(a*p.a+c*p.b)*scale,ay=(b*p.a+d*p.b)*scale;
    const bx=(a*p.c+c*p.d)*scale,by=(b*p.c+d*p.d)*scale;
    const error=p.error*scale*magnification;
    const rx=(Math.abs(ax)*p.w+Math.abs(bx)*p.h)/2+error+1;
    const ry=(Math.abs(ay)*p.w+Math.abs(by)*p.h)/2+error+1;
    if(u+rx<0||v+ry<0||u-rx>w||v-ry>h)return;
    if(error*ratio>.25&&Math.max(p.w,p.h)>1){
      if(!p.children){
        const {x,y}=p,s=p.w/2,t=p.h/2;
        p.children=[patch(sheet,x,y,s,t),patch(sheet,x+s,y,s,t),
          patch(sheet,x,y+t,s,t),patch(sheet,x+s,y+t,s,t)];
      }
      for(const child of p.children)visit(child);
      return;
    }
    paint(p,ax,ay,bx,by,u,v);
  }
  visit(sheet.root);
}

export function drawSheet(c,sheet,cam,pose,ink,opacity,print){
  if(!sheet||opacity<=0)return;
  const {width,height}=c.canvas,ratio=c.getTransform().a;
  const canvas=print?document.createElement("canvas"):(sheet.buffer??=document.createElement("canvas"));
  if(width!==canvas.width)canvas.width=width;
  if(height!==canvas.height)canvas.height=height;
  const layer=canvas.getContext("2d");
  layer.clearRect(0,0,width,height);
  layer.save();
  if(ink){layer.fillStyle="#fff";layer.fillRect(0,0,width,height);}
  layer.imageSmoothingQuality="medium";
  sheetPatches(sheet,cam,pose,ratio,(p,a,b,d,e,x,y)=>{
    layer.setTransform(a*ratio,b*ratio,d*ratio,e*ratio,x*ratio,y*ratio);
    // Extend internal edges by one output pixel. Compositing the assembled
    // image once keeps slider opacity uniform at the boundaries.
    const sx=Math.hypot(a,b)*ratio,sy=Math.hypot(d,e)*ratio;
    if(!sx||!sy)return;
    const left=Math.max(0,p.x-1/sx),top=Math.max(0,p.y-1/sy);
    const sw=Math.min(sheet.width,p.x+p.w+1/sx)-left,sh=Math.min(sheet.height,p.y+p.h+1/sy)-top;
    layer.imageSmoothingEnabled=Math.max(sx,sy)<4;
    layer.drawImage(sheet.image,left,top,sw,sh,left-p.x-p.w/2,top-p.y-p.h/2,sw,sh);
  });
  layer.restore();
  if(ink){
    layer.save();
    layer.globalCompositeOperation="difference";layer.fillStyle="#fff";layer.fillRect(0,0,width,height);
    layer.globalCompositeOperation="multiply";layer.fillStyle="#97d5f3";layer.fillRect(0,0,width,height);
    layer.restore();
  }
  c.save();c.resetTransform();
  c.globalAlpha=opacity;
  if(ink)c.globalCompositeOperation="screen";
  c.drawImage(canvas,0,0);c.restore();
  if(print)canvas.width=canvas.height=0;
}
