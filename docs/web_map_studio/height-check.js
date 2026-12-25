import {heightAt,projection} from "./survey.js";
import {isNadGrid,fromGrid,solve,modelNames} from "./reference.js";

export const compatible=g=>isNadGrid(g?.epsg) && g.epoch===2010 && Object.hasOwn(modelNames,g.model);

// Only compare heights in the documented project model. A missing
// realisation, grid sample or containing cell leaves the difference blank.
export function assessmentSurface(original,unit){
  const {width,height,transform,registration:g,values}=original;
  if(!compatible(g)||unit!=="NAVD88")throw new Error("Use a NAVD88 grid with a known geoid and NAD83(2011) at epoch 2010.00.");
  const [x,a,b,y,c,d]=transform,det=a*d-b*c;
  if(!Number.isFinite(det)||det===0 || values.length!==width*height)throw new Error("Invalid elevation grid.");
  const at=(i,j)=>[x+a*i+b*j,y+c*i+d*j];
  const corners=[at(0,0),at(0,height),at(width,0),at(width,height)];
  const bounds=[Math.min(...corners.map(p=>p[0])),Math.min(...corners.map(p=>p[1])),
                Math.max(...corners.map(p=>p[0])),Math.max(...corners.map(p=>p[1]))];
  const pixel=(east,north)=>[(d*(east-x)-b*(north-y))/det,(a*(north-y)-c*(east-x))/det];
  const heightAtPoint=(e,n)=>{
    const [i,j]=pixel(e,n);
    if(!(i>=0 && i<width && j>=0 && j<height))return undefined;
    if(!Number.isFinite(values[Math.floor(j)*width+Math.floor(i)]))return null;
    return heightAt(values,i,j,width,height);
  };
  return {g,bounds,pixel,heightAtPoint,original};
}

// Keep original order for the complete CSV. Stable absolute ordering gives
// ties a predictable order and also supplies the nearest-rank percentile.
function rankedRows(rows){
  return rows.filter(row=>Number.isFinite(row.delta)).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
}

function statistics(wasm,ranked){
  const n=ranked.length;
  if(!n)return null;
  const input=new Float64Array(wasm.memory.buffer,wasm.survey_input(),32768);
  const output=new Float64Array(wasm.memory.buffer,wasm.survey_output(),4);
  let sum=0,abs=0,squares=0,max=0;
  for(let i=0;i<n;i+=input.length){
    const count=Math.min(input.length,n-i);
    for(let k=0;k<count;k++)input[k]=ranked[i+k].delta;
    if(wasm.survey_residuals(wasm.survey_input(),count)!==count)throw new Error("Height difference out of range.");
    sum+=output[0]*count;abs+=output[1]*count;squares+=output[2]**2*count;max=Math.max(max,output[3]);
  }
  const p95=Math.abs(ranked[n-Math.ceil(n*.95)].delta);
  return {n,mean:sum/n,mae:abs/n,rmse:Math.sqrt(squares/n),p95,max};
}

export function residualStats(wasm,rows){
  return statistics(wasm,rankedRows(rows));
}

// A blank limit shows all matched points. A numeric limit is strict,
// in metres, applied to unrounded signed differences of either sign.
export function aboveLimit(ranked,limit){
  if(limit===null)return ranked;
  if(!Number.isFinite(limit) || limit<0)return [];
  let lo=0,hi=ranked.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(Math.abs(ranked[mid].delta)>limit)lo=mid+1;
    else hi=mid;
  }
  return ranked.slice(0,lo);
}

// Do not require a geoid lookup when both heights are already NAVD88
// in the same model. Different models are reconciled through h=H+N.
function compare(wasm,proj,models,surface,p){
  const g=surface.g;
  if(p.epoch!==g.epoch)return {reason:"Epoch mismatch"};
  let {lon,lat}=p,H=p.h;
  const grid=p.grid;
  if(grid && (!Number.isFinite(lon) || !Number.isFinite(lat)) && (grid.epsg!==g.epsg || p.model!==g.model)){
    const ll=fromGrid(wasm,grid.east,grid.north,grid.epsg);
    if(!ll)return {reason:"Invalid source grid coordinate"};
    [lon,lat]=ll;
  }
  if(p.kind!=="navd88" || p.model!==g.model){
    let solved;
    try{solved=solve(wasm,models,{...p,lon,lat},6319);}
    catch(e){return {reason:e.message};}
    const height=solved.heights?.[g.model];
    if(!height)return {reason:"Missing geoid coverage"};
    H=height.H;
    ({lon,lat}=solved.nad);
  }else if(p.frame!==6319)return {reason:"Incompatible NAVD88 frame"};
  const xy=grid?.epsg===g.epsg ? [grid.east,grid.north] : proj.utm(lon,lat,g.epsg);
  if(!xy)return {reason:"Outside project zone"};
  const [east,north]=xy;
  const z=surface.heightAtPoint(east,north);
  if(!Number.isFinite(z))return {east,north,H,reason:z===null?"No elevation in cell":"Outside terrain"};
  return {east,north,H,z,delta:z-H};
}

export function* groundPoints(cloud){
  const {registration:g,vertical,points}=cloud;
  if(!compatible(g)||vertical!==5703)throw new Error("Select a registered NAVD88 cloud with a known geoid.");
  for(let i=0;i<points.length;i+=4){
    if(((points[i+3]>>>16)&255)!==2)continue;
    yield {name:"LiDAR "+(i/4+1),frame:6319,source:"LiDAR",classification:2,kind:"navd88",
           epoch:g.epoch,model:g.model,h:points[i+2],grid:{epsg:g.epsg,east:points[i],north:points[i+1]}};
  }
}

// Release the UI between strips. Data views are never held across an
// asynchronous boundary because the other map tools share Wasm scratch.
export async function assess(wasm,models,surface,points,signal){
  signal?.throwIfAborted();
  const rows=[],reasons=new Map(),proj=projection(wasm);
  for(const p of points){
    const row={point:p,...compare(wasm,proj,models,surface,p)};
    rows.push(row);
    if(row.reason)reasons.set(row.reason,(reasons.get(row.reason)||0)+1);
    if(rows.length%4096===0){
      await new Promise(resolve=>setTimeout(resolve,0));
      signal?.throwIfAborted();
    }
  }
  const ranked=rankedRows(rows);
  return {rows,reasons,ranked,worst:ranked[0]??null,stats:statistics(wasm,ranked)};
}

export function differenceCSV(surface,rows,limit=null){
  const out=["name,source_frame_epsg,source_epoch,source_height_m,height_type,source_model,grid_epsg,grid_epoch,grid_model,easting_m,northing_m,point_navd88_m,terrain_navd88_m,terrain_minus_point_m,reason,source_grid_epsg,source_easting_m,source_northing_m,source_longitude_deg,source_latitude_deg"];
  if(limit!==null)out[0]+=",limit_m,absolute_difference_rank";
  const {g}=surface;
  const quote=s=>'"'+s.replaceAll('"','""')+'"';
  for(const row of rows){
    const {point:p,east,north,H,z,delta,reason}=row;
    const cells=[quote(p.name),p.frame,p.epoch,p.h,p.kind,p.kind==="navd88"?p.model:"",g.epsg,g.epoch,g.model,
                 east,north,H,z,delta,quote(reason||""),p.grid?.epsg,p.grid?.east,p.grid?.north,p.lon,p.lat];
    if(limit!==null)cells.push(limit,out.length);
    out.push(cells.join(","));
  }
  return out.join("\r\n")+"\r\n";
}
