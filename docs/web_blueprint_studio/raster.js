import {limit,level} from "./geometry.js";
import {check,cleanName} from "./vector.js";

export const maxRaster=32*1024*1024;
function validSize(w,h){
  check(w>=1&&h>=1&&w<=limit.side&&h<=limit.side&&w*h<=limit.pixels,
    "Use an image up to 32 megapixels with no side longer than 16,384 pixels.");
}
export function imageSize(bytes){
  check(bytes.length>=24,"Incomplete image.");
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a&&v.getUint32(12)===0x49484452)
    return ["png",v.getUint32(16),v.getUint32(20)];
  if(v.getUint16(0)===0xffd8){
    let p=2;
    while(p+8<bytes.length){
      if(bytes[p++]!==255)break;
      while(bytes[p]===255)p++;
      const marker=bytes[p++];
      if(p+7>bytes.length||marker===218||marker===217)break;
      if(marker===1||marker>=208&&marker<=215)continue;
      const size=v.getUint16(p);
      if(size<2)break;
      if(marker>=192&&marker<=207&&![196,200,204].includes(marker))
        return ["jpeg",v.getUint16(p+5),v.getUint16(p+3)];
      p+=size;
    }
  }
  if(v.getUint32(0)===0x52494646&&v.getUint32(8)===0x57454250&&bytes.length>=30){
    const tag=v.getUint32(12);
    if(tag===0x56503858){
      check(!(bytes[20]&2),"Use a still WebP image.");
      return ["webp",1+v.getUint16(24,true)+(bytes[26]<<16),1+v.getUint16(27,true)+(bytes[29]<<16)];
    }
    if(tag===0x5650384c)return ["webp",1+(v.getUint16(21,true)&16383),1+((v.getUint32(21,true)>>>14)&16383)];
    if(tag===0x56503820)return ["webp",v.getUint16(26,true)&16383,v.getUint16(28,true)&16383];
  }
  throw Error("Choose a PNG, JPEG or still WebP image.");
}

async function dataURL(blob){
  const reader=new FileReader();
  return new Promise((resolve,reject)=>{
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(Error("Could not read this file."));
    reader.readAsDataURL(blob);
  });
}

export async function loadReference(reference,images){
  const image=new Image();
  image.decoding="async";
  image.src=reference.data;
  try{await image.decode();}catch{throw Error("Could not decode the plan image.");}
  const width=image.naturalWidth,height=image.naturalHeight;
  validSize(width,height);
  reference.width=width;reference.height=height;
  images.set(reference,image);
}

export async function restoreImages(doc,images){
  const refs=new Set(doc.levels.map(l=>l.reference).filter(Boolean));
  let total=0;
  for(const r of refs){
    const pos=r.data.indexOf(",")+1;
    const binary=atob(r.data.slice(pos));
    const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
    const [kind,w,h]=imageSize(bytes);
    check(r.data.startsWith("data:image/"+kind+";base64,"),"Invalid image type.");
    validSize(w,h);total+=w*h;
    check(total<=72*1024*1024,"Project exceeds the underlay pixel limit.");
    await loadReference(r,images);
  }
}

export async function rasterLevel(file,name,images){
  check(file.size<=maxRaster,"Use an image up to 32 MiB.");
  const bytes=new Uint8Array(await file.arrayBuffer());
  const [kind,w,h]=imageSize(bytes);
  validSize(w,h);
  const l=level(cleanName(name.replace(/\.[^.]+$/,"")).slice(0,60)||"Sheet");
  l.source=cleanName(name);
  l.reference={data:await dataURL(new Blob([bytes],{type:"image/"+kind}))};
  await loadReference(l.reference,images);
  l.reg.scale=30/Math.max(l.reference.width,l.reference.height);
  l.calibrated=false;
  return l;
}
