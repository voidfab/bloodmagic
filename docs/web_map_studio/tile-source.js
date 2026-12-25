// The same PMTiles index serves vector basemaps, field imagery and the byte
// inspector. Clip requests to the intersection of viewport and coverage.
import {PMTiles,collect,tileId} from "./pmtiles.js";
import {mercator,geographic,HALF,WORLD} from "./survey.js";
import {clamp} from "./cartography.js";
import {unpackVector,vectorFeatures} from "./vector.js";
import {prepareVector} from "./basemap.js";

export const sources={
  seattle:["Seattle · Streets","data/streets/seattle.pmtiles"],
  sound:["Puget Sound · Region","data/streets/sound.pmtiles"],
  world:["World · Natural Earth","data/globe/world.pmtiles"],
  visible:["St. Helens · Imagery","data/visible.pmtiles"],
  relief:["St. Helens · Terrarium","data/relief.pmtiles"],
  bands:["St. Helens · Spectral","data/bands.pmtiles"],
};
export const formats=[null,["MVT","mvt","application/vnd.mapbox-vector-tile"],["PNG","png","image/png"],
  ["JPEG","jpg","image/jpeg"],["WebP","webp","image/webp"],["AVIF","avif","image/avif"]];

export function tileForId(id){
  if(!Number.isSafeInteger(id)||id<0||id>=(4**27-1)/3)return null;
  let z=0;
  while(id>=(4**(z+1)-1)/3)z++;
  let index=id-(4**z-1)/3,x=0,y=0;
  for(let s=1;s<2**z;s*=2){
    const a=Math.floor(index/2)&1,b=(index&1)^a;
    if(!b){
      if(a){x=s-1-x;y=s-1-y;}
      [x,y]=[y,x];
    }
    x+=a*s;y+=b*s;index=Math.floor(index/4);
  }
  return {z,x,y,id,key:z+"/"+x+"/"+y};
}

export function xyz(v){
  const input=v.trim(),parts=input.split(/[ /,]+/);
  if(!parts.every(s=>/^\d+$/.test(s)))return null;
  if(parts.length===1)return tileForId(Number(input));
  if(parts.length!==3)return null;
  const [z,x,y]=parts.map(Number);
  try{return {z,x,y,key:z+"/"+x+"/"+y,id:tileId(z,x,y)};}catch{return null;}
}

export function world([lon,lat]){
  const [x,y]=mercator(lon,lat);
  return [(x+HALF)/WORLD,(HALF-y)/WORLD];
}
export const ll=([x,y])=>geographic(x*WORLD-HALF,HALF-y*WORLD);
export const tileCentre=({z,x,y})=>ll([(x+.5)/2**z,(y+.5)/2**z]);

