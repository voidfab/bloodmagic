export const project = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D grid;
uniform vec4 data[11];
out vec3 energy;
#define BM_DATA highp sampler2D
#define BM_CONFIG vec4 controls[11]
vec4 bmFetch(highp sampler2D f,int column,int row,int width) {
  return texelFetch(f,ivec2(column,row),0);
}
$KERNEL
void main(){
  Photon ray=bmPhoton(uint(gl_VertexID),grid,data);
  gl_Position=vec4(ray.screen,0.,1.);
  gl_PointSize=ray.size;
  energy=ray.energy;
}`;

export const splat = `#version 300 es
precision highp float;
in vec3 energy;
out vec4 color;
void main(){
  vec2 a=gl_PointCoord-.5;
  float w=max(0.,1.-4.*dot(a,a));
  color=vec4(w*w*energy,1.);
}`;

export const quad = `#version 300 es
precision highp float;
out vec2 uv;
void main(){
  uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;

export const pyramid = `#version 300 es
precision highp float;
uniform highp sampler2D src;
in vec2 uv;
out vec4 frag;
void main(){
  vec2 texel=1./vec2(textureSize(src,0));
  vec3 x=texture(src,uv).rgb*4.;
  x+=texture(src,uv+texel).rgb+texture(src,uv-texel).rgb;
  texel.y=-texel.y;
  x+=texture(src,uv+texel).rgb+texture(src,uv-texel).rgb;
  frag=vec4(.125*x,1.);
}`;

export const develop = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 frag;
uniform highp sampler2D l0,l1,l2,l3,l4,l5,l6;
uniform float bloom;
vec3 film(vec3 x) {
  return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
}
void main(){
  vec2 p=uv-.5; vec2 s=p*dot(p,p)*.008;
  vec3 e=vec3(texture(l0,uv+s).r,texture(l0,uv).g,texture(l0,uv-s).b);
  vec3 glow=texture(l1,uv).rgb*.29+texture(l2,uv).rgb*.21+texture(l3,uv).rgb*.19+
            texture(l4,uv).rgb*.19+texture(l5,uv).rgb*.18+texture(l6,uv).rgb*.22;
  float r=length((uv-.5)*vec2(1.35,1.));
  vec3 flare=vec3(0.);
  for(int i=1;i<=6;i++){
    vec2 step=vec2(float(i*i)*.005,0.);
    flare+=(texture(l3,uv-step).rgb+texture(l3,uv+step).rgb)/(float(i)+.2);
  }
  vec3 x=(e+glow*bloom+flare*bloom*vec3(.019,.015,.011))*(1.-smoothstep(.37,1.06,r));
  vec3 c=pow(film(x),vec3(.49))+vec3(.004,.006,.011);
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
  frag=vec4(c+.031*grain,1.);
}`;
