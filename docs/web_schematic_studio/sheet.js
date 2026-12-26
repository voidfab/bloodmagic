import {measurement,ruler,reticle} from "./ruler.js";
import {frame, rect, AXES, sectionPlane, inside} from "./camera.js";
import {pen, layout} from "./draft.js";
import {caption, orthographic, orthoTarget, leaders} from "./annotations.js";
import {INKS} from "./inks.js";

export const SUBJECTS = {
  iris: {
    id:"iris", code:"A.03", name:"Iris No. 12", category:"OPTICS", unit:"mm",
    credit:"BLOODMAGIC / DESIGN STUDY", order:[2,4,7,8,5,0,6,9,10,11,12], az:0, el:0, time:3.2,
  },
  perseverance: {
    id:"perseverance", code:"A.01", name:"Perseverance", category:"MARS 2020", unit:"m",
    credit:"NASA / JPL", order:[2,5,7,12,17,18,4,11,20,9,1], az:53, el:20, time:2,
  },
  cassini: {
    id:"cassini", code:"A.02", name:"Cassini-Huygens", category:"SATURN", unit:"m",
    credit:"NASA / BRIAN E. KUMANCHIK", order:[1,3,6,7,4,8,0,2], az:53, el:24, time:0,
  },
};

export function defaultState(subject, mesh) {
  const {az,el,time} = subject;
  return {
    subject, mesh, time, view:{az,el,zoom:1,dx:0,dy:0},
    selected:-1, isolated:false, style:"ink", palette:"carbon", separate:0,
    measuring:false, pins:[], samples:480000, labels:true, solo:false, axis:-1, position:.5,
  };
}

export function target(r, labels) {
  const small = r.w < 550 || r.h < 400;
  const x = labels && r.w >= 790 ? 162 : labels && !small ? 59 : r.w*.04;
  const y = labels ? (small ? 68 : Math.min(97,r.h*.185)) : r.h*.05;
  const bottom = labels ? (small ? 39 : 55) : r.h*.05;
  const top = Math.min(y,r.h*.32);
  return rect(r.x+x,r.y+top,r.w-2*x,r.h-top-Math.min(bottom,r.h*.21));
}

export function sheet(g, width, height, state, gpu, kernel, options = {}) {
  const {subject, mesh, view, selected, labels, isolated, axis, position} = state;
  const {moving = false, ratio = 2, drawing = false} = options;
  const {main,views,border,compact} = layout(width,height,state.solo);
  const palette = INKS[state.palette];
  const t = pen(g,palette);
  const isolate = isolated ? selected : -1;
  const hero = frame(mesh,main,target(main,labels),view,isolate);
  const cut = axis >= 0 ? sectionPlane(mesh,isolate,axis,position,hero) : null;
  // Limit overdraw on small screens. Keep the same sample pattern as
  // parts move, so the surface never boils while the playhead advances.
  const area = main.w*main.h*view.zoom*view.zoom;
  const samples = Math.min(state.samples, Math.max(8000, Math.round(area*.28/2000)*2000));
  // A 1/2/5 interval tied to the selected axis in model coordinates.
  const box = isolate >= 0 ? mesh.parts[isolate].box : mesh.box;
  let along = axis >= 0 ? axis : 1;
  if (box[along+3] === box[along]) {
    const spans = [0,1,2].map(i => box[i+3]-box[i]);
    along = spans.indexOf(Math.max(...spans));
  }
  const targetGap = Math.max(1e-10,(box[along+3]-box[along])/42);
  const power = 10**Math.floor(Math.log10(targetGap));
  const interval = (targetGap/power > 5 ? 5 : targetGap/power > 2 ? 2 : 1)*power;
  const contour = [0,0,0]; contour[along] = 1/interval;
  const readout = {...state,cut,samples,interval,along,drawing};
  const reading = measurement(state,kernel);

  g.imageSmoothingQuality = 'high';
  t.ground(rect(0,0,width,height),compact?22:28);
  const rate = gpu.begin(mesh,main.w,main.h,ratio);
  for (const [i,r] of views.entries()) {
    const ax = AXES[i];
    const cam = frame(mesh,r,orthoTarget(r),ax,isolate);
    gpu.draw(g,cam,palette,{projection:i,selected,thickness:.77,style:state.style==="relief" ? "relief" : "ink",contour},rate);
    orthographic(t,cam,ax,readout,i);
    ruler(t,cam,reading,true);
  }

  gpu.draw(g,hero,palette,{style:state.style,selected,cut,samples,contour},rate);
  let tags = [];
  if (labels) {
    caption(t,readout,hero,drawing);
    if (!moving && !state.measuring && !isolated && main.w >= 550) tags = leaders(t,hero,readout,gpu.visible(),kernel);
  }
  ruler(t,hero,reading);
  if (state.cursor && !drawing) reticle(t,hero,state.cursor);
  t.register(border,compact);
  return {
    main, views, hero, cut, tags, reading,
    pick(x,y) {
      const hit = tags.find(r => inside(r,x,y));
      return hit ? hit.id : inside(main,x,y) ? gpu.partAt(x,y) : -1;
    },
  };
}
