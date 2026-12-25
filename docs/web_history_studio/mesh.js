import {lighting} from "./relief.js";

// Triangulation matches SurveyGrid.compare. Each directed edge of a valid
// facet has one known opposite vertex. If that neighbour is absent, add a
// dim skirt to the drawing only. Skirts never enter any measurement.
export function surfaceMesh(series,frame,diff){
  const {n,zero,step}=series,{z}=frame;
  const light=frame.light??=lighting(z,n,step);
  const attrs=new Float32Array(n*n*6),triangles=new Uint32Array((n-1)**2*6);
  // A comb-like validity mask can have more perimeter than interior.
  // Limit purely decorative skirts to 8 MiB and keep every measured face.
  const edges=[];
  const edge=(a,b)=>{if(edges.length<=116508)edges.push(a,b);};
  let count=0;
  const valid=k=>Number.isFinite(z[k]);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*n+i,t=k*6;
    attrs[t]=i/(n-1)-.5;attrs[t+1]=j/(n-1)-.5;
    attrs[t+2]=z[k]-zero;attrs[t+3]=light[k];
    attrs[t+4]=Number.isFinite(diff[k])?diff[k]:0;
    attrs[t+5]=Number.isFinite(diff[k])?1:0;
    if(i===n-1||j===n-1)continue;
    const r=k+1,s=k+n,d=s+1;
    if(!valid(r)||!valid(s))continue;
    if(valid(k)){
      triangles[count++]=k;triangles[count++]=s;triangles[count++]=r;
      if(!j||!valid(r-n))edge(k,r);
      if(!i||!valid(s-1))edge(s,k);
      if(!valid(d))edge(r,s);
    }
    if(valid(d)){
      triangles[count++]=r;triangles[count++]=s;triangles[count++]=d;
      if(j===n-2||!valid(s+n))edge(d,s);
      if(i===n-2||!valid(r+1))edge(r,d);
      if(!valid(k))edge(s,r);
    }
  }
  if(edges.length>116508)edges.length=0;
  let pos=0;
  const lines=new Float32Array(edges.length*18);
  function add(k,f){
    const p=6*k;
    lines[pos++]=attrs[p];lines[pos++]=attrs[p+1];
    lines[pos++]=attrs[p+2];lines[pos++]=f;
    lines[pos++]=attrs[p+4];lines[pos++]=attrs[p+5];
  }
  for(let t=0;t<edges.length;t+=2){
    const a=edges[t],b=edges[t+1];
    add(a,0);add(b,0);add(b,1);add(b,1);add(a,1);add(a,0);
  }
  return {attrs,indices:triangles.subarray(0,count),lines};
}
