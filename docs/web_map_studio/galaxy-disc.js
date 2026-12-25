import {program} from "./gl.js";
import {ratio} from "./atlas.js";
import {clamp} from "./cartography.js";

// The disc is in XZ. A single camera projects all catalog records,
// navigation overlays, Voronoi boundaries and layers of interstellar gas.
export function camera(w,h,angle,pitch,scale,pan){
  const turn=angle*Math.PI/180,incline=pitch*Math.PI/180;
  const a=Math.cos(turn),b=Math.sin(turn),s=Math.sin(incline),q=Math.cos(incline);
  const k=Math.min(w/112,h/(30+92*s))*scale;
  const cx=w*.5+pan[0],cy=h*.51+pan[1],focal=195;
  const project=([x,y,z])=>{
    const t=x*b+z*a,depth=t*q+y*s;
    const f=k*focal/(focal-depth);
    return [cx+(x*a-z*b)*f,cy+(t*s-y*q)*f,depth];
  };
  return {w,h,a,b,s,q,k,cx,cy,focal,project};
}

const quad=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(2.*p-1.,0.,1.);
}`;
const uniforms=`
uniform vec2 viewport, center;
uniform vec4 camera;
uniform float focal, scale;
`;
const medium=`#version 300 es
precision highp float;
${uniforms}
uniform sampler2D field;
uniform float density;

