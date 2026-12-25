// The display, numeric summaries and machine-readable exports all read
// this model. Inputs are registered survey heights relative to project zero.
import {sampleMesh,section,world,clearsGround,nearContact} from "../web_map_studio/terrain-analysis.js";
import {integrate,footprintArea,withinRing} from "../web_map_studio/survey-area.js";
import {opticalAxis} from "./fixtures.js";
import {clamp,rect,distance,closed,area} from "./geometry.js";
import {scaleFor} from "./analysis-color.js";
import {centerOf,openLayers,readWindow} from "./window-data.js";

export const tools={cut:"Cut and fill",slope:"Slope",change:"Elevation change",viewshed:"Viewshed",clearance:"Clearance"};
export const boundary=g=>rect(g.x,g.y,g.x+(g.w-1)*g.cell,g.y+(g.h-1)*g.cell);
const include=(g,[x,y])=>x>=g.x&&x<=g.x+(g.w-1)*g.cell&&y>=g.y&&y<=g.y+(g.h-1)*g.cell;
const missing=n=>new Float64Array(n).fill(NaN);
const degrees=180/Math.PI;
export function ringSet(g,scene){
  const regions=[{name:"Survey extent",rings:[boundary(g)]}];
  for(const r of scene.doc.context??[]){
    if(r.kind==="boundary")regions.push({name:r.name,rings:[r.points],parcel:true});
  }
  for(const [i,part] of scene.parts.entries()){
    const decks=part.paths.filter(p=>p.role==="deck"&&closed(p.points)&&area(p.points)>1e-7);
    if(!decks.length)continue;
    const rings=decks.map(p=>p.points);
    if(rings.length<=128&&rings.every(r=>r.length<=129)&&rings.reduce((n,r)=>n+r.length,0)<=512){
      regions.push({name:"Decks · "+scene.doc.levels[i].name,rings,level:i});
    }
    for(const [j,ring] of rings.entries()){
      if(ring.length<=129&&regions.length<512)regions.push({name:scene.doc.levels[i].name+" · Deck "+(j+1)+
        " · "+Number(area(ring).toFixed(2))+" m²",rings:[ring],single:i});
    }
  }
  return regions;
}
function nearestMeasured(g,p,avoid){
  if(sampleMesh(g,p)!=null&&(!avoid||distance(p,avoid)>g.cell*.001))return p;
  let best=Infinity,nearest=null;
  for(let i=0;i<g.heights.length;i++){
    if(!Number.isFinite(g.heights[i]))continue;
    const q=world(g,i),d=distance(p,q);
    if(d>=best||avoid&&distance(q,avoid)<g.cell*.001)continue;
    best=d;nearest=q;
  }
  return nearest??p;
}
export function defaults(g,scene,tool,device,level=scene.doc.active){
  const {x,y,cell,w,h}=g,W=(w-1)*cell,H=(h-1)*cell;
  const sample=g.sample&&include(g,[-6,-8])&&include(g,[69,38]);
  const all=ringSet(g,scene);
  const mode=Object.hasOwn(tools,tool)?tool:"cut";
  const parcel=all.findIndex(r=>r.parcel&&r.rings[0].every(p=>include(g,p)));
  const decks=all.findIndex(r=>r.level===level&&r.rings.every(q=>q.every(p=>include(g,p))));
  const region=mode==="clearance"&&decks>0&&sample?decks:
    (mode==="cut"||mode==="clearance")&&parcel>0?parcel:0;
  const a=nearestMeasured(g,mode==="viewshed"&&sample&&include(g,[-35,43])?[-35,43]:[x+.11*W,y+H*.63]);
  const b=nearestMeasured(g,[x+.92*W,y+.39*H],a);
  const state={tool:mode,model:true,building:mode!=="cut"&&mode!=="change",contours:true,region,
    z:sample?-1.4:scene.doc.levels[level].z,dx:0,dy:sample?1.2:0,level,band:.1,limit:2,
    slope:15,eye:1.65,target:.15,cone:false,device:null,compare:sample?"study":"plane",a,b};
  if(device&&include(g,device.anchor))selectDevice(g,state,device);
  return state;
}

