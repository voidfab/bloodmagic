// Source grids retain the survey's horizontal registration. Site Z uses
// an explicit elevation of project zero, in the survey's own height datum.
import {projection,geographic,mercator,heightAt} from "../web_map_studio/survey.js";
import {mapGrid,nadZone} from "../web_map_studio/reference.js";

export function sourceFrame(wasm,code,epoch,assume){
  if(code===4326)return {projected:(lon,lat)=>[lon,lat],geographic:(lon,lat)=>[lon,lat]};
  if(code===3857)return {projected:mercator,geographic};
  const epsg=nadZone(code,assume)??code;
  const map=mapGrid(projection(wasm),epsg,epoch);
  if(!map||map.approximate)throw Error("Choose WGS 84 UTM, geographic, Web Mercator, or a documented NAD83(2011) UTM zone and epoch.");
  return map;
}

export function rasterPixel(raster){
  const [a,b,c,d,e,f]=raster.transform;
  const k=b*f-c*e;
  if(!Number.isFinite(k)||!k)throw Error("Invalid survey raster registration.");
  return (x,y)=>[((x-a)*f-(y-d)*c)/k,((y-d)*b-(x-a)*e)/k];
}

export function footprint(bounds){
  const [x,y,u,v]=bounds.b,span=Math.max(u-x,v-y,20);
  const cell=Math.max(.125,Math.ceil(span*2.6)/160);
  if(cell>60)throw Error("Crop the model to a site less than 3.6 km across.");
  const cx=(x+u)/2,cy=(y+v)/2;
  return {x:cx-80*cell,y:cy-64*cell,w:161,h:129,cell};
}
export function gridNodes(grid){
  const {x,y,w,h,cell}=grid,nodes=new Float64Array(w*h*3);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=(j*w+i)*3;
    nodes[k]=x+cell*i;nodes[k+1]=y+cell*j;
  }
  return nodes;
}
export function registeredRaster({kernel,site,wasm,grid,source,zero,epoch,assume,texture=false,allowEmpty=false}){
  if(!Number.isFinite(zero))throw Error("Enter the elevation of project zero in survey metres.");
  const llh=kernel.locate(gridNodes(grid),site);
  const map=sourceFrame(wasm,source.epsg,epoch,assume),pixel=rasterPixel(source);
  const scale=({9001:1,9002:.3048,9003:1200/3937})[source.verticalUnit??9001];
  if(!scale&&source.values)throw Error("Use an elevation grid with metre or foot height units.");
  const {w,h}=grid,heights=new Float32Array(w*h).fill(NaN),color=new Uint8Array(w*h*4);
  const uvMap=texture&&!source.values?new Float32Array(w*h*2).fill(-1):null;
  let valid=0;
  for(let j=0;j<w*h;j++){
    const uv=map.projected(llh[3*j],llh[3*j+1]);
    if(!uv)continue;
    const [x,y]=pixel(...uv);
    if(uvMap){uvMap[2*j]=x/source.width;uvMap[2*j+1]=y/source.height;}
    if(!(x>=0&&x<source.width&&y>=0&&y<source.height))continue;
    if(source.values){
      // Do not bridge holes by redistributing a missing neighbour's
      // weight. Volumes and line of sight use these registered nodes.
      const value=heightAt(source.values,x,y,source.width,source.height,true);
      if(value===null||Math.abs(value*scale-zero)>20000)continue;
      heights[j]=value*scale-zero;
    }else{
      const k=4*(Math.floor(y)*source.width+Math.floor(x));
      if(!source.rgba[k+3])continue;
      color.set(source.rgba.subarray(k,k+4),4*j);
    }
    valid++;
  }
  if(!valid&&!allowEmpty)throw Error("This raster does not cover the site. Check the CRS and site location.");
  if(uvMap)return {color,valid,photo:{map:uvMap,width:source.width,height:source.height,rgba:source.rgba}};
  if(!source.values)return {color,valid};
  const [,u,v,,a,b]=source.transform;
  const reference={epsg:source.epsg,horizontal:nadZone(source.epsg,assume)??source.epsg,
    epoch:epoch??null,vertical:source.vertical??null,unit:source.verticalUnit??null,
    pitch:[Math.hypot(u,a),Math.hypot(v,b)],pitchUnit:source.epsg===4326?"°":"m",
    overview:source.factor??1};
  return {heights,valid,reference};
}

export async function registeredCloud({kernel,site,wasm,grid,cloud,zero,epoch,assume,epsg,signal,allowEmpty=false}){
  if(!Number.isFinite(zero))throw Error("Enter project zero in the point cloud's vertical datum.");
  const map=sourceFrame(wasm,cloud.epsg||epsg,epoch,assume);
  const {x,y,w,h,cell}=grid;
  const right=x+(w-1)*cell,top=y+(h-1)*cell;
  const llh=new Float64Array(3*8192),xyz=new Float64Array(cloud.count*3);
  const ids=new Uint32Array(cloud.count),src=new Uint32Array(8192);
  let used=0;
  for(let start=0;start<cloud.count;start+=8192){
    signal?.throwIfAborted();
    let n=0;
    for(let i=start;i<Math.min(start+8192,cloud.count);i++){
      const k=i*4,pt=map.geographic(cloud.points[k],cloud.points[k+1]);
      if(!pt)continue;
      const z=cloud.points[k+2]-zero;
      if(!Number.isFinite(z)||Math.abs(z)>20000)continue;
      src[n]=i;
      llh.set([pt[0],pt[1],(site.height??0)+z],3*n++);
    }
    const local=kernel.locate(llh.subarray(0,3*n),site,true);
    for(let j=0;j<n;j++){
      const a=local[j*3],b=local[j*3+1];
      if(a<x||a>right||b<y||b>top)continue;
      xyz.set([a,b,cloud.points[4*src[j]+2]-zero],3*used);
      ids[used++]=src[j];
    }
    if(start+8192<cloud.count)await new Promise(r=>setTimeout(r,0));
  }
  if(!used&&!allowEmpty)throw Error("No retained returns overlap this site. Check the projection and site placement.");
  return {xyz:xyz.subarray(0,used*3),ids:ids.subarray(0,used),source:cloud};
}

export function heightOn(grid,x,y){
  const {w,h,heights,cell}=grid;
  if(!heights)return null;
  const u=(x-grid.x)/cell,v=(y-grid.y)/cell;
  if(u<0||u>w-1||v<0||v>h-1)return null;
  return heightAt(heights,u+.5,v+.5,w,h);
}
