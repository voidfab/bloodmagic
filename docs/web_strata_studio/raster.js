import {pigments,dotColor} from "./screen.js";
import {passes} from "./passes.js";
import {clamp,mix,tau} from "./geometry.js";

// The software renderer consumes the same indexed mesh, depth convention,
// exploded layers and palette as WebGL. One reusable depth plane per stage.
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const blend=(a,b,t)=>a.map((v,k)=>mix(v,b[k],clamp(t)));
const paint=(p,i,r,g,b)=>{
  p[i]+=r*(1-p[i]/255);
  p[i+1]+=g*(1-p[i+1]/255);
  p[i+2]+=b*(1-p[i+2]/255);
};

function dots(ctx,v,grid,colors){
  const {ratio,x,y,zoom,camera:[a,b,,d,e]}=v;
  const {tones,n}=grid;
  const table=pigments(colors,v.spectral);
  const scale=zoom*ratio/n;
  ctx.setTransform(1,0,0,1,0,0);
  ctx.fillStyle="#030507";
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.setTransform(a*scale,d*scale,b*scale,e*scale,x*ratio,y*ratio);
  for(let i=0;i<tones.length;i++){
    const t=tones[i];
    if(t<0)continue;
    ctx.fillStyle=dotColor(table,t);
    ctx.beginPath();
    ctx.arc(i%n+.5-n/2,Math.floor(i/n)+.5-n/2,.08+.39*Math.sqrt(t),0,tau);
    ctx.fill();
  }
  ctx.setTransform(1,0,0,1,0,0);
}

function project(src,out,v,pass,earth){
  const {ratio,x,y,camera,zoom,plan}=v;
  const [a,b,c,d,e,f,g,h,j]=camera,mag=zoom*ratio;
  const cx=(x+pass.dx)*ratio,cy=y*ratio;
  const curl=1-plan,r=mix(.5,1/tau,plan);
  for(let i=0;i<src.length;i+=4){
    let u=src[i],t=src[i+1],z=src[i+2]*(1-pass.flat)+pass.lift;
    if(earth){
      if(curl<.001){
        const sy=t;t=z;z=-sy;
      }else{
        const lon=u*tau*curl,lat=t*tau*curl;
        const radius=r/curl+z,latitude=radius*Math.cos(lat);
        u=latitude*Math.sin(lon);
        t=latitude*Math.cos(lon)+r*curl-r/curl;
        z=-radius*Math.sin(lat);
      }
    }
    out[i]=cx+mag*(a*u+b*t+c*z);
    out[i+1]=cy+mag*(d*u+e*t+f*z);
    out[i+2]=g*u+h*t+j*z;
  }
}

