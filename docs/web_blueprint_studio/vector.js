// Shared 2D transforms and import budget for vector sheets. A matrix maps
// a point with x' = a*x + c*y + e and y' = b*x + d*y + f.
import {level,limit,box,extend,distance} from "./geometry.js";

export const tau=2*Math.PI;
export const identity=[1,0,0,1,0,0];
export const translate=(x,y)=>[1,0,0,1,x,y];
export const resize=(x,y=x)=>[x,0,0,y,0,0];
export const rotate=t=>[Math.cos(t),Math.sin(t),-Math.sin(t),Math.cos(t),0,0];
export function multiply([a,b,c,d,e,f],[g,h,i,j,k,l]){
  return [a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f];
}
export const transform=([a,b,c,d,e,f],[x,y])=>[a*x+c*y+e,b*x+d*y+f];
export const compose=(...matrices)=>matrices.reduce(multiply,identity);
export function check(condition,message="Invalid drawing coordinates."){
  if(!condition)throw Error(message);
}
export function cleanName(s){
  return String(s??"").replace(/[\x00-\x1f\x7f]/g," ").trim().slice(0,100);
}

export function arcPoints(origin,u,v,start,sweep){
  check(Number.isFinite(start)&&Number.isFinite(sweep)&&Math.abs(sweep)<=tau+1e-6);
  const n=Math.max(2,Math.ceil(Math.abs(sweep)*96/tau));
  const points=[];
  for(let j=0;j<=n;j++){
    const t=start+sweep*j/n,a=Math.cos(t),b=Math.sin(t);
    points.push([origin[0]+a*u[0]+b*v[0],origin[1]+a*u[1]+b*v[1]]);
  }
  if(Math.abs(Math.abs(sweep)-tau)<1e-9)points[n]=points[0];
  return points;
}

export class VectorSheet{
  constructor(name){
    this.floor=level(cleanName(name.replace(/\.[^.]+$/,"")).slice(0,60)||"Drawing");
    this.floor.source=cleanName(name);
    this.bounds=box();this.seen=new Set();this.ignored=new Map();
    this.count=0;this.visits=0;
  }
  skip(kind){
    this.ignored.set(kind,(this.ignored.get(kind)||0)+1);
  }
  visit(depth){
    check(depth<32&&++this.visits<250000,"The drawing exceeds the block or group limit.");
  }
  add(path,layer,matrix,role="frame",extra={}){
    const name=cleanName(layer)||"Drawing";
    if(!this.seen.has(name)){
      check(this.seen.size<limit.layers,"Use up to 512 source layers.");
      this.seen.add(name);
      this.floor.layers.push({name,visible:true,role:"source"});
    }
    const points=[];
    for(const p of path){
      const q=transform(matrix,p);
      check(q.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e13));
      if(points.length&&distance(q,points.at(-1))<1e-12)continue;
      extend(this.bounds,q);points.push(q);
    }
    // A vertical brace has coincident XY endpoints but two different heights.
    if(role==="brace"&&points.length===1&&path.length>=2&&extra.start!==extra.end)points.push(points[0].slice());
    if(!points.length||points.length===1&&role!=="post")return;
    this.count+=Math.max(points.length-1,1);
    check(this.count<=limit.segments&&this.floor.strokes.length<limit.strokes,
      "Drawing exceeds the limit of 120,000 spans or 80,000 paths. Simplify the source first.");
    this.floor.strokes.push({layer:name,role,points,...extra});
  }
  finish(scale,info,origin=[0,0]){
    check(this.count>0,"No supported plan linework found. Use a 2D drawing or trace a PDF or image.");
    const [l,b,r,t]=this.bounds,span=Math.max(r-l,t-b);
    this.floor.reg.scale=scale||30/(span||30);
    this.floor.reg.origin=origin;
    this.floor.calibrated=!!scale;
    const skipped=Array.from(this.ignored.entries(),([k,n])=>n+" "+k).join(", ");
    return {floor:this.floor,info,skipped,span};
  }
}
