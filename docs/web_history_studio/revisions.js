// Compare registered Blueprint Studio snapshots. Hidden drawing layers do
// not define demolition. Include all traced geometry, independent of the
// current viewport. Underlays, routes and label text are never rendered.
import {geometry} from "../web_blueprint_studio/geometry.js";
import {unpack} from "../web_blueprint_studio/project.js";
import {catalogue} from "../web_blueprint_studio/fixtures.js";
import {station} from "../web_blueprint_studio/station.js";
import {chronological} from "./change.js";
import {dateHint} from "./registration.js";

const dates=["2025-01-10","2025-02-21","2025-03-26","2025-04-21","2025-05-17","2025-06-30",
  "2025-07-24","2025-08-12","2025-09-19","2025-10-09"];
const trades={opening:6,network:7,sensor:7,security:8,smart:9,safety:9};
const bit=i=>1<<i;
const addedFrom=i=>-1<<i;
const mm=n=>Math.round(n*1000);
const check=(valid,message)=>{if(!valid)throw Error(message);};

let compiled;
export async function preloadPlans(signal){
  if(compiled)return compiled;
  const r=await fetch(new URL("../web_blueprint_studio/atlas_plans.wasm",import.meta.url),{signal});
  if(!r.ok)throw Error("Could not load Blueprint geometry.");
  compiled=await WebAssembly.compile(await r.arrayBuffer());
  return compiled;
}

export async function plans(signal){
  const instance=await WebAssembly.instantiate(await preloadPlans(signal),{});
  signal?.throwIfAborted();
  return geometry(instance.exports);
}

// Exportable snapshots of a deliberately illustrative construction sequence.
export function exampleProject(i){
  check(Number.isInteger(i)&&i>=0&&i<dates.length,"Invalid construction stage.");
  const doc=station();
  doc.levels=doc.levels.slice(0,i+1).map(f=>({...f,
    fixtures:f.fixtures.filter(d=>trades[catalogue.get(d.kind).group]<=i)}));
  doc.active=Math.min(doc.active,doc.levels.length-1);
  return doc;
}

export function indexProjects(files){
  check(files.length>=2&&files.length<=32,"Choose 2–32 Blueprint project files.");
  check(files.reduce((a,f)=>a+f.size,0)<=96*1024*1024,"Use up to 96 MiB of projects in one comparison.");
  return files.map(file=>({file,source:{name:file.name},date:dateHint(file.name)}));
}

function keyFor(xyz,k,level){
  // Quantize only for matching segment endpoints. Draw and report the
  // registered metric coordinates. Reversed drawing order is immaterial.
  const p=j=>mm(xyz[j])+","+mm(xyz[j+1])+","+mm(xyz[j+2]);
  const a=p(k),b=p(k+3);
  return level+"/"+(a<b?a+"/"+b:b+"/"+a);
}

function placement(d,level){
  const {item,anchor,type,heading}=d;
  const {tag,point,turn,...properties}=item;
  return {tag,level,anchor,kind:item.kind,group:type.group,name:type.name,zone:item.zone,
    mount:item.mount,heading,signature:JSON.stringify([level,anchor.map(mm),
      Math.round(Math.cos(heading)*1e6),Math.round(Math.sin(heading)*1e6),properties])};
}

