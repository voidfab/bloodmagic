// Versioned projects have no file handles or remote URLs. A copied level
// refers to the same underlay. Validate all records before replacing a drawing.
import {capacity,roles,units,limit,level,project,siteControl} from "./geometry.js";
import {checkFixture,maxFixtures} from "./fixtures.js";
import {validateRoutes} from "./routes.js";
import {check} from "./vector.js";
export const maxDocument=128*1024*1024;
const signature="bloodmagic-blueprint";

export function pack(doc){
  const references=[],ids=new Map();
  const levels=doc.levels.map(l=>{
    const ref=l.reference;
    if(ref&&!ids.has(ref)){
      ids.set(ref,references.length);
      references.push(ref.data);
    }
    return {...l,reference:ref?ids.get(ref):null};
  });
  const text=JSON.stringify({format:signature,...doc,levels,references});
  check(new Blob([text]).size<=maxDocument,"Project exceeds 128 MiB. Reduce the size of the underlays.");
  return text;
}

function valid(condition){check(condition,"Invalid Blueprint Studio project.");}
function number(x,min=-1e13,max=1e13){
  valid(Number.isFinite(x)&&x>=min&&x<=max);return x;
}
function string(x,max=100){
  valid(typeof x==="string"&&x.length<=max);
  return x;
}
function point(a){
  valid(Array.isArray(a)&&a.length===2);return [number(a[0]),number(a[1])];
}
function list(a,n){
  valid(Array.isArray(a)&&a.length<=n);return a;
}
function cameraPose(v){
  return {point:point(v.point),turn:number(v.turn,0,360),
    height:number(v.height,.05,1000),pitch:number(v.pitch,-85,85)};
}
function parseLevel(src,refs){
  const f=level(string(src?.name,60),number(src.z,-1e7,1e7),number(src.height,.000001,1e6));
  f.source=string(src.source);
  if(src.views!==undefined)f.views=list(src.views,64).map(v=>({
    name:string(v.name,64),...cameraPose(v),...(v.end===undefined?{}:{end:cameraPose(v.end)})
  }));
  if(src.fixtures!==undefined)f.fixtures=list(src.fixtures,maxFixtures).map(checkFixture);
  valid(typeof src.visible==="boolean"&&typeof src.calibrated==="boolean");
  f.visible=src.visible;f.calibrated=src.calibrated;
  f.reg={origin:point(src.reg?.origin),axis:point(src.reg?.axis),scale:number(src.reg.scale,1e-10,1e8)};
  valid(Math.abs(Math.hypot(...f.reg.axis)-1)<1e-11);
  f.layers=list(src.layers,limit.layers).map(l=>{
    valid((l.role==="source"||roles.includes(l.role))&&typeof l.visible==="boolean");
    return {name:string(l.name),role:l.role,visible:l.visible};
  });
  const names=new Set(f.layers.map(l=>l.name));
  valid(names.size===f.layers.length);
  f.strokes=list(src.strokes,limit.strokes).map(s=>{
    valid(roles.includes(s.role)&&s.points?.length>0);
    const out={points:list(s.points,limit.segments+1).map(point),role:s.role};
    if(s.layer!==undefined){valid(names.has(s.layer));out.layer=s.layer;}
    if(s.detail!==undefined){valid(typeof s.detail==="boolean");out.detail=s.detail;}
    if(s.overhead!==undefined){valid(typeof s.overhead==="boolean");out.overhead=s.overhead;}
    for(const k of ["start","end"])if(s[k]!=null)out[k]=number(s[k],0,1);
    return out;
  });
  f.labels=list(src.labels,10000).map(l=>({text:string(l.text,160),x:number(l.x),y:number(l.y),small:!!l.small}));
  if(src.axes){
    const {x,y,extent}=src.axes;
    valid(extent?.length===4);
    f.axes={x:list(x,256).map(q=>number(q)),y:list(y,256).map(q=>number(q)),extent:list(extent,4).map(q=>number(q))};
  }
  if(src.reference!==null){
    valid(Number.isInteger(src.reference)&&src.reference>=0&&src.reference<refs.length);
    f.reference=refs[src.reference];
  }
  return f;
}

export function unpack(text){
  let data;
  try{data=JSON.parse(text);}catch{throw Error("Unable to parse the project JSON.");}
  check(data?.format===signature&&data.version===1,"Choose a Blueprint Studio project saved with Export.");
  const doc=project(string(data.title,80));
  valid(Object.hasOwn(units,data.units));
  doc.units=data.units;
  if(data.site!=null)doc.site=siteControl(data.site);
  if(data.context!=null)doc.context=validateRoutes(data.context);
  const refs=list(data.references,limit.levels).map(value=>{
    valid(typeof value==="string"&&/^data:image\/(jpeg|png|webp);base64,/.test(value));
    return {data:value};
  });
  doc.levels=list(data.levels,limit.levels).map(l=>parseLevel(l,refs));
  valid(Number.isInteger(data.active)&&data.active>=0&&data.active<doc.levels.length);
  doc.active=data.active;
  return capacity(doc);
}
