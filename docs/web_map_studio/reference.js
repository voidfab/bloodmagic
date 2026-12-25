import {projection} from "./survey.js";

// Geographic 3D codes only. The WGS 84 ensemble cannot select a physical
// realization for field observations. All geographic tuples are lon, lat.
export const frames=new Map([
  [6319,"NAD83(2011)"],[7912,"ITRF2014"],[9989,"ITRF2020"],
  [9754,"WGS 84 (G2139)"],[10605,"WGS 84 (G2296)"]
]);
export const modelNames={geoid12b:"GEOID12B",geoid18:"GEOID18"};
export const monuments=[
  // Washington FEMA 3DEP 2018 report, table 4. Ellipsoid heights and
  // NAD83(2011) coordinates at epoch 2010.00, converted from DMS.
  [-121.99344123055556,46.18432341388888,990.792],
  [-122.23017705277778,46.277314677777774,1180.886],
  [-122.33446011666666,46.141585030555554,650.156],
  [-121.68514715555555,46.36086518611111,1248.636]
].map(([lon,lat,h],i)=>({
  name:"FEMAWA_0"+(i+1),frame:6319,epoch:2010,lon,lat,h,kind:"ellipsoid",model:"geoid12b"
}));

// Zero-based index 55944 in the bundled LAS excerpt (LiDAR 55945 in the UI).
export const rimReturn={
  name:"Crater rim",frame:6319,epoch:2010,lon:-122.19006898298223,lat:46.190230312507516,
  h:2498.79,kind:"navd88",model:"geoid12b"
};

// Synchronous, bounded exchanges with the same arithmetic as the native
// survey CLI. The Wasm scratch space is shared with LAS and terrain passes.
export function frameTransform(wasm,lon,lat,h,epoch,source,target) {
  if(!frames.has(source)||!frames.has(target)||![lon,lat,h,epoch].every(Number.isFinite))return null;
  if(!wasm.survey_frame(lon,lat,h,epoch,source,target))return null;
  const v=new Float64Array(wasm.memory.buffer,wasm.survey_output(),8);
  return {frame:target,epoch,lon:v[0],lat:v[1],h:v[2],ecef:[v[3],v[4],v[5]],east:v[6],north:v[7]};
}

export class GeoidModel {
  constructor(wasm,buffer,id,local=false) {
    if(!Object.hasOwn(modelNames,id))throw new Error("Select the matching NOAA geoid model.");
    const bytes=new Uint8Array(buffer);
    if(bytes.length<60 || bytes.length>96*1024*1024)throw new Error("Use a binary NGS grid up to 96 MiB.");
    this.id=id;this.local=local;
    const input=wasm.survey_input();
    const prefix=new Uint8Array(wasm.memory.buffer,input,60);
    const v=new Float64Array(wasm.memory.buffer,wasm.survey_output(),9);
    const head=bytes.subarray(0,44);
    prefix.set(head);
    if(!wasm.survey_geoid(input,44,bytes.length,0,0))throw new Error("The NGS grid header or file size is invalid.");
    const [west,south,dx,dy,w,h]=v;
    const east=west+dx*(w-1),north=south+dy*(h-1);
    if(west< -130.000001 || south<23.999999 || east> -59.999999 || north>58.000001)
      throw new Error("Use a CONUS grid for NAVD88.");
    this.bounds=[west,south,east,north];
    this.shape=[w,h];
    this.sample=(lon,lat)=>{
      if(!Number.isFinite(lon) || !Number.isFinite(lat))return null;
      prefix.set(head);
      if(wasm.survey_geoid(input,44,bytes.length,lon,lat)!==2)return null;
      const southOffset=v[6],northOffset=v[7];
      prefix.set(bytes.subarray(southOffset,southOffset+8),44);
      prefix.set(bytes.subarray(northOffset,northOffset+8),52);
      return wasm.survey_geoid(input,60,bytes.length,lon,lat)===3?v[8]:null;
    };
  }

  static async bundled(wasm,id) {
    if(!Object.hasOwn(modelNames,id))throw new Error("Unknown model.");
    const response=await fetch(new URL("data/"+id+".bin",import.meta.url));
    if(!response.ok)throw new Error("Could not load "+modelNames[id]+".");
    return new GeoidModel(wasm,await response.arrayBuffer(),id);
  }
}

export function heightPair(models,nad) {
  if(nad?.frame!==6319 || nad.epoch!==2010)return null;
  const values={};
  for(const id of Object.keys(modelNames)){
    const model=models[id],n=model?.sample(nad.lon,nad.lat);
    if(!Number.isFinite(n))continue;
    values[id]={n,H:nad.h-n,local:model.local};
  }
  return values;
}

