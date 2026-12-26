import {center, span} from "./mesh.js";

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const radians = deg => deg * Math.PI/180;
export const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
export const rect = (x,y,w,h) => ({x,y,w,h});
export const inside = (r,x,y) => x >= r.x && x <= r.x+r.w && y >= r.y && y <= r.y+r.h;
export const AXES = [
  {title: "Front", az: 0, el: 0, horizontal: 0, vertical: 1},
  {title: "Side", az: 90, el: 0, horizontal: 2, vertical: 1},
  {title: "Plan", az: 0, el: 90, horizontal: 0, vertical: 2},
];

// Y is up. Positive camera z points towards the reader.
export function basis(az, el) {
  const a = radians(az), e = radians(el);
  const s = Math.sin(a), c = Math.cos(a), h = Math.sin(e), v = Math.cos(e);
  return {right:[c,0,-s], up:[-s*h,v,-c*h], eye:[s*v,h,c*v]};
}

// Fit the actual projected vertices. Bounding-box corners waste most of the
// page on a diagonal instrument boom. Panning and zooming follow the fit.
export function frame(mesh, port, target, view, isolate = -1, omit = null) {
  const {right, up, eye} = basis(view.az, view.el);
  const box = isolate >= 0 ? mesh.parts[isolate].box : mesh.box;
  const origin = center(box);
  const depth = Math.max(1e-12, Math.hypot(...span(box))*.55);
  let left = Infinity, bottom = Infinity, rightmost = -Infinity, top = -Infinity;
  const p = mesh.vertices;
  for (const {start,count,part} of mesh.chunks) {
    if (isolate >= 0 ? part !== isolate : omit?.includes(part)) continue;
    for (let i = start*4, end = (start+count)*4; i < end; i += 4) {
      const x = p[i]-origin[0], y = p[i+1]-origin[1], z = p[i+2]-origin[2];
      const u = right[0]*x + right[2]*z;
      const v = up[0]*x + up[1]*y + up[2]*z;
      if (u < left) left = u;
      if (u > rightmost) rightmost = u;
      if (v < bottom) bottom = v;
      if (v > top) top = v;
    }
  }
  const width = rightmost-left, height = top-bottom;
  const scale = Math.min(target.w/Math.max(width,depth*.001), target.h/Math.max(height,depth*.001)) * (view.zoom ?? 1);
  const x0 = target.x + target.w/2 + (view.dx ?? 0)*port.w;
  const y0 = target.y + target.h/2 + (view.dy ?? 0)*port.h;
  const cx = x0 - scale*(left+rightmost)/2;
  const cy = y0 + scale*(bottom+top)/2;
  const extent = rect(x0-width*scale/2, y0-height*scale/2, width*scale, height*scale);
  function project(q) {
    const p = [q[0]-origin[0], q[1]-origin[1], q[2]-origin[2]];
    return [cx + dot(right,p)*scale, cy - dot(up,p)*scale, dot(eye,p)];
  }
  function ray(x,y) {
    const a = (x-cx)/scale, b = (cy-y)/scale;
    const start = origin.map((v,i) => v+right[i]*a+up[i]*b+eye[i]*depth);
    return [...start,...eye.map(v => -v)];
  }
  return {
    port, extent, origin, depth, right, up, eye, scale, project, isolate, ray,
    center: [target.x+target.w/2,target.y+target.h/2],
    size: [2*scale/port.w, 2*scale/port.h, 1/depth],
    offset: [2*(cx-port.x)/port.w-1, 1-2*(cy-port.y)/port.h],
  };
}

export function sectionPlane(mesh, isolate, index, ratio, camera) {
  const box = isolate < 0 ? mesh.box : mesh.parts[isolate].box;
  const cut = Math.fround(box[index]*(1-ratio) + box[index+3]*ratio);
  const side = camera.eye[index] < -1e-6 ? -1 : 1;
  const plane = [0,0,0,-cut*side];
  plane[index] = side;
  return {index, cut, plane};
}

// Pick a visible anchor close to each projected part's center. Input is
// a bottom-up, low-resolution RGBA map with 1-based part IDs in alpha.
export function visibleParts(parts, r, data, cols, rows) {
  const hits = parts.map(() => ({x:0,y:0,n:0,distance:Infinity}));
  for (let i = 0; i < cols*rows; i++) {
    const hit = hits[data[i*4+3]-1];
    if (!hit) continue;
    hit.x += i%cols;
    hit.y += Math.floor(i/cols);
    hit.n++;
  }
  for (let i = 0; i < cols*rows; i++) {
    const hit = hits[data[i*4+3]-1];
    if (!hit) continue;
    const x = i%cols, y = Math.floor(i/cols);
    const d = (x-hit.x/hit.n)**2 + (y-hit.y/hit.n)**2;
    if (d < hit.distance) {
      hit.distance = d;
      hit.point = [r.x+(x+.5)*r.w/cols,r.y+r.h-(y+.5)*r.h/rows];
    }
  }
  return hits;
}
