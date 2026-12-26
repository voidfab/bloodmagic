// One unsigned word per measured return. Concatenating each sweep's bins
// from strong to weak lets the floor control change the draw count without
// reprojecting or uploading the original volume on every drag.
export function returnsByLevel(s){
  const count=new Uint32Array(256);
  for(const code of s.codes)count[code]++;
  const offsets=new Uint32Array(257);
  for(let v=255;v>=1;v--)offsets[v]=offsets[v+1]+count[v];
  const vertices=new Uint32Array(offsets[1]);
  const cursor=offsets.slice(1);
  for(let i=0;i<s.codes.length;i++){
    const code=s.codes[i];
    if(code)vertices[cursor[code]++]=(i<<8)|code;
  }
  return {offsets,vertices};
}

const vertex=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in uint word;
uniform highp sampler2D rays;
uniform highp sampler2D ramp;
uniform vec4 sweep;
uniform vec4 camera;
uniform vec4 screen;
uniform vec4 cut;
uniform vec3 pen;
out vec4 tint;
void main(){
  uint sampleID=word>>8u;
  int code=int(word & 255u);
  uint row=sampleID/uint(sweep.x);
  uint gate=sampleID-row*uint(sweep.x);
  vec4 v=texelFetch(rays,ivec2(int(row),int(sweep.w)),0);
  float distance=sweep.y+sweep.z*float(gate);
  const float R=8494.666667;
  float u=distance*(distance+2.*R*v.z);
  // Rationalised height avoids cancellation in single precision.
  float h=u/(sqrt(R*R+u)+R);
  vec2 p=v.xy*(R*atan(distance*v.w,R+distance*v.z));
  float side=dot(cut.xy,p);
  if(h>12.||h<0.||side*cut.z < -0.35){
    gl_Position=vec4(2.,2.,2.,1.);
    gl_PointSize=1.;
    tint=vec4(0.);
    return;
  }
  float x=dot(camera.xy,p);
  float y=dot(vec2(-camera.y,camera.x),p)*camera.z+h*camera.w*cut.w;
  gl_Position=vec4(screen.xy+vec2(x,y)*screen.zw,0.,1.);
  float size=clamp(distance*pen.y*pen.x,1.0*pen.z,3.2*pen.z);
  gl_PointSize=size;
  vec3 colour=texelFetch(ramp,ivec2(code,0),0).rgb;
  float strength=smoothstep(94.,143.,float(code));
  float depth=dot(vec2(-camera.y,camera.x),p)/150.;
  float fog=0.78-0.24*depth;
  tint=vec4(colour*fog,mix(0.065,0.50,strength));
}`;

const fragment=`#version 300 es
precision highp float;
in vec4 tint;
out vec4 pixel;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float falloff=1.-smoothstep(.50,1.25,dot(q,q));
  pixel=vec4(tint.rgb,tint.a*falloff);
}`;

function compile(gl,type,src){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,src);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  return shader;
}

export function echoes(gl,palette){
  const program=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=compile(gl,type,src);
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const at=name=>gl.getUniformLocation(program,name);
  const uniforms=Object.fromEntries(["camera","screen","cut","pen","sweep"].map(name=>[name,at(name)]));
  function texture(name,unit){
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.uniform1i(at(name),unit);
  }
  texture("ramp",1);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,256,1,0,gl.RGBA,gl.UNSIGNED_BYTE,palette);
  texture("rays",0);
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.enableVertexAttribArray(0);gl.vertexAttribIPointer(0,1,gl.UNSIGNED_INT,0,0);
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);
  gl.clearColor(6/255,9/255,11/255,1);
  let batches,volume;
  function upload(v){
    const rows=Math.max(...v.slices.map(s=>s.az.length));
    const angles=new Float32Array(rows*v.slices.length*4);
    const rad=Math.PI/180;
    let bytes=0;
    batches=v.slices.map((s,k)=>{
      for(let i=0;i<s.az.length;i++){
        const start=(k*rows+i)*4,a=s.az[i]*rad,e=s.el[i]*rad;
        angles[start]=Math.sin(a);angles[start+1]=Math.cos(a);
        angles[start+2]=Math.sin(e);angles[start+3]=Math.cos(e);
      }
      const {offsets,vertices}=returnsByLevel(s);
      const first=bytes/4;bytes+=vertices.byteLength;
      return {s,k,offsets,vertices,first};
    });
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,rows,v.slices.length,0,gl.RGBA,gl.FLOAT,angles);
    gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.STATIC_DRAW);
    for(const batch of batches){
      gl.bufferSubData(gl.ARRAY_BUFFER,batch.first*4,batch.vertices);
      delete batch.vertices;
    }
    if(gl.getError()!==gl.NO_ERROR)throw Error("Could not allocate radar buffers.");
    volume=v;
  }
  return (v,view,min)=>{
    if(volume!==v)upload(v);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const {w,h,d,x0,y0,scale,ex,ey,depth,lift,axis,side,vertical}=view;
    gl.uniform4f(uniforms.camera,ex,ey,depth,lift);
    gl.uniform4f(uniforms.screen,2*x0/w-1,1-2*y0/h,2*scale/w,2*scale/h);
    gl.uniform4f(uniforms.cut,Math.cos(axis),-Math.sin(axis),side,vertical);
    const threshold=Math.max(1,Math.min(256,Math.ceil((min+33)*2)));
    let count=0;
    for(const {s,k,offsets,first} of batches){
      gl.uniform4f(uniforms.sweep,s.cols,s.offset,s.step,k);
      gl.uniform3f(uniforms.pen,scale*d,5.6/s.az.length,d);
      gl.drawArrays(gl.POINTS,first,offsets[threshold]);
      count+=offsets[threshold];
    }
    return count;
  };
}
