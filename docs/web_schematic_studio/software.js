// Hardware-independent fallback. Blood computes visibility, normals and
// accumulated exposure. The canvas uses the same part IDs, poses, cut
// segments, surface samples and cameras as the WebGL drawing.
import {clamp, dot, visibleParts} from "./camera.js";
import {rgb} from "./inks.js";
import {mono} from "./draft.js";

function raster(kernel,mesh,cam,w,h,selected,cut) {
  const {origin:o, right:r, up:u, eye:e, offset, scale, port} = cam;
  const sx = scale*w/port.w, sy = scale*h/port.h;
  const cx = (1+offset[0])*w/2, cy = (1-offset[1])*h/2;
  return kernel.raster(mesh,w,h,cam.isolate,selected,!!cut,(p,clip) => {
    const a = mesh.vertices;
    for (let i=0; i<a.length; i+=4) {
      const x = a[i]-o[0], y = a[i+1]-o[1], z = a[i+2]-o[2];
      p[i] = cx+sx*(x*r[0]+z*r[2]);
      p[i+1] = cy-sy*(x*u[0]+y*u[1]+z*u[2]);
      p[i+2] = sx*(x*e[0]+y*e[1]+z*e[2]);
      p[i+3] = a[i+3];
    }
    if (cut) {
      const d = cut.index, side = cut.plane[d];
      for (let i=0; i<clip.length; i++) clip[i] = (a[4*i+d]-cut.cut)*side;
    }
  });
}

// A discontinuity in part, depth curvature or slope produces a line.
// First derivatives alone would cover near-edge-on surfaces in ink.
function edge(p,k,a,b) {
  if (p[a+1] !== p[b+1] || p[a+1] !== p[k+1]) return 1;
  const dx = p[a+2]-p[b+2], dy = p[a+3]-p[b+3];
  const dz = Math.abs(p[a]+p[b]-2*p[k]);
  return Math.min(1,Math.max(0,(dx*dx+dy*dy-.09)*1.7,(dz-1.3)*.48));
}

function levelFunction(cam,w,h,contour) {
  const ax = dot(cam.right,contour)*cam.port.w/(w*cam.scale);
  const ay = -dot(cam.up,contour)*cam.port.h/(h*cam.scale);
  const az = dot(cam.eye,contour)*cam.port.w/(w*cam.scale);
  const bias = dot(cam.origin,contour)+ax*(.5-w*(1+cam.offset[0])*.5)+ay*(.5-h*(1-cam.offset[1])*.5);
  return {ax,ay,az,bias};
}

