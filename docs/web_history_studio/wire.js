// One instanced strip per segment keeps the line weight consistent on
// dense screens and prints. Existence bits stay on the GPU between dates.
const vertex=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 startPoint;
layout(location=1) in vec3 endPoint;
layout(location=2) in vec2 detail;
layout(location=3) in uint presence;
uniform mat3 camera;
uniform vec2 scale,center,stroke;
uniform uint earlier,later;
uniform int mode;
uniform float floorRank,isolate,separation,midpoint;
flat out vec4 pigment;
void main(){
  bool a=(presence&earlier)!=0u,b=(presence&later)!=0u;
  bool visible=mode==0?a:mode==1?b:a||b;
  float z=detail.x;
  bool selected=abs(z-floorRank)<.1;
  if(!visible||(!selected&&isolate>0.)){
    gl_Position=vec4(3.,3.,0.,1.);pigment=vec4(0.);return;
  }
  vec3 lift=vec3(0.,0.,separation*(z-midpoint));
  vec3 p=(startPoint+lift)*camera,q=(endPoint+lift)*camera;
  vec2 d=q.xy-p.xy;
  vec2 n=vec2(-d.y,d.x)/max(length(d),.0000001);
  vec3 eye=gl_VertexID<2?p:q;
  vec2 offset=n*stroke*(gl_VertexID%2==0?-1.:1.);
  gl_Position=vec4(center+scale*eye.xy+offset,0.,1.);
  vec3 ice=vec3(.32,.74,1.),warm=vec3(1.,.55,.24),silver=vec3(.60,.74,.81);
  vec3 ink=mode==0?ice:mode==1?vec3(.86,.93,.93):a&&b?silver:b?warm:ice;
  float weight=detail.y;
  float value=weight*(.94+.42*eye.z)*(selected?1.22:.85);
  if(weight>.9&&mode==1)ink=warm;
  if(mode==2&&a&&b)value*=.68;
  pigment=vec4(ink,clamp(value,.068,.98));
}`;
const fragment=`#version 300 es
precision highp float;
flat in vec4 pigment;
out vec4 pixel;
void main(){pixel=pigment;}`;

function shaders(gl){
  const shader=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const stage=gl.createShader(type);
    gl.shaderSource(stage,source);gl.compileShader(stage);
    if(!gl.getShaderParameter(stage,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(stage));
    gl.attachShader(shader,stage);gl.deleteShader(stage);
  }
  gl.linkProgram(shader);
  if(!gl.getProgramParameter(shader,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(shader));
  return shader;
}

export const separation=(s,v)=>s.explode&&!v.flat?.22/Math.max(1,s.data.levels.length-1):0;

function sides(s,w,run){
  const cut=Math.round(w*s.split);
  if(s.view==="wipe"){
    if(cut>0)run(0,0,cut);
    if(cut<w)run(1,cut,w-cut);
  }else run(s.view==="change"?2:1,0,w);
}

export class Wire{
  constructor(gl){
    this.gl=gl;
    this.program=shaders(gl);
    const fields="camera scale center stroke earlier later mode floorRank isolate separation midpoint".split(" ");
    this.u=Object.fromEntries(fields.map(k=>[k,gl.getUniformLocation(this.program,k)]));
  }
  clear(){
    if(!this.buffer)return;
    this.gl.deleteBuffer(this.buffer);this.gl.deleteVertexArray(this.vao);
    this.buffer=this.vao=null;
  }
  draw(v,s){
    const {gl,u}=this,{w,h,cx,cy,zoom}=v;
    const W=gl.drawingBufferWidth,H=gl.drawingBufferHeight;
    gl.useProgram(this.program);
    if(!this.buffer){
      this.vao=gl.createVertexArray();gl.bindVertexArray(this.vao);
      this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER,s.data.vertices,gl.STATIC_DRAW);
      for(let i=0;i<4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribDivisor(i,1);}
      gl.vertexAttribPointer(0,3,gl.FLOAT,false,36,0);
      gl.vertexAttribPointer(1,3,gl.FLOAT,false,36,12);
      gl.vertexAttribPointer(2,2,gl.FLOAT,false,36,24);
      gl.vertexAttribIPointer(3,1,gl.UNSIGNED_INT,36,32);
    }
    gl.bindVertexArray(this.vao);gl.viewport(0,0,W,H);
    gl.disable(gl.CULL_FACE);gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_COLOR,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix3fv(u.camera,false,v.camera);
    gl.uniform2f(u.scale,2*zoom/w,-2*zoom/h);
    gl.uniform2f(u.center,2*cx/w-1,1-2*cy/h);
    const width=v.flat?.98:v.mobile?.65:.78;
    gl.uniform2f(u.stroke,width/w,-width/h);
    gl.uniform1ui(u.earlier,(1<<s.a)>>>0);gl.uniform1ui(u.later,(1<<s.b)>>>0);
    gl.uniform1f(u.separation,separation(s,v));
    gl.uniform1f(u.midpoint,(s.data.levels.length-1)/2);
    gl.uniform1f(u.floorRank,s.y);gl.uniform1f(u.isolate,v.flat?1:0);
    gl.enable(gl.SCISSOR_TEST);
    sides(s,W,(mode,left,width)=>{
      gl.scissor(left,0,width,H);gl.uniform1i(u.mode,mode);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,s.data.vertices.length/9);
    });
    gl.disable(gl.SCISSOR_TEST);gl.disable(gl.BLEND);gl.bindVertexArray(null);
  }
}

// Canvas fallback shares the geometry, selection, camera and time mask.
export function drawWire(c,v,s){
  const {vertices,levels}=s.data,masks=new Uint32Array(vertices.buffer);
  const lift=separation(s,v),middle=(levels.length-1)/2;
  const {zoom,cx,cy,camera:[a,b,g,d,e,f]}=v;
  sides(s,v.w,(mode,x,w)=>{
    c.save();c.beginPath();c.rect(x,0,w,v.h);c.clip();
    const paths=Array.from({length:12},()=>new Path2D());
    for(let k=0;k<vertices.length;k+=9){
      const rank=vertices[k+6];
      if(v.flat&&rank!==s.y)continue;
      const mask=masks[k+8],early=mask&1<<s.a,late=mask&1<<s.b;
      if(mode===0?!early:mode===1?!late:!early&&!late)continue;
      const intensity=vertices[k+7];
      const group=mode===0?0:mode===1?(intensity===1?1:2):early&&late?3:late?1:0;
      const path=paths[group*3+(intensity===1?2:intensity>.5?1:0)];
      const z=lift*(rank-middle);
      for(let i=k;i<=k+3;i+=3){
        const X=vertices[i],Y=vertices[i+1],Z=vertices[i+2]+z;
        const u=cx+zoom*(X*a+Y*b+Z*g),t=cy+zoom*(X*d+Y*e+Z*f);
        if(i===k)path.moveTo(u,t);else path.lineTo(u,t);
      }
    }
    c.lineWidth=v.flat?1:.78;
    for(const i of [9,10,11,0,1,2,3,4,5,6,7,8]){
      c.strokeStyle=["#56bbff","#ff9651","#e3eff1","#768e9d"][Math.floor(i/3)];
      c.globalAlpha=[.37,.66,.95][i%3]*(i>=9?.68:1);c.stroke(paths[i]);
    }
    c.restore();
  });
}