// A triangle's screen-space height derivatives set the contour pen width.
// Do not draw a horizontal datum as a solid contour.
function triangle(frame,pass,src,a,b,c){
  const {pos,pixels,depth,w,h,colors,interval,plan,survey}=frame;
  const x=pos[a],y=pos[a+1],z=pos[a+2];
  const x1=pos[b],y1=pos[b+1],x2=pos[c],y2=pos[c+1];
  const ax=x1-x,ay=y1-y,bx=x2-x,by=y2-y;
  const det=ax*by-ay*bx;
  if(Math.abs(det)<1e-8)return;
  const left=Math.max(0,Math.ceil(Math.min(x,x1,x2)-.5)),right=Math.min(w-1,Math.max(x,x1,x2)-.5);
  const top=Math.max(0,Math.ceil(Math.min(y,y1,y2)-.5)),bottom=Math.min(h-1,Math.max(y,y1,y2)-.5);
  if(left>right||top>bottom)return;
  const {ink,light,ice}=colors;
  const du=(pos[b+2]-z),dv=(pos[c+2]-z);
  const v=src[a+3],u1=src[b+3]-v,u2=src[c+3]-v;
  const h0=src[a+2]/interval,h1=src[b+2]/interval-h0,h2=src[c+2]/interval-h0;
  const derivative=(Math.abs(h1*by-h2*ay)+Math.abs(h2*ax-h1*bx))/Math.abs(det);
  const gradient=Math.max(.001,derivative*Math.max(1,.81*frame.ratio));
  const chart=pass.kind===3?1:plan;
  for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
    const u=((i+.5-x)*by-(j+.5-y)*bx)/det;
    const t=((j+.5-y)*ax-(i+.5-x)*ay)/det;
    if(u<-.000001||t<-.000001||u+t>1.000001)continue;
    const k=j*w+i,d=z+u*du+t*dv;
    if(d<depth[k])continue;
    depth[k]=d;
    const value=v+u*u1+t*u2;
    let dark=0,bright=0,white=0;
    if(pass.kind===5){
      const rim=(1-clamp(2*d))**3*(1-plan);
      dark=.095+rim*.51;
      bright=.36*rim*rim;
    }else if(pass.kind===4){
      dark=.03+value*.61;bright=value*(.097+plan*.65);
    }else{
      const level=h0+u*h1+t*h2;
      const line=clamp(1-Math.abs(level-Math.round(level))/gradient);
      const major=clamp(1-Math.abs(level-4*Math.round(level/4))/(gradient*1.3));
      dark=.06+value*.43;
      if(level>.001){
        bright=mix((.11+value*(survey?.45:.23)),.62,chart)*line;
        white=(survey?.56:chart*.59)*major;
      }else dark=.26;
    }
    for(let q=0;q<3;q++)pixels[k*4+q]=(ink[q]*dark+light[q]*bright+ice[q]*white)*pass.alpha;
  }
}

function strokes(frame,pass,src){
  const {pos,pixels,depth,w,h,colors,ratio,exposure}=frame;
  const point=pass.kind===1,pin=point&&pass.signal>0;
  const tint=blend(colors.light,colors.spot,pass.signal);
  const stride=point?4:8;
  const size=Math.max(1,pass.size*ratio),radius=point?size*.5:0;
  for(let i=0;i<src.length;i+=stride){
    const x=pos[i],y=pos[i+1],z=pos[i+2];
    const value=src[i+3];
    if(!point){
      const dx=pos[i+4]-x,dy=pos[i+5]-y,dz=pos[i+6]-z;
      const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))));
      const gain=pass.alpha*value;
      const alongX=Math.abs(dx)>=Math.abs(dy);
      const width=ratio>1.2?.84*ratio*Math.hypot(dx,dy)/n:1;
      const radius=Math.min(9,Math.ceil((width-1)*.5));
      for(let j=0;j<=n;j++){
        const u=j/n,px=x+dx*u,py=y+dy*u;
        for(let d=-radius;d<=radius;d++){
          const a=Math.floor(px)+(alongX?0:d),b=Math.floor(py)+(alongX?d:0);
          if(a<0||a>=w||b<0||b>=h)continue;
          const k=b*w+a;
          if(depth[k]>z+dz*u+.001)continue;
          const coverage=radius?clamp((width+1)*.5-Math.abs(alongX?b+.5-py:a+.5-px)):1;
          const f=gain*coverage;
          paint(pixels,k*4,tint[0]*f,tint[1]*f,tint[2]*f);
        }
      }
      continue;
    }
    if(x<-radius||y<-radius||x>=w+radius||y>=h+radius)continue;
    const hot=clamp((value-.55)*1.85),lit=clamp(value*1.33);
    const {ink,light,ice}=colors;
    const r=pin?tint[0]:mix(mix(ink[0],light[0],lit),ice[0],hot);
    const g=pin?tint[1]:mix(mix(ink[1],light[1],lit),ice[1],hot);
    const b=pin?tint[2]:mix(mix(ink[2],light[2],lit),ice[2],hot);
    const gain=pass.alpha*value*(pin?clamp(exposure,.6,1.3):exposure);
    const lo=Math.max(0,Math.floor(x-radius)),hi=Math.min(w-1,x+radius);
    for(let row=Math.max(0,Math.floor(y-radius));row<=Math.min(h-1,y+radius);row++){
      for(let a=lo;a<=hi;a++){
        const k=row*w+a;
        if(depth[k]>z+.001)continue;
        const d=((a+.5-x)**2+(row+.5-y)**2)/(size*size);
        const boost=pin?1.9*Math.exp(-190*d)+.22*Math.exp(-24*d)+.066*Math.exp(-10*d):clamp((.32-d)/.26);
        const f=gain*boost;
        paint(pixels,k*4,r*f,g*f,b*f);
      }
    }
  }
}

