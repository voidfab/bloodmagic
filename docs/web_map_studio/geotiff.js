// Small, bounded first-image GeoTIFF reader for offline field rasters.
// TIFF 6.0 + OGC GeoTIFF 1.1. No network or browser color management on
// elevation samples. Unsupported layouts fail before allocating a raster.
import {collect} from "./pmtiles.js";

const MAX_BLOCK=64*1024*1024;
export const MAX_PIXELS=16*1024*1024;

function check(ok, message) { if (!ok) throw new Error(message); }
function checkedLength(n,limit) { check(Number.isSafeInteger(n) && n>0 && n<=limit,"Invalid or oversized TIFF block");return n; }

async function bytes(file,offset,length) {
  checkedLength(length,MAX_BLOCK);
  check(Number.isSafeInteger(offset) && offset>=0 && offset<=file.size-length,"Truncated TIFF data");
  return new Uint8Array(await file.slice(offset,offset+length).arrayBuffer());
}
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);

// TIFF LZW uses MSB-first codes and an early bump in code width. Prefix
// links make the maximum dictionary independent of the expanded byte count.
function lzw(input,size) {
  const prefix=new Uint16Array(4096), suffix=new Uint8Array(4096), stack=new Uint8Array(4096);
  const output=new Uint8Array(size);
  let acc=0,bits=0,pos=0,out=0,next=258,width=9,last=-1,first=0;
  for(;;){
    while(bits<width) {
      check(pos<input.length,"Truncated TIFF LZW codes");
      acc=(acc<<8)|input[pos++];bits+=8;
    }
    bits-=width;
    const code=(acc>>>bits)&((1<<width)-1);
    if(code===257)break;
    if(code===256){next=258;width=9;last=-1;continue;}
    check(code<next || (code===next && last>=0),"Invalid TIFF LZW code");
    let k=code,n=0;
    if(k===next){stack[n++]=first;k=last;}
    while(k>=258) {
      check(n<4095 && k<next,"Invalid TIFF LZW link");
      stack[n++]=suffix[k];k=prefix[k];
    }
    first=k;
    check(out+n<size,"Oversized TIFF LZW block");
    output[out++]=first;
    while(n)output[out++]=stack[--n];
    if(last>=0 && next<4096) {
      prefix[next]=last;suffix[next++]=first;
      if(next===(1<<width)-1 && width<12)width++;
    }
    last=code;
  }
  check(out===size,"Incomplete TIFF LZW block");
  return output;
}

async function directory(file) {
  const head=view(await bytes(file,0,16));
  const tag=head.getUint16(0);
  check(tag===0x4949 || tag===0x4d4d,"Missing TIFF byte order");
  const le=tag===0x4949;
  const version=head.getUint16(2,le), big=version===43;
  check(version===42 || (big && head.getUint16(4,le)===8 && head.getUint16(6,le)===0),"Invalid TIFF header");
  const uint=(v,i)=>big ? Number(v.getBigUint64(i,le)) : v.getUint32(i,le);
  const at=uint(head,big?8:4), link=big?8:4, record=big?20:12, prefix=big?8:2;
  const countView=view(await bytes(file,at,prefix));
  const n=checkedLength(big?uint(countView,0):countView.getUint16(0,le),2048);
  const values=await bytes(file,at+prefix,n*record), v=view(values);
  const tags=new Map();
  const allowed=new Set([256,257,258,259,262,273,274,277,278,279,284,317,322,323,324,325,
    338,339,33550,33922,34264,34735,42113]);
  const sizes={1:1,2:1,3:2,4:4,12:8,16:8};
  for(let i=0; i<n*record; i+=record){
    const key=v.getUint16(i,le);if(!allowed.has(key))continue;
    check(!tags.has(key),"Duplicate TIFF tag");
    const type=v.getUint16(i+2,le), width=sizes[type];
    check(width,"Unsupported TIFF tag type");
    const count=checkedLength(uint(v,i+4),262144), size=count*width, start=i+4+link;
    const raw=size>link?await bytes(file,uint(v,start),size):values.subarray(start,start+size);
    const data=view(raw);
    if(type===2) { tags.set(key,[new TextDecoder().decode(raw).split("\0")[0].trim()]); continue; }
    tags.set(key,Array.from({length:count},(_,j)=>{
      const p=j*width;
      if(type===12)return data.getFloat64(p,le);
      if(type===16)return Number(data.getBigUint64(p,le));
      if(width===4)return data.getUint32(p,le);
      if(width===2)return data.getUint16(p,le);
      return raw[p];
    }));
  }
  return {le,tags};
}

function registration(tags) {
  const keys=tags.get(34735);
  check(keys && keys.length>=4 && keys.length>=4+4*keys[3],"Missing or invalid GeoTIFF keys");
  const geo=new Map();
  for(let i=4;i<4+4*keys[3];i+=4) {
    if(keys[i+1]===0 && keys[i+2]===1)geo.set(keys[i],keys[i+3]);
  }
  const model=geo.get(1024),raster=geo.get(1025);
  check(model===1 || model===2,"Expected a projected or geographic GeoTIFF.");
  check(raster===undefined || raster===1 || raster===2,"Unknown pixel registration.");
  const epsg=geo.get(model===1?3072:2048);
  check(epsg && epsg!==32767,"A GeoTIFF with a defined EPSG code is required");
  check(model===1 ? epsg!==4326 : epsg===4326,"Conflicting or unsupported horizontal reference.");
  check(!geo.has(3076) || geo.get(3076)===9001,"Projected axes must be in metres");
  check(!geo.has(2054) || geo.get(2054)===9102,"Geographic axes must be in degrees");
  const m=tags.get(34264), tie=tags.get(33922), scale=tags.get(33550);
  let transform;
  if(m) {
    check(m.length===16 && !m[12] && !m[13] && m[15]===1,"Unsupported GeoTIFF transformation");
    transform=[m[3],m[0],m[1],m[7],m[4],m[5]];
  } else {
    check(tie?.length===6 && scale?.length>=2 && scale[0] && scale[1],"Expected an affine tie point and scale");
    transform=[tie[3]-tie[0]*scale[0],scale[0],0,tie[4]+tie[1]*scale[1],0,-scale[1]];
  }
  if(geo.get(1025)===2) {
    transform[0]-=.5*(transform[1]+transform[2]);
    transform[3]-=.5*(transform[4]+transform[5]);
  }
  return {epsg,transform,vertical:geo.get(4096),verticalUnit:geo.get(4099)};
}

