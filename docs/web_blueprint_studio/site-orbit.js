// A registered 3D model, its local metric basis on Web Mercator, and the
// orthographic camera. The same matrix transforms tile pixels and members.
import {world,ll} from "../web_map_studio/tile-source.js";
import {clamp,code,closed} from "./geometry.js";
import {mono} from "../web_map_studio/atlas.js";

const wrap=x=>x-Math.round(x);
const degrees=180/Math.PI;
const cap=85.0511287798066;
export function mapBasis(kernel,pos){
  // Symmetric metre offsets sample the east and north scales independently.
  // Web Mercator preserves the spherical scale, WGS 84 is ellipsoidal.
  const xy=Float64Array.of(-5,0,0,5,0,0,0,-5,0,0,5,0);
  const p=kernel.locate(xy,{...pos,x:0,y:0,bearing:0});
  const q=i=>world([p[i*3],p[i*3+1]]);
  const east=10/wrap(q(1)[0]-q(0)[0]);
  // If the poleward sample falls outside the map, use the inner half.
  const centre=world([pos.lon,pos.lat]);
  const north=p[10]>cap?5/(q(2)[1]-centre[1]):p[7]<-cap?5/(centre[1]-q(3)[1]):10/(q(2)[1]-q(3)[1]);
  if(!(east>0&&north>0&&Number.isFinite(east+north)))throw Error("The site is outside the map.");
  return {east,north,origin:centre};
}

function groundPoints(kernel,pos,xyz,basis){
  const {origin,east,north}=basis;
  // Use the Z=0 projection for both ends of a post. Height is along the
  // project vertical, not the normal at each vertex of the ground polygon.
  const at=new Float64Array(xyz);
  for(let i=2;i<at.length;i+=3)at[i]=0;
  const pairs=kernel.locate(at,pos);
  for(let i=0;i<pairs.length;i+=3){
    if(Math.abs(pairs[i+1])>cap)throw Error("The structure crosses the Web Mercator latitude limit.");
    const [x,y]=world([pairs[i],pairs[i+1]]);
    pairs[i]=wrap(x-origin[0])*east;
    pairs[i+1]=(origin[1]-y)*north;
    pairs[i+2]=xyz[i+2];
  }
  return pairs;
}

export function siteModel(kernel,rows,pos){
  if(!rows.length||rows.some(r=>!r.l.calibrated))throw Error("Show calibrated levels for 3D.");
  const basis=mapBasis(kernel,pos);
  const layers=[];
  let l=Infinity,t=-Infinity,r=-Infinity,b=Infinity,low=Infinity,high=-Infinity;
  for(const row of rows){
    const {g}=row;
    const xyz=groundPoints(kernel,pos,g.xyz,basis);
    for(let j=0;j<xyz.length;j+=3){
      l=Math.min(l,xyz[j]);r=Math.max(r,xyz[j]);
      b=Math.min(b,xyz[j+1]);t=Math.max(t,xyz[j+1]);
      low=Math.min(low,xyz[j+2]);high=Math.max(high,xyz[j+2]);
    }
    const decks=[];
    // Each ring shares the exact vertices of its lifted member edges.
    const first=new Map();
    for(let i=0;i<g.edges;i++)if(!first.has(g.owners[i]))first.set(g.owners[i],i);
    for(const p of g.paths){
      if(p.role!=="deck"||!closed(p.points)||!first.has(p.id))continue;
      const from=first.get(p.id);
      let end=from;
      while(g.owners[end]===p.id)end++;
      if(end-from>=3)decks.push({from,end});
    }
    layers.push({...row,xyz,decks});
  }
  layers.sort((a,b)=>a.l.z-b.l.z||a.i-b.i);
  const cx=(l+r)*.5,cy=(b+t)*.5;
  const middle=(high+low)*.5,radius=Math.max(.25,Math.hypot(r-l,t-b)*.5);
  const fx=basis.origin[0]+cx/basis.east;
  const focus=ll([fx-Math.floor(fx),basis.origin[1]-cy/basis.north]);
  return {kernel,basis,layers,focus,radius,middle,low,high};
}

