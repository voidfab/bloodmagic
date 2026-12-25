// Local, north-up metric grid. Map coordinates here refer to pixel corners.
// The lower-left corner of the generated area is local (0,0), not WGS 84.
import {clamp} from "./cartography.js";
export const bands=[
  ["Elevation","Rock and ice"],
  ["Slope","Hillshade","Surface normals","Aspect"],
  ["Visible","Colour infrared","NDVI","Thermal IR","Radar SAR","Shortwave IR"]
];
const topo=[
  [-4000,6,17,29],[-2000,10,35,52],[-800,17,54,77],[-300,25,81,98],[-90,39,115,131],[-10,88,158,158],
  [0,185,190,150],[48,128,158,118],[310,77,123,94],[630,96,128,96],[940,154,149,109],
  [1370,190,154,107],[1900,167,111,78],[2550,176,153,136],[3060,223,216,197],[3700,253,254,251]
];
const stone=[[-3800,10,18,24],[-1400,27,49,60],[-30,100,150,164],[0,196,185,165],[150,104,107,99],[1000,140,138,122],[2100,195,173,146],[2900,235,230,219],[3400,255,255,255]];
const slopes=[[0,21,47,56],[12,45,115,125],[24,140,178,146],[35,215,177,109],[50,213,105,59],[70,157,56,51],[90,85,28,40]];
const thermal=[[0,23,22,49],[.34,58,66,105],[.56,140,72,98],[.7,213,94,60],[.82,238,172,93],[1,255,247,221]];
const plants=[[-1,8,21,39],[-.4,24,54,72],[0,123,95,70],[.16,197,161,101],[.36,142,157,89],[.56,61,136,83],[.9,9,66,52]];
const directions=[[0,73,164,207],[90,88,190,136],[180,232,163,70],[270,192,88,120],[360,73,164,207]];

export function ramp(stops){
  const low=stops[0][0],high=stops.at(-1)[0],scale=4095/(high-low),rgb=new Uint8ClampedArray(4096*3);
  let j=1;
  for(let i=0;i<4096;i++){
    const v=low+i/scale;
    while(j+1<stops.length&&v>stops[j][0])j++;
    const a=stops[j-1],b=stops[j],t=(v-a[0])/(b[0]-a[0]);
    for(let k=0;k<3;k++)rgb[i*3+k]=a[k+1]+(b[k+1]-a[k+1])*t;
  }
  return {rgb,index:v=>3*clamp(Math.round((v-low)*scale),0,4095)};
}

export function gridData(wasm,seed,w=1024,h=704,cell=40){
  const n=wasm.coast(seed,w,h,cell);
  if(n!==w*h||!n)throw Error("Invalid island dimensions.");
  const ptr=wasm.island_ptr(),buffer=wasm.memory.buffer;
  const z=new Float32Array(buffer,ptr,n).slice(),visible=new Uint8Array(buffer,ptr+4*n,4*n).slice();
  const extra=new Uint8Array(buffer,ptr+8*n,4*n).slice();
  const east=new Float32Array(n),north=new Float32Array(n);
  let min=Infinity,max=-Infinity,peak=0;
  for(let i=0;i<n;i++){
    const x=i%w,l=x?i-1:i,r=x<w-1?i+1:i;
    const t=i<w?0:-w,b=i>=n-w?0:w;
    east[i]=(z[r+t]+z[r]*2+z[r+b]-z[l+t]-z[l]*2-z[l+b])/(cell*4*(r-l));
    north[i]=(z[l+t]+z[i+t]*2+z[r+t]-z[l+b]-z[i+b]*2-z[r+b])/(cell*4*((b-t)/w));
    if(z[i]>max){max=z[i];peak=i;}
    if(z[i]<min)min=z[i];
  }
  return {w,h,cell,seed,z,visible,extra,east,north,peak,min,max};
}

