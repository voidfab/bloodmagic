// Surface, accumulated attenuation, marks and linework all use the same
// orthographic transform. Part zero is empty space in the picking buffer.
export const surfaceVS = `#version 300 es
layout(location=0) in vec4 vertex;
uniform vec3 origin, right, up, eye, size;
uniform vec2 offset;
uniform vec4 clipPlane;
uniform float isolate, pointSize;
out vec3 view;
out float clipping;
flat out float id;
void main() {
  vec3 p = vertex.xyz - origin;
  view = vec3(dot(p,right), dot(p,up), dot(p,eye));
  id = vertex.w;
  clipping = dot(vec4(vertex.xyz, 1.), clipPlane);
  gl_Position = vec4(view.xy*size.xy + offset, -view.z*size.z, 1.);
  if (isolate > 0. && id != isolate) gl_Position = vec4(2.,2.,2.,1.);
  gl_PointSize = pointSize;
}`;

export const surfaceFS = `#version 300 es
precision highp float;
in vec3 view;
in float clipping;
flat in float id;
uniform bool accumulate;
uniform float selected;
out vec4 value;
void main() {
  vec3 n = normalize(cross(dFdx(view), dFdy(view)));
  if (clipping > 0.) discard;
  if (accumulate) {
    float r = 1. - abs(n.z);
    float density = .018 + .085*r*r + .55*pow(r, 8.);
    value = vec4(density, selected == id ? density : 0., r*r*.14, 1.);
  } else {
    value = vec4(.5 + .5*n, id/255.);
  }
}`;

