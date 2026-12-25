// Orthographic projection in the same east / north / forward basis as
// bm_geo.GlobePoint. Keep one matrix for the texture, lines and hit tests.
import {clamp} from "./cartography.js";
export const rad=Math.PI/180;
export const wrap=x=>((x+180)%360+360)%360-180;
export function unit(lon,lat){
  const a=lon*rad,b=lat*rad,cb=Math.cos(b);
  return [Math.cos(a)*cb,Math.sin(a)*cb,Math.sin(b)];
}
export function view(lon,lat,roll=0){
  const a=lon*rad,b=lat*rad,c=Math.cos(roll*rad),s=Math.sin(roll*rad);
  const ex=-Math.sin(a),ey=Math.cos(a),nx=-Math.cos(a)*Math.sin(b),ny=ex*Math.sin(b),nz=Math.cos(b);
  return [ex*c+nx*s,ey*c+ny*s,nz*s,nx*c-ex*s,ny*c-ey*s,nz*c,...unit(lon,lat)];
}
export function project(m,xyz,x0=0,y0=0,r=1){
  const [x,y,z]=xyz;
  return [x0+r*(x*m[0]+y*m[1]+z*m[2]),y0-r*(x*m[3]+y*m[4]+z*m[5]),x*m[6]+y*m[7]+z*m[8]];
}

const vertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(2.*p-1.,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
uniform mat3 basis;
uniform vec3 sun, disk;
uniform sampler2D july, relief, night;
uniform int style;
uniform bool daylight;
out vec4 color;
void main(){
  vec2 p=(gl_FragCoord.xy-disk.xy)/disk.z;
  float radius=length(p), px=(radius-1.)*disk.z;
  vec3 bg=vec3(.017,.027,.039)+vec3(.011,.019,.026)*exp(-3.*abs(radius-1.));
  vec3 atm=vec3(.32,.65,.93);
  vec3 edge=basis*vec3(p,0.);
  float shine=daylight?.18+.82*smoothstep(-.4,.65,dot(sun,edge)):1.;
  if(px>1.){
    color=vec4(bg+atm*(.42*exp(-px/4.)+.095*exp(-px/23.))*shine,1.);
    return;
  }
  float z=sqrt(max(0.,1.-dot(p,p)));
  vec3 v=normalize(basis*vec3(p,z));
  vec2 uv=vec2(0.5+atan(v.y,v.x)*.15915494309,.5-asin(clamp(v.z,-1.,1.))*.31830988618);
  // Implicit UV derivatives explode across ±180°. Estimate the footprint
  // from the disk instead, preserving a seamless date line.
  float lod=max(0.,log2(860./(disk.z*max(.22,z))));
  vec3 topo=textureLod(relief,uv,lod).rgb;
  vec3 day=topo;
  if(style==0){
    vec3 blue=textureLod(july,uv,lod).rgb;
    float sea=smoothstep(.008,.125,topo.b-topo.r);
    vec3 earth=pow(blue,vec3(.78,.81,.82))*vec3(.99,1.02,1.04)+vec3(.015,.02,.03);
    earth*=.78+.52*dot(topo,vec3(.29,.57,.14));
    day=mix(earth,topo*vec3(.65,.86,1.02)+vec3(.006,.021,.055),sea*.89);
  }
  float d=dot(v,sun);
  vec3 nm=textureLod(night,uv,lod).rgb;
  vec3 dark=vec3(.009,.02,.04)+topo*vec3(.09,.115,.17)+nm*vec3(.2,.29,.37)
    +vec3(1.,.68,.32)*max(0.,nm.r-.15)*1.38;
  float fade=daylight?smoothstep(-.13,.16,d):1.;
  float light=daylight?.36+.78*sqrt(max(0.,d)):.88+.18*z;
  vec3 lit=mix(dark,day*light,fade);
  if(style==2){lit=dark*1.24;fade=0.;}
  if(daylight && style!=2)lit+=.043*vec3(1.,.52,.18)*exp(-abs(d)*19.);
  float air=pow(1.-z,3.);
  lit=mix(lit,atm,(.42*air+.42*pow(1.-z,12.))*(.20+.8*fade));
  lit+=vec3(.57,.79,.95)*exp(-abs(px)/1.32)*(.3+.7*shine);
  color=vec4(mix(lit,bg+atm*.52*shine,smoothstep(-.4,1.,px)),1.);
}`;

function program(gl){
  const prog=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(prog,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  return key=>gl.getUniformLocation(prog,key);
}

// The CPU fallback also works in embedded/headless browsers with no GPU.
export class EarthSurface {
  constructor(canvas,images,repaint,software=false){
    this.canvas=canvas;this.images=images;this.repaint=repaint;
    const gl=software?null:canvas.getContext("webgl2",{antialias:false,alpha:false,depth:false});
    if(gl){
      canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();this.lost=true;});
      canvas.addEventListener("webglcontextrestored",()=>{this.lost=false;this.setup(gl);repaint();});
      this.setup(gl);
    }else{
      this.ctx=canvas.getContext("2d",{alpha:false});
      this.temp=document.createElement("canvas");
      this.maps=images.map(image=>{
        const w=Math.min(3200,image.width),h=w/2;
        const tmp=document.createElement("canvas");tmp.width=w;tmp.height=h;
        const g=tmp.getContext("2d");g.drawImage(image,0,0,w,h);
        return g.getImageData(0,0,w,h);
      });
    }
  }
  setup(gl){
    this.gl=gl;
    const loc=this.loc=program(gl);
    const limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    for(const [i,img] of this.images.entries()){
      const source=img.width<=limit?img:document.createElement("canvas");
      if(source!==img){
        source.width=limit;source.height=limit/2;
        source.getContext("2d").drawImage(img,0,0,limit,limit/2);
      }
      gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(loc(["july","relief","night"][i]),i);
    }
  }
  draw({w,h,d,x,y,r,m,sun,style,daylight,interactive}){
    if(this.lost)return;
    const {gl,loc,canvas}=this;
    if(!gl)return this.cpu({w,h,d,x,y,r,m,sun,style,daylight,interactive});
    const k=Math.min(d,Math.sqrt(6800000/(w*h)));
    if(canvas.width!==Math.round(w*k)||canvas.height!==Math.round(h*k)){
      canvas.width=Math.round(w*k);canvas.height=Math.round(h*k);
    }
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniformMatrix3fv(loc("basis"),false,m);
    gl.uniform3fv(loc("sun"),sun);
    gl.uniform3f(loc("disk"),x*k,canvas.height-y*k,r*k);
    gl.uniform1i(loc("style"),style);gl.uniform1i(loc("daylight"),daylight);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  cpu({w,h,d,x,y,r,m,sun,style,daylight,interactive}){
    const {canvas,ctx,temp,maps:[j,t,n]}=this;
    const key=[w,h,d,x,y,r,...m,...sun,style,daylight,interactive].join();
    if(key===this.cache)return;
    this.cache=key;
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
    ctx.fillStyle="#05080b";ctx.fillRect(0,0,canvas.width,canvas.height);
    const glow=ctx.createRadialGradient(x*d,y*d,r*d,x*d,y*d,(r+42)*d);
    glow.addColorStop(0,"#6199cf");glow.addColorStop(.14,"#173349");glow.addColorStop(1,"#05080b");
    ctx.fillStyle=glow;ctx.fillRect(0,0,canvas.width,canvas.height);
    const k=Math.min(interactive?.53:1.4,d),left=Math.max(0,x-r),top=Math.max(0,y-r);
    temp.width=Math.ceil((Math.min(x+r,w)-left)*k);temp.height=Math.ceil((Math.min(y+r,h)-top)*k);
    const g=temp.getContext("2d"),frame=g.createImageData(temp.width,temp.height),a=frame.data;
    for(let row=0;row<temp.height;row++){
      const b=(y-top-(row+.5)/k)/r;
      for(let col=0;col<temp.width;col++){
        const e=(left+(col+.5)/k-x)/r,z2=1-e*e-b*b;
        if(z2<0)continue;
        const f=Math.sqrt(z2),vx=m[0]*e+m[3]*b+m[6]*f,vy=m[1]*e+m[4]*b+m[7]*f,vz=m[2]*e+m[5]*b+m[8]*f;
        const u=(.5+Math.atan2(vy,vx)/(2*Math.PI))%1,v=clamp(.5-Math.asin(clamp(vz,-1,1))/Math.PI,0,.999999);
        const i=4*(Math.floor(u*t.width)+t.width*Math.floor(v*t.height));
        const dot=sun[0]*vx+sun[1]*vy+sun[2]*vz;
        const lit=style===2?0:daylight?clamp((dot+.13)/.29,0,1):1;
        const light=daylight?.36+.78*Math.sqrt(Math.max(0,dot)):.88+.18*f;
        const sea=style===0?clamp((t.data[i+2]-t.data[i]-2)/30,0,1)*.89:1;
        const air=.72*(1-f)**3*(.2+.8*lit),p=4*(row*temp.width+col);
        for(let a0=0;a0<3;a0++){
          const day=(1-sea)*(j.data[i+a0]*1.04+14)+sea*(t.data[i+a0]+(a0===2?10:0));
          const dark=t.data[i+a0]*.12+n.data[i+a0]*.32+Math.max(0,n.data[i]-38)*(1.35-a0*.44)+a0*4;
          a[p+a0]=(dark*(1-lit)+day*lit*light)*(1-air)+air*(82+76*a0);
        }
        a[p+3]=255;
      }
    }
    g.putImageData(frame,0,0);ctx.drawImage(temp,left*d,top*d,temp.width*d/k,temp.height*d/k);
  }
}
