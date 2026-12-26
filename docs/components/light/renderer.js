import {project,splat,quad,pyramid,develop} from "./shaders.js";
import {apply} from "./instrument.js";

// Build a multiscale radiance image. The blur spans six octaves so
// a single filament can have both a sharp core and a very broad halo.
export function lightField(canvas, instrument, onLost) {
  const gl = canvas.getContext("webgl2",{
    antialias:false, alpha:false, depth:false, stencil:false,
    premultipliedAlpha:false, preserveDrawingBuffer:true,
  });
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) {
    throw Error("Floating point framebuffers are unavailable.");
  }
  const tex=gl.TEXTURE_2D, framebuffer=gl.FRAMEBUFFER;
  function module(kind,source) {
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  function program(vertex,fragment) {
    const p=gl.createProgram();
    for (const shader of [module(gl.VERTEX_SHADER,vertex),module(gl.FRAGMENT_SHADER,fragment)]) {
      gl.attachShader(p,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    return {use:() => gl.useProgram(p), at:n => gl.getUniformLocation(p,n), dispose:() => gl.deleteProgram(p)};
  }
  const dots=program(project.replace("$KERNEL",() => instrument.source),splat);
  const blur=program(quad,pyramid);
  const finish=program(quad,develop);
  const layers = 7;
  finish.use();
  for (let i=0;i<layers;i++) gl.uniform1i(finish.at("l"+i),i);
  const controls=dots.at("data[0]"), bloom=finish.at("bloom");

  function texture(w,h,format,filter) {
    const id=gl.createTexture();
    gl.bindTexture(tex,id);
    gl.texStorage2D(tex,1,format,w,h);
    for (const q of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(tex,q,gl.CLAMP_TO_EDGE);
    for (const q of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(tex,q,filter);
    return id;
  }
  let levels=[],field,columns,rows;
  function clear() {
    for (const level of levels) {
      gl.deleteFramebuffer(level.fbo);
      gl.deleteTexture(level.id);
    }
    levels=[];
  }
  function resize(width,height) {
    clear();
    for (let i=0;i<layers;i++) {
      const w=Math.max(1,width>>i), h=Math.max(1,height>>i);
      const id=texture(w,h,gl.RGBA16F,gl.LINEAR);
      const fbo=gl.createFramebuffer();
      levels.push({id,fbo,w,h});
      gl.bindFramebuffer(framebuffer,fbo);
      gl.framebufferTexture2D(framebuffer,gl.COLOR_ATTACHMENT0,tex,id,0);
      if (gl.checkFramebufferStatus(framebuffer)!==gl.FRAMEBUFFER_COMPLETE) {
        throw Error("The image is too large for this GPU.");
      }
    }
  }
  function bind({w,h,fbo}) {
    gl.bindFramebuffer(framebuffer,fbo);
    gl.viewport(0,0,w,h);
  }
  function render(t,view,quality) {
    const {width,height}=canvas;
    const {samples,cols,rows:lines}=quality;
    const frame=view.dial ? instrument.dial(view.dial,width,samples,cols,lines)
      : view.relief ? instrument.relief(view.relief,width,height,samples,cols,lines)
      : instrument.scene(t,width,height,samples,cols,lines,view.signal);
    if (!view.dial && !view.relief) apply(frame.controls,view);

    gl.activeTexture(gl.TEXTURE0);
    if (levels[0]?.w!==width || levels[0].h!==height) resize(width,height);
    if (cols!==columns || lines!==rows) {
      if (field) gl.deleteTexture(field);
      columns=cols; rows=lines;
      field=texture(cols*2,rows,gl.RGBA32F,gl.NEAREST);
    }
    gl.bindTexture(tex,field);
    gl.texSubImage2D(tex,0,0,0,cols*2,lines,gl.RGBA,gl.FLOAT,frame.grid);
    bind(levels[0]);
    gl.clear(gl.COLOR_BUFFER_BIT);
    dots.use();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.uniform4fv(controls,frame.controls);
    gl.drawArrays(gl.POINTS,0,samples);
    gl.disable(gl.BLEND);

    blur.use();
    for (let i=1;i<levels.length;i++) {
      gl.bindTexture(tex,levels[i-1].id);
      bind(levels[i]);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    finish.use();
    bind({w:width,h:height,fbo:null});
    for (const [i,{id}] of levels.entries()) {
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(tex,id);
    }
    gl.uniform1f(bloom,frame.controls[11]);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  canvas.addEventListener("webglcontextlost",onLost,{once:true});
  return {render, name:"WebGL 2", dispose(){
    canvas.removeEventListener("webglcontextlost",onLost);
    clear();
    if (field) gl.deleteTexture(field);
    for (const p of [dots,blur,finish]) p.dispose();
  }};
}
