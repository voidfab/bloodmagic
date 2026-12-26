import {clamp} from "./camera.js";
import {measure, mono} from "./draft.js";
import {fade} from "./inks.js";

export function measurement(s,kernel) {
  const pins = s.pins.map(pin => kernel.locate(s.mesh,pin));
  if (pins.length < 2) return {pins};
  const delta = pins[1].map((v,i) => v-pins[0][i]);
  const distance = Math.hypot(...delta);
  return {pins,delta,distance,label:measure(distance,s.subject.unit)};
}

export function ruler(t, cam, reading, small = false) {
  const {pins,label} = reading;
  if (!pins.length) return;
  const {x,y,w,h} = cam.port;
  const {g} = t;
  g.save();
  g.beginPath(); g.rect(x,y,w,h); g.clip();
  const projected = pins.map(p => cam.project(p));
  const [[a,b],end] = projected;
  if (end) {
    const [c,d] = end;
    t.line(a,b,c,d,t.paper,small?2.7:4);
    t.line(a,b,c,d,t.hot,small?1.2:1.8);
    if (!small) {
      const width = label.length*7.2+20;
      const mid = clamp((a+c)/2,x+width/2+7,x+w-width/2-7);
      const u = clamp((b+d)/2-(Math.hypot(c-a,d-b)<width+16?33:0),y+18,y+h-18);
      t.fill(mid-width/2,u-12,width,24,t.paper);
      t.box(mid-width/2,u-12,width,24,t.hot,1);
      t.label(label,mid,u,t.ink,mono(12),"center");
    }
  }
  for (const [i,[u,v]] of projected.entries()) {
    const size = small ? 3.5 : 6;
    t.circle(u,v,size+1,t.paper);
    t.circle(u,v,size,t.hot,false,small?1.2:1.8);
    t.circle(u,v,1.6,t.ink);
    if (small) continue;
    t.cross(u,v,10,fade(t.hot,.76),.9);
    t.fill(u+8,v-24,18,18,t.hot);
    t.label(i===0?"A":"B",u+17,v-15,t.paper,mono(12),"center");
  }
  g.restore();
}

export function reticle(t,cam,position) {
  const {x,y,w,h} = cam.port;
  const px = x+w*position[0], py = y+h*position[1];
  t.circle(px,py,8,t.paper,false,3);
  t.cross(px,py,13,t.paper,3);
  t.circle(px,py,8,t.hot,false,1.25);
  t.cross(px,py,13,t.hot,1.25);
}
