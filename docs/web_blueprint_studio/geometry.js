import {symbol} from "./symbols.js";
import {catalogue,tags} from "./fixtures.js";

// Source points are always Y-up. Keep them intact so recalibration and
// registration are reversible, including all hand traces on a scanned sheet.
export const roles=["frame","deck","beam","brace","post","guide"];
export const units={m:1,mm:.001,ft:.3048,in:.0254};
export const limit={levels:32,segments:120000,strokes:80000,layers:512,pixels:32*1024*1024,side:16384};
export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
export const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
export const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
export const initialReg=()=>({origin:[0,0],axis:[1,0],scale:1});
export const code=i=>"L"+String(i+1).padStart(2,"0");
export const local=({origin:[x,y],axis:[a,b],scale:k},[u,v])=>[((u-x)*a+(v-y)*b)*k,((v-y)*a-(u-x)*b)*k];
export const sheet=({origin:[x,y],axis:[a,b],scale:k},[u,v])=>[x+(u*a-v*b)/k,y+(v*a+u*b)/k];
export const box=()=>[Infinity,Infinity,-Infinity,-Infinity];
export const extend=(b,[x,y])=>{
  b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);
  b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y);
  return b;
};
export const centre=b=>[(b[0]+b[2])/2,(b[1]+b[3])/2];
export const rect=(x,y,u,v)=>[[x,y],[u,y],[u,v],[x,v],[x,y]];
export const closed=pts=>pts.length>3&&distance(pts[0],pts.at(-1))<1e-8;
export function area(pts){
  let n=0;
  for(let i=1;i<pts.length;i++)n+=(pts[i-1][0]-pts[0][0])*(pts[i][1]-pts[0][1])-(pts[i][0]-pts[0][0])*(pts[i-1][1]-pts[0][1]);
  return Math.abs(n)/2;
}

export function level(name="Ground",z=0,height=4){
  return {name,z,height,visible:true,reg:initialReg(),calibrated:true,source:"Blank sheet",
    strokes:[],layers:[],labels:[],reference:null};
}

export function siteControl(value){
  const {x,y,lon,lat,height,bearing,sample}=value??{};
  if(![x,y,lon,lat,bearing].every(Number.isFinite)||Math.abs(x)>1e10||Math.abs(y)>1e10)
    throw Error("Enter the grid point and its WGS 84 coordinates.");
  if(Math.abs(lat)>85.0511287798066||Math.abs(lon)>180)
    throw Error("Use latitude within ±85.05112877° and longitude within ±180° for this map.");
  if(bearing<0||bearing>360)throw Error("Use a bearing from 0° to 360°.");
  if(height!==null&&(!Number.isFinite(height)||height< -12000||height>100000))
    throw Error("Use a WGS 84 ellipsoid height between −12,000 and 100,000 m or leave it blank.");
  const result={x,y,lon,lat,height,bearing:bearing===360?0:bearing,sample:sample===true};
  // The orientation is authoritative. Preserve the second observation for
  // later review, accepting only plain numeric fields from project files.
  if(value.second!==undefined){
    const p=value.second;
    if(!p||![p.x,p.y,p.lon,p.lat].every(Number.isFinite)||Math.abs(p.x)>1e10||Math.abs(p.y)>1e10||
        Math.abs(p.lon)>180||Math.abs(p.lat)>85.0511287798066||(p.x===x&&p.y===y)||
        (p.lat===lat&&(p.lon===lon||Math.abs(p.lon-lon)===360)))throw Error("Use two distinct control points.");
    result.second={x:p.x,y:p.y,lon:p.lon,lat:p.lat};
  }
  return result;
}

export function project(title="Untitled"){
  return {version:1,title,units:"m",levels:[level()],active:0};
}

export function segments(strokes){
  return strokes.reduce((n,s)=>n+Math.max(1,s.points.length-1),0);
}

