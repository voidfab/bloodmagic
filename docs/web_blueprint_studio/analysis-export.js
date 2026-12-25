import {download} from "../web_map_studio/atlas.js";
import {world,clearsGround,nearContact} from "../web_map_studio/terrain-analysis.js";
import {field,fieldGrid,inArea,locations} from "./analysis-grid.js";
import {basename} from "./linework.js";
import {tools,boundary} from "./analysis-data.js";
import {viewport} from "./render.js";
import {summary,fmt,pc} from "./analysis-ui.js";
import {label} from "./analysis-plot.js";
import {profile} from "./analysis-section.js";
import {tones} from "./analysis-color.js";

const numeric=n=>Number.isFinite(n)?String(n):"";
const quoted=text=>'"'+String(text).replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"';
const line=fields=>fields.join(",")+"\r\n";
export function gridCSV(ui){
  const {s,g,data:d}=ui,llh=locations(ui),sight=s.tool==="viewshed";
  let text=line(["column","row_from_south","x_m","y_m","longitude_deg","latitude_deg","ground_elevation_m","in_area",field[s.tool],
    ...(d.aspect?["downslope_deg_true"]:[]),...(sight?["ray_status"]:[])]);
  for(let i=0;i<g.w*g.h;i++){
    const p=world(g,i),active=inArea(d,p),v=d.values[i];
    const row=[i%g.w,Math.floor(i/g.w),...p,llh[3*i],llh[3*i+1],numeric(g.zero+g.heights[i]),+active,
      active?numeric(v):""];
    if(d.aspect)row.push(active?numeric(d.aspect[i]):"");
    if(sight)row.push(d.outside?.[i]?"outside_frame":!Number.isFinite(v)?"unknown":clearsGround(v)?"visible":"blocked");
    text+=line(row);
  }
  return text;
}

export function profileCSV({s,g,data}){
  const name=s.tool==="viewshed"?"line_minus_ground_m":field[s.tool];
  let text=line(["distance_m","x_m","y_m","ground_elevation_m","second_elevation_m","in_area",name]);
  for(const p of data.rows){
    text+=line([p.distance,...p.xy,p.z==null?"":p.z+g.zero,p.other==null?"":p.other+g.zero,
      +p.inside,p.inside?numeric(p.value):""]);
  }
  return text;
}
export function supportCSV({scene,s,g,data}){
  let text=line(["tag","level","type","x_m","y_m","mount_elevation_m","ground_elevation_m","gap_m","required_m","margin_m"]);
  for(const d of data.devices){
    text+=line([quoted(d.tag),quoted(scene.doc.levels[d.level].name),quoted(d.type),d.x,d.y,d.z+g.zero,
      d.ground==null?"":d.ground+g.zero,numeric(d.gap),s.limit,numeric(d.margin)]);
  }
  return text;
}

export function traceFeatures({scene,s,g,data:d}){
  const features=[];
  const geo=points=>{
    const llh=scene.kernel.locate(Float64Array.from(points.flatMap(p=>[p[0],p[1],0])),scene.doc.site);
    return points.map((_,i)=>[llh[3*i],llh[3*i+1]]);
  };
  const xy=geo([s.a,s.b]);
  const add=(type,coordinates,properties)=>features.push({type:"Feature",properties,geometry:{type,coordinates}});
  add("LineString",xy,{name:"Section A–B",length_m:d.length,analysis:s.tool});
  xy.forEach((p,i)=>add("Point",p,{name:i?"B":"A"}));
  for(const [i,ring] of (d.rings??(s.tool==="viewshed"?[]:[boundary(g)])).entries()){
    if(!ring)continue;
    const coords=geo(ring);
    if(coords[0].some((n,k)=>coords.at(-1)[k]!==n))coords.push(coords[0]);
    let twice=0;
    for(let j=1;j<coords.length;j++)twice+=(coords[j-1][0]-coords[0][0])*(coords[j][1]-coords[0][1])-
      (coords[j][0]-coords[0][0])*(coords[j-1][1]-coords[0][1]);
    if(twice<0)coords.reverse();
    add("Polygon",[coords],{name:d.scope,component:i+1,combine_by:"union"});
  }
  return {type:"FeatureCollection",features};
}

