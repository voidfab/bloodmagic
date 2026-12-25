// Bounded GeoTIFF reader. Read a small raster or just the intersecting
// blocks of a tiled survey and its indexed overviews.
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
  if(file.read)return file.read(offset,length);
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

async function directory(file,position,bandInfo=false) {
  const head=view(await bytes(file,0,16));
  const tag=head.getUint16(0);
  check(tag===0x4949 || tag===0x4d4d,"Missing TIFF byte order");
  const le=tag===0x4949;
  const version=head.getUint16(2,le), big=version===43;
  check(version===42 || (big && head.getUint16(4,le)===8 && head.getUint16(6,le)===0),"Invalid TIFF header");
  const uint=(v,i)=>big ? Number(v.getBigUint64(i,le)) : v.getUint32(i,le);
  const at=position??uint(head,big?8:4), link=big?8:4, record=big?20:12, prefix=big?8:2;
  const countView=view(await bytes(file,at,prefix));
  const n=checkedLength(big?uint(countView,0):countView.getUint16(0,le),2048);
  const values=await bytes(file,at+prefix,n*record+link), v=view(values);
  const tags=new Map();
  const allowed=new Set([254,256,257,258,259,262,266,270,273,274,277,278,279,284,317,322,323,324,325,
    330,338,339,347,33550,33922,34264,34735,42113]);
  if(bandInfo)allowed.add(42112);
  const sizes={1:1,2:1,3:2,4:4,7:1,12:8,13:4,16:8,18:8};
  for(let i=0; i<n*record; i+=record){
    const key=v.getUint16(i,le);if(!allowed.has(key))continue;
    const type=v.getUint16(i+2,le), width=sizes[type];
    // Read only short ASCII descriptions like those on our own analytical
    // grids. Other software can put an entire XML document here.
    if(key===42112)check(type===2&&uint(v,i+4)<=65536,"Invalid or oversized GDAL metadata.");
    if(key===270&&(type!==2||uint(v,i+4)>1025))continue;
    check(!tags.has(key),"Duplicate TIFF tag");
    check(width,"Unsupported TIFF tag type");
    const table=[273,279,324,325].includes(key);
    const count=checkedLength(uint(v,i+4),table?2**30:key===347?262144:65536);
    const size=count*width,start=i+4+link;
    if(table&&size>link){
      const offset=uint(v,start);
      check([3,4,16].includes(type)&&offset>0&&offset<=file.size-size,"Invalid TIFF offset table.");
      tags.set(key,{length:count,offset,width});continue;
    }
    const raw=size>link?await bytes(file,uint(v,start),size):values.subarray(start,start+size);
    const data=view(raw);
    if(key===347){tags.set(key,raw);continue;}
    if(type===2) { tags.set(key,[new TextDecoder().decode(raw).split("\0")[0].trim()]); continue; }
    tags.set(key,Array.from({length:count},(_,j)=>{
      const p=j*width;
      if(type===12)return data.getFloat64(p,le);
      if(width===8)return Number(data.getBigUint64(p,le));
      if(width===4)return data.getUint32(p,le);
      if(width===2)return data.getUint16(p,le);
      return raw[p];
    }));
  }
  return {le,tags,at,next:uint(v,n*record)};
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
  const vertical=geo.get(4096);
  return {epsg,transform,vertical:vertical&&vertical!==32767?vertical:undefined,verticalUnit:geo.get(4099)};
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

function describe({tags,le},base=null) {
  const get=(code,fallback)=>tags.get(code)?.[0]??fallback;
  const mask=(get(254,0)&4)!==0;
  const width=get(256),height=get(257),bands=get(277,1),depth=get(258),format=get(339,1);
  const bps=depth/8, codec=get(259,1), pred=get(317,1);
  check(Number.isSafeInteger(width) && width>0 && Number.isSafeInteger(height) && height>0 && Number.isSafeInteger(width*height),"Invalid TIFF dimensions.");
  check([1,5,7,8,32946].includes(codec),"Use uncompressed, LZW, JPEG or Deflate GeoTIFF.");
  check(get(274,1)===1 && get(284,1)===1,"Use a top-left, interleaved GeoTIFF.");
  const dem=!mask&&bands===1;
  check(tags.get(258)?.every(n=>n===depth) && (tags.get(339)||[1]).every(f=>f===format),"Mixed sample types are unsupported.");
  check(mask?bands===1&&depth===1&&get(266,1)===1&&pred===1:dem ? get(262,1)===1 && ([1,2].includes(format) && [8,16,32].includes(depth) ||
        format===3 && [32,64].includes(depth)) : (bands===3 || bands===4) && depth===8 && format===1 && (get(262)===2 || codec===7&&get(262)===6),
    "Use one elevation band or an 8-bit RGB/RGBA orthophoto.");
  check(codec!==7||bands===3&&depth===8&&pred===1,"Use 8-bit interleaved JPEG colour.");
  check(pred===1 || pred===2 && format!==3 || pred===3 && format===3,"Unsupported TIFF predictor.");
  const tiled=tags.has(324);
  const offsets=tags.get(tiled?324:273),lengths=tags.get(tiled?325:279);
  const tw=tiled?get(322):width,th=tiled?get(323):Math.min(height,get(278,height));
  const across=Math.ceil(width/tw),down=Math.ceil(height/th);
  check(Number.isSafeInteger(tw) && tw>0 && Number.isSafeInteger(th) && th>0 && across*down===offsets?.length && offsets.length===lengths?.length,"Invalid TIFF tile or strip table.");
  const rawNodata=get(42113,base?.rawNodata);
  const nodata=rawNodata==null?NaN:format===3 && bps===4?Math.fround(Number(rawNodata)):Number(rawNodata);
  const method="get"+(format===3?"Float":format===2?"Int":"Uint")+depth;
  const alpha=bands===4 && [1,2].includes(get(338));
  return {le,width,height,tw,th,across,offsets,lengths,rawNodata,nodata,codec,pred,
    tiled,bands,bps,dem,mask,method,alpha,premultiplied:get(338)===1,tables:tags.get(347)};
}

// Optional, bounded GDAL ASCII metadata for the first elevation band.
// Only scalar, unescaped Item values have meaning here. Do not load XML
// resources or infer height units from the projected horizontal axes.
function elevationBand(text){
  const out={scale:1,offset:0};
  if(!text)return out;
  const units=new Map([["m",9001],["metre",9001],["meter",9001],["metres",9001],["meters",9001],
    ["ft",9002],["foot",9002],["feet",9002],["us survey foot",9003],["us survey feet",9003],
    ["ftus",9003],["us-ft",9003],["ft_us",9003]]);
  check(!text.includes("<!"),"Unsupported elevation metadata.");
  const seen=new Set();
  for(const item of text.matchAll(/<Item\s+([^<>]+)>([^<>]*)<\/Item>/g)){
    const attrs=new Map();
    for(const match of item[1].matchAll(/([a-z]+)\s*=\s*["']([^"']*)["']/gi))
      attrs.set(match[1],match[2]);
    if(attrs.get("sample")!=="0")continue;
    const key=(attrs.get("role")||attrs.get("name")||"").toLowerCase();
    if(!["scale","offset","unittype"].includes(key))continue;
    const value=item[2].trim();
    check(!seen.has(key),"Duplicate elevation band metadata.");
    seen.add(key);
    if(key==="unittype"){
      if(!value)continue;
      out.unit=units.get(value.toLowerCase());
      check(out.unit,"Unsupported elevation units. Convert to metres or feet first.");
    }else{
      check(value&&Number.isFinite(+value)&&(key!=="scale"||+value!==0),"Invalid elevation scale or offset.");
      out[key]=+value;
    }
  }
  return out;
}

// Index SubIFDs and next-directory chains. Full-resolution tile tables can
// themselves be large, so retain their offsets and fetch only selected rows.
export async function openTiff(file,{bandInfo=false}={}){
  const first=await directory(file,undefined,bandInfo),geo=registration(first.tags),base=describe(first);
  check(!first.tags.get(270)?.[0]?.startsWith("BloodMagic analysis | "),
    "This analysis grid contains measurements. Choose an elevation GeoTIFF for terrain.");
  check(!base.mask,"Expected a base image before its mask.");
  if(bandInfo&&base.dem){
    const band=elevationBand(first.tags.get(42112)?.[0]);
    check(!geo.verticalUnit||!band.unit||geo.verticalUnit===band.unit,"Conflicting elevation units.");
    geo.verticalUnit??=band.unit;
    geo.band=band;
  }
  const levels=[base],masks=[],visited=new Set([first.at]);
  const pending=[first.next,...(first.tags.get(330)||[])].filter(Boolean);
  check(pending.length<48,"Too many TIFF overview directories.");
  const size=im=>im.width+"x"+im.height;
  const sizes=new Set([size(base)]);
  while(pending.length){
    const pos=pending.pop();
    check(!visited.has(pos)&&visited.size<48,"Invalid TIFF overview chain.");
    visited.add(pos);
    const item=await directory(file,pos);
    if(item.next)pending.push(item.next);
    if(item.tags.has(330))pending.push(...item.tags.get(330).filter(Boolean));
    check(pending.length+visited.size<=48,"Too many TIFF overview directories.");
    const flags=item.tags.get(254)?.[0]??0;
    if(!(flags&5))continue;
    const im=describe(item,base);
    if(im.mask){masks.push(im);continue;}
    check(im.dem===base.dem&&im.width<=base.width&&im.height<=base.height&&
      !sizes.has(size(im)),"Inconsistent TIFF overviews.");
    const ratio=Math.min(base.width/im.width,base.height/im.height);
    check(Math.abs(im.width*ratio-base.width)<=ratio&&Math.abs(im.height*ratio-base.height)<=ratio,
      "Inconsistent overview aspect ratio.");
    sizes.add(size(im));levels.push(im);
  }
  for(const im of levels){
    im.factor=Math.min(base.width/im.width,base.height/im.height);
    im.validity=masks.find(m=>size(m)===size(im));
  }
  levels.sort((a,b)=>a.factor-b.factor);
  // Never let a coarse preview fill gaps intentionally masked at full
  // resolution. Skip reduced images whose matching mask is missing.
  return {...geo,width:base.width,height:base.height,
    levels:base.validity?levels.filter(l=>l.validity):levels,dem:base.dem};
}

function tableSlice(table,first,n,le,ranges){
  if(Array.isArray(table))return (_,j)=>table[first+j];
  const {offset,width}=table;
  const k=ranges.length;
  ranges.push({at:offset+first*width,n:n*width});
  return (data,j)=>{
    const v=data[k],at=j*width;
    if(width===8)return Number(v.getBigUint64(at,le));
    return width===4?v.getUint32(at,le):v.getUint16(at,le);
  };
}

async function jobs(file,im,rect){
  const [x0,y0,x1,y1]=rect,{tw,th,across,offsets,lengths,le}=im;
  const x=Math.floor(x0/tw),n=Math.ceil(x1/tw)-x;
  const y=Math.floor(y0/th),last=Math.ceil(y1/th);
  check(n*(last-y)<=(file.many?2048:262144),"Too many TIFF blocks. Zoom in.");
  const result=[];
  // Several adjacent tile rows and both tables can share an HTTP range.
  for(let start=y;start<last;start+=64){
    const refs=[],ranges=[];
    for(let j=start;j<Math.min(last,start+64);j++){
      const i=j*across+x;
      refs.push({j,at:tableSlice(offsets,i,n,le,ranges),len:tableSlice(lengths,i,n,le,ranges)});
    }
    const data=(file.many?await file.many(ranges):
      await Promise.all(ranges.map(r=>bytes(file,r.at,r.n)))).map(view);
    for(const line of refs)for(let k=0;k<n;k++){
      const at=line.at(data,k),len=line.len(data,k);
      if(!at&&!len)continue;
      check(at>0&&len>0,"Invalid TIFF tile extent.");
      check(at<=file.size-len,"Truncated TIFF tile data.");
      result.push({at,n:len,x:(x+k)*tw,y:line.j*th});
    }
  }
  return result;
}

// Confirm the frame dimensions before asking the browser to allocate
// decoded pixels. Shared TIFF JPEG tables must contain no frame.
function jpegFrame(data,w,h){
  const v=view(data);
  check(data.length>=4&&v.getUint16(0)===0xffd8,"Invalid TIFF JPEG header.");
  let i=2;
  while(i<data.length){
    check(data[i++]===255,"Invalid JPEG marker.");
    while(data[i]===255)i++;
    const marker=data[i++];
    if(marker===0xd9&&!w&&i===data.length)return;
    check(i+2<=data.length&&marker!==0xd9&&marker!==0xda,"Incomplete JPEG header.");
    const len=v.getUint16(i);
    check(len>=2&&i+len<=data.length,"Invalid TIFF JPEG segment.");
    if([0xc0,0xc1,0xc2].includes(marker)){
      check(len>=8&&data[i+2]===8&&v.getUint16(i+3)===h&&v.getUint16(i+5)===w&&data[i+7]===3,
        "Unexpected TIFF JPEG size or colour model.");
      return;
    }
    check(marker===0xc4||marker===0xdb||marker===0xdd||marker===0xfe||marker>=0xe0&&marker<=0xef,
      "Unsupported TIFF JPEG marker.");
    i+=len;
  }
  throw Error("Incomplete TIFF JPEG data.");
}

async function jpeg(data,tables,w,h){
  checkedLength(w*h*4,MAX_BLOCK);
  jpegFrame(data,w,h);
  if(tables)jpegFrame(tables);
  check(typeof createImageBitmap==="function"&&typeof OffscreenCanvas==="function",
    "JPEG-compressed TIFF requires a browser image decoder.");
  const pieces=tables?[tables.subarray(0,-2),data.subarray(2)]:[data];
  const image=await createImageBitmap(new Blob(pieces,{type:"image/jpeg"}),{colorSpaceConversion:"none"});
  try{
    check(image.width===w&&image.height===h,"Unexpected TIFF JPEG size.");
    const canvas=new OffscreenCanvas(w,h),ctx=canvas.getContext("2d");
    ctx.drawImage(image,0,0);
    return ctx.getImageData(0,0,w,h).data;
  }finally{image.close();}
}

async function drawTile(im,tile,data,rect,output){
  const {tw,th,height,tiled,bands,bps,codec,le,method,pred,nodata,dem,alpha,mask}=im;
  const {x,y}=tile;
  const rows=tiled?th:Math.min(th,height-y),stride=Math.ceil(tw*bands*bps);
  const size=checkedLength(stride*rows,MAX_BLOCK);
  if(codec===7){
    data=await jpeg(data,im.tables,tw,rows);
  }else{
    if(codec===5)data=lzw(data,size);
    if(codec===8||codec===32946){
      const input=new ReadableStream({start(q){q.enqueue(data);q.close();}});
      data=await collect(input.pipeThrough(new DecompressionStream("deflate")),size);
    }
    check(data.byteLength===size,"Invalid decompressed TIFF block size");
    if(pred!==1)predictor(data,pred,tw,rows,bands,bps,le);
  }
  const v=view(data),[x0,y0,x1,y1]=rect;
  for(let r=Math.max(0,y0-y);r<rows&&y+r<y1;r++){
    for(let j=Math.max(0,x0-x);j<tw&&x+j<x1;j++){
      const p=(y+r-y0)*(x1-x0)+x+j-x0;
      const i=(r*tw+j)*(codec===7?4:bands);
      if(mask){
        output[p]=data[r*stride+(j>>3)]&(128>>(j&7))?1:0;
      }else if(dem){
        const value=v[method](i*bps,le);
        if(Number.isFinite(value)&&value!==nodata)output[p]=value;
      }else{
        const a=alpha?data[i+3]:255;
        const mul=im.premultiplied&&a?255/a:1;
        for(let q=0;q<3;q++)output[p*4+q]=data[i+q]*mul;
        output[p*4+3]=a;
      }
    }
  }
}

async function draw(file,im,rect,output,progress){
  const tiles=await jobs(file,im,rect);
  let expanded=0;
  for(let k=0;k<tiles.length;){
    const batch=[];
    let size=0;
    do{
      const tile=tiles[k++];
      batch.push(tile);size+=tile.n;
      const rows=im.tiled?im.th:Math.min(im.th,im.height-tile.y);
      expanded+=Math.ceil(im.tw*im.bands*im.bps)*rows;
      check(!file.many||expanded<=128*1024*1024,"Selected TIFF blocks are too large. Use a coarser view.");
    }while(file.many&&k<tiles.length&&batch.length<16&&size+tiles[k].n<=4*1024*1024);
    const data=file.many?await file.many(batch):[await bytes(file,batch[0].at,batch[0].n)];
    for(let i=0;i<batch.length;i++){
      file.signal?.throwIfAborted();
      await drawTile(im,batch[i],data[i],rect,output);
    }
    progress?.(k,tiles.length);
    if(file.many&&k<tiles.length)await new Promise(r=>setTimeout(r,0));
  }
  return tiles.length;
}

// Bounds are pixel corners on the full image. Translate the affine origin by
// both column and row when cropping an oblique flight mosaic.
export async function tiffWindow(file,source,bounds,{factor=1,limit=MAX_PIXELS,progress}={}){
  check(bounds.length===4&&bounds.every(Number.isFinite)&&bounds[0]<bounds[2]&&bounds[1]<bounds[3],
    "Invalid raster window.");
  const {transform,epsg,vertical,verticalUnit,levels,band}=source;
  const level=levels.findLast(im=>im.factor<=factor)??levels[0];
  const sx=source.width/level.width,sy=source.height/level.height;
  const x=Math.max(0,Math.floor(bounds[0]/sx)),y=Math.max(0,Math.floor(bounds[1]/sy));
  const right=Math.min(level.width,Math.ceil(bounds[2]/sx)),bottom=Math.min(level.height,Math.ceil(bounds[3]/sy));
  const width=right-x,height=bottom-y,rect=[x,y,right,bottom];
  check(width>0&&height>0,"This raster does not cover the selected area.");
  check(width*height<=Math.min(limit,MAX_PIXELS),"Raster window too large. Zoom in or add overviews.");
  const {dem,validity}=level;
  const output=dem?new Float32Array(width*height).fill(NaN):new Uint8ClampedArray(width*height*4);
  const blocks=await draw(file,level,rect,output,progress);
  if(dem&&band&&(band.scale!==1||band.offset!==0)){
    for(let k=0;k<output.length;k++)if(Number.isFinite(output[k])){
      output[k]=output[k]*band.scale+band.offset;
      check(Number.isFinite(output[k]),"Elevation outside the supported range.");
    }
  }
  if(validity){
    file.signal?.throwIfAborted();
    const mask=new Uint8Array(width*height);
    await draw(file,validity,rect,mask);
    for(let i=0;i<mask.length;i++)if(!mask[i]){
      if(dem)output[i]=NaN;else output[i*4+3]=0;
    }
  }
  file.signal?.throwIfAborted();
  const [a,b,c,d,e,f]=transform;
  return {epsg,vertical,verticalUnit,width,height,blocks,factor:level.factor,
    transform:[a+b*x*sx+c*y*sy,b*sx,c*sy,d+e*x*sx+f*y*sy,e*sx,f*sy],
    [dem?"values":"rgba"]:output};
}

// Read native pixels only, but inspect the index for a full-resolution
// validity mask just as the windowed reader does.
export async function readTiff(file){
  const source=await openTiff(file),{width,height}=source;
  check(width*height<=MAX_PIXELS,"Crop this GeoTIFF to 16 megapixels or less, or use the survey window.");
  const raster=await tiffWindow(file,source,[0,0,width,height]);
  delete raster.blocks;delete raster.factor;
  return raster;
}
