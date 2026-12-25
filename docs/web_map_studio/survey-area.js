// Clip the actual triangular faces, not the centres of raster pixels.
// Work in fractional node coordinates to keep large origins out of the
// determinants. Concave site boundaries are split into disjoint ears.
import {node} from "./terrain-analysis.js";
const side=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const same=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<1e-9;
const eps=1e-11;
const invalid=()=>{throw Error("Use a simple boundary without crossings or overlapping edges.");};
function crosses(a,b,c,d){
  for(const i of [0,1]){
    if(Math.max(a[i],b[i])+eps<Math.min(c[i],d[i])||Math.max(c[i],d[i])+eps<Math.min(a[i],b[i]))return false;
  }
  const overlap=(a,b)=>a*b<=0||Math.abs(a)<=eps||Math.abs(b)<=eps;
  return overlap(side(a,b,c),side(a,b,d))&&overlap(side(c,d,a),side(c,d,b));
}

function polygon(g,points){
  if(!Array.isArray(points)||points.length>129)throw Error("Use up to 128 vertices for analysis.");
  const p=[];
  for(const xy of points){
    const q=node(g,xy);
    if(!q.every(Number.isFinite))invalid();
    if(!p.length||!same(p.at(-1),q))p.push(q);
  }
  if(p.length&&same(p[0],p.at(-1)))p.pop();
  if(p.length>128)throw Error("Use up to 128 vertices for analysis.");
  // Remove intermediate points on a straight segment. Reject reversals.
  for(let i=p.length-1;i>=0&&p.length>=3;i--){
    const a=p[(i+p.length-1)%p.length],b=p[i],c=p[(i+1)%p.length];
    if(Math.abs(side(a,b,c))>eps)continue;
    if((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1])<0)invalid();
    p.splice(i,1);
  }
  if(p.length<3)throw Error("Choose at least three distinct corners.");
  let twice=0;
  for(let i=0;i<p.length;i++){
    const a=p[i],b=p[(i+1)%p.length];
    twice+=side(p[0],a,b);
    for(let j=i+2;j<p.length;j++){
      if(!i&&j===p.length-1)continue;
      if(crosses(a,b,p[j],p[(j+1)%p.length]))invalid();
    }
  }
  if(Math.abs(twice)<=eps)invalid();
  if(twice<0)p.reverse();
  return {area:Math.abs(twice)*g.cell*g.cell/2,vertices:p};
}
function split(p){
  const convex=[];
  while(p.length>3){
    const n=p.length;
    if(p.every((b,i)=>side(p[(i+n-1)%n],b,p[(i+1)%n])>=-eps))break;
    const i=p.findIndex((b,i)=>{
      const a=p[(i+n-1)%n],c=p[(i+1)%n];
      if(side(a,b,c)<=eps)return false;
      return !p.some(q=>q!==a&&q!==b&&q!==c&&side(a,b,q)>=-eps&&side(b,c,q)>=-eps&&side(c,a,q)>=-eps);
    });
    if(i<0)invalid();
    convex.push([p[(i+n-1)%n],p[i],p[(i+1)%n]]);
    p.splice(i,1);
  }
  convex.push(p);
  return convex;
}

function clip(poly,a,b){
  const out=[];
  let q=poly.at(-1),prev=side(a,b,q);
  for(const p of poly){
    const next=side(a,b,p);
    if((next<0)!==(prev<0)){
      const t=prev/(prev-next);
      out.push([q[0]+t*(p[0]-q[0]),q[1]+t*(p[1]-q[1])]);
    }
    if(next>=0)out.push(p);
    q=p;prev=next;
  }
  return out;
}

// Each record stores the original node indices, area and the two
// independent barycentric weights at each clipped vertex. Reuse this
// partition while the user changes the design, threshold or offset.
export function partition(g,ring){
  const {w,h,cell}=g;
  if(!(cell>0&&Number.isFinite(cell)&&w>=2&&h>=2&&w*h<=65536))throw Error("Invalid survey grid.");
  const {area,vertices}=polygon(g,ring);
  const faces=[],scale=cell*cell/2;
  let inside=0;
  for(const region of split(vertices)){
    const x=region.map(p=>p[0]),y=region.map(p=>p[1]);
    const i0=Math.max(0,Math.floor(Math.min(...x))),i1=Math.min(w-1,Math.ceil(Math.max(...x)));
    const j0=Math.max(0,Math.floor(Math.min(...y))),j1=Math.min(h-1,Math.ceil(Math.max(...y)));
    for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
      let poly=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]];
      for(let t=0;t<region.length&&poly.length>=3;t++)poly=clip(poly,region[t],region[(t+1)%region.length]);
      if(poly.length<3)continue;
      const k=j*w+i;
      for(const below of [true,false]){
        const a=[i,j],c=[i+1,j+1];
        const tri=below?clip(poly,c,a):clip(poly,a,c);
        for(let t=2;t<tri.length;t++){
          const p=tri[0],q=tri[t-1],r=tri[t],d=side(p,q,r);
          if(d<=eps)continue;
          const m2=d*scale;
          faces.push(k,k+(below?1:w),k+w+1,m2);
          for(const [u,v] of [p,q,r]){
            const dx=u-i,dy=v-j;
            faces.push(Math.abs(dx-dy),Math.min(dx,dy));
          }
          inside+=m2;
          if(faces.length>2500000)throw Error("Simplify this boundary or zoom out.");
        }
      }
    }
  }
  return {area,inside,faces:Float64Array.from(faces)};
}