// Keep uniform reference metadata beside the method-specific result. Large
// surfaces and source URLs are deliberately absent from measurement files.
export function measurements({scene,s,g,model,data:d,name}){
  const {stats:r}=d;
  const report={schema:"bloodmagic.terrain-analysis/1",project:scene.doc.title,tool:s.tool,
    grid:{file:name,source:g.reference,project_zero_m:g.zero,x_m:g.x,y_m:g.y,step_m:g.cell,
      columns:g.w,rows:g.h,valid_nodes:g.valid,tie:scene.doc.site,first_node:"southwest",diagonal:"SW-NE"},
    scope:{name:d.scope??"Terrain rays",components_xy_m:d.rings??[],combine:"union",coverage:r.covered},
    section:{a_xy_m:s.a,b_xy_m:s.b,plan_length_m:d.length},method:summary(s,d).note,
    field:field[s.tool],sensitivity_m:s.tool==="slope"?null:s.band};
  if(s.tool==="viewshed"){
    const cam=s.device?.item;
    report.inputs={observer_xyz_m:d.origin,target_above_ground_m:s.target,device:cam?.tag??null,
      camera_frame:!s.cone?null:{yaw_from_grid_x_deg:s.device.aim*180/Math.PI,tilt_deg:cam.tilt,hfov_deg:cam.fov,aspect:"16:9"}};
    report.results={visible:r.visible,blocked:r.blocked,excluded:r.excluded,unknown:r.unknown,
      visible_fraction:r.share,within_band:r.within,minimum_gap_m:d.ray?.gap??null,
      station_m:d.ray?d.ray.t*d.length:null,b_in_frame:d.inFrame,minimum_target_at_b_m:d.minimumTarget,
      section_within_band:d.ray&&s.band>0?nearContact(d.ray.gap,s.band):null};
    return report;
  }
  const measured=r.area>0;
  report.scope={...report.scope,measured_m2:r.area,requested_m2:r.requested};
  if(s.tool==="slope"){
    report.inputs={threshold_deg:s.slope};
    report.results={min_deg:r.min,max_deg:r.max,mean_deg:r.mean,steep_m2:measured?r.steep:null};
  }else if(s.tool==="clearance"){
    const l=scene.doc.levels[s.level];
    const pick=d.devices.find(d=>d.tag===s.focus);
    report.inputs={floor:l.name,floor_z_m:l.z,required_m:s.limit,selected_tag:pick?.tag??null};
    const seen=d.devices.filter(x=>x.gap!=null);
    report.results={minimum_gap_m:measured?r.min+s.limit:null,below_m2:measured?r.cutArea:null,
      below_range_m2:r.range?.belowRange??null,measured_mounts:seen.length,all_mounts:d.devices.length,
      mounts_below:seen.filter(x=>x.margin<0).length,selected_mount_gap_m:pick?.gap??null,
      selected_mount_margin_m:pick?.margin??null};
  }else{
    const plane={type:"plane",z_at_centre_m:s.z,grade_x_pct:s.dx,grade_y_pct:s.dy};
    report.inputs=s.tool==="cut"||s.compare==="plane"?plane:s.compare==="study"?
      {type:"proposal",name:"Cascade 17 pad and swale"}:
      {type:"raster",file:model.second.name,source:model.second.reference,confirmed_shared_datum:model.second.confirmed};
    report.results={cut_m3:measured?r.cut:null,fill_m3:measured?r.fill:null,net_fill_m3:measured?r.net:null,
      mean_m:r.mean,min_m:r.min,max_m:r.max,negative_m2:measured?r.cutArea:null,positive_m2:measured?r.fillArea:null};
    const b=r.range;
    if(b)report.sensitivity={cut_m3:b.cut,fill_m3:b.fill,net_fill_m3:b.net,below_band_m2:b.below,above_band_m2:b.above};
  }
  return report;
}

const facts=({scene,g,s,data:d,model})=>{
  if(s.tool==="clearance"){
    const name=scene.doc.levels[s.level].name,pick=d.devices.find(d=>d.tag===s.focus);
    return [d.scope.includes(name)?null:name,"Required "+fmt(s.limit)+" m",
      pick?pick.tag+(pick.gap==null?" · Missing terrain":" · Mount gap "+fmt(pick.gap)+" m"):"All mounts"];
  }
  if(s.tool==="viewshed")return [(s.device?.item.tag??"Free observer")+" · Target +"+fmt(s.target)+" m",
    "Observer "+fmt(g.zero+d.origin[2])+" m"+(s.cone?" · Camera frame":" · All directions"),
    d.minimumTarget==null?null:"Minimum height at B "+fmt(d.minimumTarget,3)+" m"];
  if(s.tool==="slope")return ["Threshold "+fmt(s.slope,1)+"°","Downslope · True north"];
  if(s.tool==="change"&&s.compare==="file")return [model.second.name,"Shared survey elevation datum"];
  if(s.tool==="change"&&s.compare==="study")return ["Proposed pad and drainage swale","Modeled change · Example only"];
  return ["Centre "+fmt(g.zero+s.z,3)+" m","X "+fmt(s.dx)+"%   /   Y "+fmt(s.dy)+"%"];
};
function wrapped(c,text,x,y,w,color,size=13){
  let row="";
  const emit=()=>{label(c,row,x,y,color,"left",size);y+=size+7;row="";};
  for(const word of text.split(/\s+/)){
    const next=row?row+" "+word:word;
    if(next.length*size*.61>w&&row)emit();
    row+=row?" "+word:word;
    if(row.length*size*.61>w)row=row.slice(0,Math.floor(w/(size*.61))-1)+"…";
  }
  if(row)emit();
  return y;
}