export const fullVS = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2);
  gl_Position = vec4(p*2.-1.,0.,1.);
}`;

export const inkFS = `#version 300 es
precision highp float;
uniform highp sampler2D surface, depth, exposure, glyphs;
uniform vec3 paper, pen, hot, film, right, up, eye, size, origin, contour;
uniform vec2 offset;
uniform vec2 dimensions, texel;
uniform float selected, gain, density, weight;
uniform int style;
out vec4 color;
const vec2 axis[4] = vec2[4](vec2(1,0),vec2(0,1),vec2(.707,.707),vec2(.707,-.707));
vec2 coord(vec2 xy) { return clamp(xy, vec2(.5), dimensions-.5)*texel; }
float sel(vec4 s) { return abs(s.a*255.-selected) < .5 ? 1. : 0.; }
void main() {
  vec2 pixel = gl_FragCoord.xy;
  vec2 cell = vec2(0.);
  if (style == 3) {
    vec2 stride = max(floor(vec2(4.8,7.4)*density),vec2(4.,6.));
    cell = fract(pixel/stride);
    pixel = (floor(pixel/stride)+.5)*stride;
  }
  vec2 uv = coord(pixel);
  vec4 a = texture(surface,uv);
  float z = texture(depth,uv).x;
  // Reconstruct object-space elevation from orthographic depth. Evaluate
  // the derivatives before any discard, including at the silhouette.
  vec2 xy = (2.*pixel/dimensions - 1. - offset)/size.xy;
  vec3 world = origin + right*xy.x + up*xy.y + eye*((1.-2.*z)/size.z);
  float level = dot(world,contour);
  float slope = max(.000001,fwidth(level));
  float hi = sel(a);
  float solid = step(.001,a.a);
  float edge = 0., silhouette = 0.;
  float width = style == 3 ? density*2.4 : weight;
  // Symmetric depth differences cancel a sloped plane. A separate
  // normal test brings back creases without exposing triangulation.
  for (int i=0; i<4; i++) {
    vec2 d = axis[i]*width;
    vec2 u = coord(pixel+d), v = coord(pixel-d);
    vec4 b = texture(surface,u), c = texture(surface,v);
    float dz = abs(texture(depth,u).x + texture(depth,v).x - 2.*z)*gain;
    float dn = length(b.rgb-c.rgb);
    float ink = max(smoothstep(.17,.52,dn), smoothstep(1.3,3.4,dz));
    edge = max(edge,ink);
    silhouette = max(silhouette, step(.001, abs(a.a-b.a)+abs(a.a-c.a)));
    if (solid == 0.) hi = max(hi, max(sel(b),sel(c)));
  }
  edge = max(edge,silhouette);
  vec3 n = a.rgb*2.-1.;
  float light = clamp(dot(n,vec3(-.36,.78,.51)),0.,1.);
  vec3 pigment = mix(pen,hot,hi);
  float alpha = max(solid, edge);
  if (alpha < .001) discard;
  vec3 result;
  if (style == 1) {
    vec3 f = texture(exposure, uv).rgb;
    float rim = pow(1.-max(n.z,0.), 3.);
    float value = min(1., f.r*.64 + .065*light + .18*rim + edge*.4);
    float spot = max(hi*.67, smoothstep(.0,.14,f.g));
    vec3 tint = mix(film,pen,smoothstep(.26,1.,value));
    result = mix(paper,mix(tint,hot,spot),min(1.,value+spot*.24));
    alpha *= .95;
  } else if (style == 4) {
    float spacing = abs(fract(level+.5)-.5);
    float heavy = 1.-step(.5,abs(mod(floor(level+.5)+2.,5.)-2.));
    float fine = spacing/slope;
    float trace = 1.-smoothstep(.015,density*(.53+.42*heavy),fine);
    trace *= (1.-smoothstep(.45,1.,slope)) * smoothstep(.0002,.003,slope);
    float shade = .035 + .23*light + .11*hi;
    float value = max(.87*edge,mix(shade,.64+.33*heavy,trace));
    result = mix(paper,pigment,value);
  } else if (style == 3) {
    float lit = (.1 + .58*light + .14*(1.-n.z) + .24*edge)*solid;
    float glyph = floor(clamp(lit,0.,1.)*11.99);
    vec2 sampleAt = vec2((glyph+cell.x)/12., 1.-cell.y);
    float mark = texture(glyphs,sampleAt).r;
    result = mix(paper,pigment,min(1.,mark*1.26 + hi*.09));
    alpha *= solid;
  } else {
    float hatch = step(.765,fract((pixel.x*.53+pixel.y)/(4.5*density)));
    float tone = .013 + .056*light + .044*hatch*(1.-light) + hi*.23;
    float lead = mix(tone*solid, .81+.19*max(hi,silhouette), edge);
    result = mix(paper, pigment, lead);
    if (style == 2) alpha *= .066;
  }
  color = vec4(result*alpha, alpha);
}`;

export const pointFS = `#version 300 es
precision highp float;
in float clipping;
flat in float id;
uniform vec3 pen, hot;
uniform float selected;
uniform highp sampler2D depth;
uniform vec2 texel;
out vec4 color;
void main() {
  if (clipping > 0.) discard;
  vec2 q = gl_PointCoord-.5;
  float coverage = 1.-smoothstep(.06,.26,dot(q,q));
  float z = texture(depth,gl_FragCoord.xy*texel).r;
  float front = exp(-120.*max(0.,gl_FragCoord.z-z));
  float hi = selected == id ? 1. : 0.;
  float alpha = coverage*min(.97,.10+front*.78+.16*hi);
  color = vec4(mix(pen,hot,hi)*alpha,alpha);
}`;

// Native section output is a pair of XYZI vertices per segment. Expand
// it into a screen-space strip instead of relying on wide-line support.
export const cutVS = `#version 300 es
layout(location=0) in vec4 a;
layout(location=1) in vec4 b;
uniform vec3 origin, right, up, size;
uniform vec2 offset, dimensions;
uniform float weight, isolate;
vec2 project(vec3 p) {
  return vec2(dot(p-origin,right),dot(p-origin,up))*size.xy + offset;
}
void main() {
  vec2 u = project(a.xyz);
  vec2 v = project(b.xyz);
  vec2 delta = (v-u)*dimensions;
  vec2 normal = vec2(-delta.y,delta.x)/max(length(delta),.00001);
  vec2 end = gl_VertexID < 2 ? u : v;
  vec2 pad = normal*((gl_VertexID & 1) == 1 ? 1. : -1.)*weight/dimensions;
  gl_Position = vec4(end+pad,0.,1.);
  if (isolate > 0. && a.w != isolate) gl_Position = vec4(2.,2.,2.,1.);
}`;
export const cutFS = `#version 300 es
precision highp float;
uniform vec3 hot;
out vec4 color;
void main() { color = vec4(hot,1.); }
`;
