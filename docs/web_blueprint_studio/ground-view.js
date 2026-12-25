// The survey surface and laser returns share the wireframe's Blood camera.
// Keep the GPU mesh close to zero for large site grid coordinates.
import {program} from "../web_map_studio/gl.js";
import {heightOn} from "./facility-field.js";

const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 xyz;
layout(location=1) in vec4 sampleData;
uniform vec2 screenSize,origin;
uniform vec3 right,down,nearAxis;
uniform float scale,rangeZ,dotSize;
out vec3 pt;
out vec4 datum;
void main(){
  pt=xyz;
  datum=sampleData;
  vec2 pixel=origin+scale*vec2(dot(right,xyz),dot(down,xyz));
  gl_Position=vec4((pixel/screenSize*2.-1.)*vec2(1.,-1.),-dot(nearAxis,xyz)/rangeZ,1.);
  gl_PointSize=dotSize;
}`;

const fragment=`#version 300 es
precision highp float;
in vec3 pt;
in vec4 datum;
uniform vec4 slice;
uniform float strength,stepM;
uniform bool ortho,cloud,contours,bare,textured;
uniform sampler2D aerial;
uniform vec2 surfaceSize;
out vec4 ink;
float isoline(float a){
  float d=abs(fract(a-.5)-.5);
  return 1.-smoothstep(.08,.94,d/max(.0001,fwidth(a)));
}
void main(){
  if(dot(slice.xyz,pt)>slice.w)discard;
  if(surfaceSize.x>0.){
    vec2 uv=vec2(.5)+vec2(pt.x,-pt.y)/surfaceSize;
    ink=vec4(texture(aerial,uv).rgb,strength);
    return;
  }
  if(cloud){
    if(bare&&datum.g<.5)discard;
    vec2 r=gl_PointCoord-.5;
    if(dot(r,r)>.25)discard;
    vec3 tint=mix(vec3(.95,.69,.4),vec3(.4,.89,.98),datum.g);
    ink=vec4(tint*(.64+.48*datum.r),.88);
    return;
  }
  vec3 dx=dFdx(pt),dy=dFdy(pt),n=normalize(cross(dx,dy));
  if(n.z<0.)n=-n;
  float light=clamp(dot(n,normalize(vec3(-.67,.55,.46))),0.,1.);
  vec3 color=mix(vec3(.049,.084,.109),vec3(.183,.246,.273),light);
  if(ortho){
    vec4 photo=datum;
    if(textured){
      photo=texture(aerial,datum.xy);
      if(any(lessThan(datum.xy,vec2(0.)))||any(greaterThan(datum.xy,vec2(1.))))photo.a=0.;
    }
    if(photo.a>.3)color=mix(color,photo.rgb*(.36+.27*light),.83);
  }
  if(contours){
    float k=pt.z/stepM;
    float h=isoline(k);
    float major=isoline(k*.2);
    float grid=max(isoline(pt.x/(stepM*5.)),isoline(pt.y/(stepM*5.)));
    color+=vec3(.15,.26,.3)*(h*.43+major*.62+grid*.23);
  }
  ink=vec4(color,strength);
}`;

function vertices(grid){
  const {w,h,cell,heights,color}=grid;
  const data=new Float32Array(w*h*7),ids=[];
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=j*w+i,u=k*7;
    data[u]=cell*(i-(w-1)/2);data[u+1]=cell*(j-(h-1)/2);data[u+2]=heights[k];
    if(grid.photo){
      data[u+3]=grid.photo.map[2*k];data[u+4]=grid.photo.map[2*k+1];
    }else if(color)for(let m=0;m<4;m++)data[u+3+m]=color[4*k+m]/255;
    if(i===0||j===0)continue;
    const a=k-w-1,b=k-w,c=k-1;
    if(Number.isFinite(heights[a]+heights[b]+heights[k]))ids.push(a,b,k);
    if(Number.isFinite(heights[a]+heights[c]+heights[k]))ids.push(a,k,c);
  }
  return {data,ids:new Uint32Array(ids)};
}
function points(grid){
  const {cloud,x,y,cell,w,h}=grid;
  if(!cloud)return null;
  const {source,xyz,ids}=cloud;
  const data=new Float32Array(ids.length*7);
  for(let i=0;i<ids.length;i++){
    const attr=source.points[4*ids[i]+3],k=i*7;
    data[k]=xyz[3*i]-x-cell*(w-1)/2;
    data[k+1]=xyz[3*i+1]-y-cell*(h-1)/2;
    data[k+2]=xyz[3*i+2];
    data[k+3]=Math.min(1,(attr&65535)/source.top);
    data[k+4]=((attr>>>16)&255)===2?1:0;
  }
  return {data};
}
function upload(gl,{data,ids}){
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  for(const [index,size,offset] of [[0,3,0],[1,4,12]]){
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,size,gl.FLOAT,false,28,offset);
  }
  const indices=ids?gl.createBuffer():null;
  if(ids){
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ids,gl.STATIC_DRAW);
  }
  gl.bindVertexArray(null);
  return {
    draw(){
      gl.bindVertexArray(vao);
      if(ids)gl.drawElements(gl.TRIANGLES,ids.length,gl.UNSIGNED_INT,0);
      else gl.drawArrays(gl.POINTS,0,data.length/7);
    },
    release(){
      gl.deleteVertexArray(vao);gl.deleteBuffer(buffer);
      if(indices)gl.deleteBuffer(indices);
    }
  };
}
function gpu(canvas,gl,grid){
  const shader=program(gl,vertex,fragment),{loc}=shader;
  const mesh=grid.heights?upload(gl,vertices(grid)):null;
  const cloud=grid.cloud?upload(gl,points(grid)):null;
  const cx=grid.x+(grid.w-1)*grid.cell/2,cy=grid.y+(grid.h-1)*grid.cell/2;
  const pointLimit=gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1];
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  const photo=grid.photo;
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,photo?.width??1,photo?.height??1,0,
    gl.RGBA,gl.UNSIGNED_BYTE,photo?.rgba??new Uint8Array(4));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  let revision;
  return {
    release(){
      mesh?.release();cloud?.release();gl.deleteTexture(texture);gl.deleteProgram(shader.prog);
    },
    draw(c,fm,s){
      const {matrix:v,screen,planes,w,h}=fm;
      const px=Math.min(c.getTransform().a,4096/Math.max(w,h));
      const W=Math.floor(w*px),H=Math.floor(h*px);
      if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
      gl.viewport(0,0,W,H);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const [a,b,z,d]=planes[0]||[0,0,0,0];
      shader.use();
      gl.uniform4f(loc("slice"),a,b,z,d-a*cx-b*cy);
      gl.uniform2f(loc("screenSize"),w,h);
      gl.uniform2f(loc("origin"),...screen(cx,cy,0));
      gl.uniform3f(loc("right"),v[0],v[3],v[6]);gl.uniform3f(loc("down"),v[1],v[4],v[7]);
      gl.uniform3f(loc("nearAxis"),v[2],v[5],v[8]);
      gl.uniform1f(loc("scale"),fm.v.k);
      gl.uniform1f(loc("rangeZ"),Math.max(2000,grid.cell*450,grid.peak*3));
      gl.uniform1f(loc("strength"),s.opacity);
      gl.uniform1f(loc("stepM"),Math.max(1,Math.round(grid.cell)));
      gl.uniform1f(loc("dotSize"),Math.min(pointLimit,px*Math.max(1.1,Math.min(3.4,.12*fm.v.k))));
      gl.uniform1i(loc("contours"),+s.contours);
      gl.uniform1i(loc("bare"),+s.bare);
      gl.uniform1i(loc("ortho"),+s.imagery);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      // A separate analysis pass uses a pre-lit plan texture. Never
      // replace the active site's orthophoto while inspecting a scenario.
      if(s.surface&&s.surface!==revision){
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,s.surface.canvas);
        gl.generateMipmap(gl.TEXTURE_2D);
        revision=s.surface;
      }
      gl.uniform2f(loc("surfaceSize"),s.surface?grid.cell*(grid.w-1):0,grid.cell*(grid.h-1));
      gl.uniform1i(loc("textured"),photo?1:0);
      gl.uniform1i(loc("aerial"),0);
      gl.uniform1i(loc("cloud"),0);
      if(s.terrain)mesh?.draw();
      if(s.points&&cloud){
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.uniform1i(loc("cloud"),1);
        cloud.draw();
      }
      c.drawImage(canvas,0,0,w,h);
    }
  };
}

// A wire grid and the same physical returns remain available on a 2D canvas
// when the browser disables WebGL. Never substitute an invented surface.
function fallback(c,fm,grid,s){
  const {x,y,cell,w,h,heights,color,cloud}=grid;
  const [a,b,z,d]=fm.planes[0]||[0,0,0,0];
  const shown=(u,v,t)=>a*u+b*v+z*t<=d;
  if(s.terrain&&heights){
    c.globalAlpha=s.opacity;c.lineWidth=.84;
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const k=j*w+i,u=x+i*cell,v=y+j*cell,t=heights[k];
      if(!Number.isFinite(t)||!shown(u,v,t))continue;
      const photo=s.imagery&&color?.[4*k+3];
      const tint=photo?"rgb("+color.subarray(k*4,k*4+3).join(",")+")":"#375461";
      c.beginPath();c.moveTo(...fm.screen(u,v,t));
      if(i&&Number.isFinite(heights[k-1])&&shown(u-cell,v,heights[k-1]))c.lineTo(...fm.screen(u-cell,v,heights[k-1]));
      c.moveTo(...fm.screen(u,v,t));
      if(j&&Number.isFinite(heights[k-w])&&shown(u,v-cell,heights[k-w]))c.lineTo(...fm.screen(u,v-cell,heights[k-w]));
      c.strokeStyle=tint;c.stroke();
    }
    c.globalAlpha=1;
  }
  if(s.points&&cloud){
    const {source,ids,xyz}=cloud;
    for(let i=0;i<ids.length;i++){
      const u=xyz[i*3],v=xyz[i*3+1],t=xyz[i*3+2];
      if(!shown(u,v,t))continue;
      const ground=((source.points[4*ids[i]+3]>>>16)&255)===2;
      if(s.bare&&!ground)continue;
      const [p,q]=fm.screen(u,v,t);
      c.fillStyle=ground?"#70d1d9bb":"#f8ae66b8";c.fillRect(p,q,1.35,1.35);
    }
  }
}
function trace(c,fm,grid,s){
  const front=s.axis==="y",a=front?grid.x:grid.y,n=front?grid.w:grid.h;
  if(s.terrain&&grid.heights){
    c.beginPath();c.strokeStyle="#b0d4b9";c.lineWidth=1.7;
    let started=false;
    for(let i=0;i<n;i++){
      const u=a+i*grid.cell,[x,y]=front?[u,s.station]:[s.station,u];
      const z=heightOn(grid,x,y);
      if(z==null){started=false;continue;}
      const pt=fm.screen(x,y,z);
      if(started)c.lineTo(...pt);else c.moveTo(...pt);
      started=true;
    }
    c.stroke();
  }
  if(s.points&&grid.cloud){
    const {source,ids,xyz}=grid.cloud;
    for(let i=0;i<ids.length;i++){
      const x=xyz[3*i],y=xyz[3*i+1],z=xyz[3*i+2];
      if(Math.abs((front?y:x)-s.station)>s.width/2)continue;
      const ground=((source.points[4*ids[i]+3]>>>16)&255)===2;
      if(!ground&&s.bare)continue;
      const [u,v]=fm.screen(x,y,z);
      c.fillStyle=ground?"#69deeda0":"#eeb8889c";c.fillRect(u,v,1.6,1.6);
    }
  }
}
export class GroundView{
  constructor(){
    this.canvas=document.createElement("canvas");
    this.gl=this.canvas.getContext("webgl2",{alpha:true,antialias:true,premultipliedAlpha:false});
    this.canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();this.pass=null;});
    this.canvas.addEventListener("webglcontextrestored",()=>{this.pass=null;});
  }
  install(grid){
    this.pass?.release();this.pass=null;
    this.grid=grid;
    if(this.gl&&grid&&!this.gl.isContextLost()){
      try{this.pass=gpu(this.canvas,this.gl,grid);}
      catch{this.pass=null;}
    }
  }
  draw(c,fm,state){
    if(!this.grid)return;
    if(fm.profile)trace(c,fm,this.grid,state);
    else if(this.pass)this.pass.draw(c,fm,state);
    else fallback(c,fm,this.grid,state);
  }
}