function tone(g, p, ids, w,h,cam,palette,options,ratio) {
  const {selected=-1,style="ink",contour=[0,1,0]} = options;
  const focus = selected+1;
  const image = g.createImageData(w,h), data = image.data;
  const paper = rgb(palette.paper), hot = rgb(palette.hot), film = rgb(palette.film), pen = rgb(palette.pen);
  const {ax,ay,az,bias} = levelFunction(cam,w,h,contour);
  const d = Math.max(1,Math.round(ratio*.49*(options.thickness || 1)));
  const dx = d*6, dy = w*dx, rows = w*h*6;
  const translucent = style==="xray";
  const faint = style==="points";
  const relief = style==="relief";
  const type = style==="type";
  for (let i=0,k=0; i<w*h; ++i,k+=6) {
    const part = p[k+1];
    ids[i] = part;
    if (type) continue;
    const x = i%w;
    const a = x<d ? k : k-dx, b = x+d>=w ? k : k+dx;
    const c = k<dy ? k : k-dy, e = k+dy>=rows ? k : k+dy;
    if (!part && !(p[a+1] || p[b+1] || p[c+1] || p[e+1])) continue;
    const stroke = Math.max(edge(p,k,a,b),edge(p,k,c,e));
    const y = Math.floor(i/w);
    const hi = focus && (part===focus || (!part &&
      (p[a+1]===focus || p[b+1]===focus || p[c+1]===focus || p[e+1]===focus))) ? 1 : 0;
    const nx = p[k+2], ny = p[k+3];
    const nz = Math.sqrt(Math.max(0,1-nx*nx-ny*ny));
    const light = clamp(-.36*nx-.78*ny+.51*nz,0,1);
    let pigment = hi ? hot : pen, value;
    if (translucent) {
      const accent = Math.max(hi*.67,Math.min(1,p[k+5]*7));
      value = Math.min(1,p[k+4]*.64+.065*light+.18*(1-nz)**3+stroke*.4+accent*.24);
      pigment = accent>.27 ? hot : value>.71 ? pen : film;
    } else if (relief) {
      const level = ax*x+ay*y+az*p[k]+bias;
      const slope = Math.abs(ax+az*(p[b]-p[k])/d)+Math.abs(ay+az*(p[e]-p[k])/d);
      const index = Math.round(level), heavy = index%5===0;
      let trace = 0;
      if (slope>.0002 && slope<1) {
        const width = (heavy ? .95 : .53)*ratio*slope;
        trace = Math.max(0,1-Math.abs(level-index)/width);
      }
      const base = .035+.23*light+.11*hi;
      value = Math.max(.87*stroke,base+trace*((heavy ? .97 : .64)-base));
    } else {
      const hatch = ((x*.53+h-y)/(4.5*ratio))%1 > .765 ? 1 : 0;
      const base = .013+.056*light+.044*hatch*(1-light)+hi*.23;
      value = base+stroke*((hi || !part ? 1 : .81)-base);
    }
    for (let j=0; j<3; j++) data[4*i+j] = (paper[j]+value*(pigment[j]-paper[j]))*255;
    data[4*i+3] = faint ? 17 : translucent ? 242 : 255;
  }
  g.putImageData(image,0,0);
  if (!type) return;
  const sx = Math.max(4,Math.floor(4.8*ratio)), sy = Math.max(6,Math.floor(7.4*ratio));
  g.font = mono(Math.floor(sy*1.1)); g.textBaseline = "middle"; g.textAlign = "center";
  for (let y=sy>>1; y<h; y+=sy) for (let x=sx>>1; x<w; x+=sx) {
    const i = y*w+x, k = 6*i;
    if (!ids[i]) continue;
    const a = p[k+2], b = p[k+3], c = Math.sqrt(Math.max(0,1-a*a-b*b));
    const light = clamp(-.36*a-.78*b+.51*c,0,1);
    const rim = ids[i+sx] !== ids[i] || ids[i-sy*w] !== ids[i] ? .24 : 0;
    const index = Math.min(11,Math.floor(12*(.10+.58*light+.14*(1-c)+rim)));
    g.fillStyle = ids[i]===focus ? palette.hot : palette.pen;
    g.fillText(".:•+x=zr2A#@"[index],x,y);
  }
}

function details(g,kernel,mesh,cam,palette,options,ratio) {
  const {samples,cut,selected=-1,style} = options;
  const {port:r,isolate,origin:o,right,up,scale,offset} = cam;
  const cx = r.x+(1+offset[0])*r.w/2, cy = r.y+(1-offset[1])*r.h/2;
  g.save();
  g.beginPath(); g.rect(r.x,r.y,r.w,r.h); g.clip();
  if (style === "points") {
    const marks = kernel.points(mesh,samples);
    const size = Math.max(1.1,1/ratio);
    g.globalAlpha = .68;
    for (let i=0; i<marks.length; i+=4) {
      const part = marks[i+3]-1;
      if (isolate >= 0 && part !== isolate) continue;
      if (cut && cut.plane[cut.index]*(marks[i+cut.index]-cut.cut)>0) continue;
      const x = marks[i]-o[0], y = marks[i+1]-o[1], z = marks[i+2]-o[2];
      const px = cx+scale*(x*right[0]+z*right[2]);
      const py = cy-scale*(x*up[0]+y*up[1]+z*up[2]);
      g.fillStyle = part===selected ? palette.hot : palette.pen;
      g.fillRect(px-size*.5,py-size*.5,size,size);
    }
    g.globalAlpha = 1;
  }
  if (cut) {
    const cutLines = kernel.section(mesh,cut.index,cut.cut);
    g.beginPath();
    for (let i=0; i<cutLines.length; i+=8) {
      if (isolate >= 0 && cutLines[i+3] !== isolate+1) continue;
      const a = cam.project(cutLines.subarray(i,i+3));
      const b = cam.project(cutLines.subarray(i+4,i+7));
      g.moveTo(a[0],a[1]); g.lineTo(b[0],b[1]);
    }
    g.lineWidth = 1.7; g.strokeStyle = palette.hot; g.lineCap = "round"; g.stroke();
  }
  g.restore();
}

