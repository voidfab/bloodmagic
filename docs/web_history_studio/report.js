import {writeTiff} from "../web_map_studio/geotiff-export.js";
import {lightness,snowAt} from "./satellite.js";
import {selected} from "./revisions.js";

// Only named measurement fields cross the export boundary. Never serialize
// browser objects, file names, URLs, cache keys or full project records.
export function pixelTransform({west,north,step}){
  return [west-step/2,step,0,north+step/2,0,-step];
}

const finite=x=>Number.isFinite(x)?x:null;
function coordinates(data,x,y){
  return {column:x,row:y,east_m:data.west+data.step*x,north_m:data.north-data.step*y};
}
function reading(f,k){
  if(f.z)return {height_m:finite(f.z[k])};
  const a=k*4;
  return {rgb:f.rgba[a+3]===255?Array.from(f.rgba.subarray(a,a+3)):null,
    luma:finite(lightness(f.rgba,k)),original_class:f.originalCodes?.[k]||undefined,
    scene_class:f.codes?f.codes[k]||null:undefined};
}
function position(data,item){
  if(!item)return null;
  return {tag:item.tag,level:data.levels[data.rank.get(item.level)].name,
    type:item.kind,group:item.group,zone:item.zone,mount_m:item.mount,
    xyz_m:item.anchor.slice(),heading_rad:item.heading};
}

export function report(s){
  const {data,a,b,result:r,x,y}=s,{kind,frames}=data,A=frames[a],B=frames[b];
  const base={format:"bloodmagic-survey-history",version:1,kind,
    title:data.title,credit:data.credit,reference:data.local?undefined:data.reference,earlier:A.date,later:B.date,
    days:{minimum:B.first-A.last,maximum:B.last-A.first},
    view:s.view,split:s.view==="wipe"?s.split:undefined};
  if(kind==="building"){
    const {device,floor,status}=selected(s);
    return {...base,simulated:data.simulated,reference:"shared project metres, Z up",
      matching:"case-insensitive tag, named level and registered placement",
      counts:{added:r.added,removed:r.removed,revised:r.revised,unchanged:r.same},
      selection:{level:floor.name,tag:device?.tag??null,status},
      revisions:frames.map(f=>({date:f.date,levels:f.levels.size,edges:f.edges,placements:f.items.size})),
      placements:[...r.changes.values()].map(({before,after,status})=>
        ({status,earlier:position(data,before),later:position(data,after)}))};
  }
  const k=y*data.n+x;
  const survey={...base,grid:{epsg:data.epsg,coordinate_epoch:data.epoch??null,vertical_epsg:data.vertical??null,
    transform:pixelTransform(data),anchor:"upper left pixel corner",step_m:data.step,
    width:data.n,height:data.n,reference_date:data.refDate??null},
    probe:coordinates(data,x,y),
    acquisitions:frames.map(f=>({date:f.date,id:data.local?f.sceneId:f.id,record:data.local?undefined:f.source,acquired_utc:f.utc,source_spacing_m:f.spacing,
      valid:f.valid,source_transform:f.sourceTransform,source_shape:f.sourceShape,
      source_unit_epsg:f.sourceUnit,source_scale:f.sourceScale,source_offset:f.sourceOffset,
      probe:reading(f,k)})),
    coverage:r.coverage};
  if(kind==="surface"){
    return {...survey,quantity:"elevation change, B minus A",
      domain:"triangles with three paired samples on a southwest to northeast diagonal",
      probe_delta_m:finite(r.diff[k]),threshold_m:r.threshold,paired_nodes:r.nodes,
      extent_m2:r.extent,common_m2:r.measured,above_m2:r.rise,below_m2:r.fall,
      rise_m3:r.measured?r.gain:null,fall_m3:r.measured?r.loss:null,net_m3:r.net};
  }
  return {...survey,quantity:"display RGB root mean square distance",domain:"fully opaque pixel pairs",
    retained_classes:data.classified?(data.strict?[4,5,6,11]:[2,4,5,6,7,11]):undefined,
    paired:r.measured,threshold:r.threshold,above:r.changed,mean:r.mean,
    probe_distance:finite(r.diff[k]),display:s.classification?"snow/ice":"RGB",
    snow:r.snow?{...r.snow,mask:data.strict?"strict":"standard",probe:snowAt(s),source_class:11,source_spacing_m:20,
      counts:"10 m pixel centres with valid labels on both dates"}:undefined};
}

