import {clamp} from "./camera.js";
import {INKS} from "./inks.js";
import {wrap} from "./input.js";
import {irisDiameter} from "./iris.js";

export const IDS = ["perseverance","cassini","iris","orbit","local"];
export const STYLES = ["ink","xray","points","type","relief"];
const TWO_PI = 360;
export function motions(s) {
  if (s.mission) return [["flight","All passes"],["approach","Crossing"]];
  const options = [];
  if (s.subject.id === "perseverance") options.push(["deploy","Deployment"]);
  if (s.subject.id === "iris") options.push(["aperture","Aperture"]);
  options.push(["turn","Turntable"]);
  if (s.mesh.parts.length > 1) options.push(["separate","Separation"]);
  options.push(["slice","Section"]);
  return options;
}

export function valueAt(s, action) {
  if (action === "flight") return s.time/s.mission.duration;
  if (action === "approach") return clamp(.5+(s.time-s.mission.crossings[s.pass].time)/7200,0,1);
  if (action === "slice") return s.position;
  if (action === "separate") return s.separate;
  if (action === "turn") return ((s.view.az%TWO_PI)+TWO_PI)%TWO_PI/TWO_PI;
  return s.time/s.mesh.duration;
}

export function seek(s,action,t) {
  const f = clamp(t,0,1);
  if (action === "flight") s.time = f*s.mission.duration;
  else if (action === "approach") s.time = s.mission.crossings[s.pass].time+(f-.5)*7200;
  else if (action === "slice") {
    if (s.axis < 0) s.axis = 0;
    s.position = f;
  } else if (action === "separate") {
    s.isolated = false;
    s.separate = f;
  } else if (action === "turn") s.view.az = wrap(f*TWO_PI);
  else s.time = f*s.mesh.duration;
}

export function timeLabel(s, action, small) {
  const f = valueAt(s,action);
  if (action === "turn") return Math.round(TWO_PI*f)+"°";
  if (s.mission) return s.mission.label(s.time,small);
  if (action === "aperture") return "Ø "+irisDiameter(s.time).toFixed(1)+" mm";
  if (action === "deploy") return s.time.toFixed(2)+(small ? "" : " / "+s.mesh.duration.toFixed(2))+" s";
  return Math.round(f*100)+"%";
}

export function applyLink(state, params) {
  const num = (key,value,low,high) => {
    const n = Number(params.get(key));
    return params.has(key) && Number.isFinite(n) ? clamp(n,low,high) : value;
  };
  const p = params.get("palette"), style = params.get("style");
  if (Object.hasOwn(INKS,p)) state.palette = p;
  if (STYLES.includes(style)) state.style = style;
  state.solo = params.get("solo") === "1";
  state.labels = params.get("labels") !== "0";
  const v = state.view;
  v.az = num("az",v.az,-180,180);
  v.el = num("el",v.el,-90,90);
  v.zoom = num("zoom",1,.4,15);
  v.dx = num("dx",0,-8,8);
  v.dy = num("dy",0,-8,8);
  state.time = num("time",state.time,0,(state.mission||state.mesh).duration);
  if (state.mission) {
    const focus = params.get("focus");
    if (["planet","full","gap"].includes(focus)) v.focus = focus;
    const pass = Number(params.get("pass"));
    if (!params.has("time") && Number.isInteger(pass) && pass>=1 && pass<=state.mission.crossings.length) {
      state.time = state.mission.crossings[pass-1].time;
    }
    state.pass = state.mission.nearest(state.time);
    return;
  }
  state.selected = Math.floor(num("part",state.selected+1,0,state.mesh.parts.length))-1;
  state.isolated = state.selected >= 0 && params.get("isolate") === "1";
  state.separate = num("spread",0,0,1);
  state.axis = Math.floor(num("axis",-1,-1,2));
  state.position = num("cut",.5,0,1);
  // The part ID comes from the indexed face, never from the link.
  const pins = params.getAll("pin");
  if (pins.length && pins.length <= 2) {
    const {indices,vertices} = state.mesh;
    const anchors = [];
    for (const data of pins) {
      const fields = data.split(",");
      if (fields.length !== 3 || fields.some(f => !f.trim())) return;
      const [face,u,v] = fields.map(Number);
      if (!Number.isInteger(face) || face < 0 || face >= indices.length/3 ||
          !(u >= 0 && v >= 0 && u+v <= 1.0000000001)) return;
      const part = vertices[indices[3*face]*4+3]-1;
      if (state.isolated && part !== state.selected) return;
      anchors.push({face,u,v,part});
    }
    state.pins = anchors;
    state.measuring = true;
  }
}

export function viewLink(href,s,action) {
  if (s.subject.id === "local") return null;
  const link = new URL(href);
  const p = new URLSearchParams();
  for (const flag of ["edges","reduced"]) if (link.searchParams.has(flag)) p.set(flag,link.searchParams.get(flag));
  const values = {
    mode:IDS.indexOf(s.subject.id), palette:s.palette, style:s.style, time:s.time, action, ...s.view,
  };
  if (s.mesh) {
    values.part = s.selected+1;
    for (const {face,u,v} of s.pins) p.append("pin",[face,u,v].join(","));
    if (s.isolated) values.isolate = 1;
    if (s.separate) values.spread = s.separate;
    if (s.axis >= 0) { values.axis = s.axis; values.cut = s.position; }
  }
  if (s.solo) values.solo = 1;
  if (!s.labels) values.labels = 0;
  for (const [key,value] of Object.entries(values)) p.set(key,typeof value === "number" ? +value.toFixed(6) : value);
  link.search = p;
  link.hash = "";
  return link.href;
}
