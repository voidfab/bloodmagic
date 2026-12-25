import {pigments} from "./screen.js";
import {passes} from "./passes.js";

const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec4 data;
layout(location=1) in vec4 endData;
layout(location=2) in vec2 corner;
uniform vec2 stroke;
uniform float depthScale;
uniform mat3 camera;
uniform vec2 scale, center;
uniform float lift, size, flatMap, bias, globe, plan;
out float facing;
out vec4 sampleData;
vec3 orient(vec3 p){
  p.z=p.z*(1.-flatMap)+lift;
  if(globe>.5&&globe<1.5){
    float curl=1.-plan;
    if(curl<.001)p=vec3(p.x,p.z,-p.y);
    else{
      vec2 a=p.xy*6.28318530718*curl;
      vec3 normal=vec3(sin(a.x)*cos(a.y),cos(a.x)*cos(a.y),-sin(a.y));
      float r=mix(.5,.15915494309,plan);
      p=(r/curl+p.z)*normal;
      p.y+=r*curl-r/curl;
    }
  }
  return globe>1.5?vec3(p.xy,-1.5):p*camera;
}
void main() {
  vec3 v=orient(data.xyz);
  vec2 offset=vec2(0.);
  sampleData=data;
  if(corner.y!=0.){
    vec3 finish=orient(endData.xyz);
    vec2 dir=finish.xy-v.xy;
    vec2 normal=vec2(-dir.y,dir.x)/max(length(dir),1e-8);
    offset=stroke*normal*corner.y;
    v=mix(v,finish,corner.x);
    sampleData=mix(data,endData,corner.x);
  }
  facing=2.*v.z;
  gl_Position=vec4(center+offset+v.xy*scale,-depthScale*v.z-bias,1.);
  gl_PointSize=size;
}`;

const fragment=`#version 300 es
precision highp float;
in vec4 sampleData;
in float facing;
out vec4 pixel;
uniform vec3 ink,light,ice;
uniform float alpha, plan, matrix, limit, interval, exposure, contourWidth;
uniform vec3 spot;
uniform vec4 tones[6];
uniform int kind;
uniform float signal, survey;
uniform highp sampler2D screenGrid;
void main(){
  float v=sampleData.w;
  vec3 rgb=mix(ink,light,smoothstep(.0,.75,v));
  rgb=mix(rgb,ice,smoothstep(.6,1.15,v));
  if(kind==6){
    float r=abs(length(sampleData.xy)-.5);
    float glow=.19*exp(-r*23.)+.57*exp(-r*108.);
    pixel=vec4(vec3(.011,.018,.027)+light*glow*(1.-smoothstep(0.,.22,plan)),1.);
  }else if(kind==5){
    vec2 xy=sampleData.xy*24.;
    vec2 lines=abs(fract(xy+.5)-.5)/max(fwidth(xy),vec2(.0001));
    float graticule=1.-smoothstep(.0,.85,min(lines.x,lines.y));
    float rim=pow(1.-clamp(facing,0.,1.),3.)*(1.-plan);
    vec3 tone=ink*(.095+rim*.51)+light*(.067*graticule+.36*rim*rim);
    pixel=vec4(tone,1.);
  }else if(kind==0||kind==3){
    float h=sampleData.z;
    float stepM=h/interval;
    float line=1.-smoothstep(.0,1.,abs(fract(stepM+.5)-.5)/max(.001,contourWidth*fwidth(stepM)));
    float major=1.-smoothstep(.0,1.3,abs(fract(stepM*.25+.5)-.5)/max(.0001,contourWidth*fwidth(stepM*.25)));
    float dry=smoothstep(.0001,.001,h);
    vec3 lit=ink*(.09+v*.45)+light*(.11+v*.23)*line*dry;
    if(survey>0.){
      lit=ink*(.04+v*.37)+light*(.11+.45*v)*line+ice*.56*major;
    }
    vec3 chart=ink*(.035+.20*v+.23*h/limit)+light*line*.62*dry+ice*.59*major*dry;
    vec3 sea=ink*(.27+.07*sin(1220.*sampleData.y));
    vec3 color=mix(lit,mix(sea,chart,dry),kind==3?1.:plan);
    if(matrix>0.){
      ivec2 dims=textureSize(screenGrid,0);
      vec2 i=(sampleData.xy+.5)*vec2(dims);
      float aa=clamp(length(fwidth(i))*.56,.006,.45);
      ivec2 cell=clamp(ivec2(floor(i)),ivec2(0),dims-1);
      float level=texelFetch(screenGrid,cell,0).r;
      float r=.08+.39*sqrt(max(level,0.));
      float dots=1.-smoothstep(r-aa,r+aa,length(fract(i)-.5));
      vec3 ramp=tones[0].rgb;
      for(int j=1;j<6;j++){
        ramp=mix(ramp,tones[j].rgb,smoothstep(tones[j-1].w,tones[j].w,level));
      }
      color=mix(color,vec3(.011,.018,.027)+ramp*dots*step(0.,level),matrix);
    }
    pixel=vec4(color*alpha,1.);
  }else if(kind==4){
    pixel=vec4(ink*(.03+v*.61)+light*v*(.097+plan*.65),1.);
  }else if(kind==1){
    vec2 q=gl_PointCoord-.5;
    float r2=dot(q,q);
    float falloff=1.-smoothstep(.06,.32,r2);
    if(signal>.99){
      float gain=exp(-190.*r2)*1.9+exp(-24.*r2)*.22+exp(-10.*r2)*.066;
      pixel=vec4(mix(spot,ice,.10)*alpha*gain*v*clamp(exposure,.6,1.3),1.);
    }else{
      vec3 tint=signal<0.?mix(light,ice,v):rgb;
      pixel=vec4(tint*alpha*falloff*v*exposure,1.);
    }
  }else{
    pixel=vec4(mix(light,spot,signal)*alpha*v,1.);
  }
}`;

function link(gl){
  const program=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  return program;
}

export class Renderer {
  constructor(gl){
    this.gl=gl;
    if(!gl)throw Error("This view needs WebGL 2.");
    this.program=link(gl);
    this.buffers=[];
    // WebGL lines can be limited to a single device pixel. Instance one
    // screen-aligned strip per segment on dense displays and PNG exports.
    this.strip=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,this.strip);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,-1,0,1,1,-1,1,1]),gl.STATIC_DRAW);
    gl.vertexAttribPointer(2,2,gl.FLOAT,false,0,0);
    this.texture=gl.createTexture();
    this.locations=Object.fromEntries(["camera","scale","center","size","alpha","lift","kind","ink","light","ice","spot","plan","matrix","limit","interval","flatMap","exposure","signal","survey","bias","globe","stroke","contourWidth","depthScale","tones[0]"]
      .map(n=>[n,gl.getUniformLocation(this.program,n)]));
  }
  updateDots(dots) {
    const gl=this.gl;
    gl.bindTexture(gl.TEXTURE_2D,this.texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,dots?.n??1,dots?.n??1,0,gl.RED,gl.FLOAT,dots?.tones??null);
  }
  upload({groups,dots}) {
    const gl=this.gl;
    this.updateDots(dots);
    for(const b of this.buffers)gl.deleteBuffer(b);
    this.buffers=[];
    const buffer=(target,data)=>{
      const b=gl.createBuffer();
      this.buffers.push(b);
      gl.bindBuffer(target,b);
      gl.bufferData(target,data,gl.STATIC_DRAW);
      return b;
    };
    this.groups=groups.map(g=>({count:g.indices?.length??g.vertices.length/4,
      data:buffer(gl.ARRAY_BUFFER,g.vertices),index:g.indices?buffer(gl.ELEMENT_ARRAY_BUFFER,g.indices):null}));
  }
  draw(view,colors,scene,probe) {
    const {camera,width,height,x,y,zoom,ratio,plan,matrix}=view;
    const gl=this.gl,u=this.locations;
    gl.viewport(0,0,gl.canvas.width,gl.canvas.height);
    gl.useProgram(this.program);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearColor(.011,.018,.027,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(u.camera,false,camera);
    gl.uniform2f(u.center,2*x/width-1,1-2*y/height);
    gl.uniform2f(u.scale,2*zoom/width,-2*zoom/height);
    for(const k of ["ink","light","ice","spot"]){
      const c=colors[k];
      gl.uniform3fv(u[k],[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255));
    }
    const depthScale=.4/Math.max(1,scene.high??1);
    gl.uniform1f(u.depthScale,depthScale);
    gl.uniform4fv(u["tones[0]"],pigments(colors,view.spectral));
    gl.uniform1f(u.plan,plan);
    gl.uniform2f(u.stroke,.84/width,-.84/height);
    gl.uniform1f(u.contourWidth,Math.max(1,.81*ratio));
    gl.uniform1f(u.matrix,matrix);
    gl.uniform1f(u.survey,scene.origin?1:0);
    gl.uniform1f(u.limit,scene.high??1);
    gl.uniform1f(u.interval,(scene.interval??1)/(scene.span??1));
    gl.uniform1f(u.exposure,Math.min(1.55,Math.pow(zoom/865,.76)));
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_COLOR);
    gl.enableVertexAttribArray(0);
    for(const pass of passes(view,scene,probe)){
      const {index,role,size,alpha,lift,signal,dx,flat,kind,solid}=pass;
      const g=this.groups[index];
      gl.uniform1f(u.signal,signal);
      gl.uniform1f(u.globe,!scene.earth?0:role==="atmosphere"?2:1);
      gl.uniform1f(u.bias,solid?0:.000975*depthScale);
      gl.uniform2f(u.center,2*(x+dx)/width-1,1-2*y/height);
      gl.depthMask(solid);
      if(solid)gl.disable(gl.BLEND);else gl.enable(gl.BLEND);
      gl.uniform1f(u.size,Math.max(1,size*ratio));
      gl.uniform1f(u.alpha,alpha);
      gl.uniform1f(u.lift,lift);
      gl.uniform1i(u.kind,kind);
      gl.uniform1f(u.flatMap,flat);
      gl.bindBuffer(gl.ARRAY_BUFFER,g.data);
      if(kind===2&&ratio>1.2){
        gl.enableVertexAttribArray(1);
        gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(0,4,gl.FLOAT,false,32,0);
        gl.vertexAttribPointer(1,4,gl.FLOAT,false,32,16);
        gl.vertexAttribDivisor(0,1);
        gl.vertexAttribDivisor(1,1);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,g.count/2);
        gl.vertexAttribDivisor(0,0);
        gl.vertexAttribDivisor(1,0);
        gl.disableVertexAttribArray(1);
        gl.disableVertexAttribArray(2);
        continue;
      }
      gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0);
      if(g.index){
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.index);
        if(role==="cells"){
          gl.disable(gl.DEPTH_TEST);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE,gl.ONE_MINUS_CONSTANT_ALPHA);
          gl.blendColor(0,0,0,matrix);
        }
        gl.drawElements(gl.TRIANGLES,g.count,gl.UNSIGNED_INT,0);
        if(role==="cells"){
          gl.enable(gl.DEPTH_TEST);
          gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_COLOR);
        }
      }else gl.drawArrays(kind===1?gl.POINTS:solid?gl.TRIANGLES:gl.LINES,0,g.count);
    }
  }
  dispose(){
    const gl=this.gl;
    for(const b of this.buffers)gl.deleteBuffer(b);
    gl.deleteBuffer(this.strip);
    gl.deleteProgram(this.program);
    gl.deleteTexture(this.texture);
  }
}
