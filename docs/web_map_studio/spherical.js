import {tileId} from "./pmtiles.js";
import {clamp} from "./cartography.js";
import {WORLD,HALF,mercator,geographic} from "./survey.js";

// The freestanding module uses one scratch area. Copy each result before
// another call so a subsequent probe can never mutate a saved path.
export function arc(wasm,a,b,n=0){
  if(!Number.isInteger(n)||n<0||n>8192||!wasm.atlas_arc(a[0],a[1],b[0],b[1],n))return null;
  const data=new Float64Array(wasm.memory.buffer,wasm.survey_output(),2+(n?2*(n+1):0));
  const points=[];
  for(let i=2;i<data.length;i+=2)points.push([data[i],data[i+1]]);
  return {metres:data[0],bearing:data[1]<0?null:data[1],points};
}

export function pick(wasm,lon,lat,east,north){
  if(!wasm.atlas_pick(lon,lat,east,north))return null;
  return Array.from(new Float64Array(wasm.memory.buffer,wasm.survey_output(),2));
}

// Regional measurements. Positions are always lon,lat. An unclosed area
// gets a closing segment exactly once. Invalid triangles fail the polygon.
export function measure(wasm,points,closed=false){
  let metres=0,area=0;
  if(!points.length)return {metres,area:null};
  const ring=closed&&points.length>2,first=points[0];
  for(let i=1;i<points.length+Number(ring);i++){
    const p=points[i-1],q=points[i%points.length],part=arc(wasm,p,q);
    if(!part)return null;
    metres+=part.metres;
    if(ring && i>1 && i<points.length){
      if(!wasm.atlas_area(first[0],first[1],p[0],p[1],q[0],q[1]))return null;
      area+=new Float64Array(wasm.memory.buffer,wasm.survey_output(),1)[0];
    }
  }
  return {metres,area:ring?Math.abs(area):null};
}

// Split sampled arcs at the antimeridian for RFC 7946 consumers. Interpolate
// a latitude on the crossing segment, never connect +179 to -179 in a GIS.
export function pathGeometry(points){
  const parts=[];let part=[];
  for(const [lon,lat] of points){
    if(part.length){
      const [x,y]=part.at(-1);
      if(Math.abs(lon-x)>180){
        const cut=x>0?180:-180;
        const dx=lon+2*cut-x;
        const at=dx===0?lat:y+(lat-y)*(cut-x)/dx;
        if(x!==cut||y!==at)part.push([cut,at]);
        if(part.length>1)parts.push(part);
        part=[[-cut,at]];
      }
    }
    if(!part.length||part.at(-1)[0]!==lon||part.at(-1)[1]!==lat)part.push([lon,lat]);
  }
  if(part.length>1)parts.push(part);
  if(!parts.length)return {type:"Point",coordinates:points[0]};
  return parts.length===1?{type:"LineString",coordinates:parts[0]}:{type:"MultiLineString",coordinates:parts};
}

export function address(lon,lat,z){
  if(!Number.isInteger(z)||z<0||z>26||!Number.isFinite(lon)||Math.abs(lon)>180||
     !Number.isFinite(lat)||Math.abs(lat)>85.0511287798066)return null;
  const [e,n]=mercator(lon,lat),size=2**z;
  const x=clamp(Math.floor((e+HALF)/WORLD*size),0,size-1),y=clamp(Math.floor((HALF-n)/WORLD*size),0,size-1);
  return {z,x,y,id:tileId(z,x,y),key:z+"/"+x+"/"+y};
}
export function tileBounds(z,x,y){
  const s=WORLD/2**z;
  return [...geographic(x*s-HALF,HALF-(y+1)*s),...geographic((x+1)*s-HALF,HALF-y*s)];
}

export function height(grid,lon,lat){
  const x=(lon+180)*6-.5,y=clamp((90-lat)*6-.5,0,1079);
  const j=Math.floor(x),u=x-j,k=Math.floor(y),v=y-k;
  const sample=row=>grid[row*2160+(j+2160)%2160]*(1-u)+grid[row*2160+(j+1)%2160]*u;
  return 16*(sample(k)*(1-v)+sample(Math.min(k+1,1079))*v);
}

export function locationInput(text){
  const pair=text.trim().split(/\s*,\s*|\s+/);
  if(pair.length!==2||!pair.every(s=>/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s)))return null;
  const [lat,lon]=pair.map(Number);
  return Math.abs(lat)<=90&&Math.abs(lon)<=180?[lon,lat]:null;
}