export function sampleAt(grid,x,y){
  const {w,h,cell,z,east,north,visible,extra}=grid;
  if(!(x>=0&&x<w&&y>=0&&y<h))return null;
  const i=Math.floor(x)+Math.floor(y)*w,j=i*4;
  const red=visible[j],nir=visible[j+3];
  return {x:Math.floor(x)+.5,y:Math.floor(y)+.5,z:z[i],
    e:(Math.floor(x)+.5)*cell,n:(h-Math.floor(y)-.5)*cell,
    slope:Math.atan(Math.hypot(east[i],north[i]))*180/Math.PI,
    aspect:(Math.atan2(-east[i],-north[i])*180/Math.PI+360)%360,
    ndvi:red+nir?(nir-red)/(nir+red):null,ir:extra[j+1]*85/255-40,radar:extra[j+2]/255};
}

export function raster(grid,{mode,band,azimuth,elevation,sea}){
  const {w,h,z,east,north,visible,extra}=grid;
  const code=mode*10+band;
  const stops=({0:topo,1:stone,10:slopes,13:directions,22:plants,23:thermal})[code];
  const palette=stops?ramp(stops):null;
  const data=new Uint8ClampedArray(4*w*h);
  const a=azimuth*Math.PI/180,b=elevation*Math.PI/180;
  const sx=Math.sin(a)*Math.cos(b),sy=Math.cos(a)*Math.cos(b),sz=Math.sin(b);
  let land=0;
  for(let i=0;i<z.length;i++){
    const j=i*4,x=-east[i],y=-north[i],v=z[i]-sea;
    if(v>=0)land++;
    const norm=1/Math.sqrt(1+x*x+y*y);
    const light=clamp((sx*x+sy*y+sz)*norm,0,1);
    let k=1,t=v;
    if(palette){
      if(code<10)k=v>=0?.43+.78*light:.79+.27*light;
      if(code===10){t=Math.atan(Math.sqrt(x*x+y*y))*180/Math.PI;k=.68+.42*light;}
      if(code===13){t=(Math.atan2(x,y)*180/Math.PI+360)%360;k=.62+.48*light;}
      if(code===22)t=(visible[j+3]-visible[j])/Math.max(1,visible[j+3]+visible[j]);
      if(code===23)t=extra[j+1]/255;
      const at=palette.index(t);
      data[j]=palette.rgb[at]*k;data[j+1]=palette.rgb[at+1]*k;data[j+2]=palette.rgb[at+2]*k;
    }else if(code===11||code===24){
      const lum=code===11?24+219*light:255*extra[j+2]/255;
      data[j]=lum*.95;data[j+1]=lum;data[j+2]=lum*1.04;
    }else if(code===12){
      data[j]=127.5*(norm*x+1);data[j+1]=127.5*(norm*y+1);data[j+2]=127.5*(norm+1);
    }else{
      data[j]=1.2*(code===25?extra[j]:code===21?visible[j+3]:visible[j]);
      data[j+1]=1.28*(code===25?visible[j+3]:code===21?visible[j]:visible[j+1]);
      data[j+2]=1.23*(code===20?visible[j+2]:visible[j+1]);
    }
    data[j+3]=255;
  }
  return {data,land,stops};
}

export function transect(grid,ends){
  const [[x,y],[u,v]]=ends,dx=u-x,dy=v-y;
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)));
  const length=Math.hypot(dx,dy)*grid.cell;
  const rows=Array.from({length:n+1},(_,i)=>({
    ...sampleAt(grid,x+dx*i/n,y+dy*i/n),distance:length*i/n
  }));
  return {length,rows};
}

export function asciiGrid(grid){
  const {w,h,cell,z}=grid;
  const rows=["ncols "+w,"nrows "+h,"xllcorner 0","yllcorner 0","cellsize "+cell,"NODATA_value -9999"];
  for(let i=0;i<h;i++)rows.push(Array.from(z.subarray(i*w,i*w+w),v=>v.toFixed(3)).join(" "));
  return rows.join("\n")+"\n";
}
