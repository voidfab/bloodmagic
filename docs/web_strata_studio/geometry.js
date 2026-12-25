// Geometry uses a unit square, east and south positive, with Z up. Heights
// and widths are expressed in the same units until the display transform.
export function random(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

export const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
export const mix=(a,b,t)=>a+(b-a)*t;
export const tau=Math.PI*2;

export class Stream {
  constructor(capacity=4096){
    this.data=new Float32Array(Math.max(1,capacity)*4);
    this.length=0;
  }
  vertex(x,y,z,intensity){
    if(this.length===this.data.length){
      const more=new Float32Array(this.length*2);
      more.set(this.data);this.data=more;
    }
    const i=this.length;
    this.data[i]=x;this.data[i+1]=y;this.data[i+2]=z;this.data[i+3]=intensity;
    this.length+=4;
  }
  line(a,b,i=1){
    this.vertex(a[0],a[1],a[2],i);
    this.vertex(b[0],b[1],b[2],i);
  }
  array(){return this.data.subarray(0,this.length);}
}

// Diffuse light with a raking incidence across the ridges and horizon
// occlusion from a sparse sequence of progressively more distant samples.
export function relief(z,n) {
  const vertices=new Float32Array(z.length*4);
  const indices=new Uint32Array((n-1)*(n-1)*6);
  let j=0;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=y*n+x;
    const dx=(z[x===n-1?k:k+1]-z[x===0?k:k-1])*(n-1)/2;
    const dy=(z[y===n-1?k:k+n]-z[y===0?k:k-n])*(n-1)/2;
    const diffuse=clamp((.82*dx+.46*dy+.33)/Math.hypot(dx,dy,1));
    let horizon=0;
    for(let d=2;d<Math.min(x+1,y*2,n/3);d+=Math.ceil(d/3)){
      horizon=Math.max(horizon,(z[k-d-n*Math.round(d*.5)]-z[k])*(n-1)/d);
    }
    const light=(.19+.81*diffuse)/(1+Math.max(0,horizon-.38)*1.9);
    vertices.set([x/(n-1)-.5,y/(n-1)-.5,z[k],light],k*4);
    if(x<n-1&&y<n-1){
      indices[j++]=k;indices[j++]=k+n;indices[j++]=k+1;
      indices[j++]=k+1;indices[j++]=k+n;indices[j++]=k+n+1;
    }
  }
  return {vertices,indices};
}

// Sparse drop lines delineate the cut, never below-ground samples.
export function cutFaces(z,n){
  const sides=new Stream(),span=n-1,step=Math.ceil(span/384);
  for(let j=0;j<n;j+=step){
    const t=j/span-.5;
    for(const [x,y,k] of [[t,-.5,j],[t,.5,n*span+j],[-.5,t,j*n],[.5,t,j*n+span]])
      sides.line([x,y,-.135],[x,y,z[k]],j%(step*10)?.095:.45);
  }
  return {role:"drop",type:"lines",vertices:sides.array()};
}

export function frame(z) {
  const corners=[[-.5,-.5,z],[.5,-.5,z],[.5,.5,z],[-.5,.5,z]];
  const lines=new Stream(8);
  for(let i=0;i<4;i++)lines.line(corners[i],corners[(i+1)%4]);
  return lines.array();
}
