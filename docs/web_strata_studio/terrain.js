// Local elevation plates use native UTM grid distances. No datum change,
// resampling or filling of missing nodes is implicit in making the sheet.
import {openTiff,tiffWindow} from "../web_map_studio/geotiff.js";
import {SurveySource} from "../web_map_studio/survey-bytes.js";
import {Stream,frame,relief,cutFaces} from "./geometry.js";

const maxSide=1025;
const units=new Map([[9001,1],[9002,.3048],[9003,1200/3937]]);

export function registration({width,height,dem,transform,epsg,verticalUnit}){
  if(!dem)throw Error("Select a single-band elevation GeoTIFF. A colour image has no heights.");
  const accepts=(a,b)=>Number.isInteger(epsg)&&epsg>=a&&epsg<=b;
  if(!accepts(32601,32660)&&!accepts(32701,32760)&&!accepts(26901,26919)&&!accepts(6328,6348))
    throw Error("Use a WGS 84, NAD83 or NAD83(2011) UTM grid in metres.");
  const [,dx,a,,b,dy]=transform;
  if(!transform.every(Number.isFinite)||dx<=0||a||b||Math.abs(dx+dy)>1e-7*dx)
    throw Error("Use north-up data with square pixels. The drawing preserves the original grid.");
  const n=Math.min(width,height,maxSide);
  if(n<2)throw Error("The elevation grid needs at least two rows and columns.");
  if(verticalUnit&&!units.has(verticalUnit))throw Error("Unsupported height units. Use metres or feet.");
  return {n,dx,unit:verticalUnit||0};
}

export async function indexTerrain(file,signal){
  if(!(file instanceof Blob))throw Error("Select a local GeoTIFF.");
  const source=new SurveySource(file);
  const meta=await openTiff(await source.open({signal}));
  return {meta,source,...registration(meta)};
}

export async function overview({source,meta},signal){
  const {width,height,levels}=meta;
  const limit=2*1024*1024;
  // Only a small overview is read for framing. Large strip files without
  // an overview get an extent diagram and can still use the pixel controls.
  const level=levels.find(l=>l.width*l.height<=limit);
  if(!level)return null;
  return tiffWindow(source.window({signal}),meta,[0,0,width,height],{factor:level.factor,limit});
}

export async function windowPlate(sheet,{x,y,n,unit,title},signal){
  const {source,meta}=sheet;
  if(![x,y,n].every(Number.isInteger)||x<0||y<0||n<2||n>sheet.n||x+n>meta.width||y+n>meta.height)
    throw Error("Choose a complete square inside the grid.");
  const tile=await tiffWindow(source.window({signal}),meta,[x,y,x+n,y+n],{limit:maxSide**2});
  signal?.throwIfAborted();
  return localPlate(tile,unit,title);
}

export function localPlate(tile,unit,title="Field study"){
  const {width:n,height,transform,epsg,values,vertical}=tile;
  const {dx}=registration({...tile,dem:!!values});
  if(n!==height||n>maxSide||values.length!==n*n)throw Error("Expected a square elevation window.");
  const factor=units.get(tile.verticalUnit||unit);
  if(!factor)throw Error("Choose the units of the elevation samples.");
  const span=(n-1)*dx;
  if(span<.1||span>1e7)throw Error("Select a window spanning 0.1 m to 10,000 km.");
  const origin=[transform[0]+dx*.5,transform[3]-dx*.5];
  let low=Infinity,high=-Infinity,peak=0;
  for(let i=0;i<values.length;i++){
    const h=values[i]*factor;
    if(!Number.isFinite(h)||Math.abs(h)>1e6)
      throw Error("Missing or invalid heights in the selection. Move the square or reduce its size.");
    low=Math.min(low,h);
    if(h>high){peak=i;high=h;}
  }
  const target=Math.max(.01,(high-low)/32);
  const tens=10**Math.floor(Math.log10(target));
  const interval=Number(([1,2,5,10].find(i=>i*tens>=target)*tens).toPrecision(5));
  const zero=Number((Math.floor(low/interval)*interval).toFixed(3));
  const z=Float32Array.from(values,h=>Math.max(0,h*factor-zero)/span);
  const top=Math.max(z[peak],.00001);
  const mesh=relief(z,n);
  const step=Math.max(1,Math.ceil(n/400)),samples=new Stream(Math.ceil(n/step)**2);
  for(let j=0;j<n;j+=step)for(let i=0;i<n;i+=step){
    const k=(j*n+i)*4;
    samples.vertex(mesh.vertices[k],mesh.vertices[k+1],z[k/4],.35+.55*mesh.vertices[k+3]);
  }
  const reference="EPSG "+epsg;
  const datum=vertical?"EPSG "+vertical:"Source heights";
  const name=title.trim().replace(/\s+/g," ").toUpperCase()||"FIELD STUDY";
  if([...name].length>18||new TextEncoder().encode(name).length>96)
    throw Error("Keep the title within 18 characters.");
  return {id:"field",number:"06",title:name,subtitle:reference+"  /  "+datum,source:"Local",local:true,
    details:"Local GeoTIFF. Each node is an original pixel centre. Heights are in metres. The upper sheet in Layers shows "+
      (step===1?"the grid nodes.":"every "+step+"th row and column.")+" Contours and probes use the full selection. Grid distances preserve the source projection.",
    stats:n+" × "+n+" samples · "+Number(dx.toPrecision(6))+" m grid · "+interval+" m contours",
    credit:"LOCAL GEOTIFF   /   "+reference+"   /   "+datum.toUpperCase(),
    origin,span,n,z,interval,zero,high:top,valueLabel:"Elevation",palette:"mint",
    yaw:-.745,pitch:.52,mark:[.5,.5],layers:["Samples","Relief","Isolines"],
    groups:[{role:"foot",type:"lines",vertices:frame(-.135)},cutFaces(z,n),
      {role:"ground",type:"mesh",...mesh},{role:"samples",type:"points",vertices:samples.array()}]};
}
