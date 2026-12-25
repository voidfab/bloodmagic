// The viewport is specified in project metres. Index lookups and exported
// crops use each source's own coordinate system and native pixel edges.
import {SurveySource,check} from "../web_map_studio/survey-bytes.js";
import {openCopc,pointWindow} from "../web_map_studio/copc.js";
import {openTiff,tiffWindow} from "../web_map_studio/geotiff.js";
import {readCloud} from "../web_map_studio/lidar.js";
import {writeTiff} from "../web_map_studio/geotiff-export.js";
import {rasterPixel,registeredRaster,registeredCloud,sourceFrame} from "./facility-field.js";

export const windowKinds=["terrain","imagery","points"];
const samples=["rim-dem.cog.tif","rim-aerial.cog.tif","rim.copc.laz"];
export const sampleIndex=()=>samples.map(name=>new URL("./samples/"+name,import.meta.url).href);

export function windowGrid({x,y,width}){
  check([x,y,width].every(Number.isFinite)&&width>=4&&width<=9600,"Choose a width between 4 and 9,600 m.");
  return {x:x-width*.5,y:y-width*.4,w:161,h:129,cell:width/160};
}
export function centerOf(grid){
  const width=(grid.w-1)*grid.cell;
  return {x:grid.x+width*.5,y:grid.y+(grid.h-1)*grid.cell*.5,width};
}

export async function openLayer(input,{wasm,spec,signal,progress}){
  const file=new SurveySource(input,{sample:spec.sample});
  const io=await file.open({signal,progress});
  const first=await io.read(0,4);
  const cloud=String.fromCharCode(...first)==="LASF";
  const meta=cloud?await openCopc(io,wasm):await openTiff(io);
  const kind=cloud?"points":meta.dem?"terrain":"imagery";
  const code=meta.epsg||spec.epsg;
  check(code,"Supply a horizontal EPSG code for this point cloud.");
  const frame=sourceFrame(wasm,code,spec.epoch,spec.assume);
  return {file,meta,code,frame,kind,initial:io.stats(),pixel:cloud?null:rasterPixel(meta)};
}

export async function openLayers(inputs,options){
  check(inputs.length>=1&&inputs.length<=3,"Open up to one elevation grid, one orthophoto and one COPC file.");
  check(Number.isFinite(options.spec.zero),"Supply the site elevation at project zero.");
  const layers={};
  // Up to three independent indexes. Validate duplicates in input order.
  const opened=await Promise.all(inputs.map(input=>openLayer(input,options)));
  for(const layer of opened){
    check(!layers[layer.kind],"Choose one source per layer.");
    layers[layer.kind]=layer;
  }
  const dem=layers.terrain?.meta,cloud=layers.points?.meta;
  if(dem?.vertical&&cloud?.vertical)check(dem.vertical===cloud.vertical,
    "Terrain and LiDAR declare different height datums.");
  return layers;
}

// Densify all four edges before projecting. This matters for rotated sheets,
// geographic rasters and frames whose meridians converge across the window.
export function nativeBounds(layer,{grid,kernel,site}){
  const xyz=[];
  const {x,y,w,h,cell}=grid;
  const a=x+(w-1)*cell,b=y+(h-1)*cell;
  for(let i=0;i<=16;i++){
    const u=x+(a-x)*i/16,v=y+(b-y)*i/16;
    xyz.push(u,y,0,u,b,0,x,v,0,a,v,0);
  }
  const geo=kernel.locate(Float64Array.from(xyz),site);
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(let k=0;k<geo.length;k+=3){
    const xy=layer.frame.projected(geo[k],geo[k+1]);
    check(xy,"The window extends outside the reference frame.");
    const [i,j]=layer.pixel?layer.pixel(...xy):xy;
    left=Math.min(left,i);right=Math.max(right,i);top=Math.min(top,j);bottom=Math.max(bottom,j);
  }
  check([left,top,right,bottom].every(Number.isFinite),"Invalid window reference.");
  return [left,top,right,bottom];
}