function cell(value){
  if(value==null)return "";
  if(typeof value==="number")return Number.isFinite(value)?String(value):"";
  const s=String(value);
  const safe=/^[\s\u0000-\u001f]*[=+@-]/.test(s)?"'"+s:s;
  return '"'+safe.replaceAll('"','""')+'"';
}
const csv=rows=>rows.map(row=>row.map(cell).join(",")).join("\r\n")+"\r\n";
function channels(f,k){
  if(f.z)return [f.z[k]];
  const i=k*4;
  const value=f.rgba[i+3]===255?Array.from(f.rgba.subarray(i,i+3)):[null,null,null];
  return [...value,lightness(f.rgba,k),f.codes?.[k]||null];
}
const fields=data=>data.kind==="surface"?["height_m"]:["red","green","blue","luma","scene_class"];

export function historyCSV(s){
  const {data,x,y}=s,k=data.n*y+x;
  if(data.kind==="building"){
    return csv([["date","levels","unique_edges","placements","simulated","credit"],
      ...data.frames.map(f=>[f.date,f.levels.size,f.edges,f.items.size,data.simulated,data.credit])]);
  }
  const {east_m,north_m}=coordinates(data,x,y);
  return csv([["date","epsg","east_m","north_m",...fields(data),"credit"],
    ...data.frames.map(f=>[f.date,data.epsg,east_m,north_m,...channels(f,k),data.credit])]);
}

export function sectionCSV(s){
  const {data,y,result}=s;
  if(data.kind==="building"){
    const names=["level","type","zone","mount_m","x_m","y_m","z_m","heading_rad"];
    const values=d=>d?[data.levels[data.rank.get(d.level)].name,d.kind,d.zone,d.mount,...d.anchor,d.heading]:
      Array(names.length).fill(null);
    return csv([["date_a","date_b","tag","status",...names.map(k=>"a_"+k),...names.map(k=>"b_"+k),"credit"],
      ...[...result.changes.values()].map(r=>[data.frames[s.a].date,data.frames[s.b].date,
        (r.after??r.before).tag,r.status,...values(r.before),...values(r.after),data.credit])]);
  }
  const a=data.frames[s.a],b=data.frames[s.b],names=fields(data);
  const rows=[["date_a","date_b","epsg","east_m","north_m","distance_m",...names.map(k=>"a_"+k),
    ...names.map(k=>"b_"+k),data.kind==="surface"?"delta_m":"rgb_distance","credit"]];
  for(let i=0;i<data.n;i++){
    const k=y*data.n+i,{east_m,north_m}=coordinates(data,i,y);
    rows.push([a.date,b.date,data.epsg,east_m,north_m,i*data.step,...channels(a,k),...channels(b,k),
      result.diff[k],data.credit]);
  }
  return csv(rows);
}

export function difference(s){
  if(s.data.kind==="surface")return {values:s.result.diff,measurement:{name:"elevation_change",unit:"m"}};
  if(!s.classification)return {values:s.result.diff,measurement:{name:"rgb_distance",unit:"1"}};
  const a=s.data.frames[s.a].codes,b=s.data.frames[s.b].codes;
  const values=Float32Array.from(a,(x,i)=>x&&b[i]?Number(b[i]===11)-Number(x===11):NaN);
  return {values,measurement:{name:"snow_ice_class_change",unit:"1"}};
}

export function geotiff(s,index){
  const {data}=s;
  if(data.kind==="building")throw Error("Project coordinates are local. Use the placement table.");
  const grid={width:data.n,height:data.n,epsg:data.epsg,transform:pixelTransform(data)};
  if(index===undefined){
    const pair=data.frames[s.a].date+" to "+data.frames[s.b].date;
    return writeTiff({...grid,...difference(s),credit:pair+" | "+data.credit});
  }
  const f=data.frames[index];
  const source=f.z?{values:f.z,vertical:data.vertical}:{rgba:f.rgba};
  return writeTiff({...grid,...source,credit:f.date+" | "+data.credit});
}
