import {visibleParts} from "./camera.js";
import {rgb} from "./inks.js";
import * as shader from "./shaders.js";

function program(gl, vertex, fragment) {
  const object = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const s = gl.createShader(kind);
    gl.shaderSource(s,source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(object,s);
    gl.deleteShader(s);
  }
  gl.linkProgram(object);
  if (!gl.getProgramParameter(object,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(object));
  const uniforms = [];
  for (let i = 0; i < gl.getProgramParameter(object,gl.ACTIVE_UNIFORMS); ++i) {
    const {name,type} = gl.getActiveUniform(object,i);
    const address = gl.getUniformLocation(object,name);
    const fn = ({
      [gl.FLOAT]:gl.uniform1f, [gl.FLOAT_VEC2]:gl.uniform2fv,
      [gl.FLOAT_VEC3]:gl.uniform3fv, [gl.FLOAT_VEC4]:gl.uniform4fv,
    })[type] || gl.uniform1i;
    uniforms.push(values => fn.call(gl,address,values[name]));
  }
  return values => {
    gl.useProgram(object);
    for (const uniform of uniforms) uniform(values);
  };
}

function glyphRamp() {
  const canvas = document.createElement("canvas");
  const chars = ".:•+x=zr2A#@";
  canvas.width = 32*chars.length;
  canvas.height = 48;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "black";
  ctx.fillRect(0,0,canvas.width,48);
  ctx.font = '44px "JetBrains Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillStyle = "white";
  for (let i = 0; i < chars.length; i++) ctx.fillText(chars[i],32*i+16,39);
  return canvas;
}

// Reuse one set of GPU resources across the main drawing, orthographic
// details and export. Paint the main view last to retain its picking IDs.
export function renderer(kernel, lost, restored) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {alpha:true,antialias:false,depth:false});
  if (!gl) throw Error("This drawing needs WebGL 2. Enable hardware acceleration and reload.");
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); lost?.(); });
  canvas.addEventListener("webglcontextrestored", () => restored?.());
  const surface = program(gl,shader.surfaceVS,shader.surfaceFS);
  const ink = program(gl,shader.fullVS,shader.inkFS);
  const cloud = program(gl,shader.surfaceVS,shader.pointFS);
  const section = program(gl,shader.cutVS,shader.cutFS);
  const maxSide = Math.min(8192,gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));

  function texture(unit, filter = gl.NEAREST) {
    const object = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,object);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return object;
  }

  const targets = [texture(0),texture(1),texture(2)];
  texture(3,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,glyphRamp());
  const geometry = gl.createFramebuffer(), film = gl.createFramebuffer();
  let capacityW = 0, capacityH = 0, pick;
  function prepare(width, height) {
    if (capacityW === width && capacityH === height) return;
    capacityW = canvas.width = width;
    capacityH = canvas.height = height;
    for (const [unit, target] of targets.entries()) {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D,target);
      const depth = unit === 1;
      gl.texImage2D(gl.TEXTURE_2D,0,depth?gl.DEPTH_COMPONENT24:gl.RGBA8,width,height,0,
        depth?gl.DEPTH_COMPONENT:gl.RGBA,depth?gl.UNSIGNED_INT:gl.UNSIGNED_BYTE,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,unit === 2 ? film : geometry);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,depth?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target,0);
    }
    for (const target of [geometry,film]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER,target);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw Error("Not enough graphics memory for the drawing.");
      }
    }
  }

  function stream(cut = false) {
    const vao = gl.createVertexArray(), buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for (let i = 0; i < (cut ? 2 : 1); i++) {
      gl.vertexAttribPointer(i,4,gl.FLOAT,false,cut ? 32 : 16,i*16);
      gl.enableVertexAttribArray(i);
      if (cut) gl.vertexAttribDivisor(i,1);
    }
    return {vao,store(data) {
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
    }};
  }
  const lines = stream(true), marks = stream(), solid = stream();
  const elements = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);
  gl.enable(gl.SCISSOR_TEST);
  gl.clearColor(0,0,0,0);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  let uploaded, revision, pattern, marked, cutKey, segments;

  // Fit a single reusable framebuffer even on a small GPU. The caller
  // specifies the same CSS-pixel sheet for a window and a large print.
  function begin(mesh, width, height, requested) {
    const ratio = Math.min(requested,maxSide/width,maxSide/height,Math.sqrt(12e6/(width*height)));
    prepare(Math.max(1,Math.ceil(width*ratio)),Math.max(1,Math.ceil(height*ratio)));
    gl.bindVertexArray(solid.vao);
    if (uploaded !== mesh) {
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
      uploaded = mesh;
      revision = -1;
    }
    if (revision !== mesh.revision) {
      solid.store(mesh.vertices);
      revision = mesh.revision;
      marked = cutKey = undefined;
    }
    return ratio;
  }

  function draw(ctx, cam, palette, options, requested) {
    const {port:r, isolate} = cam;
    const {selected = -1, style = "ink", cut, thickness = 1, samples = 380000} = options;
    const w = Math.min(capacityW,Math.max(1,Math.round(r.w*requested)));
    const h = Math.min(capacityH,Math.max(1,Math.round(r.h*requested)));
    const density = Math.min(w/r.w,h/r.h);
    const weight = Math.max(.86, density*.49*thickness);
    const uniforms = {
      ...cam, isolate:isolate+1, selected:selected < 0 ? -1 : selected+1,
      dimensions:[w,h], texel:[1/capacityW,1/capacityH], clipPlane:cut?.plane || [0,0,0,0],
      surface:0, depth:1, exposure:2, glyphs:3,
      contour:options.contour || [0,1,0],
      style:["ink","xray","points","type","relief"].indexOf(style),
      paper:rgb(palette.paper), pen:rgb(palette.pen), hot:rgb(palette.hot), film:rgb(palette.film),
      gain:cam.depth*2*cam.scale*density/weight,
      pointSize:Math.max(1.35,1.32*density), accumulate:0, density, weight,
    };
    gl.viewport(0,0,w,h);
    gl.scissor(0,0,w,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,geometry);
    gl.bindVertexArray(solid.vao);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    surface(uniforms);
    gl.drawElements(gl.TRIANGLES,uploaded.indices.length,gl.UNSIGNED_INT,0);
    gl.disable(gl.DEPTH_TEST);
    if (style === "xray") {
      gl.bindFramebuffer(gl.FRAMEBUFFER,film);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE);
      surface({...uniforms,accumulate:1});
      gl.drawElements(gl.TRIANGLES,uploaded.indices.length,gl.UNSIGNED_INT,0);
      gl.disable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindVertexArray(null);
    ink(uniforms);
    gl.drawArrays(gl.TRIANGLES,0,3);

    if (style === "points") {
      if (marked !== revision || pattern !== samples) {
        marks.store(kernel.points(uploaded,samples));
        marked = revision;
        pattern = samples;
      }
      cloud(uniforms);
      gl.bindVertexArray(marks.vao);
      gl.enable(gl.BLEND);
      gl.drawArrays(gl.POINTS,0,samples);
      gl.disable(gl.BLEND);
    }
    if (cut) {
      const key = cut.index+"/"+cut.cut;
      if (cutKey !== key) {
        const endpoints = kernel.section(uploaded,cut.index,cut.cut);
        segments = endpoints.length/8;
        lines.store(endpoints);
        cutKey = key;
      }
      section({...uniforms,weight:density*1.7});
      gl.bindVertexArray(lines.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,segments);
    }
    ctx.drawImage(canvas,0,capacityH-h,w,h,r.x,r.y,r.w,r.h);
    pick = {r,w,h};
  }

  function partAt(x,y) {
    if (!pick) return -1;
    const {r,w,h} = pick;
    const i = Math.floor((x-r.x)*w/r.w), j = h-1-Math.floor((y-r.y)*h/r.h);
    if (i < 0 || j < 0 || i >= w || j >= h) return -1;
    const pixel = new Uint8Array(4);
    gl.bindFramebuffer(gl.FRAMEBUFFER,geometry);
    gl.readPixels(i,j,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    return pixel[3]-1;
  }

  // Downsample integer part IDs only on settled drawings. Leaders land on
  // visible surfaces even when a part's centroid is hidden or in a hole.
  const samples = gl.createFramebuffer();
  const tile = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER,tile);
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,320,320);
  gl.bindFramebuffer(gl.FRAMEBUFFER,samples);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,tile);
  function visible() {
    const {r,w,h} = pick;
    const q = Math.min(320/w,320/h,1);
    const cols = Math.max(1,Math.round(w*q)), rows = Math.max(1,Math.round(h*q));
    const data = new Uint8Array(cols*rows*4);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,geometry);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,samples);
    gl.blitFramebuffer(0,0,w,h,0,0,cols,rows,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER,samples);
    gl.readPixels(0,0,cols,rows,gl.RGBA,gl.UNSIGNED_BYTE,data);
    gl.enable(gl.SCISSOR_TEST);
    return visibleParts(uploaded.parts,r,data,cols,rows);
  }
  return {name:"webgl2",begin,draw,partAt,visible};
}
