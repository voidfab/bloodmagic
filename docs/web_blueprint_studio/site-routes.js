// Surface boundaries follow the actual terrain. A utility carries a positive
// burial depth. Neither acquires a fabricated ellipsoid elevation on export.
import {heightOn} from "./facility-field.js";
import {mono} from "../web_map_studio/atlas.js";
import {distance} from "./geometry.js";

import {routeTypes} from "./routes.js";

function routeEdges(grid,route,limit){
  const out=[];
  // Use the registered surface only where it has coverage. Work budgets
  // scale with the source vertex count and cap subdivision on long runs.
  const step=grid?.cell??1;
  for(let j=1;j<route.points.length;j++){
    const a=route.points[j-1],b=route.points[j];
    const n=grid?.heights?Math.min(1+Math.floor(limit/route.points.length),Math.max(1,Math.ceil(distance(a,b)/step))):1;
    let prev=null;
    for(let i=0;i<=n;i++){
      const x=a[0]+(b[0]-a[0])*i/n,y=a[1]+(b[1]-a[1])*i/n;
      const z=grid?.heights?heightOn(grid,x,y):0;
      if(z==null){prev=null;continue;}
      const p=[x,y,z-route.depth];
      if(prev)out.push(...prev,...p);
      prev=p;
    }
  }
  return Float64Array.from(out);
}
const compiled=new WeakMap();
export function drawRoutes(c,fm,s,scene,overhead=false){
  const grid=s.ground?.grid,routes=scene.doc.context;
  if(!routes?.length)return;
  c.save();c.font="10px "+mono;c.textBaseline="middle";
  const limit=Math.floor(32000/routes.length);
  for(const r of routes){
    const boundary=r.kind==="boundary";
    if(boundary?!s.parcel:!s.services)continue;
    let data=compiled.get(r);
    if(!data||data.key!==grid?.heights){
      data={key:grid?.heights,xyz:routeEdges(grid,r,limit)};compiled.set(r,data);
    }
    const {xyz,mask}=fm.planes.length?scene.kernel.clip(data.xyz,fm.planes):data;
    const screen=(j)=>fm.screen(xyz[j],xyz[j+1],xyz[j+2]);
    c.beginPath();
    for(let j=0;j<xyz.length;j+=6){
      if(mask&&!mask[j/6])continue;
      c.moveTo(...screen(j));c.lineTo(...screen(j+3));
    }
    const color=routeTypes[r.kind].color;
    c.strokeStyle="#091219bd";c.lineWidth=boundary?2.5:3.9;c.stroke();
    c.setLineDash(boundary?[8,5,2,5]:[10,4]);c.lineWidth=boundary?1.15:1.75;c.strokeStyle=color;c.stroke();c.setLineDash([]);
    if(fm.profile||!xyz.length||fm.planes.length||fm.w<530)continue;
    const [a,b]=screen(0);
    c.fillStyle="#0a151b";c.fillRect(a-3,b-3,6,6);c.lineWidth=1.3;c.strokeRect(a-3,b-3,6,6);
    if(overhead)continue;
    const text=r.name.toUpperCase().slice(0,22)+(r.depth?"   −"+r.depth+" m":"");
    const w=c.measureText(text).width+12;
    const x=a<fm.w/2?a-w-6:a+6;
    if(x<0||x+w>fm.w||b<12||b>fm.h-12)continue;
    c.fillStyle="#091116e8";c.fillRect(x,b-9,w,18);
    c.fillStyle=color;c.fillText(text,x+6,b);
  }
  c.restore();
}