export const mount=d=>d.item.fov?opticalAxis(d).origin:d.anchor;
export function selectDevice(g,s,d){
  if(!d){s.device=null;s.cone=false;return;}
  const origin=mount(d);
  if(sampleMesh(g,origin)==null)throw Error("No survey height at this device. Use a larger window.");
  s.device=d;s.a=origin.slice(0,2);
  s.cone=!!d.item.fov;
  if(d.item.fov){
    const {forward:[dx,dy]}=opticalAxis(d);
    let len=.45*(g.w-1)*g.cell;
    for(const [i,v] of [dx,dy].entries()){
      if(Math.abs(v)<1e-8)continue;
      const end=(i?g.y:g.x)+(v>0?((i?g.h:g.w)-1)*g.cell:0);
      len=Math.min(len,(end-origin[i])*.88/v);
    }
    if(len>0)s.b=[origin[0]+dx*len,origin[1]+dy*len];
  }
  s.b=nearestMeasured(g,s.b,s.a);
}

export function grade(g,s){
  const {x,y}=centerOf(g);
  return (u,v)=>s.z+(u-x)*s.dx/100+(v-y)*s.dy/100;
}
export function design(g,s){
  const plane=grade(g,s);
  return Float64Array.from(g.heights,(_,i)=>plane(...world(g,i)));
}

// An explicit proposal for the fictional site. The pad ties into the
// existing ground over 8 m and a swale follows its northern edge.
export function study(g){
  const smooth=t=>{const x=clamp(t,0,1);return x*x*(3-2*x);};
  return Float64Array.from(g.heights,(z,i)=>{
    const [x,y]=world(g,i);
    const d=Math.hypot(Math.max(0,Math.abs(x-30)-32),Math.max(0,Math.abs(y-16)-18));
    const pad=-1.55+.01*(x-30)-.015*(y-16);
    const swale=1.1*Math.exp(-(((y-40)/2.1)**2))*(1-smooth((Math.abs(x-30)-30)/10));
    return z+(pad-z)*(1-smooth(d/8))-swale;
  });
}

export async function secondSurface(file,g,{scene,wasm,assume,confirm,epoch,signal}){
  const spec={assume,epoch,zero:g.zero};
  const layers=await openLayers([file],{spec,wasm,signal});
  if(!layers.terrain)throw Error("Choose one single-band elevation GeoTIFF.");
  const v=layers.terrain.meta.vertical;
  if(g.vertical&&v&&v!==g.vertical)throw Error("The two elevation rasters declare different height datums.");
  if((!g.vertical||!v)&&!confirm)throw Error("Confirm the shared height datum before comparing unlabelled elevations.");
  const {grid:b}=await readWindow(layers,{spec,site:scene.doc.site,kernel:scene.kernel,wasm,signal,pose:centerOf(g)});
  if(!b.heights)throw Error("The second grid does not overlap this survey window.");
  if(b.w!==g.w||b.h!==g.h||Math.abs(b.cell-g.cell)>1e-9||
    Math.hypot(b.x-g.x,b.y-g.y)>1e-7)throw Error("Elevation grids do not share a project window.");
  return {heights:b.heights,name:file.name,reference:b.reference,confirmed:!!confirm};
}

export function observer(g,s){
  const ground=sampleMesh(g,s.a);
  if(ground===null)throw Error("Move A onto measured terrain.");
  const z=s.device?mount(s.device)[2]:ground+s.eye;
  if(z<ground-1e-7)throw Error("The selected mount lies below the surveyed surface. Choose another device or move A.");
  return [...s.a,z];
}
function frustum(d){
  const {origin,forward,right,up}=opticalAxis(d);
  const span=Math.tan(d.item.fov*Math.PI/360);
  return (x,y,z)=>{
    const dot=axis=>(x-origin[0])*axis[0]+(y-origin[1])*axis[1]+(z-origin[2])*axis[2];
    const depth=dot(forward);
    return depth>0&&Math.abs(dot(right))<=span*depth&&Math.abs(dot(up))<=span*depth*9/16;
  };
}
function sightField(g,s,gaps){
  const test=s.cone&&s.device?.item.fov?frustum(s.device):null;
  const values=missing(gaps.length),outside=test?new Uint8Array(gaps.length):null;
  let visible=0,blocked=0,excluded=0,within=0;
  for(let i=0;i<gaps.length;i++){
    if(test&&Number.isFinite(g.heights[i])&&!test(...world(g,i),g.heights[i]+s.target)){outside[i]=1;excluded++;continue;}
    if(!Number.isFinite(gaps[i]))continue;
    values[i]=gaps[i];
    if(clearsGround(gaps[i]))visible++;else blocked++;
    if(nearContact(gaps[i],s.band))within++;
  }
  const total=values.length,valid=visible+blocked,unknown=total-valid-excluded;
  return {values,outside,stats:{valid,total,unknown,visible,blocked,excluded,within,
    covered:valid+unknown?valid/(valid+unknown):null,share:valid?visible/valid:null},test};
}

