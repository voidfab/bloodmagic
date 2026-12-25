// Keep each result on the analysis lattice. In the GeoTIFF a pixel
// centre represents one measured node. CSV retains its exact location.
import {gridNodes,sourceFrame} from "./facility-field.js";
import {world} from "../web_map_studio/terrain-analysis.js";
import {withinRing} from "../web_map_studio/survey-area.js";
import {writeTiff} from "../web_map_studio/geotiff-export.js";

export const field={cut:"design_minus_ground_m",slope:"slope_deg",change:"second_minus_ground_m",
  viewshed:"ray_minimum_gap_m",clearance:"floor_gap_minus_limit_m"};
export const inArea=(d,p)=>!d.rings||d.rings.some(r=>withinRing(r,p));
export const locations=({g,scene})=>scene.kernel.locate(gridNodes(g),scene.doc.site);

// The tangent plane is not in general affine in the source CRS. Fit two
// orthogonal predictors (centred column, centred north-to-south row) by
// least squares. Check every residual in pixels, including at the edges.
export function gridTransform({w,h},llh,map){
  const coords=new Float64Array(2*w*h);
  const fail=()=>{throw Error("A GeoTIFF cannot align this window within 0.02 pixels. Save exact grid nodes as CSV or choose a smaller window.");};
  let x=0,y=0,a=0,b=0,c=0,d=0,uu=0,vv=0;
  for(let i=0;i<w*h;i++){
    const xy=map.projected(llh[i*3],llh[i*3+1]);
    if(!xy||!Number.isFinite(xy[0]+xy[1]))fail();
    coords[2*i]=xy[0];coords[2*i+1]=xy[1];
    const u=i%w-(w-1)/2,v=(h-1)/2-Math.floor(i/w);
    const E=xy[0]-coords[0],N=xy[1]-coords[1];
    x+=E;y+=N;a+=u*E;b+=v*E;c+=u*N;d+=v*N;uu+=u*u;vv+=v*v;
  }
  a/=uu;b/=vv;c/=uu;d/=vv;
  // Register the outside upper left corner, half a cell beyond the node.
  x=coords[0]+x/(w*h)-(w*a+h*b)/2;
  y=coords[1]+y/(w*h)-(w*c+h*d)/2;
  const det=a*d-b*c;
  if(!det)fail();
  let residual=0;
  for(let i=0;i<w*h;i++){
    const u=i%w+.5,v=h-.5-Math.floor(i/w);
    const dx=coords[2*i]-(x+a*u+b*v),dy=coords[2*i+1]-(y+c*u+d*v);
    residual=Math.max(residual,Math.hypot(d*dx-b*dy,a*dy-c*dx)/Math.abs(det));
  }
  if(!(residual<=.02))fail();
  return {transform:[x,a,b,y,c,d],residual};
}

export function fieldGrid(ui,wasm){
  const {s,g,data}=ui,{w,h,reference:r}=g;
  const map=sourceFrame(wasm,r.horizontal,r.epoch,false);
  const {transform,residual}=gridTransform(g,locations(ui),map);
  const values=new Float32Array(w*h).fill(NaN);
  for(let i=0;i<values.length;i++){
    if(Number.isFinite(data.values[i])&&inArea(data,world(g,i))){
      values[(h-1-Math.floor(i/w))*w+i%w]=data.values[i];
    }
  }
  const measurement={name:field[s.tool],unit:s.tool==="slope"?"degree":"m"};
  const credit="Node samples | Max registration residual "+residual.toPrecision(4)+" px"+
    (r.epoch?" | Coordinate epoch "+r.epoch:"")+(g.sample?" | USGS 3DEP base":"")+
    (s.tool==="change"&&s.compare==="study"?" | Modeled proposal":"");
  return writeTiff({width:w,height:h,epsg:r.horizontal,transform,values,measurement,credit});
}
