import {rect, clamp} from "./camera.js";
import {fade} from "./inks.js";
import {mono, title, pad, count, measure, dimension, rule} from "./draft.js";
import {span} from "./mesh.js";

function clippedText(g, text, width) {
  if (g.measureText(text).width <= width) return text;
  let n = text.length;
  while (n && g.measureText(text.slice(0,n)+"…").width > width) --n;
  return text.slice(0,n)+"…";
}

function compass(t, cam, x, y) {
  const {right, up, eye} = cam;
  const order = [0,1,2].sort((a,b) => eye[a]-eye[b]);
  t.circle(x,y,20,fade(t.ink,.17),false,.8);
  for (const i of order) {
    const u = 23*right[i], v = -23*up[i];
    const c = i === 1 ? t.hot : fade(t.ink,.8);
    t.line(x,y,x+u,y+v,c,1);
    if (Math.hypot(u,v) > 6) {
      t.label("XYZ"[i],x+u*1.34,y+v*1.34,c,mono(10),"center");
    }
  }
  t.circle(x,y,2,t.ink);
}

export function caption(t, state, cam, drawing) {
  const {port:r, isolate} = cam;
  const {x,y,w,h} = r;
  const {subject:s, mesh, selected, view, cut} = state;
  const tiny = w < 470 || h < 390;
  const inset = tiny ? 13 : 23;
  const left = x+inset, right = x+w-inset;
  const labelY = y+inset+5;
  const size = tiny ? 23 : clamp(w/31,27,46);
  const titleWidth = w-2*inset-(tiny ? 72 : 157);
  const note = isolate < 0 ? s.name : mesh.parts[selected].title;
  if (view.zoom > 1.02 || view.dx || view.dy) {
    // Keep labels legible when a zoomed surface fills the margins.
    t.g.font = title(size);
    const a = Math.min(titleWidth,Math.max(t.g.measureText(note.toUpperCase()).width,tiny?146:218));
    const drop = ((!tiny && h >= 480) || (selected >= 0 && h >= 310)) ? (tiny?30:36) : 18;
    t.fill(left-7,labelY-12,a+14,size+drop+12,fade(t.paper,.86));
    t.fill(right-(tiny?61:155),labelY-10,tiny?68:162,tiny?36:75,fade(t.paper,.86));
    t.fill(left-7,y+h-inset-17,tiny?109:168,26,fade(t.paper,.86));
    t.fill(right-Math.min(w*.54,210),y+h-inset-17,Math.min(w*.54,210)+7,26,fade(t.paper,.86));
  }
  t.label(s.code+"   /   "+s.category,left,labelY,t.hot,mono(tiny?9:11),"left",titleWidth);
  t.g.font = title(size);
  const name = clippedText(t.g,note.toUpperCase(),titleWidth);
  t.label(name,left,labelY+size*.66+6,t.ink,title(size));
  const current = isolate >= 0 ? "ISOLATED" : selected >= 0 ? "PART "+pad(selected+1) : "ASSEMBLY";
  const legend = selected >= 0 ? current+"   /   "+(isolate >= 0 ? s.name : mesh.parts[selected].title).toUpperCase() :
    (mesh.parts.length === 1 ? "1 PART    " : count(mesh.parts.length)+" PARTS    ")+count(mesh.indices.length/3)+" TRIANGLES";
  if ((!tiny && h >= 480) || (selected >= 0 && h >= 310)) {
    t.label(legend,left,labelY+size+(tiny?18:23),selected>=0?t.hot:fade(t.ink,.71),mono(tiny?9:11),"left",titleWidth);
  }
  if (tiny) {
    t.label("AZ "+Math.round(view.az)+"°",right,labelY,fade(t.ink,.77),mono(9),"right");
    t.label("EL "+Math.round(view.el)+"°",right,labelY+15,fade(t.ink,.77),mono(9),"right");
  } else {
    compass(t,cam,right-32,labelY+26);
    t.label("AZ "+view.az.toFixed(1)+"°",right-80,labelY+12,fade(t.ink,.8),mono(11),"right");
    t.label("EL "+view.el.toFixed(1)+"°",right-80,labelY+32,fade(t.ink,.8),mono(11),"right");
  }
  const floor = y+h-inset-2;
  rule(t,left,floor,cam.scale,s.unit,tiny?45:96);
  const mark = cut ? "SECTION "+"XYZ"[cut.index]+"   "+measure(cut.cut,s.unit) :
    state.style === "relief" ? "INTERVAL  "+"XYZ"[state.along]+"  "+measure(state.interval,s.unit) :
    drawing ? s.credit : state.style === "points" ? count(state.samples)+" MARKS" : s.credit;
  t.label(mark,right,floor-3,cut?t.hot:fade(t.ink,.72),mono(tiny?8.5:10),"right",w*.54);
}

export function orthoTarget(r) {
  const big = r.w >= 180 && r.h >= 143;
  const a = big ? 18 : 10, b = big ? 44 : 8;
  const c = big ? 36 : 23;
  return rect(r.x+a,r.y+c,r.w-b-a,r.h-c-b);
}