float noise2(vec2 p){return textureLod(field,p/256.,0.).r;}
float clouds(vec2 p){
  mat2 turn=mat2(1.224,1.625,-1.625,1.224);
  float n=.5*noise2(p);
  p=turn*p;n+=.25*noise2(p);
  p=turn*p;n+=.14*noise2(p);
  p=turn*p;n+=.075*noise2(p);
  p=turn*p;n+=.035*noise2(p);
  return n;
}
out vec4 color;
void main(){
  vec2 sky=(gl_FragCoord.xy-center)/scale;
  vec3 base=vec3(.016,.024,.035)+vec3(.014,.018,.026)*exp(-.00043*dot(sky,sky));
  float background=pow(noise2(gl_FragCoord.xy*.731),43.)*step(.83,noise2(gl_FragCoord.xy*.28));
  base+=vec3(.76,.85,.99)*background*.48;
  float a=camera.x,b=camera.y,s=camera.z,q=camera.w;
  vec3 gas=vec3(0.);
  // Integrate from the far face of the disc toward the camera. The camera
  // rays intersect each layer at a different scale in an oblique view.
  if(density>.0){
    for(int i=-3;i<=3;i++){
      float y=float(i)*.69;
      float depth=(y-sky.y*q)/max(.025,s-sky.y*q/focal);
      float t=1.-depth/focal;
      vec2 p=mat2(a,-b,b,a)*vec2(sky.x*t,depth*q-sky.y*t*s);
      float r=length(p);
      if(r>54.)continue;
      float core=exp(-r*r*.018);
      float phi=atan(p.y,p.x)-.44-2.35*log(1.+r/8.);
      float n=clouds(p*.74+y*.19);
      float grain=clouds(p*4.7-y);
      float clump=clamp((n-.37)*3.4,0.,1.);
      float phase=4.*phi+(n-.5)*1.66;
      float spiral=pow(.5+.5*cos(phase),1.8);
      float arm=spiral*smoothstep(2.,12.,r)*(.5+clump*.8);
      float lane=pow(.5+.5*cos(phase+.95),4.);
      float fall=exp(-r*.029)*(1.-smoothstep(36.,54.,r));
      float layer=exp(-y*y*.89)*fall;
      float extinction=1.4*lane*pow(clamp((n-.24)*2.,0.,1.),3.)*exp(-y*y*2.95);
      vec3 blue=mix(vec3(.37,.29,.24),vec3(.32,.49,.69),clump);
      vec3 nebula=mix(blue,vec3(.83,.23,.26),smoothstep(.56,.73,grain)*.94);
      vec3 bar=vec3(.89,.67,.46)*core*exp(-abs(.42*p.x-.91*p.y)*.24);
      vec3 haze=nebula*(.17+arm*1.04)*(.18+clump*1.37)*(.25+grain*1.5);
      gas=gas*exp(-extinction*1.68)+layer*(haze+bar*.76)*.62;
    }
  }
  float bulge=length(vec2(sky.x,sky.y*1.25));
  gas+=vec3(.95,.64,.37)*(.42*exp(-bulge*.133)+1.12*exp(-bulge*.73));
  color=vec4(base+gas*density,1.);
}`;

const stars=`#version 300 es
precision highp float;
${uniforms}
layout(location=0) in vec3 xyz;
layout(location=1) in vec3 light;
out vec3 tint;
out float halo;
uniform float dpr;
uniform bool spectral;
uniform sampler2D field;
void main(){
  float a=camera.x,b=camera.y,s=camera.z,q=camera.w;
  float rotated=xyz.x*b+xyz.z*a;
  float z=rotated*q+xyz.y*s;
  float mag=focal/(focal-z);
  vec2 pos=center+scale*mag*vec2(xyz.x*a-xyz.z*b,xyz.y*q-rotated*s);
  gl_Position=vec4(pos*2./viewport-1.,0.,1.);
  float rand=fract(float(gl_VertexID)*.61803399);
  float bright=pow(rand,22.);
  float lum=log(1.+light.x*.9)*.34+.08;
  vec3 warm=mix(vec3(1.,.46,.17),vec3(1.,.88,.78),smoothstep(2600.,5800.,light.y));
  vec3 rgb=mix(warm,vec3(.43,.69,1.),smoothstep(5600.,12500.,light.y));
  if(!spectral)rgb=mix(vec3(.99,.82,.63),vec3(.63,.81,.98),smoothstep(2.,15.,length(xyz)));
  float f=mag*sqrt(clamp(scale/(dpr*11.),.66,4.));
  gl_PointSize=clamp((1.14+lum*1.67+bright*12.)*dpr*f,1.3,35.);
  float fog=exp(-light.z*2.05);
  float irregular=.38+1.18*smoothstep(.17,.77,textureLod(field,xyz.xz*.0026,0.).r);
  tint=rgb*lum*fog*(.32+bright*1.9)*mag*irregular*clamp(scale/(dpr*7.),.48,1.);
  halo=bright;
}`;
const starFragment=`#version 300 es
precision highp float;
in vec3 tint;
in float halo;
out vec4 color;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float r=dot(p,p);
  float energy=exp(-r*(3.1+halo*24.))+.14*halo*exp(-r*3.4);
  color=vec4(tint*energy,1.);
}`;

function randomField(seed){
  const bytes=new Uint8Array(65536);
  for(let i=0;i<bytes.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    bytes[i]=seed>>>24;
  }
  return bytes;
}

export class Disc {
  constructor(canvas,repaint,software=false){
    this.canvas=canvas;
    const gl=this.gl=software?null:canvas.getContext("webgl2",{alpha:false,depth:false,antialias:false});
    if(!gl){this.ctx=canvas.getContext("2d",{alpha:false});return;}
    this.setup();
    canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();this.lost=true;});
    canvas.addEventListener("webglcontextrestored",()=>{this.lost=false;this.setup();this.upload(this.catalog);repaint();});
  }
  setup(){
    const {gl}=this;
    this.fog=program(gl,quad,medium);this.lights=program(gl,stars,starFragment);
    this.buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    for(const i of [0,1]){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);
    }
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  }
  upload(catalog){
    this.catalog=catalog;
    const {gl}=this;
    if(!gl)return;
    gl.bufferData(gl.ARRAY_BUFFER,catalog.stars,gl.STATIC_DRAW);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,randomField(catalog.seed));
  }
  draw(v,dust,spectral,interactive=false){
    const {gl,canvas,catalog}=this;
    if(this.lost)return;
    if(!gl)return this.cpu(v,dust,spectral,interactive);
    const {w,h,a,b,s,q,cx,cy,k,focal}=v;
    const d=Math.min(ratio(),Math.sqrt((interactive?1250000:4300000)/(w*h)));
    if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
      canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
    }
    gl.viewport(0,0,canvas.width,canvas.height);
    for(const shader of [this.fog,this.lights]){
      const {loc}=shader;shader.use();
      gl.uniform2f(loc("viewport"),canvas.width,canvas.height);
      gl.uniform2f(loc("center"),cx*d,canvas.height-cy*d);
      gl.uniform4f(loc("camera"),a,b,s,q);
      gl.uniform1f(loc("scale"),k*d);
      gl.uniform1f(loc("focal"),focal);
      if(shader===this.fog){
        gl.disable(gl.BLEND);
        gl.uniform1i(loc("field"),0);
        gl.uniform1f(loc("density"),dust?1:0);
        gl.drawArrays(gl.TRIANGLES,0,3);
      }else{
        gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
        gl.uniform1f(loc("dpr"),d);gl.uniform1i(loc("spectral"),spectral);
        gl.drawArrays(gl.POINTS,0,catalog.count);
      }
    }
  }
  cpu(v,dust,spectral,interactive){
    const {canvas,ctx:c,catalog:{stars,count}}=this;
    const {w,h,cx,cy,s,q,a,b,k,focal}=v;
    const d=interactive?.8:Math.min(1.6,ratio());
    canvas.width=w*d;canvas.height=h*d;
    c.setTransform(d,0,0,d,0,0);
    c.fillStyle="#06090e";c.fillRect(0,0,w,h);
    c.globalCompositeOperation="lighter";
    if(dust){
      const glow=c.createRadialGradient(cx,cy,0,cx,cy,19*k);
      glow.addColorStop(0,"#ffdd97");glow.addColorStop(.28,"#a765493f");glow.addColorStop(1,"#0000");
      c.fillStyle=glow;c.fillRect(0,0,w,h);
    }
    // Accumulate projected particles in a single buffer on CPU-only devices.
    const image=c.getImageData(0,0,canvas.width,canvas.height),bytes=image.data;
    for(let i=0;i<count*6;i+=6){
      const x=stars[i],y=stars[i+1],z=stars[i+2],u=x*b+z*a;
      const mag=k*focal/(focal-u*q-y*s);
      const col=Math.floor((cx+mag*(x*a-z*b))*d),row=Math.floor((cy+mag*(u*s-y*q))*d);
      if(col<0||row<0||col>=canvas.width||row>=canvas.height)continue;
      const t=spectral?clamp((stars[i+4]-3600)/7300,0,1):.64;
      const p=(col+row*canvas.width)*4,lum=(31+40*Math.log(1+stars[i+3]))*clamp(k/7,.45,1)*(1-.72*stars[i+5]);
      bytes[p]+=lum*(1-.51*t);bytes[p+1]+=lum*.77;bytes[p+2]+=lum*(.38+.62*t);
      if(dust&&i%12===0&&col>2&&row>2&&col<canvas.width-3&&row<canvas.height-3){
        for(let j=-2;j<=2;j++)for(let m=-2;m<=2;m++){
          const off=p+4*(m+j*canvas.width);
          bytes[off]+=lum*.032;bytes[off+1]+=lum*.046;bytes[off+2]+=lum*.07;
        }
      }
    }
    c.putImageData(image,0,0);
  }
}