export function imageSheet(ui){
  const {s,g,data:d,scene,info,stage:{plot},$}=ui;
  const canvas=document.createElement("canvas");canvas.width=3840;canvas.height=2160;
  const c=canvas.getContext("2d"),{accent,muted,white,dim}=tones;
  c.scale(2,2);c.fillStyle="#090d10";c.fillRect(0,0,1920,1080);
  c.fillStyle="#12191d";c.fillRect(25,22,1870,72);
  c.fillStyle=accent;c.fillRect(25,22,5,72);
  const title=(text,x,y,size=21,tint=white)=>label(c,text.toUpperCase(),x,y,tint,"left",size,true);
  title(scene.doc.title.slice(0,40)+"    /    "+tools[s.tool],50,58,30);
  label(c,"BLOODMAGIC    /    TERRAIN ANALYSIS    /    "+(s.model?"3D":"PLAN"),1869,58,muted,"right",16);
  const pane=(x,y,w,h)=>{
    c.fillStyle="#0e1418";c.fillRect(x,y,w,h);
    c.strokeStyle="#34434b";c.lineWidth=1;c.strokeRect(x-.5,y-.5,w+1,h+1);
  };
  pane(25,110,1360,665);pane(25,790,1360,228);pane(1402,110,493,908);
  c.save();c.translate(25,110);c.beginPath();c.rect(0,0,1360,665);c.clip();
  const {v,frame}=plot;
  try{
    plot.v=viewport();plot.v.zoom=v.zoom;
    plot.v.dx=v.dx*1360/v.w;plot.v.dy=v.dy*665/v.h;
    plot.draw(c,1360,665,d,s);
  }finally{plot.v=v;plot.frame=frame;c.restore();}
  c.save();c.translate(25,790);
  title("Section A – B     /     "+fmt(d.length,1)+" m",18,24,18);
  label(c,info.legend+"  ·  Elevation (m)",1337,24,muted,"right",13);
  profile(c,1360,220,g,d,s,null,51);c.restore();
  const x=1427,width=440;
  title(info.title,x,146);label(c,pc(d.stats.covered)+" covered",1869,147,accent,"right",14);
  const bar=c.createLinearGradient(x,0,x+width,0);
  const {colors,labels,range,units,positions}=d.palette;
  colors.forEach((t,i)=>bar.addColorStop(positions[i],t));
  c.fillStyle=bar;c.fillRect(x,174,width,9);
  const sight=s.tool==="viewshed";
  label(c,sight?"Blocked < 0 m":labels[0]+"  "+range[0]+" "+units,x,204,white,"left",14);
  label(c,sight?"≥ 0 m Visible":range[1]+" "+units+"  "+labels[1],x+width,204,white,"right",14);
  let y=240;
  for(const row of info.rows){
    c.fillStyle="#28353d";c.fillRect(x,y,width,1);
    label(c,row.key,x,y+22,muted,"left",15);label(c,row.value,x+width,y+22,row.color??white,"right",17);
    y+=45;
  }
  title("Measurement",x,y+28,19);
  y=wrapped(c,[d.scope,...facts(ui)].filter(Boolean).join("  /  "),x,y+61,width,white,14)+12;
  y=wrapped(c,info.note,x,y,width,muted)+10;
  if(info.sensitivity)y=wrapped(c,"±"+fmt(s.band)+" m   /   "+info.sensitivity,x,y,width,accent)+12;
  y=Math.max(y+10,794);title("Survey grid",x,y,19);
  for(const id of ["source","ref","compare"])if(!$(id).hidden)y=wrapped(c,$(id).textContent,x,y+26,width,muted,12)-16;
  label(c,g.w+" × "+g.h+"    /    "+fmt(g.cell,3)+" m spacing",x,989,white,"left",14);
  label(c,"Site tie   /   "+scene.doc.site.lat.toFixed(7)+"°   "+scene.doc.site.lon.toFixed(7)+"°",26,1047,dim,"left",14);
  const hint=$("missing").hidden?"":"   /   Hatching marks missing measurements.";
  label(c,"Grid north "+fmt(scene.doc.site.bearing,3)+"°"+hint,1894,1047,muted,"right",13);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("PNG export unavailable."))));
}

export async function saveAnalysis(ui,format){
  const prefix=basename(ui.scene.doc)+"-"+ui.s.tool+"-";
  if(format==="png")download(prefix+"analysis.png",await imageSheet(ui));
  else if(format==="tiff"){
    const data=ui.data,wasm=await ui.survey.atlas(ui.controller.signal);
    if(ui.data===data&&!ui.loading&&!ui.closed)download(prefix+"field.tif",fieldGrid(ui,wasm));
  }
  else if(format==="json")download(prefix+"measurements.json",JSON.stringify(measurements(ui),null,2),"application/json");
  else if(format==="geojson")download(prefix+"geometry.geojson",JSON.stringify(traceFeatures(ui)),"application/geo+json");
  else download(prefix+format+".csv",({nodes:gridCSV,devices:supportCSV,profile:profileCSV})[format](ui),"text/csv;charset=utf-8");
}