export function orthographic(t, cam, ax, state, index) {
  const {subject:s, mesh, cut} = state;
  const {port:r, extent:b, isolate} = cam;
  const {x,y,w,h} = r;
  const big = w >= 180 && h >= 143;
  const inset = big ? 15 : 9;
  const size = span(isolate >= 0 ? mesh.parts[isolate].box : mesh.box);
  t.box(x,y,w,h,fade(t.ink,.2),1);
  t.label(pad(index+1),x+inset,y+inset+4,t.hot,mono(big?11:9));
  t.label(ax.title.toUpperCase(),x+inset+(big?27:20),y+inset+4,t.ink,mono(big?11:9));
  if (big) {
    if (!state.drawing) t.label("↗",x+w-inset,y+inset+4,fade(t.ink,.69),"14px sans-serif","right");
    dimension(t,b.x,b.y+b.h+2,b.w,17,measure(size[ax.horizontal],s.unit));
    dimension(t,b.x+b.w+2,b.y+b.h,b.h,17,measure(size[ax.vertical],s.unit),true);
  }
  if (cut) {
    const u = cut.index;
    if (u !== ax.horizontal && u !== ax.vertical) return;
    const point = [...cam.origin]; point[u] = cut.cut;
    const [cx,cy] = cam.project(point);
    const low = u === ax.horizontal ? cam.right[u] > 0 : cam.up[u] < 0;
    const head = cut.plane[u] < 0 ? low : !low;
    if (u === ax.horizontal) {
      t.fill(head?b.x:cx,b.y,head?cx-b.x:b.x+b.w-cx,b.h,fade(t.hot,.16));
      t.line(cx,b.y-4,cx,b.y+b.h+4,t.hot,1.2);
    } else {
      t.fill(b.x,head?b.y:cy,b.w,head?cy-b.y:b.y+b.h-cy,fade(t.hot,.16));
      t.line(b.x-4,cy,b.x+b.w+4,cy,t.hot,1.2);
    }
  }
}

// Labels are limited to parts seen by this camera. Pack each margin
// independently in projected vertical order. Each hit area also works as
// a selection target, useful for wheel spokes and narrow antennas.
export function leaders(t, cam, state, visible, kernel) {
  const {x,y,w,h} = cam.port;
  if (w < 550 || h < 365 || cam.isolate >= 0 || state.mesh.parts.length === 1) return [];
  const compact = w < 790 || h < 475;
  const targets = [];
  const left = [], right = [];
  const capacity = clamp(Math.floor((h-138)/123),2,4);
  const choices = new Set([state.selected,...state.subject.order,...visible.keys()]);
  for (const id of choices) {
    const sight = visible[id];
    if (!sight?.point || (sight.n < 10 && id !== state.selected)) continue;
    const [px, py] = sight.point;
    const side = px < x+w/2 ? left : right;
    const room = side === left ? px-x : x+w-px;
    if (side.length >= capacity || room < (compact ? 64 : 160)) continue;
    if (side.some(a => Math.hypot(a.px-px,a.py-py) < h*.111)) continue;
    side.push({id,px,py});
  }
  for (const list of [left,right]) {
    if (!list.length) continue;
    list.sort((a,b) => a.py-b.py);
    const start = y + (compact ? 92 : 128);
    const end = y+h-(compact ? 58 : 76);
    const gap = Math.min(compact?64:94,(end-start)/Math.max(1,list.length-1));
    const slots = kernel.leaders(list.map(a => a.py),start,end,Math.floor(gap));
    if (!slots) continue;
    const sign = list === left ? 1 : -1;
    const x0 = list === left ? x+22 : x+w-22;
    const align = list === left ? "left" : "right";
    for (const [i,{id,px,py}] of list.entries()) {
      const focus = id === state.selected;
      const ly = slots[i];
      const color = focus ? t.hot : fade(t.ink,.63);
      const name = state.mesh.parts[id].title.toUpperCase();
      t.g.font = mono(11);
      const caption = compact && t.g.measureText(name).width+66 > Math.abs(x0-px) ? "" : clippedText(t.g,name,132);
      const width = 26+t.g.measureText(caption).width;
      const length = Math.max(width+8,Math.abs(x0-px)*.49);
      const bend = x0+sign*Math.min(length,Math.abs(x0-px)-14);
      t.line(x0,ly,bend,ly,color,.8);
      t.line(bend,ly,px,py,color,.8);
      t.circle(px,py,4.5,t.paper);
      t.circle(px,py,4.5,color,false,1);
      t.circle(px,py,1.8,focus?t.hot:t.ink);
      const l = list === left ? x0 : x0-width;
      t.fill(l-2,ly-18,width+4,16,fade(t.paper,.88));
      t.label(pad(id+1),x0,ly-10,t.hot,mono(11),align);
      if (caption) t.label(caption,x0+23*sign,ly-10,focus?t.hot:t.ink,mono(11),align);
      targets.push({id, ...rect(l-4,ly-25,width+8,32)});
    }
  }
  return targets;
}