export class Camera{
  constructor(header){
    const [west,south,east,north]=header.bounds;
    this.bounds=[...world([west,north]),...world([east,south])];
    this.header=header;
    this.set(header.center,header.center[2]);
  }
  resize(w,h){this.w=w;this.h=h;}
  get z(){return clamp(Math.floor(this.zoom+1e-7),this.header.minZoom,this.header.maxZoom);}
  get scale(){return 256*2**this.zoom;}
  get center(){return ll([this.x,this.y]);}
  set(p,z){
    const [x,y]=world(p),b=this.bounds;
    this.x=clamp(x,b[0],b[2]);this.y=clamp(y,b[1],b[3]);
    this.zoom=clamp(z,Math.max(0,this.header.minZoom-1),this.maxZoom??Math.min(28,this.header.maxZoom+5));
  }
  project([a,b]){return [(a-this.x)*this.scale+this.w*.5,(b-this.y)*this.scale+this.h*.5];}
  screen(p){return this.project(world(p));}
  position(x,y){return [this.x+(x-this.w*.5)/this.scale,this.y+(y-this.h*.5)/this.scale];}
  coordinate(x,y){return ll(this.position(x,y));}
  contains(p){
    const [x,y]=world(p),b=this.bounds;
    return x>=b[0]-1e-12&&x<=b[2]+1e-12&&y>=b[1]-1e-12&&y<=b[3]+1e-12;
  }
  pan(dx,dy){this.set(ll([this.x-dx/this.scale,this.y-dy/this.scale]),this.zoom);}
  magnify(factor,x=this.w/2,y=this.h/2){
    const before=this.coordinate(x,y);
    this.set(this.center,this.zoom+Math.log2(factor));
    const [a,b]=this.screen(before);
    this.pan(x-a,y-b);
  }
  fit(points,margin=65){
    let left=1,right=0,top=1,bottom=0;
    for(const p of points){
      const [x,y]=world(p);
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    if(left>right)return;
    const scale=Math.min(Math.max(50,this.w-2*margin)/(right-left),Math.max(50,this.h-2*margin)/(bottom-top));
    this.set(ll([(left+right)/2,(top+bottom)/2]),Number.isFinite(scale)?Math.log2(scale/256):this.zoom);
  }
  rect({z,x,y}){
    const n=2**z,[left,top]=this.project([x/n,y/n]);
    return {x:left,y:top,size:this.scale/n};
  }
  visible(){
    if(this.zoom>this.header.maxZoom+7)return [];
    const z=this.z,n=2**z,b=this.bounds;
    const [l,t]=this.position(0,0),[r,d]=this.position(this.w,this.h);
    // Header coordinates are integral 10^-7 degrees. Snap an edge only
    // within half of that unit in the local Mercator tile projection.
    const edge=(v,lat=0)=>{
      const p=v*n,tolerance=n*5.01e-8/(360*Math.cos(lat*Math.PI/180));
      return Math.abs(p-Math.round(p))<=Math.min(.001,tolerance)?Math.round(p):p;
    };
    const left=Math.floor(Math.max(0,l*n,edge(b[0]))),right=Math.ceil(Math.min(n,r*n,edge(b[2])));
    const top=Math.floor(Math.max(0,t*n,edge(b[1],this.header.bounds[3])));
    const bottom=Math.ceil(Math.min(n,d*n,edge(b[3],this.header.bounds[1])));
    const list=[];
    for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
      const key=z+"/"+x+"/"+y;
      list.push({z,x,y,key,id:tileId(z,x,y),dist:(x+.5-this.x*n)**2+(y+.5-this.y*n)**2});
    }
    return list.sort((a,b)=>a.dist-b.dist);
  }
}

let decoder;
async function vectorModule(){
  if(!decoder)decoder=fetch(new URL("atlas_vector.wasm",import.meta.url)).then(async r=>{
    if(!r.ok)throw Error("Vector decoder unavailable");
    return (await WebAssembly.instantiate(await r.arrayBuffer(),{})).instance.exports;
  }).catch(e=>{decoder=null;throw e;});
  return decoder;
}

// Pages may change ETags on every deployment, including for unchanged files.
// Keep one bounded snapshot for a bundled sample, its tiles and its export.
// Custom URLs still use PMTiles range reads and strict version checks.
export async function sampleArchive(name,signal){
  if(!Object.hasOwn(sources,name))throw Error("Unknown map sample");
  const url=new URL(sources[name][1],import.meta.url);
  url.search="?sample=1"; // Separate from cached range responses to the base URL.
  const r=await fetch(url,{signal,credentials:"omit"});
  const limit=8*1024*1024;
  if(r.status!==200||!r.body||Number(r.headers.get("Content-Length"))>limit){
    await r.body?.cancel();
    throw Error("Map sample unavailable. Try a local archive.");
  }
  return collect(r.body,limit);
}

export async function openArchive(source,signal){
  const pm=await PMTiles.open(source,signal);
  const h=pm.header;
  if(!formats[h.type])throw Error("Choose a PMTiles v3 archive with MVT, PNG, JPEG, WebP or AVIF tiles.");
  if(h.compression!==1&&h.compression!==2)throw Error("Choose uncompressed or gzip tile payloads.");
  const meta=await pm.metadata();
  if(!meta||typeof meta!=="object")throw Error("Invalid PMTiles metadata");
  const wasm=h.type===1?await vectorModule():null;
  return {pm,h,meta,source,wasm};
}

