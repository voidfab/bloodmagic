// 2D model space from an ASCII DXF. Keep native units and the drawing's
// shared coordinate origin so separately exported floors can register directly.
import {VectorSheet,identity,arcPoints,tau,compose,translate,resize,rotate,check} from "./vector.js";
import {limit} from "./geometry.js";

const survey=1200/3937;
const scales=[0,.0254,.3048,1609.344,.001,.01,1,1000,2.54e-8,2.54e-5,.9144,
  1e-10,1e-9,1e-6,.1,10,100,0,0,0,0,survey,survey/12,survey*3,survey*5280];
const names=["unitless","inches","feet","miles","millimetres","centimetres","metres","kilometres",
  "microinches","mils","yards","angstroms","nanometres","microns","decimetres","decametres",
  "hectometres",null,null,null,null,"US survey feet","US survey inches","US survey yards","US survey miles"];
const num=s=>{
  check(typeof s==="number"||s&&/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(s),"Invalid DXF number.");
  check(Number.isFinite(+s));return +s;
};
const get=(rec,code,alt)=>rec.pairs.find(p=>p[0]===code)?.[1]??alt;
const val=(rec,code,alt)=>num(get(rec,code,alt));
const xy=(rec,code=10)=>[val(rec,code),val(rec,code+10)];
const rad=degrees=>degrees*Math.PI/180;

function records(text){
  check(!text.includes("\0")&&!text.startsWith("AutoCAD Binary"),"Use ASCII DXF. Export a text DXF from the drawing application.");
  const lines=text.replace(/^\ufeff/,"").trimEnd().split(/\r\n?|\n/);
  check(lines.length%2===0&&lines.length<3300000,"Invalid or oversized DXF group list.");
  const sections=new Map();
  let current=null,list=null;
  for(let i=0;i<lines.length;i+=2){
    const k=lines[i].trim(),value=lines[i+1].trim();
    check(/^-?\d+$/.test(k),"Expected DXF group codes and values on alternate lines.");
    const key=Number(k);
    if(key===999)continue;
    if(key===0){
      const kind=value.toUpperCase();
      if(kind==="ENDSEC"){list=null;current=null;continue;}
      if(kind==="EOF")break;
      if(kind==="SECTION"){
        check(lines[i+2]?.trim()==="2","Missing DXF section name.");
        const section=lines[i+3].trim().toUpperCase();
        list=[];sections.set(section,list);i+=2;
      }
      current={kind,pairs:[]};
      list?.push(current);
    }else if(current)current.pairs.push([key,value]);
  }
  return sections;
}

function vertices(rec){
  const verts=[];
  for(const [key,value] of rec.pairs){
    if(key===10)verts.push([num(value),null,0]);
    if(key===20&&verts.length)verts.at(-1)[1]=num(value);
    if(key===42&&verts.length)verts.at(-1)[2]=num(value);
  }
  check(verts.every(p=>p[1]!=null),"Incomplete DXF vertex.");
  return verts;
}

function polyline(verts,loop){
  if(!verts.length)return [];
  const points=[verts[0].slice(0,2)];
  for(let i=0;i<verts.length-(loop?0:1);i++){
    const [x,y,f]=verts[i],[u,v]=verts[(i+1)%verts.length];
    if(Math.abs(f)>1e-10&&(x!==u||y!==v)){
      // Bulge is tan(sweep / 4). The signed centre offset is along
      // the left normal to the chord. Negative arcs run clockwise.
      const k=(1-f*f)/(4*f);
      const a=(x+u)/2-k*(v-y),b=(y+v)/2+k*(u-x);
      const arc=arcPoints([a,b],[x-a,y-b],[b-y,x-a],0,4*Math.atan(f));
      points.push(...arc.slice(1,-1));
    }
    points.push([u,v]);
    check(points.length<=limit.segments+1,"Polyline exceeds the span limit.");
  }
  return points;
}