export function fitSite(model,cam){
  const {basis,radius,low,high,focus}=model;
  const span=2*Math.hypot(radius,(high-low)/2);
  const k=Math.max(.01,Math.min(cam.w*.73/(2*radius),cam.h*.76/span));
  cam.set(focus,Math.min(23,Math.log2(k*basis.east/256)));
}

export function orbitFrame(model,cam,az,el){
  const {kernel,basis,middle}=model;
  const m=kernel.project3d(Float64Array.of(1,0,0,0,1,0,0,0,1),az,el);
  const k=cam.scale/basis.east,ratio=basis.north/basis.east;
  const [a,b,c,d]=[m[0],m[1],-m[3]*ratio,-m[4]*ratio];
  const det=a*d-b*c;
  const inverse=(x,y)=>[(d*x-c*y)/det,(a*y-b*x)/det];
  const w=cam.w,h=cam.h;
  const cy=h/2-middle*k*m[7];
  const dx=wrap(basis.origin[0]-cam.x)*cam.scale,dy=(basis.origin[1]-cam.y)*cam.scale;
  const x=w/2+a*dx+c*dy,y=cy+b*dx+d*dy;
  // Bound all four viewport corners after the inverse ground transform.
  const width=Math.ceil((Math.abs(d)*w+Math.abs(c)*h)/det)+2;
  const height=Math.ceil((Math.abs(a)*h+Math.abs(b)*w)/det)+2;
  const [sx,sy]=inverse(0,h/2-cy);
  const origin=[cam.x+sx/cam.scale,cam.y+sy/cam.scale];
  return {k,x,y,m,cy,a,b,c,d,az,el,width,height,origin,inverse};
}
function stroke(c,path,color,width){
  c.strokeStyle=color;c.lineWidth=width;c.stroke(path);
}
function deckPath(layer,data){
  const path=new Path2D();
  for(const {from,end} of layer.decks){
    path.moveTo(data[from*6],data[from*6+1]);
    for(let j=from*6;j<end*6;j+=6)path.lineTo(data[j+3],data[j+4]);
    path.closePath();
  }
  return path;
}
function prepare(model,f){
  for(const l of model.layers){
    if(l.az===f.az&&l.el===f.el)continue;
    const p=l.projected=model.kernel.project3d(l.xyz,f.az,f.el,l.projected);
    l.az=f.az;l.el=f.el;
    const main=l.main=new Path2D(),detail=l.detail=new Path2D();
    l.fill=deckPath(l,p);
    for(let i=0;i<l.g.edges;i++){
      const j=i*6,pen=(l.l.strokes[l.g.owners[i]]?.detail??true)?detail:main;
      pen.moveTo(p[j],p[j+1]);pen.lineTo(p[j+3],p[j+4]);
    }
  }
}
function shadows(c,model,f){
  const {m}=f;
  // Cast a fixed directional shadow onto the Z=0 map to make lifts legible.
  for(const layer of model.layers){
    const q=layer.xyz,xy=layer.projected;
    const shade=layer.shade??=new Float64Array(q.length);
    for(let i=0;i<q.length;i+=3){
      const z=Math.max(0,q[i+2]),x=q[i]-.46*z,y=q[i+1]+.32*z;
      shade[i]=m[0]*x+m[3]*y;
      shade[i+1]=m[1]*x+m[4]*y;
    }
    c.fillStyle="#02060870";c.fill(deckPath(layer,shade),"evenodd");
    c.beginPath();
    for(let i=0;i<xy.length;i+=6){
      c.moveTo(shade[i],shade[i+1]);c.lineTo(shade[i+3],shade[i+4]);
    }
    c.strokeStyle="#03070a85";c.lineWidth=1.55/f.k;c.stroke();
  }
}
function levelMarks(c,w,h,f,layers,active){
  // Reserve the current level's label before packing its neighbours.
  const marks=[];
  const ordered=layers.slice().sort((a,b)=>(b.i===active)-(a.i===active));
  c.save();c.textAlign="right";c.textBaseline="middle";c.font="10px "+mono;
  for(const row of ordered){
    const p=row.projected;
    let x=Infinity,y=0;
    for(let i=0;i<p.length;i+=3){
      if(p[i]<x||p[i]===x&&p[i+1]>y){x=p[i];y=p[i+1];}
    }
    const a=f.x+f.k*x-7,b=f.y+f.k*y;
    if(b<67||b>h-42||a<58||a>w-34)continue;
    const full=code(row.i)+"   "+Number(row.l.z.toFixed(3))+" m";
    const label=a>=128?full:code(row.i);
    const width=c.measureText(label).width+14;
    if(marks.some(m=>Math.abs(m.y-b)<20&&a-width-18<m.right&&a+5>m.left))continue;
    marks.push({left:a-width-18,right:a+5,y:b});
    const ink=row.i===active?"#ff8d58":"#bbd1da";
    c.fillStyle="#090e12ee";c.fillRect(a-width-15,b-9,width,18);
    c.fillStyle=ink;c.fillText(label,a-22,b+.5);
    c.strokeStyle=ink;c.lineWidth=1;
    c.beginPath();c.moveTo(a-15,b);c.lineTo(a+5,b);c.stroke();
  }
  c.restore();
}