export function solve(wasm,models,measurement,target) {
  const {lon,lat,h,epoch,frame,kind,model}=measurement;
  if(!frames.has(frame)||!frames.has(target))throw new Error("Choose two explicit 3D reference frames.");
  if(![lon,lat,h,epoch].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lon)>180)
    throw new Error("Enter valid coordinates, epoch and height.");
  if(!["ellipsoid","navd88"].includes(kind))throw new Error("Choose an input height reference.");
  let ellipsoid=h;
  if(kind==="navd88"){
    if(frame!==6319 || epoch!==2010)throw new Error("NAVD88 input requires NAD83(2011) at epoch 2010.00.");
    if(!Object.hasOwn(modelNames,model))throw new Error("Choose the source geoid model.");
    const n=models[model]?.sample(lon,lat);
    if(!Number.isFinite(n))throw new Error("No coverage in this geoid grid. Load a matching CONUS grid.");
    ellipsoid+=n;
  }
  const run=code=>frameTransform(wasm,lon,lat,ellipsoid,epoch,frame,code);
  const out=run(target);
  if(!out)throw new Error("No transform. Check the coordinate epoch and the frame's area of use.");
  const nad=target===6319?out:run(6319);
  const modelsAt=heightPair(models,nad);
  const other=run(frame);
  const map=target===9754?out:run(9754);
  const input={...measurement,ellipsoid};
  const results={input,out,map,nad,heights:modelsAt};
  results.horizontal=Math.hypot(out.north,out.east);
  results.delta=out.h-ellipsoid;
  results.difference=modelsAt?.geoid18 && modelsAt.geoid12b?modelsAt.geoid18.H-modelsAt.geoid12b.H:null;
  const back=frameTransform(wasm,out.lon,out.lat,out.h,epoch,target,frame);
  results.closure=back && other?Math.hypot(...other.ecef.map((x,i)=>x-back.ecef[i])):null;
  return results;
}

export const isNadGrid=epsg=>Number.isInteger(epsg)&&epsg>=6328&&epsg<=6348;
export function fromGrid(wasm,easting,northing,epsg){
  if(!isNadGrid(epsg) || !Number.isFinite(easting) || !Number.isFinite(northing))return null;
  return projection(wasm).lonlat(easting,northing,epsg);
}

export function sourceGrid(wasm,lon,lat) {
  if(lat<0 || lat>84 || Math.abs(lon)>180 || !Number.isFinite(lon) || !Number.isFinite(lat))return null;
  const zone=Math.min(60,Math.floor((lon+180)/6)+1);
  const epsg=zone<=19?6329+zone:zone>=59?6269+zone:null;
  return epsg?projection(wasm).utm(lon,lat,epsg):null;
}

// A generic NAD83 zone is only assigned the 2011 realization when the
// survey documentation or the person loading the file explicitly says so.
export function nadZone(code,assume2011=false){
  if(isNadGrid(code))return code;
  if(assume2011 && Number.isInteger(code) && code>=26901 && code<=26919)return 6329+code-26900;
  return null;
}

// Horizontal registration for map layers. A planar raster has no single
// ellipsoid height. Use zero metres for the display conversion both ways.
// Transform actual 3D returns with solve(), including their stated heights.
export function mapGrid(proj,epsg,epoch){
  const nad=isNadGrid(epsg);
  if(!nad && !(epsg>=32601 && epsg<=32660) && !(epsg>=32701 && epsg<=32760))return null;
  const registered=nad && Number.isFinite(epoch) && epoch>=1 && epoch<10000;
  const change=(ll,from,to)=>{
    if(!ll || !registered)return ll;
    const r=frameTransform(proj.wasm,ll[0],ll[1],0,epoch,from,to);
    return r?[r.lon,r.lat]:null;
  };
  return {
    approximate:nad&&!registered,
    geographic:(east,north)=>change(proj.lonlat(east,north,epsg),6319,9754),
    projected:(lon,lat)=>{
      const p=change([lon,lat],9754,6319);
      return p?proj.utm(...p,epsg)?.slice(0,2):null;
    }
  };
}

export const nadZoneNumber=epsg=>epsg<6330?epsg-6269:epsg-6329;

// Use the registered project grid for all grid labels and ground picks.
// Geographic display coordinates remain WGS 84 (G2139).
export function displayGrid(proj,registration){
  if(!registration)return proj;
  const {epsg,epoch}=registration,grid=mapGrid(proj,epsg,epoch);
  return {
    lonlat:grid.geographic,
    utm:(lon,lat)=>{
      const xy=grid.projected(lon,lat);
      return xy?[...xy,epsg]:null;
    }
  };
}
