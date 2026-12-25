import {unpack} from "../web_map_studio/pmtiles.js";
import {fetchSample} from "./dome.js";

export const names=["No data","Defective","Topo shadow","Cloud shadow","Vegetation",
  "Unvegetated","Water","Unclassified","Cloud","Cloud","Cirrus","Snow / ice"];

export async function decodeSnow(meta,bytes){
  const {n,step,west,north,epsg}=meta;
  if(meta.format!==1||n!==768||meta.frames.length!==7)throw Error("Invalid satellite index.");
  const count=n*n,length=count*4*meta.frames.length;
  const raw=await unpack(bytes,2,length);
  if(raw.length!==length)throw Error("Incomplete satellite series.");
  const frames=meta.frames.map((f,t)=>{
    const rgba=new Uint8ClampedArray(count*4),codes=new Uint8Array(count);
    let snow=0,valid=0;
    for(let channel=0;channel<4;channel++){
      const start=(4*t+channel)*count;
      let value=0;
      for(let k=0;k<count;k++){
        value=((k%n?value:0)+raw[start+k])&255;
        if(channel<3)rgba[4*k+channel]=value;
        else{
          codes[k]=value;
          if(value===11)snow++;
          if(value){valid++;rgba[4*k+3]=255;}
        }
      }
    }
    if(f.valid!==valid||f.snow!==snow)throw Error("Scene mask does not match its index.");
    return {...f,rgba,codes,spacing:step,
      source:"https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/"+encodeURIComponent(f.id)};
  });
  return imageSeries({id:"snow",title:"St. Helens",subtitle:"Sentinel-2",
    credit:"Contains modified Copernicus Sentinel data 2024",
    n,step,west,north,epsg,frames,start:[0,5],mark:[368,405],classified:true});
}

// Optional, reversible exclusion of ambiguous classes. Generate views
// from the retained observations so switching masks cannot erase data.
export function qualityMask(data,strict){
  if(!data.classified||!!data.strict===strict)return data;
  if(!strict)return data.original;
  const frames=data.frames.map(f=>{
    const {tex,...source}=f;
    const codes=f.codes.slice(),rgba=f.rgba.slice();
    let valid=f.valid;
    for(let i=0;i<codes.length;i++)if(codes[i]===2||codes[i]===7){
      codes[i]=0;
      rgba.fill(0,4*i,4*i+4);
      valid--;
    }
    return {...source,valid,rgba,codes,originalCodes:f.codes};
  });
  return {...data,frames,strict:true,original:data};
}

export async function satellite(signal){
  const [meta,data]=await Promise.all([
    fetchSample("snow.json",signal).then(r=>r.json()),
    fetchSample("snow.bin",signal).then(r=>r.arrayBuffer())
  ]);
  return decodeSnow(meta,new Uint8Array(data));
}

export function imageSeries(options){
  return {kind:"image",view:"wipe",datum:"RGB",maxThreshold:255,threshold:32,
    start:[0,options.frames.length-1],mark:[options.n>>1,options.n>>1],
    track:(frame,s)=>lightness(frame.rgba,s.y*s.data.n+s.x),
    tick:f=>["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"][Number(f.date.slice(5,7))-1],
    ...options};
}

export function lightness(rgba,k){
  const j=k*4;
  return rgba[j+3]===255?.2126*rgba[j]+.7152*rgba[j+1]+.0722*rgba[j+2]:NaN;
}

// Compare class labels only where both scenes were retained. In
// particular, replacing a cloud with a clear observation is not a change.
export function snowAt(s){
  const k=s.y*s.data.n+s.x,a=s.data.frames[s.a].codes[k],b=s.data.frames[s.b].codes[k];
  return !a||!b?"No pair":a===11?(b===11?"Both":"Lost"):(b===11?"Gained":"Neither");
}

export function snowCounts(a,b){
  let common=0,gain=0,loss=0,stable=0;
  if(a.length!==b.length)throw Error("Classification grids differ.");
  for(let i=0;i<a.length;i++){
    if(!a[i]||!b[i])continue;
    common++;
    if(a[i]===11&&b[i]===11)stable++;
    else if(a[i]===11)loss++;
    else if(b[i]===11)gain++;
  }
  return {common,gain,loss,stable};
}
