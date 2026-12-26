import {clamp, rect, inside, radians} from "./camera.js";
import {INKS, fade} from "./inks.js";
import {pen, title, mono, rule, pad, count} from "./draft.js";
import {trajectory, dateAt, EQUATOR, RINGS} from "./flight.js";
import {drawOrbit} from "./orrery.js";

export const ORBIT_VIEWS = {
  full:{az:-21, el:21, focus:"full"},
  planet:{az:24, el:27, focus:"planet"},
  gap:{az:-45, el:73, focus:"gap"},
};

export function orbitLayout(w,h,solo) {
  const small = w < 670 || h < 425;
  const pad = small ? 9 : 18;
  const border = rect(pad,pad,w-2*pad,h-2*pad);
  const plot = solo || h < 365 ? 0 : clamp(.18*h,78,180);
  const tall = w/h < 1.16;
  const rail = solo || w < 332 || h < 500 ? 0 : tall ? Math.min(w*.35,h*.25) : Math.min(372,w*.24);
  const left = border.w-(tall?0:rail), top = border.h-plot-(tall?rail:0);
  const main = rect(pad,pad,left,top);
  const views = [];
  if (rail) for (let i = 0; i < 2; ++i) views.push(tall
    ? rect(pad+i*left/2,pad+top,left/2,rail)
    : rect(pad+left,pad+i*top/2,rail,top/2));
  const chart = plot ? rect(pad,h-pad-plot,border.w,plot) : null;
  return {border,small,main,views,chart};
}

function telemetry(t,r,data,at,active,compact) {
  const {x,y,w,h} = r;
  const l = x+clamp(w*.057,12,79), u = x+w-clamp(w*.057,12,79);
  const top = y+(compact?28:32), bottom = y+h-(compact?13:25);
  const ruler = fade(t.ink,.32), muted = fade(t.ink,.67);
  t.line(x,y,x+w,y,ruler);
  t.label(compact?"RANGE":"RANGE  /  KM",x+14,y+16,t.ink,mono(10));
  t.label(compact?"SPEED":"SPEED  /  KM S⁻¹",x+w-14,y+16,t.hot,mono(10),"right");
  for (let i = 0; i <= 2; i++) {
    const row = bottom-i*(bottom-top)/2;
    t.line(l,row,u,row,fade(t.ink,.16),.8);
    if (!compact) {
      t.label(["0","650k","1.3M"][i],l-11,row,muted,mono(9),"right");
      t.label(String(i*18),u+11,row,muted,mono(9));
    }
  }
  const timeX = time => l+(u-l)*time/data.duration;
  for (const [i,q] of data.crossings.entries()) {
    const px = timeX(q.time);
    t.line(px,top,px,bottom,i===active ? fade(t.hot,.77) : fade(t.ink,.14),.85);
    if (!compact || i%4===0) t.label(pad(i+1),px,bottom+(compact?6:11),
      i===active?t.hot:muted,mono(compact?7.5:9),"center");
  }
  const {g} = t;
  const px = timeX(at.time);
  for (const [values,max,ink,v] of [[data.range,1.3e6,t.ink,at.radius],[data.speed,36,t.hot,at.speed]]) {
    g.beginPath();
    const stride = Math.max(1,Math.floor(data.n/(u-l)/4));
    for (let j=0; ; j=Math.min(j+stride,data.n-1)) {
      const py = bottom - (bottom-top)*values[j]/max;
      if (!j) g.moveTo(l,py); else g.lineTo(timeX(j*data.step),py);
      if (j === data.n-1) break;
    }
    g.lineWidth = 1; g.strokeStyle = fade(ink,.76); g.stroke();
    const cy = bottom-(bottom-top)*v/max;
    t.circle(px,cy,3.6,t.paper); t.circle(px,cy,2.6,ink);
  }
  t.line(px,top-4,px,bottom+2,t.ink,1.2);
  t.label(dateAt(at.time,compact),x+w/2,y+15,t.ink,mono(compact?9:11),"center");
  return x => clamp((x-l)/(u-l),0,1);
}