function predictor(data,kind,width,height,bands,bytesPerSample,le) {
  if(kind===1)return;
  const rowBytes=width*bands*bytesPerSample;
  const v=view(data);
  if(kind===2){
    for(let y=0; y<height; y++){
      const size=bands*bytesPerSample;
      for(let i=y*rowBytes+size;i<(y+1)*rowBytes;i+=bytesPerSample) {
        if(bytesPerSample===1)data[i]+=data[i-size];
        else if(bytesPerSample===2)v.setUint16(i,v.getUint16(i,le)+v.getUint16(i-size,le),le);
        else v.setUint32(i,v.getUint32(i,le)+v.getUint32(i-size,le),le);
      }
    }
  } else {
    const temp=new Uint8Array(rowBytes);
    for(let y=0;y<height;y++){
      const row=data.subarray(y*rowBytes,(y+1)*rowBytes);
      temp.set(row);
      for(let i=bands;i<rowBytes;i++)temp[i]+=temp[i-bands];
      for(let i=0;i<width*bands;i++)for(let k=0;k<bytesPerSample;k++) {
        row[i*bytesPerSample+k]=temp[i+(le?bytesPerSample-1-k:k)*width*bands];
      }
    }
  }
}

export async function readTiff(file) {
  const {tags,le}=await directory(file);
  const get=(code,fallback)=>tags.get(code)?.[0]??fallback;
  const geo=registration(tags);
  const width=get(256),height=get(257),bands=get(277,1),depth=get(258),format=get(339,1);
  const bps=depth/8, codec=get(259,1), pred=get(317,1);
  check(Number.isSafeInteger(width) && width>0 && Number.isSafeInteger(height) && height>0 && width*height<=MAX_PIXELS,"Crop this GeoTIFF to 16 megapixels or less.");
  check([1,5,8,32946].includes(codec),"Use uncompressed, LZW or Deflate GeoTIFF.");
  check(get(274,1)===1 && get(284,1)===1,"Use a top-left, interleaved GeoTIFF.");
  const dem=bands===1;
  check(tags.get(258)?.every(n=>n===depth) && (tags.get(339)||[1]).every(f=>f===format),"Mixed sample types are unsupported.");
  check(dem ? get(262,1)===1 && ([1,2].includes(format) && [8,16,32].includes(depth) ||
        format===3 && [32,64].includes(depth)) : (bands===3 || bands===4) && depth===8 && format===1 && get(262)===2,
    "Use one elevation band or an 8-bit RGB/RGBA orthophoto.");
  check(pred===1 || pred===2 && format!==3 || pred===3 && format===3,"Unsupported TIFF predictor.");
  const tiled=tags.has(324);
  const offsets=tags.get(tiled?324:273),lengths=tags.get(tiled?325:279);
  const tw=tiled?get(322):width,th=tiled?get(323):Math.min(height,get(278,height));
  const across=Math.ceil(width/tw),down=Math.ceil(height/th);
  check(Number.isSafeInteger(tw) && tw>0 && Number.isSafeInteger(th) && th>0 && across*down===offsets?.length && offsets.length===lengths?.length,"Invalid TIFF tile or strip table.");
  const rawNodata=get(42113);
  const nodata=rawNodata==null?NaN:format===3 && bps===4?Math.fround(Number(rawNodata)):Number(rawNodata);
  const output=dem?new Float32Array(width*height).fill(NaN):new Uint8ClampedArray(width*height*4);
  const method="get"+(format===3?"Float":format===2?"Int":"Uint")+depth;
  const alpha=bands===4 && [1,2].includes(get(338));
  for(let k=0;k<offsets.length;k++){
    const x=(k%across)*tw,y=Math.floor(k/across)*th;
    if(!offsets[k] && !lengths[k])continue;
    const rows=tiled ? th : Math.min(th,height-y);
    const size=checkedLength(tw*rows*bands*bps,MAX_BLOCK);
    let data=await bytes(file,offsets[k],lengths[k]);
    if(codec===5)data=lzw(data,size);
    if(codec===8 || codec===32946) {
      data=await collect(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate")),size);
    }
    check(data.byteLength===size,"Invalid decompressed TIFF block size");
    predictor(data,pred,tw,rows,bands,bps,le);
    const v=view(data);
    for(let r=0;r<rows && y+r<height;r++)for(let j=0;j<tw && x+j<width;j++){
      const i=(r*tw+j)*bands,p=(y+r)*width+x+j;
      if(dem) {
        const value=v[method](i*bps,le);
        if(Number.isFinite(value) && value!==nodata)output[p]=value;
      } else {
        const a=alpha ? data[i+3] : 255;
        const mul=get(338)===1 && a ? 255/a : 1;
        for(let q=0;q<3;q++)output[p*4+q]=data[i+q]*mul;
        output[p*4+3]=a;
      }
    }
  }
  return {...geo,width,height,[dem?"values":"rgba"]:output};
}