export function archiveURL(raw){
  const u=new URL(raw);
  if(u.username||u.password||(u.protocol!=="https:"&&!(u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname)))){
    throw Error("Use an HTTPS URL or local server without embedded credentials.");
  }
  return u.href;
}

async function rasterBitmap(bytes,type){
  if(navigator.onLine!==false)return createImageBitmap(new Blob([bytes],{type}));
  // In offline WebKit even a memory-backed Blob may be unreadable. Decode
  // the tile from the available bytes, using only the archive's known MIME.
  let encoded;
  if(bytes.toBase64)encoded=bytes.toBase64();
  else{
    const chunks=[];
    for(let i=0;i<bytes.length;i+=16384)chunks.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
    encoded=btoa(chunks.join(""));
  }
  const image=new Image();
  image.src="data:"+type+";base64,"+encoded;
  await image.decode();
  return createImageBitmap(image);
}

async function fetchTile(archive,t){
  const {pm,h,wasm}=archive;
  const span=await pm.locate(t.z,t.x,t.y);
  if(!span)return {missing:true};
  const bytes=await pm.tile(t.z,t.x,t.y);
  const raw=bytes.byteLength;
  if(wasm){
    const words=unpackVector(wasm,bytes);
    const {features,layers}=vectorFeatures(words,bytes);
    const content=prepareVector(features);
    return {span,raw,layers,content,cost:raw+words.byteLength*3+features.length*425};
  }
  const bitmap=await rasterBitmap(bytes,formats[h.type][2]);
  const cost=4*bitmap.width*bitmap.height;
  if(cost>32*1024*1024){bitmap.close();throw Error("Raster tile exceeds pixel budget");}
  return {span,raw,bitmap,cost};
}

// Drop stale queued fetches on each pan. Preserve in-flight reads for nearby
// pans, sharing the compressed directory cache. Evictions release image memory.
export class TilePool{
  constructor(archive,refresh,limit=96*1024*1024){
    this.archive=archive;this.refresh=refresh;this.limit=limit;
    this.cache=new Map();this.pending=new Set();this.queue=[];this.used=0;
  }
  drop(key){
    const row=this.cache.get(key);
    if(!row)return;
    this.used-=row.cost||0;row.bitmap?.close();this.cache.delete(key);
  }
  close(){
    this.closed=true;this.queue=[];
    for(const key of this.cache.keys())this.drop(key);
  }
  retry(){
    for(const [key,row] of this.cache)if(row.error)this.drop(key);
  }
  request(tiles){
    this.visible=new Set(tiles.map(t=>t.key));
    this.queue=[];
    for(const t of tiles){
      const k=t.key;
      if(this.cache.has(k)){
        const entry=this.cache.get(k);
        this.cache.delete(k);this.cache.set(k,entry);
      }else if(!this.pending.has(k))this.queue.push(t);
    }
    this.trim();this.pump();
  }
  trim(){
    for(const key of this.cache.keys()){
      if(this.cache.size<=112&&this.used<=this.limit)break;
      if(!this.visible.has(key))this.drop(key);
    }
  }
  pump(){
    while(this.pending.size<4&&this.queue.length){
      const tile=this.queue.shift(),k=tile.key;
      this.pending.add(k);
      fetchTile(this.archive,tile).catch(error=>({error:error.message})).then(entry=>{
        this.pending.delete(k);
        if(this.closed){entry.bitmap?.close();return;}
        if(this.used+(entry.cost||0)>2*this.limit){
          for(const key of this.cache.keys()){
            if(!this.visible.has(key))this.drop(key);
            if(this.used+(entry.cost||0)<=2*this.limit)break;
          }
          if(this.used+(entry.cost||0)>2*this.limit){
            entry.bitmap?.close();
            entry={error:"Tile memory budget reached. Zoom in and retry."};
          }
        }
        this.cache.set(k,entry);this.used+=entry.cost||0;
        this.trim();this.pump();
        if(this.visible.has(k))this.refresh();
      });
    }
  }
}