export function capacity(doc){
  tags(doc);
  if(doc.levels.length>limit.levels)throw Error("Use up to "+limit.levels+" levels.");
  if(doc.levels.reduce((n,l)=>n+segments(l.strokes),0)>limit.segments||
     doc.levels.reduce((n,l)=>n+l.strokes.length,0)>limit.strokes)
    throw Error("Keep the project within 120,000 spans and 80,000 paths. Simplify the drawing or import fewer layers.");
  const refs=new Set(doc.levels.map(l=>l.reference).filter(Boolean));
  let pixels=0,chars=0;
  for(const r of refs){
    pixels+=r.width*r.height;chars+=r.data.length;
  }
  if(pixels>72*1024*1024||chars>96*1024*1024)
    throw Error("Project exceeds 72 megapixels or 96 MiB of stored underlays. Reduce the source size.");
  return doc;
}

export function style(line,layer){
  if(layer?.role&&layer.role!=="source")return layer.role;
  return line.role;
}

export function section(line,role=line.role){
  if(role==="frame")return [0,0,1];
  if(role==="post")return [1,0,1];
  if(role==="brace")return [2,line.start??0,line.end??1];
  return [2,role==="beam"?1:0,role==="beam"?1:0];
}

export function closest(p,a,b){
  const x=b[0]-a[0],y=b[1]-a[1];
  const t=clamp(((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1),0,1);
  return [a[0]+x*t,a[1]+y*t];
}

export function geometry(wasm){
  const data=new Float64Array(wasm.memory.buffer,wasm.plans_ptr(),4096*32);
  function scale(a,b,metres){
    const value=wasm.plans_scale(...a,...b,metres);
    if(!(value>=1e-10&&value<=1e8))throw Error("Choose distinct marks and a positive known length.");
    return value;
  }
  function align(a,b){
    if(!wasm.plans_axis(...a,...b))throw Error("Choose a different point along the positive X axis.");
    return [data[0],data[1]];
  }
  function project3d(points,az,el,out=new Float64Array(points.length)){
    for(let i=0;i<points.length;i+=32768*3){
      const part=points.subarray(i,i+32768*3);
      data.set(part);
      if(part.length%3||!wasm.plans_project(part.length/3,az,el))throw Error("Invalid camera.");
      out.set(data.subarray(0,part.length),i);
    }
    return out;
  }
  function baseline(a,b,height=null,sample=false){
    const p=siteControl({...a,second:b,bearing:0,height,sample});
    if(!p.second||!wasm.plans_baseline(p.x,p.y,b.x,b.y,p.lon,p.lat,height??0,b.lon,b.lat))
      throw Error("Pick two distinct control points on the same site.");
    const [bearing,plan,map,difference]=data;
    return {site:{...p,bearing},plan,map,difference};
  }
  function locate(points,control,inverse=false){
    const {x,y,lon,lat,height,bearing}=siteControl(control);
    const convert=inverse?wasm.plans_local:wasm.plans_site;
    const out=new Float64Array(points.length);
    for(let i=0;i<points.length;i+=32768*3){
      const part=points.subarray(i,i+32768*3);
      data.set(part);
      if(part.length%3||!convert(part.length/3,x,y,lon,lat,height??0,bearing))
        throw Error("Unable to place these coordinates on the site.");
      out.set(data.subarray(0,part.length),i);
    }
    return out;
  }
  function clip(points,planes){
    return segmentsInView(points,planes,wasm.plans_clip);
  }
  function perspective(points,eye,bearing,pitch,horizontal,vertical,near=.075,far=150){
    return segmentsInView(points,[[...eye,bearing,pitch,horizontal,vertical,near,far]],wasm.plans_perspective);
  }
  function segmentsInView(points,planes,transform){
    const edges=points.length/6;
    if(!Number.isInteger(edges))throw Error("Expected pairs of XYZ endpoints.");
    const out=points.slice(),mask=new Uint8Array(edges).fill(1);
    for(let i=0;i<edges;i+=16384){
      const n=Math.min(edges-i,16384),chunk=out.subarray(i*6,(i+n)*6);
      data.set(chunk);
      for(const parameters of planes){
        if(!transform(n,...parameters))throw Error("Invalid camera or cutting plane.");
        for(let j=0;j<n;j++)mask[i+j]&=data[n*6+j];
      }
      chunk.set(data.subarray(0,n*6));
    }
    return {xyz:out,mask};
  }
  function mount(floor,item){
    const {reg}=floor,{edges,plan}=symbol(item),rad=item.turn*Math.PI/180;
    // Transform insertion point, 3D edges and plan symbol in one bounded call.
    let offset=3+edges.length;
    data.set([0,0,0]);data.set(edges,3);
    for(const line of plan)for(const p of line){data.set(p,offset);offset+=3;}
    if(!wasm.plans_mount(offset/3,...reg.origin,...reg.axis,reg.scale,...item.point,rad,floor.z,item.mount))
      throw Error("Invalid fixture position.");
    const anchor=[...data.subarray(0,3)];
    if(!anchor.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e10))throw Error("Fixture exceeds the drawing range.");
    offset=3+edges.length;
    for(const line of plan)for(let i=0;i<line.length;i++){
      line[i]=[data[offset],data[offset+1]];offset+=3;
    }
    return {item,anchor,plan,xyz:data.slice(3,3+edges.length),type:catalogue.get(item.kind),
      heading:rad-Math.atan2(reg.axis[1],reg.axis[0]),
      aim:rad+(item.pan??0)*Math.PI/180-Math.atan2(reg.axis[1],reg.axis[0])};
  }
  function lift(floor){
    const {reg,strokes,layers,reference}=floor,paths=[],bounds=box();
    const roles=new Map(layers.map(l=>[l.name,l]));
    let total=0;
    for(let id=0;id<strokes.length;id++){
      const s=strokes[id],layer=roles.get(s.layer);
      if(layer?.visible===false)continue;
      const points=s.points.map(p=>extendPoint(bounds,local(reg,p)));
      const role=style(s,layer);
      paths.push({id,points,role,detail:!!s.detail,overhead:!!s.overhead,layer:s.layer});
      if(role!=="guide")total+=role==="post"?s.points.length:(s.points.length-1)*(role==="frame"?4:1);
    }
    const devices=(floor.fixtures||[]).map(x=>mount(floor,x));
    for(const d of devices){
      extend(bounds,d.anchor);
      for(const line of d.plan)for(const p of line)extend(bounds,p);
      total+=d.xyz.length/6;
    }
    if(reference)for(const p of rect(0,0,reference.width,reference.height))extend(bounds,local(reg,p));
    if(!Number.isFinite(bounds[0]))bounds.splice(0,4,-10,-15,10,15);
    const xyz=new Float64Array(total*6),owners=new Uint32Array(total),ids=new Uint32Array(4096);
    const uprights=new Set();
    let used=0,n=0;
    function flush(){
      if(!used)return;
      if(!wasm.plans_lift(used,...reg.origin,...reg.axis,reg.scale,floor.z,floor.height))throw Error("Invalid registration or height.");
      for(let i=0;i<used;i++){
        const k=i*32;
        for(let j=0;j<data[k+7];j++){
          const start=k+8+j*6;
          if(j>=2){
            // Neighboring frame segments share a post. Keep the first owner.
            const key=data[start]+","+data[start+1];
            if(uprights.has(key))continue;
            uprights.add(key);
          }
          xyz.set(data.subarray(start,start+6),n*6);
          owners[n++]=ids[i];
        }
      }
      used=0;
    }
    for(const {id,role} of paths){
      if(role==="guide")continue;
      const s=strokes[id],params=section(s,role);
      for(let j=role==="post"?0:1;j<s.points.length;j++){
        const a=s.points[role==="post"?j:j-1],b=s.points[j],k=used*32;
        data[k]=a[0];data[k+1]=a[1];data[k+2]=b[0];data[k+3]=b[1];
        data.set(params,k+4);ids[used++]=id;
        if(used===4096)flush();
      }
    }
    flush();
    const structure=n;
    for(const [j,d] of devices.entries()){
      d.first=n;d.count=d.xyz.length/6;
      xyz.set(d.xyz,n*6);
      owners.fill(strokes.length+j,n,n+d.count);
      n+=d.count;
    }
    return {paths,bounds,xyz:xyz.subarray(0,n*6),owners:owners.subarray(0,n),edges:n,structure,devices};
  }
  return {scale,align,lift,project3d,locate,baseline,mount,clip,perspective};
}

function extendPoint(bounds,p){
  if(!p.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e10))throw Error("Sheet coordinates exceed the drawing range.");
  extend(bounds,p);
  return p;
}