class Revisions{
  constructor(times,kernel){
    this.kernel=kernel;
    this.frames=times.map(date=>({date,items:new Map(),levels:new Set(),edges:0}));
    this.names=new Map();
    this.devices=new Map();
    this.edges=new Map();
    this.count=0;
    this.lo=[Infinity,Infinity,Infinity];
    this.hi=[-Infinity,-Infinity,-Infinity];
  }
  include(doc,index){
    const simulation=index===undefined,seen=new Set();
    const each=(mask,run)=>{
      for(let i=0;i<this.frames.length;i++)if(mask&bit(i))run(this.frames[i]);
    };
    for(const [floor,f] of doc.levels.entries()){
      check(f.calibrated,"Calibrate all level scales in Blueprint Studio before comparing.");
      const name=f.name.trim(),id=name.toUpperCase();
      check(id&&!seen.has(id),"Use a distinct name for each floor in a project.");
      seen.add(id);
      if(!this.names.has(id))this.names.set(id,{id:this.names.size,name,z:f.z});
      const level=this.names.get(id).id;
      check(level<32,"Keep the combined series within 32 named floors.");
      const present=simulation?addedFrom(floor):bit(index);
      each(present,frame=>frame.levels.add(level));
      const layer=this.kernel.lift({...f,reference:null,layers:f.layers.map(l=>({...l,visible:true}))});
      const {devices,xyz,structure,owners,edges}=layer;
      this.count+=edges;
      check(this.count<=1600000,"Select fewer revisions or simplify the linework.");
      const masks=devices.map(d=>{
        const mask=simulation?addedFrom(trades[d.type.group]):present;
        const record=placement(d,level),key=record.tag.toUpperCase();
        if(!this.devices.has(key))this.devices.set(key,record);
        each(mask,frame=>frame.items.set(key,record));
        return mask;
      });
      for(let e=0;e<edges;e++){
        const k=e*6,owner=owners[e],structural=e<structure;
        const mask=structural?present:masks[owner-f.strokes.length];
        const key=keyFor(xyz,k,level);
        const previous=this.edges.get(key);
        if(previous){previous.mask|=mask;continue;}
        check(this.edges.size<450000,"Too many unique edges. Simplify the plans or compare fewer revisions.");
        for(let j=k;j<k+6;j++){
          const value=xyz[j],a=j%3;
          check(Number.isFinite(value)&&Math.abs(value)<=1e10,"Invalid registered point.");
          this.lo[a]=Math.min(this.lo[a],value);
          this.hi[a]=Math.max(this.hi[a],value);
        }
        const intensity=structural?(f.strokes[owner].detail?.36:.69):1;
        this.edges.set(key,{mask,level,intensity,points:xyz.subarray(k,k+6)});
      }
    }
  }
  finish(simulated,title,credit){
    check(this.edges.size,"The projects contain no traced geometry or placements.");
    const {frames,lo,hi}=this;
    const levels=[...this.names.values()].sort((a,b)=>a.z-b.z||a.id-b.id);
    const rank=new Map(levels.map((l,i)=>[l.id,i]));
    const items=[...this.devices.keys()].sort((a,b)=>
      rank.get(this.devices.get(a).level)-rank.get(this.devices.get(b).level)||a.localeCompare(b,"en"));
    const width=hi.map((v,i)=>v-lo[i]),origin=lo.map((v,i)=>v+width[i]/2);
    const span=Math.max(1,width[0],width[1],width[2]*1.2)*1.05;
    // Render each distinct segment once. A bit per observation makes
    // scrubbing two dates a uniform change, even at the full 32 frames.
    const vertices=new Float32Array(this.edges.size*9);
    const masks=new Uint32Array(vertices.buffer);
    let p=0;
    for(const {mask,points,level,intensity} of this.edges.values()){
      for(let j=0;j<6;j++)vertices[p++]=(points[j]-origin[j%3])*(j%3===1?-1:1)/span;
      vertices[p++]=rank.get(level);vertices[p++]=intensity;masks[p++]=mask;
      for(let i=0;i<frames.length;i++)if(mask&bit(i))frames[i].edges++;
    }
    const preferred=simulated?items.indexOf("CAM-202"):-1;
    const mark=Math.max(0,preferred),floor=rank.get(this.devices.get(items[mark])?.level)??0;
    return {id:simulated?"station":"plans",kind:"building",simulated,local:!simulated,
      title,credit,subtitle:simulated?"Simulated stages":"Plan revisions",
      frames,levels,items,rank,originals:this.devices,origin,span,vertices,
      n:Math.max(2,levels.length,items.length),step:span/(Math.max(2,levels.length,items.length)-1),
      threshold:0,mark:[mark,floor],view:"change",start:[simulated?2:0,frames.length-1],
      yaw:-.63,pitch:.48,lift:0,track:items.length?f=>f.items.size:f=>f.edges,
      tick:f=>f.date.slice(0,7)};
  }
}

export function demonstration(kernel){
  const b=new Revisions(dates,kernel);
  b.include(station());
  return b.finish(true,"Cascade 17","Illustrative construction sequence  /  Simulated dates");
}

export async function building(signal){
  return demonstration(await plans(signal));
}

export async function revisions(sheets,options,clock,signal,progress=()=>{},kernel){
  check(options.confirm,"Verify the project origins, axes and floor names before comparing.");
  const ordered=chronological(sheets,clock);
  const builder=new Revisions(ordered.map(f=>f.date),kernel??await plans(signal));
  for(const [i,f] of ordered.entries()){
    progress(i,ordered.length);
    const text=await f.file.text();
    signal.throwIfAborted();
    builder.include(unpack(text),i);
  }
  return builder.finish(false,options.title.trim().slice(0,14)||"Revisions",options.credit.trim().slice(0,96)||"Local Blueprint projects");
}

export function comparePlans(series,a,b){
  const first=series.frames[a],last=series.frames[b];
  let added=0,removed=0,revised=0,same=0;
  const changes=new Map();
  for(const key of series.items){
    const before=first.items.get(key),after=last.items.get(key);
    if(!before&&!after)continue;
    let status;
    if(!before){status="Added";added++;}
    else if(!after){status="Removed";removed++;}
    else if(before.signature!==after.signature){status="Revised";revised++;}
    else{status="Unchanged";same++;}
    changes.set(key,{before,after,status});
  }
  return {added,removed,revised,same,changes};
}

export function selected(s){
  const {data,x,y,result}=s,key=data.items[x],change=result.changes.get(key);
  const floor=data.levels[y];
  const point=(change?.before?.level===floor.id&&(s.prior||change.after?.level!==floor.id))
    ?change.before:change?.after??data.originals.get(key);
  const device=point?.level===floor.id?point:null;
  return {floor,device,status:device?change?.status??"Absent":"No selection"};
}