// Use a smaller working set only during camera motion. Keep the outer
// mesh edges and retain evenly distributed points in each material.
function motionBatch(group,scene){
  const {vertices:src,role}=group;
  if(group.preview)return group.preview();
  if(role==="ground"){
    const {n}=scene,step=Math.ceil(n/172);
    const side=Math.ceil((n-1)/step)+1;
    const vertices=new Float32Array(4*side*side);
    const indices=new Uint32Array(6*(side-1)**2);
    let p=0;
    for(let y=0;y<side;y++)for(let x=0;x<side;x++){
      const k=y*side+x;
      const i=4*(Math.min(x*step,n-1)+Math.min(y*step,n-1)*n);
      vertices.set(src.subarray(i,i+4),4*k);
      if(x===side-1||y===side-1)continue;
      for(const j of [k,k+side,k+1,k+1,k+side,k+side+1])indices[p++]=j;
    }
    return {vertices,indices};
  }
  const skip=({land:6,crown:6,soil:7,wall:5,returns:3,samples:3,haze:4,lamps:3})[role];
  if(!skip)return group;
  const vertices=new Float32Array(4*Math.ceil(src.length/(4*skip)));
  let j=0;
  for(let i=0;i<src.length;i+=skip*4){
    vertices[j++]=src[i];vertices[j++]=src[i+1];vertices[j++]=src[i+2];
    vertices[j++]=src[i+3]*Math.sqrt(skip);
  }
  return {vertices};
}

export class Raster {
  constructor(canvas){
    this.ctx=canvas.getContext("2d",{alpha:false});
    if(!this.ctx)throw Error("This browser cannot open a drawing surface.");
  }
  upload(scene){
    const {groups}=scene;
    this.preview=groups.map(g=>motionBatch(g,scene));
    this.pos=new Float32Array(Math.max(...groups.map(g=>g.vertices.length)));
  }
  draw(v,palette,scene,probe){
    const ctx=this.ctx,w=ctx.canvas.width,h=ctx.canvas.height;
    const colors=Object.fromEntries(["ink","light","ice","spot"].map(k=>[k,rgb(palette[k])]));
    if(scene.dots&&v.matrix>.5)return dots(ctx,v,scene.dots,palette);
    if(this.buffer?.width!==w||this.buffer.height!==h){
      this.buffer=ctx.createImageData(w,h);
      this.depth=new Float32Array(w*h);
    }
    const {pos,buffer,depth}=this;
    const pixels=buffer.data;
    for(let i=0;i<pixels.length;i+=4){
      pixels[i]=3;pixels[i+1]=5;pixels[i+2]=7;pixels[i+3]=255;
    }
    depth.fill(-Infinity);
    const frame={pixels,depth,pos,w,h,colors,ratio:v.ratio,plan:v.plan,
      survey:!!scene.origin,interval:(scene.interval??1)/(scene.span??1),
      exposure:Math.min(1.55,(v.zoom/865)**.76)};
    for(const pass of passes(v,scene,probe)){
      if(pass.role==="atmosphere"||pass.role==="cells")continue;
      const {vertices,indices}=(v.moving?this.preview:scene.groups)[pass.index];
      project(vertices,pos,v,pass,scene.earth);
      if(indices){
        for(let i=0;i<indices.length;i+=3)
          triangle(frame,pass,vertices,4*indices[i],4*indices[i+1],4*indices[i+2]);
      }else if(pass.solid){
        for(let i=0;i<vertices.length;i+=12)triangle(frame,pass,vertices,i,i+4,i+8);
      }else strokes(frame,pass,vertices);
    }
    ctx.putImageData(buffer,0,0);
  }
  dispose(){this.preview=this.pos=this.depth=this.buffer=null;}
}