export function drawStructure(c,w,h,model,f,active,sheet=false){
  prepare(model,f);
  c.fillStyle=sheet?"#030b1055":"#030b108c";c.fillRect(0,0,w,h);
  c.save();c.translate(f.x,f.y);c.scale(f.k,f.k);
  c.lineJoin="round";c.lineCap="round";
  shadows(c,model,f);
  const chosen=model.layers.find(l=>l.i===active);
  for(const l of model.layers){
    const on=l===chosen;
    c.fillStyle=on?"#b1491c80":"#1e3039a8";
    c.fill(l.fill,"evenodd");
    stroke(c,l.main,"#06111ac7",3.05/f.k);
    stroke(c,l.detail,"#06111acd",2/f.k);
    stroke(c,l.detail,on?"#ffaf72":"#a5cdd686",.97/f.k);
    stroke(c,l.main,on?"#ff944d":"#c7e4ecdb",(on?1.7:1.18)/f.k);
  }
  if(chosen)stroke(c,chosen.main,"#ff824ae0",1.32/f.k);
  c.restore();
  if(w>420)levelMarks(c,w,h,f,model.layers,active);
}

export function orbitText(f){
  return ((Math.round(f.az*degrees)%360+360)%360)+"° AZ  /  "+
    Math.round(f.el*degrees)+"° EL";
}

// Pick actual projected edges rather than the bounding box of a whole floor.
export function pickStructure(model,f,x,y,r){
  const u=(x-f.x)/f.k,v=(y-f.y)/f.k;
  let best=(r/f.k)**2,id=-1,depth=-Infinity;
  for(const row of model.layers){
    const p=row.projected;
    if(!p)continue;
    for(let i=0;i<p.length;i+=6){
      const dx=p[i+3]-p[i],dy=p[i+4]-p[i+1];
      const t=clamp(((u-p[i])*dx+(v-p[i+1])*dy)/(dx*dx+dy*dy||1),0,1);
      const dist=(u-p[i]-t*dx)**2+(v-p[i+1]-t*dy)**2;
      const z=p[i+2]+t*(p[i+5]-p[i+2]);
      if(dist<best-1e-9||Math.abs(dist-best)<=1e-9&&z>=depth){id=row.i;depth=z;best=dist;}
    }
  }
  return id;
}
