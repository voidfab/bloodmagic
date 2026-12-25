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

export function residualStats(wasm,rows){
  const input=new Float64Array(wasm.memory.buffer,wasm.survey_input(),32768);
  const output=new Float64Array(wasm.memory.buffer,wasm.survey_output(),4);
  let sum=0,abs=0,squares=0,max=0;
  const sorted=[];
  for(const row of rows){
    if(Number.isFinite(row.delta))sorted.push(row.delta);
  }
  const n=sorted.length;
  if(!n)return null;
  for(let i=0;i<n;i+=input.length){
    const count=Math.min(input.length,n-i);
    input.set(sorted.slice(i,i+count));
    if(wasm.survey_residuals(wasm.survey_input(),count)!==count)throw new Error("Height difference out of range.");
    sum+=output[0]*count;abs+=output[1]*count;squares+=output[2]**2*count;max=Math.max(max,output[3]);
  }
  for(let i=0;i<n;i++)sorted[i]=Math.abs(sorted[i]);
  sorted.sort((a,b)=>a-b);
  return {n,mean:sum/n,mae:abs/n,rmse:Math.sqrt(squares/n),p95:sorted[Math.ceil(n*.95)-1],max};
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
  let worst=null;
  for(const p of points){
    const row={point:p,...compare(wasm,proj,models,surface,p)};
    rows.push(row);
    if(row.reason)reasons.set(row.reason,(reasons.get(row.reason)||0)+1);
    else if(!worst || Math.abs(row.delta)>Math.abs(worst.delta))worst=row;
    if(rows.length%4096===0){
      await new Promise(resolve=>setTimeout(resolve,0));
      signal?.throwIfAborted();
    }
  }
  return {rows,reasons,worst,stats:residualStats(wasm,rows)};
}

export function differenceCSV(surface,rows){
  const out=["name,source_frame_epsg,source_epoch,source_height_m,height_type,source_model,grid_epsg,grid_epoch,grid_model,easting_m,northing_m,point_navd88_m,terrain_navd88_m,terrain_minus_point_m,reason,source_grid_epsg,source_easting_m,source_northing_m,source_longitude_deg,source_latitude_deg"];
  const {g}=surface;
  const quote=s=>'"'+s.replaceAll('"','""')+'"';
  for(const row of rows){
    const {point:p,east,north,H,z,delta,reason}=row;
    out.push([quote(p.name),p.frame,p.epoch,p.h,p.kind,p.kind==="navd88"?p.model:"",g.epsg,g.epoch,g.model,
              east,north,H,z,delta,quote(reason||""),p.grid?.epsg,p.grid?.east,p.grid?.north,p.lon,p.lat].join(","));
  }
  return out.join("\r\n")+"\r\n";
}