// Rational B-spline evaluation in homogeneous coordinates. Sample each
// nonempty knot span separately to retain corners at repeated knots.
function spline(rec){
  const degree=val(rec,71),p=vertices(rec);
  const knots=rec.pairs.filter(a=>a[0]===40).map(a=>num(a[1]));
  const weights=rec.pairs.filter(a=>a[0]===41).map(a=>num(a[1]));
  if(!Number.isInteger(degree)||degree<1||degree>10||p.length<=degree||knots.length!==p.length+degree+1||
      knots.some((t,i)=>i&&t<knots[i-1])||weights.length&&weights.length!==p.length)return null;
  const answer=[];
  for(let i=degree;i<p.length;i++){
    const a=knots[i],b=knots[i+1];
    if(a===b)continue;
    const n=degree===1?1:24;
    check(answer.length+n<=limit.segments+1,"Spline exceeds the span limit.");
    for(let j=answer.length?1:0;j<=n;j++){
      const t=a+(b-a)*j/n,cs=[];
      for(let k=i-degree;k<=i;k++){
        const [x,y]=p[k],w=weights[k]??1;
        cs.push([x*w,y*w,w]);
      }
      for(let r=1;r<=degree;r++)for(let k=degree;k>=r;k--){
        const m=k+i-degree,d=knots[m+degree-r+1]-knots[m],alpha=d?(t-knots[m])/d:0;
        for(let c=0;c<3;c++)cs[k][c]=cs[k-1][c]*(1-alpha)+cs[k][c]*alpha;
      }
      const [x,y,w]=cs.at(-1);
      answer.push([x/w,y/w]);
    }
  }
  return answer;
}

// Some drafting tools store only fit points. Use chord length and natural
// end conditions as a preview and disclose the interpolation on import.
function interpolate(rec){
  const a=rec.pairs.filter(([k])=>k===11).map(([,s])=>num(s));
  const b=rec.pairs.filter(([k])=>k===21).map(([,s])=>num(s));
  if(!a.length||a.length!==b.length||a.length<2||a.length>5001)return null;
  const n=a.length-1,h=[];
  for(let i=0;i<n;i++){
    h[i]=Math.hypot(a[i+1]-a[i],b[i+1]-b[i]);
    if(!(h[i]>0))return null;
  }
  const curve=values=>{
    const top=[0],d=[0];
    for(let i=1;i<n;i++){
      const k=2*(h[i]+h[i-1])-h[i-1]*top[i-1];
      const change=(values[i+1]-values[i])/h[i]-(values[i]-values[i-1])/h[i-1];
      top[i]=h[i]/k;
      d[i]=(6*change-h[i-1]*d[i-1])/k;
    }
    d[n]=0;
    for(let i=n-1;i>0;i--)d[i]-=top[i]*d[i+1];
    return (i,t)=>{
      const u=1-t;
      return u*values[i]+t*values[i+1]+h[i]**2*((u**3-u)*d[i]+(t**3-t)*d[i+1])/6;
    };
  };
  const x=curve(a),y=curve(b),points=[[a[0],b[0]]];
  for(let i=0;i<n;i++)for(let j=1;j<=24;j++)points.push([x(i,j/24),y(i,j/24)]);
  return points;
}