// Positions are physical attachment points. A camera viewshed uses its
// lens pivot instead. Compare each support independently of wall geometry.
export function deviceGaps(g,scene,limit){
  return scene.parts.flatMap((p,i)=>p.devices.map(d=>{
    const {anchor:[x,y,z],item}=d,h=sampleMesh(g,d.anchor);
    return {tag:item.tag,level:i,type:d.type.name,x,y,z,ground:h,
      gap:h==null?null:z-h,margin:h==null?null:z-h-limit};
  }));
}

function trace(g,s,data,kernel){
  const rows=section(g,s.a,s.b,data.rings),length=distance(s.a,s.b);
  for(const p of rows)p.inside=!data.rings||data.rings.some(r=>withinRing(r,p.xy));
  const profile={length,rows};
  if(s.tool==="viewshed"){
    const z=rows.at(-1).z;
    const a=data.origin,b=z===null?null:[...s.b,z+s.target];
    const ray=b?kernel.sightline(g,a,b):null;
    profile.end=b;profile.ray=ray;
    profile.inFrame=data.test&&b?data.test(...b):null;
    // Raising B by h raises a station at fraction t by t*h. On each
    // affine face the required h is constant or monotone, so the edge
    // crossings in the section suffice. Never infer a height over holes.
    let height=0;
    for(const p of rows){
      p.other=b?a[2]+p.t*(b[2]-a[2]):null;
      p.value=p.other==null||p.z==null?null:p.other-p.z;
      if(p.t>0&&p.z!=null&&b){
        height=Math.max(height,(p.z-a[2])/p.t+(a[2]-z));
      }
    }
    profile.minimumTarget=ray&&a[2]>=rows[0].z?height:null;
  }else{
    for(const p of rows){
      p.value=sampleMesh(g,p.xy,data.values);
      if(data.plane)p.other=data.plane(...p.xy);
      else if(data.other)p.other=sampleMesh(g,p.xy,data.other);
    }
  }
  return profile;
}

export class AnalysisModel{
  constructor(g,scene,kernel){
    if(!g.heights||!g.valid)throw Error("Open an elevation grid with survey coverage first.");
    this.g=g;this.scene=scene;this.kernel=kernel;this.regions=ringSet(g,scene);
  }
  prepare(s,gaps){
    const {g,scene,kernel}=this;
    const result={},tool=s.tool;
    if(tool==="viewshed"){
      result.origin=observer(g,s);
      Object.assign(result,sightField(g,s,gaps??kernel.viewshed(g,result.origin,s.target)));
    }else{
      const selected=this.regions[s.region],points=selected.rings;
      if(this.points!==points){this.region=footprintArea(g,points);this.points=points;}
      if(s.region)result.rings=points;
      result.scope=selected.name;
      if(tool==="slope"){
        this.gradient??=kernel.gradients(g,scene.doc.site.bearing);
        result.values=this.gradient.slope;result.aspect=this.gradient.aspect;
        const values=result.values.map(v=>v-s.slope);
        const r=integrate(kernel,this.region,values);
        const adjust=v=>v==null?null:v+s.slope;
        result.stats={area:r.area,inside:r.inside,covered:r.covered,requested:r.requested,min:adjust(r.min),
          max:adjust(r.max),mean:adjust(r.mean),steep:r.fillArea};
      }else{
        if(tool==="clearance"){
          result.plane=()=>scene.doc.levels[s.level].z;
          result.devices=deviceGaps(g,scene,s.limit);
        }else if(tool==="change"&&s.compare==="file"){
          if(!this.second)throw Error("Open the second elevation surface.");
          result.other=this.second.heights;
        }else if(tool==="change"&&s.compare==="study"){
          this.proposal??=study(g);result.other=this.proposal;
        }else result.plane=grade(g,s);
        const bias=tool==="clearance"?s.limit:0;
        result.values=Float64Array.from(g.heights,(v,i)=>
          (result.plane?result.plane(...world(g,i)):result.other[i])-v-bias);
        result.stats=integrate(kernel,this.region,result.values,s.band);
      }
    }
    result.palette=scaleFor(tool,result.stats,s);
    return this.line(s,result);
  }
  line(s,result){
    Object.assign(result,trace(this.g,s,result,this.kernel));
    return result;
  }
}
