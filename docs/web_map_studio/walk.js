import {arc} from "./spherical.js";

function check(ok){
  if(!ok)throw Error("Invalid routing metadata in this archive");
}

export function insideProjection(p){
  return Array.isArray(p)&&Number.isFinite(p[0])&&Math.abs(p[0])<=180&&
    Number.isFinite(p[1])&&Math.abs(p[1])<=85.0511287798066;
}

export function searchIndex(meta){
  if(!Array.isArray(meta.bm_index))return [];
  return meta.bm_index.filter(t=>Array.isArray(t)&&typeof t[0]==="string"&&typeof t[1]==="string"&&
    t[0].length<=128&&t[1].length<=64&&insideProjection(t.slice(2,4))).slice(0,25000);
}

// A private PMTiles metadata extension for the bundled offline walking graph.
// External archives work without this extension and retain direct measurements.
export class WalkNetwork{
  constructor(wasm,{base,xy,paths,names}){
    this.wasm=wasm;
    check(Array.isArray(base)&&base.length===2&&base.every(Number.isSafeInteger));
    check(Array.isArray(xy)&&xy.length>0&&xy.length%2===0&&xy.length<=300000);
    check(Array.isArray(paths)&&paths.length<=250000&&Array.isArray(names)&&
      names.every(t=>typeof t==="string"&&t.length<=512));
    this.names=names;this.n=xy.length/2;
    this.coords=new Float64Array(xy.length);
    for(let i=0;i<xy.length;i++){
      check(Number.isSafeInteger(xy[i]));
      this.coords[i]=(base[i%2]+xy[i])/1e6;
      check(Math.abs(this.coords[i])<=(i%2?85.0511287798066:180));
    }
    let count=0;
    for(const p of paths){
      check(Array.isArray(p)&&p.length>=3&&Number.isInteger(p[0])&&p[0]>=0&&p[0]<names.length);
      count+=p.length-2;
    }
    check(count>0&&count<=250000);
    this.links=new Uint32Array(count*2);this.streets=new Map();
    let i=0;
    for(const p of paths){
      for(let j=1;j<p.length;j++){
        const a=p[j-1],b=p[j];
        check(Number.isInteger(b)&&b>=0&&b<this.n);
        if(j<2)continue;
        this.links[i++]=a;this.links[i++]=b;
        this.streets.set(this.edge(a,b),names[p[0]]);
      }
    }
  }
  edge(a,b){return Math.min(a,b)*this.n+Math.max(a,b);}
  point(i){return [this.coords[i*2],this.coords[i*2+1]];}
  snap([x,y]){
    const k=Math.cos(y*Math.PI/180);
    let best=Infinity,node=-1;
    for(let i=0;i<this.coords.length;i+=2){
      const dx=(this.coords[i]-x)*k,dy=this.coords[i+1]-y;
      const sq=dx*dx+dy*dy;
      if(sq<best){best=sq;node=i/2;}
    }
    // Screen picks far from coverage should never jump across the bay.
    if(Math.sqrt(best)*111195>200)throw Error("No connected path within 200 m. Pick a street or draw a direct line.");
    return node;
  }
  solve(geo,stops){
    const empty={path:[],steps:[],legs:[],metres:0,area:null};
    if(!stops.length)return empty;
    if(stops.length>64)throw Error("A walking route supports up to 64 stops.");
    const ids=stops.map(p=>this.snap(p));
    if(ids.length===1)return {...empty,path:[this.point(ids[0])]};
    const v=this.wasm,ptr=v.vector_ptr();
    new Float64Array(v.memory.buffer,ptr,this.coords.length).set(this.coords);
    const idx=new Uint32Array(v.memory.buffer,ptr+this.coords.byteLength,this.links.length+ids.length);
    idx.set(this.links);idx.set(ids,this.links.length);
    const n=v.walk_route(this.n,this.links.length/2,ids.length);
    if(!n)throw Error("The selected stops have no connected route in this sample.");
    const words=new Uint32Array(v.memory.buffer,ptr,n);
    const path=[this.point(ids[0])],steps=[],legs=[];
    let i=0,metres=0;
    for(let leg=1;leg<ids.length;leg++){
      const count=words[i++],start=metres;
      for(let j=1;j<count;j++){
        const a=words[i+j-1],b=words[i+j];
        const p=this.point(b),d=arc(geo,path.at(-1),p)?.metres;
        if(!Number.isFinite(d))throw Error("Invalid walking edge");
        const name=this.streets.get(this.edge(a,b))||"Path";
        if(steps.at(-1)?.name!==name)steps.push({name,metres:0,point:path.at(-1)});
        steps.at(-1).metres+=d;
        path.push(p);metres+=d;
      }
      i+=count;legs.push(metres-start);
    }
    return {path,steps,legs,metres,area:null};
  }
}