export function software(kernel) {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d");
  let model, pick, ids = new Uint8Array(0);
  const projections = [];
  function begin(mesh,width,height,ratio) {
    if (mesh !== model) projections.length = 0;
    model = mesh;
    // Shorter strokes and a smaller buffer while orbiting, panning or
    // playing. Text, dimensions and cut segments stay at display resolution.
    const moving = ratio < 1.5;
    const target = moving ? .72 : ratio >= 3 ? ratio : Math.min(1.75,ratio);
    const pixels = moving ? 410000 : ratio >= 3 ? 4.6e6 : 2.1e6;
    return Math.min(target,4096/Math.max(width,height),Math.sqrt(pixels/(width*height)));
  }
  function draw(ctx,cam,palette,options,requested) {
    const r = cam.port;
    const w = Math.max(1,Math.round(r.w*requested)), h = Math.max(1,Math.round(r.h*requested));
    // The three linked projections stay still during a turn or a pan.
    // Keep only their last unannotated image. Rulers and cut indicators
    // are drawn separately, so they still update on every frame.
    const slot = options.projection;
    const side = slot !== undefined;
    const key = side ? [model.revision,palette.paper,cam.isolate,options.selected,
      options.style,options.contour,w,h,cam.scale,...cam.offset].join("/") : "";
    if (side && projections[slot]?.key === key) {
      ctx.drawImage(projections[slot].image,r.x,r.y,r.w,r.h);
      return;
    }
    const p = raster(kernel,model,cam,w,h,options.selected ?? -1,options.cut);
    if (ids.length < w*h) ids = new Uint8Array(w*h);
    if (side) {
      const image = projections[slot]?.image || document.createElement("canvas");
      if (image.width !== w || image.height !== h) { image.width = w; image.height = h; }
      tone(image.getContext("2d"),p,ids,w,h,cam,palette,options,requested);
      projections[slot] = {key,image};
      ctx.drawImage(image,r.x,r.y,r.w,r.h);
      return;
    }
    if (canvas.width < w || canvas.height < h) { canvas.width = w; canvas.height = h; }
    tone(g,p,ids,w,h,cam,palette,options,requested);
    ctx.drawImage(canvas,0,0,w,h,r.x,r.y,r.w,r.h);
    details(ctx,kernel,model,cam,palette,options,requested);
    pick = {r,w,h};
  }
  function partAt(x,y) {
    const {r,w,h} = pick;
    const i = Math.floor((x-r.x)*w/r.w), j = Math.floor((y-r.y)*h/r.h);
    return i<0 || i>=w || j<0 || j>=h ? -1 : ids[j*w+i]-1;
  }
  function visible() {
    const {w,h,r} = pick;
    const q = Math.min(320/w,320/h,1);
    const cols = Math.max(1,Math.round(w*q)), rows = Math.max(1,Math.round(h*q));
    const data = new Uint8Array(cols*rows*4);
    for (let y=0; y<rows; y++) {
      const j = h-1-Math.floor((y+.5)*h/rows);
      for (let x=0; x<cols; x++) data[(y*cols+x)*4+3] = ids[j*w+Math.floor((x+.5)*w/cols)];
    }
    return visibleParts(model.parts,r,data,cols,rows);
  }
  return {name:"software",begin,draw,partAt,visible};
}
