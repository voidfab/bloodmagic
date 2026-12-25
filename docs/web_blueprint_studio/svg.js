// Treat SVG as a source of coordinates only. Never insert the document,
// follow a URL, import a style or run an event handler.
import {roles,rect} from "./geometry.js";
import {VectorSheet,resize,translate,compose,multiply,arcPoints,check,tau} from "./vector.js";
import {numbers,svgPath,transformList} from "./svg-path.js";

const phys={in:.0254,cm:.01,mm:.001,pt:.0254/72,pc:.0254/6,q:.00025};
function length(s){
  const m=/^([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*(mm|cm|q|in|pt|pc|px)?$/i.exec((s||"").trim());
  return m&&Number.isFinite(+m[1])?{value:+m[1],unit:m[2]?.toLowerCase()}:null;
}
const attr=(el,k)=>el.getAttribute(k)||"";
function num(el,k,alt=0){
  if(!el.hasAttribute(k))return alt;
  const n=length(attr(el,k));
  check(n,"Use numeric SVG lengths for "+k+".");
  return n.value*(phys[n.unit]?phys[n.unit]*96/.0254:1);
}
function viewBox(el){
  if(!el.hasAttribute("viewBox"))return null;
  const q=numbers(attr(el,"viewBox"),4);
  check(q.length===4&&q[2]>0&&q[3]>0,"Invalid SVG viewBox.");
  return q;
}
function viewport(el,[x,y,w,h],width,height){
  let sx=width/w,sy=height/h;
  const align=attr(el,"preserveAspectRatio")||"xMidYMid meet";
  if(!align.startsWith("none"))sx=sy=(align.includes("slice")?Math.max:Math.min)(sx,sy);
  const dx=(width-w*sx)*(align.includes("xMax")?1:align.includes("xMid")?.5:0);
  const dy=(height-h*sy)*(align.includes("YMax")?1:align.includes("YMid")?.5:0);
  return compose(translate(dx,dy),resize(sx,sy),translate(-x,-y));
}

function rectangle(el){
  const x=num(el,"x"),y=num(el,"y"),w=num(el,"width"),h=num(el,"height");
  if(w<=0||h<=0)return [];
  const rx=Math.min(w/2,num(el,"rx",num(el,"ry"))),ry=Math.min(h/2,num(el,"ry",num(el,"rx")));
  if(rx<=0||ry<=0)return rect(x,y,x+w,y+h);
  const result=[];
  for(const [u,v,i] of [[x+w-rx,y+ry,-1],[x+w-rx,y+h-ry,0],[x+rx,y+h-ry,1],[x+rx,y+ry,2]])
    result.push(...arcPoints([u,v],[rx,0],[0,ry],i*tau/4,tau/4));
  return [...result,result[0]];
}

export function readSVG(text,name="drawing.svg"){
  check(!/<!entity\b/i.test(text),"SVG entity declarations are unsupported.");
  const xml=new DOMParser().parseFromString(text,"image/svg+xml");
  const root=xml.documentElement;
  check(root.localName==="svg"&&!xml.getElementsByTagName("parsererror").length,"Invalid SVG document.");
  const out=new VectorSheet(name);
  const view=viewBox(root),w=length(attr(root,"width")),h=length(attr(root,"height"));
  const mw=w?.value*phys[w?.unit],mh=h?.value*phys[h?.unit];
  const saved=num(root,"data-bm-scale");
  check(!saved||saved>=1e-10&&saved<=1e8);
  let scale=saved||0,origin=[0,0],matrix=resize(1,-1);
  if(!saved){
    if(view){
      const ratio=Math.min(mw>0?mw/view[2]:Infinity,mh>0?mh/view[3]:Infinity);
      scale=isFinite(ratio)?ratio:0;
      if(mw>0&&mh>0&&scale)matrix=multiply(matrix,viewport(root,view,mw/scale,mh/scale));
      else matrix=multiply(matrix,translate(-view[0],-view[1]));
      origin=[0,-(mh>0&&scale?mh/scale:view[3])];
    }else{
      if(mw>0||mh>0)scale=.0254/96;
      if(h)origin=[0,-num(root,"height")];
    }
  }
  const ids=new Map();
  for(const el of xml.querySelectorAll("[id]"))if(!ids.has(el.id))ids.set(el.id,el);
  const stack=new Set();
  function visit(el,parent,layer,depth=0,use=null){
    out.visit(depth);
    const tag=el.localName;
    if(["defs","metadata","title","desc","clipPath","mask","pattern","marker","linearGradient","radialGradient"].includes(tag))return;
    if(tag==="symbol"&&!use)return;
    if(["none"].includes(attr(el,"display"))||attr(el,"visibility")==="hidden"||
       /(?:^|;)\s*(display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(attr(el,"style")))return;
    let m=multiply(parent,transformList(attr(el,"transform")));
    const group=tag==="g"||tag==="symbol";
    const l=attr(el,"data-layer")||(group&&(attr(el,"inkscape:label")||attr(el,"aria-label")||el.id))||layer;
    const role=roles.includes(attr(el,"data-profile"))?attr(el,"data-profile"):"frame";
    const extra={};
    if(role==="brace"){
      extra.start=num(el,"data-start",0);extra.end=num(el,"data-end",1);
      check([extra.start,extra.end].every(n=>n>=0&&n<=1));
    }
    const add=p=>out.add(p,l,m,role,extra);
    switch(tag){
      case "svg":case "g":case "symbol":{
        if(tag==="svg"&&el!==root)m=multiply(m,translate(num(el,"x"),num(el,"y")));
        const vb=el!==root&&viewBox(el);
        if(vb){
          const u=use||el;
          m=multiply(m,viewport(el,vb,num(u,"width",vb[2]),num(u,"height",vb[3])));
        }
        for(const child of el.children)visit(child,m,l,depth+1);
        break;
      }
      case "use":{
        const ref=attr(el,"href")||attr(el,"xlink:href"),target=ref[0]==="#"&&ids.get(ref.slice(1));
        if(!target||stack.has(target)){out.skip("unresolved references");return;}
        stack.add(target);
        visit(target,multiply(m,translate(num(el,"x"),num(el,"y"))),l,depth+1,el);
        stack.delete(target);break;
      }
      case "line":add([[num(el,"x1"),num(el,"y1")],[num(el,"x2"),num(el,"y2")]]);break;
      case "rect":add(rectangle(el));break;
      case "ellipse":case "circle":{
        const center=[num(el,"cx"),num(el,"cy")],r=num(el,"r");
        if(role==="post"){add([center]);break;}
        const a=num(el,"rx",r),b=num(el,"ry",r);
        if(a>0&&b>0)add(arcPoints(center,[a,0],[0,b],0,tau));
        break;
      }
      case "polyline":case "polygon":{
        const list=numbers(attr(el,"points"));
        check(list.length%2===0,"Incomplete SVG point list.");
        const pts=[];
        for(let k=0;k<list.length;k+=2)pts.push([list[k],list[k+1]]);
        if(tag==="polygon"&&pts.length)pts.push(pts[0]);
        add(pts);break;
      }
      case "path":svgPath(attr(el,"d"),add);break;
      default:out.skip(tag.slice(0,32));
    }
  }
  visit(root,matrix,"Drawing");
  return out.finish(scale,saved?"Registered plan":scale?"SVG physical size":"Unitless SVG",origin);
}
