// All scratch storage belongs to one optional Blood module. Copy bands
// before the next call. Native and web share the same triangle convention.
const check=(ok,message="Invalid terrain analysis input.")=>{if(!ok)throw Error(message);};
const one=65536;
export async function analysisKernel(){
  const response=await fetch(new URL("./atlas_analysis.wasm",import.meta.url));
  check(response.ok,"Terrain calculations are unavailable. Reload the studio.");
  const {instance}=await WebAssembly.instantiate(await response.arrayBuffer(),{});
  return analysisBridge(instance.exports);
}
export function analysisBridge(wasm){
  const p=wasm.analysis_ptr(),u=p+8*one,q=p+16*one;
  const work=()=>new Float64Array(wasm.memory.buffer,p,3*one);
  function stage(g){
    const {w,h,heights:z}=g,n=w*h;
    check(Number.isInteger(w)&&Number.isInteger(h)&&w>=2&&h>=2&&n<=one&&n===z.length);
    work().set(z);
    return n;
  }
  function gradients(g,bearing){
    const n=stage(g);
    check(wasm.gradients(g.w,g.h,g.cell,bearing,p,n,u,n*2));
    const a=work();
    return {slope:a.slice(one,one+n),aspect:a.slice(one+n,one+2*n)};
  }
  function sightline(g,start,end){
    const n=stage(g),a=node(g,start),b=node(g,end);
    if(![...a,...b,start[2],end[2]].every(Number.isFinite))return null;
    if(!wasm.sightline(g.w,g.h,...a,start[2],...b,end[2],p,n,u,2))return null;
    return {gap:work()[one],t:work()[one+1]};
  }
  function viewshed(g,start,target){
    const n=stage(g);
    check(wasm.viewshed(g.w,g.h,...node(g,start),start[2],target,p,n,u,n));
    return work().slice(one,one+n);
  }
  function earthwork(triangles,bias=0){
    const sums=new Float64Array(5);
    check(triangles.length%4===0&&Number.isFinite(bias));
    for(let i=0;i<triangles.length;i+=one*2){
      const next=triangles.subarray(i,i+one*2);
      work().set(next);
      check(wasm.earthwork(p,next.length,bias,q,5),"Check triangle areas and elevations.");
      const a=work();
      for(let j=0;j<5;j++)sums[j]+=a[one*2+j];
    }
    const [area,cutArea,fillArea,cut,fill]=sums;
    return {area,cutArea,fillArea,cut,fill,net:fill-cut};
  }
  return {gradients,viewshed,sightline,earthwork};
}

// Keep the classification identical for probes, plots and exported
// statuses when a computed ray just touches a facet.
export const clearsGround=gap=>gap>=-1e-8;
export const nearContact=(gap,band)=>Number.isFinite(gap)&&band>0&&Math.abs(gap)<=band;

export function node(g,[x,y]){
  const snap=(a,n)=>Math.abs(a)<1e-10?0:Math.abs(a-n+1)<1e-10?n-1:a;
  return [snap((x-g.x)/g.cell,g.w),snap((y-g.y)/g.cell,g.h)];
}
export function world(g,k){
  return [g.x+(k%g.w)*g.cell,g.y+Math.floor(k/g.w)*g.cell];
}

// The same SW–NE split as the site mesh. At a shared edge a missing
// off-edge vertex carries no weight. Leave unavailable interiors blank.
export function sampleMesh(g,xy,z=g.heights){
  const [u,v]=node(g,xy),{w,h}=g;
  if(!(u>=0&&v>=0&&u<=w-1&&v<=h-1))return null;
  const i=Math.min(w-2,Math.floor(u)),j=Math.min(h-2,Math.floor(v));
  const a=u-i,b=v-j,k=j*w+i;
  const part=(i,t)=>t<=1e-11&&!Number.isFinite(z[i])?0:z[i]*t;
  const value=part(k,1-Math.max(a,b))+part(k+(a>=b?1:w),Math.abs(a-b))+part(k+w+1,Math.min(a,b));
  return Number.isFinite(value)?value:null;
}

// Every terrain edge crossing is a potential extremum. Add an interior
// station on each open interval so profiles can break across missing faces.
export function section(g,a,b,rings){
  const [x,y]=node(g,a),[u,v]=node(g,b);
  const cuts=[0,1];
  for(const [l,r] of [[x,u],[y,v],[x-y,u-v]]){
    check(Number.isFinite(l+r)&&Math.abs(r-l)<=2*(g.w+g.h),"Move the section endpoints onto the grid.");
    for(let i=Math.floor(Math.min(l,r))+1;i<Math.max(l,r);i++)cuts.push((i-l)/(r-l));
  }
  // Split again at the boundary so profiles shade only the part of
  // the transect used for a parcel or floor measurement.
  const dx=b[0]-a[0],dy=b[1]-a[1];
  for(const ring of rings??[])for(let i=0;i<ring.length;i++){
    const p=ring[i],q=ring[(i+1)%ring.length],ex=q[0]-p[0],ey=q[1]-p[1];
    const det=dx*ey-dy*ex;
    if(!det)continue;
    const r=p[0]-a[0],s=p[1]-a[1];
    const t=(r*ey-s*ex)/det,f=(r*dy-s*dx)/det;
    if(t>0&&t<1&&f>=0&&f<=1)cuts.push(t);
  }
  const along=Math.hypot(a[0]-b[0],a[1]-b[1]);
  const at=t=>{
    const xy=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
    return {t,xy,z:sampleMesh(g,xy),distance:t*along};
  };
  const rows=[at(0)];
  let last=0;
  for(const t of cuts.sort((a,b)=>a-b)){
    if(t-last<1e-12)continue;
    rows.push(at((last+t)/2),at(t));last=t;
  }
  return rows;
}
