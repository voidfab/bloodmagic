import {GRID,pixel,position,mercator,geographic,heightAt} from "./survey.js";

import {mapGrid} from "./reference.js";

// Only declared, supported projected systems can link returns to a map.
// Preserve source XY for picking and CSV, including NAD83(2011) coordinates.
// Without an epoch a NAD83(2011) LAS link is labelled approximate.
export function cloudFrame(cloud,proj) {
  if(!cloud)return null;
  const {lo,hi,epsg}=cloud;
  const grid=mapGrid(proj,cloud.registration?.epsg??epsg,cloud.registration?.epoch);
  if(!grid && epsg!==3857)return null;
  const ll=(x,y)=>grid?grid.geographic(x,y):geographic(x,y);
  const locate=(x,y)=>{
    const p=ll(x,y);
    if(!p || Math.abs(p[0])>180 || Math.abs(p[1])>85.05112878)return null;
    return pixel(...p);
  };
  const source=(x,y)=>{
    const p=position(x,y);
    return grid?grid.projected(...p):mercator(...p);
  };
  const corners=[[lo[0],hi[1]],[hi[0],hi[1]],[hi[0],lo[1]],[lo[0],lo[1]]].map(p=>locate(...p));
  if(corners.some(p=>!p))return null;
  const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
  const overlap=Math.min(...xs)<GRID.width && Math.max(...xs)>0 && Math.min(...ys)<GRID.height && Math.max(...ys)>0;
  return {corners,source,locate,overlap,approximate:grid?.approximate??false,
    contains:(x,y)=>x>=lo[0] && y>=lo[1] && x<=hi[0] && y<=hi[1]};
}

// Clip the centre line in its source grid. Station remains measured from A
// even if the line starts outside the footprint. Only the plot is cropped.
export function clipLine(a,b,lo,hi) {
  if(!a || !b)return null;
  const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
  if(!Number.isFinite(length) || length<1e-6)return null;
  const ux=dx/length,uy=dy/length;
  let start=0,end=length;
  for(const [k,u] of [[0,ux],[1,uy]]){
    if(u===0){if(a[k]<lo[k] || a[k]>hi[k])return null;continue;}
    const r=(lo[k]-a[k])/u,s=(hi[k]-a[k])/u;
    start=Math.max(start,Math.min(r,s));end=Math.min(end,Math.max(r,s));
    if(end<=start)return null;
  }
  return {a,b,start,end,length,at:(d,offset=0)=>[a[0]+ux*d-uy*offset,a[1]+uy*d+ux*offset]};
}

// The WASM module and the native library use the same signed station and
// offset calculation. Recompute only when the line or dataset changes.
export function stations(wasm,cloud,line) {
  const {points,count}=cloud;
  const input=wasm.survey_input(),memory=wasm.memory.buffer;
  const src=new Float64Array(memory,input,8192*4);
  const out=new Float64Array(memory,wasm.survey_output(),8192*2);
  const xy=new Float64Array(count*2);
  for(let i=0;i<count;i+=8192) {
    const n=Math.min(8192,count-i);
    src.set(points.subarray(i*4,(i+n)*4));
    if(!wasm.survey_stations(input,n*4,...line.a,...line.b))throw new Error("Invalid LiDAR section");
    xy.set(out.subarray(0,n*2),i*2);
  }
  return xy;
}

// The profile draws the original cloud elevations. Do not draw a second
// surface on that axis when the two declared registrations conflict.
export function traceConflict(terrain,cloud){
  if(Number.isFinite(terrain?.epoch) && Number.isFinite(cloud?.epoch) && terrain.epoch!==cloud.epoch)
    return "Terrain hidden. Coordinate epochs differ.";
  if(terrain?.model && cloud?.model && terrain.model!==cloud.model)
    return "Terrain hidden. Geoids differ. Use Check elevations in Control.";
  return "";
}
export function groundTrace(survey,cloud,frame,line) {
  if(!survey.grid || GRID.unit!=="NAVD88" || cloud.vertical!==5703 || traceConflict(GRID.registration,cloud.registration))return null;
  const trace=[];
  for(let k=0;k<=256;k++) {
    const d=line.start+(line.end-line.start)*k/256;
    const p=frame.locate(...line.at(d));
    const z=!p?null:survey.native?survey.native.sample(...p):heightAt(survey.grid,...p);
    trace.push([d,z]);
  }
  return trace.some(sample=>sample[1]!==null)?trace:null;
}