function ringLabels(t,r,cam) {
  const left = cam.cx-2.29*cam.unit;
  if (r.w < 820 || r.h < 415 || left-r.x < 190 || Math.abs(cam.el) < 14 ||
      cam.cy < r.y+170 || cam.cy > r.y+r.h-142) return;
  const dx = r.x+22;
  const span = Math.min(49,r.h*.086);
  const tilt = Math.sin(radians(cam.el));
  for (let i = 0; i < RINGS.length; ++i) {
    const [a,b] = RINGS[3-i];
    const v = cam.cy + (i-1.5)*span;
    const phi = (i-1.5)*.183;
    const radius = (a+b)*.5/EQUATOR*cam.unit;
    const x = cam.cx-radius*Math.cos(phi), y = cam.cy+radius*Math.sin(phi)*Math.abs(tilt);
    const color = fade(t.ink,.63);
    t.fill(dx-4,v-22,153,24,fade(t.paper,.88));
    t.label("ABCD"[i],dx,v-11,t.ink,mono(12));
    t.label(count(a)+"–"+count(b)+" km",dx+19,v-11,fade(t.ink,.85),mono(10));
    t.line(dx,v,dx+148,v,color,.78);
    t.line(dx+148,v,x,y,color,.78);
    t.circle(x,y,3,t.paper); t.circle(x,y,1.6,t.ink);
  }
}

function heading(t, bounds, cam, at, active, focus) {
  const {x,y,w,h} = bounds;
  const small = w < 605 || h < 370;
  const size = small ? 23 : clamp(w/31,29,46);
  const inset = small ? 12 : 22;
  const px = x+inset, py = y+inset+6, end = x+w-inset;
  const bottom = y+h-inset-3;
  const {g} = t;
  if (focus==="planet") ringLabels(t,bounds,cam);
  const veil = g.createLinearGradient(x,y,x,y+(small?70:112));
  veil.addColorStop(0,fade(t.paper,.95)); veil.addColorStop(1,fade(t.paper,0));
  t.fill(x,y,w,small?70:112,veil);
  t.label("A.04   /   SATURN",px,py,t.hot,mono(small?9:11));
  t.label("GRAND FINALE",px,py+size*.67+6,t.ink,title(size));
  t.label("PASS "+pad(active+1)+" / 22",end,py,t.hot,mono(small?10:12),"right");
  t.label(dateAt(at.time,small)+(small?' TDB':''),end,py+20,t.ink,mono(small?9:11),"right");
  if (!small) {
    t.label("CASSINI   /   APR – SEP 2017",px,py+size+22,fade(t.ink,.79),mono(10.5));
    t.label("AZ "+cam.az.toFixed(1)+"°   EL "+cam.el.toFixed(1)+"°",end,py+39,fade(t.ink,.74),mono(10.5),"right");
  }
  const readout = [
    ["FROM CENTER",count(Math.round(at.radius))+" km"],
    ["SPEED",at.speed.toFixed(2)+" km/s"],
    ["LATITUDE",(Math.abs(at.latitude)<.005 ? "0.00" : at.latitude.toFixed(2))+"°"],
  ];
  const row = small ? 31 : 47;
  const top = bottom - (small?32:47);
  const gap = small ? (w-inset*2)/2 : clamp(w*.17,136,198);
  const shade = g.createLinearGradient(0,top-row,0,y+h);
  shade.addColorStop(0,fade(t.paper,0)); shade.addColorStop(1,fade(t.paper,.98));
  t.fill(x,top-row,w,y+h-top+row,shade);
  for (let i = 0; i < (small ? 2 : 3); i++) {
    const u = px+i*gap;
    t.label(readout[i][0],u,top,fade(t.ink,.8),mono(small?8.5:10));
    t.label(readout[i][1],u,top+(small?15:22),i===1?t.hot:t.ink,mono(small?12:15));
  }
  t.label("NASA / JPL HORIZONS",end,bottom,fade(t.ink,.8),mono(small?8.5:10),"right");
  if (w > 340) rule(t,px,bottom+2,cam.unit/EQUATOR,"km",small?56:91);
  if (focus !== "full" && !small) {
    const name = focus === "gap" ? "RING PLANE" : "SATURN";
    t.label(name,end,top+20,t.ink,mono(11),"right");
  }
}