function imageRequest(meta,[x,y,a,b],preview){
  const w=a-x,h=b-y;
  if(x>=meta.width||y>=meta.height||a<=0||b<=0)return null;
  const target=preview?100:meta.dem?1024:2048;
  const wanted=Math.max(w,h)/target;
  const level=meta.levels.find(l=>l.factor>=wanted)??meta.levels.at(-1);
  const f=level.factor;
  // Ensure elevation interpolation and texture filtering have neighbours.
  const rect=[x-f,y-f,a+f,b+f];
  const pixels=(Math.min(meta.width,rect[2])-Math.max(0,rect[0]))*
    (Math.min(meta.height,rect[3])-Math.max(0,rect[1]))/f**2;
  check(pixels<=4194304&&Math.max(w,h)/f<=4090,
    "No suitable overview for this area. Zoom in or use a tiled file with overviews.");
  return {rect,factor:f};
}

export async function readWindow(layers,options){
  const {pose,preview=false,signal,spec,site,wasm,kernel,progress=()=>{},decoder}=options;
  const grid=windowGrid(pose);
  const params={grid,...spec,wasm,kernel,site,signal};
  grid.zero=spec.zero;grid.peak=1;grid.sample=!!spec.sample;
  const output={},stats={};
  // Each layer has an independent range cache. Overlap network waits,
  // keeping projection calls synchronous on the shared Blood instance.
  await Promise.all(windowKinds.map(async kind=>{
    const layer=layers[kind];
    if(!layer)return;
    signal?.throwIfAborted();
    const {file,meta}=layer;
    const io=file.window({signal,limit:48*1024*1024});
    const bounds=nativeBounds(layer,params);
    const work=(done,count)=>progress(kind,done,count,io.stats());
    work(0,0);
    if(kind==="points"){
      // Back-project individual returns into the site after selecting nodes
      // with the enclosing source rectangle. A small margin covers local
      // frame curvature at the boundary and floating point quantization.
      const margin=Math.max(layer.code===4326?2e-7:.02,1.5*Math.max(...meta.scale.slice(0,2)));
      const rect=bounds.map((v,i)=>v+(i<2?-margin:margin));
      const info=await pointWindow(io,meta,rect,{decoder,cap:spec.cap,
        depth:preview?Math.min(3,Math.max(0,Math.floor(Math.log2(meta.spacing*18/pose.width)))):30,
        excludeNoise:spec.clean,progress:work});
      const {file:las,...counts}=info;
      stats[kind]={...io.stats(),...counts};
      if(!las)return;
      const cloud=await readCloud(wasm,las,signal);
      const exact=await registeredCloud({...params,cloud,epsg:layer.code,allowEmpty:true});
      if(!exact.ids.length)return;
      grid.cloud=exact;output.points=las;
      stats[kind].visible=exact.ids.length;
    }else{
      const query=imageRequest(meta,bounds,preview);
      if(!query){stats[kind]={...io.stats(),blocks:0};return;}
      const source=await tiffWindow(io,meta,query.rect,{factor:query.factor,limit:4194304,progress:work});
      const result=registeredRaster({...params,source,texture:true,allowEmpty:true});
      const {factor,blocks,width,height}=source;
      stats[kind]={...io.stats(),factor,blocks,width,height,valid:result.valid};
      if(!result.valid)return;
      output[kind]=source;
      if(kind==="terrain"){
        grid.heights=result.heights;grid.valid=result.valid;grid.vertical=source.vertical;
        for(const z of grid.heights)if(Number.isFinite(z))grid.peak=Math.max(grid.peak,Math.abs(z));
      }else{
        grid.color=result.color;grid.photo=result.photo;
      }
    }
  }));
  signal?.throwIfAborted();
  return {grid,stats,output,pose,preview,available:Object.keys(output).length};
}

export function offlineLayer(result,kind){
  const src=result.output[kind];
  check(src&&!result.preview,"Wait for the full window to finish loading.");
  if(kind==="points")return src;
  const unit=({9001:1,9002:.3048,9003:1200/3937})[src.verticalUnit??9001];
  if(src.values)check(unit,"Unknown elevation unit.");
  const values=src.values&&unit!==1?src.values.map(z=>z*unit):src.values;
  return writeTiff({...src,values,credit:"BloodMagic survey window | "+src.factor+"x overview"});
}
