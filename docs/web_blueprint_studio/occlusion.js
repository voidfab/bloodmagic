// A small inverse-depth buffer for the eye-level wireframe. Only closed,
// convex decks and paired base/cap rings can hide an edge. Open CAD lines,
// panes, doors and the structure of a truss remain transparent.
import {closed} from "./geometry.js";

const cache=new WeakMap();
function convex(pts){
  if(!closed(pts)||pts.length>129)return false;
  let winding=0;
  for(let i=0;i<pts.length-1;i++){
    const a=pts[i],b=pts[i+1],c=pts[(i+2)%(pts.length-1)];
    const cross=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
    if(Math.abs(cross)<1e-9)continue;
    if(winding*cross<0)return false;
    winding=Math.sign(cross);
  }
  return !!winding;
}

function mesh(g,l){
  if(cache.has(g))return cache.get(g);
  const vertices=[],faces=[];
  function ring(pts,z){
    const ids=[];
    for(let j=0;j<pts.length-1;j++){
      ids.push(vertices.length);
      vertices.push(...pts[j],z);
    }
    faces.push(ids);return ids;
  }
  for(const [i,path] of g.paths.entries()){
    const pts=path.points;
    if(!convex(pts))continue;
    if(path.role==="deck"){ring(pts,l.z);continue;}
    if(path.role!=="brace"||path.overhead)continue;
    const top=g.paths[i+1],a=l.strokes[path.id],b=l.strokes[top?.id];
    if(!top?.overhead||top.role!=="brace"||top.layer!==path.layer||top.points.length!==pts.length||
      a.start!==a.end||b.start!==b.end||!(b.start>a.start)||
      !pts.every(([x,y],i)=>x===top.points[i][0]&&y===top.points[i][1]))continue;
    const lo=ring(pts,l.z+a.start*l.height),hi=ring(pts,l.z+b.start*l.height);
    for(let j=0;j<lo.length;j++){
      const v=(j+1)%lo.length;
      faces.push([lo[j],lo[v],hi[v],hi[j]]);
    }
  }
  const value={vertices:Float64Array.from(vertices),faces};
  cache.set(g,value);return value;
}

// Inverse eye distance varies linearly after perspective division. Sample
// at pixel centres to keep shared faces watertight.
function raster(data,w,h,poly){
  let min=h,max=0;
  for(const [,y] of poly){min=Math.min(min,y);max=Math.max(max,y);}
  for(let i=Math.max(0,Math.ceil(min-.5));i<Math.min(h,max-.5);i++){
    let left=Infinity,right=-Infinity,a,b;
    const y=i+.5;
    for(let j=0,k=poly.length-1;j<poly.length;k=j++){
      const p=poly[k],q=poly[j];
      if((p[1]>y)===(q[1]>y))continue;
      const t=(y-p[1])/(q[1]-p[1]);
      const x=p[0]+(q[0]-p[0])*t,depth=p[2]+(q[2]-p[2])*t;
      if(x<left){left=x;a=depth;}
      if(x>right){right=x;b=depth;}
    }
    if(!(right>left))continue;
    const step=(b-a)/(right-left),stop=Math.min(w,right-.5);
    for(let j=Math.max(0,Math.ceil(left-.5));j<stop;j++){
      const z=a+(j+.5-left)*step,k=i*w+j;
      if(z>data[k])data[k]=z;
    }
  }
}

function layer(data,w,h,mesh,kernel,eye,az,el,hx,hy){
  const origin=kernel.project3d(Float64Array.from(eye),az,el);
  const q=kernel.project3d(mesh.vertices,az,el);
  const near=.06;
  for(const f of mesh.faces){
    const poly=[];
    let last=f[f.length-1],x=q[last]-origin[0],y=q[last+1]-origin[1],z=origin[2]-q[last+2];
    for(const i of f){
      const u=q[i]-origin[0],v=q[i+1]-origin[1],d=origin[2]-q[i+2];
      if((z>=near)!==(d>=near)){
        const t=(near-z)/(d-z);
        poly.push([x+(u-x)*t,y+(v-y)*t,near]);
      }
      if(d>=near)poly.push([u,v,d]);
      x=u;y=v;z=d;
    }
    if(poly.length<3)continue;
    for(const p of poly){
      p[2]=1/p[2];p[0]=w*.5*(1+p[0]*p[2]/hx);p[1]=h*.5*(1+p[1]*p[2]/hy);
    }
    if(poly.every(p=>p[0]<0)||poly.every(p=>p[0]>=w))continue;
    raster(data,w,h,poly);
  }
}

export function depthBuffer(scene,ids,point,eye,hx,hy,width,height){
  const scale=Math.min(1,1280/width,880/height);
  const w=Math.ceil(width*scale),h=Math.ceil(height*scale);
  const data=new Float32Array(w*h);
  for(const i of ids){
    const shape=mesh(scene.parts[i],scene.doc.levels[i]);
    if(shape.faces.length)layer(data,w,h,shape,scene.kernel,point,-eye.yaw,-eye.pitch,hx,hy);
  }
  const sx=w/width,sy=h/height;
  function visible(x,y,inv){
    const i=Math.min(w-1,Math.max(0,x*sx|0)),j=Math.min(h-1,Math.max(0,y*sy|0));
    return data[j*w+i]<=inv*(1.008+.02*inv);
  }
  function wire(path,p,k){
    const x=(p[k]+1)*width*.5,y=(p[k+1]+1)*height*.5;
    const dx=(p[k+3]-p[k])*width*.5,dy=(p[k+4]-p[k+1])*height*.5;
    const a=1/p[k+2],dz=1/p[k+5]-a;
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx*sx),Math.abs(dy*sy))*.8));
    let active=false;
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,on=visible(x+t*dx,y+t*dy,a+t*dz);
      if(on!==active){
        if(on)path.moveTo(x+dx*i/n,y+dy*i/n);
        else path.lineTo(x+dx*i/n,y+dy*i/n);
        active=on;
      }
    }
    if(active)path.lineTo(x+dx,y+dy);
  }
  return {visible,wire};
}
