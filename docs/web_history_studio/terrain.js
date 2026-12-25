import {surfaceMesh} from "./mesh.js";

const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 node;
layout(location=1) in vec3 value;
uniform mat3 camera;
uniform vec2 scale,center;
uniform float zScale,base;
uniform bool skirt;
out vec3 sampleValue;
out vec3 data;
void main(){
  vec3 p=vec3(node.xy,node.z*zScale);
  float f=skirt?value.x:0.;
  p.z=mix(p.z,-.036,f);
  vec3 eye=p*camera;
  gl_Position=vec4(center+eye.xy*scale,-eye.z*.35,1.);
  data=vec3(p.xy,p.z/zScale+base);
  sampleValue=value;
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 sampleValue;
in vec3 data;
uniform bool skirt,delta,early,contours;
uniform float extent,threshold,interval,density,ratio;
out vec4 pixel;
float isoline(float h){
  float w=max(.0001,fwidth(h));
  float d=abs(fract(h+.5)-.5);
  return (1.-smoothstep(.12*w,(.72+.09*ratio)*w,d))*(1.-smoothstep(.55,1.6,w));
}
void main(){
  float s=sampleValue.x;
  float dz=sampleValue.y;
  float strength=clamp(abs(dz)/extent,0.,1.);
  float known=step(.99999,sampleValue.z);
  vec3 white=vec3(.90,.93,.94);
  vec3 neutral=vec3(.50,.56,.63);
  vec3 blue=vec3(.19,.60,.89),copper=vec3(1.,.395,.092);
  vec3 pigment=early?vec3(.34,.72,1.):vec3(.975,.635,.38);
  if(delta){
    float amount=(.17+.83*sqrt(strength))*step(threshold+.000001,abs(dz))*known;
    pigment=mix(neutral,dz>=0.?copper:blue,amount);
  }
  float v=data.z/interval;
  float fine=isoline(v);
  float coarse=isoline(v*.2);
  float mask=step(.78,fract((gl_FragCoord.x+gl_FragCoord.y)/(9.*ratio)));
  if(skirt){
    float tick=isoline((data.x+data.y)*density);
    vec3 col=pigment*(.08+.18*pow(1.-s,3.)+.071*tick+.045*coarse);
    pixel=vec4(col*(1.-.62*s)+.38*pigment*(1.-smoothstep(.0,.012,s)),1.);
    return;
  }
  vec3 face=pigment*(.032+1.03*s)+white*(.38*s*s*s*s);
  if(contours)face+=mix(pigment,white,.42)*(.15*fine+.29*coarse);
  if(delta&&known==0.)face=vec3(.052,.067,.08)+.17*s+.069*mask;
  pixel=vec4(face,1.);
}`;

function program(gl){
  const handle=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(handle,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(handle);
  if(!gl.getProgramParameter(handle,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(handle));
  return handle;
}

function upload(gl,series,frame,diff){
  const {attrs,indices,lines}=surfaceMesh(series,frame,diff);
  function vao(values){
    const array=gl.createVertexArray(),buffer=gl.createBuffer();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,values,gl.STATIC_DRAW);
    for(let i=0;i<2;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);
    }
    return {array,buffer};
  }
  const face=vao(attrs),elements=gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  const skirt=vao(lines);
  gl.bindVertexArray(null);
  return {frame,render(u,flat){
    gl.uniform1i(u.skirt,0);
    gl.bindVertexArray(face.array);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_INT,0);
    if(!flat){
      gl.uniform1i(u.skirt,1);
      gl.bindVertexArray(skirt.array);
      gl.drawArrays(gl.TRIANGLES,0,lines.length/6);
    }
  },dispose(){
    for(const part of [face,skirt]){
      gl.deleteBuffer(part.buffer);gl.deleteVertexArray(part.array);
    }
    gl.deleteBuffer(elements);
  }};
}

export class Terrain{
  constructor(gl){
    this.gl=gl;
    this.handle=program(gl);
    const keys="camera scale center zScale base skirt early delta contours extent threshold interval density ratio".split(" ");
    this.u=Object.fromEntries(keys.map(k=>[k,gl.getUniformLocation(this.handle,k)]));
    this.cache=[];
  }
  clear(){
    for(const object of this.cache)object?.dispose();
    this.cache=[];
  }
  dispose(){this.clear();this.gl.deleteProgram(this.handle);}
  draw(v,state){
    const {gl,u}=this,{data,result,a,b,split,view}=state;
    const {w,h,cx,cy,zoom,ratio}=v,W=gl.drawingBufferWidth,H=gl.drawingBufferHeight;
    gl.useProgram(this.handle);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
    gl.viewport(0,0,W,H);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(u.camera,false,v.camera);
    gl.uniform2f(u.scale,2*zoom/w,-2*zoom/h);
    gl.uniform2f(u.center,2*cx/w-1,1-2*cy/h);
    gl.uniform1f(u.zScale,v.zScale);
    gl.uniform1f(u.base,v.base);
    gl.uniform1f(u.interval,data.interval);
    gl.uniform1f(u.ratio,ratio);
    gl.uniform1f(u.density,data.n-1);
    gl.uniform1i(u.contours,state.contours);
    gl.uniform1f(u.extent,data.extent);
    gl.uniform1f(u.threshold,result.threshold);
    const cut=Math.round(split*W);
    const draw=(i,id,lo,hi)=>{
      if(hi<=lo)return;
      const frame=data.frames[id],delta=view==="change";
      if(this.cache[i]?.frame!==frame||delta&&this.cache[i].earlier!==data.frames[a]){
        this.cache[i]?.dispose();
        this.cache[i]=upload(gl,data,frame,result.diff);
        this.cache[i].earlier=data.frames[a];
      }
      gl.scissor(lo,0,hi-lo,H);
      gl.uniform1i(u.delta,delta);
      gl.uniform1i(u.early,i===0);
      this.cache[i].render(u,v.flat);
    };
    gl.enable(gl.SCISSOR_TEST);
    if(view==="wipe")draw(0,a,0,cut);
    draw(1,b,view==="wipe"?cut:0,W);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(null);
  }
}
