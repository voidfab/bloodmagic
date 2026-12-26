import {pose} from "./mesh.js";
import {INKS,fade} from "./inks.js";
import {mono,pad,pen} from "./draft.js";
import {wrap} from "./input.js";
import {motions,seek,timeLabel} from "./session.js";
import {encodeVideo} from "./mp4.js";

export const FORMATS = {
  landscape:[1920,1080],
  square:[1080,1080],
  portrait:[1080,1920],
};
const fps = 30;
export const clipMotions = s => [
  ["study",s.mission ? "Ring passage" : "Assembly study"],
  ...motions(s),
];

// Sample each frame directly from the starting state. No accumulated
// frame deltas, no dependence on refresh rate, and no duplicate seam.
export function filmFrame(start,action,index,count) {
  const f = index/count, u = index/(count-1);
  const s = {...start,view:{...start.view},cursor:null};
  const wave = .5-.5*Math.cos(2*Math.PI*f);
  if (action==="study" && s.mission) {
    const pass = s.mission.nearest(start.time);
    const seconds = {planet:4200,gap:450,full:14400}[start.view.focus];
    s.time = s.mission.crossings[pass].time+(u-.5)*seconds;
    s.view.az = wrap(start.view.az+58*(.5-u));
    s.view.el = Math.max(-89,Math.min(89,start.view.el+15*(u-.5)));
  } else if (action==="study") {
    s.view.az = wrap(start.view.az+f*360);
    s.view.el = Math.max(-89,Math.min(89,start.view.el+Math.sin(2*Math.PI*f)*12));
    if (s.subject.id==="iris") s.time = (1-wave)*s.time+wave*(s.time<4 ? 8 : 0);
    if (s.mesh.parts.length>1 && !s.isolated) {
      const end = s.separate>.5 ? 0 : .76;
      s.separate = (1-wave)*s.separate+wave*end;
    }
  } else if (action==="turn") {
    s.view.az = wrap(start.view.az+f*360);
  } else {
    if (action==="approach") s.pass = s.mission.nearest(start.time);
    const loop = action==="aperture" || action==="slice" || action==="separate";
    seek(s,action,loop ? wave : u);
  }
  return s;
}

function timeline(g,w,h,s,action,index,count,name) {
  const p = INKS[s.palette];
  const t = pen(g,s.mission && s.palette==="carbon" ? {...p,pen:"#f1d39a"} : p);
  const y = h-36;
  t.fill(0,y-38,w,74,t.paper);
  t.line(18,y-28,w-18,y-28,fade(t.ink,.4));
  t.label(name.toUpperCase(),26,y,t.hot,mono(13));
  const a = 202, b = w-245;
  t.line(a,y,b,y,fade(t.ink,.32));
  const progress = index/(count-1);
  for (let i=0; i<=80; i++) {
    const x = a+(b-a)*i/80, v = i%10 ? 3 : 8;
    t.line(x,y-v,x,y+v,i/80<=progress ? t.ink : fade(t.ink,.34));
  }
  t.fill(a+(b-a)*progress-1.5,y-12,3,24,t.hot);
  const value = s.mission ? s.mission.label(s.time,false) : action==="study"
    ? "AZ "+s.view.az.toFixed(1)+"°" : timeLabel(s,action,false);
  t.label(value,w-26,y-9,t.ink,mono(12),"right");
  t.label("F "+pad(index+1,3)+"   /   "+fps+" FPS",w-26,y+9,fade(t.ink,.7),mono(11),"right");
}

export async function film(start,options,draw,progress,signal) {
  const {action,format,duration} = options;
  const name = clipMotions(start).find(pair => pair[0]===action)?.[1];
  if (!name || !Object.hasOwn(FORMATS,format) || ![4,8,12,24].includes(duration)) {
    throw Error("Choose a motion, format and duration.");
  }
  const canvas = document.createElement("canvas");
  const [width,height] = FORMATS[format];
  canvas.width = width; canvas.height = height;
  const g = canvas.getContext("2d",{alpha:false});
  const scale = 4/3;
  const w = width/scale, h = height/scale;
  const count = fps*duration;
  function render(i) {
    const s = filmFrame(start,action,i,count);
    g.setTransform(scale,0,0,scale,0,0);
    if (s.mesh) pose(s.mesh,s.time,s.separate);
    draw(g,w,h-(s.labels ? 74 : 0),s,true,2,true);
    if (s.labels) timeline(g,w,h,s,action,i,count,name);
  }
  try {
    return await encodeVideo(canvas,fps,count,render,(n,total) => progress(canvas,n,total),signal);
  } finally {
    if (start.mesh) pose(start.mesh,start.time,start.separate);
    canvas.width = canvas.height = 1;
  }
}
