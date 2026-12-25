// One camera for the indexed surface and aligned profile/inspection picks.
// Grid coordinates are in cells. Z is in metres above the display datum.
import {program} from "./gl.js";
export function terrainView(grid,w,h,{tilted,yaw,pitch,gain,pan,scale,water}){
  const a=(tilted?yaw:0)*Math.PI/180,b=(tilted?pitch:90)*Math.PI/180;
  const ca=Math.cos(a),sa=Math.sin(a),sb=Math.sin(b),cb=Math.cos(b);
  const k=(tilted?Math.min(w/(grid.w*1.2),h/(grid.h*.96)):Math.max(w/grid.w,h/grid.h))*scale;
  const cx=w/2+pan[0],cy=h*(tilted?.55:.5)+pan[1];
  const unit=tilted?gain/grid.cell:0;
  const display=z=>water==null?z:Math.max(z,water);
  const screen=(x,y,z)=>{
    const dx=x-grid.w*.5,dy=y-grid.h*.5;
    return [cx+k*(dx*ca-dy*sa),cy+k*((dx*sa+dy*ca)*sb-display(z)*unit*cb)];
  };
  // Sweep the ray front to back through the height range. At 90 degrees
  // the inverse reduces to the exact affine plan view.
  function hit(x,y){
    const u=(x-cx)/k,v=(y-cy)/k;
    const top=unit*display(grid.max),bottom=unit*display(grid.min);
    const steps=tilted?Math.min(4096,Math.ceil((top-bottom)*cb/sb*2)+1):0;
    for(let i=0;i<=steps;i++){
      const z=steps?top+(bottom-top)*i/steps:0;
      const t=(v+z*cb)/sb;
      const col=u*ca+t*sa+.5*grid.w,row=t*ca-u*sa+.5*grid.h;
      if(col<0||row<0||col>=grid.w||row>=grid.h)continue;
      const height=grid.z[Math.floor(col)+Math.floor(row)*grid.w];
      if(Number.isFinite(height)&&unit*display(height)>=z-1e-5)return [col,row];
    }
    return null;
  }
  return {w,h,ca,sa,cb,sb,k,cx,cy,unit,screen,hit,water};
}

const vertex=`#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D dem;
uniform vec2 viewport, center;
uniform vec4 look;
uniform float scale, vertical, floorM;
out vec2 uv;
out float depth;
out float valid;
void main(){
  ivec2 dim=textureSize(dem,0);
  ivec2 cell=ivec2(gl_VertexID%dim.x,gl_VertexID/dim.x);
  float z=texelFetch(dem,cell,0).r;
  valid=isnan(z)?0.:1.;
  float level=(valid==0.?0.:max(z,floorM))*vertical;
  uv=(vec2(cell)+.5)/vec2(dim);
  vec2 local=vec2(cell)+.5-vec2(dim)*.5;
  vec2 p=mat2(look.x,look.y,-look.y,look.x)*local;
  vec2 pixel=center+scale*vec2(p.x,p.y*look.z-level*look.w);
  depth=(p.y*look.w+level*look.z)/float(max(dim.x,dim.y));
  gl_Position=vec4((pixel/viewport*2.-1.)*vec2(1.,-1.),-.48*depth,1.);
}`;
const fragment=`#version 300 es
precision highp float;
in vec2 uv;
in float depth;
in float valid;
uniform sampler2D surface;
out vec4 color;
void main(){
  if(valid<.999)discard;
  vec4 base=texture(surface,uv);
  if(base.a<.2)discard;
  color=vec4(mix(base.rgb,vec3(.26,.41,.55),clamp(.08-depth*.31,0.,.25)),1.);
}`;

export class TerrainMesh {
  constructor(canvas,onRestore){
    this.canvas=canvas;
    const gl=this.gl=canvas.getContext("webgl2",{antialias:true,alpha:true,depth:true});
    if(!gl)return;
    this.setup();
    canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();this.lost=true;});
    canvas.addEventListener("webglcontextrestored",()=>{this.lost=false;this.setup();this.grid=null;onRestore();});
  }
  setup(){
    const {gl}=this;
    this.loc=program(gl,vertex,fragment).loc;
    gl.enable(gl.DEPTH_TEST);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    for(const i of [0,1]){
      gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,i?gl.LINEAR:gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,i?gl.LINEAR:gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.uniform1i(this.loc(i?"surface":"dem"),i);
    }
  }
  upload(grid){
    const {gl}=this,{w,h,z}=grid;
    // Bound mesh density on high-resolution field grids. Always include
    // the final row and column so the footprint never shrinks.
    const step=Math.ceil(Math.sqrt(w*h/240000));
    const nx=Math.ceil((w-1)/step),ny=Math.ceil((h-1)/step);
    const indices=new Uint32Array(nx*ny*6);
    let k=0;
    for(let y=0;y<h-1;y+=step)for(let x=0;x<w-1;x+=step){
      const a=y*w+x,b=a+Math.min(step,w-1-x),s=w*Math.min(step,h-1-y);
      indices[k++]=a;indices[k++]=a+s;indices[k++]=b;
      indices[k++]=b;indices[k++]=a+s;indices[k++]=b+s;
    }
    this.count=indices.length;
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,w,h,0,gl.RED,gl.FLOAT,z);
    this.grid=grid;
  }
  draw(grid,view,surface,d,dirty){
    const {gl,loc,canvas}=this;
    if(!gl||this.lost)return;
    if(this.grid!==grid){this.upload(grid);dirty=true;}
    if(dirty){
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,surface);
    }
    const {w,h,cx,cy,k,ca,sa,sb,cb,unit,water}=view;
    if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
      canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
    }
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(loc("viewport"),w,h);gl.uniform2f(loc("center"),cx,cy);
    gl.uniform4f(loc("look"),ca,sa,sb,cb);
    gl.uniform1f(loc("scale"),k);gl.uniform1f(loc("vertical"),unit);
    gl.uniform1f(loc("floorM"),water??-1e12);
    gl.drawElements(gl.TRIANGLES,this.count,gl.UNSIGNED_INT,0);
  }
}