export function readDXF(text,name="drawing.dxf"){
  const sections=records(text),entities=sections.get("ENTITIES");
  check(entities,"Missing DXF ENTITIES section.");
  const header=sections.get("HEADER")?.[0]?.pairs||[];
  const idx=header.findIndex(([key,v])=>key===9&&v==="$INSUNITS");
  const unit=idx>=0&&header[idx+1]?.[0]===70?num(header[idx+1][1]):0;
  const out=new VectorSheet(name),blocks=new Map(),hidden=new Set();
  let block=null,fitCount=0;
  for(const rec of sections.get("BLOCKS")||[]){
    if(rec.kind==="BLOCK"){
      block={items:[],base:[val(rec,10,0),val(rec,20,0)]};
      blocks.set(get(rec,2,"").toUpperCase(),block);
    }else if(rec.kind==="ENDBLK")block=null;
    else block?.items.push(rec);
  }
  for(const rec of sections.get("TABLES")||[]){
    if(rec.kind==="LAYER"&&(val(rec,62,7)<0||val(rec,70,0)&1))hidden.add(get(rec,2,""));
  }
  function read(list,parent,layer,stack){
    for(let i=0;i<list.length;i++){
      const rec=list[i],kind=rec.kind;
      out.visit(stack.length);
      if(["SECTION","VERTEX","ATTRIB","ATTDEF","SEQEND"].includes(kind))continue;
      if(val(rec,67,0)===1||val(rec,60,0)===1){out.skip("paper or hidden");continue;}
      const raw=get(rec,8,"0"),l=raw==="0"?layer:raw;
      if(val(rec,210,0)!==0||val(rec,220,0)!==0){out.skip("tilted entities");continue;}
      const flip=val(rec,230,1)<0&&["INSERT","ARC","CIRCLE","LWPOLYLINE","POLYLINE","SOLID"].includes(kind);
      const m=flip?compose(parent,resize(-1,1)):parent;
      const add=(points,role="frame")=>out.add(points,l,m,role);
      switch(kind){
        case "LINE":add([xy(rec),xy(rec,11)]);break;
        case "POINT":add([xy(rec)],"post");break;
        case "LWPOLYLINE":{
          const vs=vertices(rec);
          check(val(rec,90,vs.length)===vs.length,"Incomplete DXF polyline.");
          add(polyline(vs,!!(val(rec,70,0)&1)));break;
        }
        case "POLYLINE":{
          const flags=val(rec,70,0);
          if(flags&(16|64)){out.skip("meshes");break;}
          const points=[];
          while(list[i+1]?.kind==="VERTEX"){
            const v=list[++i];points.push([...xy(v),val(v,42,0)]);
          }
          add(polyline(points,!!(flags&1)));break;
        }
        case "ARC":case "CIRCLE":case "ELLIPSE":{
          const ellipse=kind==="ELLIPSE",r=val(rec,40);
          check(r>0,"Invalid DXF radius or axis ratio.");
          const u=ellipse?xy(rec,11):[r,0],v=ellipse?[-u[1]*r,u[0]*r]:[0,r];
          const t=ellipse?val(rec,41,0):rad(val(rec,50,0));
          const end=ellipse?val(rec,42,tau):rad(val(rec,51,360));
          const sweep=((end-t)%tau+tau)%tau||tau;
          add(arcPoints(xy(rec),u,v,t,sweep));break;
        }
        case "SOLID":case "TRACE":add([xy(rec),xy(rec,11),xy(rec,13),xy(rec,12),xy(rec)],"deck");break;
        case "SPLINE":{
          let pts=spline(rec);
          if(!pts&&get(rec,10)===undefined){
            pts=interpolate(rec);
            if(pts)fitCount++;
          }
          if(pts?.length)add(pts);else out.skip("unresolved splines");
          break;
        }
        case "INSERT":{
          const key=get(rec,2,"").toUpperCase(),item=blocks.get(key);
          if(!item||stack.includes(key)){out.skip("unresolved blocks");break;}
          const [x,y]=xy(rec),[a,b]=item.base;
          const cols=val(rec,70,1),rows=val(rec,71,1);
          check([cols,rows].every(n=>Number.isInteger(n)&&n>=1)&&cols*rows<=limit.strokes,
            "Invalid DXF block array.");
          const base=compose(m,translate(x,y),rotate(rad(val(rec,50,0))));
          const stretch=compose(resize(val(rec,41,1),val(rec,42,1)),translate(-a,-b));
          const dx=val(rec,44,0),dy=val(rec,45,0);
          for(let c=0;c<cols;c++)for(let r=0;r<rows;r++){
            out.visit(stack.length);
            read(item.items,compose(base,translate(c*dx,r*dy),stretch),l,[...stack,key]);
          }
          break;
        }
        default:out.skip(kind.slice(0,32));
      }
    }
  }
  read(entities,identity,"0",[]);
  for(const l of out.floor.layers)if(hidden.has(l.name))l.visible=false;
  const result=out.finish(scales[unit]||0,"DXF · "+(names[unit]||"unspecified units"));
  if(fitCount)result.note="Interpolated "+fitCount+" fit-point spline"+(fitCount===1?"":"s")+". Check the curve against the source.";
  return result;
}
