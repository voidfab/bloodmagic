// Editable GeoJSON in [longitude, latitude] order. The drawing remains
// independent of the basemap, so a layer or archive swap preserves work.
import {insideProjection} from "./walk.js";
import {arc,measure,pathGeometry} from "./spherical.js";

export function track(wasm,path){
  const positions=[],cumulative=[];
  let sum=0;
  for(let i=0;i<path.length;i++){
    const p=path[i];
    if(!i){positions.push(p);cumulative.push(0);continue;}
    const s=path[i-1],m=arc(wasm,s,p).metres;
    const n=Math.min(256,Math.max(1,Math.ceil(m/35000)));
    if(n>1&&positions.length+n<80000){
      const samples=arc(wasm,s,p,n).points;
      for(let j=1;j<n;j++){positions.push(samples[j]);cumulative.push(sum+m*j/n);}
    }
    sum+=m;positions.push(p);cumulative.push(sum);
  }
  return {positions,cumulative,metres:sum};
}

export const names={walk:"Walk",line:"Route",area:"Boundary",pin:"Point"};
export const item=(kind,name,points=[],holes=[],labels=[])=>({kind,name,points,holes,labels});
const equal=(p,q)=>p[0]===q[0]&&p[1]===q[1];
const side=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const intersects=(a,b,c,d)=>{
  for(let i=0;i<2;i++)if(Math.max(a[i],b[i])<Math.min(c[i],d[i])||
    Math.max(c[i],d[i])<Math.min(a[i],b[i]))return false;
  return side(a,b,c)*side(a,b,d)<=0&&side(c,d,a)*side(c,d,b)<=0;
};
export function contains(ring,[x,y]){
  let odd=false;
  for(let j=ring.length-1,i=0;i<ring.length;j=i++){
    const [a,b]=ring[j],[c,d]=ring[i];
    if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))odd=!odd;
  }
  return odd;
}

export function validateRings(rings){
  const count=rings.reduce((n,r)=>n+r.length,0);
  if(count>2500)throw Error("Simplify this boundary to 2,500 points or fewer.");
  const segments=[];
  for(let k=0;k<rings.length;k++){
    const r=rings[k];
    if(r.length<3)throw Error("A ring needs three different points.");
    if(k&&!contains(rings[0],r[0]))throw Error("A hole must stay inside the boundary.");
    for(let j=1;j<k;j++)if(contains(rings[j],r[0])||contains(r,rings[j][0]))throw Error("Overlapping holes");
    for(let i=0;i<r.length;i++){
      const a=r[i],b=r[(i+1)%r.length];
      if(equal(a,b))throw Error("Remove the duplicate boundary point.");
      if(Math.abs(a[0]-b[0])>180)throw Error("Split date-line boundaries at longitude 180°.");
      segments.push({k,i,a,b,left:Math.min(a[0],b[0]),right:Math.max(a[0],b[0])});
    }
  }
  segments.sort((a,b)=>a.left-b.left);
  for(let i=0;i<segments.length;i++){
    const s=segments[i];
    for(let j=i+1;j<segments.length&&segments[j].left<=s.right;j++){
      const t=segments[j];
      if(s.k===t.k){
        const delta=Math.abs(s.i-t.i);
        if(delta===1||delta===rings[s.k].length-1)continue;
      }
      if(intersects(s.a,s.b,t.a,t.b))throw Error("Boundary edges cross. Move a vertex or undo the last edit.");
    }
  }
}

