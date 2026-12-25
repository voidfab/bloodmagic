import {readTiff} from "../web_map_studio/geotiff.js";
import {readCloud} from "../web_map_studio/lidar.js";
import {Stream,relief,frame,cutFaces} from "./geometry.js";

async function asset(name,signal){
  const req=await fetch(new URL("../web_map_studio/"+name,import.meta.url),{signal});
  if(!req.ok)throw Error("Could not load the USGS rim sample. Retry when connected.");
  return req.blob();
}

// Match Map Atlas's sample interpretation of the generic UTM grid. There
// is no datum inference for user files. Both example heights are NAVD88.
export async function crater(kernel,signal){
  const [dem,las,module]=await Promise.all([
    asset("data/rim-elevation.tif",signal).then(readTiff),
    asset("data/rim.las.gz",signal),
    asset("map_atlas_studio.wasm",signal).then(b=>b.arrayBuffer()).then(b=>WebAssembly.instantiate(b,{}))
  ]);
  signal?.throwIfAborted();
  const cloud=await readCloud(module.instance.exports,las,signal);
  return rimPlate(dem,cloud);
}

export function rimPlate(dem,cloud){
  const {width,height,transform:[west,dx,a,north,b,dy]}=dem;
  if(width!==1200||height!==1200||dx!==1||dy!==-1||a!==0||b!==0||
    dem.epsg!==26910||cloud.epsg!==6339||cloud.vertical!==5703||dem.vertical!==5703)
    throw Error("Unrecognized survey registration.");
  // Use node coordinates at pixel centres and include the border around
  // the LAS tile. All model heights are relative to one horizontal plane.
  const origin=[west+99.5,north-99.5],span=1002,n=span+1,zero=2180;
  const z=new Float32Array(n*n);
  let high=0;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const h=dem.values[(99+j)*width+99+i];
    if(!Number.isFinite(h)||h<zero||h>3000)throw Error("Unexpected elevation on crater sheet.");
    z[j*n+i]=(h-zero)/span;
    high=Math.max(high,z[j*n+i]);
  }
  const points=new Stream(cloud.count),p=cloud.points;
  for(let i=0;i<p.length;i+=4){
    const x=(p[i]-origin[0])/span-.5,y=(origin[1]-p[i+1])/span-.5;
    if(Math.abs(x)>.5||Math.abs(y)>.5)throw Error("Unexpected return outside the crater sheet.");
    points.vertex(x,y,(p[i+2]-zero)/span,.30+.8*Math.sqrt(Math.min(1,(p[i+3]&65535)/cloud.top)));
  }
  return {id:"rim",title:"St. Helens",subtitle:"Crater rim  /  NAVD88",source:"USGS 3DEP",number:"04",
    details:"USGS 3DEP · WA_FEMAHQ_2018_D18. The grid uses the Map Atlas sample interpretation, NAD83(2011) at epoch 2010, UTM zone 10N. Heights are metres NAVD88. The profile reads the 1 m elevation model. LAS points are colored by return intensity. Drop lines are drawing guides.",
    stats:cloud.count.toLocaleString("en-US")+" returns · 1 m DEM · 10 m contours",
    n,z,zero,origin,span,high,interval:10,mark:[.64,.313],palette:"gold",
    yaw:-2.09,pitch:.48,layers:["Returns","DEM","Isolines"],valueLabel:"NAVD88",
    groups:[
      {role:"foot",type:"lines",vertices:frame(-.135)},
      cutFaces(z,n),
      {role:"ground",type:"mesh",...relief(z,n)},
      {role:"returns",type:"points",vertices:points.array()}
    ]};
}