export function changes(region,values){
  const {faces:f}=region;
  const batch=new Float64Array(f.length/10*4);
  let lo=Infinity,hi=-Infinity,n=0;
  for(let i=0;i<f.length;i+=10){
    const a=values[f[i]],b=values[f[i+1]],c=values[f[i+2]];
    if(!Number.isFinite(a+b+c))continue;
    batch[n++]=f[i+3];
    for(let j=i+4;j<i+10;j+=2){
      const v=a+f[j]*(b-a)+f[j+1]*(c-a);
      batch[n++]=v;lo=Math.min(v,lo);hi=Math.max(v,hi);
    }
  }
  return {triangles:batch.subarray(0,n),min:n?lo:null,max:n?hi:null};
}

export function integrate(kernel,region,values,band=0){
  if(!(Number.isFinite(band)&&band>=0))throw Error("Use a nonnegative sensitivity interval.");
  const {triangles,min,max}=changes(region,values);
  const work=kernel.earthwork(triangles),{area,net}=work;
  const result={...work,min,max,requested:region.area,inside:region.inside,
    covered:Math.min(area/region.area,1),mean:area?net/area:null};
  if(band>0&&area){
    const low=kernel.earthwork(triangles,-band),high=kernel.earthwork(triangles,band);
    result.range={band,cut:[high.cut,low.cut],fill:[low.fill,high.fill],net:[low.net,high.net],
      below:high.cutArea,above:low.fillArea,belowRange:[high.cutArea,low.cutArea]};
  }
  return result;
}


// Union calibrated floor plates without counting overlapping landings
// twice. Slice at every vertex and edge intersection. Within each open
// strip, the low and high edges of every merged interval are affine.
// The resulting trapezoids share edges but have disjoint interiors.
export function slabs(g,rings){
  if(!rings.length)throw Error("No closed deck outlines on this level.");
  const segments=[],xs=new Set();
  for(const ring of rings){
    polygon(g,ring); // Validate each independently, including crossings.
    const edges=[];
    for(let i=0;i<ring.length;i++){
      let a=ring[i],b=ring[(i+1)%ring.length];
      xs.add(a[0]);
      if(a[0]===b[0])continue;
      if(a[0]>b[0])[a,b]=[b,a];
      const y=x=>a[1]+(b[1]-a[1])*((x-a[0])/(b[0]-a[0]));
      edges.push({l:a[0],r:b[0],y});
    }
    segments.push(edges);
  }
  const all=segments.flat();
  if(all.length>512)throw Error("Select a smaller set of decks or trace the work area.");
  for(let i=0;i<all.length;i++)for(let j=0;j<i;j++){
    const a=all[i],b=all[j];
    const l=Math.max(a.l,b.l),r=Math.min(a.r,b.r);
    if(l>=r)continue;
    const u=a.y(l)-b.y(l),v=a.y(r)-b.y(r);
    if(u*v<0)xs.add(l+(r-l)*u/(u-v));
    if(xs.size>2048)throw Error("Simplify the overlapping decks or trace the work area.");
  }
  const x=Array.from(xs).sort((a,b)=>a-b),parts=[];
  for(let i=1;i<x.length;i++){
    const l=x[i-1],r=x[i],m=(l+r)/2;
    if(r-l<1e-9*g.cell)continue;
    const spans=[];
    for(const set of segments){
      const edges=set.filter(e=>e.l<m&&m<e.r).sort((a,b)=>a.y(m)-b.y(m));
      if(edges.length%2)invalid();
      for(let j=0;j<edges.length;j+=2)spans.push([edges[j],edges[j+1]]);
    }
    spans.sort(([a],[b])=>a.y(m)-b.y(m));
    const merged=[];
    for(const [lo,hi] of spans){
      const prev=merged.at(-1);
      if(!prev||lo.y(m)>prev[1].y(m)+eps*g.cell)merged.push([lo,hi]);
      else if(hi.y(m)>prev[1].y(m))prev[1]=hi;
    }
    for(const [a,b] of merged){
      if((b.y(m)-a.y(m))*(r-l)<eps*g.cell*g.cell)continue;
      parts.push([[l,a.y(l)],[r,a.y(r)],[r,b.y(r)],[l,b.y(l)]]);
      if(parts.length>4096)throw Error("Too many deck fragments. Trace the work area.");
    }
  }
  return parts;
}

export function footprintArea(g,rings){
  if(rings.length===1)return partition(g,rings[0]);
  const pieces=slabs(g,rings);
  if(!pieces.length)invalid();
  let area=0,inside=0,n=0;
  const chunks=[];
  for(const p of pieces){
    const result=partition(g,p);
    area+=result.area;inside+=result.inside;
    chunks.push(result.faces);n+=result.faces.length;
    if(n>2500000)throw Error("Simplify the deck outlines or zoom out.");
  }
  const faces=new Float64Array(n);
  let i=0;
  for(const chunk of chunks){faces.set(chunk,i);i+=chunk.length;}
  return {area,inside,faces};
}

export function withinRing(ring,p){
  let hit=false;
  // A section and a grid edge can arrive at the same boundary through
  // different arithmetic. Test distance in metres, including large origins.
  const tol=1e-9+Number.EPSILON*8*Math.max(Math.abs(p[0]),Math.abs(p[1]));
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[j],b=ring[i];
    if(p[0]>=Math.min(a[0],b[0])-tol&&p[0]<=Math.max(a[0],b[0])+tol&&
      p[1]>=Math.min(a[1],b[1])-tol&&p[1]<=Math.max(a[1],b[1])+tol&&
      Math.abs(side(a,b,p))<=tol*Math.hypot(b[0]-a[0],b[1]-a[1]))return true;
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
  }
  return hit;
}