// Small engineering plans are sensitive to the difference between a sphere
// and the WGS 84 ellipsoid. Every ring must fit on one local tangent plane.
// Test the 3D chord too, so distant, almost antipodal points cannot qualify.
function siteMetrics(wasm,points,holes,closed){
  if(points.length<2||!wasm.atlas_offset)return null;
  const [lon,lat]=points[0];
  const q=new Float64Array(wasm.memory.buffer,wasm.survey_output(),3);
  let metres=0,area=0;
  const cumulative=[];
  for(const ring of [points,...holes]){
    let x0,y0,x,y,a=0;
    for(let i=0;i<ring.length;i++){
      const p=ring[i];
      if(!wasm.atlas_offset(lon,lat,p[0],p[1])||Math.hypot(q[0],q[1],q[2])>5000)return null;
      if(!i){x0=q[0];y0=q[1];}
      else{
        metres+=Math.hypot(q[0]-x,q[1]-y);
        a+=(x-x0)*(q[1]-y0)-(y-y0)*(q[0]-x0);
      }
      x=q[0];y=q[1];
      if(!closed)cumulative.push(metres);
    }
    if(closed){
      metres+=Math.hypot(x-x0,y-y0);
      area+=(ring===points?1:-1)*Math.abs(a)*.5;
    }
  }
  if(closed&&!(area>0))throw Error("This boundary has no measurable area.");
  const result={metres,area:closed?area:null,basis:"WGS 84 tangent plane",path:points,steps:[],legs:[]};
  if(!closed)result.track={metres,cumulative,positions:points};
  return result;
}

export function calculate(wasm,network,shape){
  const {kind,points,holes}=shape;
  if(!points.every(insideProjection))throw Error("Point outside the Web Mercator domain");
  if(kind==="walk"){
    if(!network)throw Error("This archive has no street network. Choose Route for direct segments.");
    return network.solve(wasm,points);
  }
  if(kind==="line"&&points.length>25000)throw Error("A route supports up to 25,000 vertices.");
  const closed=kind==="area"&&points.length>=3;
  if(closed)validateRings([points,...holes]);
  const local=siteMetrics(wasm,points,holes,closed);
  if(local)return local;
  const sum=measure(wasm,points,closed);
  if(!sum)throw Error("No unique shortest arc between these points");
  if(closed){
    for(const hole of holes){
      const cut=measure(wasm,hole,true);
      if(!cut)throw Error("Invalid hole");
      sum.metres+=cut.metres;sum.area-=cut.area;
    }
    if(!(sum.area>0))throw Error("This boundary has no measurable area.");
  }
  return {...sum,basis:points.length>1?"Mean sphere":null,path:points,steps:[],legs:[]};
}

function ring(pts,ccw){
  let a=0;
  for(let j=pts.length-1,i=0;i<pts.length;j=i++)a+=side(pts[0],pts[j],pts[i]);
  const q=(a>0)===ccw?[...pts]:[...pts].reverse();
  return [...q,q[0]];
}

export function asFeature(shape,result){
  const {kind,name,holes,points}=shape;
  const {path,metres,area}=result;
  if(!path.length)return null;
  const geometry=area!=null?{type:"Polygon",coordinates:[ring(points,true),...holes.map(h=>ring(h,false))]}:
    path.length===1?{type:"Point",coordinates:path[0]}:pathGeometry(path);
  const properties={name,kind,metres,area_m2:area};
  if(result.basis)properties.measurement=result.basis;
  if(kind==="walk"){properties.stops=points;properties.labels=shape.labels;}
  return {type:"Feature",properties,geometry};
}

