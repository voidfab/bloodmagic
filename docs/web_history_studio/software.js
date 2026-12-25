import {surfaceMesh} from "./mesh.js";
import {clamp} from "../web_strata_studio/geometry.js";

// Software fallback for browsers without WebGL 2. Reuse the same facets,
// camera, light and masks. Cache the two projected sides so dragging a
// divider only copies pixels. No screenshot or external service is needed.
function project(v,src,skirt){
  const [a,b,c,d,e,f,g,h,j]=v.camera,scale=v.zoom*v.ratio;
  const out=new Float32Array(src.length/2);
  for(let i=0,p=0;i<src.length;i+=6,p+=3){
    const x=src[i],y=src[i+1],z=skirt&&src[i+3]?-.036:src[i+2]*v.zScale;
    out[p]=v.cx*v.ratio+scale*(a*x+b*y+c*z);
    out[p+1]=v.cy*v.ratio+scale*(d*x+e*y+f*z);
    out[p+2]=g*x+h*y+j*z;
  }
  return out;
}

function raster(f,src,i,j,k){
  const {pos,width,height,pixels,depth,early,delta,skirt,interval}=f;
  const x=pos[i],y=pos[i+1],z=pos[i+2],t=pos[j],r=pos[j+1],u=pos[k],v=pos[k+1];
  const ax=t-x,ay=r-y,bx=u-x,by=v-y,det=ax*by-ay*bx;
  if(Math.abs(det)<1e-9)return;
  const l=Math.max(0,Math.ceil(Math.min(x,t,u)-.5)),right=Math.min(width-1,Math.max(x,t,u)-.5);
  const top=Math.max(0,Math.ceil(Math.min(y,r,v)-.5)),bottom=Math.min(height-1,Math.max(y,r,v)-.5);
  if(l>right||top>bottom)return;
  const az=pos[j+2]-z,bz=pos[k+2]-z;
  i*=2;j*=2;k*=2;
  const value=src[i+3],av=src[j+3]-value,bv=src[k+3]-value;
  const dz=src[i+4],ad=src[j+4]-dz,bd=src[k+4]-dz;
  const valid=src[i+5]&&src[j+5]&&src[k+5];
  const start=(src[i+2]+f.base)/interval,ha=(src[j+2]-src[i+2])/interval,hb=(src[k+2]-src[i+2])/interval;
  const grad=(Math.abs(ha*by-hb*ay)+Math.abs(hb*ax-ha*bx))/Math.abs(det);
  for(let row=top;row<=bottom;row++)for(let col=l;col<=right;col++){
    const a=((col+.5-x)*by-(row+.5-y)*bx)/det,b=((row+.5-y)*ax-(col+.5-x)*ay)/det;
    if(a<-.000001||b<-.000001||a+b>1.000001)continue;
    const p=col+row*width,h=z+az*a+bz*b;
    if(depth[p]>h)continue;
    depth[p]=h;
    const s=value+av*a+bv*b,d=dz+ad*a+bd*b;
    let R=early?.34:.975,G=early?.72:.635,B=early?1:.38;
    if(delta){
      const m=valid&&Math.abs(d)>f.threshold?.17+.83*Math.sqrt(Math.min(1,Math.abs(d)/f.extent)):0;
      R=.50+(d>=0?.50:-.31)*m;
      G=.56+(d>=0?-.165:.04)*m;
      B=.63+(d>=0?-.538:.26)*m;
    }
    let luma=.032+1.03*s,tint=.38*s*s*s*s;
    if(skirt){
      luma=(.08+.18*(1-s)**3)*(1-.62*s);tint=0;
    }else if(delta&&!valid){
      luma=0;tint=.068+.17*s+(((col+row)/f.ratio)%9>7?.069:0);
    }else if(f.contours&&grad>.00001){
      const h=start+ha*a+hb*b,pen=grad*f.ratio;
      const minor=clamp(1-Math.abs(h-Math.round(h))/pen)*clamp(1.6-grad);
      const major=clamp(1-Math.abs(h-5*Math.round(h/5))/pen)*clamp(1.6-grad*.2);
      const ink=minor*.15+major*.29;
      luma+=ink*.58;tint+=.42*ink;
    }
    const q=p*4;
    pixels[q]=255*(R*luma+.90*tint);
    pixels[q+1]=255*(G*luma+.93*tint);
    pixels[q+2]=255*(B*luma+.94*tint);
    pixels[q+3]=255;
  }
}

function sheet(c,v,s,early,width,height){
  const layer=s.data.frames[early?s.a:s.b];
  const {attrs,indices,lines}=surfaceMesh(s.data,layer,s.result.diff);
  const image=c.createImageData(width,height),depth=new Float32Array(width*height);
  depth.fill(-Infinity);
  const f={width,height,pixels:image.data,depth,pos:project(v,attrs,false),early,
    delta:s.view==="change",ratio:v.ratio,base:v.base,interval:s.data.interval,
    threshold:s.threshold,extent:s.data.extent,contours:s.contours,skirt:false};
  for(let k=0;k<indices.length;k+=3)raster(f,attrs,3*indices[k],3*indices[k+1],3*indices[k+2]);
  if(!v.flat){
    f.skirt=true;f.pos=project(v,lines,true);
    for(let k=0;k<lines.length;k+=18)raster(f,lines,k/2,k/2+3,k/2+6);
  }
  return image;
}

export class Software{
  constructor(canvas){
    this.canvas=canvas;this.ctx=canvas.getContext("2d");this.clear();
  }
  clear(){this.cache=[];}
  draw(v,s){
    const {width:w,height:h}=this.canvas,c=this.ctx;
    const cut=Math.round(s.split*w);
    const key=[w,h,v.cx,v.cy,v.zoom,v.yaw,v.pitch,v.ratio,s.contours,s.view==="change",s.threshold].join("/");
    const side=(slot,frame,x,width)=>{
      if(width<=0)return;
      const diff=s.view==="change"?s.result.diff:null;
      const old=this.cache[slot];
      if(!old||old.key!==key||old.frame!==frame||old.diff!==diff){
        this.cache[slot]={key,frame,diff,image:sheet(c,v,s,slot===0,w,h)};
      }
      c.putImageData(this.cache[slot].image,0,0,x,0,width,h);
    };
    const wipe=s.view==="wipe";
    if(wipe)side(0,s.a,0,cut);
    side(1,s.b,wipe?cut:0,wipe?w-cut:w);
  }
}
