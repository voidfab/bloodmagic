import {rect, frame} from "./camera.js";
import {INKS, fade} from "./inks.js";
import {pen, mono, title, pad, count, measure, rule} from "./draft.js";
import {dateAt} from "./flight.js";
import {irisDiameter} from "./iris.js";
import {sectionSVG, crossingsCSV} from "./vector.js";
import {span} from "./mesh.js";

const detailChoices = {
  perseverance:[2,12,18], cassini:[1,3,6], iris:[2,7,5],
};
const sourceLines = {
  perseverance:"Geometry and motion   /   NASA · Jet Propulsion Laboratory",
  cassini:"Geometry   /   NASA · Brian E. Kumanchik",
  iris:"Geometry   /   BloodMagic · Parametric optical study",
  local:"Geometry   /   Local import · Units selected on opening",
  orbit:"Trajectory   /   NASA · JPL Horizons · Cassini (−82) relative to Saturn (699)",
};

function detailStrip(t,s,gpu) {
  const {mesh,subject} = s;
  const width = 1060/3;
  const candidates = s.isolated ? [s.selected] :
    [...new Set([s.selected,...(detailChoices[subject.id] || []),...mesh.parts.keys()])].filter(i => i >= 0);
  const palette = INKS[s.palette];
  const y = 1134;
  for (let i=0; i<3; ++i) {
    const x = 30+i*width;
    const id = candidates[i%candidates.length];
    const part = mesh.parts[id];
    const name = part.title.toUpperCase();
    const repeated = i >= candidates.length;
    const style = repeated ? (i===1 ? "xray" : "points") : "ink";
    const view = [
      {az:subject.id==="iris" ? 0 : 44,el:subject.id==="iris" ? 0 : 21},
      {az:-32,el:28}, {az:61,el:16},
    ][i];
    const port = rect(x+10,y+43,width-20,176);
    const target = rect(port.x+12,port.y+3,port.w-24,port.h-6);
    const cam = frame(mesh,port,target,view,id);
    const heading = repeated ? style==="xray" ? "X-RAY" : "POINTS" : "PART "+pad(id+1);
    t.box(x,y,width,280,fade(t.ink,.33));
    t.label(heading,x+16,y+22,t.hot,mono(11));
    t.label(name,x+92,y+22,t.ink,mono(11),"left",width-109);
    gpu.draw(t.g,cam,palette,{style,thickness:.8,samples:90000},3);
    rule(t,x+17,y+239,cam.scale,subject.unit,68);
    t.label(count(part.faces)+" TRIANGLES",x+width-17,y+236,fade(t.ink,.7),mono(10),"right");
    t.label(span(part.box).map(v => measure(v,subject.unit)).join("   ×   "),
      x+17,y+260,t.ink,mono(10.5),"left",width-34);
  }
  const dimensions = span(s.isolated ? mesh.parts[s.selected].box : mesh.box).map(n => measure(n,subject.unit));
  let pose = s.style.toUpperCase();
  if (subject.id === "perseverance") pose += "   /   T "+s.time.toFixed(2)+" s";
  if (subject.id === "iris") pose += "   /   Ø "+irisDiameter(s.time).toFixed(1)+" mm";
  if (s.separate && !s.isolated) pose += "   /   "+Math.round(s.separate*100)+"% SEPARATION";
  t.label("MODEL EXTENTS     X × Y × Z",51,1443,t.hot,mono(11));
  t.label(dimensions.join("   ×   "),51,1474,t.ink,title(23));
  t.label(pose,1069,1443,t.ink,mono(12),"right");
  t.label("Model dimensions in this pose, before sectioning.",1069,1474,fade(t.ink,.76),mono(11),"right");
}

function passTable(t,s) {
  const {mission,time} = s;
  const active = mission.nearest(time);
  const cols = [14,70,243,383];
  const sub = ["PASS","DATE  /  TDB","FROM CENTER","SPEED"];
  for (let i = 0; i < 2; ++i) {
    const x = 30+530*i;
    t.box(x,1134,530,359,fade(t.ink,.34));
    cols.forEach((dx,j) => t.label(sub[j],x+dx,1155,t.hot,mono(11)));
    for (let j = 0; j < 11; j++) {
      const k = 11*i+j, q = mission.crossings[k], y = 1184+26*j;
      t.line(x+12,y-13,x+516,y-13,fade(t.ink,.16));
      const row = [pad(k+1),dateAt(q.time).slice(0,-4),count(Math.round(q.radius))+" km",q.speed.toFixed(2)+" km/s"];
      cols.forEach((dx,c) => t.label(row[c],x+dx,y,k===active?t.hot:t.ink,mono(11.5)));
    }
    t.label(i ? "Radii and times are interpolated estimates." : "Crossings inside the D ring   /   2017",x+14,1472,fade(t.ink,.74),mono(11));
  }
}

export function portrait(g, state, draw, gpu) {
  const s = {...state,labels:true,solo:false,view:{...state.view,dx:0,dy:0,zoom:1}};
  const t = pen(g,INKS[s.palette]);
  t.ground(rect(0,0,1120,1600));
  g.save();
  g.translate(12,12);
  draw(g,1096,1140,s,false,3,true);
  g.restore();
  if (s.mission) passTable(t,s);
  else detailStrip(t,s,gpu);
  t.register(rect(30,30,1060,1540));
  t.line(30,1493,1090,1493,fade(t.ink,.35));
  t.label(sourceLines[s.subject.id],51,1518,t.ink,mono(11));
  t.label("BLOODMAGIC    /    SCHEMATIC STUDIO",51,1546,t.hot,mono(11));
  t.label("PLATE    "+s.subject.code,1069,1518,t.ink,mono(12),"right");
  t.label("VOIDFAB.GITHUB.IO / BLOODMAGIC",1069,1546,fade(t.ink,.7),mono(10),"right");
}

export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = name;
  document.body.append(link);
  link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url),60000);
}

export async function downloadData(state,kernel,cut) {
  if (state.mission) {
    const csv = crossingsCSV(state.mission);
    saveBlob(new Blob([csv],{type:"text/csv;charset=utf-8"}),"cassini-crossings-tdb.csv");
  } else {
    const text = sectionSVG(state,kernel,cut);
    saveBlob(new Blob([text],{type:"image/svg+xml;charset=utf-8"}),state.subject.id+"-section.svg");
  }
}

export async function download(state, poster, width, height, draw, gpu) {
  const canvas = document.createElement("canvas");
  const scale = poster ? 3 : 3840/Math.max(width,height);
  canvas.width = poster ? 3360 : Math.round(width*scale);
  canvas.height = poster ? 4800 : Math.round(height*scale);
  const g = canvas.getContext("2d",{alpha:false});
  try {
    g.scale(scale,scale);
    if (poster) portrait(g,state,draw,gpu);
    else draw(g,width,height,state,false,Math.max(scale,2),true);
    const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/png"));
    if (!blob) throw Error("The browser could not allocate the PNG.");
    saveBlob(blob,state.subject.id+"-"+(poster?"sheet":"view")+".png");
  } finally {
    canvas.width = canvas.height = 1;
  }
}