export function importPlan(json,network=false){
  let left=25000;
  const items=[];
  const fail=()=>{throw Error("Use WGS 84 GeoJSON points, lines or closed polygons in longitude, latitude order.");};
  function point(p){
    if(!insideProjection(p))fail();
    if(--left<0)throw Error("A plan supports up to 25,000 imported points.");
    return p.slice(0,2);
  }
  function line(array,closed=false){
    if(!Array.isArray(array))fail();
    const p=array.map(point);
    if(p.length<(closed?4:2))fail();
    if(closed){
      if(!equal(p[0],p.at(-1)))fail();
      p.pop();
    }
    return p;
  }
  function add(g,props,depth){
    if(!g||depth>8||g.crs)fail();
    if(items.length>=128)throw Error("A plan supports up to 128 features.");
    const c=g.coordinates;
    const label=typeof props?.name==="string"&&props.name.trim()?props.name.trim().slice(0,96):null;
    if(g.type==="FeatureCollection"||g.type==="GeometryCollection"){
      const list=g.type==="FeatureCollection"?g.features:g.geometries;
      if(!Array.isArray(list)||list.length>128)fail();
      for(const f of list)add(f,props,depth+1);
    }else if(g.type==="Feature")add(g.geometry,g.properties,depth+1);
    else if(["MultiLineString","MultiPoint","MultiPolygon"].includes(g.type)){
      if(!Array.isArray(c)||c.length>128)fail();
      for(const path of c)add({type:g.type.slice(5),coordinates:path},props,depth+1);
    }else if(g.type==="Point"){
      items.push(item("pin",label||"Point "+(items.length+1),[point(c)]));
    }else if(g.type==="LineString"){
      if(network&&props?.kind==="walk"&&Array.isArray(props.stops)){
        const labels=props.stops.map((_,i)=>typeof props.labels?.[i]==="string"?props.labels[i].slice(0,96):"");
        items.push(item("walk",label||"Walk",line(props.stops),[],labels));
      }else items.push(item("line",label||"Route "+(items.length+1),line(c)));
    }else if(g.type==="Polygon"&&Array.isArray(c)&&c.length){
      items.push(item("area",label||"Boundary "+(items.length+1),line(c[0],true),c.slice(1).map(r=>line(r,true))));
    }else fail();
  }
  add(json,null,0);
  if(!items.length)throw Error("No features in the plan");
  return items;
}

// Immutable edits make undo inexpensive even for multi-ring plans.
// Validate a complete candidate before altering the current document.
export class Plan{
  constructor(wasm,network,items=[]){
    this.wasm=wasm;this.network=network;
    this.history=[];this.future=[];this.items=[];this.active=-1;
    this.cache=new WeakMap();
    this.commit(items,items.length?0:-1,false);
  }
  result(s){return this.cache.get(s);}
  get current(){return this.items[this.active];}
  get stats(){return this.result(this.current);}
  state(){return {items:this.items,active:this.active};}
  commit(items,active,record=true){
    if(items.length>128)throw Error("A plan supports up to 128 features.");
    for(const s of items)if(!this.cache.has(s)){
      const result=calculate(this.wasm,this.network,s);
      if(!result.track&&(s.kind==="walk"||s.kind==="line")&&result.path.length>=2)result.track=track(this.wasm,result.path);
      this.cache.set(s,result);
    }
    if(record){
      this.future=[];this.history.push(this.state());
      if(this.history.length>40)this.history.shift();
    }
    this.items=items;this.active=active;
  }
  undo(redo=false){
    const a=redo?this.future:this.history,b=redo?this.history:this.future;
    if(!a.length)return;
    b.push(this.state());Object.assign(this,a.pop());
  }
  add(more){this.commit(this.items.concat(more),this.items.length);}
  remove(){
    const list=this.items.filter((_,i)=>i!==this.active);
    this.commit(list,Math.min(this.active,list.length-1));
  }
  update(changes){
    this.commit(this.items.map((s,i)=>i===this.active?{...s,...changes}:s),this.active);
  }
  put(point,label="",at=this.current.points.length,replace=false){
    const {kind,holes}=this.current;
    if(kind==="walk")point=this.network.point(this.network.snap(point));
    const points=[...this.current.points],labels=points.map((_,i)=>this.current.labels[i]||"");
    if(kind==="pin"){at=0;replace=true;}
    points.splice(at,+replace,point);labels.splice(at,+replace,label);
    if(kind==="walk"&&points.some((p,i)=>i&&equal(p,points[i-1])))throw Error("That stop is already selected.");
    this.update({points,labels,holes});
  }
  erase(at){
    if(this.current.holes.length&&this.current.points.length<=3)throw Error("A boundary with holes needs its outer ring.");
    const points=this.current.points.filter((_,i)=>i!==at);
    const labels=this.current.labels.filter((_,i)=>i!==at);
    this.update({points,labels});
  }
  geojson(credit){
    const features=this.items.map(s=>asFeature(s,this.result(s))).filter(Boolean);
    return {type:"FeatureCollection",attribution:credit,features};
  }
}
