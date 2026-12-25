// SVG path data. Subpaths stay separate at moveto commands. Curves become
// editable polylines with exact endpoints, including after an implicit close.
import {check,arcPoints,tau,translate,rotate,resize,identity,compose,multiply} from "./vector.js";
import {limit,distance,mid} from "./geometry.js";

const numeric=/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y;
const alphabet=/[a-z]/i;
function reader(text){
  let i=0;
  function more(){
    while(i<text.length&&/[\s,]/.test(text[i]))i++;
    return i<text.length;
  }
  function number(){
    check(more(),"Incomplete SVG coordinates.");
    numeric.lastIndex=i;
    const m=numeric.exec(text);
    check(m&&Number.isFinite(+m[0]),"Invalid SVG number.");
    i=numeric.lastIndex;
    return +m[0];
  }
  function flag(){
    check(more()&&/[01]/.test(text[i]),"Invalid SVG arc flag.");
    return +text[i++];
  }
  function command(){
    return more()&&alphabet.test(text[i])?text[i++]:null;
  }
  return {number,more,flag,command};
}

export function numbers(text,max=limit.segments*2+2){
  const {more,number}=reader(text);
  const list=[];
  while(more()){
    check(list.length<max,"Too many SVG values.");
    list.push(number());
  }
  return list;
}

export function transformList(text){
  let pos=0,out=identity;
  const expr=/[\s,]*([a-z]+)\s*\(([^()]*)\)/iy;
  text=text.trim();
  while(pos<text.length){
    expr.lastIndex=pos;
    const m=expr.exec(text);
    check(m,"Invalid SVG transform.");
    const args=numbers(m[2],6),[a,b,c]=args,n=args.length;
    let matrix;
    switch(m[1]){
      case "translate":if(n===1||n===2)matrix=translate(a,b||0);break;
      case "scale":if(n===1||n===2)matrix=resize(a,b);break;
      case "rotate":{
        const r=rotate(a*Math.PI/180);
        if(n===1)matrix=r;
        if(n===3)matrix=compose(translate(b,c),r,translate(-b,-c));
        break;
      }
      case "skewX":if(n===1)matrix=[1,0,Math.tan(a*Math.PI/180),1,0,0];break;
      case "skewY":if(n===1)matrix=[1,Math.tan(a*Math.PI/180),0,1,0,0];break;
      case "matrix":if(n===6)matrix=args;break;
    }
    check(matrix,"Unsupported SVG transform.");
    out=multiply(out,matrix);
    pos=expr.lastIndex;
  }
  return out;
}

// Endpoint to centre conversion from the SVG elliptical arc implementation notes.
function endpointArc(a,b,rx,ry,deg,large,sweep,push){
  if(a[0]===b[0]&&a[1]===b[1])return;
  if(rx===0||ry===0){push(b);return;}
  rx=Math.abs(rx);ry=Math.abs(ry);
  const phi=deg*Math.PI/180,c=Math.cos(phi),s=Math.sin(phi);
  const dx=(a[0]-b[0])/2,dy=(a[1]-b[1])/2;
  const x=c*dx+s*dy,y=-s*dx+c*dy;
  const k=Math.max(1,Math.hypot(x/rx,y/ry));
  rx*=k;ry*=k;
  const lambda=(x/rx)**2+(y/ry)**2;
  const q=(large===sweep?-1:1)*Math.sqrt(Math.max(0,1/lambda-1));
  const u=q*rx*y/ry,v=-q*ry*x/rx;
  const origin=[c*u-s*v+(a[0]+b[0])/2,s*u+c*v+(a[1]+b[1])/2];
  const t=Math.atan2((y-v)/ry,(x-u)/rx);
  let dt=Math.atan2((-y-v)/ry,(-x-u)/rx)-t;
  if(!sweep&&dt>0)dt-=tau;
  if(sweep&&dt<0)dt+=tau;
  const pts=arcPoints(origin,[c*rx,s*rx],[-s*ry,c*ry],t,dt);
  pts.slice(1,-1).forEach(push);push(b);
}

function cubic(a,b,c,d,push){
  const tolerance=(distance(a,b)+distance(b,c)+distance(c,d))*.0004;
  function split(a,b,c,d,depth){
    // The two interior controls bound deviation from the chord.
    const e=Math.hypot(3*b[0]-2*a[0]-d[0],3*b[1]-2*a[1]-d[1]);
    const f=Math.hypot(3*c[0]-2*d[0]-a[0],3*c[1]-2*d[1]-a[1]);
    if(depth>=8||Math.max(e,f)<=3*tolerance){push(d);return;}
    const ab=mid(a,b),bc=mid(b,c),cd=mid(c,d),u=mid(ab,bc),v=mid(bc,cd),w=mid(u,v);
    split(a,ab,u,w,depth+1);split(w,v,cd,d,depth+1);
  }
  split(a,b,c,d,0);
}

export function svgPath(text,emit){
  const {more,number,flag,command}=reader(text);
  let cmd=null,p=[0,0],start=null,points=[],lastC=null,lastQ=null;
  const push=q=>{
    check(points.length<=limit.segments,"SVG path is too large.");
    points.push(q);p=q;
  };
  const end=()=>{if(points.length>=2)emit(points);points=[];};
  const mirror=q=>q?[2*p[0]-q[0],2*p[1]-q[1]]:p;
  while(more()){
    cmd=command()||cmd;
    check(cmd,"Invalid SVG path command.");
    const op=cmd.toUpperCase(),rel=cmd!==op;
    const pair=()=>[number()+(rel?p[0]:0),number()+(rel?p[1]:0)];
    if(op!=="M"){
      check(start,"Start an SVG path with M.");
      if(points.length===0)push(p);
    }
    let c=null,q=null;
    switch(op){
      case "M":end();start=pair();push(start);cmd=rel?"l":"L";break;
      case "L":push(pair());break;
      case "H":push([number()+(rel?p[0]:0),p[1]]);break;
      case "V":push([p[0],number()+(rel?p[1]:0)]);break;
      case "C":case "S":{
        const a=op==="S"?mirror(lastC):pair();
        c=pair();cubic(p,a,c,pair(),push);break;
      }
      case "T":case "Q":{
        q=op==="T"?mirror(lastQ):pair();
        const b=pair(),mix=r=>[(2*q[0]+r[0])/3,(2*q[1]+r[1])/3];
        cubic(p,mix(p),mix(b),b,push);break;
      }
      case "A":{
        const rx=number(),ry=number(),angle=number(),large=flag(),sweep=flag();
        endpointArc(p,pair(),rx,ry,angle,large,sweep,push);break;
      }
      case "Z":push(start);end();cmd=null;break;
      default:throw Error("Unsupported SVG path command.");
    }
    lastC=c;lastQ=q;
  }
  end();
}