// Side elevation looking along the equator, tangent to the selected
// crossing. The radial width of each gap is therefore visible to scale.
function profile(t, r, data, event, at) {
  const {x,y,w,h} = r, {g} = t;
  const low = 59100, high = 68100;
  const mapX = d => x+w*(d-low)/(high-low);
  const cy = y+h*.49, k = w/(high-low);
  const mid = mapX(event.radius), inner = RINGS[0][0];
  g.save(); g.beginPath(); g.rect(x,y,w,h); g.clip();
  t.fill(x,y,mapX(EQUATOR)-x,h,fade(t.ink,.15));
  t.fill(mapX(inner),cy-3,x+w-mapX(inner),6,fade(t.ink,.5));
  t.line(mapX(EQUATOR),y,mapX(EQUATOR),y+h,fade(t.ink,.61));
  t.line(mapX(EQUATOR),cy,x+w,cy,fade(t.ink,.38));
  for (const q of data.crossings) {
    const cx = mapX(q.radius);
    t.circle(cx,cy,1.65,fade(t.ink,.77));
  }
  g.beginPath();
  for (let j = -60; j <= 60; ++j) {
    const p = data.at(event.time+j*5);
    const u = mapX(Math.hypot(p.x,p.z)), v = cy-p.y*k;
    if (j===-60) g.moveTo(u,v); else g.lineTo(u,v);
  }
  g.strokeStyle = t.hot; g.lineWidth = 1.5; g.stroke();
  t.circle(mid,cy,4,t.hot);
  if (Math.abs(at.time-event.time) <= 300) {
    t.circle(mapX(Math.hypot(at.x,at.z)),cy-at.y*k,7,t.ink,false,1);
  }
  const tall = h >= 139 && w >= 225;
  if (tall) {
    t.label("SATURN",mapX(EQUATOR)+6,y+13,t.ink,mono(9));
    t.label("D RING",mapX(inner)-6,y+13,t.ink,mono(9),"right");
    t.label("AT CROSSING",x+w/2,y+h-25,fade(t.ink,.67),mono(9),"center");
  }
  t.label(count(Math.round(event.radius))+" km",x+w/2,y+h-10,t.ink,mono(11),"center");
  g.restore();
}

export async function grandFinale(kernel) {
  const response = await fetch(new URL("./data/finale.bin",import.meta.url));
  if (!response.ok) throw Error("Could not load the Cassini trajectory.");
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  const data = trajectory(await new Response(stream).arrayBuffer(),kernel);
  const angles = [ORBIT_VIEWS.full, ORBIT_VIEWS.gap];
  const projections = ["Full path","Ring gap"];
  const subject = {
    id:"orbit", code:"A.04", name:"Grand Finale", category:"SATURN", unit:"km",
    credit:"NASA / JPL HORIZONS", time:data.crossings[11].time, ...ORBIT_VIEWS.planet,
  };
  const readout = time => {
    const q = data.at(time);
    return `Cassini · ${dateAt(time)} · ${Math.round(q.radius)} km from Saturn’s center · ${q.speed.toFixed(2)} km/s`;
  };
  function draw(g,w,h,state,kernel,options) {
    const {view,time} = state;
    const at = data.at(time), active = data.nearest(time);
    const event = data.crossings[active];
    const {border,main,views,chart,small} = orbitLayout(w,h,state.solo);
    const palette = INKS[state.palette];
    const t = pen(g,state.palette==="carbon" ? {...palette,pen:"#f1d39a"} : palette);
    t.ground(rect(0,0,w,h),small?22:28);
    const focus = view.focus || "planet";
    const hit = [];
    const cam = drawOrbit(t,data,view,main,focus,at,active,false,hit);
    if (state.labels) heading(t,main,cam,at,active,focus);
    for (const [i,r] of views.entries()) {
      const {x,y,w,h} = r;
      t.box(x,y,w,h,fade(t.ink,.25));
      const tiny = w < 192 || h < 150;
      const b = rect(x+7,y+29,w-14,h-37);
      t.label(pad(i+1),x+13,y+16,t.hot,mono(10));
      t.label(projections[i].toUpperCase(),x+36,y+16,t.ink,mono(tiny?9:11));
      if (!options.drawing) t.label("↗",x+w-12,y+16,fade(t.ink,.72),"13px sans-serif","right");
      if (i===0) drawOrbit(t,data,angles[i],b,"full",at,active,true);
      else profile(t,b,data,event,at);
    }
    const timeline = chart && telemetry(t,chart,data,at,active,small);
    t.register(border,small);
    return {
      main, views, hero:cam, active, tags:[],
      cursor(p) { return chart && inside(chart,p.x,p.y) ? "ew-resize" : "crosshair"; },
      scrub(p,force) {
        if (!timeline || (!force && !inside(chart,p.x,p.y))) return false;
        options.scrub(timeline(p.x));
        return true;
      },
      pick(x,y) {
        let best = 16*16, time = null;
        for (let i=0; i<hit.length; i+=3) {
          const d = (hit[i]-x)**2+(hit[i+1]-y)**2;
          if (d < best) { time = hit[i+2]; best = d; }
        }
        if (time !== null) options.scrub(time/data.duration);
      },
    };
  }
  return {subject,presets:ORBIT_VIEWS,angles,projections,readout,draw,label:dateAt,...data};
}
