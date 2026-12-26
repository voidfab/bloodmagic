// Fit an elevation window to the current recording. Project the supplied
// longitude and latitude in the native datum of the UTM grid. This operation
// does not shift a point between geodetic reference frames or epochs.
import {openTiff,tiffWindow} from "../web_map_studio/geotiff.js";
import {projection} from "../web_map_studio/survey.js";
import {clamp} from "./drawing.js";

const units=new Map([[9001,1],[9002,.3048],[9003,1200/3937]]);

async function coordinates(){
  const response=await fetch(new URL("../web_map_studio/map_atlas_studio.wasm",import.meta.url));
  if(!response.ok)throw Error("Could not open the survey projection module.");
  const {instance}=await WebAssembly.instantiate(await response.arrayBuffer());
  return projection(instance.exports);
}

export async function openTerrain(file,position,project){
  if(!position)throw Error("First open a recording with station coordinates. Then choose a terrain GeoTIFF.");
  const meta=await openTiff(file,{bandInfo:true});
  const {epsg,width,height,transform,dem,vertical,verticalUnit}=meta;
  const [e,dx,rot,n,skew,dy]=transform;
  if(!dem||!transform.every(Number.isFinite)||dx<.001||dx>10000||rot!==0||skew!==0||
      Math.abs(dx+dy)>.00000001*dx||Math.min(width,height)<32)
    throw Error("Choose a north-up, single-band elevation GeoTIFF with square cells, at least 32 × 32.");
  const unit=units.get(verticalUnit);
  if(!unit)throw Error("Declare elevation units in the GeoTIFF as metres, feet or US survey feet.");
  // Original NAD83 and NAD83(2011) north zones share the GRS 80 projection
  // parameters. Keep the original EPSG code in the report.
  const zone=epsg>=26901&&epsg<=26919?6329+epsg-26900:epsg;
  const proj=project??await coordinates();
  const xy=proj.utm(position.lon,position.lat,zone);
  if(!xy||!zone)throw Error("Choose a WGS 84 or NAD83 UTM elevation grid covering the station.");
  const cx=(xy[0]-e)/dx,cy=(xy[1]-n)/dy;
  if(!(cx>=0&&cx<width&&cy>=0&&cy<height))
    throw Error("This surface does not cover the station. Check the coordinates and the UTM zone.");
  const size=Math.min(512,width,height),factor=clamp(Math.floor(Math.min(width,height)/size),1,4);
  const side=size*factor;
  const x=clamp(Math.floor(cx)-Math.floor(side/2),0,width-side);
  const y=clamp(Math.floor(cy)-Math.floor(side/2),0,height-side);
  const {values}=await tiffWindow(file,meta,[x,y,x+side,y+side],{limit:2048*2048});
  const z=new Float32Array(size*size);
  let hits=0;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    let sum=0;
    for(let v=0;v<factor;v++){
      const start=(j*factor+v)*side+i*factor;
      for(let u=0;u<factor;u++)sum+=values[start+u];
    }
    const h=sum*unit/(factor*factor);
    if(!Number.isNaN(h)&&(!Number.isFinite(h)||Math.abs(h)>100000))
      throw Error("Check the height values and the missing value tag in this GeoTIFF.");
    if(Number.isFinite(h))hits++;
    z[j*size+i]=h;
  }
  if(!hits)throw Error("No complete elevation cells cover this station window.");
  return {z,size,epsg,vertical:vertical??null,step:dx*factor,left:e+x*dx,top:n+y*dy,
    cx:(cx-x)/factor,cy:(cy-y)/factor,local:true,source:"Local GeoTIFF",label:"LOCAL DEM"};
}
